// reviveOnDestroy.cost.coresToLeaving（FC2-5b・CB02-X06-2 / BS46-056-1 / G47-5・BS47-032-2）：
// 相手の効果でフィールドを離れる（破壊・消滅・手札/デッキ戻り）対象群へ、
// 自分のライフまたは創界神ネクサスのコアを配分し、コアを置いたうち stayKinds に合う個体だけをフィールドに残す。
import { battlers } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { restedByKind } from "../../../shared/rules/braveKind"
import { grandwalkerTakeableCores, matchingGrandwalkers } from "../../../shared/rules/grandwalker"
import { matchesTarget } from "../../../shared/rules/targetFilter"
import type { CardInstance, DestroyContext, EffectDef, GameState, PendingChoice, PlayerId } from "../type"
import { findBattler, findInstanceAnywhere, getCard, log, suspend } from "./GameState"
import { takeCoresFromGrandwalker } from "./grandwalker/cores"
import { takeLifeCores } from "./lifeCores"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { moveSoulCore, normalCoresOn, soulCoreInReserve, soulCoreOnInstance } from "./soulCore"

type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>
export type CoresToLeavingSpec = NonNullable<NonNullable<ReviveEffect["cost"]>["coresToLeaving"]>

function perTargetNeed(spec: CoresToLeavingSpec): number {
    return spec.perTarget === "any" ? 1 : spec.perTarget
}

function availableCores(state: GameState, pid: PlayerId, source: CardInstance | undefined, spec: CoresToLeavingSpec): number {
    if (spec.from === "ownLife") {
        const player = state.players[pid]
        if (player.life <= 0) return 0
        if (source && !canPayLife(state, lifeCostQuery(pid, 1, source))) return 0
        return player.life
    }
    if (spec.from === "ownReserve") {
        return state.players[pid].reserve
    }
    if (spec.from === "selfNexus") {
        if (!source || getCard(source.cardId).type !== "nexus") return 0
        return source.cores
    }
    const gws = matchingGrandwalkers(state, pid, spec.from.grandwalker, source ?? null)
    let total = 0
    for (const g of gws) {
        total += grandwalkerTakeableCores(state, g.pid, g.inst, "ownSpirit", pid)
    }
    return total
}

export function canPayCoresToLeaving(state: GameState, pid: PlayerId, source: CardInstance, spec: CoresToLeavingSpec): boolean {
    return availableCores(state, pid, source, spec) >= perTargetNeed(spec)
}

function takeCoresToTarget(
    state: GameState,
    pid: PlayerId,
    source: CardInstance | undefined,
    sourceName: string,
    spec: CoresToLeavingSpec,
    target: CardInstance,
    count: number,
): number {
    if (availableCores(state, pid, source, spec) < count) return 0
    const player = state.players[pid]
    if (spec.from === "ownLife") {
        if (player.life < count || (source && !canPayLife(state, lifeCostQuery(pid, count, source)))) return 0
        const { taken } = takeLifeCores(state, pid, count, "instance", { toInstanceId: target.instanceId })
        if (taken <= 0) return 0
        target.cores += taken
        if (source) recordLifeLoss(state, pid, taken, source, "cost")
        log(state, `${player.name}はライフのコア${taken}個を${getCard(target.cardId).name}に置いた。（残りライフ${player.life}）`)
        return taken
    }
    if (spec.from === "ownReserve") {
        if (player.reserve < count) return 0
        const takeSoul = soulCoreInReserve(player) && player.reserve === count
        player.reserve -= count
        target.cores += count
        if (takeSoul) moveSoulCore(player, { zone: "instance", instanceId: target.instanceId })
        log(state, `${player.name}はリザーブのコア${count}個を${getCard(target.cardId).name}に置いた。（残りリザーブ${player.reserve}）`)
        return count
    }
    if (spec.from === "selfNexus") {
        if (!source || source.cores < count) return 0
        const takeSoul = soulCoreOnInstance(player, source.instanceId) && normalCoresOn(player, source) < count
        const normalMove = takeSoul ? count - 1 : count
        if (normalMove > 0) {
            source.cores -= normalMove
            target.cores += normalMove
        }
        if (takeSoul) moveSoulCore(player, { zone: "instance", instanceId: target.instanceId }, source)
        log(state, `${player.name}は${sourceName}のコア${count}個を${getCard(target.cardId).name}に置いた。（残り${source.cores}個）`)
        return count
    }
    let remaining = count
    let totalTaken = 0
    while (remaining > 0) {
        const gws = matchingGrandwalkers(state, pid, spec.from.grandwalker, source ?? null).filter(
            (g) => grandwalkerTakeableCores(state, g.pid, g.inst, "ownSpirit", pid) > 0,
        )
        if (gws.length === 0) break
        const best = gws.reduce((acc, cur) =>
            grandwalkerTakeableCores(state, cur.pid, cur.inst, "ownSpirit", pid) > grandwalkerTakeableCores(state, acc.pid, acc.inst, "ownSpirit", pid) ? cur : acc,
        )
        const avail = grandwalkerTakeableCores(state, best.pid, best.inst, "ownSpirit", pid)
        const chunk = Math.min(remaining, avail)
        const moved = takeCoresFromGrandwalker(state, best.pid, best.inst, chunk, "ownSpirit", pid, target, sourceName)
        if (moved <= 0) break
        remaining -= moved
        totalTaken += moved
    }
    return totalTaken
}

