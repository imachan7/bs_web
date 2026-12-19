// 疲労の問い合わせ：「疲労しない」「疲労させることができない」を1か所に集める（EFFECT_GATE.md §4 の 5d）
//
// 「〜されない／できない」は対象に取られることを防がない（10-30 の一般則）。疲労させる入口
// （exhaustSpirit／exhaustNexus）がここを聞き、コストの候補だけは呼び出し側が先に外す（canExhaustNexus）
import { boardResistanceAgainst, hasNexusEffectImmunity, isExhaustImmuneOnBoard } from "../../../shared/rules/resistance"
import { hasGlobalConstraint, isImajinBrave } from "../../../shared/rules"
import type { CardInstance, CardType, GameState, PlayerId } from "../type"
import { canExhaustNexus } from "./state/exhaust"

export type ExhaustAttempt = {
    ownerPid: PlayerId
    target: CardInstance
    // 省略＝ルール・プレイヤー自身の操作による疲労（アタック・ブロック宣言、コスト）
    actorPid?: PlayerId | undefined
    sourceType?: CardType | undefined
}

export function exhaustDenial(state: GameState, a: ExhaustAttempt): string | null {
    if (state.players[a.ownerPid].field.nexuses.includes(a.target)) {
        if (
            a.actorPid !== undefined &&
            (hasNexusEffectImmunity(state, a.actorPid, a.sourceType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst) ||
                boardResistanceAgainst(state, a.ownerPid, a.target, {
                    op: "other",
                    scope: "area",
                    actorPid: a.actorPid,
                    ...(a.sourceType !== undefined ? { sourceType: a.sourceType } : {}),
                    ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
                    ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                }) !== null)
        ) {
            return "効果を受けない状態"
        }
        return canExhaustNexus(state, a.ownerPid) ? null : "相手のネクサスは疲労させられない"
    }
    // 異魔神ブレイヴは疲労しない（効果ではなくルールのため打ち消せない。Q564・Q568・Q571）
    if (isImajinBrave(a.target.cardId)) return "異魔神ブレイヴは疲労しない"
    if (a.actorPid !== undefined && a.actorPid !== a.ownerPid && isExhaustImmuneOnBoard(state, a.ownerPid, a.target, a.sourceType)) {
        return "相手の効果で疲労しない"
    }
    // actorPid が渡っている＝効果による疲労（アタック・ブロック宣言・コストは渡されない）
    if (a.actorPid !== undefined && hasGlobalConstraint(state, "noExhaustByEffect")) return "効果では疲労しない"
    return null
}
