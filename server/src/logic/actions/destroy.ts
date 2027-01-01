// 破壊系のアクションハンドラ（旧 resolveAction の switch から移設）。
// 本体は移設元と同一のロジックで、closure ローカルの参照だけを ctx からの分割代入に置き換えている。
import { placeNexusOnField } from "../nexusZone"
import { restedByKind } from "../../../../shared/rules/braveKind"
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { nexusDestroyAllowedGrandwalkers } from "../../../../shared/rules/nexusDestroyGrandwalker"
import { destroyGrandwalkerTargets, destroyOneGrandwalker } from "../grandwalker/cores"
import { costEdge } from "../../../../shared/rules/targetFilter"
import { placeDenial } from "../summonGate"
import { resolveHandKourinHandler, resolveMainStepStartFreeMagicHandler } from "../handFreeSummon"
import { resolveHandFreeMagicHandler } from "../summonOnOpponentAction"
import { grantedBpDestroySwitch, KIND_SWITCH_ULTIMATE } from "../exhaustKindSwitch"
import { targetableSpirits, targetableNexuses } from "../targeting"
import { canBeTargeted, destroyContextOf, isDestroyWaiting, isTrashWaiting } from "../../../../shared/rules/waiting"
import { boardResistanceAgainst, combinePierce, hasNexusEffectImmunity, isMagicCard, type Pierce } from "../../../../shared/rules"
import { instKind } from "../../../../shared/rules/level"
import { instanceSymbolCount } from "../../../../shared/rules/symbols"
import { takeFromTrash } from "../zones/trash"
import { coreRemovalAllowed } from "../coreGate"
import { kyokaBonus } from "../keywords/kyoka"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { uniquePids } from "./types"
import type { CardInstance, CardType, Color, DestroyContext, EffectAction, GameState, PlayerId, ResolvedTargetFilter, TargetFilter } from "../../type"
import { createInstance, currentLevel, draw, findInstanceAnywhere, findNexus, getCard, instMinLevelCores, log, opponentOf, pushSameEffectContinuation, suspend } from "../GameState"
import {
    applyBothSidesRedirectToCandidates,
    bothSidesPids,
    bothSidesRedirectKeepPid,
    countEffectCounter,
    destroyNexus,
    destroySpirit,
    destroyTargetsBatch,
    applyReviveEntry,
    fushiSummonOrConfirm,
    fireTrigger,
    findSpiritAny,
    isResisted,
    askPayToNegateIfNeeded,
    gateTargetedApply,
    resistanceAgainst,
    matchesFamilyFilter,
    notifyNexusDeployed,
    pickAnySideByBp,
    pickAnySideCandidates,
    millDeck,
    pickEnemyByBp,
    pickEnemyLowestCost,
    pickEnemyCandidates as pickEnemyCandidatesIncludingPending,
    requestChoice,
    requestUpToChoice,
    returnNexusToHand,
    returnNexusToDeckBottom,
    returnNexusToDeckTop,
    tryInteractiveTargetChoice,
    voidCoreToOwnTrash,
    placeCoresOnSpirit,
} from "../EffectModules"
import { battlers, displayLevel, effectiveBp, symbolUnitsForInstance, symbolUnitToEntry, fieldCandidates, instAllCosts, instBaseCost, instCostWithoutBraves, instColors, instHasColor, instMatchesCostFilter, matchesTarget, uTriggerDestroyBpBonusOn } from "../../../../shared/rules"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { payCoresFromFieldOrReserveToTrash } from "./cores"
import { COLOR_LABELS } from "../../../../data/constants"
import { countedAmount } from "../counted"
import { tryNexusReviveOnDestroy } from "../nexusRevive"
import { runBounceStayItem, runBounceStayNonOptionalItem } from "../bounceStayChoice"
import { recordDestroysOf, resolveAttackEndedZoneFreeSummonInternal, resolveHandFreeSummon } from "../removal"
import { destroyEachOwnSymbolColor } from "./destroyByOwnSymbols"
import destroyMutual from "./destroyMutual"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import { settleList, settleOne } from "../designation"
import { destroyDenial } from "../destroyGate"
import { normalCoresOn, normalReserveOf, soulCoreLeavesField, wouldDeplete, moveSoulCore, soulCoreOnInstance } from "../soulCore"
import { soulCoreToTrashBlocked } from "../../../../shared/rules/constraints"
import { currentRecordScope, lastDestroyedLevelOf, lastMovedOf, recordDestroyedCount, recordDestroyedFamilies, recordDestroyedLevel, recordDestroyedSymbols, recordLeftCombined, recordLeftCost, recordMoved, recordNexusCost } from "../record"
import { destroyBpIgnoresSuperArmor, destroyBpThresholdBonusFor, destroyCostThresholdBonusFor } from "../../../../shared/rules/targetCandidates"

// 支払い判定の文脈（発生源の効果）。発生源が無いときは空の文脈にする
function judgeCtxOf(state: GameState): { effectSource?: NonNullable<GameState["currentEffectSource"]> } {
    return state.currentEffectSource === undefined ? {} : { effectSource: state.currentEffectSource }
}

// このファイルの候補集めはすべて「破壊する対象」。破壊待機状態のスピリットはそこからさらに破壊されない（TIMING_CHART §1.5）ので外す
const pickEnemyCandidates: typeof pickEnemyCandidatesIncludingPending = (state, targetPid, actorPid, maxBp, extraPredicate = () => true, ...rest) =>
    pickEnemyCandidatesIncludingPending(state, targetPid, actorPid, maxBp, (s) => !isTrashWaiting(s) && extraPredicate(s), ...rest)

type DestroyAction = Extract<EffectAction, { type: "destroy" }>
type DestroyNexusAction = DestroyAction
type Counted<T> = T & { count: number }

// side:"own"（destroyの自分側対象）の候補列挙。ハンドラ本体とpayの判定表（CHECKERS）の両方から呼び、
// 判定と実際の対象がずれないようにする
export function ownSideDestroyCandidates(
    state: GameState,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    filter: ResolvedTargetFilter,
): CardInstance[] {
    // filter を渡すのは kinds:["ultimate"] のときアルティメットも候補へ入れるため（BS24-071 のバトル終了時の自壊。
    // kinds が無い既存のフィルタはスピリットだけなので候補は変わらない）
    return targetableSpirits(state, owner, (s) => matchesTarget(state, owner, s, filter, selfInstanceId), filter)
}

// ponytail: self相対フィルタ（maxBp:"selfBp"等）は解決せずに比べる。pay で使うカードが出たら normalizeFilter を通す
// BP・コスト破壊上限の加算と貫通を通常経路と揃えて適用する（eachFilter・destroyCandidateCountForPay 共用）
function pierceExtraAttempt(pierce: Pierce | undefined): { pierce: Pierce } | undefined {
    return pierce !== undefined ? { pierce } : undefined
}

function applyDestroyCostBonus(
    state: GameState,
    owner: PlayerId,
    srcType: CardType | undefined,
    srcCardId: string | undefined,
    srcInst: CardInstance | null | undefined,
    filter: ResolvedTargetFilter,
    rawFilter: TargetFilter | ResolvedTargetFilter | undefined,
): void {
    if (filter.cost?.max !== undefined) {
        const b = destroyCostThresholdBonusFor(state, owner, srcType, typeof rawFilter?.cost?.max === "number", srcCardId, srcInst, judgeCtxOf(state))
        if (b > 0) filter.cost = { ...filter.cost, max: filter.cost.max + b }
    }
    if (typeof filter.costIgnoringBraves === "object" && filter.costIgnoringBraves.max !== undefined) {
        const numeric = typeof rawFilter?.costIgnoringBraves === "object" && typeof rawFilter.costIgnoringBraves.max === "number"
        const b = destroyCostThresholdBonusFor(state, owner, srcType, numeric, srcCardId, srcInst, judgeCtxOf(state))
        if (b > 0) filter.costIgnoringBraves = { ...filter.costIgnoringBraves, max: filter.costIgnoringBraves.max + b }
    }
}

function applyDestroyFilterBonuses(
    state: GameState,
    owner: PlayerId,
    srcType: CardType | undefined,
    srcCardId: string | undefined,
    srcInst: CardInstance | undefined,
    raw: ResolvedTargetFilter,
): { filter: ResolvedTargetFilter; pierce: Pierce | undefined } {
    const filter: ResolvedTargetFilter = { ...raw }
    const numericMaxBp = typeof raw.maxBp === "number"
    const pierce = filter.maxBp !== undefined ? destroyBpIgnoresSuperArmor(state, owner, srcType, numericMaxBp, srcCardId, srcInst, judgeCtxOf(state)) : undefined
    if (filter.maxBp !== undefined && numericMaxBp) {
        filter.maxBp += destroyBpThresholdBonusFor(state, owner, srcType, numericMaxBp, srcCardId, srcInst, judgeCtxOf(state))
        if ((srcType === "ultimate" || srcType === "spirit") && numericMaxBp) {
            filter.maxBp += uTriggerDestroyBpBonusOn(state, srcInst)
        }
        if (numericMaxBp) filter.maxBp += kyokaBonus(state, owner, "bpDestroy", srcType) * 1000
    }
    applyDestroyCostBonus(state, owner, srcType, srcCardId, srcInst, filter, raw)
    return { filter, pierce }
}

export function enemyDestroyCandidatesForPay(
    state: GameState,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: Extract<EffectAction, { type: "destroy" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): CardInstance[] {
    const opp = opponentOf(owner)
    const srcInst = selfInstanceId ? (findInstanceAnywhere(state, selfInstanceId) ?? undefined) : undefined
    const srcCardId = srcInst?.cardId
    const filter = { ...(action.filter ?? {}) } as unknown as ResolvedTargetFilter
    // 使用可否の判定でも解決時と同じく maxCostPer・maxBpPer を上限に足す（足さないと対象なし扱いになる。BS18-083・CB08-076）
    if (action.filter?.maxCostPer) {
        const delta = action.filter.maxCostPer.amount * countEffectCounter(state, owner, opp, null, action.filter.maxCostPer.counter, srcType)
        if (filter.cost?.max !== undefined) filter.cost = { ...filter.cost, max: filter.cost.max + delta }
        if (typeof filter.costIgnoringBraves === "object" && filter.costIgnoringBraves.max !== undefined) {
            filter.costIgnoringBraves = { ...filter.costIgnoringBraves, max: filter.costIgnoringBraves.max + delta }
        }
    }
    if (action.filter?.maxBpPer && filter.maxBp !== undefined) {
        filter.maxBp += action.filter.maxBpPer.amount * countEffectCounter(state, owner, opp, srcInst ?? null, action.filter.maxBpPer.counter, srcType)
    }
    if (action.filter?.maxCoresPer && filter.maxCores !== undefined) {
        filter.maxCores += action.filter.maxCoresPer.amount * countEffectCounter(state, owner, opp, srcInst ?? null, action.filter.maxCoresPer.counter, srcType)
    }
    if (action.filter?.sameLevelAsSource) {
        const src = selfInstanceId ? [...state.players.p1.field.spirits, ...state.players.p2.field.spirits].find((s) => s.instanceId === selfInstanceId) : undefined
        if (!src) return []
        filter.level = [currentLevel(src).level]
    }
    // ソウルコアの置き先の実効BP以下（BS32-062-2）。normalizeFilter を通らないのでここで解決する。
    // 束縛前の軸が残っていたら置き先が決まっていないので候補なし
    if (action.filter?.maxBpOfPaidDestination || action.filter?.maxCostOfPaidSource || action.filter?.paidDestination) return []
    if (action.filter?.maxBpOfInstance !== undefined) {
        let bp: number | undefined
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const f = state.players[pid].field
            const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === action.filter!.maxBpOfInstance)
            if (inst) bp = effectiveBp(state, pid, inst)
        }
        if (bp === undefined) return []
        filter.maxBp = filter.maxBp === undefined ? bp : Math.min(filter.maxBp, bp)
        delete filter.maxBpOfInstance
    }
    if (action.side === "own") return ownSideDestroyCandidates(state, owner, selfInstanceId, filter)
    // ハンドラと同じ「BP◯以下」「コスト◯以下」の閾値加算（destroyBpThresholdBonus）
    const numericMaxBp = typeof action.filter?.maxBp === "number"
    if (filter.maxBp !== undefined && numericMaxBp) filter.maxBp += destroyBpThresholdBonusFor(state, owner, srcType, numericMaxBp, srcCardId, srcInst, judgeCtxOf(state))
    applyDestroyCostBonus(state, owner, srcType, srcCardId, srcInst, filter, action.filter)
    const bpPierce = filter.maxBp !== undefined ? destroyBpIgnoresSuperArmor(state, owner, srcType, numericMaxBp, srcCardId, srcInst, judgeCtxOf(state)) : undefined
    if (filter.maxBp !== undefined && (srcType === "ultimate" || srcType === "spirit") && numericMaxBp) {
        filter.maxBp += uTriggerDestroyBpBonusOn(state, selfInstanceId ? findSpiritAny(state, selfInstanceId)?.inst : undefined)
    }
    // ハンドラと同じ【強化】（赤）の上限加算（数値で書かれた上限だけ：Q756）
    if (filter.maxBp !== undefined && numericMaxBp) filter.maxBp += kyokaBonus(state, owner, "bpDestroy", srcType) * 1000
    const matches = (s: CardInstance) => matchesTarget(state, opp, s, filter, selfInstanceId)
    const pierce = combinePierce(action.pierce, bpPierce)
    if (action.anySide) return pickAnySideCandidates(state, owner, opp, matches, srcColors, srcType, "other", filter, pierce)
    return pickEnemyCandidates(state, opp, owner, Infinity, matches, srcColors, srcType, "other", filter, pierce)
}

