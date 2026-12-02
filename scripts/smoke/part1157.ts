// smoke パート1157（効果文コンパイラ ② 節と接続：clauses.ts の接続詞の表と、compileCard が
// 2文のカードで手書きと一致する例・読めない例。docs/design/EFFECT_COMPILER.md §6 単位E・M2）
//
// 期待値は効果文と開発用の弾（types.ts の DEV_SETS）の手書きデータの欄だけから書いている。
// 確認用の弾は読まない。接続の意味の正解は CONJUNCTION.md の早見表（EFFECT_SPEC_RULES §2.3）
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import type { Block, Link } from "../effect-compiler/types"
import { CLAUSE_RULES, MID_RULES, splitClauses } from "../effect-compiler/clauses"
import { compileCard, checkPacking, LINK_SOURCES } from "../effect-compiler/lower"
import { normalizeEffect } from "../effect-compiler/normalize"

function devCard(cardId: string) {
    for (const [set, cs] of loadCardsBySet()) {
        if (/^(BS0[1-9]|BS1[0-5]|SD0[1-6]|STARTER)$/.test(set)) {
            const c = cs.find((x) => x.cardId === cardId)
            if (c) return c
        }
    }
    throw new Error(`${cardId} が開発用の弾に無い`)
}

console.log("=== 前提: 規則が §4.5 の形（id・source・example）を持つ ===")
{
    for (const r of [...CLAUSE_RULES, ...MID_RULES]) {
        assert(r.id.startsWith("clause."), `${r.id} は部品.内容の形`)
        assert(r.source.length > 0, `${r.id} に出典がある`)
        assert(r.example.cardId.length > 0 && r.example.text.length > 0, `${r.id} に実在カードの例がある`)
    }
    for (const r of [...CLAUSE_RULES, ...MID_RULES]) {
        assert(devCard(r.example.cardId).effect.includes(r.example.text), `${r.id} の例の文は ${r.example.cardId} の効果文に載っている`)
    }
    // lower の組み立ての規則にも出典がある
    for (const id of ["lower.link.then", "lower.link.afterEffect", "lower.link.pay", "lower.link.ifResolved"]) {
        assert((LINK_SOURCES[id] ?? "").length > 0, `${id} に手書き集計の出典がある`)
    }
}

