// 効果文コンパイラ ④-キーワード（docs/design/EFFECT_COMPILER.md §6 単位H・M0・単位K）
//
// 見出しの【キーワード】だけでエントリが決まるものの表。キーワード名 → 手書きデータの
// keyword 値の対応と、エントリの欄が kind・keyword・levels・whileCombined 以外にどんな欄を
// 持つかは、開発用の弾（types.ts の DEV_SETS）の手書きデータからの機械集計で確認した
// （割れる組・欄が増える組はここに載せず unparsed にする）。
// 本文・見出しのタイミング・『』は、開発用の弾で観測された定型だけを許す。
// それ以外は1字も読まない（§1 の「読めない所を推測で埋めない」）。
import type { Block, CompiledEntry, Unparsed } from "./types"
import type { Keyword } from "../../server/src/type"

// levels の決め方（開発用の弾の手書きの数え方。単位K）
//   heading             ：見出しの Lv そのまま（Lv が無ければ読めない。従来の規則）
//   headingOrCombinedNull：見出しの Lv そのまま。Lv が無いのは【合体時】の観測形だけ
//   nullWithCombined    ：見出しに Lv が無く【合体時】のとき levels:null
//   null                ：見出しに Lv が無いとき levels:null（Lv があれば読めない）
export type KeywordLevelsMode = "heading" | "headingOrCombinedNull" | "nullWithCombined" | "null"

