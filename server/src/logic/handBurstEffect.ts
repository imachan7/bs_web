// 手札のマジックのバースト効果を発揮する操作（kind:"handBurstEffectGrant"）
import { FROM_HAND } from "../../../shared/rules/handCardTax"
import { effectiveCost, magicEffectiveColors } from "../../../shared/cost"
import { handBurstEffectDenial, noteHandBurstEffectUsed } from "../../../shared/handBurstEffect"
import { handCardUseTaxDenial } from "../../../shared/rules/handCardTax"
import { payHandCardUseTax } from "./effectTax"
import type { EffectAction, EffectDef, GameState, PaySource, PlayerId } from "../type"
import { getCard, log } from "./GameState"
import { markPayConfirmed } from "./actions/pay"
import { burstConditionMet, burstEffectBlocked, continueBurstActivation } from "./keywords/burst"
import { fieldInstanceIdsOf } from "./GameState"
import { payCost, resolveAction } from "./EffectModules"
import { validatePaySources } from "./RuleValidator"
import { notifyTrashGained } from "./rebirth"
import { randomId } from "../../../shared/randomId"

type BurstEntry = Extract<EffectDef, { kind: "burst" }>

// マジックカードのバースト効果を発揮する共通本体（handBurstEffectGrant・BS36-043 allowBurstInsteadOfFlash 共用）。
// 発動でもマジック使用でもないので、効果税・usedMagicCardIds・ownBurstActivated は通らず、thenPay（Q5915）だけ通る
export function resolveMagicBurstEffect(state: GameState, pid: PlayerId, cardId: string): void {
    if (!getCard(cardId).effects.some((e) => e.kind === "burst")) return
    state.players[pid].trashCards.push(cardId)
    notifyTrashGained(state, pid, [cardId])
    fireMagicBurstEffect(state, pid, cardId)
}

// 上のうち、カードを動かさない部分（CB01-008 は原因のマジックがどこにあっても発揮する）
export function fireMagicBurstEffect(state: GameState, pid: PlayerId, cardId: string): void {
    const card = getCard(cardId)
    const entry = card.effects.find((e): e is BurstEntry => e.kind === "burst")
    if (!entry) return
    const blocked = burstEffectBlocked(state, pid, cardId)
    const action: EffectAction = burstConditionMet(state, pid, entry.condition, card.type) && !blocked ? markPayConfirmed(entry.action) : { type: "noop" }
    // バースト事象の値は無い（バースト条件を見ないため）。前の発動の値を読ませない
    delete state.burstEventCost
    delete state.burstEventColors
    delete state.burstEventLifeDamagerId
    // thenPay との合算（Q22650）の元になる、バースト効果そのもので引いた枚数を effectDrawnByUse で数えるための id。
    // 最外のバーストは id を先に決めて resumeEffectId へ置き、burstFinish フレームへ載せて運ぶ
    const burstEffectId = state.currentEffectSource === undefined ? randomId() : undefined
    if (burstEffectId !== undefined) state.resumeEffectId = burstEffectId
    const before = [...fieldInstanceIdsOf(state, pid)]
    resolveAction(state, pid, null, action, undefined, magicEffectiveColors(state, pid, card, true), card.type, undefined, undefined, cardId, undefined, true)
    continueBurstActivation(state, {
        kind: "burstFinish",
        stage: "finish",
        pid,
        cardId,
        actionType: action.type,
        origin: { route: "handUse" },
        ...(entry.thenPay !== undefined && !blocked ? { thenPay: entry.thenPay } : {}),
        ...(burstEffectId !== undefined ? { burstEffectId } : {}),
        before,
    })
}

// 発動でも使用でもないので、効果税（on:"burst"）・usedMagicCardIds・【光芒】の回収・ownBurstActivated は通らない。
// 簡略化：kind:"burst" エントリが複数あるカードは先頭の1つを使う（現状そのようなマジックは無い）
export function doUseHandBurstEffect(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
): string | null {
    const player = state.players[pid]
    const cardId = player.hand[handIndex]
    const denial = handBurstEffectDenial(state, pid, cardId)
    if (denial || cardId === undefined) return denial
    const card = getCard(cardId)
    const cost = effectiveCost(state, pid, card)
    const payError = validatePaySources(state, pid, cost, paySources, paySoulCoreFromReserve, undefined, undefined, paySoulCoreFromReserve === true)
    if (payError) return payError
    const fieldPaid = (paySources ?? []).reduce((sum, s) => sum + s.count, 0)
    const handTaxErr = handCardUseTaxDenial(state, pid, Math.max(0, cost - fieldPaid), FROM_HAND, card.type === "spirit" ? "spiritEffect" : "normal", cost, { paySources, usesSoulCore: paySoulCoreFromReserve === true })
    if (handTaxErr) return handTaxErr
    const entry = card.effects.find((e): e is BurstEntry => e.kind === "burst")
    if (!entry) return "バースト効果を持つマジックカードではありません"
    noteHandBurstEffectUsed(state, pid)

    payCost(state, pid, cost, paySources, 0, paySoulCoreFromReserve)
    payHandCardUseTax(state, pid, FROM_HAND, card.type === "spirit" ? "spiritEffect" : "normal")
    player.hand.splice(handIndex, 1)
    log(state, `${player.name}は手札の${card.name}のバースト効果を発揮した。（コスト${cost}）`)
    resolveMagicBurstEffect(state, pid, cardId)
    return null
}
