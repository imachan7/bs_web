// ボイドからのコア増加で誘発する手札からのコスト不払い召喚（kind:"freeSummonFromHand" event:"coresGainedFromVoid"）
import { zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import { withCoresGainedCount } from "./eventCards"
import type { FieldEventExtraItem } from "./fieldEventTriggers"

// 相手の効果でボイドからコアが増えたとき、手札の「コストを支払わずに召喚できる」すべて（Q5531・Q5537・Q27214）
export function coresGainedFromVoidHandItems(state: GameState, pid: PlayerId, gained: number): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "coresGainedFromVoid")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.then === undefined ? undefined : withCoresGainedCount(effect.then, gained)
        items.push({
            key: `handFreeSummonOnCoresGained:${pid}:${cardId}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い召喚）`,
            action: { type: "resolveHandFreeSummon", pid, cardId, ...(then !== undefined ? { then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}
