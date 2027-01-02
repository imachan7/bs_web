// F5253-34（BS53-059）：手札のこのカードが自分の指定発生源の効果で破棄されたか手元に置かれたときの誘発
// F5253-35（BS53-061・062）：手札のこのカードが自分の指定発生源の効果で破棄されるとき、トラッシュのかわりに手元に置ける
import { noteCoverage } from "../../../shared/coverage"
import { randomId } from "../../../shared/randomId"
import { cardNameContains, cardNameIs, effectSourceTypeMatches, handCardBanned, ownBurstDiscardBlocked, timedPlayerRules, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import type { CardType, EffectAction, EffectDef, GameState, PlayerId } from "../type"
import type { OwnHandEffectSource } from "../types/effectDefTrigger"
import type { ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { COST_PAYMENT, heldEffectId, holdDerived } from "./derivedSettle"
import { placeBurst, requestChoice, resolveAction, tryFreeSummonOnHandDiscard } from "./EffectModules"
import { notifyHandDiscardedByEffect, notifyHandPlacedToTegamotoOrTrash, type FieldEventExtraItem } from "./fieldEventTriggers"
import { findInstanceAnywhere, getCard, log, pushResumeFrames, pushSameEffectContinuation } from "./GameState"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"
import { pushDiscardedHandCards } from "./ownHandDiscardToTegamoto"
import { deployReplacedNexusFromTrash, findDeployInsteadOnTrashed } from "./deployInsteadOnTrashed"
import { takeFromTrash } from "./zones/trash"

type OnHandDiscardedOrToTegamotoEffect = Extract<EffectDef, { kind: "onHandDiscardedOrToTegamoto" }>
type HandDiscardSelfToTegamotoEffect = Extract<EffectDef, { kind: "handDiscardSelfToTegamoto" }>
type HandDiscardSelfToBurstEffect = Extract<EffectDef, { kind: "handDiscardSelfToBurst" }>
type OfferHandDiscardSelfToTegamotoAction = Extract<EffectAction, { type: "offerHandDiscardSelfToTegamoto" }>

export interface HandDiscardSourceMeta {
    sourceCardId?: string | undefined
    sourceType?: CardType | undefined
    sourceExtraTypes?: CardType[] | undefined
}

// 自分の指定発生源（WBSスピリット／創界神ラクシュミー 等）の効果か判定する（F5253-34・F5253-35 共用）
export function matchesOwnHandEffectSources(
    state: GameState,
    targetPid: PlayerId,
    effectOwnerPid: PlayerId | null,
    bySources: readonly OwnHandEffectSource[],
    sourceInstanceId?: string,
    meta?: HandDiscardSourceMeta,
): boolean {
    const effSrc = state.currentEffectSource
    const actorPid = effectOwnerPid ?? effSrc?.pid
    if (actorPid !== targetPid) return false
    const instId = sourceInstanceId ?? effSrc?.instanceId
    const inst = instId !== undefined ? findInstanceAnywhere(state, instId) : undefined
    const srcCardId = meta?.sourceCardId ?? inst?.cardId ?? effSrc?.cardId
    const srcCard = srcCardId !== undefined ? getCard(srcCardId) : undefined
    const effectiveType = meta?.sourceType ?? effSrc?.type ?? srcCard?.type
    const extraTypes = meta?.sourceExtraTypes ?? (effSrc !== undefined && effSrc.pid === targetPid ? effSrc.extraSourceTypes : undefined)
    for (const spec of bySources) {
        if ("ownSpiritNameContains" in spec) {
            if (!effectSourceTypeMatches(["spirit"], effectiveType, extraTypes)) continue
            if (inst !== undefined ? cardNameContains(inst, spec.ownSpiritNameContains) : srcCard !== undefined && srcCard.name.includes(spec.ownSpiritNameContains)) {
                return true
            }
            continue
        }
        if ("ownCardName" in spec) {
            if (inst !== undefined ? cardNameIs(inst, spec.ownCardName) : srcCard !== undefined && srcCard.name === spec.ownCardName) {
                return true
            }
            continue
        }
        const _exhaustive: never = spec
        throw new Error(`想定外の OwnHandEffectSource: ${String(_exhaustive)}`)
    }
    return false
}

// F5253-34：手札から破棄または手元行きしたカード自身の誘発項目を集める
export function handDiscardedOrToTegamotoItems(
    state: GameState,
    pid: PlayerId,
    cardIds: readonly string[],
    effectOwnerPid: PlayerId | null,
    sourceInstanceId?: string,
    meta?: HandDiscardSourceMeta,
): FieldEventExtraItem[] {
    if (cardIds.length === 0 || state.winner) return []
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    cardIds.forEach((cardId, idx) => {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) return
        const card = getCard(cardId)
        for (const effect of card.effects) {
            if (effect.kind !== "onHandDiscardedOrToTegamoto") continue
            if (effect.oncePerTurnByName && isOnceNameUsed(state, pid, cardId, effect.id)) continue
            if (!matchesOwnHandEffectSources(state, pid, effectOwnerPid, effect.bySources, sourceInstanceId, meta)) continue
            items.push({
                key: `handDiscardedOrToTegamoto:${cardId}:${effect.id}:${idx}:${randomId()}`,
                label: `${player.name}の${card.name}`,
                action: {
                    type: "onHandDiscardedOrToTegamotoInternal",
                    cardId,
                    effectId: effect.id,
                    optional: effect.optional,
                    oncePerTurnByName: effect.oncePerTurnByName,
                    action: effect.action,
                },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    })
    return items
}

export const onHandDiscardedOrToTegamotoInternalHandler: ActionHandler<"onHandDiscardedOrToTegamotoInternal"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (state.winner) return
    if (action.oncePerTurnByName && isOnceNameUsed(state, owner, action.cardId, action.effectId)) return
    const card = getCard(action.cardId)
    if (action.optional && state.interactiveTargets && chosenOption === undefined) {
        requestChoice(
            state,
            owner,
            `${card.name}の効果を発揮しますか？`,
            [],
            false,
            action,
            null,
            "option",
            ["発揮する", "発揮しない"],
            undefined,
            undefined,
            { sourceCardId: action.cardId },
        )
        return
    }
    if (chosenOption === "発揮しない") return
    const effect = card.effects.find((e): e is OnHandDiscardedOrToTegamotoEffect => e.kind === "onHandDiscardedOrToTegamoto" && e.id === action.effectId)
    if (effect !== undefined) noteCoverage(effect, "onHandDiscardedOrToTegamoto")
    if (action.oncePerTurnByName) markOnceNameUsed(state, owner, action.cardId, action.effectId)
    ctx.resolve(action.action, {
        self: null,
        sourceCardId: action.cardId,
        sourceType: card.type,
        sourceColors: card.colors,
    })
}

// 効果によって手札から直接手元に置かれたときの F5253-34 誘発入口（破棄の置き換えでは notifyHandDiscardedByEffect 側で拾うため呼ばない）
export function notifyHandPlacedToTegamotoByEffect(
    state: GameState,
    pid: PlayerId,
    movedCardIds: readonly string[],
    effectOwnerPid: PlayerId | null,
    sourceInstanceId?: string,
    meta?: HandDiscardSourceMeta,
): void {
    notifyHandPlacedToTegamotoOrTrash(state, pid, [...movedCardIds]) // 場のカードの「自分のカードが手札から手元に置かれたとき」（BS53-056）
    const extra = handDiscardedOrToTegamotoItems(state, pid, movedCardIds, effectOwnerPid, sourceInstanceId, meta)
    if (extra.length === 0) return
    const items: CollectedTrigger[] = extra.map((item) => ({
        key: item.key,
        label: item.label,
        frame: { kind: "action", selfInstanceId: null, actorPid: item.actorPid, action: item.action },
        run: () => {
            throw new Error("派生の項目は frame で解決する（run は使わない）")
        },
    }))
    holdDerived(state, heldEffectId(state) ?? COST_PAYMENT, items)
}

function canSetBurstByEffect(state: GameState, pid: PlayerId): boolean {
    if (timedPlayerRules(state, pid).some((r) => r.type === "noBurstSetForPid")) return false
    if (state.players[pid].burstSet && ownBurstDiscardBlocked(state, pid)) return false
    return true
}

function findHandDiscardSelfToBurst(
    state: GameState,
    targetPid: PlayerId,
    cardId: string,
    effectOwnerPid: PlayerId | null,
    sourceInstanceId?: string,
    meta?: HandDiscardSourceMeta,
): HandDiscardSelfToBurstEffect | undefined {
    if (!canSetBurstByEffect(state, targetPid)) return undefined
    if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, targetPid, cardId) !== null) return undefined
    return getCard(cardId).effects.find(
        (e): e is HandDiscardSelfToBurstEffect =>
            e.kind === "handDiscardSelfToBurst" && matchesOwnHandEffectSources(state, targetPid, effectOwnerPid, e.bySources, sourceInstanceId, meta),
    )
}

function moveFromTrashToBurst(state: GameState, pid: PlayerId, cardId: string): boolean {
    if (!canSetBurstByEffect(state, pid)) return false
    const player = state.players[pid]
    const idx = player.trashCards.lastIndexOf(cardId)
    if (idx === -1) return false
    const taken = takeFromTrash(state, pid, idx, { effectOf: pid, sourceCardId: cardId, beforeTrash: true })
    if (taken === null) return false
    placeBurst(state, pid, taken)
    return true
}

function findHandDiscardSelfToTegamoto(
    state: GameState,
    targetPid: PlayerId,
    cardId: string,
    effectOwnerPid: PlayerId | null,
    sourceInstanceId?: string,
    meta?: HandDiscardSourceMeta,
): HandDiscardSelfToTegamotoEffect | undefined {
    if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, targetPid, cardId) !== null) return undefined
    return getCard(cardId).effects.find(
        (e): e is HandDiscardSelfToTegamotoEffect =>
            e.kind === "handDiscardSelfToTegamoto" && matchesOwnHandEffectSources(state, targetPid, effectOwnerPid, e.bySources, sourceInstanceId, meta),
    )
}

