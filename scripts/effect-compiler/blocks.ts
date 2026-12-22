// 効果文コンパイラ ① 見出しの読み取り（docs/design/EFFECT_COMPILER.md §4.1・§6 単位A）
//
// 見出しは「行全体が装飾（Lv・タイミング・【キーワード】・『』・区切り文字）だけでできている行」
// に限る。check-effect-gaps.ts と同じ理由：Lv で始まる本文行（BS03-119「Lv1のネクサスすべてを
// 破壊する。」）を見出しに数えないため。行頭が見出しらしくても行全体が読めなければ本文として
// 扱わず、見出しの形と分かるものだけ unparsed に回す（§1 の「読めない所を推測で埋めない」）。
import type { Block, Ignored, Span, Unparsed } from "./types"
import type { BraveCondition } from "../../server/src/type"

// 見出し行の形：【合体時/中】? Lv列? タイミング? (【…】|『…』|区切り)*
// 【…】の中に『』が入る形（BS10-108【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】）
// は [^】]* で拾う。【連鎖：条件《緑シンボル》】の《》も同様。
const HEADER_RE =
    /^(【合体[時中]】)?(Lv\d(?:[･・/]Lv\d)*)?([：:]?(?:フラッシュ|メイン))?((?:【[^】]*】|『[^』]*』|[･・/：:])*)$/

// 見出しの形をしているのに HEADER_RE で読めない行を見つけるための判定。
// 本文の中の【】『』Lv（「【神速】を持つスピリット1体を破壊できる。」など）はここに掛からない。
const HEADINGISH_RE =
    /^(?:【合体[時中]】|Lv\d(?:[･・/]Lv\d)*(?=[：:]|『|【|$)|(?:メイン|フラッシュ)[：:]|【バースト)/

// 効果を持たない行。()の注釈は行全体が括弧で囲まれているものに限る
// （BS02-083「(この効果はターンに1回しか使えない)」）。本文の途中に括弧が紛れる形は注釈と
// 断定できないため対象外。
const REMINDER_RE = /^[（(].*[)）]$/

// ブレイヴの合体条件。効果ではなくカードの属性だが CardData.effect の中に書かれている。
// コンパイラの対象外なので、黙って捨てずに unparsed として返す（扱いはメインループへの質問事項）。
// 単位K：下の2つの形は cli が braveCondition 欄と別に照合する（types.ts を変えられないため
// CompileResult の外で比べる）。それ以外の形は従来どおり unparsed のまま
const COMBINE_CONDITION_RE = /^(?:[左右]+)?合体条件[：:]/

// 異魔神ブレイヴの定型ルール行。効果ではなくカード属性（braveSlots）として扱うため対象外
const IMAJIN_RULE_RE = /^このブレイヴは、疲労せず、スピリット状態のとき、アタックとブロックができない。$/

// 合体条件の行のうち読める2つの形：「コストN以上」→ {minCost:N}、「系統A/系統B」→ 系統の配列。
// それ以外の形（「効果の記述を持たない」「コスト4以上/【暴風】を持つ」・系統1つなど）は null。
// 系統の語に数字・【】が混じる形は係統ではないため弾く
export function parseBraveConditionLine(line: string): BraveCondition | null {
    const t = line.trim()
    const cost = /^合体条件[：:]コスト(\d+)以上$/.exec(t)
    if (cost) return { minCost: Number(cost[1]) }
    const families = /^合体条件[：:]([^：/]+(?:\/[^：/]+)+)$/.exec(t)
    if (families && families[1]!.split("/").every((f) => /^[^0-9【】/]+$/.test(f))) {
        return families[1]!.split("/").map((f) => ({ family: f }))
    }
    return null
}

// BS01 の禁止カードの表示ラベル。効果文ではない
const BANNED_LABEL_RE = /^(?:スピリット|マジック|ブレイヴ|ネクサス)[（(]禁止カード[)）]$/

type LineKind =
    | { kind: "header"; header: HeaderInfo }
    | { kind: "body" }
    | { kind: "ignored"; why: Ignored["why"] }
    | { kind: "unparsed"; reason: string }

type HeaderInfo = {
    span: Span
    levels: number[] | null
    timing: Block["timing"]
    heading: string | null
    keywords: Block["keywords"]
    whileCombined: boolean
    burst: string | null
}

