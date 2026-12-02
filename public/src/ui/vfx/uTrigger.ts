// アルティメットトリガー（Uトリガー）専用演出（ロックオン → デッキトップ3D反転＆コスト比較 → ヒット／ガード判定）
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { COLOR_HEX, VfxMode, activeCutinTimer } from "./common"
import { centerInBoard, clearActiveCenterCutin, ensureLayers } from "./queue"
import { findSampleCard } from "./sync"

// 3.5 アルティメットトリガー（Uトリガー）専用演出（ロックオン → デッキトップ3D反転＆コスト比較 → ヒット／ガード判定）
// ---------------------------------------------------------------------------
export interface UTriggerPlacedItem {
    cardId: string
    cost: number
    hit: "hit" | "miss" | "guard"
}

export function playUltimateTriggerVfx(
    ultimateName: string,
    ultimateCost: number,
    placed: readonly UTriggerPlacedItem[],
    actorIsMine: boolean,
    mode: VfxMode,
    guarded = false,
): void {
    const layers = ensureLayers()
    if (!layers) return

    // 1. 相手デッキ枠へロックオン衝撃リング（防御側デッキからめくる表現）
    const defDeck = document.getElementById(actorIsMine ? "mat-deck-opp" : "mat-deck-self")
    if (defDeck) {
        defDeck.classList.remove("vfx-deck-mill")
        void defDeck.offsetWidth
        defDeck.classList.add("vfx-deck-mill")
        window.setTimeout(() => defDeck.classList.remove("vfx-deck-mill"), 640)
        const dPos = centerInBoard(defDeck)
        if (dPos) {
            const ring = document.createElement("div")
            ring.className = "pc-vfx-ring ut-lock"
            ring.style.left = `${dPos.x}px`
            ring.style.top = `${dPos.y}px`
            layers.overlay.appendChild(ring)
            window.setTimeout(() => ring.remove(), 820)
        }
    }

    if (mode === "minimal") return

    clearActiveCenterCutin(layers.overlay)

    const hitCount = placed.filter((p) => p.hit === "hit").length
    const hasGuard = guarded || placed.some((p) => p.hit === "guard")
    const overall: "hit" | "guard" | "miss" = hasGuard ? "guard" : hitCount > 0 ? "hit" : "miss"

    const stage = document.createElement("div")
    stage.className = `pc-vfx-ut-stage outcome-${overall}${placed.length >= 2 ? " multi" : ""}`

    // 上部ヘッダー（アルティメット名＋判定コスト）
    const head = document.createElement("div")
    head.className = "pc-vfx-ut-head"

    const badge = document.createElement("span")
    badge.className = "pc-vfx-ut-badge"
    badge.textContent = "アルティメットトリガー"

    const uName = document.createElement("span")
    uName.className = "pc-vfx-ut-uname"
    uName.textContent = ultimateName

    const uCost = document.createElement("span")
    uCost.className = "pc-vfx-ut-ucost"
    uCost.textContent = `判定コスト ${ultimateCost}`

    head.append(badge, uName, uCost)

    // 中央：めくられるデッキトップカード群（裏→表 3D反転＋ロックオン照準＋コスト比較）
    const cardsRow = document.createElement("div")
    cardsRow.className = "pc-vfx-ut-cards"

    placed.forEach((item, idx) => {
        const card = findSampleCard([item.cardId])
        const color: Color = card?.colors[0] ?? "red"
        const itemOutcome: "hit" | "guard" | "miss" = guarded ? "guard" : item.hit

        const slot = document.createElement("div")
        slot.className = `pc-vfx-ut-slot slot-${itemOutcome}`
        slot.style.setProperty("--ut-delay", `${idx * 120}ms`)

        // ロックオン照準枠（反転直前に締まる）
        const reticle = document.createElement("div")
        reticle.className = "pc-vfx-ut-reticle"

        // 裏→表3D反転カード
        const flipWrap = document.createElement("div")
        flipWrap.className = "pc-vfx-ut-card-wrap"

        const back = document.createElement("div")
        back.className = "pc-vfx-ut-face back"
        const backImg = document.createElement("img")
        backImg.src = "/imgs/card-back.jpg"
        backImg.alt = ""
        back.appendChild(backImg)

        const front = document.createElement("div")
        front.className = "pc-vfx-ut-face front"
        const artUrl = card ? cardImageUrl(card.cardId, "lg") : null
        if (artUrl) {
            const img = document.createElement("img")
            img.src = artUrl
            img.alt = ""
            img.onerror = () => {
                img.remove()
                front.appendChild(buildUtFallbackFace(color, card?.name ?? item.cardId, item.cost))
            }
            front.appendChild(img)
        } else {
            front.appendChild(buildUtFallbackFace(color, card?.name ?? item.cardId, item.cost))
        }

        flipWrap.append(back, front)

        // コスト比較バー
        const compare = document.createElement("div")
        compare.className = `pc-vfx-ut-compare outcome-${itemOutcome}`
        compare.textContent =
            itemOutcome === "hit"
                ? `コスト ${item.cost} ＜ ${ultimateCost}`
                : itemOutcome === "guard"
                    ? `コスト ${item.cost} ガード`
                    : `コスト ${item.cost} ≧ ${ultimateCost}`

        slot.append(reticle, flipWrap, compare)
        cardsRow.appendChild(slot)
    })

    // 下部：最終判定スタンプ（ヒット！ / ガード！）＋衝撃閃光。コストが低くなく当たらなかったときも「ガード」と出す（2026-12-03 ユーザー指示）
    const verdict = document.createElement("div")
    verdict.className = `pc-vfx-ut-verdict outcome-${overall}`

    const verdictFlash = document.createElement("div")
    verdictFlash.className = "pc-vfx-ut-verdict-flash"

    const verdictMain = document.createElement("div")
    verdictMain.className = "pc-vfx-ut-verdict-main"
    verdictMain.textContent =
        overall === "hit"
            ? (hitCount >= 2 ? `ヒット！ ×${hitCount}` : "ヒット！")
            : overall === "guard"
                ? "ガード！"
                : "ガード！"

    const verdictSub = document.createElement("div")
    verdictSub.className = "pc-vfx-ut-verdict-sub"
    verdictSub.textContent =
        overall === "hit"
            ? "コストが低いのでヒット"
            : guarded
                ? "トリガーカウンターによりガード"
                : overall === "guard"
                    ? "アルティメットトリガーをガード"
                    : "コストが低くないのでガード"

    verdict.append(verdictFlash, verdictMain, verdictSub)

    stage.append(head, cardsRow, verdict)
    layers.overlay.appendChild(stage)

    activeCutinTimer.current = window.setTimeout(() => {
        stage.remove()
        activeCutinTimer.current = null
    }, 2480)
}

export function buildUtFallbackFace(color: Color, cardName: string, cost: number): HTMLElement {
    const box = document.createElement("div")
    box.className = "pc-vfx-ut-fallback"
    box.style.setProperty("--vfx-color", COLOR_HEX[color])

    const costChip = document.createElement("span")
    costChip.className = "pc-vfx-ut-fallback-cost"
    costChip.textContent = `コスト ${cost}`

    const sym = document.createElement("img")
    sym.src = SYMBOL_IMG[color]
    sym.alt = ""
    sym.className = "pc-vfx-crest-sym"

    const name = document.createElement("span")
    name.className = "pc-vfx-ut-fallback-name"
    name.textContent = cardName

    box.append(costChip, sym, name)
    return box
}

// ---------------------------------------------------------------------------
