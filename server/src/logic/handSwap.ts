// 手札・使用中カードと場のスピリットの非召喚入れ替え（kind:"handSwapWithField"・BS35-XX02、および【チェンジ】・SD42）。
// 召喚ではないためコスト支払い・召喚時効果・召喚反応バースト・召喚制限を通さない（Q5852・Q1137）。
// 元の個体（instanceId）を場に残して cardId だけ差し替えることで、コア（ソウルコア含む）・
// 合体ブレイヴ（異魔神含む）・受けていた期間つき効果・バトル参加を引き継ぐ（Q5846〜Q5851・Q1137）。
// 煌臨元カードも元のスピリットと一緒に手札に戻す（Q1138）。
// 入れ替え後のコア不足による消滅・合体条件喪失による分離は handleAction 末尾の settleRuleProcessing が担う。
import { noteCoverage } from "../../../shared/coverage"
import { handSwapCheck, type HandSwapEffect } from "../../../shared/rules/handSwap"
import { unknownCondition } from "../../../shared/unknownCondition"
import type { CardInstance, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { getCard, log } from "./GameState"
import { moveKourinOriginsTo } from "./keywords/kourin"
import { refreshLevelAsOverrides } from "./state/continuous"
import { requestChoice } from "./targeting"

// 場のスピリット target の cardId を incomingCardId へ差し替え、元のカードと煌臨元カードを手札へ戻す。
// posture は必須（"keep"＝BS35-XX02 の状態維持／"refreshed"＝【チェンジ】の回復状態）
export function swapCardWithFieldSpirit(
    state: GameState,
    pid: PlayerId,
    incomingCardId: string,
    target: CardInstance,
    posture: "keep" | "refreshed",
): { oldCardId: string } {
    const player = state.players[pid]
    const oldCardId = target.cardId
    player.hand.push(oldCardId)
    moveKourinOriginsTo(state, pid, target, "hand")
    target.cardId = incomingCardId

    if (posture === "refreshed") {
        target.isRested = false
        delete target.heavyRested
    } else if (posture !== "keep") {
        unknownCondition("swapCardWithFieldSpirit.posture", posture)
    }

    // 入れ替え前のカードに紐づくターン1回等の使用済み記録だけ外す
    delete target.activatedUsedTurn
    delete target.triggeredUsedTurn
    delete target.triggeredUsedCount
    delete target.stepUsedTurn
    delete target.magicNegateUsedTurn
    delete target.reviveOnDestroyUsedTurn
    delete target.sokuFreeSummonUsedTurn
    delete target.magicFreeUseTurn
    delete target.magicFreeUseCount
    delete target.kyoshuUsed
    delete target.noOnSummon
    delete target.deckSideCores

    refreshLevelAsOverrides(state)
    return { oldCardId }
}

function applyHandSwap(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effect: HandSwapEffect,
    target: CardInstance,
): void {
    const player = state.players[pid]
    const handCardId = player.hand[handIndex]
    if (handCardId === undefined) return
    noteCoverage(effect, "handSwapWithField")

    player.hand.splice(handIndex, 1)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, handCardId, target, "keep")

    log(
        state,
        `${player.name}は手札の${getCard(handCardId).name}を${getCard(oldCardId).name}と入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

export function doHandSwapWithField(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effectId: string,
    passFlash: (state: GameState, pid: PlayerId) => void,
    targetInstanceId?: string,
): string | null {
    const checked = handSwapCheck(state, pid, handIndex, effectId, targetInstanceId)
    if (typeof checked === "string") return checked

    const player = state.players[pid]
    const cardId = player.hand[handIndex]!
    if (targetInstanceId !== undefined) {
        const target = checked.candidates.find((s) => s.instanceId === targetInstanceId)!
        applyHandSwap(state, pid, handIndex, checked.effect, target)
        passFlash(state, pid)
        return null
    }

    if (state.interactiveTargets && checked.candidates.length >= 2) {
        requestChoice(
            state,
            pid,
            `${getCard(cardId).name}：入れ替える自分のスピリットを選んでください`,
            checked.candidates.map((s) => s.instanceId),
            false,
            { type: "handSwapWithFieldInternal", handIndex, effectId },
            null,
        )
        passFlash(state, pid)
        return null
    }

    applyHandSwap(state, pid, handIndex, checked.effect, checked.candidates[0]!)
    passFlash(state, pid)
    return null
}

export const handSwapWithFieldInternalHandler: ActionHandler<"handSwapWithFieldInternal"> = (ctx, action) => {
    const { state, owner, targetInstanceId } = ctx
    if (targetInstanceId === undefined) return
    const player = state.players[owner]
    const cardId = player.hand[action.handIndex]
    if (cardId === undefined) return
    const effect = getCard(cardId).effects.find(
        (e): e is HandSwapEffect => e.kind === "handSwapWithField" && e.id === action.effectId,
    )
    if (!effect) return
    const target = player.field.spirits.find((s) => s.instanceId === targetInstanceId)
    if (!target) return
    applyHandSwap(state, owner, action.handIndex, effect, target)
}
