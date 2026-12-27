// デッキ全体を1回で動かす効果（シャッフル・ゲームから取り除く）と、ドローステップを行わない効果
import { clearDeckFaceUp } from "../zones/deckFaceUp"
import { log, shuffle } from "../GameState"
import type { ActionHandler, ActionRegistry } from "./types"

const shuffleDeckHandler: ActionHandler<"shuffleDeck"> = (ctx) => {
    const { state, owner, sourceName } = ctx
    shuffle(state.players[owner].deck)
    clearDeckFaceUp(state.players[owner])
    delete state.players[ctx.opp].peekedOpponentDeckTop
    log(state, `${sourceName}：${state.players[owner].name}はデッキをシャッフルした。`)
}

const removeDeckFromGameHandler: ActionHandler<"removeDeckFromGame"> = (ctx) => {
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    const n = player.deck.length
    player.excludedCards.push(...player.deck)
    player.deck = []
    clearDeckFaceUp(player)
    log(state, `${sourceName}：${player.name}はデッキ${n}枚をゲームから取り除いた。`)
}

const skipDrawStepHandler: ActionHandler<"skipDrawStep"> = (ctx) => {
    ctx.state.drawStepSkipped = true
}

const handlers = {
    skipDrawStep: skipDrawStepHandler,
    shuffleDeck: shuffleDeckHandler,
    removeDeckFromGame: removeDeckFromGameHandler,
} satisfies Partial<ActionRegistry>

export default handlers
