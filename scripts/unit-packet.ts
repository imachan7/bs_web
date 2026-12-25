// 実装単位1つぶんの資料を1枚に切り出す（実装役に弾全体の資料を読ませないため）。
//   npx tsx scripts/unit-packet.ts BS26 u01 > 資料.md
// 中身：単位表の行と部品の行 → カードごとに効果文・処理順の行・同じ文面の手本 → 当てはまる確定規則とパターン
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"
import { PLAN_ROW_ID } from "./rules-check"

const [set, unit] = process.argv.slice(2)
if (set === undefined || unit === undefined) {
    console.error("使い方: npx tsx scripts/unit-packet.ts <弾> <単位>")
    process.exit(2)
}
const design = path.join(__dirname, "../docs/design")
const run = (script: string, ...args: string[]): string =>
    execFileSync("npx", ["tsx", path.join(__dirname, script), ...args], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] })

// BSC15〜BSC19 は単位表が1枚（BSC_UNITS.md）で、単位名に弾の接頭辞が付く（例 BSC16-u01）
const unitsFile = fs.existsSync(path.join(design, `${set}_UNITS.md`)) ? `${set}_UNITS.md` : "BSC_UNITS.md"
const sharedBsc = unitsFile === "BSC_UNITS.md"
const units = fs.readFileSync(path.join(design, unitsFile), "utf8").split("\n")
const row = units.find((l) => l.startsWith(`| ${unit} `) || l.startsWith(`| ${set}-${unit} `))
if (row === undefined) throw new Error(`${unit} が ${unitsFile} に無い`)
const cols = row.split("|")
// 単位表の列の並びは表ごとに違う（BSC20_24 は表名・カード・枚数・依存）ので、行全体から拾う
const ids = [...row.matchAll(/(?<![A-Z0-9])(?![FN][0-9])[A-Z]+[0-9]+-(?:10th)?[A-Z]*[0-9]+[A-Z]?/g)].map((m) => m[0])
const parts = [...cols.slice(2).join("|").replace(/(?<![A-Z0-9])(?![FN][0-9])[A-Z]+[0-9]+-(?:10th)?[A-Z]*[0-9]+[A-Z]?/g, "").matchAll(/\b[FN][0-9]+(?:-[0-9]+)?\b/g)].map((m) => m[0])
type StagingCard = { cardId: string; name: string; type: string; cost: number; effect?: string }
const readStaging = (s: string): StagingCard[] =>
    fs.existsSync(path.join(__dirname, `../data/staging/${s}.json`))
        ? (JSON.parse(fs.readFileSync(path.join(__dirname, `../data/staging/${s}.json`), "utf8")) as StagingCard[])
        : []
// 単位に他弾のカードが混ざることがある（BSC17-u03 の BSC15-007、CP14-X09 等）ので、
// BSC のときは BSC15〜BSC19 の staging を全部読む
const stagingSets = sharedBsc ? [...new Set(["BSC15", "BSC16", "BSC17", "BSC18", "BSC19", ...ids.map((id) => id.split("-")[0]!)])] : [set]
const staging = stagingSets.flatMap(readStaging)
const groups = [...new Set([set, ...ids.map((id) => id.split("-")[0]!)])]
    .filter((s) => fs.existsSync(path.join(__dirname, `../data/staging/${s}.json`)))
    .map((s) => run("notation-groups.ts", s))
    .join("\n")
const section = (text: string, head: RegExp, id: string): string =>
    text.split(head).find((s) => s.startsWith(`${id} `))?.trimEnd() ?? ""
const plans = fs.readdirSync(design)
    .filter((f) => (sharedBsc ? /^BSC1[5-9]_PLAN_/.test(f) : f.startsWith(`${set}_PLAN_`)))
    .map((f) => fs.readFileSync(path.join(design, f), "utf8")).join("\n")

// 「既存で書ける」の表は節の番号で引く（この単位のカードの節が出てくる行だけ）
const keys = ids.map((id) => id.replace(/^[A-Z]+[0-9]+-(?=[0-9X])/, ""))
// BSC20_24 は節を弾の下2桁つき（20-006-1）で書く
const short = ids.map((id) => id.replace(/^[A-Z]+[0-9]*([0-9]{2})-/, "$1-"))
const hitsUnit = (l: string): boolean => {
    const last = l.split("|").at(-2) ?? ""
    // 節は弾つき（BSC15-001-1・CP14X09-1）か裸（001-1）で書かれる。裸の形は他弾の節と混ざらない行だけ拾う
    return ids.some((id) => last.includes(`${id}-`) || last.includes(`${id.replace("-", "")}-`))
        || short.some((s) => new RegExp(`(^|[^0-9X])${s}-[0-9]`).test(last))
        || (!/[A-Z]*[0-9]+-[0-9X]+-[0-9]/.test(last) && !/[A-Z]+[0-9]+-[0-9X]/.test(last) && keys.some((k) => new RegExp(`(^|[^0-9X])${k}-[0-9]`).test(last)))
}
console.log(`# ${set} ${unit} の資料\n\n${row}\n\n## この単位の部品`)
for (const l of units) if (parts.some((p) => l.startsWith(`| ${p} `)) || (/^\| [FN][0-9]/.test(l) && hitsUnit(l))) console.log(l)
// 部品の説明が別の表（<弾>_PARTS.md の「## F44-5：…」）にある弾は、その節を丸ごと出す
const partsFile = path.join(design, `${set}_PARTS.md`)
const partSections = fs.existsSync(partsFile) ? fs.readFileSync(partsFile, "utf8").split(/^## /m) : []
for (const p of parts) for (const s of partSections) if (new RegExp(`^${p}[：:]`).test(s)) console.log(`### ${s.trimEnd()}`)
console.log("\n## 既存の器（単位表から、この単位の節が出てくる行）")
for (const l of units) {
    if (!l.startsWith("| ") || /^\| ([FNu][0-9]|単位|部品|:|[A-Z]+[0-9]+-u[0-9])/.test(l)) continue
    if (hitsUnit(l)) console.log(l)
}

let rows = ""
for (const id of ids) {
    const card = staging.find((c) => c.cardId === id)
    const plan = section(plans, /^## /m, id)
    rows += `## ${plan}\n`
    console.log(`\n## ${id} ${card?.name}（${card?.type}・コスト${card?.cost}）\n${card?.effect ?? "効果なし"}\n\n### 処理順（確定済み）\n${plan.split("\n").filter((l) => PLAN_ROW_ID.test(l)).join("\n")}\n\n### 同じ文面の手本`)
    console.log(section(groups, /^### /m, id).split("\n").slice(1).filter((l) => !l.startsWith("## ")).map((l) => l.slice(0, 900)).join("\n"))
}
const tmp = path.join(os.tmpdir(), `packet-${set}-${unit}.md`)
fs.writeFileSync(tmp, rows)
const rules = run("rules-check.ts", "for", tmp)
fs.unlinkSync(tmp)
console.log(`\n${rules}`)

const known = new Set([...loadAllCards().map((c) => c.cardId), ...staging.map((c) => c.cardId)])
for (const m of fs.readFileSync(path.join(design, "PATTERNS.md"), "utf8").matchAll(/`([A-Z]+[0-9]+-(?:10th)?[A-Z]*[0-9]+[A-Z]?)`/g)) if (!known.has(m[1]!)) throw new Error(`PATTERNS.md の手本 ${m[1]} が無い`)
