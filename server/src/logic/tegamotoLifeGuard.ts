// 手元にあるカードの「相手の効果で自分のライフが減るとき、破棄することで自分のライフは減らない」（kind:"tegamotoLifeDamageGuard"）。
// Q6031・Q6038・Q6093：破棄した1回の減少だけを無効にし、その後の別の効果では通常どおり減る
import type { CardInstance, EffectAction, GameState, PlayerId } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { getCard, log } from "./GameState"
import { requestChoice } from "./targeting"

const DECLINE_OPTION = "破棄しない（ライフを減らす）"

function guardCandidates(state: GameState, targetPid: PlayerId): { index: number; cardId: string; name: string }[] {
    const player = state.players[targetPid]
    const list: { index: number; cardId: string; name: string }[] = []
    for (let i = 0; i < player.tegamoto.length; i++) {
        const cardId = player.tegamoto[i]!
        const data = getCard(cardId)
        if (!data.effects.some((e) => e.kind === "tegamotoLifeDamageGuard")) continue
        list.push({ index: i, cardId, name: data.name })
    }
    return list
}

function discardGuardAt(state: GameState, targetPid: PlayerId, index: number): void {
    const player = state.players[targetPid]
    const cardId = player.tegamoto[index]
    if (cardId === undefined) return
    const data = getCard(cardId)
    const effect = data.effects.find((e) => e.kind === "tegamotoLifeDamageGuard")
    if (effect) noteCoverage(effect, "tegamotoLifeDamageGuard")
    player.tegamoto.splice(index, 1)
    player.trashCards.push(cardId)
    log(state, `${player.name}は手元の${data.name}を破棄し、効果によるライフの減少を防いだ。`)
}

// 相手の効果で targetPid のライフが減る直前に呼ぶ。
// 戻り値: "guarded"=手元カードを破棄して減少を無効にした / "proceed"=そのまま減らす / "asked"=持ち主に聞いて中断した
export function tegamotoLifeDamageGuardDecision(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    action: Extract<EffectAction, { tegamotoGuardDecided?: true }>,
    self: CardInstance | null,
    sourceName: string,
    chosenOption: string | undefined,
): "guarded" | "proceed" | "asked" {
    if (actorPid === targetPid) return "proceed"
    const candidates = guardCandidates(state, targetPid)
    if (candidates.length === 0) return "proceed"
    if (action.tegamotoGuardDecided === true) {
        if (chosenOption === undefined || chosenOption === DECLINE_OPTION) return "proceed"
        const hit = candidates.find((c) => chosenOption === `手元の${c.name}を破棄してライフを守る`) ?? candidates[0]!
        discardGuardAt(state, targetPid, hit.index)
        return "guarded"
    }
    if (!state.interactiveTargets) {
        discardGuardAt(state, targetPid, candidates[0]!.index)
        return "guarded"
    }
    const seen = new Set<string>()
    const options: string[] = []
    for (const c of candidates) {
        const label = `手元の${c.name}を破棄してライフを守る`
        if (seen.has(label)) continue
        seen.add(label)
        options.push(label)
    }
    options.push(DECLINE_OPTION)
    requestChoice(
        state,
        actorPid,
        `${sourceName}：手元のカードを破棄して、効果によるライフの減少を防ぎますか？`,
        [],
        false,
        { ...action, tegamotoGuardDecided: true },
        self,
        "option",
        options,
        targetPid,
    )
    return "asked"
}

// 非対話の一括ループ用（voidGainedCores）
export function tryTegamotoLifeDamageGuard(state: GameState, actorPid: PlayerId, targetPid: PlayerId): boolean {
    if (actorPid === targetPid) return false
    const candidates = guardCandidates(state, targetPid)
    if (candidates.length === 0) return false
    discardGuardAt(state, targetPid, candidates[0]!.index)
    return true
}
