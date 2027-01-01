// 効果で使うマジック（トラッシュから「手札にあるときと同様に」・オープンしたカードを「即時に」）の使用手続き。
// 手札から使うときと同じく「使用」で、使用の制限・無効化・使用時の誘発・使用回数の記録が掛かる。
// タイミングの制限（メインステップか・フラッシュの窓）は効果が決めるので掛けない（RULES_BATSPI_WIKI §6。Q20060・Q2592。2026-11-14 ユーザー確認。#510・#511）
import type { CardData, EffectAction, GameState, MagicEntryDef, PaySource, PlayerId } from "../../type"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { requestChoice } from "../EffectModules"
import { hasMagicRestriction } from "../../../../shared/cost"
import { fieldInstanceAnyZone, magicCastRestrictionDenial, magicMinPayCost, magicMustPayOriginalCost, magicEntryCaptureOf } from "../../../../shared/rules"
import { magicUseRestriction } from "../magicUseRestriction"
import { flashUseDenial } from "../../../../shared/rules/flashUse"
import { recordMagicUse } from "../record"
import { beginMagicUse, finishMagicUseOrDefer } from "./inUse"
import { resolveMagic } from "./cast"
import { askMagicEntryChoice } from "./entryChoice"
import { resolveMagicBurstEffect } from "../handBurstEffect"
import type { ActionCtx, ActionHandler } from "../actions/types"

export function effectMagicUseDenial(state: GameState, pid: PlayerId, card: CardData, timing: "main" | "flash", paySources?: PaySource[], fromHand = false, paidCost = false, zone?: "hand" | "tegamoto" | "tegamotoFaceDown" | "trash"): string | null {
    const castDenial = magicCastRestrictionDenial(state, pid, card.cardId)
    if (castDenial) return castDenial
    if (!paidCost && magicMustPayOriginalCost(card)) {
        return "このマジックは本来のコストを支払わなければ使用できません"
    }
    const minPay = magicMinPayCost(card)
    if (!paidCost && minPay > 0) {
        return `このマジックは${minPay}コスト以上支払わなければ使用できません`
    }
    const restricted = magicUseRestriction(state, pid, card, timing, paySources, fromHand, zone !== undefined ? { zone, cardId: card.cardId } : undefined)
    if (restricted) return restricted
    const flashDenial = timing === "flash" ? flashUseDenial(state, pid) : null
    if (flashDenial) return flashDenial
    if (timing === "flash" && (hasMagicRestriction(state, pid, "noFlashAll", fromHand) || hasMagicRestriction(state, pid, "noFlashOpponent", fromHand))) {
        return "マジックカードのフラッシュ効果を使用できません"
    }
    return null
}

