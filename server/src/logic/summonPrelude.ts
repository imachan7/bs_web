// 概念: kind:"summonPrelude"（召喚コスト支払いの前に選んだ対象を破壊・疲労させ、結果で召喚コストを下げる。N3：BS39-023-1・BS39-040-1）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { Color, GameAction, GameState, PaySource, PlayerId } from "../type"
import type { EffectAttempt } from "../../../shared/rules"
import { flashSummonPayableInstanceIds, grandwalkerPayTotal, normalWithSoulCoreEffect, onsokuFieldCoreCap, payAssistCandidates, reserveOrGrandwalkerEffect, trashCoreToFieldPayTotal } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { exSymbolsOfTrashCard, findSokuFreeSummonSource, summonSurcharge } from "../../../shared/cost"
import { battlers, instColors } from "../../../shared/rules/level"
import {
    defaultGrandwalkerCoreAllocations,
    preludeCoreAllocationsOf,
    preludeExhaustCause,
    preludeTargetKey,
    preludeTargetOf,
    summonCostWithPrelude,
    summonPreludeExhaustEffective,
    summonPreludeSetCost,
    summonPreludeSpecs,
    validateSummonPreludeForSummon,
    type SummonOrigin,
    type SummonPreludeTarget,
} from "../../../shared/rules/summonPrelude"
import { takeCoresFromGrandwalker } from "./grandwalker/cores"
import { suspend } from "./GameState"
import { requestChoice } from "./targeting"
import { summonVoidToll } from "../../../shared/rules/summonToll"
import { summonCostWithPayOff, summonPayOffOptions } from "../../../shared/summonPayOff"
import { validateSummonPayOff } from "./summonPayOff"
import { getCard, log } from "./GameState"
import { markOnceNameUsed } from "./oncePerTurn"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { takeLifeCores } from "./lifeCores"
import { payAutoPlan } from "./payCost"
import { destroyTargetsBatch } from "./removal"
import { exhaustSpirit } from "./state/exhaust"
import { notifyHandGained, queueHandReduced } from "./fieldEventTriggers"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { takeFromTrash } from "./zones/trash"
import { findExhaustPrevention, payExhaustPreventCost, preventExhaustByPay } from "./state/exhaustPrevent"
import { askSummonCores, summonCoreOptions, summonPayPlan } from "./summonCores"
import { summonConditionIgnoreNeedsSoulCore } from "./summonGate"
import { askTargetNegateIfNeeded, tryPayableTargetNegate } from "./targetNegate"

// 召喚前の疲労に対する「コストを払って防ぐ」確認の途中経過（state に置かず action / 引数で運ぶ）
export type SummonPreludeResolution = {
    decided: Record<string, "prevented" | "declined">
    targetNegateDeclined?: string[]
    repaid?: { placeCores: number; placeSoulCore?: true; paidWithSoulCore?: true }
}

