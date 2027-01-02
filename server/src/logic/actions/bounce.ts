// バウンス（手札・デッキ上へ戻す）アクションのハンドラと候補数の判定
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { attackingIds } from "../../../../shared/rules/battleSides"
import { targetableNexuses, targetableSpirits } from "../targeting"
import { canBeTargeted, isReturnWaiting, isTrashWaiting, isWaiting } from "../../../../shared/rules/waiting"
import { takeFromTrash } from "../zones/trash"
import { onDeckInsertAt } from "../zones/deckFaceUp"
import { handGainDenial } from "../handGate"
import { opponentHandLimitFor } from "../../../../shared/rules/handGate"
import { bounceDenial, bounceRedirectToDeckBottom } from "../bounceGate"
import { setBurstLeaveBlocked } from "../../../../shared/rules/burstStop"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import { settleList, settleOne } from "../designation"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { uniquePids } from "./types"
import type { CardInstance, CardType, Color, EffectAction, GameState, PlayerId, ResolvedTargetFilter, TargetFilter } from "../../type"
import { findNexus, getCard, log, opponentOf, pushSameEffectContinuation, suspend } from "../GameState"
import { applyBothSidesRedirectToCandidates, returnNexusToDeckBottom, returnNexusToDeckTop, bothSidesPids, askPayToNegateIfNeeded, gateTargetedApply, resistanceAgainst, detachBravesOnLeave, findSpiritAny, isResisted, pickAnySideByBp, pickAnySideCandidates, pickEnemyByBp, pickEnemyCandidates, requestChoice, requestUpToChoice, returnNexusToHand, returnSpiritToDeckBottom, markBounce, flushBounces, returnSpiritToDeckTop, returnSpiritToHand } from "../EffectModules"
import { boardResistanceAgainst, bravesOf, burstZoneChoiceId, countNexusesWeighted, effectiveBp, fieldCandidates, hasBounceImmunity, heavyArmorColorsOf, hasNexusEffectImmunity, instMatchesCostFilter, matchesTarget, battlers, pierces } from "../../../../shared/rules"
import { markNexusBounce } from "../returnMoveOrder"
import { burstCardIgnoresEffects } from "../keywords/burst"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { instBaseCost, instCostWithoutBraves } from "../../../../shared/rules/level"
import { attemptOf, effectivePierceFor, normalizeFilter, SELF_REQUIRED } from "./filter"
import { lastMovedOf, recordMoved } from "../record"
import { detachBraveByEffect, returnCombinedBraveToDeckBottom, returnCombinedBraveToHand, returnCombinedBraveToDeckTop } from "../brave"
import { affectableBraves, gateBraveTargets } from "../braveTargetGate"
import { moveReturned, withBounceBraveCantRemain, withBounceSuppressLeaveEffects } from "../bounce"
import { countedAmount } from "../counted"
import { leaveField } from "../leaveField"
import { returnCardsToDeckWithOrder, takeKourinOrigins } from "../keywords/kourin"
import { runKourinLeaveSummon } from "../keywords/kourinLeaveSummon"
import { hasOwnNexusBounceProtection } from "../destroyGate"
import { returnEachKindToDeck } from "./returnEachKind"
import { canTargetSetBurstToDeckBottom, returnSpiritOrBurstToDeckBottom } from "./returnSpiritOrBurst"
import { resolveNegateDuringResolve, withOpponentEffectsNegated } from "./negateDuringResolve"
import { tegamotoReturnToDeckBottomCandidates } from "../../../../shared/rules/targetCandidates"
import { returnFromTegamotoOrField } from "./returnTegamotoOrField"
import { returnSelfFieldToExcluded, returnSelfToExcluded, returnSelfToTegamoto, returnSelfToTrash, returnToTegamotoHandler } from "./returnToTegamoto"
import { returnDeckBottomWithArea } from "./returnWithArea"
import { addToHand } from "../zones/hand"

type HandReturn = Extract<EffectAction, { type: "return"; to: "hand" }>

// side:"own"（return の to:"hand"／"deckTop" の自分側対象）の候補列挙。ハンドラ本体とpayの判定表
// （CHECKERS）の両方から呼び、判定と実際の対象がずれないようにする
export function ownSideBounceCandidates(
    state: GameState,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    filter: ResolvedTargetFilter,
    to: "hand" | "deckTop" | "tegamoto",
): CardInstance[] {
    return state.players[owner].field.spirits.filter((s) => canBeTargeted(state, s) && (to !== "tegamoto" || !isWaiting(s)) && matchesTarget(state, owner, s, filter, selfInstanceId) && bounceDenial(state, owner, s, to, true) === null)
}

export function returnToTegamotoCandidateCountForPay(
    state: GameState,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: Extract<EffectAction, { type: "return"; to: "tegamoto"; target?: never }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): number {
    const self = selfInstanceId !== undefined ? (findSpiritAny(state, selfInstanceId)?.inst ?? null) : null
    const filter = action.filter === undefined ? ({} as ResolvedTargetFilter) : normalizeFilter({ state, owner, self } as unknown as ActionCtx, { filter: action.filter })
    if (filter === SELF_REQUIRED) return 0
    if (action.side === "own") return ownSideBounceCandidates(state, owner, selfInstanceId, filter, "tegamoto").length
    const opp = opponentOf(owner)
    return pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, selfInstanceId), srcColors, srcType, "bounce", filter, action.pierce).length
}

// ponytail: self相対フィルタ（maxBp:"selfBp"等）は解決せずに比べる。pay で使うカードが出たら normalizeFilter を通す
export function returnToHandCandidateCountForPay(
    state: GameState,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: HandReturn,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): number {
    const opp = opponentOf(owner)
    const self = selfInstanceId !== undefined ? (findSpiritAny(state, selfInstanceId)?.inst ?? null) : null
    const filter = normalizeFilter({ state, owner, self } as unknown as ActionCtx, action)
    if (filter === SELF_REQUIRED) return 0
    if ("side" in action && action.side === "own") return ownSideBounceCandidates(state, owner, selfInstanceId, filter, "hand").length
    const matches = (s: CardInstance) => matchesTarget(state, opp, s, filter, selfInstanceId)
    if (action.anySide) return pickAnySideCandidates(state, owner, opp, matches, srcColors, srcType, "bounce", undefined, action.pierce).length
    return pickEnemyCandidates(state, opp, owner, Infinity, matches, srcColors, srcType, "bounce", filter, action.pierce).length
}

// pay の判定表（return の to:"deckTop"／"deckBottom"／"deckTopOrBottom"）が使う候補数
export function returnToDeckTopCandidateCountForPay(
    state: GameState,
    owner: PlayerId,
    selfInstanceId: string | undefined,
    action: Extract<EffectAction, { type: "return"; to: "deckTop" | "deckBottom" | "deckTopOrBottom" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): number {
    const opp = opponentOf(owner)
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    if ("target" in action && action.target === "self") return selfInstanceId !== undefined ? 1 : 0
    if ("nexus" in action && action.nexus === "only") {
        if (!pierces(action.pierce, null) && hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)) return 0
        const side: PlayerId[] = "anySide" in action && action.anySide ? uniquePids(opp, owner) : ["side" in action && action.side === "own" ? owner : opp]
        return side.reduce((n, pid) => n + targetableNexuses(state, pid, (nx) => action.filter === undefined || matchesTarget(state, pid, nx, filter, selfInstanceId)).length, 0)
    }
    const tegamotoCount = action.to === "deckBottom" && action.alsoFrom === "tegamoto" ? tegamotoReturnToDeckBottomCandidates(state, owner, action).length : 0
    if ("side" in action && action.side === "own") return ownSideBounceCandidates(state, owner, selfInstanceId, filter, "deckTop").length + tegamotoCount
    const matches = (s: CardInstance) => matchesTarget(state, opp, s, filter, selfInstanceId)
    // filter を渡さないと kinds:["ultimate"] が候補から落ちる（BS30-050-2）
    return (
        ("anySide" in action && action.anySide
            ? pickAnySideCandidates(state, owner, opp, matches, srcColors, srcType, "bounce", filter, action.pierce).length
            : pickEnemyCandidates(state, opp, owner, Infinity, matches, srcColors, srcType, "bounce", filter, action.pierce).length) + tegamotoCount
    )
}

const RETURN_FIELD_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]

// 好きなだけ・コスト/BP合計が予算まで：1体ずつ選ばせ、残り予算を budgetLeft に載せて再入する（INTERRUPTION_POINTS.md パターンB）。
// 非対話・候補1体はコスト最大から
function returnToHandByBudget(ctx: ActionCtx, action: HandReturn): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    // budget は静的な数値上限（by:"bp" の重みは実効BP、by:"cost" の重みは instBaseCost＝ブレイヴ込み・増減込み、
    // by:"costIgnoringBraves" は instCostWithoutBraves＝合体ブレイヴのコストを除く。
    // CONFIRMED_RULES「コストはスピリットとブレイヴの合計」「場にいたときのコスト（増減込み）」）、costBudget は EffectCounter で決まる値
    const by = action.budget?.by ?? "cost"
    const byBp = by === "bp"
    const weightOf = (s: CardInstance): number => {
        if (by === "bp") return effectiveBp(state, opp, s)
        if (by === "cost") return instBaseCost(s)
        if (by === "costIgnoringBraves") return instCostWithoutBraves(s)
        const msg = `想定外の return.budget.by: ${String(by)}`
        if (process.env.NODE_ENV === "production") {
            log(state, msg)
            return Infinity
        }
        throw new Error(msg)
    }
    const unit = byBp ? "BP" : "コスト"
    const remaining =
        action.budgetLeft ??
        (action.budget !== undefined
            ? action.budget.counter !== undefined
                ? countedAmount(state, owner, opp, self, action.budget.amount ?? 1, action.budget.counter, srcType)
                : (action.budget.amount ?? 0)
            : countedAmount(state, owner, opp, self, 1, action.costBudget!, srcType))
    if (action.budgetLeft === undefined) {
        recordMoved(state, []) // 戻した記録はこの効果ぶんに付け替える（0体でも空にする。デッキの下版と同形）
        log(state, `${sourceName}：${unit}合計${remaining}まで、相手のスピリットを手札に戻せる。`)
    }
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return
    const candidates = pickEnemyCandidates(
        state,
        opp,
        owner,
        Infinity,
        (s) => matchesTarget(state, opp, s, filter, self?.instanceId),
        srcColors,
        srcType,
        "bounce",
        filter,
        action.pierce,
    ).filter((s) => weightOf(s) <= remaining)
    if (candidates.length === 0) return
    let picked = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : undefined
    if (!picked) {
        // 「好きなだけ」は0体でやめることもできるので、候補が1体でも対話時は確認を出す
        if (state.interactiveTargets) {
            requestUpToChoice(
                state,
                owner,
                `${sourceName}：手札に戻す相手のスピリットを選んでください（残り${unit}${remaining}）`,
                candidates.map((s) => s.instanceId),
                { ...action, budgetLeft: remaining },
                self,
            )
            return
        }
        picked = candidates.reduce((best, s) => (weightOf(s) > weightOf(best) ? s : best))
    }
    returnSpiritToHand(state, opp, picked, sourceName, action.coresToTrash, action.pierce)
    recordMoved(state, [...lastMovedOf(state), picked.cardId])
    if (state.winner) return
    ctx.resolve({ ...action, budgetLeft: remaining - weightOf(picked) })
}

// 自分の合体スピリットのブレイヴのうち絞り込みに合うもの（host と組で返す）。pay の候補判定と共用（BS26-025・BS26-X08-3）
export function ownBraveCandidates(state: GameState, owner: PlayerId, self: CardInstance | null | undefined, filter: TargetFilter | undefined): { host: CardInstance; brave: CardInstance }[] {
    const wanted = (filter ?? {}) as unknown as ResolvedTargetFilter
    return state.players[owner].field.spirits.flatMap((host) =>
        bravesOf(state.players[owner], host)
            .filter((brave) => matchesTarget(state, owner, brave, wanted, self?.instanceId))
            .map((brave) => ({ host, brave })),
    )
}

// target:"ownBrave"：自分の合体スピリットのブレイヴのうち絞り込みに合う1つを手札に戻す（コスト）。
// 候補が2つ以上なら持ち主が選ぶ（再入は costSacrificeChosen＋targetInstanceId。returnOwnAsCost の selfBrave と同じ形）
function returnOwnBraveAsCost(ctx: ActionCtx, action: HandReturn): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const cands = ownBraveCandidates(state, owner, self, action.filter)
    if (cands.length === 0) {
        log(state, `${sourceName}：手札に戻せる自分の合体ブレイヴがいなかった。`)
        return
    }
    let chosen = action.costSacrificeChosen && targetInstanceId !== undefined ? cands.find((c) => c.brave.instanceId === targetInstanceId) : undefined
    if (!chosen) {
        if (state.interactiveTargets && cands.length >= 2) {
            requestChoice(state, owner, `${sourceName}：手札に戻すブレイヴを選んでください`, cands.map((c) => c.brave.instanceId), false, { ...action, costSacrificeChosen: true }, self)
            return
        }
        chosen = cands[0]!
    }
    detachBraveByEffect(state, owner, chosen.host, chosen.brave)
    returnSpiritToHand(state, owner, chosen.brave, sourceName)
    recordMoved(state, [chosen.brave.cardId])
}

