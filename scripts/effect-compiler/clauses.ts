// 効果文コンパイラ ② 節の切り出しと接続（docs/design/EFFECT_COMPILER.md §4.1・§6 単位E・M2）
//
// Block の本文を句点で文に切り、文頭の接続詞（その後、／さらに、／そうしたとき、／この効果
// 発揮後、／このとき、）と文中の「〜することで、」「〜し、」から Clause.linkToPrev を決める。
// 接続の意味の正解は CONJUNCTION.md の早見表（EFFECT_SPEC_RULES §2.3 が欄に割り当てる）。
// 判断が割れる形（同じ語が2通りに読める・区切りの語が2つ並ぶ）は節にせず unparsed に返す
// （§4.3「候補が2つ読めたら読めなかった」。推測しない）
import type { Clause, Ignored, Link, Span, Unparsed } from "./types"

// §4.5 の Rule 形（節版。読み取りの本体は SENTENCE_LINKS の照合）
export type ClauseRule = {
    id: string // 部品.内容
    source: string // 出典
    example: { cardId: string; text: string } // この規則で読める実在の文（開発用の弾）
    word: string // 文頭の接続詞
    link: Link
}

export const CLAUSE_RULES: ClauseRule[] = [
    {
        id: "clause.then",
        source: "CONJUNCTION 早見表「A。その後、B。」＝前後関係。EFFECT_SPEC_RULES §2.3 は then",
        example: { cardId: "BS14-100", text: "その後、自分のスピリット1体を回復させる。" },
        word: "その後、",
        link: "then",
    },
    {
        id: "clause.also.further",
        source: "CONJUNCTION 早見表「A。さらに、B。」＝同時。EFFECT_SPEC_RULES §2.3 は also",
        example: { cardId: "BS10-097", text: "さらに、アタックしている自分の合体スピリットすべてをBP+3000する。" },
        word: "さらに、",
        link: "also",
    },
    {
        id: "clause.ifResolved",
        source: "CONJUNCTION 早見表「A。そうしたとき、B。」＝Aを完全に解決したときだけB。EFFECT_SPEC_RULES §2.3 は ifResolved",
        example: { cardId: "BS12-053", text: "そうしたとき、自分はデッキから相手の手札と同じ枚数ドローする。" },
        word: "そうしたとき、",
        link: "ifResolved",
    },
    {
        id: "clause.afterEffect",
        source: "CONJUNCTION 早見表「A。この効果発揮後、B。」＝Aによる誘発とその派生をすべて解決してからB。EFFECT_SPEC_RULES §2.3 は afterEffect",
        example: { cardId: "BS15-083", text: "この効果発揮後、コスト3以下の相手のスピリット1体を破壊する。" },
        word: "この効果発揮後、",
        link: "afterEffect",
    },
    {
        id: "clause.also.thisTime",
        source: "CONJUNCTION 早見表「A。このとき、B。」＝同時。EFFECT_SPEC_RULES §2.3 は also（Aが完全に解決できるときのみBも同時に）",
        example: { cardId: "BS02-063", text: "このとき、移動させたスピリット上のコアは持ち主のものとして扱い、新たにコアを置けず、取り除くこともできない。" },
        word: "このとき、",
        link: "also",
    },
]

// 文中の区切り。前に来る節の動詞は連用形（〜し／〜すること）で書かれているため、
// 節の本文は終止形（〜する。／〜置く。）に作り直して返す
export type MidRule = {
    id: string
    source: string
    example: { cardId: string; text: string }
    mid: string
    link: Link
    stemSuffix?: string
}

export const MID_RULES: MidRule[] = [
    {
        id: "clause.pay",
        source: "CONJUNCTION 早見表「AすることでB。」＝ほぼ同時・任意（COST_MODEL）。EFFECT_SPEC_RULES §2.3 は pay",
        example: { cardId: "BS09-066", text: "ステップ開始時、自分の手札にあるネクサスカード1枚を破棄することで、ドローの枚数を+1枚する。" },
        mid: "することで、",
        link: "pay",
    },
    {
        id: "clause.also.te",
        source: "CONJUNCTION 早見表「Aし、Bする。」＝同時。EFFECT_SPEC_RULES §2.3 は also。「ただし、」は例外規定の語で区切りではない",
        example: { cardId: "BS06-007", text: "自分のデッキを上から1枚オープンし、そのカードが系統：「地竜」を持つスピリットカードのとき手札に加える。" },
        mid: "し、",
        link: "also",
    },
]

