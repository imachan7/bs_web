// 期間の書かれていない効果（endsOnCardSwap: true）の解除（F51-6・Q8050）。
// instanceId を保ったまま cardId を差し替える所（kourin.ts・handSwap.ts（change.ts を含む））から呼ぶ
import type { GameState } from "../../type"
import { refreshLevelAsOverrides } from "./continuous"

// 印の無い記録（「このターンの間」など）は残す
export function clearCardSwapTimedEffects(state: GameState, instanceId: string): void {
    const before = state.timedEffects.length
    state.timedEffects = state.timedEffects.filter(
        (r) => !(r.endsOnCardSwap === true && r.target.kind === "instance" && r.target.instanceId === instanceId),
    )
    if (state.timedEffects.length !== before) refreshLevelAsOverrides(state)
}
