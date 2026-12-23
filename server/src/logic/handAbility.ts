// 手札から使う効果（kind:"handActivated"・【アクセル】等）。
// マジックの使用ではないので「マジックを使用したとき」系の誘発は出さず、【氷壁】の対象にもならない（Q999）。
import { findAccelFreeGrant, handAbilityEffectiveCost } from "../../../shared/cost"
import { noteCoverage } from "../../../shared/coverage"
import { cardHasAccel } from "../../../shared/rules/targetFilter"
import type { EffectDef, GameState, PaySource, PlayerId } from "../type"
import { getCard, log } from "./GameState"
import { validateUseHandAbility } from "./RuleValidator"
import { markPayConfirmed } from "./actions/pay"
import { payCostWithSoul, resolveAction } from "./EffectModules"
import { queueHandReduced } from "./fieldEventTriggers"
import { repeatAccelAfter, takeAccelGrants } from "./keywords/accel"
import { beginMagicUse, finishMagicUseOrDefer } from "./magic/inUse"
import { bindMagicUseId } from "./magic/usedTriggers"
import { recordAccelUsed } from "./record"

export function doUseHandAbility(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effectId: string,
    passFlash: (state: GameState, pid: PlayerId) => void,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
): string | null {
    const error = validateUseHandAbility(state, pid, handIndex, effectId, paySources, paySoulCoreFromReserve)
    if (error) return error

    const player = state.players[pid]
    const cardId = player.hand[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const card = getCard(cardId)
    const effect = card.effects.find(
        (e): e is Extract<EffectDef, { kind: "handActivated" }> => e.kind === "handActivated" && e.id === effectId,
    )
    if (!effect) return "効果が見つかりません"
    noteCoverage(effect, "handActivated")

    if ("discardSelf" in effect.cost) {
        player.hand.splice(handIndex, 1)
        player.trashCards.push(cardId)
        queueHandReduced(state, pid, 1)
        log(state, `${player.name}は手札の${card.name}を破棄して効果を発動した。`)
        resolveAction(state, pid, null, markPayConfirmed(effect.action), undefined, card.colors, "spirit", undefined, undefined, cardId)
        if (effect.timing === "flash") passFlash(state, pid)
        return null
    }

    if ("pay" in effect.cost) {
        const accelFree = findAccelFreeGrant(state, pid, card)
        const cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card)
        payCostWithSoul(state, pid, cost, paySources, 0, paySoulCoreFromReserve)
        const repeatSource = takeAccelGrants(state, pid, card, accelFree)
        player.hand.splice(handIndex, 1)
        queueHandReduced(state, pid, 1)
        // 解決し終えるまでは使用中（手元へ行かなければ finishMagicUseOrDefer でトラッシュへ置く。Q998・Q1006）
        const magicUseId = beginMagicUse(state, pid, cardId)
        if (cardHasAccel(card)) recordAccelUsed(state, pid)
        log(state, `${player.name}は手札の${card.name}の効果を使用した。（コスト${cost}）`)
        // 本文に「〜することで」がある場合は確認を出して断れるようにするため、markPayConfirmed は掛けない（Q1006）
        const boundAction = bindMagicUseId(effect.action, magicUseId, accelFree?.summonInsteadOfTegamoto ? true : undefined)
        const srcType = effect.asSpiritEffect ? "spirit" : card.type
        resolveAction(state, pid, null, boundAction, undefined, card.colors, srcType, undefined, undefined, cardId, undefined, undefined, undefined, "accel")
        finishMagicUseOrDefer(state, magicUseId)
        repeatAccelAfter(state, pid, cardId, effectId, repeatSource)
        if (effect.timing === "flash") passFlash(state, pid)
        return null
    }

    const exhaustive: never = effect.cost
    throw new Error(`未対応の handActivated cost: ${String(exhaustive)}`)
}
