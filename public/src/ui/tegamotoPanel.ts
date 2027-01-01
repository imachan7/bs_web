// 手元の欄（#tegamoto-panel）の描画。表向きの手元の後に裏向きの手元を並べる（自分のものは表の絵に「裏向き」の帯、相手のものは裏面。S3）
import type { GameView, PlayerId } from "../../../server/src/type"
import { effectiveCost } from "../../../shared/cost"
import { cardName, tr } from "../../../shared/i18n"
import { tegamotoFaceDownUsageOptions } from "../../../shared/rules/handUsage"
import { attachCardArt, preserveImages } from "../cardArt"
import { master, type UiState } from "../renderer"
import { handCardEl } from "./hand"
import { payableFieldCores } from "./paying"
import { sideWord } from "./spectate"

function faceDownCardEl(cardId?: string, index?: number, usable?: "reserve" | "field"): HTMLDivElement {
    const el = document.createElement("div")
    el.className = "card has-art tegamoto-face-down"
    if (cardId !== undefined && index !== undefined) {
        // 持ち主のみ：どのカードか分かるように表の絵を出し、「裏向き」の帯を重ねる（裏面だけだと、スマホでは長押しするまで分からなかった。2027-01-01 ユーザー指摘）。押すと操作の欄を開く
        attachCardArt(el, cardId, cardName(master(cardId)))
        const mark = document.createElement("div")
        mark.className = "face-down-mark"
        mark.textContent = tr`裏向き`
        el.appendChild(mark)
        el.dataset.cardId = cardId
        el.dataset.tegamotoFaceDownIndex = String(index)
        el.classList.add("clickable")
        if (usable === "reserve") el.classList.add("usable")
        else if (usable === "field") el.classList.add("usable-field")
        return el
    }
    const img = document.createElement("img")
    img.className = "card-art"
    img.src = "/imgs/card-back.jpg"
    img.alt = ""
    img.draggable = false
    el.appendChild(img)
    return el
}

export function renderTegamotoPanel(view: GameView, ui: UiState, tab: "mine" | "opp"): void {
    const tegamotoContent = document.getElementById("tegamoto-content")
    if (!tegamotoContent) return
    const nextTegamoto = document.createElement("div")
    const tabMine = document.getElementById("tab-my-tegamoto")
    const tabOpp = document.getElementById("tab-opp-tegamoto")
    if (tabMine) tabMine.textContent = sideWord(true, tr`自分`)
    if (tabOpp) tabOpp.textContent = sideWord(false, "")

    const pid: PlayerId = tab === "mine" ? view.you : (view.you === "p1" ? "p2" : "p1")
    const player = view.players[pid]
    const tegamoto = player.tegamoto || []

    // 1. 表向きの手元（並びと位置は変えない）
    tegamoto.forEach((cardId, index) => {
        if (tab === "mine" && !view.spectating) {
            const el = handCardEl(view, ui, cardId, index, "tegamoto")
            el.classList.add("clickable")
            nextTegamoto.appendChild(el)
            return
        }
        // 相手の欄は、絵・名前・今のコストだけ（使える印は要らない）
        const m = master(cardId)
        const el = document.createElement("div")
        el.className = "card"
        el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
        el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
        const name = document.createElement("div")
        name.className = "name"
        name.textContent = cardName(m)
        el.appendChild(name)
        const costBadge = document.createElement("div")
        costBadge.className = `cost-badge cost-${m.type}`
        const cost = effectiveCost(view, pid, m, false, [], false, true, false, "tegamoto")
        if (cost < m.cost) costBadge.classList.add("discounted")
        costBadge.textContent = String(cost)
        el.appendChild(costBadge)
        attachCardArt(el, cardId, cardName(m))
        el.dataset.cardId = cardId // enable tooltip
        nextTegamoto.appendChild(el)
    })

    // 2. 裏向きの手元（自分のものだけ中身と操作が出せる。相手は裏面と枚数だけ）
    if (tab === "mine" && !view.spectating && player.tegamotoFaceDown !== null) {
        const pendingChoice = !!view.pendingChoice
        player.tegamotoFaceDown.forEach((cardId, index) => {
            const options = tegamotoFaceDownUsageOptions(view, view.you, index, {
                fieldCores: payableFieldCores(view, cardId, "tegamotoFaceDown"),
                pendingChoice,
            })
            const usable = options.some((o) => o.usable) ? "reserve" : options.some((o) => o.usableField) ? "field" : undefined
            nextTegamoto.appendChild(faceDownCardEl(cardId, index, usable))
        })
    } else {
        const count = player.tegamotoFaceDownCount ?? 0
        for (let i = 0; i < count; i++) {
            nextTegamoto.appendChild(faceDownCardEl())
        }
    }

    preserveImages(tegamotoContent, nextTegamoto)
    tegamotoContent.replaceChildren(...nextTegamoto.childNodes)
}
