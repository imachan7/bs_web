// F5253-11（BS52-052 Lv2）：自分の指定1色スピリットの効果でドローしたとき、相手の「ドローしたとき/手札が増えたとき」効果を発揮できなくする判定（Q8233・Q8234）。
// プレイヤーを対象にした効果のため相手のスピリットの耐性は見ない。バースト条件は止めない。
import type { CardType, Color, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources, isOnlyColor } from "./level"

export function drawHandTriggersSuppressedFor(
    board: Board,
    causePid: PlayerId | undefined,
    causeType: CardType | undefined,
    causeExtraTypes: readonly CardType[] | undefined,
    causeColors: readonly Color[] | undefined,
): PlayerId | undefined {
    if (causePid === undefined || causeColors === undefined) return undefined
    const colors = [...causeColors]
    for (const source of effectSources(board, causePid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "suppressOpponentDrawHandTriggers") continue
            const c = effect.constraint
            const typeMatches = causeType === c.sourceType || (causeExtraTypes?.includes(c.sourceType) ?? false)
            const colorMatches = c.onlyColor !== undefined ? isOnlyColor(colors, [c.onlyColor]) : colors.includes(c.color)
            if (!typeMatches || !colorMatches) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "own" && causePid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && causePid === board.turnPlayer) continue
            if (!entryActive(board, causePid, source, effect, level)) continue
            noteCoverage(effect, "globalConstraint")
            return causePid === "p1" ? "p2" : "p1"
        }
    }
    return undefined
}
