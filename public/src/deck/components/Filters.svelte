<script lang="ts">
    import { tick, type Snippet } from "svelte"
    import { SvelteSet } from "svelte/reactivity"
    import type { Keyword } from "../../../../server/src/type"
    import { KEYWORDS } from "../../../../shared/rules"
    import { cardStore, type NoteStatus } from "../state/cards.svelte"
    import {
        COST_CHIP_MAX, filters, filterColors, filterTypes, filterCosts, filterFlags,
        filterSeries, filterKeywords, filterFamilies, filterNotes,
    } from "../state/filters.svelte"
    import { MERGED_SERIES_LABELS, seriesByEra, seriesGroupOf, seriesLabel } from "../logic/series"
    import { FAMILY_GROUPS, familyColors } from "../logic/families"
    import { ownedKeywordsOf } from "../logic/keywords"
    import { hasActiveFilter } from "../logic/filterState"
    import { createFavoriteList, deleteFavoriteList, favoriteCardCount, favoriteLists, renameFavoriteList } from "../state/favorites.svelte"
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
    let pos = $state({ top: 0, left: 0 })
    let anchor: HTMLButtonElement
    const draftFlags = new SvelteSet<string>()
    const draftNotes = new SvelteSet<NoteStatus>()
    const draftSeries = new SvelteSet<string>()
    const draftKeywords = new SvelteSet<string>()
    const draftFamilies = new SvelteSet<string>()
    let draftKeywordHas = $state(true)
    let draftKeywordMention = $state(true)
    let draftHas = $state(true)
    let draftMention = $state(false)
    const PAIRS = [
        [filterFlags, draftFlags], [filterNotes, draftNotes], [filterSeries, draftSeries],
        [filterKeywords, draftKeywords], [filterFamilies, draftFamilies],
    ] as [SvelteSet<string>, SvelteSet<string>][]
    const detailCount = $derived(filterFlags.size + filterNotes.size + filterSeries.size + filterKeywords.size + filterFamilies.size)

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
        pos = { top: r.bottom + 6, left: Math.max(8, Math.min(r.right - 520, window.innerWidth - 528)) }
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

    const COLORS = [["red", "赤"], ["purple", "紫"], ["green", "緑"], ["white", "白"], ["yellow", "黄"], ["blue", "青"]] as const
    const TYPES = [["spirit", "スピリット"], ["ultimate", "アルティメット"], ["nexus", "ネクサス"], ["magic", "マジック"], ["brave", "ブレイヴ"]] as const
    const COSTS = Array.from({ length: COST_CHIP_MAX + 1 }, (_, i) => i)
    const FLAGS = [["burst", "バーストあり"], ["flash", "フラッシュマジック"]] as const
    const NOTES = [["unimplemented", "未実装"], ["partial", "一部未実装"], ["simplified", "簡略化"]] as const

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
        const sItem = (v: string) => ({ value: v, text: MERGED_SERIES_LABELS[v] ?? (seriesLabel(v) === "" ? v : `${v} ${seriesLabel(v)}`) })
        const all = Array.from(series).sort()
        const seriesGroups: PickerGroup[] = seriesByEra(all).map((g) => ({ heading: g.heading, items: g.series.map((v, i) => ({ ...sItem(v), newLine: v.startsWith("SD") && g.series[i - 1]?.startsWith("BS") === true })) }))
        const keywordGroups: PickerGroup[] = [
            { heading: null, items: Array.from(keywords).sort().map((kw) => ({ value: kw, text: KEYWORDS[kw as Keyword]?.label ?? kw })) },
        ]
        const color = familyColors(cardStore.cards, families)
        const familyGroups: PickerGroup[] = FAMILY_GROUPS.map(([key, label]) => ({
            heading: label,
            items: Array.from(families)
                .filter((f) => color.get(f) === key)
                .sort((a, b) => a.localeCompare(b, "ja"))
                .map((f) => ({ value: f, text: f, cls: key === "multi" ? undefined : `chip-${key}` })),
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
        favorites: filters.favoriteOnly && filters.favoriteList !== "" ? 1 : 0,
    }))

    // 追加先リスト（絞り込み段の選択が追加先も兼ねる。2026-12-20 ユーザー）
    const favTarget = $derived(
        filters.favoriteList === "" || filters.favoriteList === "all"
            ? null
            : favoriteLists.list.find((l) => l.id === filters.favoriteList) ?? null,
    )
    function pickFavoriteList(e: Event) {
        filters.favoriteList = (e.currentTarget as HTMLSelectElement).value
        // 個別リストは「追加先」として選び、リスト外のカードを足せるよう絞らない。
        // 全リストは見るための選択なので絞る。リスト内だけ見たいときは隣の切替で
        filters.favoriteOnly = filters.favoriteList === "all"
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
        void tick().then(() => searchInput?.focus())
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
    <span class="mstatus-text">{hasFilter ? `絞り込み中：${count} / ${cardStore.cards.length} 枚` : `全 ${cardStore.cards.length} 枚（下の「検索・絞込」から探せます）`}{favTarget ? `　☆追加先「${favTarget.name}」` : ""}</span>
</div>

<div class="filters" class:unfolded={searchOpen} style:--vvt="{vvTop}px" style:--vvh={vvHeight !== null ? `${vvHeight}px` : "100dvh"}>
    <div class="sheet-search">
        <input
            type="search"
            class="search-input"
            class:lead={!hasFilter}
            placeholder="名前・効果文で検索（例：破壊、ドロー、激突）"
            bind:this={searchInput}
            bind:value={filters.search}
        />
    </div>
    <p class="guide">{hasFilter ? `絞り込み中：${count} / ${cardStore.cards.length} 枚を表示` : "名前・効果文で検索、または下のチップで絞り込めます"}{favTarget ? `　☆を押すと「${favTarget.name}」に入ります` : ""}</p>
    <div class="sheet-body">
        <div class="row">
            <div class="item fold">
                <span class="label">色</span>
                <div class="chips">
                    {#each COLORS as [c, text] (c)}
                        <button type="button" class="chip chip-{c}" class:active={filterColors.has(c)} onclick={() => flip(filterColors, c)}>{text}</button>
                    {/each}
                    <button type="button" class="chip chip-multi" class:active={filterFlags.has("multicolor")} title="2色以上のカードだけ（色と重ねると、その色を含む混色だけ）" onclick={() => flip(filterFlags, "multicolor")}>混色</button>
                </div>
            </div>
            <div class="item fold">
                <span class="label">タイプ</span>
                <div class="chips">
                    {#each TYPES as [t, text] (t)}
                        <button type="button" class="chip type-{t}" class:active={filterTypes.has(t)} onclick={() => flip(filterTypes, t)}>{text}</button>
                    {/each}
                </div>
            </div>
            <div class="item fold">
                <span class="label">コスト</span>
                <div class="chips">
                    {#each COSTS as n (n)}
                        <button type="button" class="chip cost" class:active={filterCosts.has(n)} onclick={() => flip(filterCosts, n)}>{n === COST_CHIP_MAX ? `${n}以上` : n}</button>
                    {/each}
                </div>
            </div>
            <div class="item fold pc-only">
                <span class="label">特徴</span>
                <div class="chips">
                    {#each FLAGS as [f, text] (f)}
                        <button type="button" class="chip" class:active={filterFlags.has(f)} onclick={() => flip(filterFlags, f)}>{text}</button>
                    {/each}
                </div>
            </div>
        </div>
        <!-- ボタン類は意味ごとの行に分け、PC・スマホで同じ並びにする（幅で折り返し位置が変わると
             配置がばらばらに見える。2026-12-20 ユーザー）。各行は「伸びる主役＋固定幅の脇役」で、
             スマホでは主役が残り幅を取るだけ。行内の高さも揃える -->
        <div class="tools fold">
            <div class="toolrow">
                <select class="sortsel" bind:value={filters.sort} aria-label="並び順">
                    <option value="id">ID順</option>
                    <option value="group">色→タイプ→コスト順</option>
                    <option value="cost-asc">コスト昇順</option>
                    <option value="cost-desc">コスト降順</option>
                </select>
                {@render children?.()}
            </div>
            <!-- お気に入りは毎回使う枠なので、詳しい絞り込みに埋めず常に見える所に置く。
                 選択が追加先も兼ねる：個別リストを選ぶと☆で即追加／解除でき、絞り込みは隣の切替で別に掛ける。
                 「リスト内だけ」は未選択時も場所を保って無効表示にし、選ぶたびにボタンが増減しないようにする。
                 追加先の案内文と表示枚数は上の案内行（スマホは一覧上の1行・決定ボタン）に出ているので、ここには重ねない -->
            <div class="toolrow">
                <select class="favselect" class:used={filters.favoriteList !== ""} value={filters.favoriteList} aria-label="お気に入りの追加先リスト" onchange={pickFavoriteList}>
                    <option value="">★お気に入り：追加先なし</option>
                    <option value="all">★全リストを見る（{favoriteCardCount()}枚）</option>
                    {#each favoriteLists.list as list (list.id)}
                        <option value={list.id}>★追加先：{list.name}（{list.cards.length}枚）</option>
                    {/each}
                </select>
                <button
                    type="button"
                    class="chip favonly"
                    class:active={filters.favoriteOnly}
                    aria-pressed={filters.favoriteOnly}
                    disabled={filters.favoriteList === ""}
                    title={filters.favoriteList === "" ? "追加先リストを選ぶと使えます" : "選んだリストに入っているカードだけを表示"}
                    onclick={() => (filters.favoriteOnly = !filters.favoriteOnly)}
                >リスト内だけ</button>
                <button type="button" class="ghost" title="リストの作成・名前変更・削除" onclick={() => (manageOpen = true)}>リスト管理</button>
            </div>
            <div class="toolrow">
                <button type="button" class="detailbtn" class:used={detailCount > 0} aria-expanded={open} bind:this={anchor} onclick={() => (open ? (open = false) : openPanel())}>
                    詳しい絞り込み{detailCount > 0 ? `（${detailCount}）` : ""}
                </button>
                <button type="button" class="ghost" onclick={reset}>条件クリア</button>
            </div>
        </div>
    </div>
    <div class="sheet-foot">
        <button type="button" class="ghost" onclick={reset}>クリア</button>
        <span class="sp"></span>
        <button type="button" class="ghost" onclick={closeSheet}>閉じる</button>
        <button type="button" class="apply" onclick={closeSheet}>決定（{count}枚）</button>
    </div>
</div>

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="backdrop" onclick={() => (open = false)}></div>
    <div class="win" role="dialog" aria-label="絞り込み" style:--top="{pos.top}px" style:--left="{pos.left}px">
        <div class="winhead"><b>詳しい絞り込み</b><button type="button" class="ghost" aria-label="閉じる" onclick={() => (open = false)}>×</button></div>
        <div class="winbody">
            <section class="sec">
                <h3>特徴</h3>
                <div class="chips">
                    {#each FLAGS as [f, text] (f)}
                        <button type="button" class="chip" class:active={draftFlags.has(f)} onclick={() => flip(draftFlags, f)}>{text}</button>
                    {/each}
                </div>
            </section>
            <section class="sec">
                <h3>注意</h3>
                <div class="chips">
                    {#each NOTES as [n, text] (n)}
                        <button type="button" class="chip note-{n}" class:active={draftNotes.has(n)} onclick={() => flip(draftNotes, n)}>{text}</button>
                    {/each}
                </div>
            </section>
            <FoldPicker label="弾" selected={draftSeries} groups={options.seriesGroups} />
            <FoldPicker label="キーワード" selected={draftKeywords} groups={options.keywordGroups}>
                {#snippet extra()}
                    <div class="chips">
                        <button type="button" class="chip" class:active={draftKeywordHas} onclick={() => (draftKeywordHas = !draftKeywordHas)}>キーワードを持つ</button>
                        <button type="button" class="chip" class:active={draftKeywordMention} onclick={() => (draftKeywordMention = !draftKeywordMention)}>効果で扱う</button>
                    </div>
                {/snippet}
            </FoldPicker>
            <FoldPicker label="系統" selected={draftFamilies} groups={options.familyGroups}>
                {#snippet extra()}
                    <div class="chips">
                        <button type="button" class="chip" class:active={draftHas} onclick={() => (draftHas = !draftHas)}>系統を持つ</button>
                        <button type="button" class="chip" class:active={draftMention} onclick={() => (draftMention = !draftMention)}>効果で扱う</button>
                    </div>
                {/snippet}
            </FoldPicker>
        </div>
        <div class="winfoot">
            <button type="button" class="ghost" onclick={clearDraft}>クリア</button>
            <span class="sp"></span>
            <button type="button" class="ghost" onclick={() => (open = false)}>キャンセル</button>
            <button type="button" class="apply" onclick={apply}>適用</button>
        </div>
    </div>
{/if}

{#if manageOpen}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="backdrop dim" onclick={() => (manageOpen = false)}></div>
    <div class="win manage" role="dialog" aria-label="お気に入りリスト管理">
        <div class="winhead"><b>お気に入りリスト</b><button type="button" class="ghost" aria-label="閉じる" onclick={() => (manageOpen = false)}>×</button></div>
        <div class="winbody">
            {#if favoriteLists.list.length === 0}
                <p class="hint">リストがまだありません。「白 汎用」「紫 汎用」のように作れます。作ったら追加先に選んで、カードの☆を押すだけで入れられます</p>
            {/if}
            {#each favoriteLists.list as list (list.id)}
                <div class="mrow">
                    <span class="mmeta">
                        <span class="mname">★{list.name}</span>
                        <span class="mn">{list.cards.length}枚</span>
                    </span>
                    <button type="button" class="ghost mbtn" onclick={() => renameFavoriteList(list.id, prompt("新しいリスト名を入力してください", list.name)?.trim() ?? "")}>名前</button>
                    <button
                        type="button"
                        class="ghost danger mbtn"
                        onclick={() => {
                            if (!confirm(`リスト「${list.name}」を削除しますか？`)) return
                            if (filters.favoriteList === list.id) { filters.favoriteList = ""; filters.favoriteOnly = false }
                            deleteFavoriteList(list.id)
                        }}
                    >削除</button>
                </div>
            {/each}
            <!-- 新規作成は☆のシート（FavoritePicker）と同じ、リストの並びの最後の破線ボタンに置く。
                 フッターに置くと閉じると並んで詰まって見える（2026-12-20 ユーザー） -->
            <button
                type="button"
                class="mnew"
                onclick={() => {
                    const id = createFavoriteList(prompt("新しいリスト名を入力してください（例：白 汎用）")?.trim() ?? "")
                    if (id !== null) {
                        filters.favoriteList = id
                        filters.favoriteOnly = false
                    }
                }}
            >＋ 新しいリスト</button>
        </div>
        <div class="winfoot">
            <span class="sp"></span>
            <button type="button" class="apply" onclick={() => (manageOpen = false)}>閉じる</button>
        </div>
    </div>
{/if}

<style>
    .filters { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; background: #242838; border-radius: 10px; flex-shrink: 0; }
    .rows { display: flex; flex-direction: column; gap: 6px; }
    .row { display: flex; align-items: center; gap: 6px 20px; flex-wrap: wrap; }
    .item { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; min-width: 0; }
    .label { flex: none; white-space: nowrap; font-size: 12px; color: #b8bdd4; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .chip { background: #2c3044; color: #cdd2e8; border: 1px solid #555; padding: 4px 10px; font-size: 12px; }
    .chip:hover { background: #3a4059; }
    .chip.active { background: #4a6cd4; border-color: #7fa0ff; color: #fff; }
    .chip.active.chip-red { background: #a43a32; border-color: #d4564a; }
    .chip.active.chip-purple { background: #6e34a0; border-color: #9a4ad4; }
    .chip.active.chip-green { background: #2f7a3a; border-color: #4ad45e; }
    .chip.active.chip-white { background: #8a8fa8; border-color: #d8dcef; color: #1a1d2b; }
    .chip.active.chip-yellow { background: #b09a2a; border-color: #e8cf4a; color: #1a1d2b; }
    .chip.active.chip-blue { background: #2f4aa0; border-color: #4a6cd4; }
    /* 段ごとに色で見分けられるようにする（2026-11-24 ユーザー）。押していなくても下線でその色を出し、押すとその色で塗る */
    .chip-red { box-shadow: inset 0 -3px 0 #d4564a; }
    .chip-purple { box-shadow: inset 0 -3px 0 #9a4ad4; }
    .chip-green { box-shadow: inset 0 -3px 0 #4ad45e; }
    .chip-white { box-shadow: inset 0 -3px 0 #d8dcef; }
    .chip-yellow { box-shadow: inset 0 -3px 0 #e8cf4a; }
    .chip-blue { box-shadow: inset 0 -3px 0 #4a8cf0; }
    /* 混色は虹色の下線、押すと紫で塗る（プールの混色グループ見出しと同じ紫） */
    .chip-multi { box-shadow: inset 0 -3px 0 #c490ff; }
    .chip.active.chip-multi { background: linear-gradient(90deg, #a43a32, #6e34a0, #2f4aa0); border-color: #c490ff; }
    /* ボタン類の行（並び順／お気に入り／詳しい絞り込み）。PC・スマホとも同じ3行・同じ順で、
       行内の高さと間隔（8px）を揃える。スマホは高さだけ44pxにし、主役（select・詳しい絞り込み）が残り幅を取る */
    .tools { display: flex; flex-direction: column; gap: 8px; }
    .toolrow { display: flex; gap: 8px; align-items: stretch; }
    .toolrow select, .toolrow button { min-height: 34px; white-space: nowrap; }
    .sortsel { flex: 1 1 160px; max-width: 260px; min-width: 0; }
    .favselect { flex: 1 1 auto; min-width: 0; box-shadow: inset 0 -3px 0 #ffd23e; }
    .favselect.used { border-color: #ffd23e; color: #ffd23e; }
    .chip.favonly { flex: none; padding: 6px 12px; font-size: 13px; }
    .chip.favonly:disabled { opacity: 0.45; cursor: default; }
    .chip.favonly:disabled:hover { background: #2c3044; }
    .backdrop.dim { background: #0008; z-index: 30; }
    .win.manage { z-index: 31; top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(440px, calc(100vw - 24px)); }
    .win.manage .winhead { padding: 14px 16px; }
    .win.manage .winbody { padding: 12px 16px 16px; gap: 10px; }
    .win.manage .winfoot { padding: 12px 16px; }
    .hint { margin: 0; color: #b8bdd4; font-size: 13px; line-height: 1.8; }
    .mrow { display: flex; align-items: center; gap: 10px; padding: 12px; background: #242838; border: 1px solid #3a3d44; border-radius: 8px; }
    .mmeta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .mname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; }
    .mn { color: #b8bdd4; font-size: 12px; }
    .mbtn { flex: none; min-height: 40px; padding: 8px 14px; white-space: nowrap; }
    .mnew { width: 100%; min-height: 48px; padding: 12px; background: transparent; border: 1px dashed #555; color: #cdd2e8; font-size: 14px; }
    .mnew:hover { background: #2c3044; }
    .danger { color: #ff9a9a; }
    /* タイプは統計のタイプ内訳と同じ色 */
    .type-spirit { box-shadow: inset 0 -3px 0 #6ea8ff; }
    .type-brave { box-shadow: inset 0 -3px 0 #f7ce46; }
    .type-nexus { box-shadow: inset 0 -3px 0 #46a758; }
    .type-magic { box-shadow: inset 0 -3px 0 #b18cff; }
    .type-ultimate { box-shadow: inset 0 -3px 0 #e9c46a; }
    .chip.active.type-spirit { background: #3e6fc4; border-color: #6ea8ff; }
    .chip.active.type-brave { background: #b8962a; border-color: #f7ce46; color: #1a1d2b; }
    .chip.active.type-nexus { background: #2f7a3a; border-color: #46a758; }
    .chip.active.type-magic { background: #6e4ab8; border-color: #b18cff; }
    .chip.active.type-ultimate { background: #a37a1f; border-color: #e9c46a; color: #1a1d2b; }
    /* コストは色の付かない段（白で塗る） */
    .chip.active.cost { background: #e8e8e8; border-color: #e8e8e8; color: #111; font-weight: bold; }
    /* 注意はプールの注記バッジと同じ色 */
    .note-unimplemented { box-shadow: inset 0 -3px 0 #d44a4a; }
    .note-partial { box-shadow: inset 0 -3px 0 #d48a4a; }
    .note-simplified { box-shadow: inset 0 -3px 0 #d4c44a; }
    .chip.active.note-unimplemented { background: #d44a4a; border-color: #d44a4a; }
    .chip.active.note-partial { background: #d48a4a; border-color: #d48a4a; }
    .chip.active.note-simplified { background: #d4c44a; border-color: #d4c44a; color: #333; }
    .winbody :global(.sec h3) { border-left: 3px solid #ffd23e; padding-left: 6px; }
    .mstatus { display: none; }
    .sheet-search { display: flex; }
    .search-input { flex: 1 1 160px; min-width: 0; }
    /* 条件が空のときは検索欄を主導線として目立たせる（高さは変えず枠と背景だけ強調） */
    .search-input.lead { border-color: #ffd23e; background: #1c2033; box-shadow: 0 0 0 1px #ffd23e44; }
    .guide { margin: 0; height: 18px; line-height: 18px; font-size: 12px; color: #b8bdd4; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; flex-shrink: 0; }
    .sheet-body { display: flex; flex-direction: column; gap: 8px; }
    .sheet-foot { display: none; }
    .ghost { background: transparent; border: 1px solid #555; color: #cdd2e8; }
    .ghost:hover { background: #2c3044; }
    .detailbtn { flex: 1 1 auto; max-width: 260px; background: #2c3044; border: 1px solid #7fa0ff; color: #cdd2e8; }
    .detailbtn.used { background: #4a6cd4; color: #fff; }
    .backdrop { position: fixed; inset: 0; z-index: 20; }
    .win { position: fixed; z-index: 21; top: var(--top); left: var(--left); width: 520px; max-height: min(70vh, calc(100vh - var(--top) - 8px)); display: flex; flex-direction: column; background: #1f2230; border: 1px solid #555; border-radius: 10px; box-shadow: 0 8px 28px #000a; }
    .winhead { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-bottom: 1px solid #3a3d44; }
    .winbody { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 12px 12px; display: flex; flex-direction: column; gap: 10px; }
    .winbody > :global(.sec:first-child) { border-top: 0; }
    .sec { display: flex; flex-direction: column; gap: 6px; padding-top: 10px; border-top: 1px solid #3a3d44; }
    h3 { margin: 0; font-size: 13px; color: #e8e8f0; }
    .winfoot { display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-top: 1px solid #3a3d44; }
    .sp { flex: 1; }
    .apply { background: #4a6cd4; border: 1px solid #7fa0ff; color: #fff; padding: 4px 18px; }
    @media (max-width: 899px) {
        .mstatus { display: flex; align-items: center; height: 28px; padding: 0 10px; background: #242838; font-size: 12px; color: #b8bdd4; flex-shrink: 0; }
        .mstatus-text { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .filters:not(.unfolded) { display: none; }
        /* スマホの検索・絞り込みは一覧の上に重ね、開閉で一覧位置を揺らさない */
        .filters.unfolded { position: fixed; left: 0; right: 0; top: var(--vvt, 0px); height: var(--vvh, 100dvh); z-index: 15; margin: 0; border-radius: 0; padding: 10px 10px 0; background: #1f2230; }
        .guide { display: none; }
        .sheet-search { flex-shrink: 0; }
        .search-input { min-height: 44px; font-size: 16px; }
        .sheet-body { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 0 10px; }
        .sheet-foot { display: flex; gap: 8px; align-items: center; flex-shrink: 0; padding: 8px 0 calc(8px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid #3a3d44; background: #1f2230; }
        .filters .item.pc-only { display: none; }
        .win { inset: 0; width: auto; max-height: none; border-radius: 0; border: 0; }
        /* リスト管理は全画面にせず、☆のシートと同じ下からのシートにする */
        .win.manage { inset: auto 0 0 0; width: auto; max-height: 80dvh; transform: none; border-radius: 14px 14px 0 0; border: 0; }
        .win.manage .winfoot { padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px)); }
        .mbtn { min-height: 44px; }
        .row { gap: 8px 14px; }
        .chip { min-height: 44px; padding: 8px 12px; font-size: 14px; }
        .chip.cost { min-width: 44px; }
        /* ボタン類の行はPCと同じ並びのまま、高さだけ指で押せる44pxにする。
           主役の最大幅を外して残り幅を取り、脇役は文字幅のまま（潰れて縦書きにならない） */
        .toolrow select, .toolrow button { min-height: 44px; }
        .sortsel, .detailbtn { max-width: none; }
        .chip.favonly { padding: 8px 10px; font-size: 14px; }
        .ghost, .apply { min-height: 44px; }
    }
</style>
