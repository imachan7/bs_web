// 「手札・バースト・手元を破棄することで」が払えるかの判定（payResolve.ts の judgePayShared から呼ぶ。サーバーの discardPayable と対）
import type { CardType, Color, EffectAction, PlayerId } from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { tegamotoFaceDownCountOf } from "../board"
import { card } from "../cardDb"
import { pierces } from "./pierce"
import { matchesPick } from "./cardPick"
import { canDiscardHand, ownBurstDiscardBlocked } from "./constraints"
import { setBurstLeaveBlocked } from "./burstStop"
import { handGainDenial, ownHandDiscardModFor } from "./handGate"
import { handCardSelfImmune, handImmuneFor } from "./handImmunity"
import { tegamotoImmuneFor } from "./tegamotoImmunity"
import { isBurstSetDiscardImmune, isBurstSetImmune } from "./level"
import { cardIsType } from "./magicAs"
import { opponentOf } from "./targetCandidates"
import type { PayJudgeContext } from "./targetCandidates"

function handSizeOf(player: BoardPlayer): number {
    return player.hand?.length ?? player.handCount ?? 0
}

export function discardPayableShared(
    board: Board,
    owner: PlayerId,
    action: Extract<EffectAction, { type: "discard"; from: "hand" | "burst" | "tegamoto" | "handAndTegamoto" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    if (action.side === "either") {
        const opp = opponentOf(owner)
        const ownN =
            board.players[owner].tegamoto.filter((id) => !tegamotoImmuneFor(board, owner, owner, { kind: "card", cardId: id, faceDown: false })).length +
            tegamotoFaceDownCountOf(board.players[owner])
        const oppN =
            board.players[opp].tegamoto.filter((id) => !tegamotoImmuneFor(board, opp, owner, { kind: "card", cardId: id, faceDown: false })).length +
            (tegamotoImmuneFor(board, opp, owner, { kind: "card", faceDown: true }) ? 0 : tegamotoFaceDownCountOf(board.players[opp]))
        return ownN + oppN >= action.count
    }
    const pids: PlayerId[] =
        action.side === "both" ? [owner, opponentOf(owner)] : [action.forcedTargetPid ?? (action.side === "own" ? owner : opponentOf(owner))]
    return pids.every((pid) => {
        const p = board.players[pid]
        if (action.from === "burst") {
            // サーバー（GameState）は burst 本体、クライアント（GameView）は公開情報の burstSet を読む（相手伏せ札の中身は画面に渡さない）
            const raw = p as { burst?: string | null }
            const cardId = typeof raw.burst === "string" ? raw.burst : null
            const hasBurst = "you" in board ? p.burstSet : raw.burst !== undefined ? raw.burst !== null : p.burstSet
            if (!hasBurst) return false
            if (cardId !== null && !pierces(action.pierce, null) && isBurstSetImmune(board, pid, cardId, owner)) return false
            if (action.dest === "hand") return !setBurstLeaveBlocked(board, pid, "hand") && handGainDenial(board, { pid, from: "other", cause: "effect" }) === null
            if (cardId !== null && pid !== owner && isBurstSetDiscardImmune(board, pid, cardId)) return false
            if (ownBurstDiscardBlocked(board, pid)) return false
            return true
        }
        if (action.from === "tegamoto") {
            const faceDownCount = tegamotoFaceDownCountOf(p)
            const faceDownAllowed = action.pick === undefined && !action.faceUpOnly && !tegamotoImmuneFor(board, pid, owner, { kind: "card", faceDown: true })
            if (action.count === "all") {
                if (p.tegamoto.some((id) => (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, board, pid)) && tegamotoImmuneFor(board, pid, owner, { kind: "card", cardId: id, faceDown: false }))) return false
                if (action.pick === undefined && !action.faceUpOnly && faceDownCount > 0 && !faceDownAllowed) return false
            }
            const tegN =
                (action.faceDownOnly === true ? 0 : p.tegamoto.filter((id) => !tegamotoImmuneFor(board, pid, owner, { kind: "card", cardId: id, faceDown: false }) && (action.pick === undefined || matchesPick(id, action.pick, undefined, undefined, board, pid))).length) +
                (faceDownAllowed ? faceDownCount : 0)
            return tegN >= (typeof action.count === "number" ? action.count : 1)
        }
        const handImmune = pid !== owner && handImmuneFor(board, pid, srcType)
        const visibleHand = p.hand ?? null
        if (action.from === "handAndTegamoto") {
            const handCount = handImmune
                ? 0
                : visibleHand !== null
                    ? visibleHand.filter((id) => !(pid !== owner && handCardSelfImmune(board, pid, id))).length
                    : handSizeOf(p)
            const tegCount =
                p.tegamoto.filter((id) => !tegamotoImmuneFor(board, pid, owner, { kind: "card", cardId: id, faceDown: false })).length +
                (tegamotoImmuneFor(board, pid, owner, { kind: "card", faceDown: true }) ? 0 : tegamotoFaceDownCountOf(p))
            return handCount + tegCount >= 1
        }
        if (handImmune) return false
        if (action.weighted !== undefined) {
            if (!canDiscardHand(board, pid)) return false
            const mod = ownHandDiscardModFor(board, pid, srcColors, srcType, ctx?.effectSource)
            const need = action.count - mod
            if (need <= 0) return false
            if (visibleHand === null) return handSizeOf(p) >= need
            const weightAllowed = Math.ceil(action.count / action.weighted.weight) - mod > 0
            let sum = 0
            for (const id of visibleHand) {
                const isW = matchesPick(id, action.weighted.pick, undefined, undefined, board, owner)
                if (isW) {
                    if (weightAllowed) sum += action.weighted.weight
                } else {
                    sum += 1
                }
            }
            return sum >= need
        }
        if (action.downToOrLess !== undefined) {
            if (pid !== owner && visibleHand !== null && !visibleHand.some((id) => !handCardSelfImmune(board, pid, id))) return false
            return handSizeOf(p) >= 1 && canDiscardHand(board, pid)
        }
        if (action.count === "all") {
            if (pid !== owner && visibleHand !== null && visibleHand.some((id) => handCardSelfImmune(board, pid, id))) return false
            return handSizeOf(p) >= 1 && canDiscardHand(board, pid)
        }
        const pick = "pick" in action ? action.pick : undefined
        const n = visibleHand !== null
            ? visibleHand.filter((id) =>
                (action.cardTypeFilter === undefined || cardIsType(board, pid, card(id), action.cardTypeFilter)) &&
                (pick === undefined || matchesPick(id, pick, undefined, undefined, board, owner)) &&
                !(pid !== owner && !action.random && handCardSelfImmune(board, pid, id)),
            ).length
            : action.cardTypeFilter
                ? 0
                : handSizeOf(p)
        const need = action.count ?? 1
        if (typeof action.count === "number" && action.downTo === undefined && pid === owner) {
            const effective = need - ownHandDiscardModFor(board, owner, srcColors, srcType, ctx?.effectSource)
            return effective > 0 && n >= effective
        }
        return n >= need
    })
}