// validateSummon 向け：payOff・summonPrelude の検証・破壊返還コア・assist 前の基本コスト計算をまとめる
export function validateSummonPreludeAndCost(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    opts: {
        preludeTargets: SummonPreludeTarget[] | undefined
        paySources: PaySource[] | undefined
        exReductionSymbols: Color[]
        fromTegamoto?: boolean | undefined
        fromTegamotoFaceDown?: boolean | undefined
        useOptionalCost?: number | undefined
        millDeckCount?: number | undefined
        flashTrashExcludeCount?: number | undefined
        viaShinsoku?: boolean | undefined
        sokuFree: boolean
        useSurchargeOnly: boolean
        payOffInstanceId: string | undefined
        payOffBlocked: boolean
        summonOrigin?: SummonOrigin
        payAllCost?: number // F47-33：この額で召喚コストすべてを支払う（余分コストも上乗せしない）
        excludeSymbolIds?: ReadonlySet<string>
        flashSummonEffectId?: string
    },
): { error: string } | { destroyIds: Set<string>; returned: { normal: number; soul: boolean }; costBeforeAssist: number } {
    const payOffCheck = validateSummonPayOff(state, pid, cardId, opts.payOffInstanceId, opts.payOffBlocked)
    if ("error" in payOffCheck) return payOffCheck
    const check = validateSummonPreludeForSummon(state, pid, cardId, opts.preludeTargets, opts.paySources, {
        exReductionSymbols: opts.exReductionSymbols,
        fromHand: true,
        ...(opts.fromTegamotoFaceDown === true ? { origin: "tegamotoFaceDown" as const } : opts.fromTegamoto === true ? { origin: "tegamoto" as const } : {}),
        ...(opts.useOptionalCost !== undefined ? { costOverride: opts.useOptionalCost } : {}),
        ...(opts.millDeckCount !== undefined && opts.millDeckCount > 0 ? { millDeckCount: opts.millDeckCount } : {}),
        ...(opts.flashTrashExcludeCount !== undefined && opts.flashTrashExcludeCount > 0 ? { flashTrashExcludeCount: opts.flashTrashExcludeCount } : {}),
        ...(opts.viaShinsoku === true ? { viaShinsoku: true } : {}),
        ...(opts.excludeSymbolIds !== undefined ? { excludeSymbolIds: opts.excludeSymbolIds } : {}),
        ...(opts.flashSummonEffectId !== undefined ? { flashSummonEffectId: opts.flashSummonEffectId } : {}),
    }, opts.summonOrigin)
    if ("error" in check) return check
    const card = getCard(cardId)
    const costBeforeAssist = opts.payAllCost !== undefined
        ? opts.payAllCost
        : opts.sokuFree
          ? 0
          : opts.useSurchargeOnly
            ? summonSurcharge(state, pid, card, false, [], undefined)
            : payOffCheck.payOff !== undefined
              ? summonCostWithPayOff(state, pid, cardId, payOffCheck.payOff, opts.exReductionSymbols)
              : check.cost
    return { destroyIds: check.destroyIds, returned: check.returned, costBeforeAssist }
}

