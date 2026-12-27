// マジック・【アクセル】を使うときの色（「色を無色として扱う」「色を無いものとして扱う」）
import type { CardData, Color, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { isSelfInBattle } from "../cost"
import { noteCoverage } from "../coverage"
import { checkAuraCondition } from "./bp"
import { entryActive } from "./effectStop"
import { effectResolutionColors } from "./handAbilityCost"
import { currentLevel, effectSources } from "./level"
import { isMagicCard } from "./magicAs"

function ownColorlessActive(board: Board, pid: PlayerId, cardData: CardData, target: "magic" | "accel", viaBurst?: true): boolean {
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "ownMagicColorless" || effect.target !== target) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.color !== undefined && !cardData.colors.includes(effect.color)) continue
            if (effect.whileBattling && !isSelfInBattle(board, source.instanceId)) continue
            if (effect.useOnly && viaBurst) continue
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            noteCoverage(effect, "ownMagicColorless")
            return true
        }
    }
    return false
}

// kind:"ownMagicColorless"（target:"magic"）：pidが使用する指定色のマジックカードすべての色を無いものとして扱う。
// 無効化・耐性をすり抜けるのが目的で、軽減やコストの色条件には及ばない（呼び出し側はこの関数を
// 軽減・コスト計算には使わないこと）。マジックの効果解決時のsrcColorsと【氷壁】の色判定の両方で使う。
// viaBurst：バーストの発動（「使用」ではない。Q17877）から呼ぶとき true。useOnly の継続効果はそこでは働かない
export function magicEffectiveColors(board: Board, pid: PlayerId, cardData: CardData, viaBurst?: true): Color[] {
    if (!isMagicCard(cardData, "hand", board, pid)) return cardData.colors
    const colorless =
        !viaBurst &&
        cardData.effects.some((e) => e.kind === "magic" && (e.colorless === true || (typeof e.colorless === "object" && checkAuraCondition(board, pid, e.colorless.condition))))
    if (effectResolutionColors(cardData, colorless ? true : undefined).length === 0) return []
    return ownColorlessActive(board, pid, cardData, "magic", viaBurst) ? [] : cardData.colors
}

// kind:"ownMagicColorless"（target:"accel"。BS42-026-2）：pidが使用する指定色の【アクセル】すべての色を無いものとして扱う。
// 「使用」に関する効果のため、as:"use" の経路からのみ呼ぶ（as:"resolve" の効果発揮には掛からない。Q6716）
export function accelEffectiveColors(board: Board, pid: PlayerId, cardData: CardData): Color[] {
    return ownColorlessActive(board, pid, cardData, "accel") ? [] : cardData.colors
}
