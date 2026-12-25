<script lang="ts">
    // デッキの共有メニュー（#943）。「共有」ボタンからだけ開く
    // コピーしたらトーストだけ（コードは画面に出さない）。クリップボードに書けなかったときだけリンクを出して手で選べるようにする
    // 読み込みはすべて棚への追加（上書きしない）
    import { deck, deckCards } from "../state/deck.svelte"
    import { saved } from "../state/savedDecks.svelte"
    import { showToast } from "../state/toast.svelte"
    import { encodeDeckString, extractDeckLinkPayload } from "../logic/deckLink"
    import { copyTextToClipboard, deckLinkUrl, importFromDeckLinkText, linkImportResult } from "../state/deckLink.svelte"
    import { copyDeckImageToClipboard, downloadDeckImage, fetchDeckImageBlob } from "../state/deckImage.svelte"
    import { tr } from "../../../../shared/i18n"
    import { SvelteSet } from "svelte/reactivity"

    let { open = false, onclose }: { open: boolean; onclose: () => void } = $props()

    // クリップボードへ書けなかったときに手でコピーしてもらうためのリンク表示
    let manualLink = $state("")
    // 画像生成中の連打防止と、クリップボード非対応／失敗時のフォールバック表示
    let imageBusy = $state(false)
    let fallbackBlob = $state<Blob | null>(null)
    let fallbackName = $state("")
    const fallbackImageUrl = $derived(fallbackBlob ? URL.createObjectURL(fallbackBlob) : "")
    $effect(() => {
        const url = fallbackImageUrl
        return () => {
            if (url) URL.revokeObjectURL(url)
        }
    })
    // 送るデッキの選択（既定は全部）。メニューを開くたびに棚の内容で初期化する
    let showPicker = $state(false)
    const picked = new SvelteSet<string>()
    // 「コードから読み込む」は押したときだけ貼り付け欄を出す
    let showPaste = $state(false)
    let pasteText = $state("")
    let pasteFailure = $state("")
    let canShare = $state(false)

    function clearFallbackImage(): void {
        fallbackBlob = null
        fallbackName = ""
    }

    $effect(() => {
        if (!open) {
            clearFallbackImage()
            return
        }
        showPicker = false
        showPaste = false
        pasteText = ""
        pasteFailure = ""
        manualLink = ""
        clearFallbackImage()
        picked.clear()
        for (const d of saved.list) picked.add(d.name)
        canShare = typeof navigator.share === "function"
    })

    async function copyLink(url: string): Promise<void> {
        if (await copyTextToClipboard(url)) {
            manualLink = ""
            showToast(tr`コピーしました`)
        } else {
            manualLink = url
            showToast(tr`コピーできませんでした。下のリンクを選択してコピーしてください`)
        }
    }

    // 編集中のデッキ1つをリンクにしてコピーする（#d=）
    async function copyDeckLink(): Promise<void> {
        if (deckCards.size === 0) return showToast(tr`デッキが空です`)
        const name = deck.name.trim() || "無題のデッキ"
        const payload = await encodeDeckString([{ name, cards: Object.fromEntries(deckCards) }])
        await copyLink(deckLinkUrl(payload, "d"))
    }

    // 編集中のデッキ画像を生成してクリップボードにコピーする（#917）
    async function copyDeckImage(): Promise<void> {
        if (deckCards.size === 0) return showToast(tr`デッキが空です`)
        if (imageBusy) return
        const name = deck.name.trim() || "無題のデッキ"
        const cards = Object.fromEntries(deckCards)
        imageBusy = true
        clearFallbackImage()
        try {
            const result = await copyDeckImageToClipboard(async () => {
                const payload = await encodeDeckString([{ name, cards }])
                return fetchDeckImageBlob(payload)
            })
            if (result.ok) {
                showToast(tr`デッキ画像をコピーしました`)
            } else if (result.reason === "fetch_failed") {
                showToast(tr`デッキ画像の生成に失敗しました`)
            } else {
                fallbackBlob = result.blob
                fallbackName = name
                showToast(tr`コピーできませんでした。下の画像を保存してください`)
            }
        } finally {
            imageBusy = false
        }
    }

    // 編集中のデッキ画像を PNG ファイルとして保存する（#917 予備・フォールバック）
    async function saveDeckImage(): Promise<void> {
        if (deckCards.size === 0) return showToast(tr`デッキが空です`)
        if (imageBusy) return
        const name = deck.name.trim() || "無題のデッキ"
        imageBusy = true
        try {
            const payload = await encodeDeckString([{ name, cards: Object.fromEntries(deckCards) }])
            const blob = await fetchDeckImageBlob(payload)
            downloadDeckImage(blob, name)
            showToast(tr`デッキ画像を保存しました`)
        } catch {
            showToast(tr`デッキ画像の生成に失敗しました`)
        } finally {
            imageBusy = false
        }
    }

    // 棚のリンクをコピーする（選んだデッキだけ。既定は全部）
    async function copyShelfLink(): Promise<void> {
        const targets = saved.list.filter((d) => picked.has(d.name))
        if (targets.length === 0) return showToast(tr`送るデッキを選んでください`)
        const payload = await encodeDeckString(targets.map((d) => ({ name: d.name, cards: d.cards })))
        await copyLink(deckLinkUrl(payload, "ds"))
    }

    // 編集中のデッキ1つを端末の共有メニューで送る（#d=）
    async function shareDeck(): Promise<void> {
        if (deckCards.size === 0) return showToast(tr`デッキが空です`)
        const name = deck.name.trim() || "無題のデッキ"
        const payload = await encodeDeckString([{ name, cards: Object.fromEntries(deckCards) }])
        try {
            await navigator.share({ title: tr`デッキ「${name}」`, url: deckLinkUrl(payload, "d") })
        } catch {
            // 共有をやめたときは何もしない
        }
    }

    function togglePicked(name: string, checked: boolean): void {
        if (checked) picked.add(name)
        else picked.delete(name)
    }

    // 1つでも選んでいれば全部外し、0件なら全部選ぶ（ボタンは1つで足りる）
    function toggleAllPicked(): void {
        if (picked.size > 0) picked.clear()
        else for (const d of saved.list) picked.add(d.name)
    }

    async function importPasted(): Promise<void> {
        pasteFailure = ""
        if (!extractDeckLinkPayload(pasteText)) {
            pasteFailure = tr`デッキのリンク／文字列として読めませんでした`
            return
        }
        // 棚への追加は importDecksToShelf 側でまとめ、問題の詳細は下の結果欄に出る
        if (await importFromDeckLinkText(pasteText, { confirmShelf: false })) {
            pasteText = ""
            showPaste = false
        }
    }

    const shelfLabel = $derived(
        picked.size === saved.list.length ? tr`棚ぜんぶのリンクをコピー` : tr`選択中の${picked.size}件のリンクをコピー`,
    )
