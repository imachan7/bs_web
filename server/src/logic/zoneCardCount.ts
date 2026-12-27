// 効果の量のうち「置き場（手札・トラッシュ・手元・煌臨元・場のマジック）にある、絞り込みに合うカードの枚数」
import type { CardInstance, CardPick, GameState, PlayerId } from "../type"
import { getCard, opponentOf } from "./GameState"
import { trashCardCostAs } from "../../../shared/cost"
import { matchesPick } from "./actions/revealAction"

export type ZoneCardCounter =
    | { opponentHandCards: CardPick }
    | { opponentTrashCards: CardPick }
    | { ownTrashCards: CardPick }
    | { ownTegamotoCards: CardPick }
    | { opponentTegamotoCards: CardPick }
    | { selfKourinOrigins: CardPick }
    | { allFieldKourinOrigins: CardPick }
    | { ownFieldMagics: CardPick }

export function countZoneCards(state: GameState, owner: PlayerId, self: CardInstance | null, counter: ZoneCardCounter): number {
    const player = state.players[owner]
    if ("opponentHandCards" in counter) {
        const opp = opponentOf(owner)
        return state.players[opp].hand.filter((id) => matchesPick(id, counter.opponentHandCards, undefined, undefined, state, opp, undefined, "hand")).length
    }
    if ("opponentTrashCards" in counter) {
        const opp = opponentOf(owner)
        return state.players[opp].trashCards.filter((id) => matchesPick(id, counter.opponentTrashCards, trashCardCostAs(state, opp, getCard(id)), undefined, state, opp, undefined, "trash")).length
    }
    if ("ownTrashCards" in counter) {
        // F6：トラッシュにある間のコスト置換（trashCardCostAs）でコストの絞り込みを見る
        return player.trashCards.filter((id) => matchesPick(id, counter.ownTrashCards, trashCardCostAs(state, owner, getCard(id)), undefined, state, owner, undefined, "trash")).length
    }
    if ("ownTegamotoCards" in counter) {
        return player.tegamoto.filter((id) => matchesPick(id, counter.ownTegamotoCards, undefined, undefined, state, owner)).length
    }
    if ("opponentTegamotoCards" in counter) {
        const opp = opponentOf(owner)
        return state.players[opp].tegamoto.filter((id) => matchesPick(id, counter.opponentTegamotoCards, undefined, undefined, state, opp)).length
    }
    if ("selfKourinOrigins" in counter) {
        return (self?.kourinOrigins ?? []).filter((id) => matchesPick(id, counter.selfKourinOrigins, undefined, self?.cardId, state, owner)).length
    }
    if ("allFieldKourinOrigins" in counter) {
        let total = 0
        for (const pid of ["p1", "p2"] as const) {
            const f = state.players[pid].field
            for (const inst of [...f.spirits, ...f.ultimates]) {
                total += (inst.kourinOrigins ?? []).filter((id) => matchesPick(id, counter.allFieldKourinOrigins, undefined, inst.cardId, state, pid)).length
            }
        }
        return total
    }
    return player.field.magics.filter((m) => matchesPick(m.cardId, counter.ownFieldMagics)).length
}
