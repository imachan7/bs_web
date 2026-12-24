// ターンのステップ順と、次のステップを決める共有ルール。
// サーバーのターン進行（PhaseManager）とクライアントのステップ表示（renderer・effectNotice）の双方から同じ順を読む。
import type { Phase, PlayerId } from "../../server/src/type"

export interface StepOrderState {
    phase: Phase
    turn: number
    turnPlayer: PlayerId
    extraMainStep?: boolean
    secondMainStep?: boolean
    gx08ExtraMain?: boolean
    inExtraAttackStep?: boolean
    swappedStepsPid?: PlayerId | null
}

export const NORMAL_STEP_ORDER: readonly Phase[] = ["start", "core", "draw", "refresh", "main", "attack", "end"]
// 【煌革命】（BS42-X05）：リフレッシュステップとアタックステップを入れ替えた進行順（Q6817）
export const SWAPPED_STEP_ORDER: readonly Phase[] = ["start", "core", "draw", "attack", "main", "refresh", "end"]

// そのターンのステップ順を返す
export function stepOrderFor(state: Pick<StepOrderState, "turnPlayer" | "swappedStepsPid">): readonly Phase[] {
    return state.swappedStepsPid === state.turnPlayer ? SWAPPED_STEP_ORDER : NORMAL_STEP_ORDER
}

// 現在の状態から、次に進むべきステップを返す（エンドステップの次は null）。
// 先攻1ターン目のアタックステップは存在しないため飛ばす。
// 追加のメインステップ・第2メインステップの後はアタックステップへ進まず、通常ターンはエンドへ、入れ替わりターンは本来のメインへ進む。
// 追加アタックステップ（BS10-008 等）の後は常にエンドステップへ進む。
export function nextStep(state: StepOrderState): Phase | null {
    if (state.phase === "attack" && state.inExtraAttackStep === true) return "end"
    if (state.phase === "main" && state.gx08ExtraMain === true) return "attack"
    if (state.phase === "main" && (state.extraMainStep === true || state.secondMainStep === true)) {
        return state.extraMainStep === true && state.swappedStepsPid === state.turnPlayer ? "main" : "end"
    }
    const order = stepOrderFor(state)
    const idx = order.indexOf(state.phase)
    if (idx < 0 || idx + 1 >= order.length) return null
    let next = order[idx + 1]!
    if (state.turn === 1 && next === "attack") {
        next = order[idx + 2] ?? "end"
    }
    return next
}

// 画面の通知キュー等でステップの前後比較に使う順番値
export function stepOrderIndex(state: StepOrderState, phaseOverride?: Phase): number {
    const phase = phaseOverride ?? state.phase
    if (phase === "main" && phaseOverride === undefined && (state.secondMainStep === true || state.extraMainStep === true)) {
        const order = stepOrderFor(state)
        const attackIdx = order.indexOf("attack")
        return (attackIdx >= 0 ? attackIdx : order.length - 1) + 0.5
    }
    return stepOrderFor(state).indexOf(phase)
}
