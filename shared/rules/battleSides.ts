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

// この個体が現在のバトルでアタックしているか（同時アタックの2体目以降も含む。BS49-X08・BS50-X03）
export function isAttacking(board: Pick<Board, "battle">, instanceId: string | undefined): boolean {
    const b = board.battle
    if (!b || !instanceId) return false
    return b.attackerInstanceId === instanceId || (b.coAttackerInstanceIds?.includes(instanceId) ?? false)
}

// 現在のバトルでアタックしている個体の instanceId 一覧（1〜3件）
export function attackingIds(board: Pick<Board, "battle">): string[] {
    const b = board.battle
    if (!b) return []
    return [b.attackerInstanceId, ...(b.coAttackerInstanceIds ?? [])].filter((id): id is string => id !== "")
}