// 盤面を動かす前に、summonPrelude で疲労させる相手がコストを払って防げるかを確認し、
// 防がれた場合は軽減0でコストを再計算して支払いを選び直させる（払えないときは召喚しなかったことにする）
export function prepareSummonPreludeBeforeMove(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    preludeTargets: SummonPreludeTarget[] | undefined,
    resumeAction: Extract<GameAction, { type: "summon" }> | undefined,
    resolution: SummonPreludeResolution | undefined,
): { status: "asked" | "aborted" } | { status: "proceed"; preventedKeys: ReadonlySet<string> | undefined; repaid: SummonPreludeResolution["repaid"] } {
    if (resolution?.repaid !== undefined) {
        const preventedKeys = new Set(Object.entries(resolution.decided).filter(([, v]) => v === "prevented").map(([k]) => k))
        return { status: "proceed", preventedKeys: preventedKeys.size > 0 ? preventedKeys : undefined, repaid: resolution.repaid }
    }
    // 召喚するカードの出どころは操作（resumeAction）の置き場＋番号で決める（#2559）。
    // 手元からの召喚では手札末尾に写しがあるので、その位置も渡して破棄候補から写しだけを外す
    const handCopyIndex = state.players[pid].hand.length - 1
    const origin: SummonOrigin =
        resumeAction?.fromTegamotoFaceDown === true
            ? { zone: "tegamotoFaceDown", index: resumeAction.handIndex, handCopyIndex }
            : resumeAction?.fromTegamoto === true
              ? { zone: "tegamoto", index: resumeAction.handIndex, handCopyIndex }
              : { zone: "hand", index: resumeAction?.handIndex ?? -1 }
    const specs = summonPreludeSpecs(state, pid, cardId, origin)
    if (specs.length === 0 || preludeTargets === undefined) {
        return { status: "proceed", preventedKeys: undefined, repaid: undefined }
    }
    const decided: Record<string, "prevented" | "declined"> = { ...(resolution?.decided ?? {}) }
    const targetNegateDeclined = new Set(resolution?.targetNegateDeclined ?? [])
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"

    for (const spec of specs) {
        if (spec.op !== "exhaust" || spec.side !== "opponent") continue
        const ids = preludeTargetOf(spec, preludeTargets)
        if (ids.length === 0) continue
        const cause = preludeExhaustCause(state, pid, spec)
        const sourceInst =
            spec.sourceInstanceId === null
                ? null
                : battlers(state.players[pid]).find((b) => b.instanceId === spec.sourceInstanceId) ??
                  nexusInstances(state.players[pid]).find((n) => n.instanceId === spec.sourceInstanceId) ??
                  null
        for (const id of ids) {
            const key = preludeTargetKey(spec, id)
            if (decided[key] !== undefined) continue
            const inst = battlers(state.players[oppPid]).find((b) => b.instanceId === id)
            if (!inst || !summonPreludeExhaustEffective(state, pid, spec, oppPid, inst)) {
                decided[key] = "declined"
                continue
            }
            if (!targetNegateDeclined.has(key) && cause.kind === "effect") {
                const attempt: EffectAttempt = {
                    op: "exhaust",
                    scope: cause.source.scope,
                    actorPid: pid,
                    ...(cause.source.sourceType !== undefined ? { sourceType: cause.source.sourceType } : {}),
                    ...(cause.source.sourceColors !== undefined ? { sourceColors: cause.source.sourceColors } : {}),
                    ...(cause.source.sourceInstanceId !== undefined ? { sourceInstanceId: cause.source.sourceInstanceId } : {}),
                    ...(cause.source.sourceCardId !== undefined ? { sourceCardId: cause.source.sourceCardId } : {}),
                    ...(cause.source.extraSourceTypes !== undefined ? { extraSourceTypes: cause.source.extraSourceTypes } : {}),
                }
                if (state.interactiveTargets && resumeAction !== undefined) {
                    const resume = {
                        type: "summonPreludeResumeInternal" as const,
                        summonerPid: pid,
                        summon: resumeAction,
                        decided: { ...decided },
                        ...(targetNegateDeclined.size > 0 ? { targetNegateDeclined: [...targetNegateDeclined] } : {}),
                        step: { kind: "targetNegate" as const, key, targetInstanceId: inst.instanceId },
                    }
                    if (askTargetNegateIfNeeded(state, oppPid, inst, attempt, resume, sourceInst, spec.sourceName)) {
                        return { status: "asked" }
                    }
                } else if (!state.interactiveTargets) {
                    if (tryPayableTargetNegate(state, oppPid, inst, attempt) !== null) {
                        decided[key] = "prevented"
                        continue
                    }
                }
                targetNegateDeclined.add(key)
            }
            if (cause.kind === "effect" && cause.source.sourceType !== undefined) {
                const preventCause = {
                    causePid: pid,
                    causeType: cause.source.sourceType,
                    sourceColors: cause.source.sourceColors,
                    effectSourceInstanceId: cause.source.sourceInstanceId,
                    sourceCardId: cause.source.sourceCardId,
                    extraSourceTypes: cause.source.extraSourceTypes,
                    scope: cause.source.scope,
                }
                if (state.interactiveTargets && resumeAction !== undefined) {
                    const resume = {
                        type: "summonPreludeResumeInternal" as const,
                        summonerPid: pid,
                        summon: resumeAction,
                        decided: { ...decided },
                        ...(targetNegateDeclined.size > 0 ? { targetNegateDeclined: [...targetNegateDeclined] } : {}),
                        step: { kind: "exhaustPrevent" as const, key },
                    }
                    if (preventExhaustByPay(state, oppPid, inst, preventCause, true, resume)) {
                        return { status: "asked" }
                    }
                } else if (!state.interactiveTargets) {
                    const found = findExhaustPrevention(state, oppPid, inst, preventCause)
                    if (found !== null) {
                        payExhaustPreventCost(state, oppPid, found.source, found.effect, inst)
                        decided[key] = "prevented"
                        continue
                    }
                }
            }
            decided[key] = "declined"
        }
    }

    const preventedKeys = new Set(Object.entries(decided).filter(([, v]) => v === "prevented").map(([k]) => k))
    if (preventedKeys.size === 0) {
        return { status: "proceed", preventedKeys: undefined, repaid: undefined }
    }

    // 相手が防いだ：その対象を軽減0として新しいコストを計算し直す
    const card = getCard(cardId)
    const mode = resumeAction?.mode ?? { kind: "normal" as const }
    const isSoku = mode.kind === "soku"
    const isSoulSoku = mode.kind === "soulSoku"
    const flashZone = resumeAction?.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : resumeAction?.fromTegamoto === true ? "tegamoto" : "hand"
    const payableFieldIds = mode.kind === "normal" ? null : flashSummonPayableInstanceIds(state, pid, cardId, flashZone)
    const isTrashCoreToField = mode.kind === "flashSummon" && mode.trashCoreToFieldPay === true
    // 【音速】（#2525）の選び直しでは、フィールドのコアは置くコアと余分コストまで使える（Q1026・Q1028。#2538）。
    // 召喚コストには回せないので、リザーブ限定ではなく上限（onsokuFieldCoreCap）を渡す。創界神分は下で引く
    const isOnsoku = mode.kind === "flashSummon" && !isTrashCoreToField && reserveOrGrandwalkerEffect(state, pid, cardId, flashZone)?.id === mode.effectId
    const isNormalWithSoulCore = mode.kind === "flashSummon" && !isTrashCoreToField && normalWithSoulCoreEffect(state, pid, cardId, flashZone)?.id === mode.effectId
    const reserveOnly = !isOnsoku && !isTrashCoreToField && payableFieldIds !== null && payableFieldIds.size === 0
    const fieldCapSurcharge = isOnsoku ? summonSurcharge(state, pid, card, false, [], undefined) : undefined
    const requireSoulForCost = isSoulSoku || isNormalWithSoulCore || (card.type === "ultimate" && summonConditionIgnoreNeedsSoulCore(state, pid, card, "hand", true))

    let newCost: number
    if (isSoulSoku) {
        newCost = 1 + summonSurcharge(state, pid, card, false, [], undefined)
    } else {
        const exReductionSymbols = (resumeAction?.exReductionTrashIndices ?? []).flatMap((idx) => exSymbolsOfTrashCard(state, pid, idx))
        let shinsokuDiscount = 0
        if (resumeAction?.shinsokuAssistInstanceIds && resumeAction.shinsokuAssistInstanceIds.length > 0) {
            const cands = new Map(payAssistCandidates(state, pid, { cardId, flash: isSoku }).map((c) => [c.instanceId, c]))
            for (const id of resumeAction.shinsokuAssistInstanceIds) shinsokuDiscount += cands.get(id)?.discount ?? 0
        }
        const sokuFreeSource = resumeAction?.altSummonNexusInstanceIds === undefined && isSoku ? findSokuFreeSummonSource(state, pid) : null
        const sokuFree = sokuFreeSource !== null && resumeAction?.sokuFreeChoice !== false
        const payOff = resumeAction?.payOffInstanceId === undefined ? undefined : summonPayOffOptions(state, pid, cardId).find((o) => o.targetInstanceId === resumeAction.payOffInstanceId)
        const rawCost =
            resumeAction?.altSummonNexusInstanceIds !== undefined
                ? summonSurcharge(state, pid, card, false, [], undefined)
                : payOff !== undefined
                  ? summonCostWithPayOff(state, pid, cardId, payOff, exReductionSymbols)
                  : summonCostWithPrelude(state, pid, cardId, preludeTargets, {
                        exReductionSymbols,
                        fromHand: true,
                        ...(resumeAction?.fromTegamotoFaceDown === true ? { origin: "tegamotoFaceDown" as const } : resumeAction?.fromTegamoto === true ? { origin: "tegamoto" as const } : {}),
                        summonOrigin: origin,
                        ...(resumeAction?.useOptionalCost !== undefined ? { costOverride: resumeAction.useOptionalCost } : {}),
                        ...(resumeAction?.millDeckCount !== undefined && resumeAction.millDeckCount > 0 ? { millDeckCount: resumeAction.millDeckCount } : {}),
                        ...(resumeAction?.mode?.kind === "flashSummon" ? { flashSummonEffectId: resumeAction.mode.effectId } : {}),
                        preventedKeys,
                    })
        const baseCost = Math.max(0, rawCost - shinsokuDiscount - grandwalkerPayTotal(resumeAction?.grandwalkerPay) - trashCoreToFieldPayTotal(resumeAction?.trashCoreToFieldPay))
        newCost = sokuFree && baseCost > 0 ? 0 : baseCost
    }

    const options = summonCoreOptions(state, pid, card, newCost, reserveOnly, requireSoulForCost, undefined, false, undefined, fieldCapSurcharge)
    if (options.length === 0) {
        log(state, `${state.players[pid].name}はコストが足りず、${card.name}を召喚できなかった。`)
        return { status: "aborted" }
    }
    if (state.interactiveTargets && resumeAction !== undefined) {
        const resume = {
            type: "summonPreludeResumeInternal" as const,
            summonerPid: pid,
            summon: resumeAction,
            decided: { ...decided },
            ...(targetNegateDeclined.size > 0 ? { targetNegateDeclined: [...targetNegateDeclined] } : {}),
            step: { kind: "repaid" as const },
        }
        askSummonCores(state, pid, card, newCost, resume, false, reserveOnly, false, requireSoulForCost, undefined, true, false, undefined, fieldCapSurcharge)
        return { status: "asked" }
    }
    const first = options[0]!
    const toll = summonVoidToll(state, card, pid, undefined)
    const plan = summonPayPlan(state, pid, newCost + first.cores + toll, reserveOnly, requireSoulForCost, undefined, first.cores, fieldCapSurcharge === undefined ? undefined : onsokuFieldCoreCap(first.cores, fieldCapSurcharge))!
    const { placedFromField, soulMaintain, soulTrashed } = payAutoPlan(state, pid, newCost, first.cores + toll, plan, requireSoulForCost)
    state.players[pid].reserve += placedFromField
    return {
        status: "proceed",
        preventedKeys,
        repaid: {
            placeCores: first.cores,
            ...(soulMaintain ? { placeSoulCore: true as const } : {}),
            ...(soulTrashed ? { paidWithSoulCore: true as const } : {}),
        },
    }
}

