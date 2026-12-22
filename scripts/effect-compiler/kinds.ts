// 効果文コンパイラ ④-種類（docs/design/EFFECT_COMPILER.md §4.4・§6 単位H・M1）
//
// 見出し（Block の timing・heading・whileCombined・levels）→ 効果定義の外枠（kind・trigger・
// step・turn・event など。手書きデータの欄の形そのまま）を決める規則の表。§4.4 の方式で、
// 開発用の弾（types.ts の DEV_SETS）の手書きデータから機械的に起こした：見出しの形ごとに
// 手書きの外枠を数え、本文が1文で verbs に読めたもののうち外枠が1通りに決まった組だけを
// 規則にする。割れた組（『このスピリットのバトル時』『このスピリットのブロック時』は
// 手書きの eventTarget が use/ignore に割れる）は載せず、読めなかった扱いにする。
// levels・whileCombined・condition・optional・action はここで決めず lower が見出しと本文から入れる
import type { Block } from "./types"

// §4.5 の Rule 形（種類版。読み取りの本体は headers の照合）
export type KindRule = {
    id: string // 部品.内容
    source: string // 出典＝手書きデータの機械集計の件数
    example: { cardId: string; text: string } // この規則で読める実在の見出し行（開発用の弾）
    headers: { timing: Block["timing"]; heading: string | null; whileCombined: boolean }[]
    takesLevels: boolean | "null" // true なら見出しの Lv を levels に入れる（Lv が無ければ読めない）。"null" は見出しに Lv が無いとき限り levels:null を入れる
    outer: Record<string, unknown> // 手書きデータの欄の形そのまま（levels・action は含めない）
    // 「アタック/ブロック時」「消滅/破壊時」など1見出しから複数エントリが出る規則の外枠の列。
    // 省略時は [outer] の1件
    outers?: Record<string, unknown>[]
    // 単位K『バトル中の見出し』：本文の頭の定型。bodyPrefix は本文がこの語で始まり、その部分を
    // trigger の条件として読み取る（lower が本文から除く）。bodyExcludePrefix は本文がこの語で
    // 始まるときこの規則を外す（別の規則が当たるため。2つ当たったら読めなかった扱い）
    bodyPrefix?: RegExp
    bodyExcludePrefix?: RegExp
    // 異魔神ブレイヴの【右合体時/中】【左合体時/中】専用（通常の【合体時/中】とは別扱い）
    sideCombinedOnly?: boolean
}

// 「BPを比べ相手のスピリットだけを破壊したとき、」：手書きは trigger:onBattleWin が持つ条件で、
// 見出しとこの本文の頭の組から trigger・heading が1通りに決まる（単位K）
const BP_WIN_PREFIX = /^BPを比べ相手のスピリットだけを破壊したとき、/

