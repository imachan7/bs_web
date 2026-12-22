// 効果文コンパイラ ⑤-動詞：破壊する（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// 「[対象]を破壊する。／破壊できる。」を読む。対象・数・期間は phrases の部品を呼んで読む。
// 出すアクションは開発用の弾（types.ts の DEV_SETS）の手書きデータの形そのまま：
// 破壊は side 省略＝相手、count は必須、「すべて」は all:true、陣営を書かない文は anySide:true、
// ネクサスは nexus:"only"（対象の部品がその欄を出す）。「破壊できる」に optional は付かない
// （開発用の弾の「破壊できる」6件中6件が optional 無し）。
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"

const RULES: VerbRule[] = [
    {
        id: "verb.destroy",
        source:
            "ACTION_VOCABULARY「破壊」（トラッシュへ。TIMING_CHART.md §1.5）。欄の形は開発用の弾の「1節だけのエントリ」41件の手書き：count 必須・side 省略＝相手・anySide・all・nexus・filter・countCounter",
        example: { cardId: "BS01-121", text: "BP4000以下のスピリット1体を破壊する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            // BP合計Nまで、相手のスピリット(/アルティメット)を好きなだけ破壊する（BS35-011 等）
            const bm = prefix.rest.match(/^BP合計(\d+)まで、相手のスピリット(\/アルティメット)?を好きなだけ破壊(?:する|できる)。$/)
            if (bm) {
                const action: EffectAction = { type: "destroy", count: "any", budget: { by: "bp", amount: Number(bm[1]) } }
                if (bm[2]) action.filter = { kinds: ["spirit", "ultimate"] }
                return { action }
            }
            const t = prefix.target
            if (!t) return null // 対象の書かれていない破壊（「すべてを破壊する」など）は開発用の弾に1節の実例が無い
            if (t.ref !== undefined) return null // 「その」の解決は lower の役目（ここでは action にできない）
            if (t.count === undefined) return null // destroy の count は必須
            const m = prefix.rest.replace(/^、/, "").match(/^破壊(?:する|できる)。$/)
            if (!m) return null
            const action: EffectAction = { type: "destroy", count: t.count }
            if (t.filter) action.filter = t.filter
            if (t.all) action.all = true
            if (t.anySide) action.anySide = true
            if (t.side) action.side = t.side
            if (t.nexus) action.nexus = t.nexus
            if (t.target === "self") action.target = "self"
            if (prefix.amount?.countCounter) action.countCounter = prefix.amount.countCounter
            return { action }
        },
    },
]

export const DESTROY_RULES: VerbRule[] = RULES

export const parseDestroy = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = RULES.map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}
