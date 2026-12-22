// 絞り込み条件が指定されているかの純粋判定（PC の検索強調・スマホの下バー件数表示で共用）
export interface FilterSummaryInput {
    search: string
    colors: number
    types: number
    costs: number
    flags: number
    series: number
    keywords: number
    families: number
    notes: number
    favorites: number
}

export function activeChipCount(s: FilterSummaryInput): number {
    return s.colors + s.types + s.costs + s.flags + s.series + s.keywords + s.families + s.notes + s.favorites
}

export function hasActiveFilter(s: FilterSummaryInput): boolean {
    return s.search.trim() !== "" || activeChipCount(s) > 0
}
