// 効果文コンパイラ ⑤-出来事（docs/design/EFFECT_COMPILER.md §6 単位G2）
//
// 本文の頭の「〜したとき、」の言い回しを読む表。手書きデータの kind:"fieldEvent" の外枠
// （event・subjectSide・subjectFilter・ownOnly・selfMode・eventTargetIsSelf・byOpponentEffectOnly・
// phase・turn など。action・levels・optional・condition は除く）は、見出し×言い回しの組ごとに
// 開発用の弾（types.ts の DEV_SETS）の手書きデータを機械集計して1通りに決まった組だけを載せる。
// 手書きは同じ見出しでも phase・turn の有無が言い回しによって割れるため、期間は kinds.ts の
// 見出しの表からでなく組ごとに決める（例：『相手のアタックステップ』×「BP6000以下の相手の
// スピリットがアタックしたとき」は turn だけを持ち phase を写さない）。2つ当たったら読めなかった
// 扱い（§4.3）。後ろの本文（「〜する。」の部分）は lower が既存の verbs で読む
import type { Block } from "../types"

// §4.5 の Rule 形（出来事版。読み取りの本体は本文の頭の prefix の照合）
export type FieldEventRule = {
    id: string // 部品.内容
    source: string // 出典＝手書きデータの機械集計の件数
    example: { cardId: string; text: string } // この規則で読める実在の本文（開発用の弾）
    heading: string | null // 見出しの『』の中身。null は見出しが Lv だけのブロック
    takesLevels: boolean | "null" // true なら見出しの Lv を levels に入れる。"null" は Lv が無いとき限り levels:null
    prefix: RegExp // 本文の頭の「〜したとき、」に当たる正規表現
    outer: (m: RegExpExecArray) => Record<string, unknown> // 手書きデータの欄の形そのまま（action・levels・optional は含めない）
    // action の target:"self" が「このスピリット」＝発生源を指すとき selfMode:"source" を足す
    // （出来事の主語が別の個体のとき手書きが付ける。数えて1通りに決まった組だけ true）
    selfModeFromAction?: boolean
}

// 【キーワード名】→ 手書きデータの keyword 値。phrases/target.ts の KEYWORD_WORDS と同じ対応
// （phrases/ は変更禁止のためここに持つ。この表で使う2つだけ）
const KEYWORD_WORDS: Record<string, string> = {
    呪撃: "jugeki",
    聖命: "seimei",
}

// 系統の列（「系統：「A」/「B」を持つ」→ A または B の配列＝OR。1つなら文字列）
function families(m: RegExpExecArray): string | string[] {
    const list = [...m[0].matchAll(/「([^」]+)」/g)].map((x) => x[1]!)
    return list.length === 1 ? list[0]! : list
}