export function destroyCandidateCountForPay(
    state: GameState,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: Extract<EffectAction, { type: "destroy" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): number {
    const opp = opponentOf(owner)
    const srcInst = selfInstanceId ? findSpiritAny(state, selfInstanceId)?.inst : undefined
    const srcCardId = srcInst?.cardId
    if (action.eachFilter) {
        const ids = new Set<string>()
        for (const rawF of action.eachFilter) {
            const { filter: rf, pierce: bpPierce } = applyDestroyFilterBonuses(state, owner, srcType, srcCardId, srcInst, rawF)
            const ok = (s: CardInstance): boolean => !isTrashWaiting(s) && matchesTarget(state, findSpiritAny(state, s.instanceId)?.pid ?? opp, s, rf, selfInstanceId)
            const pierce = combinePierce(action.pierce, bpPierce)
            const list = action.anySide
                ? pickAnySideCandidates(state, owner, opp, ok, srcColors, srcType, "other", rf, pierce)
                : pickEnemyCandidates(state, opp, owner, Infinity, ok, srcColors, srcType, "other", rf, pierce)
            for (const s of list) ids.add(s.instanceId)
        }
        return ids.size
    }
    return enemyDestroyCandidatesForPay(state, owner, selfInstanceId, action, srcColors, srcType).length
}

// コストの破壊（asCost）では、破壊されないネクサスは候補にならない。効果の破壊では候補に残す（Q1711）
function costDenied(state: GameState, owner: PlayerId, pid: PlayerId, n: CardInstance, action: DestroyAction, srcType: CardType | undefined): boolean {
    return action.asCost === true && destroyDenial(state, { ownerPid: pid, target: n, cause: "cost", actorPid: owner, ...(srcType ? { sourceType: srcType } : {}) }) !== null
}

// pay の判定表（destroy{nexus:"only"}）が使う候補数。
// ponytail: filter は normalizeFilter を通さない（self 相対の BP 指定は見ない）。pay で使うカードが出たら通す
export function destroyNexusCandidateCountForPay(
    state: GameState,
    owner: PlayerId,
    action: DestroyAction,
    srcType: CardType | undefined,
): number {
    const opp = opponentOf(owner)
    const sides: PlayerId[] = action.side === "both" ? bothSidesPids(state, srcType) : action.anySide ? uniquePids(owner, opp) : action.side === "own" ? [owner] : [opp]
    const matchesIn = (pid: PlayerId) => (n: CardInstance) =>
        canBeTargeted(state, n) &&
        (action.levelFilter === undefined || action.levelFilter.includes(displayLevel(n).level)) &&
        matchesTarget(state, pid, n, (action.filter ?? {}) as unknown as ResolvedTargetFilter) &&
        !costDenied(state, owner, pid, n, action, srcType)
    return sides.reduce((sum, pid) => sum + state.players[pid].field.nexuses.filter(matchesIn(pid)).length, 0)
}

// 相手のトラッシュにあるマジックカードの色の種類数（重複除く。BS05超獣王ベヒードス）
function distinctOpponentTrashMagicColors(state: GameState, opp: PlayerId): number {
    const colors = new Set<Color>()
    for (const cardId of state.players[opp].trashCards) {
        const card = getCard(cardId)
        if (!isMagicCard(card, "trash", state, opp)) continue
        for (const c of card.colors) colors.add(c)
    }
    return colors.size
}




// 「残り N 体」を再開フレームに積むときは体数を固定する（countCounter を再開のたびに数え直さない）。
// append を付けたものは分割再開の継続（lastMoved に追記する。この効果で破壊した分が選択の中断で消えないように）
function fixedCount(a: DestroyAction, count: number, append = false): DestroyAction {
    if (a.keepOne) throw new Error("fixedCount: keepOne は非対応")
    const { countCounter: _counted, ...rest } = a
    return { ...rest, count, countPerOpponentTrashMagicColors: false, ...(append ? { recordAppend: true } : {}) }
}

// addToSelf（SJ15-09-1・BS39-014-2）：破壊する個体の破壊した時点の実効BP・シンボルの内訳を、
// 破壊バッチの after 引数へ載せて運ぶ。実際に破壊できたときだけ removal の後処理が self へ追加する
function addToSelfAfter(ctx: ActionCtx, action: DestroyAction, targetPid: PlayerId, target: CardInstance) {
    if (!ctx.self || !action.addToSelf) return {}
    return {
        addToSelf: {
            ...(action.addToSelf === "bpAndSymbols" ? { bp: effectiveBp(ctx.state, targetPid, target) } : {}),
            symbols: symbolUnitsForInstance(target).map(symbolUnitToEntry),
            selfInstanceId: ctx.self.instanceId,
        },
    }
}

const destroyHandler = (ctx: ActionCtx, action: Counted<DestroyAction>): void => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId, chosenOption } = ctx
    // maxCostAsLast・maxLv1BpOfLast・sameFamilyAsLast は最初の入りで値に解く。1体ずつ選ぶ再入では先に破壊したカードが lastMoved を書き換えるため（BS23-075・CB07-056・CB07-050）
    const firstMoved = (action.filter?.maxCostAsLast || action.filter?.maxLv1BpOfLast || action.filter?.sameFamilyAsLast) ? lastMovedOf(state)[0] : undefined
    if (firstMoved !== undefined) {
        const card = getCard(firstMoved)
        const f = { ...action.filter! }
        if (f.maxCostAsLast) {
            delete f.maxCostAsLast
            f.cost = { ...f.cost, max: card.cost }
        }
        if (f.maxLv1BpOfLast) {
            const lv1 = card.levels.find((l) => l.level === 1)
            if (lv1) {
                delete f.maxLv1BpOfLast
                f.maxBp = lv1.bp
            }
        }
        if (f.sameFamilyAsLast && card.family.length > 0) {
            delete f.sameFamilyAsLast
            f.family = card.family
        }
        action = { ...action, filter: f }
    }
    // 後続の動作へ印を持ち越さないよう、この破壊だけのコピーに付ける
    const marks: Partial<DestroyContext> = {
        ...(action.suppressOnDestroy || action.suppressOwnEffects === true ? { suppressOnDestroy: true as const } : {}),
        ...(action.suppressOwnEffects !== undefined ? { suppressOwnEffects: action.suppressOwnEffects } : {}),
        ...(action.braveCantRemain ? { braveCantRemain: true as const } : {}),
        ...(action.forbidOpponentDestroyBurst ? { forbidOpponentDestroyBurst: true as const } : {}),
        ...(action.destroyRedirect ? { destroyRedirect: action.destroyRedirect } : action.voidNonSoulCoreIfOpponent !== undefined ? { destroyRedirect: { kind: "voidNonSoulCoreIfOpponent" as const, count: action.voidNonSoulCoreIfOpponent, actorPid: owner } } : {}),
        ...(action.summonBottomKourinOriginOnLeave ? { summonBottomKourinOriginOnLeave: action.summonBottomKourinOriginOnLeave } : {}),
        ...(action.unblockIfBlocker ? { unblockIfBlocker: true as const } : {}),
        ...(action.bpZeroDestroy || action.filter?.maxBp === 0 ? { byBpZero: true as const } : {}),
        ...(action.remainRestedIfFilter ? { remainRestedIfFilter: action.remainRestedIfFilter } : {}),
        ...(action.ifBraveRemained ? { braveRemainedAction: { actorPid: owner, action: action.ifBraveRemained, ...(srcType !== undefined ? { sourceType: srcType } : {}), ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}) } } : {}),
    }
    const marked = Object.keys(marks).length > 0
    const alreadyMarked = marked && (Object.keys(marks) as (keyof DestroyContext)[]).every((k) => ctx.destroyContext?.[k] !== undefined)
    const destroyContext = marked && !alreadyMarked ? { ...ctx.destroyContext, ...marks } : ctx.destroyContext
    // all／anySide など ctx.destroyContext を直接読む経路にも印を届ける（印は true かオブジェクトなので、鍵の有無で再入済みを見る）
    if (marked && !alreadyMarked) return destroyHandler({ ...ctx, destroyContext }, action)
    // kindSwitch（BS26-053-4）：「BP破壊効果」（BP数値・自BP以下。最高BPなどは除く：Q20385）ごとに、対象をアルティメットへ変えるかを持ち主に確認する
    if (action.kindSwitch === undefined && action.side === undefined && !action.anySide && !action.all && !action.eachFilter && action.nexus === undefined && action.filter?.kinds === undefined && action.filter?.maxBp !== undefined && grantedBpDestroySwitch(state, owner, self)) {
        requestChoice(state, owner, `${sourceName}：破壊する対象をスピリットからアルティメットに変更しますか？`, [], false, { ...action, kindSwitch: "asked" }, self, "option", [KIND_SWITCH_ULTIMATE, "変更しない"])
        return
    }
    if (action.kindSwitch === "asked") {
        action = { ...action, kindSwitch: "done", ...(chosenOption === KIND_SWITCH_ULTIMATE ? { filter: { ...action.filter, kinds: ["ultimate" as const] } } : {}) }
    }
        if (action.all) {
            destroyAllTargets(ctx, action)
            return
        }
        if (action.eachOwnSymbolColor) {
            destroyEachOwnSymbolColor(ctx, action, destroyContext)
            return
        }
        // eachFilter：「コスト0/1/2/3/4の相手のスピリット1体ずつを破壊する」。条件ごとに1体を選び終えてから、1つの同時破壊にまとめる
        // （1文の破壊は同時。sequence で分けると1体ごとに破壊誘発とバーストが挟まる。2026-11-14 ユーザー確認。#552）。
        // eachChosen は選択の再入で持ち回る途中経過（候補のいない条件は ""）
        if (action.eachFilter) {
            const resolvedFilters = action.eachFilter.map((f) => applyDestroyFilterBonuses(state, owner, srcType, self?.cardId, self ?? undefined, f))
            const bestEachPierce = resolvedFilters.reduce<Pierce | undefined>((acc, r) => combinePierce(acc, r.pierce), action.pierce)
            const eachExtraAttempt = pierceExtraAttempt(bestEachPierce)
            let ids = action.picked?.ids
            if (!ids) {
                const chosen = [...(action.eachChosen ?? [])]
                let fromChoice = action.choosing ? targetInstanceId : undefined
                while (chosen.length < resolvedFilters.length) {
                    const { filter: rf, pierce: bpPierce } = resolvedFilters[chosen.length]!
                    const ok = (s: CardInstance): boolean =>
                        !chosen.includes(s.instanceId) &&
                        !isTrashWaiting(s) &&
                        matchesTarget(state, findSpiritAny(state, s.instanceId)?.pid ?? opp, s, rf, self?.instanceId)
                    const pierce = combinePierce(action.pierce, bpPierce)
                    const pool = action.anySide
                        ? pickAnySideCandidates(state, owner, opp, ok, srcColors, srcType, "other", rf, pierce)
                        : pickEnemyCandidates(state, opp, owner, Infinity, ok, srcColors, srcType, "other", rf, pierce)
                    let id: string
                    if (pool.length <= 1) id = pool[0]?.instanceId ?? ""
                    else if (!state.interactiveTargets)
                        id = action.anySide
                            ? (pickAnySideByBp(state, owner, opp, Infinity, ok, srcColors, srcType, "other", true, pierce, rf)?.inst.instanceId ?? "")
                            : (pickEnemyByBp(state, opp, owner, Infinity, ok, srcColors, srcType, "other", rf, pierce)?.instanceId ?? "")
                    else if (fromChoice !== undefined && pool.some((s) => s.instanceId === fromChoice)) id = fromChoice
                    else {
                        suspend(state, {
                            pid: owner,
                            kind: "target",
                            prompt: `${sourceName}の破壊効果：破壊する対象を選んでください`,
                            candidates: pool.map((s) => s.instanceId),
                            optional: false,
                            action: { ...action, eachChosen: chosen, choosing: true },
                            selfInstanceId: self ? self.instanceId : null,
                        })
                        return
                    }
                    fromChoice = undefined
                    chosen.push(id)
                }
                ids = chosen.filter((x) => x !== "")
            }
            const eachPool = [
                ...new Set(
                    resolvedFilters.flatMap(({ filter: rf, pierce: bpPierce }) => {
                        const ok = (s: CardInstance): boolean => !isTrashWaiting(s) && matchesTarget(state, findSpiritAny(state, s.instanceId)?.pid ?? opp, s, rf, self?.instanceId)
                        const pierce = combinePierce(action.pierce, bpPierce)
                        const list = action.anySide
                            ? pickAnySideCandidates(state, owner, opp, ok, srcColors, srcType, "other", rf, pierce)
                            : pickEnemyCandidates(state, opp, owner, Infinity, ok, srcColors, srcType, "other", rf, pierce)
                        return list.map((s) => s.instanceId)
                    }),
                ),
            ]
            const passed = gatePickedTargets(
                ctx,
                action,
                ids,
                eachPool,
                (id) => findSpiritAny(state, id) ?? undefined,
                attemptOf(ctx, "destroy", "targeted", eachExtraAttempt),
                (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            )
            if (passed === null) return
            if (passed.length === 0) {
                log(state, `${sourceName}の破壊効果：対象がいなかった。`)
                return
            }
            const redirectedTo = action.picked?.redirectedTo
            destroyTargetsBatch(state, owner, passed.map((instanceId) => ({ pid: findSpiritAny(state, instanceId)!.pid, instanceId, ...(redirectedTo === instanceId ? { context: { ...destroyContext, byKagemushaEffect: true } } : {}) })), destroyContext, {
                ...(action.drawPerDestroyed ? { drawPerDestroyed: action.drawPerDestroyed } : {}),
                ...millPerDestroyedAfter(ctx, action.millPerDestroyed),
                ...(action.thenDrawFixed ? { thenDrawFixed: action.thenDrawFixed } : {}),
                ...(self ? { selfInstanceId: self.instanceId } : {}),
            })
            return
        }
        // 絞り込みは共通の TargetFilter に一本化（maxBp/keyword/cost と、self相対BP＝
        // maxBpFromSelf「召喚されたスピリットのBP以下」・bpEqualsSelf「selfと同BP」）。
        // self 相対BPは normalizeFilter が数値へ解決し、self 不在なら SELF_REQUIRED を返す
        const filter = normalizeFilter(ctx, action)
        // 器BS16：destroyBpThresholdBonus（BS16-061暗雲射す鬼ヶ島）。自分のスピリット/マジックの
        // 効果による破壊のときだけ、「BP◯以下を破壊する」の閾値に加算する（ブレイヴ・ネクサスの効果には効かない）
        const numericMaxBp = typeof action.filter?.maxBp === "number"
        const bpPierce = filter !== SELF_REQUIRED && filter.maxBp !== undefined ? destroyBpIgnoresSuperArmor(state, owner, srcType, numericMaxBp, self?.cardId, self, judgeCtxOf(state)) : undefined
        const armorIgnore = combinePierce(action.pierce, bpPierce)
        const extraAttempt = pierceExtraAttempt(armorIgnore)
        if (filter !== SELF_REQUIRED && filter.maxBp !== undefined) {
            const bonus = destroyBpThresholdBonusFor(state, owner, srcType, numericMaxBp, self?.cardId, self, judgeCtxOf(state), action.activationLevel)
            if (bonus > 0) filter.maxBp += bonus
            if ((srcType === "ultimate" || srcType === "spirit") && numericMaxBp) filter.maxBp += uTriggerDestroyBpBonusOn(state, self ?? undefined)
        }
        if (filter !== SELF_REQUIRED) applyDestroyCostBonus(state, owner, srcType, self?.cardId, self, filter, action.filter)
        // 【強化】（赤・BS19）：BP破壊効果の上限+1000×n。数値で書かれた上限だけ（「このスピリットのBP以下」には効かない：Q756）
        if (filter !== SELF_REQUIRED && filter.maxBp !== undefined && typeof action.filter?.maxBp === "number") {
            const kyoka = kyokaBonus(state, owner, "bpDestroy", srcType) * 1000
            if (kyoka > 0) filter.maxBp += kyoka
        }
        // highestBp／lowestBp（BS19-X01・SD54-006）：候補（効果を受けないものを除く Q17211・Q17219）の実効BPの最大値／最小値を
        // maxBp・minBp へ解決する。同値が複数残れば候補全員が一致するので、対話時は対象選択に回る
        if (filter !== SELF_REQUIRED && (action.filter?.highestBp || action.filter?.lowestBp)) {
            const highest = action.filter.highestBp === true
            const pool = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
            if (pool.length > 0) {
                const edge = pool.reduce(
                    (m, s) => (highest ? Math.max(m, effectiveBp(state, opp, s)) : Math.min(m, effectiveBp(state, opp, s))),
                    highest ? -Infinity : Infinity,
                )
                // 上限／下限だけだとそれ以下／それ以上の全員が候補に残っていた（2026-12-03 ユーザー指摘）。境界値ちょうどに絞る
                filter.maxBp = edge
                filter.minBp = edge
            }
        }
        // highestCost／lowestCost：この効果を受けるものの中での最大・最小（Q6149・Q6766）。効果を受けないものも数える
        // matchesTarget の判定（ライフが対象の BS43-060。Q6988）とは数える範囲が違うので、ここで cost へ解決して欄を外す
        if (filter !== SELF_REQUIRED && (filter.highestCost || filter.lowestCost)) {
            const highest = filter.highestCost === true
            delete filter.highestCost
            delete filter.lowestCost
            const pool = action.anySide
                ? pickAnySideCandidates(state, owner, opp, (s) => !isTrashWaiting(s) && matchesTarget(state, state.players[owner].field.spirits.includes(s) ? owner : opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter, armorIgnore)
                : pickEnemyCandidates(state, opp, owner, Infinity, (s) => !isTrashWaiting(s) && matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "other", filter)
            const edge = costEdge(pool, highest)
            if (edge !== undefined) filter.cost = { ...(filter.cost ?? {}), min: edge, max: edge }
        }
        if (filter === SELF_REQUIRED) {
            log(state, `${sourceName}の破壊効果：BP参照元がいなかった。`)
            return
        }
        // BP上限も filter 側で判定するため、候補列挙には上限を渡さない（Infinity）
        const limitBp = Infinity
        // excludeTarget（BS06計画された場外乱闘Lv2）：誘発から渡ってくる targetInstanceId（＝ブロッカー）は
        // 破壊する対象ではなく**除外する**対象。exhaustHandlerのexcludeTargetと同じ考え方
        const excludedId = action.excludeTarget ? targetInstanceId : undefined
        // 破壊待機状態のスピリットは、そこからさらに破壊されない（TIMING_CHART §1.5）ので候補にしない。
        // 勝敗の誘発を敗者の破壊待機の列で解決するので、敗者がまだ場にいる（#554）
        const matchesFilter = (s: CardInstance) =>
            s.instanceId !== excludedId && !isTrashWaiting(s) && matchesTarget(state, opp, s, filter, self?.instanceId)
        // F0911-5（CB09-018-1・Q13680）：repeatCount / simultaneousRepeatCounter。
        // 回数ぶん対象を先にすべて選び（同一対象の重複選択可）、重複を除いて1回の同時破壊にまとめる。
        // 「その効果を受けない」は gatePickedTargets で1体につき1回だけ聞く
        if (action.repeatCount !== undefined || action.simultaneousRepeatCounter !== undefined) {
            const totalPicks =
                action.simultaneousRepeatCounter !== undefined
                    ? countEffectCounter(state, owner, opp, self, action.simultaneousRepeatCounter, srcType)
                    : action.repeatCount!
            if (totalPicks <= 0) {
                log(state, `${sourceName}の破壊効果：対象がいなかった。`)
                return
            }
            const list = pickEnemyCandidates(state, opp, owner, Infinity, matchesFilter, srcColors, srcType, "other", filter, armorIgnore)
            let ids = action.picked?.ids
            if (!ids) {
                const pickedSoFar = action.pendingTargets ?? []
                if (action.choosing && targetInstanceId !== undefined) {
                    const nextPicked = [...pickedSoFar, targetInstanceId]
                    if (nextPicked.length < totalPicks) {
                        const { choosing: _c, picked: _p, ...rest } = action
                        ctx.resolve({ ...rest, pendingTargets: nextPicked })
                        return
                    }
                    ids = [...new Set(nextPicked)]
                } else if (list.length === 0) {
                    ids = [...new Set(pickedSoFar)]
                } else if (state.interactiveTargets && list.length > 1) {
                    const { choosing: _c, picked: _p, ...rest } = action
                    suspend(state, {
                        pid: owner,
                        kind: "target",
                        prompt: `${sourceName}の破壊効果：破壊する対象を選んでください（${pickedSoFar.length + 1}/${totalPicks}）`,
                        candidates: list.map((s) => s.instanceId),
                        optional: false,
                        action: { ...rest, choosing: true, pendingTargets: pickedSoFar },
                        selfInstanceId: self ? self.instanceId : null,
                    })
                    return
                } else {
                    const sorted = [...list].sort((a, b) => effectiveBp(state, opp, b) - effectiveBp(state, opp, a))
                    const autoPicked = [...pickedSoFar]
                    for (const s of sorted) {
                        if (autoPicked.length >= totalPicks) break
                        if (!autoPicked.includes(s.instanceId)) autoPicked.push(s.instanceId)
                    }
                    while (autoPicked.length < totalPicks) autoPicked.push(sorted[0]!.instanceId)
                    ids = [...new Set(autoPicked)]
                }
            }
            const passed = gatePickedTargets(
                ctx,
                action,
                ids,
                list.map((s) => s.instanceId),
                (id) => findSpiritAny(state, id) ?? undefined,
                attemptOf(ctx, "destroy", "targeted", extraAttempt),
                (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            )
            if (passed === null) return
            if (passed.length === 0) {
                log(state, `${sourceName}の破壊効果：対象がいなかった。`)
                return
            }
            const redirectedTo = action.picked?.redirectedTo
            destroyTargetsBatch(state, owner, passed.map((instanceId) => ({ pid: findSpiritAny(state, instanceId)!.pid, instanceId, ...(redirectedTo === instanceId ? { context: { ...destroyContext, byKagemushaEffect: true } } : {}) })), destroyContext, {
                ...(action.drawPerDestroyed ? { drawPerDestroyed: action.drawPerDestroyed } : {}),
                ...millPerDestroyedAfter(ctx, action.millPerDestroyed),
                ...(action.thenDrawFixed ? { thenDrawFixed: action.thenDrawFixed } : {}),
                ...(self ? { selfInstanceId: self.instanceId } : {}),
            })
            return
        }
        if (action.eventTargetOnly && targetInstanceId === undefined) {
            log(state, `${sourceName}の破壊効果：対象がいなかった。`)
            return
        }
        if (targetInstanceId !== undefined && !action.excludeTarget && !action.choosing && !action.picked) {
            // pendingChoice解決：選ばれた1体のみ破壊する。
            // 候補列挙（pickEnemyCandidates）では除外済みでも、この経路はここで改めて免疫を判定する
            // （coreRemove / returnToHand と同じ考え方。選択の提示から解決までの間に状態が変わりうる）。
            // anySide対応のためfindSpiritAnyで両陣営から検索する（instanceIdはゲーム内で一意）
            const found0 = findSpiritAny(state, targetInstanceId)
            if (!found0) {
                log(state, `${sourceName}の破壊効果：対象がいなかった。`)
                return
            }
            // 付け替えの答えで再入すると picked が立つので、この分岐には来ない（汎用の選択経路が picked を読む）
            const moved = settleOne(ctx, action, found0.inst, pickEnemyCandidates(state, opp, owner, Infinity, matchesFilter, srcColors, srcType, "destroy", filter, armorIgnore).map((s) => s.instanceId), attemptOf(ctx, "destroy", "targeted", extraAttempt))
            if (moved === null) return
            const found = findSpiritAny(state, moved.instanceId) ?? found0
            // クライアントが先に選んだ対象（castMagic の targetInstanceId）も通るので、陣営もここで見る
            if (!action.anySide && found.pid !== (action.side === "own" ? owner : opp)) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の対象にできない。`)
                return
            }
            // 対象指定なので scope は "targeted"（「相手の効果の対象にならない」がここでは効く）
            const destroyAttempt = attemptOf(ctx, "destroy", "targeted", extraAttempt)
            // 「手札を破棄することで効果を受けない」は**払うかを守る側に聞いてから**判定する
            // （BS08竜騎集う円卓Lv2。聞いたら中断し、応答後にこのアクションが解決し直される）
            if (askPayToNegateIfNeeded(state, found.pid, found.inst, destroyAttempt, action, self, sourceName)) return
            const resisted = resistanceAgainst(state, found.pid, found.inst, destroyAttempt)
            if (resisted) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                return
            }
            // 明示ターゲット（誘発が渡す対象・選択の再開）にも filter を適用する。
            // ここを飛ばすと「BP3000以下を破壊」のような条件が、対象を渡された経路でだけ無視される
            // （2026-08-10、destroyExhausted を filter.rested へ畳んだときに判明。あちらは見ていた）
            if (!matchesTarget(state, found.pid, found.inst, filter, self?.instanceId)) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の対象条件を満たさない。`)
                return
            }
            // drawPerDestroyed（BS11-006）は「実際に破壊できた数」を数える必要があるので、
            // 数え方と中断の扱いを持っている destroyTargetsBatch を通す
            if (action.drawPerDestroyed || action.millPerDestroyed || action.thenDrawFixed || action.addToSelf || action.voidCoreToSelfPerDestroyed) {
                destroyTargetsBatch(
                    state,
                    owner,
                    [{ pid: found.pid, instanceId: found.inst.instanceId }],
                    destroyContext,
                    {
                        ...(action.drawPerDestroyed ? { drawPerDestroyed: action.drawPerDestroyed } : {}),
                        ...millPerDestroyedAfter(ctx, action.millPerDestroyed),
                        ...(action.thenDrawFixed ? { thenDrawFixed: action.thenDrawFixed } : {}),
                        ...(action.voidCoreToSelfPerDestroyed ? { voidCoreToSelfPerDestroyed: true as const } : {}),
                        ...addToSelfAfter(ctx, action, found.pid, found.inst),
                        ...(self ? { selfInstanceId: self.instanceId } : {}),
                    },
                )
                return
            }
            destroySpirit(state, found.pid, found.inst.instanceId, "destroy", destroyContext, { allowSuspend: true })
            return
        }
        // interactive の選択後に再入するときは excludeTarget を落とす。
        // 残したままだと、**プレイヤーが選んだ instanceId を「除外する対象」と誤読**して
        // 誰も破壊されず、同じ選択待ちが立ち続ける（＝実プレイで進行不能になる。
        // BS06-088 計画された場外乱闘Lv2 で再現。exhaustHandler は先に同じ対策をしていた）
        const { excludeTarget: _excludeTarget, ...actionForChoice } = action
        // countPerOpponentTrashMagicColors指定時はcountを無視し、相手のトラッシュのマジックカード
        // の色の種類数を対象数として使う（BS05超獣王ベヒードス）
        // countCounter指定時はcount×EffectCounterの値を破壊数として使う
        const resolvedCount = action.countCounter !== undefined
            ? countedAmount(state, owner, opp, self, action.count ?? 1, action.countCounter, srcType)
            : action.countPerOpponentTrashMagicColors
            ? distinctOpponentTrashMagicColors(state, opp)
            : action.count
        if (resolvedCount === 0) {
            log(state, `${sourceName}の破壊効果：カウントが0のため発動しなかった。`)
            return
        }
        // 複数の対象は全部選んでから同時に破壊する（2026-11-12 ユーザー決定。pickTargets.ts）。
        // side:"own"＝自分側（持ち主が選ぶ。自分の効果なので耐性は挟まない）／anySide＝両陣営（相手側だけ耐性を見る）／
        // chooserIsTarget（BS10-101 ハングドマン）＝破壊される側が選ぶ
        // 体数はここで固定する（選択の再入で countCounter を数え直さない）
        const pickAction = fixedCount(actionForChoice, resolvedCount)
        const own = action.side === "own"
        const pool: CardInstance[] = own
            ? ownSideDestroyCandidates(state, owner, self?.instanceId, filter)
            : action.anySide
              ? pickAnySideCandidates(state, owner, opp, matchesFilter, srcColors, srcType, "other", filter, armorIgnore)
              : (() => {
                    const c = pickEnemyCandidates(state, opp, owner, limitBp, matchesFilter, srcColors, srcType, "other", filter, armorIgnore)
                    // lowestCost：最低コストの同点だけが候補（同点なら使用者が選ぶ。BS19_PLAN §2.2）
                    if (c.length === 0) return c
                    // highestCores（BS38-RV006）：置かれているコアが最も多い同点だけが候補（同数は自分が1体選ぶ。Q6169）
                    if (action.highestCores) {
                        const high = Math.max(...c.map((x) => x.cores))
                        return c.filter((x) => x.cores === high)
                    }
                    // highestCost（BS26-X05）：いまのコスト（合体・増減込み）が最も高い同点だけが候補
                    if (action.highestCost) {
                        const high = Math.max(...c.map((x) => instBaseCost(x)))
                        return c.filter((x) => instBaseCost(x) === high)
                    }
                    if (!action.lowestCost) return c
                    const low = Math.min(...c.map((x) => getCard(x.cardId).cost))
                    return c.filter((x) => getCard(x.cardId).cost === low)
                })()
        let ids: string[] | null
        if (state.interactiveTargets) {
            ids = pickTargets(ctx, pickAction, {
                candidates: pool.map((sp) => sp.instanceId),
                count: resolvedCount,
                upTo: action.upTo === true,
                prompt: own || action.chooserIsTarget ? `${sourceName}：破壊する自分のスピリットを選んでください` : `${sourceName}の破壊効果：破壊するスピリットを選んでください`,
                verb: "破壊する",
                ...(action.chooserIsTarget ? { chooserPid: opp } : {}),
            })
            if (ids === null) return
        } else {
            // 自動選択：自分側は実効BP最大、両陣営は pickAnySideByBp、相手が選ぶなら相手が差し出すであろう実効BP最小（CHOOSER_RULES.md §2）、
            // それ以外はコスト最小（lowestCost）か実効BP最大
            ids = []
            const picked = new Set<string>()
            const fresh = (sp: CardInstance) => matchesFilter(sp) && !picked.has(sp.instanceId)
            for (let i = 0; i < resolvedCount; i++) {
                const target = own
                    ? pool.filter((sp) => !picked.has(sp.instanceId)).reduce<CardInstance | null>((b, sp) => (b === null || effectiveBp(state, owner, sp) > effectiveBp(state, owner, b) ? sp : b), null)
                    : action.anySide
                      ? pickAnySideByBp(state, owner, opp, limitBp, fresh, srcColors, srcType, "other", true, armorIgnore)?.inst ?? null
                      : action.highestCost || action.highestCores
                        ? pool.filter((sp) => !picked.has(sp.instanceId)).reduce<CardInstance | null>((b, sp) => (b === null || effectiveBp(state, opp, sp) > effectiveBp(state, opp, b) ? sp : b), null)
                      : action.lowestCost
                        ? pickEnemyLowestCost(state, opp, owner, fresh, srcColors, srcType)
                        : action.chooserIsTarget
                          ? pickEnemyCandidates(state, opp, owner, limitBp, fresh, srcColors, srcType, "other", filter, armorIgnore).reduce<CardInstance | null>((b, sp) => (b === null || effectiveBp(state, opp, sp) < effectiveBp(state, opp, b) ? sp : b), null)
                          : pickEnemyByBp(state, opp, owner, limitBp, fresh, srcColors, srcType, "other", filter, armorIgnore)
                if (!target) break
                picked.add(target.instanceId)
                ids.push(target.instanceId)
            }
        }
        const passed = gatePickedTargets(
            ctx,
            pickAction,
            ids,
            pool.map((sp) => sp.instanceId),
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "destroy", "targeted", extraAttempt),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            (pid) => pid === owner && (own || action.anySide === true),
        )
        if (passed === null) return
        if (passed.length === 0) {
            // thenDrawFixed（BS14-010）：対象0体でも「その後」のドローは発火する
            if (action.thenDrawFixed) draw(state, owner, action.thenDrawFixed)
            log(state, `${sourceName}の破壊効果：対象がいなかった。`)
            return
        }
        const redirectedTo = action.picked?.redirectedTo
        const ctxWithPierce = action.pierce !== undefined && destroyContext.pierce !== action.pierce ? { ...destroyContext, pierce: action.pierce } : destroyContext
        destroyTargetsBatch(
            state,
            owner,
            passed.map((instanceId) => ({ pid: findSpiritAny(state, instanceId)!.pid, instanceId, ...(redirectedTo === instanceId ? { context: { ...ctxWithPierce, byKagemushaEffect: true } } : {}) })),
            ctxWithPierce,
            {
                ...(action.drawPerDestroyed ? { drawPerDestroyed: action.drawPerDestroyed } : {}),
                ...millPerDestroyedAfter(ctx, action.millPerDestroyed),
                ...(action.thenDrawFixed ? { thenDrawFixed: action.thenDrawFixed } : {}),
                ...(action.voidCoreToSelfPerDestroyed ? { voidCoreToSelfPerDestroyed: true as const } : {}),
                ...(passed.length === 1 ? addToSelfAfter(ctx, action, findSpiritAny(state, passed[0]!)!.pid, findSpiritAny(state, passed[0]!)!.inst) : {}),
                ...(self ? { selfInstanceId: self.instanceId } : {}),
            },
        )
}

