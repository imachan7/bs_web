// 候補が多い選択肢（leadOptions の先頭表示＋絞り込み一覧、カード一覧の縦スクロール）の描画。
// 1〜3個の短い選択肢は renderer.ts 側の既存2列配置のまま変えない。
import type { PendingChoice } from "../../../server/src/type"
import type { OptionCardZone } from "../../../server/src/types/choice"

export interface ChoiceFilterUi {
    choiceMoreKey: string | null
    choiceMoreOpen: boolean
    choiceFilter: string
}

const toChoiceKana = (s: string): string => s.replace(/[\u3041-\u3096]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60)).toLowerCase()

export function matchesChoiceFilter(option: string, query: string): boolean {
    const q = toChoiceKana(query.trim())
    return q === "" || toChoiceKana(option).includes(q)
}

export function renderLeadOptionsChoice(
    host: HTMLElement,
    choice: PendingChoice,
    ui: ChoiceFilterUi,
    skipBtn: HTMLButtonElement | null,
    formatHtml: (text: string) => string,
): void {
    const opts = choice.options ?? []
    const lead = Math.max(0, choice.leadOptions ?? 0)
    const key = `${choice.pid}|${choice.prompt}|${opts.length}|${lead}`
    if (ui.choiceMoreKey !== key) {
        ui.choiceMoreKey = key
        ui.choiceMoreOpen = lead === 0
        ui.choiceFilter = ""
    }
    host.classList.add("has-choice-scroll")
    const list = document.createElement("div")
    list.className = "choice-scroll-list is-grid"
    const footer = document.createElement("div")
    footer.className = "choice-footer"
    if (!ui.choiceMoreOpen) {
        for (const opt of opts.slice(0, lead)) {
            const b = document.createElement("button")
            b.dataset.option = opt
            b.innerHTML = formatHtml(opt)
            list.appendChild(b)
        }
        host.appendChild(list)
        const more = document.createElement("button")
        more.dataset.choiceMore = "open"
        more.dataset.btnRole = "ghost"
        more.textContent = "ほかの候補から選ぶ"
        footer.appendChild(more)
    } else {
        const input = document.createElement("input")
        input.type = "search"
        input.className = "choice-filter-input"
        input.dataset.choiceFilter = "1"
        input.placeholder = "絞り込み…"
        input.autocomplete = "off"
        input.value = ui.choiceFilter
        list.dataset.choiceFilterList = "1"
        let shown = 0
        for (const opt of opts.slice(lead)) {
            const b = document.createElement("button")
            b.dataset.option = opt
            b.innerHTML = formatHtml(opt)
            const match = matchesChoiceFilter(opt, ui.choiceFilter)
            b.hidden = !match
            if (match) shown++
            list.appendChild(b)
        }
        const empty = document.createElement("div")
        empty.className = "choice-filter-empty"
        empty.textContent = "一致する候補がありません"
        empty.hidden = shown > 0
        list.appendChild(empty)
        host.append(input, list)
        if (lead > 0) {
            const back = document.createElement("button")
            back.dataset.choiceMore = "close"
            back.dataset.btnRole = "ghost"
            back.textContent = "戻る"
            footer.appendChild(back)
        }
    }
    if (skipBtn) footer.appendChild(skipBtn)
    if (footer.childElementCount > 0) host.appendChild(footer)
}

export const OPTION_CARD_ZONE_LABELS: Record<OptionCardZone, string> = {
    field: "フィールド",
    hand: "手札",
    trash: "トラッシュ",
    tegamoto: "手元",
    kourinOrigin: "煌臨元",
    burst: "バースト",
}

export function renderOptionCardsChoice(
    host: HTMLElement,
    choice: PendingChoice,
    skipBtn: HTMLButtonElement | null,
    appendCard: (b: HTMLButtonElement, cardId: string, zone: OptionCardZone) => void,
    formatHtml: (text: string) => string,
): void {
    const btns = (choice.options ?? []).map((opt, i) => {
        const b = document.createElement("button")
        b.dataset.option = opt
        const oc = choice.optionCards?.[i]
        if (oc) appendCard(b, oc.cardId, oc.zone)
        else b.innerHTML = formatHtml(opt)
        return b
    })
    renderScrollableChoiceList(host, btns, skipBtn)
}

export function renderZoneCardsChoice(
    host: HTMLElement,
    choice: PendingChoice,
    zoneCards: string[] | null,
    skipBtn: HTMLButtonElement | null,
    appendCard: (b: HTMLButtonElement, cardId: string) => void,
): void {
    const btns: HTMLButtonElement[] = []
    for (const [pos, idx] of (choice.cardIndices ?? []).entries()) {
        const cardId = zoneCards === null ? choice.cardIds?.[pos] : zoneCards[idx]
        if (cardId === undefined) continue
        const b = document.createElement("button")
        b.dataset.cardIndex = String(idx)
        appendCard(b, cardId)
        btns.push(b)
    }
    renderScrollableChoiceList(host, btns, skipBtn)
}

export function isZoneCardsChoice(choice: PendingChoice, you: string): boolean {
    if (choice.kind !== "card") return false
    return (
        choice.cardZone === "trash" ||
        choice.cardZone === "tegamoto" ||
        choice.cardZone === "reveal" ||
        choice.cardZone === "deck" ||
        (choice.cardZone === "hand" && choice.cardOwner !== undefined && choice.cardOwner !== you)
    )
}

export function zoneCardsForChoice(
    view: { you: string; players: Record<string, { tegamoto: string[]; trashCards: string[] }>; revealedCards?: { cardIds: string[] } | null },
    choice: PendingChoice,
): string[] | null {
    const owner = view.players[choice.cardOwner ?? view.you]
    if (!owner) return null
    if (choice.cardZone === "tegamoto") return owner.tegamoto
    if (choice.cardZone === "trash") return owner.trashCards
    if (choice.cardZone === "reveal") return view.revealedCards?.cardIds ?? []
    return null
}

export function renderScrollableChoiceList(
    host: HTMLElement,
    buttons: HTMLButtonElement[],
    skipBtn: HTMLButtonElement | null,
): void {
    host.classList.add("has-choice-scroll")
    const list = document.createElement("div")
    list.className = "choice-scroll-list is-cards"
    for (const b of buttons) list.appendChild(b)
    host.appendChild(list)
    if (skipBtn) {
        const footer = document.createElement("div")
        footer.className = "choice-footer"
        footer.appendChild(skipBtn)
        host.appendChild(footer)
    }
}
