// ネクサスを手札・デッキへ戻す
import { zoneCardId } from "../../../shared/rules/cardFace"
import type { GameState, PlayerId } from "../type"
import { emitEvent } from "./EffectModules"
import { notifyHandGained } from "./fieldEventTriggers"
import { getCard, log } from "./GameState"
import { takeNexusOffField } from "./nexusZone"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { onDeckInsertAt } from "./zones/deckFaceUp"

// ネクサスを持ち主の手札へ戻す（バウンス）。破壊ではないため destroyNexus とは別処理
export function returnNexusToHand(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
): void {
    const player = state.players[ownerPid]
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    player.hand.push(zoneCardId(inst))
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）は手札に戻った。`)
    emitEvent(state, { type: "returnToHand", pid: ownerPid, cardName: getCard(inst.cardId).name, instanceId: inst.instanceId })
    notifyHandGained(state, ownerPid, 1)
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}

// ネクサスを持ち主のデッキの下（末尾）へ戻す。代替召喚コストの支払い（デッキの下へ戻すことでコスト不要で召喚）に使う。破壊ではないため onDestroy は誘発しない
export function returnNexusToDeckBottom(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
): void {
    const player = state.players[ownerPid]
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    player.deck.push(zoneCardId(inst))
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）はデッキの下に戻った。`)
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}

// ネクサスを持ち主のデッキの上へ戻す（returnNexusToDeckBottom のデッキ上版）。破壊ではないため onDestroy は誘発しない
export function returnNexusToDeckTop(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
): void {
    const player = state.players[ownerPid]
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    player.deck.unshift(zoneCardId(inst))
    onDeckInsertAt(player, 0, 1)
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）はデッキの上に戻った。`)
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}
