// コアを取り除く問い合わせと、コスト支払い計画の共有判定（#1529 PR2）。
// サーバー（GameState）とクライアント（GameView）が同じ Board で同じ答えを出すため、
// 解決中の一時状態（currentEffectSource）は EffectSourceContext で明示的に渡す。
// 起動能力の宣言時点では未設定＝undefined で、ボタン表示と validateActivateAbility が一致する。
import type { CardInstance, CardType, PaySource, PlayerId } from "../../server/src/type"
import type { CoresProtectedRule } from "../../server/src/types/coresProtected"
import type { Board, BoardPlayer, EffectSourceContext } from "../board"
import { card, isTokenCard } from "../cardDb"
import { noteCoverage } from "../coverage"
import { activeConstraints, hasGlobalConstraint, timedBattleContents } from "./constraints"
import { entryActive } from "./effectStop"
import { battlers, currentLevel, effectSources, instLevels, instMinLevelCores } from "./level"
import { spiritHasKeywordOrLabel } from "./keywordState"
import { effectSourceTypeMatches } from "./resistance"
import { matchesTarget } from "./targetFilter"
import { isTrashWaiting } from "./waiting"

export type CoreRemovalAttempt = {
    ownerPid: PlayerId
    target: CardInstance
    amount: number
    cause: "effect" | "cost" | "tensho" | "player"
    actorPid: PlayerId
    sourceType?: CardType | undefined
    extraSourceTypes?: CardType[] | undefined
    pierce?: "all"
    toReserve?: true
}

export function normalReserveOf(player: BoardPlayer): number {
    return player.reserve - (player.soulCore?.zone === "reserve" ? 1 : 0)
}

export function normalTrashOf(player: BoardPlayer): number {
    return player.trashCores - (player.soulCore?.zone === "trash" ? 1 : 0)
}

export function soulCoreOnInstance(player: BoardPlayer, instanceId: string): boolean {
    return player.soulCore?.zone === "instance" && player.soulCore.instanceId === instanceId
}

export function normalCoresOn(player: BoardPlayer, inst: CardInstance): number {
    return inst.cores - (soulCoreOnInstance(player, inst.instanceId) ? 1 : 0)
}

export function soulCoreInReserve(player: BoardPlayer): boolean {
    return player.soulCore?.zone === "reserve"
}

function leavesNothingBehind(inst: CardInstance): boolean {
    return isTokenCard(inst.cardId) && inst.bunshinOf === undefined
}

function coreFloorOwnNamedFor(board: Board, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId): number {
    if (ownerPid === undefined || actorPid === undefined || actorPid === ownerPid) return 0
    let floor = 0
    for (const source of battlers(board.players[ownerPid])) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreFloorOwnNamedByOpponent") continue
            if (!entryActive(board, ownerPid, source, effect, level)) continue
            if (source.instanceId !== inst.instanceId && !card(inst.cardId).name.includes(effect.constraint.nameContains)) continue
            floor = Math.max(floor, effect.constraint.floor)
        }
    }
    return floor
}

function coreFloorBlockingKeywordFor(board: Board, inst: CardInstance): number {
    if (board.battle?.blockerInstanceId !== inst.instanceId) return 0
    let floor = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const attacker = battlers(board.players[pid]).find((s) => s.instanceId === board.battle?.attackerInstanceId)
        if (!attacker || battlers(board.players[pid]).some((s) => s.instanceId === inst.instanceId)) continue
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreFloorWhileBlockingKeyword") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (!spiritHasKeywordOrLabel(board, pid, attacker, effect.constraint.keyword)) continue
                floor = Math.max(floor, effect.constraint.floor)
            }
        }
    }
    return floor
}