// BS16 以降の追加区切り規則（part1157 の BS01〜15 例チェック対象外として分離）
export const EXTENDED_MID_RULES: MidRule[] = [
    {
        id: "clause.pay.put",
        source: "CONJUNCTION 早見表「AすることでB。」と同じ pay 接続の「〜置くことで、」（BS37-011 等）。前半は「〜置く。」に戻す",
        example: { cardId: "BS37-011", text: "このスピリットの[ソウルコア]を自分のトラッシュに置くことで、相手のスピリットのコア1個を相手のリザーブに置く。" },
        mid: "置くことで、",
        link: "pay",
        stemSuffix: "置く。",
    },
    {
        id: "clause.pay.return",
        source: "CONJUNCTION 早見表「AすることでB。」と同じ pay 接続の「〜戻すことで、」（BS04-104・BS13-019・BS13-053・BS14-X03 等 8件中8件）。前半は「〜戻す。」に戻す",
        example: { cardId: "BS13-019", text: "【神速】を持つ自分のスピリット1体を手札に戻すことで、このスピリットは回復する。" },
        mid: "戻すことで、",
        link: "pay",
        stemSuffix: "戻す。",
    },
]

export type ClauseSplit = {
    clauses: Clause[]
    ignored: Ignored[] // （）だけでできた文（注釈）
    unparsed: Unparsed[] // 判断が割れた文（span は本文の中）
}

// 文を句点で切る。（）の中の句点では切らない（注釈の中に文がある形）。
// 文の頭の改行・空白は前の文の末尾に属するものとして飛ばす
function splitSentences(body: string): { text: string; start: number }[] {
    const out: { text: string; start: number }[] = []
    let depth = 0
    let start = 0
    for (let i = 0; i < body.length; i++) {
        const ch = body[i]!
        if (ch === "（" || ch === "(") depth++
        else if (ch === "）" || ch === ")") depth = Math.max(0, depth - 1)
        else if (ch === "。" && depth === 0) {
            out.push({ text: body.slice(start, i + 1), start })
            start = i + 1
        }
    }
    if (start < body.length) out.push({ text: body.slice(start), start })
    for (const s of out) {
        const lead = s.text.length - s.text.trimStart().length
        s.text = s.text.slice(lead)
        s.start += lead
    }
    return out
}

// 文頭の接続詞を探す。見つかったら語と位置を返す
function sentenceLink(text: string): { rule: ClauseRule; rest: string } | null {
    for (const r of CLAUSE_RULES) {
        if (text.startsWith(r.word)) return { rule: r, rest: text.slice(r.word.length) }
    }
    return null
}

// 文中の区切りの語を探す（（）の中は見ない。「ただし、」の「し、」は区切りではない）
function findMid(text: string): { rule: MidRule; at: number }[] {
    const hits: { rule: MidRule; at: number }[] = []
    let depth = 0
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]!
        if (ch === "（" || ch === "(") depth++
        else if (ch === "）" || ch === ")") depth = Math.max(0, depth - 1)
        else if (depth === 0) {
            for (const r of [...MID_RULES, ...EXTENDED_MID_RULES]) {
                if (!text.startsWith(r.mid, i)) continue
                if (r.mid === "し、" && text.slice(Math.max(0, i - 2), i) === "ただ") continue
                hits.push({ rule: r, at: i })
            }
        }
    }
    return hits
}

// 文頭の接続詞の語が文の途中に紛れている形は、前の文への接続か文の中の修飾かが割れる
function straySentenceLink(text: string): string | null {
    let depth = 0
    for (let i = 1; i < text.length; i++) {
        const ch = text[i]!
        if (ch === "（" || ch === "(") depth++
        else if (ch === "）" || ch === ")") depth = Math.max(0, depth - 1)
        else if (depth === 0) {
            for (const r of CLAUSE_RULES) {
                if (text.startsWith(r.word, i)) return r.word
            }
        }
    }
    return null
}