// target:"self"／"selfBrave"：自分のコストとして戻すので、耐性・装甲は見ない。
// selfBrave は合体中のブレイヴを外してから手札へ（2体以上なら持ち主が選ぶ。再入は costSacrificeChosen＋targetInstanceId）
function returnOwnAsCost(ctx: ActionCtx, action: HandReturn, target: "self" | "selfBrave"): void {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if (!self || !battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId)) {
        log(state, `${sourceName}：手札に戻す自分のスピリットがいなかった。`)
        return
    }
    if (target === "self") {
        if (returnSpiritToHand(state, owner, self, sourceName)) recordMoved(state, [self.cardId])
        return
    }
    const refs = self.braveRefs ?? []
    if (refs.length === 0) {
        log(state, `${sourceName}：手札に戻せるブレイヴがいなかった。`)
        return
    }
    let chosenId: string | undefined
    if (action.costSacrificeChosen && targetInstanceId !== undefined) {
        chosenId = refs.find((r) => r.instanceId === targetInstanceId)?.instanceId
    } else if (state.interactiveTargets && refs.length >= 2) {
        requestChoice(state, owner, `${sourceName}：手札に戻すブレイヴを選んでください`, refs.map((r) => r.instanceId), false, { ...action, costSacrificeChosen: true }, self)
        return
    } else {
        chosenId = refs[0]!.instanceId
    }
    const brave = state.players[owner].field.combinedBraves.find((b) => b.instanceId === chosenId)
    if (!brave) {
        log(state, `${sourceName}：指定されたブレイヴは戻せなかった。`)
        return
    }
    detachBraveByEffect(state, owner, self, brave)
    returnSpiritToHand(state, owner, brave, sourceName)
    recordMoved(state, [brave.cardId])
}

// opponentBrave のホスト列挙。hostKinds 省略時はスピリットだけ（destroyBrave と同形。
// 「合体スピリット/合体アルティメットのブレイヴ」は ["spirit","ultimate"]。BS30-078-1。
// 「創界神ネクサスのブレイヴ」を含むときは ["spirit","ultimate","grandwalker"]。WSB-4 BS49-028）。detachOpponentBrave も使う（BSC18-045）
export function opponentBraveHosts(player: GameState["players"][PlayerId], hostKinds: ("spirit" | "ultimate" | "grandwalker")[] | undefined): CardInstance[] {
    const kinds = hostKinds ?? ["spirit"]
    return [
        ...(kinds.includes("spirit") ? player.field.spirits : []),
        ...(kinds.includes("ultimate") ? player.field.ultimates : []),
        ...(kinds.includes("grandwalker") ? player.field.grandwalkers : []),
    ]
}

// 相手の合体スピリット（hostKinds 指定時はアルティメットも含む）のブレイヴを手札に戻す。ホストは場に残る（BS22-034 Lv2・BS39-RV015）。
// all:true はすべての合体ブレイヴを既存の returnCombinedBraveToHand で1つずつ戻す。2つ以上いるときの単体指定は戻す側の使用者が選ぶ
function returnOpponentBrave(ctx: ActionCtx, action: HandReturn): void {
    const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
    const oppPlayer = state.players[opp]
    const battlingIds = state.battle ? [...attackingIds(state), state.battle.blockerInstanceId, state.battle.coBlockerInstanceId] : []
    const scope = action.all ? "area" : "targeted"
    const seenBraves = new Set<string>()
    const pairs = opponentBraveHosts(oppPlayer, action.hostKinds)
        .filter((sp) => !action.battlingOnly || battlingIds.includes(sp.instanceId))
        .flatMap((host) => affectableBraves(ctx, opp, host, "bounce", scope, undefined, action.pierce).map((brave) => ({ host, brave })))
        .filter(({ brave }) => (seenBraves.has(brave.instanceId) ? false : (seenBraves.add(brave.instanceId), true)))
    if (pairs.length === 0) {
        log(state, `${sourceName}：手札に戻せる相手のブレイヴがいなかった。`)
        return
    }
    if (action.all) {
        const moved: string[] = []
        for (const { host, brave } of pairs) {
            const passed = gateBraveTargets(ctx, opp, host, [brave], "bounce", scope, action, action.pierce)
            if (passed === null) return
            if (passed.length === 0) continue
            const denied = bounceDenial(state, opp, brave, "hand", false, action.pierce)
            if (denied) {
                log(state, `${sourceName}：${getCard(brave.cardId).name}は${denied}ため手札に戻らなかった。`)
                continue
            }
            returnCombinedBraveToHand(state, opp, host, brave, true)
            moved.push(brave.cardId)
        }
        recordMoved(state, moved)
        return
    }
    let chosen = targetInstanceId !== undefined ? pairs.find((p) => p.brave.instanceId === targetInstanceId) : undefined
    if (!chosen) {
        if (state.interactiveTargets && pairs.length >= 2) {
            requestChoice(state, owner, `${sourceName}：手札に戻す相手のブレイヴを選んでください`, pairs.map((p) => p.brave.instanceId), false, action, self)
            return
        }
        chosen = pairs[0]!
    }
    const passed = gateBraveTargets(ctx, opp, chosen.host, [chosen.brave], "bounce", scope, action, action.pierce)
    if (passed === null || passed.length === 0) return
    const denied = bounceDenial(state, opp, chosen.brave, "hand", false, action.pierce)
    if (denied) {
        log(state, `${sourceName}：${getCard(chosen.brave.cardId).name}は${denied}ため手札に戻らなかった。`)
        return
    }
    returnCombinedBraveToHand(state, opp, chosen.host, chosen.brave, true)
    recordMoved(state, [chosen.brave.cardId])
}

// 相手の合体スピリットのブレイヴ1つをデッキの上／下に戻す（returnOpponentBrave のデッキ版。
// 上＝BS24-039、下＝BSC28-CP02-2）。耐性・戻し拒否の入口は手札版と同じ
function returnOpponentBraveToDeck(ctx: ActionCtx, action: Extract<EffectAction, { type: "return"; to: "deckTop" | "deckBottom" }>): void {
    const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
    const oppPlayer = state.players[opp]
    const posLabel = action.to === "deckTop" ? "上" : "下"
    const hostKinds = action.to === "deckTop" ? action.hostKinds : undefined
    const hostFilter = action.to === "deckBottom" ? action.hostFilter : undefined
    const seenBraves = new Set<string>()
    const pairs = opponentBraveHosts(oppPlayer, hostKinds)
        .filter((host) => hostFilter === undefined || matchesTarget(state, opp, host, hostFilter, self?.instanceId))
        .flatMap((host) => affectableBraves(ctx, opp, host, "bounce", "targeted", undefined, action.pierce).map((brave) => ({ host, brave })))
        .filter(({ brave }) => (seenBraves.has(brave.instanceId) ? false : (seenBraves.add(brave.instanceId), true)))
    if (pairs.length === 0) {
        log(state, `${sourceName}：デッキの${posLabel}に戻せる相手のブレイヴがいなかった。`)
        return
    }
    let chosen = targetInstanceId !== undefined ? pairs.find((p) => p.brave.instanceId === targetInstanceId) : undefined
    if (!chosen) {
        if (state.interactiveTargets && pairs.length >= 2) {
            requestChoice(state, owner, `${sourceName}：デッキの${posLabel}に戻す相手のブレイヴを選んでください`, pairs.map((p) => p.brave.instanceId), false, action, self)
            return
        }
        chosen = pairs[0]!
    }
    const passed = gateBraveTargets(ctx, opp, chosen.host, [chosen.brave], "bounce", "targeted", action, action.pierce)
    if (passed === null || passed.length === 0) return
    const denied = bounceDenial(state, opp, chosen.brave, action.to, false, action.pierce)
    if (denied) {
        log(state, `${sourceName}：${getCard(chosen.brave.cardId).name}は${denied}ためデッキの${posLabel}に戻らなかった。`)
        return
    }
    if (action.to === "deckTop") returnCombinedBraveToDeckTop(state, opp, chosen.host, chosen.brave, true)
    else returnCombinedBraveToDeckBottom(state, opp, chosen.host, chosen.brave, true)
    recordMoved(state, [chosen.brave.cardId])
}

const returnToHandHandler = (ctx: ActionCtx, action: HandReturn): void => {
    if (action.negateOpponentEffectsDuringResolve === true) {
        const neg = resolveNegateDuringResolve(ctx, action)
        if (neg === null) return
        withOpponentEffectsNegated(ctx, neg.excludedIds, () => returnToHandBody(ctx, neg.action, true))
        flushBounces(ctx.state)
        return
    }
    returnToHandBody(ctx, action, false)
}