export const KIND_RULES: KindRule[] = [
    {
        id: "kind.magicFlash",
        source:
            "開発用の弾の手書きの機械集計：本文が1文で動詞に読めた「フラッシュ：」ブロック 160件中159件が {kind:\"magic\",timing:\"flash\"}（BS03-133 のみ注釈文から oncePerTurn を読むため対象外）",
        example: { cardId: "BS01-117", text: "フラッシュ：" },
        headers: [{ timing: "flash", heading: null, whileCombined: false }],
        takesLevels: false,
        outer: { kind: "magic", timing: "flash" },
    },
    {
        id: "kind.magicMain",
        source: "開発用の弾の手書きの機械集計：本文が1文で動詞に読めた「メイン：」ブロック 16件中16件が {kind:\"magic\",timing:\"main\"}",
        example: { cardId: "BS01-117", text: "メイン：" },
        headers: [{ timing: "main", heading: null, whileCombined: false }],
        takesLevels: false,
        outer: { kind: "magic", timing: "main" },
    },
    {
        id: "kind.onAttack",
        source:
            "開発用の弾の手書きの機械集計：『このスピリットのアタック時』で本文が1文で動詞に読めた 56件（「〜できる」を除く52件・含む4件）は、条件の有無に関係なく外枠は {kind:\"triggered\",trigger:\"onAttack\"} 1通り（SD17-X01 の keyword:\"rensa\" は直後の【連鎖】ブロックから来るラベルで、lower がそのブロックを読めなかった扱いにする）",
        example: { cardId: "BS01-034", text: "Lv1･Lv2『このスピリットのアタック時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        bodyExcludePrefix: BP_WIN_PREFIX,
    },
    {
        id: "kind.onSummon",
        source: "開発用の弾の手書きの機械集計：『このスピリットの召喚時』で本文が1文で動詞に読めた 82件（「〜できる」を除く78件・含む4件）の外枠は {kind:\"triggered\",trigger:\"onSummon\"} 1通り",
        example: { cardId: "BS01-017", text: "Lv1･Lv2『このスピリットの召喚時』" },
        headers: [{ timing: null, heading: "このスピリットの召喚時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onSummon" },
    },
    {
        id: "kind.onSummonBrave",
        source: "開発用の弾の手書きの機械集計：『このブレイヴの召喚時』で本文が1文で動詞に読めた 9件の外枠は {kind:\"triggered\",trigger:\"onSummon\"} 1通り",
        example: { cardId: "BS10-061", text: "Lv1『このブレイヴの召喚時』" },
        headers: [{ timing: null, heading: "このブレイヴの召喚時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onSummon" },
    },
    {
        id: "kind.onAttackCombined",
        source: "開発用の弾の手書きの機械集計：【合体時】『このスピリットの合体アタック時』で本文が1文で動詞に読め、見出しに Lv のある 3件の外枠は {kind:\"triggered\",trigger:\"onAttack\"}＋whileCombined 1通り",
        example: { cardId: "BS10-029", text: "【合体時】Lv2･Lv3『このスピリットの合体アタック時』" },
        headers: [{ timing: null, heading: "このスピリットの合体アタック時", whileCombined: true }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        bodyExcludePrefix: BP_WIN_PREFIX,
    },
    {
        id: "kind.onDestroy",
        source: "開発用の弾の手書きの機械集計：『このスピリットの破壊時』で本文が1文で動詞に読めた 47件（「〜できる」を除く46件・含む1件）の外枠は {kind:\"triggered\",trigger:\"onDestroy\"} 1通り",
        example: { cardId: "BS01-032", text: "Lv2『このスピリットの破壊時』" },
        headers: [{ timing: null, heading: "このスピリットの破壊時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onDestroy" },
    },
    {
        id: "kind.onDeploy",
        source: "開発用の弾の手書きの機械集計：『このネクサスの配置時』で本文が1文で動詞に読めた 2件の外枠は {kind:\"triggered\",trigger:\"onDeploy\"} 1通り",
        example: { cardId: "BS12-063", text: "Lv1･Lv2『このネクサスの配置時』" },
        headers: [{ timing: null, heading: "このネクサスの配置時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onDeploy" },
    },
    {
        id: "kind.stepStartOpponent",
        source: "開発用の弾の手書きの機械集計：『相手のスタートステップ』で本文が1文で動詞に読めた 5件の外枠は {kind:\"step\",step:\"start\",turn:\"opponent\"} 1通り",
        example: { cardId: "BS01-109", text: "Lv1･Lv2『相手のスタートステップ』" },
        headers: [{ timing: null, heading: "相手のスタートステップ", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "start", turn: "opponent" },
    },
    {
        id: "kind.stepStartOwn",
        source: "開発用の弾の手書きの機械集計：『自分のスタートステップ』で本文が1文で動詞に読めた 7件の外枠は {kind:\"step\",step:\"start\",turn:\"own\"} 1通り",
        example: { cardId: "BS01-112", text: "Lv1･Lv2『自分のスタートステップ』" },
        headers: [{ timing: null, heading: "自分のスタートステップ", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "start", turn: "own" },
    },
    {
        id: "kind.stepEndOwn",
        source: "開発用の弾の手書きの機械集計：『自分のエンドステップ』で本文が1文で動詞に読めた 10件の外枠は {kind:\"step\",step:\"end\",turn:\"own\"} 1通り",
        example: { cardId: "BS01-106", text: "Lv2『自分のエンドステップ』" },
        headers: [{ timing: null, heading: "自分のエンドステップ", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "end", turn: "own" },
    },
    {
        id: "kind.stepDrawOwn",
        source: "開発用の弾の手書きの機械集計：『自分のドローステップ』で本文が1文で動詞に読めた 3件の外枠は {kind:\"step\",step:\"draw\",turn:\"own\"} 1通り",
        example: { cardId: "BS14-074", text: "Lv2『自分のドローステップ』" },
        headers: [{ timing: null, heading: "自分のドローステップ", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "draw", turn: "own" },
    },
    {
        id: "kind.fieldEventOwnBurstActivated",
        source: "開発用の弾の手書きの機械集計：『自分のバースト発動後』で本文が1文で動詞に読めた 3件の外枠は {kind:\"fieldEvent\",event:\"ownBurstActivated\"} 1通り",
        example: { cardId: "BS14-X05", text: "Lv3『自分のバースト発動後』" },
        headers: [{ timing: null, heading: "自分のバースト発動後", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "fieldEvent", event: "ownBurstActivated" },
    },
    // ---- ここから先は単位K『バトル中の見出し』（見出し×本文の頭で trigger が分かる組） ----
    {
        id: "kind.onBattleWinAttack",
        source:
            "開発用の弾の手書きの機械集計：『このスピリットのアタック時』で本文が「BPを比べ相手のスピリットだけを破壊したとき、」で始まる 23件の外枠は {kind:\"triggered\",trigger:\"onBattleWin\",heading:\"attack\"} 1通り",
        example: { cardId: "BS01-X03", text: "Lv2･Lv3『このスピリットのアタック時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onBattleWin", heading: "attack" },
        bodyPrefix: BP_WIN_PREFIX,
    },
    {
        id: "kind.onBattleWinBlock",
        source:
            "開発用の弾の手書きの機械集計：『このスピリットのブロック時』で本文が「BPを比べ相手のスピリットだけを破壊したとき、」で始まる 7件の外枠は {kind:\"triggered\",trigger:\"onBattleWin\",heading:\"block\"} 1通り",
        example: { cardId: "BS02-041", text: "Lv2『このスピリットのブロック時』" },
        headers: [{ timing: null, heading: "このスピリットのブロック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onBattleWin", heading: "block" },
        bodyPrefix: BP_WIN_PREFIX,
    },
    {
        id: "kind.onBattleWinBlockCombined",
        source:
            "開発用の弾の手書きの機械集計：【合体時】『このスピリットのブロック時』で本文が「BPを比べ相手のスピリットだけを破壊したとき、」で始まる 2件（BS10-072・BS11-056。見出しに Lv は無く手書きの levels は null）の外枠は {kind:\"triggered\",trigger:\"onBattleWin\",heading:\"block\"}＋whileCombined 1通り",
        example: { cardId: "BS10-072", text: "【合体時】『このスピリットのブロック時』" },
        headers: [{ timing: null, heading: "このスピリットのブロック時", whileCombined: true }],
        takesLevels: "null",
        outer: { kind: "triggered", trigger: "onBattleWin", heading: "block" },
        bodyPrefix: BP_WIN_PREFIX,
    },
    // 単位K の積み残し（2026-12-02 メインループ決定）：開発用では 3件とも triggered/onBattleWin
    // の1通り。確認用で 1枚（battleWon 形のブレイヴ）が食い違いに後戻りするが、その1枚は
    // data/compile-baseline.json の triage に載せてメインループが判定する
    {
        id: "kind.onBattleWinAttackCombined",
        source:
            "開発用の弾の手書きの機械集計：【合体時】『このスピリットの合体アタック時』で本文が「BPを比べ相手のスピリットだけを破壊したとき、」で始まる 3件（BS10-063・BS10-065・BS14-069。見出しに Lv は無く手書きの levels は null）の外枠は {kind:\"triggered\",trigger:\"onBattleWin\",heading:\"attack\"}＋whileCombined 1通り",
        example: { cardId: "BS10-063", text: "【合体時】『このスピリットの合体アタック時』" },
        headers: [{ timing: null, heading: "このスピリットの合体アタック時", whileCombined: true }],
        takesLevels: "null",
        outer: { kind: "triggered", trigger: "onBattleWin", heading: "attack" },
        bodyPrefix: BP_WIN_PREFIX,
    },
    // ---- ここから先は再開（2026-12-22）：BS35〜39 で件数の多い見出しから順に足した規則 ----
    {
        id: "kind.onAttackWhileCombined",
        source:
            "開発用・BS35〜39 の機械集計：【合体時/合体中】Lv『このスピリットのアタック時』で本文が「BPを比べ…」以外の動詞 2件（BS13-X01・BS19-X01）＋BS35〜39 の 4件はすべて {kind:\"triggered\",trigger:\"onAttack\"}＋whileCombined 1通り",
        example: { cardId: "BS13-X01", text: "【合体中】Lv3『このスピリットのアタック時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック時", whileCombined: true }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        bodyExcludePrefix: BP_WIN_PREFIX,
    },
    {
        id: "kind.stepEndOpponent",
        source:
            "開発用の弾の手書きの機械集計：『相手のエンドステップ』で本文が1文の 5件（BS04-050・BS08-058・BS09-058 等）はすべて {kind:\"step\",step:\"end\",turn:\"opponent\"} 1通り",
        example: { cardId: "BS08-058", text: "Lv2『相手のエンドステップ』" },
        headers: [{ timing: null, heading: "相手のエンドステップ", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "end", turn: "opponent" },
    },
    {
        id: "kind.stepAttackOpponentByBody",
        source:
            "開発用の弾の手書きの機械集計：『相手のアタックステップ』で本文が「ステップ開始時、」で始まる 16件（BS01-113・BS02-057・BS03-103 等）はすべて {kind:\"step\",step:\"attack\",turn:\"opponent\"} 1通り",
        example: { cardId: "BS01-113", text: "Lv2『相手のアタックステップ』" },
        headers: [{ timing: null, heading: "相手のアタックステップ", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "attack", turn: "opponent" },
        bodyPrefix: /^ステップ開始時、/,
    },
    {
        id: "kind.onAttackOrBlockCombined",
        source:
            "開発用・BS35〜39 の機械集計：【合体時/合体中】Lv『このスピリットのアタック/ブロック時』の 2件（BS12-X04・BS20-044）＋BS35〜39 の 2件（BS37-010・BS37-045）はすべて onAttack＋onBlock(eventTarget:\"ignore\") の2エントリ1通り",
        example: { cardId: "BS12-X04", text: "【合体中】Lv2･Lv3『このスピリットのアタック/ブロック時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック/ブロック時", whileCombined: true }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        outers: [
            { kind: "triggered", trigger: "onAttack" },
            { kind: "triggered", trigger: "onBlock", eventTarget: "ignore" },
        ],
        bodyExcludePrefix: BP_WIN_PREFIX,
    },
    // 規則にしなかった組（開発用の弾で手書きが1通りに決まらなかったもの。すべて unparsed のまま）：
    // ・『このスピリットのバトル時』×「BPを比べ…」：14件が triggered/onBattleWin に対し BS01-025 の
    //   1件だけが kind:"battleWon" に割れる
    // ・『このスピリットのアタック時』『バトル時』×【合体時】×「BPを比べ…」：triggered/onBattleWin と
    //   kind:"battleWon" に割れる（X005A・BS13-053 など）
    // ・『このスピリットのブロック時』『バトル時』×その他の本文：eventTarget が use/ignore に割れる
]

// BS16 以降・BS35〜39 に初出する見出しの規則（part1150 の旧開発用 BS01〜15 検査と分離して保持）
const BATTLE_END_OR_WIN_PREFIX = /^(?:BPを比べ相手のスピリットだけを破壊したとき、|バトル終了時、|このバトルの間、)/

export const EXTENDED_KIND_RULES: KindRule[] = [
    {
        id: "kind.onAttackOrBlock",
        source:
            "新しい開発用（BS18-X01・BS20-026）と BS35〜39（BS35-031・BS35-XX01・BS37-003 等 6件）の機械集計：『このスピリットのアタック/ブロック時』で BP 勝ち・バトル終了時・自己BP+ 以外の本文は onAttack＋onBlock(eventTarget:\"ignore\") の2エントリ1通り",
        example: { cardId: "BS18-X01", text: "Lv2･Lv3『このスピリットのアタック/ブロック時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック/ブロック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        outers: [
            { kind: "triggered", trigger: "onAttack" },
            { kind: "triggered", trigger: "onBlock", eventTarget: "ignore" },
        ],
        bodyExcludePrefix: BATTLE_END_OR_WIN_PREFIX,
    },
    {
        id: "kind.onDestroyByOpponent",
        source:
            "開発用（SD23-001・SD24-001）と BS35〜39（BS35-013・BS35-039・BS37-021・BS38-RV018 等 7件）の機械集計：『相手によるこのスピリットの破壊時』の誘発効果はすべて {kind:\"triggered\",trigger:\"onDestroy\",condition:{selfDestroyedByOpponent:true}} 1通り（残る効果 BS37-053 は動詞に読めないため非該当）",
        example: { cardId: "SD23-001", text: "Lv1･Lv2『相手によるこのスピリットの破壊時』" },
        headers: [
            { timing: null, heading: "相手によるこのスピリットの破壊時", whileCombined: false },
            { timing: null, heading: "相手によるこのスピリットの破壊時", whileCombined: true },
        ],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onDestroy", condition: { selfDestroyedByOpponent: true } },
    },
    {
        id: "kind.onVanishOrDestroyByOpponent",
        source:
            "BS35〜39（BS35-012・BS36-041・BS36-046・BS38-036 の 4件中4件）の機械集計：『相手によるこのスピリットの消滅/破壊時』は onDestroy(selfDestroyedByOpponent:true)＋onVanish(selfVanishedByOpponent:true) の2エントリ1通り",
        example: { cardId: "BS35-012", text: "Lv1･Lv2『相手によるこのスピリットの消滅/破壊時』" },
        headers: [{ timing: null, heading: "相手によるこのスピリットの消滅/破壊時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onDestroy", condition: { selfDestroyedByOpponent: true } },
        outers: [
            { kind: "triggered", trigger: "onDestroy", condition: { selfDestroyedByOpponent: true } },
            { kind: "triggered", trigger: "onVanish", condition: { selfVanishedByOpponent: true } },
        ],
    },
    {
        id: "kind.stepAttackOpponent",
        source:
            "BS35〜39（BS35-035・BS35-036・BS36-031・BS36-036 の 4件中4件）の機械集計：『相手のアタックステップ開始時』は {kind:\"step\",step:\"attack\",turn:\"opponent\"} 1通り",
        example: { cardId: "BS35-035", text: "Lv2『相手のアタックステップ開始時』" },
        headers: [{ timing: null, heading: "相手のアタックステップ開始時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "attack", turn: "opponent" },
    },
    {
        id: "kind.stepAttackOwn",
        source:
            "BS35〜39（BS35-X01・BS37-XX02）の機械集計：『自分のアタックステップ開始時』は {kind:\"step\",step:\"attack\",turn:\"own\"} 1通り",
        example: { cardId: "BS35-X01", text: "Lv1･Lv2･Lv3『自分のアタックステップ開始時』" },
        headers: [{ timing: null, heading: "自分のアタックステップ開始時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "attack", turn: "own" },
    },
    {
        id: "kind.stepAttackBoth",
        source:
            "BS35〜39（BS35-X05）の機械集計：『お互いのアタックステップ開始時』は {kind:\"step\",step:\"attack\",turn:\"both\"} 1通り",
        example: { cardId: "BS35-X05", text: "Lv1･Lv2･Lv3『お互いのアタックステップ開始時』" },
        headers: [{ timing: null, heading: "お互いのアタックステップ開始時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "attack", turn: "both" },
    },
    {
        id: "kind.stepEndBoth",
        source:
            "BS35〜39（BS35-059）の機械集計：『お互いのエンドステップ』は {kind:\"step\",step:\"end\",turn:\"both\"} 1通り",
        example: { cardId: "BS35-059", text: "Lv1･Lv2『お互いのエンドステップ』" },
        headers: [{ timing: null, heading: "お互いのエンドステップ", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "step", step: "end", turn: "both" },
    },
    {
        id: "kind.onAttackUltimate",
        source:
            "BS35〜39（BS38-049・BS38-051・BS38-058 等）の機械集計：『このアルティメットのアタック時』は {kind:\"triggered\",trigger:\"onAttack\"} 1通り",
        example: { cardId: "BS38-051", text: "Lv4･Lv5『このアルティメットのアタック時』" },
        headers: [{ timing: null, heading: "このアルティメットのアタック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        bodyExcludePrefix: BP_WIN_PREFIX,
    },
    {
        id: "kind.onSummonUltimate",
        source:
            "開発用（SD19-010・SD20-X01・SD24-009 の 3件中3件）と BS35〜39 の機械集計：『このアルティメットの召喚時』は {kind:\"triggered\",trigger:\"onSummon\"} 1通り",
        example: { cardId: "SD19-010", text: "Lv3･Lv4『このアルティメットの召喚時』" },
        headers: [{ timing: null, heading: "このアルティメットの召喚時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onSummon" },
    },
    {
        id: "kind.onSummonOrDestroy",
        source:
            "BS35〜39（BS38-RVX02・BS39-016 の 2件中2件）の機械集計：『このスピリットの召喚/破壊時』は onSummon＋onDestroy の2エントリ1通り",
        example: { cardId: "BS39-002", text: "Lv1･Lv2『このスピリットの召喚/破壊時』" },
        headers: [{ timing: null, heading: "このスピリットの召喚/破壊時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onSummon" },
        outers: [
            { kind: "triggered", trigger: "onSummon" },
            { kind: "triggered", trigger: "onDestroy" },
        ],
    },
    {
        id: "kind.onSummonOrAttack",
        source:
            "BS35〜39（BS39-031・BS39-034 の 2件中2件）の機械集計：『このスピリットの召喚/アタック時』は onSummon＋onAttack の2エントリ1通り",
        example: { cardId: "BS39-031", text: "Lv1･Lv2･Lv3『このスピリットの召喚/アタック時』" },
        headers: [{ timing: null, heading: "このスピリットの召喚/アタック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onSummon" },
        outers: [
            { kind: "triggered", trigger: "onSummon" },
            { kind: "triggered", trigger: "onAttack" },
        ],
    },
    {
        id: "kind.onAttackOrDestroy",
        source:
            "BS35〜39（BS38-001）の機械集計：『このスピリットのアタック/破壊時』は onAttack＋onDestroy の2エントリ1通り",
        example: { cardId: "BS38-001", text: "Lv2『このスピリットのアタック/破壊時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック/破壊時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        outers: [
            { kind: "triggered", trigger: "onAttack" },
            { kind: "triggered", trigger: "onDestroy" },
        ],
    },
    {
        id: "kind.onSummonOrBlock",
        source:
            "BS35〜39（BS39-026）：『このスピリットの召喚/ブロック時』は onSummon＋onBlock(eventTarget:\"ignore\") の2エントリ",
        example: { cardId: "BS39-026", text: "Lv1･Lv2『このスピリットの召喚/ブロック時』" },
        headers: [{ timing: null, heading: "このスピリットの召喚/ブロック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onSummon" },
        outers: [
            { kind: "triggered", trigger: "onSummon" },
            { kind: "triggered", trigger: "onBlock", eventTarget: "ignore" },
        ],
    },
    {
        id: "kind.onAttackOrBlockUltimate",
        source:
            "BS35〜39（BS39-XX03）：『このアルティメットのアタック/ブロック時』は onAttack＋onBlock(eventTarget:\"ignore\") の2エントリ",
        example: { cardId: "BS39-XX03", text: "Lv3･Lv4･Lv5『このアルティメットのアタック/ブロック時』" },
        headers: [{ timing: null, heading: "このアルティメットのアタック/ブロック時", whileCombined: false }],
        takesLevels: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        outers: [
            { kind: "triggered", trigger: "onAttack" },
            { kind: "triggered", trigger: "onBlock", eventTarget: "ignore" },
        ],
        bodyExcludePrefix: BATTLE_END_OR_WIN_PREFIX,
    },
    {
        id: "kind.onAttackCombinedNullLv",
        source:
            "BS35〜39 異魔神ブレイヴの機械集計：【右合体時/左合体時/右合体中/左合体中】『このスピリットのアタック時』（Lvなし）は {kind:\"triggered\",trigger:\"onAttack\",levels:null}＋whileCombined(\"left\"|\"right\") 1通り",
        example: { cardId: "BS35-069", text: "【左合体時】『このスピリットのアタック時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック時", whileCombined: true }],
        takesLevels: "null",
        sideCombinedOnly: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        bodyExcludePrefix: BP_WIN_PREFIX,
    },
    {
        id: "kind.onAttackOrBlockCombinedNullLv",
        source:
            "BS35〜39 異魔神ブレイヴの機械集計：【右合体時/左合体時】『このスピリットのアタック/ブロック時』（Lvなし）は onAttack＋onBlock(eventTarget:\"ignore\",levels:null)＋whileCombined(\"left\"|\"right\") 1通り",
        example: { cardId: "BS35-069", text: "【右合体時】『このスピリットのアタック/ブロック時』" },
        headers: [{ timing: null, heading: "このスピリットのアタック/ブロック時", whileCombined: true }],
        takesLevels: "null",
        sideCombinedOnly: true,
        outer: { kind: "triggered", trigger: "onAttack" },
        outers: [
            { kind: "triggered", trigger: "onAttack" },
            { kind: "triggered", trigger: "onBlock", eventTarget: "ignore" },
        ],
        bodyExcludePrefix: BATTLE_END_OR_WIN_PREFIX,
    },
    {
        id: "kind.stepAttackOpponentCombinedNullLv",
        source:
            "BS35〜39 異魔神ブレイヴの機械集計：【左合体時/右合体時】『相手のアタックステップ開始時』（Lvなし）は {kind:\"step\",step:\"attack\",turn:\"opponent\",levels:null}＋whileCombined(\"left\"|\"right\") 1通り",
        example: { cardId: "BS38-CP05", text: "【左合体時】『相手のアタックステップ開始時』" },
        headers: [{ timing: null, heading: "相手のアタックステップ開始時", whileCombined: true }],
        takesLevels: "null",
        sideCombinedOnly: true,
        outer: { kind: "step", step: "attack", turn: "opponent" },
    },
]

// ---- 【バースト：条件】の行（単位G1。見出しの条件の文言 → kind:"burst" の外枠） ----
// 手書きは kind:"burst"＋event（＋subjectSide・byOpponentEffectOnly）＋本文の action。条件の文言
// ごとに手書きの外枠を数え、1通りに決まったものだけ規則にする。本文・thenPay の定型は lower が読む
export type BurstRule = {
    id: string // 部品.内容
    source: string // 出典＝手書きデータの機械集計の件数
    example: { cardId: string; text: string } // この規則で読める実在の見出し行（開発用の弾）
    condition: string // 【バースト：の後の文言
    outer: Record<string, unknown> // 手書きデータの欄の形そのまま（kind:"burst" と event を含む）
}

export const BURST_RULES: BurstRule[] = [
    {
        id: "burst.ownLifeDamaged",
        source:
            "開発用の弾の手書きの機械集計：【バースト：自分のライフ減少後】のブロック 21件の手書きの外枠は {kind:\"burst\",event:\"ownLifeDamaged\"} の1通り（condition・thenPay など本文から来る欄は除く）",
        example: { cardId: "SD06-007", text: "【バースト：自分のライフ減少後】" },
        condition: "自分のライフ減少後",
        outer: { kind: "burst", event: "ownLifeDamaged" },
    },
    {
        id: "burst.opponentSummonEffectResolved",
        source:
            "開発用の弾の手書きの機械集計：【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】のブロック 13件の手書きの外枠は {kind:\"burst\",event:\"opponentSummonEffectResolved\"} の1通り",
        example: { cardId: "SD06-010", text: "【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】" },
        condition: "相手の『このスピリット/ブレイヴの召喚時』発揮後",
        outer: { kind: "burst", event: "opponentSummonEffectResolved" },
    },
    {
        id: "burst.anySpiritAttackedOpponent",
        source:
            "開発用の弾の手書きの機械集計：【バースト：相手のスピリットのアタック後】のブロック 4件（BS15-053・BS15-078・BS15-080・BS15-X01）の手書きの外枠は {kind:\"burst\",event:\"anySpiritAttacked\",subjectSide:\"opponent\"} の1通り",
        example: { cardId: "BS15-078", text: "【バースト：相手のスピリットのアタック後】" },
        condition: "相手のスピリットのアタック後",
        outer: { kind: "burst", event: "anySpiritAttacked", subjectSide: "opponent" },
    },
    // 規則にしなかった条件（開発用の弾で手書きが1通りに決まらなかったもの。 unparsed のまま）：
    // ・【バースト：相手による自分のスピリット破壊後】（15件）：event は ownSpiritDestroyed＋
    //   byOpponentEffectOnly:true で一致するが、subjectSide:"own" の有無が 9件対 6件に割れる
    //   （BS14-095 など9件が持つのに対し BS14-091・BS15-017・X013 など6件が持たない）
]

// BS16 以降・十二神皇編（BS35〜39）のバースト条件規則（part1160 の旧開発用検査と分離して保持）
export const EXTENDED_BURST_RULES: BurstRule[] = [
    {
        id: "burst.opponentHandAdded",
        source:
            "全弾の機械集計：【Sバースト：相手の効果によって相手の手札が増えた後】8件中8件が {kind:\"burst\",event:\"opponentHandAdded\",byOpponentEffectOnly:true} 1通り",
        example: { cardId: "BS36-022", text: "【Sバースト：相手の効果によって相手の手札が増えた後】" },
        condition: "相手の効果によって相手の手札が増えた後",
        outer: { kind: "burst", event: "opponentHandAdded", byOpponentEffectOnly: true },
    },
    {
        id: "burst.opponentSpiritSummonEffectResolved",
        source:
            "全弾の機械集計：【Sバースト：相手の『このスピリットの召喚時』発揮後】は {kind:\"burst\",event:\"opponentSummonEffectResolved\",summonSourceTypes:[\"spirit\"]} 1通り",
        example: { cardId: "BS37-X06", text: "【Sバースト：相手の『このスピリットの召喚時』発揮後】" },
        condition: "相手の『このスピリットの召喚時』発揮後",
        outer: { kind: "burst", event: "opponentSummonEffectResolved", summonSourceTypes: ["spirit"] },
    },
    {
        id: "burst.opponentSpiritOrUltimateSummonEffectResolved",
        source:
            "全弾の機械集計：【Sバースト：相手の『このスピリット/アルティメットの召喚時』発揮後】は {kind:\"burst\",event:\"opponentSummonEffectResolved\",summonSourceTypes:[\"spirit\",\"ultimate\"]} 1通り",
        example: { cardId: "BS38-054", text: "【Sバースト：相手の『このスピリット/アルティメットの召喚時』発揮後】" },
        condition: "相手の『このスピリット/アルティメットの召喚時』発揮後",
        outer: { kind: "burst", event: "opponentSummonEffectResolved", summonSourceTypes: ["spirit", "ultimate"] },
    },
]

// ---- 期間の見出し（単位G2。『自分のアタックステップ』など「いつ効くか」だけを決める見出し） ----
// この見出しは種類を決めない（種類は本文の形で決まる。§7）。ここでは aura に足す期間の欄の形
// （AuraDef の phaseTurn・turn）だけを規則にする：見出しごとに手書きの欄を数え、1通りに決まった
// ものだけ載せる。fieldEvent に足す phase・turn は（見出し×出来事の言い回し）の組ごとに手書きが
// 割れるため、ここでは決めず、phrases/event.ts の表で組ごとに決める
export type PeriodHeadingRule = {
    id: string // 部品.内容
    source: string // 出典＝手書きデータの機械集計の件数
    example: { cardId: string; text: string } // この規則で読める実在の見出し行（開発用の弾）
    heading: string // 『』の中身
    // aura に足す期間（手書きデータの aura.phaseTurn・aura.turn の形そのまま。どちらかだけ持つ）
    aura: { phaseTurn?: { phase: "attack" | "main"; turn: "own" | "opponent" | "both" }; turn?: "own" | "opponent" }
}

export const PERIOD_HEADING_RULES: PeriodHeadingRule[] = [
    {
        id: "period.ownAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『自分のアタックステップ』で本文が「〜すべてをBP+Nする。」の aura 32件はすべて aura.phaseTurn {phase:\"attack\",turn:\"own\"}（「アタックしている」を対象に取る BS01-098 のみ期間を写さない。continuous.ts の規則で対象から区別）",
        example: { cardId: "BS02-054", text: "Lv1･Lv2『自分のアタックステップ』" },
        heading: "自分のアタックステップ",
        aura: { phaseTurn: { phase: "attack", turn: "own" } },
    },
    {
        id: "period.opponentAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『相手のアタックステップ』で本文が「〜すべてをBP+Nする。」の aura 11件はすべて aura.phaseTurn {phase:\"attack\",turn:\"opponent\"}",
        example: { cardId: "BS02-043", text: "Lv2『相手のアタックステップ』" },
        heading: "相手のアタックステップ",
        aura: { phaseTurn: { phase: "attack", turn: "opponent" } },
    },
    {
        id: "period.bothAttackStep",
        source:
            "開発用の弾の手書きの機械集計：『お互いのアタックステップ』で本文が「〜すべてをBP+Nする。」の aura 5件はすべて aura.phaseTurn {phase:\"attack\",turn:\"both\"}（BS01-106 のみ filter.inBattle で期間を写さない）",
        example: { cardId: "BS07-065", text: "Lv2『お互いのアタックステップ』" },
        heading: "お互いのアタックステップ",
        aura: { phaseTurn: { phase: "attack", turn: "both" } },
    },
    {
        id: "period.opponentTurn",
        source:
            "開発用の弾の手書きの機械集計：『相手のターン』で本文が「〜すべてをBP+Nする。」の aura は BS10-090 の1件で aura.turn \"opponent\"（ステップを絞らないため phaseTurn でなく turn。AuraDef の別軸）",
        example: { cardId: "BS10-090", text: "Lv1･Lv2『相手のターン』" },
        heading: "相手のターン",
        aura: { turn: "opponent" },
    },
    {
        id: "period.ownTurn",
        source:
            "開発用の弾の手書きの機械集計：『自分のターン』で本文が「〜すべてをBP+Nする。」の aura は BS10-079 の1件で aura.turn \"own\"（ステップを絞らないため phaseTurn でなく turn）",
        example: { cardId: "BS10-079", text: "Lv1･Lv2『自分のターン』" },
        heading: "自分のターン",
        aura: { turn: "own" },
    },
    // 規則にしなかった見出し（開発用の弾で aura の期間の欄が1通りに決まらなかった・実例が無いもの）：
    // ・『自分のメインステップ』『相手のメインステップ』『お互いのメインステップ』：本文が
    //   「〜すべてをBP+Nする。」の aura の実例が開発用に無い
]

// 期間の見出しの規則を引く。2つ当たることは無い（見出しの文言で一意）。載っていなければ null
export function periodHeadingFor(heading: string): PeriodHeadingRule | null {
    const hits = PERIOD_HEADING_RULES.filter((r) => r.heading === heading)
    return hits.length === 1 ? hits[0]! : null
}

// 【バースト：条件】の条件の文言から外枠を決める。規則が2つ当たったら null（§4.3）
export function burstRuleFor(condition: string): BurstRule | null {
    const hits = [...BURST_RULES, ...EXTENDED_BURST_RULES].filter((r) => r.condition === condition)
    if (hits.length !== 1) return null
    return hits[0]!
}

// ブロックの見出しから外枠を決める。規則が2つ当たったら・Lv が必要なのに無ければ null
// （§4.3「候補が2つ読めたら読めなかった」。先に書いた規則を勝たせない）。
// body は本文（単位K『バトル中の見出し』の規則が本文の頭で当たり分けるため）。省略時は
// 本文の頭が必要な規則（bodyPrefix）を外した、見出しだけの従来の挙動になる
export function kindForBlock(block: Block, body?: string, isSideCombined = false): KindRule | null {
    const allRules = [...KIND_RULES, ...EXTENDED_KIND_RULES]
    const hits = allRules.filter((r) => {
        if (!r.headers.some((h) => h.timing === block.timing && h.heading === block.heading && h.whileCombined === block.whileCombined)) {
            return false
        }
        if (r.sideCombinedOnly && !isSideCombined) return false
        if (r.takesLevels === true && block.levels === null) return false
        if ((r.takesLevels === false || r.takesLevels === "null") && block.levels !== null) return false
        // 本文を見ない呼び出し（従来の表テスト）では、本文の頭が必要な規則は当たったことに
        // せず、本文の頭で除外する規則は除外しない（見出しだけの従来の挙動）
        if (r.bodyPrefix && (body === undefined || !r.bodyPrefix.test(body))) return false
        if (r.bodyExcludePrefix && body !== undefined && r.bodyExcludePrefix.test(body)) return false
        return true
    })
    if (hits.length !== 1) return null
    return hits[0]!
}
