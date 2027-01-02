// 「ゲーム中に1回しか使えない」キーワード（【Cブレイク】）の、プレイヤーごとの使用の記録と取り消し（TENSEI_LATTER.md §4）
import type { GameState, Keyword, PlayerId } from "../type"

export function claimGameKeyword(state: GameState, pid: PlayerId, keyword: Keyword): void {
    const used = state.players[pid].usedOncePerGameKeywords ?? []
    if (!used.includes(keyword)) state.players[pid].usedOncePerGameKeywords = [...used, keyword]
}

// 断った・成立しなかったときに、使ったことにしない
export function releaseGameKeyword(state: GameState, pid: PlayerId, keyword: Keyword): void {
    const used = state.players[pid].usedOncePerGameKeywords
    if (used !== undefined) state.players[pid].usedOncePerGameKeywords = used.filter((k) => k !== keyword)
}
