<script lang="ts">
    import { cardName } from "../../../../shared/i18n"
    import type { CardData } from "../../../../server/src/type"
    import { CARD_TYPE_LABELS } from "../../../../data/constants"
    import { maxBp } from "../logic/cardInfo"
    import { cardStore } from "../state/cards.svelte"
    import { addBlockReason, deckCards } from "../state/deck.svelte"
    import { hoverCard, leaveCard, pressPoolCard } from "../state/detail.svelte"
    import { showTip, hideTip } from "../state/hoverTip.svelte"
    import { eraMarkOf, ERA_MARK_LABELS } from "../state/buildEra.svelte"
    import AdjustButtons from "./AdjustButtons.svelte"
    import FavoriteButton from "./FavoriteButton.svelte"

    let { card }: { card: CardData } = $props()
    const NOTE_LABELS = { unimplemented: "未実装", partial: "一部未実装", simplified: "簡略化" }
    const note = $derived(cardStore.notes[card.cardId])
    const bp = $derived(maxBp(card))
    const count = $derived(deckCards.get(card.cardId) ?? 0)
    const mark = $derived(eraMarkOf(card))
    const maxed = $derived(addBlockReason(card) !== null)
</script>

<div
    class="row"
    class:maxed
    role="button"
    tabindex="0"
    onpointerenter={(e) => {
        hoverCard(e, card.cardId)
        showTip(e, card.cardId)
    }}
    onpointerleave={() => {
        leaveCard()
        hideTip()
    }}
    title={cardName(card)}
    style:--c-main="var(--c-{card.colors[0]})"
    onclick={(e) => {
        e.stopPropagation()
        pressPoolCard(card.cardId)
    }}
    onkeydown={(e) => e.key === "Enter" && pressPoolCard(card.cardId)}
>
    <span class="cost">{card.cost}</span>
    <span class="name">{cardName(card)}</span>
    {#if mark}<span class="era-mark {mark}">{ERA_MARK_LABELS[mark]}</span>{/if}
    {#if note}<span class="note {note.status}">{NOTE_LABELS[note.status]}</span>{/if}
    <span class="type">{CARD_TYPE_LABELS[card.type]}</span>
    <span class="bp">{bp === null ? "" : `BP${bp}`}</span>
    {#if count > 0}<span class="count">×{count}</span>{/if}
    <FavoriteButton cardId={card.cardId} cardName={cardName(card)} />
    <AdjustButtons {card} />
</div>

<style>
    .era-mark { flex: none; padding: 1px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; color: #fff; }
    .era-mark.banned, .era-mark.out { background: #b03a30; }
    .era-mark:is(.limit1, .limit20) { background: #a87a14; }
    .row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 8px;
        border-left: 4px solid var(--c-main);
        background: #232738;
        border-radius: 4px;
        font-size: 13px;
    }
    /* ボタンは薄くしない（− を押して減らせることが分かるように） */
    .row.maxed > :not(:global(.adjust)) { opacity: 0.45; }
    .count { color: #8fa8ff; font-weight: bold; }
    .cost { width: 20px; text-align: center; font-weight: bold; }
    .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .type { color: #aab; font-size: 12px; }
    .bp { width: 64px; text-align: right; }
    .note { padding: 1px 5px; border-radius: 4px; font-size: 10px; }
    .note.unimplemented { background: #d44a4a; }
    .note.partial { background: #d48a4a; }
    .note.simplified { background: #d4c44a; color: #333; }
</style>
