// 【チェンジ】の効果発揮後に手札から無償召喚できる候補を集める（FCB08-2・CB08-014）
import { noteCoverage } from "../../../shared/coverage"
import { handCardBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import type { GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import type { FieldEventExtraItem } from "./fieldEventTriggers"
import { canPayHandSummon, effectPayLabel, handSummonMinMaintain } from "./handFreeSummon"

// お互いの【チェンジ】の効果発揮後（finishMagicUse 完了時）。
// phaseTurn を満たす手札の freeSummonFromHand(event:"anyChangeResolved") を列に並べる
export function anyChangeResolvedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    for (let i = 0; i < player.hand.length; i++) {
        const cardId = player.hand[i]!
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const card = getCard(cardId)
        const effect = card.effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "anyChangeResolved")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "anyChangeResolved") continue
        if (state.phase !== effect.phaseTurn.phase) continue
        if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
        if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
        if (!canPayHandSummon(state, pid, card, "hand", effect.pay, handSummonMinMaintain(state, pid, card))) continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnAnyChangeResolved:${pid}:${cardId}:${i}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}
