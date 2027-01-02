// 手札にあるカードが自分のスピリットの宣言をきっかけにそのスピリットと非召喚入れ替えを行う処理（kind:"handSwapOnEvent"・F5054-4【換装】）。
// 入れ替え本体は handSwap.ts の swapCardWithFieldSpirit、入れ替え可否は shared/rules/handSwap.ts の canSwapWithFieldSpirit をそのまま共用する。
// 【換装】はプレイヤーごとにターン1回（Q1220）。SD52-001-2（setKeywordTurnLimit）でこのターンの上限を2回に広げられる（Q17129・Q17130）。
import { FROM_HAND } from "../../../../shared/rules/handCardTax"
import { noteCoverage } from "../../../../shared/coverage"
import { KEYWORD_REGISTRY } from "../../../../shared/keywords"
import { currentLevel, handCardBanned, instColors, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import { noSummonTriggerByCost } from "../../../../shared/rules/constraints"
import { entryActive } from "../../../../shared/rules/effectStop"
import { handCardUseTaxDenial } from "../../../../shared/rules/handCardTax"
import { canSwapWithFieldSpirit, type HandSwapEffect } from "../../../../shared/rules/handSwap"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardInstance, EffectAction, EffectDef, GameState, Keyword, PlayerId } from "../../type"
import type { ActionHandler } from "../actions/types"
import type { CollectedTrigger } from "../blockDeclared"
import { takeCoreGainAllowance } from "../coreGainCap"
import { payHandCardUseTax } from "../effectTax"
import { resolveAction } from "../EffectModules"
import { getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { swapCardWithFieldSpirit } from "../handSwap"
import { takeFromHand } from "../zones/hand"
import { fireSummonTrigger } from "../triggers"

export type HandSwapOnEventEffect = Extract<EffectDef, { kind: "handSwapOnEvent" }>
export type HandSwapOnEventType = HandSwapOnEventEffect["event"]

export function handSwapKeywordLimit(state: GameState, pid: PlayerId, keyword: Keyword): number {
    return state.handSwapKeywordLimitThisTurn?.[pid]?.[keyword] ?? 1
}

export function handSwapKeywordUsed(state: GameState, pid: PlayerId, keyword: Keyword): number {
    return state.handSwapKeywordUsedThisTurn?.[pid]?.[keyword] ?? 0
}

export function handSwapKeywordRemaining(state: GameState, pid: PlayerId, keyword: Keyword): number {
    return Math.max(0, handSwapKeywordLimit(state, pid, keyword) - handSwapKeywordUsed(state, pid, keyword))
}

function turnLimitAllows(state: GameState, pid: PlayerId, limit: HandSwapOnEventEffect["turnLimit"]): boolean {
    if (limit === "none") return true
    switch (limit.scope) {
        case "playerByKeyword":
            return handSwapKeywordRemaining(state, pid, limit.keyword) > 0
        default: {
            const _exhaustive: never = limit.scope
            unknownCondition("handSwapOnEvent.turnLimit", _exhaustive)
            return false
        }
    }
}

function recordTurnLimitUse(state: GameState, pid: PlayerId, limit: HandSwapOnEventEffect["turnLimit"]): void {
    if (limit === "none") return
    switch (limit.scope) {
        case "playerByKeyword": {
            const kw = limit.keyword
            const byPid = (state.handSwapKeywordUsedThisTurn ??= {})
            const byKw = (byPid[pid] ??= {})
            byKw[kw] = (byKw[kw] ?? 0) + 1
            return
        }
        default: {
            const _exhaustive: never = limit.scope
            unknownCondition("handSwapOnEvent.turnLimit", _exhaustive)
            return
        }
    }
}

interface HandSwapOnEventCandidate {
    cardId: string
    effect: HandSwapOnEventEffect
}

function handSwapOnEventCandidates(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    event: HandSwapOnEventType,
): HandSwapOnEventCandidate[] {
    if (handCardUseTaxDenial(state, pid, 0, FROM_HAND, "spiritEffect", 0) !== null) return []
    const out: HandSwapOnEventCandidate[] = []
    const seen = new Set<string>()
    for (const cardId of state.players[pid].hand) {
        if (seen.has(cardId)) continue
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        if (handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e): e is HandSwapOnEventEffect => e.kind === "handSwapOnEvent" && e.event === event,
        )
        if (!effect) continue
        if (!turnLimitAllows(state, pid, effect.turnLimit)) continue
        if (!canSwapWithFieldSpirit(state, pid, target, effect.subjectFilter, { sourceCardId: cardId, isChange: false, oldDest: "hand" })) continue
        seen.add(cardId)
        out.push({ cardId, effect })
    }
    return out
}

