// 手元のカードの使用・効果の発揮を止める制約の判定
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { battleLockedByConstraint, timedPlayerRulesWithOwner } from "./constraints"
import { tegamotoImmuneFor } from "./tegamotoImmunity"

// 手元のカードの効果が発揮されない制約（G45-32・BS45-X03・Q7426。手元のシンボル扱い・手元常時効果も止める）に掛かるか。
// カード自身の手元耐性・場の手元耐性（tegamotoImmuneForPid）は tegamotoImmuneFor で一括判定する
export function tegamotoEffectsBanned(board: Board, pid: PlayerId, cardId?: string, faceDown = false): string | null {
    for (const { rule, ownerPid } of timedPlayerRulesWithOwner(board, pid)) {
        if (rule.type !== "cantUseTegamotoCardsForPid") continue
        if (faceDown) {
            if (tegamotoImmuneFor(board, pid, ownerPid, { kind: "card", faceDown: true })) continue
        } else if (cardId !== undefined) {
            if (tegamotoImmuneFor(board, pid, ownerPid, { kind: "card", cardId, faceDown: false })) continue
        }
        return "効果により、手元のカードは使えません"
    }
    return null
}

// 手元のカードを使用できない制約（cantUseTegamotoCardsForPid・battleLockWhileBattling の lock:"handAndTegamoto"）に掛かるか。
// cardId が渡されたときは、そのカード自身の手元耐性（cardSelfImmunity zones:["tegamoto"]）を尊重する（裏向きの手元は cardId なし・faceDown で呼ぶ）。
// 手元のカードを使う入口（召喚・マジック・手元で発揮する効果・《煌臨》・裏向きの手元・画面のボタン一覧）はすべてここを呼ぶ（F3435-23・Q12441）
export function tegamotoCardsBanned(board: Board, pid: PlayerId, cardId?: string, faceDown = false): string | null {
    const effectBan = tegamotoEffectsBanned(board, pid, cardId, faceDown)
    if (effectBan !== null) return effectBan
    if (battleLockedByConstraint(board, pid, "tegamotoCards", cardId, false, faceDown)) {
        return "効果により、手元のカードは使えません"
    }
    return null
}
