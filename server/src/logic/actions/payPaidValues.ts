// 「〜することで」(pay)：払ったもの（スピリットのコスト・BP・色、ソウルコアの置き先など）の値を、後半（then）へ渡す
import type { CardInstance, CardType, Color, EffectAction, GameState, PlayerId, ResolvedTargetFilter, TargetFilter } from "../../type"
import { opponentOf } from "../GameState"
import { refreshLevelAsOverrides } from "../EffectModules"
import { effectiveBp, instBaseCost, instColors } from "../../../../shared/rules"
import { enemyDestroyCandidatesForPay, ownSideDestroyCandidates } from "./destroy"
import { ownSideBounceCandidates } from "./bounce"
import { moveSoulCoreDestinationCandidates, moveSoulCoreSourceInstance } from "./soulCoreEffects"
import { findSpiritAny } from "../EffectModules"
import { moveSoulCore as moveSoulCorePrimitive } from "../soulCore"
import { canPayResolve } from "./pay"

// then が払ったスピリットの値（合計コスト・実効BP・色）を要るか（BS11-076 の budget.atLeast・BS36-008 の budget.fromPaidBp・X13-17-e3 の CardPick）
export function needsPaidSpirit(then: EffectAction): boolean {
    return (then.type === "destroy" && (then.budget?.atLeast === "paidCost" || (then.budget?.by === "bp" && then.budget.fromPaidBp === true))) ||
        (then.type === "placeCores" && then.from === "paidSpirit") ||
        (then.type === "activateBurstIgnoringCondition" && (then.filter?.maxCostAsPaid === true || then.filter?.sameColorAsPaid === true)) ||
        (then.type === "moveCards" && then.pick?.exactColorAsPaid === true) ||
        (then.type === "timedEffect" && then.content.some((c) => c.type === "playerRule" && c.rule.type === "cantUseMagicForPid" && c.rule.colors === "paid"))
}

// 払うスピリットの値。合体中はブレイヴを含む合計コスト・実効BP（Q5874）・色（instBaseCost・effectiveBp・instColors）
export function paidValuesOf(state: GameState, owner: PlayerId, inst: CardInstance): { cost: number; bp: number; colors: Color[]; instanceId: string } {
    const instPid = findSpiritAny(state, inst.instanceId)?.pid ?? owner
    return { cost: instBaseCost(inst), bp: effectiveBp(state, instPid, inst), colors: instColors(inst), instanceId: inst.instanceId }
}

// 払ったスピリットの値を then に入れる。"paidCost"・fromPaidBp・maxCostAsPaid・sameColorAsPaid・colors:"paid" を数値・色へ置き換えるのはここだけ
export function bindPaidValues(then: EffectAction, paid: { cost: number; bp: number; colors: Color[]; instanceId: string }): EffectAction {
    // 払ったスピリットは破壊待機のまま場に残っている。そのコアを instanceId で指して渡す（効果の出口までコアは乗ったまま）
    if (then.type === "placeCores" && then.from === "paidSpirit") return { ...then, from: "destroyed", fromInstanceId: paid.instanceId }
    if (then.type === "destroy" && then.budget?.atLeast === "paidCost") return { ...then, budget: { ...then.budget, atLeast: paid.cost } }
    if (then.type === "destroy" && then.budget?.by === "bp" && then.budget.fromPaidBp === true) return { ...then, budget: { by: "bp", fromPaidBp: paid.bp } }
    if (then.type === "activateBurstIgnoringCondition" && then.filter !== undefined) {
        const { maxCostAsPaid, sameColorAsPaid, ...rest } = then.filter
        return {
            ...then,
            filter: {
                ...rest,
                ...(maxCostAsPaid === true ? { cost: { ...(typeof rest.cost === "object" ? rest.cost : {}), max: paid.cost } } : {}),
                ...(sameColorAsPaid === true ? { color: paid.colors } : {}),
            },
        }
    }
    if (then.type === "moveCards" && then.pick?.exactColorAsPaid === true) {
        const { exactColorAsPaid: _e, ...rest } = then.pick
        return { ...then, pick: { ...rest, exactColors: [...paid.colors] } }
    }
    if (then.type === "timedEffect" && then.content.some((c) => c.type === "playerRule" && c.rule.type === "cantUseMagicForPid" && c.rule.colors === "paid")) {
        return {
            ...then,
            content: then.content.map((c) =>
                c.type === "playerRule" && c.rule.type === "cantUseMagicForPid" && c.rule.colors === "paid"
                    ? { ...c, rule: { ...c.rule, colors: [...paid.colors] } }
                    : c,
            ),
        }
    }
    return then
}

