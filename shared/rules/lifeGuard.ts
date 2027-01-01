// ライフを減らす処理への制限 lifeGuard（server/src/types/lifeGuard.ts）の判定。
// 出口は constraints.ts の lifeLossAllowed（原因を問わない）と lifeDamageLimit（アタック）の2つで、どちらもここで集めた結果を畳む
import { noteCoverage } from "../coverage"

import type { CardInstance, EffectDef, LifeGuardDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { entryActive } from "./effectStop"
import { instKind, currentLevel, effectSources } from "./level"
import { checkAuraCondition } from "./bp"
import { matchesTarget } from "./targetFilter"
import { timedPlayerRules } from "./constraints"
import { effectSourceTypeMatches } from "./resistance"
import type { LifeLossQuery } from "./constraints"

// 場にいる発生源の lifeGuard で、pid のライフを守る側に立つもの＋pid に積まれた期間つきの lifeGuard
function guardsProtecting(board: Board, pid: PlayerId): { guard: LifeGuardDef; effect?: Extract<EffectDef, { kind: "globalConstraint" }> }[] {
    const found: { guard: LifeGuardDef; effect?: Extract<EffectDef, { kind: "globalConstraint" }> }[] = []
    for (const owner of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, owner)) {
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "lifeGuard") continue
                const guard = effect.constraint
                if (guard.side === "own" && owner !== pid) continue
                if (guard.side === "opponent" && owner === pid) continue
                if (!entryActive(board, owner, source, effect, currentLevel(source).level)) continue
                if (effect.whileOwnBurstSet === true && !board.players[owner].burstSet) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && owner !== board.turnPlayer) continue
                if (effect.turn === "opponent" && owner === board.turnPlayer) continue
                found.push({ guard, effect })
            }
        }
    }
    for (const rule of timedPlayerRules(board, pid)) if (rule.type === "lifeGuard") found.push({ guard: rule })
    return found
}

// 絞り込みがその種別を含むか（anyOf の中も見る。TargetFilter と ResolvedTargetFilter の両形を受けるための最小の形）
type KindsShape = { kinds?: ("spirit" | "ultimate")[]; anyOf?: KindsShape[] }
function filterIncludesKind(filter: KindsShape, kind: "spirit" | "ultimate"): boolean {
    if (filter.kinds?.includes(kind)) return true
    return filter.anyOf?.some((f) => filterIncludesKind(f, kind)) ?? false
}

// per:"spirit" の数え方で「1体」とみなす個体。スピリットは常に対象。
// アルティメットは、その lifeGuard の source がアルティメットを含むときだけ対象にする（F12②。
// 「スピリット/アルティメット1体から」のカードだけがアルティメットも個体ごとに数える＝Q5153。
// source の無い既存のカードは従来どおりスピリットだけ）
function guardIndividual(g: LifeGuardDef, sourceInstance: CardInstance | undefined): CardInstance | undefined {
    if (!sourceInstance) return undefined
    const type = card(sourceInstance.cardId).type
    if (type === "spirit") return sourceInstance
    if (type === "nexus" && g.per === "spiritOrNexus") return sourceInstance
    if (type === "ultimate" && g.source !== undefined && filterIncludesKind(g.source, "ultimate")) return sourceInstance
    return undefined
}

function appliesTo(board: Board, g: LifeGuardDef, q: LifeLossQuery): boolean {
    if (g.from === "attack" && q.cause !== "attack") return false
    if (g.from === "effect" && q.cause !== "effect") return false
    if (g.byOpponentOnly && q.actorPid === q.pid) return false
    if (g.effectSource?.sourceTypes && !effectSourceTypeMatches(g.effectSource.sourceTypes, q.sourceType, q.extraSourceTypes)) return false
    if ((g.per === "spirit" || g.per === "spiritOrNexus") && !guardIndividual(g, q.sourceInstance)) return false
    // spiritPerAttack：バトル中だけ。減らすのがスピリット（アルティメットは対象外）でなければ当たらない
    if (g.per === "spiritPerAttack" && (!board.battle || !q.sourceInstance || instKind(q.sourceInstance) !== "spirit")) return false
    if (g.per === "sourceWhileActive" && !q.sourceInstance) return false
    // 持ち主の引き方：付与キーワード（keywordExclude）は持ち主基準で見るので、減らす側（actorPid）を渡す
    if (g.sourceSelf && q.sourceInstance?.instanceId !== g.sourceInstanceId) return false
    if (g.sourceGrandwalker && !(q.sourceInstance && card(q.sourceInstance.cardId).nexusKind === "grandwalker")) return false
    if (g.source && !(q.sourceInstance && matchesTarget(board, q.actorPid, q.sourceInstance, g.source))) return false
    return true
}

