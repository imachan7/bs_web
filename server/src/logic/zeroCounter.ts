// 【ゼロカウンター】（#2147）：相手がバースト効果以外でコストを支払わずにスピリット／ブレイヴを召喚したとき、
// 手札からコストを支払わずにただちに使うマジック。提示は持ち主にだけ聞き、提示後にターンプレイヤーが解決順を決める。
import type { CardData, EffectAction, GameState, PendingChoice, PlayerId } from "../type"
import type { ActionCtx, ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, suspend } from "./GameState"
import { isOnFieldAnyZone } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { handCardBanned } from "../../../shared/rules"
import { hasMagicRestriction } from "../../../shared/cost"
import { attackStepEndBlockedByEffect } from "../../../shared/rules/attackStepGate"
import { magicUseRestriction } from "./RuleValidator"
import { magicTargetMissing } from "./magic/targetRequirement"
import { canPayMagicFreeUseSurcharge, payMagicFreeUseSurcharge } from "./magic/freeUseSurcharge"
import { useMagicByEffect } from "./magic/effectUse"

export interface ZeroCounterSubject {
    instanceId: string
    ownerPid: PlayerId
    cardType: "spirit" | "brave"
}

type ZeroEntry = Extract<CardData["effects"][number], { kind: "magic" }> & { timing: "zeroCounter" }
type WindowAction = Extract<EffectAction, { type: "zeroCounterWindow" }>
type PresentAction = Extract<WindowAction, { stage: "present" }>
type ResolveAction = Extract<WindowAction, { stage: "resolve" }>

export function zeroCounterEntryOf(card: CardData): ZeroEntry | undefined {
    return card.effects.find((e): e is ZeroEntry => e.kind === "magic" && e.timing === "zeroCounter")
}

function actionHasEndCurrentStep(action: EffectAction): boolean {
    if (action.type === "endCurrentStep") return true
    if (action.type === "sequence" || action.type === "simultaneous") return action.actions.some(actionHasEndCurrentStep)
    if (action.type === "if") return actionHasEndCurrentStep(action.then) || (action.else !== undefined && actionHasEndCurrentStep(action.else))
    if (action.type === "pay") return actionHasEndCurrentStep(action.then)
    return false
}

function subjectStillOnField(state: GameState, subjects: ZeroCounterSubject[]): boolean {
    return subjects.some((s) => {
        const inst = findInstanceAnywhere(state, s.instanceId)
        return inst !== undefined && isOnFieldAnyZone(state.players[s.ownerPid], s.instanceId)
    })
}

export function zeroCounterCandidateUsable(state: GameState, pid: PlayerId, cardId: string, subjects: ZeroCounterSubject[]): boolean {
    if (!subjectStillOnField(state, subjects)) return false
    if (handCardBanned(state, pid, cardId) !== null) return false
    const card = getCard(cardId)
    const entry = zeroCounterEntryOf(card)
    if (entry === undefined) return false
    if (hasMagicRestriction(state, pid, "noFreeCastOpponent")) return false
    if (magicUseRestriction(state, pid, card, "zeroCounter", undefined, true) !== null) return false
    if (!canPayMagicFreeUseSurcharge(state, pid, card)) return false
    if (actionHasEndCurrentStep(entry.action) && state.phase === "attack" && attackStepEndBlockedByEffect(state, pid)) return false
    if (magicTargetMissing(state, pid, card, "zeroCounter")) return false
    return true
}

export function zeroCounterCandidates(state: GameState, pid: PlayerId, subjects: ZeroCounterSubject[], excludePresented: string[] = []): string[] {
    const excluded = new Map<string, number>()
    for (const id of excludePresented) excluded.set(id, (excluded.get(id) ?? 0) + 1)
    const seenExcluded = new Map<string, number>()
    const out: string[] = []
    for (const cardId of state.players[pid].hand) {
        const ex = excluded.get(cardId) ?? 0
        const seen = seenExcluded.get(cardId) ?? 0
        if (seen < ex) {
            seenExcluded.set(cardId, seen + 1)
            continue
        }
        if (zeroCounterCandidateUsable(state, pid, cardId, subjects)) out.push(cardId)
    }
    return out
}

