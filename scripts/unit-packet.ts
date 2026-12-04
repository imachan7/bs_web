// 実装単位1つぶんの資料を1枚に切り出す（実装役に弾全体の資料を読ませないため）。
//   npx tsx scripts/unit-packet.ts BS26 u01 > 資料.md
// 中身：単位表の行と部品の行 → カードごとに効果文・処理順の行・同じ文面の手本 → 当てはまる確定規則とパターン
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"

const [set, unit] = process.argv.slice(2)
if (set === undefined || unit === undefined) {
    console.error("使い方: npx tsx scripts/unit-packet.ts <弾> <単位>")
    process.exit(2)
}
const design = path.join(__dirname, "../docs/design")
const run = (script: string, ...args: string[]): string =>
    execFileSync("npx", ["tsx", path.join(__dirname, script), ...args], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] })

const units = fs.readFileSync(path.join(design, `${set}_UNITS.md`), "utf8").split("\n")
const row = units.find((l) => l.startsWith(`| ${unit} `))
if (row === undefined) throw new Error(`${unit} が ${set}_UNITS.md に無い`)
const cols = row.split("|")
const ids = [...cols[2]!.matchAll(/[A-Z]+[0-9]+-[A-Z]?[0-9]+/g)].map((m) => m[0])
const parts = [...cols[3]!.matchAll(/[FN][0-9]+/g)].map((m) => m[0])
const staging = JSON.parse(fs.readFileSync(path.join(__dirname, `../data/staging/${set}.json`), "utf8")) as { cardId: string; name: string; type: string; cost: number; effect?: string }[]
const groups = run("notation-groups.ts", set)
const section = (text: string, head: RegExp, id: string): string =>
    text.split(head).find((s) => s.startsWith(`${id} `))?.trimEnd() ?? ""
const plans = fs.readdirSync(design).filter((f) => f.startsWith(`${set}_PLAN_`)).map((f) => fs.readFileSync(path.join(design, f), "utf8")).join("\n")

console.log(`# ${set} ${unit} の資料\n\n${row}\n\n## この単位の部品`)
for (const l of units) if (parts.some((p) => l.startsWith(`| ${p} `))) console.log(l)
// 「既存で書ける」の表は節の番号で引く（この単位のカードの節が出てくる行だけ）
const keys = ids.map((id) => id.replace(/^[A-Z]+[0-9]+-(?=[0-9X])/, ""))
console.log("\n## 既存の器（単位表から、この単位の節が出てくる行）")
for (const l of units) if (l.startsWith("| ") && !/^\| ([FNu][0-9]|単位|部品|:)/.test(l) && keys.some((k) => new RegExp(`(^|[^0-9X])${k}-[0-9]`).test(l.split("|").at(-2) ?? ""))) console.log(l)

let rows = ""
for (const id of ids) {
    const card = staging.find((c) => c.cardId === id)
    const plan = section(plans, /^## /m, id)
    rows += `## ${plan}\n`
    console.log(`\n## ${id} ${card?.name}（${card?.type}・コスト${card?.cost}）\n${card?.effect ?? "効果なし"}\n\n### 処理順（確定済み）\n${plan.split("\n").filter((l) => /^\| *[0-9XCP]+/.test(l)).join("\n")}\n\n### 同じ文面の手本`)
    console.log(section(groups, /^### /m, id).split("\n").slice(1).filter((l) => !l.startsWith("## ")).map((l) => l.slice(0, 900)).join("\n"))
}
const tmp = path.join(os.tmpdir(), `packet-${set}-${unit}.md`)
fs.writeFileSync(tmp, rows)
const rules = run("rules-check.ts", "for", tmp)
fs.unlinkSync(tmp)
console.log(`\n${rules}`)

const known = new Set([...loadAllCards().map((c) => c.cardId), ...staging.map((c) => c.cardId)])
for (const m of fs.readFileSync(path.join(design, "PATTERNS.md"), "utf8").matchAll(/`([A-Z]+[0-9]+-[A-Z]?[0-9]+)`/g)) if (!known.has(m[1]!)) throw new Error(`PATTERNS.md の手本 ${m[1]} が無い`)
