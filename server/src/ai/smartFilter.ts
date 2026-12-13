// マジック・起動能力の無駄撃ち防止と真タイミング評価（GameView のみ参照）
import type {
    CardInstance,
    CardType,
    Color,
    EffectAction,
    GameView,
    PlayerId,
    ResolvedTargetFilter,
} from "../type"
import { getCard } from "../logic/GameState"
import { magicUseTiming } from "../../../shared/magicTiming"
import { magicEffectiveColors } from "../../../shared/cost"
import {
    battlers,
    boardResistanceAgainst,
    bravesOf,
    countSymbols,
    currentLevel,
    effectiveBp,
    hasBounceImmunity,
    hasDestroyImmunity,
    instBaseCost,
    instColors,
    instanceHasSoulCore,
    isExhaustImmuneOnBoard,
    matchesTarget,
    resolveSelfRelative,
    spiritHasKeyword,
} from "../../../shared/rules"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { anyNode, tagsOfAction, type MoveTags } from "./moveTags"
import { isGuardFlash, isStopFlash } from "./keepGuard"
import { bpScore } from "./evaluate"
import type { AiMove } from "./legalMoves"

type SourceMeta = {
    sourceType: CardType
    sourceColors: Color[]
    sourceInst: CardInstance | undefined
}

type SpellInfo = SourceMeta & {
    cardId: string
    actions: EffectAction[]
    timing: "main" | "flash"
    hasMain: boolean
    isCastMagic: boolean
    targetInstanceId: string | undefined
}

const opponentOf = (pid: PlayerId): PlayerId => (pid === "p1" ? "p2" : "p1")

const STOPS = new Set(["endAttackStepAfterBattle", "endAttackStep", "endBattle"])
const DEFENSIVE_TIMED = new Set(["immune", "untargetableByOpponentMagic"])
const DEBUFF_TIMED = new Set(["cantBlock", "cantAttack", "effectsDisabled", "mustAttack", "levelCostUp", "symbolLoss", "colorless"])

// normalizeFilter が実行時情報から埋める動的軸（GameView の事前判定では展開できないので安全側に倒す）
const DYNAMIC_FILTER_KEYS = new Set([
    "declared",
    "colorNotInRevealed",
    "sameColorAsBattleLoser",
    "sameLevelAsSource",
    "sameLevelAsBattleLoser",
    "excludeBattleLoser",
    "onlyBattleLoser",
    "sameFamilyAsBattleLoser",
    "sameFamilyAsDestroyed",
    "sameFamilyAsHitCard",
    "sameBpAsBattleLoser",
    "lowerBpThanBattleLoser",
    "costSameAsOwn",
    "sameCostAsSelf",
    "costNotSameAsSelf",
    "maxCostLastMagic",
    "maxCostAsSelf",
    "lowerCostThanSelf",
    "sameIceWallColorAs",
    "maxLv1BpOfSelf",
    "sameCostAsLast",
    "maxCostAsLast",
    "maxCostAsPaid",
    "sameColorAsPaid",
    "maxCostAsEventTarget",
    "sameCostAsEventTarget",
    "bofuExhausted",
    "damagedOwnLife",
    "lastBpBuffTarget",
    "maxBpPerOwn",
    "maxBpPer",
    "maxCostPer",
    "maxCostPerOwn",
    "sameCostAsLastTarget",
    "maxBpOfPaidDestination",
    "paidDestination",
    "maxBpOfInstance",
    "maxLv1BpOfLastTarget",
    "lastTarget",
    "eventTargets",
])

export function findOnBoard(view: GameView, instanceId: string): { inst: CardInstance; owner: PlayerId } | null {
    for (const pid of ["p1", "p2"] as const) {
        const field = view.players[pid].field
        for (const inst of [...battlers(view.players[pid]), ...field.nexuses]) {
            if (inst.instanceId === instanceId) return { inst, owner: pid }
        }
    }
    return null
}

