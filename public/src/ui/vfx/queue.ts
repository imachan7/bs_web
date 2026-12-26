// 連続自動処理の順次再生キュー＆「処理の流れ」チェーン・トラッカー
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { tr } from "../../../../shared/i18n"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { COLOR_CALLSIGN, CachedCardRect, SIGNATURE_PATTERNS, SignatureSpec, VfxMode, activeCutinTimer } from "./common"

// 0. 連続自動処理の順次再生キュー＆「処理の流れ」チェーン・トラッカー
//    - ほぼ全ての演出・ゲームイベントをこのキュー経由で順番に再生する
//    - 進行中のキューがある間に派生イベントが届いたら上書きせず末尾に追記する
// ---------------------------------------------------------------------------
export type VfxChainTone = "gold" | "crimson" | "blue" | "purple" | "green" | "neutral"

export interface VfxQueueStep {
    badge: string
    label: string
    detail?: string | undefined
    tone: VfxChainTone
    holdMs: number
    // true のとき stepHoldMs の引き伸ばし（×1.5・最低1100ms）をかけず holdMs どおりで進む（効果の結果の札）
    noStretch?: boolean | undefined
    derived?: boolean | undefined
    deferChoice?: boolean | undefined
    run: () => void
}

export const MAX_VFX_QUEUE_STEPS = 10
export let vfxQueueSteps: VfxQueueStep[] = []
export let vfxQueueIndex = -1
export let vfxQueueCompleted = false
export let vfxQueueTimer: number | null = null
export let vfxChainDismissTimer: number | null = null
export const vfxIdleListeners: Array<() => void> = []

export function notifyVfxQueueIdle(): void {
    if (vfxIdleListeners.length === 0) return
    const cbs = vfxIdleListeners.splice(0, vfxIdleListeners.length)
    for (const cb of cbs) cb()
}

// 現在の演出キューが再生中か（AI戦の次状態反映を演出完了まで待つために使う）
export function isVfxQueueBusy(): boolean {
    return !vfxQueueCompleted && vfxQueueSteps.length > 0 && vfxQueueIndex >= 0 && vfxQueueIndex < vfxQueueSteps.length
}

// 演出キューが完走またはスキップで終了した瞬間に1回呼ばれるコールバックを登録
export function onVfxQueueIdle(cb: () => void): void {
    if (!isVfxQueueBusy()) {
        cb()
        return
    }
    vfxIdleListeners.push(cb)
}

export function setChoiceDefer(active: boolean): void {
    document.getElementById("game")?.classList.toggle("vfx-choice-defer", active)
}

export function stopVfxQueue(notifyIdle = true): void {
    if (vfxQueueTimer !== null) {
        window.clearTimeout(vfxQueueTimer)
        vfxQueueTimer = null
    }
    if (vfxChainDismissTimer !== null) {
        window.clearTimeout(vfxChainDismissTimer)
        vfxChainDismissTimer = null
    }
    vfxQueueSteps = []
    vfxQueueIndex = -1
    vfxQueueCompleted = false
    setChoiceDefer(false)
    document.getElementById("pc-vfx-chain-tracker")?.remove()
    if (notifyIdle) notifyVfxQueueIdle()
}

export function buildChainItemEl(step: VfxQueueStep, idx: number): HTMLLIElement {
    const li = document.createElement("li")
    li.className = `pc-vfx-chain-item tone-${step.tone} is-pending${step.derived ? " is-derived" : ""}`
    li.dataset.idx = String(idx)

    if (step.derived) {
        const arrow = document.createElement("span")
        arrow.className = "pc-vfx-chain-branch"
        arrow.textContent = "↳"
        li.appendChild(arrow)
    }

    const num = document.createElement("span")
    num.className = "pc-vfx-chain-num"
    num.textContent = String(idx + 1)

    const badge = document.createElement("span")
    badge.className = "pc-vfx-chain-badge"
    badge.textContent = step.badge

    const textWrap = document.createElement("span")
    textWrap.className = "pc-vfx-chain-text"

    const label = document.createElement("span")
    label.className = "pc-vfx-chain-label"
    label.textContent = step.label
    textWrap.appendChild(label)

    if (step.detail) {
        const detail = document.createElement("span")
        detail.className = "pc-vfx-chain-detail"
        detail.textContent = step.detail
        textWrap.appendChild(detail)
    }

    const bar = document.createElement("span")
    bar.className = "pc-vfx-chain-bar"
    bar.style.setProperty("--hold-ms", `${step.holdMs}ms`)

    li.append(num, badge, textWrap, bar)
    return li
}

