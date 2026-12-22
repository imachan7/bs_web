<script lang="ts">
    // 絞り込みウィンドウの中の1項目（見出し＋グループ見出しつきのチップ）。選択は呼び出し側の下書きの集合
    import type { Snippet } from "svelte"
    import type { SvelteSet } from "svelte/reactivity"

    export interface PickerGroup {
        heading: string | null
        items: { value: string; text: string; cls?: string | undefined; newLine?: boolean }[]
    }
    let { label, selected, groups, extra }: {
        label: string
        selected: SvelteSet<string>
        groups: PickerGroup[]
        extra?: Snippet
    } = $props()

    const flip = (v: string) => (selected.has(v) ? selected.delete(v) : selected.add(v))
</script>

<section class="sec">
    <h3>{label}</h3>
    {@render extra?.()}
    {#each groups as g (g.heading)}
        {#if g.items.length > 0}
            {#if g.heading !== null}<div class="label">{g.heading}</div>{/if}
            <div class="chips">
                {#each g.items as item (item.value)}
                    {#if item.newLine}<span class="br"></span>{/if}
                    <button type="button" class="deck-btn-chip chip {item.cls ?? ''}" class:active={selected.has(item.value)} aria-pressed={selected.has(item.value)} onclick={() => flip(item.value)}>{item.text}</button>
                {/each}
            </div>
        {/if}
    {/each}
</section>

<style>
    .sec { display: flex; flex-direction: column; gap: 6px; padding-top: 10px; border-top: 1px solid #3a3d44; }
    h3 { margin: 0; font-size: 13px; color: #e8e8f0; }
    .label { flex: none; white-space: nowrap; font-size: 12px; color: #b8bdd4; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .br { flex-basis: 100%; }
    @media (max-width: 899px) {
        .chip { padding: 0 12px; font-size: 14px; }
    }
</style>