// 召喚コスト支払い直前に、選んだ preludeTargets の破壊・疲労を解決する（破壊は同時）。
// 検証（候補・数の範囲・支払い可否）は validateSummon で済んでいる前提
// 召喚カードを手札から抜く前に、summonPrelude の手札破棄対象（hand:<位置>）をカードID列へ解決しておく
export function resolvePreludeDiscardCardIds(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    preludeTargets: SummonPreludeTarget[] | undefined,
    origin?: SummonOrigin,
): Record<string, string[]> {
    const out: Record<string, string[]> = {}
    if (!preludeTargets || preludeTargets.length === 0) return out
    const hand = state.players[pid].hand
    for (const spec of summonPreludeSpecs(state, pid, cardId, origin)) {
        if (spec.op !== "discard") continue
        const ids = preludeTargetOf(spec, preludeTargets)
        if (ids.length === 0) continue
        const key = `${spec.effectId}::${spec.sourceInstanceId ?? ""}`
        out[key] = ids
            .map((id) => hand[Number(id.slice("hand:".length))])
            .filter((c): c is string => c !== undefined)
    }
    return out
}

export function executeSummonPreludes(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    preludeTargets: SummonPreludeTarget[] | undefined,
    preludeDiscount: number,
    preventedKeys?: ReadonlySet<string>,
    preludeDiscardCards?: Record<string, string[]>,
    origin?: SummonOrigin,
): void {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    const specs = summonPreludeSpecs(state, pid, cardId, origin)
    if (specs.length === 0) return
    const card = getCard(cardId)
    const setCost = summonPreludeSetCost(state, pid, cardId, preludeTargets, origin)
    for (const spec of specs) {
        const ids = preludeTargetOf(spec, preludeTargets)
        const allocs = preludeCoreAllocationsOf(spec, preludeTargets)
        if (ids.length === 0 && allocs.length === 0) continue
        noteCoverage(spec.effect, "summonPrelude")
        const targetPid = spec.side === "own" ? pid : oppPid
        const srcCard = getCard(spec.sourceCardId)
        const sourceInst =
            spec.sourceInstanceId === null
                ? null
                : battlers(state.players[pid]).find((b) => b.instanceId === spec.sourceInstanceId) ?? nexusInstances(state.players[pid]).find((n) => n.instanceId === spec.sourceInstanceId) ?? null
        if (spec.effect.scope === "field" && spec.effect.oncePerTurn && sourceInst !== null) {
            if (spec.effect.onceScope === "name") {
                markOnceNameUsed(state, pid, sourceInst.cardId, spec.effect.id)
            } else {
                sourceInst.summonPreludeUsedTurn = { ...(sourceInst.summonPreludeUsedTurn ?? {}), [spec.effect.id]: state.turn }
            }
        }
        const srcColors = sourceInst ? instColors(sourceInst) : srcCard.colors
        if (spec.op === "destroy") {
            const targets = ids
                .filter((id) => battlers(state.players[targetPid]).some((b) => b.instanceId === id))
                .map((instanceId) => ({ pid: targetPid, instanceId }))
            if (targets.length > 0) {
                destroyTargetsBatch(state, pid, targets, {
                    sourceType: srcCard.type,
                    sourceColors: srcColors,
                    sourceCardId: spec.sourceCardId,
                    ...(sourceInst ? { sourceInstanceId: sourceInst.instanceId } : {}),
                })
            }
        } else if (spec.op === "moveCards") {
            const action = spec.effect.action
            if (!action || action.type !== "moveCards" || action.from !== "trash" || (action.dest !== "hand" && action.dest !== "excluded")) {
                throw new Error(`未対応の summonPrelude moveCards: ${JSON.stringify(action)}`)
            }
            const toHand = action.dest === "hand"
            // 候補は trash:<位置>。後ろから取り出して位置ずれを避け、手札へ戻す（BSC26-018）か除外する（BS53-053）
            const indices = ids
                .map((id) => Number(id.slice("trash:".length)))
                .filter((i) => Number.isInteger(i))
                .sort((a, b) => b - a)
            let moved = 0
            for (const i of indices) {
                const taken = takeFromTrash(state, pid, i, { effectOf: pid, sourceCardId: spec.sourceCardId })
                if (taken !== null) {
                    if (toHand) {
                        state.players[pid].hand.push(taken)
                        log(state, `トラッシュの${getCard(taken).name}を手札に戻した。`)
                    } else {
                        state.players[pid].excludedCards.push(taken)
                        log(state, `トラッシュの${getCard(taken).name}をゲームから除外した。`)
                    }
                    moved++
                }
            }
            if (toHand && moved > 0) notifyHandGained(state, pid, moved, pid)
        } else if (spec.op === "exhaust") {
            const cause = preludeExhaustCause(state, pid, spec)
            for (const id of ids) {
                if (preventedKeys?.has(preludeTargetKey(spec, id))) continue
                const inst = battlers(state.players[targetPid]).find((b) => b.instanceId === id)
                if (!inst) continue
                exhaustSpirit(state, targetPid, inst, cause)
            }
        } else if (spec.op === "placeCores") {
            const action = spec.effect.action
            if (!action || action.type !== "placeCores" || action.from !== "life" || action.to !== "trash" || typeof action.count !== "number") {
                throw new Error(`未対応の summonPrelude placeCores: ${JSON.stringify(action)}`)
            }
            const player = state.players[pid]
            const count = action.count
            if (player.life < count || !canPayLife(state, lifeCostQuery(pid, count, sourceInst))) continue
            const { taken } = takeLifeCores(state, pid, count, "trash")
            if (taken <= 0) continue
            recordLifeLoss(state, pid, taken, sourceInst, "cost")
            player.trashCores += taken
            log(state, `${player.name}は${spec.sourceName}の効果でライフのコア${taken}個をトラッシュに置いた。（残りライフ${player.life}）`)
            if (settleLifeZero(state, pid) !== "lost") {
                fireLifeLostTriggers(
                    state,
                    pid,
                    {
                        lifeReduced: taken,
                        lifeLossCause: { pid, kind: "effect", sourceType: srcCard.type, sourceInst },
                        ...(action.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}),
                    },
                    "ownFirst",
                )
            }
        } else if (spec.op === "discard") {
            const key = `${spec.effectId}::${spec.sourceInstanceId ?? ""}`
            const cardIds = preludeDiscardCards?.[key] ?? []
            const player = state.players[pid]
            const discarded: string[] = []
            for (const cid of cardIds) {
                const at = player.hand.indexOf(cid)
                if (at === -1) continue
                player.hand.splice(at, 1)
                player.trashCards.push(cid)
                discarded.push(cid)
            }
            if (discarded.length > 0) {
                log(state, `${player.name}は${spec.sourceName}の効果で手札の${discarded.map((id) => getCard(id).name).join("、")}を破棄した。`)
                queueHandReduced(state, pid, discarded.length)
                notifyCardsPutToTrashByEffect(state, pid, discarded.map((cardId) => ({ cardId, from: "hand" as const })))
            }
        } else if (spec.op === "takeGrandwalkerCores") {
            const prevSrc = state.currentEffectSource
            state.currentEffectSource = {
                pid,
                type: srcCard.type,
                colors: srcColors,
                ...(sourceInst ? { instanceId: sourceInst.instanceId } : {}),
                cardId: spec.sourceCardId,
            }
            try {
                for (const entry of allocs) {
                    const gw = state.players[targetPid].field.grandwalkers.find((g) => g.instanceId === entry.instanceId)
                    if (!gw) continue
                    takeCoresFromGrandwalker(state, targetPid, gw, entry.count, "void", pid, null, spec.sourceName)
                }
            } finally {
                if (prevSrc !== undefined) state.currentEffectSource = prevSrc
                else delete state.currentEffectSource
            }
        } else if (spec.op === "fillAllReduction") {
            log(state, `${spec.sourceName}の効果で${card.name}の軽減シンボルすべてを満たした。`)
        } else {
            const _exhaustive: never = spec.op
            throw new Error(`未対応の summonPrelude op: ${String(_exhaustive)}`)
        }
    }
    if (setCost !== undefined) {
        log(state, `${card.name}のコストを${setCost}にした。`)
    }
    if (preludeDiscount > 0) {
        log(state, `${card.name}の召喚コストを-${preludeDiscount}した。`)
    }
}

