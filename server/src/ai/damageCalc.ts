// 厳密な戦闘BP・二部マッチング最小保証打点・攻防タクティカル計画（GameView のみ参照）
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { findCombatant } from "../../../shared/rules/tenshin"
import type {
    AuraCondition,
    AuraCounter,
    AuraDef,
    CardInstance,
    Color,
    EffectAction,
    GameView,
    PlayerId,
    ResolvedTargetFilter,
} from "../type"
import { getCard } from "../logic/GameState"
import { blockFieldCoreTollCount, blockPayCost, blockRequiredCount, blockReserveToTrashCount, canBlock } from "../../../shared/block"
import { effectiveCost, magicEffectiveColors } from "../../../shared/cost"
import {
    instKind,
    activeConstraints,
    auraAmount,
    auraAppliesTo,
    battleSides,
    battlers,
    reductionColorCount,
    boardResistanceAgainst,
    bravesOf,
    checkAuraCondition,
    combinedBraveColorsOk,
    continuousKeywordGrantCount,
    countAuraCounter,
    countSymbols,
    ownSymbolColorCount,
    currentLevel,
    deckMillBlockedByRule,
    effectActiveAtLevel,
    effectiveBp,
    fieldCandidates,
    hasBounceImmunity,
    hasDestroyImmunity,
    hasTimedEffectDestroyImmunity,
    pierces,
    type Pierce,
    hostKindOf,
    instanceSymbolCount,
    instAllCosts,
    instBaseCost,
    instCostWithoutBraves,
    instEffectsSuppressed,
    instIsCombined,
    instLevels,
    instMinLevelCores,
    isBpBuffSuppressed,
    isExhaustImmuneOnBoard,
    isMagicCard,
    isVirtualSource,
    magicEffectsOf,
    matchesTarget,
    nexusEffectsDisabledFor,
    nexusEffectsStopped,
    refreshBlockedByRule,
    spiritHasKeywordOrLabel,
    timedContentsOn,
    timedKeywords,
    triggerStopped,
} from "../../../shared/rules"
import { combinedBraveEntryOk } from "../../../shared/rules/level"
import { combinedGateOk, entryActive } from "../../../shared/rules/effectStop"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { tagsOfAction } from "./moveTags"
import type { AiMove } from "./legalMoves"

export const otherPlayer = (pid: PlayerId): PlayerId => (pid === "p1" ? "p2" : "p1")

// ---- 効果走査用の純粋ヘルパー ----

function unwrapSequence(action: EffectAction, out: Record<string, any>[] = []): Record<string, any>[] {
    const x = action as Record<string, any>
    if (x.type === "sequence" && Array.isArray(x.actions)) {
        for (const sub of x.actions) unwrapSequence(sub, out)
    } else {
        out.push(x)
    }
    return out
}

function hasSelfInBattleCondition(cond: AuraCondition | undefined): boolean {
    if (!cond || typeof cond !== "object") return false
    if ("selfInBattle" in cond) return cond.selfInBattle === true
    if ("anyOf" in cond) return cond.anyOf.some((c) => hasSelfInBattleCondition(c))
    if ("allOf" in cond) return cond.allOf.some((c) => hasSelfInBattleCondition(c))
    return false
}

// 意図的な部分判定（#1523 表C-3）：AI の近似。AuraCondition から selfInBattle だけ剥がして
// 「バトル中なら」の分を成立扱いにする変換で、本判定とは結果が違うので寄せない
function stripSelfInBattle(cond: AuraCondition | undefined): AuraCondition | undefined {
    if (!cond || typeof cond !== "object") return cond
    if ("selfInBattle" in cond) return cond.selfInBattle ? undefined : cond
    if ("allOf" in cond) {
        const next = cond.allOf.map(stripSelfInBattle).filter((c): c is AuraCondition => c !== undefined)
        return next.length === 0 ? undefined : { allOf: next }
    }
    return cond
}

function stripBattleFilter(filter: ResolvedTargetFilter | undefined, role: "attacker" | "blocker"): { ok: boolean; hadBattleGate: boolean; stripped: ResolvedTargetFilter | undefined } {
    if (!filter) return { ok: true, hadBattleGate: false, stripped: undefined }
    const f = filter as Record<string, any>
    if (f.attackingOnly && role !== "attacker") return { ok: false, hadBattleGate: false, stripped: undefined }
    if (f.blocking && role !== "blocker") return { ok: false, hadBattleGate: false, stripped: undefined }
    const hadBattleGate = Boolean(f.attackingOnly || f.blocking || f.inBattle || f.battlingOnly)
    if (!hadBattleGate) return { ok: true, hadBattleGate: false, stripped: filter }
    const copy: Record<string, any> = { ...f }
    delete copy.attackingOnly
    delete copy.blocking
    delete copy.inBattle
    delete copy.battlingOnly
    return {
        ok: true,
        hadBattleGate: true,
        stripped: Object.keys(copy).length > 0 ? (copy as ResolvedTargetFilter) : undefined,
    }
}

// ---- (A) 実質戦闘BP ----

