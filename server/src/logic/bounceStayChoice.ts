// 戻し待機中の任意の「フィールドに残る」（reviveOnDestroy.alsoOnReturn＋optional:true。BS19-X02・BS41-030）。
// flushBounces で新しく待機に入った個体（fresh）を集めた直後、行き先選択・順番選択より前に1体ずつ持ち主へ確認する。
// 選択待ちと再開は bounceRedirectChoice.ts と同じく bounceRedirectFlush フレームを使う
import { restedByKind } from "../../../shared/rules/braveKind"
import { canDiscardHand, cardHasColor, cardIsType, effectSources, hostsOf, instColors, lentSpiritsOf, matchesTarget, selfHostsOf } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, EffectDef, GameState, PendingChoice, PlayerId, ResumeFrame } from "../type"
import { currentLevel, findBattler, findNexus, getCard, log, pushResumeFrames, suspend } from "./GameState"
import { canPayDiscardUnderOne, canPayOpponentLifeOneToVoid, canPayReserveOneToSelf, canPaySourceCoresToTrash, canPayTrashNonSoulOneToLife, canPayVoidOneToLife, canPayVoidOneToSelf, markReviveLimitUsed, matchesRevivePhaseTurn, maxPayableReviveAction, payDiscardUnderOne, payOpponentLifeOneToVoid, payReserveOneToSelf, paySourceCoresToTrash, payTrashNonSoulOneToLife, payVoidOneToLife, payVoidOneToSelf, placeVoidCoresOnRevived, reviveActionUnpayableReason, reviveLimitBlocked, runReviveThen, startRevivePayAction, startRevivePickManyPayAction, startReviveSummonSpiritFromHand, summonSpiritFromHandCandidates, applyKourinStack, canPayOwnLifeOneToSelf, kourinStackCandidates, payOwnLifeOneToSelf } from "./reviveCostHelpers"
import { suspendBouncePickManyBodies } from "./revivePickMany"
import { ownHandDiscardModFor } from "./actions/drawDiscard"
import { queueHandReduced } from "./fieldEventTriggers"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { canPayCoresToLeaving, startCoresToLeaving } from "./reviveCoreDistribute"
import { alsoOnReturnCovers } from "./bounceGate"
import { needsLifeSoulChoice } from "./lifeCores"

type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>

// alsoOnReturn＋optional（戻し待機中の「フィールドに残る」確認）でこのファイルが判定・支払いできる
// reviveOnDestroy.cost 本軸（server/src/types/effectDefTrigger.ts の REVIVE_ON_DESTROY_COST_AXES の部分集合）。
// ここに無い軸を alsoOnReturn 付きで書くと validate-cards が落ちる（#2398）
export const BOUNCE_STAY_COST_AXES = [
    "exhaustSelf", "sourceCoresToTrash", "handDiscardOne", "discardUnderOne", "voidOneToSelf", "voidOneToLife",
    "trashNonSoulOneToLife", "opponentLifeOneToVoid", "coresToLeaving", "summonSpiritFromHand",
    "kourinStack", "ownLifeOneToSelf", "reserveOneToSelf", "action",
] as const

function offerKey(instanceId: string, sourceInstanceId: string, effectId: string): string {
    return `${instanceId}:${sourceInstanceId}:${effectId}`
}

