// 効果文と召喚・配置の支払い形（EffectPay）の食い違いを検査する。
// - 「Nコスト（ずつ）支払って召喚／配置」→ { fixed: N }（軽減なし）でないと落とす
//   （固定額をまだ書けない部品で書いている場合も「書けない部品で書いている」として落とす）
// - 「コストNとして召喚」→ { as: N }（既存の cost / costAs / costOverride / setTo: N を含む）でないと落とす
import type { CardData } from "../server/src/type"
import { isValidEffectPay } from "../shared/rules/effectPay"

const FIXED_PAY_RE = /([0-9０-９]+)コスト(?:ずつ)?支払って(?![」』])[^。\n]*?(召喚|配置)/g
const AS_COST_RE = /(?<!Lv[0-9０-９])コスト([0-9０-９]+)として(?!扱う|扱い|も扱う)[^。\n]*?召喚/g

// まだ { fixed: N } を書けない召喚・配置部品（S1 ステップ3 以降の対象）
const UNSUPPORTED_FIXED_KINDS = new Set([
    "flashSummonFromHand",
    "reviveOnDestroy",
    "optionalSummonCost",
])

const EFFECT_PAY_ENTRY_KINDS = new Set([
    "freeSummonFromHand",
    "freeSummonFromHandOnOwnSummoned",
    "freeSummonFromHandOnDiscarded",
    "grantSummonOnHandDiscarded",
    "freeSummonFromHandOnOwnDeckMill",
    "trashSummonOnNameSummoned",
    "beforeOwnLifeDamagedFromHand",
    "burstSetSummonOnAttack",
])

const UNSUPPORTED_FIXED_ACTION_TYPES = new Set([
    "deployNexus",
])

function toHalfWidthNumber(raw: string): number {
    return Number(raw.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0)))
}

function isFixedPay(pay: unknown, n: number): boolean {
    if (typeof pay !== "object" || pay === null || "as" in pay) return false
    if ("fixed" in pay && (pay as { fixed: unknown }).fixed === n) return true
    if ("fixedWithOpponentCores" in pay) {
        const spec = (pay as { fixedWithOpponentCores: unknown }).fixedWithOpponentCores
        return typeof spec === "object" && spec !== null && (spec as { cost: unknown }).cost === n
    }
    return false
}

function isAsPay(pay: unknown, n: number): boolean {
    return typeof pay === "object" && pay !== null && "as" in pay && !("fixed" in pay) && (pay as { as: unknown }).as === n
}

type MoveCardsFound = { dest: string; pay: unknown; costOverride: unknown }

