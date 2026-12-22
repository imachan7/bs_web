// 効果文コンパイラ ⑤-条件（docs/design/EFFECT_COMPILER.md §6 単位D）
//
// 節の先頭の条件（〜とき／〜なら／〜場合／〜いる間／〜がN以上のとき）を読む PhraseParser。
// 読めたら ConditionPhrase（手書きデータの condition 欄と同じ欄名・値）と残りの文字列を返し、
// 読めなければ null を返す（推測しない）。開発用の弾（types.ts の DEV_SETS）の手書きデータで
// 1通りに決まる形だけを規則にする。開発用の弾に `if` 欄を持つカードは無く、条件はすべて
// `condition` 欄に書かれているため、欄名は condition に揃える。
import type { Parsed, ParseContext, PhraseParser } from "../types"
import type { Color } from "../../../server/src/type"

// 手書きデータの condition 欄の値の形そのまま（lower がこの値をそのまま condition に入れられる）
export type ConditionPhrase =
    | { ownBurstSet: boolean } // 「自分のバーストをセットしているとき」
    | { opponentBurstSet: boolean } // 「相手がバーストをセットしているとき」
    | { ownLifeAtMost: number } // 「自分のライフがN以下のとき／間」
    | { ownHandAtLeast: number } // 「自分の手札がN枚以上のとき」
    | { ownHandAtMost: number } // 「自分の手札がN枚以下のとき／間」
    | { opponentHandAtLeast: number } // 「相手の手札がN枚以上のとき」
    | { ownSpiritMatches: { color: Color } } // 「自分のフィールドに○のスピリットがいるとき」
    | { hasOwnColorSpirit: Color } // 「自分のフィールドに○のスピリットがいる間」
    | { ownFieldHasColorNexus: Color } // 「自分のフィールドに○のネクサスがあるとき／間」
    | { ownColorTotalAtLeast: { color: Color; count: number } } // 「○のスピリットとネクサスが合計Nつ以上あるとき」
    | { ownFamilyCountAtLeast: { family: string | string[]; count: number } } // 「系統：「…」を持つスピリットがN体以上いる間」
    | { ownColorSpiritsAtLeast: { color: Color; count: number } } // 「○のスピリットがN体以上いる間」

// §4.5 の Rule 形
type Rule = {
    id: string // 部品.内容
    source: string // 出典
    example: { cardId: string; text: string } // この規則で読める実在の文（開発用の弾）
    match(text: string, ctx: ParseContext): { value: ConditionPhrase; consumed: number } | null
}

const COLOR_WORDS: Record<string, Color> = {
    赤: "red",
    紫: "purple",
    緑: "green",
    白: "white",
    黄: "yellow",
    青: "blue",
}

function rule(id: string, source: string, example: { cardId: string; text: string }, re: RegExp, value: (m: RegExpMatchArray) => ConditionPhrase): Rule {
    return {
        id,
        source,
        example,
        match(text) {
            const m = text.match(re)
            if (!m) return null
            return { value: value(m), consumed: m[0].length }
        },
    }
}

