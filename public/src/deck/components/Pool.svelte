<script lang="ts">
    import { cardStore } from "../state/cards.svelte"
    import { filters, visibleCards } from "../state/filters.svelte"
    import { favoriteCardCount } from "../state/favorites.svelte"
    import { groupPoolCards } from "../logic/poolGroup"
    import Filters from "./Filters.svelte"
    import PoolTile from "./PoolTile.svelte"
    import PoolRow from "./PoolRow.svelte"
    import { tr } from "../../../../shared/i18n"

    const PAGE = 200 // 全カードを一度に描かない
    // 一覧の絵は、広い画面では高画質（lg）、狭い画面では軽い md（通信量を増やさない。2026-11-24 ユーザー方針）
    const artSize: "lg" | "md" = matchMedia("(min-width: 900px)").matches ? "lg" : "md"

    let { searchOpen = false, onsearchopenchange }: { searchOpen?: boolean; onsearchopenchange?: ((open: boolean) => void) | undefined } = $props()

    let mode: "grid" | "list" = $state("grid")
    let limit = $state(PAGE)
    const visible = $derived(visibleCards())
    // 絞り込み・並び順が変わったら先頭の1ページに戻す
    $effect(() => {
        void visible
        limit = PAGE
    })
    const shown = $derived(visible.slice(0, limit))
    const grouped = $derived(filters.sort === "group" ? groupPoolCards(shown, visible) : null)
</script>

<section class="pool">
    <Filters count={visible.length} {searchOpen} {onsearchopenchange}>
        <div class="view-toggle" role="group" aria-label={tr`表示形式`}>
            <button
                type="button"
                class="deck-btn-chip"
                class:active={mode === "grid"}
                aria-pressed={mode === "grid"}
                title={tr`グリッド表示`}
                aria-label={tr`グリッド表示`}
                onclick={() => (mode = "grid")}
            >▦</button>
            <button
                type="button"
                class="deck-btn-chip"
                class:active={mode === "list"}
                aria-pressed={mode === "list"}
                title={tr`リスト表示`}
                aria-label={tr`リスト表示`}
                onclick={() => (mode = "list")}
            >☰</button>
        </div>
    </Filters>

    {#if cardStore.error}
        <p>{cardStore.error}</p>
    {:else if !cardStore.loaded}
        <p>{tr`読み込み中`}</p>
    {:else}
        {#if visible.length === 0}
            <p class="empty">
                {tr`条件に合うカードがありません`}
                {#if filters.favoriteOnly && favoriteCardCount() === 0}<br />{tr`お気に入りはまだありません。カードの☆でリストに入れられます`}{/if}
            </p>
        {/if}
        <div class="body {mode}">
            {#if grouped}
                {#each grouped as group (group.key)}
                    <h3 class="group-head group-{group.colorKey}">
                        <span>{group.label}</span>
                        <span class="group-count">{tr`${group.totalCount}枚`}</span>
                    </h3>
                    {#each group.cards as card (card.cardId)}
                        {#if mode === "grid"}
                            <PoolTile {card} size={artSize} area="pool" />
                        {:else}
                            <PoolRow {card} />
                        {/if}
                    {/each}
                {/each}
            {:else}
                {#each shown as card (card.cardId)}
                    {#if mode === "grid"}
                        <PoolTile {card} size={artSize} area="pool" />
                    {:else}
                        <PoolRow {card} />
                    {/if}
                {/each}
            {/if}
            {#if visible.length > limit}
                <button type="button" class="deck-btn-normal more" onclick={() => (limit += PAGE)}>
                    {tr`もっと見る（残り${visible.length - limit}件）`}
                </button>
            {/if}
        </div>
    {/if}
</section>

<style>
    .pool { display: flex; flex-direction: column; min-height: 0; height: 100%; }
    .pool > :global(.filters) { margin: 8px; }
    .view-toggle { display: flex; gap: 4px; flex: 0 0 auto; }
    .view-toggle button { width: var(--db-btn-h); min-width: var(--db-btn-h); padding: 0; font-size: 16px; }
    .body { overflow-y: auto; padding: 8px; flex: 1; }
    .empty { padding: 16px 12px; color: #b8bdd4; font-size: 13px; line-height: 1.7; }
    /* タイルが overflow: hidden なので、行の高さを中身に固定しないと枠の高さに合わせて行が潰れ、タイルが重なる */
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); grid-auto-rows: max-content; gap: 8px; align-content: start; }
    @media (min-width: 900px) {
        /* 広い画面では列数だけを増やさず、カード1枚の幅を広げて絵の効果文を読みやすくする（1280・1440 で小さくしない） */
        .grid { grid-template-columns: repeat(auto-fill, minmax(clamp(110px, calc(110px + (100vw - 1280px) * 0.135), 220px), 1fr)); }
    }
    .list { display: flex; flex-direction: column; gap: 3px; }
    .group-head { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; margin: 6px 0 0; padding: 5px 10px; min-height: 28px; flex-shrink: 0; background: #262b40; border-left: 4px solid #8fa8ff; border-radius: 4px; font-size: 13px; color: #e8e8f0; }
    .group-head:first-child { margin-top: 0; }
    .group-head.group-red { border-left-color: var(--c-red); }
    .group-head.group-purple { border-left-color: var(--c-purple); }
    .group-head.group-green { border-left-color: var(--c-green); }
    .group-head.group-white { border-left-color: var(--c-white); }
    .group-head.group-yellow { border-left-color: var(--c-yellow); }
    .group-head.group-blue { border-left-color: var(--c-blue); }
    .group-head.group-multi { border-left-color: #c490ff; }
    .group-count { font-size: 12px; font-weight: normal; color: #b8bdd4; }
    .more { grid-column: 1 / -1; padding: 10px; }
    @media (max-width: 899px) {
        .pool > :global(.filters) { margin: 0; }
        .more { min-height: 44px; font-size: 14px; }
    }
</style>
