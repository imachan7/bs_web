// 戻し待機中の任意の「フィールドに残る」（reviveOnDestroy.alsoOnReturn＋optional:true。BS19-X02・BS41-030）。
// flushBounces で新しく待機に入った個体（fresh）を集めた直後、行き先選択・順番選択より前に1体ずつ持ち主へ確認する。
// 選択待ちと再開は bounceRedirectChoice.ts と同じく bounceRedirectFlush フレームを使う
import { restedByKind } from "../../../shared/rules/braveKind"
import { battlers, canDiscardHand, cardHasColor, cardIsType, effectSources, hostsOf, instColors, lentSpiritsOf, matchesTarget, selfHostsOf, soulCoreToTrashBlocked } from "../../../shared/rules"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, EffectDef, GameState, PendingChoice, PlayerId, ResumeFrame } from "../type"
import { currentLevel, findBattler, findNexus, getCard, log, pushResumeFrames, suspend } from "./GameState"
import { canPayDiscardUnderOne, canPayOpponentLifeOneToVoid, canPayReserveOneToSelf, canPaySourceCoresToTrash, canPayTrashNonSoulOneToLife, canPayVoidOneToLife, canPayVoidOneToSelf, markReviveLimitUsed, matchesRevivePhaseTurn, maxPayableReviveAction, payDiscardUnderOne, payOpponentLifeOneToVoid, payReserveOneToSelf, paySourceCoresToTrash, payTrashNonSoulOneToLife, payVoidOneToLife, payVoidOneToSelf, placeVoidCoresOnRevived, reviveActionUnpayableReason, reviveLimitBlocked, runReviveThen, startRevivePayAction, startRevivePickManyPayAction, startReviveSummonSpiritFromHand, summonSpiritFromHandCandidates, applyKourinStack, canPayOwnLifeOneToSelf, canPayOwnLifeOneToTrash, kourinStackCandidates, payOwnLifeOneToSelf, payOwnLifeOneToTrash } from "./reviveCostHelpers"
import { suspendBouncePickManyBodies } from "./revivePickMany"
import { ownHandDiscardModFor } from "./actions/drawDiscard"
import { queueHandReduced } from "./fieldEventTriggers"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { canPayCoresToLeaving, startCoresToLeaving } from "./reviveCoreDistribute"
import { alsoOnReturnCovers, findReviveOnReturnStay, reviveOnReturnStay } from "./bounceGate"
import type { CollectedTrigger } from "./blockDeclared"
import { needsLifeSoulChoice } from "./lifeCores"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { destroyCombinedBrave } from "./brave"
import { destroyNexus, destroySpirit } from "./removal"
import { destroyDenial } from "./destroyGate"

type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>

// alsoOnReturn＋optional（戻し待機中の「フィールドに残る」確認）でこのファイルが判定・支払いできる
// reviveOnDestroy.cost 本軸（server/src/types/effectDefTrigger.ts の REVIVE_ON_DESTROY_COST_AXES の部分集合）。
// ここに無い軸を alsoOnReturn 付きで書くと validate-cards が落ちる（#2398）
export const BOUNCE_STAY_COST_AXES = [
    "exhaustSelf", "sourceCoresToTrash", "handDiscardOne", "discardUnderOne", "voidOneToSelf", "voidOneToLife",
    "trashNonSoulOneToLife", "opponentLifeOneToVoid", "coresToLeaving", "summonSpiritFromHand",
    "kourinStack", "ownLifeOneToSelf", "ownLifeOneToTrash", "reserveOneToSelf", "destroySelf", "action",
] as const

function offerKey(instanceId: string, sourceInstanceId: string, effectId: string): string {
    return `${instanceId}:${sourceInstanceId}:${effectId}`
}

