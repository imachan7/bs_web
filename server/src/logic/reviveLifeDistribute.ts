// reviveOnDestroy.cost.ownLifeAnyToLeaving（FC2-5b・CB02-X06-2 エンジェウーモン）：
// 相手の効果でフィールドを離れる（破壊・消滅・手札/デッキ戻り）対象スピリット群へ、
// 自分のライフのコアを好きなだけ配分し、1個以上置いた個体すべてを同じ状態でフィールドに残す。
import { battlers } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { restedByKind } from "../../../shared/rules/braveKind"
import { matchesTarget } from "../../../shared/rules/targetFilter"
import type { CardInstance, DestroyContext, EffectDef, GameState, PendingChoice, PlayerId } from "../type"
import { findBattler, findInstanceAnywhere, getCard, log, suspend } from "./GameState"
import { takeLifeCores } from "./lifeCores"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"

type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>

export function canPayOwnLifeAnyToLeaving(state: GameState, pid: PlayerId, source: CardInstance): boolean {
    const player = state.players[pid]
    return player.life > 0 && canPayLife(state, lifeCostQuery(pid, 1, source))
}

function finishLifeDistribute(
    state: GameState,
    pid: PlayerId,
    sourceCardId: string,
    effect: ReviveEffect | undefined,
    placedIds: string[],
    placedTotal: number,
    mode: "destroy" | "bounce",
): void {
    const player = state.players[pid]
    if (placedTotal > 0 && effect) {
        noteCoverage(effect, "reviveOnDestroy")
        const sourceName = getCard(sourceCardId).name
        const leaveLabel = mode === "bounce" ? "手札/デッキに戻る代わりに" : "フィールドを離れる代わりに"
        for (const id of placedIds) {
            const inst = findBattler(player, id)
            if (!inst || !inst.waiting) continue
            delete inst.waiting
            if ("rested" in effect.revived) inst.isRested = restedByKind(inst.cardId, effect.revived.rested)
            const stayed = "rested" in effect.revived ? (effect.revived.rested ? "疲労" : "回復") + "状態でフィールドに残った" : "同じ状態でフィールドに残った"
            log(state, `${player.name}の${getCard(inst.cardId).name}は、${sourceName}の効果で${leaveLabel}${stayed}。`)
        }
        if (settleLifeZero(state, pid) !== "lost") {
            fireLifeLostTriggers(state, pid, {
                lifeReduced: placedTotal,
                lifeLossCause: { pid, kind: "cost" },
                ...(effect.cost?.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}),
            }, "ownFirst")
        }
    }
}

function suspendLifeDistribute(
    state: GameState,
    pid: PlayerId,
    sourceInstanceId: string,
    sourceCardId: string,
    effectId: string,
    candidates: string[],
    placedIds: string[],
    placedTotal: number,
    mode: "destroy" | "bounce",
    opts?: { declined?: string[]; order?: string[]; context?: DestroyContext },
): void {
    const player = state.players[pid]
    const sourceName = getCard(sourceCardId).name
    const prompt =
        placedTotal === 0
            ? `${sourceName}：ライフのコアを置くスピリットを選んでください（残りライフ${player.life}）`
            : `${sourceName}：さらにライフのコアを置くスピリットを選んでください（残りライフ${player.life}）`
    suspend(state, {
        pid,
        kind: "target",
        prompt,
        candidates,
        selectedIds: placedIds,
        counter: { label: "置いたコア", current: placedTotal, max: player.life + placedTotal },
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
        },
        action: { type: "noop" },
        selfInstanceId: sourceInstanceId,
        sourceCardId,
    })
}

function destroyedByOpponentEffect(sp: CardInstance, pid: PlayerId): boolean {
    if (sp.waiting?.kind !== "destroy") return false
    const c = sp.waiting.context
    return c !== undefined && c.sourcePid !== undefined && c.sourcePid !== pid && c.battle === undefined && c.bpCompare === undefined
}

export function startOwnLifeAnyToLeavingForDestroy(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: ReviveEffect,
    inst: CardInstance,
    context?: DestroyContext,
): boolean {
    const groupCandidates = battlers(state.players[pid]).filter(
        (sp) =>
            (destroyedByOpponentEffect(sp, pid) || (sp.waiting?.kind === "vanish" && effect.alsoOnVanishByOpponent === true && sp.waiting.byOpponent === true)) &&
            matchesTarget(state, pid, sp, effect.filter, source.instanceId),
    )
    if (!groupCandidates.some((sp) => sp.instanceId === inst.instanceId)) groupCandidates.unshift(inst)
    return startOwnLifeAnyToLeaving(state, pid, source, effect, groupCandidates, {
        mode: "destroy",
        ...(context !== undefined ? { context } : {}),
    })
}

