// カードが手札に入ってよいかの問い合わせ。判定本体は shared/rules/handGate.ts の handGainDenial / handGainCapFor 1か所
import type { CardType, Color, GameState, PlayerId } from "../type"
import { handGainCapFor as sharedHandGainCapFor, handGainDenial as sharedHandGainDenial, type HandGainFrom } from "../../../shared/rules/handGate"

export type { HandGainFrom }

export function handGainCapFor(
    state: GameState,
    q: { pid: PlayerId; from: HandGainFrom; cause: "effect" | "rule"; srcType?: CardType | undefined; extraSourceTypes?: readonly CardType[] | undefined },
): number | undefined {
    return sharedHandGainCapFor(state, q, state.currentEffectSource)
}

export function handGainCapRemaining(
    state: GameState,
    q: { pid: PlayerId; from: HandGainFrom; cause: "effect" | "rule"; srcType?: CardType | undefined; extraSourceTypes?: readonly CardType[] | undefined },
): number | undefined {
    const cap = sharedHandGainCapFor(state, q, state.currentEffectSource)
    if (cap === undefined) return undefined
    const effectId = state.currentEffectSource?.effectId
    const gainedBefore = effectId !== undefined ? (state.effectHandGainedByUse?.gainedByEffect?.[effectId]?.[q.pid] ?? 0) : 0
    return Math.max(0, cap - gainedBefore)
}

export function recordEffectHandGain(state: GameState, pid: PlayerId, count: number): void {
    if (count <= 0) return
    const effectId = state.currentEffectSource?.effectId
    if (effectId === undefined) return
    const byEffect = (state.effectHandGainedByUse ??= { gainedByEffect: {} }).gainedByEffect
    byEffect[effectId] = { ...byEffect[effectId], [pid]: (byEffect[effectId]?.[pid] ?? 0) + count }
}

// 手札にカードを加えてよいか。止めるなら理由、よいなら null。
export function handGainDenial(
    state: GameState,
    q: { pid: PlayerId; from: HandGainFrom; cause: "effect" | "rule"; actorPid?: PlayerId | undefined; srcColors?: Color[] | undefined; srcType?: CardType | undefined },
): string | null {
    const base = sharedHandGainDenial(state, q, state.currentEffectSource)
    if (base !== null) return base
    const remaining = handGainCapRemaining(state, q)
    if (remaining !== undefined && remaining <= 0) return "1つの効果で手札を増やせる枚数の上限に達している"
    return null
}

// moveCards のコスト支払い可否用：手札増加禁止・デッキ上限の判定を1か所へ寄せる
export function moveCardsHandGainBlocked(
    state: GameState,
    owner: PlayerId,
    action: { from: string; side?: "own" | "opponent"; dest?: string; alsoFrom?: string | readonly string[]; upTo?: true; count?: number | "all" },
    srcColors?: Color[],
    srcType?: CardType,
): boolean {
    if (
        (action.from !== "trash" && action.from !== "deck" && action.from !== "tegamoto" && action.from !== "tegamotoFaceDown" && action.from !== "fieldMagic") ||
        action.dest !== "hand" ||
        action.alsoFrom !== undefined
    ) return false
    const zonePid: PlayerId = action.side === "opponent" ? (owner === "p1" ? "p2" : "p1") : owner
    const from: HandGainFrom = action.from === "tegamotoFaceDown" ? "tegamoto" : action.from
    if (handGainDenial(state, { pid: zonePid, from, cause: "effect", actorPid: owner, srcColors, srcType })) return true
    if (from === "deck") {
        const cap = handGainCapRemaining(state, { pid: zonePid, from: "deck", cause: "effect", srcType })
        if (cap !== undefined && !action.upTo && typeof action.count === "number" && action.count > cap) return true
    }
    return false
}

export function pushHandAndRecord(state: GameState, pid: PlayerId, cardIds: readonly string[]): void {
    state.players[pid].hand.push(...cardIds)
    recordEffectHandGain(state, pid, cardIds.length)
}
