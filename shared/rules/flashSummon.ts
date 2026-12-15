// フラッシュタイミングでの手札召喚（【神速】／【ソウル神速】／flashSummonFromHand）の共通判定。
// サーバー（RuleValidator・GameEngine）とクライアント（hand・play・paying・payStages・payInput）が同じ式を使う
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { ownHandKeyword, zoneSpiritEffectsDisabled } from "./constraints"
import { flashSummonFromHandNow, hasHandKeywordGrant } from "./keywordState"

export type FlashHandSummonKind = "soku" | "soulSoku"

// 【ソウル神速】は【神速】として扱わないため（Q16766）、呼び出し側が支払い・誘発の分岐に使えるよう種別で返す
export function flashHandSummonKind(board: Board, pid: PlayerId, cardId: string): FlashHandSummonKind | null {
    if (!board.isFlashTiming) return null
    const c = card(cardId)
    if (c.type !== "spirit" && c.type !== "brave" && c.type !== "ultimate") return null
    const player = board.players[pid]
    const hasTempSoku = (player.tempHandKeywordGrants ?? []).some((g) => g.cardId === cardId && g.keyword === "soku")
    const hasFieldSoku = hasHandKeywordGrant(board, pid, c, "soku")
    const staticSoku = ownHandKeyword(board, cardId, "soku")
    const grantedSoku = (hasTempSoku || hasFieldSoku) && !zoneSpiritEffectsDisabled(board, cardId)
    if (staticSoku || grantedSoku || flashSummonFromHandNow(board, pid, cardId)) return "soku"
    if (board.phase === "attack" && ownHandKeyword(board, cardId, "soulSoku")) return "soulSoku"
    return null
}

export function isFlashHandSummon(board: Board, pid: PlayerId, cardId: string): boolean {
    return flashHandSummonKind(board, pid, cardId) !== null
}

export function isSokuHandSummon(board: Board, pid: PlayerId, cardId: string): boolean {
    return flashHandSummonKind(board, pid, cardId) === "soku"
}

export function isSoulSokuSummon(board: Board, pid: PlayerId, cardId: string): boolean {
    return flashHandSummonKind(board, pid, cardId) === "soulSoku"
}
