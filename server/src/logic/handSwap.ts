// 手札と場のスピリットの非召喚入れ替え（kind:"handSwapWithField"。BS35-XX02）。
// 召喚ではないためコスト支払い・召喚時効果・召喚反応バースト・召喚制限を通さない（Q5852）。
// 元の個体（instanceId）を場に残して cardId だけ差し替えることで、疲労/回復状態・コア（ソウルコア含む）・
// 合体ブレイヴ（異魔神含む）・受けていた期間つき効果・バトル参加を引き継ぐ（Q5846〜Q5851）。
// 入れ替え後のコア不足による消滅・合体条件喪失による分離は handleAction 末尾の settleRuleProcessing が担う。
import { noteCoverage } from "../../../shared/coverage"
import { handSwapCheck, type HandSwapEffect } from "../../../shared/rules/handSwap"
import type { CardInstance, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { getCard, log } from "./GameState"
import { refreshLevelAsOverrides } from "./state/continuous"
import { requestChoice } from "./targeting"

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
    const oldCardId = target.cardId
    noteCoverage(effect, "handSwapWithField")

    player.hand.splice(handIndex, 1)
    player.hand.push(oldCardId)
    target.cardId = handCardId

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

    log(
        state,
        `${player.name}は手札の${getCard(handCardId).name}を${getCard(oldCardId).name}と入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
    refreshLevelAsOverrides(state)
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
