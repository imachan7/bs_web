// 《煌臨》（docs/design/KOURIN.md §4）。
// 召喚ではないためコスト支払い・召喚時効果・召喚反応バーストを通さない（Q1030・Q1036）。
// 元の個体（instanceId）の cardId を差し替えることで、コア・疲労状態・合体ブレイヴ・アタック中・
// 期間つき効果（「このターンの間」等）を引き継ぐ（Q1032・Q1034・Q1038・Q1066）。
// 手札から押す《煌臨》も効果による《煌臨》も、その回の重ね方（KourinMode）を
// 引数で受け取る同じ手順（doKourinByMode → stackKourin）を通る（§4.5）
import { settleSummonExtraCostAnswer } from "../summonCostRules"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { notifyTrashGained } from "../rebirth"
import type { SummonExtraCostAnswer } from "../../type"
import { FROM_HAND, tegamotoUseFrom } from "../../../../shared/rules/handCardTax"
import { clearUsedRecordsOnCardSwap } from "../oncePerTurn"
import { noteCoverage } from "../../../../shared/coverage"
import { unknownCondition } from "../../../../shared/unknownCondition"
import { entryActive } from "../../../../shared/rules/effectStop"
import { handCardUseTaxDenial } from "../../../../shared/rules/handCardTax"
import { soulCoreToTrashBlocked, timedPlayerRules } from "../../../../shared/rules/constraints"
import { canKourinOnto, canMoveKourinSoulFromField, godKourinDestSpirits, godKourinSourceGrandwalkers, instIsKourin, kourinCardFieldMagicGrant, kourinCheck, kourinCheckCard, kourinExtraOriginViableCandidates, kourinSoulByHandDiscardEffect, kourinSoulToLifeEffect, ownAllNormalCorePayGrants, soulWhenApplicable, superKourinSoulDestSpirits } from "../../../../shared/rules/kourin"
import { judgeKourinSoul } from "../../../../shared/rules/kourinSoul"
import { matchesTarget } from "../../../../shared/rules/targetFilter"
import { isAttacking } from "../../../../shared/rules/battleSides"
import { instKind } from "../../../../shared/rules/level"
import { matchesPick } from "../actions/revealAction"
import { applyFuuin, fuuinDenial } from "./fuuinGate"
import { tryOfferHandUseNegate } from "../magic/negate"
import { payHandCardUseTax } from "../effectTax"
import { emitEvent, eventBurstsFrame, fireEventBursts, resolveAction } from "../EffectModules"
import { KOURIN_MODE_AS_PRINTED } from "../../types/kourin"
import type { CardInstance, EventBurstCheck, GameState, KourinExtraOriginPick, KourinMode, PlayerId, ResumeFrame, StackedOntoInfo, SummonTail } from "../../type"
import type { CollectedTrigger } from "../blockDeclared"
import { heldEffectId, holdDerived, takeCostItems } from "../derivedSettle"
import { takeCoresFromGrandwalker } from "../grandwalker/cores"
import { oracleArrivalItems } from "../grandwalker/oracle"
import type { ActionRegistry } from "../actions/types"
import { separateBravesLostCondition, separateBravesOverLimit } from "../braveConditionGate"
import { fireFieldEventTriggers, notifyHandDiscardedByEffect, notifyHandGained, queueHandReduced } from "../fieldEventTriggers"
import { ownKourinStackedHandItems, tryFreeSummonOnHandDiscard } from "../handFreeSummon"
import { opponentBattlerSummonedOrKourinedHandExtraItems } from "../summonOnOpponentAction"
import { ownKourinStackedHandStackItems } from "./kourinHandStack"
import { kourinOriginPositioned, type KourinOriginCandidate } from "../../../../shared/rules/kourinOrigin"
import { boardResistanceAgainst } from "../../../../shared/rules/resistance"
import { battlers, bravesOf, lentSpiritsOf, currentLevel, instBaseCost, instColors, instTeams } from "../../../../shared/rules/level"
import { finishSummonEffect } from "./burst"
import { opponentOf } from "../../../../shared/rules/targetCandidates"
import type { CardType, MoveKourinOriginFromOriginAction } from "../../type"
import { isMoveKourinOriginAdd, runMoveKourinOriginAdd } from "./kourinAdd"
import { canPayKourinOriginSummon, collectSummonTriggerItems, finishSummonSequence, summonFreeFromKourinOrigin } from "../summon"
import { hasTrashKourinReturnTrigger, returnTrashOnNameSummoned } from "../trashOnNameSummoned"
import { isEffectPayPaid } from "../../../../shared/rules/effectPay"
import { summonDenial } from "../summonGate"
import { resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { findBattler, findNexus, getCard, log, pushResumeFrames, resolveInOrder, suspend } from "../GameState"
import { findFieldMagic, placeReserveCoresOnFieldMagic, takeFieldMagicForKourin } from "../zones/fieldMagic"
import { onDeckInsertAt } from "../zones/deckFaceUp"
import { takeLifeCores } from "../lifeCores"
import { recordLifeLoss, settleLifeZero } from "../lifeGate"
import { checkNexusDeplete } from "../nexusVanish"
import { destroySpirit, grantedFamilies } from "../removal"
import { clearAttacker, clearBlockers } from "../battler"
import { detachBravesOnLeave } from "../brave"
import { leaveField } from "../leaveField"
import { soulCoreLeavesField, wouldDeplete } from "../soulCore"
import { takeFromTrash } from "../zones/trash"
import { trashUnderCards } from "../zones/underCards"
import { moveSoulCoreWithTrigger } from "../soulCorePlaced"
import { refreshLevelAsOverrides } from "../state/continuous"
import { clearCardSwapTimedEffects } from "../state/timedCardSwap"
import { requestChoice } from "../targeting"
import { opponentKourinedHandItems } from "../tenseiHandSummon"
import { fireTrigger, hasGrantedTrigger } from "../triggers"
import { currentRecordScope, recordMoved } from "../record"
import { findKourinOriginCountAsEffect, notifyKourinOriginDiscarded } from "./kourinOriginEffect"
import { runBeforeOnKourinOpen } from "./beforeOnKourinOpen"
import { resolvePostStackOriginEffects } from "./souten"
import { destVerb } from "../destVerb"
import { vacateBurst } from "../burstSlot"

// 個体の煌臨元カードを取り出して欄を消す（場を離れるときの共通入口。Q1040）
export function takeKourinOrigins(inst: CardInstance): string[] {
    const ids = inst.kourinOrigins
    if (!ids || ids.length === 0) return []
    delete inst.kourinOrigins
    return [...ids]
}

// 煌臨元カードを本体と同じ行き先（トラッシュ・手札・手元・除外）へ移す（Q1040）
export function moveKourinOriginsTo(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    dest: "trash" | "hand" | "tegamoto" | "excluded",
): string[] {
    const origins = takeKourinOrigins(inst)
    if (origins.length === 0) return []
    const player = state.players[ownerPid]
    if (dest === "trash") {
        player.trashCards.push(...origins)
        notifyTrashGained(state, ownerPid, origins)
    } else if (dest === "hand") player.hand.push(...origins)
    else if (dest === "tegamoto") player.tegamoto.push(...origins)
    else player.excludedCards.push(...origins)
    return origins
}

function putCardsToDeck(state: GameState, ownerPid: PlayerId, cardIds: string[], top: boolean): void {
    const player = state.players[ownerPid]
    if (top) {
        player.deck.unshift(...cardIds)
        onDeckInsertAt(player, 0, cardIds.length)
    } else {
        player.deck.push(...cardIds)
    }
}

// スピリット本体と煌臨元カードをまとめてデッキの上／下へ戻す。
// 対話モードかつ2枚以上のときは、効果を発揮した側（chooserPid）が orderPick で順番を選ぶ（Q1040・KOURIN.md §2）
export function returnCardsToDeckWithOrder(
    state: GameState,
    ownerPid: PlayerId,
    chooserPid: PlayerId,
    cardIds: string[],
    top: boolean,
    skipOrderPick?: boolean,
): void {
    if (cardIds.length === 0) return
    if (skipOrderPick || cardIds.length === 1 || !state.interactiveTargets || state.winner) {
        putCardsToDeck(state, ownerPid, cardIds, top)
        return
    }
    const action = { type: "kourinDeckOrderInternal" as const, ownerPid, cardIds: [...cardIds], top }
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", actorPid: chooserPid, action, selfInstanceId: null }])
        return
    }
    suspend(state, {
        pid: chooserPid,
        kind: "card",
        prompt: `デッキの${top ? "上" : "下"}に戻す順番を選んでください（${cardIds.length}枚）`,
        candidates: [],
        orderPick: { keys: cardIds.map((_, i) => String(i)), cardIds: [...cardIds] },
        optional: false,
        action,
        selfInstanceId: null,
        ...(chooserPid !== ownerPid ? { actorPid: chooserPid } : {}),
    })
}

function clearOldCardFields(target: CardInstance, oldCardId: string): void {
    // 煌臨元のカードに紐づくターン1回等の使用済み記録・常時マーク・再帰ガードだけを外す（Q1038・Q1039）
    clearUsedRecordsOnCardSwap(target, oldCardId)
    delete target.noOnSummon
    delete target.noRefreshTargetInstanceId
    delete target.deckSideCores
    delete target.borrowedAttackEffectOnce
}

function fireKourinLifeLost(state: GameState, pid: PlayerId, noOwnBurst?: true): void {
    if (state.winner) return
    fireLifeLostTriggers(state, pid, {
        lifeReduced: 1,
        lifeLossCause: { pid, kind: "cost", sourceInst: null },
        ...(noOwnBurst ? { lifeLossByNoOwnBurst: true as const } : {}),
    }, "ownFirst")
}

