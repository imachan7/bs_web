// 《神託》・【界放】のコア移動演出（光の粒が弧を描いて飛ぶ）
// docs/design/VFX_GRANDWALKER_KOURIN.md
import type { CardData, GameEvent, GameView } from "../../../../server/src/type"
import { master } from "../../renderer"
import { COLOR_HEX, type VfxMode } from "./common"
import { cardElementById, centerInBoard, ensureLayers } from "./queue"

const GOLD_HEX = "#E8C252"
const ORACLE_DURATION_MS = 400
const KAIHOU_TOTAL_MS = 600
const KAIHOU_STEP_MS = 80

export interface CoreFlowParams {
    reason: "oracle" | "kaihou"
    fromInstanceIds: string[] | "trash"
    toInstanceId: string
    count: number
    isMine: boolean
    mode: VfxMode
    grandwalkerCard: CardData | null
}

function currentFreezeMs(): number | null {
    const raw = document.documentElement.dataset.vfxFreezeMs
    if (raw === undefined || raw === "") return null
    const n = Number(raw)
    return Number.isFinite(n) && n >= 0 ? n : null
}

function applyFreezeOrScheduleRemove(el: HTMLElement | SVGElement, delayMs: number, durationMs: number, freezeMs: number | null): void {
    if (freezeMs !== null) {
        el.style.animationPlayState = "paused"
        el.style.animationDelay = `${delayMs - freezeMs}ms`
        return
    }
    if (delayMs > 0) el.style.animationDelay = `${delayMs}ms`
    window.setTimeout(() => el.remove(), delayMs + durationMs + 60)
}

function grandwalkerColorHex(card: CardData | null): string {
    if (!card || card.colors.length !== 1) return GOLD_HEX
    return COLOR_HEX[card.colors[0]!] ?? GOLD_HEX
}

// カードが画面内かつスクロール可能な親枠の可視範囲に入っているか（見えない段の創界神へ画面外へ飛ばさない）
export function isCardVisibleInBoard(el: HTMLElement): boolean {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    if (cx < 0 || cx > window.innerWidth || cy < 0 || cy > window.innerHeight) return false
    let p = el.parentElement
    while (p && p !== document.body) {
        const st = window.getComputedStyle(p)
        const clipsX = st.overflowX === "hidden" || st.overflowX === "auto" || st.overflowX === "scroll"
        const clipsY = st.overflowY === "hidden" || st.overflowY === "auto" || st.overflowY === "scroll"
        if (clipsX || clipsY) {
            const pr = p.getBoundingClientRect()
            if (pr.width === 0 || pr.height === 0) return false
            if (clipsX && (cx < pr.left || cx > pr.right)) return false
            if (clipsY && (cy < pr.top || cy > pr.bottom)) return false
        }
        p = p.parentElement
    }
    return true
}

function flashCardRimOnly(cardEl: HTMLElement, colorHex: string, delayMs: number, freezeMs: number | null): void {
    cardEl.style.setProperty("--vfx-flow-color", colorHex)
    cardEl.classList.remove("vfx-coreflow-rim")
    void cardEl.offsetWidth
    cardEl.classList.add("vfx-coreflow-rim")
    if (freezeMs === null) {
        window.setTimeout(() => cardEl.classList.remove("vfx-coreflow-rim"), delayMs + 420)
    }
}

function spawnArrivalGlow(
    overlay: HTMLDivElement,
    cardEl: HTMLElement,
    colorHex: string,
    delayMs: number,
    freezeMs: number | null,
): void {
    // 置き場所は届く時に測る（【界放】で回復したスピリットは、飛んでいる間に横から縦へ戻る）
    window.setTimeout(() => {
        const pos = centerInBoard(cardEl)
        if (!pos) return
        const glow = document.createElement("div")
        glow.className = "pc-vfx-coreflow-glow"
        glow.style.left = `${pos.x}px`
        glow.style.top = `${pos.y}px`
        glow.style.width = `${pos.rect.width}px`
        glow.style.height = `${pos.rect.height}px`
        glow.style.setProperty("--vfx-flow-color", colorHex)
        overlay.appendChild(glow)
        applyFreezeOrScheduleRemove(glow, freezeMs === null ? 0 : delayMs, 260, freezeMs)
    }, delayMs)
}

