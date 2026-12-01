// 効果文コンパイラ ④ 組み立て（docs/design/EFFECT_COMPILER.md §4.4・§6 単位H・M0・M1）
//
// M0 の規則はキーワードの見出しだけ（keywords.ts）。M1 では、キーワードの無いブロックのうち
// 本文が1文（句点が1つ）のものを kinds.ts（見出し→外枠）＋ verbs/index.ts（本文→action）で
// 1エントリにする。読めなければ従来どおりブロック全体を unparsed（部分的に読めた結果を出さない）。
// 2文以上の本文は単位E で扱うため unparsed のまま。§5.2 の敷き詰め（entries の spans・unparsed・
// ignored で効果文の全文字がちょうど1回覆われる）は checkPacking が機械的に保証する
import type { EffectAction } from "../../server/src/type"
import type { Block, CompileCard, CompileResult, Span } from "./types"
import { splitBlocks } from "./blocks"
import { compileKeywordBlock } from "./keywords"
import { kindForBlock } from "./kinds"
import { tryVerbs } from "./verbs/index"
import { parseBpWithExternalDuration } from "./verbs/bp"
import { readPrefix } from "./verbs/prefix"

// 期間の語が本文に書かれていない BP 付与を「バトルが終わるまで」と読んでよい見出し
// （TIMED_EFFECTS §4。2026-10-01・2026-10-02 ユーザー確認：『アタック時』と『バトル時』
// （アタック時とブロック時の両方）はバトルが終わるまで）
const BATTLE_HEADINGS = /アタック時|ブロック時|バトル時/

// 「このターンの間、自分のスピリットすべてをBP+Nする」は、解決より後に場に出たスピリットにも
// 効く（TEST_STRATEGY §6）。手書きデータはそれを lendSelfThisTurn（発生源をこのターンの間の
// 仮想発生源として貸す）＋aura(lentOnly) の2エントリで書く（BS01-055・BS01-060・BS03-145）。
// ここで1エントリの timedEffect にすると後から出た個体に効かなくなるので、同じ形を出す
function isLendSelfAllBp(action: EffectAction): boolean {
    if (action.type !== "timedEffect" || action.duration !== "turn") return false
    if (action.side !== "own" || action.all !== true) return false
    return action.content.length === 1 && action.content[0]!.type === "bp"
}

