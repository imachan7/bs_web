// 効果の解決中だけ相手のスピリット／アルティメットすべての効果を無効にする（G46-16・BS46-094。Q25594・Q25597）。
// ほかのアクションからも包んで呼べるよう、本体を関数で受ける（BS47-029 等からも共用できる形）。
// 1) まず無効にできる相手（この効果の耐性を持たない個体）を全員まとめて確定する（並び順による結果変化を防ぐ）
// 2) まとめて negatedDuringAction を立て、継続効果を再計算する（他個体への装甲・バウンス耐性付与も落ちる）
// 3) fn() を実行し、finally で印を外して継続効果を再計算で元に戻す
import type { ActionCtx } from "./types"
import { attemptOf } from "./filter"
import { isResisted } from "../EffectModules"
import { refreshLevelAsOverrides } from "../state/continuous"

export function withOpponentEffectsNegated<T>(ctx: ActionCtx, fn: () => T): T {
    const { state, opp } = ctx
    const negateAttempt = attemptOf(ctx, "other", "area")
    const oppField = state.players[opp].field
    const targets = [...oppField.spirits, ...oppField.ultimates].filter(
        (inst) => inst.negatedDuringAction !== true && !isResisted(state, opp, inst, negateAttempt),
    )
    if (targets.length === 0) return fn()
    for (const inst of targets) inst.negatedDuringAction = true
    refreshLevelAsOverrides(state)
    try {
        return fn()
    } finally {
        for (const inst of targets) delete inst.negatedDuringAction
        refreshLevelAsOverrides(state)
    }
}
