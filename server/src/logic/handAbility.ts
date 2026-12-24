// 手札から使う効果（kind:"handActivated"・【アクセル】等）。
// マジックの使用ではないので「マジックを使用したとき」系の誘発は出さず、【氷壁】の対象にもならない（Q999）。
import { noteCoverage } from "../../../shared/coverage"
import type { EffectDef, GameState, PaySource, PlayerId } from "../type"
import { getCard, log } from "./GameState"
import { validateUseHandAbility } from "./RuleValidator"
import { markPayConfirmed } from "./actions/pay"
import { resolveAction } from "./EffectModules"
import { queueHandReduced } from "./fieldEventTriggers"
import { runAccelUse } from "./keywords/accelUse"
import { runChangeUse } from "./keywords/change"

export function doUseHandAbility(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    effectId: string,
    passFlash: (state: GameState, pid: PlayerId) => void,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
): string | null {
    const error = validateUseHandAbility(state, pid, handIndex, effectId, paySources, paySoulCoreFromReserve)
    if (error) return error

    const player = state.players[pid]
    const cardId = player.hand[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const card = getCard(cardId)
    const effect = card.effects.find(
        (e): e is Extract<EffectDef, { kind: "handActivated" }> => e.kind === "handActivated" && e.id === effectId,
    )
    if (!effect) return "効果が見つかりません"
    noteCoverage(effect, "handActivated")

    if ("discardSelf" in effect.cost) {
        player.hand.splice(handIndex, 1)
        player.trashCards.push(cardId)
        queueHandReduced(state, pid, 1)
        log(state, `${player.name}は手札の${card.name}を破棄して効果を発動した。`)
        resolveAction(state, pid, null, markPayConfirmed(effect.action), undefined, card.colors, "spirit", undefined, undefined, cardId)
        if (effect.timing === "flash") passFlash(state, pid)
        return null
    }

    if ("pay" in effect.cost) {
        if (effect.action.type === "change") {
            runChangeUse(
                state,
                pid,
                { from: "hand", as: "use", pay: "printed" },
                { cardId, effect, handIndex, paySources, paySoulCoreFromReserve, passFlash },
            )
            return null
        }
        runAccelUse(
            state,
            pid,
            { from: "hand", as: "use", pay: "printed", after: "asPrinted" },
            { cardId, effect, handIndex, paySources, paySoulCoreFromReserve, passFlash },
        )
        return null
    }

    const exhaustive: never = effect.cost
    throw new Error(`未対応の handActivated cost: ${String(exhaustive)}`)
}
