// トラッシュにあるマジックカードを自身の効果でフラッシュ使用する条件判定（Q26305）。
// サーバー（validateCastMagic）・画面（handUsage.ts）・AI（legalMoves.ts）が同じ関数を通る
import type { Board } from "../board"
import { card } from "../cardDb"
import type { PlayerId } from "../../server/src/type"
import { trashCardEffectsDisabled } from "./constraints"
import { isTrashCardProtected } from "./level"
import { magicEffectsOf } from "./magicAs"
import { matchesTarget } from "./targetFilter"

export function trashMagicConditionDenial(board: Board, pid: PlayerId, cardId: string): string | null {
    if (trashCardEffectsDisabled(board, cardId, pid)) return "トラッシュのカードの効果は発揮しません"
    if (isTrashCardProtected(cardId, board, pid, pid, cardId)) return "トラッシュのカードは効果を受けません"
    const m = card(cardId)
    const entries = magicEffectsOf(m, board, pid).filter((e) => e.timing === "flash" && e.allowFromTrash !== undefined)
    if (entries.length === 0) return "トラッシュから使用できません"
    const player = board.players[pid]
    const ok = entries.some((e) => {
        const filter = e.allowFromTrash!.ownFieldHas
        const kinds = filter.kinds ?? ["spirit"]
        const pool = [
            ...(kinds.includes("spirit") ? player.field.spirits : []),
            ...(kinds.includes("ultimate") ? player.field.ultimates : []),
        ]
        return pool.some((inst) => matchesTarget(board, pid, inst, filter))
    })
    return ok ? null : "トラッシュから使用する条件を満たしていません"
}