function queueBounceStayFlush(state: GameState, order: string[] | undefined, declined: string[]): void {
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

// cost.handDiscardOne（F47-25・SD47-003-2）で破棄できる手札の添字。revive.ts の同コストと同じ絞り
function handDiscardIndices(state: GameState, ownerPid: PlayerId, source: CardInstance, effect: ReviveEffect): number[] {
    if (!canDiscardHand(state, ownerPid)) return []
    if (ownHandDiscardModFor(state, ownerPid, instColors(source), getCard(source.cardId).type) >= 1) return []
    const cardType = effect.cost?.handDiscardCardType
    const cardColor = effect.cost?.handDiscardColor
    return state.players[ownerPid].hand.flatMap((id, i) => {
        const c = getCard(id)
        if (cardType !== undefined && !cardIsType(state, ownerPid, c, cardType)) return []
        if (cardColor !== undefined && !cardHasColor(c, cardColor, "hand")) return []
        return [i]
    })
}

function sourceIncludedInBounceStay(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect): boolean {
    if (source.instanceId === inst.instanceId) return true
    const sw = source.waiting
    if (sw?.kind !== "return" || sw.resolving === true || sw.to === "burst" || sw.byOpponent !== true) return false
    if (!alsoOnReturnCovers(effect, sw.to)) return false
    if (effect.reviveGroupAll === "allOwnSpirits") return state.players[ownerPid].field.spirits.includes(source)
    if (effect.reviveGroupAll === true) return effect.includeSelf === true || matchesTarget(state, ownerPid, source, effect.filter, source.instanceId)
    return false
}

function canPayBounceStayCost(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect): boolean {
    const cost = effect.cost
    if (cost === undefined) return true
    if (cost.exhaustSelf === true) return !source.isRested && source.waiting === undefined
    if (cost.sourceCoresToTrash !== undefined) return canPaySourceCoresToTrash(state, ownerPid, source, effect, sourceIncludedInBounceStay(state, ownerPid, inst, source, effect)) === null
    if (cost.handDiscardOne === true) return handDiscardIndices(state, ownerPid, source, effect).length > 0
    if (cost.discardUnderOne === true) return canPayDiscardUnderOne(inst) === null
    if (cost.voidOneToSelf === true) return canPayVoidOneToSelf(state, ownerPid, inst, source) === null
    if (cost.voidOneToLife === true) return canPayVoidOneToLife(state, ownerPid, inst, source) === null
    if (cost.trashNonSoulOneToLife === true) return canPayTrashNonSoulOneToLife(state, ownerPid) === null
    if (cost.reserveOneToSelf === true) return canPayReserveOneToSelf(state, ownerPid) === null
    if (cost.opponentLifeOneToVoid === true) return canPayOpponentLifeOneToVoid(state, ownerPid, inst) === null
    if (cost.coresToLeaving !== undefined) return canPayCoresToLeaving(state, ownerPid, source, cost.coresToLeaving)
    if (cost.summonSpiritFromHand !== undefined) return summonSpiritFromHandCandidates(state, ownerPid, inst, source, effect).length > 0
    if (cost.action !== undefined) return reviveActionUnpayableReason(state, ownerPid, inst, source, effect) === null
    if (cost.kourinStack !== undefined) return kourinStackCandidates(state, ownerPid, inst, effect).length > 0
    if (cost.ownLifeOneToSelf === true) return canPayOwnLifeOneToSelf(state, ownerPid, inst) === null
    // ここへ来る cost 本軸は戻し経路で払えない形。alsoOnReturn 付きで書くと validate-cards が落ちる（#2398）
    return false
}

function payBounceStayCost(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect, chosenCardIndex?: number, soulFromLife?: boolean): boolean {
    const cost = effect.cost
    if (cost === undefined) return true
    if (cost.exhaustSelf === true) {
        if (source.isRested || source.waiting !== undefined) return false
        source.isRested = true
        return true
    }
    if (cost.sourceCoresToTrash !== undefined) {
        return paySourceCoresToTrash(state, ownerPid, source, effect, sourceIncludedInBounceStay(state, ownerPid, inst, source, effect))
    }
    if (cost.handDiscardOne === true) {
        const indices = handDiscardIndices(state, ownerPid, source, effect)
        const index = chosenCardIndex !== undefined && indices.includes(chosenCardIndex) ? chosenCardIndex : chosenCardIndex === undefined ? indices[indices.length - 1] : undefined
        if (index === undefined) return false
        const player = state.players[ownerPid]
        const cardId = player.hand.splice(index, 1)[0]!
        player.trashCards.push(cardId)
        log(state, `${player.name}は手札の${getCard(cardId).name}を破棄した。`)
        queueHandReduced(state, ownerPid, 1)
        notifyCardsPutToTrashByEffect(state, ownerPid, [{ cardId, from: "hand" }])
        return true
    }
    if (cost.discardUnderOne === true) return payDiscardUnderOne(state, ownerPid, inst)
    if (cost.voidOneToSelf === true) return payVoidOneToSelf(state, ownerPid, inst, source)
    if (cost.voidOneToLife === true) return payVoidOneToLife(state, ownerPid, inst, source)
    if (cost.trashNonSoulOneToLife === true) return payTrashNonSoulOneToLife(state, ownerPid, inst)
    if (cost.reserveOneToSelf === true) return payReserveOneToSelf(state, ownerPid, inst)
    if (cost.opponentLifeOneToVoid === true) return payOpponentLifeOneToVoid(state, ownerPid, inst)
    if (cost.ownLifeOneToSelf === true) return payOwnLifeOneToSelf(state, ownerPid, inst, effect, soulFromLife)
    // kourinStack の支払い（重ねる手順）は、待機を解いて残したあと applyBounceStay が行う
    if (cost.kourinStack !== undefined) return kourinStackCandidates(state, ownerPid, inst, effect).length > 0
    return false
}

function applyBounceStay(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect, chosenCardIndex?: number, soulFromLife?: boolean): boolean {
    // kourinStack で重ねる1枚は支払い前に控える（重ねるのは待機を解いたあと。破壊経路と同じ順番）
    let kourinCardId: string | undefined
    if (effect.cost?.kourinStack !== undefined) {
        const indices = kourinStackCandidates(state, ownerPid, inst, effect)
        const index = chosenCardIndex !== undefined && indices.includes(chosenCardIndex) ? chosenCardIndex : chosenCardIndex === undefined ? indices[0] : undefined
        if (index === undefined) return false
        kourinCardId = state.players[ownerPid].hand[index]!
    }
    if (!payBounceStayCost(state, ownerPid, inst, source, effect, chosenCardIndex, soulFromLife)) return false
    markReviveLimitUsed(state, ownerPid, effect, source)
    noteCoverage(effect, "reviveOnDestroy")
    if ("toTegamoto" in effect.revived && inst.waiting?.kind === "return") {
        // フィールドは離れるので、戻し待機のまま行き先だけを変える
        inst.waiting.to = "tegamoto"
        log(state, `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、${getCard(source.cardId).name}の効果で手札/デッキに戻る代わりに手元に置かれる。`)
        runReviveThen(state, ownerPid, inst, effect, source.instanceId)
        return true
    }
    delete inst.waiting
    if (effect.alsoVoidCoreToRevived) placeVoidCoresOnRevived(state, ownerPid, inst, source, effect.alsoVoidCoreToRevived)
    if ("rested" in effect.revived) inst.isRested = restedByKind(inst.cardId, effect.revived.rested)
    const stayed = "rested" in effect.revived ? (effect.revived.rested ? "疲労" : "回復") + "状態でフィールドに残った" : "フィールドに残った"
    log(state, `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、${getCard(source.cardId).name}の効果で手札/デッキに戻る代わりに${stayed}。`)
    if (kourinCardId !== undefined) applyKourinStack(state, ownerPid, inst, effect, kourinCardId)
    // FP18-13（PB18-U07・Q24462）：同時に離れる自分のスピリットすべてを残す
    if (effect.reviveGroupAll === "allOwnSpirits") {
        for (const other of state.players[ownerPid].field.spirits) {
            if (other.instanceId === inst.instanceId) continue
            const ow = other.waiting
            if (ow?.kind !== "return" || ow.resolving === true || ow.to === "burst" || ow.byOpponent !== true) continue
            if (!alsoOnReturnCovers(effect, ow.to)) continue
            delete other.waiting
            if ("rested" in effect.revived) other.isRested = restedByKind(other.cardId, effect.revived.rested)
            log(state, `${state.players[ownerPid].name}の${getCard(other.cardId).name}は、${getCard(source.cardId).name}の効果で手札/デッキに戻る代わりに${stayed}。`)
        }
    }
    // F48-17（BS48-059）：破壊から残ったときと同じ runReviveThen で続きを解決する
    runReviveThen(state, ownerPid, inst, effect, source.instanceId)
    return true
}

function findBounceStayOffer(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    declined: string[],
): { ownerPid: PlayerId; inst: CardInstance; source: CardInstance; effect: ReviveEffect; key: string } | null {
    for (const { pid: ownerPid, inst } of fresh) {
        const w = inst.waiting
        if (w?.kind !== "return" || w.resolving === true || w.to === "burst" || w.byOpponent !== true) continue
        const suppressSelf = w.suppressLeaveEffects === true
        const level = currentLevel(inst).level
        if (!suppressSelf) {
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self" || effect.optional !== true) continue
                if (!alsoOnReturnCovers(effect, w.to)) continue
                if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                if (!entryActive(state, ownerPid, inst, effect, level)) continue
                if (reviveLimitBlocked(state, ownerPid, effect, inst)) continue
                if (!matchesTarget(state, ownerPid, inst, effect.filter, inst.instanceId)) continue
                const key = offerKey(inst.instanceId, inst.instanceId, effect.id)
                if (declined.includes(key)) continue
                if (!canPayBounceStayCost(state, ownerPid, inst, inst, effect)) continue
                return { ownerPid, inst, source: inst, effect, key }
            }
            // 合体中ブレイヴの scope:"self" + whileCombined 由来（revive.ts と同じ形。SD54-010）
            for (const brave of state.players[ownerPid].field.combinedBraves) {
                if (!hostsOf(state.players[ownerPid], brave).some((h) => h.instanceId === inst.instanceId)) continue
                const braveLevel = currentLevel(brave).level
                for (const effect of getCard(brave.cardId).effects) {
                    if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self" || effect.whileCombined === undefined || effect.optional !== true) continue
                    if (!alsoOnReturnCovers(effect, w.to)) continue
                    if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                    if (!entryActive(state, ownerPid, brave, effect, braveLevel, inst)) continue
                    if (reviveLimitBlocked(state, ownerPid, effect, brave)) continue
                    if (!matchesTarget(state, ownerPid, inst, effect.filter, brave.instanceId)) continue
                    const key = offerKey(inst.instanceId, brave.instanceId, effect.id)
                    if (declined.includes(key)) continue
                    if (!canPayBounceStayCost(state, ownerPid, inst, brave, effect)) continue
                    return { ownerPid, inst, source: brave, effect, key }
                }
            }
            // 置かれたスピリットカードから得た scope:"self"（SJ19-02）
            for (const lent of lentSpiritsOf(state.players[ownerPid], inst)) {
                const lentLevel = currentLevel(lent).level
                for (const effect of getCard(lent.cardId).effects) {
                    if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self" || effect.optional !== true) continue
                    if (!alsoOnReturnCovers(effect, w.to)) continue
                    if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                    if (!entryActive(state, ownerPid, lent, effect, lentLevel, inst)) continue
                    if (reviveLimitBlocked(state, ownerPid, effect, lent)) continue
                    if (!matchesTarget(state, ownerPid, inst, effect.filter, lent.instanceId)) continue
                    const key = offerKey(inst.instanceId, lent.instanceId, effect.id)
                    if (declined.includes(key)) continue
                    if (!canPayBounceStayCost(state, ownerPid, inst, lent, effect)) continue
                    return { ownerPid, inst, source: lent, effect, key }
                }
            }
        }
        for (const source of effectSources(state, ownerPid)) {
            if (suppressSelf && (source.instanceId === inst.instanceId || selfHostsOf(state.players[ownerPid], source).some((h) => h.instanceId === inst.instanceId))) continue
            const sourceLevel = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "reviveOnDestroy" || effect.scope !== "ownAll" || effect.optional !== true) continue
                if (!alsoOnReturnCovers(effect, w.to)) continue
                if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                // CB04-070：もともと手元行きなら「手元に置く」確認は行き先が変わらないので聞かない
                if (w.to === "tegamoto" && "toTegamoto" in effect.revived) continue
                if (!entryActive(state, ownerPid, source, effect, sourceLevel)) continue
                if (reviveLimitBlocked(state, ownerPid, effect, source)) continue
                const isIncludedSelf = effect.includeSelf === true && source.instanceId === inst.instanceId
                if (!isIncludedSelf && !matchesTarget(state, ownerPid, inst, effect.filter, source.instanceId)) continue
                const key = offerKey(inst.instanceId, source.instanceId, effect.id)
                if (declined.includes(key)) continue
                if (!canPayBounceStayCost(state, ownerPid, inst, source, effect)) continue
                return { ownerPid, inst, source, effect, key }
            }
        }
    }
    return null
}

