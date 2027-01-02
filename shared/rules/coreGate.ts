// コアを取り除く問い合わせと、コスト支払い計画の共有判定（#1529 PR2）。
// サーバー（GameState）とクライアント（GameView）が同じ Board で同じ答えを出すため、
// 解決中の一時状態（currentEffectSource）は EffectSourceContext で明示的に渡す。
// 起動能力の宣言時点では未設定＝undefined で、ボタン表示と validateActivateAbility が一致する。
import { nexusKindRules } from "./grandwalker"
import { isAttacking } from "./battleSides"
import type { CardInstance, CardType, PaySource, PlayerId } from "../../server/src/type"
import type { CoresProtectedRule } from "../../server/src/types/coresProtected"
import type { Board, BoardPlayer, EffectSourceContext } from "../board"
import { card, isTokenCard } from "../cardDb"
import { noteCoverage } from "../coverage"
import { checkAuraCondition } from "./bp"
import { activeConstraintsWithSource, hasGlobalConstraint, soulCoreToTrashBlocked, sourceCardTypeOf, timedRecordsFor, timedRecordsOn } from "./constraints"
import { entryActive } from "./effectStop"
import { instKind, battlers, currentLevel, effectSources, instColors, instLevels, instMinLevelCores, KEYWORDS } from "./level"
import { spiritHasKeywordOrLabel } from "./keywordState"
import type { Pierce } from "./pierce"
import { pierces } from "./pierce"
import { boardResistanceAgainst, continuousEffectReaches, effectSourceTypeMatches } from "./resistance"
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
    pierce?: Pierce
    toReserve?: true
    soulMode?: "normalOnly" | "soulOnly" | "any"
}

export type CoreRemovalCapacity = {
    normal: number
    soul: boolean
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
    return isTokenCard(inst.cardId) && inst.bunshinOf === undefined && inst.faceDownCardId === undefined
}

function coreFloorOwnNamedFor(board: Board, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    if (ownerPid === undefined || actorPid === undefined || actorPid === ownerPid) return 0
    let floor = 0
    for (const source of battlers(board.players[ownerPid])) {
        if (pierces(pierce, null, card(source.cardId).type)) continue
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

function coreFloorBlockingKeywordFor(board: Board, inst: CardInstance, pierce?: Pierce): number {
    if (board.battle?.blockerInstanceId !== inst.instanceId) return 0
    let floor = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const attacker = battlers(board.players[pid]).find((s) => s.instanceId === board.battle?.attackerInstanceId)
        if (!attacker || battlers(board.players[pid]).some((s) => s.instanceId === inst.instanceId)) continue
        for (const source of effectSources(board, pid)) {
            if (pierces(pierce, null, card(source.cardId).type)) continue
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

function coreFloorByCostFor(board: Board, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    const isUltimate = instKind(inst) === "ultimate"
    let floor = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            if (pierces(pierce, null, card(source.cardId).type)) continue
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
                if (effect.constraint.byOwnerOnly && (actorPid === undefined || actorPid !== pid)) continue
                if (!matchesTarget(board, ownerPid ?? pid, inst, effect.constraint.filter, source.instanceId)) continue
                noteCoverage(effect, "globalConstraint")
                floor = Math.max(floor, effect.constraint.floor ?? instMinLevelCores(inst))
            }
        }
    }
    return floor
}

export function coreFloorFor(board: Board, inst: CardInstance, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    if (leavesNothingBehind(inst)) return coreFloorOwnNamedFor(board, inst, ownerPid, actorPid, pierce)
    const cardType = card(inst.cardId).type
    if (cardType === "ultimate") return coreFloorByCostFor(board, inst, ownerPid, actorPid, pierce)
    if (cardType !== "spirit") return 0
    return Math.max(
        coreFloorByCostFor(board, inst, ownerPid, actorPid, pierce),
        coreFloorBlockingKeywordFor(board, inst, pierce),
        coreFloorOwnNamedFor(board, inst, ownerPid, actorPid, pierce),
        opponentSpiritCoreFloorByOpponentFor(board, ownerPid, actorPid, pierce),
        allSpiritCoreFloorFor(board, ownerPid, pierce),
    )
}

// C16B-1（CB16-041 Lv2）：指定側のスピリットすべてのコアは、効果・コスト支払い・コア移動すべてで floor 個より少なくならない
function allSpiritCoreFloorFor(board: Board, ownerPid?: PlayerId, pierce?: Pierce): number {
    if (ownerPid === undefined) return 0
    let floor = 0
    for (const controllerPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, controllerPid)) {
            if (pierces(pierce, null, card(source.cardId).type)) continue
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "allSpiritCoreFloor") continue
                const s = effect.constraint.side
                if (s === "own" && ownerPid !== controllerPid) continue
                if (s === "opponent" && ownerPid === controllerPid) continue
                if (!entryActive(board, controllerPid, source, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && controllerPid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && controllerPid === board.turnPlayer) continue
                noteCoverage(effect, "globalConstraint")
                floor = Math.max(floor, effect.constraint.floor)
            }
        }
    }
    return floor
}

