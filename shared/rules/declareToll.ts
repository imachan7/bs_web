// アタック・ブロックを宣言するために置くコア（リザーブ・その個体自身・ボイド行き）の数え方
import { noteCoverage } from "../coverage"
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { instKind, instColors, currentLevel, effectSources, instAllCosts } from "./level"
import { entryActive } from "./effectStop"
import { continuousEffectReaches } from "./resistance"
import { checkAuraCondition } from "./bp"
import { handSizeOf } from "./symbols"
import { matchesTarget } from "./targetFilter"
import { isTenshin } from "./tenshin"

// 器BM：globalConstraint "attackRequiresCoreToll"（両陣営）：コストがmaxCost以下のスピリットが
// アタックするとき、持ち主のリザーブのコア1個を持ち主のトラッシュに置かなければアタックできない。
// instCantAttackByCostと同じ両陣営走査だが、こちらは「不可」でなく「要求」を返す判定なので専用関数にする
// （BS13-043鳥人イカロッシュ）
export function instAttackRequiresCoreToll(board: Board, attackerPid: PlayerId, inst: CardInstance, coInsts?: readonly CardInstance[]): number {
    const targets = coInsts && coInsts.length > 0 ? [inst, ...coInsts] : [inst]
    const counted = new Set<string>()
    let total = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const constraint = effect.constraint
                if (constraint.type !== "attackRequiresCoreToll") continue
                if (constraint.from === "self") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                // side:"opponent"指定時は発生源の持ち主(pid)から見た相手のアタックだけ
                if (constraint.side === "opponent" && attackerPid === pid) continue
                // phase/turn指定時は発生源の持ち主(pid)基準（attackPayTollCountと同じ読み）
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === pid)) continue
                const maxCost = constraint.maxCost
                const matches = targets.some(
                    (t) =>
                        (maxCost === undefined || instAllCosts(t).some((cost) => cost <= maxCost)) &&
                        (constraint.filter === undefined || matchesTarget(board, attackerPid, t, constraint.filter, source.instanceId)),
                )
                if (!matches) continue
                if (constraint.noStack) { const k = `${pid}:${card(source.cardId).name}`; if (counted.has(k)) continue; counted.add(k) }
                // 重複する（Q22609・Q24150・Q16650・Q3300）。noStack:true のときは同じカード名で1回のみ（WSB-12・BS49-085）。2体同時アタックは効果1つにつき1回（Q23003）
                noteCoverage(effect, "globalConstraint")
                total += constraint.count ?? 1
            }
        }
    }
    return total
}

// アタック／ブロックの宣言で、その個体自身のコアをトラッシュに置く個数（attackRequiresCoreToll from:"self"・blockRequiresSelfCoreToll）。
// 効果ごとに数える（Q4928）。既定は【装甲】などで効果が届かない個体は0（Q4927）。
// blockIfImmune:true のときは効果を受けない個体はコアを置けないため宣言不可（blocked:true、BSC22-105・Q23613）
function selfCoreTollCheck(board: Board, actorPid: PlayerId, inst: CardInstance, act: "attack" | "block"): { count: number; voidCount: number; blocked: boolean } {
    let count = 0
    let voidCount = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const c = effect.constraint
                if (c.type !== "attackRequiresCoreToll" && c.type !== "blockRequiresSelfCoreToll") continue
                if (act === "attack" ? c.type !== "attackRequiresCoreToll" || c.from !== "self" : c.type !== "blockRequiresSelfCoreToll") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (c.side === "opponent" && actorPid === pid) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === pid)) continue
                if (c.filter !== undefined && !matchesTarget(board, actorPid, inst, c.filter, source.instanceId)) continue
                // Q28727：【転神】中の創界神ネクサスはスピリット対象のコア移動を受けないため、トラッシュへ置けず宣言不可
                if (isTenshin(inst)) {
                    noteCoverage(effect, "globalConstraint")
                    return { count: 0, voidCount: 0, blocked: true }
                }
                const reaches = continuousEffectReaches(board, actorPid, inst, { pid, type: card(source.cardId).type, colors: instColors(source), instanceId: source.instanceId, cardId: source.cardId })
                if (!reaches) {
                    if (c.type === "attackRequiresCoreToll" && c.blockIfImmune === true) {
                        noteCoverage(effect, "globalConstraint")
                        return { count: 0, voidCount: 0, blocked: true }
                    }
                    continue
                }
                noteCoverage(effect, "globalConstraint")
                const n = c.count ?? 1
                if (c.nonSoulToVoidWhen !== undefined && board.players[pid].trashCards.some((cid) => card(cid).name === c.nonSoulToVoidWhen!.ownTrashHasName)) {
                    voidCount += n
                } else {
                    count += n
                }
            }
        }
    }
    // C16B-17（CB16-075）：期間つきプレイヤールール attackOrBlockRequiresSelfCoreToll（Q26358・Q26359）
    const kind = instKind(inst) === "ultimate" ? "ultimate" : "spirit"
    for (const r of board.timedEffects) {
        if (r.target.kind !== "player" || r.target.pid !== actorPid) continue
        for (const c of r.content) {
            if (c.type !== "playerRule" || c.rule.type !== "attackOrBlockRequiresSelfCoreToll") continue
            if (c.rule.kinds !== undefined && !c.rule.kinds.includes(kind)) continue
            if (isTenshin(inst)) {
                return { count: 0, voidCount: 0, blocked: true }
            }
            const reaches = continuousEffectReaches(board, actorPid, inst, {
                pid: r.ownerPid,
                type: r.sourceType,
                colors: r.sourceColors,
                instanceId: r.sourceInstanceId,
                cardId: r.sourceCardId,
            })
            if (!reaches) {
                if (c.rule.blockIfImmune === true) return { count: 0, voidCount: 0, blocked: true }
                continue
            }
            const n = c.rule.count ?? 1
            if (c.rule.forbidIfVanish === true && inst.cores - (count + voidCount + n) <= 0) {
                return { count: 0, voidCount: 0, blocked: true }
            }
            count += n
        }
    }
    return { count, voidCount, blocked: false }
}
export const attackSelfCoreTollCheck = (board: Board, attackerPid: PlayerId, inst: CardInstance): { count: number; voidCount: number; blocked: boolean } => selfCoreTollCheck(board, attackerPid, inst, "attack")
export const blockSelfCoreTollCheck = (board: Board, blockerPid: PlayerId, inst: CardInstance): { count: number; voidCount: number; blocked: boolean } => selfCoreTollCheck(board, blockerPid, inst, "block")
export const attackSelfCoreToll = (board: Board, attackerPid: PlayerId, inst: CardInstance): number => {
    const r = selfCoreTollCheck(board, attackerPid, inst, "attack")
    return r.count + r.voidCount
}
export const blockSelfCoreToll = (board: Board, blockerPid: PlayerId, inst: CardInstance): number => {
    const r = selfCoreTollCheck(board, blockerPid, inst, "block")
    return r.count + r.voidCount
}

