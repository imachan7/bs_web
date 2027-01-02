// スピリット／ネクサスの除去。EffectModules.ts / triggers.ts と相互 import の関係にある（破壊は誘発を発火し、誘発は破壊を呼ぶ）。
// CommonJS の循環 require で安全に動く（関数宣言はホイストされ、呼び出しは対戦処理中）。EffectModules.ts がここの export を再エクスポートしている
import { battleBlockerIds } from "../type"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { forgetBounceSource } from "./bounce"
import { isReturnWaiting, isTrashWaiting, isVanishWaiting, destroyContextOf, destroyBurstInfoOf } from "../../../shared/rules/waiting"
import { entryActive } from "../../../shared/rules/effectStop"
import { instKind, battlerKind, battlers, cardNameIs, effectSourceTypeMatches, instIsCombined, isAttacking, pierces, selfHostsOf, trashCardEffectsDisabled } from "../../../shared/rules"
import { allBraveHosts } from "../../../shared/rules/sagaBrave"
import { millDeck } from "./zones/mill"
import { opponentDeckMillBonus } from "./deckMillBonus"
import { noteCoverage } from "../../../shared/coverage"
import { askNextPickMany } from "./revivePickMany"
import { collectSpiritLeaveRebirths, notifyTrashGained } from "./rebirth"
import { collectSpiritLeaveKongenKaiki } from "./kongenKaiki"
import type { CardInstance, Color, EventBurstCheck, FamilyFilter, DestroyContext, GameState, PlayerId, ResumeFrame } from "../type"
import type { WaitingState } from "../types/cardInstance"
import { currentLevel, draw, findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, requestTrashReturn, resolveInOrder, suspend, findBattler } from "./GameState"
import { soulCoreOnInstance, moveSoulCore } from "./soulCore"
import { instanceHasSoulCore } from "../../../shared/rules/soulCore"
import { getAllFamilies, resolveAction } from "./EffectModules"
import { destroyDenial, hasIndestructibleConstraint, matchesDestroyedCoresRedirect } from "./destroyGate"
import { eventBurstsFrame, fireEventBursts } from "./keywords/burst"
import { resolveOwnSpiritLeftByOpponentHandMagic } from "./summonOnOpponentAction"
import { ownSpiritDestroyedOrVanishedByOpponentHadouItems } from "./hadou"
import type { CollectedTrigger } from "./blockDeclared"
import { COST_PAYMENT, hasPendingEffectFrames, heldEffectId, holdDerived, mergeCollectedByKey } from "./derivedSettle"
import { fireLeaveField, fireTrigger, hasGrantedTrigger } from "./triggers"
import { fireFieldEventTriggers, queueHandGained, resolveCollected } from "./fieldEventTriggers"
import type { FieldEventExtraItem } from "./fieldEventTriggers"
import type { KeywordInfo } from "../../../shared/rules"
import { detachBravesOnLeave, flushBraveKeeps } from "./brave"
import { destroyedVanishedDestination, placeCardsExcludedByDestroyedVanished } from "./destroyedExcluded"
import { destroyedBySelfGoesToDeckBottom } from "./destroyedToDeckBottom"
import { separateBravesOverLimit } from "./braveConditionGate"
import { settleRuleProcessing } from "./ruleProcessing"
import { currentRecordScope, lastDestroyedFamiliesOf, recordDestroyedCount, recordDestroyedFamilies, recordDestroyedLevel, recordDestroyedSymbols, recordLeftCombined, recordLeftCost } from "./record"
import { returnTrashOnOwnKeywordSpiritDestroyed } from "./trashReturnOnDestroyed"
import { collectTrashReturnOnEvent } from "./trashReturnOnEvent"
import { destroyedBunshinGoesToHand, leavesNothingBehind } from "./keywords/bunshin"
import { commitFaceDownSpiritDestroy } from "./actions/faceDownSpirit"
import { handGainDenial } from "./handGate"
import { trashUnderCards } from "./zones/underCards"
import { returnCardsToDeckWithOrder, takeKourinOrigins } from "./keywords/kourin"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { runKourinLeaveSummon, type KourinLeaveItem } from "./keywords/kourinLeaveSummon"
import { byOpponentSpiritOf, leaveCauseOf, leftByOpponent } from "./leaveCause"
import { removeFromField } from "./leaveField"
import { captureBlockerGoneTriggers, collectBattleOutcomeTriggers, collectBattleOpponentLeftTriggers, collectNormalBattleOpponentLeftTriggers, collectRenjinDestroyedTriggers } from "./battleOutcomeTriggers"
import type { CapturedBlockerGone } from "./battleOutcomeTriggers"
import { collectTosshinTriggers } from "./keywords/tosshin"
import { collectDestroyWhileBlockingTriggers } from "./destroyWhileBlocking"
import { awakenVanishHandItems, matchesLeftFieldHandCard } from "./handFreeSummon"
import { anySpiritDestroyedHandItems, leftByOpponentHandItems, ownBraveDestroyedByOpponentHandItems, ownDestroyedByOpponentHandItems } from "./tenseiHandSummon"
import { ownSoulCoreToReserveCollectedTriggers, resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { opponentVanishedByOwnEffectHandItems, resolveSoulCoreTrashedHandItems } from "./summonOnOpponentAction"
import type { BattleWinner } from "./battleOutcomeTriggers"
import { collectReviveEntries, destroyedCostsOf, destroyedFamiliesOf, fushiCandidates, stayOnFieldRevived } from "./revive"
import {
    activeConstraints,
    auraAmount,
    auraAppliesTo,
    checkAuraCondition,
    costCantAct,
    countAuraCounter,
    hasDestroyAsMaxLevelGrant,
    bravesOf,
    countSpiritsWeighted,
    countSymbols,
    effectActiveAtLevel,
    effectiveBp,
    effectSources,
    hasArmorAgainst,
    hasHeavyArmorAgainst,
    hasContinuousKeywordGrant,
    continuousKeywordGrantCount,
    handSizeOf,
    hasFullEffectImmunity,
    hasGlobalConstraint,
    globalConstraintWindowOpen,
    hasMagicImmunity,
    hasBounceImmunity,
    hasKeyword,
    spiritHasKeywordOrLabel,
    instanceSymbolCount,
    instAllCosts,
    instBaseCost,
    instColors,
    instHasColor,
    instHasCost,
    isUntargetableByOpponent,
    instIsVanilla,
    isVirtualSource,
    cardNameContains,
    matchesTarget,
    KEYWORDS,
    matchesFamilyFilter,
    spiritHasFamily,
    spiritHasKeyword,
    timedContentsOn, timedRecordsFor, timedRecordsOn,
    cardHasFamily
} from "../../../shared/rules"
import { grantedZoneNames } from "../../../shared/rules/cardPick"
import { randomId } from "../../../shared/randomId"
export { tryFreeSummonOnHandDiscard, applyHandFreeSummon, declineHandFreeSummon, tryAttackEndedZoneFreeSummon, ownSummonedHandItems, uTriggerGuardedHandItems, deckMillHandItems, resolveHandFreeSummon, resolveAttackEndedZoneFreeSummonInternal } from "./handFreeSummon"

export type { KeywordInfo }
export {
    activeConstraints,
    auraAmount,
    auraAppliesTo,
    checkAuraCondition,
    costCantAct,
    countAuraCounter,
    countSpiritsWeighted,
    countSymbols,
    effectActiveAtLevel,
    effectiveBp,
    effectSources,
    hasArmorAgainst,
    hasHeavyArmorAgainst,
    hasContinuousKeywordGrant,
    continuousKeywordGrantCount,
    handSizeOf,
    hasFullEffectImmunity,
    hasGlobalConstraint,
    hasMagicImmunity,
    hasBounceImmunity,
    hasKeyword,
    spiritHasKeywordOrLabel,
    instanceSymbolCount,
    instColors,
    instHasColor,
    instHasCost,
    isUntargetableByOpponent,
    isVirtualSource,
    cardNameContains,
    matchesTarget,
    KEYWORDS,
    matchesFamilyFilter,
    spiritHasFamily,
    spiritHasKeyword,
}

import {
    destroyedCoresGoToTrash,
    leavingCoresPartialCount,
    emitEvent,
    placeCoresOnSpirit
} from "./EffectModules"
import { fireQueuedDestroyBursts } from "./destroyedBursts"

export function isInCurrentBattle(state: GameState, inst: CardInstance): boolean {
    if (!state.battle) return false
    return (
        isAttacking(state, inst.instanceId) ||
        inst.instanceId === state.battle.blockerInstanceId ||
        inst.instanceId === state.battle.coBlockerInstanceId
    )
}

// ---- スピリット／ネクサスの除去 ----

// destroy アクション1回ぶんで破壊待機に入れたカードの記録（if の cond.last・lastMoved/lastCost が読む）。
// destroyContext は効果の解決ごとに作られるので、同じオブジェクトの破壊だけを数える（破壊時の誘発が別に破壊したものは混ざらない）
let destroyRecorder: { context: DestroyContext; cardIds: string[] } | null = null
export function recordDestroysOf(context: DestroyContext, run: () => void): string[] {
    const outer = destroyRecorder
    const rec = { context, cardIds: [] as string[] }
    destroyRecorder = rec
    try {
        run()
    } finally {
        destroyRecorder = outer
    }
    return rec.cardIds
}

// 破壊（消滅）の待機に入ったカード1体ぶんの控え。列の項目を集めるのに使う
export interface DestroyEntry {
    pid: PlayerId
    inst: CardInstance
    cause: "destroy" | "deplete"
    context: DestroyContext | undefined
    options: { skipRevive?: true; allowSuspend?: true; suppressOnDestroy?: true; includeFushi?: boolean; soulCoreAtLeave?: true } | undefined
    byBattle: boolean
    wasAttacker: boolean
    bySpiritEffect: boolean
    byOpponentEffect: boolean
    sourceInstanceId: string | undefined
    byKagemushaEffect?: boolean
}

// 待機の出来事の id。同時破壊の全員は同じ出来事（destroyGroup.id）、単体はそのカード自身
function waitingEventOf(state: GameState, inst: CardInstance): string {
    return state.destroyGroup?.memberIds.includes(inst.instanceId) ? state.destroyGroup.id : inst.instanceId
}

// WS-6（BS48-075-3）：destroyedByOwnEffectSuppressed で破壊/消滅/離脱された対象自身の効果を抑止するか判定する
export function isOwnEffectsSuppressedByRemoval(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    cause: "destroy" | "deplete" | "return",
    context: DestroyContext | undefined,
): boolean {
    const isBattleDestroy = cause === "destroy" && (context?.battle !== undefined || context?.bpCompare === true)
    const isEffectVanish = cause === "deplete" && context?.ownerAction !== true && (context?.sourcePid !== undefined || state.currentEffectSource !== undefined)
    const isEffectReturn = cause === "return" && state.currentEffectSource !== undefined
    if (cause === "destroy" && !isBattleDestroy && context?.sourceType === undefined) return false
    if (cause === "deplete" && !isEffectVanish) return false
    if (cause === "return" && !isEffectReturn) return false
    const cur = state.currentEffectSource
    const destroyerPid = isBattleDestroy ? (context?.battleOpponent?.pid ?? context?.sourcePid) : (context?.sourcePid ?? cur?.pid)
    const destroyerInstId = isBattleDestroy ? context?.battleOpponent?.instanceId : (context?.sourceInstanceId ?? cur?.instanceId)
    if (destroyerPid === undefined || destroyerPid === ownerPid) return false
    const effectSourceType = context?.sourceType ?? cur?.type
    const effectSourceFamilies = context?.sourceFamilies ?? cur?.families
    const effectSourceCardId = context?.sourceCardId ?? cur?.cardId
    const matchesInstance = (
        sourcePid: PlayerId,
        cand: CardInstance,
        kinds: ("spirit" | "ultimate" | "grandwalker")[],
        family: FamilyFilter | undefined,
        nameContains: string | string[] | undefined,
    ): boolean => {
        const c = getCard(cand.cardId)
        const kind = c.type === "nexus" && c.nexusKind === "grandwalker" ? "grandwalker" : c.type
        if (kind !== "spirit" && kind !== "ultimate" && kind !== "grandwalker") return false
        if (!kinds.includes(kind)) return false
        if (family !== undefined) {
            const wanted = Array.isArray(family) ? family : [family]
            if (!wanted.some((f) => spiritHasFamily(state, sourcePid, cand, f))) return false
        }
        if (nameContains !== undefined) {
            const wanted = Array.isArray(nameContains) ? nameContains : [nameContains]
            if (!wanted.some((n) => cardNameContains(cand, n))) return false
        }
        return true
    }
    return hasGlobalConstraint(state, "destroyedByOwnEffectSuppressed", (effect, sourcePid, sourceInst) => {
        if (effect.constraint.type !== "destroyedByOwnEffectSuppressed") return false
        if (sourcePid !== destroyerPid || !globalConstraintWindowOpen(state, effect, sourcePid)) return false
        if (cause === "deplete" && effect.constraint.includeVanish !== true) return false
        if (cause === "return" && effect.constraint.includeReturn !== true) return false
        const targetKind: "spirit" | "ultimate" | "nexus" = getCard(inst.cardId).type === "nexus" ? "nexus" : instKind(inst) === "ultimate" ? "ultimate" : "spirit"
        if (!effect.constraint.targetKinds.includes(targetKind)) return false
        if (isBattleDestroy && effect.constraint.by === "effect") return false
        if (!isBattleDestroy && effect.constraint.by === "battle") return false
        if (effect.constraint.onlyOpponentDestroyed && context?.battleWinner === undefined) return false
        const src = effect.constraint.source
        if (src === "any") return true
        if (src === "self") {
            if (destroyerInstId === undefined) return false
            return destroyerInstId === sourceInst.instanceId || selfHostsOf(state.players[sourcePid], sourceInst).some((h) => h.instanceId === destroyerInstId)
        }
        const srcInst = destroyerInstId !== undefined ? findInstanceAnywhere(state, destroyerInstId) : null
        if (srcInst) {
            if (matchesInstance(sourcePid, srcInst, src.kinds, src.family, src.nameContains)) return true
            // 合体中のブレイヴが発生源のときは合体先ホスト（スピリット/アルティメット/創界神ネクサス）として判定する
            if (srcInst.braveCombined === true) {
                return allBraveHosts(state.players[sourcePid])
                    .filter((h) => (h.braveRefs ?? []).some((r) => r.instanceId === srcInst.instanceId))
                    .some((h) => matchesInstance(sourcePid, h, src.kinds, src.family, src.nameContains))
            }
            return false
        }
        if (isBattleDestroy || destroyerInstId === undefined) return false
        // 手札の【アクセル】（asSpiritEffect:true を含む）・【チェンジ】やバースト効果はフィールドのスピリット/創界神ネクサスではないため除外（Q7441・Q18273・Q20670）
        if (effectSourceType === "magic" || cur?.burst === true || cur?.usedVia === "accel" || cur?.usedVia === "change") return false
        const fallbackKind = effectSourceType === "nexus" && effectSourceCardId !== undefined && getCard(effectSourceCardId).nexusKind === "grandwalker" ? "grandwalker" : effectSourceType
        if (fallbackKind !== "spirit" && fallbackKind !== "ultimate" && fallbackKind !== "grandwalker") return false
        if (!src.kinds.includes(fallbackKind)) return false
        if (src.family !== undefined) {
            const wanted = Array.isArray(src.family) ? src.family : [src.family]
            if (effectSourceFamilies !== undefined) {
                if (!wanted.some((f) => effectSourceFamilies.includes(f))) return false
            } else if (effectSourceCardId === undefined || !wanted.some((f) => cardHasFamily(state, sourcePid, getCard(effectSourceCardId), f))) {
                return false
            }
        }
        if (src.nameContains !== undefined) {
            if (effectSourceCardId === undefined) return false
            const wanted = Array.isArray(src.nameContains) ? src.nameContains : [src.nameContains]
            const srcCard = getCard(effectSourceCardId)
            const granted = grantedZoneNames(state, sourcePid, effectSourceCardId)
            if (!wanted.some((n) => srcCard.name.includes(n) || granted.some((g) => g.includes(n)))) return false
        }
        return true
    })
}

// 待機に入れるところまで（誘発は解決しない）。場にいない・既に待機中なら null
function enterDestroyWaiting(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    cause: "destroy" | "deplete" = "destroy",
    context?: DestroyContext,
    // skipRevive: 復活の確認で「復活させない」が選ばれたあとの破壊。
    // 再び復活判定に入って無限に確認を出すのを防ぐ
    //
    // allowSuspend: 「フィールドに残る」の確認を**その場で**出してよい呼び出し元の印。
    // これは移行の途中経過ではなく、**①と②の使い分けそのもの**（RESUME_STACK.md §7）:
    //   ① 「破壊する」＋別効果の「破壊したとき」  → その場で聞く（＝allowSuspend を渡す）
    //   ② 「破壊する"ことで"〜する」＝同時発揮     → 恩恵の後に聞く（＝渡さずに
    //      pendingReviveConfirms へ積み、アクションの末尾で確認する）
    // どちらも必要なので、片方を消してはいけない
    // 【不死】のように「破壊時の誘発」として同じ待機の窓の中で解決したいものがあるときに使う
    // （docs/design/TIMING_CHART.md §1.5）
    // suppressOnDestroy: この破壊では『このスピリットの破壊時』（onDestroy）トリガーを発揮させない。
    // 「自分のスピリットが破壊されたとき」フィールドイベント（fireOwnSpiritDestroyed）は通常どおり発火する
    // （効果文が名指ししているのは「このスピリットの破壊時」だけなので、他カードが見る一般則イベントは止めない）
    // includeFushi: この破壊で誘発する【不死】も**同じ列**に並べる（docs/design/TIMING_CHART.md）。
    // 既定は有効（2026-10-16 ユーザー確認：【不死】は破壊なら手段・体数を問わず誘発する）。消滅は cause で除かれる
    // soulCoreAtLeave: コア除去で[ソウルコア]ごと取られた経路（待機に入る時点で既にリザーブ／トラッシュへ移っている）。
    // 待機の控えへ明示的に渡す（BS31-021-1。Q5284）
    options?: { skipRevive?: true; allowSuspend?: true; suppressOnDestroy?: true; includeFushi?: boolean; soulCoreAtLeave?: true },
    // 戻り値：**実際に破壊できたか**。false は「場にいなかった」か
    // 「破壊されるかわりにフィールドに残った（復活）」。
    // 「この効果で破壊したスピリット1体につき」を数える効果が参照する（RESUME_STACK.md §7）
): DestroyEntry | null {
    const player = state.players[ownerPid]
    const index = battlers(player).findIndex(
        (s) => s.instanceId === instanceId,
    )
    if (index === -1) return null
    const inst = battlers(player)[index]
    if (!inst) return null
    // 破壊待機状態のカードは、**そこからさらに破壊されることはない**（TIMING_CHART.md §1.5）。
    // ただし skipRevive（復活を断ったあとの同じ破壊の続き）は通す
    // 破壊待機のカードのコアが0になったら、消滅の待機に切り替わる（CONFIRMED_RULES 19行目・Q26092。『破壊時』は集めない）。
    // N1（SD34-011 Lv2）の firedOpponentLeaveTrigger も切り替わりで落とさず引き継ぐ
    if (cause === "deplete" && inst.waiting?.kind === "destroy") {
        const { event, burstInfo, effectId, derived, soulCoreAtLeave, burstTrackId, byOpponentBurst, firedOpponentLeaveTrigger, burstEffectDeniedFor } = inst.waiting
        const curDenied = state.currentEffectSource?.denyBurstEffect
        const nextDenied: PlayerId | "both" | undefined =
            burstEffectDeniedFor !== undefined && curDenied !== undefined && burstEffectDeniedFor !== curDenied
                ? "both"
                : (curDenied ?? burstEffectDeniedFor)
        inst.waiting = {
            kind: "vanish",
            event,
            ...(burstInfo ? { burstInfo } : {}),
            ...(effectId !== undefined ? { effectId } : {}),
            ...(derived ? { derived } : {}),
            ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
            ...(burstTrackId !== undefined ? { burstTrackId } : {}),
            ...(byOpponentBurst === true ? { byOpponentBurst: true as const } : {}),
            ...(firedOpponentLeaveTrigger === true ? { firedOpponentLeaveTrigger: true as const } : {}),
            ...(nextDenied !== undefined ? { burstEffectDeniedFor: nextDenied } : {}),
        }
        log(state, `${getCard(inst.cardId).name}はコアがなくなり、消滅した。`)
        return null
    }
    if (isTrashWaiting(inst) && !options?.skipRevive) return null
    // 戻す待機のカードは、途中で消滅しても行き先を保つ。破壊されたら破壊の待機に変わり、トラッシュへ行く
    // （待機状態の変化。PENDING_STATE §3 P6・C4。2026-11-15 ユーザー確認）
    // コアが0になって消滅したときは「消滅したとき」誘発も発揮させる（Q1120・Q1123・CB02_PARTS 決まったこと #1）
    if (isReturnWaiting(inst)) {
        if (cause === "deplete") {
            depleteWhileReturning(state, ownerPid, inst)
            return null
        }
        forgetBounceSource(inst.instanceId)
    }
    const master = getCard(inst.cardId)
    // indestructible（BS24-071のUトリガー。期間 battle）：自分の効果による破壊も防ぐ（Q19092）
    // 名前の無い耐性を貫通する効果（BS45-X01【龍射撃】・Q7409〜Q7410）は「破壊されない」・破壊耐性を貫通する
    if (
        cause === "destroy" &&
        !pierces(context?.pierce, null) &&
        (timedRecordsOn(state, inst).some((r) => !pierces(context?.pierce, null, r.sourceType) && r.content.some((c) => c.type === "indestructible")) ||
            hasIndestructibleConstraint(state, ownerPid, inst, context?.pierce))
    ) {
        log(state, `${player.name}の${master.name}は破壊されなかった（破壊されない）。`)
        return null
    }
    // バトルの破壊は attackerContext も sourceType を持つため battle の有無で除く
    // 破壊耐性（immunityGrant against:"destroy"）は by が防ぐ側を決める（F17。
    // by:"opponent" は相手の効果だけ、by:"any" は自分の効果も）。ここで相手限定にしない
    if (cause === "destroy" && !pierces(context?.pierce, null) && context?.sourceType !== undefined && context.battle === undefined && context.sourcePid !== undefined) {
        const denial = destroyDenial(state, {
            ownerPid,
            target: inst,
            cause: "effect",
            actorPid: context.sourcePid,
            sourceType: context.sourceType,
            ...(context.extraSourceTypes !== undefined ? { extraSourceTypes: context.extraSourceTypes } : {}),
            ...(context.sourceColors !== undefined ? { sourceColors: context.sourceColors } : {}),
            ...(context.pierce !== undefined ? { pierce: context.pierce } : {}),
        })
        if (denial !== null) {
            log(state, `${player.name}の${master.name}は破壊されなかった（${denial}）。`)
            return null
        }
    }

    const originalContext = context
    const isBattleDestroy = context?.battle !== undefined || context?.bpCompare === true
    const destroyerPid = isBattleDestroy ? (context?.battleOpponent?.pid ?? context?.sourcePid) : context?.sourcePid
    const destroyerInstId = isBattleDestroy ? context?.battleOpponent?.instanceId : context?.sourceInstanceId
    const suppressByCond =
        typeof context?.suppressOwnEffects === "object" &&
        ("color" in context.suppressOwnEffects
            ? instColors(inst).includes(context.suppressOwnEffects.color)
            : getCard(inst.cardId).cost <= context.suppressOwnEffects.maxCost)
    if (isOwnEffectsSuppressedByRemoval(state, ownerPid, inst, cause, context) || suppressByCond) {
        context = { ...context, suppressOnDestroy: true as const, suppressOwnEffects: true as const }
    } else if (typeof context?.suppressOwnEffects === "object") {
        const { suppressOwnEffects: _drop, ...restCtx } = context
        context = restCtx
    }

    // 相手のスピリット/ブレイヴ/マジックの効果でコアが0個になったときは、維持コア割れ（deplete＝消滅・onDestroy不発火）ではなく
    // 最高Lvとして破壊される（onDestroy誘発あり）。誰の効果の解決中かは currentEffectSource で読む（EFFECT_SOURCE_CONTEXT.md）
    if (cause === "deplete" && inst.cores === 0) {
        const src = state.currentEffectSource
        const bySpiritBraveOrMagic = src?.type === "spirit" || src?.type === "brave" || src?.type === "magic"
        if (src !== undefined && src.pid !== ownerPid && bySpiritBraveOrMagic && hasDestroyAsMaxLevelGrant(state, ownerPid, inst)) {
            inst.destroyAsMaxLevel = true
            cause = "destroy"
        }
    }

    // ＞６：まず**破壊待機状態**にする。カードはフィールドに残り、コアも乗ったまま。
    // 「フィールドに残る」は、この待機状態を解除する効果として働く（applyRevived が印を消す）
    // [ソウルコア]が置かれていたかは待機に入るこの時点で控える（BS31-021-1。誘発の解決時には既にリザーブへ移っている。Q5284）。
    // コア除去でごと取られた経路は options で明示的に渡ってくる
    const soulCoreAtLeave = options?.soulCoreAtLeave === true || instanceHasSoulCore(state, inst)
    const rawTrackId = context?.burstTrackId ?? (state.currentEffectSource?.burst === true ? state.currentEffectSource.burstTrackId : undefined)
    const trackActor = context?.sourcePid ?? state.currentEffectSource?.pid
    const burstTrackId =
        rawTrackId !== undefined &&
        trackActor !== undefined &&
        trackActor !== ownerPid &&
        instKind(inst) !== "ultimate" &&
        context?.battle === undefined &&
        context?.bpCompare === undefined
            ? rawTrackId
            : undefined
    const byOpponentBurst = state.currentEffectSource?.burst === true && state.currentEffectSource.pid !== ownerPid && context?.bpCompare === undefined
    const redirectToDeckBottom = cause === "destroy" && destroyedBySelfGoesToDeckBottom(state, ownerPid, inst, destroyerPid, destroyerInstId)
    const burstEffectDeniedFor = state.currentEffectSource?.denyBurstEffect
    const waiting: WaitingState =
        cause === "deplete"
            ? { kind: "vanish", event: waitingEventOf(state, inst), ...((state.currentEffectSource !== undefined && state.currentEffectSource.pid !== ownerPid) || context?.vanishedByOpponent === true ? { byOpponent: true as const } : {}), ...(context?.levelAtVanish !== undefined ? { levelAtVanish: context.levelAtVanish } : {}), ...(context?.ownerAction === true ? { ownerAction: true as const } : {}), ...(context?.byAwaken === true ? { byAwaken: true as const } : {}), ...(soulCoreAtLeave ? { soulCoreAtLeave: true as const } : {}), ...(burstTrackId !== undefined ? { burstTrackId } : {}), ...(byOpponentBurst ? { byOpponentBurst: true as const } : {}), ...(burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor } : {}) }
            : { kind: "destroy", event: waitingEventOf(state, inst), ...(soulCoreAtLeave ? { soulCoreAtLeave: true as const } : {}), ...(burstTrackId !== undefined ? { burstTrackId } : {}), ...(byOpponentBurst ? { byOpponentBurst: true as const } : {}), ...(redirectToDeckBottom ? { redirectToDeckBottom: true as const } : {}), ...(burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor } : {}) }
    const leaveCause = leaveCauseOf(state, ownerPid, context)
    if (leaveCause !== undefined) waiting.leaveCause = leaveCause
    const bySpirit = byOpponentSpiritOf(state, ownerPid, context)
    if (bySpirit !== undefined) waiting.byOpponentSpirit = bySpirit
    inst.waiting = waiting
    inst.coresAtDestruction = inst.cores
    if (cause === "destroy" && context?.unblockIfBlocker === true && state.battle && battleBlockerIds(state.battle).includes(inst.instanceId)) {
        state.battle.treatAsUnblocked = [...(state.battle.treatAsUnblocked ?? []), "blockerDestroyed"]
    }
    // ⚠️ 復活チェックは**ここではやらない**。「フィールドに残る」は破壊を無効にするのではなく
    // 「トラッシュに置かれる代わりに場へ戻る」効果なので、**破壊で誘発した効果の列の1項目**として
    // 並べ、ターンプレイヤーが選んだ順で解決する
    // （2026-09-08 ユーザー確認。TIMING_CHART.md「『フィールドに残る／戻る』と『破壊時』」）。
    // 中断・再開の経路もすべて commitPendingDestruction を通るので、そこ1か所で拾える
    if (cause === "destroy" && !options?.skipRevive) {
        if (destroyRecorder !== null && originalContext !== undefined && destroyRecorder.context === originalContext) {
            destroyRecorder.cardIds.push(inst.cardId)
            recordLeftCost(state, inst.cardId, instBaseCost(inst))
            if (instIsCombined(inst)) recordLeftCombined(state, true)
        }
        if (context !== undefined && waiting.kind === "destroy") waiting.context = context
    } else if (waiting.kind === "destroy") {
        // 復活を断った後の破壊は「フィールドに残る」を見ない（消滅は列に「残る」の項目を作らないので印は要らない）
        waiting.skipRevive = true
    }

    log(
        state,
        `${player.name}の${master.name}は${cause === "destroy" ? "破壊" : "消滅"}された。`,
    )
    if (cause === "destroy" && context?.battle !== undefined) state.ownSpiritDestroyedByBattleThisTurn = { ...(state.ownSpiritDestroyedByBattleThisTurn ?? {}), [ownerPid]: true }
    if (cause === "destroy") state.ownSpiritDestroyedThisTurn = { ...(state.ownSpiritDestroyedThisTurn ?? {}), [ownerPid]: true }
    else state.spiritVanishedThisTurn = { ...(state.spiritVanishedThisTurn ?? {}), [ownerPid]: true }
    // 相手の効果での除去だけを記録（バトルや維持コア割れは currentEffectSource が立っていない／自分の効果ではない）
    const src = state.currentEffectSource
    if (src !== undefined && src.pid !== ownerPid && context?.battle === undefined && context?.bpCompare === undefined) {
        const kind = cause === "destroy" ? "destroy" : "vanish"
        const smKind = src.type === "spirit" || src.type === "magic" ? [`sm:${kind}`] : []
        state.oppSpiritRemovedByEffectThisTurn = { ...(state.oppSpiritRemovedByEffectThisTurn ?? {}), [src.pid]: [...(state.oppSpiritRemovedByEffectThisTurn?.[src.pid] ?? []), kind, ...smKind] }
    } else if (src !== undefined && src.pid === ownerPid && cause === "destroy" && context?.battle === undefined && context?.bpCompare === undefined) {
        state.ownSpiritDestroyedByOwnEffectColors = { ...(state.ownSpiritDestroyedByOwnEffectColors ?? {}), [ownerPid]: [...(state.ownSpiritDestroyedByOwnEffectColors?.[ownerPid] ?? []), ...instColors(inst)] }
        if (getCard(inst.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onDestroy")) state.ownSpiritWithOnDestroyDestroyedByOwnEffect = { ...(state.ownSpiritWithOnDestroyDestroyedByOwnEffect ?? {}), [ownerPid]: true }
    }
    emitEvent(state, { type: "destroy", pid: ownerPid, cardName: master.name, instanceId: inst.instanceId, ...(cause === "deplete" ? { vanish: true as const } : {}) })

    // 破壊された時点でまだバトルが生きているので、アタッカー側だったかをここで確定させる
    // （clearBattle 後には判定できない。attackerOnly の判定に使う）
    const wasAttacker = isAttacking(state, inst.instanceId)
    const byBattle = context?.battle !== undefined
    // 「相手のスピリットの効果で破壊されたとき」（byOpponentSpiritEffectOnly）の判定材料。
    // バトルの BP 比較は sourceType:"spirit" で記録されるが、スピリットの効果ではない
    const bySpiritEffect = !byBattle && effectSourceTypeMatches(["spirit"], context?.sourceType, context?.extraSourceTypes) && context?.sourcePid !== undefined && context.sourcePid !== ownerPid
    const sourceInstanceId = context?.sourceInstanceId
    // 「自分のスピリットが相手によって破壊されたとき」（byOpponentEffectOnly）：
    // バトルのBP比較で敗れた場合も、相手のスピリット/ネクサス/マジックの効果による場合も含める
    // 強制ブロックで同じ陣営どうしが戦ったバトル（context.sourcePid が持ち主自身）は相手による破壊ではない
    const byOpponentEffect = byOpponentEffectOf(context, ownerPid) || (byBattle && context?.sourcePid !== ownerPid) || (context?.bpCompare === true && context.sourcePid !== undefined && context.sourcePid !== ownerPid)
    // 破壊後バースト用の控え。BP は破壊直前（まだ場にいてコアも乗ったまま）のこの時点で確定させる
    waiting.burstInfo = { byOpponentEffect, bp: effectiveBp(state, ownerPid, inst), ...(context?.sourceType !== undefined ? { sourceType: context.sourceType } : {}), ...(context?.extraSourceTypes !== undefined ? { extraSourceTypes: context.extraSourceTypes } : {}), ...(context?.forbidOpponentDestroyBurst === true && context.sourcePid !== undefined ? { forbiddenBy: context.sourcePid } : {}) }
    // 効果の中なら、列の解決と確定は効果の出口へ送る。復活を断った後の破壊（skipRevive）は、出口の列の中の続きなのでその場で行う
    const effectId = options?.skipRevive || byBattle ? undefined : (context?.effectId ?? state.currentEffectSource?.effectId)
    const byKagemushaEffect = context?.byKagemushaEffect === true
    if (effectId !== undefined) {
        waiting.effectId = effectId
        waiting.derived = {
            ...(context !== undefined ? { context } : {}),
            ...(options !== undefined ? { options } : {}),
            wasAttacker,
            bySpiritEffect,
            byOpponentEffect,
            ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}),
            ...(byKagemushaEffect ? { byKagemushaEffect: true as const } : {}),
        }
    }
    return { pid: ownerPid, inst, cause, context, options, byBattle, wasAttacker, bySpiritEffect, byOpponentEffect, sourceInstanceId, ...(byKagemushaEffect ? { byKagemushaEffect: true } : {}) }
}

