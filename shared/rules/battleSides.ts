// アタックしている側（個体の持ち主）とアタックされている側（防御プレイヤー）を1か所で求める。
// BattleState に明示が無ければターンプレイヤーとその相手（通常のバトル／バトル前）。
// BS48-X10 では attackerPid と defenderPid が同じプレイヤーになるため、opponentOf(attackerPid) は使わない
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"

export function battleSides(board: Pick<Board, "turnPlayer" | "battle">): {
    attackerPid: PlayerId
    defenderPid: PlayerId
} {
    const tp = board.turnPlayer
    const other: PlayerId = tp === "p1" ? "p2" : "p1"
    return {
        attackerPid: board.battle?.attackerPid ?? tp,
        defenderPid: board.battle?.defenderPid ?? other,
    }
}
