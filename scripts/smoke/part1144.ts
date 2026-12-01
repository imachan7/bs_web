// smoke パート1144（効果文コンパイラ ⑤ 対象の言い回し：parseTarget の表テスト。
// docs/design/EFFECT_COMPILER.md §5.6・§6 単位C）
//
// 期待値は効果文と docs/design/EFFECT_SPEC_RULES.md §2 だけから書いている。
// 開発用の弾（types.ts の DEV_SETS）の実在の文だけを使い、確認用の弾は読まない
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import { parseTarget, TARGET_RULES, type TargetPhrase } from "../effect-compiler/phrases/target"
import type { Block, ParseContext } from "../effect-compiler/types"

console.log("=== 前提: 規則が §4.5 の形（id・source・example）を持つ ===")
{
    for (const rule of TARGET_RULES) {
        assert(rule.id.startsWith("target.") || rule.id.startsWith("filter.") || rule.id.startsWith("side.") || rule.id.startsWith("kind.") || rule.id.startsWith("count."), `${rule.id} は部品.内容の形`)
        assert(rule.source.length > 0, `${rule.id} に出典がある`)
        assert(rule.example.cardId.length > 0 && rule.example.text.length > 0, `${rule.id} に実在カードの例がある`)
    }
    // example のカードはすべて開発用の弾
    const devIds = new Set<string>()
    for (const [set, cs] of loadCardsBySet()) {
        if (/^(BS0[1-9]|BS1[0-5]|SD0[1-6]|STARTER)$/.test(set)) for (const c of cs) devIds.add(c.cardId)
    }
    for (const rule of TARGET_RULES) {
        assert(devIds.has(rule.example.cardId), `${rule.id} の例 ${rule.example.cardId} は開発用の弾`)
    }
}

function ctx(nouns: string[] = []): ParseContext {
    return { block: {} as Block, nouns }
}

type Row = { cardId: string; text: string; nouns?: string[]; expected: TargetPhrase | null; expectedRest?: string }

