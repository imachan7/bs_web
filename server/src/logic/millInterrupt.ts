// 相手の「デッキ破棄効果」発揮前に手札から使用できるマジック（kind:"magicBeforeOpponentMill"、BS41-092 アフターイメージ）。
// 一番外側の resolveAction と resolveFunsai の2入口から共通の判定・確認を呼ぶ
import type { CardInstance, CardType, Color, EffectAction, GameState, PlayerId, ResumeFrame } from "../type"
import type { ActionHandler, ActionRegistry } from "./actions/types"
import { findInstanceAnywhere, getCard, log, opponentOf, pushResumeFrames, suspend } from "./GameState"
import { noteCoverage } from "../../../shared/coverage"
import { effectiveCost } from "../../../shared/cost"
import { handCardBanned } from "../../../shared/rules"
import { beginMagicUse } from "./magic/inUse"
import { effectMagicUseDenial } from "./magic/effectUse"
import { canPayMagicCost, payMagicCostThenResolve } from "./magic/payThenResolve"
import { magicTargetMissing } from "./magic/targetRequirement"
import { resolveFunsai } from "./keywords/funsai"

type ActionFrame = Extract<ResumeFrame, { kind: "action" }>

function hasMillInterruptInHand(state: GameState, holderPid: PlayerId): boolean {
    for (const cardId of state.players[holderPid].hand) {
        if (getCard(cardId).effects.some((e) => e.kind === "magicBeforeOpponentMill")) return true
    }
    return false
}

// 効果を与える・後で解決するだけのもの。中身のデッキ破棄は、実際に解決するときに改めて聞く。
// uTrigger もヒット後（【トリガーカウンター】の後・ヒット効果発揮前）に uTrigger.ts から聞くためここではたどらない
const DEFERRED_TYPES = new Set(["timedEffect", "atBattleEnd", "lendSelfThisTurn", "uTrigger"])

// 効果の中身に「相手（マジックの持ち主）のデッキを破棄する」が1つでも含まれるか。if の片側・選択肢の1つ・
// コストでも真（使うかは持ち主が選ぶ）。入れ子の欄の名前は並べず全部たどる（書き漏れると黙って聞かなくなる）
export function actionMayMillOpponentDeck(node: unknown): boolean {
    if (Array.isArray(node)) return node.some(actionMayMillOpponentDeck)
    if (node === null || typeof node !== "object") return false
    const a = node as Record<string, unknown>
    if (typeof a["type"] === "string" && DEFERRED_TYPES.has(a["type"])) return false
    if (a["type"] === "discard" && a["from"] === "deck" && a["side"] !== "own") return true
    if (a["type"] === "destroy" && a["millPerDestroyed"] !== undefined) return true
    return Object.values(a).some(actionMayMillOpponentDeck)
}

function millInterruptCandidates(state: GameState, holderPid: PlayerId): string[] {
    const out: string[] = []
    for (const cardId of state.players[holderPid].hand) {
        if (out.includes(cardId)) continue
        const card = getCard(cardId)
        const entry = card.effects.find((e) => e.kind === "magicBeforeOpponentMill")
        if (!entry) continue
        const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
        if (!canPayMagicCost(state, holderPid, cost)) continue
        if (handCardBanned(state, holderPid, cardId) !== null) continue
        if (effectMagicUseDenial(state, holderPid, card, "flash", undefined, true) !== null) continue
        if (magicTargetMissing(state, holderPid, card, "flash")) continue
        noteCoverage(entry, "magicBeforeOpponentMill")
        out.push(cardId)
    }
    return out
}

function applyMillInterruptUse(state: GameState, holderPid: PlayerId, cardId: string): void {
    const player = state.players[holderPid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const card = getCard(cardId)
    const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
    if (!canPayMagicCost(state, holderPid, cost)) return
    player.hand.splice(handIndex, 1)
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

// 割り込みの共通本体。元の効果を一時停止したとき（選択待ちを立てたとき）true を返す。
// 非対話でマジックが同期解決し終えたときは false を返し、呼び出し元がそのまま元の効果を解決する
function tryOfferMillInterrupt(state: GameState, actorPid: PlayerId, continuation: ActionFrame): boolean {
    const holderPid = opponentOf(actorPid)
    const candidates = millInterruptCandidates(state, holderPid)
    if (candidates.length === 0) return false
    if (!state.interactiveTargets) {
        applyMillInterruptUse(state, holderPid, candidates[0]!)
        if (state.pendingChoice) {
            pushResumeFrames(state, [continuation])
            return true
        }
        return false
    }
    if (candidates.length === 1) {
        const card = getCard(candidates[0]!)
        const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
        suspend(state, {
            pid: holderPid,
            kind: "option",
            prompt: `${card.name}：相手のデッキ破棄効果の発揮前にコスト${cost}を支払って使用しますか？`,
            candidates: [],
            options: ["使用する"],
            optional: true,
            confirm: true,
            action: { type: "millInterruptUse", cardIds: candidates },
            selfInstanceId: null,
        })
    } else {
        const options = candidates.map((id) => {
            const c = getCard(id)
            const cost = effectiveCost(state, holderPid, c, false, [], false, true, false, undefined, undefined, true)
            return `${c.name}を使用（コスト${cost}）`
        })
        suspend(state, {
            pid: holderPid,
            kind: "option",
            prompt: "相手のデッキ破棄効果の発揮前に手札から使用するマジックを選んでください",
            candidates: [],
            options,
            optional: true,
            action: { type: "millInterruptUse", cardIds: candidates },
            selfInstanceId: null,
        })
    }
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
    if (!actionMayMillOpponentDeck(action)) return false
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
    return tryOfferMillInterrupt(state, owner, continuation)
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
    return tryOfferMillInterrupt(state, ownerPid, continuation)
}

const millInterruptUseHandler: ActionHandler<"millInterruptUse"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    let cardId = action.cardIds[0]
    if (action.cardIds.length > 1 && chosenOption !== undefined) {
        const matched = action.cardIds.find((id) => chosenOption.startsWith(`${getCard(id).name}を使用`))
        if (matched !== undefined) cardId = matched
    }
    if (cardId === undefined) return
    applyMillInterruptUse(state, owner, cardId)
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