// キーワードの無いブロックを1文の本文なら kinds＋verbs で読む。読めなければブロック全体の Unparsed
function compileVerbBlock(effect: string, block: Block, nextBlock: Block | null): { entries: CompileResult["entries"] } | CompileResult["unparsed"][number] {
    const text = effect.slice(block.span.start, block.span.end)
    const fail = (reason: string): CompileResult["unparsed"][number] => ({ span: block.span, text, reason })

    // 直後に【連鎖】ブロックが続くとき、手書きはこのブロックの効果と連鎖の効果を1つの
    // sequence に畳む（SD17-X01・SD13-006 など）。このブロックだけでは外枠が1通りに決まらない
    if (nextBlock !== null && nextBlock.keywords.some((k) => k.name === "連鎖")) {
        return fail("直後の【連鎖】ブロックと1つの効果にまとまるため、このブロックだけでは外枠が1通りに決まらない")
    }

    const rule = kindForBlock(block)
    if (!rule) return fail("見出しから効果の種類が1通りに決まらない（kinds の規則なし）")

    const body = effect.slice(block.body.start, block.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    if (body === "") return fail("ブロックに本文が無い")
    const periods = body.match(/。/g)?.length ?? 0
    if (periods !== 1) return fail(`本文が1文でない（句点 ${periods} 個。複数の文は未対応）`)

    const ctx = { block, nouns: [] }
    const verbResult = tryVerbs(body, ctx)
    let action: EffectAction | null = null
    let verbRules: string[] = []
    let verbReason = ""
    if ("parsed" in verbResult) {
        action = verbResult.parsed.value
        verbRules = [verbResult.parsed.rule]
    } else {
        verbReason = verbResult.reason
        // 動詞の規則が2つ以上に当たった場合は外から期間を渡して読み直さない（§4.3）
        if (BATTLE_HEADINGS.test(block.heading ?? "") && !verbReason.startsWith("動詞の規則が")) {
            const bp = parseBpWithExternalDuration(body, ctx, "battle")
            if (bp) {
                action = bp.value
                verbRules = [bp.rule]
            }
        }
    }
    if (action === null) return fail(`本文の動詞が読めない（${verbReason}）`)

    // 条件は節の頭の語句から（phrases/condition の値を手書きデータの condition 欄にそのまま入れる）
    const prefix = readPrefix(body, ctx)
    const condition = prefix?.condition ?? null

    // 誘発（triggered）の「〜がN体以上いるとき」は、手書きが condition 欄（BS09-X38・BS08-050 は
    // 手札の枚数で condition）と action の if（cond に count/atLeast。BS02-010）に割れており、
    // 体数の形は開発用の弾に実例が無く1通りに決まらないため、読めなかったことにする
    if (rule.outer.kind === "triggered" && condition !== null && typeof condition === "object" &&
        ("ownFamilyCountAtLeast" in condition || "ownColorSpiritsAtLeast" in condition || "ownColorTotalAtLeast" in condition)) {
        return fail("誘発の「〜がN体以上いるとき」は手書きが condition と action の if に割れている（開発用に体数の実例が無い）")
    }

    // 外枠（kinds）＋levels・whileCombined（見出し）＋condition・optional・action（本文）
    const entryEffect: Record<string, unknown> = { ...rule.outer }
    if (rule.takesLevels) entryEffect.levels = block.levels
    if (block.whileCombined) entryEffect.whileCombined = true
    if (condition !== null) entryEffect.condition = condition
    if (rule.outer.kind === "triggered") entryEffect.optional = /(?:することが)?できる。$/.test(body)
    // 『自分のバースト発動後』で「このスピリットは回復する」：イベントの主語は発動したバースト
    // カードでこのスピリットではないため、手書きは selfMode:"source" を付ける（開発用の弾の
    // fieldEvent＋refresh target:"self" のうち、主語が別の個体のイベントはすべてこの形）
    if (rule.outer.kind === "fieldEvent" && (rule.outer as { event?: string }).event === "ownBurstActivated" &&
        action.type === "refresh" && (action as { target?: string }).target === "self") {
        entryEffect.selfMode = "source"
    }
    const spans = [block.span]
    if (isLendSelfAllBp(action)) {
        // 手書きと同じ2エントリ（BS01-055 など）。aura 側は levels:null・lentOnly で、
        // 発生源のエントリは action を lendSelfThisTurn に置き換える。敷き詰めの文字は
        // 発生源側のエントリが覆うので、aura 側の spans は空
        const bp = (action as { content: { type: "bp"; amount: number }[] }).content[0]!
        const aura: Record<string, unknown> = { type: "bp", target: "ownAll", amount: bp.amount, lentOnly: true }
        if ((action as { filter?: unknown }).filter) aura.filter = (action as { filter?: unknown }).filter
        entryEffect.action = { type: "lendSelfThisTurn" }
        return {
            entries: [
                { effect: entryEffect as CompileResult["entries"][number]["effect"], spans, rules: [rule.id, ...verbRules] },
                { effect: { kind: "aura", levels: null, aura } as CompileResult["entries"][number]["effect"], spans: [], rules: [rule.id, ...verbRules, "lower.lendSelfThisTurn"] },
            ],
        }
    }
    entryEffect.action = action
    return {
        entries: [
            { effect: entryEffect as CompileResult["entries"][number]["effect"], spans, rules: [rule.id, ...verbRules] },
        ],
    }
}

export const compileCard: CompileCard = (card) => {
    const { blocks, unparsed, ignored } = splitBlocks(card.effect)
    const entries: CompileResult["entries"] = []
    for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i]!
        if (block.keywords.length === 0) {
            const compiled = compileVerbBlock(card.effect, block, blocks[i + 1] ?? null)
            if ("entries" in compiled) entries.push(...compiled.entries)
            else unparsed.push(compiled)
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
