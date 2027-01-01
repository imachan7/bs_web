// 効果による召喚・配置の支払い（docs/design/SHINKOURIN_PARTS.md §2）。
// 支払う数・軽減するか・「コストを支払った」扱いかの計算を1か所にまとめ、
// 召喚できるかの判定・支払いの画面・実際の支払い・AI がすべてここを読む
import type { Board } from "../board"
import { effectiveCost, summonSurcharge } from "../cost"
import { matchingGrandwalkers } from "./grandwalker"
import type { SummonSuppressionContext } from "./summonSuppression"
import type { CardData, CardInstance, Color, PlayerId } from "../../server/src/type"
import type { EffectPay } from "../../server/src/types/effectPay"

export type { EffectPay }

export type EffectPayResult = {
    cost: number
    reducible: boolean
    paid: boolean
    costOverride?: number
}

type EffectPayCommonOpts = {
    viaSoryo?: boolean
    fromHand?: boolean
    fullReduction?: boolean
    origin?: "deck" | "trash" | "tegamoto"
    millDeckCount?: number
    costOverride?: number
    paidAsIf?: number
    lastMovedCount?: number
    summonSuppression: SummonSuppressionContext | undefined
}

export type EffectPayOpts =
    | (EffectPayCommonOpts & { effectSummon: true; effectSourceColors: readonly Color[] })
    | (EffectPayCommonOpts & { effectSummon?: false; effectSourceColors?: readonly Color[] })

export function isValidEffectPay(pay: unknown): pay is EffectPay {
    if (pay === "free" || pay === "cost" || pay === "fieldCoresOnly") return true
    if (typeof pay !== "object" || pay === null) return false
    const rec = pay as Record<string, unknown>
    const keys = Object.keys(rec).filter((k) => k !== "__eid") // __eid は coverage:effects が足す計測用の印
    if (keys.length !== 1) return false
    if (keys[0] === "fixed") return typeof rec.fixed === "number" && Number.isFinite(rec.fixed) && rec.fixed >= 0
    if (keys[0] === "allFor") return typeof rec.allFor === "number" && Number.isFinite(rec.allFor) && rec.allFor >= 0
    if (keys[0] === "as") return typeof rec.as === "number" && Number.isFinite(rec.as) && rec.as >= 0
    if (keys[0] === "minusPerLastMoved") return typeof rec.minusPerLastMoved === "number" && Number.isFinite(rec.minusPerLastMoved) && rec.minusPerLastMoved >= 0
    if (keys[0] === "fromGrandwalker") {
        const fg = rec.fromGrandwalker as Record<string, unknown> | null | undefined
        return typeof fg === "object" && fg !== null && typeof fg.count === "number" && Number.isFinite(fg.count) && fg.count >= 0 && fg.to === "void" && typeof fg.pick === "object" && fg.pick !== null
    }
    if (keys[0] === "fixedWithOpponentCores") {
        const fo = rec.fixedWithOpponentCores as Record<string, unknown> | null | undefined
        return (
            typeof fo === "object" &&
            fo !== null &&
            typeof fo.cost === "number" &&
            Number.isFinite(fo.cost) &&
            fo.cost >= 0 &&
            typeof fo.ownCountAtLeast === "number" &&
            Number.isFinite(fo.ownCountAtLeast) &&
            fo.ownCountAtLeast >= 0 &&
            Array.isArray(fo.from) &&
            fo.from.length > 0 &&
            fo.from.every((z) => z === "reserve" || z === "nexus") &&
            fo.excludeSoulCore === true &&
            fo.to === "opponentTrash"
        )
    }
    return false
}

// 「コストを支払った」扱いか（"free" と省略だけ無償。{ fixed: N } も有償：Q198・Q13239）
export function isEffectPayPaid(pay: EffectPay | undefined): pay is Exclude<EffectPay, "free"> {
    if (pay === undefined || pay === "free") return false
    if (!isValidEffectPay(pay)) {
        throw new Error(`isEffectPayPaid: 想定外の EffectPay (${JSON.stringify(pay)})`)
    }
    return true
}

// 軽減シンボルやコスト軽減効果が効くか（{ fixed: N } は効かない：Q1822）
export function isEffectPayReducible(pay: EffectPay | undefined): boolean {
    if (pay === undefined || pay === "free") return false
    if (pay === "cost" || pay === "fieldCoresOnly") return true
    if (typeof pay === "object" && "fixed" in pay) return false
    if (typeof pay === "object" && "allFor" in pay) return false
    if (typeof pay === "object" && "as" in pay) return true
    if (typeof pay === "object" && "minusPerLastMoved" in pay) return true
    if (typeof pay === "object" && "fromGrandwalker" in pay) return false
    if (typeof pay === "object" && "fixedWithOpponentCores" in pay) return false
    throw new Error(`isEffectPayReducible: 想定外の EffectPay (${JSON.stringify(pay)})`)
}

