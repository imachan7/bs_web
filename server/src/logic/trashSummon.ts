// F8（BS31-088-2）：トラッシュから召喚コストを支払って召喚する道。
// 付与は kind:"trashSummonGrant"（どのカードを・いつ・どんな支払い条件で）、
// 操作は GameAction "summonFromTrash"。手札へ一時的に移す包みは使わない
// （F6 のトラッシュ置換・手札限定の禁止・summoningFromHand の判定がずれるため。#1138）
import { flashUseDenial } from "../../../shared/rules/flashUse"
import { effectiveCost, exSymbolsOfTrashCard, exTrashReductionCandidateIndices, isOriginalSummonCost, soulCorePaymentError, summonSoulCoreDiscount } from "../../../shared/cost"
import { noteCoverage} from "../../../shared/coverage"
import { activeFlashSummonFromTrash, canDiscardHand, flashSummonFromHandConditionMet, placedCoresForSummon, summonLevelCostBonus, summonLv1Lock, zoneSpiritEffectsDisabled} from "../../../shared/rules"
import { soulCoreToTrashBlocked, trashCardEffectsDisabled } from "../../../shared/rules/constraints"
import { activeMainStepSelfSummon, activeMainSummonFromTrash, type MainStepSelfSummon, type MainSummonFromTrash } from "../../../shared/rules/mainStepSelfSummon"
import { entryActive} from "../../../shared/rules/effectStop"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import type { CardData, Color, EffectDef, GameAction, GameState, PaySource, PlayerId} from "../type"
import { matchesPick} from "./actions/revealAction"
import { autoPayPlan, effectSources, fieldSoulToPlacedWhenFree, payCostWithSoul, tenshoCandidates, tenshoSpecOf} from "./EffectModules"
import { queueHandReduced } from "./fieldEventTriggers"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { currentLevel, getCard, instMinLevelCores, log, pushResumeFrames} from "./GameState"
import { passFlashPriority, placeSummonedSpirit} from "./GameEngine"
import { resolveTensho} from "./keywords/tensho"
import { markOnceNameUsed } from "./oncePerTurn"
import { checkMainTiming, validatePaySources, validateSummonCores, validateSummonLevel} from "./RuleValidator"
import { soulCoreInReserve} from "./soulCore"
import { fireSummonSequence} from "./summon"
import { askSummonConditionExhaustPick, paySummonConditionIgnoreByExhaust, summonDenial } from "./summonGate"
import { askPlayerSummonLifeToll, paySummonLifeToll } from "./lifeToll"
import { applySummonHandCost, askSummonHandCostChoice } from "./summonHandCost"
import { createSummoned} from "./summonInstance"
import { applySummonExtraExclude, summonExtraExcludePlan } from "./summonCostRules"
import { paySummonBurstDiscardToll, payVoidToll } from "./summonSurcharge"
import { takeFromTrash, trashTakeableByEffect } from "./zones/trash"

type TrashSummonGrant = Extract<EffectDef, { kind: "trashSummonGrant"}>
type FlashSummonFromTrash = Extract<EffectDef, { kind: "flashSummonFromTrash"}>
type FlashSummonFromHand = Extract<EffectDef, { kind: "flashSummonFromHand" }>

export interface TrashSummonOptions {
    level?: number | undefined
    cores?: number | undefined
    paySources?: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    placeSoulCoreFromReserve?: boolean | undefined
    exReductionTrashIndices?: number[] | undefined
    extraDiscardHandIndices?: number[] | undefined
    extraExcludeTrashIndices?: number[] | undefined
    conditionExhaustSourceId?: string | undefined // 召喚条件を疲労で無視する発生源の選択の答え（SD36-005）
}

// いま有効な trashSummonGrant を1回だけ集める（トラッシュ候補の走査で毎回 effectSources を作り直さないため）
function activeTrashSummonGrants(state: GameState, pid: PlayerId): TrashSummonGrant[] {
    const out: TrashSummonGrant[] = []
    for (const source of effectSources(state, pid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "trashSummonGrant") continue
            if (!entryActive(state, pid, source, effect, sourceLevel)) continue
            if (effect.phaseTurn !== undefined) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
                if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
            }
            out.push(effect)
        }
    }
    return out
}

