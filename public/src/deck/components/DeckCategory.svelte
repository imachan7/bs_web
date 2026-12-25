<script lang="ts">
    import type { CardData, CardType } from "../../../../server/src/type"
    import { CARD_TYPE_LABELS } from "../../../../data/constants"
    import { tr, trText } from "../../../../shared/i18n"
    import PoolTile from "./PoolTile.svelte"

    let { type, cards, total }: { type: CardType; cards: CardData[]; total: number } = $props()
    // デッキ欄は狭いので絵は常に md
</script>

<section>
    <h3>{tr`${trText(CARD_TYPE_LABELS[type])}　${total}枚`}</h3>
    <div class="grid">
        {#each cards as card (card.cardId)}
            <PoolTile {card} size="md" area="deck" />
        {/each}
    </div>
</section>

<style>
    section { flex-shrink: 0; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); grid-auto-rows: max-content; gap: 6px; }
</style>