// 重ねたスピリット（合体ブレイヴ含む）が『煌臨時』を持つか。「したとき」と同じ列に
// 空の項目を並べないための確認（選んでも何も起きない候補を出さない。#1914）
function hasOnKourinTrigger(state: GameState, pid: PlayerId, target: CardInstance): boolean {
    const units = [target, ...bravesOf(state.players[pid], target), ...lentSpiritsOf(state.players[pid], target)]
    return (
        units.some((u) => getCard(u.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onKourin")) ||
        hasGrantedTrigger(state, pid, target, "onKourin")
    )
}

function finishKourinTriggers(
    state: GameState,
    pid: PlayerId,
    targetInstanceId: string,
    fromLife: boolean,
    stackedOnto?: StackedOntoInfo,
    summonedOriginInstanceId?: string,
    noOwnBurst?: true,
    deferTriggers?: true,
): void {
    if (state.winner) return
    const player = state.players[pid]
    const target = findBattler(player, targetInstanceId) ?? findNexus(player, targetInstanceId)
    const summonedOrigin =
        summonedOriginInstanceId !== undefined
            ? (findBattler(player, summonedOriginInstanceId) ?? player.field.combinedBraves.find((b) => b.instanceId === summonedOriginInstanceId))
            : undefined
    const kourinExtraItems = (t: CardInstance) => [
        ...(hasOnKourinTrigger(state, pid, t)
            ? [{
                  key: `kourin:${t.instanceId}`,
                  label: `${player.name}の${getCard(t.cardId).name}`,
                  action: { type: "resolveKourinTriggers" as const, instanceId: t.instanceId, ...(stackedOnto ? { stackedOnto } : {}) },
                  selfInstanceId: t.instanceId,
                  actorPid: pid,
                  first: true as const,
              }]
            : []),
        ...ownKourinStackedHandItems(state, pid, t),
        ...ownKourinStackedHandStackItems(state, pid, t),
        ...(hasTrashKourinReturnTrigger(state, pid, t)
            ? [{
                  key: `kourinTrashReturn:${pid}:${t.instanceId}`,
                  label: `${getCard(t.cardId).name}の《煌臨》に対するトラッシュのカード`,
                  action: { type: "kourinTrashReturnInternal" as const, instanceId: t.instanceId },
                  selfInstanceId: t.instanceId,
                  actorPid: pid,
              }]
            : []),
        ...(instKind(t) === "spirit" || instKind(t) === "ultimate"
            ? opponentBattlerSummonedOrKourinedHandExtraItems(state, opponentOf(pid), instKind(t) === "ultimate" ? "ultimate" : "spirit")
            : []),
        ...opponentKourinedHandItems(state, pid, t),
        ...oracleArrivalItems(state, pid, [t], "summonOrKourin", []),
    ]
    if (summonedOrigin !== undefined) {
        // 煌臨元カードが召喚された場合（BS42-X01。Q6793）：『煌臨時』・「《煌臨》したとき」と、
        // 召喚した煌臨元の『召喚時』・「召喚されたとき」・手札誘発・貸与召喚時を1つの列へまとめ、
        // ターンプレイヤーが解決順を決める
        refreshLevelAsOverrides(state)
        const items: CollectedTrigger[] = []
        const checks: EventBurstCheck[] = []
        if (target) {
            fireFieldEventTriggers(state, pid, "ownKourinStacked", { pid, inst: target }, undefined, undefined, undefined, { kourinCardId: target.cardId }, undefined, kourinExtraItems(target), undefined, undefined, items)
            checks.push({ pid, event: "ownKourinStacked", subject: { pid, cardId: target.cardId } })
        }
        const summoned = collectSummonTriggerItems(state, pid, summonedOrigin, items, { includeGrantedInItems: true })
        if (summoned !== null) checks.push(...summoned.checks)
        resolveInOrder(state, [...items, ...takeCostItems(state)], {
            skip: (i) => i.skip?.() === true,
            resolve: (i) => i.run(),
            frame: (i) => i.frame,
            askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
        })
        if (state.winner) return
        const summonTail: SummonTail | undefined = summoned !== null ? { stage: 0, paidCost: summoned.summoningPaid } : undefined
        const tailFrames: ResumeFrame[] = [
            ...(summonTail !== undefined
                ? [{ kind: "action" as const, selfInstanceId: summonedOrigin.instanceId, actorPid: pid, action: { type: "summonSequence" as const, tail: summonTail } }]
                : []),
            ...(fromLife ? [{ kind: "action" as const, actorPid: pid, action: { type: "kourinLifeLostInternal" as const, ...(noOwnBurst ? { noOwnBurst } : {}) }, selfInstanceId: null }] : []),
        ]
        if (state.pendingChoice) {
            pushResumeFrames(state, [eventBurstsFrame(state, checks), ...tailFrames])
            return
        }
        fireEventBursts(state, checks)
        if (state.winner) return
        if (state.pendingChoice) {
            if (tailFrames.length > 0) pushResumeFrames(state, tailFrames)
            return
        }
        if (summonTail !== undefined) {
            finishSummonSequence(state, pid, summonedOrigin, summonTail)
            if (state.winner) return
        }
        if (!fromLife) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", actorPid: pid, action: { type: "kourinLifeLostInternal", ...(noOwnBurst ? { noOwnBurst } : {}) }, selfInstanceId: null }])
        } else {
            fireKourinLifeLost(state, pid, noOwnBurst)
        }
        return
    }
    if (target) {
        refreshLevelAsOverrides(state)
        // 『煌臨時』と「自分が《煌臨》したとき」は同じ列で、複数あればターンプレイヤーが
        // 順番を決める（Q1115・Q1067）。『煌臨時』は列の1項目として混ぜる（破壊の列と同じ形）。
        // 重ね先は主体（selfOverride）として渡すが効果の対象（targetInstanceId）にはしない
        // （渡すと placeCores 等が重ね先を指定対象として読み、条件に合わないとき無言で
        // 不発になる。BS40-061-2。「重ねるとき」も同じ）
        const holdId = deferTriggers ? heldEffectId(state) : undefined
        if (holdId !== undefined) {
            const items: CollectedTrigger[] = []
            fireFieldEventTriggers(state, pid, "ownKourinStacked", { pid, inst: target }, undefined, undefined, undefined, { kourinCardId: target.cardId }, undefined, kourinExtraItems(target), undefined, undefined, items)
            if (items.length > 0) holdDerived(state, holdId, items)
        } else {
            fireFieldEventTriggers(state, pid, "ownKourinStacked", { pid, inst: target }, undefined, undefined, undefined, { kourinCardId: target.cardId }, undefined, kourinExtraItems(target))
        }
    }
    if (!fromLife || state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", actorPid: pid, action: { type: "kourinLifeLostInternal", ...(noOwnBurst ? { noOwnBurst } : {}) }, selfInstanceId: null }])
    } else {
        fireKourinLifeLost(state, pid, noOwnBurst)
    }
}

function finishKourinAfterSeparate(
    state: GameState,
    pid: PlayerId,
    targetInstanceId: string,
    fromLife: boolean,
    originCardId?: string,
    stackedOnto?: StackedOntoInfo,
    originFreeSummonEffectId?: string,
    noOwnBurst?: true,
    deferTriggers?: true,
): void {
    if (state.winner) return
    const player = state.players[pid]
    const target = findBattler(player, targetInstanceId) ?? findNexus(player, targetInstanceId)
    if (target) {
        refreshLevelAsOverrides(state)
        // 維持コアが足りなければ重ねた時点で消滅になり、煌臨時効果も「《煌臨》したとき」も
        // 発揮しない（KOURIN.md §1。ターンの記録だけは重ねた時点で積んである）。
        // ネクサスへ重ねた場合はネクサスの消滅判定で見る
        const depleted = wouldDeplete(state, pid, target)
        if (depleted && findBattler(player, targetInstanceId)) {
            destroySpirit(state, pid, target.instanceId, "deplete")
        } else if (depleted) {
            checkNexusDeplete(state, pid, target, pid)
        } else {
            // 重ねた直後・『煌臨時』の前に働く煌臨元カード自身の効果（【装填】・BS42-X01 等。Q1115・Q6793・KOURIN.md §7.3）
            resolvePostStackOriginEffects(state, pid, target, originCardId, fromLife, (summonedOriginInstanceId) => {
                finishKourinTriggers(state, pid, targetInstanceId, fromLife, stackedOnto, summonedOriginInstanceId, noOwnBurst, deferTriggers)
            }, stackedOnto, originFreeSummonEffectId, noOwnBurst)
            return
        }
    }
    if (!fromLife || state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", actorPid: pid, action: { type: "kourinLifeLostInternal", ...(noOwnBurst ? { noOwnBurst } : {}) }, selfInstanceId: null }])
    } else {
        fireKourinLifeLost(state, pid, noOwnBurst)
    }
}

// フラッシュ優先権を相手へ渡す（GameEngine.passFlashPriority と同じ。あちらが doKourin を
// 読むので、選択待ちからの再開ではここで同じことをする）
function passFlashAfterKourin(state: GameState, pid: PlayerId): void {
    if (state.battle && state.isFlashTiming) {
        state.priorityPlayer = opponentOf(pid)
        state.flashCount = 0
    }
}

export function doKourin(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    targetInstanceId: string,
    passFlash: (state: GameState, pid: PlayerId) => void,
    from: "hand" | "tegamoto" | "trash" = "hand",
    payLifeToVoid?: true,
    payTargetCore?: true,
): string | null {
    const checked = kourinCheck(state, pid, handIndex, targetInstanceId, from, payLifeToVoid, payTargetCore)
    if (typeof checked === "string") return checked
    if (from === "hand" || from === "tegamoto") {
        const reserveUsed = !payLifeToVoid && !payTargetCore && state.players[pid].soulCore?.zone === "reserve" ? 1 : 0
        const kourinId = from === "hand" ? (state.players[pid].hand[handIndex] ?? "") : (state.players[pid].tegamoto[handIndex] ?? "")
        const useFrom = from === "hand" ? FROM_HAND : tegamotoUseFrom(false, kourinId)
        const kourinUsage = kourinId !== "" && getCard(kourinId).type === "spirit" ? "spiritEffect" : "normal"
        const kourinCoreNeed = !payLifeToVoid && !payTargetCore ? 1 : 0
        const handTaxErr = handCardUseTaxDenial(state, pid, reserveUsed, useFrom, kourinUsage, kourinCoreNeed, { usesSoulCore: !payLifeToVoid && !payTargetCore })
        if (handTaxErr) return handTaxErr
        payHandCardUseTax(state, pid, useFrom, kourinUsage, reserveUsed)
    }
    const kourinCardId =
        from === "tegamoto"
            ? state.players[pid].tegamoto[handIndex]!
            : from === "trash"
              ? state.players[pid].trashCards[handIndex]!
              : state.players[pid].hand[handIndex]!
    const mode: KourinMode =
        from === "hand" && !payLifeToVoid && !payTargetCore
            ? KOURIN_MODE_AS_PRINTED
            : {
                  ...KOURIN_MODE_AS_PRINTED,
                  from,
                  ...(payTargetCore ? { soul: "targetCoreToTrash" as const } : payLifeToVoid ? { soul: "lifeToVoid" as const } : {}),
              }
    const result = doKourinByMode(state, pid, kourinCardId, targetInstanceId, mode, passFlash)
    return result === "failed" ? "煌臨できません" : null
}

// ステップ開始時の《煌臨》（BS43-010。window.timing:"stepStart"）の提示。
// フラッシュでは重ねられず、ステップ開始時の誘発の列（stepTriggers）からだけ呼ばれる。
// 対話では重ねる先を選ぶか断るかを聞き、非対話では最初の候補に重ねる
export function offerKourinStepStart(state: GameState, pid: PlayerId, cardId: string): void {
    if (!state.players[pid].hand.includes(cardId)) return
    const mode: KourinMode = { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "stepStart" }
    const checked = kourinCheckCard(state, pid, cardId, mode)
    if (typeof checked === "string") return
    if (!state.interactiveTargets) {
        doKourinByMode(state, pid, cardId, checked.candidates[0]!.instanceId, mode, () => {})
        return
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: `${getCard(cardId).name}：ステップ開始時に《煌臨》しますか？`,
        candidates: [],
        optional: false,
        action: { type: "kourinStepStartInternal", cardId, candidateIds: checked.candidates.map((c) => c.instanceId) },
        selfInstanceId: null,
        options: [
            ...checked.candidates.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}に重ねる`),
            "煌臨しない",
        ],
    })
}

// その回の重ね方（mode）を引数で受け取る《煌臨》の入口。手札から押す《煌臨》も
// 効果による《煌臨》（BS40-052）もここを通る（KOURIN.md §4.5）。
// 対象・条件確認 → 「《煌臨》で重ねるとき」→ [ソウルコア]を置く → 重ねる、の順（§1）
export function doKourinByMode(
    state: GameState,
    pid: PlayerId,
    kourinCardId: string,
    targetInstanceId: string,
    mode: KourinMode,
    passFlash: (state: GameState, pid: PlayerId) => void,
    skipHandUseNegate?: true,
    deferTriggers?: true,
): "done" | "pending" | "failed" {
    if (!kourinCardInZone(state, pid, kourinCardId, mode)) return "failed"
    const checked = kourinCheckCard(state, pid, kourinCardId, mode, targetInstanceId)
    if (typeof checked === "string") return "failed"

    // G47-26（BS47-X09 Lv1-2）：手札からの《煌臨》は「《煌臨》するとき」効果・ソウルコア移動より前に無効にできる（Q22950・Q22956）
    if ((mode.from === "hand" || mode.from === "tegamoto") && skipHandUseNegate !== true) {
        const res = tryOfferHandUseNegate(state, pid, kourinCardId, {
            kind: "kourin",
            targetInstanceId,
            mode,
            passFlash: state.isFlashTiming,
        }, true, undefined, mode.from)
        if (res === "asked") return "pending"
        if (res === "negated") return "done"
    }

    const target = checked.candidates.find((s) => s.instanceId === targetInstanceId)!
    noteCoverage(checked.effect, "kourin")

    // 「《煌臨》で重ねるとき」は対象・条件確認の後、[ソウルコア]を置く前に解決する
    // （Q1086・Q1058・Q6411。BS40-018-2・030-2・061-2）。選択待ちになったら
    // kourinStackInternal で重ねる手順を再開する（その回の重ね方も一緒に運ぶ）
    fireFieldEventTriggers(state, pid, "ownKourinStacking", { pid, inst: target }, undefined, undefined, undefined, {
        kourinCardId,
        kourinKind: checked.effect.kourinKind !== "normal" && checked.effect.kourinKind !== "super" && checked.effect.kourinKind.type === "god" ? "god" : "normal",
    })
    if (state.winner) return "done"
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            { kind: "action", actorPid: pid, action: { type: "kourinStackInternal", cardId: kourinCardId, targetInstanceId, mode, ...(deferTriggers ? { deferTriggers } : {}) }, selfInstanceId: null },
        ])
        return "pending"
    }
    return stackKourin(state, pid, kourinCardId, targetInstanceId, mode, passFlash, undefined, undefined, deferTriggers)
}

// 重ねるカードが mode.from の場所にあるか
function kourinCardInZone(state: GameState, pid: PlayerId, cardId: string, mode: KourinMode): boolean {
    const player = state.players[pid]
    switch (mode.from) {
        case "hand":
            return player.hand.includes(cardId)
        case "tegamoto":
            return player.tegamoto.includes(cardId)
        case "trash":
            return player.trashCards.includes(cardId)
        case "revealed":
            return state.revealedCards?.pid === pid && state.revealedCards.cardIds.includes(cardId)
        case "burst":
            return player.burst === cardId
        default: {
            const _exhaustive: never = mode.from
            throw new Error(`未知の《煌臨》の出どころ: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

// 重ねるカードを mode.from の場所から取り除く。無ければ false
function takeKourinCardFromZone(state: GameState, pid: PlayerId, cardId: string, mode: KourinMode): boolean {
    const player = state.players[pid]
    const take = (zone: string[]): boolean => {
        const i = zone.indexOf(cardId)
        if (i < 0) return false
        zone.splice(i, 1)
        return true
    }
    switch (mode.from) {
        case "hand": {
            // 手札から使ったので「相手の手札が減ったとき」が働く（BS39-X06 Q6301「相手が手札を使用したときに発揮する」）
            const taken = take(player.hand)
            if (taken) queueHandReduced(state, pid, 1)
            return taken
        }
        case "tegamoto":
            return take(player.tegamoto)
        case "trash":
            return take(player.trashCards)
        case "revealed":
            return state.revealedCards?.pid === pid ? take(state.revealedCards.cardIds) : false
        case "burst": {
            if (player.burst !== cardId) return false
            vacateBurst(player)
            return true
        }
        default: {
            const _exhaustive: never = mode.from
            throw new Error(`未知の《煌臨》の出どころ: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

// F0911-7（CB09-030）：選び終えた追加の煌臨元カードを各領域から取り出し、煌臨元カードIDの配列を返す。
// フィールドから取り出すカードのコアはリザーブへ（leaveField 等の共通処理）、トラッシュからは takeFromTrash を使う
function takeExtraOriginCards(state: GameState, pid: PlayerId, picks: KourinExtraOriginPick[], sourceCardId: string): string[] {
    const player = state.players[pid]
    const added: string[] = []
    // 同じ領域の index がずれないよう、index を持つ領域は降順で取り出す
    const zonePicks = picks
        .filter((p): p is Extract<KourinExtraOriginPick, { zone: "trash" | "hand" | "tegamoto" }> => p.zone !== "field")
        .sort((a, b) => b.index - a.index)
    let handTaken = 0
    for (const p of zonePicks) {
        if (p.zone === "trash") {
            const id = takeFromTrash(state, pid, p.index, { effectOf: pid, sourceCardId })
            if (id !== null) added.push(id)
        } else if (p.zone === "hand") {
            const id = player.hand.splice(p.index, 1)[0]
            if (id !== undefined) {
                added.push(id)
                handTaken++
            }
        } else {
            const id = player.tegamoto.splice(p.index, 1)[0]
            if (id !== undefined) added.push(id)
        }
    }
    if (handTaken > 0) queueHandReduced(state, pid, handTaken)
    for (const p of picks) {
        if (p.zone !== "field") continue
        if (p.fieldKind === "spirit" || p.fieldKind === "ultimate") {
            const inst = findBattler(player, p.instanceId)
            if (!inst) continue
            const subOrigins = takeKourinOrigins(inst)
            if ((inst.braveRefs?.length ?? 0) > 0) {
                detachBravesOnLeave(state, pid, inst, false)
            }
            let soulToReserve = false
            if (!leaveField(state, pid, inst, () => { soulToReserve = true }, true, "reserve")) continue
            if (state.battle && isAttacking(state, inst.instanceId)) clearAttacker(state.battle, inst.instanceId)
            if (state.battle?.blockerInstanceId === inst.instanceId) clearBlockers(state.battle)
            added.push(zoneCardId(inst), ...subOrigins)
            if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
        } else if (p.fieldKind === "nexus") {
            const idx = player.field.nexuses.findIndex((n) => n.instanceId === p.instanceId)
            if (idx < 0) continue
            const inst = player.field.nexuses.splice(idx, 1)[0]!
            trashUnderCards(state, pid, inst)
            const subOrigins = takeKourinOrigins(inst)
            let soulToReserve = false
            soulCoreLeavesField(player, inst, "reserve", () => { soulToReserve = true })
            if (inst.cores > 0) {
                player.reserve += inst.cores
                inst.cores = 0
            }
            added.push(zoneCardId(inst), ...subOrigins)
            if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
        } else {
            const inst = findFieldMagic(player, p.instanceId)
            if (!inst) continue
            if (!takeFieldMagicForKourin(state, pid, inst)) continue
            let soulToReserve = false
            soulCoreLeavesField(player, inst, "reserve", () => { soulToReserve = true })
            if (inst.cores > 0) {
                player.reserve += inst.cores
                inst.cores = 0
            }
            added.push(zoneCardId(inst))
            if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
        }
    }
    return added
}

// [ソウルコア]を置いて重ねる手順。「重ねるとき」の効果で盤面が変わりうるので、
// 重ねるカードが mode.from の場所に残っているか・条件をまだ満たすかをここで確かめ直す。
// 満たさなくなっていたら重ねずに終わる（[ソウルコア]も置かない）
function stackKourin(
    state: GameState,
    pid: PlayerId,
    kourinCardId: string,
    targetInstanceId: string,
    mode: KourinMode,
    passFlash: (state: GameState, pid: PlayerId) => void,
    // 【煌封印】の置き先を聞き終えた再開では聞き直さない。
    // BS43-002 は discardPending（破棄するカードをこれから選ぶ）／
    // discardCardIds（選び終えた破棄カード）の2段で運ぶ。
    // 《神煌臨》（G46-20）は godUseCore（創界神コア払い・創界神/置き先選択）／godUseSoul（ソウルコア払い選択済み）で運ぶ
    soulChoice?:
        | true
        | { discardPending: true }
        | { discardCardIds: string[] }
        | { godUseCore: true; grandwalkerId?: string; destSpiritId?: string }
        | { godUseSoul: true }
        | { superDestSpiritId: string }
        | { fieldMagicCoresCount: number },
    extraOriginsPicked?: KourinExtraOriginPick[],
    deferTriggers?: true,
): "done" | "failed" | "pending" {
    const player = state.players[pid]
    // ownKourinStacking 等の派生効果発火時に flashTaxSettled が消えていても、
    // すでに代価を払い終えた《煌臨》本体の再検査で二重に代価を要求しない
    const prevFlashTaxSettled = state.flashTaxSettled
    state.flashTaxSettled = pid
    let checked: ReturnType<typeof kourinCheckCard> | "重ねるカードが無い"
    try {
        checked = kourinCardInZone(state, pid, kourinCardId, mode)
            ? kourinCheckCard(state, pid, kourinCardId, mode, targetInstanceId)
            : "重ねるカードが無い"
    } finally {
        if (prevFlashTaxSettled === undefined) delete state.flashTaxSettled
        else state.flashTaxSettled = prevFlashTaxSettled
    }
    if (typeof checked === "string") {
        log(state, `${player.name}の${getCard(kourinCardId).name}は《煌臨》できなくなったため、重ねなかった。`)
        passFlash(state, pid)
        return "failed"
    }
    const target = checked.candidates.find((s) => s.instanceId === targetInstanceId)!
    const carryExtra = extraOriginsPicked !== undefined ? { extraOriginsPicked } : {}

    // F0911-7（CB09-030）：下に重ねるカードの枠（名前ごと1枚ずつ）を支払い前に選び終える。
    // 候補が枠に1枚だけなら選ばせない
    const extraOriginsDef = checked.effect.extraOrigins
    if (extraOriginsDef !== undefined && (extraOriginsPicked === undefined || extraOriginsPicked.length < extraOriginsDef.slots.length)) {
        const picked = extraOriginsPicked ?? []
        const slotIndex = picked.length
        const slot = extraOriginsDef.slots[slotIndex]!
        const cands = kourinExtraOriginViableCandidates(
            state,
            pid,
            extraOriginsDef,
            { from: mode.from, cardId: kourinCardId },
            targetInstanceId,
            slotIndex,
            picked,
        )
        if (cands.length === 0) {
            log(state, `${player.name}の${getCard(kourinCardId).name}は下に重ねるカードがそろわないため、重ねなかった。`)
            passFlash(state, pid)
            return "failed"
        }
        if (cands.length === 1 || !state.interactiveTargets) {
            return stackKourin(state, pid, kourinCardId, targetInstanceId, mode, passFlash, soulChoice, [...picked, cands[0]!])
        }
        const zoneLabel = (z: KourinExtraOriginPick["zone"]): string =>
            z === "field" ? "フィールド" : z === "trash" ? "トラッシュ" : z === "hand" ? "手札" : "手元"
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${getCard(kourinCardId).name}：下に重ねる「${slot.nameContains}」を含むカードを選んでください`,
            candidates: [],
            optional: false,
            action: {
                type: "kourinSoulChoiceInternal",
                cardId: kourinCardId,
                targetInstanceId,
                mode,
                extraOriginStage: { slotIndex, candidates: cands, picked },
            },
            selfInstanceId: target.instanceId,
            sourceCardId: kourinCardId,
            effectDefId: checked.effect.id,
            options: cands.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}（${zoneLabel(c.zone)}）`),
            optionCards: cands.map((c) => ({
                cardId: c.cardId,
                zone: c.zone === "field" ? ("field" as const) : c.zone,
                note: zoneLabel(c.zone),
            })),
        })
        return "pending"
    }

    // F3435-11（BSC34-X05・Q12348）：フィールドのマジックカードへ《煌臨》するとき、
    // [ソウルコア]をトラッシュに置く前に自分のリザーブのコア1個以上をそのマジックカードに置く
    if (getCard(target.cardId).type === "magic" && kourinCardFieldMagicGrant(kourinCardId)?.grant.requireReserveCore) {
        if (typeof soulChoice === "object" && "fieldMagicCoresCount" in soulChoice) {
            placeReserveCoresOnFieldMagic(state, pid, target, soulChoice.fieldMagicCoresCount)
        } else if (target.cores === 0) {
            if (player.reserve < 1) {
                log(state, `${player.name}の${getCard(kourinCardId).name}はリザーブのコアが足りないため、重ねなかった。`)
                passFlash(state, pid)
                return "failed"
            }
            if (state.interactiveTargets && player.reserve >= 2) {
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(kourinCardId).name}：フィールドの${getCard(target.cardId).name}に置くリザーブのコア数を選んでください`,
                    candidates: [],
                    optional: false,
                    stepper: true,
                    action: { type: "kourinSoulChoiceInternal", cardId: kourinCardId, targetInstanceId, mode, fieldMagicCores: true, ...carryExtra },
                    selfInstanceId: target.instanceId,
                    sourceCardId: kourinCardId,
                    effectDefId: checked.effect.id,
                    options: Array.from({ length: player.reserve }, (_, i) => `${i + 1}個`),
                })
                return "pending"
            }
            const lv1Cores = getCard(kourinCardId).levels[0]?.cores ?? 1
            const normalInReserve = player.reserve - (player.soulCore?.zone === "reserve" ? 1 : 0)
            const autoCount = normalInReserve > 0 ? Math.min(Math.max(1, lv1Cores), normalInReserve) : 1
            placeReserveCoresOnFieldMagic(state, pid, target, autoCount)
        }
    }

    // BS43-002：選び終えた手札を破棄して、[ソウルコア]をトラッシュに置いたものとして重ねる。
    // 破棄の誘発で選択待ちになったら、破棄済みの扱い（treatAsPlaced）で重ねる手順を再開する
    if (typeof soulChoice === "object" && "discardCardIds" in soulChoice) {
        const discardEffect = kourinSoulByHandDiscardEffect(state, pid, target)
        if (discardEffect) noteCoverage(discardEffect, "kourinSoulByHandDiscard")
        const discarded: string[] = []
        for (const cardId of soulChoice.discardCardIds) {
            const i = player.hand.indexOf(cardId)
            if (i < 0) continue
            player.hand.splice(i, 1)
            player.trashCards.push(cardId)
            discarded.push(cardId)
        }
        if (discarded.length > 0) {
            log(state, `${player.name}は手札「${discarded.map((id) => getCard(id).name).join("、")}」を破棄した。`)
            queueHandReduced(state, pid, discarded.length)
            for (const cardId of discarded) tryFreeSummonOnHandDiscard(state, pid, cardId, getCard(target.cardId).type, pid)
            notifyHandDiscardedByEffect(state, pid, discarded, null, target.instanceId)
        }
        const nextMode: KourinMode = { ...mode, soul: "treatAsPlaced" }
        if (state.pendingChoice) {
            pushResumeFrames(state, [
                { kind: "action", actorPid: pid, action: { type: "kourinStackInternal", cardId: kourinCardId, targetInstanceId, mode: nextMode }, selfInstanceId: null },
            ])
            return "pending"
        }
        return stackKourin(state, pid, kourinCardId, targetInstanceId, nextMode, passFlash, true, extraOriginsPicked)
    }
    if (typeof soulChoice === "object" && "discardPending" in soulChoice) {
        const discardEffect = kourinSoulByHandDiscardEffect(state, pid, target)
        const count = discardEffect?.discardCount ?? 1
        const candidates = [...player.hand]
        if (mode.from === "hand") {
            const i = candidates.indexOf(kourinCardId)
            if (i >= 0) candidates.splice(i, 1)
        }
        if (candidates.length <= count || !state.interactiveTargets) {
            return stackKourin(state, pid, kourinCardId, targetInstanceId, mode, passFlash, { discardCardIds: candidates.slice(0, count) }, extraOriginsPicked)
        }
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${getCard(target.cardId).name}：破棄する手札を選んでください`,
            candidates: [],
            optional: false,
            action: { type: "kourinSoulChoiceInternal", cardId: kourinCardId, targetInstanceId, mode, discardCandidates: candidates, ...carryExtra },
            selfInstanceId: target.instanceId,
            options: candidates.map((id, i) => `${i + 1}. ${getCard(id).name}`),
            optionCards: candidates.map((cardId) => ({ cardId, zone: "hand" as const })),
        })
        return "pending"
    }

    // G46-20：《神煌臨》の支払い選択（重ねる先 → 支払い方 → 創界神ネクサス → コアを置くスピリット。1つしか無い段は飛ばす）。
    // 「《神煌臨》するとき」（ownKourinStacking）は doKourinByMode でこの関数に入る前に解決済み（Q12283）
    let paidByGodCore = false
    if (checked.effect.kourinKind !== "normal" && checked.effect.kourinKind !== "super" && mode.soul === "asPrinted") {
        const coreTo = checked.effect.kourinKind.coreTo
        const nexusNameContains = checked.effect.kourinKind.type === "kuroto" ? checked.effect.kourinKind.nexusNameContains : undefined
        const kourinLabel = checked.effect.kourinKind.type === "kuroto" ? "《檀黎斗神煌臨》" : "《神煌臨》"
        if (typeof soulChoice === "object" && "godUseCore" in soulChoice) {
            const godSources = godKourinSourceGrandwalkers(state, pid, nexusNameContains)
            if (godSources.length === 0) {
                log(state, `${player.name}の${getCard(kourinCardId).name}は創界神ネクサスのコアを置けなくなったため、重ねなかった。`)
                passFlash(state, pid)
                return "failed"
            }
            const gw =
                soulChoice.grandwalkerId !== undefined
                    ? godSources.find((g) => g.instanceId === soulChoice.grandwalkerId)
                    : godSources.length === 1 || !state.interactiveTargets
                      ? godSources[0]
                      : undefined
            if (gw === undefined) {
                suspend(state, {
                    pid,
                    kind: "target",
                    prompt: `${getCard(kourinCardId).name}：コア1個を使う創界神ネクサスを選んでください`,
                    candidates: godSources.map((g) => g.instanceId),
                    optional: false,
                    action: { type: "kourinSoulChoiceInternal", cardId: kourinCardId, targetInstanceId, mode, godStage: "pickGrandwalker", ...carryExtra },
                    selfInstanceId: target.instanceId,
                    sourceCardId: kourinCardId,
                    effectDefId: checked.effect.id,
                })
                return "pending"
            }
            const godDests = godKourinDestSpirits(state, pid, kourinCardId, coreTo)
            if (godDests.length === 0) {
                log(state, `${player.name}の${getCard(kourinCardId).name}はコアを置くスピリットがいなくなったため、重ねなかった。`)
                passFlash(state, pid)
                return "failed"
            }
            const dest =
                soulChoice.destSpiritId !== undefined
                    ? godDests.find((d) => d.inst.instanceId === soulChoice.destSpiritId)
                    : godDests.length === 1
                      ? godDests[0]
                      : !state.interactiveTargets
                        ? (godDests.find((d) => d.inst.instanceId === target.instanceId) ?? godDests[0])
                        : undefined
            if (dest === undefined) {
                suspend(state, {
                    pid,
                    kind: "target",
                    prompt: `${getCard(kourinCardId).name}：コア1個を置くスピリットを選んでください`,
                    candidates: godDests.map((d) => d.inst.instanceId),
                    optional: false,
                    action: {
                        type: "kourinSoulChoiceInternal",
                        cardId: kourinCardId,
                        targetInstanceId,
                        mode,
                        godStage: "pickDestSpirit",
                        godGrandwalkerId: gw.instanceId,
                        ...carryExtra,
                    },
                    selfInstanceId: target.instanceId,
                    sourceCardId: kourinCardId,
                    effectDefId: checked.effect.id,
                })
                return "pending"
            }
            takeCoresFromGrandwalker(state, pid, gw, 1, "ownSpirit", pid, dest.inst, getCard(kourinCardId).name, {
                srcType: getCard(kourinCardId).type,
                destOwner: dest.pid,
            })
            paidByGodCore = true
        } else if (soulChoice === undefined) {
            const soulCoreKourinBanned = timedPlayerRules(state, pid).some((r) => r.type === "forbidSoulCoreKourin")
            const place = player.soulCore?.zone === "instance" ? "field" : player.soulCore?.zone
            const canSoulBase = !soulCoreKourinBanned && place !== undefined && judgeKourinSoul(place, checked.effect.soul).ok && !(checked.effect.soul === "trash" && soulCoreToTrashBlocked(state, pid))
            const canGod = godKourinSourceGrandwalkers(state, pid, nexusNameContains).length > 0 && godKourinDestSpirits(state, pid, kourinCardId, coreTo).length > 0
            if (canGod && !canSoulBase) {
                return stackKourin(state, pid, kourinCardId, targetInstanceId, mode, passFlash, { godUseCore: true }, extraOriginsPicked)
            }
            if (canGod && canSoulBase && state.interactiveTargets) {
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(kourinCardId).name}：${kourinLabel}の支払い方を選んでください`,
                    candidates: [],
                    optional: false,
                    action: { type: "kourinSoulChoiceInternal", cardId: kourinCardId, targetInstanceId, mode, godStage: "payMethod", ...carryExtra },
                    selfInstanceId: target.instanceId,
                    sourceCardId: kourinCardId,
                    effectDefId: checked.effect.id,
                    options: ["ソウルコアをトラッシュに置く", "創界神ネクサスのコア1個をスピリットに置く"],
                })
                return "pending"
            }
        }
    }

    // G51-24：《超煌臨》の[ソウルコア]置き先スピリット選択（自分のリザーブ/トラッシュの[ソウルコア]を条件に合う自分のスピリット1体に置く）。
    // 候補が1体だけ、または非対話のときは選ばせずに置く（対象スピリット自身が候補に含まれるならそれを優先）
    let superDestSpirit: CardInstance | undefined
    if (checked.effect.kourinKind === "super") {
        const superDests = superKourinSoulDestSpirits(state, pid, checked.effect.soul.toOwnSpirit)
        if (superDests.length === 0) {
            log(state, `${player.name}の${getCard(kourinCardId).name}は[ソウルコア]を置くスピリットがいなくなったため、重ねなかった。`)
            passFlash(state, pid)
            return "failed"
        }
        const pickedId = typeof soulChoice === "object" && "superDestSpiritId" in soulChoice ? soulChoice.superDestSpiritId : undefined
        const dest =
            pickedId !== undefined
                ? superDests.find((s) => s.instanceId === pickedId)
                : superDests.length === 1
                  ? superDests[0]
                  : !state.interactiveTargets
                    ? (superDests.find((s) => s.instanceId === target.instanceId) ?? superDests[0])
                    : undefined
        if (dest === undefined) {
            suspend(state, {
                pid,
                kind: "target",
                prompt: `${getCard(kourinCardId).name}：[ソウルコア]を置く自分のスピリットを選んでください`,
                candidates: superDests.map((s) => s.instanceId),
                optional: false,
                action: {
                    type: "kourinSoulChoiceInternal",
                    cardId: kourinCardId,
                    targetInstanceId,
                    mode,
                    superStage: "pickDestSpirit",
                    ...carryExtra,
                },
                selfInstanceId: target.instanceId,
                sourceCardId: kourinCardId,
                effectDefId: checked.effect.id,
            })
            return "pending"
        }
        superDestSpirit = dest
    }

    // soulWhen（SD41-007-2）と【煌封印】（F5。KOURIN.md §6）：
    // 印刷が「トラッシュに置くことで」のとき、soulWhen に合う重ね先なら[ソウルコア]を置かずに重ねるか選べる。
    // 非対話時は置かずに重ねる。トラッシュに置けない状態（すでにトラッシュにある等）なら聞かずに置かない扱い。
    // 【煌封印】はライフに置ける場所に[ソウルコア]があり《封印》が禁止されていないときだけ置き先を聞く
    if (
        !paidByGodCore &&
        soulChoice !== true &&
        mode.soul === "asPrinted" &&
        checked.effect.soul === "trash"
    ) {
        const place = player.soulCore?.zone === "instance" ? "field" : player.soulCore?.zone
        const soulEffect = kourinSoulToLifeEffect(state, pid, target)
        const canTrash = place !== undefined && judgeKourinSoul(place, "trash").ok && canMoveKourinSoulFromField(state, pid, "trash") && !soulCoreToTrashBlocked(state, pid)
        const canLife =
            soulEffect !== null &&
            place !== undefined &&
            judgeKourinSoul(place, "life").ok &&
            fuuinDenial(state, pid) === null
        const soulCoreKourinBanned = timedPlayerRules(state, pid).some((r) => r.type === "forbidSoulCoreKourin")
        const soulWhenDef = checked.effect.soulWhen
        const soulWhenMatch =
            soulWhenDef !== undefined &&
            soulWhenApplicable(state, pid, checked.effect, mode, target) &&
            place !== undefined &&
            judgeKourinSoul(place, soulWhenDef.soul).ok &&
            (!soulCoreKourinBanned || soulWhenDef.soul === "treatAsPlaced")
        const onlyBySoulWhen =
            soulWhenMatch &&
            soulWhenDef!.ignoreCondition === true &&
            !canKourinOnto(state, pid, kourinCardId, checked.effect, mode, target, { skipSoulWhenIgnoreCondition: true })
        const discardEffect = kourinSoulByHandDiscardEffect(state, pid, target)
        const handAvailable = player.hand.length - (mode.from === "hand" ? 1 : 0)
        const canDiscard =
            discardEffect !== null &&
            handAvailable >= discardEffect.discardCount &&
            place !== undefined &&
            judgeKourinSoul(place, "treatAsPlaced").ok
        const discardLabel = discardEffect ? `手札${discardEffect.discardCount}枚を破棄して置いたものとして扱う` : ""

        if (soulWhenMatch && soulWhenDef !== undefined) {
            if (onlyBySoulWhen || !state.interactiveTargets || (!canTrash && !canLife)) {
                return stackKourin(state, pid, kourinCardId, targetInstanceId, { ...mode, soul: soulWhenDef.soul }, passFlash, true, extraOriginsPicked)
            }
            if (canLife && soulEffect !== null) noteCoverage(soulEffect, "kourinSoulToLife")
            const swLabel = soulWhenDef.soul === "treatAsPlaced" ? "トラッシュに置いたものとして重ねる" : "トラッシュに置かない"
            const options = [
                swLabel,
                ...(canTrash ? ["トラッシュに置く"] : []),
                ...(canLife ? ["ライフに置く"] : []),
                ...(canDiscard ? [discardLabel] : []),
            ]
            suspend(state, {
                pid,
                kind: "option",
                prompt: `${getCard(kourinCardId).name}：[ソウルコア]をトラッシュに置きますか？`,
                candidates: [],
                optional: false,
                action: { type: "kourinSoulChoiceInternal", cardId: kourinCardId, targetInstanceId, mode, ...carryExtra },
                selfInstanceId: target.instanceId,
                sourceCardId: kourinCardId,
                effectDefId: checked.effect.id,
                options,
            })
            return "pending"
        }

        if (canDiscard && discardEffect !== null) {
            if (!state.interactiveTargets) {
                // 非対話では通常どおり置けるなら置き、置けないときだけ手札を破棄する
                if (!canTrash && !canLife) {
                    return stackKourin(state, pid, kourinCardId, targetInstanceId, mode, passFlash, { discardPending: true }, extraOriginsPicked)
                }
            } else if (!canTrash && !canLife) {
                return stackKourin(state, pid, kourinCardId, targetInstanceId, mode, passFlash, { discardPending: true }, extraOriginsPicked)
            } else {
                if (canLife && soulEffect !== null) noteCoverage(soulEffect, "kourinSoulToLife")
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(kourinCardId).name}：[ソウルコア]の扱いを選んでください`,
                    candidates: [],
                    optional: false,
                    action: { type: "kourinSoulChoiceInternal", cardId: kourinCardId, targetInstanceId, mode, ...carryExtra },
                    selfInstanceId: target.instanceId,
                    sourceCardId: kourinCardId,
                    effectDefId: checked.effect.id,
                    options: [
                        ...(canTrash ? ["トラッシュに置く"] : []),
                        ...(canLife ? ["ライフに置く"] : []),
                        discardLabel,
                    ],
                })
                return "pending"
            }
        }

        if (!canTrash && canLife && soulEffect !== null) {
            // トラッシュに置けない間（opponentNoSoulCoreToTrash 等）はライフ行きだけが残るので聞かずにそちらで重ねる
            noteCoverage(soulEffect, "kourinSoulToLife")
            return stackKourin(state, pid, kourinCardId, targetInstanceId, { ...mode, soul: "life" }, passFlash, true, extraOriginsPicked)
        }
        if (state.interactiveTargets && canLife && soulEffect !== null) {
            noteCoverage(soulEffect, "kourinSoulToLife")
            suspend(state, {
                pid,
                kind: "option",
                prompt: `【煌封印】${getCard(target.cardId).name}：[ソウルコア]の置き先を選んでください`,
                candidates: [],
                optional: false,
                action: { type: "kourinSoulChoiceInternal", cardId: kourinCardId, targetInstanceId, mode, ...carryExtra },
                selfInstanceId: target.instanceId,
                options: ["トラッシュに置く", "ライフに置く"],
            })
            return "pending"
        }
    }

    // 1. [ソウルコア]を置く（Q1067：条件確認のあと、重ねる前）。
    // 置き先は §4.1 の表の判定（checked.soulMoveTo）。置かずに／置いたものとして／創界神コア払い（《神煌臨》）／ライフ1ボイド払い（F1012-16）／煌臨元通常コア払い（F0911-2）では動かさない
    const effectiveSoulMoveTo = paidByGodCore ? null : checked.soulMoveTo
    const payLifeToVoid = !paidByGodCore && mode.soul === "lifeToVoid"
    const payTargetCore = !paidByGodCore && mode.soul === "targetCoreToTrash"
    const noOwnBurst: true | undefined = payLifeToVoid && checked.effect.altPayLifeToVoid?.noOwnBurst ? true : undefined
    // F0911-7（CB09-030）：下に重ねるカードは支払いより先に抜く。[ソウルコア]だけが載ったスピリットを下に重ねるとき、
    // 先に払うとそのスピリットが消滅して重ねる枚数が足りなくなるため。抜いた時点で[ソウルコア]はリザーブに移り、そこから払う
    const addedExtraOrigins = extraOriginsPicked && extraOriginsPicked.length > 0 ? takeExtraOriginCards(state, pid, extraOriginsPicked, kourinCardId) : []
    const soulBefore = player.soulCore
    const fromLife = payLifeToVoid || (effectiveSoulMoveTo !== null && soulBefore?.zone === "life")
    const fromInst =
        effectiveSoulMoveTo !== null && soulBefore?.zone === "instance"
            ? (findBattler(player, soulBefore.instanceId) ?? player.field.nexuses.find((n) => n.instanceId === soulBefore.instanceId) ?? findFieldMagic(player, soulBefore.instanceId))
            : undefined
    if (payLifeToVoid) {
        takeLifeCores(state, pid, 1, "void")
        log(state, `${player.name}は${getCard(kourinCardId).name}の効果でライフのコア1個をボイドに置いた。`)
    } else if (payTargetCore) {
        for (const g of ownAllNormalCorePayGrants(state, pid, kourinCardId)) noteCoverage(g, "kourinOntoGrant")
        target.cores -= 1
        player.trashCores += 1
        log(state, `${player.name}は[ソウルコア]のかわりに${getCard(target.cardId).name}のコア1個をトラッシュに置いた。`)
    } else if (effectiveSoulMoveTo === "life") {
        // 【煌封印】でライフに置いたら《封印》として扱う（Q992。§6 の共通関数）。
        // 主体は重ねる先。消滅判定は重ねた後のカードで見る（keepInstanceId）
        applyFuuin(
            state,
            pid,
            target,
            `${getCard(target.cardId).name}【煌封印】`,
            (a) => resolveAction(state, pid, target, a),
            undefined,
            target.instanceId,
        )
    } else if (effectiveSoulMoveTo === "spirit") {
        if (superDestSpirit !== undefined) {
            moveSoulCoreWithTrigger(state, pid, { zone: "instance", instanceId: superDestSpirit.instanceId }, { by: "effect", effectPid: pid }, fromInst)
        }
    } else if (effectiveSoulMoveTo !== null) {
        moveSoulCoreWithTrigger(state, pid, { zone: effectiveSoulMoveTo }, { by: "effect", effectPid: pid }, fromInst)
    }
    if (fromLife) {
        recordLifeLoss(state, pid, 1, null, "cost")
        if (settleLifeZero(state, pid) === "lost") return "done"
    } else if (fromInst && fromInst.instanceId !== target.instanceId) {
        // 煌臨先と別の個体から[ソウルコア]を払って維持コア割れになった場合はここで消滅させる
        if (findBattler(player, fromInst.instanceId) && wouldDeplete(state, pid, fromInst)) {
            destroySpirit(state, pid, fromInst.instanceId, "deplete")
        } else {
            checkNexusDeplete(state, pid, fromInst, pid)
        }
    }

    // 重ねる直前の重ね先の種類・系統（付与含む）・名前を捕捉する（IfCond.stackedOnto。
    // 【装填】で煌臨元から抜けた後も「ブレイヴに《煌臨》していた」は変わらないので、
    // 煌臨元カードを数えて代用せず、ここで捕捉した情報を誘発の引数で運ぶ）
    const stackedOnto: StackedOntoInfo = {
        kind: getCard(target.cardId).type,
        cardId: target.cardId,
        families: grantedFamilies(state, pid, target),
        teams: instTeams(state, pid, target),
        names: [target.nameReplacedContinuous ?? getCard(target.cardId).name, ...(target.namesAsContinuous ?? [])],
        colors: instColors(target),
        cost: instBaseCost(target),
        kourin: instIsKourin(target),
    }
    // 重ねる直前のLv・アタック中・ステップ・重ねるカード条件で kourinOriginFreeSummon（BS42-X01-2・BS45-030-3）の成立を捕捉する
    const preStackLevel = currentLevel(target).level
    const originFreeSummonEffectId = getCard(target.cardId).effects.find(
        (e) =>
            e.kind === "kourinOriginFreeSummon" &&
            entryActive(state, pid, target, e, preStackLevel) &&
            (e.whileSelfAttacking !== true || isAttacking(state, target.instanceId)) &&
            (e.phaseTurn === undefined ||
                (state.phase === e.phaseTurn.phase &&
                    (e.phaseTurn.turn === "both" || (e.phaseTurn.turn === "own" ? pid === state.turnPlayer : pid !== state.turnPlayer)))) &&
            (e.stackedPick === undefined || matchesPick(kourinCardId, e.stackedPick, undefined, target.cardId, state, pid)),
    )?.id

    // 2. カードを差し替え（同じ instanceId を維持）
    takeKourinCardFromZone(state, pid, kourinCardId, mode)
    const scope = currentRecordScope(state)
    const oldCardId = target.cardId
    const originCardId = target.faceDownCardId ?? zoneCardId(target)
    target.kourinOrigins = [originCardId, ...addedExtraOrigins, ...(target.kourinOrigins ?? [])]
    delete target.faceDownCardId
    target.cardId = kourinCardId
    relocateKourinTarget(state, pid, target)
    // 効果による《煌臨》の続き（「この効果で《煌臨》したとき」BS41-045）が if{last} で読めるよう記録する
    recordMoved(state, [kourinCardId], scope)
    // ターンの記録は重ねた時点で積む（維持コア不足で消滅しても「《煌臨》した」ことは起きている。
    // BS40-069-1・077-2。消え方は summonsThisTurn と同じくターンの始め）
    const kourins = state.kourinsThisTurn ?? (state.kourinsThisTurn = {})
    const mine = kourins[pid] ?? []
    mine.push({ cardId: kourinCardId })
    kourins[pid] = mine
    clearOldCardFields(target, oldCardId)
    clearCardSwapTimedEffects(state, target.instanceId)
    log(state, `${player.name}は${getCard(oldCardId).name}に${getCard(kourinCardId).name}を《煌臨》した。`)
    const kourinFrom: "hand" | "tegamoto" | "trash" | "other" =
        mode.from === "hand" || mode.from === "tegamoto" || mode.from === "trash" ? mode.from : "other"
    emitEvent(state, { type: "kourin", pid, cardId: kourinCardId, cardName: getCard(kourinCardId).name, ontoCardId: oldCardId, instanceId: target.instanceId, from: kourinFrom })
    refreshLevelAsOverrides(state)

    // 3. 合体条件・合体数上限の見直し（Q1034・Q1035・Q1045）
    separateBravesLostCondition(state)
    separateBravesOverLimit(state)

    // 4. 維持コア確認 → 消滅でなければ煌臨元の直後効果（【装填】・BS42-X01 等）→ onKourin → ライフ減少後（Q1048）
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "action",
                actorPid: pid,
                action: {
                    type: "kourinAfterSeparateInternal",
                    targetInstanceId: target.instanceId,
                    fromLife,
                    ...(noOwnBurst ? { noOwnBurst } : {}),
                    originCardId,
                    stackedOnto,
                    ...(originFreeSummonEffectId !== undefined ? { originFreeSummonEffectId } : {}),
                    ...(deferTriggers ? { deferTriggers } : {}),
                },
                selfInstanceId: null,
            },
        ])
    } else {
        finishKourinAfterSeparate(state, pid, target.instanceId, fromLife, originCardId, stackedOnto, originFreeSummonEffectId, noOwnBurst, deferTriggers)
    }

    passFlash(state, pid)
    return "done"
}

// 重ねたあとの個体を、新しいカードの種類の置き場へ移す（ネクサス・場のマジックへ重ねたスピリットは
// スピリットの置き場へ。種類が同じなら何もしない）
function relocateKourinTarget(state: GameState, pid: PlayerId, target: CardInstance): void {
    const field = state.players[pid].field
    const type = getCard(target.cardId).type
    const dest = type === "ultimate" ? field.ultimates : type === "nexus" ? field.nexuses : field.spirits
    if (takeFieldMagicForKourin(state, pid, target)) {
        dest.push(target)
        return
    }
    const pools = [field.spirits, field.ultimates, field.nexuses]
    const current = pools.find((pool) => pool.includes(target))
    if (!current || current === dest) return
    current.splice(current.indexOf(target), 1)
    dest.push(target)
}


// 煌臨元カードを動かす器（N1）の解決。pay の cost・reviveOnDestroy.cost・通常の効果で共有する。
// 1枚ずつ動かし、選択が要る間は moveKourinOriginInternal で再開する（revive は候補を先に聞いて
// preselectedKey で渡す）。全部なくなれば【煌臨中】でなくなる（Q1041。refreshLevelAsOverrides が
// whileKourin のゲートを読み直す）。コストで最後の1枚を動かしたあとの「そうしたとき」の続きは、
// 【煌臨中】の効果でも発揮する（払う時点で発揮が成立している。CONFIRMED_RULES「することで」）
export interface MoveKourinOriginParams {
    state: GameState
    owner: PlayerId
    self: CardInstance | null
    eventTargetId: string | undefined
    action: MoveKourinOriginFromOriginAction
    sourceName: string
    srcType: CardType | undefined
    srcInstanceId: string | undefined
    // 選択の答え（候補キー）。undefined＝まだ選んでいない／skip＝選び終わり（any・upTo）
    chosenKey?: string | "skip" | undefined
    preselectedKey?: string | undefined
    doneCount?: number
    movedCardIds?: string[]
    countAsAnswer?: number | undefined
    asCost?: true | undefined
    summon?: { hostInstanceId: string; cardId: string; braveChoice?: "asked" | "spirit" | { hostId: string }; costPaid?: true } & SummonExtraCostAnswer | undefined
    costAnswerIndex?: number | undefined // 召喚の追加コストで選んだカードの番号
    braveAnswerId?: string
    placeCores?: number | undefined
    placeSoulCore?: true | undefined
    paidWithSoulCore?: true | undefined
    // reviveOnDestroy.cost 用：選択が要るなら聞かずに "pending" を返し、候補を返す
    askExternally?: true
}

export function kourinOriginMoveCandidates(params: MoveKourinOriginParams): KourinOriginCandidate[] {
    const candidates = kourinOriginPositioned(
        params.state, params.owner, params.self, params.eventTargetId,
        params.action.source, params.action.dest, params.srcType, params.srcInstanceId,
    )
    const dest = params.action.dest
    if (dest.to !== "summonFree" && dest.to !== "summon") return candidates
    const paid = dest.to === "summon" && isEffectPayPaid(dest.pay)
    const srcColors = params.self ? instColors(params.self) : []
    // 召喚できない・支払えないカードを選ばせると、選んだあとで不発になる
    return candidates.filter(
        (c) =>
            summonDenial(params.state, { pid: params.owner, cardId: c.cardId, from: "kourinOrigin", cause: "effect", ...(paid ? { paid: true as const } : {}) }) === null &&
            (dest.to !== "summon" || canPayKourinOriginSummon(params.state, params.owner, c.cardId, dest.pay, srcColors)),
    )
}

function candidateKey(c: KourinOriginCandidate): string {
    return `${c.hostInstanceId}:${c.index}:${c.cardId}`
}

export function applyMoveKourinOrigin(params: MoveKourinOriginParams): { status: "done" | "pending" | "failed"; candidates?: KourinOriginCandidate[] } {
    const { state, owner, self, action, sourceName } = params
    const count = action.source.count
    const done = params.doneCount ?? 0
    const moved = params.movedCardIds ?? []
    const isCost = params.asCost === true || action.asCost === true
    const need = count.kind === "exact" ? count.count - done : count.kind === "upTo" ? count.count - done : Number.POSITIVE_INFINITY
    const finishMoved = (status: "done" | "failed"): { status: "done" | "pending" | "failed" } => {
        recordMoved(state, moved)
        if (action.dest.to === "deckBottom" && moved.length > 0) {
            const names = moved.map((id) => getCard(id).name).join("・")
            log(state, `${sourceName}：${state.players[owner].name}は煌臨元カード${names}をデッキの下に戻した。`)
            returnCardsToDeckWithOrder(state, owner, owner, moved, false)
            if (state.pendingChoice) return { status: "pending" }
        }
        return { status }
    }
    if (need <= 0) {
        return finishMoved("done")
    }
    if (params.chosenKey === "skip") {
        // 好きなだけ／N枚まで：選び終わり。1枚も動かしていなければ不発として扱う（pay の成立判定と揃える）
        return finishMoved(done > 0 ? "done" : "failed")
    }
    // 召喚の途中（合体先・置くコアの選択待ち）からの再開
    if (params.summon !== undefined) {
        const braveChoice = params.summon.braveChoice === "asked"
            ? resolveAskedBraveCombineChoice(state, owner, params.summon.cardId, params.braveAnswerId)
            : params.summon.braveChoice
        const result = summonFreeFromKourinOrigin(
            state, owner, sourceName, params.summon.hostInstanceId, params.summon.cardId,
            {
                ...(braveChoice !== undefined ? { braveChoice } : {}),
                ...(params.placeCores !== undefined ? { placeCores: params.placeCores } : {}),
                ...(params.placeSoulCore !== undefined ? { placeSoulCore: params.placeSoulCore } : {}),
                ...(params.paidWithSoulCore !== undefined ? { paidWithSoulCore: params.paidWithSoulCore } : {}),
                ...(params.summon.costPaid ? { costPaid: true as const } : {}),
                ...(action.dest.to === "summon" ? { pay: action.dest.pay } : {}),
                ...((action.dest.to === "summonFree" || action.dest.to === "summon") && action.dest.exhausted ? { exhausted: true } : {}),
                ...((action.dest.to === "summonFree" || action.dest.to === "summon") && action.dest.skipOnSummon ? { skipOnSummon: true as const } : {}),
                effectSourceColors: self ? instColors(self) : [],
                extraCost: settleSummonExtraCostAnswer<SummonExtraCostAnswer>(params.summon, params.costAnswerIndex),
            },
            (progress) => ({
                type: "moveKourinOriginInternal" as const,
                action,
                ...(params.eventTargetId !== undefined ? { eventTargetId: params.eventTargetId } : {}),
                doneCount: done,
                movedCardIds: moved,
                summon: {
                    hostInstanceId: params.summon!.hostInstanceId,
                    cardId: params.summon!.cardId,
                    ...(progress.braveChoice !== undefined ? { braveChoice: progress.braveChoice } : {}),
                    ...(progress.costPaid ? { costPaid: true as const } : {}),
                    ...progress.extraCost,
                },
            }),
        )
        if (result === "pending") return { status: "pending" }
        if (result === "failed") {
            recordMoved(state, moved)
            return { status: "failed" }
        }
        return applyMoveKourinOrigin({ ...params, summon: undefined, costAnswerIndex: undefined, chosenKey: undefined, doneCount: done + 1, movedCardIds: [...moved, params.summon.cardId], placeCores: undefined, placeSoulCore: undefined })
    }
    const candidates = kourinOriginMoveCandidates(params)
    if (candidates.length === 0) {
        if (count.kind === "all" && done > 0) return finishMoved("done")
        if (count.kind === "any" || count.kind === "upTo") return finishMoved(done > 0 ? "done" : "failed")
        recordMoved(state, moved)
        log(state, `${sourceName}：煌臨元カードが足りなかった。`)
        return { status: "failed" }
    }
    if (count.kind === "exact" && done === 0 && candidates.length < count.count) {
        recordMoved(state, [])
        log(state, `${sourceName}：煌臨元カードが足りなかった。`)
        return { status: "failed" }
    }
    // 選ぶのは持ち主。候補が1通りしか無いとき（残り枚数と候補数が同じ・位置指定・非対話）は聞かない
    const mustChoose =
        action.source.position === "choose" &&
        state.interactiveTargets &&
        params.preselectedKey === undefined &&
        params.chosenKey === undefined &&
        (count.kind === "any" || count.kind === "upTo" || candidates.length > need)
    if (mustChoose) {
        if (params.askExternally) return { status: "pending", candidates }
        const chooser = action.source.host === "anyField" ? owner : candidates[0]!.hostOwnerPid
        const hostNote = (c: KourinOriginCandidate): string =>
            action.source.host === "anyField" && c.hostOwnerPid !== owner
                ? `相手の${getCard(c.hostCardId).name}の下`
                : `${getCard(c.hostCardId).name}の下`
        const internal = {
            type: "moveKourinOriginInternal" as const,
            action,
            ...(params.eventTargetId !== undefined ? { eventTargetId: params.eventTargetId } : {}),
            candidateKeys: candidates.map(candidateKey),
            doneCount: done,
            movedCardIds: moved,
        }
        suspend(state, {
            pid: chooser,
            kind: "option",
            prompt: `${sourceName}：${destVerb(action.dest.to)}煌臨元カードを選んでください`,
            candidates: [],
            options: candidates.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}（${hostNote(c)}）`),
            optionCards: candidates.map((c) => ({ cardId: c.cardId, zone: "kourinOrigin" as const, note: hostNote(c) })),
            optional: count.kind === "any" || count.kind === "upTo",
            ...(count.kind === "any" || count.kind === "upTo" ? { resolveOnSkip: true as const, skipLabel: "これで決める" } : {}),
            action: internal,
            selfInstanceId: self ? self.instanceId : null,
            ...(chooser !== owner ? { actorPid: owner } : {}),
        })
        return { status: "pending" }
    }
    const chosen =
        params.preselectedKey !== undefined
            ? candidates.find((c) => candidateKey(c) === params.preselectedKey)
            : params.chosenKey !== undefined
              ? candidates.find((c) => candidateKey(c) === params.chosenKey)
              : candidates[0]
    if (!chosen) {
        recordMoved(state, moved)
        return { status: "failed" }
    }
    const hostOwner = state.players[chosen.hostOwnerPid]
    const host = battlers(hostOwner).find((s) => s.instanceId === chosen.hostInstanceId)
    if (!host || host.kourinOrigins?.[chosen.index] !== chosen.cardId) {
        recordMoved(state, moved)
        return { status: "failed" }
    }
    if (action.dest.to === "summonFree" || action.dest.to === "summon") {
        return applyMoveKourinOrigin({
            ...params,
            chosenKey: undefined,
            preselectedKey: undefined,
            summon: { hostInstanceId: chosen.hostInstanceId, cardId: chosen.cardId },
        })
    }
    // 破棄される前に「N枚分として扱う」効果（N2・BS40-XX01-1。Q6459）を確認する
    let multiplier = 1
    if (action.dest.to === "trash") {
        const countAsEffect = findKourinOriginCountAsEffect(host, chosen.cardId, self, params.srcType, isCost)
        if (countAsEffect !== undefined) {
            if (countAsEffect.optional && state.interactiveTargets && params.countAsAnswer === undefined) {
                const chooser = chosen.hostOwnerPid
                const internal = {
                    type: "moveKourinOriginInternal" as const,
                    action,
                    ...(params.eventTargetId !== undefined ? { eventTargetId: params.eventTargetId } : {}),
                    doneCount: done,
                    movedCardIds: moved,
                    pendingCountAs: { key: candidateKey(chosen), countAs: countAsEffect.countAs },
                }
                suspend(state, {
                    pid: chooser,
                    kind: "option",
                    prompt: `${getCard(chosen.cardId).name}を${countAsEffect.countAs}枚分として扱いますか？`,
                    candidates: [],
                    options: [`${countAsEffect.countAs}枚分として扱う`, "1枚分として扱う"],
                    optional: false,
                    action: internal,
                    selfInstanceId: self ? self.instanceId : null,
                    ...(chooser !== owner ? { actorPid: owner } : {}),
                })
                return { status: "pending" }
            }
            multiplier = params.countAsAnswer ?? countAsEffect.countAs
            if (multiplier > 1) {
                noteCoverage(countAsEffect, "kourinOriginEffect")
                log(state, `${getCard(chosen.cardId).name}を${multiplier}枚分として扱った。`)
            }
        }
    }
    // 下から抜く
    const origins = host.kourinOrigins!
    origins.splice(chosen.index, 1)
    if (origins.length === 0) delete host.kourinOrigins
    if (action.dest.to === "trash") {
        hostOwner.trashCards.push(chosen.cardId)
        notifyTrashGained(state, chosen.hostOwnerPid, [chosen.cardId])
        log(state, `${sourceName}：${hostOwner.name}は煌臨元カード${getCard(chosen.cardId).name}を破棄した。`)
        notifyKourinOriginDiscarded(state, chosen.hostOwnerPid, host, chosen.cardId, owner, self, params.srcType)
    } else if (action.dest.to === "hand") {
        hostOwner.hand.push(chosen.cardId)
        log(state, `${sourceName}：${hostOwner.name}は煌臨元カード${getCard(chosen.cardId).name}を手札に戻した。`)
        notifyHandGained(state, chosen.hostOwnerPid, 1)
    } else if (action.dest.to === "deckBottom") {
        // 選んだカードを全部抜き終えてから、まとめてデッキの下へ戻す（2枚以上なら順番を選ぶ：PX17-05）
    } else if (action.dest.to === "tegamoto") {
        hostOwner.tegamoto.push(chosen.cardId)
        log(state, `${sourceName}：${hostOwner.name}は煌臨元カード${getCard(chosen.cardId).name}をオープンして手元に置いた。`)
    } else if (action.dest.to === "kourinOrigin") {
        // ほかのカードの下に煌臨元カードとして足す（BS41〜43）。足す先が効果を受けない状態なら動かさない
        const destHost = action.dest.host === "self" ? self : battlers(state.players[owner]).find((s) => s.instanceId === params.eventTargetId) ?? battlers(state.players[owner === "p1" ? "p2" : "p1"]).find((s) => s.instanceId === params.eventTargetId)
        if (!destHost) {
            origins.splice(chosen.index, 0, chosen.cardId)
            host.kourinOrigins = origins
            recordMoved(state, moved)
            return { status: "failed" }
        }
        destHost.kourinOrigins = [...(destHost.kourinOrigins ?? []), chosen.cardId] // 足す位置は一番下（末尾）。KOURIN.md §7.1
        log(state, `${sourceName}：煌臨元カード${getCard(chosen.cardId).name}を${getCard(destHost.cardId).name}の下に足した。`)
    } else {
        unknownCondition("applyMoveKourinOrigin.dest", action.dest)
        return { status: "failed" }
    }
    refreshLevelAsOverrides(state)
    const nextMoved = [...moved, ...Array.from({ length: multiplier }, () => chosen.cardId)]
    return applyMoveKourinOrigin({
        ...params,
        chosenKey: undefined,
        preselectedKey: undefined,
        countAsAnswer: undefined,
        doneCount: done + 1,
        movedCardIds: nextMoved,
    })
}