function collectFromEffects(effects: unknown): {
    moveCards: MoveCardsFound[]
    entryFixed: { kind: string; pay: unknown }[]
    entryAs: { kind: string; value: number }[]
    unsupportedKinds: string[]
    unsupportedActions: string[]
    invalidPays: unknown[]
} {
    const moveCards: MoveCardsFound[] = []
    const entryFixed: { kind: string; pay: unknown }[] = []
    const entryAs: { kind: string; value: number }[] = []
    const unsupportedKinds: string[] = []
    const unsupportedActions: string[] = []
    const invalidPays: unknown[] = []

    const walkAction = (node: unknown): void => {
        if (Array.isArray(node)) {
            node.forEach(walkAction)
            return
        }
        if (!node || typeof node !== "object") return
        const rec = node as Record<string, unknown>
        if (rec.type === "moveCards" && typeof rec.dest === "string") {
            if (rec.dest === "summon" || rec.dest === "summonOrPlace" || rec.dest === "placeNexus") {
                moveCards.push({ dest: rec.dest, pay: rec.pay, costOverride: rec.costOverride })
                if (rec.pay !== undefined && !isValidEffectPay(rec.pay)) {
                    invalidPays.push(rec.pay)
                }
            }
        } else if (rec.type === "moveKourinOrigin" && rec.dest && typeof rec.dest === "object") {
            const dest = rec.dest as Record<string, unknown>
            if (dest.to === "summon") {
                moveCards.push({ dest: "summon", pay: dest.pay, costOverride: undefined })
                if (!isValidEffectPay(dest.pay)) {
                    invalidPays.push(dest.pay)
                }
            }
        } else if (rec.type === "redirectUsedMagic") {
            const after = rec.after as Record<string, unknown> | undefined
            if (after !== undefined && after.kind === "summonInstead" && after.pay !== undefined) {
                // F47-27：after.pay に固定額を書ける
                moveCards.push({ dest: "summon", pay: after.pay, costOverride: undefined })
                if (!isValidEffectPay(after.pay)) invalidPays.push(after.pay)
            } else if (
                after !== undefined &&
                after.kind === "summonInstead" &&
                typeof after.require === "object" &&
                after.require !== null &&
                typeof (after.require as Record<string, unknown>).payLifeCoreToTrash === "number"
            ) {
                // BS45-051 等：「自分のライフからNコスト支払って召喚できる」（payLifeCoreToTrash: N）
                entryFixed.push({
                    kind: "redirectUsedMagic",
                    pay: { fixed: (after.require as Record<string, unknown>).payLifeCoreToTrash },
                })
            } else {
                unsupportedActions.push(rec.type)
            }
        } else if (typeof rec.type === "string" && UNSUPPORTED_FIXED_ACTION_TYPES.has(rec.type)) {
            unsupportedActions.push(rec.type)
        }
        for (const v of Object.values(rec)) walkAction(v)
    }

    if (Array.isArray(effects)) {
        for (const entry of effects) {
            if (!entry || typeof entry !== "object") continue
            const rec = entry as Record<string, unknown>
            const kind = typeof rec.kind === "string" ? rec.kind : ""
            if (EFFECT_PAY_ENTRY_KINDS.has(kind) && (kind !== "beforeOwnLifeDamagedFromHand" || rec.mode === "summon") && !isValidEffectPay(rec.pay)) {
                invalidPays.push(rec.pay)
            }
            if (rec.pay !== undefined && typeof rec.pay === "object" && rec.pay !== null && "fixed" in rec.pay) {
                entryFixed.push({ kind, pay: rec.pay })
            } else if ((kind === "openedBy" || kind === "onMilledFromDeck") && typeof rec.placePay === "object" && rec.placePay !== null && "fixed" in rec.placePay) {
                entryFixed.push({ kind, pay: rec.placePay })
            } else if ((kind === "flashSummonFromHand" || kind === "flashSummonFromTrash" || kind === "mainStepSelfSummon") && typeof rec.fixedCost === "number") {
                entryFixed.push({ kind, pay: { fixed: rec.fixedCost } })
            } else if (
                kind === "reviveOnDestroy" &&
                typeof rec.cost === "object" &&
                rec.cost !== null &&
                typeof (rec.cost as Record<string, unknown>).summonSpiritFromHand === "object" &&
                (rec.cost as Record<string, unknown>).summonSpiritFromHand !== null &&
                typeof ((rec.cost as Record<string, unknown>).summonSpiritFromHand as Record<string, unknown>).pay === "object" &&
                ((rec.cost as Record<string, unknown>).summonSpiritFromHand as Record<string, unknown>).pay !== null &&
                "fixed" in (((rec.cost as Record<string, unknown>).summonSpiritFromHand as Record<string, unknown>).pay as object)
            ) {
                entryFixed.push({ kind, pay: ((rec.cost as Record<string, unknown>).summonSpiritFromHand as Record<string, unknown>).pay })
            } else if (
                kind === "beforeOwnLifeDamagedFromHand" &&
                typeof rec.thenPay === "object" &&
                rec.thenPay !== null &&
                typeof (rec.thenPay as Record<string, unknown>).summonSelf === "object" &&
                (rec.thenPay as Record<string, unknown>).summonSelf !== null &&
                "fixed" in ((rec.thenPay as Record<string, unknown>).summonSelf as object)
            ) {
                entryFixed.push({ kind, pay: (rec.thenPay as Record<string, unknown>).summonSelf })
            } else if (UNSUPPORTED_FIXED_KINDS.has(kind)) {
                unsupportedKinds.push(kind)
            }
            if (rec.pay !== undefined && typeof rec.pay === "object" && rec.pay !== null && "as" in rec.pay && typeof (rec.pay as { as: unknown }).as === "number") {
                entryAs.push({ kind, value: (rec.pay as { as: number }).as })
            }
            if (UNSUPPORTED_FIXED_KINDS.has(kind)) {
                for (const key of ["cost", "costAs", "costOverride", "setTo"] as const) {
                    if (typeof rec[key] === "number") {
                        entryAs.push({ kind, value: rec[key] as number })
                    }
                }
            }
            walkAction(rec)
        }
    }

    return { moveCards, entryFixed, entryAs, unsupportedKinds, unsupportedActions, invalidPays }
}

