// 相手の「デッキ破棄効果」発揮前の割り込み。マジック使用（kind:"magicBeforeOpponentMill"、BS41-092）と、
// 手札スピリットの破棄/無償召喚（kind:"spiritBeforeOpponentMill"、BS43-RV003 等6枚。相手自身のデッキ破棄でも可 Q7071）。
// 一番外側の resolveAction と resolveFunsai の2入口から共通の判定・確認を呼ぶ
import type { CardInstance, CardType, Color, EffectAction, GameState, PlayerId, ResumeFrame } from "../type"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import { findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, suspend } from "./GameState"
import { noteCoverage } from "../../../shared/coverage"
import { effectiveCost } from "../../../shared/cost"
import { deckMillBlockedByRule, handCardBanned, type DeckMillSource } from "../../../shared/rules"
import { beginMagicUse } from "./magic/inUse"
import { effectMagicUseDenial } from "./magic/effectUse"
import { canPayMagicCost, payMagicCostThenResolve } from "./magic/payThenResolve"
import { canPayEffectFlashTax, chargeEffectFlashUse } from "./flashUseTax"
import { magicTargetMissing } from "./magic/targetRequirement"
import { resolveFunsai } from "./keywords/funsai"
import { recordPlayerRule } from "./state/continuous"
import { summonFreeFromHandIndex } from "./summon"
import { summonDenial } from "./summonGate"
import { notifyHandDiscardedByEffect } from "./fieldEventTriggers"
import { tryFreeSummonOnHandDiscard } from "./handFreeSummon"
import { takeFromHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

type ActionFrame = Extract<ResumeFrame, { kind: "action" }>

function hasMillInterruptInHand(state: GameState, holderPid: PlayerId): boolean {
    for (const cardId of state.players[holderPid].hand) {
        if (getCard(cardId).effects.some((e) => e.kind === "magicBeforeOpponentMill" || e.kind === "spiritBeforeOpponentMill")) return true
    }
    return false
}

// 効果を与える・後で解決するだけのもの。中身のデッキ破棄は、実際に解決するときに改めて聞く。
// uTrigger もヒット後（【トリガーカウンター】の後・ヒット効果発揮前）に uTrigger.ts から聞くためここではたどらない
const DEFERRED_TYPES = new Set(["timedEffect", "atBattleEnd", "lendSelfThisTurn", "uTrigger"])

// 効果の中身に「相手（マジックの持ち主）のデッキを破棄する」が1つでも含まれるか。if の片側・選択肢の1つ・
// コストでも真（使うかは持ち主が選ぶ）。入れ子の欄の名前は並べず全部たどる（書き漏れると黙って聞かなくなる）
// スピリット割り込み用：どちらのデッキを破棄する効果でも真（相手自身のデッキ破棄でも発揮できる Q7071）
export function actionMayMillAnyDeck(node: unknown): boolean {
    if (Array.isArray(node)) return node.some(actionMayMillAnyDeck)
    if (node === null || typeof node !== "object") return false
    const a = node as Record<string, unknown>
    if (typeof a["type"] === "string" && DEFERRED_TYPES.has(a["type"])) return false
    if (a["type"] === "discard" && a["from"] === "deck") return true
    if (a["type"] === "destroy" && a["millPerDestroyed"] !== undefined) return true
    return Object.values(a).some(actionMayMillAnyDeck)
}

export function actionMayMillOpponentDeck(node: unknown): boolean {
    if (Array.isArray(node)) return node.some(actionMayMillOpponentDeck)
    if (node === null || typeof node !== "object") return false
    const a = node as Record<string, unknown>
    if (typeof a["type"] === "string" && DEFERRED_TYPES.has(a["type"])) return false
    if (a["type"] === "discard" && a["from"] === "deck" && a["side"] !== "own") return true
    if (a["type"] === "destroy" && a["millPerDestroyed"] !== undefined) return true
    return Object.values(a).some(actionMayMillOpponentDeck)
}

type MillInterruptCandidate =
    | { kind: "magic"; cardId: string }
    | { kind: "spirit"; cardId: string; canSummon: boolean }

// millsHolderDeck＝持ち主のデッキを破棄しうる（マジック割り込みの条件）。
// スピリット割り込みはどちらのデッキでもよいので、呼び出し側が anyDeck で分ける
function millInterruptCandidates(state: GameState, holderPid: PlayerId, millsHolderDeck: boolean): MillInterruptCandidate[] {
    const out: MillInterruptCandidate[] = []
    for (const cardId of state.players[holderPid].hand) {
        if (out.some((c) => c.cardId === cardId)) continue
        const card = getCard(cardId)
        const magicEntry = card.effects.find((e) => e.kind === "magicBeforeOpponentMill")
        if (magicEntry && millsHolderDeck) {
            const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
            if (!canPayMagicCost(state, holderPid, cost)) continue
            if (!canPayEffectFlashTax(state, holderPid, cost)) continue
            if (handCardBanned(state, holderPid, cardId) !== null) continue
            if (effectMagicUseDenial(state, holderPid, card, "flash", undefined, true) !== null) continue
            if (magicTargetMissing(state, holderPid, card, "flash")) continue
            noteCoverage(magicEntry, "magicBeforeOpponentMill")
            out.push({ kind: "magic", cardId })
            continue
        }
        const spiritEntry = card.effects.find((e) => e.kind === "spiritBeforeOpponentMill")
        if (!spiritEntry) continue
        if (handCardBanned(state, holderPid, cardId) !== null) continue
        noteCoverage(spiritEntry, "spiritBeforeOpponentMill")
        const canSummon = state.players[holderPid].reserve >= 1
            && summonDenial(state, { pid: holderPid, cardId, from: "hand", cause: "effect" }) === null
        out.push({ kind: "spirit", cardId, canSummon })
    }
    return out
}

function applyMillInterruptUse(state: GameState, holderPid: PlayerId, cardId: string, flashTaxPaid = false): void {
    const player = state.players[holderPid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const card = getCard(cardId)
    const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
    if (!canPayMagicCost(state, holderPid, cost)) return
    const tax = chargeEffectFlashUse(state, holderPid, {
        paid: flashTaxPaid,
        again: { type: "millInterruptUse", cardIds: [cardId], flashTaxPaid: true },
        selfInstanceId: null,
        sourceCardId: cardId,
        needAfterCores: cost,
    })
    if (tax !== "go") return
    takeFromHand(state, holderPid, handIndex)
    log(state, `${player.name}は相手のデッキ破棄効果の発揮前に${card.name}を使用した。（コスト${cost}）`)
    beginMagicUse(state, holderPid, cardId)
    payMagicCostThenResolve(
        state,
        holderPid,
        cardId,
        cost,
        { type: "useMagicCard", cardId, timing: "flash", paidCost: true, inUse: true, fromHand: true },
        { decline: { magicReturn: { cardId, to: "hand" } } },
    )
}

// スピリット割り込みの実行：破棄するか無償召喚し、このターンの間お互いのデッキは破棄されない
function applySpiritMillInterrupt(state: GameState, holderPid: PlayerId, cardId: string, how: "discard" | "summon"): void {
    const player = state.players[holderPid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const card = getCard(cardId)
    for (const pid of ["p1", "p2"] as PlayerId[]) recordPlayerRule(state, pid, { type: "noDeckMill", by: "any" })
    if (how === "summon") {
        log(state, `${player.name}は相手のデッキ破棄効果の発揮前に${card.name}をコストを支払わずに召喚した。このターンの間、お互いのデッキは破棄されない。`)
        summonFreeFromHandIndex(state, holderPid, card.name, handIndex, undefined, { effectSourceColors: card.colors })
        return
    }
    takeFromHand(state, holderPid, handIndex)
    putToTrash(state, holderPid, cardId)
    log(state, `${player.name}は相手のデッキ破棄効果の発揮前に${card.name}を破棄した。このターンの間、お互いのデッキは破棄されない。`)
    tryFreeSummonOnHandDiscard(state, holderPid, cardId, "spirit", holderPid)
    notifyHandDiscardedByEffect(state, holderPid, [cardId], null)
}

// continuation の発生源から、すでに止まっているかの判定に渡す発生源を作る（F5253-23 の exceptSource）。
// self は fieldEvent の主語で発生源とずれることがあるので、sourceCardId と食い違う self の個体は使わない。
// 発生源が分からなければ undefined（exceptSource の形では止まっていないとして聞く）
function millSourceOf(state: GameState, actorPid: PlayerId, continuation: ActionFrame): DeckMillSource | undefined {
    const selfInst = continuation.selfInstanceId !== null ? findInstanceAnywhere(state, continuation.selfInstanceId) : undefined
    const sourceInst =
        continuation.sourceInstanceId !== undefined
            ? findInstanceAnywhere(state, continuation.sourceInstanceId)
            : selfInst !== undefined && (continuation.sourceCardId === undefined || continuation.sourceCardId === selfInst.cardId)
              ? selfInst
              : undefined
    const cardId = continuation.sourceCardId ?? sourceInst?.cardId ?? continuation.burst?.cardId
    const type = continuation.sourceType ?? (cardId !== undefined ? getCard(cardId).type : undefined)
    const instanceId = continuation.sourceInstanceId ?? sourceInst?.instanceId
    if (type === undefined && cardId === undefined && instanceId === undefined) return undefined
    return {
        ...(type !== undefined ? { type } : {}),
        ...(cardId !== undefined ? { cardId } : {}),
        ...(instanceId !== undefined ? { instanceId } : {}),
        ownerPid: actorPid,
    }
}

// 割り込みの共通本体。元の効果を一時停止したとき（選択待ちを立てたとき）true を返す。
// 非対話でマジックが同期解決し終えたときは false を返し、呼び出し元がそのまま元の効果を解決する
function tryOfferMillInterrupt(state: GameState, actorPid: PlayerId, continuation: ActionFrame, millsHolderDeck: boolean): boolean {
    const holderPid = opponentOf(actorPid)
    // すでに両デッキとも破棄されない状態（1枚目で防いだ後・BS52-X09 で発生源ごと止まっている等）では聞かない
    const millSource = millSourceOf(state, actorPid, continuation)
    if (deckMillBlockedByRule(state, holderPid, true, millSource) && deckMillBlockedByRule(state, actorPid, false, millSource)) return false
    const candidates = millInterruptCandidates(state, holderPid, millsHolderDeck)
    if (candidates.length === 0) return false
    if (!state.interactiveTargets) {
        // 非対話はスピリット破棄を優先（確実に防げる）。無ければ従来どおりマジック使用
        const spirit = candidates.find((c) => c.kind === "spirit")
        if (spirit) applySpiritMillInterrupt(state, holderPid, spirit.cardId, "discard")
        else applyMillInterruptUse(state, holderPid, candidates[0]!.cardId)
        if (state.pendingChoice) {
            pushResumeFrames(state, [continuation])
            return true
        }
        return false
    }
    // マジック1枚だけなら従来の確認文のまま
    if (candidates.length === 1 && candidates[0]!.kind === "magic") {
        const card = getCard(candidates[0]!.cardId)
        const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
        suspend(state, {
            pid: holderPid,
            kind: "option",
            prompt: `${card.name}：相手のデッキ破棄効果の発揮前にコスト${cost}を支払って使用しますか？`,
            candidates: [],
            options: ["使用する"],
            optional: true,
            confirm: true,
            action: { type: "millInterruptUse", cardIds: candidates.map((c) => c.cardId) },
            selfInstanceId: null,
        })
        pushResumeFrames(state, [continuation])
        return true
    }
    const options: string[] = []
    for (const c of candidates) {
        const card = getCard(c.cardId)
        if (c.kind === "magic") {
            const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
            options.push(`${card.name}を使用（コスト${cost}）`)
        } else {
            options.push(`${card.name}を破棄する`)
            if (c.canSummon) options.push(`${card.name}をコストを支払わずに召喚する`)
        }
    }
    suspend(state, {
        pid: holderPid,
        kind: "option",
        prompt: "相手の「デッキ破棄効果」が発揮します。手札のカードで割り込みますか？",
        candidates: [],
        options,
        optional: true,
        action: { type: "millInterruptUse", cardIds: candidates.map((c) => c.cardId) },
        selfInstanceId: null,
    })
    pushResumeFrames(state, [continuation])
    return true
}

export interface ActionMillInterruptMeta {
    targetInstanceId?: string | undefined
    sourceColors?: Color[] | undefined
    sourceType?: CardType | undefined
    sourceCardId?: string | undefined
    sourceInstanceId?: string | undefined
    burst?: true | undefined
    usedVia?: string | undefined
    paidWithSoulCore?: boolean | undefined
    soulCoreAtLeave?: boolean | undefined
    treatOwnLifeAs?: number | undefined
    burstTrackId?: string | undefined
}

export function tryOfferMillInterruptForAction(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: EffectAction,
    meta: ActionMillInterruptMeta,
): boolean {
    const holderPid = opponentOf(owner)
    if (!hasMillInterruptInHand(state, holderPid)) return false
    if (!actionMayMillAnyDeck(action)) return false
    const burstCardId = meta.sourceCardId ?? self?.cardId
    const continuation: ActionFrame = {
        kind: "action",
        selfInstanceId: self?.instanceId ?? null,
        actorPid: owner,
        action,
        millInterruptChecked: true,
        ...(meta.targetInstanceId !== undefined ? { targetInstanceId: meta.targetInstanceId } : {}),
        ...(meta.sourceColors !== undefined ? { sourceColors: meta.sourceColors, sourceColorsBound: true as const } : {}),
        ...(meta.sourceType !== undefined ? { sourceType: meta.sourceType } : {}),
        ...(meta.sourceCardId !== undefined ? { sourceCardId: meta.sourceCardId } : {}),
        ...(meta.sourceInstanceId !== undefined ? { sourceInstanceId: meta.sourceInstanceId } : {}),
        ...(meta.burst === true && burstCardId !== undefined ? { burst: { pid: owner, cardId: burstCardId } } : {}),
        ...(meta.usedVia !== undefined ? { usedVia: meta.usedVia } : {}),
        ...(meta.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
        ...(meta.soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
        ...(meta.treatOwnLifeAs !== undefined ? { treatOwnLifeAs: meta.treatOwnLifeAs } : {}),
        ...(meta.burstTrackId !== undefined ? { burstTrackId: meta.burstTrackId } : {}),
    }
    return tryOfferMillInterrupt(state, owner, continuation, actionMayMillOpponentDeck(action))
}

export function tryOfferMillInterruptForFunsai(
    state: GameState,
    ownerPid: PlayerId,
    spirit: CardInstance,
): boolean {
    const holderPid = opponentOf(ownerPid)
    if (!hasMillInterruptInHand(state, holderPid)) return false
    const continuation: ActionFrame = {
        kind: "action",
        selfInstanceId: spirit.instanceId,
        actorPid: ownerPid,
        action: { type: "resumeFunsaiAfterInterrupt", spiritInstanceId: spirit.instanceId },
        millInterruptChecked: true,
    }
    return tryOfferMillInterrupt(state, ownerPid, continuation, true)
}

const millInterruptUseHandler: ActionHandler<"millInterruptUse"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (chosenOption !== undefined) {
        for (const cardId of action.cardIds) {
            const name = getCard(cardId).name
            if (chosenOption === `${name}を破棄する`) {
                applySpiritMillInterrupt(state, owner, cardId, "discard")
                return
            }
            if (chosenOption === `${name}をコストを支払わずに召喚する`) {
                applySpiritMillInterrupt(state, owner, cardId, "summon")
                return
            }
            if (chosenOption.startsWith(`${name}を使用`)) {
                applyMillInterruptUse(state, owner, cardId)
                return
            }
        }
        return
    }
    const cardId = action.cardIds[0]
    if (cardId === undefined) return
    applyMillInterruptUse(state, owner, cardId, action.flashTaxPaid === true)
}

const resumeFunsaiAfterInterruptHandler: ActionHandler<"resumeFunsaiAfterInterrupt"> = (ctx, action) => {
    const spirit = findInstanceAnywhere(ctx.state, action.spiritInstanceId)
    if (!spirit) return
    resolveFunsai(ctx.state, ctx.owner, spirit, true)
}

export const millInterruptHandlers = {
    millInterruptUse: millInterruptUseHandler,
    resumeFunsaiAfterInterrupt: resumeFunsaiAfterInterruptHandler,
} satisfies Partial<ActionRegistry>
