// 【覇導】（BS55-TCP04〜TCP09・docs/design/TENSEI_LATTER.md §3）。
// 手札のマジックを、決まった出来事のときにコストを支払わずに使用する。
// ・ターンに1回はカードごとではなくプレイヤーごと（Q25750：player.hadouUsedThisTurn === state.turn）
// ・「コストを支払わずに使用できない」（noFreeCastOpponent）で止まる（Q21976）
// ・普通のフラッシュ使用では転醒できない（Q25751）
// ・相手が「場に残す」「手札に戻す」「回復する」等で打ち消しても、条件を満たしていれば転醒できる（Q25749 など）
// ・使い終わったマジックがトラッシュへ行く前に裏返す
import type { CardData, EffectDef, GameState, PlayerId } from "../type"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import type { FieldEventExtraItem, LifeLossCause } from "./fieldEventTriggers"
import { hasMagicRestriction } from "../../../shared/cost"
import { handCardBanned, timedFlashLocked, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { getCard, log, pushResumeFrames, pushSameEffectContinuation, suspend } from "./GameState"
import { resolveAction } from "./EffectModules"
import { queueHandReduced } from "./fieldEventTriggers"
import { effectMagicUseDenial } from "./magic/effectUse"
import { beginMagicUse, finishMagicUseOrDefer } from "./magic/inUse"
import { recordMagicUse, lastMovedOf, lastPlacedCoresOf, lastTargetsOf, lastVanishedOf, newRecordScope } from "./record"
import { chargeEffectFlashUse } from "./flashUseTax"
import { countOf } from "./count"

type HadouEffect = Extract<EffectDef, { kind: "hadou" }>

function hadouDenial(state: GameState, pid: PlayerId, card: CardData): string | null {
    if (state.winner !== null) return "決着済み"
    if (state.players[pid].hadouUsedThisTurn === state.turn) return "このターンはすでに【覇導】を使用している"
    if (hasMagicRestriction(state, pid, "noFreeCastOpponent")) return "コストを支払わずに使用できない"
    if (zoneSpiritEffectsDisabled(state, card.cardId)) return "効果が無効"
    if (handCardBanned(state, pid, card.cardId) !== null) return "手札のカードを使用できない"
    if (timedFlashLocked(state, pid, true, card.cardId)) return "フラッシュ使用不可"
    return effectMagicUseDenial(state, pid, card, "flash", undefined, true)
}

function hadouItemsForEvent(
    state: GameState,
    holderPid: PlayerId,
    event: HadouEffect["event"],
): { cardId: string; effect: HadouEffect; label: string }[] {
    if (state.winner !== null) return []
    if (state.players[holderPid].hadouUsedThisTurn === state.turn) return []
    if (hasMagicRestriction(state, holderPid, "noFreeCastOpponent")) return []
    const out: { cardId: string; effect: HadouEffect; label: string }[] = []
    for (const cardId of state.players[holderPid].hand) {
        const card = getCard(cardId)
        const effect = card.effects.find((e): e is HadouEffect => e.kind === "hadou" && e.event === event)
        if (!effect) continue
        if (hadouDenial(state, holderPid, card) !== null) continue
        out.push({ cardId, effect, label: `${card.name}（【覇導】コスト不払い使用）` })
    }
    return out
}

export function opponentBattlerAttackedHadouItems(state: GameState, holderPid: PlayerId): CollectedTrigger[] {
    return hadouItemsForEvent(state, holderPid, "opponentBattlerAttacked").map((h, i) => ({
        key: `hadou:attack:${holderPid}:${h.cardId}:${i}`,
        label: h.label,
        frame: {
            kind: "action",
            selfInstanceId: null,
            actorPid: holderPid,
            action: { type: "resolveHadouMagic", pid: holderPid, cardId: h.cardId, effectId: h.effect.id },
        },
        run: () => resolveHadouMagicAsk(state, holderPid, h.cardId, h.effect.id),
    }))
}

export function ownLifeLostByOpponentHadouItems(
    state: GameState,
    holderPid: PlayerId,
    cause: LifeLossCause | undefined,
): FieldEventExtraItem[] {
    if (state.players[holderPid].life <= 0) return []
    const byOpponent = cause !== undefined && cause.pid !== holderPid && cause.kind !== "cost"
    if (!byOpponent) return []
    return hadouItemsForEvent(state, holderPid, "ownLifeLostByOpponent").map((h, i) => ({
        key: `hadou:lifeLost:${holderPid}:${h.cardId}:${i}`,
        label: h.label,
        action: { type: "resolveHadouMagic", pid: holderPid, cardId: h.cardId, effectId: h.effect.id },
        selfInstanceId: null,
        actorPid: holderPid,
    }))
}

export function ownSpiritDestroyedOrVanishedByOpponentHadouItems(state: GameState, holderPid: PlayerId): CollectedTrigger[] {
    return hadouItemsForEvent(state, holderPid, "ownSpiritDestroyedOrVanishedByOpponent").map((h, i) => ({
        key: `hadou:spiritGone:${holderPid}:${h.cardId}:${i}`,
        label: h.label,
        frame: {
            kind: "action",
            selfInstanceId: null,
            actorPid: holderPid,
            action: { type: "resolveHadouMagic", pid: holderPid, cardId: h.cardId, effectId: h.effect.id },
        },
        run: () => resolveHadouMagicAsk(state, holderPid, h.cardId, h.effect.id),
    }))
}

export function opponentSummonEffectResolvedHadouItems(
    state: GameState,
    holderPid: PlayerId,
    eventInfo: { fromKourin?: true; summonSourceType?: string } | undefined,
): FieldEventExtraItem[] {
    if (eventInfo?.fromKourin === true) return []
    if (eventInfo?.summonSourceType !== "spirit" && eventInfo?.summonSourceType !== "ultimate") return []
    return hadouItemsForEvent(state, holderPid, "opponentSummonEffectResolved").map((h, i) => ({
        key: `hadou:summonResolved:${holderPid}:${h.cardId}:${i}`,
        label: h.label,
        action: { type: "resolveHadouMagic", pid: holderPid, cardId: h.cardId, effectId: h.effect.id },
        selfInstanceId: null,
        actorPid: holderPid,
    }))
}

function checkHadouRebirthIf(state: GameState, cond: HadouEffect["rebirthIf"], scope: string): boolean {
    switch (cond.kind) {
        case "lastDestroyedCountAtLeast":
            return (state.lastDestroyedCount?.[scope] ?? 0) >= cond.count
        case "lastVanishedAtLeast":
            return lastVanishedOf(state, scope).length >= cond.count
        case "lastTargetsAtLeast":
            return lastTargetsOf(state, scope).length >= cond.count
        case "lastMovedAtLeast":
            return lastMovedOf(state, scope).length >= cond.count
        case "lastPlacedCoresAtLeast":
            return lastPlacedCoresOf(state, scope) >= cond.count
        case "lastMovedIncludesCardType":
            return lastMovedOf(state, scope).some((id) => {
                const c = getCard(id)
                if (c.type !== cond.cardType) return false
                if (cond.nexusKind !== undefined) return c.type === "nexus" && c.nexusKind === cond.nexusKind
                return true
            })
        default: {
            const _never: never = cond
            throw new Error(`hadou.rebirthIf: 想定外の条件: ${JSON.stringify(_never)}`)
        }
    }
}

export function resolveHadouMagicAsk(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    if (!state.players[pid].hand.includes(cardId)) return
    const card = getCard(cardId)
    const effect = card.effects.find((e): e is HadouEffect => e.kind === "hadou" && e.id === effectId)
    if (!effect) return
    if (hadouDenial(state, pid, card) !== null) return
    if (state.interactiveTargets) {
        const rebirthNote = card.face === "front" && card.rebirth[0] !== undefined
            ? `（条件達成で転醒：カウント${card.rebirth[0].countMax}以下・2コスト）`
            : ""
        suspend(state, {
            pid,
            kind: "option",
            prompt: `【覇導】${card.name}をコストを支払わずに使用しますか？${rebirthNote}`,
            candidates: [],
            options: ["使用する", "使用しない"],
            optional: false,
            action: { type: "resolveHadouMagic", pid, cardId, effectId },
            selfInstanceId: null,
            sourceCardId: cardId,
            effectDefId: effectId,
        })
        return
    }
    useHadouMagic(state, pid, cardId, effectId)
}

export function useHadouMagic(state: GameState, pid: PlayerId, cardId: string, effectId: string, flashTaxPaid = false): void {
    const player = state.players[pid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const card = getCard(cardId)
    const effect = card.effects.find((e): e is HadouEffect => e.kind === "hadou" && e.id === effectId)
    if (!effect) return
    if (hadouDenial(state, pid, card) !== null) return
    const tax = chargeEffectFlashUse(state, pid, {
        paid: flashTaxPaid,
        again: { type: "resolveHadouMagic", pid, cardId, effectId, flashTaxPaid: true },
        selfInstanceId: null,
        sourceCardId: cardId,
    })
    if (tax !== "go") return
    noteCoverage(effect, "hadou")
    player.hadouUsedThisTurn = state.turn
    player.hand.splice(handIndex, 1)
    queueHandReduced(state, pid, 1)
    log(state, `${player.name}は手札の${card.name}の【覇導】をコストを支払わずに使用した。`)

    const magicUseId = beginMagicUse(state, pid, cardId)
    recordMagicUse(state, pid, card, "flash")
    const scope = newRecordScope()
    const finishAction = {
        type: "finishHadouInternal" as const,
        pid,
        cardId,
        effectId,
        magicUseId,
        recordScope: scope,
    }
    const prevScope = state.recordScope
    state.recordScope = scope
    try {
        resolveAction(state, pid, null, effect.action, undefined, card.colors, card.type, undefined, undefined, card.cardId)
    } finally {
        if (prevScope !== undefined) state.recordScope = prevScope
        else delete state.recordScope
    }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [
            { kind: "action", selfInstanceId: null, actorPid: pid, action: finishAction },
        ])
        pushResumeFrames(state, [
            { kind: "action", selfInstanceId: null, action: { type: "finishMagicUse", magicUseId } },
        ])
        return
    }
    finishHadou(state, pid, cardId, effectId, magicUseId, scope)
    finishMagicUseOrDefer(state, magicUseId)
}

