// 【チェンジ】の共通実行（SD42。BS43_PARTS.md §1・Q1137〜Q1144）。
// 【アクセル】とは別枠（CB04 Q13063）：手元には置かず、本文と派生効果を解決し終えた後に
// 破棄するか条件に合う自分のスピリットと回復状態で入れ替える。
import { flashEffectDenied } from "../../../../shared/rules/flashUse"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { chargeEffectFlashUse } from "../flashUseTax"
import { handAbilityEffectiveCost } from "../../../../shared/cost"
import { changeOppReservePayAmount, changePayFromOppReserveEffect, changePayFromOppReserveKey, effectResolutionColors } from "../../../../shared/rules/handAbilityCost"
import { noteCoverage } from "../../../../shared/coverage"
import { handCardBanned, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { entryActive } from "../../../../shared/rules/effectStop"
import { changeSwapCandidates, shouldCombineAfterChangeSwapAsBrave } from "../../../../shared/rules/handSwap"
import { braveCombineCandidates } from "../../../../shared/summon"
import { currentLevel, effectSources, instColors, instKind } from "../../../../shared/rules/level"
import { isChangeEntry, matchesTarget } from "../../../../shared/rules/targetFilter"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardInstance, EffectAction, EffectDef, GameState, PaySource, PlayerId, ResolvedTargetFilter } from "../../type"
import type { ChangeFromZone, ChangeSwapMode, UseChangeFreeAction } from "../../types/effectActionChange"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { attachBrave } from "../brave"
import { heldEffectId, settleDerived } from "../derivedSettle"
import { autoPayPlan } from "../../../../shared/rules/coreGate"
import { payAutoPlan } from "../payCost"
import { payCostWithSoul, requestCardChoice, resolveAction } from "../EffectModules"
import { createInstance, getCard, log, pushResumeFrames, suspend } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { swapCardWithFieldSpirit } from "../handSwap"
import { beginMagicUse, finishMagicUseOrDefer, redirectMagicInUse } from "../magic/inUse"
import { requestActivationConfirm } from "../targeting"
import { takeFromTrash } from "../zones/trash"
import { tryOfferHandUseNegate } from "../magic/negate"
import { askCostPay } from "../summonSurcharge"
import { takeFromHand, addToHand } from "../zones/hand"

export interface ChangeUseMode {
    from: ChangeFromZone
    pay: "printed" | "free" | { fixed: number } | "autoCost" | { alreadyPaid: number }
    swapMode: ChangeSwapMode
    stayInTrash?: boolean
    swapDest?: "hand" | "trash"
}

type HandActivatedDef = Extract<EffectDef, { kind: "handActivated" }>

export interface ChangeUseInput {
    cardId: string
    effect: HandActivatedDef
    index: number // from の置き場での位置
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    oppReserveCores?: number | undefined
    passFlash?: ((state: GameState, pid: PlayerId) => void) | undefined
}

