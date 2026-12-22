// 効果文コンパイラ ⑤-数（docs/design/EFFECT_COMPILER.md §6 単位D）
//
// 節の中の数の言い回しを読む PhraseParser。読めたら AmountPhrase（手書きデータのアクションの
// 権と同じ欄名・値）と残りの文字列を返し、読めなければ null を返す（推測しない）。
// 対応するのは開発用の弾（types.ts の DEV_SETS）の手書きデータに実在する形だけ。
// 「〜につき」は手書きデータの countCounter（EffectCounter）の欄の形そのまま。
// ここに無い形（「破壊したスピリット1体につき」＝lastMoved と lastDestroyedCount に割れている、
// 「このスピリットのLv1につき」＝selfLevel と burstEventCost に割れている、お互いのネクサスなど）
// はすべて null になり、節読みで unparsed になる。
import type { Parsed, ParseContext, PhraseParser } from "../types"
import type { EffectCounter, Keyword } from "../../../server/src/type"

// 手書きデータのアクションの欄の形そのまま（count・upTo・all・countCounter）。
// lower がこの値をそのまま action に入れられる
export type AmountPhrase = {
    count?: number | "any" // 「好きなだけ」は手書きデータの count:"any"（BS04-114 など）
    upTo?: true // 「N枚まで」＝0〜N（EFFECT_SPEC_RULES §2.4「〜まで」の下限は0）
    all?: true // 「すべて」
    countCounter?: EffectCounter // 「〜N枚につき」の数え方
}

// §4.5 の Rule 形。読み取りの本体は match（使う欄と読んだ文字数を返す。読めなければ null）
type Rule = {
    id: string // 部品.内容
    source: string // 出典
    example: { cardId: string; text: string } // この規則で読める実在の文（開発用の弾）
    match(text: string, ctx: ParseContext): { fields: Partial<AmountPhrase>; consumed: number } | null
}

function rule(id: string, source: string, example: { cardId: string; text: string }, re: RegExp, fields: (m: RegExpMatchArray) => Partial<AmountPhrase>): Rule {
    return {
        id,
        source,
        example,
        match(text) {
            const m = text.match(re)
            if (!m) return null
            return { fields: fields(m), consumed: m[0]!.length }
        },
    }
}

// 【キーワード名】→ 手書きデータの keyword 値。「〜につき」で開発用の弾に実在する3つだけ
const KEYWORD_WORDS: Record<string, Keyword> = {
    光芒: "kobo",
    呪撃: "jugeki",
    粉砕: "funsai",
}