function coreFloorByCostFor(board: Board, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId): number {
    const isUltimate = card(inst.cardId).type === "ultimate"
    let floor = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreFloorByCost") continue
                if (isUltimate && !effect.constraint.filter?.kinds?.includes("ultimate")) continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && pid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && pid === board.turnPlayer) continue
                if (effect.constraint.ownOnly && (ownerPid === undefined || ownerPid !== pid)) continue
                if (effect.constraint.selfOnly && inst.instanceId !== source.instanceId) continue
                if (effect.constraint.byOpponentOnly && (actorPid === undefined || actorPid === pid)) continue
                if (!matchesTarget(board, ownerPid ?? pid, inst, effect.constraint.filter, source.instanceId)) continue
                noteCoverage(effect, "globalConstraint")
                floor = Math.max(floor, effect.constraint.floor ?? instMinLevelCores(inst))
            }
        }
    }
    return floor
}

export function coreFloorFor(board: Board, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId): number {
    if (leavesNothingBehind(inst)) return coreFloorOwnNamedFor(board, inst, ownerPid, actorPid)
    const cardType = card(inst.cardId).type
    if (cardType === "ultimate") return coreFloorByCostFor(board, inst, ownerPid, actorPid)
    if (cardType !== "spirit") return 0
    return Math.max(coreFloorByCostFor(board, inst, ownerPid, actorPid), coreFloorBlockingKeywordFor(board, inst), coreFloorOwnNamedFor(board, inst, ownerPid, actorPid))
}

function ruleBlocks(r: CoresProtectedRule, a: CoreRemovalAttempt): boolean {
    if (r.causes !== undefined && !r.causes.includes(a.cause)) return false
    if (r.by === "opponent" && a.actorPid === a.ownerPid) return false
    if (r.by === "owner" && a.actorPid !== a.ownerPid) return false
    if (r.exceptOwnerEffects && a.cause === "effect" && a.actorPid === a.ownerPid) return false
    if (r.sourceTypes !== undefined && !effectSourceTypeMatches(r.sourceTypes, a.sourceType, a.extraSourceTypes)) return false
    if (r.to === "reserve" && !a.toReserve) return false
    return true
}

function ruleFloor(r: CoresProtectedRule, a: CoreRemovalAttempt): number | null {
    if (!ruleBlocks(r, a)) return null
    return r.leaveAtLeast ?? a.target.cores
}

function isInCurrentBattle(board: Board, inst: CardInstance): boolean {
    return board.battle !== null && (board.battle.attackerInstanceId === inst.instanceId || board.battle.blockerInstanceId === inst.instanceId)
}

function protectionFloor(board: Board, a: CoreRemovalAttempt, numericOnly: boolean): number | null {
    const { ownerPid, target } = a
    let floor: number | null = null
    const see = (r: CoresProtectedRule) => {
        if (numericOnly && r.leaveAtLeast === undefined) return
        const f = ruleFloor(r, a)
        if (f !== null && (floor === null || f > floor)) floor = f
    }
    for (const c of activeConstraints(board, ownerPid, target)) {
        if (c.type === "coresProtected") see(c)
    }
    if (board.battle?.blockerInstanceId === target.instanceId) {
        for (const c of timedBattleContents(board)) {
            if (c.type === "coresProtected") see(c)
        }
    }
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, sourcePid)) {
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coresProtected") continue
                const c = effect.constraint
                if (!entryActive(board, sourcePid, inst, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === board.turnPlayer) continue
                if (c.side === "own" && ownerPid !== sourcePid) continue
                if (c.side === "opponent" && ownerPid === sourcePid) continue
                if (c.battle === "participants" && !isInCurrentBattle(board, target)) continue
                if (c.filter !== undefined && !matchesTarget(board, sourcePid, target, c.filter, inst.instanceId)) continue
                if (numericOnly && c.leaveAtLeast === undefined) continue
                if (ruleFloor(c, a) === null) continue
                noteCoverage(effect, "globalConstraint")
                see(c)
            }
        }
    }
    return floor
}

export function coreProtectionFloor(board: Board, a: CoreRemovalAttempt): number | null {
    return protectionFloor(board, a, false)
}

export function coreProtectionLeaveFloor(board: Board, a: CoreRemovalAttempt): number {
    return protectionFloor(board, a, true) ?? 0
}

