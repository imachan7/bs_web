<script lang="ts">
    import { saved, saveCurrentDeck, loadSaved, deleteSaved, duplicateSaved, renameSaved } from "../state/savedDecks.svelte"
    import { deckCards, replaceDeck } from "../state/deck.svelte"
    import { recipes, loadRecipes } from "../state/recipes.svelte"
    import { showToast } from "../state/toast.svelte"
    import { DECK_MIN_SIZE } from "../../../../data/constants"
    import { SvelteSet } from "svelte/reactivity"
    import { encodeDeckString, extractDeckLinkPayload } from "../logic/deckLink"
    import { copyTextToClipboard, deckLinkUrl, importFromDeckLinkText } from "../state/deckLink.svelte"
    import DeckShelfModal from "./DeckShelfModal.svelte"

    loadRecipes()
    let shelfOpen = $state(false)
    let shelfTab = $state<"custom" | "starter">("starter")

    // 棚の移動（リンク・文字列 #943）。チェックしたデッキだけを書き出すこともできる（未選択なら全部が対象）
    const exportSelection = new SvelteSet<string>()
    let shelfText = $state("")
    let manualShelfLink = $state("")
    let pasteText = $state("")
    let pasteFailure = $state("")

    function toggleExport(name: string, checked: boolean) {
        if (checked) exportSelection.add(name)
        else exportSelection.delete(name)
    }

    async function makeShelfString(which: "all" | "selected") {
        const targets = which === "selected" ? saved.list.filter((d) => exportSelection.has(d.name)) : saved.list
        if (targets.length === 0) return showToast("書き出すデッキがありません")
        shelfText = await encodeDeckString(targets.map((d) => ({ name: d.name, cards: d.cards })))
        manualShelfLink = ""
        showToast(`${targets.length}件のデッキを文字列にしました`)
    }

    async function copyShelfText() {
        if (await copyTextToClipboard(shelfText)) showToast("文字列をコピーしました")
        else showToast("コピーできませんでした。文字列を選択してコピーしてください")
    }

    async function copyShelfLink() {
        const url = deckLinkUrl(shelfText, "ds")
        if (await copyTextToClipboard(url)) {
            manualShelfLink = ""
            showToast("棚のリンクをコピーしました")
        } else {
            manualShelfLink = url
            showToast("コピーできませんでした。下のリンクを選択してコピーしてください")
        }
    }

    async function importPasted() {
        pasteFailure = ""
        if (!extractDeckLinkPayload(pasteText)) {
            pasteFailure = "デッキのリンク／文字列として読めませんでした"
            return
        }
        // 棚への追加は importDecksToShelf 側でまとめ、問題の詳細は DeckIo の結果欄に出る
        if (await importFromDeckLinkText(pasteText, { confirmShelf: false })) pasteText = ""
    }

    function openShelf(tab: "custom" | "starter") {
        shelfTab = tab
        shelfOpen = true
    }

    function clear() {
        if (deckCards.size === 0) return
        if (confirm("編集中のデッキを空にしますか？")) deckCards.clear()
    }

    function loadRecipe(e: Event) {
        const select = e.currentTarget as HTMLSelectElement
        const recipe = recipes.list.find((r) => r.key === select.value)
        select.value = ""
        if (!recipe) return
        if (deckCards.size > 0 && !confirm("編集中のデッキを破棄して構築済みデッキを読み込みますか？")) return
        replaceDeck(recipe.cards, recipe.label.replace(/（構築済み\d+枚）$/, ""))
    }

    function total(cards: Record<string, number>): number {
        return Object.values(cards).reduce((s, n) => s + n, 0)
    }
</script>

