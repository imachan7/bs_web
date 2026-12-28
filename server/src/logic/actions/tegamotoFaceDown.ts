// 裏向きの手元へデッキの上から置く処理（BS48・Q7700）と、手元（表向き＋裏向き）からゲームから除外する処理（BS49-037-3）
import type { CardInstance, GameState, PlayerId } from "../../type"
import type { MoveCardsOtherAction } from "../../types/moveCardsAction"
import { getCard, log, opponentOf, suspend } from "../GameState"
import { onDeckRemoveAt } from "../zones/deckFaceUp"

export function moveDeckToTegamotoFaceDown(
    state: GameState,
    pid: PlayerId,
    countSpec: number | "all" | undefined,
    sourceName: string,
    recordMoved: (state: GameState, ids: string[]) => void,
): void {
    const player = state.players[pid]
    // デッキが足りなければ置ける分だけ置く（「そうしたとき」の後半は、置いた枚数を呼び出し側の if が見る）
    const count = Math.min(typeof countSpec === "number" ? countSpec : player.deck.length, player.deck.length)
    if (count <= 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}のデッキにカードがないため置けなかった。`)
        return
    }
    const movedIds = player.deck.splice(0, count)
    onDeckRemoveAt(player, 0, movedIds.length)
    player.tegamotoFaceDown.push(...movedIds)
    recordMoved(state, movedIds)
    log(state, `${player.name}はデッキの上から${movedIds.length}枚を裏向きで手元に置いた。`)
}

// BS49-037-3：相手の手元にある条件一致カード（表向き）または裏向きのカードから1枚をゲームから除外する。
// 選択肢（options・optionCards・alsoFromCandidateKeys）には裏向きのカードの cardId・名前を一切出さない（Q650・Q652）
export function resolveExcludeTegamotoOrFaceDown(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: MoveCardsOtherAction,
    chosenOption: string | undefined,
    sourceName: string,
    faceUpCandidates: (state: GameState, owner: PlayerId, act: MoveCardsOtherAction) => number[],
    recordMoved: (state: GameState, ids: string[]) => void,
): void {
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    const player = state.players[zonePid]
    if (chosenOption !== undefined && action.alsoFromCandidateKeys !== undefined) {
        const n = Number(/^(\d+)\./.exec(chosenOption)?.[1] ?? "0")
        const key = action.alsoFromCandidateKeys[n - 1] ?? ""
        const [zoneName, indexText, expectedId] = key.split(":")
        const index = Number(indexText)
        if (zoneName === "tegamotoFaceDown" && Number.isInteger(index) && index >= 0 && index < player.tegamotoFaceDown.length) {
            const [cardId] = player.tegamotoFaceDown.splice(index, 1)
            if (cardId !== undefined) {
                player.excludedCards.push(cardId)
                recordMoved(state, [cardId])
                log(state, `${sourceName}：${player.name}の手元の裏向きのカード（${getCard(cardId).name}）をゲームから除外した。`)
                return
            }
        }
        if (zoneName === "tegamoto" && Number.isInteger(index) && player.tegamoto[index] === expectedId) {
            const [cardId] = player.tegamoto.splice(index, 1)
            if (cardId !== undefined) {
                player.excludedCards.push(cardId)
                recordMoved(state, [cardId])
                log(state, `${sourceName}：${player.name}の手元の${getCard(cardId).name}をゲームから除外した。`)
                return
            }
        }
        recordMoved(state, [])
        return
    }
    type Entry =
        | { zone: "tegamoto"; index: number; cardId: string }
        | { zone: "tegamotoFaceDown"; index: number }
    const faceUpIndices = faceUpCandidates(state, owner, { ...action, pendingZone: "tegamoto" })
    const entries: Entry[] = [
        ...faceUpIndices.map((index): Entry => ({ zone: "tegamoto", index, cardId: player.tegamoto[index]! })),
        ...player.tegamotoFaceDown.map((_, index): Entry => ({ zone: "tegamotoFaceDown", index })),
    ]
    if (entries.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}の手元に除外できるカードがなかった。`)
        return
    }
    if (state.interactiveTargets) {
        const options = entries.map((e, i) => (e.zone === "tegamoto" ? `${i + 1}. ${getCard(e.cardId).name}（手元）` : `${i + 1}. 裏向きのカード`))
        const optionCards = entries.map((e) => (e.zone === "tegamoto" ? { cardId: e.cardId, zone: "tegamoto" as const } : null))
        const alsoFromCandidateKeys = entries.map((e) => (e.zone === "tegamoto" ? `tegamoto:${e.index}:${e.cardId}` : `tegamotoFaceDown:${e.index}`))
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：ゲームから除外するカードを選んでください`,
            candidates: [],
            options,
            optionCards,
            optional: action.optional === true || action.upTo === true,
            action: { ...action, alsoFromCandidateKeys },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    const pick = entries[0]!
    if (pick.zone === "tegamoto") {
        const [cardId] = player.tegamoto.splice(pick.index, 1)
        if (cardId !== undefined) {
            player.excludedCards.push(cardId)
            recordMoved(state, [cardId])
            log(state, `${sourceName}：${player.name}の手元の${getCard(cardId).name}をゲームから除外した。`)
            return
        }
    } else {
        const [cardId] = player.tegamotoFaceDown.splice(pick.index, 1)
        if (cardId !== undefined) {
            player.excludedCards.push(cardId)
            recordMoved(state, [cardId])
            log(state, `${sourceName}：${player.name}の手元の裏向きのカード（${getCard(cardId).name}）をゲームから除外した。`)
            return
        }
    }
    recordMoved(state, [])
}
