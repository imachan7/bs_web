// 効果の解決中だけ相手のスピリット／アルティメットすべての効果を無効にする（G46-16・BS46-094。Q25594・Q25597）。
// ほかのアクションからも包んで呼べるよう、本体を関数で受ける（BS47-029 等からも共用できる形）。
// 0) 無効にする前に、相手のスピリット／アルティメット1体ごとに「払って受けないか」を確認する（Q13957）
// 1) 無効にできる相手（盤面耐性・払って受けないを持たない個体）を全員まとめて確定する（並び順による結果変化を防ぐ）
// 2) まとめて negatedDuringAction を立て、継続効果を再計算する（他個体への装甲・バウンス耐性付与も落ちる）
// 3) fn() を実行し、finally で印を外して継続効果を再計算で元に戻す
import type { ActionCtx } from "./types"
import type { EffectAction } from "../../type"
import type { PickedTargets } from "../../types/effectAction"
import { boardResistanceAgainst } from "../../../../shared/rules"
import { attemptOf } from "./filter"
import { findSpiritAny, gateTargetedApply } from "../EffectModules"
import { getCard, log } from "../GameState"
import { refreshLevelAsOverrides } from "../state/continuous"

type NegateDuringResolveAction = EffectAction & {
    negateResolvedExcludedIds?: string[]
    negateProgress?: PickedTargets
}

// 無効化段の「払って受けない」確認を1体ずつ済ませる。確認で中断したら null、完了したら外す個体一覧と確認済み印付き action を返す
export function resolveNegateDuringResolve<A extends NegateDuringResolveAction>(
    ctx: ActionCtx,
    action: A,
): { excludedIds: string[]; action: A } | null {
    if (action.negateResolvedExcludedIds !== undefined) {
        return { excludedIds: action.negateResolvedExcludedIds, action }
    }
    const { state, opp, self, sourceName } = ctx
    const negateAttempt = attemptOf(ctx, "other", "area")
    const oppField = state.players[opp].field
    const ids =
        action.negateProgress?.ids ??
        [...oppField.spirits, ...oppField.ultimates]
            .filter((inst) => inst.negatedDuringAction !== true && boardResistanceAgainst(state, opp, inst, negateAttempt) === null)
            .map((inst) => inst.instanceId)
    const passed = [...(action.negateProgress?.passed ?? [])]
    const failed = [...(action.negateProgress?.failed ?? [])]
    for (const id of ids) {
        if (passed.includes(id) || failed.includes(id)) continue
        const found = findSpiritAny(state, id)
        if (!found || found.pid !== opp) {
            failed.push(id)
            continue
        }
        const resume = {
            ...action,
            negateProgress: { ids, passed, failed },
        } as unknown as EffectAction
        const r = gateTargetedApply(state, opp, found.inst, negateAttempt, resume, self, sourceName)
        if (r === "asked") return null
        if (r) {
            log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`)
            failed.push(id)
        } else {
            passed.push(id)
        }
    }
    const { negateProgress: _np, ...rest } = action
    return { excludedIds: failed, action: { ...rest, negateResolvedExcludedIds: failed } as A }
}

export function withOpponentEffectsNegated<T>(ctx: ActionCtx, excludedIds: string[], fn: () => T): T {
    const { state, opp } = ctx
    const negateAttempt = attemptOf(ctx, "other", "area")
    const oppField = state.players[opp].field
    const targets = [...oppField.spirits, ...oppField.ultimates].filter(
        (inst) =>
            inst.negatedDuringAction !== true &&
            !excludedIds.includes(inst.instanceId) &&
            boardResistanceAgainst(state, opp, inst, negateAttempt) === null,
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
