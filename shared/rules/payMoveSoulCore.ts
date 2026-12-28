// ソウルコアを動かす支払い（moveSoulCore）の、動かせるか・動かす元・置き先の判定。payResolve.ts から分けた
import type { CardInstance, EffectAction, PlayerId, ResolvedTargetFilter, SoulCoreLocation, TargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { nexusInstances } from "./grandwalker"
import { battlers } from "./level"
import { fieldCandidates, matchesTarget } from "./targetFilter"

export function moveSoulCoreAllowedShared(
    soul: SoulCoreLocation | null | undefined,
    from: "reserve" | "trash" | "self" | "field" | "life" | ("reserve" | "trash" | "self" | "field" | "life")[] | undefined,
    to: "reserve" | "trash" | "instance" | "removed" | "life",
    selfId: string | undefined,
): boolean {
    if (soul === null || soul === undefined) return false
    if (soul.zone === "removed") return false
    if (to !== "instance" && soul.zone === to) return false
    if (from !== undefined) {
        const list = Array.isArray(from) ? from : [from]
        const matches = list.some(
            (f) =>
                (f === "reserve" && soul.zone === "reserve") ||
                (f === "trash" && soul.zone === "trash") ||
                (f === "field" && soul.zone === "instance") ||
                (f === "self" && soul.zone === "instance" && soul.instanceId === selfId) ||
                (f === "life" && soul.zone === "life"),
        )
        if (!matches) return false
    }
    return true
}

export function findOwnInstance(board: Board, pid: PlayerId, instanceId: string): CardInstance | undefined {
    const p = board.players[pid]
    return [...battlers(p), ...nexusInstances(p), ...p.field.combinedBraves].find((s) => s.instanceId === instanceId)
}

export function moveSoulCoreSourceInstanceShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    fromFilter: TargetFilter | undefined,
): CardInstance | undefined {
    const player = board.players[owner]
    const soul = player.soulCore
    if (!soul || soul.zone !== "instance") return undefined
    if (!fromFilter) return findOwnInstance(board, owner, soul.instanceId)
    const resolved = fromFilter as unknown as ResolvedTargetFilter
    const pool: CardInstance[] = fieldCandidates(player, resolved)
    const fromInst = pool.find((inst) => inst.instanceId === soul.instanceId)
    if (!fromInst) return undefined
    return matchesTarget(board, owner, fromInst, resolved, self?.instanceId) ? fromInst : undefined
}

export function moveSoulCoreFromFilterOkShared(board: Board, owner: PlayerId, self: CardInstance | null, fromFilter: TargetFilter | undefined): boolean {
    if (!fromFilter) return true
    const soul = board.players[owner].soulCore
    if (soul && soul.zone !== "instance") return true
    return moveSoulCoreSourceInstanceShared(board, owner, self, fromFilter) !== undefined
}

export function moveSoulCoreDestinationCandidatesShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "moveSoulCore" }>,
): CardInstance[] {
    const player = board.players[owner]
    const soul = player.soulCore
    if (!soul) return []
    if (action.target === "self") {
        return (self ? [self] : []).filter((inst) => !(soul.zone === "instance" && soul.instanceId === inst.instanceId))
    }
    // 置き先の母集団は destKind で決める（"spirit" はネクサスを含めない。#1620）
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    const ownInstances: CardInstance[] =
        action.destKind === "spiritOrNexus" ? [...player.field.spirits, ...player.field.nexuses] : [...player.field.spirits]
    return ownInstances
        .filter((inst) => matchesTarget(board, owner, inst, filter, self?.instanceId))
        .filter((inst) => !(soul.zone === "instance" && soul.instanceId === inst.instanceId))
}