// EffectPay が fromGrandwalker のとき、必要コア数を満たす創界神ネクサス一覧を返す（そうでなければ null）
export function grandwalkerPaySources(board: Board, pid: PlayerId, pay: EffectPay | undefined): CardInstance[] | null {
    if (typeof pay !== "object" || pay === null || !("fromGrandwalker" in pay)) return null
    const { pick, count } = pay.fromGrandwalker
    return matchingGrandwalkers(board, pid, pick).map((g) => g.inst).filter((g) => g.cores >= count)
}

export function resolveEffectPay(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    pay: EffectPay,
    opts: EffectPayOpts = { summonSuppression: undefined },
): EffectPayResult {
    if (pay === "free") {
        return { cost: 0, reducible: false, paid: false }
    }
    if (pay === "cost") {
        const base = effectiveCost(
            board,
            pid,
            cardData,
            false,
            [],
            opts.viaSoryo === true,
            opts.fromHand ?? true,
            opts.fullReduction === true,
            opts.origin,
            opts.costOverride,
            false,
            opts.effectSummon ?? false,
            opts.millDeckCount ?? 0,
            opts.effectSourceColors,
            opts.summonSuppression,
        )
        return {
            cost: Math.max(0, base - (opts.paidAsIf ?? 0)),
            reducible: true,
            paid: true,
        }
    }
    if (pay === "fieldCoresOnly") {
        const base = effectiveCost(
            board,
            pid,
            cardData,
            false,
            [],
            false,
            opts.fromHand ?? true,
            false,
            opts.origin,
            opts.costOverride,
            false,
            false,
            0,
            undefined,
            opts.summonSuppression,
        )
        return { cost: base, reducible: true, paid: true }
    }
    if (typeof pay === "object" && pay !== null && "allFor" in pay && !("fixed" in pay) && !("as" in pay)) {
        // 「Nコストで召喚コストすべてを支払う」：余分コストも含めて N で払い切る（F47-33。BSC32-007-2）
        return {
            cost: Math.max(0, pay.allFor),
            reducible: false,
            paid: true,
        }
    }
    if (typeof pay === "object" && pay !== null && "fixed" in pay && !("as" in pay) && !("allFor" in pay)) {
        // 「Nコスト支払って」：軽減シンボル・コスト減は効かず、余分コスト（summonSurcharge）だけが後に乗る（Q1822・CONFIRMED_RULES）
        const surcharge = summonSurcharge(board, pid, cardData, opts.effectSummon ?? false, opts.effectSummon ? opts.effectSourceColors : [], opts.summonSuppression)
        return {
            cost: Math.max(0, pay.fixed) + surcharge,
            reducible: false,
            paid: true,
        }
    }
    if (typeof pay === "object" && pay !== null && "as" in pay && !("fixed" in pay) && !("allFor" in pay)) {
        // 「コストNとして」：総コストを N に置き換え、軽減は効く（Q7158・Q7324）
        const base = effectiveCost(
            board,
            pid,
            cardData,
            false,
            [],
            opts.viaSoryo === true,
            opts.fromHand ?? true,
            opts.fullReduction === true,
            opts.origin,
            pay.as,
            false,
            opts.effectSummon ?? false,
            opts.millDeckCount ?? 0,
            opts.effectSourceColors,
            opts.summonSuppression,
        )
        return {
            cost: Math.max(0, base - (opts.paidAsIf ?? 0)),
            reducible: true,
            paid: true,
            costOverride: pay.as,
        }
    }
    if (typeof pay === "object" && pay !== null && "minusPerLastMoved" in pay) {
        // 「戻したカード1枚につき、このカードのコストを-Nして召喚する」（CB05-054-e1）
        const reduced = Math.max(0, cardData.cost - pay.minusPerLastMoved * (opts.lastMovedCount ?? 0))
        const base = effectiveCost(
            board,
            pid,
            cardData,
            false,
            [],
            opts.viaSoryo === true,
            opts.fromHand ?? true,
            opts.fullReduction === true,
            opts.origin,
            reduced,
            false,
            opts.effectSummon ?? false,
            opts.millDeckCount ?? 0,
            opts.effectSourceColors,
            opts.summonSuppression,
        )
        return {
            cost: Math.max(0, base - (opts.paidAsIf ?? 0)),
            reducible: true,
            paid: true,
            costOverride: reduced,
        }
    }
    if (typeof pay === "object" && pay !== null && "fromGrandwalker" in pay) {
        // 召喚コスト自体は創界神ネクサスのコアからボイドへ払うため、リザーブ・通常フィールド側のコストは余分コストのみ（BS45-092）
        const surcharge = summonSurcharge(board, pid, cardData, opts.effectSummon ?? false, opts.effectSummon ? opts.effectSourceColors : [], opts.summonSuppression)
        return {
            cost: surcharge,
            reducible: false,
            paid: true,
        }
    }
    if (typeof pay === "object" && pay !== null && "fixedWithOpponentCores" in pay) {
        const surcharge = summonSurcharge(board, pid, cardData, opts.effectSummon ?? false, opts.effectSummon ? opts.effectSourceColors : [], opts.summonSuppression)
        return {
            cost: Math.max(0, pay.fixedWithOpponentCores.cost) + surcharge,
            reducible: false,
            paid: true,
        }
    }
    throw new Error(`resolveEffectPay: 想定外の EffectPay (${JSON.stringify(pay)})`)
}
