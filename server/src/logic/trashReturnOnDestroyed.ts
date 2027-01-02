// トラッシュにあるカード自身の効果（kind:"trashReturnOnOwnKeywordSpiritDestroyed"）。
// 破壊待機のうちに呼ぶので、破壊されたスピリットの【キーワード】は場を離れる直前の状態で読める。
// 「相手によって」＝相手の効果による破壊とバトルでの破壊の両方（CONFIRMED_RULES §1。P14-X05 Q17925）
import { spiritHasKeywordOrLabel, trashCardEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard, log } from "./GameState"
import { takeFromTrash } from "./zones/trash"
import { handGainDenial } from "./handGate"
import { addToHand } from "./zones/hand"

export function returnTrashOnOwnKeywordSpiritDestroyed(state: GameState, pid: PlayerId, destroyed: CardInstance, byOpponent: boolean): void {
    if (!byOpponent) return
    const player = state.players[pid]
    for (let i = player.trashCards.length - 1; i >= 0; i--) {
        const cardId = player.trashCards[i]
        if (cardId === undefined || trashCardEffectsDisabled(state, cardId, pid)) continue
        const card = getCard(cardId)
        const hit = card.effects.find((e) => e.kind === "trashReturnOnOwnKeywordSpiritDestroyed" && spiritHasKeywordOrLabel(state, pid, destroyed, e.keyword))
        if (!hit) continue
        if (handGainDenial(state, { pid, from: "trash", cause: "effect", cardId: cardId })) continue
        noteCoverage(hit, "trashReturnOnOwnKeywordSpiritDestroyed")
        if (takeFromTrash(state, pid, i, { effectOf: pid, sourceCardId: cardId }) === null) continue
        addToHand(state, pid, [cardId], { gate: "checked", effectPid: pid, beforeNotify: () => log(state, `トラッシュの${card.name}は手札に戻った。`) })
    }
}
