// 継続効果による耐性貫通付与（WSB-9・BS49-082-1・BS49-083-2）。
// 疲労・重疲労・手札戻しの各ハンドラと対象候補判定がここを1か所で読む。
// 貫通が付いても対象の種類は広がらず（【転神】した創界神ネクサスや異魔神ブレイヴは対象外：Q20681・Q20682・Q20688）、
// 場の個体のみが対象となるため手札の【アクセル】やバースト効果には効かない（Q20690）
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { nexusInstances } from "./grandwalker"
import { currentLevel, effectSources, hostsOf, selfHostsOf } from "./level"
import { isAttacking } from "./battleSides"
import type { Pierce } from "./pierce"
import { combinePierce } from "./resistance"
import { fieldCandidates, matchesTarget } from "./targetFilter"

export type PierceGrantCategory = "exhaust" | "heavyExhaust" | "bounceToHand" | "bounceToDeck"

export interface PierceGrantSource {
    instanceId: string | undefined
    burst?: boolean | undefined
    usedVia?: string | undefined
}

function fieldActorInstances(board: Board, actorPid: PlayerId, instanceId: string): { actors: CardInstance[]; combinedBrave?: CardInstance } {
    const p = board.players[actorPid]
    const direct =
        p.field.spirits.find((s) => s.instanceId === instanceId) ??
        p.field.ultimates.find((u) => u.instanceId === instanceId) ??
        nexusInstances(p).find((n) => n.instanceId === instanceId)
    if (direct !== undefined) return { actors: [direct] }
    const brave = p.field.combinedBraves.find((b) => b.instanceId === instanceId)
    if (brave !== undefined) return { actors: hostsOf(p, brave), combinedBrave: brave }
    return { actors: [] }
}

export function grantedPierceFor(
    board: Board,
    actorPid: PlayerId,
    category: PierceGrantCategory,
    source: PierceGrantSource,
): Pierce | undefined {
    // 手札の【アクセル】やバースト効果など、場の個体でない発生源は対象外（Q20690）
    if (source.burst === true || source.usedVia === "accel" || source.instanceId === undefined) return undefined
    const { actors, combinedBrave } = fieldActorInstances(board, actorPid, source.instanceId)
    if (actors.length === 0 && combinedBrave === undefined) return undefined
    const player = board.players[actorPid]
    let result: Pierce | undefined
    for (const src of effectSources(board, actorPid)) {
        const level = currentLevel(src).level
        for (const effect of card(src.cardId).effects) {
            if (effect.kind !== "pierceGrant") continue
            if (!effect.categories.includes(category)) continue
            if (!entryActive(board, actorPid, src, effect, level)) continue
            const selfHosts = selfHostsOf(player, src)
            if (effect.whileSelfAttacking === true) {
                if (!selfHosts.some((h) => isAttacking(board, h.instanceId))) continue
            }
            const hitsSelfHost =
                effect.includeSelfHost === true &&
                (source.instanceId === src.instanceId ||
                    actors.some((a) => selfHosts.some((h) => h.instanceId === a.instanceId)))
            const hitsFilter =
                effect.sourceFilter !== undefined &&
                (() => {
                    const pool = fieldCandidates(player, effect.sourceFilter)
                    if (
                        actors.some(
                            (a) =>
                                pool.some((p) => p.instanceId === a.instanceId) &&
                                matchesTarget(board, actorPid, a, effect.sourceFilter, src.instanceId),
                        )
                    ) {
                        return true
                    }
                    return (
                        effect.includeBraveSource === true &&
                        combinedBrave !== undefined &&
                        matchesTarget(board, actorPid, combinedBrave, effect.sourceFilter, src.instanceId)
                    )
                })()
            if (!hitsSelfHost && !hitsFilter) continue
            noteCoverage(effect, "pierceGrant")
            result = combinePierce(result, effect.pierce)
        }
    }
    return result
}
