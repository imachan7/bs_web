// 自分のメインステップに、手札/トラッシュにあるこのカード自身を固定コスト（軽減なし）で召喚する効果（F55A-7・BS55-010・Q8603）
import type { EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { checkMainTimingError } from "../magicTiming"
import { checkAuraCondition } from "./bp"
import { trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "./constraints"

export type MainStepSelfSummon = Extract<EffectDef, { kind: "mainStepSelfSummon" }>

export function activeMainStepSelfSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "trash",
): MainStepSelfSummon | null {
    if (checkMainTimingError(board, pid) !== null) return null
    if (zone === "hand" && zoneSpiritEffectsDisabled(board, cardId)) return null
    if (zone === "trash" && trashCardEffectsDisabled(board, cardId, pid)) return null
    const c = card(cardId)
    const me = board.players[pid]
    for (const e of c.effects) {
        if (e.kind !== "mainStepSelfSummon" || !e.zones.includes(zone)) continue
        if (me.onceByNameUsed?.[c.name + e.id.slice(e.id.lastIndexOf("-e"))] === board.turn) continue
        if (!checkAuraCondition(board, pid, e.condition)) continue
        return e
    }
    return null
}
