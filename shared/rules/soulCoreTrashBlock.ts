// [ソウルコア]をトラッシュに置けない制約の判定（shared/rules/constraints.ts から切り出し）
import { normalReserveOf } from "./coreGate"
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { currentLevel, effectSources } from "./level"
import { combatants } from "./tenshin"
import { matchesTarget } from "./targetFilter"
import { entryActive } from "./effectStop"
import { globalConstraintWindowOpen, timedPlayerRules } from "./constraints"

// globalConstraint "opponentNoSoulCoreToTrash"（BS49-073・BS51-075）および
// playerRule "noSoulCoreToTrash"（WSB-5・BS49-034-2）：pid が[ソウルコア]を
// pid 自身のトラッシュに置けない状態か。
// 支払い・《煌臨》・効果移動の各経路はこの判定1か所を読む。維持コア・リザーブ・ライフ・
// 個体への移動・ボイドへの移動は対象外（呼び出し側がトラッシュ行きのときだけ聞く）
export function soulCoreToTrashBlocked(board: Board, pid: PlayerId): boolean {
    if (timedPlayerRules(board, pid).some((r) => r.type === "noSoulCoreToTrash")) return true
    if (!board.battle) return false
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    const attacker = combatants(board.players[opp]).find((b) => b.instanceId === board.battle!.attackerInstanceId)
    if (!attacker) return false
    for (const source of effectSources(board, opp)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentNoSoulCoreToTrash") continue
            if (!entryActive(board, opp, source, effect, level)) continue
            if (!globalConstraintWindowOpen(board, effect, opp)) continue
            if (!matchesTarget(board, opp, attacker, effect.constraint.whileOwnBattler, source.instanceId)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// playerRule "noSoulCoreFromTrash"（F53A-5・BS53-021）：pid がトラッシュの[ソウルコア]を
// フィールドまたはリザーブに置けない状態か（Q8328：持続効果として後でトラッシュに置かれた[ソウルコア]にも効く）
export function soulCoreFromTrashBlocked(board: Board, pid: PlayerId, to: "field" | "reserve"): boolean {
    return timedPlayerRules(board, pid).some((r) => r.type === "noSoulCoreFromTrash" && r.to.includes(to))
}

// トラッシュへの支払いに使えるリザーブのコアの数（[ソウルコア]をトラッシュに置けない間は、通常コアだけ）
export function reservePayableToTrash(board: Board, pid: PlayerId): number {
    return soulCoreToTrashBlocked(board, pid) ? normalReserveOf(board.players[pid]) : board.players[pid].reserve
}