function moveFromTrashToTegamoto(state: GameState, pid: PlayerId, cardId: string): boolean {
    const player = state.players[pid]
    const idx = player.trashCards.lastIndexOf(cardId)
    if (idx === -1) return false
    const taken = takeFromTrash(state, pid, idx, { effectOf: pid, sourceCardId: cardId, beforeTrash: true })
    if (taken === null) return false
    player.tegamoto.push(taken)
    return true
}

function finishHandDiscardCommit(
    state: GameState,
    targetPid: PlayerId,
    allDiscardedIds: string[],
    putToTrashIds: string[],
    effectOwnerPid: PlayerId | null,
    tryFreeSummon: boolean,
    sourceInstanceId?: string,
    meta?: HandDiscardSourceMeta,
): void {
    notifyHandDiscardedByEffect(state, targetPid, allDiscardedIds, effectOwnerPid, sourceInstanceId, putToTrashIds, meta)
    if (tryFreeSummon && effectOwnerPid !== null) {
        for (const id of putToTrashIds) tryFreeSummonOnHandDiscard(state, targetPid, id, meta?.sourceType, effectOwnerPid)
    }
}

export interface CommitDiscardedHandOptions {
    effectOwnerPid: PlayerId | null
    srcType?: CardType | undefined
    srcInstanceId?: string | undefined
    sourceCardId?: string | undefined
    toTegamotoByField: boolean
    tryFreeSummon: boolean
    alreadyInTrash?: true
}

