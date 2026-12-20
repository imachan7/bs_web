// 相手による自分のライフ減少をコスト支払い（手元破棄・デッキ上破棄）で防ぐ置換ガードの共通出口。
// - kind:"tegamotoLifeDamageGuard"（BS37-049・055・CP03）：相手の効果によるライフ減少時、手元から破棄（Q6031・Q6038・Q6093）
// - kind:"lifeDamageDeckMillGuard"（BS35-X04）：相手によるライフ減少時（アタック・効果の両方）、デッキ上 N 枚破棄（Q5832）
import type { CardInstance, EffectAction, GameState, PlayerId } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { battlers, effectSources } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { returnSpiritToDeckBottom } from "./bounce"
import { bounceDenial } from "./bounceGate"
import { currentLevel, getCard, log } from "./GameState"
import { requestChoice } from "./targeting"
import { millAllowed, millDeck } from "./zones/mill"

const DECLINE_OPTION = "破棄しない（ライフを減らす）"

type GuardCandidate =
    | { kind: "tegamoto"; index: number; cardId: string; name: string; label: string }
    | {
          kind: "deckMill"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; millCount: number }>
          name: string
          label: string
      }
    | {
          kind: "selfToDeckBottom"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; cost: "selfToDeckBottom" }>
          name: string
          label: string
      }

function guardCandidates(state: GameState, targetPid: PlayerId, cause: "effect" | "attack"): GuardCandidate[] {
    const player = state.players[targetPid]
    const list: GuardCandidate[] = []
    if (cause === "effect") {
        for (let i = 0; i < player.tegamoto.length; i++) {
            const cardId = player.tegamoto[i]!
            const data = getCard(cardId)
            if (!data.effects.some((e) => e.kind === "tegamotoLifeDamageGuard")) continue
            list.push({ kind: "tegamoto", index: i, cardId, name: data.name, label: `手元の${data.name}を破棄してライフを守る` })
        }
    }
    for (const source of effectSources(state, targetPid)) {
        const level = currentLevel(source).level
        const data = getCard(source.cardId)
        for (const effect of data.effects) {
            if (effect.kind !== "lifeDamageDeckMillGuard") continue
            if (effect.byAttackOnly && cause !== "attack") continue
            if (!entryActive(state, targetPid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && targetPid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && targetPid === state.turnPlayer) continue
            }
            if (effect.cost === "selfToDeckBottom") {
                if (!battlers(player).some((s) => s.instanceId === source.instanceId)) continue
                if (bounceDenial(state, targetPid, source, "deckBottom", true) !== null) continue
                list.push({
                    kind: "selfToDeckBottom",
                    source,
                    effect,
                    name: data.name,
                    label: `${data.name}：このスピリットをデッキの下に戻してライフを守る`,
                })
                continue
            }
            // 「〜することで」のコスト支払いなので、指定枚数を破棄できなければ選べない（COST_MODEL）
            if (player.deck.length < effect.millCount) continue
            if (millAllowed(state, { pid: targetPid, count: effect.millCount, actorPid: targetPid, sourceType: data.type }) < effect.millCount) continue
            list.push({
                kind: "deckMill",
                source,
                effect,
                name: data.name,
                label: `${data.name}：デッキ上${effect.millCount}枚を破棄してライフを守る`,
            })
        }
    }
    return list
}

function applyGuardCandidate(state: GameState, targetPid: PlayerId, c: GuardCandidate): boolean {
    const player = state.players[targetPid]
    if (c.kind === "tegamoto") {
        const cardId = player.tegamoto[c.index]
        if (cardId === undefined) return false
        const data = getCard(cardId)
        const effect = data.effects.find((e) => e.kind === "tegamotoLifeDamageGuard")
        if (effect) noteCoverage(effect, "tegamotoLifeDamageGuard")
        player.tegamoto.splice(c.index, 1)
        player.trashCards.push(cardId)
        log(state, `${player.name}は手元の${data.name}を破棄し、効果によるライフの減少を防いだ。`)
        return true
    }
    if (c.kind === "selfToDeckBottom") {
        if (!battlers(player).some((s) => s.instanceId === c.source.instanceId)) return false
        if (bounceDenial(state, targetPid, c.source, "deckBottom", true) !== null) return false
        noteCoverage(c.effect, "lifeDamageDeckMillGuard")
        returnSpiritToDeckBottom(state, targetPid, c.source, c.name)
        log(state, `${player.name}は${c.name}をデッキの下に戻し、ライフの減少を防いだ。`)
        return true
    }
    noteCoverage(c.effect, "lifeDamageDeckMillGuard")
    const milled = millDeck(state, targetPid, c.effect.millCount, targetPid, {
        sourceType: getCard(c.source.cardId).type,
        sourceInstanceId: c.source.instanceId,
        sourceCardId: c.source.cardId,
    })
    if (milled < c.effect.millCount) return false
    log(state, `${player.name}は${c.name}の効果でデッキを上から${milled}枚破棄し、ライフの減少を防いだ。`)
    return true
}