type AllTargetsSpec = { filter?: TargetFilter; anySide?: boolean; side?: "own" | "both"; pierce?: Pierce }

// destroy{all} の対象（破壊はしない）。simultaneous が複数の destroy{all} の対象をまとめるときにも使う。
// 範囲破壊。untargetable（ワルキューレ）は範囲に無力なので当たるが、
// 全効果免疫（フェザーバリア）・装甲該当・マジック効果耐性該当のスピリットは除外する。
// anySide／side は「どちらのフィールドを見るか」＝対象プールの選択なので filter には含めない
export function destroyAllTargetList(ctx: ActionCtx, action: AllTargetsSpec): { pid: PlayerId; instanceId: string }[] | typeof SELF_REQUIRED {
    const { state, owner, opp, self, srcType } = ctx
        const areaFilter = normalizeFilter(ctx, action)
        if (areaFilter === SELF_REQUIRED) return SELF_REQUIRED
        // 【強化】（赤）：destroy{all} の「BP◯以下をすべて破壊する」も数値で書かれた上限なら同じく+1000×n（Q756）
        const numericMaxBp = areaFilter.maxBp !== undefined && typeof action.filter?.maxBp === "number"
        if (numericMaxBp && areaFilter.maxBp !== undefined) {
            const kyoka = kyokaBonus(state, owner, "bpDestroy", srcType) * 1000
            if (kyoka > 0) areaFilter.maxBp += kyoka
            // destroyBpThresholdBonus も「すべて破壊」の数値の上限に乗る（BS32 F1。Q22378 の文面どおり）
            areaFilter.maxBp += destroyBpThresholdBonusFor(state, owner, srcType, true, self?.cardId, self, judgeCtxOf(state))
        }
        applyDestroyCostBonus(state, owner, srcType, self?.cardId, self, areaFilter, action.filter)
        const allPierce = combinePierce(action.pierce, areaFilter.maxBp !== undefined ? destroyBpIgnoresSuperArmor(state, owner, srcType, numericMaxBp, self?.cardId, self, judgeCtxOf(state)) : undefined)
        const extraAttempt = pierceExtraAttempt(allPierce)
        const oppTargets = action.side === "own" ? [] : fieldCandidates(state.players[opp], areaFilter)
            .filter(
                (s) =>
                    matchesTarget(state, opp, s, areaFilter, self?.instanceId) &&
                    boardResistanceAgainst(state, opp, s, attemptOf(ctx, "destroy", "area", extraAttempt)) === null,
            )
            .map((s) => ({ pid: opp, inst: s }))
        // anySide / side:"both" 指定時は自分側も対象に含める（装甲・マジック効果耐性は既存のanySide系アクションと
        // 同様に自分側には適用しない非対称ルール。BS04魔龍帝ジークフリードLv3）
        const ownTargets = action.anySide || action.side === "own" || action.side === "both"
            ? fieldCandidates(state.players[owner], areaFilter)
                  .filter(
                      (s) =>
                          matchesTarget(state, owner, s, areaFilter, self?.instanceId) &&
                          boardResistanceAgainst(state, owner, s, attemptOf(ctx, "destroy", "area", extraAttempt)) === null,
                  )
                  .map((s) => ({ pid: owner, inst: s }))
            : []
        // 封印された魔導書Lv1：マジックで「スピリットすべて」を対象にしたとき、
        // 片側だけに変更する選択が済んでいればその側に絞る（anySide の単体対象と同じ扱い）
        const keepPid = bothSidesRedirectKeepPid(state, srcType)
        return [...oppTargets, ...ownTargets]
            .filter((t) => keepPid === null || t.pid === keepPid)
            .map((t) => ({ pid: t.pid, instanceId: t.inst.instanceId }))
}