// いま有効な trashSummonGrant のうち、このカードに合うもの（無ければ null）
function grantFor(state: GameState, pid: PlayerId, cardId: string, grants?: readonly TrashSummonGrant[]): TrashSummonGrant | null {
    const list = grants ?? activeTrashSummonGrants(state, pid)
    for (const effect of list) {
        if (!matchesPick(cardId, effect.pick, undefined, undefined, state, pid)) continue
        return effect
    }
    return null
}

// トラッシュにあるこのカード自身が持つフラッシュ召喚許可（N1：BSC20-006-1／CB04-034-1／F1012-20 CB10-067-1／SD41-002。無ければ null）
function selfFlashGrantFor(state: GameState, pid: PlayerId, cardId: string): FlashSummonFromTrash | FlashSummonFromHand | null {
    const flashTrash = activeFlashSummonFromTrash(state, pid, cardId)
    if (flashTrash !== null) return flashTrash
    for (const effect of getCard(cardId).effects) {
        if (effect.kind === "flashSummonFromHand" && effect.from === "handOrTrash") {
            if (effect.phaseTurn !== undefined) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
                if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
            }
            if (trashCardEffectsDisabled(state, cardId, pid)) return null
            if (!flashSummonFromHandConditionMet(state, pid, cardId, effect)) continue
            return effect
        }
    }
    return null
}

// いまのタイミングと盤面で有効なトラッシュ召喚許可（メインの trashSummonGrant / mainStepSelfSummon / mainSummonFromTrash かフラッシュの flashSummonFromTrash / flashSummonFromHand）
function activeTrashSummonPermit(
    state: GameState,
    pid: PlayerId,
    cardId: string,
): { kind: "trashSummonGrant"; effect: TrashSummonGrant } | { kind: "mainStepSelfSummon"; effect: MainStepSelfSummon } | { kind: "mainSummonFromTrash"; effect: MainSummonFromTrash } | { kind: "flashSummonFromTrash"; effect: FlashSummonFromTrash } | { kind: "flashSummonFromHand"; effect: FlashSummonFromHand } | null {
    if (checkMainTiming(state, pid) === null) {
        const grant = grantFor(state, pid, cardId)
        if (grant !== null) return { kind: "trashSummonGrant", effect: grant }
        const mainSelf = activeMainStepSelfSummon(state, pid, cardId, "trash")
        if (mainSelf !== null) return { kind: "mainStepSelfSummon", effect: mainSelf }
        const mainTrash = activeMainSummonFromTrash(state, pid, cardId)
        if (mainTrash !== null) return { kind: "mainSummonFromTrash", effect: mainTrash }
    }
    if (state.isFlashTiming && (!state.battle || state.priorityPlayer === pid)) {
        const selfGrant = selfFlashGrantFor(state, pid, cardId)
        if (selfGrant !== null) {
            return selfGrant.kind === "flashSummonFromTrash"
                ? { kind: "flashSummonFromTrash", effect: selfGrant }
                : { kind: "flashSummonFromHand", effect: selfGrant }
        }
    }
    return null
}

// C15A-9（mainSummonFromTrash）：このカード以外のトラッシュから除外するカードの計画
function mainSummonFromTrashExcludePlan(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    trashIndex: number,
    spec: MainSummonFromTrash["excludeTrash"],
    indices?: number[],
): { error: string } | { indices: number[] } {
    const trash = state.players[pid].trashCards
    const eligible = trash
        .map((_, i) => i)
        .filter((i) => i !== trashIndex && trash[i] !== undefined && trashTakeableByEffect(state, trash[i]!, pid, pid, card.cardId) && matchesPick(trash[i]!, spec.pick, undefined, card.cardId, state, pid))
    const picked = indices ?? eligible.slice(0, spec.count)
    if (picked.length !== spec.count || new Set(picked).size !== picked.length || !picked.every((i) => eligible.includes(i))) {
        return { error: `このカード以外のトラッシュの指定カード${spec.count}枚をゲームから除外しなければ召喚できません` }
    }
    return { indices: picked }
}

// 《継召》の除外軽減シンボル（召喚するカード自身は候補から外す。トラッシュにいるため）
function exReductionSymbolsOf(state: GameState, pid: PlayerId, card: CardData, trashIndex: number, indices: number[] | undefined): Color[] | string {
    if (!indices || indices.length === 0) return []
    const candidates = exTrashReductionCandidateIndices(state, pid, card).filter((i) => i !== trashIndex)
    const seen = new Set<number>()
    for (const idx of indices) {
        if (!candidates.includes(idx)) return "指定したトラッシュのカードは《継召》の軽減に使えません"
        if (seen.has(idx)) return "同じカードを重複して指定しています"
        seen.add(idx)
    }
    return indices.flatMap((idx) => exSymbolsOfTrashCard(state, pid, idx))
}