// Block の本文（body の文字列と、効果文の中での位置 base）を節に切る
export function splitClauses(body: string, base: Span): ClauseSplit {
    const clauses: Clause[] = []
    const ignored: Ignored[] = []
    const unparsed: Unparsed[] = []
    let cursor = base.start // 前の節の終わり（次の節の span の先頭。接続詞の語もこの節に含める）
    const end = base.start + body.length

    for (const sent of splitSentences(body)) {
        const sentStart = base.start + sent.start
        const sentEnd = sentStart + sent.text.length
        const span: Span = { start: cursor, end: sentEnd }
        cursor = sentEnd

        // （）だけでできた文は注釈
        if (/^[（(].*[)）]$/.test(sent.text.trim())) {
            ignored.push({ span, why: "reminder" })
            continue
        }

        const head = sentenceLink(sent.text)
        const text = head ? head.rest : sent.text
        const mids = findMid(text)
        if (mids.length > 1) {
            unparsed.push({ span, text: sent.text, reason: `文中の区切りの語が${mids.length}つあるため、どこで切るかが割れる` })
            continue
        }

        if (mids.length === 0) {
            const stray = straySentenceLink(text)
            if (stray !== null) {
                unparsed.push({ span, text: sent.text, reason: `文頭の接続詞の語（${stray}）が文の途中にあるため、接続の読み方が割れる` })
                continue
            }
            clauses.push({ span, text, linkToPrev: head ? head.rule.link : null })
            continue
        }

        // 途中に区切りが1つある文：前半を終止形に作り直して2つの節にする
        const mid = mids[0]!
        const before = text.slice(0, mid.at)
        let after = text.slice(mid.at + mid.rule.mid.length)
        // 「Aすることで、さらに、B」（BS15-007）の「さらに、」は区切りの直後に来るだけなら
        // 区切りの語（ことで）が直前のAにだけ制約を及ぼす（CONJUNCTION「接続詞が複合するとき」）
        // ので読み飛ばす。それ以外の文頭の接続詞が続く形は割れる
        const afterHead = sentenceLink(after)
        if (afterHead) {
            if (afterHead.rule.link !== "also") {
                unparsed.push({ span, text: sent.text, reason: `文中の区切りの後に別の接続詞（${afterHead.rule.word}）が続くため、接続の読み方が割れる` })
                continue
            }
            after = afterHead.rest
        }
        const strayBefore = straySentenceLink(before)
        const strayAfter = straySentenceLink(after)
        if (strayBefore !== null || strayAfter !== null) {
            unparsed.push({ span, text: sent.text, reason: `文頭の接続詞の語（${strayBefore ?? strayAfter}）が文の途中にあるため、接続の読み方が割れる` })
            continue
        }
        if (before.length === 0 || after.length === 0) {
            unparsed.push({ span, text: sent.text, reason: "文中の区切りの前後が空の文のため、節に切れない" })
            continue
        }
        // 連用形（〜し／〜すること／〜置くこと）を終止形（〜する。／〜置く。）に作り直す
        const stem = `${before}${mid.rule.stemSuffix ?? "する。"}`
        clauses.push({ span: { start: span.start, end: sentStart + (head ? head.rule.word.length : 0) + mid.at + mid.rule.mid.length }, text: stem, linkToPrev: head ? head.rule.link : null })
        clauses.push({ span: { start: cursor - after.length, end: sentEnd }, text: after, linkToPrev: mid.rule.link })
    }
    if (cursor !== end) {
        // 本文の末尾に空白があれば注釈ではなく隙間になるため、ここには来ない（呼び出し側で trim 済み）
        unparsed.push({ span: { start: cursor, end }, text: body.slice(cursor - base.start), reason: "節に切り分けられなかった文字がある" })
    }
    return { clauses, ignored, unparsed }
}