// 破壊されたカード自身と、列に並ぶ「残る」・【不死】・手札からの召喚の項目
function destroyExtraItems(state: GameState, entry: DestroyEntry): FieldEventExtraItem[] {
    const { pid: ownerPid, inst, cause, context, options, byBattle, bySpiritEffect, byOpponentEffect, sourceInstanceId, wasAttacker } = entry
    const player = state.players[ownerPid]
    const master = getCard(inst.cardId)

    // ＞６-1：破壊時の誘発。**この間、破壊された個体はまだフィールドにいる**
    // （数・シンボル・効果の対象・【転召】の生贄に数えられる）。
    //
    // この破壊で誘発するものは**すべて1つの列**に並べ、ターンプレイヤーが1つずつ選んで解決する
    // （docs/design/TIMING_CHART.md）。列に入るのは
    //   ①破壊されたカード自身の『破壊時』（カードで1グループ）
    //   ②他のカードの「〜が破壊されたとき」（fireOwnSpiritDestroyed が集める）
    //   ③「フィールドに残る／戻る」（発生源ごとに1グループ）
    // ③が解決した時点でこの破壊は無かったことになり、列の残りは
    // requiresPendingDestructionOf のガードで空振りする
    const extraItems: FieldEventExtraItem[] = []
    if (cause === "destroy" && !options?.suppressOnDestroy && !context?.suppressOnDestroy && hasOwnTrigger(state, ownerPid, inst, "onDestroy", wasAttacker, byOpponentEffect)) {
        // アタッカーだったかは破壊が起きたこの時点で決めて action に載せる。解決時に state.battle を
        // 読むと、列が中断してバトル終了後に解決されたときに読めなくなる（#820 の winnerKind と同じ筋）
        extraItems.push({
            key: `selfOnDestroy:${inst.instanceId}`,
            label: `${player.name}の${master.name}（破壊時）`,
            action: { type: "resolveOwnDestroyTriggers", instanceId: inst.instanceId, wasAttacker, ...(byOpponentEffect ? { byOpponent: true } : {}), ...((inst.waiting?.kind === "destroy" || inst.waiting?.kind === "vanish") && inst.waiting.soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}) },
            selfInstanceId: inst.instanceId,
            actorPid: ownerPid,
            requiresPendingDestructionOf: inst.instanceId,
            first: true,
        })
    }
    if (cause === "deplete" && !context?.suppressOwnEffects && hasOwnTrigger(state, ownerPid, inst, "onVanish")) {
        // 消滅の列の①「消滅したカード自身の『消滅時』」。byOpponent は消滅待機の byOpponent（相手の効果でコアが0個になった）
        extraItems.push({
            key: `selfOnVanish:${inst.instanceId}`,
            label: `${player.name}の${master.name}（消滅時）`,
            action: { type: "resolveOwnVanishTriggers", instanceId: inst.instanceId, ...(inst.waiting?.kind === "vanish" && inst.waiting.byOpponent === true ? { byOpponent: true } : {}), ...((inst.waiting?.kind === "destroy" || inst.waiting?.kind === "vanish") && inst.waiting.soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}) },
            selfInstanceId: inst.instanceId,
            actorPid: ownerPid,
            first: true,
        })
    }
    if (cause === "destroy" && !context?.suppressOwnEffects && context?.battleLoser && hasOwnTrigger(state, ownerPid, inst, "onBattleLose")) {
        // 勝者の種別は破壊が起きたこの時点で決める。解決時に id から引き直すと、先に解決した別の効果で
        // 勝者が場を離れていた場合に発揮しなくなる（勝者がスピリットでも発揮しない退行になる）。
        // 勝者がこの時点で見つからなければ載せない（そのときは既定判定が働かず、従来どおり発揮する）
        const winner = context.battleWinner ? findBattler(state.players[context.battleWinner.pid], context.battleWinner.instanceId) : undefined
        // 敗者の役割も破壊が起きたこの時点で決める（解決時に引き直さないのは winnerKind と同じ）。
        // バトルがまだ残っているこの時点なら、敗者の instanceId がアタッカー側かブロッカー側かで決まる
        const battle = state.battle
        const loserRole = battle?.attackerInstanceId === inst.instanceId ? ("attacker" as const) : battle?.blockerInstanceId === inst.instanceId ? ("blocker" as const) : undefined
        extraItems.push({
            key: `selfBattleLose:${inst.instanceId}`,
            label: `${player.name}の${master.name}（バトルで破壊されたとき）`,
            action: { type: "resolveOwnBattleLoseTriggers", instanceId: inst.instanceId, ...(winner !== undefined ? { winnerKind: battlerKind(winner) } : {}), ...(loserRole !== undefined ? { loserRole } : {}) },
            selfInstanceId: inst.instanceId,
            actorPid: ownerPid,
            requiresPendingDestructionOf: inst.instanceId,
        })
    }
    // F4（BSC15-007-2）：相手の効果による消滅でも「フィールドに残る」を列の項目にする。
    // 相手起因は消滅待機の byOpponent を context で運ぶ（reviveOnDestroy.onVanishByOpponent だけが拾う）
    const reviveContext: DestroyContext | undefined =
        cause === "deplete"
            ? { ...context, ...(inst.waiting?.kind === "vanish" && inst.waiting.byOpponent === true ? { vanishedByOpponent: true as const } : {}) }
            : context
    if ((cause === "destroy" && !(inst.waiting?.kind === "destroy" && inst.waiting.skipRevive === true)) || cause === "deplete") {
        for (const entry of collectReviveEntries(state, ownerPid, inst, reviveContext)) {
            extraItems.push({
                // 「残る」は破壊誘発元ごとに別の項目として並べる（同時破壊で、どのスピリットから解決するか・どれを残すかを順番選びで選べる）。
                // 先頭で戻すスピリットを選び終えたもの（pickMany）は確認もコストも残っていないので、同じ鍵にまとめて順番を聞かない
                key: entry.pickMany ? `revive:${entry.effectId}` : `revive:${entry.effectId}:${inst.instanceId}`,
                label: `${entry.sourceName}（${master.name}がフィールドに残る）`,
                ...(entry.groupOnce !== undefined ? { groupOnce: entry.groupOnce } : {}),
                action: {
                    type: "applyReviveOnDestroy",
                    instanceId: inst.instanceId,
                    effectId: entry.effectId,
                    ...(entry.sourceInstanceId !== undefined ? { sourceInstanceId: entry.sourceInstanceId } : {}),
                    ...(entry.sourceCardId !== undefined ? { sourceCardId: entry.sourceCardId } : {}),
                    ...(entry.sourcePid !== undefined ? { sourcePid: entry.sourcePid } : {}),
                },
                selfInstanceId: inst.instanceId,
                actorPid: ownerPid,
                ...(cause === "destroy" ? { requiresPendingDestructionOf: inst.instanceId } : {}),
            })
        }
    }
    // 【不死】：トラッシュの【不死】持ちも**同じ列**に並べる。先に「フィールドに残る」が解決すると
    // 破壊が無かったことになるので、requiresPendingDestructionOf のガードで自動的に空振りする
    if (cause === "destroy" && options?.includeFushi !== false) {
        const seen: Record<string, number> = {}
        for (const trashIndex of fushiCandidates(state, ownerPid, destroyedCostsOf(inst), destroyedFamiliesOf(inst))) {
            const cardId = player.trashCards[trashIndex]
            if (cardId === undefined) continue
            const nth = (seen[cardId] = (seen[cardId] ?? 0) + 1)
            extraItems.push({
                // 同時破壊では、当てはまる破壊誘発元ごとに項目ができる。トラッシュの1枚につき1回だけ解決する
                groupOnce: `fushi:${inst.waiting?.event ?? ""}:${ownerPid}:${cardId}:${nth}`,
                key: `fushi:${cardId}`,
                label: `${getCard(cardId).name}（【不死】）`,
                action: { type: "resolveFushiSummon", pid: ownerPid, cardId },
                selfInstanceId: null,
                actorPid: ownerPid,
                requiresPendingDestructionOf: inst.instanceId,
            })
        }
    }
    // 手札/トラッシュ/手元の「自分のスピリットが破壊/消滅されたときコストを支払わずに召喚できる」も【不死】と同じ列に並ぶ
    // （2026-11-05ユーザー確認・TIMING_CHART）。cause.destroyed:"opponent" は BP 比べの敗北も含む（byOpponentEffect の定義どおり）。
    // cause.destroyed:"opponentEffect" は相手の効果による破壊のみ（バトルの BP 比べは含まない。BSC25-016・SD42-008）。
    // cause.vanished:"opponent" / "opponentEffect" は相手の効果による消滅（コア0）でも同じ列に並ぶ（SD42-008・BS43-X06）
    if (cause === "destroy" || (cause === "deplete" && inst.waiting?.kind === "vanish")) {
        const seen: Record<string, number> = {}
        const byOppSpiritBattle = byBattle && context?.sourcePid !== ownerPid && context?.battle?.byUltimate !== true && context?.battleOpponent !== undefined
        const byOpponentEffectOnly = !byBattle && context?.bpCompare !== true && byOpponentEffectOf(context, ownerPid)
        const killerInstanceId = byBattle ? context?.battleOpponent?.instanceId : sourceInstanceId
        const leftCause =
            cause === "destroy"
                ? ({
                      kind: "destroyed",
                      byOpponentEffect,
                      byOpponentSpirit: bySpiritEffect || byOppSpiritBattle,
                      byOpponentEffectOnly,
                  } as const)
                : ({
                      kind: "vanished",
                      byOpponentEffect:
                          byOpponentEffectOf(context, ownerPid) ||
                          (inst.waiting?.kind === "vanish" &&
                              (inst.waiting.byOpponent === true ||
                                  (inst.waiting.coreRemoval !== undefined && inst.waiting.coreRemoval.actorPid !== ownerPid))),
                  } as const)
        const scanLeaveFreeSummon = (zone: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown", cards: readonly string[]): void => {
            for (let i = 0; i < cards.length; i++) {
                const cardId = cards[i]
                if (cardId === undefined) continue
                const effect = matchesLeftFieldHandCard(state, ownerPid, cardId, inst, leftCause, zone)
                if (!effect) continue
                noteCoverage(effect, "freeSummonFromHand")
                const seenKey = `${zone}:${cardId}`
                const nth = (seen[seenKey] = (seen[seenKey] ?? 0) + 1)
                const reviveOpt = effect.reviveDestroyedIfName
                const reviveAllOpt = effect.reviveAllDestroyedOwn
                const reviveOneOpt = effect.reviveOneDestroyedOwn
                const returnOneOpt = effect.returnOneLeavingOwnToHand
                const revive = cause === "destroy" && reviveOpt !== undefined && cardNameIs(inst, reviveOpt.name)
                const thenPart =
                    revive
                        ? { then: { type: "reviveDestroyedByHandSummonInternal" as const, targetInstanceId: inst.instanceId, rested: reviveOpt.rested, sourceName: getCard(cardId).name } }
                        : cause === "destroy" && reviveOneOpt !== undefined
                          ? { then: { type: "reviveOneDestroyedByHandSummonInternal" as const, filter: reviveOneOpt.filter, sourceName: getCard(cardId).name, rested: reviveOneOpt.rested === true } }
                          : cause === "destroy" && reviveAllOpt !== undefined
                            ? { then: { type: "reviveAllDestroyedByHandSummonInternal" as const, rested: reviveAllOpt.rested, optional: reviveAllOpt.optional, sourceName: getCard(cardId).name } }
                          : returnOneOpt !== undefined
                            ? { then: { type: "returnOneLeavingByHandSummonInternal" as const, filter: returnOneOpt.filter, sourceName: getCard(cardId).name, sourceCardId: cardId } }
                          : effect.then !== undefined
                            ? { then: effect.then, ...(killerInstanceId !== undefined ? { thenTargetInstanceId: killerInstanceId } : {}) }
                            : {}
                const zoneLabel = zone === "trash" ? "トラッシュ" : zone === "tegamoto" ? "手元" : zone === "tegamotoFaceDown" ? "裏向きの手元" : "手札"
                extraItems.push({
                    groupOnce: `handFreeSummon:${inst.waiting?.event ?? ""}:${ownerPid}:${zone}:${cardId}:${nth}`, // 1枚につき1回
                    key: `handFreeSummonOnDestroy:${ownerPid}:${zone}:${cardId}`,
                    label: `${getCard(cardId).name}（${zoneLabel}からの召喚）`,
                    action: {
                        type: "resolveHandFreeSummon",
                        pid: ownerPid,
                        cardId,
                        pay: effect.pay,
                        ...(zone !== "hand" ? { zone } : {}),
                        ...(effect.oncePerTurnByName ? { oncePerTurnByName: true as const } : {}),
                        summonedBy: cardId,
                        ...thenPart,
                    },
                    selfInstanceId: null,
                    actorPid: ownerPid,
                    ...(cause === "destroy" ? { requiresPendingDestructionOf: inst.instanceId } : {}),
                })
            }
        }
        scanLeaveFreeSummon("hand", player.hand)
        scanLeaveFreeSummon("trash", player.trashCards)
        scanLeaveFreeSummon("tegamoto", player.tegamoto)
        scanLeaveFreeSummon("tegamotoFaceDown", player.tegamotoFaceDown)
    }
    // BS52-X05-1：系統「導魔」の自分のスピリットが相手によって場を離れたとき（破壊・消滅）。
    // 先に「フィールドに残る」が解決したら requiresPendingLeaveOf で空振りする。同時の場離れでは groupOnce で1回だけ
    if (
        (cause === "destroy" && byOpponentEffect) ||
        (cause === "deplete" && inst.waiting?.kind === "vanish" && (byOpponentEffectOf(context, ownerPid) || inst.waiting.byOpponent === true || (inst.waiting.coreRemoval !== undefined && inst.waiting.coreRemoval.actorPid !== ownerPid)))
    ) {
        extraItems.push(...leftByOpponentHandItems(state, ownerPid, grantedFamilies(state, ownerPid, inst), inst.waiting?.event ?? inst.instanceId, inst.instanceId))
    }
    if (cause === "destroy" && byOpponentEffect) {
        extraItems.push(...ownDestroyedByOpponentHandItems(state, ownerPid, inst, inst.waiting?.event ?? inst.instanceId, inst.instanceId))
        if (instKind(inst) === "brave") {
            extraItems.push(...ownBraveDestroyedByOpponentHandItems(state, ownerPid, [inst], inst.waiting?.event ?? inst.instanceId))
        }
    }
    if (cause === "destroy" && instKind(inst) === "spirit") {
        const gKey = inst.waiting?.event ?? inst.instanceId
        extraItems.push(...anySpiritDestroyedHandItems(state, ownerPid, inst, gKey, inst.instanceId))
        extraItems.push(...anySpiritDestroyedHandItems(state, opponentOf(ownerPid), inst, gKey, inst.instanceId))
    }
    if (cause === "deplete" && inst.waiting?.kind === "vanish" && inst.waiting.byAwaken === true) {
        extraItems.push(...awakenVanishHandItems(state, ownerPid, inst))
    }
    if (cause === "deplete" && inst.waiting?.kind === "vanish" && bySpiritEffect) {
        extraItems.push(...opponentVanishedByOwnEffectHandItems(state, ownerPid, inst, sourceInstanceId))
    }
    return extraItems
}

