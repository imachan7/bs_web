<script lang="ts">
    // 絞り込みウィンドウの中の1項目（見出しを押して開閉できるチップ群）。選択は呼び出し側の下書きの集合
    import { untrack, type Snippet } from "svelte"
    import { SvelteSet } from "svelte/reactivity"

    export interface PickerGroup {
        heading: string | null
        items: { value: string; text: string; cls?: string | undefined; newLine?: boolean }[]
    }
    interface SelectionSet {
        readonly size: number
        has(v: string): boolean
        add(v: string): unknown
        delete(v: string): unknown
    }
    let { label, selected, groups, extra, foldGroups = false }: {
        label: string
        selected: SelectionSet
        groups: PickerGroup[]
        extra?: Snippet
        foldGroups?: boolean
    } = $props()

    // 何か選んでいる区画・年代は開いた状態で始め、未選択は既定で閉じる
    let sectionOpen = $state(untrack(() => selected.size > 0))
    const openGroups = new SvelteSet<string>(
        untrack(() =>
            foldGroups
                ? groups
                    .filter((g) => g.heading !== null && g.items.some((it) => selected.has(it.value)))
                    .map((g) => g.heading as string)
                : [],
        ),
    )

    const flip = (v: string) => (selected.has(v) ? selected.delete(v) : selected.add(v))
    const flipGroup = (heading: string) => (openGroups.has(heading) ? openGroups.delete(heading) : openGroups.add(heading))
    const countIn = (g: PickerGroup): number => g.items.reduce((n, it) => n + (selected.has(it.value) ? 1 : 0), 0)
</script>

<section class="sec">
    <button type="button" class="sec-toggle" data-wide="折りたたみの見出し行は横いっぱいにして押しやすくする" aria-expanded={sectionOpen} onclick={() => (sectionOpen = !sectionOpen)}>
        <h3>{label}{#if selected.size > 0}<span class="sec-count">（{selected.size}）</span>{/if}</h3>
        <span class="arrow">{sectionOpen ? "△" : "▽"}</span>
    </button>
    {#if sectionOpen}
        {@render extra?.()}
        {#each groups as g (g.heading)}
            {#if g.items.length > 0}
                {#if foldGroups && g.heading !== null}
                    {@const gCount = countIn(g)}
                    {@const gOpen = openGroups.has(g.heading)}
                    <div class="sub">
                        <button type="button" class="sub-toggle" data-wide="折りたたみの年代見出し行は横いっぱいにして押しやすくする" aria-expanded={gOpen} onclick={() => flipGroup(g.heading as string)}>
                            <span class="sub-label">{g.heading}{#if gCount > 0}<span class="sec-count">（{gCount}）</span>{/if}</span>
                            <span class="arrow">{gOpen ? "△" : "▽"}</span>
                        </button>
                        {#if gOpen}
                            <div class="chips">
                                {#each g.items as item (item.value)}
                                    {#if item.newLine}<span class="br"></span>{/if}
                                    <button type="button" class="deck-btn-chip chip {item.cls ?? ''}" class:active={selected.has(item.value)} aria-pressed={selected.has(item.value)} onclick={() => flip(item.value)}>{item.text}</button>
                                {/each}
                            </div>
                        {/if}
                    </div>
                {:else}
                    {#if g.heading !== null}<div class="label">{g.heading}</div>{/if}
                    <div class="chips">
                        {#each g.items as item (item.value)}
                            {#if item.newLine}<span class="br"></span>{/if}
                            <button type="button" class="deck-btn-chip chip {item.cls ?? ''}" class:active={selected.has(item.value)} aria-pressed={selected.has(item.value)} onclick={() => flip(item.value)}>{item.text}</button>
                        {/each}
                    </div>
                {/if}
            {/if}
        {/each}
    {/if}
</section>

<style>
    .sec { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid #3a3d44; }
    .sec-toggle { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 4px 2px; background: transparent; border: none; color: inherit; text-align: left; }
    .sec-toggle:hover { background: rgba(255, 255, 255, 0.04); }
    h3 { margin: 0; font-size: 13px; color: #e8e8f0; }
    .sec-count { color: var(--t-gold, #ffd968); font-weight: 700; }
    .arrow { font-size: 11px; color: var(--t-muted, #b8bdd4); flex-shrink: 0; }
    .sub { display: flex; flex-direction: column; gap: 4px; padding-left: 8px; border-left: 1px solid #3a3d44; }
    .sub-toggle { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 4px 4px; background: transparent; border: none; color: var(--t-muted, #b8bdd4); font-size: 12px; font-weight: 600; text-align: left; }
    .sub-toggle:hover { background: rgba(255, 255, 255, 0.04); color: var(--t-text, #e8e8f0); }
    .sub-label { min-width: 0; }
    .label { flex: none; white-space: nowrap; font-size: 12px; color: #b8bdd4; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .br { flex-basis: 100%; }
    @media (max-width: 899px) {
        .sec-toggle, .sub-toggle { min-height: 40px; }
        .chip { padding: 0 12px; font-size: 14px; }
    }
</style>