// 欄の並び順に依存せず比べる（手書きデータの欄の形と同じ値であることだけを見る）
function stable(v: unknown): string {
    if (v === null || typeof v !== "object") return JSON.stringify(v)
    if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`
}

function norm(effect: Record<string, unknown>): string {
    return stable(normalizeEffect(effect as never))
}

// カードの効果文から指定したブロックの本文を節に切り、指定した本文の節を返す
function clauseOf(cardId: string, pick: (b: Block) => boolean, text: string): { linkToPrev: Link } {
    const { splitBlocks } = require("../effect-compiler/blocks") as typeof import("../effect-compiler/blocks")
    const card = devCard(cardId)
    const b = splitBlocks(card.effect).blocks.find(pick)
    assert(b !== undefined, `${cardId} に指定した見出しのブロックがある`)
    const body = card.effect.slice(b!.body.start, b!.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    const split = splitClauses(body, b!.body)
    const c = split.clauses.find((x) => x.text === text)
    assert(c !== undefined, `${cardId} に本文 ${JSON.stringify(text)} の節がある（割れた形なら ${JSON.stringify(split.unparsed.map((u) => u.reason))}）`)
    return c!
}

console.log("=== 1. 文頭の接続詞・文中の区切り → linkToPrev（CONJUNCTION 早見表の全行） ===")
{
    type Row = { cardId: string; pick: (b: Block) => boolean; text: string; expected: Link }
    const ROWS: Row[] = [
        // --- 文頭の接続詞（CONJUNCTION 早見表の上から） ---
        { cardId: "BS14-100", pick: (b) => b.timing === "flash", text: "自分のスピリット1体を回復させる。", expected: "then" },
        { cardId: "BS10-097", pick: (b) => b.timing === "flash", text: "アタックしている自分の合体スピリットすべてをBP+3000する。", expected: "also" },
        { cardId: "BS12-053", pick: (b) => b.heading === "このブレイヴの召喚時", text: "自分はデッキから相手の手札と同じ枚数ドローする。", expected: "ifResolved" },
        { cardId: "BS15-083", pick: (b) => b.timing === "flash", text: "コスト3以下の相手のスピリット1体を破壊する。", expected: "afterEffect" },
        { cardId: "BS02-063", pick: (b) => b.heading === "自分のスタートステップ", text: "移動させたスピリット上のコアは持ち主のものとして扱い、新たにコアを置けず、取り除くこともできない。", expected: "also" },
        // --- 文中の区切り（前の節は連用形を終止形に作り直す） ---
        { cardId: "BS09-066", pick: (b) => b.heading === "自分のドローステップ", text: "ドローの枚数を+1枚する。", expected: "pay" },
        { cardId: "BS06-007", pick: (b) => b.heading === "このスピリットのアタック時" && b.levels?.[0] === 1, text: "そのカードが系統：「地竜」を持つスピリットカードのとき手札に加える。", expected: "also" },
        // 「Aすることで、さらに、B」の「さらに、」は区切りの直後なら読み飛ばす（BS15-007）
        { cardId: "BS15-007", pick: (b) => b.heading === "このスピリットの召喚時", text: "BP10000以上の相手のスピリット1体を破壊する。", expected: "pay" },
    ]
    for (const row of ROWS) {
        const c = clauseOf(row.cardId, row.pick, row.text)
        assert(c.linkToPrev === row.expected, `${row.cardId} の節 ${JSON.stringify(row.text)} の接続は ${row.expected}`)
    }
    // 区切りの前の節は終止形に作り直されている（動詞が読める形）
    const cost = clauseOf("BS09-066", (b) => b.heading === "自分のドローステップ", "ステップ開始時、自分の手札にあるネクサスカード1枚を破棄する。")
    assert(cost.linkToPrev === null, "BS09-066 の支払いの節の linkToPrev は null（ブロックの先頭）")
}

console.log("=== 2. 判断が割れる形は節にせず unparsed（同じ語が2通りに読める） ===")
{
    const { splitBlocks } = require("../effect-compiler/blocks") as typeof import("../effect-compiler/blocks")
    const splitOf = (cardId: string, pick: (b: Block) => boolean) => {
        const card = devCard(cardId)
        const b = splitBlocks(card.effect).blocks.find(pick)!
        const body = card.effect.slice(b.body.start, b.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
        return splitClauses(body, b.body)
    }
    // 「〜し、」が同じ文に2つ並ぶ（BS01-130「指定し、…残し、」）
    const r130 = splitOf("BS01-130", (b) => b.timing === "main")
    assert(r130.unparsed.length === 1 && r130.unparsed[0]!.reason.includes("区切りの語が2つ"), "BS01-130 は区切りの語が2つあるため節にできない")
    // 「さらに、」が条件の後に来る（BS14-059）。前の文への接続か文の中の修飾かが割れる
    const r059 = splitOf("BS14-059", (b) => b.heading === "このスピリットのアタック時")
    assert(r059.unparsed.length === 1 && r059.unparsed[0]!.reason.includes("文の途中"), "BS14-059 は「さらに、」の位置が割れるため節にできない")
}

console.log("=== 3. compileCard：2文のカードが手書きと一致する ===")
{
    // 「A。その後、B。」は sequence（BS14-100）
    const c100 = devCard("BS14-100")
    const r100 = compileCard({ cardId: "BS14-100", type: c100.type, effect: c100.effect })
    assert(r100.entries.length === 1 && r100.unparsed.length === 0, "BS14-100 は1エントリ・読めなかった所なし")
    assert(r100.entries[0]!.rules.includes("lower.link.then"), "BS14-100 の規則に lower.link.then がある")
    assert(norm(r100.entries[0]!.effect) === norm(c100.effects!.find((e) => (e as Record<string, unknown>).kind === "magic")! as Record<string, unknown>), "BS14-100 の sequence は手書きと一致")
    assert(checkPacking(c100.effect, r100) === null, "BS14-100 の敷き詰めが通る")

    // 「Aすることで、B。」は pay（BS10-105）
    const c105 = devCard("BS10-105")
    const r105 = compileCard({ cardId: "BS10-105", type: c105.type, effect: c105.effect })
    assert(r105.entries.length === 1 && r105.unparsed.length === 0, "BS10-105 は1エントリ・読めなかった所なし")
    assert(r105.entries[0]!.rules.includes("lower.link.pay"), "BS10-105 の規則に lower.link.pay がある")
    assert(norm(r105.entries[0]!.effect) === norm(c105.effects![0]! as Record<string, unknown>), "BS10-105 の pay は手書きと一致")
    assert(checkPacking(c105.effect, r105) === null, "BS10-105 の敷き詰めが通る")
}

console.log("=== 4. compileCard：読めないものは読めなかった所として残る ===")
{
    // 2文のうち2文目の動詞が読めなければブロック全体（部分的に読めた結果を出さない）。
    // フラッシュ側の1文は別ブロックなので読めたまま残る
    const c132 = devCard("BS01-132")
    const r132 = compileCard({ cardId: "BS01-132", type: c132.type, effect: c132.effect })
    assert(r132.entries.length === 1 && r132.entries[0]!.effect.kind === "magic", "BS01-132 はフラッシュ側の1エントリだけ読める")
    assert(r132.unparsed.some((u) => u.reason.includes("2文目の動詞が読めない")), "BS01-132 はメイン側が2文目の動詞が読めないで残る")
    assert(checkPacking(c132.effect, r132) === null, "BS01-132 の敷き詰めが通る")

    // 接続の書かれていない2文は、手書きが sequence（BS02-099）と別エントリ（BS11-077）に割れる
    const c099 = devCard("BS02-099")
    const r099 = compileCard({ cardId: "BS02-099", type: c099.type, effect: c099.effect })
    assert(r099.entries.length === 0 && r099.unparsed.some((u) => u.reason.includes("接続の書かれていない文")), "BS02-099 は接続の書かれていない文で残る")

    // 「〜することで」に「〜できる」が無いとき、手書きの optional が省略・false・true に割れる
    const c045 = devCard("BS13-045")
    const r045 = compileCard({ cardId: "BS13-045", type: c045.type, effect: c045.effect })
    assert(r045.entries.length === 0 && r045.unparsed.some((u) => u.reason.includes("optional")), "BS13-045 は optional の割れで残る")

    // 「さらに、」が条件の後に来るブロックは割れる（BS14-059）
    const c059 = devCard("BS14-059")
    const r059 = compileCard({ cardId: "BS14-059", type: c059.type, effect: c059.effect })
    assert(r059.entries.length === 0 && r059.unparsed.some((u) => u.reason.includes("文の途中")), "BS14-059 は「さらに、」の位置の割れで残る")
    assert(checkPacking(c059.effect, r059) === null, "BS14-059 の敷き詰めが通る")
}

console.log("すべてのチェックに合格しました 🎉（part1157）")
