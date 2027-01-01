<script lang="ts">
    import { card as cardFromDb } from "../../../../shared/cardDb"
    import { cardName, tr } from "../../../../shared/i18n"
    import PinIcon from "./PinIcon.svelte"
    import { cardImageUrl } from "../../cardArt"
    import { cardStore } from "../state/cards.svelte"
    import CardText from "./CardText.svelte"
    import { deck, deckCards } from "../state/deck.svelte"
    import { deckCoverOf, updateDeckCover } from "../state/savedDecks.svelte"
    import { detail, unpinDetail } from "../state/detail.svelte"
    import AdjustButtons from "./AdjustButtons.svelte"
    import FavoriteButton from "./FavoriteButton.svelte"

    // mobile: 画面いっぱいの欄として出す。絵はスマホでも lg（押したときの1枚だけなので重くない。2026-11-24 ユーザー）
    let { mobile = false }: { mobile?: boolean } = $props()

    const card = $derived(cardStore.cards.find((c) => c.cardId === detail.cardId))
    let showingBack = $state(false)
    $effect(() => {
        detail.cardId
        showingBack = false
    })
    const backCard = $derived(card && card.face === "front" ? cardFromDb(card.backFace) : undefined)
    const displayCard = $derived(showingBack && backCard ? backCard : card)
    const art = $derived(displayCard ? cardImageUrl(displayCard.cardId, "lg") : null)
    let artFailed = $state("")
    const inDeckCount = $derived(card ? (deckCards.get(card.cardId) ?? 0) : 0)
    const isCover = $derived(card !== undefined && deck.name.trim() !== "" && deckCoverOf(deck.name.trim()) === card.cardId)
</script>

<!-- スマホは片手で閉じられるよう、× を右上に置かず、下の「閉じる」とボタン以外のタップで閉じる（2026-11-24 ユーザー） -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="col" class:mobile onclick={(e) => {
    if (mobile && !(e.target as HTMLElement).closest("button")) detail.mobile = false
}}>
    <div class="scroll">
        {#if !card || !displayCard}
            <p class="hint">{tr`カードにマウスを載せると詳しく表示します`}</p>
        {:else}
            {#if detail.pinned && !mobile}
                <div class="pin"><span><PinIcon /> {tr`固定中`}</span><button type="button" class="deck-btn-normal" onclick={unpinDetail}>{tr`固定を外す`}</button></div>
            {/if}
            {#key displayCard.cardId}
                {#if art && artFailed !== art}
                    <img class="art" src={art} alt={cardName(displayCard)} onerror={() => (artFailed = art)} />
                {/if}
            {/key}
            {#if backCard}
                <div class="face-row">
                    <button type="button" class="deck-btn-chip flip-face-btn" onclick={() => (showingBack = !showingBack)}>
                        {showingBack ? tr`表を見る` : tr`裏を見る`}
                    </button>
                </div>
            {/if}
            <CardText card={displayCard} />
            <div class="adjust">
                <AdjustButtons {card} />
                <span class="n">{tr`採用 ${inDeckCount} 枚`}</span>
                <FavoriteButton cardId={card.cardId} cardName={cardName(card)} labeled />
                {#if !mobile && inDeckCount > 0}
                    <button
                        type="button"
                        class="deck-btn-chip cover-btn"
                        class:active={isCover}
                        class:is-cover={isCover}
                        aria-pressed={isCover}
                        onclick={() => updateDeckCover(deck.name, isCover ? null : card.cardId)}
                    >{isCover ? tr`表紙に設定中` : tr`表紙にする`}</button>
                {/if}
            </div>
        {/if}
    </div>
    {#if mobile}
        <div class="foot"><button type="button" class="deck-btn-normal closebar" onclick={() => (detail.mobile = false)}>{tr`閉じる`}</button></div>
    {/if}
</div>

<style>
    .col { height: 100%; min-width: 0; max-width: 100%; overflow: hidden; display: flex; flex-direction: column; }
    .scroll { flex: 1; min-height: 0; min-width: 0; overflow-y: auto; overflow-x: hidden; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .scroll > :global(*) { flex-shrink: 0; min-width: 0; max-width: 100%; }
    .col.mobile { background: #1a1d2b; position: relative; width: 100%; }
    .foot { flex-shrink: 0; padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px)); background: #1a1d2b; border-top: 1px solid #333; }
    .closebar { width: 100%; height: 52px; font-size: 16px; font-weight: bold; border-radius: 10px; }
    .col.mobile .adjust :global(.adjust button) { width: 44px; height: 44px; font-size: 22px; }
    .hint { color: #889; font-size: 13px; }
    .pin { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: #8fa8ff; }
    .pin button { font-size: 12px; }
    .art { width: 100%; max-width: 260px; align-self: center; height: auto; aspect-ratio: 675 / 985; border-radius: 8px; background: #0003; }
    .face-row { display: flex; justify-content: center; }
    .adjust { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .cover-btn { margin-left: auto; }
    .n { color: #8fa8ff; font-weight: bold; }
</style>