function buildOptions(candidates: GuardCandidate[]): string[] {
    const seen = new Set<string>()
    const options: string[] = []
    for (const c of candidates) {
        if (seen.has(c.label)) continue
        seen.add(c.label)
        options.push(c.label)
    }
    options.push(DECLINE_OPTION)
    return options
}

// 相手の効果で targetPid のライフが減る直前に呼ぶ。
// 戻り値: "guarded"=コスト破棄で減少を無効にした / "proceed"=そのまま減らす / "asked"=持ち主に聞いて中断した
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
    // 後段の[ソウルコア]選択からの再入時は、ガード判定はすでに通過済み
    if ("soulChoiceTarget" in action && action.soulChoiceTarget === "life") return "proceed"
    const candidates = guardCandidates(state, targetPid, "effect")
    if (candidates.length === 0) return "proceed"
    if (action.tegamotoGuardDecided === true) {
        if (chosenOption === undefined || chosenOption === DECLINE_OPTION) return "proceed"
        const hit = candidates.find((c) => chosenOption === c.label)
        if (!hit) return "proceed"
        return applyGuardCandidate(state, targetPid, hit) ? "guarded" : "proceed"
    }
    if (!state.interactiveTargets) {
        return applyGuardCandidate(state, targetPid, candidates[0]!) ? "guarded" : "proceed"
    }
    requestChoice(
        state,
        actorPid,
        `${sourceName}：カードを破棄して、効果によるライフの減少を防ぎますか？`,
        [],
        false,
        { ...action, tegamotoGuardDecided: true },
        self,
        "option",
        buildOptions(candidates),
        targetPid,
    )
    return "asked"
}

// 非対話の一括ループ用（voidGainedCores）
export function tryTegamotoLifeDamageGuard(state: GameState, actorPid: PlayerId, targetPid: PlayerId): boolean {
    if (actorPid === targetPid) return false
    const candidates = guardCandidates(state, targetPid, "effect")
    if (candidates.length === 0) return false
    return applyGuardCandidate(state, targetPid, candidates[0]!)
}

// 相手のアタックで defenderPid のライフが減る直前に呼ぶ（battleResolve.ts）。
// 戻り値: "guarded"=デッキ破棄で減少を無効にした / "proceed"=そのまま減らす / "asked"=持ち主に聞いて中断した
export function attackLifeDamageGuardDecision(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
): "guarded" | "proceed" | "asked" {
    const candidates = guardCandidates(state, defenderPid, "attack")
    if (candidates.length === 0) return "proceed"
    if (!state.interactiveTargets) {
        return applyGuardCandidate(state, defenderPid, candidates[0]!) ? "guarded" : "proceed"
    }
    requestChoice(
        state,
        attackerPid,
        `${getCard(attacker.cardId).name}：デッキを破棄して、アタックによるライフの減少を防ぎますか？`,
        [],
        false,
        { type: "applyAttackLifeDamageGuardInternal", attackerPid, attackerInstanceId: attacker.instanceId },
        attacker,
        "option",
        buildOptions(candidates),
        defenderPid,
    )
    return "asked"
}

// アタックによるライフ減少の置換ガード選択からの再開用（battleResolve.ts）
export function resolveAttackLifeDamageGuardChoice(
    state: GameState,
    defenderPid: PlayerId,
    chosenOption: string | undefined,
): boolean {
    if (chosenOption === undefined || chosenOption === DECLINE_OPTION) return false
    const candidates = guardCandidates(state, defenderPid, "attack")
    const hit = candidates.find((c) => chosenOption === c.label)
    if (!hit) return false
    return applyGuardCandidate(state, defenderPid, hit)
}
