// 【オンステージ】のように「アタックのかわりに使う」起動能力（timing:"attackInstead"）の使用枠。
// サーバー（validateActivateAbility）とクライアント（activatableAbilityOf）で同じ判定を共有する。
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { cantActByTimed, hasGlobalConstraint, instCantAttackByCost, instCantAttackByFewOwnSpirits, instCantAttackByOpponentCost, instCostCantAct, timedCantAttackByCost } from "./constraints"
import { currentLevel } from "./level"

// 公式にこの枠の条件を定めた記録は無い。アタック宣言のかわりに使うので、アタックを宣言できない個体には使わせない読み（2026-12-04 実装役。要確認）。
// アタックの通行料（リザーブのコア）は払わないので見ない
export function attackInsteadDenial(board: Board, pid: PlayerId, inst: CardInstance): string | null {
    if (board.turnPlayer !== pid || board.phase !== "attack") return "自分のアタックステップではありません"
    if (board.battle) return "バトルの解決中です"
    if (board.turn === 1) return "先攻1ターン目はアタックできません"
    if (inst.isRested) return "疲労しているためアタックできません"
    if (cantActByTimed(board, inst)) return "このターンの間、このスピリットはアタックできません"
    if (currentLevel(inst).level < 1) return "レベル1未満のためアタックできません"
    if (inst.cores === 1 && (hasGlobalConstraint(board, "singleCoreCantAct") || hasGlobalConstraint(board, "singleCoreCantAttack"))) return "コア1個しか置いていないスピリットはアタックできません"
    if (instCostCantAct(board, inst) || instCantAttackByOpponentCost(board, pid, inst) || instCantAttackByCost(board, inst) || timedCantAttackByCost(board, pid, inst)) return "コストによりアタックできません"
    if (instCantAttackByFewOwnSpirits(board, pid, inst)) return "自分のフィールドのスピリットが少ないためアタックできません"
    return null
}
