// 戻すの問い合わせ：「手札に戻らない」を1か所に集める（EFFECT_GATE.md §4 の 5f）
//
// 判定本体は shared/rules/bounceGate.ts（クライアントの pay 成立判定と共用。#1529）。
// ここは解決中の効果の記録（currentEffectSource）を渡す薄い包みと、場に残る処理（副作用）だけ
import { isImajinBrave } from "../../../shared/rules"
import { bounceDenial as sharedBounceDenial, type BounceTo } from "../../../shared/rules/bounceGate"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import { trashUnderCards } from "./zones/underCards"
import type { CardInstance, GameState, PlayerId } from "../type"
import { currentLevel, getCard, log } from "./GameState"

export type { BounceTo }
export { bounceRedirectToDeckBottom } from "../../../shared/rules/bounceGate"

// asEffect：払えるかの判定（pay の CHECKERS）は効果の外で呼ばれるので、「効果による戻し」として聞く
export function bounceDenial(state: GameState, ownerPid: PlayerId, target: CardInstance, to: BounceTo, asEffect = false): string | null {
    return sharedBounceDenial(state, ownerPid, target, to, asEffect, state.currentEffectSource)
}

// kind:"reviveOnDestroy".alsoOnReturn（BS19-X02）：相手の効果で手札・デッキに戻るときも、
// 破壊のときと同じコスト（cost.discardUnderOne のみ対応）で revived の状態で場に残る。
// optional（「〜できる」）の問い直しは出さず、コストを払えるなら自動で残る。
// 破壊側の reviveConfirm の確認経路は破壊待機の列にぶら下がる造りなので、戻し待機のこちらには流用できない（簡略化）
export function reviveOnReturnStay(state: GameState, ownerPid: PlayerId, target: CardInstance): boolean {
    const level = currentLevel(target).level
    for (const effect of getCard(target.cardId).effects) {
        if (effect.kind !== "reviveOnDestroy" || effect.alsoOnReturn !== true || effect.scope !== "self") continue
        if (!entryActive(state, ownerPid, target, effect, level)) continue
        // cost が無い形（PX13 共通）は無償で残る。discardUnderOne 以外のコスト形は戻しでは払えないので不発
        if (effect.cost !== undefined && effect.cost.discardUnderOne !== true) continue
        if (effect.cost?.discardUnderOne === true && (target.underCards?.length ?? 0) < 1) continue
        noteCoverage(effect, "reviveOnDestroy")
        if (effect.cost?.discardUnderOne === true) trashUnderCards(state, ownerPid, target, 1)
        if ("rested" in effect.revived) target.isRested = isImajinBrave(target.cardId) ? false : effect.revived.rested
        const stayed = "rested" in effect.revived ? (effect.revived.rested ? "疲労" : "回復") + "状態でフィールドに残った" : "フィールドに残った"
        log(state, `${state.players[ownerPid].name}の${getCard(target.cardId).name}は、手札/デッキに戻る代わりに${stayed}。`)
        return true
    }
    return false
}
