// 効果文コンパイラ ⑤-動詞の前の読み（docs/design/EFFECT_COMPILER.md §4.3）
//
// 節の先頭を固定順（期間 → 条件 → 数 → 対象）で読む部品。どの動詞の規則でも同じ順で使い、
// 読めなかった語句は読まずに残す（残りがあれば動詞の規則が当たらないので、節全体が
// 「読めなかった」になる。推測しない）。「〜につき」の数は対象より前に来るため数を先に読む。
import type { ParseContext } from "../types"
import { parseDuration, type DurationPhrase } from "../phrases/duration"
import { parseCondition, type ConditionPhrase } from "../phrases/condition"
import { parseAmount, type AmountPhrase } from "../phrases/amount"
import { parseTarget, type TargetPhrase } from "../phrases/target"

export type Prefix = {
    duration: DurationPhrase
    condition: ConditionPhrase | null
    amount: AmountPhrase | null
    target: TargetPhrase | null
    rest: string
    rules: string[]
}

// 期間 → 条件 → 数 → 対象。どれかが読めなければ null でなく「読まなかった」ことにする
// （例外は期間：読めない期間の語が節の頭にあれば節全体を読めない。parseDuration の仕様）
export function readPrefix(clause: string, ctx: ParseContext): Prefix | null {
    const rules: string[] = []
    const dur = parseDuration(clause, ctx)
    if (!dur) return null
    rules.push(dur.rule)
    let rest = dur.rest

    const cond = parseCondition(rest, ctx)
    if (cond) {
        rules.push(cond.rule)
        rest = cond.rest
    }

    const amount = parseAmount(rest, ctx)
    if (amount) {
        rules.push(amount.rule)
        rest = amount.rest
    }

    const target = parseTarget(rest, ctx)
    if (target) {
        rules.push(target.rule)
        rest = target.rest
    }

    // 「スピリット1体を、相手の疲労状態のスピリット1体につきBP+1000する」のように
    // 「〜につき」が対象の後に来る形（BS01-137 など）のため、対象の後でもう一度数を試す
    let amountValue = amount?.value ?? null
    if (!amountValue) {
        const amount2 = parseAmount(rest.replace(/^、/, ""), ctx)
        if (amount2) {
            rules.push(amount2.rule)
            amountValue = amount2.value
            rest = amount2.rest
        } else {
            rest = rest.replace(/^、/, "")
        }
    }

    return { duration: dur.value, condition: cond?.value ?? null, amount: amountValue, target: target?.value ?? null, rest, rules }
}