function activeSwapOutTrigger(state: GameState, pid: PlayerId, target: CardInstance): Extract<EffectDef, { kind: "onChangeSwapOut" }> | undefined {
    const level = currentLevel(target).level
    for (const eff of getCard(target.cardId).effects) {
        if (eff.kind !== "onChangeSwapOut") continue
        if (!entryActive(state, pid, target, eff, level)) continue
        if (eff.phaseTurn) {
            if (state.phase !== eff.phaseTurn.phase) continue
            if (eff.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
            if (eff.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
        }
        return eff
    }
    return undefined
}

function activeChangeDiscardToTegamoto(
    state: GameState,
    pid: PlayerId,
): { inst: CardInstance; eff: Extract<EffectDef, { kind: "changeDiscardToTegamoto" }> } | undefined {
    for (const inst of effectSources(state, pid)) {
        const level = currentLevel(inst).level
        for (const eff of getCard(inst.cardId).effects) {
            if (eff.kind !== "changeDiscardToTegamoto") continue
            if (!entryActive(state, pid, inst, eff, level)) continue
            return { inst, eff }
        }
    }
    return undefined
}

function handleChangeDiscard(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    magicUseId: string,
    fromZone: ChangeFromZone,
    defaultLog: string,
): void {
    const found = fromZone === "hand" ? activeChangeDiscardToTegamoto(state, pid) : undefined
    if (found !== undefined) {
        const { inst, eff } = found
        noteCoverage(eff, "changeDiscardToTegamoto")
        const redirectAction: EffectAction = { type: "redirectUsedMagic", to: "tegamoto", magicUseId }
        if (state.interactiveTargets && eff.optional) {
            requestActivationConfirm(
                state,
                pid,
                `${getCard(inst.cardId).name}の効果で${getCard(cardId).name}を破棄せずに手元に置きますか？`,
                redirectAction,
                inst,
                undefined,
                {
                    sourceColors: instColors(inst),
                    sourceType: instKind(inst),
                    sourceCardId: inst.cardId,
                    sourceInstanceId: inst.instanceId,
                },
                "置く",
            )
            return
        }
        resolveAction(state, pid, inst, redirectAction, undefined, instColors(inst), instKind(inst), undefined, undefined, inst.cardId)
        return
    }
    log(state, defaultLog)
}

function activeSelfChangeSwapTarget(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    changeCardId: string,
): { eff: Extract<EffectDef, { kind: "onSelfChangeSwapTarget" }>; action: EffectAction } | undefined {
    const level = currentLevel(target).level
    for (const eff of getCard(target.cardId).effects) {
        if (eff.kind !== "onSelfChangeSwapTarget") continue
        if (!entryActive(state, pid, target, eff, level)) continue
        if (eff.altAction !== undefined && matchesPick(changeCardId, eff.altAction.whenChangeCard, undefined, target.cardId, state, pid)) {
            return { eff, action: eff.altAction.action }
        }
        if (matchesPick(changeCardId, eff.changeCardPick, undefined, target.cardId, state, pid)) {
            return { eff, action: eff.action }
        }
    }
    return undefined
}

function performChangeSwap(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    swap: { filter: ResolvedTargetFilter; state: "refreshed" },
    afterSwap: { replacedFilter: ResolvedTargetFilter; action: EffectAction } | undefined,
    swapMode: ChangeSwapMode,
    magicUseId: string,
    fromZone: ChangeFromZone,
    target: CardInstance,
    swapOutDecided: boolean,
    swapTriggerDone: boolean,
    swapDest: "hand" | "trash" = "hand",
): void {
    const player = state.players[pid]
    const card = getCard(cardId)
    // FCB06-21（CB06-X05）：入れ替えられるスピリット自身の onChangeSwapOut（入れ替え直前。置いたコアは入れ替え先へ引き継がれる）
    if (!swapOutDecided) {
        const swapOut = activeSwapOutTrigger(state, pid, target)
        if (swapOut !== undefined) {
            noteCoverage(swapOut, "onChangeSwapOut")
            const resumeAction: EffectAction = {
                type: "changeSwapInternal",
                cardId,
                swap,
                ...(afterSwap !== undefined ? { afterSwap } : {}),
                swapMode,
                magicUseId,
                fromZone,
                decided: true,
                targetInstanceId: target.instanceId,
                swapOutDecided: true,
                ...(swapTriggerDone ? { swapTriggerDone: true as const } : {}),
            }
            if (state.interactiveTargets && swapOut.optional) {
                pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: resumeAction }])
                requestActivationConfirm(
                    state,
                    pid,
                    `${getCard(target.cardId).name}の効果を発動しますか？`,
                    swapOut.action,
                    target,
                    undefined,
                    {
                        sourceColors: instColors(target),
                        sourceType: instKind(target),
                        sourceCardId: target.cardId,
                        sourceInstanceId: target.instanceId,
                    },
                )
                return
            }
            resolveAction(state, pid, target, swapOut.action, undefined, instColors(target), instKind(target), undefined, undefined, target.cardId)
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: resumeAction }])
                return
            }
            if (state.winner) return
        }
    }
    // FCB08-8（CB08-036-1・CB08-037-1）：入れ替え対象指定時・手札に戻る前の割り込み（Q13566・Q13567）
    if (!swapTriggerDone) {
        const swapTrigger = activeSelfChangeSwapTarget(state, pid, target, cardId)
        if (swapTrigger !== undefined) {
            noteCoverage(swapTrigger.eff, "onSelfChangeSwapTarget")
            resolveAction(state, pid, target, swapTrigger.action, undefined, instColors(target), instKind(target), undefined, undefined, target.cardId)
            if (state.pendingChoice) {
                pushResumeFrames(state, [
                    {
                        kind: "action",
                        selfInstanceId: null,
                        actorPid: pid,
                        action: {
                            type: "changeSwapInternal",
                            cardId,
                            swap,
                            ...(afterSwap !== undefined ? { afterSwap } : {}),
                            swapMode,
                            magicUseId,
                            fromZone,
                            decided: true,
                            targetInstanceId: target.instanceId,
                            swapOutDecided: true,
                            swapTriggerDone: true,
                        },
                    },
                ])
                return
            }
            if (state.winner) return
            if (!player.field.spirits.some((s) => s.instanceId === target.instanceId)) {
                handleChangeDiscard(state, pid, cardId, magicUseId, fromZone, `${player.name}は入れ替えるスピリットがいないため${card.name}を破棄した。`)
                return
            }
        }
    }
    // 入れ替え直前の状態で afterSwap.replacedFilter とブレイヴ入れ替え後任意合体（FCB06-18）を判定する（入れ替え後の盤面は読まない。FCB06-2）
    const afterSwapMatches = afterSwap !== undefined && matchesTarget(state, pid, target, afterSwap.replacedFilter)
    const combineBraveAfterSwap = shouldCombineAfterChangeSwapAsBrave(state, pid, target, cardId)
    redirectMagicInUse(state, pid, cardId, "field", target.instanceId)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, cardId, target, swap.state, combineBraveAfterSwap ? "stayForCombine" : swapDest, fromZone)
    if (combineBraveAfterSwap) {
        const canCombine = braveCombineCandidates(state, pid, oldCardId).includes(target.instanceId)
        if (canCombine) {
            if (state.interactiveTargets) {
                if (afterSwapMatches && afterSwap !== undefined && !state.winner) {
                    const entry = changeEntryOf(cardId)
                    pushResumeFrames(state, [{
                        kind: "action",
                        selfInstanceId: target.instanceId,
                        actorPid: pid,
                        action: afterSwap.action,
                        sourceColors: effectResolutionColors(card, entry?.colorless),
                        sourceType: entry?.asSpiritEffect ? "spirit" : card.type,
                        sourceCardId: cardId,
                    }])
                }
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(oldCardId).name}を${card.name}に合体させますか？`,
                    candidates: [],
                    options: ["合体する"],
                    optional: true,
                    skipLabel: "手札に戻す",
                    resolveOnSkip: true,
                    action: {
                        type: "changeSwapInternal",
                        cardId,
                        swap,
                        swapMode,
                        magicUseId,
                        fromZone,
                        decided: true,
                        combineBrave: { braveCardId: oldCardId, hostInstanceId: target.instanceId },
                    },
                    selfInstanceId: target.instanceId,
                    sourceCardId: oldCardId,
                })
                return
            }
            attachBrave(state, pid, target, createInstance(oldCardId, state.turn, 0))
            log(state, `${player.name}は${card.name}を${getCard(oldCardId).name}と回復状態で入れ替え、${getCard(oldCardId).name}は手札に戻らず${card.name}に合体した。`)
        } else {
            addToHand(state, pid, [zoneCardId({ cardId: oldCardId })], { noGainReason: "swap" })
            log(state, `${player.name}は${card.name}を${getCard(oldCardId).name}と回復状態で入れ替え、${getCard(oldCardId).name}を手札に戻した。`)
        }
    } else {
        log(
            state,
            `${player.name}は${card.name}を${getCard(oldCardId).name}と回復状態で入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
        )
    }
    if (afterSwapMatches && afterSwap !== undefined && !state.winner) {
        const entry = changeEntryOf(cardId)
        const srcColors = effectResolutionColors(card, entry?.colorless)
        const srcType = entry?.asSpiritEffect ? "spirit" : card.type
        resolveAction(state, pid, target, afterSwap.action, undefined, srcColors, srcType, undefined, undefined, cardId)
    }
}

