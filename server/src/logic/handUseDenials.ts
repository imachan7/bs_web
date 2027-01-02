// 手札・手元のカードの使い方ごとの「コア支払い以外の使用不可理由」をサーバー側でまとめて求める。
// viewFor が本人にだけ渡し、handUsageOptions / tegamotoUsageOptions が denial に合流させる。
import { currentSummonCost, optionalSummonCosts } from "../../../shared/cost"
import { checkMainTimingError, magicTimingChoosable, magicUseTiming } from "../../../shared/magicTiming"
import { accelOf, activeFlashSummonFromHand, cantSpiritStateBrave, isMagicCard, magicEffectsOf, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { isFlashFreeSummon, normalWithSoulCoreEffect } from "../../../shared/rules/flashSummon"
import { handUseDenialKey, modeTakesOptionalCost } from "../../../shared/rules/handUsage"
import { summonModesFor, type SummonMode } from "../../../shared/rules/summonModes"
import { summonCostAllOptions } from "../../../shared/rules/summonCostAll"
import { braveCombineCandidates, canBattleSwapSummon } from "../../../shared/summon"
import type { CardData, GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import { accelUseTaxDenial } from "./effectTax"
import { FROM_HAND, tegamotoUseFrom } from "../../../shared/rules/handCardTax"
import { castMagicNonPaymentDenial, tenshoCandidateDenial, validateResshinsokuSummon } from "./RuleValidator"
import { summonExtraDiscardPlan, summonExtraExcludePlan } from "./summonCostRules"
import { summonConditionIgnoreNeedsSoulCore, summonDenial } from "./summonGate"
import { canPayResolve } from "./actions/pay"

function summonNonPaymentDenial(
    state: GameState,
    pid: PlayerId,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown",
    index: number,
    card: CardData,
    mode: SummonMode,
    optionalCost?: number,
): string | null {
    if (mode.kind === "resshinsoku") {
        return zone === "hand" ? validateResshinsokuSummon(state, pid, index) : null
    }
    const cardId = card.cardId
    const gateZone = zone === "tegamotoFaceDown" ? "tegamoto" : zone
    if (card.type === "brave" && cantSpiritStateBrave(state, pid) && braveCombineCandidates(state, pid, cardId).length === 0) {
        return "相手の効果により、ブレイヴをスピリット状態にできません"
    }
    const isFlashFree = zone !== "tegamotoFaceDown" && isFlashFreeSummon(state, pid, cardId, zone)
    const denial = summonDenial(state, {
        pid,
        cardId,
        from: gateZone,
        cause: "normal",
        ...(isFlashFree ? {} : { paid: true as const }),
        ...(mode.kind !== "normal" ? { flash: true as const } : {}),
        ...(card.type === "brave" ? { mayCombine: true as const } : {}),
        ...(optionalCost !== undefined ? { currentCost: currentSummonCost(state, pid, card, "hand", optionalCost) } : {}),
    })
    if (denial) return denial
    if (card.type === "ultimate" && !isFlashFree && summonConditionIgnoreNeedsSoulCore(state, pid, card, gateZone, true)) {
        const sc = state.players[pid].soulCore
        if (sc === null || sc.zone === "trash" || sc.zone === "removed") {
            return "召喚条件を満たしていません"
        }
    }
    if (mode.kind === "flashSummon" && mode.trashCoreToFieldPay !== true && normalWithSoulCoreEffect(state, pid, cardId, zone) !== undefined) {
        const sc = state.players[pid].soulCore
        if (sc === null || (sc.zone !== "reserve" && sc.zone !== "instance")) {
            return "[ソウルコア]が支払いに使えません"
        }
    }
    if (card.effects.some((e) => e.kind === "noFreeSummon") && isFlashFree) {
        return "コストを支払わなければ召喚できません"
    }
    if (zone === "hand") {
        const flashEntry = mode.kind === "flashSummon" ? activeFlashSummonFromHand(state, pid, cardId, "hand") : undefined
        const flashDiscardCount = flashEntry?.payment === "free" ? flashEntry.discardHandCost : undefined
        const extra = summonExtraDiscardPlan(state, pid, index, card, undefined, undefined, flashDiscardCount)
        if ("error" in extra) return extra.error
    }
    const excludePlan = summonExtraExcludePlan(state, pid, card)
    if ("error" in excludePlan) return excludePlan.error
    return tenshoCandidateDenial(state, pid, card, 1)
}

function collectZoneDenials(
    state: GameState,
    pid: PlayerId,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown",
    cards: readonly string[],
    myMainFree: boolean,
    inFlash: boolean,
    out: Record<string, string>,
): void {
    for (let index = 0; index < cards.length; index++) {
        const cardId = cards[index]!
        const card = getCard(cardId)

        // 1. 召喚（スピリット・ブレイヴ・アルティメット）
        if (card.type === "spirit" || card.type === "brave" || card.type === "ultimate") {
            const modeDefs = summonModesFor(state, pid, cardId, zone)
            const modes: SummonMode[] = modeDefs.length > 0 ? modeDefs.map((d) => d.mode) : [{ kind: "normal" }]
            for (const mode of modes) {
                const timingOk =
                    myMainFree ||
                    (inFlash && (mode.kind !== "normal" || (zone === "hand" && card.type === "spirit" && canBattleSwapSummon(state, pid, index) !== null)))
                if (!timingOk) continue
                const reason = summonNonPaymentDenial(state, pid, zone, index, card, mode)
                if (reason !== null) out[handUseDenialKey(zone, index, { kind: "summon", mode })] = reason
            }
            if (zone === "hand") {
                for (const optCost of optionalSummonCosts(state, pid, card)) {
                    // 通常の召喚（メインのみ）と、コストを払う【神速】《神速封印》での召喚（メイン・フラッシュ）。BSC29-021
                    const optModes: SummonMode[] = [...(myMainFree ? [{ kind: "normal" } as const] : []), ...modes.filter((m) => (myMainFree || inFlash) && modeTakesOptionalCost(state, pid, card, m))]
                    for (const mode of optModes) {
                        const reason = summonNonPaymentDenial(state, pid, zone, index, card, mode, optCost)
                        if (reason !== null) {
                            out[handUseDenialKey(zone, index, { kind: "summon", mode, optionalCost: optCost })] = reason
                        }
                    }
                }
                // F47-33：「payコストで召喚コストすべてを支払う」通常召喚の理由（コスト自体は変わらない）
                if (myMainFree) {
                    for (const opt of summonCostAllOptions(state, pid, card)) {
                        const reason = summonNonPaymentDenial(state, pid, zone, index, card, { kind: "normal" })
                        if (reason !== null) {
                            out[handUseDenialKey(zone, index, { kind: "summon", mode: { kind: "normal" }, payAllCost: opt.pay })] = reason
                        }
                    }
                }
            }
        }

        // 2. マジック（メイン／フラッシュ。magicAs を含む。裏向き手元はマジックカード本体のみ）
        if (zone === "tegamotoFaceDown" ? card.type === "magic" : isMagicCard(card, zone, state, pid)) {
            const magicEffs = magicEffectsOf(card, state, pid)
            const hasFlashMagic = card.flash || magicEffs.some((e) => e.timing === "flash")
            const choosable = !inFlash && magicTimingChoosable(card, state, pid)
            const timings: ("main" | "flash")[] = choosable
                ? ["main", "flash"]
                : [magicUseTiming(card, !!state.battle, undefined, state, pid) ?? (hasFlashMagic ? "flash" : "main")]
            for (const timing of timings) {
                const reason = castMagicNonPaymentDenial(state, pid, card, timing, zone === "hand" ? FROM_HAND : tegamotoUseFrom(zone === "tegamotoFaceDown", cardId))
                if (reason !== null) out[handUseDenialKey(zone, index, { kind: "magic", timing })] = reason
            }
        }

        // 3. 手札の【アクセル】（blocksUse 使用税。BS42-077-2）
        if (zone === "hand") {
            for (const eff of accelOf(state, pid, cardId, "hand")) {
                const reason = accelUseTaxDenial(state, pid, FROM_HAND, Boolean(state.battle && state.isFlashTiming))
                if (reason !== null) out[handUseDenialKey("hand", index, { kind: "handAbility", effectId: eff.id })] = reason
            }
        }
        // 4. 手元から破棄して使う起動効果の対象不在（F5253-30・BS53-041）
        if (zone === "tegamoto" && !zoneSpiritEffectsDisabled(state, cardId)) {
            for (const eff of card.effects) {
                if (eff.kind !== "handActivated" || !("discardSelfFromTegamoto" in eff.cost)) continue
                if (!canPayResolve(state, pid, null, eff.action, card.colors, "spirit")) {
                    out[handUseDenialKey("tegamoto", index, { kind: "handAbility", effectId: eff.id })] = "効果の対象がいないため使用できません"
                }
            }
        }
    }
}

export function computeHandUseDenials(state: GameState, pid: PlayerId): Record<string, string> | undefined {
    // 決着後・選択待ち中・自分のメインでもフラッシュ優先権でもないときは計算しない（表示も変えない）
    if (state.winner || state.pendingChoice) return undefined
    const myMainFree = checkMainTimingError(state, pid) === null
    const inFlash = !!state.battle && state.isFlashTiming && state.priorityPlayer === pid
    if (!myMainFree && !inFlash) return undefined

    const player = state.players[pid]
    const out: Record<string, string> = {}
    collectZoneDenials(state, pid, "hand", player.hand, myMainFree, inFlash, out)
    collectZoneDenials(state, pid, "tegamoto", player.tegamoto, myMainFree, inFlash, out)
    collectZoneDenials(state, pid, "tegamotoFaceDown", player.tegamotoFaceDown, myMainFree, inFlash, out)
    for (let index = 0; index < player.trashCards.length; index++) {
        const cardId = player.trashCards[index]!
        for (const eff of accelOf(state, pid, cardId, "trash")) {
            const reason = accelUseTaxDenial(state, pid, undefined)
            if (reason !== null) out[handUseDenialKey("trash", index, { kind: "handAbility", effectId: eff.id })] = reason
        }
    }
    return Object.keys(out).length > 0 ? out : undefined
}
