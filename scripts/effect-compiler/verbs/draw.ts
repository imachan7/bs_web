// 効果文コンパイラ ⑤-動詞：デッキからN枚ドローする（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// 手書きデータの形そのまま：{type:"draw", count:N}（count 必須）。「〜につき」は countCounter。
// 「ドローの枚数を+1枚する」はドローステップの加算だが、開発用の弾の手書き 2件中2件が
// draw count:1 として書かれているので、その形のまま出す。
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"

const RULES: VerbRule[] = [
    {
        id: "verb.drawDeck",
        source:
            "ACTION_VOCABULARY「ゾーン移動：ドロー」。欄の形は開発用の弾の「1節だけのエントリ」21件の手書き（count 必須・主語「自分は」は欄に現れない）",
        example: { cardId: "BS01-030", text: "自分はデッキから1枚ドローする。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const m = prefix.rest.replace(/^、/, "").match(/^(?:自分は)?デッキから(\d+)枚ドローする。$/)
            if (!m) return null
            const action: EffectAction = { type: "draw", count: Number(m[1]) }
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
    {
        id: "verb.drawStepPlus",
        source:
            "開発用の弾の「ドローの枚数を+1枚する」2件（BS04-052・BS05-014）の手書きがどちらも draw count:1（ドローステップの加算を draw で書く慣行）",
        example: { cardId: "BS05-014", text: "ドローの枚数を+1枚する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            const m = prefix.rest.match(/^ドローの枚数を\+1枚する。$/)
            if (!m) return null
            return { action: { type: "draw", count: 1 } }
        },
    },
]

export const DRAW_RULES: VerbRule[] = RULES

export const parseDraw = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = RULES.map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}
