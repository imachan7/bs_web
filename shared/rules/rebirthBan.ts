// F55A-11（BS55-014）：条件に合う転醒前ネクサスを裏返せない制約の判定。
// rebirth.ts（《転醒》）と flip.ts（裏返す効果）の2か所から呼ぶ。
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { globalConstraintWindowOpen } from "./constraints"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources, instColors } from "./level"
import { continuousEffectReaches } from "./resistance"
import { matchesTarget } from "./targetFilter"

export function isNexusFlipBlocked(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    const c = card(inst.cardId)
    if (c.face !== "front" || c.type !== "nexus") return false
    if (c.nexusKind === "creationStone") return false // 創界石ネクサスは「ネクサス」を対象にした効果を受けない（TENSEI_LATTER.md §1）
    for (const srcPid of ["p1", "p2"] as PlayerId[]) {
        for (const src of effectSources(board, srcPid)) {
            const srcLv = currentLevel(src).level
            for (const e of card(src.cardId).effects) {
                if (e.kind !== "globalConstraint" || e.constraint.type !== "cantRebirthNexus") continue
                if (!entryActive(board, srcPid, src, e, srcLv)) continue
                if (!globalConstraintWindowOpen(board, e, srcPid)) continue
                if (!matchesTarget(board, ownerPid, inst, e.constraint.filter)) continue
                if (
                    srcPid !== ownerPid &&
                    !continuousEffectReaches(board, ownerPid, inst, {
                        pid: srcPid,
                        type: card(src.cardId).type,
                        colors: instColors(src),
                        instanceId: src.instanceId,
                        cardId: src.cardId,
                    })
                ) {
                    continue
                }
                noteCoverage(e, "globalConstraint")
                return true
            }
        }
    }
    return false
}