const returnToHandBody = (ctx: ActionCtx, action: HandReturn, deferFlush: boolean): void => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 自分のネクサス自身を手札に戻すコスト（CB06-071）
        if (action.target === "self" && self && !isTrashWaiting(self) && state.players[owner].field.nexuses.some((n) => n.instanceId === self.instanceId)) {
            returnNexusToHand(state, owner, self.instanceId)
            recordMoved(state, [self.cardId])
            return
        }
        // target:"self" の入口は2つ。破壊待機中・場にいない個体は破壊時の誘発（returnDestroyedSelfToHand）、
        // 場に健在な個体は自分自身を手札に戻す効果（BS55-TCP06_B-e2 等）または pay のコスト
        if (action.target === "self" && (isTrashWaiting(self) || !self || !battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId))) {
            returnDestroyedSelfToHand(ctx)
            return
        }
        if (action.target === "self" && self) {
            if (returnSpiritToHand(state, owner, self, sourceName)) recordMoved(state, [self.cardId])
            return
        }
        if (action.countCounter !== undefined) {
            const n = countedAmount(state, owner, opp, self, action.count ?? 1, action.countCounter, srcType)
            if (n <= 0) {
                log(state, `${sourceName}：カウントが0のため手札に戻さなかった。`)
                return
            }
            const { countCounter: _cc, ...rest } = action
            action = { ...rest, count: n }
        }
        if (action.nexus === "only") {
            bounceNexusOnly(ctx, action)
            return
        }
        if (action.nexus && !action.all) {
            returnNexusOrSpirit(ctx, action)
            return
        }
        if (action.target === "opponentBrave") {
            const bounceDenied = handGainDenial(state, { pid: opp, from: "field", cause: "effect", srcColors: ctx.srcColors })
            if (bounceDenied) {
                log(state, `${sourceName}：${bounceDenied}ため発動しなかった。`)
                return
            }
            returnOpponentBrave(ctx, action)
            return
        }
        if (action.all) {
            returnAllTargetsToHand(
                ctx,
                {
                    side: action.anySide ? "both" : "opponent",
                    ...(action.filter ? { filter: action.filter } : {}),
                    ...(action.nexus === "also" ? { nexusAlso: true as const } : {}),
                },
                action,
            )
            return
        }
        // 効果による手札増禁止がフィールドからの手札戻しに掛かるなら発揮しない（BS15-052）
        const bounceDenied = handGainDenial(state, { pid: action.side === "own" ? owner : opp, from: "field", cause: "effect", srcColors: ctx.srcColors })
        if (bounceDenied) {
            log(state, `${sourceName}：${bounceDenied}ため発動しなかった。`)
            return
        }
        if (action.costBudget !== undefined || action.budget !== undefined) {
            returnToHandByBudget(ctx, action)
            return
        }
        if (action.target === "ownBrave") {
            returnOwnBraveAsCost(ctx, action)
            return
        }
        // target:"destroyedGroup"：この同時破壊グループで破壊された個体すべて（発火時に destroyedGroupIds へ結ばれている）。
        // 破壊待機のままのものだけを、まとめて持ち主の手札へ戻す（BS29-070）
        if (action.target === "destroyedGroup") {
            returnDestroyedGroupToHand(ctx, action)
            return
        }
        if (action.target !== undefined) {
            returnOwnAsCost(ctx, action, action.target)
            return
        }
        // filter指定時は対象自動選択・明示ターゲット（誘発が渡すtargetInstanceId）の両方に絞り込みを適用する
        // （BS06レインディア：ブロックしたスピリットが系統「空牙」のときのみ手札に戻す）
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) {
            log(state, `${sourceName}の手札戻し：BP参照元がいなかった。`)
            return
        }
        // excludeTarget（BSC22-093）：誘発から渡ってくる targetInstanceId（＝ブロッカー）は
        // 戻す対象ではなく除外する対象。destroy／exhaust の excludeTarget と同じ考え方
        const excludedId = action.excludeTarget ? targetInstanceId : undefined
        const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
        const bounceOpts = action.coresToTrash !== undefined || action.pierce !== undefined ? { ...(action.coresToTrash !== undefined ? { coresToTrash: action.coresToTrash } : {}), ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) } : undefined
        // 対象指定時はその1体のみ手札へ戻す
        if (targetInstanceId && !action.excludeTarget && !action.choosing && !action.picked) {
            const found0 = findSpiritAny(state, targetInstanceId)
            if (!found0) {
                log(state, `${sourceName}の手札戻し：対象がいなかった。`)
                return
            }
            if (action.side === "own") {
                if (found0.pid !== owner || !matchesTarget(state, owner, found0.inst, filter, self?.instanceId) || bounceDenial(state, owner, found0.inst, "hand") !== null) {
                    log(state, `${getCard(found0.inst.cardId).name}は${sourceName}の対象条件を満たさない。`)
                    return
                }
                returnSpiritToHand(state, owner, found0.inst, sourceName, action.coresToTrash)
                recordMoved(state, [found0.inst.cardId])
                return
            }
            const bounceAttempt = attemptOf(ctx, "bounce", "targeted", pierceOpt)
            // 付け替えの答えで再入すると picked が立つので、この分岐には来ない（汎用の選択経路が picked を読む）
            const poolIds = pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "bounce", filter, action.pierce).map((s) => s.instanceId)
            const moved = settleOne(ctx, action, found0.inst, poolIds, bounceAttempt)
            if (moved === null) return
            const found = findSpiritAny(state, moved.instanceId) ?? found0
            // 「手札を破棄することで効果を受けない」は払うかを守る側に聞いてから判定する（BS08竜騎集う円卓Lv2）
            if (askPayToNegateIfNeeded(state, found.pid, found.inst, bounceAttempt, action, self, sourceName)) return
            const resisted = resistanceAgainst(state, found.pid, found.inst, bounceAttempt)
            if (resisted) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                return
            }
            if (!matchesTarget(state, found.pid, found.inst, filter, self?.instanceId)) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の対象条件を満たさない。`)
                return
            }
            if (deferFlush) {
                markBounce(state, found.pid, found.inst, "hand", sourceName, bounceOpts)
            } else {
                returnSpiritToHand(state, found.pid, found.inst, sourceName, action.coresToTrash, action.pierce)
            }
            recordMoved(state, [found.inst.cardId])
            return
        }
        // maxBpFromSelf：selfの実効BP以下の相手のみ（selfが「召喚されたスピリット」になる
        // fieldEvent "ownSpiritSummoned" 用。BS04鋼葉の樹林Lv2）
        if (action.maxBpFromSelf && !self) {
            log(state, `${sourceName}の手札戻し：BP参照元がいなかった。`)
            return
        }
        const limitBp = action.maxBpFromSelf && self ? effectiveBp(state, owner, self) : Infinity
        // countPerOpponentNexus指定時はcountを無視し、相手のネクサス数を対象数として使う
        // （BS05幻獣王リーン：相手のネクサス1つにつき）
        const resolvedCount = action.countPerOpponentNexus
            ? countNexusesWeighted(state, opp, undefined, ctx.srcType)
            : action.count
        if (resolvedCount === 0) {
            log(state, `${sourceName}の手札戻し：相手にネクサスがなかった。`)
            return
        }
        // 複数は全部選んでから一度に戻す（2026-11-12 ユーザー決定。pickTargets.ts。Wiki「バウンスについて」：
        // 1体ずつ戻すと、1体目の「戻ったとき」の誘発が2体目以降の対象を変えてしまう）。
        // side:"own"＝自分側（pay のコストの器。自分の効果なので耐性は挟まない）／anySide＝両陣営（相手側だけ耐性を見る）
        const own = action.side === "own"
        const matchesBp = (s: CardInstance) => s.instanceId !== excludedId && effectiveBp(state, owner, s) <= limitBp && matchesTarget(state, opp, s, filter, self?.instanceId)
        const ownMatchesBp = (s: CardInstance) =>
            s.instanceId !== excludedId && effectiveBp(state, owner, s) <= limitBp && canBeTargeted(state, s) && matchesTarget(state, owner, s, filter, self?.instanceId) && bounceDenial(state, owner, s, "hand") === null
        // バウンス耐性（against:"bounce"。BS06恐竜姫ジュラ）は、候補列挙へ op:"bounce" を渡すことで効く
        const matchesFilter = (s: CardInstance) => s.instanceId !== excludedId && matchesTarget(state, opp, s, filter, self?.instanceId)
        const targetPid = own ? owner : opp
        const handLimit = action.anySide ? null : opponentHandLimitFor(state, targetPid)
        const handRoom = handLimit !== null ? Math.max(0, handLimit.max - state.players[targetPid].hand.length) : Infinity
        const handCardsOf = (s: CardInstance): number => 1 + bravesOf(state.players[targetPid], s).length + (s.kourinOrigins?.length ?? 0)
        const rawPool = own
            ? targetableSpirits(state, owner, ownMatchesBp)
            : action.anySide
              ? pickAnySideCandidates(state, owner, opp, matchesBp, srcColors, srcType, "bounce", filter, action.pierce)
              : pickEnemyCandidates(state, opp, owner, limitBp, matchesFilter, srcColors, srcType, "bounce", filter, action.pierce)
        const roomFiltered = handLimit !== null ? rawPool.filter((s) => handCardsOf(s) <= handRoom) : rawPool
        const pool = (() => {
            if (!action.lowestCost || roomFiltered.length === 0) return roomFiltered
            const low = Math.min(...roomFiltered.map((x) => instBaseCost(x)))
            return roomFiltered.filter((x) => instBaseCost(x) === low)
        })()
        const effectiveCount = handLimit !== null ? Math.min(resolvedCount, handRoom) : resolvedCount
        if (handLimit !== null && (effectiveCount <= 0 || pool.length === 0)) {
            log(state, `${sourceName}の手札戻し：手札枚数上限を超えるため戻せる対象がいなかった。`)
            return
        }
        // interactive の選択後に再入するときは excludeTarget を落とす（選んだ対象を除外と誤読しないため。destroy・exhaust と同じ）
        const { countPerOpponentNexus: _cpn, excludeTarget: _excludeTarget, ...actionForChoice } = action
        if (action.ask === true && state.interactiveTargets && pool.length > 0 && action.chosenIds === undefined && action.picked === undefined && action.choosing !== true) {
            const { ask: _ask, ...confirmed } = actionForChoice
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: own
                    ? `${sourceName}：自分のスピリットを手札に戻しますか？`
                    : `${sourceName}：相手のスピリットを手札に戻しますか？`,
                candidates: [],
                options: ["戻す"],
                optional: true,
                confirm: true,
                action: confirmed,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        let ids: string[] | null
        if (state.interactiveTargets) {
            ids = pickTargets(ctx, { ...actionForChoice, count: effectiveCount }, {
                candidates: pool.map((sp) => sp.instanceId),
                count: effectiveCount,
                // BSC24-030-2：戻すかどうかも相手が選ぶ（upTo で0体＝戻さない）
                upTo: action.upTo === true || action.optionalByTarget === true,
                prompt: action.chooserIsTarget
                    ? `${sourceName}：手札に戻す自分のスピリットを選んでください${action.optionalByTarget ? "（戻さないこともできます）" : ""}`
                    : own ? `${sourceName}の手札戻し：手札に戻す自分のスピリットを選んでください` : `${sourceName}の手札戻し：対象を選んでください`,
                verb: "手札に戻す",
                ...(action.chooserIsTarget ? { chooserPid: opp } : {}),
            })
            if (ids === null) return
        } else {
            // 自動は実効BP最大から
            ids = []
            let usedRoom = 0
            for (let i = 0; i < effectiveCount; i++) {
                const fresh = (s: CardInstance) => !ids!.includes(s.instanceId) && (handLimit === null || usedRoom + handCardsOf(s) <= handRoom)
                const target = action.chooserIsTarget
                    ? pool.filter(fresh).reduce<CardInstance | null>((b, s) => (b === null || effectiveBp(state, opp, s) < effectiveBp(state, opp, b) ? s : b), null) // 戻す側が選ぶので非対話は実効BP最小
                    : own || action.lowestCost
                    ? pool.filter(fresh).reduce<CardInstance | null>((b, s) => (b === null || effectiveBp(state, own ? owner : opp, s) > effectiveBp(state, own ? owner : opp, b) ? s : b), null)
                    : action.anySide
                      ? pickAnySideByBp(state, owner, opp, limitBp, (s) => matchesBp(s) && fresh(s), srcColors, srcType, "bounce", true, action.pierce, filter)?.inst ?? null
                      : pickEnemyByBp(state, opp, owner, limitBp, (s) => matchesFilter(s) && fresh(s), srcColors, srcType, "bounce", filter, action.pierce)
                if (!target) break
                ids.push(target.instanceId)
                if (handLimit !== null) usedRoom += handCardsOf(target)
            }
        }
        const passed = gatePickedTargets(
            ctx,
            { ...actionForChoice, count: resolvedCount },
            ids,
            pool.map((sp) => sp.instanceId),
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "bounce", "targeted", pierceOpt),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            (pid) => pid === owner && (own || action.anySide === true),
        )
        if (passed === null) return
        if (ids.length === 0) log(state, `${sourceName}の手札戻し：対象がいなかった。`)
        const moved: string[] = []
        for (const id of passed) {
            const found = findSpiritAny(state, id)
            if (!found) continue
            markBounce(state, found.pid, found.inst, "hand", sourceName, bounceOpts)
            moved.push(found.inst.cardId)
        }
        if (!deferFlush) flushBounces(state)
        recordMoved(state, moved)
}

type NexusBounceAction = Extract<EffectAction, { type: "return"; to: "hand" | "deckTop" | "deckBottom" }>

// nexus:"only" の入口（return の to:"hand"／"deckTop"／"deckBottom"）
function bounceNexusOnly(ctx: ActionCtx, action: NexusBounceAction): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const toDeck = action.to !== "hand"
    const destLabel = action.to === "deckTop" ? "デッキの上" : action.to === "deckBottom" ? "デッキの下" : "手札"
        // bounceProgress は選択の再入をまたぐ「戻した回数」（内部用）。再入時は戻した記録を消さない
        if (action.bounceProgress === undefined) recordMoved(state, []) // 戻したカードの記録（「ネクサスを戻したなら」が読む）。何も戻せなかった道筋でも空にする
        // voidCoreToOwnTrashIfOpponent は「戻したカードが相手のもの」を if で書けないので軸のまま持つ
        const voidCore = action.to === "hand" ? action.voidCoreToOwnTrashIfOpponent : undefined
        const nexusImmune = !pierces(action.pierce, null) && hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)
        const bounceOne = (pid: PlayerId, nexus: CardInstance): void => {
            const srcId = self?.instanceId ?? state.currentEffectSource?.instanceId
            if (
                nexusImmune ||
                boardResistanceAgainst(state, pid, nexus, {
                    op: "bounce",
                    scope: "area",
                    actorPid: owner,
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
                    ...(srcId !== undefined ? { sourceInstanceId: srcId } : {}),
                    ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                    ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
                }) !== null
            ) {
                log(state, `${getCard(nexus.cardId).name}は${sourceName}の効果を受けなかった（効果を受けない状態）。`)
                return
            }
            // ownNexusIndestructible の alsoBounce（手札）／alsoDeckReturn（デッキ。BS42-065-1）：
            // ネクサスの戻しは markBounce を通らないので、戻す時点でここで止める
            const bounceDest = toDeck ? "deck" : "hand"
            if (
                !pierces(action.pierce, null) &&
                (hasOwnNexusBounceProtection(state, pid, nexus, { sourcePid: owner, ...(srcType !== undefined ? { sourceType: srcType } : {}), ...(srcColors !== undefined ? { sourceColors: srcColors } : {}) }, bounceDest) ||
                    (pid !== owner && hasBounceImmunity(state, pid, nexus, srcType, bounceDest)))
            ) {
                log(state, `${getCard(nexus.cardId).name}は${sourceName}の効果で${toDeck ? "デッキ" : "手札"}に戻らなかった。`)
                return
            }
            recordMoved(state, [...lastMovedOf(state), nexus.cardId])
            const nxOpts = { byOpponent: pid !== owner, suppressLeaveEffects: action.suppressLeaveEffects === true }
            if (action.to === "deckTop") {
                returnNexusToDeckTop(state, pid, nexus.instanceId, nxOpts)
            } else if (action.to === "deckBottom") {
                returnNexusToDeckBottom(state, pid, nexus.instanceId, nxOpts)
            } else {
                returnNexusToHand(state, pid, nexus.instanceId, nxOpts)
            }
            if (pid !== owner && voidCore) {
                ctx.resolve({ type: "placeCores", from: "void", to: "trash", count: voidCore })
            }
        }
        // all：countを無視し、side（省略時はopponent）が指すネクサスすべてを戻す。
        // side:"both"は両陣営すべて（bothSidesPidsで封印された魔導書系の対象片側化にも対応。BS06ホワイトホール）
        if (action.all) {
            const sides: PlayerId[] = action.to === "hand" && action.side === "both" ? bothSidesPids(state, srcType) : [opp]
            const nexusFilter = action.filter ? normalizeFilter(ctx, action) : undefined
            // bounceOne が field.nexuses を破壊的に変更するため、対象をスナップショットしてから戻す
            const matching: { pid: PlayerId; nexus: CardInstance }[] = []
            for (const pid of sides) {
                for (const nexus of [...state.players[pid].field.nexuses]) {
                    // 指定した色のネクサスだけ戻す（BS22-052 連鎖[白]）
                    if (nexusFilter && nexusFilter !== SELF_REQUIRED && !matchesTarget(state, pid, nexus, nexusFilter, self?.instanceId)) continue
                    matching.push({ pid, nexus })
                }
            }
            // デッキへ戻すときは「好きな順番」で戻す（BSC30-X03-4）。2つ以上なら順番を聞く（1つなら聞かない）。
            // 戻せないネクサスも候補に入れ、戻す時点で止める（bounceOne の判定を二重に書かない）
            if (toDeck && ctx.chosenOrder === undefined && state.interactiveTargets && matching.length >= 2) {
                suspend(state, {
                    pid: owner,
                    kind: "target",
                    prompt: `${sourceName}：デッキの${action.to === "deckTop" ? "上" : "下"}に戻す順番を選んでください（${matching.length}枚）`,
                    candidates: matching.map((m) => m.nexus.instanceId),
                    orderPick: {
                        keys: matching.map((m) => m.nexus.instanceId),
                        cardIds: matching.map((m) => m.nexus.cardId),
                    },
                    optional: false,
                    action,
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            const ordered =
                ctx.chosenOrder !== undefined
                    ? [
                          ...ctx.chosenOrder.flatMap((id) => matching.filter((m) => m.nexus.instanceId === id)),
                          ...matching.filter((m) => !ctx.chosenOrder!.includes(m.nexus.instanceId)),
                      ]
                    : matching
            let bounced = 0
            for (const { pid, nexus } of ordered) {
                bounceOne(pid, nexus)
                bounced++
            }
            if (bounced === 0) log(state, `${sourceName}のネクサス${destLabel}戻し：対象がいなかった。`)
            return
        }
        // anySide：自分/相手どちらのネクサスも対象にできる。
        // targetInstanceId優先→interactiveTargets時はrequestChoiceで両陣営から選択→
        // それも無ければ既存どおり相手の先頭ネクサスを自動選択（下のループへフォールスルー）
        if (action.anySide) {
            if (targetInstanceId !== undefined) {
                let found: { pid: PlayerId; inst: CardInstance } | null = null
                for (const pid of ["p1", "p2"] as PlayerId[]) {
                    const nexus = state.players[pid].field.nexuses.find((n) => n.instanceId === targetInstanceId)
                    if (nexus) {
                        found = { pid, inst: nexus }
                        break
                    }
                }
                if (!found) {
                    log(state, `${sourceName}のネクサス手札戻し：対象がいなかった。`)
                    return
                }
                bounceOne(found.pid, found.inst)
                return
            }
            if (state.interactiveTargets) {
                // 封印された魔導書Lv1：片側だけに変更する選択が済んでいればその側のネクサスに絞る
                const candidates = nexusImmune
                    ? []
                    : applyBothSidesRedirectToCandidates(state, srcType, [
                          ...state.players[opp].field.nexuses,
                          ...state.players[owner].field.nexuses,
                      ])
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：手札に戻すネクサスを選んでください`,
                    candidates.map((n) => n.instanceId),
                    false,
                    action,
                    self,
                )
                return
            }
        }
        let picked = action.bounceProgress !== undefined ? targetInstanceId : undefined
        const limit = typeof action.count === "number" ? action.count : 1
        for (let i = action.bounceProgress ?? 0; i < limit; i++) {
            const cands = nexusImmune ? [] : state.players[opp].field.nexuses
            let nexus: CardInstance | undefined
            if (picked !== undefined) {
                nexus = cands.find((n) => n.instanceId === picked)
                picked = undefined
            } else if (state.interactiveTargets && cands.length >= 2) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${destLabel}に戻すネクサスを選んでください`,
                    cands.map((n) => n.instanceId),
                    false,
                    { ...action, bounceProgress: i },
                    self,
                    "target",
                )
                return
            } else nexus = cands[0]
            if (!nexus) {
                log(state, `${sourceName}のネクサス手札戻し：対象がいなかった。`)
                break
            }
            bounceOne(opp, nexus)
        }
        return
}

// nexus:"also" 版：スピリットとネクサスを1つの一覧から合計 count 個選び、全部選んでから一度に戻す
// （returnToHand と同じ。2026-11-13 ユーザー決定。F5558-19 でデッキの下版も同じ1関数で受ける）。
// 非対話は実効BP最大のスピリット優先→残り枠を場の並び順のネクサスへ
function returnNexusOrSpirit(ctx: ActionCtx, action: HandReturn | DeckBottomReturn): void {
    const { state, opp, self, sourceName, srcColors, srcType } = ctx
    const toDeckBottom = action.to === "deckBottom"
    const destLabel = toDeckBottom ? "デッキの下" : "手札"
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}の${destLabel}戻し：BP参照元がいなかった。`)
        return
    }
    const oppField = state.players[opp].field
    const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
    const coresToTrash = action.to === "hand" ? action.coresToTrash : undefined
    const bounceOpts = coresToTrash !== undefined || action.pierce !== undefined ? { ...(coresToTrash !== undefined ? { coresToTrash } : {}), ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) } : undefined
    const spirits = action.nexus === "also"
        ? pickEnemyCandidates(state, opp, ctx.owner, Infinity, (s) => matchesTarget(state, opp, s, filter, self?.instanceId), srcColors, srcType, "bounce", filter, action.pierce)
        : []
    const nexuses = !pierces(action.pierce, null) && hasNexusEffectImmunity(state, ctx.owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)
        ? []
        : oppField.nexuses.filter(
              (n) =>
                  n.waiting === undefined &&
                  (filter?.instanceIn === undefined || filter.instanceIn.includes(n.instanceId)) &&
                  (filter?.instanceIds === undefined || filter.instanceIds.includes(n.instanceId)),
          )
    const count = typeof action.count === "number" ? action.count : 1
    let ids: string[] | null
    if (state.interactiveTargets) {
        const alsoLabel = filter?.kinds?.includes("ultimate") ? "スピリット/アルティメット/ネクサス" : "スピリット/ネクサス"
        ids = pickTargets(ctx, action, {
            candidates: [...spirits, ...nexuses].map((c) => c.instanceId),
            count,
            upTo: action.upTo === true,
            prompt: `${sourceName}：${destLabel}に戻す相手の${action.nexus === "also" ? alsoLabel : "ネクサス"}を選んでください`,
            verb: `${destLabel}に戻す`,
            ...(toDeckBottom ? { ordered: true } : {}),
        })
        if (ids === null) return
    } else {
        const bySpirit = [...spirits].sort((x, y) => effectiveBp(state, opp, y) - effectiveBp(state, opp, x))
        ids = [...bySpirit, ...nexuses].slice(0, count).map((c) => c.instanceId)
    }
    const nexusOf = (id: string) => oppField.nexuses.find((n) => n.instanceId === id)
    const passed = gatePickedTargets(
        ctx,
        action,
        ids,
        [...spirits, ...nexuses].map((c) => c.instanceId),
        (id) => {
            const n = nexusOf(id)
            return n ? { pid: opp, inst: n } : findSpiritAny(state, id) ?? undefined
        },
        attemptOf(ctx, "bounce", "targeted", pierceOpt),
        (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
        (_pid, inst) => nexusOf(inst.instanceId) !== undefined,
    )
    if (passed === null) return
    if (passed.length === 0) {
        log(state, `${sourceName}の${destLabel}戻し：対象がいなかった。`)
        return
    }
    const moved: string[] = []
    for (const id of passed) {
        const n = nexusOf(id)
        if (n) continue
        const found = findSpiritAny(state, id)
        if (found && markBounce(state, found.pid, found.inst, toDeckBottom ? "deckBottom" : "hand", sourceName, bounceOpts)) moved.push(found.inst.cardId)
    }
    for (const id of passed) {
        const n = nexusOf(id)
        if (!n) continue
        // ownNexusIndestructible の alsoBounce（BS28-068）・immunityGrant against:"bounce"（G45-5・BS45-087）：相手の効果では戻らない（戻す時点で止める）
        if (
            !pierces(action.pierce, null) &&
            (hasOwnNexusBounceProtection(state, opp, n, { sourcePid: ctx.owner, ...(srcType !== undefined ? { sourceType: srcType } : {}), ...(srcColors !== undefined ? { sourceColors: srcColors } : {}) }, toDeckBottom ? "deck" : "hand") ||
                hasBounceImmunity(state, opp, n, srcType, toDeckBottom ? "deck" : "hand"))
        ) {
            log(state, `${getCard(n.cardId).name}は${sourceName}の効果で${destLabel}に戻らなかった。`)
            continue
        }
        if (toDeckBottom) {
            if (markNexusBounce(state, opp, n, "deckBottom", pierceOpt)) moved.push(n.cardId)
        } else {
            returnNexusToHand(state, opp, n.instanceId, { byOpponent: true, ...(action.suppressLeaveEffects === true ? { suppressLeaveEffects: true } : {}) })
            moved.push(n.cardId)
        }
    }
    if (toDeckBottom) flushBounces(state, passed)
    else flushBounces(state)
    recordMoved(state, moved)
}

