// 効果が1つ終わった区切りと召喚の完了時に行うルール処理（継続効果の組み直し → Lv1 コスト割れの消滅 →
// 合体条件・合体数上限のブレイヴ分離）。Q29669・Q29690・Q5273（2026-12-14 ユーザー確認・#1217）、
// 合体分離の公式回答 2026-12-08（#885）
import type { GameState } from "../type"
import { refreshLevelAsOverrides } from "./state/continuous"
import { enforceCoreCaps } from "./coreCap"
import { sweepLevelCostDepletion } from "./EffectModules"
import { separateBravesLostCondition, separateBravesOverLimit } from "./braveConditionGate"

// 選択待ちで止まっている間・勝敗確定後は何もしない。
// ルール処理の消滅・誘発が効果の中と誤認されて遅らされないよう、実行中は currentEffectSource を一時退避する
export function settleRuleProcessing(state: GameState): void {
    if (state.winner || state.pendingChoice) return
    const prevSource = state.currentEffectSource
    delete state.currentEffectSource
    try {
        refreshLevelAsOverrides(state)
        enforceCoreCaps(state)
        if (state.winner || state.pendingChoice) return
        sweepLevelCostDepletion(state)
        separateBravesLostCondition(state)
        separateBravesOverLimit(state)
    } finally {
        if (prevSource !== undefined) state.currentEffectSource = prevSource
        else delete state.currentEffectSource
    }
}
