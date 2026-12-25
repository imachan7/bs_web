// 召喚・着地演出
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { cardName, tr, trText } from "../../../../shared/i18n"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { COLOR_HEX, SignatureSpec, activeCutinTimer } from "./common"
import { cardElementById, centerInBoard, clearActiveCenterCutin, ensureLayers } from "./queue"

// 1. 召喚・着地演出
// ---------------------------------------------------------------------------
export function playLandingPulse(instanceId: string, color: Color, isAce: boolean): void {
    const layers = ensureLayers()
    const cardEl = cardElementById(instanceId)
    if (!layers || !cardEl) return

    cardEl.classList.remove("vfx-card-summon", "vfx-card-summon-ace")
    void cardEl.offsetWidth
    cardEl.classList.add(isAce ? "vfx-card-summon-ace" : "vfx-card-summon")
    window.setTimeout(() => cardEl.classList.remove("vfx-card-summon", "vfx-card-summon-ace"), isAce ? 900 : 450)

    const pos = centerInBoard(cardEl)
    if (!pos) return

    const ring = document.createElement("div")
    ring.className = isAce ? "pc-vfx-ring ace" : "pc-vfx-ring"
    ring.style.left = `${pos.x}px`
    ring.style.top = `${pos.y}px`
    ring.style.setProperty("--vfx-color", COLOR_HEX[color])
    layers.overlay.appendChild(ring)
    window.setTimeout(() => ring.remove(), isAce ? 950 : 520)
}

export function showAceSummonCutin(
    card: CardData,
    c1: Color,
    c2: Color,
    bp: number | null,
    spec: SignatureSpec,
    sideLabel: string,
    isMine: boolean,
): void {
    const layers = ensureLayers()
    if (!layers) return
    clearActiveCenterCutin(layers.overlay)

    const artUrl = cardImageUrl(card.cardId, "lg")
    const wrap = document.createElement("div")
    wrap.className = `pc-vfx-cutin ${isMine ? "mine" : "opp"}${spec.accent ? ` accent-${spec.accent}` : ""}`
    wrap.style.setProperty("--vfx-c1", COLOR_HEX[c1])
    wrap.style.setProperty("--vfx-c2", COLOR_HEX[c2])

    const band = document.createElement("div")
    band.className = "pc-vfx-cutin-band"

    const visual = document.createElement("div")
    visual.className = "pc-vfx-cutin-visual"
    if (spec.emblem) {
        const emblem = document.createElement("img")
        emblem.className = "pc-vfx-cutin-emblem"
        emblem.src = spec.emblem
        emblem.alt = ""
        emblem.onerror = () => emblem.remove()
        visual.appendChild(emblem)
    }
    if (artUrl) {
        const frame = document.createElement("div")
        frame.className = "pc-vfx-cutin-art-frame"
        const img = document.createElement("img")
        img.src = artUrl
        img.alt = ""
        img.onerror = () => {
            frame.remove()
            visual.appendChild(buildSymbolCrest(c1, card.rarity))
        }
        frame.appendChild(img)
        visual.appendChild(frame)
    } else {
        visual.appendChild(buildSymbolCrest(c1, card.rarity))
    }

    const copy = document.createElement("div")
    copy.className = "pc-vfx-cutin-copy"

    const meta = document.createElement("div")
    meta.className = "pc-vfx-cutin-meta"

    const sideBadge = document.createElement("span")
    sideBadge.className = "pc-vfx-side-badge"
    sideBadge.textContent = sideLabel

    const callsign = document.createElement("span")
    callsign.className = "pc-vfx-callsign"
    callsign.textContent = trText(spec.callSign)

    const rarityChip = document.createElement("span")
    rarityChip.className = "pc-vfx-rarity"
    rarityChip.textContent = card.rarity.toUpperCase()

    meta.append(sideBadge, callsign, rarityChip)

    const title = document.createElement("div")
    title.className = "pc-vfx-cutin-name"
    title.textContent = cardName(card)

    const specs = document.createElement("div")
    specs.className = "pc-vfx-cutin-specs"
    const specParts: string[] = [trText(CARD_TYPE_LABELS[card.type]), tr`コスト ${card.cost}`]
    if (bp !== null) specParts.push(`BP ${bp.toLocaleString()}`)
    if (card.family.length > 0) specParts.push(card.family.slice(0, 2).join("・"))
    specs.textContent = specParts.join("  /  ")

    copy.append(meta, title, specs)
    band.append(visual, copy)
    wrap.appendChild(band)
    layers.overlay.appendChild(wrap)

    activeCutinTimer.current = window.setTimeout(() => {
        wrap.remove()
        activeCutinTimer.current = null
    }, 1550)
}

export function buildSymbolCrest(color: Color, tagText: string): HTMLElement {
    const crest = document.createElement("div")
    crest.className = "pc-vfx-crest"
    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"
    const tag = document.createElement("span")
    tag.className = "pc-vfx-crest-tag"
    tag.textContent = tagText.toUpperCase()
    crest.append(sym, tag)
    return crest
}

// ---------------------------------------------------------------------------