// F55A-18（BS55-028）：発生源の持ち主から見た相手のスピリットのコアは、相手自身による操作（効果・支払い・コア移動すべて）で floor 個より少なくならない
function opponentSpiritCoreFloorByOpponentFor(board: Board, ownerPid?: PlayerId, actorPid?: PlayerId, pierce?: Pierce): number {
    if (ownerPid === undefined || actorPid === undefined || actorPid !== ownerPid) return 0
    const controllerPid: PlayerId = ownerPid === "p1" ? "p2" : "p1"
    let floor = 0
    for (const source of effectSources(board, controllerPid)) {
        if (pierces(pierce, null, card(source.cardId).type)) continue
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentSpiritCoreFloorByOpponent") continue
            if (!entryActive(board, controllerPid, source, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn === "own" && controllerPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && controllerPid === board.turnPlayer) continue
            noteCoverage(effect, "globalConstraint")
            floor = Math.max(floor, effect.constraint.floor)
        }
    }
    return floor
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

function isInCurrentBattle(board: Board, inst: CardInstance): boolean {
    return board.battle !== null && (isAttacking(board, inst.instanceId) || board.battle.blockerInstanceId === inst.instanceId)
}

export function effectSourceKeywordMatches(effectSource: EffectSourceContext | undefined, contains: string): boolean {
    if (effectSource?.cardId === undefined || effectSource.effectDefId === undefined) return false
    const def = card(effectSource.cardId).effects.find((e) => e.id === effectSource.effectDefId)
    if (def === undefined || !("keyword" in def) || def.keyword === undefined) return false
    return KEYWORDS[def.keyword].label.includes(contains)
}

function protectionFloors(board: Board, a: CoreRemovalAttempt, numericOnly: boolean, effectSource?: EffectSourceContext): { allFloor: number | null; normalFloor: number | null } {
    const { ownerPid, target } = a
    const normalHave = normalCoresOn(board.players[ownerPid], target)
    let allFloor: number | null = null
    let normalFloor: number | null = null
    const see = (r: CoresProtectedRule) => {
        if (numericOnly && r.leaveAtLeast === undefined) return
        if (!ruleBlocks(r, a)) return
        if (r.exceptSoulCore === true) {
            const f = r.leaveAtLeast ?? normalHave
            if (normalFloor === null || f > normalFloor) normalFloor = f
            return
        }
        const f = r.leaveAtLeast ?? target.cores
        if (allFloor === null || f > allFloor) allFloor = f
    }
    const effPierce = a.cause === "effect" ? a.pierce : undefined
    for (const { constraint: c, sourceInstanceId } of activeConstraintsWithSource(board, ownerPid, target)) {
        if (c.type === "coresProtected" && !pierces(effPierce, null, sourceCardTypeOf(board, ownerPid, sourceInstanceId))) see(c)
    }
    for (const r of timedRecordsOn(board, target)) {
        if (pierces(effPierce, null, r.sourceType)) continue
        for (const c of r.content) {
            if (c.type === "coresProtected" && c.battle === undefined) see(c)
        }
    }
    if (board.battle?.blockerInstanceId === target.instanceId) {
        for (const r of board.timedEffects) {
            if (r.target.kind !== "battle" || pierces(effPierce, null, r.sourceType)) continue
            for (const c of r.content) {
                if (c.type === "coresProtected") see(c)
            }
        }
    }
    const targetIsNexus = board.players[ownerPid].field.nexuses.some((n) => n.instanceId === target.instanceId)
    const targetIsGrandwalker = board.players[ownerPid].field.grandwalkers.some((n) => n.instanceId === target.instanceId)
    const targetIsCreationStone = board.players[ownerPid].field.creationStones.some((n) => n.instanceId === target.instanceId)
    for (const r of timedRecordsFor(board, ownerPid)) {
        if (pierces(effPierce, null, r.sourceType)) continue
        for (const c of r.content) {
            if (c.type !== "coresProtected" || !("scope" in c)) continue
            if (c.scope === "allField") {
                if (targetIsGrandwalker || targetIsCreationStone) continue
                if (targetIsNexus && !c.includeNexuses) continue
                see(c)
                continue
            }
            if (c.scope === "opponentFieldAndGrandwalkers") {
                if (targetIsCreationStone) continue
                if (c.onlyOpponentOfSource === true && a.actorPid === r.ownerPid) continue
                if (
                    c.armorChecked === true &&
                    !continuousEffectReaches(board, ownerPid, target, {
                        pid: r.ownerPid,
                        type: r.sourceType ?? "spirit",
                        colors: r.sourceColors ?? [],
                        ...(r.sourceInstanceId !== undefined ? { instanceId: r.sourceInstanceId } : {}),
                        ...(r.sourceCardId !== undefined ? { cardId: r.sourceCardId } : {}),
                    })
                )
                    continue
                see(c)
            }
        }
    }
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(board, sourcePid)) {
            if (pierces(effPierce, null, card(inst.cardId).type)) continue
            const level = currentLevel(inst).level
            for (const effect of card(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coresProtected") continue
                const c = effect.constraint
                // 創界神・創界石ネクサスは「ネクサス」に含まれない（Q12373・Q1376）。includeGrandwalkers:true のときだけ創界神を対象にする（WSB-10・BS49-082-2）
                if (targetIsCreationStone) continue
                if (targetIsGrandwalker && !("includeGrandwalkers" in c && c.includeGrandwalkers === true)) continue
                // globalConstraint の coresProtected は通常スピリット/アルティメット対象（includeNexuses:true のときだけ通常ネクサスも含む。F3435-17・BSC35-020）
                if (targetIsNexus && !("includeNexuses" in c && c.includeNexuses === true)) continue
                if ("excludeUltimates" in c && c.excludeUltimates === true && instKind(target) === "ultimate") continue
                if (!entryActive(board, sourcePid, inst, effect, level)) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== board.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === board.turnPlayer) continue
                if (effect.condition !== undefined && !checkAuraCondition(board, sourcePid, effect.condition, inst, card(inst.cardId).type)) continue
                if (c.side === "own" && ownerPid !== sourcePid) continue
                if (c.side === "opponent" && ownerPid === sourcePid) continue
                if (c.battle === "participants" && !isInCurrentBattle(board, target)) continue
                // 効果名に「界放」を含む効果は除外する（WSB-10・BS49-082-2）
                if ("exceptKeywordNameContains" in c && c.exceptKeywordNameContains !== undefined && a.cause === "effect" && effectSourceKeywordMatches(effectSource, c.exceptKeywordNameContains)) {
                    continue
                }
                // BSC32-003：取り除く側が発生源の持ち主の相手のときだけ止め、対象がこの効果を受けない
                // （【重装甲：緑】等。Q12221）なら止めない。破壊時コアのリザーブ行きはこの入口を通らない（Q12223）
                if (c.onlyOpponentOfSource === true && a.actorPid === sourcePid) continue
                if (
                    c.armorChecked === true &&
                    !continuousEffectReaches(board, ownerPid, target, {
                        pid: sourcePid,
                        type: card(inst.cardId).type,
                        colors: instColors(inst),
                        instanceId: inst.instanceId,
                        cardId: inst.cardId,
                    })
                )
                    continue
                if (c.filter !== undefined && !matchesTarget(board, sourcePid, target, c.filter, inst.instanceId)) continue
                if (numericOnly && c.leaveAtLeast === undefined) continue
                if (!ruleBlocks(c, a)) continue
                noteCoverage(effect, "globalConstraint")
                see(c)
            }
        }
    }
    return { allFloor, normalFloor }
}

