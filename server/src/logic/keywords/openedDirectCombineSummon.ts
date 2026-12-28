// 場のカードの継続効果によるオープン時直接合体召喚（kind:"openedDirectCombineSummon"。WSB-6。BS49-063・BS49-072）
// 自分のデッキが効果でオープンされた直後、オープン元の処理より先に（openedBy anyDeckOpen と同じ入口で）、
// その中の神話ブレイヴ1枚を自分の指定条件の創界神ネクサスへ直接合体するようにノーコスト召喚できる。
import { noteCoverage } from "../../../../shared/coverage"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { entryActive } from "../../../../shared/rules/effectStop"
import { matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import { effectSources } from "../../../../shared/rules/level"
import { braveCombineCandidates } from "../../../../shared/summon"
import type { GameState, PlayerId } from "../../type"
import type { OpenedDirectCombineSlot } from "../../types/effectDefOpenedBy"
import type { ActionHandler } from "../actions/types"
import { resolveAction } from "../EffectModules"
import { currentLevel, getCard, pushSameEffectContinuation, suspend } from "../GameState"
import { summonDenial } from "../summonGate"

// 自分のデッキが効果でオープンされた時点で、場に有効な openedDirectCombineSummon を集める
// 同じカードが場に2枚あれば、それぞれ1枠（合計2枚まで1枚ずつ）になる
export function collectOpenedDirectCombineSlots(state: GameState, srcPid: PlayerId): OpenedDirectCombineSlot[] {
    const slots: OpenedDirectCombineSlot[] = []
    for (const src of effectSources(state, srcPid)) {
        const srcCard = getCard(src.cardId)
        const level = currentLevel(src).level
        for (const eff of srcCard.effects) {
            if (eff.kind !== "openedDirectCombineSummon") continue
            if (!entryActive(state, srcPid, src, eff, level)) continue
            slots.push({
                ownerPid: srcPid,
                sourceCardId: src.cardId,
                sourceName: srcCard.name,
                effectId: eff.id,
                pick: eff.pick,
                hostGrandwalker: eff.hostGrandwalker,
                optional: true,
            })
        }
    }
    return slots
}

function directCombineGrandwalkerHosts(state: GameState, slot: OpenedDirectCombineSlot, cardId: string): string[] {
    const allowedIds = new Set(matchingGrandwalkers(state, slot.ownerPid, slot.hostGrandwalker).map((gw) => gw.inst.instanceId))
    if (allowedIds.size === 0) return []
    const combineHosts = braveCombineCandidates(state, slot.ownerPid, cardId, { hostKinds: ["grandwalker"] })
    return combineHosts.filter(
        (hostId) =>
            allowedIds.has(hostId) &&
            summonDenial(state, { pid: slot.ownerPid, cardId, from: "revealed", cause: "effect", braveTargetInstanceId: hostId }) === null,
    )
}

function eligibleCardIndices(state: GameState, zone: NonNullable<GameState["revealedCards"]>, slot: OpenedDirectCombineSlot): number[] {
    const indices: number[] = []
    for (let i = 0; i < zone.cardIds.length; i++) {
        const cardId = zone.cardIds[i]!
        if (!matchesPick(cardId, slot.pick, undefined, undefined, state, slot.ownerPid)) continue
        if (directCombineGrandwalkerHosts(state, slot, cardId).length === 0) continue
        indices.push(i)
    }
    return indices
}

function performDirectCombineSummon(
    state: GameState,
    slot: OpenedDirectCombineSlot,
    cardId: string,
    hostId: string,
    slots: OpenedDirectCombineSlot[],
    nextCursor: number,
): void {
    const srcCard = getCard(slot.sourceCardId)
    const def = srcCard.effects.find((e) => e.id === slot.effectId)
    if (def !== undefined) noteCoverage(def, "openedDirectCombineSummon")
    resolveAction(
        state,
        slot.ownerPid,
        null,
        {
            type: "revealApplyOne",
            cardId,
            srcPid: slot.ownerPid,
            dest: "summon",
            fromRevealed: true,
            braveTargetInstanceId: hostId,
            braveChoice: { hostId },
        },
        undefined,
        srcCard.colors,
        srcCard.type,
        undefined,
        undefined,
        slot.sourceCardId,
    )
    if (state.pendingChoice && nextCursor < slots.length) {
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                selfInstanceId: null,
                actorPid: slots[nextCursor]!.ownerPid,
                action: { type: "openedDirectCombineSummonStep", slots, cursor: nextCursor },
            },
        ])
    }
}

export const openedDirectCombineSummonStepHandler: ActionHandler<"openedDirectCombineSummonStep"> = (ctx, action) => {
    const { state } = ctx
    const zone = state.revealedCards
    if (!zone) return

    for (let i = action.cursor; i < action.slots.length; i++) {
        if (state.pendingChoice || state.winner) return
        const slot = action.slots[i]!
        if (zone.pid !== slot.ownerPid) continue

        // 合体先の創界神ネクサスを選んだあとの再開
        if (i === action.cursor && action.chosenIndex !== undefined) {
            const hostId = ctx.targetInstanceId
            if (hostId === undefined) continue
            const cardId = zone.cardIds[action.chosenIndex]
            if (cardId === undefined) continue
            if (!directCombineGrandwalkerHosts(state, slot, cardId).includes(hostId)) continue
            performDirectCombineSummon(state, slot, cardId, hostId, action.slots, i + 1)
            continue
        }

        // オープンされたカードを選んだあとの再開
        if (i === action.cursor && action.askingCard) {
            const pickedIdx = ctx.chosenCardIndex
            if (pickedIdx === undefined) continue
            const cardId = zone.cardIds[pickedIdx]
            if (cardId === undefined) continue
            const hosts = directCombineGrandwalkerHosts(state, slot, cardId)
            if (hosts.length === 0) continue
            if (hosts.length >= 2 && state.interactiveTargets) {
                suspend(state, {
                    pid: slot.ownerPid,
                    kind: "target",
                    prompt: `${slot.sourceName}：${getCard(cardId).name}を直接合体させる創界神ネクサスを選んでください`,
                    candidates: hosts,
                    optional: true,
                    resolveOnSkip: true,
                    sourceCardId: slot.sourceCardId,
                    effectDefId: slot.effectId,
                    action: { type: "openedDirectCombineSummonStep", slots: action.slots, cursor: i, chosenIndex: pickedIdx },
                    selfInstanceId: null,
                })
                return
            }
            performDirectCombineSummon(state, slot, cardId, hosts[0]!, action.slots, i + 1)
            continue
        }

        // この枠で召喚できるカードをオープン領域から探す
        const indices = eligibleCardIndices(state, zone, slot)
        if (indices.length === 0) continue
        if (state.interactiveTargets) {
            suspend(state, {
                pid: slot.ownerPid,
                kind: "card",
                prompt: `${slot.sourceName}：創界神ネクサスに直接合体するように召喚するカードを選んでください`,
                candidates: [],
                cardZone: "reveal",
                cardIndices: indices,
                optional: true,
                resolveOnSkip: true,
                sourceCardId: slot.sourceCardId,
                effectDefId: slot.effectId,
                action: { type: "openedDirectCombineSummonStep", slots: action.slots, cursor: i, askingCard: true },
                selfInstanceId: null,
            })
            return
        }
        const pickedIdx = indices[0]!
        const cardId = zone.cardIds[pickedIdx]!
        const hosts = directCombineGrandwalkerHosts(state, slot, cardId)
        if (hosts.length === 0) continue
        performDirectCombineSummon(state, slot, cardId, hosts[0]!, action.slots, i + 1)
    }
}