// 「すべて」の破壊は範囲の効果（attempt が "area"）。1体を対象に取る destroy とは耐性の判定が違うので、destroy{all} もここを通す
function destroyAllTargets(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "destroy" }>,
): void {
    const { state, sourceName } = ctx
        const list = destroyAllTargetList(ctx, action)
        if (list === SELF_REQUIRED) {
            log(state, `${sourceName}：BP参照元がいなかった。`)
            return
        }
        // F54C-7（BS54-076）：スピリット/アルティメットと同時にネクサス・創界神ネクサスも破壊するときは、破壊前に全対象を確定する
        const areaFilter = action.alsoNexus === true || action.alsoGrandwalker === true ? normalizeFilter(ctx, action) : null
        const keepPid = bothSidesRedirectKeepPid(state, ctx.srcType)
        const sides: PlayerId[] = (action.side === "own" ? [ctx.owner] : action.anySide || action.side === "both" ? [ctx.opp, ctx.owner] : [ctx.opp]).filter(
            (p) => keepPid === null || p === keepPid,
        )
        const nexusTargets =
            action.alsoNexus === true && areaFilter !== null && areaFilter !== SELF_REQUIRED
                ? sides.flatMap((pid) =>
                      state.players[pid].field.nexuses
                          .filter((n) => !isTrashWaiting(n) && matchesTarget(state, pid, n, areaFilter, ctx.self?.instanceId))
                          .map((n) => ({ pid, instanceId: n.instanceId })),
                  )
                : []
        const gwTargets =
            action.alsoGrandwalker === true && areaFilter !== null && areaFilter !== SELF_REQUIRED
                ? sides.flatMap((pid) =>
                      state.players[pid].field.grandwalkers
                          .filter((gw) => !isTrashWaiting(gw) && matchesTarget(state, pid, gw, areaFilter, ctx.self?.instanceId))
                          .map((gw) => ({ pid, m: gw })),
                  )
                : []
        const allPierce = combinePierce(action.pierce, action.filter?.maxBp !== undefined ? destroyBpIgnoresSuperArmor(state, ctx.owner, ctx.srcType, typeof action.filter.maxBp === "number", ctx.self?.cardId, ctx.self, judgeCtxOf(state)) : undefined)
        const extraAttempt = pierceExtraAttempt(allPierce)
        const settled = settleList(ctx, action, list, attemptOf(ctx, "destroy", "area", extraAttempt))
        if (settled === null) return
        if (settled.length > 0 || (nexusTargets.length === 0 && gwTargets.length === 0)) {
            destroyTargetList(ctx, settled, action)
        }
        if (nexusTargets.length > 0) {
            const nexusCtx = allPierce !== undefined && ctx.destroyContext.pierce !== allPierce ? { ...ctx.destroyContext, pierce: allPierce } : ctx.destroyContext
            for (const t of nexusTargets) destroyNexus(state, t.pid, t.instanceId, nexusCtx)
        }
        if (gwTargets.length > 0) {
            const srcIsGw = ctx.self !== null && getCard(ctx.self.cardId).nexusKind === "grandwalker"
            destroyGrandwalkerTargets(
                state,
                ctx.owner,
                gwTargets,
                sourceName,
                srcIsGw,
                ctx.srcType,
                ctx.srcColors,
                ctx.self?.cardId ?? state.currentEffectSource?.cardId,
                ctx.self?.instanceId,
                false,
                allPierce,
                action.braveCantRemain === true,
            )
        }
}

// 「1体を残し、それ以外すべてを破壊する」（F23。BS39-XX03・Q19482）。
// 効果を受ける候補（破壊待機中は除外）から効果の使用者が残す1体を選び、残りの候補すべてを同時に破壊する。
// 効果を受けない個体はそもそも候補に入らないため「残す1体」に指定できない
function destroyKeepOneTargets(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "destroy" }>,
): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const list = destroyAllTargetList(ctx, action)
    if (list === SELF_REQUIRED) {
        log(state, `${sourceName}：BP参照元がいなかった。`)
        return
    }
    const keepPierce = combinePierce(action.pierce, action.filter?.maxBp !== undefined ? destroyBpIgnoresSuperArmor(state, ctx.owner, ctx.srcType, typeof action.filter.maxBp === "number", ctx.self?.cardId, ctx.self, judgeCtxOf(state)) : undefined)
    const extraAttempt = pierceExtraAttempt(keepPierce)
    // settleList の「払って受けない」確認からの再入時はすでに doomed が決まっている
    if (action.picked !== undefined && action.picked.settled !== true) {
        const doomed = list.filter((t) => action.picked!.ids.includes(t.instanceId))
        const settled = settleList(ctx, action, doomed, attemptOf(ctx, "destroy", "area", extraAttempt))
        if (settled === null) return
        destroyTargetList(ctx, settled, action)
        return
    }
    const candidates = list
        .map((t) => findSpiritAny(state, t.instanceId)?.inst)
        .filter((inst): inst is CardInstance => inst !== undefined && !isTrashWaiting(inst))
    if (candidates.length <= 1) {
        log(state, `${sourceName}：残す1体以外の破壊対象がいなかった。`)
        destroyTargetList(ctx, [], action)
        return
    }
    let keptId: string | undefined =
        action.choosing && targetInstanceId !== undefined && candidates.some((c) => c.instanceId === targetInstanceId)
            ? targetInstanceId
            : undefined
    if (keptId === undefined) {
        if (
            tryInteractiveTargetChoice(
                state,
                owner,
                self,
                `${sourceName}：残す対象を1体選んでください`,
                candidates,
                { ...action, choosing: true },
                null,
            )
        ) {
            return
        }
        // 非対話（テスト・自動解決）は destroyDuplicateNames と同じく先頭側を残す
        keptId = candidates[0]!.instanceId
    }
    const candidateIds = new Set(candidates.map((c) => c.instanceId))
    const doomed = list.filter((t) => t.instanceId !== keptId && candidateIds.has(t.instanceId))
    const settled = settleList(ctx, action, doomed, attemptOf(ctx, "destroy", "area", extraAttempt))
    if (settled === null) return
    destroyTargetList(ctx, settled, action)
}

// 「破壊した体数につきデッキをN枚破棄」に、効果の発生源を添えて運ぶ（破壊の後始末は発生源の ctx を持たない）
function millPerDestroyedAfter(ctx: ActionCtx, count: number | undefined): Pick<NonNullable<Parameters<typeof destroyTargetsBatch>[4]>, "millPerDestroyed"> {
    if (!count) return {}
    const cardId = ctx.sourceCardId ?? ctx.self?.cardId
    return { millPerDestroyed: { count, ...(cardId !== undefined ? { sourceCardId: cardId } : {}), ...(ctx.self ? { sourceInstanceId: ctx.self.instanceId } : {}) } }
}

// まとめた破壊。1体ごとに「復活しますか」で中断できる（中断したら destroyBatch フレームを積んで抜ける）
export function destroyTargetList(
    ctx: ActionCtx,
    batchTargets: { pid: PlayerId; instanceId: string }[],
    action: { drawPerDestroyed?: number; memberDrawPerDestroyed?: { ids: string[]; count: number }[]; millPerDestroyed?: number; voidCoreToSelfPerDestroyed?: true; picked?: { redirectedTo?: string }; pierce?: Pierce } = {},
): void {
    const { state, owner, self, sourceName, destroyContext } = ctx
        if (batchTargets.length === 0) {
            recordDestroyedCount(state, 0)
            recordDestroyedSymbols(state, 0)
            recordDestroyedLevel(state, 0)
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        // **実際に破壊できた数**を数える（「この効果で破壊したスピリット1体につき」）。
        // 「破壊されるかわりにフィールドに残る」で残った個体は破壊されていないので数に入らない
        // （docs/design/RESUME_STACK.md §7 ①。別の効果としての「破壊したとき」は阻止できる）。
        //
        // バッチ経由なので、1体ごとに「復活しますか」の確認で**その場で中断できる**。
        // 中断したら destroyBatch フレームを積んで抜け、残りは drainResumeStack が続きを回す
        const after = {
            ...(action.drawPerDestroyed ? { drawPerDestroyed: action.drawPerDestroyed } : {}),
            ...(action.memberDrawPerDestroyed && action.memberDrawPerDestroyed.length > 0 ? { memberDrawPerDestroyed: action.memberDrawPerDestroyed } : {}),
            ...millPerDestroyedAfter(ctx, action.millPerDestroyed),
            ...(action.voidCoreToSelfPerDestroyed ? { voidCoreToSelfPerDestroyed: true as const } : {}),
            ...(self ? { selfInstanceId: self.instanceId } : {}),
        }
        const redirectedTo = action.picked?.redirectedTo
        const ctxWithPierce = action.pierce !== undefined && destroyContext.pierce !== action.pierce ? { ...destroyContext, pierce: action.pierce } : destroyContext
        const targets = redirectedTo === undefined
            ? batchTargets
            : batchTargets.map((t) => (t.instanceId === redirectedTo ? { ...t, context: { ...ctxWithPierce, byKagemushaEffect: true as const } } : t))
        // 同時破壊のグループ（全員が待機のまま誘発を解決してからまとめて確定・Q22359 の1回扱い）を通す
        destroyTargetsBatch(state, owner, targets, ctxWithPierce, after)
}

// マインドフレア：相手のフィールドに同じカード名のスピリットが2体以上いるとき、
// カード名1つにつき1体だけ残して残りを破壊する。残すのはフィールドの先頭側（決定的簡略化）
const destroyDuplicateNamesHandler: ActionHandler<"destroyDuplicateNames"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId } = ctx
    // カード名ごとにまとめる（2体以上いる名前だけが対象）
    const groups = new Map<string, CardInstance[]>()
    for (const s of state.players[opp].field.spirits) {
        const name = s.nameReplacedContinuous ?? getCard(s.cardId).name
        groups.set(name, [...(groups.get(name) ?? []), s])
    }
    const dupGroups = [...groups.values()].filter((list) => list.length >= 2)
    if (dupGroups.length === 0) {
        log(state, `${sourceName}：同じカード名のスピリットが2体以上いなかった。`)
        return
    }
    // **どれを残すかは持ち主が選ぶ**（効果文「カード名1つにつきスピリット1体ずつを残し」に
    // 主語が無いので発生源の持ち主。2026-08-24）。重複する名前が複数あれば1つずつ聞く。
    // choosing が付いているときだけ targetInstanceId を選択結果として読む
    // （素の targetInstanceId は誘発が渡すイベント対象）
    const kept = [...(action.keptIds ?? [])]
    if (action.choosing && targetInstanceId !== undefined) kept.push(targetInstanceId)
    for (const list of dupGroups) {
        if (list.some((s) => kept.includes(s.instanceId))) continue // この名前は決定済み
        if (
            tryInteractiveTargetChoice(
                state,
                owner,
                self,
                `${sourceName}：${getCard(list[0]!.cardId).name}のうち残す1体を選んでください`,
                list,
                { ...action, choosing: true, keptIds: kept },
                null,
            )
        ) {
            return
        }
        // 非対話（テスト・自動解決）は従来どおりフィールドの先頭側を残す
        kept.push(list[0]!.instanceId)
    }
    const doomed: string[] = []
    for (const list of dupGroups) {
        for (const s of list) {
            if (kept.includes(s.instanceId)) continue
            if (isResisted(state, opp, s, attemptOf(ctx, "destroy", "area"))) continue
            doomed.push(s.instanceId)
        }
    }
    if (doomed.length === 0) {
        log(state, `${sourceName}：破壊できるスピリットがいなかった。`)
        return
    }
    destroyTargetsBatch(state, opp, doomed.map((instanceId) => ({ pid: opp, instanceId })), destroyContext)
}



