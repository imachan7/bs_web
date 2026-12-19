// 概念: バーストの発動コスト（globalConstraint "burstActivationCost"）。発動宣言時に払う。払えなければ発動できず、セットしたまま残る
import { effectiveCost } from "../../../shared/cost"
import { burstActivationCostActive, burstFixedActivationFee } from "../../../shared/rules/activationUseFee"
import type { GameState, PlayerId } from "../type"
import { costPayPlan, payAutoPlan } from "./EffectModules"
import { getCard, log } from "./GameState"
import { burstCardIgnoresEffects } from "./keywords/burst"

export function burstActivationFee(state: GameState, holderPid: PlayerId, cardId: string): number {
    // セット中のバーストは手札ではないので「手札にあるカード」のコスト増減は効かない（BS18-060）
    const cardCostFee = burstActivationCostActive(state, holderPid) ? effectiveCost(state, holderPid, getCard(cardId), false, [], false, false) : 0
    const fixedFee = burstCardIgnoresEffects(cardId) ? 0 : burstFixedActivationFee(state, holderPid)
    return cardCostFee + fixedFee
}

export function burstFeeUnpayable(state: GameState, holderPid: PlayerId, cardId: string): boolean {
    const fee = burstActivationFee(state, holderPid, cardId)
    return fee > 0 && costPayPlan(state, holderPid, fee) === null
}

// ponytail: 支払い元は自動（costPayPlan：維持コアを残して払えなければ消滅させて払う）。支払い元を選ばせるなら askCostPay（summonSurcharge.ts）へ載せ替える
export function payBurstActivationFee(state: GameState, holderPid: PlayerId, cardId: string): void {
    const fee = burstActivationFee(state, holderPid, cardId)
    if (fee <= 0) return
    const plan = costPayPlan(state, holderPid, fee)
    if (plan === null) return
    payAutoPlan(state, holderPid, fee, 0, plan)
    log(state, `${state.players[holderPid].name}は${getCard(cardId).name}の発動のためコスト${fee}を支払った。`)
}