function spawnArcOrb(
    overlay: HTMLDivElement,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    bendScale: number,
    colorHex: string,
    delayMs: number,
    durationMs: number,
    small: boolean,
    freezeMs: number | null,
): void {
    const dx = ex - sx
    const dy = ey - sy
    const dist = Math.hypot(dx, dy)
    const nx = dist > 1 ? -dy / dist : 0
    const ny = dist > 1 ? dx / dist : -1
    const baseBend = Math.min(56, Math.max(22, dist * 0.22)) * (dx >= 0 ? -1 : 1) * bendScale
    const cx = dx * 0.5 + nx * baseBend
    const cy = dy * 0.5 + ny * baseBend

    // 2次ベジェ曲線 B(t) = 2(1-t)t*C + t^2*D を transform だけで動かすための途中点
    const pt = (t: number): { x: number; y: number } => {
        const u = 1 - t
        return {
            x: 2 * u * t * cx + t * t * dx,
            y: 2 * u * t * cy + t * t * dy,
        }
    }
    const p25 = pt(0.25)
    const p50 = pt(0.5)
    const p75 = pt(0.75)

    const orb = document.createElement("div")
    orb.className = small ? "pc-vfx-coreflow-orb is-spark" : "pc-vfx-coreflow-orb is-core"
    orb.dataset.sx = String(Math.round(sx))
    orb.dataset.sy = String(Math.round(sy))
    orb.dataset.ex = String(Math.round(ex))
    orb.dataset.ey = String(Math.round(ey))
    orb.style.left = `${sx}px`
    orb.style.top = `${sy}px`
    orb.style.setProperty("--x25", `${p25.x.toFixed(1)}px`)
    orb.style.setProperty("--y25", `${p25.y.toFixed(1)}px`)
    orb.style.setProperty("--x50", `${p50.x.toFixed(1)}px`)
    orb.style.setProperty("--y50", `${p50.y.toFixed(1)}px`)
    orb.style.setProperty("--x75", `${p75.x.toFixed(1)}px`)
    orb.style.setProperty("--y75", `${p75.y.toFixed(1)}px`)
    orb.style.setProperty("--dx", `${dx.toFixed(1)}px`)
    orb.style.setProperty("--dy", `${dy.toFixed(1)}px`)
    orb.style.setProperty("--vfx-flow-color", colorHex)
    orb.style.setProperty("--vfx-flow-ms", `${durationMs}ms`)
    if (!small) {
        const img = document.createElement("img")
        img.src = "/imgs/ui/core.png"
        img.alt = ""
        img.className = "pc-vfx-coreflow-core-img"
        orb.appendChild(img)
    }
    overlay.appendChild(orb)
    applyFreezeOrScheduleRemove(orb, delayMs, durationMs, freezeMs)
}

function drawArcTrail(
    svg: SVGSVGElement,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    colorHex: string,
    delayMs: number,
    durationMs: number,
    freezeMs: number | null,
): void {
    const dx = ex - sx
    const dy = ey - sy
    const dist = Math.hypot(dx, dy)
    if (dist < 12) return
    const nx = -dy / dist
    const ny = dx / dist
    const bend = Math.min(56, Math.max(22, dist * 0.22)) * (dx >= 0 ? -1 : 1)
    const cx = (sx + ex) / 2 + nx * bend
    const cy = (sy + ey) / 2 + ny * bend

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
    path.setAttribute("d", `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`)
    path.setAttribute("fill", "none")
    path.setAttribute("stroke", colorHex)
    path.setAttribute("stroke-width", "3")
    path.setAttribute("stroke-linecap", "round")
    path.setAttribute("class", "pc-vfx-coreflow-trail")
    path.style.setProperty("--vfx-flow-color", colorHex)
    path.style.setProperty("--vfx-flow-ms", `${durationMs}ms`)
    svg.appendChild(path)
    applyFreezeOrScheduleRemove(path, delayMs, durationMs, freezeMs)
}

function findCardByInstance(view: GameView, instanceId: string): CardData | null {
    for (const pid of ["p1", "p2"] as const) {
        const f = view.players[pid].field
        const hit = [...f.grandwalkers, ...f.nexuses, ...f.spirits, ...f.ultimates].find((i) => i.instanceId === instanceId)
        if (hit) return master(hit.cardId)
    }
    return null
}

