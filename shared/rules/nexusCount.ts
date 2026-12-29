// ネクサスの数を数えるときの重み（countAsMultiple のネクサス版）
import { referencedNexuses } from "./grandwalker"
import type { CardInstance, CardType, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { battlers, currentLevel, effectActiveAtLevel, nexusEffectsDisabledFor, nexusEffectsStopped } from "./level"
import { cardNameIs } from "./targetFilter"
import { combatants } from "./tenshin"
import { isAttacking } from "./battleSides"

export function nexusCountWeight(
    board: Board,
    ownerPid: PlayerId,
    inst: CardInstance,
    countingSourceType?: CardType,
): number {
    if (nexusEffectsStopped(board, ownerPid, inst)) return 1
    const typeAllowed = (allowed?: readonly CardType[]): boolean =>
        allowed === undefined || countingSourceType === undefined || allowed.includes(countingSourceType)
    let weight = 1
    for (const effect of card(inst.cardId).effects) {
        if (effect.kind !== "countAsMultiple") continue
        if (!effectActiveAtLevel(effect.levels, currentLevel(inst).level)) continue
        if (nexusEffectsDisabledFor(board, ownerPid, inst, effect)) continue
        if (!typeAllowed(effect.sourceTypes)) continue
        if (effect.whileOwnNameAttacking !== undefined) {
            const b = board.battle
            if (!b) continue
            const matched = combatants(board.players[ownerPid]).some((s) => isAttacking(board, s.instanceId) && cardNameIs(s, effect.whileOwnNameAttacking!))
            if (!matched) continue
        }
        noteCoverage(effect, "countAsMultiple")
        weight = Math.max(weight, effect.count)
    }
    return weight
}

export function countNexusesWeighted(
    board: Board,
    ownerPid: PlayerId,
    predicate: (inst: CardInstance) => boolean = () => true,
    countingSourceType?: CardType,
): number {
    let total = 0
    for (const n of referencedNexuses(board.players[ownerPid])) {
        if (!predicate(n)) continue
        total += nexusCountWeight(board, ownerPid, n, countingSourceType)
    }
    return total
}
