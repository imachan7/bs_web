// バースト発動演出（裏向きカードの周囲に属性色の波動が広がる → 裏返る → カード画像と名前を表示）
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { tr, trText } from "../../../../shared/i18n"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { burstConditionText } from "../../effectText"
import { BURST_COLOR_THEME, VfxMode, activeCutinTimer } from "./common"
import { centerInBoard, clearActiveCenterCutin, ensureLayers } from "./queue"
import { isSpectating, sideWord } from "../spectate"

// 3. バースト発動演出（裏向きカードの周囲に属性色の波動が広がる → 裏返る → カード画像と名前を表示）
// ---------------------------------------------------------------------------
export function playBurstActivationVfx(
    card: CardData | null,
    cardName: string,
    isMine: boolean,
    mode: VfxMode,
    overrideColor?: Color,
): void {
    const layers = ensureLayers()
    if (!layers) return

    const color: Color = overrideColor ?? card?.colors[0] ?? "red"
    const theme = BURST_COLOR_THEME[color]

    // 1. バースト枠からの属性カラー波紋＆枠フラッシュ
    const burstZone = document.getElementById(isMine ? "my-burst" : "opp-burst")
    if (burstZone) {
        burstZone.style.setProperty("--vfx-b-main", theme.main)
        burstZone.style.setProperty("--vfx-b-bright", theme.bright)
        burstZone.classList.remove("vfx-burst-erupt")
        void burstZone.offsetWidth
        burstZone.classList.add("vfx-burst-erupt")
        window.setTimeout(() => burstZone.classList.remove("vfx-burst-erupt"), 850)

        const pos = centerInBoard(burstZone)
        if (pos) {
            const ring = document.createElement("div")
            ring.className = "pc-vfx-ring burst-open"
            ring.style.left = `${pos.x}px`
            ring.style.top = `${pos.y}px`
            ring.style.setProperty("--vfx-b-main", theme.main)
            ring.style.setProperty("--vfx-b-bright", theme.bright)
            layers.overlay.appendChild(ring)
            window.setTimeout(() => ring.remove(), 880)
        }
    }

    if (mode === "minimal") return

    // 2. カード単体フォーカスのバースト反転演出（光柱や全幅帯は使わず、カード周囲の属性波動→反転→カード＆名前表示）
    clearActiveCenterCutin(layers.overlay)

    const stage = document.createElement("div")
    stage.className = `pc-vfx-burst-stage color-${color} ${isMine ? "mine" : "opp"}`
    stage.style.setProperty("--vfx-b-main", theme.main)
    stage.style.setProperty("--vfx-b-bright", theme.bright)
    stage.style.setProperty("--vfx-b-deep", theme.deep)
    stage.style.setProperty("--vfx-b-mid", theme.mid)
    stage.style.setProperty("--vfx-b-stripe", theme.stripe)

    const center = document.createElement("div")
    center.className = "pc-vfx-burst-center"

    // カード周囲に広がる属性色の演出レイヤー（裏向きカードの外縁から幾重にも広がる波動＋反転時の弾け）
    const cardWrap = document.createElement("div")
    cardWrap.className = "pc-vfx-burst-card-wrap"

    const aura1 = document.createElement("div")
    aura1.className = "pc-vfx-burst-aura wave-1"
    const aura2 = document.createElement("div")
    aura2.className = "pc-vfx-burst-aura wave-2"
    const aura3 = document.createElement("div")
    aura3.className = "pc-vfx-burst-aura wave-3"
    const corona = document.createElement("div")
    corona.className = "pc-vfx-burst-corona"
    const popRing = document.createElement("div")
    popRing.className = "pc-vfx-burst-flip-pop"

    // 小さく現れて回転しながら広がる、属性色の複雑なデジタル格子円盤（広がり切ったところでカードが裏返る）
    const gridDisc = document.createElement("div")
    gridDisc.className = "pc-vfx-burst-grid"
    const outerImg = document.createElement("img")
    outerImg.className = "pc-vfx-burst-grid-img outer"
    outerImg.alt = ""
    outerImg.src = getBurstGridTexture(color, "outer")
    const innerImg = document.createElement("img")
    innerImg.className = "pc-vfx-burst-grid-img inner"
    innerImg.alt = ""
    innerImg.src = getBurstGridTexture(color, "inner")
    gridDisc.append(outerImg, innerImg)

    cardWrap.append(gridDisc, aura1, aura2, aura3, corona, popRing, buildBurstFlipCard(card, cardName, color))

    // 反転後にカード下へすっきり出るカード名プレート
    const caption = document.createElement("div")
    caption.className = "pc-vfx-burst-caption"

    const meta = document.createElement("div")
    meta.className = "pc-vfx-burst-meta"

    const icon = document.createElement("img")
    icon.className = "pc-vfx-timing-img"
    icon.src = "/imgs/timing/burst.png"
    icon.alt = tr`バースト`

    const tag = document.createElement("span")
    tag.className = "pc-vfx-burst-tag"
    tag.textContent = isSpectating() ? tr`${sideWord(isMine, "")}のバースト発動` : isMine ? tr`バースト発動` : tr`相手バースト発動`

    meta.append(icon, tag)

    const cond = card ? burstConditionText(card.effect) : ""
    if (cond) {
        const condEl = document.createElement("span")
        condEl.className = "pc-vfx-burst-cond"
        condEl.textContent = cond
        meta.appendChild(condEl)
    }

    const title = document.createElement("div")
    title.className = "pc-vfx-burst-name"
    title.textContent = cardName

    const sub = document.createElement("div")
    sub.className = "pc-vfx-burst-sub"
    sub.textContent = card ? tr`${trText(CARD_TYPE_LABELS[card.type])}  /  コスト ${card.cost}` : tr`伏せカード開放`

    caption.append(meta, title, sub)
    center.append(cardWrap, caption)
    stage.appendChild(center)
    layers.overlay.appendChild(stage)

    activeCutinTimer.current = window.setTimeout(() => {
        stage.remove()
        activeCutinTimer.current = null
    }, 2250)
}