// 期待する TargetPhrase は手書きデータのアクションの欄と同じ欄名・値（target.ts の型コメント）
const ROWS: Row[] = [
    // --- 修飾語：BP・コスト・色・系統・状態・合体 ---
    { cardId: "BS01-017", text: "BP2000以下のスピリット1体を破壊できる。", expected: { filter: { maxBp: 2000 }, count: 1, anySide: true }, expectedRest: "破壊できる。" },
    { cardId: "BS04-081", text: "BP6000以上の自分のスピリットすべては、", expected: { filter: { minBp: 6000 }, side: "own", all: true, count: 1 }, expectedRest: "は、" },
    { cardId: "BS04-011", text: "コスト3以下の相手のスピリット1体を破壊する。", expected: { filter: { cost: { max: 3 } }, count: 1 }, expectedRest: "破壊する。" },
    { cardId: "BS05-066", text: "コスト5以上の相手のスピリット1体を指定し、そのスピリットにアタックできる。", expected: { filter: { cost: { min: 5 } }, count: 1 }, expectedRest: "指定し、そのスピリットにアタックできる。" },
    { cardId: "BS02-106", text: "コスト2のスピリットすべてを回復させる。", expected: { filter: { cost: { min: 2, max: 2 } }, all: true, count: 1, anySide: true }, expectedRest: "回復させる。" },
    { cardId: "BS02-061", text: "自分の黄のスピリット1体を回復させる。", expected: { side: "own", filter: { color: "yellow" }, count: 1 }, expectedRest: "回復させる。" },
    { cardId: "BS02-098", text: "系統：「怪虫」を持つ自分のスピリット1体を破壊することで、", expected: { filter: { family: "怪虫" }, side: "own", count: 1 }, expectedRest: "破壊することで、" },
    { cardId: "BS03-035", text: "系統：「樹魔」/「爪鳥」を持つ自分のスピリットすべての上に置く。", expected: { filter: { family: ["樹魔", "爪鳥"] }, side: "own", all: true, count: 1 }, expectedRest: "の上に置く。" },
    { cardId: "BS01-040", text: "自分か相手の疲労状態のスピリット1体を破壊する。", expected: { anySide: true, filter: { rested: true }, count: 1 }, expectedRest: "破壊する。" },
    { cardId: "BS02-004", text: "回復状態の相手のスピリット1体を指定し、そのスピリットにアタックできる。", expected: { filter: { refreshed: true }, count: 1 }, expectedRest: "指定し、そのスピリットにアタックできる。" },
    { cardId: "BS10-114", text: "相手の合体スピリット1体を破壊する。", expected: { filter: { combined: true }, count: 1 }, expectedRest: "破壊する。" },
    { cardId: "BS10-066", text: "相手の合体していないスピリットのコア1個を相手のリザーブに置く。", expected: { filter: { combined: false } }, expectedRest: "のコア1個を相手のリザーブに置く。" },
    // --- 陣営・数 ---
    { cardId: "BS05-074", text: "相手のスピリット2体を疲労させる。", expected: { count: 2 }, expectedRest: "疲労させる。" },
    { cardId: "BS01-036", text: "スピリット2体までを疲労させる。", expected: { count: 2, upTo: true, anySide: true }, expectedRest: "疲労させる。" },
    { cardId: "BS01-023", text: "BP3000以下のスピリットすべてを破壊する。", expected: { filter: { maxBp: 3000 }, all: true, count: 1, anySide: true }, expectedRest: "破壊する。" },
    { cardId: "BS01-011", text: "ネクサス1つを破壊する。", expected: { nexus: "only", count: 1, anySide: true }, expectedRest: "破壊する。" },
    { cardId: "BS01-112", text: "相手のネクサス1つを相手の手札に戻す。", expected: { nexus: "only", count: 1 }, expectedRest: "相手の手札に戻す。" },
    // --- 「この」「その」「以外」 ---
    { cardId: "BS05-007", text: "このスピリットを疲労させることで、このスピリット上のコアすべてを指定場所に置いたものとして扱う。", expected: { target: "self", count: 1 }, expectedRest: "疲労させることで、このスピリット上のコアすべてを指定場所に置いたものとして扱う。" },
    { cardId: "BS01-066", text: "このスピリット以外のスピリット1体の上にコア1個を置く。", expected: { filter: { excludeSelf: true }, count: 1 }, expectedRest: "の上にコア1個を置く。" },
    { cardId: "BS01-037", text: "そのスピリットにアタックできる。", nouns: ["スピリット"], expected: { ref: "prevClause", count: 1 }, expectedRest: "アタックできる。" },
    // --- キーワード・Lv・バトル・相対BP（メインループ 2026-11 指示で追加） ---
    { cardId: "BS01-024", text: "【神速】を持つスピリット1体を破壊できる。", expected: { filter: { keyword: "soku" }, count: 1, anySide: true }, expectedRest: "破壊できる。" },
    { cardId: "BS09-068", text: "【覚醒】/【呪撃】/【神速】/【光芒】/【粉砕】を持つ相手のスピリット1体を破壊する。", expected: { filter: { keywords: ["awaken", "jugeki", "soku", "kobo", "funsai"] }, count: 1 }, expectedRest: "破壊する。" },
    { cardId: "BS07-035", text: "【転召】を持たない相手のスピリット1体を手札に戻す。", expected: { filter: { keywordExclude: "tensho" }, count: 1 }, expectedRest: "手札に戻す。" },
    { cardId: "BS03-032", text: "相手のLv1スピリット1体を疲労させる。", expected: { filter: { level: [1] }, count: 1 }, expectedRest: "疲労させる。" },
    { cardId: "BS13-023", text: "Lv2以上の自分のスピリットすべてを回復させる。", expected: { filter: { minLevel: 2 }, side: "own", all: true, count: 1 }, expectedRest: "回復させる。" },
    { cardId: "BS01-106", text: "アタックかブロックをしている自分のスピリットすべてを、疲労状態の自分のスピリット1体につき、BP+1000する。", expected: { filter: { inBattle: true }, side: "own", all: true, count: 1 }, expectedRest: "、疲労状態の自分のスピリット1体につき、BP+1000する。" },
    { cardId: "BS12-039", text: "バトルしている回復状態の相手のスピリット1体を破壊する。", expected: { filter: { inBattle: true, refreshed: true }, count: 1 }, expectedRest: "破壊する。" },
    { cardId: "BS01-145", text: "ブロックしている自分のスピリットすべてをBP+3000する。", expected: { filter: { blocking: true }, side: "own", all: true, count: 1 }, expectedRest: "BP+3000する。" },
    { cardId: "BS14-X01", text: "このスピリットのBP以下の相手のスピリット1体を破壊する。", expected: { filter: { maxBp: "selfBp" }, count: 1 }, expectedRest: "破壊する。" },
    { cardId: "BS02-006", text: "このスピリットと同じBPの相手のスピリット1体を破壊できる。", expected: { filter: { exactBp: "selfBp" }, count: 1 }, expectedRest: "破壊できる。" },
    // --- 陣営の書かれていない「ネクサスすべて」はお互い（メインループ 2026-11 指示） ---
    { cardId: "BS01-120", text: "ネクサスすべてを破壊する。", expected: { nexus: "only", all: true, count: 0, side: "both" }, expectedRest: "破壊する。" },
    // --- 読めないはずの文（推測しない） ---
    { cardId: "BS03-012", text: "コアが3個以下のスピリット1体を破壊できる。", expected: null }, // コア数の軸はこの単位の範囲外
    { cardId: "BS08-055", text: "そのスピリットを破壊する。", nouns: [], expected: null }, // 受ける名詞句が決まらない
    { cardId: "BS02-050", text: "このスピリットは、バトル終了時に破壊される。", expected: null }, // 「このスピリットは」は対象でなく主語
    { cardId: "BS07-038", text: "アタックしている【聖命】を持つ自分のスピリット1体をBP+2000する。", expected: null }, // 「アタックしている」は手書きで inBattle と attackingOnly に割れているため規則にしない
]

