// PC の対戦画面のプレイマット（ライフ・リザーブ・デッキ・トラッシュの枠）。狭い画面では CSS で隠し、情報の行が同じ数を出す
import type { GameView, PlayerId } from "../../../server/src/type"
import { lang, tr } from "../../../shared/i18n"
import { coreIcon } from "./coreIcon"
import { applyImagePool, takeImagePool, type ImagePool } from "../cardArt"
import { deferredStatOffset } from "./deferredStats"
import { markMillCount } from "./millCount"
import { coreZoneChoiceId, canAwakenFromReserve } from "../../../shared/rules"
import { hasUsableTrashAccel, hasUsableTrashKourin, hasUsableTrashMagic } from "../../../shared/rules/handUsage"
import { plannedOf } from "./coreSpreadDock"
import { paySourceSplitOf } from "./paying"
import { reservePayableNow, soulCoreSelectableOn, syncPayDelta } from "./payStages"
import type { UiState } from "../renderer"

const MAX_ICONS = 10

function slotOf(key: string, side: string, label: string, count: string): HTMLElement | null {
    const box = document.getElementById(`mat-${key}-${side}`)
    if (!box) return null
    box.className = "mat-box"
    for (const k of Object.keys(box.dataset)) delete box.dataset[k]
    const head = document.createElement("div")
    head.className = "mat-head"
    head.append(Object.assign(document.createElement("span"), { textContent: label }), Object.assign(document.createElement("span"), { className: "mat-n", textContent: count }))
    box.replaceChildren(head)
    return box
}

function soulImg(className: string): HTMLImageElement {
    return Object.assign(document.createElement("img"), { src: "/imgs/soulcore.png", className, alt: tr`[ソウルコア]` })
}

// ソウルコアがある場所では、PC は総数（.mat-n-total）、スマホの「アイコン×数」は通常コア数（.mat-n-normal）＋印で出す
function setCoreCount(box: HTMLElement, total: number, hasSoul: boolean): void {
    const nEl = box.querySelector<HTMLElement>(".mat-n")
    if (!nEl) return
    if (!hasSoul) {
        nEl.textContent = String(total)
        return
    }
    const normal = Math.max(0, total - 1)
    nEl.replaceChildren(
        Object.assign(document.createElement("span"), { className: "mat-n-total", textContent: String(total) }),
        Object.assign(document.createElement("span"), { className: "mat-n-normal", textContent: String(normal) }),
    )
    box.firstElementChild!.append(soulImg("soul-core-inline mat-head-soul"))
}

// soul＝n 個のうち1個がソウルコア。並びの最後の1個をソウルコアの絵にする
function cores(n: number, soul = false): HTMLDivElement {
    const row = document.createElement("div")
    row.className = "mat-cores"
    // 並べるのは MAX_ICONS 個まで。超えたら1個と「×N」で数を出す（並べきれず黙って切れていた）
    if (n > MAX_ICONS) {
        row.append(coreIcon(), Object.assign(document.createElement("span"), { className: "mat-core-count", textContent: `×${soul ? n - 1 : n}` }))
        if (soul) row.append(soulImg("core-icon"))
        return row
    }
    for (let i = 0; i < n; i++) row.appendChild(soul && i === n - 1 ? soulImg("core-icon") : coreIcon())
    return row
}

