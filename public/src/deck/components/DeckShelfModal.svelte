<script lang="ts">
    // PC用：マイデッキ＆構築済みデッキをグラフィカルなデッキケース一覧で閲覧・読み込み・表紙変更できる棚モーダル
    import type { CardData, Color } from "../../../../server/src/type"
    import { COLOR_LABELS } from "../../../../data/constants"
    import { cardImageSrcset, cardImageUrl } from "../../cardArt"
    import { cardOf, deck, deckCards, replaceDeck } from "../state/deck.svelte"
    import { recipes } from "../state/recipes.svelte"
    import { coverEpoch, deckCoverOf, deleteSaved, duplicateSaved, loadSaved, renameSaved, saved, updateDeckCover, type SavedDeck } from "../state/savedDecks.svelte"
    import { parseStarterLabel, summarizeDeck, SYMBOL_IMG, type DeckVisualSummary } from "../../ui/deckVisuals"
    import { deckEraIndex, groupByEra } from "../../../../shared/deckEra"
    import { cardName, tr, trText } from "../../../../shared/i18n"

    let { open = false, initialTab = "starter", onclose }: { open: boolean; initialTab?: "custom" | "starter"; onclose: () => void } = $props()

    type ShelfTab = "custom" | "starter"
    let tab = $state<ShelfTab>("starter")
    let colorFilter = $state<Color | null>(null)
    let query = $state("")
    let coverTarget = $state<SavedDeck | null>(null)
    let failedArt = $state<Record<string, boolean>>({})

    const COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

    $effect(() => {
        if (open) {
            tab = initialTab
            coverTarget = null
        }
    })

    function typeMeta(s: DeckVisualSummary): string {
        const parts: string[] = []
        if (s.types.spirit > 0) parts.push(tr`スピ ${s.types.spirit}`)
        if (s.types.ultimate > 0) parts.push(tr`アル ${s.types.ultimate}`)
        if (s.types.brave > 0) parts.push(tr`ブレ ${s.types.brave}`)
        if (s.types.nexus > 0) parts.push(tr`ネク ${s.types.nexus}`)
        if (s.types.magic > 0) parts.push(tr`マジ ${s.types.magic}`)
        return parts.join(" / ")
    }

    // size：パッケージ（deck-case-art）は幅いっぱいに切り抜いて出すので lg、カバー選びの小さい札は md
    function artFor(cardId: string | undefined, size: "md" | "lg" = "md"): string | null {
        if (!cardId) return null
        const url = cardImageUrl(cardId, size)
        if (!url || failedArt[url]) return null
        return url
    }

    const customItems = $derived.by(() => {
        void coverEpoch.n
        const q = query.trim().toLowerCase()
        return saved.list
            .map((d) => ({
                deck: d,
                eraIndex: deckEraIndex(d.cards),
                summary: summarizeDeck(d.cards, cardOf, deckCoverOf(d.name)),
            }))
            .filter(({ deck: d, summary }) => {
                if (colorFilter && !summary.colors.some((s) => s.color === colorFilter && s.pct >= 15)) return false
                if (q && !`${d.name} ${summary.aceCard?.name ?? ""} ${summary.aceCard ? cardName(summary.aceCard) : ""}`.toLowerCase().includes(q)) return false
                return true
            })
    })

    const starterItems = $derived.by(() => {
        const q = query.trim().toLowerCase()
        return [...recipes.list]
            .sort((a, b) => a.key.localeCompare(b.key))
            .map((r) => {
                const parsed = parseStarterLabel(r.key, r.label)
                return {
                    recipe: r,
                    code: parsed.code,
                    title: parsed.title,
                    eraIndex: deckEraIndex(r.cards),
                    summary: { ...summarizeDeck(r.cards, cardOf, r.cover), isManualCover: false },
                }
            })
            .filter(({ code, title, summary }) => {
                if (colorFilter && !summary.colors.some((s) => s.color === colorFilter && s.pct >= 15)) return false
                if (q && !`${code} ${title} ${summary.aceCard?.name ?? ""} ${summary.aceCard ? cardName(summary.aceCard) : ""}`.toLowerCase().includes(q)) return false
                return true
            })
    })

    const coverCards = $derived.by(() => {
        if (!coverTarget) return [] as { card: CardData; count: number }[]
        return Object.entries(coverTarget.cards)
            .filter(([, n]) => n > 0)
            .map(([id, count]) => ({ card: cardOf(id), count }))
            .filter((x): x is { card: CardData; count: number } => x.card !== undefined)
            .sort((a, b) => b.card.cost - a.card.cost || a.card.cardId.localeCompare(b.card.cardId))
    })

    function pickCustom(name: string): void {
        loadSaved(name)
        onclose()
    }

    function pickStarter(title: string, cards: Record<string, number>): void {
        if (deckCards.size > 0 && !confirm(tr`編集中のデッキを破棄して構築済みデッキを読み込みますか？`)) return
        replaceDeck(cards, title)
        onclose()
    }
</script>

