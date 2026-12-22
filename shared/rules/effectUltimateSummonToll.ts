// globalConstraint "effectUltimateSummonToll"（N7・BS39-045 持国天将シュトラ）：
// お互い、効果でアルティメットカードを召喚するとき、コスト maxCost 以下の持ち主のアルティメット1体を
// デッキの下に戻さなければ召喚できない（通常召喚は止めない）。候補が無ければ summonDenial が止める。
import type { CardData, CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card as cardDataOf } from "../cardDb"
import { noteCoverage } from "../coverage"
import { bounceDenial } from "./bounceGate"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { instMatchesCostFilter } from "./targetFilter"
import { isWaiting } from "./waiting"

export interface EffectUltimateSummonTollRequirement {
    maxCost: number
    sourceName: string
}

// 両陣営の場から、今有効な effectUltimateSummonToll を maxCost 昇順で集める
export function effectUltimateSummonTollRequirements(board: Board): EffectUltimateSummonTollRequirement[] {
    const out: EffectUltimateSummonTollRequirement[] = []
    for (const ownerPid of ["p1", "p2"] as const) {
        for (const source of effectSources(board, ownerPid)) {
            const level = currentLevel(source).level
            const srcCard = cardDataOf(source.cardId)
            for (const effect of srcCard.effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "effectUltimateSummonToll") continue
                if (!entryActive(board, ownerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && board.turnPlayer !== ownerPid) continue
                if (effect.turn === "opponent" && board.turnPlayer === ownerPid) continue
                noteCoverage(effect, "globalConstraint")
                out.push({ maxCost: effect.constraint.maxCost, sourceName: srcCard.name })
            }
        }
    }
    return out.sort((a, b) => a.maxCost - b.maxCost)
}

// 召喚する側（pid）の場にいる、コスト maxCost 以下でデッキの下に戻せるアルティメット候補
export function effectUltimateSummonTollCandidates(
    board: Board,
    pid: PlayerId,
    maxCost: number,
    excludeIds?: ReadonlySet<string>,
): CardInstance[] {
    return board.players[pid].field.ultimates.filter(
        (u) =>
            !isWaiting(u) &&
            (excludeIds === undefined || !excludeIds.has(u.instanceId)) &&
            instMatchesCostFilter(u, { max: maxCost }) &&
            bounceDenial(board, pid, u, "deckBottom", true) === null,
    )
}

// 効果によるアルティメット召喚に必要なアルティメット戻しを満たせるか（summonDenial が呼ぶ）
export function effectUltimateSummonTollDenial(board: Board, pid: PlayerId, cardData: CardData): string | null {
    if (cardData.type !== "ultimate") return null
    const reqs = effectUltimateSummonTollRequirements(board)
    if (reqs.length === 0) return null
    const used = new Set<string>()
    for (const req of reqs) {
        const cand = effectUltimateSummonTollCandidates(board, pid, req.maxCost, used)[0]
        if (cand === undefined) {
            return `効果により、コスト${req.maxCost}以下の自分のアルティメットをデッキの下に戻さなければ召喚できません`
        }
        used.add(cand.instanceId)
    }
    return null
}
