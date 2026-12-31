// マジック・起動能力の無駄撃ち防止と真タイミング評価（GameView のみ参照）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { battlerFilterForCores } from "../../../shared/rules/targetFilter"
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
import { canBlock } from "../../../shared/block"
import {
    battleSides,
    battlers,
    boardResistanceAgainst,
    bravesOf,
    countSymbols,
    ownSymbolColorCount,
    currentLevel,
    effectiveBp,
    fieldCandidates,
    hasBounceImmunity,
    hasDestroyImmunity,
    hasTimedEffectDestroyImmunity,
    instBaseCost,
    instColors,
    instCostWithoutBraves,
    pierces,
    type Pierce,
    instanceHasSoulCore,
    instanceSymbolCount,
    removableCoresAt,
    isExhaustImmuneOnBoard,
    matchesTarget,
    refreshBlockedByRule,
    resolveSelfRelative,
    spiritHasKeyword,
} from "../../../shared/rules"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { anyNode, tagsOfAction, type MoveTags } from "./moveTags"
import { isGuardFlash, isStopFlash } from "./keepGuard"
import { bpScore } from "./evaluate"
import { canWinCombatAgainstBlockers, combatBp, computeGuaranteedDamage } from "./damageCalc"
import type { AiMove } from "./legalMoves"

export type SourceMeta = {
    sourceType: CardType
    sourceColors: Color[]
    sourceInst: CardInstance | undefined
    paidWithSoulCore?: boolean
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
    "sameFamilyAsLastDestroyed",
    "sameFamilyAsHitCard",
    "sameBpAsBattleLoser",
    "lowerBpThanBattleLoser",
    "costSameAsOwn",
    "sameCostAsSelf",
    "costNotSameAsSelf",
    "maxCostLastMagic",
    "maxCostAsSelf",
    "maxCostAsSelfIgnoringBraves",
    "lowerCostThanSelf",
    "sameIceWallColorAs",
    "sameHeavyArmorColorAs",
    "sameColorAsSelf",
    "maxLv1BpOfSelf",
    "sameCostAsLast",
    "sameCostAsAnyLast",
    "maxCostAsLast",
    "maxLv1BpOfLast",
    "sameFamilyAsLast",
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
    "maxCoresPer",
    "maxCostPerOwn",
    "sameCostAsLastTarget",
    "maxBpOfPaidDestination",
    "maxCostOfPaidSource",
    "paidDestination",
    "maxBpOfInstance",
    "maxLv1BpOfLastTarget",
    "maxBpAsLastTarget",
    "lastTarget",
    "eventTargets",
])

export function findOnBoard(view: GameView, instanceId: string): { inst: CardInstance; owner: PlayerId } | null {
    for (const pid of ["p1", "p2"] as const) {
        for (const inst of [...battlers(view.players[pid]), ...nexusInstances(view.players[pid])]) {
            if (inst.instanceId === instanceId) return { inst, owner: pid }
        }
    }
    return null
}

function moveUsesSoulCore(view: GameView, me: PlayerId, move: AiMove): boolean {
    if (move.action.type !== "castMagic") return false
    if (move.action.paySoulCoreFromReserve) return true
    if (move.action.paySources?.some((ps) => ps.includeSoulCore)) return true
    return view.players[me].soulCore?.zone === "reserve" && !move.action.paySources
}

