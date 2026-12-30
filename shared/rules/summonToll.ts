// globalConstraint "summonPayToll"（BS22-012 骸魔インプ）：召喚する側が、リザーブのコアをボイドへ置く通行料。
// 払えるかの判定と実際の支払い（リザーブから引くだけ。トラッシュには数えない）は召喚の各経路が行う。
import { noteCoverage } from "../coverage"
import type { CardData, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { currentLevel, effectSources, isBurstSetDiscardImmune, isBurstSetImmune } from "./level"
import { ownBurstDiscardBlocked } from "./constraints"
import { entryActive } from "./effectStop"
import { isOpponentSpiritSuppressedDuringSummon, type SummonSuppressionContext } from "./summonSuppression"

// Q4338：コストは印刷のコストで見る。発生源の陣営は問わず、召喚する側のリザーブから払う
export function summonVoidToll(board: Board, cardData: CardData, summonerPid: PlayerId, suppCtx: SummonSuppressionContext | undefined): number {
    if (cardData.type !== "spirit") return 0
    let total = 0
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, ownerPid)) {
            if (isOpponentSpiritSuppressedDuringSummon(board, summonerPid, cardData, ownerPid, source, suppCtx)) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "summonPayToll") continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (!effect.constraint.costIn.includes(cardData.cost)) continue
                noteCoverage(effect, "globalConstraint")
                total += effect.constraint.count
            }
        }
    }
    return total
}

// ボイドの通行料をリザーブから払えるか。[ソウルコア]はボイドへ置けないので、通常コアだけで数える。
// 通行料を読む所は、コストや置くコアと合わせた数だけで決めず、必ずこれも見る
export function voidTollPayable(board: Board, pid: PlayerId, toll: number): boolean {
    const player = board.players[pid]
    return toll === 0 || player.reserve - (player.soulCore?.zone === "reserve" ? 1 : 0) >= toll
}

// F51-15（BS51-034）：相手がトラッシュからスピリットカードを召喚するとき、相手のバースト1つを破棄しなければ召喚できない。
// 掛かっている発生源の持ち主（召喚する側の相手）を返す。無ければ null
export function summonBurstDiscardTollOwner(
    board: Board,
    cardData: CardData,
    summonerPid: PlayerId,
    from: string,
    suppCtx: SummonSuppressionContext | undefined,
): PlayerId | null {
    const oppPid: PlayerId = summonerPid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, oppPid)) {
        if (isOpponentSpiritSuppressedDuringSummon(board, summonerPid, cardData, oppPid, source, suppCtx)) continue
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "summonBurstDiscardToll") continue
            if (effect.constraint.from !== from || effect.constraint.cardType !== cardData.type) continue
            if (!entryActive(board, oppPid, source, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === oppPid)) continue
            noteCoverage(effect, "globalConstraint")
            return oppPid
        }
    }
    return null
}

// F51-15（BS51-034・Q8069）：バースト破棄の通行料が掛かっていて破棄できないなら理由を返す。
// 効果を受けないバースト（BS43-071 等）や破棄されないバーストは破棄できないため召喚できない
export function summonBurstDiscardTollDenial(
    board: Board,
    cardData: CardData,
    summonerPid: PlayerId,
    from: string,
    suppCtx: SummonSuppressionContext | undefined,
): string | null {
    const ownerPid = summonBurstDiscardTollOwner(board, cardData, summonerPid, from, suppCtx)
    if (ownerPid === null) return null
    const player = board.players[summonerPid] as { burstSet: boolean; burst?: string | null }
    if (!player.burstSet) return "バーストをセットしていないため、トラッシュから召喚できません"
    if (ownBurstDiscardBlocked(board, summonerPid)) {
        return "セットしているバーストを破棄できないため、トラッシュから召喚できません"
    }
    if (
        player.burst !== undefined &&
        player.burst !== null &&
        (isBurstSetImmune(board, summonerPid, player.burst, ownerPid) || isBurstSetDiscardImmune(board, summonerPid, player.burst))
    ) {
        return "セットしているバーストを破棄できないため、トラッシュから召喚できません"
    }
    return null
}