function resolveSpellInfo(view: GameView, me: PlayerId, move: AiMove): SpellInfo | null {
    const mine = view.players[me]
    if (move.action.type === "castMagic") {
        const cardId = move.action.fromTegamoto ? mine.tegamoto[move.action.handIndex] : mine.hand?.[move.action.handIndex]
        if (!cardId) return null
        const card = getCard(cardId)
        const timing = magicUseTiming(card, !!view.battle, move.action.timing) ?? "flash"
        const actions = card.effects.flatMap((e) => (e.kind === "magic" && e.timing === timing ? [e.action] : []))
        return {
            cardId,
            actions,
            timing,
            hasMain: card.effects.some((e) => e.kind === "magic" && e.timing === "main"),
            isCastMagic: true,
            targetInstanceId: move.action.targetInstanceId,
            sourceType: "magic",
            sourceColors: magicEffectiveColors(view, me, card),
            sourceInst: undefined,
        }
    }
    if (move.action.type === "activateAbility") {
        const { instanceId, effectId } = move.action
        const inst = [...battlers(mine), ...mine.field.nexuses, ...mine.field.combinedBraves].find(
            (i) => i.instanceId === instanceId,
        )
        if (!inst) return null
        const effect = getCard(inst.cardId).effects.find((e) => e.id === effectId && e.kind === "activated")
        if (!effect || effect.kind !== "activated") return null
        // 合体中ブレイヴの効果はホストを発生源として耐性判定を行う（shared/rules/resistance.ts と一致）
        const host = inst.braveCombined
            ? (battlers(mine).find((s) => (s.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId)) ?? inst)
            : inst
        return {
            cardId: inst.cardId,
            actions: [effect.action],
            timing: effect.timing === "main" ? "main" : "flash",
            hasMain: effect.timing === "main",
            isCastMagic: false,
            targetInstanceId: undefined,
            sourceType: getCard(host.cardId).type,
            sourceColors: instColors(host),
            sourceInst: host,
        }
    }
    return null
}

function evalSimpleCond(view: GameView, me: PlayerId, cond: unknown): boolean | "dependsLast" {
    if (!cond || typeof cond !== "object") return true
    const c = cond as Record<string, any>
    if (
        c.lastMoved !== undefined ||
        c.lastDestroyed !== undefined ||
        c.lastCores !== undefined ||
        c.lastTargetCount !== undefined ||
        c.lastDestroyedCount !== undefined
    ) {
        return "dependsLast"
    }
    if (c.count && typeof c.count === "object" && typeof c.count.ownColorSymbols === "string" && typeof c.atLeast === "number") {
        return countSymbols(view.players[me], [c.count.ownColorSymbols as Color]) >= c.atLeast
    }
    return true
}

function collectEffectiveLeaves(view: GameView, me: PlayerId, actions: EffectAction[], out: Record<string, any>[] = []): Record<string, any>[] {
    for (const a of actions) {
        const x = a as Record<string, any>
        if (x.type === "sequence") {
            collectEffectiveLeaves(view, me, x.actions, out)
        } else if (x.type === "if") {
            const cond = evalSimpleCond(view, me, x.cond)
            if (cond === true) collectEffectiveLeaves(view, me, [x.then], out)
            else if (cond === false && x.else) collectEffectiveLeaves(view, me, [x.else], out)
        } else if (x.type === "pay") {
            collectEffectiveLeaves(view, me, [x.then], out)
        } else if (x.type === "forEach" || x.type === "repeat") {
            if (x.action) collectEffectiveLeaves(view, me, [x.action], out)
            if (Array.isArray(x.actions)) collectEffectiveLeaves(view, me, x.actions, out)
        } else {
            out.push(x)
        }
    }
    return out
}

