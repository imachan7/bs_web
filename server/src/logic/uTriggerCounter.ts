// 【トリガーカウンター】（ヒットされた側が手札から払って使うマジック／召喚するスピリット／ブレイヴ）の候補と使用。窓の手順は uTrigger.ts（ULTIMATE_PLAN C6〜C9）
import type { ActionRegistry } from "./actions/types"
import type { CardData, CardInstance, CardPick, EffectAction, EffectDef, GameState, PlayerId } from "../type"
import type { ActionCtx } from "./actions/types"
import { findInstanceAnywhere, getCard, log, pushResumeFrames } from "./GameState"
import { noteCoverage } from "../../../shared/coverage"
import { effectiveCost } from "../../../shared/cost"
import { magicUseRestriction } from "./magicUseRestriction"
import { beginMagicUse } from "./magic/inUse"
import { canPayMagicCost, payMagicCostThenResolve } from "./magic/payThenResolve"
import { magicTargetMissing } from "./magic/targetRequirement"
import { matchesPick } from "./actions/revealAction"
import { clearUTriggerHitter } from "../../../shared/rules/uTrigger"
import { triggerCounterFree } from "../../../shared/rules/triggerCounterFree"
import { resolveAction } from "./EffectModules"
import { flushSummonBatch, startSummonBatch, summonFromHandFreeCandidateMatches } from "./summon"
import { withCounterHitCost } from "./counterHitCost"
import { currentLevel, effectSources, handCardBanned, instBaseCost, isMagicCard } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { takeFromHand } from "./zones/hand"

type CounterEntry = Extract<EffectDef, { kind: "magic" }>
type SummonEntry = Extract<EffectDef, { kind: "triggerCounterSummon" }>

export function counterEntryOf(card: CardData): CounterEntry | undefined {
    return card.effects.find((e): e is CounterEntry => e.kind === "magic" && e.timing === "triggerCounter")
}

export function summonCounterEntryOf(card: CardData): SummonEntry | undefined {
    return card.effects.find((e): e is SummonEntry => e.kind === "triggerCounterSummon")
}

type HandGrant = Extract<EffectDef, { kind: "handTriggerCounterGrant" }>

// 手札のマジックに【トリガーカウンター】を与える継続効果（BS27-037）の発生源。書き込まず、判定のたびに見る
export function handCounterGrant(state: GameState, pid: PlayerId): HandGrant | undefined {
    for (const src of effectSources(state, pid)) {
        const level = currentLevel(src).level
        for (const e of getCard(src.cardId).effects) if (e.kind === "handTriggerCounterGrant" && entryActive(state, pid, src, e, level)) return e
    }
    return undefined
}

// 手札のカードの【トリガーカウンター】を判定するときに見るカード。もともと持たないマジックには与えた分（ガードだけ。元の効果は付かない）を足す
export function counterCardOf(state: GameState, pid: PlayerId, cardId: string): CardData {
    const card = getCard(cardId)
    const grant = isMagicCard(card, "hand", state, pid) && counterEntryOf(card) === undefined ? handCounterGrant(state, pid) : undefined
    if (grant === undefined) return card
    const entry: CounterEntry = { id: `${cardId}-grantedTC`, kind: "magic", keyword: "triggerCounter", timing: "triggerCounter", guardIfHitCard: grant.guardIfHitCard, action: { type: "sequence", actions: [] } }
    return { ...card, effects: [...card.effects, entry] }
}

// ガード判定に使うヒットした札の絞り込み
export function counterGuardPick(card: CardData): CardPick | undefined {
    return counterEntryOf(card)?.guardIfHitCard ?? summonCounterEntryOf(card)?.guardIfHitCard
}

// ダブルヒットのとき、使う側にヒットした札を選ばせる必要があるか（ガード判定か、効果がヒットした札のコストを読むとき。C8）
export function counterUsesHitCard(card: CardData): boolean {
    const entry = counterEntryOf(card) ?? summonCounterEntryOf(card)
    return entry !== undefined && (counterGuardPick(card) !== undefined || JSON.stringify(entry.action).includes("uTriggerHitCard") || JSON.stringify(entry.action).includes("hitCardOnly"))
}

