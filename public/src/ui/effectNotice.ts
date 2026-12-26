// 画面と同期する統一通知キュー（画面が正。古いステップの通知は出さず履歴にだけ残す）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { GameEvent, GameView, Phase } from "../../../server/src/type"
import { tr, trMessage, trText } from "../../../shared/i18n"
import { stepOrderIndex } from "../../../shared/rules/stepOrder"
import { escapeHtml, master } from "../renderer"
import { displayEffectSection, effectInlineHtml, effectSections } from "../effectText"
import { sideWord } from "./spectate"

export type NoticeKind = "effect" | "magic" | "burst" | "utrigger"

export interface NoticeInput {
    kind: NoticeKind
    mine: boolean
    title: string
    body: string
    icon?: "main" | "flash" | "burst" | undefined
    cardId?: string | undefined
    instanceId?: string | undefined
    logAt?: number | undefined
    effectHeading?: string | undefined
    // すでに別ステップへ進んだ描画にメイン専用イベントが混ざった場合でも古いステップ扱いできるようにする
    phaseOverride?: Phase | undefined
}

interface NoticeItem extends NoticeInput {
    id: number
    who: string // 持ち主の呼び方。観戦で上下を入れ替えても変わらないよう、積んだ時点で決める
    turn: number
    phase: Phase
    stepOrder: number
    phaseLabel: string
    endAt?: number
    // 効果で増えたログの行（「何が起きたか」）。履歴に残してもログ末尾60行から落ちないよう保持する
    resultBody?: string
    timer?: number
}

const MAX_VISIBLE = 4
const MAX_HISTORY = 120
// 同一ステップ内で溜まった通知は最大でも約1.8秒（2秒以内）で捌き切る
const MAX_DRAIN_MS = 1800
const MIN_DRAIN_INTERVAL_MS = 80
const MAX_DRAIN_INTERVAL_MS = 650
// 同一ステップ内は読める長さを確保し、ステップが進んだら即座に消す
const VISIBLE_MINE_MS = 6000
const VISIBLE_OPP_MS = 9000

const PHASE_LABELS: Record<Phase, string> = {
    start: "スタート",
    core: "コア",
    draw: "ドロー",
    refresh: "リフレッシュ",
    main: "メイン",
    attack: "アタック",
    end: "エンド",
}

let nextNoticeId = 1
let pendingQueue: NoticeItem[] = []
let visibleStack: NoticeItem[] = []
let noticeHistory: NoticeItem[] = []
let cuts: number[] = []
let drainTimer: number | undefined
let lastView: GameView | null = null
let lastGameId: string | null = null
let lastTurn = 0
let historyOpen = false

function stepOrderOf(view: GameView, phaseOverride?: Phase): number {
    return stepOrderIndex(view, phaseOverride)
}

function phaseLabelOf(view: GameView, phaseOverride?: Phase): string {
    const phase = phaseOverride ?? view.phase
    if (phase === "main" && phaseOverride === undefined && view.secondMainStep) return tr`第2メイン`
    return trText(PHASE_LABELS[phase])
}

function isStaleNotice(item: NoticeItem, view: GameView): boolean {
    if (view.turn !== item.turn) return view.turn > item.turn
    return stepOrderOf(view) > item.stepOrder
}

function isCardOnField(view: GameView, instanceId: string): boolean {
    for (const pid of ["p1", "p2"] as const) {
        const f = view.players[pid].field
        if (
            f.spirits.some((c) => c.instanceId === instanceId) ||
            f.ultimates.some((c) => c.instanceId === instanceId) ||
            nexusInstances(view.players[pid]).some((c) => c.instanceId === instanceId) ||
            f.combinedBraves.some((c) => c.instanceId === instanceId) ||
            (f.magics ?? []).some((c) => c.instanceId === instanceId)
        ) return true
    }
    return false
}

// 見出し行のある節の本文。見出し行は Lv1･Lv2『…』／【合体時】Lv2『…』のように行頭が見出しの形。
// 節の頭に付いた【封印時】だけの行も本文の先頭に出す（見出しだけでは封印時と分からない。#1761）
export function effectBodyText(cardId: string, heading: string | undefined): string {
    if (heading === undefined) return ""
    return displayEffectSection(master(cardId), (effect) => {
        for (const section of effectSections(effect)) {
            const start = section.findIndex((l) => l.startsWith(heading))
            if (start === -1) continue
            const rest = section[start]!.slice(heading.length).trim()
            return [...section.slice(0, start), rest, ...section.slice(start + 1)].filter((l) => l !== "").join("\n")
        }
        return ""
    })
}