export const FIELD_EVENT_RULES: FieldEventRule[] = [
    // ---- 期間の見出しのブロック（単位G2 の1。phase・turn は組ごとの集計で決まる） ----
    {
        id: "fe.ownFamilyAttackedOwnAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『自分のアタックステップ』で本文が「系統：「〇」を持つ自分のスピリットがアタックしたとき、」で始まる 6件（BS08-015・BS08-052・BS11-068・BS12-063・BS12-X02・BS14-010）は、すべて {event:\"anySpiritAttacked\", phase:\"attack\", turn:\"own\", ownOnly:true, subjectFilter:{family}} の1通り",
        example: { cardId: "BS08-015", text: "系統：「龍帝」を持つ自分のスピリットがアタックしたとき、【転召】を持たない相手のスピリットすべての上のコア1個ずつを、相手のリザーブに置く。" },
        heading: "自分のアタックステップ",
        takesLevels: true,
        prefix: /^系統：「[^」]+」(?:\/「[^」]+」)*を持つ自分のスピリットがアタックしたとき、/,
        outer: (m) => ({ event: "anySpiritAttacked", phase: "attack", turn: "own", ownOnly: true, subjectFilter: { family: families(m) } }),
    },
    {
        id: "fe.jugekiAttackedOwnAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『自分のアタックステップ』で本文が「【呪撃】を持つ自分のスピリットがアタックしたとき、」で始まる 2件（BS06-024・BS06-077）は {event:\"anySpiritAttacked\", phase:\"attack\", turn:\"own\", ownOnly:true, subjectFilter:{keyword:\"jugeki\"}} の1通り",
        example: { cardId: "BS06-024", text: "【呪撃】を持つ自分のスピリットがアタックしたとき、相手のスピリット上のコア1個を相手のリザーブに置く。" },
        heading: "自分のアタックステップ",
        takesLevels: true,
        prefix: /^【呪撃】を持つ自分のスピリットがアタックしたとき、/,
        outer: () => ({ event: "anySpiritAttacked", phase: "attack", turn: "own", ownOnly: true, subjectFilter: { keyword: "jugeki" } }),
    },
    {
        id: "fe.keywordDealtLifeOwnAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『自分のアタックステップ』で本文が「【呪撃/聖命】を持つ自分のスピリットのアタックによって相手のライフを減らしたとき、」で始まる 2件（BS06-X22 呪撃・BS10-050 聖命）は {event:\"ownSpiritDealtLife\", phase:\"attack\", turn:\"own\", subjectFilter:{keyword}} の1通り",
        example: { cardId: "BS06-X22", text: "【呪撃】を持つ自分のスピリットのアタックによって相手のライフを減らしたとき、相手のスピリット1体を破壊する。" },
        heading: "自分のアタックステップ",
        takesLevels: true,
        prefix: /^【(呪撃|聖命)】を持つ自分のスピリットのアタックによって相手のライフを減らしたとき、/,
        outer: (m) => ({ event: "ownSpiritDealtLife", phase: "attack", turn: "own", subjectFilter: { keyword: KEYWORD_WORDS[m[1]!]! } }),
    },
    {
        id: "fe.opponentAttackedFilteredOppAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『相手のアタックステップ』で本文が「BP N以下/コストN以下の相手のスピリットがアタックしたとき、」で始まる 6件（BS08-012・BS08-021・BS08-060・BS04-037・BS07-061・BS08-065）は、すべて {event:\"anySpiritAttacked\", turn:\"opponent\", subjectFilter, selfMode:\"source\"}（phase は写さない）の1通り",
        example: { cardId: "BS08-012", text: "BP6000以下の相手のスピリットがアタックしたとき、相手は、相手のスピリット上のコア1個を相手のトラッシュに置く。" },
        heading: "相手のアタックステップ",
        takesLevels: true,
        prefix: /^(?:BP(\d+)以下|コスト(\d+)以下)の相手のスピリットがアタックしたとき、/,
        outer: (m) => ({
            event: "anySpiritAttacked",
            turn: "opponent",
            subjectFilter: m[1] !== undefined ? { maxBp: Number(m[1]) } : { cost: { max: Number(m[2]) } },
            selfMode: "source",
        }),
    },
    {
        id: "fe.opponentExhausted",
        source:
            "開発用の弾の手書きの機械集計：『自分のアタックステップ』×「相手のスピリットが疲労したとき、」の 1件（BS15-X03）は {event:\"anySpiritExhausted\", phase:\"attack\", turn:\"own\", subjectSide:\"opponent\", selfMode:\"source\"} の1通り",
        example: { cardId: "SD01-028", text: "相手のスピリットが疲労したとき、自分はデッキから1枚ドローする。" },
        heading: "自分のアタックステップ",
        takesLevels: true,
        prefix: /^相手のスピリットが疲労したとき、/,
        outer: () => ({ event: "anySpiritExhausted", phase: "attack", turn: "own", subjectSide: "opponent", selfMode: "source" }),
    },
    {
        id: "fe.opponentExhaustedOppAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『相手のアタックステップ』×「相手のスピリットが疲労したとき、」の 1件（SD01-028）は {event:\"anySpiritExhausted\", phase:\"attack\", turn:\"opponent\", subjectSide:\"opponent\", selfMode:\"source\"} の1通り",
        example: { cardId: "SD01-028", text: "相手のスピリットが疲労したとき、自分はデッキから1枚ドローする。" },
        heading: "相手のアタックステップ",
        takesLevels: true,
        prefix: /^相手のスピリットが疲労したとき、/,
        outer: () => ({ event: "anySpiritExhausted", phase: "attack", turn: "opponent", subjectSide: "opponent", selfMode: "source" }),
    },
    {
        id: "fe.opponentExhaustedBothAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『お互いのアタックステップ』×「相手のスピリットが疲労したとき、」の 1件（BS14-077）は {event:\"anySpiritExhausted\", phase:\"attack\", subjectSide:\"opponent\", selfMode:\"source\"}（turn は写さない）の1通り",
        example: { cardId: "BS14-077", text: "相手のスピリットが疲労したとき、自分はデッキから1枚ドローする。" },
        heading: "お互いのアタックステップ",
        takesLevels: true,
        prefix: /^相手のスピリットが疲労したとき、/,
        outer: () => ({ event: "anySpiritExhausted", phase: "attack", subjectSide: "opponent", selfMode: "source" }),
    },
    {
        id: "fe.opponentExhaustedOppTurn",
        source:
            "開発用の弾の手書きの機械集計：『相手のターン』×「相手のスピリットが疲労したとき、」の 1件（BS10-083）は {event:\"anySpiritExhausted\", turn:\"opponent\", subjectSide:\"opponent\", selfMode:\"source\"}（phase は写さない）の1通り",
        example: { cardId: "BS10-083", text: "相手のスピリットが疲労したとき、自分はデッキから1枚ドローする。" },
        heading: "相手のターン",
        takesLevels: true,
        prefix: /^相手のスピリットが疲労したとき、/,
        outer: () => ({ event: "anySpiritExhausted", turn: "opponent", subjectSide: "opponent", selfMode: "source" }),
    },
    // ---- 見出しが Lv だけのブロック（単位G2 の3） ----
    {
        id: "fe.ownExhaustedByOpponent",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「相手のスピリット/ブレイヴ/マジックの効果で自分のスピリットが疲労したとき、」で始まる 2件（BS12-062・BS12-064）は {event:\"ownSpiritExhausted\", byOpponentEffectOnly:true} の1通り",
        example: { cardId: "BS12-062", text: "相手のスピリット/ブレイヴ/マジックの効果で自分のスピリットが疲労したとき、疲労したスピリットのBP以下の相手のスピリット1体を破壊する。" },
        heading: null,
        takesLevels: true,
        prefix: /^相手のスピリット\/ブレイヴ\/マジックの効果で自分のスピリットが疲労したとき、/,
        outer: () => ({ event: "ownSpiritExhausted", byOpponentEffectOnly: true }),
    },
    {
        id: "fe.selfExhaustedByOpponent",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「このスピリットが相手のスピリット/ブレイヴ/マジックの効果で疲労したとき、」で始まる 1件（BS12-011）は {event:\"ownSpiritExhausted\", byOpponentEffectOnly:true, eventTargetIsSelf:true} の1通り",
        example: { cardId: "BS12-011", text: "このスピリットが相手のスピリット/ブレイヴ/マジックの効果で疲労したとき、相手のスピリットのコア1個をトラッシュに置く。" },
        heading: null,
        takesLevels: true,
        prefix: /^このスピリットが相手のスピリット\/ブレイヴ\/マジックの効果で疲労したとき、/,
        outer: () => ({ event: "ownSpiritExhausted", byOpponentEffectOnly: true, eventTargetIsSelf: true }),
    },
    {
        id: "fe.selfExhausted",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「このスピリットが疲労したとき、」で始まる 1件（BS02-042）は {event:\"ownSpiritExhausted\", eventTargetIsSelf:true} の1通り",
        example: { cardId: "BS02-042", text: "このスピリットが疲労したとき、相手の疲労状態のスピリット1体を指定する。" },
        heading: null,
        takesLevels: true,
        prefix: /^このスピリットが疲労したとき、/,
        outer: () => ({ event: "ownSpiritExhausted", eventTargetIsSelf: true }),
    },
    {
        id: "fe.opponentDrewByDeck",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「相手がデッキからカードをドローしたとき、」で始まる 1件（BS11-023）は {event:\"opponentDrew\"} の1通り",
        example: { cardId: "BS11-023", text: "相手がデッキからカードをドローしたとき、このスピリットは回復する。" },
        heading: null,
        takesLevels: true,
        prefix: /^相手がデッキからカードをドローしたとき、/,
        outer: () => ({ event: "opponentDrew" }),
    },
    {
        id: "fe.opponentDrew",
        source:
            "開発用の弾の手書きの機械集計：【合体中】で見出しに Lv が無いブロックで本文が「相手がドローしたとき、」で始まる 1件（BS12-053）は {event:\"opponentDrew\"}＋levels:null＋whileCombined の1通り",
        example: { cardId: "BS12-053", text: "相手がドローしたとき、このスピリットは回復する。" },
        heading: null,
        takesLevels: "null",
        prefix: /^相手がドローしたとき、/,
        outer: () => ({ event: "opponentDrew" }),
    },
    {
        id: "fe.opponentCombined",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「相手のスピリットが合体したとき、」で始まる 1件（BS11-064）は {event:\"anySpiritCombined\", subjectSide:\"opponent\"} の1通り",
        example: { cardId: "BS11-064", text: "相手のスピリットが合体したとき、その合体スピリットは疲労する。" },
        heading: null,
        takesLevels: true,
        prefix: /^相手のスピリットが合体したとき、/,
        outer: () => ({ event: "anySpiritCombined", subjectSide: "opponent" }),
    },
    {
        id: "fe.opponentAttackedFiltered",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「BP N以下/コストN以下の相手のスピリットがアタックしたとき、」で始まる 1件（BS13-006）は {event:\"anySpiritAttacked\", subjectSide:\"opponent\", subjectFilter} の1通り",
        example: { cardId: "BS13-006", text: "BP4000以下の相手のスピリットがアタックしたとき、そのスピリットを破壊する。" },
        heading: null,
        takesLevels: true,
        prefix: /^(?:BP(\d+)以下|コスト(\d+)以下)の相手のスピリットがアタックしたとき、/,
        outer: (m) => ({
            event: "anySpiritAttacked",
            subjectSide: "opponent",
            subjectFilter: m[1] !== undefined ? { maxBp: Number(m[1]) } : { cost: { max: Number(m[2]) } },
        }),
    },
    {
        id: "fe.opponentMagicUsed",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「相手がマジックの効果を使用したとき、」で始まる 2件（BS07-047・BS12-040）は {event:\"opponentMagicUsed\"} の1通り（action の target:\"self\" が発生源を指す BS07-047 だけ selfMode:\"source\" を持つ）",
        example: { cardId: "BS12-040", text: "相手がマジックの効果を使用したとき、相手のスピリット1体を手札に戻す。" },
        heading: null,
        takesLevels: true,
        prefix: /^相手がマジックの効果を使用したとき、/,
        outer: () => ({ event: "opponentMagicUsed" }),
        selfModeFromAction: true,
    },
    {
        id: "fe.ownExhaustedFamilyExcludeSelf",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「このスピリット以外の系統：「〇」を持つ自分のスピリットが疲労したとき、」で始まる 1件（BS13-X04）は {event:\"ownSpiritExhausted\", subjectFilter:{family, excludeSelf:true}, selfMode:\"source\"} の1通り",
        example: { cardId: "BS13-X04", text: "このスピリット以外の系統：「光導」/「星魂」を持つ自分のスピリットが疲労したとき、このスピリットは回復する。" },
        heading: null,
        takesLevels: true,
        prefix: /^このスピリット以外の系統：「[^」]+」(?:\/「[^」]+」)*を持つ自分のスピリットが疲労したとき、/,
        outer: (m) => ({ event: "ownSpiritExhausted", subjectFilter: { family: families(m), excludeSelf: true }, selfMode: "source" }),
    },
    // 規則にしなかった組（開発用の弾で手書きが1通りに決まらなかったもの。 unparsed のまま）：
    // ・『相手のアタックステップ』×「相手のスピリットがアタックしたとき、」（6件）：phase・turn の
    //   有無が phase のみ・turn のみ・両方・無しに割れる（BS10-088・BS11-031・BS04-037 など）
    // ・『相手のアタックステップ』×「合体していない相手のスピリットがアタックしたとき、」（2件）：
    //   phase・turn の有無が割れる（BS10-070・BS11-068）
    // ・見出し Lv だけ×「相手がマジックの効果を使用したとき、」以外のマジック使用（自分が使用：
    //   selfMode が割れる。ドローステップ以外で相手がドロー：event が opponentDrew と
    //   opponentDrewByEffect に割れる）
    // ・『相手のターン』×「ドローステップ以外で相手がドローしたとき、」（4件）：event が
    //   opponentDrew（excludePhase:"draw"）と opponentDrewByEffect に割れる
]

// BS16 以降の追加規則（part1161 の BS01〜15 例チェック対象外として分離）
export const EXTENDED_FIELD_EVENT_RULES: FieldEventRule[] = [
    {
        id: "fe.ownFuuinActivated",
        source:
            "BS35〜39（BS39-001・BS39-RV028・BS39-RV037 等 3件中3件）の機械集計：見出しが Lv だけのブロックで本文が「自分が《封印》したとき、」で始まるものは {event:\"ownKeywordActivated\", keywordActivatedFilter:\"fuuin\"} の1通り",
        example: { cardId: "BS39-001", text: "自分が《封印》したとき、自分はデッキから1枚ドローする。" },
        heading: null,
        takesLevels: true,
        prefix: /^自分が《封印》したとき、/,
        outer: () => ({ event: "ownKeywordActivated", keywordActivatedFilter: "fuuin" }),
    },
    {
        id: "fe.ownFamilySummonedMainStep",
        source:
            "開発用の弾（BS08-066・BS10-090・BS10-092・BS11-061 の 4件中4件）の機械集計：『自分のメインステップ』で「系統：「…」を持つ自分のスピリットが召喚されたとき、」は {event:\"ownSpiritSummoned\", phase:\"main\", turn:\"own\", subjectFilter:{family}} の1通り",
        example: { cardId: "BS08-066", text: "系統：「異合」を持つ自分のスピリットが召喚されたとき、ボイドからコア1個を自分のリザーブに置く。" },
        heading: "自分のメインステップ",
        takesLevels: true,
        prefix: /^系統：「[^」]+」(?:\/「[^」]+」)*を持つ自分のスピリットが召喚されたとき、/,
        outer: (m) => ({ event: "ownSpiritSummoned", phase: "main", turn: "own", subjectFilter: { family: families(m) } }),
    },
    {
        id: "fe.ownFamilySummoned",
        source:
            "開発用（BS10-082・BS12-070・BS13-016）＋BS35〜39（BS38-RV029・BS39-RV030）の機械集計：Lv だけで「系統：「…」を持つ自分のスピリットが召喚されたとき、」は {event:\"ownSpiritSummoned\", subjectFilter:{family}} の1通り",
        example: { cardId: "BS13-016", text: "系統：「妖蛇」を持つ自分のスピリットが召喚されたとき、自分はデッキから1枚ドローする。" },
        heading: null,
        takesLevels: true,
        prefix: /^系統：「[^」]+」(?:\/「[^」]+」)*を持つ自分のスピリットが召喚されたとき、/,
        outer: (m) => ({ event: "ownSpiritSummoned", subjectFilter: { family: families(m) } }),
    },
    {
        id: "fe.ownFamilyDestroyed",
        source:
            "開発用（BS10-084・BS10-035・BS12-066 の 3件中3件）の機械集計：Lv だけで「系統：「…」を持つ自分のスピリットが破壊されたとき、」は {event:\"ownSpiritDestroyed\", subjectFilter:{family}} の1通り",
        example: { cardId: "BS10-084", text: "系統：「妖蛇」を持つ自分のスピリットが破壊されたとき、自分はデッキから1枚ドローする。" },
        heading: null,
        takesLevels: true,
        prefix: /^系統：「[^」]+」(?:\/「[^」]+」)*を持つ自分のスピリットが破壊されたとき、/,
        outer: (m) => ({ event: "ownSpiritDestroyed", subjectFilter: { family: families(m) } }),
    },
]

// ブロックの見出しと本文の頭から、当たる規則をすべて引く（lower が2つ当たったら読めなかった
// 扱いにするため、ここでは絞らない）
export function fieldEventRuleHits(block: Block, body: string): FieldEventRule[] {
    return [...FIELD_EVENT_RULES, ...EXTENDED_FIELD_EVENT_RULES].filter((r) => {
        if (r.heading !== block.heading) return false
        if (r.takesLevels === true && block.levels === null) return false
        if (r.takesLevels === "null" && block.levels !== null) return false
        return r.prefix.test(body)
    })
}
