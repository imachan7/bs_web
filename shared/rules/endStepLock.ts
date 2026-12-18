// エンドステップを数える封印（BS10-108 ルナティックシール）の共有判定。
// activation と payResolve の循環を避けるため単独に置く（#1529 PR2）。
import type { Board } from "../board"

export function isEndStepLocked(
    board: Board,
    lock: "attackStep" | "deckMill" | "lifeChargeFromVoidOrReserve" | "summonTrigger",
): boolean {
    return board.endStepLocks.some((l) => l.remaining > 0 && l.locks.includes(lock))
}
