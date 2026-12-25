// 候補が多い選択肢（leadOptions の先頭表示＋絞り込み一覧）の描画。
// 1〜3個の短い選択肢は renderer.ts 側の既存2列配置のまま変えない。
import type { PendingChoice } from "../../../server/src/type"
import { tr, trMessage } from "../../../shared/i18n"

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
            b.innerHTML = formatHtml(trMessage(opt))
            list.appendChild(b)
        }
        host.appendChild(list)
        const more = document.createElement("button")
        more.dataset.choiceMore = "open"
        more.dataset.btnRole = "ghost"
        more.textContent = tr`ほかの候補から選ぶ`
        footer.appendChild(more)
    } else {
        const input = document.createElement("input")
        input.type = "search"
        input.className = "choice-filter-input"
        input.dataset.choiceFilter = "1"
        input.placeholder = tr`絞り込み…`
        input.autocomplete = "off"
        input.value = ui.choiceFilter
        list.dataset.choiceFilterList = "1"
        let shown = 0
        for (const opt of opts.slice(lead)) {
            const b = document.createElement("button")
            b.dataset.option = opt
            const label = trMessage(opt)
            b.innerHTML = formatHtml(label)
            const match = (matchesChoiceFilter(opt, ui.choiceFilter) || matchesChoiceFilter(label, ui.choiceFilter))
            b.hidden = !match
            if (match) shown++
            list.appendChild(b)
        }
        const empty = document.createElement("div")
        empty.className = "choice-filter-empty"
        empty.textContent = tr`一致する候補がありません`
        empty.hidden = shown > 0
        list.appendChild(empty)
        host.append(input, list)
        if (lead > 0) {
            const back = document.createElement("button")
            back.dataset.choiceMore = "close"
            back.dataset.btnRole = "ghost"
            back.textContent = tr`戻る`
            footer.appendChild(back)
        }
    }
    if (skipBtn) footer.appendChild(skipBtn)
    if (footer.childElementCount > 0) host.appendChild(footer)
}