// 効果の中で待機に入った（列の解決と確定は効果の出口。derivedSettle）
export function isDerived(inst: CardInstance): boolean {
    return (inst.waiting?.kind === "destroy" || inst.waiting?.kind === "vanish") && inst.waiting.effectId !== undefined
}

// 引数の意味は enterDestroyWaiting のコメント。同時破壊は destroyTargetsBatch を使う
export function destroySpirit(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    cause: "destroy" | "deplete" = "destroy",
    context?: DestroyContext,
    options?: { skipRevive?: true; allowSuspend?: true; suppressOnDestroy?: true; includeFushi?: boolean; soulCoreAtLeave?: true },
): boolean {
    const entry = enterDestroyWaiting(state, ownerPid, instanceId, cause, context, options)
    if (!entry) return false
    const { inst, byBattle, wasAttacker, bySpiritEffect, byOpponentEffect, sourceInstanceId, byKagemushaEffect } = entry
    if (isDerived(inst)) return true
    fireOwnSpiritDestroyed(state, ownerPid, inst, byBattle, wasAttacker, bySpiritEffect, byOpponentEffect, sourceInstanceId, destroyExtraItems(state, entry), entry.cause === "destroy" ? context?.battleWinner : undefined, byKagemushaEffect)
    if (state.pendingChoice || state.winner) {
        suspendDestroyCommit(state, ownerPid, inst, byBattle, wasAttacker, bySpiritEffect, byOpponentEffect, sourceInstanceId)
        return true
    }

    commitOrDefer(state, ownerPid, inst)
    // 同時破壊グループの外（単体の直接呼び出し）なら、破壊後バーストはここで確定させてよい
    if (!state.destroyGroup && !state.pendingChoice) fireQueuedDestroyBursts(state)
    return true
}

