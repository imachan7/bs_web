// デッキへ戻す順番の選択（#1784）。場・手札・公開ゾーンのどれでも同じ欄を出し、
// 順番を振って「決定」で order として1回に全部送る（1枚ずつ送らない）
import type { CardData } from "../../../server/src/type"
import { cardImageUrl } from "../cardArt"

let orderPickKey = ""
let orderPicks: string[] = []

export function toggleOrderPick(key: string): void {
    const at = orderPicks.indexOf(key)
    if (at >= 0) orderPicks.splice(at, 1)
    else orderPicks.push(key)
}

export function takeOrderPicks(): string[] {
    const picks = [...orderPicks]
    orderPicks = []
    orderPickKey = ""
    return picks
}

export function renderOrderPick(
    container: HTMLElement,
    prompt: string,
    orderPick: { keys: string[]; cardIds: string[] },
    master: (cardId: string) => CardData,
): void {
    const key = `${prompt}:${orderPick.keys.join(",")}`
    if (key !== orderPickKey) { orderPickKey = key; orderPicks = orderPicks.filter((k) => orderPick.keys.includes(k)) }
    const note = document.createElement("div")
    note.className = "order-pick-note"
    note.textContent = "戻す順にカードを押してください（もう一度押すと外れます）"
    container.appendChild(note)
    const grid = document.createElement("div")
    grid.className = "order-pick-grid"
    for (const [pos, k] of orderPick.keys.entries()) {
        const cardId = orderPick.cardIds[pos]
        if (cardId === undefined || cardId === "") continue
        const card = master(cardId)
        const b = document.createElement("button")
        b.dataset.orderKey = k
        b.className = "order-pick-card tip-card"
        b.dataset.cardId = cardId
        const order = orderPicks.indexOf(k)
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
    const total = orderPick.keys.length
    const confirm = document.createElement("button")
    confirm.dataset.orderConfirm = "1"
    confirm.dataset.btnRole = "primary"
    confirm.className = "order-pick-confirm"
    confirm.disabled = orderPicks.length !== total
    confirm.textContent = orderPicks.length === total ? "決定（この順番で戻す）" : `決定（あと${total - orderPicks.length}枚）`
    container.appendChild(confirm)
}
