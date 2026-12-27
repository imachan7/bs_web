// 【オンステージ】/【フレンド】の「コストを支払わずに」を有償の支払いに変更するかの確認
// （globalConstraint "keywordSummonPayRewrite"。BSC33-052-1、F47-43）。
// 聞くのは召喚するカードを選ぶ前（#2156 回答）。変更すれば有償召喚として扱い、
// 「コストを支払わずに召喚できない」制約下でも候補が出る。変更しなければ無償のまま。
// 非対話（AI・テスト）は変更しない（任意の支払いなので払わない側が既定。#2125 設計の読み）。
// 待つ間、召喚するカードは元の置き場（手札/手元/公開ゾーン）に残るので、
// 待ちが捨てられても（ステップ終了・勝敗決着）カードは消えず、召喚だけが起きない。
import type { CardInstance, EffectAction, EffectPay, GameState, Keyword, MoveCardsAction, PlayerId } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { keywordSummonPayRewrite, keywordSummonPayRewriteKeyword } from "../../../../shared/rules/keywordSummonPayRewrite"
import { getCard, log } from "../GameState"
import { requestChoice } from "../EffectModules"

const PAY_REWRITE_NO = "コストを支払わずに召喚する"

const KEYWORD_LABEL: Partial<Record<Keyword, string>> = {
    onstage: "【オンステージ】",
    friend: "【フレンド】",
    shinka: "【進化】",
    choshinka: "【超進化】",
}

function payLabel(pay: Exclude<EffectPay, "free">): string {
    if (typeof pay === "object" && "fixed" in pay) return `${pay.fixed}コスト`
    if (typeof pay === "object" && "as" in pay) return `${pay.as}コスト`
    return "コスト"
}

// 書き換えを聞くべき場面なら確認を出して true（呼び出し側は解決を止める）。
// rewritten＝変更した場合の召喚（支払い差し替え済み）、original＝変更しなかった場合の召喚。
// 呼び出し側が「変更側で召喚できる候補が1枚以上ある（＝払える）」ことを確かめてから呼ぶ
export function askKeywordSummonPayRewrite(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    keyword: Keyword,
    rewritten: EffectAction,
    original: EffectAction,
): boolean {
    if (!state.interactiveTargets) return false
    const found = keywordSummonPayRewrite(state, owner, keyword)
    if (found === null) return false
    const label = KEYWORD_LABEL[keyword] ?? `【${keyword}】`
    requestChoice(
        state,
        owner,
        `${getCard(found.source.cardId).name}：${label}に書かれた「コストを支払わずに」を「${payLabel(found.pay)}支払って」に変更しますか？`,
        [],
        false,
        { type: "keywordSummonPayRewriteChoice", rewritten, original },
        self,
        "option",
        [`${payLabel(found.pay)}支払って召喚する`, PAY_REWRITE_NO],
    )
    return true
}

// 手札からの【進化】/【超進化】無償召喚を書き換える対象なら { key, rewritten } を返す（CB07-048）
export function shinkaPayRewrite(
    state: GameState,
    owner: PlayerId,
    action: MoveCardsAction,
): { key: "shinka" | "choshinka"; rewritten: MoveCardsAction } | null {
    if (action.dest !== "summon" || action.pay !== "free") return null
    const key = keywordSummonPayRewriteKeyword(action.summonedBy)
    if (key !== "shinka" && key !== "choshinka") return null
    const rw = keywordSummonPayRewrite(state, owner, key)
    if (rw === null) return null
    return { key, rewritten: { ...action, pay: rw.pay, keywordPayRewriteDecided: true as const } as MoveCardsAction }
}

const keywordSummonPayRewriteChoiceHandler: ActionHandler<"keywordSummonPayRewriteChoice"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    if (chosenOption !== undefined && chosenOption !== PAY_REWRITE_NO) {
        log(state, `${state.players[owner].name}は「コストを支払わずに」を変更して支払って召喚することにした。`)
        ctx.resolve(action.rewritten)
        return
    }
    ctx.resolve(action.original)
}

const handlers = { keywordSummonPayRewriteChoice: keywordSummonPayRewriteChoiceHandler } satisfies Partial<ActionRegistry>

export default handlers
