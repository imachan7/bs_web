// フラッシュタイミングをどちらのプレイヤーから始めるか
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { checkAuraCondition } from "./bp"
import { battleSides } from "./battleSides"
import { globalConstraintWindowOpen } from "./constraints"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"

// globalConstraint "ownFlashFirst"（BS41-X05-2・Q6635・CB06-X05-4・Q13419）：
// アタックする側に有効な ownFlashFirst があればアタックする側から、無ければアタックされる側からフラッシュタイミングを始める
export function flashFirstPlayer(board: Board): PlayerId {
    const { attackerPid, defenderPid } = battleSides(board)
    for (const source of effectSources(board, attackerPid)) {
        const level = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "globalConstraint" || e.constraint.type !== "ownFlashFirst") continue
            if (!entryActive(board, attackerPid, source, e, level)) continue
            if (!globalConstraintWindowOpen(board, e, attackerPid)) continue
            if (e.condition && !checkAuraCondition(board, attackerPid, e.condition, source)) continue
            noteCoverage(e, "globalConstraint")
            return attackerPid
        }
    }
    return defenderPid
}
