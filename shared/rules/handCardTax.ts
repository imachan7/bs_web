// 手札のカードを使用するときの使用税（effectTax on:"handCard", blocksUse:true。FP18-12・PB18-U06）。
// 画面（handUsageOptions）とサーバー（召喚・配置・マジック・【アクセル】・【チェンジ】・《煌臨》・手札効果）が同じ関数を通る。
// 手札が相手の効果を受けないなら掛からない（Q18395）
import { instIsKourin } from "./kourin"
import type { UseFrom } from "../../server/src/types/useFrom"
import { reservePayableToTrash } from "./soulCoreTrashBlock"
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
import { costPayPlan } from "./coreGate"
import { soulCoreToTrashBlocked } from "./constraints"
import { tegamotoImmuneFor } from "./tegamotoImmunity"

// 手札・手元のカードの使用税を掛けるときの使い方の種別。呼び出し元が必ず明示する（省略不可）
// spiritEffect＝手札・手元のスピリットカードの効果の発揮（BS50-072 の zoneSpiritEffectTax の対象）
// normal＝通常の召喚・配置・マジック使用・スピリット以外のカードの使用
export type HandCardTaxUsage = "normal" | "spiritEffect"

// G50-22（BS50-072：Q7971・Q7972）：プレイヤー対象の期間つきスピリットカード効果税。重複しない（最大値1回分）
export function zoneSpiritEffectTaxFor(board: Board, pid: PlayerId): { cost: number; sources: string[] } {
    let cost = 0
    const sources: string[] = []
    for (const r of board.timedEffects) {
        if (r.target.kind !== "player" || r.target.pid !== pid) continue
        for (const c of r.content) {
            if (c.type !== "zoneSpiritEffectTax" || c.cost <= 0) continue
            if (c.cost > cost) cost = c.cost
            const name = r.sourceCardId !== undefined ? card(r.sourceCardId).name : "効果"
            if (!sources.includes(name)) sources.push(name)
        }
    }
    return { cost, sources }
}

// 使うカードが今ある場所。手札は handImmuneFor（手札が効果を受けないか）、手元は alsoTegamoto の税だけと tegamotoImmuneFor で見る
export type { UseFrom }
export const FROM_HAND: UseFrom = { zone: "hand" }
// 手元（表向き・裏向き）から使うカードの場所。裏向きは中身が分からないので cardId を持たない
export function tegamotoUseFrom(faceDown: boolean, cardId: string): UseFrom {
    return faceDown ? { zone: "tegamotoFaceDown" } : { zone: "tegamoto", cardId }
}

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

export function handCardUseTax(
    board: Board,
    pid: PlayerId,
    from: UseFrom,
    usage: HandCardTaxUsage,
): { total: number; costTotal: number; sources: string[]; costSources: string[] } {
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
            if (from.zone === "hand") {
                // Q18395：手札が相手の効果を受けないなら、手札のカードを使用するときの課税は受けない
                if (handImmuneFor(board, pid, c.type)) continue
            } else {
                if (e.alsoTegamoto !== true) continue
                const faceDown = from.zone === "tegamotoFaceDown"
                const query = faceDown ? { kind: "card" as const, faceDown: true as const } : { kind: "card" as const, cardId: from.cardId ?? "", faceDown: false as const }
                if (tegamotoImmuneFor(board, pid, opp, query)) continue
            }
            let taxCost = e.cost
            if (e.whileKourinCost !== undefined) {
                const hosts =
                    source.braveCombined === true
                        ? hostsForWhileCombined(board.players[opp], source, e.whileCombined)
                        : [source]
                if (hosts.some(instIsKourin)) {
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
    const zoneTax = usage === "spiritEffect" ? zoneSpiritEffectTaxFor(board, pid) : { cost: 0, sources: [] }
    return { total, costTotal: zoneTax.cost, sources, costSources: zoneTax.sources }
}

// 画面（handUsageOptions）とサーバーが共用する判定。
// reserveUsed はカード自身の使用コスト・維持コア等でリザーブから使う個数、cardCoreNeed はカード自身の使用で払う総コア数
export function handCardUseTaxDenial(
    board: Board,
    pid: PlayerId,
    reserveUsed: number,
    from: UseFrom,
    usage: HandCardTaxUsage,
    cardCoreNeed: number,
): string | null {
    const { total, costTotal, sources, costSources } = handCardUseTax(board, pid, from, usage)
    if (total > 0) {
        const payableReserve = reservePayableToTrash(board, pid)
        if (payableReserve - reserveUsed < total) {
            return `${sources[0] ?? "効果"}の効果により、リザーブのコアが足りないため手札のカードを使用できません`
        }
    }
    if (costTotal > 0) {
        if (costPayPlan(board, pid, cardCoreNeed + costTotal, undefined, false) === null) {
            return `${costSources[0] ?? "効果"}の効果により、コストが足りないためスピリットカードの効果を発揮できません`
        }
    }
    return null
}
