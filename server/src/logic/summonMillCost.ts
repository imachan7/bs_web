// 召喚手順内の任意デッキ破棄コスト軽減（selfSummonCost mode:"millDeckUpTo"。Q5521・Q5528・Q5529・Q5530）
import type { CardData, EffectAction, GameState, PaySource, PlayerId } from "../type"
import { cantSummonByCostDenial, currentSummonCost, selfMillDeckSpec } from "../../../shared/cost"
import { millDeck, payAutoPlan, payCostWithSoul } from "./EffectModules"
import { log, suspend } from "./GameState"
import { validatePaySources } from "./RuleValidator"
import { summonCoreOptions, summonPayPlan } from "./summonCores"
import type { SourceCoreKeep } from "../../../shared/rules/coreGate"

export function millForSummonCost(state: GameState, pid: PlayerId, card: CardData, millDeckCount?: number): number {
    if (millDeckCount === undefined || millDeckCount <= 0) return 0
    return millDeck(state, pid, millDeckCount, pid, { sourceType: card.type, sourceCardId: card.cardId })
}

export type EffectSummonMillResult =
    | { status: "none" }
    | { status: "unpayable" }
    | { status: "suspended" }
    | { status: "done"; millDeckCount: number }

// 効果召喚でコストを支払うとき、任意デッキ破棄の枚数を選択待ち（kind:"option"）または非対話既定値で確定する（Q5530）
export function askSummonMillCount(params: {
    state: GameState
    pid: PlayerId
    card: CardData
    costAt: (millCount: number) => number
    resume: EffectAction
    reserveOnly?: boolean
    sourceKeep?: SourceCoreKeep | undefined
    declinable?: boolean
    viaSoryo?: boolean
    payableAt?: (cost: number) => boolean
    from?: "hand" | "tegamoto" | "trash" | "deck" | "other"
}): EffectSummonMillResult {
    const { state, pid, card, costAt, resume, reserveOnly = false, sourceKeep, declinable = false, viaSoryo = false, payableAt, from = "hand" } = params
    const spec = selfMillDeckSpec(state, pid, card, viaSoryo, from)
    if (!spec) return { status: "none" }
    const maxMill = Math.min(spec.maxCount, state.players[pid].deck.length)
    if (maxMill <= 0) return { status: "none" }
    const canPay = payableAt ?? ((c: number) => summonCoreOptions(state, pid, card, c, reserveOnly, false, sourceKeep).length > 0)
    const denialFrom = from === "tegamoto" ? "hand" : from
    const valid: number[] = []
    for (let n = 0; n <= maxMill; n++) {
        // 破棄で下げた後のコストが召喚禁止の域に入る枚数は選べない（Q5501）
        if (cantSummonByCostDenial(state, pid, card, denialFrom, currentSummonCost(state, pid, card, denialFrom) + n * spec.per) !== null) continue
        if (canPay(costAt(n))) valid.push(n)
    }
    if (valid.length === 0) return { status: "unpayable" }
    if (!state.interactiveTargets || (valid.length === 1 && !declinable)) {
        const chosen = valid.includes(0) ? 0 : valid[0]!
        if (chosen > 0) millForSummonCost(state, pid, card, chosen)
        return { status: "done", millDeckCount: chosen }
    }
    const labels = valid.map((n) => (n === 0 ? `破棄しない（コスト${costAt(0)}）` : `${n}枚破棄（コスト${costAt(n)}）`))
    suspend(state, {
        pid,
        kind: "option",
        candidates: [],
        prompt: `${card.name}：召喚時にデッキから破棄する枚数を選んでください`,
        options: labels,
        optional: declinable,
        ...(declinable ? { skipLabel: "召喚しない" } : {}),
        action: { type: "summonMillChooseInternal", cardId: card.cardId, labels, counts: valid, resume },
        selfInstanceId: state.currentEffectSource?.pid === pid ? state.currentEffectSource.instanceId ?? null : null,
    })
    return { status: "suspended" }
}

// デッキ破棄中の割り込みでコストやコアが変わった場合、消滅させてでも払えるなら続行、不可なら手札に残して中止（Q5528・Q5529）
export function checkMillSummonPayable(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    millDeckCount: number | undefined,
    need: number,
    paySources: PaySource[] | undefined,
    reserveSoulUsed: boolean,
    maintain: number,
): { ok: true; fallbackPlan: ReturnType<typeof summonPayPlan> } | { ok: false } {
    if (millDeckCount === undefined || millDeckCount <= 0) return { ok: true, fallbackPlan: null }
    if (validatePaySources(state, pid, need, paySources, reserveSoulUsed) === null) return { ok: true, fallbackPlan: null }
    const fallbackPlan = summonPayPlan(state, pid, need, false, false, undefined, maintain)
    if (fallbackPlan === null) {
        log(state, `${state.players[pid].name}はコストを支払えず、${card.name}の召喚を中止した。`)
        return { ok: false }
    }
    return { ok: true, fallbackPlan }
}

export function paySummonWithMillFallback(
    state: GameState,
    pid: PlayerId,
    cost: number,
    maintain: number,
    paySources: PaySource[] | undefined,
    paySoulCoreFromReserve: boolean | undefined,
    fallbackPlan: ReturnType<typeof summonPayPlan>,
): { placedFromField: number; soulMaintain: boolean; soulTrashed: boolean } {
    if (fallbackPlan !== null) return payAutoPlan(state, pid, cost, maintain, fallbackPlan)
    const { placedFromField, soulTrashed } = payCostWithSoul(state, pid, cost, paySources, maintain, paySoulCoreFromReserve)
    return { placedFromField, soulMaintain: false, soulTrashed }
}
