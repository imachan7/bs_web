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
import { driveTurnStart, firstSegmentOf, endTurn, toAttackPhase } from "./PhaseManager"
import { discardPresentedZeroCounters } from "./zeroCounter"
import { moveReturned } from "./bounce"
import { flushBraveKeeps } from "./brave"
import { commitPendingDestruction, commitPendingNexusDestruction } from "./removal"
import { notifyTrashGained } from "./rebirth"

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

// 宣言したオープン【アクセル】は、発揮を待つ間どのゾーンにも無い（keywords/revealedAccel.ts）。
// 発揮を捨てるときはカードも一緒に消えないよう、トラッシュへ置く
function trashDeclaredAccels(state: GameState, frame: ResumeFrame): void {
    if (frame.kind === "triggerBatch") for (const group of frame.groups) for (const f of group.frames) trashDeclaredAccels(state, f)
    if (frame.kind !== "action" || frame.action.type !== "resolveRevealedAccel") return
    const { pid, cardId } = frame.action
    state.players[pid].trashCards.push(cardId)
    notifyTrashGained(state, pid, [cardId])
    log(state, `${getCard(cardId).name}：ステップが終了したため、【アクセル】は発揮されず、このカードは破棄された。`)
}

// ステップ終了で捨てる解決待ち効果。提示済み【ゼロカウンター】は失わず手札に戻す。
// 現在解決中の効果自身の then・派生・マジック使用時誘発は、まだここに積まれていないので捨てない。
export function discardWaitingEffectsForStepEnd(state: GameState): void {
    const presented: { pid: PlayerId; cardIds: string[] }[] = []
    for (const frame of state.resumeStack) collectPresentedFromFrame(frame, presented)
    for (const slot of state.derivedItems ?? []) {
        for (const item of slot.items) collectPresentedFromFrame(item.frame, presented)
    }
    for (const frame of [...state.resumeStack, ...(state.derivedItems ?? []).flatMap((slot) => slot.items.map((i) => i.frame))]) trashDeclaredAccels(state, frame)
    state.resumeStack = []
    state.resumeInsertAt = 0
    delete state.derivedItems
    delete state.declaredBursts
    delete state.pendingBurstDestroyQueue
    delete state.effectDrawStreak
    commitWaitingCards(state)
    delete state.pendingHandGainedQueue
    delete state.pendingHandReducedQueue
    for (const p of presented) discardPresentedZeroCounters(state, p.pid, p.cardIds)
}

// 破壊・消滅・戻すが決まって待機しているカードは、効果ではないので捨てない。誘発を解決せずに、行き先へ移す
// （Q1148 が解決しないとするのは「解決待ちになっている効果」。待機の決まりは CONFIRMED_RULES §1）。
// 合体していたブレイヴを残すかの確認で中断することがある（呼び出し側が続きを積む）
function commitWaitingCards(state: GameState): void {
    const returnEvents = new Set<string>()
    delete state.destroyGroup
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const inst of [...battlers(player), ...nexusInstances(player)]) {
            const w = inst.waiting
            if (w === undefined) continue
            if (w.kind === "return") returnEvents.add(w.event)
            else if (battlers(player).includes(inst)) commitPendingDestruction(state, pid, inst, true)
            else commitPendingNexusDestruction(state, pid, inst)
        }
        const bw = player.burstWaiting
        if (bw !== undefined) returnEvents.add((bw.event ??= "stepEnd"))
    }
    for (const event of returnEvents) moveReturned(state, event)
    // 移した結果として新しく並んだ効果（トラッシュへ置かれたときなど）も、解決待ちの効果なので捨てる
    delete state.derivedItems
    flushBraveKeeps(state)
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
        if (attackStepUnavailable(state, state.turnPlayer)) driveTurnStart(state, firstSegmentOf("main"))
        else toAttackPhase(state)
        return
    }
    if (next === "end") {
        endTurn(state, "afterAttackEnd")
        return
    }
    if (next === "core" || next === "draw" || next === "refresh" || next === "main") driveTurnStart(state, firstSegmentOf(next))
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
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            { kind: "action", selfInstanceId: null, actorPid: owner, action: action.then, ...(ctx.srcColors ? { sourceColors: ctx.srcColors } : {}), ...(ctx.srcType ? { sourceType: ctx.srcType } : {}), ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}) },
            { kind: "action", selfInstanceId: null, actorPid: owner, action: { type: "endCurrentStepTransition", phase } },
        ])
        return
    }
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
