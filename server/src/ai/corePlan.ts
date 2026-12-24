// Lvアップ効果解禁・リーサル・フラッシュ構えを含む純粋関数コア配分プランナー（GameView のみ参照）
import type { CardInstance, EffectAction, GameView, PlayerId } from "../type"
import { getCard } from "../logic/GameState"
import { effectiveCost } from "../../../shared/cost"
import {
    battlers,
    bravesOf,
    coreIntakeRefused,
    currentLevel,
    deckMillBlockedByRule,
    effectActiveAtLevel,
    instanceSymbolCount,
    instEffectsSuppressed,
    instLevels,
    instMinLevelCores,
    isMagicCard,
    magicEffectsOf,
    nexusEffectsDisabledFor,
    spiritHasKeywordOrLabel,
} from "../../../shared/rules"
import { braveLevelOf, combinedBraveEntryOk } from "../../../shared/rules/level"
import { combinedGateOk } from "../../../shared/rules/effectStop"
import { nextStep } from "../../../shared/rules/stepOrder"
import type { AiMove } from "./legalMoves"
import { isGuardFlash, isStopFlash } from "./keepGuard"
import { anyNode, tagsOfAction } from "./moveTags"
import {
    canWinCombatAgainstBlockers,
    combatBp,
    computeGuaranteedDamage,
    otherPlayer,
} from "./damageCalc"

const OFFENSE_KEYWORDS = new Set([
    "kyoshu",
    "funsai",
    "daifunsai",
    "clash",
    "bofu",
    "seimei",
    "shinseimei",
    "jugeki",
    "jumetsugeki",
])

const DEFENSE_KEYWORDS = new Set(["armor", "heavyArmor", "superArmor", "superHeavyArmor"])

const CONTINUOUS_VALUE_KINDS = new Set([
    "globalConstraint",
    "fieldEvent",
    "step",
    "keywordGrant",
    "immunityGrant",
    "costMod",
    "handKeywordGrant",
    "reductionGrant",
    "constraintGrant",
    "reviveOnDestroy",
    "destroyAsMaxLevelGrant",
])

const NEXUS_VALUABLE_KINDS = new Set([
    "aura",
    "globalConstraint",
    "fieldEvent",
    "step",
    "activated",
    "effectGrant",
    "keywordGrant",
    "immunityGrant",
    "costMod",
    "handKeywordGrant",
    "reductionGrant",
    "constraintGrant",
    "reviveOnDestroy",
    "destroyAsMaxLevelGrant",
    "funsaiBonus",
    "symbolAddGrant",
    "magicNegate",
    "magicNegatePayByNexusGrant",
    "fushiFreeByExhaust",
])

function isHighValueNexusEffect(action: EffectAction | undefined, kind: string): boolean {
    if (kind === "globalConstraint") return true
    if (!action) return false
    return anyNode(action, (x) => {
        if (x.type === "draw" && x.side !== "opponent") return true
        if (x.type === "placeCores" && (x.from === "void" || (Array.isArray(x.from) && x.from.includes("void")))) return true
        if (x.type === "timedEffect" && Array.isArray(x.content)) {
            return x.content.some((c: { type?: string }) => c.type === "playerRule")
        }
        return false
    })
}

function actionHasTimedContent(action: EffectAction, types: readonly string[]): boolean {
    return anyNode(action, (x) => {
        if (x.type !== "timedEffect" || !Array.isArray(x.content)) return false
        return x.content.some((c: { type?: string }) => c.type !== undefined && types.includes(c.type))
    })
}

// ---- (A) レベルごとの戦術価値評価 ----

