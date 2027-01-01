// 効果解決中のプレイヤー選択（pendingChoice）への応答と、再開スタックの消化
import { payCoresToTrash } from "./soulCore"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { battleSides } from "../../../shared/rules/battleSides"
import { findCombatant } from "../../../shared/rules/tenshin"
import { setBattler } from "./battler"
import { blockDestroyTolls, blockHeavyExhaustTolls, blockSpiritCoreTolls, blockSpiritCoreMoveTolls } from "../../../shared/block"
import { payBlockSpiritCoreToll, payBlockSpiritCoreTolls } from "./blockSpiritCoreToll"
import { payBlockSpiritCoreMoveToll, payBlockSpiritCoreMoveTolls } from "./blockSpiritCoreMoveToll"
import { heavyExhaustBlockToll, payBlockHeavyExhaustTolls } from "./blockHeavyExhaustToll"
import { applyCoreCapExcess } from "./coreCap"
import { settleRuleProcessing } from "./ruleProcessing"
import { soulCorePaymentError } from "../../../shared/cost"
import { isEffectPayPaid } from "../../../shared/rules/effectPay"
import { isDestroyWaiting, isReturnWaiting } from "../../../shared/rules/waiting"
import { summonPayPlan } from "./summonCores"
import { payMagicCostThenResolve } from "./magic/payThenResolve"
import { offerOpponentAttackStartMagic } from "./magic/cast"
import { announceBurstMagicEffect } from "./keywords/burstMagicEffect"
import { handGainDenial } from "./handGate"
import { onDeckInsertAt } from "./zones/deckFaceUp"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { applyBurstDiscardFaceDownChoice, applyBurstHandSummon, applyBurstNegate, applyMagicBurstNegateByChoice, negateBurstActivation } from "./burstNegate"
import { applySpiritTriggerNegate, markSpiritTriggerNegateDeclined } from "./spiritTriggerNegate"
import { activateBurstCard, applyDeclaredBursts, declareBurst, removeBurstEffectSuppression } from "./keywords/burst"
import { setKyoshuUsed } from "./keywords/kyoshu"
import { continueAttackDeclared, resolveAttackDeclared, resolveAttackTriggers } from "./attackDeclared"
import { declareBurstSetSummon } from "./burstSetSummon"
import type { GameAction, GameState, PaySource, PendingChoice, PlayerId, ResumeFrame } from "../type"
import { findInstanceAnywhere, findSpirit, findBattler, getCard, log, opponentOf, pushResumeFrames, resumeTriggerBatch, setWaitingEvent } from "./GameState"
import { claimGroupOnce, groupOnceUsed, notifyHandGained, restStateHolds, vanishWaitingHolds } from "./fieldEventTriggers"
import { hasPendingFramesOfEffect } from "./derivedSettle"
import { TRASH_SUMMON_OPTION } from "./handFreeSummon"
import { attackStepSkippedFor, instColors, instEffectsSuppressed } from "../../../shared/rules"
import { nextStep } from "../../../shared/rules/stepOrder"
import { claimOnce, ownerPidOfInstance, markUsedOnceThisTurn, usedCountThisTurn } from "./oncePerTurn"
import { emitEffectNoticeFor } from "./effectNotice"
import { EXTRA_STEP_OPTIONS, continueExtraStepAfterAttack, driveTurnStart, endTurn, executeExtraStepCandidate, extraStepKey, runExtraStep, toAttackPhase } from "./PhaseManager"
import { resumeDestroyBatch, resumeDestroyCommit, resumeDestroyNexusCommit, applyCoreDestination, flushCoreDestinations } from "./removal"
import { flushBounces, flushBouncesAfterOrder } from "./bounce"
import { applyBounceRedirectChoice } from "./bounceRedirectChoice"
import { applyBounceStayChoice } from "./bounceStayChoice"
import { applyBounceRedirectOrderChoice } from "./bounceRedirectOrder"
import { applyReturnMoveOrderChoice } from "./returnMoveOrder"
import { resolveRevivePickMany } from "./revivePickMany"
import { resolveReviveCoreDistribute } from "./reviveCoreDistribute"
import { applyFushiSummon } from "./revive"
import { applyReviveCostPick } from "./reviveConfirm"
import { applySpiritMillFreeSummon, declineSpiritMillFreeSummon } from "./millFreeSummon"
import { applyMilledMagicFreeCast } from "./zones/mill"
import { applyNexusReviveConfirm } from "./nexusRevive"
import {
    summonFreeFromTrashIndex,
    continueBurstActivation,
    fireEventBursts,
    applyMagicNegateChoice,
    applyMagicSideChoice,
    applyMagicRepeatChoice,
    applyHandFreeSummon,
    declineHandFreeSummon,
    applyDeckMillNegate,
    applyProvocationUse,
    applyReviveConfirm,
    declineDeckMillNegate,
    declineReviveConfirm,
    declineMagicNegateChoice,
    revertDestroyGroupUsage,
    revertOncePerTurn,
    resolveAction,
    fireBounceTriggers,
    moveReturned,
    flushBraveKeeps,
    applyBraveKeep,
    declineBraveKeep,
    pickBraveKeepOrder,
    detachBraveByOwnerChoice,
    requestActivationConfirm,
    autoPayPlan,
    costPayPlan,
    payAutoPlan,
    fieldSoulToPlacedWhenFree, payCost,
    pruneEffectHandBans,
} from "./EffectModules"
import { blockerDesignateCandidates, validatePaySources } from "./RuleValidator"
import { doCastMagic } from "./magic/cast"
import { useMagicByEffect } from "./magic/effectUse"
import { applyBraveToTegamoto, BRAVE_TO_TEGAMOTO, resumeBraveDestroy } from "./brave"
import { tryBraveFreeSummon } from "./braveFreeSummon"
import { doSummonFromTegamoto } from "./tegamotoSummon"
import { doPlayerSummonAction } from "./playerSummon"
import { isLifeTollPayOption } from "./lifeToll"
import { applyResshinsokuAllocation, applyResshinsokuDestination, continueBlockDeclaration, destroyBlockToll, doAttack, payBlockDestroyTolls, doBlock, doSummon, exhaustBlockToll, finishBlockDeclaration, placeSummonedSpirit, runDeclaredFlashUse } from "./GameEngine"
import { answerFlashTax, chargeEffectFlashUse } from "./flashUseTax"
import { doActivateAbility, revertActivatedUse } from "./activateAbility"
import { finishActivateSetBurst } from "./flashBurstAction"
import { resumeBattleCompare, resumeBattleResolution, resumeLifeDamageResolution } from "./battleResolve"
import { lastBurstSummonedOf, newRecordScope, recordTargets } from "./record"
import { effectStoppedFor } from "../../../shared/rules/effectStop"
import { levelStillMet, sourceAtLevels } from "./levelRecheck"
import { noteCoverage } from "../../../shared/coverage"
import { resolveKagemushaChoice, runKagemushaStep } from "./kagemusha"
import { resolveTargetProtectChoice, runTargetProtectStep } from "./targetProtectSummon"
import { resolveCoreRemoveRedirectChoice, runCoreRemoveRedirectStep } from "./coreRemoveRedirect"
import { resolveZeroCounterChoice } from "./zeroCounter"
import { applyActionTaxNegateChoice, declineActionTaxNegateChoice } from "./actionTaxNegate"
import { applySummonEffectTakeover } from "./summonEffectTakeover"

// 選択を「やめた」ときに、「ターンに1回」を巻き戻す
// （起動能力＝PendingChoice.revertActivated／誘発＝revertTriggered。2026-09-16）
function revertActivatedIfSkipped(state: GameState, pending: PendingChoice): void {
    const r = pending.revertActivated
    if (r) {
        const inst = findInstanceAnywhere(state, r.instanceId)
        if (inst) revertActivatedUse(state, inst, r.effectId)
        // キャンセルした起動効果は発揮していないので、末尾に積んだキーワード発揮の印も取り除く
        state.resumeStack = state.resumeStack.filter(
            (f) => !(f.kind === "action" && f.action.type === "keywordActivatedInternal" && f.action.effectId === r.effectId),
        )
    }
    const t = pending.revertTriggered
    if (t) {
        const inst = findInstanceAnywhere(state, t.instanceId)
        if (inst) revertOncePerTurn(state, inst, t.effectId)
        // 同時破壊グループの仮消費も戻す（キーが無ければ何もしない。fix/destroyed-trigger-once）
        revertDestroyGroupUsage(state, t.instanceId, t.effectId)
        if (t.oncePerGameName) {
            const p = state.players[t.oncePerGameName.pid]
            if (p.usedOncePerGameNames) {
                p.usedOncePerGameNames = p.usedOncePerGameNames.filter((n) => n !== t.oncePerGameName!.name)
            }
        }
        if (t.oncePerGameKeyword) {
            const p = state.players[t.oncePerGameKeyword.pid]
            if (p.usedOncePerGameKeywords) {
                p.usedOncePerGameKeywords = p.usedOncePerGameKeywords.filter((k) => k !== t.oncePerGameKeyword!.keyword)
            }
        }
    }
}

// 効果コストの支払い待ちを断ったとき（#1118）の後始末。支払い待ちを立てる前に付けた印を戻し、
// ゾーンから出して使用中に置いたマジックを元の行き先へ戻す。続き（再開スタック）は呼び出し側が消化する
function applyCostPayDecline(state: GameState, pending: PendingChoice): void {
    revertActivatedIfSkipped(state, pending)
    const decline = pending.effectCostPay?.decline
    if (!decline) return
    const pid = pending.effectCostPay!.pid
    if (decline.revertOnce) {
        const inst = findInstanceAnywhere(state, decline.revertOnce.instanceId)
        if (inst) revertOncePerTurn(state, inst, decline.revertOnce.effectId)
        revertDestroyGroupUsage(state, decline.revertOnce.instanceId, decline.revertOnce.effectId)
        if (decline.revertOnce.oncePerGameName) {
            const gp = state.players[decline.revertOnce.oncePerGameName.pid]
            if (gp.usedOncePerGameNames) gp.usedOncePerGameNames = gp.usedOncePerGameNames.filter((n) => n !== decline.revertOnce!.oncePerGameName!.name)
        }
        if (decline.revertOnce.oncePerGameKeyword) {
            const gp = state.players[decline.revertOnce.oncePerGameKeyword.pid]
            if (gp.usedOncePerGameKeywords) gp.usedOncePerGameKeywords = gp.usedOncePerGameKeywords.filter((k) => k !== decline.revertOnce!.oncePerGameKeyword!.keyword)
        }
    }
    if (decline.kyoshu) {
        const inst = findInstanceAnywhere(state, decline.kyoshu.instanceId)
        if (inst) setKyoshuUsed(state, inst, decline.kyoshu.keyword ?? "kyoshu", decline.kyoshu.used)
    }
    if (decline.assistNexusInstanceId) {
        const nexus = nexusInstances(state.players[pid]).find((n) => n.instanceId === decline.assistNexusInstanceId)
        if (nexus) nexus.isRested = false
    }
    if (decline.restoreSummonEffectInstanceId) {
        const src = state.summonEffectSources?.find((x) => x.instanceId === decline.restoreSummonEffectInstanceId)
        if (src) delete src.resolved
    }
    if (decline.magicFreeUseInstanceId) {
        const inst = findInstanceAnywhere(state, decline.magicFreeUseInstanceId)
        if (inst && inst.magicFreeUseTurn === state.turn && (inst.magicFreeUseCount ?? 0) > 0) inst.magicFreeUseCount = inst.magicFreeUseCount! - 1
    }
    if (decline.restoreUTriggerHitter && state.battle) {
        state.battle.uTriggerHitters = [...new Set([...(state.battle.uTriggerHitters ?? []), decline.restoreUTriggerHitter])]
    }
    if (decline.drawnSeedEffectId) {
        delete state.effectDrawnByUse?.drawnByEffect[decline.drawnSeedEffectId]
        delete state.effectHandGainedByUse?.gainedByEffect[decline.drawnSeedEffectId]
    }
    const ret = decline.magicReturn
    if (ret) {
        // 使用中に置いてあった分を取り除く（beginMagicUse が付け替えた派生効果の枠も戻す）
        const inUse = state.magicsInUse ?? []
        for (let i = inUse.length - 1; i >= 0; i--) {
            if (inUse[i]!.pid === pid && inUse[i]!.cardId === ret.cardId) {
                const slot = state.derivedItems?.find((d) => d.effectId === `cost:${inUse.length}`)
                inUse.splice(i, 1)
                if (slot) slot.effectId = inUse.length > 0 ? `cost:${inUse.length}` : "cost"
                break
            }
        }
        if (state.magicsInUse?.length === 0) delete state.magicsInUse
        const player = state.players[ret.srcPid ?? pid]
        if (ret.to === "revealedFail") {
            if (ret.fromDeck) {
                player.deck.push(ret.cardId)
                log(state, `${getCard(ret.cardId).name}はデッキに残った。`)
            } else if (ret.orHand && !handGainDenial(state, { pid, from: "revealed", cause: "effect" })) {
                player.hand.push(ret.cardId)
                notifyHandGained(state, pid, 1)
                log(state, `${getCard(ret.cardId).name}を手札に加えた。`)
            } else {
                player.trashCards.push(ret.cardId)
                notifyCardsPutToTrashByEffect(state, ret.srcPid ?? pid, [{ cardId: ret.cardId, from: "revealed" }])
            }
        } else if (ret.to === "hand") {
            player.hand.push(ret.cardId)
            notifyHandGained(state, ret.srcPid ?? pid, 1)
        } else if (ret.to === "tegamoto") {
            player.tegamoto.push(ret.cardId)
        } else if (ret.to === "deck") {
            player.deck.push(ret.cardId)
        } else {
            player.trashCards.push(ret.cardId)
        }
    }
    if (decline.magicNegateDecline) {
        declineMagicNegateChoice(state, decline.magicNegateDecline)
    }
}

