// バースト効果で召喚した直後のスピリットが、場の効果で「効果は発揮されない」状態になったか（Q23200。BS54-TX02 と BS43-071 など）。
// なっていれば、そのバーストの「その後」以降は解決しない
import { instEffectsSuppressed } from "../../../shared/rules"
import { effectStoppedFor } from "../../../shared/rules/effectStop"
import type { GameState, PlayerId } from "../type"
import { findInstanceAnywhere, getCard } from "./GameState"
import { lastBurstSummonedOf } from "./record"

export function burstSummonedEffectsStopped(state: GameState, pid: PlayerId): boolean {
    const id = lastBurstSummonedOf(state)
    const inst = id !== undefined ? findInstanceAnywhere(state, id) : undefined
    return inst !== undefined && (instEffectsSuppressed(inst) || effectStoppedFor(state, pid, getCard(inst.cardId), inst))
}
