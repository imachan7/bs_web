// 手札のカードを使用するときの使用税（effectTax on:"handCard", blocksUse:true。FP18-12・PB18-U06）。
// 画面（handUsageOptions）とサーバー（召喚・配置・マジック・【アクセル】・【チェンジ】・《煌臨》・手札効果）が同じ関数を通る。
// 手札が相手の効果を受けないなら掛からない（Q18395）
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import type { EffectAction, PlayerId } from "../../server/src/type"
import { checkAuraCondition } from "./bp"
import { entryActive } from "./effectStop"
import { handImmuneFor } from "./handImmunity"
import { hostsForWhileCombined } from "./imajin"
import { currentLevel, effectSources } from "./level"
import { isAttacking } from "./battleSides"
import { soulCoreToTrashBlocked } from "./constraints"
import { normalReserveOf } from "./coreGate"

function reserveTrashCoreCount(cost: EffectAction): number {
    if (
        cost.type === "removeCores" &&
        cost.from?.length === 1 &&
        cost.from[0] === "reserve" &&
        cost.to === "trash" &&
        typeof cost.count === "number"
    ) {
        return cost.count
    }
    return 0
}

export function handCardUseTax(board: Board, pid: PlayerId): { total: number; sources: string[] } {
    const opp: PlayerId = pid === "p1" ? "p2" : "p1"
    let total = 0
    const sources: string[] = []
    for (const source of effectSources(board, opp)) {
        const c = card(source.cardId)
        const level = currentLevel(source).level
        for (const e of c.effects) {
            if (e.kind !== "effectTax" || e.on !== "handCard" || e.blocksUse !== true) continue
            if (!entryActive(board, opp, source, e, level)) continue
            if (e.phaseTurn) {
                if (board.phase !== e.phaseTurn.phase) continue
                if (e.phaseTurn.turn === "own" && opp !== board.turnPlayer) continue
                if (e.phaseTurn.turn === "opponent" && opp === board.turnPlayer) continue
            }
            if (e.heading === "attack") {
                const battleTargets =
                    source.braveCombined === true
                        ? hostsForWhileCombined(board.players[opp], source, e.whileCombined)
                        : [source]
                if (!battleTargets.some((t) => isAttacking(board, t.instanceId))) continue
            }
            if (e.condition && !checkAuraCondition(board, opp, e.condition, source, c.type)) continue
            // Q18395：手札が相手の効果を受けないなら、手札のカードを使用するときの課税は受けない
            if (handImmuneFor(board, pid, c.type)) continue
            let taxCost = e.cost
            if (e.whileKourinCost !== undefined) {
                const hosts =
                    source.braveCombined === true
                        ? hostsForWhileCombined(board.players[opp], source, e.whileCombined)
                        : [source]
                if (hosts.some((h) => (h.kourinOrigins?.length ?? 0) > 0)) {
                    taxCost = e.whileKourinCost
                }
            }
            const cores = reserveTrashCoreCount(taxCost)
            if (cores <= 0) continue
            noteCoverage(e, "effectTax")
            total += cores
            if (!sources.includes(c.name)) sources.push(c.name)
        }
    }
    return { total, sources }
}

// 画面（handUsageOptions）とサーバーが共用する判定。reserveUsed はカード自身の使用コスト・維持コア等でリザーブから使う個数
export function handCardUseTaxDenial(board: Board, pid: PlayerId, reserveUsed = 0): string | null {
    const { total, sources } = handCardUseTax(board, pid)
    if (total <= 0) return null
    const payableReserve = soulCoreToTrashBlocked(board, pid) ? normalReserveOf(board.players[pid]) : board.players[pid].reserve
    if (payableReserve - reserveUsed < total) {
        return `${sources[0] ?? "効果"}の効果により、リザーブのコアが足りないため手札のカードを使用できません`
    }
    return null
}
