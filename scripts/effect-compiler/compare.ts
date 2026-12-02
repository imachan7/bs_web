// 手書きの effects とコンパイル結果の突き合わせ（docs/design/EFFECT_COMPILER.md §5.1）。
// 正規化（normalize.ts）して完全一致するものどうしを対にする。順番は見ない
import type { BraveCondition, EffectDef } from "../../server/src/type"
import type { CompiledEntry } from "./types"
import { normalizeEffect } from "./normalize"

export type MatchedPair = { compiled: CompiledEntry; handwritten: EffectDef }

export type CompareResult = {
    matched: MatchedPair[] // 対になった（一致）
    compilerOnly: CompiledEntry[] // コンパイラ側だけに残った（食い違い）
    handwrittenOnly: EffectDef[] // 手書き側だけに残った
    // §5.1 の表：手書き側だけに残ったものは、そのカードに「読めなかった所」があれば未対応、
    // 無ければ食い違い
    handwrittenOnlyClass: "mismatch" | "unparsed"
}

// キーの順に依存しない文字列化（同じ内容なら同じ文字列になる）
function canonicalKey(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(canonicalKey).join(",")}]`
    if (value !== null && typeof value === "object") {
        const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1))
        return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalKey(v)}`).join(",")}}`
    }
    return JSON.stringify(value) ?? "null"
}

export function compareCard(
    compiled: CompiledEntry[],
    unparsedCount: number,
    handwritten: EffectDef[],
): CompareResult {
    const compiledKeys = compiled.map((c) => canonicalKey(normalizeEffect(c.effect)))
    const handwrittenKeys = handwritten.map((h) => canonicalKey(normalizeEffect(h)))

    // 多重集合として対にする（同じものが2つあれば2対）
    const remaining = new Map<number, number>() // handwrittenKeys の添字 → 残っている個数
    for (let i = 0; i < handwrittenKeys.length; i++) remaining.set(i, (remaining.get(i) ?? 0) + 1)

    const matched: MatchedPair[] = []
    const compilerOnly: CompiledEntry[] = []
    for (let ci = 0; ci < compiled.length; ci++) {
        let paired = false
        for (let hi = 0; hi < handwrittenKeys.length; hi++) {
            if (compiledKeys[ci] === handwrittenKeys[hi] && (remaining.get(hi) ?? 0) > 0) {
                remaining.set(hi, (remaining.get(hi) ?? 0) - 1)
                matched.push({ compiled: compiled[ci]!, handwritten: handwritten[hi]! })
                paired = true
                break
            }
        }
        if (!paired) compilerOnly.push(compiled[ci]!)
    }
    const handwrittenOnly = [...remaining.entries()].filter(([, n]) => n > 0).map(([i]) => handwritten[i]!)

    // 手書き側の残りが0件なら、読めなかった所があっても食い違いは無い（§5.1 の表の「残り方」は
    // 残っているものについての分類。残り0件で mismatch を返すと、全エントリ一致のカードの
    // 読めた割合が 0% になってしまう）
    const hasLeftover = handwrittenOnly.length > 0
    return {
        matched,
        compilerOnly,
        handwrittenOnly,
        handwrittenOnlyClass: hasLeftover && unparsedCount === 0 ? "mismatch" : "unparsed",
    }
}

// 合体条件の行（blocks.ts の parseBraveConditionLine が出した形）と手書きの braveCondition 欄を
// 比べる（単位K。types.ts を変えられないため CompileResult の外で照合する）。
// 手書きは1要素の配列（[{minCost:4}]）と要素そのもの（{minCost:4}）が混ざるため、1要素の
// 配列は要素と等しいものとして比べる（BraveConditionTerm[] は OR 条件で要素1つの配列は
// 要素と同義。docs/design/BRAVE.md §2.2）
export function braveConditionMatches(parsed: BraveCondition, handwritten: BraveCondition | undefined): boolean {
    if (handwritten === undefined) return false
    const unwrap = (c: BraveCondition): unknown => (Array.isArray(c) && c.length === 1 ? c[0] : c)
    return canonicalKey(unwrap(parsed)) === canonicalKey(unwrap(handwritten))
}