export function combatBp(
    view: GameView,
    ownerPid: PlayerId,
    inst: CardInstance,
    role: "attacker" | "blocker",
    levelOverride?: number,
): number {
    const cur = currentLevel(inst)
    const buff = inst.tempBpBuff + (inst.battleBpBuff ?? 0)
    let bp = effectiveBp(view, ownerPid, inst, { duringBattleCompare: true })
    if (levelOverride !== undefined) {
        const lvDef = instLevels(inst).find((l) => l.level === levelOverride)
        const targetLevelBp = lvDef ? lvDef.bp + buff : cur.bp
        bp = bp - cur.bp + targetLevelBp
    }
    const lv = levelOverride ?? cur.level
    const mine = view.players[ownerPid]
    const braves = bravesOf(mine, inst)
    const suppressedBpPlus = isBpBuffSuppressed(view, ownerPid)

    // バトル開始前またはブロック宣言前（この個体がまだその当事者でない間）に未適用の自己/場バフを見込む
    const notYetBattlingRole =
        (role === "attacker" && (!view.battle || view.battle.attackerInstanceId !== inst.instanceId)) ||
        (role === "blocker" && view.battle?.blockerInstanceId !== inst.instanceId)

    if (notYetBattlingRole) {
        const seenIds = new Set<string>()
        const sources: CardInstance[] = []
        for (const s of [inst, ...braves, ...nexusInstances(mine), ...battlers(mine)]) {
            if (!seenIds.has(s.instanceId)) {
                seenIds.add(s.instanceId)
                sources.push(s)
            }
        }
        const uniqueKeys = new Set<string>()
        for (const source of sources) {
            if (instEffectsSuppressed(source)) continue
            const isNexus = mine.field.nexuses.some((n) => n.instanceId === source.instanceId)
            const isSelfOrBrave = source.instanceId === inst.instanceId || braves.some((b) => b.instanceId === source.instanceId)
            const srcLv = source.instanceId === inst.instanceId ? lv : currentLevel(source).level
            const srcCard = getCard(source.cardId)
            for (const effect of srcCard.effects) {
                if (effect.kind !== "aura" || effect.aura.type !== "bp" || effect.aura.lentOnly) continue
                if (effect.whileOwnBurstSet === true && !mine.burstSet) continue
                if (!effectActiveAtLevel(effect.levels, srcLv)) continue
                if (!combinedBraveEntryOk(source, effect) || !combinedGateOk(view, ownerPid, source, effect)) continue
                if (isNexus && (nexusEffectsStopped(view, ownerPid, source) || nexusEffectsDisabledFor(view, ownerPid, source, effect))) continue

                const aura = effect.aura
                if (aura.phaseTurn) {
                    if (aura.phaseTurn.phase !== "attack") continue
                    if (aura.phaseTurn.turn !== "both" && aura.phaseTurn.turn !== (role === "attacker" ? "own" : "opponent")) continue
                }
                if (aura.turn && aura.turn !== "both" && aura.turn !== (role === "attacker" ? "own" : "opponent")) continue

                // すでに effectiveBp が加算済みなら二重計上しない
                if (
                    (source.instanceId !== inst.instanceId || levelOverride === undefined) &&
                    entryActive(view, ownerPid, source, effect, srcLv) &&
                    auraAppliesTo(view, ownerPid, source, aura, ownerPid, inst, effect)
                ) {
                    continue
                }

                const headingMatch =
                    aura.heading === "battle" ||
                    (role === "attacker" && aura.heading === "attack") ||
                    (role === "blocker" && aura.heading === "block")
                const fCheck = stripBattleFilter(aura.filter, role)
                if (!fCheck.ok) continue
                const condBattle = isSelfOrBrave && hasSelfInBattleCondition(aura.condition)
                const newlyUnlockedSelfAura =
                    source.instanceId === inst.instanceId &&
                    levelOverride !== undefined &&
                    !effectActiveAtLevel(effect.levels, cur.level) &&
                    aura.heading === undefined &&
                    !fCheck.hadBattleGate &&
                    !condBattle
                if (!headingMatch && !fCheck.hadBattleGate && !condBattle && !newlyUnlockedSelfAura) continue

                if (aura.target === "self") {
                    if (!isSelfOrBrave) continue
                } else if (aura.target === "chosenInstance") {
                    if (source.lentChoiceInstanceId !== inst.instanceId) continue
                } else {
                    if (!fieldCandidates(mine, aura.filter).some((s) => s.instanceId === inst.instanceId)) continue
                    if (aura.refreshedOnly === true && inst.isRested) continue
                    if (aura.summonedByFilter !== undefined && inst.summonedBy !== aura.summonedByFilter) continue
                    if (aura.reductionColorsAtLeast !== undefined && reductionColorCount(inst.cardId) < aura.reductionColorsAtLeast) continue
                    if (aura.costMaxFilter !== undefined && !instAllCosts(inst).some((c) => c <= aura.costMaxFilter!)) continue
                    if (aura.teamFilter !== undefined && !(getCard(inst.cardId).team ?? []).includes(aura.teamFilter)) continue
                    if (aura.keishoFilter && !getCard(inst.cardId).effects.some((e) => e.kind === "exTrashReduction")) continue
                }
                if (fCheck.stripped && !matchesTarget(view, ownerPid, inst, fCheck.stripped, source.instanceId)) continue
                if (effect.uniqueByName) {
                    const key = `${srcCard.name}|${effect.id}`
                    if (uniqueKeys.has(key)) continue
                    uniqueKeys.add(key)
                }

                const evalAura: AuraDef = condBattle
                    ? (() => {
                          const copy: AuraDef = { ...aura }
                          const nextCond = stripSelfInBattle(aura.condition)
                          if (nextCond === undefined) delete copy.condition
                          else copy.condition = nextCond
                          return copy
                      })()
                    : aura
                const amount = auraAmount(view, ownerPid, evalAura, inst, srcCard.type, source, { duringBattleCompare: true })
                if (suppressedBpPlus && amount > 0) continue
                bp += amount
            }
        }

        if (!suppressedBpPlus && !instEffectsSuppressed(inst)) {
            for (const src of [inst, ...braves]) {
                if (instEffectsSuppressed(src)) continue
                const srcLv = src.instanceId === inst.instanceId ? lv : currentLevel(src).level
                const srcCard = getCard(src.cardId)
                for (const e of srcCard.effects) {
                    if (e.kind !== "triggered") continue
                    const matchesRole =
                        role === "attacker"
                            ? e.trigger === "onAttack" || e.trigger === "onBattleStart" || (e.trigger as string) === "onBattle"
                            : e.trigger === "onBlock" || e.trigger === "onBattleStart" || (e.trigger as string) === "onBattle"
                    if (!matchesRole) continue
                    if (!effectActiveAtLevel(e.levels, srcLv)) continue
                    if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, ownerPid, inst, e)) continue
                    if (src !== inst && e.hostKinds !== undefined && !e.hostKinds.includes(hostKindOf(view, ownerPid, inst))) continue
                    if (!combinedBraveColorsOk(mine, src, e.combinedBraveColors)) continue
                    if (e.condition !== undefined) continue
                    if (e.oncePerTurn && src.triggeredUsedTurn?.[e.id] === view.turn) continue
                    if (e.turn !== undefined && e.turn !== (role === "attacker" ? "own" : "opponent")) continue
                    if (triggerStopped(view, ownerPid, inst, e.trigger)) continue

                    for (const leaf of unwrapSequence(e.action)) {
                        if (leaf.type !== "timedEffect") continue
                        const applies =
                            leaf.target === "self" ||
                            (leaf.side === "own" && (!leaf.filter || matchesTarget(view, ownerPid, inst, leaf.filter as ResolvedTargetFilter, src.instanceId)))
                        if (!applies || !Array.isArray(leaf.content)) continue
                        for (const item of leaf.content as { type: string; amount?: number; amountCounter?: unknown }[]) {
                            if (item.type !== "bp") continue
                            let add = 0
                            if (item.amountCounter !== undefined) {
                                try {
                                    add = (item.amount ?? 0) * countAuraCounter(view, ownerPid, item.amountCounter as AuraCounter, inst, srcCard.type)
                                } catch {
                                    add = 0
                                }
                            } else {
                                add = item.amount ?? 0
                            }
                            if (add > 0) bp += add
                        }
                    }
                }
            }
        }
    }

    return Math.max(0, bp)
}

// ---- (B) 二部マッチングによる厳密最小保証ダメージ ----

