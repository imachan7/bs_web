// G45-16（BS45-062 砂海賊王ロバセネブ）：自分の指定色の効果でデッキの下に戻すとき、かわりにオープンして手元に置ける（Q7392）
import { noteCoverage } from "../../../../shared/coverage"
import { trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import type { Color, EffectAction, GameState, PlayerId } from "../../type"
import type { ActionHandler } from "../actions/types"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { requestChoice } from "../targeting"

export type OfferDeckBottomToTegamotoAction = Extract<EffectAction, { type: "offerDeckBottomToTegamoto" }>

function matchingDeckBottomToTegamoto(
    state: GameState,
    ownerPid: PlayerId,
    cardId: string,
    actorPid: PlayerId | undefined,
    srcColors: Color[] | undefined,
    fromZone?: "hand" | "trash" | "revealed" | "field" | "tegamoto" | "deck" | "burst",
) {
    if (actorPid !== ownerPid || srcColors === undefined || srcColors.length === 0) return undefined
    if (fromZone === "trash" && trashCardEffectsDisabled(state, cardId, ownerPid)) return undefined
    if (fromZone === "hand" && zoneSpiritEffectsDisabled(state, cardId)) return undefined
    return getCard(cardId).effects.find(
        (e) => e.kind === "onDeckBottomToTegamoto" && srcColors.includes(e.byColor),
    )
}

// デッキの下に戻すカードのうち onDeckBottomToTegamoto に合うものは、かわりにオープンして手元に置く（対話時は1枚ずつ確認）。
// 戻り値：デッキの下に戻されたカードID一覧（手元に置かれた分は除く）
export function pushDeckBottomWithTegamotoOffer(
    state: GameState,
    destPid: PlayerId,
    cardIds: string[],
    actorPid: PlayerId | undefined,
    srcColors: Color[] | undefined,
    fromZone?: "hand" | "trash" | "revealed" | "field" | "tegamoto" | "deck" | "burst",
): string[] {
    const destPlayer = state.players[destPid]
    const toDeck: string[] = []
    const toOffer: string[] = []
    for (const cardId of cardIds) {
        if (matchingDeckBottomToTegamoto(state, destPid, cardId, actorPid, srcColors, fromZone) !== undefined) {
            toOffer.push(cardId)
        } else {
            toDeck.push(cardId)
        }
    }
    if (toDeck.length > 0) destPlayer.deck.push(...toDeck)
    if (toOffer.length === 0) return toDeck

    if (!state.interactiveTargets) {
        for (const cardId of toOffer) {
            const card = getCard(cardId)
            const entry = card.effects.find((e) => e.kind === "onDeckBottomToTegamoto")
            if (entry !== undefined) noteCoverage(entry, "onDeckBottomToTegamoto")
            destPlayer.tegamoto.push(cardId)
            log(state, `${destPlayer.name}は${card.name}の効果で、デッキの下に戻すかわりにオープンして手元に置いた。`)
        }
        return toDeck
    }

    const action: OfferDeckBottomToTegamotoAction = {
        type: "offerDeckBottomToTegamoto",
        pid: destPid,
        cardIds: toOffer,
        cursor: 0,
    }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: destPid, action }])
        return toDeck
    }
    stepOfferDeckBottomToTegamoto(state, action)
    return toDeck
}

function stepOfferDeckBottomToTegamoto(
    state: GameState,
    action: OfferDeckBottomToTegamotoAction,
    chosenOption?: string,
): void {
    const destPlayer = state.players[action.pid]
    if (action.cursor > 0) {
        const prevCardId = action.cardIds[action.cursor - 1]
        if (prevCardId !== undefined) {
            const card = getCard(prevCardId)
            if (chosenOption === "手元に置く") {
                const entry = card.effects.find((e) => e.kind === "onDeckBottomToTegamoto")
                if (entry !== undefined) noteCoverage(entry, "onDeckBottomToTegamoto")
                destPlayer.tegamoto.push(prevCardId)
                log(state, `${destPlayer.name}は${card.name}の効果で、デッキの下に戻すかわりにオープンして手元に置いた。`)
            } else {
                destPlayer.deck.push(prevCardId)
                log(state, `${destPlayer.name}は${card.name}をデッキの下に戻した。`)
            }
        }
    }
    if (action.cursor >= action.cardIds.length) return
    const nextCardId = action.cardIds[action.cursor]!
    requestChoice(
        state,
        action.pid,
        `${getCard(nextCardId).name}：デッキの下に戻すかわりにオープンして手元に置きますか？`,
        [],
        false,
        { type: "offerDeckBottomToTegamoto", pid: action.pid, cardIds: action.cardIds, cursor: action.cursor + 1 },
        null,
        "option",
        ["手元に置く", "デッキの下に戻す"],
        action.pid,
        undefined,
        { sourceCardId: nextCardId },
    )
}

export const offerDeckBottomToTegamotoHandler: ActionHandler<"offerDeckBottomToTegamoto"> = (ctx, action) => {
    stepOfferDeckBottomToTegamoto(ctx.state, action, ctx.chosenOption)
}