// 宣言した自分のスピリットと入れ替えられる手札のカードを、同時発揮の1項目にまとめて返す。
// 相手ターン（ブロック宣言時）にターンプレイヤーへ手札のカード名が漏れないよう、項目ラベルにはカード名を出さない
export function handSwapOnEventItems(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    event: HandSwapOnEventType,
): CollectedTrigger[] {
    const candidates = handSwapOnEventCandidates(state, pid, target, event)
    if (candidates.length === 0) return []
    const kw = candidates[0]!.effect.keyword
    const labelSuffix = kw !== undefined ? `【${KEYWORD_REGISTRY[kw].label}】` : "入れ替え"
    return [
        {
            key: `handSwapOnEvent:${event}:${pid}:${target.instanceId}`,
            label: `${state.players[pid].name}の手札の${labelSuffix}`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandSwapOnEvent", pid, event, targetInstanceId: target.instanceId },
            },
            run: () => resolveHandSwapOnEvent(state, pid, event, target.instanceId),
        },
    ]
}

type OnKeywordReturnToHandEffect = Extract<EffectDef, { kind: "onKeywordReturnToHand" }>
type TriggeredEffect = Extract<EffectDef, { kind: "triggered" }>

type KansouBeforeReturn =
    | { interruptKind: "onFlip"; interrupt: OnKeywordReturnToHandEffect; entries: TriggeredEffect[] }
    | { interruptKind: "onSummon"; entries: TriggeredEffect[] }

function activeKansouBeforeReturn(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    keyword: Keyword | undefined,
): KansouBeforeReturn | null {
    if (keyword !== "kansou") return null
    const level = currentLevel(target).level
    const effects = getCard(target.cardId).effects
    const interrupt = effects.find(
        (e): e is OnKeywordReturnToHandEffect =>
            e.kind === "onKeywordReturnToHand" && e.keyword === keyword && entryActive(state, pid, target, e, level),
    )
    if (interrupt) {
        const onFlipEntries = effects.filter(
            (e): e is TriggeredEffect =>
                e.kind === "triggered" && e.trigger === interrupt.fireOwnTrigger && entryActive(state, pid, target, e, level),
        )
        if (onFlipEntries.length > 0) return { interruptKind: "onFlip", interrupt, entries: onFlipEntries }
    }
    // C16A-15（CB16-031・Q14602・Q14604・Q14605）：【換装】で入れ替え対象に指定したとき、手札に戻る前に『このスピリットの召喚時』効果として割り込み発揮できる
    const summonEntries = effects.filter(
        (e): e is TriggeredEffect =>
            e.kind === "triggered" &&
            e.trigger === "onSummon" &&
            e.alsoOnKansouSwapOut === true &&
            entryActive(state, pid, target, e, level),
    )
    if (summonEntries.length > 0) {
        if (noSummonTriggerByCost(state, target, pid)) {
            log(state, `${getCard(target.cardId).name}：召喚時効果は発揮されなかった。`)
            return null
        }
        return { interruptKind: "onSummon", entries: summonEntries }
    }
    return null
}

