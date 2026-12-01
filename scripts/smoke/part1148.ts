// smoke パート1148（効果文コンパイラ ⑤ 動詞：parseDestroy・parseBp・parseDraw・parseExhaustRefresh・
// parseCores・parseReturnCard・parseDiscard と verbs/index の parseVerb の表テスト。
// docs/design/EFFECT_COMPILER.md §4.3・§5.6・§6 単位F・M1）
//
// 期待値は効果文と開発用の弾（types.ts の DEV_SETS）の手書きデータの欄だけから書いている。
// 確認用の弾は読まない。比べるときは normalize.ts の normalizeEffect を通す（§5.1 と同じ方法。
// refresh の count:1 は手書きで省略されるが、normalize が同じ扱いにする）
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import type { EffectAction } from "../../server/src/type"
import type { Block, ParseContext } from "../effect-compiler/types"
import { VERB_RULES, parseVerb, tryVerbs } from "../effect-compiler/verbs/index"
import { normalizeEffect } from "../effect-compiler/normalize"

console.log("=== 前提: 規則が §4.5 の形（id・source・example）を持つ ===")
{
    for (const r of VERB_RULES) {
        assert(r.id.startsWith("verb."), `${r.id} は部品.内容の形`)
        assert(r.source.length > 0, `${r.id} に出典がある`)
        assert(r.example.cardId.length > 0 && r.example.text.length > 0, `${r.id} に実在カードの例がある`)
    }
    // example のカードはすべて開発用の弾で、その効果文に例の文が載っている
    const devCards = new Map<string, string>()
    for (const [set, cs] of loadCardsBySet()) {
        if (/^(BS0[1-9]|BS1[0-5]|SD0[1-6]|STARTER)$/.test(set)) for (const c of cs) devCards.set(c.cardId, c.effect)
    }
    for (const r of VERB_RULES) {
        const effect = devCards.get(r.example.cardId)
        assert(effect !== undefined, `${r.id} の例 ${r.example.cardId} は開発用の弾`)
        assert(effect!.includes(r.example.text), `${r.id} の例の文は ${r.example.cardId} の効果文に載っている`)
    }
}

function ctx(nouns: string[] = []): ParseContext {
    return { block: {} as Block, nouns }
}

