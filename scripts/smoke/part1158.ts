// smoke パート1158（効果文コンパイラ ④ 単位K：合体条件の照合・【キーワード：値】の欄への写し・
// バトル中の見出しの trigger 分岐。docs/design/EFFECT_COMPILER.md §6 単位K）
//
// 期待値は効果文と開発用の弾（types.ts の DEV_SETS）の手書きデータの欄だけから書いている。
// 確認用の弾は読まない。比べるときは normalize.ts の normalizeEffect を通す（§5.1 と同じ方法）
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import type { Block } from "../effect-compiler/types"
import { KEYWORD_RULES } from "../effect-compiler/keywords"
import { KIND_RULES, kindForBlock } from "../effect-compiler/kinds"
import { compileCard, checkPacking } from "../effect-compiler/lower"
import { splitBlocks, parseBraveConditionLine } from "../effect-compiler/blocks"
import { braveConditionMatches } from "../effect-compiler/compare"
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

// カードの効果文から指定したブロックを取り出し、本文（頭の改行・末尾の改行を除く）も返す
function blockOf(cardId: string, pick: (b: Block) => boolean): { block: Block; body: string } {
    const card = devCard(cardId)
    const b = splitBlocks(card.effect).blocks.find(pick)
    assert(b !== undefined, `${cardId} に指定した見出しのブロックがある`)
    const body = card.effect.slice(b!.body.start, b!.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    return { block: b!, body }
}

console.log("=== 前提: 単位K の規則が §4.5 の形（id・source・example）を持つ ===")
{
    const NEW_KEYWORD = ["keyword.armor", "keyword.heavyArmor", "keyword.kyoshu", "keyword.seimeiNoLv", "keyword.fushi", "keyword.tenshoFamily", "keyword.kyoka"]
    const NEW_KIND = ["kind.onBattleWinAttack", "kind.onBattleWinBlock", "kind.onBattleWinBlockCombined"]
    for (const id of NEW_KEYWORD) {
        const r = KEYWORD_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} がキーワードの表にある`)
        assert(r!.source.includes("手書き"), `${id} に出典（手書きデータの件数）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の見出し行は ${r!.example.cardId} の効果文に載っている`)
    }
    for (const id of NEW_KIND) {
        const r = KIND_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} が種類の表にある`)
        assert(r!.source.includes("機械集計"), `${id} に出典（手書きデータの機械集計）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の見出し行は ${r!.example.cardId} の効果文に載っている`)
    }
}

console.log("=== 1. 合体条件: 「コストN以上」「系統A/系統B」の行は braveCondition 欄と一致する ===")
{
    // 期待値は効果文の行と手書きの braveCondition 欄から書く
    assert(parseBraveConditionLine("合体条件：コスト4以上") !== null && stable(parseBraveConditionLine("合体条件：コスト4以上")) === stable({ minCost: 4 }), "「コスト4以上」は {minCost:4}")
    const families = parseBraveConditionLine("合体条件：神星/光導/星魂")
    assert(families !== null && stable(families) === stable([{ family: "神星" }, { family: "光導" }, { family: "星魂" }]), "「神星/光導/星魂」は系統の配列")
    // 手書きの braveCondition 欄と照合する（1要素の配列は要素と等しいものとして比べる）
    assert(braveConditionMatches({ minCost: 4 }, devCard("BS10-065").braveCondition), "BS10-065 の合体条件は braveCondition と一致")
    assert(braveConditionMatches([{ family: "神星" }, { family: "光導" }, { family: "星魂" }], devCard("BS12-055").braveCondition), "BS12-055 の合体条件は braveCondition と一致")
    assert(braveConditionMatches({ minCost: 4 }, devCard("BS15-058").braveCondition), "BS15-058 の braveCondition（1要素の配列 [{minCost:4}]）は {minCost:4} と一致")
    // 上の2つの形で無い行は読めない（効果ではないため unparsed のまま）
    assert(parseBraveConditionLine("合体条件：効果の記述を持たない") === null, "「効果の記述を持たない」は対象の形でない")
    assert(parseBraveConditionLine("合体条件：コスト4以上/【暴風】を持つ") === null, "「コスト4以上/【暴風】を持つ」は対象の形でない")
    // 合体条件の行は効果の見出しではないため CompileResult の外で照合し、行自体は unparsed に残る
    const r75 = compileCard({ cardId: "BS10-075", type: devCard("BS10-075").type, effect: devCard("BS10-075").effect })
    assert(r75.unparsed.length === 1 && r75.unparsed[0]!.text.includes("合体条件"), "BS10-075 の合体条件の行は unparsed に残る（敷り詰めはこの区間で保つ）")
    assert(checkPacking(devCard("BS10-075").effect, r75) === null, "BS10-075 の敷き詰めが通る")
}

