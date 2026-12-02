// 効果文コンパイラ ③-常在の効果（docs/design/EFFECT_COMPILER.md §4.2・§4.5・§6 単位G1）
//
// 「〜として扱う」のブロック。見出しが Lv だけ（・【合体時】）で『』の見出しを持たないため
// kinds.ts（見出し→外枠）では種類が決まらず、本文の定型で決まる。規則は開発用の弾
// （types.ts の DEV_SETS）の手書きデータから機械的に起こす：本文の形ごとに手書きの欄を数え、
// 1通りに決まった形だけを載せる。2つ当たったら・Lv が必要なのに見出しに無ければ読めなかった
// 扱い（§4.3）。開発用に実例の無い形（「このスピリットは系統：「〇」としても扱う」
// 「このブレイヴをコストNとして扱う」）は欄の形が1通りに決まらないため規則にしない
import type { Block } from "./types"

// §4.5 の Rule 形（常在版。読み取りの本体は body の全文照合）
export type ContinuousRule = {
    id: string // 部品.内容
    source: string // 出典＝手書きデータの機械集計の件数
    example: { cardId: string; text: string } // この規則で読める実在の本文（開発用の弾）
    headers: { timing: Block["timing"]; heading: string | null; whileCombined: boolean }[]
    takesLevels: boolean // true なら見出しの Lv を levels に入れる（無ければ読めない）
    body: RegExp // 本文全体（頭末の改行を除く）に当たる正規表現
    outer: (m: RegExpExecArray) => Record<string, unknown> // 手書きデータの欄の形そのまま（levels は含めない）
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

export const CONTINUOUS_RULES: ContinuousRule[] = [
    {
        id: "continuous.colorSymbolAs",
        source:
            "開発用の弾の手書きの機械集計：見出しが Lv だけのブロックで本文が「このスピリットの色とシンボルは〇としても扱う。」の 8件（BS12-009・SD03-007・SD11-001・SD17-001・BSC05-001・BSC05-004・BSC05-007・BSC05-010）は、すべて {kind:\"colorAs\", levels:見出しのLv, colors:[〇]} の1通り",
        example: { cardId: "SD03-007", text: "このスピリットの色とシンボルは赤としても扱う。" },
        headers: [{ timing: null, heading: null, whileCombined: false }],
        takesLevels: true,
        body: /^このスピリットの色とシンボルは(赤|紫|緑|白|黄|青)としても扱う。$/,
        outer: (m) => ({ kind: "colorAs", colors: [COLOR_WORDS[m[1]!]!] }),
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
]

// ブロックの本文から常在の効果の規則を決める。規則が2つ当たったら・Lv が必要なのに無ければ
// null（§4.3「候補が2つ読めたら読めなかった」。先に書いた規則を勝たせない）
export function continuousForBlock(block: Block, body: string): ContinuousRule | null {
    const hits = CONTINUOUS_RULES.filter(
        (r) =>
            r.headers.some((h) => h.timing === block.timing && h.heading === block.heading && h.whileCombined === block.whileCombined) &&
            r.body.test(body),
    )
    if (hits.length !== 1) return null
    const rule = hits[0]!
    if (rule.takesLevels && block.levels === null) return null
    return rule
}