const RULES: Rule[] = [
    rule("cond.ownBurstSet", "EFFECT_SPEC_RULES §2.4（見出し・任意・回数の条件）。手書きデータの condition {ownBurstSet:true}。開発用の弾の「〜ているとき」7件中7件", { cardId: "BS14-004", text: "自分のバーストをセットしているとき、相手のネクサス1つを破壊する。" }, /^自分のバーストをセットしているとき/, () => ({ ownBurstSet: true })),
    rule("cond.opponentBurstSet", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {opponentBurstSet:true}。開発用の弾の 2件中2件", { cardId: "BS15-065", text: "相手がバーストをセットしているとき、相手のスピリット1体を疲労させる。" }, /^相手がバーストをセットしているとき/, () => ({ opponentBurstSet: true })),
    rule("cond.ownLifeAtMost", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownLifeAtMost:N}。開発用の弾の 5件中5件（とき・間どちらも同じ欄）", { cardId: "BS12-X05", text: "自分のライフが5以下のとき、ボイドからコア1個を自分のライフに置く。" }, /^自分のライフが(\d+)以下の(?:とき|間)/, (m) => ({ ownLifeAtMost: Number(m[1]) })),
    rule("cond.ownHandAtLeast", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownHandAtLeast:N}。開発用の弾の 4件中4件", { cardId: "BS04-018", text: "自分の手札が10枚以上のとき、相手のスピリット1体を相手の手札に戻す。" }, /^自分の手札が(\d+)枚以上のとき/, (m) => ({ ownHandAtLeast: Number(m[1]) })),
    rule("cond.opponentHandAtLeast", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {opponentHandAtLeast:N}。開発用の弾の 4件中4件", { cardId: "BS08-050", text: "相手の手札が6枚以上のとき、相手は手札を3枚になるように破棄する。" }, /^相手の手札が(\d+)枚以上のとき/, (m) => ({ opponentHandAtLeast: Number(m[1]) })),
    rule("cond.ownSpiritMatches", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownSpiritMatches:{color}}。開発用の弾の「〜スピリットがいるとき」4件中4件", { cardId: "BS03-056", text: "自分のフィールドに緑のスピリットがいるとき、ボイドからコア1個をこのスピリット上に置く。" }, /^自分のフィールドに(赤|紫|緑|白|黄|青)のスピリットがいるとき/, (m) => ({ ownSpiritMatches: { color: COLOR_WORDS[m[1]!]! } })),
    rule("cond.hasOwnColorSpirit", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {hasOwnColorSpirit:色}。開発用の弾の「〜スピリットがいる間」2件中2件（「いる間」は hasOwnBurstSet と ownBurstSet に割れているためバーストの方は規則にしない）", { cardId: "BS01-079", text: "自分のフィールドに緑のスピリットがいる間、このスピリットをBP+1000する。" }, /^自分のフィールドに(赤|紫|緑|白|黄|青)のスピリットがいる間/, (m) => ({ hasOwnColorSpirit: COLOR_WORDS[m[1]!]! })),
    rule("cond.ownFieldHasColorNexus", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownFieldHasColorNexus:色}。開発用の弾の 4件中4件（とき・間どちらも同じ欄）", { cardId: "BS03-065", text: "自分のフィールドに緑のネクサスがあるとき、ボイドからコア1個をこのスピリット上に置く。" }, /^自分のフィールドに(赤|紫|緑|白|黄|青)のネクサスがある(?:とき|間)/, (m) => ({ ownFieldHasColorNexus: COLOR_WORDS[m[1]!]! })),
    rule("cond.ownColorTotalAtLeast", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownColorTotalAtLeast:{color,count}}。開発用の弾の 2件中2件", { cardId: "BS02-060", text: "自分のフィールドに黄のスピリットとネクサスが合計3つ以上あるとき、このターンの間、自分のスピリットすべてはコスト2のスピリットとしても扱う。" }, /^自分のフィールドに(赤|紫|緑|白|黄|青)のスピリットとネクサスが合計(\d+)つ以上あるとき/, (m) => ({ ownColorTotalAtLeast: { color: COLOR_WORDS[m[1]!]!, count: Number(m[2]) } })),
    {
        id: "cond.ownFamilyCountAtLeast",
        source: "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownFamilyCountAtLeast:{family,count}}。/ 区切りは配列＝OR。開発用の弾の 7件中7件",
        example: { cardId: "BS04-085", text: "自分のフィールドに系統：「四道」を持つスピリットが3体以上いる間、相手はスピリットを召喚するとき、1コスト余分に支払わなければならない。" },
        match(text) {
            const m = text.match(/^自分のフィールドに系統：「([^」]+)」(?:\/「([^」]+)」)*を持つスピリットが(\d+)体以上いる(?:とき|間)/)
            if (!m) return null
            const families = [...m[0].matchAll(/「([^」]+)」/g)].map((x) => x[1]!)
            return { value: { ownFamilyCountAtLeast: { family: families.length === 1 ? families[0]! : families, count: Number(m[3]) } }, consumed: m[0].length }
        },
    },
    rule("cond.ownColorSpiritsAtLeast", "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownColorSpiritsAtLeast:{color,count}}。開発用の弾の 1件", { cardId: "BS04-049", text: "自分のフィールドに黄のスピリットが3体以上いる間、自分のマジックカードすべてに軽減シンボル[黄]を与える。" }, /^自分のフィールドに(赤|紫|緑|白|黄|青)のスピリットが(\d+)体以上いる(?:とき|間)/, (m) => ({ ownColorSpiritsAtLeast: { color: COLOR_WORDS[m[1]!]!, count: Number(m[2]) } })),
]

export const CONDITION_RULES: Rule[] = RULES

// BS16 以降の追加条件規則（part1146 の BS01〜15 例チェック対象外として分離）
export const EXTENDED_CONDITION_RULES: Rule[] = [
    rule(
        "cond.ownHandAtMost",
        "EFFECT_SPEC_RULES §2.4。手書きデータの condition {ownHandAtMost:N}（BS36-053・BS35-057・BS35-083 等）",
        { cardId: "BS36-053", text: "自分の手札が1枚以下のとき、コスト合計10まで相手のスピリット/アルティメットを好きなだけ破壊する。" },
        /^自分の手札が(\d+)枚以下の(?:とき|間)/,
        (m) => ({ ownHandAtMost: Number(m[1]) }),
    ),
]

// 節の先頭の条件を読む。規則が2つ当たったら null（先に書いた規則を勝たせない。§4.3）。
// 条件の語の直後の読点は条件の終わりの印として読み飛ばす
export const parseCondition: PhraseParser<ConditionPhrase> = (text: string, ctx: ParseContext): Parsed<ConditionPhrase> | null => {
    const hits = [...CONDITION_RULES, ...EXTENDED_CONDITION_RULES].map((r) => ({ r, m: r.match(text, ctx) })).filter((h) => h.m !== null)
    if (hits.length > 1) return null
    if (hits.length === 0) return null
    const { r, m } = hits[0]!
    const rest = text.slice(m!.consumed).replace(/^、/, "")
    const consumed = text.length - rest.length
    return { value: m!.value, rest, consumed, rule: r.id }
}
