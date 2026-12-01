// smoke パート1146（効果文コンパイラ ⑤ 数・期間・条件：parseAmount・parseDuration・parseCondition
// の表テスト。docs/design/EFFECT_COMPILER.md §5.6・§6 単位D）
//
// 期待値は効果文と docs/design/EFFECT_SPEC_RULES.md §2.4・docs/design/TIMED_EFFECTS.md §4 だけから
// 書いている。開発用の弾（types.ts の DEV_SETS）の実在の文だけを使い、確認用の弾は読まない
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import { parseAmount, AMOUNT_RULES, type AmountPhrase } from "../effect-compiler/phrases/amount"
import { parseDuration, DURATION_RULES_EXPORTED, type DurationPhrase } from "../effect-compiler/phrases/duration"
import { parseCondition, CONDITION_RULES, type ConditionPhrase } from "../effect-compiler/phrases/condition"
import type { Block, ParseContext } from "../effect-compiler/types"

console.log("=== 前提: 規則が §4.5 の形（id・source・example）を持つ ===")
{
    const allRules = [
        ...AMOUNT_RULES.map((r) => ({ r, part: "amount" })),
        ...DURATION_RULES_EXPORTED.map((r) => ({ r, part: "duration" })),
        ...CONDITION_RULES.map((r) => ({ r, part: "cond" })),
    ]
    for (const { r, part } of allRules) {
        assert(r.id.startsWith(`${part}.`), `${r.id} は部品.内容の形`)
        assert(r.source.length > 0, `${r.id} に出典がある`)
        assert(r.example.cardId.length > 0 && r.example.text.length > 0, `${r.id} に実在カードの例がある`)
    }
    // example のカードはすべて開発用の弾
    const devIds = new Set<string>()
    for (const [set, cs] of loadCardsBySet()) {
        if (/^(BS0[1-9]|BS1[0-5]|SD0[1-6]|STARTER)$/.test(set)) for (const c of cs) devIds.add(c.cardId)
    }
    for (const { r } of allRules) {
        assert(devIds.has(r.example.cardId), `${r.id} の例 ${r.example.cardId} は開発用の弾`)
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

type Row<T> = { cardId: string; text: string; expected: T | null; expectedRest?: string }

// --- 数（parseAmount）：期待する AmountPhrase は手書きデータのアクションの欄と同じ欄名・値 ---
const AMOUNT_ROWS: Row<AmountPhrase>[] = [
    // 「〜N枚につき」（手書きデータの countCounter）
    { cardId: "BS15-004", text: "相手のフィールドのスピリット/ネクサスの色1色につき、コアが1個しか置かれていない相手のスピリット1体を破壊する。", expected: { countCounter: "opponentFieldColors" }, expectedRest: "コアが1個しか置かれていない相手のスピリット1体を破壊する。" },
    { cardId: "BS03-030", text: "自分のフィールドにあるネクサス1つにつき、コア1個をこのスピリット上に置く。", expected: { countCounter: "ownNexuses" }, expectedRest: "コア1個をこのスピリット上に置く。" },
    { cardId: "BS01-X04", text: "お互いのネクサス1つにつき、このスピリットをBP+1000する。", expected: { countCounter: "allNexuses" }, expectedRest: "このスピリットをBP+1000する。" },
    { cardId: "BS02-103", text: "系統：「武装」を持つ自分のスピリット1体につき、ボイドからコア1個を自分のリザーブに置く。", expected: { countCounter: { ownFamily: "武装" } }, expectedRest: "ボイドからコア1個を自分のリザーブに置く。" },
    { cardId: "BS09-024", text: "系統：「剣獣」/「巨獣」を持つ自分のスピリット1体につき、コア1個をこのスピリット上に置く。", expected: { countCounter: { ownFamily: ["剣獣", "巨獣"] } }, expectedRest: "コア1個をこのスピリット上に置く。" },
    { cardId: "BS03-136", text: "【光芒】を持つ自分のスピリット1体につき、自分はデッキから1枚ドローする。", expected: { countCounter: { ownKeyword: "kobo" } }, expectedRest: "自分はデッキから1枚ドローする。" },
    { cardId: "BS01-016", text: "相手の回復状態のスピリット1体につき、このスピリットをBP+1000する。", expected: { countCounter: "readyEnemies" }, expectedRest: "このスピリットをBP+1000する。" },
    { cardId: "BS01-128", text: "相手の疲労状態のスピリット1体につき1枚、自分はデッキからカードをドローする。", expected: { countCounter: "exhaustedEnemies" }, expectedRest: "1枚、自分はデッキからカードをドローする。" },
    { cardId: "BS03-128", text: "疲労状態の自分のスピリット1体につき、ボイドからコア1個を自分のリザーブに置く。", expected: { countCounter: "ownExhausted" }, expectedRest: "ボイドからコア1個を自分のリザーブに置く。" },
    { cardId: "BS05-X20", text: "疲労状態のスピリット1体につき、ボイドからコア1個をこのスピリット上に置く。", expected: { countCounter: "allExhausted" }, expectedRest: "ボイドからコア1個をこのスピリット上に置く。" },
    { cardId: "BS09-080", text: "疲労状態の相手のネクサス1つにつき、【転召】を持たない相手のスピリット1体を破壊する。", expected: { countCounter: "restedEnemyNexuses" }, expectedRest: "【転召】を持たない相手のスピリット1体を破壊する。" },
    { cardId: "BS01-138", text: "相手の手札1枚につき、自分はデッキから1枚ドローする。", expected: { countCounter: "opponentHand" }, expectedRest: "自分はデッキから1枚ドローする。" },
    { cardId: "BS11-052", text: "このスピリットのシンボル1つにつき、相手のスピリット上のコア1個を相手のリザーブに置く。", expected: { countCounter: "selfSymbols" }, expectedRest: "相手のスピリット上のコア1個を相手のリザーブに置く。" },
    { cardId: "BS01-X03", text: "このスピリット以外の自分のスピリット1体につき、ボイドからコア1個をこのスピリット上に置く。", expected: { countCounter: "ownOtherSpirits" }, expectedRest: "ボイドからコア1個をこのスピリット上に置く。" },
    { cardId: "BS10-029", text: "自分の合体スピリット1体につき、相手のスピリット1体を疲労させる。", expected: { countCounter: "ownCombinedSpirits" }, expectedRest: "相手のスピリット1体を疲労させる。" },
    { cardId: "BS02-035", text: "このスピリット上に置かれたコア1個につきコア1個を自分のリザーブに置く。", expected: { countCounter: "selfCoresAtDestruction" }, expectedRest: "コア1個を自分のリザーブに置く。" },
    { cardId: "BS02-099", text: "破壊したスピリットのコスト1につき、コア1個を自分のリザーブに置く。", expected: { countCounter: "lastCost" }, expectedRest: "コア1個を自分のリザーブに置く。" },
    { cardId: "BS01-072", text: "自分のリザーブにあるコア1個につき、このスピリットをBP+1000する。", expected: { countCounter: "ownReserve" }, expectedRest: "このスピリットをBP+1000する。" },
    { cardId: "BS14-031", text: "自分のリザーブのコア1個につき、このスピリットをBP+1000する。", expected: { countCounter: "ownReserve" }, expectedRest: "このスピリットをBP+1000する。" },
    { cardId: "BS04-094", text: "その破棄したカード1枚につき、相手のスピリット1体のコア1個を相手のトラッシュに置く。", expected: { countCounter: "lastMoved" }, expectedRest: "相手のスピリット1体のコア1個を相手のトラッシュに置く。" },
    { cardId: "BS11-036", text: "オープンしたカード1枚につき、自分はデッキから1枚ドローする。", expected: { countCounter: "lastMoved" }, expectedRest: "自分はデッキから1枚ドローする。" },
    { cardId: "BS02-108", text: "手元に置いたカード1枚につき、自分はデッキから1枚ドローする。", expected: { countCounter: "lastMoved" }, expectedRest: "自分はデッキから1枚ドローする。" },
    { cardId: "BS03-146", text: "その破棄したネクサスカード1枚につき、自分はデッキから1枚ドローする。", expected: { countCounter: "lastMoved" }, expectedRest: "自分はデッキから1枚ドローする。" },
    // 「〜につき」でない数
    { cardId: "BS01-115", text: "3個までを、自分のスピリット1体に置き、デッキから1枚ドローする。", expected: { count: 3, upTo: true }, expectedRest: "を、自分のスピリット1体に置き、デッキから1枚ドローする。" },
    { cardId: "BS01-036", text: "2体までを疲労させる。", expected: { count: 2, upTo: true }, expectedRest: "を疲労させる。" },
    { cardId: "BS04-114", text: "好きなだけ破壊する。", expected: { count: "any" }, expectedRest: "破壊する。" },
    { cardId: "BS01-120", text: "すべてを破壊する。", expected: { all: true }, expectedRest: "を破壊する。" },
    { cardId: "BS01-117", text: "2枚ドローする。", expected: { count: 2 }, expectedRest: "ドローする。" },
    // 読めないはずの文（推測しない）
    { cardId: "BS02-076", text: "破壊したスピリット1体につき1枚ドローする。", expected: null }, // 手書きが lastMoved と lastDestroyedCount に割れている
    { cardId: "BS15-X06", text: "このスピリットのLv1につき5枚破棄し、", expected: null }, // 手書きが selfLevel と burstEventCost に割れている
]

// --- 期間（parseDuration）：期待する DurationPhrase は手書きデータの timedEffect の duration 欄と同じ値 ---
const DURATION_ROWS: Row<DurationPhrase>[] = [
    { cardId: "BS01-055", text: "このターンの間、自分のスピリットすべてをBP+1000する。", expected: { duration: "turn" }, expectedRest: "自分のスピリットすべてをBP+1000する。" },
    { cardId: "BS01-145", text: "このターン中、ブロックしている自分のスピリットすべてをBP+3000する。", expected: { duration: "turn" }, expectedRest: "ブロックしている自分のスピリットすべてをBP+3000する。" },
    { cardId: "BS07-074", text: "このバトルの間、系統：「剣獣」を持つ自分のスピリット1体をBP+2000する。", expected: { duration: "battle" }, expectedRest: "系統：「剣獣」を持つ自分のスピリット1体をBP+2000する。" },
    { cardId: "BS12-037", text: "そのバトルの間、そのスピリットのLv1/Lv2/Lv3BPを2000として扱う。", expected: { duration: "battle" }, expectedRest: "そのスピリットのLv1/Lv2/Lv3BPを2000として扱う。" },
    // 期間の語が無ければ { kind: "unwritten" }（バトルかどうかは lower が見出しで決める。TIMED_EFFECTS §4）
    { cardId: "BS01-004", text: "このスピリットをBP+2000する。", expected: { kind: "unwritten" }, expectedRest: "このスピリットをBP+2000する。" },
    // 読めないはずの文（推測しない）
    { cardId: "BS01-109", text: "そのターンの間のみBP+1000する。", expected: null }, // 手書きデータに duration 欄が無い（aura）
    { cardId: "BS06-034", text: "自分のライフが3以下の間、このスピリットをBP+3000する。", expected: null }, // 「の間」だが期間でなく条件（parseCondition が読む）
]

// --- 条件（parseCondition）：期待する ConditionPhrase は手書きデータの condition 欄と同じ欄名・値 ---
const CONDITION_ROWS: Row<ConditionPhrase>[] = [
    { cardId: "BS14-004", text: "自分のバーストをセットしているとき、相手のネクサス1つを破壊する。", expected: { ownBurstSet: true }, expectedRest: "相手のネクサス1つを破壊する。" },
    { cardId: "BS15-065", text: "相手がバーストをセットしているとき、相手のスピリット1体を疲労させる。", expected: { opponentBurstSet: true }, expectedRest: "相手のスピリット1体を疲労させる。" },
    { cardId: "BS12-X05", text: "自分のライフが5以下のとき、ボイドからコア1個を自分のライフに置く。", expected: { ownLifeAtMost: 5 }, expectedRest: "ボイドからコア1個を自分のライフに置く。" },
    { cardId: "BS06-034", text: "自分のライフが3以下の間、このスピリットをBP+3000する。", expected: { ownLifeAtMost: 3 }, expectedRest: "このスピリットをBP+3000する。" },
    { cardId: "BS04-018", text: "自分の手札が10枚以上のとき、相手のスピリット1体を相手の手札に戻す。", expected: { ownHandAtLeast: 10 }, expectedRest: "相手のスピリット1体を相手の手札に戻す。" },
    { cardId: "BS08-050", text: "相手の手札が6枚以上のとき、相手は手札を3枚になるように破棄する。", expected: { opponentHandAtLeast: 6 }, expectedRest: "相手は手札を3枚になるように破棄する。" },
    { cardId: "BS03-056", text: "自分のフィールドに緑のスピリットがいるとき、ボイドからコア1個をこのスピリット上に置く。", expected: { ownSpiritMatches: { color: "green" } }, expectedRest: "ボイドからコア1個をこのスピリット上に置く。" },
    { cardId: "BS01-079", text: "自分のフィールドに緑のスピリットがいる間、このスピリットをBP+1000する。", expected: { hasOwnColorSpirit: "green" }, expectedRest: "このスピリットをBP+1000する。" },
    { cardId: "BS03-065", text: "自分のフィールドに緑のネクサスがあるとき、ボイドからコア1個をこのスピリット上に置く。", expected: { ownFieldHasColorNexus: "green" }, expectedRest: "ボイドからコア1個をこのスピリット上に置く。" },
    { cardId: "BS02-060", text: "自分のフィールドに黄のスピリットとネクサスが合計3つ以上あるとき、このターンの間、自分のスピリットすべてはコスト2のスピリットとしても扱う。", expected: { ownColorTotalAtLeast: { color: "yellow", count: 3 } }, expectedRest: "このターンの間、自分のスピリットすべてはコスト2のスピリットとしても扱う。" },
    { cardId: "BS04-085", text: "自分のフィールドに系統：「四道」を持つスピリットが3体以上いる間、相手はスピリットを召喚するとき、1コスト余分に支払わなければならない。", expected: { ownFamilyCountAtLeast: { family: "四道", count: 3 } }, expectedRest: "相手はスピリットを召喚するとき、1コスト余分に支払わなければならない。" },
    { cardId: "BS04-049", text: "自分のフィールドに黄のスピリットが3体以上いる間、自分のマジックカードすべてに軽減シンボル[黄]を与える。", expected: { ownColorSpiritsAtLeast: { color: "yellow", count: 3 } }, expectedRest: "自分のマジックカードすべてに軽減シンボル[黄]を与える。" },
    // 読めないはずの文（推測しない）
    { cardId: "BS14-009", text: "自分のバーストをセットしている間、このスピリットをBP+4000する。", expected: null }, // 手書きが hasOwnBurstSet と ownBurstSet:true に割れている
    { cardId: "BS04-050", text: "自分のフィールドに白のシンボルが3つ以上あり、このターン相手が1回もアタックしてこなかったとき、自分はデッキから1枚ドローする。", expected: null }, // 複合条件（ownSymbolColorAtLeast＋noAttacksThisTurn）はこの単位の範囲外
]

function runTable<T>(name: string, rows: Row<T>[], parse: (text: string) => { value: T; rest: string } | null): void {
    console.log(`=== ${name} ===`)
    const cards = new Map([...loadCardsBySet().values()].flat().map((c) => [c.cardId, c]))
    for (const row of rows) {
        const card = cards.get(row.cardId)
        assert(card !== undefined, `${row.cardId} がカードデータにある`)
        assert((card!.effect ?? "").includes(row.text.slice(0, 12)), `${row.cardId} の効果文にこの文がある`)
        const parsed = parse(row.text)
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

runTable("1. 表：数（実在の文 → 期待する AmountPhrase）", AMOUNT_ROWS, (t) => parseAmount(t, ctx()))
runTable("2. 表：期間（実在の文 → 期待する DurationPhrase）", DURATION_ROWS, (t) => parseDuration(t, ctx()))
runTable("3. 表：条件（実在の文 → 期待する ConditionPhrase）", CONDITION_ROWS, (t) => parseCondition(t, ctx()))

console.log("=== 4. 規則の example は全てこの表の部品で読める ===")
{
    for (const rule of AMOUNT_RULES) {
        const parsed = parseAmount(rule.example.text, ctx())
        assert(parsed !== null, `${rule.id} の例「${rule.example.text}」が読める`)
    }
    for (const rule of DURATION_RULES_EXPORTED) {
        const parsed = parseDuration(rule.example.text, ctx())
        assert(parsed !== null && parsed.value !== null, `${rule.id} の例「${rule.example.text}」が読める`)
    }
    for (const rule of CONDITION_RULES) {
        const parsed = parseCondition(rule.example.text, ctx())
        assert(parsed !== null, `${rule.id} の例「${rule.example.text}」が読める`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1146）")
