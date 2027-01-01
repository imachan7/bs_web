// 《転醒》・《六天転醒》・【根幻回帰】・カウント増加の演出
// docs/design/VFX_REBIRTH.md §1 / docs/design/VFX_GRANDWALKER_KOURIN.md §3・§4
import type { CardData, Color, FlipCause, GameEvent, GameView, PlayerId } from "../../../../server/src/type"
import { cardName as displayCardName, trMessage } from "../../../../shared/i18n"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { releaseDeferredStat } from "../deferredStats"
import { SYMBOL_IMG } from "../deckVisuals"
import { COLOR_HEX, type VfxMode } from "./common"
import { isCardVisibleInBoard } from "./coreFlow"
import { cardElementById, centerInBoard, ensureLayers } from "./queue"

export const REBIRTH_FLIP_MS = 700
const REBIRTH_GLOW_DELAY_MS = 350
const REBIRTH_GLOW_MS = 500
const REBIRTH_SHIMMER_MS = 450
const REBIRTH_PLATE_DELAY_MS = 700
const REBIRTH_PLATE_MS = 900
export const REBIRTH_TOTAL_MS = REBIRTH_PLATE_DELAY_MS + REBIRTH_PLATE_MS // 1600ms
export const REBIRTH_VANISH_MS = 600
export const REBIRTH_EFFECT_MS = REBIRTH_GLOW_DELAY_MS + REBIRTH_GLOW_MS // 850ms

export const KONGEN_FLIP_MS = 600
const KONGEN_PLATE_DELAY_MS = 600
const KONGEN_PLATE_MS = 600
export const KONGEN_TOTAL_MS = KONGEN_PLATE_DELAY_MS + KONGEN_PLATE_MS // 1200ms

export const COUNT_UP_MS = 400
export const COUNT_UP_AFTER_FLIP_MS = 450 // 裏返ったカードから飛ぶ粒は、裏が開いてから
export const REBIRTH_TRAVEL_MS = 320 // スピリットとネクサスの段を移るときは、その場で裏返り終えてから動く
const RING_MS = 900
const SYMBOL_MS = 760
const SYMBOL_STEP_MS = 35

// 表と裏で置き場（スピリットの段・ネクサスの段）が変わるか
export function flipTravels(fromCardId: string, toCardId: string): boolean {
    const from = safeMaster(fromCardId)
    const to = safeMaster(toCardId)
    return from !== null && to !== null && (from.type === "nexus") !== (to.type === "nexus")
}
const ROKUTEN_STEP_MS = 60
const SIX_COLORS: readonly Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
const GOLD_HEX = "#E8C252"

// 回っている間に場の本物のカードを隠すための集合（再描画が入っても戻らないよう保持する）
const hiddenFlipIds = new Set<string>()
const revealTimers = new Map<string, number>()

// 裏返り終わるまで、次の選択の欄を隠す（css の .vfx-flipping）。前の演出が長く続いて待たされるときは、
// 操作を止めないように PANEL_HIDE_MAX_MS で欄を出す（その後の裏返りは欄の上に重ねて流す）
const PANEL_HIDE_MAX_MS = 1500
let panelTimer = 0
function syncFlippingClass(): void {
    const root = document.documentElement
    if (hiddenFlipIds.size === 0) {
        window.clearTimeout(panelTimer)
        panelTimer = 0
        root.classList.remove("vfx-flipping")
    } else if (panelTimer === 0) {
        root.classList.add("vfx-flipping")
        if (currentFreezeMs() === null) panelTimer = window.setTimeout(() => root.classList.remove("vfx-flipping"), PANEL_HIDE_MAX_MS)
    }
}

