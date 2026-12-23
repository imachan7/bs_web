// コアを取り除く問い合わせは shared/rules/coreGate.ts が唯一の実装（#1529 PR2）。
// サーバーは解決中の効果（currentEffectSource）を明示的に渡すだけ
import type { CardInstance, GameState, PlayerId } from "../type"
import {
    coreRemovalAllowed as coreRemovalAllowedShared,
    coreRemovalCapacity as coreRemovalCapacityShared,
    costRemovalAllowedOn as costRemovalAllowedOnShared,
    costSpendableField as costSpendableFieldShared,
    costSpendableOn as costSpendableOnShared,
    type CoreRemovalAttempt,
    type CoreRemovalCapacity,
} from "../../../shared/rules/coreGate"

export type { CoreRemovalAttempt, CoreRemovalCapacity }
export { coreProtectionFloor, coreProtectionLeaveFloor, coreProtectedBy } from "../../../shared/rules/coreGate"

export function coreRemovalCapacity(state: GameState, a: CoreRemovalAttempt): CoreRemovalCapacity {
    return coreRemovalCapacityShared(state, a, state.currentEffectSource)
}

export function coreRemovalAllowed(state: GameState, a: CoreRemovalAttempt): number {
    return coreRemovalAllowedShared(state, a, state.currentEffectSource)
}

// 効果・支払いで対象からコアを取る個数と[ソウルコア]込みかを1箇所で決める補助（BS41-031 の exceptSoulCore 等）。
// 通常コアの上限が0で[ソウルコア]だけ取れるときは、聞かずに[ソウルコア]だけを取る
export function planCoreRemovalTake(
    state: GameState,
    a: CoreRemovalAttempt,
    opts?: { includeSoul?: boolean | undefined; excludeSoul?: boolean | undefined; maxTotal?: number | undefined },
): { total: number; normal: number; soul: boolean } {
    const cap = coreRemovalCapacity(state, a)
    const allowedTotal = Math.min(coreRemovalAllowed(state, a), opts?.maxTotal ?? Infinity)
    const normalCap = Math.min(cap.normal, allowedTotal)
    const canSoul = cap.soul && opts?.excludeSoul !== true && allowedTotal > 0
    const total = Math.min(a.amount, canSoul ? allowedTotal : normalCap)
    if (total <= 0) return { total: 0, normal: 0, soul: false }
    const takeSoul = canSoul && (opts?.includeSoul === true || total > normalCap)
    const normal = Math.min(normalCap, total - (takeSoul ? 1 : 0))
    return { total: normal + (takeSoul ? 1 : 0), normal, soul: takeSoul }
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
