// smoke パート1160（効果文コンパイラ ④ 単位G1：〜として扱う・【バースト：条件】の行・単位K の
// 積み残し【合体時】『このスピリットの合体アタック時』×「BPを比べ…」。docs/design/EFFECT_COMPILER.md §6 単位G1）
//
// 期待値は効果文と開発用の弾（types.ts の DEV_SETS）の手書きデータの欄だけから書いている。
// 確認用の弾は読まない。比べるときは normalize.ts の normalizeEffect を通す（§5.1 と同じ方法）
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import type { Block } from "../effect-compiler/types"
import { CONTINUOUS_RULES, continuousForBlock } from "../effect-compiler/continuous"
import { BURST_RULES, burstRuleFor, KIND_RULES, kindForBlock } from "../effect-compiler/kinds"
import { compileCard, checkPacking } from "../effect-compiler/lower"
import { splitBlocks } from "../effect-compiler/blocks"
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

// カードをコンパイルし、エントリが手書きの指定した欄と一致することを確かめる
function compiledMatches(cardId: string, pickHandwritten: (e: Record<string, unknown>) => boolean): ReturnType<typeof compileCard> {
    const c = devCard(cardId)
    const r = compileCard({ cardId, type: c.type, effect: c.effect })
    const hw = (c.effects ?? []).filter((e) => pickHandwritten(e as Record<string, unknown>))
    assert(hw.length > 0, `${cardId} に指定した手書きのエントリがある`)
    for (const h of hw) {
        assert(
            r.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(h as Record<string, unknown>)),
            `${cardId} の ${JSON.stringify((h as Record<string, unknown>).kind)} エントリは手書きと一致`,
        )
    }
    assert(checkPacking(c.effect, r) === null, `${cardId} の敷き詰めが通る`)
    return r
}