function finishCoreDistribute(
    state: GameState,
    pid: PlayerId,
    sourceCardId: string,
    effect: ReviveEffect | undefined,
    spec: CoresToLeavingSpec | undefined,
    placedIds: string[],
    placedTotal: number,
    mode: "destroy" | "bounce",
): void {
    const player = state.players[pid]
    if (placedTotal > 0 && effect && spec) {
        noteCoverage(effect, "reviveOnDestroy")
        const sourceName = getCard(sourceCardId).name
        const leaveLabel = mode === "bounce" ? "手札/デッキに戻る代わりに" : "フィールドを離れる代わりに"
        for (const id of placedIds) {
            const inst = findBattler(player, id)
            if (!inst || !inst.waiting) continue
            const cardType = getCard(inst.cardId).type
            if (cardType !== "magic" && spec.stayKinds.includes(cardType)) {
                delete inst.waiting
                if ("rested" in effect.revived) inst.isRested = restedByKind(inst.cardId, effect.revived.rested)
                const stayed = "rested" in effect.revived ? (effect.revived.rested ? "疲労" : "回復") + "状態でフィールドに残った" : "同じ状態でフィールドに残った"
                log(state, `${player.name}の${getCard(inst.cardId).name}は、${sourceName}の効果で${leaveLabel}${stayed}。`)
            } else {
                // Q7574：アルティメット等 stayKinds 外にコアを置いてもフィールドには残せない
                log(state, `${player.name}の${getCard(inst.cardId).name}は、${sourceName}の効果でフィールドには残せない。`)
            }
        }
        if (spec.from === "ownLife" && settleLifeZero(state, pid) !== "lost") {
            fireLifeLostTriggers(state, pid, {
                lifeReduced: placedTotal,
                lifeLossCause: { pid, kind: "cost", sourceInst: null },
                ...(effect.cost?.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}),
            }, "ownFirst")
        }
    }
}