function resolveChangeSwap(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    swap: { filter: ResolvedTargetFilter; state: "refreshed" },
    afterSwap: { replacedFilter: ResolvedTargetFilter; action: EffectAction } | undefined,
    swapMode: ChangeSwapMode,
    magicUseId: string,
    fromZone: ChangeFromZone,
    swapDest: "hand" | "trash" = "hand",
): void {
    const player = state.players[pid]
    const card = getCard(cardId)
    const candidates = changeSwapCandidates(state, pid, cardId, swap.filter)
    if (candidates.length === 0) {
        handleChangeDiscard(state, pid, cardId, magicUseId, fromZone, `${player.name}は入れ替えるスピリットがいないため${card.name}を破棄した。`)
        return
    }
    if (swapMode === "summonInsteadOfSwap") {
        // 「召喚する／トラッシュに置く」の確認と無償召喚は、マジックの使用後と同じ手順を通す。召喚しなければ外側の finishMagicUseOrDefer が破棄する
        resolveAction(state, pid, null, { type: "redirectUsedMagic", to: "trash", after: { kind: "summonInstead", require: "none" }, magicUseId }, undefined, card.colors, "spirit", undefined, undefined, cardId)
        return
    }
    if (swapMode === "effectOnly") {
        return
    }
    if (swapMode !== "normal") {
        unknownCondition("resolveChangeSwap.swapMode", swapMode)
        return
    }
    if (state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "target",
            prompt: `${card.name}：入れ替える自分のスピリットを選んでください`,
            candidates: candidates.map((s) => s.instanceId),
            optional: true,
            skipLabel: "破棄する",
            resolveOnSkip: true,
            action: { type: "changeSwapInternal", cardId, swap, ...(afterSwap !== undefined ? { afterSwap } : {}), swapMode, magicUseId, fromZone, ...(swapDest !== "hand" ? { swapDest } : {}), decided: true },
            selfInstanceId: null,
            sourceCardId: cardId,
        })
        return
    }
    performChangeSwap(state, pid, cardId, swap, afterSwap, swapMode, magicUseId, fromZone, candidates[0]!, false, false, swapDest)
}