export function renderChainTracker(): HTMLElement | null {
    const host = document.getElementById("game")
    if (!host) return null
    document.getElementById("pc-vfx-chain-tracker")?.remove()

    const box = document.createElement("aside")
    box.id = "pc-vfx-chain-tracker"
    box.className = "pc-vfx-chain-tracker"
    box.setAttribute("aria-live", "polite")

    const head = document.createElement("div")
    head.className = "pc-vfx-chain-head"

    const title = document.createElement("span")
    title.className = "pc-vfx-chain-title"
    title.textContent = tr`処理の流れ`

    const count = document.createElement("span")
    count.className = "pc-vfx-chain-count"
    count.textContent = `1 / ${vfxQueueSteps.length}`

    const nextBtn = document.createElement("button")
    nextBtn.type = "button"
    nextBtn.className = "pc-vfx-chain-btn"
    nextBtn.textContent = tr`次へ`
    nextBtn.addEventListener("click", () => advanceVfxQueue())

    const skipBtn = document.createElement("button")
    skipBtn.type = "button"
    skipBtn.className = "pc-vfx-chain-btn ghost"
    skipBtn.textContent = tr`スキップ`
    skipBtn.addEventListener("click", () => stopVfxQueue())

    head.append(title, count, nextBtn, skipBtn)

    const list = document.createElement("ol")
    list.className = "pc-vfx-chain-list"
    vfxQueueSteps.forEach((step, idx) => {
        list.appendChild(buildChainItemEl(step, idx))
    })

    box.append(head, list)
    host.appendChild(box)
    return box
}

export function updateChainTrackerUI(doneAll: boolean): void {
    const box = document.getElementById("pc-vfx-chain-tracker")
    if (!box) return
    const total = vfxQueueSteps.length
    const countEl = box.querySelector(".pc-vfx-chain-count")
    if (countEl) {
        countEl.textContent = doneAll ? tr`解決完了 (${total}件)` : `${Math.min(vfxQueueIndex + 1, total)} / ${total}`
    }
    box.classList.toggle("is-complete", doneAll)
    const nextBtn = box.querySelector<HTMLButtonElement>(".pc-vfx-chain-btn:not(.ghost)")
    if (nextBtn) nextBtn.style.display = doneAll ? "none" : ""
    const skipBtn = box.querySelector<HTMLButtonElement>(".pc-vfx-chain-btn.ghost")
    if (skipBtn) skipBtn.textContent = doneAll ? tr`閉じる` : tr`スキップ`

    const items = box.querySelectorAll<HTMLLIElement>(".pc-vfx-chain-item")
    items.forEach((li, idx) => {
        li.classList.remove("is-done", "is-active", "is-pending")
        if (doneAll || idx < vfxQueueIndex) {
            li.classList.add("is-done")
        } else if (idx === vfxQueueIndex) {
            li.classList.add("is-active")
            li.scrollIntoView({ block: "nearest", behavior: "smooth" })
        } else {
            li.classList.add("is-pending")
        }
    })
}

// 演出と演出の間。各演出の holdMs のままだと次々に出て何が起きたか追えなかった（2026-12-03 ユーザー指摘）ので、全体を伸ばす
// バースト・Uトリガーのように元から長い演出（1.5秒以上）は伸ばさない（伸ばすと長すぎた。同日ユーザー指摘）
const VFX_PACE = 1.5
const VFX_MIN_HOLD_MS = 1100
const VFX_LONG_MS = 1500
function stepHoldMs(step: VfxQueueStep): number {
    // 効果の結果の札は引き伸ばさない（2026-12-03 ユーザー指摘：ドロー・トラッシュから戻すだけで待たされて不快）
    if (step.noStretch) return step.holdMs
    return step.holdMs >= VFX_LONG_MS ? step.holdMs : Math.max(step.holdMs * VFX_PACE, VFX_MIN_HOLD_MS)
}

