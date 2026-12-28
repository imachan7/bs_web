// reviveOnDestroy のドローコスト（cost.drawOwn）の判定・支払い
import { effectDrawCapFor } from "../../../shared/rules/constraints"
import { instColors } from "../../../shared/rules"
import type { CardInstance, GameState, PlayerId } from "../type"
import { draw, drawDenial, getCard } from "./GameState"
import { handGainCapRemaining } from "./handGate"

export function canPayDrawOwnCost(state: GameState, ownerPid: PlayerId, n: number, source?: CardInstance): boolean {
    if (state.players[ownerPid].deck.length < n) return false
    if (drawDenial(state, ownerPid, false, source ? instColors(source) : undefined) !== null) return false
    const cap = effectDrawCapFor(state, ownerPid, source ? instColors(source) : state.currentEffectSource?.colors)
    if (cap !== undefined) {
        const effectId = state.currentEffectSource?.effectId
        const drawnBefore = effectId !== undefined ? (state.effectDrawnByUse?.drawnByEffect?.[effectId]?.[ownerPid] ?? 0) : 0
        if (cap - drawnBefore < n) return false
    }
    const handCapRem = handGainCapRemaining(state, { pid: ownerPid, from: "deck", cause: "effect", srcType: source ? getCard(source.cardId).type : undefined })
    if (handCapRem !== undefined && handCapRem < n) return false
    return true
}

export function payDrawOwnCost(state: GameState, ownerPid: PlayerId, n: number, source?: CardInstance): boolean {
    if (!canPayDrawOwnCost(state, ownerPid, n, source)) return false
    const before = state.players[ownerPid].hand.length
    draw(state, ownerPid, n, false, undefined, undefined, source ? getCard(source.cardId).type : undefined)
    return state.players[ownerPid].hand.length >= before + n
}