function kyoshuLimitOnView(view: GameView, owner: PlayerId, self: CardInstance): number {
    let staticLimit = 0
    for (const src of [self, ...bravesOf(view.players[owner], self)]) {
        const srcLevel = currentLevel(src).level
        const entry = getCard(src.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === "kyoshu" &&
                effectActiveAtLevel(e.levels, srcLevel) &&
                (src === self || e.hostKinds === undefined || e.hostKinds.includes(hostKindOf(view, owner, self))),
        )
        if (entry && entry.kind === "keyword") staticLimit = Math.max(staticLimit, entry.count ?? 1)
    }
    const timedLimit = Math.max(0, ...timedKeywords(view, self).filter((k) => k.keyword === "kyoshu").map((k) => k.count ?? 1))
    return Math.max(staticLimit, timedLimit, continuousKeywordGrantCount(view, owner, self, "kyoshu"))
}

function canSelfRefreshOnTrigger(view: GameView, ownerPid: PlayerId, inst: CardInstance, trigger: "onAttack" | "onBlock"): boolean {
    if (instEffectsSuppressed(inst)) return false
    if (inst.noRefreshUntilOwnEndSteps && inst.noRefreshUntilOwnEndSteps > 0) return false
    const cardType = getCard(inst.cardId).type
    if (refreshBlockedByRule(view, ownerPid, inst, { by: "effect", sourceType: cardType })) return false
    const player = view.players[ownerPid]
    for (const src of [inst, ...bravesOf(player, inst)]) {
        if (instEffectsSuppressed(src)) continue
        const lv = currentLevel(src).level
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "triggered" || e.trigger !== trigger) continue
            if (!effectActiveAtLevel(e.levels, lv)) continue
            if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, ownerPid, inst, e)) continue
            if (src !== inst && e.hostKinds !== undefined && !e.hostKinds.includes(hostKindOf(view, ownerPid, inst))) continue
            if (!combinedBraveColorsOk(player, src, e.combinedBraveColors)) continue
            if (e.condition !== undefined) continue
            if (e.oncePerTurn && src.triggeredUsedTurn?.[e.id] === view.turn) continue
            if (e.oncePerGameByName && (player.onceByNameUsed?.[getCard(src.cardId).name] ?? 0) > 0) continue
            if (triggerStopped(view, ownerPid, inst, trigger)) continue
            for (const leaf of unwrapSequence(e.action)) {
                if (leaf.type === "refresh" && leaf.target === "self") return true
            }
        }
    }
    return false
}

function hasNoRestWhenBlocking(view: GameView, ownerPid: PlayerId, inst: CardInstance): boolean {
    return activeConstraints(view, ownerPid, inst).some(
        // __eid は coverage:effects がカードデータに足す計測用の印なので、空の filter でも付いていることがある
        (c) => c.type === "noRestWhenBlocking" && Object.keys(c.filter).every((k) => k === "__eid"),
    )
}

function funsaiBonusOnView(view: GameView, ownerPid: PlayerId): number {
    let total = 0
    const opp = otherPlayer(ownerPid)
    for (const source of view.players[ownerPid].field.spirits.concat(
        view.players[ownerPid].field.ultimates,
        nexusInstances(view.players[ownerPid]),
        view.players[ownerPid].field.combinedBraves,
        view.players[ownerPid].turnVirtualInstances,
        view.players[ownerPid].battleVirtualInstances,
        view.players[ownerPid].gameVirtualInstances,
        view.players[ownerPid].field.magics,
    )) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "funsaiBonus") continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!entryActive(view, ownerPid, source, effect, level)) continue
            if (effect.phaseTurn) {
                const { phase, turn } = effect.phaseTurn
                if (view.phase !== phase) continue
                if (turn === "own" && ownerPid !== view.turnPlayer) continue
                if (turn === "opponent" && ownerPid === view.turnPlayer) continue
            }
            total += effect.amountPerSymbolColor
                ? countSymbols(view.players[ownerPid], [effect.amountPerSymbolColor])
                : effect.amountPerBurstCount
                  ? (view.players[ownerPid].burstSet ? 1 : 0) + (view.players[opp].burstSet ? 1 : 0)
                  : (effect.amount ?? 0)
        }
    }
    return total
}

function onAttackMillCount(view: GameView, ownerPid: PlayerId, inst: CardInstance, attackCount: number): number {
    if (instEffectsSuppressed(inst)) return 0
    const player = view.players[ownerPid]
    let total = 0
    for (const src of [inst, ...bravesOf(player, inst)]) {
        if (instEffectsSuppressed(src)) continue
        const lv = currentLevel(src).level
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "triggered" || e.trigger !== "onAttack") continue
            if (!effectActiveAtLevel(e.levels, lv)) continue
            if (!combinedBraveEntryOk(src, e) || !combinedGateOk(view, ownerPid, inst, e)) continue
            if (src !== inst && e.hostKinds !== undefined && !e.hostKinds.includes(hostKindOf(view, ownerPid, inst))) continue
            if (!combinedBraveColorsOk(player, src, e.combinedBraveColors)) continue
            if (e.condition !== undefined) continue
            if (e.oncePerTurn && src.triggeredUsedTurn?.[e.id] === view.turn) continue
            if (triggerStopped(view, ownerPid, inst, "onAttack")) continue
            const times = e.oncePerTurn ? 1 : attackCount
            for (const leaf of unwrapSequence(e.action)) {
                if (leaf.type === "discard" && leaf.from === "deck" && leaf.side === "opponent" && leaf.downTo === undefined && typeof leaf.count === "number" && leaf.countCounter === undefined) {
                    total += leaf.count * times
                }
            }
        }
    }
    return total
}

function defenderCoreBudgets(view: GameView, defenderPid: PlayerId): { normalReserve: number; totalPayable: number } {
    const def = view.players[defenderPid]
    const normalReserve = Math.max(0, def.reserve - (def.soulCore?.zone === "reserve" ? 1 : 0))
    const fieldSpare =
        battlers(def).reduce((s, x) => s + Math.max(0, x.cores - instMinLevelCores(x)), 0) +
        def.field.nexuses.reduce((s, n) => s + n.cores, 0)
    return { normalReserve, totalPayable: def.reserve + fieldSpare }
}

type AttackSlot = {
    attacker: CardInstance | undefined
    symbols: number
    payNeed: number
    reserveToll: number
    req1Edges: number[]
    reqMultiEdges: { nodeIdx: number; req: number }[]
}

