// AI 対戦時の状態キュー・表示ペーシング・行動ハイライト（Worker AI / サーバーフォールバック AI 共通）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { battleSides } from "../../../shared/rules/battleSides"
import type { GameEvent, GameView, PlayerId } from "../../../server/src/type"
import { isVfxQueueBusy, onVfxQueueIdle, stopVfxQueue } from "./battleVfx"

// 1つの状態を見せる最低時間（ms）。調整しやすいようにここへ集約する
export const AI_PACING_MS = {
    quiet: 0,
    basic: 800,
    action: 1100,
    effect: 1300,
    winner: 0,
} as const

const WATCHDOG_MS = 8000
// 自分の操作で場に出たカードを、演出が終わってから相手の次の処理まで見せておく時間。無いと、召喚の演出が終わった瞬間に
// 相手のバーストで消えて、何が出て何をされたのか分からない（2026-12-27 ユーザー指摘）
const OWN_ENTER_HOLD_MS = 900
const STEP_LABEL_EXTRA_MS = 900

function opponentOf(pid: PlayerId): PlayerId {
    return pid === "p1" ? "p2" : "p1"
}

function maxEventSeq(view: GameView): number {
    let max = 0
    for (const ev of view.events) {
        if (ev.seq > max) max = ev.seq
    }
    return max
}

// 前の盤面のログの最後の行より後ろが、この手で増えた行（ログは末尾60行だけ届く）
export function newLogLines(prev: string[], next: string[]): string[] {
    const last = prev[prev.length - 1]
    if (last === undefined) return []
    const i = next.lastIndexOf(last)
    return (i === -1 ? next.slice(-2) : next.slice(i + 1)).filter((l) => !l.startsWith("――"))
}

function eventHoldMs(ev: GameEvent): number {
    switch (ev.type) {
        case "effect":
        case "uTrigger":
        case "destroy":
        case "returnToHand":
        case "returnToDeck":
            return AI_PACING_MS.effect
        case "summon":
        case "magic":
        case "burst":
        case "burstMagicEffect":
            return AI_PACING_MS.action
        default:
            return AI_PACING_MS.basic
    }
}

// 前の状態との差分から、この状態を画面に残す最低表示時間を決める
export function classifyAiStepMs(prev: GameView | null, next: GameView): number {
    if (next.winner !== null) return AI_PACING_MS.winner
    if (prev === null) return AI_PACING_MS.quiet
    const prevSeq = maxEventSeq(prev)
    const newEvents = next.events.filter((ev) => ev.seq > prevSeq)
    let ms: number = AI_PACING_MS.quiet
    for (const ev of newEvents) {
        ms = Math.max(ms, eventHoldMs(ev))
    }
    const attackChanged = next.battle !== null && (prev.battle === null || prev.battle.attackerInstanceId !== next.battle.attackerInstanceId)
    const blockChanged = Boolean(next.battle?.blockerInstanceId) && prev.battle?.blockerInstanceId !== next.battle?.blockerInstanceId
    if (attackChanged || blockChanged) {
        ms = Math.max(ms, AI_PACING_MS.action)
    }
    if (ms === AI_PACING_MS.quiet && newLogLines(prev.log, next.log).length > 0) {
        ms = AI_PACING_MS.basic
    }
    return ms
}

function fieldInstanceIds(view: GameView, pid: PlayerId): Set<string> {
    const f = view.players[pid].field
    const ids = new Set<string>()
    for (const s of [...f.spirits, ...f.ultimates]) ids.add(s.instanceId)
    for (const n of nexusInstances(view.players[pid])) ids.add(n.instanceId)
    return ids
}