// 「〜N枚につき」：数え方（EFFECT_SPEC_RULES §2.4「〜につき」＝ amount の数え方。
// ACTION_VOCABULARY「組み合わせ方」。欄の値は開発用の弾の手書きデータから数えて、
// 1通りに決まる形だけを並べてある）
//
// どの規則も N＝1 だけを読む。N≥2 の「N枚につき／N個につき」は手書きデータの
// {div:[カウンタ, N]}（EffectCounter の切り捨て除算）の形だが、開発用の弾に実例が
// 無くカウンタの対応が決められないため、読めなかったことにする（N を無視して
// 1個につきのカウンタを出すのは当てはめすぎなのでしない）
const PER_RULES: Rule[] = [
    rule("amount.perOpponentFieldColors", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 6件中6件が countCounter:\"opponentFieldColors\"", { cardId: "BS15-004", text: "相手のフィールドのスピリット/ネクサスの色1色につき、コアが1個しか置かれていない相手のスピリット1体を破壊する。" }, /^相手のフィールドのスピリット\/ネクサスの色1色につき/, () => ({ countCounter: "opponentFieldColors" })),
    rule("amount.perOwnNexuses", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 6件中6件が countCounter:\"ownNexuses\"", { cardId: "BS03-030", text: "自分のフィールドにあるネクサス1つにつき、コア1個をこのスピリット上に置く。" }, /^自分の(?:フィールドにある)?ネクサス1つにつき/, () => ({ countCounter: "ownNexuses" })),
    rule("amount.perAllNexuses", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 2件中2件が countCounter:\"allNexuses\"", { cardId: "BS01-X04", text: "お互いのネクサス1つにつき、このスピリットをBP+1000する。" }, /^お互いの(?:フィールドにある)?ネクサス1つにつき/, () => ({ countCounter: "allNexuses" })),
    {
        id: "amount.perOwnFamily",
        source: "EFFECT_SPEC_RULES §2.4（〜につき）。系統は手書きデータの countCounter {ownFamily}。/ 区切りは配列＝OR（EffectCounter の ownFamily と同じ）。開発用の弾の手書き 15件以上すべて",
        example: { cardId: "BS02-103", text: "系統：「武装」を持つ自分のスピリット1体につき、ボイドからコア1個を自分のリザーブに置く。" },
        match(text) {
            const m = text.match(/^系統：「([^」]+)」(?:\/「([^」]+)」)*を持つ(?:自分の|フィールドにいる)スピリット1体につき/)
            if (!m) return null
            const families = [...m[0].matchAll(/「([^」]+)」/g)].map((x) => x[1]!)
            return { fields: { countCounter: { ownFamily: families.length === 1 ? families[0]! : families } }, consumed: m[0].length }
        },
    },
    {
        id: "amount.perOwnKeyword",
        source: "EFFECT_SPEC_RULES §2.4（〜につき）。キーワードは手書きデータの countCounter {ownKeyword}。開発用の弾の手書き 3件（光芒・呪撃・粉砕）",
        example: { cardId: "BS03-136", text: "【光芒】を持つ自分のスピリット1体につき、自分はデッキから1枚ドローする。" },
        match(text) {
            const m = text.match(/^【([^】]+)】を持つ自分のスピリット1体につき/)
            if (!m) return null
            const value = KEYWORD_WORDS[m[1]!]
            if (value === undefined) return null // 名前が対応表に無ければ読めない
            return { fields: { countCounter: { ownKeyword: value } }, consumed: m[0].length }
        },
    },
    rule("amount.perReadyEnemies", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 2件中2件が countCounter:\"readyEnemies\"", { cardId: "BS01-016", text: "相手の回復状態のスピリット1体につき、このスピリットをBP+1000する。" }, /^相手の回復状態のスピリット1体につき/, () => ({ countCounter: "readyEnemies" })),
    rule("amount.perExhaustedEnemies", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 1件が countCounter:\"exhaustedEnemies\"", { cardId: "BS01-128", text: "相手の疲労状態のスピリット1体につき1枚、自分はデッキからカードをドローする。" }, /^相手の疲労状態のスピリット1体につき/, () => ({ countCounter: "exhaustedEnemies" })),
    rule("amount.perOwnExhausted", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 1件が countCounter:\"ownExhausted\"", { cardId: "BS03-128", text: "疲労状態の自分のスピリット1体につき、ボイドからコア1個を自分のリザーブに置く。" }, /^疲労状態の自分のスピリット1体につき/, () => ({ countCounter: "ownExhausted" })),
    rule("amount.perAllExhausted", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 1件が countCounter:\"allExhausted\"", { cardId: "BS05-X20", text: "疲労状態のスピリット1体につき、ボイドからコア1個をこのスピリット上に置く。" }, /^疲労状態のスピリット1体につき/, () => ({ countCounter: "allExhausted" })),
    rule("amount.perRestedEnemyNexuses", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 1件が countCounter:\"restedEnemyNexuses\"", { cardId: "BS09-080", text: "疲労状態の相手のネクサス1つにつき、【転召】を持たない相手のスピリット1体を破壊する。" }, /^疲労状態の相手のネクサス1つにつき/, () => ({ countCounter: "restedEnemyNexuses" })),
    rule("amount.perOpponentHand", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 2件中2件が countCounter:\"opponentHand\"", { cardId: "BS01-138", text: "相手の手札1枚につき、自分はデッキから1枚ドローする。" }, /^相手の手札1枚につき/, () => ({ countCounter: "opponentHand" })),
    rule("amount.perSelfSymbols", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 2件中2件が countCounter:\"selfSymbols\"", { cardId: "BS11-052", text: "このスピリットのシンボル1つにつき、相手のスピリット上のコア1個を相手のリザーブに置く。" }, /^このスピリットのシンボル1つにつき/, () => ({ countCounter: "selfSymbols" })),
    rule("amount.perOwnOtherSpirits", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 1件が countCounter:\"ownOtherSpirits\"", { cardId: "BS01-X03", text: "このスピリット以外の自分のスピリット1体につき、ボイドからコア1個をこのスピリット上に置く。" }, /^このスピリット以外の自分のスピリット1体につき/, () => ({ countCounter: "ownOtherSpirits" })),
    rule("amount.perOwnCombinedSpirits", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 1件が countCounter:\"ownCombinedSpirits\"", { cardId: "BS10-029", text: "自分の合体スピリット1体につき、相手のスピリット1体を疲労させる。" }, /^自分の合体スピリット1体につき/, () => ({ countCounter: "ownCombinedSpirits" })),
    rule("amount.perSelfCoresAtDestruction", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 2件中2件が countCounter:\"selfCoresAtDestruction\"（どちらも破壊時の効果）", { cardId: "BS02-035", text: "このスピリット上に置かれたコア1個につきコア1個を自分のリザーブに置く。" }, /^このスピリット上に置かれ(?:た|ている)コア1個につき/, () => ({ countCounter: "selfCoresAtDestruction" })),
    rule("amount.perLastCost", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 1件が countCounter:\"lastCost\"", { cardId: "BS02-099", text: "破壊したスピリットのコスト1につき、コア1個を自分のリザーブに置く。" }, /^破壊したスピリットのコスト1につき/, () => ({ countCounter: "lastCost" })),
    rule("amount.perOwnReserve", "EFFECT_SPEC_RULES §2.4（〜につき）。開発用の弾の手書き 3件中3件が countCounter:\"ownReserve\"", { cardId: "BS01-072", text: "自分のリザーブにあるコア1個につき、このスピリットをBP+1000する。" }, /^自分のリザーブ(?:にある|の)コア1個につき/, () => ({ countCounter: "ownReserve" })),
    rule("amount.perLastMoved", "EFFECT_SPEC_RULES §2.4（〜につき）。直前に動いたカードの枚数は手書きデータの countCounter:\"lastMoved\"。開発用の弾の「〜たカードN枚につき」7件中7件（破棄・オープン・手元に置き・破壊のカード枚数。スピリットの体数は lastMoved と lastDestroyedCount に割れているため含めない）", { cardId: "BS04-094", text: "その破棄したカード1枚につき、相手のスピリット1体のコア1個を相手のトラッシュに置く。" }, /^(?:その|この効果で)?(?:破棄し|オープンし|手元に置い)た(?:ネクサス|マジック)?カード1枚につき/, () => ({ countCounter: "lastMoved" })),
]

