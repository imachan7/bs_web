// フィールドにあるカードの総枚数を数える（FCB08-24・Q13642・Q13658）。
// スピリット・アルティメット・ネクサス・創界神ネクサス・合体中ブレイヴ・フィールドのマジック・各カードの下に裏向きで置いたカード（underCards）を数え、
// 煌臨元カード（kourinOrigins）とセット中のバースト（burst）は数えない
import type { Board } from "../board"
import type { PlayerId } from "../../server/src/type"

export function countAllFieldCards(board: Board, pid: PlayerId): number {
    const f = board.players[pid].field
    const all = [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers, ...f.creationStones, ...f.combinedBraves, ...f.magics]
    let total = all.length
    for (const inst of all) {
        if (inst.underCards !== undefined) total += inst.underCards.length
    }
    return total
}