// 手札から破棄されるカードの配置（F5253-35 の手元置き換え込み）と通知・破棄時召喚を一本化する。
// Q8403・Q8405：トラッシュのかわりに手元に置かれても「手札から破棄された」ことには変わりない
export function commitDiscardedHandCards(
    state: GameState,
    targetPid: PlayerId,
    cardIds: string[],
    opts: CommitDiscardedHandOptions,
): void {
    if (cardIds.length === 0) return
    const player = state.players[targetPid]
    const effSrc = state.currentEffectSource
    const meta: HandDiscardSourceMeta = {
        ...(opts.sourceCardId !== undefined ? { sourceCardId: opts.sourceCardId } : effSrc?.cardId !== undefined ? { sourceCardId: effSrc.cardId } : {}),
        ...(opts.srcType !== undefined ? { sourceType: opts.srcType } : effSrc?.type !== undefined ? { sourceType: effSrc.type } : {}),
        ...(effSrc !== undefined && effSrc.pid === targetPid && effSrc.extraSourceTypes !== undefined ? { sourceExtraTypes: effSrc.extraSourceTypes } : {}),
    }
    if (opts.toTegamotoByField) {
        if (opts.alreadyInTrash !== true) pushDiscardedHandCards(state, targetPid, cardIds, true)
        finishHandDiscardCommit(state, targetPid, cardIds, [], opts.effectOwnerPid, opts.tryFreeSummon, opts.srcInstanceId, meta)
        return
    }
    const plainIds: string[] = []
    const offerIds: string[] = []
    for (const cardId of cardIds) {
        if (
            findHandDiscardSelfToTegamoto(state, targetPid, cardId, opts.effectOwnerPid, opts.srcInstanceId, meta) !== undefined ||
            findHandDiscardSelfToBurst(state, targetPid, cardId, opts.effectOwnerPid, opts.srcInstanceId, meta) !== undefined ||
            findDeployInsteadOnTrashed(state, targetPid, cardId, opts.effectOwnerPid, opts.srcInstanceId, meta.sourceCardId, true) !== undefined
        ) {
            offerIds.push(cardId)
        } else {
            plainIds.push(cardId)
        }
    }
    if (offerIds.length === 0) {
        if (opts.alreadyInTrash !== true) pushDiscardedHandCards(state, targetPid, cardIds, false)
        finishHandDiscardCommit(state, targetPid, cardIds, cardIds, opts.effectOwnerPid, opts.tryFreeSummon, opts.srcInstanceId, meta)
        return
    }
    if (!state.interactiveTargets) {
        if (opts.alreadyInTrash !== true && plainIds.length > 0) pushDiscardedHandCards(state, targetPid, plainIds, false)
        const pendingThen: { cardId: string; action: EffectAction }[] = []
        for (const cardId of offerIds) {
            const deployEff = findDeployInsteadOnTrashed(state, targetPid, cardId, opts.effectOwnerPid, opts.srcInstanceId, meta.sourceCardId, true)
            if (deployEff !== undefined) {
                if (opts.alreadyInTrash !== true) pushDiscardedHandCards(state, targetPid, [cardId], false)
                if (!deployReplacedNexusFromTrash(state, targetPid, cardId, deployEff)) plainIds.push(cardId)
                continue
            }
            const burstEff = findHandDiscardSelfToBurst(state, targetPid, cardId, opts.effectOwnerPid, opts.srcInstanceId, meta)
            if (burstEff !== undefined) {
                noteCoverage(burstEff, "handDiscardSelfToBurst")
                if (opts.alreadyInTrash === true) {
                    if (!moveFromTrashToBurst(state, targetPid, cardId)) plainIds.push(cardId)
                } else {
                    placeBurst(state, targetPid, cardId)
                }
                continue
            }
            const effect = findHandDiscardSelfToTegamoto(state, targetPid, cardId, opts.effectOwnerPid, opts.srcInstanceId, meta)
            if (effect !== undefined) noteCoverage(effect, "handDiscardSelfToTegamoto")
            if (opts.alreadyInTrash === true) moveFromTrashToTegamoto(state, targetPid, cardId)
            else pushDiscardedHandCards(state, targetPid, [cardId], true)
            log(state, `${player.name}は${getCard(cardId).name}の効果で、トラッシュに置くかわりに手元に置いた。`)
            if (effect?.then !== undefined) pendingThen.push({ cardId, action: effect.then.action })
        }
        finishHandDiscardCommit(state, targetPid, cardIds, plainIds, opts.effectOwnerPid, opts.tryFreeSummon, opts.srcInstanceId, meta)
        for (const item of pendingThen) {
            const c = getCard(item.cardId)
            resolveAction(state, targetPid, null, item.action, undefined, c.colors, c.type, undefined, undefined, item.cardId)
        }
        return
    }
    // 対話モード：保存則を保つため一度トラッシュへ置き、選択結果で手元へ移す
    if (opts.alreadyInTrash !== true) pushDiscardedHandCards(state, targetPid, cardIds, false)
    const offerAction: OfferHandDiscardSelfToTegamotoAction = {
        type: "offerHandDiscardSelfToTegamoto",
        pid: targetPid,
        offerCardIds: offerIds,
        cursor: 0,
        putToTrashIds: [...plainIds],
        allDiscardedIds: [...cardIds],
        effectOwnerPid: opts.effectOwnerPid,
        tryFreeSummon: opts.tryFreeSummon,
        ...(opts.srcInstanceId !== undefined ? { sourceInstanceId: opts.srcInstanceId } : {}),
        ...(meta.sourceCardId !== undefined ? { sourceCardId: meta.sourceCardId } : {}),
        ...(meta.sourceType !== undefined ? { sourceType: meta.sourceType } : {}),
        ...(meta.sourceExtraTypes !== undefined ? { sourceExtraTypes: meta.sourceExtraTypes } : {}),
    }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: targetPid, action: offerAction }])
        return
    }
    stepOfferHandDiscardSelfToTegamoto(state, offerAction)
}