function performHandSwapWithField(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    handCardId: string,
    effect: HandSwapEffect,
    target: CardInstance,
): void {
    const player = state.players[pid]
    const idx = player.hand[handIndex] === handCardId ? handIndex : player.hand.indexOf(handCardId)
    if (idx === -1) return
    noteCoverage(effect, "handSwapWithField")

    takeFromHand(state, pid, idx)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, handCardId, target, "keep", "hand", "hand")
    if (effect.turnLimit !== undefined) recordTurnLimitUse(state, pid, effect.turnLimit)

    const kwText = effect.keyword !== undefined ? `【${KEYWORD_REGISTRY[effect.keyword].label}】で` : ""
    log(
        state,
        `${player.name}は${kwText}手札の${getCard(handCardId).name}を${getCard(oldCardId).name}と入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

function performHandSwapOnEvent(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    cardId: string,
    effect: HandSwapOnEventEffect,
): void {
    const player = state.players[pid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    if (handCardUseTaxDenial(state, pid, 0, FROM_HAND, "spiritEffect", 0) !== null) return
    payHandCardUseTax(state, pid, FROM_HAND, "spiritEffect")
    noteCoverage(effect, "handSwapOnEvent")

    takeFromHand(state, pid, handIndex)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, cardId, target, effect.posture, "hand", "hand")
    recordTurnLimitUse(state, pid, effect.turnLimit)

    const postureText = effect.posture === "refreshed" ? "回復状態で" : ""
    const kwText = effect.keyword !== undefined ? `【${KEYWORD_REGISTRY[effect.keyword].label}】で` : ""
    log(
        state,
        `${player.name}は${kwText}手札の${getCard(cardId).name}を${getCard(oldCardId).name}と${postureText}入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
}

function completeHandSwapOnEvent(
    state: GameState,
    action: Extract<EffectAction, { type: "completeHandSwapOnEvent" }>,
): void {
    const target = state.players[action.pid].field.spirits.find((s) => s.instanceId === action.targetInstanceId)
    if (!target) return
    if (action.swapKind === "withField") {
        const effect = getCard(action.handCardId).effects.find(
            (e): e is HandSwapEffect => e.kind === "handSwapWithField" && e.id === action.handEffectId,
        )
        if (!effect) return
        performHandSwapWithField(state, action.pid, action.handIndex ?? -1, action.handCardId, effect, target)
        return
    }
    const effect = getCard(action.handCardId).effects.find(
        (e): e is HandSwapOnEventEffect => e.kind === "handSwapOnEvent" && e.id === action.handEffectId,
    )
    if (!effect) return
    performHandSwapOnEvent(state, action.pid, target, action.handCardId, effect)
}

function fireKansouBeforeReturnAndSwap(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    handCardId: string,
    handEffectId: string,
    before: KansouBeforeReturn,
    swapKind: "onEvent" | "withField" = "onEvent",
    handIndex?: number,
): void {
    const entry = before.entries[0]!
    if (before.interruptKind === "onSummon") {
        log(state, `${getCard(target.cardId).name}は【換装】で手札に戻る前に召喚時効果を発揮した。`)
        fireSummonTrigger(state, pid, target, false, [entry.id])
    } else {
        noteCoverage(entry, "triggered")
        log(state, `${getCard(target.cardId).name}は【換装】で手札に戻る前に転醒時効果を発揮した。`)
        resolveAction(
            state,
            pid,
            target,
            entry.action,
            undefined,
            instColors(target),
            getCard(target.cardId).type,
            undefined,
            undefined,
            target.cardId,
            undefined,
            undefined,
            target.instanceId,
        )
    }
    const completeAction: Extract<EffectAction, { type: "completeHandSwapOnEvent" }> = {
        type: "completeHandSwapOnEvent",
        pid,
        targetInstanceId: target.instanceId,
        handCardId,
        handEffectId,
        ...(swapKind === "withField" ? { swapKind: "withField", ...(handIndex !== undefined ? { handIndex } : {}) } : {}),
    }
    if (state.winner) return
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action: completeAction }])
        return
    }
    completeHandSwapOnEvent(state, completeAction)
}