export function computeGuaranteedDamage(
    view: GameView,
    attackerPid: PlayerId,
    attackers: CardInstance[],
    defenderPid: PlayerId,
    blockers: CardInstance[],
    extraVanillaAttackers = 0,
): { guaranteedDamage: number; millTotal: number; millLethal: boolean } {
    const slots: AttackSlot[] = []
    let remainingNexuses = view.players[attackerPid].field.nexuses.filter((n) => !n.isRested).length
    const deckMillBlocked = deckMillBlockedByRule(view, defenderPid, true)
    const funsaiBonus = deckMillBlocked ? 0 : funsaiBonusOnView(view, attackerPid)
    let millTotal = 0

    for (const a of attackers) {
        const sym = instanceSymbolCount(a)
        const lifeBlocked = a.lifeDamageNegatedFor === defenderPid
        let extraAttacks = 0
        if (spiritHasKeywordOrLabel(view, attackerPid, a, "kyoshu")) {
            const cardType = getCard(a.cardId).type
            const canRefresh =
                !(a.noRefreshUntilOwnEndSteps && a.noRefreshUntilOwnEndSteps > 0) &&
                !refreshBlockedByRule(view, attackerPid, a, { by: "effect", sourceType: cardType })
            if (canRefresh && remainingNexuses > 0) {
                const limit = kyoshuLimitOnView(view, attackerPid, a)
                const used = a.kyoshuUsed?.turn === view.turn ? a.kyoshuUsed.count : 0
                const kyoshuCount = Math.min(remainingNexuses, Math.max(0, limit - used))
                remainingNexuses -= kyoshuCount
                extraAttacks += kyoshuCount
            }
        }
        if (canSelfRefreshOnTrigger(view, attackerPid, a, "onAttack")) {
            extraAttacks += 1
        }
        const totalAttacks = 1 + extraAttacks

        if (sym > 0 && !lifeBlocked) {
            const payNeed = blockPayCost(view, attackerPid, a) + blockFieldCoreTollCount(view, a)
            const reserveToll = blockReserveToTrashCount(view, attackerPid, a)
            for (let k = 0; k < totalAttacks; k++) {
                slots.push({ attacker: a, symbols: sym, payNeed, reserveToll, req1Edges: [], reqMultiEdges: [] })
            }
        }
        if (!deckMillBlocked) {
            if (spiritHasKeywordOrLabel(view, attackerPid, a, "funsai")) {
                // 期間つき付与（BSC32-039）は指定された個体だけ。シンボル数は今の盤面で数える
                const timedBonus = timedContentsOn(view, a).reduce((n, c) => (c.type === "funsaiMillBonusPerSymbol" ? n + countSymbols(view.players[attackerPid], [c.color]) : n), 0)
                millTotal += (currentLevel(a).level + funsaiBonus + timedBonus) * totalAttacks
            }
            millTotal += onAttackMillCount(view, attackerPid, a, totalAttacks)
        }
    }

    for (let i = 0; i < extraVanillaAttackers; i++) {
        slots.push({ attacker: undefined, symbols: 1, payNeed: 0, reserveToll: 0, req1Edges: [], reqMultiEdges: [] })
    }

    const millLethal = !deckMillBlocked && millTotal > 0 && millTotal >= view.players[defenderPid].deckCount
    if (slots.length === 0) return { guaranteedDamage: 0, millTotal, millLethal }

    slots.sort((a, b) => b.symbols - a.symbols)

    // 無条件ブロック時回復・非疲労ブロック制約持ちだけ最大2回ブロック可能なノードとして展開する
    const nodes: { inst: CardInstance }[] = []
    for (const b of blockers) {
        nodes.push({ inst: b })
        if (canSelfRefreshOnTrigger(view, defenderPid, b, "onBlock") || hasNoRestWhenBlocking(view, defenderPid, b)) {
            nodes.push({ inst: b })
        }
    }

    for (const slot of slots) {
        for (let ni = 0; ni < nodes.length; ni++) {
            const b = nodes[ni]!.inst
            if (canBlock(view, defenderPid, b, attackerPid, slot.attacker) !== null) continue
            const req = slot.attacker ? blockRequiredCount(view, attackerPid, slot.attacker, b) : 1
            if (req <= 1) slot.req1Edges.push(ni)
            else slot.reqMultiEdges.push({ nodeIdx: ni, req })
        }
    }

    const budgets = defenderCoreBudgets(view, defenderPid)
    let remNormalReserve = budgets.normalReserve
    let remTotalPayable = budgets.totalPayable
    const canAfford = (slot: AttackSlot) =>
        remNormalReserve >= slot.reserveToll && remTotalPayable >= slot.reserveToll + slot.payNeed
    const spendAfford = (slot: AttackSlot) => {
        remNormalReserve -= slot.reserveToll
        remTotalPayable -= slot.reserveToll + slot.payNeed
    }

    const matchBlocker = new Array<number>(nodes.length).fill(-1)
    const slotMatched = new Array<boolean>(slots.length).fill(false)

    // req === 1 のペアはシンボル降順で Kuhn の増加道法を回し、最大重みマッチングを求める
    const tryKuhn = (sIdx: number, visited: boolean[]): boolean => {
        for (const u of slots[sIdx]!.req1Edges) {
            if (visited[u]) continue
            visited[u] = true
            const prev = matchBlocker[u]!
            if (prev === -1 || tryKuhn(prev, visited)) {
                matchBlocker[u] = sIdx
                return true
            }
        }
        return false
    }

    for (let s = 0; s < slots.length; s++) {
        const slot = slots[s]!
        if (slot.req1Edges.length === 0 || !canAfford(slot)) continue
        const visited = new Array<boolean>(nodes.length).fill(false)
        if (tryKuhn(s, visited)) {
            slotMatched[s] = true
            spendAfford(slot)
        }
    }

    // req >= 2 のスロットは、残余の有効ブロッカーが異なる個体で req 体以上あるときのみ消費して止める
    for (let s = 0; s < slots.length; s++) {
        const slot = slots[s]!
        if (slotMatched[s] || slot.reqMultiEdges.length === 0 || !canAfford(slot)) continue
        const seenInst = new Set<string>()
        const avail: { nodeIdx: number; req: number }[] = []
        for (const edge of slot.reqMultiEdges) {
            if (matchBlocker[edge.nodeIdx] !== -1) continue
            const id = nodes[edge.nodeIdx]!.inst.instanceId
            if (seenInst.has(id)) continue
            seenInst.add(id)
            avail.push(edge)
        }
        avail.sort((a, b) => a.req - b.req)
        let need = 0
        let picked: number[] = []
        for (let k = 0; k < avail.length; k++) {
            need = Math.max(need, avail[k]!.req)
            picked.push(avail[k]!.nodeIdx)
            if (picked.length >= need) break
        }
        if (picked.length > 0 && picked.length >= need) {
            for (const ni of picked) matchBlocker[ni] = s
            slotMatched[s] = true
            spendAfford(slot)
        }
    }

    let guaranteedDamage = 0
    for (let s = 0; s < slots.length; s++) {
        if (!slotMatched[s]) guaranteedDamage += slots[s]!.symbols
    }
    return { guaranteedDamage, millTotal, millLethal }
}

// ---- 補助述語（corePlan.ts と共用） ----

const CONTINUOUS_SUPPORT_KINDS = new Set([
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
    "symbolAddGrant",
])

export function hasContinuousSupportEffect(inst: CardInstance, levelOverride?: number): boolean {
    const lv = levelOverride ?? currentLevel(inst).level
    for (const e of getCard(inst.cardId).effects) {
        const levels = (e as { levels?: number[] | null }).levels ?? null
        if (!effectActiveAtLevel(levels, lv)) continue
        if (e.kind === "aura" && e.aura.target === "ownAll") return true
        if (CONTINUOUS_SUPPORT_KINDS.has(e.kind)) return true
    }
    return false
}