// 本文は「何が起きたか」（この通知が出てから増えたログの行）を優先する。
// まだ何も起きていない（対象を選んでいる途中など）ときだけ効果文を出す（2026-11-24 今関さん指摘）
function freezeLogBodies(view: GameView): void {
    const first = view.logTotal - view.log.length
    const pc = view.pendingChoice
    const isResolved = (item: NoticeItem): boolean => {
        if (isStaleNotice(item, view)) return true
        if (pc == null) return true
        if (item.kind === "effect" && item.instanceId !== undefined) {
            return pc.selfInstanceId !== item.instanceId && pc.effectSource?.instanceId !== item.instanceId
        }
        return false
    }
    for (let i = 0; i < noticeHistory.length; i++) {
        const item = noticeHistory[i]!
        if (item.logAt === undefined) continue
        if (item.endAt === undefined && isResolved(item)) item.endAt = view.logTotal
        let nextNoticeLogAt = Infinity
        for (let j = i + 1; j < noticeHistory.length; j++) {
            const other = noticeHistory[j]!
            if (other.logAt !== undefined && other.logAt > item.logAt) {
                nextNoticeLogAt = other.logAt
                break
            }
        }
        const cut = cuts.find((n) => n > item.logAt!) ?? Infinity
        const end = Math.min(nextNoticeLogAt, cut, item.endAt ?? view.logTotal)
        if (end > item.logAt && item.logAt >= first) {
            const lines = view.log.slice(item.logAt - first, Math.max(0, end - first)).map(trMessage)
            if (lines.length > 0) item.resultBody = lines.join("\n")
        }
    }
}

function resolveBody(item: NoticeItem): string {
    if (item.resultBody !== undefined && item.resultBody !== "") return item.resultBody
    if (item.kind === "effect" && item.cardId !== undefined) return effectBodyText(item.cardId, item.effectHeading)
    return item.body
}

function timingIcon(kind: "main" | "flash" | "burst"): HTMLImageElement {
    const img = document.createElement("img")
    img.className = "timing-icon"
    img.src = `/imgs/timing/${kind}.png`
    img.alt = kind === "main" ? tr`メイン` : kind === "flash" ? tr`フラッシュ` : tr`バースト`
    return img
}

function ensureStackHost(): HTMLElement | null {
    let host = document.getElementById("effect-notice-stack")
    if (host) return host
    const parent = document.getElementById("game") ?? document.body
    host = document.createElement("div")
    host.id = "effect-notice-stack"
    host.setAttribute("aria-live", "polite")
    parent.appendChild(host)
    return host
}

function renderHistoryPanel(): void {
    let panel = document.getElementById("notice-history-panel")
    if (!historyOpen) {
        panel?.remove()
        return
    }
    if (!panel) {
        panel = document.createElement("div")
        panel.id = "notice-history-panel"
        const parent = document.getElementById("game") ?? document.body
        parent.appendChild(panel)
    }
    panel.innerHTML = ""
    const head = document.createElement("div")
    head.className = "notice-history-head"
    const title = document.createElement("span")
    title.className = "notice-history-title"
    title.textContent = tr`通知履歴（${noticeHistory.length}件）`
    const close = document.createElement("button")
    close.type = "button"
    close.className = "notice-history-close"
    close.setAttribute("aria-label", tr`通知履歴を閉じる`)
    close.textContent = "×"
    close.addEventListener("click", () => {
        historyOpen = false
        renderHistoryPanel()
    })
    head.append(title, close)
    panel.appendChild(head)

    const list = document.createElement("div")
    list.className = "notice-history-list"
    if (noticeHistory.length === 0) {
        const empty = document.createElement("div")
        empty.className = "notice-history-empty"
        empty.textContent = tr`まだ通知はありません`
        list.appendChild(empty)
    } else {
        for (let i = noticeHistory.length - 1; i >= 0; i--) {
            const item = noticeHistory[i]!
            const row = document.createElement("div")
            row.className = `notice-history-item notice-kind-${item.kind} ${item.mine ? "notice-mine" : "notice-opp"}`
            row.dataset.noticeTurn = String(item.turn)
            row.dataset.noticePhase = item.phase
            const meta = document.createElement("div")
            meta.className = "notice-meta"
            const badge = document.createElement("span")
            badge.className = `notice-phase-badge phase-${item.phase}`
            badge.textContent = item.phaseLabel
            const turn = document.createElement("span")
            turn.className = "notice-turn"
            turn.textContent = `T${item.turn}`
            meta.append(badge, turn)
            const t = document.createElement("div")
            t.className = "notice-card-title"
            t.innerHTML = effectInlineHtml(item.title, escapeHtml)
            if (item.icon) t.prepend(timingIcon(item.icon))
            row.append(meta, t)
            const bodyText = resolveBody(item)
            if (bodyText !== "") {
                const b = document.createElement("div")
                b.className = "notice-card-body"
                b.innerHTML = effectInlineHtml(bodyText, escapeHtml, item.cardId !== undefined ? master(item.cardId).colors : undefined)
                row.appendChild(b)
            }
            list.appendChild(row)
        }
    }
    panel.appendChild(list)
}