// 本文が pay（または pay を含む chooseActionMode）のとき、入れ替え（とその前の settleDerived）を
// pay の then の続きへ入れる（Q13375：コストを払えなければ入れ替えも起きない）。pay でない枝は後ろへ付ける
function wrapChangeBodyWithSwap(action: EffectAction, tail: EffectAction[]): EffectAction | null {
    if (action.type === "pay") {
        return { ...action, then: { type: "sequence", actions: [action.then, ...tail] } }
    }
    if (action.type === "chooseActionMode" && action.modes.some((m) => m.actions.length === 1 && m.actions[0]!.type === "pay")) {
        return {
            ...action,
            modes: action.modes.map((m) => {
                if (m.actions.length === 1 && m.actions[0]!.type === "pay") {
                    const p = m.actions[0]!
                    return { ...m, actions: [{ ...p, then: { type: "sequence", actions: [p.then, ...tail] } }] }
                }
                return { ...m, actions: [...m.actions, ...tail] }
            }),
        }
    }
    return null
}

export function runChangeUse(
    state: GameState,
    pid: PlayerId,
    mode: ChangeUseMode,
    input: ChangeUseInput,
): void {
    const { cardId, effect } = input
    if (!("pay" in effect.cost)) {
        unknownCondition("runChangeUse.cost", effect.cost as never)
        return
    }
    if (effect.action.type !== "change") {
        unknownCondition("runChangeUse.action", effect.action.type as never)
        return
    }

    const player = state.players[pid]
    const card = getCard(cardId)
    noteCoverage(effect, "handActivated")

    let costText: string
    if (mode.pay === "printed") {
        const cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card, mode.from === "kourinOrigin" || mode.from === "trash" ? undefined : mode.from, "change") // 煌臨元からは必ず free なのでここに来ない
        const oppPaid =
            mode.from === "hand" || mode.from === "tegamoto"
                ? changeOppReservePayAmount(state, pid, card, cost, input.paySources, input.paySoulCoreFromReserve === true, input.oppReserveCores)
                : 0
        if (oppPaid > 0) {
            const opp = state.players[pid === "p1" ? "p2" : "p1"]
            opp.reserve -= oppPaid
            opp.trashCores += oppPaid
            const oppEff = changePayFromOppReserveEffect(state, pid, card)
            if (oppEff) {
                noteCoverage(oppEff, "changePayFromOppReserve")
                ;(player.onceByNameUsed ??= {})[changePayFromOppReserveKey(card, oppEff.id)] = state.turn
            }
            log(state, `${player.name}は【チェンジ】のコストのうち${oppPaid}を相手のリザーブのコアから支払い、相手のトラッシュに置いた。`)
        }
        payCostWithSoul(state, pid, cost - oppPaid, input.paySources, 0, input.paySoulCoreFromReserve)
        costText = `使用した。（コスト${cost}）`
    } else if (mode.pay === "free") {
        costText = "コストを支払わずに使用した。"
    } else if (mode.pay === "autoCost") {
        const cost = handAbilityEffectiveCost(state, pid, effect.cost.pay, effect.cost.reduction, card, undefined, "change")
        const plan = autoPayPlan(state, pid, cost, false, undefined, undefined, false)
        if (plan !== null) payAutoPlan(state, pid, cost, 0, plan)
        costText = `使用した。（コスト${cost}）`
    } else if (typeof mode.pay === "object" && "alreadyPaid" in mode.pay) {
        costText = `使用した。（コスト${mode.pay.alreadyPaid}）`
    } else if (typeof mode.pay === "object" && "fixed" in mode.pay) {
        // 効果で使うときは支払い元の指定が無いので、足りない分は自動でフィールドから払う（候補を出す側と同じ計画）
        const plan = autoPayPlan(state, pid, mode.pay.fixed, false, undefined, undefined, false)
        if (plan !== null) payAutoPlan(state, pid, mode.pay.fixed, 0, plan)
        costText = `使用した。（コスト${mode.pay.fixed}）`
    } else {
        unknownCondition("runChangeUse.pay", mode.pay)
        return
    }

    if (mode.from === "hand") {
        takeFromHand(state, pid, input.index)
    } else if (mode.from === "tegamoto") {
        player.tegamoto.splice(input.index, 1)
    } else if (mode.from === "revealed") {
        // 残りは使用する前に破棄する（Q13109）
        state.revealedCards?.cardIds.splice(input.index, 1)
        resolveAction(state, pid, null, { type: "revealRest", destPid: pid, rest: "trash" })
    } else if (mode.from === "kourinOrigin") {
        // 既に煌臨元からデッキの下へ戻し済み（FCB06-22・Q13428）
    } else if (mode.from === "trash") {
        if (mode.stayInTrash !== true && takeFromTrash(state, pid, input.index, { effectOf: pid, sourceCardId: cardId }) === null) return
    } else {
        unknownCondition("runChangeUse.from", mode.from)
        return
    }

    const magicUseId = beginMagicUse(state, pid, cardId, { isChange: true })
    if (mode.from === "kourinOrigin") {
        // カードはデッキの下のまま移動しない（Q13424・Q13430）ため、finishMagicUse でトラッシュへ二重送りしない
        redirectMagicInUse(state, pid, cardId, "field")
        log(state, `${player.name}は煌臨元の${card.name}をデッキの下に戻し、その【チェンジ】を${costText}`)
    } else if (mode.from === "trash" && mode.stayInTrash === true) {
        // C15B-6（CB15-051）：トラッシュから移動しないため finishMagicUse でトラッシュへ二重送りしない
        redirectMagicInUse(state, pid, cardId, "field")
        log(state, `${player.name}はトラッシュの${card.name}の【チェンジ】を${costText}`)
    } else {
        const fromLabel = mode.from === "hand" ? "手札の" : mode.from === "tegamoto" ? "手元の" : mode.from === "trash" ? "トラッシュの" : "オープンした"
        log(state, `${player.name}は${fromLabel}${card.name}の【チェンジ】を${costText}`)
    }

    // 手札/手元からの【チェンジ】使用も手札/手元のカードの使用（CB08-048）。支払いの後・効果発揮前に割り込む。
    // 無効にされたら支払ったコストは戻らず（Q7861）、カードはトラッシュへ（Q7858）、入れ替えは起きない
    if (mode.from === "hand" || mode.from === "tegamoto") {
        const outerEffectId = heldEffectId(state)
        const res = tryOfferHandUseNegate(
            state,
            pid,
            cardId,
            {
                kind: "change",
                effectId: effect.id,
                from: mode.from,
                swapMode: mode.swapMode,
                magicUseId,
                passFlash: effect.timing === "flash" && input.passFlash !== undefined,
                ...(outerEffectId !== undefined ? { outerEffectId } : {}),
            },
            effect.timing === "flash",
            undefined,
            mode.from,
        )
        if (res === "asked" || res === "negated") return
    }
    continueChangeUse(state, pid, cardId, effect, mode.from, mode.swapMode, magicUseId, heldEffectId(state), effect.timing === "flash" ? input.passFlash : undefined, mode.swapDest)
}