// 器AJ：BS13-030リーサルウェポンドラゴン【合体時】Lv2「このスピリットが持つ【重装甲】と同じ色の相手のスピリット1体ずつを手札に戻す」。
// selfが実際に持つ【重装甲】の色（heavyArmorColorsOf。後天的な付与も含む）ごとに、その色を持つ相手のスピリット
// 1体を手札に戻す。destroyCostsEachOneHandlerと同じ「色ごとにreturnToHand count:1へ委譲」の形
// （装甲・効果耐性・対象選択・バウンス待機の扱いをreturnToHand側の1箇所に保つため）
const returnToHandEachHeavyArmorColorHandler: ActionHandler<"returnToHandEachHeavyArmorColor"> = (ctx, action) => {
    const { state, owner, self, srcColors, srcType } = ctx
    if (!self) return
    // remainingColors：選択待ちで中断したときの再開スタック用（cards.jsonには書かない。destroyOnePerCostと同型）
    const colors = action.remainingColors ?? heavyArmorColorsOf(self, state)
    for (let i = 0; i < colors.length; i++) {
        const color = colors[i]
        if (color === undefined) continue
        ctx.resolve({ type: "return", to: "hand", count: 1, filter: { color } }, {
            sourceColors: srcColors,
            sourceType: srcType,
        })
        if (state.winner) return
        if (state.pendingChoice) {
            const rest = colors.slice(i + 1)
            if (rest.length > 0) {
                pushSameEffectContinuation(state, [{
                    kind: "action",
                    selfInstanceId: self.instanceId,
                    actorPid: owner,
                    action: { type: "returnToHandEachHeavyArmorColor", remainingColors: rest },
                }])
            }
            return
        }
    }
}