// 創界神ネクサス上のコア移動が globalConstraint coresProtected（includeGrandwalkers:true）または効果耐性（F5253-13）で止められているか（WSB-10・BS49-082-2）
export function grandwalkerCoresProtected(
    board: Board,
    gwOwner: PlayerId,
    gw: CardInstance,
    actorPid: PlayerId,
    cause: "effect" | "cost",
    effectSource?: EffectSourceContext,
): boolean {
    if (gw.cores <= 0) return false
    if (cause === "effect" && effectSource?.unpreventableByOpponent === true && effectSource.pid === actorPid && actorPid !== gwOwner) return false
    if (
        cause === "effect" &&
        actorPid !== gwOwner &&
        boardResistanceAgainst(board, gwOwner, gw, {
            op: "coreRemove",
            scope: "targeted",
            actorPid,
            ...(effectSource?.type !== undefined ? { sourceType: effectSource.type } : {}),
            ...(effectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: effectSource.extraSourceTypes } : {}),
            ...(effectSource?.colors !== undefined ? { sourceColors: effectSource.colors } : {}),
            ...(effectSource?.instanceId !== undefined ? { sourceInstanceId: effectSource.instanceId } : {}),
            ...(effectSource?.cardId !== undefined ? { sourceCardId: effectSource.cardId } : {}),
            ...(effectSource?.burst === true ? { burst: true } : {}),
        }) !== null
    ) {
        return true
    }
    const floors = protectionFloors(board, { ownerPid: gwOwner, target: gw, amount: gw.cores, cause, actorPid }, false, effectSource)
    return floors.allFloor !== null || (floors.normalFloor !== null && normalCoresOn(board.players[gwOwner], gw) > 0)
}