function matchesFilterSafe(
    view: GameView,
    me: PlayerId,
    targetPid: PlayerId,
    target: CardInstance,
    rawFilter: unknown,
    selfInst: CardInstance | undefined,
): boolean {
    if (!rawFilter || typeof rawFilter !== "object") return true
    const f = rawFilter as Record<string, any>
    for (const key of Object.keys(f)) {
        if (DYNAMIC_FILTER_KEYS.has(key)) return true
    }
    if (f.maxBp === "subjectBp" || f.minBp === "subjectBp") return true
    if ((f.maxCostAsSelf || f.sameCostAsSelf || f.costNotSameAsSelf || f.maxLevelAsSelf || f.lowerBpThanSelf || f.excludeSelf) && !selfInst) {
        return true
    }
    const copy: Record<string, any> = { ...f }
    if (typeof copy.maxBp === "string") {
        if (copy.maxBp === "selfBp" && selfInst) copy.maxBp = effectiveBp(view, me, selfInst)
        else delete copy.maxBp
    }
    if (typeof copy.minBp === "string") {
        if (copy.minBp === "selfBp" && selfInst) copy.minBp = effectiveBp(view, me, selfInst)
        else delete copy.minBp
    }
    if (typeof copy.exactBp === "string") {
        if (copy.exactBp === "selfBp" && selfInst) copy.exactBp = effectiveBp(view, me, selfInst)
        else delete copy.exactBp
    }
    const resolved = selfInst
        ? resolveSelfRelative(copy as ResolvedTargetFilter, selfInst)
        : (copy as ResolvedTargetFilter)
    return matchesTarget(view, targetPid, target, resolved, selfInst?.instanceId)
}

function targetAllowed(
    view: GameView,
    me: PlayerId,
    targetPid: PlayerId,
    target: CardInstance,
    op: "destroy" | "bounce" | "exhaust" | "coreRemove" | "other",
    scope: "targeted" | "area",
    meta: SourceMeta,
    bounceTo: "hand" | "deck" = "hand",
): boolean {
    if (
        boardResistanceAgainst(view, targetPid, target, {
            op,
            scope,
            actorPid: me,
            sourceType: meta.sourceType,
            sourceColors: meta.sourceColors,
            ...(meta.sourceInst ? { sourceInstanceId: meta.sourceInst.instanceId } : {}),
        }) !== null
    ) {
        return false
    }
    if (op === "destroy" && hasDestroyImmunity(view, targetPid, target, meta.sourceType)) return false
    if (op === "bounce" && hasBounceImmunity(view, targetPid, target, meta.sourceType, bounceTo)) return false
    if (op === "exhaust" && isExhaustImmuneOnBoard(view, targetPid, target, meta.sourceType)) return false
    return true
}

function withinBudget(view: GameView, opp: PlayerId, target: CardInstance, budget: unknown): boolean {
    if (!budget || typeof budget !== "object") return true
    const b = budget as Record<string, any>
    if (typeof b.amount !== "number" || b.counter !== undefined || b.atLeast !== undefined) return true
    if (b.by === "bp") return effectiveBp(view, opp, target) <= b.amount
    if (b.by === "cost") return instBaseCost(target) <= b.amount
    return true
}

function isOpponentInterferenceNode(x: Record<string, any>): boolean {
    switch (x.type) {
        case "destroy":
            return x.side !== "own" && x.side !== "both" && !x.asCost && x.target !== "self"
        case "destroyBrave":
            return x.side !== "own"
        case "return":
        case "returnToBurst":
            return x.side !== "own" && x.target !== "self" && x.target !== "selfBrave" && x.target !== "ownBrave"
        case "exhaust":
        case "heavyExhaust":
            return x.side !== "own" && x.target !== "self"
        case "removeCores":
            return x.side !== "own"
        case "bpMinus":
            return true
        case "moveCards":
            return x.from === "field" && x.side === "opponent"
        case "removeOneOfAnyType":
            return true
        case "timedEffect": {
            if (x.side === "own") return false
            const contents = (x.content ?? []) as { type: string; amount?: number }[]
            const hasNegBp = contents.some((c) => c.type === "bp" && typeof c.amount === "number" && c.amount < 0)
            const hasDebuff = x.side === "opponent" && contents.some((c) => DEBUFF_TIMED.has(c.type))
            return hasNegBp || hasDebuff
        }
        default:
            return false
    }
}