export function zeroCounterWindowItem(
    state: GameState,
    responderPid: PlayerId,
    actorPid: PlayerId,
    subjects: ZeroCounterSubject[],
    groupId?: string,
): CollectedTrigger {
    const action: PresentAction = { type: "zeroCounterWindow", stage: "present", responderPid, actorPid, subjects }
    return {
        key: `zeroCounterWindow:${groupId ?? subjects.map((s) => s.instanceId).join(",")}:${responderPid}`,
        label: "相手の無償召喚への割り込み",
        frame: { kind: "action", selfInstanceId: null, actorPid: responderPid, action },
        run: () => runZeroCounterWindow(state, action),
        ...(groupId !== undefined ? { mergeKey: `zeroCounterWindow:${groupId}:${responderPid}`, subjectIds: subjects.map((s) => s.instanceId) } : {}),
    }
}

function uniqueCandidates(cardIds: string[]): string[] {
    return [...new Set(cardIds)]
}

function optionLabel(cardId: string): string {
    return `【ゼロカウンター】${getCard(cardId).name}を使用する`
}

function askPresent(
    state: GameState,
    action: PresentAction,
    presented: string[],
    candidates: string[],
    stage: "present" | "addMore",
): void {
    const unique = uniqueCandidates(candidates)
    suspend(state, {
        pid: action.responderPid,
        kind: "option",
        prompt: stage === "present" ? "【ゼロカウンター】を使用しますか？" : "【ゼロカウンター】を追加で同時に提示しますか？",
        candidates: [],
        options: unique.map(optionLabel),
        optionCards: unique.map((cardId) => ({ cardId, zone: "hand" as const })),
        optional: true,
        resolveOnSkip: true,
        skipLabel: stage === "present" ? "使用しない" : "これで確定する",
        zeroCounter: {
            stage,
            responderPid: action.responderPid,
            actorPid: action.actorPid,
            subjects: action.subjects,
            presented,
            candidates: unique,
        },
        action: { type: "noop" },
        selfInstanceId: null,
        actorPid: action.responderPid,
    })
}

function askOrderOrResolve(state: GameState, action: PresentAction, presented: string[]): void {
    if (presented.length === 0) return
    const names = presented.map((id) => getCard(id).name)
    log(state, `${state.players[action.responderPid].name}は手札の【ゼロカウンター】を提示した：${names.join("、")}`)
    if (new Set(presented).size >= 2) {
        askNextOrder(state, action, [], presented)
        return
    }
    resolvePresented(state, { type: "zeroCounterWindow", stage: "resolve", responderPid: action.responderPid, actorPid: action.actorPid, subjects: action.subjects, presented, phase: state.phase, turn: state.turn })
}

function askNextOrder(state: GameState, action: PresentAction, ordered: string[], remaining: string[]): void {
    const unique = uniqueCandidates(remaining)
    suspend(state, {
        pid: state.turnPlayer,
        kind: "option",
        prompt: `【ゼロカウンター】の解決順を選んでください（${ordered.length + 1}番目）`,
        candidates: [],
        options: unique.map((id) => getCard(id).name),
        optionCards: unique.map((cardId) => ({ cardId, zone: "reveal" as const })),
        optional: false,
        zeroCounter: {
            stage: "order",
            responderPid: action.responderPid,
            actorPid: action.actorPid,
            subjects: action.subjects,
            presented: [...ordered, ...remaining],
            candidates: unique,
            ordered,
            remaining,
        },
        action: { type: "noop" },
        selfInstanceId: null,
        actorPid: action.responderPid,
    })
}

export function runZeroCounterWindow(state: GameState, action: PresentAction): void {
    if (state.winner || !subjectStillOnField(state, action.subjects)) return
    const candidates = zeroCounterCandidates(state, action.responderPid, action.subjects)
    if (candidates.length === 0) return
    if (!state.interactiveTargets) {
        // 非対話では使えるものをすべて提示したものとして、提示順に解決する（AI・自動解決で止まらないため）
        const presented = [...candidates]
        for (const cardId of presented) {
            const idx = state.players[action.responderPid].hand.indexOf(cardId)
            if (idx >= 0) state.players[action.responderPid].hand.splice(idx, 1)
        }
        resolvePresented(state, { type: "zeroCounterWindow", stage: "resolve", responderPid: action.responderPid, actorPid: action.actorPid, subjects: action.subjects, presented, phase: state.phase, turn: state.turn })
        return
    }
    askPresent(state, action, [], candidates, "present")
}

