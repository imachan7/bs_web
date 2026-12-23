// reviveOnDestroy のドローコスト（cost.drawOwn）とネクサス自己復活の判定・支払い
import { effectDrawCapFor } from "../../../shared/rules/constraints"
import { entryActive } from "../../../shared/rules/effectStop"
import { matchesTarget } from "../../../shared/rules/targetFilter"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { instColors } from "../../../shared/rules"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import { canExhaustNexus } from "./EffectModules"
import { currentLevel, draw, drawDenial, getCard } from "./GameState"

type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>

export function canPayDrawOwnCost(state: GameState, ownerPid: PlayerId, n: number, source?: CardInstance): boolean {
    if (state.players[ownerPid].deck.length < n) return false
    if (drawDenial(state, ownerPid, false, source ? instColors(source) : undefined) !== null) return false
    const cap = effectDrawCapFor(state, ownerPid)
    if (cap !== undefined) {
        const effectId = state.currentEffectSource?.effectId
        const drawnBefore = effectId !== undefined ? (state.effectDrawnByUse?.drawnByEffect?.[effectId]?.[ownerPid] ?? 0) : 0
        if (cap - drawnBefore < n) return false
    }
    return true
}

export function payDrawOwnCost(state: GameState, ownerPid: PlayerId, n: number, source?: CardInstance): boolean {
    if (!canPayDrawOwnCost(state, ownerPid, n, source)) return false
    const before = state.players[ownerPid].hand.length
    draw(state, ownerPid, n, false, undefined, undefined, source ? getCard(source.cardId).type : undefined)
    return state.players[ownerPid].hand.length >= before + n
}

export function canPayNexusReviveCost(state: GameState, ownerPid: PlayerId, source: CardInstance, effect: ReviveEffect): boolean {
    if (effect.cost?.drawOwn !== undefined) return canPayDrawOwnCost(state, ownerPid, effect.cost.drawOwn, source)
    if (effect.cost?.exhaustSelf === true) return !isTrashWaiting(source) && !source.isRested && canExhaustNexus(state, ownerPid)
    return false
}

export function findSelfNexusRevive(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byOpponentEffect: boolean,
): { source: CardInstance; effect: ReviveEffect } | undefined {
    for (const effect of getCard(inst.cardId).effects) {
        if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self") continue
        if (!entryActive(state, ownerPid, inst, effect, currentLevel(inst).level)) continue
        if (effect.when.byOpponentEffect && !byOpponentEffect) continue
        if (effect.filter && !matchesTarget(state, ownerPid, inst, effect.filter, inst.instanceId)) continue
        if (!canPayNexusReviveCost(state, ownerPid, inst, effect)) continue
        return { source: inst, effect }
    }
    return undefined
}

export function nexusRevivePrompt(inst: CardInstance, source: CardInstance, effect: ReviveEffect): { prompt: string; optionLabel: string } {
    const drawN = effect.cost?.drawOwn
    if (drawN !== undefined) {
        return {
            prompt: `${getCard(inst.cardId).name}：デッキから${drawN}枚ドローして、破壊される代わりに疲労状態でフィールドに残しますか？`,
            optionLabel: `${drawN}枚ドローして残す`,
        }
    }
    return {
        prompt: `${getCard(inst.cardId).name}：${getCard(source.cardId).name}を疲労させて、破壊される代わりに疲労状態でフィールドに残しますか？`,
        optionLabel: "疲労させて残す",
    }
}
