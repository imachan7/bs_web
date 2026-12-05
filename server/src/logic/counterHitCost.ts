// 【トリガーカウンター】の効果が参照する「ヒットしたカードのコスト」を、効果を解決する前に絞り込みの数値へ置き換える。
// 参照するカードは action で運ぶ（uTriggerCounterUse／useMagicCard の hitCardId）。ヒットした札が分からない再入（無効化・付け替えの再開）は 0 として扱う
import type { EffectAction, TargetFilter } from "../type"

// moveCards の hitCardOnly（「ヒットしたカード1枚を」）も同じ形で、ヒットした札だけを onlyCardIds に置き換える
export function withCounterHitCost(a: EffectAction, hitCost: number | undefined, hitCardId?: string): EffectAction {
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withCounterHitCost(x, hitCost, hitCardId)) }
    if (a.type === "if") return { ...a, then: withCounterHitCost(a.then, hitCost, hitCardId), ...(a.else !== undefined ? { else: withCounterHitCost(a.else, hitCost, hitCardId) } : {}) }
    if (a.type === "moveCards" && a.hitCardOnly) return { ...a, onlyCardIds: hitCardId === undefined ? [] : [hitCardId] }
    const filter = ("filter" in a ? a.filter : undefined) as TargetFilter | undefined
    if (filter?.maxCostPer?.counter !== "uTriggerHitCardCost") return a
    const { maxCostPer, ...rest } = filter
    return { ...a, filter: { ...rest, cost: { ...rest.cost, max: (rest.cost?.max ?? 0) + maxCostPer.amount * (hitCost ?? 0) } } } as EffectAction
}
