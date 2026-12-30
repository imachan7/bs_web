// 効果でデッキからオープンされ、デッキに戻るはずのカードをトラッシュへ置く置換効果（globalConstraint "openedReturnToDeckToTrash"。BS51-X06 Lv2・F51-31）。
// 判定はここの1か所。デッキに戻す出口（moveCards の revealed→デッキ、revealRest）から呼ぶ。
// デッキ破棄効果ではないので、デッキ破棄の耐性は見ない（Q8152）。
import type { CardInstance, GameState, PlayerId } from "../type"
import { globalConstraintWindowOpen, hasGlobalConstraint } from "../../../shared/rules/constraints"
import { matchesFamilyFilter } from "../../../shared/rules/keywordState"
import { hostsOf } from "../../../shared/rules/level"
import { getCard } from "./GameState"

// 発生源のスピリット。合体中のブレイヴなら合体先のスピリット（【スピリット合体中】の効果は合体先の効果として扱う）。
// スピリットでなければ null（ブレイヴ単体・ネクサス・マジックの効果はここでは対象外）
function sourceSpiritOf(state: GameState, owner: PlayerId, self: CardInstance | null): CardInstance | null {
    if (self === null) return null
    const type = getCard(self.cardId).type
    if (type === "spirit") return self
    if (type !== "brave") return null
    return hostsOf(state.players[owner], self).find((h) => getCard(h.cardId).type === "spirit") ?? null
}

// owner（効果の使用者）の発生源のスピリットの効果で、deckPid（オープンされたデッキの持ち主）のカードをデッキに戻すとき、トラッシュへ置くか
export function openedReturnsToTrash(state: GameState, owner: PlayerId, deckPid: PlayerId, self: CardInstance | null): boolean {
    if (deckPid === owner) return false
    const spirit = sourceSpiritOf(state, owner, self)
    if (spirit === null) return false
    return hasGlobalConstraint(state, "openedReturnToDeckToTrash", (effect, holderPid) => {
        const c = effect.constraint
        if (c.type !== "openedReturnToDeckToTrash") return false
        if (holderPid !== owner) return false
        if (!globalConstraintWindowOpen(state, effect, holderPid)) return false
        return matchesFamilyFilter(state, owner, spirit, c.sourceFamily)
    })
}
