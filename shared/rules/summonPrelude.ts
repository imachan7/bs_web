// 概念: kind:"summonPrelude"（召喚コスト支払いの前に既存 EffectAction を解決し、結果で召喚コストを下げる。N3：BS39-023-1・BS39-040-1）
import type { EffectDef, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { entryActive } from "./effectStop"
import { cardMatchesSummonPick, currentLevel, effectSources, instBaseCost } from "./level"
import { matchesTarget } from "./targetFilter"
import { isTrashWaiting } from "./waiting"

export type SummonPreludeEffect = Extract<EffectDef, { kind: "summonPrelude" }>

export type SummonPreludeEntry = {
    effect: SummonPreludeEffect
    sourceInstanceId: string | null
    sourceCardId: string
}

// プレイヤー pid が cardId を召喚するときに発動する summonPrelude の一覧（手札の自身効果→場の発生源の順）
export function activeSummonPreludes(board: Board, pid: PlayerId, cardId: string): SummonPreludeEntry[] {
    const summoned = card(cardId)
    const out: SummonPreludeEntry[] = []
    for (const effect of summoned.effects) {
        if (effect.kind !== "summonPrelude" || effect.scope !== "self") continue
        out.push({ effect, sourceInstanceId: null, sourceCardId: cardId })
    }
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonPrelude" || effect.scope !== "field") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (effect.phaseTurn.phase !== board.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            if (!cardMatchesSummonPick(summoned, effect.pick, board, pid)) continue
            out.push({ effect, sourceInstanceId: source.instanceId, sourceCardId: source.cardId })
        }
    }
    return out
}

// 支払い可否の下限見積もり（handUsageOptions・validateSummon の事前判定用）。
// 解決で得られる最大軽減量を純粋に計算する（実際の軽減は解決結果から決まる）
export function maxSummonPreludeReduction(board: Board, pid: PlayerId, cardId: string): number {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    let total = 0
    for (const { effect } of activeSummonPreludes(board, pid, cardId)) {
        const { action, reduceBy } = effect
        if (reduceBy.kind === "perCount") {
            if (action.type === "destroy" && action.side === "own") {
                const filter = action.filter as ResolvedTargetFilter | undefined
                const candidates = board.players[pid].field.spirits.filter(
                    (s) => !isTrashWaiting(s) && (filter === undefined || matchesTarget(board, pid, s, filter)),
                )
                const limit = typeof action.count === "number" ? Math.min(candidates.length, action.count) : candidates.length
                total += limit * reduceBy.amount
            }
        } else if (reduceBy.kind === "targetCost") {
            if (action.type === "exhaust") {
                const filter = action.filter as ResolvedTargetFilter | undefined
                const candidates = board.players[oppPid].field.spirits
                    .filter((s) => !s.isRested && !isTrashWaiting(s) && (filter === undefined || matchesTarget(board, pid, s, filter)))
                    .map((s) => instBaseCost(s))
                    .sort((a, b) => b - a)
                const limit = typeof action.count === "number" ? action.count : 1
                const sumCost = candidates.slice(0, limit).reduce((acc, c) => acc + c, 0)
                total += sumCost * reduceBy.perCost
            }
        }
    }
    return total
}
