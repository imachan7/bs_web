// 手札に入る／手札を破棄する枚数の共有判定（#1529 PR2）。
import { nexusInstances } from "./grandwalker"
import type { CardInstance, CardType, Color, EffectDef, PlayerId } from "../../server/src/type"
import type { HandGainFrom } from "../../server/src/types/globalConstraint"
import type { Board, EffectSourceContext } from "../board"
import { handSizeOf } from "./symbols"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { hasGlobalConstraint, opponentCantReturnFromTrashToHand, ownCantReturnFromTrashToHand, timedPlayerRules, trashFrozen } from "./constraints"
import { entryActive } from "./effectStop"
import { isOnlyColor, currentLevel, effectSources } from "./level"
import { cardHasFamily } from "./keywordState"
import { effectSourceTypeMatches } from "./resistance"

export type { HandGainFrom }

// F44-11（BS44-030 Lv2-3）：pid の手札枚数上限（相手側の opponentHandLimit の最小値）。手札増加禁止と超過破棄の両方がここを読む
export function opponentHandLimitFor(
    board: Board,
    pid: PlayerId,
): { max: number; sourcePid: PlayerId; source: CardInstance; effect: Extract<EffectDef, { kind: "globalConstraint" }> } | null {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    let best: { max: number; sourcePid: PlayerId; source: CardInstance; effect: Extract<EffectDef, { kind: "globalConstraint" }> } | null = null
    hasGlobalConstraint(board, "opponentHandLimit", (effect, sourcePid, source) => {
        if (sourcePid !== oppPid || effect.constraint.type !== "opponentHandLimit") return false
        if (effect.phase !== undefined && board.phase !== effect.phase) return false
        if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === oppPid)) return false
        if (best === null || effect.constraint.max < best.max) {
            best = { max: effect.constraint.max, sourcePid: oppPid, source, effect }
        }
        return false
    })
    return best
}

// F50-5（BS50-028 Lv1-2）：pid が効果で from から手札を増やすときの1回の上限（発生源の持ち主の相手に掛かる）。
// Q7926：プレイヤー対象の制約なので【重装甲】等の耐性を持つ相手スピリットの効果にも掛かる
export function handGainCapFor(
    board: Board,
    q: { pid: PlayerId; from: HandGainFrom; cause: "effect" | "rule"; srcType?: CardType | undefined; extraSourceTypes?: readonly CardType[] | undefined },
    effectSource?: EffectSourceContext,
): number | undefined {
    if (q.cause !== "effect") return undefined
    const oppPid: PlayerId = q.pid === "p1" ? "p2" : "p1"
    const srcType = q.srcType ?? effectSource?.type
    const extra = q.extraSourceTypes ?? (effectSource !== undefined && effectSource.type === srcType ? effectSource.extraSourceTypes : undefined)
    let cap: number | undefined
    hasGlobalConstraint(board, "handGainCap", (effect, sourcePid) => {
        const c = effect.constraint
        if (c.type !== "handGainCap") return false
        if (sourcePid !== oppPid) return false
        if (effect.phase !== undefined && board.phase !== effect.phase) return false
        if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === oppPid)) return false
        if (!c.from.includes(q.from)) return false
        if (!effectSourceTypeMatches(c.sourceTypes, srcType, extra)) return false
        noteCoverage(effect, "globalConstraint")
        cap = cap === undefined ? c.max : Math.min(cap, c.max)
        return false
    })
    return cap
}

// トラッシュから戻すときは、戻すカードによって止まるかが変わる（BS51-X09）ので cardId を必須にする。
// null は「置き場として戻せるか」だけを聞く（カードごとの禁止は、候補を選ぶ側が cardId を渡して絞る）
export type HandGainQuery = { pid: PlayerId; cause: "effect" | "rule"; actorPid?: PlayerId | undefined; srcColors?: Color[] | undefined; srcType?: CardType | undefined; extraSourceTypes?: readonly CardType[] | undefined }
    & ({ from: Exclude<HandGainFrom, "trash">; cardId?: never } | { from: "trash"; cardId: string | null })

