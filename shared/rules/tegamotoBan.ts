// 手元のカードの使用・効果の発揮を止める制約の判定
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { battleLockedByConstraint, hasGlobalConstraint, timedPlayerRulesWithOwner } from "./constraints"
import { tegamotoImmuneFor } from "./tegamotoImmunity"

// effectSources が手元常時効果の有効性を確かめるときに tegamotoEffectsBanned を呼び、
// その中の hasGlobalConstraint が再び effectSources を呼ぶ相互再帰を防ぐ（part190 の whileInTegamoto カード）
let checkingTegamotoGlobalBan = false

// 手元のカードの効果が発揮されない制約（G45-32・BS45-X03・Q7426・W49-9・BS49-033-2。手元のシンボル扱い・手元常時効果も止める）に掛かるか。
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
    if (checkingTegamotoGlobalBan) return null
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    checkingTegamotoGlobalBan = true
    try {
        const globalBlocked = hasGlobalConstraint(board, "opponentCantUseTegamotoCards", (effect, sourcePid) => {
            if (sourcePid !== opp) return false
            if (effect.phase !== undefined && board.phase !== effect.phase) return false
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === opp)) return false
            if (faceDown) {
                if (tegamotoImmuneFor(board, pid, sourcePid, { kind: "card", faceDown: true })) return false
            } else if (cardId !== undefined) {
                if (tegamotoImmuneFor(board, pid, sourcePid, { kind: "card", cardId, faceDown: false })) return false
            }
            return true
        })
        if (globalBlocked) return "効果により、手元のカードは使えません"
    } finally {
        checkingTegamotoGlobalBan = false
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