export function evaluateInstanceAtLevel(
    view: GameView,
    me: PlayerId,
    inst: CardInstance,
    lv: number,
    bpAtLv: number,
): number {
    const mine = view.players[me]
    const card = getCard(inst.cardId)
    const isNexus = mine.field.nexuses.some((n) => n.instanceId === inst.instanceId) || (card.type === "nexus" && inst.asSpiritThisTurn === undefined)

    if (isNexus) {
        let score = 0
        const simNexus: CardInstance = { ...inst, timedLevel: lv }
        for (const e of card.effects) {
            const levels = (e as { levels?: number[] | null }).levels ?? null
            if (!effectActiveAtLevel(levels, lv)) continue
            if (!NEXUS_VALUABLE_KINDS.has(e.kind)) continue
            if (nexusEffectsDisabledFor(view, me, simNexus, { levels })) continue
            const act = "action" in e ? (e.action as EffectAction) : undefined
            score += isHighValueNexusEffect(act, e.kind) ? 24 : 18
        }
        return score
    }

    let score = lv * 4 + (bpAtLv / 1000) * 2.2
    if (instEffectsSuppressed(inst)) return score

    const canAttackThisTurn = view.turn !== 1 && view.secondMainStep !== true && view.extraMainStep !== true && !(view.phase === "main" && nextStep(view) !== "attack")
    const braves = bravesOf(mine, inst)
    const lvDef = instLevels(inst).find((l) => l.level === lv)
    const simHost = lvDef ? { ...inst, cores: lvDef.cores } : inst

    // 未疲労（このターンアタック可能）な場合の攻撃評価
    if (!inst.isRested && canAttackThisTurn) {
        if (instanceSymbolCount(inst) > 0 && canWinCombatAgainstBlockers(view, me, inst, lv)) {
            score += 45
        }
        for (const src of [inst, ...braves]) {
            if (instEffectsSuppressed(src)) continue
            const srcLv = src === inst ? lv : braveLevelOf(simHost, src)
            for (const e of getCard(src.cardId).effects) {
                const levels = (e as { levels?: number[] | null }).levels ?? null
                if (!effectActiveAtLevel(levels, srcLv)) continue
                const gated = e as { whileCombined?: true | "left" | "right" }
                if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, me, src, gated, inst)) continue
                if (e.kind === "triggered" && (e.trigger === "onAttack" || e.trigger === "onBattleStart" || (e.trigger as string) === "onBattle")) {
                    score += anyNode(e.action, (x) => x.type === "uTrigger") ? 30 : 24
                    if (actionHasTimedContent(e.action, ["symbolAdd", "symbolSet", "unblockable"])) score += 18
                } else if (e.kind === "battleWon" && (e.role === "attacker" || e.role === "any")) {
                    score += anyNode(e.action, (x) => x.type === "uTrigger") ? 30 : 24
                } else if (e.kind === "keyword" && OFFENSE_KEYWORDS.has(e.keyword)) {
                    score += 18
                } else if (e.kind === "symbolAddGrant" || e.kind === "mustBlockGrant") {
                    score += 18
                } else if (e.kind === "constraint" && e.constraint.type === "unblockableBy") {
                    score += 18
                }
            }
        }
    }

    // 常時制圧・味方支援・防御面（疲労・未疲労を問わず場に維持する価値）
    let canBlockRested = false
    for (const src of [inst, ...braves]) {
        if (instEffectsSuppressed(src)) continue
        const srcLv = src === inst ? lv : braveLevelOf(simHost, src)
        for (const e of getCard(src.cardId).effects) {
            const levels = (e as { levels?: number[] | null }).levels ?? null
            if (!effectActiveAtLevel(levels, srcLv)) continue
            const gated = e as { whileCombined?: true | "left" | "right" }
            if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, me, src, gated, inst)) continue
            if ((e.kind === "aura" && e.aura.target === "ownAll") || CONTINUOUS_VALUE_KINDS.has(e.kind)) {
                score += 22
            }
            if (e.kind === "constraint" && e.constraint.type === "canBlockWhileRested") {
                canBlockRested = true
                score += 14
            }
        }
    }
    if (!inst.isRested || canBlockRested) {
        for (const src of [inst, ...braves]) {
            if (instEffectsSuppressed(src)) continue
            const srcLv = src === inst ? lv : braveLevelOf(simHost, src)
            for (const e of getCard(src.cardId).effects) {
                const levels = (e as { levels?: number[] | null }).levels ?? null
                if (!effectActiveAtLevel(levels, srcLv)) continue
                const gated = e as { whileCombined?: true | "left" | "right" }
                if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, me, src, gated, inst)) continue
                if (e.kind === "triggered" && e.trigger === "onBlock") score += 14
                else if (e.kind === "keyword" && DEFENSE_KEYWORDS.has(e.keyword) && !inst.isRested) score += 14
            }
        }
    }

    return score
}

