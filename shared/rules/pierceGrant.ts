// 継続効果による耐性貫通付与（WSB-9・BS49-082-1・BS49-083-2）。
// 疲労・重疲労・手札戻しの各ハンドラと対象候補判定がここを1か所で読む。
// 貫通が付いても対象の種類は広がらず（【転神】した創界神ネクサスや異魔神ブレイヴは対象外：Q20681・Q20682・Q20688）、
// 場の個体のみが対象となるため手札の【アクセル】やバースト効果には効かない（Q20690）
import type { CardInstance, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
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

export type PierceGrantCategory = "exhaust" | "heavyExhaust" | "bounceToHand" | "bounceToDeck" | "bpDestroy"

export interface PierceGrantSource {
    instanceId: string | undefined
    cardId?: string | undefined
    burst?: boolean | undefined
    usedVia?: string | undefined
}

// Q8592（F55A-4 BS55-004_B）：スピリットカードのバースト効果が sourceFilter に合うか
function burstCardMatchesSourceFilter(cardId: string, filter: ResolvedTargetFilter): boolean {
    const c = card(cardId)
    const kinds = filter.kinds ?? ["spirit"]
    if (c.type !== "spirit" && c.type !== "ultimate" && c.type !== "brave" && c.type !== "nexus") return false
    if (!(kinds as readonly string[]).includes(c.type)) return false
    if (filter.nameContains !== undefined) {
        const needles = Array.isArray(filter.nameContains) ? filter.nameContains : [filter.nameContains]
        if (!needles.some((n) => c.name.includes(n))) return false
    }
    if (filter.cost !== undefined) {
        if (typeof filter.cost === "number" && c.cost !== filter.cost) return false
        if (typeof filter.cost === "object") {
            if (filter.cost.min !== undefined && c.cost < filter.cost.min) return false
            if (filter.cost.max !== undefined && c.cost > filter.cost.max) return false
        }
    }
    if (filter.color !== undefined) {
        const cols = Array.isArray(filter.color) ? filter.color : [filter.color]
        if (!cols.some((col) => c.colors.includes(col))) return false
    }
    return true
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
    // 手札の【アクセル】は対象外（Q20690）。バースト効果は includeBurst:true のエントリのみ対象（Q8592）
    if (source.usedVia === "accel") return undefined
    const isBurst = source.burst === true
    if (!isBurst && source.instanceId === undefined) return undefined
    const { actors, combinedBrave } = !isBurst && source.instanceId !== undefined ? fieldActorInstances(board, actorPid, source.instanceId) : { actors: [] }
    if (!isBurst && actors.length === 0 && combinedBrave === undefined) return undefined
    const player = board.players[actorPid]
    let result: Pierce | undefined
    for (const src of effectSources(board, actorPid)) {
        const level = currentLevel(src).level
        for (const effect of card(src.cardId).effects) {
            if (effect.kind !== "pierceGrant") continue
            if (!effect.categories.includes(category)) continue
            if (isBurst && effect.includeBurst !== true) continue
            if (!entryActive(board, actorPid, src, effect, level)) continue
            const selfHosts = selfHostsOf(player, src)
            if (effect.whileSelfAttacking === true) {
                if (!selfHosts.some((h) => isAttacking(board, h.instanceId))) continue
            }
            if (isBurst) {
                if (effect.sourceFilter === undefined || source.cardId === undefined) continue
                if (!burstCardMatchesSourceFilter(source.cardId, effect.sourceFilter)) continue
            } else {
                const hitsSelfHost =
                    effect.includeSelfHost === true &&
                    (source.instanceId === src.instanceId ||
                        actors.some((a) => selfHosts.some((h) => h.instanceId === a.instanceId)))
                const hitsFilter =
                    effect.sourceFilter !== undefined &&
                    (() => {
                        const pool = fieldCandidates(player, effect.sourceFilter)
                        const byActor = actors.some(
                            (a) =>
                                pool.some((p) => p.instanceId === a.instanceId) &&
                                matchesTarget(board, actorPid, a, effect.sourceFilter, src.instanceId),
                        )
                        // 合体中のブレイヴ自身が条件に合うとき（BS54-032_B）
                        return byActor || (effect.includeBraveSource === true && combinedBrave !== undefined && matchesTarget(board, actorPid, combinedBrave, effect.sourceFilter, src.instanceId))
                    })()
                if (!hitsSelfHost && !hitsFilter) continue
            }
            noteCoverage(effect, "pierceGrant")
            result = combinePierce(result, effect.pierce)
        }
    }
    return result
}
