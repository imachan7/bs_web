// 効果文コンパイラ ④-キーワード（docs/design/EFFECT_COMPILER.md §6 単位H・M0）
//
// 見出しの【キーワード】だけで1エントリが決まるものの表。キーワード名 → 手書きデータの
// keyword 値の対応と、エントリの欄が kind・keyword・levels・whileCombined 以外に欄を持たない
// ことは、開発用の弾（types.ts の DEV_SETS）の手書きデータからの機械集計で確認した
// （割れる組・欄が増える組はここに載せず unparsed にする）。
// 本文・見出しのタイミング・『』は、開発用の弾で観測された定型だけを許す。
// それ以外は1字も読まない（§1 の「読めない所を推測で埋めない」）。
import type { Block, CompiledEntry, Unparsed } from "./types"
import type { Keyword } from "../../server/src/type"

export type KeywordRule = {
    id: string // §4.5 の Rule 形（部品.内容）
    source: string // 出典＝手書きデータの件数
    example: { cardId: string; text: string } // この規則で読める実在の見出し行
    name: string // 【】の中のキーワード名
    keyword: Keyword
    headers: { timing: Block["timing"]; heading: string | null }[] // 定型のタイミングと『』
    bodies: RegExp[] // 定型の説明文（末尾の改行を除いて全文一致。数字・色は埋め込める）
}

// 本文のパターンは開発用の弾に実在する説明文そのもの（数字・色だけ埋め込み）。
// ここに無い本文・タイミング・『』の組み合わせは unparsed になる
const COLOR = "[赤白青緑黄紫]"

export const KEYWORD_RULES: KeywordRule[] = [
    {
        id: "keyword.clash",
        source: "開発用の弾の手書き 29件中29件（【激突】の見出しを持つブロックと、levels・whileCombined が一致する手書き keyword エントリの機械集計）",
        example: { cardId: "BS06-003", text: "Lv1･Lv2･Lv3【激突】『このスピリットのアタック時』" },
        name: "激突",
        keyword: "clash",
        headers: [
            { timing: null, heading: "このスピリットのアタック時" },
            { timing: null, heading: "このスピリットの合体アタック時" },
        ],
        bodies: [
            /^相手は可能ならば必ずブロックする。$/,
            /^相手は可能ならスピリットでブロックする。\nただし、アルティメットでブロックしてもよい。$/,
            /^相手のスピリットは、可能ならブロックする。$/,
        ],
    },
    {
        id: "keyword.soku",
        source: "開発用の弾の手書き 17件中17件（【神速】。Lv の書かれない見出しは levels が決まらないため対象外）",
        example: { cardId: "BS01-053", text: "Lv1･Lv2：フラッシュ【神速】" },
        name: "神速",
        keyword: "soku",
        headers: [{ timing: "flash", heading: null }],
        bodies: [
            /^このスピリットは手札からフラッシュのタイミングで召喚できる。\nこのときスピリットに置くコアとコストは、すべてリザーブから支払われなくてはならない。$/,
            /^手札にあるこのブレイヴカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。$/,
            /^手札にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。$/,
        ],
    },
    {
        id: "keyword.funsai",
        source: "開発用の弾の手書き 23件中23件（【粉砕】）",
        example: { cardId: "BS03-076", text: "Lv1･Lv2･Lv3【粉砕】『このスピリットのアタック時』" },
        name: "粉砕",
        keyword: "funsai",
        headers: [
            { timing: null, heading: "このスピリットのアタック時" },
            { timing: null, heading: "このスピリットの合体アタック時" },
        ],
        bodies: [/^相手のデッキを上から、このスピリットのLvと同じ枚数破棄する。$/],
    },
    {
        id: "keyword.awaken",
        source: "開発用の弾の手書き 17件中17件（【覚醒】）",
        example: { cardId: "BS01-013", text: "Lv1･Lv2･Lv3：フラッシュ【覚醒】" },
        name: "覚醒",
        keyword: "awaken",
        headers: [{ timing: "flash", heading: null }],
        bodies: [
            /^自分のスピリット上から、コアを好きなだけこのスピリット上に置くことができる。$/,
            /^自分のスピリットのコアを、好きなだけこのスピリットに置くことができる。$/,
            /^自分のスピリットのコアを、このスピリットに好きなだけ置ける。$/,
            /^自分のスピリットから、コアを好きなだけこのスピリットに置くことができる。$/,
        ],
    },
    {
        id: "keyword.jugeki",
        source: "開発用の弾の手書き 17件中17件（【呪撃】）",
        example: { cardId: "BS02-015", text: "Lv2【呪撃】『このスピリットのアタック時』" },
        name: "呪撃",
        keyword: "jugeki",
        headers: [{ timing: null, heading: "このスピリットのアタック時" }],
        bodies: [/^このスピリットは、ブロックした相手のスピリット\d+体をバトル終了時に破壊する。$/],
    },
    {
        id: "keyword.kobo",
        source: "開発用の弾の手書き 16件中16件（【光芒】）",
        example: { cardId: "BS03-054", text: "Lv2【光芒】『このスピリットのアタック時』" },
        name: "光芒",
        keyword: "kobo",
        headers: [
            { timing: null, heading: "このスピリットのアタック時" },
            { timing: null, heading: "このスピリットの合体アタック時" },
        ],
        bodies: [
            /^バトル終了時、自分がこのバトルで使用したマジックカードすべては手札に戻る。$/,
            /^バトル終了時、自分のトラッシュにある、このバトルで使用したマジックカードすべては手札に戻る。$/,
        ],
    },
    // 【聖命】は載せない：開発用の弾の手書き16枚すべてが keyword エントリと triggered/onLifeDealt
    // エントリの2件を持つ（§2 の「1つの見出しからキーワードと誘発の2件が出る」例）。
    // キーワードだけで1エントリが決まる規則の対象外なので、読めたことにしない
    {
        id: "keyword.hyoheki",
        source: "開発用の弾の手書き 11件中11件（【氷壁】。手書きの keyword エントリは色の欄を持たないため、パラメータの色は読まない）",
        example: { cardId: "BS08-032", text: "Lv1･Lv2【氷壁：赤】『相手のターン』" },
        name: "氷壁",
        keyword: "hyoheki",
        headers: [{ timing: null, heading: "相手のターン" }],
        bodies: [
            new RegExp(`^相手が${COLOR}(?:/${COLOR})*のマジックの効果を使用したとき、このスピリットを疲労させることで、その効果を無効にする。$`),
        ],
    },
    {
        id: "keyword.superAwaken",
        source: "開発用の弾の手書き 2件中2件（【超覚醒】）",
        example: { cardId: "BS10-X01", text: "Lv1･Lv2･Lv3･Lv4：フラッシュ【超覚醒】" },
        name: "超覚醒",
        keyword: "superAwaken",
        headers: [{ timing: "flash", heading: null }],
        bodies: [
            /^自分のスピリットのコアを、好きなだけこのスピリットに置ける。\nこの効果でコアを置いたとき、このスピリットは回復する。$/,
            /^自分のスピリット上から、コアを好きなだけこのスピリット上に置くことができる。\nこの効果でコア\d+個以上を置かれるたび、このスピリットは回復する。$/,
        ],
    },
    {
        id: "keyword.jumetsugeki",
        source: "開発用の弾の手書き 1件中1件（【呪滅撃】。効果文に全文が書かれるキーワードで、手書きは名前の登録だけ）",
        example: { cardId: "BS14-X02", text: "Lv3【呪滅撃】『相手によるこのスピリットの破壊時』" },
        name: "呪滅撃",
        keyword: "jumetsugeki",
        headers: [{ timing: null, heading: "相手によるこのスピリットの破壊時" }],
        bodies: [/^相手のライフのコア\d+個を相手のトラッシュに置くことで、このスピリットは回復状態でフィールドに残る。$/],
    },
    {
        id: "keyword.daifunsai",
        source: "開発用の弾の手書き 1件中1件（【大粉砕】。プールにこのキーワードを持つカードは無く、手書きは名前の登録だけ）",
        example: { cardId: "BS15-X06", text: "Lv1･Lv2･Lv3【大粉砕】『このスピリットのアタック時』" },
        name: "大粉砕",
        keyword: "daifunsai",
        headers: [{ timing: null, heading: "このスピリットのアタック時" }],
        bodies: [
            /^相手のデッキを上から、このスピリットのLv\d+につき\d+枚破棄し、バースト効果を持つカードが破棄されたとき、相手のスピリット\d+体を破壊する。$/,
        ],
    },
]