export function renderMat(view: GameView, ui: UiState, pid: PlayerId, isSelf: boolean): void {
    const side = isSelf ? "self" : "opp"
    // 枠を作り直す前にソウルコア等の <img> を控え、作り直した後に移し替える（ちらつき防止。#1592）
    const pool: ImagePool = new Map()
    for (const key of ["life", "reserve", "deck", "trash", "tegamoto"]) {
        const box = document.getElementById(`mat-${key}-${side}`)
        if (!box) continue
        for (const [k, list] of takeImagePool(box)) pool.set(k, [...(pool.get(k) ?? []), ...list])
    }
    const p = view.players[pid]
    const choices = view.pendingChoice?.pid === view.you ? (view.pendingChoice.candidates ?? []) : []
    const mark = (el: HTMLElement, id: string) => {
        if (!choices.includes(id)) return
        el.dataset.corezone = id
        el.classList.add("targetable", "clickable")
    }
    // コア取り除き spread：このゾーンから取った数（＋ドックでためた予定）をバッジで出す（#927）
    const spreadBadge = (el: HTMLElement | null, id: string) => {
        const pc = view.pendingChoice
        if (!el || !pc?.coreSpread || pc.pid !== view.you) return
        const n = (pc.coreSpread.picked.find((p) => p.id === id)?.count ?? 0) + plannedOf(ui, pc, id)
        if (n <= 0) return
        const badge = document.createElement("span")
        badge.className = "spread-badge mat-spread-badge"
        badge.textContent = `−${n}`
        el.appendChild(badge)
    }

    const displayLife = p.life + deferredStatOffset(pid, "life")
    const life = slotOf("life", side, tr`ライフ`, "")
    if (life) {
        life.classList.add("mat-life")
        const soulInLife = p.soulCore?.zone === "life"
        setCoreCount(life, displayLife, soulInLife)
        life.appendChild(cores(displayLife, soulInLife))
    }

    const reserve = slotOf("reserve", side, tr`リザーブ`, "")
    if (reserve) {
        reserve.classList.add("mat-reserve")
        const soulHere = p.soulCore?.zone === "reserve"
        setCoreCount(reserve, p.reserve, soulHere)
        reserve.appendChild(cores(p.reserve, soulHere))
        // renderInfo のリザーブ欄と同じ判定（コアの移動元・取り先として押せる）
        if (isSelf) {
            reserve.dataset.reserve = "self"
            const awakenInst = ui.awakenTarget !== null ? view.players[view.you].field.spirits.find((s) => s.instanceId === ui.awakenTarget) : undefined
            if (ui.awakenTarget !== null && canAwakenFromReserve(view, view.you, awakenInst) && p.reserve >= 1) reserve.classList.add("targetable", "clickable")
            if (ui.paying !== null && ui.paying.step !== undefined) {
                const resSplit = paySourceSplitOf(ui.paying, "reserve")
                if (reservePayableNow(view, ui.paying)) reserve.classList.add("targetable", "clickable")
                if (resSplit.normal > 0 || resSplit.soul > 0) reserve.classList.add("pay-source-active")
                syncPayDelta(reserve, reserve.querySelector<HTMLElement>(".mat-n"), p.reserve - (soulHere ? 1 : 0), resSplit, "reserve")
                // §8.4：リザーブのソウルコアを通常コアとは別の札として出し、この段で選べるときだけクリックで切り替え
                const stage = ui.paying.step
                const usedHere = stage === "cost" ? ui.paying.useSoulCore === true : ui.paying.placeSoulCore === true
                if (soulCoreSelectableOn(view, ui.paying, "reserve")) {
                    const soulBtn = document.createElement("button")
                    soulBtn.className = "soul-pay-badge mat-soul-pay-badge"
                    soulBtn.dataset.soulReserve = "1"
                    if (usedHere) {
                        soulBtn.classList.add("active")
                        if (stage === "place") soulBtn.classList.add("maintain")
                        soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${stage === "place" ? tr`置く` : tr`使う`}`
                    } else {
                        soulBtn.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}">${tr`使わない`}`
                    }
                    reserve.appendChild(soulBtn)
                }
            }
        }
        mark(reserve, coreZoneChoiceId("reserve", pid))
        spreadBadge(reserve, coreZoneChoiceId("reserve", pid))
    }

    const displayDeck = p.deckCount + deferredStatOffset(pid, "deck")
    const deck = slotOf("deck", side, tr`デッキ`, "")
    if (deck) {
        deck.classList.add("mat-deck")
        if (displayDeck === 0) deck.classList.add("is-empty")
        deck.dataset.millBox = pid
        markMillCount(deck.querySelector<HTMLElement>(".mat-n")!, "deck", pid, displayDeck, "", lang() === "en" ? "" : "枚")
        const body = document.createElement("div")
        body.className = "mat-deck-body"
        const stack = document.createElement("div")
        stack.className = "mat-deck-stack"
        body.appendChild(stack)
        deck.appendChild(body)
    }

    const displayTrash = Math.max(0, p.trashCards.length - deferredStatOffset(pid, "trash"))
    const trash = slotOf("trash", side, tr`トラッシュ`, "")
    if (trash) {
        trash.classList.add("mat-trash")
        if (isSelf && !view.spectating && ((view.trashSummonable?.length ?? 0) > 0 || (view.trashDeployable?.length ?? 0) > 0 || hasUsableTrashAccel(view, pid) || hasUsableTrashKourin(view, pid) || hasUsableTrashMagic(view, pid))) trash.classList.add("usable")
        const cards = document.createElement("div")
        cards.className = "mat-half"
        markMillCount(cards, "trash", pid, displayTrash, `${tr`カード`} `, lang() === "en" ? "" : "枚")
        trash.dataset.millBox = pid
        const co = document.createElement("div")
        co.className = "mat-half"
        co.append(coreIcon(), tr`コア ${p.trashCores}`)
        if (p.soulCore?.zone === "trash") {
            co.append(soulImg("soul-core-inline"))
        }
        mark(co, coreZoneChoiceId("trash", pid))
        spreadBadge(co, coreZoneChoiceId("trash", pid))
        trash.append(cards, co)
    }

    // 手元は PC では出さない（CSS）。スマホだけ、カードがあるときの欄。無いときは空にして場所も取らない
    const n = (p.tegamoto?.length ?? 0) + (p.tegamotoFaceDownCount ?? 0)
    const tegamoto = slotOf("tegamoto", side, tr`手元`, String(n))
    if (tegamoto && n === 0) {
        tegamoto.className = ""
        tegamoto.replaceChildren()
    }
    for (const key of ["life", "reserve", "deck", "trash", "tegamoto"]) {
        const box = document.getElementById(`mat-${key}-${side}`)
        if (box) applyImagePool(pool, box)
    }
}
