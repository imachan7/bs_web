// 編集中のデッキ。cardId→枚数。制限の規則は旧 deck.ts と同じ
import type { CardData } from "../../../../server/src/type"
import { SvelteMap } from "svelte/reactivity"
import { DECK_MIN_SIZE } from "../../../../data/constants"
import { cardStore } from "./cards.svelte"
import { showToast } from "./toast.svelte"
import { deckCopyLimit, MAX_COPIES } from "../../../../shared/deckLimit"
import { deckCardNameKey } from "../../../../shared/rules/cardFace"
import { cardName, tr } from "../../../../shared/i18n"


export const deck = $state({ name: "" })
export const deckCards = new SvelteMap<string, number>()

const byId = $derived(new Map(cardStore.cards.map((c) => [c.cardId, c])))
// 同名の別 cardId は、サーバーと同じく一番厳しい上限を採る（両面カードは表＋裏の名前で区別する）
const limitByName = $derived.by(() => {
    const m = new Map<string, number>()
    for (const c of cardStore.cards) {
        const key = deckCardNameKey(c)
        m.set(key, Math.min(m.get(key) ?? Infinity, deckCopyLimit(c)))
    }
    return m
})

export function cardOf(cardId: string): CardData | undefined {
    return byId.get(cardId)
}

export function deckTotal(): number {
    let total = 0
    for (const count of deckCards.values()) total += count
    return total
}

// 同名カードのデッキ内合計枚数（cardId が違っても同名なら合算する）
export function nameCount(nameKey: string): number {
    let sum = 0
    for (const [id, count] of deckCards) {
        const c = byId.get(id)
        if (c && deckCardNameKey(c) === nameKey) sum += count
    }
    return sum
}

export function nameLimit(nameKey: string): number {
    return limitByName.get(nameKey) ?? MAX_COPIES
}

// 追加できない理由（できるなら null）。トーストと＋ボタンの無効化で共有する
export function addBlockReason(card: CardData): string | null {
    if (card.limited) return tr`${cardName(card)} は禁止カードのためデッキに入れられません`
    const key = deckCardNameKey(card)
    if (nameCount(key) >= nameLimit(key)) return tr`同名カードは${nameLimit(key)}枚までです（${cardName(card)}）`
    return null
}

export function addCard(card: CardData): void {
    const blocked = addBlockReason(card)
    if (blocked !== null) {
        showToast(blocked)
        return
    }
    deckCards.set(card.cardId, (deckCards.get(card.cardId) ?? 0) + 1)
}

export function removeCard(cardId: string): void {
    const count = deckCards.get(cardId) ?? 0
    if (count <= 1) deckCards.delete(cardId)
    else deckCards.set(cardId, count - 1)
}

// デッキ全体の制約検証。問題がなければ空配列
export function validateDeck(): string[] {
    const errors: string[] = []
    let total = 0
    const byName = new Map<string, number>()
    const displayByName = new Map<string, string>()
    for (const [cardId, count] of deckCards) {
        const card = byId.get(cardId)
        if (!card) {
            errors.push(tr`存在しないカードID: ${cardId}`)
            continue
        }
        total += count
        const key = deckCardNameKey(card)
        byName.set(key, (byName.get(key) ?? 0) + count)
        if (!displayByName.has(key)) displayByName.set(key, cardName(card))
        if (card.limited) errors.push(tr`禁止カードが含まれています: ${cardName(card)}`)
    }
    for (const [key, count] of byName) {
        const limit = nameLimit(key)
        if (count > limit) errors.push(tr`同名カードが${limit}枚を超えています: ${displayByName.get(key) ?? key}（${count}枚）`)
    }
    if (total < DECK_MIN_SIZE) errors.push(tr`デッキは${DECK_MIN_SIZE}枚以上必要です（現在${total}枚）`)
    return errors
}

// デッキ内容を丸ごと差し替える（読込・インポート・構築済みの共通の出口）
export function replaceDeck(cards: Record<string, number>, name: string): void {
    deckCards.clear()
    for (const [id, count] of Object.entries(cards)) deckCards.set(id, count)
    deck.name = name
}