export function coreProtectedBy(board: Board, a: CoreRemovalAttempt): boolean {
    return coreProtectionFloor(board, a) !== null
}

export function coreRemovalAllowed(board: Board, a: CoreRemovalAttempt, effectSource?: EffectSourceContext): number {
    if (a.extraSourceTypes === undefined && a.sourceType !== undefined && effectSource?.type === a.sourceType && effectSource.extraSourceTypes !== undefined) {
        a = { ...a, extraSourceTypes: effectSource.extraSourceTypes }
    }
    const { ownerPid, target, cause, actorPid } = a
    const have = Math.min(a.amount, target.cores)
    if (a.pierce === "all" && cause === "effect") return have
    let allowed = Math.max(0, Math.min(have, target.cores - coreFloorFor(board, target, ownerPid, actorPid)))
    const floor = coreProtectionFloor(board, a)
    if (floor !== null) allowed = Math.min(allowed, Math.max(0, target.cores - floor))
    if (cause !== "effect" && card(target.cardId).type === "spirit" && hasGlobalConstraint(board, "noCoreZeroOutsideEffect")) {
        allowed = Math.min(allowed, Math.max(0, target.cores - 1))
    }
    return allowed
}

export function costRemovalAllowedOn(board: Board, pid: PlayerId, inst: CardInstance): number {
    return coreRemovalAllowed(board, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid })
}

export function costSpendableOn(board: Board, pid: PlayerId, inst: CardInstance): number {
    return Math.min(normalCoresOn(board.players[pid], inst), costRemovalAllowedOn(board, pid, inst))
}

export function costSpendableField(board: Board, pid: PlayerId): number {
    const f = board.players[pid].field
    return [...battlers(board.players[pid]), ...f.nexuses].reduce((sum, i) => sum + costRemovalAllowedOn(board, pid, i), 0)
}

// 発生源自身からは keepCores 個を下回って取れない支払い制限（「召喚し、このスピリットを戻す」の
// 同時解決で、発生源の Lv が効果の必要 Lv を下回る取り方をしない。BSC18-028・2026-12-19 ユーザー裁定）
export type SourceCoreKeep = { instanceId: string; keepCores: number }

export function autoPayPlan(board: Board, pid: PlayerId, need: number, keepLevel1 = false, keepAlive?: "current" | "lv1", sourceKeep?: SourceCoreKeep): { paySources: PaySource[]; soulFromReserve: boolean } | null {
    const player = board.players[pid]
    let rest = need - Math.max(0, normalReserveOf(player))
    const paySources: PaySource[] = []
    const battlerList = battlers(player)
    const fieldInsts = [...player.field.nexuses, ...[...battlerList].sort((a, b) => b.cores - a.cores)]
    for (const inst of fieldInsts) {
        if (rest <= 0) break
        const allowed = coreRemovalAllowed(board, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid })
        const keepFloor = keepAlive === "current" ? instLevels(inst).reduce((m, l) => (l.cores <= inst.cores ? Math.max(m, l.cores) : m), 0) : instMinLevelCores(inst)
        const spare = keepAlive !== undefined && !isTrashWaiting(inst) ? inst.cores - keepFloor : keepLevel1 && battlerList.some((s) => s.instanceId === inst.instanceId) && !isTrashWaiting(inst) ? inst.cores - instMinLevelCores(inst) : Infinity
        const sourceCap = sourceKeep !== undefined && inst.instanceId === sourceKeep.instanceId ? Math.max(0, inst.cores - sourceKeep.keepCores) : Infinity
        const take = Math.min(rest, normalCoresOn(player, inst), spare, allowed, sourceCap)
        if (take <= 0) continue
        paySources.push({ instanceId: inst.instanceId, count: take })
        rest -= take
    }
    let soulFromReserve = false
    if (rest > 0 && soulCoreInReserve(player)) {
        soulFromReserve = true
        rest -= 1
    }
    if (rest > 0 && player.soulCore?.zone === "instance") {
        const hostId = player.soulCore.instanceId
        const host = fieldInsts.find((i) => i.instanceId === hostId)
        if (host) {
            const taken = paySources.find((src) => src.instanceId === hostId)?.count ?? 0
            const allowed = coreRemovalAllowed(board, { ownerPid: pid, target: host, amount: host.cores, cause: "cost", actorPid: pid })
            const keepFloor = keepAlive === "current" ? instLevels(host).reduce((m, l) => (l.cores <= host.cores ? Math.max(m, l.cores) : m), 0) : instMinLevelCores(host)
            const keepOk = (isTrashWaiting(host) || (keepAlive === undefined && !(keepLevel1 && battlerList.some((s) => s.instanceId === host.instanceId))) || host.cores - (taken + 1) >= keepFloor) && (sourceKeep === undefined || hostId !== sourceKeep.instanceId || host.cores - (taken + 1) >= sourceKeep.keepCores)
            if (keepOk && taken + 1 <= allowed) {
                const existing = paySources.find((src) => src.instanceId === hostId)
                if (existing) {
                    existing.count += 1
                    existing.includeSoulCore = true
                } else {
                    paySources.push({ instanceId: hostId, count: 1, includeSoulCore: true })
                }
                rest -= 1
            }
        }
    }
    return rest > 0 ? null : { paySources, soulFromReserve }
}