// 前の演出が終わって裏返りが始まるまで、元の場所に置いておく「裏返る前のカード」。
// 盤面はもう裏返った後で描かれているので、これが無いと、カードの無い所から突然回り始めて見える（2027-01-02 ユーザー指摘）
const stills = new Map<string, HTMLElement>()
function removeStill(instanceId: string): void {
    stills.get(instanceId)?.remove()
    stills.delete(instanceId)
}
function cardBoxSize(el: HTMLElement | null): { w: number; h: number } {
    const ref = el ?? document.querySelector<HTMLElement>("#my-spirits .card, #opp-spirits .card, #my-nexuses .card, #opp-nexuses .card")
    const w = ref?.offsetWidth || 68
    // ネクサスの欄は横長に切り抜いて見せているので、いつもカードの縦横の比で描く（そのままの大きさだと絵がつぶれる）
    return { w, h: Math.max(ref?.offsetHeight || 0, w * (985 / 675)) }
}
// 欄の大きさ（box）に収まる縮め方。ネクサスの欄はカードより小さいので、そのまま置くと隣のカードにかぶる
interface PosBox { x: number; y: number; w?: number; h?: number }
function fitScale(card: { w: number; h: number }, tf: string, box: { w?: number | undefined; h?: number | undefined } | null): number {
    if (!box?.w || !box.h) return 1
    const sideways = tf !== "" && Math.abs(new DOMMatrix(tf).b) > 0.5
    return Math.min(1, box.w / (sideways ? card.h : card.w), box.h / (sideways ? card.w : card.h))
}

export function showFlipStill(instanceId: string, fromCardId: string, pos: PosBox | null): void {
    const layers = ensureLayers()
    const url = cardImageUrl(fromCardId, "lg")
    if (!layers || !pos || url === null || stills.has(instanceId)) return
    const target = cardElementById(instanceId)
    const { w, h } = cardBoxSize(target)
    const tf = target ? restingPose(target).transform : ""
    const el = document.createElement("div")
    el.className = "pc-vfx-rebirth-still"
    el.style.left = `${pos.x}px`
    el.style.top = `${pos.y}px`
    el.style.width = `${w}px`
    el.style.height = `${h}px`
    el.style.transform = tf ? `translate3d(-50%, -50%, 0) ${tf}` : "translate3d(-50%, -50%, 0)"
    el.style.scale = String(fitScale({ w, h }, tf, pos))
    const img = document.createElement("img")
    img.src = url
    img.alt = ""
    img.className = "pc-vfx-rebirth-img"
    el.appendChild(img)
    layers.overlay.appendChild(el)
    stills.set(instanceId, el)
}

// 段を移るカードが抜けた場所。盤面はもう詰めて描かれているので、裏返って動き出すまで、見えない板で元の場所を空けておく
// （空けないと、詰めてきた隣のカードに、裏返るカードが重なる。2027-01-02 ユーザー指摘）
interface Gap { el: HTMLElement; zone: HTMLElement; beforeId: string | null; watch: MutationObserver }
const gaps = new Map<string, Gap>()
type OldRects = ReadonlyMap<string, { x: number; y: number; w: number; h: number }>

export function holdGap(instanceId: string, leavingId: string, isMine: boolean, fromNexus: boolean, old: OldRects): void {
    const pos = old.get(leavingId)
    const zone = document.getElementById(`${isMine ? "my" : "opp"}-${fromNexus ? "nexuses" : "spirits"}`)
    if (!pos || !zone || gaps.has(instanceId)) return
    const idOf = (el: Element): string | undefined => (el as HTMLElement).dataset?.instanceId
    // 元の並びで、抜けたカードの次にあったカード（同じ行の右、または次の行）
    const next = [...zone.children].find((el) => {
        const o = old.get(idOf(el) ?? "")
        return o !== undefined && (o.y > pos.y + pos.h / 2 || (Math.abs(o.y - pos.y) <= pos.h / 2 && o.x > pos.x))
    })
    const beforeId = next ? (idOf(next) ?? null) : null
    const el = document.createElement("div")
    el.className = "pc-vfx-rebirth-gap"
    el.style.width = `${pos.w}px`
    el.style.height = `${pos.h}px`
    const put = (): void => {
        const at = beforeId === null ? null : ([...zone.children].find((k) => idOf(k) === beforeId) ?? null)
        if (beforeId !== null) zone.insertBefore(el, at)
    }
    put()
    // 余白のぶんを合わせる：次のカードが、元の位置に戻る幅にする
    const nextPos = beforeId === null ? undefined : old.get(beforeId)
    const nextEl = beforeId === null ? null : cardElementById(beforeId)
    const nowPos = nextEl ? restingPose(nextEl).center : null
    if (nextPos && nowPos && Math.abs(nowPos.y - nextPos.y) < 8) el.style.width = `${Math.max(0, pos.w + (nextPos.x - nowPos.x))}px`
    // 描き直されても空けておく
    const watch = new MutationObserver(() => {
        if (!el.isConnected) put()
    })
    watch.observe(zone, { childList: true })
    gaps.set(instanceId, { el, zone, beforeId, watch })
}

