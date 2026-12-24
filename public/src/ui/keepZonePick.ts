// keepAndReturnRest（BS43-X04）：盤面の対象選択と並行して相手の手札（裏向き）・手元から残すカードを選ぶ欄
import type { CardData, GameView, PendingChoice } from "../../../server/src/type"
import { cardImageUrl } from "../cardArt"

export function renderKeepZonePick(
    container: HTMLElement,
    kz: NonNullable<PendingChoice["keepZonePick"]>,
    view: GameView,
    master: (cardId: string) => CardData | null,
): boolean {
    const oppTegamoto = view.players[kz.ownerPid]?.tegamoto ?? []
    if (kz.handIndices.length === 0 && kz.tegamotoIndices.length === 0) return false
    const note = document.createElement("div")
    note.className = "order-pick-note"
    note.textContent = "盤面のカード、または下の手札・手元から残すカードを選んでください"
    container.appendChild(note)
    const total = kz.handIndices.length + kz.tegamotoIndices.length
    const compact = typeof window !== "undefined" && window.innerWidth <= 768
    const cols = compact ? Math.min(Math.max(total, 1), 5) : 3
    const grid = document.createElement("div")
    grid.className = "order-pick-grid"
    grid.style.display = "grid"
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`
    grid.style.gridAutoRows = "1fr"
    grid.style.overflowX = "visible"
    if (compact) {
        grid.style.gap = "4px"
        grid.style.padding = "4px 2px"
    }
    for (const idx of kz.handIndices) {
        const picked = kz.selectedHandIndices.includes(idx)
        const b = document.createElement("button")
        b.className = "order-pick-card"
        if (compact) {
            b.style.width = "100%"
            b.style.boxSizing = "border-box"
            b.style.minWidth = "0"
            b.style.padding = "3px 2px"
        }
        if (picked) {
            b.classList.add("order-picked")
            b.disabled = true
        } else {
            b.dataset.option = `hand:${idx}`
        }
        const img = document.createElement("img")
        img.src = "/imgs/card-back.jpg"
        img.alt = `相手の手札 ${idx + 1}`
        if (compact) img.style.maxHeight = "54px"
        img.onerror = () => img.remove()
        const name = document.createElement("span")
        name.className = "order-pick-name"
        name.style.minHeight = "2.6em"
        name.style.lineHeight = "1.25"
        if (compact) name.style.fontSize = "10px"
        name.textContent = `相手の手札 ${idx + 1}`
        b.append(img, name)
        if (picked) {
            const badge = document.createElement("span")
            badge.className = "order-pick-badge"
            badge.textContent = "✓"
            b.appendChild(badge)
        }
        grid.appendChild(b)
    }
    for (const idx of kz.tegamotoIndices) {
        const cardId = oppTegamoto[idx]
        const picked = kz.selectedTegamotoIndices.includes(idx)
        const b = document.createElement("button")
        b.className = cardId ? "order-pick-card tip-card" : "order-pick-card"
        if (compact) {
            b.style.width = "100%"
            b.style.boxSizing = "border-box"
            b.style.minWidth = "0"
            b.style.padding = "3px 2px"
        }
        if (cardId) b.dataset.cardId = cardId
        if (picked) {
            b.classList.add("order-picked")
            b.disabled = true
        } else {
            b.dataset.option = `tegamoto:${idx}`
        }
        const card = cardId ? master(cardId) : null
        const img = document.createElement("img")
        img.src = cardId ? cardImageUrl(cardId, "md") : "/imgs/card-back.jpg"
        img.alt = card?.name ?? `相手の手元 ${idx + 1}`
        if (compact) img.style.maxHeight = "54px"
        img.onerror = () => img.remove()
        const name = document.createElement("span")
        name.className = "order-pick-name"
        name.style.minHeight = "2.6em"
        name.style.lineHeight = "1.25"
        if (compact) name.style.fontSize = "10px"
        name.textContent = card ? `手元：${card.name}` : `相手の手元 ${idx + 1}`
        b.append(img, name)
        if (picked) {
            const badge = document.createElement("span")
            badge.className = "order-pick-badge"
            badge.textContent = "✓"
            b.appendChild(badge)
        }
        grid.appendChild(b)
    }
    container.appendChild(grid)
    return true
}