export function costPayPlan(board: Board, pid: PlayerId, need: number, sourceKeep?: SourceCoreKeep): { paySources: PaySource[]; soulFromReserve: boolean } | null {
    return autoPayPlan(board, pid, need, true, undefined, sourceKeep) ?? autoPayPlan(board, pid, need, false, undefined, sourceKeep)
}

export function summonPayPlan(board: Board, pid: PlayerId, need: number, reserveOnly = false, requireSoulForCost = false, sourceKeep?: SourceCoreKeep): { paySources: PaySource[]; soulFromReserve: boolean } | null {
    if (requireSoulForCost) {
        if (need < 1) return null
        const player = board.players[pid]
        if (soulCoreInReserve(player)) {
            const rest = summonPayPlan(board, pid, need - 1, reserveOnly, false, sourceKeep)
            return rest ? { paySources: rest.paySources, soulFromReserve: true } : null
        }
        if (reserveOnly || player.soulCore === null || player.soulCore === undefined || player.soulCore.zone !== "instance") return null
        const scId = player.soulCore.instanceId
        // [ソウルコア]が発生源の上にあるとき、それを取る取り方は下限を割るなら使えない
        const scInst = [...battlers(player), ...player.field.nexuses].find((i) => i.instanceId === scId)
        if (sourceKeep !== undefined && scId === sourceKeep.instanceId && (scInst === undefined || scInst.cores - 1 < sourceKeep.keepCores)) return null
        const base = costPayPlan(board, pid, need, sourceKeep)
        if (!base) return null
        const hit = base.paySources.find((p) => p.instanceId === scId)
        if (hit) {
            return { paySources: base.paySources.map((p) => (p.instanceId === scId ? { ...p, includeSoulCore: true } : p)), soulFromReserve: false }
        }
        const rest = costPayPlan(board, pid, need - 1, sourceKeep !== undefined && scId === sourceKeep.instanceId ? { ...sourceKeep, keepCores: sourceKeep.keepCores + 1 } : sourceKeep)
        if (!rest) return null
        const exist = rest.paySources.find((p) => p.instanceId === scId)
        const paySources = exist
            ? rest.paySources.map((p) => (p.instanceId === scId ? { ...p, count: p.count + 1, includeSoulCore: true } : p))
            : [{ instanceId: scId, count: 1, includeSoulCore: true }, ...rest.paySources]
        return { paySources, soulFromReserve: false }
    }
    if (reserveOnly) return normalReserveOf(board.players[pid]) >= need ? { paySources: [], soulFromReserve: false } : null
    return costPayPlan(board, pid, need, sourceKeep)
}

