// 概念: 手札からの召喚コストを「このターン1枚だけ」変える期間つき効果の使い切り（BS23-003・084）。コストの計算側は shared/cost.ts・shared/rules/activation.ts
import { noteCoverage } from "../../../shared/coverage"
import { canDiscardHand } from "../../../shared/rules"
import { applySummonHandCost, askSummonHandCostChoice, summonHandCostNeed } from "./summonHandCost"
import { extraExcludeCountSum, extraExcludeHasChoice, extraExcludeSatisfies, pickAutoSummonExtraExclude } from "../../../shared/rules/summonExtraExclude"
import type { CardData, EffectAction, GameState, PlayerId, PlayerRuleDef, SummonExtraCostAnswer } from "../type"
import { getCard, log, suspend } from "./GameState"
import { matchesPick } from "./actions/revealAction"
import { takeFromTrash, trashTakeableByEffect } from "./zones/trash"

function consumeRule(state: GameState, pid: PlayerId, match: (rule: PlayerRuleDef) => boolean): void {
    const at = state.timedEffects.findIndex((r) => r.target.kind === "player" && r.target.pid === pid && r.content.some((c) => c.type === "playerRule" && match(c.rule)))
    if (at !== -1) state.timedEffects.splice(at, 1)
}

// 召喚の宣言で対象が決まる（Q4458）ので、該当するカードを召喚した時点で使い切る
export function consumeSummonCostSetOnce(state: GameState, pid: PlayerId, card: CardData): void {
    consumeRule(state, pid, (r) => r.type === "summonCostSetOnceForPid" && r.cardType === card.type && card.name.includes(r.nameContains))
}

// ネクサスを疲労させて払ったら、その1枚で使い切る（Q25255）
export function consumeSummonPayByNexusExhaust(state: GameState, pid: PlayerId): void {
    consumeRule(state, pid, (r) => r.type === "summonPayByNexusExhaustForPid")
}

export function consumeHandCostDelta(state: GameState, pid: PlayerId, cardId: string): void {
    for (const r of state.timedEffects) {
        if (r.target.kind !== "player" || r.target.pid !== pid) continue
        for (const c of r.content) {
            if (c.type !== "playerRule" || c.rule.type !== "handCostDeltaForPid" || !c.rule.cardIds) continue
            const idx = c.rule.cardIds.indexOf(cardId)
            if (idx !== -1) c.rule.cardIds.splice(idx, 1)
        }
    }
}

// summonExtraDiscard／flashSummonFromHand(discardHandCost)：破棄する手札のインデックス（召喚するカード自身・コストの手札破棄で使うカードは除く）。
// indices 省略時は条件に合う手札の末尾から自動で選ぶ（UI で選ばせるまでの簡略化。AI・手元からの召喚が通る）
export function summonExtraDiscardPlan(state: GameState, pid: PlayerId, handIndex: number, card: CardData, indices?: number[], costDiscardIndices?: number[], flashDiscardCount?: number): { error: string } | { indices: number[] } {
    const extra = card.effects.find((e) => e.kind === "summonExtraDiscard")
    const count = extra !== undefined && extra.kind === "summonExtraDiscard" ? extra.count : (flashDiscardCount ?? 0)
    const cardType = extra !== undefined && extra.kind === "summonExtraDiscard" ? extra.cardType : undefined
    if (count <= 0) return { indices: [] }
    if (flashDiscardCount !== undefined && flashDiscardCount > 0 && !canDiscardHand(state, pid)) {
        return { error: "手札を破棄できないため召喚できません" }
    }
    const hand = state.players[pid].hand
    const ok = (i: number) => i !== handIndex && hand[i] !== undefined && (cardType === undefined || getCard(hand[i]!).type === cardType) && !(costDiscardIndices ?? []).includes(i)
    const picked = indices ?? hand.map((_, i) => i).filter(ok).slice(-count)
    if (picked.length !== count || new Set(picked).size !== picked.length || !picked.every(ok)) {
        return { error: `手札の${cardType === "spirit" ? "スピリット" : ""}カード${count}枚を${summonHandCostNeed(card)?.exclude ? "ゲームから除外し" : "破棄し"}なければ召喚できません` }
    }
    return { indices: picked }
}