// 欄の並び順に依存せず比べる（手書きデータの欄の形と同じ値であることだけを見る）
function stable(v: unknown): string {
    if (v === null || typeof v !== "object") return JSON.stringify(v)
    if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`
}

console.log("=== 1. 表：実在の文 → 期待する TargetPhrase ===")
{
    const cards = new Map([...loadCardsBySet().values()].flat().map((c) => [c.cardId, c]))
    for (const row of ROWS) {
        const card = cards.get(row.cardId)
        assert(card !== undefined, `${row.cardId} がカードデータにある`)
        assert((card!.effect ?? "").includes(row.text.slice(0, 12)), `${row.cardId} の効果文にこの文がある`)
        const parsed = parseTarget(row.text, ctx(row.nouns ?? []))
        if (row.expected === null) {
            assert(parsed === null, `${row.cardId}「${row.text}」は読めない（null）`)
            continue
        }
        assert(parsed !== null, `${row.cardId}「${row.text}」が読める`)
        assert(stable(parsed!.value) === stable(row.expected), `${row.cardId}「${row.text}」→ ${JSON.stringify(parsed!.value)}（期待 ${JSON.stringify(row.expected)}）`)
        if (row.expectedRest !== undefined) {
            assert(parsed!.rest === row.expectedRest, `${row.cardId}「${row.text}」の残りは「${row.expectedRest}」（実際 ${JSON.stringify(parsed!.rest)}）`)
        }
    }
}

console.log("=== 2. 規則の example は全てこの表で読める ===")
{
    for (const rule of TARGET_RULES) {
        const parsed = parseTarget(rule.example.text, ctx(["スピリット"]))
        assert(parsed !== null, `${rule.id} の例「${rule.example.text}」が読める`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1144）")
