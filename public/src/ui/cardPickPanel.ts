// カードから選ぶ欄（docs/design/CARD_PICK.md §3）。サーバーが作った CardPickView だけを見て描く。
// 押しただけでは送らず、印を付けて「決定」で送る。印は画面の中だけにあり、答えの形は選択待ちの種類のまま変えない
import type { CardPickView, CardPickZone, GameAction, GameView } from "../../../server/src/type"
import { cardName, cardText, tr, trMessage } from "../../../shared/i18n"
import { cardImageSrcset, cardImageUrl } from "../cardArt"
import { effectInlineHtml } from "../effectText"
import { activeEffectHtml, activeEffectThumb } from "./activeEffect"
import { escapeHtml, master, revealCardEl } from "../renderer"
import { isSpectating } from "./spectate"

type PickCard = CardPickView["cards"][number]
type Source = NonNullable<CardPickView["source"]>

function zoneLabel(zone: CardPickZone): string {
    switch (zone) {
        case "field": return tr`フィールド`
        case "hand": return tr`手札`
        case "trash": return tr`トラッシュ`
        case "tegamoto": return tr`手元`
        case "tegamotoFaceDown": return tr`裏向きの手元`
        case "kourinOrigin": return tr`煌臨元`
        case "burst": return tr`バースト`
        case "reveal": return tr`オープン`
        case "deck": return tr`デッキ`
        case "oppHandSeen":
        case "handOpen":
        case "oppHandHidden": return tr`相手の手札`
        case "oppTegamotoFaceDownHidden":
        case "oppTegamotoFaceDownSeen": return tr`相手の裏向きの手元`
    }
}

// 全部見せている手札は、二人とも見えていても場に公開したカードではない。持ち主から見れば自分の手札
function audienceLabel(cp: CardPickView, watching: boolean): string {
    if (!cp.cards.every((c) => c.zone === "handOpen")) {
        if (cp.audience === "both") return tr`二人に公開`
        if (cp.audience === "you") return tr`あなただけに見えています`
        return tr`裏向き`
    }
    return !watching ? tr`相手の手札` : isSpectating() ? tr`見せている手札` : tr`あなたの手札`
}

let pickKey = ""
let picks: string[] = []
let focused: string | null = null // 効果文を出しているカードの key。"source"＝何の効果か
let rowScroll = 0
let hoveredRebirthId: string | null = null
let peeking = false // 「盤面を見る」でたたんでいる
let rebirthFace: "front" | "back" = "back" // 《転醒》の候補の、どちらの面の効果を出しているか
// 「何枚か選ぶ」の答えは今までどおり1枚ずつ送る。送り終えるまでは、押したときの見た目のまま止めておく
let sending: { view: CardPickView; last: string; rest: string[] } | null = null
let sent = false
let watchClosed = ""
let watchFocused: string | null = null

const isRebirthPick = (cp: CardPickView): boolean => cp.cards.some((c) => c.rebirth !== undefined)

function syncRebirthFieldHighlight(instanceId: string | null): void {
    document.querySelectorAll(".card.rebirth-focus").forEach((c) => c.classList.remove("rebirth-focus"))
    if (!instanceId) return
    document.querySelectorAll(`.card[data-instance-id="${CSS.escape(instanceId)}"]`).forEach((c) => c.classList.add("rebirth-focus"))
}

export function activeRebirthInstanceId(cp: CardPickView): string | null {
    if (hoveredRebirthId !== null) return hoveredRebirthId
    const key = picks[0] ?? focused
    return cp.cards.find((c) => c.key === key)?.rebirth?.instanceId ?? null
}

export function clearRebirthFieldHighlight(): void {
    hoveredRebirthId = null
    syncRebirthFieldHighlight(null)
}

const keyOf = (cp: CardPickView): string => `${cp.source?.cardId ?? ""}|${cp.ask}|${cp.mode.kind}|${cp.cards.map((c) => c.key + (c.cardId ?? "")).join(",")}`

function reset(key: string): void {
    pickKey = key
    picks = []
    focused = null
    rowScroll = 0
    hoveredRebirthId = null
    rebirthFace = "back"
    peeking = false
    sending = null
    sent = false
    syncRebirthFieldHighlight(null)
}

