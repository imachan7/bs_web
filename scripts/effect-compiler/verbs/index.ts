// 効果文コンパイラ ⑤-動詞の入口（docs/design/EFFECT_COMPILER.md §4.3・§6 単位F・M1）
//
// 節（句点まで1文）を全動詞に順に渡す。ちょうど1つが読めたらその EffectAction を返し、
// 0個か2以上なら null（先に書いた規則を勝たせない）。当たりかけの規則 id は理由として
// lower が unparsed に書けるよう tryVerbs で返す
import type { EffectAction } from "../../../server/src/type"
import type { ParseContext, Parsed } from "../types"
import { parseDestroy, DESTROY_RULES } from "./destroy"
import { parseBp, BP_RULES } from "./bp"
import { parseDraw, DRAW_RULES } from "./draw"
import { parseExhaustRefresh, EXHAUST_REFRESH_RULES } from "./exhaustRefresh"
import { parseCores, CORES_RULES } from "./cores"
import { parseReturnCard, RETURN_RULES } from "./returnCard"
import { parseDiscard, DISCARD_RULES } from "./discard"

// §4.5 の Rule 形（動詞版。読み取りの本体は match）
export type VerbRule = {
    id: string // 部品.内容
    source: string // 出典
    example: { cardId: string; text: string } // この規則で読める実在の文（開発用の弾）
    match(clause: string, ctx: ParseContext): { action: EffectAction } | null
}

export const VERB_RULES: VerbRule[] = [...DESTROY_RULES, ...BP_RULES, ...DRAW_RULES, ...EXHAUST_REFRESH_RULES, ...CORES_RULES, ...RETURN_RULES, ...DISCARD_RULES]

const PARSERS: { id: string; parse: (clause: string, ctx: ParseContext) => Parsed<EffectAction> | null }[] = [
    { id: "verb.destroy", parse: parseDestroy },
    { id: "verb.bp", parse: parseBp },
    { id: "verb.draw", parse: parseDraw },
    { id: "verb.exhaustRefresh", parse: parseExhaustRefresh },
    { id: "verb.cores", parse: parseCores },
    { id: "verb.returnCard", parse: parseReturnCard },
    { id: "verb.discard", parse: parseDiscard },
]

export type VerbResult = { parsed: Parsed<EffectAction> } | { reason: string }

// 全動詞を順に試す。当たりかけ（動詞の規則に当たったが前の語句が読めなかった）も理由に書く
export const tryVerbs = (clause: string, ctx: ParseContext): VerbResult => {
    const hits = PARSERS.map((p) => ({ p, r: p.parse(clause, ctx) })).filter((h) => h.r !== null)
    if (hits.length === 1) return { parsed: hits[0]!.r! }
    if (hits.length > 1) return { reason: `動詞の規則が${hits.length}つ当たる（${hits.map((h) => h.p.id).join("、")}）` }
    // 動詞らしい語が節のどこかにあれば当たりかけとして id を書く
    const near = VERB_RULES.filter((r) => /破壊|BP[+-]\d|ドロー|疲労|回復|コア\d+個|戻す|破棄/.test(clause)).map((r) => r.id)
    return { reason: near.length > 0 ? `動詞の規則に当たらない（当たりかけ: ${near.join("、")}）` : "動詞の規則に当たらない" }
}

export const parseVerb = (clause: string, ctx: ParseContext): Parsed<EffectAction> | null => {
    const result = tryVerbs(clause, ctx)
    return "parsed" in result ? result.parsed : null
}
