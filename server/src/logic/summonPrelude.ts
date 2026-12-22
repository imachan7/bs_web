// 概念: kind:"summonPrelude"（召喚コスト支払いの前に既存 EffectAction を解決し、結果で召喚コストを下げる。N3：BS39-023-1・BS39-040-1）
import type { GameAction, GameState, PaySource, PlayerId } from "../type"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import { noteCoverage } from "../../../shared/coverage"
import { battlers, instBaseCost, instColors } from "../../../shared/rules/level"
import { activeSummonPreludes, type SummonPreludeEffect } from "../../../shared/rules/summonPrelude"
import { findSpiritAny, resolveAction } from "./EffectModules"
import { doSummon } from "./GameEngine"
import { getCard, log, pushSameEffectContinuation } from "./GameState"
import { lastMovedOf, lastTargetsOf, newRecordScope } from "./record"
import { doSummonFromTegamoto } from "./tegamotoSummon"

type PreludeRef = { effectId: string; sourceInstanceId: string | null; sourceCardId: string }

function computePreludeReduction(state: GameState, scope: string, reduceBy: SummonPreludeEffect["reduceBy"]): number {
    if (reduceBy.kind === "perCount") {
        return lastMovedOf(state, scope).length * reduceBy.amount
    }
    if (reduceBy.kind === "targetCost") {
        let totalCost = 0
        for (const id of lastTargetsOf(state, scope)) {
            const found = findSpiritAny(state, id)
            if (found) totalCost += instBaseCost(found.inst)
        }
        return totalCost * reduceBy.perCost
    }
    const _exhaustive: never = reduceBy
    throw new Error(`未対応の summonPrelude reduceBy: ${JSON.stringify(_exhaustive)}`)
}

function validPaySourcesAfterPrelude(state: GameState, pid: PlayerId, paySources: PaySource[] | undefined): PaySource[] | undefined {
    if (paySources === undefined) return undefined
    const player = state.players[pid]
    const allField = [...battlers(player), ...player.field.nexuses]
    for (const src of paySources) {
        const inst = allField.find((i) => i.instanceId === src.instanceId)
        if (!inst || inst.cores < src.count) return undefined
    }
    return paySources
}

function finalizePreludeSummon(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    accumulated: number,
    summonAction: Extract<GameAction, { type: "summon" }>,
): void {
    const player = state.players[pid]
    const card = getCard(cardId)
    if (accumulated > 0) {
        log(state, `${card.name}の召喚コストを-${accumulated}した。`)
    }
    const paySources = validPaySourcesAfterPrelude(state, pid, summonAction.paySources)
    const { paySources: _ps, ...actionRest } = summonAction
    let error: string | null
    if (summonAction.fromTegamoto) {
        const idx = player.tegamoto[summonAction.handIndex] === cardId ? summonAction.handIndex : player.tegamoto.lastIndexOf(cardId)
        if (idx === -1) {
            log(state, `${card.name}が手元に見つからず召喚できなかった。`)
            return
        }
        error = doSummonFromTegamoto(state, pid, { ...actionRest, handIndex: idx, ...(paySources !== undefined ? { paySources } : {}) }, accumulated)
    } else {
        const idx = player.hand[summonAction.handIndex] === cardId ? summonAction.handIndex : player.hand.lastIndexOf(cardId)
        if (idx === -1) {
            log(state, `${card.name}が手札に見つからず召喚できなかった。`)
            return
        }
        error = doSummon(
            state,
            pid,
            idx,
            paySources,
            summonAction.level,
            summonAction.substituteInstanceId,
            summonAction.discardHandIndices,
            summonAction.braveTargetInstanceId,
            summonAction.altSummonNexusInstanceIds,
            summonAction.shinsokuAssistInstanceIds,
            summonAction.exReductionTrashIndices,
            summonAction.paySoulCoreFromReserve,
            summonAction.placeSoulCoreFromReserve,
            summonAction.sokuFreeChoice,
            summonAction.extraDiscardHandIndices,
            summonAction.payOffInstanceId,
            undefined,
            summonAction.cores,
            summonAction.millDeckCount,
            undefined,
            summonAction.oppReserveCores,
            summonAction.useOptionalCost,
            summonAction.mode,
            summonAction.conditionExhaustSourceId,
            { ...actionRest, handIndex: idx, ...(paySources !== undefined ? { paySources } : {}) },
            accumulated,
        )
    }
    if (error !== null) {
        log(state, `${card.name}を召喚できなかった（${error}）。`)
    }
}

function runNextPrelude(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    remaining: PreludeRef[],
    accumulated: number,
    summonAction: Extract<GameAction, { type: "summon" }>,
): void {
    if (state.winner) return
    if (remaining.length === 0) {
        finalizePreludeSummon(state, pid, cardId, accumulated, summonAction)
        return
    }
    const [head, ...rest] = remaining
    if (!head) return
    const effect = getCard(head.sourceCardId).effects.find(
        (e): e is SummonPreludeEffect => e.kind === "summonPrelude" && e.id === head.effectId,
    )
    if (!effect) {
        runNextPrelude(state, pid, cardId, rest, accumulated, summonAction)
        return
    }
    const sourceInst =
        head.sourceInstanceId === null
            ? null
            : findSpiritAny(state, head.sourceInstanceId)?.inst ?? state.players[pid].field.nexuses.find((n) => n.instanceId === head.sourceInstanceId) ?? null
    if (head.sourceInstanceId !== null && sourceInst === null) {
        runNextPrelude(state, pid, cardId, rest, accumulated, summonAction)
        return
    }
    const scope = newRecordScope()
    const prevScope = state.recordScope
    state.recordScope = scope
    noteCoverage(effect, "summonPrelude")
    const srcCard = getCard(head.sourceCardId)
    resolveAction(
        state,
        pid,
        sourceInst,
        effect.action,
        undefined,
        sourceInst ? instColors(sourceInst) : srcCard.colors,
        srcCard.type,
        undefined,
        undefined,
        head.sourceCardId,
    )
    if (prevScope === undefined) delete state.recordScope
    else state.recordScope = prevScope
    if (state.winner) return
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: {
                    type: "summonPreludeContinueInternal",
                    cardId,
                    scope,
                    currentReduceBy: effect.reduceBy,
                    remaining: rest,
                    accumulated,
                    summonAction,
                },
            },
        ])
        return
    }
    const delta = computePreludeReduction(state, scope, effect.reduceBy)
    runNextPrelude(state, pid, cardId, rest, accumulated + delta, summonAction)
}

// 召喚コスト支払い前に発動する summonPrelude があれば実行し true を返す（無ければ false で通常召喚へ）
export function startSummonPreludes(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    summonAction: Extract<GameAction, { type: "summon" }>,
): boolean {
    const entries = activeSummonPreludes(state, pid, cardId)
    if (entries.length === 0) return false
    const refs: PreludeRef[] = entries.map((e) => ({
        effectId: e.effect.id,
        sourceInstanceId: e.sourceInstanceId,
        sourceCardId: e.sourceCardId,
    }))
    runNextPrelude(state, pid, cardId, refs, 0, summonAction)
    return true
}

const summonPreludeContinueInternalHandler: ActionHandler<"summonPreludeContinueInternal"> = (ctx, action) => {
    const delta = computePreludeReduction(ctx.state, action.scope, action.currentReduceBy)
    runNextPrelude(ctx.state, ctx.owner, action.cardId, action.remaining, action.accumulated + delta, action.summonAction)
}

const handlers = {
    summonPreludeContinueInternal: summonPreludeContinueInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
