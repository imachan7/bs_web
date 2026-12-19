// 召喚コストに相手のリザーブの[ソウルコア]以外のコアを充当できる継続効果（BS36-016-2・Q5891・Q5892）。
// 自分のコアと混在して支払え、使った相手コアは相手のトラッシュへ置かれる。維持コアには使えない
import type { CardData, PaySource, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { cardHasFamily } from "./keywordState"
import { currentLevel, effectSources } from "./level"

function oppNormalReserveOf(board: Board, pid: PlayerId): number {
    const opp = board.players[pid === "p1" ? "p2" : "p1"]
    return opp.reserve - (opp.soulCore?.zone === "reserve" ? 1 : 0)
}

export function hasSummonPayFromOppReserve(board: Board, pid: PlayerId, cardData: CardData): boolean {
    if (cardData.type !== "spirit" && cardData.type !== "brave" && cardData.type !== "ultimate") return false
    for (const source of effectSources(board, pid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonPayFromOppReserve") continue
            if (!entryActive(board, pid, source, effect, sourceLevel)) continue
            if (!effect.cardTypes.includes(cardData.type)) continue
            if (effect.familyFilter !== undefined && !cardHasFamily(board, pid, cardData, effect.familyFilter)) continue
            noteCoverage(effect, "summonPayFromOppReserve")
            return true
        }
    }
    return false
}

// 相手リザーブから召喚コストに充当できる通常コアの上限（効果が無効なら 0）
export function oppReservePayAllowance(board: Board, pid: PlayerId, cardData: CardData): number {
    if (!hasSummonPayFromOppReserve(board, pid, cardData)) return 0
    return Math.max(0, oppNormalReserveOf(board, pid))
}

export function validateSummonOppReserve(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    maxPayableCost: number,
    oppReserveCores: number | undefined,
): string | null {
    if (oppReserveCores === undefined || oppReserveCores === 0) return null
    if (!Number.isInteger(oppReserveCores) || oppReserveCores < 0) return "相手のリザーブから支払うコア数の指定が不正です"
    if (!hasSummonPayFromOppReserve(board, pid, cardData)) return "相手のリザーブのコアでコストを支払える効果がありません"
    if (oppReserveCores > oppNormalReserveOf(board, pid)) return "相手のリザーブの[ソウルコア]以外のコアが足りません"
    if (oppReserveCores > maxPayableCost) return "相手のリザーブのコアは召喚コストの支払いにしか使えません"
    return null
}

// validateSummon と doSummon が同じ値を使う。明示指定があればその値（上限クランプ）、
// 省略時は自分のコアで不足する分だけ相手リザーブの通常コアを召喚コストの上限まで充当する
export function summonOppReservePayAmount(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    maxPayableCost: number,
    maintain: number,
    paySources: PaySource[] | undefined,
    reserveSoulUsed: boolean,
    oppReserveCores: number | undefined,
): number {
    if (maxPayableCost <= 0) return 0
    const allowance = oppReservePayAllowance(board, pid, cardData)
    if (allowance <= 0) return 0
    const cap = Math.min(maxPayableCost, allowance)
    if (oppReserveCores !== undefined) return Math.min(Math.max(0, oppReserveCores), cap)
    const player = board.players[pid]
    const usableReserve = reserveSoulUsed ? player.reserve : player.reserve - (player.soulCore?.zone === "reserve" ? 1 : 0)
    const fromSources = (paySources ?? []).reduce((sum, s) => sum + Math.max(0, s.count), 0)
    const shortfall = Math.max(0, maxPayableCost + maintain - (usableReserve + fromSources))
    return Math.min(shortfall, cap)
}
