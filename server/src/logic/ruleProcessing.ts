// 効果が1つ終わった区切りと召喚の完了時に行うルール処理（継続効果の組み直し → Lv1 コスト割れの消滅 →
// 合体条件・合体数上限のブレイヴ分離）。Q29669・Q29690・Q5273（2026-12-14 ユーザー確認・#1217）、
// 合体分離の公式回答 2026-12-08（#885）
import type { GameState } from "../type"
import { opponentHandLimitFor } from "../../../shared/rules/handGate"
import { handImmuneFor } from "../../../shared/rules/handImmunity"
import { noteCoverage } from "../../../shared/coverage"
import { getCard } from "./GameState"
import { refreshLevelAsOverrides } from "./state/continuous"
import { enforceCoreCaps } from "./coreCap"
import { resolveAction, sweepLevelCostDepletion } from "./EffectModules"
import { separateBravesLostCondition, separateBravesOverLimit } from "./braveConditionGate"

// F44-11（BS44-030 Lv2-3）：すでに上限を超えている相手の手札を上限まで破棄する（手札耐性があれば破棄しない。Q7194）
function enforceHandLimits(state: GameState): void {
    for (const pid of ["p1", "p2"] as const) {
        if (state.winner || state.pendingChoice) return
        const limit = opponentHandLimitFor(state, pid)
        if (limit === null) continue
        if (state.players[pid].hand.length <= limit.max) continue
        const srcCard = getCard(limit.source.cardId)
        if (handImmuneFor(state, pid, srcCard.type)) continue
        noteCoverage(limit.effect, "globalConstraint")
        state.resumeEffectDefId = limit.effect.id
        resolveAction(
            state,
            limit.sourcePid,
            limit.source,
            { type: "discard", from: "hand", side: "opponent", downTo: limit.max },
            undefined,
            srcCard.colors,
            srcCard.type,
            undefined,
            undefined,
            limit.source.cardId,
            undefined,
            undefined,
            limit.source.instanceId,
        )
    }
}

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
        enforceHandLimits(state)
        if (state.winner || state.pendingChoice) return
        sweepLevelCostDepletion(state)
        separateBravesLostCondition(state)
        separateBravesOverLimit(state)
    } finally {
        if (prevSource !== undefined) state.currentEffectSource = prevSource
        else delete state.currentEffectSource
    }
}
