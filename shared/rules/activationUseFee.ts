// 概念: バースト発動・マジック使用の宣言時支払い（globalConstraint "burstActivationCost" / "opponentActivationUseCost"）。
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { globalConstraintWindowOpen, selfIsAttacking } from "./constraints"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"

// globalConstraint "burstActivationCost"：holderPid のバースト発動にコストの支払いが課されているか（金額は server/src/logic/burstActivationFee.ts が決める）
export function burstActivationCostActive(board: Board, holderPid: PlayerId): boolean {
    const opp: PlayerId = holderPid === "p1" ? "p2" : "p1"
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "burstActivationCost") continue
            if (!entryActive(board, opp, source, effect, level) || !globalConstraintWindowOpen(board, effect, opp)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// globalConstraint "opponentActivationUseCost"：targetPid のバースト発動／マジック使用の宣言時に課される固定コストの合計（BS34-052-2）
function activationUseFee(board: Board, targetPid: PlayerId, on: "burst" | "magic"): number {
    const opp: PlayerId = targetPid === "p1" ? "p2" : "p1"
    let total = 0
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentActivationUseCost") continue
            if (!effect.constraint.on.includes(on)) continue
            if (!entryActive(board, opp, source, effect, level) || !globalConstraintWindowOpen(board, effect, opp)) continue
            if (effect.whileSelfAttacking === true && !selfIsAttacking(board, opp, source)) continue
            noteCoverage(effect, "globalConstraint")
            total += effect.constraint.amount
        }
    }
    return total
}

export const burstFixedActivationFee = (board: Board, holderPid: PlayerId): number => activationUseFee(board, holderPid, "burst")
export const magicFixedActivationFee = (board: Board, usingPid: PlayerId): number => activationUseFee(board, usingPid, "magic")
