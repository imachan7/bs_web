// F5253-2（BS52-008-3・Q8178・Q8179）：自分のスピリットの「ネクサス破壊効果」の対象に、
// 条件に合う創界神ネクサスも加える継続効果（kind:"nexusDestroyGrandwalkerGrant"）の読み口
import type { CardInstance, CardType, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { noteCoverage } from "../coverage"
import { card } from "../cardDb"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { matchesFamilyFilter } from "./keywordState"
import { matchesTarget } from "./targetFilter"

export function nexusDestroyAllowedGrandwalkers(
    board: Board,
    ownerPid: PlayerId,
    source: { type?: CardType | undefined; inst: CardInstance | null },
    targetPid: PlayerId,
): CardInstance[] {
    if (source.inst === null) return []
    const srcType = source.type ?? card(source.inst.cardId).type
    if (srcType !== "spirit") return []
    const gws = board.players[targetPid].field.grandwalkers
    if (gws.length === 0) return []

    const allowedIds = new Set<string>()
    for (const grantInst of effectSources(board, ownerPid)) {
        const level = currentLevel(grantInst).level
        for (const effect of card(grantInst.cardId).effects) {
            if (effect.kind !== "nexusDestroyGrandwalkerGrant") continue
            if (!entryActive(board, ownerPid, grantInst, effect, level)) continue
            if (!matchesTarget(board, ownerPid, source.inst, effect.sourceFilter, grantInst.instanceId)) continue
            noteCoverage(effect, "nexusDestroyGrandwalkerGrant")
            for (const gw of gws) {
                if (matchesFamilyFilter(board, targetPid, gw, effect.grandwalkerFilter.familyExclude)) continue
                allowedIds.add(gw.instanceId)
            }
        }
    }
    if (allowedIds.size === 0) return []
    return gws.filter((gw) => allowedIds.has(gw.instanceId))
}
