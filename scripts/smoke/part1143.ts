// smoke パート1143（効果文コンパイラ ④ 組み立て M0：compileCard の敷き詰めとキーワード1つの例。
// docs/design/EFFECT_COMPILER.md §5.2・§6 単位H）
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import { DEV_SETS } from "../effect-compiler/types"
import { checkPacking, compileCard } from "../effect-compiler/lower"
import { KEYWORD_RULES } from "../effect-compiler/keywords"

console.log("=== 前提: キーワードの規則が §4.5 の形（id・source・example）を持つ ===")
{
    for (const rule of KEYWORD_RULES) {
        assert(rule.id.startsWith("keyword."), `${rule.id} は部品.内容の形`)
        assert(rule.source.includes("手書き"), `${rule.id} に出典（手書きデータの件数）がある`)
        assert(rule.example.cardId.length > 0 && rule.example.text.length > 0, `${rule.id} に実在カードの例がある`)
    }
}

console.log("=== 1. 敷き詰め: 開発用の弾の全カードで、全文字がちょうど1回覆われる ===")
{
    let checked = 0
    for (const [set, cards] of loadCardsBySet()) {
        if (!DEV_SETS.test(set)) continue
        for (const card of cards) {
            if (card.effect.trim() === "") continue
            const result = compileCard({ cardId: card.cardId, type: card.type, effect: card.effect })
            const problem = checkPacking(card.effect, result)
            assert(problem === null, `${card.cardId}: ${problem ?? "敷き詰めが崩れている"}`)
            checked++
        }
    }
    assert(checked > 1000, `開発用の弾の効果文のあるカード ${checked}枚を検査した`)
}

console.log("=== 2. キーワード1つ: BS03-076（粉砕）はキーワードのエントリ1件だけになる ===")
{
    // 期待値は効果文「Lv1･Lv2･Lv3【粉砕】『このスピリットのアタック時』＋定型の説明文」から書く
    const card = [...loadCardsBySet().values()].flat().find((c) => c.cardId === "BS03-076")!
    const result = compileCard({ cardId: card.cardId, type: card.type, effect: card.effect })
    assert(result.entries.length === 1 && result.unparsed.length === 0 && result.ignored.length === 0, "粉砕のブロックが余さず1エントリになる")
    const entry = result.entries[0]!
    const effect = entry.effect as unknown as { kind: string; keyword: string; levels: number[] }
    assert(
        effect.kind === "keyword" && effect.keyword === "funsai" && JSON.stringify(effect.levels) === "[1,2,3]",
        "エントリは {kind:\"keyword\", keyword:\"funsai\", levels:[1,2,3]}",
    )
    assert(JSON.stringify(entry.rules) === '["keyword.funsai"]', "使った規則は keyword.funsai")
    assert(entry.spans.length === 1 && entry.spans[0]!.start === 0 && entry.spans[0]!.end === card.effect.length, "根拠のスパンは効果文全体")
}

console.log("=== 3. 規則の無いキーワードと本文は、読めなかった所として残る ===")
{
    // 【聖命】は手書きが keyword と誘発の2件を持つため、M0 の規則対象外（keywords.ts の注記）
    const seimei = [...loadCardsBySet().values()].flat().find((c) => c.cardId === "BS07-040")!
    const r1 = compileCard({ cardId: seimei.cardId, type: seimei.type, effect: seimei.effect })
    assert(r1.entries.length === 0 && r1.unparsed.length === 1 && r1.unparsed[0]!.reason.includes("聖命"), "【聖命】は unparsed（規則なし）")

    // キーワードの無いブロックは全体が unparsed（理由「規則なし」）
    const plain = [...loadCardsBySet().values()].flat().find((c) => c.cardId === "SD11-003")!
    const r2 = compileCard({ cardId: plain.cardId, type: plain.type, effect: plain.effect })
    assert(r2.entries.length === 0 && r2.unparsed.every((u) => u.reason.includes("規則なし") || u.reason.includes("連鎖")), "キーワード以外のブロックは規則なしで unparsed")
}

console.log("すべてのチェックに合格しました 🎉（part1143）")
