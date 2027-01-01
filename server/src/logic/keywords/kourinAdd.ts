// 場・手札・トラッシュのカードを煌臨元カードとして足す手順（KOURIN.md §7.1）。
// 既存の moveKourinOrigin（kourin.ts）の入口から source.from !== "kourinOrigin" のとき呼ぶ。
import type { ActionCtx, ActionRegistry } from "../actions/types"
import type { CardInstance, CardType, EffectAction, GameState, Keyword, MoveKourinOriginAction, MoveKourinOriginAddAction, PlayerId, ResolvedTargetFilter } from "../../type"
import { noteCoverage } from "../../../../shared/coverage"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { entryActive } from "../../../../shared/rules/effectStop"
import { battlers, cardHasKourin, currentLevel } from "../../../../shared/rules/level"
import { boardResistanceAgainst } from "../../../../shared/rules/resistance"
import { matchesTarget } from "../../../../shared/rules/targetFilter"
import { isWaiting } from "../../../../shared/rules/waiting"
import { isAttacking } from "../../../../shared/rules/battleSides"
import { clearAttacker, clearBlockers } from "../battler"
import { detachBravesOnLeave } from "../brave"
import { notifyTrashGained } from "../rebirth"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { findInstanceAnywhere, getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { recordMoved, recordTargets } from "../record"
import { millEventIndices } from "../actions/moveCardsCandidates"
import { soulCoreLeavesField } from "../soulCore"
import { refreshLevelAsOverrides } from "../state/continuous"
import { targetableNexuses, targetableSpirits } from "../targeting"
import { takeKourinOrigins } from "./kourin"
import { takeFromTrash, trashTakeableByEffect } from "../zones/trash"

type FieldCand = { inst: CardInstance; cardKind: "spirit" | "nexus" }
type ZoneCand = { zone: "hand" | "trash"; index: number; cardId: string }
type IndexCand = { index: number; cardId: string }

interface AddStepState {
    ctx: ActionCtx
    action: MoveKourinOriginAddAction
    eventTargetId: string | undefined
    hostInstanceId: string | undefined
    doneCount: number
    movedCardIds: string[]
    destHostIds: string[]
    remainingMilledIds?: string[] | undefined
    pickedSource?:
        | { kind: "field"; instanceId: string; cardKind: "spirit" | "nexus" }
        | { kind: "zone"; zone: "hand" | "trash"; index: number }
        | { kind: "revealed"; index: number }
        | { kind: "milled"; index: number }
        | undefined
    pickedSpreadHostId?: string | undefined
}

// 場のスピリット／ネクサスを煌臨元カードとして別のスピリットの下へ移す共通手順（KOURIN.md §7.1）。
// 「フィールドを離れる」には数えない（破壊時・消滅時・離れるときの効果は起きない）。
// 破壊・消滅の待機中なら待機を消してトラッシュ行きを取り消す。
export function addFieldCardAsKourinOrigin(
    state: GameState,
    ownerPid: PlayerId,
    card: CardInstance,
    cardKind: "spirit" | "nexus",
    destHost: CardInstance,
    sourceName: string,
): string {
    const player = state.players[ownerPid]
    if (cardKind === "spirit") {
        const idx = player.field.spirits.findIndex((s) => s.instanceId === card.instanceId)
        if (idx !== -1) {
            player.field.spirits.splice(idx, 1)
        } else {
            const uIdx = player.field.ultimates.findIndex((u) => u.instanceId === card.instanceId)
            if (uIdx !== -1) player.field.ultimates.splice(uIdx, 1)
        }
    } else {
        const idx = player.field.nexuses.findIndex((n) => n.instanceId === card.instanceId)
        if (idx !== -1) player.field.nexuses.splice(idx, 1)
    }
    // 破壊・消滅の待機中だったら無かったことにする（トラッシュへ行かない）
    delete card.waiting
    // 載っているコアは持ち主のリザーブへ（[ソウルコア]も居場所の記録を直す。Q6500・Q6540・Q6638）
    let soulToReserve = false
    soulCoreLeavesField(player, card, "reserve", () => { soulToReserve = true })
    if (card.cores > 0) {
        player.reserve += card.cores
        card.cores = 0
    }
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
    // 裏向きのカードは煌臨元カードではない（Q1042）ので持ち主のトラッシュへ送る
    if (card.underCards && card.underCards.length > 0) {
        const trashedUnder = [...card.underCards]
        player.trashCards.push(...trashedUnder)
        notifyTrashGained(state, ownerPid, trashedUnder)
        delete card.underCards
    }
    // 下にあった煌臨元カードも一緒に一番下へ移る（Q1040）。分身は表にして足す（Q7034）
    const subOrigins = takeKourinOrigins(card)
    const faceUpCardId = card.bunshinOf ?? card.faceDownCardId ?? zoneCardId(card)
    destHost.kourinOrigins = [...(destHost.kourinOrigins ?? []), faceUpCardId, ...subOrigins]
    // 合体ブレイヴは持ち主が「残す」か「一緒に煌臨元カードにする」かを選ぶ。
    // ほかのスピリットとも合体している異魔神はそのまま残る（Q6499・Q6631）
    if (cardKind === "spirit" && (card.braveRefs?.length ?? 0) > 0) {
        detachBravesOnLeave(state, ownerPid, card, false, { kind: "kourinOrigin", hostInstanceId: destHost.instanceId })
    }
    // アタック中・ブロック中なら（残ったブレイヴが引き継いでいなければ）不在にしてバトルを続ける。
    // 足した先はアタックを引き継がない（Q7094）
    if (state.battle && isAttacking(state, card.instanceId)) clearAttacker(state.battle, card.instanceId)
    if (state.battle?.blockerInstanceId === card.instanceId) clearBlockers(state.battle)
    refreshLevelAsOverrides(state)
    log(state, `${sourceName}：${player.name}の${getCard(faceUpCardId).name}を${getCard(destHost.cardId).name}の下に煌臨元カードとして追加した。`)
    return faceUpCardId
}

function resistanceAttempt(owner: PlayerId, self: CardInstance | null, srcType: CardType | undefined, srcInstanceId: string | undefined) {
    return {
        op: "other" as const,
        scope: "targeted" as const,
        actorPid: owner,
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(srcInstanceId !== undefined ? { sourceInstanceId: srcInstanceId } : {}),
        ...(self !== null ? { sourceCardId: self.cardId } : {}),
    }
}

export function kourinAddHostCandidates(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    filter: ResolvedTargetFilter,
    excludeInstanceId: string | undefined,
    srcType: CardType | undefined,
    srcInstanceId: string | undefined,
): CardInstance[] {
    const attempt = resistanceAttempt(owner, self, srcType, srcInstanceId)
    return targetableSpirits(
        state,
        owner,
        (s) =>
            s.instanceId !== excludeInstanceId &&
            matchesTarget(state, owner, s, filter, self?.instanceId) &&
            boardResistanceAgainst(state, owner, s, attempt) === null,
    )
}

function findSelfOnField(state: GameState, owner: PlayerId, self: CardInstance | null): FieldCand | null {
    if (!self) return null
    const player = state.players[owner]
    const sp = player.field.spirits.find((s) => s.instanceId === self.instanceId)
    if (sp) return { inst: sp, cardKind: "spirit" }
    const nx = player.field.nexuses.find((n) => n.instanceId === self.instanceId)
    if (nx) return { inst: nx, cardKind: "nexus" }
    return null
}

// F3435-4（BSC34-012）：自分が keyword（【大煌海】）を発揮するとき、ネクサスとしても扱うスピリットか
function spiritTreatedAsNexusForKeyword(state: GameState, owner: PlayerId, s: CardInstance, keyword: Keyword): boolean {
    const level = currentLevel(s).level
    for (const e of getCard(s.cardId).effects) {
        if (e.kind !== "asNexusDuringKeyword" || e.keyword !== keyword) continue
        if (e.uncombinedOnly && (s.braveRefs?.length ?? 0) > 0) continue
        if (!entryActive(state, owner, s, e, level)) continue
        noteCoverage(e, "asNexusDuringKeyword")
        return true
    }
    return false
}

// 誘発のキーワード（【大煌海】など）を内側の moveKourinOrigin（追加側）へ載せる
export function stampMoveKourinOriginKeyword(action: EffectAction, keyword: Keyword | undefined): EffectAction {
    if (keyword === undefined) return action
    let hasTarget = false
    const scan = (node: unknown): void => {
        if (hasTarget || node === null || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const item of node) scan(item)
            return
        }
        const obj = node as Record<string, unknown>
        if (obj.type === "moveKourinOrigin" && typeof obj.source === "object" && obj.source !== null && (obj.source as Record<string, unknown>).from !== "kourinOrigin") {
            hasTarget = true
            return
        }
        for (const value of Object.values(obj)) scan(value)
    }
    scan(action)
    if (!hasTarget) return action
    const copy = structuredClone(action)
    const stamp = (node: unknown): void => {
        if (node === null || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const item of node) stamp(item)
            return
        }
        const obj = node as Record<string, unknown>
        if (obj.type === "moveKourinOrigin" && typeof obj.source === "object" && obj.source !== null && (obj.source as Record<string, unknown>).from !== "kourinOrigin") {
            if (obj.keyword === undefined) obj.keyword = keyword
        }
        for (const value of Object.values(obj)) stamp(value)
    }
    stamp(copy)
    return copy
}