const ALL_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]



// ネクサスを1つ破壊し、壊れたら破壊する直前の Lv を「直前の破壊の Lv」に足す（カウンタ lastDestroyedLevel。BSC26-031-2）
function destroyNexusRecorded(...args: Parameters<typeof destroyNexus>): boolean {
    const [state, pid, instanceId] = args
    const scope = currentRecordScope(state)
    const nexus = state.players[pid].field.nexuses.find((n) => n.instanceId === instanceId)
    const level = nexus === undefined ? 0 : currentLevel(nexus).level
    const before = lastDestroyedLevelOf(state)
    const ok = destroyNexus(...args)
    if (ok) recordDestroyedLevel(state, before + level, scope)
    return ok
}

const destroyNexusHandler = (ctx: ActionCtx, action: Counted<DestroyNexusAction>): void => {
    // suppressOnDestroy／suppressOwnEffects の印は、スピリット側（destroyHandler）と同じく、この破壊だけの context のコピーへ載せる。
    // ここを通らないと、ネクサス破壊では印が context へ届かない（F13③）
    const wantsSuppress = action.suppressOnDestroy === true || action.suppressOwnEffects !== undefined
    const hasSuppress =
        (!action.suppressOnDestroy && action.suppressOwnEffects !== true || ctx.destroyContext?.suppressOnDestroy === true) &&
        (action.suppressOwnEffects === undefined || ctx.destroyContext?.suppressOwnEffects === action.suppressOwnEffects)
    if (wantsSuppress && !hasSuppress) {
        const destroyContext: DestroyContext = {
            ...ctx.destroyContext,
            ...(action.suppressOnDestroy || action.suppressOwnEffects === true ? { suppressOnDestroy: true as const } : {}),
            ...(action.suppressOwnEffects !== undefined ? { suppressOwnEffects: action.suppressOwnEffects } : {}),
        }
        return destroyNexusHandler({ ...ctx, destroyContext }, action)
    }
    const { state, owner, opp, self, sourceName, srcType, chosenOption, targetInstanceId } = ctx
    // 選択からの再入（対象あり・持ち回りあり）では、それまでに壊した分を残す
    if (targetInstanceId === undefined && action.nexusProgress === undefined && action.awaiting !== true) recordDestroyedLevel(state, 0)
        // side指定時は破壊対象の陣営を切り替える（省略時はopponent＝従来どおり。BS01バスターファランクス＝both。
        // "own"は自分側のネクサスだけが対象＝pay { cost: destroyNexus{side:"own"} } の器）
        const sides: PlayerId[] = action.side === "both" ? bothSidesPids(state, srcType) : action.side === "own" ? [owner] : [opp]
        // levelFilter指定時はこれに含まれるレベルのネクサスのみ対象（BS03バスターランス＝Lv1のみ）。
        // **他のカードから見えるレベル（displayLevel）で判定する**：ウッド・ゴレムの
        // 「相手のネクサスすべてのLv2効果は発揮されない」は効果の発揮判定にだけ効く置き換えなので、
        // それでLv1に見えるようになったネクサスをバスターランスが破壊できてはいけない
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) {
            log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
            return
        }
        const nexusImmune = hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)
        const nexusPierce = action.pierce
        const srcCardId = ctx.destroyContext.sourceCardId ?? state.currentEffectSource?.cardId ?? self?.cardId
        const matchesIn = (pid: PlayerId) => (n: CardInstance) =>
            !nexusImmune &&
            boardResistanceAgainst(state, pid, n, {
                op: "destroy", scope: "area", actorPid: owner,
                ...(srcType !== undefined ? { sourceType: srcType } : {}),
                ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
                ...(self !== undefined ? { sourceInstance: self } : {}),
                ...(ctx.destroyContext.sourceColors !== undefined ? { sourceColors: ctx.destroyContext.sourceColors } : {}),
                ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
                ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                ...(nexusPierce !== undefined ? { pierce: nexusPierce } : {}),
            }) === null &&
            canBeTargeted(state, n) &&
            (action.levelFilter === undefined || action.levelFilter.includes(displayLevel(n).level)) &&
            matchesTarget(state, pid, n, filter, self?.instanceId) &&
            !costDenied(state, owner, pid, n, action, srcType)
        const poolIn = (pid: PlayerId): CardInstance[] => {
            const normal = state.players[pid].field.nexuses.filter(matchesIn(pid))
            if (action.levelFilter !== undefined || nexusImmune) return normal
            const gws = nexusDestroyAllowedGrandwalkers(state, owner, { type: srcType, inst: self }, pid).filter(matchesIn(pid))
            return gws.length > 0 ? [...normal, ...gws] : normal
        }
        const destroyTarget = (
            pid: PlayerId,
            target: CardInstance,
            opts: DestroyContext,
            drawAfter?: { actorPid: PlayerId; action: EffectAction },
        ): boolean => {
            if (getCard(target.cardId).nexusKind === "grandwalker") {
                const ok = destroyOneGrandwalker(state, owner, pid, target, sourceName, false, srcType, opts.sourceColors, false)
                if (ok && drawAfter !== undefined) ctx.resolve(drawAfter.action)
                return ok
            }
            return destroyNexusRecorded(state, pid, target.instanceId, opts, drawAfter)
        }
        // この破壊の発生源では破壊できないネクサスか（destroyNexus が内部で見るのと同じ destroyDenial で判定）。
        // 「破壊されない」は対象に取ることを防がない（Q1711）ので候補からは外さず、自動選択が避けるためと、
        // 選ばれて不発だった個体を残りの候補から外す（nexusExcludeIds）ために使う。
        // 保護は解決の途中で変わりうる（守る側を先に壊せば消える）ので、候補を見るたびに判定し直す
        const nexusDenied = (pid: PlayerId, n: CardInstance): boolean =>
            destroyDenial(state, {
                ownerPid: pid, target: n, cause: "effect",
                ...(ctx.destroyContext.sourcePid !== undefined ? { actorPid: ctx.destroyContext.sourcePid } : {}),
                ...(ctx.destroyContext.sourceType !== undefined ? { sourceType: ctx.destroyContext.sourceType } : {}),
                ...(ctx.destroyContext.sourceColors !== undefined ? { sourceColors: ctx.destroyContext.sourceColors } : {}),
                ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
                ...(nexusPierce !== undefined ? { pierce: nexusPierce } : {}),
            }) !== null
        // anySide：自分か相手のネクサスから1つ。破壊したネクサスは lastMoved に書く（「そうしたなら」が読む）
        // 「ネクサス2つまで」のように upTo で複数を選ぶ either は、下の upTo の対話で両陣営から選ばせる
        if (action.anySide && !(action.upTo && action.count !== 1 && state.interactiveTargets)) {
            const cands = uniquePids(owner, opp).flatMap((pid) => poolIn(pid).map((n) => ({ pid, n })))
            const picked = targetInstanceId !== undefined ? cands.find((c) => c.n.instanceId === targetInstanceId) : undefined
            if (picked === undefined && targetInstanceId === undefined && state.interactiveTargets && cands.length >= 2) {
                requestChoice(state, owner, `${sourceName}：破壊するネクサスを選んでください`, cands.map((c) => c.n.instanceId), false, action, self)
                return
            }
            const victim = picked ?? cands.find((c) => c.pid === opp) ?? cands[0]
            if (!victim) {
                log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                return
            }
            const scope = currentRecordScope(state)
            // 「相手のネクサスを破壊した場合、ドローする」：自分のネクサスを壊したときは引かない。
            // ドローは破壊のコミットで確定したときだけ解決する（ネクサス版 reviveOnDestroy で場に残ったら引かない）
            const drawAfter =
                action.drawPerDestroyed && victim.pid === opp
                    ? { actorPid: owner, action: { type: "draw" as const, count: action.drawPerDestroyed } }
                    : undefined
            if (destroyTarget(victim.pid, victim.n, ctx.destroyContext, drawAfter)) {
                recordMoved(state, [victim.n.cardId], scope)
            }
            return
        }
        // chooserIsTarget（BS14-111エクスキューションデストロイ＝「相手は、相手のネクサス1つを破壊する」）：
        // 破壊される側（opp）が対象を選ぶ。解決はowner（発生源の持ち主）の効果として続ける
        if (action.chooserIsTarget && action.count === 1) {
            const pid = opp
            if (targetInstanceId !== undefined) {
                const nexus = state.players[pid].field.nexuses.find((n) => n.instanceId === targetInstanceId)
                if (nexus) destroyNexusRecorded(state, pid, nexus.instanceId, ctx.destroyContext)
                else log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                return
            }
            const candidates = state.players[pid].field.nexuses.filter(matchesIn(pid)).map((n) => n.instanceId)
            if (state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：破壊する自分のネクサスを選んでください`,
                    candidates,
                    false,
                    action,
                    self,
                    "target",
                    undefined,
                    pid,
                )
                return
            }
            const nexus = state.players[pid].field.nexuses.find(matchesIn(pid))
            if (!nexus) {
                log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                return
            }
            destroyNexusRecorded(state, pid, nexus.instanceId, ctx.destroyContext)
            return
        }
        // side:"own" の1つ破壊は持ち主が選ぶ。非対話は旧サクリファイスと同じくコア最少（同数は先頭）
        if (action.side === "own" && action.count === 1 && !action.all) {
            const candidates = state.players[owner].field.nexuses.filter(matchesIn(owner))
            // upTo（「指定できる」）：対話時は選ばずに終えられる。スキップでも awaiting 付きで戻ってくる（targetInstanceId なし＝選ばなかった）
            if (action.upTo && state.interactiveTargets) {
                const picked = action.awaiting ? candidates.find((n) => n.instanceId === targetInstanceId) : undefined
                if (!action.awaiting) {
                    if (candidates.length === 0) {
                        log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                        return
                    }
                    suspend(state, {
                        pid: owner,
                        kind: "target",
                        prompt: `${sourceName}：破壊する自分のネクサスを選んでください（選ばずに終えることもできる）`,
                        candidates: candidates.map((n) => n.instanceId),
                        optional: true,
                        resolveOnSkip: true,
                        action: { ...action, awaiting: true },
                        selfInstanceId: self ? self.instanceId : null,
                    })
                    return
                }
                if (!picked) {
                    log(state, `${sourceName}：自分のネクサスは破壊しなかった。`)
                    return
                }
                const scope = currentRecordScope(state)
                if (destroyNexusRecorded(state, owner, picked.instanceId, ctx.destroyContext)) {
                    recordMoved(state, [picked.cardId], scope)
                    recordNexusCost(state, getCard(picked.cardId).cost, scope)
                }
                return
            }
            const chosen = targetInstanceId !== undefined
                ? candidates.find((n) => n.instanceId === targetInstanceId)
                : undefined
            if (chosen === undefined && targetInstanceId === undefined && state.interactiveTargets && candidates.length >= 2) {
                requestChoice(state, owner, `${sourceName}：破壊する自分のネクサスを選んでください`, candidates.map((n) => n.instanceId), false, action, self)
                return
            }
            const victim = chosen ?? candidates.reduce<CardInstance | undefined>((a, n) => (a === undefined || n.cores < a.cores ? n : a), undefined)
            if (!victim) {
                log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                return
            }
            // 破壊したネクサスを lastMoved に書く（「破壊したネクサスのコストと同じ枚数」＝カウンタlastCostが読む。060）
            const scope = currentRecordScope(state)
            const leftCost = instBaseCost(victim)
            if (destroyNexusRecorded(state, owner, victim.instanceId, ctx.destroyContext)) {
                recordMoved(state, [victim.cardId], scope)
                recordLeftCost(state, victim.cardId, leftCost, scope)
            }
            return
        }
        // upTo（0〜count の好きな数を選べる）：既存の自動選択ループは聞かずに先頭から決め打ちするため、
        // 対話時はここで分岐する。side:both との組み合わせは使用例が無いため sides[0] のみ扱う（anySide は両陣営から選ばせる）。
        // drawPerDestroyed は upTo と組み合わせて使うカードが無いため、
        // upTo の経路では破壊数の持ち回り（nexusProgress）は未対応
        if (action.upTo && state.interactiveTargets) {
            const pools: PlayerId[] = action.anySide ? uniquePids(owner, opp) : sides.slice(0, 1)
            // 破壊できなかった個体は残りの候補から外す（nexusExcludeIds。再入で持ち回る）。#858
            const failedIds = action.nexusExcludeIds ?? []
            const candidatesIn = (failed: string[] = failedIds): string[] =>
                pools.flatMap((p) =>
                    poolIn(p)
                        .filter((n) => !isTrashWaiting(n) && !failed.includes(n.instanceId))
                        .map((n) => n.instanceId),
                )
            if (pools.length === 0) {
                log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                return
            }
            if (targetInstanceId !== undefined) {
                const pid = pools.find((p) => poolIn(p).some((n) => n.instanceId === targetInstanceId))
                const nexus = pid === undefined ? undefined : poolIn(pid).find((n) => n.instanceId === targetInstanceId)
                if (pid === undefined || !nexus) {
                    log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                    return
                }
                // 残り回数は破壊できたときだけ減らす。不発だった個体は候補から外して聞き直す（#858）
                const ok = destroyTarget(pid, nexus, ctx.destroyContext)
                const remaining = ok ? action.count - 1 : action.count
                const nextFailedIds = ok ? failedIds : [...failedIds, nexus.instanceId]
                if (remaining > 0) {
                    requestUpToChoice(
                        state,
                        owner,
                        `${sourceName}：破壊するネクサスを選んでください（あと${remaining}つまで）`,
                        candidatesIn(nextFailedIds),
                        { ...action, count: remaining, nexusExcludeIds: nextFailedIds },
                        self,
                    )
                }
                return
            }
            requestUpToChoice(
                state,
                owner,
                `${sourceName}：破壊するネクサスを選んでください（あと${action.count}つまで）`,
                candidatesIn(),
                action,
                self,
            )
            return
        }
        // 選択の再入をまたぐ位置と破壊数は nexusProgress に載せる。選ぶのは破壊される側の持ち主
        // （side:"both" は各陣営の持ち主が自分のネクサスを選ぶ。それ以外は効果を使う人）
        const prog = action.nexusProgress
        let picked = prog !== undefined ? targetInstanceId : undefined
        let destroyed = prog?.d ?? 0
        // 破壊耐性で不発だった個体（nexusExcludeIds。再入で持ち回る）。候補から外すが、
        // 不発でも残りの回数は打ち切らずに続ける（#858。以前は break して残り全部が消えていた）
        let failedIds = [...(action.nexusExcludeIds ?? [])]
        const gone: string[] = prog !== undefined ? [...lastMovedOf(state)] : []
        const scope = currentRecordScope(state)
        const destroyOpts = { ...ctx.destroyContext, ...(srcCardId !== undefined && ctx.destroyContext.sourceCardId === undefined ? { sourceCardId: srcCardId } : {}), ...(nexusPierce !== undefined ? { pierce: nexusPierce } : {}) }
        for (let s = prog?.s ?? 0; s < sides.length; s++) {
            const pid = sides[s]!
            // all指定時はcountを無視し、開始時点で条件に一致するネクサス数ぶん繰り返して全破壊する（BS04風龍王フージャオス）
            const iterations = action.all
                ? poolIn(pid).length
                : action.count
            for (let i = s === (prog?.s ?? 0) ? (prog?.i ?? 0) : 0; i < iterations; i++) {
                // 効果の中で待機に入ったネクサスは、場に残っていても次の対象にしない。
                // 破壊できなかった個体も、この解決の中では候補から外す
                const cands = (nexusImmune ? [] : poolIn(pid)).filter(
                    (n) => !isTrashWaiting(n) && !failedIds.includes(n.instanceId),
                )
                let nexus: CardInstance | undefined
                if (picked !== undefined) {
                    nexus = cands.find((n) => n.instanceId === picked)
                    picked = undefined
                }
                if (nexus === undefined) {
                    if (cands.length === 0) {
                        log(state, `${sourceName}のネクサス破壊：対象がいなかった。`)
                        break
                    }
                    if (state.interactiveTargets && !action.all && cands.length >= 2) {
                        recordMoved(state, gone, scope)
                        requestChoice(
                            state,
                            owner,
                            `${sourceName}：破壊するネクサスを選んでください`,
                            cands.map((n) => n.instanceId),
                            false,
                            { ...action, nexusProgress: { s, i, d: destroyed }, nexusExcludeIds: failedIds },
                            self,
                            "target",
                            undefined,
                            action.side === "both" && pid !== owner ? pid : undefined,
                        )
                        return
                    }
                    // 自動選択は破壊できる個体を先に選ぶ（保護は解決の途中で変わりうるので、回すたびに判定し直す）
                    nexus = cands.find((n) => !nexusDenied(pid, n)) ?? cands[0]!
                }
                const cardId = nexus.cardId
                const ok = destroyTarget(pid, nexus, destroyOpts)
                if (!ok) {
                    // 破壊耐性で不発：その個体は候補から外し、残りの回数を続ける（#858）
                    failedIds = [...failedIds, nexus.instanceId]
                    continue
                }
                destroyed++
                gone.push(cardId)
            }
        }
        recordMoved(state, gone, scope)
        // 実際に破壊できたネクサス1つにつき、ドロー（バスタースピア）。
        // 破壊で誘発した効果が選択待ちを立てたら、後半はその解決の後に回す（2026-10-02。中断ガードで見つかった）
        const after: EffectAction[] = []
        if (action.drawPerDestroyed && destroyed > 0) after.push({ type: "draw", count: destroyed * action.drawPerDestroyed })
        if (after.length === 0) return
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, after.map((a) => ({ kind: "action" as const, selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: a })))
            return
        }
        for (const a of after) ctx.resolve(a)
        return
}


// 「予算の範囲で**好きなだけ**破壊する」のトグル選択（2026-08-24 ユーザー確定）。
// クリックで選択、もう一度クリックで選択解除。選んだ合計は counter に出し、「これで破壊する」で確定する。
//
// 「好きなだけ」は途中でやめられる効果なので、選び終わりの合図が要る。
// **選択済みも候補に残す**（＝もう一度押すと外れる）ことでトグルにし、スキップボタンを
// 「中止」ではなく「確定」として使う（PendingChoice.resolveOnSkip / skipLabel）。
// 破壊は従来どおり選び切ってから destroyTargetsBatch へまとめる（復活の確認で中断しても
// バッチが続きを回せるため）。
//
// 選択の途中経過は action.choosing / action.chosenIds で持ち回る（cards.jsonには書かない）。
// **choosing が付いているときだけ targetInstanceId を選択結果として読む**
// （素の targetInstanceId は誘発が渡すイベント対象。part230 の refresh で踏んだ罠）。
//
// 戻り値 false は「トグル選択に載せなかった」＝呼び出し側が従来の自動選択を続ける合図

function budgetToggleDestroy(
    ctx: ActionCtx,
    action: DestroyAction,
    budget: number,
    unitLabel: string, // 「コスト」／「BP」
    weightOf: (s: CardInstance) => number,
): boolean {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId } = ctx
    if (!action.choosing && !state.interactiveTargets) return false

    const onField = (id: string): CardInstance | undefined =>
        fieldCandidates(state.players[opp], action.filter).find((sp) => sp.instanceId === id)
    let chosen = [...(action.chosenIds ?? [])]
    if (action.choosing && targetInstanceId !== undefined) {
        chosen = chosen.includes(targetInstanceId)
            ? chosen.filter((id) => id !== targetInstanceId)
            : [...chosen, targetInstanceId]
    }
    chosen = chosen.filter((id) => onField(id) !== undefined) // 解決中に居なくなった個体は落とす
    const used = chosen.reduce((sum, id) => sum + weightOf(onField(id)!), 0)
    const left = budget - used

    // スキップ（＝「これで破壊する」）で戻ってきたときだけ、聞き直さずに確定する
    if (!(action.choosing && targetInstanceId === undefined)) {
        // 選べるのは「選択済み（＝解除できる）」と「残り予算に収まる未選択」
        const candidates = pickEnemyCandidates(
            state,
            opp,
            owner,
            Infinity,
            (sp) => chosen.includes(sp.instanceId) || weightOf(sp) <= left,
            srcColors,
            srcType,
            "other",
            action.filter,
            action.pierce,
        )
        if (candidates.length > 0) {
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：破壊する${action.filter?.kinds?.includes("spirit") === false ? "アルティメット" : "スピリット"}を選んでください（選んだものをもう一度押すと外れます）`,
                candidates: candidates.map((sp) => sp.instanceId),
                selectedIds: chosen,
                counter: { label: `${unitLabel}合計`, current: used, max: budget },
                skipLabel: chosen.length > 0 ? `これで破壊する（${chosen.length}体）` : "破壊しない",
                optional: true,
                resolveOnSkip: true,
                action: { ...action, choosing: true as const, chosenIds: chosen },
                selfInstanceId: self ? self.instanceId : null,
            })
            return true
        }
    }
    if (chosen.length === 0) {
        log(state, `${sourceName}：破壊できる対象がいなかった。`)
        return true
    }
    const names = chosen.map((id) => getCard(onField(id)!.cardId).name)
    destroyTargetList(ctx, chosen.map((instanceId) => ({ pid: opp, instanceId })), action)
    log(state, `${sourceName}：${unitLabel}合計${budget}まで「${names.join("、")}」を破壊した。`)
    return true
}

