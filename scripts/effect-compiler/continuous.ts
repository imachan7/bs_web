// 効果文コンパイラ ③-常在の効果（docs/design/EFFECT_COMPILER.md §4.2・§4.5・§6 単位G1・G2）
//
// 見出しだけでは種類が決まらないブロック（見出しが Lv だけ・期間の見出し『自分のアタック
// ステップ』など）の本文の定型から決める規則の表。規則は開発用の弾（types.ts の DEV_SETS）の
// 手書きデータから機械的に起こす：見出し×本文の形ごとに手書きの欄を数え、1通りに決まった
// 形だけを載せる。2つ当たったら・Lv が必要なのに見出しに無ければ読めなかった扱い（§4.3）。
// 単位G2 では常時の BP 付与（手書きデータの kind:"aura"）と「〜できない」（kind:"constraint"）
// を足す。期間の見出しのブロックも種類をここで決め、aura に足す期間は kinds.ts の
// PERIOD_HEADING_RULES から引く（見出しは「いつ効くか」だけを決める。§7）
import type { Block } from "./types"
import { periodHeadingFor } from "./kinds"
import { parseTarget } from "./phrases/target"
import { parseAmount } from "./phrases/amount"
import { parseCondition } from "./phrases/condition"

// §4.5 の Rule 形（常在版。読み取りの本体は body の全文照合）
export type ContinuousRule = {
    id: string // 部品.内容
    source: string // 出典＝手書きデータの機械集計の件数
    example: { cardId: string; text: string } // この規則で読める実在の本文（開発用の弾）
    headers: { timing: Block["timing"]; heading: string | null; whileCombined: boolean }[]
    takesLevels: boolean | "null" // true なら見出しの Lv を levels に入れる（無ければ読めない）。"null" は Lv 無しに限り levels:null、false は Lv 無しに限り levels を付けない
    body: RegExp // 本文全体（頭末の改行を除く）に当たる正規表現
    outer: (m: RegExpExecArray, block: Block) => Record<string, unknown> | null // 手書きデータの欄の形そのまま（levels は含めない）。null はこの規則が当たらないこと
}

// 色の語 → Color。phrases/target.ts の COLOR_WORDS と同じ対応（phrases/ は変更禁止のため
// ここに持つ）
const COLOR_WORDS: Record<string, string> = {
    赤: "red",
    紫: "purple",
    緑: "green",
    白: "white",
    黄: "yellow",
    青: "blue",
}

// 期間の見出しのブロックの headers を作る（kinds.ts の表に載っている見出しだけ）
function periodHeaders(headings: string[], includeCombined = false): ContinuousRule["headers"] {
    const out: ContinuousRule["headers"] = [
        { timing: null, heading: null, whileCombined: false },
        ...headings.map((h) => ({ timing: null as Block["timing"], heading: h, whileCombined: false })),
    ]
    if (includeCombined) {
        out.push({ timing: null, heading: null, whileCombined: true })
        for (const h of headings) out.push({ timing: null, heading: h, whileCombined: true })
    }
    return out
}

// 「[対象]すべてをBP+Nする。」の対象を phrases/target.ts で読み、aura の欄の形を返す。
// 手書きデータの慣行どおり side:"own"＋all のとき target:"ownAll"。期間の見出しのときは
// kinds.ts の表から aura に足す期間を引く。「アタックしている」を対象に取る形は手書きが期間を
// 写さない（BS01-098 の1件）ため、当たらないことにする
function auraAllBpOuter(m: RegExpExecArray, block: Block): Record<string, unknown> | null {
    const t = parseTarget(m.input, { block, nouns: [] })
    if (!t) return null
    if (t.rest !== `BP+${m[2]}する。`) return null
    const p = t.value
    if (p.side !== "own" || p.all !== true || p.target !== undefined || p.ref !== undefined || p.nexus !== undefined) return null
    if (p.filter?.inBattle === true) return null
    const aura: Record<string, unknown> = { type: "bp", target: "ownAll" }
    if (p.filter) aura.filter = p.filter
    aura.amount = Number(m[2])
    if (block.heading !== null) {
        const period = periodHeadingFor(block.heading)
        if (period === null) return null
        if (period.aura.phaseTurn !== undefined) aura.phaseTurn = period.aura.phaseTurn
        else aura.turn = period.aura.turn
    }
    return { kind: "aura", aura }
}

// 「〜1体につき、このスピリットをBP+Nする。」の数え方を phrases/amount.ts で読み、aura の
// 欄の形を返す。手書きデータの慣行どおり数え方は aura.counter（countCounter と同じ値）
function auraPerSelfBpOuter(m: RegExpExecArray, block: Block): Record<string, unknown> | null {
    const a = parseAmount(m.input, { block, nouns: [] })
    if (!a) return null
    if (a.rest !== `このスピリットをBP+${m[2]}する。`) return null
    if (a.value.countCounter === undefined) return null
    return { kind: "aura", aura: { type: "bp", target: "self", amountPer: Number(m[2]), counter: a.value.countCounter } }
}

