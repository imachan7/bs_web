// 戻すの問い合わせ：「手札に戻らない」を1か所に集める（EFFECT_GATE.md §4 の 5f）
//
// 判定本体は shared/rules/bounceGate.ts（クライアントの pay 成立判定と共用。#1529）。
// ここは解決中の効果の記録（currentEffectSource）を渡す薄い包みと、場に残る処理（副作用）だけ
import { restedByKind } from "../../../shared/rules/braveKind"
import { bounceDenial as sharedBounceDenial, type BounceTo } from "../../../shared/rules/bounceGate"
import type { Pierce } from "../../../shared/rules/pierce"
import { effectSources, lentSpiritsOf, matchesTarget, selfHostOf, selfHostsOf } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import { trashUnderCards } from "./zones/underCards"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import { currentLevel, getCard, log } from "./GameState"
import { resolveAction } from "./EffectModules"
import { markReviveLimitUsed, reviveLimitBlocked } from "./reviveCostHelpers"

export type { BounceTo }
export { bounceRedirectToDeckBottom } from "../../../shared/rules/bounceGate"

// asEffect：払えるかの判定（pay の CHECKERS）は効果の外で呼ばれるので、「効果による戻し」として聞く
export function bounceDenial(state: GameState, ownerPid: PlayerId, target: CardInstance, to: BounceTo, asEffect = false, pierce?: Pierce): string | null {
    return sharedBounceDenial(state, ownerPid, target, to, asEffect, state.currentEffectSource, pierce)
}

type ReviveEffect = Extract<EffectDef, { kind: "reviveOnDestroy" }>

// alsoOnReturn の値が行き先を含むか（leave＝手札・手元・デッキ・除外、handOrDeck＝手札・デッキだけ、hand＝手札だけ。Q17032・Q12447）
export function alsoOnReturnCovers(effect: Pick<ReviveEffect, "alsoOnReturn">, to: string): boolean {
    if (effect.alsoOnReturn === undefined || to === "burst") return false
    if (effect.alsoOnReturn === "leave") return true
    if (effect.alsoOnReturn === "hand") return to === "hand"
    return to === "hand" || to === "deckTop" || to === "deckBottom"
}

// kind:"reviveOnDestroy".alsoOnReturn：相手の効果で戻るとき、無償・強制（optional でない）のものは
// markBounce で即座に場に残す（PX13-01〜05・BS41-RV009・BS47-057）。
// 行き先は alsoOnReturn の値で決まる（leave＝手札・手元・デッキ、handOrDeck＝手札・デッキ。Q17032）。
// optional:true のもの（BS19-X02・BS41-030）はいったん戻る待機に入れ、flushBounces の先頭で bounceStayChoice.ts が持ち主に確認する
// 非任意の「残る」がいま適用できるか（適用はしない）。誘発の列に項目を出すかの判定に使う（F3435-32・#2607②）
export function findReviveOnReturnStay(state: GameState, ownerPid: PlayerId, target: CardInstance, to: string, suppressSelf = false): { source: CardInstance; effect: ReviveEffect } | null {
    const candidates: { source: CardInstance; effect: ReviveEffect }[] = []
    if (!suppressSelf) {
        for (const src of [target, ...lentSpiritsOf(state.players[ownerPid], target)]) {
            for (const effect of getCard(src.cardId).effects) {
                if (effect.kind === "reviveOnDestroy" && effect.scope === "self") candidates.push({ source: src, effect })
            }
        }
    }
    for (const source of effectSources(state, ownerPid)) {
        if (suppressSelf && (source.instanceId === target.instanceId || selfHostsOf(state.players[ownerPid], source).some((h) => h.instanceId === target.instanceId))) continue
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind === "reviveOnDestroy" && (effect.scope === "ownAll" || (effect.scope === "chosenInstance" && source.lentChoiceInstanceId === target.instanceId))) candidates.push({ source, effect })
        }
    }
    for (const { source, effect } of candidates) {
        if ("toHand" in effect.revived || "toTegamoto" in effect.revived || "toTrash" in effect.revived) continue
        if (effect.optional === true || !alsoOnReturnCovers(effect, to)) continue
        if (!entryActive(state, ownerPid, source, effect, currentLevel(source).level)) continue
        if (reviveLimitBlocked(state, ownerPid, effect, source)) continue
        const isIncludedSelf = effect.includeSelf === true && source.instanceId === target.instanceId
        if (effect.scope === "ownAll" && !isIncludedSelf && !matchesTarget(state, ownerPid, target, effect.filter, source.instanceId)) continue
        // cost が無い形（PX13 共通）は無償で残る。discardUnderOne 以外のコスト形は戻しでは払えないので不発
        if (effect.cost !== undefined && effect.cost.discardUnderOne !== true) continue
        if (effect.cost?.discardUnderOne === true && (target.underCards?.length ?? 0) < 1) continue
        return { source, effect }
    }
    return null
}