// summonExtraExclude（CB06-041 Q13349・Q13350）：召喚の追加コストとしてトラッシュからゲームから除外できる候補のインデックス
export function summonExtraExcludeCandidates(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    reservedTrashIndices?: readonly number[],
): { count: number; eligible: number[] } | null {
    const extra = card.effects.find((e) => e.kind === "summonExtraExclude")
    if (extra === undefined || extra.kind !== "summonExtraExclude") return null
    const trash = state.players[pid].trashCards
    const reserved = new Set(reservedTrashIndices ?? [])
    const eligible = trash
        .map((_, i) => i)
        .filter((i) => !reserved.has(i) && trash[i] !== undefined && trashTakeableByEffect(state, trash[i]!, pid, pid, card.cardId) && matchesPick(trash[i]!, extra.pick, undefined, card.cardId, state, pid))
    return { count: extra.count, eligible }
}

// summonExtraExclude（CB06-041 Q13349・Q13350）：召喚の追加コストとしてトラッシュからゲームから除外するカードのインデックス。
// indices 省略時（AI・候補がちょうど必要枚数のとき・非対話テスト）は2枚分扱いを優先して少ない枚数で自動で選ぶ
export function summonExtraExcludePlan(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    indices?: number[],
    reservedTrashIndices?: readonly number[],
): { error: string } | { indices: number[] } {
    const cand = summonExtraExcludeCandidates(state, pid, card, reservedTrashIndices)
    if (cand === null) return { indices: [] }
    const eligibleSet = new Set(cand.eligible)
    if (indices === undefined) {
        const auto = pickAutoSummonExtraExclude(state, pid, card, cand.eligible, cand.count)
        if (auto === null) {
            return { error: `トラッシュのカード${cand.count}枚をゲームから除外しなければ召喚できません` }
        }
        return { indices: auto }
    }
    if (
        new Set(indices).size !== indices.length ||
        !indices.every((i) => eligibleSet.has(i)) ||
        !extraExcludeSatisfies(state, pid, card, indices, cand.count)
    ) {
        return { error: `トラッシュのカード${cand.count}枚をゲームから除外しなければ召喚できません` }
    }
    return { indices }
}

// 効果による召喚で summonExtraExclude を持つカードを出すとき、対話ありで候補に選ぶ余地があれば1枚ずつ選ばせる
export function askSummonExtraExcludeChoice(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    buildResume: (picked: number[]) => EffectAction,
    selfInstanceId: string | null,
    picked?: readonly number[],
    reservedTrashIndices?: readonly number[],
): { status: "asked" } | { status: "ready"; indices: number[] } {
    const cand = summonExtraExcludeCandidates(state, pid, card, reservedTrashIndices)
    if (cand === null) return { status: "ready", indices: [] }
    const chosen = [...(picked ?? [])]
    if (!state.interactiveTargets) {
        const satisfied = extraExcludeSatisfies(state, pid, card, chosen, cand.count)
        const plan = summonExtraExcludePlan(state, pid, card, satisfied ? chosen : undefined, reservedTrashIndices)
        return { status: "ready", indices: "indices" in plan ? plan.indices : [] }
    }
    if (extraExcludeSatisfies(state, pid, card, chosen, cand.count)) return { status: "ready", indices: chosen }
    const chosenSet = new Set(chosen)
    const remaining = cand.eligible.filter((i) => !chosenSet.has(i))
    const chosenCount = extraExcludeCountSum(state, pid, card, chosen)
    const needMore = cand.count - chosenCount
    if (!extraExcludeHasChoice(state, pid, card, remaining, needMore)) {
        return { status: "ready", indices: [...chosen, ...remaining] }
    }
    suspend(state, {
        pid,
        kind: "card",
        cardZone: "trash",
        candidates: [],
        prompt: `${card.name}の召喚：ゲームから除外するトラッシュのカードを選んでください（${chosenCount}/${cand.count}枚分）`,
        cardIndices: remaining,
        optional: false,
        action: buildResume(chosen),
        selfInstanceId,
    })
    return { status: "asked" }
}

