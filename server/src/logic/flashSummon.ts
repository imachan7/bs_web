// 手札からのフラッシュ召喚（【神速】【雷神速】【神速封印】等）の支払い判定・then 発揮判定
import type { EffectDef, GameState, PaySource, PlayerId } from "../type"
import type { SummonPayOffOption } from "../../../shared/summonPayOff"
import { activeFlashSummonFromHand, flashSummonFromHandConditionMet, ownHandKeyword, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { getCard } from "./GameState"

export type SummonPaymentCheckOpts = {
    fromTegamoto?: boolean
    paySources?: PaySource[]
    altSummonNexusInstanceIds?: string[]
    payOff?: SummonPayOffOption
    discardPaid: number
    shinsokuAssistInstanceIds?: string[]
}

function isReserveOnlyPayment(opts: SummonPaymentCheckOpts): boolean {
    return (
        opts.paySources?.some((s) => s.count > 0) !== true &&
        opts.altSummonNexusInstanceIds === undefined &&
        opts.payOff === undefined &&
        opts.discardPaid === 0 &&
        (opts.shinsokuAssistInstanceIds?.length ?? 0) === 0
    )
}

// flashSummonFromHand の then を発揮する召喚か（フラッシュ召喚、またはメインステップでリザーブのみ支払いの alsoInMainReserveOnly。Q16828）
export function flashSummonThenEffectId(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    opts: SummonPaymentCheckOpts,
): string | undefined {
    if (zoneSpiritEffectsDisabled(state, cardId)) return undefined
    const zone = opts.fromTegamoto === true ? "tegamoto" : "hand"
    if (state.isFlashTiming) {
        const entry = activeFlashSummonFromHand(state, pid, cardId, zone)
        return entry?.then !== undefined ? entry.id : undefined
    }
    if (opts.fromTegamoto === true || !isReserveOnlyPayment(opts)) return undefined
    const entry = getCard(cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "flashSummonFromHand" }> =>
            e.kind === "flashSummonFromHand" &&
            e.payment === "reserveOnly" &&
            e.alsoInMainReserveOnly === true &&
            flashSummonFromHandConditionMet(state, pid, cardId, e),
    )
    return entry?.id
}

// メインステップでも召喚コストと上に置くコアをすべてリザーブから出していれば【神速】の召喚として扱う（Q5396・2026-12-13 ユーザー確認）
export function isSokuSummonPayment(
    state: GameState,
    cardId: string,
    opts: SummonPaymentCheckOpts,
): boolean {
    if (opts.fromTegamoto === true || !ownHandKeyword(state, cardId, "soku")) return false
    if (state.isFlashTiming) return true
    return isReserveOnlyPayment(opts)
}
