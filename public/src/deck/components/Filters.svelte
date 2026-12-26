<script lang="ts">
    import { type Snippet } from "svelte"
    import { SvelteSet } from "svelte/reactivity"
    import { cardStore, type NoteStatus } from "../state/cards.svelte"
    import {
        COST_CHIP_MAX, filters, filterColors, filterTypes, filterCosts, filterFlags,
        filterSeries, filterKeywords, filterFamilies, filterNotes,
    } from "../state/filters.svelte"
    import { seriesByEra, seriesGroupOf } from "../logic/series"
    import { colorGroupsOf, FAMILY_GROUPS } from "../logic/families"
    import { keywordFilterLabel, ownedKeywordsOf } from "../logic/keywords"
    import { effectBadgeKind, type EffectBadgeKind } from "../../effectText"
    import { hasActiveFilter } from "../logic/filterState"
    import { createFavoriteList, deleteFavoriteList, favoriteCardCount, favoriteLists, renameFavoriteList } from "../state/favorites.svelte"
    import { ERAS } from "../../../../shared/deckEra"
    import { lang, tr, trText } from "../../../../shared/i18n"
    import { activeCustomRule, buildEra, customCardPoolRules, setPoolSelection, type SavedCardPoolRule } from "../state/buildEra.svelte"
    import CardPoolRuleModal from "./CardPoolRuleModal.svelte"
    import FoldPicker, { type PickerGroup } from "./FoldPicker.svelte"

    let {
        count,
        searchOpen = false,
        onsearchopenchange,
        children,
    }: {
        count: number
        searchOpen?: boolean
        onsearchopenchange?: ((open: boolean) => void) | undefined
        children?: Snippet
    } = $props()

    // 詳しい条件のウィンドウ。中の操作は下書き（draft*）で、「適用」で初めて filters.svelte.ts へ反映する
    let open = $state(false)
    let manageOpen = $state(false)
    let ruleModalOpen = $state(false)
    let editingRule = $state<SavedCardPoolRule | null>(null)
    const currentCustomRule = $derived(activeCustomRule())
    const ruleSelectValue = $derived(
        buildEra.selection.kind === "none"
            ? ""
            : buildEra.selection.kind === "era"
              ? `era:${buildEra.selection.era}`
              : `custom:${buildEra.selection.id}`,
    )
    function onRuleSelectChange(e: Event) {
        const sel = e.currentTarget as HTMLSelectElement
        const val = sel.value
        if (val === "__create__") {
            sel.value = ruleSelectValue
            editingRule = null
            ruleModalOpen = true
            return
        }
        if (val === "") setPoolSelection({ kind: "none" })
        else if (val.startsWith("era:")) setPoolSelection({ kind: "era", era: Number(val.slice(4)) })
        else if (val.startsWith("custom:")) setPoolSelection({ kind: "custom", id: val.slice(7) })
    }
    function openEditRule() {
        if (!currentCustomRule) return
        editingRule = currentCustomRule
        ruleModalOpen = true
    }
    let pos = $state({ left: 8 })
    let anchor: HTMLButtonElement
    const draftNotes = new SvelteSet<NoteStatus>()
    const draftSeries = new SvelteSet<string>()
    const draftKeywords = new SvelteSet<string>()
    const draftFamilies = new SvelteSet<string>()
    let draftKeywordHas = $state(true)
    let draftKeywordMention = $state(true)
    let draftHas = $state(true)
    let draftMention = $state(false)
    const PAIRS = [
        [filterNotes, draftNotes], [filterSeries, draftSeries],
        [filterKeywords, draftKeywords], [filterFamilies, draftFamilies],
    ] as [SvelteSet<string>, SvelteSet<string>][]
    const detailCount = $derived(filterNotes.size + filterSeries.size + filterKeywords.size + filterFamilies.size)

    function openPanel() {
        for (const [real, draft] of PAIRS) {
            draft.clear()
            for (const v of real) draft.add(v)
        }
        draftKeywordHas = filters.keywordHas
        draftKeywordMention = filters.keywordMention
        draftHas = filters.familyHas
        draftMention = filters.familyMention
        const r = anchor.getBoundingClientRect()
        pos = { left: Math.max(8, Math.min(r.left, window.innerWidth - 528)) }
        open = true
    }
    function apply() {
        for (const [real, draft] of PAIRS) {
            real.clear()
            for (const v of draft) real.add(v)
        }
        filters.keywordHas = draftKeywordHas
        filters.keywordMention = draftKeywordMention
        filters.familyHas = draftHas
        filters.familyMention = draftMention
        open = false
    }
    function clearDraft() {
        for (const [, draft] of PAIRS) draft.clear()
        draftKeywordHas = true
        draftKeywordMention = true
        draftHas = true
        draftMention = false
    }

    const ERA_LOGO_MAX = 6 // public/imgs/era/<編の番号>.webp がある最後の編
    const BADGE_ORDER: readonly EffectBadgeKind[] = ["burst", "sburst", "utrigger", "accel", "seal", "brave", "condition", "keyword"]
    const COLORS = [["red", "赤"], ["purple", "紫"], ["green", "緑"], ["white", "白"], ["yellow", "黄"], ["blue", "青"]] as const
    const TYPES = [["spirit", "スピリット"], ["ultimate", "アルティメット"], ["nexus", "ネクサス"], ["magic", "マジック"], ["brave", "ブレイヴ"]] as const
    const COSTS = Array.from({ length: COST_CHIP_MAX + 1 }, (_, i) => i)
    const NOTE_GROUPS: PickerGroup[] = $derived([
        {
            heading: null,
            items: [
                { value: "unimplemented", text: trText("未実装"), cls: "note-unimplemented" },
                { value: "partial", text: trText("一部未実装"), cls: "note-partial" },
                { value: "simplified", text: trText("簡略化"), cls: "note-simplified" },
            ],
        },
    ])

    function flip<T>(set: SvelteSet<T>, v: T) {
        if (set.has(v)) set.delete(v)
        else set.add(v)
    }

    // 選択肢は読み込み後に1回だけ作る
    const options = $derived.by(() => {
        const series = new Set<string>()
        const keywords = new Set<string>()
        const families = new Set<string>()
        for (const card of cardStore.cards) {
            series.add(seriesGroupOf(card.cardId))
            for (const kw of ownedKeywordsOf(card)) keywords.add(kw)
            for (const f of card.family) families.add(f)
        }
        for (const set of cardStore.mentionedKeywords.values()) for (const kw of set) keywords.add(kw)
        for (const set of cardStore.mentionedFamilies.values()) for (const f of set) families.add(f)
        // 編のロゴ（パックの絵から切り抜いたもの）。最初の時代にはロゴが無い
        const seriesGroups: PickerGroup[] = seriesByEra(Array.from(series)).map((g) => {
            const era = ERAS.findIndex((e) => e.heading === g.heading)
            return { ...g, ...(era >= 1 && era <= ERA_LOGO_MAX ? { logo: `/imgs/era/${era}.webp` } : {}) }
        })
        // カードの文と同じ札で出し、系統と同じく色の見出しで分ける（2026-12-23 ユーザー）。中は札の種類ごとにまとめ、五十音順
        const locale = lang() === "en" ? "en" : "ja"
        const keywordItems = Array.from(keywords)
            .map((kw) => {
                const raw = keywordFilterLabel(kw)
                return { value: kw, text: trText(raw), badge: effectBadgeKind(raw) }
            })
            .sort((a, b) => BADGE_ORDER.indexOf(a.badge) - BADGE_ORDER.indexOf(b.badge) || a.text.localeCompare(b.text, locale))
        const keywordColor = colorGroupsOf(cardStore.cards, keywords, ownedKeywordsOf)
        const keywordGroups: PickerGroup[] = FAMILY_GROUPS.map(([key, label]) => ({
            heading: label,
            color: key,
            items: keywordItems.filter((it) => keywordColor.get(it.value) === key),
        }))
        const color = colorGroupsOf(cardStore.cards, families, (c) => c.family)
        const familyGroups: PickerGroup[] = FAMILY_GROUPS.map(([key, label]) => ({
            heading: label,
            color: key,
            items: Array.from(families)
                .filter((f) => color.get(f) === key)
                .map((f) => ({ value: f, text: trText(f), cls: key === "multi" ? undefined : `chip-${key}` }))
                .sort((a, b) => a.text.localeCompare(b.text, locale)),
        }))
        return { seriesGroups, keywordGroups, familyGroups }
    })

    // スマホの検索・絞り込みシート制御。開いたら検索欄へフォーカスし、キーボード表示中も visualViewport に追従させて下の決定ボタンを隠さない
    let searchInput: HTMLInputElement | undefined = $state()
    let vvTop = $state(0)
    let vvHeight = $state<number | null>(null)
    const hasFilter = $derived(hasActiveFilter({
        search: filters.search,
        colors: filterColors.size,
        types: filterTypes.size,
        costs: filterCosts.size,
        flags: filterFlags.size,
        series: filterSeries.size,
        keywords: filterKeywords.size,
        families: filterFamilies.size,
        notes: filterNotes.size,
        favorites: filters.favoriteOnly ? 1 : 0,
    }))

    // 追加先リスト（絞り込み段の選択が追加先も兼ねる。2026-12-20 ユーザー）
    const favTarget = $derived(
        filters.favoriteList === ""
            ? null
            : favoriteLists.list.find((l) => l.id === filters.favoriteList) ?? null,
    )
    function pickFavoriteList(e: Event) {
        filters.favoriteList = (e.currentTarget as HTMLSelectElement).value
        // 追加先を選んだだけでは絞らず、リスト外のカードを☆で足せるようにする。絞るときは隣の切替で
        filters.favoriteOnly = false
    }

    function closeSheet() {
        onsearchopenchange?.(false)
    }

    $effect(() => {
        if (!searchOpen) {
            vvTop = 0
            vvHeight = null
            return
        }
        const vv = window.visualViewport
        if (!vv) return
        const sync = () => {
            vvTop = vv.offsetTop
            vvHeight = vv.height
        }
        sync()
        vv.addEventListener("resize", sync)
        vv.addEventListener("scroll", sync)
        return () => {
            vv.removeEventListener("resize", sync)
            vv.removeEventListener("scroll", sync)
        }
    })

    function reset() {
        for (const s of [filterColors, filterTypes, filterCosts, filterFlags, filterSeries, filterKeywords, filterFamilies, filterNotes]) s.clear()
        filters.keywordHas = true
        filters.keywordMention = true
        filters.familyHas = true
        filters.familyMention = false
        filters.search = ""
        filters.sort = "id"
        filters.favoriteList = ""
        filters.favoriteOnly = false
    }
