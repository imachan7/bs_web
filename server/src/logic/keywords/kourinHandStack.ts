// F44-4（BS44-011）：自分のスピリット/アルティメットが《煌臨》したとき、
// 手札にあるこのカードをその煌臨元カードとして追加できる
import type { CardInstance, GameState, PlayerId } from "../../type"
import { handCardBanned, matchesTarget, zoneSpiritEffectsDisabled } from "../../../../shared/rules"
import { noteCoverage } from "../../../../shared/coverage"
import { findInstanceAnywhere, getCard, log } from "../GameState"
import { refreshLevelAsOverrides } from "../state/continuous"
import { requestChoice } from "../EffectModules"
import { queueHandReduced, type FieldEventExtraItem } from "../fieldEventTriggers"
import type { ActionHandler } from "../actions/types"

export function ownKourinStackedHandStackItems(
    state: GameState,
    pid: PlayerId,
    stacked: CardInstance,
): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    player.hand.forEach((cardId, idx) => {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) return
        const card = getCard(cardId)
        for (const effect of card.effects) {
            if (effect.kind !== "stackFromHandOnOwnKourin") continue
            if (!matchesTarget(state, pid, stacked, effect.subjectFilter)) continue
            items.push({
                key: `kourinHandStack:${cardId}:${effect.id}:${idx}`,
                label: `${player.name}の手札の${card.name}`,
                action: {
                    type: "stackFromHandOnOwnKourinInternal",
                    cardId,
                    effectId: effect.id,
                    targetInstanceId: stacked.instanceId,
                    optional: effect.optional,
                },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    })
    return items
}

export const stackFromHandOnOwnKourinInternalHandler: ActionHandler<"stackFromHandOnOwnKourinInternal"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    const player = state.players[owner]
    const target = findInstanceAnywhere(state, action.targetInstanceId)
    if (!target) return
    const onOwnField =
        player.field.spirits.some((s) => s.instanceId === target.instanceId) ||
        player.field.ultimates.some((u) => u.instanceId === target.instanceId)
    if (!onOwnField) return
    const handIdx = player.hand.indexOf(action.cardId)
    if (handIdx === -1) return
    const card = getCard(action.cardId)
    const targetCard = getCard(target.cardId)
    if (action.optional && state.interactiveTargets && chosenOption === undefined) {
        requestChoice(
            state,
            owner,
            `手札の${card.name}を${targetCard.name}の煌臨元カードとして追加しますか？`,
            [],
            false,
            action,
            null,
            "option",
            ["追加する", "追加しない"],
            undefined,
            undefined,
            { sourceCardId: action.cardId }, // 手札のカードなので self が無い。省くと、《煌臨》した側の効果文が出る
        )
        return
    }
    if (chosenOption === "追加しない") return
    const effect = card.effects.find((e) => e.id === action.effectId)
    if (effect) noteCoverage(effect, "stackFromHandOnOwnKourin")
    player.hand.splice(handIdx, 1)
    queueHandReduced(state, owner, 1)
    target.kourinOrigins = [...(target.kourinOrigins ?? []), action.cardId]
    refreshLevelAsOverrides(state)
    log(state, `${player.name}は手札の${card.name}を${targetCard.name}の煌臨元カードとして追加した。`)
}
