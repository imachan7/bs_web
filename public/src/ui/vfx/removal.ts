// 破壊・消滅・手札戻し（バウンス）・デッキ戻し・デッキ破棄ごとの専用演出
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId, SoulCoreLocation } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { tr } from "../../../../shared/i18n"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { snap } from "./common"
import { cardElementById, centerInBoard, ensureLayers } from "./queue"

// スマホでは演出の要素を減らす（2026-12-03 ユーザー指摘：破壊などが重い）
const mobile = { get matches(): boolean { return typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches } }

// 5. 破壊・消滅・手札戻し（バウンス）・デッキ戻し・デッキ破棄ごとの専用演出
// ---------------------------------------------------------------------------
export function resolveLeaveOrigin(instanceId: string | undefined, pid: PlayerId, isMine: boolean): { x: number; y: number; color: Color } | null {
    if (instanceId) {
        const cached = snap.current.cardRects.get(instanceId)
        if (cached) return { x: cached.x, y: cached.y, color: cached.color }
        const slot = document.querySelector<HTMLElement>(`.leave-slot[data-slot="${CSS.escape(instanceId)}"]`)
        const pos = slot ? centerInBoard(slot) : null
        if (pos) return { x: pos.x, y: pos.y, color: "red" }
        const cardEl = cardElementById(instanceId)
        const cPos = cardEl ? centerInBoard(cardEl) : null
        if (cPos) return { x: cPos.x, y: cPos.y, color: "red" }
    }
    const zone = document.getElementById(isMine ? "my-spirits" : "opp-spirits")
    const pos = zone ? centerInBoard(zone) : null
    if (!pos) return null
    return { x: pos.x, y: pos.y, color: pid === "p1" ? "red" : "blue" }
}

export function playDestroyVfx(origin: { x: number; y: number }, cardName: string, vanish: boolean): void {
    const layers = ensureLayers()
    if (!layers) return

    if (vanish) {
        // 消滅：蒼白の収束粒子＆垂直消散ライン
        const vfx = document.createElement("div")
        vfx.className = "pc-vfx-vanish"
        vfx.style.left = `${origin.x}px`
        vfx.style.top = `${origin.y}px`
        layers.overlay.appendChild(vfx)
        window.setTimeout(() => vfx.remove(), 820)

        spawnActionTag(layers.overlay, origin.x, origin.y, tr`消滅`, cardName, "vanish")
        return
    }

    // 破壊：紅金の鋭利なX字斬撃＋破砕ショックリング（スマホは斬撃と札だけに減らす）
    const slash = document.createElement("div")
    slash.className = "pc-vfx-destroy-slash"
    slash.style.left = `${origin.x}px`
    slash.style.top = `${origin.y}px`
    layers.overlay.appendChild(slash)
    window.setTimeout(() => slash.remove(), 760)

    if (!mobile.matches) {
        const ring = document.createElement("div")
        ring.className = "pc-vfx-ring life-dmg"
        ring.style.left = `${origin.x}px`
        ring.style.top = `${origin.y}px`
        layers.overlay.appendChild(ring)
        window.setTimeout(() => ring.remove(), 680)
    }

    spawnActionTag(layers.overlay, origin.x, origin.y, tr`破壊`, cardName, "destroy")
}

// ソウルドライブで除外される直前のソウルコアの位置を盤面座標に解決する（PC・スマホ両対応）
export function resolveSoulCoreOrigin(loc: SoulCoreLocation | null, isMine: boolean): { x: number; y: number } | null {
    if (!loc || loc.zone === "removed") return null
    if (loc.zone === "instance") {
        const cardEl = cardElementById(loc.instanceId)
        const cPos = cardEl ? centerInBoard(cardEl) : null
        if (cPos) return { x: cPos.x, y: cPos.y }
        const cached = snap.current.cardRects.get(loc.instanceId)
        if (cached) return { x: cached.x, y: cached.y }
        const zone = document.getElementById(isMine ? "my-spirits" : "opp-spirits")
        const zPos = zone ? centerInBoard(zone) : null
        return zPos ? { x: zPos.x, y: zPos.y } : null
    }
    const matEl = document.getElementById(
        loc.zone === "reserve"
            ? (isMine ? "mat-reserve-self" : "mat-reserve-opp")
            : (isMine ? "mat-trash-self" : "mat-trash-opp"),
    )
    const matPos = matEl ? centerInBoard(matEl) : null
    if (matPos) return { x: matPos.x, y: matPos.y }
    const infoEl = document.querySelector(
        loc.zone === "reserve"
            ? (isMine ? "#my-info .reserve" : "#opp-info .reserve")
            : (isMine ? "#my-info .trash-cores" : "#opp-info .trash-cores"),
    )
    const infoPos = infoEl ? centerInBoard(infoEl) : null
    return infoPos ? { x: infoPos.x, y: infoPos.y } : null
}

