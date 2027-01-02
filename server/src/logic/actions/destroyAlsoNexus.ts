// destroy{all} の alsoNexus / alsoGrandwalker：スピリット/アルティメットと同時に、同じ条件のネクサス・創界神ネクサスも破壊する
// （F54C-7・BS54-076）。対象は破壊する前に全部確定し、スピリット側の破壊のあとに続けて破壊する
import { matchesTarget } from "../../../../shared/rules/targetFilter"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import type { Pierce } from "../../../../shared/rules/pierce"
import type { CardInstance, EffectAction, PlayerId } from "../../type"
import { bothSidesRedirectKeepPid, destroyNexus } from "../EffectModules"
import { getCard } from "../GameState"
import { destroyGrandwalkerTargets } from "../grandwalker/cores"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import type { ActionCtx } from "./types"

type DestroyAction = Extract<EffectAction, { type: "destroy" }>
type AlsoTargets = { nexuses: { pid: PlayerId; instanceId: string }[]; grandwalkers: { pid: PlayerId; m: CardInstance }[] }

// 同時に破壊するネクサス・創界神ネクサス。1つも無ければ null
export function alsoDestroyTargets(ctx: ActionCtx, action: DestroyAction): AlsoTargets | null {
    if (action.alsoNexus !== true && action.alsoGrandwalker !== true) return null
    const { state } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return null
    const keepPid = bothSidesRedirectKeepPid(state, ctx.srcType)
    const sides = (action.side === "own" ? [ctx.owner] : action.anySide || action.side === "both" ? [ctx.opp, ctx.owner] : [ctx.opp]).filter(
        (p) => keepPid === null || p === keepPid,
    )
    const pick = (zone: "nexuses" | "grandwalkers") =>
        sides.flatMap((pid) =>
            state.players[pid].field[zone].filter((n) => !isTrashWaiting(n) && matchesTarget(state, pid, n, filter, ctx.self?.instanceId)).map((m) => ({ pid, m })),
        )
    const nexuses = action.alsoNexus === true ? pick("nexuses").map(({ pid, m }) => ({ pid, instanceId: m.instanceId })) : []
    const grandwalkers = action.alsoGrandwalker === true ? pick("grandwalkers") : []
    return nexuses.length + grandwalkers.length > 0 ? { nexuses, grandwalkers } : null
}

export function destroyAlsoTargets(ctx: ActionCtx, action: DestroyAction, targets: AlsoTargets, pierce: Pierce | undefined): void {
    const { state } = ctx
    const nexusCtx = pierce !== undefined && ctx.destroyContext.pierce !== pierce ? { ...ctx.destroyContext, pierce } : ctx.destroyContext
    for (const t of targets.nexuses) destroyNexus(state, t.pid, t.instanceId, nexusCtx)
    if (targets.grandwalkers.length === 0) return
    destroyGrandwalkerTargets(
        state,
        ctx.owner,
        targets.grandwalkers,
        ctx.sourceName,
        ctx.self !== null && getCard(ctx.self.cardId).nexusKind === "grandwalker",
        ctx.srcType,
        ctx.srcColors,
        ctx.self?.cardId ?? state.currentEffectSource?.cardId,
        ctx.self?.instanceId,
        false,
        pierce,
        action.braveCantRemain === true,
    )
}