// ---- (B) 純粋関数による一意な最適目標配分と単調収束 ----

function minGuardFlashCost(view: GameView, me: PlayerId): number | null {
    const mine = view.players[me]
    const cards = [...(mine.hand ?? []), ...mine.tegamoto]
    let minCost: number | null = null
    for (const cardId of cards) {
        const card = getCard(cardId)
        const mfx = magicEffectsOf(card, view, me)
        if (!isMagicCard(card, "hand", view, me) || (!card.flash && !mfx.some((e) => e.timing === "flash"))) continue
        const isGuard =
            isStopFlash(cardId) ||
            isGuardFlash(cardId) ||
            mfx.some((e) => e.timing === "flash" && tagsOfAction([e.action]).tags.includes("removal"))
        if (!isGuard) continue
        const cost = effectiveCost(view, me, card, false, [], false, true, false, undefined, undefined, true)
        if (cost < 1) continue
        if (minCost === null || cost < minCost) minCost = cost
    }
    return minCost
}

function hasLethalPotential(view: GameView, me: PlayerId, readyBattlers: CardInstance[]): boolean {
    if (readyBattlers.length === 0) return false
    const opp = otherPlayer(me)
    const theirs = view.players[opp]
    const nexusCount = view.players[me].field.nexuses.filter((n) => !n.isRested).length
    let maxSymbols = 0
    let hasMill = false
    for (const b of readyBattlers) {
        const sym = instanceSymbolCount(b)
        const card = getCard(b.cardId)
        const canMultiAttack =
            card.effects.some((e) => e.kind === "keyword" && e.keyword === "kyoshu") ||
            card.effects.some((e) => e.kind === "triggered" && e.trigger === "onAttack" && anyNode(e.action, (x) => x.type === "refresh"))
        const maxSlots = canMultiAttack ? 1 + Math.max(1, nexusCount) : 1
        maxSymbols += (sym + 1) * maxSlots
        if (
            spiritHasKeywordOrLabel(view, me, b, "funsai") ||
            card.effects.some((e) => e.kind === "keyword" && e.keyword === "funsai") ||
            card.effects.some((e) => e.kind === "triggered" && e.trigger === "onAttack" && anyNode(e.action, (x) => x.type === "discard" && x.from === "deck" && x.side === "opponent"))
        ) {
            hasMill = true
        }
    }
    const deckMillBlocked = deckMillBlockedByRule(view, opp, true)
    return maxSymbols >= theirs.life || (!deckMillBlocked && hasMill && theirs.deckCount <= 20)
}