// 破壊時の誘発が中断した／勝敗が決まったときに、残り（フィールドイベント誘発と破壊の確定）を
// 再開フレームへ預ける。**破壊待機状態のまま**中断するのが要点（TIMING_CHART.md §1.5）
function suspendDestroyCommit(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byBattle: boolean,
    wasAttacker: boolean,
    bySpiritEffect: boolean,
    byOpponentEffect: boolean,
    sourceInstanceId: string | undefined,
): void {
    if (state.winner) {
        commitOrDefer(state, ownerPid, inst)
        return
    }
    // 列（とその項目の続き）の後ろに積む（RESUME_STACK.md §3）
    pushResumeFrames(state, [{
        kind: "destroyCommit",
        pid: ownerPid,
        instanceId: inst.instanceId,
        step: 2,
        byBattle,
        wasAttacker,
        bySpiritEffect,
        byOpponentEffect,
        ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}),
    }])
}

// kind:"trashReturnOnOwnSpiritDestroyed"。トラッシュに複数枚あれば1枚ずつ戻せる（任意）。
// 「手札に戻せる」は任意なので持ち主に確認する（2026-10-11 ユーザー確認）。ほかの誘発の選択待ちより後に聞く
function returnTrashOnOwnSpiritDestroyed(
    state: GameState,
    pid: PlayerId,
    families: string[],
    opts: { isVanish: boolean; byOpponent: boolean; byOpponentEffect: boolean; subjectIsSpirit: boolean },
): void {
    const player = state.players[pid]
    for (const cardId of [...player.trashCards]) {
        if (trashCardEffectsDisabled(state, cardId, pid)) continue
        const e = getCard(cardId).effects.find((x) => x.kind === "trashReturnOnOwnSpiritDestroyed")
        if (!e || e.kind !== "trashReturnOnOwnSpiritDestroyed") continue
        const subjectMatched =
            e.subject === "anySpirit"
                ? opts.subjectIsSpirit
                : e.familyAll !== undefined
                  ? e.familyAll.length > 0 && e.familyAll.every((f) => families.includes(f))
                  : families.includes(e.familyFilter)
        if (!subjectMatched) continue
        if (opts.isVanish && !e.includeVanish) continue
        switch (e.by) {
            case "any":
                break
            case "opponent":
                if (!opts.byOpponent) continue
                break
            case "opponentEffect":
                if (!opts.byOpponentEffect) continue
                break
            default: {
                const _exhaustive: never = e.by
                throw new Error(`想定外の trashReturnOnOwnSpiritDestroyed.by: ${String(_exhaustive)}`)
            }
        }
        noteCoverage(e, "trashReturnOnOwnSpiritDestroyed")
        requestTrashReturn(state, pid, cardId, e.oncePerTurn ? e.id : undefined)
    }
}

// 付与された系統も含む（破壊待機中はまだ場にいるので、場を離れる直前の状態を読める。2026-10-31 ユーザー決定）
export function grantedFamilies(state: GameState, pid: PlayerId, inst: CardInstance): string[] {
    return getAllFamilies().filter((f) => spiritHasFamily(state, pid, inst, f))
}

// 「スピリットが消滅したとき」（原因を問わない）を、両陣営の発生源から集める
function collectAnySpiritVanished(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    vanish: { event: string; ownerAction: boolean; byAwaken: boolean; vanishedByOpponent: boolean },
    items: CollectedTrigger[],
    skipVanishGuard: boolean, // 解決するときに消滅待機が残っていない場合は true
): void {
    for (const pid of [ownerPid, opponentOf(ownerPid)]) {
        fireFieldEventTriggers(state, pid, "anySpiritVanished", { pid: ownerPid, inst }, instColors(inst), undefined, inst.underCards?.length ?? 0, {
            vanishEvent: vanish.event,
            eventTargetIds: [inst.instanceId],
            ownerAction: vanish.ownerAction,
            byAwaken: vanish.byAwaken,
            vanishedByOpponent: vanish.vanishedByOpponent,
            families: grantedFamilies(state, ownerPid, inst),
            costs: instAllCosts(inst),
        }, [inst], undefined, undefined, true, items, skipVanishGuard ? true : undefined)
    }
    collectTrashReturnOnEvent(state, { event: "opponentSpiritVanished", pid: opponentOf(ownerPid), subject: inst }, items)
}

// 手札・デッキに戻る待機の途中でコアが0個になった。行き先は変えず、「消滅したとき」だけを起こす（Q1120・Q1123）
function depleteWhileReturning(state: GameState, ownerPid: PlayerId, inst: CardInstance): void {
    if (inst.waiting?.kind !== "return" || inst.waiting.depleted === true) return
    inst.waiting.depleted = true
    const name = getCard(inst.cardId).name
    log(state, `${state.players[ownerPid].name}の${name}は消滅した（行き先は変わらない）。`)
    emitEvent(state, { type: "destroy", pid: ownerPid, cardName: name, instanceId: inst.instanceId, vanish: true })
    state.spiritVanishedThisTurn = { ...(state.spiritVanishedThisTurn ?? {}), [ownerPid]: true }
    const byOpponent = state.currentEffectSource !== undefined && state.currentEffectSource.pid !== ownerPid
    const items: CollectedTrigger[] = []
    if (!isOwnEffectsSuppressedByRemoval(state, ownerPid, inst, "deplete", undefined) && hasOwnTrigger(state, ownerPid, inst, "onVanish", undefined, byOpponent)) {
        items.push({
            key: `selfOnVanish:${inst.instanceId}`,
            label: `${state.players[ownerPid].name}の${name}（消滅時）`,
            run: () => fireTrigger(state, ownerPid, inst, "onVanish"),
            frame: {
                kind: "action",
                action: { type: "resolveOwnVanishTriggers", instanceId: inst.instanceId, ...(byOpponent ? { byOpponent: true as const } : {}) },
                selfInstanceId: inst.instanceId,
                actorPid: ownerPid,
            },
        })
    }
    collectAnySpiritVanished(state, ownerPid, inst, { event: inst.waiting.event, ownerAction: !byOpponent, byAwaken: false, vanishedByOpponent: byOpponent }, items, true)
    if (items.length === 0) return
    const holdId = heldEffectId(state)
    if (holdId !== undefined) {
        holdDerived(state, holdId, items)
        return
    }
    resolveInOrder(state, items, {
        resolve: (x) => x.run(),
        frame: (x) => x.frame,
        askOrder: { pid: state.turnPlayer, label: (x) => x.label, key: (x) => x.key },
    })
}

// フィールドイベント誘発「自分のスピリットが破壊されたとき」：cause問わず（消滅も含む）持ち主側で発火。
// 色・バニラ・バトル破壊の判定材料を渡し、selfOverride に破壊された個体自身を渡す（maxBpFromSelf が「破壊されたスピリットのBP以下」を参照するため）
// 1体ぶんの破壊で誘発する項目を items へ集める（解決はしない）。戻り値は、相手側の「相手のスピリット破壊後」バーストの判定材料
function collectDestroyTriggers(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byBattle: boolean,
    wasAttacker: boolean,
    bySpiritEffect: boolean,
    byOpponentEffect: boolean,
    sourceInstanceId: string | undefined,
    extraItems: FieldEventExtraItem[] | undefined,
    battleWinner: BattleWinner | undefined,
    items: CollectedTrigger[],
    // 同時破壊バッチ全体で共有する勝敗誘発の重複排除の鍵（【連刃】Q936）
    battleOutcomeSeen?: Set<string>,
    byKagemushaEffect?: boolean,
): EventBurstCheck {
    const burstSourceType = destroyBurstInfoOf(inst)?.sourceType
    const burstExtraSourceTypes = destroyBurstInfoOf(inst)?.extraSourceTypes
    // 色・系統は付与込み（破壊待機中でまだ場にいるので、場を離れる直前の状態を読める）
    const colors = instColors(inst)
    const families = grantedFamilies(state, ownerPid, inst)
    const battlePartnerId = byBattle ? (destroyContextOf(inst)?.battleOpponent?.instanceId ?? battleWinner?.instanceId) : undefined
    fireFieldEventTriggers(state, ownerPid, "ownSpiritDestroyed", { pid: ownerPid, inst }, colors, undefined, undefined, {
        ...(battlePartnerId !== undefined ? { battlePartnerId } : {}),
        vanilla: instIsVanilla(inst),
        vanishedByOpponent: inst.waiting?.kind === "vanish" && inst.waiting.byOpponent === true,
        ...(inst.waiting?.kind === "vanish" ? { vanishEvent: inst.waiting.event } : {}),
        ...(byKagemushaEffect ? { byKagemushaEffect: true as const } : {}),
        byBattle,
        byBpCompare: destroyContextOf(inst)?.bpCompare === true,
        wasAttacker,
        // 破壊直前の実効BPの近似値（既にフィールドを離れていると effectiveBp がオーラ等を欠くことがある）
        destroyedBp: effectiveBp(state, ownerPid, inst),
        bySpiritEffect,
        byOpponentEffect,
        ...(burstSourceType !== undefined ? { destroySourceType: burstSourceType } : {}),
        ...(burstExtraSourceTypes !== undefined ? { destroyExtraSourceTypes: burstExtraSourceTypes } : {}),
        ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}),
        eventTargetIds: [inst.instanceId],
        // 同時破壊グループの全員（target:"destroyedGroup" の return へ bindEventAction が結ぶ。BS29-070）
        ...(state.destroyGroup ? { destroyedGroupIds: [...state.destroyGroup.memberIds] } : {}),
        families,
        // instAllCosts：破壊されたスピリットの本来のコストに加え、道化師クランの付与コストも含める
        costs: instAllCosts(inst),
        // 離れる直前に下にあったカードの枚数（013-1「下にカードがある」軸。破壊・消滅を問わない）
        underCardsAtLeave: inst.underCards?.length ?? 0,
        // extraSources に破壊された個体自身を渡す。effectSources はもう場にいないものを返さないため、
        // これが無いと fieldEvent の selfOnly（「このスピリットが破壊されたとき」）が無言で発火しない
    }, [inst], extraItems, undefined, true, items) // skipBurst：破壊後バーストはここでは判定しない（commitPendingDestruction が積み、fireQueuedDestroyBursts がトラッシュ行き確定後に発火させる）
    // フィールドイベント誘発「相手のスピリットが破壊されたとき」：破壊された側から見た相手のフィールドで発火する。手段は問わない
    // sameFamilyAsDestroyed が読む橋渡し。同時破壊なら破壊待機の全員の系統
    state.lastOpponentSpiritDestroyedFamilies = state.destroyGroup?.familiesByPid[ownerPid] ?? families
    // 破壊した側（発火する側）の効果による破壊なら、その発生源の種別とカード（「自分のスピリット/マジックの効果で」）。バトルは含まない
    const dctx = destroyContextOf(inst)
    const vanishWaiting = inst.waiting?.kind === "vanish" ? inst.waiting : undefined
    const ownEffect = !byBattle && dctx?.bpCompare === undefined && dctx?.sourcePid !== undefined && dctx.sourcePid !== ownerPid ? dctx : undefined
    // 消滅（alsoOnVanish）の killer も効果の発生源個体から引数（eventInfo）で渡す（フィールドの個体だけ。アクセル・チェンジ・マジックは sourceInstanceId が無い＝Q29491）
    const killerPid = byBattle ? dctx?.battleOpponent?.pid : (dctx?.sourcePid ?? vanishWaiting?.coreRemoval?.actorPid)
    const killerInstanceId = byBattle ? dctx?.battleOpponent?.instanceId : (dctx?.sourceInstanceId ?? vanishWaiting?.coreRemoval?.sourceInstanceId)
    const ownEffectSourceInfo = (src: { sourceCardId?: string; sourceFamilies?: string[]; sourceInstanceId?: string } | undefined) => ({
        ...(src?.sourceCardId !== undefined ? { ownEffectSourceCardId: src.sourceCardId } : {}),
        ...(src?.sourceFamilies !== undefined ? { ownEffectSourceFamilies: src.sourceFamilies } : {}),
        ...(src?.sourceInstanceId !== undefined ? { ownEffectSourceInstanceId: src.sourceInstanceId } : {}),
    })
    fireFieldEventTriggers(state, opponentOf(ownerPid), "opponentSpiritDestroyed", { pid: ownerPid, inst }, colors, undefined, undefined, {
        byBattle,
        byBpCompare: dctx?.bpCompare === true,
        bySpiritEffect,
        byOpponentEffect,
        ...(ownEffect !== undefined ? { byOwnEffect: true as const } : {}),
        ...(killerPid === opponentOf(ownerPid) && killerInstanceId !== undefined ? { killerPid, killerInstanceId } : {}),
        eventTargetIds: [inst.instanceId],
        destroyedBp: effectiveBp(state, ownerPid, inst),
        ...(ownEffect?.sourceType !== undefined ? { ownEffectSourceType: ownEffect.sourceType } : {}),
        ...(ownEffect?.extraSourceTypes !== undefined ? { ownEffectExtraSourceTypes: ownEffect.extraSourceTypes } : {}),
        ...(ownEffect?.usedVia !== undefined ? { ownEffectUsedVia: ownEffect.usedVia } : {}),
        ...ownEffectSourceInfo(ownEffect),
        ...(state.destroyGroup ? { destroyedGroupIds: [...state.destroyGroup.memberIds] } : {}),
        families,
        costs: instAllCosts(inst),
        // 離れる直前に下にあったカードの枚数（013-1「下にカードがある」軸。破壊・消滅を問わない）
        underCardsAtLeave: inst.underCards?.length ?? 0,
        // 消滅の主体だけ、消滅待機の出来事を渡す（解決時の待機ガード用。破壊の主体には付けない）
        ...(inst.waiting?.kind === "vanish" ? { vanishEvent: inst.waiting.event } : {}),
    }, undefined, undefined, undefined, undefined, items)
    // 「相手のスピリット/アルティメットがフィールドを離れるとき」（F3435-32・PB02-G08 Q18280・Q18281）。
    // 破壊・消滅の待機の列の中で、離れる側から見た相手のフィールドへ集める。「フィールドに残る」と
    // 同じ列に並ぶので、順番はターンプレイヤーが決め、先に残る効果を解決したらガードで空振りする。
    // 消滅して除外される形（vanishTo:"excluded"）は含まない（Q18280 の列挙に無い）。
    // コスト支払いの消滅は anySpiritVanished と同じく COST_PAYMENT の束へ遅らせる（下の vanishWaiting の段で合流）
    const leftFieldLate: CollectedTrigger[] = []
    if (vanishWaiting?.vanishTo !== "excluded") {
        const lateVanish = vanishWaiting?.ownerAction === true && vanishWaiting.effectId === undefined
        fireFieldEventTriggers(state, opponentOf(ownerPid), "opponentSpiritLeftField", { pid: ownerPid, inst }, colors, undefined, undefined, {
            ...(vanishWaiting !== undefined ? { vanishEvent: vanishWaiting.event } : {}),
            eventTargetIds: [inst.instanceId],
            families,
            costs: instAllCosts(inst),
        }, undefined, undefined, undefined, true, lateVanish ? leftFieldLate : items, lateVanish ? true : undefined)
    }
    // 「自分のコア除去効果で相手のスピリットが消滅したとき」（BS24-064）。消滅の待機に載せた原因の側のフィールドで発火する。
    // 誘発は消滅の列の中で解決するので、解決する時点で待機が残っているかは fieldEventTriggers のガードが見る
    if (vanishWaiting?.coreRemoval !== undefined) {
        fireFieldEventTriggers(state, vanishWaiting.coreRemoval.actorPid, "opponentSpiritVanished", { pid: ownerPid, inst }, colors, undefined, undefined, {
            ...(vanishWaiting.coreRemoval.srcType !== undefined ? { causeType: vanishWaiting.coreRemoval.srcType } : {}),
            ...(vanishWaiting.coreRemoval.extraSourceTypes !== undefined ? { causeExtraTypes: vanishWaiting.coreRemoval.extraSourceTypes } : {}),
            ...(vanishWaiting.coreRemoval.usedVia !== undefined ? { causeUsedVia: vanishWaiting.coreRemoval.usedVia } : {}),
            ...ownEffectSourceInfo(vanishWaiting.coreRemoval),
            vanishEvent: vanishWaiting.event,
            eventTargetIds: [inst.instanceId],
            ...(vanishWaiting.coreRemoval.sourceInstanceId !== undefined ? { sourceInstanceId: vanishWaiting.coreRemoval.sourceInstanceId } : {}),
            families,
            costs: instAllCosts(inst),
        }, [inst], undefined, undefined, true, items)
    }
    // 原因を問わない消滅（BS27-063・071）。両陣営の発生源へ、同じ消滅の列の中で集める。
    // 持ち主自身の行動＝コストの支払い（待機の ownerAction）か、自分の効果によるコア除去（coreRemoval.actorPid が持ち主）
    if (vanishWaiting !== undefined) {
        const ownerAction = vanishWaiting.ownerAction === true || vanishWaiting.coreRemoval?.actorPid === ownerPid
        const vanishedByOpponent = vanishWaiting.byOpponent === true || (vanishWaiting.coreRemoval !== undefined && vanishWaiting.coreRemoval.actorPid !== ownerPid)
        // 効果の外のコスト支払いによる消滅は、使ったマジックの効果の後・召喚時効果と同じ列まで遅らせる（derivedSettle の COST_PAYMENT）
        const late: CollectedTrigger[] | undefined = vanishWaiting.ownerAction === true && vanishWaiting.effectId === undefined ? [] : undefined
        // COST_PAYMENT hold でバッチ後に解決する誘発は、解決する時点で消滅待機が当然もう無い
        // ので、消滅待機ガード（requiresVanishWaitingOf）を付けない。付けると runActionFrame
        // が誤って全件空振りさせる（BS27-071 ジュデッカ）。バッチの中で解決する誘発には付ける
        collectAnySpiritVanished(state, ownerPid, inst, { event: vanishWaiting.event, ownerAction, byAwaken: vanishWaiting.byAwaken === true, vanishedByOpponent }, late ?? items, late !== undefined)
        if (late !== undefined) {
            late.push(...leftFieldLate)
            const leftTrigger = state.battle?.battleOpponentLeftTrigger
            const directedOpps = state.battle?.directedOpponents
            if (leftTrigger && directedOpps && directedOpps.includes(inst.instanceId)) {
                collectBattleOpponentLeftTriggers(state, leftTrigger.sourceInstanceId, leftTrigger.effectId, [inst.instanceId], late, undefined, true)
            }
            collectNormalBattleOpponentLeftTriggers(state, ownerPid, inst, late, undefined, true)
            holdDerived(state, COST_PAYMENT, late)
        }
    }
    collectSpiritLeaveRebirths(state, ownerPid, inst, {
        byOpponentEffect,
        byBattle,
        bySpiritEffect,
        bpCompare: dctx?.bpCompare === true,
        suppressOwnEffects: dctx?.suppressOwnEffects === true,
        ...(killerPid !== undefined ? { killerPid } : {}),
        ...(killerInstanceId !== undefined ? { killerInstanceId } : {}),
        ...(ownEffect?.sourceType === "magic" && ownEffect.sourcePid !== undefined && ownEffect.sourceCardId !== undefined
            ? { magicSourcePid: ownEffect.sourcePid, magicSourceCardId: ownEffect.sourceCardId }
            : {}),
    }, items, `leave:${inst.instanceId}`)
    collectSpiritLeaveKongenKaiki(state, ownerPid, inst, {
        byOpponentEffect,
        byBattle,
        bpCompare: dctx?.bpCompare === true,
        suppressOwnEffects: dctx?.suppressOwnEffects === true,
    }, items, `leave:${inst.instanceId}`)
    if (battleWinner) collectBattleOutcomeTriggers(state, ownerPid, inst, battleWinner, items, battleOutcomeSeen)
    // 【連刃】で破壊した相手スピリット1体につき（BS31-X01-3）。敗者ごとに同じ項目が集まるので seen で1回にする
    const renjinDestroyed = destroyContextOf(inst)?.renjinDestroyed
    if (renjinDestroyed) {
        collectRenjinDestroyedTriggers(state, renjinDestroyed.attackerPid, renjinDestroyed.attackerInstanceId, renjinDestroyed.destroyedSpiritIds, items, battleOutcomeSeen)
    }
    // 指定アタックで成立したバトル相手がバトル中に消滅/破壊されたとき（BS34-X01-e4）。コスト支払い消滅は上の late へ積む
    const leftTrigger = state.battle?.battleOpponentLeftTrigger
    const directedOpps = state.battle?.directedOpponents
    if (leftTrigger && directedOpps && directedOpps.includes(inst.instanceId) && !(vanishWaiting?.ownerAction === true && vanishWaiting.effectId === undefined)) {
        const groupIds = state.destroyGroup?.memberIds.filter((id) => directedOpps.includes(id))
        const targetIds = groupIds && groupIds.length > 0 ? groupIds : [inst.instanceId]
        collectBattleOpponentLeftTriggers(state, leftTrigger.sourceInstanceId, leftTrigger.effectId, targetIds, items, battleOutcomeSeen)
    }
    // 通常バトルの相手離脱の誘発（BSC22-071-1・BSC22-X03-2）。コスト支払い消滅は上の late へ積む
    if (!(vanishWaiting?.ownerAction === true && vanishWaiting.effectId === undefined)) {
        collectNormalBattleOpponentLeftTriggers(state, ownerPid, inst, items, battleOutcomeSeen)
    }
    // 【突進】（BS36-X06。Q5954・Q5964）：ブロックしたスピリットが破壊されたとき（消滅除く）、破壊待機の列へ次の対象指定を並べる
    if (vanishWaiting === undefined) {
        collectTosshinTriggers(state, ownerPid, inst, byBattle, byOpponentEffect, items, battleOutcomeSeen)
        collectDestroyWhileBlockingTriggers(state, inst, items, battleOutcomeSeen)
    }
    return { pid: opponentOf(ownerPid), event: "opponentSpiritDestroyed", subject: { pid: ownerPid, cardId: inst.cardId }, colors, info: { destroyedBp: effectiveBp(state, ownerPid, inst), costs: instAllCosts(inst) } }
}

