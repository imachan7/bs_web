// 手札に入る／手札を破棄する枚数の共有判定（#1529 PR2）。
import { nexusInstances } from "./grandwalker"
import type { CardType, Color, PlayerId } from "../../server/src/type"
import type { HandGainFrom } from "../../server/src/types/globalConstraint"
import type { Board, EffectSourceContext } from "../board"
import { handSizeOf } from "./symbols"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { hasGlobalConstraint, opponentCantReturnFromTrashToHand, trashFrozen } from "./constraints"
import { entryActive } from "./effectStop"
import { battlers, currentLevel } from "./level"
import { effectSourceTypeMatches } from "./resistance"

export type { HandGainFrom }

export function handGainDenial(
    board: Board,
    q: { pid: PlayerId; from: HandGainFrom; cause: "effect" | "rule"; srcColors?: Color[] | undefined },
    effectSource?: EffectSourceContext,
): string | null {
    const oppPid: PlayerId = q.pid === "p1" ? "p2" : "p1"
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
            const except = c.exceptSourceColors
            if (except !== undefined && srcColors?.some((col) => except.includes(col))) return false
            return true
        })) return "効果によって手札が増やせない"
    }
    if (q.cause !== "rule" && hasGlobalConstraint(board, "handGainOnlyInDrawStep")) return "ドローステップ以外で手札を増やせない"
    if (q.from === "trash" && (hasGlobalConstraint(board, "noTrashRecovery") || opponentCantReturnFromTrashToHand(board, q.pid))) {
        return "トラッシュからカードを手札に戻せない"
    }
    if (q.from === "trash" && q.cause === "effect" && trashFrozen(board)) return "トラッシュのカードは効果を受けない"
    return null
}

export function ownHandDiscardModFor(board: Board, owner: PlayerId, srcColors: Color[] | undefined, srcType: CardType | undefined, effectSource?: EffectSourceContext): number {
    const player = board.players[owner]
    let mod = 0
    for (const source of [...battlers(player), ...nexusInstances(player)]) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "ownHandDiscardMod") continue
            if (!entryActive(board, owner, source, effect, level)) continue
            if (!srcColors?.includes(effect.color)) continue
            const extra = effectSource !== undefined && effectSource.type === srcType ? effectSource.extraSourceTypes : undefined
            if (!effectSourceTypeMatches(effect.sourceTypes, srcType, extra)) continue
            noteCoverage(effect, "ownHandDiscardMod")
            mod += effect.amount
        }
    }
    return mod
}
