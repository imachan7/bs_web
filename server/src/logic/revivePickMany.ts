// 復活（reviveOnDestroy.pickMany）の複数選択：同時破壊グループの先頭で、戻す体と破棄する手札を持ち主に選ばせる。
// 選んだ結果は state.destroyGroup.pickMany に控え、各体の復活判定（revive.ts の tryReviveOnDestroy）が読む。
import { canDiscardHand, cardHasColor, cardIsType, coreZoneChoiceId, instColors } from "../../../shared/rules"
import { reservePayableToTrash } from "../../../shared/rules/soulCoreTrashBlock"
import type { CardInstance, DestroyContext, EffectDef, GameState, PendingChoice, PlayerId, ResumeFrame } from "../type"
import { coreRemovalAllowed } from "./coreGate"
import { findInstanceAnywhere, getCard, log, pushResumeFrames, suspend, findBattler } from "./GameState"
import { resolveAction } from "./EffectModules"
import { unpayableReason } from "./actions/pay"
import { checkNexusDeplete } from "./removal"
import { canPayOpponentMillCount, collectPickManyEntries, payOpponentMillCount } from "./revive"
import { canPaySourceCoresToTrash, maxPayableReviveAction, paySourceCoresToTrash, startRevivePickManyPayAction } from "./reviveCostHelpers"
import { notifyHandDiscardedByEffect } from "./fieldEventTriggers"
import { soulCoreToTrashBlocked } from "../../../shared/rules/constraints"
import { normalCoresOn, normalReserveOf, payCoresToTrash } from "./soulCore"
import { takeFromHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

type Target = { pid: PlayerId; instanceId: string; context?: DestroyContext }
type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>
type Info = NonNullable<PendingChoice["revivePickMany"]>

interface Offer {
    pid: PlayerId
    source: CardInstance
    effect: ReviveEffect
    candidates: string[]
    handIdx: number[]
    maxPay: number
}

const keyOf = (sourceInstanceId: string, effectId: string): string => `${sourceInstanceId}:${effectId}`

// reviveGroupAll の fieldOrReserveOneToTrash（1コスト支払う）：リザーブか自分のスピリット/アルティメット/ネクサスから1個（Q23657：まとめて1回だけ）
function fieldOrReserveCoreCandidates(state: GameState, pid: PlayerId, keepingIds: readonly string[]): string[] {
    const player = state.players[pid]
    const removable = (i: CardInstance): boolean => coreRemovalAllowed(state, { ownerPid: pid, target: i, amount: 1, cause: "cost", actorPid: pid }) >= 1
    const blocked = soulCoreToTrashBlocked(state, pid)
    const fieldCands = [...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses].filter(
        (i) => (keepingIds.includes(i.instanceId) ? i.cores >= 2 : i.cores > 0) && (!blocked || normalCoresOn(player, i) > 0) && removable(i),
    )
    return [...((blocked ? normalReserveOf(player) : player.reserve) > 0 ? [coreZoneChoiceId("reserve", pid)] : []), ...fieldCands.map((i) => i.instanceId)]
}

function payFieldOrReserveOneToTrash(state: GameState, pid: PlayerId, pick: string): boolean {
    const player = state.players[pid]
    if (pick === coreZoneChoiceId("reserve", pid)) {
        if (reservePayableToTrash(state, pid) < 1) return false
        payCoresToTrash(player, 1)
    } else {
        const from = [...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses].find((i) => i.instanceId === pick)
        if (!from || (soulCoreToTrashBlocked(state, pid) ? normalCoresOn(player, from) : from.cores) < 1) return false
        payCoresToTrash(player, 1, from)
        checkNexusDeplete(state, pid, from, pid)
    }
    return true
}

function handIndices(state: GameState, pid: PlayerId, effect: ReviveEffect): number[] {
    if (!canDiscardHand(state, pid)) return []
    const cardType = effect.cost?.handDiscardCardType
    const cardColor = effect.cost?.handDiscardColor
    return state.players[pid].hand.flatMap((id, i) => {
        const c = getCard(id)
        if (cardType !== undefined && !cardIsType(state, pid, c, cardType)) return []
        if (cardColor !== undefined && !cardHasColor(c, cardColor, "hand")) return []
        return [i]
    })
}

// 候補が2体以上ある発生源（1体だけなら従来の確認に任せる）のうち、まだ選んでいない最初の1つ。
// 手札に払えるカードが無い発生源は「戻さない」で記録して飛ばす
function nextOffer(state: GameState, targets: Target[], context?: DestroyContext): Offer | null {
    const group = state.destroyGroup
    if (!group) return null
    group.pickMany ??= {}
    const taken = new Set(Object.values(group.pickMany).flat())
    const found = new Map<string, { pid: PlayerId; sourceId: string; effectId: string; candidates: string[] }>()
    for (const t of targets) {
        if (taken.has(t.instanceId)) continue
        const inst = findBattler(state.players[t.pid], t.instanceId)
        if (!inst) continue
        for (const e of collectPickManyEntries(
            state,
            t.pid,
            inst,
            inst.waiting?.kind === "vanish"
                ? { ...(t.context ?? context), ...(inst.waiting.byOpponent === true ? { vanishedByOpponent: true as const } : {}) }
                : (t.context ?? context),
        )) {
            const key = keyOf(e.sourceInstanceId, e.effectId)
            if (group.pickMany[key] !== undefined) continue
            const row = found.get(key) ?? { pid: t.pid, sourceId: e.sourceInstanceId, effectId: e.effectId, candidates: [] }
            row.candidates.push(t.instanceId)
            found.set(key, row)
        }
    }
    for (const [key, row] of found) {
        const source = findInstanceAnywhere(state, row.sourceId)
        const effect = source ? getCard(source.cardId).effects.find((x): x is ReviveEffect => x.kind === "reviveOnDestroy" && x.id === row.effectId) : undefined
        if (!source || !effect) continue
        // coresToLeaving は reviveCoreDistribute の独自配分 UI で処理する（手札破棄 pickMany に流さない）
        if (effect.cost?.coresToLeaving !== undefined) continue
        // FP18-13（PB18-U07・Q24462）：該当スピリットが1体でも含まれれば、同時に離れる自分のスピリットすべてを対象に広げる（消滅待機は除く）
        const candidates =
            effect.reviveGroupAll === "allOwnSpirits"
                ? targets
                      .filter((t) => {
                          if (t.pid !== row.pid || taken.has(t.instanceId)) return false
                          const sp = state.players[t.pid].field.spirits.find((s) => s.instanceId === t.instanceId)
                          return sp !== undefined && sp.waiting?.kind !== "vanish"
                      })
                      .map((t) => t.instanceId)
                : row.candidates
        if (candidates.length < 2) continue
        if (effect.reviveGroupAll) {
            if (effect.cost?.exhaustSelf && (source.isRested || source.waiting?.kind === "destroy" || source.waiting?.kind === "vanish")) {
                group.pickMany[key] = []
                continue
            }
            const n = effect.cost?.opponentMillCount
            if (n !== undefined && !canPayOpponentMillCount(state, row.pid, n, getCard(source.cardId).type)) {
                group.pickMany[key] = []
                continue
            }
            const groupHandIdx = effect.cost?.handDiscardOne ? handIndices(state, row.pid, effect) : []
            if (effect.cost?.handDiscardOne && groupHandIdx.length === 0) {
                group.pickMany[key] = []
                continue
            }
            if (effect.cost?.fieldOrReserveOneToTrash && fieldOrReserveCoreCandidates(state, row.pid, candidates).length === 0) {
                group.pickMany[key] = []
                continue
            }
            if (effect.cost?.sourceCoresToTrash !== undefined && canPaySourceCoresToTrash(state, row.pid, source, effect, candidates.includes(source.instanceId)) !== null) {
                group.pickMany[key] = []
                continue
            }
            if (effect.cost?.action !== undefined && unpayableReason(state, row.pid, source, effect.cost.action, instColors(source), getCard(source.cardId).type) !== null) {
                group.pickMany[key] = []
                continue
            }
            return { pid: row.pid, source, effect, candidates, handIdx: groupHandIdx, maxPay: candidates.length }
        }
        if (effect.cost?.action !== undefined) {
            const maxPay = maxPayableReviveAction(state, row.pid, source, effect.cost.action, candidates.length)
            if (maxPay === 0) {
                group.pickMany[key] = []
                continue
            }
            return { pid: row.pid, source, effect, candidates, handIdx: [], maxPay }
        }
        const handIdx = handIndices(state, row.pid, effect)
        if (handIdx.length === 0) {
            group.pickMany[key] = []
            continue
        }
        return { pid: row.pid, source, effect, candidates, handIdx, maxPay: handIdx.length }
    }
    return null
}

function discardHand(state: GameState, pid: PlayerId, indices: number[]): void {
    const player = state.players[pid]
    const discarded: string[] = []
    for (const i of [...indices].sort((a, b) => b - a)) {
        const cardId = takeFromHand(state, pid, i)!
        putToTrash(state, pid, cardId)
        discarded.push(cardId)
    }
    if (discarded.length > 0) notifyHandDiscardedByEffect(state, pid, discarded, null)
}

function record(state: GameState, offer: { pid: PlayerId; source: CardInstance; effect: ReviveEffect }, bodies: string[], withLog = true): void {
    state.destroyGroup!.pickMany![keyOf(offer.source.instanceId, offer.effect.id)] = bodies
    if (withLog && bodies.length > 0) log(state, `${state.players[offer.pid].name}は${getCard(offer.source.cardId).name}の効果で、破壊される${bodies.length}体を復活させることにした。`)
}

function suspendBodies(
    state: GameState,
    offer: Offer,
    chosen: string[],
    context?: DestroyContext,
    bounce?: { order?: string[]; declined?: string[]; queueEvent?: string },
): void {
    const max = Math.min(offer.candidates.length, offer.maxPay)
    const isBounce = bounce !== undefined
    suspend(state, {
        pid: offer.pid,
        kind: "target",
        prompt: `${getCard(offer.source.cardId).name}：${isBounce ? "フィールドに残す" : "復活させる"}スピリットを選んでください（選んだものをもう一度押すと外れます）`,
        candidates: offer.candidates,
        selectedIds: chosen,
        counter: { label: isBounce ? "残す" : "戻す", current: chosen.length, max },
        skipLabel: chosen.length > 0 ? `これで${isBounce ? "残す" : "戻す"}（${chosen.length}体）` : isBounce ? "残さない" : "戻さない",
        optional: true,
        revivePickMany: {
            pid: offer.pid,
            sourceInstanceId: offer.source.instanceId,
            effectId: offer.effect.id,
            phase: "bodies",
            ...(context ? { context } : {}),
            ...(isBounce
                ? {
                      mode: "bounce" as const,
                      ...(bounce.order !== undefined ? { order: [...bounce.order] } : {}),
                      ...(bounce.declined !== undefined ? { declined: [...bounce.declined] } : {}),
                      ...(bounce.queueEvent !== undefined ? { queueEvent: bounce.queueEvent } : {}),
                  }
                : {}),
        },
        action: { type: "noop" },
        selfInstanceId: offer.source.instanceId,
    })
}

export function suspendBouncePickManyBodies(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: ReviveEffect,
    candidates: string[],
    maxPay: number,
    order: string[] | undefined,
    declined: string[],
    queueEvent?: string,
): void {
    suspendBodies(
        state,
        { pid, source, effect, candidates, handIdx: [], maxPay },
        [],
        undefined,
        { ...(order !== undefined ? { order } : {}), declined, ...(queueEvent !== undefined ? { queueEvent } : {}) },
    )
}

// 破棄する枚数。「手札1枚を破棄することで、そのスピリットすべてを残す」（reviveGroupAll）は体数に関わらず1枚
const cardsToDiscard = (effect: ReviveEffect, bodies: string[]): number => (effect.reviveGroupAll ? 1 : bodies.length)

function suspendCards(state: GameState, offer: Offer, bodies: string[], chosen: number[], context?: DestroyContext): void {
    suspend(state, {
        pid: offer.pid,
        kind: "card",
        prompt: `${getCard(offer.source.cardId).name}：破棄する手札を選んでください（選んだものをもう一度押すと外れます）`,
        candidates: [],
        cardZone: "hand",
        cardOwner: offer.pid,
        cardIndices: offer.handIdx,
        selectedCardIndices: chosen,
        counter: { label: "破棄する", current: chosen.length, max: cardsToDiscard(offer.effect, bodies) },
        skipLabel: `これで破棄する（${chosen.length}枚）`,
        optional: true,
        revivePickMany: { pid: offer.pid, sourceInstanceId: offer.source.instanceId, effectId: offer.effect.id, phase: "cards", chosenIds: bodies, ...(context ? { context } : {}) },
        action: { type: "noop" },
        selfInstanceId: offer.source.instanceId,
    })
}

function suspendGroupConfirm(state: GameState, offer: Offer, context?: DestroyContext): void {
    suspend(state, {
        pid: offer.pid,
        kind: "option",
        prompt: `${getCard(offer.source.cardId).name}：同時に破壊される${offer.candidates.length}体をフィールドに残しますか？`,
        candidates: offer.candidates,
        options: ["残す", "残さない"],
        optional: false,
        revivePickMany: { pid: offer.pid, sourceInstanceId: offer.source.instanceId, effectId: offer.effect.id, phase: "confirm", ...(context ? { context } : {}) },
        action: { type: "noop" },
        selfInstanceId: offer.source.instanceId,
    })
}

// 選択待ちを立てたら true（呼び出し元は destroyBatch フレームを積んで止まる）。
// 非対話は、候補の先頭から可能な限りの体数を選び、手札の該当カードは末尾から破棄する（簡略化）
export function askNextPickMany(state: GameState, targets: Target[], context?: DestroyContext): boolean {
    for (;;) {
        const offer = nextOffer(state, targets, context)
        if (!offer) return false
        if (offer.effect.reviveGroupAll) {
            const needsChoice = offer.effect.optional || offer.effect.cost !== undefined
            if (state.interactiveTargets && needsChoice) {
                suspendGroupConfirm(state, offer, context)
                return true
            }
            const n = offer.effect.cost?.opponentMillCount
            let ok = n === undefined || payOpponentMillCount(state, offer.pid, n, getCard(offer.source.cardId).type)
            if (ok && offer.effect.cost?.exhaustSelf) {
                if (offer.source.isRested || offer.source.waiting?.kind === "destroy" || offer.source.waiting?.kind === "vanish") ok = false
                else offer.source.isRested = true
            }
            if (ok && offer.effect.cost?.handDiscardOne) discardHand(state, offer.pid, offer.handIdx.slice(-1))
            if (ok && offer.effect.cost?.fieldOrReserveOneToTrash) {
                const cands = fieldOrReserveCoreCandidates(state, offer.pid, offer.candidates)
                ok = cands.length > 0 && payFieldOrReserveOneToTrash(state, offer.pid, cands[0]!)
            }
            if (ok && offer.effect.cost?.sourceCoresToTrash !== undefined) {
                ok = paySourceCoresToTrash(state, offer.pid, offer.source, offer.effect, offer.candidates.includes(offer.source.instanceId))
            }
            if (ok && offer.effect.cost?.action !== undefined) {
                record(state, offer, offer.candidates, needsChoice)
                resolveAction(state, offer.pid, offer.source, offer.effect.cost.action)
                continue
            }
            record(state, offer, ok ? offer.candidates : [], needsChoice)
            continue
        }
        if (state.interactiveTargets) {
            suspendBodies(state, offer, [], context)
            return true
        }
        const k = Math.min(offer.candidates.length, offer.maxPay)
        if (offer.effect.cost?.action !== undefined) {
            const bodies = offer.candidates.slice(0, k)
            record(state, offer, bodies)
            startRevivePickManyPayAction(state, offer.pid, offer.source, offer.effect, bodies, "destroy")
            continue
        }
        discardHand(state, offer.pid, offer.handIdx.slice(-k))
        record(state, offer, offer.candidates.slice(0, k))
    }
}

function queueBounceFlushAfterPickMany(state: GameState, order: string[] | undefined, declined: string[]): void {
    const existing = state.resumeStack.find((f): f is Extract<ResumeFrame, { kind: "bounceRedirectFlush" }> => f.kind === "bounceRedirectFlush")
    if (existing) {
        const mergedOrder = [...(existing.order ?? [])]
        for (const id of order ?? []) if (!mergedOrder.includes(id)) mergedOrder.push(id)
        if (mergedOrder.length > 0) existing.order = mergedOrder
        const mergedDeclined = [...(existing.declined ?? [])]
        for (const k of declined) if (!mergedDeclined.includes(k)) mergedDeclined.push(k)
        if (mergedDeclined.length > 0) existing.declined = mergedDeclined
    } else {
        pushResumeFrames(state, [{ kind: "bounceRedirectFlush", ...(order ? { order: [...order] } : {}), ...(declined.length > 0 ? { declined: [...declined] } : {}) }])
    }
}

// 選択待ちへの応答。選択中はエラーなら選択待ちを残し、確定したら次の発生源へ進む（無ければ破壊バッチの再開に任せる）
export function resolveRevivePickMany(
    state: GameState,
    pending: PendingChoice,
    instanceId?: string,
    cardIndex?: number,
    option?: string,
    flush?: (state: GameState, order?: string[], declined?: string[]) => void,
): string | null {
    const info = pending.revivePickMany!
    const source = findInstanceAnywhere(state, info.sourceInstanceId)
    const effect = source ? getCard(source.cardId).effects.find((x): x is ReviveEffect => x.kind === "reviveOnDestroy" && x.id === info.effectId) : undefined
    const max = pending.counter?.max ?? 0
    if (!source || !effect) return "選択できません"
    const handIdx = effect.cost?.action !== undefined ? [] : handIndices(state, info.pid, effect)
    const maxPay = effect.cost?.action !== undefined ? max : handIdx.length
    const offer: Offer = { pid: info.pid, source, effect, candidates: pending.candidates, handIdx, maxPay }

    if (info.phase === "confirm") {
        if (option !== "残す" && option !== "残さない") return "選択できない候補です"
        state.pendingChoice = null
        if (option === "残す" && effect.cost?.handDiscardOne) {
            suspendCards(state, offer, pending.candidates, [], info.context)
            return null
        }
        if (option === "残す" && effect.cost?.fieldOrReserveOneToTrash) {
            const cands = fieldOrReserveCoreCandidates(state, info.pid, pending.candidates)
            if (cands.length === 0) {
                record(state, offer, [])
                return proceed(state)
            }
            if (cands.length === 1) {
                const ok = payFieldOrReserveOneToTrash(state, info.pid, cands[0]!)
                record(state, offer, ok ? pending.candidates : [])
                return proceed(state)
            }
            suspend(state, {
                pid: info.pid,
                kind: "target",
                prompt: `${getCard(source.cardId).name}：トラッシュに置くコアを、リザーブか自分のスピリット/ネクサスから1個選んでください`,
                candidates: cands,
                optional: false,
                revivePickMany: { pid: info.pid, sourceInstanceId: source.instanceId, effectId: effect.id, phase: "core", chosenIds: pending.candidates, ...(info.context ? { context: info.context } : {}) },
                action: { type: "noop" },
                selfInstanceId: source.instanceId,
            })
            return null
        }
        if (option === "残す" && effect.cost?.action !== undefined) {
            record(state, offer, pending.candidates)
            resolveAction(state, info.pid, source, effect.cost.action)
            if (state.pendingChoice) return null
            return proceed(state)
        }
        if (option === "残す") {
            const n = effect.cost?.opponentMillCount
            let ok = n === undefined || payOpponentMillCount(state, info.pid, n, getCard(source.cardId).type)
            if (ok && effect.cost?.exhaustSelf) {
                if (source.isRested || source.waiting?.kind === "destroy" || source.waiting?.kind === "vanish") ok = false
                else source.isRested = true
            }
            if (ok && effect.cost?.sourceCoresToTrash !== undefined) {
                ok = paySourceCoresToTrash(state, info.pid, source, effect, pending.candidates.includes(source.instanceId))
            }
            record(state, offer, ok ? pending.candidates : [])
        } else {
            record(state, offer, [])
        }
        return proceed(state)
    }

    if (info.phase === "core") {
        if (instanceId === undefined || !pending.candidates.includes(instanceId)) return "選択できない対象です"
        state.pendingChoice = null
        const ok = payFieldOrReserveOneToTrash(state, info.pid, instanceId)
        record(state, offer, ok ? (info.chosenIds ?? []) : [])
        return proceed(state)
    }

    if (info.phase === "bodies") {
        const chosen = pending.selectedIds ?? []
        const bounceOpt = info.mode === "bounce" ? { ...(info.order !== undefined ? { order: info.order } : {}), ...(info.declined !== undefined ? { declined: info.declined } : {}), ...(info.queueEvent !== undefined ? { queueEvent: info.queueEvent } : {}) } : undefined
        if (instanceId !== undefined) {
            if (!pending.candidates.includes(instanceId)) return "選択できない対象です"
            if (!chosen.includes(instanceId) && chosen.length >= max) return `これ以上選べません（上限${max}体）`
            suspendBodies(state, offer, chosen.includes(instanceId) ? chosen.filter((id) => id !== instanceId) : [...chosen, instanceId], info.context, bounceOpt)
            return null
        }
        if (info.mode === "bounce") {
            state.pendingChoice = null
            const nextDeclined = [...(info.declined ?? [])]
            for (const cid of pending.candidates) {
                const k = `${cid}:${source.instanceId}:${effect.id}`
                if (!nextDeclined.includes(k)) nextDeclined.push(k)
            }
            if (chosen.length === 0) {
                if (info.queueEvent !== undefined) return null
                if (flush) flush(state, info.order, nextDeclined)
                else queueBounceFlushAfterPickMany(state, info.order, nextDeclined)
                return null
            }
            if (info.queueEvent === undefined) queueBounceFlushAfterPickMany(state, info.order, nextDeclined)
            startRevivePickManyPayAction(state, info.pid, source, effect, chosen, "bounce")
            return null
        }
        if (chosen.length === 0) {
            state.pendingChoice = null
            record(state, offer, [])
            return proceed(state)
        }
        if (effect.cost?.action !== undefined) {
            state.pendingChoice = null
            record(state, offer, chosen)
            startRevivePickManyPayAction(state, info.pid, source, effect, chosen, "destroy")
            if (state.pendingChoice) return null
            return proceed(state)
        }
        suspendCards(state, offer, chosen, [], info.context)
        return null
    }

    const bodies = info.chosenIds ?? []
    const need = cardsToDiscard(effect, bodies)
    const chosen = pending.selectedCardIndices ?? []
    if (cardIndex !== undefined) {
        if (!(pending.cardIndices ?? []).includes(cardIndex)) return "選択できない対象です"
        if (!chosen.includes(cardIndex) && chosen.length >= need) return `これ以上選べません（${need}枚）`
        suspendCards(state, offer, bodies, chosen.includes(cardIndex) ? chosen.filter((i) => i !== cardIndex) : [...chosen, cardIndex], info.context)
        return null
    }
    if (chosen.length !== need) return `破棄する手札を${need}枚選んでください`
    state.pendingChoice = null
    discardHand(state, info.pid, chosen)
    log(state, `${state.players[info.pid].name}は手札${chosen.length}枚を破棄した。`)
    record(state, offer, bodies)
    return proceed(state)
}

function proceed(state: GameState): null {
    // 選択を出した破壊バッチの続き（いちばん内側＝先頭に近いもの）。入れ子の処理で先頭が別のフレームでも拾えるよう探す
    const batch = state.resumeStack.find((f): f is Extract<ResumeFrame, { kind: "destroyBatch" }> => f.kind === "destroyBatch")
    if (!batch) return null
    if (askNextPickMany(state, batch.targets, batch.context)) return null
    return null
}
