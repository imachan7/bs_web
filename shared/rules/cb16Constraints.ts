// CB16 後半（C16B-4・C16B-7・C16B-8）の制約判定ヘルパー
import type { CardData, CardType, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { handIgnoresBan } from "./handImmunity"
import { checkAuraCondition } from "./bp"

// C16B-7（CB16-047 Lv1・Q14643〜Q14651・Q29457）：
// 相手プレイヤーが指定種別の効果によってコストを支払うこと全般を禁じる（プレイヤー対象のため耐性貫通）
export function opponentCantPayCostByEffect(
    board: Board,
    payerPid: PlayerId,
    sourceType: CardType | undefined,
): boolean {
    if (sourceType !== "spirit" && sourceType !== "nexus") return false
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        if (ownerPid === payerPid) continue
        for (const source of effectSources(board, ownerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentCantPayCostByEffect") continue
                if (!effect.constraint.sourceTypes.includes(sourceType)) continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, ownerPid, effect.condition, source)) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
    }
    return false
}

// C16B-8（CB16-048 Lv2・Q14654・Q14655）：
// 相手が手札のカードを使用するとき（召喚・配置・マジック・《煌臨》・【アクセル】・【チェンジ】）に追加で要求されるコスト合計。
// 相手の手札耐性（handIgnoresBan）で防げる
export function opponentHandCardUseExtraCost(
    board: Board,
    usingPid: PlayerId,
    cardData: CardData,
    fromHand: boolean,
): number {
    if (!fromHand) return 0
    let total = 0
    for (const ownerPid of ["p1", "p2"] as PlayerId[]) {
        if (ownerPid === usingPid) continue
        for (const source of effectSources(board, ownerPid)) {
            if (handIgnoresBan(board, usingPid, true, ownerPid, card(source.cardId).type, cardData.cardId)) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentHandCardUseExtraCost") continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, ownerPid, effect.condition, source)) continue
                noteCoverage(effect, "globalConstraint")
                total += effect.constraint.amount
            }
        }
    }
    return total
}

// C16B-4（CB16-044 Lv1-2）：braveCostAs（includeSpiritState: true）をスピリット状態のブレイヴへ反映する
export function applySpiritStateBraveCostAs(board: Board): void {
    for (const controllerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, controllerPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "braveCostAs") continue
                if (effect.constraint.includeSpiritState !== true) continue
                if (!entryActive(board, controllerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && controllerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && controllerPid === board.turnPlayer) continue
                const targetPids: PlayerId[] =
                    effect.constraint.side === "opponent"
                        ? [controllerPid === "p1" ? "p2" : "p1"]
                        : ["p1", "p2"]
                for (const tp of targetPids) {
                    for (const inst of board.players[tp].field.spirits) {
                        if (card(inst.cardId).type !== "brave") continue
                        noteCoverage(effect, "globalConstraint")
                        inst.costAsContinuous = effect.constraint.value
                    }
                }
            }
        }
    }
}
