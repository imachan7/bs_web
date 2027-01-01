// 演出キュー（vfx/sync.ts）の順番が来るまで、盤面の数値（ライフなど）を変化前の値で保って表示する。
// 1回の状態更新で「Uトリガー → ライフ減少」などがまとめて届いたとき、演出より先に盤面の数字が変わって見えるのを防ぐ（#1114）。
// ライフ以外の数値（デッキ枚数・手札枚数等）も同じ枠で扱えるよう、項目名ごとに保留差分を持つ
import type { PlayerId } from "../../../server/src/type"
import { onVfxQueueIdle } from "./vfx/queue"

export type DeferredStatKey = "life" | "deck" | "hand" | "burst" | "trash" | "count"

const HOLD_MAX_MS = 12000
// `${pid}:${key}` -> まだ対応する演出の順番が来ていないぶんの加算差分
const heldDeltas = new Map<string, number>()
// バースト破棄の演出待ちの間、自分のバースト欄に破棄前のカードを残すための cardId
const heldBurstCardIds = new Map<PlayerId, string>()
const timers = new Map<string, number>()
let onChange: ((releasedPid?: PlayerId, key?: DeferredStatKey) => void) | null = null

export function setDeferredStatsListener(fn: (releasedPid?: PlayerId, key?: DeferredStatKey) => void): void {
    onChange = fn
}

export function holdDeferredStat(pid: PlayerId, key: DeferredStatKey, delta: number, burstCardId?: string): void {
    if (delta <= 0) return
    const k = `${pid}:${key}`
    heldDeltas.set(k, (heldDeltas.get(k) ?? 0) + delta)
    if (key === "burst" && burstCardId !== undefined) heldBurstCardIds.set(pid, burstCardId)
    const prev = timers.get(k)
    if (prev !== undefined) clearTimeout(prev)
    // 演出が飛ばされた・積まれなかった場合でも古い値が残らないよう、演出キュー終了・最大時間で自動解放する
    timers.set(k, window.setTimeout(() => flushAllDeferredStats(), HOLD_MAX_MS))
    // count はキュー外（非ブロッキング 0.4 秒）で解放するため、キュー終了時の自動解放対象にしない
    if (key !== "count") window.setTimeout(() => onVfxQueueIdle(() => flushQueuedDeferredStats()), 0)
}

export function releaseDeferredStat(pid: PlayerId, key: DeferredStatKey, delta: number): void {
    if (delta <= 0) return
    const k = `${pid}:${key}`
    const cur = heldDeltas.get(k) ?? 0
    if (cur <= 0) return
    const next = Math.max(0, cur - delta)
    if (next === 0) {
        heldDeltas.delete(k)
        if (key === "burst") heldBurstCardIds.delete(pid)
        const t = timers.get(k)
        if (t !== undefined) {
            clearTimeout(t)
            timers.delete(k)
        }
    } else {
        heldDeltas.set(k, next)
    }
    onChange?.(pid, key)
}

function flushQueuedDeferredStats(): void {
    let changed = false
    for (const k of [...heldDeltas.keys()]) {
        if (k.endsWith(":count")) continue
        heldDeltas.delete(k)
        const t = timers.get(k)
        if (t !== undefined) { clearTimeout(t); timers.delete(k) }
        changed = true
    }
    if (heldBurstCardIds.size > 0) { heldBurstCardIds.clear(); changed = true }
    if (changed) onChange?.()
}

export function flushAllDeferredStats(): void {
    if (heldDeltas.size === 0 && heldBurstCardIds.size === 0) return
    heldDeltas.clear()
    heldBurstCardIds.clear()
    for (const t of timers.values()) clearTimeout(t)
    timers.clear()
    onChange?.()
}

export function notifyDeferredStats(): void {
    onChange?.()
}

export function deferredStatOffset(pid: PlayerId, key: DeferredStatKey): number {
    return heldDeltas.get(`${pid}:${key}`) ?? 0
}

export function deferredBurstCardId(pid: PlayerId): string | null {
    return heldBurstCardIds.get(pid) ?? null
}