console.log("=== 2. キーワードの値: 【】の中の値を手書きの欄に写す ===")
{
    // 【装甲：赤】→ colors。BS02-040 はこのブロックだけでできている
    const c40 = devCard("BS02-040")
    const r40 = compileCard({ cardId: "BS02-040", type: c40.type, effect: c40.effect })
    assert(r40.entries.length === 1 && r40.unparsed.length === 0, "BS02-040 は1エントリ・読めなかった所なし")
    assert(norm(r40.entries[0]!.effect as Record<string, unknown>) === norm(c40.effects![0]! as Record<string, unknown>), "BS02-040 の {keyword:\"armor\", levels:[1,2], colors:[\"red\"]} は手書きと一致")

    // 【重装甲：赤】→ colors（見出しの Lv 付きだけ。Lv の無い【合体時】は手書きの levels が割れるため対象外）
    const c25 = devCard("BS12-025")
    const r25 = compileCard({ cardId: "BS12-025", type: c25.type, effect: c25.effect })
    const hw25 = c25.effects!.find((e) => (e as Record<string, unknown>).keyword === "heavyArmor")!
    assert(r25.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(hw25 as Record<string, unknown>)), "BS12-025 の {keyword:\"heavyArmor\", levels:[2], colors:[\"red\"]} は手書きと一致")

    // 【強襲：1】→ count ＋ 対になる onAttack の pay エントリ（手書きは2件）
    const c51 = devCard("BS07-051")
    const r51 = compileCard({ cardId: "BS07-051", type: c51.type, effect: c51.effect })
    assert(r51.entries.length === 2, "BS07-051 は keyword と pay の2エントリ")
    for (const hw of c51.effects!.filter((e) => (e as Record<string, unknown>).kind !== "globalConstraint")) {
        assert(r51.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(hw as Record<string, unknown>)), `BS07-051 の ${JSON.stringify((hw as Record<string, unknown>).kind)} エントリは手書きと一致`)
    }

    // 【不死：コスト4】→ triggerCosts、【不死：夜族】→ triggerFamilies（levels は null）
    const c14 = devCard("BS10-014")
    const r14 = compileCard({ cardId: "BS10-014", type: c14.type, effect: c14.effect })
    assert(r14.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(c14.effects![0]! as Record<string, unknown>)), "BS10-014 の {keyword:\"fushi\", triggerCosts:[4], levels:null} は手書きと一致")
    const c12 = devCard("BS15-012")
    const r12 = compileCard({ cardId: "BS15-012", type: c12.type, effect: c12.effect })
    assert(r12.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(c12.effects![0]! as Record<string, unknown>)), "BS15-012 の {keyword:\"fushi\", triggerFamilies:\"夜族\", levels:null} は手書きと一致")

    // 【転召：星魂/ボイド】→ familyFilter・dest（コストN以上の形は手書きの levels が決まらないため対象外）
    const c07 = devCard("BS12-007")
    const r07 = compileCard({ cardId: "BS12-007", type: c07.type, effect: c07.effect })
    assert(r07.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(c07.effects![0]! as Record<string, unknown>)), "BS12-007 の {keyword:\"tensho\", familyFilter:[\"星魂\"], dest:\"void\", levels:null} は手書きと一致")

    // 【強化】→ 本文の定型から kyoka・exceptUltimate
    const c01 = devCard("SD10-001")
    const r01 = compileCard({ cardId: "SD10-001", type: c01.type, effect: c01.effect })
    assert(r01.entries.length === 1 && r01.unparsed.length === 0, "SD10-001 は1エントリ・読めなかった所なし")
    assert(norm(r01.entries[0]!.effect as Record<string, unknown>) === norm(c01.effects![0]! as Record<string, unknown>), "SD10-001 の {keyword:\"kyoka\", kyoka:\"bpDestroy\", exceptUltimate:true, levels:[1,2,3]} は手書きと一致")

    // Lv の無い【合体時】【聖命】→ levels:null ＋ 対になる onLifeDealt エントリ
    const r75b = compileCard({ cardId: "BS10-075", type: devCard("BS10-075").type, effect: devCard("BS10-075").effect })
    assert(r75b.entries.length === 2, "BS10-075 は keyword と onLifeDealt の2エントリ")
    for (const hw of devCard("BS10-075").effects!) {
        assert(r75b.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(hw as Record<string, unknown>)), `BS10-075 の ${JSON.stringify((hw as Record<string, unknown>).kind)} エントリは手書きと一致`)
    }

    // 【氷壁：赤】→ 手書きは keyword（色の欄を持たない）と magicNegate（colors はパラメータの色）の2件
    const c32 = devCard("BS08-032")
    const r32 = compileCard({ cardId: "BS08-032", type: c32.type, effect: c32.effect })
    for (const hw of c32.effects!.filter((e) => ["keyword", "magicNegate"].includes((e as Record<string, unknown>).kind as string))) {
        assert(r32.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(hw as Record<string, unknown>)), `BS08-032 の ${JSON.stringify((hw as Record<string, unknown>).kind)} エントリは手書きと一致`)
    }

    // 読めない形は読めなかった所に残る（値を推測して埋めない）
    const unreadable: [string, RegExp, string][] = [
        ["BS06-X24", /∞|値/, "【装甲：∞】は colorsFrom を使う別形"],
        ["BS09-017", /Lv の無い見出し/, "Lv 付きの【不死】は手書きの levels が割れる"],
        ["BS07-009", /値|規則なし/, "【転召：コスト3以上/トラッシュ】は levels が決まらない"],
        ["BS02-026", /Lv がなく/, "Lv の無い【神速】は手書きの levels が null と全Lv に割れる"],
        ["BS12-055", /Lv がなく/, "Lv の無い【重装甲】は手書きの levels が割れる"],
        ["BS09-026", /規則なし/, "【暴風】は対になるエントリの count が割れる"],
    ]
    for (const [cardId, re, why] of unreadable) {
        const c = devCard(cardId)
        const r = compileCard({ cardId, type: c.type, effect: c.effect })
        assert(r.unparsed.some((u) => re.test(u.reason)), `${cardId} の${why}ため unparsed に残る`)
        assert(checkPacking(c.effect, r) === null, `${cardId} の敷き詰めが通る`)
    }
}