// 払える個体（cost と同じ候補の出し方）のうち、then を値に置き換えたときに解決できるもの。
// 相手のスピリット合計が N 以上でないと N 以上の破壊は届かない（Q24868。相手0体は払えない＝Q4）
export function paidSpiritCandidates(
    state: GameState, owner: PlayerId, self: CardInstance | null, cost: EffectAction, then: EffectAction,
    srcColors: Color[] | undefined, srcType: CardType | undefined,
): CardInstance[] {
    let pool: CardInstance[] = []
    if (cost.type === "destroy" && cost.side === "own") pool = ownSideDestroyCandidates(state, owner, self?.instanceId, (cost.filter ?? {}) as unknown as ResolvedTargetFilter)
    else if (cost.type === "destroy" && cost.side === undefined && !cost.anySide) pool = enemyDestroyCandidatesForPay(state, owner, self?.instanceId, cost, srcColors, srcType)
    else if (cost.type === "return" && cost.to === "deckBottom" && cost.side === "own") pool = ownSideBounceCandidates(state, owner, self?.instanceId, (cost.filter ?? {}) as unknown as ResolvedTargetFilter, "deckTop")
    else if (cost.type === "return" && cost.to === "hand" && cost.side === "own") pool = ownSideBounceCandidates(state, owner, self?.instanceId, (cost.filter ?? {}) as unknown as ResolvedTargetFilter, "hand")
    const opp = state.players[opponentOf(owner)].field.spirits
    const oppTotal = opp.reduce((t, sp) => t + instBaseCost(sp), 0)
    return pool.filter((i) => {
        const paid = paidValuesOf(state, owner, i)
        // 「届くまで」の破壊は予算の判定（destroy の CHECKER は「以内」として読む）を通さず、相手の合計で見る
        if (then.type === "destroy" && then.budget?.atLeast === "paidCost") return opp.length > 0 && oppTotal >= paid.cost
        return canPayResolve(state, owner, self, bindPaidValues(then, paid), srcColors, srcType)
    })
}

// then が cost でソウルコアを移した元のコストを要るか（BS33-056-1）。移し元の今のコストを cost.max へ束縛して運ぶ
export function needsPaidSource(then: EffectAction): boolean {
    const filter = (then as { filter?: TargetFilter }).filter
    return filter?.maxCostOfPaidSource === true
}

export function bindPaidSourceCost(then: EffectAction, maxCost: number): EffectAction {
    const filter: TargetFilter = { ...(then as { filter?: TargetFilter }).filter }
    if (filter.maxCostOfPaidSource === true) {
        delete filter.maxCostOfPaidSource
        const prevMax = filter.cost?.max
        filter.cost = { ...filter.cost, max: prevMax === undefined ? maxCost : Math.min(prevMax, maxCost) }
    }
    return { ...then, filter } as EffectAction
}

export function paidSourceInstance(
    state: GameState, owner: PlayerId, self: CardInstance | null, cost: EffectAction,
): CardInstance | undefined {
    if (cost.type !== "moveSoulCore") return undefined
    return moveSoulCoreSourceInstance(state, owner, self, cost.fromFilter)
}

// then が cost でソウルコアを置いた先を要るか（BS32-062-2「そのスピリットのBP以下」・
// BS32-067-2「その自分のスピリットを回復させる」）。置き先は記録せず、then の写しに束縛して運ぶ
export function needsPaidDestination(then: EffectAction): boolean {
    const filter = (then as { filter?: TargetFilter }).filter
    return filter?.maxBpOfPaidDestination === true || filter?.paidDestination === true
}

// 置き先を then の写しに入れる。maxBpOfPaidDestination は maxBpOfInstance へ、
// paidDestination は instanceIn（既存があれば積集合）へ置き換えるのはここだけ
export function bindPaidDestination(then: EffectAction, instanceId: string): EffectAction {
    const filter: TargetFilter = { ...(then as { filter?: TargetFilter }).filter }
    if (filter.maxBpOfPaidDestination === true) {
        delete filter.maxBpOfPaidDestination
        filter.maxBpOfInstance = instanceId
    }
    if (filter.paidDestination === true) {
        delete filter.paidDestination
        filter.instanceIn = filter.instanceIn === undefined ? [instanceId] : filter.instanceIn.filter((id) => id === instanceId)
    }
    return { ...then, filter } as EffectAction
}

// 置き先候補のうち、その置き先で then が解決できるもの。then の成立は置いた後の盤面で決まる
// （置いた先のレベル・BPが上がる）ので、判定の間だけソウルコアを仮に移して見る。
// 仮移動は原始の移動だけ（ログ・誘発は出さない）で、finally で必ず戻し、
// levelAs 等の上書きの写しも仮盤面の値が残らないよう戻した後にもう一度作り直す
export function paidDestinationCandidates(
    state: GameState, owner: PlayerId, self: CardInstance | null, cost: EffectAction, then: EffectAction,
    srcColors: Color[] | undefined, srcType: CardType | undefined, eventTargetId?: string,
): CardInstance[] {
    if (cost.type !== "moveSoulCore" || cost.to !== "instance") return []
    const player = state.players[owner]
    const original = player.soulCore
    if (original === null) return []
    return moveSoulCoreDestinationCandidates(state, owner, self, cost).filter((dest) => {
        try {
            moveSoulCorePrimitive(player, { zone: "instance", instanceId: dest.instanceId })
            refreshLevelAsOverrides(state)
            return canPayResolve(state, owner, self, bindPaidDestination(then, dest.instanceId), srcColors, srcType, eventTargetId)
        } finally {
            moveSoulCorePrimitive(player, original)
            refreshLevelAsOverrides(state)
        }
    })
}
