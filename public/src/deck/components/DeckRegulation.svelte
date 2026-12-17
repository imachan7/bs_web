<script lang="ts">
    // 編集中のデッキが各時代の禁止・制限を通るかの一覧表示
    import { SvelteSet } from "svelte/reactivity"
    import { ERAS } from "../../../../shared/deckEra"
    import { regulationProblems } from "../../../../shared/rules/regulation"
    import { cardStore } from "../state/cards.svelte"
    import { deckCards } from "../state/deck.svelte"

    const expanded = new SvelteSet<number>()

    const rows = $derived.by(() => {
        if (!cardStore.loaded || !cardStore.banlistLoaded || deckCards.size === 0) return []
        const cards = Object.fromEntries(deckCards)
        return ERAS.map((era, i) => ({
            era: i,
            heading: era.heading,
            problems: regulationProblems(cards, { kind: "era", era: i }),
        }))
    })

    function toggle(era: number): void {
        if (expanded.has(era)) expanded.delete(era)
        else expanded.add(era)
    }
</script>

{#if rows.length > 0}
    <section class="reg-section" aria-label="時代ごとの禁止・制限">
        <h2>時代ごとの禁止・制限</h2>
        <div class="list reg-list">
            {#each rows as row (row.era)}
                <div class="reg-item">
                    {#if row.problems.length === 0}
                        <div class="reg-row">
                            <span class="reg-era">{row.heading}</span>
                            <span class="reg-status ok">○</span>
                        </div>
                    {:else}
                        {@const open = expanded.has(row.era)}
                        <button
                            type="button"
                            class="reg-row reg-row-btn"
                            aria-expanded={open}
                            onclick={() => toggle(row.era)}
                        >
                            <span class="reg-era">{row.heading}</span>
                            <span class="reg-status ng">× {row.problems.length}件 {open ? "△" : "▽"}</span>
                        </button>
                        {#if open}
                            <ul class="reg-problems">
                                {#each row.problems as msg}
                                    <li>{msg}</li>
                                {/each}
                            </ul>
                        {/if}
                    {/if}
                </div>
            {/each}
        </div>
    </section>
{/if}

<style>
    .reg-section { flex-shrink: 0; }
    h2 { margin: 4px 0; font-size: 14px; color: #ffd968; }
    .reg-list { background: #14161f; border-radius: 8px; padding: 4px 6px; }
    .reg-item + .reg-item { border-top: 1px solid #33363d; }
    .reg-row {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 4px;
        font-size: 12px;
        color: #e8e8f0;
        text-align: left;
    }
    .reg-row-btn {
        background: transparent;
        border: none;
        border-radius: 4px;
        font-weight: normal;
    }
    .reg-row-btn:hover { background: #26282e; }
    .reg-era { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .reg-status { flex-shrink: 0; white-space: nowrap; font-weight: bold; }
    .reg-status.ok { color: #6fd68a; }
    .reg-status.ng { color: #e8a0a0; }
    .reg-problems {
        margin: 0 0 6px;
        padding: 0 4px 0 20px;
        font-size: 12px;
        line-height: 1.5;
        color: #e8a0a0;
        word-break: break-word;
        overflow-wrap: anywhere;
    }
    @media (max-width: 899px) {
        .reg-row { min-height: 44px; padding: 10px 6px; font-size: 13px; }
        .reg-problems { padding: 0 6px 8px 22px; }
    }
</style>
