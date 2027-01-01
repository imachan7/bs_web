// F53B-2（BS53-066）：自分の指定カード名の効果（配置時《神託》・【転神】アタック時手札破棄等）でトラッシュに置かれるとき、トラッシュに置くかわりに通常コストを支払って配置できる（Q23114・Q23115）
import { noteCoverage } from "../../../shared/coverage"
import { cardNameIs, handCardBanned, summonMinCores, summonVoidToll, trashCardEffectsDisabled, voidTollPayable, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { resolveEffectPay } from "../../../shared/rules/effectPay"
import { summonPayPlan } from "./summonCores"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { resolveAction } from "./EffectModules"
import { findInstanceAnywhere, getCard, log, pushSameEffectContinuation } from "./GameState"
import { summonDenial } from "./summonGate"
import { requestChoice } from "./targeting"
import { takeFromTrash } from "./zones/trash"

export type DeployInsteadOnTrashedEffect = Extract<EffectDef, { kind: "deployInsteadOnTrashedBy" }>
type OfferDeployInsteadAction = Extract<import("../type").EffectAction, { type: "offerDeployInsteadOnTrashed" }>

export function canDeployNexusNormally(state: GameState, pid: PlayerId, cardId: string): boolean {
    const card = getCard(cardId)
    if (card.type !== "nexus") return false
    if (summonDenial(state, { pid, cardId, from: "trash", cause: "effect", paid: true }) !== null) return false
    const { cost } = resolveEffectPay(state, pid, card, "cost", { fromHand: false, origin: "trash", effectSummon: false, summonSuppression: undefined })
    const maintain = summonMinCores(state, pid, card)
    const toll = summonVoidToll(state, card, pid, undefined)
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + maintain + toll, false, false, undefined, maintain) !== null
}

// 指定した自分のカード名の効果でトラッシュに置かれるカードが F53B-2 の配置置換を使えるか
export function findDeployInsteadOnTrashed(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    sourcePid: PlayerId | null,
    sourceInstanceId?: string,
    sourceCardId?: string,
    fromHand = false,
): DeployInsteadOnTrashedEffect | undefined {
    const effSrc = state.currentEffectSource
    const actorPid = sourcePid ?? effSrc?.pid
    if (actorPid !== pid) return undefined
    if (zoneSpiritEffectsDisabled(state, cardId)) return undefined
    if (fromHand && handCardBanned(state, pid, cardId) !== null) return undefined
    if (!fromHand && trashCardEffectsDisabled(state, cardId, pid)) return undefined
    const instId = sourceInstanceId ?? effSrc?.instanceId
    const inst = instId !== undefined ? findInstanceAnywhere(state, instId) : undefined
    const srcCardId = sourceCardId ?? inst?.cardId ?? effSrc?.cardId
    const srcCard = srcCardId !== undefined ? getCard(srcCardId) : undefined
    const card = getCard(cardId)
    if (card.type !== "nexus") return undefined
    const effect = card.effects.find((e): e is DeployInsteadOnTrashedEffect => {
        if (e.kind !== "deployInsteadOnTrashedBy") return false
        return inst !== undefined ? cardNameIs(inst, e.by.ownCardName) : srcCard !== undefined && srcCard.name === e.by.ownCardName
    })
    if (effect === undefined) return undefined
    if (!canDeployNexusNormally(state, pid, cardId)) return undefined
    return effect
}

export function deployReplacedNexusFromTrash(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    effect: DeployInsteadOnTrashedEffect,
): boolean {
    if (!canDeployNexusNormally(state, pid, cardId)) return false
    const player = state.players[pid]
    const idx = player.trashCards.lastIndexOf(cardId)
    if (idx === -1) return false
    if (takeFromTrash(state, pid, idx, { effectOf: pid, sourceCardId: cardId, beforeTrash: true }) === null) return false
    noteCoverage(effect, "deployInsteadOnTrashedBy")
    const card = getCard(cardId)
    log(state, `${player.name}は${card.name}の効果で、トラッシュに置くかわりに配置する。`)
    resolveAction(state, pid, null, {
        type: "revealApplyOne",
        cardId,
        srcPid: pid,
        dest: "placeNexus",
        pay: "cost",
    })
    return true
}

