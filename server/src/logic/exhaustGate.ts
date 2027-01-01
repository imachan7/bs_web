// 疲労の問い合わせ：「疲労しない」「疲労させることができない」を1か所に集める（EFFECT_GATE.md §4 の 5d）
//
// 「〜されない／できない」は対象に取られることを防がない（10-30 の一般則）。疲労させる入口
// （exhaustSpirit／exhaustNexus）がここを聞き、コストの候補だけは呼び出し側が先に外す（canExhaustNexus）
//
// 盤面のみで完結する判定（spiritExhaustDenial・exhaustBoardResistance・型）は shared/rules/exhaustGate.ts に置き、
// 画面・サーバーで同じものを使う。ここではネクサス固有の判定（canExhaustNexus・バースト）だけを足す
import { nexusKindRules } from "../../../shared/rules/grandwalker"
import { activeConstraintsWithSource, sourceCardTypeOf } from "../../../shared/rules/constraints"
import { pierces } from "../../../shared/rules/pierce"
import { boardResistanceAgainst, hasNexusEffectImmunity } from "../../../shared/rules/resistance"
import {
    exhaustBoardResistance,
    exhaustCauseActor,
    spiritExhaustDenial,
    type ExhaustCause,
    type ExhaustEffectSource,
} from "../../../shared/rules/exhaustGate"
import type { CardInstance, GameState, PlayerId } from "../type"
import { canExhaustNexus } from "./state/exhaust"

export { exhaustBoardResistance, exhaustCauseActor, type ExhaustCause, type ExhaustEffectSource }

export interface ExhaustAttempt {
    ownerPid: PlayerId
    target: CardInstance
    cause: ExhaustCause
}

export function exhaustDenial(state: GameState, a: ExhaustAttempt): string | null {
    const { actorPid, sourceType } = exhaustCauseActor(a.cause)
    if (a.cause.kind === "effect" && state.currentEffectSource?.unpreventableByOpponent === true && actorPid === state.currentEffectSource.pid && actorPid !== a.ownerPid) return null
    if (
        a.cause.kind === "effect" &&
        !pierces(a.cause.source.pierce ?? undefined, null) &&
        actorPid !== a.ownerPid &&
        activeConstraintsWithSource(state, a.ownerPid, a.target).some(
            ({ constraint: c, sourceInstanceId }) =>
                c.type === "cantExhaustByOpponentEffect" && !pierces(a.cause.kind === "effect" ? a.cause.source.pierce : undefined, null, sourceCardTypeOf(state, a.ownerPid, sourceInstanceId)),
        )
    ) {
        return "相手の効果では疲労しない"
    }
    if (state.players[a.ownerPid].field.nexuses.includes(a.target)) {
        if (
            a.cause.kind === "effect" &&
            ((!pierces(a.cause.source.pierce ?? undefined, null) &&
                hasNexusEffectImmunity(state, actorPid, sourceType, a.cause.source.extraSourceTypes, state.currentEffectSource?.burst)) ||
                boardResistanceAgainst(state, a.ownerPid, a.target, {
                    op: "other",
                    scope: "area",
                    actorPid,
                    ...(sourceType !== undefined ? { sourceType } : {}),
                    ...(a.cause.source.extraSourceTypes !== undefined ? { extraSourceTypes: a.cause.source.extraSourceTypes } : {}),
                    ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                    ...(a.cause.source.pierce != null ? { pierce: a.cause.source.pierce } : {}),
                }) !== null)
        ) {
            return "効果を受けない状態"
        }
        return canExhaustNexus(state, a.ownerPid) ? null : "相手のネクサスは疲労させられない"
    }
    if (!nexusKindRules(a.target.cardId).takesNexusEffects) return null // ネクサスを守る効果も受けない。スピリットの判定にも落とさない
    return spiritExhaustDenial(state, a.ownerPid, a.target, a.cause)
}