export function suspendBounceStayChoiceIfNeeded(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    order: string[] | undefined,
    declined: string[] = [],
): boolean {
    if (state.winner) return false
    const queuedDeclined = state.resumeStack
        .filter((f): f is Extract<ResumeFrame, { kind: "bounceRedirectFlush" }> => f.kind === "bounceRedirectFlush")
        .flatMap((f) => f.declined ?? [])
    if (queuedDeclined.length > 0) {
        const merged = [...declined]
        for (const k of queuedDeclined) if (!merged.includes(k)) merged.push(k)
        declined = merged
    }
    while (true) {
        const offer = findBounceStayOffer(state, fresh, declined)
        if (!offer) return false
        if (offer.effect.cost?.coresToLeaving !== undefined) {
            const spec = offer.effect.cost.coresToLeaving
            const groupCandidates = fresh
                .filter(
                    (m) =>
                        m.pid === offer.ownerPid &&
                        m.inst.waiting?.kind === "return" &&
                        m.inst.waiting.resolving !== true &&
                        m.inst.waiting.to !== "burst" &&
                        alsoOnReturnCovers(offer.effect, m.inst.waiting.to) &&
                        m.inst.waiting.byOpponent === true &&
                        matchesTarget(state, offer.ownerPid, m.inst, offer.effect.filter, offer.source.instanceId) &&
                        !declined.includes(offerKey(m.inst.instanceId, offer.source.instanceId, offer.effect.id)),
                )
                .map((m) => m.inst)
            if (!state.interactiveTargets) {
                startCoresToLeaving(state, offer.ownerPid, offer.source, offer.effect, spec, groupCandidates, { mode: "bounce", declined, ...(order !== undefined ? { order } : {}) })
                const nextDeclined = [...declined]
                for (const c of groupCandidates) {
                    const k = offerKey(c.instanceId, offer.source.instanceId, offer.effect.id)
                    if (!nextDeclined.includes(k)) nextDeclined.push(k)
                }
                declined = nextDeclined
                continue
            }
            if (state.pendingChoice) {
                queueBounceStayFlush(state, order, declined)
                return true
            }
            if (startCoresToLeaving(state, offer.ownerPid, offer.source, offer.effect, spec, groupCandidates, { mode: "bounce", declined, ...(order !== undefined ? { order } : {}) })) {
                return true
            }
            declined = [...declined, offer.key]
            continue
        }
        if (offer.effect.pickMany === true && offer.effect.cost?.action !== undefined) {
            const groupCandidates = fresh
                .filter(
                    (m) =>
                        m.pid === offer.ownerPid &&
                        m.inst.waiting?.kind === "return" &&
                        m.inst.waiting.resolving !== true &&
                        m.inst.waiting.to !== "burst" &&
                        alsoOnReturnCovers(offer.effect, m.inst.waiting.to) &&
                        m.inst.waiting.byOpponent === true &&
                        ((offer.effect.includeSelf === true && offer.source.instanceId === m.inst.instanceId) ||
                            matchesTarget(state, offer.ownerPid, m.inst, offer.effect.filter, offer.source.instanceId)) &&
                        !declined.includes(offerKey(m.inst.instanceId, offer.source.instanceId, offer.effect.id)),
                )
                .map((m) => m.inst)
            if (groupCandidates.length >= 2) {
                const nextDeclined = [...declined]
                for (const c of groupCandidates) {
                    const k = offerKey(c.instanceId, offer.source.instanceId, offer.effect.id)
                    if (!nextDeclined.includes(k)) nextDeclined.push(k)
                }
                const maxPay = maxPayableReviveAction(state, offer.ownerPid, offer.source, offer.effect.cost.action, groupCandidates.length)
                if (maxPay === 0) {
                    declined = nextDeclined
                    continue
                }
                if (!state.interactiveTargets) {
                    const bodies = groupCandidates.slice(0, Math.min(groupCandidates.length, maxPay)).map((c) => c.instanceId)
                    const hadFlush = state.resumeStack.some((f) => f.kind === "bounceRedirectFlush")
                    queueBounceStayFlush(state, order, nextDeclined)
                    startRevivePickManyPayAction(state, offer.ownerPid, offer.source, offer.effect, bodies, "bounce")
                    if (state.pendingChoice) return true
                    if (!hadFlush) {
                        const idx = state.resumeStack.findIndex((f) => f.kind === "bounceRedirectFlush")
                        if (idx >= 0) state.resumeStack.splice(idx, 1)
                    }
                    declined = nextDeclined
                    continue
                }
                if (state.pendingChoice) {
                    queueBounceStayFlush(state, order, declined)
                    return true
                }
                suspendBouncePickManyBodies(
                    state,
                    offer.ownerPid,
                    offer.source,
                    offer.effect,
                    groupCandidates.map((c) => c.instanceId),
                    maxPay,
                    order,
                    declined,
                )
                return true
            }
        }
        if (!state.interactiveTargets) {
            if (offer.effect.cost?.action !== undefined) {
                const hadFlush = state.resumeStack.some((f) => f.kind === "bounceRedirectFlush")
                queueBounceStayFlush(state, order, declined)
                startRevivePayAction(state, offer.ownerPid, offer.inst, offer.source, offer.effect, "bounce")
                if (state.pendingChoice) return true
                if (!hadFlush) {
                    const idx = state.resumeStack.findIndex((f) => f.kind === "bounceRedirectFlush")
                    if (idx >= 0) state.resumeStack.splice(idx, 1)
                }
                if (offer.inst.waiting?.kind === "return") declined = [...declined, offer.key]
                continue
            }
            if (offer.effect.cost?.summonSpiritFromHand !== undefined) {
                const indices = summonSpiritFromHandCandidates(state, offer.ownerPid, offer.inst, offer.source, offer.effect)
                if (indices.length > 0) {
                    queueBounceStayFlush(state, order, declined)
                    startReviveSummonSpiritFromHand(state, offer.ownerPid, offer.inst, offer.source, offer.effect, "bounce", indices[0]!)
                    return true
                }
                declined = [...declined, offer.key]
                continue
            }
            if (!applyBounceStay(state, offer.ownerPid, offer.inst, offer.source, offer.effect)) {
                declined = [...declined, offer.key]
            } else if (state.pendingChoice && !state.winner) {
                queueBounceStayFlush(state, order, declined)
                return true
            }
            continue
        }
        if (state.pendingChoice) {
            queueBounceStayFlush(state, order, declined)
            return true
        }
        const toTegamoto = "toTegamoto" in offer.effect.revived
        const toHand = "toHand" in offer.effect.revived
        suspend(state, {
            pid: offer.ownerPid,
            kind: "option",
            prompt: `${getCard(offer.source.cardId).name}：${getCard(offer.inst.cardId).name}を${toHand ? "手札に戻し" : toTegamoto ? "手元に置き" : "フィールドに残し"}ますか？`,
            candidates: [],
            options: toHand ? ["手札に戻す", "戻さない"] : toTegamoto ? ["手元に置く", "置かない"] : ["フィールドに残る", "残らない"],
            optional: false,
            bounceStayChoice: {
                pid: offer.ownerPid,
                instanceId: offer.inst.instanceId,
                sourceInstanceId: offer.source.instanceId,
                sourceCardId: offer.source.cardId,
                effectId: offer.effect.id,
                declined: [...declined],
                ...(order !== undefined ? { order: [...order] } : {}),
            },
            action: { type: "noop" },
            selfInstanceId: offer.inst.instanceId,
        })
        return true
    }
}