</script>

<!-- スマホ閉じ時だけ見える固定高の1行案内（一覧の上に常設し高さを変えない） -->
<div class="mstatus">
    <span class="mstatus-text">{hasFilter ? tr`絞り込み中：${count} / ${cardStore.cards.length} 枚` : tr`全 ${cardStore.cards.length} 枚（下の「検索・絞込」から探せます）`}{favTarget ? tr`　☆追加先「${favTarget.name}」` : ""}{currentCustomRule ? tr`　ルール「${currentCustomRule.name}」` : ""}</span>
    {#if currentCustomRule}
        <button type="button" class="deck-btn-normal ghost rule-edit-btn" onclick={openEditRule}>{tr`直す`}</button>
    {/if}
</div>

<div class="filters" class:unfolded={searchOpen} style:--vvt="{vvTop}px" style:--vvh={vvHeight !== null ? `${vvHeight}px` : "100dvh"}>
    <div class="sheet-search">
        <input
            type="search"
            class="search-input"
            class:lead={!hasFilter}
            placeholder={tr`名前・効果文で検索（例：破壊、ドロー、激突）`}
            bind:this={searchInput}
            bind:value={filters.search}
        />
    </div>
    {#if hasFilter || favTarget || currentCustomRule}
        <div class="guide">
            <span class="guide-text">{hasFilter ? tr`絞り込み中：${count} / ${cardStore.cards.length} 枚を表示` : ""}{favTarget ? `${hasFilter ? (lang() === "en" ? "  " : "　") : ""}${tr`☆を押すと「${favTarget.name}」に入ります`}` : ""}{currentCustomRule ? `${hasFilter || favTarget ? (lang() === "en" ? "  " : "　") : ""}${currentCustomRule.name}` : ""}</span>
            {#if currentCustomRule}
                <button type="button" class="deck-btn-normal ghost rule-edit-btn" onclick={openEditRule}>{tr`直す`}</button>
            {/if}
        </div>
    {/if}
    <div class="sheet-body">
        <div class="row">
            <label class="item fold eraitem">
                <span class="label">{tr`ルール`}</span>
                <select value={ruleSelectValue} title={tr`選んだルールに合わないカードを外し、禁止・制限に札を付けます`} onchange={onRuleSelectChange}>
                    <option value="">{tr`指定なし（全部のカード）`}</option>
                    {#each ERAS as era, i (era.heading)}<option value="era:{i}">{tr`${trText(era.heading)}まで`}</option>{/each}
                    {#each customCardPoolRules.list as rule (rule.id)}<option value="custom:{rule.id}">{rule.name}</option>{/each}
                    <option value="__create__">{tr`ルールを作る`}</option>
                </select>
            </label>
            <div class="item fold">
                <span class="label">{tr`色`}</span>
                <div class="chips">
                    {#each COLORS as [c, text] (c)}
                        <button type="button" class="deck-btn-chip chip chip-{c}" class:active={filterColors.has(c)} aria-pressed={filterColors.has(c)} onclick={() => flip(filterColors, c)}>{trText(text)}</button>
                    {/each}
                    <button type="button" class="deck-btn-chip chip chip-multi" class:active={filterFlags.has("multicolor")} aria-pressed={filterFlags.has("multicolor")} title={tr`2色以上のカードだけ（色と重ねると、その色を含む混色だけ）`} onclick={() => flip(filterFlags, "multicolor")}>{tr`混色`}</button>
                </div>
            </div>
            <div class="item fold">
                <span class="label">{tr`タイプ`}</span>
                <div class="chips">
                    {#each TYPES as [t, text] (t)}
                        <button type="button" class="deck-btn-chip chip type-{t}" class:active={filterTypes.has(t)} aria-pressed={filterTypes.has(t)} onclick={() => flip(filterTypes, t)}>{trText(text)}</button>
                    {/each}
                </div>
            </div>
            <div class="item fold">
                <span class="label">{tr`コスト`}</span>
                <div class="chips">
                    {#each COSTS as n (n)}
                        <button type="button" class="deck-btn-chip chip cost" class:active={filterCosts.has(n)} aria-pressed={filterCosts.has(n)} onclick={() => flip(filterCosts, n)}>{n === COST_CHIP_MAX ? tr`${n}以上` : n}</button>
                    {/each}
                </div>
            </div>
        </div>
        <!-- 選択欄もボタンも中身の幅にする（残り幅いっぱいに伸ばすと、広い画面で文字の何倍にもなる）。入りきらない画面だけ折り返す -->
        <div class="tools fold">
            <div class="toolrow toolrow-top">
                <select class="sortsel" bind:value={filters.sort} aria-label={tr`並び順`}>
                    <option value="id">{tr`ID順`}</option>
                    <option value="group">{tr`色→タイプ→コスト順`}</option>
                    <option value="cost-asc">{tr`コスト昇順`}</option>
                    <option value="cost-desc">{tr`コスト降順`}</option>
                </select>
                <button
                    type="button"
                    class="deck-btn-chip chip favonly"
                    class:active={filters.favoriteOnly}
                    aria-pressed={filters.favoriteOnly}
                    title={favTarget ? tr`「${favTarget.name}」に入っているカードだけを表示` : tr`お気に入りに入っているカードだけを表示`}
                    onclick={() => (filters.favoriteOnly = !filters.favoriteOnly)}
                >{tr`★お気に入りだけ表示（${favTarget ? favTarget.cards.length : favoriteCardCount()}枚）`}</button>
                {@render children?.()}
            </div>
            <div class="toolrow">
                <select class="favselect" class:used={filters.favoriteList !== ""} value={filters.favoriteList} aria-label={tr`お気に入りの追加先リスト`} onchange={pickFavoriteList}>
                    <option value="">{tr`★追加先：なし`}</option>
                    {#each favoriteLists.list as list (list.id)}
                        <option value={list.id}>{tr`★追加先：${list.name}（${list.cards.length}枚）`}</option>
                    {/each}
                </select>
                <button type="button" class="deck-btn-normal ghost tool-sub" title={tr`リストの作成・名前変更・削除`} onclick={() => (manageOpen = true)}>{tr`★リスト管理`}</button>
                <button type="button" class="deck-btn-normal detailbtn" class:used={detailCount > 0} aria-expanded={open} bind:this={anchor} onclick={() => (open ? (open = false) : openPanel())}>
                    {detailCount > 0 ? tr`詳しい絞り込み（${detailCount}）` : tr`詳しい絞り込み`}
                </button>
                <button type="button" class="deck-btn-normal ghost tool-sub" onclick={reset}>{tr`条件クリア`}</button>
            </div>
        </div>
    </div>
    <div class="sheet-foot">
        <button type="button" class="deck-btn-primary apply" onclick={closeSheet}>{tr`決定（${count}枚）`}</button>
    </div>
</div>

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="backdrop" onclick={() => (open = false)}></div>
    <div class="win" role="dialog" aria-label={tr`絞り込み`} style:--left="{pos.left}px">
        <div class="winhead"><b>{tr`詳しい絞り込み`}</b></div>
        <div class="winbody">
            <FoldPicker label={tr`キーワード`} selected={draftKeywords} groups={options.keywordGroups}>
                {#snippet extra()}
                    <div class="chips">
                        <button type="button" class="deck-btn-chip chip" class:active={draftKeywordHas} aria-pressed={draftKeywordHas} onclick={() => (draftKeywordHas = !draftKeywordHas)}>{tr`キーワードを持つ`}</button>
                        <button type="button" class="deck-btn-chip chip" class:active={draftKeywordMention} aria-pressed={draftKeywordMention} onclick={() => (draftKeywordMention = !draftKeywordMention)}>{tr`効果で扱う`}</button>
                    </div>
                {/snippet}
            </FoldPicker>
            <FoldPicker label={tr`系統`} selected={draftFamilies} groups={options.familyGroups}>
                {#snippet extra()}
                    <div class="chips">
                        <button type="button" class="deck-btn-chip chip" class:active={draftHas} aria-pressed={draftHas} onclick={() => (draftHas = !draftHas)}>{tr`系統を持つ`}</button>
                        <button type="button" class="deck-btn-chip chip" class:active={draftMention} aria-pressed={draftMention} onclick={() => (draftMention = !draftMention)}>{tr`効果で扱う`}</button>
                    </div>
                {/snippet}
            </FoldPicker>
            <FoldPicker label={tr`弾`} selected={draftSeries} groups={options.seriesGroups} foldGroups />
            <FoldPicker label={tr`注意`} selected={draftNotes} groups={NOTE_GROUPS} />
        </div>
        <div class="winfoot">
            <button type="button" class="deck-btn-normal ghost" onclick={clearDraft}>{tr`クリア`}</button>
            <span class="sp"></span>
            <button type="button" class="deck-btn-normal ghost" onclick={() => (open = false)}>{tr`キャンセル`}</button>
            <button type="button" class="deck-btn-primary apply" onclick={apply}>{tr`適用`}</button>
        </div>
    </div>
{/if}

{#if manageOpen}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="backdrop dim" onclick={() => (manageOpen = false)}></div>
    <div class="win manage" role="dialog" aria-label={tr`お気に入りリスト管理`}>
        <div class="winhead"><b>{tr`お気に入りリスト`}</b><button type="button" class="deck-btn-normal ghost" aria-label={tr`閉じる`} onclick={() => (manageOpen = false)}>×</button></div>
        <div class="winbody">
            {#if favoriteLists.list.length === 0}
                <p class="hint">{tr`リストがまだありません。「白 汎用」「紫 汎用」のように作れます。作ったら追加先に選んで、カードの☆を押すだけで入れられます`}</p>
            {/if}
            {#each favoriteLists.list as list (list.id)}
                <div class="mrow">
                    <span class="mmeta">
                        <span class="mname">★{list.name}</span>
                        <span class="mn">{tr`${list.cards.length}枚`}</span>
                    </span>
                    <button type="button" class="deck-btn-normal ghost mbtn" onclick={() => renameFavoriteList(list.id, prompt(tr`新しいリスト名を入力してください`, list.name)?.trim() ?? "")}>{tr`名前`}</button>
                    <button
                        type="button"
                        class="deck-btn-normal ghost danger mbtn"
                        onclick={() => {
                            if (!confirm(tr`リスト「${list.name}」を削除しますか？`)) return
                            if (filters.favoriteList === list.id) { filters.favoriteList = ""; filters.favoriteOnly = false }
                            deleteFavoriteList(list.id)
                        }}
                    >{tr`削除`}</button>
                </div>
            {/each}
            <!-- 新規作成は☆のシート（FavoritePicker）と同じ、リストの並びの最後の破線ボタンに置く。
                 フッターに置くと閉じると並んで詰まって見える（2026-12-20 ユーザー） -->
            <button
                type="button"
                class="deck-btn-normal mnew"
                data-wide="リスト末尾の新規追加枠として横いっぱいにする"
                onclick={() => {
                    const id = createFavoriteList(prompt(tr`新しいリスト名を入力してください（例：白 汎用）`)?.trim() ?? "")
                    if (id !== null) {
                        filters.favoriteList = id
                        filters.favoriteOnly = false
                    }
                }}
            >{tr`＋ 新しいリスト`}</button>
        </div>
        <div class="winfoot">
            <span class="sp"></span>
            <button type="button" class="deck-btn-primary apply" onclick={() => (manageOpen = false)}>{tr`閉じる`}</button>
        </div>
    </div>
{/if}

<CardPoolRuleModal open={ruleModalOpen} editing={editingRule} onclose={() => (ruleModalOpen = false)} />

<style>
    .filters { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; background: #242838; border-radius: 10px; flex-shrink: 0; }
    .rows { display: flex; flex-direction: column; gap: 6px; }
    .row { display: flex; align-items: center; gap: 6px 20px; flex-wrap: wrap; }
    .item { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; min-width: 0; }
    .eraitem { flex-basis: 100%; }
    .eraitem select { height: var(--db-btn-h); }
    .label { flex: none; white-space: nowrap; font-size: 12px; color: #b8bdd4; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    /* ボタン類の行（並び順＋お気に入り＋切替／追加先＋管理／詳しい絞り込み＋クリア） */
    .tools { display: flex; flex-direction: column; gap: 8px; }
    .toolrow { display: flex; flex-wrap: wrap; gap: 6px; align-items: stretch; width: 100%; }
    .toolrow select, .toolrow button { height: var(--db-btn-h); min-height: var(--db-btn-h); white-space: nowrap; }
    .sortsel { flex: 0 0 auto; width: auto; max-width: 100%; }
    .favselect { flex: 0 1 auto; width: auto; min-width: 0; max-width: calc(100% - 130px); }
    .favselect.used { border-color: var(--t-gold, #ffd23e); color: var(--t-gold, #ffd23e); }
    .chip.favonly { flex: 0 1 auto; min-width: 0; padding: 0 12px; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; }
    .toolrow-top > :global(.view-toggle) { margin-left: auto; }
    .backdrop.dim { background: #0008; z-index: 30; }
    .win.manage { z-index: 31; top: 50%; bottom: auto; left: 50%; transform: translate(-50%, -50%); width: min(440px, calc(100vw - 24px)); max-height: 80vh; }
    .win.manage .winhead { padding: 14px 16px; }
    .win.manage .winbody { padding: 12px 16px 16px; gap: 10px; }
    .win.manage .winfoot { padding: 12px 16px; }
    .hint { margin: 0; color: #b8bdd4; font-size: 13px; line-height: 1.8; }
    .mrow { display: flex; align-items: center; gap: 10px; padding: 12px; background: #242838; border: 1px solid #3a3d44; border-radius: 8px; }
    .mmeta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .mname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; }
    .mn { color: #b8bdd4; font-size: 12px; }
    .mbtn { flex: none; min-height: 40px; padding: 8px 14px; white-space: nowrap; }
    .mnew { width: 100%; min-height: 48px; padding: 12px; background: transparent; border-style: dashed; font-size: 14px; }
    .danger { color: var(--t-crimson-text, #ff9a9a); }
    .winbody :global(.sec h3) { border-left: 3px solid var(--t-gold, #ffd968); padding-left: 8px; font-size: 13px; font-weight: 700; }
    .mstatus { display: none; }
    .sheet-search { display: flex; }
    .search-input { flex: 1 1 0; min-width: 0; height: var(--db-btn-h); }
    /* 条件が空のときは検索欄を主導線として目立たせる（高さは変えず枠と背景だけ強調） */
    .search-input.lead { border-color: var(--t-gold, #ffd23e); background: #1c2033; box-shadow: 0 0 0 1px #ffd23e44; }
    .guide { margin: 0; height: 18px; line-height: 18px; font-size: 12px; color: #b8bdd4; display: flex; align-items: center; gap: 6px; min-width: 0; flex-shrink: 0; }
    .guide-text { flex: 0 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .rule-edit-btn { flex: none; height: 20px; min-height: 20px; padding: 0 8px; font-size: 11px; line-height: 1; white-space: nowrap; }
    .sheet-body { display: flex; flex-direction: column; gap: 8px; }
    .sheet-foot { display: none; }
    .backdrop { position: fixed; inset: 0; z-index: 20; }
    .win { position: fixed; z-index: 21; top: 16px; bottom: 16px; left: var(--left); width: 520px; display: flex; flex-direction: column; background: #1f2230; border: 1px solid #555; border-radius: 10px; box-shadow: 0 8px 28px #000a; }
    .winhead { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-bottom: 1px solid #3a3d44; }
    .winbody { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 12px 12px; display: flex; flex-direction: column; gap: 10px; }
    .winbody > :global(.sec:first-child) { border-top: 0; }
    .winfoot { display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-top: 1px solid #3a3d44; }
    .sp { flex: 1; }
    .apply { padding: 0 18px; }
    @media (max-width: 899px) {
        .mstatus { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; background: #242838; font-size: 12px; color: #b8bdd4; flex-shrink: 0; }
        .mstatus-text { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .filters:not(.unfolded) { display: none; }
        /* スマホの検索・絞り込みは一覧の上に重ね、開閉で一覧位置を揺らさない */
        .filters.unfolded { position: fixed; left: 0; right: 0; top: var(--vvt, 0px); height: var(--vvh, 100dvh); z-index: 15; margin: 0; border-radius: 0; padding: 10px 10px 0; background: #1f2230; }
        .guide { display: none; }
        .sheet-search { flex-shrink: 0; }
        .search-input { min-height: 44px; font-size: 16px; }
        .sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 0 10px; }
        .sheet-foot { display: flex; gap: 8px; align-items: center; flex-shrink: 0; padding: 8px 0 calc(8px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid #3a3d44; background: #1f2230; }
        .sheet-foot .apply { flex: 1; }
        .win { inset: 8px; width: auto; max-height: none; border-radius: 10px; border: 1px solid #555; }
        /* リスト管理は全画面にせず、☆のシートと同じ下からのシートにする */
        .win.manage { inset: auto 0 0 0; width: auto; max-height: 80dvh; transform: none; border-radius: 14px 14px 0 0; border: 0; }
        .win.manage .winfoot { padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px)); }
        .mbtn { min-height: 44px; }
        .row { gap: 8px 14px; }
        .chip { padding: 0 12px; font-size: 14px; }
        .chip.cost { min-width: 44px; }
        .chip.favonly { order: 3; flex: 1 0 100%; padding: 0 10px; font-size: 14px; }
    }
</style>
