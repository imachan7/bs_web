// 効果で《煌臨》させるアクション（KOURIN.md §7.2。BS41 u09）。
// 重ねる処理本体は既存 doKourinByMode（logic/keywords/kourin.ts）へ渡し、条件・移動の二重実装を作らない。
import type { ActionCtx, ActionRegistry } from "../actions/types"
import type { CardInstance, GameState, KourinByEffectAction, KourinMode, PlayerId } from "../../type"
import { zoneCardCostAs } from "../../../../shared/cost"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { kourinCheckCard } from "../../../../shared/rules/kourin"
import { matchesTarget } from "../../../../shared/rules/targetFilter"
import { getCard, log, suspend } from "../GameState"
import { currentRecordScope, lastSummonedOf, recordMoved } from "../record"
import { trashTakeableByEffect } from "../zones/trash"
import { chargeEffectFlashUse } from "../flashUseTax"
import { doKourinByMode } from "./kourin"

export interface KourinByEffectCandidate {
    from: KourinMode["from"]
    cardId: string
    zoneIndex: number
    targetIds: string[]
}

function buildMode(from: KourinMode["from"], action: KourinByEffectAction): KourinMode {
    return {
        from,
        soul: action.soul,
        condition: action.condition,
        timing: "byEffect",
    }
}

// card:"thisCard" のとき、いまこのカードが置かれているゾーンを特定する
function findThisCardZone(state: GameState, owner: PlayerId, cardId: string): { from: KourinMode["from"]; zoneIndex: number } | null {
    const player = state.players[owner]
    if (player.burst === cardId) return { from: "burst", zoneIndex: 0 }
    if (state.revealedCards?.pid === owner) {
        const idx = state.revealedCards.cardIds.indexOf(cardId)
        if (idx !== -1) return { from: "revealed", zoneIndex: idx }
    }
    const handIdx = player.hand.indexOf(cardId)
    if (handIdx !== -1) return { from: "hand", zoneIndex: handIdx }
    const trashIdx = player.trashCards.indexOf(cardId)
    if (trashIdx !== -1) return { from: "trash", zoneIndex: trashIdx }
    const tegamotoIdx = player.tegamoto.indexOf(cardId)
    if (tegamotoIdx !== -1) return { from: "tegamoto", zoneIndex: tegamotoIdx }
    return null
}

// action.target の制限に合う重ね先だけに絞り込む
function filterAllowedTargets(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    eventTargetId: string | undefined,
    target: KourinByEffectAction["target"],
    checkedCandidates: CardInstance[],
): string[] {
    if (target === "self") {
        if (!self) return []
        return checkedCandidates.some((c) => c.instanceId === self.instanceId) ? [self.instanceId] : []
    }
    if (target === "eventTarget") {
        if (eventTargetId === undefined) return []
        return checkedCandidates.some((c) => c.instanceId === eventTargetId) ? [eventTargetId] : []
    }
    if (target === "lastSummoned") {
        const summoned = lastSummonedOf(state)
        if (summoned.length === 0) return []
        return checkedCandidates.filter((c) => summoned.includes(c.instanceId)).map((c) => c.instanceId)
    }
    return checkedCandidates
        .filter((c) => matchesTarget(state, owner, c, target.choose))
        .map((c) => c.instanceId)
}

function validTargetsForCard(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    eventTargetId: string | undefined,
    action: KourinByEffectAction,
    from: KourinMode["from"],
    cardId: string,
): string[] {
    const mode = buildMode(from, action)
    const checked = kourinCheckCard(state, owner, cardId, mode)
    if (typeof checked === "string") return []
    return filterAllowedTargets(state, owner, self, eventTargetId, action.target, checked.candidates)
}

// 効果による《煌臨》で重ねられるカード候補（重ね先の組が1通り以上あるものだけ）を集める。
// 《煌臨》を持たないカードは kourinCheckCard が弾くため候補にならない
export function kourinByEffectCandidates(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    eventTargetId: string | undefined,
    sourceCardId: string | undefined,
    action: KourinByEffectAction,
): KourinByEffectCandidate[] {
    const player = state.players[owner]
    if (action.card === "thisCard") {
        const cardId = sourceCardId ?? self?.cardId ?? player.burst ?? undefined
        if (cardId === undefined) return []
        const located = findThisCardZone(state, owner, cardId)
        if (!located) return []
        const targetIds = validTargetsForCard(state, owner, self, eventTargetId, action, located.from, cardId)
        return targetIds.length > 0 ? [{ from: located.from, cardId, zoneIndex: located.zoneIndex, targetIds }] : []
    }

    const out: KourinByEffectCandidate[] = []
    for (const zone of action.card.from) {
        const list = zone === "hand" ? player.hand : zone === "tegamoto" ? player.tegamoto : player.trashCards
        for (let i = 0; i < list.length; i++) {
            const cardId = list[i]!
            if (zone === "trash" && !trashTakeableByEffect(state, cardId, owner, owner, sourceCardId ?? self?.cardId ?? null)) continue
            const costAs = zoneCardCostAs(state, owner, getCard(cardId), zone)
            if (!matchesPick(cardId, action.card.pick, costAs, sourceCardId ?? self?.cardId, state, owner)) continue
            const targetIds = validTargetsForCard(state, owner, self, eventTargetId, action, zone, cardId)
            if (targetIds.length > 0) out.push({ from: zone, cardId, zoneIndex: i, targetIds })
        }
    }
    return out
}