function suspendCoreDistribute(
    state: GameState,
    pid: PlayerId,
    sourceInstanceId: string,
    sourceCardId: string,
    effectId: string,
    spec: CoresToLeavingSpec,
    candidates: string[],
    placedIds: string[],
    placedTotal: number,
    mode: "destroy" | "bounce",
    opts?: { declined?: string[]; order?: string[]; context?: DestroyContext; queueEvent?: string },
): void {
    const source = findInstanceAnywhere(state, sourceInstanceId)
    const remCores = availableCores(state, pid, source, spec)
    const sourceName = getCard(sourceCardId).name
    const prompt =
        spec.from === "ownLife"
            ? placedTotal === 0
                ? `${sourceName}：ライフのコアを置くスピリットを選んでください（残りライフ${remCores}）`
                : `${sourceName}：さらにライフのコアを置くスピリットを選んでください（残りライフ${remCores}）`
            : spec.from === "ownReserve"
              ? placedTotal === 0
                  ? `${sourceName}：リザーブのコアを置く対象を選んでください（残りリザーブ${remCores}）`
                  : `${sourceName}：さらにリザーブのコアを置く対象を選んでください（残りリザーブ${remCores}）`
              : spec.from === "selfNexus"
                ? placedTotal === 0
                    ? `${sourceName}：このネクサスのコアを置く対象を選んでください（残りコア${remCores}）`
                    : `${sourceName}：さらにこのネクサスのコアを置く対象を選んでください（残りコア${remCores}）`
                : placedTotal === 0
                  ? `${sourceName}：創界神のコアを置く対象を選んでください（残りコア${remCores}）`
                  : `${sourceName}：さらに創界神のコアを置く対象を選んでください（残りコア${remCores}）`
    const selectable = typeof spec.perTarget === "number" ? candidates.filter((id) => !placedIds.includes(id)) : candidates
    suspend(state, {
        pid,
        kind: "target",
        prompt,
        candidates: selectable,
        selectedIds: placedIds,
        counter: { label: "置いたコア", current: placedTotal, max: remCores + placedTotal },
        skipLabel: placedTotal > 0 ? `これで完了（${placedTotal}個）` : "置かない",
        optional: true,
        reviveLifeDistribute: {
            pid,
            sourceInstanceId,
            sourceCardId,
            effectId,
            mode,
            placedIds: [...placedIds],
            placedTotal,
            ...(opts?.declined !== undefined ? { declined: [...opts.declined] } : {}),
            ...(opts?.order !== undefined ? { order: [...opts.order] } : {}),
            ...(opts?.context !== undefined ? { context: opts.context } : {}),
            ...(opts?.queueEvent !== undefined ? { queueEvent: opts.queueEvent } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: sourceInstanceId,
        sourceCardId,
    })
}

function destroyedByOpponent(sp: CardInstance, pid: PlayerId, includeBattle: boolean): boolean {
    if (sp.waiting?.kind !== "destroy") return false
    const c = sp.waiting.context
    if (c === undefined) return false
    if (includeBattle && (c.battle !== undefined || c.bpCompare !== undefined)) return true
    return c.sourcePid !== undefined && c.sourcePid !== pid && c.battle === undefined && c.bpCompare === undefined
}

function vanishedByOpponentEffect(sp: CardInstance, pid: PlayerId): boolean {
    if (sp.waiting?.kind !== "vanish") return false
    return sp.waiting.byOpponent === true || (sp.waiting.coreRemoval !== undefined && sp.waiting.coreRemoval.actorPid !== pid)
}

export function startCoresToLeavingForDestroy(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: ReviveEffect,
    inst: CardInstance,
    context?: DestroyContext,
): boolean {
    const spec = effect.cost?.coresToLeaving
    if (!spec) return false
    const includeBattle = effect.when?.byOpponent === true
    const groupCandidates = battlers(state.players[pid]).filter(
        (sp) =>
            (destroyedByOpponent(sp, pid, includeBattle) || (effect.alsoOnVanishByOpponent === true && vanishedByOpponentEffect(sp, pid))) &&
            matchesTarget(state, pid, sp, effect.filter, source.instanceId),
    )
    if (!groupCandidates.some((sp) => sp.instanceId === inst.instanceId)) groupCandidates.unshift(inst)
    return startCoresToLeaving(state, pid, source, effect, spec, groupCandidates, {
        mode: "destroy",
        ...(context !== undefined ? { context } : {}),
    })
}

export function startCoresToLeaving(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: ReviveEffect,
    spec: CoresToLeavingSpec,
    candidates: CardInstance[],
    opts: { mode: "destroy" | "bounce"; declined?: string[]; order?: string[]; context?: DestroyContext; queueEvent?: string },
): boolean {
    if (candidates.length === 0 || !canPayCoresToLeaving(state, pid, source, spec)) return false
    const candidateIds = candidates.map((c) => c.instanceId)
    if (state.interactiveTargets) {
        suspendCoreDistribute(state, pid, source.instanceId, source.cardId, effect.id, spec, candidateIds, [], 0, opts.mode, {
            ...(opts.declined !== undefined ? { declined: opts.declined } : {}),
            ...(opts.order !== undefined ? { order: opts.order } : {}),
            ...(opts.context !== undefined ? { context: opts.context } : {}),
            ...(opts.queueEvent !== undefined ? { queueEvent: opts.queueEvent } : {}),
        })
        return true
    }
    // 非対話（AI）：残せる種類（stayKinds）だけに先頭から perTarget 個ずつ置く（アルティメットに置いても残らずコアが無駄になるため）
    const sourceName = getCard(source.cardId).name
    const need = perTargetNeed(spec)
    const placedIds: string[] = []
    let placedTotal = 0
    for (const target of candidates) {
        const cardType = getCard(target.cardId).type
        if (cardType === "magic" || !spec.stayKinds.includes(cardType)) continue
        if (availableCores(state, pid, source, spec) < need) break
        const taken = takeCoresToTarget(state, pid, source, sourceName, spec, target, need)
        if (taken < need) break
        placedIds.push(target.instanceId)
        placedTotal += taken
    }
    finishCoreDistribute(state, pid, source.cardId, effect, spec, placedIds, placedTotal, opts.mode)
    return placedTotal > 0
}

export function resolveReviveCoreDistribute(
    state: GameState,
    pending: PendingChoice,
    instanceId: string | undefined,
    flushBounces: (state: GameState, order?: string[], declined?: string[]) => void,
): string | null {
    const info = pending.reviveLifeDistribute
    if (!info) return "選択待ちが見つかりません"
    const player = state.players[info.pid]
    const source = findInstanceAnywhere(state, info.sourceInstanceId)
    const effect = getCard(info.sourceCardId).effects.find((e): e is ReviveEffect => e.kind === "reviveOnDestroy" && e.id === info.effectId)
    const spec = effect?.cost?.coresToLeaving

    const finalize = (placedIds: string[], placedTotal: number): null => {
        state.pendingChoice = null
        finishCoreDistribute(state, info.pid, info.sourceCardId, effect, spec, placedIds, placedTotal, info.mode)
        if (info.mode === "bounce" && info.queueEvent === undefined && !state.winner) {
            const nextDeclined = [...(info.declined ?? [])]
            for (const candId of pending.candidates) {
                const key = `${candId}:${info.sourceInstanceId}:${info.effectId}`
                if (!nextDeclined.includes(key)) nextDeclined.push(key)
            }
            flushBounces(state, info.order, nextDeclined)
        }
        return null
    }

    if (instanceId === undefined || !spec) {
        return finalize(info.placedIds, info.placedTotal)
    }
    if (!pending.candidates.includes(instanceId)) return "選択できない対象です"
    const target = findBattler(player, instanceId)
    if (!target) return "選択できない対象です"
    const need = perTargetNeed(spec)
    if (availableCores(state, info.pid, source, spec) < need) {
        return finalize(info.placedIds, info.placedTotal)
    }
    const taken = takeCoresToTarget(state, info.pid, source, getCard(info.sourceCardId).name, spec, target, need)
    if (taken < need) return finalize(info.placedIds, info.placedTotal)
    const nextPlacedIds = info.placedIds.includes(instanceId) ? info.placedIds : [...info.placedIds, instanceId]
    const nextPlacedTotal = info.placedTotal + taken

    const nextSelectable = typeof spec.perTarget === "number" ? pending.candidates.filter((id) => !nextPlacedIds.includes(id)) : pending.candidates
    if (nextSelectable.length === 0 || availableCores(state, info.pid, source, spec) < need) {
        return finalize(nextPlacedIds, nextPlacedTotal)
    }
    suspendCoreDistribute(state, info.pid, info.sourceInstanceId, info.sourceCardId, info.effectId, spec, pending.candidates, nextPlacedIds, nextPlacedTotal, info.mode, {
        ...(info.declined !== undefined ? { declined: info.declined } : {}),
        ...(info.order !== undefined ? { order: info.order } : {}),
        ...(info.context !== undefined ? { context: info.context } : {}),
        ...(info.queueEvent !== undefined ? { queueEvent: info.queueEvent } : {}),
    })
    return null
}
