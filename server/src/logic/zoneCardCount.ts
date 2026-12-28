// 効果の量のうち「置き場（手札・トラッシュ・手元・煌臨元・場のマジック）にある、絞り込みに合うカードの枚数」
import type { CardInstance, CardPick, GameState, PlayerId } from "../type"
import { opponentOf } from "./GameState"
import { countTrashCards } from "../../../shared/rules/cardPick"
import { countFieldMagics } from "../../../shared/rules/bp"
import { tegamotoImmuneFor } from "../../../shared/rules/tegamotoImmunity"
import { matchesPick } from "./actions/revealAction"

// 指定プレイヤーの手元（tegamoto）で pick に合うカードの枚数（ownTegamotoCards・opponentTegamotoCards で共用。F48-5）
function countTegamotoCards(state: GameState, pid: PlayerId, pick: CardPick): number {
    return state.players[pid].tegamoto.filter((id) => matchesPick(id, pick, undefined, undefined, state, pid)).length
}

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
        return countTrashCards(state, opponentOf(owner), counter.opponentTrashCards, state.currentEffectSource)
    }
    if ("ownTrashCards" in counter) {
        return countTrashCards(state, owner, counter.ownTrashCards, state.currentEffectSource)
    }
    if ("ownTegamotoCards" in counter) {
        return countTegamotoCards(state, owner, counter.ownTegamotoCards)
    }
    if ("opponentTegamotoCards" in counter) {
        const opp = opponentOf(owner)
        if (tegamotoImmuneFor(state, opp, owner, { kind: "count" })) return 0
        return countTegamotoCards(state, opp, counter.opponentTegamotoCards)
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