// 使用を確定して解決する。カードは呼び出し側がゾーンから抜き、コストも払い済み。
// ultimateInstanceId：【トリガーカウンター】で使われたとき、そのUトリガーをヒットさせたアルティメット（BS29-080-1）。
// resolveMagic の eventTargetInstanceId（第10引数）として渡す。targetInstanceId（第5引数）には混ぜない：
// 混ぜると全カウンターマジックの解決に「既に選ばれた対象」として入り、対象を選ぶ効果が聞かずに
// 空振りする（BS29-076 バインディングツリー）。target:"event" だけが withEventTarget 経由で読む
export function useMagicByEffect(state: GameState, pid: PlayerId, cardId: string, timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter", paidCost: boolean, usedVia?: "majutsu" | "mainStepStart", inUse = false, hitCardId?: string, ultimateInstanceId?: string, fromHand = false, magicEntries?: MagicEntryDef[], paidWithSoulCore = false): void {
    // 使用を決めた時点の効果エントリを捕捉する（BS32-X05-1）。同じタイミングに自身と付与の
    // 両方があるときは、記録・解決の前にどちらで使うかを聞く（#1213）
    if (magicEntries === undefined) {
        const card = getCard(cardId)
        const capture = magicEntryCaptureOf(card, state, pid, timing)
        if (askMagicEntryChoice(state, pid, card, capture, {
            kind: "effectUse",
            cardId,
            timing,
            paidCost,
            ...(usedVia !== undefined ? { usedVia } : {}),
            ...(inUse ? { inUse: true as const } : {}),
            ...(hitCardId !== undefined ? { hitCardId } : {}),
            ...(ultimateInstanceId !== undefined ? { ultimateInstanceId } : {}),
            ...(fromHand ? { fromHand: true as const } : {}),
        })) return
        magicEntries = capture.entries
    }
    // inUse：余分の支払い待ちの間から使用中に置いてある（magic/freeUseSurcharge.ts）
    const magicUseId = inUse ? [...(state.magicsInUse ?? [])].reverse().find((e) => e.pid === pid && e.cardId === cardId && e.dest === undefined)?.id : beginMagicUse(state, pid, cardId)
    // 【トリガーカウンター】も通常の使用と同じ記録・誘発の対象（使用時の誘発は flash 扱い）
    recordMagicUse(state, pid, getCard(cardId), timing === "triggerCounter" || timing === "zeroCounter" || timing === "paidZeroCounter" ? "flash" : timing)
    // マジックミラー用の記録（解決中に書き換わっていれば＝使ったカード自身がマジックミラーなら上書きしない）
    const before = state.lastMagicCast
    state.keishoExcludedCardIds = []
    resolveMagic(state, pid, cardId, timing, undefined, paidCost, usedVia, hitCardId, true, ultimateInstanceId, undefined, paidWithSoulCore, fromHand, magicUseId, magicEntries)
    if (state.lastMagicCast === before) state.lastMagicCast = { pid, cardId, timing: timing === "triggerCounter" || timing === "zeroCounter" || timing === "paidZeroCounter" ? "flash" : timing }
    finishMagicUseOrDefer(state, magicUseId)
}

// 使ったマジックの効果に選択待ちが残っていれば、それを解決し終えてから続ける
export function runAfterMagicUse(ctx: ActionCtx, then: EffectAction | undefined, selfInstanceId?: string): void {
    const { state, owner } = ctx
    if (then === undefined) return
    const sid = ctx.self?.instanceId ?? selfInstanceId ?? null
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: sid, actorPid: owner, action: then }])
    } else if (!state.winner) {
        const resolvedSelf = ctx.self ?? (sid !== null ? (fieldInstanceAnyZone(state.players[owner], sid) ?? null) : null)
        ctx.resolve(then, { self: resolvedSelf })
    }
}

export const useMagicCardHandler: ActionHandler<"useMagicCard"> = (ctx, action) => {
    if (action.asBurst === true) {
        if (action.inUse === true) ctx.state.magicsInUse?.pop()
        resolveMagicBurstEffect(ctx.state, ctx.owner, action.cardId)
        runAfterMagicUse(ctx, action.then, action.thenSelfInstanceId)
        return
    }
    useMagicByEffect(ctx.state, ctx.owner, action.cardId, action.timing, action.paidCost, action.usedVia, action.inUse === true, action.hitCardId, action.ultimateInstanceId, action.fromHand === true, action.magicEntries, ctx.paidWithSoulCore === true)
    const repeatAction = action.repeatOptional === true && action.timing === "flash" ? { type: "repeatMagicFlashOptionalInternal" as const, cardId: action.cardId, timing: "flash" as const } : undefined
    const combinedThen = repeatAction !== undefined
        ? (action.then !== undefined ? { type: "sequence" as const, actions: [repeatAction, action.then] } : repeatAction)
        : action.then
    runAfterMagicUse(ctx, combinedThen, action.thenSelfInstanceId)
}

export const repeatMagicFlashOptionalInternalHandler: ActionHandler<"repeatMagicFlashOptionalInternal"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    const card = getCard(action.cardId)
    if (chosenOption !== undefined) {
        if (chosenOption === "発揮する") {
            log(state, `${card.name}：同じフラッシュ効果をもう一度発揮する。`)
            resolveMagic(state, owner, action.cardId, action.timing, undefined, false)
        }
        return
    }
    if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${card.name}：同じフラッシュ効果をもう1度だけ発揮しますか？`,
            [],
            true,
            action,
            ctx.self,
            "option",
            ["発揮する"],
        )
        return
    }
    log(state, `${card.name}：同じフラッシュ効果をもう一度発揮する。`)
    resolveMagic(state, owner, action.cardId, action.timing, undefined, false)
}
