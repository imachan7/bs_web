// 「手札/手元/デッキを破棄することで」の支払いができるかの判定
import { burstCardIgnoresEffects } from "../keywords/burst"
import type { CardType, Color, EffectAction, GameState, PlayerId } from "../../type"
import { getCard, opponentOf } from "../GameState"
import { cardIsType, canDiscardHand, ownBurstDiscardBlocked } from "../../../../shared/rules"
import { setBurstLeaveBlocked } from "../../../../shared/rules/burstStop"
import { matchesPick } from "./revealAction"
import { ownHandDiscardModFor } from "./drawDiscard"
import { weightedHandDiscardPayable } from "./weightedHandDiscard"
import { handCardSelfImmune, handImmuneFor } from "../../../../shared/rules/handImmunity"
import { handGainDenial } from "../../../../shared/rules/handGate"
import { isBurstSetDiscardImmune } from "../../../../shared/rules/level"
import { pierces } from "../../../../shared/rules/pierce"
import { tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"

// 手札・バースト・手元の破棄が払えるか（判定表の discard から呼ぶ）
export function discardPayable(state: GameState, owner: PlayerId, action: Extract<EffectAction, { type: "discard"; from: "hand" | "burst" | "tegamoto" | "handAndTegamoto" }>, srcColors: Color[] | undefined, srcType: CardType | undefined): boolean {
    if (action.side === "either") {
        const opp = opponentOf(owner)
        const ownN =
            state.players[owner].tegamoto.filter((id) => !tegamotoImmuneFor(state, owner, owner, { kind: "card", cardId: id, faceDown: false })).length +
            state.players[owner].tegamotoFaceDown.length
        const oppN =
            state.players[opp].tegamoto.filter((id) => !tegamotoImmuneFor(state, opp, owner, { kind: "card", cardId: id, faceDown: false })).length +
            (tegamotoImmuneFor(state, opp, owner, { kind: "card", faceDown: true }) ? 0 : state.players[opp].tegamotoFaceDown.length)
        return ownN + oppN >= action.count
    }
    const pids: PlayerId[] =
        action.side === "both" ? [owner, opponentOf(owner)] : [action.forcedTargetPid ?? (action.side === "own" ? owner : opponentOf(owner))]
    return pids.every((pid) => {
        const p = state.players[pid]
        if (action.from === "burst") {
            // discardBurstOf と同じ判定（効果を受けない・破棄されないバーストでは「ことで」の支払いも不可。Q20699）
            const cardId = p.burst
            if (cardId === null) return false
            if (!pierces(action.pierce, null) && burstCardIgnoresEffects(state, pid, cardId, owner)) return false
            if (action.dest === "hand") return !setBurstLeaveBlocked(state, pid, "hand") && handGainDenial(state, { pid, from: "other", cause: "effect" }) === null
            if (pid !== owner && isBurstSetDiscardImmune(state, pid, cardId)) return false
            if (ownBurstDiscardBlocked(state, pid)) return false
            return true
        }
        if (action.from === "tegamoto") {
            const faceDownAllowed = action.pick === undefined && !action.faceUpOnly && !tegamotoImmuneFor(state, pid, owner, { kind: "card", faceDown: true })
            if (action.count === "all") {
                if (p.tegamoto.some((id) => (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, state, pid)) && tegamotoImmuneFor(state, pid, owner, { kind: "card", cardId: id, faceDown: false }))) return false
                if (action.pick === undefined && !action.faceUpOnly && p.tegamotoFaceDown.length > 0 && !faceDownAllowed) return false
            }
            const tegN =
                (action.faceDownOnly === true ? 0 : p.tegamoto.filter((id) => !tegamotoImmuneFor(state, pid, owner, { kind: "card", cardId: id, faceDown: false }) && (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, state, pid))).length) +
                (faceDownAllowed ? p.tegamotoFaceDown.length : 0)
            return tegN >= (typeof action.count === "number" ? action.count : 1)
        }
        // 相手の手札が効果を受けない状態なら手札は破棄できないので「ことで」が成立しない（BS30-083-1。#968）。
        // 自分の手札（pid === owner）は自分の効果では防がない。手元もカード自身耐性・場の手元耐性（tegamotoImmuneFor）を見る
        const handImmune = pid !== owner && handImmuneFor(state, pid, srcType)
        if (action.from === "handAndTegamoto") {
            const handCount = handImmune ? 0 : p.hand.filter((id) => !(pid !== owner && handCardSelfImmune(state, pid, id))).length
            const tegCount =
                p.tegamoto.filter((id) => !tegamotoImmuneFor(state, pid, owner, { kind: "card", cardId: id, faceDown: false })).length +
                (tegamotoImmuneFor(state, pid, owner, { kind: "card", faceDown: true }) ? 0 : p.tegamotoFaceDown.length)
            return handCount + tegCount >= 1
        }
        if (handImmune) return false
        if (action.weighted !== undefined) return weightedHandDiscardPayable(state, pid, action, srcColors, srcType)
        if (action.downToOrLess !== undefined) {
            return p.hand.some((id) => !(pid !== owner && handCardSelfImmune(state, pid, id))) && canDiscardHand(state, pid)
        }
        if (action.count === "all") {
            // Q6451：「手札すべてを破棄することで」は手札に相手の効果を受けないカードがあればすべて破棄できないため不成立
            if (pid !== owner && p.hand.some((id) => handCardSelfImmune(state, pid, id))) return false
            return p.hand.length >= 1 && canDiscardHand(state, pid)
        }
        const n = p.hand.filter((id) =>
            (action.cardTypeFilter === undefined || cardIsType(state, pid, getCard(id), action.cardTypeFilter)) &&
            (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, state, pid, undefined, "hand")) &&
            !(pid !== owner && !action.random && handCardSelfImmune(state, pid, id)),
        ).length
        const need = action.count ?? 1
        // ownHandDiscardMod（BS28-071-2）：破棄される側が効果の持ち主のときだけ count − 減算。0 以下なら払えない（Q22641）。count:"all"・downTo は減らさない
        if (typeof action.count === "number" && action.downTo === undefined && pid === owner) {
            const effective = need - ownHandDiscardModFor(state, owner, srcColors, srcType)
            return effective > 0 && n >= effective
        }
        return n >= need
    })
}
