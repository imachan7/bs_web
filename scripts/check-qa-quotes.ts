// 計画の表の Q&A の引用（Q1234「…」）が、公式の写し（docs/design/*_QA.md）の答えと同じ文かを照らす。
// 使い方: npx tsx scripts/check-qa-quotes.ts [--fix] docs/design/BS41_PLAN_red.md ...
// 言い換えた引用は、答えの「はい／いいえ」や中身が変わっていても気づけない（2026-12-23：段2 の表で32件。答えが逆・別の番号と入れ替わりもあった）。
// --fix は、答えの1文目に差し替える。差し替えた行は、結論が答えと合うかを人が見直すこと
import * as fs from "node:fs"
import * as path from "node:path"

const DIR = path.resolve(__dirname, "../docs/design")
const answers = new Map<string, string>()
for (const f of fs.readdirSync(DIR)) {
    if (!f.endsWith("_QA.md")) continue
    let q: string | null = null
    let inQuestion = false
    for (const line of fs.readFileSync(path.join(DIR, f), "utf-8").split("\n")) {
        const m = /^Q(\d+)[.．](.*)$/.exec(line)
        if (m) {
            q = m[1]!
            inQuestion = m[2]!.trim() === "" // 質問が次の行から始まる写し方もある
        } else if (inQuestion) inQuestion = !/[？?]( *\d{4}\.\d+\.\d+ 更新)?$/.test(line.trim())
        else if (line.startsWith("#")) q = null
        else if (q !== null && line.trim() !== "") answers.set(q, (answers.get(q) ?? "") + line.trim())
    }
}
const fix = process.argv.includes("--fix")
let bad = 0
let unknown = 0
let total = 0
for (const file of process.argv.slice(2).filter((a) => a !== "--fix")) {
    const src = fs.readFileSync(file, "utf-8")
    // 引用の中に「」が入れ子になるので、対応する閉じ括弧まで読む
    let out = ""
    let at = 0
    for (const m of src.matchAll(/Q(\d+)「/g)) {
        const start = m.index + m[0].length
        if (start < at) continue
        let depth = 1
        let end = start
        while (end < src.length && depth > 0 && src[end] !== "\n") {
            if (src[end] === "「") depth++
            else if (src[end] === "」") depth--
            end++
        }
        if (depth > 0) end++ // 閉じ忘れ：行末まで
        const quote = src.slice(start, end - 1)
        const answer = answers.get(m[1]!)
        total++
        const ok = answer !== undefined && quote.split(/…|（中略）/).every((part) => answer.includes(part.trim()))
        if (ok) continue
        if (answer === undefined) {
            unknown++
            continue
        }
        bad++
        const line = src.slice(0, m.index).split("\n").length
        console.log(`${path.basename(file)}:${String(line)} Q${m[1]!}\n    引用：${quote}\n    原文：${answer}`)
        if (fix && depth === 0) {
            out += src.slice(at, start) + (/^[^。]*。/.exec(answer)?.[0] ?? answer) + "」"
            at = end
        }
    }
    if (fix) fs.writeFileSync(file, out + src.slice(at))
}
if (unknown > 0) console.log(`写しに無い番号の引用 ${String(unknown)}件（ほかの文書の番号。原文を確かめるのは人）`)
console.log(bad === 0 ? `✅ 引用${String(total)}件はすべて原文どおり` : `❌ 原文と違う引用 ${String(bad)}/${String(total)}件`)
process.exit(bad === 0 ? 0 : 1)