// AI がこの手で行動した・新規に出したカードの instanceId を集める
function collectAiHighlightIds(prev: GameView | null, next: GameView): string[] {
    if (prev === null) return []
    const opp = opponentOf(next.you)
    const ids = new Set<string>()
    const prevSeq = maxEventSeq(prev)
    for (const ev of next.events) {
        if (ev.seq <= prevSeq || ev.pid !== opp) continue
        if ("instanceId" in ev && ev.instanceId !== undefined) ids.add(ev.instanceId)
    }
    if (next.battle !== null) {
        const { attackerPid, defenderPid } = battleSides(next)
        const attackChanged = prev.battle === null || prev.battle.attackerInstanceId !== next.battle.attackerInstanceId
        if (attackChanged && attackerPid === opp) ids.add(next.battle.attackerInstanceId)
        const blockerId = next.battle.blockerInstanceId
        if (blockerId !== null && blockerId !== undefined && prev.battle?.blockerInstanceId !== blockerId && (next.battle.blockerPid ?? defenderPid) === opp) {
            ids.add(blockerId)
        }
    }
    const prevOppIds = fieldInstanceIds(prev, opp)
    for (const id of fieldInstanceIds(next, opp)) {
        if (!prevOppIds.has(id)) ids.add(id)
    }
    return [...ids]
}

export interface AiPacer {
    push(nextView: GameView): void
    pending(): boolean
    flush(): void
    reset(): void
    markOwnAction(): void
    clearOwnAction(): void
}