function fieldSourceCandidates(
    ctx: ActionCtx,
    source: Extract<MoveKourinOriginAddAction["source"], { from: "field" }>,
    dest: MoveKourinOriginAddAction["dest"],
    fixedHostId: string | undefined,
    actionKeyword: Keyword | undefined,
): FieldCand[] {
    const { state, owner, self, srcType, srcInstanceId } = ctx
    const attempt = resistanceAttempt(owner, self, srcType, srcInstanceId)
    const out: FieldCand[] = []
    if (source.kinds.includes("spirit")) {
        for (const s of targetableSpirits(state, owner)) {
            if (s.instanceId === fixedHostId) continue
            if (!matchesTarget(state, owner, s, source.filter, self?.instanceId)) continue
            if (boardResistanceAgainst(state, owner, s, attempt) !== null) continue
            if (typeof dest.host === "object" && "spread" in dest.host) {
                if (kourinAddHostCandidates(state, owner, self, dest.host.spread, s.instanceId, srcType, srcInstanceId).length === 0) continue
            }
            out.push({ inst: s, cardKind: "spirit" })
        }
    }
    if (source.kinds.includes("nexus")) {
        for (const n of targetableNexuses(state, owner)) {
            if (!matchesTarget(state, owner, n, source.filter, self?.instanceId)) continue
            if (boardResistanceAgainst(state, owner, n, attempt) !== null) continue
            if (typeof dest.host === "object" && "spread" in dest.host) {
                if (kourinAddHostCandidates(state, owner, self, dest.host.spread, undefined, srcType, srcInstanceId).length === 0) continue
            }
            out.push({ inst: n, cardKind: "nexus" })
        }
        if (actionKeyword !== undefined) {
            for (const s of targetableSpirits(state, owner)) {
                if (s.instanceId === fixedHostId) continue
                if (out.some((c) => c.inst.instanceId === s.instanceId)) continue
                if (!spiritTreatedAsNexusForKeyword(state, owner, s, actionKeyword)) continue
                if (!matchesTarget(state, owner, s, source.filter, self?.instanceId)) continue
                if (boardResistanceAgainst(state, owner, s, attempt) !== null) continue
                if (typeof dest.host === "object" && "spread" in dest.host) {
                    if (kourinAddHostCandidates(state, owner, self, dest.host.spread, s.instanceId, srcType, srcInstanceId).length === 0) continue
                }
                out.push({ inst: s, cardKind: "spirit" })
            }
        }
    }
    return out
}

