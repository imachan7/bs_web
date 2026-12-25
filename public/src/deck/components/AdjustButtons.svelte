<script lang="ts">
    import type { CardData } from "../../../../server/src/type"
    import { tr } from "../../../../shared/i18n"
    import { addBlockReason, addCard, deckCards, removeCard } from "../state/deck.svelte"

    let { card }: { card: CardData } = $props()
    const count = $derived(deckCards.get(card.cardId) ?? 0)
    const blocked = $derived(addBlockReason(card))
</script>

<!-- 親のタップ（開閉）と、外側タップで閉じる処理に伝えない -->
<span class="adjust" role="group" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
    <button type="button" class="deck-btn-normal" disabled={count === 0} onclick={() => removeCard(card.cardId)} aria-label={tr`1枚減らす`}>−</button>
    <button type="button" class="deck-btn-normal" aria-disabled={blocked !== null} title={blocked ?? ""} onclick={() => addCard(card)} aria-label={tr`1枚増やす`}>＋</button>
</span>

<style>
    .adjust { display: inline-flex; gap: 6px; }
    button { width: var(--db-btn-h); height: var(--db-btn-h); min-height: var(--db-btn-h); padding: 0; font-size: 18px; line-height: 1; text-shadow: none; }
    button:disabled, button[aria-disabled="true"] { opacity: 0.35; cursor: not-allowed; }
    button[aria-disabled="true"]:hover { background: var(--t-surface, #2c3044); border-color: var(--t-border-strong, #555); }
</style>