// 「すべて」を戻すのは範囲の効果（attempt が "area"）。returnToHand{all} もここを通す
function returnAllTargetsToHand(
    ctx: ActionCtx,
    action: { side: "opponent" | "both"; costFilter?: { max?: number; min?: number }; filter?: TargetFilter; nexusAlso?: true },
    source: Extract<EffectAction, { type: "return"; to: "hand" }>,
): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
        const bounceDenied = handGainDenial(state, { pid: opp, from: "field", cause: "effect", srcColors: ctx.srcColors })
        if (bounceDenied) {
            log(state, `${sourceName}：${bounceDenied}ため発動しなかった。`)
            return
        }
        // filter指定時はさらにTargetFilterの軸で絞り込む（既存costFilterは残す。BS06鎧神機ヴァルハランスLv3＝BP4000以下）
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) {
            log(state, `${sourceName}：BP参照元がいなかった。`)
            return
        }
        // 指定側のスピリットのうちコスト条件を満たすものすべてを各持ち主の手札へ戻す（相手側のみ装甲・免疫を尊重）
        const sides: PlayerId[] = action.side === "both" ? bothSidesPids(state, srcType) : [opp]
        const pierceOpt = source.pierce !== undefined ? { pierce: source.pierce } : undefined
        const bounceOpts = source.coresToTrash !== undefined || source.pierce !== undefined ? { ...(source.coresToTrash !== undefined ? { coresToTrash: source.coresToTrash } : {}), ...(source.pierce !== undefined ? { pierce: source.pierce } : {}) } : undefined
        let returned = 0
        const moved: string[] = []
        const list: { pid: PlayerId; s: CardInstance; instanceId: string }[] = []
        for (const pid of sides) {
            for (const s of targetableSpirits(state, pid, (s) => {
                // 場のスピリットのコストを条件にする判定なので、道化師クランの付与コストも見る
                if (!instMatchesCostFilter(s, action.costFilter)) return false
                if (!matchesTarget(state, pid, s, filter, self?.instanceId)) return false
                if (boardResistanceAgainst(state, pid, s, attemptOf(ctx, "bounce", "area", pierceOpt)) !== null) return false
                return true
            }, filter)) list.push({ pid, s, instanceId: s.instanceId })
        }
        const settled = settleList(ctx, source, list, attemptOf(ctx, "bounce", "area", pierceOpt))
        if (settled === null) return
        // markBounce は待機させるだけで場を変えないので、一覧のまま順に待機させてよい
        for (const t of settled) {
            if (markBounce(state, t.pid, t.s, "hand", sourceName, bounceOpts)) {
                moved.push(t.s.cardId)
                returned++
            }
        }
        if (action.nexusAlso) {
            const nexusImmune = !pierces(source.pierce, null) && hasNexusEffectImmunity(state, owner, srcType, state.currentEffectSource?.extraSourceTypes, state.currentEffectSource?.burst)
            const nexusFilter = filter ? (({ kinds: _k, ...rest }) => (Object.keys(rest).length > 0 ? rest : undefined))(filter) : undefined
            for (const pid of sides) {
                for (const nexus of state.players[pid].field.nexuses) {
                    if (isReturnWaiting(nexus)) continue
                    if (!instMatchesCostFilter(nexus, action.costFilter)) continue
                    if (nexusFilter && !matchesTarget(state, pid, nexus, nexusFilter, self?.instanceId)) continue
                    const srcId = self?.instanceId ?? state.currentEffectSource?.instanceId
                    if (
                        nexusImmune ||
                        boardResistanceAgainst(state, pid, nexus, {
                            op: "bounce",
                            scope: "area",
                            actorPid: owner,
                            ...(srcType !== undefined ? { sourceType: srcType } : {}),
                            ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
                            ...(srcId !== undefined ? { sourceInstanceId: srcId } : {}),
                            ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                            ...(source.pierce !== undefined ? { pierce: source.pierce } : {}),
                        }) !== null
                    ) {
                        log(state, `${getCard(nexus.cardId).name}は${sourceName}の効果を受けなかった（効果を受けない状態）。`)
                        continue
                    }
                    if (!pierces(source.pierce, null) && hasOwnNexusBounceProtection(state, pid, nexus, { sourcePid: owner, ...(srcType !== undefined ? { sourceType: srcType } : {}), ...(srcColors !== undefined ? { sourceColors: srcColors } : {}) }, "hand")) {
                        log(state, `${getCard(nexus.cardId).name}は${sourceName}の効果で手札に戻らなかった。`)
                        continue
                    }
                    if (markNexusBounce(state, pid, nexus, "hand", pierceOpt)) {
                        moved.push(nexus.cardId)
                        returned++
                    }
                }
            }
        }
        // 全部を待機させてから一度に戻す（「戻ったとき」の誘発と「手札が増えた」の通知は全部まとめて1回で発揮する）
        flushBounces(state)
        // 戻したカードを lastMoved に書く（「この効果で手札に戻した1体につき」が読む。1体版と同じ）
        recordMoved(state, moved)
        if (returned === 0) log(state, `${sourceName}：手札に戻す対象がいなかった。`)
        return
}

