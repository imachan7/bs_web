// FCB08-16（CB08-064-e1）：自分のフィールドに条件に合うマジックカードが置かれたとき、トラッシュから手札に戻せる（同名ターン1：Q13616）
import { trashCardEffectsDisabled } from "../../../shared/rules/constraints"
import { noteCoverage } from "../../../shared/coverage"
import type { GameState, PlayerId } from "../type"
import { getCard, requestTrashReturn, resolveInOrder } from "./GameState"
import { isOnceNameUsed } from "./oncePerTurn"
import { matchesPick } from "./actions/revealAction"

export function notifyOwnFieldMagicPlacedTrashReturn(state: GameState, pid: PlayerId, placedCardId: string): void {
    if (state.winner) return
    const items: { cardId: string; effectId: string }[] = []
    const seenNames = new Set<string>()
    for (const cardId of state.players[pid].trashCards) {
        if (trashCardEffectsDisabled(state, cardId, pid)) continue
        const cardData = getCard(cardId)
        if (seenNames.has(cardData.name)) continue
        const effect = cardData.effects.find((e) => e.kind === "trashReturnOnFieldMagicPlaced")
        if (!effect || effect.kind !== "trashReturnOnFieldMagicPlaced") continue
        if (!matchesPick(placedCardId, effect.placedPick, undefined, undefined, state, pid)) continue
        if (isOnceNameUsed(state, pid, cardId, effect.id)) continue
        seenNames.add(cardData.name)
        noteCoverage(effect, "trashReturnOnFieldMagicPlaced")
        items.push({ cardId, effectId: effect.id })
    }
    if (items.length === 0) return
    resolveInOrder(state, items, {
        resolve: ({ cardId, effectId }) => requestTrashReturn(state, pid, cardId, effectId),
        frame: ({ cardId, effectId }) => ({
            kind: "action",
            selfInstanceId: null,
            actorPid: pid,
            action: { type: "trashReturnToHandInternal", cardId, ask: true, onceEffectId: effectId },
        }),
    })
}
