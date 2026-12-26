<script lang="ts">
    // カードプールのルールを作る／直すダイアログ（docs/design/CARD_POOL_UI.md §2）
    import { SvelteSet } from "svelte/reactivity"
    import { ERAS, eraIndexOfCardId } from "../../../../shared/deckEra"
    import { cardSetKey, type CardPoolRule } from "../../../../shared/rules/cardPool"
    import { eraHasBanlist, type Regulation } from "../../../../shared/rules/regulation"
    import { cardName, tr, trText } from "../../../../shared/i18n"
    import { seriesByEra } from "../logic/series"
    import { CARD_POOL_LINK_LIMITS, encodeCardPoolRuleLink } from "../logic/cardPoolLink"
    import { cardStore } from "../state/cards.svelte"
    import { copyTextToClipboard } from "../state/deckLink.svelte"
    import { showToast } from "../state/toast.svelte"
    import { deleteCustomRule, saveCustomRule, type RuleModalMode } from "../state/buildEra.svelte"

    type CardLimitMode = "banned" | "limit1" | "limit2"
    interface CardEntry {
        name: string
        mode: CardLimitMode
    }

    let {
        open = false,
        mode = { kind: "create" },
        onclose,
    }: {
        open: boolean
        mode: RuleModalMode
        onclose: () => void
    } = $props()

    const headingText = $derived(
        mode.kind === "edit" ? tr`ルールを直す` : mode.kind === "import" ? tr`ルールを追加` : tr`ルールを作る`,
    )

    let name = $state("")
    let eraFrom = $state<number | null>(null)
    let eraTo = $state<number | null>(null)
    let useBanlist = $state(false)
    let setsMode = $state<"all" | "pick">("all")
    const pickedSets = new SvelteSet<string>()
    let cardQuery = $state("")
    let entries = $state<CardEntry[]>([])

    // 開くたびに編集・追加対象（または空）から下書きを初期化する
    $effect(() => {
        if (!open) return
        cardQuery = ""
        pickedSets.clear()
        const initial = mode.kind === "edit" ? mode.target : mode.kind === "import" ? mode.draft : null
        if (initial) {
            name = initial.name
            eraFrom = initial.rule.regulation.from
            eraTo = initial.rule.regulation.to
            useBanlist = initial.rule.regulation.banlist
            if (initial.rule.sets === null) {
                setsMode = "all"
            } else {
                setsMode = "pick"
                for (const s of initial.rule.sets) pickedSets.add(s)
            }
            const next: CardEntry[] = []
            for (const n of initial.rule.banned) next.push({ name: n, mode: "banned" })
            for (const l of initial.rule.limits) {
                if (!next.some((e) => e.name === l.name)) {
                    next.push({ name: l.name, mode: l.max === 1 ? "limit1" : "limit2" })
                }
            }
            entries = next
        } else {
            name = ""
            eraFrom = null
            eraTo = null
            useBanlist = false
            setsMode = "all"
            entries = []
        }
    })

    const canBanlist = $derived(eraTo !== null && eraHasBanlist(eraTo))

    function onChangeFrom(value: string): void {
        const next = value === "" ? null : Number(value)
        if (next !== null && eraTo !== null && next > eraTo) return
        eraFrom = next
    }

    function onChangeTo(value: string): void {
        const next = value === "" ? null : Number(value)
        if (next !== null && eraFrom !== null && next < eraFrom) return
        eraTo = next
        if (next === null || !eraHasBanlist(next)) useBanlist = false
    }

    // 上で選んだ時代に属する商品の一覧
    const availableSetGroups = $derived.by(() => {
        const setKeys = new Set<string>()
        for (const c of cardStore.cards) {
            if (eraFrom !== null || eraTo !== null) {
                const idx = eraIndexOfCardId(c.cardId)
                if (idx === null) continue
                if (eraFrom !== null && idx < eraFrom) continue
                if (eraTo !== null && idx > eraTo) continue
            }
            setKeys.add(cardSetKey(c.cardId))
        }
        return seriesByEra(Array.from(setKeys))
    })

    const availableSetKeySet = $derived(new Set(availableSetGroups.flatMap((g) => g.items.map((it) => it.value))))
    const pickedVisibleCount = $derived.by(() => {
        let n = 0
        for (const s of pickedSets) if (availableSetKeySet.has(s)) n++
        return n
    })

    function toggleSet(key: string): void {
        if (pickedSets.has(key)) pickedSets.delete(key)
        else pickedSets.add(key)
    }

    function normalizeText(s: string): string {
        return s.normalize("NFKC").toLowerCase()
    }

    // 重複を除いたカード名の一覧（検索候補用）
    const uniqueCardNames = $derived.by(() => {
        const map = new Map<string, string>()
        for (const c of cardStore.cards) {
            if (!map.has(c.name)) map.set(c.name, cardName(c))
        }
        return Array.from(map.entries()).map(([raw, display]) => ({
            raw,
            display,
            norm: normalizeText(`${raw} ${display}`),
        }))
    })

    const addedNames = $derived(new Set(entries.map((e) => e.name)))

    const searchHits = $derived.by(() => {
        const q = normalizeText(cardQuery.trim())
        if (q === "") return []
        const hits: { raw: string; display: string }[] = []
        for (const item of uniqueCardNames) {
            if (addedNames.has(item.raw)) continue
            if (item.norm.includes(q)) {
                hits.push({ raw: item.raw, display: item.display })
                if (hits.length >= 8) break
            }
        }
        return hits
    })

    function addCard(rawName: string): void {
        if (addedNames.has(rawName)) return
        entries = [...entries, { name: rawName, mode: "banned" }]
        cardQuery = ""
    }

    function setEntryMode(rawName: string, mode: CardLimitMode): void {
        entries = entries.map((e) => (e.name === rawName ? { ...e, mode } : e))
    }

    function removeEntry(rawName: string): void {
        entries = entries.filter((e) => e.name !== rawName)
    }

    function displayNameOf(rawName: string): string {
        return uniqueCardNames.find((x) => x.raw === rawName)?.display ?? rawName
    }

    const saveDisabled = $derived(setsMode === "pick" && pickedVisibleCount === 0)

    function buildDraftRule(): CardPoolRule {
        const regulation: Regulation = eraTo === null
            ? { from: eraFrom, to: null, banlist: false }
            : { from: eraFrom, to: eraTo, banlist: canBanlist && useBanlist }
        const chosenSets = setsMode === "pick"
            ? Array.from(pickedSets).filter((s) => availableSetKeySet.has(s))
            : null
        return {
            regulation,
            sets: chosenSets && chosenSets.length > 0 ? chosenSets : null,
            banned: entries.filter((e) => e.mode === "banned").map((e) => e.name),
            limits: entries
                .filter((e): e is { name: string; mode: "limit1" | "limit2" } => e.mode !== "banned")
                .map((e) => ({ name: e.name, max: e.mode === "limit1" ? 1 : 2 })),
        }
    }

    function handleSave(): void {
        if (saveDisabled) return
        saveCustomRule(name, buildDraftRule(), mode.kind === "edit" ? mode.target.id : undefined)
        onclose()
    }

    async function handleShare(): Promise<void> {
        if (saveDisabled) return
        const shareName = name.trim() || tr`自分のルール`
        const payload = await encodeCardPoolRuleLink(shareName, buildDraftRule())
        const url = `${location.origin}${location.pathname}#r=${payload}`
        if (await copyTextToClipboard(url)) {
            showToast(tr`ルールのリンクをコピーしました`)
        } else {
            showToast(tr`コピーできませんでした`)
        }
    }

    function handleDelete(): void {
        if (mode.kind !== "edit") return
        if (!confirm(tr`ルール「${mode.target.name}」を消しますか？`)) return
        deleteCustomRule(mode.target.id)
        onclose()
    }
