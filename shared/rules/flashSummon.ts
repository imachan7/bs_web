// フラッシュタイミングでの手札召喚（【神速】／【ソウル神速】／flashSummonFromHand）の共通判定。
// サーバー（RuleValidator・GameEngine）とクライアント（hand・play・paying・payStages・payInput）が同じ式を使う
import type { CardData, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { sokuPayableInstanceIds } from "./activation"
import { ownHandKeyword, zoneSpiritEffectsDisabled } from "./constraints"
import { activeFlashSummonFromHand, hasHandKeywordGrant } from "./keywordState"

export type FlashHandSummonKind = "soku" | "soulSoku" | "flashEffect"

// 【ソウル神速】（Q16766）や flashSummonFromHand（【雷神速】Q6291・【神速封印】Q16829）は
// 【神速】として扱わないため、呼び出し側が支払い・誘発の分岐に使えるよう種別で返す
export function flashHandSummonKind(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" = "hand",
): FlashHandSummonKind | null {
    if (!board.isFlashTiming) return null
    const c = card(cardId)
    if (c.type !== "spirit" && c.type !== "brave" && c.type !== "ultimate") return null
    const player = board.players[pid]
    const hasTempSoku = (player.tempHandKeywordGrants ?? []).some((g) => g.cardId === cardId && g.keyword === "soku")
    const hasFieldSoku = hasHandKeywordGrant(board, pid, c, "soku")
    const staticSoku = ownHandKeyword(board, cardId, "soku")
    const grantedSoku = (hasTempSoku || hasFieldSoku) && !zoneSpiritEffectsDisabled(board, cardId)
    if (staticSoku || grantedSoku) return "soku"
    if (board.phase === "attack" && ownHandKeyword(board, cardId, "soulSoku")) return "soulSoku"
    if (activeFlashSummonFromHand(board, pid, cardId, zone) !== undefined) return "flashEffect"
    return null
}

// フラッシュ召喚時のフィールド支払い元制限。null＝制限なし、Set＝支払い元として使えるフィールド個体IDの集合（空集合＝リザーブ限定）
export function flashSummonPayableInstanceIds(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" = "hand",
): Set<string> | null {
    const kind = flashHandSummonKind(board, pid, cardId, zone)
    if (kind === "soku") return sokuPayableInstanceIds(board, pid)
    if (kind === "flashEffect") {
        const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
        if (entry?.payment === "reserveOnly") return new Set()
    }
    return null
}

// フラッシュ召喚（flashSummonFromHand）による総コスト置換（【雷神速】Q6287）。フラッシュ中のみ有効
export function flashSummonCostAs(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    zone: "hand" | "tegamoto" = "hand",
): number | undefined {
    if (!board.isFlashTiming) return undefined
    const entry = activeFlashSummonFromHand(board, pid, cardData.cardId, zone)
    return entry !== undefined && entry.payment !== "free" ? entry.costAs : undefined
}

// フラッシュ召喚（flashSummonFromHand payment:"free"）による無償召喚か（BS35-033。余分コストは別に加算）
export function isFlashFreeSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" = "hand",
): boolean {
    if (!board.isFlashTiming) return false
    return activeFlashSummonFromHand(board, pid, cardId, zone)?.payment === "free"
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