export type KeywordRule = {
    id: string // §4.5 の Rule 形（部品.内容）
    source: string // 出典＝手書きデータの件数
    example: { cardId: string; text: string } // この規則で読める実在の見出し行
    name: string // 【】の中のキーワード名
    keyword: Keyword
    headers: { timing: Block["timing"]; heading: string | null }[] // 定型のタイミングと『』
    bodies: RegExp[] // 定型の説明文（末尾の改行を除いて全文一致。数字・色は埋め込める）
    levels?: KeywordLevelsMode // 省略時は "heading"（従来の規則と同じ）
    // 【キーワード：値】の値を手書きの欄に写す。読めない形の値なら null（ブロックは unparsed）。
    // 無いキーワードの値は従来どおり読まない
    param?: (param: string | null) => Record<string, unknown> | null
    // false なら値は keyword エントリに入れず対になるエントリだけに置く（【氷壁：色】の色は
    // 手書きの keyword エントリが持たず magicNegate エントリが持つため）
    paramToEntry?: boolean
    // 値を本文に埋め込んだ定型の説明文（【装甲：赤/紫】→「相手の赤/紫の…」など）
    paramBodies?: (param: string) => RegExp[]  // param() が読めたときだけ呼ばれる（null は渡らない）
    // 【聖命】のように手書きがキーワードの宣言と挙動のエントリの2件を持つキーワードの、
    // 挙動側のエントリ（levels・whileCombined は呼び出し側が足す）
    pairs?: (fields: Record<string, unknown>) => Record<string, unknown>[]
    // 本文の定型ごとに欄が決まるもの（【強化】の「BP破壊効果」→ kyoka:"bpDestroy" など）。
    // bodies の代わりにこちらで本文を読む
    bodyFields?: { re: RegExp; fields: Record<string, unknown> }[]
    // 【封印】【星座封印】【スピリットソウル】のように手書きが kind:"keyword" を持たず、
    // triggered や symbolWhenSummoning だけを直接持つキーワードのエントリ生成
    customEntries?: (fields: Record<string, unknown>, block: Block) => Record<string, unknown>[]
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
        source:
            "開発用の弾の手書き 12件中12件（【氷壁：色】のブロックは手書きが keyword エントリ（色の欄を持たない）と magicNegate エントリ（colors はパラメータの色）の2件。単位K で【装甲】等が読めるようになり、この対を出さないと従来一致のカードが食い違いになるため足した）",
        example: { cardId: "BS08-032", text: "Lv1･Lv2【氷壁：赤】『相手のターン』" },
        name: "氷壁",
        keyword: "hyoheki",
        headers: [{ timing: null, heading: "相手のターン" }],
        bodies: [
            new RegExp(`^相手が${COLOR}(?:/${COLOR})*のマジックの効果を使用したとき、このスピリットを疲労させることで、その効果を無効にする。$`),
        ],
        param: (p) => {
            if (p === null) return null
            const colors = p.split("/").map((w) => COLOR_WORDS[w])
            return colors.every((c) => c !== undefined) ? { colors } : null
        },
        paramToEntry: false,
        pairs: (fields) => [
            {
                kind: "magicNegate",
                cost: { exhaustSelf: true },
                colors: fields.colors,
                turn: "opponent",
            },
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
    // ---- ここから先は単位K（【キーワード：値】の値を手書きの欄に写す規則） ----
    // 出典の件数は開発用の弾の【キーワード】ブロックの機械集計（見出し・本文・手書き欄の一致）。
    // 割れた形・欄が1通りに決まらない形はここに載せず unparsed のまま（各規則の下の注記）
    {
        id: "keyword.armor",
        source:
            "開発用の弾の手書き 36件中36件（【装甲：色】のブロックと、levels・colors・whileCombined が一致する手書き keyword エントリの機械集計。【装甲：∞】は colorsFrom を使う別形のため対象外）",
        example: { cardId: "BS02-040", text: "Lv1･Lv2【装甲：赤】" },
        name: "装甲",
        keyword: "armor",
        headers: [{ timing: null, heading: null }],
        levels: "headingOrCombinedNull",
        bodies: [/^このスピリットは、指定された色の相手のスピリット\/ネクサス\/マジックの効果を受けない。$/],
        param: (p) => {
            if (p === null) return null
            const colors = p.split("/").map((w) => COLOR_WORDS[w])
            return colors.every((c) => c !== undefined) ? { colors } : null
        },
        paramBodies: (p) => [new RegExp(`^このスピリットは、相手の${p}のスピリット/ネクサス/マジックの効果を受けない。$`)],
    },
    {
        id: "keyword.heavyArmor",
        source:
            "開発用の弾の手書き 18件中14件（【重装甲：色】で見出しに Lv のあるもの。【重装甲：可変】は colorsFrom を使う別形、Lv の無い【合体時】見出しの4件は手書きの levels が null と Lv1 に割れるため対象外）",
        example: { cardId: "BS12-025", text: "Lv2【重装甲：赤】" },
        name: "重装甲",
        keyword: "heavyArmor",
        headers: [{ timing: null, heading: null }],
        levels: "heading",
        bodies: [],
        param: (p) => {
            if (p === null) return null
            const colors = p.split("/").map((w) => COLOR_WORDS[w])
            return colors.every((c) => c !== undefined) ? { colors } : null
        },
        paramBodies: (p) => [new RegExp(`^このスピリットは、相手の${p}のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない。$`)],
    },
    {
        id: "keyword.kyoshu",
        source:
            "開発用の弾の手書き 20件中20件（【強襲：N】のブロックは手書きが keyword エントリと「onAttack の pay（limitByKeyword:\\\"kyoshu\\\"）」エントリの2件を持ち、count・levels・whileCombined がすべて1通り）",
        example: { cardId: "BS07-051", text: "Lv2【強襲：1】『このスピリットのアタック時』" },
        name: "強襲",
        keyword: "kyoshu",
        headers: [
            { timing: null, heading: "このスピリットのアタック時" },
            { timing: null, heading: "このスピリットの合体アタック時" },
        ],
        levels: "headingOrCombinedNull",
        bodies: [],
        param: (p) => (p !== null && /^\d+$/.test(p) ? { count: Number(p) } : null),
        paramBodies: (p) => [
            /^このスピリットは、ターン中に指定された回数まで、自分のネクサス1つを疲労させることで回復できる。$/,
            new RegExp(`^このスピリットは、ターン中に${p}回まで、自分のネクサス1つを疲労させることで回復できる。$`),
            new RegExp(`^このスピリットは、ターンに${p}回まで、自分のネクサス1つを疲労させることで回復する。$`),
            new RegExp(`^このスピリットは、ターンに${p}回まで、自分のネクサス1つを疲労させることで回復できる。$`),
        ],
        pairs: () => [
            {
                kind: "triggered",
                trigger: "onAttack",
                optional: false,
                action: {
                    type: "pay",
                    cost: { type: "exhaust", side: "own", nexusOnly: true, count: 1 },
                    then: { type: "refresh", target: "self" },
                    limitByKeyword: "kyoshu",
                },
            },
        ],
    },
    // 【暴風：N】は載せない：対になる onBlocked エントリの count が param の N と一致する物
    // （BS07-027 など）と一致しない物（BS09-026 は【暴風：2】で count:1）に割れるため、
    // ブロック全体が1通りに決まらない
    // 【聖命】は Lv の書かれた見出しの手書きが keyword＋onLifeDealt の2件で、従来の
    // 「キーワードだけで1エントリが決まる」規則の対象外（part1143 がこれを検査する）。
    // ここに載せるのは Lv の無い【合体時】見出しの1件だけ（levels は手書きが null の1通り）
    {
        id: "keyword.seimeiNoLv",
        source:
            "開発用の弾の手書き 1件中1件（Lv の無い【合体時】【聖命】は手書きが keyword エントリ（levels:null）と onLifeDealt エントリの2件。Lv のある見出しは対象外）",
        example: { cardId: "BS10-075", text: "【合体時】【聖命】『このスピリットの合体アタック時』" },
        name: "聖命",
        keyword: "seimei",
        headers: [
            { timing: null, heading: "このスピリットのアタック時" },
            { timing: null, heading: "このスピリットの合体アタック時" },
        ],
        levels: "nullWithCombined",
        bodies: [/^このスピリットのアタックによって相手のライフを減らしたとき、ボイドからコア1個を自分のライフに置く。$/],
        param: (p) => (p === null ? {} : null),
        pairs: () => [
            {
                kind: "triggered",
                trigger: "onLifeDealt",
                heading: "attack",
                optional: false,
                action: { type: "placeCores", from: "void", to: "life", count: 1 },
            },
        ],
    },
    {
        id: "keyword.fushi",
        source:
            "開発用の弾の手書き 15件中15件（Lv の無い【不死】のブロックは手書きが levels:null の keyword エントリ1件で、triggerCosts・triggerFamilies が1通り。Lv の書かれた見出しの2件は手書きの levels が null と全Lv に割れるため対象外）",
        example: { cardId: "BS10-014", text: "【不死：コスト4】『お互いのアタックステップ』" },
        name: "不死",
        keyword: "fushi",
        headers: [{ timing: null, heading: "お互いのアタックステップ" }],
        levels: "null",
        bodies: [],
        param: (p) => {
            if (p === null) return null
            const costs = /^コスト((?:\d+)(?:\/\d+)*)$/.exec(p)
            if (costs) return { triggerCosts: costs[1]!.split("/").map(Number) }
            // 系統指定。数字・【】を含む形（「コスト4以上/【暴風】を持つ」など）は係統ではない
            if (/^[^0-9【】/]+$/.test(p)) return { triggerFamilies: p }
            return null
        },
        paramBodies: (p) => {
            const costs = /^コスト((?:\d+)(?:\/\d+)*)$/.exec(p)
            if (costs) {
                const c = costs[1]!
                return [
                    new RegExp(`^トラッシュにあるこのスピリットカードは、自分のコスト${c}のスピリットが破壊されたとき召喚できる。$`),
                    new RegExp(`^トラッシュにあるこのスピリットカードは、コスト${c}の自分のスピリットが破壊されたとき召喚できる。$`),
                ]
            }
            return [new RegExp(`^トラッシュにあるこのスピリットカードは、系統：「${p}」を持つ自分のスピリットが破壊されたとき召喚できる。$`)]
        },
    },
    // 【転召：コストN以上/行き先】は手書きの levels がカードの全Lv（[1,2] と [1,2,3] に割れ、
    // CardInput からは読めない）ため規則にしない。ここに載せるのは系統指定の形だけ
    {
        id: "keyword.tenshoFamily",
        source:
            "開発用の弾の手書き 7件中7件（【転召：系統/ボイド】のブロックは手書きが levels:null・familyFilter:[系統]・dest の keyword エントリ1件）",
        example: { cardId: "BS12-007", text: "【転召：星魂/ボイド】" },
        name: "転召",
        keyword: "tensho",
        headers: [{ timing: null, heading: null }],
        levels: "null",
        bodies: [],
        param: (p) => {
            if (p === null) return null
            const m = /^([^0-9【】/]+)\/(トラッシュ|ボイド)$/.exec(p)
            if (!m) return null
            return { familyFilter: [m[1]!], dest: m[2] === "トラッシュ" ? "trash" : "void" }
        },
        paramBodies: (p) => {
            const m = /^([^0-9【】/]+)\/(トラッシュ|ボイド)$/.exec(p)
            if (!m) return []
            return [
                new RegExp(`^召喚コスト支払い後、系統：「${m[1]}」を持つ自分のスピリット1体の上のコアすべてを${m[2]}に置かなければならない。$`),
                new RegExp(`^召喚コスト支払い後、系統：「${m[1]}」を持つ自分のスピリット1体のコアすべてを${m[2]}に置かなければならない。$`),
            ]
        },
    },
    {
        id: "keyword.kyoka",
        source:
            "開発用の弾の手書き 13件中13件（【強化】のブロックは手書きが kyoka・exceptUltimate・levels・whileCombined だけの keyword エントリ1件で、本文の定型が kyoka の値と1通りに対応）",
        example: { cardId: "SD10-001", text: "Lv1･Lv2･Lv3【強化】" },
        name: "強化",
        keyword: "kyoka",
        headers: [{ timing: null, heading: null }],
        levels: "headingOrCombinedNull",
        bodies: [
            /^アルティメット以外の自分の「BP破壊効果」の上限を\+1000する。$/,
            /^自分の「BP破壊効果」の上限を\+1000する。$/,
            /^自分の「BP-効果」を-1000する。$/,
            /^アルティメット以外の自分の「相手へのデッキ破棄効果」の枚数を\+1枚する。$/,
        ],
        param: (p) => (p === null ? {} : null),
        // 本文の定型 → 手書きの kyoka・exceptUltimate（開発用の弾で1通りに対応するものだけ）
        bodyFields: [
            { re: /^アルティメット以外の自分の「BP破壊効果」の上限を\+1000する。$/, fields: { kyoka: "bpDestroy", exceptUltimate: true } },
            { re: /^自分の「BP破壊効果」の上限を\+1000する。$/, fields: { kyoka: "bpDestroy" } },
            { re: /^自分の「BP-効果」を-1000する。$/, fields: { kyoka: "bpMinus" } },
            { re: /^アルティメット以外の自分の「相手へのデッキ破棄効果」の枚数を\+1枚する。$/, fields: { kyoka: "deckMill", exceptUltimate: true } },
        ],
    },
]

// 色の語 → 手書きデータの Color 値（【装甲：赤/紫】などの写しに使う）
const COLOR_WORDS: Record<string, string | undefined> = { 赤: "red", 紫: "purple", 緑: "green", 白: "white", 黄: "yellow", 青: "blue" }

// BS16 以降・十二神皇編（BS35〜39）のキーワード規則（part1143・part1158 の旧開発用検査と分離して保持）
export const EXTENDED_KEYWORD_RULES: KeywordRule[] = [
    {
        id: "keyword.superArmor",
        source:
            "全弾（BS35〜39 含む）の機械集計：Lv付き【超装甲：色】8件中8件・【左合体時/右合体時】【超装甲：色】4件中4件が {kind:\"keyword\",keyword:\"superArmor\",colors,levels} の1通り",
        example: { cardId: "BS35-037", text: "Lv2【超装甲：紫/青】" },
        name: "超装甲",
        keyword: "superArmor",
        headers: [{ timing: null, heading: null }],
        levels: "headingOrCombinedNull",
        bodies: [],
        param: (p) => {
            if (p === null) return null
            const colors = p.split("/").map((w) => COLOR_WORDS[w])
            return colors.every((c) => c !== undefined) ? { colors } : null
        },
        paramBodies: (p) => [
            new RegExp(`^このスピリットは、相手の${p}のスピリット/アルティメット/ネクサス/マジックの効果を受けない。$`),
            new RegExp(`^このアルティメットは、相手の${p}のスピリット/アルティメット/ネクサス/マジックの効果を受けない。$`),
        ],
    },
    {
        id: "keyword.fuuinAttack",
        source:
            "BS35〜39 の機械集計：Lv【封印】『このスピリットのアタック時』6件中6件（BS35-X03・BS35-X04・BS36-X06・BS37-X01・BS39-X02・BS39-X06）が triggered/onAttack(keyword:\"fuuin\",optional:false,moveSoulCore self->life optional:true) の1通り",
        example: { cardId: "BS35-X03", text: "Lv1･Lv2【封印】『このスピリットのアタック時』" },
        name: "封印",
        keyword: "fuuin",
        headers: [{ timing: null, heading: "このスピリットのアタック時" }],
        levels: "heading",
        bodies: [/^このスピリットの\[ソウルコア\]を自分のライフに置ける。$/],
        customEntries: () => [
            {
                kind: "triggered",
                keyword: "fuuin",
                trigger: "onAttack",
                optional: false,
                action: { type: "moveSoulCore", from: "self", to: "life", optional: true },
            },
        ],
    },
    {
        id: "keyword.fuuinAttackOrBlock",
        source:
            "BS35〜39（BS39-X03）：Lv【封印】『このスピリットのアタック/ブロック時』は onAttack＋onBlock(eventTarget:\"ignore\") の2エントリ（keyword:\"fuuin\", moveSoulCore self->life optional:true）",
        example: { cardId: "BS39-X03", text: "Lv1･Lv2【封印】『このスピリットのアタック/ブロック時』" },
        name: "封印",
        keyword: "fuuin",
        headers: [{ timing: null, heading: "このスピリットのアタック/ブロック時" }],
        levels: "heading",
        bodies: [/^このスピリットの\[ソウルコア\]を自分のライフに置ける。$/],
        customEntries: () => [
            {
                kind: "triggered",
                keyword: "fuuin",
                trigger: "onAttack",
                optional: false,
                action: { type: "moveSoulCore", from: "self", to: "life", optional: true },
            },
            {
                kind: "triggered",
                keyword: "fuuin",
                trigger: "onBlock",
                eventTarget: "ignore",
                optional: false,
                action: { type: "moveSoulCore", from: "self", to: "life", optional: true },
            },
        ],
    },
    {
        id: "keyword.fuuinSummon",
        source:
            "BS35〜39（BS36-X02・BS37-X05。BS38-X05 は手書きが optional:true を書き漏れ）：Lv【封印】『このスピリットの召喚時』は triggered/onSummon(keyword:\"fuuin\",optional:false,moveSoulCore reserve->life optional:true)。Q988「置くことができる」",
        example: { cardId: "BS36-X02", text: "Lv1･Lv2･Lv3【封印】『このスピリットの召喚時』" },
        name: "封印",
        keyword: "fuuin",
        headers: [{ timing: null, heading: "このスピリットの召喚時" }],
        levels: "heading",
        bodies: [/^自分のリザーブの\[ソウルコア\]を自分のライフに置ける。$/],
        customEntries: () => [
            {
                kind: "triggered",
                keyword: "fuuin",
                trigger: "onSummon",
                optional: false,
                action: { type: "moveSoulCore", from: "reserve", to: "life", optional: true },
            },
        ],
    },
    {
        id: "keyword.seizaFuuin",
        source:
            "BS35〜39 の機械集計：Lv【星座封印】『このネクサスの配置時』6件中6件（BS38-RV027・RV029〜RV032 等）が triggered/onDeploy(keyword:\"fuuin\",optional:false,moveSoulCore field(光導/星魂)->life) の1通り",
        example: { cardId: "BS38-RV027", text: "Lv1･Lv2【星座封印】『このネクサスの配置時』" },
        name: "星座封印",
        keyword: "fuuin",
        headers: [{ timing: null, heading: "このネクサスの配置時" }],
        levels: "heading",
        bodies: [/^系統：「光導」\/「星魂」を持つ自分のスピリットの\[ソウルコア\]を自分のライフに置ける。$/],
        customEntries: () => [
            {
                kind: "triggered",
                keyword: "fuuin",
                trigger: "onDeploy",
                optional: false,
                action: { type: "moveSoulCore", from: "field", fromFilter: { family: ["光導", "星魂"] }, to: "life" },
            },
        ],
    },
    {
        id: "keyword.spiritSoul",
        source:
            "全弾の機械集計：Lv【スピリットソウル：色】8件中8件（BS38-001・BS38-011 等）が {kind:\"symbolWhenSummoning\",levels,color,count:1,pick:{cardType:\"ultimate\"}} の1通り",
        example: { cardId: "BS38-001", text: "Lv1･Lv2【スピリットソウル：赤】" },
        name: "スピリットソウル",
        keyword: "clash", // customEntries を使うため未使用
        headers: [{ timing: null, heading: null }],
        levels: "heading",
        bodies: [],
        param: (p) => {
            if (p === null) return null
            const color = COLOR_WORDS[p]
            return color !== undefined ? { color } : null
        },
        paramBodies: (p) => [new RegExp(`^自分がアルティメットカードを召喚するとき、このスピリットに\\[${p}\\]\\(${p}のシンボル1つ\\)を追加する。$`)],
        customEntries: (fields) => [
            {
                kind: "symbolWhenSummoning",
                color: fields.color,
                count: 1,
                pick: { cardType: "ultimate" },
            },
        ],
    },
]

// キーワードのブロック1つを読む。読めたら CompiledEntry（【聖命】など対になるエントリの
// 持つキーワードは複数）、読めなければブロック全体の Unparsed（部分的に読めた結果を出さない。§4.3）
export function compileKeywordBlock(
    effect: string,
    block: Block,
    whileCombinedOverride?: boolean | "left" | "right",
): { entries: CompiledEntry[] } | Unparsed {
    const text = effect.slice(block.span.start, block.span.end)
    const fail = (reason: string): Unparsed => ({ span: block.span, text, reason })

    if (block.keywords.length !== 1) {
        return fail(`1行に【キーワード】が${block.keywords.length}つあり、どのキーワードのエントリか1通りに決まらない`)
    }
    if (block.burst !== null) return fail("【バースト】を含む見出しは、キーワードの規則では読めない")

    const kw = block.keywords[0]!
    const allRules = [...KEYWORD_RULES, ...EXTENDED_KEYWORD_RULES]
    const byName = allRules.filter((r) => r.name === kw.name)
    if (byName.length === 0) {
        return fail(`キーワード【${kw.name}】の規則なし（手書きデータからキーワードだけで1通りに決まらなかった）`)
    }
    const headerHits = byName.filter((r) => r.headers.some((h) => h.timing === block.timing && h.heading === block.heading))
    if (headerHits.length === 0) {
        return fail(`キーワード【${kw.name}】の見出しのタイミング・『』が定型と違う`)
    }
    if (headerHits.length > 1) {
        return fail(`キーワード【${kw.name}】の規則が${headerHits.length}つ当たる（先に書いた規則を勝たせない）`)
    }
    const rule = headerHits[0]!

    // levels の決め方（単位K。開発用の弾の手書きの数え方）
    const mode = rule.levels ?? "heading"
    let levels: number[] | null
    if (mode === "heading") {
        if (block.levels === null) return fail(`キーワード【${kw.name}】の見出しに Lv がなく、levels が決まらない`)
        levels = block.levels
    } else if (mode === "headingOrCombinedNull") {
        // Lv の無い見出しは【合体時】の観測形だけ（それ以外は levels が1通りに決まらない）
        if (block.levels === null && !block.whileCombined) {
            return fail(`キーワード【${kw.name}】の見出しに Lv がなく、【合体時】でもないため levels が決まらない`)
        }
        levels = block.levels
    } else if (mode === "nullWithCombined") {
        if (block.levels !== null || !block.whileCombined) {
            return fail(`キーワード【${kw.name}】は Lv の無い【合体時】の見出しの形だけが観測されている`)
        }
        levels = null
    } else {
        if (block.levels !== null) {
            return fail(`キーワード【${kw.name}】は Lv の無い見出しの形だけが観測されている（Lv 付きは手書きの levels が1通りに決まらない）`)
        }
        levels = null
    }

    // 【キーワード：値】の値 → 手書きの欄（規則が param を持たない従来のキーワードは値を読まない）
    let fields: Record<string, unknown> = {}
    if (rule.param) {
        const parsed = rule.param(kw.param)
        if (parsed === null) return fail(`キーワード【${kw.name}】の値「${kw.param ?? ""}」を手書きの欄に写す規則なし`)
        fields = parsed
    }

    // 本文（見出し行の直後とブロック末尾の改行は行の区切りなので除く）
    const body = effect.slice(block.body.start, block.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    if (body === "") return fail(`キーワード【${kw.name}】のブロックに本文が無い（定型の説明文が観測されていない）`)
    if (rule.bodyFields) {
        const hit = rule.bodyFields.find((b) => b.re.test(body))
        if (!hit) return fail(`キーワード【${kw.name}】の本文が定型の説明文と一致しない`)
        fields = { ...fields, ...hit.fields }
    } else {
        const bodies = [...rule.bodies, ...(kw.param !== null ? (rule.paramBodies?.(kw.param) ?? []) : [])]
        if (!bodies.some((re) => re.test(body))) {
            return fail(`キーワード【${kw.name}】の本文が定型の説明文と一致しない`)
        }
    }

    // Omit<EffectDef,"id"> はユニオンの共通欄しか残らないため、keyword 欄への代入はキャスト要る
    const combinedVal = whileCombinedOverride !== undefined ? whileCombinedOverride : block.whileCombined ? true : undefined
    const withLevels = (e: Record<string, unknown>): CompiledEntry["effect"] =>
        ({ ...e, levels, ...(combinedVal ? { whileCombined: combinedVal } : {}) }) as unknown as CompiledEntry["effect"]
    const effects: Record<string, unknown>[] = rule.customEntries
        ? rule.customEntries(fields, block)
        : [{ kind: "keyword", keyword: rule.keyword, ...(rule.paramToEntry === false ? {} : fields) }, ...(rule.pairs?.(fields) ?? [])]
    return {
        // 敷り詰めの文字は先頭の keyword エントリの区間が覆うため、対になるエントリの
        // spans は空（lower の lendSelfThisTurn と同じ扱い）
        entries: effects.map((e, i) => ({
            effect: withLevels(e),
            spans: i === 0 ? [block.span] : [],
            rules: [rule.id],
        })),
    }
}
