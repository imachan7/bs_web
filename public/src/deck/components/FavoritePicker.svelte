<script lang="ts">
    import { createFavoriteList, favoriteLists, toggleInList } from "../state/favorites.svelte"
    import { filters } from "../state/filters.svelte"
    import { tr } from "../../../../shared/i18n"

    let { cardId, cardName, onclose }: { cardId: string; cardName: string; onclose: () => void } = $props()

    function newList() {
        const name = prompt(tr`新しいリスト名を入力してください（例：白 汎用）`)?.trim() ?? ""
        if (name === "") return
        const id = createFavoriteList(name, cardId)
        // 作ったリストをそのまま追加先にして、次からは☆だけで入れられるようにする
        if (id !== null) {
            filters.favoriteList = id
            filters.favoriteOnly = false
        }
    }
</script>

<!-- カードをどのリストに入れるか選ぶ。複数リストに入れられる -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={onclose}></div>
<div class="win" role="dialog" aria-label={tr`お気に入りリスト`}>
    <div class="winhead"><b>{tr`「${cardName}」を入れるリスト`}</b><button type="button" class="deck-btn-normal ghost" aria-label={tr`閉じる`} onclick={onclose}>×</button></div>
    <div class="winbody">
        {#if favoriteLists.list.length === 0}
            <p class="hint">{tr`リストがまだありません。「白 汎用」「紫 汎用」のように名前を付けて作れます`}</p>
        {/if}
        {#each favoriteLists.list as list (list.id)}
            <button type="button" class="deck-btn-chip row" class:active={list.cards.includes(cardId)} class:on={list.cards.includes(cardId)} aria-pressed={list.cards.includes(cardId)} onclick={() => toggleInList(list.id, cardId)}>
                <span class="mark">{list.cards.includes(cardId) ? "★" : "☆"}</span>
                <span class="name">{list.name}</span>
                <span class="n">{tr`${list.cards.length}枚`}</span>
            </button>
        {/each}
        <button type="button" class="deck-btn-normal row new" onclick={newList}>{tr`＋ 新しいリストを作って入れる`}</button>
    </div>
    <div class="winfoot"><button type="button" class="deck-btn-primary apply" onclick={onclose}>{tr`閉じる`}</button></div>
</div>

<style>
    .backdrop { position: fixed; inset: 0; z-index: 30; background: #0008; }
    .win { position: fixed; z-index: 31; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(380px, calc(100vw - 24px)); max-height: min(70vh, 560px); display: flex; flex-direction: column; background: #1f2230; border: 1px solid #555; border-radius: 10px; box-shadow: 0 8px 28px #000a; }
    /* 余白はリスト管理（Filters.svelte の .win.manage）と揃える */
    .winhead { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 14px 16px; border-bottom: 1px solid #3a3d44; font-size: 14px; }
    .winbody { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 16px 16px; display: flex; flex-direction: column; gap: 10px; }
    .hint { margin: 0; color: #b8bdd4; font-size: 13px; line-height: 1.8; }
    .row { display: flex; align-items: center; justify-content: flex-start; gap: 10px; width: 100%; padding: 10px 12px; font-size: 14px; text-align: left; }
    .row .mark { font-size: 16px; }
    .row:not(.on) .mark { color: #889; }
    .row .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .row .n { opacity: 0.8; font-size: 12px; }
    .row.new { justify-content: center; background: transparent; border-style: dashed; }
    .winfoot { display: flex; justify-content: flex-end; padding: 12px 16px; border-top: 1px solid #3a3d44; }
    .apply { padding: 0 18px; }
    @media (max-width: 899px) {
        /* スマホは下から出るシートにして片手で押せるように */
        .win { left: 0; right: 0; top: auto; bottom: 0; transform: none; width: auto; max-height: 70dvh; border-radius: 14px 14px 0 0; border: 0; }
        .row { min-height: 52px; font-size: 15px; }
        .apply { padding: 0 22px; }
        .winfoot { padding-bottom: calc(8px + env(safe-area-inset-bottom, 0px)); }
    }
</style>