// ソウルコアがその場で割れて消える短い演出（画面揺れなし・操作を妨げない）
export function playSoulCoreShatterVfx(origin: { x: number; y: number }): void {
    const layers = ensureLayers()
    if (!layers) return

    const stage = document.createElement("div")
    stage.className = "pc-vfx-soul-shatter"
    stage.style.left = `${origin.x}px`
    stage.style.top = `${origin.y}px`

    const ring = document.createElement("div")
    ring.className = "pc-vfx-soul-ring"
    stage.appendChild(ring)

    const leftHalf = document.createElement("img")
    leftHalf.src = "/imgs/soulcore.png"
    leftHalf.alt = ""
    leftHalf.className = "pc-vfx-soul-half is-left"
    stage.appendChild(leftHalf)

    const rightHalf = document.createElement("img")
    rightHalf.src = "/imgs/soulcore.png"
    rightHalf.alt = ""
    rightHalf.className = "pc-vfx-soul-half is-right"
    stage.appendChild(rightHalf)

    const crack = document.createElement("div")
    crack.className = "pc-vfx-soul-crack"
    stage.appendChild(crack)

    const shardAngles = mobile.matches ? [-140, -40, 45, 135] : [-150, -90, -30, 30, 90, 150]
    const radius = mobile.matches ? 30 : 40
    for (const deg of shardAngles) {
        const rad = (deg * Math.PI) / 180
        const shard = document.createElement("span")
        shard.className = "pc-vfx-soul-shard"
        shard.style.setProperty("--sx", `${Math.round(Math.cos(rad) * radius)}px`)
        shard.style.setProperty("--sy", `${Math.round(Math.sin(rad) * radius)}px`)
        shard.style.setProperty("--rot", `${deg + 35}deg`)
        stage.appendChild(shard)
    }

    layers.overlay.appendChild(stage)
    window.setTimeout(() => stage.remove(), 1260)
}

export function playBounceToHandVfx(origin: { x: number; y: number }, cardName: string, ownerIsMine: boolean): void {
    const layers = ensureLayers()
    if (!layers) return

    const handEl = ownerIsMine
        ? document.getElementById("hand")
        : (document.querySelector("#opponent-area .opp-hand-area") ?? document.getElementById("opp-info"))
    const dest = handEl ? centerInBoard(handEl) : null

    // 起点の蒼白バウンス波紋
    const ripple = document.createElement("div")
    ripple.className = "pc-vfx-bounce-ripple"
    ripple.style.left = `${origin.x}px`
    ripple.style.top = `${origin.y}px`
    layers.overlay.appendChild(ripple)
    window.setTimeout(() => ripple.remove(), 720)

    // 起点 → 持ち主の手札への曲線バウンス軌跡
    if (dest) {
        drawCurvedReturnArc(layers.svg, origin.x, origin.y, dest.x, dest.y, "#6AC4E8", "bounce")
    }

    spawnActionTag(layers.overlay, origin.x, origin.y, tr`手札へ戻す`, cardName, "bounce")
}

export function playReturnToDeckVfx(
    origin: { x: number; y: number },
    cardName: string,
    ownerIsMine: boolean,
    position: "top" | "bottom",
): void {
    const layers = ensureLayers()
    if (!layers) return

    const deckEl = document.getElementById(ownerIsMine ? "mat-deck-self" : "mat-deck-opp")
    const dest = deckEl ? centerInBoard(deckEl) : null

    if (dest) {
        drawCurvedReturnArc(layers.svg, origin.x, origin.y, dest.x, dest.y, "#D4A64A", "deck")
        const ring = document.createElement("div")
        ring.className = "pc-vfx-ring"
        ring.style.left = `${dest.x}px`
        ring.style.top = `${dest.y}px`
        ring.style.setProperty("--vfx-color", "#D4A64A")
        layers.overlay.appendChild(ring)
        window.setTimeout(() => ring.remove(), 620)
    }

    spawnActionTag(
        layers.overlay,
        origin.x,
        origin.y,
        position === "top" ? tr`デッキ上へ` : tr`デッキ下へ`,
        cardName,
        "deck",
    )
}