// バースト用の高密度デジタル格子円盤を Canvas でプロシージャル生成して色別キャッシュする
export const burstGridTextureCache = new Map<string, string>()

export function seededRng(seed: number): () => number {
    let s = seed >>> 0
    return () => {
        s = (s + 0x6D2B79F5) >>> 0
        let t = Math.imul(s ^ (s >>> 15), 1 | s)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

export function getBurstGridTexture(color: Color, layer: "outer" | "inner"): string {
    const key = `${color}:${layer}`
    const cached = burstGridTextureCache.get(key)
    if (cached) return cached

    const theme = BURST_COLOR_THEME[color]
    const size = layer === "outer" ? 512 : 340
    const canvas = document.createElement("canvas")
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext("2d")
    if (!ctx) return ""

    const rng = seededRng(layer === "outer" ? 0x5B2A91F3 : 0x9C4E12B7)
    const gridN = layer === "outer" ? 40 : 28
    const cell = size / gridN
    const mid = (gridN - 1) / 2
    const baseR = gridN * (layer === "outer" ? 0.452 : 0.435)

    // 1. 不揃いな階段状の円形ビットマップマスクを構築（外縁が細かな矩形の段差でギザギザになる）
    const mask: boolean[][] = Array.from({ length: gridN }, () => Array<boolean>(gridN).fill(false))
    for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
            const dx = gx - mid
            const dy = gy - mid
            const dist = Math.hypot(dx, dy)
            const ang = Math.atan2(dy, dx)
            // 角度ごとの多周波うねり＋セル単位の揺らぎで非対称なピクセル円輪郭を作る
            const wave =
                Math.sin(ang * 7 + 0.4) * 0.95 +
                Math.cos(ang * 13 - 1.1) * 0.65 +
                Math.sin(ang * 19 + 2.3) * 0.45 +
                (rng() - 0.5) * 1.15
            if (dist <= baseR + wave) {
                mask[gy]![gx] = true
            }
        }
    }

    // 階段状シルエットのクリッピングパスを作成
    ctx.save()
    ctx.beginPath()
    for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
            if (mask[gy]![gx]) {
                ctx.rect(gx * cell, gy * cell, cell + 0.35, cell + 0.35)
            }
        }
    }
    ctx.clip()

    // 2. 下地の暗色グラデーション（中央がやや明るく、中周に暗めのリング帯、外周にかけて再び濃密）
    if (layer === "outer") {
        const bg = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.5)
        bg.addColorStop(0, theme.mid)
        bg.addColorStop(0.36, theme.deep)
        bg.addColorStop(0.54, "#080507")
        bg.addColorStop(0.76, theme.mid)
        bg.addColorStop(1, theme.deep)
        ctx.globalAlpha = 0.88
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, size, size)
    }

    // 以降は加算合成で重なる格子線・ドット・交点が自然に発光するように描く
    ctx.globalCompositeOperation = "lighter"

    // 3. ランダムな矩形ブロックの微光パネル＆高密度マイクロドット・マトリクス（参考画像の細かな点描感）
    for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
            if (!mask[gy]![gx]) continue
            const distRatio = Math.hypot(gx - mid, gy - mid) / baseR
            const x0 = gx * cell
            const y0 = gy * cell

            // わずかに光るデータブロック面（外周ほど密度高め）
            const blockChance = distRatio > 0.62 ? 0.34 : distRatio > 0.42 ? 0.14 : 0.2
            if (rng() < blockChance) {
                ctx.fillStyle = rng() < 0.25 ? theme.bright : theme.main
                ctx.globalAlpha = (layer === "outer" ? 0.08 : 0.05) + rng() * 0.14
                ctx.fillRect(x0 + 1, y0 + 1, cell - 2, cell - 2)
            }

            // マス内部の3×3 / 4×4マイクロドット点描
            const dotChance = layer === "outer" ? (distRatio > 0.55 ? 0.56 : 0.34) : 0.26
            if (rng() < dotChance) {
                const sub = rng() < 0.55 ? 4 : 3
                const step = cell / sub
                ctx.fillStyle = rng() < 0.22 ? theme.bright : theme.main
                ctx.globalAlpha = 0.18 + rng() * 0.36
                for (let sy = 0; sy < sub; sy++) {
                    for (let sx = 0; sx < sub; sx++) {
                        if (rng() < 0.72) {
                            ctx.fillRect(x0 + sx * step + 1.2, y0 + sy * step + 1.2, 1.35, 1.35)
                        }
                    }
                }
            }
        }
    }

    // 4. 規則的なコア格子線（中央～全体に走るメイン格子）
    for (let i = 1; i < gridN; i++) {
        const pos = i * cell
        const norm = Math.abs(i - mid) / baseR
        const isMajor = i % 2 === 0
        ctx.strokeStyle = isMajor ? theme.main : theme.bright
        ctx.lineWidth = isMajor ? 1.35 : 0.7
        ctx.globalAlpha = layer === "outer"
            ? (norm < 0.42 ? 0.58 : norm < 0.6 ? 0.3 : 0.46)
            : 0.28

        ctx.beginPath()
        ctx.moveTo(0, pos)
        ctx.lineTo(size, pos)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(pos, 0)
        ctx.lineTo(pos, size)
        ctx.stroke()
    }

    // 5. 不規則な多層直交ライン（密集した配線束・部分的な細線・強弱のついた水平/垂直コード）
    const lineCount = layer === "outer" ? 130 : 54
    for (let k = 0; k < lineCount; k++) {
        const horizontal = k % 2 === 0
        // 外周寄り・ランダム位置に配線を密集させる
        const t = rng()
        const pos = t * size
        const spanStart = rng() < 0.45 ? 0 : rng() * size * 0.45
        const spanEnd = rng() < 0.45 ? size : size - rng() * size * 0.45
        if (spanEnd - spanStart < size * 0.18) continue

        const isHot = rng() < 0.18
        ctx.strokeStyle = isHot ? theme.bright : theme.main
        ctx.lineWidth = isHot ? 1.6 : 0.65 + rng() * 0.95
        ctx.globalAlpha = (isHot ? 0.48 : 0.16) + rng() * 0.34

        ctx.beginPath()
        if (horizontal) {
            ctx.moveTo(spanStart, pos)
            ctx.lineTo(spanEnd, pos)
        } else {
            ctx.moveTo(pos, spanStart)
            ctx.lineTo(pos, spanEnd)
        }
        ctx.stroke()

        // 25%の確率で数px隣に細い平行ラインを重ねて回路バス感を出す
        if (rng() < 0.28) {
            const offset = (rng() < 0.5 ? 2.5 : 4.2) * (rng() < 0.5 ? 1 : -1)
            ctx.lineWidth = 0.65
            ctx.globalAlpha *= 0.65
            ctx.beginPath()
            if (horizontal) {
                ctx.moveTo(spanStart, pos + offset)
                ctx.lineTo(spanEnd, pos + offset)
            } else {
                ctx.moveTo(pos + offset, spanStart)
                ctx.lineTo(pos + offset, spanEnd)
            }
            ctx.stroke()
        }
    }

    // 6. 中央～外周の明るい格子交点スパーク（白熱した交差ハイライト）
    const sparkCount = layer === "outer" ? 110 : 36
    for (let s = 0; s < sparkCount; s++) {
        const gx = Math.floor(rng() * (gridN - 2)) + 1
        const gy = Math.floor(rng() * (gridN - 2)) + 1
        if (!mask[gy]![gx]) continue
        const px = gx * cell
        const py = gy * cell
        const arm = 3 + rng() * 6
        ctx.strokeStyle = rng() < 0.35 ? "#FFFFFF" : theme.bright
        ctx.lineWidth = 1.1
        ctx.globalAlpha = 0.32 + rng() * 0.42
        ctx.beginPath()
        ctx.moveTo(px - arm, py)
        ctx.lineTo(px + arm, py)
        ctx.moveTo(px, py - arm)
        ctx.lineTo(px, py + arm)
        ctx.stroke()
    }

    // 7. 中央の暗い八角リング調の奥行きコントラスト（参考画像の中心周囲のリング構造）
    if (layer === "outer") {
        ctx.globalCompositeOperation = "source-over"
        const ringGrad = ctx.createRadialGradient(size / 2, size / 2, size * 0.16, size / 2, size / 2, size * 0.34)
        ringGrad.addColorStop(0, "rgba(0,0,0,0)")
        ringGrad.addColorStop(0.55, "rgba(0,0,0,0.34)")
        ringGrad.addColorStop(1, "rgba(0,0,0,0)")
        ctx.fillStyle = ringGrad
        ctx.fillRect(0, 0, size, size)
    }

    ctx.restore()

    // 8. 階段状シルエットの露出外縁を鮮やかに縁取り発光させる
    if (layer === "outer") {
        ctx.save()
        ctx.globalCompositeOperation = "lighter"
        ctx.strokeStyle = theme.bright
        ctx.lineWidth = 1.8
        ctx.shadowColor = theme.main
        ctx.shadowBlur = 10
        ctx.globalAlpha = 0.92
        ctx.beginPath()
        for (let gy = 0; gy < gridN; gy++) {
            for (let gx = 0; gx < gridN; gx++) {
                if (!mask[gy]![gx]) continue
                const x0 = gx * cell
                const y0 = gy * cell
                const x1 = x0 + cell
                const y1 = y0 + cell
                if (gy === 0 || !mask[gy - 1]![gx]) {
                    ctx.moveTo(x0, y0)
                    ctx.lineTo(x1, y0)
                }
                if (gy === gridN - 1 || !mask[gy + 1]![gx]) {
                    ctx.moveTo(x0, y1)
                    ctx.lineTo(x1, y1)
                }
                if (gx === 0 || !mask[gy]![gx - 1]) {
                    ctx.moveTo(x0, y0)
                    ctx.lineTo(x0, y1)
                }
                if (gx === gridN - 1 || !mask[gy]![gx + 1]) {
                    ctx.moveTo(x1, y0)
                    ctx.lineTo(x1, y1)
                }
            }
        }
        ctx.stroke()
        ctx.restore()
    }

    const url = canvas.toDataURL("image/png")
    burstGridTextureCache.set(key, url)
    return url
}