// pendingChoice（効果解決中のプレイヤー選択）への応答を処理する。
// instanceId 省略時は「選ばない」（optional な選択のみ許可）。
// 選択実行後、退避していた queue（同一トリガー内の残りの誘発）を先頭から順に消化する。
// 途中で新たな pendingChoice が立てば、残りの queue をそちらへ引き継いで中断する。
export function doResolveChoice(
    state: GameState,
    ...rest: Parameters<typeof resolveChoiceInner> extends [GameState, ...infer R] ? R : never
): string | null {
    if (state.pendingChoice?.flashTax) {
        const [pid, instanceId, option, , paySources, soul] = rest
        const error = answerFlashTax(state, pid, state.pendingChoice, { instanceId, option, paySources, soul: soul === true }, runDeclaredFlashUse)
        if (error !== null || state.pendingChoice) return error
        return finishChoiceResolution(state, pid)
    }
    const prev = state.flashEffect
    if (state.pendingChoice?.flashEffect) state.flashEffect = true
    const prevBurst = state.resumeBurst
    if (state.pendingChoice?.burst) state.resumeBurst = state.pendingChoice.burst
    if (state.pendingChoice?.alreadyActivated) state.resumeAlreadyActivated = true
    if (state.pendingChoice?.effectId !== undefined) state.resumeEffectId = state.pendingChoice.effectId
    if (state.pendingChoice?.effectDefId !== undefined) state.resumeEffectDefId = state.pendingChoice.effectDefId
    // 確認・対象選択のあとに効果コストの支払い待ちが立ったら、「ターンに1回」の巻き戻し情報を引き継ぐ（#1118）
    const prevPending = state.pendingChoice
    try {
        const result = resolveChoiceInner(state, ...rest)
        const next = state.pendingChoice
        if (prevPending && !prevPending.effectCostPay && next?.effectCostPay && next.optional === true) {
            if (prevPending.revertActivated && !next.revertActivated) next.revertActivated = prevPending.revertActivated
            if (prevPending.revertTriggered && !next.revertTriggered) next.revertTriggered = prevPending.revertTriggered
        }
        return result
    } finally {
        delete state.resumeEffectId
        delete state.resumeEffectDefId
        delete state.resumeAlreadyActivated
        if (prevBurst) state.resumeBurst = prevBurst
        else delete state.resumeBurst
        if (prev) state.flashEffect = true
        else delete state.flashEffect
    }
}

