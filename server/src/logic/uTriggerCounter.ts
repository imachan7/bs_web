// 【トリガーカウンター】（ヒットされた側が手札から払って使うマジック）の候補と使用。窓の手順は uTrigger.ts（ULTIMATE_PLAN C6〜C8）
import type { CardData, EffectDef, GameState, PlayerId } from "../type"
import type { ActionCtx } from "./actions/types"
import { getCard, log } from "./GameState"
import { effectiveCost } from "../../../shared/cost"
import { magicUseRestriction } from "./RuleValidator"
import { beginMagicUse } from "./magic/inUse"
import { canPayMagicCost, payMagicCostThenResolve } from "./magic/payThenResolve"
import { matchesPick } from "./actions/revealAction"
import { clearUTriggerHitter } from "../../../shared/rules/uTrigger"

type CounterEntry = Extract<EffectDef, { kind: "magic" }>

export function counterEntryOf(card: CardData): CounterEntry | undefined {
    return card.effects.find((e): e is CounterEntry => e.kind === "magic" && e.timing === "triggerCounter")
}

// 手札のうち今使えるもの（同じカードが複数枚あっても1つ）。払えること・マジックの使用制限に当たらないことを見る。
// 簡略化：効果本体が解決できるかは見ない（バーストの thenPay と同じ）
export function counterCandidates(state: GameState, pid: PlayerId): string[] {
    const ids: string[] = []
    for (const cardId of state.players[pid].hand) {
        const card = getCard(cardId)
        if (ids.includes(cardId) || counterEntryOf(card) === undefined) continue
        if (magicUseRestriction(state, pid, card, "flash") !== null) continue
        if (!canPayMagicCost(state, pid, effectiveCost(state, pid, card))) continue
        ids.push(cardId)
    }
    return ids
}

// ガードになるか：ヒットした札が guardIfHitCard に合うか（C8）
export function guardsHit(card: CardData, hitCardId: string): boolean {
    const pick = counterEntryOf(card)?.guardIfHitCard
    return pick !== undefined && matchesPick(hitCardId, pick)
}

// 使用者は ctx.opp（ヒットされた側）。手札から抜いて使用中に置き、払って効果を解決し、トラッシュへ置く
export function useTriggerCounter(ctx: ActionCtx, action: Extract<import("../type").EffectAction, { type: "uTriggerCounterUse" }>): void {
    const { state, opp } = ctx
    const player = state.players[opp]
    const index = player.hand.indexOf(action.cardId)
    const card = getCard(action.cardId)
    const entry = counterEntryOf(card)
    if (index === -1 || entry === undefined) return
    const cost = effectiveCost(state, opp, card)
    if (!canPayMagicCost(state, opp, cost)) return
    player.hand.splice(index, 1)
    log(state, `${player.name}は【トリガーカウンター】${card.name}を使用した。（コスト${cost}）`)
    beginMagicUse(state, opp, action.cardId)
    if (action.guard) clearUTriggerHitter(state, action.ultimateInstanceId)
    payMagicCostThenResolve(state, opp, action.cardId, cost, { type: "useMagicCard", cardId: action.cardId, timing: "triggerCounter", paidCost: true, inUse: true })
}
