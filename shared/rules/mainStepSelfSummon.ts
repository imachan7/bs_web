// 自分のメインステップに、手札/トラッシュにあるこのカード自身を固定コスト（軽減なし）で召喚する効果（F55A-7・BS55-010・Q8603）
import type { EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { checkMainTimingError } from "../magicTiming"
import { checkAuraCondition } from "./bp"
import { trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "./constraints"

export type MainStepSelfSummon = Extract<EffectDef, { kind: "mainStepSelfSummon" }>
export type MainSummonFromTrash = Extract<EffectDef, { kind: "mainSummonFromTrash" }>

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
        if (e.oncePerTurn && me.onceByNameUsed?.[c.name + e.id.slice(e.id.lastIndexOf("-e"))] === board.turn) continue
        if (!checkAuraCondition(board, pid, e.condition)) continue
        return e
    }
    return null
}

// C15A-9（CB15-029）：自分のメインステップにトラッシュの指定カードを除外して自身を無償召喚できる効果
export function activeMainSummonFromTrash(
    board: Board,
    pid: PlayerId,
    cardId: string,
): MainSummonFromTrash | null {
    if (checkMainTimingError(board, pid) !== null) return null
    if (trashCardEffectsDisabled(board, cardId, pid)) return null
    for (const e of card(cardId).effects) {
        if (e.kind === "mainSummonFromTrash") return e
    }
    return null
}