// 単体の破壊：この1体ぶんの列を解決する
function fireOwnSpiritDestroyed(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byBattle: boolean,
    wasAttacker: boolean,
    bySpiritEffect: boolean,
    byOpponentEffect: boolean,
    sourceInstanceId: string | undefined,
    extraItems?: FieldEventExtraItem[],
    battleWinner?: BattleWinner,
    byKagemushaEffect?: boolean,
): void {
    const items: CollectedTrigger[] = []
    const oppBurst = collectDestroyTriggers(state, ownerPid, inst, byBattle, wasAttacker, bySpiritEffect, byOpponentEffect, sourceInstanceId, extraItems, battleWinner, items, undefined, byKagemushaEffect)
    resolveDestroyQueue(state, items)
    if (!state.winner) {
        if (state.pendingChoice) pushResumeFrames(state, [eventBurstsFrame(state, [oppBurst])])
        else fireEventBursts(state, [oppBurst])
    }
    const vanishW = inst.waiting?.kind === "vanish" ? inst.waiting : undefined
    const isVanish = vanishW !== undefined
    const byOpponentEffectForTrash = isVanish
        ? vanishW.byOpponent === true || (vanishW.coreRemoval !== undefined && vanishW.coreRemoval.actorPid !== ownerPid)
        : byOpponentEffect && !byBattle
    const byOpponentForTrash = isVanish ? byOpponentEffectForTrash : byOpponentEffect
    returnTrashOnOwnSpiritDestroyed(state, ownerPid, grantedFamilies(state, ownerPid, inst), { isVanish, byOpponent: byOpponentForTrash, byOpponentEffect: byOpponentEffectForTrash, subjectIsSpirit: instKind(inst) !== "ultimate" })
    if (!isVanishWaiting(inst)) returnTrashOnOwnKeywordSpiritDestroyed(state, ownerPid, inst, byOpponentEffect)
}

// 同時破壊グループの体は、全員の誘発を解決し終えるまで破壊待機のまま場に居る（TIMING_CHART §1.5）。
// 確定は flushDeferredCommits がまとめて行う。グループ外の単体破壊は即確定
export function commitOrDefer(state: GameState, ownerPid: PlayerId, inst: CardInstance): void {
    const group = state.destroyGroup
    if (group?.memberIds.includes(inst.instanceId)) {
        ;(group.deferred ??= []).push({ pid: ownerPid, instanceId: inst.instanceId })
        return
    }
    const blockerGone = captureBlockerGoneTriggers(state, [{ pid: ownerPid, inst }])
    commitPendingDestruction(state, ownerPid, inst)
    if (!state.winner && blockerGone.length > 0) {
        const items = blockerGone
            .filter((b) => !battlers(state.players[b.blockerPid]).some((s) => s.instanceId === b.blockerInstanceId))
            .flatMap((b) => b.items)
        if (items.length > 0) {
            mergeCollectedByKey(state, items)
            if (state.pendingChoice) pushResumeFrames(state, items.map((i) => i.frame))
            else resolveCollected(state, items)
        }
    }
}

// 戻り値は実際に確定した体数（後の体の誘発で残った体は待機が消えているので数えない）
// バッチの確定中は「残す」の確認を立てない（deferKeeps）。1体目の確定で順番の質問が
// 中断すると、2体目の確定が同じ handleAction 内で盤面を変えて中断ガードに触れるため。
// 確認は全員の確定が終わってから1回だけ flush する（#869 §C の相打ち）。
function flushDeferredCommits(state: GameState): { count: number; symbols: number; level: number; ids: string[]; families: string[]; soulToReservePids: PlayerId[] } {
    const group = state.destroyGroup
    const deferred = group?.deferred ?? []
    if (group) group.deferred = []
    let n = 0
    let symbols = 0
    let level = 0
    const ids: string[] = []
    const families: string[] = []
    const soulToReservePids: PlayerId[] = []
    for (const d of deferred) {
        const inst = findBattler(state.players[d.pid], d.instanceId)
        if (!inst || !isTrashWaiting(inst)) continue
        const dSymbols = instanceSymbolCount(inst)
        const dLevel = currentLevel(inst).level
        const dFamilies = grantedFamilies(state, d.pid, inst)
        commitPendingDestruction(state, d.pid, inst, true, () => soulToReservePids.push(d.pid))
        if (!inst.waiting && battlers(state.players[d.pid]).some((s) => s.instanceId === inst.instanceId)) continue
        symbols += dSymbols
        level += dLevel
        families.push(...dFamilies)
        ids.push(d.instanceId)
        n++
    }
    if (n > 0) flushBraveKeeps(state)
    return { count: n, symbols, level, ids, families, soulToReservePids }
}

export function resumeDestroyCommit(
    state: GameState,
    frame: Extract<ResumeFrame, { kind: "destroyCommit" }>,
): void {
    const inst = findBattler(state.players[frame.pid], frame.instanceId)
    if (!inst || !isTrashWaiting(inst)) return
    if (frame.step <= 1) {
        fireOwnSpiritDestroyed(state, frame.pid, inst, frame.byBattle, frame.wasAttacker, frame.bySpiritEffect, frame.byOpponentEffect, frame.sourceInstanceId)
        if (state.pendingChoice || state.winner) {
            suspendDestroyCommit(state, frame.pid, inst, frame.byBattle, frame.wasAttacker, frame.bySpiritEffect, frame.byOpponentEffect, frame.sourceInstanceId)
            return
        }
    }
    commitOrDefer(state, frame.pid, inst)
    // グループ外の単体破壊の再開ならここで発火（destroySpirit 本体と同じ規則）
    if (!state.destroyGroup) fireQueuedDestroyBursts(state)
}

// 合体中のブレイヴの【合体時】も含める（含めないと、ホストが破壊時効果を持たない合体スピリットでブレイヴ側が発揮しない。BS15-055）
function hasOwnTrigger(state: GameState, pid: PlayerId, inst: CardInstance, trigger: "onDestroy" | "onBattleLose" | "onVanish", wasAttacker?: boolean, byOpponent?: boolean): boolean {
    return (
        [inst, ...bravesOf(state.players[pid], inst)].some((src) => getCard(src.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === trigger)) ||
        hasGrantedTrigger(state, pid, inst, trigger, wasAttacker, byOpponent)
    )
}

// destroyedCoresToSelf（BS20-X01 Lv1）の有効な発生源＝破壊された個体の持ち主の場のスピリット。
// 破壊待機中の個体は行き先になれない（破壊された個体自身はこの時点で既に場にいない）
function destroyedCoresToSelfCandidates(state: GameState, ownerPid: PlayerId): CardInstance[] {
    const out: CardInstance[] = []
    for (const source of effectSources(state, ownerPid)) {
        if (!battlers(state.players[ownerPid]).includes(source) || isTrashWaiting(source)) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "destroyedCoresToSelf") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "destroyedCoresToSelf")
            out.push(source)
            break
        }
    }
    return out
}

// pendingCoreDestinations を先頭から1件ずつ確認に出す（flushBraveKeeps と同じ形。ブレイヴを残す確認より先）
export function flushCoreDestinations(state: GameState): void {
    while (!state.pendingChoice && !state.winner && (state.pendingCoreDestinations?.length ?? 0) > 0) {
        const entry = state.pendingCoreDestinations![0]!
        if (state.interactiveTargets) {
            // 同名の X01 が2体いても見分けられるように、スピリットには番号と今のコアの数を付ける
            const label = (dest: string, i: number): string => {
                if (dest === "trash") return "トラッシュ"
                if (dest === "void") return "ボイド"
                if (dest === "reserve") return "リザーブ"
                const inst = findInstanceAnywhere(state, dest)
                return `${i + 1}. ${getCard(inst?.cardId ?? "").name || dest}（コア${inst?.cores ?? 0}個）`
            }
            suspend(state, {
                pid: entry.chooser,
                kind: "option",
                prompt: `破壊されたスピリットのコア${entry.cores}個の行き先を選んでください`,
                candidates: [],
                options: entry.options.map((d, i) => label(d, i)),
                optionCards: entry.options.map((d) => {
                    const inst = findInstanceAnywhere(state, d)
                    return inst ? { cardId: inst.cardId, zone: "field" as const, note: `コア${inst.cores}個` } : null
                }),
                optional: false,
                action: { type: "noop" },
                selfInstanceId: null,
                coreDestination: { ownerPid: entry.ownerPid, cores: entry.cores, destOptions: entry.options },
            })
            return
        }
        state.pendingCoreDestinations!.shift()
        applyCoreDestination(state, entry.ownerPid, entry.cores, entry.options[0]!)
    }
    if ((state.pendingCoreDestinations?.length ?? 0) === 0) delete state.pendingCoreDestinations
}