// 配置時《神託》の3枚トラッシュ置きに対して F53B-2 の配置置換を挟み、残った札だけで《神託》のコア増加と後続処理を行う（Q23114）
export function startOracleDeployInstead(
    state: GameState,
    owner: PlayerId,
    gw: CardInstance,
    placed: string[],
    finishOracle: (remainingTrashed: string[]) => void,
): boolean {
    const offerItems: { cardId: string; effectId: string }[] = []
    for (const cardId of placed) {
        const eff = findDeployInsteadOnTrashed(state, owner, cardId, owner, gw.instanceId, gw.cardId, false)
        if (eff !== undefined) offerItems.push({ cardId, effectId: eff.id })
    }
    if (offerItems.length === 0) return false
    if (!state.interactiveTargets) {
        const remaining = [...placed]
        const toDeploy: { cardId: string; effect: DeployInsteadOnTrashedEffect }[] = []
        for (const item of offerItems) {
            const eff = findDeployInsteadOnTrashed(state, owner, item.cardId, owner, gw.instanceId, gw.cardId, false)
            if (eff === undefined) continue
            const rIdx = remaining.indexOf(item.cardId)
            if (rIdx !== -1) remaining.splice(rIdx, 1)
            toDeploy.push({ cardId: item.cardId, effect: eff })
        }
        finishOracle(remaining)
        for (const d of toDeploy) {
            deployReplacedNexusFromTrash(state, owner, d.cardId, d.effect)
        }
        return true
    }
    const action: OfferDeployInsteadAction = {
        type: "offerDeployInsteadOnTrashed",
        pid: owner,
        gwInstanceId: gw.instanceId,
        placedCardIds: [...placed],
        offerItems,
        cursor: 0,
        acceptedCardIds: [],
    }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: gw.instanceId, actorPid: owner, action }])
        return true
    }
    stepOfferDeployInstead(state, action)
    return true
}

function stepOfferDeployInstead(
    state: GameState,
    action: OfferDeployInsteadAction,
    chosenOption?: string,
    finishOracleCb?: (gw: CardInstance, remaining: string[]) => void,
): void {
    const accepted = [...action.acceptedCardIds]
    if (action.cursor > 0) {
        const prev = action.offerItems[action.cursor - 1]
        if (prev !== undefined && chosenOption === "配置する") {
            accepted.push(prev.cardId)
        }
    }
    if (action.cursor >= action.offerItems.length) {
        const remaining = [...action.placedCardIds]
        const deployList: { cardId: string; effect: DeployInsteadOnTrashedEffect }[] = []
        for (const cardId of accepted) {
            const card = getCard(cardId)
            const eff = card.effects.find((e): e is DeployInsteadOnTrashedEffect => e.kind === "deployInsteadOnTrashedBy")
            if (eff === undefined || !canDeployNexusNormally(state, action.pid, cardId)) continue
            const rIdx = remaining.indexOf(cardId)
            if (rIdx !== -1) remaining.splice(rIdx, 1)
            deployList.push({ cardId, effect: eff })
        }
        const gw = findInstanceAnywhere(state, action.gwInstanceId)
        if (gw !== undefined && finishOracleCb !== undefined) {
            finishOracleCb(gw, remaining)
        }
        for (let i = 0; i < deployList.length; i++) {
            const d = deployList[i]!
            if (state.pendingChoice) {
                pushSameEffectContinuation(
                    state,
                    deployList.slice(i).map((rest) => ({
                        kind: "action" as const,
                        selfInstanceId: null,
                        actorPid: action.pid,
                        action: {
                            type: "revealApplyOne" as const,
                            cardId: rest.cardId,
                            srcPid: action.pid,
                            dest: "placeNexus" as const,
                            pay: "cost" as const,
                        },
                    })),
                )
                return
            }
            deployReplacedNexusFromTrash(state, action.pid, d.cardId, d.effect)
        }
        return
    }
    const next = action.offerItems[action.cursor]!
    const card = getCard(next.cardId)
    requestChoice(
        state,
        action.pid,
        `${card.name}：トラッシュに置くかわりにコストを支払って配置しますか？`,
        [],
        false,
        {
            ...action,
            cursor: action.cursor + 1,
            acceptedCardIds: accepted,
        },
        null,
        "option",
        ["配置する", "トラッシュに置く"],
        action.pid,
        undefined,
        { sourceCardId: next.cardId, effectDefId: next.effectId },
    )
}

export function createOfferDeployInsteadHandler(
    finishOracleCb: (state: GameState, owner: PlayerId, gw: CardInstance, remaining: string[]) => void,
): ActionHandler<"offerDeployInsteadOnTrashed"> {
    return (ctx, action) => {
        stepOfferDeployInstead(ctx.state, action, ctx.chosenOption, (gw, remaining) => {
            finishOracleCb(ctx.state, action.pid, gw, remaining)
        })
    }
}
