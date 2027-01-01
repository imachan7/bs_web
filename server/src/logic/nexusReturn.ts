// ネクサスを手札・デッキへ戻す
import { currentLevel } from "../../../shared/rules"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardInstance, GameState, PlayerId } from "../type"
import { emitEvent } from "./EffectModules"
import { notifyHandGained } from "./fieldEventTriggers"
import { getCard, log, pushResumeFrames } from "./GameState"
import { takeNexusOffField } from "./nexusZone"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { fireLeaveField } from "./triggers"
import type { CollectedTrigger } from "./blockDeclared"
import { onDeckInsertAt } from "./zones/deckFaceUp"

export type ReturnNexusOpts = { byOpponent?: boolean; suppressLeaveEffects?: boolean }

function maybeFireNexusLeave(state: GameState, ownerPid: PlayerId, inst: CardInstance, level: number, opts?: ReturnNexusOpts): void {
    if (state.winner || opts?.suppressLeaveEffects === true) return
    if (!getCard(inst.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onLeaveField")) return
    const asCard = { cardId: inst.cardId, level }
    const byOpp = opts?.byOpponent === true
    if (state.pendingChoice) {
        const leaveItems: CollectedTrigger[] = []
        fireLeaveField(state, ownerPid, inst, { byOpponentEffect: byOpp, byOpponent: byOpp, collect: leaveItems, asCard })
        if (leaveItems.length > 0) pushResumeFrames(state, leaveItems.map((x) => x.frame))
    } else {
        fireLeaveField(state, ownerPid, inst, { byOpponentEffect: byOpp, byOpponent: byOpp, asCard })
    }
}

// ネクサスを持ち主の手札へ戻す（バウンス）。破壊ではないため destroyNexus とは別処理
export function returnNexusToHand(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    opts?: ReturnNexusOpts,
): void {
    const player = state.players[ownerPid]
    const before = nexusInstances(player).find((n) => n.instanceId === instanceId)
    const level = before ? currentLevel(before).level : 1
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    player.hand.push(zoneCardId(inst))
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）は手札に戻った。`)
    emitEvent(state, { type: "returnToHand", pid: ownerPid, cardName: getCard(inst.cardId).name, instanceId: inst.instanceId })
    notifyHandGained(state, ownerPid, 1)
    maybeFireNexusLeave(state, ownerPid, inst, level, opts)
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}

// ネクサスを持ち主のデッキの下（末尾）へ戻す。代替召喚コストの支払い（デッキの下へ戻すことでコスト不要で召喚）に使う。破壊ではないため onDestroy は誘発しない
export function returnNexusToDeckBottom(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    opts?: ReturnNexusOpts,
): void {
    const player = state.players[ownerPid]
    const before = nexusInstances(player).find((n) => n.instanceId === instanceId)
    const level = before ? currentLevel(before).level : 1
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    player.deck.push(zoneCardId(inst))
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）はデッキの下に戻った。`)
    maybeFireNexusLeave(state, ownerPid, inst, level, opts)
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}

// ネクサスを持ち主のデッキの上へ戻す（returnNexusToDeckBottom のデッキ上版）。破壊ではないため onDestroy は誘発しない
export function returnNexusToDeckTop(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    opts?: ReturnNexusOpts,
): void {
    const player = state.players[ownerPid]
    const before = nexusInstances(player).find((n) => n.instanceId === instanceId)
    const level = before ? currentLevel(before).level : 1
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    player.deck.unshift(zoneCardId(inst))
    onDeckInsertAt(player, 0, 1)
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）はデッキの上に戻った。`)
    maybeFireNexusLeave(state, ownerPid, inst, level, opts)
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}
