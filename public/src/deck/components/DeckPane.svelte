<script lang="ts">
    import type { CardData } from "../../../../server/src/type"
    import { DECK_MIN_SIZE } from "../../../../data/constants"
    import { computeDeckStats, type DeckEntry } from "../logic/deckStats"
    import { CARD_TYPE_ORDER } from "../logic/poolGroup"
    import { cardOf, deck, deckCards, deckTotal, validateDeck } from "../state/deck.svelte"
    import { ERAS } from "../../../../shared/deckEra"
    import { tr, trMessage, trText } from "../../../../shared/i18n"
    import { buildEra, buildEraProblems } from "../state/buildEra.svelte"
    import DeckCategory from "./DeckCategory.svelte"
    import DeckStats from "./DeckStats.svelte"
    import DeckRegulation from "./DeckRegulation.svelte"
    import SavedDecks from "./SavedDecks.svelte"
    import DeckIo from "./DeckIo.svelte"

    let { onclose }: { onclose: () => void } = $props()

    const entries = $derived.by(() => {
        const list: DeckEntry[] = []
        for (const [id, count] of deckCards) {
            const card = cardOf(id)
            if (card) list.push({ card, count })
        }
        return list
    })
    const eraProblems = $derived(buildEraProblems())
    const stats = $derived(computeDeckStats(entries))
    const total = $derived(deckTotal())
    const allErrors = $derived(validateDeck())
    const minSizeError = $derived(tr`デッキは${DECK_MIN_SIZE}枚以上必要です（現在${total}枚）`)
    const shownErrors = $derived(allErrors.filter((e) => e !== minSizeError))
    // 種類ごとに、コスト順（同コストは cardId 順）
    const groups = $derived(
        CARD_TYPE_ORDER.map((type) => {
            const list = entries.filter((e) => e.card.type === type)
            const cards: CardData[] = list.map((e) => e.card).sort((a, b) => a.cost - b.cost || a.cardId.localeCompare(b.cardId))
            return { type, cards, total: list.reduce((s, e) => s + e.count, 0) }
        }).filter((g) => g.cards.length > 0),
    )
</script>

<div class="deckpane">
    <div class="head">
        <button type="button" class="deck-btn-normal close" onclick={onclose}>{tr`× 閉じる`}</button>
        <input type="text" placeholder={tr`デッキ名`} bind:value={deck.name} />
        <span class="total" class:ok={total >= DECK_MIN_SIZE}>{tr`${total} / ${DECK_MIN_SIZE}以上`}</span>
    </div>
    {#if total > 0}
        <div class="progress"><div style:width="{Math.min(100, (total / DECK_MIN_SIZE) * 100)}%"></div></div>
    {/if}
    {#if allErrors.length === 0}
        <p class="valid">{tr`有効なデッキです`}</p>
    {:else if shownErrors.length > 0}
        <ul class="errors">
            {#each shownErrors as e}<li>{e}</li>{/each}
        </ul>
    {/if}
    {#if buildEra.era !== null && total > 0}
        <div class="era-check" class:ng={eraProblems.length > 0}>
            <b>{eraProblems.length === 0 ? tr`${trText(ERAS[buildEra.era]?.heading ?? "")}まで：全部使えます` : tr`${trText(ERAS[buildEra.era]?.heading ?? "")}まで：使えないもの ${eraProblems.length}件`}</b>
            {#if eraProblems.length > 0}<ul>{#each eraProblems as e}<li>{trMessage(e)}</li>{/each}</ul>{/if}
        </div>
    {/if}
    <DeckStats {stats}>
        {#each groups as g (g.type)}
            <DeckCategory type={g.type} cards={g.cards} total={g.total} />
        {/each}
    </DeckStats>
    <DeckRegulation />
    <SavedDecks />
    <DeckIo />
</div>

<style>
    .era-check { margin: 8px 0; padding: 8px 12px; border-left: 3px solid #2f7d4a; background: #2f7d4a22; font-size: 13px; }
    .era-check.ng { border-left-color: #d9a23a; background: #d9a23a1f; }
    .era-check ul { margin: 6px 0 0; padding-left: 18px; line-height: 1.6; }
    .deckpane { height: 100%; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 10px; }
    .head { flex-shrink: 0; display: flex; align-items: center; gap: 6px; }
    .head input { flex: 1; min-width: 0; height: var(--db-btn-h); }
    .progress { flex-shrink: 0; height: 6px; background: #33363d; border-radius: 99px; overflow: hidden; }
    .progress div { height: 100%; background: #ffd23e; transition: width 0.15s; }
    .close { display: none; }
    .total { font-weight: bold; white-space: nowrap; color: #e8a0a0; }
    .total.ok { color: var(--t-text, #e8e8f0); }
    .valid { flex-shrink: 0; margin: 0; font-size: 12px; color: #6fd68a; }
    .errors { flex-shrink: 0; margin: 0; padding-left: 18px; font-size: 12px; color: #e8a0a0; }
    @media (max-width: 899px) {
        .close { display: inline-flex; }
    }
</style>
