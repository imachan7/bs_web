// 確定規則（docs/design/CONFIRMED_RULES.md）の行末の印 <!-- 印 ... --> を読み、処理順の表（*_PLAN_*.md）と突き合わせる。
//   npx tsx scripts/rules-check.ts for  表.md…   … 表の行に当てはまる規則を抜き出す（委譲プロンプトに貼る）
//   npx tsx scripts/rules-check.ts lint 表.md…   … 表の行が規則の ng に当たれば候補として出す。印の無い規則があっても落ちる
// 印の書式：節を「 ; 」で区切ると「または」。節の中の text=正規表現（表の行の効果文）と type=カードの種類は「かつ」。
// not=正規表現 は効果文がそれに当たる行を外す（マジックのカードのバースト行など）。always は毎回貼る、none は貼らない。ng=正規表現 は、規則が当てはまる行の「読み」「テスト」欄にあれば食い違いの候補。
// 機械で引けるのは言葉と種類まで（文脈の食い違いは見落とす）。ng は候補で、人が読んで決める
import * as fs from "node:fs"
import * as path from "node:path"

type Clause = { text?: RegExp; type?: string }
type Rule = { line: number; body: string; always: boolean; none: boolean; clauses: Clause[]; ng: RegExp | undefined; not: RegExp | undefined }
type Row = { plan: string; card: string; type: string; id: string; clause: string; read: string; test: string }

const RULES = path.join(__dirname, "../docs/design/CONFIRMED_RULES.md")
const PATTERNS = path.join(__dirname, "../docs/design/PATTERNS.md")
// 人が読んで正しいと決めた候補。鍵は「カード-行 規則の先頭10文字」、値は理由
const OK = path.join(__dirname, "../docs/design/rules-check-ok.json")
const TYPE: Record<string, string> = { スピリット: "spirit", マジック: "magic", アルティメット: "ultimate", ブレイヴ: "brave", ネクサス: "nexus" }
// 処理順の表の行頭の節ID。001-1（裸）・X01-1・CP01-1・XX01-1・10thX01-1（弾の頭つき）・SD31-001-1（カード番号まで書いた形）を受ける。
// unit-packet.ts と同じものを使う（片方だけ直ると、表にある行を片方の道具が落とす食い違いになるため）
export const PLAN_ROW_ID = /^\| *((?:[A-Z]*\d+-)?[0-9X]+-\d+|[A-Z]+\d+-\d+[A-Z]?-\d+|[A-Z]+\d+-\d+|10thX+\d+-\d+) *\|/

function loadRules(file: string = RULES): { rules: Rule[]; untagged: number[] } {
    const rules: Rule[] = []
    const untagged: number[] = []
    const lines = fs.readFileSync(file, "utf8").split("\n")
    for (let i = 0; i < lines.length; i++) {
        const l = lines[i]!
        if (l.startsWith("## 食い違い")) break
        if (!l.startsWith("- ")) continue
        const m = l.match(/^- (.*?)\s*<!-- 印 (.*?) -->\s*$/)
        if (!m) {
            untagged.push(i + 1)
            continue
        }
        let tag = m[2]!
        let ng: RegExp | undefined
        let not: RegExp | undefined
        const notM = tag.match(/ not=(\S+)/)
        if (notM) {
            not = new RegExp(notM[1]!)
            tag = tag.replace(notM[0], "")
        }
        const ngAt = tag.indexOf(" ng=")
        if (ngAt >= 0) {
            ng = new RegExp(tag.slice(ngAt + 4))
            tag = tag.slice(0, ngAt)
        } else if (tag.startsWith("ng=")) {
            ng = new RegExp(tag.slice(3))
            tag = ""
        }
        const clauses = tag
            .split(" ; ")
            .filter((c) => c !== "always" && c !== "none" && c.trim() !== "")
            .map((c) => {
                const out: Clause = {}
                for (const tok of c.split(/ (?=(?:text|type)=)/)) {
                    if (tok.startsWith("text=")) out.text = new RegExp(tok.slice(5))
                    else if (tok.startsWith("type=")) out.type = tok.slice(5)
                }
                return out
            })
        rules.push({ line: i + 1, body: m[1]!, always: tag === "always", none: tag === "none", clauses, ng, not })
    }
    return { rules, untagged }
}