export function coreProtectionFloor(board: Board, a: CoreRemovalAttempt): number | null {
    const { allFloor, normalFloor } = protectionFloors(board, a, false)
    if (a.soulMode === "soulOnly") return allFloor
    if (allFloor !== null) return allFloor
    return normalFloor
}

export function coreProtectionLeaveFloor(board: Board, a: CoreRemovalAttempt): number {
    return protectionFloors(board, a, true).allFloor ?? 0
}

export function coreProtectedBy(board: Board, a: CoreRemovalAttempt): boolean {
    return coreProtectionFloor(board, a) !== null
}

function coreRemovalBounds(board: Board, a: CoreRemovalAttempt, effectSource?: EffectSourceContext): { normal: number; soul: boolean; total: number } {
    if (a.extraSourceTypes === undefined && a.sourceType !== undefined && effectSource?.type === a.sourceType && effectSource.extraSourceTypes !== undefined) {
        a = { ...a, extraSourceTypes: effectSource.extraSourceTypes }
    }
    const { ownerPid, target, cause, actorPid } = a
    const player = board.players[ownerPid]
    const hasSoul = soulCoreOnInstance(player, target.instanceId)
    const normalHave = normalCoresOn(player, target)
    const have = Math.max(0, Math.min(a.amount, target.cores))
    if (have === 0 || !nexusKindRules(target.cardId).coresMovable) return { normal: 0, soul: false, total: 0 }
    if (cause === "effect" && (pierces(a.pierce, null) || (effectSource?.unpreventableByOpponent === true && effectSource.pid === actorPid && actorPid !== ownerPid))) {
        return { normal: Math.min(have, normalHave), soul: hasSoul, total: have }
    }
    let totalCap = Math.max(0, Math.min(have, target.cores - coreFloorFor(board, target, ownerPid, actorPid, cause === "effect" ? a.pierce : undefined)))
    const { allFloor, normalFloor } = protectionFloors(board, a, false, effectSource)
    if (allFloor !== null) totalCap = Math.min(totalCap, Math.max(0, target.cores - allFloor))
    if (cause !== "effect" && instKind(target) === "spirit" && hasGlobalConstraint(board, "noCoreZeroOutsideEffect")) {
        totalCap = Math.min(totalCap, Math.max(0, target.cores - 1))
    }
    const normalCapByRule = normalFloor !== null ? Math.max(0, normalHave - normalFloor) : normalHave
    const normal = Math.min(totalCap, normalHave, normalCapByRule)
    const soul = hasSoul && totalCap >= 1
    const total = Math.min(totalCap, normal + (soul ? 1 : 0))
    return { normal, soul, total }
}