// 戻す順番は持ち主が選ぶ（2026-08-24）。選び終えてから markBounce→flushBounces でまとめて戻すのは、1体ずつ即座に戻すと
// 誘発（「戻ったとき」等）が後続の対象選びに割り込んでしまうため（flushBouncesのコメント参照）
// all版の本体。to:"deckTop"／"deckBottom" 共通（positionだけが違う）
function returnAllMatchingToDeck(ctx: ActionCtx, action: DeckReturnAction, position: "top" | "bottom"): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
        const posLabel = position === "top" ? "上" : "下"
        const resolvedFilter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
        if (resolvedFilter === SELF_REQUIRED) {
            log(state, `${sourceName}：デッキの${posLabel}に戻す対象がいなかった。`)
            return
        }
        const targetPid = action.side === "own" ? owner : opp
        const pool = targetableSpirits(
            state,
            targetPid,
            (s) => resolvedFilter === undefined || matchesTarget(state, targetPid, s, resolvedFilter, self?.instanceId),
            resolvedFilter,
        )
        const ordered = action.orderedIds ?? []
        // まだ順番を決めていない対象を集める。耐性の判定とログは**1周目だけ**行う
        // （判定結果は途中で変わらないので、選ぶたびに同じログを出さない）
        const firstPass = action.orderedIds === undefined
        // 付け替えの答えが出た後（picked がある）は、同じログを重ねない
        const logResisted = firstPass && action.picked === undefined
        const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
        const remaining: CardInstance[] = []
        for (const s of pool) {
            if (ordered.includes(s.instanceId)) continue
            // 付け替えで絞られた後は、絞った一覧だけを順番の対象にする
            if (action.picked !== undefined && !firstPass && !action.picked.ids.includes(s.instanceId)) continue
            const resisted = boardResistanceAgainst(state, targetPid, s, attemptOf(ctx, "bounce", "area", pierceOpt))
            if (resisted) {
                if (logResisted) {
                    log(state, `${getCard(s.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                }
                continue
            }
            remaining.push(s)
        }
        // 付け替えの確認は最初の1回だけ。絞った結果は picked に持たせる
        if (firstPass) {
            const settled = settleList(ctx, action, remaining, attemptOf(ctx, "bounce", "area", pierceOpt))
            if (settled === null) return
            remaining.splice(0, remaining.length, ...settled)
            action = { ...action, picked: { ids: settled.map((s) => s.instanceId), passed: [], failed: [], settled: true } }
        }
        const includeNexus = position === "bottom" && action.to === "deckBottom" && action.nexus === "also"
        const includeBurst = position === "bottom" && action.to === "deckBottom" && action.includeBurst === true
        const burstId = burstZoneChoiceId(targetPid)
        const remainingIds = remaining.map((s) => s.instanceId)
        if (includeNexus) {
            for (const n of state.players[targetPid].field.nexuses) {
                if (ordered.includes(n.instanceId) || isReturnWaiting(n)) continue
                const srcId = self?.instanceId ?? state.currentEffectSource?.instanceId
                const resisted = boardResistanceAgainst(state, targetPid, n, {
                    op: "bounce",
                    scope: "area",
                    actorPid: owner,
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
                    ...(srcId !== undefined ? { sourceInstanceId: srcId } : {}),
                    ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                    ...(action.pierce !== undefined ? { pierce: action.pierce } : {}),
                })
                if (resisted !== null) {
                    if (logResisted) log(state, `${getCard(n.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
                    continue
                }
                const denied = bounceDenial(state, targetPid, n, "deckBottom", false, action.pierce)
                if (denied) {
                    if (logResisted) log(state, `${getCard(n.cardId).name}は${sourceName}の効果でデッキの下に戻らなかった（${denied}）。`)
                    continue
                }
                remainingIds.push(n.instanceId)
            }
        }
        if (includeBurst && !ordered.includes(burstId)) {
            const burstCardId = state.players[targetPid].burst
            if (burstCardId !== null) {
                if (setBurstLeaveBlocked(state, targetPid, "deck", pierces(action.pierce, null) ? owner : undefined)) {
                    if (logResisted) log(state, `${sourceName}：${state.players[targetPid].name}のバーストはデッキの下に戻らなかった。`)
                } else if (!canTargetSetBurstToDeckBottom(state, targetPid, owner, action.pierce)) {
                    if (logResisted) log(state, `${sourceName}：${state.players[targetPid].name}のバースト「${getCard(burstCardId).name}」は効果を受けないためデッキの下に戻らなかった。`)
                } else {
                    remainingIds.push(burstId)
                }
            }
        }
        // 2つ以上残っているうちは順番を1回で聞く（1つなら聞くまでもない。#1784）
        if (ctx.chosenOrder === undefined && state.interactiveTargets && remainingIds.length >= 2) {
            const unit = includeNexus || includeBurst ? "枚" : "体"
            // 伏せたバーストの中身は順番を選ぶ人にも渡さない（表向きに公開されているときだけID。#1784差し戻し）
            const burstCardId = state.players[targetPid].burst
            const burstRevealed = burstCardId !== null && state.players[targetPid].burstRevealedCardId === burstCardId
            const cardIdOf = (id: string): string =>
                id === burstId
                    ? (burstRevealed ? burstCardId : "")
                    : (findSpiritAny(state, id)?.inst.cardId ?? findNexus(state.players[targetPid], id)?.cardId ?? "")
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：デッキの${posLabel}に戻す順番を選んでください（${remainingIds.length}${unit}）`,
                candidates: remainingIds,
                orderPick: { keys: [...remainingIds], cardIds: remainingIds.map(cardIdOf) },
                optional: false,
                action: { ...action, orderedIds: ordered },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        const finalOrder = ctx.chosenOrder !== undefined
            ? [...ordered, ...ctx.chosenOrder.filter((id) => remainingIds.includes(id))]
            : [...ordered, ...remainingIds]
        let returned = 0
        const moved: string[] = []
        for (let i = 0; i < finalOrder.length; i++) {
            const id = finalOrder[i]!
            if (includeBurst && id === burstId) {
                if (state.players[targetPid].burst !== null) {
                    state.players[targetPid].burstWaiting = {
                        kind: "return",
                        to: "deckBottom",
                        rank: i,
                        ...(sourceName !== undefined ? { sourceName } : {}),
                    }
                    moved.push(state.players[targetPid].burst)
                    returned += 1
                }
                continue
            }
            const found = findSpiritAny(state, id)
            if (found) {
                if (markBounce(state, found.pid, found.inst, position === "top" ? "deckTop" : "deckBottom", sourceName, pierceOpt)) {
                    if (found.inst.waiting?.kind === "return") found.inst.waiting.rank = i
                    moved.push(found.inst.cardId)
                    returned += 1
                }
                continue
            }
            if (includeNexus) {
                const nexus = findNexus(state.players[targetPid], id)
                if (nexus && markNexusBounce(state, targetPid, nexus, "deckBottom", pierceOpt)) {
                    if (nexus.waiting?.kind === "return") nexus.waiting.rank = i
                    moved.push(nexus.cardId)
                    returned += 1
                }
            }
        }
        // 全部を待機させてから、選ばれた順（waiting.rank / burstWaiting.rank）に一度に戻す
        if (returned > 0) flushBounces(state)
        // 実際に戻したカードを lastMoved に書く（「戻した対象1体につき」が読む。耐性で戻らなかったものは数えない）
        recordMoved(state, moved)
        if (returned === 0) {
            log(state, `${sourceName}：デッキの${posLabel}に戻せる${includeNexus || includeBurst ? "対象" : "スピリット"}がいなかった。`)
        }
        return
}

type DeckReturnAction = Extract<EffectAction, { type: "return"; to: "deckTop" | "deckBottom" }>

function returnSelfToDeckBottomAsCost(ctx: ActionCtx): void {
    const { state, owner, self, sourceName } = ctx
    if (!self || !battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId)) {
        log(state, `${sourceName}：デッキの下に戻す自分のスピリットがいなかった。`)
        return
    }
    returnSpiritToDeckBottom(state, owner, self, sourceName)
    recordMoved(state, [self.cardId])
}

const returnToDeckTopHandler = (ctx: ActionCtx, action: Extract<EffectAction, { type: "return"; to: "deckTop" }>): void =>
    action.eachKinds !== undefined ? returnEachKindToDeck(ctx, { ...action, eachKinds: action.eachKinds }) : action.nexus === "only" ? bounceNexusOnly(ctx, action) : action.target === "self" ? returnDestroyedSelfToDeckTop(ctx) : action.target === "opponentBrave" ? returnOpponentBraveToDeck(ctx, action) : action.all ? returnAllMatchingToDeck(ctx, action, "top") : void returnToDeck(ctx, action, "top")
// 相手のセット中バースト1つをデッキの下に戻す（BS43-CP02-4）。戻す前に内容を公開する（Q7148）
function returnOpponentBurstToDeckBottom(ctx: ActionCtx, action: DeckReturnAction): void {
    const { state, owner, opp, sourceName } = ctx
    const burstCardId = state.players[opp].burst
    if (burstCardId === null) {
        log(state, `${sourceName}：相手のバーストがセットされていなかった。`)
        return
    }
    if (!pierces(action.pierce, null) && burstCardIgnoresEffects(state, opp, burstCardId, owner)) {
        log(state, `${sourceName}：${state.players[opp].name}のバーストは相手の効果を受けないためデッキの下に戻らなかった。`)
        return
    }
    log(state, `${state.players[opp].name}のバースト「${getCard(burstCardId).name}」が公開された。`)
    state.players[opp].burstWaiting = { kind: "return", to: "deckBottom", rank: 0, sourceName }
    flushBounces(state)
    recordMoved(state, [burstCardId])
}

const returnToDeckBottomHandler = (ctx: ActionCtx, action: DeckReturnAction): void => {
    if (action.to === "deckBottom" && action.negateOpponentEffectsDuringResolve === true) {
        const neg = resolveNegateDuringResolve(ctx, action)
        if (neg === null) return
        let pendingFlush: string[] | undefined
        withOpponentEffectsNegated(ctx, neg.excludedIds, () => {
            pendingFlush = returnToDeckBottomBody(ctx, neg.action, true)
        })
        if (pendingFlush !== undefined) flushBounces(ctx.state, pendingFlush)
        return
    }
    returnToDeckBottomBody(ctx, action, false)
}

const returnToDeckBottomBody = (ctx: ActionCtx, action: DeckReturnAction, deferFlush: boolean): string[] | undefined => {
    if (action.to === "deckBottom" && action.eachKinds !== undefined) {
        returnEachKindToDeck(ctx, { ...action, eachKinds: action.eachKinds })
        return undefined
    }
    if (action.nexus === "only") {
        bounceNexusOnly(ctx, action)
        return undefined
    }
    if (action.target === "self") {
        returnSelfToDeckBottomAsCost(ctx)
        return undefined
    }
    if (action.target === "opponentBurst") {
        returnOpponentBurstToDeckBottom(ctx, action)
        return undefined
    }
    if (action.target === "opponentBrave") {
        returnOpponentBraveToDeck(ctx, action)
        return undefined
    }
    if (action.to === "deckBottom" && action.nexus === "also" && !action.all) {
        // F5558-19（SD58-012-2）：スピリットとネクサスを合計 count 個、1つの一覧から選ぶ
        returnNexusOrSpirit(ctx, action)
        return undefined
    }
    if (action.to === "deckBottom" && action.includeBurst === true && !action.all) {
        // BS55-X06：相手のスピリットとセット中バーストを1つの一覧から選んでデッキの下に戻す
        returnSpiritOrBurstToDeckBottom(ctx, action)
        return undefined
    }
    if (action.to === "deckBottom" && action.budget !== undefined) {
        returnToDeckBottomByBudget(ctx, action)
        return undefined
    }
    if (action.all) {
        returnAllMatchingToDeck(ctx, action, "bottom")
        return undefined
    }
    return returnToDeck(ctx, action, "bottom", deferFlush)
}

type DeckBottomReturn = Extract<EffectAction, { type: "return"; to: "deckBottom" }>

// 好きなだけ・コスト/BP合計が予算まで（デッキの下版。BS28-X02）：returnToHandByBudget と同形に
// 1体ずつ選ばせ、残り予算を budgetLeft に載せて再入する。重みは手札版と同じ（by:"cost" は instBaseCost）。
// 選んだ順がデッキの下での並びになるよう、選ぶたびに orderedIds の順で flushBounces に印（rank）を付ける
// （効果の中では flushBounces は移さず印だけ付け、実際の移動は効果の出口。0体でもよい）
function returnToDeckBottomByBudget(ctx: ActionCtx, action: DeckBottomReturn): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const byBp = action.budget?.by === "bp"
    const weightOf = (s: CardInstance): number => (byBp ? effectiveBp(state, opp, s) : instBaseCost(s))
    const unit = byBp ? "BP" : "コスト"
    const remaining =
        action.budgetLeft ??
        (action.budget!.counter !== undefined
            ? countedAmount(state, owner, opp, self, action.budget!.amount ?? 1, action.budget!.counter, srcType)
            : (action.budget!.amount ?? 0))
    if (action.budgetLeft === undefined) {
        recordMoved(state, []) // 戻した記録はこの効果ぶんに付け替える（0体でも空にする）
        log(state, `${sourceName}：${unit}合計${remaining}まで、相手のスピリット/アルティメットを好きな順番でデッキの下に戻せる。`)
    }
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return
    const candidates = pickEnemyCandidates(
        state,
        opp,
        owner,
        Infinity,
        (s) => matchesTarget(state, opp, s, filter, self?.instanceId),
        srcColors,
        srcType,
        "bounce",
        filter,
        action.pierce,
    ).filter((s) => weightOf(s) <= remaining)
    if (candidates.length === 0) return
    let picked = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : undefined
    if (!picked) {
        // 「好きなだけ」は0体でやめることもできるので、候補が1体でも対話時は確認を出す
        if (state.interactiveTargets) {
            requestUpToChoice(
                state,
                owner,
                `${sourceName}：デッキの下に戻す相手のスピリット/アルティメットを選んでください（残り${unit}${remaining}）`,
                candidates.map((s) => s.instanceId),
                { ...action, budgetLeft: remaining },
                self,
            )
            return
        }
        picked = candidates.reduce((best, s) => (weightOf(s) > weightOf(best) ? s : best))
    }
    const orderedIds = [...(action.orderedIds ?? []), picked.instanceId]
    markBounce(state, opp, picked, "deckBottom", sourceName, action.pierce !== undefined ? { pierce: action.pierce } : undefined)
    flushBounces(state, orderedIds)
    recordMoved(state, [...lastMovedOf(state), picked.cardId])
    if (state.winner) return
    ctx.resolve({ ...action, budgetLeft: remaining - weightOf(picked), orderedIds })
}

function returnToDeck(ctx: ActionCtx, action: DeckReturnAction, position: "top" | "bottom", deferFlush = false): string[] | undefined {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // countCounter（BS30-X06アヴリエル「シンボル1つにつき」・BS24-047「ベヒモス1体につき」）：
        // 手札戻しと同じく解決時点の数で count を決める。解決した action（countCounter を外したもの）で
        // 選択の再入を受けるので、選び直しのたびに数え直さない。leaveCount では解決値が「残す体数」で
        // 0も意味を持つ（全員戻す）ため、不発にしない
        if ("countCounter" in action && action.countCounter !== undefined) {
            const max = action.to === "deckBottom" ? action.countMax : undefined
            const n = countedAmount(state, owner, opp, self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType, max)
            const leave = action.to === "deckBottom" && action.leaveCount === true
            if (n <= 0 && !leave) {
                recordMoved(state, [])
                log(state, `${sourceName}：カウントが0のためデッキに戻さなかった。`)
                return
            }
            const { countCounter: _cc, ...rest } = action
            action = { ...rest, count: Math.max(0, n) }
        }
        // filter（BS09-X38要塞騎神オーディーンType-X＝【転召】を持たない相手3体）：候補の絞り込み。
        // 自動選択・明示ターゲットの両方に効かせる
        const resolvedFilter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
        // 候補の置き場（kinds）を列挙にも渡すための filter。SELF_REQUIRED は filterOk がすべて弾くので undefined でよい
        const poolFilter = resolvedFilter !== undefined && resolvedFilter !== SELF_REQUIRED ? resolvedFilter : undefined
        // excludeTarget（BS43-RV025）：誘発から渡ってくる targetInstanceId（＝アタックした自分の合体スピリット等）は
        // 戻す対象ではなく除外する対象（to:"hand" の excludeTarget と同じ）
        const excludedId = action.to === "deckBottom" && action.excludeTarget ? targetInstanceId : undefined
        const filterOk = (pid: PlayerId, s: CardInstance): boolean =>
            s.instanceId !== excludedId &&
            action.excludeIds?.includes(s.instanceId) !== true &&
            (resolvedFilter === undefined ||
                (resolvedFilter !== SELF_REQUIRED && matchesTarget(state, pid, s, resolvedFilter, self?.instanceId)))
        // 明示された1体（誘発が渡す対象・クライアントが先に選んだ対象）
        const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
        if (targetInstanceId !== undefined && !(action.to === "deckBottom" && action.excludeTarget) && !action.choosing && !action.picked) {
            const found0 = findSpiritAny(state, targetInstanceId)
            if (!found0) {
                log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
                return
            }
            const deckAttempt = attemptOf(ctx, "bounce", "targeted", pierceOpt)
            // 付け替えの答えで再入すると picked が立つので、この分岐には来ない（汎用の選択経路が picked を読む）
            const poolIds = pickEnemyCandidates(state, opp, owner, Infinity, (s) => filterOk(opp, s), srcColors, srcType, "bounce", poolFilter, action.pierce).map((s) => s.instanceId)
            const moved = settleOne(ctx, action, found0.inst, poolIds, deckAttempt)
            if (moved === null) return
            const found = findSpiritAny(state, moved.instanceId) ?? found0
            const r = gateTargetedApply(state, found.pid, found.inst, deckAttempt, action, self, sourceName)
            if (r === "asked") return
            if (r) {
                log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`)
                return
            }
            if (position === "top") returnSpiritToDeckTop(state, found.pid, found.inst, sourceName, action.pierce)
            else returnSpiritToDeckBottom(state, found.pid, found.inst, sourceName, action.pierce)
            recordMoved(state, [found.inst.cardId])
            return
        }
        // 複数は全部選んでから一度に戻す（2026-11-12 ユーザー決定。pickTargets.ts）。
        // 選んだ順に積むので、**最後に選んだものがデッキの一番上**になる（「好きな順番で戻す」を選ぶ順で表す）。
        // anySide は自分側に耐性を挟まない。chooserIsTarget（BS07ブリシンガメンの首飾り）は戻される側が選び、解決は発生源の持ち主の効果
        const own = action.side === "own"
        const wantHighestCores = poolFilter?.highestCores === true
        const wantLowestCores = poolFilter?.lowestCores === true
        const basePoolFilter: ResolvedTargetFilter =
            (wantHighestCores || wantLowestCores) && poolFilter !== undefined ? (({ highestCores: _hc, lowestCores: _lc, ...rest }) => rest)(poolFilter) : (poolFilter ?? {})
        const baseFilterOk = (pid: PlayerId, s: CardInstance) =>
            s.instanceId !== excludedId &&
            action.excludeIds?.includes(s.instanceId) !== true &&
            matchesTarget(state, pid, s, basePoolFilter, self?.instanceId) &&
            bounceDenial(state, pid, s, position === "top" ? "deckTop" : "deckBottom", own, action.pierce) === null
        let pool = own
            ? targetableSpirits(state, owner, (s) => baseFilterOk(owner, s), basePoolFilter)
            : (action.anySide
                  ? pickAnySideCandidates(state, owner, opp, (s) => action.excludeIds?.includes(s.instanceId) !== true, srcColors, srcType, "bounce", basePoolFilter, action.pierce)
                  : pickEnemyCandidates(state, opp, owner, Infinity, (s) => baseFilterOk(opp, s), srcColors, srcType, "bounce", basePoolFilter, action.pierce)
              ).filter((s) => action.anySide === undefined || baseFilterOk(findSpiritAny(state, s.instanceId)?.pid ?? opp, s))
        if (wantHighestCores && pool.length > 0) {
            const maxCores = Math.max(...pool.map((s) => s.cores))
            pool = pool.filter((s) => s.cores === maxCores)
        }
        if (wantLowestCores && pool.length > 0) {
            const minCores = Math.min(...pool.map((s) => s.cores))
            pool = pool.filter((s) => s.cores === minCores)
        }
        if (action.to === "deckBottom" && action.alsoFrom === "tegamoto") {
            returnFromTegamotoOrField(ctx, action, pool)
            return
        }
        // leaveCount（BS25-X06・BS44-048 Q7229）：countは「残す体数」。
        // 相手の場の耐性持ちも含めた対象総数から残す体数を引いたぶん、耐性のない候補（pool）から戻せるだけ戻す
        const leave = action.to === "deckBottom" && action.leaveCount === true
        // count:"any"（F15。pay のコスト「好きなだけデッキの下に戻すことで」BSC16-039-1）：
        // 1体以上・anyMax（pay が後半を解決しきれる数として渡す上限）まで。非対話は上限まで
        const anyCount = action.to === "deckBottom" && action.count === "any"
        const leaveTotal = leave
            ? own
                ? pool.length
                : fieldCandidates(state.players[opp], basePoolFilter).filter(
                      (s) =>
                          s.instanceId !== excludedId &&
                          action.excludeIds?.includes(s.instanceId) !== true &&
                          matchesTarget(state, opp, s, basePoolFilter, self?.instanceId),
                  ).length
            : 0
        const count = leave
            ? Math.min(pool.length, Math.max(0, leaveTotal - (typeof action.count === "number" ? action.count : 1)))
            : anyCount ? Math.min((action.to === "deckBottom" ? action.anyMax : undefined) ?? pool.length, pool.length)
            : (typeof action.count === "number" ? action.count : 1)
        if (leave && count === 0) {
            log(state, `${sourceName}：残す体数が相手のスピリットの数以上なので、デッキの下に戻さなかった。`)
            return
        }
        let ids: string[] | null
        if (state.interactiveTargets) {
            const actionForPick = action.to === "deckBottom" && action.excludeTarget ? (({ excludeTarget: _et, ...rest }) => rest)(action) : action
            ids = pickTargets(ctx, actionForPick, {
                candidates: pool.map((sp) => sp.instanceId),
                count,
                upTo: action.upTo === true || anyCount,
                ...(anyCount ? { minCount: 1 } : {}),
                prompt: action.chooserIsTarget
                    ? `${sourceName}：デッキの${position === "top" ? "上" : "下"}に戻す自分のスピリットを選んでください`
                    : `${sourceName}のデッキ戻し：対象を選んでください`,
                verb: `デッキの${position === "top" ? "上" : "下"}に戻す`,
                ordered: true,
                ...(action.chooserIsTarget ? { chooserPid: opp } : {}),
            })
            if (ids === null) return
        } else {
            const poolIds = new Set(pool.map((s) => s.instanceId))
            ids = []
            for (let i = 0; i < count; i++) {
                const fresh = (s: CardInstance) => poolIds.has(s.instanceId) && !ids!.includes(s.instanceId)
                const t = own
                    ? pool.filter(fresh).reduce<CardInstance | null>((b, s) => (b === null || effectiveBp(state, owner, s) > effectiveBp(state, owner, b) ? s : b), null)
                    : action.anySide
                      ? pickAnySideByBp(state, owner, opp, Infinity, fresh, srcColors, srcType, "bounce", true, action.pierce, basePoolFilter)?.inst ?? null
                      : pickEnemyByBp(state, opp, owner, Infinity, fresh, srcColors, srcType, "bounce", basePoolFilter, action.pierce)
                if (!t) break
                ids.push(t.instanceId)
            }
        }
        if (action.to === "deckBottom" && action.withArea !== undefined) {
            return returnDeckBottomWithArea(ctx, action, action.withArea, ids, pool, anyCount, deferFlush)
        }
        if (ids.length === 0) {
            // 0体戻しのときも直前の記録を0枚で更新する（lastMoved を数える後続が前の効果の枚数を読まないように）
            recordMoved(state, [])
            log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
            return
        }
        const passed = gatePickedTargets(
            ctx,
            action,
            ids,
            pool.map((sp) => sp.instanceId),
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "bounce", "targeted", pierceOpt),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            (pid) => pid === owner,
        )
        if (passed === null) return
        const moved: string[] = []
        for (const id of passed) {
            const found = findSpiritAny(state, id)
            if (!found) continue
            if (markBounce(state, found.pid, found.inst, position === "top" ? "deckTop" : "deckBottom", sourceName, pierceOpt)) {
                moved.push(found.inst.cardId)
            }
        }
        if (!deferFlush) flushBounces(state, passed)
        recordMoved(state, moved)
        return deferFlush ? passed : undefined
}