function releaseGap(instanceId: string): void {
    const gap = gaps.get(instanceId)
    if (!gap) return
    gaps.delete(instanceId)
    gap.watch.disconnect()
    gap.el.remove()
}

// 演出が何かの理由で始まらなくても、カードと選択の欄が隠れたままにならない上限（前の演出の待ち時間も含む）
const HIDE_LIMIT_MS = 5000

export function isFlipHidden(instanceId: string): boolean {
    return hiddenFlipIds.has(instanceId)
}

export function hideRealCardForFlip(instanceId: string): void {
    hiddenFlipIds.add(instanceId)
    const prev = revealTimers.get(instanceId)
    if (prev !== undefined) {
        window.clearTimeout(prev)
        revealTimers.delete(instanceId)
    }
    syncFlippingClass()
    if (currentFreezeMs() === null) scheduleRevealRealCard(instanceId, HIDE_LIMIT_MS)
    const el = cardElementById(instanceId)
    if (el) {
        el.classList.remove("card-flipping")
        el.classList.add("vfx-rebirth-hidden")
    }
}

export function revealRealCardAfterFlip(instanceId: string): void {
    removeStill(instanceId)
    releaseGap(instanceId)
    hiddenFlipIds.delete(instanceId)
    const prev = revealTimers.get(instanceId)
    if (prev !== undefined) {
        window.clearTimeout(prev)
        revealTimers.delete(instanceId)
    }
    syncFlippingClass()
    const el = cardElementById(instanceId)
    if (el) el.classList.remove("vfx-rebirth-hidden")
}

function scheduleRevealRealCard(instanceId: string, delayMs: number): void {
    const prev = revealTimers.get(instanceId)
    if (prev !== undefined) window.clearTimeout(prev)
    revealTimers.set(
        instanceId,
        window.setTimeout(() => {
            revealTimers.delete(instanceId)
            revealRealCardAfterFlip(instanceId)
        }, delayMs),
    )
}

function currentFreezeMs(): number | null {
    const raw = document.documentElement.dataset.vfxFreezeMs
    if (raw === undefined || raw === "") return null
    const n = Number(raw)
    return Number.isFinite(n) && n >= 0 ? n : null
}

function applyFreezeOrRemove(el: HTMLElement | SVGElement, delayMs: number, durationMs: number, freezeMs: number | null): void {
    if (freezeMs !== null) {
        el.style.animationPlayState = "paused"
        el.style.animationDelay = `${delayMs - freezeMs}ms`
        return
    }
    if (delayMs > 0) el.style.animationDelay = `${delayMs}ms`
    window.setTimeout(() => el.remove(), delayMs + durationMs + 40)
}

function applyChildFreeze(el: HTMLElement, delayMs: number, freezeMs: number | null): void {
    if (freezeMs !== null) {
        el.style.animationPlayState = "paused"
        el.style.animationDelay = `${delayMs - freezeMs}ms`
    } else if (delayMs > 0) {
        el.style.animationDelay = `${delayMs}ms`
    }
}

// 場のカードが動きを終えたときの静止位置と向き（kourin.ts と同じ測り方）
function restingPose(el: HTMLElement): { center: ReturnType<typeof centerInBoard>; transform: string } {
    const { animation, transition } = el.style
    el.style.animation = "none"
    el.style.transition = "none"
    const center = centerInBoard(el)
    const raw = window.getComputedStyle(el).transform
    el.style.animation = animation
    el.style.transition = transition
    if (raw === "none" || raw === "") return { center, transform: "" }
    const m = new DOMMatrix(raw)
    return { center, transform: `matrix(${m.a}, ${m.b}, ${m.c}, ${m.d}, 0, 0)` }
}

function cardPrimaryColorHex(card: CardData | null): string {
    const c = card?.colors[0]
    return c ? (COLOR_HEX[c] ?? GOLD_HEX) : GOLD_HEX
}

function safeMaster(cardId: string): CardData | null {
    try {
        return master(cardId)
    } catch {
        return null
    }
}

export type RebirthKind = "rebirth" | "rokuten" | "zero" | "effect" | "kongenKaiki"

