// 「カードを動かす」（moveCards）の共有成立判定（shared/rules/payResolve.ts から切り出し）
import type { CardInstance, CardType, Color, MoveCardsAction, PlayerId } from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { deckCountOf, tegamotoFaceDownCountOf } from "../board"
import { card } from "../cardDb"
import { zoneCardCostAs } from "../cost"
import { grantedZoneNames, matchesPick } from "./cardPick"
import { cardSelfImmuneInZone } from "./cardSelfImmunity"
import { tegamotoImmuneFor } from "./tegamotoImmunity"
import { canDiscardHand, ownCantReturnFromTrashToHand } from "./constraints"
import { grandwalkerPaySources, isEffectPayPaid } from "./effectPay"
import { handGainCapFor, handGainDenial, ownHandDiscardModFor } from "./handGate"
import { handImmuneFor } from "./handImmunity"
import { keywordSummonPayRewrite, keywordSummonPayRewriteKeyword } from "./keywordSummonPayRewrite"
import { battlers, isTrashCardProtected } from "./level"
import { effectSummonPayable, fchangeCostAs, isTrashReturnToDeckBlocked, placeDenial, summonDenial } from "./summonGate"
import { opponentOf, type PayJudgeContext } from "./targetCandidates"
import { cardNameIs, trashCardNameMatches } from "./targetFilter"

function countedAmountShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    base: number,
    counter: Parameters<NonNullable<PayJudgeContext["counted"]>>[0],
    ctx?: PayJudgeContext,
    countMax?: number,
): number {
    return ctx?.counted ? ctx.counted(counter, self, base, countMax) : base
}

function effectiveFrom(action: MoveCardsAction): MoveCardsAction["from"] | "tegamoto" | "burst" {
    return action.pendingZone ?? action.from
}

function zoneCardsOf(player: BoardPlayer, from: string, selfCardId?: string): string[] {
    return from === "hand" ? (player.hand ?? []) : from === "tegamoto" ? player.tegamoto : from === "tegamotoFaceDown" ? (player.tegamotoFaceDown ?? []) : from === "burst" ? (player.burstSet && selfCardId !== undefined ? [selfCardId] : []) : player.trashCards
}

function sameNameOnFieldShared(board: Board, pid: PlayerId, id: string): boolean {
    const c = card(id)
    return battlers(board.players[pid]).some((s) => card(s.cardId).type === c.type && cardNameIs(s, c.name))
}