// 場を離れる手順はバウンスと同じ（markBounce → flushBounces）。持ち主のバーストエリアへ置く点だけが違う
const returnToBurstHandler: ActionHandler<"returnToBurst"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const player = state.players[owner]
    if (player.burstSet) {
        log(state, `${sourceName}：バーストが既にセットされているため、発動しなかった。`)
        return
    }
    if (action.target === "self") {
        if (!self || !battlers(player).some((s) => s.instanceId === self.instanceId) || isTrashWaiting(self)) {
            log(state, `${sourceName}：バーストとしてセットするスピリットがフィールドにいなかった。`)
            return
        }
        markBounce(state, owner, self, "burst", sourceName)
        flushBounces(state)
        recordMoved(state, [self.cardId])
        return
    }
    const filter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
    const candidates = targetableSpirits(
        state,
        owner,
        (s) => (filter === undefined || (filter !== SELF_REQUIRED && matchesTarget(state, owner, s, filter, self?.instanceId))),
    )
    const picked = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : candidates[0]
    if (!picked) {
        log(state, `${sourceName}：バーストとしてセットするスピリットがいなかった。`)
        return
    }
    if (targetInstanceId === undefined && state.interactiveTargets && (action.optional === true || candidates.length >= 2)) {
        if (action.optional === true) {
            requestUpToChoice(state, owner, `${sourceName}：バーストとしてセットするスピリットを選んでください`, candidates.map((s) => s.instanceId), action, self)
        } else {
            requestChoice(state, owner, `${sourceName}：バーストとしてセットするスピリットを選んでください`, candidates.map((s) => s.instanceId), false, action, self, "target")
        }
        return
    }
    markBounce(state, owner, picked, "burst", sourceName)
    flushBounces(state)
    recordMoved(state, [picked.cardId])
}

// 破壊待機中の発生源を手札に戻す（reviveOnDestroy の cost.returnSelfToHand。同時破壊の発生源。Q2814）。
// 待機中は markBounce が no-op になるので、通常の戻す経路（returnSpiritToHand）ではなくこちらで移す
export function returnWaitingSpiritToHand(state: GameState, owner: PlayerId, self: CardInstance, sourceName: string): void {
    returnDestroyedSelfToHand({ state, owner, self, sourceName } as ActionCtx)
}

