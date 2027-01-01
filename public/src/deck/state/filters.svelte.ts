// 絞り込みと並び順。S1 で UI があるのは検索と並び順だけ。ほかの状態と判定は旧 deck.ts の passesFilter と同じ（UI は S3）
import { cardName, cardText } from "../../../../shared/i18n"
import type { CardData, Color } from "../../../../server/src/type"
import { SvelteSet } from "svelte/reactivity"
import { matchesTypeFilter, type FilterType } from "../logic/filterState"
import { seriesGroupOf } from "../logic/series"
import { matchesKeywordFilter } from "../logic/keywords"
import { compareByColorTypeCost, groupKeyOf } from "../logic/poolGroup"
import { themesOf, type Theme } from "../logic/theme"
import { eraMarkOf } from "./buildEra.svelte"
import { cardStore, type NoteStatus } from "./cards.svelte"
import { favoriteLists } from "./favorites.svelte"

export { groupKeyOf, type FilterType }
export const COST_CHIP_MAX = 8 // コストのチップは 0〜7 と「8以上」
export type SortOrder = "id" | "group" | "cost-asc" | "cost-desc"

export const filters = $state({
    search: "",
    sort: "id" as SortOrder,
    keywordHas: true, // 両方外れたときも「持つ」として扱う
    keywordMention: true,
    familyHas: true, // 両方外れたときも「持つ」として扱う
    familyMention: false,
    favoriteList: "", // ""=追加先なし / それ以外は追加先のリスト id
    favoriteOnly: false, // true のときお気に入りで絞る（favoriteList が "" なら全リスト、それ以外はそのリスト）。追加先を選んだだけでは絞らない
})
export const filterColors = new SvelteSet<Color>()
export const filterTypes = new SvelteSet<FilterType>()
export const filterCosts = new SvelteSet<number>() // COST_CHIP_MAX は「それ以上」
export const filterFlags = new SvelteSet<string>() // "multicolor"（2色以上のカードだけ）
export const filterThemes = new SvelteSet<Theme>()
export const filterSeries = new SvelteSet<string>()
export const filterKeywords = new SvelteSet<string>()
export const filterFamilies = new SvelteSet<string>()
export const filterNotes = new SvelteSet<NoteStatus>()

function normalizeText(s: string): string {
    return s.normalize("NFKC").toLowerCase()
}

export function passesFilter(card: CardData): boolean {
    if (eraMarkOf(card) === "out") return false
    if (filterColors.size > 0 && !card.colors.some((c) => filterColors.has(c))) return false
    if (!matchesTypeFilter(card, filterTypes)) return false
    if (filterCosts.size > 0) {
        const hit = card.cost >= COST_CHIP_MAX ? filterCosts.has(COST_CHIP_MAX) : filterCosts.has(card.cost)
        if (!hit) return false
    }
    if (filters.favoriteOnly) {
        const inList = filters.favoriteList === ""
            ? favoriteLists.list.some((l) => l.cards.includes(card.cardId))
            : favoriteLists.list.find((l) => l.id === filters.favoriteList)?.cards.includes(card.cardId) === true
        if (!inList) return false
    }
    // 混色は色の選択と重ねられる（赤＋混色＝赤を含む2色以上）。色の選択自体は「どれかを含む」のまま
    if (filterFlags.has("multicolor") && card.colors.length < 2) return false
    if (filterThemes.size > 0 && !themesOf(card).some((t) => filterThemes.has(t))) return false
    if (filterSeries.size > 0 && !filterSeries.has(seriesGroupOf(card.cardId))) return false
    if (!matchesKeywordFilter(card, filterKeywords, cardStore.mentionedKeywords.get(card.cardId), filters.keywordHas, filters.keywordMention)) return false
    if (filterFamilies.size > 0) {
        const useHas = filters.familyHas || !filters.familyMention
        const mentioned = cardStore.mentionedFamilies.get(card.cardId)
        let hit = false
        for (const f of filterFamilies) {
            if ((useHas && card.family.includes(f)) || (filters.familyMention && mentioned?.has(f))) hit = true
        }
        if (!hit) return false
    }
    if (filters.search !== "") {
        const q = normalizeText(filters.search)
        if (![card.name, card.effect ?? "", cardName(card), cardText(card)].some((s) => normalizeText(s).includes(q))) return false
    }
    if (filterNotes.size > 0) {
        const note = cardStore.notes[card.cardId]
        if (!note || !filterNotes.has(note.status)) return false
    }
    return true
}

// 絞り込んで並べたカード。cardStore.cards は cardId 順なので、ID順はそのまま
export function visibleCards(): CardData[] {
    const list = cardStore.cards.filter(passesFilter)
    if (filters.sort === "group") list.sort(compareByColorTypeCost)
    else if (filters.sort === "cost-asc") list.sort((a, b) => a.cost - b.cost || a.cardId.localeCompare(b.cardId))
    else if (filters.sort === "cost-desc") list.sort((a, b) => b.cost - a.cost || a.cardId.localeCompare(b.cardId))
    return list
}
