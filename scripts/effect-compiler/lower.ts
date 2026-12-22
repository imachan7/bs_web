// 効果文コンパイラ ④ 組み立て（docs/design/EFFECT_COMPILER.md §4.4・§6 単位H・M0・M1）
//
// M0 の規則はキーワードの見出しだけ（keywords.ts）。M1 では、キーワードの無いブロックのうち
// 本文が1文（句点が1つ）のものを kinds.ts（見出し→外枠）＋ verbs/index.ts（本文→action）で
// 1エントリにする。読めなければ従来どおりブロック全体を unparsed（部分的に読めた結果を出さない）。
// 2文以上の本文は単位E で扱うため unparsed のまま。§5.2 の敷き詰め（entries の spans・unparsed・
// ignored で効果文の全文字がちょうど1回覆われる）は checkPacking が機械的に保証する
import type { Color, EffectAction } from "../../server/src/type"
import type { Block, CardInput, CompileCard, CompileResult, Span } from "./types"
import { splitBlocks } from "./blocks"
import { compileKeywordBlock } from "./keywords"
import { kindForBlock } from "./kinds"
import type { KindRule } from "./kinds"
import { burstRuleFor } from "./kinds"
import { continuousForBlock } from "./continuous"
import { fieldEventRuleHits, type FieldEventRule } from "./phrases/event"
import { splitClauses } from "./clauses"
import { tryVerbs } from "./verbs/index"
import { parseBpWithExternalDuration } from "./verbs/bp"
import { readPrefix } from "./verbs/prefix"
import { NORMALIZE_RULES } from "./normalize"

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
function compileVerbBlock(
    effect: string,
    block: Block,
    _prevBlock: Block | null,
    nextBlock: Block | null,
    cardType: string,
    whileCombinedVal: boolean | "left" | "right" = block.whileCombined,
): { entries: CompileResult["entries"] } | CompileResult["unparsed"][number] {
    const text = effect.slice(block.span.start, block.span.end)
    const fail = (reason: string): CompileResult["unparsed"][number] => ({ span: block.span, text, reason })

    // 直後に【連鎖】/【六天連鎖】ブロックが続くとき、手書きはこのブロックの効果と連鎖の効果を1つの
    // sequence に畳む（SD17-X01・SD13-006・BS34-XX02・BS35-041 など）。このブロックだけでは外枠が1通りに決まらない
    if (nextBlock !== null && nextBlock.keywords.some((k) => k.name === "連鎖" || k.name === "六天連鎖")) {
        return fail("直後の【連鎖】ブロックと1つの効果にまとまるため、このブロックだけでは外枠が1通りに決まらない")
    }

    const body = effect.slice(block.body.start, block.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    if (body === "") return fail("ブロックに本文が無い")
    // 【バースト：条件】のブロック（単位G1）。外枠は見出しの条件の文言から決まり、本文は
    // thenPay の定型と1文の動詞だけを読む（複数の文は手書きが欄に折り込む形に割れるため）
    if (block.burst !== null) return compileBurstBlock(block, body, fail, block.burst, false)
    // 「〜として扱う」・常時の BP+・「〜できない」の常在の効果（単位G1・G2）。見出しだけでは
    // 種類が決まらず、本文の定型で決まる（期間の見出しのブロックもここで種類が決まる）
    const cont = continuousForBlock(block, body, whileCombinedVal === "left" || whileCombinedVal === "right")
    if (cont !== null) {
        const entryEffect: Record<string, unknown> = { ...cont.effect }
        if (cont.rule.takesLevels === true) entryEffect.levels = block.levels
        else if (cont.rule.takesLevels === "null") entryEffect.levels = null
        if (whileCombinedVal) entryEffect.whileCombined = whileCombinedVal
        return {
            entries: [
                { effect: entryEffect as CompileResult["entries"][number]["effect"], spans: [block.span], rules: [cont.rule.id] },
            ],
        }
    }
    // 「〜したとき、〜する」の出来事（単位G2）。見出し（Lv だけ・期間の見出し）と本文の頭の
    // 言い回しの組から fieldEvent の外枠が決まり、残りの本文は1文だけ verbs で読む
    // （fe.ownFamilySummoned はスピリット上では excludeSelf の有無が手書きで割れるためネクサス限定）
    const eventHits = fieldEventRuleHits(block, body).filter((r) => !(r.id === "fe.ownFamilySummoned" && cardType !== "nexus"))
    if (eventHits.length > 1) return fail("出来事の言い回しの規則が2つ当たる（先に書いた規則を勝たせない）")
    if (eventHits.length === 1) return compileFieldEventBlock(block, body, eventHits[0]!, fail, whileCombinedVal)
    const rule = kindForBlock(block, body, whileCombinedVal === "left" || whileCombinedVal === "right")
    if (!rule) return fail("見出しから効果の種類が1通りに決まらない（kinds の規則なし）")
    // 本文の頭の定型が trigger の一部になる規則（単位K『バトル中の見出し』。「BPを比べ相手の
    // スピリットだけを破壊したとき、」は onBattleWin の trigger が持つ条件で、手書きの欄には
    // 現れないため、ここで読み取って本文から除く）
    let bodySpan = block.body
    let bodyText = body
    if (rule.bodyPrefix) {
        const m = rule.bodyPrefix.exec(bodyText)
        if (!m) return fail("本文の頭が規則の定型と一致しない")
        bodySpan = { start: block.body.start + m[0].length, end: block.body.end }
        bodyText = bodyText.slice(m[0].length)
    }
    const periods = bodyText.match(/。/g)?.length ?? 0
    if (periods >= 2) return compileMultiClauseBlock(effect, block, rule, bodyText, bodySpan, whileCombinedVal)
    if (periods !== 1) return fail(`本文が1文でない（句点 ${periods} 個）`)

    const ctx = { block, nouns: [] }
    const verbResult = tryVerbs(bodyText, ctx)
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
            const bp = parseBpWithExternalDuration(bodyText, ctx, "battle")
            if (bp) {
                action = bp.value
                verbRules = [bp.rule]
            }
        }
    }
    if (action === null) {
        // 1文のまま読めなかったとき、文中に区切り（「〜することで、」「〜し、」）があれば節に
        // 分けて組み立て直す。「Aだけを残し、それ以外をBに置く」のように動詞の規則が文中の
        // 「し、」まで含めて1つの動作として読む形は先に読めているのでここには来ない
        const single = splitClauses(bodyText, bodySpan)
        if (single.unparsed.length > 0) return fail(single.unparsed[0]!.reason)
        if (single.clauses.length >= 2) return compileMultiClauseBlock(effect, block, rule, bodyText, bodySpan, whileCombinedVal)
        return fail(`本文の動詞が読めない（${verbReason}）`)
    }

    // 条件は節の頭の語句から（phrases/condition の値を手書きデータの condition 欄にそのまま入れる）
    const prefix = readPrefix(bodyText, ctx)
    const condition = prefix?.condition ?? null

    // 誘発（triggered）の「〜がN体以上いるとき」は、手書きが condition 欄（BS09-X38・BS08-050 は
    // 手札の枚数で condition）と action の if（cond に count/atLeast。BS02-010）に割れており、
    // 体数の形は開発用の弾に実例が無く1通りに決まらないため、読めなかったことにする
    if (rule.outer.kind === "triggered" && condition !== null && typeof condition === "object" &&
        ("ownFamilyCountAtLeast" in condition || "ownColorSpiritsAtLeast" in condition || "ownColorTotalAtLeast" in condition)) {
        return fail("誘発の「〜がN体以上いるとき」は手書きが condition と action の if に割れている（開発用に体数の実例が無い）")
    }

    // 外枠（kinds）＋levels・whileCombined（見出し）＋condition・optional・action（本文）
    const outers = rule.outers ?? [rule.outer]
    if (condition !== null && outers.some((o) => o.condition !== undefined)) {
        return fail("見出しの条件と本文の条件の両方があり、合成の規則が未対応")
    }
    const buildEntry = (outer: Record<string, unknown>, act: EffectAction): Record<string, unknown> => {
        const entryEffect: Record<string, unknown> = { ...outer }
        if (rule.takesLevels) entryEffect.levels = block.levels
        if (whileCombinedVal) entryEffect.whileCombined = whileCombinedVal
        if (condition !== null) entryEffect.condition = condition
        if (outer.kind === "triggered") entryEffect.optional = /(?:することが)?できる。$/.test(bodyText)
        if (outer.kind === "step" && /(?:することが)?できる。$/.test(bodyText)) entryEffect.optional = true
        // 『自分のバースト発動後』で「このスピリットは回復する」：イベントの主語は発動したバースト
        // カードでこのスピリットではないため、手書きは selfMode:"source" を付ける（開発用の弾の
        // fieldEvent＋refresh target:"self" のうち、主語が別の個体のイベントはすべてこの形）
        if (outer.kind === "fieldEvent" && (outer as { event?: string }).event === "ownBurstActivated" &&
            act.type === "refresh" && (act as { target?: string }).target === "self") {
            entryEffect.selfMode = "source"
        }
        entryEffect.action = act
        return entryEffect
    }
    if (isLendSelfAllBp(action)) {
        // 手書きと同じ2エントリ（BS01-055 など）。aura 側は levels:null・lentOnly で、
        // 発生源のエントリは action を lendSelfThisTurn に置き換える。敷き詰めの文字は
        // 発生源側の先頭エントリが覆うので、後続エントリの spans は空
        const bp = (action as { content: { type: "bp"; amount: number }[] }).content[0]!
        const aura: Record<string, unknown> = { type: "bp", target: "ownAll", amount: bp.amount, lentOnly: true }
        if ((action as { filter?: unknown }).filter) aura.filter = (action as { filter?: unknown }).filter
        const entries: CompileResult["entries"] = outers.map((outer, idx) => ({
            effect: buildEntry(outer, { type: "lendSelfThisTurn" }) as CompileResult["entries"][number]["effect"],
            spans: idx === 0 ? [block.span] : [],
            rules: [rule.id, ...verbRules],
        }))
        entries.push({
            effect: { kind: "aura", levels: null, aura } as CompileResult["entries"][number]["effect"],
            spans: [],
            rules: [rule.id, ...verbRules, "lower.lendSelfThisTurn"],
        })
        return { entries }
    }
    return {
        entries: outers.map((outer, idx) => ({
            effect: buildEntry(outer, action) as CompileResult["entries"][number]["effect"],
            spans: idx === 0 ? [block.span] : [],
            rules: [rule.id, ...verbRules],
        })),
    }
}

