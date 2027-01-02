// F54B-3（BS54-012 魔法少女ドール†パナシェ†・Q8490）：自分の指定色の効果でトラッシュから手札に戻るとき、
// 手札に戻すかわりにコストを支払わずに召喚できる（〔重複不可〕）
import { noteCoverage } from "../../../../shared/coverage"
import { summonMinCores, trashCardEffectsDisabled } from "../../../../shared/rules"
import type { Color, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import type { ActionHandler } from "../actions/types"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { summonFreeFromTrashIndex } from "../summon"
import { summonDenial } from "../summonGate"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { requestChoice } from "../targeting"
import { addToHand } from "./hand"
import { putToTrash } from "./trash"

export type OfferTrashToHandSummonAction = Extract<EffectAction, { type: "offerTrashToHandSummon" }>

function matchingSummonInsteadOfTrashToHand(
    state: GameState,
    ownerPid: PlayerId,
    cardId: string,
    actorPid: PlayerId | undefined,
    srcColors: readonly Color[] | undefined,
) {
    if (actorPid !== ownerPid || srcColors === undefined || srcColors.length === 0) return undefined
    if (trashCardEffectsDisabled(state, cardId, ownerPid)) return undefined
    const card = getCard(cardId)
    const entry = card.effects.find(
        (e): e is Extract<EffectDef, { kind: "summonInsteadOfTrashToHand" }> =>
            e.kind === "summonInsteadOfTrashToHand" && srcColors.includes(e.byColor),
    )
    if (entry === undefined) return undefined
    if (summonDenial(state, { pid: ownerPid, cardId, from: "trash", cause: "effect" }) !== null) return undefined
    const minCores = summonMinCores(state, ownerPid, card)
    if (!canPayFreeSummonSurcharge(state, ownerPid, card, minCores, true, false, undefined, srcColors, undefined)) {
        return undefined
    }
    return entry
}

function summonReplacedCard(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    srcColors: readonly Color[] | undefined,
    actorPid: PlayerId | undefined,
): void {
    const destPlayer = state.players[pid]
    const card = getCard(cardId)
    const entry = card.effects.find((e) => e.kind === "summonInsteadOfTrashToHand")
    if (entry !== undefined) noteCoverage(entry, "summonInsteadOfTrashToHand")
    putToTrash(state, pid, cardId, { noNotifyReason: "returnFromTrash" })
    const trashIndex = destPlayer.trashCards.length - 1
    log(state, `${destPlayer.name}は${card.name}の効果で、手札に戻すかわりにコストを支払わずに召喚する。`)
    summonFreeFromTrashIndex(state, pid, card.name, trashIndex, {
        ...(srcColors !== undefined ? { effectSourceColors: srcColors } : {}),
        ...(actorPid !== undefined ? { byEffectActorPid: actorPid } : {}),
    })
}

function returnToHandNormally(state: GameState, pid: PlayerId, cardIds: string[]): void {
    if (cardIds.length === 0) return
    const destPlayer = state.players[pid]
    const names = `「${cardIds.map((id) => getCard(id).name).join("、")}」`
    addToHand(state, pid, cardIds, { gate: "checked", recordEffectGain: true, beforeNotify: () => log(state, `${destPlayer.name}は${names}をトラッシュから手札に戻した。`) })
}

// トラッシュから手札に戻すカードのうち summonInsteadOfTrashToHand に合うものは、かわりに無償召喚する（対話時は1枚ずつ確認）。
// uniqueByName:true（〔重複不可〕）のため、同名が複数戻るときは1枚だけ置換候補にし残りは手札へ戻す（Q8490）
export function pushHandFromTrashWithSummonOffer(
    state: GameState,
    destPid: PlayerId,
    cardIds: string[],
    actorPid: PlayerId | undefined,
    srcColors: readonly Color[] | undefined,
): void {
    const toHand: string[] = []
    const toOffer: string[] = []
    const offeredNames = new Set<string>()
    for (const cardId of cardIds) {
        const entry = matchingSummonInsteadOfTrashToHand(state, destPid, cardId, actorPid, srcColors)
        if (entry !== undefined) {
            const name = getCard(cardId).name
            if (entry.uniqueByName && offeredNames.has(name)) {
                toHand.push(cardId)
                continue
            }
            offeredNames.add(name)
            toOffer.push(cardId)
        } else {
            toHand.push(cardId)
        }
    }
    returnToHandNormally(state, destPid, toHand)
    if (toOffer.length === 0) return

    if (!state.interactiveTargets) {
        for (const cardId of toOffer) {
            summonReplacedCard(state, destPid, cardId, srcColors, actorPid)
        }
        return
    }

    const action: OfferTrashToHandSummonAction = {
        type: "offerTrashToHandSummon",
        pid: destPid,
        cardIds: toOffer,
        cursor: 0,
        ...(srcColors !== undefined ? { srcColors: [...srcColors] } : {}),
        ...(actorPid !== undefined ? { actorPid } : {}),
    }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: destPid, action }])
        return
    }
    stepOfferTrashToHandSummon(state, action)
}

function stepOfferTrashToHandSummon(
    state: GameState,
    action: OfferTrashToHandSummonAction,
    chosenOption?: string,
): void {
    if (action.cursor > 0) {
        const prevCardId = action.cardIds[action.cursor - 1]
        if (prevCardId !== undefined) {
            if (chosenOption === "召喚する") {
                const hasMore = action.cursor < action.cardIds.length
                summonReplacedCard(state, action.pid, prevCardId, action.srcColors, action.actorPid)
                if (hasMore && state.pendingChoice) {
                    pushSameEffectContinuation(state, [
                        { kind: "action", selfInstanceId: null, actorPid: action.pid, action: { ...action } },
                    ])
                    return
                }
            } else {
                returnToHandNormally(state, action.pid, [prevCardId])
            }
        }
    }
    if (action.cursor >= action.cardIds.length) return
    const nextCardId = action.cardIds[action.cursor]!
    requestChoice(
        state,
        action.pid,
        `${getCard(nextCardId).name}：手札に戻るかわりに、コストを支払わずに召喚しますか？`,
        [],
        false,
        {
            type: "offerTrashToHandSummon",
            pid: action.pid,
            cardIds: action.cardIds,
            cursor: action.cursor + 1,
            ...(action.srcColors !== undefined ? { srcColors: action.srcColors } : {}),
            ...(action.actorPid !== undefined ? { actorPid: action.actorPid } : {}),
        },
        null,
        "option",
        ["召喚する", "手札に戻す"],
        action.pid,
        undefined,
        { sourceCardId: nextCardId },
    )
}

export const offerTrashToHandSummonHandler: ActionHandler<"offerTrashToHandSummon"> = (ctx, action) => {
    stepOfferTrashToHandSummon(ctx.state, action, ctx.chosenOption)
}
