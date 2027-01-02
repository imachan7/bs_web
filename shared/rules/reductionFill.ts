// 軽減シンボルを色・種別を問わず／指定色で／すべて満たす効果（kind:"reductionFill"）の判定
import type { CardData, PlayerId, SymbolMark } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { checkAuraCondition } from "./bp"
import { zoneSpiritEffectsDisabled } from "./constraints"
import { entryActive } from "./effectStop"
import { cardMatchesSummonPick, currentLevel, effectSources } from "./level"

function inPhaseTurn(board: Board, pid: PlayerId, t: { phase: string; turn: "own" | "opponent" | "both" }): boolean {
    if (t.phase !== "any" && board.phase !== t.phase) return false
    if (t.turn === "own") return board.turnPlayer === pid
    if (t.turn === "opponent") return board.turnPlayer !== pid
    return true
}

// F52B-20（BS52-X08 Lv2【神域】）＋ F54B-10（BS54-021・BS55-011 自己軽減充足）：指定条件のカードを召喚/配置/使用するとき、色・種別を問わず軽減シンボルを満たす数
export function reductionFillTotal(board: Board, pid: PlayerId, cardData: CardData, mode: "summon" | "deploy" | "magic", fromHand: boolean, viaShinsoku: boolean): number {
    let total = 0
    const seen = new Set<string>()
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "reductionFill" || effect.scope !== undefined) continue
            if (!effect.on.includes(mode)) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (!cardMatchesSummonPick(cardData, effect.pick, board, pid)) continue
            if (effect.uniqueByName) {
                const key = `${card(source.cardId).name}:${effect.id}`
                if (seen.has(key)) continue
                seen.add(key)
            }
            noteCoverage(effect, "reductionFill")
            total += effect.count
        }
    }
    if (mode === "summon" && !zoneSpiritEffectsDisabled(board, cardData.cardId)) {
        for (const effect of cardData.effects) {
            if (effect.kind !== "reductionFill" || effect.scope !== "self") continue
            if (effect.from === "hand" && !fromHand) continue
            if (effect.via === "soku" && !viaShinsoku) continue
            if (!inPhaseTurn(board, pid, effect.phaseTurn)) continue
            if (!checkAuraCondition(board, pid, effect.condition)) continue
            noteCoverage(effect, "reductionFill")
            total += effect.count
        }
    }
    return total
}

// F54A-12（BS54-TX01）：指定条件（OR配列）のカードの召喚/配置/使用時に、指定色の軽減シンボルだけを count 個満たす柔軟単位を返す
export function reductionFillColorUnits(board: Board, pid: PlayerId, cardData: CardData, mode: "summon" | "deploy" | "magic"): SymbolMark[][] {
    const units: SymbolMark[][] = []
    const seen = new Set<string>()
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "reductionFill" || effect.scope !== "colored") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (!effect.targets.some((t) => t.on.includes(mode) && cardMatchesSummonPick(cardData, t.pick, board, pid))) continue
            if (effect.uniqueByName) {
                const key = `${card(source.cardId).name}:${effect.id}`
                if (seen.has(key)) continue
                seen.add(key)
            }
            noteCoverage(effect, "reductionFill")
            for (let i = 0; i < effect.count; i++) units.push([...effect.colors])
        }
    }
    return units
}

// C13A-14（CB13-042）：場の発生源が、指定条件のカードを手札等から召喚/配置/使用するとき、軽減シンボルすべてを満たしたものとして扱うか
export function hasFieldFullReduction(board: Board, pid: PlayerId, cardData: CardData, mode: "summon" | "deploy" | "magic", fromHand: boolean): boolean {
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "reductionFill" || effect.scope !== "full") continue
            if (!effect.on.includes(mode)) continue
            if (effect.from === "hand" && !fromHand) continue
            if (!inPhaseTurn(board, pid, effect.phaseTurn)) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (!cardMatchesSummonPick(cardData, effect.pick, board, pid)) continue
            noteCoverage(effect, "reductionFill")
            return true
        }
    }
    return false
}