// 選ばれた行き先へコアを置く。行き先の個体が場を離れていたらリザーブへ（コアを消さない）
export function applyCoreDestination(state: GameState, ownerPid: PlayerId, cores: number, dest: string): void {
    if (dest === "trash") {
        state.players[ownerPid].trashCores += cores
    } else if (dest === "reserve") {
        state.players[ownerPid].reserve += cores
    } else if (dest !== "void") {
        const target = findBattler(state.players[ownerPid], dest)
        if (target) {
            target.cores += cores
            log(state, `破壊されたスピリットのコア${cores}個は${getCard(target.cardId).name}に置かれた。`)
        } else {
            state.players[ownerPid].reserve += cores
        }
    }
}

// **順序は「カードをトラッシュへ → コアを移す」**（TIMING_CHART.md §1.5）。
// 誘発の解決中に復活した／場から居なくなった場合は何もしない
// deferKeeps：バッチの確定中は「残す」の確認を立てず、呼び出し側が後で flush する
// （flushDeferredCommits）。まとめて確定する途中で確認の中断を立てないため。
export function commitPendingDestruction(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    deferKeeps = false,
    onSoulToReserve?: () => void,
): void {
    if (!isTrashWaiting(inst)) return
    // ⚠️ ここでは「フィールドに残る／戻る」を試さない。**破壊で誘発した効果の列の1項目**として
    // 既に解決済みだから（docs/design/TIMING_CHART.md）。列で復活が成立していれば
    // applyRevived が待機の印を消しているので、この関数は上の行で抜けている
    // 控えは waiting の中にあり、下で待機を消すと一緒に消えるので、ここで読んでおく
    const commitContext = destroyContextOf(inst)
    const destroyedFamilies = inst.waiting?.kind === "destroy" ? grantedFamilies(state, ownerPid, inst) : undefined
    const spiritFamiliesBeforeLeave = instKind(inst) === "spirit" ? grantedFamilies(state, ownerPid, inst) : undefined
    // destroy.remainRestedIfFilter（BS39-068-1）：破壊解決時（誘発解決後の確定前）に条件一致の破壊待機個体を疲労状態でフィールドに残す
    if (inst.waiting?.kind === "destroy" && commitContext?.remainRestedIfFilter && matchesTarget(state, ownerPid, inst, commitContext.remainRestedIfFilter)) {
        stayOnFieldRevived(state, ownerPid, inst, true)
        log(state, `${getCard(inst.cardId).name}は疲労状態でフィールドに残った。`)
        return
    }
    // 場を離れることが確定した直前（単体破壊・消滅の経路）の煌臨元カード召喚（KOURIN.md §5）
    const leaveItem = kourinLeaveItemForTrashWaiting(state, ownerPid, inst)
    if (leaveItem && runKourinLeaveSummon(state, [leaveItem])) {
        pushResumeFrames(state, [
            {
                kind: "destroyCommit",
                pid: ownerPid,
                instanceId: inst.instanceId,
                step: 2,
                byBattle: false,
                wasAttacker: false,
                bySpiritEffect: false,
                byOpponentEffect: false,
            },
        ])
        return
    }
    const burstTrackId = inst.waiting?.kind === "destroy" || inst.waiting?.kind === "vanish" ? inst.waiting.burstTrackId : undefined
    const braveCantRemain = commitContext?.braveCantRemain === true
    const rawDestroyRedirect = commitContext?.destroyRedirect
    let destroyRedirect: typeof rawDestroyRedirect
    if (rawDestroyRedirect !== undefined) {
        if (rawDestroyRedirect.kind === "coresToVoidByLevel" || rawDestroyRedirect.kind === "toDeckBottom" || rawDestroyRedirect.kind === "coresToTrash" || rawDestroyRedirect.kind === "voidNonSoulCoreIfOpponent") {
            destroyRedirect = rawDestroyRedirect
        } else {
            const msg = `想定外の destroyRedirect: ${String((rawDestroyRedirect as { kind?: unknown }).kind)}`
            if (process.env.NODE_ENV === "production") log(state, msg)
            else throw new Error(msg)
        }
    }
    const player = state.players[ownerPid]
    if (!battlers(player).some((s) => s.instanceId === inst.instanceId)) {
        delete inst.waiting
        return
    }
    const levelAtDestroy = currentLevel(inst).level
    if (burstTrackId !== undefined && instKind(inst) !== "ultimate") {
        const counts = (state.kidoBurstRemovedCounts ??= {})
        counts[burstTrackId] = (counts[burstTrackId] ?? 0) + 1
    }
    // 破壊後バースト用の材料を、トラッシュ行きが確定したこのタイミングで控える。まだ合体中のここで捕える
    // （instColors／instAllCosts が合体中のブレイヴの色・コストを含むため。detachBravesOnLeave の後では読めない）。hostCost はブレイヴぶんを除いたホスト自身のコスト。
    // 発火はここではせず handleAction 末尾の fireQueuedDestroyBursts に委ねる（ブレイヴを残す/残さない確認が残っていることがあるため）
    const burstInfo = destroyBurstInfoOf(inst)
    // トークンはトラッシュに置かれずトークン置き場へ戻る＝破壊後バーストも起きない（「破壊時」は発揮済み）
    const token = leavesNothingBehind(inst)
    // トラッシュに置かれない破壊（デッキの下へ行く／手札へ戻る）では破壊後バーストを発動できない（2026-11-14 ユーザー確認。#552／SD34-011 Q24202）
    const canRedirect = !token && inst.bunshinOf === undefined && inst.faceDownCardId === undefined
    const destroyOrVanishW = inst.waiting?.kind === "destroy" || inst.waiting?.kind === "vanish" ? inst.waiting : undefined
    const handRedirectByWaiting = canRedirect ? destroyOrVanishW?.redirectToHand : undefined
    const toDeckBottom =
        handRedirectByWaiting === undefined && canRedirect &&
        ((burstInfo !== undefined && burstInfo.bp <= 0 && bp0DestroyedGoesToDeckBottom(state, ownerPid, inst)) ||
            destroyRedirect?.kind === "toDeckBottom" ||
            (inst.waiting?.kind === "destroy" && inst.waiting.redirectToDeckBottom === true))
    const handRedirectSource =
        handRedirectByWaiting === undefined && canRedirect && !toDeckBottom && instKind(inst) !== "ultimate" && destroyOrVanishW?.firedOpponentLeaveTrigger === true
            ? ownOpponentLeaveTriggerGoesToHand(state, ownerPid)
            : undefined
    const handRedirectDenied =
        (handRedirectByWaiting !== undefined || handRedirectSource !== undefined) &&
        handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" }) !== null
    const toHand = (handRedirectByWaiting !== undefined || handRedirectSource !== undefined) && !handRedirectDenied
    const { excludedSources, toExcluded, braveToExcluded } = destroyedVanishedDestination(state, ownerPid, inst, { token, toDeckBottom, toHand })
    const vanishW = inst.waiting?.kind === "vanish" ? inst.waiting : undefined
    const leaveLevel = vanishW?.levelAtVanish ?? currentLevel(inst).level
    const isVanish = vanishW !== undefined
    const vanishedByOpponent =
        vanishW !== undefined &&
        (vanishW.byOpponent === true ||
            (vanishW.coreRemoval !== undefined && vanishW.coreRemoval.actorPid !== ownerPid) ||
            burstInfo?.byOpponentEffect === true)
    const burstEffectDeniedFor = destroyOrVanishW?.burstEffectDeniedFor ?? state.currentEffectSource?.denyBurstEffect
    // 除外される破壊もトラッシュに置かれないので、デッキの下・手札行きと同じく破壊後バーストは発動しない
    if (!token && !toDeckBottom && !toHand && !(toExcluded && inst.bunshinOf === undefined) && (!isVanish || vanishedByOpponent)) (state.pendingBurstDestroyQueue ??= []).push({
        pid: ownerPid,
        groupKey: inst.waiting?.event ?? state.destroyGroup?.id ?? inst.instanceId,
        cardId: inst.cardId,
        name: inst.nameReplacedContinuous ?? getCard(inst.cardId).name,
        ...(inst.namesAsContinuous && inst.namesAsContinuous.length > 0 ? { namesAs: [...inst.namesAsContinuous] } : {}),
        colors: instColors(inst),
        families: getAllFamilies().filter((f) => spiritHasFamily(state, ownerPid, inst, f)),
        hostCost: instAllCosts(inst)[0]! - (inst.braveComposite?.cost ?? 0),
        braves: bravesOf(player, inst).map((b) => ({ instanceId: b.instanceId, cost: instAllCosts(b)[0]! })),
        // 消滅は破壊ではないので byOpponentEffect には入れない（破壊待機→消滅待機への切り替わりでも通常の破壊後バーストは発動しない。CONFIRMED_RULES 19行）。
        // 相手起因の消滅だけ別印で運び、alsoOnVanishByOpponent のバースト（BSC15-005）だけが読む。
        // 相手起因＝消滅待機の byOpponent（相手の効果の解決中）／coreRemoval の actor が相手／
        // 破壊待機から消滅待機へ切り替わった場合の burstInfo.byOpponentEffect（元の破壊が相手による）
        byOpponentEffect: !isVanish && (burstInfo?.byOpponentEffect ?? false),
        ...(vanishedByOpponent ? { vanishedByOpponent: true as const } : {}),
        destroyedBp: burstInfo?.bp ?? 0,
        ...(burstInfo?.forbiddenBy !== undefined ? { forbiddenBy: burstInfo.forbiddenBy } : {}),
        ...(burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor } : {}),
        setCardId: player.burst,
        trashCountBefore: player.trashCards.length,
    })
    removeFromField(state, ownerPid, inst)
    trashUnderCards(state, ownerPid, inst) // 下のカードは場を離れるとき破棄（BS19-X02。トラッシュでは下のカードが先）
    const isDestroyedToTrash =
        inst.waiting?.kind === "destroy" &&
        (inst.bunshinOf !== undefined || instKind(inst) === "spirit" || instKind(inst) === "ultimate")
    let trashed = false
    if (inst.bunshinOf !== undefined) {
        // BS33-028-2（2026-12-14 ユーザー確認）：破壊（消滅ではない）の処理の中で、元のカードだけを手札へ。
        // 破壊として数え、コアは通常どおりリザーブへ。「手札が増えたとき」は列へ積み確定後に出す
        const bunshinHandSource = inst.waiting?.kind === "destroy" && !handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" }) ? destroyedBunshinGoesToHand(state, ownerPid) : undefined
        if (bunshinHandSource !== undefined) {
            player.hand.push(inst.bunshinOf)
            queueHandGained(state, ownerPid, { causePid: ownerPid, causeType: getCard(bunshinHandSource.cardId).type, causeColors: instColors(bunshinHandSource) })
            log(state, `${player.name}の破壊された分身スピリットは、元のカード（${getCard(inst.bunshinOf).name}）が手札に加わった。`)
        } else if (toExcluded) {
            placeCardsExcludedByDestroyedVanished(state, ownerPid, [inst.bunshinOf], excludedSources)
        } else {
            player.trashCards.push(inst.bunshinOf) // Q787：元のカードが表向きでトラッシュへ（BP0でもデッキ下へは行かない）
            if (commitContext) commitContext.trashedCount = (commitContext.trashedCount ?? 0) + 1
            trashed = true
        }
    } else if (inst.faceDownCardId !== undefined) {
        if (commitFaceDownSpiritDestroy(state, ownerPid, inst, toExcluded, excludedSources)) {
            if (commitContext) commitContext.trashedCount = (commitContext.trashedCount ?? 0) + 1
            trashed = true
        }
    } else if (!token) {
        const kourinOrigins = takeKourinOrigins(inst)
        const cardIdForZone = zoneCardId(inst)
        if (toDeckBottom) {
            returnCardsToDeckWithOrder(state, ownerPid, state.currentEffectSource?.pid ?? ownerPid, [cardIdForZone, ...kourinOrigins], false)
        } else if (toHand) {
            player.hand.push(cardIdForZone, ...kourinOrigins)
            const causeCardId = handRedirectByWaiting?.sourceCardId ?? handRedirectSource!.cardId
            const causeColors = handRedirectSource !== undefined ? instColors(handRedirectSource) : getCard(causeCardId).colors
            queueHandGained(state, ownerPid, { causePid: ownerPid, causeType: getCard(causeCardId).type, causeColors })
            log(state, `${player.name}の${getCard(inst.cardId).name}はトラッシュではなく手札に戻った。`)
        } else if (toExcluded) {
            // 煌臨元カードもホストの行き先に追随して除外され、本来のコストは1枚ずつ見る（Q26196）
            placeCardsExcludedByDestroyedVanished(state, ownerPid, [...kourinOrigins, cardIdForZone], excludedSources)
        } else {
            player.trashCards.push(...kourinOrigins, cardIdForZone)
            notifyTrashGained(state, ownerPid, [...kourinOrigins, cardIdForZone])
            if (commitContext) commitContext.trashedCount = (commitContext.trashedCount ?? 0) + 1
            trashed = true
        }
    }
    if (destroyedFamilies !== undefined && commitContext?.recordScope !== undefined) {
        recordDestroyedFamilies(state, [...lastDestroyedFamiliesOf(state, commitContext.recordScope), ...destroyedFamilies], commitContext.recordScope)
    }
    if (trashed && isDestroyedToTrash && state.battle && commitContext?.sourcePid !== undefined) {
        const counts = (state.battle.destroyedBattlersBy ??= { p1: 0, p2: 0 })
        counts[commitContext.sourcePid]++
    }
    // 破壊されたスピリット上のコアは通常リザーブへ戻るが、destroyedCoresToTrash が有効な間、またはバトル中に
    // 期間つきの destroyedCoresTo（timedEffect）がこのプレイヤーを指している間は、その行き先へ置く（void はどこにも足さない）。
    // destroyedCoresToSelf（BS20-X01）の候補があるときは、コアは候補へ（2体以上なら持ち主が選ぶ）
    // 行き先を変える一時の効果が複数あれば、最後に発揮したものが優先（矛盾する効果は後から発揮した効果が優先。issue #571・公式回答）
    const redirectEntry = handRedirectByWaiting !== undefined && toHand ? undefined : timedRecordsFor(state, ownerPid)
        .flatMap((r) =>
            r.content.flatMap((c) => (c.type === "destroyedCoresTo" && matchesDestroyedCoresRedirect(state, inst, isVanish, commitContext, r.sourceInstanceId, c) ? [c] : [])),
        )
        .at(-1)
    // soleOnly：効果の持ち主側のバトル中のスピリットが同じ破壊バッチにいる（または既に場にいない）なら相打ちなので適用しない
    const winnerSurvives = (): boolean => {
        const b = state.battle
        if (!b) return false
        const mine = battlers(state.players[opponentOf(ownerPid)]).find((s) => s.instanceId === b.attackerInstanceId || s.instanceId === b.blockerInstanceId)
        return mine !== undefined && !isTrashWaiting(mine) && !state.destroyGroup?.memberIds.includes(mine.instanceId)
    }
    const redirect = redirectEntry && "soleOnly" in redirectEntry && redirectEntry.soleOnly && !winnerSurvives() ? undefined : redirectEntry?.to
    // ソウルコア退避（案A-outside: 数値に含まれないため自力では動かない。§1.2でボイドには行けない。
    // 破壊されたコアがトラッシュへ行く間だけ一緒にトラッシュへ、それ以外（ボイド行きを含む）はリザーブへ）
    let soulTrashed = false
    let soulToReserve = false
    if (soulCoreOnInstance(player, inst.instanceId)) {
        const soulToTrash = !(handRedirectByWaiting !== undefined && toHand) && (redirect === "trash" || destroyRedirect?.kind === "coresToTrash" || destroyedCoresGoToTrash(state))
        if (soulToTrash) {
            soulTrashed = moveSoulCore(player, { zone: "trash" }, inst)
        } else {
            moveSoulCore(player, { zone: "reserve" }, inst)
            soulToReserve = true
        }
    }
    // 破壊によって発揮する部分的ボイド送り（leavingCoresPartial の破壊→ボイド。BSC22-101 古龍の縄張り・BS46-X05 セクメトゥーム）。常時効果より後から発揮して優先する（BS20_PLAN 101行目・2026-11-16）。
    // ソウルコアは上で退避済みなので、ここで動かすのは通常コアのみ。残りは他の効果の行き先、無ければリザーブへ
    if (!(handRedirectByWaiting !== undefined && toHand) && inst.waiting?.kind === "destroy" && inst.cores > 0) {
        const { perSpirit, perBatch } = leavingCoresPartialCount(state, ownerPid, inst, { kind: "destroyed", byBpZero: commitContext?.byBpZero === true })
        const batchUsed = state.destroyGroup?.partialVoidBatchUsed ?? 0
        const batchAvail = Math.max(0, perBatch - batchUsed)
        const partialVoid = perSpirit + batchAvail
        if (partialVoid > 0) {
            const voided = Math.min(partialVoid, inst.cores)
            inst.cores -= voided
            const usedFromBatch = Math.min(batchAvail, Math.max(0, voided - perSpirit))
            if (state.destroyGroup && usedFromBatch > 0) {
                state.destroyGroup.partialVoidBatchUsed = batchUsed + usedFromBatch
            }
            log(state, `破壊された${getCard(inst.cardId).name}のコア${voided}個はボイドに置かれた。`)
        }
    }
    const baseDest: "reserve" | "trash" | "void" =
        handRedirectByWaiting !== undefined && toHand
            ? "reserve"
            : redirect === "void"
              ? "void"
              : redirect === "trash" || destroyRedirect?.kind === "coresToTrash" || destroyedCoresGoToTrash(state)
                ? "trash"
                : "reserve"
    // F60（BSC24-X03-2）：破壊されたスピリットのLvと同じ数だけ通常コアをボイドへ。ソウルコアは上でリザーブ等へ退避済み
    if (destroyRedirect?.kind === "coresToVoidByLevel" && inst.cores > 0) {
        const voidCores = Math.min(inst.cores, levelAtDestroy)
        inst.cores -= voidCores
        if (voidCores > 0) log(state, `破壊された${getCard(inst.cardId).name}のコア${voidCores}個はボイドに置かれた。`)
    }
    // FCB08-24（CB08-X04-2）：破壊した相手のスピリットのソウルコア以外のコアN個をボイドへ。ソウルコアは上で退避済み
    if (destroyRedirect?.kind === "voidNonSoulCoreIfOpponent" && ownerPid !== destroyRedirect.actorPid && inst.cores > 0) {
        const voidCores = Math.min(inst.cores, destroyRedirect.count)
        inst.cores -= voidCores
        if (voidCores > 0) log(state, `破壊された${getCard(inst.cardId).name}のコア${voidCores}個はボイドに置かれた。`)
    }
    // トラッシュ／ボイド行きの効果（一時の効果も、破壊で発揮する古龍の縄張りも）は、常時効果の「自身に置く」より後から発揮している。
    // 矛盾する効果は後から発揮した効果が優先なので、行き先がリザーブ以外なら「自身に置く」は見ない（issue #571・公式回答。2026-11-16 ユーザー確認）
    const selfDests = baseDest === "reserve" && inst.cores > 0 ? destroyedCoresToSelfCandidates(state, ownerPid) : []
    if (selfDests.length > 0 && (selfDests.length === 1 || !state.interactiveTargets)) {
        // 非対話は先頭の候補へ
        const dest = selfDests[0]!
        dest.cores += inst.cores
        log(state, `破壊された${getCard(inst.cardId).name}のコア${inst.cores}個は${getCard(dest.cardId).name}に置かれた。`)
    } else if (inst.cores > 0 && selfDests.length > 0) {
        // 「自身に置く」が2体以上：同じ内容で矛盾ではないので、持ち主が置き先を選ぶ
        ;(state.pendingCoreDestinations ??= []).push({
            chooser: ownerPid,
            ownerPid,
            cores: inst.cores,
            options: selfDests.map((s) => s.instanceId),
        })
        inst.cores = 0
        flushCoreDestinations(state)
    } else if (baseDest === "trash") {
        player.trashCores += inst.cores
    } else if (baseDest === "reserve") {
        player.reserve += inst.cores
    }
    const leftByOpponentEffect = isVanish ? vanishedByOpponent : commitContext?.battle === undefined && commitContext?.bpCompare !== true && byOpponentEffectOf(commitContext, ownerPid) // Q8051・Q8055：相手の効果による破壊・消滅（除外への振り替えを含む）のときだけ true（バトル・自分の効果は false）
    delete inst.waiting
    // 合体していたブレイヴを外す（§6.1.1）。**コアを移した後**に呼ぶ：
    // ホストのコアがリザーブに入ってからブレイヴに置くのが正しい順（§6.3.1）
    detachBravesOnLeave(state, ownerPid, inst, deferKeeps, toHand ? "hand" : braveToExcluded ? "excluded" : "trash", braveCantRemain, commitContext?.braveRemainedAction, vanishedByOpponent || leftByOpponent(ownerPid, commitContext))
    if (soulTrashed) {
        if (state.pendingChoice && !state.winner) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, action: { type: "resolveSoulCoreTrashedAfterEffect", trashedPids: [ownerPid], effectId: commitContext?.effectId ?? "" } }])
        } else {
            resolveSoulCoreTrashedHandItems(state, [ownerPid])
        }
    }
    if (soulToReserve) {
        if (onSoulToReserve !== undefined) onSoulToReserve()
        else resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
    }
    if (!state.winner && getCard(inst.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onLeaveField")) {
        const asCard = { cardId: inst.cardId, level: leaveLevel }
        if (state.pendingChoice) {
            const leaveItems: CollectedTrigger[] = []
            fireLeaveField(state, ownerPid, inst, { byOpponentEffect: leftByOpponentEffect, byOpponent: leftByOpponent(ownerPid, commitContext), collect: leaveItems, asCard })
            if (leaveItems.length > 0) pushResumeFrames(state, leaveItems.map((x) => x.frame))
        } else {
            fireLeaveField(state, ownerPid, inst, { byOpponentEffect: leftByOpponentEffect, byOpponent: leftByOpponent(ownerPid, commitContext), asCard })
        }
    }
    // C15A-13（CB15-022・Q14416〜Q14418）：破壊されてトラッシュに置かれたこのカードを、トラッシュから《煌臨》できる
    if (trashed && isDestroyedToTrash && !state.winner && !token && inst.bunshinOf === undefined && inst.faceDownCardId === undefined) {
        const cardIdForZone = zoneCardId(inst)
        if (!trashCardEffectsDisabled(state, cardIdForZone, ownerPid)) {
            for (const eff of getCard(cardIdForZone).effects) {
                if (eff.kind !== "kourinFromTrashOnDestroyed") continue
                if (eff.turn === "own" && state.turnPlayer !== ownerPid) continue
                if (eff.turn === "opponent" && state.turnPlayer === ownerPid) continue
                const checked = kourinCheckCard(state, ownerPid, cardIdForZone, { from: "trash", soul: eff.soul, condition: "asPrinted", timing: "byEffect" })
                if (typeof checked === "string" || checked.candidates.length === 0) continue
                noteCoverage(eff, "kourinFromTrashOnDestroyed")
                const cardName = getCard(cardIdForZone).name
                const action = {
                    type: "kourinByEffect" as const,
                    card: { from: ["trash" as const], pick: { name: cardName } },
                    soul: eff.soul,
                    condition: "asPrinted" as const,
                    target: { choose: { kinds: ["spirit" as const, "ultimate" as const] } },
                    optional: true as const,
                }
                const item: CollectedTrigger = {
                    key: `kourinFromTrashOnDestroyed:${ownerPid}:${cardIdForZone}:${inst.instanceId}`,
                    label: `${cardName}をトラッシュから《煌臨》する`,
                    run: () => resolveAction(state, ownerPid, null, action, undefined, undefined, undefined, undefined, undefined, cardIdForZone),
                    frame: {
                        kind: "action",
                        actorPid: ownerPid,
                        selfInstanceId: null,
                        sourceCardId: cardIdForZone,
                        action,
                    },
                }
                const held = heldEffectId(state)
                if (held !== undefined) {
                    holdDerived(state, held, [item])
                } else if (state.pendingChoice) {
                    pushResumeFrames(state, [item.frame])
                } else {
                    resolveCollected(state, [item])
                }
            }
        }
    }
    if (!state.winner && spiritFamiliesBeforeLeave !== undefined && (vanishedByOpponent || leftByOpponent(ownerPid, commitContext))) {
        resolveOwnSpiritLeftByOpponentHandMagic(state, ownerPid, spiritFamiliesBeforeLeave)
        const hadouItems = ownSpiritDestroyedOrVanishedByOpponentHadouItems(state, ownerPid)
        if (hadouItems.length > 0) {
            if (state.pendingChoice) {
                pushResumeFrames(state, hadouItems.map((x) => x.frame))
            } else {
                resolveInOrder(state, hadouItems, {
                    resolve: (item) => item.run(),
                    frame: (item) => item.frame,
                    askOrder: { pid: ownerPid, label: (item) => item.label, key: (item) => item.key },
                })
            }
        }
    }
    // deferKeeps の間は上限超過の分離も見送る（handleAction の出口の settleAfterResolution が呼ぶ）。
    // ここで分離すると detachBraveByOwnerChoice が確認の中断を立て、同じ違反になるため
    // 効果の解決中は分離しない（#885）：一番外側の効果の出口（resolveAction）と handleAction の安全網に任せる。
    // 効果の外（バトルでの破壊の確定など）では従来どおりここで分離する。
    // 再開スタックに効果の続きのフレームが残っている間も、まだ効果の途中なので見送る
    // （destroyBatch／destroyCommit フレームは resolveAction の外で再開されるため、
    // その時点では currentEffectSource が立たない。hasPendingEffectFrames で見る）
    if (!deferKeeps && state.currentEffectSource === undefined && !hasPendingEffectFrames(state)) separateBravesOverLimit(state)
}

