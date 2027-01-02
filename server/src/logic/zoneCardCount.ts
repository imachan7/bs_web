// 効果の量のうち「置き場（手札・トラッシュ・手元・煌臨元・場のマジック）にある、絞り込みに合うカードの枚数」
import type { CardInstance, CardPick, GameState, PlayerId } from "../type"
import { countTegamotoCards, countTrashCards, countTrashDistinctNames } from "../../../shared/rules/cardPick"
import { countFieldMagics } from "../../../shared/rules/bp"
import { tegamotoImmuneFor } from "../../../shared/rules/tegamotoImmunity"
import { matchesPick } from "./actions/revealAction"

export type ZoneCardCounter =
    | { opponentHandCards: CardPick }
    | { opponentTrashCards: CardPick }
    | { ownTrashCards: CardPick }
    | { ownTrashDistinctNames: CardPick }
    | { ownTegamotoCards: CardPick }
    | { opponentTegamotoCards: CardPick }
    | { selfKourinOrigins: CardPick }
    | { allFieldKourinOrigins: CardPick }
    | { ownFieldMagics: CardPick }

export function countZoneCards(state: GameState, owner: PlayerId, oppPid: PlayerId, self: CardInstance | null, counter: ZoneCardCounter): number {
    if ("opponentHandCards" in counter) {
        return state.players[oppPid].hand.filter((id) => matchesPick(id, counter.opponentHandCards, undefined, undefined, state, oppPid, undefined, "hand")).length
    }
    if ("opponentTrashCards" in counter) {
        return countTrashCards(state, oppPid, counter.opponentTrashCards, state.currentEffectSource)
    }
    if ("ownTrashCards" in counter) {
        return countTrashCards(state, owner, counter.ownTrashCards, state.currentEffectSource)
    }
    if ("ownTrashDistinctNames" in counter) {
        return countTrashDistinctNames(state, owner, counter.ownTrashDistinctNames, state.currentEffectSource)
    }
    if ("ownTegamotoCards" in counter) {
        return countTegamotoCards(state, owner, counter.ownTegamotoCards)
    }
    if ("opponentTegamotoCards" in counter) {
        if (tegamotoImmuneFor(state, oppPid, owner, { kind: "count" })) return 0
        return countTegamotoCards(state, oppPid, counter.opponentTegamotoCards)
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
    return countFieldMagics(state, owner, counter.ownFieldMagics)
}
