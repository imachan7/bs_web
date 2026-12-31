// TargetFilter のうち Board だけで解決できる軸の共有解決（#1529 PR2）。
// 記録（lastMoved／バトル敗者／lastTargets 等）を読む軸はここでは解決せず、
// payResolve の supported 判定で落としてサーバー従来判定へ戻す。起動 pay に
// そういう軸を書いたら validate の全カード走査で落ちる。
import { referencedNexuses } from "./grandwalker"
import type { CardInstance, PlayerId, ResolvedTargetFilter, TargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { effectiveBp } from "./bp"
import { heavyArmorColorsOf } from "./armor"
import { iceWallColorsOf, matchesFamilyFilter } from "./keywordState"
import { battlers, currentLevel, instAllCosts, instColors } from "./level"
import { grantedTargetKinds } from "./targetKindsGrant"
import { matchesTarget, maxCostAsSelfLimit } from "./targetFilter"
import { combatants, countedSpirits } from "./tenshin"

export const SELF_REQUIRED = Symbol("selfRequired")

export interface FilterCarrier {
    filter?: TargetFilter
    uTriggerHit?: true
}

const RECORD_AXES = [
    "excludeBattleLoser",
    "onlyBattleLoser",
    "sameColorAsBattleLoser",
    "sameFamilyAsBattleLoser",
    "sameFamilyAsDestroyed",
    "sameFamilyAsLastDestroyed",
    "sameFamilyAsHitCard",
    "sameLevelAsBattleLoser",
    "sameBpAsBattleLoser",
    "lowerBpThanBattleLoser",
    "sameCostAsEventTarget",
    "maxCostAsEventTarget",
    "sameCostAsLastTarget",
    "sameNameAsLastTarget",
    "maxLv1BpOfLastTarget",
    "maxBpAsLastTarget",
    "sameCostAsLast",
    "sameCostAsAnyLast",
    "maxCostAsLast",
    "maxCostAsOpenedTotal",
    "maxCostLastMagic",
    "maxBpPer",
    "maxCostPer",
    "bofuExhausted",
    "damagedOwnLife",
    "lastBpBuffTarget",
    "lastTarget",
    "eventTargets",
] as const

export function filterHasRecordAxis(filter: TargetFilter | undefined): boolean {
    if (filter === undefined) return false
    const rec = filter as Record<string, unknown>
    return RECORD_AXES.some((k) => rec[k] !== undefined)
}

export function normalizeFilterForPay(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: FilterCarrier,
): ResolvedTargetFilter | typeof SELF_REQUIRED {
    const spec: TargetFilter = action.filter ?? {}
    if (filterHasRecordAxis(spec)) return SELF_REQUIRED
    const {
        maxBp,
        minBp,
        exactBp,
        sameLevelAsSource,
        maxBpOfPaidDestination,
        maxCostOfPaidSource,
        paidDestination,
        maxBpOfInstance,
        sameCostAsSelf,
        costNotSameAsSelf,
        costSameAsOwn,
        maxCostAsSelf,
        maxCostAsSelfIgnoringBraves,
        lowerCostThanSelf,
        maxLv1BpOfSelf,
        sameIceWallColorAs,
        sameHeavyArmorColorAs,
        sameColorAsSelf,
        maxBpPerOwn,
        maxCostPerOwn,
        ...rest
    } = spec
    const resolved: ResolvedTargetFilter = { ...rest }
    if (maxBpOfPaidDestination || maxCostOfPaidSource || paidDestination) return SELF_REQUIRED
    if (sameLevelAsSource) {
        if (self === null) return SELF_REQUIRED
        const onField = (["p1", "p2"] as PlayerId[]).some((pid) => combatants(board.players[pid]).some((s) => s.instanceId === self.instanceId))
        if (!onField) return SELF_REQUIRED
        resolved.level = [currentLevel(self).level]
    }
    if (costSameAsOwn !== undefined) {
        const costs = countedSpirits(board.players[owner])
            .filter((s) => matchesFamilyFilter(board, owner, s, costSameAsOwn))
            .flatMap((s) => instAllCosts(s))
        if (costs.length === 0) return SELF_REQUIRED
        resolved.cost = { in: [...new Set(costs)] }
    }
    if (sameCostAsSelf) {
        if (!self) return SELF_REQUIRED
        const cost = card(self.cardId).cost
        resolved.cost = { min: cost, max: cost }
    }
    if (costNotSameAsSelf) {
        if (!self) return SELF_REQUIRED
        resolved.cost = { ...resolved.cost, notIn: [...(resolved.cost?.notIn ?? []), ...instAllCosts(self)] }
    }
    if (maxCostAsSelf) {
        if (!self) return SELF_REQUIRED
        resolved.cost = { max: maxCostAsSelfLimit(self, maxCostAsSelf) }
    }
    if (maxCostAsSelfIgnoringBraves) {
        if (!self) return SELF_REQUIRED
        resolved.costIgnoringBraves = { max: Math.max(...instAllCosts(self)) }
    }
    if (lowerCostThanSelf) {
        if (!self) return SELF_REQUIRED
        resolved.cost = { max: Math.max(...instAllCosts(self)) - 1 }
    }
    if (sameIceWallColorAs) {
        if (!self) return SELF_REQUIRED
        const colors = iceWallColorsOf(board, owner, self)
        if (colors.length === 0) return SELF_REQUIRED
        resolved.colorAny = colors
    }
    if (sameHeavyArmorColorAs) {
        if (!self) return SELF_REQUIRED
        const colors = heavyArmorColorsOf(self, board)
        if (colors.length === 0) return SELF_REQUIRED
        resolved.colorAny = colors
    }
    if (sameColorAsSelf) {
        if (!self) return SELF_REQUIRED
        resolved.colorAny = instColors(self)
    }
    if (maxLv1BpOfSelf) {
        if (!self) return SELF_REQUIRED
        const lv1 = card(self.cardId).levels.find((l) => l.level === 1)
        if (!lv1) return SELF_REQUIRED
        resolved.maxBp = lv1.bp
    }
    const selfBp = self ? effectiveBp(board, owner, self) : undefined
    if (maxBp === "selfBp" || maxBp === "subjectBp") {
        if (selfBp === undefined) return SELF_REQUIRED
        resolved.maxBp = selfBp
    } else if (maxBp !== undefined) {
        resolved.maxBp = maxBp
    }
    if (maxBpOfInstance !== undefined) {
        let bp: number | undefined
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const f = board.players[pid].field
            const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === maxBpOfInstance)
            if (inst) bp = effectiveBp(board, pid, inst)
        }
        if (bp === undefined) return SELF_REQUIRED
        resolved.maxBp = resolved.maxBp === undefined ? bp : Math.min(resolved.maxBp, bp)
    }
    if (maxBpPerOwn && resolved.maxBp !== undefined) {
        const per = maxBpPerOwn.per as unknown as ResolvedTargetFilter
        const n = countedSpirits(board.players[owner]).filter((s) => matchesTarget(board, owner, s, per, self?.instanceId)).length
        resolved.maxBp += maxBpPerOwn.amount * n
    }
    if (maxCostPerOwn && resolved.cost?.max !== undefined) {
        const per = maxCostPerOwn.per as unknown as ResolvedTargetFilter
        const f = board.players[owner].field
        const pool = [...(maxCostPerOwn.includeNexus ? referencedNexuses(board.players[owner]) : []), ...f.spirits, ...(per.kinds?.includes("ultimate") ? f.ultimates : [])]
        const n = pool.filter((s) => matchesTarget(board, owner, s, per, self?.instanceId)).length
        resolved.cost = { ...resolved.cost, max: resolved.cost.max + maxCostPerOwn.amount * n }
    }
    if (minBp === "selfBp") {
        if (selfBp === undefined) return SELF_REQUIRED
        resolved.minBp = selfBp
    } else if (minBp !== undefined) {
        resolved.minBp = minBp
    }
    if (exactBp === "selfBp") {
        if (selfBp === undefined) return SELF_REQUIRED
        resolved.exactBp = selfBp
    } else if (typeof exactBp === "number") {
        resolved.exactBp = exactBp
    }
    if (resolved.instanceIn !== undefined && resolved.instanceIn.length === 0) return SELF_REQUIRED
    if (resolved.instanceIds !== undefined && resolved.instanceIds.length === 0) return SELF_REQUIRED
    if (resolved.kinds === undefined) {
        const alsoKinds = grantedTargetKinds(board, owner, self, action.uTriggerHit === true)
        if (alsoKinds !== undefined) resolved.alsoKinds = alsoKinds
    } else if (action.uTriggerHit === true) {
        const alsoKinds = grantedTargetKinds(board, owner, self, true, true)
        if (alsoKinds !== undefined) resolved.alsoKinds = alsoKinds
    }
    return resolved
}