function toggleHistory(): void {
    historyOpen = !historyOpen
    renderHistoryPanel()
}

function updateSourceHighlight(view: GameView | null): void {
    document.querySelectorAll(".card.effect-source").forEach((el) => el.classList.remove("effect-source"))
    if (!view) return
    const latest = visibleStack[0]
    const id = latest?.instanceId
    if (id === undefined) return
    // 発生源のカードが今の GameView でまだ場にいる場合だけ光らせる
    if (!isCardOnField(view, id)) return
    document.querySelector(`.card[data-instance-id="${CSS.escape(id)}"]`)?.classList.add("effect-source")
}

function renderStack(): void {
    const host = ensureStackHost()
    if (!host) return
    host.innerHTML = ""

    if (visibleStack.length === 0) {
        if (noticeHistory.length > 0) {
            const btn = document.createElement("button")
            btn.type = "button"
            btn.id = "notice-history-btn"
            btn.className = "notice-history-pill"
            btn.textContent = tr`通知履歴 (${noticeHistory.length})`
            btn.addEventListener("click", toggleHistory)
            host.appendChild(btn)
        }
        updateSourceHighlight(lastView)
        return
    }

    for (const item of visibleStack) {
        const card = document.createElement("div")
        card.className = `notice-card notice-kind-${item.kind} ${item.mine ? "notice-mine" : "notice-opp"}`
        card.dataset.noticeId = String(item.id)
        card.dataset.noticeTurn = String(item.turn)
        card.dataset.noticePhase = item.phase
        card.setAttribute("role", "button")
        card.tabIndex = 0
        card.title = tr`クリックで通知履歴を開く`

        const meta = document.createElement("div")
        meta.className = "notice-meta"
        const badge = document.createElement("span")
        badge.className = `notice-phase-badge phase-${item.phase}`
        badge.textContent = item.phaseLabel
        const who = document.createElement("span")
        who.className = "notice-who"
        who.textContent = item.who
        const hint = document.createElement("span")
        hint.className = "notice-history-hint"
        hint.textContent = tr`履歴 ${noticeHistory.length}`
        meta.append(badge, who, hint)

        const t = document.createElement("div")
        t.className = "notice-card-title"
        t.innerHTML = effectInlineHtml(item.title, escapeHtml)
        if (item.icon) t.prepend(timingIcon(item.icon))

        card.append(meta, t)
        const bodyText = resolveBody(item)
        if (bodyText !== "") {
            const b = document.createElement("div")
            b.className = "notice-card-body"
            b.innerHTML = effectInlineHtml(bodyText, escapeHtml, item.cardId !== undefined ? master(item.cardId).colors : undefined)
            card.appendChild(b)
        }
        card.addEventListener("click", toggleHistory)
        card.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                toggleHistory()
            }
        })
        host.appendChild(card)
    }
    updateSourceHighlight(lastView)
}

function removeVisibleItem(id: number): void {
    const idx = visibleStack.findIndex((x) => x.id === id)
    if (idx === -1) return
    const [removed] = visibleStack.splice(idx, 1)
    if (removed?.timer !== undefined) clearTimeout(removed.timer)
    renderStack()
}

function pushToVisible(item: NoticeItem): void {
    if (lastView && isStaleNotice(item, lastView)) return
    visibleStack.unshift(item)
    while (visibleStack.length > MAX_VISIBLE) {
        const dropped = visibleStack.pop()
        if (dropped?.timer !== undefined) clearTimeout(dropped.timer)
    }
    const id = item.id
    item.timer = window.setTimeout(() => {
        if (lastView?.pendingChoice != null && item.kind === "effect") return
        removeVisibleItem(id)
    }, item.mine ? VISIBLE_MINE_MS : VISIBLE_OPP_MS)
    renderStack()
}

function drainIntervalMs(remaining: number): number {
    if (remaining <= 1) return MAX_DRAIN_INTERVAL_MS
    return Math.max(MIN_DRAIN_INTERVAL_MS, Math.min(MAX_DRAIN_INTERVAL_MS, Math.floor(MAX_DRAIN_MS / remaining)))
}

function scheduleDrain(): void {
    if (drainTimer !== undefined) return
    if (pendingQueue.length === 0) return
    const delay = drainIntervalMs(pendingQueue.length)
    drainTimer = window.setTimeout(() => {
        drainTimer = undefined
        drainOne()
    }, delay)
}