// カードの効果文から指定したブロックを取り出し、本文（頭末の改行を除く）も返す
function blockOf(cardId: string, pick: (b: Block) => boolean): { block: Block; body: string } {
    const card = devCard(cardId)
    const b = splitBlocks(card.effect).blocks.find(pick)
    assert(b !== undefined, `${cardId} に指定した見出しのブロックがある`)
    const body = card.effect.slice(b!.body.start, b!.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    return { block: b!, body }
}

console.log("=== 前提: 単位G1 の規則が §4.5 の形（id・source・example）を持つ ===")
{
    const NEW_CONTINUOUS = ["continuous.colorSymbolAs", "continuous.nameAsSelf"]
    const NEW_BURST = ["burst.ownLifeDamaged", "burst.opponentSummonEffectResolved", "burst.anySpiritAttackedOpponent"]
    const NEW_KIND = ["kind.onBattleWinAttackCombined"]
    for (const id of NEW_CONTINUOUS) {
        const r = CONTINUOUS_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} が常在の効果の表にある`)
        assert(r!.source.includes("機械集計"), `${id} に出典（手書きデータの機械集計）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の本文は ${r!.example.cardId} の効果文に載っている`)
    }
    for (const id of NEW_BURST) {
        const r = BURST_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} がバーストの表にある`)
        assert(r!.source.includes("機械集計"), `${id} に出典（手書きデータの機械集計）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の見出し行は ${r!.example.cardId} の効果文に載っている`)
    }
    for (const id of NEW_KIND) {
        const r = KIND_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} が種類の表にある`)
        assert(r!.source.includes("機械集計"), `${id} に出典（手書きデータの機械集計）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の見出し行は ${r!.example.cardId} の効果文に載っている`)
    }
}

console.log("=== 1. 〜として扱う: 本文の定型から常在の効果の欄が決まる ===")
{
    // 「このスピリットの色とシンボルは赤としても扱う。」→ colorAs（levels は見出しの Lv）
    const r7 = compiledMatches("SD03-007", (e) => e.kind === "colorAs")
    assert(r7.entries.length === 1 && r7.unparsed.length === 0, "SD03-007 は1エントリ・読めなかった所なし")
    assert(norm(r7.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "colorAs", levels: [1, 2], colors: ["red"] } as Record<string, unknown>), "SD03-007 は {kind:\"colorAs\", levels:[1,2], colors:[\"red\"]}")

    // 白・緑も同じ形（BS12-009・SD17-001）
    compiledMatches("BS12-009", (e) => e.kind === "colorAs")
    compiledMatches("SD17-001", (e) => e.kind === "colorAs")

    // 同じブロックにキーワードの見出しが並ぶカード（SD11-001 は heavyArmor と colorAs の2エントリ）
    const r11 = compiledMatches("SD11-001", (e) => e.kind === "colorAs" || e.kind === "keyword")
    assert(r11.entries.length === 2, "SD11-001 は keyword と colorAs の2エントリ")

    // 「このスピリットはカード名：「〇」としても扱う。」→ nameAsGrant（target:self）
    const r37 = compiledMatches("BS13-037", (e) => e.kind === "nameAsGrant")
    assert(norm(r37.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "nameAsGrant", levels: [1, 2, 3], target: "self", nameIncludes: "皇帝アンプルール" } as Record<string, unknown>), "BS13-037 は {kind:\"nameAsGrant\", levels:[1,2,3], target:\"self\", nameIncludes:\"皇帝アンプルール\"}")

    // 読めない形は読めなかった所に残る（値を推測して埋めない）
    const unreadable: [string, RegExp, string][] = [
        ["BS03-053", /規則なし/, "「このスピリットは白のスピリットとしても扱う。」は色とシンボルの定型でない（開発用の手書きにこの形の levelAs/colorAs の集計が無い）"],
        ["BS10-078", /規則なし/, "【合体時】「このスピリットは最高Lvとして扱う。」は対象の定型でない"],
        ["BS02-070", /規則なし/, "「コスト2の自分のスピリットすべては、カード名に…」は自分自身に対する形でない"],
    ]
    for (const [cardId, re, why] of unreadable) {
        const c = devCard(cardId)
        const r = compileCard({ cardId, type: c.type, effect: c.effect })
        assert(r.unparsed.some((u) => re.test(u.reason)), `${cardId} の${why}ため unparsed に残る`)
        assert(checkPacking(c.effect, r) === null, `${cardId} の敷き詰めが通る`)
    }
    // 規則の本文の照合は全文一致（「としても扱う」を含むだけでは当たらない）
    {
        const { block, body } = blockOf("BS03-053", (b) => b.levels !== null && b.heading === null)
        assert(continuousForBlock(block, body) === null, "BS03-053 の本文は常在の効果の規則に当たらない")
    }
}

console.log("=== 2. 【バースト：条件】の行: 条件の文言から外枠が決まり、本文は1文だけ読む ===")
{
    // 【バースト：自分のライフ減少後】→ {kind:"burst", event:"ownLifeDamaged"}
    const r92 = compiledMatches("BS14-092", (e) => e.kind === "burst")
    assert(norm(r92.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "burst", event: "ownLifeDamaged", action: { type: "destroy", count: 1, all: true, anySide: true, filter: { maxBp: 3000 } }, thenPay: "main" } as Record<string, unknown>), "BS14-092 は破壊＋thenPay:\"main\"")

    // 【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】→ opponentSummonEffectResolved
    const r13 = compiledMatches("SD06-013", (e) => e.kind === "burst")
    assert(norm(r13.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "burst", event: "opponentSummonEffectResolved", action: { type: "draw", count: 2 }, thenPay: "main" } as Record<string, unknown>), "SD06-013 はドロー2枚＋thenPay:\"main\"")
    // 同じカードの「メイン：」のブロックは従来どおり magic（バーストの影響を受けない）
    assert(r13.entries.length === 2 && r13.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm({ kind: "magic", timing: "main", action: { type: "draw", count: 2 } } as Record<string, unknown>)), "SD06-013 のメイン効果は magic のまま")

    // 【バースト：相手のスピリットのアタック後】→ anySpiritAttacked＋subjectSide:"opponent"
    const r78 = compiledMatches("BS15-078", (e) => e.kind === "burst")
    assert(norm(r78.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "burst", event: "anySpiritAttacked", subjectSide: "opponent", action: { type: "refresh", count: 1 }, thenPay: "main" } as Record<string, unknown>), "BS15-078 は回復＋thenPay:\"main\"")

    // 「その後コストを支払うことで、このカードのフラッシュ効果を発揮する。」→ thenPay:"flash"
    const r94 = compiledMatches("BS14-094", (e) => e.kind === "burst")
    assert(norm(r94.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "burst", event: "opponentSummonEffectResolved", action: { type: "destroy", nexus: "only", count: 2 }, thenPay: "flash" } as Record<string, unknown>), "BS14-094 はネクサス2つ破壊＋thenPay:\"flash\"")

    // 【バースト：相手による自分のスピリット破壊後】は subjectSide:"own" の有無が手書きで割れるため規則なし
    assert(burstRuleFor("相手による自分のスピリット破壊後") === null, "「相手による自分のスピリット破壊後」は1通りに決まらない（規則なし）")
    assert(burstRuleFor("自分のライフ減少後") !== null && burstRuleFor("相手のスピリットのアタック後") !== null, "「自分のライフ減少後」「相手のスピリットのアタック後」は規則がある")

    // 読めない形はブロック全体を unparsed にする（部分的に読めた結果を出さない）
    const unreadable: [string, RegExp, string][] = [
        ["X013", /条件の文言が1通りに決まらない/, "【バースト：相手による自分のスピリット破壊後】は subjectSide が割れる"],
        ["BS14-010", /2文以上/, "「その後、〜ドローする。」の2文の本文は手書きが欄に折り込む形と sequence に割れる"],
        ["BS14-030", /2文以上/, "「その後、このカードを手札に戻す。」は returnSelfToHandAfter 欄に折り込まれる"],
        ["BS14-020", /バーストの本文の動詞が読めない/, "「このスピリットカードを召喚する。」の召喚は動詞の規則に無い"],
        ["BS15-083", /バーストの本文の動詞が読めない/, "「2枚になるように破棄する」の downTo は動詞の規則に無い"],
    ]
    for (const [cardId, re, why] of unreadable) {
        const c = devCard(cardId)
        const r = compileCard({ cardId, type: c.type, effect: c.effect })
        assert(r.unparsed.some((u) => re.test(u.reason)), `${cardId} の${why}ため unparsed に残る`)
        assert(checkPacking(c.effect, r) === null, `${cardId} の敷き詰めが通る`)
    }
}

console.log("=== 3. 単位K の積み残し: 【合体時】『このスピリットの合体アタック時』×「BPを比べ…」 ===")
{
    // 見出し×本文の頭から triggered/onBattleWin（heading:"attack"）＋whileCombined が1通りに決まる
    const { block, body } = blockOf("BS10-063", (b) => b.heading === "このスピリットの合体アタック時" && b.whileCombined)
    const rule = kindForBlock(block, body)
    assert(rule?.id === "kind.onBattleWinAttackCombined", "BS10-063 の【合体時】合体アタック時×「BPを比べ…」は onBattleWin の規則が当たる")
    const outer = { ...rule!.outer, levels: block.levels, whileCombined: true }
    assert(norm(outer) === norm({ kind: "triggered", trigger: "onBattleWin", heading: "attack", levels: null, whileCombined: true } as Record<string, unknown>), "BS10-063 の外枠は {kind:\"triggered\", trigger:\"onBattleWin\", heading:\"attack\"}＋levels:null＋whileCombined")

    // 本文の動詞まで読めたカードは手書きと一致する（BS14-069 はコアを置く）
    const r69 = compiledMatches("BS14-069", (e) => e.kind === "triggered")
    assert(norm(r69.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "triggered", trigger: "onBattleWin", heading: "attack", levels: null, whileCombined: true, optional: false, action: { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 } } as Record<string, unknown>), "BS14-069 は onBattleWin＋コア配置で手書きと一致")

    // 外枠の規則が当たっても本文の動詞が読めなければブロック全体を unparsed にする（BS10-065）
    const c65 = devCard("BS10-065")
    const r65 = compileCard({ cardId: "BS10-065", type: c65.type, effect: c65.effect })
    assert(r65.entries.length === 0 && r65.unparsed.some((u) => u.reason.includes("動詞が読めない")), "BS10-065 は「そのスピリット上のコアすべてはボイドに置かれる。」が読めず unparsed")
    assert(checkPacking(c65.effect, r65) === null, "BS10-065 の敷き詰めが通る")

    // 本文を見ない呼び出しでは「BPを比べ…」が必要な規則は当たらない。BS10-063 の見出しは
    // Lv を持たないため、Lv が要る kind.onAttackCombined にも当たらず null（見出しだけの従来の挙動）
    {
        const { block } = blockOf("BS10-063", (b) => b.heading === "このスピリットの合体アタック時" && b.whileCombined)
        assert(kindForBlock(block) === null, "BS10-063 を本文なしで見ると規則が当たらない（本文の頭で初めて分かる）")
    }
}

console.log("すべてのチェックに合格しました 🎉（part1160）")