export function handGainDenial(
    board: Board,
    q: HandGainQuery,
    effectSource?: EffectSourceContext,
): string | null {
    const oppPid: PlayerId = q.pid === "p1" ? "p2" : "p1"
    // C-18（BSC33-X03）：期間つき playerRule「手札を増やせない」。通常ドロー（cause:"rule"）も含めて止める。
    // 入れ替え（チェンジ等）はここを通らない＝手札が増えないので Q12302 どおりできる
    if (timedPlayerRules(board, q.pid).some((r) => r.type === "noHandGain")) return "手札を増やせない"
    const handLimit = opponentHandLimitFor(board, q.pid)
    if (handLimit !== null && handSizeOf(board.players[q.pid]) >= handLimit.max) {
        noteCoverage(handLimit.effect, "globalConstraint")
        return `手札を${handLimit.max + 1}枚以上にできない`
    }
    if (hasGlobalConstraint(board, "noHandGainWhileHandAtLeast", (effect, sourcePid) => {
        const c = effect.constraint
        if (c.type !== "noHandGainWhileHandAtLeast") return false
        if (sourcePid !== oppPid) return false
        return handSizeOf(board.players[q.pid]) >= c.handAtLeast && c.from.includes(q.from)
    })) return "手札を増やせない"
    if (q.cause === "effect") {
        const srcColors = q.srcColors ?? effectSource?.colors
        if (hasGlobalConstraint(board, "noHandGainByEffect", (effect) => {
            const c = effect.constraint
            if (c.type !== "noHandGainByEffect") return false
            if (c.from !== undefined && !c.from.includes(q.from)) return false
            const except = c.exceptSourceOnlyColor
            if (except !== undefined && srcColors !== undefined && isOnlyColor(srcColors, except)) return false
            return true
        })) return "効果によって手札が増やせない"
        if (handGainCapFor(board, q, effectSource) === 0) return "効果によって手札が増やせない"
    }
    if (q.cause !== "rule" && hasGlobalConstraint(board, "handGainOnlyInDrawStep")) return "ドローステップ以外で手札を増やせない"
    if (q.from === "trash" && (hasGlobalConstraint(board, "noTrashRecovery") || opponentCantReturnFromTrashToHand(board, q.pid))) {
        return "トラッシュからカードを手札に戻せない"
    }
    if (q.from === "trash" && q.cardId !== null && ownCantReturnFromTrashToHand(board, q.pid, q.cardId)) return "このカードはトラッシュから手札に戻せない"
    if (q.from === "trash" && q.cause === "effect" && trashFrozen(board)) return "トラッシュのカードは効果を受けない"
    if (q.from === "tegamoto" && q.cause === "effect") {
        const effectOwner = q.actorPid ?? effectSource?.pid
        if (
            effectOwner === q.pid &&
            hasGlobalConstraint(board, "opponentCantReturnOwnTegamotoToHand", (effect, sourcePid) => {
                if (sourcePid !== oppPid) return false
                if (effect.phase !== undefined && board.phase !== effect.phase) return false
                if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (board.turnPlayer === oppPid)) return false
                return true
            })
        ) {
            return "効果で手元のカードを手札に戻せない"
        }
    }
    return null
}

export function ownHandDiscardModFor(board: Board, owner: PlayerId, srcColors: Color[] | undefined, srcType: CardType | undefined, effectSource?: EffectSourceContext): number {
    let mod = 0
    for (const source of effectSources(board, owner)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "ownHandDiscardMod") continue
            if (!entryActive(board, owner, source, effect, level)) continue
            if (!srcColors?.includes(effect.color)) continue
            const extra = effectSource !== undefined && effectSource.type === srcType ? effectSource.extraSourceTypes : undefined
            if (!effectSourceTypeMatches(effect.sourceTypes, srcType, extra)) continue
            if (effect.sourceFamily !== undefined) {
                const req = ([] as string[]).concat(effect.sourceFamily)
                const ok =
                    effectSource?.families !== undefined
                        ? req.some((f) => effectSource.families!.includes(f))
                        : effectSource?.cardId !== undefined && cardHasFamily(board, owner, card(effectSource.cardId), effect.sourceFamily)
                if (!ok) continue
            }
            noteCoverage(effect, "ownHandDiscardMod")
            mod += effect.amount
        }
    }
    return mod
}