export function startOwnLifeAnyToLeaving(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: ReviveEffect,
    candidates: CardInstance[],
    opts: { mode: "destroy" | "bounce"; declined?: string[]; order?: string[]; context?: DestroyContext },
): boolean {
    if (candidates.length === 0 || !canPayOwnLifeAnyToLeaving(state, pid, source)) return false
    const candidateIds = candidates.map((c) => c.instanceId)
    if (state.interactiveTargets) {
        suspendLifeDistribute(state, pid, source.instanceId, source.cardId, effect.id, candidateIds, [], 0, opts.mode, {
            ...(opts.declined !== undefined ? { declined: opts.declined } : {}),
            ...(opts.order !== undefined ? { order: opts.order } : {}),
            ...(opts.context !== undefined ? { context: opts.context } : {}),
        })
        return true
    }
    // 非対話：対象スピリットに先頭から1個ずつライフのコアを置く（ライフの上限まで）
    const player = state.players[pid]
    const placedIds: string[] = []
    let placedTotal = 0
    for (const target of candidates) {
        if (player.life <= 0 || !canPayLife(state, lifeCostQuery(pid, 1, source))) break
        const { taken } = takeLifeCores(state, pid, 1, "instance", { toInstanceId: target.instanceId })
        if (taken <= 0) break
        target.cores += taken
        recordLifeLoss(state, pid, taken, source, "cost")
        placedIds.push(target.instanceId)
        placedTotal += taken
        log(state, `${player.name}はライフのコア${taken}個を${getCard(target.cardId).name}に置いた。（残りライフ${player.life}）`)
    }
    finishLifeDistribute(state, pid, source.cardId, effect, placedIds, placedTotal, opts.mode)
    return placedTotal > 0
}

export function resolveReviveLifeDistribute(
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

    const finalize = (placedIds: string[], placedTotal: number): null => {
        state.pendingChoice = null
        finishLifeDistribute(state, info.pid, info.sourceCardId, effect, placedIds, placedTotal, info.mode)
        if (info.mode === "bounce" && !state.winner) {
            const nextDeclined = [...(info.declined ?? [])]
            for (const candId of pending.candidates) {
                const key = `${candId}:${info.sourceInstanceId}:${info.effectId}`
                if (!nextDeclined.includes(key)) nextDeclined.push(key)
            }
            flushBounces(state, info.order, nextDeclined)
        }
        return null
    }

    if (instanceId === undefined) {
        return finalize(info.placedIds, info.placedTotal)
    }
    if (!pending.candidates.includes(instanceId)) return "選択できない対象です"
    const target = findBattler(player, instanceId)
    if (!target) return "選択できない対象です"
    if (player.life <= 0 || (source && !canPayLife(state, lifeCostQuery(info.pid, 1, source)))) {
        return finalize(info.placedIds, info.placedTotal)
    }
    const { taken } = takeLifeCores(state, info.pid, 1, "instance", { toInstanceId: target.instanceId })
    if (taken <= 0) return finalize(info.placedIds, info.placedTotal)
    target.cores += taken
    if (source) recordLifeLoss(state, info.pid, taken, source, "cost")
    const nextPlacedIds = info.placedIds.includes(instanceId) ? info.placedIds : [...info.placedIds, instanceId]
    const nextPlacedTotal = info.placedTotal + taken
    log(state, `${player.name}はライフのコア${taken}個を${getCard(target.cardId).name}に置いた。（残りライフ${player.life}）`)

    if (player.life <= 0 || (source && !canPayLife(state, lifeCostQuery(info.pid, 1, source)))) {
        return finalize(nextPlacedIds, nextPlacedTotal)
    }
    suspendLifeDistribute(state, info.pid, info.sourceInstanceId, info.sourceCardId, info.effectId, pending.candidates, nextPlacedIds, nextPlacedTotal, info.mode, {
        ...(info.declined !== undefined ? { declined: info.declined } : {}),
        ...(info.order !== undefined ? { order: info.order } : {}),
        ...(info.context !== undefined ? { context: info.context } : {}),
    })
    return null
}