// 「〜につき」でない数
const COUNT_RULES: Rule[] = [
    rule("amount.all", "EFFECT_SPEC_RULES §2（すべて。手書きデータの all:true）", { cardId: "BS01-120", text: "すべてを破壊する。" }, /^すべて/, () => ({ all: true })),
    rule("amount.any", "EFFECT_SPEC_RULES §2.4（好きなだけ。手書きデータの count:\"any\"。開発用の弾の 4件中4件）", { cardId: "BS04-114", text: "好きなだけ破壊する。" }, /^好きなだけ/, () => ({ count: "any" })),
    rule("amount.upTo", "EFFECT_SPEC_RULES §2.4（N枚まで＝0〜N。下限は0。手書きデータの count:N, upTo:true。開発用の弾の 11件中10件。BS02-024 の removeCores は count:\"any\", anyMax:N だが action が違うだけで語の意味は同じ）", { cardId: "BS01-115", text: "3個までを、自分のスピリット1体に置き、デッキから1枚ドローする。" }, /^(\d+)(?:枚|個|体|つ)まで/, (m) => ({ count: Number(m[1]), upTo: true })),
    rule("amount.count", "EFFECT_SPEC_RULES §2（N枚・N個・N体。手書きデータの count）", { cardId: "BS01-117", text: "2枚ドローする。" }, /^(\d+)(?:枚|個|体|つ)(?!(?:につき|まで))/, (m) => ({ count: Number(m[1]) })),
]

export const AMOUNT_RULES: Rule[] = [...PER_RULES, ...COUNT_RULES]

// BS16 以降の追加規則（part1146 の BS01〜15 例チェック対象外として分離）
export const EXTENDED_AMOUNT_RULES: Rule[] = [
    rule(
        "amount.perOwnTegamotoAccel",
        "BS35〜39（BS37-015・BS37-020 等）の機械集計：「自分の手元の【アクセル】を持つスピリットカード1枚につき」は countCounter:{ownTegamotoCards:{cardType:\"spirit\", hasAccel:true}} の1通り",
        { cardId: "BS37-015", text: "自分の手元の【アクセル】を持つスピリットカード1枚につき、相手のスピリットのコア1個を相手のリザーブに置く。" },
        /^自分の手元の【アクセル】を持つスピリットカード1枚につき/,
        () => ({ countCounter: { ownTegamotoCards: { cardType: "spirit", hasAccel: true } } }),
    ),
]

// 節の中の数を読む。規則が2つ当たったら null（先に書いた規則を勝たせない。§4.3）
export const parseAmount: PhraseParser<AmountPhrase> = (text: string, ctx: ParseContext): Parsed<AmountPhrase> | null => {
    const hits = [...AMOUNT_RULES, ...EXTENDED_AMOUNT_RULES].map((r) => ({ r, m: r.match(text, ctx) })).filter((h) => h.m !== null)
    if (hits.length > 1) return null
    if (hits.length === 0) return null
    const { r, m } = hits[0]!
    const phrase: AmountPhrase = { ...m!.fields }
    // 数の語の直後の読点は数の終わりの印として読み飛ばす（「〜1枚につき、」など）
    const rest = text.slice(m!.consumed).replace(/^、/, "")
    return { value: phrase, rest, consumed: text.length - rest.length, rule: r.id }
}
