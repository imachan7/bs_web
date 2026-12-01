// smoke パート1140（効果文コンパイラ ① 見出し：Lv・マジックのタイミング・『』・キーワードと引数・
// 合体・バースト・注釈の各形を、実在カードの効果文で確かめる。docs/design/EFFECT_COMPILER.md §4.1・§5.2・§6 単位A）
import { assert, getCard } from "./helpers"
import { splitBlocks } from "../effect-compiler/blocks"
import type { Block, Span } from "../effect-compiler/types"

console.log("=== 前提: カードの機械確認 ===")
{
    // cardId は記憶で書かない。名前・種別をここで必ず確かめる
    assert(getCard("BS01-004").name === "ドラグノ偵察兵" && getCard("BS01-004").type === "spirit", "BS01-004はドラグノ偵察兵（スピリット）")
    assert(getCard("SD17-016").type === "magic", "SD17-016はマジック")
    assert(getCard("BS03-119").type === "magic", "BS03-119はマジック")
    assert(getCard("BS07-052").type === "spirit", "BS07-052はスピリット")
    assert(getCard("BS01-013").type === "spirit", "BS01-013はスピリット")
    assert(getCard("BS02-040").type === "spirit", "BS02-040はスピリット")
    assert(getCard("SD16-007").type === "brave", "SD16-007はブレイヴ")
    assert(getCard("BS10-062").type === "brave", "BS10-062はブレイヴ")
    assert(getCard("SD06-010").type === "spirit", "SD06-010はスピリット")
    assert(getCard("BS02-083").type === "nexus", "BS02-083はネクサス")
    assert(getCard("SD17-014").type === "magic", "SD17-014はマジック")
}

// §5.2 の敷き詰め：blocks・unparsed・ignored を合わせると効果文の全文字をちょうど1回ずつ覆う
function assertTiled(cardId: string): void {
    const effect = getCard(cardId).effect ?? ""
    const { blocks, unparsed, ignored } = splitBlocks(effect)
    const spans = [...blocks.map((b) => b.span), ...unparsed.map((u) => u.span), ...ignored.map((i) => i.span)]
    spans.sort((a, b) => a.start - b.start)
    let cursor = 0
    for (const s of spans) {
        assert(s.start === cursor, `${cardId}: 区間が前の区間の末尾 ${cursor} から始まる（重なり・隙間が無い）`)
        cursor = s.end
    }
    assert(cursor === effect.length, `${cardId}: 覆いが効果文の末尾 (${effect.length}) までちょうど届く`)
}

function blocksOf(cardId: string): Block[] {
    assertTiled(cardId)
    return splitBlocks(getCard(cardId).effect ?? "").blocks
}

function firstBlock(cardId: string): Block {
    const b = blocksOf(cardId)[0]
    if (!b) throw new Error(`${cardId}: ブロックが無い`)
    return b
}

function only<T>(xs: T[], cardId: string): T {
    const x = xs[0]
    if (!x) throw new Error(`${cardId}: 要素が無い`)
    return x
}

function text(cardId: string, span: Span): string {
    return (getCard(cardId).effect ?? "").slice(span.start, span.end)
}

console.log("=== 1. Lv と『』の見出し（BS01-004） ===")
{
    const b = firstBlock("BS01-004")
    assert(b.levels !== null && b.levels.join(",") === "1,2", "Lv1･Lv2 が levels [1,2] になる")
    assert(b.heading === "このスピリットのアタック時", "『このスピリットのアタック時』の見出しが読める")
    assert(b.header !== null && text("BS01-004", b.header) === "Lv1･Lv2『このスピリットのアタック時』", "header の span は見出し行全体")
    assert(text("BS01-004", b.body) === "\nこのスピリットをBP+2000する。", "body の span は見出しのあとの本文")
    assert(b.timing === null && b.burst === null && !b.whileCombined && b.keywords.length === 0, "無い欄は null/false/空")
}

console.log("=== 2. マジックのタイミング（SD17-016・BS03-119） ===")
{
    const bs = blocksOf("SD17-016")
    assert(bs.length === 2 && bs[0]?.timing === "main" && bs[1]?.timing === "flash", "メイン：／フラッシュ：が timing main/flash になる")
    assert(bs[0]?.levels === null && bs[0]?.heading === null, "マジックの見出しに Lv と『』は無い")
    // BS03-119 の「Lv1のネクサスすべてを破壊する。」は本文であって見出しではない
    const bs119 = blocksOf("BS03-119")
    assert(bs119.length === 2 && bs119[0]?.timing === "main" && bs119[1]?.timing === "flash", "BS03-119 はメインとフラッシュの2ブロックだけ")
    assert(text("BS03-119", firstBlock("BS03-119").body).includes("Lv1のネクサスすべてを破壊する。"), "行頭の Lv1 でも本文は見出しにならない")
    assert(bs119.every((b) => b.levels === null), "本文の Lv1 を levels に数えない")
}