export const FREE_PRELUDE_OPT_PAY = "ボイドに置く"
export const FREE_PRELUDE_OPT_SKIP = "置かない"

// 効果による手札召喚の共通入口（summonFreeFromHandIndex）向け：onFreeSummon:"ask" の summonPrelude を確認する
export function askFreeSummonPrelude(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    handIndex: number,
    resumeBase: Extract<import("../type").EffectAction, { type: "summonFreeIndexInternal" }>,
): { status: "proceed"; preludeTargets?: SummonPreludeTarget[] } | { status: "asked" } {
    const specs = summonPreludeSpecs(state, pid, cardId, { zone: "hand", index: handIndex }).filter((s) => s.effect.onFreeSummon === "ask")
    if (specs.length === 0) return { status: "proceed" }
    const spec = specs[0]!
    if (spec.op !== "takeGrandwalkerCores") {
        throw new Error(`未対応の freeSummonPrelude op: ${spec.op}`)
    }
    if (!state.interactiveTargets) {
        const allocs = defaultGrandwalkerCoreAllocations(spec)
        if (allocs.length === 0) return { status: "proceed" }
        return {
            status: "proceed",
            preludeTargets: [{
                effectId: spec.effectId,
                ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
                instanceIds: [],
                coreAllocations: allocs,
            }],
        }
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: spec.prompt,
        candidates: [],
        options: [FREE_PRELUDE_OPT_PAY, FREE_PRELUDE_OPT_SKIP],
        optional: false,
        sourceCardId: cardId,
        action: {
            type: "freeSummonPreludeStepInternal",
            cardId,
            effectId: spec.effectId,
            sourceInstanceId: spec.sourceInstanceId,
            stage: "confirm",
            resume: { ...resumeBase, freePreludeDone: true },
        },
        selfInstanceId: null,
    })
    return { status: "asked" }
}

