// ネクサスを通常配置するカードの出どころ（手札／手元／kind:"deployFromTrash" を持つトラッシュのカード）と、そこから使えるかの判定
import { handCardBanned, onlyUsableDenial, tegamotoCardsBanned, trashCardEffectsDisabled, trashFrozen } from "../../../shared/rules"
import { FROM_HAND, tegamotoUseFrom, type UseFrom } from "../../../shared/rules/handCardTax"
import type { GameAction, GameState, PlayerId } from "../type"
import { getCard } from "./GameState"

export type SetNexusSource = { from: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown"; index: number }

export function setNexusSourceOf(action: Extract<GameAction, { type: "setNexus" }>): SetNexusSource {
    if (action.from === "trash") return { from: "trash", index: action.trashIndex }
    return { from: action.fromTegamotoFaceDown === true ? "tegamotoFaceDown" : action.fromTegamoto === true ? "tegamoto" : "hand", index: action.handIndex }
}

export function nexusZoneCards(player: GameState["players"][PlayerId], from: SetNexusSource["from"]): string[] {
    return from === "hand" ? player.hand : from === "trash" ? player.trashCards : from === "tegamoto" ? player.tegamoto : player.tegamotoFaceDown
}

// 手札・手元のカードの使用税の出どころ。トラッシュからの配置には掛からない（undefined）
export function nexusUseFrom(source: SetNexusSource, cardId: string): UseFrom | undefined {
    if (source.from === "trash") return undefined
    return source.from === "hand" ? FROM_HAND : tegamotoUseFrom(source.from === "tegamotoFaceDown", cardId)
}

// effectiveCost に渡す置き場（手元のときだけ書く）
export function nexusCostZone(source: SetNexusSource): "tegamoto" | "tegamotoFaceDown" | undefined {
    return source.from === "tegamoto" || source.from === "tegamotoFaceDown" ? source.from : undefined
}

export function nexusSourceCard(state: GameState, pid: PlayerId, source: SetNexusSource): { cardId: string } | { error: string } {
    const player = state.players[pid]
    if (source.from === "hand") {
        const cardId = player.hand[source.index]
        if (cardId === undefined) return { error: "手札にカードがありません" }
        const denial = handCardBanned(state, pid, cardId) ?? onlyUsableDenial(state, pid, cardId)
        return denial ? { error: denial } : { cardId }
    }
    if (source.from !== "trash") {
        const faceDown = source.from === "tegamotoFaceDown"
        const cardId = nexusZoneCards(player, source.from)[source.index]
        if (cardId === undefined) return { error: "手元にカードがありません" }
        const denial = tegamotoCardsBanned(state, pid, faceDown ? undefined : cardId, faceDown ? true : undefined) ?? onlyUsableDenial(state, pid, cardId)
        return denial ? { error: denial } : { cardId }
    }
    const cardId = player.trashCards[source.index]
    if (cardId === undefined) return { error: "トラッシュにカードがありません" }
    if (trashFrozen(state, pid, cardId)) return { error: "トラッシュのカードは効果を受けません" }
    if (trashCardEffectsDisabled(state, cardId, pid)) return { error: "トラッシュのカードの効果は発揮しません" }
    if (!getCard(cardId).effects.some((e) => e.kind === "deployFromTrash")) return { error: "トラッシュから配置できる効果がありません" }
    return { cardId }
}
