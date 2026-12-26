// 効果・コストによる疲労、コアの増減、Lv/BP低下のカード上演出（#1031）
import type { GameAction, GameView } from "../../../../server/src/type"
import { tr } from "../../../../shared/i18n"
import { displayLevel, effectiveBp } from "../../../../shared/rules"
import { CardStateSnap } from "./common"
import { cardElementById, centerInBoard, collectFieldInstances, ensureLayers } from "./queue"

const pendingOwnCoreSpends = new Map<string, number>()

function addOwnCoreSpend(instanceId: string, count: number): void {
    if (count <= 0) return
    pendingOwnCoreSpends.set(instanceId, (pendingOwnCoreSpends.get(instanceId) ?? 0) + count)
}

// 自分の操作（手動コア移動・コスト支払い）で減るコアを記録し、状態変化演出の対象から外す
export function noteOwnCoreAction(action: GameAction): void {
    if (action.type === "moveCore" && action.direction === "remove") {
        addOwnCoreSpend(action.instanceId, 1)
        return
    }
    if ("paySources" in action && Array.isArray(action.paySources)) {
        for (const src of action.paySources) {
            addOwnCoreSpend(src.instanceId, src.count)
        }
    }
}

export function consumeOwnCoreSpend(instanceId: string, maxAmount: number): number {
    const queued = pendingOwnCoreSpends.get(instanceId) ?? 0
    if (queued <= 0 || maxAmount <= 0) return 0
    const used = Math.min(queued, maxAmount)
    if (queued > used) {
        pendingOwnCoreSpends.set(instanceId, queued - used)
    } else {
        pendingOwnCoreSpends.delete(instanceId)
    }
    return used
}

export function pruneOwnCoreSpends(liveIds?: Set<string>): void {
    if (!liveIds) {
        pendingOwnCoreSpends.clear()
        return
    }
    for (const id of pendingOwnCoreSpends.keys()) {
        if (!liveIds.has(id)) pendingOwnCoreSpends.delete(id)
    }
}

// 現在のフィールド上カードの状態（コア数・Lv・BP・疲労）をスナップショット記録する
export function captureCardStates(
    view: GameView,
    allInsts: ReturnType<typeof collectFieldInstances>,
): Map<string, CardStateSnap> {
    const map = new Map<string, CardStateSnap>()
    for (const item of allInsts) {
        if (item.kind === "brave") continue
        const lv = displayLevel(item.inst).level
        const bp = item.kind === "spirit" || item.kind === "ultimate" ? effectiveBp(view, item.pid, item.inst) : null
        map.set(item.inst.instanceId, {
            cores: item.inst.cores,
            lv,
            bp,
            rested: item.inst.isRested,
            heavyRested: item.inst.heavyRested === true,
        })
    }
    return map
}

export interface CardStateChangeOptions {
    rested?: boolean
    heavyRested?: boolean
    coreLoss?: number
    coreGain?: number // 創界神ネクサスだけ（《神託》は聞かずに置くので、増えたことをここで見せる）
    lvDrop?: { from: number; to: number } | null
    bpDrop?: { from: number; to: number } | null
}

// 効果・コストによる疲労、コア減少、Lv/BP低下をその場で短く（0.6秒前後）まとめて1段で表示する（#1031）
export function playCardStateChangeVfx(instanceId: string, opts: CardStateChangeOptions): void {
    const layers = ensureLayers()
    const cardEl = cardElementById(instanceId)
    if (!layers || !cardEl) return
    const pos = centerInBoard(cardEl)
    if (!pos) return

    if (opts.rested || opts.heavyRested) {
        const arc = document.createElement("div")
        arc.className = opts.heavyRested ? "pc-vfx-rest-arc heavy" : "pc-vfx-rest-arc"
        arc.style.left = `${pos.x}px`
        arc.style.top = `${pos.y}px`
        arc.innerHTML =
            `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">` +
            `<path d="M 18 14 A 22 22 0 0 1 50 46" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>` +
            `<path d="M 43 44 L 51 47 L 53 39" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>` +
            `</svg>`
        layers.overlay.appendChild(arc)
        window.setTimeout(() => arc.remove(), 620)
    }

    const parts: Array<{ cls: string; text: string }> = []
    if (opts.heavyRested) {
        parts.push({ cls: "rest", text: tr`重疲労` })
    } else if (opts.rested) {
        parts.push({ cls: "rest", text: tr`疲労` })
    }
    if (opts.coreLoss && opts.coreLoss > 0) {
        parts.push({ cls: "core", text: tr`コア-${opts.coreLoss}` })
    }
    if (opts.coreGain && opts.coreGain > 0) {
        parts.push({ cls: "core", text: `コア+${opts.coreGain}` })
    }
    if (opts.lvDrop) {
        parts.push({ cls: "lv", text: `Lv${opts.lvDrop.from}→${opts.lvDrop.to}` })
    } else if (opts.bpDrop && (!opts.coreLoss || opts.coreLoss <= 0)) {
        parts.push({ cls: "bp", text: `BP-${(opts.bpDrop.from - opts.bpDrop.to).toLocaleString()}` })
    }
    if (parts.length === 0) return

    const pill = document.createElement("div")
    pill.className = "pc-vfx-state-pill"
    pill.style.left = `${pos.x}px`
    pill.style.top = `${pos.y}px`
    for (const p of parts) {
        const span = document.createElement("span")
        span.className = `pc-vfx-state-chip kind-${p.cls}`
        span.textContent = p.text
        pill.appendChild(span)
    }
    layers.overlay.appendChild(pill)
    window.setTimeout(() => pill.remove(), 660)
}