// globalConstraint "redirectToHandOnOpponentLeaveTrigger"（SD34-011 Lv2。Q24202〜Q24204）。
// 発生源は消滅/破壊されたスピリットの持ち主のフィールドにある
function ownOpponentLeaveTriggerGoesToHand(state: GameState, ownerPid: PlayerId): CardInstance | undefined {
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "redirectToHandOnOpponentLeaveTrigger") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn === "own" && ownerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === state.turnPlayer) continue
            noteCoverage(effect, "globalConstraint")
            return source
        }
    }
    return undefined
}

// globalConstraint "bp0DestroyedToDeckBottom"。発生源は破壊された側から見た相手のフィールドにある
function bp0DestroyedGoesToDeckBottom(state: GameState, ownerPid: PlayerId, inst: CardInstance): boolean {
    const pid = opponentOf(ownerPid)
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "bp0DestroyedToDeckBottom") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn === "own" && pid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && pid === state.turnPlayer) continue
            if (instAllCosts(inst)[0]! <= effect.constraint.maxCost) return true
        }
    }
    return false
}

// 破壊で誘発した効果の列。持ち主側と相手側、同時に破壊された全員ぶんを1つの列で、ターンプレイヤーが順番を決めて解決する
// （TIMING_CHART §0-3・PENDING_STATE §3 C1。#437 R11B-1：以前は相手側を別に即解決し、持ち主側が選択待ちのあいだに盤面が動いた）
function resolveDestroyQueue(state: GameState, items: CollectedTrigger[]): void {
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
}

type DestroyBatchFrame = Extract<ResumeFrame, { kind: "destroyBatch" }>

// 同時破壊。選択待ちで止まったら destroyBatch フレームに続きを預けて返るので、
// **呼び出し元は「戻ってきたら state.pendingChoice を見て return する」だけでよい**。
// 戻り値は（中断していなければ）実際に破壊できた数
export function destroyTargetsBatch(
    state: GameState,
    ownerPid: PlayerId,
    targets: { pid: PlayerId; instanceId: string; context?: DestroyContext }[],
    context?: DestroyContext,
    after?: DestroyBatchFrame["after"],
    // バトルの破壊（BP比較）：破壊後バーストはここで発動せず、勝った側のバトルの誘発の後で発動する（battleResolve の step 5。#536）
    deferBurst?: true,
): number {
    // 同時破壊グループ（他カードの「破壊されたとき」を1回にする単位）。入れ子の破壊に備え、
    // このバッチが始まる前の値を退避して完了時に戻す（docs/design/TIMING_CHART.md）
    const prevGroup = state.destroyGroup
    // 破壊待機のスピリットすべての系統を持ち主ごとに控える（1回の誘発で全員を参照するため。2026-09-22 ユーザー確認）
    const familiesByPid: Partial<Record<PlayerId, string[]>> = {}
    for (const t of targets) {
        const inst = findBattler(state.players[t.pid], t.instanceId)
        if (!inst) continue
        familiesByPid[t.pid] = [...new Set([...(familiesByPid[t.pid] ?? []), ...grantedFamilies(state, t.pid, inst)])]
    }
    // 「破壊した数」はバッチを始めた効果の枠に書く（まとめての確定は中断明けに走ることがあり、そのときの recordScope は別の効果のもの）
    state.destroyGroup = { id: randomId(), memberIds: targets.map((t) => t.instanceId), used: [], familiesByPid, recordScope: currentRecordScope(state) }
    const frame: DestroyBatchFrame = {
        kind: "destroyBatch",
        ownerPid,
        targets,
        phase: "start",
        ...(context ? { context } : {}),
        ...(after ? { after } : {}),
        ...(prevGroup ? { prevGroup } : {}),
        ...(deferBurst ? { deferBurst } : {}),
    }
    if (askNextPickMany(state, targets, context)) {
        pushResumeFrames(state, [frame])
        return 0
    }
    return startDestroyBatch(state, frame)
}

// 全員を破壊待機にしてから、全員ぶんの誘発を1本の列で解決する。列が選択待ちで止まったら、列の後の処理（finishDestroyBatch）をフレームに預ける
function startDestroyBatch(state: GameState, frame: DestroyBatchFrame): number {
    if (frame.context) frame.context.trashedCount = 0
    const entries: DestroyEntry[] = []
    for (const t of frame.targets) {
        const entry = enterDestroyWaiting(state, t.pid, t.instanceId, "destroy", t.context ?? frame.context, { allowSuspend: true, includeFushi: true })
        if (!entry) continue
        entries.push(entry)
        if (!isDerived(entry.inst)) commitOrDefer(state, entry.pid, entry.inst)
    }
    // 効果の中：待機に入れて、破壊した数の後処理までで戻る。列・確定・破壊後バーストは効果の出口（derivedSettle.settleDerived）
    if (entries.some((e) => isDerived(e.inst))) {
        for (const e of entries) if (e.inst.waiting?.kind !== "return" && e.inst.waiting?.derived && state.destroyGroup?.pickMany) e.inst.waiting.derived.pickMany = state.destroyGroup.pickMany
        recordDestroyedCount(state, entries.length, state.destroyGroup?.recordScope)
        recordDestroyedSymbols(state, entries.reduce((sum, e) => sum + instanceSymbolCount(e.inst), 0), state.destroyGroup?.recordScope)
        recordDestroyedLevel(state, entries.reduce((sum, e) => sum + currentLevel(e.inst).level, 0), state.destroyGroup?.recordScope)
        recordDestroyedFamilies(state, entries.flatMap((e) => grantedFamilies(state, e.pid, e.inst)), state.destroyGroup?.recordScope)
        restoreDestroyGroup(state, frame.prevGroup)
        applyDestroyBatchAfter(state, frame.ownerPid, entries.length, frame.after, entries.map((e) => e.inst.instanceId))
        return entries.length
    }
    return runDestroyQueue(state, frame, entries)
}

