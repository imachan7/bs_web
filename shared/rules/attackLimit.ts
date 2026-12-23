// 「ターンに1回しかアタックできない」「お互いの合計で◯回まで」など、アタックの回数の制限
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { currentLevel, effectSources, instAllCosts } from "./level"
import { entryActive } from "./effectStop"
import { instanceSymbolCount } from "./symbols"

// 器AQ：globalConstraint "attackOncePerTurnBySymbolCount"（BS13-068遥かなる衛星砲）。
// instのシンボル数と一致する制約が両陣営どちらかのfieldにあり、かつinstが既にこのターンアタック済みなら true
// （RuleValidator.validateAttackが2回目以降のアタック宣言を拒否する）
export function attackOncePerTurnLimitApplies(board: Board, inst: CardInstance): boolean {
    if (!inst.attackedThisTurn) return false
    const count = instanceSymbolCount(inst)
    const instKind = card(inst.cardId).type === "ultimate" ? "ultimate" : "spirit"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "attackOncePerTurnBySymbolCount") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                const c = effect.constraint
                if (!c.kinds.includes(instKind)) continue
                if (c.compare === "exact" ? count === c.symbolCount : count >= c.symbolCount) return true
            }
        }
    }
    return false
}

// attackOncePerTurnLimitAppliesのコスト版（BS14-088青玉の巨大迷宮）。
// instのコストがmaxCost以下の制約が両陣営どちらかのfieldにあり、かつinstが既にこのターンアタック済みならtrue
export function attackOncePerTurnByCostLimitApplies(board: Board, inst: CardInstance): boolean {
    if (!inst.attackedThisTurn) return false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const constraint = effect.constraint
                if (constraint.type !== "attackOncePerTurnByCost") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (instAllCosts(inst).some((cost) => cost <= constraint.maxCost)) return true
            }
        }
    }
    return false
}

// attackOncePerTurnByCostLimitApplies の「合計」版（26RBS02-085）。attackerPid のコストがmaxCost以下のスピリットが
// すでにこのターンにアタックしていれば、同じ区分のスピリットはもうアタックできない。
// 制約の発生源は両陣営どちらでもよく、条件（自分のネクサスすべてが系統〜）は発生源の持ち主で判定する
export function attackTotalOncePerTurnLimitApplies(board: Board, attackerPid: PlayerId, inst: CardInstance): boolean {
    const used = board.players[attackerPid].minAttackCostThisTurn
    if (used === undefined) return false
    const costs = instAllCosts(inst)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "attackOncePerTurnTotalByCost") continue
                const maxCost = effect.constraint.maxCost
                if (!entryActive(board, pid, source, effect, level)) continue
                if (used <= maxCost && costs.some((c) => c <= maxCost)) return true
            }
        }
    }
    return false
}

// attackTotalOncePerTurnLimitApplies のシンボル数版（EX13-04）。シンボル minSymbols 以上のスピリットがすでにアタックしていれば、同じ区分のスピリットはもうアタックできない
export function attackTotalBySymbolLimitApplies(board: Board, attackerPid: PlayerId, inst: CardInstance): boolean {
    const used = board.players[attackerPid].maxAttackSymbolsThisTurn
    if (used === undefined) return false
    const count = instanceSymbolCount(inst)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "attackOncePerTurnTotalBySymbolCount") continue
                const min = effect.constraint.minSymbols
                if (!entryActive(board, pid, source, effect, level)) continue
                if (used >= min && count >= min) return true
            }
        }
    }
    return false
}