// 裏面（/imgs/card-back.jpg）から表面（カード画像 or 属性クレスト面）へ高速3D回転して開くカード要素
export function buildBurstFlipCard(card: CardData | null, cardName: string, color: Color): HTMLElement {
    const scene = document.createElement("div")
    scene.className = "pc-vfx-burst-flip-scene"

    const inner = document.createElement("div")
    inner.className = "pc-vfx-burst-flip-card"

    // 裏面（セット状態のバトスピカード裏）
    const back = document.createElement("div")
    back.className = "pc-vfx-burst-face back"
    const backImg = document.createElement("img")
    backImg.src = "/imgs/card-back.jpg"
    backImg.alt = ""
    back.appendChild(backImg)

    // 表面（アート解放時は実カード絵、未解放時は属性シンボル紋章カード）
    const front = document.createElement("div")
    front.className = "pc-vfx-burst-face front"
    const artUrl = card ? cardImageUrl(card.cardId, "lg") : null
    if (artUrl) {
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => {
            img.remove()
            front.appendChild(buildBurstCrestFace(color, cardName))
        }
        front.appendChild(img)
    } else {
        front.appendChild(buildBurstCrestFace(color, cardName))
    }

    inner.append(back, front)
    scene.appendChild(inner)
    return scene
}

