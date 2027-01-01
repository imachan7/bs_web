// 「BP／コスト合計○○まで相手のスピリットを好きなだけ疲労させる」（exhaust の budget 軸）。
// 選び方は budgetPick.ts（designate の budget と共有。cost は印刷のコスト）。非対話は回復状態を先に
import type { ActionCtx } from "./types"
import { getCard, log } from "../GameState"
import { exhaustSpirit, pickEnemyCandidates } from "../EffectModules"
import { effectiveBp } from "../../../../shared/rules"
import { recordTargets } from "../record"
import type { EffectAction } from "../../type"
import { pickWithinBudget } from "./budgetPick"
import { exhaustCauseOf } from "./filter"

type ExhaustAction = Extract<EffectAction, { type: "exhaust" }>

export function exhaustWithinBudget(ctx: ActionCtx, action: ExhaustAction): void {
    const { state, owner, opp, sourceName, srcColors, srcType } = ctx
    const byCost = action.budget!.by === "cost"
    const chosen = pickWithinBudget(ctx, action.choosing === true, action.chosenIds ?? [], {
        budget: action.budget!.amount,
        unitLabel: byCost ? "コスト" : "BP",
        verb: "疲労させる",
        noneLabel: "疲労させない",
        what: "スピリット",
        weightOf: (s) => (byCost ? getCard(s.cardId).cost : effectiveBp(state, opp, s)),
        candidates: () => pickEnemyCandidates(state, opp, owner, Infinity, () => true, srcColors, srcType, "exhaust", action.filter, action.pierce), // 疲労状態も選べる（確定規則298行目）。filter はアルティメット限定（PX14-08）等
        prefer: (cands) => cands.filter((s) => !s.isRested), // 非対話は回復状態を先に（疲労済みは予算が余ったときだけ）
        resume: (ids) => ({ ...action, choosing: true as const, chosenIds: ids }),
    })
    if (chosen === null) return
    if (chosen.length === 0) {
        log(state, `${sourceName}：疲労させられる対象がいなかった。`)
        return
    }
    for (const id of chosen) {
        const s = [...state.players[opp].field.spirits, ...state.players[opp].field.ultimates].find((x) => x.instanceId === id)!
        const wasRested = s.isRested
        exhaustSpirit(state, opp, s, exhaustCauseOf(ctx, "targeted", action.pierce !== undefined ? { pierce: action.pierce } : undefined))
        log(state, wasRested ? `${sourceName}：${getCard(s.cardId).name}はすでに疲労している。` : `${sourceName}：${getCard(s.cardId).name}は疲労した。`)
    }
    recordTargets(state, chosen)
}