// 【チェンジ】の本文解決と入れ替え。最初の使用と、無効化を断った後の再開（magic/negate.ts）の両方から呼ぶ
export function continueChangeUse(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    effect: HandActivatedDef,
    fromZone: ChangeFromZone,
    swapMode: ChangeSwapMode,
    magicUseId: string,
    outerEffectId: string | undefined,
    passFlash: ((state: GameState, pid: PlayerId) => void) | undefined,
    swapDest: "hand" | "trash" = "hand",
): void {
    const card = getCard(cardId)
    if (effect.action.type !== "change") {
        unknownCondition("continueChangeUse.action", effect.action.type as never)
        return
    }
    const srcColors = effectResolutionColors(card, effect.colorless)
    const srcType = effect.asSpiritEffect ? "spirit" : card.type
    // 別の効果の中で使ったとき（useChangeFree）は、入れ替えの前に本文の派生効果をここで解決する。
    // 効果の外で使ったときは、本文の resolveAction の出口が受け持つ
    const swapAction: EffectAction = {
        type: "changeSwapInternal",
        cardId,
        swap: effect.action.swap,
        ...(effect.action.afterSwap !== undefined ? { afterSwap: effect.action.afterSwap } : {}),
        swapMode: swapMode,
        magicUseId,
        fromZone: fromZone,
        ...(swapDest !== "hand" ? { swapDest } : {}),
    }
    const wrapped = swapMode === "effectOnly" ? null : wrapChangeBodyWithSwap(effect.action.then, [{ type: "settleDerived" }, swapAction])
    state.resumeEffectDefId = effect.id // 選択の画面が、その効果の文だけを出す
    if (wrapped !== null) {
        resolveAction(state, pid, null, wrapped, undefined, srcColors, srcType, undefined, undefined, cardId)
        finishMagicUseOrDefer(state, magicUseId)
    } else {
        resolveAction(
            state,
            pid,
            null,
            effect.action.then,
            undefined,
            srcColors,
            srcType,
            undefined,
            undefined,
            cardId,
        )

        const bodySuspended = state.pendingChoice !== null
        if (!bodySuspended && outerEffectId !== undefined) settleDerived(state, outerEffectId)
        if (state.pendingChoice) {
            pushResumeFrames(state, [
                ...(bodySuspended && outerEffectId !== undefined
                    ? [{ kind: "action" as const, selfInstanceId: null, actorPid: pid, action: { type: "settleDerived" as const }, effectId: outerEffectId }]
                    : []),
                ...(swapMode !== "effectOnly" ? [{ kind: "action" as const, selfInstanceId: null, actorPid: pid, action: swapAction }] : []),
            ])
        } else if (!state.winner && swapMode !== "effectOnly") {
            resolveChangeSwap(state, pid, cardId, effect.action.swap, effect.action.afterSwap, swapMode, magicUseId, fromZone, swapDest)
        }
        finishMagicUseOrDefer(state, magicUseId)
    }

    if (effect.timing === "flash" && passFlash) passFlash(state, pid)
}