export function canWinCombatAgainstBlockers(
    view: GameView,
    me: PlayerId,
    attacker: CardInstance,
    attackerLevelOverride?: number,
): boolean {
    const opp = otherPlayer(me)
    const theirs = view.players[opp]
    const simAttacker = attackerLevelOverride !== undefined ? { ...attacker } : attacker
    if (attackerLevelOverride !== undefined) {
        const lvDef = instLevels(attacker).find((l) => l.level === attackerLevelOverride)
        if (lvDef) simAttacker.cores = lvDef.cores
    }

    const validBlockers = battlers(theirs).filter((b) => canBlock(view, opp, b, me, simAttacker) === null)
    if (validBlockers.length === 0) return true

    const payNeed = blockPayCost(view, me, simAttacker) + blockFieldCoreTollCount(view, simAttacker)
    const reserveToll = blockReserveToTrashCount(view, me, simAttacker)
    if (payNeed > 0 || reserveToll > 0) {
        const budgets = defenderCoreBudgets(view, opp)
        if (budgets.normalReserve < reserveToll || budgets.totalPayable < reserveToll + payNeed) {
            return true
        }
    }

    const req1Blockers: CardInstance[] = []
    const reqMultiBlockers: { inst: CardInstance; req: number }[] = []
    for (const b of validBlockers) {
        const req = blockRequiredCount(view, me, simAttacker, b)
        if (req <= 1) req1Blockers.push(b)
        else reqMultiBlockers.push({ inst: b, req })
    }

    const effectiveBlockers = [...req1Blockers]
    if (reqMultiBlockers.length >= 2) {
        const minReq = Math.min(...reqMultiBlockers.map((x) => x.req))
        if (reqMultiBlockers.length >= minReq) {
            for (const x of reqMultiBlockers) effectiveBlockers.push(x.inst)
        }
    }

    if (effectiveBlockers.length === 0) return true
    const myBp = combatBp(view, me, attacker, "attacker", attackerLevelOverride)
    return effectiveBlockers.every((b) => myBp > combatBp(view, opp, b, "blocker"))
}

// ---- (C) 手札フラッシュの攻防補助解析と戦術計画 ----

type FlashOffenseOption = {
    cost: number
    clearIds: Set<string>
    clearCount: number
    refreshIds: Set<string>
    refreshCount: number
}

function flattenActiveFlashLeaves(view: GameView, me: PlayerId, actions: EffectAction[], out: Record<string, any>[] = []): Record<string, any>[] {
    for (const a of actions) {
        const x = a as Record<string, any>
        if (x.type === "sequence" || x.type === "simultaneous") {
            if (Array.isArray(x.actions)) flattenActiveFlashLeaves(view, me, x.actions, out)
        } else if (x.type === "if") {
            const c = x.cond as Record<string, any> | undefined
            if (c?.count && typeof c.count.ownColorSymbols === "string" && typeof c.atLeast === "number") {
                if (countSymbols(view.players[me], [c.count.ownColorSymbols as Color]) >= c.atLeast) {
                    flattenActiveFlashLeaves(view, me, [x.then], out)
                } else if (x.else) {
                    flattenActiveFlashLeaves(view, me, [x.else], out)
                }
            } else if (c?.count === "ownSymbolColors" && typeof c.atLeast === "number") {
                if (ownSymbolColorCount(view.players[me]) >= c.atLeast) {
                    flattenActiveFlashLeaves(view, me, [x.then], out)
                } else if (x.else) {
                    flattenActiveFlashLeaves(view, me, [x.else], out)
                }
            } else if (!c?.last && !c?.lastMoved && !c?.lastDestroyed && !c?.paidWithSoulCore) {
                flattenActiveFlashLeaves(view, me, [x.then], out)
            }
        } else if (x.type === "pay") {
            flattenActiveFlashLeaves(view, me, [x.then], out)
        } else {
            out.push(x)
        }
    }
    return out
}

