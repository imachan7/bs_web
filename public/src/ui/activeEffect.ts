// 「発動しているカードと、その効果の文」を出す部品。画面はどこもこれを使い、効果文を自分で切り出さない（scripts/check-active-effect.ts が止める）
import type { CardData } from "../../../server/src/type"
import { activeEffectText, type ActiveEffectRef } from "../../../shared/rules/activeEffect"
import { cardText, lang } from "../../../shared/i18n"
import { cardImageSrcset, cardImageUrl } from "../cardArt"
import { effectInlineHtml } from "../effectText"
import { escapeHtml } from "../renderer"

// その効果の文（文字だけ）。どの効果か分からなければ空（カードと案内だけを出す）。
// 英語の効果文は節の数が日本語と合わず、切り出すと別の効果が出るので全体を出す
export function activeEffectPlain(card: CardData, ref: ActiveEffectRef): string {
    const ja = activeEffectText(card, ref)
    return ja === null ? "" : lang() === "en" ? cardText(card) : ja
}

export function activeEffectHtml(card: CardData, ref: ActiveEffectRef): string {
    return effectInlineHtml(activeEffectPlain(card, ref), escapeHtml, card.colors)
}

// 発動しているカードの小さな絵。画像が無ければ null
export function activeEffectThumb(card: CardData, className: string): HTMLImageElement | null {
    const url = cardImageUrl(card.cardId, "md")
    if (!url) return null
    const img = document.createElement("img")
    img.src = url
    // 高精細の画面では大サイズを読む（幅769〜999pxの帯では幅84pxで出す）
    img.srcset = cardImageSrcset(card.cardId) ?? ""
    img.alt = ""
    img.className = className
    img.onerror = () => img.remove()
    return img
}