// 「〜したとき、〜する」のブロック（単位G2）。見出し（Lv だけ・期間の見出し）と本文の頭の
// 言い回しの組から fieldEvent の外枠（phrases/event.ts の表）が決まる。残りの本文は1文だけで、
// 既存の verbs に読めるときエントリを作る。読めなければブロック全体を unparsed（部分的に
// 読めた結果を出さない）
function compileFieldEventBlock(
    block: Block,
    body: string,
    rule: FieldEventRule,
    fail: (reason: string) => CompileResult["unparsed"][number],
    whileCombinedVal: boolean | "left" | "right" = block.whileCombined,
): { entries: CompileResult["entries"] } | CompileResult["unparsed"][number] {
    const m = rule.prefix.exec(body)
    if (m === null) return fail("出来事の言い回しの規則の本文の照合に失敗した")
    const rest = body.slice(m[0].length)
    const periods = rest.match(/。/g)?.length ?? 0
    if (periods >= 2) return fail("出来事の本文が2文以上である（手書きが欄に折り込む形と sequence に割れるため未対応）")
    if (periods !== 1) return fail(`出来事の本文が1文でない（句点 ${periods} 個）`)
    const ctx = { block, nouns: [] }
    const verbResult = tryVerbs(rest, ctx)
    if (!("parsed" in verbResult)) return fail(`出来事の本文の動詞が読めない（${verbResult.reason}）`)
    const action = verbResult.parsed.value
    const entryEffect: Record<string, unknown> = { kind: "fieldEvent", ...rule.outer(m) }
    if (rule.takesLevels) entryEffect.levels = block.levels
    if (whileCombinedVal) entryEffect.whileCombined = whileCombinedVal
    // 「〜できる」は手書きの optional:true（付かないとき手書きは optional:false を書くが、
    // normalize の optional-falsy で省略に等しいためどちらも書かなくて同じになる）
    entryEffect.optional = /(?:することが)?できる。$/.test(rest)
    // 出来事の主語が別の個体のとき、action の target:"self" は発生源を指す（手書きの selfMode:"source"）
    if (rule.selfModeFromAction && (action as { target?: string }).target === "self") entryEffect.selfMode = "source"
    entryEffect.action = action
    applyNormalizeToNestedAction(entryEffect.action)
    return {
        entries: [
            { effect: entryEffect as CompileResult["entries"][number]["effect"], spans: [block.span], rules: [rule.id, verbResult.parsed.rule] },
        ],
    }
}