function interferenceHasTarget(
    view: GameView,
    me: PlayerId,
    x: Record<string, any>,
    meta: SourceMeta,
    explicitTargetId?: string,
): boolean {
    const opp = opponentOf(me)
    const theirs = view.players[opp]
    const scope: "targeted" | "area" = x.all === true || x.allHosts === true ? "area" : "targeted"

    const checkExplicit = (pool: CardInstance[], op: "destroy" | "bounce" | "exhaust" | "coreRemove" | "other", extra: (t: CardInstance) => boolean, bounceTo: "hand" | "deck" = "hand"): boolean => {
        if (explicitTargetId === undefined) {
            return pool.some((t) => targetAllowed(view, me, opp, t, op, scope, meta, bounceTo) && extra(t))
        }
        const t = pool.find((c) => c.instanceId === explicitTargetId)
        return t !== undefined && targetAllowed(view, me, opp, t, op, "targeted", meta, bounceTo) && extra(t)
    }

    switch (x.type) {
        case "destroy": {
            if (x.nexus === "only") {
                const lvFilter = Array.isArray(x.levelFilter) ? (x.levelFilter as number[]) : null
                return checkExplicit(
                    theirs.field.nexuses,
                    "destroy",
                    (n) => !lvFilter || lvFilter.includes(currentLevel(n).level),
                )
            }
            return checkExplicit(
                battlers(theirs),
                "destroy",
                (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget),
            )
        }
        case "destroyBrave": {
            const hostKinds = Array.isArray(x.hostKinds) ? (x.hostKinds as ("spirit" | "ultimate")[]) : ["spirit"]
            for (const host of battlers(theirs)) {
                const hKind = getCard(host.cardId).type === "ultimate" ? "ultimate" : "spirit"
                if (!hostKinds.includes(hKind)) continue
                const braves = bravesOf(theirs, host)
                if (braves.length === 0) continue
                if (!targetAllowed(view, me, opp, host, "destroy", scope, meta)) continue
                if (braves.some((b) => matchesFilterSafe(view, me, opp, b, x.filter, meta.sourceInst))) return true
            }
            return false
        }
        case "return":
        case "returnToBurst": {
            const bounceTo = x.to === "deckTop" || x.to === "deckBottom" ? "deck" : "hand"
            if (x.target === "opponentBrave") {
                const hostKinds = Array.isArray(x.hostKinds) ? (x.hostKinds as ("spirit" | "ultimate")[]) : ["spirit"]
                return battlers(theirs).some((host) => {
                    const hKind = getCard(host.cardId).type === "ultimate" ? "ultimate" : "spirit"
                    return hostKinds.includes(hKind) && bravesOf(theirs, host).length > 0 && targetAllowed(view, me, opp, host, "bounce", scope, meta, bounceTo)
                })
            }
            if (x.nexus === "only") {
                return checkExplicit(theirs.field.nexuses, "bounce", () => true, bounceTo)
            }
            if (x.nexus === "also") {
                const okBattler = checkExplicit(
                    battlers(theirs),
                    "bounce",
                    (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget),
                    bounceTo,
                )
                return okBattler || checkExplicit(theirs.field.nexuses, "bounce", () => true, bounceTo)
            }
            return checkExplicit(
                battlers(theirs),
                "bounce",
                (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget),
                bounceTo,
            )
        }
        case "exhaust":
        case "heavyExhaust": {
            const canExhaust = (t: CardInstance): boolean => (x.type === "heavyExhaust" ? !t.heavyRested : !t.isRested)
            if (x.nexus === "only" || x.nexusOnly) {
                return checkExplicit(theirs.field.nexuses, "exhaust", canExhaust)
            }
            if (x.nexus === "also") {
                const okBattler = checkExplicit(
                    battlers(theirs),
                    "exhaust",
                    (s) => canExhaust(s) && matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget),
                )
                return okBattler || checkExplicit(theirs.field.nexuses, "exhaust", canExhaust)
            }
            return checkExplicit(
                battlers(theirs),
                "exhaust",
                (s) => canExhaust(s) && matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget),
            )
        }
        case "removeCores": {
            const fromList = Array.isArray(x.from) ? (x.from as string[]) : ["spirit"]
            const fieldZones = fromList.some((z) => z === "spirit" || z === "nexus" || z === "field")
            if (!fieldZones) {
                if (fromList.includes("reserve") && theirs.reserve > 0) return true
                if (fromList.includes("trash") && theirs.trashCores > 0) return true
                if (fromList.includes("life") && theirs.life > 0) return true
                return false
            }
            const minLeft = typeof x.leaveAtLeast === "number" ? x.leaveAtLeast : 0
            const hasRemovableNormalCore = (t: CardInstance): boolean => {
                const normalCores = Math.max(0, t.cores - (instanceHasSoulCore(view, t) ? 1 : 0))
                return normalCores > 0 && t.cores > minLeft
            }
            const okSpirit =
                (fromList.includes("spirit") || fromList.includes("field")) &&
                checkExplicit(
                    battlers(theirs),
                    "coreRemove",
                    (s) => hasRemovableNormalCore(s) && matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst),
                )
            const okNexus =
                (fromList.includes("nexus") || fromList.includes("field")) &&
                checkExplicit(theirs.field.nexuses, "coreRemove", (n) => hasRemovableNormalCore(n))
            return okSpirit || okNexus
        }
        case "bpMinus":
        case "moveCards":
            return checkExplicit(battlers(theirs), "other", (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst))
        case "removeOneOfAnyType": {
            const types = Array.isArray(x.types) ? (x.types as string[]) : ["spirit", "brave", "nexus"]
            if (types.includes("spirit") && checkExplicit(battlers(theirs), "destroy", () => true)) return true
            if (types.includes("nexus") && checkExplicit(theirs.field.nexuses, "destroy", () => true)) return true
            if (types.includes("brave")) {
                const hasCombined = battlers(theirs).some((h) => bravesOf(theirs, h).length > 0 && targetAllowed(view, me, opp, h, "destroy", scope, meta))
                const hasSpiritBrave = checkExplicit(battlers(theirs), "destroy", (s) => getCard(s.cardId).type === "brave")
                if (hasCombined || hasSpiritBrave) return true
            }
            return false
        }
        case "timedEffect": {
            if (x.nexus) return checkExplicit(theirs.field.nexuses, "other", () => true)
            return checkExplicit(battlers(theirs), "other", (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst))
        }
        default:
            return true
    }
}

