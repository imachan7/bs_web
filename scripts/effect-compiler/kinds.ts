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
    // 単位K『バトル中の見出し』：本文の頭の定型。bodyPrefix は本文がこの語で始まり、その部分を
    // trigger の条件として読み取る（lower が本文から除く）。bodyExcludePrefix は本文がこの語で
    // 始まるときこの規則を外す（別の規則が当たるため。2つ当たったら読めなかった扱い）
    bodyPrefix?: RegExp
    bodyExcludePrefix?: RegExp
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
    // 規則にしなかった組（開発用の弾で手書きが1通りに決まらなかったもの。すべて unparsed のまま）：
    // ・『このスピリットのバトル時』×「BPを比べ…」：14件が triggered/onBattleWin に対し BS01-025 の
    //   1件だけが kind:"battleWon" に割れる
    // ・『このスピリットのアタック時』『バトル時』×【合体時】×「BPを比べ…」：triggered/onBattleWin と
    //   kind:"battleWon" に割れる（X005A・BS13-053 など）
    // ・『このスピリットのアタック時』『バトル時』×【合体時】×「BPを比べ…」：triggered/onBattleWin と
    //   kind:"battleWon" に割れる（X005A・BS13-053 など）
    // ・『このスピリットのアタック/ブロック時』：onAttack＋onBlock の2エントリに読み替えられ、
    //   eventTarget が use/ignore に割れる（BS05-X18・BS12-X04）
    // ・『このスピリットのブロック時』『バトル時』×その他の本文：eventTarget が use/ignore に割れる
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
    const hits = BURST_RULES.filter((r) => r.condition === condition)
    if (hits.length !== 1) return null
    return hits[0]!
}

// ブロックの見出しから外枠を決める。規則が2つ当たったら・Lv が必要なのに無ければ null
// （§4.3「候補が2つ読めたら読めなかった」。先に書いた規則を勝たせない）。
// body は本文（単位K『バトル中の見出し』の規則が本文の頭で当たり分けるため）。省略時は
// 本文の頭が必要な規則（bodyPrefix）を外した、見出しだけの従来の挙動になる
export function kindForBlock(block: Block, body?: string): KindRule | null {
    const hits = KIND_RULES.filter((r) => {
        if (!r.headers.some((h) => h.timing === block.timing && h.heading === block.heading && h.whileCombined === block.whileCombined)) {
            return false
        }
        // 本文を見ない呼び出し（従来の表テスト）では、本文の頭が必要な規則は当たったことに
        // せず、本文の頭で除外する規則は除外しない（見出しだけの従来の挙動）
        if (r.bodyPrefix && (body === undefined || !r.bodyPrefix.test(body))) return false
        if (r.bodyExcludePrefix && body !== undefined && r.bodyExcludePrefix.test(body)) return false
        return true
    })
    if (hits.length !== 1) return null
    const rule = hits[0]!
    if (rule.takesLevels === true && block.levels === null) return null
    if (rule.takesLevels === "null" && block.levels !== null) return null
    return rule
}