// 【バースト：条件】のブロック（単位G1）。見出しの条件の文言から外枠（kinds の BURST_RULES）を
// 決め、本文は「その後コストを支払うことで、このカードのフラッシュ/メイン効果を発揮する。」の
// 定型（→手書きの thenPay 欄）を除いた残りが1文で verbs に読めるときだけエントリを作る。
// 2文以上の本文は、手書きが「その後」を thenDrawFixed・returnSelfToHandAfter などの欄に折り込む
// 形と sequence に割れるため1通りに決まらず、ブロック全体を unparsed にする
const THEN_PAY_RE = /その後コストを支払うことで、このカードの(フラッシュ|メイン)効果を発揮する。$/

function compileBurstBlock(
    block: Block,
    body: string,
    fail: (reason: string) => CompileResult["unparsed"][number],
    burstCond: string = block.burst!,
    isSBurst = false,
): { entries: CompileResult["entries"] } | CompileResult["unparsed"][number] {
    const rule = burstRuleFor(burstCond)
    if (!rule) return fail(`【${isSBurst ? "S" : ""}バースト：${burstCond}】の条件の文言が1通りに決まらない（kinds の規則なし）`)
    let bodyText = body
    let thenPay: "main" | "flash" | null = null
    const pay = THEN_PAY_RE.exec(bodyText)
    if (pay) {
        thenPay = pay[1] === "フラッシュ" ? "flash" : "main"
        bodyText = bodyText.slice(0, pay.index).replace(/\n+$/, "")
    }
    if (bodyText === "") return fail("バーストの本文が thenPay の定型だけである")
    const periods = bodyText.match(/。/g)?.length ?? 0
    if (periods >= 2) return fail("バーストの本文が2文以上である（手書きが欄に折り込む形と sequence に割れるため未対応）")
    if (periods !== 1) return fail(`バーストの本文が1文でない（句点 ${periods} 個）`)
    const ctx = { block, nouns: [] }
    let action: EffectAction
    let verbRule: string
    let condition: unknown = null
    if (bodyText === "このスピリットカードをコストを支払わずに召喚する。") {
        action = { type: "summon", from: "burst" }
        verbRule = "burst.summonSelf"
    } else {
        const verbResult = tryVerbs(bodyText, ctx)
        if (!("parsed" in verbResult)) return fail(`バーストの本文の動詞が読めない（${verbResult.reason}）`)
        const prefix = readPrefix(bodyText, ctx)
        condition = prefix?.condition ?? null
        action = verbResult.parsed.value
        verbRule = verbResult.parsed.rule
    }
    const entryEffect: Record<string, unknown> = { ...rule.outer }
    if (isSBurst) entryEffect.sBurst = true
    if (condition !== null) entryEffect.condition = condition
    entryEffect.action = action
    if (thenPay !== null) entryEffect.thenPay = thenPay
    return {
        entries: [
            {
                effect: entryEffect as CompileResult["entries"][number]["effect"],
                spans: [block.span],
                rules: [rule.id, verbRule],
            },
        ],
    }
}

