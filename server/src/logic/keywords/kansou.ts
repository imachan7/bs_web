// 手札にあるカードが自分のスピリットの宣言をきっかけにそのスピリットと非召喚入れ替えを行う処理（kind:"handSwapOnEvent"・F5054-4【換装】）。
// 入れ替え本体は handSwap.ts の swapCardWithFieldSpirit、入れ替え可否は shared/rules/handSwap.ts の canSwapWithFieldSpirit をそのまま共用する。
// 【換装】はプレイヤーごとにターン1回（Q1220）。SD52-001-2（setKeywordTurnLimit）でこのターンの上限を2回に広げられる（Q17129・Q17130）。
import { FROM_HAND } from "../../../../shared/rules/handCardTax"
import { noteCoverage } from "../../../../shared/coverage"
import { KEYWORD_REGISTRY } from "../../../../shared/keywords"
import { handCardBanned, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import { handCardUseTaxDenial } from "../../../../shared/rules/handCardTax"
import { canSwapWithFieldSpirit } from "../../../../shared/rules/handSwap"
import { unknownCondition } from "../../../../shared/unknownCondition"
import type { CardInstance, EffectDef, GameState, Keyword, PlayerId } from "../../type"
import type { ActionHandler } from "../actions/types"
import type { CollectedTrigger } from "../blockDeclared"
import { payHandCardUseTax } from "../effectTax"
import { getCard, log, suspend } from "../GameState"
import { swapCardWithFieldSpirit } from "../handSwap"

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

function applyHandSwapOnEvent(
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

    player.hand.splice(handIndex, 1)
    const { oldCardId } = swapCardWithFieldSpirit(state, pid, cardId, target, effect.posture, "hand", "hand")
    recordTurnLimitUse(state, pid, effect.turnLimit)

    const postureText = effect.posture === "refreshed" ? "回復状態で" : ""
    const kwText = effect.keyword !== undefined ? `【${KEYWORD_REGISTRY[effect.keyword].label}】で` : ""
    log(
        state,
        `${player.name}は${kwText}手札の${getCard(cardId).name}を${getCard(oldCardId).name}と${postureText}入れ替え、${getCard(oldCardId).name}を手札に戻した。`,
    )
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

export const setKeywordTurnLimitHandler: ActionHandler<"setKeywordTurnLimit"> = (ctx, action) => {
    const { state, owner } = ctx
    const cur = handSwapKeywordLimit(state, owner, action.keyword)
    const next = Math.max(cur, action.max)
    const byPid = (state.handSwapKeywordLimitThisTurn ??= {})
    const byKw = (byPid[owner] ??= {})
    byKw[action.keyword] = next
    log(state, `${state.players[owner].name}はこのターンの間、【${KEYWORD_REGISTRY[action.keyword].label}】を合計${next}回まで使用できる。`)
}