function zoneSourceCandidates(
    ctx: ActionCtx,
    source: Extract<MoveKourinOriginAddAction["source"], { from: ("hand" | "trash")[] }>,
): ZoneCand[] {
    const { state, owner, self } = ctx
    const player = state.players[owner]
    const out: ZoneCand[] = []
    for (const zone of source.from) {
        const arr = zone === "hand" ? player.hand : player.trashCards
        arr.forEach((cardId, index) => {
            if (zone === "trash" && !trashTakeableByEffect(state, cardId, owner, owner, ctx.sourceCardId ?? self?.cardId ?? null)) return
            if (matchesPick(cardId, source.pick, undefined, self?.cardId, state, owner)) {
                out.push({ zone, index, cardId })
            }
        })
    }
    return out
}

function revealedSourceCandidates(
    ctx: ActionCtx,
    source: Extract<MoveKourinOriginAddAction["source"], { from: "revealed" }>,
): IndexCand[] {
    const { state, owner, self } = ctx
    const zone = state.revealedCards
    if (!zone || zone.pid !== owner) return []
    const out: IndexCand[] = []
    zone.cardIds.forEach((cardId, index) => {
        if (matchesPick(cardId, source.pick, undefined, self?.cardId, state, owner)) {
            out.push({ index, cardId })
        }
    })
    return out
}

function milledSourceCandidates(
    ctx: ActionCtx,
    source: Extract<MoveKourinOriginAddAction["source"], { from: "milled" }>,
    remainingMilledIds: string[],
): IndexCand[] {
    const { state, owner, self } = ctx
    if (remainingMilledIds.length === 0) return []
    const trash = state.players[owner].trashCards
    const eligible = millEventIndices(trash, remainingMilledIds)
    const out: IndexCand[] = []
    trash.forEach((cardId, index) => {
        if (eligible.has(index) && trashTakeableByEffect(state, cardId, owner, owner, ctx.sourceCardId ?? self?.cardId ?? null) && matchesPick(cardId, source.pick, undefined, self?.cardId, state, owner)) {
            out.push({ index, cardId })
        }
    })
    return out
}

function resolveFixedHost(
    ctx: ActionCtx,
    hostSpec: MoveKourinOriginAddAction["dest"]["host"],
    eventTargetId: string | undefined,
    chosenHostId: string | undefined,
): CardInstance | null {
    const { state, owner, self, srcType, srcInstanceId } = ctx
    const attempt = resistanceAttempt(owner, self, srcType, srcInstanceId)
    // 得た効果（lentSpiritHostId つき）で煌臨元カードを追加するときは、追加先カード自身が《煌臨》を持つときだけ許可する（Q18802）
    const srcInst = srcInstanceId !== undefined ? findInstanceAnywhere(state, srcInstanceId) : undefined
    const allowHost = (target: CardInstance): CardInstance | null =>
        srcInst?.lentSpiritHostId !== undefined && !cardHasKourin(target.cardId) ? null : target
    if (hostSpec === "self") {
        if (!self || isWaiting(self)) return null
        if (!state.players[owner].field.spirits.some((s) => s.instanceId === self.instanceId)) return null
        return boardResistanceAgainst(state, owner, self, attempt) === null ? allowHost(self) : null
    }
    if (hostSpec === "eventTarget") {
        if (eventTargetId === undefined) return null
        for (const pid of [owner, owner === "p1" ? "p2" : "p1"] as const) {
            const found = battlers(state.players[pid]).find((s) => s.instanceId === eventTargetId && !isWaiting(s))
            if (found) return boardResistanceAgainst(state, pid, found, attempt) === null ? allowHost(found) : null
        }
        return null
    }
    if ("choose" in hostSpec && chosenHostId !== undefined) {
        const found = state.players[owner].field.spirits.find((s) => s.instanceId === chosenHostId && !isWaiting(s))
        if (!found) return null
        return boardResistanceAgainst(state, owner, found, attempt) === null ? allowHost(found) : null
    }
    return null
}

