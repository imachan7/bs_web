// デッキの1番上のカードをひっくり返すアクション（N7・BS33-045 枕返しキッド。Q5569〜Q5572）
import type { ActionHandler, ActionRegistry } from "./types"
import type { PlayerId } from "../../type"
import { getCard, log, suspend } from "../GameState"
import { flipDeckTop } from "../zones/deckFaceUp"

const OPT_OWN = "自分のデッキ"
const OPT_OPP = "相手のデッキ"

const flipDeckTopHandler: ActionHandler<"flipDeckTop"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, chosenOption } = ctx
    const side = action.side ?? "any"
    let targetPid: PlayerId
    if (side === "own") {
        targetPid = owner
    } else if (side === "opponent") {
        targetPid = opp
    } else if (chosenOption === OPT_OWN) {
        targetPid = owner
    } else if (chosenOption === OPT_OPP) {
        targetPid = opp
    } else if (state.interactiveTargets) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：どちらのデッキの1番上のカードをひっくり返しますか？`,
            candidates: [],
            options: [OPT_OWN, OPT_OPP],
            optional: false,
            action,
            selfInstanceId: self?.instanceId ?? null,
        })
        return
    } else {
        // 非対話では相手のデッキにカードがあれば相手側、無ければ自分側を選ぶ決定的簡略化
        targetPid = state.players[opp].deck.length > 0 ? opp : owner
    }

    const target = state.players[targetPid]
    const topCardId = target.deck[0]
    const flipped = flipDeckTop(target)
    if (flipped === null || topCardId === undefined) {
        log(state, `${sourceName}：${target.name}のデッキがなく、ひっくり返せなかった。`)
        return
    }
    if (flipped === "faceUp") {
        log(state, `${sourceName}：${target.name}のデッキの1番上「${getCard(topCardId).name}」を表向きにした。`)
    } else {
        log(state, `${sourceName}：${target.name}のデッキの1番上のカードを裏向きに戻した。`)
    }
}

const flipDeckTopActions = {
    flipDeckTop: flipDeckTopHandler,
} satisfies Partial<ActionRegistry>

export default flipDeckTopActions
