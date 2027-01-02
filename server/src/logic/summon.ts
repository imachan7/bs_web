// 召喚時の誘発の並び（fireSummonSequence）と、効果による手札・トラッシュからの無償召喚
import { applySummonHandCost } from "./summonHandCost"
import { createSummoned } from "./summonInstance"
import { takeFromTrash } from "./zones/trash"
import { costSpendableField } from "./coreGate"
import { instKind, cardHasFamily, hasGlobalConstraint, trashCardNameMatches, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { braveCombinableWithHost, braveCombineCandidates } from "../../../shared/summon"
import { noteCoverage } from "../../../shared/coverage"
import { countEffectCounter, getAllFamilies, summonedExhaustGrantSource, payAutoPlan, payCostWithSoul, resolveAction, spiritHasFamily } from "./EffectModules"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { resolveOpponentCorePay } from "./opponentCorePay"
import { grandwalkerPaySources, isEffectPayPaid, isEffectPayReducible, resolveEffectPay } from "../../../shared/rules/effectPay"
import { suppressionContextFromEffect } from "../../../shared/rules/summonSuppression"
import { recordTimed, refreshLevelAsOverrides } from "./state/continuous"
import { currentRecordScope, lastMovedCount, recordSummoned, recordSummonedBatch } from "./record"
import { settleRuleProcessing } from "./ruleProcessing"
import type { BraveCombineChoice, SummonConditionExhaustChoice, CardData, CardInstance, Color, EffectAction, EffectPay, GameState, KeywordResolvedRecord, PaySource, PlayerId, SummonExtraCostAnswer } from "../type"
import { askBraveCombineChoice, braveChoiceHostId } from "./braveCombineChoice"
import { findInstanceAnywhere, getCard, log, summonMinCores, opponentOf, pushResumeFrames, pushSameEffectContinuation, resolveInOrder, suspend } from "./GameState"
import { attachBrave } from "./brave"
import { applyFollowBraveOnKeywordSummon } from "./actions/braveActions"
import { askSummonConditionExhaustChoice, paySummonConditionIgnoreByExhaust, summonConditionExhaustChosenId, summonConditionIgnoreNeedsSoulCore, summonDenial } from "./summonGate"
import { applyAutoSummonExtraExclude, askSummonExtraCosts, paySummonExtraCosts } from "./summonCostRules"
import { askEffectUltimateSummonTollChoice, payEffectUltimateSummonToll, type EffectUltimateSummonTollChoice } from "./effectUltimateSummonToll"
import { askEffectSummonLifeTollChoice, paySummonLifeToll } from "./lifeToll"
import { askFreeSummonPrelude, executeSummonPreludes } from "./summonPrelude"
import { freeSummonPreludeSetCost, summonPreludeSetCost, type SummonPreludeTarget } from "../../../shared/rules/summonPrelude"
import { fireSummonTrigger, hasGrantedSummonTrigger, summonedByBurst } from "./triggers"
import { claimOnce, isOnceNameUsed } from "./oncePerTurn"
import type { SummonEffectRef } from "../types/summonEffectRef"
import { heldEffectId, holdBeforeDerived, holdDerived, takeCostItems } from "./derivedSettle"
import { eventBurstsFrame, fireEventBursts } from "./EffectModules"
import type { CollectedTrigger } from "./blockDeclared"
import type { EventBurstCheck, ResumeFrame, SummonTail } from "../type"
import { entryActive } from "../../../shared/rules/effectStop"
import { bravesOf, currentLevel, battlers, allBraveHosts, headingRewritesOn, matchesFamilyFilter } from "../../../shared/rules"
import { fireFieldEventTriggers, fireNexusDeployed, resolveCollected } from "./fieldEventTriggers"
import { collectOracle, oracleArrivalItems } from "./grandwalker/oracle"
import { collectUnseal, unsealSummonItems } from "./creationStone/unseal"
import { collectSelfSummonedSpiritRebirths } from "./rebirth"
import { nexusKindRules } from "../../../shared/rules/grandwalker"
import { ownBraveSummonedHandKourinItems, ownSummonedHandItems } from "./handFreeSummon"
import { opponentBattlerSummonedOrKourinedHandItems, opponentBraveSummonedHandItems, opponentSpiritFreeSummonedHandItems, opponentEffectSpiritSummonedHandMagicItems, opponentSummonedWithoutPayingHandItems, presentSoulCoreTrashedHandCards, resolveSoulCoreTrashedHandItems } from "./summonOnOpponentAction"
import { effectiveCost, isOriginalSummonCost, zoneCardCostAs } from "../../../shared/cost"
import { askSummonMillCount } from "./summonMillCost"
import { triggerCounterFree } from "../../../shared/rules/triggerCounterFree"
import { keywordSummonPayRewrite, keywordSummonPayRewriteKeyword } from "../../../shared/rules/keywordSummonPayRewrite"
import { cardHasColor, handSummonCostPayable, hasKeyword, instColors, instIsVanilla, isOnFieldAnyZone, matchesCostFilter } from "../../../shared/rules"
import { grantedZoneNames, isSpiritCard, matchesPick } from "./actions/revealAction"
import { resolveTensho } from "./keywords/tensho"
import { placeSoulCoreOnSummoned, reserveSoulCoreMustBePlaced, soulCoreInReserve } from "./soulCore"
import { tryTrashReturnOnShoraiSummon } from "./keywords/shorai"
import { hasTrashSummonTrigger, returnTrashOnNameSummoned, tryTrashSummonOnNameSummoned } from "./trashOnNameSummoned"
import { collectTrashReturnOnEvent } from "./trashReturnOnEvent"
import { exhaustSpirit } from "./state/exhaust"
import { askSurchargePay, canPayFreeSummonSurcharge, payFreeSummonSurchargeKeeping, paySummonBurstDiscardToll, payVoidToll, surchargeOwed } from "./summonSurcharge"
import { askSummonCores, summonCoreOptions, summonPayPlan } from "./summonCores"
import type { SourceCoreKeep } from "../../../shared/rules/coreGate"
import { placeSummonedOnField } from "./summonPlacement"
import { settleSummonExhaust } from "./summonExhaust"
import type { SummonExhaustAnswer } from "../../../shared/rules/summonMode"
import { collectFreeSummonWindowItems, freeSummonSubjects, resolveFreeSummonWindowItems, type FreeSummonContext } from "./summonFreeWindow"
import { randomId } from "../../../shared/randomId"
import { takeFromHand } from "./zones/hand"

// F9：summon{from:"hand"} の候補の置き場。既定は手札だけ。
// alsoFrom:"tegamoto"＝手札/手元、onlyFrom:"tegamoto"＝手元だけ、
// onlyFrom:"tegamoto"＋alsoFrom:"trash"＝手元/トラッシュ
export type SummonZone = "hand" | "trash" | "tegamoto"
export function summonZones(action: Extract<EffectAction, { type: "summon"; from: "hand" }>): SummonZone[] {
    const zones: SummonZone[] = [action.onlyFrom ?? "hand"]
    if (action.alsoFrom !== undefined && !zones.includes(action.alsoFrom)) zones.push(action.alsoFrom)
    return zones
}
export function summonZoneCards(state: GameState, owner: PlayerId, zone: SummonZone): string[] {
    const player = state.players[owner]
    return zone === "hand" ? player.hand : zone === "trash" ? player.trashCards : player.tegamoto
}
export const SUMMON_ZONE_LABEL: Record<SummonZone, string> = { hand: "手札", trash: "トラッシュ", tegamoto: "手元" }

// 効果で複数体を同時に召喚するあいだは、召喚時効果を後回しにする（RESUME_STACK §6.2）
export function startSummonBatch(state: GameState): void {
    if (state.summonBatch === undefined) {
        state.summonBatch = []
        delete state.summonBatchLifeTollPaid
    }
}

// まとめて召喚している途中に、効果で同時に配置した創界神ネクサス。配置の誘発を全員が出そろうまで待たせ、同時に召喚したカードでは《神託》で置けないようにする（Q626）
export function deployWithSummonBatch(state: GameState, inst: CardInstance): boolean {
    if (state.summonBatch === undefined || nexusKindRules(inst.cardId).zone === "nexuses") return false
    state.summonBatch.push({ instanceId: inst.instanceId, only: "deploy" })
    return true
}

// 召喚の誘発を起こさない召喚（noSummonEffects・tensho:"asIfDone"）でも、《神託》は召喚時効果ではないので発揮する
export function fireOracleOnSummon(state: GameState, pid: PlayerId, inst: CardInstance): void {
    if (state.winner) return
    if (state.summonBatch !== undefined) {
        state.summonBatch.push({ instanceId: inst.instanceId, only: "oracle" })
        return
    }
    resolveCollected(state, collectOracle(state, oracleArrivalItems(state, pid, [inst], "summonOrKourin", [])))
}

// 全員を場に出し終えたら召喚時効果をターンプレイヤーが選んだ順に発揮する。2体以上なら《神託》はここで1回だけ集める（Q627）
export function flushSummonBatch(state: GameState, pid: PlayerId): void {
    const entries = state.summonBatch
    delete state.summonBatch
    delete state.summonBatchLifeTollPaid
    if (!entries || entries.length === 0) return
    recordSummonedBatch(state, entries) // 同時召喚の全員を記録（C-16）
    const player = state.players[pid]
    const together = entries.length >= 2 || entries[0]!.only === "oracle"
    const deployed = entries.filter((e) => e.only === "deploy").map((e) => e.instanceId)
    const oracleItems = (): CollectedTrigger[] => {
        if (!together) return []
        const summoned = entries
            .filter((e) => e.only !== "deploy" && isOnFieldAnyZone(player, e.instanceId))
            .flatMap((e) => findInstanceAnywhere(state, e.instanceId) ?? [])
        return [...collectOracle(state, oracleArrivalItems(state, pid, summoned, "summonOrKourin", deployed)), ...collectUnseal(state, unsealSummonItems(state, pid, summoned, deployed))]
    }
    const fireOne = (entry: (typeof entries)[number], oppFreeSummonChecked = false): void => {
        const inst = findInstanceAnywhere(state, entry.instanceId)
        if (!inst) return
        const ownerPid = entry.ownerPid ?? pid
        if (entry.only === "deploy") fireNexusDeployed(state, ownerPid, inst, deployed)
        else fireSummonSequence(state, ownerPid, inst, false, undefined, entry.bySoku === true, undefined, undefined, entry.paidOriginalCost, undefined, oppFreeSummonChecked, undefined, together, {
            actorPid: entry.actorPid ?? ownerPid,
            paid: entry.paid === true || entry.paidOriginalCost === true,
            paidZero: entry.paidZero === true,
            burst: entry.burst === true,
            bySoku: entry.bySoku === true,
            ...(entry.groupId !== undefined ? { groupId: entry.groupId } : {}),
        }, entry.forbidOpponentBurst)
    }
    const present = (entry: (typeof entries)[number]): boolean => isOnFieldAnyZone(state.players[entry.ownerPid ?? pid], entry.instanceId) || (entry.only === "deploy" && (player.field.grandwalkers.some((gw) => gw.instanceId === entry.instanceId) || player.field.creationStones.some((cs) => cs.instanceId === entry.instanceId)))
    // 効果の中では順番を聞かず、各体の誘発をそのまま効果の出口の1本の列へ積む
    const holdId = heldEffectId(state)
    if (holdId !== undefined) {
        const oracle = oracleItems()
        for (const entry of entries) if (entry.only !== "oracle" && present(entry)) fireOne(entry)
        holdDerived(state, holdId, oracle)
        return
    }
    // 同時召喚の完了時（召喚時効果を集める・順番を聞く前）にルール処理を通す（Q29669・2026-12-14 ユーザー確認）
    settleRuleProcessing(state)
    if (state.winner) return
    if (state.pendingChoice) {
        state.summonBatch = entries
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: { type: "summonBatchFlush" } }])
        return
    }
    const windowEntries = entries.filter((entry) => entry.only === undefined)
    const windowCtx: FreeSummonContext | undefined = windowEntries.length === 0 ? undefined : {
        actorPid: windowEntries[0]!.actorPid ?? windowEntries[0]!.ownerPid ?? pid,
        paid: windowEntries.every((e) => e.paid === true || e.paidOriginalCost === true),
        paidZero: windowEntries.every((e) => e.paidZero === true),
        burst: windowEntries.some((e) => e.burst === true),
        bySoku: windowEntries.some((e) => e.bySoku === true),
        ...(windowEntries[0]!.groupId !== undefined ? { groupId: windowEntries[0]!.groupId } : {}),
    }
    const windowSubjects = freeSummonSubjects(state, windowEntries.map((e) => ({ instanceId: e.instanceId, ownerPid: e.ownerPid ?? pid })))
    const windowCollected = windowCtx === undefined ? { immediate: [], derived: [] } : collectFreeSummonWindowItems(state, windowSubjects, windowCtx)
    const windowItems = windowCollected.immediate
    if (windowItems.length > 0) {
        resolveFreeSummonWindowItems(state, windowItems)
        if (state.winner) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: { type: "summonBatchSequences", pid, entries, together, deployed } }])
            return
        }
    }
    const sequences = entries.filter((entry) => entry.only !== "oracle").map((entry): CollectedTrigger => {
        const cardId = findInstanceAnywhere(state, entry.instanceId)?.cardId
        return {
            key: cardId ?? entry.instanceId,
            label: cardId === undefined ? "" : getCard(cardId).name, // 場を離れた個体は skip で飛ばすので表示されない
            skip: () => !present(entry),
            run: () => fireOne(entry, windowItems.length > 0),
            frame: {
                kind: "action",
                selfInstanceId: entry.instanceId,
                actorPid: entry.ownerPid ?? pid,
                action:
                    entry.only === "deploy"
                        ? { type: "deployNexus", from: "hand", fireInstanceId: entry.instanceId, placedTogether: deployed }
                        : { type: "summonSequence", ...(entry.paidOriginalCost ? { paidOriginalCost: true as const } : {}), ...(windowItems.length > 0 ? { oppFreeSummonChecked: true as const } : {}), ...(entry.actorPid !== undefined ? { summonActorPid: entry.actorPid } : {}), ...(entry.paid === true ? { summonPaid: true as const } : {}), ...(entry.paidZero === true ? { summonPaidZero: true as const } : {}), ...(entry.burst === true ? { summonBurst: true as const } : {}), ...(entry.groupId !== undefined ? { summonGroupId: entry.groupId } : {}), ...(entry.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}), ...(together ? { oracleHandled: true as const } : {}) },
            },
        }
    })
    resolveCollected(state, [...sequences, ...windowCollected.derived, ...oracleItems()])
}

export function resolveSummonBatchSequences(state: GameState, pid: PlayerId, entries: NonNullable<GameState["summonBatch"]>, together: boolean, deployed: string[]): void {
    const player = state.players[pid]
    const oracleItems = (): CollectedTrigger[] => {
        if (!together) return []
        const summoned = entries.filter((e) => e.only !== "deploy" && isOnFieldAnyZone(state.players[e.ownerPid ?? pid], e.instanceId)).flatMap((e) => findInstanceAnywhere(state, e.instanceId) ?? [])
        return [...collectOracle(state, oracleArrivalItems(state, pid, summoned, "summonOrKourin", deployed)), ...collectUnseal(state, unsealSummonItems(state, pid, summoned, deployed))]
    }
    const sequences = entries.filter((entry) => entry.only !== "oracle").map((entry): CollectedTrigger => {
        const inst = findInstanceAnywhere(state, entry.instanceId)
        const ownerPid = entry.ownerPid ?? pid
        return {
            key: inst?.cardId ?? entry.instanceId,
            label: inst === undefined ? "" : getCard(inst.cardId).name,
            skip: () => inst === undefined || !isOnFieldAnyZone(state.players[ownerPid], entry.instanceId),
            run: () => {
                if (!inst) return
                if (entry.only === "deploy") fireNexusDeployed(state, ownerPid, inst, deployed)
                else fireSummonSequence(state, ownerPid, inst, false, undefined, entry.bySoku === true, undefined, undefined, entry.paidOriginalCost, undefined, true, undefined, together, {
                    actorPid: entry.actorPid ?? ownerPid,
                    paid: entry.paid === true || entry.paidOriginalCost === true,
                    paidZero: entry.paidZero === true,
                    burst: entry.burst === true,
                    bySoku: entry.bySoku === true,
                    ...(entry.groupId !== undefined ? { groupId: entry.groupId } : {}),
                }, entry.forbidOpponentBurst)
            },
            frame: {
                kind: "action",
                selfInstanceId: entry.instanceId,
                actorPid: ownerPid,
                action: entry.only === "deploy"
                    ? { type: "deployNexus", from: "hand", fireInstanceId: entry.instanceId, placedTogether: deployed }
                    : { type: "summonSequence", oppFreeSummonChecked: true as const, ...(entry.paidOriginalCost ? { paidOriginalCost: true as const } : {}), ...(entry.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}), ...(together ? { oracleHandled: true as const } : {}) },
            },
        }
    })
    const derivedSubjects = freeSummonSubjects(state, entries.filter((e) => e.only === undefined).map((e) => ({ instanceId: e.instanceId, ownerPid: e.ownerPid ?? pid })))
    const derivedItems = derivedSubjects.length === 0 ? [] : collectFreeSummonWindowItems(state, derivedSubjects, {
        actorPid: entries.find((e) => e.only === undefined)?.actorPid ?? pid,
        paid: entries.filter((e) => e.only === undefined).every((e) => e.paid === true || e.paidOriginalCost === true),
        paidZero: entries.some((e) => e.paidZero === true),
        burst: entries.some((e) => e.burst === true),
        bySoku: entries.some((e) => e.bySoku === true),
    }).derived
    resolveCollected(state, [...sequences, ...derivedItems, ...oracleItems()])
}