// 実戦と演出テストパネルの共通本体
export function playCoreFlow(params: CoreFlowParams): void {
    if (params.mode === "off") return
    const layers = ensureLayers()
    if (!layers) return

    const freezeMs = currentFreezeMs()
    const isMobile = window.matchMedia("(max-width: 768px)").matches
    const colorHex = grandwalkerColorHex(params.grandwalkerCard)

    const destEl = cardElementById(params.toInstanceId)
    const gwId = params.reason === "oracle" ? params.toInstanceId : Array.isArray(params.fromInstanceIds) ? params.fromInstanceIds[0] : undefined
    const gwEl = gwId ? cardElementById(gwId) : null

    // 創界神が見えない段・スクロール外にあるときは、画面外へ粒を飛ばさず縁だけ光らせる（§4）
    if (!gwEl || !isCardVisibleInBoard(gwEl)) {
        if (gwEl) flashCardRimOnly(gwEl, colorHex, 0, freezeMs)
        return
    }
    if (!destEl || !isCardVisibleInBoard(destEl)) return
    const destPos = centerInBoard(destEl)
    if (!destPos) return

    // 出発点の一覧を解決する
    const origins: Array<{ x: number; y: number }> = []
    if (params.fromInstanceIds === "trash") {
        const trashEl = document.getElementById(params.isMine ? "mat-trash-self" : "mat-trash-opp")
        const tPos = trashEl && isCardVisibleInBoard(trashEl) ? centerInBoard(trashEl) : null
        if (tPos) origins.push({ x: tPos.x, y: tPos.y })
    } else {
        for (const id of params.fromInstanceIds) {
            const el = cardElementById(id)
            if (!el || !isCardVisibleInBoard(el)) continue
            const p = centerInBoard(el)
            if (p) origins.push({ x: p.x, y: p.y })
        }
    }

    if (origins.length === 0) {
        if (params.mode === "on") spawnArrivalGlow(layers.overlay, destEl, colorHex, 0, freezeMs)
        return
    }

    if (params.reason === "oracle") {
        // 《神託》：0.4秒。主役はコアの画像、小さい粒は2つまで（スマホは半分）。同時に2枚以上から置かれたら同時に飛ばす
        const sparksPerOrigin = params.mode === "minimal" ? 0 : isMobile ? 1 : 2
        const sparkBends = [1.24, 0.78]
        for (const origin of origins) {
            if (params.mode === "on") {
                drawArcTrail(layers.svg, origin.x, origin.y, destPos.x, destPos.y, colorHex, 0, ORACLE_DURATION_MS, freezeMs)
            }
            spawnArcOrb(layers.overlay, origin.x, origin.y, destPos.x, destPos.y, 1, colorHex, 0, ORACLE_DURATION_MS, false, freezeMs)
            for (let i = 0; i < sparksPerOrigin; i++) {
                const delay = (i + 1) * 28
                spawnArcOrb(
                    layers.overlay,
                    origin.x,
                    origin.y,
                    destPos.x,
                    destPos.y,
                    sparkBends[i] ?? 1.2,
                    colorHex,
                    delay,
                    ORACLE_DURATION_MS - delay,
                    true,
                    freezeMs,
                )
            }
        }
        if (params.mode === "on") {
            spawnArrivalGlow(layers.overlay, destEl, colorHex, ORACLE_DURATION_MS - 100, freezeMs)
        }
        return
    }

    // 【界放】：0.6秒。置いたコアの数だけ0.08秒間隔でコア画像を飛ばす。小さい粒は全体で2つまで（スマホは0で総数を半分）
    const cores = Math.max(1, params.count)
    const maxSparks = params.mode === "on" && !isMobile ? Math.min(2, cores) : 0
    const lastDelay = (cores - 1) * KAIHOU_STEP_MS
    const flightMs = Math.max(320, KAIHOU_TOTAL_MS - Math.min(lastDelay, 280))

    for (let c = 0; c < cores; c++) {
        const origin = origins[c % origins.length]!
        const baseDelay = c * KAIHOU_STEP_MS
        if (c === 0 && params.mode === "on") {
            drawArcTrail(layers.svg, origin.x, origin.y, destPos.x, destPos.y, colorHex, 0, KAIHOU_TOTAL_MS, freezeMs)
        }
        spawnArcOrb(layers.overlay, origin.x, origin.y, destPos.x, destPos.y, 1, colorHex, baseDelay, flightMs, false, freezeMs)
        if (c < maxSparks) {
            spawnArcOrb(
                layers.overlay,
                origin.x,
                origin.y,
                destPos.x,
                destPos.y,
                c % 2 === 0 ? 1.28 : 0.76,
                colorHex,
                baseDelay + 28,
                Math.max(280, flightMs - 28),
                true,
                freezeMs,
            )
        }
    }
    if (params.mode === "on") {
        spawnArrivalGlow(layers.overlay, destEl, colorHex, Math.max(120, flightMs - 80), freezeMs)
    }
}

export function playCoreFlowVfx(view: GameView, ev: Extract<GameEvent, { type: "coreFlow" }>, mode: VfxMode): void {
    const gwId = ev.reason === "oracle" ? ev.toInstanceId : Array.isArray(ev.fromInstanceIds) ? ev.fromInstanceIds[0] : undefined
    const grandwalkerCard = gwId ? findCardByInstance(view, gwId) : null
    playCoreFlow({
        reason: ev.reason,
        fromInstanceIds: ev.fromInstanceIds,
        toInstanceId: ev.toInstanceId,
        count: ev.count,
        isMine: ev.pid === view.you,
        mode,
        grandwalkerCard,
    })
}
