// 復活コスト「このスピリット以外のスピリット1体を疲労させることで」（FC2-5a・CB02-025-2 Q12930）
import type { CardInstance, CardType, EffectDef, GameState, PlayerId } from "../type"
import { getCard, opponentOf } from "./GameState"
import { effectiveBp, instColors, matchesTarget } from "../../../shared/rules"
import { targetableSpirits } from "./targeting"
import { exhaustSpirit } from "./EffectModules"

export function exhaustAnyCostCandidates(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    isOppResisted: (oppPid: PlayerId, s: CardInstance) => boolean,
): CardInstance[] {
    const filter = effect.cost?.exhaustAnyOne
    if (filter === undefined) return []
    const oppPid = opponentOf(ownerPid)
    const ownCands = targetableSpirits(
        state,
        ownerPid,
        (s) => s.instanceId !== inst.instanceId && !s.isRested && matchesTarget(state, ownerPid, s, filter, inst.instanceId),
        filter,
    )
    const oppCands = targetableSpirits(
        state,
        oppPid,
        (s) => !s.isRested && matchesTarget(state, oppPid, s, filter, inst.instanceId) && !isOppResisted(oppPid, s),
        filter,
    )
    return [...oppCands, ...ownCands]
}

export function applyExhaustAnyCost(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    sourceType: CardType,
    isOppResisted: (oppPid: PlayerId, s: CardInstance) => boolean,
    pickCostTarget: (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
        source: CardInstance | undefined,
        candidates: CardInstance[],
        prompt: string,
        autoPick: (cs: CardInstance[]) => CardInstance,
    ) => CardInstance | undefined | "pending",
): boolean | "pending" {
    const candidates = exhaustAnyCostCandidates(state, ownerPid, inst, effect, isOppResisted)
    if (candidates.length === 0) return false
    const oppPid = opponentOf(ownerPid)
    const picked = pickCostTarget(
        effect,
        source,
        candidates,
        `${getCard((source ?? inst).cardId).name}：疲労させるスピリットを選んでください`,
        (cs) => {
            const opp = cs.filter((s) => state.players[oppPid].field.spirits.some((o) => o.instanceId === s.instanceId))
            const [side, pool] = opp.length > 0 ? [oppPid, opp] : [ownerPid, cs]
            return pool.reduce((min, s) => (effectiveBp(state, side, s) < effectiveBp(state, side, min) ? s : min))
        },
    )
    if (picked === "pending") return "pending"
    if (picked === undefined) return false
    if (state.players[ownerPid].field.spirits.some((s) => s.instanceId === picked.instanceId)) {
        return exhaustSpirit(state, ownerPid, picked, { kind: "cost", actorPid: ownerPid, sourceType: undefined })
    }
    return exhaustSpirit(state, oppPid, picked, {
        kind: "effect",
        source: {
            actorPid: ownerPid,
            sourceType,
            sourceColors: instColors(source ?? inst),
            sourceInstanceId: (source ?? inst).instanceId,
            sourceCardId: (source ?? inst).cardId,
            extraSourceTypes: undefined,
            scope: "targeted",
            pierce: null,
        },
    })
}