// budget の重み（BP／合体ブレイヴのBP+を除いたBP／コスト／合体ブレイヴのコストを除いたコスト／シンボル数）。想定外の値は止める
function budgetWeightOf(state: GameState, ownerPid: PlayerId, sp: CardInstance, by: NonNullable<DestroyAction["budget"]>["by"]): number {
    if (by === "bp") return effectiveBp(state, ownerPid, sp)
    if (by === "bpIgnoringBraves") return effectiveBp(state, ownerPid, sp, { ignoreBraveBp: true })
    if (by === "cost") return instBaseCost(sp)
    if (by === "costIgnoringBraves") return instCostWithoutBraves(sp)
    if (by === "symbols") return instanceSymbolCount(sp)
    const msg = `想定外の destroy.budget.by: ${String(by)}`
    if (process.env.NODE_ENV === "production") {
        log(state, msg)
        return Infinity
    }
    throw new Error(msg)
}

// 予算の値（効果の解決時に決まる）
function budgetOf(state: GameState, owner: PlayerId, opp: PlayerId, self: CardInstance | null, action: DestroyAction, srcType: CardType | undefined): number {
    const b = action.budget!
    // pay の cost で離したスピリットの直前実効BP（BS36-008・Q5874）。数値書きの予算ではないため【強化】は乗らない（Q756）
    if (typeof b.fromPaidBp === "number") return b.fromPaidBp
    if (b.fromPaidBp === true) {
        const msg = "destroy.budget.fromPaidBp が束縛されないまま呼ばれた"
        if (process.env.NODE_ENV === "production") {
            log(state, msg)
            return 0
        }
        throw new Error(msg)
    }
    if (b.fromFamilyBpSum !== undefined) {
        return state.players[owner].field.spirits
            .filter((s) => matchesFamilyFilter(state, owner, s, b.fromFamilyBpSum!))
            .reduce((sum, s) => sum + effectiveBp(state, owner, s), 0)
    }
    const byBp = b.by === "bp" || b.by === "bpIgnoringBraves"
    // 【強化】（赤）は数値で書かれた予算だけに足す（counter・BP合計参照は除く：Q756）
    const kyoka = byBp && b.counter === undefined && b.amount !== undefined ? kyokaBonus(state, owner, "bpDestroy", srcType) * 1000 : 0
    // destroyBpThresholdBonus も BP合計・コスト合計の数値の予算に乗る（BS32 F1・BS34 F2）
    const threshold =
        byBp && b.counter === undefined && b.amount !== undefined
            ? destroyBpThresholdBonusFor(state, owner, srcType, true, self?.cardId, self, judgeCtxOf(state), action.activationLevel)
            : (b.by === "cost" || b.by === "costIgnoringBraves") && b.counter === undefined && b.amount !== undefined
              ? destroyCostThresholdBonusFor(state, owner, srcType, true, self?.cardId, self, judgeCtxOf(state))
              : 0
    return (b.counter !== undefined ? countedAmount(state, owner, opp, self, b.amount ?? 1, b.counter, srcType) : (b.amount ?? 0)) + kyoka + threshold
}

// pay の払える判定：予算に収まる相手のスピリットが1体以上いるか
export function budgetDestroyHasTarget(state: GameState, owner: PlayerId, self: CardInstance | null, action: DestroyAction, srcColors: Color[] | undefined, srcType: CardType | undefined): boolean {
    const opp = opponentOf(owner)
    const budget = budgetOf(state, owner, opp, self, action, srcType)
    const b = action.budget!
    const byBp = b.by === "bp" || b.by === "bpIgnoringBraves"
    const bpPierce = byBp ? destroyBpIgnoresSuperArmor(state, owner, srcType, b.counter === undefined && b.amount !== undefined, self?.cardId, self, judgeCtxOf(state)) : undefined
    const weightOf = (sp: CardInstance): number => budgetWeightOf(state, opp, sp, b.by)
    const pierce = combinePierce(action.pierce, bpPierce)
    return budget > 0 && pickEnemyCandidates(state, opp, owner, Infinity, (s) => weightOf(s) <= budget, srcColors, srcType, "other", action.filter, pierce).length >= 1
}

// 「BP／コスト合計○○まで、相手のスピリットを好きなだけ破壊する」（destroy の budget 軸。ACTION_UNIFY_PLAN §4 PR 8）。
// 対話はトグルで選ばせ、非対話は残り予算内で重いものから貪欲に選ぶ（コストが同じなら実効BP最大）。
// コストは今のコスト（instBaseCost。合体はブレイヴ込み、braveCostAs 後はその値）。先に選び切ってからまとめて破壊する（復活の確認で中断してもバッチが続きを回せるように）
export function destroyWithinBudget(ctx: ActionCtx, action: DestroyAction): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext } = ctx
    const b = action.budget!
    const byBp = b.by === "bp" || b.by === "bpIgnoringBraves"
    const budget = budgetOf(state, owner, opp, self, action, srcType)
    const bpPierce = byBp ? destroyBpIgnoresSuperArmor(state, owner, srcType, b.counter === undefined && b.amount !== undefined, self?.cardId, self, judgeCtxOf(state)) : undefined
    const weightOf = (sp: CardInstance): number => budgetWeightOf(state, opp, sp, b.by)
    const unit = byBp ? "BP" : b.by === "symbols" ? "シンボル" : "コスト"
    if (budgetToggleDestroy(ctx, action, budget, unit, weightOf)) return
    let remaining = budget
    const chosenIds: string[] = []
    const names: string[] = []
    while (budget > 0 && remaining >= 0) {
        const pierce = combinePierce(action.pierce, bpPierce)
        const candidates = pickEnemyCandidates(state, opp, owner, Infinity, (s) => weightOf(s) <= remaining && !chosenIds.includes(s.instanceId), srcColors, srcType, "other", action.filter, pierce)
        if (candidates.length === 0) break
        const target = candidates.reduce((best, s) => {
            if (weightOf(s) !== weightOf(best)) return weightOf(s) > weightOf(best) ? s : best
            return effectiveBp(state, opp, s) > effectiveBp(state, opp, best) ? s : best
        })
        remaining -= weightOf(target)
        names.push(getCard(target.cardId).name)
        chosenIds.push(target.instanceId)
    }
    if (chosenIds.length === 0) {
        log(state, `${sourceName}：破壊できる対象がいなかった。`)
        return
    }
    destroyTargetList(ctx, chosenIds.map((instanceId) => ({ pid: opp, instanceId })), action)
    log(state, `${sourceName}：${unit}合計${budget}まで「${names.join("、")}」を破壊した。`)
}