export function resolveZeroCounterChoice(state: GameState, pending: PendingChoice, option: string | undefined): string | null {
    const info = pending.zeroCounter!
    if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
    if (option === undefined && !pending.optional) return "選択してください"
    state.pendingChoice = null
    const action: PresentAction = {
        type: "zeroCounterWindow",
        stage: "present",
        responderPid: info.responderPid,
        actorPid: info.actorPid,
        subjects: info.subjects,
    }
    if (info.stage === "order") {
        const pick = info.candidates.find((id) => getCard(id).name === option)
        if (pick === undefined) return "選択できない候補です"
        const remaining = [...(info.remaining ?? [])]
        const idx = remaining.indexOf(pick)
        if (idx < 0) return "選択できない候補です"
        remaining.splice(idx, 1)
        const ordered = [...(info.ordered ?? []), pick]
        if (new Set(remaining).size >= 2) askNextOrder(state, action, ordered, remaining)
        else {
            resolvePresented(state, { type: "zeroCounterWindow", stage: "resolve", responderPid: info.responderPid, actorPid: info.actorPid, subjects: info.subjects, presented: [...ordered, ...remaining], phase: state.phase, turn: state.turn })
        }
        return null
    }
    if (option === undefined) {
        if (info.stage === "addMore") askOrderOrResolve(state, action, info.presented)
        return null
    }
    const pick = info.candidates.find((id) => optionLabel(id) === option)
    if (pick === undefined) return "選択できない候補です"
    const hand = state.players[info.responderPid].hand
    const idx = hand.indexOf(pick)
    if (idx < 0) return "選択できない候補です"
    hand.splice(idx, 1)
    const presented = [...info.presented, pick]
    const more = zeroCounterCandidates(state, info.responderPid, info.subjects)
    if (more.length > 0) askPresent(state, action, presented, more, "addMore")
    else askOrderOrResolve(state, action, presented)
    return null
}

function returnPresentedToHand(state: GameState, pid: PlayerId, cardIds: string[], reason: string): void {
    for (const cardId of cardIds) {
        state.players[pid].hand.push(cardId)
        log(state, `${getCard(cardId).name}は${reason}ため手札に戻った。`)
    }
}

export function discardPresentedZeroCounters(state: GameState, pid: PlayerId, cardIds: string[]): void {
    returnPresentedToHand(state, pid, cardIds, "ステップが終了した")
}

function resolvePresented(state: GameState, action: ResolveAction): void {
    const presented = [...action.presented]
    if (state.phase !== action.phase || state.turn !== action.turn) {
        returnPresentedToHand(state, action.responderPid, presented, "ステップが終了した")
        return
    }
    while (presented.length > 0) {
        if (state.winner) {
            returnPresentedToHand(state, action.responderPid, presented, "条件を満たせなくなった")
            return
        }
        const cardId = presented.shift()!
        const card = getCard(cardId)
        const entry = zeroCounterEntryOf(card)
        if (entry === undefined || !zeroCounterCandidateUsable(state, action.responderPid, cardId, action.subjects)) {
            returnPresentedToHand(state, action.responderPid, [cardId], "条件を満たせなくなった")
            continue
        }
        noteCoverage(entry, "magic")
        log(state, `${state.players[action.responderPid].name}は【ゼロカウンター】${card.name}を使用した。（コスト0）`)
        const continuation: ResolveAction = { ...action, presented }
        const surcharge = payMagicFreeUseSurcharge(
            state,
            action.responderPid,
            card,
            { type: "useMagicCard", cardId, timing: "zeroCounter", paidCost: false, fromHand: true },
            { magicReturn: { cardId, to: "hand" } },
        )
        if (surcharge === "cannot") {
            returnPresentedToHand(state, action.responderPid, [cardId], "条件を満たせなくなった")
            continue
        }
        if (surcharge === "asked") {
            if (presented.length > 0) {
                pushResumeFrames(state, [
                    { kind: "action", selfInstanceId: null, actorPid: action.responderPid, action: continuation },
                ])
            }
            return
        }
        useMagicByEffect(state, action.responderPid, cardId, "zeroCounter", false, undefined, false, undefined, undefined, true)
        if (state.pendingChoice) {
            if (presented.length > 0) {
                pushResumeFrames(state, [
                    { kind: "action", selfInstanceId: null, actorPid: action.responderPid, action: continuation },
                ])
            }
            return
        }
    }
}

export const zeroCounterWindowHandler: ActionHandler<"zeroCounterWindow"> = (ctx: ActionCtx, action: WindowAction) => {
    if (action.stage === "present") runZeroCounterWindow(ctx.state, action)
    else resolvePresented(ctx.state, action)
}

export { opponentOf }
