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
import { magicUseRestriction } from "./magicUseRestriction"
import { magicTargetMissing } from "./magic/targetRequirement"
import { canPayMagicFreeUseSurcharge, payMagicFreeUseSurcharge } from "./magic/freeUseSurcharge"
import { useMagicByEffect } from "./magic/effectUse"
import { takeFromHand, addToHand, queueHandReduced } from "./zones/hand"

export interface ZeroCounterSubject {
    instanceId: string
    ownerPid: PlayerId
    cardType: "spirit" | "ultimate" | "brave"
    freeByEffect?: boolean // 効果による「コストを支払わずに召喚」（省略時は true。【ゼロカウンター】が反応）
    paidZero?: boolean // 支払ったコストが0（P19-13 等の paidZeroCounter が反応）
}

export type ZeroCounterTiming = "zeroCounter" | "paidZeroCounter"
type ZeroEntry = Extract<CardData["effects"][number], { kind: "magic"; timing: ZeroCounterTiming }>
type WindowAction = Extract<EffectAction, { type: "zeroCounterWindow" }>
type PresentAction = Extract<WindowAction, { stage: "present" }>
type ResolveAction = Extract<WindowAction, { stage: "resolve" }>

export function zeroCounterEntryOf(card: CardData): ZeroEntry | undefined {
    return card.effects.find((e): e is ZeroEntry => e.kind === "magic" && (e.timing === "zeroCounter" || e.timing === "paidZeroCounter"))
}

function subjectMatchesEntry(s: ZeroCounterSubject, entry: ZeroEntry): boolean {
    if (entry.timing === "zeroCounter") return s.freeByEffect !== false && (entry.zeroCounterCardTypes as readonly ("spirit" | "ultimate" | "brave")[]).includes(s.cardType)
    return s.cardType === "spirit" && (s.paidZero === true || s.freeByEffect !== false)
}

function actionHasEndCurrentStep(action: EffectAction): boolean {
    if (action.type === "endCurrentStep") return true
    if (action.type === "sequence" || action.type === "simultaneous") return action.actions.some(actionHasEndCurrentStep)
    if (action.type === "if") return actionHasEndCurrentStep(action.then) || (action.else !== undefined && actionHasEndCurrentStep(action.else))
    if (action.type === "pay") return actionHasEndCurrentStep(action.then)
    return false
}

function subjectStillOnField(state: GameState, subjects: ZeroCounterSubject[], entry?: ZeroEntry): boolean {
    return subjects.some((s) => {
        if (entry !== undefined && !subjectMatchesEntry(s, entry)) return false
        const inst = findInstanceAnywhere(state, s.instanceId)
        return inst !== undefined && isOnFieldAnyZone(state.players[s.ownerPid], s.instanceId)
    })
}

export function zeroCounterCandidateUsable(state: GameState, pid: PlayerId, cardId: string, subjects: ZeroCounterSubject[]): boolean {
    const card = getCard(cardId)
    const entry = zeroCounterEntryOf(card)
    if (entry === undefined) return false
    if (!subjectStillOnField(state, subjects, entry)) return false
    if (handCardBanned(state, pid, cardId) !== null) return false
    if (hasMagicRestriction(state, pid, "noFreeCastOpponent")) return false
    if (magicUseRestriction(state, pid, card, entry.timing, undefined, true) !== null) return false
    if (!canPayMagicFreeUseSurcharge(state, pid, card)) return false
    if (actionHasEndCurrentStep(entry.action) && state.phase === "attack" && attackStepEndBlockedByEffect(state, pid)) return false
    if (magicTargetMissing(state, pid, card, entry.timing)) return false
    return true
}

export function zeroCounterCandidates(state: GameState, pid: PlayerId, subjects: ZeroCounterSubject[]): string[] {
    return state.players[pid].hand.filter((cardId) => zeroCounterCandidateUsable(state, pid, cardId, subjects))
}