export function buildBurstCrestFace(color: Color, cardName: string): HTMLElement {
    const crest = document.createElement("div")
    crest.className = "pc-vfx-burst-crest"
    const topTag = document.createElement("span")
    topTag.className = "pc-vfx-burst-crest-tag"
    topTag.textContent = "BURST"
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"
    const label = document.createElement("span")
    label.className = "pc-vfx-burst-crest-name"
    label.textContent = cardName
    crest.append(topTag, sym, label)
    return crest
}


// バーストをセットしたときの短い演出（裏向きカードがバースト枠へ収まる。自分・相手とも）
export function playBurstSetVfx(isMine: boolean): void {
    const layers = ensureLayers()
    if (!layers) return

    const burstZone = document.getElementById(isMine ? "my-burst" : "opp-burst")
    if (!burstZone) return
    // スロット実寸に合わせて演出カードの位置・大きさを揃える（PC・スマホとも着地後のカードと一致させる）
    const slot = burstZone.querySelector<HTMLElement>(".burst-slot")
    const origin = centerInBoard(slot ?? burstZone)
    if (!origin) return

    burstZone.classList.remove("vfx-burst-set")
    void burstZone.offsetWidth
    burstZone.classList.add("vfx-burst-set")
    window.setTimeout(() => burstZone.classList.remove("vfx-burst-set"), 780)

    const wrap = document.createElement("div")
    wrap.className = `pc-vfx-burst-set ${isMine ? "mine" : "opp"}`
    wrap.style.left = `${origin.x}px`
    wrap.style.top = `${origin.y}px`

    const card = document.createElement("div")
    card.className = "pc-vfx-burst-set-card"
    if (slot) {
        const rect = slot.getBoundingClientRect()
        if (rect.width > 0) {
            card.style.width = `${rect.width}px`
            if (!slot.classList.contains("burst-empty") && rect.height > 0) {
                card.style.height = `${rect.height}px`
            }
        }
    }
    const img = document.createElement("img")
    img.src = "/imgs/card-back.jpg"
    img.alt = ""
    card.appendChild(img)

    const ring = document.createElement("div")
    ring.className = "pc-vfx-burst-set-ring"

    wrap.append(ring, card)
    layers.overlay.appendChild(wrap)
    window.setTimeout(() => wrap.remove(), 820)
}