function trashSummonCost(state: GameState, pid: PlayerId, card: CardData, exSymbols: Color[]): number {
    // F6 の置換値からさらに軽減できる（origin:"trash"）
    return effectiveCost(state, pid, card, false, exSymbols, false, false, false, "trash")
}

export function validateTrashSummon(state: GameState, pid: PlayerId, trashIndex: number, opts: TrashSummonOptions = {}): string | null {
    const player = state.players[pid]
    const cardId = player.trashCards[trashIndex]
    if (cardId === undefined) return "トラッシュにカードがありません"
    const card = getCard(cardId)
    const permit = activeTrashSummonPermit(state, pid, cardId)
    if (permit === null) {
        if (card.effects.some((e) => e.kind === "flashSummonFromTrash" || (e.kind === "flashSummonFromHand" && e.from === "handOrTrash"))) {
            if (!state.isFlashTiming) return "フラッシュタイミングではありません"
            if (state.battle && pid !== state.priorityPlayer) return "現在フラッシュの優先権がありません"
            return "このカードはトラッシュから召喚できません"
        }
        const timing = checkMainTiming(state, pid)
        if (timing) return timing
        return "このカードはトラッシュから召喚できません"
    }
    // 「フラッシュ効果を使えない」で止まるかはエントリの flashEffect で決まる（見出しの無い CB10-067 は止まらない）
    const flashDenial = permit.kind === "trashSummonGrant" || permit.kind === "mainStepSelfSummon" || permit.kind === "mainSummonFromTrash" ? null : flashUseDenial(state, pid, undefined, !permit.effect.flashEffect)
    if (flashDenial) return flashDenial
    const isFree = (permit.kind === "flashSummonFromHand" && permit.effect.payment === "free") || permit.kind === "mainSummonFromTrash"
    const isNormalPay = permit.kind === "flashSummonFromHand" && permit.effect.payment === "normal"
    let reserveOnly = false
    let requireSoulCore = false
    let fixedCost: number | undefined
    if (permit.kind === "mainStepSelfSummon") {
        fixedCost = permit.effect.fixedCost
    } else if (permit.kind === "mainSummonFromTrash") {
        // コストを支払わずに召喚（除外コストは下で検証）
    } else if (permit.kind === "flashSummonFromTrash") {
        switch (permit.effect.payRequirement) {
            case "reserveOnly":
                reserveOnly = true
                break
            case "soulCore":
                requireSoulCore = true
                break
            case "normal":
                break
            case "fixed":
                fixedCost = permit.effect.fixedCost
                break
            default: {
                const _never: never = permit.effect
                throw new Error(`未対応の flashSummonFromTrash.payRequirement: ${JSON.stringify(_never)}`)
            }
        }
    } else if (!isFree && !isNormalPay) {
        requireSoulCore = true
    }
    if (reserveOnly && (opts.paySources ?? []).length > 0) return "このカードの召喚コストと上に置くコアは、リザーブからだけ使用できます"
    const discardCost = permit.kind === "flashSummonFromHand" && permit.effect.payment === "free" ? (permit.effect.discardHandCost ?? 0) : 0
    // 召喚条件・召喚禁止は通常召喚として見る
    const denial = summonDenial(state, { pid, cardId, from: "trash", cause: "normal", ...(isFree ? {} : { paid: true as const }), ...(permit.kind !== "trashSummonGrant" && permit.kind !== "mainStepSelfSummon" && permit.kind !== "mainSummonFromTrash" ? { flash: true as const } : {}) })
    if (denial) return denial
    if (discardCost > 0) {
        if (!canDiscardHand(state, pid)) return "手札を破棄できないため召喚できません"
        const picked = opts.extraDiscardHandIndices ?? player.hand.map((_, i) => i).slice(-discardCost)
        if (picked.length !== discardCost || new Set(picked).size !== picked.length || !picked.every((i) => player.hand[i] !== undefined)) {
            return `手札${discardCost}枚を破棄しなければ召喚できません`
        }
    }
    if (permit.kind === "mainSummonFromTrash") {
        const plan = mainSummonFromTrashExcludePlan(state, pid, card, trashIndex, permit.effect.excludeTrash, opts.extraExcludeTrashIndices)
        if ("error" in plan) return plan.error
    }
    const exSymbols = isFree || fixedCost !== undefined ? [] : exReductionSymbolsOf(state, pid, card, trashIndex, opts.exReductionTrashIndices)
    if (typeof exSymbols === "string") return exSymbols
    const excludePlan = summonExtraExcludePlan(state, pid, card, opts.extraExcludeTrashIndices, [trashIndex, ...(opts.exReductionTrashIndices ?? [])])
    if ("error" in excludePlan) return excludePlan.error
    const cost = isFree ? 0 : fixedCost !== undefined ? fixedCost : trashSummonCost(state, pid, card, exSymbols)
    if (requireSoulCore) {
        const soulError = soulCorePaymentError({ cost, paySoulCoreFromReserve: opts.paySoulCoreFromReserve, paySources: opts.paySources, soulCore: player.soulCore})
        if (soulError) return soulError
    }
    const placeError = validateSummonLevel(card, opts.level)?? validateSummonCores(state, pid, card, opts.cores)
    if (placeError) return placeError
    // ：validateSummon と同じ式（支払いで消える候補は数えない）
    const tensho = zoneSpiritEffectsDisabled(state, cardId)? null: tenshoSpecOf(card, opts.level?? 1)
    if (tensho) {
        const candidates = tenshoCandidates(state, pid, tensho.minCost, undefined, tensho.familyFilter)
        const paidBy = new Map<string, number>()
        for (const src of opts.paySources?? []) paidBy.set(src.instanceId, src.count)
        const survivors = candidates.filter((s) => s.cores - (paidBy.get(s.instanceId)?? 0) >= instMinLevelCores(s))
        if (survivors.length === 0) return "でコアを置く自分のスピリットがいません"
    }
    const maintain = placedCoresForSummon(card, opts.level, {
            placeSoulCoreFromReserve: opts.placeSoulCoreFromReserve,
            cores: opts.cores,
            levelCostBonus: summonLevelCostBonus(state, pid, card),
            lv1Lock: summonLv1Lock(state, pid, card),
        })
    if (opts.paySoulCoreFromReserve === true && soulCoreToTrashBlocked(state, pid)) {
        return "[ソウルコア]をトラッシュに置けません"
    }
    if (opts.paySoulCoreFromReserve === true && opts.placeSoulCoreFromReserve === true) {
        return "[ソウルコア]をコストと維持コアの両方に使うことはできません"
    }
    if (opts.placeSoulCoreFromReserve === true) {
        if (!soulCoreInReserve(player)) return "リザーブに[ソウルコア]がありません"
        if (maintain < 1) return "このカードはコアを置かないため[ソウルコア]を維持コアにできません"
    }
    if (opts.paySources?.some((s) => s.soulCoreToMaintain === true) && maintain < 1) {
        return "このカードはコアを置かないため[ソウルコア]を維持コアにできません"
    }
    const usingSoulForCost = opts.paySoulCoreFromReserve === true || (opts.paySources ?? []).some((src) => src.includeSoulCore === true)
    const soulDiscount = summonSoulCoreDiscount(state, pid, card, cost, usingSoulForCost)
    const payError = validatePaySources(state, pid, cost - soulDiscount + maintain, opts.paySources, opts.paySoulCoreFromReserve === true || opts.placeSoulCoreFromReserve === true, undefined, undefined, false, isFree && maintain >= 1)
    if (payError) {
        return payError === "コアが足りません"? `コアが足りません（コスト+置くコアで${cost - soulDiscount + maintain}個必要）`: payError
    }
    const toll = summonVoidToll(state, card, pid, undefined)
    if (toll > 0) {
        if (!voidTollPayable(state, pid, toll)) return `リザーブのコアが足りず、ボイドに${toll}個置けません`
        const fromField = (opts.paySources?? []).reduce((sum, src) => sum + src.count, 0)
        if (player.reserve - Math.max(0, cost - soulDiscount + maintain - fromField) < toll) return `リザーブのコアが足りず、ボイドに${toll}個置けません`
    }
    return null
}