// normalize の規則は効果の先頭の action しか見ないため、sequence・pay・if の中の action には
// 届かない。手書きは入れ子の中も既定値を省略した形で書くため、複数の節から組み立てた
// action の各段に、登録済みの規則（normalize.ts。変更は単位E の担当外）を再利用して
// 当てはめる。規則をここで増やしすぎないため、apply の再利用だけにする
function applyNormalizeToNestedAction(action: unknown): void {
    if (action === null || typeof action !== "object") return
    const a = action as Record<string, unknown>
    for (const r of NORMALIZE_RULES) r.apply({ action: a })
    for (const key of ["actions", "content", "cost", "then", "else"]) {
        const v = a[key]
        if (Array.isArray(v)) for (const x of v) applyNormalizeToNestedAction(x)
        else applyNormalizeToNestedAction(v)
    }
}

// M2：2文以上の本文を節ごとに読み、接続に従って手書きと同じ形に組み立てる（単位E）。
// 1節でも読めなければブロック全体を unparsed（部分的に読めた結果を出さない）。
// 組み立て方の規則は、開発用の弾の手書きを接続ごとに数えて1通りに決まったものだけ
function compileMultiClauseBlock(
    effect: string,
    block: Block,
    rule: KindRule,
    body: string,
    bodySpan: Span,
    whileCombinedVal: boolean | "left" | "right" = block.whileCombined,
): { entries: CompileResult["entries"] } | CompileResult["unparsed"][number] {
    const text = effect.slice(block.span.start, block.span.end)
    const fail = (reason: string): CompileResult["unparsed"][number] => ({ span: block.span, text, reason })

    const split = splitClauses(body, bodySpan)
    if (split.unparsed.length > 0) return fail(split.unparsed[0]!.reason)
    if (split.clauses.length < 2) return fail("複数の文を節に切り分けられなかった")
    if (split.clauses[0]!.linkToPrev !== null) {
        return fail("ブロックの先頭の節に接続がある（前のブロックへの接続は未対応）")
    }
    for (let i = 1; i < split.clauses.length; i++) {
        // 接続の書かれていない文は、手書きが sequence（BS02-099）と別エントリ（BS11-077 など）に
        // 割れるため1通りに決まらない。ただし直後の「〜することで」の支払いになる節は除く
        if (split.clauses[i]!.linkToPrev === null && split.clauses[i + 1]?.linkToPrev !== "pay") {
            return fail("接続の書かれていない文が含まれる（前の文との関係が1通りに決まらない）")
        }
    }

    const ctx = { block, nouns: [] }
    const actions: EffectAction[] = []
    const verbRules: string[] = []
    for (let i = 0; i < split.clauses.length; i++) {
        const clause = split.clauses[i]!
        const r = tryVerbs(clause.text, ctx)
        if (!("parsed" in r)) return fail(`${i + 1}文目の動詞が読めない（${r.reason}）`)
        actions.push(r.parsed.value)
        verbRules.push(r.parsed.rule)
        if (isLendSelfAllBp(r.parsed.value)) {
            return fail("「このターンの間、自分のスピリットすべてをBP+Nする」は手書きが別エントリに分ける形で、複数の文の中では1通りに決まらない")
        }
    }

    // 条件は先頭の節から（M1 と同じ）。後続の節に条件が書かれている形は、その節の条件を
    // 表現する欄が1通りに決まらないため読めなかったことにする
    const prefix = readPrefix(split.clauses[0]!.text, ctx)
    const condition = prefix?.condition ?? null
    if (rule.outer.kind === "triggered" && condition !== null && typeof condition === "object" &&
        ("ownFamilyCountAtLeast" in condition || "ownColorSpiritsAtLeast" in condition || "ownColorTotalAtLeast" in condition)) {
        return fail("誘発の「〜がN体以上いるとき」は手書きが condition と action の if に割れている（開発用に体数の実例が無い）")
    }
    for (let i = 1; i < split.clauses.length; i++) {
        const p = readPrefix(split.clauses[i]!.text, ctx)
        if (p !== null && p.condition !== null) return fail(`${i + 1}文目に条件が書かれている形は未対応`)
    }

    // 「〜できる」はどれかの節にあれば optional:true（開発用の弾の手書きは、ことで15件・
    // その後（BS08-014・BS11-038）・そうしたとき（BS12-053）すべて optional:true の1通り）。
    // 書かれていないときは、pay を含むブロックは手書きが省略・false・true に割れるため
    // 読めなかったことにする（それ以外は BS10-019 の optional:false 1通り）
    const can = split.clauses.some((c) => /(?:することが)?できる。$/.test(c.text))
    const hasPay = split.clauses.some((c) => c.linkToPrev === "pay")

    // 接続ごとの組み立て。規則 id ごとの出典は下の LINK_SOURCES
    const seq: EffectAction[] = []
    const linkRules: string[] = []
    for (let i = 0; i < split.clauses.length; i++) {
        const link = i === 0 ? null : split.clauses[i]!.linkToPrev
        const action = actions[i]!
        if (link === null || link === "then") {
            seq.push(action)
            if (link === "then") linkRules.push("lower.link.then")
        } else if (link === "afterEffect") {
            seq.push({ type: "settleDerived" })
            seq.push(action)
            linkRules.push("lower.link.afterEffect")
        } else if (link === "pay") {
            const cost = seq.pop()
            if (cost === undefined) return fail("「〜することで」の支払いの前に節が無い")
            seq.push({ type: "pay", cost, then: action })
            linkRules.push("lower.link.pay")
        } else if (link === "ifResolved") {
            seq.push({ type: "if", cond: { last: {} }, then: action })
            linkRules.push("lower.link.ifResolved")
        } else {
            return fail("「さらに」「〜し、」の組み立て方は手書きが sequence・別エントリに割れるため1通りに決まらない")
        }
    }

    const outers = rule.outers ?? [rule.outer]
    if (condition !== null && outers.some((o) => o.condition !== undefined)) {
        return fail("見出しの条件と本文の条件の両方があり、合成の規則が未対応")
    }
    if (outers.some((o) => o.kind === "triggered") && !can && hasPay) {
        return fail("「〜することで」の効果文に「〜できる」が無いとき、手書きの optional が省略・false・true に割れる")
    }
    const compiledAction = seq.length === 1 ? seq[0]! : { type: "sequence", actions: seq }
    applyNormalizeToNestedAction(compiledAction)
    return {
        entries: outers.map((outer, idx) => {
            const entryEffect: Record<string, unknown> = { ...outer }
            if (rule.takesLevels) entryEffect.levels = block.levels
            if (whileCombinedVal) entryEffect.whileCombined = whileCombinedVal
            if (condition !== null) entryEffect.condition = condition
            if (outer.kind === "triggered") entryEffect.optional = can
            entryEffect.action = compiledAction
            return {
                effect: entryEffect as CompileResult["entries"][number]["effect"],
                spans: idx === 0 ? [block.span] : [],
                rules: [rule.id, ...verbRules, ...linkRules],
            }
        }),
    }
}

