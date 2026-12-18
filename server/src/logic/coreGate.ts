// コアを取り除く問い合わせは shared/rules/coreGate.ts が唯一の実装（#1529 PR2）。
// サーバーは解決中の効果（currentEffectSource）を明示的に渡すだけ
import type { CardInstance, GameState, PlayerId } from "../type"
import {
    coreRemovalAllowed as coreRemovalAllowedShared,
    costRemovalAllowedOn as costRemovalAllowedOnShared,
    costSpendableField as costSpendableFieldShared,
    costSpendableOn as costSpendableOnShared,
    type CoreRemovalAttempt,
} from "../../../shared/rules/coreGate"

export type { CoreRemovalAttempt }
export { coreProtectionFloor, coreProtectionLeaveFloor, coreProtectedBy } from "../../../shared/rules/coreGate"

export function coreRemovalAllowed(state: GameState, a: CoreRemovalAttempt): number {
    return coreRemovalAllowedShared(state, a, state.currentEffectSource)
}

export function costRemovalAllowedOn(state: GameState, pid: PlayerId, inst: CardInstance): number {
    return costRemovalAllowedOnShared(state, pid, inst)
}

export function costSpendableOn(state: GameState, pid: PlayerId, inst: CardInstance): number {
    return costSpendableOnShared(state, pid, inst)
}

export function costSpendableField(state: GameState, pid: PlayerId): number {
    return costSpendableFieldShared(state, pid)
}