// 通常コスト支払い（[ソウルコア]必須なし・フィールドとリザーブから支払える）の候補を組み立てる。
// F1012-28（flashSummonFromHand payment:"normal"）と F1012-20（flashSummonFromTrash payRequirement:"normal"）で共用する
function normalTrashSummonPayment(
    state: GameState,
    pid: PlayerId,
    trashIndex: number,
    card: CardData,
    maintain: number,
    level?: number,
): TrashSummonOptions | null {
    const cost = trashSummonCost(state, pid, card, [])
    const need = cost + maintain
    const tries: TrashSummonOptions[] = [{ level }]
    const plan = autoPayPlan(state, pid, need, false, "lv1", undefined, false)
    if (plan) {
        tries.push({
            level,
            ...(plan.paySources.length > 0 ? { paySources: plan.paySources } : {}),
            ...(plan.soulFromReserve ? { paySoulCoreFromReserve: true } : {}),
        })
    }
    if (soulCoreInReserve(state.players[pid])) {
        tries.push({ level, paySoulCoreFromReserve: true })
    }
    for (const opts of tries) {
        if (validateTrashSummon(state, pid, trashIndex, opts) === null) return opts
    }
    return null
}

// 支払い指定の候補を組み立て、validateTrashSummon を通る最初のものを返す（無ければ null）。
// 一覧（trashSummonableIndices）と AI の合法手が共用する。自動支払いでは必須を満たせないため、
// [ソウルコア]を含む指定を明示して組み立てる
export function trashSummonPayment(state: GameState, pid: PlayerId, trashIndex: number, level?: number): TrashSummonOptions | null {
    const player = state.players[pid]
    const cardId = player.trashCards[trashIndex]
    if (cardId === undefined) return null
    const card = getCard(cardId)
    const permit = activeTrashSummonPermit(state, pid, cardId)
    if (permit === null) return null
    const maintain = placedCoresForSummon(card, level, {
            levelCostBonus: summonLevelCostBonus(state, pid, card),
            lv1Lock: summonLv1Lock(state, pid, card),
        })
    if ((permit.kind === "flashSummonFromHand" && permit.effect.payment === "free") || permit.kind === "mainSummonFromTrash") {
        const tries: TrashSummonOptions[] = [{ level }]
        const plan = autoPayPlan(state, pid, maintain, false, "lv1", undefined, maintain >= 1)
        if (plan && plan.paySources.length > 0) tries.push({ level, paySources: plan.paySources })
        for (const opts of tries) {
            if (validateTrashSummon(state, pid, trashIndex, opts) === null) return opts
        }
        return null
    }
    if (permit.kind === "flashSummonFromHand" && permit.effect.payment === "normal") {
        return normalTrashSummonPayment(state, pid, trashIndex, card, maintain, level)
    }
    if (permit.kind === "flashSummonFromTrash" && permit.effect.payRequirement === "reserveOnly") {
        // [ソウルコア]は、使わないと足りないときだけ使う
        const tries: TrashSummonOptions[] = [{ level }, { level, paySoulCoreFromReserve: true }]
        return tries.find((opts) => validateTrashSummon(state, pid, trashIndex, opts) === null) ?? null
    }
    if (permit.kind === "mainStepSelfSummon" || (permit.kind === "flashSummonFromTrash" && (permit.effect.payRequirement === "normal" || permit.effect.payRequirement === "fixed"))) {
        // 通常・固定コスト支払い（リザーブ優先→フィールドコア併用→必要なら[ソウルコア]使用）
        const cost = permit.kind === "mainStepSelfSummon" ? permit.effect.fixedCost : permit.effect.payRequirement === "fixed" ? permit.effect.fixedCost : trashSummonCost(state, pid, card, [])
        const need = cost + maintain
        const tries: TrashSummonOptions[] = [{ level }]
        const plan = autoPayPlan(state, pid, need, false, "lv1", undefined, false)
        if (plan && plan.paySources.length > 0) tries.push({ level, paySources: plan.paySources })
        if (soulCoreInReserve(player)) {
            const soulDiscount = summonSoulCoreDiscount(state, pid, card, cost, true)
            tries.push({ level, paySoulCoreFromReserve: true })
            tries.push({ level, placeSoulCoreFromReserve: true })
            const sPlan = autoPayPlan(state, pid, cost - soulDiscount + maintain, false, "lv1", undefined, false)
            if (sPlan && sPlan.paySources.length > 0) tries.push({ level, paySoulCoreFromReserve: true, paySources: sPlan.paySources })
        }
        const soul = player.soulCore
        if (soul !== null && soul.zone === "instance") {
            const soulDiscount = summonSoulCoreDiscount(state, pid, card, cost, true)
            const sNeed = cost - soulDiscount + maintain
            tries.push({ level, paySources: [{ instanceId: soul.instanceId, count: 1, includeSoulCore: true }] })
            const sPlan = autoPayPlan(state, pid, sNeed - 1, false, "lv1", undefined, false)
            if (sPlan) {
                const paySources = sPlan.paySources.map((s) => ({ ...s }))
                const host = paySources.find((s) => s.instanceId === soul.instanceId)
                if (host) {
                    host.count += 1
                    host.includeSoulCore = true
                } else {
                    paySources.push({ instanceId: soul.instanceId, count: 1, includeSoulCore: true })
                }
                tries.push({ level, paySources })
            }
        }
        for (const opts of tries) {
            if (validateTrashSummon(state, pid, trashIndex, opts) === null) return opts
        }
        return null
    }
    const cost = trashSummonCost(state, pid, card, [])
    const soulDiscount = summonSoulCoreDiscount(state, pid, card, cost, true)
    const need = cost - soulDiscount + maintain
    const tries: TrashSummonOptions[] = []
    if (soulCoreInReserve(player)) {
        tries.push({ level, paySoulCoreFromReserve: true})
        const plan = autoPayPlan(state, pid, need, false, "lv1", undefined, false)
        if (plan && plan.paySources.length > 0) tries.push({ level, paySoulCoreFromReserve: true, paySources: plan.paySources})
    }
    const soul = player.soulCore
    if (soul !== null && soul.zone === "instance") {
        tries.push({ level, paySources: [{ instanceId: soul.instanceId, count: 1, includeSoulCore: true}]})
        const plan = autoPayPlan(state, pid, need - 1, false, "lv1", undefined, false)
        if (plan) {
            const paySources = plan.paySources.map((s) => ({...s}))
            const host = paySources.find((s) => s.instanceId === soul.instanceId)
            if (host) {
                host.count += 1
                host.includeSoulCore = true
            } else {
                paySources.push({ instanceId: soul.instanceId, count: 1, includeSoulCore: true})
            }
            tries.push({ level, paySources})
        }
    }
    for (const opts of tries) {
        if (validateTrashSummon(state, pid, trashIndex, opts) === null) return opts
    }
    return null
}