export function applyBounceStayChoice(
    state: GameState,
    pending: PendingChoice,
    option: string | undefined,
    flush: (state: GameState, order?: string[], declined?: string[]) => void,
    cardIndex?: number,
): string | null {
    const info = pending.bounceStayChoice
    if (!info) return "選択待ちが見つかりません"
    if (pending.kind === "card") {
        if (cardIndex === undefined || !(pending.cardIndices ?? []).includes(cardIndex)) return "選択できないカードです"
        state.pendingChoice = null
        const inst = findBattler(state.players[info.pid], info.instanceId)
        const source =
            findBattler(state.players[info.pid], info.sourceInstanceId) ??
            findNexus(state.players[info.pid], info.sourceInstanceId) ??
            effectSources(state, info.pid).find((s) => s.instanceId === info.sourceInstanceId)
        const effect = getCard(info.sourceCardId).effects.find((e): e is ReviveEffect => e.kind === "reviveOnDestroy" && e.id === info.effectId)
        if (inst && inst.waiting?.kind === "return" && source && effect && effect.cost?.handDiscardOne === true) {
            applyBounceStay(state, info.pid, inst, source, effect, cardIndex)
            if (state.pendingChoice && !state.winner) {
                queueBounceStayFlush(state, info.order, info.declined)
                return null
            }
            flush(state, info.order, info.declined)
            return null
        }
        if (inst && inst.waiting?.kind === "return" && source && effect && effect.cost?.kourinStack !== undefined) {
            applyBounceStay(state, info.pid, inst, source, effect, cardIndex)
            flush(state, info.order, info.declined)
            return null
        }
        if (inst && inst.waiting?.kind === "return" && source && effect && effect.cost?.summonSpiritFromHand !== undefined) {
            queueBounceStayFlush(state, info.order, info.declined)
            startReviveSummonSpiritFromHand(state, info.pid, inst, source, effect, "bounce", cardIndex)
            return null
        }
        flush(state, info.order, info.declined)
        return null
    }
    if (option === undefined || !(pending.options ?? []).includes(option)) return "選択できない候補です"
    state.pendingChoice = null
    const key = offerKey(info.instanceId, info.sourceInstanceId, info.effectId)
    if (info.soulChoice === true) {
        const inst = findBattler(state.players[info.pid], info.instanceId)
        const source =
            findBattler(state.players[info.pid], info.sourceInstanceId) ??
            findNexus(state.players[info.pid], info.sourceInstanceId) ??
            effectSources(state, info.pid).find((s) => s.instanceId === info.sourceInstanceId)
        const effect = getCard(info.sourceCardId).effects.find((e): e is ReviveEffect => e.kind === "reviveOnDestroy" && e.id === info.effectId)
        if (inst && inst.waiting?.kind === "return" && source && effect) {
            applyBounceStay(state, info.pid, inst, source, effect, undefined, option.includes("[ソウルコア]を含める"))
        }
        flush(state, info.order, info.declined)
        return null
    }
    if (option === "残らない" || option === "置かない" || option === "戻さない") {
        const nextDeclined = info.declined.includes(key) ? info.declined : [...info.declined, key]
        flush(state, info.order, nextDeclined)
        return null
    }
    const inst = findBattler(state.players[info.pid], info.instanceId)
    const source =
        findBattler(state.players[info.pid], info.sourceInstanceId) ??
        findNexus(state.players[info.pid], info.sourceInstanceId) ??
        effectSources(state, info.pid).find((s) => s.instanceId === info.sourceInstanceId)
    const effect = getCard(info.sourceCardId).effects.find((e): e is ReviveEffect => e.kind === "reviveOnDestroy" && e.id === info.effectId)
    if (inst && inst.waiting?.kind === "return" && source && effect && canPayBounceStayCost(state, info.pid, inst, source, effect)) {
        if (effect.cost?.handDiscardOne === true) {
            const indices = handDiscardIndices(state, info.pid, source, effect)
            if (indices.length > 1 && state.interactiveTargets) {
                suspend(state, {
                    pid: info.pid,
                    kind: "card",
                    prompt: `${getCard(source.cardId).name}：破棄する手札1枚を選んでください`,
                    candidates: [],
                    cardZone: "hand",
                    cardOwner: info.pid,
                    cardIndices: indices,
                    optional: false,
                    bounceStayChoice: info,
                    action: { type: "noop" },
                    selfInstanceId: inst.instanceId,
                    sourceCardId: source.cardId,
                })
                return null
            }
        }
        if (effect.cost?.summonSpiritFromHand !== undefined) {
            const indices = summonSpiritFromHandCandidates(state, info.pid, inst, source, effect)
            if (indices.length > 1 && state.interactiveTargets) {
                suspend(state, {
                    pid: info.pid,
                    kind: "card",
                    prompt: `${getCard(source.cardId).name}：召喚する手札のスピリット1枚を選んでください`,
                    candidates: [],
                    cardIndices: indices,
                    optional: false,
                    bounceStayChoice: info,
                    action: { type: "noop" },
                    selfInstanceId: inst.instanceId,
                    sourceCardId: source.cardId,
                })
                return null
            }
            if (indices.length > 0) {
                queueBounceStayFlush(state, info.order, info.declined)
                startReviveSummonSpiritFromHand(state, info.pid, inst, source, effect, "bounce", indices[0]!)
                return null
            }
        }
        if (effect.cost?.action !== undefined) {
            const hadFlush = state.resumeStack.some((f) => f.kind === "bounceRedirectFlush")
            // コストを払っても条件で残れないことがある（actionStaysIf）ので、払った組は聞き直さない
            const paid = effect.cost.actionStaysIf === undefined ? info.declined : [...info.declined, key]
            queueBounceStayFlush(state, info.order, paid)
            startRevivePayAction(state, info.pid, inst, source, effect, "bounce")
            if (state.pendingChoice) return null
            if (!hadFlush) {
                const idx = state.resumeStack.findIndex((f) => f.kind === "bounceRedirectFlush")
                if (idx >= 0) state.resumeStack.splice(idx, 1)
            }
            flush(state, info.order, paid)
            return null
        }
        if (effect.cost?.kourinStack !== undefined) {
            const indices = kourinStackCandidates(state, info.pid, inst, effect)
            if (indices.length > 1 && state.interactiveTargets) {
                suspend(state, {
                    pid: info.pid,
                    kind: "card",
                    prompt: `${getCard(source.cardId).name}：《煌臨》で重ねる手札のカード1枚を選んでください`,
                    candidates: [],
                    cardZone: "hand",
                    cardOwner: info.pid,
                    cardIndices: indices,
                    optional: false,
                    bounceStayChoice: info,
                    action: { type: "noop" },
                    selfInstanceId: inst.instanceId,
                    sourceCardId: source.cardId,
                })
                return null
            }
        }
        if (effect.cost?.ownLifeOneToSelf === true && needsLifeSoulChoice(state, info.pid, 1, "instance")) {
            suspend(state, {
                pid: info.pid,
                kind: "option",
                prompt: `${getCard(source.cardId).name}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
                candidates: [],
                options: ["[ソウルコア]は残す", "[ソウルコア]を含める"],
                optional: false,
                bounceStayChoice: { ...info, soulChoice: true },
                action: { type: "noop" },
                selfInstanceId: inst.instanceId,
                sourceCardId: source.cardId,
            })
            return null
        }
        applyBounceStay(state, info.pid, inst, source, effect)
    }
    if (state.pendingChoice && !state.winner) {
        queueBounceStayFlush(state, info.order, info.declined)
        return null
    }
    flush(state, info.order, info.declined)
    return null
}