export function isMutualHarmful(view: GameView, me: PlayerId, x: Record<string, any>, meta: SourceMeta): boolean {
    const opp = opponentOf(me)
    const theirs = view.players[opp]
    const mine = view.players[me]
    if (x.nexus === "only") {
        return theirs.field.nexuses.filter((n) => targetAllowed(view, me, opp, n, "destroy", "targeted", meta)).length === 0
    }
    const kwEx = x.keywordExclude
    const oppTargets = battlers(theirs).filter(
        (s) => (!kwEx || !spiritHasKeyword(view, opp, s, kwEx)) && targetAllowed(view, me, opp, s, "destroy", "targeted", meta),
    )
    if (oppTargets.length === 0) return true
    const ownTargets = battlers(mine).filter((s) => !kwEx || !spiritHasKeyword(view, me, s, kwEx))
    if (ownTargets.length === 0) return false
    const minOwnBp = Math.min(...ownTargets.map((s) => effectiveBp(view, me, s)))
    const maxOppBp = Math.max(...oppTargets.map((s) => effectiveBp(view, opp, s)))
    return minOwnBp >= maxOppBp + 2000
}

function attackerHasFollowUp(view: GameView, opp: PlayerId, attacker: CardInstance | undefined): boolean {
    if (!attacker) return false
    if (spiritHasKeyword(view, opp, attacker, "kyoshu")) return true
    const sources = [attacker, ...bravesOf(view.players[opp], attacker)]
    return sources.some((src) =>
        getCard(src.cardId).effects.some(
            (e) => e.kind === "triggered" && e.trigger === "onAttack" && anyNode(e.action, (n) => n.type === "refresh"),
        ),
    )
}

