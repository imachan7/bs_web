// 効果文コンパイラ ⑤-動詞：BP+N／BP-N する（docs/design/EFFECT_COMPILER.md §6 単位F・M1）
//
// 「[期間][対象]をBP+Nする。」を timedEffect として読む。手書きデータの形そのまま：
// content [{type:"bp", amount:N}]、対象は target:"self"／side（anySide は side:"both"）／all・filter、
// count は書かない（開発用の弾の BP 付与 24件中24件が count 無し）。
// 期間の語が書かれていない BP 付与はここでは決めず null（『アタック時』などはバトルの間だが、
// 見出しを見ないここでは決められない。TIMED_EFFECTS §4・#489。決めるのは lower）。
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import type { VerbRule } from "./index"
import { readPrefix } from "./prefix"

const RULES: VerbRule[] = [
    {
        id: "verb.bp",
        source:
            "TIMED_EFFECTS §4（期間つき効果）。BP 付与は手書きデータの timedEffect content {type:\"bp\"}。欄の形は開発用の弾の「1節だけのエントリ」24件の手書き（count 無し・anySide→side:\"both\"・target:\"self\"）",
        example: { cardId: "BS01-133", text: "このターンの間、スピリット1体をBP+2000する。" },
        match(clause, ctx) {
            const prefix = readPrefix(clause, ctx)
            if (!prefix) return null
            if ("kind" in prefix.duration) return null // 期間の語が無ければ lower が見出しで決める
            const t = prefix.target
            if (!t) return null
            if (t.ref !== undefined) return null
            const m = prefix.rest.replace(/^、/, "").match(/^BP\+(\d+)する。$/)
            if (!m) return null
            const amount = Number(m[1])
            const bp = prefix.amount?.countCounter ? { type: "bp" as const, amount, amountCounter: prefix.amount.countCounter } : { type: "bp" as const, amount }
            const action: EffectAction = { type: "timedEffect", content: [bp], duration: prefix.duration.duration }
            if (t.target === "self") action.target = "self"
            else if (t.anySide) action.side = "both"
            else if (t.side) action.side = t.side
            if (t.all) action.all = true
            if (t.filter) action.filter = t.filter
            return { action }
        },
    },
]

export const BP_RULES: VerbRule[] = RULES

export const parseBp = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const hits = RULES.map((r) => ({ r, m: r.match(clause, ctx) })).filter((h) => h.m !== null)
    if (hits.length !== 1) return null
    return { value: hits[0]!.m!.action, rest: "", consumed: clause.length, rule: hits[0]!.r.id }
}