// freeSummonPreludeStepInternal の再開処理：確認承諾後に相手の創界神ネクサスからコア配分を選び、召喚を再開する
export function resolveFreeSummonPreludeStep(
    state: GameState,
    pid: PlayerId,
    action: Extract<import("../type").EffectAction, { type: "freeSummonPreludeStepInternal" }>,
    chosenOption: string | undefined,
    targetInstanceId: string | undefined,
): Extract<import("../type").EffectAction, { type: "summonFreeIndexInternal" }> | null {
    const spec = summonPreludeSpecs(state, pid, action.cardId, { zone: "hand", index: action.resume.index }).find(
        (s) => s.effectId === action.effectId && s.sourceInstanceId === action.sourceInstanceId,
    )
    if (!spec || spec.op !== "takeGrandwalkerCores") return action.resume
    const req = spec.requiredCores ?? 0
    const picked: Record<string, number> = { ...(action.picked ?? {}) }

    if (action.stage === "confirm") {
        if (chosenOption !== FREE_PRELUDE_OPT_PAY) return action.resume
    } else if (action.stage === "pickCore") {
        if (targetInstanceId !== undefined) {
            const avail = (spec.takeableById?.[targetInstanceId] ?? 0) - (picked[targetInstanceId] ?? 0)
            if (avail > 0) picked[targetInstanceId] = (picked[targetInstanceId] ?? 0) + 1
        }
    } else {
        const _exhaustive: never = action.stage
        throw new Error(`未対応の freeSummonPreludeStepInternal stage: ${String(_exhaustive)}`)
    }

    const totalPicked = Object.values(picked).reduce((a, b) => a + b, 0)
    const remaining = req - totalPicked
    const remainingIds = spec.candidateIds.filter((id) => (spec.takeableById?.[id] ?? 0) - (picked[id] ?? 0) > 0)
    if (remaining > 0 && remainingIds.length === 1) {
        const onlyId = remainingIds[0]!
        picked[onlyId] = (picked[onlyId] ?? 0) + remaining
    } else if (remaining > 0 && remainingIds.length > 1) {
        requestChoice(
            state,
            pid,
            `${spec.sourceName}：コアをボイドに置く相手の創界神ネクサスを選んでください（残り${remaining}個）`,
            remainingIds,
            false,
            {
                ...action,
                stage: "pickCore",
                picked,
            },
            null,
        )
        return null
    }
    const allocs = Object.entries(picked)
        .filter(([, count]) => count > 0)
        .map(([instanceId, count]) => ({ instanceId, count }))
    if (allocs.reduce((s, a) => s + a.count, 0) !== req) return action.resume
    return {
        ...action.resume,
        preludeTargets: [{
            effectId: spec.effectId,
            ...(spec.sourceInstanceId !== null ? { sourceInstanceId: spec.sourceInstanceId } : {}),
            instanceIds: [],
            coreAllocations: allocs,
        }],
    }
}
