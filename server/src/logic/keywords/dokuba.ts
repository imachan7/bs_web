// 【毒刃：N】の置く枚数の補正（kind:"keywordCountBonus"）。ホストに合体中のブレイヴの分を、置く時点で読む
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import type { CardInstance, GameState, PlayerId } from "../../type"
import { getCard } from "../GameState"
import { bravesOf, currentLevel } from "../../../../shared/rules"

export function keywordCountBonus(state: GameState, owner: PlayerId, host: CardInstance, keyword: "dokuba"): number {
    let total = 0
    for (const brave of bravesOf(state.players[owner], host)) {
        const level = currentLevel(brave).level
        for (const e of getCard(brave.cardId).effects) {
            if (e.kind !== "keywordCountBonus" || e.keyword !== keyword || !entryActive(state, owner, brave, e, level)) continue
            noteCoverage(e, "keywordCountBonus")
            total += e.amount
        }
    }
    return total
}
