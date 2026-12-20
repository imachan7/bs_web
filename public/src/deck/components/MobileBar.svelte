<script lang="ts">
    import { DECK_MIN_SIZE } from "../../../../data/constants"
    import { deckTotal } from "../state/deck.svelte"
    import {
        filters, filterColors, filterTypes, filterCosts, filterFlags,
        filterSeries, filterKeywords, filterFamilies, filterNotes,
    } from "../state/filters.svelte"
    import { activeChipCount, hasActiveFilter } from "../logic/filterState"

    let { onopen, onsearch }: { onopen: () => void; onsearch: () => void } = $props()
    const total = $derived(deckTotal())
    const summary = $derived({
        search: filters.search,
        colors: filterColors.size,
        types: filterTypes.size,
        costs: filterCosts.size,
        flags: filterFlags.size,
        series: filterSeries.size,
        keywords: filterKeywords.size,
        families: filterFamilies.size,
        notes: filterNotes.size,
        favorites: filters.favoriteOnly && filters.favoriteList !== "" ? 1 : 0,
    })
    const usedCount = $derived(activeChipCount(summary))
    const filtered = $derived(hasActiveFilter(summary))
</script>

<!-- 高さ固定。デッキの量や検索条件では伸びない -->
<div class="bar">
    <button type="button" class="msearch" class:used={filtered} onclick={onsearch}>
        検索・絞込{usedCount > 0 ? `(${usedCount})` : ""}
    </button>
    <span class="n" class:ok={total >= DECK_MIN_SIZE}>{total}/{DECK_MIN_SIZE}</span>
    <progress max={DECK_MIN_SIZE} value={Math.min(total, DECK_MIN_SIZE)}></progress>
    <button type="button" class="mdeck" onclick={onopen}>デッキを見る</button>
</div>

<style>
    .bar { min-height: 56px; flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px)); background: #20243a; border-top: 1px solid #333; }
    .msearch, .mdeck { min-height: 44px; padding: 0 10px; font-size: 13px; white-space: nowrap; flex-shrink: 0; }
    .msearch { background: #2c3044; border: 1px solid #ffd23e; color: #fff; font-weight: bold; }
    .msearch.used { background: #4a6cd4; border-color: #7fa0ff; }
    .n { font-weight: bold; font-size: 13px; color: #e8a0a0; white-space: nowrap; flex-shrink: 0; }
    .n.ok { color: #6fd68a; }
    progress { flex: 1; min-width: 24px; height: 8px; }
</style>