function isPureBpPlus(leaves: Record<string, any>[], bpPlus: number): boolean {
    if (bpPlus <= 0 || leaves.length === 0) return false
    return leaves.every((x) => {
        if (x.type === "designate") return true
        if (x.type !== "timedEffect" || x.side === "opponent") return false
        const contents = (x.content ?? []) as { type: string; amount?: number }[]
        return contents.length > 0 && contents.every((c) => c.type === "bp" && typeof c.amount === "number" && c.amount > 0)
    })
}

function isPureRefresh(leaves: Record<string, any>[]): boolean {
    return leaves.length > 0 && leaves.every((x) => x.type === "refresh" || x.type === "refreshOwnNexus")
}

// chooseActionMode を含むアクション列が、指定条件で1つでも有効なモード/効果を持つか
export function actionHasValidTargets(view: GameView, me: PlayerId, actions: EffectAction[], meta?: SourceMeta): boolean {
    const defaultMeta: SourceMeta = meta ?? { sourceType: "magic", sourceColors: [], sourceInst: undefined }
    const leaves = collectEffectiveLeaves(view, me, actions)
    const nonDesignate = leaves.filter((x) => x.type !== "designate")
    if (nonDesignate.length === 0) return true
    const hasMode = nonDesignate.some((x) => x.type === "chooseActionMode")
    if (hasMode) {
        return nonDesignate.some((x) => {
            if (x.type === "chooseActionMode" && Array.isArray(x.modes)) {
                return (x.modes as { actions: EffectAction[] }[]).some((m) => actionHasValidTargets(view, me, m.actions, defaultMeta))
            }
            return isOpponentInterferenceNode(x) ? interferenceHasTarget(view, me, x, defaultMeta) : true
        })
    }
    const interferences = nonDesignate.filter(isOpponentInterferenceNode)
    if (interferences.length === nonDesignate.length) {
        return interferences.some((x) => interferenceHasTarget(view, me, x, defaultMeta))
    }
    return true
}

function dropsFieldLevel(view: GameView, me: PlayerId, paySources: { instanceId: string; count: number }[]): boolean {
    const all = [...battlers(view.players[me]), ...view.players[me].field.nexuses]
    for (const ps of paySources) {
        const inst = all.find((i) => i.instanceId === ps.instanceId)
        if (!inst) continue
        const before = currentLevel(inst).level
        const after = currentLevel({ ...inst, cores: Math.max(0, inst.cores - ps.count) }).level
        if (after < before) return true
    }
    return false
}