export function reviveOnReturnStay(state: GameState, ownerPid: PlayerId, target: CardInstance, to: string, suppressSelf = false): boolean {
    const found = findReviveOnReturnStay(state, ownerPid, target, to, suppressSelf)
    if (found === null) return false
    const { source, effect } = found
    noteCoverage(effect, "reviveOnDestroy")
    markReviveLimitUsed(state, ownerPid, effect, source)
    if (effect.cost?.discardUnderOne === true) trashUnderCards(state, ownerPid, target, 1)
    if ("rested" in effect.revived) target.isRested = restedByKind(target.cardId, effect.revived.rested)
    const stayed = "rested" in effect.revived ? (effect.revived.rested ? "疲労" : "回復") + "状態でフィールドに残った" : "フィールドに残った"
    const dest = to === "tegamoto" ? "手元に置かれる" : "手札/デッキに戻る"
    log(state, `${state.players[ownerPid].name}の${getCard(target.cardId).name}は、${dest}代わりに${stayed}。`)
    // BS41-RV009-3：破壊のときと同じく、残った直後に then を解決する
    if (effect.then) resolveAction(state, ownerPid, selfHostOf(state.players[ownerPid], source), effect.then, undefined, undefined, undefined, undefined, undefined, source.cardId, undefined, undefined, source.instanceId)
    return true
}

// kind:"reviveOnDestroy".alsoOnReturn + revived.toHand／toTegamoto／toTrash（BSC33-CP01・BS49-007・BS51-063）：相手の効果でフィールドを離れるとき、行き先を手札／手元／トラッシュへ振り替える。
// immuneToOpponentEffect は「離れるときの効果は発揮されない」でも止まらない（Q7763）
export function reviveOnReturnRedirect(
    state: GameState,
    ownerPid: PlayerId,
    target: CardInstance,
    to: string,
    suppressSelf = false,
): { dest: "hand" | "tegamoto" | "trash"; then?: { pid: PlayerId; sourceInstanceId: string; sourceCardId: string; effectId: string; action: NonNullable<ReviveEffect["then"]> } } | null {
    const candidates: { source: CardInstance; effect: ReviveEffect }[] = []
    for (const src of [target, ...lentSpiritsOf(state.players[ownerPid], target)]) {
        for (const effect of getCard(src.cardId).effects) {
            if (effect.kind === "reviveOnDestroy" && effect.scope === "self" && (!suppressSelf || effect.immuneToOpponentEffect === true)) candidates.push({ source: src, effect })
        }
    }
    for (const source of effectSources(state, ownerPid)) {
        if (suppressSelf && (source.instanceId === target.instanceId || selfHostsOf(state.players[ownerPid], source).some((h) => h.instanceId === target.instanceId))) continue
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind === "reviveOnDestroy" && (effect.scope === "ownAll" || (effect.scope === "chosenInstance" && source.lentChoiceInstanceId === target.instanceId))) candidates.push({ source, effect })
        }
    }
    for (const { source, effect } of candidates) {
        const dest =
            "toHand" in effect.revived && effect.revived.toHand === true
                ? "hand"
                : "toTegamoto" in effect.revived && effect.revived.toTegamoto === true
                  ? "tegamoto"
                  : "toTrash" in effect.revived && effect.revived.toTrash === true
                    ? "trash"
                    : null
        if (dest === null) continue
        if (effect.optional === true || !alsoOnReturnCovers(effect, to)) continue
        if (!entryActive(state, ownerPid, source, effect, currentLevel(source).level)) continue
        const isIncludedSelf = effect.includeSelf === true && source.instanceId === target.instanceId
        if (effect.scope === "ownAll" && !isIncludedSelf && !matchesTarget(state, ownerPid, target, effect.filter, source.instanceId)) continue
        if (effect.cost !== undefined) continue
        noteCoverage(effect, "reviveOnDestroy")
        if (to !== dest) {
            const label = dest === "hand" ? "手札に戻る" : dest === "tegamoto" ? "手元に置かれる" : "トラッシュに置かれる"
            log(state, `${state.players[ownerPid].name}の${getCard(target.cardId).name}は、${getCard(source.cardId).name}の効果で${label}。`)
        }
        return {
            dest,
            ...(effect.then !== undefined
                ? { then: { pid: ownerPid, sourceInstanceId: source.instanceId, sourceCardId: source.cardId, effectId: effect.id, action: effect.then } }
                : {}),
        }
    }
    return null
}