export function playDeckMillVfx(ownerIsMine: boolean, count: number): void {
    const layers = ensureLayers()
    if (!layers) return

    const deckEl = document.getElementById(ownerIsMine ? "mat-deck-self" : "mat-deck-opp")
    const trashEl = document.getElementById(ownerIsMine ? "mat-trash-self" : "mat-trash-opp")
    if (deckEl) {
        deckEl.classList.remove("vfx-deck-mill")
        void deckEl.offsetWidth
        deckEl.classList.add("vfx-deck-mill")
        window.setTimeout(() => deckEl.classList.remove("vfx-deck-mill"), 640)
    }
    const from = deckEl ? centerInBoard(deckEl) : null
    const to = trashEl ? centerInBoard(trashEl) : null
    if (from && to) {
        drawCurvedReturnArc(layers.svg, from.x, from.y, to.x, to.y, "#4B97E0", "mill")
    }
    if (from) {
        spawnActionTag(layers.overlay, from.x, from.y, tr`デッキ破棄 ×${count}`, "", "mill")
    }
}

export function spawnActionTag(
    overlay: HTMLDivElement,
    x: number,
    y: number,
    verb: string,
    cardName: string,
    kind: "destroy" | "vanish" | "bounce" | "deck" | "mill",
): void {
    const tag = document.createElement("div")
    tag.className = `pc-vfx-action-tag kind-${kind}`
    tag.style.left = `${x}px`
    tag.style.top = `${y}px`

    const v = document.createElement("span")
    v.className = "pc-vfx-action-verb"
    v.textContent = verb
    tag.appendChild(v)

    if (cardName) {
        const n = document.createElement("span")
        n.className = "pc-vfx-action-name"
        n.textContent = cardName
        tag.appendChild(n)
    }
    overlay.appendChild(tag)
    // 札は x を中心に置く（translate(-50%)）。カードが画面の端にあると札がはみ出して文字が切れたので、
    // 欄の中に収まるように中心をずらす（2026-12-02 スマホで確認）
    const half = tag.offsetWidth / 2
    const width = overlay.clientWidth
    if (width > 0) tag.style.left = `${Math.min(Math.max(x, half + 4), width - half - 4)}px`
    // 同時に複数が消滅・破壊されたとき、隣の札と重ならないよう縦位置をずらす（#1006）
    const existing = [...overlay.querySelectorAll<HTMLElement>(".pc-vfx-action-tag")].filter((el) => el !== tag)
    let curY = y
    for (let attempt = 0; attempt < 5; attempt++) {
        tag.style.top = `${curY}px`
        const r = tag.getBoundingClientRect()
        const hit = existing.some((o) => {
            const or = o.getBoundingClientRect()
            return r.left < or.right + 4 && r.right + 4 > or.left && r.top < or.bottom + 2 && r.bottom + 2 > or.top
        })
        if (!hit) break
        curY += (tag.offsetHeight || 22) + 4
    }
    window.setTimeout(() => tag.remove(), 1100)
}

export function drawSokuZipTrail(
    svg: SVGSVGElement,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colorHex: string,
): void {
    const ns = "http://www.w3.org/2000/svg"
    const g = document.createElementNS(ns, "g")
    g.setAttribute("class", "pc-vfx-soku-trail")

    const dx = x2 - x1
    const dy = y2 - y1
    const dist = Math.hypot(dx, dy)
    if (dist < 16) return
    const nx = -dy / dist
    const ny = dx / dist

    // メインの鋭い稲妻風ジグザグ疾風ライン（手札→フィールドへ一直線に割り込む）
    const p1x = x1 + dx * 0.34 + nx * 18
    const p1y = y1 + dy * 0.34 + ny * 18
    const p2x = x1 + dx * 0.68 - nx * 14
    const p2y = y1 + dy * 0.68 - ny * 14
    const approxLen = Math.ceil(dist * 1.2)

    const outer = document.createElementNS(ns, "path")
    outer.setAttribute("d", `M ${x1} ${y1} L ${p1x} ${p1y} L ${p2x} ${p2y} L ${x2} ${y2}`)
    outer.setAttribute("fill", "none")
    outer.setAttribute("stroke", colorHex)
    outer.setAttribute("stroke-width", "7")
    outer.setAttribute("stroke-linecap", "square")
    outer.setAttribute("opacity", "0.75")
    outer.style.setProperty("--vfx-len", String(approxLen))
    outer.setAttribute("class", "pc-vfx-soku-path")
    g.appendChild(outer)

    const core = document.createElementNS(ns, "path")
    core.setAttribute("d", `M ${x1} ${y1} L ${p1x} ${p1y} L ${p2x} ${p2y} L ${x2} ${y2}`)
    core.setAttribute("fill", "none")
    core.setAttribute("stroke", "#D9FFE6")
    core.setAttribute("stroke-width", "2.4")
    core.setAttribute("stroke-linecap", "square")
    core.style.setProperty("--vfx-len", String(approxLen))
    core.setAttribute("class", "pc-vfx-soku-path")
    g.appendChild(core)

    // 脇を走る2本のスピード風切り線
    for (const side of [-1, 1]) {
        const sub = document.createElementNS(ns, "line")
        sub.setAttribute("x1", String(x1 + nx * 24 * side))
        sub.setAttribute("y1", String(y1 + ny * 24 * side))
        sub.setAttribute("x2", String(x2 + nx * 10 * side))
        sub.setAttribute("y2", String(y2 + ny * 10 * side))
        sub.setAttribute("stroke", "#8CF5B2")
        sub.setAttribute("stroke-width", "1.5")
        sub.setAttribute("opacity", "0.7")
        sub.style.setProperty("--vfx-len", String(approxLen))
        sub.setAttribute("class", "pc-vfx-soku-path")
        g.appendChild(sub)
    }

    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 620)
}

