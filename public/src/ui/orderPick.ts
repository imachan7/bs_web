// オープンしたカードの戻し順選択。押すたびにサーバーへ送らず、順番を振って「決定」でまとめて送る
import type { CardData } from "../../../server/src/type"
import { cardImageUrl } from "../cardArt"

let orderPickKey = ""
let orderPicks: number[] = []

export function toggleOrderPick(idx: number): void {
    const at = orderPicks.indexOf(idx)
    if (at >= 0) orderPicks.splice(at, 1)
    else orderPicks.push(idx)
}

export function takeOrderPicks(): number[] {
    const picks = [...orderPicks]
    orderPicks = []
    orderPickKey = ""
    return picks
}

export function renderOrderPick(
    container: HTMLElement,
    prompt: string,
    cardIndices: number[],
    cardIdAt: (pos: number, idx: number) => string | undefined,
    master: (cardId: string) => CardData,
): void {
    const key = `${prompt}:${cardIndices.join(",")}`
    if (key !== orderPickKey) { orderPickKey = key; orderPicks = orderPicks.filter((i) => cardIndices.includes(i)) }
    const note = document.createElement("div")
    note.className = "order-pick-note"
    note.textContent = "戻す順にカードを押してください（もう一度押すと外れます）"
    container.appendChild(note)
    const grid = document.createElement("div")
    grid.className = "order-pick-grid"
    for (const [pos, idx] of cardIndices.entries()) {
        const cardId = cardIdAt(pos, idx)
        if (cardId === undefined) continue
        const card = master(cardId)
        const b = document.createElement("button")
        b.dataset.orderIndex = String(idx)
        b.className = "order-pick-card tip-card"
        b.dataset.cardId = cardId
        const order = orderPicks.indexOf(idx)
        if (order >= 0) b.classList.add("order-picked")
        const img = document.createElement("img")
        img.src = cardImageUrl(cardId, "md")
        img.alt = card.name
        img.onerror = () => img.remove()
        const name = document.createElement("span")
        name.className = "order-pick-name"
        name.textContent = card.name
        b.append(img, name)
        if (order >= 0) {
            const badge = document.createElement("span")
            badge.className = "order-pick-badge"
            badge.textContent = String(order + 1)
            b.appendChild(badge)
        }
        grid.appendChild(b)
    }
    container.appendChild(grid)
    const total = cardIndices.length
    const confirm = document.createElement("button")
    confirm.dataset.orderConfirm = "1"
    confirm.dataset.btnRole = "primary"
    confirm.className = "order-pick-confirm"
    confirm.disabled = orderPicks.length !== total
    confirm.textContent = orderPicks.length === total ? "決定（この順番で戻す）" : `決定（あと${total - orderPicks.length}枚）`
    container.appendChild(confirm)
}