// 戻し待機が「残る」の確認対象か。通常は解決を始める前（resolving でない）だけ。
// 誘発の列の中の項目（queueEvent あり。F3435-32・#2607②）では、その出来事の解決中でも対象にする
function stayWaitingOk(w: CardInstance["waiting"], queueEvent: string | undefined): boolean {
    return w?.kind === "return" && (w.resolving !== true || (queueEvent !== undefined && w.event === queueEvent))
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

function sourceIncludedInBounceStay(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect, queueEvent?: string): boolean {
    if (source.instanceId === inst.instanceId) return true
    const sw = source.waiting
    if (!stayWaitingOk(sw, queueEvent) || sw?.kind !== "return" || sw.to === "burst" || sw.byOpponent !== true) return false
    if (!alsoOnReturnCovers(effect, sw.to)) return false
    if (effect.reviveGroupAll === "allOwnSpirits") return state.players[ownerPid].field.spirits.includes(source)
    if (effect.reviveGroupAll === true) return effect.includeSelf === true || matchesTarget(state, ownerPid, source, effect.filter, source.instanceId)
    return false
}

function canPayBounceStayCost(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect, queueEvent?: string): boolean {
    const cost = effect.cost
    if (cost === undefined) return true
    if (cost.exhaustSelf === true) return !source.isRested && source.waiting === undefined
    if (cost.sourceCoresToTrash !== undefined) return canPaySourceCoresToTrash(state, ownerPid, source, effect, sourceIncludedInBounceStay(state, ownerPid, inst, source, effect, queueEvent)) === null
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
    if (cost.ownLifeOneToTrash === true) return canPayOwnLifeOneToTrash(state, ownerPid, inst) === null
    if (cost.destroySelf === true) {
        if (isTrashWaiting(source)) return false
        const player = state.players[ownerPid]
        if (player.field.combinedBraves.some((b) => b.instanceId === source.instanceId)) {
            return destroyDenial(state, { ownerPid, target: source, cause: "effect", actorPid: ownerPid, sourceType: "brave" }) === null
        }
        if (nexusInstances(player).some((n) => n.instanceId === source.instanceId)) {
            return destroyDenial(state, { ownerPid, target: source, cause: "effect", actorPid: ownerPid, sourceType: "nexus" }) === null
        }
        if (!battlers(player).some((sp) => sp.instanceId === source.instanceId)) return false
        return destroyDenial(state, { ownerPid, target: source, cause: "effect", actorPid: ownerPid, sourceType: "spirit" }) === null
    }
    // ここへ来る cost 本軸は戻し経路で払えない形。alsoOnReturn 付きで書くと validate-cards が落ちる（#2398）
    return false
}

function payBounceStayCost(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect, chosenCardIndex?: number, soulFromLife?: boolean, queueEvent?: string): boolean {
    const cost = effect.cost
    if (cost === undefined) return true
    if (cost.exhaustSelf === true) {
        if (source.isRested || source.waiting !== undefined) return false
        source.isRested = true
        return true
    }
    if (cost.sourceCoresToTrash !== undefined) {
        return paySourceCoresToTrash(state, ownerPid, source, effect, sourceIncludedInBounceStay(state, ownerPid, inst, source, effect, queueEvent))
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
    if (cost.voidOneToLife === true || cost.trashNonSoulOneToLife === true) {
        const rested = "keepState" in effect.revived ? inst.isRested === true : "rested" in effect.revived ? effect.revived.rested : true
        const finishAction = {
            type: "reviveFinishInternal" as const,
            targetInstanceId: inst.instanceId,
            sourceInstanceId: source.instanceId,
            effectId: effect.id,
            rested,
            sourceName: getCard(source.cardId).name,
            mode: "bounce" as const,
        }
        const res = cost.voidOneToLife === true
            ? payVoidOneToLife(state, ownerPid, inst, source, undefined, finishAction)
            : payTrashNonSoulOneToLife(state, ownerPid, inst, undefined, finishAction)
        return res === "paid"
    }
    if (cost.reserveOneToSelf === true) return payReserveOneToSelf(state, ownerPid, inst)
    if (cost.opponentLifeOneToVoid === true) return payOpponentLifeOneToVoid(state, ownerPid, inst)
    if (cost.ownLifeOneToSelf === true) return payOwnLifeOneToSelf(state, ownerPid, inst, effect, soulFromLife)
    if (cost.ownLifeOneToTrash === true) return payOwnLifeOneToTrash(state, ownerPid, inst, effect, soulFromLife)
    if (cost.destroySelf === true) {
        if (isTrashWaiting(source)) return false
        const player = state.players[ownerPid]
        if (player.field.combinedBraves.some((b) => b.instanceId === source.instanceId)) {
            destroyCombinedBrave(state, ownerPid, inst, source, { sourcePid: ownerPid, sourceType: "brave" })
            return true
        }
        if (nexusInstances(player).some((n) => n.instanceId === source.instanceId)) {
            return destroyNexus(state, ownerPid, source.instanceId, { sourcePid: ownerPid })
        }
        if (!battlers(player).some((sp) => sp.instanceId === source.instanceId)) return false
        return destroySpirit(state, ownerPid, source.instanceId, "destroy", { sourcePid: ownerPid, sourceType: "spirit" })
    }
    // kourinStack の支払い（重ねる手順）は、待機を解いて残したあと applyBounceStay が行う
    if (cost.kourinStack !== undefined) return kourinStackCandidates(state, ownerPid, inst, effect).length > 0
    return false
}

function applyBounceStay(state: GameState, ownerPid: PlayerId, inst: CardInstance, source: CardInstance, effect: ReviveEffect, chosenCardIndex?: number, soulFromLife?: boolean, queueEvent?: string): boolean {
    // kourinStack で重ねる1枚は支払い前に控える（重ねるのは待機を解いたあと。破壊経路と同じ順番）
    let kourinCardId: string | undefined
    if (effect.cost?.kourinStack !== undefined) {
        const indices = kourinStackCandidates(state, ownerPid, inst, effect)
        const index = chosenCardIndex !== undefined && indices.includes(chosenCardIndex) ? chosenCardIndex : chosenCardIndex === undefined ? indices[0] : undefined
        if (index === undefined) return false
        kourinCardId = state.players[ownerPid].hand[index]!
    }
    if (!payBounceStayCost(state, ownerPid, inst, source, effect, chosenCardIndex, soulFromLife, queueEvent)) return false
    markReviveLimitUsed(state, ownerPid, effect, source)
    noteCoverage(effect, "reviveOnDestroy")
    if ("toTegamoto" in effect.revived && inst.waiting?.kind === "return") {
        // フィールドは離れるので、戻し待機のまま行き先だけを変える
        inst.waiting.to = "tegamoto"
        log(state, `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、${getCard(source.cardId).name}の効果で手札/デッキに戻る代わりに手元に置かれる。`)
        runReviveThen(state, ownerPid, inst, effect, source.instanceId)
        return true
    }
    if ("toTrash" in effect.revived && inst.waiting?.kind === "return") {
        // フィールドは離れるので、戻し待機のまま行き先だけを変える（CB15-011 Lv2）
        inst.waiting.to = "trash"
        log(state, `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、${getCard(source.cardId).name}の効果で手札/デッキに戻る代わりにトラッシュに置かれる。`)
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
            if (!stayWaitingOk(ow, queueEvent) || ow?.kind !== "return" || ow.to === "burst" || ow.byOpponent !== true) continue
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

type BounceStayOffer = { ownerPid: PlayerId; inst: CardInstance; source: CardInstance; effect: ReviveEffect; key: string }

function findBounceStayOffers(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    declined: string[],
    queueEvent?: string,
): BounceStayOffer[] {
    const offers: BounceStayOffer[] = []
    for (const { pid: ownerPid, inst } of fresh) {
        const w = inst.waiting
        if (!stayWaitingOk(w, queueEvent) || w?.kind !== "return" || w.to === "burst" || w.byOpponent !== true) continue
        const suppressSelf = w.suppressLeaveEffects === true
        const level = currentLevel(inst).level
        if (!suppressSelf) {
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self" || effect.optional !== true) continue
                if (!alsoOnReturnCovers(effect, w.to)) continue
                if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                if (w.to === "tegamoto" && "toTegamoto" in effect.revived) continue
                if (w.to === "trash" && "toTrash" in effect.revived) continue
                if (!entryActive(state, ownerPid, inst, effect, level)) continue
                if (reviveLimitBlocked(state, ownerPid, effect, inst)) continue
                if (!matchesTarget(state, ownerPid, inst, effect.filter, inst.instanceId)) continue
                const key = offerKey(inst.instanceId, inst.instanceId, effect.id)
                if (declined.includes(key)) continue
                if (!canPayBounceStayCost(state, ownerPid, inst, inst, effect, queueEvent)) continue
                offers.push({ ownerPid, inst, source: inst, effect, key })
            }
            // 合体中ブレイヴの scope:"self" + whileCombined 由来（revive.ts と同じ形。SD54-010）
            for (const brave of state.players[ownerPid].field.combinedBraves) {
                if (!hostsOf(state.players[ownerPid], brave).some((h) => h.instanceId === inst.instanceId)) continue
                const braveLevel = currentLevel(brave).level
                for (const effect of getCard(brave.cardId).effects) {
                    if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self" || effect.whileCombined === undefined || effect.optional !== true) continue
                    if (!alsoOnReturnCovers(effect, w.to)) continue
                    if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                    if (w.to === "tegamoto" && "toTegamoto" in effect.revived) continue
                    if (!entryActive(state, ownerPid, brave, effect, braveLevel, inst)) continue
                    if (reviveLimitBlocked(state, ownerPid, effect, brave)) continue
                    if (!matchesTarget(state, ownerPid, inst, effect.filter, brave.instanceId)) continue
                    const key = offerKey(inst.instanceId, brave.instanceId, effect.id)
                    if (declined.includes(key)) continue
                    if (!canPayBounceStayCost(state, ownerPid, inst, brave, effect, queueEvent)) continue
                    offers.push({ ownerPid, inst, source: brave, effect, key })
                }
            }
            // 置かれたスピリットカードから得た scope:"self"（SJ19-02）
            for (const lent of lentSpiritsOf(state.players[ownerPid], inst)) {
                const lentLevel = currentLevel(lent).level
                for (const effect of getCard(lent.cardId).effects) {
                    if (effect.kind !== "reviveOnDestroy" || effect.scope !== "self" || effect.optional !== true) continue
                    if (!alsoOnReturnCovers(effect, w.to)) continue
                    if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                    if (w.to === "tegamoto" && "toTegamoto" in effect.revived) continue
                    if (!entryActive(state, ownerPid, lent, effect, lentLevel, inst)) continue
                    if (reviveLimitBlocked(state, ownerPid, effect, lent)) continue
                    if (!matchesTarget(state, ownerPid, inst, effect.filter, lent.instanceId)) continue
                    const key = offerKey(inst.instanceId, lent.instanceId, effect.id)
                    if (declined.includes(key)) continue
                    if (!canPayBounceStayCost(state, ownerPid, inst, lent, effect, queueEvent)) continue
                    offers.push({ ownerPid, inst, source: lent, effect, key })
                }
            }
        }
        for (const source of effectSources(state, ownerPid)) {
            if (suppressSelf && (source.instanceId === inst.instanceId || selfHostsOf(state.players[ownerPid], source).some((h) => h.instanceId === inst.instanceId))) continue
            const sourceLevel = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "reviveOnDestroy" || (effect.scope !== "ownAll" && effect.scope !== "chosenInstance") || effect.optional !== true) continue
                if (effect.scope === "chosenInstance" && source.lentChoiceInstanceId !== inst.instanceId) continue
                if (!alsoOnReturnCovers(effect, w.to)) continue
                if (!matchesRevivePhaseTurn(state, ownerPid, effect.phaseTurn)) continue
                // CB04-070：もともと手元行きなら「手元に置く」確認は行き先が変わらないので聞かない
                if (w.to === "tegamoto" && "toTegamoto" in effect.revived) continue
                if (w.to === "trash" && "toTrash" in effect.revived) continue
                if (!entryActive(state, ownerPid, source, effect, sourceLevel)) continue
                if (reviveLimitBlocked(state, ownerPid, effect, source)) continue
                const isIncludedSelf = effect.includeSelf === true && source.instanceId === inst.instanceId
                if (!isIncludedSelf && !matchesTarget(state, ownerPid, inst, effect.filter, source.instanceId)) continue
                const key = offerKey(inst.instanceId, source.instanceId, effect.id)
                if (declined.includes(key)) continue
                if (!canPayBounceStayCost(state, ownerPid, inst, source, effect, queueEvent)) continue
                offers.push({ ownerPid, inst, source, effect, key })
            }
        }
    }
    return offers
}

function findBounceStayOffer(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    declined: string[],
): BounceStayOffer | null {
    return findBounceStayOffers(state, fresh, declined)[0] ?? null
}

// 任意の「残る」1件を処理する。選択待ちを立てたら suspended:true。
// queueEvent あり＝誘発の列の中の項目（F3435-32・#2607②）。その場合は flushBounces へ戻るための
// bounceRedirectFlush を積まない（列の残りは再開スタックが続ける）
function processBounceStayOffer(
    state: GameState,
    offer: BounceStayOffer,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    order: string[] | undefined,
    declined: string[],
    queueEvent?: string,
): { suspended: boolean; declined: string[] } {
    const inQueue = queueEvent !== undefined
    if (offer.effect.cost?.coresToLeaving !== undefined) {
        const spec = offer.effect.cost.coresToLeaving
        const groupCandidates = fresh
            .filter(
                (m) =>
                    m.pid === offer.ownerPid &&
                    stayWaitingOk(m.inst.waiting, queueEvent) &&
                    m.inst.waiting?.kind === "return" &&
                    m.inst.waiting.to !== "burst" &&
                    alsoOnReturnCovers(offer.effect, m.inst.waiting.to) &&
                    m.inst.waiting.byOpponent === true &&
                    matchesTarget(state, offer.ownerPid, m.inst, offer.effect.filter, offer.source.instanceId) &&
                    !declined.includes(offerKey(m.inst.instanceId, offer.source.instanceId, offer.effect.id)),
            )
            .map((m) => m.inst)
        if (!state.interactiveTargets) {
            startCoresToLeaving(state, offer.ownerPid, offer.source, offer.effect, spec, groupCandidates, { mode: "bounce", declined, ...(order !== undefined ? { order } : {}), ...(inQueue ? { queueEvent } : {}) })
            const nextDeclined = [...declined]
            for (const c of groupCandidates) {
                const k = offerKey(c.instanceId, offer.source.instanceId, offer.effect.id)
                if (!nextDeclined.includes(k)) nextDeclined.push(k)
            }
            return { suspended: false, declined: nextDeclined }
        }
        if (state.pendingChoice) {
            if (!inQueue) queueBounceStayFlush(state, order, declined)
            return { suspended: true, declined }
        }
        if (startCoresToLeaving(state, offer.ownerPid, offer.source, offer.effect, spec, groupCandidates, { mode: "bounce", declined, ...(order !== undefined ? { order } : {}), ...(inQueue ? { queueEvent } : {}) })) {
            return { suspended: true, declined }
        }
        return { suspended: false, declined: [...declined, offer.key] }
    }
    if (offer.effect.pickMany === true && offer.effect.cost?.action !== undefined) {
        const groupCandidates = fresh
            .filter(
                (m) =>
                    m.pid === offer.ownerPid &&
                    stayWaitingOk(m.inst.waiting, queueEvent) &&
                    m.inst.waiting?.kind === "return" &&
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
            if (maxPay === 0) return { suspended: false, declined: nextDeclined }
            if (!state.interactiveTargets) {
                const bodies = groupCandidates.slice(0, Math.min(groupCandidates.length, maxPay)).map((c) => c.instanceId)
                const hadFlush = state.resumeStack.some((f) => f.kind === "bounceRedirectFlush")
                if (!inQueue) queueBounceStayFlush(state, order, nextDeclined)
                startRevivePickManyPayAction(state, offer.ownerPid, offer.source, offer.effect, bodies, "bounce")
                if (state.pendingChoice) return { suspended: true, declined: nextDeclined }
                if (!inQueue && !hadFlush) {
                    const idx = state.resumeStack.findIndex((f) => f.kind === "bounceRedirectFlush")
                    if (idx >= 0) state.resumeStack.splice(idx, 1)
                }
                return { suspended: false, declined: nextDeclined }
            }
            if (state.pendingChoice) {
                if (!inQueue) queueBounceStayFlush(state, order, declined)
                return { suspended: true, declined }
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
                queueEvent,
            )
            return { suspended: true, declined }
        }
    }
    if (!state.interactiveTargets) {
        if (offer.effect.cost?.action !== undefined) {
            const hadFlush = state.resumeStack.some((f) => f.kind === "bounceRedirectFlush")
            if (!inQueue) queueBounceStayFlush(state, order, declined)
            startRevivePayAction(state, offer.ownerPid, offer.inst, offer.source, offer.effect, "bounce")
            if (state.pendingChoice) return { suspended: true, declined }
            if (!inQueue && !hadFlush) {
                const idx = state.resumeStack.findIndex((f) => f.kind === "bounceRedirectFlush")
                if (idx >= 0) state.resumeStack.splice(idx, 1)
            }
            return { suspended: false, declined: offer.inst.waiting?.kind === "return" ? [...declined, offer.key] : declined }
        }
        if (offer.effect.cost?.summonSpiritFromHand !== undefined) {
            const indices = summonSpiritFromHandCandidates(state, offer.ownerPid, offer.inst, offer.source, offer.effect)
            if (indices.length > 0) {
                if (!inQueue) queueBounceStayFlush(state, order, declined)
                startReviveSummonSpiritFromHand(state, offer.ownerPid, offer.inst, offer.source, offer.effect, "bounce", indices[0]!)
                return { suspended: true, declined }
            }
            return { suspended: false, declined: [...declined, offer.key] }
        }
        if (!applyBounceStay(state, offer.ownerPid, offer.inst, offer.source, offer.effect, undefined, undefined, queueEvent)) {
            return { suspended: false, declined: [...declined, offer.key] }
        }
        if (state.pendingChoice && !state.winner) {
            if (!inQueue) queueBounceStayFlush(state, order, declined)
            return { suspended: true, declined }
        }
        return { suspended: false, declined }
    }
    if (state.pendingChoice) {
        if (!inQueue) queueBounceStayFlush(state, order, declined)
        return { suspended: true, declined }
    }
    const toTegamoto = "toTegamoto" in offer.effect.revived
    const toHand = "toHand" in offer.effect.revived
    const toTrash = "toTrash" in offer.effect.revived
    suspend(state, {
        pid: offer.ownerPid,
        kind: "option",
        prompt: `${getCard(offer.source.cardId).name}：${getCard(offer.inst.cardId).name}を${toHand ? "手札に戻し" : toTegamoto ? "手元に置き" : toTrash ? "トラッシュに置き" : "フィールドに残し"}ますか？`,
        candidates: [],
        options: toHand ? ["手札に戻す", "戻さない"] : toTegamoto ? ["手元に置く", "置かない"] : toTrash ? ["トラッシュに置く", "置かない"] : ["フィールドに残る", "残らない"],
        optional: false,
        bounceStayChoice: {
            pid: offer.ownerPid,
            instanceId: offer.inst.instanceId,
            sourceInstanceId: offer.source.instanceId,
            sourceCardId: offer.source.cardId,
            effectId: offer.effect.id,
            declined: [...declined],
            ...(order !== undefined ? { order: [...order] } : {}),
            ...(inQueue ? { queueEvent } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: offer.inst.instanceId,
    })
    return { suspended: true, declined }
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
        const result = processBounceStayOffer(state, offer, fresh, order, declined)
        declined = result.declined
        if (result.suspended) return true
    }
}

// 誘発の列に並べる「フィールドに残る」の項目（F3435-32・#2607②）。
// 任意は確認・支払いを項目の解決時に行い、非任意は順番だけ選べて残ること自体は断れない。
// coresToLeaving と pickMany＋action は対象群をまとめて扱うので、発生源ごとに1項目にする
export function collectBounceStayItems(
    state: GameState,
    fresh: { pid: PlayerId; inst: CardInstance }[],
    event: string,
): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const seenGroup = new Set<string>()
    for (const offer of findBounceStayOffers(state, fresh, [], event)) {
        const group = offer.effect.cost?.coresToLeaving !== undefined || (offer.effect.pickMany === true && offer.effect.cost?.action !== undefined)
        const groupKey = `${offer.source.instanceId}:${offer.effect.id}`
        if (group && seenGroup.has(groupKey)) continue
        seenGroup.add(groupKey)
        const toHand = "toHand" in offer.effect.revived
        const toTegamoto = "toTegamoto" in offer.effect.revived
        const toTrash = "toTrash" in offer.effect.revived
        const label = `${getCard(offer.source.cardId).name}（${getCard(offer.inst.cardId).name}が${toHand ? "手札に戻る" : toTegamoto ? "手元に置かれる" : toTrash ? "トラッシュに置かれる" : "フィールドに残る"}）`
        const action = {
            type: "applyBounceStay" as const,
            instanceId: offer.inst.instanceId,
            queueEvent: event,
            sourceInstanceId: offer.source.instanceId,
            sourceCardId: offer.source.cardId,
            effectId: offer.effect.id,
        }
        items.push({
            key: `bounceStay:${group ? groupKey : `${groupKey}:${offer.inst.instanceId}`}`,
            label,
            frame: {
                kind: "action",
                selfInstanceId: offer.source.instanceId,
                actorPid: offer.ownerPid,
                action,
                sourceCardId: offer.source.cardId,
                sourceInstanceId: offer.source.instanceId,
                ...(group ? {} : { requiresReturnWaitingOf: offer.inst.instanceId }),
            },
            run: () => runBounceStayItem(state, action.instanceId, event, action.sourceInstanceId, action.effectId),
            skip: () => {
                // group は対象群をまとめて扱うので、先頭の1体が別の「残る」で先に残っても、
                // その出来事で戻る待機がほかに残っていれば項目を消さない
                if (group) return !fresh.some((m) => m.pid === offer.ownerPid && m.inst.waiting?.kind === "return" && m.inst.waiting.event === event)
                const w = offer.inst.waiting
                return !(w?.kind === "return" && w.event === event)
            },
        })
    }
    for (const { pid, inst } of fresh) {
        const w = inst.waiting
        if (w?.kind !== "return" || w.event !== event || w.byOpponent !== true || w.to === "burst") continue
        const to = w.stayDeferredTo ?? w.to
        if (w.stayDeferred !== true && w.negatedDuringMark !== true) continue
        const found = findReviveOnReturnStay(state, pid, inst, to, w.suppressLeaveEffects === true)
        if (found === null) continue
        const action = { type: "applyBounceStayNonOptional" as const, instanceId: inst.instanceId, queueEvent: event }
        items.push({
            key: `bounceStayNonOptional:${inst.instanceId}`,
            label: `${getCard(found.source.cardId).name}（${getCard(inst.cardId).name}がフィールドに残る）`,
            frame: {
                kind: "action",
                selfInstanceId: found.source.instanceId,
                actorPid: pid,
                action,
                sourceCardId: found.source.cardId,
                sourceInstanceId: found.source.instanceId,
                requiresReturnWaitingOf: inst.instanceId,
            },
            run: () => runBounceStayNonOptionalItem(state, action.instanceId, event),
            skip: () => {
                const ww = inst.waiting
                return !(ww?.kind === "return" && ww.event === event)
            },
        })
    }
    return items
}

function eventFresh(state: GameState, event: string): { pid: PlayerId; inst: CardInstance }[] {
    const fresh: { pid: PlayerId; inst: CardInstance }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of [...battlers(state.players[pid]), ...nexusInstances(state.players[pid])]) {
            if (inst.waiting?.kind === "return" && inst.waiting.event === event) fresh.push({ pid, inst })
        }
    }
    return fresh
}