// 預けた列から取り出すときの「見送り」（使えるカードが無い）。項目はフレームで運ばれるので、action から判定し直す
export function zeroCounterFrameSkipped(state: GameState, action: EffectAction): boolean {
    return action.type === "zeroCounterWindow" && action.stage === "present" && zeroCounterCandidates(state, action.responderPid, action.subjects).length === 0
}

export function zeroCounterWindowItem(
    state: GameState,
    responderPid: PlayerId,
    actorPid: PlayerId,
    subjects: ZeroCounterSubject[],
): CollectedTrigger {
    const action: PresentAction = { type: "zeroCounterWindow", stage: "present", responderPid, actorPid, subjects }
    return {
        key: `zeroCounterWindow:${responderPid}`,
        label: "相手の無償召喚への割り込み",
        frame: { kind: "action", selfInstanceId: null, actorPid: responderPid, action },
        // 使えるカードが無ければ列に並べない（並べると、ほかの割り込みと重なったときに順番を聞いてしまう）
        skip: () => zeroCounterFrameSkipped(state, action),
        run: () => runZeroCounterWindow(state, action),
        // 1つの効果で何体召喚しても、聞くのは1回（預ける列の側で subjects をまとめる）
        mergeKey: `zeroCounterWindow:${responderPid}`,
    }
}

function uniqueCandidates(cardIds: string[]): string[] {
    return [...new Set(cardIds)]
}

function optionLabel(cardId: string): string {
    const card = getCard(cardId)
    const entry = zeroCounterEntryOf(card)
    return entry?.timing === "zeroCounter" ? `【ゼロカウンター】${card.name}を使用する` : `${card.name}を使用する`
}

function windowGroupLabel(cardIds: string[]): string {
    return cardIds.length > 0 && cardIds.every((id) => zeroCounterEntryOf(getCard(id))?.timing === "zeroCounter")
        ? "【ゼロカウンター】"
        : "手札のマジック"
}

function askPresent(
    state: GameState,
    action: PresentAction,
    presented: string[],
    candidates: string[],
    stage: "present" | "addMore",
): void {
    const unique = uniqueCandidates(candidates)
    const heading = windowGroupLabel(unique)
    suspend(state, {
        pid: action.responderPid,
        kind: "option",
        prompt: stage === "present" ? `${heading}を使用しますか？` : `${heading}を追加で同時に提示しますか？`,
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
    log(state, `${state.players[action.responderPid].name}は手札の${windowGroupLabel(presented)}を提示した：${names.join("、")}`)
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
        prompt: `${windowGroupLabel([...ordered, ...remaining])}の解決順を選んでください（${ordered.length + 1}番目）`,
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
            if (idx >= 0) takeFromHand(state, action.responderPid, idx, { noReduceReason: "revealToInspect" })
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
    takeFromHand(state, info.responderPid, idx, { noReduceReason: "revealToInspect" })
    const presented = [...info.presented, pick]
    const more = zeroCounterCandidates(state, info.responderPid, info.subjects)
    if (more.length > 0) askPresent(state, action, presented, more, "addMore")
    else askOrderOrResolve(state, action, presented)
    return null
}

function returnPresentedToHand(state: GameState, pid: PlayerId, cardIds: string[], reason: string): void {
    addToHand(state, pid, cardIds, { noGainReason: "restoreRevealed" })
    for (const cardId of cardIds) {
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
        // 提示しただけでは手札は減っていない。使うと決まったこのときに数える（Q6301「破棄したとき・使用したとき」。使えずに手札へ戻った分は数えない）
        queueHandReduced(state, action.responderPid, 1)
        noteCoverage(entry, "magic")
        const prefix = entry.timing === "zeroCounter" ? "【ゼロカウンター】" : ""
        log(state, `${state.players[action.responderPid].name}は${prefix}${card.name}を使用した。（コスト0）`)
        const continuation: ResolveAction = { ...action, presented }
        const surcharge = payMagicFreeUseSurcharge(
            state,
            action.responderPid,
            card,
            { type: "useMagicCard", cardId, timing: entry.timing, paidCost: false, fromHand: true },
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
        useMagicByEffect(state, action.responderPid, cardId, entry.timing, false, undefined, false, undefined, undefined, true)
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
