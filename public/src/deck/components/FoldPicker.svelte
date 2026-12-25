<script lang="ts">
    // 絞り込みウィンドウの中の1項目（見出しを押して開閉できるチップ群）。選択は呼び出し側の下書きの集合
    import { untrack, type Snippet } from "svelte"
    import type { EffectBadgeKind } from "../../effectText"
    import { tr, trText } from "../../../../shared/i18n"
    import { SvelteSet } from "svelte/reactivity"

    export interface PickerGroup {
        heading: string | null
        logo?: string // 見出しに出す絵（編のロゴ）。無ければ文字だけ
        color?: string // 見出しを色の札にする（系統の「赤」「紫」）
        // row＝同じ見出しの中の段（通常弾・デッキ・BSC・プロモ）。badge＝カードの文と同じ札で出す
        items: { value: string; text: string; cls?: string | undefined; row?: string; badge?: EffectBadgeKind }[]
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
        <h3>{label}{#if selected.size > 0}<span class="sec-count">{tr`（${selected.size}）`}</span>{/if}</h3>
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
                            <span class="sub-label">{#if g.logo}<img class="era-logo" src={g.logo} alt={trText(g.heading)} loading="lazy" />{:else}{trText(g.heading)}{/if}{#if gCount > 0}<span class="sec-count">{tr`（${gCount}）`}</span>{/if}</span>
                            <span class="arrow">{gOpen ? "△" : "▽"}</span>
                        </button>
                        {#if gOpen}
                            <div class="chips">
                                {#each g.items as item, i (item.value)}
                                    {#if item.row !== undefined && item.row !== g.items[i - 1]?.row}<span class="row-label">{trText(item.row)}</span>{/if}
                                    <button type="button" class="deck-btn-chip chip {item.cls ?? ''}" class:badged={item.badge !== undefined} class:active={selected.has(item.value)} aria-pressed={selected.has(item.value)} onclick={() => flip(item.value)}>{#if item.badge}<span class="kwb kwb-{item.badge}">{item.text}</span>{:else}{item.text}{/if}</button>
                                {/each}
                            </div>
                        {/if}
                    </div>
                {:else}
                    {#if g.heading !== null}<div class="label" class:colored={g.color !== undefined} data-color={g.color}>{trText(g.heading)}</div>{/if}
                    <div class="chips">
                        {#each g.items as item, i (item.value)}
                            {#if item.row !== undefined && item.row !== g.items[i - 1]?.row}<span class="row-label">{trText(item.row)}</span>{/if}
                            <button type="button" class="deck-btn-chip chip {item.cls ?? ''}" class:badged={item.badge !== undefined} class:active={selected.has(item.value)} aria-pressed={selected.has(item.value)} onclick={() => flip(item.value)}>{#if item.badge}<span class="kwb kwb-{item.badge}">{item.text}</span>{:else}{item.text}{/if}</button>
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
    .sub-label { min-width: 0; display: flex; align-items: center; gap: 8px; }
    .era-logo { height: 40px; width: auto; border-radius: 4px; display: block; }
    .label { flex: none; white-space: nowrap; font-size: 12px; color: #b8bdd4; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .row-label { flex-basis: 100%; margin-top: 4px; font-size: 12px; color: #b8bdd4; }
    /* 札そのものを押す（ボタンの枠と札の枠を二重にしない）。選ぶと金の枠が付く */
    .chip.badged { padding: 2px; background: none; border-color: transparent; box-shadow: none; }
    .chip.badged:hover { border-color: #8b9690; }
    .chip.badged.active { background: var(--t-gold, #ffd968); border-color: var(--t-gold, #ffd968); }
    .chip.badged .kwb { margin: 0; padding: 2px 9px; max-width: none; white-space: nowrap; font-size: 13px; }
    /* 左にソウルコアの絵が載る札（effect-badge.css の .kwb-sburst）は、絵のぶんを空ける */
    .chip.badged .kwb-sburst { padding-left: 24px; }
    .label.colored { align-self: flex-start; margin-top: 4px; padding: 1px 12px; border-radius: 4px; font-weight: 700; color: #fff; background: #5a6078; }
    .label.colored[data-color="red"] { background: #c0392b; }
    .label.colored[data-color="purple"] { background: #8245b8; }
    .label.colored[data-color="green"] { background: #2e8b45; }
    .label.colored[data-color="white"] { background: #e5e7eb; color: #20232c; }
    .label.colored[data-color="yellow"] { background: #e6c43e; color: #20232c; }
    .label.colored[data-color="blue"] { background: #2f6fd0; }
    .label.colored[data-color="multi"] { background: linear-gradient(90deg, #c0392b, #8245b8, #2e8b45, #2f6fd0); }
    @media (max-width: 899px) {
        .sec-toggle, .sub-toggle { min-height: 40px; }
        .chip { padding: 0 12px; font-size: 14px; }
    }
</style>