// 【抜刀】：実物の刀を描かず、鯉口の閃光リング → 軸に沿って一直線に引き抜かれる白銀・金色の光条 → 抜刀気流のみで表現
export function buildBattoDrawEffect(cx: number, cy: number): HTMLElement {
    const stage = document.createElement("div")
    stage.className = "pc-vfx-batto-stage"
    stage.style.left = `${cx}px`
    stage.style.top = `${cy}px`

    // 1. 左端（鯉口点）で「カチン」と開く十字閃光＆縦リング
    const koiguchi = document.createElement("div")
    koiguchi.className = "pc-vfx-batto-koiguchi"
    const koiguchiRing = document.createElement("div")
    koiguchiRing.className = "pc-vfx-batto-koiguchi-ring"

    // 2. 鯉口点から右へ一直線に引き抜かれて伸びる白刃の光条（本体＋金色オーラ＋走る白銀ハイライト）
    const beamTrack = document.createElement("div")
    beamTrack.className = "pc-vfx-batto-beam-track"
    const beamAura = document.createElement("div")
    beamAura.className = "pc-vfx-batto-beam-aura"
    const beamCore = document.createElement("div")
    beamCore.className = "pc-vfx-batto-beam-core"
    const beamSheen = document.createElement("div")
    beamSheen.className = "pc-vfx-batto-beam-sheen"
    beamTrack.append(beamAura, beamCore, beamSheen)

    // 3. 引き抜く軸に沿って前後へ走る細い気流・火花スリット（上下2本）
    const windTop = document.createElement("div")
    windTop.className = "pc-vfx-batto-wind top"
    const windBot = document.createElement("div")
    windBot.className = "pc-vfx-batto-wind bot"

    // 4. 抜き切った先端で一瞬弾ける切っ先フラッシュ
    const tipFlash = document.createElement("div")
    tipFlash.className = "pc-vfx-batto-tip-flash"

    stage.append(koiguchiRing, koiguchi, windTop, windBot, beamTrack, tipFlash)
    return stage
}

// 【暴風】：相手スピリット欄を横切る翠の渦巻き疾風リボン（SVG）
export function drawBofuVortexSvg(svg: SVGSVGElement, cx: number, cy: number, width: number): void {
    const ns = "http://www.w3.org/2000/svg"
    const g = document.createElementNS(ns, "g")
    g.setAttribute("class", "pc-vfx-bofu-svg")

    const halfW = width / 2
    const xL = cx - halfW
    const xR = cx + halfW
    const len = Math.ceil(width * 1.45)

    const ribbons: ReadonlyArray<{ d: string; color: string; w: number; delay: string }> = [
        {
            d: `M ${xL} ${cy + 26} C ${cx - halfW * 0.45} ${cy - 68}, ${cx + halfW * 0.1} ${cy + 64}, ${xR} ${cy - 28}`,
            color: "#29B35C",
            w: 11,
            delay: "0s",
        },
        {
            d: `M ${xL + 18} ${cy - 22} C ${cx - halfW * 0.25} ${cy + 62}, ${cx + halfW * 0.35} ${cy - 64}, ${xR - 12} ${cy + 20}`,
            color: "#7AF2A6",
            w: 5.5,
            delay: "0.06s",
        },
        {
            d: `M ${xL - 10} ${cy} C ${cx - halfW * 0.35} ${cy - 44}, ${cx + halfW * 0.25} ${cy + 44}, ${xR + 10} ${cy - 6}`,
            color: "#E4FFF0",
            w: 2.6,
            delay: "0.11s",
        },
    ]

    for (const r of ribbons) {
        const p = document.createElementNS(ns, "path")
        p.setAttribute("d", r.d)
        p.setAttribute("fill", "none")
        p.setAttribute("stroke", r.color)
        p.setAttribute("stroke-width", String(r.w))
        p.setAttribute("stroke-linecap", "round")
        p.style.setProperty("--vfx-len", String(len))
        p.style.animationDelay = r.delay
        p.setAttribute("class", "pc-vfx-bofu-ribbon")
        g.appendChild(p)
    }

    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 860)
}

