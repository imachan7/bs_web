// 復活コスト「相手の〜1体を手札に戻すことで」（BS41-CP07）の候補抽出
import { bounceDenial as sharedBounceDenial } from "../../../shared/rules/bounceGate"
import { battlers, instColors, matchesTarget } from "../../../shared/rules"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { handGainDenial } from "./handGate"
import { opponentOf } from "./GameState"
import type { CardInstance, CardType, EffectDef, GameState, PlayerId } from "../type"

export function returnOpponentCostCandidates(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    srcType: CardType,
    isResisted: (oppPid: PlayerId, target: CardInstance) => boolean,
): CardInstance[] {
    const filter = effect.cost?.returnOpponentOne
    if (filter === undefined) return []
    const oppPid = opponentOf(ownerPid)
    const srcColors = instColors(source ?? inst)
    if (handGainDenial(state, { pid: oppPid, from: "field", cause: "effect", srcColors }) !== null) return []
    const srcCtx = { pid: ownerPid, type: srcType, colors: srcColors }
    return battlers(state.players[oppPid]).filter(
        (s) =>
            !isTrashWaiting(s) &&
            matchesTarget(state, ownerPid, s, filter) &&
            !isResisted(oppPid, s) &&
            sharedBounceDenial(state, oppPid, s, "hand", true, srcCtx) === null,
    )
}