// セット中のバーストが効果や上書きで破棄されたときの短い演出（裏向き→表向きで正体を見せてトラッシュへ消える）
export function playBurstDiscardVfx(
    card: CardData | null,
    cardName: string,
    isMine: boolean,
): void {
    const layers = ensureLayers()
    if (!layers) return

    const burstZone = document.getElementById(isMine ? "my-burst" : "opp-burst")
    if (!burstZone) return
    const origin = centerInBoard(burstZone)
    if (!origin) return

    const color: Color = card?.colors[0] ?? "red"
    const theme = BURST_COLOR_THEME[color]

    burstZone.style.setProperty("--vfx-b-main", theme.main)
    burstZone.style.setProperty("--vfx-b-bright", theme.bright)
    burstZone.classList.remove("vfx-burst-discard")
    void burstZone.offsetWidth
    burstZone.classList.add("vfx-burst-discard")
    window.setTimeout(() => burstZone.classList.remove("vfx-burst-discard"), 820)

    const trashEl = document.getElementById(isMine ? "mat-trash-self" : "mat-trash-opp")
    const dest = trashEl ? centerInBoard(trashEl) : null
    // トラッシュへの移動量（画面端からはみ出さない程度に収める）
    const rawDx = dest ? dest.x - origin.x : (isMine ? 60 : -60)
    const rawDy = dest ? dest.y - origin.y : (isMine ? 24 : -24)
    const dx = Math.max(-180, Math.min(180, rawDx))
    const dy = Math.max(-140, Math.min(140, rawDy))

    const wrap = document.createElement("div")
    wrap.className = `pc-vfx-burst-discard ${isMine ? "mine" : "opp"}`
    wrap.style.left = `${origin.x}px`
    wrap.style.top = `${origin.y}px`
    wrap.style.setProperty("--vfx-b-main", theme.main)
    wrap.style.setProperty("--vfx-b-bright", theme.bright)
    wrap.style.setProperty("--vfx-b-deep", theme.deep)
    wrap.style.setProperty("--vfx-b-mid", theme.mid)
    wrap.style.setProperty("--vfx-dx", `${dx}px`)
    wrap.style.setProperty("--vfx-dy", `${dy}px`)

    const scene = document.createElement("div")
    scene.className = "pc-vfx-burst-discard-scene"

    const flip = document.createElement("div")
    flip.className = "pc-vfx-burst-discard-card"

    const back = document.createElement("div")
    back.className = "pc-vfx-burst-face back"
    const backImg = document.createElement("img")
    backImg.src = "/imgs/card-back.jpg"
    backImg.alt = ""
    back.appendChild(backImg)

    const front = document.createElement("div")
    front.className = "pc-vfx-burst-face front"
    const artUrl = card ? cardImageUrl(card.cardId, "md") : null
    if (artUrl) {
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => {
            img.remove()
            front.appendChild(buildBurstCrestFace(color, cardName))
        }
        front.appendChild(img)
    } else {
        front.appendChild(buildBurstCrestFace(color, cardName))
    }

    flip.append(back, front)
    scene.appendChild(flip)

    const tag = document.createElement("div")
    tag.className = "pc-vfx-burst-discard-tag"
    const verb = document.createElement("span")
    verb.className = "pc-vfx-burst-discard-verb"
    verb.textContent = tr`バースト破棄`
    tag.appendChild(verb)
    if (cardName) {
        const nameEl = document.createElement("span")
        nameEl.className = "pc-vfx-burst-discard-name"
        nameEl.textContent = cardName
        tag.appendChild(nameEl)
    }

    wrap.append(scene, tag)
    layers.overlay.appendChild(wrap)

    // 画面端のバースト枠でもカード・札が切れないよう横位置をオーバーレイ内に収める
    const width = layers.overlay.clientWidth
    const half = Math.max(wrap.offsetWidth, tag.offsetWidth) / 2
    if (width > 0 && half > 0) {
        wrap.style.left = `${Math.min(Math.max(origin.x, half + 6), width - half - 6)}px`
    }

    window.setTimeout(() => wrap.remove(), 1220)
}

// ---------------------------------------------------------------------------