export interface RebirthVfxParams {
    kind: RebirthKind
    fromCardId: string
    toCardId: string
    cardName: string
    instanceId: string
    vanished: boolean
    isMine: boolean
    mode: VfxMode
    originPos?: PosBox | null | undefined
    fallbackSize?: { width: number; height: number } | null | undefined
    fallbackTransform?: string | undefined
}

function plateBadgeInfo(kind: RebirthKind): { text: string; wordColor: string } | null {
    if (kind === "effect") return null
    if (kind === "rokuten") return { text: "《六天転醒》", wordColor: "var(--c-blue)" }
    if (kind === "kongenKaiki") return { text: "【根幻回帰】", wordColor: "var(--c-purple)" }
    if (kind === "zero") return { text: "《零転醒》", wordColor: "var(--c-red)" }
    return { text: "《転醒》", wordColor: "var(--c-red)" }
}

function setArcVars(el: HTMLElement, sx: number, sy: number, ex: number, ey: number): void {
    const dx = ex - sx
    const dy = ey - sy
    const dist = Math.hypot(dx, dy)
    if (dist <= 12) {
        el.style.setProperty("--rx0", "0px")
        el.style.setProperty("--ry0", "0px")
        el.style.setProperty("--rx25", "0px")
        el.style.setProperty("--ry25", "0px")
        el.style.setProperty("--rx50", "0px")
        el.style.setProperty("--ry50", "0px")
        el.style.setProperty("--rx75", "0px")
        el.style.setProperty("--ry75", "0px")
        return
    }
    const nx = -dy / dist
    const ny = dx / dist
    const bend = Math.min(54, Math.max(20, dist * 0.22)) * (dx >= 0 ? -1 : 1)
    // 終点（ex, ey）を基準にした相対座標で 2 次ベジェ曲線を描く
    const ox = sx - ex
    const oy = sy - ey
    const cx = ox * 0.5 + nx * bend
    const cy = oy * 0.5 + ny * bend
    const pt = (t: number): { x: number; y: number } => {
        const u = 1 - t
        return {
            x: u * u * ox + 2 * u * t * cx,
            y: u * u * oy + 2 * u * t * cy,
        }
    }
    const p25 = pt(0.25)
    const p50 = pt(0.5)
    const p75 = pt(0.75)
    el.style.setProperty("--rx0", `${ox.toFixed(1)}px`)
    el.style.setProperty("--ry0", `${oy.toFixed(1)}px`)
    el.style.setProperty("--rx25", `${p25.x.toFixed(1)}px`)
    el.style.setProperty("--ry25", `${p25.y.toFixed(1)}px`)
    el.style.setProperty("--rx50", `${p50.x.toFixed(1)}px`)
    el.style.setProperty("--ry50", `${p50.y.toFixed(1)}px`)
    el.style.setProperty("--rx75", `${p75.x.toFixed(1)}px`)
    el.style.setProperty("--ry75", `${p75.y.toFixed(1)}px`)
}

