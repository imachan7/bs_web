// 自分の「相手へのデッキ破棄効果」の枚数加算（kind: "deckMillBonus"＋期間つき playerRule deckMillBonus。BS37-064・BS38-040・S8 BS46-079・096・G47-27 BS47-X09）
// および G47-23（BS47-X06）の「相手へのデッキ破棄効果→相手へのデッキ除外効果」変換判定
import { noteCoverage } from "../../../shared/coverage"
import { currentLevel, effectSources, isAttacking, spiritHasFamily, timedPlayerRules } from "../../../shared/rules"
import { checkAuraCondition } from "../../../shared/rules/bp"
import { kyokaBonus } from "./keywords/kyoka"
import type { CardInstance, CardType } from "../type"
import { entryActive } from "../../../shared/rules/effectStop"
import type { GameState, PlayerId } from "../type"
import { getCard, opponentOf } from "./GameState"
import { countEffectCounter } from "./EffectModules"

export interface DeckMillSource {
    cardId?: string
    inst?: CardInstance
}

// G47-23（BS47-X06）：この発生源による相手へのデッキ破棄効果が「相手へのデッキ除外効果」に書き換わるか。
// フィールド上のスピリットは付与系統も含めて spiritHasFamily で判定し、
// 手札の【アクセル】やバーストなど場外のスピリットカード効果は印刷系統で判定する（Q7655）
export function isDeckMillConvertedToExclude(state: GameState, ownerPid: PlayerId, millSource: DeckMillSource): boolean {
    const rules = timedPlayerRules(state, ownerPid).filter(
        (r): r is Extract<typeof r, { type: "deckMillToExclude" }> => r.type === "deckMillToExclude",
    )
    if (rules.length === 0) return false
    const inst = millSource.inst
    const onFieldSpirit =
        inst !== undefined && state.players[ownerPid].field.spirits.some((s) => s.instanceId === inst.instanceId)
    const srcCardId = millSource.cardId ?? inst?.cardId
    const srcCard = srcCardId !== undefined ? getCard(srcCardId) : undefined
    for (const rule of rules) {
        if (onFieldSpirit && inst !== undefined) {
            if (rule.sourceFilter.family.some((f) => spiritHasFamily(state, ownerPid, inst, f))) return true
        } else if (srcCard !== undefined && srcCard.type === rule.sourceFilter.cardType) {
            if (rule.sourceFilter.family.some((f) => srcCard.family.includes(f))) return true
        }
    }
    return false
}

export function deckMillBonusTotal(
    state: GameState,
    ownerPid: PlayerId,
    millSource: DeckMillSource,
    excludeOnly = false,
): number {
    const counted = new Set<string>()
    let total = 0
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "deckMillBonus") continue
            if (effect.costListRewrite !== undefined) continue // FW1-8：枚数加算ではない（rewrittenLastCostIn が読む）
            if (excludeOnly && effect.alsoExclude !== true) continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.whileSelfAttacking === true && !isAttacking(state, source.instanceId)) continue
            if ("condition" in effect && effect.condition !== undefined && !checkAuraCondition(state, ownerPid, effect.condition, source)) continue
            if (effect.sourceFilter !== "any") {
                if ("self" in effect.sourceFilter) {
                    if (millSource.inst?.instanceId !== source.instanceId) continue
                } else if ("cardName" in effect.sourceFilter) {
                    const srcCardId = millSource.cardId ?? millSource.inst?.cardId
                    if (srcCardId === undefined || getCard(srcCardId).name !== effect.sourceFilter.cardName) continue
                } else {
                    // Q22958：フィールドにいる指定系統の自分のスピリットのみ対象（【アクセル】・バースト等は対象外）
                    const inst = millSource.inst
                    if (inst === undefined) continue
                    if (!state.players[ownerPid].field.spirits.some((s) => s.instanceId === inst.instanceId)) continue
                    if (!effect.sourceFilter.family.some((f) => spiritHasFamily(state, ownerPid, inst, f))) continue
                }
            }
            if (effect.uniqueByName) {
                const name = getCard(source.cardId).name
                if (counted.has(name)) continue
                counted.add(name)
            }
            noteCoverage(effect, "deckMillBonus")
            total += "amount" in effect && effect.amount !== undefined
                ? effect.amount
                : effect.amountPer * countEffectCounter(state, ownerPid, opponentOf(ownerPid), source, effect.counter)
        }
    }
    const seenTimed = new Set<string>()
    for (const rule of timedPlayerRules(state, ownerPid)) {
        if (rule.type !== "deckMillBonus") continue
        if (excludeOnly && rule.alsoExclude !== true) continue
        if (rule.uniqueByCardId !== undefined && seenTimed.has(rule.uniqueByCardId)) continue
        // Q25601：フィールドにいる系統持ちの自分のスピリットの効果だけが対象（バースト・【アクセル】は対象外）
        const inst = millSource.inst
        if (inst === undefined) continue
        if (!state.players[ownerPid].field.spirits.some((s) => s.instanceId === inst.instanceId)) continue
        if (rule.sourceFilter.family !== undefined && !spiritHasFamily(state, ownerPid, inst, rule.sourceFilter.family)) continue
        if (rule.uniqueByCardId !== undefined) seenTimed.add(rule.uniqueByCardId)
        total += rule.amount
    }
    return total
}

// FW1-8（BS48-071）：指定カード名の効果に書かれたコスト一覧 from を to に変更する継続効果が有効なら、
// 書き換えた一覧を返す。sourceName はいま解決している効果の発生源のカード名（if の cond.last／lastAll の
// costIn 判定だけが読む。他の形のコスト一覧は書き換えない）。Lv・ステップは entryActive が見る
export function rewrittenLastCostIn(
    state: GameState,
    ownerPid: PlayerId,
    sourceName: string | undefined,
    costIn: number[] | undefined,
): number[] | undefined {
    if (sourceName === undefined || costIn === undefined) return costIn
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "deckMillBonus" || effect.costListRewrite === undefined) continue
            if (effect.sourceFilter.cardName !== sourceName) continue
            const { from, to } = effect.costListRewrite
            if (from.length !== costIn.length || !from.every((c) => costIn.includes(c))) continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "deckMillBonus")
            return [...to]
        }
    }
    return costIn
}

// 「相手へのデッキ破棄効果」の枚数に足す数の合計（【強化】（青）と deckMillBonus）。相手のデッキを破棄する経路はすべてここを呼ぶ。
// G47-23 でデッキ除外効果へ変換されているときは、青の【強化】等のデッキ破棄加算は乗らず alsoExclude:true（BS47-X09 Lv2）のみ乗る（Q7652）
export function opponentDeckMillBonus(state: GameState, ownerPid: PlayerId, srcType: CardType | undefined, millSource: DeckMillSource): number {
    if (isDeckMillConvertedToExclude(state, ownerPid, millSource)) {
        return deckMillBonusTotal(state, ownerPid, millSource, true)
    }
    return kyokaBonus(state, ownerPid, "deckMill", srcType) + deckMillBonusTotal(state, ownerPid, millSource, false)
}