// 「〜の間、このスピリットをBP+Nする。」の条件を phrases/condition.ts で読み、aura の欄の
// 形を返す。手書きデータの慣行どおり条件は aura.condition
function auraSelfCondBpOuter(m: RegExpExecArray, block: Block): Record<string, unknown> | null {
    const c = parseCondition(m.input, { block, nouns: [] })
    if (!c) return null
    if (c.rest !== `このスピリットをBP+${m[2]}する。`) return null
    return { kind: "aura", aura: { type: "bp", target: "self", amount: Number(m[2]), condition: c.value } }
}

export const CONTINUOUS_RULES: ContinuousRule[] = [
    {
        id: "continuous.colorSymbolAs",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「このスピリットの色とシンボルは〇(/〇)としても扱う。」の 8件（BS12-009・SD03-007・SD11-001・SD17-001・BSC05-001・BSC05-004・BSC05-007・BSC05-010）＋BS35-041 は、すべて {kind:\"colorAs\", levels:見出しのLv, colors:[…]} の1通り",
        example: { cardId: "SD03-007", text: "このスピリットの色とシンボルは赤としても扱う。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^このスピリットの色とシンボルは((?:赤|紫|緑|白|黄|青)(?:\/(?:赤|紫|緑|白|黄|青))*)としても扱う。$/,
        outer: (m) => ({ kind: "colorAs", colors: m[1]!.split("/").map((c) => COLOR_WORDS[c]!) }),
    },
    {
        id: "continuous.nameAsSelf",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「このスピリットはカード名：「〇」としても扱う。」の 1件（BS13-037）は {kind:\"nameAsGrant\", levels:見出しのLv, target:\"self\", nameIncludes:\"〇\"} の1通り",
        example: { cardId: "BS13-037", text: "このスピリットはカード名：「皇帝アンプルール」としても扱う。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^このスピリットはカード名[：:]「([^」]+)」としても扱う。$/,
        outer: (m) => ({ kind: "nameAsGrant", target: "self", nameIncludes: m[1]! }),
    },
    // ---- ここから先は単位G2「常時の BP+」（手書きデータの kind:"aura"） ----
    {
        id: "continuous.auraAllBp",
        source:
            "開発用の弾の手書きの機械集計：本文が「[対象]すべてをBP+Nする。」（「〜したとき、」「〜の間、」を含まない）で手書きが {kind:\"aura\", aura:{type:\"bp\", target:\"ownAll\"}} のブロックは、見出しが Lv だけの 17件・期間の見出しの 50件（『自分のアタックステップ』32件・『相手のアタックステップ』11件・『お互いのアタックステップ』5件・『自分のターン』と『相手のターン』が各1件）＋【合体時】（BS12-030・BS35-007・BS39-008）で、対象が phrases/target.ts に読めるものはすべて {kind:\"aura\", aura:{type:\"bp\", target:\"ownAll\", filter, amount}}（期間の見出しのときは kinds.ts の表の期間を追加）の1通り",
        example: { cardId: "BS02-054", text: "系統：「道化」を持つ自分のスピリットすべてをBP+1000する。" },
        headers: periodHeaders(["自分のアタックステップ", "相手のアタックステップ", "お互いのアタックステップ", "相手のターン", "自分のターン"], true),
        takesLevels: true,
        // 「〜したとき、」「〜の間、」を含む本文は別の種類（fieldEvent・条件つきの常在）のため
        // 対象外（BS06-085 の magicBuffBonus・BS05-055 の条件つき aura が当たらないようにする）
        body: /^(?![^。]*とき)(?![^。]*間)(.+)をBP\+(\d+)する。$/,
        outer: auraAllBpOuter,
    },
    {
        id: "continuous.auraSelfBattleBp",
        source:
            "CONFIRMED_RULES.md（『アタック時』『ブロック時』の期間なし BP+ はアタック/ブロックしている間ずっと効く常時効果）＋開発用・BS35〜39 の機械集計（BS01-004・BS01-077・BS35-035・BS35-037・BS36-018）：『アタック時』→heading:\"attack\"、『ブロック時』→heading:\"block\"、『アタック/ブロック時』→heading:\"battle\" の aura(type:\"bp\", target:\"self\") 1通り",
        example: { cardId: "BS01-077", text: "このスピリットをBP+1000する。" },
        headers: [
            { timing: null, heading: "このスピリットのアタック時", whileCombined: false },
            { timing: null, heading: "このスピリットのアタック時", whileCombined: true },
            { timing: null, heading: "このスピリットの合体アタック時", whileCombined: true },
            { timing: null, heading: "このスピリットのブロック時", whileCombined: false },
            { timing: null, heading: "このスピリットのブロック時", whileCombined: true },
            { timing: null, heading: "このスピリットのアタック/ブロック時", whileCombined: false },
            { timing: null, heading: "このスピリットのアタック/ブロック時", whileCombined: true },
        ],
        takesLevels: true,
        body: /^このスピリットをBP\+(\d+)する。$/,
        outer: (m, block) => {
            const heading =
                block.heading === "このスピリットのブロック時"
                    ? "block"
                    : block.heading === "このスピリットのアタック/ブロック時"
                      ? "battle"
                      : "attack"
            return { kind: "aura", aura: { type: "bp", target: "self", heading, amount: Number(m[1]) } }
        },
    },
    {
        id: "continuous.auraPerSelfBattleBp",
        source:
            "CONFIRMED_RULES.md＋開発用の機械集計（BS01-016・BS02-027・BS03-031・BS03-046・BS03-048 等）：『アタック時』『ブロック時』の「〜につき、このスピリットをBP+Nする。」は aura(type:\"bp\", target:\"self\", heading, amountPer, counter) 1通り",
        example: { cardId: "BS01-016", text: "相手の回復状態のスピリット1体につき、このスピリットをBP+1000する。" },
        headers: [
            { timing: null, heading: "このスピリットのアタック時", whileCombined: false },
            { timing: null, heading: "このスピリットのアタック時", whileCombined: true },
            { timing: null, heading: "このスピリットのブロック時", whileCombined: false },
            { timing: null, heading: "このスピリットのブロック時", whileCombined: true },
        ],
        takesLevels: true,
        body: /^(?![^。]*間)(.+)につき、このスピリットをBP\+(\d+)する。$/,
        outer: (m, block) => {
            const a = parseAmount(m.input, { block, nouns: [] })
            if (!a || a.rest !== `このスピリットをBP+${m[2]}する。` || a.value.countCounter === undefined) return null
            const heading = block.heading === "このスピリットのブロック時" ? "block" : "attack"
            return { kind: "aura", aura: { type: "bp", target: "self", heading, amountPer: Number(m[2]), counter: a.value.countCounter } }
        },
    },
    {
        id: "continuous.auraSelfBpWhileCombined",
        source:
            "BS35〜39 の機械集計（BS36-011・BS35-036・BS37-025）：Lv だけ／【合体時】Lv で本文が「このスピリットをBP+Nする。」は {kind:\"aura\", aura:{type:\"bp\", target:\"self\", amount:N}} 1通り",
        example: { cardId: "BS36-011", text: "このスピリットをBP+3000する。" },
        headers: [
            { timing: null, heading: null, whileCombined: false },
            { timing: null, heading: null, whileCombined: true },
        ],
        takesLevels: true,
        body: /^このスピリットをBP\+(\d+)する。$/,
        outer: (m) => ({ kind: "aura", aura: { type: "bp", target: "self", amount: Number(m[1]) } }),
    },
    {
        id: "continuous.auraPerSelfBp",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「〜1体につき、このスピリットをBP+Nする。」のうち数え方が phrases/amount.ts に読める 9件（BS01-016 readyEnemies・BS01-072 ownReserve・BS01-088 ownNexuses・BS01-X04 allNexuses・BS06-022 など ownFamily 6件）は、すべて {kind:\"aura\", aura:{type:\"bp\", target:\"self\", amountPer, counter}} の1通り。読めない数え方（「カード名に「〇」と入っているスピリット1体につき」＝ownNameIncludes など）は当たらない",
        example: { cardId: "BS01-072", text: "自分のリザーブにあるコア1個につき、このスピリットをBP+1000する。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        // 「〜の間、」を含む本文は条件つきの常在（BS14-019 の whileOwnBurstSet）のため対象外
        body: /^(?![^。]*間)(.+)につき、このスピリットをBP\+(\d+)する。$/,
        outer: auraPerSelfBpOuter,
    },
    {
        id: "continuous.auraSelfCondBp",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「〜の間、このスピリットをBP+Nする。」のうち条件が phrases/condition.ts に読める 3件（BS01-079 hasOwnColorSpirit・BS06-034 と SD01-018 ownLifeAtMost）は、すべて {kind:\"aura\", aura:{type:\"bp\", target:\"self\", amount, condition}} の1通り。読めない条件（「自分のフィールドに系統：「〇」を持つスピリットがいる間」＝hasOwnFamily など）は当たらない",
        example: { cardId: "BS01-079", text: "自分のフィールドに緑のスピリットがいる間、このスピリットをBP+1000する。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^(.+)(?:の)?間、このスピリットをBP\+(\d+)する。$/,
        outer: auraSelfCondBpOuter,
    },
    // ---- 単位G2「〜できない」（手書きデータの kind:"constraint"。見出しは種類を決めないが、
    // 手書きは見出しの期間を写さないため、期間の見出しの規則も同じ外枠になる） ----
    {
        id: "continuous.constraintCantBlock",
        source:
            "開発用の弾の手書きの機械集計：『相手のアタックステップ』で本文が「このスピリットは、相手のスピリットをブロックできない。」の 7件（BS01-003・BS01-009・BS01-016 など）は、すべて {kind:\"constraint\", constraint:{type:\"cantBlock\"}}（見出しの期間は写さない）の1通り",
        example: { cardId: "BS01-003", text: "このスピリットは、相手のスピリットをブロックできない。" },
        headers: [{ timing: null, heading: "相手のアタックステップ", whileCombined: false }],
        takesLevels: true,
        body: /^このスピリットは、相手のスピリットをブロックできない。$/,
        outer: () => ({ kind: "constraint", constraint: { type: "cantBlock" } }),
    },
    {
        id: "continuous.constraintCantBlockLowerBp",
        source:
            "開発用の弾の手書きの機械集計：『相手のアタックステップ』で本文が「このスピリットは、このスピリットよりBPが低いスピリットをブロックできない。」の 2件（BS01-012・BS01-018）は {kind:\"constraint\", constraint:{type:\"cantBlockLowerBp\"}} の1通り",
        example: { cardId: "BS01-012", text: "このスピリットは、このスピリットよりBPが低いスピリットをブロックできない。" },
        headers: [{ timing: null, heading: "相手のアタックステップ", whileCombined: false }],
        takesLevels: true,
        body: /^このスピリットは、このスピリットよりBPが低いスピリットをブロックできない。$/,
        outer: () => ({ kind: "constraint", constraint: { type: "cantBlockLowerBp" } }),
    },
    {
        id: "continuous.constraintCantAttack",
        source:
            "開発用の弾の手書きの機械集計：本文が「このスピリットはアタックできない。」の 5件は、見出しが『自分のアタックステップ』の 3件（BS02-038・BS04-036・BS04-037 の Lv1）・Lv だけの 2件（BS11-026・BS14-034）ともに {kind:\"constraint\", constraint:{type:\"cantAttack\"}}（見出しの期間は写さない）の1通り",
        example: { cardId: "BS02-038", text: "このスピリットはアタックできない。" },
        headers: [
            { timing: null, heading: null, whileCombined: false },
            { timing: null, heading: "自分のアタックステップ", whileCombined: false },
        ],
        takesLevels: true,
        body: /^このスピリットはアタックできない。$/,
        outer: () => ({ kind: "constraint", constraint: { type: "cantAttack" } }),
    },
    {
        id: "continuous.selfImmuneOpponent",
        source:
            "BS35〜39 の機械集計（BS35-XX01・BS35-X04・BS36-XX01・BS36-XX02 等 7件中7件）：Lv だけ／期間見出しで「このスピリットは相手の効果を受けない。」は {kind:\"constraint\", constraint:{type:\"immuneToEffects\", from:\"opponent\", against:[\"spirit\",\"brave\",\"magic\",\"nexus\",\"burst\",\"ultimate\"]}}（期間見出し時は phaseTurn/turn 追加）の1通り",
        example: { cardId: "BS35-XX01", text: "このスピリットは相手の効果を受けない。" },
        headers: periodHeaders(["自分のアタックステップ", "相手のアタックステップ", "お互いのアタックステップ", "相手のターン", "自分のターン"], true),
        takesLevels: true,
        body: /^このスピリットは相手の効果を受けない。$/,
        outer: (_m, block) => {
            const out: Record<string, unknown> = {
                kind: "constraint",
                constraint: {
                    type: "immuneToEffects",
                    from: "opponent",
                    against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"],
                },
            }
            if (block.heading !== null) {
                const period = periodHeadingFor(block.heading)
                if (period === null) return null
                if (period.aura.phaseTurn !== undefined) out.phaseTurn = period.aura.phaseTurn
                else out.turn = period.aura.turn
            }
            return out
        },
    },
    {
        id: "continuous.addSymbolSelf",
        source:
            "BS35〜39 の機械集計（BS35-039・BS37-037・BS38-RV002・BS39-001 の 4件中4件）：Lv だけ／期間見出しで「このスピリットに〇のシンボルNつを追加する。」は {kind:\"symbolAddGrant\", target:\"self\", color, count}（期間見出し時は phaseTurn 追加）の1通り",
        example: { cardId: "BS39-001", text: "このスピリットに白のシンボル1つを追加する。" },
        headers: periodHeaders(["自分のメインステップ", "自分のアタックステップ", "相手のアタックステップ", "お互いのアタックステップ", "相手のターン", "自分のターン"], true),
        takesLevels: true,
        body: /^このスピリットに(赤|紫|緑|白|黄|青)のシンボル(\d+)つを追加する。$/,
        outer: (m, block) => {
            const out: Record<string, unknown> = {
                kind: "symbolAddGrant",
                target: "self",
                color: COLOR_WORDS[m[1]!]!,
                count: Number(m[2]),
            }
            if (block.heading === "自分のメインステップ") {
                out.phaseTurn = { phase: "main", turn: "own" }
            } else if (block.heading !== null) {
                const period = periodHeadingFor(block.heading)
                if (period === null) return null
                if (period.aura.phaseTurn !== undefined) out.phaseTurn = period.aura.phaseTurn
                else out.phaseTurn = { turn: period.aura.turn }
            }
            return out
        },
    },
    {
        id: "continuous.canBlockWhileRested",
        source:
            "開発用（SD11-004・BS21-030・SD20-004）＋BS35〜39（BS35-036・BS37-046）の機械集計：Lv だけ／『相手のアタックステップ』で「このスピリットは疲労状態でブロックできる。」は {kind:\"constraint\", constraint:{type:\"canBlockWhileRested\"}}（『相手のアタックステップ』は phaseTurn 追加）の1通り",
        example: { cardId: "SD11-004", text: "このスピリットは疲労状態でブロックできる。" },
        headers: [
            { timing: null, heading: null, whileCombined: false },
            { timing: null, heading: "相手のアタックステップ", whileCombined: false },
        ],
        takesLevels: true,
        body: /^このスピリットは疲労状態でブロックできる。$/,
        outer: (_m, block) => {
            const out: Record<string, unknown> = { kind: "constraint", constraint: { type: "canBlockWhileRested" } }
            if (block.heading === "相手のアタックステップ") out.phaseTurn = { phase: "attack", turn: "opponent" }
            return out
        },
    },
    {
        id: "continuous.ignoreBraveCondition",
        source:
            "開発用（BS13-X05）＋BS35〜39（BS38-X05・BS39-RV014）の機械集計：Lv だけで「このスピリットは、合体条件を無視して合体できる。」は {kind:\"constraint\", constraint:{type:\"ignoreBraveCondition\"}} 1通り",
        example: { cardId: "BS13-X05", text: "このスピリットは、合体条件を無視して合体できる。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^このスピリットは、?合体条件を無視して合体できる。$/,
        outer: () => ({ kind: "constraint", constraint: { type: "ignoreBraveCondition" } }),
    },
    {
        id: "continuous.tegamotoSymbolAsField",
        source:
            "BS35〜39 の機械集計（BS37-061・BS39-RV021 の 2件中2件）：見出し無しで「自分の手元にあるこのスピリットカードのシンボルは、フィールドにあるものとしても扱う。」は {kind:\"tegamotoSymbolAsField\"} 1通り",
        example: { cardId: "BS37-061", text: "自分の手元にあるこのスピリットカードのシンボルは、フィールドにあるものとしても扱う。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: false,
        body: /^自分の手元にあるこのスピリットカードのシンボルは、フィールドにあるものとしても扱う。$/,
        outer: () => ({ kind: "tegamotoSymbolAsField" }),
    },
    {
        id: "continuous.canDirectAttackSelf",
        source:
            "開発用（BS14-X01）＋BS35〜39（BS38-014・BS39-RV001 等 7件）の機械集計：Lv『このスピリットのアタック時』で「(疲労状態の)相手のスピリット(/アルティメット)1体を指定してアタックできる。」は {kind:\"constraint\", constraint:{type:\"canDirectAttack\", targetFilter:\"any\"|\"rested\"}}（アルティメット含むときは includeUltimate:true）1通り",
        example: { cardId: "BS14-X01", text: "相手のスピリット1体を指定してアタックできる。" },
        headers: [
            { timing: null, heading: "このスピリットのアタック時", whileCombined: false },
            { timing: null, heading: "このスピリットのアタック時", whileCombined: true },
        ],
        takesLevels: true,
        body: /^(疲労状態の)?相手のスピリット(\/アルティメット)?1体を指定してアタックできる。$/,
        outer: (m) => {
            const constraint: Record<string, unknown> = { type: "canDirectAttack", targetFilter: m[1] ? "rested" : "any" }
            if (m[2]) constraint.includeUltimate = true
            return { kind: "constraint", constraint }
        },
    },
    {
        id: "continuous.canDirectAttackSelfCombinedNullLv",
        source:
            "開発用（SD17-X02）の機械集計：【合体時】『このスピリットのアタック時』（Lv無し）で「(疲労状態の)相手のスピリット(/アルティメット)1体を指定してアタックできる。」は {kind:\"constraint\", levels:null, whileCombined:true, constraint:{type:\"canDirectAttack\", targetFilter:\"any\"|\"rested\"}} 1通り",
        example: { cardId: "SD17-X02", text: "相手のスピリット1体を指定してアタックできる。" },
        headers: [{ timing: null, heading: "このスピリットのアタック時", whileCombined: true }],
        takesLevels: "null",
        body: /^(疲労状態の)?相手のスピリット(\/アルティメット)?1体を指定してアタックできる。$/,
        outer: (m) => {
            const constraint: Record<string, unknown> = { type: "canDirectAttack", targetFilter: m[1] ? "rested" : "any" }
            if (m[2]) constraint.includeUltimate = true
            return { kind: "constraint", constraint }
        },
    },
    {
        id: "continuous.optionalSummonCost",
        source:
            "BS35〜39（BS36-007・BS36-008・BS36-009 等 5件）の機械集計：見出し無しで「手札にあるこのスピリットカードはコストNとして召喚できる。」は {kind:\"optionalSummonCost\", levels:null, setTo:N} 1通り",
        example: { cardId: "BS36-007", text: "手札にあるこのスピリットカードはコスト3として召喚できる。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: "null",
        body: /^手札にあるこのスピリットカードはコスト(\d+)として召喚できる。$/,
        outer: (m) => ({ kind: "optionalSummonCost", setTo: Number(m[1]) }),
    },
    {
        id: "continuous.tegamotoLifeDamageGuard",
        source:
            "BS35〜39（BS37-055・BS37-CP03・BS38-RV017 の 3件中3件）の機械集計：見出し無しで「相手の効果で自分のライフが減るとき、自分の手元にあるこの(スピリット)カードを破棄することで、自分のライフは減らない。」は {kind:\"tegamotoLifeDamageGuard\"} 1通り",
        example: { cardId: "BS37-055", text: "相手の効果で自分のライフが減るとき、自分の手元にあるこのカードを破棄することで、自分のライフは減らない。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: false,
        body: /^相手の効果で自分のライフが減るとき、自分の手元にあるこの(?:スピリット)?カードを破棄することで、自分のライフは減らない。$/,
        outer: () => ({ kind: "tegamotoLifeDamageGuard" }),
    },
    {
        id: "continuous.flashSummonFromTegamoto",
        source:
            "BS35〜39（BS37-026・BS37-028 の 2件中2件）の機械集計：フラッシュ『お互いのアタックステップ』（Lv無し）で「自分の手元にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。」は {kind:\"flashSummonFromHand\", levels:null, from:\"tegamoto\", phaseTurn:{phase:\"attack\", turn:\"both\"}, payment:\"reserveOnly\"} 1通り",
        example: { cardId: "BS37-026", text: "自分の手元にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。" },
        headers: [{ timing: "flash", heading: "お互いのアタックステップ", whileCombined: false }],
        takesLevels: "null",
        body: /^自分の手元にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。$/,
        outer: () => ({
            kind: "flashSummonFromHand",
            from: "tegamoto",
            phaseTurn: { phase: "attack", turn: "both" },
            payment: "reserveOnly",
        }),
    },
    {
        id: "continuous.trashImmunity",
        source:
            "BS35〜39（BS38-074・BS38-RV037 の 2件中2件）の機械集計：見出し無しで「トラッシュにあるこのマジックカードは、一切の効果を受けない。」は {kind:\"trashImmunity\"} 1通り",
        example: { cardId: "BS38-074", text: "トラッシュにあるこのマジックカードは、一切の効果を受けない。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: false,
        body: /^トラッシュにあるこのマジックカードは、一切の効果を受けない。$/,
        outer: () => ({ kind: "trashImmunity" }),
    },
    {
        id: "continuous.immunityBounceAll",
        source:
            "BS35〜39（BS36-003・BS39-RV028 の 2件中2件）の機械集計：Lv だけで「系統：「…」を持つ自分のスピリットすべては、相手の効果ではフィールドから手札/デッキに戻らない。」は {kind:\"immunityGrant\", target:\"ownAll\", familyFilter, against:\"bounce\", toDeck:true} 1通り",
        example: { cardId: "BS36-003", text: "系統：「皇獣」を持つ自分のスピリットすべては、相手の効果ではフィールドから手札/デッキに戻らない。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^系統：「([^」]+)」((?:\/「[^」]+」)*)を持つ自分のスピリットすべては、相手の効果ではフィールドから手札\/デッキに戻らない。$/,
        outer: (m) => {
            const families = [m[1]!, ...[...m[2]!.matchAll(/「([^」]+)」/g)].map((x) => x[1]!)]
            return {
                kind: "immunityGrant",
                target: "ownAll",
                familyFilter: families.length === 1 ? families[0]! : families,
                against: "bounce",
                toDeck: true,
            }
        },
    },
    {
        id: "continuous.grantBlockWhileRested",
        source:
            "開発用（BS17-031）＋BS35〜39（BS35-040・BS37-038）の機械集計：Lv『相手のアタックステップ』で「[対象]すべては、疲労状態でブロックできる。」は {kind:\"constraintGrant\", target:\"ownAll\", filter?, phaseTurn:{phase:\"attack\", turn:\"opponent\"}, constraint:{type:\"canBlockWhileRested\"}} 1通り",
        example: { cardId: "BS17-031", text: "系統：「機獣」を持つ自分のスピリットすべては、疲労状態でブロックできる。" },
        headers: [{ timing: null, heading: "相手のアタックステップ", whileCombined: false }],
        takesLevels: true,
        body: /^(.+)すべては、?疲労状態でブロックできる。$/,
        outer: (m, block) => {
            const t = parseTarget(m.input, { block, nouns: [] })
            if (!t || !/^は、?疲労状態でブロックできる。$/.test(t.rest)) return null
            const p = t.value
            if (p.side !== "own" || p.all !== true || p.target !== undefined || p.ref !== undefined || p.nexus !== undefined) return null
            if (p.filter?.inBattle === true) return null
            const out: Record<string, unknown> = {
                kind: "constraintGrant",
                target: "ownAll",
                phaseTurn: { phase: "attack", turn: "opponent" },
                constraint: { type: "canBlockWhileRested" },
            }
            if (p.filter) out.filter = p.filter
            return out
        },
    },
    {
        id: "continuous.addSymbolAll",
        source:
            "BS35〜39（BS38-052・BS39-009 等）の機械集計：Lv／期間見出しで「[対象]すべてに[色]のシンボルNつを追加する。」は {kind:\"symbolAddGrant\", target:\"ownAll\", filter?, color, count, phaseTurn?/turn?} 1通り",
        example: { cardId: "BS39-009", text: "系統：「神皇」/「十冠」を持つ自分のスピリットすべてに赤のシンボル1つを追加する。" },
        headers: periodHeaders(
            ["自分のメインステップ", "自分のアタックステップ", "相手のアタックステップ", "お互いのアタックステップ", "相手のターン", "自分のターン"],
            true,
        ),
        takesLevels: true,
        body: /^(?![^。]*とき)(?![^。]*間)(.+)すべてに(赤|紫|緑|白|黄|青)のシンボル(\d+)つを追加する。$/,
        outer: (m, block) => {
            const t = parseTarget(m.input, { block, nouns: [] })
            if (!t || t.rest !== `${m[2]}のシンボル${m[3]}つを追加する。`) return null
            const p = t.value
            if (p.side !== "own" || p.all !== true || p.target !== undefined || p.ref !== undefined || p.nexus !== undefined) return null
            if (p.filter?.inBattle === true) return null
            const out: Record<string, unknown> = {
                kind: "symbolAddGrant",
                target: "ownAll",
                color: COLOR_WORDS[m[2]!]!,
                count: Number(m[3]),
            }
            if (p.filter) out.filter = p.filter
            if (block.heading !== null) {
                const period = periodHeadingFor(block.heading)
                if (period === null) return null
                if (period.aura.phaseTurn !== undefined) out.phaseTurn = period.aura.phaseTurn
                else out.turn = period.aura.turn
            }
            return out
        },
    },
    {
        id: "continuous.noBurstWhileBattling",
        source:
            "開発用（BS15-X03・BS21-X03・SD22-010 の 3件中3件）の機械集計：Lv『このスピリットのバトル時』『このアルティメットのバトル時』『このスピリットのアタック時』で「相手はバーストを発動できない。」は {kind:\"globalConstraint\", constraint:{type:\"battleLockWhileBattling\", lock:\"burst\", role:\"either\"|\"attacker\"}} の1通り",
        example: { cardId: "BS15-X03", text: "相手はバーストを発動できない。" },
        headers: [
            { timing: null, heading: "このスピリットのバトル時", whileCombined: false },
            { timing: null, heading: "このアルティメットのバトル時", whileCombined: false },
            { timing: null, heading: "このスピリットのアタック時", whileCombined: false },
        ],
        takesLevels: true,
        body: /^相手はバーストを発動できない。$/,
        outer: (_m, block) => ({
            kind: "globalConstraint",
            constraint: {
                type: "battleLockWhileBattling",
                lock: "burst",
                role: block.heading === "このスピリットのアタック時" ? "attacker" : "either",
            },
        }),
    },
    {
        id: "continuous.noBurstWhileBattlingCombinedNullLv",
        source:
            "開発用（BS19-X07）の機械集計：【合体時】『このスピリットのバトル時』（Lv無し）で「相手はバーストを発動できない。」は {kind:\"globalConstraint\", levels:null, whileCombined:true, constraint:{type:\"battleLockWhileBattling\", lock:\"burst\", role:\"either\"}} の1通り",
        example: { cardId: "BS19-X07", text: "相手はバーストを発動できない。" },
        headers: [{ timing: null, heading: "このスピリットのバトル時", whileCombined: true }],
        takesLevels: "null",
        body: /^相手はバーストを発動できない。$/,
        outer: () => ({
            kind: "globalConstraint",
            constraint: { type: "battleLockWhileBattling", lock: "burst", role: "either" },
        }),
    },
    {
        id: "continuous.noBurstAttackStep",
        source:
            "BS35〜39（BS38-062）の機械集計：Lv『自分のアタックステップ』で「相手はバーストを発動できない。」は {kind:\"globalConstraint\", phase:\"attack\", turn:\"own\", constraint:{type:\"noBurstActivation\"}} の1通り",
        example: { cardId: "BS38-062", text: "相手はバーストを発動できない。" },
        headers: [{ timing: null, heading: "自分のアタックステップ", whileCombined: false }],
        takesLevels: true,
        body: /^相手はバーストを発動できない。$/,
        outer: () => ({
            kind: "globalConstraint",
            phase: "attack",
            turn: "own",
            constraint: { type: "noBurstActivation" },
        }),
    },
    {
        id: "continuous.targetKindsGrantUltimate",
        source:
            "BS35〜39（BS38-043・BS38-012 の 2件中2件）の機械集計：Lv だけで「系統：「…」を持つ自分の[色]のスピリットの効果で相手のスピリットを対象にするとき、相手のアルティメットも対象にできる。」は {kind:\"targetKindsGrant\", kinds:[\"ultimate\"], sourceFilter:{family, color, kinds:[\"spirit\"]}} の1通り",
        example: { cardId: "BS38-043", text: "系統：「神皇」/「十冠」を持つ自分の青のスピリットの効果で相手のスピリットを対象にするとき、相手のアルティメットも対象にできる。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^系統：「([^」]+)」((?:\/「[^」]+」)*)を持つ自分の(赤|紫|緑|白|黄|青)のスピリットの効果で相手のスピリットを対象にするとき、相手のアルティメットも対象にできる。$/,
        outer: (m) => {
            const families = [m[1]!, ...[...m[2]!.matchAll(/「([^」]+)」/g)].map((x) => x[1]!)]
            return {
                kind: "targetKindsGrant",
                kinds: ["ultimate"],
                sourceFilter: {
                    family: families.length === 1 ? families[0]! : families,
                    color: COLOR_WORDS[m[3]!]!,
                    kinds: ["spirit"],
                },
            }
        },
    },
    {
        id: "continuous.immuneOwnAllNexuses",
        source:
            "BS35〜39（BS36-XX02）の機械集計：Lv だけで「自分のネクサスすべては相手の効果を受けない。」は {kind:\"constraintGrant\", target:\"ownAllNexuses\", constraint:{type:\"immuneToEffects\", from:\"opponent\", against:[\"spirit\",\"brave\",\"magic\",\"nexus\",\"burst\",\"ultimate\"]}} の1通り",
        example: { cardId: "BS36-XX02", text: "自分のネクサスすべては相手の効果を受けない。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^自分のネクサスすべては、?相手の効果を受けない。$/,
        outer: () => ({
            kind: "constraintGrant",
            target: "ownAllNexuses",
            constraint: {
                type: "immuneToEffects",
                from: "opponent",
                against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"],
            },
        }),
    },
    {
        id: "continuous.costModHandFamily",
        source:
            "BS35〜39（BS35-074・BS35-023 等）の機械集計：Lv だけ／『自分のメインステップ』で「自分の手札にある系統：「…」を持つ([色]の)スピリットカードを召喚するとき、そのコストを-Nする。」は {kind:\"costMod\", amount:-N, beforeReduction:true, cardType:\"spirit\", familyFilter, colorFilter?, fromHandOnly:true, side:\"own\", phaseTurn?} の1通り",
        example: { cardId: "BS35-074", text: "自分の手札にある系統：「武竜」を持つスピリットカードを召喚するとき、そのコストを-1する。" },
        headers: [
            { timing: null, heading: null, whileCombined: false },
            { timing: null, heading: "自分のメインステップ", whileCombined: false },
        ],
        takesLevels: true,
        body: /^自分の手札にある系統：「([^」]+)」((?:\/「[^」]+」)*)を持つ(?:(赤|紫|緑|白|黄|青)の)?スピリットカードを召喚するとき、そのコストを-(\d+)する。$/,
        outer: (m, block) => {
            const families = [m[1]!, ...[...m[2]!.matchAll(/「([^」]+)」/g)].map((x) => x[1]!)]
            const out: Record<string, unknown> = {
                kind: "costMod",
                amount: -Number(m[4]),
                beforeReduction: true,
                cardType: "spirit",
                familyFilter: families.length === 1 ? families[0]! : families,
                fromHandOnly: true,
                side: "own",
            }
            if (m[3]) out.colorFilter = COLOR_WORDS[m[3]]!
            if (block.heading === "自分のメインステップ") out.phaseTurn = { phase: "main", turn: "own" }
            return out
        },
    },
    {
        id: "continuous.battleEndRefreshSelfOnce",
        source:
            "BS35〜39（BS35-031・BS35-041 の 2件中2件）の機械集計：Lv『このスピリットのアタック/ブロック時』で「バトル終了時、ターンに1回、このスピリットは回復する。」は {kind:\"triggered\", trigger:\"onBattleEnd\", heading:\"attackOrBlock\", optional:false, oncePerTurn:true, eventTarget:\"ignore\", action:{type:\"refresh\", target:\"self\"}} の1通り",
        example: { cardId: "BS35-031", text: "バトル終了時、ターンに1回、このスピリットは回復する。" },
        headers: [{ timing: null, heading: "このスピリットのアタック/ブロック時", whileCombined: false }],
        takesLevels: true,
        body: /^バトル終了時、ターンに1回、このスピリットは回復する。$/,
        outer: () => ({
            kind: "triggered",
            trigger: "onBattleEnd",
            heading: "attackOrBlock",
            optional: false,
            oncePerTurn: true,
            eventTarget: "ignore",
            action: { type: "refresh", target: "self" },
        }),
    },
]

// ブロックの本文から常在の効果の規則を決める。規則が2つ当たったら・Lv が必要なのに無ければ
// null（§4.3「候補が2つ読めたら読めなかった」。先に書いた規則を勝たせない）。body に当たっても
// 対象・数え方・条件が phrases/ に読めない規則（outer が null）は当たったことにしない
export function continuousForBlock(
    block: Block,
    body: string,
    isSideCombined = false,
): { rule: ContinuousRule; effect: Record<string, unknown> } | null {
    const hits = CONTINUOUS_RULES.filter(
        (r) =>
            r.headers.some((h) => h.timing === block.timing && h.heading === block.heading && h.whileCombined === block.whileCombined) &&
            r.body.test(body),
    ).flatMap((r) => {
        if (r.takesLevels === true && block.levels === null && !(isSideCombined && r.id === "continuous.auraSelfBattleBp")) return []
        if ((r.takesLevels === false || r.takesLevels === "null") && block.levels !== null) return []
        const m = r.body.exec(body)
        if (m === null) return []
        const outer = r.outer(m, block)
        return outer === null ? [] : [{ r, outer }]
    })
    if (hits.length !== 1) return null
    return { rule: hits[0]!.r, effect: hits[0]!.outer }
}
