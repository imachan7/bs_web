// 【トリガーカウンター】の効果が参照する「ヒットしたカードのコスト」を、効果を解決する前に絞り込みの数値へ置き換える。
// 参照するカードは action で運ぶ（uTriggerCounterUse／useMagicCard の hitCardId）。ヒットした札が分からない再入（無効化・付け替えの再開）は 0 として扱う
import type { EffectAction, IfCond, TargetFilter } from "../type"
import { matchesPick } from "./actions/revealAction"

// moveCards の hitCardOnly（「ヒットしたカード1枚を」）も同じ形で、ヒットした札だけを onlyCardIds に置き換える。
// countCounter:"uTriggerAttackerCost"（BS39-RV020）はUトリガーを発揮したアルティメットのコスト（attackerCost）で count に置き換える
export function withCounterHitCost(a: EffectAction, hitCost: number | undefined, hitCardId?: string, attackerCost?: number): EffectAction {
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withCounterHitCost(x, hitCost, hitCardId, attackerCost)) }
    if (a.type === "if") return { ...a, ...(a.cond === undefined ? {} : { cond: resolveHitCardCond(a.cond, hitCardId) }), then: withCounterHitCost(a.then, hitCost, hitCardId, attackerCost), ...(a.else !== undefined ? { else: withCounterHitCost(a.else, hitCost, hitCardId, attackerCost) } : {}) }
    if (a.type === "moveCards" && a.hitCardOnly) return { ...a, onlyCardIds: hitCardId === undefined ? [] : [hitCardId] }
    if ("countCounter" in a && a.countCounter === "uTriggerAttackerCost") {
        const { countCounter: _cc, ...rest } = a as EffectAction & { countCounter?: unknown; count?: number }
        const base = typeof rest.count === "number" ? rest.count : 1
        return { ...rest, count: base * (attackerCost ?? 0) } as EffectAction
    }
    const filter = ("filter" in a ? a.filter : undefined) as TargetFilter | undefined
    if (filter?.maxCostPer?.counter !== "uTriggerHitCardCost") return a
    const { maxCostPer, ...rest } = filter
    return { ...a, filter: { ...rest, cost: { ...rest.cost, max: (rest.cost?.max ?? 0) + maxCostPer.amount * (hitCost ?? 0) } } } as EffectAction
}

// timedEffect の target:"event"（BS29-080-1）に、解決中の出来事の主語を action 自体へ印付けする。
// ctx.resolve は targetInstanceId を引き継がない（if／sequence の中に入ると落ちる）ため、
// 主語は action に載せて運ぶ。主語が無ければそのまま返す。stampUTriggerHit と同じ木走査
export function withEventTarget(a: EffectAction, targetInstanceId?: string): EffectAction {
    if (targetInstanceId === undefined) return a
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withEventTarget(x, targetInstanceId)) }
    if (a.type === "if") return { ...a, then: withEventTarget(a.then, targetInstanceId), ...(a.else !== undefined ? { else: withEventTarget(a.else, targetInstanceId) } : {}) }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withEventTarget(x, targetInstanceId)) })) }
    if (a.type === "pay") return { ...a, cost: withEventTarget(a.cost, targetInstanceId), then: withEventTarget(a.then, targetInstanceId) }
    if (a.type === "timedEffect" && a.target === "event") return { ...a, eventTargetInstanceId: targetInstanceId }
    return a
}

// if の cond 内の uTriggerHitCard（BS28-082）を、ヒットした札で真偽へ置き換える。
// 合えば allOf:[]（真）、合わなければ／ヒットした札が分からない再入は anyOf:[]（偽）。
// allOf／anyOf の中も再帰で見る。ほかの cond はそのまま
function resolveHitCardCond(cond: IfCond, hitCardId: string | undefined): IfCond {
    if ("uTriggerHitCard" in cond) {
        return hitCardId !== undefined && matchesPick(hitCardId, cond.uTriggerHitCard) ? { allOf: [] } : { anyOf: [] }
    }
    if ("allOf" in cond) return { allOf: cond.allOf.map((c) => resolveHitCardCond(c, hitCardId)) }
    if ("anyOf" in cond) return { anyOf: cond.anyOf.map((c) => resolveHitCardCond(c, hitCardId)) }
    return cond
}
