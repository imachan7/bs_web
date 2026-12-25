// 禁止・制限の年表の表示（shared/banTimeline.ts の並びを、編ごとの見出しつきで描く）
import { buildBanTimeline, type BanChange, type BanHistory, type BanStatus, type TimelineEntry } from "../../../shared/banTimeline"
import { eraIndexOfSeries, eraLabel } from "../../../shared/deckEra"
import { tr, trText } from "../../../shared/i18n"
import { seriesLabel } from "../deck/logic/series"

export type BanHistoryView = BanHistory & { cardIds: Record<string, string | undefined> }

export const BAN_STATUS_TEXT: Record<BanStatus, string> = { none: "解除", banned: "禁止", limit1: "制限1", limit20: "制限20" }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    e.className = cls
    if (text !== undefined) e.textContent = text
    return e
}

function changeRow(c: BanChange, cardButton: (name: string, cardId: string | undefined) => HTMLElement, cardId: string | undefined): HTMLElement {
    const row = el("div", "bt-change")
    row.append(el("span", `bt-status ${c.to}`, trText(BAN_STATUS_TEXT[c.to])), cardButton(c.name, cardId))
    if (c.from !== "none" && c.to !== "none") row.append(el("span", "bt-from", tr`${trText(BAN_STATUS_TEXT[c.from])}から`))
    return row
}

// openEra の編の見出しまで送った状態で開く（null なら先頭から）
export function renderBanTimeline(host: HTMLElement, history: BanHistoryView, openEra: number | null, cardButton: (name: string, cardId: string | undefined) => HTMLElement): void {
    host.replaceChildren()
    let era: number | null = null
    let year = ""
    let target: HTMLElement | null = null
    const entries = buildBanTimeline(history)
    const eraOf = (e: TimelineEntry): number | null =>
        e.kind === "release" ? (e.codes.map((c) => (c.startsWith("BSC") ? null : eraIndexOfSeries(c))).find((x) => x !== null) ?? null) : null
    for (const [i, entry] of entries.entries()) {
        // 編の切り替わりの改定（9月1日・4月1日など）は、最初の弾より先でも新しい編に入れる
        const next = entry.kind === "revision" ? entries.slice(i).map(eraOf).find((x) => x !== null) : eraOf(entry)
        if (next !== undefined && next !== null && (era === null || next > era)) {
            era = next
            year = ""
            const heading = el("h3", "bt-era", trText(eraLabel(era)))
            host.append(heading)
            if (era === openEra) target = heading
        }
        const [y, m, d] = entry.date.split("-")
        const row = el("div", `bt-row ${entry.kind}`)
        const date = el("span", "bt-date")
        if (y !== year) date.append(el("span", "bt-year", tr`${y ?? ""}年 `))
        date.append(d === undefined ? tr`${Number(m)}月` : tr`${Number(m)}月${Number(d)}日`)
        row.append(date)
        year = y ?? ""
        const body = el("div", "bt-main")
        if (entry.kind === "release") {
            for (const code of entry.codes) body.append(el("div", "bt-pack", `${code} ${trText(seriesLabel(code))}`.trim()))
        } else {
            body.append(el("div", "bt-rev", tr`第${entry.rev}回 改定`), ...entry.changes.map((c) => changeRow(c, cardButton, history.cardIds[c.name])))
        }
        row.append(body)
        host.append(row)
    }
    target?.scrollIntoView({ block: "start" })
}