export function noteSummonExtraExclude(card: CardData): void {
    noteCoverage(card.effects.find((e) => e.kind === "summonExtraExclude"), "summonExtraExclude")
}

// summonExtraExclude の実行：降順のインデックス列に従ってトラッシュから除外し、ログを残す
export function applySummonExtraExclude(state: GameState, pid: PlayerId, card: CardData, excludeIndices: number[]): void {
    if (excludeIndices.length === 0) return
    const player = state.players[pid]
    noteSummonExtraExclude(card)
    const excludedIds: string[] = []
    for (const i of [...excludeIndices].sort((a, b) => b - a)) {
        const removed = takeFromTrash(state, pid, i, { effectOf: pid, sourceCardId: card.cardId })
        if (removed !== null) {
            player.excludedCards.push(removed)
            excludedIds.push(removed)
        }
    }
    log(state, `${player.name}は召喚の追加コストとしてトラッシュのカード${excludedIds.length}枚をゲームから除外した。`)
}

export function applyAutoSummonExtraExclude(state: GameState, pid: PlayerId, card: CardData): void {
    const plan = summonExtraExcludePlan(state, pid, card)
    if ("indices" in plan && plan.indices.length > 0) applySummonExtraExclude(state, pid, card, plan.indices)
}

// 効果による召喚の追加コスト（トラッシュの除外 → 手札）の共通の入口。支払いとカードの移動より前に
// settle → ask の順で呼び、召喚が確定したところで pay を呼ぶ。答えは action に載せて運ぶ
export function settleSummonExtraCostAnswer<T extends SummonExtraCostAnswer>(action: T, chosenCardIndex: number | undefined): T {
    if (chosenCardIndex === undefined || (!action.askingExtraExclude && !action.askingHandCost)) return action
    const { askingExtraExclude, askingHandCost, ...rest } = action
    return {
        ...rest,
        ...(askingExtraExclude ? { extraExcludeTrashIndices: [...(action.extraExcludeTrashIndices ?? []), chosenCardIndex] } : {}),
        ...(askingHandCost ? { handCostIndices: [...(action.handCostIndices ?? []), chosenCardIndex] } : {}),
    } as T
}

export function askSummonExtraCosts(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    carried: SummonExtraCostAnswer,
    buildResume: (answer: SummonExtraCostAnswer) => EffectAction,
    selfInstanceId: string | null = null,
    reservedTrashIndices?: readonly number[],
): SummonExtraCostAnswer | "asked" {
    const trash = askSummonExtraExcludeChoice(state, pid, card, (picked) => buildResume({ extraExcludeTrashIndices: picked, askingExtraExclude: true }), selfInstanceId, carried.extraExcludeTrashIndices, reservedTrashIndices)
    if (trash.status === "asked") return "asked"
    const trashAnswer = trash.indices.length > 0 ? { extraExcludeTrashIndices: trash.indices } : {}
    const hand = askSummonHandCostChoice(state, pid, card, (picked) => buildResume({ ...trashAnswer, handCostIndices: picked, askingHandCost: true }), carried.handCostIndices)
    if (hand.status === "asked") return "asked"
    return { ...trashAnswer, ...(hand.indices.length > 0 ? { handCostIndices: hand.indices } : {}) }
}

// removedTrashIndex／removedHandIndex＝召喚するカード自身を先に抜いた位置（後ろの添字を1つ詰める）
export function paySummonExtraCosts(state: GameState, pid: PlayerId, card: CardData, answer: SummonExtraCostAnswer, removed: { trash?: number; hand?: number } = {}): void {
    const shift = (indices: number[], at: number | undefined): number[] => (at === undefined ? indices : indices.map((i) => (i > at ? i - 1 : i)))
    applySummonExtraExclude(state, pid, card, shift(answer.extraExcludeTrashIndices ?? [], removed.trash))
    applySummonHandCost(state, pid, card, answer.handCostIndices && shift(answer.handCostIndices, removed.hand))
}