// このターンの召喚回数を1つ進め、その召喚が何回目かを返す（BS31-091-1。スピリット・アルティメット・
// ブレイヴを通算し、ネクサス配置は数えない。Q22674・Q22675）。
// fireSummonSequence を通らない召喚（revealAction の noSummonEffects／tensho:"asIfDone"）もここで数だけ進める
export function countSummonThisTurn(state: GameState, pid: PlayerId, inst: CardInstance): number {
    state.summonsThisTurn = state.summonsThisTurn ?? {}
    const records = state.summonsThisTurn[pid] ?? []
    records.push({ cardId: inst.cardId, from: inst.summonedFrom ?? null })
    state.summonsThisTurn[pid] = records
    return records.length
}

// 効果で召喚されたか。効果でないのは、手札・手元からの通常の召喚だけ（手元は手札に写してから召喚するので、記録は手札になる）
function summonedByEffect(inst: CardInstance): boolean {
    return !(inst.summonedFrom === "hand" && inst.summonedBy === "summon")
}

export function fireSummonSequence(state: GameState, pid: PlayerId, inst: CardInstance, byFushi = false, paidWithSoulCore?: boolean, bySokuAction?: boolean, soulCoreTrashed?: boolean, flashSummonEffectId?: string, paidOriginalCost?: boolean, exhaust?: SummonExhaustAnswer, oppFreeSummonChecked?: boolean, takeover?: SummonEffectRef, oracleHandled?: boolean, freeContext?: FreeSummonContext, forbidOpponentBurst?: true): void {
    if (state.winner) return
    if (
        oracleHandled !== true &&
        flashSummonEffectId !== undefined &&
        getCard(inst.cardId).effects.some((e) => e.id === flashSummonEffectId && e.kind === "flashSummonFromHand" && e.payment === "normal" && "skipOracle" in e && e.skipOracle === true)
    ) {
        oracleHandled = true
    }
    if (summonedByEffect(inst) && inst.summonedByEffectActor === undefined) inst.summonedByEffectActor = state.currentEffectSource?.pid ?? pid
    if (summonedByEffect(inst) && inst.summonedByEffectSourceId === undefined && state.currentEffectSource?.instanceId !== undefined) inst.summonedByEffectSourceId = state.currentEffectSource.instanceId
    const actorPid = freeContext?.actorPid ?? inst.summonedByEffectActor ?? state.currentEffectSource?.pid ?? pid
    const summonPaid = freeContext?.paid ?? (state.summoningPaid === true || paidOriginalCost === true)
    const summonPaidZero = freeContext?.paidZero ?? state.summoningPaidZero === true
    const summonBurst = freeContext?.burst ?? (state.currentEffectSource?.burst === true || summonedByBurst(state, pid))
    const summonBySoku = freeContext?.bySoku ?? (bySokuAction === true || state.summoningBySoku === true)
    if (state.summonBatch) {
        const groupId = state.summonBatch.find((e) => e.groupId !== undefined)?.groupId ?? randomId()
        state.summonBatch.push({
            instanceId: inst.instanceId,
            ownerPid: pid,
            actorPid,
            groupId,
            ...(summonPaid ? { paid: true as const } : {}),
            ...(summonPaidZero ? { paidZero: true as const } : {}),
            ...(summonBurst ? { burst: true as const } : {}),
            ...(summonBySoku ? { bySoku: true as const } : {}),
            ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}),
            ...(forbidOpponentBurst === true ? { forbidOpponentBurst: true as const } : {}),
        })
        return
    }
    // 召喚の完了時（召喚時効果を集める前）にルール処理を通す（Q29669・Q29690・2026-12-14 ユーザー確認）。
    // 効果の中の召喚（heldEffectId が立っている）では元の効果の出口が受け持つ（Q5273）
    if (heldEffectId(state) === undefined) {
        settleRuleProcessing(state)
        if (state.winner) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    selfInstanceId: inst.instanceId,
                    actorPid: pid,
                    action: {
                        type: "summonSequence",
                        ...(oracleHandled === true ? { oracleHandled: true as const } : {}),
                        ...(takeover !== undefined ? { takeover } : {}),
                        ...(byFushi ? { byFushi: true as const } : {}),
                        ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                        ...(bySokuAction === true ? { bySokuAction: true as const } : {}),
                        ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                        ...(flashSummonEffectId !== undefined ? { flashSummonEffectId } : {}),
                        ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}),
                        ...(exhaust !== undefined ? { exhaust } : {}),
                    },
                    ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                },
            ])
            return
        }
    }
    // 疲労状態で召喚するかを聞き、選んだら「そうしたとき」を解決する（召喚時効果を集める前。【神速】の追加 action と同じ段）
    const sequence = (answer: SummonExhaustAnswer): Extract<EffectAction, { type: "summonSequence" }> => ({
        type: "summonSequence",
        ...(oracleHandled === true ? { oracleHandled: true as const } : {}),
        ...(takeover !== undefined ? { takeover } : {}),
        ...(byFushi ? { byFushi: true as const } : {}),
        ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
        ...(bySokuAction === true ? { bySokuAction: true as const } : {}),
        ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
        ...(flashSummonEffectId !== undefined ? { flashSummonEffectId } : {}),
        ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}),
        exhaust: answer,
    })
    if (settleSummonExhaust(state, pid, inst, exhaust, sequence) === "suspended") return
    if (state.winner) return
    if (bySokuAction === true) {
        refreshLevelAsOverrides(state)
        if (isOnFieldAnyZone(state.players[pid], inst.instanceId)) {
            const sokuEntry = getCard(inst.cardId).effects.find((e) => e.kind === "keyword" && e.keyword === "soku" && e.action !== undefined)
            if (sokuEntry && sokuEntry.kind === "keyword" && sokuEntry.action !== undefined) {
                noteCoverage(sokuEntry, "keyword")
                resolveAction(state, pid, inst, sokuEntry.action, undefined, undefined, undefined, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId, undefined, paidWithSoulCore)
                if (state.pendingChoice) {
                    pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", ...(forbidOpponentBurst === true ? { forbidOpponentBurst: true as const } : {}), ...(oracleHandled === true ? { oracleHandled: true as const } : {}), ...(takeover !== undefined ? { takeover } : {}), exhaust: "settled" as const, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}), ...(flashSummonEffectId !== undefined ? { flashSummonEffectId } : {}), ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}) }, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}) }])
                    return
                }
            }
        }
    }
    if (flashSummonEffectId !== undefined) {
        refreshLevelAsOverrides(state)
        if (isOnFieldAnyZone(state.players[pid], inst.instanceId)) {
            const flashEntry = getCard(inst.cardId).effects.find((e) => e.kind === "flashSummonFromHand" && e.id === flashSummonEffectId && e.then !== undefined)
            // 「相手のスピリットすべては効果を発揮できない」の下では、召喚できても
            // 「そうしたとき」の後半は発揮しない（BS53-X04 Q8431）
            const effectsDisabled = inst.effectsDisabledContinuous === true || inst.timedEffectsDisabled === true
            if (!effectsDisabled && flashEntry && flashEntry.kind === "flashSummonFromHand" && flashEntry.then !== undefined) {
                noteCoverage(flashEntry, "flashSummonFromHand")
                resolveAction(state, pid, inst, flashEntry.then, undefined, undefined, undefined, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId, undefined, paidWithSoulCore)
                if (state.pendingChoice) {
                    pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", ...(oracleHandled === true ? { oracleHandled: true as const } : {}), ...(takeover !== undefined ? { takeover } : {}), exhaust: "settled" as const, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}), ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}) }, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}) }])
                    return
                }
            }
        }
    }
    // 相手がバースト効果以外でコストを支払わずに（または1コストも支払わずに）スピリット／アルティメット／ブレイヴを召喚したときに割り込む効果。
    // 召喚した効果の解決中は割り込まず、効果の出口で派生より先に解決する（Q1156・#2147・Q26752・F54C-13）。
    let derivedFreeItems: CollectedTrigger[] = []
    if (
        oppFreeSummonChecked !== true &&
        !state.winner &&
        isOnFieldAnyZone(state.players[pid], inst.instanceId) &&
        (instKind(inst) === "spirit" || instKind(inst) === "ultimate" || getCard(inst.cardId).type === "brave")
    ) {
        const subjects = freeSummonSubjects(state, [{ instanceId: inst.instanceId, ownerPid: pid }])
        const oppFreeCollected = collectFreeSummonWindowItems(state, subjects, {
            actorPid,
            paid: summonPaid,
            paidZero: summonPaidZero,
            burst: summonBurst,
            bySoku: summonBySoku,
            byEffect: summonedByEffect(inst),
            ...(freeContext?.groupId !== undefined ? { groupId: freeContext.groupId } : {}),
        })
        const oppFreeItems = oppFreeCollected.immediate
        derivedFreeItems = oppFreeCollected.derived
        const windowHoldId = heldEffectId(state)
        if (oppFreeItems.length > 0 && windowHoldId !== undefined) {
            holdBeforeDerived(state, windowHoldId, oppFreeItems)
        } else if (oppFreeItems.length > 0) {
            resolveFreeSummonWindowItems(state, oppFreeItems)
            if (state.pendingChoice) {
                pushResumeFrames(state, [
                    {
                        kind: "action",
                        selfInstanceId: inst.instanceId,
                        actorPid: pid,
                        action: {
                            type: "summonSequence",
                            ...(forbidOpponentBurst === true ? { forbidOpponentBurst: true as const } : {}),
                            ...(oracleHandled === true ? { oracleHandled: true as const } : {}),
                            ...(takeover !== undefined ? { takeover } : {}),
                            exhaust: "settled" as const,
                            oppFreeSummonChecked: true as const,
                            summonActorPid: actorPid,
                            ...(summonPaid ? { summonPaid: true as const } : {}),
                            ...(summonPaidZero ? { summonPaidZero: true as const } : {}),
                            ...(summonBurst ? { summonBurst: true as const } : {}),
                            ...(freeContext?.groupId !== undefined ? { summonGroupId: freeContext.groupId } : {}),
                            ...(byFushi ? { byFushi: true as const } : {}),
                            ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                            ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                            ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}),
                        },
                        ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                    },
                ])
                return
            }
            if (state.winner) return
        }
    }
    const items: CollectedTrigger[] = []
    const holdId = heldEffectId(state)
    const collected = collectSummonTriggerItems(state, pid, inst, items, {
        byFushi,
        ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
        ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}),
        includeGrantedInItems: holdId !== undefined,
        paidZero: summonPaidZero,
        actorPid,
        burst: summonBurst,
        ...(oracleHandled === true ? { oracleHandled: true as const } : {}),
        ...(takeover !== undefined ? { takeover } : {}),
        ...(forbidOpponentBurst === true ? { forbidOpponentBurst: true as const } : {}),
    })
    if (collected === null) return
    items.push(...derivedFreeItems, ...collectSelfSummonedSpiritRebirths(state, pid, inst))
    const { checks, summoningPaid } = collected
    const presentedOppSoulCoreHand = holdId === undefined && soulCoreTrashed === true ? presentSoulCoreTrashedHandCards(state, pid) : undefined
    if (holdId !== undefined) holdDerived(state, holdId, items)
    else resolveInOrder(state, [...items, ...takeCostItems(state)], {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
    const tail: SummonTail = {
        stage: 0,
        paidCost: summoningPaid,
        ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
        ...(holdId === undefined && soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
        ...(presentedOppSoulCoreHand !== undefined ? { presentedOppSoulCoreHand } : {}),
    }
    if (state.winner) return
    const tailFrame = (t: SummonTail): ResumeFrame => ({ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", tail: t } })
    if (state.pendingChoice) {
        pushResumeFrames(state, [eventBurstsFrame(state, checks), tailFrame(tail)])
        return
    }
    fireEventBursts(state, checks)
    if (state.pendingChoice) {
        pushResumeFrames(state, [tailFrame(tail)])
        return
    }
    finishSummonSequence(state, pid, inst, tail)
}

// 召喚時の誘発（自身の『召喚時』・付与された『召喚時』・場の「召喚されたとき」・手札誘発）を items へ集める。
// fireSummonSequence と、BS42-X01 のように『煌臨時』と同じ列へ合流させる経路（Q6793）の両方から呼ぶ
export function collectSummonTriggerItems(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    items: CollectedTrigger[],
    opts?: { byFushi?: boolean; paidWithSoulCore?: boolean; paidOriginalCost?: boolean; includeGrantedInItems?: boolean; takeover?: SummonEffectRef; oracleHandled?: true; paidZero?: boolean; actorPid?: PlayerId; burst?: boolean; forbidOpponentBurst?: true },
): { checks: EventBurstCheck[]; summoningPaid: boolean } | null {
    const byFushi = opts?.byFushi === true
    const paidWithSoulCore = opts?.paidWithSoulCore
    const paidOriginalCost = opts?.paidOriginalCost
    const firstSummonOfTurn = countSummonThisTurn(state, pid, inst) === 1
    // [ソウルコア]で払ったかは引数で運ぶ（部品 C）。コストを払っていない召喚では引数が渡らないので、
    // 前の召喚・マジックの支払いを持ち込むことはない（PB15-01「召喚コストに[ソウルコア]を使用していたら」）
    // **召喚時効果を解決する前に継続効果を組み直す**（2026-08-20 修正）。
    // refreshLevelAsOverrides は handleAction の事後フックでしか走らないため、
    // 召喚直後は「場に出たばかりの個体が自分に掛けている継続効果」がまだ反映されていない。
    // BS09-023要塞蟲ラルバをLv2で召喚すると『召喚時』「自分の白のスピリット2体」に
    // **自分自身が数えられない**（Lv2 の colorAs で白としても扱われるはずが未反映）。
    // ここに置けば doSummon・入れ替え召喚・効果による召喚の全経路が一度に揃う（この関数が唯一の合流点）。
    // refreshLevelAsOverrides は冒頭で継続分を delete して組み直す冪等な関数なので、重ねて呼んでも安全
    refreshLevelAsOverrides(state)
    const player = state.players[pid]
    // 転召でコアが尽きて消滅していれば、もう何もしない。
    // ⚠️ **ダイレクトブレイヴは field.combinedBraves に入る**ので、spirits だけを見ると
    // ここで打ち切られて『このブレイヴの召喚時』効果が丸ごと発火しない（2026-08-25 に実際に踏んだ）
    if (!isOnFieldAnyZone(player, inst.instanceId)) return null
    // 召喚時と「召喚されたとき」は同時発揮の1つの列（TIMING_CHART §0-3。2026-11-05 ユーザー確認）。非対話では召喚時が先。
    // 召喚時の効果を書いていないカード（付与された召喚時だけを持つ場合も含む）は列に入れずに先に呼ぶ。入れると、誘発しない1件のせいで解決順を聞いてしまう
    const byBurst = summonedByBurst(state, pid)
    const level = currentLevel(inst).level
    // 『召喚時』が『アタック時』に変更されているスピリット自身は召喚時効果を持たない扱い（SD36-004。Q19758）
    const summonToAttack = headingRewritesOn(state, pid, inst).summonToAttack
    const hasOwnSummonTrigger = inst.noOnSummon !== true && [inst, ...bravesOf(player, inst)].some((src) =>
        !(summonToAttack && src === inst) &&
        getCard(src.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onSummon" && entryActive(state, pid, src, e, level)),
    )
    const summoningPaid = state.summoningPaid === true
    if (hasOwnSummonTrigger || (opts?.includeGrantedInItems === true && inst.noOnSummon !== true && hasGrantedSummonTrigger(state, pid, inst))) {
        items.push({
            key: `${pid}:${inst.cardId}`,
            label: `${player.name}の${getCard(inst.cardId).name}`,
            skip: () => !isOnFieldAnyZone(player, inst.instanceId) || inst.waiting !== undefined,
            frame: { kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", triggerOnly: true, ...(byFushi ? { byFushi: true } : {}), ...(byBurst ? { byBurst: true } : {}), ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}), ...(summoningPaid ? { paidCost: true as const } : {}) }, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}) },
            run: () => fireSummonTrigger(state, pid, inst, byFushi, undefined, byBurst, paidWithSoulCore, paidOriginalCost, false, undefined, summoningPaid),
        })
    } else if (inst.noOnSummon !== true) fireSummonTrigger(state, pid, inst, byFushi, undefined, byBurst, paidWithSoulCore, paidOriginalCost, false, undefined, summoningPaid)
    // F54B-8（BS54-018）：手札/トラッシュから自分の指定色の効果で召喚されたときの自己誘発。
    // 『このスピリットの召喚時』効果ではないため inst.noOnSummon（召喚時効果封じ）では止まらない
    if (summonedByEffect(inst) && (opts?.actorPid ?? inst.summonedByEffectActor ?? pid) === pid) {
        const effColors = inst.summonedByEffectColors ?? []
        for (const eff of getCard(inst.cardId).effects) {
            if (eff.kind !== "onSelfSummonedByEffect") continue
            if (inst.summonedFrom === undefined || !(eff.from as readonly string[]).includes(inst.summonedFrom)) continue
            if (!effColors.includes(eff.sourceColor)) continue
            if (state.phase !== eff.phaseTurn.phase) continue
            if (eff.phaseTurn.turn !== "both" && (eff.phaseTurn.turn === "own") !== (state.turnPlayer === pid)) continue
            if (isOnceNameUsed(state, pid, inst.cardId, eff.id)) continue
            items.push({
                key: `${pid}:${inst.cardId}:${eff.id}`,
                label: `${player.name}の${getCard(inst.cardId).name}（効果による召喚時）`,
                skip: () => !isOnFieldAnyZone(player, inst.instanceId) || inst.waiting !== undefined || isOnceNameUsed(state, pid, inst.cardId, eff.id),
                frame: {
                    kind: "action",
                    selfInstanceId: inst.instanceId,
                    actorPid: pid,
                    action: eff.action,
                    sourceCardId: inst.cardId,
                    sourceColors: instColors(inst),
                    sourceType: getCard(inst.cardId).type,
                    sourceInstanceId: inst.instanceId,
                    effectDefId: eff.id,
                    onceClaim: { instanceId: inst.instanceId, effectId: eff.id },
                },
                run: () => {
                    if (!claimOnce(state, pid, inst, eff, "triggeredUsedTurn")) return
                    noteCoverage(eff, "onSelfSummonedByEffect")
                    resolveAction(state, pid, inst, eff.action, undefined, instColors(inst), getCard(inst.cardId).type, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId, eff.id)
                },
            })
        }
    }
    const takeover = opts?.takeover
    if (takeover !== undefined) {
        items.push({
            key: `${pid}:${inst.cardId}:takeover`,
            label: `${player.name}の${getCard(inst.cardId).name}（無効にして発揮する『召喚時』）`,
            skip: () => !isOnFieldAnyZone(player, inst.instanceId) || inst.waiting !== undefined,
            frame: { kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", triggerOnly: true, takeover, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}), ...(summoningPaid ? { paidCost: true as const } : {}) } },
            run: () => fireSummonTrigger(state, pid, inst, false, undefined, false, paidWithSoulCore, paidOriginalCost, false, takeover, summoningPaid),
        })
    }
    const checks: EventBurstCheck[] = []
    // ⚠️ こちらは **spirits だけ**でよい：下で発火させる fieldEvent は
    // 「自分の**スピリット**が召喚されたとき」（BS08海底に眠りし古代都市など）なので、
    // 合体した状態で出たブレイヴは対象にならない（合体スピリットは既に場にいたものが状態を変えただけ）。
    // 単体でスピリットとして召喚されたブレイヴは field.spirits に入るので、そちらは対象になる
    // アルティメットも召喚の出来事を起こす。受け手が主体の種別で絞る（fieldEvent・burst とも既定はスピリットだけ）
    // 召喚フラグはこの召喚ぶんを読み取ってすぐ消す（召喚時効果の中で起きた無償召喚へ親の summoningPaid 等が漏れるのを防ぐ。BS38-RVX05-2）
    const summoningBySoku = state.summoningBySoku === true
    const summoningFromHand = state.summoningFromHand === true
    delete state.summoningBySoku
    delete state.summoningFromHand
    delete state.summoningPaid
    delete state.summoningPaidZero
    const stillOnField = (): boolean => [...player.field.spirits, ...player.field.ultimates].some((s) => s.instanceId === inst.instanceId)
    if (!state.winner && stillOnField()) {
        // 【不死】による召喚も「召喚」なのでこのイベントを起こす。byFushi は
        // 「【不死】の効果で召喚されたとき」（BS09-013ミミズクロ）を絞り込むためだけに渡す
        // eventColors に召喚されたスピリットの色を渡す（fieldEvent.colorFilter が
        // 「自分の**青の**スピリットが召喚されたとき」を絞れるようにする。BS09-002フタバニア）
        const summonedInfo = {
            families: getAllFamilies().filter((f) => spiritHasFamily(state, pid, inst, f)),
            // costFilter用：**カード静的なコスト（本来のコスト）**。軽減後の支払いコストではない（BS13-003カメレオプス）
            costs: [getCard(inst.cardId).cost],
            byFushi,
            // そのターンの最初の召喚か（BS31-091-1。fieldEvent.firstSummonOfTurn が読む）
            firstSummonOfTurn,
            // 召喚の由来（【招雷】は "shorai"。051-1 の「かわりに」・082-1 のトラッシュ誘発が読む）
            summonedBy: inst.summonedBy,
            // 効果による召喚か（F55A-6：BS55-023 のバースト条件無視発動が読む）
            ...(summonedByEffect(inst) ? { byEffect: true as const } : {}),
            // 【神速】による召喚か（doSummon が立てる。BS11-065 満天の牧草地Lv2）
            bySoku: summoningBySoku,
            // 《継召》での召喚か。keishoExcludedCardIds は手札からの通常召喚のたびに上書きされるので、手札からの召喚に限って読む
            byKeisho: summoningFromHand && (state.keishoExcludedCardIds?.length ?? 0) > 0,
            // 手札からの召喚か（doSummon / summonFreeFromHandIndex が立てる。BS11-X05 魔導双神ジェミナイズ）
            fromHand: summoningFromHand,
            summonedFrom: inst.summonedFrom,
            paidCost: summoningPaid,
            paidWithSoulCore: paidWithSoulCore === true,
            // 召喚されたスピリットがバニラ（効果の記述を持たない）かどうか（BS10-080炎の結晶石Lv2）
            vanilla: instIsVanilla(inst),
            // 器AG：summonedSpiritAsTarget指定時に、召喚されたスピリット自身をactionTargetIdとして渡す
            // （selfMode:"source"と組み合わせ、self=発生源自身・target=召喚されたスピリットを両立させる。BS13-053モクバオー）
            sourceInstanceId: inst.instanceId,
            // ownSpiritSummoned の bySelfEffectOnly 用：この召喚を起こした効果の発生源（BS45-008-3）
            ...(inst.summonedByEffectSourceId !== undefined ? { effectSourceInstanceId: inst.summonedByEffectSourceId } : {}),
        }
        // anySpiritSummoned は両陣営から見える版。subjectSide で主体の陣営を絞る（BS18-064）
        const events = [
            { pid, event: "ownSpiritSummoned" as const },
            { pid, event: "anySpiritSummoned" as const },
            { pid: opponentOf(pid), event: "anySpiritSummoned" as const },
        ]
        const colors = instColors(inst)
        for (const ev of events) {
            // byOwnEffect は「その出来事を見る側（ev.pid）の効果で召喚された」印（BS50-X11【神域】の byOwnEffectOnly が読む）
            const info = { ...summonedInfo, ...(summonedByEffect(inst) && (inst.summonedByEffectActor ?? pid) === ev.pid ? { byOwnEffect: true as const } : {}) }
            fireFieldEventTriggers(state, ev.pid, ev.event, { pid, inst }, colors, undefined, undefined, info, undefined, undefined, undefined, undefined, items)
            checks.push({ pid: ev.pid, event: ev.event, subject: { pid, cardId: inst.cardId }, colors, info })
        }
        collectTrashReturnOnEvent(state, { event: "opponentSummoned", pid: opponentOf(pid), subject: inst }, items)
    }
    if (!state.winner && stillOnField() && instKind(inst) === "ultimate") {
        items.push(...ownSummonedHandItems(state, pid, "ultimateSummoned"))
        items.push(...opponentBattlerSummonedOrKourinedHandItems(state, opponentOf(pid), "ultimate"))
    }
    // 特定のカード名の自分のスピリットが召喚されたとき（BSC25-028・Q11953）
    if (!state.winner && stillOnField() && instKind(inst) === "spirit") {
        items.push(...ownSummonedHandItems(state, pid, "spiritSummoned", undefined, inst.cardId, inst))
        items.push(...opponentBattlerSummonedOrKourinedHandItems(state, opponentOf(pid), "spirit"))
    }
    // 相手がバースト効果以外で1コストも支払わずにスピリットを召喚したとき（S10・BS51-055-1。Q8093・Q8094）。
    // 召喚されたスピリットの『召喚時』と同じ列に並べ、ターンプレイヤーが順序を選ぶ
    if (!state.winner && stillOnField() && instKind(inst) === "spirit" && getCard(inst.cardId).type !== "brave" && opts?.paidZero === true && opts?.burst !== true && !byBurst) {
        items.push(...opponentSummonedWithoutPayingHandItems(state, opponentOf(opts?.actorPid ?? inst.summonedByEffectActor ?? pid)))
    }
    // 【招雷】で召喚されたスピリットの『召喚時』と同じ列に並ぶ（BS25-063）
    if (!state.winner && stillOnField() && inst.summonedBy === "shorai") items.push(...ownSummonedHandItems(state, pid, "shoraiSummoned"))
    // 自分のブレイヴが召喚されたとき（合体した状態＝ダイレクトブレイヴも含むので isOnFieldAnyZone で見る。
    // stillOnField は spirits/ultimates だけなので合体ブレイヴを取りこぼす）。系統は引数で運ぶ（BS30-X02-1）
    if (!state.winner && isOnFieldAnyZone(player, inst.instanceId) && getCard(inst.cardId).type === "brave") {
        const families = getAllFamilies().filter((f) => spiritHasFamily(state, pid, inst, f))
        items.push(...ownSummonedHandItems(state, pid, "braveSummoned", families, inst.cardId))
        items.push(...ownBraveSummonedHandKourinItems(state, pid, inst, families))
        items.push(...opponentBraveSummonedHandItems(state, opponentOf(pid), inst, families))
    }
    // 自分の効果でスピリット/ブレイヴが召喚されたとき（手札からの通常の召喚だけ除く。F25・BS34-044-1）
    if (!state.winner && isOnFieldAnyZone(player, inst.instanceId) && (instKind(inst) === "spirit" || getCard(inst.cardId).type === "brave") && summonedByEffect(inst)) {
        items.push(...ownSummonedHandItems(state, pid, "ownEffectSpiritOrBraveSummoned"))
        // 相手の効果によってスピリット/ブレイヴが召喚された後（N1・BS39-009）。
        // 召喚された個体はバースト判定の引数（info）で運び、state の一時欄に置かない（原則3）
        const effectActorPid = state.currentEffectSource?.pid ?? pid
        const summonedByEffectId = state.currentEffectSource?.effectId
        // 相手の効果でスピリットが召喚されたとき、手札の無償使用マジック（BS43-090-1）も『召喚時』と同じ列に並ぶ（Q25554）。【神速】も「効果で召喚」（Q270）
        if (instKind(inst) === "spirit") {
            items.push(...opponentEffectSpiritSummonedHandMagicItems(state, opponentOf(effectActorPid)))
        }
        // フィールドの「相手のスピリットが相手の効果で召喚されたとき」（CB04-031-1）。合体した状態で出たブレイヴはスピリットの召喚ではない
        if (stillOnField()) {
            fireFieldEventTriggers(state, opponentOf(effectActorPid), "opponentEffectSummoned", { pid, inst }, instColors(inst), undefined, undefined, undefined, undefined, undefined, undefined, undefined, items)
        }
        checks.push({
            pid: opponentOf(effectActorPid),
            event: "opponentEffectSummoned",
            subject: { pid, cardId: inst.cardId },
            colors: instColors(inst),
            info: {
                byOpponentEffect: true,
                summonedInstanceId: inst.instanceId,
                ...(summonedByEffectId !== undefined ? { summonedByEffectId } : {}),
                // 「この効果で相手のバーストは発動できない」（SJ19-05・06）：効果の持ち主の相手はこの召喚をきっかけに発動できない
                ...(opts?.forbidOpponentBurst === true ? { burstForbiddenFor: opponentOf(effectActorPid) } : {}),
            },
        })
    }
    if (!state.winner && opts?.oracleHandled !== true && isOnFieldAnyZone(player, inst.instanceId)) {
        items.push(...collectOracle(state, oracleArrivalItems(state, pid, [inst], "summonOrKourin", [])))
        items.push(...collectUnseal(state, unsealSummonItems(state, pid, [inst], [])))
    }
    return { checks, summoningPaid }
}

// 召喚の後半。段ごとに進め、選択待ちが立ったら続きの段を積んで止まる（以前は止まらずに走り、選択の上書き・順序の逆転が起きた。#437 F5）
export function finishSummonSequence(state: GameState, pid: PlayerId, inst: CardInstance, tail: SummonTail): void {
    const player = state.players[pid]
    // 効果の中なら、トラッシュからの召喚・手札に戻る段（2〜3）は誘発なので出口の列へ回す。出口で解くフレームは end を持つ
    const holdId = tail.end === undefined ? heldEffectId(state) : undefined
    const stillOnField = (): boolean => player.field.spirits.some((s) => s.instanceId === inst.instanceId)
    const stages: (() => void)[] = [
        // 「anyBraveSummoned」（BS12-061剣の誕生地）：**両陣営**どちらかのブレイヴが召喚されたとき。
        // ownSpiritSummonedと違い、field.spirits（スピリット状態）だけでなくfield.combinedBraves
        // （ダイレクトブレイヴ）に入った場合も対象にするため isOnFieldAnyZone で判定する
        () => {
            if (!isOnFieldAnyZone(player, inst.instanceId) || getCard(inst.cardId).type !== "brave") return
            const byEffect = summonedByEffect(inst)
            fireFieldEventTriggers(state, pid, "anyBraveSummoned", { pid, inst }, undefined, undefined, undefined, { paidCost: tail.paidCost, paidWithSoulCore: tail.paidWithSoulCore === true, ...(byEffect ? { byEffect: true as const } : {}) })
        },
        () => {
            if (!isOnFieldAnyZone(player, inst.instanceId) || getCard(inst.cardId).type !== "brave") return
            const byEffect = summonedByEffect(inst)
            fireFieldEventTriggers(state, opponentOf(pid), "anyBraveSummoned", { pid, inst }, undefined, undefined, undefined, { paidCost: tail.paidCost, paidWithSoulCore: tail.paidWithSoulCore === true, ...(byEffect ? { byEffect: true as const } : {}) })
        },
        // トラッシュにあるカードの「〜が召喚されたとき、コストを支払わずに召喚できる」
        // （kind:"trashSummonOnNameSummoned"。BS11-004 プロミネンスワイバーン）
        () => {
            if (stillOnField()) tryTrashSummonOnNameSummoned(state, pid, inst)
        },
        () => returnTrashOnNameSummoned(state, pid, inst, tail.paidCost, "summoned"),
        // トラッシュにあるカードの「【招雷】で自分のスピリットが召喚されたとき〜手札に戻る」
        // （kind:"trashReturnOnShoraiSummon"。BS25-082）
        () => {
            if (stillOnField()) tryTrashReturnOnShoraiSummon(state, pid, inst)
        },
        // 天使長ファニム：召喚した側（pid）から見た相手が summonedExhaustGrant を持つ間、
        // 召喚されたこのスピリットは疲労する
        () => {
            const exhaustSuppCtx = summonedByEffect(inst) ? suppressionContextFromEffect(pid, tail.paidCost, getCard(inst.cardId), inst.summonedBy, state.currentEffectSource) : undefined
            const grantSource = stillOnField() ? summonedExhaustGrantSource(state, opponentOf(pid), inst, exhaustSuppCtx) : null
            if (grantSource)
                exhaustSpirit(state, pid, inst, {
                    kind: "effect",
                    source: {
                        actorPid: opponentOf(pid),
                        sourceType: getCard(grantSource.cardId).type,
                        sourceColors: instColors(grantSource),
                        sourceInstanceId: grantSource.instanceId,
                        sourceCardId: grantSource.cardId,
                        extraSourceTypes: undefined,
                        scope: "area",
                        pierce: null,
                    },
                })
        },
    ]
    const last = tail.end ?? stages.length
    for (let i = tail.stage; i < last; i++) {
        if (state.winner) return
        if (holdId !== undefined && (i === 2 || i === 3)) {
            if (i === 2 && hasTrashSummonTrigger(state, pid, inst, tail.paidCost)) {
                holdDerived(state, holdId, [{
                    key: `${pid}:${inst.cardId}:trash`,
                    label: `${getCard(inst.cardId).name}の召喚に対するトラッシュのカード`,
                    frame: { kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", tail: { ...tail, stage: 2, end: 4 } } },
                    run: () => {},
                }])
            }
            continue
        }
        stages[i]!()
        if (state.pendingChoice && i + 1 < last) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", tail: { ...tail, stage: i + 1 } } }])
            return
        }
    }
    if (tail.end === undefined && tail.soulCoreTrashed === true && !state.winner) {
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "summonSequence", tail: { ...tail, stage: last } } }])
            return
        }
        resolveSoulCoreTrashedHandItems(state, [pid], tail.presentedOppSoulCoreHand !== undefined ? { [pid]: tail.presentedOppSoulCoreHand } : undefined)
    }
}

// 「『自分のエンドステップ』に、この効果で召喚したスピリットを〜する」の記録（手札・トラッシュからの召喚で共用）
function scheduleAtEndStep(state: GameState, owner: PlayerId, inst: CardInstance, opts: { atEndStep?: EffectAction; sourceCardId?: string } | undefined): void {
    if (opts?.atEndStep === undefined) return
    state.turnEndActions = [
        ...(state.turnEndActions ?? []),
        { ownerPid: owner, action: opts.atEndStep, atEndStep: true, selfInstanceId: inst.instanceId, ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}) },
    ]
}