// 1通り以上《煌臨》できる組があるか（viableOnly・任意誘発の確認前判定で使う）
export function kourinByEffectViable(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: KourinByEffectAction,
    eventTargetId?: string,
): boolean {
    return kourinByEffectCandidates(state, owner, self, eventTargetId, undefined, action).length > 0
}

function proceedWithSelectedCard(
    ctx: ActionCtx,
    action: KourinByEffectAction,
    selected: { from: KourinMode["from"]; cardId: string },
    eventTargetId: string | undefined,
    sourceCardId: string | undefined,
): void {
    const { state, owner, self, sourceName } = ctx
    const targetIds = validTargetsForCard(state, owner, self, eventTargetId, action, selected.from, selected.cardId)
    if (targetIds.length === 0) {
        log(state, `${sourceName}：《煌臨》できる対象がいない。`)
        return
    }
    if (targetIds.length === 1 || !state.interactiveTargets || typeof action.target === "string") {
        const targetId = targetIds[0]!
        const tax = chargeEffectFlashUse(state, owner, {
            paid: false,
            again: {
                type: "kourinByEffectInternal",
                action,
                stage: "pickTarget",
                ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                ...(sourceCardId !== undefined ? { sourceCardId } : {}),
                selectedCard: selected,
                targetIds: [targetId],
                flashTaxPaid: true,
                flashTaxTargetId: targetId,
            },
            selfInstanceId: self ? self.instanceId : null,
            sourceCardId: selected.cardId,
        })
        if (tax !== "go") return
        doKourinByMode(state, owner, selected.cardId, targetId, buildMode(selected.from, action), () => {})
        return
    }
    suspend(state, {
        pid: owner,
        kind: "target",
        prompt: `${sourceName}：${getCard(selected.cardId).name}を《煌臨》する対象を選んでください`,
        candidates: targetIds,
        optional: false,
        action: {
            type: "kourinByEffectInternal",
            action,
            stage: "pickTarget",
            ...(eventTargetId !== undefined ? { eventTargetId } : {}),
            ...(sourceCardId !== undefined ? { sourceCardId } : {}),
            selectedCard: selected,
            targetIds,
        },
        selfInstanceId: self ? self.instanceId : null,
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
    })
}

function promptCardOrProceed(
    ctx: ActionCtx,
    action: KourinByEffectAction,
    cands: KourinByEffectCandidate[],
    eventTargetId: string | undefined,
    sourceCardId: string | undefined,
    skipOptionalAsk: boolean,
): void {
    const { state, owner, self, sourceName } = ctx
    if (cands.length === 0) return

    if (action.card === "thisCard") {
        const only = cands[0]!
        if (action.optional === true && !skipOptionalAsk && state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：${getCard(only.cardId).name}を《煌臨》しますか？`,
                candidates: [],
                options: ["煌臨する"],
                optional: true,
                skipLabel: "煌臨しない",
                action: {
                    type: "kourinByEffectInternal",
                    action,
                    stage: "ask",
                    ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                    ...(sourceCardId !== undefined ? { sourceCardId } : {}),
                },
                selfInstanceId: self ? self.instanceId : null,
                ...(sourceCardId !== undefined ? { sourceCardId } : {}),
            })
            return
        }
        proceedWithSelectedCard(ctx, action, { from: only.from, cardId: only.cardId }, eventTargetId, sourceCardId)
        return
    }

    const canSkip = action.optional === true && !skipOptionalAsk
    const needPrompt = state.interactiveTargets && (cands.length > 1 || canSkip)
    if (!needPrompt) {
        const first = cands[0]!
        proceedWithSelectedCard(ctx, action, { from: first.from, cardId: first.cardId }, eventTargetId, sourceCardId)
        return
    }

    if (action.card.from.length === 1) {
        const zone = action.card.from[0]!
        suspend(state, {
            pid: owner,
            kind: "card",
            prompt: `${sourceName}：《煌臨》するカードを選んでください`,
            candidates: [],
            cardZone: zone,
            cardIndices: cands.map((c) => c.zoneIndex),
            optional: canSkip,
            ...(canSkip ? { skipLabel: "煌臨しない" } : {}),
            action: {
                type: "kourinByEffectInternal",
                action,
                stage: "pickCard",
                ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                ...(sourceCardId !== undefined ? { sourceCardId } : {}),
            },
            selfInstanceId: self ? self.instanceId : null,
            ...(sourceCardId !== undefined ? { sourceCardId } : {}),
        })
        return
    }

    // 手札・トラッシュの両方から選ぶときは置き場ラベルつきの選択肢で出す
    const deduped: KourinByEffectCandidate[] = []
    const seen = new Set<string>()
    for (const c of cands) {
        const key = `${c.from}:${c.cardId}`
        if (seen.has(key)) continue
        seen.add(key)
        deduped.push(c)
    }
    if (deduped.length === 1 && !canSkip) {
        const first = deduped[0]!
        proceedWithSelectedCard(ctx, action, { from: first.from, cardId: first.cardId }, eventTargetId, sourceCardId)
        return
    }
    suspend(state, {
        pid: owner,
        kind: "option",
        prompt: `${sourceName}：《煌臨》するカードを選んでください`,
        candidates: [],
        options: deduped.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}（${c.from === "hand" ? "手札" : c.from === "tegamoto" ? "手元" : "トラッシュ"}）`),
        optionCards: deduped.map((c) => ({ cardId: c.cardId, zone: c.from === "hand" ? ("hand" as const) : c.from === "tegamoto" ? ("tegamoto" as const) : ("trash" as const) })),
        optional: canSkip,
        ...(canSkip ? { skipLabel: "煌臨しない" } : {}),
        action: {
            type: "kourinByEffectInternal",
            action,
            stage: "pickCard",
            ...(eventTargetId !== undefined ? { eventTargetId } : {}),
            ...(sourceCardId !== undefined ? { sourceCardId } : {}),
            candidateKeys: deduped.map((c) => ({ from: c.from, cardId: c.cardId })),
        },
        selfInstanceId: self ? self.instanceId : null,
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
    })
}

