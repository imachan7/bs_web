// smoke パート1150（効果文コンパイラ ④ 種類：kinds.ts の見出し→外枠の表と、compileCard が
// 1文のカードで手書きと一致する例・読めない例。docs/design/EFFECT_COMPILER.md §4.4・§5.6・§6 単位H・M1）
//
// 期待値は効果文と開発用の弾（types.ts の DEV_SETS）の手書きデータの欄だけから書いている。
// 確認用の弾は読まない。比べるときは normalize.ts の normalizeEffect を通す（§5.1 と同じ方法）
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import type { Block } from "../effect-compiler/types"
import { KIND_RULES, kindForBlock } from "../effect-compiler/kinds"
import { compileCard, checkPacking } from "../effect-compiler/lower"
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
    for (const r of KIND_RULES) {
        assert(r.id.startsWith("kind."), `${r.id} は部品.内容の形`)
        assert(r.source.length > 0, `${r.id} に出典がある`)
        assert(r.example.cardId.length > 0 && r.example.text.length > 0, `${r.id} に実在カードの例がある`)
    }
    // example のカードはすべて開発用の弾で、その効果文に例の見出し行が載っている
    for (const r of KIND_RULES) {
        const effect = devCard(r.example.cardId).effect
        assert(effect.includes(r.example.text), `${r.id} の例の見出し行は ${r.example.cardId} の効果文に載っている`)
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

// カードの効果文から指定した見出しの Block を取り出す（表テストの入力は実在の見出し行）
function blockOf(cardId: string, pick: (b: Block) => boolean): Block {
    const { splitBlocks } = require("../effect-compiler/blocks") as typeof import("../effect-compiler/blocks")
    const card = devCard(cardId)
    const b = splitBlocks(card.effect).blocks.find(pick)
    assert(b !== undefined, `${cardId} に指定した見出しのブロックがある`)
    return b!
}

console.log("=== 1. 見出し → 外枠の表（手書きデータの欄の形そのまま） ===")
{
    type Row = { cardId: string; pick: (b: Block) => boolean; expected: Record<string, unknown> | null }
    const ROWS: Row[] = [
        // --- マジックの「メイン：」「フラッシュ：」は timing だけで決まる ---
        { cardId: "BS01-117", pick: (b) => b.timing === "flash", expected: { kind: "magic", timing: "flash" } },
        { cardId: "BS01-117", pick: (b) => b.timing === "main", expected: { kind: "magic", timing: "main" } },
        // --- 『このスピリットの…』の誘発（levels は見出しの Lv から） ---
        { cardId: "BS01-034", pick: (b) => b.heading === "このスピリットのアタック時", expected: { kind: "triggered", trigger: "onAttack" } },
        { cardId: "BS01-017", pick: (b) => b.heading === "このスピリットの召喚時", expected: { kind: "triggered", trigger: "onSummon" } },
        { cardId: "BS10-061", pick: (b) => b.heading === "このブレイヴの召喚時", expected: { kind: "triggered", trigger: "onSummon" } },
        { cardId: "BS10-029", pick: (b) => b.heading === "このスピリットの合体アタック時", expected: { kind: "triggered", trigger: "onAttack" } },
        { cardId: "BS01-032", pick: (b) => b.heading === "このスピリットの破壊時", expected: { kind: "triggered", trigger: "onDestroy" } },
        { cardId: "BS12-063", pick: (b) => b.heading === "このネクサスの配置時", expected: { kind: "triggered", trigger: "onDeploy" } },
        // --- ステップ・場の出来事の見出し ---
        { cardId: "BS01-109", pick: (b) => b.heading === "相手のスタートステップ", expected: { kind: "step", step: "start", turn: "opponent" } },
        { cardId: "BS01-112", pick: (b) => b.heading === "自分のスタートステップ", expected: { kind: "step", step: "start", turn: "own" } },
        { cardId: "BS01-106", pick: (b) => b.heading === "自分のエンドステップ", expected: { kind: "step", step: "end", turn: "own" } },
        { cardId: "BS14-074", pick: (b) => b.heading === "自分のドローステップ", expected: { kind: "step", step: "draw", turn: "own" } },
        { cardId: "BS14-X05", pick: (b) => b.heading === "自分のバースト発動後", expected: { kind: "fieldEvent", event: "ownBurstActivated" } },
        // --- 1通りに決まらない見出しは null（読めなかった扱い。§4.4） ---
        // 『このスピリットのバトル時』『このスピリットのブロック時』は手書きの eventTarget が use/ignore に割れる
        { cardId: "BS05-025", pick: (b) => b.heading === "このスピリットのバトル時", expected: null },
        { cardId: "BS03-040", pick: (b) => b.heading === "このスピリットのブロック時", expected: null },
        // 見出しに Lv が無いときは levels が決まらない
        { cardId: "BS10-064", pick: (b) => b.heading === "このスピリットのアタック時", expected: null },
        // 見出しの無いブロック（Lv だけ）は種類が1通りに決まらない
        { cardId: "BS12-014", pick: (b) => b.heading === null && b.timing === null, expected: null },
    ]
    for (const row of ROWS) {
        const block = blockOf(row.cardId, row.pick)
        const rule = kindForBlock(block)
        if (row.expected === null) {
            assert(rule === null, `${row.cardId} の見出しは1通りに決まらない（null）`)
        } else {
            assert(rule !== null, `${row.cardId} の見出しの規則が当たる`)
            const outer = { ...rule!.outer, ...(rule!.takesLevels ? { levels: block.levels } : {}) }
            assert(norm(outer) === norm({ ...row.expected, ...(rule!.takesLevels ? { levels: block.levels } : {}) }), `${row.cardId} の外枠が手書きの形と一致する`)
        }
    }
}

console.log("=== 2. compileCard：1文のカードが手書きと一致する ===")
{
    // 『このスピリットのアタック時』＋ドロー1枚。エントリ全体が手書きと対になる
    const card = devCard("BS01-034")
    const result = compileCard({ cardId: "BS01-034", type: card.type, effect: card.effect })
    assert(result.entries.length === 1 && result.unparsed.length === 0, "BS01-034 は1エントリ・読めなかった所なし")
    assert(norm(result.entries[0]!.effect) === norm(card.effects![0]! as Record<string, unknown>), "BS01-034 のエントリは手書きと一致")
    assert(checkPacking(card.effect, result) === null, "BS01-034 の敷き詰めが通る")

    // 「〜できる」は optional:true（手書きの数え方どおり）
    const c22 = devCard("BS01-022")
    const r22 = compileCard({ cardId: "BS01-022", type: c22.type, effect: c22.effect })
    assert(r22.entries.length === 1 && (r22.entries[0]!.effect as Record<string, unknown>).optional === true, "BS01-022「破壊できる」は optional:true")
    assert(norm(r22.entries[0]!.effect) === norm(c22.effects![0]! as Record<string, unknown>), "BS01-022 のエントリは手書きと一致")

    // 期間の語が本文に無い BP 付与は、『アタック時』の見出しならバトルが終わるまで
    // （TIMED_EFFECTS §4。2026-10-01 ユーザー確認。#489）
    const c004 = devCard("BS01-004")
    const r004 = compileCard({ cardId: "BS01-004", type: c004.type, effect: c004.effect })
    assert(r004.entries.length === 1 && r004.unparsed.length === 0, "BS01-004 は1エントリ・読めなかった所なし")
    assert(norm(r004.entries[0]!.effect) === norm(c004.effects![0]! as Record<string, unknown>), "BS01-004 の BP 付与は手書き（duration:\"battle\"）と一致")
}

console.log("=== 3. compileCard：読めないものは読めなかった所として残る ===")
{
    // 2文の本文・動詞の読めない1文はブロック全体が unparsed（部分的に読めた結果を出さない）
    const card = devCard("BS14-X05")
    const result = compileCard({ cardId: "BS14-X05", type: card.type, effect: card.effect })
    assert(result.entries.length === 1, "BS14-X05 は『自分のバースト発動後』の1エントリだけ読める")
    assert(norm(result.entries[0]!.effect) === norm(card.effects!.find((e) => (e as Record<string, unknown>).kind === "fieldEvent")! as Record<string, unknown>), "BS14-X05 の fieldEvent は手書きと一致")
    assert(result.unparsed.length === 2, "BS14-X05 の残り2ブロックは読めなかった所")
    // M2（単位E）で2文以上の本文も節に分けて読むようになったため、読めない理由は
    // 節ごとのものになる（BS14-X05 のこのブロックは接続の書かれていない2文）
    assert(result.unparsed.some((u) => u.reason.includes("接続の書かれていない文")), "2文の本文は節に分けた上で「接続の書かれていない文」で残る")
    assert(result.unparsed.some((u) => u.reason.includes("動詞が読めない")), "動詞の読めない1文は「動詞が読めない」で残る")
    assert(checkPacking(card.effect, result) === null, "BS14-X05 の敷き詰めが通る")

    // 直後に【連鎖】ブロックが続くものは、このブロックだけでは外枠が1通りに決まらない
    const c17 = devCard("SD17-X01")
    const r17 = compileCard({ cardId: "SD17-X01", type: c17.type, effect: c17.effect })
    // 『自分のアタックステップ』の常時の BP+ は単位G2 で読めるようになった（手書きと一致）。【連鎖】の続きのブロックだけが残る
    assert(r17.entries.length === 1, "SD17-X01 は『自分のアタックステップ』の aura だけ読める")
    assert(r17.unparsed.some((u) => u.reason.includes("【連鎖】")), "SD17-X01 の『アタック時』ブロックは【連鎖】の続き書きとして読めなかった所に残る")
    assert(checkPacking(c17.effect, r17) === null, "SD17-X01 の敷き詰めが通る")
}

console.log("すべてのチェックに合格しました 🎉（part1150）")
