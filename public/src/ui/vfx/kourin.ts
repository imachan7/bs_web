// 《煌臨》の演出（①手札側から滑り込み 0.6s → ②縁から光が広がる 0.5s → ③「《煌臨》カード名」の札 0.7s）
// docs/design/VFX_GRANDWALKER_KOURIN.md
import type { CardData, GameEvent, GameView } from "../../../../server/src/type"
import { cardName as displayCardName, trMessage } from "../../../../shared/i18n"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { COLOR_HEX, type VfxMode } from "./common"
import { cardElementById, centerInBoard, ensureLayers } from "./queue"

const SLIDE_MS = 600
const BURST_MS = 500
const PLATE_MS = 700
export const KOURIN_TOTAL_MS = SLIDE_MS + BURST_MS + PLATE_MS

export interface KourinVfxParams {
    card: CardData | null
    cardName: string
    ontoCardId?: string | undefined
    instanceId: string
    from: "hand" | "tegamoto" | "trash" | "other"
    isMine: boolean
    mode: VfxMode
}

function currentFreezeMs(): number | null {
    const raw = document.documentElement.dataset.vfxFreezeMs
    if (raw === undefined || raw === "") return null
    const n = Number(raw)
    return Number.isFinite(n) && n >= 0 ? n : null
}

function applyFreezeOrRemove(el: HTMLElement, delayMs: number, durationMs: number, freezeMs: number | null): void {
    if (freezeMs !== null) {
        el.style.animationPlayState = "paused"
        el.style.animationDelay = `${delayMs - freezeMs}ms`
        return
    }
    if (delayMs > 0) el.style.animationDelay = `${delayMs}ms`
    window.setTimeout(() => el.remove(), delayMs + durationMs)
}

function kourinColorHex(card: CardData | null): string {
    const c = card?.colors[0]
    return c ? (COLOR_HEX[c] ?? "#E8C252") : "#E8C252"
}

function resolveOriginPos(
    from: "hand" | "tegamoto" | "trash" | "other",
    isMine: boolean,
    dest: { x: number; y: number },
): { x: number; y: number } {
    if (from === "trash") {
        const el = document.getElementById(isMine ? "mat-trash-self" : "mat-trash-opp")
        const pos = el ? centerInBoard(el) : null
        if (pos) return { x: pos.x, y: pos.y }
    }
    if (from === "tegamoto") {
        const el = document.getElementById(isMine ? "my-tegamoto" : "opp-tegamoto")
        const pos = el ? centerInBoard(el) : null
        if (pos) return { x: pos.x, y: pos.y }
    }
    if (isMine) {
        const hand = document.getElementById("hand")
        const pos = hand ? centerInBoard(hand) : null
        if (pos) return { x: pos.x, y: pos.y }
        return { x: dest.x, y: Math.min(window.innerHeight - 40, dest.y + 180) }
    }
    const oppSpirits = document.getElementById("opp-spirits")
    const oppPos = oppSpirits ? centerInBoard(oppSpirits) : null
    return {
        x: oppPos ? oppPos.x : dest.x,
        y: Math.max(24, (oppPos ? oppPos.y - oppPos.rect.height / 2 : dest.y) - 64),
    }
}

// 場のカードが、動き（着地・回転）を終えたときの位置と向き。動いている途中で測ると、かぶせる絵がずれて傾く
function restingPose(el: HTMLElement): { center: ReturnType<typeof centerInBoard>; transform: string } {
    const { animation, transition } = el.style
    el.style.animation = "none"
    el.style.transition = "none"
    const center = centerInBoard(el)
    const raw = window.getComputedStyle(el).transform
    el.style.animation = animation
    el.style.transition = transition
    if (raw === "none" || raw === "") return { center, transform: "" }
    // 位置は center に入っているので、向きだけ残す
    const m = new DOMMatrix(raw)
    return { center, transform: `matrix(${m.a}, ${m.b}, ${m.c}, ${m.d}, 0, 0)` }
}