// target:"destroyedGroup" の本体（BS29-070）。同時破壊グループの個体のうち、破壊待機のまま
// 残っていて filter に合うものすべてを持ち主の手札へ戻す。ask のときは戻す前に1回だけ確認し、
// 確認を済ませた action（ask を外したもの）が再入するので2度は聞かない（moveCards の ask と同じ作法）。
// 断れば何も戻らない（sequence の前の手順＝ドローは済んでいる）
function returnDestroyedGroupToHand(ctx: ActionCtx, action: HandReturn): void {
    const { state, owner, self, sourceName } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}の手札戻し：BP参照元がいなかった。`)
        return
    }
    const candidates: CardInstance[] = []
    for (const id of action.destroyedGroupIds ?? []) {
        const found = findSpiritAny(state, id)
        if (!found || found.pid !== owner || !isTrashWaiting(found.inst)) continue
        if (!matchesTarget(state, owner, found.inst, filter, self?.instanceId)) continue
        candidates.push(found.inst)
    }
    if (candidates.length === 0) return
    if (action.ask === true && state.interactiveTargets) {
        const { ask: _ask, ...confirmed } = action
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：破壊されたスピリットを手札に戻しますか？`,
            candidates: [],
            options: ["戻す"],
            optional: true,
            confirm: true,
            action: confirmed,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    // デッキの下へ振り替わる分が2体以上なら、移す前に効果の使用者へ順番を聞く
    // （確認の後。orderedIds に選んだ順を積んで再入する。手札を増やせないときは戻す効果自体が
    // 発揮しないので聞かない。Q5341）
    const redirectedIds = handGainDenial(state, { pid: owner, from: "field", cause: "effect", srcColors: ctx.srcColors })
        ? []
        : candidates.filter((inst) => bounceRedirectToDeckBottom(state, owner, inst)).map((inst) => inst.instanceId)
    let sequence = candidates.map((inst) => inst.instanceId)
    if (state.interactiveTargets && !state.winner && redirectedIds.length >= 2) {
        const ordered = action.orderedIds ?? []
        const remaining = redirectedIds.filter((id) => !ordered.includes(id))
        if (ctx.chosenOrder === undefined && remaining.length >= 2) {
            // 破壊待機中の個体は requestChoice の候補フィルタ（canBeTargeted）で落ちうるので直接立てる。
            // 順番は1回で全部受ける（#1784）
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：デッキの下に戻す順番を選んでください（${remaining.length}体）`,
                candidates: remaining,
                orderPick: {
                    keys: [...remaining],
                    cardIds: remaining.map((id) => candidates.find((inst) => inst.instanceId === id)?.cardId ?? ""),
                },
                optional: false,
                action: { ...action, orderedIds: ordered },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        const finalRedirected = ctx.chosenOrder !== undefined
            ? [...ordered.filter((id) => redirectedIds.includes(id)), ...ctx.chosenOrder.filter((id) => remaining.includes(id))]
            : [...ordered.filter((id) => redirectedIds.includes(id)), ...remaining]
        let at = 0
        sequence = sequence.map((id) => (redirectedIds.includes(id) ? finalRedirected[at++]! : id))
    }
    for (const id of sequence) {
        // 1体戻すたびに場が変わるので、その時点でも破壊待機のままか確かめ直す
        const now = findSpiritAny(state, id)
        if (!now || !isTrashWaiting(now.inst)) continue
        returnDestroyedSelfToHand({ ...ctx, self: now.inst })
    }
}

// 破壊時の誘発で「このスピリットを手札に戻す」。破壊待機中かトラッシュにいる個体が対象で、耐性は見ない
function returnDestroyedSelfToHand(ctx: ActionCtx): void {
    const { state, owner, self, sourceName } = ctx
        if (!self) return
        const player = state.players[owner]
        const blocked = (from: "field" | "trash"): boolean => {
            const q = { pid: owner, cause: "effect" as const, srcColors: ctx.srcColors }
            if (!handGainDenial(state, from === "trash" ? { ...q, from, cardId: self.cardId } : { ...q, from })) return false
            log(state, `${sourceName}：手札に加えられないため発動しなかった。`)
            return true
        }
        // 破壊時に呼ばれる。このとき自分のカードは**破壊待機状態でまだフィールドにいる**ので、
        // そこから手札へ移す（TIMING_CHART.md §1.5。乗っていたコアはリザーブへ）。
        // 破壊待機状態を解いてから抜けるので、あとで commitPendingDestruction がトラッシュへ送ることはない
        if (isTrashWaiting(self)) {
            if (blocked("field")) return
            if (nexusInstances(player).includes(self)) {
                delete self.waiting
                returnNexusToHand(state, owner, self.instanceId)
                return
            }
            if (self.waiting?.kourinLeaveDone !== true && self.bunshinOf === undefined && (self.kourinOrigins?.length ?? 0) > 0) {
                if (runKourinLeaveSummon(state, [{ pid: owner, instanceId: self.instanceId, byOpponentEffect: false }])) {
                    pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self.instanceId, action: { type: "return", to: "hand", target: "self", count: 1 }, actorPid: owner, ...(sourceName !== undefined ? { sourceName } : {}) }])
                    return
                }
            }
            const redirected = bounceRedirectToDeckBottom(state, owner, self)
            let soulToReserve = false
            if (leaveField(state, owner, self, () => { soulToReserve = true }, false)) {
                detachBravesOnLeave(state, owner, self, false, "hand") // 合体していたブレイヴを外す（§6.1.1。コアを移した後。§6.3.1。残さないなら手札へ §6.3.2）
            }
            // 破壊待機の、合体していたブレイヴ（ブレイヴだけの破壊。brave.ts の destroyCombinedBraves）：
            // 「そのブレイヴ」は同時に破壊されたブレイヴ全部を指すので、同じ出来事で破壊待機のブレイヴをまとめて戻す（PENDING_STATE §3 C8。2026-11-16 ユーザー確認）。
            // ponytail: ブレイヴ自身の『破壊時』で自身だけを戻すカードが出たら、同時に破壊された他のブレイヴまで戻してしまう。そのときは誘発の引数で対象の一覧を渡す
            const event = self.waiting?.event
            const returned = player.field.combinedBraves.includes(self) ? player.field.combinedBraves.filter((b) => b.waiting?.kind === "destroy" && b.waiting.event === event) : [self]
            let handGained = 0
            for (const card of returned) {
                const braveIdx = player.field.combinedBraves.indexOf(card)
                if (braveIdx >= 0) player.field.combinedBraves.splice(braveIdx, 1)
                delete card.waiting
                const kourinOrigins = takeKourinOrigins(card)
                if (card === self && redirected) {
                    returnCardsToDeckWithOrder(state, owner, owner, [zoneCardId(card), ...kourinOrigins], false)
                    log(state, `${getCard(card.cardId).name}はデッキの一番下に戻った。`)
                } else {
                    addToHand(state, owner, [zoneCardId(card), ...kourinOrigins], { gate: "checked", beforeNotify: () => log(state, `${getCard(card.cardId).name}は手札に戻った。`) })
                    handGained += 1
                }
            }
            void handGained
            if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [owner])
            return
        }
        // 破壊以外の経路（既にトラッシュへ送られている場合）への保険
        const idx = player.trashCards.lastIndexOf(zoneCardId(self))
        if (idx >= 0) {
            if (blocked("trash")) return
            if (takeFromTrash(state, owner, idx, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self.cardId }) === null) return
            addToHand(state, owner, [zoneCardId(self)], { gate: "checked", beforeNotify: () => log(state, `${getCard(self.cardId).name}は手札に戻った。`) })
        }
        return
}

function returnDestroyedSelfToDeckTop(ctx: ActionCtx): void {
    const { state, owner, self, sourceName } = ctx
        if (!self) return
        const player = state.players[owner]
        // 場に健在な自身をコストとしてデッキの上に戻す形（BSC31-013-3）。破壊待機・トラッシュの形は下の既存経路
        if (!isTrashWaiting(self) && battlers(player).some((s) => s.instanceId === self.instanceId)) {
            returnSpiritToDeckTop(state, owner, self, sourceName)
            recordMoved(state, [self.cardId])
            return
        }
        // returnDestroyedSelfToHand と同じ形：破壊待機状態ならそこからデッキトップへ、既にトラッシュならそこから
        if (isTrashWaiting(self)) {
            if (self.waiting?.kourinLeaveDone !== true && self.bunshinOf === undefined && (self.kourinOrigins?.length ?? 0) > 0) {
                if (runKourinLeaveSummon(state, [{ pid: owner, instanceId: self.instanceId, byOpponentEffect: false }])) {
                    pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self.instanceId, action: { type: "return", to: "deckTop", target: "self", count: 1 }, actorPid: owner, ...(ctx.sourceName !== undefined ? { sourceName: ctx.sourceName } : {}) }])
                    return
                }
            }
            let soulToReserve = false
            if (leaveField(state, owner, self, () => { soulToReserve = true }, false)) {
                detachBravesOnLeave(state, owner, self, false, "deckTop")
            }
            delete self.waiting
            const kourinOrigins = takeKourinOrigins(self)
            returnCardsToDeckWithOrder(state, owner, owner, [zoneCardId(self), ...kourinOrigins], true)
            log(state, `${getCard(self.cardId).name}はデッキの一番上に戻った。`)
            if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [owner])
            return
        }
        const idx = player.trashCards.lastIndexOf(zoneCardId(self))
        if (idx >= 0 && takeFromTrash(state, owner, idx, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self.cardId }) !== null) {
            player.deck.unshift(zoneCardId(self))
            onDeckInsertAt(player, 0, 1)
            log(state, `${getCard(self.cardId).name}はデッキの一番上に戻った。`)
        }
        return
}

const RETURN_EACH_DEST_LABEL: Record<"hand" | "deckTop" | "deckBottom" | "tegamoto", string> = {
    hand: "手札に戻す",
    deckTop: "デッキの上に戻す",
    deckBottom: "デッキの下に戻す",
    tegamoto: "手元に置く",
}

// parts の対象を先に1体ずつすべて選び（同一個体の重複選択可）、選び終えてから同時にそれぞれの行き先へ戻す。
// 同じ個体が重なったときは先に書いた part が優先され、後の part は不発になる（G47-18・BS47-CP03・Q7671・Q27526）
function returnEachHandler(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "returnEach" }>,
): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const parts = action.parts
    const poolFor = (part: (typeof parts)[number]): CardInstance[] => {
        const resolved = part.filter !== undefined ? normalizeFilter(ctx, { filter: part.filter }) : undefined
        const filter = resolved !== SELF_REQUIRED ? resolved : undefined
        return pickEnemyCandidates(
            state,
            opp,
            owner,
            Infinity,
            (s) => (filter === undefined || matchesTarget(state, opp, s, filter, self?.instanceId)) && bounceDenial(state, opp, s, part.to, false) === null,
            srcColors,
            srcType,
            "bounce",
            filter,
        )
    }
    const pickedIds: (string | null)[] = [...(action.pickedIds ?? [])]
    let idx = action.partIndex ?? 0
    if (action.partIndex !== undefined && pickedIds.length === action.partIndex && action.partIndex < parts.length) {
        const pool = poolFor(parts[action.partIndex]!)
        const chosen = targetInstanceId !== undefined && pool.some((s) => s.instanceId === targetInstanceId) ? targetInstanceId : (pool[0]?.instanceId ?? null)
        pickedIds.push(chosen)
        idx = action.partIndex + 1
    }
    while (idx < parts.length) {
        const part = parts[idx]!
        const pool = poolFor(part)
        if (pool.length === 0) {
            pickedIds.push(null)
        } else if (state.interactiveTargets && pool.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}：${RETURN_EACH_DEST_LABEL[part.to]}相手のスピリット/アルティメットを選んでください`,
                pool.map((s) => s.instanceId),
                false,
                { ...action, partIndex: idx, pickedIds },
                self,
                "target",
            )
            return
        } else if (pool.length === 1) {
            pickedIds.push(pool[0]!.instanceId)
        } else {
            const others = pool.filter((s) => !pickedIds.includes(s.instanceId))
            const candidates = others.length > 0 ? others : pool
            pickedIds.push(candidates.reduce((best, s) => (effectiveBp(state, opp, s) > effectiveBp(state, opp, best) ? s : best)).instanceId)
        }
        idx += 1
    }
    const uniqueIds = [...new Set(pickedIds.filter((id): id is string => id !== null))]
    if (uniqueIds.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：戻す対象がいなかった。`)
        return
    }
    const allPoolIds = [...new Set(parts.flatMap((p) => poolFor(p).map((s) => s.instanceId)))]
    const applyAction: Extract<EffectAction, { type: "returnEach" }> = {
        ...action,
        partIndex: parts.length,
        pickedIds,
    }
    const passed = gatePickedTargets(
        ctx,
        applyAction,
        uniqueIds,
        allPoolIds,
        (id) => findSpiritAny(state, id) ?? undefined,
        attemptOf(ctx, "bounce", "targeted"),
        (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
        (pid) => pid === owner,
    )
    if (passed === null) return
    const moved: string[] = []
    const applied = new Set<string>()
    for (let i = 0; i < parts.length; i += 1) {
        const id = pickedIds[i] ?? null
        if (id === null || applied.has(id) || !passed.includes(id)) continue
        const found = findSpiritAny(state, id)
        if (found && markBounce(state, found.pid, found.inst, parts[i]!.to, sourceName)) {
            applied.add(id)
            moved.push(found.inst.cardId)
        }
    }
    flushBounces(state, passed)
    recordMoved(state, moved)
}

const pickBounceCoresToTrashSoulHandler: ActionHandler<"pickBounceCoresToTrashSoul"> = (ctx, action) => {
    const inst = battlers(ctx.state.players[action.pid]).find((s) => s.instanceId === action.instanceId)
    if (inst?.waiting?.kind === "return" && inst.waiting.event === action.event) {
        inst.waiting.coresToTrashSoul = ctx.chosenOption === "ソウルコアをトラッシュに置く"
    }
    moveReturned(ctx.state, action.event, action.order)
}

// 対象を数だけ同時に選び、1体ごとにデッキの上か下かを効果の持ち主が決めてから同時に戻す（CB06-063）
const returnToDeckTopOrBottomHandler = (
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "return"; to: "deckTopOrBottom" }>,
): void => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, chosenOption } = ctx
    const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
    let ids: string[]
    let dests: ("deckTop" | "deckBottom")[]
    if (action.deckDestIds !== undefined) {
        ids = action.deckDestIds
        dests = [...(action.deckDests ?? [])]
        if (chosenOption !== undefined) {
            dests.push(chosenOption === "デッキの上に戻す" ? "deckTop" : "deckBottom")
        }
    } else if (action.target === "self") { // CB16-024-2：発生源自身をデッキの上か下に戻す（コスト用。耐性は見ない）
        if (self === null) return
        ids = [self.instanceId]; dests = []
    } else {
        const rawCount =
            action.countCounter !== undefined
                ? countedAmount(state, owner, opp, self, action.count ?? 1, action.countCounter, srcType)
                : (action.count ?? 1)
        if (rawCount <= 0) {
            if (action.upTo === true) recordMoved(state, [])
            log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
            return
        }
        const poolFilter = normalizeFilter(ctx, action)
        if (poolFilter === SELF_REQUIRED) return
        const pool = pickEnemyCandidates(
            state,
            opp,
            owner,
            Infinity,
            (s) =>
                matchesTarget(state, opp, s, poolFilter, self?.instanceId) &&
                (bounceDenial(state, opp, s, "deckTop", false, action.pierce) === null || bounceDenial(state, opp, s, "deckBottom", false, action.pierce) === null),
            srcColors,
            srcType,
            "bounce",
            poolFilter,
            action.pierce,
        )
        const count = Math.min(rawCount, pool.length)
        let pickedIds: string[] | null
        if (state.interactiveTargets) {
            pickedIds = pickTargets(ctx, action, {
                candidates: pool.map((sp) => sp.instanceId),
                count,
                upTo: action.upTo === true,
                prompt: `${sourceName}のデッキ戻し：対象を選んでください`,
                verb: "デッキの上か下に戻す",
                ordered: true,
            })
            if (pickedIds === null) return
        } else {
            const poolIds = new Set(pool.map((s) => s.instanceId))
            pickedIds = []
            for (let i = 0; i < count; i++) {
                const fresh = (s: CardInstance) => poolIds.has(s.instanceId) && !pickedIds!.includes(s.instanceId)
                const t = pickEnemyByBp(state, opp, owner, Infinity, fresh, srcColors, srcType, "bounce", poolFilter, action.pierce)
                if (!t) break
                pickedIds.push(t.instanceId)
            }
        }
        if (pickedIds.length === 0) {
            if (action.upTo === true) recordMoved(state, [])
            log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
            return
        }
        const passed = gatePickedTargets(
            ctx,
            action,
            pickedIds,
            pool.map((sp) => sp.instanceId),
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "bounce", "targeted", pierceOpt),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            (pid) => pid === owner,
        )
        if (passed === null) return
        if (passed.length === 0) {
            recordMoved(state, [])
            return
        }
        ids = passed
        dests = []
    }
    while (dests.length < ids.length) {
        const id = ids[dests.length]!
        const found = findSpiritAny(state, id)
        if (!found) {
            dests.push("deckBottom")
            continue
        }
        const topOk = bounceDenial(state, found.pid, found.inst, "deckTop", false, action.pierce) === null
        const botOk = bounceDenial(state, found.pid, found.inst, "deckBottom", false, action.pierce) === null
        if (topOk && !botOk) {
            dests.push("deckTop")
            continue
        }
        if (!topOk && botOk) {
            dests.push("deckBottom")
            continue
        }
        if (!state.interactiveTargets) {
            dests.push("deckTop")
            continue
        }
        const { choosing: _ch, chosenIds: _ci, picked: _pk, ...cleanAction } = action
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(found.inst.cardId).name}をどちらに戻しますか`,
            [],
            false,
            { ...cleanAction, deckDestIds: ids, deckDests: dests },
            self,
            "option",
            ["デッキの上に戻す", "デッキの下に戻す"],
        )
        return
    }
    const moved: string[] = []
    for (let i = 0; i < ids.length; i++) {
        const found = findSpiritAny(state, ids[i]!)
        if (!found) continue
        if (markBounce(state, found.pid, found.inst, dests[i]!, sourceName, pierceOpt)) {
            moved.push(found.inst.cardId)
        }
    }
    flushBounces(state, ids)
    recordMoved(state, moved)
}

const handlers = {
    return: (ctx, action) =>
        withBounceSuppressLeaveEffects("suppressLeaveEffects" in action && action.suppressLeaveEffects === true, () =>
            action.to === "hand"
                ? withBounceBraveCantRemain(action.braveCantRemain === true, () => {
                      const p = action.side !== "own" && !("braveOnly" in action && action.braveOnly) && !("nexus" in action && action.nexus === "only") ? effectivePierceFor(ctx, "bounceToHand", action.pierce) : undefined
                      returnToHandHandler(ctx, p !== undefined ? { ...action, pierce: p } : action)
                  })
                : action.to === "deckTop"
                  ? withBounceBraveCantRemain(action.braveCantRemain === true, () => {
                        const p = action.side !== "own" ? effectivePierceFor(ctx, "bounceToDeck", action.pierce) : undefined
                        returnToDeckTopHandler(ctx, p !== undefined ? { ...action, pierce: p } : action)
                    })
                  : action.to === "deckTopOrBottom"
                    ? (() => {
                          const p = effectivePierceFor(ctx, "bounceToDeck", action.pierce)
                          return returnToDeckTopOrBottomHandler(ctx, p !== undefined ? { ...action, pierce: p } : action)
                      })()
                    : action.to === "tegamoto"
                      ? action.target === "self"
                          ? returnSelfToTegamoto(ctx)
                          : returnToTegamotoHandler(ctx, action)
                      : action.to === "trash"
                        ? returnSelfToTrash(ctx)
                        : action.to === "excluded"
                          ? returnSelfFieldToExcluded(ctx)
                          : (() => {
                                const p = action.side !== "own" ? effectivePierceFor(ctx, "bounceToDeck", action.pierce) : undefined
                                return returnToDeckBottomHandler(ctx, p !== undefined ? { ...action, pierce: p } : action)
                            })(),
        ),
    excludeFromGame: (ctx) => returnSelfToExcluded(ctx),
    returnEach: returnEachHandler,
    returnToHandEachHeavyArmorColor: returnToHandEachHeavyArmorColorHandler,
    returnToBurst: returnToBurstHandler,
    pickBounceCoresToTrashSoul: pickBounceCoresToTrashSoulHandler,
} satisfies Partial<ActionRegistry>

export default handlers