// 「コスト合計がN以上になるように、相手のスピリットを好きなだけ破壊する」（BS11-076。budget.atLeast）。
// 選ぶのは chooserIsTarget なら相手。届くまでは何を選んでもよく、届いた後はコスト0だけ任意で足せる（Q24869）。
// 最低1体は選ぶ（しきい値0でも。Q24870）。選び終えてから同時に破壊する。
function destroyAtLeastCost(ctx: ActionCtx, action: DestroyAction): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId } = ctx
    const need = action.budget!.atLeast as number
    const chooser = action.chooserIsTarget ? opp : owner
    const onField = (id: string): CardInstance | undefined => state.players[opp].field.spirits.find((sp) => sp.instanceId === id)
    const costOf = (id: string): number => instBaseCost(onField(id)!)
    const reEntry = action.choosing === true
    const chosen = (action.chosenIds ?? []).filter((id) => onField(id) !== undefined)
    if (reEntry && targetInstanceId !== undefined && onField(targetInstanceId) !== undefined && !chosen.includes(targetInstanceId)) chosen.push(targetInstanceId)
    const sum = chosen.reduce((s, id) => s + costOf(id), 0)
    // 届くまで（または1体も選んでいない間）は何でも選べる。届いた後はコスト0だけ
    const open = sum < need || chosen.length === 0
    const finish = (): void => {
        if (chosen.length === 0) {
            log(state, `${sourceName}：破壊できる対象がいなかった。`)
            return
        }
        const names = chosen.map((id) => getCard(onField(id)!.cardId).name)
        destroyTargetList(ctx, chosen.map((instanceId) => ({ pid: opp, instanceId })), action)
        log(state, `${sourceName}：コスト合計${need}以上になるように「${names.join("、")}」を破壊した。`)
    }
    // 「これで破壊する」（届いた後のスキップ）で戻ってきた
    if (reEntry && targetInstanceId === undefined) return finish()
    const pool = pickEnemyCandidates(state, opp, owner, Infinity, (sp) => !chosen.includes(sp.instanceId) && (open || getCard(sp.cardId).cost === 0), srcColors, srcType, "other", undefined, action.pierce)
    if (pool.length === 0) return finish()
    if (!state.interactiveTargets && !reEntry) {
        // 非対話は安いものから、届くまで（最低1体）
        for (const sp of [...pool].sort((a, b) => getCard(a.cardId).cost - getCard(b.cardId).cost)) {
            if (chosen.length > 0 && chosen.reduce((s, id) => s + costOf(id), 0) >= need) break
            chosen.push(sp.instanceId)
        }
        return finish()
    }
    suspend(state, {
        pid: chooser,
        kind: "target",
        prompt: `${sourceName}：コスト合計${need}以上になるように破壊するスピリットを選んでください`,
        candidates: pool.map((sp) => sp.instanceId),
        ...(chosen.length > 0 ? { selectedIds: chosen } : {}),
        counter: { label: "コスト合計", current: sum, max: need },
        optional: !open,
        ...(open ? {} : { resolveOnSkip: true, skipLabel: `これで破壊する（${chosen.length}体）` }),
        action: { ...action, choosing: true as const, chosenIds: chosen },
        selfInstanceId: self ? self.instanceId : null,
        ...(chooser !== owner ? { actorPid: owner } : {}),
    })
}

const destroySelfHandler = (ctx: ActionCtx, action: Extract<EffectAction, { type: "destroy" }>): void => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // このスピリット（self）を破壊する（onDestroy誘発あり。selfがnull/不在ならno-op。コリスタル）
        if (!self) {
            log(state, `${sourceName}：selfが不在のため何も起こらなかった。`)
            return
        }
        // 破壊対象の種別指定があるとき（CB06-009 Q13283：アルティメットになっていたら破壊されない）
        if (action.filter?.kinds !== undefined) {
            const kind = instKind(self)
            if (kind !== "spirit" && kind !== "ultimate" || !action.filter.kinds.includes(kind)) {
                log(state, `${getCard(self.cardId).name}は対象外のため破壊されなかった。`)
                return
            }
        }
        // 自分のネクサス自身（26RSD02-010「このネクサスを破壊する▶」）
        if (nexusInstances(state.players[owner]).some((n) => n.instanceId === self.instanceId)) {
            destroyNexus(state, owner, self.instanceId, ctx.destroyContext)
            return
        }
        // fieldEvent で相手側のスピリットがイベント対象のとき、self の持ち主は実行者（owner）と異なる
        const selfPid = findSpiritAny(state, self.instanceId)?.pid ?? owner
        const extraAttempt = pierceExtraAttempt(action.pierce)
        if (selfPid !== owner && isResisted(state, selfPid, self, attemptOf(ctx, "destroy", "area", extraAttempt))) {
            log(state, `${getCard(self.cardId).name}は${sourceName}の効果を受けないため破壊されなかった。`)
            return
        }
        const dCtx = action.pierce !== undefined && destroyContext.pierce !== action.pierce ? { ...destroyContext, pierce: action.pierce } : destroyContext
        destroySpirit(state, selfPid, self.instanceId, "destroy", selfPid !== owner ? dCtx : undefined, { allowSuspend: true })
        return
}


// standard 版（26系）の語彙（types/standardAction.ts）
const returnOwnNexusToDeckBottomHandler: ActionHandler<"returnOwnNexusToDeckBottom"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const filter = normalizeFilter(ctx, action)
    const candidates = filter === SELF_REQUIRED ? [] : targetableNexuses(state, owner, (n) => matchesTarget(state, owner, n, filter, self?.instanceId))
    const chosen = candidates.find((n) => n.instanceId === targetInstanceId)
    if (chosen === undefined && targetInstanceId === undefined && state.interactiveTargets && candidates.length >= 2) {
        requestChoice(state, owner, `${sourceName}：デッキの下に戻す自分のネクサスを選んでください`, candidates.map((n) => n.instanceId), false, action, self)
        return
    }
    const victim = chosen ?? candidates[0]
    if (!victim) {
        log(state, `${sourceName}：デッキの下に戻せるネクサスがなかった。`)
        return
    }
    returnNexusToDeckBottom(state, owner, victim.instanceId)
}

// 払えないなら理由を返す（確認の前の判定＝pay.ts の skipUnpayablePay と、本体の両方が使う。COST_MODEL §10）
export function reviveLastDestroyedNexusBlockReason(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "reviveLastDestroyedNexus" }>,
): string | null {
    const last = state.lastDestroyedNexus
    const requiredCost = action.coreCost
    const fromFieldOrReserve = action.costFrom === "ownFieldOrReserve"
    const selfPayable = self && soulCoreToTrashBlocked(state, owner) ? normalCoresOn(state.players[owner], self) : self?.cores ?? 0
    if (!fromFieldOrReserve && (!self || selfPayable <= 0 || (requiredCost !== undefined && selfPayable < requiredCost))) return "支払えるコアがない"
    if (!fromFieldOrReserve && self && coreRemovalAllowed(state, { ownerPid: owner, target: self, amount: requiredCost ?? self.cores, cause: "cost", actorPid: owner }) < (requiredCost ?? self.cores)) return "支払えるコアがない"
    if (!last || last.pid !== owner) return "戻せるネクサスがない"
    if (placeDenial(last.cardId, false) !== null) return "コストを支払わなければ配置できない"
    const player = state.players[owner]
    if (!player.field.nexuses.some((n) => isTrashWaiting(n)) && player.trashCards.lastIndexOf(last.cardId) === -1) return "戻せるネクサスがない"
    const blocked = soulCoreToTrashBlocked(state, owner)
    if (fromFieldOrReserve && (blocked ? normalReserveOf(player) : player.reserve) + battlers(player).reduce((n, sp) => n + Math.min(coreRemovalAllowed(state, { ownerPid: owner, target: sp, amount: sp.cores, cause: "cost", actorPid: owner }), blocked ? normalCoresOn(player, sp) : sp.cores), 0) < (requiredCost ?? 1)) return "支払えるコアがない"
    return null
}

const reviveLastDestroyedNexusHandler: ActionHandler<"reviveLastDestroyedNexus"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
        // coreCost 省略時は self 上のコアすべてを払う（戦闘獣ジャッカー）
        // costFrom:"ownFieldOrReserve"（SD02-014 魔法監視塔Lv1）：コストを self 上ではなく
        // 自分のフィールド/リザーブのコアから払う。**リザーブを優先**して場のスピリットを崩さない
        const reason = reviveLastDestroyedNexusBlockReason(state, owner, self, action)
        if (reason !== null) {
            log(state, `${sourceName}：${reason}ため発動しなかった。`)
            return
        }
        const last = state.lastDestroyedNexus!
        const requiredCost = action.coreCost
        const fromFieldOrReserve = action.costFrom === "ownFieldOrReserve"
        const player = state.players[owner]
        // 「フィールドに戻す」は**破壊待機状態から戻す**という意味で、トラッシュからの回収ではない
        // （docs/design/TIMING_CHART.md §1.5）。したがって破壊待機状態のネクサスを探し、
        // 待機を解除する。コアも乗ったまま・レベルもそのままでフィールドにとどまる
        const pending = player.field.nexuses.find((n) => isTrashWaiting(n))
        const trashIndex = pending ? -1 : player.trashCards.lastIndexOf(last.cardId)
        // コストの支払い：coreCost指定時はその数、省略時はself上のコアすべてを自分のトラッシュへ（維持コア割れで消滅する）
        let paid: number
        if (fromFieldOrReserve) {
            // リザーブ優先で払う共通処理（cores.payCoresFromFieldOrReserveToTrash）。
            // 2026-08-27 に、ここに直接書いてあった同じ処理を BS10-103 グロウイングソードと
            // 共通化した（**挙動は変えていない**。維持コア割れの消滅は元から removal.ts 側の
            // 掃除が拾っていて、共通処理は destroySpirit を明示的に呼ぶだけの違い）
            paid = payCoresFromFieldOrReserveToTrash(state, owner, requiredCost ?? 1)
        } else {
            paid = requiredCost ?? (soulCoreToTrashBlocked(state, owner) ? normalCoresOn(player, self!) : self!.cores)
            // 通常コアを先に取り、[ソウルコア]ぶんはポインタごとトラッシュへ（数値だけ引くと後の移動で負になる #2399）
            const normalPaid = Math.min(paid, normalCoresOn(player, self!))
            self!.cores -= normalPaid
            player.trashCores += normalPaid
            if (paid > normalPaid && soulCoreOnInstance(player, self!.instanceId)) moveSoulCore(player, { zone: "trash" }, self!)
        }
        const revivedName = getCard(pending ? pending.cardId : last.cardId).name
        if (pending) {
            delete pending.waiting
        } else {
            // 破壊が確定した後（既にトラッシュへ行っている）経路への保険
            if (takeFromTrash(state, owner, trashIndex, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self?.cardId ?? null }) === null) return
            const revived = createInstance(last.cardId, state.turn, 0)
            placeNexusOnField(player, revived)
            notifyNexusDeployed(state, owner, revived)
        }
        state.lastDestroyedNexus = null
        log(
            state,
            `${sourceName}：コア${paid}個をトラッシュに置き、${revivedName}をフィールドに戻した。`,
        )
        if (fromFieldOrReserve) {
            // 場から取った結果、維持コア割れになったスピリットを消滅させる
            for (const sp of battlers(player)) {
                if (wouldDeplete(state, owner, sp)) destroySpirit(state, owner, sp.instanceId, "deplete")
            }
        } else if (self && wouldDeplete(state, owner, self)) {
            destroySpirit(state, owner, self.instanceId, "deplete")
        }
        return
}

// BS01-104 千本槍の古戦場Lv2：このネクサス上のコア1個をトラッシュに置くことで、
// 相手のブロックしたスピリット1体を「バトル終了後に破壊する」予約を立てる（BattleState.endBattleDestroy）。
// **ここでは破壊しない**。実際の破壊は GameEngine のバトル解決＞７（【呪撃】の直後）で
// 通常の destroy 経路を通すので、装甲・効果耐性はその時点で判定される。
// self は発生源のネクサス自身（データ側で fieldEvent.selfMode:"source" を指定する）
const destroyBlockerAfterBattleHandler: ActionHandler<"destroyBlockerAfterBattle"> = (ctx) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const battle = state.battle
    if (!self) return
    const blockerId = targetInstanceId ?? battle?.blockerInstanceId ?? undefined
    if (!battle || blockerId === undefined) {
        log(state, `${sourceName}：ブロックしたスピリットがいなかった。`)
        return
    }
    const found = findSpiritAny(state, blockerId)
    if (!found || found.pid === owner) {
        log(state, `${sourceName}：ブロックしたスピリットがいなかった。`)
        return
    }
    // コスト（ネクサスのコアをトラッシュへ）は pay の cost 側。**支払いでLv2を割っても予約は残る**
    // （発揮はコストを払った時点で成立している。2026-08-16 ユーザー確認）
    const list = battle.endBattleDestroy ?? []
    list.push({
        targetInstanceId: found.inst.instanceId,
        sourceInstanceId: self.instanceId,
        sourcePid: owner,
        sourceColors: instColors(self),
    })
    battle.endBattleDestroy = list
    log(
        state,
        `${sourceName}：${getCard(found.inst.cardId).name}をバトル終了後に破壊する。`,
    )
}

// 破壊で誘発した効果を1列に並べたときの、「破壊されたカード自身の『破壊時』ぜんぶ」1グループ分。
// 同じカードの複数エントリはテキスト順で解決する（＝同時発揮ではない。TIMING_CHART.md §0-3 の粒度）
const resolveOwnDestroyTriggersHandler: ActionHandler<"resolveOwnDestroyTriggers"> = (ctx, action) => {
    const { state } = ctx
    const found = findSpiritAny(state, action.instanceId)
        ?? (["p1", "p2"] as PlayerId[]).flatMap((pid) => {
            const inst = nexusInstances(state.players[pid]).find((n) => n.instanceId === action.instanceId)
            return inst ? [{ pid, inst }] : []
        })[0]
        ?? null
    // 列に並べたあとで場から消えた／破壊が無かったことになった／消滅待機へ切り替わった個体は発揮しない（CONFIRMED_RULES 19行）
    if (!found || !isDestroyWaiting(found.inst)) return
    // 破壊時点で決めた wasAttacker をそのまま渡す。解決時に引き直さない（付与誘発の selfWasAttacker が読む）
    fireTrigger(state, found.pid, found.inst, "onDestroy", undefined, undefined, undefined, action.byOpponent === true, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, action.wasAttacker, undefined, undefined, action.soulCoreAtLeave)
}