console.log("=== 3. キーワードと引数（BS07-052・BS01-013・BS02-040） ===")
{
    const b = firstBlock("BS07-052")
    assert(b.keywords.length === 1 && b.keywords[0]?.name === "強襲" && b.keywords[0]?.param === "1", "【強襲：1】は name 強襲・param 1")
    assert(b.heading === "このスピリットのアタック時" && b.levels !== null && b.levels.join(",") === "1,2", "キーワードと『』と Lv が同じ見出しに並ぶ")
    const b13 = firstBlock("BS01-013")
    assert(b13.timing === "flash" && b13.keywords.length === 1 && b13.keywords[0]?.name === "覚醒" && b13.keywords[0]?.param === null, "Lv1･Lv2･Lv3：フラッシュ【覚醒】は timing flash・キーワード覚醒（引数なし）")
    const b40 = firstBlock("BS02-040")
    assert(b40.keywords.length === 1 && b40.keywords[0]?.name === "装甲" && b40.keywords[0]?.param === "赤", "【装甲：赤】は name 装甲・param 赤")
    assert(text("BS02-040", only(b40.keywords, "BS02-040").span) === "【装甲：赤】", "キーワードの span は【】全体")
}

console.log("=== 4. 合体（SD16-007・BS10-062） ===")
{
    const bs = blocksOf("SD16-007")
    const combined = bs.find((b) => b.whileCombined)
    assert(combined !== undefined, "【合体時】の見出しが whileCombined になる")
    assert(combined?.heading === "このスピリットの合体アタック時", "【合体時】『このスピリットの合体アタック時』の見出しが読める")
    const bs62 = blocksOf("BS10-062")
    const c62 = bs62.find((b) => b.whileCombined)
    assert(c62 !== undefined && c62.keywords.length === 1 && c62.keywords[0]?.name === "激突" && c62.heading === "このスピリットのアタック時", "【合体時】【激突】『このスピリットのアタック時』が1つの見出しに読める")
}

console.log("=== 5. バースト（SD06-010） ===")
{
    const b = firstBlock("SD06-010")
    assert(b.burst === "相手の『このスピリット/ブレイヴの召喚時』発揮後", "【バースト：…】の条件が読める（『』を含む条件もそのまま）")
    assert(b.levels === null && b.heading === null && b.timing === null, "バーストの見出しに他の欄は無い")
}

console.log("=== 6. 注釈と読めない行（BS02-083・SD17-014・BS10-062） ===")
{
    const eff = getCard("BS02-083").effect ?? ""
    const r283 = splitBlocks(eff)
    assert(r283.ignored.length === 1 && only(r283.ignored, "BS02-083").why === "reminder", "(この効果はターンに1回しか使えない) は注釈として ignored になる")
    assert(eff.slice(only(r283.ignored, "BS02-083").span.start, only(r283.ignored, "BS02-083").span.end).startsWith("(この効果はターンに1回しか使えない)"), "注釈の span は括弧の行")
    // SD17-014 の【連鎖：条件《緑シンボル》】のあとの注釈。注釈行はどのブロックにも含まれない
    const r14 = splitBlocks(getCard("SD17-014").effect ?? "")
    assert(r14.ignored.length === 1 && only(r14.ignored, "SD17-014").why === "reminder", "連鎖の注釈行が ignored になる")
    const chain = r14.blocks.find((b) => b.keywords.some((k) => k.name === "連鎖"))
    assert(chain !== undefined && only(chain.keywords, "SD17-014").param === "条件《緑シンボル》", "【連鎖：条件《緑シンボル》】は name 連鎖・param 条件《緑シンボル》")
    // 合体条件は効果の見出しではないので、読めなかった所として理由つきで返る
    const r62 = splitBlocks(getCard("BS10-062").effect ?? "")
    assert(r62.unparsed.length === 1 && only(r62.unparsed, "BS10-062").text === "合体条件：コスト3以上", "合体条件の行は unparsed になる")
    assert(only(r62.unparsed, "BS10-062").reason.includes("合体条件"), "unparsed の理由に合体条件であることが書かれている")
}

console.log("すべてのチェックに合格しました 🎉（part1140）")
