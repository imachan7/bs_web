// アタックステップを行えるかの共有判定（画面のボタン・サーバーのステップの進行・AI が同じものを読む）
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { timedPlayerRules } from "./constraints"
import { isEndStepLocked } from "./endStepLock"

// F31-2：pid のこのターンのアタックステップを行えないか（playerRule skipAttackStepNextTurn）。
// 記録は duration:"nextOpponentTurn" で置かれ、timedRecordsFor が相手ターン中だけ有効にする。
// 画面（アタックステップボタン）とサーバー（nextPhase・endTurn・PhaseManager）が同じ判定を読む
export function attackStepSkippedFor(board: Board, pid: PlayerId): boolean {
    return timedPlayerRules(board, pid).some((r) => r.type === "skipAttackStepNextTurn")
}

// pid がいまのターンのアタックステップを行えないか（「お互い、アタックステップは行えず」と、上の「次のターンのアタックステップを行えない」）
export function attackStepUnavailable(board: Board, pid: PlayerId): boolean {
    return isEndStepLocked(board, "attackStep") || attackStepSkippedFor(board, pid)
}