// 組み立ての規則の出典（開発用の弾の手書きの機械集計。rules.md の元）
export const LINK_SOURCES: Record<string, string> = {
    "lower.link.then":
        "開発用の弾の「その後」を含む複数文ブロックのうち節がすべて verbs に読めた手書きは sequence 1通り（BS14-100）。読めなかった残りは sequence・別エントリ・action の欄への折り込み（thenDrawFixed・returnSelfToHandAfter など）に割れる",
    "lower.link.afterEffect":
        "開発用の弾の「この効果発揮後」の手書きは、A と B の間に {\"type\":\"settleDerived\"} を挟んだ sequence 1通り（BS12-078・BS14-X01・BS15-004・BS15-083・BS15-X05・X013 の6件。CONJUNCTION 早見表 2026-11-17）",
    "lower.link.pay":
        "開発用の弾の「〜することで」の手書きは pay{cost,then} 1通り（BS04-057・BS15-007・BS15-022 など。COST_MODEL）",
    "lower.link.ifResolved":
        "開発用の弾の「そうしたとき」の手書きは if（cond に last）1通り（BS12-053 のみ）",
}

// 単独行の【封印時】/【封印中】ブロック（直後の1ブロックに soulCoreIn(own,life) 条件を掛ける）
function isStandaloneSealedBlock(effect: string, block: Block): boolean {
    return (
        effect.slice(block.body.start, block.body.end).trim() === "" &&
        block.levels === null &&
        block.timing === null &&
        block.heading === null &&
        block.burst === null &&
        !block.whileCombined &&
        block.keywords.length === 1 &&
        (block.keywords[0]!.name === "封印時" || block.keywords[0]!.name === "封印中")
    )
}

