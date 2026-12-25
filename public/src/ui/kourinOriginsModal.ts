// 煌臨元カードの一覧表示（公開情報。自分・相手どちらのスピリットでも見られる。Q1068）
import type { GameView } from "../../../server/src/type"
import { cardName, tr } from "../../../shared/i18n"
import { battlers } from "../../../shared/rules"
import { attachCardArt } from "../cardArt"
import { master } from "../renderer"

const PANEL_ID = "kourin-origins-panel"

export function hideKourinOriginsModal(): void {
    document.getElementById(PANEL_ID)?.remove()
}

export function showKourinOriginsModal(view: GameView, instanceId: string): void {
    hideKourinOriginsModal()
    const inst =
        battlers(view.players[view.you]).find((s) => s.instanceId === instanceId) ??
        battlers(view.players[view.you === "p1" ? "p2" : "p1"]).find((s) => s.instanceId === instanceId)
    const origins = inst?.kourinOrigins ?? []
    if (!inst || origins.length === 0) return

    const backdrop = document.createElement("div")
    backdrop.id = PANEL_ID
    backdrop.style.cssText =
        "position:fixed;inset:0;z-index:2600;background:rgba(10,14,26,0.68);display:flex;align-items:center;justify-content:center;padding:12px;"
    backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) hideKourinOriginsModal()
    })

    const box = document.createElement("div")
    box.setAttribute("role", "dialog")
    box.setAttribute("aria-modal", "true")
    box.setAttribute("aria-label", tr`煌臨元カード一覧`)
    box.style.cssText =
        "background:#1a2234;border:1px solid #475569;border-radius:10px;max-width:min(520px,94vw);max-height:80vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,0.55);color:#f1f5f9;"

    const head = document.createElement("div")
    head.style.cssText =
        "display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-bottom:1px solid #334155;font-size:13px;font-weight:700;"
    const title = document.createElement("span")
    title.textContent = tr`${cardName(master(inst.cardId))} の煌臨元（${origins.length}枚・上から順）`
    const closeBtn = document.createElement("button")
    closeBtn.type = "button"
    closeBtn.textContent = "✕"
    closeBtn.style.cssText =
        "background:transparent;border:none;color:#cbd5e1;font-size:16px;cursor:pointer;padding:2px 6px;line-height:1;"
    closeBtn.addEventListener("click", hideKourinOriginsModal)
    head.append(title, closeBtn)

    const body = document.createElement("div")
    body.style.cssText =
        "display:flex;flex-wrap:wrap;gap:8px;padding:12px 14px;overflow-y:auto;justify-content:flex-start;"

    for (const cardId of origins) {
        const m = master(cardId)
        const el = document.createElement("div")
        el.className = "card"
        el.dataset.cardId = cardId
        el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
        el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
        const name = document.createElement("div")
        name.className = "name"
        name.textContent = cardName(m)
        el.appendChild(name)
        const costBadge = document.createElement("div")
        costBadge.className = `cost-badge cost-${m.type}`
        costBadge.textContent = String(m.cost)
        el.appendChild(costBadge)
        attachCardArt(el, cardId, cardName(m))
        body.appendChild(el)
    }

    box.append(head, body)
    backdrop.appendChild(box)
    document.body.appendChild(backdrop)
}
