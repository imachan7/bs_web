// 概念: 「バトルが終わったら働く・片付く」ものの一覧と、終わった後に残っていないかの検査（検査用。BS_DEBUG_CHECKS=1 のときだけ働く）。
// バトルの終わり方は何通りもあり、どれか1つで後始末が抜けると、予約が残って次のアタックができてしまう（2027-01-02 ユーザー報告。ラグナ・セイヴァー）。
// GameState にバトル終了を待つ欄を足したら、ここにも足す
import type { GameState } from "../type"

const LEFTOVERS: Record<string, (s: GameState) => boolean> = {
    "アタックステップを終了する予約": (s) => s.endAttackStepAfterBattle || (s.endAttackStepReservations?.length ?? 0) > 0,
    "続けてアタックする予約": (s) => s.consecutiveAttackPending !== undefined,
    "「バトル終了時」の予約": (s) => (s.battleEndActions?.length ?? 0) > 0,
    "「バトル解決時」の予約": (s) => (s.battleResolveActions?.length ?? 0) > 0,
    "バトル終了時に破壊する印": (s) =>
        (["p1", "p2"] as const).some((pid) => {
            const f = s.players[pid].field
            return [...f.spirits, ...f.ultimates, ...f.combinedBraves].some((x) => x.destroyAtBattleEnd === true)
        }),
    "「このバトルの間」の効果": (s) => s.timedEffects.some((r) => r.until === "battle" || r.until === "beforeBlock"),
    "アタッカーの控え": (s) => s.battleAttackerRef !== undefined || (s.battleCoAttackerRefs?.length ?? 0) > 0,
}

const DEBUG_CHECKS = process.env.BS_DEBUG_CHECKS === "1"
let battleAtEntry = false
let found: string[] = []

// handleAction の入口から呼ぶ
export function noteBattleAtEntry(state: GameState): void {
    if (DEBUG_CHECKS) battleAtEntry = state.battle !== null
}

// handleAction の出口から呼ぶ。この操作でバトルが終わり、解決待ちも無いのに残っているものを記録する
export function checkBattleLeftovers(state: GameState, action: string): void {
    if (!DEBUG_CHECKS || !battleAtEntry) return
    if (state.battle || state.winner || state.pendingChoice || state.resumeStack.length > 0 || (state.declaredBursts?.length ?? 0) > 0) return
    for (const [name, left] of Object.entries(LEFTOVERS)) {
        if (left(state)) found.push(`バトルが終わったのに${name}が残っている（${action}。直前のログ：${state.log.slice(-2).join(" / ")}）`)
    }
}

// 検査結果の取り出し（smoke のハーネスと CPU 対戦が集計に使う）
export function takeBattleLeftovers(): string[] {
    const out = found
    found = []
    return out
}
