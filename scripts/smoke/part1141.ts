// smoke パート1141（効果文コンパイラ ② 突き合わせ：normalize・compare の表テスト。
// 同じもの一致・順番違い一致・欄違い食い違い・未対応の分類・既定値の省略が一致になる例。
// docs/design/EFFECT_COMPILER.md §5.1・§5.1.1・§5.3）
import { assert } from "./helpers"
import { normalizeEffect, NORMALIZE_RULES } from "../effect-compiler/normalize"
import { compareCard } from "../effect-compiler/compare"
import type { EffectDef } from "../../server/src/type"
import type { CompiledEntry } from "../effect-compiler/types"

// 手書きの実データと同じ形（BS01-006 メラットの効果。id は cli が振る形式と変えても比べない）
const stepEffect = (id: string, count: number): EffectDef =>
    ({
        id,
        kind: "step",
        step: "start",
        turn: "own",
        levels: [1, 2],
        action: { type: "removeCores", side: "own", target: "self", count },
    }) as unknown as EffectDef

// 手書きとコンパイル結果の両方を受けられるように、ここで id を抜く（compare は id を比べない）
const asCompiled = (effect: object): CompiledEntry => {
    const copy = JSON.parse(JSON.stringify(effect)) as Record<string, unknown>
    delete copy.id
    return { effect: copy as unknown as Omit<EffectDef, "id">, spans: [], rules: [] }
}

console.log("=== 前提: 正規化の規則に evidence がある ===")
{
    assert(NORMALIZE_RULES.length > 0, "正規化の規則が1つ以上ある")
    assert(NORMALIZE_RULES.every((r) => r.evidence.length > 0), "全規則に evidence が書いてある")
}

console.log("=== 1. 同じものは一致する（id を比べない） ===")
{
    const r = compareCard([asCompiled(stepEffect("cli-x", 1))], 0, [stepEffect("BS01-006-e1", 1)])
    assert(r.matched.length === 1 && r.compilerOnly.length === 0 && r.handwrittenOnly.length === 0, "id が違っても一致する")
}

console.log("=== 2. 順番が違っても一致する（同じものが2つあれば2対） ===")
{
    const a = stepEffect("a", 1)
    const b = stepEffect("b", 2)
    const r = compareCard([asCompiled(b), asCompiled(a)], 0, [a, b])
    assert(r.matched.length === 2 && r.compilerOnly.length === 0 && r.handwrittenOnly.length === 0, "順番違い・重複ありで全件一致")
}

console.log("=== 3. 欄が違えば食い違いになる ===")
{
    const r = compareCard([asCompiled(stepEffect("c", 1))], 0, [stepEffect("d", 2)])
    assert(r.matched.length === 0, "対にならない")
    assert(r.compilerOnly.length === 1, "コンパイラ側だけに残る")
    assert(r.handwrittenOnly.length === 1 && r.handwrittenOnlyClass === "mismatch", "手書き側だけ・読めなかった所が無ければ食い違い")
}

console.log("=== 4. 読めなかった所があるカードの手書き側だけは未対応 ===")
{
    const r = compareCard([], 1, [stepEffect("e", 1)])
    assert(r.handwrittenOnly.length === 1 && r.handwrittenOnlyClass === "unparsed", "unparsed があるときは未対応に分類")
    // 手書き側の残りが0件なら、読めなかった所があっても mismatch にはしない（読めた割合の分子になる）
    const r0 = compareCard([asCompiled(stepEffect("e2", 1))], 1, [stepEffect("e3", 1)])
    assert(r0.handwrittenOnly.length === 0 && r0.handwrittenOnlyClass !== "mismatch", "手書き側の残り0件なら mismatch にしない")
}

console.log("=== 5. 既定値の省略は一致になる ===")
{
    // optional:false はハンドラが falsy として読む（triggers.ts:536）
    const withFalse = { kind: "triggered", optional: false, levels: [1], action: { type: "draw", count: 1 } }
    const omitted = { kind: "triggered", levels: [1], action: { type: "draw", count: 1 } }
    assert(
        JSON.stringify(normalizeEffect(withFalse)) === JSON.stringify(normalizeEffect({ ...omitted })),
        "optional:false と省略は一致",
    )
    // kind:"keyword" の count:1 はハンドラが 1 として読む（EffectModules.ts:1060）
    const r = compareCard([asCompiled({ kind: "keyword", keyword: "bofu", levels: null })], 0, [
        { kind: "keyword", id: "f", keyword: "bofu", levels: null, count: 1 } as unknown as EffectDef,
    ])
    assert(r.matched.length === 1, "keyword の count:1 と省略は一致")
    // kind:"colorAs" の target:"self" はハンドラが省略時 self として読む（state/continuous.ts:559-562）
    const r2 = compareCard([asCompiled({ kind: "colorAs", levels: null, colors: ["white"] })], 0, [
        { kind: "colorAs", id: "g", levels: null, colors: ["white"], target: "self" } as unknown as EffectDef,
    ])
    assert(r2.matched.length === 1, "colorAs の target:\"self\" と省略は一致")
    // 既定値でない欄の省略は食い違いのまま
    const r3 = compareCard([asCompiled({ kind: "colorAs", levels: null, colors: ["white"] })], 0, [
        { kind: "colorAs", id: "h", levels: null, colors: ["white"], target: "ownAll" } as unknown as EffectDef,
    ])
    assert(r3.matched.length === 0 && r3.handwrittenOnlyClass === "mismatch", "colorAs の target:\"ownAll\" は省略と一致しない")
    // destroy の all:true のとき count はハンドラが読まない（destroy.ts:170-172）。0 と 1 は一致
    // （BS01-023 の手書きは count:1、BS01-120 の手書きは count:0）
    const allDestroy1 = { kind: "magic", timing: "flash", action: { type: "destroy", count: 1, all: true, anySide: true, filter: { maxBp: 3000 } } }
    const allDestroy0 = { kind: "magic", timing: "flash", action: { type: "destroy", count: 0, all: true, anySide: true, filter: { maxBp: 3000 } } }
    assert(
        JSON.stringify(normalizeEffect(allDestroy1)) === JSON.stringify(normalizeEffect(allDestroy0)),
        "destroy all:true の count:1 と count:0 は一致",
    )
}

console.log("=== 6. 構造の書き換えをしない（sequence の入れ子はそのまま比べる） ===")
{
    const nested = { kind: "triggered", optional: true, levels: [1], action: { type: "sequence", actions: [{ type: "draw", count: 1 }] } }
    const flat = { kind: "triggered", optional: true, levels: [1], action: { type: "sequence", actions: [{ type: "draw", count: 1 }, { type: "draw", count: 1 }] } }
    assert(JSON.stringify(normalizeEffect(nested)) !== JSON.stringify(normalizeEffect(flat)), "入れ子の平坦化はしない")
}

console.log("すべてのチェックに合格しました 🎉（part1141）")
