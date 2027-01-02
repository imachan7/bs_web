// 対象保護召喚（kind:"targetProtectSummon"。FCB07-11・CB07-050 グラニ・Q21003〜Q21009）。
// 自分のスピリットが相手の効果の対象になるとき、手札からこのカードをコストを支払って召喚することで、
// 元の効果の解決前にそのスピリット1体へ期間つき耐性を与える（対象の変更はしない）。
import type { CardInstance, EffectAction, EffectDef, GameState, PendingChoice, PlayerId, ResumeFrame, TargetProtectResume } from "../type"
import type { EffectAttempt } from "../../../shared/rules"
import { handCardBanned, matchesTarget, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { resolveSourceCosts } from "../../../shared/rules/immunity"
import { targetableSpirits } from "./targeting"
import { summonMinCores } from "../../../shared/rules/summonLevelCost"
import { braveCombineCandidates } from "../../../shared/summon"
import { summonSurcharge } from "../../../shared/cost"
import { noteCoverage } from "../../../shared/coverage"
import type { ActionCtx } from "./actions/types"
import type { PickProgress } from "./pickTargets"
import { autoPayPlan, isResisted, resolveAction } from "./EffectModules"
import { findBattler, findInstanceAnywhere, getCard, log, pushResumeFrames, setWaitingEvent, suspend } from "./GameState"
import { newRecordScope } from "./record"
import { recordTimed } from "./state/continuous"
import { summonDenial } from "./summonGate"

type ProtectSummonEffect = Extract<EffectDef, { kind: "targetProtectSummon" }>
type RedirectOtherEffect = Extract<EffectDef, { kind: "targetRedirect"; to: "chosenOwnOtherThanSummoned" }>

export interface ProtectSummonOffer {
    cardId: string
    effect: ProtectSummonEffect
    matchingTargetIds: string[]
}

export interface RedirectOtherOffer {
    cardId: string
    effect: RedirectOtherEffect
}

function canAffordProtectSummon(state: GameState, holder: PlayerId, cardId: string, fixedCost: number): boolean {
    if (summonDenial(state, { pid: holder, cardId, from: "hand", cause: "effect", mayCombine: true, paid: true }) !== null) return false
    const card = getCard(cardId)
    const surcharge = summonSurcharge(state, holder, card, false, card.colors, undefined)
    const canCombine = card.type === "brave" && braveCombineCandidates(state, holder, cardId).length > 0
    const minMaintain = canCombine ? 0 : summonMinCores(state, holder, card)
    return autoPayPlan(state, holder, fixedCost + surcharge + minMaintain, false, undefined, undefined, minMaintain >= 1) !== null
}

// 対象になった自分のスピリット（耐性で受けない個体は除く：Q21007）に対して、手札から召喚できる targetProtectSummon 候補を収集する
export function protectSummonHandCandidates(
    state: GameState,
    holder: PlayerId,
    ids: string[],
    attempt: EffectAttempt,
): ProtectSummonOffer[] {
    // どの効果の対象指定でも通るので、該当カードが無ければ何も調べない。
    // 調べるだけなので probing：本番の判定は「払う／払わない」の答え（payNegateDecision）を使い切り、ほかのカードの確認が壊れる
    if (!state.players[holder].hand.some((id) => getCard(id).effects.some((e) => e.kind === "targetProtectSummon"))) return []
    const probe: EffectAttempt = { ...attempt, probing: true }
    const targetSpirits = targetableSpirits(
        state,
        holder,
        (s) => ids.includes(s.instanceId) && !isResisted(state, holder, s, probe),
    )
    if (targetSpirits.length === 0) return []
    const seen = new Set<string>()
    const out: ProtectSummonOffer[] = []
    for (const cardId of state.players[holder].hand) {
        if (seen.has(cardId)) continue
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const eff = getCard(cardId).effects.find((e): e is ProtectSummonEffect => e.kind === "targetProtectSummon")
        if (!eff) continue
        const matchingTargetIds = targetSpirits
            .filter((s) => matchesTarget(state, holder, s, eff.targetFilter))
            .map((s) => s.instanceId)
        if (matchingTargetIds.length === 0) continue
        if (!canAffordProtectSummon(state, holder, cardId, eff.pay.fixed)) continue
        seen.add(cardId)
        out.push({ cardId, effect: eff, matchingTargetIds })
    }
    return out
}

// C13A-11（CB13-036 フォビドゥンガンダム・Q14169〜Q14173）：自分のスピリットがコスト minSourceCost 以上の相手の効果の対象になるとき、
// 手札から召喚して対象を自身以外の自分のスピリット1体のみに変更する候補を収集する
export function handRedirectOtherCandidates(
    state: GameState,
    holder: PlayerId,
    ids: string[],
    attempt: EffectAttempt,
    srcInstanceId?: string,
    srcCardId?: string,
): RedirectOtherOffer[] {
    if (!state.players[holder].hand.some((id) => getCard(id).effects.some((e) => e.kind === "targetRedirect" && e.to === "chosenOwnOtherThanSummoned"))) return []
    const resolvedInstId = attempt.sourceInstanceId ?? srcInstanceId ?? state.currentEffectSource?.instanceId
    const resolvedCardId = attempt.sourceCardId ?? srcCardId ?? state.currentEffectSource?.cardId
    const sourceCosts = resolveSourceCosts(state, attempt.sourceCost, resolvedInstId, resolvedCardId)
    if (sourceCosts === undefined || sourceCosts.length === 0) return []
    const ownTargeted = targetableSpirits(state, holder, (s) => ids.includes(s.instanceId))
    if (ownTargeted.length === 0) return []
    const seenNames = new Set<string>()
    const out: RedirectOtherOffer[] = []
    for (const cardId of state.players[holder].hand) {
        const card = getCard(cardId)
        if (seenNames.has(card.name)) continue
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        if (handCardBanned(state, holder, cardId) !== null) continue
        const eff = card.effects.find((e): e is RedirectOtherEffect => e.kind === "targetRedirect" && e.to === "chosenOwnOtherThanSummoned")
        if (!eff) continue
        if (!sourceCosts.some((c) => c >= eff.minSourceCost)) continue
        const fixedCost = typeof eff.pay === "object" && "fixed" in eff.pay ? eff.pay.fixed : 0
        if (!canAffordProtectSummon(state, holder, cardId, fixedCost)) continue
        seenNames.add(card.name)
        out.push({ cardId, effect: eff })
    }
    return out
}

function reenterOriginal(state: GameState, info: TargetProtectResume, redirectedTo?: string): void {
    const prevBurst = state.resumeBurst
    const prevFlash = state.flashEffect
    state.recordScope = info.recordScope ?? newRecordScope()
    setWaitingEvent(state, info.waitingEvent)
    if (info.effectId !== undefined) state.resumeEffectId = info.effectId
    if (info.effectDefId !== undefined) state.resumeEffectDefId = info.effectDefId
    if (info.burst !== undefined) state.resumeBurst = info.burst
    if (info.flashEffect) state.flashEffect = true
    const origSelf = info.selfInstanceId ? findInstanceAnywhere(state, info.selfInstanceId) ?? null : null
    const extra: PickProgress = info.redirectOther
        ? redirectedTo !== undefined
            ? { redirectOtherChecked: true, picked: { ids: info.originalIds, passed: [], failed: [], settled: true, redirectedTo } }
            : { redirectOtherChecked: true }
        : { protectChecked: true }
    const reentryAction = Object.assign({}, info.action, extra) as EffectAction & PickProgress
    resolveAction(
        state,
        info.actorPid,
        origSelf,
        reentryAction,
        info.originalTargetInstanceId,
        info.effectSource?.colors,
        info.effectSource?.type,
        undefined,
        undefined,
        info.sourceCardId,
        undefined,
        undefined,
        info.effectSource?.instanceId,
        info.effectSource?.usedVia,
        info.effectSource?.paidWithSoulCore,
        info.effectSource?.soulCoreAtLeave,
    )
    delete state.resumeEffectId
    delete state.resumeEffectDefId
    if (prevBurst) state.resumeBurst = prevBurst
    else delete state.resumeBurst
    if (prevFlash) state.flashEffect = prevFlash
    else delete state.flashEffect
}

function applyProtectGrant(state: GameState, holder: PlayerId, cardId: string, effect: ProtectSummonEffect, targetId: string): void {
    const sp = findBattler(state.players[holder], targetId)
    if (!sp) return
    const card = getCard(cardId)
    recordTimed(state, {
        until: "turn",
        ownerPid: holder,
        sourceCardId: cardId,
        sourceType: card.type,
        sourceColors: card.colors,
        target: { kind: "instance", instanceId: targetId },
        content: effect.grant,
    })
    log(state, `${card.name}：このターンの間、${getCard(sp.cardId).name}は相手の効果で破壊されず、フィールドから手札/デッキに戻らない。`)
}

export function askTargetProtectSummon(
    ctx: ActionCtx,
    action: EffectAction,
    ids: string[],
    offers: ProtectSummonOffer[],
): void {
    const { state, owner, self } = ctx
    const holder: PlayerId = owner === "p1" ? "p2" : "p1"
    const cur = state.currentEffectSource
    const offerItems = offers.map((o) => ({
        label: `${getCard(o.cardId).name}を${o.effect.pay.fixed}コスト支払って召喚する`,
        cardId: o.cardId,
        effectId: o.effect.id,
        matchingTargetIds: o.matchingTargetIds,
    }))
    const info: TargetProtectResume = {
        holder,
        actorPid: owner,
        selfInstanceId: self ? self.instanceId : null,
        originalIds: ids,
        ...(ctx.targetInstanceId !== undefined ? { originalTargetInstanceId: ctx.targetInstanceId } : {}),
        action,
        stage: "offer",
        offers: offerItems,
        ...(cur?.effectId !== undefined ? { effectId: cur.effectId } : {}),
        ...(cur?.effectDefId !== undefined ? { effectDefId: cur.effectDefId } : {}),
        ...(cur?.burst === true && cur.cardId !== undefined ? { burst: { pid: cur.pid, cardId: cur.cardId } } : {}),
        ...(state.flashEffect ? { flashEffect: true as const } : {}),
        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        effectSource: {
            ...(ctx.srcType !== undefined ? { type: ctx.srcType } : {}),
            ...(ctx.srcExtraTypes !== undefined ? { extraSourceTypes: ctx.srcExtraTypes } : {}),
            ...(ctx.srcColors !== undefined ? { colors: ctx.srcColors } : {}),
            ...(ctx.srcInstanceId !== undefined ? { instanceId: ctx.srcInstanceId } : {}),
            ...(ctx.usedVia !== undefined ? { usedVia: ctx.usedVia } : {}),
            ...(ctx.paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
            ...(ctx.soulCoreAtLeave ? { soulCoreAtLeave: true as const } : {}),
        },
        ...(state.recordScope !== undefined ? { recordScope: state.recordScope } : {}),
        ...(state.waitingEvent !== undefined ? { waitingEvent: state.waitingEvent } : {}),
    }
    suspend(state, {
        pid: holder,
        kind: "option",
        prompt: `${ctx.sourceName}：手札の${offers.map((o) => getCard(o.cardId).name).join("・")}を召喚してスピリットを守りますか？`,
        candidates: [],
        options: offerItems.map((o) => o.label),
        optionCards: offerItems.map((o) => ({ cardId: o.cardId, zone: "hand" as const })),
        optional: true,
        resolveOnSkip: true,
        skipLabel: "使わない",
        targetProtect: info,
        action,
        selfInstanceId: self ? self.instanceId : null,
        actorPid: owner,
    })
}

export function askHandRedirectOther(
    ctx: ActionCtx,
    action: EffectAction,
    ids: string[],
    offers: RedirectOtherOffer[],
): void {
    const { state, owner, self } = ctx
    const holder: PlayerId = owner === "p1" ? "p2" : "p1"
    const cur = state.currentEffectSource
    const offerItems = offers.map((o) => {
        const fixedCost = typeof o.effect.pay === "object" && "fixed" in o.effect.pay ? o.effect.pay.fixed : 0
        return {
            label: `${getCard(o.cardId).name}を${fixedCost}コスト支払って召喚し、対象を変更する`,
            cardId: o.cardId,
            effectId: o.effect.id,
            matchingTargetIds: [],
        }
    })
    const info: TargetProtectResume = {
        holder,
        actorPid: owner,
        selfInstanceId: self ? self.instanceId : null,
        originalIds: ids,
        ...(ctx.targetInstanceId !== undefined ? { originalTargetInstanceId: ctx.targetInstanceId } : {}),
        action,
        redirectOther: true,
        stage: "offer",
        offers: offerItems,
        ...(cur?.effectId !== undefined ? { effectId: cur.effectId } : {}),
        ...(cur?.effectDefId !== undefined ? { effectDefId: cur.effectDefId } : {}),
        ...(cur?.burst === true && cur.cardId !== undefined ? { burst: { pid: cur.pid, cardId: cur.cardId } } : {}),
        ...(state.flashEffect ? { flashEffect: true as const } : {}),
        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
        effectSource: {
            ...(ctx.srcType !== undefined ? { type: ctx.srcType } : {}),
            ...(ctx.srcExtraTypes !== undefined ? { extraSourceTypes: ctx.srcExtraTypes } : {}),
            ...(ctx.srcColors !== undefined ? { colors: ctx.srcColors } : {}),
            ...(ctx.srcInstanceId !== undefined ? { instanceId: ctx.srcInstanceId } : {}),
            ...(ctx.usedVia !== undefined ? { usedVia: ctx.usedVia } : {}),
            ...(ctx.paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
            ...(ctx.soulCoreAtLeave ? { soulCoreAtLeave: true as const } : {}),
        },
        ...(state.recordScope !== undefined ? { recordScope: state.recordScope } : {}),
        ...(state.waitingEvent !== undefined ? { waitingEvent: state.waitingEvent } : {}),
    }
    suspend(state, {
        pid: holder,
        kind: "option",
        prompt: `${ctx.sourceName}：手札の${offers.map((o) => getCard(o.cardId).name).join("・")}を召喚して対象を変更しますか？`,
        candidates: [],
        options: offerItems.map((o) => o.label),
        optionCards: offerItems.map((o) => ({ cardId: o.cardId, zone: "hand" as const })),
        optional: true,
        resolveOnSkip: true,
        skipLabel: "使わない",
        targetProtect: info,
        action,
        selfInstanceId: self ? self.instanceId : null,
        actorPid: owner,
    })
}

export function resolveTargetProtectChoice(
    state: GameState,
    pending: PendingChoice,
    option: string | undefined,
    instanceId: string | undefined,
): string | null {
    const info = pending.targetProtect!
    if (info.stage === "offer") {
        if (option !== undefined && !(pending.options ?? []).includes(option)) return "選択できない候補です"
        state.pendingChoice = null
        if (option === undefined) {
            reenterOriginal(state, info)
            return null
        }
        const pick = info.offers.find((o) => o.label === option)
        if (!pick) return "選択できない候補です"
        const handIndex = state.players[info.holder].hand.indexOf(pick.cardId)
        const card = getCard(pick.cardId)
        const eff = info.redirectOther
            ? card.effects.find((e): e is RedirectOtherEffect => e.kind === "targetRedirect" && e.to === "chosenOwnOtherThanSummoned" && e.id === pick.effectId)
            : card.effects.find((e): e is ProtectSummonEffect => e.kind === "targetProtectSummon" && e.id === pick.effectId)
        if (handIndex < 0 || !eff) {
            reenterOriginal(state, info)
            return null
        }
        const player = state.players[info.holder]
        const beforeFieldCount = player.field.spirits.length + player.field.combinedBraves.length
        const beforeSpiritIds = info.redirectOther ? player.field.spirits.map((s) => s.instanceId) : undefined
        pushResumeFrames(state, [
            {
                kind: "targetProtectStep",
                resume: { ...info, ...(beforeSpiritIds !== undefined ? { beforeSpiritIds } : {}), stage: "pickTarget", cardId: pick.cardId, effectId: pick.effectId, matchingTargetIds: pick.matchingTargetIds },
                cardId: pick.cardId,
                effectId: pick.effectId,
                beforeFieldCount,
            },
        ])
        const prevEffectId = state.resumeEffectId
        if (info.effectId !== undefined) state.resumeEffectId = info.effectId
        resolveAction(
            state,
            info.holder,
            null,
            { type: "summonFreeIndexInternal", zone: "hand", index: handIndex, effectPay: eff.pay },
            undefined,
            card.colors,
            card.type,
            undefined,
            undefined,
            pick.cardId,
        )
        if (prevEffectId !== undefined) state.resumeEffectId = prevEffectId
        else delete state.resumeEffectId
        return null
    }

    // stage === "pickTarget"
    if (instanceId === undefined || !info.matchingTargetIds.includes(instanceId)) return "選択できない候補です"
    state.pendingChoice = null
    if (info.redirectOther) {
        const sp = findBattler(state.players[info.holder], instanceId)
        if (sp) log(state, `${getCard(info.cardId).name}：相手の効果の対象を${getCard(sp.cardId).name}のみに変更した。`)
        reenterOriginal(state, info, instanceId)
        return null
    }
    const eff = getCard(info.cardId).effects.find((e): e is ProtectSummonEffect => e.kind === "targetProtectSummon" && e.id === info.effectId)
    if (eff) applyProtectGrant(state, info.holder, info.cardId, eff, instanceId)
    reenterOriginal(state, info)
    return null
}

export function runTargetProtectStep(state: GameState, frame: Extract<ResumeFrame, { kind: "targetProtectStep" }>): void {
    const info = frame.resume
    if (info.stage !== "pickTarget") {
        reenterOriginal(state, info)
        return
    }
    const player = state.players[info.holder]
    if (info.redirectOther) {
        const eff = getCard(frame.cardId).effects.find((e): e is RedirectOtherEffect => e.kind === "targetRedirect" && e.to === "chosenOwnOtherThanSummoned" && e.id === frame.effectId)
        const summoned = player.field.spirits.find((s) => !(info.beforeSpiritIds ?? []).includes(s.instanceId))
        if (!summoned || !eff) {
            reenterOriginal(state, info)
            return
        }
        noteCoverage(eff, "targetRedirect")
        const others = targetableSpirits(state, info.holder, (s) => s.instanceId !== summoned.instanceId).map((s) => s.instanceId)
        if (others.length === 0) {
            reenterOriginal(state, info)
            return
        }
        if (others.length === 1) {
            const sp = findBattler(player, others[0]!)
            if (sp) log(state, `${getCard(frame.cardId).name}：相手の効果の対象を${getCard(sp.cardId).name}のみに変更した。`)
            reenterOriginal(state, info, others[0]!)
            return
        }
        suspend(state, {
            pid: info.holder,
            kind: "target",
            prompt: `${getCard(frame.cardId).name}：相手の効果の対象を変更する自分のスピリット1体を選んでください`,
            candidates: others,
            optional: false,
            targetProtect: { ...info, matchingTargetIds: others },
            action: info.action,
            selfInstanceId: info.selfInstanceId,
            actorPid: info.actorPid,
        })
        return
    }
    const nowFieldCount = player.field.spirits.length + player.field.combinedBraves.length
    const eff = getCard(frame.cardId).effects.find((e): e is ProtectSummonEffect => e.kind === "targetProtectSummon" && e.id === frame.effectId)
    if (nowFieldCount <= frame.beforeFieldCount || !eff) {
        reenterOriginal(state, info)
        return
    }
    noteCoverage(eff, "targetProtectSummon")
    const alive = info.matchingTargetIds.filter((id) => player.field.spirits.some((s) => s.instanceId === id))
    if (alive.length === 0) {
        reenterOriginal(state, info)
        return
    }
    if (alive.length === 1) {
        applyProtectGrant(state, info.holder, frame.cardId, eff, alive[0]!)
        reenterOriginal(state, info)
        return
    }
    // Q21003：2体以上が同時に対象になったとき、守る1体を選ぶ
    suspend(state, {
        pid: info.holder,
        kind: "target",
        prompt: `${getCard(frame.cardId).name}：相手の効果で破壊されず、手札/デッキに戻らなくするスピリット1体を選んでください`,
        candidates: alive,
        optional: false,
        targetProtect: { ...info, matchingTargetIds: alive },
        action: info.action,
        selfInstanceId: info.selfInstanceId,
        actorPid: info.actorPid,
    })
}