function finishAdd(state: GameState, movedCardIds: string[], destHostIds: string[], failed: boolean): void {
    recordMoved(state, movedCardIds)
    recordTargets(state, destHostIds)
    if (failed) state.effectFizzled = true
}

function requiredCount(source: MoveKourinOriginAddAction["source"]): { kind: "exact" | "upTo" | "all" | "any"; max: number; min: number } {
    if (source.from === "self" || source.from === "eventTarget") return { kind: "exact", max: 1, min: 1 }
    if (source.from === "deckTop") return { kind: "exact", max: source.fillTo, min: 0 }
    const c = source.count
    if (c.kind === "exact") return { kind: "exact", max: c.count, min: c.count }
    if (c.kind === "upTo") return { kind: "upTo", max: c.count, min: 0 }
    if (c.kind === "all") return { kind: "all", max: Number.POSITIVE_INFINITY, min: 1 }
    return { kind: "any", max: Number.POSITIVE_INFINITY, min: 0 }
}

function findEventTargetOnField(
    state: GameState,
    owner: PlayerId,
    eventTargetId: string | undefined,
): { inst: CardInstance; cardKind: "spirit" | "nexus" } | null {
    if (eventTargetId === undefined) return null
    const player = state.players[owner]
    const s = player.field.spirits.find((x) => x.instanceId === eventTargetId)
    if (s) return { inst: s, cardKind: "spirit" }
    const n = player.field.nexuses.find((x) => x.instanceId === eventTargetId)
    if (n) return { inst: n, cardKind: "nexus" }
    return null
}

function hasAnySourceBeforeHost(ctx: ActionCtx, action: MoveKourinOriginAddAction, remainingMilledIds: string[] | undefined, eventTargetId?: string, fixedHostId?: string): boolean {
    const { source, dest } = action
    if (source.from === "self") return findSelfOnField(ctx.state, ctx.owner, ctx.self) !== null
    if (source.from === "eventTarget") return findEventTargetOnField(ctx.state, ctx.owner, eventTargetId) !== null
    if (source.from === "field") {
        const cands = fieldSourceCandidates(ctx, source, dest, fixedHostId, action.keyword)
        return source.count.kind === "exact" ? cands.length >= source.count.count : cands.length > 0
    }
    if (source.from === "revealed") {
        const cands = revealedSourceCandidates(ctx, source)
        return source.count.kind === "exact" ? cands.length >= source.count.count : cands.length > 0
    }
    if (source.from === "milled") {
        const cands = milledSourceCandidates(ctx, source, remainingMilledIds ?? [])
        return source.count.kind === "exact" ? cands.length >= source.count.count : cands.length > 0
    }
    if (source.from === "deckTop") {
        return ctx.state.players[ctx.owner].deck.length > 0
    }
    const cands = zoneSourceCandidates(ctx, source)
    return source.count.kind === "exact" ? cands.length >= source.count.count : cands.length > 0
}