// キーワードのブロック1つを読む。読めたら CompiledEntry、読めなければブロック全体の Unparsed
// （部分的に読めた結果を出さない。§4.3）
export function compileKeywordBlock(effect: string, block: Block): CompiledEntry | Unparsed {
    const text = effect.slice(block.span.start, block.span.end)
    const fail = (reason: string): Unparsed => ({ span: block.span, text, reason })

    if (block.keywords.length !== 1) {
        return fail(`1行に【キーワード】が${block.keywords.length}つあり、どのキーワードのエントリか1通りに決まらない`)
    }
    if (block.burst !== null) return fail("【バースト】を含む見出しは、M0 のキーワードの規則では読めない")

    const kw = block.keywords[0]!
    const rule = KEYWORD_RULES.find((r) => r.name === kw.name)
    if (!rule) {
        return fail(`キーワード【${kw.name}】の規則なし（手書きデータからキーワードだけで1通りに決まらなかった）`)
    }
    if (block.levels === null) return fail(`キーワード【${kw.name}】の見出しに Lv がなく、levels が決まらない`)
    if (!rule.headers.some((h) => h.timing === block.timing && h.heading === block.heading)) {
        return fail(`キーワード【${kw.name}】の見出しのタイミング・『』が定型と違う`)
    }
    // 本文（見出し行の直後とブロック末尾の改行は行の区切りなので除く）
    const body = effect.slice(block.body.start, block.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    if (body === "") return fail(`キーワード【${kw.name}】のブロックに本文が無い（定型の説明文が観測されていない）`)
    if (!rule.bodies.some((re) => re.test(body))) {
        return fail(`キーワード【${kw.name}】の本文が定型の説明文と一致しない`)
    }
    // Omit<EffectDef,"id"> はユニオンの共通欄しか残らないため、keyword 欄への代入はキャスト要る
    const entryEffect = {
        kind: "keyword",
        keyword: rule.keyword,
        levels: block.levels,
        ...(block.whileCombined ? { whileCombined: true as const } : {}),
    } as CompiledEntry["effect"]
    return {
        effect: entryEffect,
        spans: [block.span],
        rules: [rule.id],
    }
}
