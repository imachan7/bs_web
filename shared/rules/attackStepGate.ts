// アタックステップを行えるかの共有判定（画面のボタン・サーバーのステップの進行・AI が同じものを読む）
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { hasGlobalConstraint, timedPlayerRules } from "./constraints"
import { isEndStepLocked } from "./endStepLock"
import { battlers } from "./level"
import { matchesTarget } from "./targetFilter"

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

// S4：actorPid の効果によるアタックステップ終了が止められているか（継続の globalConstraint と期間つき playerRule の両方を1か所で判定。Q7506）
export function attackStepEndBlockedByEffect(board: Board, actorPid: PlayerId): boolean {
    if (board.battle?.attackStepEndPreventedFor?.includes(actorPid)) return true
    const opp: PlayerId = actorPid === "p1" ? "p2" : "p1"
    const attackerPid = board.battle?.attackerPid ?? board.turnPlayer
    const liveAttacker = board.battle !== null && attackerPid === opp
        ? battlers(board.players[opp]).find((b) => b.instanceId === board.battle!.attackerInstanceId)
        : undefined
    if (timedPlayerRules(board, opp).some((r) => {
        if (r.type !== "attackStepEndPrevented" || r.byEffectOf !== "opponent") return false
        if (r.attackerFilter === undefined) return true
        return liveAttacker !== undefined && matchesTarget(board, opp, liveAttacker, r.attackerFilter)
    })) {
        return true
    }
    return hasGlobalConstraint(board, "cantEndAttackStepByEffect", (effect, p) => {
        if (effect.constraint.type !== "cantEndAttackStepByEffect") return false
        if (effect.phase !== undefined && board.phase !== effect.phase) return false
        if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === p)) return false
        if (effect.constraint.side === "opponent" && p === actorPid) return false
        return true
    })
}

// C13A-9（CB13-032 Lv2-3）：actorPid の効果によるバトル終了が止められているか
export function battleEndBlockedByEffect(board: Board, actorPid: PlayerId): boolean {
    return hasGlobalConstraint(board, "cantEndBattleByEffect", (effect, p) => {
        if (effect.constraint.type !== "cantEndBattleByEffect") return false
        if (effect.phase !== undefined && board.phase !== effect.phase) return false
        if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === p)) return false
        if (effect.constraint.side === "opponent" && p === actorPid) return false
        return true
    })
}