function analyzeHandFlashSupport(view: GameView, me: PlayerId): { maxReserveBpBonus: number; offenseOptions: FlashOffenseOption[] } {
    const opp = otherPlayer(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const payable = defenderCoreBudgets(view, me).totalPayable
    const reservePool = mine.reserve + mine.field.nexuses.reduce((s, n) => s + n.cores, 0)
    // 裏向きの手元も自分のカードとして候補に入れる（#2559）。裏向きは本来のマジックだけ使用でき（Q655）、
    // コストも裏向き手元からの使用として数える
    const entries: { cardId: string; zone: "hand" | "tegamoto" | "tegamotoFaceDown" }[] = [
        ...(mine.hand ?? []).map((cardId) => ({ cardId, zone: "hand" as const })),
        ...mine.tegamoto.map((cardId) => ({ cardId, zone: "tegamoto" as const })),
        ...(mine.tegamotoFaceDown ?? []).map((cardId) => ({ cardId, zone: "tegamotoFaceDown" as const })),
    ]

    let maxReserveBpBonus = 0
    const offenseOptions: FlashOffenseOption[] = []
    const seen = new Set<string>()

    for (const { cardId, zone } of entries) {
        const key = `${cardId}:${zone}`
        if (seen.has(key)) continue
        seen.add(key)

        const card = getCard(cardId)
        if (zone === "tegamotoFaceDown" ? card.type !== "magic" : !isMagicCard(card, zone, view, me)) continue
        const fl = magicEffectsOf(card, view, me).filter((e) => e.timing === "flash")
        if (fl.length === 0) continue

        const cost = effectiveCost(view, me, card, false, [], false, zone === "hand", false, zone === "hand" ? undefined : zone, undefined, true)
        if (cost > payable) continue

        const actions = fl.map((e) => e.action)
        const tags = tagsOfAction(actions)
        if (tags.bpPlus > 0 && cost <= reservePool) {
            maxReserveBpBonus = Math.max(maxReserveBpBonus, tags.bpPlus)
        }

        const leaves = flattenActiveFlashLeaves(view, me, actions)
        const locksAttack = leaves.some(
            (x) =>
                x.type === "timedEffect" &&
                (x.target === "lastTargets" || x.side === "own") &&
                Array.isArray(x.content) &&
                x.content.some((c: Record<string, any>) => c.type === "cantAttack"),
        )

        const srcColors = magicEffectiveColors(view, me, card)
        const clearIds = new Set<string>()
        let clearCount = 0
        const refreshIds = new Set<string>()
        let refreshCount = 0

        for (const x of leaves) {
            if ((x.type === "exhaust" || x.type === "heavyExhaust" || x.type === "destroy" || x.type === "return") && x.side !== "own" && x.target !== "self" && x.nexus !== "only" && !x.nexusOnly && !x.asCost) {
                const op = x.type === "destroy" ? "destroy" : x.type === "return" ? "bounce" : "exhaust"
                const scope: "targeted" | "area" = x.all === true ? "area" : "targeted"
                const bounceTo = x.to === "deckTop" || x.to === "deckBottom" ? "deck" : "hand"
                const pierce = (x.pierce as Pierce | null | undefined) ?? null
                const cands = fieldCandidates(theirs, x.filter as { kinds?: ("spirit" | "ultimate")[] } | undefined).filter((t) => {
                    if (isTrashWaiting(t)) return false
                    if (op === "exhaust" && (x.type === "heavyExhaust" ? t.heavyRested : t.isRested)) return false
                    if (boardResistanceAgainst(view, opp, t, { op, scope, actorPid: me, sourceType: "magic", sourceColors: srcColors, ...(pierce !== null ? { pierce } : {}) }) !== null) return false
                    if (op === "destroy" && !pierces(pierce, null) && (hasDestroyImmunity(view, opp, t, "magic", me) || hasTimedEffectDestroyImmunity(view, opp, t, me))) return false
                    if (op === "bounce" && !pierces(pierce, null) && hasBounceImmunity(view, opp, t, "magic", bounceTo)) return false
                    if (op === "exhaust" && !pierces(pierce, null) && isExhaustImmuneOnBoard(view, opp, t, "magic")) return false
                    if (x.budget && typeof x.budget.amount === "number" && x.budget.counter === undefined) {
                        if (x.budget.by === "bp" && effectiveBp(view, opp, t) > x.budget.amount) return false
                        if (x.budget.by === "bpIgnoringBraves" && effectiveBp(view, opp, t, { ignoreBraveBp: true }) > x.budget.amount) return false
                        if (x.budget.by === "cost" && instBaseCost(t) > x.budget.amount) return false
                        if (x.budget.by === "costIgnoringBraves" && instCostWithoutBraves(t) > x.budget.amount) return false
                        if (x.budget.by === "symbols" && instanceSymbolCount(t) > x.budget.amount) return false
                    }
                    try {
                        return matchesTarget(view, opp, t, x.filter as ResolvedTargetFilter | undefined)
                    } catch {
                        return false
                    }
                })
                if (cands.length > 0) {
                    for (const c of cands) clearIds.add(c.instanceId)
                    const add = x.all === true || x.count === "any" ? cands.length : typeof x.count === "number" ? x.count : 1
                    clearCount += Math.min(cands.length, add)
                }
            } else if (x.type === "refresh" && x.target !== "self" && !locksAttack) {
                const cands = fieldCandidates(mine, x.filter as { kinds?: ("spirit" | "ultimate")[] } | undefined).filter((s) => {
                    if (isTrashWaiting(s)) return false
                    if (refreshBlockedByRule(view, me, s, { by: "effect", sourceType: "magic" })) return false
                    try {
                        return matchesTarget(view, me, s, x.filter as ResolvedTargetFilter | undefined)
                    } catch {
                        return false
                    }
                })
                if (cands.length > 0) {
                    for (const c of cands) refreshIds.add(c.instanceId)
                    const add = x.all === true ? cands.length : typeof x.count === "number" ? x.count : 1
                    refreshCount += Math.min(cands.length, add)
                }
            }
        }

        if (clearCount > 0 || refreshCount > 0) {
            offenseOptions.push({ cost, clearIds, clearCount, refreshIds, refreshCount })
        }
    }

    return { maxReserveBpBonus, offenseOptions }
}

export type TacticalAttackPlan = {
    lethal: boolean
    desperate: boolean
    allowed: Set<string>
}

export function planTacticalAttacks(view: GameView, me: PlayerId, attackerIds: string[]): TacticalAttackPlan {
    const opp = otherPlayer(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const attackers = attackerIds
        .map((id) => battlers(mine).find((s) => s.instanceId === id))
        .filter((s): s is CardInstance => s !== undefined)

    const currentDmg = computeGuaranteedDamage(view, me, attackers, opp, battlers(theirs))
    const directLethal = currentDmg.guaranteedDamage >= theirs.life || currentDmg.millLethal
    const flashSupport = !directLethal && attackers.length > 0 ? analyzeHandFlashSupport(view, me) : { maxReserveBpBonus: 0, offenseOptions: [] }
    const reserveAndNexusPool = mine.reserve + mine.field.nexuses.reduce((s, n) => s + n.cores, 0)

    // 手札のフラッシュ（ストームアタック・疲労・除去・回復）をアタック宣言後フラッシュで撃てば今ターン確定リーサルに届くか
    let flashLethal = false
    if (!directLethal && flashSupport.offenseOptions.length > 0) {
        const oppBlockersSorted = [...battlers(theirs)].sort((a, b) => combatBp(view, opp, b, "blocker") - combatBp(view, opp, a, "blocker"))
        const myAttackersBySym = [...attackers].sort((a, b) => instanceSymbolCount(b) - instanceSymbolCount(a))
        for (const opt of flashSupport.offenseOptions) {
            if (opt.cost > reserveAndNexusPool) continue
            let remClear = opt.clearCount
            const simBlockers = oppBlockersSorted.filter((b) => {
                if (remClear > 0 && opt.clearIds.has(b.instanceId)) {
                    remClear--
                    return false
                }
                return true
            })
            const extraRefreshed: CardInstance[] = []
            let remRef = opt.refreshCount
            for (const a of myAttackersBySym) {
                if (remRef <= 0) break
                if (opt.refreshIds.has(a.instanceId) && instanceSymbolCount(a) > 0) {
                    extraRefreshed.push(a)
                    remRef--
                }
            }
            const simDmg = computeGuaranteedDamage(view, me, [...attackers, ...extraRefreshed], opp, simBlockers)
            if (simDmg.guaranteedDamage >= theirs.life || simDmg.millLethal) {
                flashLethal = true
                break
            }
        }
    }

    if (directLethal || flashLethal) {
        const deckMillBlocked = deckMillBlockedByRule(view, opp, true)
        const allowed = new Set(
            attackers
                .filter((a) => {
                    if (instanceSymbolCount(a) > 0 && a.lifeDamageNegatedFor !== opp) return true
                    if (currentDmg.millLethal && !deckMillBlocked) {
                        return spiritHasKeywordOrLabel(view, me, a, "funsai") || onAttackMillCount(view, me, a, 1) > 0
                    }
                    return false
                })
                .map((a) => a.instanceId),
        )
        return { lethal: true, desperate: false, allowed }
    }

    // 次の相手ターンのアタッカー群（重疲労以外は回復する＋このターンのアタックで相手に渡すライフコアに応じた追加召喚見込み）
    const oppReadyAttackers = battlers(theirs)
        .filter((s) => !s.heavyRested)
        .map((s) => ({ ...s, isRested: false }))
    const oppHand = theirs.handCount ?? theirs.hand?.length ?? 0

    // 自分が1体もアタックせず現在の守り手を残しても相手の場の実在バトラーだけで削り切られるなら全員突撃
    const staticDefense = computeGuaranteedDamage(view, opp, oppReadyAttackers, me, battlers(mine))
    if (staticDefense.guaranteedDamage >= mine.life) {
        const allHitting = new Set(
            attackers.filter((a) => instanceSymbolCount(a) > 0 && a.lifeDamageNegatedFor !== opp).map((a) => a.instanceId),
        )
        return { lethal: false, desperate: true, allowed: allHitting }
    }

    // 評価値・打点貢献が高いアタッカーから順に判定する
    const sorted = [...attackers].sort((a, b) => {
        const symDiff = instanceSymbolCount(b) - instanceSymbolCount(a)
        if (symDiff !== 0) return symDiff
        const bpDiff = combatBp(view, me, b, "attacker") - combatBp(view, me, a, "attacker")
        if (bpDiff !== 0) return bpDiff
        return Number(hasContinuousSupportEffect(a)) - Number(hasContinuousSupportEffect(b))
    })

    const allowed = new Set<string>()
    const refreshesAfterAttack = new Set<string>(
        battlers(mine).filter((s) => canSelfRefreshOnTrigger(view, me, s, "onAttack")).map((s) => s.instanceId),
    )

    for (const a of sorted) {
        if (instanceSymbolCount(a) <= 0 || a.lifeDamageNegatedFor === opp) continue

        let winsOrFlashClears = canWinCombatAgainstBlockers(view, me, a)
        let refreshedByCompoundSpell = false
        if (!winsOrFlashClears && allowed.size === 0) {
            const myBp = combatBp(view, me, a, "attacker")
            const losingBlockers = battlers(theirs).filter(
                (b) => canBlock(view, opp, b, me, a) === null && combatBp(view, opp, b, "blocker") >= myBp,
            )
            // ストームアタック・ブリッツオーダー等の「相手干渉＋味方回復」複合フラッシュをメインから温存している場合は、アタック宣言からフラッシュで打開する
            const canCompoundBreak = flashSupport.offenseOptions.some(
                (opt) =>
                    opt.cost <= reserveAndNexusPool &&
                    opt.clearCount >= losingBlockers.length &&
                    opt.refreshCount >= 1 &&
                    opt.refreshIds.has(a.instanceId) &&
                    losingBlockers.every((b) => opt.clearIds.has(b.instanceId)),
            )
            const canPureClearBreak = flashSupport.offenseOptions.some(
                (opt) =>
                    opt.cost <= reserveAndNexusPool &&
                    opt.clearCount >= losingBlockers.length &&
                    losingBlockers.every((b) => opt.clearIds.has(b.instanceId)),
            )
            if (canCompoundBreak || canPureClearBreak) {
                winsOrFlashClears = true
                refreshedByCompoundSpell = canCompoundBreak
            }
        }
        if (!winsOrFlashClears) continue

        // allowed + a がアタックして相手にライフコアを渡した後の、相手次ターン展開力＋打点を防ぎ切れるか
        const nextAllowed = new Set(allowed)
        nextAllowed.add(a.instanceId)
        const fedCores = attackers
            .filter((x) => nextAllowed.has(x.instanceId) && x.lifeDamageNegatedFor !== opp)
            .reduce((sum, x) => sum + instanceSymbolCount(x), 0)
        const byCores = Math.floor((theirs.reserve + theirs.trashCores + 1 + fedCores) / 3)
        const extraCount = Math.min(Math.max(2, byCores), oppHand)

        const remainingBlockers = battlers(mine).map((s) => {
            if (!nextAllowed.has(s.instanceId)) return s
            if (refreshesAfterAttack.has(s.instanceId) || (refreshedByCompoundSpell && s.instanceId === a.instanceId)) {
                return { ...s, isRested: false }
            }
            return { ...s, isRested: true }
        })
        const oppNextDmg = computeGuaranteedDamage(view, opp, oppReadyAttackers, me, remainingBlockers, extraCount)
        if (oppNextDmg.guaranteedDamage < mine.life) {
            allowed.add(a.instanceId)
        }
    }

    // 横展開の頭数優位による中盤以降の膠着打破：相手の大型ブロッカー少数（1〜2体）だけで自軍4体以上が全員立ち止まっている場合、
    // 相手次ターンを耐える守り手を確実に残した上で軽量個体を含む余剰打点を送り出し、相手に「ライフか盤面か」の選択を迫る
    if (allowed.size === 0 && view.turn >= 6 && attackers.length >= 4) {
        const hitting = attackers.filter((a) => instanceSymbolCount(a) > 0 && a.lifeDamageNegatedFor !== opp)
        const oppWalls = battlers(theirs).filter((b) =>
            hitting.some((a) => canBlock(view, opp, b, me, a) === null),
        )
        const wallCount = oppWalls.length
        const cheapFodderCount = hitting.filter(
            (a) => !hasContinuousSupportEffect(a) && !instIsCombined(a) && instKind(a) !== "ultimate" && getCard(a.cardId).cost <= 4,
        ).length
        if (wallCount >= 1 && wallCount <= 2 && cheapFodderCount >= wallCount && hitting.length >= wallCount + 3) {
            const expendableSorted = [...hitting].sort((a, b) => {
                const sysDiff = Number(hasContinuousSupportEffect(a)) - Number(hasContinuousSupportEffect(b))
                if (sysDiff !== 0) return sysDiff
                const ultDiff = Number(instKind(a) === "ultimate") - Number(instKind(b) === "ultimate")
                if (ultDiff !== 0) return ultDiff
                const combDiff = Number(instIsCombined(a)) - Number(instIsCombined(b))
                if (combDiff !== 0) return combDiff
                return getCard(a.cardId).cost - getCard(b.cardId).cost || combatBp(view, me, a, "attacker") - combatBp(view, me, b, "attacker")
            })
            const wave = new Set<string>()
            for (const cand of expendableSorted) {
                if ((hasContinuousSupportEffect(cand) || instKind(cand) === "ultimate") && wave.size < wallCount) continue
                const nextWave = new Set(wave)
                nextWave.add(cand.instanceId)
                const fedCores = Math.max(
                    0,
                    hitting
                        .filter((x) => nextWave.has(x.instanceId))
                        .reduce((sum, x) => sum + instanceSymbolCount(x), 0) - wallCount,
                )
                const byCores = Math.floor((theirs.reserve + theirs.trashCores + 1 + fedCores) / 3)
                const extraCount = Math.min(Math.max(2, byCores), oppHand)
                const uprightKeepers = battlers(mine).filter((s) => !nextWave.has(s.instanceId))
                const oppNextDmg = computeGuaranteedDamage(view, opp, oppReadyAttackers, me, uprightKeepers, extraCount)
                if (oppNextDmg.guaranteedDamage < mine.life) {
                    wave.add(cand.instanceId)
                }
            }
            if (wave.size >= wallCount + 2) {
                for (const id of wave) allowed.add(id)
            }
        }
    }

    return { lethal: false, desperate: false, allowed }
}

function blockerUtilityScore(view: GameView, me: PlayerId, blocker: CardInstance, blockerBp: number, mode: "win" | "chomp"): number {
    const braves = bravesOf(view.players[me], blocker)
    const lv = currentLevel(blocker).level
    const hasTrigger = (trig: "onBlock" | "onBattleWin" | "onBattleDestroy" | "onDestroy") =>
        [blocker, ...braves].some((src) =>
            getCard(src.cardId).effects.some(
                (e) =>
                    e.kind === "triggered" &&
                    e.trigger === trig &&
                    effectActiveAtLevel(e.levels, src === blocker ? lv : currentLevel(src).level),
            ),
        )

    if (mode === "win") {
        // 一方的に勝てる中ではブロック時効果持ち・低BP・単体を優先して使い、大型を温存する
        let score = -(blockerBp / 1000) - instanceSymbolCount(blocker) - (instIsCombined(blocker) ? 2 : 0)
        if (hasTrigger("onBlock") || hasTrigger("onBattleWin") || hasTrigger("onBattleDestroy")) score += 5
        return score
    }

    // チャンプブロック優先順位：『破壊時』持ち(+15) > 単体非効果低BP低シンボル > 場の効果持ち(-10) > 合体中(-15)
    let score = 0
    if (blocker.destroyAtBattleEnd) score += 20
    if (hasTrigger("onDestroy")) score += 15
    if (hasContinuousSupportEffect(blocker)) score -= 10
    if (instIsCombined(blocker)) score -= 15
    score -=
        (blockerBp / 1000) * 0.5 +
        instanceSymbolCount(blocker) * 3 +
        getCard(blocker.cardId).cost * 2.5 +
        Math.max(0, blocker.cores - 1) * 1.5
    return score
}

export function pickTacticalBlock(view: GameView, me: PlayerId, moves: AiMove[]): AiMove | null {
    const battle = view.battle
    const { attackerPid, defenderPid } = battleSides(view)
    if (!battle || defenderPid !== me) return null
    const opp = otherPlayer(me)
    const mine = view.players[me]
    const theirs = view.players[opp]
    const attacker = findCombatant(view.players[attackerPid], battle.attackerInstanceId)
    const takeLife = moves.find((m) => m.action.type === "takeLife")
    const blocks = moves.filter((m) => m.action.type === "block")
    if (blocks.length === 0) return takeLife ?? null
    if (!attacker) return takeLife ?? blocks[0]!

    const attackerBp = effectiveBp(view, attackerPid, attacker)
    const blockEntries = blocks
        .map((move) => {
            const id = (move.action as { instanceId: string }).instanceId
            const inst = findCombatant(mine, id)
            return inst ? { move, inst, bp: combatBp(view, me, inst, "blocker") } : null
        })
        .filter((x): x is { move: AiMove; inst: CardInstance; bp: number } => x !== null)

    if (blockEntries.length === 0) return takeLife ?? blocks[0]!

    // 1. 一方的に勝てるブロッカーがいれば最も温存価値が低い個体でブロック
    const winning = blockEntries
        .filter((e) => e.bp > attackerBp)
        .sort((a, b) => blockerUtilityScore(view, me, b.inst, b.bp, "win") - blockerUtilityScore(view, me, a.inst, a.bp, "win"))
    if (winning.length > 0) return winning[0]!.move

    if (!takeLife) {
        const sortedChomp = [...blockEntries].sort(
            (a, b) => blockerUtilityScore(view, me, b.inst, b.bp, "chomp") - blockerUtilityScore(view, me, a.inst, a.bp, "chomp"),
        )
        return sortedChomp[0]!.move
    }

    // 2. ライフで受けた場合の残り打点計算（現在のアタッカー自身がアタック時回復済みまたは【強襲】を残している場合も後続打点に含める）
    const attackerDamage = attacker.lifeDamageNegatedFor === me ? 0 : instanceSymbolCount(attacker)
    const remLife = mine.life - attackerDamage
    const restAttackers = battlers(theirs).filter((s) => !s.isRested && s.instanceId !== attacker.instanceId)
    const oppUnrestedNexuses = theirs.field.nexuses.filter((n) => !n.isRested).length
    const attackerUsedKyoshu = attacker.kyoshuUsed?.turn === view.turn ? attacker.kyoshuUsed.count : 0
    const attackerCanKyoshuAgain =
        spiritHasKeywordOrLabel(view, attackerPid, attacker, "kyoshu") &&
        oppUnrestedNexuses > 0 &&
        kyoshuLimitOnView(view, attackerPid, attacker) > attackerUsedKyoshu
    if (!attacker.isRested || attackerCanKyoshuAgain) {
        restAttackers.push({ ...attacker, isRested: false })
    }
    const restDmg = computeGuaranteedDamage(view, opp, restAttackers, me, battlers(mine))

    // 手札のフラッシュ BP+ でブロック後に逆転返り討ちできる場合、相手主力アタッカーに対してはブロックから入ってフラッシュで討ち取る
    const oppIsBigFinisher =
        instanceSymbolCount(attacker) >= 2 ||
        instIsCombined(attacker) ||
        instKind(attacker) === "ultimate" ||
        getCard(attacker.cardId).cost >= 6
    if (oppIsBigFinisher || remLife <= restDmg.guaranteedDamage + 1) {
        const { maxReserveBpBonus } = analyzeHandFlashSupport(view, me)
        if (maxReserveBpBonus > 0) {
            const trickWin = blockEntries
                .filter((e) => e.bp <= attackerBp && e.bp + maxReserveBpBonus > attackerBp)
                .sort((a, b) => blockerUtilityScore(view, me, b.inst, b.bp, "win") - blockerUtilityScore(view, me, a.inst, a.bp, "win"))
            if (trickWin.length > 0) return trickWin[0]!.move
        }
    }

    if (remLife > restDmg.guaranteedDamage) {
        // 例外（有利な相打ちトレード）：相手フィニッシャーと単体1シンボルの非システム個体が相打ちならブロック
        if (mine.life >= 3 && oppIsBigFinisher) {
            const goodTrade = blockEntries
                .filter(
                    (e) =>
                        e.bp === attackerBp &&
                        !instIsCombined(e.inst) &&
                        instanceSymbolCount(e.inst) === 1 &&
                        !hasContinuousSupportEffect(e.inst),
                )
                .sort((a, b) => blockerUtilityScore(view, me, b.inst, b.bp, "chomp") - blockerUtilityScore(view, me, a.inst, a.bp, "chomp"))
            if (goodTrade.length > 0) return goodTrade[0]!.move
        }
        return takeLife
    }

    // 3. 受けると負けるなら最も痛くないチャンプブロッカーを出す
    const chomp = [...blockEntries].sort(
        (a, b) => blockerUtilityScore(view, me, b.inst, b.bp, "chomp") - blockerUtilityScore(view, me, a.inst, a.bp, "chomp"),
    )
    return chomp[0]!.move
}
