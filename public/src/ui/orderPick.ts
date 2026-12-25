// デッキへ戻す順番の選択（#1784）。場・手札・公開ゾーンのどれでも同じ欄を出し、
// 順番を振って「決定」で order として1回に全部送る（1枚ずつ送らない）
import type { CardData } from "../../../server/src/type"
import { cardName, tr } from "../../../shared/i18n"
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
    note.textContent = tr`戻す順にカードを押してください（もう一度押すと外れます）`
    container.appendChild(note)
    const grid = document.createElement("div")
    grid.className = "order-pick-grid"
    // 押したカードは番号順に左へ寄せ、まだ押していないカードが右に残る（2026-12-22 ユーザー）
    const shown = [...orderPicks, ...orderPick.keys.filter((k) => !orderPicks.includes(k))]
    for (const k of shown) {
        const cardId = orderPick.cardIds[orderPick.keys.indexOf(k)] ?? ""
        // IDが無いものは伏せたバースト。裏面と「バースト」の名前だけ出す（中身は渡ってこない）
        const faceDown = cardId === ""
        const card = faceDown ? null : master(cardId)
        const b = document.createElement("button")
        b.dataset.orderKey = k
        b.className = faceDown ? "order-pick-card" : "order-pick-card tip-card"
        if (!faceDown) b.dataset.cardId = cardId
        const order = orderPicks.indexOf(k)
        if (order >= 0) b.classList.add("order-picked")
        const img = document.createElement("img")
        img.src = faceDown ? "/imgs/card-back.jpg" : cardImageUrl(cardId, "md")
        img.alt = card ? cardName(card) : tr`バースト`
        img.onerror = () => img.remove()
        const name = document.createElement("span")
        name.className = "order-pick-name"
        name.textContent = card ? cardName(card) : tr`バースト`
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
    confirm.textContent = orderPicks.length === total ? tr`決定（この順番で戻す）` : tr`決定（あと${total - orderPicks.length}枚）`
    container.appendChild(confirm)
}