// 手札から使う側のコスト。BS26-X02 の無償化は「コストを支払わずに使用できる」で、軽減ではなく0
// AI が窓で「払うつもりのある候補」だけを選ぶためにも読む（legalMoves.ts）
export const magicCounterCost = (state: GameState, pid: PlayerId, card: CardData): number => (triggerCounterFree(state, pid, "magic") ? 0 : effectiveCost(state, pid, card))

// 召喚は通常の召喚（ブレイヴは直接合体の選択・維持コア・転召を含む）をそのまま通す。無償化は summonedBy:"triggerCounter" を見る（summon.ts）。
// カードの種類で候補の絞りだけが変わる（ブレイヴ＝bravesOnly、スピリット＝通常のスピリット候補）
const counterSummon = (card: CardData): Extract<EffectAction, { type: "summon"; from: "hand" }> =>
    card.type === "brave"
        ? { type: "summon", from: "hand", bravesOnly: true, payCost: true, summonedBy: "triggerCounter" }
        : { type: "summon", from: "hand", payCost: true, summonedBy: "triggerCounter" }

// 効果の対象を取る部分に対象がいないマジックは使えない（CONFIRMED_RULES §6）。ヒットした札のコストを読む効果は、ヒットした札のどれかで対象がいればよい。
// ヒットした札そのものを読む効果（uTriggerHitCard。BS28-082）も、札ごとに解決して判定する
// （targetMissing は if を読まないので、cond が偽に解決される札では「対象が無い」とはならず、使える札として残る）
function magicTargetsMissing(state: GameState, pid: PlayerId, card: CardData, entry: CounterEntry, hitCardIds: string[]): boolean {
    const ids: (string | undefined)[] = hitCardIds.length > 0 ? hitCardIds : [undefined]
    return ids.every((id) => magicTargetMissing(state, pid, { ...card, effects: [{ ...entry, action: withCounterHitCost(entry.action, id === undefined ? undefined : getCard(id).cost, id) }] }, "triggerCounter"))
}

// 手札のうち今使えるもの（同じカードが複数枚あっても1つ）。払えること・使用制限・対象の有無を見る。
export function counterCandidates(state: GameState, pid: PlayerId, hitCardIds: string[]): string[] {
    const ids: string[] = []
    for (const cardId of state.players[pid].hand) {
        if (handCardBanned(state, pid, cardId) !== null) continue
        const card = counterCardOf(state, pid, cardId)
        const magic = counterEntryOf(card)
        if (ids.includes(cardId) || (magic === undefined && summonCounterEntryOf(card) === undefined)) continue
        if (magic !== undefined) {
            if (magicUseRestriction(state, pid, card, "flash", undefined, true) !== null) continue
            if (!canPayMagicCost(state, pid, magicCounterCost(state, pid, card))) continue
            if (magicTargetsMissing(state, pid, card, magic, hitCardIds)) continue
        } else if (!summonFromHandFreeCandidateMatches(state, pid, null, counterSummon(card), cardId)) continue
        ids.push(cardId)
    }
    return ids
}

// ガードになるか：ヒットした札が guardIfHitCard に合うか（C8）
export function guardsHit(card: CardData, hitCardId: string): boolean {
    const pick = counterGuardPick(card)
    return pick !== undefined && matchesPick(hitCardId, pick)
}

