// 同名カードをデッキに入れられる枚数。サーバーのデッキ検証とデッキビルダーで同じものを使う（ビルダーだけ「何枚でも」を見落としていた。#708）
import type { CardData } from "../server/src/type"
import { noteCoverage } from "./coverage"

export const MAX_COPIES = 3

export function deckCopyLimit(card: CardData): number {
    const anyCopies = card.effects.some((e) => {
        if (e.kind !== "deckRule" || e.rule !== "anyCopies") return false
        noteCoverage(e, "deckRule")
        return true
    })
    if (anyCopies) return Infinity
    let maxCopies: number | undefined
    for (const e of card.effects) {
        if (e.kind !== "deckRule" || e.rule !== "maxCopies") continue
        noteCoverage(e, "deckRule")
        maxCopies = maxCopies === undefined ? e.count : Math.min(maxCopies, e.count)
    }
    const base = card.limitCount !== undefined ? Math.min(MAX_COPIES, card.limitCount) : MAX_COPIES
    return maxCopies !== undefined ? Math.min(base, maxCopies) : base
}
