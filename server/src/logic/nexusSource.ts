// ネクサスを通常配置するカードの出どころ（手札／kind:"deployFromTrash" を持つトラッシュのカード）と、そこから使えるかの判定
import { handCardBanned, onlyUsableDenial, trashCardEffectsDisabled, trashFrozen } from "../../../shared/rules"
import type { GameState, PlayerId } from "../type"
import { getCard } from "./GameState"

export type SetNexusSource = { from: "hand" | "trash"; index: number }

export function nexusSourceCard(state: GameState, pid: PlayerId, source: SetNexusSource): { cardId: string } | { error: string } {
    const player = state.players[pid]
    if (source.from === "hand") {
        const cardId = player.hand[source.index]
        if (cardId === undefined) return { error: "手札にカードがありません" }
        const denial = handCardBanned(state, pid, cardId) ?? onlyUsableDenial(state, pid, cardId)
        return denial ? { error: denial } : { cardId }
    }
    const cardId = player.trashCards[source.index]
    if (cardId === undefined) return { error: "トラッシュにカードがありません" }
    if (trashFrozen(state, pid, cardId)) return { error: "トラッシュのカードは効果を受けません" }
    if (trashCardEffectsDisabled(state, cardId, pid)) return { error: "トラッシュのカードの効果は発揮しません" }
    if (!getCard(cardId).effects.some((e) => e.kind === "deployFromTrash")) return { error: "トラッシュから配置できる効果がありません" }
    return { cardId }
}
