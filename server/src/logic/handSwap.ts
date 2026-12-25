// 手札・使用中カードと場のスピリットの非召喚入れ替え（kind:"handSwapWithField"・BS35-XX02、および【チェンジ】・SD42）。
// 召喚ではないためコスト支払い・召喚時効果・召喚反応バースト・召喚制限を通さない（Q5852・Q1137）。
// 元の個体（instanceId）を場に残して cardId だけ差し替えることで、コア（ソウルコア含む）・
// 合体ブレイヴ（異魔神含む）・受けていた期間つき効果・バトル参加を引き継ぐ（Q5846〜Q5851・Q1137）。
// 煌臨元カードも元のスピリットと一緒に手札に戻す（Q1138）。
// 入れ替え後のコア不足による消滅・合体条件喪失による分離は handleAction 末尾の settleRuleProcessing が担う。
import { noteCoverage } from "../../../shared/coverage"
import { handSwapCheck, swapWithHandCheck, type HandSwapEffect, type SwapWithHandEffect } from "../../../shared/rules/handSwap"
import { unknownCondition } from "../../../shared/unknownCondition"
import type { CardInstance, EffectAction, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { COST_PAYMENT, heldEffectId, holdDerived } from "./derivedSettle"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { getCard, log, opponentOf, suspend } from "./GameState"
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
    notifySwapped(state, pid, target)
    return { oldCardId }
}

// 「相手のスピリットが入れ替わったとき」（CB04-031-1）。入れ替えの途中では解決せず、入れ替えた効果（「〜その後」の続きも含む）を
// 解決し終えてから解決する。手札からの操作・起動の入れ替えは効果の外で起きるので、行動の終わりに流れる列へ積む
function notifySwapped(state: GameState, pid: PlayerId, target: CardInstance): void {
    const items: CollectedTrigger[] = []
    fireFieldEventTriggers(state, opponentOf(pid), "opponentSpiritSwapped", { pid, inst: target }, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, items)
    if (items.length > 0) holdDerived(state, heldEffectId(state) ?? COST_PAYMENT, items)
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

// 場のスピリットから始める入れ替え（kind:"swapWithHand"・F31-1）。
// 手札候補が2枚以上で対話モードならカード選択で中断し、答えは swapWithHandInternal で受ける。
// 入れ替えが成立したら then（追加効果）と発生源カードIDを返し、解決は呼び出し側
// （doActivateAbility の resolveAction／再開ハンドラの ctx.resolve）が行う。
// 中断したときは "asked"、成立しなかったときは null
export type SwapWithHandResult = { then: EffectAction; sourceCardId: string; inst: CardInstance } | "asked" | null

function applySwapWithHand(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    effect: SwapWithHandEffect,
    handIndex: number,
): SwapWithHandResult {
    const player = state.players[pid]
    const handCardId = player.hand[handIndex]
    if (handCardId === undefined) return null
    const sourceCardId = inst.cardId
    noteCoverage(effect, "swapWithHand")
    player.hand.splice(handIndex, 1)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, handCardId, inst, "keep")
    log(
        state,
        `${player.name}は${getCard(oldCardId).name}を手札の${getCard(handCardId).name}と入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
    return effect.then !== undefined ? { then: effect.then, sourceCardId, inst } : null
}

export function doSwapWithHand(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    effect: SwapWithHandEffect,
    handIndices: number[],
): SwapWithHandResult {
    if (state.interactiveTargets && handIndices.length >= 2) {
        suspend(state, {
            pid,
            kind: "card",
            prompt: `${getCard(inst.cardId).name}：入れ替える手札のカードを選んでください`,
            candidates: [],
            cardZone: "hand",
            cardOwner: pid,
            cardIndices: handIndices,
            optional: true,
            action: { type: "swapWithHandInternal", instanceId: inst.instanceId, effectId: effect.id },
            selfInstanceId: inst.instanceId,
            sourceCardId: inst.cardId,
            effectSource: { type: "spirit", colors: getCard(inst.cardId).colors, instanceId: inst.instanceId },
        })
        return "asked"
    }
    return applySwapWithHand(state, pid, inst, effect, handIndices[0]!)
}

export const swapWithHandInternalHandler: ActionHandler<"swapWithHandInternal"> = (ctx, action) => {
    const { state, owner, chosenCardIndex } = ctx
    if (chosenCardIndex === undefined) return
    const player = state.players[owner]
    const inst = player.field.spirits.find((s) => s.instanceId === action.instanceId)
    if (!inst) return
    // 選択の間に盤面が変わっていたら、共通判定で確かめ直して候補外なら入れ替えない
    const checked = swapWithHandCheck(state, owner, inst, action.effectId, { resume: true })
    if (typeof checked === "string" || !checked.handIndices.includes(chosenCardIndex)) return
    const result = applySwapWithHand(state, owner, inst, checked.effect, chosenCardIndex)
    if (result !== null && result !== "asked") {
        ctx.resolve(result.then, {
            self: result.inst,
            sourceColors: getCard(result.sourceCardId).colors,
            sourceType: "spirit",
            sourceCardId: result.sourceCardId,
        })
    }
}
