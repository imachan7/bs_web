// カードから選ぶ欄（docs/design/CARD_PICK.md §3）。サーバーが作った CardPickView だけを見て描く。
// 押しただけでは送らず、印を付けて「決定」で送る。印は画面の中だけにあり、答えの形は選択待ちの種類のまま変えない
import type { CardPickView, CardPickZone, GameAction, GameView } from "../../../server/src/type"
import { extractEffectExcerptByHeading } from "../../../shared/rules/effectSectionMatch"
import { triggerOrderEffectText } from "../../../shared/rules/triggerOrderText"
import { cardImageSrcset, cardImageUrl } from "../cardArt"
import { effectInlineHtml } from "../effectText"
import { activeEffectHeading, escapeHtml, master, revealCardEl } from "../renderer"
import { OPTION_CARD_ZONE_LABELS } from "./choiceList"

type PickCard = CardPickView["cards"][number]

const ZONE_LABELS: Record<CardPickZone, string> = {
    ...OPTION_CARD_ZONE_LABELS,
    reveal: "オープン",
    deck: "デッキ",
    oppHandSeen: "相手の手札",
    oppHandHidden: "相手の手札",
}
const AUDIENCE_LABELS: Record<CardPickView["audience"], string> = {
    both: "二人に公開",
    you: "あなただけに見えています",
    none: "裏向き",
}

let pickKey = ""
let picks: string[] = []
let focused: string | null = null // 効果文を出しているカードの key。"source"＝何の効果か
let rowScroll = 0
// 「何枚か選ぶ」の答えは今までどおり1枚ずつ送る。送り終えるまでは、押したときの見た目のまま止めておく
let sending: { view: CardPickView; last: string; rest: string[] } | null = null
let sent = false
let watchClosed = ""
let watchFocused: string | null = null

const keyOf = (cp: CardPickView): string => `${cp.source.cardId}|${cp.ask}|${cp.mode.kind}|${cp.cards.map((c) => c.key + (c.cardId ?? "")).join(",")}`

function reset(key: string): void {
    pickKey = key
    picks = []
    focused = null
    rowScroll = 0
    sending = null
    sent = false
}

function maxOf(cp: CardPickView): number {
    return cp.mode.kind === "one" ? 1 : cp.mode.kind === "many" ? cp.mode.max : cp.cards.length
}

function minOf(cp: CardPickView): number {
    return cp.mode.kind === "many" ? cp.mode.min : maxOf(cp)
}

// 欄のカード（または欄に並んでいる場のカード）を押した。欄に無い key なら false
export function toggleCardPick(cp: CardPickView, key: string): boolean {
    const card = cp.cards.find((c) => c.key === key)
    if (!card) return false
    if (sent) return true
    focused = key
    if (!card.enabled) return true
    const at = picks.indexOf(key)
    if (at >= 0) picks.splice(at, 1)
    else if (cp.mode.kind === "one") picks = [key]
    else if (picks.length < maxOf(cp)) picks.push(key)
    return true
}

export function isCardPicked(cp: CardPickView, key: string): boolean {
    return pickKey === keyOf(sending?.view ?? cp) && picks.includes(key)
}

function answerOf(view: GameView, cp: CardPickView, key: string): GameAction {
    const pc = view.pendingChoice!
    if (pc.kind === "card") return { type: "resolveChoice", cardIndex: Number(key) }
    if (pc.kind === "option" || cp.cards.find((c) => c.key === key)?.zone !== "field") return { type: "resolveChoice", option: key }
    return { type: "resolveChoice", instanceId: key }
}

// 欄の中を押したとき。欄の操作でなければ false。startPaying はコアが足りないときに支払いの画面へ移る（移ったら true）
export function onCardPickClick(target: HTMLElement, view: GameView, send: (a: GameAction) => void, startPaying: (cardIndex: number) => boolean): boolean {
    const cp = view.cardPick
    const el = target.closest<HTMLElement>("[data-pick-key], [data-pick-source], [data-pick-confirm]")
    if (!cp || !el || sent) return false
    if (el.dataset.pickKey !== undefined) return toggleCardPick(cp, el.dataset.pickKey)
    if (el.dataset.pickSource !== undefined) {
        focused = focused === "source" ? null : "source"
        return true
    }
    if (picks.length < minOf(cp)) return true
    const first = picks[0]!
    if (view.pendingChoice?.kind === "card" && cp.mode.kind === "one" && startPaying(Number(first))) return true
    sent = true
    if (cp.mode.kind === "order") {
        send({ type: "resolveChoice", order: [...picks] })
        return true
    }
    if (cp.mode.kind === "many") sending = { view: cp, last: first, rest: picks.slice(1) }
    send(answerOf(view, cp, first))
    return true
}

