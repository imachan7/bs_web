// 【EXドライブ】のコスト支払い（P17-EXG01〜06。Q18056〜Q18096）：
// 自分のデッキを下から deckRemaining 枚残して上から除外し、自分のトラッシュのカードすべてもゲームから除外する。
// デッキの上からの除外はデッキ破棄ではないため、破棄誘発やデッキ破棄防止を通さない（Q18056）。
// トラッシュからの除外はコスト／発動条件としての移動なので、ゾーン操作の rule 経路（《継召》と同系統）を使う
import type { ActionHandler } from "../actions/types"
import { log } from "../GameState"
import { onDeckRemoveTop } from "../zones/deckFaceUp"
import { takeFromTrash } from "../zones/trash"

const excludeDeckAndTrashHandler: ActionHandler<"excludeDeckAndTrash"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    const deckExcludeCount = Math.max(0, player.deck.length - action.deckRemaining)
    const excludedFromDeck = deckExcludeCount > 0 ? player.deck.splice(0, deckExcludeCount) : []
    if (deckExcludeCount > 0) onDeckRemoveTop(player, deckExcludeCount)
    const excludedFromTrash: string[] = []
    while (player.trashCards.length > 0) {
        const cardId = takeFromTrash(state, owner, 0, "rule")
        if (cardId === null) break
        excludedFromTrash.push(cardId)
    }
    if (excludedFromDeck.length > 0 || excludedFromTrash.length > 0) {
        player.excludedCards.push(...excludedFromDeck, ...excludedFromTrash)
    }
    log(
        state,
        `${sourceName}：${player.name}のデッキを上から${excludedFromDeck.length}枚・トラッシュのカード${excludedFromTrash.length}枚をゲームから除外した（デッキ残り${player.deck.length}枚）。`,
    )
}

export default {
    excludeDeckAndTrash: excludeDeckAndTrashHandler,
}