// この減少に当たる lifeGuard を集める。アタックでは sourceInstance がアタッカー
export function lifeGuardsApplying(board: Board, q: LifeLossQuery): LifeGuardDef[] {
    return applyingEntries(board, q).map((e) => e.guard)
}

function applyingEntries(board: Board, q: LifeLossQuery): ReturnType<typeof guardsProtecting> {
    const hits: ReturnType<typeof guardsProtecting> = []
    for (const entry of guardsProtecting(board, q.pid)) {
        if (!appliesTo(board, entry.guard, q)) continue
        if (entry.effect) noteCoverage(entry.effect, "globalConstraint")
        hits.push(entry)
    }
    return hits
}

// 当たった lifeGuard 全部を畳んだ「減らせる量」の上限・下回れない値・相対減算量の合計
export function lifeGuardBounds(board: Board, q: LifeLossQuery): { max: number; floor: number; reduce: number } {
    let max = Number.POSITIVE_INFINITY
    let floor = 0
    let reduce = 0
    for (const { guard: g, effect } of applyingEntries(board, q)) {
        if (g.reduce !== undefined) {
            reduce += g.reduce
            continue
        }
        if (g.max !== undefined) {
            const dealt = g.total
                ? (g.used ?? 0)
                : g.per === "spirit" || g.per === "spiritOrNexus"
                  ? (guardIndividual(g, q.sourceInstance)?.lifeDealtThisTurn?.[q.pid] ?? 0)
                  : g.per === "spiritPerAttack"
                    ? (q.sourceInstance ? (board.battle?.lifeDealtByInstance?.[q.sourceInstance.instanceId]?.[q.pid] ?? 0) : 0)
                  : g.per === "sourceWhileActive" && effect
                    ? (q.sourceInstance?.lifeDealtGuardedThisTurn?.[effect.id]?.[q.pid] ?? 0)
                    : g.per === "turnTotal" && effect
                      ? (board.players[q.pid].lifeGuardTurnTotalUsed?.[effect.id] ?? 0)
                      : 0
            max = Math.min(max, Math.max(0, g.max - dealt))
        }
        if (g.floor !== undefined) floor = Math.max(floor, g.floor)
    }
    return { max, floor, reduce }
}

// 実際に減ったぶんを、記録してからの合計（total）の lifeGuard に足す（アタック・効果・コスト支払いすべて。recordLifeLoss から呼ぶ）。
// 足すのは期間つきの記録だけ（場のカードの lifeGuard はカードデータそのものなので書き換えない）
export function noteLifeGuardTotal(board: Board, q: LifeLossQuery, dealt: number): void {
    if (dealt <= 0) return
    for (const rule of timedPlayerRules(board, q.pid)) {
        if (rule.type === "lifeGuard" && rule.total && appliesTo(board, rule, q)) rule.used = (rule.used ?? 0) + dealt
    }
}

// per:"sourceWhileActive" の累計に足す。ライフが減る前の盤面でこの制限が効いていたかを見るので、呼び出し側が
// 先に board のライフを減らしてあるときは、減らす前の値に戻して判定する（ライフが3以下になる減少そのものは数えない。Q24180）
export function noteLifeGuardedDealt(board: Board, q: LifeLossQuery, dealt: number): void {
    if (dealt <= 0) return
    const player = board.players[q.pid]
    player.life += dealt
    try {
        for (const { guard, effect } of applyingEntries(board, q)) {
            if (!effect) continue
            if (guard.per === "sourceWhileActive" && q.sourceInstance) {
                const byEffect = (q.sourceInstance.lifeDealtGuardedThisTurn ??= {})
                const byPlayer = (byEffect[effect.id] ??= {})
                byPlayer[q.pid] = (byPlayer[q.pid] ?? 0) + dealt
            } else if (guard.per === "turnTotal") {
                const byEffect = (player.lifeGuardTurnTotalUsed ??= {})
                byEffect[effect.id] = (byEffect[effect.id] ?? 0) + dealt
            }
        }
    } finally {
        player.life -= dealt
    }
}