// 実戦と演出テストパネルの共通本体
export function playRebirth(params: RebirthVfxParams): void {
    if (params.mode === "off") {
        revealRealCardAfterFlip(params.instanceId)
        return
    }
    const layers = ensureLayers()
    if (!layers) {
        revealRealCardAfterFlip(params.instanceId)
        return
    }

    removeStill(params.instanceId)
    const freezeMs = currentFreezeMs()
    const toCard = safeMaster(params.toCardId)
    const colorHex = cardPrimaryColorHex(toCard)
    const flipMs = params.vanished ? REBIRTH_VANISH_MS : params.kind === "kongenKaiki" ? KONGEN_FLIP_MS : REBIRTH_FLIP_MS

    const targetEl = cardElementById(params.instanceId)
    const pose = targetEl ? restingPose(targetEl) : null
    const dest = pose?.center ?? (params.originPos ? { x: params.originPos.x, y: params.originPos.y, rect: new DOMRect(params.originPos.x, params.originPos.y, params.fallbackSize?.width ?? 68, params.fallbackSize?.height ?? 96) } : null)

    // 「控えめ」設定では札だけ出す（カード本体はすぐ表示）
    if (params.mode !== "on" || !dest) {
        revealRealCardAfterFlip(params.instanceId)
    } else {
        const { w: cardW, h: cardH } = cardBoxSize(targetEl)
        const cardTf = pose?.transform || params.fallbackTransform || ""
        const origin = params.originPos ?? { x: dest.x, y: dest.y }
        // 段を移るときは、その場で裏返ってから新しい場所へ動く。光・輪・シンボルは、裏返る場所に出す
        const travelMs = params.vanished || Math.hypot(dest.x - origin.x, dest.y - origin.y) <= 12 || !flipTravels(params.fromCardId, params.toCardId) ? 0 : REBIRTH_TRAVEL_MS
        const at = travelMs > 0 ? origin : { x: dest.x, y: dest.y }

        // ① 半回転（0〜700ms。消滅時は 0〜600ms、根幻回帰は 0〜600ms 逆回転）
        const inFlipWindow = freezeMs === null || freezeMs < flipMs + travelMs
        if (inFlipWindow) {
            hideRealCardForFlip(params.instanceId)
            // 動き出したら、空けておいた元の場所を詰める
            if (travelMs > 0) {
                if (freezeMs === null) window.setTimeout(() => releaseGap(params.instanceId), flipMs + travelMs * 0.4)
                else if (freezeMs >= flipMs + travelMs * 0.4) releaseGap(params.instanceId)
            }
            if (freezeMs === null) scheduleRevealRealCard(params.instanceId, flipMs + travelMs)

            const move = document.createElement("div")
            move.className = `pc-vfx-rebirth-move${params.vanished ? " is-vanish" : ""}`
            move.dataset.fromCardId = params.fromCardId
            move.dataset.toCardId = params.toCardId
            move.dataset.kind = params.kind
            move.dataset.flipInstanceId = params.instanceId
            move.style.left = `${dest.x}px`
            move.style.top = `${dest.y}px`
            move.style.width = `${cardW}px`
            move.style.height = `${cardH}px`
            move.style.setProperty("--vfx-flip-ms", `${flipMs}ms`)
            move.style.setProperty("--vfx-rebirth-color", colorHex)
            setArcVars(move, at.x, at.y, dest.x, dest.y)
            move.style.setProperty("--vfx-travel-ms", `${Math.max(1, travelMs)}ms`)
            move.style.setProperty("--fit-from", String(fitScale({ w: cardW, h: cardH }, cardTf, params.originPos ?? null)))
            move.style.setProperty("--fit-to", String(travelMs > 0 ? fitScale({ w: cardW, h: cardH }, cardTf, { w: dest.rect.width, h: dest.rect.height }) : 1))

            const orient = document.createElement("div")
            orient.className = "pc-vfx-rebirth-orient"
            if (cardTf) orient.style.transform = cardTf

            const shadow = document.createElement("div")
            shadow.className = "pc-vfx-rebirth-shadow"
            shadow.style.setProperty("--vfx-flip-ms", `${flipMs}ms`)

            const card = document.createElement("div")
            card.className = `pc-vfx-rebirth-card${params.kind === "kongenKaiki" ? " is-reverse" : ""}${params.vanished ? " is-vanish" : ""}`
            card.style.setProperty("--vfx-flip-ms", `${flipMs}ms`)

            const front = document.createElement("div")
            front.className = "pc-vfx-rebirth-face is-front"
            const frontUrl = cardImageUrl(params.fromCardId, "lg")
            if (frontUrl) {
                const img = document.createElement("img")
                img.src = frontUrl
                img.alt = ""
                img.className = "pc-vfx-rebirth-img"
                front.appendChild(img)
            }

            const back = document.createElement("div")
            back.className = "pc-vfx-rebirth-face is-back"
            const backUrl = cardImageUrl(params.toCardId, "lg")
            if (backUrl) {
                const img = document.createElement("img")
                img.src = backUrl
                img.alt = ""
                img.className = "pc-vfx-rebirth-img"
                back.appendChild(img)
            }

            card.append(front, back)
            if (params.vanished) {
                const drain = document.createElement("div")
                drain.className = "pc-vfx-rebirth-drain"
                drain.style.setProperty("--vfx-flip-ms", `${flipMs}ms`)
                back.appendChild(drain)
                applyChildFreeze(drain, 0, freezeMs)
            }
            const big = document.createElement("div")
            big.className = "pc-vfx-rebirth-super"
            big.append(shadow, card)
            orient.appendChild(big)
            move.appendChild(orient)
            layers.overlay.appendChild(move)
            applyChildFreeze(shadow, 0, freezeMs)
            applyChildFreeze(card, 0, freezeMs)
            // 動きは3つ：段の移動・持ち上げて元の欄の大きさから広げる・着く先の欄の大きさへ縮める
            const shift = freezeMs ?? 0
            move.style.animationDelay = [flipMs, 0, flipMs].map((d) => `${d - shift}ms`).join(", ")
            if (freezeMs !== null) move.style.animationPlayState = "paused"
            if (freezeMs === null) window.setTimeout(() => move.remove(), flipMs + travelMs + 40)
        } else {
            revealRealCardAfterFlip(params.instanceId)
        }

        // ② 光（350〜850ms。消滅時は裏が開いた瞬間に光が消えるため出さない）
        if (!params.vanished) {
            const glowDelay = params.kind === "kongenKaiki" ? 300 : REBIRTH_GLOW_DELAY_MS
            const burstColors = [colorHex]
            burstColors.forEach((hex, idx) => {
                const d = glowDelay + idx * ROKUTEN_STEP_MS
                if (freezeMs === null || (freezeMs >= d && freezeMs < d + REBIRTH_GLOW_MS)) {
                    const burst = document.createElement("div")
                    burst.className = "pc-vfx-rebirth-burst"
                    burst.style.left = `${at.x}px`
                    burst.style.top = `${at.y}px`
                    burst.style.width = `${Math.max(dest.rect.width, cardTf ? 0 : cardW)}px`
                    burst.style.height = `${Math.max(dest.rect.height, cardTf ? 0 : cardH)}px`
                    burst.style.setProperty("--vfx-rebirth-color", hex)
                    layers.overlay.appendChild(burst)
                    applyFreezeOrRemove(burst, d, REBIRTH_GLOW_MS, freezeMs)
                }
            })

            // 《転醒》の文字の飾りと同じ黒・赤・青の輪が、カードのまわりに一瞬広がる（《六天転醒》は、さらに6色のシンボル）
            const isRokuten = params.kind === "rokuten"
            if (params.kind !== "effect" && params.kind !== "kongenKaiki") {
                const size = Math.hypot(cardW, cardH)
                const ringDelay = glowDelay - 60
                if (freezeMs === null || (freezeMs >= ringDelay && freezeMs < ringDelay + RING_MS)) {
                    const ring = document.createElement("div")
                    ring.className = "pc-vfx-rebirth-rings"
                    ring.style.left = `${at.x}px`
                    ring.style.top = `${at.y}px`
                    ring.style.width = ring.style.height = `${size * 1.55}px`
                    const big = document.createElement("div")
                    big.className = "pc-vfx-rebirth-rings-big"
                    for (const c of ["black", "red", "blue"]) {
                        const r = document.createElement("i")
                        r.className = `is-${c}`
                        big.appendChild(r)
                        applyChildFreeze(r, ringDelay, freezeMs)
                    }
                    ring.appendChild(big)
                    layers.overlay.appendChild(ring)
                    applyFreezeOrRemove(ring, ringDelay, RING_MS, freezeMs)
                }
                if (isRokuten) {
                    SIX_COLORS.forEach((c, i) => {
                        const d = ringDelay + i * SYMBOL_STEP_MS
                        if (freezeMs !== null && (freezeMs < d || freezeMs >= d + SYMBOL_MS)) return
                        const a = ((i * 60 - 90) * Math.PI) / 180
                        const sym = document.createElement("img")
                        sym.src = SYMBOL_IMG[c]
                        sym.alt = ""
                        sym.className = "pc-vfx-rebirth-symbol"
                        sym.style.left = `${at.x}px`
                        sym.style.top = `${at.y}px`
                        sym.style.width = sym.style.height = `${Math.max(20, cardW * 0.46)}px`
                        sym.style.setProperty("--sx", `${(Math.cos(a) * size * 0.66).toFixed(1)}px`)
                        sym.style.setProperty("--sy", `${(Math.sin(a) * size * 0.66).toFixed(1)}px`)
                        layers.overlay.appendChild(sym)
                        applyFreezeOrRemove(sym, d, SYMBOL_MS, freezeMs)
                    })
                }
            }

            // カードの面を細い光の筋が左から右へ1回だけ走る
            if (freezeMs === null || (freezeMs >= glowDelay && freezeMs < glowDelay + REBIRTH_SHIMMER_MS)) {
                const shimmerWrap = document.createElement("div")
                shimmerWrap.className = "pc-vfx-rebirth-shimmer-wrap"
                shimmerWrap.style.left = `${at.x}px`
                shimmerWrap.style.top = `${at.y}px`
                shimmerWrap.style.width = `${cardW}px`
                shimmerWrap.style.height = `${cardH}px`
                shimmerWrap.style.transform = cardTf ? `translate3d(-50%, -50%, 0) ${cardTf}` : "translate3d(-50%, -50%, 0)"

                const streak = document.createElement("div")
                streak.className = "pc-vfx-rebirth-shimmer"
                streak.style.setProperty("--vfx-rebirth-color", colorHex)
                shimmerWrap.appendChild(streak)
                layers.overlay.appendChild(shimmerWrap)
                applyChildFreeze(streak, glowDelay, freezeMs)
                if (freezeMs === null) {
                    window.setTimeout(() => shimmerWrap.remove(), glowDelay + REBIRTH_SHIMMER_MS + 40)
                }
            }
        }
    }

    // ③ 札（700〜1600ms。根幻回帰は 600〜1200ms。消滅・裏返す効果は出さない）
    const badgeInfo = params.vanished ? null : plateBadgeInfo(params.kind)
    if (badgeInfo) {
        const plateMs = params.kind === "kongenKaiki" ? KONGEN_PLATE_MS : REBIRTH_PLATE_MS
        const plateDelay = params.mode === "minimal" ? 0 : (params.kind === "kongenKaiki" ? KONGEN_PLATE_DELAY_MS : REBIRTH_PLATE_DELAY_MS) + (flipTravels(params.fromCardId, params.toCardId) ? REBIRTH_TRAVEL_MS : 0)
        if (freezeMs === null || (freezeMs >= plateDelay && freezeMs < plateDelay + plateMs)) {
            const plate = document.createElement("div")
            plate.className = "pc-vfx-rebirth-plate"
            plate.style.setProperty("--vfx-rebirth-color", colorHex)
            plate.style.setProperty("--vfx-rebirth-word-color", badgeInfo.wordColor)
            plate.style.setProperty("--vfx-plate-ms", `${plateMs}ms`)

            const badge = document.createElement("span")
            badge.className = "pc-vfx-rebirth-badge"
            badge.textContent = badgeInfo.text

            const title = document.createElement("span")
            title.className = "pc-vfx-rebirth-name"
            title.textContent = toCard ? displayCardName(toCard) : trMessage(params.cardName)

            plate.append(badge, title)
            layers.overlay.appendChild(plate)
            applyFreezeOrRemove(plate, plateDelay, plateMs, freezeMs)
        }
    }
}

