// F54A-10（BS54-062 Lv1-2・Q23159）：相手のスピリットのコアを取り除く効果を発揮している間だけ、
// 条件に合う自分のスピリットを無色として扱う判定。解決が終われば元の色に戻るため、盤面の instColors は変えない。
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { matchesTarget } from "./targetFilter"

export function isColorlessOnCoreRemove(board: Board, actorPid: PlayerId, sourceInstanceId: string): boolean {
    const sourceInst = board.players[actorPid].field.spirits.find((s) => s.instanceId === sourceInstanceId)
    if (!sourceInst) return false
    for (const holder of effectSources(board, actorPid)) {
        const level = currentLevel(holder).level
        for (const effect of card(holder.cardId).effects) {
            if (effect.kind !== "colorlessOnCoreRemove") continue
            if (board.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && board.turnPlayer !== actorPid) continue
            if (effect.phaseTurn.turn === "opponent" && board.turnPlayer === actorPid) continue
            if (!entryActive(board, actorPid, holder, effect, level)) continue
            if (!matchesTarget(board, actorPid, sourceInst, effect.sourceFilter, holder.instanceId)) continue
            noteCoverage(effect, "colorlessOnCoreRemove")
            return true
        }
    }
    return false
}
