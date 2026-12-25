// F44-12（BS44-032）：手札にあるこのカードが相手の効果で破棄されたとき、任意のアクションを実行する
import type { GameState, PlayerId } from "../type"
import { handCardBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { getCard } from "./GameState"
import { requestChoice } from "./EffectModules"
import type { FieldEventExtraItem } from "./fieldEventTriggers"
import type { ActionHandler } from "./actions/types"

export function handDiscardedOpponentEffectItems(
    state: GameState,
    pid: PlayerId,
    discardedCardIds: string[],
): FieldEventExtraItem[] {
    if (state.currentEffectSource === undefined || state.currentEffectSource.pid === pid) return []
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    discardedCardIds.forEach((cardId, idx) => {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) return
        const card = getCard(cardId)
        for (const effect of card.effects) {
            if (effect.kind !== "onHandDiscardedByOpponentEffect") continue
            items.push({
                key: `handDiscardedOpponentEffect:${cardId}:${effect.id}:${idx}`,
                label: `${player.name}の${card.name}`,
                action: {
                    type: "onHandDiscardedByOpponentEffectInternal",
                    cardId,
                    effectId: effect.id,
                    optional: effect.optional,
                    action: effect.action,
                },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    })
    return items
}

export const onHandDiscardedByOpponentEffectInternalHandler: ActionHandler<"onHandDiscardedByOpponentEffectInternal"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    const card = getCard(action.cardId)
    if (action.optional && state.interactiveTargets && chosenOption === undefined) {
        requestChoice(
            state,
            owner,
            `${card.name}の効果を発揮しますか？`,
            [],
            false,
            action,
            null,
            "option",
            ["発揮する", "発揮しない"],
            undefined,
            undefined,
            { sourceCardId: action.cardId }, // 場に居ないカードなので self が無い。省くと、破棄した側の効果文が出る
        )
        return
    }
    if (chosenOption === "発揮しない") return
    const effect = card.effects.find((e) => e.id === action.effectId)
    if (effect) noteCoverage(effect, "onHandDiscardedByOpponentEffect")
    ctx.resolve(action.action, {
        self: null,
        sourceCardId: action.cardId,
        sourceType: card.type,
        sourceColors: card.colors,
    })
}