// いま召喚できる自分のトラッシュのインデックス列（GameView.trashSummonable。本人にだけ返す）
export function trashSummonableIndices(state: GameState, pid: PlayerId): number[] {
    if (state.winner || state.pendingChoice) return []
    const mainOk = checkMainTiming(state, pid) === null
    const grants = mainOk ? activeTrashSummonGrants(state, pid) : []
    const flashOk = state.isFlashTiming && (!state.battle || state.priorityPlayer === pid)
    if (!mainOk && !flashOk) return []
    const result: number[] = []
    state.players[pid].trashCards.forEach((cardId, i) => {
        const permitted =
            (grants.length > 0 && grantFor(state, pid, cardId, grants) !== null) ||
            (mainOk && activeMainStepSelfSummon(state, pid, cardId, "trash") !== null) ||
            (mainOk && activeMainSummonFromTrash(state, pid, cardId) !== null) ||
            (flashOk && selfFlashGrantFor(state, pid, cardId) !== null)
        if (!permitted) return
        if (trashSummonPayment(state, pid, i) !== null) result.push(i)
    })
    return result
}

export function doTrashSummon(state: GameState, pid: PlayerId, action: Extract<GameAction, { type: "summonFromTrash" }>): string | null {
    const trashIndex = action.trashIndex
    const opts: TrashSummonOptions = action
    const error = validateTrashSummon(state, pid, trashIndex, opts)
    if (error) return error
    const player = state.players[pid]
    const cardId = player.trashCards[trashIndex]!
    const card = getCard(cardId)
    // SD36-005：疲労で無視できる発生源が2つ以上あるときはどれを疲労させるか選ばせる
    // （操作そのものを resume に入れ、答えを載せてやり直す）
    if (askPlayerSummonLifeToll(state, pid, card, "trash", action)) return null
    if (askSummonConditionExhaustPick(state, pid, card, "trash", action)) return null
    const handCost = askSummonHandCostChoice(state, pid, card, (picked) => ({ type: "summonTrashHandCostInternal", summon: action, handCostIndices: picked, askingHandCost: true }), action.handCostIndices)
    if (handCost.status === "asked") return null
    const permit = activeTrashSummonPermit(state, pid, cardId)
    // 計測の検査（part160）は kind を文字列のまま探すので、分けて書く
    if (permit?.kind === "trashSummonGrant") noteCoverage(permit.effect, "trashSummonGrant")
    else if (permit?.kind === "mainStepSelfSummon") {
        noteCoverage(permit.effect, "mainStepSelfSummon")
        markOnceNameUsed(state, pid, cardId, permit.effect.id)
    } else if (permit?.kind === "mainSummonFromTrash") {
        noteCoverage(permit.effect, "mainSummonFromTrash")
    } else if (permit?.kind === "flashSummonFromTrash") {
        noteCoverage(permit.effect, "flashSummonFromTrash")
        if (permit.effect.onceScope === "name") markOnceNameUsed(state, pid, cardId, permit.effect.id)
    } else if (permit?.kind === "flashSummonFromHand") {
        noteCoverage(permit.effect, "flashSummonFromHand")
        if (permit.effect.onceScope === "name") markOnceNameUsed(state, pid, cardId, permit.effect.id)
    }
    const isFree = (permit?.kind === "flashSummonFromHand" && permit.effect.payment === "free") || permit?.kind === "mainSummonFromTrash"
    const discardCost = permit?.kind === "flashSummonFromHand" && permit.effect.payment === "free" ? (permit.effect.discardHandCost ?? 0) : 0
    if (discardCost > 0) {
        const picked = opts.extraDiscardHandIndices ?? player.hand.map((_, i) => i).slice(-discardCost)
        const discarded: string[] = []
        for (const idx of [...picked].sort((a, b) => b - a)) {
            const id = player.hand.splice(idx, 1)[0]
            if (id !== undefined) {
                player.trashCards.push(id)
                discarded.unshift(id)
            }
        }
        if (discarded.length > 0) {
            log(state, `${player.name}は手札の${discarded.map((id) => getCard(id).name).join("、")}を破棄した。`)
            queueHandReduced(state, pid, discarded.length)
            // 効果文に書かれた召喚時の手札破棄は効果による破棄（追加コストと同じ。#2196）
            notifyCardsPutToTrashByEffect(state, pid, discarded.map((cardId) => ({ cardId, from: "hand" as const })))
        }
    }
    const excludePlan = summonExtraExcludePlan(state, pid, card, opts.extraExcludeTrashIndices, [trashIndex, ...(opts.exReductionTrashIndices ?? [])])
    const excludeBeforeEx = "indices" in excludePlan ? [...excludePlan.indices] : []
    const fixedCost = permit?.kind === "mainStepSelfSummon" ? permit.effect.fixedCost : permit?.kind === "flashSummonFromTrash" && permit.effect.payRequirement === "fixed" ? permit.effect.fixedCost : undefined
    // 《継召》：除外は召喚するカードを取り出す前に、インデックスの大きい順に抜く
    const exSymbols = isFree || fixedCost !== undefined ? [] : exReductionSymbolsOf(state, pid, card, trashIndex, opts.exReductionTrashIndices)
    const symbols = typeof exSymbols === "string"? []: exSymbols
    state.keishoExcludedCardIds = []
    let summonIndex = trashIndex
    const exRemovedSorted = !isFree && opts.exReductionTrashIndices && opts.exReductionTrashIndices.length > 0 ? [...opts.exReductionTrashIndices].sort((a, b) => b - a) : []
    if (exRemovedSorted.length > 0) {
        const excluded: string[] = []
        for (const idx of exRemovedSorted) {
            const id = takeFromTrash(state, pid, idx, "rule")
            if (id !== null) excluded.unshift(id)
            if (idx < summonIndex) summonIndex -= 1
        }
        player.excludedCards.push(...excluded)
        state.keishoExcludedCardIds = excluded
        log(state, `${player.name}はトラッシュのEXシンボル${excluded.length}枚を除外し、《継召》で召喚コストを軽減した。`)
    }
    if (excludeBeforeEx.length > 0) {
        const adjusted = excludeBeforeEx.map((i) => i - exRemovedSorted.filter((r) => r < i).length)
        for (const idx of adjusted) {
            if (idx < summonIndex) summonIndex -= 1
        }
        applySummonExtraExclude(state, pid, card, adjusted)
    }
    if (permit?.kind === "mainSummonFromTrash") {
        const plan = mainSummonFromTrashExcludePlan(state, pid, card, summonIndex, permit.effect.excludeTrash, opts.extraExcludeTrashIndices)
        if ("indices" in plan && plan.indices.length > 0) {
            const excluded: string[] = []
            for (const idx of [...plan.indices].sort((a, b) => b - a)) {
                const id = takeFromTrash(state, pid, idx, "rule")
                if (id !== null) excluded.unshift(id)
                if (idx < summonIndex) summonIndex -= 1
            }
            if (excluded.length > 0) {
                player.excludedCards.push(...excluded)
                log(state, `${player.name}はトラッシュのカード${excluded.length}枚をゲームから除外した。`)
            }
        }
    }
    const cost = isFree ? 0 : fixedCost !== undefined ? fixedCost : trashSummonCost(state, pid, card, symbols)
    const paySources = fieldSoulToPlacedWhenFree(opts.paySources, cost)
    const paidOriginalCost = !isFree && fixedCost === undefined && isOriginalSummonCost(state, pid, card, { fromHand: false, origin: "trash", exReductionSymbols: symbols })
    const maintain = placedCoresForSummon(card, opts.level, {
            placeSoulCoreFromReserve: opts.placeSoulCoreFromReserve,
            cores: opts.cores,
            levelCostBonus: summonLevelCostBonus(state, pid, card),
            lv1Lock: summonLv1Lock(state, pid, card),
        })
    if (!paySummonBurstDiscardToll(state, pid, card, "trash", undefined)) return "セットしているバーストを破棄できないため、トラッシュから召喚できません"
    const taken = takeFromTrash(state, pid, summonIndex, "rule")
    if (taken === null) return "トラッシュにカードがありません"
    const paidWithSoulCore = !isFree && (opts.paySoulCoreFromReserve === true || paySources?.some((src) => src.includeSoulCore === true))
    const soulDiscount = isFree ? 0 : summonSoulCoreDiscount(state, pid, card, cost, paidWithSoulCore === true)
    payVoidToll(state, pid, card, undefined)
    const { placedFromField, soulTrashed } = payCostWithSoul(state, pid, cost - soulDiscount, paySources, maintain, isFree ? false : opts.paySoulCoreFromReserve)
    if (!paySummonLifeToll(state, pid, card.cardId, { from: "trash", cause: "normal" })) return null
    paySummonConditionIgnoreByExhaust(state, pid, card, "trash", opts.conditionExhaustSourceId)()
    applySummonHandCost(state, pid, card, handCost.indices)
    const inst = createSummoned(state, pid, cardId, maintain, "trash", "summon")
    const levelNote = opts.level !== undefined && opts.level > 1? `Lv${opts.level}で`: ""
    const logText = isFree
        ? `${player.name}はトラッシュから${card.name}を${levelNote}コストを支払わずに召喚した。`
        : `${player.name}はトラッシュから${card.name}を${levelNote}召喚した。（コスト${cost}）`
    const soulFromFieldToMaintain = paySources?.some((s) => s.soulCoreToMaintain === true) === true
    const placeSoulOnSummon = (opts.placeSoulCoreFromReserve === true || soulFromFieldToMaintain) && maintain >= 1 && soulCoreInReserve(player)
    const reserveDelta = maintain - placedFromField - (placeSoulOnSummon &&!soulFromFieldToMaintain? 1: 0)
    // 手順は通常召喚と同じ：コストを支払う → 転召 → 維持コアを置く → 召喚完了
    state.summoningInstanceId = inst.instanceId
    if (!isFree) state.summoningPaid = true
    if (cost - soulDiscount === 0) state.summoningPaidZero = true // 実際に払った召喚コスト0（S10・Q8093）
    if (!state.winner) resolveTensho(state, pid, inst, false, true)
    if (state.pendingChoice) {
        pushResumeFrames(state, [
                {
                    kind: "placeSummon",
                    pid,
                    inst,
                    reserveDelta,
                    logText,
                    cardName: card.name,
                    ...(placeSoulOnSummon? { placeSoul: true}: {}),
                    ...(paidWithSoulCore? { paidWithSoulCore: true as const}: {}),
                    ...(soulTrashed? { soulCoreTrashed: true as const}: {}),
                    ...(paidOriginalCost ? { paidOriginalCost: true as const } : {}),
                },
            ])
        return null
    }
    placeSummonedSpirit(state, pid, inst, reserveDelta, logText, card.name, undefined, placeSoulOnSummon, paidWithSoulCore, undefined, soulTrashed, undefined, paidOriginalCost)
    passFlashPriority(state, pid)
    if (state.winner) state.battle = null
    return null
}