<svelte:window onkeydown={(e) => {
    if (!open || e.key !== "Escape") return
    if (coverTarget) coverTarget = null
    else onclose()
}} />

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div id="pc-deck-picker-backdrop" onclick={(e) => e.target === e.currentTarget && onclose()}>
        <div id="pc-deck-picker-modal" role="dialog" aria-modal="true" aria-label={tr`デッキ棚`}>
            {#if coverTarget}
                {@const target = coverTarget}
                {@const currentCover = deckCoverOf(target.name)}
                <div class="dp-head">
                    <div class="dp-title">{tr`表紙カードを選ぶ：${target.name}`}</div>
                    <div class="dp-head-actions">
                        <button type="button" class="deck-btn-normal dp-btn" onclick={() => { updateDeckCover(target.name, null); coverTarget = null }}>{tr`自動選出に戻す`}</button>
                        <button type="button" class="deck-btn-normal dp-btn" onclick={() => (coverTarget = null)}>{tr`一覧に戻る`}</button>
                    </div>
                </div>
                <div class="dp-cover-grid">
                    {#each coverCards as item (item.card.cardId)}
                        {@const imgUrl = artFor(item.card.cardId)}
                        <button
                            type="button"
                            class="dp-cover-tile"
                            class:has-art={imgUrl !== null}
                            class:selected={currentCover === item.card.cardId}
                            style:--dc-main="var(--c-{item.card.colors[0]})"
                            onclick={() => { updateDeckCover(target.name, item.card.cardId); coverTarget = null }}
                        >
                            {#if imgUrl}
                                <img src={imgUrl} srcset={cardImageSrcset(item.card.cardId) ?? undefined} alt={cardName(item.card)} loading="lazy" onerror={() => (failedArt = { ...failedArt, [imgUrl]: true })} />
                            {/if}
                            <div class="dp-cover-label">{tr`${cardName(item.card)}（×${item.count}）`}</div>
                        </button>
                    {/each}
                </div>
            {:else}
                <div class="dp-head">
                    <div class="dp-title">{tr`デッキ棚（マイデッキ・構築済み）`}</div>
                    <button type="button" class="deck-btn-normal dp-close" onclick={onclose}>{tr`閉じる`}</button>
                </div>

                <div class="dp-tools">
                    <div class="dp-tabs">
                        <button type="button" class="deck-btn-chip dp-tab" class:active={tab === "custom"} aria-pressed={tab === "custom"} onclick={() => (tab = "custom")}>
                            {tr`マイデッキ（${saved.list.length}）`}
                        </button>
                        <button type="button" class="deck-btn-chip dp-tab" class:active={tab === "starter"} aria-pressed={tab === "starter"} onclick={() => (tab = "starter")}>
                            {tr`構築済みデッキ（${recipes.list.length}）`}
                        </button>
                    </div>
                    <div class="dp-colors">
                        {#each COLORS as c (c)}
                            <button
                                type="button"
                                class="deck-btn-chip dp-color chip-{c}"
                                class:active={colorFilter === c}
                                aria-pressed={colorFilter === c}
                                onclick={() => (colorFilter = colorFilter === c ? null : c)}
                            >{trText(COLOR_LABELS[c])}</button>
                        {/each}
                    </div>
                    <input type="search" class="dp-search" placeholder={tr`デッキ名・切り札で検索`} bind:value={query} />
                </div>

                <div class="dp-grid-wrap">
                    {#if tab === "custom"}
                        {#if customItems.length === 0}
                            <div class="dp-empty">
                                {saved.list.length === 0 ? tr`保存済みのマイデッキはまだありません。「ブラウザに保存」で登録できます。` : tr`条件に合うマイデッキが見つかりません。`}
                            </div>
                        {:else}
                            {#each groupByEra(customItems, (it) => it.eraIndex) as group (group.heading)}
                            <div class="dp-era-heading">{tr`${trText(group.heading)}（${group.items.length}）`}</div>
                            <div class="dp-grid">
                                {#each group.items as { deck: d, eraIndex, summary } (d.name)}
                                    {@const imgUrl = artFor(summary.aceCard?.cardId, "lg")}
                                    <div class="deck-case" class:is-selected={deck.name.trim() === d.name} class:is-invalid={!summary.valid}>
                                        <button type="button" class="deck-case-select" onclick={() => pickCustom(d.name)}>
                                            <div
                                                class="deck-case-cover"
                                                class:has-art={imgUrl !== null}
                                                style:--dc-main="var(--c-{summary.primaryColor})"
                                                style:--dc-sub="var(--c-{summary.secondaryColor})"
                                            >
                                                {#if imgUrl}
                                                    <img class="deck-case-art" src={imgUrl} alt="" loading="lazy" onerror={() => (failedArt = { ...failedArt, [imgUrl]: true })} />
                                                {/if}
                                                <div class="deck-case-top">
                                                    <span class="deck-case-code custom">{tr`マイデッキ`}</span>
                                                    <span class="deck-case-count" class:invalid={!summary.valid}>
                                                        {summary.valid ? tr`${summary.total}枚` : tr`${summary.total}枚（不足）`}
                                                    </span>
                                                </div>
                                                <div class="deck-case-symbols">
                                                    {#each summary.colors.slice(0, 3) as slice (slice.color)}
                                                        <img src={SYMBOL_IMG[slice.color]} alt={trText(COLOR_LABELS[slice.color])} title="{trText(COLOR_LABELS[slice.color])} {slice.pct}%" />
                                                    {/each}
                                                </div>
                                                {#if summary.aceCard}
                                                    <div class="deck-case-ace">
                                                        <span class="deck-case-ace-tag">{summary.isManualCover ? tr`表紙` : tr`切り札`}</span>
                                                        <span class="deck-case-ace-name">{cardName(summary.aceCard)}</span>
                                                    </div>
                                                {/if}
                                            </div>
                                            <div class="deck-case-cbar">
                                                {#each summary.colors as s (s.color)}
                                                    <span style:flex={s.count} style:background="var(--c-{s.color})" title={tr`${trText(COLOR_LABELS[s.color])} ${s.count}枚`}></span>
                                                {/each}
                                            </div>
                                            <div class="deck-case-info">
                                                <div class="deck-case-title">{d.name}</div>
                                                <div class="deck-case-meta">{typeMeta(summary)}</div>
                                            </div>
                                        </button>
                                        <div class="deck-case-foot">
                                            <button type="button" class="deck-btn-normal deck-case-subbtn" onclick={() => (coverTarget = d)}>{tr`表紙変更`}</button>
                                            <button type="button" class="deck-btn-normal deck-case-subbtn" onclick={() => duplicateSaved(d)}>{tr`複製`}</button>
                                            <button type="button" class="deck-btn-normal deck-case-subbtn" onclick={() => renameSaved(d.name, prompt(tr`新しいデッキ名を入力してください`, d.name)?.trim() ?? "")}>{tr`名前`}</button>
                                            <button type="button" class="deck-btn-normal deck-case-subbtn danger" onclick={() => confirm(tr`「${d.name}」を削除しますか？`) && deleteSaved(d.name)}>{tr`削除`}</button>
                                        </div>
                                    </div>
                                {/each}
                            </div>
                            {/each}
                        {/if}
                    {:else}
                        {#if starterItems.length === 0}
                            <div class="dp-empty">{tr`条件に合う構築済みデッキが見つかりません。`}</div>
                        {:else}
                            {#each groupByEra(starterItems, (it) => it.eraIndex) as group (group.heading)}
                            <div class="dp-era-heading">{tr`${trText(group.heading)}（${group.items.length}）`}</div>
                            <div class="dp-grid">
                                {#each group.items as { recipe, code, title, eraIndex, summary } (recipe.key)}
                                    {@const imgUrl = artFor(summary.aceCard?.cardId, "lg")}
                                    <div class="deck-case">
                                        <button type="button" class="deck-case-select" onclick={() => pickStarter(title, recipe.cards)}>
                                            <div
                                                class="deck-case-cover"
                                                class:has-art={imgUrl !== null}
                                                style:--dc-main="var(--c-{summary.primaryColor})"
                                                style:--dc-sub="var(--c-{summary.secondaryColor})"
                                            >
                                                {#if imgUrl}
                                                    <img class="deck-case-art" src={imgUrl} alt="" loading="lazy" onerror={() => (failedArt = { ...failedArt, [imgUrl]: true })} />
                                                {/if}
                                                <div class="deck-case-top">
                                                    <span class="deck-case-code starter">{code}</span>
                                                    <span class="deck-case-count">{tr`${summary.total}枚`}</span>
                                                </div>
                                                <div class="deck-case-symbols">
                                                    {#each summary.colors.slice(0, 3) as slice (slice.color)}
                                                        <img src={SYMBOL_IMG[slice.color]} alt={trText(COLOR_LABELS[slice.color])} title="{trText(COLOR_LABELS[slice.color])} {slice.pct}%" />
                                                    {/each}
                                                </div>
                                                {#if summary.aceCard}
                                                    <div class="deck-case-ace">
                                                        <span class="deck-case-ace-tag">{tr`切り札`}</span>
                                                        <span class="deck-case-ace-name">{cardName(summary.aceCard)}</span>
                                                    </div>
                                                {/if}
                                            </div>
                                            <div class="deck-case-cbar">
                                                {#each summary.colors as s (s.color)}
                                                    <span style:flex={s.count} style:background="var(--c-{s.color})" title={tr`${trText(COLOR_LABELS[s.color])} ${s.count}枚`}></span>
                                                {/each}
                                            </div>
                                            <div class="deck-case-info">
                                                <div class="deck-case-title">{title}</div>
                                                <div class="deck-case-meta">{typeMeta(summary)}</div>
                                            </div>
                                        </button>
                                    </div>
                                {/each}
                            </div>
                            {/each}
                        {/if}
                    {/if}
                </div>
            {/if}
        </div>
    </div>
{/if}