const changeHandler: ActionHandler<"change"> = (ctx, action) => {
    // 通常は runChangeUse 経由で then → settleDerived → changeSwapInternal を通る。
    // fireAll 等から直接 action を解決された場合も then だけ安全に解決する
    ctx.resolve(action.then)
}

const changeSwapInternalHandler: ActionHandler<"changeSwapInternal"> = (ctx, action) => {
    const { state, owner, targetInstanceId } = ctx
    if (state.winner) return
    if (action.combineBrave !== undefined) {
        const player = state.players[owner]
        const { braveCardId, hostInstanceId } = action.combineBrave
        const host = player.field.spirits.find((s) => s.instanceId === hostInstanceId)
        if (ctx.chosenOption === "合体する" && host !== undefined && braveCombineCandidates(state, owner, braveCardId).includes(host.instanceId)) {
            attachBrave(state, owner, host, createInstance(braveCardId, state.turn, 0))
            log(state, `${getCard(braveCardId).name}は手札に戻らず${getCard(host.cardId).name}に合体した。`)
        } else {
            addToHand(state, owner, [zoneCardId({ cardId: braveCardId })], { noGainReason: "swap" })
            log(state, `${getCard(braveCardId).name}は手札に戻った。`)
        }
        return
    }
    if (action.decided !== true) {
        resolveChangeSwap(state, owner, action.cardId, action.swap, action.afterSwap, action.swapMode, action.magicUseId, action.fromZone, action.swapDest ?? "hand")
        return
    }
    const player = state.players[owner]
    const card = getCard(action.cardId)
    const chosenId = action.targetInstanceId ?? targetInstanceId
    if (chosenId === undefined) {
        handleChangeDiscard(state, owner, action.cardId, action.magicUseId, action.fromZone, `${player.name}は${card.name}を破棄した。`)
        return
    }
    const target = player.field.spirits.find((s) => s.instanceId === chosenId) ?? player.field.nexuses.find((n) => n.instanceId === chosenId)
    if (!target) {
        handleChangeDiscard(state, owner, action.cardId, action.magicUseId, action.fromZone, `${player.name}は入れ替えるスピリットがいないため${card.name}を破棄した。`)
        return
    }
    performChangeSwap(state, owner, action.cardId, action.swap, action.afterSwap, action.swapMode, action.magicUseId, action.fromZone, target, action.swapOutDecided === true, action.swapTriggerDone === true, action.swapDest ?? "hand")
}

