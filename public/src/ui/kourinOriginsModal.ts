// 煌臨元・置いたカード（素材）の一覧表示（公開情報。自分・相手どちらのカードでも見られる）
import type { GameView, PlayerId } from "../../../server/src/type"
import { cardName, tr } from "../../../shared/i18n"
import { battlers } from "../../../shared/rules"
import { attachCardArt } from "../cardArt"
import { master } from "../renderer"
import { hideEffectTooltip, showCardLarge } from "./tooltip"

const PANEL_ID = "kourin-origins-panel"

interface ModalCardItem {
    cardId: string
    badge?: string
}

export function hideKourinOriginsModal(): void {
    const panel = document.getElementById(PANEL_ID)
    if (!panel) return // 盤面の更新のたびに呼ばれるので、一覧が無いときに読んでいる途中の説明を消さない
    panel.remove()
    hideEffectTooltip()
}

function showCardListModal(titleText: string, ariaLabel: string, items: ModalCardItem[]): void {
    hideKourinOriginsModal()
    if (items.length === 0) return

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
    box.setAttribute("aria-label", ariaLabel)
    box.style.cssText =
        "background:#1a2234;border:1px solid #475569;border-radius:10px;max-width:min(520px,94vw);max-height:80vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,0.55);color:#f1f5f9;"

    const head = document.createElement("div")
    head.style.cssText =
        "display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-bottom:1px solid #334155;font-size:13px;font-weight:700;"
    const title = document.createElement("span")
    title.textContent = titleText
    const closeBtn = document.createElement("button")
    closeBtn.type = "button"
    closeBtn.textContent = "✕"
    closeBtn.style.cssText =
        "background:transparent;border:none;color:#cbd5e1;font-size:16px;cursor:pointer;padding:2px 6px;line-height:1;"
    closeBtn.addEventListener("click", hideKourinOriginsModal)
    head.append(title, closeBtn)

    const body = document.createElement("div")
    body.style.cssText =
        "display:flex;flex-wrap:wrap;gap:8px;padding:12px 14px;overflow-y:auto;justify-content:flex-start;align-items:flex-start;"

    for (const item of items) {
        const m = master(item.cardId)
        const el = document.createElement("div")
        el.className = "card"
        el.dataset.cardId = item.cardId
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
        attachCardArt(el, item.cardId, cardName(m))
        el.addEventListener("click", () => showCardLarge(el))

        if (item.badge !== undefined) {
            const slot = document.createElement("div")
            slot.className = "kimera-modal-slot"
            const tag = document.createElement("div")
            tag.className = "kimera-gained-tag"
            tag.textContent = item.badge
            slot.append(el, tag)
            body.appendChild(slot)
        } else {
            body.appendChild(el)
        }
    }

    box.append(head, body)
    backdrop.appendChild(box)
    document.body.appendChild(backdrop)
}

export function showKourinOriginsModal(view: GameView, instanceId: string): void {
    const inst =
        battlers(view.players[view.you]).find((s) => s.instanceId === instanceId) ??
        battlers(view.players[view.you === "p1" ? "p2" : "p1"]).find((s) => s.instanceId === instanceId)
    const origins = inst?.kourinOrigins ?? []
    if (!inst || origins.length === 0) return
    showCardListModal(
        tr`${cardName(master(inst.cardId))} の煌臨元（${origins.length}枚・上から順）`,
        tr`煌臨元カード一覧`,
        origins.map((cardId) => ({ cardId })),
    )
}

export function showKimeraCardsModal(view: GameView, ownerPid: PlayerId, hostInstanceId?: string): void {
    const kimeraCards = view.players[ownerPid].kimeraCards
    const gainedCards = hostInstanceId
        ? (["p1", "p2"] as PlayerId[]).flatMap((pid) =>
              view.players[pid].turnVirtualInstances
                  .filter((v) => v.lentSpiritHostId === hostInstanceId)
                  .map((v) => v.cardId),
          )
        : []
    const items: ModalCardItem[] = []
    const remaining = [...kimeraCards]
    for (const cardId of gainedCards) {
        items.push({ cardId, badge: tr`このターン獲得中` })
        const idx = remaining.indexOf(cardId)
        if (idx >= 0) remaining.splice(idx, 1)
    }
    for (const cardId of remaining) {
        items.push({ cardId })
    }
    if (items.length === 0) return
    showCardListModal(tr`置いたカード（素材）`, tr`置いたカード（素材）`, items)
}

export function tryOpenStateModal(view: GameView | null, target: EventTarget | null): boolean {
    if (!view || !(target instanceof HTMLElement)) return false
    const kourin = target.closest<HTMLElement>("[data-kourin-origins]")
    if (kourin) {
        showKourinOriginsModal(view, String(kourin.dataset.kourinOrigins))
        return true
    }
    const material = target.closest<HTMLElement>("[data-kimera-material]")
    if (material) {
        showKimeraCardsModal(view, material.dataset.kimeraMaterial as PlayerId, material.dataset.kimeraHost)
        return true
    }
    return false
}
