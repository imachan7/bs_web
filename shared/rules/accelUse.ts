// 手札の【アクセル】使用制限の共有判定（F15。BS40-063・BS40-064）。
// 画面（handUsageOptions）とサーバー（validateUseHandAbility）の唯一の判定元
import type { CardData, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { battleLockedByConstraint, hasGlobalConstraint, timedPlayerRules } from "./constraints"
import { handIgnoresBan } from "./handImmunity"
import { cardHasAccel } from "./targetFilter"

export function handAccelUseDenial(board: Board, pid: PlayerId, cardData: CardData): string | null {
    if (!cardHasAccel(cardData)) return null
    if (battleLockedByConstraint(board, pid, "accel", cardData.cardId, true)) {
        return "効果により、このバトルの間、手札の【アクセル】を使用できません"
    }
    if (timedPlayerRules(board, pid, true, cardData.cardId).some((r) => r.type === "cantUseAccelForPid")) {
        return "効果により、手札の【アクセル】を使用できません"
    }
    if (
        hasGlobalConstraint(
            board,
            "handAccelOncePerTurnAll",
            (_e, srcPid, src) => !handIgnoresBan(board, pid, true, srcPid, card(src.cardId).type, cardData.cardId),
        ) &&
        (board.accelUsedThisTurn[pid] ?? 0) >= 1
    ) {
        return "このターンはすでに手札の【アクセル】を使用しているため使用できません"
    }
    return null
}
