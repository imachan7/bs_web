// 戻すの問い合わせ：「手札に戻らない」を1か所に集める（EFFECT_GATE.md §4 の 5f）
//
// 判定本体は shared/rules/bounceGate.ts（クライアントの pay 成立判定と共用。#1529）。
// ここは解決中の効果の記録（currentEffectSource）を渡す薄い包みと、場に残る処理（副作用）だけ
import { restedByKind } from "../../../shared/rules/braveKind"
import { bounceDenial as sharedBounceDenial, type BounceTo } from "../../../shared/rules/bounceGate"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import { trashUnderCards } from "./zones/underCards"
import type { CardInstance, GameState, PlayerId } from "../type"
import { currentLevel, getCard, log } from "./GameState"
import { resolveAction } from "./EffectModules"

export type { BounceTo }
export { bounceRedirectToDeckBottom } from "../../../shared/rules/bounceGate"

// asEffect：払えるかの判定（pay の CHECKERS）は効果の外で呼ばれるので、「効果による戻し」として聞く
export function bounceDenial(state: GameState, ownerPid: PlayerId, target: CardInstance, to: BounceTo, asEffect = false): string | null {
    return sharedBounceDenial(state, ownerPid, target, to, asEffect, state.currentEffectSource)
}

// kind:"reviveOnDestroy".alsoOnReturn（PX13-01〜05）：相手の効果で手札・デッキに戻るとき、
// 無償・強制（optional でない）のものは markBounce で即座に場に残す。
// optional:true のもの（BS19-X02・BS41-030）はいったん戻る待機に入れ、flushBounces の先頭で bounceStayChoice.ts が持ち主に確認する
export function reviveOnReturnStay(state: GameState, ownerPid: PlayerId, target: CardInstance): boolean {
    const level = currentLevel(target).level
    for (const effect of getCard(target.cardId).effects) {
        if (effect.kind !== "reviveOnDestroy" || effect.alsoOnReturn !== true || effect.optional === true || effect.scope !== "self") continue
        if (!entryActive(state, ownerPid, target, effect, level)) continue
        // cost が無い形（PX13 共通）は無償で残る。discardUnderOne 以外のコスト形は戻しでは払えないので不発
        if (effect.cost !== undefined && effect.cost.discardUnderOne !== true) continue
        if (effect.cost?.discardUnderOne === true && (target.underCards?.length ?? 0) < 1) continue
        noteCoverage(effect, "reviveOnDestroy")
        if (effect.cost?.discardUnderOne === true) trashUnderCards(state, ownerPid, target, 1)
        if ("rested" in effect.revived) target.isRested = restedByKind(target.cardId, effect.revived.rested)
        const stayed = "rested" in effect.revived ? (effect.revived.rested ? "疲労" : "回復") + "状態でフィールドに残った" : "フィールドに残った"
        log(state, `${state.players[ownerPid].name}の${getCard(target.cardId).name}は、手札/デッキに戻る代わりに${stayed}。`)
        // BS41-RV009-3：破壊のときと同じく、残った直後に then を解決する
        if (effect.then) resolveAction(state, ownerPid, target, effect.then)
        return true
    }
    return false
}
