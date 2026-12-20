<script lang="ts">
    import { isFavorite } from "../state/favorites.svelte"
    import FavoritePicker from "./FavoritePicker.svelte"

    let { cardId, cardName, labeled = false }: { cardId: string; cardName: string; labeled?: boolean } = $props()
    const favorite = $derived(isFavorite(cardId))
    let open = $state(false)
</script>

<!-- 親のタップ（詳細を開く）と、外側タップで閉じる処理に伝えない -->
<button
    type="button"
    class="fav"
    class:labeled
    class:on={favorite}
    aria-haspopup="dialog"
    aria-label="お気に入りリストに入れる"
    title="お気に入りリストに入れる"
    onclick={(e) => {
        e.stopPropagation()
        open = true
    }}
    onkeydown={(e) => e.stopPropagation()}
>{favorite ? "★" : "☆"}{#if labeled}<span>{favorite ? "お気に入り中" : "お気に入りにする"}</span>{/if}</button>
{#if open}<FavoritePicker {cardId} {cardName} onclose={() => (open = false)} />{/if}

<style>
    /* 一覧の密度を壊さないよう、付けていない☆は薄く。付けた★とホバー時ははっきり出す */
    .fav { width: 26px; height: 26px; padding: 0; border-radius: 50%; background: #000a; border: 1px solid #ffffff55; color: #fff; font-size: 15px; line-height: 1; text-shadow: none; opacity: 0.55; }
    .fav:hover, .fav:focus-visible { opacity: 1; }
    .fav.on { color: #ffd23e; border-color: #ffd23e; opacity: 1; }
    .fav.labeled { width: auto; height: auto; border-radius: 6px; padding: 4px 10px; background: #2c3044; border-color: #555; color: #cdd2e8; font-size: 13px; display: inline-flex; align-items: center; gap: 5px; opacity: 1; }
    .fav.labeled.on { color: #ffd23e; border-color: #ffd23e; }
    @media (max-width: 899px) {
        .fav:not(.labeled) { width: 32px; height: 32px; font-size: 18px; }
        .fav.labeled { min-height: 44px; }
    }
</style>