</script>

<svelte:window onkeydown={(e) => {
    if (open && e.key === "Escape") onclose()
}} />

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="backdrop" onclick={onclose}></div>
    <div class="win" role="dialog" aria-modal="true" aria-label={headingText}>
        <div class="winhead">
            <b>{headingText}</b>
        </div>
        <div class="winbody">
            <!-- 1. 名前 -->
            <section class="sec">
                <label class="sec-label" for="pool-rule-name">{tr`名前`}</label>
                <input id="pool-rule-name" type="text" class="name-input" maxlength={CARD_POOL_LINK_LIMITS.maxNameLength} placeholder={tr`自分のルール`} bind:value={name} />
            </section>

            <!-- 2. 使える時代 -->
            <section class="sec">
                <div class="sec-label">{tr`使える時代`}</div>
                <div class="era-row">
                    <label class="era-field">
                        <span class="sublabel">{tr`この時代から`}</span>
                        <select value={eraFrom === null ? "" : String(eraFrom)} onchange={(e) => onChangeFrom(e.currentTarget.value)}>
                            <option value="">{tr`指定なし`}</option>
                            {#each ERAS as era, i (era.heading)}
                                <option value={String(i)} disabled={eraTo !== null && i > eraTo}>{trText(era.heading)}</option>
                            {/each}
                        </select>
                    </label>
                    <label class="era-field">
                        <span class="sublabel">{tr`この時代まで`}</span>
                        <select value={eraTo === null ? "" : String(eraTo)} onchange={(e) => onChangeTo(e.currentTarget.value)}>
                            <option value="">{tr`指定なし`}</option>
                            {#each ERAS as era, i (era.heading)}
                                <option value={String(i)} disabled={eraFrom !== null && i < eraFrom}>{trText(era.heading)}</option>
                            {/each}
                        </select>
                    </label>
                    <label class="era-field">
                        <span class="sublabel">{tr`禁止・制限を使う`}</span>
                        <select
                            value={canBanlist && useBanlist ? "1" : "0"}
                            disabled={!canBanlist}
                            onchange={(e) => (useBanlist = e.currentTarget.value === "1")}
                        >
                            <option value="0">{tr`なし`}</option>
                            <option value="1">{eraTo !== null ? tr`あり（${trText(ERAS[eraTo]?.heading ?? "")}）` : tr`あり`}</option>
                        </select>
                    </label>
                </div>
            </section>

            <!-- 3. 使える商品 -->
            <section class="sec">
                <div class="sec-label">{tr`使える商品`}</div>
                <div class="mode-row">
                    <button
                        type="button"
                        class="deck-btn-chip chip"
                        class:active={setsMode === "all"}
                        aria-pressed={setsMode === "all"}
                        onclick={() => (setsMode = "all")}
                    >{tr`すべて`}</button>
                    <button
                        type="button"
                        class="deck-btn-chip chip"
                        class:active={setsMode === "pick"}
                        aria-pressed={setsMode === "pick"}
                        onclick={() => (setsMode = "pick")}
                    >{tr`選ぶ`}</button>
                    {#if setsMode === "pick"}
                        <span class="pick-count">{tr`${pickedVisibleCount}件選択中`}</span>
                    {/if}
                </div>
                {#if setsMode === "pick"}
                    <div class="sets-list">
                        {#each availableSetGroups as group (group.heading)}
                            <div class="set-group">
                                <div class="set-heading">{trText(group.heading)}</div>
                                <div class="set-chips">
                                    {#each group.items as item, i (item.value)}
                                        {#if item.row !== group.items[i - 1]?.row}
                                            <span class="set-row-label">{trText(item.row)}</span>
                                        {/if}
                                        <button
                                            type="button"
                                            class="deck-btn-chip chip set-chip"
                                            class:active={pickedSets.has(item.value)}
                                            aria-pressed={pickedSets.has(item.value)}
                                            onclick={() => toggleSet(item.value)}
                                        >{item.text}</button>
                                    {/each}
                                </div>
                            </div>
                        {/each}
                    </div>
                {/if}
            </section>

            <!-- 4. 禁止・制限するカード -->
            <section class="sec">
                <div class="sec-label">{tr`禁止・制限するカード`}{#if entries.length > 0}<span class="count-badge">{tr`（${entries.length}件）`}</span>{/if}</div>
                <input
                    type="search"
                    class="card-search"
                    placeholder={tr`カード名で検索して追加`}
                    bind:value={cardQuery}
                />
                {#if searchHits.length > 0}
                    <div class="hits" role="listbox" aria-label={tr`検索候補`}>
                        {#each searchHits as hit (hit.raw)}
                            <button type="button" class="hit-btn" onclick={() => addCard(hit.raw)}>
                                <span class="hit-name">{hit.display}</span>
                                <span class="hit-add">{tr`＋追加`}</span>
                            </button>
                        {/each}
                    </div>
                {/if}
                {#if entries.length > 0}
                    <div class="entry-list">
                        {#each entries as entry (entry.name)}
                            <div class="entry-row">
                                <span class="entry-name" title={displayNameOf(entry.name)}>{displayNameOf(entry.name)}</span>
                                <select
                                    class="entry-mode"
                                    aria-label={tr`${displayNameOf(entry.name)}の制限`}
                                    value={entry.mode}
                                    onchange={(e) => setEntryMode(entry.name, e.currentTarget.value as CardLimitMode)}
                                >
                                    <option value="banned">{tr`禁止`}</option>
                                    <option value="limit1">{tr`1枚まで`}</option>
                                    <option value="limit2">{tr`2枚まで`}</option>
                                </select>
                                <button
                                    type="button"
                                    class="deck-btn-normal ghost entry-del"
                                    aria-label={tr`${displayNameOf(entry.name)}を外す`}
                                    onclick={() => removeEntry(entry.name)}
                                >×</button>
                            </div>
                        {/each}
                    </div>
                {/if}
            </section>
        </div>
        <div class="winfoot">
            {#if mode.kind === "edit"}
                <button type="button" class="deck-btn-normal ghost danger foot-btn" onclick={handleDelete}>{tr`消す`}</button>
                <button type="button" class="deck-btn-normal ghost foot-btn" disabled={saveDisabled} onclick={handleShare}>{tr`共有`}</button>
            {/if}
            <span class="sp"></span>
            <button type="button" class="deck-btn-normal ghost foot-btn" onclick={onclose}>{tr`やめる`}</button>
            <button type="button" class="deck-btn-primary apply foot-btn" disabled={saveDisabled} title={saveDisabled ? tr`使える商品を1つ以上選んでください` : ""} onclick={handleSave}>{tr`保存`}</button>
        </div>
    </div>
{/if}

<style>
    .backdrop { position: fixed; inset: 0; z-index: 30; background: #0008; }
    .win {
        position: fixed;
        z-index: 31;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: min(560px, calc(100vw - 24px));
        max-height: min(86vh, 760px);
        display: flex;
        flex-direction: column;
        background: #1f2230;
        border: 1px solid #555;
        border-radius: 10px;
        box-shadow: 0 8px 28px #000a;
    }
    .winhead {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        padding: 12px 16px;
        border-bottom: 1px solid #3a3d44;
        font-size: 15px;
    }
    .winbody {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px 16px 16px;
        display: flex;
        flex-direction: column;
        gap: 14px;
    }
    .sec {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-top: 10px;
        border-top: 1px solid #3a3d44;
        min-width: 0;
    }
    .sec:first-child { padding-top: 0; border-top: 0; }
    .sec-label { font-size: 13px; font-weight: 700; color: #e8e8f0; border-left: 3px solid var(--t-gold, #ffd968); padding-left: 8px; }
    .count-badge { color: var(--t-gold, #ffd968); font-weight: 700; }
    .name-input { width: min(320px, 100%); height: var(--db-btn-h); box-sizing: border-box; }
    .era-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
    .era-field { display: flex; flex-direction: column; gap: 4px; max-width: 100%; }
    .era-field select { width: auto; max-width: 100%; height: var(--db-btn-h); }
    .sublabel { font-size: 12px; color: #b8bdd4; white-space: nowrap; }
    .mode-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .chip { white-space: nowrap; }
    .pick-count { font-size: 12px; color: var(--t-gold, #ffd968); white-space: nowrap; }
    .sets-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 8px;
        background: #171a26;
        border: 1px solid #3a3d44;
        border-radius: 8px;
        min-width: 0;
    }
    .set-group { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .set-heading { font-size: 12px; font-weight: 700; color: #d8ddf0; }
    .set-chips { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
    .set-row-label { flex-basis: 100%; margin-top: 2px; font-size: 11px; color: #b8bdd4; }
    .set-chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .card-search { width: min(360px, 100%); height: var(--db-btn-h); box-sizing: border-box; }
    .hits {
        display: flex;
        flex-direction: column;
        border: 1px solid #3a3d44;
        border-radius: 6px;
        background: #171a26;
        overflow: hidden;
    }
    .hit-btn {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        padding: 8px 10px;
        border: 0;
        border-top: 1px solid #2c3040;
        background: transparent;
        color: #e8e8f0;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .hit-btn:first-child { border-top: 0; }
    .hit-btn:hover { background: #2a2f44; }
    .hit-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hit-add { flex: none; color: var(--t-gold, #ffd968); font-size: 12px; white-space: nowrap; }
    .entry-list { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .entry-row {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 8px;
        background: #242838;
        border: 1px solid #3a3d44;
        border-radius: 6px;
        min-width: 0;
    }
    .entry-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
    .entry-mode { flex: none; width: auto; height: var(--db-btn-h); }
    .entry-del { flex: none; min-width: 32px; height: var(--db-btn-h); padding: 0 8px; white-space: nowrap; }
    .winfoot {
        flex-shrink: 0;
        display: flex;
        gap: 8px;
        align-items: center;
        padding: 10px 16px;
        border-top: 1px solid #3a3d44;
        background: #1f2230;
        border-radius: 0 0 10px 10px;
    }
    .sp { flex: 1; }
    .foot-btn { white-space: nowrap; }
    .apply { padding: 0 18px; }
    .danger { color: var(--t-crimson-text, #ff9a9a); }
    @media (max-width: 899px) {
        .win {
            inset: 0;
            top: 0;
            left: 0;
            transform: none;
            width: auto;
            max-width: none;
            max-height: none;
            height: 100dvh;
            border: 0;
            border-radius: 0;
        }
        .name-input, .card-search { width: 100%; min-height: 44px; font-size: 16px; }
        .era-field select, .entry-mode { min-height: 40px; font-size: 14px; }
        .chip { min-height: 36px; padding: 0 12px; font-size: 14px; }
        .hit-btn { min-height: 44px; font-size: 14px; }
        .entry-del { min-width: 40px; min-height: 40px; }
        .winfoot {
            gap: 6px;
            padding: 10px 8px calc(10px + env(safe-area-inset-bottom, 0px));
            border-radius: 0;
        }
        .foot-btn { min-height: 44px; padding: 0 10px; font-size: 13px; }
        .apply { padding: 0 14px; }
    }
</style>
