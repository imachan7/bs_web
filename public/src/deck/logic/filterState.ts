// 絞り込み条件が指定されているかの純粋判定（PC の検索強調・スマホの下バー件数表示で共用）
import type { CardData, CardType } from "../../../../server/src/type"

export type FilterType = CardType | "grandwalker"

export interface FilterSummaryInput {
    search: string
    colors: number
    types: number
    costs: number
    flags: number
    themes?: number
    series: number
    keywords: number
    families: number
    notes: number
    favorites: number
}

export function activeChipCount(s: FilterSummaryInput): number {
    return s.colors + s.types + s.costs + s.flags + (s.themes ?? 0) + s.series + s.keywords + s.families + s.notes + s.favorites
}

export function hasActiveFilter(s: FilterSummaryInput): boolean {
    return s.search.trim() !== "" || activeChipCount(s) > 0
}

/** タイプの絞り込み（「ネクサス」と「創界神ネクサス」を分けて判定。両面カードは表の種別で決める） */
export function matchesTypeFilter(card: { type: CardType; nexusKind?: CardData["nexusKind"] }, selected: ReadonlySet<FilterType>): boolean {
    if (selected.size === 0) return true
    if (card.type === "nexus") {
        return selected.has(card.nexusKind === "grandwalker" ? "grandwalker" : "nexus")
    }
    return selected.has(card.type)
}