// 列の任意「残る」項目の解決。集めた時点の offer を引き直してから処理する
// （先に別の項目で残った／条件が変わったものは、offer が見つからず何もしない）
export function runBounceStayItem(state: GameState, instanceId: string, queueEvent: string, sourceInstanceId: string, effectId: string): void {
    if (state.winner) return
    const fresh = eventFresh(state, queueEvent)
    const offer = findBounceStayOffers(state, fresh, [], queueEvent).find(
        (o) =>
            o.source.instanceId === sourceInstanceId &&
            o.effect.id === effectId &&
            (o.inst.instanceId === instanceId || o.effect.cost?.coresToLeaving !== undefined || (o.effect.pickMany === true && o.effect.cost?.action !== undefined)),
    )
    if (!offer) return
    processBounceStayOffer(state, offer, fresh, undefined, [], queueEvent)
}

// 列の非任意「残る」項目の解決。順番だけが選べるので、ここでは無条件に適用を試みる
export function runBounceStayNonOptionalItem(state: GameState, instanceId: string, queueEvent: string): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const inst = findBattler(state.players[pid], instanceId) ?? findNexus(state.players[pid], instanceId)
        const w = inst?.waiting
        if (!inst || w?.kind !== "return" || w.event !== queueEvent) continue
        if (reviveOnReturnStay(state, pid, inst, w.stayDeferredTo ?? w.to, w.suppressLeaveEffects === true)) {
            delete inst.waiting
        }
        return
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
    // 誘発の列の中の項目として確認している場合（F3435-32・#2607②）は、答えたあと flushBounces へ
    // 戻らない。列の残りは再開スタックが続ける
    const inQueue = info.queueEvent !== undefined
    const flushNext = inQueue ? () => {} : flush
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
            applyBounceStay(state, info.pid, inst, source, effect, cardIndex, undefined, info.queueEvent)
            if (state.pendingChoice && !state.winner) {
                if (!inQueue) queueBounceStayFlush(state, info.order, info.declined)
                return null
            }
            flushNext(state, info.order, info.declined)
            return null
        }
        if (inst && inst.waiting?.kind === "return" && source && effect && effect.cost?.kourinStack !== undefined) {
            applyBounceStay(state, info.pid, inst, source, effect, cardIndex, undefined, info.queueEvent)
            flushNext(state, info.order, info.declined)
            return null
        }
        if (inst && inst.waiting?.kind === "return" && source && effect && effect.cost?.summonSpiritFromHand !== undefined) {
            if (!inQueue) queueBounceStayFlush(state, info.order, info.declined)
            startReviveSummonSpiritFromHand(state, info.pid, inst, source, effect, "bounce", cardIndex)
            return null
        }
        flushNext(state, info.order, info.declined)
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
            applyBounceStay(state, info.pid, inst, source, effect, undefined, option.includes("[ソウルコア]を含める"), info.queueEvent)
        }
        flushNext(state, info.order, info.declined)
        return null
    }
    if (option === "残らない" || option === "置かない" || option === "戻さない") {
        const nextDeclined = info.declined.includes(key) ? info.declined : [...info.declined, key]
        flushNext(state, info.order, nextDeclined)
        return null
    }
    const inst = findBattler(state.players[info.pid], info.instanceId)
    const source =
        findBattler(state.players[info.pid], info.sourceInstanceId) ??
        findNexus(state.players[info.pid], info.sourceInstanceId) ??
        effectSources(state, info.pid).find((s) => s.instanceId === info.sourceInstanceId)
    const effect = getCard(info.sourceCardId).effects.find((e): e is ReviveEffect => e.kind === "reviveOnDestroy" && e.id === info.effectId)
    if (inst && inst.waiting?.kind === "return" && source && effect && canPayBounceStayCost(state, info.pid, inst, source, effect, info.queueEvent)) {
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
                if (!inQueue) queueBounceStayFlush(state, info.order, info.declined)
                startReviveSummonSpiritFromHand(state, info.pid, inst, source, effect, "bounce", indices[0]!)
                return null
            }
        }
        if (effect.cost?.action !== undefined) {
            const hadFlush = state.resumeStack.some((f) => f.kind === "bounceRedirectFlush")
            // コストを払っても条件で残れないことがある（actionStaysIf）ので、払った組は聞き直さない
            const paid = effect.cost.actionStaysIf === undefined ? info.declined : [...info.declined, key]
            if (!inQueue) queueBounceStayFlush(state, info.order, paid)
            startRevivePayAction(state, info.pid, inst, source, effect, "bounce")
            if (state.pendingChoice) return null
            if (!inQueue && !hadFlush) {
                const idx = state.resumeStack.findIndex((f) => f.kind === "bounceRedirectFlush")
                if (idx >= 0) state.resumeStack.splice(idx, 1)
            }
            flushNext(state, info.order, paid)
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
        const lifeSoulDest =
            effect.cost?.ownLifeOneToSelf === true ? "instance" : effect.cost?.ownLifeOneToTrash === true ? "trash" : undefined
        if (
            lifeSoulDest !== undefined &&
            !(lifeSoulDest === "trash" && soulCoreToTrashBlocked(state, info.pid)) &&
            needsLifeSoulChoice(state, info.pid, 1, lifeSoulDest)
        ) {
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
        applyBounceStay(state, info.pid, inst, source, effect, undefined, undefined, info.queueEvent)
    }
    if (state.pendingChoice && !state.winner) {
        if (!inQueue) queueBounceStayFlush(state, info.order, info.declined)
        return null
    }
    flushNext(state, info.order, info.declined)
    return null
}