// 使用者は ctx.opp（ヒットされた側）。マジックは手札から抜いて使用中に置き、払って効果を解決しトラッシュへ置く。
// スピリット／ブレイヴは通常の召喚の後で■を発揮し、召喚時効果はそのあとに並べる（C9）
export function useTriggerCounter(ctx: ActionCtx, action: Extract<EffectAction, { type: "uTriggerCounterUse" }>): void {
    const { state, opp } = ctx
    const player = state.players[opp]
    const index = player.hand.indexOf(action.cardId)
    const card = counterCardOf(state, opp, action.cardId)
    if (index === -1) return
    if (action.guard) clearUTriggerHitter(state, action.ultimateInstanceId)
    if (summonCounterEntryOf(card) !== undefined) {
        log(state, `${player.name}は【トリガーカウンター】${card.name}を召喚する。`)
        startSummonBatch(state)
        const before = counterSummoned(state, opp, action.cardId).map((i) => i.instanceId)
        const after: EffectAction = { type: "uTriggerCounterSummonAfter", cardId: action.cardId, before, ultimateInstanceId: action.ultimateInstanceId, ...(action.hitCardId !== undefined ? { hitCardId: action.hitCardId } : {}) }
        // 使うカードは選び終えているので、その手札の位置を選択済みとして渡す（同名が2枚あっても選ばせない）
        resolveAction(state, opp, null, counterSummon(card), undefined, card.colors, card.type, undefined, index, card.cardId)
        if (state.pendingChoice) pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: opp, action: after }])
        else resolveAction(state, opp, null, after, undefined, card.colors, card.type, undefined, undefined, card.cardId)
        return
    }
    if (counterEntryOf(card) === undefined) return
    const granted = getCard(action.cardId) !== card ? handCounterGrant(state, opp) : undefined
    if (granted) noteCoverage(granted, "handTriggerCounterGrant")
    const cost = magicCounterCost(state, opp, card)
    if (!canPayMagicCost(state, opp, cost)) return
    takeFromHand(state, opp, index)
    log(state, `${player.name}は【トリガーカウンター】${card.name}を使用した。（コスト${cost}）`)
    beginMagicUse(state, opp, action.cardId)
    // F5②（BS29-080-1）：ヒットさせたアルティメットの個体を、解決中の出来事の主語として timedEffect の target:"event" へ運ぶ
    payMagicCostThenResolve(
        state,
        opp,
        action.cardId,
        cost,
        { type: "useMagicCard", cardId: action.cardId, timing: "triggerCounter", paidCost: !triggerCounterFree(state, opp, "magic"), inUse: true, ...(action.hitCardId !== undefined ? { hitCardId: action.hitCardId } : {}), ...(action.ultimateInstanceId !== undefined ? { ultimateInstanceId: action.ultimateInstanceId } : {}) },
        { decline: { magicReturn: { cardId: action.cardId, to: "hand" }, ...(action.guard ? { restoreUTriggerHitter: action.ultimateInstanceId } : {}) } },
    )
}

const counterSummoned = (state: GameState, pid: PlayerId, cardId: string): CardInstance[] =>
    [...state.players[pid].field.spirits, ...state.players[pid].field.combinedBraves].filter((i) => i.cardId === cardId && i.summonedBy === "triggerCounter")

// 召喚したスピリット／ブレイヴの■。action.before は召喚の前から場にいた同名の個体（今回の召喚が成立したかを見分ける）。そのあと後回しにした召喚時効果を並べる
function summonCounterAfter(ctx: ActionCtx, action: Extract<EffectAction, { type: "uTriggerCounterSummonAfter" }>): void {
    const { state, owner } = ctx
    const summoned = counterSummoned(state, owner, action.cardId).find((i) => !action.before.includes(i.instanceId))
    const card = getCard(action.cardId)
    const entry = summonCounterEntryOf(card)
    if (summoned === undefined || entry === undefined) {
        flushSummonBatch(state, owner)
        return
    }
    noteCoverage(entry, "triggerCounterSummon")
    const hitCost = action.hitCardId === undefined ? undefined : getCard(action.hitCardId).cost
    const attacker = findInstanceAnywhere(state, action.ultimateInstanceId)
    const attackerCost = attacker ? instBaseCost(attacker) : 0
    ctx.resolve({ type: "sequence", actions: [withCounterHitCost(entry.action, hitCost, action.hitCardId, attackerCost), { type: "summonBatchFlush" }] }, { self: summoned, sourceColors: card.colors, sourceType: card.type })
}

export const uTriggerCounterHandlers = { uTriggerCounterSummonAfter: summonCounterAfter } satisfies Partial<ActionRegistry>