const SEALED_CONDITION = { soulCoreIn: { whose: "own", zone: "life" } }

// 【封印時】/【封印中】の条件を直後ブロックの全エントリに付ける。既存条件と衝突したら null
function applySealedCondition(entries: CompileResult["entries"], sealedSpan: Span): CompileResult["entries"] | null {
    const out: CompileResult["entries"] = []
    for (let i = 0; i < entries.length; i++) {
        const e = entries[i]!
        const eff = JSON.parse(JSON.stringify(e.effect)) as Record<string, unknown>
        if (eff.kind === "aura") {
            const aura = eff.aura as Record<string, unknown> | undefined
            if (!aura || aura.condition !== undefined) return null
            aura.condition = SEALED_CONDITION
        } else {
            if (eff.condition !== undefined) return null
            eff.condition = SEALED_CONDITION
        }
        out.push({
            effect: eff as CompileResult["entries"][number]["effect"],
            spans: i === 0 ? [sealedSpan, ...e.spans] : e.spans,
            rules: [...e.rules, "lower.whileSealed"],
        })
    }
    return out
}

// 1ブロックのコンパイル（【Sバースト】【右合体時/左合体時】もここで振り分ける）
function compileSingleBlock(
    effect: string,
    block: Block,
    prevBlock: Block | null,
    nextBlock: Block | null,
    cardType: string,
): { entries: CompileResult["entries"] } | CompileResult["unparsed"][number] {
    // 【Sバースト：条件】ブロック
    if (
        block.keywords.length === 1 &&
        block.keywords[0]!.name === "Sバースト" &&
        block.keywords[0]!.param !== null &&
        block.burst === null &&
        block.levels === null &&
        block.timing === null &&
        block.heading === null &&
        !block.whileCombined
    ) {
        const text = effect.slice(block.span.start, block.span.end)
        const fail = (reason: string): CompileResult["unparsed"][number] => ({ span: block.span, text, reason })
        const body = effect.slice(block.body.start, block.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
        if (body === "") return fail("Sバーストのブロックに本文が無い")
        return compileBurstBlock(block, body, fail, block.keywords[0]!.param, true)
    }

    // 【右合体時/右合体中】【左合体時/左合体中】ブロック（whileCombined:"right"|"left"）
    const sideKws = block.keywords.filter((k) => /^(?:右合体[時中]|左合体[時中])$/.test(k.name))
    if (sideKws.length === 1 && !block.whileCombined) {
        const side: "right" | "left" = sideKws[0]!.name.startsWith("右") ? "right" : "left"
        const restKws = block.keywords.filter((k) => k !== sideKws[0])
        const effective: Block = { ...block, whileCombined: true, keywords: restKws }
        if (restKws.length === 0) return compileVerbBlock(effect, effective, prevBlock, nextBlock, cardType, side)
        return compileKeywordBlock(effect, effective, side)
    }

    if (block.keywords.length === 0) {
        return compileVerbBlock(effect, block, prevBlock, nextBlock, cardType)
    }
    return compileKeywordBlock(effect, block)
}

const ACCEL_COLORS: Record<string, Color> = {
    赤: "red",
    紫: "purple",
    緑: "green",
    白: "white",
    黄: "yellow",
    青: "blue",
}

const ACCEL_TAIL_RE = /\n?この効果発揮後、このカードはオープンして手元に置く。$/

function parseAccelCost(param: string, colors: readonly Color[] | undefined): { pay: number; reduction: Color[] } | string {
    const m = /^コスト(\d+)\(([^)]+)\)$/.exec(param)
    if (!m) return `【アクセル】のコスト指定「${param}」が読めない`
    const pay = Number(m[1])
    const inner = m[2]!
    if (/^\d+$/.test(inner)) {
        const n = Number(inner)
        if (n === 0) return { pay, reduction: [] }
        if (!colors || colors.length !== 1) return "【アクセル】の軽減色が省略されているがカード色が1色に決まらない"
        return { pay, reduction: Array.from({ length: n }, () => colors[0]!) }
    }
    if (/^(?:(?:赤|紫|緑|白|黄|青)\d+)+$/.test(inner)) {
        const reduction: Color[] = []
        for (const cm of inner.matchAll(/(赤|紫|緑|白|黄|青)(\d+)/g)) {
            const col = ACCEL_COLORS[cm[1]!]!
            const n = Number(cm[2])
            for (let k = 0; k < n; k++) reduction.push(col)
        }
        return { pay, reduction }
    }
    return `【アクセル】の軽減指定「${inner}」が読めない`
}