// 状態が届くたびに、描く前に呼ぶ。送った答えの続きがあれば次の1枚を送る
export function driveCardPick(view: GameView, send: (a: GameAction) => void): void {
    if (!sent) return
    const cp = view.pendingChoice?.pid === view.you ? view.cardPick : undefined
    const next = sending?.rest.shift()
    const canPick = (key: string): boolean => cp?.cards.some((c) => c.key === key && c.enabled) === true
    // 直前の1枚がまだ選べるなら、その答えは受け付けられていない。続きを送らず選び直してもらう
    if (sending && cp && next !== undefined && cp.source.cardId === sending.view.source.cardId && !canPick(sending.last) && canPick(next)) {
        sending.last = next
        send(answerOf(view, cp, next))
        return
    }
    reset("")
}

// サーバーが断ったとき、もう一度選べる状態に戻す
export function cancelCardPickSend(): void {
    if (sent) reset("")
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    e.className = cls
    if (text !== undefined) e.textContent = text
    return e
}

// 同じカードは1つにまとめて枚数を出す。押した分は1枚ずつ分け、順番を決めるときは押した順に左へ寄せる（2026-12-22 ユーザー）
function tilesOf(cp: CardPickView, chosen: string[]): { card: PickCard; count: number }[] {
    const tiles: { card: PickCard; count: number }[] = []
    const rest = cp.mode.kind === "order" ? cp.cards.filter((c) => !chosen.includes(c.key)) : cp.cards
    if (cp.mode.kind === "order") for (const k of chosen) tiles.push({ card: cp.cards.find((c) => c.key === k)!, count: 1 })
    const groups = new Map<string, { card: PickCard; count: number }>()
    for (const card of rest) {
        // 1枚だけ選ぶときは、どの1枚でも同じなので、押したあとも「×2」のまま分けない
        const alone = card.cardId === null || card.zone === "field" || (cp.mode.kind !== "one" && chosen.includes(card.key))
        const g = alone ? undefined : groups.get(`${card.cardId}|${card.zone}|${String(card.enabled)}`)
        if (g) {
            g.count++
            continue
        }
        const tile = { card, count: 1 }
        tiles.push(tile)
        if (!alone) groups.set(`${card.cardId}|${card.zone}|${String(card.enabled)}`, tile)
    }
    return tiles
}

function tileEl(cp: CardPickView, tile: { card: PickCard; count: number }, chosen: string[], focus: string | null, zones: boolean): HTMLButtonElement {
    const { card, count } = tile
    const b = el("button", "card-pick-card")
    b.dataset.pickKey = card.key
    b.dataset.pickZone = card.zone
    if (card.cardId === null) {
        const img = el("img", "card-pick-back")
        img.src = "/imgs/card-back.jpg"
        img.alt = "裏向きのカード"
        b.append(img)
    } else b.append(revealCardEl(card.cardId))
    const at = chosen.indexOf(card.key)
    if (at >= 0) {
        b.classList.add("is-picked")
        b.append(el("span", "card-pick-mark", cp.mode.kind === "order" ? String(at + 1) : "✓"))
    }
    if (!card.enabled) b.classList.add("is-off")
    if (focus === card.key) b.classList.add("is-focus")
    if (count > 1) b.append(el("span", "card-pick-count", `×${count}`))
    if (zones) b.append(el("span", "card-pick-zone", ZONE_LABELS[card.zone]))
    b.setAttribute("aria-pressed", String(at >= 0))
    return b
}

// 効果の番号が無い選択待ちは、直前の効果の通知の見出しで節を絞る（今の案内の帯と同じ）。絞れなければ全文
function sourceText(cp: CardPickView): string {
    const card = master(cp.source.cardId)
    const byNotice = cp.source.effectId === undefined ? extractEffectExcerptByHeading(card, "", activeEffectHeading(card.cardId)) : null
    return byNotice ?? triggerOrderEffectText(card, cp.source.effectId)
}

function sourceEl(cp: CardPickView): HTMLButtonElement {
    const card = master(cp.source.cardId)
    const b = el("button", "card-pick-src")
    b.dataset.pickSource = "1"
    b.dataset.wide = "何の効果かの行。どこを押しても全文が出る"
    const url = cardImageUrl(card.cardId, "md")
    if (url) {
        const img = el("img", "card-pick-src-art")
        img.src = url
        img.srcset = cardImageSrcset(card.cardId) ?? ""
        img.alt = ""
        img.onerror = () => img.remove()
        b.append(img)
    }
    const text = el("span", "card-pick-src-text")
    // 2行しか無いので、キーワードの札にせず文字だけで出す（札は1行の高さに収まらず、カード名にかぶる）
    text.textContent = sourceText(cp)
    const body = el("span", "card-pick-src-body")
    body.append(el("span", "card-pick-src-name", card.name), text)
    b.append(body)
    return b
}

