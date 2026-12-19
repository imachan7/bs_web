// 自分の「相手へのデッキ破棄効果」の枚数加算（kind: "deckMillBonus"。BS37-064 ナマケル）
import { noteCoverage } from "../../../shared/coverage"
import { currentLevel, effectSources } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import type { GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import { countEffectCounter } from "./EffectModules"

export function deckMillBonusTotal(state: GameState, ownerPid: PlayerId): number {
    const counted = new Set<string>()
    let total = 0
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "deckMillBonus") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.uniqueByName) {
                const name = getCard(source.cardId).name
                if (counted.has(name)) continue
                counted.add(name)
            }
            noteCoverage(effect, "deckMillBonus")
            total += effect.amountPer * countEffectCounter(state, ownerPid, source, effect.counter)
        }
    }
    return total
}