export function moveCardCandidatesShared(
    board: Board,
    owner: PlayerId,
    action: MoveCardsAction,
    targetInstanceId?: string,
    selfCardId?: string,
    ctx?: PayJudgeContext,
): number[] {
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    const player = board.players[zonePid]
    const from = effectiveFrom(action)
    if (action.dest === "hand" && (from === "tegamoto" || from === "tegamotoFaceDown")) {
        if (handGainDenial(board, { pid: zonePid, from: "tegamoto", cause: "effect", actorPid: owner }, ctx?.effectSource) !== null) return []
    }
    const zone = zoneCardsOf(player, from, selfCardId)
    const { name, nameIncludes, ...pickRest } = action.pick ?? {}
    const nameNeedles = nameIncludes === undefined ? undefined : Array.isArray(nameIncludes) ? nameIncludes : [nameIncludes]
    const nameOk = (id: string): boolean => {
        if (name !== undefined) {
            const granted = grantedZoneNames(board, zonePid, id)
            const exactHit = (from === "trash" ? trashCardNameMatches(id, name, board, true) : card(id).name === name) || granted.includes(name)
            if (!exactHit) return false
        }
        if (nameNeedles === undefined) return true
        const granted = grantedZoneNames(board, zonePid, id)
        return nameNeedles.some((n) => (from === "trash" ? trashCardNameMatches(id, n, board) : card(id).name.includes(n)) || granted.some((g) => g.includes(n)))
    }
    const zoneCardCost = (id: string): number =>
        from === "hand" || from === "trash" || from === "tegamoto" ? zoneCardCostAs(board, zonePid, card(id), from) ?? card(id).cost : card(id).cost
    const fchangeAsCostMatches = (id: string): boolean => {
        if (!(action.dest === "summon" || action.dest === "summonOrPlace") || action.summonedBy !== "fchange") return false
        const asCost = fchangeCostAs(board, zonePid, id)
        return asCost !== undefined && matchesPick(id, pickRest, asCost, selfCardId, undefined, undefined, from === "hand" ? "hand" : undefined)
    }
    const countedForCondition = ctx?.counted
        ? (counter: Parameters<NonNullable<PayJudgeContext["counted"]>>[0]) => ctx.counted!(counter, null, 1)
        : undefined
    // server の moveCardCandidates と同じ：「召喚/配置」はネクサスなら配置・それ以外なら召喚として判定し、マジックは候補にしない
    const destFor = (id: string): typeof action.dest => (action.dest === "summonOrPlace" ? (card(id).type === "nexus" ? "placeNexus" : "summon") : action.dest)
    return zone
        .map((id, j) => ({ id, j }))
        .filter(
            ({ id }) =>
                (from === "burst"
                    ? id === selfCardId
                    : (matchesPick(id, pickRest, from === "hand" || from === "trash" || from === "tegamoto" ? zoneCardCost(id) : undefined, selfCardId, board, zonePid, from === "hand" ? "hand" : undefined) ||
                          fchangeAsCostMatches(id)) &&
                      nameOk(id)) &&
                (!action.unlessSameNameOnField || !sameNameOnFieldShared(board, owner, id)) &&
                (!(action.dest === "summon" || action.dest === "summonOrPlace") ||
                    destFor(id) !== "summon" ||
                    (card(id).type !== "magic" && card(id).type !== "nexus" && !summonDenial(
                        board,
                        {
                            pid: owner,
                            cardId: id,
                            from: from === "hand" ? "hand" : from === "deck" ? "deck" : from === "tegamoto" ? "tegamoto" : from === "burst" ? "burst" : "trash", ...(from === "burst" ? { viaBurstAction: true as const } : {}),
                            cause: "effect",
                            mayCombine: true,
                            ...(isEffectPayPaid(action.pay) ? { paid: true as const } : {}),
                            ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
                            ...("ignoreSummonCondition" in action && action.ignoreSummonCondition ? { ignoreCondition: true as const } : {}),
                        },
                        ctx?.effectSource,
                        countedForCondition,
                    ))) &&
                (destFor(id) !== "placeNexus" || placeDenial(id, isEffectPayPaid(action.pay)) === null) &&
                (!action.onlyEventCard || id === targetInstanceId) &&
                (!action.onlySelfCard || id === selfCardId) &&
                (!action.onlyCardIds || action.onlyCardIds.includes(id)) &&
                (from !== "trash" || !isTrashCardProtected(id, board, zonePid, owner, selfCardId ?? null)) &&
                (from !== "trash" || action.dest !== "hand" || !ownCantReturnFromTrashToHand(board, zonePid, id)) &&
                (from !== "trash" || (action.dest !== "deckTop" && action.dest !== "deckBottom") || !isTrashReturnToDeckBlocked(board, zonePid, id, owner)) &&
                (from !== "tegamoto" || !tegamotoImmuneFor(board, zonePid, owner, { kind: "card", cardId: id, faceDown: false })) &&
                (from !== "tegamotoFaceDown" || !tegamotoImmuneFor(board, zonePid, owner, { kind: "card", faceDown: true })),
        )
        .map(({ j }) => j)
}

function fieldMagicCandidatesShared(board: Board, owner: PlayerId, action: MoveCardsAction, selfCardId?: string): CardInstance[] {
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    return board.players[zonePid].field.magics.filter(
        (m) =>
            matchesPick(m.cardId, action.pick, undefined, selfCardId, board, zonePid) &&
            !(action.dest === "trash" && cardSelfImmuneInZone(board, zonePid, m.cardId, "fieldMagic", owner)),
    )
}

