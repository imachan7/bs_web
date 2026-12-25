<script lang="ts">
    import { favoriteLists, isFavorite, isInFavoriteList, openFavoritePicker, toggleInList } from "../state/favorites.svelte"
    import { filters } from "../state/filters.svelte"
    import { hideTip } from "../state/hoverTip.svelte"
    import { tr } from "../../../../shared/i18n"

    let { cardId, cardName, labeled = false }: { cardId: string; cardName: string; labeled?: boolean } = $props()
    // 追加先リストを選んでいる間は、☆でそのリストへ即追加／解除する（毎回シートで選ばせない。2026-12-20 ユーザー）
    // 詳細欄の文字つきボタンは、ほかのリストにも入れるためのシート入口として残す
    const target = $derived(
        filters.favoriteList === ""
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
            ? tr`お気に入りリストを選ぶ`
            : target === null
              ? tr`お気に入りリストに入れる`
              : inTarget
                ? tr`「${target.name}」から外す`
                : inOtherOnly
                  ? tr`ほかのリストに入っています。「${target.name}」にも追加`
                  : tr`「${target.name}」に追加`,
    )
</script>

<!-- 親のタップ（詳細を開く）と、外側タップで閉じる処理に伝えない -->
<button
    type="button"
    class="fav"
    class:labeled
    class:deck-btn-chip={labeled}
    class:active={labeled && inAny}
    class:on={target !== null ? inTarget : inAny}
    class:other={inOtherOnly}
    aria-haspopup={labeled || target === null ? "dialog" : undefined}
    aria-pressed={labeled ? inAny : target !== null ? inTarget : undefined}
    aria-label={label}
    title={label}
    onclick={(e) => {
        e.stopPropagation()
        hideTip()
        if (!labeled && target !== null) toggleInList(target.id, cardId)
        else openFavoritePicker(cardId, cardName)
    }}
    onkeydown={(e) => e.stopPropagation()}
>{filled ? "★" : "☆"}{#if labeled}<span>{inAny ? tr`お気に入り中（リスト選択）` : tr`お気に入りにする`}</span>{/if}</button>

<style>
    /* 一覧の密度を壊さないよう、付けていない☆は薄く。付けた★とホバー時ははっきり出す */
    /* 角丸は ＋− ボタンと同じ 6px（PCテーマではそちらも 2px になる。丸にするとPCだけ四角・スマホだけ丸に割れる） */
    .fav:not(.labeled) { width: 26px; height: 26px; padding: 0; border-radius: 6px; background: #000a; border: 1px solid #ffffff55; color: #fff; font-size: 15px; line-height: 1; text-shadow: none; opacity: 0.55; }
    .fav:not(.labeled):hover, .fav:not(.labeled):focus-visible { opacity: 1; }
    .fav:not(.labeled).on { color: #ffd23e; border-color: #ffd23e; background: #4a3d00cc; opacity: 1; }
    /* 追加先以外のリストに入っている分は青い★（押すと追加先にも入る） */
    .fav:not(.labeled).other { color: #7fa0ff; border-color: #7fa0ff; background: #1d2c55cc; opacity: 1; }
    .fav.labeled { font-size: 13px; }
    @media (max-width: 899px) {
        .fav:not(.labeled) { width: 32px; height: 32px; font-size: 18px; }
    }
</style>