export function drawCurvedReturnArc(
    svg: SVGSVGElement,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colorHex: string,
    kind: "bounce" | "deck" | "mill",
): void {
    const ns = "http://www.w3.org/2000/svg"
    const g = document.createElementNS(ns, "g")
    g.setAttribute("class", `pc-vfx-return-arc kind-${kind}`)

    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    const dx = x2 - x1
    const dy = y2 - y1
    const dist = Math.hypot(dx, dy)
    if (dist < 12) return

    // 曲線コントロール点（緩やかな放物線）
    const bend = Math.min(90, dist * 0.24)
    const cx = mx - (dy / dist) * bend * 0.45
    const cy = my + (dx / dist) * bend * 0.45

    const path = document.createElementNS(ns, "path")
    path.setAttribute("d", `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`)
    path.setAttribute("fill", "none")
    path.setAttribute("stroke", colorHex)
    path.setAttribute("stroke-width", "3")
    path.setAttribute("stroke-linecap", "square")
    const approxLen = Math.ceil(dist * 1.25)
    path.style.setProperty("--vfx-len", String(approxLen))
    path.setAttribute("class", "pc-vfx-arc-path")
    g.appendChild(path)

    // 先端の矢じり（接線方向 = 制御点→終点）
    const angle = Math.atan2(y2 - cy, x2 - cx)
    const headLen = 13
    const spread = 0.46
    const p1x = x2 - headLen * Math.cos(angle - spread)
    const p1y = y2 - headLen * Math.sin(angle - spread)
    const p2x = x2 - headLen * Math.cos(angle + spread)
    const p2y = y2 - headLen * Math.sin(angle + spread)
    const arrow = document.createElementNS(ns, "polygon")
    arrow.setAttribute("points", `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`)
    arrow.setAttribute("fill", colorHex)
    arrow.setAttribute("class", "pc-vfx-beam-head")
    g.appendChild(arrow)

    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 820)
}

// 【強襲】：疲労させたネクサスから回復したスピリットへ走る紅金エネルギービーム（SVG）
export function drawKyoshuEnergyBeam(
    svg: SVGSVGElement,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
): void {
    const ns = "http://www.w3.org/2000/svg"
    const dx = x2 - x1
    const dy = y2 - y1
    const dist = Math.hypot(dx, dy)
    if (dist < 10) return

    const g = document.createElementNS(ns, "g")
    // わずかに弧を描くエネルギー流路
    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    const nx = -dy / dist
    const ny = dx / dist
    const bend = Math.min(46, Math.max(18, dist * 0.16)) * (dx >= 0 ? -1 : 1)
    const cx = mx + nx * bend
    const cy = my + ny * bend
    const d = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`
    const approxLen = Math.ceil(dist * 1.2)

    const aura = document.createElementNS(ns, "path")
    aura.setAttribute("d", d)
    aura.setAttribute("fill", "none")
    aura.setAttribute("stroke", "#E85527")
    aura.setAttribute("stroke-width", "8")
    aura.setAttribute("stroke-linecap", "round")
    aura.setAttribute("stroke-opacity", "0.62")
    aura.style.setProperty("--vfx-len", String(approxLen))
    aura.setAttribute("class", "pc-vfx-kyoshu-beam-aura")

    const core = document.createElementNS(ns, "path")
    core.setAttribute("d", d)
    core.setAttribute("fill", "none")
    core.setAttribute("stroke", "#FFF3B0")
    core.setAttribute("stroke-width", "3")
    core.setAttribute("stroke-linecap", "round")
    core.style.setProperty("--vfx-len", String(approxLen))
    core.setAttribute("class", "pc-vfx-kyoshu-beam-core")

    g.append(aura, core)
    svg.appendChild(g)
    window.setTimeout(() => g.remove(), 780)
}

// ---------------------------------------------------------------------------
