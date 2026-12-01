// 効果文コンパイラ ⑤-対象の言い回し（docs/design/EFFECT_COMPILER.md §6 単位C）
//
// 節の先頭に来る対象の言い回しを読む PhraseParser。読めたら TargetPhrase（手書きデータの
// アクションの欄と同じ欄名・値）と残りの文字列を返し、読めなければ null を返す（推測しない）。
// 対応するのは開発用の弾（types.ts の DEV_SETS）の手書きデータに実在する形だけ。
// ここに無い形（アルティメット・ブレイヴ対象・コスト未満・コア数の軸・【キーワード】を持つ・
// カード名による指定など）はすべて null になり、単位E/F の節読みで unparsed になる。
import type { Parsed, ParseContext, PhraseParser } from "../types"
import type { TargetFilter } from "../../../server/src/types/targetFilter"

// 手書きデータのアクションの欄の形そのまま（陣営・数・filter）。lower がこの値をそのまま
// action に入れられる。ref だけは action の欄ではなく「その」の解決結果（EFFECT_SPEC_RULES §2.1.1
// の target.ref = prevClause）で、lower が前の節の名詞句へ解決する
export type TargetPhrase = {
    side?: "own" | "both" // 省略＝相手（destroy/exhaust/return などの side 欄と同じ）
    anySide?: true // 陣営を書かない文（「BP2000以下のスピリット1体を」）
    all?: true // 「すべて」
    count?: number // 「N体」「Nつ」
    upTo?: true // 「N体まで」
    target?: "self" // 「このスピリット」（EFFECT_SPEC_RULES §2.1 の target.ref = source）
    ref?: "prevClause" // 「そのスピリット」（直前の節の名詞句。ctx.nouns が空なら読めない）
    nexus?: "only" // 「ネクサス」（destroy/return の nexus 欄）
    filter?: Pick<TargetFilter, "maxBp" | "minBp" | "color" | "family" | "cost" | "rested" | "refreshed" | "combined" | "excludeSelf">
}

// §4.5 の Rule 形。読み取りの本体は match（使う欄と読んだ文字数を返す。読めなければ null）
type Rule = {
    id: string // 部品.内容
    source: string // 出典
    example: { cardId: string; text: string } // この規則で読める実在の文（開発用の弾）
    match(text: string, ctx: ParseContext): { fields: Partial<TargetPhrase>; consumed: number; done?: boolean } | null
}

const COLOR_WORDS: Record<string, NonNullable<TargetFilter["color"]>> = {
    赤: "red",
    紫: "purple",
    緑: "green",
    白: "white",
    黄: "yellow",
    青: "blue",
}

