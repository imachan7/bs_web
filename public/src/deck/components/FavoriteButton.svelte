<script lang="ts">
    import { favoriteLists, isFavorite, isInFavoriteList, openFavoritePicker, toggleInList } from "../state/favorites.svelte"
    import { filters } from "../state/filters.svelte"
    import { hideTip } from "../state/hoverTip.svelte"

    let { cardId, cardName, labeled = false }: { cardId: string; cardName: string; labeled?: boolean } = $props()
    // 追加先リストを選んでいる間は、☆でそのリストへ即追加／解除する（毎回シートで選ばせない。2026-12-20 ユーザー）
    // 詳細欄の文字つきボタンは、ほかのリストにも入れるためのシート入口として残す
    const target = $derived(
        filters.favoriteList === "" || filters.favoriteList === "all"
            ? null
            : favoriteLists.list.find((l) => l.id === filters.favoriteList) ?? null,
    )
    const inTarget = $derived(target !== null && isInFavoriteList(target.id, cardId))
    const inAny = $derived(isFavorite(cardId))
    // 追加先には入っていないが、ほかのリストには入っている（青い★で見分ける）
    const inOtherOnly = $derived(target !== null && !inTarget && inAny)
    const filled = $derived(target !== null ? inTarget || inOtherOnly : inAny)
    const label = $derived(
        labeled
            ? "お気に入りリストを選ぶ"
            : target === null
              ? "お気に入りリストに入れる"
              : inTarget
                ? `「${target.name}」から外す`
                : inOtherOnly
                  ? `ほかのリストに入っています。「${target.name}」にも追加`
                  : `「${target.name}」に追加`,
    )
</script>

<!-- 親のタップ（詳細を開く）と、外側タップで閉じる処理に伝えない -->
<button
    type="button"
    class="fav"
    class:labeled
    class:on={target !== null ? inTarget : inAny}
    class:other={inOtherOnly}
    aria-haspopup={labeled || target === null ? "dialog" : undefined}
    aria-pressed={!labeled && target !== null ? inTarget : undefined}
    aria-label={label}
    title={label}
    onclick={(e) => {
        e.stopPropagation()
        hideTip()
        if (!labeled && target !== null) toggleInList(target.id, cardId)
        else openFavoritePicker(cardId, cardName)
    }}
    onkeydown={(e) => e.stopPropagation()}
>{filled ? "★" : "☆"}{#if labeled}<span>{inAny ? "お気に入り中（リスト選択）" : "お気に入りにする"}</span>{/if}</button>

<style>
    /* 一覧の密度を壊さないよう、付けていない☆は薄く。付けた★とホバー時ははっきり出す */
    /* 角丸は ＋− ボタンと同じ 6px（PCテーマではそちらも 2px になる。丸にするとPCだけ四角・スマホだけ丸に割れる） */
    .fav { width: 26px; height: 26px; padding: 0; border-radius: 6px; background: #000a; border: 1px solid #ffffff55; color: #fff; font-size: 15px; line-height: 1; text-shadow: none; opacity: 0.55; }
    .fav:hover, .fav:focus-visible { opacity: 1; }
    /* PCテーマの #deck-app button 指定（色・背景、後から読まれる）に負けるため !important で勝たせる */
    .fav.on { color: #ffd23e !important; border-color: #ffd23e !important; background: #4a3d00cc !important; opacity: 1; }
    /* 追加先以外のリストに入っている分は青い★（押すと追加先にも入る） */
    .fav.other { color: #7fa0ff !important; border-color: #7fa0ff !important; background: #1d2c55cc !important; opacity: 1; }
    .fav.labeled { width: auto; height: auto; border-radius: 6px; padding: 4px 10px; background: #2c3044; border-color: #555; color: #cdd2e8; font-size: 13px; display: inline-flex; align-items: center; gap: 5px; opacity: 1; }
    .fav.labeled.on { color: #ffd23e !important; border-color: #ffd23e !important; }
    @media (max-width: 899px) {
        .fav:not(.labeled) { width: 32px; height: 32px; font-size: 18px; }
        .fav.labeled { min-height: 44px; }
    }
</style>