const handlers = {
    kourinByEffect: (ctx, action) => {
        const { state, owner, self, targetInstanceId, sourceCardId, sourceName } = ctx
        const scope = currentRecordScope(state)
        recordMoved(state, [], scope)
        const cands = kourinByEffectCandidates(state, owner, self, targetInstanceId, sourceCardId, action)
        if (cands.length === 0) {
            log(state, `${sourceName}：《煌臨》できるカード・対象がいない。`)
            return
        }
        promptCardOrProceed(ctx, action, cands, targetInstanceId, sourceCardId, false)
    },
    kourinByEffectInternal: (ctx, internal) => {
        const { state, owner, self, chosenOption, chosenCardIndex, targetInstanceId, sourceName } = ctx
        const action = internal.action
        const eventTargetId = internal.eventTargetId
        const sourceCardId = internal.sourceCardId ?? ctx.sourceCardId

        if (internal.stage === "ask") {
            const cands = kourinByEffectCandidates(state, owner, self, eventTargetId, sourceCardId, action)
            promptCardOrProceed(ctx, action, cands, eventTargetId, sourceCardId, true)
            return
        }
        if (internal.stage === "pickCard") {
            let selected: { from: KourinMode["from"]; cardId: string } | undefined
            if (chosenCardIndex !== undefined && action.card !== "thisCard" && action.card.from.length === 1) {
                const zone = action.card.from[0]!
                const list =
                    zone === "hand"
                        ? state.players[owner].hand
                        : zone === "tegamoto"
                          ? state.players[owner].tegamoto
                          : state.players[owner].trashCards
                const cardId = list[chosenCardIndex]
                if (cardId !== undefined) selected = { from: zone, cardId }
            } else if (chosenOption !== undefined && internal.candidateKeys !== undefined) {
                const match = /^(\d+)\./.exec(chosenOption)
                const idx = match ? parseInt(match[1]!, 10) - 1 : -1
                selected = internal.candidateKeys[idx]
            }
            if (!selected) {
                log(state, `${sourceName}：選ばれたカードが見つからない。`)
                return
            }
            proceedWithSelectedCard(ctx, action, selected, eventTargetId, sourceCardId)
            return
        }
        if (internal.stage === "pickTarget") {
            const selected = internal.selectedCard
            const pickedTarget = internal.flashTaxTargetId ?? targetInstanceId
            if (!selected || pickedTarget === undefined) return
            const tax = chargeEffectFlashUse(state, owner, {
                paid: internal.flashTaxPaid === true,
                again: { ...internal, flashTaxPaid: true, flashTaxTargetId: pickedTarget },
                selfInstanceId: ctx.self ? ctx.self.instanceId : null,
                sourceCardId: selected.cardId,
            })
            if (tax !== "go") return
            const mode = buildMode(selected.from, action)
            doKourinByMode(state, owner, selected.cardId, pickedTarget, mode, () => {})
            return
        }
        const _exhaustive: never = internal.stage
        throw new Error(`未知の kourinByEffectInternal.stage: ${JSON.stringify(_exhaustive)}`)
    },
} satisfies Partial<ActionRegistry>

export default handlers