function simulateLethalForAlloc(
    view: GameView,
    me: PlayerId,
    units: CardInstance[],
    coresByIndex: number[],
): boolean {
    const opp = otherPlayer(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const coreById = new Map<string, number>()
    for (let i = 0; i < units.length; i++) {
        coreById.set(units[i]!.instanceId, coresByIndex[i]!)
    }
    const mapUnit = (s: CardInstance) => {
        const c = coreById.get(s.instanceId)
        return c !== undefined && c !== s.cores ? { ...s, cores: c } : s
    }
    const simView: GameView = {
        ...view,
        players: {
            ...view.players,
            [me]: {
                ...mine,
                field: {
                    ...mine.field,
                    spirits: mine.field.spirits.map(mapUnit),
                    ultimates: mine.field.ultimates.map(mapUnit),
                    nexuses: mine.field.nexuses.map(mapUnit),
                },
            },
        },
    }
    const readyAttackers = battlers(simView.players[me]).filter((s) => !s.isRested)
    if (readyAttackers.length === 0) return false
    const dmg = computeGuaranteedDamage(simView, me, readyAttackers, opp, battlers(theirs))
    return dmg.guaranteedDamage >= theirs.life || dmg.millLethal
}

const visitedCoreStates = new Map<string, { turn: number; seen: Set<string> }>()

function buildNormalizedView(view: GameView, me: PlayerId, units: CardInstance[], coresByIndex: number[]): GameView {
    const mine = view.players[me]
    const coreById = new Map<string, number>()
    for (let i = 0; i < units.length; i++) {
        coreById.set(units[i]!.instanceId, coresByIndex[i]!)
    }
    const mapUnit = (s: CardInstance) => {
        const c = coreById.get(s.instanceId)
        return c !== undefined && c !== s.cores ? { ...s, cores: c } : s
    }
    return {
        ...view,
        players: {
            ...view.players,
            [me]: {
                ...mine,
                field: {
                    ...mine.field,
                    spirits: mine.field.spirits.map(mapUnit),
                    ultimates: mine.field.ultimates.map(mapUnit),
                    nexuses: mine.field.nexuses.map(mapUnit),
                },
            },
        },
    }
}

export function pickCorePlanMove(
    view: GameView,
    me: PlayerId,
    moves: AiMove[],
    innerPick: AiMove | null,
): AiMove | null {
    if (view.battle || view.phase !== "main" || view.turnPlayer !== me) return innerPick
    if (!innerPick) return null
    if (
        innerPick.action.type !== "nextPhase" &&
        innerPick.action.type !== "endTurn" &&
        innerPick.action.type !== "moveCore"
    ) {
        return innerPick
    }

    const nextOrEnd = () =>
        moves.find((m) => m.action.type === "nextPhase") ??
        moves.find((m) => m.action.type === "endTurn") ??
        innerPick

    const hasAnyCoreMove = moves.some((m) => m.action.type === "moveCore")
    if (!hasAnyCoreMove) return nextOrEnd()

    const mine = view.players[me]
    const allUnits = [...battlers(mine), ...mine.field.nexuses].sort((a, b) => a.instanceId.localeCompare(b.instanceId))
    if (allUnits.length === 0) return nextOrEnd()

    // 同一ターンのメインステップ内で一度通過したコア配置状態へ戻る moveCore を閉路防止として遮断する
    const gameKey = `${view.gameId}:${me}`
    let tracker = visitedCoreStates.get(gameKey)
    if (!tracker || tracker.turn !== view.turn) {
        if (visitedCoreStates.size > 64) visitedCoreStates.clear()
        tracker = { turn: view.turn, seen: new Set() }
        visitedCoreStates.set(gameKey, tracker)
    }
    const stateSigOf = (res: number, cores: number[]) => `${res}|${cores.join(",")}`
    const currentCoresVec = allUnits.map((u) => u.cores)
    tracker.seen.add(stateSigOf(mine.reserve, currentCoresVec))
    if (tracker.seen.size > 16) return nextOrEnd()

    const normalReserve = Math.max(0, mine.reserve - (mine.soulCore?.zone === "reserve" ? 1 : 0))
    const soulReserveBonus = mine.soulCore?.zone === "reserve" ? 1 : 0

    const minKeeps: number[] = []
    for (const u of allUnits) {
        const isNexus = mine.field.nexuses.some((n) => n.instanceId === u.instanceId)
        const hasRemove = moves.some(
            (m) => m.action.type === "moveCore" && m.action.instanceId === u.instanceId && m.action.direction === "remove",
        )
        const floor = Math.max(isNexus ? 0 : instMinLevelCores(u), u.soulCoreOn ? 1 : 0)
        const minKeep = u.cores > floor && !hasRemove ? u.cores : Math.min(u.cores, floor)
        minKeeps.push(minKeep)
    }

    // 他個体の全体オーラ変動による目標振動を防ぐため、基準盤面を minKeeps に正規化して各レベル価値を評価する
    const baseEvalView = buildNormalizedView(view, me, allUnits, minKeeps)
    const baseEvalUnits = [...battlers(baseEvalView.players[me]), ...baseEvalView.players[me].field.nexuses].sort((a, b) =>
        a.instanceId.localeCompare(b.instanceId),
    )

    const candidatesList: number[][] = []
    const evalsList: number[][] = []
    const currentEvals: number[] = []

    for (let idx = 0; idx < allUnits.length; idx++) {
        const u = allUnits[idx]!
        const baseU = baseEvalUnits[idx] ?? u
        const minKeep = minKeeps[idx]!
        const curLv = currentLevel(u)
        currentEvals.push(evaluateInstanceAtLevel(baseEvalView, me, baseU, curLv.level, curLv.bp))

        const intakeBlocked = coreIntakeRefused(u) || u.coresOverride !== undefined
        const candSet = new Set<number>([minKeep])
        for (const l of instLevels(u)) {
            if (l.cores < minKeep) continue
            if (intakeBlocked && l.cores > u.cores) continue
            candSet.add(l.cores)
        }
        const rawCands = [...candSet].sort((a, b) => a - b)

        // 同じ (level, bp) しか生まない余分な候補は最小コアだけ残す
        const filteredCands: number[] = []
        const evals: number[] = []
        let prevKey = ""
        for (const c of rawCands) {
            const sim = c === baseU.cores ? baseU : { ...baseU, cores: c }
            const { level, bp } = currentLevel(sim)
            const key = `${level}:${bp}`
            if (key === prevKey) continue
            prevKey = key
            filteredCands.push(c)
            evals.push(evaluateInstanceAtLevel(baseEvalView, me, baseU, level, bp))
        }
        candidatesList.push(filteredCands)
        evalsList.push(evals)
    }

    const movablePool = normalReserve + allUnits.reduce((sum, u, i) => sum + Math.max(0, u.cores - minKeeps[i]!), 0)

    // 9体超の盤面では、現在のコア数に依存しない「最大改善幅」上位8体だけを探索対象にし、計算時間を常に0.2ms未満に抑える
    const variableIndices: number[] = []
    for (let i = 0; i < allUnits.length; i++) {
        if (candidatesList[i]!.length > 1) variableIndices.push(i)
    }
    if (variableIndices.length > 6) {
        const ranked = [...variableIndices].sort((ia, ib) => {
            const gainA = Math.max(...evalsList[ia]!) - evalsList[ia]![0]!
            const gainB = Math.max(...evalsList[ib]!) - evalsList[ib]![0]!
            if (gainB !== gainA) return gainB - gainA
            return ia - ib
        })
        const activeSet = new Set(ranked.slice(0, 6))
        for (const i of variableIndices) {
            if (!activeSet.has(i)) {
                candidatesList[i] = [candidatesList[i]![0]!]
                evalsList[i] = [evalsList[i]![0]!]
            }
        }
    }

    const minGuardCost = minGuardFlashCost(view, me)
    const reserveValue = (remNormalReserve: number): number => {
        const remTotal = remNormalReserve + soulReserveBonus
        const guardBonus = minGuardCost !== null && remTotal >= minGuardCost ? 16 : 0
        return guardBonus + remTotal * 0.15
    }

    const canAttackThisTurn =
        view.turn !== 1 &&
        view.secondMainStep !== true &&
        view.extraMainStep !== true &&
        moves.some((m) => m.action.type === "nextPhase")
    const readyBattlers = battlers(mine).filter((b) => !b.isRested)
    const unitAffectsLethal = (u: CardInstance): boolean => {
        const effects = [u, ...bravesOf(mine, u)].flatMap((s) => getCard(s.cardId).effects)
        return effects.some(
            (e) =>
                e.kind === "symbolAddGrant" ||
                (e.kind === "keyword" && (e.keyword === "kyoshu" || e.keyword === "funsai" || e.keyword === "daifunsai")) ||
                (e.kind === "constraint" && (e.constraint.type === "unblockableBy" || e.constraint.type === "blockRequiresCount")) ||
                (e.kind === "triggered" && e.trigger === "onAttack" && anyNode(e.action, (x) => x.type === "refresh" || x.type === "discard" || x.type === "timedEffect")),
        )
    }
    const readyVarIndices = canAttackThisTurn && hasLethalPotential(view, me, readyBattlers)
        ? allUnits
              .map((u, i) => ({ u, i }))
              .filter(({ u, i }) => !u.isRested && !mine.field.nexuses.some((n) => n.instanceId === u.instanceId) && candidatesList[i]!.length > 1 && unitAffectsLethal(u))
              .map(({ i }) => i)
        : []
    const checkLethal = readyVarIndices.length > 0
    const lethalCache = new Map<string, boolean>()

    const chosenCores = minKeeps.slice()
    const isLethalAlloc = (cores: number[]): boolean => {
        if (!checkLethal) return false
        const key = readyVarIndices.map((i) => cores[i]!).join(",")
        const cached = lethalCache.get(key)
        if (cached !== undefined) return cached
        const res = simulateLethalForAlloc(view, me, allUnits, cores)
        lethalCache.set(key, res)
        return res
    }

    let bestBaseValue = Number.NEGATIVE_INFINITY
    let bestTieValue = Number.NEGATIVE_INFINITY
    let bestCores = minKeeps.slice()

    const search = (idx: number, usedPool: number, sumEval: number, tieSum: number): void => {
        if (idx === allUnits.length) {
            const remNormal = movablePool - usedPool
            const lethalBonus = isLethalAlloc(chosenCores) ? 1000 : 0
            const baseVal = sumEval + reserveValue(remNormal) + lethalBonus
            if (
                baseVal > bestBaseValue + 1e-9 ||
                (Math.abs(baseVal - bestBaseValue) <= 1e-9 && tieSum > bestTieValue)
            ) {
                bestBaseValue = baseVal
                bestTieValue = tieSum
                bestCores = chosenCores.slice()
            }
            return
        }

        const cands = candidatesList[idx]!
        const evals = evalsList[idx]!
        const minK = minKeeps[idx]!
        for (let k = 0; k < cands.length; k++) {
            const c = cands[k]!
            const cost = c - minK
            if (usedPool + cost > movablePool) break
            chosenCores[idx] = c
            search(idx + 1, usedPool + cost, sumEval + evals[k]!, tieSum + c * 1e-6 * (idx + 1))
        }
    }

    search(0, 0, 0, 0)

    // 現在の盤面の配分の実質価値と比較し、改善幅 < 1.0 なら既に最適とみなして動かさない
    const opp = otherPlayer(me)
    const currentDmg = checkLethal
        ? computeGuaranteedDamage(view, me, readyBattlers, opp, battlers(view.players[opp]))
        : { guaranteedDamage: 0, millLethal: false }
    const currentLethal = checkLethal && (currentDmg.guaranteedDamage >= view.players[opp].life || currentDmg.millLethal)
    const currentBaseValue =
        currentEvals.reduce((s, v) => s + v, 0) +
        reserveValue(normalReserve) +
        (currentLethal ? 1000 : 0)

    if (bestBaseValue - currentBaseValue < 1.0) {
        return nextOrEnd()
    }

    // フラッシュ構えにも他個体のLvアップにも使わない余剰リザーブ分は、元の個体からわざわざ剥がさず上に残す（コア除去耐性維持・無駄手抑止）
    const usedByBest = bestCores.reduce((sum, c, i) => sum + (c - minKeeps[i]!), 0)
    const remNormalAtBest = movablePool - usedByBest
    const reserveNeed = minGuardCost !== null ? Math.max(0, minGuardCost - soulReserveBonus) : 0
    let unneededReserve = Math.max(0, remNormalAtBest - reserveNeed)
    if (unneededReserve > 0) {
        for (let i = 0; i < allUnits.length && unneededReserve > 0; i++) {
            const cur = allUnits[i]!.cores
            if (cur > bestCores[i]!) {
                const keepExtra = Math.min(cur - bestCores[i]!, unneededReserve)
                bestCores[i]! += keepExtra
                unneededReserve -= keepExtra
            }
        }
    }

    // 1. まず過剰コアを持つ個体からリザーブへ外す
    for (let i = 0; i < allUnits.length; i++) {
        const u = allUnits[i]!
        if (u.cores <= bestCores[i]!) continue
        const nextVec = currentCoresVec.slice()
        nextVec[i] = u.cores - 1
        if (tracker.seen.has(stateSigOf(mine.reserve + 1, nextVec))) continue
        const mv = moves.find(
            (m) => m.action.type === "moveCore" && m.action.instanceId === u.instanceId && m.action.direction === "remove",
        )
        if (mv) return mv
    }

    // 2. すべて外し終えたら、不足コアを持つ個体へ置く
    for (let i = 0; i < allUnits.length; i++) {
        const u = allUnits[i]!
        if (u.cores >= bestCores[i]!) continue
        const nextVec = currentCoresVec.slice()
        nextVec[i] = u.cores + 1
        if (tracker.seen.has(stateSigOf(mine.reserve - 1, nextVec))) continue
        const mv = moves.find(
            (m) => m.action.type === "moveCore" && m.action.instanceId === u.instanceId && m.action.direction === "add",
        )
        if (mv) return mv
    }

    return nextOrEnd()
}