export function isSmartWastedMove(view: GameView, me: PlayerId, move: AiMove): boolean {
    const info = resolveSpellInfo(view, me, move)
    if (!info) return false
    const { cardId, actions, hasMain, isCastMagic, targetInstanceId } = info
    const opp = opponentOf(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const trueTags = tagsOfAction(actions)
    const leaves = collectEffectiveLeaves(view, me, actions)
    const nonDesignate = leaves.filter((x) => x.type !== "designate")

    // 1. バトル外でのバトル限定効果
    if (!view.battle && trueTags.tags.length > 0 && trueTags.tags.every((t) => t === "battleOnly")) {
        return true
    }

    // 2. 自分のターンでの防御マジック温存
    if (isCastMagic && view.turnPlayer === me) {
        if (isStopFlash(cardId) || isGuardFlash(cardId)) return true
        const pureDefense =
            nonDesignate.length > 0 &&
            nonDesignate.every(
                (x) =>
                    x.type === "timedEffect" &&
                    x.duration !== "battle" &&
                    x.side !== "opponent" &&
                    Array.isArray(x.content) &&
                    x.content.length > 0 &&
                    x.content.every(
                        (c: Record<string, any>) => DEFENSIVE_TIMED.has(c.type) || c.type === "playerRule",
                    ),
            )
        if (pureDefense) return true
    }

    // 3. アタックステップ終了系のバトル中無駄撃ち防止
    if (view.battle) {
        const usesStop = (isCastMagic && isStopFlash(cardId)) || nonDesignate.some((x) => STOPS.has(x.type))
        const alreadyStopped = view.battle.usedMagicCardIds?.[me]?.some((id) => isStopFlash(id)) ?? false
        if (usesStop && alreadyStopped) return true
        const pureEndAttack =
            nonDesignate.length > 0 && nonDesignate.every((x) => x.type === "endAttackStepAfterBattle" || x.type === "endAttackStep")
        if (pureEndAttack) {
            if (view.turnPlayer === me) return true
            const attacker = battlers(theirs).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            const otherReady = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== view.battle!.attackerInstanceId).length
            if (otherReady === 0 && !attackerHasFollowUp(view, opp, attacker)) return true
        }
    }

    // 4. バトル中の純粋 BP+ の無駄撃ち防止
    if (view.battle && isPureBpPlus(leaves, trueTags.bpPlus)) {
        if (view.battle.blockerInstanceId === null) return true
        const iAttack = view.turnPlayer === me
        const mineId = iAttack ? view.battle.attackerInstanceId : view.battle.blockerInstanceId
        const theirsId = iAttack ? view.battle.blockerInstanceId : view.battle.attackerInstanceId
        if (targetInstanceId !== undefined && targetInstanceId !== mineId) return true
        const myBattler = battlers(mine).find((s) => s.instanceId === mineId)
        const oppBattler = battlers(theirs).find((s) => s.instanceId === theirsId)
        if (!myBattler || !oppBattler) return true
        const myBp = effectiveBp(view, me, myBattler)
        const oppBp = effectiveBp(view, opp, oppBattler)
        if (myBp > oppBp || myBp + trueTags.bpPlus < oppBp) return true
    }

    // 5. 回復効果の空撃ち防止
    if (isPureRefresh(nonDesignate)) {
        const hasRested = nonDesignate.some((x) => {
            if (x.type === "refreshOwnNexus") return mine.field.nexuses.some((n) => n.isRested)
            if (x.target === "self") return info.sourceInst?.isRested === true
            return battlers(mine).some((s) => s.isRested && matchesFilterSafe(view, me, me, s, x.filter, info.sourceInst))
        })
        if (!hasRested) return true
        if (view.turnPlayer !== me && view.battle && view.battle.blockerInstanceId !== null) {
            const attacker = battlers(theirs).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            const otherReady = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== view.battle!.attackerInstanceId).length
            if (otherReady === 0 && !attackerHasFollowUp(view, opp, attacker)) return true
        }
    }

    // 6. 除去・疲労・バウンス・コア除去・BPマイナスの有効対象不在チェック（耐性込み）
    if (targetInstanceId !== undefined && trueTags.tags.includes("removal")) {
        const found = findOnBoard(view, targetInstanceId)
        if (!found || found.owner === me) return true
    }
    if (nonDesignate.length > 0 && nonDesignate.every(isOpponentInterferenceNode)) {
        if (!nonDesignate.some((x) => interferenceHasTarget(view, me, x, info, targetInstanceId))) return true
    }
    if (nonDesignate.some((x) => x.type === "chooseActionMode")) {
        if (!actionHasValidTargets(view, me, actions, info)) return true
    }

    // 7. お互い破壊の自損防止
    const mutualNodes = nonDesignate.filter((x) => x.type === "mutualDestroyChoice" || (x.type === "destroy" && x.side === "both"))
    if (mutualNodes.length > 0 && mutualNodes.length === nonDesignate.length) {
        if (mutualNodes.every((x) => isMutualHarmful(view, me, x, info))) return true
    }

    // 8. フィールドマジック重複・山札切れ自滅・メインステップでのフラッシュ専用補助マジック抑止
    if (nonDesignate.some((x) => x.type === "placeSelfOnField")) {
        const name = getCard(cardId).name
        if ([...mine.field.magics, ...mine.field.nexuses].some((i) => i.cardId === cardId || getCard(i.cardId).name === name)) {
            return true
        }
    }
    const ownDrawLeaves = nonDesignate.filter(
        (x) => (x.type === "draw" && x.side !== "opponent") || (x.type === "revealOpen" && x.from !== "opponentDeck" && x.from !== "burst"),
    )
    if (ownDrawLeaves.length > 0) {
        let totalDraw = 0
        const handLen = mine.hand?.length ?? mine.handCount
        for (const x of ownDrawLeaves) {
            if (x.type === "draw" && typeof x.fillTo === "number") totalDraw += Math.max(0, x.fillTo - handLen)
            else totalDraw += typeof x.count === "number" ? x.count : 1
        }
        if (totalDraw > 0 && (mine.deckCount <= 2 || mine.deckCount <= totalDraw)) return true
    }
    if (isCastMagic && !view.battle && view.turnPlayer === me && !hasMain) {
        if (!trueTags.tags.includes("removal") && !trueTags.tags.includes("draw")) return true
        // メインステップで場のレベルを下げてまでフラッシュ専用除去を撃つのは、相手にブロッカーがいる等の必要時のみ
        const paySources = move.action.type === "castMagic" ? move.action.paySources : undefined
        if (
            paySources &&
            paySources.length > 0 &&
            dropsFieldLevel(view, me, paySources) &&
            !battlers(theirs).some((s) => !s.isRested)
        ) {
            return true
        }
    }

    return false
}

