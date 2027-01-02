// 手札（XX01 はトラッシュ）から使う効果（【アクセル】・【チェンジ】・破棄して使う効果）が使えるかの判定
import { FROM_HAND, handCardUseTaxDenial, tegamotoUseFrom } from "../../../shared/rules/handCardTax"
import { isChangeEntry } from "../../../shared/rules/targetFilter"
import { presentHandAbilityDenial } from "../../../shared/rules/presentHandAbility"
import { accelUseTaxDenial, reserveTaxPayDenial } from "./effectTax"
import type { GameState, PaySource, PlayerId } from "../type"
import { getCard } from "./GameState"
import { accelNeedsCostDenial, accelOf, canDiscardHand, handAccelUseDenial, handCardBanned, opponentCantPayCostByEffect, tegamotoCardsBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { tegamotoGrantedAllows } from "../../../shared/rules/tegamotoUseGrant"
import { oncePerTurnByNameDenial } from "../../../shared/rules/magicUse"
import { handAbilityEffectiveCost } from "../../../shared/cost"
import { changeOppReservePayAmount, validateChangeOppReserve } from "../../../shared/rules/handAbilityCost"
import { handAbilityTimingError } from "../../../shared/magicTiming"
import { validatePaySources } from "./RuleValidator"
import { canPayResolve } from "./actions/pay"

// 手札から使う効果（kind:"handActivated"）の検証。タイミング判定は shared/magicTiming.ts の handAbilityTimingError を画面と共有する
export function validateUseHandAbility(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effectId: string,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
    fromTrash?: boolean,
    oppReserveCores?: number,
    fromTegamoto?: boolean,
): string | null {
    const player = state.players[pid]
    const zone = fromTrash ? "trash" : fromTegamoto ? "tegamoto" : "hand"
    const cardId = fromTrash ? player.trashCards[handIndex] : fromTegamoto ? player.tegamoto[handIndex] : player.hand[handIndex]
    if (cardId === undefined) return fromTrash ? "トラッシュにカードがありません" : fromTegamoto ? "手元にカードがありません" : "手札にカードがありません"
    if (fromTegamoto) {
        const banned = tegamotoCardsBanned(state, pid, cardId)
        if (banned) return banned
    } else if (!fromTrash) {
        const banned = handCardBanned(state, pid, cardId)
        if (banned) return banned
    }
    const card = getCard(cardId)
    const accelDenial = fromTegamoto ? null : handAccelUseDenial(state, pid, card, zone)
    if (accelDenial) return accelDenial
    const effect = fromTegamoto
        ? !zoneSpiritEffectsDisabled(state, cardId)
            ? card.effects.find(
                  (e) =>
                      e.kind === "handActivated" &&
                      e.id === effectId &&
                      ("discardSelfFromTegamoto" in e.cost || (isChangeEntry(e) && tegamotoGrantedAllows(state, pid, cardId, "change"))),
              )
            : undefined
        : accelOf(state, pid, cardId, zone).find((e) => e.id === effectId) ??
          (!fromTrash && !zoneSpiritEffectsDisabled(state, cardId)
              ? card.effects.find((e) => e.kind === "handActivated" && !("discardSelfFromTegamoto" in e.cost) && (!("pay" in e.cost) || isChangeEntry(e)) && e.id === effectId)
              : undefined)
    if (!effect || effect.kind !== "handActivated") return "その効果は使用できません"
    if (effect.phase !== undefined && state.phase !== effect.phase) return "このステップでは使用できません"
    if ((effect.turn === "own" && state.turnPlayer !== pid) || (effect.turn === "opponent" && state.turnPlayer === pid)) return "このターンでは使用できません"
    if (effect.oncePerTurnByName) {
        const onceError = oncePerTurnByNameDenial(state, pid, card.name, effect.timing)
        if (onceError) return onceError
    }
    if (effect.timing !== "flash" && effect.timing !== "main" && effect.timing !== "onOpponentMagicUse") {
        const exhaustive: never = effect.timing
        throw new Error(`未対応の handActivated timing: ${String(exhaustive)}`)
    }
    // Q999：スピリットカードの【アクセル】はスピリットの効果。cardType を渡してマジック限定のフラッシュ制限は掛けない
    const timingError = handAbilityTimingError(state, pid, effect.timing, card.type, cardId)
    if (timingError) return timingError
    const abilityTaxUsage = card.type === "spirit" ? "spiritEffect" : "normal"
    if ("discardSelf" in effect.cost) {
        if (!canDiscardHand(state, pid)) return "手札を破棄できません"
        return zone !== "hand" ? null : handCardUseTaxDenial(state, pid, 0, FROM_HAND, abilityTaxUsage, 0)
    }
    if ("discardSelfFromTegamoto" in effect.cost) {
        if (zone !== "tegamoto") return "手元からしか使用できません"
        if (!canPayResolve(state, pid, null, effect.action, card.colors, "spirit")) return "効果の対象がいないため使用できません"
        return handCardUseTaxDenial(state, pid, 0, tegamotoUseFrom(false, cardId), abilityTaxUsage, 0)
    }
    if ("present" in effect.cost) {
        return presentHandAbilityDenial(state, pid, cardId, effect) ?? (zone !== "hand" ? null : handCardUseTaxDenial(state, pid, 0, FROM_HAND, abilityTaxUsage, 0))
    }
    if ("pay" in effect.cost) {
        if (opponentCantPayCostByEffect(state, pid, card.type)) return "スピリット/ネクサスの効果でコストを支払うことができません"
        const cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card, zone, isChangeEntry(effect) ? "change" : "accel")
        if (!isChangeEntry(effect)) {
            if (oppReserveCores !== undefined && oppReserveCores !== 0) return "相手のリザーブのコアでコストを支払える効果がありません"
            const needsCostError = accelNeedsCostDenial(card, cost)
            if (needsCostError) return needsCostError
            const payError = validatePaySources(state, pid, cost, paySources, paySoulCoreFromReserve, undefined, undefined, paySoulCoreFromReserve === true)
            const accelFrom = zone === "trash" ? undefined : zone === "hand" ? FROM_HAND : tegamotoUseFrom(false, cardId)
            const fieldPaid = (paySources ?? []).reduce((sum, src) => sum + src.count, 0)
            const zoneTaxErr = accelFrom !== undefined && card.type === "spirit" ? handCardUseTaxDenial(state, pid, Math.max(0, cost - fieldPaid), accelFrom, "spiritEffect", cost, { paySources, usesSoulCore: paySoulCoreFromReserve === true }) : null
            const flashTimingUse = Boolean(state.battle && state.isFlashTiming)
            return accelUseTaxDenial(state, pid, accelFrom, flashTimingUse) ?? payError ?? reserveTaxPayDenial(state, pid, "accel", accelFrom, cost, paySources, undefined, paySoulCoreFromReserve, flashTimingUse) ?? zoneTaxErr
        }
        // 【チェンジ】は【アクセル】ではないので、アクセル限定の代価は掛からない（CB04 Q13063）。手札全体の使用税は掛かる（FP18-12）
        const oppErr = validateChangeOppReserve(state, pid, card, cost, oppReserveCores)
        if (oppErr) return oppErr
        const oppPaid = changeOppReservePayAmount(state, pid, card, cost, paySources, paySoulCoreFromReserve === true, oppReserveCores)
        const payError = validatePaySources(state, pid, cost - oppPaid, paySources, paySoulCoreFromReserve, undefined, undefined, paySoulCoreFromReserve === true)
        if (payError !== null || zone === "trash") return payError
        const fieldPaid = (paySources ?? []).reduce((sum, src) => sum + src.count, 0)
        return handCardUseTaxDenial(state, pid, Math.max(0, cost - oppPaid - fieldPaid), zone === "hand" ? FROM_HAND : tegamotoUseFrom(false, cardId), abilityTaxUsage, Math.max(0, cost - oppPaid), { paySources, usesSoulCore: paySoulCoreFromReserve === true })
    }
    const exhaustive: never = effect.cost
    throw new Error(`未対応の handActivated cost: ${String(exhaustive)}`)
}
