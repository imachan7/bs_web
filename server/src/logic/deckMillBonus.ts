// 自分の「相手へのデッキ破棄効果」の枚数加算（kind: "deckMillBonus"＋期間つき playerRule deckMillBonus。BS37-064・BS38-040・S8 BS46-079・096）
import { noteCoverage } from "../../../shared/coverage"
import { currentLevel, effectSources, spiritHasFamily, timedPlayerRules } from "../../../shared/rules"
import { kyokaBonus } from "./keywords/kyoka"
import type { CardInstance, CardType } from "../type"
import { entryActive } from "../../../shared/rules/effectStop"
import type { GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import { countEffectCounter } from "./EffectModules"

export interface DeckMillSource {
    cardId?: string
    inst?: CardInstance
}

export function deckMillBonusTotal(state: GameState, ownerPid: PlayerId, millSource: DeckMillSource): number {
    const counted = new Set<string>()
    let total = 0
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "deckMillBonus") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.whileSelfAttacking === true && state.battle?.attackerInstanceId !== source.instanceId) continue
            if (effect.sourceFilter !== "any") {
                const srcCardId = millSource.cardId ?? millSource.inst?.cardId
                if (srcCardId === undefined || getCard(srcCardId).name !== effect.sourceFilter.cardName) continue
            }
            if (effect.uniqueByName) {
                const name = getCard(source.cardId).name
                if (counted.has(name)) continue
                counted.add(name)
            }
            noteCoverage(effect, "deckMillBonus")
            total += "amount" in effect && effect.amount !== undefined
                ? effect.amount
                : effect.amountPer * countEffectCounter(state, ownerPid, source, effect.counter)
        }
    }
    const seenTimed = new Set<string>()
    for (const rule of timedPlayerRules(state, ownerPid)) {
        if (rule.type !== "deckMillBonus") continue
        if (seenTimed.has(rule.uniqueByCardId)) continue
        // Q25601：フィールドにいる系統持ちの自分のスピリットの効果だけが対象（バースト・【アクセル】は対象外）
        const inst = millSource.inst
        if (inst === undefined) continue
        if (!state.players[ownerPid].field.spirits.some((s) => s.instanceId === inst.instanceId)) continue
        if (!spiritHasFamily(state, ownerPid, inst, rule.sourceFilter.family)) continue
        seenTimed.add(rule.uniqueByCardId)
        total += rule.amount
    }
    return total
}

// 「相手へのデッキ破棄効果」の枚数に足す数の合計（【強化】（青）と deckMillBonus）。相手のデッキを破棄する経路はすべてここを呼ぶ
export function opponentDeckMillBonus(state: GameState, ownerPid: PlayerId, srcType: CardType | undefined, millSource: DeckMillSource): number {
    return kyokaBonus(state, ownerPid, "deckMill", srcType) + deckMillBonusTotal(state, ownerPid, millSource)
}