export function runKansouHandSwapWithField(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effect: HandSwapEffect,
    target: CardInstance,
): void {
    const player = state.players[pid]
    const handCardId = player.hand[handIndex]
    if (handCardId === undefined) return
    if (effect.cost?.voidOneToTarget === true) {
        const taken = takeCoreGainAllowance(state, pid, "spirit", "void", "field", 1, getCard(handCardId).colors)
        if (taken < 1) {
            log(state, `${getCard(handCardId).name}：効果によりボイドからコアを置けなかったため入れ替えられない。`)
            return
        }
        target.cores += 1
        log(state, `${player.name}はボイドからコア1個を${getCard(target.cardId).name}に置いた。`)
    }
    const before = activeKansouBeforeReturn(state, pid, target, effect.keyword)
    if (before !== null) {
        if (before.interruptKind === "onFlip") noteCoverage(before.interrupt, "onKeywordReturnToHand")
        const label = before.interruptKind === "onSummon" ? "召喚時効果" : "転醒時効果"
        if (state.interactiveTargets) {
            suspend(state, {
                pid,
                kind: "option",
                prompt: `${getCard(target.cardId).name}：手札に戻る前に${label}を発揮しますか？`,
                candidates: [],
                options: ["発揮する", "発揮しない"],
                sourceCardId: target.cardId,
                optional: false,
                action: {
                    type: "resolveKansouBeforeReturn",
                    pid,
                    targetInstanceId: target.instanceId,
                    handCardId,
                    handEffectId: effect.id,
                    swapKind: "withField",
                    handIndex,
                },
                selfInstanceId: target.instanceId,
            })
            return
        }
        fireKansouBeforeReturnAndSwap(state, pid, target, handCardId, effect.id, before, "withField", handIndex)
        return
    }
    performHandSwapWithField(state, pid, handIndex, handCardId, effect, target)
}

function applyHandSwapOnEvent(
    state: GameState,
    pid: PlayerId,
    target: CardInstance,
    cardId: string,
    effect: HandSwapOnEventEffect,
): void {
    const player = state.players[pid]
    if (!player.hand.includes(cardId)) return
    if (handCardUseTaxDenial(state, pid, 0, FROM_HAND, "spiritEffect", 0) !== null) return

    const before = activeKansouBeforeReturn(state, pid, target, effect.keyword)
    if (before !== null) {
        if (before.interruptKind === "onFlip") noteCoverage(before.interrupt, "onKeywordReturnToHand")
        const label = before.interruptKind === "onSummon" ? "召喚時効果" : "転醒時効果"
        if (state.interactiveTargets) {
            suspend(state, {
                pid,
                kind: "option",
                prompt: `${getCard(target.cardId).name}：手札に戻る前に${label}を発揮しますか？`,
                candidates: [],
                options: ["発揮する", "発揮しない"],
                sourceCardId: target.cardId,
                optional: false,
                action: {
                    type: "resolveKansouBeforeReturn",
                    pid,
                    targetInstanceId: target.instanceId,
                    handCardId: cardId,
                    handEffectId: effect.id,
                },
                selfInstanceId: target.instanceId,
            })
            return
        }
        fireKansouBeforeReturnAndSwap(state, pid, target, cardId, effect.id, before)
        return
    }

    performHandSwapOnEvent(state, pid, target, cardId, effect)
}