function kindFromCause(cause: FlipCause): RebirthKind {
    if (cause.kind === "effect") return "effect"
    if (cause.name === "六天転醒") return "rokuten"
    if (cause.name === "零転醒") return "zero"
    return "rebirth"
}

export function playFlipVfx(
    view: GameView,
    ev: Extract<GameEvent, { type: "flip" }>,
    mode: VfxMode,
    originPos?: PosBox | null,
): void {
    playRebirth({
        kind: kindFromCause(ev.cause),
        fromCardId: ev.fromCardId,
        toCardId: ev.toCardId,
        cardName: ev.cardName,
        instanceId: ev.instanceId,
        vanished: ev.result === "vanished",
        isMine: ev.pid === view.you,
        mode,
        originPos,
    })
}

export function playKongenKaikiVfx(
    view: GameView,
    ev: Extract<GameEvent, { type: "kongenKaiki" }>,
    mode: VfxMode,
    originPos?: PosBox | null,
): void {
    playRebirth({
        kind: "kongenKaiki",
        fromCardId: ev.fromCardId,
        toCardId: ev.toCardId,
        cardName: ev.cardName,
        instanceId: ev.toInstanceId,
        vanished: false,
        isMine: ev.pid === view.you,
        mode,
        originPos,
    })
}

export interface CountUpVfxParams {
    pid: PlayerId
    amount: number
    sourceInstanceId: string | null
    isMine: boolean
    mode: VfxMode
    originPos?: PosBox | null | undefined
    delayMs?: number | undefined // 裏返ったカードから飛ぶときは、裏が開いてから飛ばす
}