function effectEl(cp: CardPickView, focus: string | null): HTMLDivElement {
    const box = el("div", "card-pick-effect")
    const picked = cp.cards.find((c) => c.key === focus)
    const id = focus === "source" ? cp.source.cardId : picked?.cardId
    if (id) {
        const card = master(id)
        box.append(el("div", "card-pick-effect-name", card.name))
        const text = el("div", "")
        text.innerHTML = effectInlineHtml((focus === "source" ? sourceText(cp) : card.effect) || "効果なし", escapeHtml, card.colors)
        box.append(text)
    } else box.append(el("div", "card-pick-hint", picked ? "裏向きのカードです" : "カードを押すと効果が出ます"))
    return box
}

function build(cp: CardPickView, chosen: string[], focus: string | null): { panel: HTMLDivElement; row: HTMLDivElement } {
    const panel = el("div", "card-pick")
    const ask = el("div", "card-pick-ask")
    const askText = el("span", "")
    askText.innerHTML = effectInlineHtml(cp.ask, escapeHtml)
    ask.append(el("span", `card-pick-audience is-${cp.audience}`, AUDIENCE_LABELS[cp.audience]), askText)
    const row = el("div", "card-pick-row")
    const zones = new Set(cp.cards.map((c) => c.zone)).size > 1
    for (const tile of tilesOf(cp, chosen)) row.append(tileEl(cp, tile, chosen, focus, zones))
    panel.append(sourceEl(cp), ask, row, effectEl(cp, focus))
    return { panel, row }
}

export function renderCardPick(host: HTMLElement, current: CardPickView): void {
    const cp = sending?.view ?? current
    if (!sent && pickKey !== keyOf(cp)) reset(keyOf(cp))
    const { panel, row } = build(cp, picks, focused)
    const foot = el("div", "card-pick-foot")
    if (cp.decline !== null) {
        const skip = el("button", "", cp.decline)
        skip.dataset.skipChoice = "1"
        skip.dataset.btnRole = "ghost"
        skip.disabled = sent
        foot.append(skip)
    }
    const max = maxOf(cp)
    const ok = el("button", "", max > 1 ? `決定（${picks.length}/${max}）` : "決定")
    ok.dataset.pickConfirm = "1"
    ok.dataset.btnRole = "primary"
    ok.dataset.wide = "片手で押す決定ボタン"
    ok.disabled = sent || picks.length < minOf(cp)
    foot.append(ok)
    panel.append(foot)
    host.append(panel)
    row.scrollLeft = rowScroll
    row.addEventListener("scroll", () => (rowScroll = row.scrollLeft))
}

// 見ているだけの人の欄。画面の上に出し、カードを押すと効果文だけが出る。× で閉じたら、その選択の間は出さない
export function renderCardPickWatch(view: GameView, onClose: () => void): void {
    const cp = view.pendingChoice && view.pendingChoice.pid !== view.you ? view.cardPick : undefined
    let panel = document.getElementById("card-pick-watch")
    if (!cp || watchClosed === keyOf(cp)) {
        if (!cp) watchClosed = ""
        panel?.remove()
        return
    }
    if (!panel) {
        panel = document.createElement("div")
        panel.id = "card-pick-watch"
        document.getElementById("game")?.append(panel)
        watchFocused = null
    }
    const oldRow = panel.querySelector<HTMLElement>(".card-pick-row")
    const left = oldRow?.scrollLeft ?? 0
    const built = build(cp, [], watchFocused)
    const close = el("button", "card-pick-close", "×")
    close.setAttribute("aria-label", "閉じる")
    built.panel.append(close)
    panel.replaceChildren(built.panel)
    built.row.scrollLeft = left
    panel.onclick = (e) => {
        const t = e.target as HTMLElement
        if (t.closest(".card-pick-close")) {
            watchClosed = keyOf(cp)
            onClose()
        } else if (t.closest("[data-pick-source]")) watchFocused = watchFocused === "source" ? null : "source"
        else watchFocused = t.closest<HTMLElement>("[data-pick-key]")?.dataset.pickKey ?? watchFocused
        renderCardPickWatch(view, onClose)
    }
}
