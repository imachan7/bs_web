// 裏向きの手元へデッキの上から置く処理（BS48・Q7700）
import { GameState, PlayerId } from "../../type"
import { log } from "../GameState"
import { onDeckRemoveAt } from "../zones/deckFaceUp"

export function moveDeckToTegamotoFaceDown(
    state: GameState,
    pid: PlayerId,
    countSpec: number | "all" | undefined,
    sourceName: string,
    recordMoved: (state: GameState, ids: string[]) => void,
): void {
    const player = state.players[pid]
    const count = typeof countSpec === "number" ? countSpec : player.deck.length
    if (count <= 0 || player.deck.length < count) {
        recordMoved(state, [])
        if (player.deck.length < count) log(state, `${sourceName}：${player.name}のデッキが${count}枚未満のため置けなかった。`)
        return
    }
    const movedIds = player.deck.splice(0, count)
    onDeckRemoveAt(player, 0, movedIds.length)
    player.tegamotoFaceDown.push(...movedIds)
    recordMoved(state, movedIds)
    log(state, `${player.name}はデッキの上から${movedIds.length}枚を裏向きで手元に置いた。`)
}