</script>

<svelte:window onkeydown={(e) => {
    if (open && e.key === "Escape") onclose()
}} />

{#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="overlay" onclick={(e) => e.target === e.currentTarget && onclose()}>
        <div class="menu" role="dialog" aria-modal="true" aria-label={tr`デッキの共有`}>
            <div class="title">{tr`共有`}</div>
            <button type="button" class="deck-btn-normal item" onclick={copyDeckLink}>{tr`このデッキのリンクをコピー`}</button>
            <button type="button" class="deck-btn-normal item" onclick={copyDeckImage} disabled={imageBusy}>
                {imageBusy ? tr`デッキ画像を準備中…` : tr`このデッキの画像をコピー`}
            </button>
            <button type="button" class="deck-btn-normal item" onclick={saveDeckImage} disabled={imageBusy}>{tr`デッキ画像を保存（PNG）`}</button>
            {#if fallbackImageUrl}
                <div class="image-fallback">
                    <img class="preview-img" src={fallbackImageUrl} alt={tr`デッキ画像`} />
                    <button
                        type="button"
                        class="deck-btn-normal item"
                        onclick={() => fallbackBlob && downloadDeckImage(fallbackBlob, fallbackName)}>
                        {tr`画像を保存（PNG）`}
                    </button>
                </div>
            {/if}
            <button type="button" class="deck-btn-normal item" onclick={copyShelfLink}>{shelfLabel}</button>
            <button type="button" class="deck-btn-normal item sub" onclick={() => (showPicker = !showPicker)}>
                {tr`送るデッキを選ぶ（${picked.size}/${saved.list.length}）`}{showPicker ? "▾" : "▸"}
            </button>
            {#if showPicker}
                {#if saved.list.length > 0}
                    <button type="button" class="deck-btn-normal pick-all" onclick={toggleAllPicked}>
                        {picked.size > 0 ? tr`すべて外す` : tr`すべて選ぶ`}
                    </button>
                {/if}
                <div class="picker">
                    {#each saved.list as d (d.name)}
                        <label class="pick">
                            <input
                                type="checkbox"
                                checked={picked.has(d.name)}
                                onchange={(e) => togglePicked(d.name, e.currentTarget.checked)} />
                            {d.name}
                        </label>
                    {:else}
                        <p class="empty">{tr`保存済みのデッキはありません`}</p>
                    {/each}
                </div>
            {/if}
            {#if canShare}
                <button type="button" class="deck-btn-normal item" onclick={shareDeck}>{tr`LINEなどで送る`}</button>
            {/if}
            <button type="button" class="deck-btn-normal item" onclick={() => (showPaste = !showPaste)}>
                {tr`コードから読み込む`} {showPaste ? "▾" : "▸"}
            </button>
            {#if showPaste}
                <textarea class="io-text" rows="2" placeholder={tr`デッキの文字列またはリンクを貼り付け`} bind:value={pasteText}></textarea>
                <button type="button" class="deck-btn-normal item" onclick={importPasted} disabled={pasteText.trim() === ""}>{tr`読み込む`}</button>
                {#if pasteFailure}<div class="paste-error">{pasteFailure}</div>{/if}
                {#if linkImportResult.errors.length > 0}
                    <div class="result">
                        {#each linkImportResult.errors as m}<div class="error">{m}</div>{/each}
                    </div>
                {/if}
            {/if}
            {#if manualLink}
                <textarea class="io-text" readonly rows="2" value={manualLink} onfocus={(e) => e.currentTarget.select()}></textarea>
            {/if}
            <button type="button" class="deck-btn-normal close" onclick={onclose}>{tr`閉じる`}</button>
        </div>
    </div>
{/if}

<style>
    .overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        /* 動的な表示域の高さに合わせる。inset: 0 だけだとスマホでレイアウト用の表示域（URL バーぶん背が高い）に
           合わさり、シートの下側が画面の下にはみ出すことがある */
        height: 100vh;
        height: 100dvh;
        background: rgba(0, 0, 0, 0.5);
        z-index: 40;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .menu {
        width: min(420px, 92vw);
        max-height: 80vh;
        max-height: 80dvh;
        overflow-y: auto;
        background: #1e2130;
        border: 1px solid #3a3f5c;
        border-radius: 12px;
        padding: 14px;
        box-sizing: border-box;
    }
    .title { margin: 2px 0 10px; font-size: 15px; font-weight: bold; color: #ffd968; }
    .item {
        display: flex;
        justify-content: flex-start;
        width: 100%;
        min-height: 44px;
        box-sizing: border-box;
        margin-bottom: 8px;
        padding: 10px 12px;
        text-align: left;
        font-size: 14px;
    }
    .item:disabled { opacity: 0.45; cursor: default; }
    .sub { font-size: 13px; }
    .pick-all { min-height: 44px; margin-bottom: 8px; padding: 10px 16px; font-size: 13px; }
    .picker { background: #14161f; border-radius: 8px; padding: 6px; margin-bottom: 8px; max-height: 180px; overflow-y: auto; }
    .pick { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 13px; cursor: pointer; }
    .pick input { width: 18px; height: 18px; }
    .empty { margin: 8px; font-size: 12px; color: #6a7090; }
    .io-text { width: 100%; box-sizing: border-box; margin-bottom: 8px; font-size: 12px; word-break: break-all; }
    .image-fallback { background: #14161f; border-radius: 8px; padding: 8px; margin-bottom: 8px; }
    .preview-img { display: block; width: 100%; height: auto; border-radius: 6px; margin-bottom: 8px; }
    .paste-error { font-size: 12px; color: #ff8888; margin-bottom: 8px; }
    .result { font-size: 12px; background: #14161f; border-radius: 8px; padding: 8px; margin-bottom: 8px; }
    .error { color: #ff8888; }
    .close {
        display: flex;
        width: 100%;
        min-height: 44px;
        box-sizing: border-box;
        margin-top: 4px;
        padding: 10px 12px;
        font-size: 14px;
    }
    @media (max-width: 899px) {
        .overlay { align-items: flex-end; }
        .menu {
            width: 100%;
            max-width: none;
            max-height: 85vh;
            max-height: 85dvh;
            border-radius: 16px 16px 0 0;
            padding-bottom: calc(14px + env(safe-area-inset-bottom, 0px));
        }
    }
</style>