// 待機に入った全員ぶんの誘発を1本の列で解決し、確定する。列が選択待ちで止まったら、確定は finish フレームに預ける
// derived：同じ効果の中で起きた出来事の誘発（derivedSettle）。破壊の誘発と1本の列にして順番を決める
export function runDestroyQueue(state: GameState, frame: DestroyBatchFrame, entries: DestroyEntry[], derived?: { items: CollectedTrigger[] }): number {
    // 非対話（順番を聞かない）の並びは、破壊誘発元の順。その中は単体の破壊と同じ
    const items: CollectedTrigger[] = []
    const oppBursts: EventBurstCheck[] = []
    const battleOutcomeSeen = new Set<string>()
    for (const e of entries) {
        oppBursts.push(collectDestroyTriggers(state, e.pid, e.inst, e.byBattle, e.wasAttacker, e.bySpiritEffect, e.byOpponentEffect, e.sourceInstanceId, destroyExtraItems(state, e), e.context?.battleWinner, items, battleOutcomeSeen, e.byKagemushaEffect))
    }
    if (derived) items.push(...derived.items)
    mergeCollectedByKey(state, items)
    // バーストの判定材料には、条件の時点（＝破壊された今）にセットされていたカードを控える。列の途中でセットされたバーストは発動できない（BURST.md §1.4）
    const finish: DestroyBatchFrame = { ...frame, phase: "finish", ...(oppBursts.length > 0 ? { oppBursts: eventBurstsFrame(state, oppBursts).checks } : {}) }
    resolveDestroyQueue(state, items)
    for (const e of entries) {
        const vanishW = e.inst.waiting?.kind === "vanish" ? e.inst.waiting : undefined
        const isVanish = vanishW !== undefined
        const byOpponentEffectForTrash = isVanish
            ? vanishW.byOpponent === true || (vanishW.coreRemoval !== undefined && vanishW.coreRemoval.actorPid !== e.pid)
            : e.byOpponentEffect && !e.byBattle
        const byOpponentForTrash = isVanish ? byOpponentEffectForTrash : e.byOpponentEffect
        returnTrashOnOwnSpiritDestroyed(state, e.pid, grantedFamilies(state, e.pid, e.inst), { isVanish, byOpponent: byOpponentForTrash, byOpponentEffect: byOpponentEffectForTrash, subjectIsSpirit: instKind(e.inst) !== "ultimate" })
    }
    for (const e of entries) returnTrashOnOwnKeywordSpiritDestroyed(state, e.pid, e.inst, e.byOpponentEffect)
    if (state.pendingChoice && !state.winner) {
        // 列（とその項目の続き）の後ろに積む。列の項目は消化のたびに先頭へ積み直されるので、追い越されない（RESUME_STACK.md §3）
        pushResumeFrames(state, [finish])
        return entries.length
    }
    return finishDestroyBatch(state, finish)
}

// 列を解決し終えた後：相手側の「相手のスピリット破壊後」バーストの宣言 → 全員の確定 → 破壊した数の後処理 → 破壊後バースト。
// 順番は「破壊 → 破壊誘発（破壊した数につき〜の後処理を含む）→ トラッシュ → バースト」（2026-11-14 ユーザー確認。#552）
function finishDestroyBatch(state: GameState, frame: DestroyBatchFrame): number {
    if (!state.winner && frame.oppBursts !== undefined) {
        fireEventBursts(state, frame.oppBursts)
        if (state.pendingChoice) {
            const { oppBursts: _done, ...rest } = frame
            pushResumeFrames(state, [rest])
            return 0
        }
    }
    // 同時破壊・消滅の確定直前：離れることが決まった全員ぶんの煌臨元カード召喚を1体ずつ処理してから、まとめてトラッシュへ移す（KOURIN.md §5）
    if (!state.winner) {
        const leaveItems: KourinLeaveItem[] = []
        for (const d of state.destroyGroup?.deferred ?? []) {
            const inst = findBattler(state.players[d.pid], d.instanceId)
            if (!inst) continue
            const item = kourinLeaveItemForTrashWaiting(state, d.pid, inst)
            if (item) leaveItems.push(item)
        }
        if (leaveItems.length > 0 && runKourinLeaveSummon(state, leaveItems)) {
            const { oppBursts: _done, ...rest } = frame
            pushResumeFrames(state, [rest])
            return 0
        }
    }
    const leaving = leavingByOwnCause(state)
    const blockerGone = captureBlockerGoneTriggers(
        state,
        (state.destroyGroup?.deferred ?? []).flatMap((d) => {
            const inst = findBattler(state.players[d.pid], d.instanceId)
            return inst ? [{ pid: d.pid, inst }] : []
        }),
    )
    const { count: destroyed, symbols, level, ids: destroyedIds, families: destroyedFamilies, soulToReservePids } = finishDestroyGroup(state, frame.context, frame.settle === true)
    const allSoulToReservePids = [...soulToReservePids, ...(frame.soulToReservePids ?? [])]
    const leftItems = state.winner ? [] : [...collectLeftByOwnCause(state, leaving, blockerGone), ...ownSoulCoreToReserveCollectedTriggers(state, allSoulToReservePids)]
    // 効果の出口の settleDerived での破壊確定：確定で継続効果が消えて合体条件・合体数上限が崩れたら、
    // 確定の直後・この後に続く誘発（破壊後バースト等）の前に分離する（#885・imachan7 回答 2026-12-09）。
    // 効果の出口の分離では付与元がまだ破壊待機で効果が残っているため分離できない。
    // 区切りの settleDerived（効果の途中）では立てない：効果の出口の分離が受け持つ。
    // 再開スタックに効果の続きのフレームが残っている間も、まだ効果の途中なので見送る
    // （commitPendingDestruction の上限超過ゲートと同じ考え方）。
    if (frame.separateAfterCommit === true && !hasPendingEffectFrames(state)) {
        settleRuleProcessing(state)
        if (state.pendingChoice) {
            // 分離の確認が立ったら、残り（後処理・バースト）は答えの後に回す。
            // 再開時は確定済みなので finishDestroyGroup は 0 体を返す。recordTo への記録は
            // 初回ぶんが残るよう外す（recordDestroyedCount は上書きするため。
            // separateAfterCommit の経路では recordTo は無いはずだが、念のため）
            const { oppBursts: _done, recordTo: _rec, ...rest } = frame
            pushResumeFrames(state, [...leftItems.map((i) => i.frame), rest])
            return 0
        }
    }
    // 区切りの後の続きが読む数。再開スタックを経ても書き先を失わないよう frame で運ぶ（確定の直後＝後処理や続きより前）
    if (frame.recordTo !== undefined) {
        recordDestroyedCount(state, destroyed, frame.recordTo)
        recordDestroyedSymbols(state, symbols, frame.recordTo)
        recordDestroyedLevel(state, level, frame.recordTo)
        recordDestroyedFamilies(state, destroyedFamilies, frame.recordTo)
    }
    restoreDestroyGroup(state, frame.prevGroup)
    // 後処理が選択待ちで止まったら、バーストは handleAction 末尾の fireQueuedDestroyBursts が解決後に拾う
    if (!state.winner) applyDestroyBatchAfter(state, frame.ownerPid, destroyed, frame.after, destroyedIds)
    if (!state.winner && leftItems.length > 0) {
        if (state.pendingChoice) pushResumeFrames(state, leftItems.map((i) => i.frame))
        else resolveCollected(state, leftItems)
    }
    // グループの外（入れ子の破壊でなければ）に戻ったところで、破壊後バーストをまとめて発火する
    if (!state.destroyGroup && !frame.deferBurst) fireQueuedDestroyBursts(state)
    return destroyed
}

// state.destroyGroup は中断をまたいでそのまま（積み直すだけで触らない）
export function resumeDestroyBatch(state: GameState, frame: DestroyBatchFrame): void {
    delete state.lastReviveDestroyed
    if (frame.phase === "start") startDestroyBatch(state, frame)
    else finishDestroyBatch(state, frame)
}

// 確定した体数を数え、「この効果で破壊した数」として記録する。context が無い破壊は確定数で代用
function finishDestroyGroup(state: GameState, context?: DestroyContext, settle?: boolean): { count: number; symbols: number; level: number; ids: string[]; families: string[]; soulToReservePids: PlayerId[] } {
    const scope = state.destroyGroup?.recordScope
    const { count: n, symbols, level, ids, families, soulToReservePids } = flushDeferredCommits(state)
    if (!settle) {
        recordDestroyedCount(state, context ? (context.trashedCount ?? 0) : n, scope)
        recordDestroyedSymbols(state, symbols, scope)
        recordDestroyedLevel(state, level, scope)
        recordDestroyedFamilies(state, families, scope)
    }
    return { count: n, symbols, level, ids, families, soulToReservePids }
}

export function restoreDestroyGroup(state: GameState, prev: GameState["destroyGroup"]): void {
    if (prev) state.destroyGroup = prev
    else delete state.destroyGroup
}

// 「この効果で破壊したスピリット1体につき」の後処理。
// **実際に破壊できた数**で数える（復活して場に残った個体は入らない。RESUME_STACK.md §7 ①）
export function applyDestroyBatchAfter(
    state: GameState,
    ownerPid: PlayerId,
    destroyed: number,
    after: Extract<ResumeFrame, { kind: "destroyBatch" }>["after"],
    destroyedIds?: readonly string[],
): void {
    if (!after) return
    // thenDrawFixed：破壊できた数によらず固定枚数ドロー（「その後」）。0体破壊でも発火する
    if (after.thenDrawFixed) draw(state, ownerPid, after.thenDrawFixed)
    if (destroyed <= 0) return
    if (after.drawPerDestroyed) draw(state, ownerPid, destroyed * after.drawPerDestroyed)
    if (after.memberDrawPerDestroyed && after.memberDrawPerDestroyed.length > 0 && destroyedIds) {
        const destroyedSet = new Set(destroyedIds)
        let total = 0
        for (const m of after.memberDrawPerDestroyed) {
            total += m.ids.filter((id) => destroyedSet.has(id)).length * m.count
        }
        if (total > 0) draw(state, ownerPid, total)
    }
    if (after.millPerDestroyed) {
        // 破棄されるのは効果の持ち主から見た相手のデッキ。体数ぶんの破棄も「相手へのデッキ破棄効果」なので
        // 【強化】（青）および deckMillBonus の加算を最終枚数に足す（BS19_PLAN §2.1）
        const { count, sourceCardId, sourceInstanceId } = after.millPerDestroyed
        const inst = sourceInstanceId !== undefined ? findInstanceAnywhere(state, sourceInstanceId) : undefined
        const bonus = opponentDeckMillBonus(state, ownerPid, undefined, { ...(sourceCardId !== undefined ? { cardId: sourceCardId } : {}), ...(inst ? { inst } : {}) })
        millDeck(state, opponentOf(ownerPid), destroyed * count + bonus, ownerPid, { ...(sourceCardId !== undefined ? { sourceCardId } : {}), ...(sourceInstanceId !== undefined ? { sourceInstanceId } : {}) })
    }
    if (after.addToSelf) {
        // SJ15-09-1・BS39-014-2：破壊した個体のシンボルすべて（bp があれば BP も）を、このバトルの間 self へ追加する。
        // 内訳は破壊した時点のものを after 引数で運んである。self 自身を破壊した／self が場を離れていたら追加先が無い
        const { bp, symbols, selfInstanceId } = after.addToSelf
        const self = findInstanceAnywhere(state, selfInstanceId)
        const onField = self !== undefined && !self.waiting && battlers(state.players[ownerPid]).some((x) => x.instanceId === self.instanceId)
        if (self && onField) {
            const counts = new Map<string, { color: (typeof symbols)[number]; count: number }>()
            for (const sym of symbols) {
                const key = typeof sym === "string" ? sym : sym.anyOf.join(",")
                const prev = counts.get(key)
                if (prev) prev.count++
                else counts.set(key, { color: sym, count: 1 })
            }
            // 色ごとに分けて足す（1つの timedEffect に symbolAdd を並べると、読む側が最初の1色しか見ない）
            const contents = [
                ...(bp !== undefined ? [{ type: "bp" as const, amount: bp }] : []),
                ...[...counts.values()].map(({ color, count }) => ({ type: "symbolAdd" as const, color, count })),
            ]
            for (const content of contents) resolveAction(state, ownerPid, self, { type: "timedEffect", target: "self", duration: "battle", content: [content] })
            log(state, `${getCard(self.cardId).name}は、破壊したスピリット/アルティメットの${bp !== undefined ? `BP${bp}と` : ""}シンボル${symbols.length}つをこのバトルの間追加した。`)
        }
    }
    if (after.voidCoreToSelfPerDestroyed && after.selfInstanceId && destroyed > 0) {
        const self = findInstanceAnywhere(state, after.selfInstanceId)
        if (self) {
            resolveAction(state, ownerPid, self, { type: "placeCores", from: "void", to: "spirit", target: "self", count: destroyed })
        }
    }
}

type LeavingByOwnCause = { pid: PlayerId; inst: CardInstance; colors: Color[]; causeFamilies?: string[]; byBurst: boolean }

// 「自分の〜によって相手のスピリット/アルティメットがフィールドを離れたとき」の材料。待機の印は確定で消えるので、確定の直前に控える
function leavingByOwnCause(state: GameState): LeavingByOwnCause[] {
    return (state.destroyGroup?.deferred ?? []).flatMap((d) => {
        const inst = findBattler(state.players[d.pid], d.instanceId)
        const w = inst?.waiting
        if (!inst || (w?.kind !== "destroy" && w?.kind !== "vanish") || getCard(inst.cardId).type === "nexus") return []
        const byBurst = w.byOpponentBurst === true
        if (w.byOpponentSpirit === undefined && !byBurst) return []
        return [{ pid: d.pid, inst, colors: instColors(inst), ...(w.byOpponentSpirit !== undefined ? { causeFamilies: w.byOpponentSpirit.families } : {}), byBurst }]
    })
}

// 待機中の列ではなく確定の後に集める：「フィールドに残る」で残ったら発揮しない（Q23045）。同時に離れた分は1回
function collectLeftByOwnCause(state: GameState, leaving: LeavingByOwnCause[], blockerGone?: readonly CapturedBlockerGone[]): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const burstSides = new Set<PlayerId>()
    for (const l of leaving) {
        if (battlers(state.players[l.pid]).some((s) => s.instanceId === l.inst.instanceId)) continue
        if (l.causeFamilies !== undefined) {
            fireFieldEventTriggers(state, opponentOf(l.pid), "opponentSpiritLeftByOwnSpirit", { pid: l.pid, inst: l.inst }, l.colors, undefined, undefined, { causeFamilies: l.causeFamilies }, undefined, undefined, undefined, true, items)
        }
        if (l.byBurst) burstSides.add(opponentOf(l.pid))
    }
    for (const pid of burstSides) fireFieldEventTriggers(state, pid, "opponentSpiritLeftByOwnBurst", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, true, items)
    for (const b of blockerGone ?? []) {
        if (battlers(state.players[b.blockerPid]).some((s) => s.instanceId === b.blockerInstanceId)) continue
        items.push(...b.items)
    }
    mergeCollectedByKey(state, items)
    return items
}

// 破壊・消滅待機から離れることが決まった個体が、§5（煌臨元カード召喚）の対象かを組み立てる
function kourinLeaveItemForTrashWaiting(state: GameState, ownerPid: PlayerId, inst: CardInstance): KourinLeaveItem | undefined {
    if (state.winner || !isTrashWaiting(inst)) return undefined
    const w = inst.waiting
    if (!w || (w.kind !== "destroy" && w.kind !== "vanish") || w.kourinLeaveDone === true) return undefined
    if ((inst.kourinOrigins?.length ?? 0) === 0) return undefined
    const dctx = destroyContextOf(inst)
    if (w.kind === "destroy" && dctx?.remainRestedIfFilter && matchesTarget(state, ownerPid, inst, dctx.remainRestedIfFilter)) return undefined
    const byOpponentEffect =
        w.kind === "destroy"
            ? dctx?.battle === undefined && dctx?.bpCompare !== true && byOpponentEffectOf(dctx, ownerPid)
            : w.byOpponent === true || (w.coreRemoval !== undefined && w.coreRemoval.actorPid !== ownerPid)
    const bottomSummon = w.kind === "destroy" ? dctx?.summonBottomKourinOriginOnLeave : undefined
    return {
        pid: ownerPid,
        instanceId: inst.instanceId,
        byOpponentEffect,
        ...(bottomSummon !== undefined ? { bottomSummon } : {}),
    }
}

// 「相手の効果で破壊されたとき」限定のエントリの判定材料。効果による破壊か（sourceType あり）＋発生源が持ち主自身でないか
export function byOpponentEffectOf(context: DestroyContext | undefined, ownerPid: PlayerId): boolean {
    return (
        context?.sourceType !== undefined &&
        context.sourcePid !== undefined &&
        context.sourcePid !== ownerPid
    )
}

// ネクサスの消滅と維持コア割れ検査は nexusVanish.ts に切り出した（再エクスポートで既存の参照を保つ）
export { collectNexusDestructionItems, commitPendingNexusDestruction, destroyNexus, driveNexusDestruction, resumeDestroyNexusCommit } from "./nexusDestruction"
export { vanishNexus, checkNexusDeplete } from "./nexusVanish"
export { returnNexusToHand, returnNexusToDeckBottom, returnNexusToDeckTop } from "./nexusReturn"

export { canTakeCoresFrom, removeCores, removeCoresToTrash, takeCoresFromSpirit, removeCoresToVoid, coreFloorFor } from "./coreRemoval"