export function summonFreeFromHandIndex(
    state: GameState,
    owner: PlayerId,
    sourceName: string,
    handIndex: number,
    skipTensho?: true,
    opts?: {
        payCost?: true
        effectPay?: Exclude<EffectPay, "free"> // 効果による召喚の支払い（{ fixed: N }・{ as: N }・"cost" 等。SHINKOURIN_PARTS §2）
        payRequirement?: "soulCore" // 召喚コストの支払いに[ソウルコア]を含めることが条件（F55）
        fullReduction?: true // payCost 併用：軽減すべてを満たしたものとして扱う（BS31-061-1）
        paidAsIf?: number // payCost 併用：通常のコストのうち支払ったものとして扱う量（BS22-073）
        costOverride?: number // payCost 併用：総コストの置き換え（「コスト◯として召喚できる」。軽減はさらに効く。BS30-X02-1）
        skipOnSummon?: true
        skipOracle?: true
        effectSourceColors?: readonly Color[]
        destroyAtBattleEnd?: true
        forbidOpponentBurst?: true // この効果の召喚をきっかけにする相手のバーストは発動できない（SJ19-05・06）
        atEndStep?: EffectAction // 『自分のエンドステップ』に、召喚した個体を self として解決する（CB04-053）
        sourceCardId?: string // atEndStep の発生源のカード
        paySources?: PaySource[]
        surchargeBatch?: true // 複数体を同時に召喚する効果の1体（余分は1回だけ。summonSurcharge.ts）
        // 召喚経路の記録（CardInstance.summonedBy）。
        // summon{from:"hand"}アクションからは action.summonedBy ?? "freeEffect" が渡る（26系【Fチェンジ】は"fchange"）
        summonedBy?: string
        exhausted?: true // 疲労状態で召喚する（moveCards の exhausted。#1557）
        // 指定時は**ダイレクトブレイヴ**（doSummonのbraveTargetInstanceIdと同じ結果になるようにする。
        // 維持コアを置かない・field.combinedBravesへ入れる・host.braveRefsで参照する。BS10-096最後の優勝旗）
        braveTargetInstanceId?: string
        braveChoice?: BraveCombineChoice // 合体先選択の進行（#1476）。無い＝まだ聞いていない（対話・候補ありなら入口で聞く）。"spirit"／{hostId}＝決まっている
        conditionExhaustChoice?: SummonConditionExhaustChoice // 召喚条件を疲労で無視する発生源の選択の進行（SD36-005）。無い＝まだ聞いていない（対話・候補2つ以上なら入口で聞く）
        ultimateTollChoice?: EffectUltimateSummonTollChoice // N7：効果によるアルティメット召喚の追加コストでデッキ下に戻すアルティメットの選択進行（BS39-045）
        lifeTollChoice?: "asked" | "paid" // globalConstraint "lifeToll"（gate:"summon"：SD40-001）の確認進行
        freePreludeDone?: true // 効果による手札召喚時の summonPrelude（onFreeSummon:"ask"）の確認済み
        preludeTargets?: SummonPreludeTarget[] // 無償召喚・効果召喚時に選んだ summonPrelude の対象・コア配分
        extraExcludeTrashIndices?: number[] // kind:"summonExtraExclude"（CB06-041）：トラッシュからゲームから除外するカード（選択進行中も含む）
        handCostIndices?: number[] // summonHandCost.ts：手札から払うカード（選択進行中も含む）
        placeCores?: number // 置くコアの選択待ちで選ばれた数（summonCores.ts）
        placeSoulCore?: true // フィールドの[ソウルコア]を置くコアに充てた（effectCostPay の soulCoreToMaintain）
        paidWithSoulCore?: true // 置くコアの待ちでコストに[ソウルコア]を使った（#1489。costPaid のときは paySources が来ないため）
        costPaid?: true // payCost のコストは置くコアの待ちで払い済み
        reserveOnly?: true // payCost のコストと置くコアをリザーブだけで払う（BS12-075）
        sourceKeep?: SourceCoreKeep // 発生源自身からは keepCores 個を下回って取れない（summon の sourceKeepLevel）
        declinable?: true // 任意の召喚：支払いの選択待ちで「召喚しない」を選べる
        zone?: "hand" | "tegamoto" | "tegamotoFaceDown" // F9：手元からの効果召喚（summonFreeFromTegamotoIndex）／W49-19：裏向き手元（BS49-CP01）。手札からの召喚として扱わない
        then?: EffectAction // 召喚成立後に続けて解決する効果（BS33-020）
        thenTargetInstanceId?: string // then へ渡すイベント対象ID（BSC23-CP02）
        takeover?: SummonEffectRef // 相手から引き取った『召喚時』効果を、召喚した個体の召喚時効果として発揮する（P17-17）
        millDeckCount?: number // F12：選択待ちで確定・破棄済みのデッキ破棄枚数
        asPaidOriginalCost?: true // 無償召喚を「本来のコストを支払ったものとして」扱う（BS36-X01・Q5935）
        keywordResolvedRecord?: KeywordResolvedRecord // 【進化】【超進化】等の解決完了記録（keywordResolved.ts）
        byEffectActorPid?: PlayerId // 召喚効果の持ち主（相手の効果で自分のカードが召喚される場合。省略時は持ち主本人）
        ignoreSummonCondition?: true // 召喚条件を無視する（BSC32-026 等）
        presentedSummonGrants?: import("../types/effectAction").PresentedSummonGrant[] // F0911-27：提示時効果で予約した期間つき効果
    },
): void {
    const player = state.players[owner]
    const zone = opts?.zone ?? "hand"
    const summonZone: "hand" | "tegamoto" = zone === "hand" ? "hand" : "tegamoto"
    const zoneCards = zone === "hand" ? player.hand : zone === "tegamotoFaceDown" ? player.tegamotoFaceDown : player.tegamoto
    const cardId = zoneCards[handIndex]
    if (cardId === undefined) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const effectPay: EffectPay = opts?.effectPay ?? (opts?.payCost ? (opts.costOverride !== undefined ? { as: opts.costOverride } : "cost") : "free")
    const isPaid = isEffectPayPaid(effectPay)
    const denial = summonDenial(state, { pid: owner, cardId, from: summonZone, cause: "effect", braveTargetInstanceId: opts?.braveTargetInstanceId, ...(isPaid ? { paid: true as const } : {}), ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}), ...(opts?.ignoreSummonCondition ? { ignoreCondition: true as const } : {}) })
    if (denial) {
        log(state, `${sourceName}：${denial}：${getCard(cardId).name}を召喚できなかった。`)
        return
    }
    const card = getCard(cardId)
    const payConditionExhaust =
        opts?.ignoreSummonCondition === true
            ? () => {}
            : paySummonConditionIgnoreByExhaust(state, owner, card, summonZone, summonConditionExhaustChosenId(opts?.conditionExhaustChoice))
    const payUltimateToll = payEffectUltimateSummonToll(state, owner, card, opts?.ultimateTollChoice)
    // 選択待ち（発生源・合体先）から同じ召喚を再開する action の共通部
    const resumeBase = {
        type: "summonFreeIndexInternal" as const,
        zone,
        index: handIndex,
        ...(opts?.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        ...(skipTensho ? { skipTensho } : {}),
        ...(opts?.skipOnSummon ? { skipOnSummon: true as const } : {}),
        ...(opts?.skipOracle ? { skipOracle: true as const } : {}),
        ...(opts?.effectSourceColors !== undefined ? { effectSourceColors: [...opts.effectSourceColors] } : {}),
        ...(opts?.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
        ...(opts?.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}),
        ...(opts?.atEndStep !== undefined ? { atEndStep: opts.atEndStep, ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}) } : {}),
        ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}),
        ...(opts?.byEffectActorPid !== undefined ? { byEffectActorPid: opts.byEffectActorPid } : {}),
        ...(opts?.exhausted ? { exhausted: true as const } : {}),
        ...(opts?.payCost ? { payCost: true as const } : {}),
        ...(opts?.effectPay !== undefined ? { effectPay: opts.effectPay } : {}),
        ...(opts?.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
        ...(opts?.payRequirement ? { payRequirement: opts.payRequirement } : {}),
        ...(opts?.fullReduction ? { fullReduction: true as const } : {}),
        ...(opts?.costOverride !== undefined ? { costOverride: opts.costOverride } : {}),
        ...(opts?.paidAsIf !== undefined ? { paidAsIf: opts.paidAsIf } : {}),
        ...(opts?.reserveOnly ? { reserveOnly: true as const } : {}),
        ...(opts?.sourceKeep !== undefined ? { sourceKeep: opts.sourceKeep } : {}),
        ...(opts?.surchargeBatch ? { surchargeBatch: true as const } : {}),
        ...(opts?.declinable ? { declinable: true as const } : {}),
        ...(opts?.then !== undefined ? { then: opts.then } : {}),
        ...(opts?.takeover !== undefined ? { takeover: opts.takeover } : {}),
        ...(opts?.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: opts.thenTargetInstanceId } : {}),
        ...(opts?.placeCores !== undefined ? { placeCores: opts.placeCores } : {}),
        ...(opts?.placeSoulCore ? { placeSoulCore: true as const } : {}),
        ...(opts?.paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
        ...(opts?.costPaid ? { costPaid: true as const } : {}),
        ...(opts?.millDeckCount !== undefined ? { millDeckCount: opts.millDeckCount } : {}),
        ...(opts?.braveChoice !== undefined ? { braveChoice: opts.braveChoice } : {}),
        ...(opts?.conditionExhaustChoice !== undefined ? { conditionExhaustChoice: opts.conditionExhaustChoice } : {}),
        ...(opts?.ultimateTollChoice !== undefined ? { ultimateTollChoice: opts.ultimateTollChoice } : {}),
        ...(opts?.lifeTollChoice !== undefined ? { lifeTollChoice: opts.lifeTollChoice } : {}),
        ...(opts?.freePreludeDone ? { freePreludeDone: true as const } : {}),
        ...(opts?.preludeTargets !== undefined ? { preludeTargets: opts.preludeTargets } : {}),
        ...(opts?.extraExcludeTrashIndices !== undefined ? { extraExcludeTrashIndices: opts.extraExcludeTrashIndices } : {}),
        ...(opts?.handCostIndices !== undefined ? { handCostIndices: opts.handCostIndices } : {}),
        ...(opts?.keywordResolvedRecord !== undefined ? { keywordResolvedRecord: opts.keywordResolvedRecord } : {}),
        ...(opts?.presentedSummonGrants !== undefined && opts.presentedSummonGrants.length > 0 ? { presentedSummonGrants: opts.presentedSummonGrants } : {}),
    }
    // globalConstraint "lifeToll"（gate:"summon"：SD40-001）：ライフのコアをボイドに置くか確認
    if (askEffectSummonLifeTollChoice(state, owner, card, zone, (lifeTollChoice) => ({ ...resumeBase, lifeTollChoice }), null, opts?.lifeTollChoice) !== "proceed") return
    const extraCost = askSummonExtraCosts(state, owner, card, opts ?? {}, (answer) => ({ ...resumeBase, ...answer }))
    if (extraCost === "asked") return
    // 召喚条件を疲労で無視できる発生源が2つ以上あるときはどれを疲労させるか選ばせる
    // （SD36-005。維持コア・コストの判定より前に聞く）
    if (opts?.ignoreSummonCondition !== true && opts?.conditionExhaustChoice === undefined) {
        const asked = askSummonConditionExhaustChoice(state, owner, card, summonZone, { ...resumeBase, conditionExhaustChoice: "asked" }, null)
        if (asked) return
    }
    // N7（BS39-045）：効果によるアルティメット召喚の追加コスト（デッキ下に戻すアルティメット）が複数候補なら選ばせる
    if (askEffectUltimateSummonTollChoice(state, owner, card, (ultimateTollChoice) => ({ ...resumeBase, ultimateTollChoice }), null, opts?.ultimateTollChoice)) return
    // 合体先選択の共通ゲート（#1476）：対話あり・ブレイヴ・候補ありで、合体先が
    // まだ決まっていなければ、維持コア・コストの判定より前に必ず聞く。
    // 決まっている経路（moveCards・bravesOnly・プレイヤー操作・合体先固定）は
    // braveChoice:"spirit"／{hostId}（または braveTargetInstanceId）を渡して素通りする
    if (opts?.braveTargetInstanceId === undefined && opts?.braveChoice === undefined) {
        const asked = askBraveCombineChoice(state, owner, cardId, { ...resumeBase, braveChoice: "asked" }, null, { sourceName })
        if (asked) return
    }
    const braveChoiceHost = braveChoiceHostId(opts?.braveChoice)
    if (opts?.braveTargetInstanceId === undefined && braveChoiceHost !== undefined) {
        opts = { ...opts, braveTargetInstanceId: braveChoiceHost }
    }
    let freePreludeTargets = opts?.preludeTargets
    let freePreludeDone = opts?.freePreludeDone
    if (zone === "hand" && freePreludeDone !== true) {
        const pre = askFreeSummonPrelude(state, owner, cardId, handIndex, { ...resumeBase, ...(opts?.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: opts.braveTargetInstanceId } : {}) })
        if (pre.status === "asked") return
        freePreludeDone = true
        if (pre.preludeTargets !== undefined) freePreludeTargets = pre.preludeTargets
    }
    // ダイレクトブレイヴは維持コア0（placeCores明示時は任意に置いてホストへ移す：Q21005）
    const isDirectBrave = opts?.braveTargetInstanceId !== undefined, maintain = opts?.placeCores ?? (isDirectBrave ? 0 : summonMinCores(state, owner, card))
    const payCostActive = isPaid && !isTriggerCounterFree(state, owner, opts?.summonedBy)
    const reducible = isEffectPayReducible(effectPay)
    const srcColors: readonly Color[] = opts?.effectSourceColors ?? (opts?.sourceCardId !== undefined ? getCard(opts.sourceCardId).colors : [])
    const suppCtx = suppressionContextFromEffect(owner, isPaid, card, opts?.summonedBy, state.currentEffectSource)
    const preludeSetCost = zone === "hand" && freePreludeTargets !== undefined && freePreludeTargets.length > 0 ? summonPreludeSetCost(state, owner, cardId, freePreludeTargets, { zone: "hand", index: -1 }) : undefined
    const mergedCostOverride = opts?.costOverride === undefined ? preludeSetCost : preludeSetCost === undefined ? opts.costOverride : Math.min(opts.costOverride, preludeSetCost)
    const costAt = (n: number) =>
        payCostActive
            ? resolveEffectPay(state, owner, card, effectPay, {
                  fromHand: zone === "hand",
                  fullReduction: opts?.fullReduction === true,
                  ...(summonZone === "tegamoto" ? { origin: "tegamoto" as const } : {}),
                  ...(mergedCostOverride !== undefined ? { costOverride: mergedCostOverride } : {}),
                  effectSummon: true,
                  millDeckCount: n,
                  lastMovedCount: lastMovedCount(state),
                  summonSuppression: suppCtx,
                  ...(opts?.paidAsIf !== undefined ? { paidAsIf: opts.paidAsIf } : {}),
                  effectSourceColors: srcColors,
              }).cost
            : 0
    let millDeckCount = opts?.millDeckCount ?? 0
    if (payCostActive && reducible && !opts?.costPaid && opts?.placeCores === undefined && opts?.paySources === undefined && opts?.millDeckCount === undefined) {
        const millResume = {
            type: "summonFreeIndexInternal" as const,
            zone,
            index: handIndex,
            ...(opts?.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            ...(skipTensho ? { skipTensho } : {}),
            ...(opts?.skipOnSummon ? { skipOnSummon: true as const } : {}),
            ...(opts?.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(opts?.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}),
            ...(opts?.atEndStep !== undefined ? { atEndStep: opts.atEndStep, ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}) } : {}),
            ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}),
        ...(opts?.byEffectActorPid !== undefined ? { byEffectActorPid: opts.byEffectActorPid } : {}),
            ...(opts?.exhausted ? { exhausted: true as const } : {}),
            ...(opts?.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: opts.braveTargetInstanceId } : {}),
            ...(opts?.braveChoice !== undefined ? { braveChoice: opts.braveChoice } : {}),
            ...(opts?.conditionExhaustChoice !== undefined ? { conditionExhaustChoice: opts.conditionExhaustChoice } : {}),
            ...(opts?.ultimateTollChoice !== undefined ? { ultimateTollChoice: opts.ultimateTollChoice } : {}),
            ...(freePreludeDone ? { freePreludeDone: true as const } : {}),
            ...(freePreludeTargets !== undefined ? { preludeTargets: freePreludeTargets } : {}),
            ...extraCost,
            payCost: true as const,
            ...(opts?.effectPay !== undefined ? { effectPay: opts.effectPay } : {}),
            ...(opts?.takeover !== undefined ? { takeover: opts.takeover } : {}),
            ...(opts?.payRequirement ? { payRequirement: opts.payRequirement } : {}),
            ...(opts?.fullReduction ? { fullReduction: true as const } : {}),
            ...(opts?.costOverride !== undefined ? { costOverride: opts.costOverride } : {}),
            ...(opts?.paidAsIf !== undefined ? { paidAsIf: opts.paidAsIf } : {}),
            ...(opts?.reserveOnly ? { reserveOnly: true as const } : {}),
                ...(opts?.sourceKeep !== undefined ? { sourceKeep: opts.sourceKeep } : {}),
            ...(opts?.declinable ? { declinable: true as const } : {}),
        }
        const millRes = askSummonMillCount({
            state,
            pid: owner,
            card,
            costAt,
            resume: millResume,
            reserveOnly: opts?.reserveOnly === true,
            sourceKeep: opts?.sourceKeep,
            declinable: opts?.declinable === true,
            from: zone === "hand" ? "hand" : zone === "tegamoto" || zone === "tegamotoFaceDown" ? "tegamoto" : "other",
            ...(opts?.braveTargetInstanceId !== undefined ? { payableAt: (c: number) => summonPayable(state, owner, card, c, 0, summonVoidToll(state, card, owner, suppCtx), 0, { ...opts, payCost: true as const }) } : {}),
        })
        if (millRes.status === "suspended") return
        if (millRes.status === "unpayable") {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return
        }
        if (millRes.status === "done") millDeckCount = millRes.millDeckCount
    }
    const fullCost = costAt(millDeckCount)
    const cost = opts?.costPaid ? 0 : fullCost
    const soulForCond = opts?.ignoreSummonCondition !== true && isPaid && !opts?.costPaid && card.type === "ultimate" && summonConditionIgnoreNeedsSoulCore(state, owner, card, summonZone, true)
    const requireSoul = soulForCond || (isPaid && !opts?.costPaid && opts?.payRequirement === "soulCore")
    if (requireSoul && cost < 1) {
        log(state, `${sourceName}：コストが0のため[ソウルコア]を支払いに使えず、${card.name}を召喚できなかった。`)
        return
    }
    const askCores = isPaid && !opts?.costPaid && opts?.placeCores === undefined && opts?.paySources === undefined && state.interactiveTargets
    const fromField = (opts?.paySources ?? []).reduce((sum, s) => sum + s.count, 0)
    // ボイドの通行料はリザーブからだけ払う（BS22-012）。払える見込みは通行料を引いたリザーブで見る
    const voidToll = isPaid ? summonVoidToll(state, card, owner, suppCtx) : 0 // 無償の経路は canPay…/payFree… が通行料も扱う
    const payOpts = isPaid ? { ...opts, payCost: true as const } : opts
    let short = !voidTollPayable(state, owner, voidToll)
    if (!short) {
        player.reserve -= voidToll
        short = askCores ? summonCoreOptions(state, owner, card, cost, opts?.reserveOnly === true, requireSoul, opts?.sourceKeep, isDirectBrave).length === 0 : !summonPayable(state, owner, card, cost, maintain, 0, fromField, payOpts, requireSoul)
        player.reserve += voidToll
    }
    if (short) {
        log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
        return
    }
    // 余分の支払い元を選ばせる待ち。払ったあと同じ召喚を再開する（呼び出し側からは「召喚されなかった」ように見えるが、待ちが立っている）
    const resume = {
        type: "summonFreeIndexInternal" as const,
        zone,
        index: handIndex,
        ...(opts?.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        ...(skipTensho ? { skipTensho } : {}),
        ...(opts?.skipOnSummon ? { skipOnSummon: true as const } : {}),
        ...(opts?.skipOracle ? { skipOracle: true as const } : {}),
        ...(opts?.effectSourceColors !== undefined ? { effectSourceColors: [...opts.effectSourceColors] } : {}),
        ...(opts?.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
        ...(opts?.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}),
        ...(opts?.atEndStep !== undefined ? { atEndStep: opts.atEndStep, ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}) } : {}),
        ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}),
        ...(opts?.byEffectActorPid !== undefined ? { byEffectActorPid: opts.byEffectActorPid } : {}),
        ...(opts?.exhausted ? { exhausted: true as const } : {}),
        ...(opts?.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: opts.braveTargetInstanceId } : {}),
        ...(opts?.braveChoice !== undefined ? { braveChoice: opts.braveChoice } : {}),
        ...(opts?.conditionExhaustChoice !== undefined ? { conditionExhaustChoice: opts.conditionExhaustChoice } : {}),
        ...(opts?.ultimateTollChoice !== undefined ? { ultimateTollChoice: opts.ultimateTollChoice } : {}),
        ...(freePreludeDone ? { freePreludeDone: true as const } : {}),
        ...(freePreludeTargets !== undefined ? { preludeTargets: freePreludeTargets } : {}),
        ...extraCost,
        ...(isPaid ? { payCost: true as const, costPaid: true as const } : {}),
        ...(opts?.effectPay !== undefined ? { effectPay: opts.effectPay } : {}),
        ...(opts?.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
        ...(opts?.fullReduction ? { fullReduction: true as const } : {}),
        ...(opts?.costOverride !== undefined ? { costOverride: opts.costOverride } : {}),
        ...(opts?.paidAsIf !== undefined ? { paidAsIf: opts.paidAsIf } : {}),
        ...(opts?.reserveOnly ? { reserveOnly: true as const } : {}),
                ...(opts?.sourceKeep !== undefined ? { sourceKeep: opts.sourceKeep } : {}),
        ...(opts?.declinable ? { declinable: true as const } : {}),
        ...(opts?.then !== undefined ? { then: opts.then } : {}),
        ...(opts?.takeover !== undefined ? { takeover: opts.takeover } : {}),
        ...(opts?.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: opts.thenTargetInstanceId } : {}),
        ...(millDeckCount > 0 || opts?.millDeckCount !== undefined ? { millDeckCount } : {}),
        ...(opts?.keywordResolvedRecord !== undefined ? { keywordResolvedRecord: opts.keywordResolvedRecord } : {}),
    }
    if (askCores && askSummonCores(state, owner, card, cost, resume, false, opts?.reserveOnly === true, opts?.declinable === true, requireSoul, opts?.sourceKeep, false, isDirectBrave)) return
    if (!isPaid && opts?.placeCores === undefined && voidToll === 0) {
        const owed = surchargeOwed(state, owner, card, opts?.surchargeBatch === true, true, srcColors, suppCtx)
        if (askSummonCores(state, owner, card, owed, resume, owed > 0, opts?.reserveOnly === true, opts?.declinable === true, false, opts?.sourceKeep, false, isDirectBrave)) return
    }
    if (!isPaid && askSurchargePay(state, owner, card, opts?.surchargeBatch === true, maintain, resume, { declinable: opts?.declinable === true, reserveOnly: opts?.reserveOnly === true, sourceKeep: opts?.sourceKeep, effectSourceColors: srcColors, summonSuppression: suppCtx })) return
    const paidOriginalCost = opts?.asPaidOriginalCost === true || (effectPay === "cost" && isOriginalSummonCost(state, owner, card, { fromHand: zone === "hand", ...(zone === "tegamoto" || zone === "tegamotoFaceDown" ? { origin: zone } : {}), forceFullReduction: opts?.fullReduction === true, ...(mergedCostOverride !== undefined ? { costOverride: mergedCostOverride } : {}), effectSummon: true, millDeckCount }))
    if (zone === "hand") takeFromHand(state, owner, handIndex)
    else zoneCards.splice(handIndex, 1)
    paySummonExtraCosts(state, owner, card, extraCost, zone === "hand" ? { hand: handIndex } : {})
    if (zone === "hand" && freePreludeTargets !== undefined && freePreludeTargets.length > 0) {
        executeSummonPreludes(state, owner, cardId, freePreludeTargets, 0, undefined, undefined, { zone: "hand", index: -1 })
    }
    if (voidToll > 0) payVoidToll(state, owner, card, suppCtx)
    // フィールドのコアはコスト優先で充当し、余りを置くコアへ回す（payCost が面倒を見る。
    // 支払い元が維持コア割れしたらそこで消滅する）。無償のときは余分をここで払う
    const autoPlan = isPaid && opts?.paySources === undefined ? summonPayPlan(state, owner, cost + maintain, opts?.reserveOnly === true, requireSoul, opts?.sourceKeep, maintain) : undefined
    let placedFromField = 0
    let soulMaintain = opts?.placeSoulCore === true && maintain >= 1 && soulCoreInReserve(player)
    let soulTrashed = false
    if (isPaid && autoPlan) {
        ;({ placedFromField, soulMaintain, soulTrashed } = payAutoPlan(state, owner, cost, maintain, autoPlan, requireSoul))
    } else if (isPaid) {
        ;({ placedFromField, soulTrashed } = payCostWithSoul(state, owner, cost, opts?.paySources, maintain))
    } else {
        const paid = payFreeSummonSurchargeKeeping(state, owner, card, opts?.surchargeBatch === true, maintain - (soulMaintain ? 1 : 0), opts?.reserveOnly === true, opts?.sourceKeep, srcColors, suppCtx)
        placedFromField = paid?.placedFromField ?? 0
        soulMaintain = soulMaintain || (paid?.soulMaintain ?? false)
    }
    const soulToPlace = soulMaintain || (opts?.placeSoulCore === true && maintain >= 1 && soulCoreInReserve(player)) || reserveSoulCoreMustBePlaced(player, maintain - placedFromField)
    player.reserve -= maintain - placedFromField - (soulToPlace ? 1 : 0)
    if (zone === "hand") state.summoningFromHand = true // 効果による手札からの召喚（fieldEvent.fromHandOnly。BS11-X05）。手元からは手札召喚にしない（F9）
    if (isPaid) state.summoningPaid = true
    if (fullCost === 0) state.summoningPaidZero = true // 実際に払った召喚コスト0（S10・Q8093）
    if (!paySummonLifeToll(state, owner, cardId, { from: zone, cause: "effect" })) return
    payConditionExhaust()
    payUltimateToll()
    const summonScope = currentRecordScope(state)
    const inst = createSummoned(state, owner, cardId, maintain, summonZone, opts?.summonedBy, opts?.exhausted, opts?.byEffectActorPid ?? owner)
    const summonedEffColors = srcColors.length > 0 ? srcColors : state.currentEffectSource?.cardId !== undefined ? getCard(state.currentEffectSource.cardId).colors : []
    if (summonedEffColors.length > 0) inst.summonedByEffectColors = [...summonedEffColors]
    recordSummoned(state, [inst.instanceId], summonScope)
    if (opts?.keywordResolvedRecord !== undefined) {
        opts.keywordResolvedRecord.summonedInstanceIds.push(inst.instanceId)
        opts.keywordResolvedRecord.arrivedInstanceIds.push(inst.instanceId)
    }
    if (soulToPlace) placeSoulCoreOnSummoned(player, inst)
    if (opts?.skipOnSummon) inst.noOnSummon = true
    if (opts?.skipOracle) inst.noOracle = true
    if (opts?.destroyAtBattleEnd) inst.destroyAtBattleEnd = true
    scheduleAtEndStep(state, owner, inst, opts)
    // ダイレクトブレイヴ：field.spiritsではなくfield.combinedBravesへ入れ、ホストがbraveRefsで参照する
    // （placeSummonedSpiritの合体分岐と同じ処理。二重に書かずここへ寄せる）
    const braveHost =
        opts?.braveTargetInstanceId === undefined
            ? undefined
            : allBraveHosts(player).find((sp) => sp.instanceId === opts.braveTargetInstanceId)
    if (braveHost !== undefined) {
        attachBrave(state, owner, braveHost, inst, { summoned: true })
    } else {
        placeSummonedOnField(state, owner, inst)
    }
    // F0911-27（CB11-002-e2 Q13971・Q13972）：提示時効果で予約した期間つき効果を、召喚された個体に場に出た時点で付ける
    if (opts?.presentedSummonGrants !== undefined) {
        for (const grant of opts.presentedSummonGrants) {
            recordTimed(state, {
                content: grant.content,
                target: { kind: "instance", instanceId: inst.instanceId },
                until: grant.duration,
                ownerPid: owner,
                ...(grant.whileCondition !== undefined ? { whileCondition: grant.whileCondition } : {}),
                ...(grant.endsOnCardSwap ? { endsOnCardSwap: true as const } : {}),
                ...(grant.sourceCardId !== undefined ? { sourceCardId: grant.sourceCardId } : {}),
            })
        }
    }
    const braveNote =
        braveHost !== undefined ? `${getCard(braveHost.cardId).name}に合体させて` : ""
    log(
        state,
        `${player.name}は${sourceName}の効果で、${zone === "tegamoto" ? "手元から" : zone === "tegamotoFaceDown" ? "裏向きの手元から" : ""}${braveNote}${card.name}を` +
            (isPaid ? `コスト${fullCost}を支払って召喚した。` : "コストを支払わずに召喚した。") +
            (skipTensho ? "（【転召】させずに召喚した）" : ""),
    )
    // 【転召】は**コストを支払わない召喚でも必ず行う**（公式Q&A 2024-10-31：BS02ディバインウィンドで
    // 転召持ちを召喚しても転召は無視できない）。
    // skipTensho指定時のみ例外（BS08雷帝竜騎レイブリッツ／X002極龍帝ジーク・ソル・フリード：
    // 「【転召】させずに召喚できる」の明記あり）
    if (!state.winner && !skipTensho) resolveTensho(state, owner, inst, false, true)
    // 【超進化】などで召喚されたスピリットへ、元の合体スピリットのブレイヴをそのまま合体させる（FC2-1c・CB03-CP01-2。召喚時効果より前に合体完了する：Q20987・Q20988）
    if (!state.winner && !state.pendingChoice && opts?.summonedBy !== undefined) {
        applyFollowBraveOnKeywordSummon(state, owner, inst, opts.summonedBy)
    }
    // ⚠️ **これも「召喚」なので、召喚時効果と「召喚されたとき」の誘発が発揮される**（2026-08-17 修正）。
    // 以前はどちらも呼ばず「召喚時効果は発揮されない」とログに出していたが、
    // 対象26枚のどのカードにも効果文にその制限は書かれていない
    // （実プレイで X002 極龍帝ジーク・ソル・フリードの召喚時効果から出したスピリットの
    //  召喚時効果が出ないと報告されて発覚）。転召の対象選択で中断したら、doSummon と同じく
    // summonSequence として積み直して選択の解決後に合流する
    // skipOnSummon は召喚されたスピリット自身の召喚時効果だけを止める（inst.noOnSummon を fireSummonSequence が読む）。
    // ほかのカードの「召喚されたとき」・トラッシュからの戻りは通常どおり出す（2026-11-08 ユーザー確認。旧：2026-08-17 は全部止めていた）
    const paidWithSoulCore = isPaid && (opts?.paidWithSoulCore === true || opts?.paySources?.some((s) => s.includeSoulCore === true) === true || soulTrashed)
    const seqFrame = { kind: "action" as const, selfInstanceId: inst.instanceId, action: { type: "summonSequence" as const, ...(opts?.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}), ...(opts?.takeover !== undefined ? { takeover: opts.takeover } : {}), ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}), ...(soulTrashed ? { soulCoreTrashed: true as const } : {}), ...(paidOriginalCost ? { paidOriginalCost: true as const } : {}) }, ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}) }
    if (opts?.then && !state.winner) {
        const thenFrame = {
            kind: "action" as const,
            selfInstanceId: inst.instanceId,
            actorPid: owner,
            action: opts.then,
            ...(opts.thenTargetInstanceId !== undefined ? { targetInstanceId: opts.thenTargetInstanceId } : {}),
            sourceColors: card.colors,
            sourceType: card.type,
            sourceCardId: card.cardId,
            sourceInstanceId: inst.instanceId,
        }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [thenFrame])
            pushResumeFrames(state, [seqFrame])
        } else {
            resolveAction(state, owner, inst, opts.then, opts.thenTargetInstanceId, card.colors, card.type, undefined, undefined, card.cardId, undefined, undefined, inst.instanceId)
            if (!state.winner) {
                if (state.pendingChoice) pushResumeFrames(state, [seqFrame])
                else fireSummonSequence(state, owner, inst, false, paidWithSoulCore, undefined, soulTrashed, undefined, paidOriginalCost, undefined, undefined, opts?.takeover, undefined, undefined, opts?.forbidOpponentBurst)
            }
        }
        return
    }
    if (state.pendingChoice) {
        pushResumeFrames(state, [seqFrame])
    } else {
        fireSummonSequence(state, owner, inst, false, paidWithSoulCore, undefined, soulTrashed, undefined, paidOriginalCost, undefined, undefined, opts?.takeover, undefined, undefined, opts?.forbidOpponentBurst)
    }
}

