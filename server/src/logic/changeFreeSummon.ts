// 【チェンジ】の効果発揮後に手札/トラッシュから召喚できる候補を集める（FCB08-2・CB08-014／F0911-4・CB09-014）
import { noteCoverage } from "../../../shared/coverage"
import { handCardBanned, trashCardEffectsDisabled, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { isEffectPayPaid } from "../../../shared/rules/effectPay"
import { summonDenial } from "../../../shared/rules/summonGate"
import type { GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import type { FieldEventExtraItem } from "./fieldEventTriggers"
import { canPayHandSummon, effectPayLabel, handSummonMinMaintain } from "./handFreeSummon"

// お互いの【チェンジ】の効果発揮後（finishMagicUse 完了時）。
// phaseTurn を満たす手札/トラッシュの freeSummonFromHand(event:"anyChangeResolved") を列に並べる
export function anyChangeResolvedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]) => {
        for (let i = 0; i < cards.length; i++) {
            const cardId = cards[i]!
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const card = getCard(cardId)
            const effect = card.effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "anyChangeResolved")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "anyChangeResolved") continue
            if (!effect.zones.includes(zone)) continue
            if (state.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && state.turnPlayer !== pid) continue
            if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === pid) continue
            if (summonDenial(state, { pid, cardId, from: zone, cause: "effect", ...(isEffectPayPaid(effect.pay) ? { paid: true as const } : {}) }) !== null) continue
            if (!canPayHandSummon(state, pid, card, zone, effect.pay, handSummonMinMaintain(state, pid, card))) continue
            noteCoverage(effect, "freeSummonFromHand")
            items.push({
                key: `handFreeSummonOnAnyChangeResolved:${zone}:${pid}:${cardId}:${i}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                action: { type: "resolveHandFreeSummon", pid, cardId, zone, pay: effect.pay },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    }
    scanZone("hand", player.hand)
    scanZone("trash", player.trashCards)
    return items
}
