// 1つの効果の中で他の効果の割り込みなく2枚以上ドローしたかの集計（Q5413・Q29479・BS32-029-2）。
// opponentEffectDrawCap 用の effectDrawnByUse とは独立して持ち、既存の上限判定を変えない
import type { GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { fireFieldEventTriggers } from "./fieldEventTriggers"

const PIDS: PlayerId[] = ["p1", "p2"]

// 効果によるドロー（fromDrawStep 以外）で実際に引けた枚数を効果単位で積み上げる
export function recordEffectDraw(state: GameState, drawerPid: PlayerId, count: number): void {
    const src = state.currentEffectSource
    if (!src?.effectId || count <= 0) return
    const map = (state.effectDrawStreak ??= {})
    const entry = (map[src.effectId] ??= { effectOwner: src.pid, streak: {}, reachedTwoBy: [] })
    const next = (entry.streak[drawerPid] ?? 0) + count
    entry.streak[drawerPid] = next
    if (next >= 2 && !entry.reachedTwoBy.includes(drawerPid)) entry.reachedTwoBy.push(drawerPid)
}

// 別の効果（異なる effectId）の解決が始まった時点で、進行中の他効果の連続ドロー区間を切る（Q5413）。
// すでに2枚以上に達していた記録（reachedTwoBy）は残す。
// currentEffectId なし＝すべて切る（同じ effectId のまま「もう1度発揮する」とき。別の発揮なので枚数を足さない）
export function interruptOtherEffectDrawStreaks(state: GameState, currentEffectId?: string): void {
    const map = state.effectDrawStreak
    if (!map) return
    for (const [id, entry] of Object.entries(map)) {
        if (id !== currentEffectId) entry.streak = {}
    }
}

// 効果の出口で集計を必ず消費・削除し、2枚以上引いたプレイヤーがいれば同時誘発の列へ積む。
// 同じ効果で両者が2枚以上引いても、キシュードッグ1体につき発揮は1回
export function consumeEffectDrawTwoTriggers(state: GameState, effectId: string, items: CollectedTrigger[]): void {
    const map = state.effectDrawStreak
    if (!map || !(effectId in map)) return
    const entry = map[effectId]!
    delete map[effectId]
    if (Object.keys(map).length === 0) delete state.effectDrawStreak
    if (state.winner || entry.reachedTwoBy.length === 0) return
    for (const pid of PIDS) {
        fireFieldEventTriggers(
            state,
            pid,
            "anyEffectDrewAtLeastTwo",
            undefined,
            undefined,
            undefined,
            undefined,
            { effectOwnerPid: entry.effectOwner },
            undefined,
            undefined,
            undefined,
            true,
            items,
        )
    }
}
