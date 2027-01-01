// カウントの読み取りと「自分のカウントをNとして扱う」（TENSEI_LATTER.md §4・BS54-TX01_B）。
// サーバー側は server/src/logic/count.ts の countOf/addCount/spendCount 経由でここを呼ぶ。
// shared/ 側で BoardPlayer.count を読む場所も boardCountOf を通すことで、実体値との食い違いを防ぐ。
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { hasGlobalConstraint } from "./constraints"

let checkingFixedCount = false

// pid のカウントが「Nとして扱う」効果（globalConstraint: treatCountAs）で固定されているならその値、そうでなければ null。
// 再入時（例: 固定効果の条件判定でカウントを読む場合）は null を返して無限再帰を防ぐ
export function fixedCountFor(board: Board, pid: PlayerId): number | null {
    if (checkingFixedCount) return null
    checkingFixedCount = true
    try {
        let fixed: number | null = null
        hasGlobalConstraint(board, "treatCountAs", (effect, sourcePid) => {
            if (effect.constraint.type !== "treatCountAs") return false
            if (effect.constraint.side === "own" && sourcePid !== pid) return false
            if (effect.phase !== undefined && board.phase !== effect.phase) return false
            if (effect.turn === "own" && board.turnPlayer !== sourcePid) return false
            if (effect.turn === "opponent" && board.turnPlayer === sourcePid) return false
            fixed = effect.constraint.value
            return true
        })
        return fixed
    } finally {
        checkingFixedCount = false
    }
}

// Board からプレイヤーの現在のカウントを読む入口（treatCountAs を反映）
export function boardCountOf(board: Board, pid: PlayerId): number {
    const fixed = fixedCountFor(board, pid)
    if (fixed !== null) return fixed
    return board.players[pid].count ?? 0
}