console.log("=== 3. バトル中の見出し: 本文の頭「BPを比べ…破壊したとき、」で onBattleWin に分かれる ===")
{
    type Row = { cardId: string; pick: (b: Block) => boolean; expected: Record<string, unknown> | null }
    const ROWS: Row[] = [
        // --- 本文の頭が「BPを比べ相手のスピリットだけを破壊したとき、」の組 ---
        { cardId: "BS01-X03", pick: (b) => b.heading === "このスピリットのアタック時", expected: { kind: "triggered", trigger: "onBattleWin", heading: "attack" } },
        { cardId: "BS02-041", pick: (b) => b.heading === "このスピリットのブロック時", expected: { kind: "triggered", trigger: "onBattleWin", heading: "block" } },
        { cardId: "BS10-072", pick: (b) => b.heading === "このスピリットのブロック時" && b.whileCombined, expected: { kind: "triggered", trigger: "onBattleWin", heading: "block" } },
        // 【合体時】『このスピリットの合体アタック時』×「BPを比べ…」は開発用で1通り（単位G1 で規則にした。2026-12-02 メインループ判定）
        { cardId: "BS14-069", pick: (b) => b.heading === "このスピリットの合体アタック時", expected: { kind: "triggered", trigger: "onBattleWin", heading: "attack" } },
        // --- 1通りに決まらない組は null（読めなかった扱い） ---
        // 『このスピリットのバトル時』×「BPを比べ…」は 14件の onBattleWin に対し BS01-025 の1件が kind:"battleWon"
        { cardId: "BS01-025", pick: (b) => b.heading === "このスピリットのバトル時", expected: null },
        // 『このスピリットのバトル時』×その他は eventTarget が use/ignore に割れる
        { cardId: "BS05-025", pick: (b) => b.heading === "このスピリットのバトル時", expected: null },
        // 『このスピリットのブロック時』×その他は eventTarget が use/ignore に割れる
        { cardId: "BS03-040", pick: (b) => b.heading === "このスピリットのブロック時", expected: null },
        // 『このスピリットのアタック/ブロック時』は onAttack＋onBlock の2エントリで eventTarget が割れる
        { cardId: "BS05-X18", pick: (b) => b.heading === "このスピリットのアタック/ブロック時", expected: null },
    ]
    for (const row of ROWS) {
        const { block, body } = blockOf(row.cardId, row.pick)
        const rule = kindForBlock(block, body)
        if (row.expected === null) {
            assert(rule === null, `${row.cardId} の見出し×本文は1通りに決まらない（null）`)
        } else {
            assert(rule !== null, `${row.cardId} の見出し×本文の規則が当たる`)
            const outer = { ...rule!.outer, ...(rule!.takesLevels ? { levels: block.levels } : {}) }
            assert(norm(outer) === norm({ ...row.expected, ...(rule!.takesLevels ? { levels: block.levels } : {}) }), `${row.cardId} の外枠が手書きの形と一致する`)
        }
    }

    // 『このスピリットのアタック時』×その他の本文は従来どおり onAttack（「BPを比べ…」を除外する規則が効く）
    {
        const { block, body } = blockOf("BS01-034", (b) => b.heading === "このスピリットのアタック時")
        const rule = kindForBlock(block, body)
        assert(rule?.id === "kind.onAttack", "BS01-034 のアタック時（その他の本文）は onAttack")
    }
    // 本文を見ない呼び出しでは「BPを比べ…」が必要な規則は当たらない（見出しだけの従来の挙動）
    {
        const { block } = blockOf("BS01-X03", (b) => b.heading === "このスピリットのアタック時")
        assert(kindForBlock(block)?.id === "kind.onAttack", "BS01-X03 を本文なしで見ると onAttack に見える（本文の頭で初めて分かれる）")
    }

    // compileCard: 「BPを比べ…」の本文の頭は trigger の条件として読み取り、残りの本文でエントリを作る
    const c41 = devCard("BS02-041")
    const r41 = compileCard({ cardId: "BS02-041", type: c41.type, effect: c41.effect })
    assert(r41.entries.length === 1 && r41.unparsed.length === 0, "BS02-041 は1エントリ・読めなかった所なし")
    assert(norm(r41.entries[0]!.effect as Record<string, unknown>) === norm(c41.effects![0]! as Record<string, unknown>), "BS02-041 の onBattleWin（heading:\"block\"）＋回復は手書きと一致")
    assert(checkPacking(c41.effect, r41) === null, "BS02-041 の敷き詰めが通る")

    const c101 = devCard("BS03-101")
    const r101 = compileCard({ cardId: "BS03-101", type: c101.type, effect: c101.effect })
    assert(r101.entries.length === 1 && r101.unparsed.length === 0, "BS03-101 は1エントリ・読めなかった所なし")
    assert(norm(r101.entries[0]!.effect as Record<string, unknown>) === norm(c101.effects![0]! as Record<string, unknown>), "BS03-101 の onBattleWin（heading:\"attack\"）＋コア配置は手書きと一致")

    // 本文の動詞が読めない「BPを比べ…」のブロックは、外枠の規則が当たっても unparsed に残る
    const c03 = devCard("BS01-X03")
    const r03 = compileCard({ cardId: "BS01-X03", type: c03.type, effect: c03.effect })
    assert(r03.entries.length === 1 && r03.unparsed.length === 1, "BS01-X03 は召喚時だけ読めて「BPを比べ…」のブロックは unparsed")
    assert(r03.unparsed[0]!.reason.includes("動詞が読めない"), "BS01-X03 の「BPを比べ…」のブロックは動詞が読めないため残る")
    assert(checkPacking(c03.effect, r03) === null, "BS01-X03 の敷り詰めが通る")
}

console.log("すべてのチェックに合格しました 🎉（part1158）")