function resolveCountBadgePos(isMine: boolean): { x: number; y: number } | null {
    const burst = document.getElementById(isMine ? "my-burst" : "opp-burst")
    const badge = burst?.querySelector<HTMLElement>(".tensei-count-badge") ?? burst
    const pos = badge ? centerInBoard(badge) : null
    return pos ? { x: pos.x, y: pos.y } : null
}

function resolveVoidOriginPos(isMine: boolean, dest: { x: number; y: number }): { x: number; y: number } {
    // ボイドの側（盤面の外縁寄り）から弧を描いて飛ばす
    const x = Math.max(24, dest.x - 110)
    const y = isMine ? Math.max(36, dest.y - 90) : Math.min(window.innerHeight - 36, dest.y + 90)
    return { x, y }
}

// カウント増加：光の粒がカード（またはボイド側）からカウントの帯へ弧を描いて飛び、届いた瞬間に数字が切り替わる（0.4秒・操作を待たせない）
export function playCountUp(params: CountUpVfxParams): void {
    if (params.mode === "off" || params.amount <= 0) {
        releaseDeferredStat(params.pid, "count", params.amount)
        return
    }
    const layers = ensureLayers()
    const dest = resolveCountBadgePos(params.isMine)
    if (!layers || !dest) {
        releaseDeferredStat(params.pid, "count", params.amount)
        return
    }

    const freezeMs = currentFreezeMs()
    const delayMs = params.delayMs ?? 0
    if (freezeMs !== null && freezeMs < delayMs) return
    if (freezeMs !== null && freezeMs >= delayMs + COUNT_UP_MS) {
        releaseDeferredStat(params.pid, "count", params.amount)
        return
    }

    let origin: { x: number; y: number } | null = null
    if (params.sourceInstanceId) {
        const el = cardElementById(params.sourceInstanceId)
        if (el && isCardVisibleInBoard(el)) {
            const p = centerInBoard(el)
            if (p) origin = { x: p.x, y: p.y }
        }
        if (!origin && params.originPos) origin = params.originPos
    }
    if (!origin) origin = resolveVoidOriginPos(params.isMine, dest)

    const dx = dest.x - origin.x
    const dy = dest.y - origin.y
    const dist = Math.hypot(dx, dy)
    const nx = dist > 1 ? -dy / dist : 0
    const ny = dist > 1 ? dx / dist : -1
    const bend = Math.min(52, Math.max(20, dist * 0.22)) * (dx >= 0 ? -1 : 1)
    const cx = dx * 0.5 + nx * bend
    const cy = dy * 0.5 + ny * bend
    const pt = (t: number): { x: number; y: number } => {
        const u = 1 - t
        return { x: 2 * u * t * cx + t * t * dx, y: 2 * u * t * cy + t * t * dy }
    }
    const p25 = pt(0.25)
    const p50 = pt(0.5)
    const p75 = pt(0.75)

    const orb = document.createElement("div")
    orb.className = "pc-vfx-count-orb"
    orb.style.left = `${origin.x}px`
    orb.style.top = `${origin.y}px`
    orb.style.setProperty("--x25", `${p25.x.toFixed(1)}px`)
    orb.style.setProperty("--y25", `${p25.y.toFixed(1)}px`)
    orb.style.setProperty("--x50", `${p50.x.toFixed(1)}px`)
    orb.style.setProperty("--y50", `${p50.y.toFixed(1)}px`)
    orb.style.setProperty("--x75", `${p75.x.toFixed(1)}px`)
    orb.style.setProperty("--y75", `${p75.y.toFixed(1)}px`)
    orb.style.setProperty("--dx", `${dx.toFixed(1)}px`)
    orb.style.setProperty("--dy", `${dy.toFixed(1)}px`)
    orb.style.setProperty("--vfx-flow-ms", `${COUNT_UP_MS}ms`)
    layers.overlay.appendChild(orb)
    applyFreezeOrRemove(orb, delayMs, COUNT_UP_MS, freezeMs)

    if (freezeMs === null) {
        window.setTimeout(() => {
            releaseDeferredStat(params.pid, "count", params.amount)
        }, delayMs + COUNT_UP_MS)
    }
}

export function playCountUpVfx(
    view: GameView,
    ev: Extract<GameEvent, { type: "countUp" }>,
    mode: VfxMode,
    originPos?: PosBox | null,
    delayMs?: number,
): void {
    playCountUp({
        pid: ev.pid,
        amount: ev.amount,
        sourceInstanceId: ev.sourceInstanceId,
        isMine: ev.pid === view.you,
        mode,
        originPos,
        delayMs,
    })
}