function drainOne(): void {
    while (pendingQueue.length > 0) {
        const next = pendingQueue.shift()!
        // 古いステップの通知は画面に出さず履歴にだけ残す
        if (lastView && isStaleNotice(next, lastView)) continue
        pushToVisible(next)
        break
    }
    if (pendingQueue.length > 0) scheduleDrain()
}

function resetIfNewGame(view: GameView): void {
    if (lastGameId !== null && (view.gameId !== lastGameId || view.turn < lastTurn)) {
        clearEffectNotice()
    }
    lastGameId = view.gameId
    lastTurn = view.turn
}

export function clearEffectNotice(): void {
    if (drainTimer !== undefined) {
        clearTimeout(drainTimer)
        drainTimer = undefined
    }
    for (const item of visibleStack) {
        if (item.timer !== undefined) clearTimeout(item.timer)
    }
    pendingQueue = []
    visibleStack = []
    noticeHistory = []
    cuts = []
    historyOpen = false
    document.getElementById("effect-notice-stack")?.remove()
    document.getElementById("notice-history-panel")?.remove()
    document.querySelectorAll(".card.effect-source").forEach((el) => el.classList.remove("effect-source"))
}

export function enqueueNotices(view: GameView, inputs: NoticeInput[]): void {
    if (inputs.length === 0) return
    resetIfNewGame(view)
    lastView = view
    let addedPending = false
    for (const input of inputs) {
        const item: NoticeItem = {
            ...input,
            id: nextNoticeId++,
            who: sideWord(input.mine, tr`自分`),
            turn: view.turn,
            phase: input.phaseOverride ?? view.phase,
            stepOrder: stepOrderOf(view, input.phaseOverride),
            phaseLabel: phaseLabelOf(view, input.phaseOverride),
        }
        // 履歴には必ず残す（ステップ進行で画面表示が飛ばされても履歴から追える）
        noticeHistory.push(item)
        if (noticeHistory.length > MAX_HISTORY) noticeHistory.shift()
        if (item.logAt !== undefined) cuts.push(item.logAt)
        if (!isStaleNotice(item, view)) {
            pendingQueue.push(item)
            addedPending = true
        }
    }
    freezeLogBodies(view)
    if (historyOpen) renderHistoryPanel()
    if (!addedPending) {
        renderStack()
        return
    }
    // 先頭は待たせず即座に出し、残りはキュー長に応じた短縮間隔で捌く
    if (drainTimer === undefined) {
        drainOne()
    } else {
        // キューが増えたら間隔を詰め直す
        clearTimeout(drainTimer)
        drainTimer = undefined
        scheduleDrain()
    }
}

// 描画のたびに呼ぶ。ステップが進んだ古い通知は画面とキューから即座に外し、発生源のカードが場にいるときだけ光らせ直す
export function syncEffectNotice(view: GameView, newEvents: GameEvent[]): void {
    resetIfNewGame(view)
    lastView = view

    for (const ev of newEvents) {
        if (ev.type === "magic" || ev.type === "burst" || ev.type === "burstMagicEffect" || ev.type === "effect") cuts.push(ev.logAt)
    }
    freezeLogBodies(view)
    const minUnresolvedLogAt = noticeHistory.reduce<number | undefined>((min, it) => {
        if (it.logAt === undefined || it.endAt !== undefined) return min
        return min === undefined ? it.logAt : Math.min(min, it.logAt)
    }, undefined)
    cuts = minUnresolvedLogAt === undefined ? [] : cuts.filter((n) => n > minUnresolvedLogAt)

    // 古いターン・ステップの通知をキューから落とす（履歴にはすでに残っている）
    pendingQueue = pendingQueue.filter((item) => !isStaleNotice(item, view))
    if (pendingQueue.length === 0 && drainTimer !== undefined) {
        clearTimeout(drainTimer)
        drainTimer = undefined
    }

    // 画面に出ている古いターン・ステップの通知も即座に外す
    const kept: NoticeItem[] = []
    let stackChanged = false
    for (const item of visibleStack) {
        if (isStaleNotice(item, view)) {
            if (item.timer !== undefined) clearTimeout(item.timer)
            stackChanged = true
        } else {
            kept.push(item)
        }
    }
    if (stackChanged) visibleStack = kept

    if (stackChanged || visibleStack.length > 0 || noticeHistory.length > 0) {
        renderStack()
    } else {
        updateSourceHighlight(view)
    }
    if (historyOpen) renderHistoryPanel()
    if (pendingQueue.length > 0 && drainTimer === undefined) scheduleDrain()
}