function isEmptyTimingOnlyBlock(effect: string, b: Block): boolean {
    return (
        (b.timing === "flash" || b.timing === "main") &&
        b.levels === null &&
        b.heading === null &&
        b.keywords.length === 0 &&
        !b.whileCombined &&
        b.burst === null &&
        effect.slice(b.body.start, b.body.end).trim() === ""
    )
}

function isEmptyAccelKeywordBlock(effect: string, b: Block, allowTiming: boolean): boolean {
    return (
        (allowTiming ? b.timing === "flash" || b.timing === "main" : b.timing === null) &&
        b.levels === null &&
        b.heading === null &&
        !b.whileCombined &&
        b.burst === null &&
        b.keywords.length === 1 &&
        b.keywords[0]!.name === "アクセル" &&
        b.keywords[0]!.param !== null &&
        effect.slice(b.body.start, b.body.end).trim() === ""
    )
}

// 【アクセル】の見出し群（フラッシュ：\n【アクセル：…】\n(注釈)\n本文 または メイン【アクセル：…】\n(注釈)\n本文）をまとめてコンパイルする
function tryCompileAccel(
    card: CardInput,
    blocks: Block[],
    i: number,
): { consumed: number; entries: CompileResult["entries"] } | { consumed: number; unparsed: CompileResult["unparsed"] } | null {
    let timing: "flash" | "main"
    let param: string
    let bodyBlock: Block
    let headerBlocks: Block[]
    let consumed: number

    if (
        i + 2 < blocks.length &&
        isEmptyTimingOnlyBlock(card.effect, blocks[i]!) &&
        isEmptyAccelKeywordBlock(card.effect, blocks[i + 1]!, false) &&
        blocks[i + 2]!.header === null
    ) {
        timing = blocks[i]!.timing!
        param = blocks[i + 1]!.keywords[0]!.param!
        bodyBlock = blocks[i + 2]!
        headerBlocks = [blocks[i]!, blocks[i + 1]!]
        consumed = 3
    } else if (
        i + 1 < blocks.length &&
        isEmptyAccelKeywordBlock(card.effect, blocks[i]!, true) &&
        blocks[i + 1]!.header === null
    ) {
        timing = blocks[i]!.timing!
        param = blocks[i]!.keywords[0]!.param!
        bodyBlock = blocks[i + 1]!
        headerBlocks = [blocks[i]!]
        consumed = 2
    } else {
        return null
    }

    const failAll = (headerReason: string, bodyReason: string) => ({
        consumed,
        unparsed: [
            ...headerBlocks.map((hb) => ({ span: hb.span, text: card.effect.slice(hb.span.start, hb.span.end), reason: headerReason })),
            { span: bodyBlock.span, text: card.effect.slice(bodyBlock.span.start, bodyBlock.span.end), reason: bodyReason },
        ],
    })

    if (card.type !== "spirit") return failAll("【アクセル】はスピリット以外は未対応", "【アクセル】はスピリット以外は未対応")

    const costParsed = parseAccelCost(param, card.colors)
    if (typeof costParsed === "string") return failAll(costParsed, "【アクセル】のコストが読めないため保留")

    const rawBody = card.effect.slice(bodyBlock.body.start, bodyBlock.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    if (!ACCEL_TAIL_RE.test(rawBody)) {
        return failAll("【アクセル】の本文が手元送り定型で終わらないため保留", "【アクセル】の本文が「この効果発揮後、このカードはオープンして手元に置く。」で終わらない")
    }
    const mainBody = rawBody.replace(ACCEL_TAIL_RE, "").trim()
    if (mainBody === "") return failAll("【アクセル】の本文が空", "【アクセル】の本文が空")

    const sentences = mainBody.match(/。/g)?.length ?? 0
    if (sentences !== 1 || mainBody.includes("\n")) {
        return failAll("【アクセル】の本文が2文以上（未対応）", "【アクセル】の本文が2文以上（未対応）")
    }

    const v = tryVerbs(mainBody, { block: bodyBlock, nouns: [] })
    if (!("parsed" in v)) {
        return failAll("【アクセル】の本文が読めないため保留", `【アクセル】本文の動詞が読めない（${v.reason}）`)
    }

    const costObj = costParsed.reduction.length > 0 ? { pay: costParsed.pay, reduction: costParsed.reduction } : { pay: costParsed.pay }
    const action: EffectAction = {
        type: "sequence",
        actions: [v.parsed.value, { type: "settleDerived" }, { type: "redirectUsedMagic", to: "tegamoto" }],
    }
    const effectObj = {
        kind: "handActivated",
        timing,
        cost: costObj,
        asSpiritEffect: true,
        action,
    }
    return {
        consumed,
        entries: [
            {
                effect: effectObj as CompileResult["entries"][number]["effect"],
                spans: [...headerBlocks.map((hb) => hb.span), bodyBlock.span],
                rules: ["lower.accel", v.parsed.rule],
            },
        ],
    }
}

export const compileCard: CompileCard = (card) => {
    const { blocks, unparsed, ignored } = splitBlocks(card.effect)
    const entries: CompileResult["entries"] = []
    for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i]!
        // 【アクセル】の見出し群＋本文をまとめてコンパイルする
        const accel = tryCompileAccel(card, blocks, i)
        if (accel !== null) {
            if ("entries" in accel) entries.push(...accel.entries)
            else unparsed.push(...accel.unparsed)
            i += accel.consumed - 1
            continue
        }
        // 単独行の【封印時】/【封印中】は直後のブロックに条件を付けてまとめてコンパイルする
        if (isStandaloneSealedBlock(card.effect, block) && i + 1 < blocks.length) {
            const next = blocks[i + 1]!
            const compiled = compileSingleBlock(card.effect, next, block, blocks[i + 2] ?? null, card.type)
            if ("entries" in compiled) {
                const sealed = applySealedCondition(compiled.entries, block.span)
                if (sealed !== null) {
                    entries.push(...sealed)
                    i++
                    continue
                }
                unparsed.push({
                    span: block.span,
                    text: card.effect.slice(block.span.start, block.span.end),
                    reason: "【封印時】/【封印中】の直後のブロックに別の条件があり合成が未対応",
                })
                unparsed.push({
                    span: next.span,
                    text: card.effect.slice(next.span.start, next.span.end),
                    reason: "【封印時】/【封印中】の条件とブロック内の条件の合成が未対応",
                })
                i++
                continue
            }
            unparsed.push({
                span: block.span,
                text: card.effect.slice(block.span.start, block.span.end),
                reason: "【封印時】/【封印中】の直後のブロックが読めないため保留",
            })
            unparsed.push(compiled)
            i++
            continue
        }
        const compiled = compileSingleBlock(card.effect, block, blocks[i - 1] ?? null, blocks[i + 1] ?? null, card.type)
        if ("entries" in compiled) entries.push(...compiled.entries)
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