export function createAiPacer(onApply: (v: GameView) => void): AiPacer {
    const queue: GameView[] = []
    let draining = false
    let lastApplied: GameView | null = null
    let lastAppliedAt = 0
    let lastHoldMs = 0
    let expectOwnState = false
    let ownEntered = false
    let drainTimer: number | null = null
    let watchdogTimer: number | null = null
    let stepLabelTimer: number | null = null
    let highlightTimer: number | null = null
    let activeHighlightIds: string[] = []

    const setBusy = (busy: boolean): void => {
        document.getElementById("game")?.classList.toggle("ai-pacing-busy", busy)
    }

    const markHighlight = (ids: string[]): void => {
        for (const id of ids) {
            const el = document.querySelector<HTMLElement>(`.card[data-instance-id="${CSS.escape(id)}"]`)
            if (el) el.classList.add("ai-action-highlight")
        }
    }

    const clearHighlight = (): void => {
        if (highlightTimer !== null) {
            window.clearTimeout(highlightTimer)
            highlightTimer = null
        }
        activeHighlightIds = []
        document.querySelectorAll(".ai-action-highlight").forEach((el) => el.classList.remove("ai-action-highlight"))
    }

    const applyHighlight = (ids: string[], holdMs: number): void => {
        clearHighlight()
        if (ids.length === 0) return
        activeHighlightIds = ids
        markHighlight(ids)
        highlightTimer = window.setTimeout(clearHighlight, Math.max(holdMs, AI_PACING_MS.basic))
    }

    const showStepLabel = (lines: string[], holdMs: number): void => {
        if (lines.length === 0) return
        let el = document.getElementById("ai-step-label")
        if (!el) {
            el = document.createElement("div")
            el.id = "ai-step-label"
            el.setAttribute("role", "status")
            document.body.appendChild(el)
        }
        el.textContent = lines.slice(0, 2).join("　")
        el.classList.add("show")
        if (stepLabelTimer !== null) window.clearTimeout(stepLabelTimer)
        stepLabelTimer = window.setTimeout(() => {
            stepLabelTimer = null
            el?.classList.remove("show")
        }, Math.max(holdMs, AI_PACING_MS.basic) + STEP_LABEL_EXTRA_MS)
    }

    const clearDrainTimer = (): void => {
        if (drainTimer !== null) {
            window.clearTimeout(drainTimer)
            drainTimer = null
        }
    }

    const clearWatchdog = (): void => {
        if (watchdogTimer !== null) {
            window.clearTimeout(watchdogTimer)
            watchdogTimer = null
        }
    }

    const apply = (v: GameView, paced: boolean): void => {
        const prev = lastApplied
        const holdMs = paced ? classifyAiStepMs(prev, v) : AI_PACING_MS.quiet
        if (paced) clearHighlight()
        if (paced && prev !== null) {
            const aiName = v.players[opponentOf(v.you)].name
            const lines = newLogLines(prev.log, v.log).map((l) => l.split(aiName).join("相手"))
            const main = lines.filter((l) => !l.includes("支払った"))
            showStepLabel(main.length > 0 ? main : lines, holdMs)
        }
        onApply(v)
        if (paced && prev !== null) {
            applyHighlight(collectAiHighlightIds(prev, v), holdMs)
        } else if (!paced && highlightTimer !== null && activeHighlightIds.length > 0) {
            // 非 paced の再描画で DOM が作り直されても、タイマー満了までは今の金枠を残す
            markHighlight(activeHighlightIds)
        }
        lastApplied = v
        lastAppliedAt = Date.now()
        lastHoldMs = holdMs
    }

    const drain = (): void => {
        if (draining) return
        clearDrainTimer()
        draining = true
        while (queue.length > 0) {
            if (isVfxQueueBusy()) {
                draining = false
                onVfxQueueIdle(() => {
                    if (ownEntered) lastAppliedAt = Date.now()
                    drain()
                })
                return
            }
            if (ownEntered) {
                ownEntered = false
                lastHoldMs = OWN_ENTER_HOLD_MS
            }
            const next = queue[0]!
            const nextHold = classifyAiStepMs(lastApplied, next)
            // 前の状態が静かな手（コア1個移動など）なら待たずに次へ進む
            const wait = lastHoldMs === 0 || (nextHold === 0 && lastHoldMs <= AI_PACING_MS.basic)
                ? 0
                : lastAppliedAt + lastHoldMs - Date.now()
            if (wait > 0) {
                draining = false
                drainTimer = window.setTimeout(drain, wait)
                return
            }
            try {
                apply(queue.shift()!, true)
            } catch (e) {
                // 1つの盤面の描画が落ちても、残りの盤面を出し続ける
                draining = false
                drainTimer = window.setTimeout(drain, 0)
                throw e
            }
        }
        draining = false
        clearWatchdog()
        setBusy(false)
    }

    // 演出の終わりの合図が来なくても止まったままにしない（再生中の演出は止めない）
    const armWatchdog = (): void => {
        if (watchdogTimer !== null) return
        watchdogTimer = window.setTimeout(() => {
            watchdogTimer = null
            if (queue.length === 0) return
            if (!isVfxQueueBusy()) drain()
            if (queue.length > 0) armWatchdog()
        }, WATCHDOG_MS)
    }

    return {
        push(nextView: GameView): void {
            if (nextView.winner !== null) {
                queue.length = 0
                clearDrainTimer()
                clearWatchdog()
                apply(nextView, false)
                setBusy(false)
                return
            }
            const mine = expectOwnState
            expectOwnState = false
            // 自分の操作の直後は演出中でも待たせず即反映する
            if (mine && queue.length === 0) {
                const before = lastApplied === null ? null : fieldInstanceIds(lastApplied, nextView.you)
                ownEntered = before !== null && [...fieldInstanceIds(nextView, nextView.you)].some((id) => !before.has(id))
                apply(nextView, false)
                return
            }
            queue.push(nextView)
            setBusy(true)
            drain()
            if (queue.length > 0) armWatchdog()
        },
        pending(): boolean {
            return queue.length > 0
        },
        flush(): void {
            if (queue.length === 0) return
            clearDrainTimer()
            clearWatchdog()
            stopVfxQueue()
            while (queue.length > 0) apply(queue.shift()!, false)
            setBusy(false)
        },
        reset(): void {
            queue.length = 0
            draining = false
            lastApplied = null
            lastAppliedAt = 0
            lastHoldMs = 0
            expectOwnState = false
            ownEntered = false
            clearDrainTimer()
            clearWatchdog()
            if (stepLabelTimer !== null) {
                window.clearTimeout(stepLabelTimer)
                stepLabelTimer = null
            }
            document.getElementById("ai-step-label")?.classList.remove("show")
            clearHighlight()
            setBusy(false)
        },
        markOwnAction(): void {
            expectOwnState = true
        },
        clearOwnAction(): void {
            expectOwnState = false
        },
    }
}