function bonusFlipsBattle(view: GameView, me: PlayerId, bonus: number): boolean {
    const battle = view.battle
    if (!battle || bonus <= 0) return false
    const iAttack = view.turnPlayer === me
    const mineId = iAttack ? battle.attackerInstanceId : battle.blockerInstanceId
    const theirsId = iAttack ? battle.blockerInstanceId : battle.attackerInstanceId
    const mine = battlers(view.players[me]).find((s) => s.instanceId === mineId)
    const theirs = battlers(view.players[opponentOf(me)]).find((s) => s.instanceId === theirsId)
    if (!mine || !theirs) return false
    const mineBp = effectiveBp(view, me, mine)
    const theirsBp = effectiveBp(view, opponentOf(me), theirs)
    return mineBp <= theirsBp && mineBp + bonus > theirsBp
}

// 真の実行タイミングのタグと耐性を考慮して点数を返す（マジック・起動能力・合体以外は null）
export function scoreSmartSpell(view: GameView, me: PlayerId, move: AiMove): number | null {
    if (move.action.type === "combineBrave") return 72
    const info = resolveSpellInfo(view, me, move)
    if (!info) return null
    const t: MoveTags = tagsOfAction(info.actions)
    const inBattle = !!view.battle
    const opp = opponentOf(me)
    const targetId = info.targetInstanceId

    if (t.tags.includes("removal")) {
        if (targetId !== undefined) {
            const found = findOnBoard(view, targetId)
            if (!found || found.owner === me || isTrashWaiting(found.inst)) return 5
            if (!targetAllowed(view, me, found.owner, found.inst, "other", "targeted", info)) return 5
            return 60 + Math.min(50, bpScore(view, found.owner, found.inst) * 5)
        }
        const validMaxBp = battlers(view.players[opp])
            .filter((s) => !isTrashWaiting(s) && targetAllowed(view, me, opp, s, "other", "targeted", info))
            .reduce((m, s) => Math.max(m, bpScore(view, opp, s)), 0)
        return 60 + Math.min(50, validMaxBp * 5)
    }
    if (t.tags.includes("battleOnly") || t.tags.includes("buffOwn")) {
        if (targetId !== undefined) {
            const found = findOnBoard(view, targetId)
            if (found && found.owner !== me) return 5
        }
        if (!inBattle) return 15
        if (t.bpPlus > 0 || t.tags.includes("buffOwn")) return bonusFlipsBattle(view, me, t.bpPlus) ? 120 : 30
        return view.turnPlayer !== me ? 90 : 15
    }
    if (t.tags.includes("draw")) return inBattle ? 45 : 50
    return inBattle ? 35 : 25
}
