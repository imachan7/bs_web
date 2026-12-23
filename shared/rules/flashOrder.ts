// フラッシュタイミングをどちらのプレイヤーから始めるか
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { globalConstraintWindowOpen } from "./constraints"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"

// globalConstraint "ownFlashFirst"（BS41-X05-2・Q6635）：
// ターンプレイヤー側に有効な ownFlashFirst があればターンプレイヤーから、無ければ防御側からフラッシュタイミングを始める
export function flashFirstPlayer(board: Board): PlayerId {
    const tp = board.turnPlayer
    for (const source of effectSources(board, tp)) {
        const level = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "globalConstraint" || e.constraint.type !== "ownFlashFirst") continue
            if (!entryActive(board, tp, source, e, level)) continue
            if (!globalConstraintWindowOpen(board, e, tp)) continue
            noteCoverage(e, "globalConstraint")
            return tp
        }
    }
    return tp === "p1" ? "p2" : "p1"
}