function finishHadou(state: GameState, pid: PlayerId, cardId: string, effectId: string, magicUseId: string, scope: string): void {
    if (state.winner !== null) return
    const card = getCard(cardId)
    const effect = card.effects.find((e): e is HadouEffect => e.kind === "hadou" && e.id === effectId)
    if (!effect || card.face !== "front") return
    const ok = checkHadouRebirthIf(state, effect.rebirthIf, scope)
    if (!ok) return
    const magicEntry = state.magicsInUse?.find((m) => m.id === magicUseId && m.pid === pid && m.dest === undefined)
    if (!magicEntry) return
    const matched = card.rebirth
        .map((r, rebirthIndex) => ({ r, rebirthIndex }))
        .filter(({ r }) => r.when.some((w) => w.on === "hadouSucceeded") && countOf(state, pid) <= r.countMax)
        .map(({ rebirthIndex }) => ({
            magicUseId,
            rebirthIndex,
            requireDestroyWaitingIds: [] as string[],
        }))
    if (matched.length === 0) return
    resolveAction(
        state,
        pid,
        null,
        { type: "rebirthBundleInternal", reason: `【覇導】${card.name}`, entries: matched },
        undefined,
        card.colors,
        card.type,
        undefined,
        undefined,
        card.cardId,
    )
}

const resolveHadouMagicHandler: ActionHandler<"resolveHadouMagic"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    if (action.flashTaxPaid === true) {
        useHadouMagic(state, action.pid, action.cardId, action.effectId, true)
        return
    }
    if (chosenOption === undefined) {
        resolveHadouMagicAsk(state, action.pid, action.cardId, action.effectId)
        return
    }
    if (chosenOption !== "使用する") {
        log(state, `${getCard(action.cardId).name}の【覇導】は使用しなかった。`)
        return
    }
    useHadouMagic(state, action.pid, action.cardId, action.effectId)
}

const finishHadouInternalHandler: ActionHandler<"finishHadouInternal"> = (ctx, action) => {
    finishHadou(ctx.state, action.pid, action.cardId, action.effectId, action.magicUseId, action.recordScope)
}

const handlers = {
    resolveHadouMagic: resolveHadouMagicHandler,
    finishHadouInternal: finishHadouInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
