// 効果による召喚・配置の支払い（docs/design/SHINKOURIN_PARTS.md §2）。
// 支払う数・軽減するか・「コストを支払った」扱いかの計算を1か所にまとめ、
// 召喚できるかの判定・支払いの画面・実際の支払い・AI がすべてここを読む
import type { Board } from "../board"
import { effectiveCost, summonSurcharge } from "../cost"
import type { CardData, PlayerId } from "../../server/src/type"
import type { EffectPay } from "../../server/src/types/effectPay"

export type { EffectPay }

export type EffectPayResult = {
    cost: number
    reducible: boolean
    paid: boolean
    costOverride?: number
}

export type EffectPayOpts = {
    viaSoryo?: boolean
    fromHand?: boolean
    fullReduction?: boolean
    origin?: "deck" | "trash" | "tegamoto"
    effectSummon?: boolean
    millDeckCount?: number
    paidAsIf?: number
}

export function isValidEffectPay(pay: unknown): pay is EffectPay {
    if (pay === "free" || pay === "cost" || pay === "fieldCoresOnly") return true
    if (typeof pay !== "object" || pay === null) return false
    const rec = pay as Record<string, unknown>
    // coverage-effects.ts が効果木内の全オブジェクトへ __eid を刻むため除外して判定する
    const keys = Object.keys(rec).filter((k) => k !== "__eid")
    if (keys.length !== 1) return false
    if (keys[0] === "fixed") return typeof rec.fixed === "number" && Number.isFinite(rec.fixed) && rec.fixed >= 0
    if (keys[0] === "as") return typeof rec.as === "number" && Number.isFinite(rec.as) && rec.as >= 0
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
    if (typeof pay === "object" && "as" in pay) return true
    throw new Error(`isEffectPayReducible: 想定外の EffectPay (${JSON.stringify(pay)})`)
}

export function resolveEffectPay(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    pay: EffectPay,
    opts: EffectPayOpts = {},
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
            undefined,
            false,
            opts.effectSummon ?? false,
            opts.millDeckCount ?? 0,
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
        )
        return { cost: base, reducible: true, paid: true }
    }
    if (typeof pay === "object" && pay !== null && "fixed" in pay && !("as" in pay)) {
        // 「Nコスト支払って」：軽減シンボル・コスト減は効かず、余分コスト（summonSurcharge）だけが後に乗る（Q1822・CONFIRMED_RULES）
        const surcharge = summonSurcharge(board, pid, cardData, opts.effectSummon ?? false)
        return {
            cost: Math.max(0, pay.fixed) + surcharge,
            reducible: false,
            paid: true,
        }
    }
    if (typeof pay === "object" && pay !== null && "as" in pay && !("fixed" in pay)) {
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
        )
        return {
            cost: Math.max(0, base - (opts.paidAsIf ?? 0)),
            reducible: true,
            paid: true,
            costOverride: pay.as,
        }
    }
    throw new Error(`resolveEffectPay: 想定外の EffectPay (${JSON.stringify(pay)})`)
}
