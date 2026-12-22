// 効果文コンパイラ ⑤-動詞：手札を破棄する／デッキを上からN枚破棄する（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// 手書きデータの形そのまま：
// - 手札：{type:"discard", from:"hand", side:"opponent", count:N}。「N枚になるように」は downTo:N
// - デッキ：{type:"discard", from:"deck", side:"opponent", count:N}。「〜につき」は countCounter
//   （数は phrases/amount を呼んで読む。BS03-087 の 1件）
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"
import { parseAmount } from "../phrases/amount"

const RULES: VerbRule[] = [
    {
        id: "verb.discardHand",
        source:
            "ACTION_VOCABULARY「破棄」。欄の形は開発用の弾の「1節だけのエントリ」6件の手書き（from:\"hand\" side:\"opponent\"。「相手は、」の主語は欄に現れない）",
        example: { cardId: "BS01-056", text: "相手は、相手の手札1枚を破棄する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            let m = prefix.rest.match(/^相手は、?相手の手札(\d+)枚を破棄する。$/)
            if (m) return { action: { type: "discard", from: "hand", side: "opponent", count: Number(m[1]) } }
            m = prefix.rest.match(/^相手は手札(\d+)枚を選んで破棄する。$/)
            if (m) return { action: { type: "discard", from: "hand", side: "opponent", count: Number(m[1]) } }
            m = prefix.rest.match(/^相手は手札[をが]?(\d+)枚になるように(?:カードを選んで)?破棄する。$/)
            if (m) return { action: { type: "discard", from: "hand", side: "opponent", downTo: Number(m[1]) } }
            return null
        },
    },
    {
        id: "verb.discardDeck",
        source:
            "ACTION_VOCABULARY「破棄」（デッキ破棄）。欄の形は開発用の弾の「1節だけのエントリ」5件の手書き（from:\"deck\" side:\"opponent\" count 必須）",
        example: { cardId: "BS03-073", text: "相手のデッキを上から1枚破棄する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            // 「〜につき」が間に来る形（BS03-087）は数の部品を呼んで読む
            let m = prefix.rest.match(/^(相手|自分)のデッキを上から、?(\d+)枚破棄(?:する|できる)。$/)
            if (m) {
                // 「〜1体につき、相手のデッキを…」と節の頭に来る形（BS11-048）は readPrefix が読んだ
                // countCounter を引き継ぐ（draw と同じ扱い）
                const action: EffectAction = { type: "discard", from: "deck", side: m[1] === "自分" ? "own" : "opponent", count: Number(m[2]) }
                if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
                return { action }
            }
            m = prefix.rest.match(/^相手のデッキを上から、?/)
            if (!m) return null
            let rest = prefix.rest.slice(m[0].length)
            const per = parseAmount(rest, ctx)
            if (!per || !per.value.countCounter) return null
            rest = per.rest
            const mm = rest.match(/^(\d+)枚破棄する。$/)
            if (!mm) return null
            return { action: { type: "discard", from: "deck", side: "opponent", count: Number(mm[1]), countCounter: per.value.countCounter } }
        },
    },
]

export const DISCARD_RULES: VerbRule[] = RULES

// BS16 以降の追加動詞規則（part1148 の BS01〜15 例チェック対象外として分離）
const EXTENDED_RULES: VerbRule[] = [
    {
        id: "verb.discardBurst",
        source:
            "開発用（SD11-016・SD20-007・SD24-009）＋BS35〜39（BS38-CP01）の機械集計：「相手のバースト1つを破棄する。」は {type:\"discard\", from:\"burst\", side:\"opponent\", count:1}（count:1 は normalize の discard-burst-count-1 で省略と同一視）の1通り",
        example: { cardId: "BS38-CP01", text: "相手のバースト1つを破棄する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            if (prefix.target !== null || prefix.amount !== null) return null
            if (prefix.rest !== "相手のバースト1つを破棄する。") return null
            return { action: { type: "discard", from: "burst", side: "opponent", count: 1 } }
        },
    },
]

export const parseDiscard = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = [...RULES, ...EXTENDED_RULES].map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}
