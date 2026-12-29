// 手元への相手効果耐性と「相手の効果で数えられない」（F49-3・F48-4：BS49-004・BS49-018・BS48-086）。
// 表向きカードの自己耐性（cardSelfImmunity zones:["tegamoto"]）と場の globalConstraint:"tegamotoImmuneForPid" を
// この1関数にまとめ、破棄・除外・手札/デッキ戻し・使用禁止・召喚禁止・枚数参照の全入口から呼ぶ。
import { noteCoverage } from "../coverage"
import type { PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { currentLevel, effectSources } from "./level"
import { entryActive } from "./effectStop"
import { cardSelfImmuneInZone } from "./cardSelfImmunity"
import { matchesPick } from "./cardPick"

export type TegamotoImmunityQuery =
    | { kind: "card"; cardId: string; faceDown: false }
    | { kind: "card"; faceDown: true }
    | { kind: "count" }

const checkingTegamotoImmunePids = new Set<PlayerId>()

export function tegamotoImmuneFor(
    board: Board,
    holderPid: PlayerId,
    effectOwnerPid: PlayerId,
    query: TegamotoImmunityQuery,
): boolean {
    if (query.kind === "card" && !query.faceDown) {
        if (cardSelfImmuneInZone(board, holderPid, query.cardId, "tegamoto", effectOwnerPid)) return true
    }
    if (effectOwnerPid === holderPid) return false
    if (checkingTegamotoImmunePids.has(holderPid)) return false
    checkingTegamotoImmunePids.add(holderPid)
    try {
        for (const source of effectSources(board, holderPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const c = effect.constraint
                if (c.type !== "tegamotoImmuneForPid") continue
                if (!entryActive(board, holderPid, source, effect, level)) continue
                if (query.kind === "count") {
                    if (!c.uncountableByOpponent) continue
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
                if (c.scope === "all") {
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
                if (c.scope === "faceDown") {
                    if (!query.faceDown) continue
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
                if (c.scope === "faceUpPick") {
                    if (query.faceDown) continue
                    if (!matchesPick(query.cardId, c.pick, undefined, source.cardId, board, holderPid)) continue
                    noteCoverage(effect, "globalConstraint")
                    return true
                }
                const _exhaustive: never = c
                throw new Error(`tegamotoImmuneFor: 想定外の scope: ${JSON.stringify(_exhaustive)}`)
            }
        }
        return false
    } finally {
        checkingTegamotoImmunePids.delete(holderPid)
    }
}

// 発生源の持ち主の手元全体が相手の効果を受けない（scope:"all"）状態か。
// BS49-064-1（Q7828・Q7829）の手札全体耐性と対称に、手元全体が対象外になるかの判定に使う
export function tegamotoAllImmuneFor(board: Board, holderPid: PlayerId, effectOwnerPid: PlayerId): boolean {
    if (effectOwnerPid === holderPid) return false
    if (checkingTegamotoImmunePids.has(holderPid)) return false
    checkingTegamotoImmunePids.add(holderPid)
    try {
        for (const source of effectSources(board, holderPid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const c = effect.constraint
                if (c.type !== "tegamotoImmuneForPid" || c.scope !== "all") continue
                if (!entryActive(board, holderPid, source, effect, level)) continue
                noteCoverage(effect, "globalConstraint")
                return true
            }
        }
        return false
    } finally {
        checkingTegamotoImmunePids.delete(holderPid)
    }
}
