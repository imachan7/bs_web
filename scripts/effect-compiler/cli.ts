// 効果文コンパイラの入口（docs/design/EFFECT_COMPILER.md §1・§5.1・§5.5）
//
//   npx tsx scripts/effect-compiler/cli.ts audit [--dev|--check-set] [--check] [--update]
//   npx tsx scripts/effect-compiler/cli.ts draft <cardId>
//
// audit は全カード（--dev は開発用の弾だけ、--check-set は確認用だけ）を compileCard して
// 手書きの effects と突き合わせ、§5.1 の2つの数字（正しさ・読めた割合）と食い違いの一覧・
// 敷き詰めの崩れ件数を出す。--update は一致したカードの一覧を data/compile-baseline.json に
// 書き、--check はその一覧のカードが一致でなくなったら終了コード1で落ちる（§5.5）
import * as fs from "node:fs"
import * as path from "node:path"
import { loadCardsBySet } from "../../data/loadCards"
import type { CardData } from "../../server/src/type"
import { DEV_SETS } from "./types"
import { checkPacking, compileCard } from "./lower"
import { compareCard, braveConditionMatches } from "./compare"
import { parseBraveConditionLine } from "./blocks"
import type { BraveCondition } from "../../server/src/type"

// card-notes で意図的に実装していないカードは、手書きが空なので突き合わせから外す
const UNIMPLEMENTED = new Set(Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/card-notes.json"), "utf-8")).notes as Record<string, { status?: string }>)
    .filter(([, n]) => n.status === "unimplemented").map(([id]) => id))

const BASELINE_PATH = path.resolve(__dirname, "../../data/compile-baseline.json")

type CardAudit = {
    cardId: string
    set: string // loadCardsBySet の鍵（ファイル名）。開発用/確認用の分類に使う（§5.7）
    entryCount: number
    matchedCount: number
    // 合体条件の行の照合（単位K）。対象の2形で手書きの braveCondition と一致・不一致した行の数と、
    // 対象の形でない行の数（効果ではないため unparsed のまま）
    braveMatched: number
    braveUnmatched: number
    braveOtherForm: number
    // コンパイラの出したエントリがすべて手書きと対になり、食い違いが無いカード
    consistent: boolean
    // 全エントリが一致し「読めなかった所」も無いカード（§5.1 の読めた割合の分子）
    fullyRead: boolean
    packingProblem: string | null
    mismatches: { side: "compiler" | "handwritten"; json: string }[]
}

function auditCard(card: CardData, set: string): CardAudit {
    const result = compileCard({ cardId: card.cardId, type: card.type, effect: card.effect, colors: card.colors })
    const packingProblem = checkPacking(card.effect, result)
    // 合体条件の行は効果ではないため CompileResult の外で braveCondition 欄と照合する。
    // 一致した行は「読めた」扱いに数え、それ以外は読めなかった所のまま（§5.1 の数え方）
    let braveMatched = 0
    let braveUnmatched = 0
    let braveOtherForm = 0
    for (const line of card.effect.split("\n")) {
        if (!/^合体条件[：:]/.test(line.trim())) continue
        const parsed: BraveCondition | null = parseBraveConditionLine(line)
        if (parsed === null) braveOtherForm++
        else if (braveConditionMatches(parsed, card.braveCondition)) braveMatched++
        else braveUnmatched++
    }
    const unparsedOther = result.unparsed.filter((u) => !(parseBraveConditionLine(u.text) !== null && braveConditionMatches(parseBraveConditionLine(u.text)!, card.braveCondition))).length
    const cmp = compareCard(result.entries, result.unparsed.length, card.effects ?? [])
    const mismatches: CardAudit["mismatches"] = []
    for (const c of cmp.compilerOnly) mismatches.push({ side: "compiler", json: JSON.stringify(c.effect) })
    if (cmp.handwrittenOnlyClass === "mismatch") {
        for (const h of cmp.handwrittenOnly) mismatches.push({ side: "handwritten", json: JSON.stringify(h) })
    }
    return {
        cardId: card.cardId,
        set,
        entryCount: result.entries.length,
        matchedCount: cmp.matched.length,
        consistent: packingProblem === null && cmp.compilerOnly.length === 0 && cmp.handwrittenOnlyClass !== "mismatch",
        fullyRead:
            packingProblem === null &&
            unparsedOther === 0 &&
            cmp.compilerOnly.length === 0 &&
            cmp.handwrittenOnlyClass !== "mismatch",
        packingProblem,
        mismatches,
        braveMatched,
        braveUnmatched,
        braveOtherForm,
    }
}