// 期間つきプレイヤールール attackBlockSelfCoreToVoidToll。
// プレイヤーと個体の両方を対象にし、効果を受けない個体はコアをボイドに置けないため宣言不可（Q25451）
export function selfCoreToVoidToll(board: Board, actorPid: PlayerId, inst: CardInstance): { count: number; blocked: boolean } {
    const kind = instKind(inst) === "ultimate" ? "ultimate" : "spirit"
    let count = 0
    for (const r of board.timedEffects) {
        if (r.target.kind !== "player" || r.target.pid !== actorPid) continue
        for (const c of r.content) {
            if (c.type !== "playerRule" || c.rule.type !== "attackBlockSelfCoreToVoidToll") continue
            if (c.activeWhile !== undefined && ("handAtLeast" in c.activeWhile ? handSizeOf(board.players[actorPid]) < c.activeWhile.handAtLeast : !checkAuraCondition(board, r.ownerPid, c.activeWhile.condition))) continue
            if (c.rule.kinds !== undefined && !c.rule.kinds.includes(kind)) continue
            // Q28727：【転神】中の創界神ネクサスはコアをボイドに置けないため宣言不可
            if (isTenshin(inst)) return { count: 0, blocked: true }
            const reaches = continuousEffectReaches(board, actorPid, inst, {
                pid: r.ownerPid,
                type: r.sourceType,
                colors: r.sourceColors,
                instanceId: r.sourceInstanceId,
                cardId: r.sourceCardId,
            })
            if (!reaches) return { count: 0, blocked: true }
            count += c.rule.count ?? 1
        }
    }
    return { count, blocked: false }
}

// attackPayToll（26RSD06-011）：発生源の持ち主から見た相手のスピリットが、アタックのためにリザーブからトラッシュへ置くコア数。
// 〔重複不可〕は同じカード名の発生源を1回分に数える
export function attackPayTollCount(board: Board, attackerPid: PlayerId, inst: CardInstance, coInsts?: readonly CardInstance[]): number {
    const sourcePid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    const levels = coInsts && coInsts.length > 0 ? [currentLevel(inst).level, ...coInsts.map((c) => currentLevel(c).level)] : [currentLevel(inst).level]
    const counted = new Set<string>()
    let total = 0
    for (const source of effectSources(board, sourcePid)) {
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "attackPayToll") continue
            if (!entryActive(board, sourcePid, source, effect, sourceLevel)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "opponent" && board.turnPlayer === sourcePid) continue
            if (effect.turn === "own" && board.turnPlayer !== sourcePid) continue
            if (!levels.includes(effect.constraint.attackerLevel)) continue
            if (effect.constraint.noStack) {
                const key = card(source.cardId).name
                if (counted.has(key)) continue
                counted.add(key)
            }
            total += effect.constraint.count
        }
    }
    return total
}

// アタックの宣言でリザーブからトラッシュへ置くコアの合計（attackRequiresCoreToll の1個と attackPayToll）
export function attackTollTotal(board: Board, attackerPid: PlayerId, inst: CardInstance, coInsts?: readonly CardInstance[]): number {
    return instAttackRequiresCoreToll(board, attackerPid, inst, coInsts) + attackPayTollCount(board, attackerPid, inst, coInsts)
}
