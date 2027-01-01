// 「手元に置く」（return の to:"tegamoto"）：発生源自身と、選んだスピリット/アルティメット
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { takeFromTrash } from "../zones/trash"
import { bounceDenial } from "../bounceGate"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import type { ActionCtx } from "./types"
import type { CardInstance, EffectAction, PlayerId } from "../../type"
import { getCard, log } from "../GameState"
import { detachBravesOnLeave, findSpiritAny, pickEnemyByBp, pickEnemyCandidates, markBounce, flushBounces } from "../EffectModules"
import { matchesTarget, battlers } from "../../../../shared/rules"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { recordMoved } from "../record"
import { flushBouncesAfterOrder, returnSpiritToExcluded, returnSpiritToTegamoto, returnSpiritToTrash } from "../bounce"
import { leaveField } from "../leaveField"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { leavesNothingBehind } from "../keywords/bunshin"
import { takeKourinOrigins } from "../keywords/kourin"
import { runKourinLeaveSummon } from "../keywords/kourinLeaveSummon"
import { pushSameEffectContinuation } from "../GameState"
import { ownSideBounceCandidates } from "./bounce"

export function returnSelfToTegamoto(ctx: ActionCtx): void {
    const { state, owner, self, sourceName } = ctx
    if (!self) return
    const player = state.players[owner]
    // 破壊・消滅待機中（BS42-051-2）：待機を解いて手元へ移す（コアはリザーブ、合体ブレイヴは残すか手元へ。Q6743・Q6744）
    if (isTrashWaiting(self)) {
        let soulToReserve = false
        const left = leaveField(state, owner, self, () => { soulToReserve = true }, false)
        delete self.waiting
        const kourinOrigins = takeKourinOrigins(self)
        player.tegamoto.push(zoneCardId(self), ...kourinOrigins)
        log(state, `${getCard(self.cardId).name}はオープンして手元に置かれた。`)
        recordMoved(state, [self.cardId])
        // 合体ブレイヴの行き先は選択待ちになるので、本体を移し終えてから聞く
        if (left) detachBravesOnLeave(state, owner, self, false, "tegamoto")
        if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [owner])
        return
    }
    // 場に健在な個体（効果による手元置き）：通常の戻す手順（markBounce → flushBounces）を通す
    if (battlers(player).some((s) => s.instanceId === self.instanceId)) {
        if (returnSpiritToTegamoto(state, owner, self, sourceName)) recordMoved(state, [self.cardId])
        return
    }
    const idx = player.trashCards.lastIndexOf(zoneCardId(self))
    if (idx >= 0 && takeFromTrash(state, owner, idx, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self.cardId }) !== null) {
        player.tegamoto.push(zoneCardId(self))
        log(state, `${getCard(self.cardId).name}はオープンして手元に置かれた。`)
        recordMoved(state, [self.cardId])
    }
}

// 発生源自身を自分のトラッシュに置く（F5054-16・SD53-005/006/007/X02。破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴは残せる）
export function returnSelfToTrash(ctx: ActionCtx): void {
    const { state, owner, self, sourceName } = ctx
    if (!self) return
    if (battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId)) {
        if (returnSpiritToTrash(state, owner, self, sourceName)) recordMoved(state, [self.cardId])
    }
}

// 場にいる発生源自身をゲームから除外する（破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴは残すか除外へ。BS52-002・Q8171）
export function returnSelfFieldToExcluded(ctx: ActionCtx): void {
    const { state, owner, self, sourceName } = ctx
    if (!self) return
    if (battlers(state.players[owner]).some((s) => s.instanceId === self.instanceId)) {
        if (returnSpiritToExcluded(state, owner, self, sourceName)) recordMoved(state, [self.cardId])
    }
}

// 発生源自身をゲームから除外する（F0911-8・CB09-033-2・Q13710・Q13711）。
// 破壊・消滅待機中だけ。待機状態を解いてトラッシュではなく公開ゾーン excludedCards へ移す（コアはリザーブへ、合体ブレイヴは残すか除外へ）
export function returnSelfToExcluded(ctx: ActionCtx): void {
    const { state, owner, self, sourceName } = ctx
    if (!self || !isTrashWaiting(self)) return
    const player = state.players[owner]
    if (self.waiting?.kourinLeaveDone !== true && self.bunshinOf === undefined && (self.kourinOrigins?.length ?? 0) > 0) {
        if (runKourinLeaveSummon(state, [{ pid: owner, instanceId: self.instanceId, byOpponentEffect: false }])) {
            pushSameEffectContinuation(state, [
                {
                    kind: "action",
                    selfInstanceId: self.instanceId,
                    action: { type: "excludeFromGame", target: "self" },
                    actorPid: owner,
                    ...(sourceName !== undefined ? { sourceName } : {}),
                },
            ])
            return
        }
    }
    let soulToReserve = false
    const left = leaveField(state, owner, self, () => { soulToReserve = true }, true)
    delete self.waiting
    const kourinOrigins = takeKourinOrigins(self)
    if (self.bunshinOf !== undefined) {
        player.excludedCards.push(self.bunshinOf)
    } else if (self.faceDownCardId !== undefined) {
        player.excludedCards.push(self.faceDownCardId, ...kourinOrigins)
    } else if (!leavesNothingBehind(self)) {
        player.excludedCards.push(zoneCardId(self), ...kourinOrigins)
    }
    log(state, `${getCard(self.cardId).name}はゲームから除外された。`)
    recordMoved(state, [self.cardId])
    if (left) detachBravesOnLeave(state, owner, self, false, "excluded")
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [owner])
}