export function resolveHandSwapOnEvent(
    state: GameState,
    pid: PlayerId,
    event: HandSwapOnEventType,
    targetInstanceId: string,
): void {
    const target = state.players[pid].field.spirits.find((s) => s.instanceId === targetInstanceId)
    if (!target) return
    const candidates = handSwapOnEventCandidates(state, pid, target, event)
    if (candidates.length === 0) return

    if (state.interactiveTargets) {
        const targetName = getCard(target.cardId).name
        if (candidates.length === 1) {
            const only = candidates[0]!
            suspend(state, {
                pid,
                kind: "option",
                prompt: `${getCard(only.cardId).name}を${targetName}と入れ替えますか？`,
                candidates: [],
                options: ["入れ替える", "入れ替えない"],
                sourceCardId: only.cardId,
                optional: false,
                action: { type: "resolveHandSwapOnEvent", pid, event, targetInstanceId },
                selfInstanceId: null,
            })
            return
        }
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${targetName}と入れ替える手札のカードを選んでください`,
            candidates: [],
            options: [...candidates.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}と入れ替える`), "入れ替えない"],
            optionCards: [...candidates.map((c) => ({ cardId: c.cardId, zone: "hand" as const })), null],
            optional: false,
            action: { type: "resolveHandSwapOnEvent", pid, event, targetInstanceId },
            selfInstanceId: null,
        })
        return
    }

    const first = candidates[0]!
    applyHandSwapOnEvent(state, pid, target, first.cardId, first.effect)
}

export const resolveHandSwapOnEventHandler: ActionHandler<"resolveHandSwapOnEvent"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    if (chosenOption === undefined) {
        resolveHandSwapOnEvent(state, action.pid, action.event, action.targetInstanceId)
        return
    }
    const target = state.players[action.pid].field.spirits.find((s) => s.instanceId === action.targetInstanceId)
    if (!target) return
    const candidates = handSwapOnEventCandidates(state, action.pid, target, action.event)
    if (candidates.length === 0) return
    if (chosenOption === "入れ替えない") {
        log(state, `${state.players[action.pid].name}は入れ替えなかった。`)
        return
    }
    const picked =
        chosenOption === "入れ替える"
            ? candidates[0]
            : candidates[parseInt(chosenOption, 10) - 1]
    if (!picked) return
    applyHandSwapOnEvent(state, action.pid, target, picked.cardId, picked.effect)
}

export const resolveKansouBeforeReturnHandler: ActionHandler<"resolveKansouBeforeReturn"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    const target = state.players[action.pid].field.spirits.find((s) => s.instanceId === action.targetInstanceId)
    if (!target) return
    if (action.swapKind === "withField") {
        const effect = getCard(action.handCardId).effects.find(
            (e): e is HandSwapEffect => e.kind === "handSwapWithField" && e.id === action.handEffectId,
        )
        if (!effect) return
        if (chosenOption === "発揮する") {
            const before = activeKansouBeforeReturn(state, action.pid, target, effect.keyword)
            if (before !== null) {
                fireKansouBeforeReturnAndSwap(state, action.pid, target, action.handCardId, action.handEffectId, before, "withField", action.handIndex)
                return
            }
        }
        performHandSwapWithField(state, action.pid, action.handIndex ?? -1, action.handCardId, effect, target)
        return
    }
    const effect = getCard(action.handCardId).effects.find(
        (e): e is HandSwapOnEventEffect => e.kind === "handSwapOnEvent" && e.id === action.handEffectId,
    )
    if (!effect) return
    if (chosenOption === "発揮する") {
        const before = activeKansouBeforeReturn(state, action.pid, target, effect.keyword)
        if (before !== null) {
            fireKansouBeforeReturnAndSwap(state, action.pid, target, action.handCardId, action.handEffectId, before)
            return
        }
    }
    performHandSwapOnEvent(state, action.pid, target, action.handCardId, effect)
}

export const completeHandSwapOnEventHandler: ActionHandler<"completeHandSwapOnEvent"> = (ctx, action) => {
    completeHandSwapOnEvent(ctx.state, action)
}

export const setKeywordTurnLimitHandler: ActionHandler<"setKeywordTurnLimit"> = (ctx, action) => {
    const { state, owner } = ctx
    const cur = handSwapKeywordLimit(state, owner, action.keyword)
    const next = Math.max(cur, action.max)
    const byPid = (state.handSwapKeywordLimitThisTurn ??= {})
    const byKw = (byPid[owner] ??= {})
    byKw[action.keyword] = next
    log(state, `${state.players[owner].name}はこのターンの間、【${KEYWORD_REGISTRY[action.keyword].label}】を合計${next}回まで使用できる。`)
}