// F9：手元からの効果召喚。実行部は手札版と共通で、置き場だけが違う
// （手札召喚の印を付けない・軽減の fromHand を渡さない点は zone で分ける）
export function summonFreeFromTegamotoIndex(
    state: GameState,
    owner: PlayerId,
    sourceName: string,
    tegamotoIndex: number,
    skipTensho?: true,
    opts?: Parameters<typeof summonFreeFromHandIndex>[5],
): void {
    summonFreeFromHandIndex(state, owner, sourceName, tegamotoIndex, skipTensho, { ...opts, zone: "tegamoto" })
}

// W49-19：裏向きの手元からの効果召喚（BS49-CP01）
export function summonFreeFromTegamotoFaceDownIndex(
    state: GameState,
    owner: PlayerId,
    sourceName: string,
    faceDownIndex: number,
    skipTensho?: true,
    opts?: Parameters<typeof summonFreeFromHandIndex>[5],
): void {
    summonFreeFromHandIndex(state, owner, sourceName, faceDownIndex, skipTensho, { ...opts, zone: "tegamotoFaceDown" })
}

// summonFromTrashFree 共通の召喚実行部：summonFreeFromHandIndexのトラッシュ版。
// 指定したトラッシュインデックスのスピリットを、維持コアのみリザーブから払ってフィールドへ配置する
// （onSummon効果は発揮させない）。プレイヤー選択（chosenCardIndex）・自動選択（コスト最大）どちらの経路からも呼ぶ
export function summonFreeFromTrashIndex(
    state: GameState,
    owner: PlayerId,
    sourceName: string,
    trashIndex: number,
    opts?: { payCost?: true; effectPay?: Exclude<EffectPay, "free">; grandwalkerPaySourceId?: string; opponentCorePayChoice?: "asked" | "own"; opponentCorePayOption?: string; effectDefId?: string; costOverride?: number; asPaidOriginalCost?: true; payRequirement?: "soulCore"; fullReduction?: true; paySources?: PaySource[]; skipOnSummon?: true; skipOracle?: true; effectSourceColors?: readonly Color[]; destroyAtBattleEnd?: true; atEndStep?: EffectAction; lv1CostZeroThisTurn?: true; sourceCardId?: string; summonedBy?: string; exhausted?: true; surchargeBatch?: true; placeCores?: number; placeSoulCore?: true; paidWithSoulCore?: true; costPaid?: true; reserveOnly?: true; sourceKeep?: SourceCoreKeep; braveTargetInstanceId?: string; braveChoice?: BraveCombineChoice; conditionExhaustChoice?: SummonConditionExhaustChoice; ultimateTollChoice?: EffectUltimateSummonTollChoice; lifeTollChoice?: "asked" | "paid"; extraExcludeTrashIndices?: number[]; handCostIndices?: number[]; declinable?: true; ignoreSummonCondition?: true; millDeckCount?: number; byEffectActorPid?: PlayerId; then?: EffectAction; thenTargetInstanceId?: string },
): void {
    const player = state.players[owner]
    const cardId = player.trashCards[trashIndex]
    if (cardId === undefined) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const effectPay: EffectPay = opts?.effectPay ?? (opts?.payCost ? (opts.costOverride !== undefined ? { as: opts.costOverride } : "cost") : "free")
    const isPaid = isEffectPayPaid(effectPay)
    const denial = summonDenial(state, { pid: owner, cardId, from: "trash", cause: "effect", braveTargetInstanceId: opts?.braveTargetInstanceId, ...(isPaid ? { paid: true as const } : {}), ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}), ...(opts?.ignoreSummonCondition ? { ignoreCondition: true as const } : {}) })
    if (denial) {
        log(state, `${sourceName}：${denial}：${getCard(cardId).name}を召喚できなかった。`)
        return
    }
    const card = getCard(cardId)
    const payConditionExhaust =
        opts?.ignoreSummonCondition === true
            ? () => {}
            : paySummonConditionIgnoreByExhaust(state, owner, card, "trash", summonConditionExhaustChosenId(opts?.conditionExhaustChoice))
    const payUltimateToll = payEffectUltimateSummonToll(state, owner, card, opts?.ultimateTollChoice)
    // 選択待ち（発生源・合体先）から同じ召喚を再開する action の共通部
    const resumeBase = {
        type: "summonFreeIndexInternal" as const,
        zone: "trash" as const,
        index: trashIndex,
        ...(opts?.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        ...(opts?.skipOnSummon ? { skipOnSummon: true as const } : {}),
        ...(opts?.skipOracle ? { skipOracle: true as const } : {}),
        ...(opts?.effectSourceColors !== undefined ? { effectSourceColors: [...opts.effectSourceColors] } : {}),
        ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}),
        ...(opts?.byEffectActorPid !== undefined ? { byEffectActorPid: opts.byEffectActorPid } : {}),
        ...(opts?.exhausted ? { exhausted: true as const } : {}),
        ...(opts?.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
        ...(opts?.atEndStep !== undefined ? { atEndStep: opts.atEndStep } : {}),
        ...(opts?.lv1CostZeroThisTurn ? { lv1CostZeroThisTurn: true as const } : {}),
        ...(opts?.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}),
        ...(opts?.payCost ? { payCost: true as const } : {}),
        ...(opts?.effectPay !== undefined ? { effectPay: opts.effectPay } : {}),
        ...(opts?.costOverride !== undefined ? { costOverride: opts.costOverride } : {}),
        ...(opts?.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
        ...(opts?.payRequirement ? { payRequirement: opts.payRequirement } : {}),
        ...(opts?.fullReduction ? { fullReduction: true as const } : {}),
        ...(opts?.reserveOnly ? { reserveOnly: true as const } : {}),
        ...(opts?.sourceKeep !== undefined ? { sourceKeep: opts.sourceKeep } : {}),
        ...(opts?.surchargeBatch ? { surchargeBatch: true as const } : {}),
        ...(opts?.declinable ? { declinable: true as const } : {}),
        ...(opts?.placeCores !== undefined ? { placeCores: opts.placeCores } : {}),
        ...(opts?.placeSoulCore ? { placeSoulCore: true as const } : {}),
        ...(opts?.paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
        ...(opts?.costPaid ? { costPaid: true as const } : {}),
        ...(opts?.millDeckCount !== undefined ? { millDeckCount: opts.millDeckCount } : {}),
        ...(opts?.braveChoice !== undefined ? { braveChoice: opts.braveChoice } : {}),
        ...(opts?.conditionExhaustChoice !== undefined ? { conditionExhaustChoice: opts.conditionExhaustChoice } : {}),
        ...(opts?.ultimateTollChoice !== undefined ? { ultimateTollChoice: opts.ultimateTollChoice } : {}),
        ...(opts?.lifeTollChoice !== undefined ? { lifeTollChoice: opts.lifeTollChoice } : {}),
        ...(opts?.extraExcludeTrashIndices !== undefined ? { extraExcludeTrashIndices: opts.extraExcludeTrashIndices } : {}),
        ...(opts?.handCostIndices !== undefined ? { handCostIndices: opts.handCostIndices } : {}),
        ...(opts?.then !== undefined ? { then: opts.then } : {}),
        ...(opts?.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: opts.thenTargetInstanceId } : {}),
    }
    // globalConstraint "lifeToll"（gate:"summon"：SD40-001）：ライフのコアをボイドに置くか確認
    if (askEffectSummonLifeTollChoice(state, owner, card, "trash", (lifeTollChoice) => ({ ...resumeBase, lifeTollChoice }), null, opts?.lifeTollChoice) !== "proceed") return
    const extraCost = askSummonExtraCosts(state, owner, card, opts ?? {}, (answer) => ({ ...resumeBase, ...answer }), null, [trashIndex])
    if (extraCost === "asked") return
    // 召喚条件を疲労で無視できる発生源が2つ以上あるときはどれを疲労させるか選ばせる（手札版と同じ）
    if (opts?.ignoreSummonCondition !== true && opts?.conditionExhaustChoice === undefined) {
        const asked = askSummonConditionExhaustChoice(state, owner, card, "trash", { ...resumeBase, conditionExhaustChoice: "asked" }, null)
        if (asked) return
    }
    // N7（BS39-045）：効果によるアルティメット召喚の追加コスト（デッキ下に戻すアルティメット）が複数候補なら選ばせる
    if (askEffectUltimateSummonTollChoice(state, owner, card, (ultimateTollChoice) => ({ ...resumeBase, ultimateTollChoice }), null, opts?.ultimateTollChoice)) return
    // 合体先選択の共通ゲート（#1476。手札版と同じ。維持コア・コストの判定より前に聞く）
    if (opts?.braveTargetInstanceId === undefined && opts?.braveChoice === undefined) {
        const asked = askBraveCombineChoice(state, owner, cardId, { ...resumeBase, braveChoice: "asked" }, null, { sourceName })
        if (asked) return
    }
    const braveChoiceHost = braveChoiceHostId(opts?.braveChoice)
    if (opts?.braveTargetInstanceId === undefined && braveChoiceHost !== undefined) {
        opts = { ...opts, braveTargetInstanceId: braveChoiceHost }
    }
    const isDirectBrave = opts?.braveTargetInstanceId !== undefined
    const lv1CostZero = opts?.lv1CostZeroThisTurn === true || isDirectBrave
    const maintain = opts?.placeCores ?? (lv1CostZero ? 0 : summonMinCores(state, owner, card))
    const reducible = isEffectPayReducible(effectPay)
    const srcColors: readonly Color[] = opts?.effectSourceColors ?? (opts?.sourceCardId !== undefined ? getCard(opts.sourceCardId).colors : [])
    const suppCtxTrashEarly = suppressionContextFromEffect(owner, isPaid, card, opts?.summonedBy, state.currentEffectSource)
    const costAt = (n: number) =>
        isPaid
            ? resolveEffectPay(state, owner, card, effectPay, {
                  viaSoryo: opts?.summonedBy === "soryo",
                  fromHand: false,
                  fullReduction: opts?.fullReduction === true,
                  origin: "trash",
                  effectSummon: true,
                  millDeckCount: n,
                  effectSourceColors: srcColors,
                  summonSuppression: suppCtxTrashEarly,
              }).cost
            : 0
    let millDeckCount = opts?.millDeckCount ?? 0
    if (isPaid && reducible && !opts?.costPaid && opts?.placeCores === undefined && opts?.paySources === undefined && opts?.millDeckCount === undefined) {
        const millResume = {
            type: "summonFreeIndexInternal" as const,
            zone: "trash" as const,
            index: trashIndex,
            ...(opts?.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            ...(opts?.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: opts.braveTargetInstanceId } : {}),
            ...(opts?.braveChoice !== undefined ? { braveChoice: opts.braveChoice } : {}),
            ...(opts?.conditionExhaustChoice !== undefined ? { conditionExhaustChoice: opts.conditionExhaustChoice } : {}),
            ...(opts?.ultimateTollChoice !== undefined ? { ultimateTollChoice: opts.ultimateTollChoice } : {}),
            ...(opts?.skipOnSummon ? { skipOnSummon: true as const } : {}),
            ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}),
        ...(opts?.byEffectActorPid !== undefined ? { byEffectActorPid: opts.byEffectActorPid } : {}),
            ...(opts?.exhausted ? { exhausted: true as const } : {}),
            ...(opts?.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(opts?.atEndStep !== undefined ? { atEndStep: opts.atEndStep } : {}),
            ...(opts?.lv1CostZeroThisTurn ? { lv1CostZeroThisTurn: true as const } : {}),
            ...(opts?.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}),
            payCost: true as const,
            ...(opts?.effectPay !== undefined ? { effectPay: opts.effectPay } : {}),
            ...(opts?.costOverride !== undefined ? { costOverride: opts.costOverride } : {}),
            ...(opts?.payRequirement ? { payRequirement: opts.payRequirement } : {}),
            ...(opts?.fullReduction ? { fullReduction: true as const } : {}),
            ...(opts?.sourceKeep !== undefined ? { sourceKeep: opts.sourceKeep } : {}),
            ...(opts?.declinable ? { declinable: true as const } : {}),
            ...(opts?.then !== undefined ? { then: opts.then } : {}),
            ...(opts?.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: opts.thenTargetInstanceId } : {}),
        }
        const millRes = askSummonMillCount({
            state,
            pid: owner,
            card,
            costAt,
            resume: millResume,
            reserveOnly: opts?.reserveOnly === true,
            sourceKeep: opts?.sourceKeep,
            declinable: opts?.declinable === true,
            viaSoryo: opts?.summonedBy === "soryo",
            from: "trash",
            ...(opts?.braveTargetInstanceId !== undefined ? { payableAt: (c: number) => summonPayable(state, owner, card, c, 0, summonVoidToll(state, card, owner, suppCtxTrashEarly), 0, { ...opts, payCost: true as const }) } : {}),
        })
        if (millRes.status === "suspended") return
        if (millRes.status === "unpayable") {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return
        }
        if (millRes.status === "done") millDeckCount = millRes.millDeckCount
    }
    const fullCost = costAt(millDeckCount)
    let cost = opts?.costPaid ? 0 : fullCost
    if (typeof effectPay === "object" && "fixedWithOpponentCores" in effectPay && !opts?.costPaid && opts?.placeCores === undefined && opts?.paySources === undefined) {
        const spec = effectPay.fixedWithOpponentCores
        const canPayOwn = summonPayable(state, owner, card, fullCost, maintain, summonVoidToll(state, card, owner, suppCtxTrashEarly), 0, { ...opts, payCost: true as const })
        const outcome = resolveOpponentCorePay(state, owner, sourceName, card, spec, {
            choice: opts?.opponentCorePayChoice,
            chosenOption: opts?.opponentCorePayOption,
            canPayOwn,
            makeResume: () => ({ ...resumeBase, opponentCorePayChoice: "asked" as const }),
            sourceCardId: opts?.sourceCardId,
            effectDefId: opts?.effectDefId,
        })
        if (outcome.mode === "asked") return
        if (outcome.mode === "paid") {
            cost = Math.max(0, cost - spec.cost)
        }
    }
    const soulForCond = isPaid && !opts?.costPaid && !opts?.ignoreSummonCondition && card.type === "ultimate" && summonConditionIgnoreNeedsSoulCore(state, owner, card, "trash", true)
    const requireSoul = soulForCond || (isPaid && !opts?.costPaid && opts?.payRequirement === "soulCore")
    if (requireSoul && cost < 1) {
        log(state, `${sourceName}：コストが0のため[ソウルコア]を支払いに使えず、${card.name}を召喚できなかった。`)
        return
    }
    const askCores = isPaid && !opts?.costPaid && opts?.placeCores === undefined && opts?.paySources === undefined && state.interactiveTargets
    const fromField = (opts?.paySources ?? []).reduce((sum, s) => sum + s.count, 0)
    const voidToll = isPaid ? summonVoidToll(state, card, owner, suppCtxTrashEarly) : 0
    const payOpts = isPaid ? { ...opts, payCost: true as const } : opts
    let gwPaySource: CardInstance | undefined
    if (typeof effectPay === "object" && "fromGrandwalker" in effectPay) {
        const gwCandidates = grandwalkerPaySources(state, owner, effectPay) ?? []
        if (gwCandidates.length === 0) {
            log(state, `${sourceName}：創界神ネクサスのコアが足りず${card.name}を召喚できなかった。`)
            return
        }
        if (opts?.grandwalkerPaySourceId !== undefined) {
            gwPaySource = gwCandidates.find((g) => g.instanceId === opts.grandwalkerPaySourceId)
            if (!gwPaySource) {
                log(state, `${sourceName}：創界神ネクサスのコアが足りず${card.name}を召喚できなかった。`)
                return
            }
        } else if (state.interactiveTargets && gwCandidates.length > 1) {
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：コア${effectPay.fromGrandwalker.count}個をボイドに置く創界神ネクサスを選んでください`,
                candidates: gwCandidates.map((g) => g.instanceId),
                optional: opts?.declinable === true,
                action: {
                    ...resumeBase,
                    ...(opts?.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: opts.braveTargetInstanceId } : {}),
                    ...(opts?.braveChoice !== undefined ? { braveChoice: opts.braveChoice } : {}),
                    ...(opts?.conditionExhaustChoice !== undefined ? { conditionExhaustChoice: opts.conditionExhaustChoice } : {}),
                    ...(opts?.ultimateTollChoice !== undefined ? { ultimateTollChoice: opts.ultimateTollChoice } : {}),
                    ...(opts?.lifeTollChoice !== undefined ? { lifeTollChoice: opts.lifeTollChoice } : {}),
                    grandwalkerPaySourceId: "asked",
                },
                selfInstanceId: null,
            })
            return
        } else {
            gwPaySource = [...gwCandidates].sort((a, b) => b.cores - a.cores)[0]
        }
    }
    if (askCores ? summonCoreOptions(state, owner, card, cost, opts?.reserveOnly === true, requireSoul, opts?.sourceKeep, lv1CostZero).length === 0 : !summonPayable(state, owner, card, cost, maintain, voidToll, fromField, payOpts, requireSoul)) {
        log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
        return
    }
    const resume = {
        type: "summonFreeIndexInternal" as const,
        zone: "trash" as const,
        index: trashIndex,
        ...(opts?.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        ...(opts?.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: opts.braveTargetInstanceId } : {}),
        ...(opts?.braveChoice !== undefined ? { braveChoice: opts.braveChoice } : {}),
        ...(opts?.conditionExhaustChoice !== undefined ? { conditionExhaustChoice: opts.conditionExhaustChoice } : {}),
        ...(opts?.ultimateTollChoice !== undefined ? { ultimateTollChoice: opts.ultimateTollChoice } : {}),
        ...extraCost,
        ...(opts?.skipOnSummon ? { skipOnSummon: true as const } : {}),
        ...(opts?.skipOracle ? { skipOracle: true as const } : {}),
        ...(opts?.effectSourceColors !== undefined ? { effectSourceColors: [...opts.effectSourceColors] } : {}),
        ...(opts?.summonedBy !== undefined ? { summonedBy: opts.summonedBy } : {}),
        ...(opts?.byEffectActorPid !== undefined ? { byEffectActorPid: opts.byEffectActorPid } : {}),
        ...(opts?.exhausted ? { exhausted: true as const } : {}),
        ...(opts?.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
        ...(opts?.atEndStep !== undefined ? { atEndStep: opts.atEndStep } : {}),
        ...(opts?.lv1CostZeroThisTurn ? { lv1CostZeroThisTurn: true as const } : {}),
        ...(opts?.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : {}),
        ...(isPaid ? { payCost: true as const, costPaid: true as const } : {}),
        ...(opts?.effectPay !== undefined ? { effectPay: opts.effectPay } : {}),
        ...(gwPaySource !== undefined ? { grandwalkerPaySourceId: gwPaySource.instanceId } : {}),
        ...(opts?.costOverride !== undefined ? { costOverride: opts.costOverride } : {}),
        ...(opts?.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
        ...(opts?.fullReduction ? { fullReduction: true as const } : {}),
        ...(opts?.sourceKeep !== undefined ? { sourceKeep: opts.sourceKeep } : {}),
        ...(opts?.declinable ? { declinable: true as const } : {}),
        ...(millDeckCount > 0 || opts?.millDeckCount !== undefined ? { millDeckCount } : {}),
        ...(opts?.then !== undefined ? { then: opts.then } : {}),
        ...(opts?.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: opts.thenTargetInstanceId } : {}),
    }
    if (askCores && askSummonCores(state, owner, card, cost, resume, false, opts?.reserveOnly === true, opts?.declinable === true, requireSoul, opts?.sourceKeep, false, lv1CostZero)) return
    const suppCtxTrash = suppressionContextFromEffect(owner, isPaid, card, opts?.summonedBy, state.currentEffectSource)
    if (!isPaid && opts?.placeCores === undefined && voidToll === 0) {
        const owed = surchargeOwed(state, owner, card, opts?.surchargeBatch === true, true, srcColors, suppCtxTrash)
        if (askSummonCores(state, owner, card, owed, resume, owed > 0, opts?.reserveOnly === true, opts?.declinable === true, false, opts?.sourceKeep, false, lv1CostZero)) return
    }
    if (!isPaid && askSurchargePay(state, owner, card, opts?.surchargeBatch === true, maintain, resume, { declinable: opts?.declinable === true, reserveOnly: opts?.reserveOnly === true, sourceKeep: opts?.sourceKeep, effectSourceColors: srcColors, summonSuppression: suppCtxTrash })) return
    const paidOriginalCost = opts?.asPaidOriginalCost === true || (effectPay === "cost" && isOriginalSummonCost(state, owner, card, { viaSoryo: opts?.summonedBy === "soryo", fromHand: false, forceFullReduction: opts?.fullReduction === true, origin: "trash", effectSummon: true, millDeckCount }))
    if (!paySummonBurstDiscardToll(state, owner, card, "trash", suppCtxTrash)) return
    if (takeFromTrash(state, owner, trashIndex, { effectOf: opts?.byEffectActorPid ?? owner, sourceCardId: state.currentEffectSource?.cardId ?? null }) === null) return
    paySummonExtraCosts(state, owner, card, extraCost, { trash: trashIndex })
    if (gwPaySource !== undefined && typeof effectPay === "object" && "fromGrandwalker" in effectPay) {
        gwPaySource.cores -= effectPay.fromGrandwalker.count
        log(state, `${player.name}は${getCard(gwPaySource.cardId).name}のコア${effectPay.fromGrandwalker.count}個をボイドに置いた。`)
    }
    if (voidToll > 0) payVoidToll(state, owner, card, suppCtxTrash)
    // フィールドのコアはコスト優先で充当し、余りを置くコアへ回す（payCost が面倒を見る）。無償のときは余分をここで払う
    const autoPlan = isPaid && opts?.paySources === undefined ? summonPayPlan(state, owner, cost + maintain, opts?.reserveOnly === true, requireSoul, opts?.sourceKeep, maintain) : undefined
    let placedFromField = 0
    let soulMaintain = opts?.placeSoulCore === true && maintain >= 1 && soulCoreInReserve(player)
    let soulTrashed = false
    if (isPaid && autoPlan) {
        ;({ placedFromField, soulMaintain, soulTrashed } = payAutoPlan(state, owner, cost, maintain, autoPlan, requireSoul))
    } else if (isPaid) {
        ;({ placedFromField, soulTrashed } = payCostWithSoul(state, owner, cost, opts?.paySources, maintain))
    } else {
        const paid = payFreeSummonSurchargeKeeping(state, owner, card, opts?.surchargeBatch === true, maintain - (soulMaintain ? 1 : 0), opts?.reserveOnly === true, opts?.sourceKeep, srcColors, suppCtxTrash)
        placedFromField = paid?.placedFromField ?? 0
        soulMaintain = soulMaintain || (paid?.soulMaintain ?? false)
    }
    player.reserve -= maintain - placedFromField - ((soulMaintain ||= reserveSoulCoreMustBePlaced(player, maintain - placedFromField)) ? 1 : 0)
    if (isPaid) state.summoningPaid = true
    if (fullCost === 0) state.summoningPaidZero = true // 実際に払った召喚コスト0（S10・Q8093）
    if (!paySummonLifeToll(state, owner, cardId, { from: "trash", cause: "effect" })) return
    payConditionExhaust()
    payUltimateToll()
    const summonScope = currentRecordScope(state)
    const inst = createSummoned(state, owner, cardId, maintain, "trash", opts?.summonedBy, opts?.exhausted, opts?.byEffectActorPid ?? owner)
    recordSummoned(state, [inst.instanceId], summonScope) // 手札からの召喚と同じく、直前に召喚した個体を残す（BS54-069）
    const summonedEffColors = srcColors.length > 0 ? srcColors : state.currentEffectSource?.cardId !== undefined ? getCard(state.currentEffectSource.cardId).colors : []
    if (summonedEffColors.length > 0) inst.summonedByEffectColors = [...summonedEffColors]
    if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
    if (opts?.skipOnSummon) inst.noOnSummon = true
    if (opts?.skipOracle) inst.noOracle = true
    const braveHost = opts?.braveTargetInstanceId === undefined ? undefined : allBraveHosts(player).find((sp) => sp.instanceId === opts.braveTargetInstanceId)
    if (braveHost !== undefined) attachBrave(state, owner, braveHost, inst, { summoned: true })
    else placeSummonedOnField(state, owner, inst)
    if (opts?.lv1CostZeroThisTurn) {
        recordTimed(state, { content: [{ type: "levelCostSet", level: 1, value: 0 }], target: { kind: "instance", instanceId: inst.instanceId }, until: "turn", ownerPid: owner })
    }
    // 器BS16：destroyAtBattleEnd（BS16-075スケープゴート）
    if (opts?.destroyAtBattleEnd) inst.destroyAtBattleEnd = true
    scheduleAtEndStep(state, owner, inst, opts)
    log(
        state,
        `${player.name}は${sourceName}の効果で、${braveHost !== undefined ? `${getCard(braveHost.cardId).name}に合体させて` : ""}トラッシュから${card.name}を` +
            (isPaid ? `コスト${fullCost}を支払って召喚した。` : "コストを支払わずに召喚した。"),
    )
    // 【転召】は**コストを支払わない召喚でも必ず行う**（公式Q&A 2024-10-31：BS02ディバインウィンドで
    // 転召持ちを召喚しても転召は無視できない）
    if (!state.winner) resolveTensho(state, owner, inst, false, true)
    // 手札版と同じく、これも「召喚」なので召喚時効果と「召喚されたとき」の誘発が発揮される（2026-08-17 修正）
    const paidWithSoulCore = isPaid && (opts?.paidWithSoulCore === true || opts?.paySources?.some((s) => s.includeSoulCore === true) === true || soulTrashed)
    const seqFrame = { kind: "action" as const, selfInstanceId: inst.instanceId, action: { type: "summonSequence" as const, ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}), ...(soulTrashed ? { soulCoreTrashed: true as const } : {}), ...(paidOriginalCost ? { paidOriginalCost: true as const } : {}) }, ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}) }
    if (opts?.then && !state.winner) {
        const thenFrame = {
            kind: "action" as const,
            selfInstanceId: inst.instanceId,
            actorPid: owner,
            action: opts.then,
            ...(opts.thenTargetInstanceId !== undefined ? { targetInstanceId: opts.thenTargetInstanceId } : {}),
            sourceColors: card.colors,
            sourceType: card.type,
            sourceCardId: card.cardId,
            sourceInstanceId: inst.instanceId,
        }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [thenFrame])
            pushResumeFrames(state, [seqFrame])
        } else {
            resolveAction(state, owner, inst, opts.then, opts.thenTargetInstanceId, card.colors, card.type, undefined, undefined, card.cardId, undefined, undefined, inst.instanceId)
            if (!state.winner) {
                if (state.pendingChoice) pushResumeFrames(state, [seqFrame])
                else fireSummonSequence(state, owner, inst, false, paidWithSoulCore, undefined, soulTrashed, undefined, paidOriginalCost)
            }
        }
        return
    }
    if (state.pendingChoice) {
        pushResumeFrames(state, [seqFrame])
    } else {
        fireSummonSequence(state, owner, inst, false, paidWithSoulCore, undefined, soulTrashed, undefined, paidOriginalCost)
    }
}

// summon{from:"hand"} の候補判定（色・系統・コスト等の絞り込み＋payCost指定時の支払い可否）。
// pay の checker（pay.ts）とこのハンドラで共有する（候補のずれ防止）
// 26系X06「手札のこのカードは、自分が【Fチェンジ】を発揮する時、自分か相手のライフがN以下なら、コストMにできる」
export function fchangeCostAs(state: GameState, owner: PlayerId, cardId: string): number | undefined {
    for (const e of getCard(cardId).effects) {
        if (e.kind !== "fchangeCostAs") continue
        const opp = owner === "p1" ? "p2" : "p1"
        if (Math.min(state.players[owner].life, state.players[opp].life) <= e.anyLifeAtMost) return e.cost
    }
    return undefined
}

export function summonFromHandFreeCandidateMatches(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "summon", from: "hand" }>,
    candidateId: string,
    zone: SummonZone = "hand",
): boolean {
    const player = state.players[owner]
    const selfFamily = action.sameFamilyAsSelf && self ? getCard(self.cardId).family : null
    const candidate = getCard(candidateId)
    if (action.onlyEventCard && !(action.onlyCardIds ?? []).includes(candidateId)) return false
    // BSC33-052-1：共有版（shared/rules/summonGate.ts）と同じ判定。変更を決める前は
    // 無償・有償のどちらかで召喚できるカードを候補にし、決めた後は選んだ側だけで判定する
    const rewriteKeyword = action.payCost ? null : keywordSummonPayRewriteKeyword(action.summonedBy)
    const rewrite = rewriteKeyword !== null && action.keywordPayRewrite === undefined
        ? keywordSummonPayRewrite(state, owner, rewriteKeyword)
        : null
    const rewrittenPay = typeof action.keywordPayRewrite === "object" ? action.keywordPayRewrite.pay : null
    const effSrc = state.currentEffectSource === undefined && self ? { pid: owner, type: getCard(self.cardId).type, cardId: self.cardId, instanceId: self.instanceId } : undefined
    const denialFor = (paid: boolean): string | null =>
        summonDenial(state, { pid: owner, cardId: candidateId, from: zone, cause: "effect", mayCombine: true, ...(paid ? { paid: true as const } : {}), ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}), ...(effSrc ? { effectSource: effSrc } : {}) })
    if (action.payCost || rewrittenPay !== null) {
        if (denialFor(true)) return false
    } else if (rewrite !== null) {
        if (denialFor(false) && (denialFor(true) || !keywordRewritePayable(state, owner, candidate, rewrite.pay, self, zone))) return false
    } else if (denialFor(false)) return false
    // bravesOnly指定時はスピリットカードでなく**ブレイヴカードだけ**が対象
    // （recoverSpiritFromTrash.bravesOnlyと同義。BS10-096最後の優勝旗）
    // 手札のアルティメットカードをスピリットカードとして扱う（BS29-051/054 の handAsSpiritCard）。
    // zone:"trash" のときは手札に無いので従来通り type で見る（「手札では」は手札だけの扱い）。
    // 候補は呼び出し側がそのゾーンから取るので、手札にあること自体はここでは見ない
    if (action.bravesOnly ? candidate.type !== "brave" : zone !== "hand" ? candidate.type !== "spirit" : !isSpiritCard(candidateId, false)) return false
    if (action.combinableWithSelf && (!self || !braveCombinableWithHost(state, owner, self, candidateId))) return false
    if (action.colorFilter !== undefined) {
        const wantedColors = Array.isArray(action.colorFilter) ? action.colorFilter : [action.colorFilter]
        if (!wantedColors.some((c) => cardHasColor(candidate, c, zone === "hand" ? "hand" : "other"))) return false
    }
    if (action.sameFamilyAsSelf) {
        if (!selfFamily) return false
        if (!cardHasFamily(state, owner, candidate, selfFamily)) return false
    }
    // familyFilter（配列＝OR）：selfの系統全部とのOR判定にしたくない場合の直接指定
    if (action.familyFilter !== undefined && !cardHasFamily(state, owner, candidate, action.familyFilter)) return false
    // costFilter：数値指定時はコストが完全一致するもののみ（BS05シーサーズ：コスト2）。
    // {max,min}指定時は範囲一致（BS06リクラメーション：コスト4以下）
    // 手札・トラッシュにある間のコスト置換（zoneCardCostAs）で候補判定を見る
    const candidateCost = zone === "hand" || zone === "trash" ? zoneCardCostAs(state, owner, candidate, zone) ?? candidate.cost : candidate.cost
    if (action.costFilter !== undefined) {
        const costFilter = action.costFilter
        const ok = (cost: number): boolean => (typeof costFilter === "number" ? cost === costFilter : matchesCostFilter(cost, costFilter))
        // 26系X06「手札のこのカードは、自分が【Fチェンジ】を発揮する時、自分か相手のライフがN以下なら、コストMにできる」
        const asCost = action.summonedBy === "fchange" ? fchangeCostAs(state, owner, candidateId) : undefined
        if (!ok(candidateCost) && (asCost === undefined || !ok(asCost))) return false
    }
    // symbolCount：手札のカードの印刷シンボル数がちょうど一致するもののみ
    if (action.symbolCount !== undefined && candidate.symbol.length !== action.symbolCount) return false
    // nameIncludes：カード名にこの文字列を含むもののみ（BS05ペンタン帝国）。付与名（nameAsGrant）込みで見る。
    // トラッシュは trashNameAs も読む trashCardNameMatches を通す（共有版 summonGate.ts と同じ判定）
    const candidateGrantedNames = grantedZoneNames(state, owner, candidateId)
    const candidateNameIncludes = (needle: string): boolean =>
        (zone === "trash" ? trashCardNameMatches(candidateId, needle, state) : candidate.name.includes(needle)) ||
        candidateGrantedNames.some((g) => g.includes(needle))
    if (action.nameIncludes !== undefined && !candidateNameIncludes(action.nameIncludes)) return false
    if (action.nameExcludes !== undefined && candidateNameIncludes(action.nameExcludes)) return false
    if (action.namePair !== undefined && !action.namePair.some((n) => !(action.namePairUsed ?? []).includes(n) && candidateNameIncludes(n))) return false
    // nameExcludesSelf（26系【Fチェンジ】の「異なるカード名」）：発生源自身のカード名を含む＝同じカード名のものを候補から外す
    if (action.nameExcludesSelf === true && self && candidateNameIncludes(getCard(self.cardId).name)) return false
    // maxCostFromOwnTrashCores：コスト上限が「自分のトラッシュにあるコアの数」（BS02ディバインウィンド）
    if (action.maxCostFromOwnTrashCores && candidateCost > player.trashCores) return false
    // keywordFilter：このキーワードエントリを静的に持つカードのみ（summonFromTrashFreeと同型。BS08雷帝竜騎レイブリッツ＝転召持ち）
    if (action.keywordFilter !== undefined && !hasKeyword(candidateId, action.keywordFilter)) return false
    // pick（F26）：候補を CardPick でさらに絞る。判定は moveCards と同じ matchesPick（チーム・【歌】の typeTag 等）
    if (action.pick !== undefined && !matchesPick(candidateId, action.pick, zone === "hand" || zone === "trash" ? candidateCost : undefined, self?.cardId, state, owner, undefined, zone === "hand" ? "hand" : undefined)) return false
    // payCost：通常の召喚コストを支払う効果では、払えないカードは最初から候補にしない
    // （選ばせてから「払えなかった」で不発にすると、ターンに1回の権利だけ失う）。
    // **リザーブだけでなくフィールドのコアも支払いに使える**（通常の召喚と同じ。paySources）。
    // 2026-08-23 まではリザーブだけで判定しており、盤面のコアでなら払えるカードが
    // 候補にすら出なかった（利用者報告。BS08空帝竜騎プラチナム等の帝竜騎サイクル6枚）
    if (action.payCost && !isTriggerCounterFree(state, owner, action.summonedBy) && !handSummonCostPayable(state, owner, candidate, action.costPaidAsIfCounter === undefined ? 0 : countEffectCounter(state, owner, opponentOf(owner), self, action.costPaidAsIfCounter), costSpendableField(state, owner), action.fullReduction === true, action.spiritStateOnly === true)) return false
    // 変更して有償で召喚する側は、支払い＋維持コアをリザーブとフィールドのコアで払える候補だけ
    if (rewrittenPay !== null && !keywordRewritePayable(state, owner, candidate, rewrittenPay, self, zone)) return false
    return true
}

// 書き換えた支払い（固定額1等）＋維持コア＋通行料を、リザーブとフィールドのコアで払えるか（共有版と同じ）
function keywordRewritePayable(
    state: GameState,
    owner: PlayerId,
    candidate: CardData,
    pay: Exclude<EffectPay, "free">,
    self: CardInstance | null,
    zone: SummonZone,
): boolean {
    const preludeCost = zone === "hand" && pay === "cost" ? freeSummonPreludeSetCost(state, owner, candidate.cardId) : undefined
    const { cost } = resolveEffectPay(state, owner, candidate, pay, {
        fromHand: zone === "hand",
        ...(preludeCost !== undefined ? { costOverride: preludeCost } : {}),
        effectSummon: true,
        effectSourceColors: self ? getCard(self.cardId).colors : [],
        summonSuppression: undefined,
    })
    const maintain = candidate.type === "brave" && braveCombineCandidates(state, owner, candidate.cardId).length > 0
        ? 0
        : summonMinCores(state, owner, candidate)
    const toll = summonVoidToll(state, candidate, owner, undefined)
    return voidTollPayable(state, owner, toll) && state.players[owner].reserve + costSpendableField(state, owner) >= cost + maintain + toll
}

// 【トリガーカウンター】でブレイヴを召喚するときだけ効く無償化（BS26-066）。通常の召喚・ほかの効果の召喚には効かない
const isTriggerCounterFree = (state: GameState, owner: PlayerId, summonedBy: string | undefined): boolean => summonedBy === "triggerCounter" && triggerCounterFree(state, owner, "brave")

// 効果による召喚を、置くコアの数を聞かずに払えるか（支払い元の指定があればそれで、無ければ summonPayPlan のおまかせで）。
// toll は呼び出し時点でまだリザーブに残っているボイドの通行料
export function summonPayable(state: GameState, owner: PlayerId, card: CardData, cost: number, maintain: number, toll: number, fromField: number, opts?: { payCost?: true; paySources?: PaySource[]; surchargeBatch?: true; reserveOnly?: true; sourceKeep?: SourceCoreKeep; effectSourceColors?: readonly Color[]; summonedBy?: string }, requireSoulForCost = false): boolean {
    if (!opts?.payCost) return canPayFreeSummonSurcharge(state, owner, card, maintain, opts?.surchargeBatch === true, opts?.reserveOnly === true, opts?.sourceKeep, opts?.effectSourceColors ?? [], suppressionContextFromEffect(owner, false, card, opts?.summonedBy, state.currentEffectSource))
    if (!voidTollPayable(state, owner, toll)) return false
    if (opts.paySources !== undefined) return state.players[owner].reserve - toll + fromField >= maintain + cost
    return summonPayPlan(state, owner, cost + maintain + toll, opts.reserveOnly === true, requireSoulForCost, opts.sourceKeep, maintain) !== null
}

// 煌臨元カードを有償（EffectPay）で召喚できるか（候補の絞り込み用。S1・BS46-036）
export function canPayKourinOriginSummon(state: GameState, owner: PlayerId, cardId: string, pay: EffectPay, effectSourceColors: readonly Color[]): boolean {
    if (!isEffectPayPaid(pay)) return true
    const card = getCard(cardId)
    const { cost } = resolveEffectPay(state, owner, card, pay, { fromHand: false, effectSummon: true, effectSourceColors, summonSuppression: undefined })
    const combineHosts = card.type === "brave" ? braveCombineCandidates(state, owner, cardId) : []
    const minMaintain = combineHosts.length > 0 ? 0 : summonMinCores(state, owner, card)
    const voidToll = summonVoidToll(state, card, owner, undefined)
    return voidTollPayable(state, owner, voidToll) && summonPayPlan(state, owner, cost + minMaintain + voidToll, false, false, undefined, minMaintain) !== null
}

// 煌臨元カードを召喚する（N1 dest:"summonFree"／S1 dest:"summon"）。
// カードは下から抜けてから場へ出る（二重に数えない）。選択待ち（合体先・置くコア）の間は
// まだ下にあり、resume（moveKourinOriginInternal）で同じ召喚を再開する。
// 戻り値：done＝召喚した／pending＝選択待ち／failed＝召喚できなかった（カードは下に残る）
export function summonFreeFromKourinOrigin(
    state: GameState,
    owner: PlayerId,
    sourceName: string,
    hostInstanceId: string,
    cardId: string,
    progress: { extraCost?: SummonExtraCostAnswer; braveChoice?: BraveCombineChoice; placeCores?: number; placeSoulCore?: true; paidWithSoulCore?: true; costPaid?: true; pay?: EffectPay; skipOnSummon?: true; exhausted?: boolean; originIndex?: number; effectSourceColors: readonly Color[] },
    makeResume: (progress: { braveChoice?: BraveCombineChoice; costPaid?: true; extraCost?: SummonExtraCostAnswer }) => EffectAction,
    deferTriggers?: { onSummoned: (inst: CardInstance) => void },
): "done" | "pending" | "failed" {
    const player = state.players[owner]
    const host = battlers(player).find((s) => s.instanceId === hostInstanceId)
    // 置くコアの選択でホストのコアをすべて使ってホストが消滅した再開（progress.placeCores あり）では、
    // ホストごとトラッシュへ移った直後の煌臨元カードを取り出して召喚を完了させる（BS43-X03 Q7038）
    const fromHost = host !== undefined && (host.kourinOrigins ?? []).includes(cardId)
    const fromTrashAfterDeplete = !fromHost && progress.placeCores !== undefined && player.trashCards.lastIndexOf(cardId) >= 0
    if (!fromHost && !fromTrashAfterDeplete) return "failed"
    const effectPay: EffectPay = progress.pay ?? "free"
    const isPaid = isEffectPayPaid(effectPay)
    const denial = summonDenial(state, { pid: owner, cardId, from: "kourinOrigin", cause: "effect", ...(isPaid ? { paid: true as const } : {}) })
    if (denial) {
        log(state, `${sourceName}：${denial}：${getCard(cardId).name}を召喚できなかった。`)
        return "failed"
    }
    const card = getCard(cardId)
    if (progress.braveChoice === undefined) {
        const asked = askBraveCombineChoice(state, owner, cardId, makeResume({ braveChoice: "asked" }), null, { sourceName })
        if (asked) return "pending"
    }
    const braveHostId = braveChoiceHostId(progress.braveChoice)
    const maintain = progress.placeCores ?? (braveHostId !== undefined ? 0 : summonMinCores(state, owner, card))
    const srcColors = progress.effectSourceColors
    const suppCtxKourin = suppressionContextFromEffect(owner, isPaid, card, undefined, state.currentEffectSource)
    const fullCost = isPaid ? resolveEffectPay(state, owner, card, effectPay, { fromHand: false, effectSummon: true, effectSourceColors: srcColors, summonSuppression: suppCtxKourin }).cost : 0
    const cost = progress.costPaid ? 0 : fullCost
    const voidToll = isPaid ? summonVoidToll(state, card, owner, suppCtxKourin) : 0
    // extraCost を渡さない呼び出し元は答えを運べないので自動で払う
    let extraCost: SummonExtraCostAnswer | undefined
    if (progress.extraCost !== undefined) {
        const answered = askSummonExtraCosts(state, owner, card, progress.extraCost, (a) =>
            makeResume({ ...(progress.braveChoice !== undefined ? { braveChoice: progress.braveChoice } : {}), ...(progress.costPaid ? { costPaid: true as const } : {}), extraCost: a }),
            null, fromTrashAfterDeplete ? [player.trashCards.lastIndexOf(cardId)] : undefined)
        if (answered === "asked") return "pending"
        extraCost = answered
    }
    const resume = makeResume({ ...(progress.braveChoice !== undefined ? { braveChoice: progress.braveChoice } : {}), ...(isPaid ? { costPaid: true as const } : {}), ...(extraCost !== undefined ? { extraCost } : {}) })
    if (isPaid && !progress.costPaid && progress.placeCores === undefined && state.interactiveTargets) {
        if (!voidTollPayable(state, owner, voidToll)) {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return "failed"
        }
        if (askSummonCores(state, owner, card, cost, resume, false, false, false, false, undefined, false, braveHostId !== undefined)) return "pending"
    }
    if (!isPaid && progress.placeCores === undefined) {
        const owed = surchargeOwed(state, owner, card, false, true, srcColors, suppCtxKourin)
        if (askSummonCores(state, owner, card, owed, resume, owed > 0, false, false, false, undefined, false, braveHostId !== undefined)) return "pending"
    }
    if (!isPaid && askSurchargePay(state, owner, card, false, maintain, resume, { effectSourceColors: srcColors, summonSuppression: suppCtxKourin })) return "pending"
    const autoPlan = isPaid && !progress.costPaid ? summonPayPlan(state, owner, cost + maintain + voidToll, false, false, undefined, maintain) : undefined
    if (isPaid) {
        if (!voidTollPayable(state, owner, voidToll)) {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return "failed"
        }
        if (!progress.costPaid && autoPlan === null) {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return "failed"
        }
        if (progress.costPaid && player.reserve < maintain) {
            log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
            return "failed"
        }
    } else if (!canPayFreeSummonSurcharge(state, owner, card, maintain, false, false, undefined, srcColors, suppCtxKourin)) {
        log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
        return "failed"
    }
    // 下から抜けてから場へ出す
    const removedTrashIndex = fromHost ? undefined : player.trashCards.lastIndexOf(cardId)
    if (fromHost) {
        const origins = host.kourinOrigins!
        const idx = progress.originIndex !== undefined && origins[progress.originIndex] === cardId ? progress.originIndex : origins.indexOf(cardId)
        origins.splice(idx, 1)
        if (origins.length === 0) delete host.kourinOrigins
    } else {
        // 召喚はトラッシュへ移る前から始まっているので、トラッシュで効果を受けない保護は掛からない
        takeFromTrash(state, owner, player.trashCards.lastIndexOf(cardId), "rule")
    }
    if (extraCost !== undefined) {
        paySummonExtraCosts(state, owner, card, extraCost, removedTrashIndex !== undefined ? { trash: removedTrashIndex } : {})
    } else {
        applyAutoSummonExtraExclude(state, owner, card)
        applySummonHandCost(state, owner, card)
    }
    refreshLevelAsOverrides(state)
    if (voidToll > 0) payVoidToll(state, owner, card, suppCtxKourin)
    let placedFromField = 0
    let soulMaintain = progress.placeSoulCore === true && maintain >= 1 && soulCoreInReserve(player)
    let soulTrashed = false
    if (isPaid && autoPlan) {
        ;({ placedFromField, soulMaintain, soulTrashed } = payAutoPlan(state, owner, cost, maintain, autoPlan, false))
    } else if (!isPaid) {
        const paid = payFreeSummonSurchargeKeeping(state, owner, card, false, maintain - (soulMaintain ? 1 : 0), false, undefined, srcColors, suppCtxKourin)
        placedFromField = paid?.placedFromField ?? 0
        soulMaintain = soulMaintain || (paid?.soulMaintain ?? false)
    }
    const soulToPlace = soulMaintain || (progress.placeSoulCore === true && maintain >= 1 && soulCoreInReserve(player))
    player.reserve -= maintain - placedFromField - (soulToPlace ? 1 : 0)
    if (isPaid) state.summoningPaid = true
    if (fullCost === 0) state.summoningPaidZero = true // 実際に払った召喚コスト0（S10・Q8093）
    const paidWithSoulCore = isPaid && (soulTrashed || progress.paidWithSoulCore === true)
    const inst = createSummoned(state, owner, cardId, maintain, "kourinOrigin", undefined, progress.exhausted === true ? true : undefined, owner)
    if (progress.skipOnSummon) inst.noOnSummon = true
    if (soulToPlace) placeSoulCoreOnSummoned(player, inst)
    const braveHost = braveHostId === undefined ? undefined : battlers(player).find((sp) => sp.instanceId === braveHostId)
    if (braveHost !== undefined) attachBrave(state, owner, braveHost, inst, { summoned: true })
    else placeSummonedOnField(state, owner, inst)
    log(state, `${player.name}は${sourceName}の効果で、煌臨元カードの${card.name}を${isPaid ? `コスト${fullCost}を支払って` : "コストを支払わずに"}召喚した。`)
    if (!state.winner) resolveTensho(state, owner, inst, false, true)
    if (deferTriggers !== undefined) {
        deferTriggers.onSummoned(inst)
        return "done"
    }
    const seqFrame = { kind: "action" as const, selfInstanceId: inst.instanceId, action: { type: "summonSequence" as const, ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}), ...(soulTrashed ? { soulCoreTrashed: true as const } : {}) }, ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}) }
    if (state.pendingChoice) {
        pushResumeFrames(state, [seqFrame])
    } else {
        fireSummonSequence(state, owner, inst, false, paidWithSoulCore, undefined, soulTrashed)
    }
    return "done"
}