export function moveCardsPayableShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: MoveCardsAction,
    srcType: CardType | undefined,
    srcColors?: Color[],
    ctx?: PayJudgeContext,
): boolean {
    if (action.upTo && typeof action.count === "number" && action.from === "hand" && action.dest === "trash") return true
    const hasMinCount = "minCount" in action && action.minCount !== undefined
    if (action.upTo && !hasMinCount && (action.count === "all" || !(action.dest === "summon" || action.dest === "placeNexus" || action.dest === "cast"))) {
        return action.count === "all"
    }
    // 相手の手札が効果を受けない間は払えない（CB07-040 Q13494：破棄できず、else のドローになる）
    if (action.from === "hand" && action.side === "opponent" && handImmuneFor(board, opponentOf(owner), srcType)) return false
    if (action.from === "hand" && action.dest === "trash" && action.alsoFrom === undefined && !canDiscardHand(board, action.side === "opponent" ? opponentOf(owner) : owner)) return false
    const gwPay = grandwalkerPaySources(board, owner, action.pay)
    if (gwPay !== null && gwPay.length === 0) return false
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    if (
        (action.from === "trash" || action.from === "deck" || action.from === "tegamoto" || action.from === "fieldMagic") &&
        action.dest === "hand" &&
        action.alsoFrom === undefined
    ) {
        const q = { pid: zonePid, cause: "effect" as const, actorPid: owner, srcColors, srcType }
        if (handGainDenial(board, action.from === "trash" ? { ...q, from: action.from, cardId: null } : { ...q, from: action.from }, ctx?.effectSource)) {
            return false
        }
        const cap = handGainCapFor(board, { pid: zonePid, from: action.from, cause: "effect", srcType }, ctx?.effectSource)
        if (cap !== undefined && typeof action.count === "number" && !action.upTo && cap < action.count) {
            return false
        }
    }
    if (action.from === "deck" && (action.dest === "excluded" || action.dest === "tegamotoFaceDown")) {
        const need = typeof action.count === "number" ? action.count : 1
        return need >= 1 && deckCountOf(board.players[zonePid]) >= need
    }
    if (action.from === "tegamotoFaceDown" && action.dest === "excluded") {
        if (tegamotoImmuneFor(board, zonePid, owner, { kind: "card", faceDown: true })) return false
        const need = typeof action.count === "number" ? action.count : 1
        return need >= 1 && tegamotoFaceDownCountOf(board.players[zonePid]) >= need
    }
    const handAllowed = !(action.from === "hand" && action.dest === "trash" && !canDiscardHand(board, zonePid))
    if ("picks" in action && action.picks !== undefined && action.picksOptional === true && action.dest === "summon") {
        const { picks, picksOptional: _po, ...rest } = action
        return picks.some((p) => moveCardCandidatesShared(board, owner, { ...rest, pick: p }, undefined, self?.cardId, ctx).length >= 1 || (action.alsoFrom !== undefined && moveCardCandidatesShared(board, owner, { ...rest, pick: p, pendingZone: action.alsoFrom } as MoveCardsAction, undefined, self?.cardId, ctx).length >= 1))
    }
    if ("picks" in action && action.picks !== undefined && "requireAllPicks" in action && action.requireAllPicks === true && action.dest === "summon") {
        const { picks, requireAllPicks: _rap, ...rest } = action
        const slotKeys = picks.map((p) => {
            const primary = moveCardCandidatesShared(board, owner, { ...rest, pick: p }, undefined, self?.cardId, ctx).map((i) => `p:${i}`)
            const also = action.alsoFrom !== undefined
                ? moveCardCandidatesShared(board, owner, { ...rest, pick: p, pendingZone: action.alsoFrom } as MoveCardsAction, undefined, self?.cardId, ctx).map((i) => `a:${i}`)
                : []
            return [...primary, ...also]
        })
        const matchAll = (start: number, used: Set<string>): boolean => {
            if (start >= slotKeys.length) return true
            for (const key of slotKeys[start]!) {
                if (used.has(key)) continue
                used.add(key)
                if (matchAll(start + 1, used)) {
                    used.delete(key)
                    return true
                }
                used.delete(key)
            }
            return false
        }
        return matchAll(0, new Set())
    }
    const alsoList = action.alsoFrom === undefined ? [] : Array.isArray(action.alsoFrom) ? action.alsoFrom : [action.alsoFrom]
    const primaryCands =
        action.from === "fieldMagic"
            ? []
            : handAllowed
              ? moveCardCandidatesShared(board, owner, action, undefined, self?.cardId, ctx)
              : []
    const alsoCandsList: { zone: string; indices: number[] }[] = alsoList.map((z) => ({
        zone: z,
        indices:
            z === "tegamotoFaceDown"
                ? (tegamotoImmuneFor(board, zonePid, owner, { kind: "card", faceDown: true }) ? [] : Array.from({ length: tegamotoFaceDownCountOf(board.players[zonePid]) }, (_, j) => j))
                : action.from !== "fieldMagic" && z !== "fieldMagic"
                  ? moveCardCandidatesShared(board, owner, { ...action, pendingZone: z } as MoveCardsAction, undefined, self?.cardId, ctx)
                  : [],
    }))
    const alsoFieldMagicCount =
        alsoList.includes("fieldMagic") && action.from !== "fieldMagic" ? fieldMagicCandidatesShared(board, owner, action, self?.cardId).length : 0
    const found =
        action.from === "fieldMagic"
            ? fieldMagicCandidatesShared(board, owner, action, self?.cardId).length +
              (alsoList.includes("trash") ? moveCardCandidatesShared(board, owner, { ...action, from: "trash" }, undefined, undefined, ctx).length : 0)
            : primaryCands.length + alsoCandsList.reduce((sum, item) => sum + item.indices.length, 0) + alsoFieldMagicCount
    if (action.count === "all" || action.costBudget !== undefined || action.dest === "summon" || action.dest === "placeNexus" || action.dest === "cast") {
        if (found >= 1) {
            // 召喚をコストにする pay（BS53-CP05「召喚することで回復する」）は、候補がいるだけでは払えない。
            // 召喚コスト＋維持コアを払える候補が1枚も無ければ成立しない（払えないのに then だけ解決しない）
            if (action.dest !== "summon") return true
            const zoneOf = (z: string): "hand" | "trash" | "tegamoto" => (z === "hand" ? "hand" : z === "trash" ? "trash" : "tegamoto")
            const primaryZone = zoneCardsOf(board.players[zonePid], effectiveFrom(action), self?.cardId)
            const candidates: { id: string; zone: "hand" | "trash" | "tegamoto" }[] = primaryCands
                .map((j) => primaryZone[j])
                .filter((id): id is string => id !== undefined)
                .map((id) => ({ id, zone: zoneOf(effectiveFrom(action)) }))
            for (const item of alsoCandsList) {
                const zone = zoneCardsOf(board.players[zonePid], item.zone, self?.cardId)
                for (const j of item.indices) {
                    const id = zone[j]
                    if (id !== undefined) candidates.push({ id, zone: zoneOf(item.zone) })
                }
            }
            return candidates.some((c) => effectSummonPayable(board, owner, card(c.id), action.pay, self, c.zone))
        }
        const rwKey = action.from === "hand" && action.dest === "summon" && action.pay === "free" ? keywordSummonPayRewriteKeyword(action.summonedBy) : null
        const rw = rwKey === "shinka" || rwKey === "choshinka" ? keywordSummonPayRewrite(board, owner, rwKey) : null
        return rw !== null && moveCardCandidatesShared(board, owner, { ...action, pay: rw.pay } as MoveCardsAction, undefined, self?.cardId, ctx).length >= 1
    }
    const need =
        action.upTo && hasMinCount
            ? (action as { minCount: number }).minCount
            : action.countCounter !== undefined
              ? countedAmountShared(board, owner, self, typeof action.count === "number" ? action.count : 1, action.countCounter, ctx)
              : typeof action.count === "number"
                ? action.count
                : 1
    const effectiveNeed =
        action.from === "hand" && action.dest === "trash"
            ? need - (zonePid === owner ? ownHandDiscardModFor(board, owner, srcColors, srcType, ctx?.effectSource) : 0)
            : need
    if (action.from === "hand" && action.dest === "trash" && effectiveNeed <= 0) return false
    if (action.pick?.sameCost === true && action.from !== "fieldMagic") {
        const p = board.players[zonePid]
        const primaryZone = zoneCardsOf(p, effectiveFrom(action))
        const counts = new Map<number, number>()
        for (const j of primaryCands) {
            const c = card(primaryZone[j]!).cost
            counts.set(c, (counts.get(c) ?? 0) + 1)
        }
        for (const item of alsoCandsList) {
            if (item.zone === "fieldMagic" || item.zone === "tegamotoFaceDown") continue
            const alsoZone = zoneCardsOf(p, item.zone as "hand" | "trash" | "tegamoto" | "burst", self?.cardId)
            for (const j of item.indices) {
                const c = card(alsoZone[j]!).cost
                counts.set(c, (counts.get(c) ?? 0) + 1)
            }
        }
        for (const n of counts.values()) {
            if (n >= effectiveNeed) return true
        }
        return false
    }
    return found >= effectiveNeed
}
