// 概念: バーストの発動コスト（globalConstraint "burstActivationCost"）。発動宣言時に払う。払えなければ発動できず、セットしたまま残る
import { effectiveCost } from "../../../shared/cost"
import { burstActivationCostActive, burstFixedActivationFee } from "../../../shared/rules/activationUseFee"
import type { BurstOrigin, GameState, PlayerId } from "../type"
import { costPayPlan, payAutoPlan } from "./EffectModules"
import { getCard, log, opponentOf } from "./GameState"
import { burstCardIgnoresEffects } from "./keywords/burst"

export function burstActivationFee(state: GameState, holderPid: PlayerId, cardId: string, origin: BurstOrigin): number {
    // 「手札にあるカード」のコスト増減（BS18-060）は手札から発動したとき（【Uハンド】・条件無視の手札発動）だけ効く
    const cardCostFee = burstActivationCostActive(state, holderPid) ? effectiveCost(state, holderPid, getCard(cardId), false, [], false, origin === "uHand" || origin === "hand") : 0
    const fixedFee = origin === "set" && burstCardIgnoresEffects(state, holderPid, cardId, opponentOf(holderPid)) ? 0 : burstFixedActivationFee(state, holderPid)
    return cardCostFee + fixedFee
}

export function burstFeeUnpayable(state: GameState, holderPid: PlayerId, cardId: string, origin: BurstOrigin): boolean {
    const fee = burstActivationFee(state, holderPid, cardId, origin)
    return fee > 0 && costPayPlan(state, holderPid, fee, undefined, false) === null
}

// ponytail: 支払い元は自動（costPayPlan：維持コアを残して払えなければ消滅させて払う）。支払い元を選ばせるなら askCostPay（summonSurcharge.ts）へ載せ替える
export function payBurstActivationFee(state: GameState, holderPid: PlayerId, cardId: string, origin: BurstOrigin): void {
    const fee = burstActivationFee(state, holderPid, cardId, origin)
    if (fee <= 0) return
    const plan = costPayPlan(state, holderPid, fee, undefined, false)
    if (plan === null) return
    payAutoPlan(state, holderPid, fee, 0, plan)
    log(state, `${state.players[holderPid].name}は${getCard(cardId).name}の発動のためコスト${fee}を支払った。`)
}
