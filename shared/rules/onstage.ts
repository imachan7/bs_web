// 【オンステージ】のように「アタックのかわりに使う」起動能力（timing:"attackInstead"）の使用枠。
// サーバー（validateActivateAbility）とクライアント（activatableAbilityOf）で同じ判定を共有する。
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { cantActByTimed, hasGlobalConstraint, instCantAttackByCost, instCantAttackByFewOwnSpirits, instCantAttackByOpponentCost, instCostCantAct, instSingleCoreCantAct, timedCantAttackByCost } from "./constraints"
import { currentLevel, effectSources } from "./level"
import { entryActive } from "./effectStop"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"

// 公式にこの枠の条件を定めた記録は無い。アタック宣言のかわりに使うので、アタックを宣言できない個体には使わせない読み（2026-12-04 実装役。要確認）。
// アタックの通行料（リザーブのコア）は払わないので見ない
export function attackInsteadDenial(board: Board, pid: PlayerId, inst: CardInstance): string | null {
    if (board.turnPlayer !== pid || board.phase !== "attack") return "自分のアタックステップではありません"
    if (board.battle) return "バトルの解決中です"
    if (board.turn === 1) return "先攻1ターン目はアタックできません"
    if (inst.isRested) return "疲労しているためアタックできません"
    if (cantActByTimed(board, inst)) return "このターンの間、このスピリットはアタックできません"
    if (currentLevel(inst).level < 1) return "レベル1未満のためアタックできません"
    if (instSingleCoreCantAct(board, pid, inst) || (inst.cores === 1 && hasGlobalConstraint(board, "singleCoreCantAttack"))) return "コア1個しか置いていないスピリットはアタックできません"
    if (instCostCantAct(board, inst) || instCantAttackByOpponentCost(board, pid, inst) || instCantAttackByCost(board, inst) || timedCantAttackByCost(board, pid, inst)) return "コストによりアタックできません"
    if (instCantAttackByFewOwnSpirits(board, pid, inst)) return "自分のフィールドのスピリットが少ないためアタックできません"
    return null
}

// 【オンステージ】の戻しを疲労で代えられる発生源（globalConstraint "onstageReturnSubstitute"。BSC18-039-1）。
// 自分の、回復状態の、効いている発生源を1つ返す（複数あれば先に見つかったもの。疲労させるのは1つで足りる）。
// Lv は entryActive、時間帯（自分のアタックステップ）はエントリの phase／turn をここで見る
export function onstageSubstituteSource(board: Board, pid: PlayerId): CardInstance | undefined {
    for (const inst of effectSources(board, pid)) {
        if (inst.isRested) continue
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "onstageReturnSubstitute") continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            // globalConstraint の phase／turn は entryActive が見ないので読み側で見る（lifeGuard と同じ）
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (pid === board.turnPlayer)) continue
            noteCoverage(effect, "globalConstraint")
            return inst
        }
    }
    return undefined
}
