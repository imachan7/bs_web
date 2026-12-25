<script lang="ts">
    import { saved, saveCurrentDeck } from "../state/savedDecks.svelte"
    import { deckCards } from "../state/deck.svelte"
    import { recipes, loadRecipes } from "../state/recipes.svelte"
    import { showToast } from "../state/toast.svelte"
    import DeckShelfModal from "./DeckShelfModal.svelte"
    import DeckShareMenu from "./DeckShareMenu.svelte"
    import { tr } from "../../../../shared/i18n"

    loadRecipes()
    let shelfOpen = $state(false)
    let shelfTab = $state<"custom" | "starter">("starter")
    // デッキの共有メニュー（#943）。開くのは「共有」ボタンからだけ
    let shareOpen = $state(false)

    function openShelf(tab: "custom" | "starter") {
        shelfTab = tab
        shelfOpen = true
    }

    function clear() {
        if (deckCards.size === 0) return
        const prev = new Map(deckCards)
        deckCards.clear()
        showToast(tr`デッキを空にしました`, {
            label: tr`元に戻す`,
            onClick: () => {
                deckCards.clear()
                for (const [id, count] of prev) deckCards.set(id, count)
                showToast(tr`元に戻しました`)
            },
        })
    }
</script>

<section>
    <h2>{tr`保存・読み込み`}</h2>
    <div class="row shelf-row">
        <button type="button" class="deck-btn-normal shelf-btn" onclick={() => openShelf("custom")}>{tr`マイデッキ棚（${saved.list.length}）`}</button>
        <button type="button" class="deck-btn-normal shelf-btn" onclick={() => openShelf("starter")}>{tr`構築済みデッキ棚（${recipes.list.length}）`}</button>
        <button type="button" class="deck-btn-normal" onclick={() => (shareOpen = true)}>{tr`共有`}</button>
    </div>
    <div class="row action-row">
        <button type="button" class="deck-btn-normal" onclick={saveCurrentDeck}>{tr`ブラウザに保存`}</button>
        <button type="button" class="deck-btn-normal clear-btn" onclick={clear}>{tr`デッキを空にする`}</button>
    </div>
</section>

<DeckShelfModal open={shelfOpen} initialTab={shelfTab} onclose={() => (shelfOpen = false)} />
<DeckShareMenu open={shareOpen} onclose={() => (shareOpen = false)} />

<style>
    section { flex-shrink: 0; }
    .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
    .shelf-row { align-items: stretch; gap: 6px; }
    .shelf-row button { flex: 1 0 auto; white-space: nowrap; padding: 0 9px; font-size: 12.5px; }
    .action-row { justify-content: space-between; }
    .clear-btn { margin-left: auto; }
</style>
