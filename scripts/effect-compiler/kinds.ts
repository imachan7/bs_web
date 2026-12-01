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
    takesLevels: boolean // true なら見出しの Lv を levels に入れる（Lv が無ければ読めない）
    outer: Record<string, unknown> // 手書きデータの欄の形そのまま（levels・action は含めない）
}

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
]

// ブロックの見出しから外枠を決める。規則が2つ当たったら・Lv が必要なのに無ければ null
// （§4.3「候補が2つ読めたら読めなかった」。先に書いた規則を勝たせない）
export function kindForBlock(block: Block): KindRule | null {
    const hits = KIND_RULES.filter((r) =>
        r.headers.some((h) => h.timing === block.timing && h.heading === block.heading && h.whileCombined === block.whileCombined),
    )
    if (hits.length !== 1) return null
    const rule = hits[0]!
    if (rule.takesLevels && block.levels === null) return null
    return rule
}