export function coreRemovalCapacity(board: Board, a: CoreRemovalAttempt, effectSource?: EffectSourceContext): CoreRemovalCapacity {
    const { normal, soul } = coreRemovalBounds(board, a, effectSource)
    return { normal, soul }
}

export function coreRemovalAllowed(board: Board, a: CoreRemovalAttempt, effectSource?: EffectSourceContext): number {
    const bounds = coreRemovalBounds(board, a, effectSource)
    if (a.soulMode === "normalOnly") return bounds.normal
    if (a.soulMode === "soulOnly") return bounds.soul ? Math.min(a.amount, 1) : 0
    return bounds.total
}

export function costRemovalAllowedOn(board: Board, pid: PlayerId, inst: CardInstance): number {
    return coreRemovalAllowed(board, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid })
}

export function costSpendableOn(board: Board, pid: PlayerId, inst: CardInstance): number {
    return coreRemovalCapacity(board, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid }).normal
}

export function costSpendableField(board: Board, pid: PlayerId): number {
    const f = board.players[pid].field
    return [...battlers(board.players[pid]), ...f.nexuses].reduce((sum, i) => sum + costRemovalAllowedOn(board, pid, i), 0)
}

// 発生源自身からは keepCores 個を下回って取れない支払い制限（「召喚し、このスピリットを戻す」の
// 同時解決で、発生源の Lv が効果の必要 Lv を下回る取り方をしない。BSC18-028・2026-12-19 ユーザー裁定）
export type SourceCoreKeep = { instanceId: string; keepCores: number }