function destMatchesVerb(dest: string, verb: string): boolean {
    if (verb === "召喚") return dest === "summon" || dest === "summonOrPlace"
    if (verb === "配置") return dest === "placeNexus" || dest === "summonOrPlace"
    return false
}

export function checkEffectPayText(c: CardData, add: (cardId: string, message: string) => void): void {
    const info = collectFromEffects(c.effects)
    for (const bad of info.invalidPays) {
        add(c.cardId, `moveCards の pay が EffectPay として不正: ${JSON.stringify(bad)}`)
    }

    const fixedMatches = [...c.effect.matchAll(FIXED_PAY_RE)].map((m) => ({
        n: toHalfWidthNumber(m[1]!),
        verb: m[2]!,
    }))
    const asMatches = [...c.effect.matchAll(AS_COST_RE)].map((m) => toHalfWidthNumber(m[1]!))

    if (fixedMatches.length === 0 && asMatches.length === 0) return

    // 1. 「Nコスト（ずつ）支払って召喚／配置」→ { fixed: N }
    const usedMoveFixed = new Set<number>()
    const usedEntryFixed = new Set<number>()
    for (const { n, verb } of fixedMatches) {
        const mvIdx = info.moveCards.findIndex((m, i) => !usedMoveFixed.has(i) && destMatchesVerb(m.dest, verb) && isFixedPay(m.pay, n))
        if (mvIdx >= 0) {
            usedMoveFixed.add(mvIdx)
            continue
        }
        const entIdx = info.entryFixed.findIndex((e, i) => !usedEntryFixed.has(i) && isFixedPay(e.pay, n))
        if (entIdx >= 0) {
            usedEntryFixed.add(entIdx)
            continue
        }
        const wrongMove = info.moveCards.find((m, i) => !usedMoveFixed.has(i) && destMatchesVerb(m.dest, verb))
        if (wrongMove) {
            add(c.cardId, `効果文に「${n}コスト支払って${verb}」とあるが、moveCards(${wrongMove.dest}) の pay が { fixed: ${n} } ではない（現在: ${JSON.stringify(wrongMove.pay ?? "省略")}）`)
            continue
        }
        const unsupported = info.unsupportedKinds[0] ?? info.unsupportedActions[0]
        if (unsupported) {
            add(c.cardId, `効果文に「${n}コスト支払って${verb}」とあるが、固定額を書けない部品（${unsupported}）で書いている`)
            continue
        }
        add(c.cardId, `効果文に「${n}コスト支払って${verb}」とあるが、{ fixed: ${n} } の召喚・配置エントリがない`)
    }

    // 2. 「コストNとして召喚」→ { as: N }（既存の cost / costAs / costOverride / setTo: N を含む）
    const usedMoveAs = new Set<number>()
    const usedEntryAs = new Set<number>()
    for (const n of asMatches) {
        const mvIdx = info.moveCards.findIndex((m, i) => !usedMoveAs.has(i) && destMatchesVerb(m.dest, "召喚") && (isAsPay(m.pay, n) || m.costOverride === n))
        if (mvIdx >= 0) {
            usedMoveAs.add(mvIdx)
            continue
        }
        const entIdx = info.entryAs.findIndex((e, i) => !usedEntryAs.has(i) && e.value === n)
        if (entIdx >= 0) {
            usedEntryAs.add(entIdx)
            continue
        }
        add(c.cardId, `効果文に「コスト${n}として召喚」とあるが、{ as: ${n} }（または cost / costAs / costOverride / setTo: ${n}）の召喚エントリがない`)
    }
}