function maxOf(cp: CardPickView): number {
    return cp.mode.kind === "one" ? 1 : cp.mode.kind === "many" ? cp.mode.max : cp.cards.filter((c) => c.enabled).length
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

function answerOf(view: GameView, _cp: CardPickView, key: string): GameAction {
    const pc = view.pendingChoice!
    if (pc.kind === "card") return { type: "resolveChoice", cardIndex: Number(key) }
    if (pc.kind === "option" || (pc.keepZonePick && (pc.options ?? []).includes(key))) return { type: "resolveChoice", option: key }
    return { type: "resolveChoice", instanceId: key }
}

// 欄の中を押したとき。欄の操作でなければ false。startPaying はコアが足りないときに支払いの画面へ移る（移ったら true）
export function onCardPickClick(target: HTMLElement, view: GameView, send: (a: GameAction) => void, startPaying: (cardIndex: number) => boolean): boolean {
    const cp = view.cardPick
    if (target.closest("[data-pick-peek]")) {
        peeking = !peeking
        return true
    }
    const face = target.closest<HTMLElement>("[data-rebirth-face]")?.dataset.rebirthFace
    if (face === "front" || face === "back") {
        rebirthFace = face
        return true
    }
    const el = target.closest<HTMLElement>("[data-pick-key], [data-pick-source], [data-pick-confirm]")
    if (!cp || !el || sent) return false
    if (el.dataset.pickKey !== undefined) return toggleCardPick(cp, el.dataset.pickKey)
    if (el.dataset.pickSource !== undefined) {
        focused = "source"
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
    if (sending && cp && next !== undefined && cp.source?.cardId === sending.view.source?.cardId && !canPick(sending.last) && canPick(next)) {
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
        const same = `${card.cardId}|${card.zone}|${card.note ?? ""}|${String(card.enabled)}`
        const alone = card.cardId === null || card.zone === "field" || (cp.mode.kind !== "one" && chosen.includes(card.key))
        const g = alone ? undefined : groups.get(same)
        if (g) {
            g.count++
            continue
        }
        const tile = { card, count: 1 }
        tiles.push(tile)
        if (!alone) groups.set(same, tile)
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
        img.alt = tr`裏向きのカード`
        b.append(img)
    } else b.append(revealCardEl(card.cardId))
    const at = chosen.indexOf(card.key)
    if (at >= 0) {
        b.classList.add("is-picked")
        b.append(el("span", "card-pick-mark", cp.mode.kind === "order" ? String(at + 1) : "✓"))
    }
    if (!card.enabled) b.classList.add(card.key.startsWith("taken:") ? "is-taken" : "is-off")
    if (focus === card.key) b.classList.add("is-focus")
    if (count > 1) b.append(el("span", "card-pick-count", `×${count}`))
    if (card.note !== undefined || zones) b.append(el("span", "card-pick-zone", card.note !== undefined ? trMessage(card.note) : zoneLabel(card.zone)))
    b.setAttribute("aria-pressed", String(at >= 0))
    return b
}

function sourceEl(source: Source): HTMLButtonElement {
    const card = master(source.cardId)
    const b = el("button", "card-pick-src")
    b.dataset.pickSource = "1"
    b.dataset.wide = "何の効果かの行。どこを押しても下の欄がこの効果の文に戻る"
    const thumb = activeEffectThumb(card, "card-pick-src-art")
    if (thumb) b.append(thumb)
    b.append(el("span", "card-pick-src-name", cardName(card)))
    return b
}

function rebirthTileEl(cp: CardPickView, card: PickCard, chosen: string[], focus: string | null): HTMLButtonElement {
    const rb = card.rebirth!
    const backCard = master(rb.backCardId)
    const b = el("button", "card-pick-card card-pick-rebirth-item")
    b.type = "button"
    b.dataset.pickKey = card.key
    b.dataset.pickZone = card.zone
    b.dataset.rebirthInstanceId = rb.instanceId

    const arts = el("div", "rebirth-arts")
    const frontWrap = el("div", "rebirth-art-face")
    if (card.cardId !== null) frontWrap.append(revealCardEl(card.cardId))
    const arrow = el("span", "rebirth-arrow", "→")
    arrow.setAttribute("aria-hidden", "true")
    const backWrap = el("div", "rebirth-art-face")
    backWrap.append(revealCardEl(rb.backCardId))
    arts.append(frontWrap, arrow, backWrap)

    const meta = el("div", "rebirth-meta")
    const dupMatch = card.key.match(/（\d+）/)
    const backNameText = dupMatch ? `${cardName(backCard)}${dupMatch[0]}` : cardName(backCard)
    meta.append(el("div", "rebirth-back-name", backNameText))

    const stats = el("div", "rebirth-stats")
    if (rb.willDeplete) {
        stats.append(el("span", "rebirth-deplete", tr`消滅します`), el("span", "rebirth-lv", "Lv0"))
    } else {
        const bpPart = rb.afterBp !== null ? ` / BP${rb.afterBp}` : ""
        stats.append(el("span", "rebirth-lv", `Lv${rb.afterLevel}${bpPart}`))
    }
    meta.append(stats)
    meta.append(el("div", "rebirth-cores", trMessage(rb.coresText)))
    if (rb.payText !== null) meta.append(el("div", "rebirth-pay", trMessage(rb.payText)))

    b.append(arts, meta)

    const at = chosen.indexOf(card.key)
    if (at >= 0) {
        b.classList.add("is-picked")
        b.append(el("span", "card-pick-mark", "✓"))
    }
    if (focus === card.key) b.classList.add("is-focus")
    b.setAttribute("aria-pressed", String(at >= 0))

    const onEnter = (): void => {
        hoveredRebirthId = rb.instanceId
        syncRebirthFieldHighlight(rb.instanceId)
    }
    const onLeave = (): void => {
        if (hoveredRebirthId === rb.instanceId) {
            hoveredRebirthId = null
            syncRebirthFieldHighlight(activeRebirthInstanceId(cp))
        }
    }
    b.addEventListener("pointerenter", onEnter)
    b.addEventListener("pointerleave", onLeave)
    b.addEventListener("focusin", onEnter)
    b.addEventListener("focusout", onLeave)
    return b
}

function effectEl(cp: CardPickView, focus: string | null): HTMLDivElement[] {
    const box = el("div", "card-pick-effect")
    const picked = cp.cards.find((c) => c.key === focus)
    if (isRebirthPick(cp)) {
        const rb = picked?.rebirth
        if (rb && picked.cardId !== null) {
            const tabs = el("div", "rebirth-face-tabs")
            for (const face of ["back", "front"] as const) {
                const t = el("button", rebirthFace === face ? "is-on" : "", face === "back" ? tr`転醒後の効果` : tr`転醒前の効果`)
                t.dataset.rebirthFace = face
                t.setAttribute("aria-pressed", String(rebirthFace === face))
                tabs.append(t)
            }
            // PC は前後を並べて出し、スマホは切り替えて片方だけを出す（card-pick.css）
            const faces = el("div", "rebirth-faces")
            for (const face of ["front", "back"] as const) {
                const card = master(face === "back" ? rb.backCardId : picked.cardId)
                const col = el("div", `rebirth-face-col${rebirthFace === face ? " is-on" : ""}`)
                const art = el("div", "rebirth-face-art")
                art.append(revealCardEl(card.cardId))
                const text = el("div", "")
                text.innerHTML = effectInlineHtml(cardText(card) || tr`効果なし`, escapeHtml, card.colors)
                const effect = el("div", "card-pick-effect")
                effect.append(el("div", "card-pick-effect-name", cardName(card)), text)
                col.append(el("div", "rebirth-face-label", face === "back" ? tr`転醒後` : tr`転醒前`), art, effect)
                faces.append(col)
            }
            return [tabs, faces]
        }
        box.append(el("div", "card-pick-hint", tr`候補を押すと、転醒前と転醒後の効果が出ます`))
        return [box]
    }
    // カードを押すまでは、今の効果の文を出しておく（上の行に短く切って出すと、何枚・何を選ぶかが切れて読めない）
    const source = picked ? null : cp.source
    const id = source?.cardId ?? picked?.cardId
    if (id) {
        const card = master(id)
        if (!source) box.append(el("div", "card-pick-effect-name", cardName(card)))
        if (!source && picked?.effectNote !== undefined) box.append(el("div", "card-pick-effect-note", trMessage(picked.effectNote)))
        const text = el("div", "")
        text.innerHTML = source ? activeEffectHtml(card, { by: "id", effectId: source.effectId }) : effectInlineHtml(cardText(card) || tr`効果なし`, escapeHtml, card.colors)
        box.append(text)
    } else box.append(el("div", "card-pick-hint", picked ? tr`裏向きのカードです` : tr`カードを押すと効果が出ます`))
    return [box]
}

function build(cp: CardPickView, chosen: string[], focus: string | null, watching = false): { panel: HTMLDivElement; row: HTMLDivElement } {
    const rebirth = isRebirthPick(cp)
    const panel = el("div", rebirth ? "card-pick is-rebirth" : "card-pick")
    const ask = el("div", "card-pick-ask")
    const row = el("div", "card-pick-row")
    if (rebirth) {
        const head = el("div", "card-pick-rebirth-head")
        const isZero = cp.cards.length > 0 && cp.cards.every((c) => c.rebirth?.rebirthName === "零転醒")
        head.append(
            el(
                "span",
                "card-pick-src-name",
                isZero
                    ? cp.cards.length === 1
                        ? tr`このカードを零転醒させますか？`
                        : tr`零転醒させるカードを選ぶ（使えるのは1枚だけ）`
                    : cp.cards.length === 1
                      ? tr`このカードを転醒させますか？`
                      : tr`転醒させるカードを選ぶ（使えるのは1枚だけ）`,
            ),
        )
        const sep = cp.ask.indexOf("：")
        const reason = sep > 0 ? cp.ask.slice(0, sep) : cp.ask
        const askText = el("span", "")
        askText.textContent = trMessage(reason)
        ask.append(askText)
        for (const card of cp.cards) {
            if (card.rebirth) row.append(rebirthTileEl(cp, card, chosen, focus))
        }
        panel.append(head, ask, row, ...effectEl(cp, focus))
        return { panel, row }
    }
    const askText = el("span", "")
    askText.innerHTML = effectInlineHtml(trMessage(cp.ask), escapeHtml)
    ask.append(el("span", `card-pick-audience is-${cp.audience}`, audienceLabel(cp, watching)), askText)
    const zones = new Set(cp.cards.map((c) => c.zone)).size > 1
    for (const tile of tilesOf(cp, chosen)) row.append(tileEl(cp, tile, chosen, focus, zones))
    if (cp.source) panel.append(sourceEl(cp.source))
    panel.append(ask, row, ...effectEl(cp, focus))
    return { panel, row }
}

export function renderCardPick(host: HTMLElement, current: CardPickView): void {
    const cp = sending?.view ?? current
    const rebirth = isRebirthPick(cp)
    if (!sent && pickKey !== keyOf(cp)) {
        reset(keyOf(cp))
        // 候補が1枚なら、押さなくても前後の効果を見て決められるようにする
        if (rebirth && cp.cards.length === 1) {
            focused = cp.cards[0]!.key
            picks = [focused]
        }
    }
    const { panel, row } = build(cp, picks, focused)
    const foot = el("div", "card-pick-foot")
    for (const opt of cp.others) {
        const b = el("button", "", trMessage(opt))
        b.dataset.option = opt
        if (rebirth) b.dataset.btnRole = "ghost"
        b.disabled = sent
        foot.append(b)
    }
    if (cp.decline !== null) {
        const skip = el("button", "", trMessage(cp.decline))
        skip.dataset.skipChoice = "1"
        skip.dataset.btnRole = "ghost"
        skip.disabled = sent
        foot.append(skip)
    }
    const max = maxOf(cp)
    const ok = el("button", "", max > 1 ? tr`決定（${picks.length}/${max}）` : tr`決定`)
    ok.dataset.pickConfirm = "1"
    ok.dataset.btnRole = "primary"
    ok.dataset.wide = "片手で押す決定ボタン"
    ok.disabled = sent || picks.length < minOf(cp)
    foot.append(ok)
    panel.append(foot)
    // PC は画面の真ん中に大きく出すので、場を見たいときにたためるようにする（スマホでは出さない）
    const peek = el("button", "card-pick-peek", peeking ? tr`選ぶ画面に戻る` : tr`盤面を見る`)
    peek.dataset.pickPeek = "1"
    panel.append(peek)
    panel.classList.toggle("is-peek", peeking)
    host.append(panel)
    if (rebirth) {
        row.scrollTop = rowScroll
        row.addEventListener("scroll", () => (rowScroll = row.scrollTop))
        syncRebirthFieldHighlight(activeRebirthInstanceId(cp))
    } else {
        row.scrollLeft = rowScroll
        row.addEventListener("scroll", () => (rowScroll = row.scrollLeft))
        clearRebirthFieldHighlight()
    }
}

// フラッシュの「転醒」ボタンを押した後に、前後の効果を見て決める欄。サーバーの選択待ちではないので、見出し以外は選ぶ欄と同じ形を画面で作る
export function rebirthFlashPick(view: GameView, instanceId: string): CardPickView | null {
    const hit = view.rebirthFlash?.find((r) => r.rebirth.instanceId === instanceId)
    if (!hit) return null
    return {
        source: null, ask: "フラッシュタイミング：", audience: "you", mode: { kind: "one" }, others: [], decline: "転醒しない",
        cards: [{ key: instanceId, cardId: hit.cardId, zone: "field", enabled: true, rebirth: hit.rebirth }],
    }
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
    const built = build(cp, [], watchFocused, true)
    const close = el("button", "card-pick-close", "×")
    close.setAttribute("aria-label", tr`閉じる`)
    built.panel.append(close)
    panel.replaceChildren(built.panel)
    built.row.scrollLeft = left
    panel.onclick = (e) => {
        const t = e.target as HTMLElement
        if (t.closest(".card-pick-close")) {
            watchClosed = keyOf(cp)
            onClose()
        } else if (t.closest("[data-pick-source]")) watchFocused = "source"
        else watchFocused = t.closest<HTMLElement>("[data-pick-key]")?.dataset.pickKey ?? watchFocused
        renderCardPickWatch(view, onClose)
    }
}
