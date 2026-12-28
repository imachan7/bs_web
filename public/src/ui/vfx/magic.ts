// マジック使用演出（メイン / フラッシュ別の幾何学魔法陣＆カード詠唱）
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { tr } from "../../../../shared/i18n"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { displayEffectSection } from "../../effectText"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { COLOR_HEX, VfxMode, activeCutinTimer } from "./common"
import { clearActiveCenterCutin, ensureLayers } from "./queue"
import { sideWord } from "../spectate"

// 2. マジック使用演出（メイン / フラッシュ別の幾何学魔法陣＆カード詠唱）
// ---------------------------------------------------------------------------
export function playMagicCastVfx(
    card: CardData | null,
    cardName: string,
    timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter" | undefined,
    isMine: boolean,
    mode: VfxMode,
    fromBurst = false,
): void {
    const layers = ensureLayers()
    if (!layers) return

    const color: Color = card?.colors[0] ?? "red"
    const c2: Color = card?.colors[1] ?? color
    const hex = COLOR_HEX[color]
    const isFlash = timing === "flash" || timing === "triggerCounter" || timing === "zeroCounter" || timing === "paidZeroCounter"
    const isTriggerCounter = timing === "triggerCounter"
    const isZeroCounter = timing === "zeroCounter" || timing === "paidZeroCounter"

    // 幾何学魔法陣リング（minimalでも中央に一瞬展開して視認性を確保）
    const seal = document.createElement("div")
    seal.className = `pc-vfx-magic-seal ${isFlash ? "flash" : "main"}`
    seal.style.setProperty("--vfx-c1", hex)
    layers.overlay.appendChild(seal)
    window.setTimeout(() => seal.remove(), 900)

    if (mode === "minimal") return

    clearActiveCenterCutin(layers.overlay)

    const stage = document.createElement("div")
    stage.className = `pc-vfx-magic-stage ${isFlash ? "timing-flash" : "timing-main"} ${isMine ? "mine" : "opp"}`
    stage.style.setProperty("--vfx-c1", hex)
    stage.style.setProperty("--vfx-c2", COLOR_HEX[c2])

    // フラッシュ使用時は横に走る鋭い閃光スリットを追加
    if (isFlash) {
        const flashLine = document.createElement("div")
        flashLine.className = "pc-vfx-flash-beam"
        stage.appendChild(flashLine)
    }

    const plate = document.createElement("div")
    plate.className = "pc-vfx-magic-plate"

    const artUrl = card ? cardImageUrl(card.cardId, "lg") : null
    const visual = document.createElement("div")
    visual.className = "pc-vfx-magic-visual"
    if (artUrl) {
        const frame = document.createElement("div")
        frame.className = "pc-vfx-magic-art-frame"
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => {
            frame.remove()
            visual.appendChild(buildMagicSealCrest(color, isFlash))
        }
        frame.appendChild(img)
        visual.appendChild(frame)
    } else {
        visual.appendChild(buildMagicSealCrest(color, isFlash))
    }

    const copy = document.createElement("div")
    copy.className = "pc-vfx-magic-copy"

    const head = document.createElement("div")
    head.className = "pc-vfx-magic-meta"

    const timingImg = document.createElement("img")
    timingImg.className = "pc-vfx-timing-img"
    timingImg.src = isFlash ? "/imgs/timing/flash.png" : "/imgs/timing/main.png"
    timingImg.alt = isFlash ? tr`フラッシュ` : tr`メイン`

    const sideBadge = document.createElement("span")
    sideBadge.className = "pc-vfx-side-badge"
    sideBadge.textContent = tr`${sideWord(isMine, tr`あなた`)}のマジック`

    const kindBadge = document.createElement("span")
    kindBadge.className = "pc-vfx-magic-kind"
    kindBadge.textContent = isZeroCounter
        ? tr`ゼロカウンター発動`
        : isTriggerCounter
            ? tr`トリガーカウンター発動`
        : fromBurst
            ? (isFlash ? tr`バースト後・フラッシュ発揮` : tr`バースト後・メイン発揮`)
            : (isFlash ? tr`フラッシュ発動` : tr`メインマジック発動`)

    head.append(timingImg, sideBadge, kindBadge)

    const title = document.createElement("div")
    title.className = "pc-vfx-magic-name"
    title.textContent = cardName

    const sub = document.createElement("div")
    sub.className = "pc-vfx-magic-sub"
    const summary = extractMagicSummary(card, isTriggerCounter ? "flash" : timing)
    sub.textContent = card
        ? (summary ? tr`コスト ${card.cost}  /  ${summary}` : tr`コスト ${card.cost}`)
        : summary

    copy.append(head, title, sub)
    plate.append(visual, copy)
    stage.appendChild(plate)
    layers.overlay.appendChild(stage)

    activeCutinTimer.current = window.setTimeout(() => {
        stage.remove()
        activeCutinTimer.current = null
    }, 1350)
}

export function buildMagicSealCrest(color: Color, isFlash: boolean): HTMLElement {
    const box = document.createElement("div")
    box.className = `pc-vfx-magic-crest ${isFlash ? "flash" : "main"}`
    const outer = document.createElement("div")
    outer.className = "pc-vfx-magic-crest-diamond"
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"
    box.append(outer, sym)
    return box
}

export function extractMagicSummary(card: CardData | null, timing: "main" | "flash" | "zeroCounter" | "paidZeroCounter" | undefined): string {
    if (!card?.effect) return ""
    const raw = displayEffectSection(card, () => {
        const text = card.effect
        const marker = timing === "flash" ? "フラッシュ：" : timing === "main" ? "メイン：" : timing === "zeroCounter" || timing === "paidZeroCounter" ? "■" : ""
        const idx = marker ? text.indexOf(marker) : -1
        return idx >= 0 ? text.slice(idx + marker.length) : text
    })
    const body = raw.replace(/\s+/g, " ").trim()
    return body.length > 46 ? `${body.slice(0, 46)}…` : body
}

// ---------------------------------------------------------------------------