// 欄の並び順に依存せず比べる（手書きデータの欄の形と同じ値であることだけを見る）
function stable(v: unknown): string {
    if (v === null || typeof v !== "object") return JSON.stringify(v)
    if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`
}

// normalizeEffect は EffectDef を受ける形なので、action だけを包んで通す（§5.1 と同じ正規化）
function normAction(action: EffectAction): string {
    const wrapper = normalizeEffect({ id: "t", kind: "magic", action } as never) as unknown as { action: unknown }
    return stable(wrapper.action)
}

type Row = { cardId: string; text: string; expected: EffectAction | null }

const ROWS: Row[] = [
    // --- 破壊する（destroy。side 省略＝相手・count 必須・「破壊できる」も同じ欄） ---
    { cardId: "BS01-121", text: "BP4000以下のスピリット1体を破壊する。", expected: { type: "destroy", filter: { maxBp: 4000 }, count: 1, anySide: true } },
    { cardId: "BS01-011", text: "ネクサス1つを破壊する。", expected: { type: "destroy", nexus: "only", anySide: true, count: 1 } },
    { cardId: "BS01-120", text: "ネクサスすべてを破壊する。", expected: { type: "destroy", nexus: "only", count: 0, all: true, side: "both" } },
    { cardId: "BS01-040", text: "自分か相手の疲労状態のスピリット1体を破壊する。", expected: { type: "destroy", anySide: true, filter: { rested: true }, count: 1 } },
    { cardId: "BS01-017", text: "BP2000以下のスピリット1体を破壊できる。", expected: { type: "destroy", filter: { maxBp: 2000 }, count: 1, anySide: true } },
    // 読めない形は null（「コアがN個」の対象軸は phrases/target.ts に規則が無い。受動形は対象が読めない）
    { cardId: "BS05-001", text: "コアが1個の相手のスピリット1体を破壊する。", expected: null },
    { cardId: "BS02-050", text: "このスピリットは、バトル終了時に破壊される。", expected: null },
    // --- BP+N する（timedEffect。期間の語が無ければここでは決めず null） ---
    { cardId: "BS01-133", text: "このターンの間、スピリット1体をBP+2000する。", expected: { type: "timedEffect", content: [{ type: "bp", amount: 2000 }], duration: "turn", side: "both" } },
    { cardId: "BS01-137", text: "このターンの間、スピリット1体を、相手の疲労状態のスピリット1体につきBP+1000する。", expected: { type: "timedEffect", content: [{ type: "bp", amount: 1000, amountCounter: "exhaustedEnemies" }], duration: "turn", side: "both" } },
    { cardId: "BS01-145", text: "このターン中、ブロックしている自分のスピリットすべてをBP+3000する。", expected: { type: "timedEffect", content: [{ type: "bp", amount: 3000 }], duration: "turn", all: true, side: "own", filter: { blocking: true } } },
    { cardId: "BS07-074", text: "このバトルの間、系統：「剣獣」を持つ自分のスピリット1体をBP+2000する。", expected: { type: "timedEffect", content: [{ type: "bp", amount: 2000 }], duration: "battle", side: "own", filter: { family: "剣獣" } } },
    { cardId: "BS01-004", text: "このスピリットをBP+2000する。", expected: null },
    // --- デッキからN枚ドローする（draw） ---
    { cardId: "BS01-030", text: "自分はデッキから1枚ドローする。", expected: { type: "draw", count: 1 } },
    { cardId: "BS01-042", text: "自分はデッキから3枚ドローする。", expected: { type: "draw", count: 3 } },
    { cardId: "BS03-136", text: "【光芒】を持つ自分のスピリット1体につき、自分はデッキから1枚ドローする。", expected: { type: "draw", count: 1, countCounter: { ownKeyword: "kobo" } } },
    // 「ドローの枚数を+N枚する」は手書きが step+draw と drawStepBonus に割れるため読まない（未対応）
    { cardId: "BS05-014", text: "ドローの枚数を+1枚する。", expected: null },
    { cardId: "BS02-009", text: "自分か相手のフィールドにあるネクサスが破壊されたとき、破壊されたネクサス1つにつき、自分はデッキから1枚ドローする。", expected: null },
    // --- 疲労させる（exhaust） ---
    { cardId: "BS01-063", text: "相手のスピリット1体を疲労させる。", expected: { type: "exhaust", count: 1 } },
    { cardId: "BS01-036", text: "スピリット2体までを疲労させる。", expected: { type: "exhaust", count: 2, anySide: true, upTo: true } },
    { cardId: "BS14-028", text: "コスト3以下のスピリットすべてを疲労させる。", expected: { type: "exhaust", count: 1, all: true, anySide: true, filter: { cost: { max: 3 } } } },
    { cardId: "BS06-100", text: "相手は、相手のスピリット2体を疲労させる。", expected: { type: "exhaust", count: 2, chooserIsTarget: true } },
    { cardId: "BS02-066", text: "相手のスピリット1体を疲労させることができる。", expected: { type: "exhaust", count: 1 } },
    { cardId: "BS01-047", text: "BPを比べ相手のスピリットだけを破壊したとき、相手のスピリット1体を疲労させる。", expected: null },
    // --- 回復させる（refresh。「このスピリットは回復する」は target:"self"） ---
    { cardId: "BS02-102", text: "自分のスピリット1体を回復させる。", expected: { type: "refresh" } },
    { cardId: "BS02-061", text: "自分の黄のスピリット1体を回復させる。", expected: { type: "refresh", filter: { color: "yellow" } } },
    { cardId: "BS04-103", text: "系統：「巨獣」/「甲獣」を持つ自分のスピリット3体を回復させる。", expected: { type: "refresh", count: 3, filter: { family: ["巨獣", "甲獣"] } } },
    { cardId: "BS02-106", text: "コスト2のスピリットすべてを回復させる。", expected: { type: "refresh", all: true, anySide: true, filter: { cost: { min: 2, max: 2 } } } },
    { cardId: "BS01-071", text: "BPを比べ相手のスピリットだけを破壊したとき、このスピリットは回復する。", expected: null },
    // --- コアを置く（placeCores） ---
    { cardId: "BS01-061", text: "ボイドから、コア1個を自分のリザーブに置く。", expected: { type: "placeCores", from: "void", to: "reserve", count: 1 } },
    { cardId: "BS02-029", text: "ボイドからコア1個をこのスピリットに置く。", expected: { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 } },
    { cardId: "BS04-059", text: "ボイドからコア1個を自分のネクサス1つの上に置く。", expected: { type: "placeCores", from: "void", to: "nexus", target: "one", count: 1 } },
    { cardId: "BS03-035", text: "ボイドからコア1個ずつを、系統：「樹魔」/「爪鳥」を持つ自分のスピリットすべての上に置く。", expected: { type: "placeCores", from: "void", to: "spirit", target: "all", count: 1, filter: { family: ["樹魔", "爪鳥"] } } },
    { cardId: "BS09-020", text: "ボイドからコア1個を自分の白のスピリットに置く。", expected: { type: "placeCores", from: "void", to: "spirit", count: 1, filter: { color: "white" } } },
    { cardId: "BS13-022", text: "ボイドから、このスピリットのLvと同じ個数のコアを自分のリザーブに置く。", expected: { type: "placeCores", from: "void", to: "reserve", count: 1, countCounter: "selfLevel" } },
    { cardId: "BS01-126", text: "リザーブから自分のライフにコア1個を置く。", expected: { type: "placeCores", from: "reserve", to: "life", count: 1 } },
    { cardId: "BS02-035", text: "ボイドから、このスピリット上に置かれたコア1個につきコア1個を自分のリザーブに置く。", expected: { type: "placeCores", from: "void", to: "reserve", count: 1, countCounter: "selfCoresAtDestruction" } },
    // 「自分のスピリット1体の上に」は手書きが target:"self" と無しに割れているため読めない
    { cardId: "BS01-065", text: "ボイドからコア1個を自分のスピリット1体の上に置く。", expected: null },
    { cardId: "BS02-057", text: "ステップ開始時、自分のトラッシュから、コア2個をこのスピリット上に置くことができる。", expected: null },
    // --- コアを取り除く（removeCores） ---
    { cardId: "BS02-017", text: "相手のスピリット1体の上に置いてあるコア1個を、相手のリザーブに置く。", expected: { type: "removeCores", count: 1 } },
    { cardId: "BS07-012", text: "相手のスピリット上のコア1個を相手のリザーブに置く。", expected: { type: "removeCores", count: 1, target: "spread" } },
    { cardId: "BS11-011", text: "相手のスピリット2体のコア1個ずつを相手のリザーブに置く。", expected: { type: "removeCores", targets: 2, count: 1 } },
    { cardId: "BS06-018", text: "相手のスピリット1体の上のコアを1個だけ残し、それ以外を相手のリザーブに置く。", expected: { type: "removeCores", targets: 1, count: "all", leaveAtLeast: 1 } },
    { cardId: "BS13-013", text: "相手のコスト3以下のスピリットすべての上のコア1個ずつを相手のリザーブに置く。", expected: { type: "removeCores", target: "all", filter: { cost: { max: 3 } }, count: 1 } },
    { cardId: "BS01-041", text: "スピリット1体の上にあるコア1個だけを残し、それ以外をその持ち主のリザーブに置く。", expected: { type: "removeCores", side: "any", targets: 1, count: "all", leaveAtLeast: 1 } },
    { cardId: "BS01-007", text: "自分のフィールド上、またはトラッシュにあるコア1個をボイドに置く。", expected: { type: "removeCores", side: "own", from: ["field", "trash"], to: "void", target: "spread", count: 1 } },
    { cardId: "BS10-020", text: "系統：「星魂」を持つ自分のスピリット1体につき、相手のスピリットのコア1個を相手のリザーブに置く。", expected: { type: "removeCores", count: 1, countCounter: { ownFamily: "星魂" }, target: "spread" } },
    { cardId: "BS06-096", text: "相手のスピリット1体の上のコアを、1つ下のLvコストと同じになるように相手のトラッシュに置く。", expected: null },
    { cardId: "SD13-002", text: "コスト3以下の自分の紫のスピリットが相手のスピリットの効果で破壊されたとき、その効果を発揮したスピリットのコアすべてを相手のトラッシュに置く。", expected: null },
    // --- 手札／デッキの上に戻す（return。デッキの上は count を書かない） ---
    { cardId: "BS01-146", text: "相手のスピリット1体を手札に戻す。", expected: { type: "return", to: "hand", count: 1 } },
    { cardId: "BS01-032", text: "このスピリットを自分の手札に戻す。", expected: { type: "return", to: "hand", target: "self", count: 1 } },
    { cardId: "BS01-090", text: "スピリット1体を、その持ち主の手札に戻す。", expected: { type: "return", to: "hand", count: 1, anySide: true } },
    { cardId: "BS01-147", text: "スピリット1体をデッキの上に戻す。", expected: { type: "return", to: "deckTop", anySide: true } },
    { cardId: "BS04-102", text: "コスト1以下のスピリットすべてを持ち主の手札に戻す。", expected: { type: "return", to: "hand", count: 1, all: true, anySide: true, filter: { cost: { max: 1 } } } },
    { cardId: "BS07-039", text: "自分のフィールドに[皇帝アンプルール]/[女帝ペンプレス]がいるとき、このスピリットは手札に戻る。", expected: null },
    // --- 破棄する（discard） ---
    { cardId: "BS01-056", text: "相手は、相手の手札1枚を破棄する。", expected: { type: "discard", from: "hand", side: "opponent", count: 1 } },
    { cardId: "BS01-062", text: "相手は手札1枚を選んで破棄する。", expected: { type: "discard", from: "hand", side: "opponent", count: 1 } },
    { cardId: "BS03-095", text: "相手の手札が4枚以上のとき、相手は手札が3枚になるようにカードを選んで破棄する。", expected: { type: "discard", from: "hand", side: "opponent", downTo: 3 } },
    { cardId: "BS08-050", text: "相手の手札が6枚以上のとき、相手は手札を3枚になるように破棄する。", expected: { type: "discard", from: "hand", side: "opponent", downTo: 3 } },
    { cardId: "BS03-073", text: "相手のデッキを上から1枚破棄する。", expected: { type: "discard", from: "deck", side: "opponent", count: 1 } },
    { cardId: "BS03-087", text: "相手のデッキを上から、このスピリット上に置かれているコア1個につき、1枚破棄する。", expected: { type: "discard", from: "deck", side: "opponent", count: 1, countCounter: "selfCoresAtDestruction" } },
    { cardId: "SD16-001", text: "系統：「闘神」を持つ自分のスピリットが相手によって破壊されたとき、相手のデッキを上から2枚破棄する。", expected: null },
]

console.log("=== 1. 動詞の表テスト（実在の文 → 期待する action。null の行も） ===")
{
    for (const row of ROWS) {
        const parsed = parseVerb(row.text, ctx())
        if (row.expected === null) {
            assert(parsed === null, `${row.cardId}「${row.text}」は読めない（推測しない）`)
        } else {
            assert(parsed !== null, `${row.cardId}「${row.text}」が読める`)
            assert(normAction(parsed!.value) === normAction(row.expected), `${row.cardId}「${row.text}」→ ${JSON.stringify(parsed!.value)} は ${JSON.stringify(row.expected)} と同じ（正規化後）`)
            assert(parsed!.rest === "" && parsed!.consumed === row.text.length, `${row.cardId} は節をちょうど読み切る`)
            assert(parsed!.rule.startsWith("verb."), `${row.cardId} の規則 id は部品.内容の形`)
        }
    }
}

console.log("=== 2. 入口の検査（0か2以上なら null。理由に規則 id） ===")
{
    // 読める節は tryVerbs でも同じ値
    const r = tryVerbs("相手のスピリット1体を疲労させる。", ctx())
    assert("parsed" in r, "読める節は tryVerbs が parsed を返す")
    // 読めない節は理由付き（lower が unparsed に書く）
    const n = tryVerbs("このスピリットは、バトル終了時に破壊される。", ctx())
    assert(!("parsed" in n) && n.reason.length > 0, "読めない節は理由付きで null")
    // 「その」の解決は ctx.nouns が空なら読めない（EFFECT_SPEC_RULES §2.1.1）
    const ref = parseVerb("そのスピリットを疲労させる。", ctx())
    assert(ref === null, "「その」は名詞句が無ければ読めない")
}

console.log("すべてのチェックに合格しました 🎉（part1148）")