// fieldCap＝フィールドのコアを使える上限（【音速】の置くコア＋余分コスト。#2538）。省略時は上限なし
export function autoPayPlan(board: Board, pid: PlayerId, need: number, keepLevel1 = false, keepAlive?: "current" | "lv1", sourceKeep?: SourceCoreKeep, soulAsMaintain = false, fieldCap?: number): { paySources: PaySource[]; soulFromReserve: boolean } | null {
    const player = board.players[pid]
    let rest = need - Math.max(0, normalReserveOf(player))
    let fieldLeft = fieldCap ?? Infinity
    const paySources: PaySource[] = []
    const battlerList = battlers(player)
    const fieldInsts = [...player.field.nexuses, ...[...battlerList].sort((a, b) => b.cores - a.cores)]
    for (const inst of fieldInsts) {
        if (rest <= 0) break
        const normalAllowed = coreRemovalCapacity(board, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid }).normal
        const keepFloor = keepAlive === "current" ? instLevels(inst).reduce((m, l) => (l.cores <= inst.cores ? Math.max(m, l.cores) : m), 0) : instMinLevelCores(inst)
        const spare = keepAlive !== undefined && !isTrashWaiting(inst) ? inst.cores - keepFloor : keepLevel1 && battlerList.some((s) => s.instanceId === inst.instanceId) && !isTrashWaiting(inst) ? inst.cores - instMinLevelCores(inst) : Infinity
        const sourceCap = sourceKeep !== undefined && inst.instanceId === sourceKeep.instanceId ? Math.max(0, inst.cores - sourceKeep.keepCores) : Infinity
        const take = Math.min(rest, normalAllowed, spare, sourceCap, fieldLeft)
        if (take <= 0) continue
        paySources.push({ instanceId: inst.instanceId, count: take })
        rest -= take
        fieldLeft -= take
    }
    // opponentNoSoulCoreToTrash（BS49-073・BS51-075）：[ソウルコア]がトラッシュ行きになる計画は作らない。
    // soulAsMaintain（置くコアに回る計画）のときだけ使える
    const soulUsable = soulAsMaintain || !soulCoreToTrashBlocked(board, pid)
    let soulFromReserve = false
    if (rest > 0 && soulUsable && soulCoreInReserve(player)) {
        soulFromReserve = true
        rest -= 1
    }
    if (rest > 0 && soulUsable && player.soulCore?.zone === "instance") {
        const hostId = player.soulCore.instanceId
        const host = fieldInsts.find((i) => i.instanceId === hostId)
        if (host) {
            const taken = paySources.find((src) => src.instanceId === hostId)?.count ?? 0
            const bounds = coreRemovalBounds(board, { ownerPid: pid, target: host, amount: host.cores, cause: "cost", actorPid: pid })
            const keepFloor = keepAlive === "current" ? instLevels(host).reduce((m, l) => (l.cores <= host.cores ? Math.max(m, l.cores) : m), 0) : instMinLevelCores(host)
            const keepOk = (isTrashWaiting(host) || (keepAlive === undefined && !(keepLevel1 && battlerList.some((s) => s.instanceId === host.instanceId))) || host.cores - (taken + 1) >= keepFloor) && (sourceKeep === undefined || hostId !== sourceKeep.instanceId || host.cores - (taken + 1) >= sourceKeep.keepCores)
            if (keepOk && bounds.soul && taken + 1 <= bounds.total && fieldLeft >= 1) {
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

export function costPayPlan(board: Board, pid: PlayerId, need: number, sourceKeep?: SourceCoreKeep, soulAsMaintain = false, fieldCap?: number): { paySources: PaySource[]; soulFromReserve: boolean } | null {
    return autoPayPlan(board, pid, need, true, undefined, sourceKeep, soulAsMaintain, fieldCap) ?? autoPayPlan(board, pid, need, false, undefined, sourceKeep, soulAsMaintain, fieldCap)
}

export function summonPayPlan(board: Board, pid: PlayerId, need: number, reserveOnly = false, requireSoulForCost = false, sourceKeep?: SourceCoreKeep, maintainCores = 0, fieldCap?: number): { paySources: PaySource[]; soulFromReserve: boolean } | null {
    if (requireSoulForCost) {
        // [ソウルコア]をコストとしてトラッシュに置く召喚は opponentNoSoulCoreToTrash で止まる
        if (soulCoreToTrashBlocked(board, pid)) return null
        if (need < 1) return null
        const player = board.players[pid]
        if (soulCoreInReserve(player)) {
            const rest = summonPayPlan(board, pid, need - 1, reserveOnly, false, sourceKeep, 0, fieldCap)
            return rest ? { paySources: rest.paySources, soulFromReserve: true } : null
        }
        if (reserveOnly || (fieldCap !== undefined && fieldCap < 1) || player.soulCore === null || player.soulCore === undefined || player.soulCore.zone !== "instance") return null
        const scId = player.soulCore.instanceId
        // [ソウルコア]が発生源の上にあるとき、それを取る取り方は下限を割るなら使えない
        const scInst = [...battlers(player), ...player.field.nexuses].find((i) => i.instanceId === scId)
        if (!scInst || !coreRemovalCapacity(board, { ownerPid: pid, target: scInst, amount: 1, cause: "cost", actorPid: pid }).soul) return null
        if (sourceKeep !== undefined && scId === sourceKeep.instanceId && scInst.cores - 1 < sourceKeep.keepCores) return null
        const base = costPayPlan(board, pid, need, sourceKeep, false, fieldCap)
        if (!base) return null
        const hit = base.paySources.find((p) => p.instanceId === scId)
        if (hit) {
            return { paySources: base.paySources.map((p) => (p.instanceId === scId ? { ...p, includeSoulCore: true } : p)), soulFromReserve: false }
        }
        const rest = costPayPlan(board, pid, need - 1, sourceKeep !== undefined && scId === sourceKeep.instanceId ? { ...sourceKeep, keepCores: sourceKeep.keepCores + 1 } : sourceKeep, false, fieldCap === undefined ? undefined : fieldCap - 1)
        if (!rest) return null
        const exist = rest.paySources.find((p) => p.instanceId === scId)
        const paySources = exist
            ? rest.paySources.map((p) => (p.instanceId === scId ? { ...p, count: p.count + 1, includeSoulCore: true } : p))
            : [{ instanceId: scId, count: 1, includeSoulCore: true }, ...rest.paySources]
        return { paySources, soulFromReserve: false }
    }
    if (reserveOnly) return normalReserveOf(board.players[pid]) >= need ? { paySources: [], soulFromReserve: false } : null
    return costPayPlan(board, pid, need, sourceKeep, maintainCores >= 1, fieldCap)
}

