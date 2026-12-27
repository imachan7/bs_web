// 概念: kind:"summonCostAllFor"（F47-33。BSC32-007-2）：発生源が場にありレベル有効の間、
// 持ち主の手札にある cardName（完全一致）のカードを召喚するとき、任意で pay コストで
// 召喚コストすべて（軽減・余分コスト込み）を支払える。
// 選べる支払い額の列挙と、選んだ額が実際に払う額になる計算はここ1か所に置き、
// 通常召喚の判定・画面（handUsageOptions／支払いシート）・AI・カード自身の効果による
// 召喚（summonEffectTakeover）がすべてここを読む。
import type { CardData, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { noteCoverage } from "../coverage"

export type SummonCostAllOption = {
    pay: number // この額で召喚コストすべてを支払う
    sourceCardId: string // 発生源のカード（発火の記録に使う）
    effectId: string
}

// 手札の cardData を召喚するときに選べる「pay コストで召喚コストすべてを支払う」の一覧。
// 同じ額は1つにまとめる（発生源が複数あっても支払いは同じ）
export function summonCostAllOptions(board: Board, pid: PlayerId, cardData: CardData): SummonCostAllOption[] {
    const out: SummonCostAllOption[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonCostAllFor") continue
            if (effect.cardName !== cardData.name) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (out.some((o) => o.pay === effect.pay)) continue
            out.push({ pay: effect.pay, sourceCardId: source.cardId, effectId: effect.id })
        }
    }
    return out
}

// 選んだ pay で召喚コストすべてを支払えるなら、実際に払う額（＝pay そのもの。余分コストは
// 上乗せしない）。選べない額なら null（判定側はこれで弾く）
export function summonCostAllPayment(board: Board, pid: PlayerId, cardData: CardData, pay: number): number | null {
    return summonCostAllOptions(board, pid, cardData).some((o) => o.pay === pay) ? pay : null
}

// 選んだ pay の発生源エントリを発火として記録する（通常召喚の入口から呼ぶ）
export function noteSummonCostAllCoverage(board: Board, pid: PlayerId, cardData: CardData, pay: number | undefined): void {
    if (pay === undefined) return
    const opt = summonCostAllOptions(board, pid, cardData).find((o) => o.pay === pay)
    if (opt) noteCoverage(card(opt.sourceCardId).effects.find((e) => e.id === opt.effectId), "summonCostAllFor")
}