function resolveChoiceInner(
    state: GameState,
    pid: PlayerId,
    instanceId?: string,
    option?: string,
    cardIndex?: number,
    // 「コストを支払って召喚できる」起動効果（summon{from:"hand"} の payCost）で、
    // リザーブの不足分をフィールドのコアから払うための指定。通常の召喚と同じ支払いUIから届く
    paySources?: PaySource[],
    // リザーブの[ソウルコア]を支払いに使うか（【迷彩】の支払い。2026-10-08 ユーザー確定: 払うかを選ばせる）
    paySoulCoreFromReserve?: boolean,
    allocation?: Record<string, number>,
    // 効果による召喚・配置で、リザーブの[ソウルコア]をコストでなく置くコア（維持コア）に充てる選択（#1428）
    placeSoulCoreFromReserve?: boolean,
    order?: string[],
): string | null {
    const pending = state.pendingChoice
    if (!pending) return "選択待ちの効果がありません"
    if (pending.pid !== pid) return "あなたが選択するタイミングではありません"
    state.recordScope = pending.recordScope ?? newRecordScope()
    setWaitingEvent(state, pending.waitingEvent)

    // デッキへ戻す順番の選択（#1784）。答えは order で1回に全部返す。
    // keys の並べ替え（全部・重複なし）でなければ拒否する
    if (pending.orderPick) {
        const keys = pending.orderPick.keys
        if (order === undefined) {
            return "順番を選んでください"
        } else if (order.length !== keys.length || new Set(order).size !== order.length || order.some((k) => !keys.includes(k))) {
            return "順番の指定が正しくありません"
        }
        if (!pending.bounceRedirectOrder && !pending.returnMoveOrder) {
            state.pendingChoice = null
            const self = pending.selfInstanceId ? findInstanceAnywhere(state, pending.selfInstanceId) ?? null : null
            resolveAction(state, pending.actorPid ?? pending.pid, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, order, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
            if (state.winner) return null
            return finishChoiceResolution(state, pending.actorPid ?? pending.pid)
        }
    } else if (order !== undefined) {
        return "順番の指定が正しくありません"
    }

    // マジックの無効化の確認（鏡の回廊Lv2／【氷壁】）。action は解決せず、
    // 「無効にする」ならコストを払ってマジックの効果を捨て、選ばなければ中断していた解決を続ける
    if (pending.magicNegate) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.magicNegate
        state.pendingChoice = null
        if (option !== undefined) {
            applyMagicNegateChoice(state, info, option)
        } else {
            log(state, `${getCard(info.cardId).name}の効果を無効にしなかった。`)
            declineMagicNegateChoice(state, info)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 特定動作への割り込み税・無効化（kind:"actionTaxNegate"）の確認待ち（N4）
    if (pending.actionTaxNegate) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.actionTaxNegate
        state.pendingChoice = null
        if (option !== undefined) {
            applyActionTaxNegateChoice(state, info, option)
        } else {
            declineActionTaxNegateChoice(state, info)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 相手のバーストの発動を無効にする確認（BS21-052 異合破壊／BS36-XX01 magicNegate alsoBurst／BS49-019-2 裏向き手元除外破棄）。断れば本来の発動を再開する
    if (pending.burstNegate) {
        const info = pending.burstNegate
        if (info.excludeTegamotoFaceDown !== undefined) {
            if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
            if (option === undefined && !pending.optional) return "対象を選択してください"
            state.pendingChoice = null
            if (option !== undefined && applyBurstDiscardFaceDownChoice(state, pending.pid, option, info)) {
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            if (info.resume.kind === "card") {
                activateBurstCard(state, info.burstPid, info.cardId, info.resume.origin, info.resume.ignoreCondition, true, info.resume.via, info.resume.targetAll, info.resume.viaSourceType, info.resume.treatOwnLifeAs, info.resume.burstTrackId, info.resume.suppressionId, info.resume.unpreventableByOpponent)
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            if (info.resume.kind === "declare") {
                declareBurst(state, info.resume.record)
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            state.pendingChoice = { ...info.resume.original, burstNegateChecked: true }
            return resolveChoiceInner(state, info.resume.original.pid, undefined, info.resume.option)
        }
        if (info.handSummon !== undefined) {
            if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
            state.pendingChoice = null
            if (option !== undefined && applyBurstHandSummon(state, pending.pid, info)) {
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            if (info.resume.kind === "card") {
                activateBurstCard(state, info.burstPid, info.cardId, info.resume.origin, info.resume.ignoreCondition, true, info.resume.via, info.resume.targetAll, info.resume.viaSourceType, info.resume.treatOwnLifeAs, info.resume.burstTrackId, info.resume.suppressionId, info.resume.unpreventableByOpponent)
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            if (info.resume.kind === "declare") {
                declareBurst(state, info.resume.record)
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            state.pendingChoice = { ...info.resume.original, burstNegateChecked: true }
            return resolveChoiceInner(state, info.resume.original.pid, undefined, info.resume.option)
        }
        if (info.magicNegateSourceId !== undefined) {
            if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
            state.pendingChoice = null
            if (option !== undefined && applyMagicBurstNegateByChoice(state, info, option)) {
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            if (info.resume.kind === "card") {
                activateBurstCard(state, info.burstPid, info.cardId, info.resume.origin, info.resume.ignoreCondition, true, info.resume.via, info.resume.targetAll, info.resume.viaSourceType, info.resume.treatOwnLifeAs, info.resume.burstTrackId, info.resume.suppressionId, info.resume.unpreventableByOpponent)
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            if (info.resume.kind === "declare") {
                declareBurst(state, info.resume.record)
                if (state.winner) return null
                return finishChoiceResolution(state, pending.pid)
            }
            state.pendingChoice = { ...info.resume.original, burstNegateChecked: true }
            return resolveChoiceInner(state, info.resume.original.pid, undefined, info.resume.option)
        }
        if (instanceId !== undefined && !pending.candidates.includes(instanceId)) return "選択できない対象です"
        if (instanceId === undefined && !pending.optional) return "対象を選択してください"
        state.pendingChoice = null
        if (instanceId !== undefined) {
            applyBurstNegate(state, pending.pid, instanceId, info)
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        if (info.resume.kind === "card") {
            activateBurstCard(state, info.burstPid, info.cardId, info.resume.origin, info.resume.ignoreCondition, true, info.resume.via, info.resume.targetAll, info.resume.viaSourceType, info.resume.treatOwnLifeAs, info.resume.burstTrackId, info.resume.suppressionId, info.resume.unpreventableByOpponent)
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        if (info.resume.kind === "declare") {
            declareBurst(state, info.resume.record)
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        state.pendingChoice = { ...info.resume.original, burstNegateChecked: true }
        return resolveChoiceInner(state, info.resume.original.pid, undefined, info.resume.option)
    }

    // 複数体ブロック（blockRequiresCount）で、アタック側がバトル相手を選ぶ待ち。action は解決しない
    // （BS10-X03巨蟹武神キャンサード：「どれか1体とだけバトルする」）
    if (pending.blockBattlePick) {
        if (instanceId === undefined || !pending.candidates.includes(instanceId)) {
            return "選択できない対象です"
        }
        const blockerPid = pending.blockBattlePick.blockerPid
        state.pendingChoice = null
        if (!state.battle) return null
        state.battle.extraBlockerIds = pending.candidates.filter((id) => id !== instanceId)
        finishBlockDeclaration(state, blockerPid, instanceId)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 【連刃】の2体目ブロッカーの選択待ち。action は解決しない。
    // 選んだら通常のブロック宣言（doBlock）として通す（追加コストの支払いもその経路）。
    // 選ばなければ1体で確定する（optional のときだけ）
    if (pending.renjinSecondBlocker) {
        if (instanceId !== undefined && !pending.candidates.includes(instanceId)) return "選択できない対象です"
        if (instanceId === undefined && !pending.optional) return "対象を選択してください"
        const { blockerPid, firstBlockerInstanceId } = pending.renjinSecondBlocker
        state.pendingChoice = null
        if (!state.battle) return null
        if (instanceId === undefined) {
            delete state.battle.pendingBlockerIds
            finishBlockDeclaration(state, blockerPid, firstBlockerInstanceId)
        } else {
            const error = doBlock(state, blockerPid, instanceId)
            if (error) return error
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // BS31-004-1 のブロッカー指定の選択待ち。action は解決しない。
    // 選ばなければ何も起きず通常のブロック宣言に戻る。連刃で1体目を選んだら候補が残る限り2体目を続けて聞く
    if (pending.blockerDesignate) {
        if (instanceId !== undefined && !pending.candidates.includes(instanceId)) return "選択できない対象です"
        if (instanceId === undefined && !pending.optional) return "対象を選択してください"
        const info = pending.blockerDesignate
        state.pendingChoice = null
        if (!state.battle) return null
        if (instanceId === undefined) {
            log(state, `${state.players[pending.pid].name}はブロッカーを指定しなかった。`)
            return finishChoiceResolution(state, pending.pid)
        }
        const picked = [...info.pickedIds, instanceId]
        const chosen = findBattler(state.players[info.defenderPid], instanceId)
        log(state, `${state.players[pending.pid].name}は${chosen ? getCard(chosen.cardId).name : "スピリット/アルティメット"}をブロッカーに指定した。`)
        if (picked.length < info.count) {
            const source = findBattler(state.players[pending.pid], info.sourceInstanceId)
            const rest = source ? blockerDesignateCandidates(state, pending.pid, info.defenderPid, source, picked) : []
            if (rest.length > 0) {
                state.pendingChoice = {
                    pid: pending.pid,
                    kind: "target",
                    prompt: "相手がブロックするスピリット/アルティメットを指定してください（2体目）",
                    candidates: rest.map((s) => s.instanceId),
                    optional: false,
                    action: { type: "noop" },
                    selfInstanceId: state.battle.attackerInstanceId,
                    blockerDesignate: { ...info, pickedIds: picked },
                }
                return finishChoiceResolution(state, pending.pid)
            }
        }
        state.battle.designatedBlockerIds = picked
        return finishChoiceResolution(state, pending.pid)
    }

    // globalConstraint "lifeToll"（gate:"summon"：SD40-001）の支払い確認待ち。
    // 承諾なら lifeTollPaid:true を付けて同じ召喚操作をやり直し、辞退なら手札に残したまま終了
    if (pending.summonLifeTollConfirm) {
        if (option === undefined || !pending.options?.includes(option)) return "選択できない選択肢です"
        const resume = pending.summonLifeTollConfirm.resume
        state.pendingChoice = null
        if (!isLifeTollPayOption(option)) {
            log(state, `${state.players[pending.pid].name}はライフのコアをボイドに置かなかったため召喚しなかった。`)
            return finishChoiceResolution(state, pending.pid)
        }
        const error = doPlayerSummonAction(state, pending.pid, { ...resume, lifeTollPaid: true })
        if (error) return error
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 相手の『召喚時』効果を引き取るかの確認（P17-17）。断ったことはログに出さない（手札にあることが相手に知れるため）
    if (pending.summonTakeover) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
        const { cardId, ref, original } = pending.summonTakeover
        state.pendingChoice = null
        if (option !== undefined) applySummonEffectTakeover(state, pending.pid, cardId, ref, pending.summonTakeover.payAllByOption?.[option])
        else runActionFrame(state, pending.pid, original)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // F52B-13（BS52-TX03(A)-3・Q23105〜Q23107）：相手のスピリットの『召喚/煌臨/転醒時』効果を自分のスピリット1体疲労で無効にするかの選択
    if (pending.spiritTriggerNegate) {
        if (instanceId !== undefined && !pending.candidates.includes(instanceId)) return "選択できない対象です"
        const payload = pending.spiritTriggerNegate
        state.pendingChoice = null
        if (instanceId !== undefined) applySpiritTriggerNegate(state, pending.pid, payload, instanceId)
        else {
            markSpiritTriggerNegateDeclined(state, payload.token)
            runActionFrame(state, pending.pid, payload.original, payload.replay)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 召喚条件を疲労で無視する発生源の選択待ち（SD36-005）。action は解決せず、
    // 答え（選んだ発生源）を操作に載せて、元の召喚操作と同じ経路でやり直す
    if (pending.summonConditionExhaustPick) {
        if (instanceId === undefined || !pending.candidates.includes(instanceId)) return "選択できない対象です"
        const resume = pending.summonConditionExhaustPick.resume
        state.pendingChoice = null
        const error = doPlayerSummonAction(state, pending.pid, { ...resume, conditionExhaustSourceId: instanceId })
        if (error) return error
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 継続効果 coreCap（【虚空域】BS43-X02）の[ソウルコア]を残すかどうかの選択待ち。action は解決しない
    if (pending.coreCapSoulPick) {
        if (option === undefined || !(pending.options ?? []).includes(option)) return "選択できない候補です"
        const { ownerPid, instanceId: capInstId, max } = pending.coreCapSoulPick
        state.pendingChoice = null
        const target = findBattler(state.players[ownerPid], capInstId)
        if (target) applyCoreCapExcess(state, ownerPid, target, max, option === "[ソウルコア]を残す")
        settleRuleProcessing(state)
        if (state.winner || state.pendingChoice) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // ブロックのコスト（blockExhaustSpirit）で疲労させるスピリットの選択待ち。action は解決しない
    if (pending.blockExhaustPick) {
        if (instanceId === undefined || !pending.candidates.includes(instanceId)) return "選択できない対象です"
        const { blockerPid, blockerInstanceId, destroyTollIndex, spiritCoreTollIndex, spiritCoreMoveTollIndex, heavyTollIndex } = pending.blockExhaustPick
        const chosen = findBattler(state.players[blockerPid], instanceId)
        state.pendingChoice = null
        if (!state.battle || !chosen) return null
        const { attackerPid } = battleSides(state)
        const afterSpiritCore = () =>
            payBlockSpiritCoreMoveTolls(state, blockerPid, blockerInstanceId, 0, () => payBlockDestroyTolls(state, blockerPid, blockerInstanceId, 0))
        if (spiritCoreMoveTollIndex !== undefined) {
            const toll = blockSpiritCoreMoveTolls(state, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))[spiritCoreMoveTollIndex]
            if (toll) payBlockSpiritCoreMoveToll(state, blockerPid, chosen, toll)
            payBlockSpiritCoreMoveTolls(state, blockerPid, blockerInstanceId, spiritCoreMoveTollIndex + 1, () => payBlockDestroyTolls(state, blockerPid, blockerInstanceId, 0))
        } else if (spiritCoreTollIndex !== undefined) {
            const toll = blockSpiritCoreTolls(state, attackerPid, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))[spiritCoreTollIndex]
            if (toll) payBlockSpiritCoreToll(state, blockerPid, chosen, toll)
            payBlockSpiritCoreTolls(state, blockerPid, blockerInstanceId, spiritCoreTollIndex + 1, afterSpiritCore)
        } else if (heavyTollIndex !== undefined) {
            const rec = blockHeavyExhaustTolls(state, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))[heavyTollIndex]
            if (rec) heavyExhaustBlockToll(state, blockerPid, chosen, rec)
            payBlockHeavyExhaustTolls(state, blockerPid, blockerInstanceId, heavyTollIndex + 1, () => payBlockSpiritCoreTolls(state, blockerPid, blockerInstanceId, 0, afterSpiritCore))
        } else if (destroyTollIndex === undefined) {
            exhaustBlockToll(state, blockerPid, chosen)
            payBlockHeavyExhaustTolls(state, blockerPid, blockerInstanceId, 0, () => payBlockSpiritCoreTolls(state, blockerPid, blockerInstanceId, 0, afterSpiritCore))
        } else {
            const rec = blockDestroyTolls(state, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))[destroyTollIndex]
            if (rec) destroyBlockToll(state, blockerPid, chosen, rec)
            payBlockDestroyTolls(state, blockerPid, blockerInstanceId, destroyTollIndex + 1)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // ブロックの追加コスト（blockCost lifeCoreToReserve。BS26-016）の[ソウルコア]選択。action は解決しない
    if (pending.blockLifeSoulPick) {
        if (option === undefined || !(pending.options ?? []).includes(option)) return "選択できない候補です"
        const info = pending.blockLifeSoulPick
        state.pendingChoice = null
        if (!state.battle) return null
        finishBlockDeclaration(state, info.blockerPid, info.instanceId, info.directed, info.coBlockerInstanceId, [
            ...info.soulAnswers,
            option.includes("[ソウルコア]を含める"),
        ])
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // ブロックの追加コスト（blockCost discardHand／discardMagic。BS13-047・BS26-015ほか）の手札破棄選択。action は解決しない
    if (pending.blockDiscardPick) {
        if (cardIndex === undefined || !(pending.cardIndices ?? []).includes(cardIndex)) return "選択できない対象です"
        const info = pending.blockDiscardPick
        state.pendingChoice = null
        if (!state.battle) return null
        finishBlockDeclaration(state, info.blockerPid, info.instanceId, info.directed, info.coBlockerInstanceId, info.soulAnswers, [...info.pickedHandIndices, cardIndex])
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // F31-9：アタック／アタックするかわりの手札破棄選択。action は解決しない。
    // 選んだ手札を足して宣言をやり直す（破棄はやり直し側でまとめて行う）
    if (pending.attackDiscardPick) {
        if (cardIndex === undefined || !(pending.cardIndices ?? []).includes(cardIndex)) return "選択できない対象です"
        const info = pending.attackDiscardPick
        state.pendingChoice = null
        const picked = [...info.pickedHandIndices, cardIndex]
        const error =
            info.mode === "attack"
                ? doAttack(state, info.attackerPid, info.instanceId, info.targetSpiritInstanceId, info.paySources, info.paySoulCoreFromReserve, info.allowRested === true, picked, undefined, info.coAttackerInstanceIds)
                : doActivateAbility(state, info.attackerPid, info.instanceId, info.effectId!, undefined, picked)
        if (error) return error
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // BS20-072 Lv2：アタック時効果発揮のコア支払いの応答。action は解決しない。
    // 置くならリザーブ→トラッシュ、置かないならこのバトルの間アタッカーの『アタック/バトル時』効果を出さない。
    // どちらでも resolveAttackDeclared をやり直す
    if (pending.attackEffectsToll) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
        const info = pending.attackEffectsToll
        state.pendingChoice = null
        const battle = state.battle
        const attacker = findCombatant(state.players[info.attackerPid], info.attackerInstanceId)
        if (battle && attacker) {
            const player = state.players[info.attackerPid]
            if (option === "置く" && player.reserve >= 1) {
                payCoresToTrash(player, 1)
                log(state, `${player.name}はリザーブのコア1個をトラッシュに置いた。`)
            } else {
                battle.attackEffectsSuppressed = true
                log(state, `${player.name}はコアを置かなかったため、${getCard(attacker.cardId).name}の『アタック/バトル時』効果すべては発揮されない。`)
            }
            resolveAttackDeclared(state, info.attackerPid, attacker, info.directed, info.attackerNotExhausted !== true)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 手札からの無償召喚の確認（BS08猫娘アニー）。action は解決しない
    if (pending.handFreeSummon) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.handFreeSummon
        state.pendingChoice = null
        if (option !== undefined) {
            const chosen = option === TRASH_SUMMON_OPTION && info.trashCardId !== undefined ? { ...info, cardId: info.trashCardId, zone: "trash" as const } : info
            // 効果の途中（続きが残っている）で聞いた召喚：召喚時効果などの派生は、元の効果が終わってから解決する
            const effectId = pending.effectId !== undefined && hasPendingFramesOfEffect(state, pending.effectId) ? pending.effectId : undefined
            const card = getCard(chosen.cardId)
            if (effectId !== undefined) state.currentEffectSource = { pid: chosen.pid, type: card.type, colors: card.colors, cardId: card.cardId, effectId }
            try {
                applyHandFreeSummon(state, chosen)
            } finally {
                if (effectId !== undefined) delete state.currentEffectSource
            }
        } else {
            log(state, `${getCard(info.cardId).name}：${info.zone === "trash" ? "トラッシュ" : info.zone === "tegamotoFaceDown" ? "裏向きの手元" : "手札"}から召喚しなかった。`)
            declineHandFreeSummon(state, info)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 手札から破棄されたカード自身の無償召喚の確認（BS09-025忍者サルトベ）。action は解決しない
    if (pending.trashFreeSummon) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.trashFreeSummon
        state.pendingChoice = null
        if (option !== undefined) {
            // 確認を出したあとにトラッシュが動いている可能性があるので、位置が食い違えばIDで取り直す
            const trash = state.players[info.pid].trashCards
            const index = trash[info.trashIndex] === info.cardId ? info.trashIndex : trash.lastIndexOf(info.cardId)
            if (index !== -1) {
                const summonOpts =
                    isEffectPayPaid(info.pay) || info.then !== undefined
                        ? {
                              ...(isEffectPayPaid(info.pay) ? { effectPay: info.pay } : {}),
                              ...(info.then !== undefined ? { then: info.then } : {}),
                          }
                        : undefined
                summonFreeFromTrashIndex(state, info.pid, getCard(info.cardId).name, index, summonOpts)
            }
        } else {
            log(state, `${getCard(info.cardId).name}：トラッシュから召喚しなかった。`)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 戻し待機中の任意の「フィールドに残る」（alsoOnReturn＋optional）の確認。action は解決しない
    if (pending.bounceStayChoice) {
        const err = applyBounceStayChoice(state, pending, option, flushBounces, cardIndex)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 手札行きをコスト支払い等でデッキの上/下へ振り替える確認。action は解決しない
    if (pending.bounceRedirectChoice) {
        const err = applyBounceRedirectChoice(state, pending, option, flushBounces)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 手札行きがデッキの上/下へ振り替わった複数体の順番選択。action は解決しない
    if (pending.bounceRedirectOrder) {
        const err = applyBounceRedirectOrderChoice(state, pending, order, flushBouncesAfterOrder)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 待機時誘発の解決後に、場に残らなかったカードを戻す順番の選択（Q29480）。action は解決しない
    if (pending.returnMoveOrder) {
        const err = applyReturnMoveOrderChoice(state, pending, order, moveReturned)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 復活で手札に入ったカードの行き先。デッキの上を選べば手札の同名の最後の1枚を移す
    if (pending.reviveDestination) {
        if (option === undefined || !(pending.options ?? []).includes(option)) return "選択できない候補です"
        const info = pending.reviveDestination
        state.pendingChoice = null
        const player = state.players[info.pid]
        if (option === "デッキの上に置く" || handGainDenial(state, { pid: info.pid, from: "field", cause: "effect" })) {
            player.deck.unshift(info.cardId)
            onDeckInsertAt(player, 0, 1)
            log(state, `${player.name}の${getCard(info.cardId).name}はデッキの上に置かれた。`)
        } else if (info.bounceRedirect) {
            player.deck.push(info.cardId)
            log(state, `${player.name}の${getCard(info.cardId).name}はデッキの一番下に戻った。`)
        } else {
            player.hand.push(info.cardId)
            notifyHandGained(state, info.pid, 1)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 「破壊される代わりに復活できる」の確認。action は解決せず、
    // 選べばコストを払って復活が確定し、選ばなければ見送っていた破壊をここで行う
    if (pending.reviveConfirm) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const entry = pending.reviveConfirm
        state.pendingChoice = null
        if (option !== undefined) {
            applyReviveConfirm(state, entry)
        } else {
            declineReviveConfirm(state, entry)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 復活の複数選択（pickMany）。選択中・確定のどちらも action は解決しない
    if (pending.revivePickMany) {
        const err = resolveRevivePickMany(state, pending, instanceId, cardIndex, option, flushBounces)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // ライフまたは創界神から離れる対象群へのコア配分（coresToLeaving・FC2-5b / G47-5）。action は解決しない
    if (pending.reviveLifeDistribute) {
        const err = resolveReviveCoreDistribute(state, pending, instanceId, flushBounces)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 起動能力の選択式コスト（疲労させる自分のスピリット／破棄する手札1枚）の選択。action は解決しない。
    // 答えを持って doActivateAbility をやり直す（コストも「ターンに1回」もまだ済んでいない。#1269）
    if (pending.activateCostPick) {
        const entry = pending.activateCostPick
        if (pending.kind === "card") {
            if (cardIndex === undefined || !(pending.cardIndices ?? []).includes(cardIndex)) {
                return "破棄するカードを選んでください"
            }
        } else {
            if (instanceId === undefined || !pending.candidates.includes(instanceId)) {
                return "対象を選択してください"
            }
        }
        state.pendingChoice = null
        const error = doActivateAbility(state, pid, entry.instanceId, entry.effectId, {
            ...(instanceId !== undefined ? { instanceId } : {}),
            ...(cardIndex !== undefined ? { cardIndex } : {}),
        })
        if (error) return error
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 「フィールドに残る」のコストの「使う1体／1つ／1枚」の選択。action は解決しない。
    // 選んだ対象でコストを払って復活が確定する
    if (pending.reviveCostPick) {
        const entry = pending.reviveCostPick
        if (entry.costOptions) {
            const picked = entry.costOptions.find((o) => o.label === option)
            if (!picked) return "選択できない候補です"
            const { costOptions: _omit, ...rest } = entry
            state.pendingChoice = null
            applyReviveCostPick(
                state,
                rest,
                undefined,
                undefined,
                picked.soulFromLife !== undefined
                    ? { soulFromLife: picked.soulFromLife }
                    : picked.replaceVoidCoreWithDraw !== undefined
                      ? { replaceVoidCoreWithDraw: picked.replaceVoidCoreWithDraw, ...(picked.afterCostPaid ? { afterCostPaid: true as const } : {}) }
                      : picked.kourinOriginKey !== undefined
                      ? { kourinOriginKey: picked.kourinOriginKey }
                      : picked.cardId !== undefined
                        ? { tegamotoCardId: picked.cardId }
                        : { fromHand: true },
            )
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        if (pending.selectedCardIndices !== undefined) {
            const chosen = pending.selectedCardIndices
            if (cardIndex !== undefined) {
                if (!(pending.cardIndices ?? []).includes(cardIndex)) return "選択できない対象です"
                if (!chosen.includes(cardIndex) && chosen.length >= 1) return "これ以上選べません（1枚）"
                const next = chosen.includes(cardIndex) ? [] : [cardIndex]
                state.pendingChoice = { ...pending, selectedCardIndices: next, counter: { label: "破棄する", current: next.length, max: 1 } }
                return null
            }
            if (chosen.length !== 1) return "破棄する手札を1枚選んでください"
            cardIndex = chosen[0]
        }
        if (pending.kind === "card") {
            if (cardIndex === undefined || !(pending.cardIndices ?? []).includes(cardIndex)) {
                return "破棄するカードを選んでください"
            }
        } else {
            if (instanceId === undefined || !pending.candidates.includes(instanceId)) {
                return "対象を選択してください"
            }
        }
        state.pendingChoice = null
        applyReviveCostPick(state, entry, instanceId, cardIndex)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // ネクサス版 reviveOnDestroy の確認。action は解決しない。選ばなければ何もせず、
    // 見送っていた破壊は destroyNexusCommit フレームの再開（コミット）で行われる
    if (pending.reviveNexusConfirm) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const entry = pending.reviveNexusConfirm
        state.pendingChoice = null
        if (option !== undefined) {
            applyNexusReviveConfirm(state, entry)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 【ゼロカウンター】の提示・追加提示・解決順（#2147）
    if (pending.zeroCounter) {
        const err = resolveZeroCounterChoice(state, pending, option)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 場の付け替え＋手札の【影武者】の確認・追加提示・順番決定（BS32 u07・N2）
    // コア除去の対象指定し直し（BS47-033 F47-4）の召喚確認・指定し直し
    if (pending.coreRemoveRedirect) {
        const err = resolveCoreRemoveRedirectChoice(state, pending, option, instanceId)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    if (pending.kagemusha) {
        const err = resolveKagemushaChoice(state, pending, option)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    if (pending.targetProtect) {
        const err = resolveTargetProtectChoice(state, pending, option, instanceId)
        if (err) return err
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 【迷彩：N】の支払い（26系）。払ってから指定を含む元の効果を解決し直す。
    // 支払い元の指定が無いとき（AI・自動応答）は autoPayPlan で払う
    if (pending.meisaiPay) {
        if (option === undefined || !(pending.options ?? []).includes(option)) return "支払ってください"
        const info = pending.meisaiPay
        const soul = paySoulCoreFromReserve === true
        const plan = paySources === undefined && !soul ? autoPayPlan(state, info.pid, info.need, false, undefined, undefined, false) : { paySources: paySources ?? [], soulFromReserve: soul }
        if (plan === null) return "コアが足りません"
        const invalid = validatePaySources(state, info.pid, info.need, plan.paySources, plan.soulFromReserve, undefined, undefined, plan.soulFromReserve)
        if (invalid) return invalid
        state.pendingChoice = null
        if (paySources === undefined && !soul) payAutoPlan(state, info.pid, info.need, 0, plan)
        else payCost(state, info.pid, info.need, plan.paySources, 0, plan.soulFromReserve)
        log(state, `${getCard(info.targetCardId).name}の【迷彩】：${state.players[info.pid].name}は${info.need}コストを支払った。`)
        state.meisaiPaidFor = info.targetInstanceId
        const self = pending.selfInstanceId ? findInstanceAnywhere(state, pending.selfInstanceId) ?? null : null
        resolveAction(state, pending.actorPid ?? pending.pid, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 効果の「Nコスト支払う」の支払い。払ってから pay の then を解決する。支払い元の指定が無いとき（AI・自動応答）は autoPayPlan で払う
    if (pending.effectCostPay) {
        // 支払い待ちの「やめる」は発動しない／召喚しないと同じ（#1118）。コストを払わず、続き（再開スタック）へ進む
        if (option === undefined && pending.optional === true) {
            state.pendingChoice = null
            const card = getCard(pending.effectCostPay.sourceCardId)
            if (pending.skipLabel === "召喚しない" || pending.skipLabel === "配置しない") {
                log(state, `${state.players[pending.pid].name}：${card.name}を${pending.skipLabel === "配置しない" ? "配置" : "召喚"}しなかった。`)
            } else if (pending.skipLabel === "支払わない") {
                log(state, `${state.players[pending.pid].name}は${pending.effectCostPay.need}コストを支払わなかったため、${card.name}の効果は無効になった。`)
            } else {
                log(state, `${card.name}：効果を発動しなかった。`)
            }
            applyCostPayDecline(state, pending)
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        if (option === undefined || !(pending.options ?? []).includes(option)) return "支払ってください"
        const info = pending.effectCostPay
        if (info.reserveOnly && paySources !== undefined && paySources.length > 0) return "この支払いはリザーブからだけ行えます"
        const soul = paySoulCoreFromReserve === true
        const chosenAt = (pending.options ?? []).indexOf(option)
        const placeCores = info.keepByOption?.[chosenAt]
        const keep = (placeCores ?? info.keep ?? 0) + (info.tollKeep ?? 0)
        const fieldCap = info.fieldCapByOption?.[chosenAt]
        if (fieldCap !== undefined && (paySources ?? []).reduce((sum, src) => sum + src.count, 0) > fieldCap) return "【音速】ではフィールドのコアを召喚コストに使えません（置くコアと余分コストにだけ使えます）"
        if (fieldCap !== undefined && (paySources ?? []).some((src) => state.players[info.pid].field.grandwalkers.some((g) => g.instanceId === src.instanceId))) return "創界神ネクサスのコアは召喚コストの支払いにだけ使えます"
        // 後で置くコア（keep）もフィールドから払える。フィールドから置くコアに回したぶんはいったんリザーブへ戻し、続きがリザーブから置く
        // 召喚で置くコアを含む支払い（keep あり）は、選択肢・判定と同じ summonPayPlan で払う（味方を消滅させる払い方も含む）
        const requireSoul = info.requireSoulCore === true
        // リザーブの[ソウルコア]を置くコアに充てる選択。自動の計画に任せると通常コアが優先されて
        // 選択が消えるため、手動の支払いとして扱い、再開アクションへ placeSoulCore で運ぶ（#1428）
        const placeSoulFromReserve = placeSoulCoreFromReserve === true && keep >= 1 && state.players[info.pid].soulCore?.zone === "reserve"
        if (placeSoulCoreFromReserve === true && soul) return "[ソウルコア]はコストと置くコアの両方には使えません"
        const auto = paySources === undefined && !soul && !placeSoulFromReserve && placeSoulCoreFromReserve !== false ? (info.keep !== undefined ? summonPayPlan(state, info.pid, info.need + keep, info.reserveOnly === true, requireSoul, info.sourceKeep, placeCores ?? info.keep ?? 0, fieldCap) : costPayPlan(state, info.pid, info.need + keep, info.sourceKeep, (placeCores ?? info.keep ?? 0) >= 1, fieldCap)) : null
        if (paySources === undefined && !soul && !placeSoulFromReserve && placeSoulCoreFromReserve !== false && auto === null) return "コアが足りません"
        const plan = auto ?? { paySources: (keep >= 1 ? fieldSoulToPlacedWhenFree(paySources, info.need) : paySources) ?? [], soulFromReserve: soul }
        if (requireSoul) {
            const soulErr = soulCorePaymentError({
                cost: info.need,
                paySoulCoreFromReserve: plan.soulFromReserve,
                paySources: plan.paySources.filter((s) => s.soulCoreToMaintain !== true),
                soulCore: state.players[info.pid].soulCore,
            })
            if (soulErr) return soulErr
        }
        const invalid = validatePaySources(state, info.pid, info.need + keep, plan.paySources, plan.soulFromReserve || placeSoulFromReserve, info.sourceKeep, undefined, auto === null && plan.soulFromReserve, auto !== null && keep >= 1)
        if (invalid) return invalid
        state.pendingChoice = null
        // 自動の計画（summonPayPlan）で払うときは、リザーブの[ソウルコア]をコストに使わず
        // 維持コア用にリザーブへ残す（続きの召喚が個体へ置く。payAutoPlan）。
        // 手動でフィールドの[ソウルコア]を置くコアへ回したとき（soulCoreToMaintain）は、payCost が既に
        // リザーブへ移して reserve++ 済みなので二重加算せず、続きの召喚に placeSoulCore を渡す
        const soulFromFieldToMaintain = auto === null && plan.paySources.some((s) => s.soulCoreToMaintain === true) && keep >= 1
        const placeSoulCore = soulFromFieldToMaintain || placeSoulFromReserve
        const placed = auto !== null && info.keep !== undefined
            ? payAutoPlan(state, info.pid, info.need, keep, auto, requireSoul).placedFromField
            : payCost(state, info.pid, info.need, plan.paySources, keep, plan.soulFromReserve)
        state.players[info.pid].reserve += placed - (soulFromFieldToMaintain ? 1 : 0)
        if (info.need > 0) log(state, info.surcharge ? `${state.players[info.pid].name}：${getCard(info.sourceCardId).name}のために${info.need}コスト余分に支払った。` : `${getCard(info.sourceCardId).name}：${info.need}コストを支払った。`)
        if (info.announceBurstMagicEffect) announceBurstMagicEffect(state, info.announceBurstMagicEffect.pid, info.announceBurstMagicEffect.cardId, info.announceBurstMagicEffect.timing)
        const self = pending.selfInstanceId ? findInstanceAnywhere(state, pending.selfInstanceId) ?? null : null
        // コストに[ソウルコア]を使ったことは、続きの召喚の『召喚時』の条件（paidWithSoulCore）が読む（#1489）
        const soulForCost = auto === null && (plan.soulFromReserve || plan.paySources.some((s) => s.includeSoulCore === true && s.soulCoreToMaintain !== true))
        const resume =
            placeCores === undefined && !placeSoulCore && !soulForCost
                ? pending.action
                : ({ ...pending.action, ...(placeCores !== undefined ? { placeCores } : {}), ...(placeSoulCore ? { placeSoulCore: true as const } : {}), ...(soulForCost ? { paidWithSoulCore: true as const } : {}) } as typeof pending.action)
        resolveAction(state, pending.actorPid ?? pending.pid, self, resume, info.targetInstanceId, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore === true || soul || plan.paySources.some((s) => s.includeSoulCore === true), pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 同じ持ち主のブレイヴが2体以上待っているとき、どれから決めるか（BRAVE.md §6.3.2）
    if (pending.braveKeepOrder) {
        const at = option === undefined ? -1 : (pending.options ?? []).indexOf(option)
        const id = pending.braveKeepOrder.instanceIds[at]
        if (id === undefined) return "選択できない候補です"
        state.pendingChoice = null
        pickBraveKeepOrder(state, id)
        flushBraveKeeps(state)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 合体数の上限を超えたとき、持ち主がどのブレイヴを分離するか選ぶ（FP18-20・Q18782）
    if (pending.braveOverLimitDetach) {
        const at = option === undefined ? -1 : (pending.options ?? []).indexOf(option)
        const id = pending.braveOverLimitDetach.braveInstanceIds[at]
        if (id === undefined) return "選択できない候補です"
        const hostId = pending.braveOverLimitDetach.hostInstanceId
        state.pendingChoice = null
        const player = state.players[pending.pid]
        const host = [...player.field.spirits, ...player.field.ultimates].find((h) => h.instanceId === hostId)
        const brave = player.field.combinedBraves.find((b) => b.instanceId === id)
        if (host && brave) detachBraveByOwnerChoice(state, pending.pid, host, brave)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 破壊されたスピリットのコアの行き先選び（destroyedCoresToSelf。BS20-X01）。action は解決しない
    if (pending.coreDestination) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.coreDestination
        const at = option === undefined ? -1 : (pending.options ?? []).indexOf(option)
        const dest = at >= 0 ? info.destOptions[at] : undefined
        if (dest === undefined) return "行き先を選択してください"
        state.pendingChoice = null
        state.pendingCoreDestinations?.shift()
        applyCoreDestination(state, info.ownerPid, info.cores, dest)
        flushCoreDestinations(state)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 合体スピリットが場を離れたときの「ブレイヴを残しますか？」の確認（BRAVE.md §6.3）。
    // action は解決せず、選べばコアを置いてフィールドへ戻し、選ばなければトラッシュへ置く
    if (pending.braveKeep) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.braveKeep
        // 支払い元の検証は召喚と同じ形。**指定が無いときは検証しない**（リザーブで足りなければ
        // applyBraveKeep がフィールドのコアから自動で補う。AI・自動応答はここを通る）
        if (option !== undefined && (paySources !== undefined || placeSoulCoreFromReserve === true)) {
            if (paySources?.some((s) => s.includeSoulCore === true)) return "[ソウルコア]はコストとしてのみ支払えます"
            if ((placeSoulCoreFromReserve === true || paySources?.some((s) => s.soulCoreToMaintain === true)) && info.need < 1) {
                return "維持コアを置かないため[ソウルコア]を置くコアに使えません"
            }
            const invalid = validatePaySources(state, info.pid, info.need, paySources, placeSoulCoreFromReserve === true)
            if (invalid) return invalid
        }
        state.pendingChoice = null
        if (option === BRAVE_TO_TEGAMOTO) applyBraveToTegamoto(state, info)
        else if (option !== undefined) applyBraveKeep(state, info, paySources, placeSoulCoreFromReserve)
        else declineBraveKeep(state, info)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 合体中のホストがバトル中に破壊され、ブレイヴを2つ以上残したときの「どちらでバトルを継続しますか」（#869。Q19351・Q19352）。
    // action は解決せず、選んだブレイヴをバトルのアタッカー／ブロッカーに据える
    if (pending.braveBattleContinue) {
        const info = pending.braveBattleContinue
        const at = option === undefined ? -1 : (pending.options ?? []).indexOf(option)
        const id = info.instanceIds[at]
        if (id === undefined) return "選択できない候補です"
        state.pendingChoice = null
        const brave = findInstanceAnywhere(state, id)
        if (brave && setBattler(state, info.pid, brave, info.role)) log(state, `${state.players[info.pid].name}は${getCard(brave.cardId).name}でバトルを継続します。`)
        if (state.winner) return null
        // 別のホストの「残しますか？」が残っていれば、ここで決着させる（#869）。
        // finishChoiceResolution（drainResumeStack）でも flush されるが、解決の場で明示する
        if ((state.pendingBraveKeeps?.length ?? 0) > 0) flushBraveKeeps(state)
        return finishChoiceResolution(state, pending.pid)
    }

    // 器AR（BS13-034）：デッキ破棄効果で破棄されたこのカードを、コストを支払わず召喚するかの確認。action は解決しない
    if (pending.spiritMillFreeSummon) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.spiritMillFreeSummon
        state.pendingChoice = null
        if (option !== undefined) {
            applySpiritMillFreeSummon(state, info)
        } else {
            declineSpiritMillFreeSummon(state, info)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // BS41-092：デッキ破棄で破棄されたこのマジックを、コストを支払わず発揮するかの確認。action は解決しない
    if (pending.milledMagicFreeCast) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.milledMagicFreeCast
        state.pendingChoice = null
        if (option !== undefined) {
            applyMilledMagicFreeCast(state, info)
        } else {
            log(state, `${getCard(info.cardId).name}：発揮しなかった。`)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 【不死】（BS09）：トラッシュのこのカードを、コストを支払って召喚するかの確認。action は解決しない
    if (pending.fushiSummon) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const info = pending.fushiSummon
        state.pendingChoice = null
        if (option === "魔門を疲労させて無償で召喚する") {
            // BS15-064冥府へ続く魔門Lv2：未疲労の魔門を疲労させ、コストを支払わずに召喚する（召喚時効果は発揮されない）
            applyFushiSummon(state, info, true)
        } else if (option !== undefined) {
            applyFushiSummon(state, info)
        } else {
            log(state, `${getCard(info.cardId).name}：【不死】で召喚しなかった。`)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 同時に発揮する誘発のうち「どれから解決するか」（ターンプレイヤーが決める）。
    // action は解決せず、選ばれた番号を記録して誘発バッチの再開へ戻す（docs/design/TIMING_CHART.md §0-3）
    if (pending.triggerOrder) {
        const options = pending.options ?? []
        if (option === undefined) return "どの効果から解決するか選んでください"
        const index = options.indexOf(option)
        if (index < 0 || index >= pending.triggerOrder.count) return "選択できない候補です"
        state.pendingChoice = null
        state.triggerOrderPick = index
        return finishChoiceResolution(state, pending.pid)
    }

    // 【烈神速】：トラッシュのコアの置き先を1個ぶん選ぶ（BS16-X03）。action は解決せず、
    // 選んだ置き先へ1個（一括なら残り全部）置いてから、残っていればまた同じ選択を出す
    if (pending.distributeCores) {
        if (allocation !== undefined) {
            const err = applyResshinsokuAllocation(state, pid, pending.distributeCores, allocation)
            if (err !== null || state.winner) return err
            return finishChoiceResolution(state, pid)
        }
        const options = pending.options ?? []
        if (option === undefined) return "コアの置き先を選んでください"
        const index = options.indexOf(option)
        const destination = pending.distributeCores.destinations[index]
        if (index < 0 || destination === undefined) return "選択できない候補です"
        const info = pending.distributeCores
        state.pendingChoice = null
        applyResshinsokuDestination(state, pid, info, destination)
        if (state.winner) return null
        return finishChoiceResolution(state, pid)
    }

    // 「デッキの破棄を、コストを払って無効にできる」の確認（BS08鳳翼の聖剣Lv2）。action は解決せず、
    // 選べばコストを払って破棄が無効になり、選ばなければ見送っていた破棄をここで行う
    if (pending.deckMillNegate) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const entry = pending.deckMillNegate
        state.pendingChoice = null
        if (option !== undefined) {
            applyDeckMillNegate(state, entry, option)
        } else {
            declineDeckMillNegate(state, entry)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 「相手のメインステップ終了時に使用できる」マジックの使用確認（BS15-079プロボケイション）。
    // action は解決せず、選べば使用してからアタックステップへ、選ばなくてもそのままアタックステップへ進む
    // アタックステップ終了後に行うステップの選択・任意確認・解決順選択（BS15-X04・BSC23-024・BSC23-025）
    if (pending.extraStepChoice) {
        const info = pending.extraStepChoice
        const excluded = info.excludedKeys ?? []
        if (info.mode === "pickOrder") {
            const picked = option === undefined ? undefined : (info.orderCandidates ?? []).find((c) => c.label === option)
            if (!picked) return "処理する効果を選んでください"
            state.pendingChoice = null
            const inst = findInstanceAnywhere(state, picked.sourceInstanceId)
            const effect = inst && getCard(inst.cardId).effects.find((e) => e.kind === "extraStepAfterAttackStep" && e.id === picked.effectId)
            if (inst && effect?.kind === "extraStepAfterAttackStep") {
                executeExtraStepCandidate(state, inst, effect, excluded, false)
            } else {
                continueExtraStepAfterAttack(state, [...excluded, picked.key])
            }
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        if (info.mode === "confirm") {
            if (option !== undefined && option !== "行う" && option !== "行わない") {
                return "選択できない候補です"
            }
            state.pendingChoice = null
            const inst = findInstanceAnywhere(state, info.sourceInstanceId)
            const effect = inst && getCard(inst.cardId).effects.find((e) => e.kind === "extraStepAfterAttackStep" && e.id === info.effectId)
            if (option === "行う" && inst && effect?.kind === "extraStepAfterAttackStep") {
                executeExtraStepCandidate(state, inst, effect, excluded, true)
            } else {
                const key = inst && effect?.kind === "extraStepAfterAttackStep" ? extraStepKey(inst, effect) : `${info.sourceInstanceId}|${info.effectId ?? ""}`
                if (inst) log(state, `${getCard(inst.cardId).name}：追加ステップを行わなかった。`)
                continueExtraStepAfterAttack(state, [...excluded, key])
            }
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        if (option === undefined || !(EXTRA_STEP_OPTIONS as readonly string[]).includes(option)) {
            return "行うステップを選んでください"
        }
        state.pendingChoice = null
        runExtraStep(state, option, option === "メインステップ" ? undefined : { mode: "continueExtraStep", excludedKeys: excluded })
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    if (pending.provocationUse) {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        const entry = pending.provocationUse
        state.pendingChoice = null
        if (option !== undefined) {
            applyProvocationUse(state, entry)
        } else {
            log(state, `${getCard(entry.cardId).name}：使用しなかった。`)
        }
        if (state.winner) return null
        if (!entry.atAttackStart) {
            // 使わなかった直接ターン終了は endTurn に任せる（phase が main なのでアタックステップを経由する）。
            // 入れ替わりターン（nextStep === "refresh"）は使われてもアタックステップへ進まず endTurn へ
            if (option === undefined && entry.endTurnIfDeclined) endTurn(state)
            else if (nextStep(state) === "attack" && !attackStepSkippedFor(state, state.turnPlayer)) toAttackPhase(state)
            else endTurn(state)
        }
        return finishChoiceResolution(state, pending.pid)
    }

    // 再発揮の確認（BS07大天使イスフィール）。action は解決せず、
    // 選べば効果の並びをもう1周し、選ばなければマジック使用時の誘発へ進む
    if (pending.magicRepeat) {
        const options = pending.options ?? []
        // 選ばずに閉じる（スキップ）は「発揮しない」と同じ（「〜できる」の確認式。BS17-X05【魔光芒】）
        const index = option === undefined ? 1 : options.indexOf(option)
        if (index < 0) return "選択できない候補です"
        const info = pending.magicRepeat
        state.pendingChoice = null
        applyMagicRepeatChoice(state, info, index === 0) // 0=もう1度発揮する
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 自身の効果と付与の効果のどちらで使うか（BS32-X05-1 の続き、#1213）。
    // action は解決せず、選んだエントリの一覧を持って使用経路をやり直す
    if (pending.magicEntryChoice) {
        const options = pending.options ?? []
        if (option === undefined) return "どちらの効果で使用するか選んでください"
        const index = options.indexOf(option)
        if (index < 0 || index > 1) return "選択できない候補です"
        const info = pending.magicEntryChoice
        const magicEntries = info.alternatives[index]!
        const continuation = info.continuation
        state.pendingChoice = null
        if (continuation.kind === "cast") {
            const error = doCastMagic(
                state,
                pending.pid,
                continuation.handIndex,
                continuation.targetInstanceId,
                continuation.paySources,
                continuation.fromTegamoto,
                continuation.freeChoice,
                continuation.exReductionTrashIndices,
                continuation.paySoulCoreFromReserve,
                continuation.useSoulCoreOnly,
                continuation.timing,
                magicEntries,
                continuation.fromTegamotoFaceDown,
                continuation.fromTrash,
            )
            if (error) return error
        } else if (continuation.kind === "effectUse") {
            useMagicByEffect(
                state,
                pending.pid,
                continuation.cardId,
                continuation.timing,
                continuation.paidCost,
                continuation.usedVia,
                continuation.inUse === true,
                continuation.hitCardId,
                continuation.ultimateInstanceId,
                continuation.fromHand === true,
                magicEntries,
            )
        } else {
            const action = continuation.action.type === "useMagicCard"
                ? { ...continuation.action, magicEntries }
                : continuation.action
            payMagicCostThenResolve(state, pending.pid, continuation.cardId, continuation.cost, action, {
                ...(continuation.drawnSeed !== undefined ? { drawnSeed: continuation.drawnSeed } : {}),
                ...(continuation.usedVia !== undefined ? { usedVia: continuation.usedVia } : {}),
                ...(continuation.colorless ? { colorless: true as const } : {}),
                ...(continuation.decline !== undefined ? { decline: continuation.decline } : {}),
                ...(continuation.announceBurstMagicEffect !== undefined
                    ? { announceBurstMagicEffect: continuation.announceBurstMagicEffect }
                    : {}),
            })
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 無償化の使用時確認（BS07大天使イスフィールほか）。action は解決せず、
    // 答えを持って doCastMagic をやり直す（コストの支払いはそのやり直しの中で行う）
    if (pending.magicFreeChoice) {
        const options = pending.options ?? []
        if (option === undefined) return "コストを支払うかどうか選んでください"
        const index = options.indexOf(option)
        if (index < 0) return "選択できない候補です"
        const info = pending.magicFreeChoice
        state.pendingChoice = null
        const error = doCastMagic(
            state,
            pending.pid,
            info.handIndex,
            info.targetInstanceId,
            info.paySources,
            info.fromTegamoto,
            index === 0, // 0=コストを支払わずに使用する
            info.exReductionTrashIndices, // 《継召》：確認をはさんでも選択を引き継ぐ
            info.paySoulCoreFromReserve, // リザーブの[ソウルコア]支払いも同じく引き継ぐ
            undefined,
            info.timing,
            undefined,
            info.fromTegamotoFaceDown,
            info.fromTrash,
        )
        if (error) return error
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 【神速】召喚の無償化（kind:"sokuFreeSummon"）の使用時確認。action は解決せず、
    // 答えを持って doSummon をやり直す（コストの支払いはそのやり直しの中で行う）
    if (pending.sokuFreeChoice?.braveFree) {
        const options = pending.options ?? []
        if (option === undefined) return "召喚の方法を選んでください"
        const index = options.indexOf(option)
        if (index < 0) return "選択できない候補です"
        const info = pending.sokuFreeChoice
        state.pendingChoice = null
        const summon: Extract<GameAction, { type: "summon" }> = {
            type: "summon",
            handIndex: info.handIndex,
            braveFreeChoice: index === 0,
            ...(info.fromTegamotoFaceDown ? { fromTegamotoFaceDown: true as const } : info.fromTegamoto ? { fromTegamoto: true as const } : {}),
            ...(info.level !== undefined ? { level: info.level } : {}),
            ...(info.paySources !== undefined ? { paySources: info.paySources } : {}),
            ...(info.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: info.braveTargetInstanceId } : {}),
        }
        const viaCore = tryBraveFreeSummon(state, pending.pid, summon)
        const error =
            viaCore !== undefined
                ? viaCore
                : info.fromTegamoto || info.fromTegamotoFaceDown
                  ? doSummonFromTegamoto(state, pending.pid, summon)
                  : doSummon(state, pending.pid, info.handIndex, info.paySources, info.level, undefined, undefined, info.braveTargetInstanceId)
        if (error) return error
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }
    if (pending.sokuFreeChoice) {
        const options = pending.options ?? []
        if (option === undefined) return "コストを支払うかどうか選んでください"
        const index = options.indexOf(option)
        if (index < 0) return "選択できない候補です"
        const info = pending.sokuFreeChoice
        state.pendingChoice = null
        const error = info.fromTegamoto || info.fromTegamotoFaceDown
            ? doSummonFromTegamoto(state, pending.pid, {
                  type: "summon",
                  handIndex: info.handIndex,
                  ...(info.fromTegamotoFaceDown ? { fromTegamotoFaceDown: true as const } : { fromTegamoto: true as const }),
                  ...(info.level !== undefined ? { level: info.level } : {}),
                  ...(info.cores !== undefined ? { cores: info.cores } : {}),
                  ...(info.paySources !== undefined ? { paySources: info.paySources } : {}),
                  ...(info.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: info.braveTargetInstanceId } : {}),
                  ...(info.exReductionTrashIndices !== undefined ? { exReductionTrashIndices: info.exReductionTrashIndices } : {}),
                  ...(info.paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve: info.paySoulCoreFromReserve } : {}),
                  ...(info.placeSoulCoreFromReserve !== undefined ? { placeSoulCoreFromReserve: info.placeSoulCoreFromReserve } : {}),
                  sokuFreeChoice: index === 0, // 0=コストを支払わずに召喚する
                  ...(info.mode !== undefined ? { mode: info.mode } : {}),
                  ...(info.preludeTargets !== undefined ? { preludeTargets: info.preludeTargets } : {}),
              })
            : doSummon(
            state,
            pending.pid,
            info.handIndex,
            info.paySources,
            info.level,
            undefined,
            undefined,
            info.braveTargetInstanceId,
            undefined,
            undefined,
            info.exReductionTrashIndices,
            info.paySoulCoreFromReserve,
            info.placeSoulCoreFromReserve,
            index === 0, // 0=コストを支払わずに召喚する
            undefined,
            undefined,
            undefined,
            info.cores,
            undefined,
            undefined,
            undefined,
            undefined,
            info.mode,
            undefined,
            undefined,
            info.preludeTargets,
        )
        if (error) return error
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    // 対象の変更の確認（BS02封印された魔導書Lv1）。action は解決せず、
    // どちらを対象として残すかを記録してから、中断していたマジックの解決を続ける。
    // options の並びは BOTH_SIDES_REDIRECT_OPTIONS（0=変更しない / 1=相手のみ / 2=自分のみ）で、
    // 「相手」「自分」はどちらも**魔導書の持ち主から見た**呼び方
    if (pending.magicSideChoice) {
        const options = pending.options ?? []
        if (option === undefined) return "対象をどちらに変更するか選んでください"
        const index = options.indexOf(option)
        if (index < 0) return "選択できない候補です"
        const info = pending.magicSideChoice
        state.pendingChoice = null
        const keepPid =
            index === 0 ? null : index === 1 ? opponentOf(info.ownerPid) : info.ownerPid
        applyMagicSideChoice(state, info, keepPid)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    if (pending.kind === "option") {
        if (option !== undefined && !(pending.options ?? []).includes(option)) {
            return "選択できない候補です"
        }
        if (option === undefined && !pending.optional) {
            return "選択肢を選んでください"
        }
        state.pendingChoice = null
        if (pending.burstSetSummon) {
            // セット中カードの召喚宣言（burstSetSummonOnAttack）。「使う」で初めてオープンし、
            // 断ればカード名・番号をログにも出さない（burstActivate の確認と同じ秘匿）
            const info = pending.burstSetSummon
            if (option === "使う") {
                declareBurstSetSummon(state, info.pid, info.cardId, info.effectId)
                for (let i = state.resumeStack.length - 1; i >= 0; i--) {
                    const f = state.resumeStack[i]!
                    if (f.kind === "attackDeclared" && f.burstSetSummon?.cardId === info.cardId) {
                        f.burstSetSummon.declared = true
                        break
                    }
                }
            } else {
                log(state, "効果：効果を発動しなかった。")
            }
            if (state.winner) return null
            return finishChoiceResolution(state, pending.pid)
        }
        const self = pending.selfInstanceId ? findInstanceAnywhere(state, pending.selfInstanceId) ?? null : null
        // 実行者は actorPid（省略時は選択者自身）。「相手に選ばせて自分の効果として解決する」形に対応する
        const actor = pending.actorPid ?? pending.pid
        if (option !== undefined) {
            // confirm（「〜できる」の発動確認）は選んだラベルを渡さない。
            // 渡すと、選択肢を解釈するアクション（grantColorChoice 等）が誤動作する
            if (pending.confirm) {
                // 発動を選んだ側もログに残す（発動しなかった場合と対になる。発生源がログから追えるように）
                log(state, `${pending.sourceCardId !== undefined ? getCard(pending.sourceCardId).name : self ? getCard(self.cardId).name : "効果"}：効果を発動した。`)
                if (pending.burstThenPay) {
                    // バーストのthenPay：確認どおりコストを支払ってから発揮する（docs/design/BURST.md）
                    const info = pending.burstThenPay
                    if (info.timing === "flash") {
                        const res = chargeEffectFlashUse(state, info.pid, {
                            paid: false,
                            again: { type: "burstThenPayFlash", pid: info.pid, cardId: info.cardId, cost: info.cost, action: pending.action, ...(info.drawn !== undefined ? { drawn: info.drawn } : {}), ...(info.colorless ? { colorless: true as const } : {}), flashTaxPaid: true },
                            selfInstanceId: null,
                            sourceCardId: info.cardId,
                            needAfterCores: info.cost,
                        })
                        if (res !== "go") return finishChoiceResolution(state, pending.pid)
                    }
                    payMagicCostThenResolve(state, info.pid, info.cardId, info.cost, pending.action, {
                        drawnSeed: info.drawn,
                        usedVia: "burst",
                        ...(info.colorless ? { colorless: true as const } : {}),
                        announceBurstMagicEffect: { pid: info.pid, cardId: info.cardId, timing: info.timing },
                    })
                } else if (pending.burstActivate && !pending.burstNegateChecked && negateBurstActivation(state, pending.burstActivate.pid, pending.burstActivate.cardId, { kind: "confirm", original: pending, option })) {
                    // 無効にした、または相手の BS21-052 の確認待ち（続きは burstNegate の解決で行う）
                } else if (pending.burstActivate) {
                    // バーストの発動（宣言）の確認。効果の適用は applyDeclaredBursts が、以降に解決する効果が無くなってから行う（BURST.md §1.4）
                    const { eventCostOptions, ...record } = pending.burstActivate
                    const chosen = eventCostOptions?.[(pending.options ?? []).indexOf(option)]
                    declareBurst(state, chosen !== undefined ? { ...record, eventCost: chosen } : record)
                } else {
                    // ライフを動かさないライフ置換の確認：「発動する」の答えを、再開スタックの lifeDamageResolve フレームの控えへ明示的に載せる
                    // （締めはデッキ枚数などの差からは推し量らない。F12①）
                    if (pending.lifeDamageReplace) {
                        for (let i = state.resumeStack.length - 1; i >= 0; i--) {
                            const f = state.resumeStack[i]!
                            if (f.kind === "lifeDamageResolve" && f.settle?.noLifeReduction) {
                                f.settle.executed = true
                                break
                            }
                        }
                    }
                    delete state.effectFizzled
                    resolveAction(state, actor, self, pending.action, pending.confirmTargetInstanceId, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
                    // 発動を選んだがコストを払えず不発だった＝発揮していないので「ターンに1回」を戻す（2026-09-16）
                    if (state.effectFizzled) revertActivatedIfSkipped(state, pending)
                    delete state.effectFizzled
                }
            } else {
                resolveAction(state, actor, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, option, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
            }
        } else if (pending.resolveOnSkip) {
            resolveAction(state, actor, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
        } else {
            const name = pending.sourceCardId !== undefined ? getCard(pending.sourceCardId).name : self ? getCard(self.cardId).name : "効果"
            log(state, pending.confirm ? `${name}：効果を発動しなかった。` : `${name}：選択しなかった。`)
            if (pending.declineAction) resolveAction(state, actor, self, pending.declineAction, undefined, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
            // 「〜できる」を断った＝発揮していないので「ターンに1回」を戻す（2026-09-16）
            revertActivatedIfSkipped(state, pending)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.pid)
    }

    if (pending.kind === "card") {
        if (cardIndex !== undefined && !(pending.cardIndices ?? []).includes(cardIndex)) {
            return "選択できない対象です"
        }
        if (cardIndex === undefined && !pending.optional) {
            return "対象を選択してください"
        }
        state.pendingChoice = null
        const self = pending.selfInstanceId ? findInstanceAnywhere(state, pending.selfInstanceId) ?? null : null
        if (cardIndex !== undefined) {
            resolveAction(state, pending.actorPid ?? pending.pid, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, undefined, cardIndex, pending.sourceCardId, paySources, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, paySoulCoreFromReserve, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
        } else if (pending.resolveOnSkip) {
            // 「選び終わったら後処理がある」効果（BS08堕天使ミカファール：破棄した枚数ぶんドローする）。
            // スキップ＝「もう選ばない」の合図なので、cardIndex なしで action をもう一度解決させる
            resolveAction(state, pending.actorPid ?? pending.pid, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
        } else {
            // 起動能力から出た選択をやめた＝発揮しなかった扱いにして、同じターンにもう一度起動できるようにする
            revertActivatedIfSkipped(state, pending)
            log(state, `${pending.sourceCardId !== undefined ? getCard(pending.sourceCardId).name : self ? getCard(self.cardId).name : "効果"}：選択しなかった。`)
        }
        if (state.winner) return null
        return finishChoiceResolution(state, pending.actorPid ?? pending.pid)
    }

    if (pending.keepZonePick !== undefined && option !== undefined) {
        if (!(pending.options ?? []).includes(option)) {
            return "選択できない対象です"
        }
        state.pendingChoice = null
        const self = pending.selfInstanceId ? findInstanceAnywhere(state, pending.selfInstanceId) ?? null : null
        resolveAction(state, pending.actorPid ?? pending.pid, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, option, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
        if (state.winner) return null
        return finishChoiceResolution(state, pending.actorPid ?? pending.pid)
    }

    if (instanceId !== undefined && !pending.candidates.includes(instanceId)) {
        return "選択できない対象です"
    }
    if (instanceId === undefined && !pending.optional) {
        return "対象を選択してください"
    }

    state.pendingChoice = null
    const self = pending.selfInstanceId ? findInstanceAnywhere(state, pending.selfInstanceId) ?? null : null

    if (instanceId !== undefined) {
        resolveAction(state, pending.actorPid ?? pending.pid, self, pending.action, instanceId, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
    } else if (pending.resolveOnSkip) {
        // 「選び終わったら後処理がある」効果（予算内で好きなだけ破壊するトグル選択）。
        // スキップ＝「これで確定」の合図なので、対象なしで action をもう一度解決させる
        resolveAction(state, pending.actorPid ?? pending.pid, self, pending.action, undefined, pending.effectSource?.colors, pending.effectSource?.type, undefined, undefined, pending.sourceCardId, undefined, undefined, pending.effectSource?.instanceId, pending.effectSource?.usedVia, pending.effectSource?.paidWithSoulCore, pending.effectSource?.soulCoreAtLeave, undefined, pending.effectSource?.treatOwnLifeAs, undefined, pending.effectSource?.burstTrackId, undefined, undefined, undefined, undefined, pending.effectSource?.fromGrandwalkerSkill, undefined, undefined, pending.effectSource?.denyBurstEffect, pending.effectSource?.unpreventableByOpponent)
    } else {
        log(state, `${pending.sourceCardId !== undefined ? getCard(pending.sourceCardId).name : self ? getCard(self.cardId).name : "効果"}：対象を選ばなかった。`)
    }
    if (state.winner) return null
    return finishChoiceResolution(state, pending.actorPid ?? pending.pid)
}

// 選択解決後の共通後処理：queue を消化し、消化しきって新たな選択待ちも無く勝敗も未決なら、
// ステップ誘発の pendingChoice で中断していたターン開始処理を続きのステップから再開する
// （百識の谷Lv1のドローステップ破棄選択など。中断していなければ resumeTurnStart は no-op）。
function finishChoiceResolution(state: GameState, pid: PlayerId): string | null {
    drainResumeStack(state, pid)
    return null
}

// 効果アクションのフレーム1つを、ガードを確かめてから解決する（再開スタックの消化と、derivedSettle の出口の列が使う）
export function runActionFrame(
    state: GameState,
    pid: PlayerId,
    frame: Extract<ResumeFrame, { kind: "action" }>,
    replay?: NonNullable<import("../type").PendingChoice["spiritTriggerNegate"]>["replay"],
): void {
    // requiresPendingDestructionOf：破壊で誘発した効果の列の残り。途中で
    // 「フィールドに残る／戻る」が解決してその破壊が無かったことになっていれば空振りさせる
    // （docs/design/TIMING_CHART.md）。フレームは消さず、ここで無効化する
    // 記録の枠：同じ効果の続きは自分の枠へ、持たないフレーム（別の効果）は新しい枠で（IF_UNIFY.md §6）
    state.recordScope = frame.recordScope ?? newRecordScope()
    if (frame.fallbackLastTargets !== undefined && state.lastTargets?.[state.recordScope] === undefined) {
        recordTargets(state, frame.fallbackLastTargets, state.recordScope)
    }
    // 欄が無い破壊の列の項目は、見張り先のカードの待機の出来事で誘発した効果
    // （null＝「無し」と明示したフレームは、見張り先があっても無しのまま）
    setWaitingEvent(state, frame.waitingEvent !== undefined ? frame.waitingEvent : frame.requiresPendingDestructionOf !== undefined ? findInstanceAnywhere(state, frame.requiresPendingDestructionOf)?.waiting?.event : undefined)
    if (frame.requiresPendingDestructionOf !== undefined) {
        const target = findInstanceAnywhere(state, frame.requiresPendingDestructionOf)
        if (target == null || !isDestroyWaiting(target)) return
    }
    if (frame.requiresPendingLeaveOf !== undefined && findInstanceAnywhere(state, frame.requiresPendingLeaveOf)?.waiting === undefined) return
    if (frame.requiresAnyPendingLeaveOf !== undefined && !frame.requiresAnyPendingLeaveOf.some((id) => { const w = findInstanceAnywhere(state, id)?.waiting; return w?.kind === "return" && w.byOpponent === true })) return
    if (groupOnceUsed(state, frame.groupOnce)) return
    if (frame.requiresRestStateOf !== undefined && !restStateHolds(state, frame.requiresRestStateOf)) return
    if (frame.requiresReturnWaitingOf !== undefined && !isReturnWaiting(findInstanceAnywhere(state, frame.requiresReturnWaitingOf))) return
    if (frame.requiresActiveOnFieldOf !== undefined) {
        const activeInst = findInstanceAnywhere(state, frame.requiresActiveOnFieldOf)
        if (activeInst === undefined || isReturnWaiting(activeInst)) return
    }
    if (frame.requiresUnsuppressedSelf !== undefined) {
        const selfInst = findInstanceAnywhere(state, frame.requiresUnsuppressedSelf)
        if (selfInst !== undefined && (instEffectsSuppressed(selfInst) || effectStoppedFor(state, frame.actorPid ?? pid, getCard(selfInst.cardId), selfInst))) return
    }
    if (frame.requiresUnsuppressedBurstSummoned === true) {
        const burstId = lastBurstSummonedOf(state)
        const burstInst = burstId !== undefined ? findInstanceAnywhere(state, burstId) : undefined
        if (burstInst !== undefined && (instEffectsSuppressed(burstInst) || effectStoppedFor(state, frame.actorPid ?? pid, getCard(burstInst.cardId), burstInst))) return
    }
    // 消滅待機ガードは、付いていれば無条件に見る。バッチの最中は、消滅待機中の
    // スピリットが先に解決した効果で手札・デッキへ戻れば、その消滅は無かったことになるので発揮しない
    // （CONFIRMED_RULES 2026-11-26）。コスト支払いの消滅で遅らせた誘発（COST_PAYMENT hold。
    // BS27-071 ジュデッカ）は、遅らせる側がこの欄を付けないので、ここで誤って空振りしない。
    // 解決の時点で「今バッチの中か」を state から読んで切り替えてはいけない（設計の3原則の3）
    if (frame.requiresVanishWaitingOf !== undefined && !vanishWaitingHolds(state, { vanishEvent: frame.requiresVanishWaitingOf })) return
    if (frame.levelRecheck !== undefined && !levelStillMet(state, frame.levelRecheck)) return
    // 集めた時点で Lv が足りなかった項目は、解決に入る時点で coverage を記録する（集めた時点では記録しない。#2415 レビュー）
    if (frame.levelRecheck?.lateLevel === true) {
        const lateSrc = findInstanceAnywhere(state, frame.levelRecheck.instanceId)
        const lateEffect = lateSrc && getCard(lateSrc.cardId).effects.find((x) => x.id === frame.levelRecheck!.effectId)
        // 「ターンにN回まで」も、解決に入る時点で数える（1つの効果の中で上限を超えて集まった分はここで止める）
        if (lateSrc && lateEffect?.kind === "fieldEvent" && lateEffect.maxPerTurn !== undefined) {
            if (usedCountThisTurn(state, lateSrc, lateEffect.id) >= lateEffect.maxPerTurn) return
            markUsedOnceThisTurn(state, lateSrc, lateEffect.id)
        }
        if (lateEffect) noteCoverage(lateEffect, "fieldEvent")
    }
    if (frame.requiresSourceAtLevels !== undefined && !sourceAtLevels(state, frame.requiresSourceAtLevels)) {
        if (frame.clearBurstTrackId !== undefined && state.kidoBurstRemovedCounts !== undefined) {
            delete state.kidoBurstRemovedCounts[frame.clearBurstTrackId]
            if (Object.keys(state.kidoBurstRemovedCounts).length === 0) delete state.kidoBurstRemovedCounts
        }
        return
    }
    if (frame.onceClaim !== undefined) {
        const src = findInstanceAnywhere(state, frame.onceClaim.instanceId)
        const eff = src && getCard(src.cardId).effects.find((x) => x.id === frame.onceClaim!.effectId)
        const owner = src && ownerPidOfInstance(state, src)
        if (!src || !eff || !owner) return
        const slot = eff.kind === "step" ? "stepUsedTurn" : "triggeredUsedTurn"
        const claimEff =
            frame.onceClaim.key !== undefined
                ? { id: frame.onceClaim.key, ...("onceScope" in eff && eff.onceScope ? { onceScope: eff.onceScope } : {}) }
                : (eff as { id: string; onceScope?: "name" })
        if (!claimOnce(state, owner, src, claimEff, slot)) return
    }
    // 「ゲームに1回：同名」（step の oncePerGameByName）は消化時に枠を取る。取れなければ空振り（CB09-CP03）
    if (frame.onceRevert?.oncePerGameName !== undefined) {
        const { pid: gamePid, name: gameName } = frame.onceRevert.oncePerGameName
        const names = state.players[gamePid].usedOncePerGameNames ?? []
        if (names.includes(gameName)) return
        state.players[gamePid].usedOncePerGameNames = [...names, gameName]
    }
    if (frame.onceRevert?.oncePerGameKeyword !== undefined) {
        const { pid: gamePid, keyword: gameKeyword } = frame.onceRevert.oncePerGameKeyword
        const kws = state.players[gamePid].usedOncePerGameKeywords ?? []
        if (!kws.includes(gameKeyword)) state.players[gamePid].usedOncePerGameKeywords = [...kws, gameKeyword]
    }
    // logText：ステップ誘発の「〜の効果が発動した」を、再開経路でも同じ位置に残す
    if (frame.logText !== undefined) log(state, frame.logText)
    claimGroupOnce(state, frame.groupOnce)
    if (frame.notice && frame.levelRecheck) {
        const noticeSrc = findInstanceAnywhere(state, frame.levelRecheck.instanceId)
        if (noticeSrc) emitEffectNoticeFor(state, frame.actorPid ?? pid, noticeSrc, getCard(noticeSrc.cardId).effects.find((x) => x.id === frame.levelRecheck!.effectId))
    }
    const frameSelf = frame.selfInstanceId
        ? findInstanceAnywhere(state, frame.selfInstanceId) ?? null
        : null
    // 発生源は個体が今も居るなら、その個体の今の色で判定する（#579。集めた時点の色は使わない）。束縛済み（sourceColorsBound）はそのまま使う
    const srcInst = frame.sourceInstanceId !== undefined ? findInstanceAnywhere(state, frame.sourceInstanceId) : undefined
    const srcColors = frame.sourceColorsBound === true ? frame.sourceColors : srcInst ? instColors(srcInst) : frame.sourceColors
    // optional な誘発の残りは、解決ではなく**発動確認から**再開する
    if (frame.confirmPrompt !== undefined) {
        if (frame.effectDefId !== undefined) state.resumeEffectDefId = frame.effectDefId
        // 断ったら「同時破壊につき1回」の消費を戻す（次の破壊誘発元の項目で、もう一度確認できる）。
        // 付与された誘発（grantId）は、断ったらフレームが運んできた付与エントリの id で
        // 「ターンに1回」の記録を戻す（受け手のカードデータに付与エントリは無いので onceClaim は使えない）
        requestActivationConfirm(
            state,
            frame.actorPid ?? pid,
            frame.confirmPrompt,
            frame.action,
            frameSelf,
            frame.onceClaim !== undefined
                ? {
                      instanceId: frame.onceClaim.instanceId,
                      effectId: frame.onceClaim.key ?? frame.onceClaim.effectId,
                      ...(frame.onceRevert?.oncePerGameName !== undefined ? { oncePerGameName: frame.onceRevert.oncePerGameName } : {}),
                      ...(frame.onceRevert?.oncePerGameKeyword !== undefined ? { oncePerGameKeyword: frame.onceRevert.oncePerGameKeyword } : {}),
                  }
                : frame.onceRevert !== undefined
                  ? frame.onceRevert
                : frame.grantId !== undefined && frame.selfInstanceId !== null
                  ? { instanceId: frame.selfInstanceId, effectId: frame.grantId }
                  : frame.groupOnce !== undefined
                    ? frame.levelRecheck
                    : undefined,
            // フレームが運ぶ発生源（持ち主カード・対象・色・種別）を、直接解決する経路と同じく確認へ渡す（#1099）
            {
                targetInstanceId: frame.targetInstanceId,
                sourceColors: srcColors,
                sourceType: frame.sourceType,
                sourceCardId: frame.sourceCardId,
                sourceInstanceId: frame.sourceInstanceId,
                ...(frame.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                ...(frame.soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
                ...(frame.treatOwnLifeAs !== undefined ? { treatOwnLifeAs: frame.treatOwnLifeAs } : {}),
                ...(frame.burstTrackId !== undefined ? { burstTrackId: frame.burstTrackId } : {}),
                ...(frame.fromGrandwalkerSkill !== undefined ? { fromGrandwalkerSkill: frame.fromGrandwalkerSkill } : {}),
            },
        )
        return
    }
    // targetInstanceId / sourceColors / sourceType は fieldEvent 誘発の残りを再開するときだけ入る
    const prevBurst = state.resumeBurst
    if (frame.burst) state.resumeBurst = frame.burst
    else delete state.resumeBurst
    if (frame.alreadyActivated) state.resumeAlreadyActivated = true
    else delete state.resumeAlreadyActivated
    if (frame.effectId !== undefined) state.resumeEffectId = frame.effectId
    else delete state.resumeEffectId
    if (frame.effectDefId !== undefined) state.resumeEffectDefId = frame.effectDefId
    else delete state.resumeEffectDefId
    resolveAction(
        state,
        frame.actorPid ?? pid,
        frameSelf,
        frame.action,
        frame.targetInstanceId,
        srcColors,
        frame.sourceType,
        replay?.chosenOption,
        replay?.chosenCardIndex,
        frame.sourceCardId,
        replay?.paySources,
        undefined,
        frame.sourceInstanceId,
        frame.usedVia,
        frame.paidWithSoulCore,
        frame.soulCoreAtLeave,
        replay?.suppressOpponentBurst,
        frame.treatOwnLifeAs,
        undefined,
        frame.burstTrackId,
        replay?.chosenOrder,
        replay?.paySoulCoreFromReserve,
        frame.millInterruptChecked,
        undefined,
        frame.fromGrandwalkerSkill,
        undefined,
        undefined,
        frame.denyBurstEffect,
        frame.unpreventableByOpponent,
    )
    if (frame.clearBurstTrackId !== undefined && state.kidoBurstRemovedCounts !== undefined) {
        delete state.kidoBurstRemovedCounts[frame.clearBurstTrackId]
        if (Object.keys(state.kidoBurstRemovedCounts).length === 0) delete state.kidoBurstRemovedCounts
    }
    delete state.resumeEffectId
    delete state.resumeEffectDefId
    delete state.resumeAlreadyActivated
    if (prevBurst) state.resumeBurst = prevBurst
    else delete state.resumeBurst
}

// 再開スタック（中断された残りの処理）を先頭から1つずつ消化する。
//
// **中断が起きたら、その場で止めるだけでよい**（残りはスタックに載ったまま）。
// 新しい中断で積まれたフレームは pushResumeFrames が「今回の領域の末尾」＝古いフレームより前へ
// 入れるので、配列は常に「内側 → 外側 → 古いもの」の正しい実行順に並ぶ。
// 移行前は queue を引数で持ち回り、中断のたびに新しい pendingChoice へ積み直していた
// （docs/design/RESUME_STACK.md §2・§3）
function drainResumeStack(state: GameState, pid: PlayerId): string | null {
    // 直前のアクションが新しい選択待ちを立てていたら、消化せずそのまま中断を続ける
    // （選択の解決中にさらに選択が必要になるケース。例：【転召】でコアを置く先を選んだあと、
    // その対象が【転召】置換を持っていて「疲労するか」を続けて聞く）
    while (!state.pendingChoice && !state.winner && (state.resumeStack.length > 0 || (state.pendingBraveKeeps?.length ?? 0) > 0 || (state.pendingCoreDestinations?.length ?? 0) > 0)) {
        // 破壊されたスピリットのコアの行き先選び（destroyedCoresToSelf）を先に決着させる（ブレイヴを残す確認より先）
        flushCoreDestinations(state)
        // 脇に置いたままのブレイヴ（BRAVE.md §6.3）を先に決着させる。detachBravesOnLeave 直後の
        // 確認が別の中断に上書きされていても、ここで聞き直せる（エントリは答えるまで消えない）
        flushBraveKeeps(state)
        if (state.pendingChoice || state.resumeStack.length === 0) continue
        const frame = state.resumeStack.shift()
        if (!frame) continue
        // このフレームの処理が積む続きは、残っている古いフレームより前に入れる。積む位置は suspend でしか戻らないので、
        // 戻さないと、前の中断で進んだ位置のまま積まれて古いフレームに追い越される（順番の選択に答えた後の項目が、
        // 外側の破壊の確定より後ろに入った。2026-11-15）
        state.resumeInsertAt = 0
        setWaitingEvent(state, undefined)
        if (frame.kind === "declaredFlashUse") {
            const error = runDeclaredFlashUse(state, frame.pid, frame.action)
            if (error !== null) log(state, error)
            continue
        }
        if (frame.kind === "placeSummon") {
            // 【転召】の対象選択で中断していた召喚の続き。維持コアを置いて場に出し、召喚時効果へ進む
            placeSummonedSpirit(state, frame.pid, frame.inst, frame.reserveDelta, frame.logText, frame.cardName, frame.braveTargetInstanceId, frame.placeSoul === true ? true : undefined, frame.paidWithSoulCore, frame.bySokuAction, frame.soulCoreTrashed, frame.flashSummonEffectId, frame.paidOriginalCost, frame.exhaust)
            continue
        }
        if (frame.kind === "kagemushaStep") {
            runKagemushaStep(state, frame)
            continue
        }
        if (frame.kind === "coreRemoveRedirectStep") {
            runCoreRemoveRedirectStep(state, frame)
            continue
        }
        if (frame.kind === "targetProtectStep") {
            runTargetProtectStep(state, frame)
            continue
        }
        // ターンやステップを先へ進める前に、宣言されたバーストを適用する（誘発が選択待ちで止まった後の続き。
        // その場で解決し終えた場合は fireStepTriggers の末尾が適用する）。適用が選択待ちで止まったら、進めずに積み直す
        if (frame.kind === "endTurn" || frame.kind === "turnStart") {
            applyDeclaredBursts(state, true)
            if (state.pendingChoice) {
                pushResumeFrames(state, [frame])
                continue
            }
        }
        if (frame.kind === "endTurn") {
            // ターン終了の途中の選択待ちが片付いたので、止めた区切りから続ける
            endTurn(state, frame.from)
            continue
        }
        if (frame.kind === "opponentAttackStartMagic") {
            offerOpponentAttackStartMagic(state, frame.pid, frame.cardId)
            continue
        }
        if (frame.kind === "attackDeclared") {
            if (frame.burstSetSummon === undefined) {
                // immediateOn／トラッシュアタック時バーストの続き：残りの宣言確認へ進む
                const attacker = findCombatant(state.players[frame.attackerPid], frame.attackerInstanceId)
                if (attacker && state.battle) continueAttackDeclared(state, frame.attackerPid, attacker, frame.directed, frame.exhausted, undefined, frame.trashBurstRemaining)
            } else {
                resolveAttackTriggers(
                    state,
                    frame.attackerPid,
                    frame.attackerInstanceId,
                    frame.directed,
                    frame.exhausted,
                    frame.burstSetSummon.declared
                        ? { cardId: frame.burstSetSummon.cardId, effectId: frame.burstSetSummon.effectId }
                        : undefined,
                )
            }
            continue
        }
        if (frame.kind === "turnStart") {
            // 中断していたターン開始処理を続きのステップから再開する
            // （百識の谷Lv1のドローステップ破棄選択など）
            driveTurnStart(state, frame.step, frame.until, frame.afterExtraStep)
            continue
        }
        if (frame.kind === "destroyBatch") {
            resumeDestroyBatch(state, frame)
            continue
        }
        if (frame.kind === "braveDestroy") {
            resumeBraveDestroy(state, frame)
            continue
        }
        if (frame.kind === "destroyNexusCommit") {
            // 破壊待機状態のまま中断していたネクサスの破壊処理を続ける
            resumeDestroyNexusCommit(state, frame)
            continue
        }
        if (frame.kind === "destroyCommit") {
            // 破壊待機状態のまま中断していた破壊処理（誘発の残り＋トラッシュ行き）を続ける
            resumeDestroyCommit(state, frame)
            continue
        }
        if (frame.kind === "bounceFlush") {
            // バウンス待機から実際に戻したあとの誘発が中断していた。残りの体ぶんを続ける
            fireBounceTriggers(state, frame.moved, frame.index)
            continue
        }
        if (frame.kind === "returnMove") {
            // 戻す待機の誘発の列を解決し終えた。この出来事でまだ戻す待機のカードを移す
            moveReturned(state, frame.event, frame.order)
            continue
        }
        if (frame.kind === "bounceRedirectFlush") {
            // 別の選択待ちの答えが終わった。任意残留・振り替え分の順番選択から戻す待機を流し直す
            flushBounces(state, frame.order, frame.declined)
            continue
        }
        if (frame.kind === "battleResolve") {
            // 中断していたバトル解決（＞６破壊処理〜＞７バトル終了）を続きのステップから再開する
            resumeBattleResolution(state, frame)
            continue
        }
        if (frame.kind === "battleResolveStart") {
            resumeBattleCompare(state)
            continue
        }
        if (frame.kind === "lifeDamageResolve") {
            resumeLifeDamageResolution(state, frame)
            continue
        }
        if (frame.kind === "triggerBatch") {
            resumeTriggerBatch(state, frame)
            continue
        }
        if (frame.kind === "burstFinish") {
            continueBurstActivation(state, frame)
            continue
        }
        if (frame.kind === "clearBurstSuppression") {
            removeBurstEffectSuppression(state, frame.suppressionId)
            continue
        }
        if (frame.kind === "eventBursts") {
            fireEventBursts(state, frame.checks)
            continue
        }
        if (frame.kind === "activateSetBurst") {
            // セット中バーストのフラッシュ発動（flashActivate）：発動コストの支払いが終わったので条件無視で発動する
            finishActivateSetBurst(state, frame.pid, frame.cardId)
            continue
        }
        runActionFrame(state, pid, frame)
    }
    setWaitingEvent(state, undefined)
    pruneEffectHandBans(state)
    return null
}