const handlers = {
    moveKourinOrigin: (ctx, action) => {
        if (isMoveKourinOriginAdd(action)) {
            runMoveKourinOriginAdd(ctx, action)
            return
        }
        const result = applyMoveKourinOrigin({
            state: ctx.state,
            owner: ctx.owner,
            self: ctx.self,
            eventTargetId: ctx.targetInstanceId,
            action,
            sourceName: ctx.sourceName,
            srcType: ctx.srcType,
            srcInstanceId: ctx.srcInstanceId,
        })
        if (result.status === "failed") ctx.state.effectFizzled = true
    },
    moveKourinOriginInternal: (ctx, action) => {
        if (action.pendingCountAs !== undefined) {
            const useCountAs = ctx.chosenOption === `${action.pendingCountAs.countAs}枚分として扱う`
            const result = applyMoveKourinOrigin({
                state: ctx.state,
                owner: ctx.owner,
                self: ctx.self,
                eventTargetId: action.eventTargetId ?? ctx.targetInstanceId,
                action: action.action,
                sourceName: ctx.sourceName,
                srcType: ctx.srcType,
                srcInstanceId: ctx.srcInstanceId,
                preselectedKey: action.pendingCountAs.key,
                countAsAnswer: useCountAs ? action.pendingCountAs.countAs : 1,
                doneCount: action.doneCount ?? 0,
                movedCardIds: action.movedCardIds ?? [],
            })
            if (result.status === "failed") ctx.state.effectFizzled = true
            return
        }
        const chosenKey =
            ctx.chosenOption !== undefined && action.candidateKeys !== undefined
                ? action.candidateKeys[parseInt(ctx.chosenOption, 10) - 1]
                : action.candidateKeys !== undefined
                  ? "skip" as const
                  : undefined
        const result = applyMoveKourinOrigin({
            state: ctx.state,
            owner: ctx.owner,
            self: ctx.self,
            eventTargetId: action.eventTargetId ?? ctx.targetInstanceId,
            action: action.action,
            sourceName: ctx.sourceName,
            srcType: ctx.srcType,
            srcInstanceId: ctx.srcInstanceId,
            ...(chosenKey !== undefined ? { chosenKey } : {}),
            doneCount: action.doneCount ?? 0,
            movedCardIds: action.movedCardIds ?? [],
            ...(action.summon !== undefined ? { summon: action.summon } : {}),
            ...(ctx.targetInstanceId !== undefined ? { braveAnswerId: ctx.targetInstanceId } : {}),
            ...(ctx.chosenCardIndex !== undefined ? { costAnswerIndex: ctx.chosenCardIndex } : {}),
            ...(action.placeCores !== undefined ? { placeCores: action.placeCores } : {}),
            ...(action.placeSoulCore !== undefined ? { placeSoulCore: action.placeSoulCore } : {}),
            ...(action.paidWithSoulCore !== undefined ? { paidWithSoulCore: action.paidWithSoulCore } : {}),
        })
        if (result.status === "failed") ctx.state.effectFizzled = true
    },
    kourinStackInternal: (ctx, action) => {
        const passFlash = action.mode.timing === "asPrinted" ? passFlashAfterKourin : () => {}
        stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, undefined, undefined, action.deferTriggers)
    },
    kourinSoulChoiceInternal: (ctx, action) => {
        const passFlash = action.mode.timing === "byEffect" || action.mode.timing === "stepStart" ? () => {} : passFlashAfterKourin
        // F0911-7（CB09-030）：下に重ねるカードの選択の答え
        if (action.extraOriginStage !== undefined) {
            const chosen = action.extraOriginStage.candidates[parseInt(ctx.chosenOption ?? "", 10) - 1]
            if (chosen === undefined) {
                passFlash(ctx.state, ctx.owner)
                return
            }
            stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, undefined, [
                ...action.extraOriginStage.picked,
                chosen,
            ])
            return
        }
        const extra = action.extraOriginsPicked
        // F3435-11：フィールドのマジックに置くリザーブのコア数の答え
        if (action.fieldMagicCores === true) {
            const count = parseInt(ctx.chosenOption ?? "1", 10)
            stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, {
                fieldMagicCoresCount: Number.isFinite(count) && count >= 1 ? count : 1,
            }, extra)
            return
        }
        // G46-20：《神煌臨》の支払い方／創界神ネクサス／置き先スピリットの答え
        if (action.godStage === "payMethod") {
            if (ctx.chosenOption === "創界神ネクサスのコア1個をスピリットに置く") {
                stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, { godUseCore: true }, extra)
            } else {
                stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, { godUseSoul: true }, extra)
            }
            return
        }
        if (action.godStage === "pickGrandwalker") {
            stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, {
                godUseCore: true,
                ...(ctx.targetInstanceId !== undefined ? { grandwalkerId: ctx.targetInstanceId } : {}),
            }, extra)
            return
        }
        if (action.godStage === "pickDestSpirit") {
            stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, {
                godUseCore: true,
                ...(action.godGrandwalkerId !== undefined ? { grandwalkerId: action.godGrandwalkerId } : {}),
                ...(ctx.targetInstanceId !== undefined ? { destSpiritId: ctx.targetInstanceId } : {}),
            }, extra)
            return
        }
        // G51-24：《超煌臨》の[ソウルコア]置き先スピリットの答え
        if (action.superStage === "pickDestSpirit") {
            stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash,
                ctx.targetInstanceId !== undefined ? { superDestSpiritId: ctx.targetInstanceId } : undefined, extra)
            return
        }
        // BS43-002：破棄する手札の答え
        if (action.discardCandidates !== undefined) {
            const chosen = action.discardCandidates[parseInt(ctx.chosenOption ?? "", 10) - 1]
            stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash,
                chosen !== undefined ? { discardCardIds: [chosen] } : true, extra)
            return
        }
        if (ctx.chosenOption?.includes("破棄して置いたものとして扱う")) {
            stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, action.mode, passFlash, { discardPending: true }, extra)
            return
        }
        // soulWhen（SD41-007-2・F0911-29 CB11-X01/X02）と【煌封印】の置き先の答え。
        // 「トラッシュに置かない」なら soul:"keep"、「トラッシュに置いたものとして重ねる」なら soul:"treatAsPlaced"、
        // 「ライフに置く」なら soul:"life"、それ以外は印刷どおり
        const mode: KourinMode =
            ctx.chosenOption === "トラッシュに置かない"
                ? { ...action.mode, soul: "keep" }
                : ctx.chosenOption === "トラッシュに置いたものとして重ねる"
                  ? { ...action.mode, soul: "treatAsPlaced" }
                  : ctx.chosenOption === "ライフに置く"
                    ? { ...action.mode, soul: "life" }
                    : action.mode
        stackKourin(ctx.state, ctx.owner, action.cardId, action.targetInstanceId, mode, passFlash, true, extra)
    },
    kourinStepStartInternal: (ctx, action) => {
        if (action.candidateIds === undefined) {
            offerKourinStepStart(ctx.state, ctx.owner, action.cardId)
            return
        }
        const targetId = action.candidateIds[parseInt(ctx.chosenOption ?? "", 10) - 1]
        if (targetId === undefined) return // 「煌臨しない」
        doKourinByMode(ctx.state, ctx.owner, action.cardId, targetId,
            { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "stepStart" }, () => {})
    },
    resolveKourinTriggers: (ctx, action) => {
        const player = ctx.state.players[ctx.owner]
        const target = findBattler(player, action.instanceId) ?? findNexus(player, action.instanceId)
        if (target && !action.beforeOpened && runBeforeOnKourinOpen(ctx.state, ctx.owner, target, action.stackedOnto)) return
        if (target) {
            // 『煌臨時』効果の発揮後バースト（BS44 S3：alsoOnKourin:true）へ通知するため、召喚時と同じ列に積む
            ;(ctx.state.summonEffectSources ??= []).push({
                pid: ctx.owner,
                instanceId: target.instanceId,
                cardId: target.cardId,
                level: currentLevel(target).level,
                cost: getCard(target.cardId).cost,
                colors: instColors(target),
                triggerKind: "onKourin",
            })
            fireTrigger(ctx.state, ctx.owner, target, "onKourin", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, action.stackedOnto)
            if (!ctx.state.pendingChoice) finishSummonEffect(ctx.state)
        }
    },
    kourinAfterSeparateInternal: (ctx, action) => {
        finishKourinAfterSeparate(ctx.state, ctx.owner, action.targetInstanceId, action.fromLife, action.originCardId, action.stackedOnto, action.originFreeSummonEffectId, action.noOwnBurst, action.deferTriggers)
    },
    kourinAfterPostStackInternal: (ctx, action) => {
        finishKourinTriggers(ctx.state, ctx.owner, action.targetInstanceId, action.fromLife, action.stackedOnto, action.summonedOriginInstanceId, action.noOwnBurst)
    },
    kourinLifeLostInternal: (ctx, action) => {
        fireKourinLifeLost(ctx.state, ctx.owner, action.noOwnBurst)
    },
    kourinTrashReturnInternal: (ctx, action) => {
        const player = ctx.state.players[ctx.owner]
        const target = findBattler(player, action.instanceId) ?? findNexus(player, action.instanceId)
        if (!target) return
        returnTrashOnNameSummoned(ctx.state, ctx.owner, target, false, "kourin")
    },
    kourinDeckOrderInternal: (ctx, action) => {
        const { state, owner, chosenOrder } = ctx
        if (chosenOrder !== undefined) {
            const ordered = chosenOrder
                .map((k) => action.cardIds[parseInt(k, 10)])
                .filter((id): id is string => id !== undefined)
            putCardsToDeck(state, action.ownerPid, ordered.length === action.cardIds.length ? ordered : action.cardIds, action.top)
            return
        }
        returnCardsToDeckWithOrder(state, action.ownerPid, owner, action.cardIds, action.top)
    },
} satisfies Partial<ActionRegistry>

export default handlers
