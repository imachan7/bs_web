// blockCost spiritCoreToVoid（BS43-X02）のブロック宣言コストの支払い。
// 宣言の続き（destroyOwnSpirit の支払い）は GameEngine 側が持つため、払い終えたらそちらへ渡す
import { blockSpiritCoreToVoidCandidates, blockSpiritCoreToVoidTolls } from "../../../shared/block"
import type { CardInstance, GameState, PlayerId } from "../type"
import { findBattler, getCard, log, opponentOf, suspend } from "./GameState"
import { removeCoresToVoid } from "./EffectModules"

// blockCost spiritCoreToVoid：自分のスピリットの通常コアを合わせて count 個ボイドに置く（1個ずつ from 番目から）。
// 払い終えたら destroyOwnSpirit の支払いへ。対話時は候補が2体以上ならブロックする側が選び、選択からは次の番号で戻ってくる
export function payBlockSpiritCoreToVoidTolls(state: GameState, pid: PlayerId, blockerInstanceId: string, from: number, then: () => string | null): string | null {
    if (!state.battle) return "バトルが発生していません"
    const attackerPid = opponentOf(pid)
    const tolls = blockSpiritCoreToVoidTolls(state, findBattler(state.players[attackerPid], state.battle.attackerInstanceId))
    for (let i = from; i < tolls.length; i++) {
        const rec = tolls[i]!
        const candidates = blockSpiritCoreToVoidCandidates(state, pid, blockerInstanceId, rec)
        if (candidates.length === 0) break
        if (state.interactiveTargets && candidates.length > 1) {
            suspend(state, {
                pid,
                kind: "target",
                prompt: tolls.length > 1 ? `ブロックのコストとしてボイドに置くコアのスピリットを選んでください（${String(i + 1)}/${String(tolls.length)}個目）` : "ブロックのコストとしてボイドに置くコアのスピリットを選んでください",
                candidates: candidates.map((sp) => sp.instanceId),
                optional: false,
                action: { type: "noop" },
                selfInstanceId: blockerInstanceId,
                blockExhaustPick: { blockerPid: pid, blockerInstanceId, spiritCoreToVoidTollIndex: i },
            })
            return null
        }
        payBlockSpiritCoreToVoidToll(state, pid, candidates[0]!, rec)
    }
    return then()
}

// コア除去はアタッカー側の効果（相手によってボイドに置かれた扱い。Q7030・Q7031）。帰属は rec の発生源
export function payBlockSpiritCoreToVoidToll(state: GameState, pid: PlayerId, sp: CardInstance, rec: GameState["timedEffects"][number]): void {
    log(state, `${state.players[pid].name}はブロックのため${getCard(sp.cardId).name}のコア1個をボイドに置いた。`)
    removeCoresToVoid(state, pid, sp, 1, {
        kind: "effect",
        actorPid: rec.ownerPid,
        sourceType: rec.sourceType,
        sourceColors: rec.sourceColors,
        sourceInstanceId: rec.sourceInstanceId,
        sourceCardId: rec.sourceCardId,
        extraSourceTypes: undefined,
        scope: "area",
    })
}