function loadRows(plan: string): Row[] {
    const rows: Row[] = []
    let card = "?"
    let type = "?"
    for (const l of fs.readFileSync(plan, "utf8").split("\n")) {
        const h = l.match(/^## (\S+) .*（([^／）]+)／/)
        if (h) {
            card = h[1]!
            type = TYPE[h[2]!] ?? h[2]!
            continue
        }
        const r = l.match(PLAN_ROW_ID)
        if (!r) continue
        const cols = l.split("|").map((c) => c.trim())
        const read = cols[2] ?? ""
        const end = read.indexOf("」：")
        rows.push({ plan: path.basename(plan), card, type, id: r[1]!, clause: end > 0 ? read.slice(0, end + 1) : read, read, test: cols[cols.length - 2] ?? "" })
    }
    return rows
}

const hits = (rule: Rule, row: Row): boolean =>
    !(rule.not?.test(row.clause) ?? false) &&
    rule.clauses.some((c) => (c.type === undefined || c.type === row.type) && (c.text === undefined || c.text.test(row.clause)))

// 表の形でない文（ユーザーへの質問・issue の論点）から規則を引く。種類（type=）は文から決められないので、text= のある節だけで見る
export function rulesForText(text: string): string[] {
    return loadRules().rules
        .filter((r) => !r.always && !r.none && !(r.not?.test(text) ?? false) && r.clauses.some((c) => c.text?.test(text) ?? false))
        .map((r) => `確定規則 ${r.line}行目：${r.body}`)
}

function main(): void {
    const [mode, ...plans] = process.argv.slice(2)
    if (mode === "text") {
        const text = plans.length > 0 && plans[0] !== "-" ? plans.join(" ") : fs.readFileSync(0, "utf8")
        for (const l of rulesForText(text)) console.log(`- ${l}`)
        return
    }
    if ((mode !== "for" && mode !== "lint") || plans.length === 0) {
        console.error("使い方: npx tsx scripts/rules-check.ts for|lint 表.md… ／ text 文（- なら標準入力）")
        process.exit(2)
    }
    const { rules, untagged } = loadRules()
    const rows = plans.flatMap(loadRows)
    if (mode === "for") {
        console.log("## 毎回守る規則（確定規則）")
        for (const r of rules.filter((r) => r.always)) console.log(`- ${r.body}`)
        console.log("\n## この表の行に当てはまる規則（確定規則。〔〕は当てはまる行）")
        for (const r of rules) {
            if (r.always || r.none) continue
            const ids = rows.filter((row) => hits(r, row)).map((row) => `${row.card.replace(/-\d+$|-X\d+$/, "")}-${row.id}`)
            if (ids.length > 0) console.log(`- 〔${ids.length > 6 ? ids.slice(0, 6).join("・") + ` ほか${ids.length - 6}行` : ids.join("・")}〕${r.body}`)
        }
        console.log("\n## 文のパターンと書き方（PATTERNS.md）")
        for (const r of loadRules(PATTERNS).rules) if (rows.some((row) => hits(r, row))) console.log(`- ${r.body}`)
        return
    }
    const ok = JSON.parse(fs.readFileSync(OK, "utf8")) as Record<string, string>
    let bad = 0
    for (const n of untagged) {
        console.log(`❌ 確定規則 ${n}行目に印が無い（<!-- 印 text=… --> か always／none を付ける）`)
        bad++
    }
    for (const r of rules) {
        if (!r.ng) continue
        for (const row of rows) {
            if (!(r.always || hits(r, row))) continue
            const m = (row.read + " ／テスト: " + row.test).match(r.ng)
            if (!m) continue
            if (ok[`${row.card.replace(/-(\d+|X\d+)$/, "")}-${row.id} ${r.body.slice(0, 10)}`] !== undefined) continue
            const at = (row.read + " ／テスト: " + row.test).indexOf(m[0])
            const ctx = (row.read + " ／テスト: " + row.test).slice(Math.max(0, at - 40), at + m[0].length + 20)
            console.log(`⚠️ ${row.plan} ${row.id}（${row.card}）← 確定規則 ${r.line}行目「${r.body.slice(0, 40)}…」\n   …${ctx}…`)
            bad++
        }
    }
    // 確認ページの回答：ng のまま・メモ付きの ok で、表か確定規則へ移したしるし（reflected）が無いものは残りの仕事
    for (const plan of new Set(plans.map((p) => path.basename(p).split("_")[0]!))) {
        const file = path.join(__dirname, "../docs/design/answers", `${plan}.json`)
        if (!fs.existsSync(file)) continue
        const ans = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, { verdict: string; note?: string; reflected?: true }>
        for (const [id, a] of Object.entries(ans)) {
            if (a.reflected) continue
            if (a.verdict !== "ok") console.log(`❌ ${plan}-${id} の回答が ng のまま（表を直して回答を消すか、reflected を付ける）：${(a.note ?? "").slice(0, 60)}`)
            else if ((a.note ?? "").trim() !== "") console.log(`❌ ${plan}-${id} のメモが表・確定規則に移っていない（移したら reflected: true）：${a.note!.slice(0, 60)}`)
            else continue
            bad++
        }
    }
    console.log(bad === 0 ? "食い違いの候補なし" : `候補 ${bad} 件（人が読んで決める）`)
    process.exit(bad === 0 ? 0 : 1)
}

if (require.main === module) main()