function stepAdd(step: AddStepState): void {
    const { ctx, action, eventTargetId, doneCount, movedCardIds, destHostIds } = step
    let remainingMilledIds = step.remainingMilledIds
    const { state, owner, self, sourceName, srcType, srcInstanceId } = ctx
    const req = requiredCount(action.source)
    const need = req.max - doneCount
    if (need <= 0) {
        finishAdd(state, movedCardIds, destHostIds, false)
        return
    }
    const isSpread = typeof action.dest.host === "object" && "spread" in action.dest.host
    let hostInstanceId = step.hostInstanceId
    let fixedHost: CardInstance | null = null

    // 1. choose ホストの決定（1回だけ先に選ぶ）
    if (typeof action.dest.host === "object" && "choose" in action.dest.host && hostInstanceId === undefined) {
        if (!hasAnySourceBeforeHost(ctx, action, remainingMilledIds, eventTargetId)) {
            finishAdd(state, movedCardIds, destHostIds, req.kind === "exact" || action.asCost === true)
            return
        }
        const excludeId =
            action.source.from === "self"
                ? self?.instanceId
                : action.source.from === "eventTarget"
                  ? eventTargetId
                  : undefined
        const hosts = kourinAddHostCandidates(state, owner, self, action.dest.host.choose, excludeId, srcType, srcInstanceId)
        if (hosts.length === 0) {
            finishAdd(state, movedCardIds, destHostIds, req.kind === "exact" || action.asCost === true)
            return
        }
        const canSkip = action.optional === true
        // 自分自身・イベント対象を足すときは、この選択が「追加しない」を選べる唯一の場所なので、1体でも聞く
        if (state.interactiveTargets && (hosts.length >= 2 || (canSkip && (action.source.from === "self" || action.source.from === "eventTarget")))) {
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：煌臨元カードを追加するスピリットを選んでください`,
                candidates: hosts.map((h) => h.instanceId),
                optional: canSkip,
                ...(canSkip ? { resolveOnSkip: true as const, skipLabel: "追加しない" } : {}),
                action: {
                    type: "moveKourinOriginAddInternal",
                    action,
                    stage: "chooseHost",
                    ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                    ...(remainingMilledIds !== undefined ? { remainingMilledIds } : {}),
                    doneCount,
                    movedCardIds,
                    destHostIds,
                },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        hostInstanceId = hosts[0]!.instanceId
    }

    if (!isSpread) {
        fixedHost = resolveFixedHost(ctx, action.dest.host, eventTargetId, hostInstanceId)
        if (!fixedHost) {
            finishAdd(state, movedCardIds, destHostIds, doneCount === 0 && (req.kind === "exact" || action.asCost === true))
            return
        }
    }

    if (action.source.from === "deckTop") {
        if (!fixedHost) {
            finishAdd(state, [], [], false)
            return
        }
        const player = state.players[owner]
        const currentCount = fixedHost.kourinOrigins?.length ?? 0
        const toAdd = Math.min(Math.max(0, action.source.fillTo - currentCount), player.deck.length)
        if (toAdd === 0) {
            finishAdd(state, [], [], false)
            log(state, `${sourceName}：追加できるカードがなかった。`)
            return
        }
        const added = player.deck.splice(0, toAdd)
        fixedHost.kourinOrigins = [...(fixedHost.kourinOrigins ?? []), ...added]
        log(state, `${player.name}は${sourceName}の効果で、デッキの上から${added.length}枚を${getCard(fixedHost.cardId).name}の煌臨元カードに追加した。`)
        finishAdd(state, added, [fixedHost.instanceId], false)
        return
    }

    // 2. 取り元の選択
    let picked = step.pickedSource
    if (picked === undefined) {
        if (action.source.from === "self") {
            const selfCand = findSelfOnField(state, owner, self)
            if (!selfCand || (fixedHost !== null && fixedHost.instanceId === selfCand.inst.instanceId)) {
                finishAdd(state, movedCardIds, destHostIds, true)
                return
            }
            picked = { kind: "field", instanceId: selfCand.inst.instanceId, cardKind: selfCand.cardKind }
        } else if (action.source.from === "eventTarget") {
            const evCand = findEventTargetOnField(state, owner, eventTargetId)
            if (!evCand || (fixedHost !== null && fixedHost.instanceId === evCand.inst.instanceId)) {
                finishAdd(state, movedCardIds, destHostIds, true)
                return
            }
            picked = { kind: "field", instanceId: evCand.inst.instanceId, cardKind: evCand.cardKind }
        } else if (action.source.from === "field") {
            const cands = fieldSourceCandidates(ctx, action.source, action.dest, fixedHost?.instanceId, action.keyword)
            if (cands.length === 0) {
                finishAdd(state, movedCardIds, destHostIds, doneCount < req.min || (action.asCost === true && doneCount === 0))
                return
            }
            if (req.kind === "exact" && doneCount === 0 && cands.length < req.min) {
                finishAdd(state, movedCardIds, destHostIds, true)
                return
            }
            const canStop = req.kind === "any" || req.kind === "upTo" || action.optional === true
            if (state.interactiveTargets && (canStop || cands.length > need)) {
                suspend(state, {
                    pid: owner,
                    kind: "target",
                    prompt: `${sourceName}：煌臨元カードとして追加するカードを選んでください`,
                    candidates: cands.map((c) => c.inst.instanceId),
                    optional: canStop,
                    ...(canStop ? { resolveOnSkip: true as const, skipLabel: doneCount > 0 ? "これで決める" : "追加しない" } : {}),
                    action: {
                        type: "moveKourinOriginAddInternal",
                        action,
                        stage: "pickSource",
                        ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                        ...(hostInstanceId !== undefined ? { hostInstanceId } : {}),
                        doneCount,
                        movedCardIds,
                        destHostIds,
                    },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            const first = cands[0]!
            picked = { kind: "field", instanceId: first.inst.instanceId, cardKind: first.cardKind }
        } else if (action.source.from === "revealed" || action.source.from === "milled") {
            const isRevealed = action.source.from === "revealed"
            const cands =
                action.source.from === "revealed"
                    ? revealedSourceCandidates(ctx, action.source)
                    : milledSourceCandidates(ctx, action.source, remainingMilledIds ?? [])
            if (cands.length === 0) {
                finishAdd(state, movedCardIds, destHostIds, doneCount < req.min || (action.asCost === true && doneCount === 0))
                return
            }
            if (req.kind === "exact" && doneCount === 0 && cands.length < req.min) {
                finishAdd(state, movedCardIds, destHostIds, true)
                return
            }
            const canStop = req.kind === "any" || req.kind === "upTo" || action.optional === true
            if (state.interactiveTargets && (canStop || cands.length > need)) {
                suspend(state, {
                    pid: owner,
                    kind: "card",
                    prompt: `${sourceName}：煌臨元カードとして追加するカードを選んでください`,
                    candidates: [],
                    cardZone: isRevealed ? "reveal" : "trash",
                    cardIndices: cands.map((c) => c.index),
                    optional: canStop,
                    ...(canStop ? { resolveOnSkip: true as const, skipLabel: doneCount > 0 ? "これで決める" : "追加しない" } : {}),
                    action: {
                        type: "moveKourinOriginAddInternal",
                        action,
                        stage: "pickSource",
                        ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                        ...(hostInstanceId !== undefined ? { hostInstanceId } : {}),
                        ...(remainingMilledIds !== undefined ? { remainingMilledIds } : {}),
                        doneCount,
                        movedCardIds,
                        destHostIds,
                    },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            const first = cands[0]!
            picked = isRevealed ? { kind: "revealed", index: first.index } : { kind: "milled", index: first.index }
        } else {
            const cands = zoneSourceCandidates(ctx, action.source)
            if (cands.length === 0) {
                finishAdd(state, movedCardIds, destHostIds, doneCount < req.min || (action.asCost === true && doneCount === 0))
                return
            }
            if (req.kind === "exact" && doneCount === 0 && cands.length < req.min) {
                finishAdd(state, movedCardIds, destHostIds, true)
                return
            }
            const canStop = req.kind === "any" || req.kind === "upTo" || action.optional === true
            if (state.interactiveTargets && (canStop || cands.length > need)) {
                if (action.source.from.length === 1) {
                    const zone = action.source.from[0]!
                    suspend(state, {
                        pid: owner,
                        kind: "card",
                        prompt: `${sourceName}：煌臨元カードとして追加するカードを選んでください`,
                        candidates: [],
                        cardZone: zone,
                        cardIndices: cands.map((c) => c.index),
                        optional: canStop,
                        ...(canStop ? { resolveOnSkip: true as const, skipLabel: doneCount > 0 ? "これで決める" : "追加しない" } : {}),
                        action: {
                            type: "moveKourinOriginAddInternal",
                            action,
                            stage: "pickSource",
                            ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                            ...(hostInstanceId !== undefined ? { hostInstanceId } : {}),
                            doneCount,
                            movedCardIds,
                            destHostIds,
                        },
                        selfInstanceId: self ? self.instanceId : null,
                    })
                } else {
                    suspend(state, {
                        pid: owner,
                        kind: "option",
                        prompt: `${sourceName}：煌臨元カードとして追加するカードを選んでください`,
                        candidates: [],
                        options: cands.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}（${c.zone === "hand" ? "手札" : "トラッシュ"}）`),
                        optionCards: cands.map((c) => ({ cardId: c.cardId, zone: c.zone })),
                        optional: canStop,
                        ...(canStop ? { resolveOnSkip: true as const, skipLabel: doneCount > 0 ? "これで決める" : "追加しない" } : {}),
                        action: {
                            type: "moveKourinOriginAddInternal",
                            action,
                            stage: "pickSource",
                            ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                            ...(hostInstanceId !== undefined ? { hostInstanceId } : {}),
                            zoneKeys: cands.map((c) => ({ zone: c.zone, index: c.index })),
                            doneCount,
                            movedCardIds,
                            destHostIds,
                        },
                        selfInstanceId: self ? self.instanceId : null,
                    })
                }
                return
            }
            const first = cands[0]!
            picked = { kind: "zone", zone: first.zone, index: first.index }
        }
    }

    // 3. spread ホストの決定（1枚ごとに足す先を選ぶ）
    let destHost: CardInstance | null = fixedHost
    if (isSpread) {
        const spreadFilter = (action.dest.host as { spread: ResolvedTargetFilter }).spread
        const excludeId = picked.kind === "field" ? picked.instanceId : undefined
        const hosts = kourinAddHostCandidates(state, owner, self, spreadFilter, excludeId, srcType, srcInstanceId)
        if (hosts.length === 0) {
            finishAdd(state, movedCardIds, destHostIds, doneCount === 0 && (req.kind === "exact" || action.asCost === true))
            return
        }
        if (step.pickedSpreadHostId !== undefined) {
            destHost = hosts.find((h) => h.instanceId === step.pickedSpreadHostId) ?? null
        } else if (state.interactiveTargets && hosts.length >= 2) {
            const pickedCardName =
                picked.kind === "field"
                    ? getCard(
                          (picked.cardKind === "spirit"
                              ? state.players[owner].field.spirits.find((s) => s.instanceId === picked!.instanceId)
                              : state.players[owner].field.nexuses.find((n) => n.instanceId === picked!.instanceId)
                          )?.cardId ?? "",
                      ).name
                    : picked.kind === "revealed"
                      ? getCard(state.revealedCards?.cardIds[picked.index] ?? "").name
                      : picked.kind === "milled"
                        ? getCard(state.players[owner].trashCards[picked.index] ?? "").name
                        : getCard((picked.zone === "hand" ? state.players[owner].hand : state.players[owner].trashCards)[picked.index] ?? "").name
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：${pickedCardName}をどのスピリットの下に追加しますか`,
                candidates: hosts.map((h) => h.instanceId),
                optional: false,
                action: {
                    type: "moveKourinOriginAddInternal",
                    action,
                    stage: "pickSpreadHost",
                    ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                    ...(remainingMilledIds !== undefined ? { remainingMilledIds } : {}),
                    pendingSource: picked,
                    doneCount,
                    movedCardIds,
                    destHostIds,
                },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        } else {
            destHost = hosts[0]!
        }
    }

    if (!destHost) {
        finishAdd(state, movedCardIds, destHostIds, doneCount === 0)
        return
    }

    // 4. 1枚追加を実行
    let addedCardId: string
    if (picked.kind === "field") {
        const player = state.players[owner]
        const card =
            picked.cardKind === "spirit"
                ? player.field.spirits.find((s) => s.instanceId === picked!.instanceId)
                : player.field.nexuses.find((n) => n.instanceId === picked!.instanceId)
        if (!card) {
            finishAdd(state, movedCardIds, destHostIds, doneCount === 0)
            return
        }
        addedCardId = addFieldCardAsKourinOrigin(state, owner, card, picked.cardKind, destHost, sourceName)
    } else if (picked.kind === "revealed") {
        const zone = state.revealedCards
        const removed = zone && zone.pid === owner ? zone.cardIds.splice(picked.index, 1)[0] : undefined
        if (removed === undefined) {
            finishAdd(state, movedCardIds, destHostIds, doneCount === 0)
            return
        }
        addedCardId = removed
        destHost.kourinOrigins = [...(destHost.kourinOrigins ?? []), addedCardId]
        refreshLevelAsOverrides(state)
        log(state, `${sourceName}：${state.players[owner].name}はオープンした${getCard(addedCardId).name}を${getCard(destHost.cardId).name}の下に煌臨元カードとして追加した。`)
    } else if (picked.kind === "milled") {
        const player = state.players[owner]
        const removed = takeFromTrash(state, owner, picked.index, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self?.cardId ?? null })
        if (removed === null) {
            finishAdd(state, movedCardIds, destHostIds, doneCount === 0)
            return
        }
        addedCardId = removed
        if (remainingMilledIds !== undefined) {
            const mIdx = remainingMilledIds.indexOf(addedCardId)
            if (mIdx !== -1) {
                remainingMilledIds = [...remainingMilledIds]
                remainingMilledIds.splice(mIdx, 1)
            }
        }
        destHost.kourinOrigins = [...(destHost.kourinOrigins ?? []), addedCardId]
        refreshLevelAsOverrides(state)
        log(state, `${sourceName}：${player.name}は破棄した${getCard(addedCardId).name}を${getCard(destHost.cardId).name}の下に煌臨元カードとして追加した。`)
    } else {
        const player = state.players[owner]
        const removed = picked.zone === "trash" ? takeFromTrash(state, owner, picked.index, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self?.cardId ?? null }) : (player.hand.splice(picked.index, 1)[0] ?? null)
        if (removed === null) {
            finishAdd(state, movedCardIds, destHostIds, doneCount === 0)
            return
        }
        addedCardId = removed
        destHost.kourinOrigins = [...(destHost.kourinOrigins ?? []), addedCardId]
        refreshLevelAsOverrides(state)
        log(state, `${sourceName}：${player.name}は${picked.zone === "hand" ? "手札" : "トラッシュ"}の${getCard(addedCardId).name}を${getCard(destHost.cardId).name}の下に煌臨元カードとして追加した。`)
    }

    const nextMoved = [...movedCardIds, addedCardId]
    const nextHosts = destHostIds.includes(destHost.instanceId) ? destHostIds : [...destHostIds, destHost.instanceId]
    // 合体ブレイヴの残置確認で中断したときは、残りの追加と記録を同じ効果の続きに積む
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                selfInstanceId: self ? self.instanceId : null,
                actorPid: owner,
                action: {
                    type: "moveKourinOriginAddInternal",
                    action,
                    stage: "continue",
                    ...(eventTargetId !== undefined ? { eventTargetId } : {}),
                    ...(hostInstanceId !== undefined ? { hostInstanceId } : {}),
                    ...(remainingMilledIds !== undefined ? { remainingMilledIds } : {}),
                    doneCount: doneCount + 1,
                    movedCardIds: nextMoved,
                    destHostIds: nextHosts,
                },
            },
        ])
        return
    }
    stepAdd({
        ctx,
        action,
        eventTargetId,
        hostInstanceId,
        doneCount: doneCount + 1,
        movedCardIds: nextMoved,
        destHostIds: nextHosts,
        remainingMilledIds,
    })
}

// pay の cost として足す形（BS43-008「手札のカードを煌臨元として追加することで」）が
// 払えるか。取り元の候補が枚数ぶんあり、足す先（固定／選ぶ／配る）が実在するときだけ。
// 判定は解決側（stepAdd）と同じ候補関数を読む（#2007 u08）
export function moveKourinOriginAddPayable(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: MoveKourinOriginAddAction,
    srcType: CardType | undefined,
    srcInstanceId: string | undefined,
    eventTargetId: string | undefined,
): boolean {
    const ctx = { state, owner, self, srcType, srcInstanceId, sourceName: "" } as ActionCtx
    const hostSpec = action.dest.host
    if (typeof hostSpec === "object" && "choose" in hostSpec) {
        const excludeId = action.source.from === "self" ? self?.instanceId : action.source.from === "eventTarget" ? eventTargetId : undefined
        if (kourinAddHostCandidates(state, owner, self, hostSpec.choose, excludeId, srcType, srcInstanceId).length === 0) return false
        return hasAnySourceBeforeHost(ctx, action, undefined, eventTargetId)
    }
    if (typeof hostSpec === "object" && "spread" in hostSpec) {
        const excludeId = action.source.from === "self" ? self?.instanceId : action.source.from === "eventTarget" ? eventTargetId : undefined
        if (action.source.from !== "field" &&
            kourinAddHostCandidates(state, owner, self, hostSpec.spread, excludeId, srcType, srcInstanceId).length === 0) return false
        return hasAnySourceBeforeHost(ctx, action, undefined, eventTargetId)
    }
    const fixedHost = resolveFixedHost(ctx, hostSpec, eventTargetId, undefined)
    if (!fixedHost) return false
    if (action.source.from === "self" && self?.instanceId === fixedHost.instanceId) return false
    if (action.source.from === "eventTarget" && eventTargetId === fixedHost.instanceId) return false
    return hasAnySourceBeforeHost(ctx, action, undefined, eventTargetId, fixedHost.instanceId)
}

export function isMoveKourinOriginAdd(action: MoveKourinOriginAction): action is MoveKourinOriginAddAction {
    return action.source.from !== "kourinOrigin"
}

export function runMoveKourinOriginAdd(ctx: ActionCtx, action: MoveKourinOriginAddAction): void {
    const remainingMilledIds =
        action.source.from === "milled"
            ? ctx.state.lastDeckMill?.pid === ctx.owner
                ? [...ctx.state.lastDeckMill.cardIds]
                : []
            : undefined
    stepAdd({
        ctx,
        action,
        eventTargetId: ctx.targetInstanceId,
        hostInstanceId: undefined,
        doneCount: 0,
        movedCardIds: [],
        destHostIds: [],
        remainingMilledIds,
    })
}

const handlers = {
    moveKourinOriginAddInternal: (ctx, action) => {
        const base = {
            ctx,
            action: action.action,
            eventTargetId: action.eventTargetId,
            hostInstanceId: action.hostInstanceId,
            doneCount: action.doneCount,
            movedCardIds: action.movedCardIds,
            destHostIds: action.destHostIds,
            remainingMilledIds: action.remainingMilledIds,
        }
        if (action.stage === "chooseHost") {
            if (ctx.targetInstanceId === undefined) {
                finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.action.asCost === true)
                return
            }
            stepAdd({ ...base, hostInstanceId: ctx.targetInstanceId })
            return
        }
        if (action.stage === "pickSource") {
            if (action.action.source.from === "field") {
                if (ctx.targetInstanceId === undefined) {
                    finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.action.asCost === true && action.doneCount === 0)
                    return
                }
                const player = ctx.state.players[ctx.owner]
                const isSpirit = player.field.spirits.some((s) => s.instanceId === ctx.targetInstanceId)
                const isNexus = player.field.nexuses.some((n) => n.instanceId === ctx.targetInstanceId)
                if (!isSpirit && !isNexus) {
                    finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.doneCount === 0)
                    return
                }
                stepAdd({ ...base, pickedSource: { kind: "field", instanceId: ctx.targetInstanceId, cardKind: isSpirit ? "spirit" : "nexus" } })
                return
            }
            if (action.action.source.from === "revealed" || action.action.source.from === "milled") {
                if (ctx.chosenCardIndex === undefined) {
                    finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.action.asCost === true && action.doneCount === 0)
                    return
                }
                stepAdd({
                    ...base,
                    pickedSource:
                        action.action.source.from === "revealed"
                            ? { kind: "revealed", index: ctx.chosenCardIndex }
                            : { kind: "milled", index: ctx.chosenCardIndex },
                })
                return
            }
            if (Array.isArray(action.action.source.from)) {
                if (action.zoneKeys !== undefined) {
                    if (ctx.chosenOption === undefined) {
                        finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.action.asCost === true && action.doneCount === 0)
                        return
                    }
                    const pickedKey = action.zoneKeys[parseInt(ctx.chosenOption, 10) - 1]
                    if (!pickedKey) {
                        finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.doneCount === 0)
                        return
                    }
                    stepAdd({ ...base, pickedSource: { kind: "zone", zone: pickedKey.zone, index: pickedKey.index } })
                    return
                }
                if (ctx.chosenCardIndex === undefined) {
                    finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.action.asCost === true && action.doneCount === 0)
                    return
                }
                stepAdd({ ...base, pickedSource: { kind: "zone", zone: action.action.source.from[0]!, index: ctx.chosenCardIndex } })
                return
            }
            return
        }
        if (action.stage === "pickSpreadHost") {
            if (ctx.targetInstanceId === undefined || action.pendingSource === undefined) {
                finishAdd(ctx.state, action.movedCardIds, action.destHostIds, action.doneCount === 0)
                return
            }
            stepAdd({ ...base, pickedSource: action.pendingSource, pickedSpreadHostId: ctx.targetInstanceId })
            return
        }
        // continue（ブレイヴ残置確認からの再開）
        stepAdd(base)
    },
} satisfies Partial<ActionRegistry>

export default handlers