// 相手（または side:"own" で自分）のスピリット/アルティメット等をオープンして持ち主の手元に置く（G45-31・BS45-X03・BS49-009-1）
export function returnToTegamotoHandler(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "return"; to: "tegamoto"; target?: never }>,
): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    const resolvedFilter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
    const poolFilter = resolvedFilter !== undefined && resolvedFilter !== SELF_REQUIRED ? resolvedFilter : undefined
    const own = action.side === "own"
    const count = action.count
    if (own) {
        const pool = resolvedFilter === SELF_REQUIRED ? [] : ownSideBounceCandidates(state, owner, self?.instanceId, poolFilter ?? {}, "tegamoto")
        let ids: string[] | null
        if (state.interactiveTargets) {
            ids = pickTargets(ctx, action, {
                candidates: pool.map((sp) => sp.instanceId),
                count,
                upTo: action.upTo === true,
                prompt: `${sourceName}：手元に置く自分のスピリットを選んでください`,
                verb: "手元に置く",
            })
            if (ids === null) return
        } else {
            ids = pool.slice(0, count).map((s) => s.instanceId)
        }
        if (ids.length === 0) {
            if (action.upTo === true) recordMoved(state, [])
            log(state, `${sourceName}：手元に置く対象がいなかった。`)
            return
        }
        const hasPendingWaiting = (["p1", "p2"] as PlayerId[]).some((pid) =>
            [...battlers(state.players[pid]), ...nexusInstances(state.players[pid])].some((s) => s.waiting !== undefined),
        )
        const moved: string[] = []
        const marked: { pid: PlayerId; inst: CardInstance }[] = []
        for (const id of ids) {
            const found = findSpiritAny(state, id)
            if (!found || found.pid !== owner) continue
            if (markBounce(state, owner, found.inst, "tegamoto", sourceName)) {
                moved.push(found.inst.cardId)
                marked.push({ pid: owner, inst: found.inst })
            }
        }
        if (hasPendingWaiting) {
            // 別の離脱待機（reviveOnDestroy.cost.action 等）の途中でも、普段の道（flushBouncesAfterOrder→moveReturned→fireBounceTriggers）で
            // 今回マークした個体だけを流すことで、外側の待機個体を動かさずに onLeaveField・ブレイヴ分離等を同じ関数で走らせる
            if (marked.length > 0) flushBouncesAfterOrder(state, marked, ids)
        } else {
            flushBounces(state, ids)
        }
        recordMoved(state, moved)
        return
    }
    const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
    const filterOk = (pid: PlayerId, s: CardInstance): boolean =>
        (resolvedFilter === undefined ||
            (resolvedFilter !== SELF_REQUIRED && matchesTarget(state, pid, s, resolvedFilter, self?.instanceId))) &&
        bounceDenial(state, pid, s, "tegamoto", false, action.pierce) === null
    const pool = pickEnemyCandidates(state, opp, owner, Infinity, (s) => filterOk(opp, s), srcColors, srcType, "bounce", poolFilter, action.pierce)
    let ids: string[] | null
    if (state.interactiveTargets) {
        ids = pickTargets(ctx, action, {
            candidates: pool.map((sp) => sp.instanceId),
            count,
            upTo: action.upTo === true,
            prompt: `${sourceName}：手元に置く対象を選んでください`,
            verb: "手元に置く",
        })
        if (ids === null) return
    } else {
        const poolIds = new Set(pool.map((s) => s.instanceId))
        ids = []
        for (let i = 0; i < count; i++) {
            const fresh = (s: CardInstance) => poolIds.has(s.instanceId) && !ids!.includes(s.instanceId)
            const t = pickEnemyByBp(state, opp, owner, Infinity, fresh, srcColors, srcType, "bounce", poolFilter, action.pierce)
            if (!t) break
            ids.push(t.instanceId)
        }
    }
    if (ids.length === 0) {
        if (action.upTo === true) recordMoved(state, [])
        log(state, `${sourceName}：手元に置く対象がいなかった。`)
        return
    }
    const passed = gatePickedTargets(
        ctx,
        action,
        ids,
        pool.map((sp) => sp.instanceId),
        (id) => findSpiritAny(state, id) ?? undefined,
        attemptOf(ctx, "bounce", "targeted", pierceOpt),
        (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
        (pid) => pid === owner,
    )
    if (passed === null) return
    const moved: string[] = []
    for (const id of passed) {
        const found = findSpiritAny(state, id)
        if (!found) continue
        if (markBounce(state, found.pid, found.inst, "tegamoto", sourceName, pierceOpt)) {
            moved.push(found.inst.cardId)
        }
    }
    flushBounces(state, passed)
    recordMoved(state, moved)
}