function parseHeaderLine(line: string, start: number): HeaderInfo | string {
    const m = HEADER_RE.exec(line)
    if (!m) return "見出しの形として読めない"
    const info: HeaderInfo = {
        span: { start, end: start + line.length },
        levels: null,
        timing: null,
        heading: null,
        keywords: [],
        whileCombined: false,
        burst: null,
    }
    if (m[1]) info.whileCombined = true
    if (m[2]) info.levels = [...m[2].matchAll(/Lv(\d)/g)].map((x) => Number(x[1]))
    if (m[3]) info.timing = m[3].includes("メイン") ? "main" : "flash"
    let rest = m[4] ?? ""
    while (rest.length > 0) {
        const kw = /^【([^【】]*)】/.exec(rest)
        const hd = /^『([^『』]*)』/.exec(rest)
        if (kw) {
            const inner = kw[1] ?? ""
            const kwLen = kw[0]?.length ?? 0
            const kwSpan: Span = { start: start + line.length - rest.length, end: start + line.length - rest.length + kwLen }
            if (inner === "合体時" || inner === "合体中") {
                info.whileCombined = true
            } else if (inner.startsWith("バースト：")) {
                if (info.burst !== null) return "【バースト】が2つある見出しは読めない"
                info.burst = inner.slice("バースト：".length)
            } else {
                const colon = inner.indexOf("：")
                const name = colon === -1 ? inner : inner.slice(0, colon)
                const param = colon === -1 ? null : inner.slice(colon + "：".length)
                if (name.length === 0) return `キーワード名が空の【${inner}】は読めない`
                info.keywords.push({ name, param, span: kwSpan })
            }
            rest = rest.slice(kwLen)
        } else if (hd) {
            if (info.heading !== null) return "『』の見出しが2つある行は読めない"
            info.heading = hd[1] ?? ""
            rest = rest.slice(hd[0]?.length ?? 0)
        } else {
            const sep = /^[･・/：:]/.exec(rest)
            if (!sep) return "見出しの装飾として読めない文字がある"
            rest = rest.slice(sep[0]?.length ?? 0)
        }
    }
    return info
}

function classifyLine(line: string): LineKind {
    if (line.trim() === "") return { kind: "ignored", why: "blank" }
    const t = line.trim()
    if (REMINDER_RE.test(t)) return { kind: "ignored", why: "reminder" }
    if (COMBINE_CONDITION_RE.test(t)) return { kind: "unparsed", reason: "合体条件は効果の見出しではない（効果文コンパイラの対象外）" }
    if (IMAJIN_RULE_RE.test(t)) return { kind: "unparsed", reason: "異魔神ブレイヴの常在ルール行（braveSlots 属性で表現・効果文コンパイラの対象外）" }
    if (BANNED_LABEL_RE.test(t)) return { kind: "unparsed", reason: "禁止カードの表示ラベルで効果文ではない" }
    const header = parseHeaderLine(t, 0)
    if (typeof header !== "string") return { kind: "header", header }
    if (HEADINGISH_RE.test(t)) return { kind: "unparsed", reason: `見出しと思われるが読めない（${header}）` }
    return { kind: "body" }
}

type OpenBlock = {
    start: number
    end: number
    header: HeaderInfo | null
    bodyEnd: number | null
}

function closeBlock(b: OpenBlock): Block {
    const body: Span = b.header
        ? { start: b.header.span.end, end: b.bodyEnd ?? b.header.span.end }
        : { start: b.start, end: b.end }
    return {
        span: { start: b.start, end: b.end },
        header: b.header ? b.header.span : null,
        levels: b.header ? b.header.levels : null,
        timing: b.header ? b.header.timing : null,
        heading: b.header ? b.header.heading : null,
        keywords: b.header ? b.header.keywords : [],
        whileCombined: b.header ? b.header.whileCombined : false,
        burst: b.header ? b.header.burst : null,
        body,
    }
}

export function splitBlocks(effect: string): { blocks: Block[]; unparsed: Unparsed[]; ignored: Ignored[] } {
    const blocks: Block[] = []
    const unparsed: Unparsed[] = []
    const ignored: Ignored[] = []
    let open: OpenBlock | null = null

    const close = () => {
        if (open) {
            blocks.push(closeBlock(open))
            open = null
        }
    }

    let pos = 0
    for (const raw of effect.split("\n")) {
        // 行の区間には行末の改行も含める（最終行を除く）。改行がどの区間にも属さない
        // 文字を残さないため（§5.2 の敷き詰め）
        const lineEnd = pos + raw.length + (pos + raw.length < effect.length ? 1 : 0)
        const trimmedStart = pos + (raw.length - raw.trimStart().length)
        const t = raw.trim()
        const kind = classifyLine(raw)
        if (kind.kind === "body") {
            if (!open) open = { start: trimmedStart, end: lineEnd, header: null, bodyEnd: null }
            open.bodyEnd = lineEnd
            open.end = lineEnd
        } else if (kind.kind === "header") {
            close()
            const header = parseHeaderLine(t, trimmedStart)
            if (typeof header === "string") throw new Error(`blocks.ts 内部エラー: ${t}`)
            open = { start: trimmedStart, end: lineEnd, header, bodyEnd: null }
        } else if (kind.kind === "ignored") {
            close()
            ignored.push({ span: { start: pos, end: lineEnd }, why: kind.why })
        } else {
            close()
            unparsed.push({ span: { start: pos, end: lineEnd }, text: raw, reason: kind.reason })
        }
        pos = lineEnd
    }
    close()
    return { blocks, unparsed, ignored }
}
