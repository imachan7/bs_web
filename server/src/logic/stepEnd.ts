// 「ただちにこのステップを終了させる」（【ゼロカウンター】#2147）の共通処理。
// 解決待ちの効果を捨てる場所はここ1か所にまとめ、then（この効果発揮後）を解決してから次のステップへ進む。
import type { EffectAction, GameState, Phase, PlayerId, ResumeFrame } from "../type"
import type { ActionCtx, ActionHandler } from "./actions/types"
import { getCard, log, pushResumeFrames } from "./GameState"
import { attackStepEndBlockedByEffect } from "../../../shared/rules/attackStepGate"
import { attackStepUnavailable, battlers } from "../../../shared/rules"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { nextStep } from "../../../shared/rules/stepOrder"
import { interceptActionTaxNegate } from "./actionTaxNegate"
import { driveTurnStart, endTurn, toAttackPhase } from "./PhaseManager"
import { discardPresentedZeroCounters } from "./zeroCounter"

type EndCurrentStepAction = Extract<EffectAction, { type: "endCurrentStep" }>

function collectPresentedFromAction(action: EffectAction, out: { pid: PlayerId; cardIds: string[] }[]): void {
    if (action.type === "zeroCounterWindow" && action.stage === "resolve") {
        out.push({ pid: action.responderPid, cardIds: action.presented })
    }
}

function collectPresentedFromFrame(frame: ResumeFrame, out: { pid: PlayerId; cardIds: string[] }[]): void {
    if (frame.kind === "action") collectPresentedFromAction(frame.action, out)
    if (frame.kind === "triggerBatch") {
        for (const group of frame.groups) for (const f of group.frames) collectPresentedFromFrame(f, out)
    }
}

// ステップ終了で捨てる解決待ち効果。提示済み【ゼロカウンター】は失わず手札に戻す。
// 現在解決中の効果自身の then・派生・マジック使用時誘発は、まだここに積まれていないので捨てない。
export function discardWaitingEffectsForStepEnd(state: GameState): void {
    const presented: { pid: PlayerId; cardIds: string[] }[] = []
    for (const frame of state.resumeStack) collectPresentedFromFrame(frame, presented)
    for (const slot of state.derivedItems ?? []) {
        for (const item of slot.items) collectPresentedFromFrame(item.frame, presented)
    }
    state.resumeStack = []
    state.resumeInsertAt = 0
    delete state.derivedItems
    delete state.declaredBursts
    delete state.pendingBurstDestroyQueue
    delete state.pendingHandGainedQueue
    delete state.pendingHandReducedQueue
    delete state.effectDrawStreak
    // 破壊・消滅・戻す待機は効果そのものではないが、誘発の列を捨てた後は確定先が無い。
    // 待機印だけ外し、個体は場に残す（ステップ終了で解決待ち効果が発揮されない形に寄せる）。
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const inst of [...battlers(player), ...nexusInstances(player), ...player.field.combinedBraves]) {
            if (inst.waiting !== undefined) delete inst.waiting
        }
    }
    for (const p of presented) discardPresentedZeroCounters(state, p.pid, p.cardIds)
}

const SEGMENT_FOR_NEXT: Partial<Record<Phase, number>> = {
    core: 1,
    draw: 5,
    refresh: 7,
    main: 10,
}

export function transitionAfterStepEnd(state: GameState, phase: Phase): void {
    if (state.winner) return
    if (phase === "attack") {
        if (state.battle) {
            state.endAttackStepAfterBattle = true
            return
        }
        endTurn(state)
        return
    }
    if (phase === "main") {
        const next = nextStep({ ...state, phase: "main" })
        if (next === "attack" && !attackStepUnavailable(state, state.turnPlayer)) toAttackPhase(state)
        else endTurn(state)
        return
    }
    if (phase === "end") {
        endTurn(state, "afterEndStep")
        return
    }
    const next = nextStep({ ...state, phase })
    if (next === null) {
        endTurn(state, "afterEndStep")
        return
    }
    if (next === "attack") {
        if (attackStepUnavailable(state, state.turnPlayer)) driveTurnStart(state, 10)
        else toAttackPhase(state)
        return
    }
    if (next === "end") {
        endTurn(state, "afterAttackEnd")
        return
    }
    const segment = SEGMENT_FOR_NEXT[next]
    if (segment !== undefined) driveTurnStart(state, segment)
}

export const endCurrentStepHandler: ActionHandler<"endCurrentStep"> = (ctx: ActionCtx, action: EndCurrentStepAction) => {
    const { state, owner, sourceName } = ctx
    const phase = state.phase
    if (phase === "attack") {
        if (interceptActionTaxNegate(ctx, action)) return
        if (attackStepEndBlockedByEffect(state, owner)) {
            log(state, `${sourceName}：アタックステップを終了できない効果により、アタックステップは終了しない。`)
            return
        }
    }
    log(state, `${sourceName}：ただちにこのステップを終了させる。`)
    discardWaitingEffectsForStepEnd(state)
    ctx.resolve(action.then)
    if (state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "action",
                selfInstanceId: null,
                actorPid: owner,
                action: { type: "endCurrentStepTransition", phase },
            },
        ])
        return
    }
    transitionAfterStepEnd(state, phase)
}

export const endCurrentStepTransitionHandler: ActionHandler<"endCurrentStepTransition"> = (ctx, action) => {
    transitionAfterStepEnd(ctx.state, action.phase)
}

export { getCard }