// 同じ列の「BPを比べ相手のスピリットに破壊されたとき」（敗者自身と合体中のブレイヴ）。生き残っていても発揮する
const resolveOwnBattleLoseTriggersHandler: ActionHandler<"resolveOwnBattleLoseTriggers"> = (ctx, action) => {
    const { state } = ctx
    const found = findSpiritAny(state, action.instanceId)
    if (!found) return
    // 勝者の種別は action で運ばれたもの（破壊が起きた時点で決めたもの）をそのまま渡す。解決時に引き直さない
    // 敗者の役割も同じく action で運ぶ（見出し付き onBattleLose の側絞りが読む。#882）
    fireTrigger(state, found.pid, found.inst, "onBattleLose", action.loserRole, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, action.winnerKind)
}

// 消滅で誘発した効果の列の「消滅したカード自身の『消滅時』ぜんぶ」1グループ分。消滅の待機が解けていたら発揮しない
const resolveOwnVanishTriggersHandler: ActionHandler<"resolveOwnVanishTriggers"> = (ctx, action) => {
    const { state } = ctx
    const found = findSpiritAny(state, action.instanceId)
    if (!found || found.inst.waiting?.kind !== "vanish") return
    fireTrigger(state, found.pid, found.inst, "onVanish", undefined, undefined, undefined, action.byOpponent === true, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, action.soulCoreAtLeave)
}

// 同じ列の「フィールドに残る／戻る」1グループ分。適用できたらその破壊は無かったことになり、
// 列に残っている項目は requiresPendingDestructionOf のガードで空振りする
const applyReviveOnDestroyHandler: ActionHandler<"applyReviveOnDestroy"> = (ctx, action) => {
    const { state } = ctx
    const found = findSpiritAny(state, action.instanceId)
    if (!found || !isTrashWaiting(found.inst)) return
    // 消滅待機（F4）は destroyContextOf が無いので、相手起因を待機の byOpponent から運ぶ
    const context =
        found.inst.waiting?.kind === "vanish"
            ? found.inst.waiting.byOpponent === true
                ? { vanishedByOpponent: true as const }
                : {}
            : destroyContextOf(found.inst)
    applyReviveEntry(
        state,
        found.pid,
        found.inst,
        action.effectId,
        context,
        action.sourceInstanceId !== undefined && action.sourceCardId !== undefined && action.sourcePid !== undefined
            ? { instanceId: action.sourceInstanceId, cardId: action.sourceCardId, pid: action.sourcePid }
            : undefined,
    )
}

// ネクサスの破壊の列の「疲労させて残す」。残ったら列の残りは requiresPendingDestructionOf のガードで空振りする
const applyNexusReviveOnDestroyHandler: ActionHandler<"applyNexusReviveOnDestroy"> = (ctx, action) => {
    const { state } = ctx
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const inst = nexusInstances(state.players[pid]).find((n) => n.instanceId === action.instanceId)
        if (inst && isTrashWaiting(inst)) tryNexusReviveOnDestroy(state, pid, inst, action.byOpponentEffect)
    }
}

// 同じ列の【不死】1枚分。トラッシュの位置ではなくカードIDで引き直す
// （先に別の【不死】が召喚されているとトラッシュがずれるため）
const resolveFushiSummonHandler: ActionHandler<"resolveFushiSummon"> = (ctx, action) => {
    const { state } = ctx
    const trashIndex = state.players[action.pid].trashCards.indexOf(action.cardId)
    if (trashIndex < 0) return
    fushiSummonOrConfirm(state, action.pid, trashIndex)
}

// 同じ列の手札の「〜のとき召喚できる」1枚分。置き場からカードIDで引き直す
const resolveHandFreeSummonHandler: ActionHandler<"resolveHandFreeSummon"> = (ctx, action) => {
    resolveHandFreeSummon(ctx.state, action.pid, action.cardId, action.pay, action.then, action.thenTargetInstanceId, action.zone, action.destroyBraveInstanceId, action.trashCardId, action.returnOpponentSpiritAsCost, action.oncePerTurnByName, action.summonedBy, action.ignoreSummonCondition, action.onceEffectId, action.attackerInstanceId, action.returnAttackerAsCost, action.beforeSummon)
}

const attackEndedZoneFreeSummonInternalHandler: ActionHandler<"attackEndedZoneFreeSummonInternal"> = (ctx, action) => {
    resolveAttackEndedZoneFreeSummonInternal(ctx.state, action, ctx.targetInstanceId)
}

// 破壊したカードを lastMoved に残す（if の cond.last・カウンタ lastCost が読む。IF_UNIFY.md §5）。
// recordAppend（「残りN体」の分割再開）のときは上書きでなく追記：対象選びのたびに再入しても
// 「この効果で破壊したスピリット1体につき」が全数を見られる（nexusProgress の gone と同じ枠の渡し方）
const destroyRecordedHandler: ActionHandler<"destroy"> = (ctx, action) => {
    const scope = currentRecordScope(ctx.state)
    if (!action.recordAppend) {
        recordLeftCombined(ctx.state, false, scope)
        // 直前の破壊の系統を残さない。実際に破壊できた分だけ確定時（commitPendingDestruction／batch 終了）に書き直す。
        // ただし直前の破壊の系統を読む destroy（sameFamilyAsLastDestroyed）は消す前に読むので消さない
        if (!action.filter?.sameFamilyAsLastDestroyed) recordDestroyedFamilies(ctx.state, [], scope)
    }
    const extraMarks: Partial<DestroyContext> = {
        ...(action.summonBottomKourinOriginOnLeave ? { summonBottomKourinOriginOnLeave: action.summonBottomKourinOriginOnLeave } : {}),
        ...(action.suppressOnDestroy || action.suppressOwnEffects === true ? { suppressOnDestroy: true as const } : {}),
        ...(action.suppressOwnEffects !== undefined ? { suppressOwnEffects: action.suppressOwnEffects } : {}),
        ...(action.bpZeroDestroy || action.filter?.maxBp === 0 ? { byBpZero: true as const } : {}),
        ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
    }
    const dCtx = Object.keys(extraMarks).length > 0 ? { ...ctx.destroyContext, ...extraMarks } : ctx.destroyContext
    const dActionCtx = dCtx === ctx.destroyContext ? ctx : { ...ctx, destroyContext: dCtx }
    const ids = recordDestroysOf(dCtx, () =>
        action.keepOne
            ? destroyKeepOneTargets(dActionCtx, action)
            : action.count === "any"
              ? destroyOwnSpiritsAny(dActionCtx, action)
              : destroyHandler(dActionCtx, { ...action, count: action.count ?? 1 }),
    )
    recordMoved(ctx.state, action.recordAppend ? [...lastMovedOf(ctx.state, scope), ...ids] : ids, scope)
    // 1体も破壊待機に入らず選択待ちでもなければ、直前の破壊の系統記録は空にする（古い記録で続きが誤発火しない）
    if (ids.length === 0 && !ctx.state.pendingChoice) recordDestroyedFamilies(ctx.state, [], scope)
}

// ネクサス・自分自身は lastMoved を書く経路が旧ハンドラごとに違うので、記録の包みの外で振り分ける
const destroyEntryHandler: ActionHandler<"destroy"> = (ctx, action) => {
    if (action.target === "self") return destroySelfHandler(ctx, action)
    if (action.budget?.atLeast !== undefined) return destroyAtLeastCost(ctx, action)
    if (action.budget) {
        // 合計の範囲で選ぶ形も破壊したカードを lastMoved に残す（「そうしたなら」が読む）。
        // 選択待ちで抜けた回は書かない：予算を lastMoved から引く形（maxCostAsLast 等）が、選び直しの再入で読むため
        const scope = currentRecordScope(ctx.state)
        const budgetCtx = action.suppressOnDestroy || action.suppressOwnEffects !== undefined
            ? {
                  ...ctx,
                  destroyContext: {
                      ...ctx.destroyContext,
                      ...(action.suppressOnDestroy || action.suppressOwnEffects === true ? { suppressOnDestroy: true as const } : {}),
                      ...(action.suppressOwnEffects !== undefined ? { suppressOwnEffects: action.suppressOwnEffects } : {}),
                  },
              }
            : ctx
        const ids = recordDestroysOf(budgetCtx.destroyContext, () => destroyWithinBudget(budgetCtx, action))
        if (ids.length > 0 || !ctx.state.pendingChoice) recordMoved(ctx.state, ids, scope)
        return
    }
    if (action.nexus === "only") {
        if (action.keepOne) throw new Error('destroy: nexus:"only" と keepOne は非対応')
        const { count } = action
        if (count === "any") destroyOwnNexusesAny(ctx, action)
        else destroyNexusHandler(ctx, { ...action, count: count ?? 1 })
        return
    }
    destroyRecordedHandler(ctx, action)
}

// count:"any"（「自分の〜を好きなだけ」）の選び方。対話は複数選んで確定（選び直し可）、非対話は候補すべて。
// anyMax（pay が後半を解決しきれる数として渡す上限。BS32-074-1・PB13-02）があるときはその数まで。
// 途中経過は action.chosenIds／choosing で持ち回る。選択待ちを立てたら null
function chooseOwnAny(ctx: ActionCtx, action: DestroyAction | DestroyNexusAction, candidates: string[], noun: string): string[] | null {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const max = action.anyMax ?? Infinity
    if (!state.interactiveTargets) return candidates.slice(0, max)
    let chosen = [...(action.chosenIds ?? [])]
    if (action.choosing && targetInstanceId !== undefined) {
        // 上限に達したら、選んだものを外す操作だけ受け付ける
        if (chosen.includes(targetInstanceId)) chosen = chosen.filter((id) => id !== targetInstanceId)
        else if (chosen.length < max) chosen = [...chosen, targetInstanceId]
    }
    chosen = chosen.filter((id) => candidates.includes(id)).slice(0, max)
    // スキップ（＝「これで破壊する」）で戻ってきたときだけ、聞き直さずに確定する
    if (action.choosing && targetInstanceId === undefined) return chosen
    if (candidates.length === 0 || max === 0) return []
    suspend(state, {
        pid: owner,
        kind: "target",
        prompt: `${sourceName}：破壊する自分の${noun}を選んでください（${max === Infinity ? "" : `${max}体まで。`}選んだものをもう一度押すと外れます）`,
        candidates,
        selectedIds: chosen,
        skipLabel: chosen.length > 0 ? `これで破壊する（${chosen.length}）` : "破壊しない",
        optional: true,
        resolveOnSkip: true,
        action: { ...action, choosing: true as const, chosenIds: chosen },
        selfInstanceId: self ? self.instanceId : null,
    })
    return null
}

// 選んだスピリットは同時に破壊する（同時破壊グループ。他カードの「破壊されたとき」はグループで1回）
function destroyOwnSpiritsAny(ctx: ActionCtx, action: DestroyAction): void {
    const { state, owner, self, sourceName, destroyContext } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return
    const candidates = state.players[owner].field.spirits
        .filter((sp) => !isTrashWaiting(sp) && matchesTarget(state, owner, sp, filter, self?.instanceId))
        .map((sp) => sp.instanceId)
    const chosen = chooseOwnAny(ctx, action, candidates, "スピリット")
    if (chosen === null) return
    if (chosen.length === 0) {
        log(state, `${sourceName}：スピリットを破壊しなかった。`)
        return
    }
    if (action.suppressOnDestroy) destroyContext.suppressOnDestroy = true
    destroyTargetsBatch(state, owner, chosen.map((instanceId) => ({ pid: owner, instanceId })), destroyContext)
}

// 破壊したネクサスを lastMoved に書く（「その破壊したネクサス1つにつき」）
function destroyOwnNexusesAny(ctx: ActionCtx, action: DestroyNexusAction): void {
    const { state, owner, sourceName, srcType } = ctx
    const scope = currentRecordScope(state)
    const candidates = targetableNexuses(state, owner, (n) => !costDenied(state, owner, owner, n, action, srcType)).map((n) => n.instanceId)
    const chosen = chooseOwnAny(ctx, action, candidates, "ネクサス")
    if (chosen === null) {
        recordMoved(state, [], scope)
        return
    }
    const destroyed: string[] = []
    for (const id of chosen) {
        const nexus = state.players[owner].field.nexuses.find((n) => n.instanceId === id)
        if (nexus && destroyNexus(state, owner, id, ctx.destroyContext)) destroyed.push(nexus.cardId)
    }
    recordMoved(state, destroyed, scope)
    log(state, destroyed.length > 0 ? `${sourceName}：自分のネクサス${destroyed.length}つを破壊した。` : `${sourceName}：ネクサスを破壊しなかった。`)
}

const stayEventSubjectsOnFieldHandler: ActionHandler<"stayEventSubjectsOnField"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const ids = action.instanceIn ?? []
    let stayed = 0
    for (const id of ids) {
        const found = findInstanceAnywhere(state, id)
        if (!found) continue
        const w = found.waiting
        if (w?.kind !== "destroy" && w?.kind !== "return" && w?.kind !== "vanish") continue
        // 消滅待機（コアが最低Lvコスト未満）はフィールドに残れない（Q19527）
        if (found.cores < instMinLevelCores(found)) continue
        delete found.waiting
        found.isRested = restedByKind(found.cardId, action.rested)
        stayed++
        const stateText = found.isRested ? "疲労" : "回復"
        log(state, `${state.players[owner].name}の${getCard(found.cardId).name}は${sourceName}の効果で${stateText}状態でフィールドに残った。`)
    }
    if (stayed === 0) log(state, `${sourceName}：フィールドに残せる対象がいなかった。`)
}

const handlers = {
    resolveFushiSummon: resolveFushiSummonHandler,
    resolveHandFreeSummon: (ctx, action) => resolveHandFreeSummonHandler(ctx, action),
    resolveHandKourin: (ctx, action) => resolveHandKourinHandler(ctx, action),
    resolveHandFreeMagic: (ctx, action) => resolveHandFreeMagicHandler(ctx, action),
    resolveMainStepStartFreeMagic: (ctx, action) => resolveMainStepStartFreeMagicHandler(ctx, action),
    attackEndedZoneFreeSummonInternal: (ctx, action) => attackEndedZoneFreeSummonInternalHandler(ctx, action),
    resolveOwnDestroyTriggers: resolveOwnDestroyTriggersHandler,
    resolveOwnBattleLoseTriggers: resolveOwnBattleLoseTriggersHandler,
    resolveOwnVanishTriggers: resolveOwnVanishTriggersHandler,
    applyReviveOnDestroy: applyReviveOnDestroyHandler,
    applyBounceStay: (ctx, action) => runBounceStayItem(ctx.state, action.instanceId, action.queueEvent, action.sourceInstanceId, action.effectId),
    applyBounceStayNonOptional: (ctx, action) => runBounceStayNonOptionalItem(ctx.state, action.instanceId, action.queueEvent),
    applyNexusReviveOnDestroy: applyNexusReviveOnDestroyHandler,
    destroyBlockerAfterBattle: destroyBlockerAfterBattleHandler,
    destroy: destroyEntryHandler,
    ...destroyMutual,
    destroyDuplicateNames: destroyDuplicateNamesHandler,
    returnOwnNexusToDeckBottom: returnOwnNexusToDeckBottomHandler,
    reviveLastDestroyedNexus: reviveLastDestroyedNexusHandler,
    stayEventSubjectsOnField: stayEventSubjectsOnFieldHandler,
} satisfies Partial<ActionRegistry>

export default handlers