const changeEntryOf = (cardId: string): HandActivatedDef | undefined =>
    getCard(cardId).effects.find((e): e is HandActivatedDef => e.kind === "handActivated" && isChangeEntry(e))

// コストを支払わずに（または fixedCost を支払って）使用できる【チェンジ】の位置（手札・オープンしたカード・煌臨元カードの中）
export function changeFreeCandidates(state: GameState, owner: PlayerId, self: CardInstance | null, action: UseChangeFreeAction): number[] {
    if (action.fixedCost !== undefined && action.fixedCost > 0) {
        if (autoPayPlan(state, owner, action.fixedCost, false, undefined, undefined, false) === null) return []
    }
    const cards =
        action.from === "hand"
            ? state.players[owner].hand
            : action.from === "kourinOrigin"
              ? (self?.kourinOrigins ?? [])
              : action.from === "trash"
                ? state.players[owner].trashCards
                : (state.revealedCards?.cardIds ?? [])
    return cards.flatMap((id, i) => {
        const entry = changeEntryOf(id)
        if (zoneSpiritEffectsDisabled(state, id) || entry === undefined || flashEffectDenied(state, owner, entry.timing)) return []
        if (action.from === "hand" && handCardBanned(state, owner, id) !== null) return []
        if (action.changeCostPaid !== true && action.from === "trash" && action.pay === "cost" && "pay" in entry.cost) {
            const cost = handAbilityEffectiveCost(state, owner, entry.cost.pay, entry.cost.reduction, getCard(id), undefined, "change")
            if (autoPayPlan(state, owner, cost, false, undefined, undefined, false) === null) return []
        }
        return matchesPick(id, action.pick, undefined, self?.cardId, state, owner) ? [i] : []
    })
}