function rule(id: string, source: string, example: { cardId: string; text: string }, re: RegExp, fields: (m: RegExpMatchArray) => Partial<TargetPhrase>): Rule {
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

// 節の先頭から繰り返し読める修飾語（BP・コスト・色・系統・状態・陣営・「この」「その」）。
// 先頭同士が重ならないように lookahead で分ける（2つ当たったら parseTarget は null を返す）
const SEGMENT_RULES: Rule[] = [
    {
        id: "target.self",
        source: "EFFECT_SPEC_RULES §2.1（「このスピリット」＝ target.ref = source。手書きデータの target:\"self\"・count:1 は開発用の弾の 16件中16件）",
        example: { cardId: "BS05-007", text: "このスピリットを疲労させることで、このスピリット上のコアすべてを指定場所に置いたものとして扱う。" },
        match(text) {
            const m = text.match(/^この(?:スピリット|ネクサス|ブレイヴ)(?!以外の)上?([をに])/)
            if (!m) return null
            return { fields: { target: "self", count: 1 }, consumed: m[0].length, done: true }
        },
    },
    {
        id: "target.selfExclude",
        source: "EFFECT_SPEC_RULES §2.1（「〜以外の」＝ filter.excludeSource。手書きデータでは filter.excludeSelf）",
        example: { cardId: "BS01-066", text: "このスピリット以外のスピリット1体の上にコア1個を置く。" },
        match(text) {
            const m = text.match(/^この(?:スピリット|ネクサス|ブレイヴ)以外の/)
            if (!m) return null
            return { fields: { filter: { excludeSelf: true } }, consumed: m[0].length }
        },
    },
    {
        id: "target.prevClause",
        source: "EFFECT_SPEC_RULES §2.1.1（「その」は直前の節の名詞句に解決。候補が無ければ推測せず読めない。手書きデータの count:1 は開発用の弾の 5件中5件）",
        example: { cardId: "BS01-037", text: "疲労状態の相手のスピリット1体を指定し、そのスピリットにアタックできる。" },
        match(text, ctx) {
            const m = text.match(/^その(?:スピリット|ネクサス|ブレイヴ)(?!以外の)上?([をに])/)
            if (!m) return null
            if (ctx.nouns.length === 0) return null // 受ける名詞句が決まらなければ読めない
            return { fields: { ref: "prevClause", count: 1 }, consumed: m[0].length, done: true }
        },
    },
    rule("filter.maxBp", "EFFECT_SPEC_RULES §2（BP の上限。手書きデータの filter.maxBp）", { cardId: "BS01-017", text: "BP2000以下のスピリット1体を破壊できる。" }, /^BP(\d+)以下の/, (m) => ({ filter: { maxBp: Number(m[1]) } })),
    rule("filter.minBp", "EFFECT_SPEC_RULES §2（BP の下限。手書きデータの filter.minBp）", { cardId: "BS04-081", text: "BP6000以上の自分のスピリットすべては、BPを比べ相手のスピリットに破壊されたとき、疲労状態で自分のフィールドに戻る。" }, /^BP(\d+)以上の/, (m) => ({ filter: { minBp: Number(m[1]) } })),
    rule("filter.rested", "EFFECT_SPEC_RULES §2（疲労状態。手書きデータの filter.rested）", { cardId: "BS01-040", text: "自分か相手の疲労状態のスピリット1体を破壊する。" }, /^疲労状態の/, () => ({ filter: { rested: true } })),
    rule("filter.refreshed", "EFFECT_SPEC_RULES §2（回復状態。手書きデータの filter.refreshed）", { cardId: "BS02-004", text: "回復状態の相手のスピリット1体を指定し、そのスピリットにアタックできる。" }, /^回復状態の/, () => ({ filter: { refreshed: true } })),
    rule("filter.uncombined", "EFFECT_SPEC_RULES §2（合体していない。開発用の弾の手書き 17件中17件が filter.combined:false）", { cardId: "BS10-066", text: "相手の合体していないスピリットのコア1個を相手のリザーブに置く。" }, /^合体していない/, () => ({ filter: { combined: false } })),
    {
        id: "filter.family",
        source: "EFFECT_SPEC_RULES §2（系統。手書きデータの filter.family。/ 区切りは配列＝OR）",
        example: { cardId: "BS02-098", text: "系統：「怪虫」を持つ自分のスピリット1体を破壊することで、自分の手札にあるコスト5のスピリットカード1枚を、コストを支払わずに自分のフィールドに召喚する。" },
        match(text) {
            const m = text.match(/^系統：「([^」]+)」(?:\/「([^」]+)」)*を持つ/)
            if (!m) return null
            const families = [...m[0].matchAll(/「([^」]+)」/g)].map((x) => x[1]!)
            return { fields: { filter: { family: families.length === 1 ? families[0]! : families } }, consumed: m[0].length }
        },
    },
    {
        id: "filter.color",
        source: "EFFECT_SPEC_RULES §2（色。手書きデータの filter.color）",
        example: { cardId: "BS02-061", text: "自分の黄のスピリット1体を回復させる。" },
        match(text) {
            const m = text.match(/^(赤|紫|緑|白|黄|青)の/)
            if (!m) return null
            return { fields: { filter: { color: COLOR_WORDS[m[1]!]! } }, consumed: m[0].length }
        },
    },
    rule("filter.costMax", "EFFECT_SPEC_RULES §2（コストの上限。手書きデータの filter.cost.max）", { cardId: "BS04-011", text: "コスト3以下の相手のスピリット1体を破壊する。" }, /^コスト(\d+)以下の/, (m) => ({ filter: { cost: { max: Number(m[1]) } } })),
    rule("filter.costMin", "EFFECT_SPEC_RULES §2（コストの下限。手書きデータの filter.cost.min）", { cardId: "BS05-066", text: "コスト5以上の相手のスピリット1体を指定し、そのスピリットにアタックできる。" }, /^コスト(\d+)以上の/, (m) => ({ filter: { cost: { min: Number(m[1]) } } })),
    rule("filter.costExact", "EFFECT_SPEC_RULES §2（コストの一致。開発用の弾の手書きは filter.cost {min,max} の両方）", { cardId: "BS02-106", text: "コスト2のスピリットすべてを回復させる。" }, /^コスト(\d+)の/, (m) => ({ filter: { cost: { min: Number(m[1]), max: Number(m[1]) } } })),
    rule("side.own", "EFFECT_SPEC_RULES §2.2（「自分」＝発生源の持ち主。手書きデータの side:\"own\"）", { cardId: "BS01-093", text: "自分のスピリット1体を回復させる。" }, /^自分の/, () => ({ side: "own" })),
    rule("side.any", "EFFECT_SPEC_RULES §2（陣営を自分か相手から選ぶ。手書きデータの anySide:true）", { cardId: "BS01-040", text: "自分か相手の疲労状態のスピリット1体を破壊する。" }, /^自分か相手の/, () => ({ anySide: true })),
    rule("side.opponent", "EFFECT_SPEC_RULES §2.2（「相手」＝相手プレイヤー。手書きデータは side 省略＝相手）", { cardId: "BS01-112", text: "相手のネクサス1つを相手の手札に戻す。" }, /^相手の/, () => ({})),
]

// 修飾語の後に一度だけ読む種別（手書きデータの kinds/nexus 欄。ブレイヴ・アルティメットは
// 開発用の弾に対象の書かれた実例が無いため規則にしない）
const KIND_RULES: Rule[] = [
    rule("kind.combinedSpirit", "EFFECT_SPEC_RULES §2（合体スピリット。開発用の弾の手書き 17件中17件が filter.combined:true）", { cardId: "BS10-114", text: "相手の合体スピリット1体を破壊する。" }, /^合体スピリット/, () => ({ filter: { combined: true } })),
    rule("kind.spirit", "EFFECT_SPEC_RULES §2（スピリット。手書きデータは kinds 省略＝[\"spirit\"]）", { cardId: "BS01-017", text: "BP2000以下のスピリット1体を破壊できる。" }, /^スピリット/, () => ({})),
    rule("kind.nexus", "EFFECT_SPEC_RULES §2（ネクサス。手書きデータの nexus:\"only\"）", { cardId: "BS01-011", text: "ネクサス1つを破壊する。" }, /^ネクサス/, () => ({ nexus: "only" })),
]

// 種別の後に一度だけ読む数（「1体につき」は数でなく回数の計数なので読まない）
const COUNT_RULES: Rule[] = [
    rule("count.all", "EFFECT_SPEC_RULES §2（すべて。手書きデータの all:true）", { cardId: "BS01-023", text: "BP3000以下のスピリットすべてを破壊する。" }, /^すべて/, () => ({ all: true })),
    rule("count.upTo", "EFFECT_SPEC_RULES §2（N体まで。手書きデータの upTo:true）", { cardId: "BS01-036", text: "スピリット2体までを疲労させる。" }, /^(\d+)体まで/, (m) => ({ count: Number(m[1]), upTo: true })),
    rule("count.spirit", "EFFECT_SPEC_RULES §2（N体。手書きデータの count）", { cardId: "BS05-074", text: "相手のスピリット2体を疲労させる。" }, /^(\d+)体(?!(?:まで|につき))/, (m) => ({ count: Number(m[1]) })),
    rule("count.nexus", "EFFECT_SPEC_RULES §2（ネクサスNつ。手書きデータの count）", { cardId: "BS01-112", text: "相手のネクサス1つを相手の手札に戻す。" }, /^(\d+)つ/, (m) => ({ count: Number(m[1]) })),
]

function merge(phrase: TargetPhrase, fields: Partial<TargetPhrase>): void {
    if (fields.side !== undefined) phrase.side = fields.side
    if (fields.anySide !== undefined) phrase.anySide = fields.anySide
    if (fields.all !== undefined) phrase.all = fields.all
    if (fields.count !== undefined) phrase.count = fields.count
    if (fields.upTo !== undefined) phrase.upTo = fields.upTo
    if (fields.target !== undefined) phrase.target = fields.target
    if (fields.ref !== undefined) phrase.ref = fields.ref
    if (fields.nexus !== undefined) phrase.nexus = fields.nexus
    if (fields.filter !== undefined) phrase.filter = { ...phrase.filter, ...fields.filter }
}

export const TARGET_RULES: Rule[] = [...SEGMENT_RULES, ...KIND_RULES, ...COUNT_RULES]

// 節の先頭の対象の言い回しを読む。修飾語を前から削り、種別・数・助詞を読む。
// どの位置でも規則が2つ当たったら null（先に書いた規則を勝たせない。§4.3）
export const parseTarget: PhraseParser<TargetPhrase> = (text: string, ctx: ParseContext): Parsed<TargetPhrase> | null => {
    const phrase: TargetPhrase = {}
    const used: string[] = []
    let rest = text
    let sideWritten = false // 「相手の」「自分の」「自分か相手の」のどれかが書かれた

    for (;;) {
        const hits = SEGMENT_RULES.map((r) => ({ r, m: r.match(rest, ctx) })).filter((h) => h.m !== null)
        if (hits.length > 1) return null
        if (hits.length === 0) break
        const { r, m } = hits[0]!
        merge(phrase, m!.fields)
        used.push(r.id)
        if (r.id.startsWith("side.")) sideWritten = true
        rest = rest.slice(m!.consumed)
        if (m!.done) return { value: phrase, rest, consumed: text.length - rest.length, rule: used.join(",") }
    }

    // 「このスピリット」「そのスピリット」だけで対象が決まっている場合は種別が要らない
    if (phrase.target === undefined && phrase.ref === undefined) {
        const kindHits = KIND_RULES.map((r) => ({ r, m: r.match(rest, ctx) })).filter((h) => h.m !== null)
        if (kindHits.length > 1) return null
        if (kindHits.length === 0) return null
        merge(phrase, kindHits[0]!.m!.fields)
        used.push(kindHits[0]!.r.id)
        rest = rest.slice(kindHits[0]!.m!.consumed)

        const countHits = COUNT_RULES.map((r) => ({ r, m: r.match(rest, ctx) })).filter((h) => h.m !== null)
        if (countHits.length > 1) return null
        if (countHits.length === 1) {
            merge(phrase, countHits[0]!.m!.fields)
            used.push(countHits[0]!.r.id)
            rest = rest.slice(countHits[0]!.m!.consumed)
        }
        // 「すべて」のときの手書きデータの慣行：スピリットは count:1 を併せて持ち
        // （開発用の弾の destroy40件・exhaust13件・return6件がすべて count:1）、ネクサスは count:0
        // （同 7件中5件。destroy/return の nexus:"only" は count が必須のため埋める）
        if (phrase.all === true && phrase.count === undefined) phrase.count = phrase.nexus === "only" ? 0 : 1
    }

    // 助詞「を」「に」は対象の終わりの印として読み飛ばす（「の上に」などは残す）
    const particle = rest.match(/^[をに]/)
    if (particle) rest = rest.slice(particle[0].length)

    // 陣営を書かない文は anySide（手書きデータの「BP2000以下のスピリット1体を」＝ anySide:true）。
    // 「このスピリット以外の」は除く（BS01-066 の手書きは anySide を持たない）
    if (!sideWritten && phrase.filter?.excludeSelf === undefined && phrase.target === undefined && phrase.ref === undefined) {
        phrase.anySide = true
    }
    return { value: phrase, rest, consumed: text.length - rest.length, rule: used.join(",") }
}