function resolveSpellInfo(view: GameView, me: PlayerId, move: AiMove): SpellInfo | null {
    const mine = view.players[me]
    if (move.action.type === "castMagic") {
        const cardId = move.action.fromTrash ? mine.trashCards[move.action.handIndex] : move.action.fromTegamotoFaceDown ? mine.tegamotoFaceDown?.[move.action.handIndex] : move.action.fromTegamoto ? mine.tegamoto[move.action.handIndex] : mine.hand?.[move.action.handIndex]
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
            paidWithSoulCore: moveUsesSoulCore(view, me, move),
        }
    }
    if (move.action.type === "activateAbility") {
        const { instanceId, effectId } = move.action
        const inst = [...battlers(mine), ...nexusInstances(mine), ...mine.field.combinedBraves].find(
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

// 意図的な部分判定（#1523 表C-3）：AI の近似。数軸だけ見て残りは true（成立扱い）にする。
// 本判定（ifCondMet 等）とは結果が違うので寄せない
function evalSimpleCond(view: GameView, me: PlayerId, cond: unknown, meta?: SourceMeta): boolean | "dependsLast" {
    if (!cond || typeof cond !== "object") return true
    const c = cond as Record<string, any>
    if (
        c.last !== undefined ||
        c.lastMoved !== undefined ||
        c.lastDestroyed !== undefined ||
        c.lastBuffed !== undefined ||
        c.lastTargetMatches !== undefined ||
        c.lastCores !== undefined ||
        c.lastTargetCount !== undefined ||
        c.lastDestroyedCount !== undefined
    ) {
        return "dependsLast"
    }
    if (typeof c.paidWithSoulCore === "boolean" && meta?.paidWithSoulCore !== undefined) {
        return meta.paidWithSoulCore === c.paidWithSoulCore
    }
    if (c.turn === "opponent") return view.turnPlayer !== me
    if (c.turn === "own") return view.turnPlayer === me
    if (c.ownTurn === true) return view.turnPlayer === me
    if (c.ownBurstSet === true) return view.players[me].burstSet
    if (c.count && typeof c.count === "object" && typeof c.count.ownColorSymbols === "string" && typeof c.atLeast === "number") {
        return countSymbols(view.players[me], [c.count.ownColorSymbols as Color]) >= c.atLeast
    }
    if (c.count === "ownSymbolColors" && typeof c.atLeast === "number") {
        return ownSymbolColorCount(view.players[me]) >= c.atLeast
    }
    return true
}

function collectEffectiveLeaves(
    view: GameView,
    me: PlayerId,
    actions: EffectAction[],
    meta?: SourceMeta,
    out: Record<string, any>[] = [],
): Record<string, any>[] {
    for (const a of actions) {
        const x = a as Record<string, any>
        if (x.type === "sequence" || x.type === "simultaneous") {
            if (Array.isArray(x.actions)) collectEffectiveLeaves(view, me, x.actions, meta, out)
        } else if (x.type === "if") {
            const cond = evalSimpleCond(view, me, x.cond, meta)
            if (cond === true) collectEffectiveLeaves(view, me, [x.then], meta, out)
            else if (cond === false && x.else) collectEffectiveLeaves(view, me, [x.else], meta, out)
        } else if (x.type === "pay") {
            collectEffectiveLeaves(view, me, [x.then], meta, out)
        } else if (x.type === "forEach" || x.type === "repeat") {
            if (x.action) collectEffectiveLeaves(view, me, [x.action], meta, out)
            if (Array.isArray(x.actions)) collectEffectiveLeaves(view, me, x.actions, meta, out)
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
    if ((f.maxCostAsSelf || f.maxCostAsSelfIgnoringBraves || f.sameCostAsSelf || f.costNotSameAsSelf || f.maxLevelAsSelf || f.lowerBpThanSelf || f.excludeSelf) && !selfInst) {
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
    pierce: Pierce | null = null,
): boolean {
    if (isTrashWaiting(target)) return false
    if (
        boardResistanceAgainst(view, targetPid, target, {
            op,
            scope,
            actorPid: me,
            sourceType: meta.sourceType,
            sourceColors: meta.sourceColors,
            ...(meta.sourceInst ? { sourceInstanceId: meta.sourceInst.instanceId } : {}),
            ...(pierce !== null ? { pierce } : {}),
        }) !== null
    ) {
        return false
    }
    if (op === "destroy" && !pierces(pierce, null) && (hasDestroyImmunity(view, targetPid, target, meta.sourceType, me) || hasTimedEffectDestroyImmunity(view, targetPid, target, me))) return false
    if (op === "bounce" && !pierces(pierce, null) && hasBounceImmunity(view, targetPid, target, meta.sourceType, bounceTo)) return false
    if (op === "exhaust" && !pierces(pierce, null) && isExhaustImmuneOnBoard(view, targetPid, target, meta.sourceType)) return false
    return true
}

function withinBudget(view: GameView, opp: PlayerId, target: CardInstance, budget: unknown, ignoreBraveCost = false): boolean {
    if (!budget || typeof budget !== "object") return true
    const b = budget as Record<string, any>
    if (typeof b.amount !== "number" || b.counter !== undefined || b.atLeast !== undefined) return true
    if (b.by === "bp") return effectiveBp(view, opp, target) <= b.amount
    if (b.by === "bpIgnoringBraves") return effectiveBp(view, opp, target, { ignoreBraveBp: true }) <= b.amount
    if (b.by === "cost") return (ignoreBraveCost ? instCostWithoutBraves(target) : instBaseCost(target)) <= b.amount
    if (b.by === "costIgnoringBraves") return instCostWithoutBraves(target) <= b.amount
    if (b.by === "symbols") return instanceSymbolCount(target) <= b.amount
    return true
}

function hasBraveCostZeroModifier(leaves: Record<string, any>[]): boolean {
    return leaves.some(
        (x) =>
            x.type === "timedEffect" &&
            x.side === "opponent" &&
            Array.isArray(x.content) &&
            x.content.some((c: Record<string, any>) => c.type === "braveCostAs" && c.value === 0),
    )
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
        case "discard":
            return x.from === "burst" && x.side === "opponent"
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

// 相手干渉葉に対する有効対象群を返す（kinds 省略時はスピリットのみが対象になるルールを fieldCandidates で厳密に再現）
function matchingOpponentTargets(
    view: GameView,
    me: PlayerId,
    x: Record<string, any>,
    meta: SourceMeta,
    explicitTargetId?: string,
    ignoreBraveCost = false,
): CardInstance[] {
    const opp = opponentOf(me)
    const theirs = view.players[opp]
    const scope: "targeted" | "area" = x.all === true || x.allHosts === true ? "area" : "targeted"
    const filterOf = (raw: unknown) => raw as { kinds?: ("spirit" | "ultimate")[] } | undefined

    const pickFrom = (
        pool: CardInstance[],
        op: "destroy" | "bounce" | "exhaust" | "coreRemove" | "other",
        extra: (t: CardInstance) => boolean,
        bounceTo: "hand" | "deck" = "hand",
        pierce: Pierce | null = null,
    ): CardInstance[] => {
        if (explicitTargetId !== undefined) {
            const t = pool.find((c) => c.instanceId === explicitTargetId)
            return t && targetAllowed(view, me, opp, t, op, "targeted", meta, bounceTo, pierce) && extra(t) ? [t] : []
        }
        return pool.filter((t) => targetAllowed(view, me, opp, t, op, scope, meta, bounceTo, pierce) && extra(t))
    }

    switch (x.type) {
        case "destroy": {
            if (x.nexus === "only") {
                const lvFilter = Array.isArray(x.levelFilter) ? (x.levelFilter as number[]) : null
                return pickFrom(theirs.field.nexuses, "destroy", (n) => !lvFilter || lvFilter.includes(currentLevel(n).level))
            }
            return pickFrom(
                fieldCandidates(theirs, filterOf(x.filter)),
                "destroy",
                (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget, ignoreBraveCost),
                "hand",
                (x.pierce as Pierce | undefined) ?? null,
            )
        }
        case "destroyBrave": {
            const hostKinds: ("spirit" | "ultimate")[] = Array.isArray(x.hostKinds) ? (x.hostKinds as ("spirit" | "ultimate")[]) : ["spirit"]
            const out: CardInstance[] = []
            for (const host of fieldCandidates(theirs, { kinds: hostKinds })) {
                const braves = bravesOf(theirs, host)
                if (braves.length === 0) continue
                if (!targetAllowed(view, me, opp, host, "destroy", scope, meta)) continue
                if (braves.some((b) => matchesFilterSafe(view, me, opp, b, x.filter, meta.sourceInst))) out.push(host)
            }
            return out
        }
        case "return":
        case "returnToBurst": {
            const bounceTo = x.to === "deckTop" || x.to === "deckBottom" ? "deck" : "hand"
            const returnPierce = (x.pierce as Pierce | null | undefined) ?? null
            if (x.target === "opponentBrave") {
                const rawKinds = Array.isArray(x.hostKinds) ? (x.hostKinds as ("spirit" | "ultimate" | "grandwalker")[]) : ["spirit" as const]
                const unitKinds = rawKinds.filter((k): k is "spirit" | "ultimate" => k === "spirit" || k === "ultimate")
                const hosts = [
                    ...(unitKinds.length > 0 ? fieldCandidates(theirs, { kinds: unitKinds }) : []),
                    ...(rawKinds.includes("grandwalker") ? theirs.field.grandwalkers : []),
                ]
                return hosts.filter(
                    (host) => bravesOf(theirs, host).length > 0 && targetAllowed(view, me, opp, host, "bounce", scope, meta, bounceTo, returnPierce),
                )
            }
            if (x.nexus === "only") {
                return pickFrom(theirs.field.nexuses, "bounce", () => true, bounceTo, returnPierce)
            }
            const units = pickFrom(
                fieldCandidates(theirs, filterOf(x.filter)),
                "bounce",
                (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget, ignoreBraveCost),
                bounceTo,
                returnPierce,
            )
            if (x.nexus === "also") {
                return [...units, ...pickFrom(theirs.field.nexuses, "bounce", () => true, bounceTo, returnPierce)]
            }
            return units
        }
        case "exhaust":
        case "heavyExhaust": {
            const canExhaust = (t: CardInstance): boolean => (x.type === "heavyExhaust" ? !t.heavyRested : !t.isRested)
            const exhaustPierce = (x.pierce as Pierce | null | undefined) ?? null
            if (x.nexus === "only" || x.nexusOnly) {
                return pickFrom(theirs.field.nexuses, "exhaust", canExhaust, "hand", exhaustPierce)
            }
            const units = pickFrom(
                fieldCandidates(theirs, filterOf(x.filter)),
                "exhaust",
                (s) => canExhaust(s) && matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst) && withinBudget(view, opp, s, x.budget, ignoreBraveCost),
                "hand",
                exhaustPierce,
            )
            if (x.alsoGrandwalkers) {
                return [...units, ...pickFrom(theirs.field.grandwalkers, "exhaust", canExhaust, "hand", exhaustPierce)]
            }
            if (x.nexus === "also") {
                return [...units, ...pickFrom(theirs.field.nexuses, "exhaust", canExhaust, "hand", exhaustPierce)]
            }
            return units
        }
        case "removeCores": {
            const fromList = Array.isArray(x.from) ? (x.from as string[]) : ["spirit"]
            const minLeft = typeof x.leaveAtLeast === "number" ? x.leaveAtLeast : 0
            const to = (x.to ?? "reserve") as "reserve" | "trash" | "void" | "life"
            const hasRemovableCore = (t: CardInstance): boolean =>
                removableCoresAt(view, opp, { kind: "instance", inst: t }, to) > 0 && t.cores > minLeft
            const out: CardInstance[] = []
            if (fromList.includes("spirit") || fromList.includes("field")) {
                const coreFilter = battlerFilterForCores(fromList, (x.filter ?? {}) as ResolvedTargetFilter)
                out.push(
                    ...pickFrom(
                        fieldCandidates(theirs, coreFilter),
                        "coreRemove",
                        (s) => hasRemovableCore(s) && matchesFilterSafe(view, me, opp, s, coreFilter, meta.sourceInst),
                    ),
                )
            }
            if (fromList.includes("nexus") || fromList.includes("field")) {
                out.push(...pickFrom(theirs.field.nexuses, "coreRemove", hasRemovableCore))
            }
            return out
        }
        case "bpMinus":
        case "moveCards":
            return pickFrom(
                fieldCandidates(theirs, filterOf(x.filter)),
                "other",
                (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst),
            )
        case "removeOneOfAnyType": {
            const types = Array.isArray(x.types) ? (x.types as string[]) : ["spirit", "brave", "nexus"]
            const out: CardInstance[] = []
            const kinds: ("spirit" | "ultimate")[] = [
                ...(types.includes("spirit") ? (["spirit"] as const) : []),
                ...(types.includes("ultimate") ? (["ultimate"] as const) : []),
            ]
            if (kinds.length > 0) out.push(...pickFrom(fieldCandidates(theirs, { kinds }), "destroy", () => true))
            if (types.includes("nexus")) out.push(...pickFrom(theirs.field.nexuses, "destroy", () => true))
            if (types.includes("brave") || types.includes("combinedBrave")) {
                for (const h of battlers(theirs)) {
                    if (bravesOf(theirs, h).length > 0 && targetAllowed(view, me, opp, h, "destroy", scope, meta)) out.push(h)
                }
                if (types.includes("brave")) {
                    out.push(...pickFrom(theirs.field.spirits, "destroy", (s) => getCard(s.cardId).type === "brave"))
                }
            }
            return out
        }
        case "timedEffect": {
            if (x.nexus) return pickFrom(theirs.field.nexuses, "other", () => true)
            return pickFrom(
                fieldCandidates(theirs, filterOf(x.filter)),
                "other",
                (s) => matchesFilterSafe(view, me, opp, s, x.filter, meta.sourceInst),
            )
        }
        default:
            return []
    }
}

function interferenceHasTarget(
    view: GameView,
    me: PlayerId,
    x: Record<string, any>,
    meta: SourceMeta,
    explicitTargetId?: string,
    ignoreBraveCost = false,
): boolean {
    const opp = opponentOf(me)
    const theirs = view.players[opp]
    if (x.type === "discard" && x.from === "burst" && x.side === "opponent") {
        return theirs.burstSet
    }
    if (x.type === "removeCores") {
        const fromList = Array.isArray(x.from) ? (x.from as string[]) : ["spirit"]
        const fieldZones = fromList.some((z) => z === "spirit" || z === "nexus" || z === "field")
        if (!fieldZones) {
            if (fromList.includes("reserve") && theirs.reserve > 0) return true
            if (fromList.includes("trash") && theirs.trashCores > 0) return true
            if (fromList.includes("life") && theirs.life > 0) return true
            return false
        }
    }
    return matchingOpponentTargets(view, me, x, meta, explicitTargetId, ignoreBraveCost).length > 0
}

export function isMutualHarmful(view: GameView, me: PlayerId, x: Record<string, any>, meta: SourceMeta): boolean {
    const opp = opponentOf(me)
    const theirs = view.players[opp]
    const mine = view.players[me]
    if (x.nexus === "only") {
        return theirs.field.nexuses.filter((n) => targetAllowed(view, me, opp, n, "destroy", "targeted", meta)).length === 0
    }
    const kwEx = x.keywordExclude
    const oppTargets = fieldCandidates(theirs, x.filter).filter(
        (s) => (!kwEx || !spiritHasKeyword(view, opp, s, kwEx)) && targetAllowed(view, me, opp, s, "destroy", "targeted", meta),
    )
    if (oppTargets.length === 0) return true
    const ownTargets = fieldCandidates(mine, x.filter).filter((s) => !kwEx || !spiritHasKeyword(view, me, s, kwEx))
    if (ownTargets.length === 0) return false
    const minOwnBp = Math.min(...ownTargets.map((s) => effectiveBp(view, me, s)))
    const maxOppBp = Math.max(...oppTargets.map((s) => effectiveBp(view, opp, s)))
    return minOwnBp >= maxOppBp + 2000
}

function attackerHasFollowUp(view: GameView, opp: PlayerId, attacker: CardInstance | undefined): boolean {
    if (!attacker) return false
    if (!attacker.isRested) return true
    if (spiritHasKeyword(view, opp, attacker, "kyoshu") && view.players[opp].field.nexuses.some((n) => !n.isRested)) return true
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

function isRefreshNode(x: Record<string, any>): boolean {
    return x.type === "refresh" || x.type === "refreshOwnNexus" || x.type === "refreshGrandwalkers"
}

function isPureRefresh(leaves: Record<string, any>[]): boolean {
    return leaves.length > 0 && leaves.every(isRefreshNode)
}

function matchingOwnRestedForRefresh(
    view: GameView,
    me: PlayerId,
    x: Record<string, any>,
    meta: SourceMeta,
    bpPlus = 0,
): CardInstance[] {
    const mine = view.players[me]
    if (x.type === "refreshOwnNexus") {
        const colors = Array.isArray(x.colors) ? (x.colors as Color[]) : undefined
        return mine.field.nexuses.filter((n) => n.isRested && !isTrashWaiting(n) && (colors === undefined || colors.some((c) => instColors(n).includes(c))))
    }
    if (x.target === "self") {
        const s = meta.sourceInst
        if (!s || !s.isRested || isTrashWaiting(s)) return []
        if (refreshBlockedByRule(view, me, s, { by: "effect", sourceType: meta.sourceType })) return []
        return [s]
    }
    if (x.filter && typeof x.filter === "object" && (x.filter as Record<string, any>).lastBpBuffTarget) {
        const minBp = typeof (x.filter as Record<string, any>).minBp === "number" ? ((x.filter as Record<string, any>).minBp as number) : 0
        return fieldCandidates(mine, x.filter).filter(
            (s) =>
                s.isRested &&
                !isTrashWaiting(s) &&
                !refreshBlockedByRule(view, me, s, { by: "effect", sourceType: meta.sourceType }) &&
                effectiveBp(view, me, s) + bpPlus >= minBp,
        )
    }
    return fieldCandidates(mine, x.filter).filter(
        (s) =>
            s.isRested &&
            !isTrashWaiting(s) &&
            !refreshBlockedByRule(view, me, s, { by: "effect", sourceType: meta.sourceType }) &&
            matchesFilterSafe(view, me, me, s, x.filter, meta.sourceInst),
    )
}

function sequenceLocksRefreshedAttack(leaves: Record<string, any>[]): boolean {
    return leaves.some(
        (x) =>
            x.type === "timedEffect" &&
            (x.target === "lastTargets" || x.side === "own") &&
            Array.isArray(x.content) &&
            x.content.some((c: Record<string, any>) => c.type === "cantAttack"),
    )
}

// 疲労効果がただ対象に触るだけでなく、現在のステップ・攻防・ライフに対して実質的な戦術意味を持つか
function isExhaustTacticallyUseful(
    view: GameView,
    me: PlayerId,
    x: Record<string, any>,
    meta: SourceMeta,
    explicitTargetId: string | undefined,
    hasRefreshInSpell: boolean,
    isFlashOnlyMagic: boolean,
    ignoreBraveCost = false,
): boolean {
    const targets = matchingOpponentTargets(view, me, x, meta, explicitTargetId, ignoreBraveCost)
    if (targets.length === 0) return false

    const opp = opponentOf(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const isHeavyLock = x.type === "heavyExhaust"

    // フラッシュ専用の疲労マジックをメインステップで先撃ちしない（アタック宣言後フラッシュまたは相手ターンまで温存）
    if (!view.battle) {
        return !isFlashOnlyMagic
    }

    const alreadyStopped = view.battle.usedMagicCardIds?.[me]?.some((id) => isStopFlash(id)) ?? false

    if (view.turnPlayer === me) {
        if (isHeavyLock) return true
        const curAttacker = battlers(mine).find((s) => s.instanceId === view.battle!.attackerInstanceId)
        const otherReadyMyAttackers = battlers(mine).filter(
            (s) => !s.isRested && s.instanceId !== view.battle!.attackerInstanceId && instanceSymbolCount(s) > 0,
        )
        const hasFollowUp =
            otherReadyMyAttackers.length > 0 || hasRefreshInSpell || attackerHasFollowUp(view, me, curAttacker)
        if (view.battle.blockerInstanceId !== null && !hasFollowUp) {
            return false
        }
        const relevantAttackers = [
            ...(view.battle.blockerInstanceId === null && curAttacker ? [curAttacker] : []),
            ...otherReadyMyAttackers,
            ...(hasRefreshInSpell && curAttacker ? [curAttacker] : []),
        ]
        if (relevantAttackers.length === 0) return false

        const blockingTargets = targets.filter((b) =>
            relevantAttackers.some((a) => canBlock(view, opp, b, me, a) === null),
        )
        if (blockingTargets.length === 0) return false

        // 相手ブロッカーがこちらを返り討ちにできず、かつ疲労させても今ターンの貫通打点が1点も増えない（残余ブロッカー数 >= こちらの攻撃回数）場面では無駄撃ちしない
        const maxExhaustCount = x.all === true || x.count === "any" ? blockingTargets.length : typeof x.count === "number" ? x.count : 1
        const allValidBlockers = battlers(theirs).filter((b) =>
            relevantAttackers.some((a) => canBlock(view, opp, b, me, a) === null),
        )
        const threatensOurAttacker = blockingTargets.some((b) =>
            relevantAttackers.some((a) => combatBp(view, opp, b, "blocker") >= combatBp(view, me, a, "attacker")),
        )
        if (!threatensOurAttacker && !hasRefreshInSpell && allValidBlockers.length - maxExhaustCount >= relevantAttackers.length) {
            return false
        }
        return true
    }

    // 相手ターンのバトル中
    if (alreadyStopped && !isHeavyLock) return false
    if (x.nexus === "only" || x.nexusOnly) return true

    const activeAttackers = targets.filter(
        (u) => !u.isRested && (instanceSymbolCount(u) > 0 || spiritHasKeyword(view, opp, u, "funsai")),
    )
    if (activeAttackers.length === 0) return isHeavyLock

    // 自分のライフに余裕があり、かつ残りの相手未疲労個体を全て一方的に返り討ちにできる盤面では温存する
    if (!isHeavyLock && mine.life >= 4) {
        const myFreeBlockers = battlers(mine).filter(
            (b) => !b.isRested && b.instanceId !== view.battle!.blockerInstanceId,
        )
        const needSlots = activeAttackers.length + (view.battle.blockerInstanceId === null ? 1 : 0)
        if (
            myFreeBlockers.length >= needSlots &&
            activeAttackers.every(
                (a) =>
                    instanceSymbolCount(a) <= 1 &&
                    myFreeBlockers.every((b) => canBlock(view, me, b, opp, a) === null && combatBp(view, me, b, "blocker") > combatBp(view, opp, a, "attacker")),
            )
        ) {
            return false
        }
    }
    return true
}

function bpMinusAmountOf(x: Record<string, any>): number | null {
    if (x.type === "bpMinus") {
        return typeof x.amount === "number" && x.amountCounter === undefined ? x.amount : null
    }
    if (x.type === "timedEffect" && Array.isArray(x.content)) {
        const bpc = (x.content as { type: string; amount?: number; amountCounter?: unknown }[]).find(
            (c) => c.type === "bp" && typeof c.amount === "number" && c.amount < 0,
        )
        if (bpc && bpc.amountCounter === undefined && typeof bpc.amount === "number") return -bpc.amount
    }
    return null
}

function isBpMinusTacticallyUseful(
    view: GameView,
    me: PlayerId,
    x: Record<string, any>,
    meta: SourceMeta,
    explicitTargetId: string | undefined,
    isFlashOnlyMagic: boolean,
): boolean {
    const targets = matchingOpponentTargets(view, me, x, meta, explicitTargetId)
    if (targets.length === 0) return false
    const amount = bpMinusAmountOf(x)
    if (amount === null) return true

    const opp = opponentOf(me)
    const mine = view.players[me]
    const reachesZero = targets.some((t) => effectiveBp(view, opp, t) <= amount)
    if (reachesZero) return true

    // メインステップでBP0に届かないフラッシュ専用のBP-は先撃ちせずバトル中まで温存する
    if (!view.battle) {
        return !isFlashOnlyMagic
    }

    // ブロック後のバトルで既にこちらが一方的にBP勝ちしており、かつ後続の攻防も無いならBP-を重ねない
    if (view.battle.blockerInstanceId !== null) {
        const iAttack = view.turnPlayer === me
        const myId = iAttack ? view.battle.attackerInstanceId : view.battle.blockerInstanceId
        const oppId = iAttack ? view.battle.blockerInstanceId : view.battle.attackerInstanceId
        const myBattler = battlers(mine).find((s) => s.instanceId === myId)
        const oppBattler = battlers(view.players[opp]).find((s) => s.instanceId === oppId)
        if (myBattler && oppBattler && effectiveBp(view, me, myBattler) > effectiveBp(view, opp, oppBattler)) {
            const otherOppReady = battlers(view.players[opp]).filter((s) => !s.isRested && s.instanceId !== oppId).length
            const otherMyReady = battlers(mine).filter((s) => !s.isRested && s.instanceId !== myId).length
            if (iAttack ? otherMyReady === 0 : otherOppReady === 0) return false
        }
    }
    return true
}

function isAuxiliarySetupLeaf(x: Record<string, any>, cardId?: string): boolean {
    if (x.type === "designate") return true
    if (x.type === "lendSelfThisTurn" || x.type === "lendSelfThisBattle") {
        if (!cardId) return false
        const lent = getCard(cardId).effects.filter((e) => (e as { lentOnly?: boolean }).lentOnly)
        // BP0到達誘発などの派生補助のみを持つ lendSelfThisTurn は単独では何も起こさない
        return (
            lent.length > 0 &&
            lent.every((e) => e.kind === "fieldEvent" && e.event === "opponentSpiritBpReachedZero")
        )
    }
    if (x.type === "timedEffect" && Array.isArray(x.content)) {
        return x.content.every(
            (c: Record<string, any>) => c.type === "braveCostAs" || (c.type === "color" && x.side === "own"),
        )
    }
    return false
}

function isDiscardAllHandOverdraw(view: GameView, me: PlayerId, actions: EffectAction[], subtractSelfCard: boolean): boolean {
    let discardsAllOwnHand = false
    let drawTotal = 0
    const opp = opponentOf(me)
    const oppHand = view.players[opp].handCount ?? view.players[opp].hand?.length ?? 0
    anyNode(actions, (x) => {
        if (x.type === "pay" && x.cost?.type === "discard" && x.cost.from === "hand" && x.cost.side === "own" && x.cost.count === "all") {
            discardsAllOwnHand = true
        }
        if (x.type === "draw" && x.side !== "opponent") {
            if (typeof x.count === "number") drawTotal += x.count
            else if (x.countCounter === "opponentHand") drawTotal += oppHand
        }
        return false
    })
    if (!discardsAllOwnHand || drawTotal <= 0) return false
    const currentHand = (view.players[me].hand?.length ?? view.players[me].handCount) - (subtractSelfCard ? 1 : 0)
    return currentHand <= 0 || currentHand >= drawTotal
}

function refreshAloneCreatesLethalOrSavesLife(
    view: GameView,
    me: PlayerId,
    restedTargets: CardInstance[],
    locksAttack: boolean,
): boolean {
    if (restedTargets.length === 0 || !view.battle) return false
    const opp = opponentOf(me)
    const mine = view.players[me]
    const theirs = view.players[opp]

    if (view.turnPlayer === me) {
        if (locksAttack) return false
        const curAttacker = battlers(mine).find((s) => s.instanceId === view.battle!.attackerInstanceId)
        const curBlockers = curAttacker
            ? battlers(theirs).filter((b) => canBlock(view, opp, b, me, curAttacker) === null)
            : []
        const curPendingDmg =
            view.battle.blockerInstanceId === null && curAttacker && curBlockers.length === 0 && curAttacker.lifeDamageNegatedFor !== opp
                ? instanceSymbolCount(curAttacker)
                : 0
        const bestRefreshed = [...restedTargets].sort((a, b) => instanceSymbolCount(b) - instanceSymbolCount(a))[0]!
        const otherReady = battlers(mine).filter((s) => !s.isRested && s.instanceId !== view.battle!.attackerInstanceId)
        const afterDmg = computeGuaranteedDamage(view, me, [...otherReady, bestRefreshed], opp, battlers(theirs))
        return curPendingDmg + afterDmg.guaranteedDamage >= theirs.life || afterDmg.millLethal
    }

    if (view.battle.blockerInstanceId !== null) return false
    const { attackerPid } = battleSides(view)
    const atk = battlers(view.players[attackerPid]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
    if (!atk) return false
    const atkBp = effectiveBp(view, attackerPid, atk)
    const hasReadyWinning = battlers(mine).some(
        (b) => !b.isRested && canBlock(view, me, b, attackerPid, atk) === null && combatBp(view, me, b, "blocker") > atkBp,
    )
    if (hasReadyWinning) return false
    const canRefreshWinner = restedTargets.some(
        (b) => canBlock(view, me, b, attackerPid, atk) === null && combatBp(view, me, b, "blocker") > atkBp,
    )
    if (canRefreshWinner && (instanceSymbolCount(atk) >= 2 || mine.life <= 3 || getCard(atk.cardId).cost >= 5)) {
        return true
    }
    const atkDmg = atk.lifeDamageNegatedFor === me ? 0 : instanceSymbolCount(atk)
    const remLife = mine.life - atkDmg
    const restOpp = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== atk.instanceId)
    const restDmg = computeGuaranteedDamage(view, opp, restOpp, me, battlers(mine))
    return remLife <= restDmg.guaranteedDamage && restedTargets.some((b) => canBlock(view, me, b, attackerPid, atk) === null)
}

// 単一モードまたはバースト thenPay のアクション列が現局面で空振り・無駄撃ちになるかを判定する
export function isActionWastedInContext(
    view: GameView,
    me: PlayerId,
    actions: EffectAction[],
    meta?: SourceMeta,
    isFlashOnlyMagic = true,
    explicitTargetId?: string,
    cardId?: string,
): boolean {
    const defaultMeta: SourceMeta = meta ?? { sourceType: "magic", sourceColors: [], sourceInst: undefined }
    const opp = opponentOf(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const trueTags = tagsOfAction(actions)
    const leaves = collectEffectiveLeaves(view, me, actions, defaultMeta)
    const nonDesignate = leaves.filter((x) => x.type !== "designate")
    if (nonDesignate.length === 0) return false

    if (!view.battle && trueTags.tags.length > 0 && trueTags.tags.every((t) => t === "battleOnly")) {
        return true
    }

    if (view.turnPlayer === me) {
        const pureDefense = nonDesignate.every(
            (x) =>
                STOPS.has(x.type) ||
                x.type === "negateLifeDamageFromTarget" ||
                (x.type === "timedEffect" &&
                    x.duration !== "battle" &&
                    x.side !== "opponent" &&
                    Array.isArray(x.content) &&
                    x.content.length > 0 &&
                    x.content.every((c: Record<string, any>) => DEFENSIVE_TIMED.has(c.type) || c.type === "playerRule")),
        )
        if (pureDefense) return true
    }

    if (view.battle) {
        const { attackerPid } = battleSides(view)
        const alreadyStopped = view.battle.usedMagicCardIds?.[me]?.some((id) => isStopFlash(id)) ?? false
        const pureEndAttack = nonDesignate.every((x) => x.type === "endAttackStepAfterBattle" || x.type === "endAttackStep")
        if (pureEndAttack) {
            if (view.turnPlayer === me || alreadyStopped) return true
            const attacker = battlers(view.players[attackerPid]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            const otherReady = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== view.battle!.attackerInstanceId).length
            if (otherReady === 0 && !attackerHasFollowUp(view, attackerPid, attacker)) return true
        }
    }

    if (isPureBpPlus(leaves, trueTags.bpPlus)) {
        if (!view.battle || view.battle.blockerInstanceId === null) return true
        const { attackerPid, defenderPid } = battleSides(view)
        if (attackerPid === defenderPid) return true
        const iAttack = attackerPid === me
        const mineId = iAttack ? view.battle.attackerInstanceId : view.battle.blockerInstanceId
        const theirsId = iAttack ? view.battle.blockerInstanceId : view.battle.attackerInstanceId
        const theirsPid = iAttack ? (view.battle.blockerPid ?? defenderPid) : attackerPid
        if (explicitTargetId !== undefined && explicitTargetId !== mineId) return true
        const myBattler = battlers(mine).find((s) => s.instanceId === mineId)
        const oppBattler = battlers(view.players[theirsPid]).find((s) => s.instanceId === theirsId)
        if (!myBattler || !oppBattler) return true
        const myBp = effectiveBp(view, me, myBattler)
        const oppBp = effectiveBp(view, theirsPid, oppBattler)
        return myBp > oppBp || myBp + trueTags.bpPlus < oppBp
    }

    const coreLeaves = nonDesignate.filter((x) => !isAuxiliarySetupLeaf(x, cardId))
    if (coreLeaves.length === 0) return false
    const ignoreBraveCost = hasBraveCostZeroModifier(nonDesignate)

    if (coreLeaves.some((x) => x.type === "chooseActionMode")) {
        return coreLeaves.every((x) => {
            if (x.type === "chooseActionMode" && Array.isArray(x.modes)) {
                return (x.modes as { actions: EffectAction[] }[]).every((m) =>
                    isActionWastedInContext(view, me, m.actions, defaultMeta, isFlashOnlyMagic, explicitTargetId, cardId),
                )
            }
            return isActionWastedInContext(view, me, [x as EffectAction], defaultMeta, isFlashOnlyMagic, explicitTargetId, cardId)
        })
    }

    const refreshLeaves = coreLeaves.filter(isRefreshNode)
    const interfereLeaves = coreLeaves.filter(isOpponentInterferenceNode)
    const locksAttack = sequenceLocksRefreshedAttack(nonDesignate)

    const evalInterfere = (x: Record<string, any>, hasRefresh: boolean): boolean => {
        if (x.type === "exhaust" || x.type === "heavyExhaust") {
            return isExhaustTacticallyUseful(view, me, x, defaultMeta, explicitTargetId, hasRefresh, isFlashOnlyMagic, ignoreBraveCost)
        }
        if (x.type === "bpMinus" || (x.type === "timedEffect" && bpMinusAmountOf(x) !== null)) {
            return isBpMinusTacticallyUseful(view, me, x, defaultMeta, explicitTargetId, isFlashOnlyMagic)
        }
        return interferenceHasTarget(view, me, x, defaultMeta, explicitTargetId, ignoreBraveCost)
    }

    // 純粋な回復（または回復＋アタック不可付与のみ）
    if (refreshLeaves.length > 0 && refreshLeaves.length === coreLeaves.filter((x) => !locksAttack || x.type !== "timedEffect").length && interfereLeaves.length === 0) {
        const restedTargets = refreshLeaves.flatMap((x) => matchingOwnRestedForRefresh(view, me, x, defaultMeta, trueTags.bpPlus))
        if (restedTargets.length === 0) return true
        if (view.turnPlayer !== me && view.battle && view.battle.blockerInstanceId !== null) {
            const { attackerPid } = battleSides(view)
            const attacker = battlers(view.players[attackerPid]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            const otherReady = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== view.battle!.attackerInstanceId).length
            if (otherReady === 0 && !attackerHasFollowUp(view, attackerPid, attacker)) return true
        }
        if (view.battle) {
            if (view.turnPlayer === me) {
                if (locksAttack) {
                    const readyOwn = battlers(mine).filter((b) => !b.isRested).length
                    const oppReadyNext = battlers(theirs).filter((b) => !b.heavyRested).length
                    return readyOwn >= oppReadyNext || mine.life >= 4
                }
                const canProfitablySwing = restedTargets.some(
                    (s) => instanceSymbolCount(s) > 0 && canWinCombatAgainstBlockers(view, me, s),
                )
                return !canProfitablySwing && !refreshAloneCreatesLethalOrSavesLife(view, me, restedTargets, locksAttack)
            }
            if (view.battle.blockerInstanceId === null) {
                const { attackerPid } = battleSides(view)
                const atk = battlers(view.players[attackerPid]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
                if (atk) {
                    const atkBp = effectiveBp(view, attackerPid, atk)
                    const readyWinners = battlers(mine).filter(
                        (b) => !b.isRested && canBlock(view, me, b, attackerPid, atk) === null && combatBp(view, me, b, "blocker") > atkBp,
                    )
                    const otherOppReady = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== atk.instanceId).length
                    if (readyWinners.length > otherOppReady) return true
                    if (!refreshAloneCreatesLethalOrSavesLife(view, me, restedTargets, locksAttack) && mine.life >= 4 && otherOppReady === 0) {
                        return true
                    }
                }
            }
        }
        return false
    }

    // ストームアタック等の「相手干渉＋味方回復」複合フラッシュマジック
    if (isFlashOnlyMagic && refreshLeaves.length > 0 && interfereLeaves.length > 0) {
        if (!view.battle) return true
        const { attackerPid } = battleSides(view)
        const restedTargets = refreshLeaves.flatMap((x) => matchingOwnRestedForRefresh(view, me, x, defaultMeta, trueTags.bpPlus))
        let refreshOk = restedTargets.length > 0
        if (refreshOk && view.turnPlayer !== me && view.battle.blockerInstanceId !== null) {
            const attacker = battlers(view.players[attackerPid]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            const otherReady = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== view.battle!.attackerInstanceId).length
            if (otherReady === 0 && !attackerHasFollowUp(view, attackerPid, attacker)) refreshOk = false
        }
        const interfereOk = interfereLeaves.some((x) => evalInterfere(x, refreshOk))
        if (!refreshOk && !interfereOk) return true

        // 回復できる疲労状態の味方が1体もいないときは、相手ターン中の確定除去（破壊・BP0到達）または生死に関わるリーサル局面以外では温存する
        if (!refreshOk) {
            if (view.turnPlayer !== me && interfereOk) {
                const permanentlyDestroys = interfereLeaves.some((x) => {
                    if (x.type === "destroy") return interferenceHasTarget(view, me, x, defaultMeta, explicitTargetId, ignoreBraveCost)
                    const amt = bpMinusAmountOf(x)
                    if (amt !== null) {
                        return matchingOpponentTargets(view, me, x, defaultMeta, explicitTargetId).some(
                            (t) => effectiveBp(view, opp, t) <= amt,
                        )
                    }
                    return false
                })
                if (permanentlyDestroys) return false
            }
            if (view.turnPlayer === me) {
                const readyAttackers = battlers(mine).filter((s) => !s.isRested || s.instanceId === view.battle!.attackerInstanceId)
                const afterClearBlockers = battlers(theirs).slice(1)
                const dmg = computeGuaranteedDamage(view, me, readyAttackers, opp, afterClearBlockers)
                return dmg.guaranteedDamage < theirs.life && !dmg.millLethal
            }
            // 相手ターンのブロック宣言前で自分に未疲労ブロッカーがいるなら、ブロックして疲労した後のフラッシュまで待つほうが両方活かせる
            const atk = battlers(view.players[attackerPid]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            const hasReadyBlockerNow =
                view.battle.blockerInstanceId === null &&
                atk !== undefined &&
                battlers(mine).some((b) => !b.isRested && canBlock(view, me, b, attackerPid, atk) === null)
            if (hasReadyBlockerNow) return true
            const remOpp = battlers(theirs).filter((s) => !s.isRested)
            const incoming = (atk && view.battle.blockerInstanceId === null ? instanceSymbolCount(atk) : 0) +
                computeGuaranteedDamage(view, opp, remOpp, me, battlers(mine)).guaranteedDamage
            return incoming < mine.life
        }

        // 相手干渉側が空振り（疲労させる相手がいない等）のときは、回復単独でリーサルまたは致死回避になるときだけ使う
        if (!interfereOk) {
            return !refreshAloneCreatesLethalOrSavesLife(view, me, restedTargets, locksAttack)
        }
        return false
    }

    // 実質葉がすべて相手への干渉である場合、最低1つが戦術的に有効な対象を持つことを要求する
    if (interfereLeaves.length === coreLeaves.length) {
        return !interfereLeaves.some((x) => evalInterfere(x, false))
    }

    const mutualNodes = coreLeaves.filter((x) => x.type === "mutualDestroyChoice" || (x.type === "destroy" && x.side === "both"))
    if (mutualNodes.length > 0 && mutualNodes.length === coreLeaves.length) {
        if (mutualNodes.every((x) => isMutualHarmful(view, me, x, defaultMeta))) return true
    }

    return false
}

// chooseActionMode を含むアクション列が、指定条件で1つでも有効なモード/効果を持つか
export function actionHasValidTargets(view: GameView, me: PlayerId, actions: EffectAction[], meta?: SourceMeta): boolean {
    const defaultMeta: SourceMeta = meta ?? { sourceType: "magic", sourceColors: [], sourceInst: undefined }
    const leaves = collectEffectiveLeaves(view, me, actions, defaultMeta)
    const nonDesignate = leaves.filter((x) => x.type !== "designate")
    if (nonDesignate.length === 0) return true
    const ignoreBraveCost = hasBraveCostZeroModifier(nonDesignate)
    const hasMode = nonDesignate.some((x) => x.type === "chooseActionMode")
    if (hasMode) {
        return nonDesignate.some((x) => {
            if (x.type === "chooseActionMode" && Array.isArray(x.modes)) {
                return (x.modes as { actions: EffectAction[] }[]).some((m) => actionHasValidTargets(view, me, m.actions, defaultMeta))
            }
            return isOpponentInterferenceNode(x) ? interferenceHasTarget(view, me, x, defaultMeta, undefined, ignoreBraveCost) : true
        })
    }
    const coreLeaves = nonDesignate.filter((x) => !isAuxiliarySetupLeaf(x))
    const interferences = coreLeaves.filter(isOpponentInterferenceNode)
    if (interferences.length > 0 && interferences.length === coreLeaves.length) {
        return interferences.some((x) => interferenceHasTarget(view, me, x, defaultMeta, undefined, ignoreBraveCost))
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
    const leaves = collectEffectiveLeaves(view, me, actions, info)
    const nonDesignate = leaves.filter((x) => x.type !== "designate")

    // 1. 自分のターンでの防御専用マジック温存
    if (isCastMagic && view.turnPlayer === me && (isStopFlash(cardId) || isGuardFlash(cardId))) {
        return true
    }

    // 2. 同一バトル内での終了マジック重ね撃ち防止・確定リーサル攻撃中の不要な先撃ち防止
    if (view.battle) {
        const usesStop = (isCastMagic && isStopFlash(cardId)) || nonDesignate.some((x) => STOPS.has(x.type))
        const alreadyStopped = view.battle.usedMagicCardIds?.[me]?.some((id) => isStopFlash(id)) ?? false
        if (usesStop && alreadyStopped) return true

        // 自分のアタックが既にブロック不能でそのまま相手ライフを削り切る確定リーサルなら、余計なマジックで相手バーストを踏まない
        if (view.turnPlayer === me && view.battle.blockerInstanceId === null) {
            const attacker = battlers(mine).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            if (attacker && attacker.lifeDamageNegatedFor !== opp && instanceSymbolCount(attacker) >= theirs.life) {
                const hasLegalBlocker = battlers(theirs).some((b) => canBlock(view, opp, b, me, attacker) === null)
                if (!hasLegalBlocker) return true
            }
        }
    }

    // 3. 明示ターゲット指定がある場合の敵味方誤爆防止
    if (targetInstanceId !== undefined && trueTags.tags.includes("removal")) {
        const found = findOnBoard(view, targetInstanceId)
        if (!found || found.owner === me) return true
    }

    // 4. 手札全破棄ドローで手札枚数が減る・増えない自損防止
    if (isDiscardAllHandOverdraw(view, me, actions, isCastMagic && !(move.action.type === "castMagic" && move.action.fromTegamoto))) {
        return true
    }

    // 5. 効果木・モード単位での戦術的有効性チェック
    if (isActionWastedInContext(view, me, actions, info, isCastMagic && !hasMain, targetInstanceId, cardId)) {
        return true
    }

    // 6. フィールドマジック重複・山札切れ自滅・メインステップでのフラッシュ専用補助マジック抑止
    if (nonDesignate.some((x) => x.type === "placeSelfOnField")) {
        const name = getCard(cardId).name
        if ([...mine.field.magics, ...nexusInstances(mine)].some((i) => i.cardId === cardId || getCard(i.cardId).name === name)) {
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
    if (!battle || battle.blockerInstanceId === null || bonus <= 0) return false
    const { attackerPid, defenderPid } = battleSides(view)
    if (attackerPid === defenderPid) return false
    const iAttack = attackerPid === me
    const mineId = iAttack ? battle.attackerInstanceId : battle.blockerInstanceId
    const theirsId = iAttack ? battle.blockerInstanceId : battle.attackerInstanceId
    const theirsPid = iAttack ? (battle.blockerPid ?? defenderPid) : attackerPid
    const mine = battlers(view.players[me]).find((s) => s.instanceId === mineId)
    const theirs = battlers(view.players[theirsPid]).find((s) => s.instanceId === theirsId)
    if (!mine || !theirs) return false
    const mineBp = effectiveBp(view, me, mine)
    const theirsBp = effectiveBp(view, theirsPid, theirs)
    return mineBp <= theirsBp && mineBp + bonus > theirsBp
}

// chooseActionMode の各モードが現盤面で生む戦術価値を採点する（choiceEval と scoreSmartSpell の双方で共用）
export function scoreActionModeForBoard(
    view: GameView,
    me: PlayerId,
    actions: EffectAction[],
    meta?: SourceMeta,
    alreadyResolving = false,
): number {
    const defaultMeta: SourceMeta = meta ?? { sourceType: "magic", sourceColors: [], sourceInst: undefined }
    if (isActionWastedInContext(view, me, actions, defaultMeta, !alreadyResolving)) return 12

    const opp = opponentOf(me)
    const leaves = collectEffectiveLeaves(view, me, actions, defaultMeta)
    const nonDesignate = leaves.filter((x) => x.type !== "designate")
    const t = tagsOfAction(actions)
    const ignoreBraveCost = hasBraveCostZeroModifier(nonDesignate)

    if (isPureBpPlus(leaves, t.bpPlus)) {
        return bonusFlipsBattle(view, me, t.bpPlus) ? 118 : 15
    }

    const interfere = nonDesignate.filter(isOpponentInterferenceNode)
    if (interfere.length > 0) {
        let totalImpact = 0
        for (const x of interfere) {
            if (x.type === "discard" && x.from === "burst" && x.side === "opponent") {
                if (view.players[opp].burstSet) totalImpact += 22
                continue
            }
            const targets = matchingOpponentTargets(view, me, x, defaultMeta, undefined, ignoreBraveCost)
            const sorted = [...targets].sort(
                (a, b) =>
                    bpScore(view, opp, b) + instanceSymbolCount(b) * 3 - (bpScore(view, opp, a) + instanceSymbolCount(a) * 3),
            )
            let picked: CardInstance[] = []
            if (x.all === true) {
                picked = sorted
            } else if (x.budget && typeof x.budget === "object" && typeof x.budget.amount === "number") {
                let rem = x.budget.amount as number
                for (const u of sorted) {
                    const cost =
                        x.budget.by === "bp"
                            ? effectiveBp(view, opp, u)
                            : x.budget.by === "bpIgnoringBraves"
                              ? effectiveBp(view, opp, u, { ignoreBraveBp: true })
                              : x.budget.by === "costIgnoringBraves" || ignoreBraveCost
                                ? instCostWithoutBraves(u)
                                : instBaseCost(u)
                    if (cost <= rem) {
                        picked.push(u)
                        rem -= cost
                    }
                }
            } else {
                const cnt = typeof x.count === "number" ? x.count : 1
                picked = sorted.slice(0, cnt)
            }
            for (const u of picked) {
                totalImpact += 10 + Math.min(20, bpScore(view, opp, u) * 1.5) + instanceSymbolCount(u) * 4
            }
        }
        return 55 + Math.min(65, totalImpact)
    }

    if (view.turnPlayer !== me && view.battle) {
        const readyOpp = battlers(view.players[opp]).filter((s) => !s.isRested)
        const threat = readyOpp.reduce((s, u) => s + instanceSymbolCount(u), 1)
        return Math.min(115, 80 + threat * 8)
    }
    if (t.tags.includes("draw")) return view.battle ? 45 : 50
    return view.battle ? 42 : 25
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
    const leaves = collectEffectiveLeaves(view, me, info.actions, info)
    const nonDesignate = leaves.filter((x) => x.type !== "designate")

    // モード選択マジックは実際に現局面で有効なモードの最大価値で採点する（無効なブレイヴ破壊モードの removal 点で誤発火させない）
    const modeNode = nonDesignate.find((x) => x.type === "chooseActionMode" && Array.isArray(x.modes))
    if (modeNode) {
        const modes = modeNode.modes as { actions: EffectAction[] }[]
        let bestModeScore = 12
        for (const m of modes) {
            bestModeScore = Math.max(bestModeScore, scoreActionModeForBoard(view, me, m.actions, info))
        }
        if (!inBattle && info.isCastMagic && !info.hasMain) return Math.min(77, bestModeScore)
        return bestModeScore
    }

    const refreshLeaves = nonDesignate.filter(isRefreshNode)
    const interfereLeaves = nonDesignate.filter(isOpponentInterferenceNode)

    // ストームアタック等の「相手干渉＋味方回復」複合フラッシュがバトル中で両面有効なときは高優先度で撃つ
    if (inBattle && refreshLeaves.length > 0 && interfereLeaves.length > 0) {
        const hasRested = refreshLeaves.some((x) => matchingOwnRestedForRefresh(view, me, x, info, t.bpPlus).length > 0)
        const hasOpp = interfereLeaves.some((x) => interferenceHasTarget(view, me, x, info, targetId))
        if (hasRested && hasOpp) {
            return 115
        }
    }

    // 純粋な回復マジック（リーサル・致死回避時は最優先、それ以外は場のLvを下げず高打点・主力個体を有効活用できるときだけ撃つ）
    if (isPureRefresh(nonDesignate) || (refreshLeaves.length > 0 && interfereLeaves.length === 0 && t.bpPlus === 0)) {
        if (!inBattle) return 15
        const rested = refreshLeaves.flatMap((x) => matchingOwnRestedForRefresh(view, me, x, info, 0))
        if (rested.length === 0) return 15
        const locksAttack = sequenceLocksRefreshedAttack(nonDesignate)
        if (refreshAloneCreatesLethalOrSavesLife(view, me, rested, locksAttack)) return 125
        const paySources = move.action.type === "castMagic" ? move.action.paySources : undefined
        if (paySources && paySources.length > 0 && dropsFieldLevel(view, me, paySources)) return 30
        const hasHighImpactTarget =
            rested.length >= 2 ||
            rested.some((s) => instanceSymbolCount(s) >= 2 || effectiveBp(view, me, s) >= 6000 || getCard(s.cardId).cost >= 5)
        return hasHighImpactTarget ? 82 : 35
    }

    if (t.tags.includes("removal")) {
        if (targetId !== undefined) {
            const found = findOnBoard(view, targetId)
            if (!found || found.owner === me || isTrashWaiting(found.inst)) return 5
            if (!targetAllowed(view, me, found.owner, found.inst, "other", "targeted", info)) return 5
            const raw = 60 + Math.min(50, bpScore(view, found.owner, found.inst) * 5)
            return !inBattle && info.isCastMagic && !info.hasMain ? Math.min(77, raw) : raw
        }
        const ignoreBraveCost = hasBraveCostZeroModifier(nonDesignate)
        const validTargets =
            interfereLeaves.length > 0
                ? interfereLeaves.flatMap((x) => matchingOpponentTargets(view, me, x, info, undefined, ignoreBraveCost))
                : battlers(view.players[opp]).filter(
                      (s) => !isTrashWaiting(s) && targetAllowed(view, me, opp, s, "other", "targeted", info),
                  )
        const validMaxBp = validTargets.reduce((m, s) => Math.max(m, bpScore(view, opp, s)), 0)
        const raw = 60 + Math.min(50, validMaxBp * 5)
        // メインステップでのフラッシュ専用除去は召喚(80〜)の後に撃ち、moveCore(75)にリザーブを奪われない位置に置く
        if (!inBattle && info.isCastMagic && !info.hasMain) return Math.min(77, raw)
        // 自軍アタックのブロック宣言前で相手にブロッカーが1体もいない場合、自分のライフが低いなら相手ターン防御用に温存する
        if (inBattle && view.turnPlayer === me && view.battle!.blockerInstanceId === null && view.players[me].life <= 2) {
            const atk = battlers(view.players[me]).find((s) => s.instanceId === view.battle!.attackerInstanceId)
            const hasBlocker = atk ? battlers(view.players[opp]).some((b) => canBlock(view, opp, b, me, atk) === null) : false
            if (!hasBlocker) return 32
        }
        return raw
    }
    if (t.tags.includes("battleOnly") || t.tags.includes("buffOwn")) {
        if (targetId !== undefined) {
            const found = findOnBoard(view, targetId)
            if (found && found.owner !== me) return 5
        }
        if (!inBattle) return 15
        if (t.bpPlus > 0 || t.tags.includes("buffOwn")) {
            if (bonusFlipsBattle(view, me, t.bpPlus)) return 120
            if (refreshLeaves.some((x) => matchingOwnRestedForRefresh(view, me, x, info, t.bpPlus).length > 0)) return 85
            return 30
        }
        return view.turnPlayer !== me ? 90 : 15
    }
    if (t.tags.includes("draw")) return inBattle ? 45 : 50
    return inBattle ? 35 : 25
}