export function advanceVfxQueue(): void {
    if (vfxQueueTimer !== null) {
        window.clearTimeout(vfxQueueTimer)
        vfxQueueTimer = null
    }
    vfxQueueIndex++
    if (vfxQueueIndex >= vfxQueueSteps.length) {
        vfxQueueCompleted = true
        setChoiceDefer(false)
        updateChainTrackerUI(true)
        if (vfxChainDismissTimer !== null) window.clearTimeout(vfxChainDismissTimer)
        vfxChainDismissTimer = window.setTimeout(() => stopVfxQueue(false), 2400)
        // 知らせるのは片付けのタイマーを張った後。知らせた先で次の列が始まるので、後から張ると再生中の次の列を途中で消し、
        // 終わりの合図も出ずに AI 戦が止まる（2026-12-27。#2186）
        notifyVfxQueueIdle()
        return
    }
    vfxQueueCompleted = false
    const step = vfxQueueSteps[vfxQueueIndex]!
    // 残りのステップに deferChoice（Uトリガー判定・バースト・マジック等）があれば、その判定が終わるまで選択UIを伏せてネタバレを防ぐ
    const stillDeferring = vfxQueueSteps.slice(vfxQueueIndex).some((s) => s.deferChoice === true)
    setChoiceDefer(stillDeferring)
    updateChainTrackerUI(false)
    // 演出が例外で落ちても次へ進むよう、先にタイマーを張る
    vfxQueueTimer = window.setTimeout(() => advanceVfxQueue(), stepHoldMs(step))
    step.run()
}

// 演出ステップをキューに投入する。
// replace=false（既定）のとき、未完走のキューが動いていれば上書きせず末尾へ派生ステップとして継ぎ足す。
export function enqueueVfxSteps(steps: VfxQueueStep[], replace = false): void {
    if (steps.length === 0) return

    const canAppend = !replace && !vfxQueueCompleted && vfxQueueSteps.length > 0 && vfxQueueIndex >= 0 && vfxQueueIndex < vfxQueueSteps.length
    if (canAppend) {
        const room = Math.max(0, MAX_VFX_QUEUE_STEPS - vfxQueueSteps.length)
        const toAdd = steps.slice(0, room).map((s) => ({ ...s, derived: s.derived ?? true }))
        if (toAdd.length === 0) return

        const startIdx = vfxQueueSteps.length
        vfxQueueSteps.push(...toAdd)

        // 追記したステップに deferChoice があれば、今のステップの終了（次の advanceVfxQueue）を待たずに選択UIを伏せる。
        // 再計算は advance のタイミングでしか走らないため、このままだとバースト等の支払い・対象選択のUIが演出より先に見えた（2026-12-09 ユーザー指摘）
        setChoiceDefer(vfxQueueSteps.slice(vfxQueueIndex).some((s) => s.deferChoice === true))

        const existingBox = document.getElementById("pc-vfx-chain-tracker")
        if (!existingBox) {
            // 単発実行中だったところに派生イベントが繋がった：ここでトラッカーを展開する
            renderChainTracker()
        } else {
            const list = existingBox.querySelector(".pc-vfx-chain-list")
            if (list) {
                toAdd.forEach((s, i) => list.appendChild(buildChainItemEl(s, startIdx + i)))
            }
        }
        updateChainTrackerUI(false)
        return
    }

    stopVfxQueue(false)
    vfxQueueSteps = steps.slice(0, MAX_VFX_QUEUE_STEPS)
    vfxQueueIndex = -1
    vfxQueueCompleted = false
    if (vfxQueueSteps.length >= 2) {
        renderChainTracker()
    }
    advanceVfxQueue()
}

export function playVfxQueue(steps: VfxQueueStep[]): void {
    enqueueVfxSteps(steps, true)
}

export function currentVfxMode(): VfxMode {
    const raw = document.documentElement.dataset.vfx
    if (raw === "minimal" || raw === "off") return raw
    return "on"
}

export function isPcVfxEnabled(): boolean {
    if (typeof window === "undefined") return false
    if (currentVfxMode() === "off") return false
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
    return true
}

export function ensureLayers(): { overlay: HTMLDivElement; svg: SVGSVGElement } | null {
    // #game は相手陣地・自分陣地の両方を包む最上位コンテナ
    const host = document.getElementById("game")
    if (!host) return null
    let overlay = document.getElementById("pc-vfx-layer") as HTMLDivElement | null
    if (!overlay) {
        overlay = document.createElement("div")
        overlay.id = "pc-vfx-layer"
        overlay.setAttribute("aria-hidden", "true")
        host.appendChild(overlay)
    }
    let svg = document.getElementById("pc-vfx-svg") as SVGSVGElement | null
    if (!svg) {
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
        svg.id = "pc-vfx-svg"
        svg.setAttribute("aria-hidden", "true")
        overlay.appendChild(svg)
    }
    return { overlay, svg }
}

export function collectFieldInstances(view: GameView): Array<{ pid: PlayerId; inst: CardInstance; kind: "spirit" | "ultimate" | "nexus" | "brave" }> {
    const out: Array<{ pid: PlayerId; inst: CardInstance; kind: "spirit" | "ultimate" | "nexus" | "brave" }> = []
    for (const pid of ["p1", "p2"] as const) {
        const f = view.players[pid].field
        for (const inst of f.spirits) out.push({ pid, inst, kind: "spirit" })
        for (const inst of f.ultimates) out.push({ pid, inst, kind: "ultimate" })
        for (const inst of nexusInstances(view.players[pid])) out.push({ pid, inst, kind: "nexus" })
        for (const inst of f.combinedBraves) out.push({ pid, inst, kind: "brave" })
    }
    return out
}

