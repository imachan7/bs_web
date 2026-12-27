// 【アクセル】・【チェンジ】など手札から使う効果のコスト補助・無色化ヘルパ（FCB06-1・FCB06-4）
import type { CardData, CardInstance, Color, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { accelOf, battlers, cardNameContains, cardNameIs, currentLevel, type AccelZone } from "../rules"
import { nexusInstances } from "./grandwalker"

export type HandAbilityKeyword = "accel" | "change"

// カード自身の効果解決時無色化（magic.colorless・handActivated.colorless。FCB06-4・CB06-011 Q13292・Q13294）
export function effectResolutionColors(cardData: CardData, colorless?: true): Color[] {
    return colorless ? [] : cardData.colors
}

// カード自身の手札内コスト置換（accelCostMod mode:"replace" scope:"self"。FCB06-1・CB06-006/007/008）
export function selfHandAbilityCostReplace(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    keyword: HandAbilityKeyword,
): { cost: number; reduction: Color[] } | null {
    for (const effect of cardData.effects) {
        if (effect.kind !== "accelCostMod" || effect.mode !== "replace" || effect.scope !== "self") continue
        if (effect.keyword !== keyword) continue
        const cond = effect.condition.ownFieldNameAtLeast
        const n = board.players[pid].field.spirits.filter((sp) =>
            cond.nameIs !== undefined ? cardNameIs(sp, cond.nameIs) : cond.nameContains !== undefined && cardNameContains(sp, cond.nameContains),
        ).length
        if (n < cond.count) continue
        noteCoverage(effect, "accelCostMod")
        return { cost: effect.cost, reduction: effect.reduction }
    }
    return null
}

// 手札の【アクセル】／【チェンジ】の軽減シンボルをすべて満たしたことにする（accelCostMod mode:"fullReduction"。FCB06-1・CB06-004）
export function hasHandAbilityFullReduction(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    zone: AccelZone,
    keyword: HandAbilityKeyword,
    matches: (
        board: Board,
        pid: PlayerId,
        source: CardInstance,
        effect: Exclude<Extract<EffectDef, { kind: "accelCostMod" }>, { scope: "self" }>,
        level: number,
        cardData: CardData,
        keyword: HandAbilityKeyword,
    ) => boolean,
): boolean {
    if (zone !== "hand") return false
    if (keyword === "accel" && accelOf(board, pid, cardData.cardId, zone).length === 0) return false
    const player = board.players[pid]
    const sources = [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player)]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "accelCostMod" || effect.mode !== "fullReduction") continue
            if (!matches(board, pid, source, effect, level, cardData, keyword)) continue
            noteCoverage(effect, "accelCostMod")
            return true
        }
    }
    return false
}
