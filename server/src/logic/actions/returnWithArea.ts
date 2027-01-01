// G51-31（BS51-X01 Q8140）：return（to:"deckBottom"）の withArea（「〜すべて」の timedEffect と同じ対象指定・付け替え1回で解決してから戻す）
import { boardResistanceAgainst, matchesTarget } from "../../../../shared/rules"
import type { CardInstance, EffectAction, PlayerId } from "../../type"
import { isOpponentIsSelf, withOpponentIsSelf } from "../../types/effectAction"
import type { ReturnAction } from "../../types/effectActionReturn"
import { log } from "../GameState"
import { findSpiritAny, flushBounces, markBounce, recordTimed, refreshLevelAsOverrides } from "../EffectModules"
import { redirectedTargetId, settleTargets } from "../designation"
import { recordMoved } from "../record"
import { targetableSpirits } from "../targeting"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import type { ActionCtx } from "./types"
import { uniquePids } from "./types"

type DeckBottomReturn = Extract<ReturnAction, { to: "deckBottom" }>

export function returnDeckBottomWithArea(
    ctx: ActionCtx,
    action: DeckBottomReturn,
    withArea: EffectAction,
    ids: string[],
    pool: CardInstance[],
    anyCount: boolean,
    deferFlush: boolean,
): string[] | undefined {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
    const returnIds = action.withAreaReturnIds ?? ids
    if (returnIds.length === 0) {
        if (action.upTo === true || anyCount) recordMoved(state, [])
        log(state, `${sourceName}のデッキ戻し：対象がいなかった。`)
        ctx.resolve(isOpponentIsSelf(action) ? withOpponentIsSelf(withArea) : withArea)
        return
    }
    const isTimedArea = withArea.type === "timedEffect" && withArea.all === true
    const areaFilter = isTimedArea ? normalizeFilter(ctx, withArea.filter !== undefined ? { filter: withArea.filter } : {}) : undefined
    const areaPids: PlayerId[] = isTimedArea
        ? (withArea.side === "own" ? [owner] : withArea.side === "both" ? uniquePids(owner, opp) : [opp])
        : [opp]
    const areaPool =
        isTimedArea && areaFilter !== undefined && areaFilter !== SELF_REQUIRED
            ? areaPids.flatMap((p) => targetableSpirits(state, p, (s) => matchesTarget(state, p, s, areaFilter, self?.instanceId), areaFilter))
            : []
    const combinedIds = [...new Set([...returnIds, ...areaPool.map((s) => s.instanceId)])]
    const combinedCandidates = [...new Set([...pool.map((sp) => sp.instanceId), ...areaPool.map((s) => s.instanceId)])]
    const settled = settleTargets(
        ctx,
        { ...action, withAreaReturnIds: returnIds },
        combinedIds,
        combinedCandidates,
        attemptOf(ctx, "bounce", "targeted", pierceOpt),
    )
    if (settled === null) return
    const redirected =
        redirectedTargetId(ctx, action) !== undefined ||
        (action.picked === undefined && settled.length === 1 && (combinedIds.length > 1 || settled[0] !== combinedIds[0]))
    const effectiveReturnIds = redirected ? settled.filter((id) => pool.some((sp) => sp.instanceId === id)) : returnIds
    if (isTimedArea && areaFilter !== undefined && areaFilter !== SELF_REQUIRED) {
        const areaPierce = withArea.pierce
        const srcCardId = state.currentEffectSource?.cardId ?? self?.cardId
        const baseRecord = {
            content: withArea.content,
            until: withArea.duration,
            ownerPid: owner,
            ...(srcType !== undefined ? { sourceType: srcType } : {}),
            ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
            ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
            ...(areaPierce !== undefined ? { pierce: areaPierce } : {}),
        }
        if (redirected) {
            for (const id of settled) {
                const found = findSpiritAny(state, id)
                if (!found) continue
                if (found.pid !== owner && boardResistanceAgainst(state, found.pid, found.inst, attemptOf(ctx, "other", "area", areaPierce !== undefined ? { pierce: areaPierce } : undefined)) !== null) continue
                recordTimed(state, { ...baseRecord, target: { kind: "instance", instanceId: id } })
            }
        } else {
            const rulePidVal = withArea.side === "both" ? undefined : withArea.side === "own" ? owner : opp
            recordTimed(state, {
                ...baseRecord,
                target: { kind: "rule", ...(rulePidVal !== undefined ? { pid: rulePidVal } : {}), filter: areaFilter, ...(self ? { selfInstanceId: self.instanceId } : {}) },
            })
        }
        refreshLevelAsOverrides(state)
    } else {
        ctx.resolve(isOpponentIsSelf(action) ? withOpponentIsSelf(withArea) : withArea)
    }
    const moved: string[] = []
    const bouncedIds: string[] = []
    for (const id of effectiveReturnIds) {
        const found = findSpiritAny(state, id)
        if (!found) continue
        if (markBounce(state, found.pid, found.inst, "deckBottom", sourceName, pierceOpt)) {
            moved.push(found.inst.cardId)
            bouncedIds.push(id)
        }
    }
    if (!deferFlush) flushBounces(state, bouncedIds)
    recordMoved(state, moved)
    return deferFlush ? bouncedIds : undefined
}