// 実戦と演出テストパネルの共通本体
export function playKourin(params: KourinVfxParams): void {
    if (params.mode === "off") return
    const layers = ensureLayers()
    if (!layers) return

    const freezeMs = currentFreezeMs()
    const colorHex = kourinColorHex(params.card)
    const targetEl = cardElementById(params.instanceId)
    const pose = targetEl ? restingPose(targetEl) : null
    const dest = pose?.center ?? null

    // 「控えめ」設定では札だけ出す（§3）
    if (params.mode === "on" && dest && targetEl) {
        const cardW = targetEl.offsetWidth || dest.rect.width
        const cardH = targetEl.offsetHeight || dest.rect.height
        const cardTf = pose?.transform ?? ""

        // ① 煌臨するカードの絵が手札側から対象の上へ滑り込む（0.6秒）。
        //    滑り込み中は対象の位置に「重ねられる前のカード」の絵をかぶせ、重なった瞬間（0.6秒）に両方外す（§4）
        if (freezeMs === null || freezeMs < SLIDE_MS) {
            if (params.ontoCardId) {
                const onto = document.createElement("div")
                onto.className = "pc-vfx-kourin-onto"
                onto.dataset.ontoCardId = params.ontoCardId
                onto.style.left = `${dest.x}px`
                onto.style.top = `${dest.y}px`
                onto.style.width = `${cardW}px`
                onto.style.height = `${cardH}px`
                onto.style.transform = cardTf ? `translate3d(-50%, -50%, 0) ${cardTf}` : "translate3d(-50%, -50%, 0)"

                const ontoUrl = cardImageUrl(params.ontoCardId, "md")
                if (ontoUrl) {
                    const ontoImg = document.createElement("img")
                    ontoImg.src = ontoUrl
                    ontoImg.alt = ""
                    ontoImg.className = "pc-vfx-kourin-slide-img"
                    onto.appendChild(ontoImg)
                }
                layers.overlay.appendChild(onto)
                if (freezeMs === null) {
                    window.setTimeout(() => onto.remove(), SLIDE_MS)
                }
            }

            const origin = resolveOriginPos(params.from, params.isMine, dest)
            const slide = document.createElement("div")
            slide.className = "pc-vfx-kourin-slide"
            slide.style.left = `${dest.x}px`
            slide.style.top = `${dest.y}px`
            slide.style.width = `${cardW}px`
            slide.style.height = `${cardH}px`
            slide.style.setProperty("--sx-rel", `${(origin.x - dest.x).toFixed(1)}px`)
            slide.style.setProperty("--sy-rel", `${(origin.y - dest.y).toFixed(1)}px`)
            slide.style.setProperty("--kourin-end-tf", cardTf || "rotate(0deg)")
            slide.style.setProperty("--vfx-kourin-color", colorHex)

            const artUrl = params.card ? cardImageUrl(params.card.cardId, "md") : null
            if (artUrl) {
                const img = document.createElement("img")
                img.src = artUrl
                img.alt = ""
                img.className = "pc-vfx-kourin-slide-img"
                slide.appendChild(img)
            }
            layers.overlay.appendChild(slide)
            applyFreezeOrRemove(slide, 0, SLIDE_MS, freezeMs)
        }

        // ② 重なった瞬間に縁から光が外へ広がる（0.5秒：600ms〜1100ms）
        if (freezeMs === null || (freezeMs >= SLIDE_MS && freezeMs < SLIDE_MS + BURST_MS)) {
            const burst = document.createElement("div")
            burst.className = "pc-vfx-kourin-burst"
            burst.style.left = `${dest.x}px`
            burst.style.top = `${dest.y}px`
            burst.style.width = `${dest.rect.width}px`
            burst.style.height = `${dest.rect.height}px`
            burst.style.setProperty("--vfx-kourin-color", colorHex)
            layers.overlay.appendChild(burst)
            applyFreezeOrRemove(burst, SLIDE_MS, BURST_MS, freezeMs)
        }
    }

    // ③ 「《煌臨》カード名」の札（0.7秒）。選ぶ欄・操作ボタンと重ならない上部中央に出す（§4）
    const plateDelay = params.mode === "minimal" ? 0 : SLIDE_MS + BURST_MS
    if (freezeMs === null || (freezeMs >= plateDelay && freezeMs < plateDelay + PLATE_MS)) {
        const plate = document.createElement("div")
        plate.className = "pc-vfx-kourin-plate"
        plate.style.setProperty("--vfx-kourin-color", colorHex)

        const badge = document.createElement("span")
        badge.className = "pc-vfx-kourin-badge"
        badge.textContent = "《煌臨》"

        const title = document.createElement("span")
        title.className = "pc-vfx-kourin-name"
        title.textContent = params.card ? displayCardName(params.card) : trMessage(params.cardName)

        plate.append(badge, title)
        layers.overlay.appendChild(plate)
        applyFreezeOrRemove(plate, plateDelay, PLATE_MS, freezeMs)
    }
}

export function playKourinVfx(view: GameView, ev: Extract<GameEvent, { type: "kourin" }>, mode: VfxMode): void {
    const card = master(ev.cardId)
    playKourin({
        card,
        cardName: ev.cardName,
        ontoCardId: ev.ontoCardId,
        instanceId: ev.instanceId,
        from: ev.from,
        isMine: ev.pid === view.you,
        mode,
    })
}