const KENJIN_BRAVE_EMBLEM_IDS = new Set([
    "BS19-X07", "BS19-X08",
    "BS20-X07", "BS20-X08",
    "BS21-X07", "BS21-X08",
    "BS22-X07", "BS22-X08",
    "BS23-X07", "BS23-X08",
    "SD10-X02", "SD11-X02",
])

// 名前を大きく出す演出は X 系のレアとデッキの切り札だけ。アルティメット全部・コスト5以上・M レアにも出ていて多すぎた（2026-12-02 ユーザー指摘）
export function resolveAceSpec(card: CardData, manualCovers: Set<string>): SignatureSpec | null {
    const rarity = card.rarity.trim().toUpperCase()
    // 「X,PX」のように複数のレアリティを持つカードがある
    const isHighRarity = rarity.split(",").some((r) => ["X", "XX", "PX", "CX", "GX"].includes(r))
    const isCover = manualCovers.has(card.cardId)
    if (!isHighRarity && !isCover) return null

    const primary = card.colors[0] ?? "red"
    const emblem = KENJIN_BRAVE_EMBLEM_IDS.has(card.cardId)
        ? `/imgs/vfx/kenjin/${primary}.webp`
        : undefined

    const signature = SIGNATURE_PATTERNS.find((entry) => entry.match(card))
    if (signature) return emblem ? { ...signature.spec, emblem } : signature.spec
    if (isCover) {
        return { callSign: "切り札降臨", subtitle: "デッキエース 召喚", accent: "gold", ...(emblem ? { emblem } : {}) }
    }
    const subtitle =
        card.type === "brave"
            ? `${rarity}レア ブレイヴ召喚`
            : card.type === "nexus"
                ? `${rarity}レア ネクサス配置`
                : `${rarity}レア 降臨`
    return { callSign: COLOR_CALLSIGN[primary], subtitle, accent: "gold", ...(emblem ? { emblem } : {}) }
}

export function primaryColorOf(inst: CardInstance, card: CardData): Color {
    const cols = instColors(inst)
    return cols[0] ?? card.colors[0] ?? "red"
}

export function secondaryColorOf(inst: CardInstance, card: CardData): Color {
    const cols = instColors(inst)
    return cols[1] ?? card.colors[1] ?? cols[0] ?? card.colors[0] ?? "red"
}

export function cardElementById(instanceId: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(`.card[data-instance-id="${CSS.escape(instanceId)}"]`)
}

// 盤面要素の相対座標（#pc-vfx-layer 基準）を取得する
export function centerInBoard(el: Element): { x: number; y: number; rect: DOMRect } | null {
    const layer = document.getElementById("pc-vfx-layer") ?? document.getElementById("game")
    if (!layer) return null
    const br = layer.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) return null
    return {
        x: r.left - br.left + r.width / 2,
        y: r.top - br.top + r.height / 2,
        rect: r,
    }
}

// 現在のフィールド上カード位置をスナップショット記録（次フレームで破壊/バウンスされた際の発生座標に使う）
export function captureCardRects(allInsts: ReturnType<typeof collectFieldInstances>): Map<string, CachedCardRect> {
    const map = new Map<string, CachedCardRect>()
    for (const item of allInsts) {
        const el = cardElementById(item.inst.instanceId)
        if (!el) continue
        const pos = centerInBoard(el)
        if (!pos) continue
        const card = master(item.inst.cardId)
        map.set(item.inst.instanceId, {
            x: pos.x,
            y: pos.y,
            w: pos.rect.width,
            h: pos.rect.height,
            color: primaryColorOf(item.inst, card),
            name: card.name,
            pid: item.pid,
        })
    }
    return map
}

export function clearActiveCenterCutin(overlay: HTMLDivElement): void {
    overlay.querySelector(".pc-vfx-cutin")?.remove()
    overlay.querySelector(".pc-vfx-magic-stage")?.remove()
    overlay.querySelector(".pc-vfx-burst-stage")?.remove()
    overlay.querySelector(".pc-vfx-ut-stage")?.remove()
    if (activeCutinTimer.current !== null) {
        window.clearTimeout(activeCutinTimer.current)
        activeCutinTimer.current = null
    }
}

// ---------------------------------------------------------------------------