function stepOfferHandDiscardSelfToTegamoto(
    state: GameState,
    action: OfferHandDiscardSelfToTegamotoAction,
    chosenOption?: string,
): void {
    const player = state.players[action.pid]
    const putToTrashIds = [...action.putToTrashIds]
    if (action.cursor > 0) {
        const prevCardId = action.offerCardIds[action.cursor - 1]
        if (prevCardId !== undefined) {
            const card = getCard(prevCardId)
            if (chosenOption === "配置する") {
                const deployEff = card.effects.find((e): e is Extract<EffectDef, { kind: "deployInsteadOnTrashedBy" }> => e.kind === "deployInsteadOnTrashedBy")
                if (deployEff === undefined || !deployReplacedNexusFromTrash(state, action.pid, prevCardId, deployEff)) {
                    putToTrashIds.push(prevCardId)
                }
                if (state.pendingChoice) {
                    pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: action.pid, action: { ...action, putToTrashIds } }])
                    return
                }
            } else if (chosenOption === "セットする") {
                if (moveFromTrashToBurst(state, action.pid, prevCardId)) {
                    const effect = card.effects.find((e): e is HandDiscardSelfToBurstEffect => e.kind === "handDiscardSelfToBurst")
                    if (effect !== undefined) noteCoverage(effect, "handDiscardSelfToBurst")
                } else {
                    putToTrashIds.push(prevCardId)
                }
            } else if (chosenOption === "手元に置く") {
                if (moveFromTrashToTegamoto(state, action.pid, prevCardId)) {
                    const effect = card.effects.find((e): e is HandDiscardSelfToTegamotoEffect => e.kind === "handDiscardSelfToTegamoto")
                    if (effect !== undefined) noteCoverage(effect, "handDiscardSelfToTegamoto")
                    log(state, `${player.name}は${card.name}の効果で、トラッシュに置くかわりに手元に置いた。`)
                    if (effect?.then !== undefined) {
                        pushResumeFrames(state, [
                            {
                                kind: "action",
                                selfInstanceId: null,
                                actorPid: action.pid,
                                action: {
                                    type: "onHandDiscardedOrToTegamotoInternal",
                                    cardId: prevCardId,
                                    effectId: effect.id,
                                    optional: effect.then.optional,
                                    oncePerTurnByName: false,
                                    action: effect.then.action,
                                },
                                sourceCardId: prevCardId,
                                sourceType: card.type,
                                sourceColors: card.colors,
                            },
                        ])
                    }
                }
            } else {
                putToTrashIds.push(prevCardId)
            }
        }
    }
    if (action.cursor >= action.offerCardIds.length) {
        const meta: HandDiscardSourceMeta = {
            ...(action.sourceCardId !== undefined ? { sourceCardId: action.sourceCardId } : {}),
            ...(action.sourceType !== undefined ? { sourceType: action.sourceType } : {}),
            ...(action.sourceExtraTypes !== undefined ? { sourceExtraTypes: action.sourceExtraTypes } : {}),
        }
        finishHandDiscardCommit(state, action.pid, action.allDiscardedIds, putToTrashIds, action.effectOwnerPid, action.tryFreeSummon, action.sourceInstanceId, meta)
        return
    }
    const nextCardId = action.offerCardIds[action.cursor]!
    const nextCard = getCard(nextCardId)
    const deployEff = nextCard.effects.find((e) => e.kind === "deployInsteadOnTrashedBy")
    const burstEff = canSetBurstByEffect(state, action.pid) ? nextCard.effects.find((e) => e.kind === "handDiscardSelfToBurst") : undefined
    const tegamotoEff = nextCard.effects.find((e) => e.kind === "handDiscardSelfToTegamoto")
    if (deployEff === undefined && burstEff === undefined && tegamotoEff === undefined) {
        stepOfferHandDiscardSelfToTegamoto(state, { ...action, cursor: action.cursor + 1, putToTrashIds: [...putToTrashIds, nextCardId] })
        return
    }
    const isDeploy = deployEff !== undefined && tegamotoEff === undefined && burstEff === undefined
    const isBurst = !isDeploy && burstEff !== undefined && tegamotoEff === undefined
    const chosenEff = isDeploy ? deployEff : isBurst ? burstEff : tegamotoEff
    requestChoice(
        state,
        action.pid,
        isDeploy
            ? `${nextCard.name}：トラッシュに置くかわりにコストを支払って配置しますか？`
            : isBurst
              ? `${nextCard.name}：トラッシュに置くかわりにセットしますか？`
              : `${nextCard.name}：トラッシュに置くかわりに手元に置きますか？`,
        [],
        false,
        {
            ...action,
            cursor: action.cursor + 1,
            putToTrashIds,
        },
        null,
        "option",
        isDeploy ? ["配置する", "トラッシュに置く"] : isBurst ? ["セットする", "トラッシュに置く"] : ["手元に置く", "トラッシュに置く"],
        action.pid,
        undefined,
        { sourceCardId: nextCardId, ...(chosenEff !== undefined ? { effectDefId: chosenEff.id } : {}) },
    )
}

export const offerHandDiscardSelfToTegamotoHandler: ActionHandler<"offerHandDiscardSelfToTegamoto"> = (ctx, action) => {
    stepOfferHandDiscardSelfToTegamoto(ctx.state, action, ctx.chosenOption)
}