const useChangeFreeHandler: ActionHandler<"useChangeFree"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    const candidates = changeFreeCandidates(state, owner, self, action)
    if (candidates.length === 0) {
        log(state, `${sourceName}：使用できる【チェンジ】がなかった。`)
        return
    }
    if (action.from === "kourinOrigin") {
        if (!self || !self.kourinOrigins) return
        const origins = self.kourinOrigins
        const labelOf = (i: number) => `${i + 1}. ${getCard(origins[i]!).name}`
        let index: number | undefined
        if (action.flashTaxPickedIndex !== undefined) {
            index = action.flashTaxPickedIndex
        } else if (chosenOption !== undefined) {
            index = candidates.find((i) => labelOf(i) === chosenOption)
        } else if (state.interactiveTargets && (action.optional || candidates.length > 1)) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：デッキの下に戻して【チェンジ】を発揮する煌臨元カードを選んでください`,
                candidates: [],
                options: candidates.map(labelOf),
                optional: action.optional,
                action,
                selfInstanceId: self.instanceId,
            })
            return
        } else {
            index = candidates[0]!
        }
        if (index === undefined || !candidates.includes(index)) return
        const cardId = origins[index]!
        const entry = changeEntryOf(cardId)!
        if (entry.timing === "flash") {
            const tax = chargeEffectFlashUse(state, owner, {
                paid: action.flashTaxPaid === true,
                again: { ...action, flashTaxPaid: true, flashTaxPickedIndex: index },
                selfInstanceId: self.instanceId,
                sourceCardId: cardId,
            })
            if (tax !== "go") return
        }
        origins.splice(index, 1)
        if (origins.length === 0) delete self.kourinOrigins
        state.players[owner].deck.push(cardId)
        runChangeUse(state, owner, { from: "kourinOrigin", pay: "free", swapMode: action.swapMode }, { cardId, effect: entry, index })
        return
    }
    if (action.flashTaxPickedIndex === undefined && chosenCardIndex === undefined && state.interactiveTargets && (action.optional || candidates.length > 1)) {
        requestCardChoice(
            state,
            owner,
            `${sourceName}：【チェンジ】を使用するカードを選んでください`,
            action.from === "hand" ? "hand" : action.from === "trash" ? "trash" : "reveal",
            candidates,
            action.optional,
            action,
            self,
            action.optional,
        )
        return
    }
    const index = action.flashTaxPickedIndex ?? chosenCardIndex ?? candidates[0]!
    if (!candidates.includes(index)) return
    const cardId = (action.from === "hand" ? state.players[owner].hand : action.from === "trash" ? state.players[owner].trashCards : state.revealedCards!.cardIds)[index]!
    const entry = changeEntryOf(cardId)!
    const trashCost =
        action.from === "trash" && action.pay === "cost" && "pay" in entry.cost
            ? handAbilityEffectiveCost(state, owner, entry.cost.pay, entry.cost.reduction, getCard(cardId), undefined, "change")
            : undefined
    const needAfter = action.fixedCost ?? (action.changeCostPaid !== true ? trashCost : undefined)
    if (entry.timing === "flash") {
        const tax = chargeEffectFlashUse(state, owner, {
            paid: action.flashTaxPaid === true,
            again: { ...action, flashTaxPaid: true, flashTaxPickedIndex: index },
            selfInstanceId: self ? self.instanceId : null,
            sourceCardId: cardId,
            ...(needAfter !== undefined ? { needAfterCores: needAfter } : {}),
        })
        if (tax !== "go") return
    }
    if (trashCost !== undefined && action.changeCostPaid !== true) {
        if (
            askCostPay(
                state,
                owner,
                trashCost,
                0,
                `${getCard(cardId).name}：【チェンジ】のコスト${trashCost}を支払ってください`,
                cardId,
                { ...action, changeCostPaid: true, flashTaxPickedIndex: index },
                ...(action.optional ? [{ declineLabel: "使用しない" }] : []),
            )
        ) {
            state.pendingChoice!.selfInstanceId = self?.instanceId ?? null
            return
        }
    }
    const payMode =
        action.from === "trash" && action.pay === "cost"
            ? action.changeCostPaid === true && trashCost !== undefined
                ? ({ alreadyPaid: trashCost } as const)
                : ("autoCost" as const)
            : action.fixedCost !== undefined
              ? ({ fixed: action.fixedCost } as const)
              : ("free" as const)
    runChangeUse(
        state,
        owner,
        {
            from: action.from,
            pay: payMode,
            swapMode: action.swapMode,
            ...(action.from === "trash" ? { stayInTrash: action.stayInTrash, swapDest: action.swapDest } : {}),
        },
        { cardId, effect: entry, index },
    )
    if (action.then !== undefined && !state.winner) {
        if (state.pendingChoice) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    selfInstanceId: self?.instanceId ?? null,
                    actorPid: owner,
                    action: action.then,
                    ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                },
            ])
        } else {
            ctx.resolve(action.then)
        }
    }
}

const handlers: Pick<ActionRegistry, "change" | "changeSwapInternal" | "useChangeFree"> = {
    change: changeHandler,
    useChangeFree: useChangeFreeHandler,
    changeSwapInternal: changeSwapInternalHandler,
}

export default handlers
