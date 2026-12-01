// 効果文コンパイラ ④ 組み立て（docs/design/EFFECT_COMPILER.md §4.4・§6 単位H・M0）
//
// M0 の規則はキーワードの見出しだけ（keywords.ts）。それ以外のブロックは全体を
// unparsed（理由「規則なし」）にする。§5.2 の敷き詰め（entries の spans・unparsed・ignored で
// 効果文の全文字がちょうど1回覆われる）は checkPacking が機械的に保証する
import type { Block, CompileCard, CompileResult, Span } from "./types"
import { splitBlocks } from "./blocks"
import { compileKeywordBlock } from "./keywords"

export const compileCard: CompileCard = (card) => {
    const { blocks, unparsed, ignored } = splitBlocks(card.effect)
    const entries: CompileResult["entries"] = []
    for (const block of blocks) {
        if (block.keywords.length === 0) {
            unparsed.push({
                span: block.span,
                text: card.effect.slice(block.span.start, block.span.end),
                reason: "規則なし（M0 はキーワードの見出しの規則だけを持つ）",
            })
            continue
        }
        const compiled = compileKeywordBlock(card.effect, block)
        if ("effect" in compiled) entries.push(compiled)
        else unparsed.push(compiled)
    }
    return { cardId: card.cardId, entries, unparsed, ignored }
}

// §5.2 の敷き詰めの検査。崩れがあればその説明を、通れば null を返す
// （重なりも隙間も失敗。黙って落とした文字が無いことの証明になる）
export function checkPacking(effect: string, result: CompileResult): string | null {
    const spans: (Span & { what: string })[] = []
    for (const e of result.entries) for (const s of e.spans) spans.push({ ...s, what: `entry(${e.rules.join(",")})` })
    for (const u of result.unparsed) spans.push({ ...u.span, what: `unparsed(${u.reason})` })
    for (const g of result.ignored) spans.push({ ...g.span, what: `ignored(${g.why})` })
    spans.sort((a, b) => a.start - b.start || a.end - b.end)
    let pos = 0
    for (const s of spans) {
        if (s.start < pos) return `${pos - s.start}文字が重なっている（${s.what}）`
        if (s.start > pos) return `${s.start - pos}文字がどの区間にも属していない（"${effect.slice(pos, s.start)}"）`
        if (s.end < s.start || s.end > effect.length) return `区間が効果文の外に出ている（${s.start}..${s.end} / 長さ${effect.length}）`
        pos = s.end
    }
    if (pos !== effect.length) return `${effect.length - pos}文字がどの区間にも属していない（"${effect.slice(pos)}"）`
    return null
}
