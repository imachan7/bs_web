// 選択待ちの案内の帯（場・手札のカードをそのまま押すとき、はい・いいえの確認、相手が選んでいる間）。
// 何の効果かは、サーバーが送る発生源のカードと効果の番号だけから出す。分からないときは推測せず、効果文の全体を出す
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardData, CardInstance, GameView } from "../../../server/src/type"
import { cardName, tr, trMessage } from "../../../shared/i18n"
import { matchEffectSections } from "../../../shared/rules/effectSectionMatch"
import { triggerOrderEffectText } from "../../../shared/rules/triggerOrderText"
import { cardImageSrcset, cardImageUrl } from "../cardArt"
import { displayEffectSection, effectInlineHtml } from "../effectText"
import { cardByName, escapeHtml, master } from "../renderer"
import { isSpectating } from "./spectate"

type Choice = NonNullable<GameView["pendingChoice"]>

function findInstanceOnBoard(view: GameView, instanceId: string): CardInstance | undefined {
    return (["p1", "p2"] as const)
        .flatMap((pid) => {
            const f = view.players[pid].field
            return [...f.spirits, ...f.ultimates, ...nexusInstances(view.players[pid]), ...f.combinedBraves, ...f.magics]
        })
        .find((i) => i.instanceId === instanceId)
}

function sourceCardOf(view: GameView, choice: Choice): CardData | null {
    const instId = choice.effectSource?.instanceId
    // 効果でない待ち（ブロックの指定など）には発生源の欄が無いので、案内の頭の「カード名：」で引く
    const cardId = choice.sourceCardId ?? choice.burst?.cardId ?? (instId ? findInstanceOnBoard(view, instId)?.cardId : undefined) ?? cardByName(choice.prompt.split("：")[0]!)?.cardId
    return cardId !== undefined ? master(cardId) : null
}

// 「処理中」の札に添える短い見出し（『召喚時』・強襲 など）。節が1つに決まったときだけ出す
function sectionTitle(card: CardData, effectDefId: string | undefined): string {
    const entry = card.effects.find((e) => e.id === effectDefId)
    const hits = entry ? matchEffectSections(card, entry) : []
    if (hits.length !== 1) return ""
    const heading = hits[0]!.heading
    const kourin = heading.match(/《((?:檀黎斗神|神|超)?煌臨)：/)?.[1]
    if (kourin !== undefined) return `《${kourin}》`
    return heading.match(/『[^』]+』/)?.[0] ?? heading.match(/【([^】：:]+)/)?.[1] ?? ""
}

function div(cls: string, html: string): HTMLDivElement {
    const e = document.createElement("div")
    e.className = cls
    e.innerHTML = html
    return e
}

export function renderPendingChoiceBanner(el: HTMLElement, view: GameView, choice: Choice, isOpp: boolean): void {
    const wrap = div("choice-ctx-wrap", "")
    // 同時誘発の解決順は発生源が選択肢ごとに違うので「処理中」の欄にカードを出さず、prompt だけ出す
    if (!isOpp && choice.triggerOrder) {
        // 同じ効果が対象ごとに並んでいるだけなら、聞いているのは「どの対象から処理するか」
        const cards = choice.triggerOrder.cards ?? []
        const sameEffect = cards.length > 1 && cards.every((c) => c !== null && c.targetCardId !== undefined && c.cardId === cards[0]!.cardId && c.effectId === cards[0]!.effectId)
        wrap.append(div("choice-ctx-prompt", escapeHtml(sameEffect ? tr`この効果をどのスピリットから処理しますか？` : trMessage(choice.prompt))))
        el.replaceChildren(wrap)
        return
    }
    const card = sourceCardOf(view, choice)
    const title = card ? trMessage(sectionTitle(card, choice.effectDefId)) : ""
    const head = div("choice-ctx-head", "")
    const badge = document.createElement("span")
    badge.className = `choice-ctx-badge${isOpp ? " is-opp" : ""}`
    const actor = view.players[choice.pid].name
    badge.textContent = isOpp
        ? isSpectating()
            ? title ? tr`${actor}が処理中：${title}` : tr`${actor}が処理中`
            : title ? tr`相手処理中：${title}` : tr`相手処理中`
        : title ? tr`処理中：${title}` : tr`処理中`
    head.append(badge)
    if (card) {
        const chip = document.createElement("span")
        chip.className = "tip-card choice-ctx-source"
        chip.dataset.cardId = card.cardId
        const artUrl = cardImageUrl(card.cardId, "md")
        if (artUrl) {
            const img = document.createElement("img")
            img.src = artUrl
            // 幅769〜999pxでは幅84pxで出す（style.css）ので、高精細の画面では大サイズを読む
            img.srcset = cardImageSrcset(card.cardId) ?? ""
            img.alt = ""
            img.className = "choice-ctx-thumb"
            img.onerror = () => img.remove()
            chip.append(img)
        }
        const name = document.createElement("span")
        name.textContent = cardName(card)
        chip.append(name)
        head.append(chip)
    }
    // 直前にカード名を出しているので、案内の頭の「カード名：」「カード名の破壊時効果：」は重ねて出さない（2026-12-02 ユーザー指摘）
    const colon = choice.prompt.indexOf("：")
    const prompt = card && colon > 0 && (choice.prompt.startsWith(card.name) || choice.prompt.startsWith("効果：")) ? choice.prompt.slice(colon + 1) : choice.prompt
    wrap.append(head, div("choice-ctx-prompt", effectInlineHtml(trMessage(prompt), escapeHtml, card?.colors)))
    const text = card && !isOpp ? displayEffectSection(card, () => triggerOrderEffectText(card, choice.effectDefId)) : ""
    if (card && text) wrap.append(div("choice-ctx-excerpt", effectInlineHtml(text, escapeHtml, card.colors)))
    el.replaceChildren(wrap)
}

export function highlightActiveEffectSource(view: GameView): void {
    document.querySelectorAll(".card.effect-source-active").forEach((el) => el.classList.remove("effect-source-active"))
    const instId = view.pendingChoice?.effectSource?.instanceId ?? view.pendingChoice?.selfInstanceId
    if (instId) document.querySelector(`.card[data-instance-id="${CSS.escape(instId)}"]`)?.classList.add("effect-source-active")
}