<section>
    <h2>保存・読み込み</h2>
    <div class="row shelf-row">
        <button type="button" class="shelf-btn" onclick={() => openShelf("custom")}>マイデッキ棚（{saved.list.length}）</button>
        <button type="button" class="shelf-btn" onclick={() => openShelf("starter")}>構築済みデッキ棚（{recipes.list.length}）</button>
    </div>
    <div class="row">
        <button type="button" onclick={saveCurrentDeck}>ブラウザに保存</button>
        <button type="button" onclick={clear}>デッキを空にする</button>
    </div>
    <div class="list">
        {#each saved.list as d (d.name)}
            {@const n = total(d.cards)}
            <div class="saved">
                <input
                    type="checkbox"
                    checked={exportSelection.has(d.name)}
                    onchange={(e) => toggleExport(d.name, e.currentTarget.checked)}
                    aria-label={`${d.name}を書き出し対象にする`} />
                <span class="info">
                    {d.name}
                    <span class="badge" class:valid={n >= DECK_MIN_SIZE}>{n}枚</span>
                    {d.updatedAt ? new Date(d.updatedAt).toLocaleString("ja-JP") : ""}
                </span>
                <button type="button" onclick={() => loadSaved(d.name)}>読込</button>
                <button type="button" onclick={() => duplicateSaved(d)}>複製</button>
                <button
                    type="button"
                    onclick={() => renameSaved(d.name, prompt("新しいデッキ名を入力してください", d.name)?.trim() ?? "")}>名前</button>
                <button type="button" class="danger" onclick={() => confirm(`「${d.name}」を削除しますか？`) && deleteSaved(d.name)}>削除</button>
            </div>
        {:else}
            <p class="empty">保存済みデッキはありません</p>
        {/each}
    </div>
    <div class="subhead">棚の移動（リンク・文字列）</div>
    <div class="row">
        <button type="button" onclick={() => makeShelfString("all")}>棚ぜんぶを文字列にする</button>
        {#if exportSelection.size > 0}
            <button type="button" onclick={() => makeShelfString("selected")}>選択中の{exportSelection.size}件を文字列にする</button>
        {/if}
    </div>
    {#if shelfText}
        <textarea class="io-text" readonly rows="3" value={shelfText} onfocus={(e) => e.currentTarget.select()}></textarea>
        <div class="row">
            <button type="button" onclick={copyShelfText}>文字列をコピー</button>
            <button type="button" onclick={copyShelfLink}>リンクをコピー</button>
        </div>
    {/if}
    {#if manualShelfLink}
        <textarea class="io-text" readonly rows="2" value={manualShelfLink} onfocus={(e) => e.currentTarget.select()}></textarea>
    {/if}
    <textarea class="io-text" rows="2" placeholder="デッキの文字列またはリンクを貼り付け" bind:value={pasteText}></textarea>
    <div class="row">
        <button type="button" onclick={importPasted} disabled={pasteText.trim() === ""}>貼り付けから読み込む</button>
        {#if pasteFailure}<span class="paste-error">{pasteFailure}</span>{/if}
    </div>
    {#if recipes.list.length > 0}
        <div class="row">
            <span class="label">構築済み</span>
            <select value="" onchange={loadRecipe} aria-label="構築済みデッキ">
                <option value="">選んで読み込む</option>
                {#each recipes.list as r (r.key)}<option value={r.key}>{r.label}</option>{/each}
            </select>
        </div>
    {/if}
</section>

<DeckShelfModal open={shelfOpen} initialTab={shelfTab} onclose={() => (shelfOpen = false)} />

<style>
    section { flex-shrink: 0; }
    h2 { margin: 4px 0; font-size: 14px; color: #ffd968; }
    .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
    .row select { flex: 1; min-width: 0; }
    .label { font-size: 12px; color: #b8bdd4; }
    .list { background: #14161f; border-radius: 8px; padding: 6px; margin-bottom: 6px; max-height: 140px; overflow-y: auto; }
    .saved { display: flex; align-items: center; gap: 6px; padding: 3px 4px; font-size: 12px; }
    .info { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .saved button { padding: 3px 8px; font-size: 11px; }
    .danger { background: #d44a4a; }
    .danger:hover { background: #e05d5d; }
    .badge { padding: 2px 6px; border-radius: 10px; font-size: 10px; font-weight: bold; margin: 0 4px; background: #ffd968; color: #1a1d2b; }
    .badge.valid { background: #2f7a3a; color: #fff; }
    .empty { margin: 8px; font-size: 12px; color: #6a7090; }
    .subhead { font-size: 12px; color: #b8bdd4; margin: 2px 0 4px; }
    .io-text { width: 100%; box-sizing: border-box; margin-bottom: 6px; font-size: 11px; word-break: break-all; }
    .paste-error { font-size: 12px; color: #ff8888; }
</style>