function reportGroup(label: string, audits: CardAudit[]): void {
    const cards = audits.length
    const entries = audits.reduce((n, a) => n + a.entryCount, 0)
    const matched = audits.reduce((n, a) => n + a.matchedCount, 0)
    const fullyRead = audits.filter((a) => a.fullyRead).length
    const packingBroken = audits.filter((a) => a.packingProblem !== null).length
    const pct = (n: number, d: number) => (d === 0 ? "-" : `${((100 * n) / d).toFixed(2)}%`)
    console.log(
        `${label}: 効果文あり ${cards}枚 / コンパイラの出力 ${entries}件 / 正しさ ${pct(matched, entries)}（一致 ${matched}件） / 読めた割合 ${pct(fullyRead, cards)}（${fullyRead}枚） / 敷き詰めの崩れ ${packingBroken}件`,
    )
}

function runAudit(audits: CardAudit[], update: boolean, check: boolean): number {
    reportGroup("開発用", audits.filter((a) => DEV_SETS.test(a.set)))
    reportGroup("確認用", audits.filter((a) => !DEV_SETS.test(a.set)))
    reportGroup("全体", audits)

    // 合体条件の一致・不一致（単位K。効果のエントリとは別に1行で出す）
    const braveOk = audits.reduce((n, a) => n + a.braveMatched, 0)
    const braveNg = audits.reduce((n, a) => n + a.braveUnmatched, 0)
    const braveOther = audits.reduce((n, a) => n + a.braveOtherForm, 0)
    console.log(
        `\n合体条件: 読めた形（コストN以上・系統A/系統B）の行 ${braveOk + braveNg}行中 ${braveOk}行が手書きの braveCondition と一致（不一致 ${braveNg}行。対象の形でない行 ${braveOther}行は unparsed のまま）`,
    )

    const mismatchList = audits.flatMap((a) => a.mismatches.map((m) => ({ cardId: a.cardId, ...m })))
    console.log(`\n食い違い: ${mismatchList.length}件（上位30件）`)
    for (const m of mismatchList.slice(0, 30)) {
        console.log(`  ${m.cardId} [${m.side === "compiler" ? "コンパイラ" : "手書き"}] ${m.json}`)
    }

    if (update) {
        // triage（§5.1 の3分類）は --update でも保持する。今回一致したカードの仕分けは消す
        const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf-8")) as { triage?: Record<string, unknown> }
        const matched = audits.filter((a) => a.consistent).map((a) => a.cardId).sort()
        const triage: Record<string, unknown> = {}
        for (const [cardId, entry] of Object.entries(baseline.triage ?? {})) {
            if (!matched.includes(cardId)) triage[cardId] = entry
        }
        fs.writeFileSync(BASELINE_PATH, JSON.stringify({ matched, triage }, null, 4) + "\n")
        console.log(`\n--update: 一致したカード ${matched.length}枚を ${path.relative(process.cwd(), BASELINE_PATH)} に書いた`)
    }
    if (check) {
        const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf-8")) as { matched: string[] }
        const byId = new Map(audits.map((a) => [a.cardId, a]))
        const lost = (baseline.matched ?? []).filter((id) => byId.has(id) && !byId.get(id)!.consistent)
        if (lost.length > 0) {
            console.log(`\n--check: 基準から一致でなくなったカード ${lost.length}枚`)
            for (const id of lost) console.log(`  ${id}`)
            return 1
        }
        console.log(`\n--check: 基準 ${baseline.matched.length}枚のうち今回の対象内はすべて一致（後戻りなし）`)
    }
    return 0
}

function runDraft(cardId: string): void {
    const card = [...loadCardsBySet().values()].flat().find((c) => c.cardId === cardId)
    if (!card) {
        console.error(`カード ${cardId} が見つからない`)
        process.exitCode = 1
        return
    }
    const result = compileCard({ cardId: card.cardId, type: card.type, effect: card.effect, colors: card.colors })
    const entries = result.entries.map((e, i) => ({ id: `${card.cardId}-e${i + 1}`, ...e.effect, spans: e.spans, rules: e.rules }))
    console.log(JSON.stringify({ cardId: result.cardId, entries, unparsed: result.unparsed, ignored: result.ignored }, null, 2))
}

function main(): void {
    const args = process.argv.slice(2)
    const command = args[0]
    if (command === "audit") {
        const flags = args.slice(1)
        const dev = flags.includes("--dev")
        const checkSet = flags.includes("--check-set")
        const update = flags.includes("--update")
        const check = flags.includes("--check")
        const audits: CardAudit[] = []
        for (const [set, list] of loadCardsBySet()) {
            if (dev && !DEV_SETS.test(set)) continue
            if (checkSet && DEV_SETS.test(set)) continue
            for (const c of list) if (c.effect.trim() !== "" && !UNIMPLEMENTED.has(c.cardId)) audits.push(auditCard(c, set))
        }
        process.exitCode = runAudit(audits, update, check)
    } else if (command === "draft") {
        const cardId = args[1]
        if (!cardId) {
            console.error("使い方: cli.ts draft <cardId>")
            process.exitCode = 1
            return
        }
        runDraft(cardId)
    } else {
        console.error("使い方: cli.ts audit [--dev|--check-set] [--check] [--update] / cli.ts draft <cardId>")
        process.exitCode = 1
    }
}

main()
