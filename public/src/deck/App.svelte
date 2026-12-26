<script lang="ts">
    import { cardStore, loadCards } from "./state/cards.svelte"
    import { selection } from "./state/selection.svelte"
    import Pool from "./components/Pool.svelte"
    import DeckPane from "./components/DeckPane.svelte"
    import MobileBar from "./components/MobileBar.svelte"
    import DetailColumn from "./components/DetailColumn.svelte"
    import { detail } from "./state/detail.svelte"
    import { loadSaved } from "./state/savedDecks.svelte"
    import { consumeLocationHashDeckLink } from "./state/deckLink.svelte"
    import { closeRuleModal, consumeLocationHashRuleLink, ruleModal } from "./state/buildEra.svelte"
    import CardPoolRuleModal from "./components/CardPoolRuleModal.svelte"
    import Toast from "./components/Toast.svelte"
    import HoverTip from "./components/HoverTip.svelte"
    import FavoritePicker from "./components/FavoritePicker.svelte"
    import { closeFavoritePicker, favoritePicker } from "./state/favorites.svelte"
    import { lang, tr } from "../../../shared/i18n"

    loadCards()
    // リンク（#d= / #ds= #943）があればそちらを優先し、無ければロビーの「編集する」リンク（?deck=デッキ名）から自動で読み込む
    let initialDeckLoaded = false
    $effect(() => {
        if (initialDeckLoaded || !cardStore.loaded) return
        initialDeckLoaded = true
        if (consumeLocationHashRuleLink()) return
        if (consumeLocationHashDeckLink()) return
        const deckParam = new URLSearchParams(location.search).get("deck")
        if (deckParam) loadSaved(deckParam)
    })
    // 収録範囲の表示。手で書くと弾を足すたびにずれるのでカードデータから出す
    $effect(() => {
        const note = document.getElementById("topbar-note")
        if (!note || !cardStore.loaded) return
        // 弾（BSnn）と構築済み（SDnn）の範囲を番号で並べて出す。BSC05 のような記号つきの商品は「ほか」にまとめる（文字順だと BSC05 が最後に来た）
        // 配布カード1枚だけの番号（BS55-XX01 など）で範囲が伸びないよう、5枚以上ある商品だけ数える（SD36 は9枚）
        const counts = new Map<string, number>()
        for (const c of cardStore.cards) {
            const p = c.cardId.split("-")[0] ?? ""
            counts.set(p, (counts.get(p) ?? 0) + 1)
        }
        const prefixes = [...counts].filter(([, n]) => n >= 5).map(([p]) => p)
        const dash = lang() === "en" ? "–" : "〜"
        const sep = lang() === "en" ? ", " : "・"
        const range = (head: string): string => {
            const nums = prefixes.map((p) => p.match(new RegExp(`^${head}(\\d+)$`))?.[1]).filter((n): n is string => n !== undefined).sort((x, y) => Number(x) - Number(y))
            return nums.length === 0 ? "" : `${head}${nums[0]}${dash}${head}${nums[nums.length - 1]}`
        }
        const parts = [range("BS"), range("SD")].filter((x) => x !== "")
        note.textContent = parts.length > 0 ? tr`${parts.join(sep)} ほか（全${cardStore.cards.length}枚）` : tr`全${cardStore.cards.length}枚`
    })
    // スマホでだけ意味を持つ。PC ではどちらの値でも3カラムが全部出る
    let showDeck = $state(false)
    let searchOpen = $state(false)
</script>

<!-- タイルの外をタップしたら − ＋ を閉じる（タイル側は伝播を止めている） -->
<!-- 開いたままのタブに #d= / #ds= のリンクを貼ったときも取り込む（#946 レビュー指摘。同じページ内移動では再読み込みが起きないため） -->
<svelte:window onclick={() => (selection.key = "")} onhashchange={() => { if (!consumeLocationHashRuleLink()) consumeLocationHashDeckLink() }} />

<div class="layout" class:show-deck={showDeck}>
    <div class="pool">
        <div class="poolbody"><Pool {searchOpen} onsearchopenchange={(v) => (searchOpen = v)} /></div>
        <div class="mbar"><MobileBar onopen={() => (showDeck = true)} onsearch={() => (searchOpen = true)} /></div>
    </div>
    <aside class="detail"><DetailColumn /></aside>
    <aside class="deck"><DeckPane onclose={() => (showDeck = false)} /></aside>
</div>
{#if detail.mobile}<div class="full"><DetailColumn mobile /></div>{/if}
<Toast />
<HoverTip />
<!-- お気に入りシートはここ（最上位）で描く。タイルの中で描くと重なり順に閉じ込められる -->
{#if favoritePicker.target}
    <FavoritePicker cardId={favoritePicker.target.cardId} cardName={favoritePicker.target.cardName} onclose={closeFavoritePicker} />
{/if}
<CardPoolRuleModal open={ruleModal.open} mode={ruleModal.mode} onclose={closeRuleModal} />

<style>
    .layout {
        display: grid;
        grid-template-columns: 1fr 360px 420px;
        height: 100%;
    }
    .pool { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
    .poolbody { flex: 1; min-height: 0; }
    .mbar { display: none; }
    .detail, .deck { min-height: 0; overflow: hidden; border-left: 1px solid #333; }
    .full { display: none; }
    @media (max-width: 899px) {
        .full { display: block; position: fixed; inset: 0; z-index: 10; width: 100%; max-width: 100vw; height: 100%; max-height: 100dvh; overflow: hidden; }
        .layout { display: block; }
        .pool, .deck { height: 100%; }
        .mbar { display: block; }
        .detail { display: none; }
        .layout:not(.show-deck) .deck { display: none; }
        .layout.show-deck .pool { display: none; }
        .deck { border-left: none; }
    }
</style>
