/**
 * カードデータ（JSON）を一時ディレクトリに `satisfies CardData[]` の TS として写し、tsc にかける（#1268）。
 * JSON を import して型を付ける方式では余分な欄の検査が効かない（新鮮なオブジェクトリテラルでないため）ので、写す。
 * 既存の食い違いは data/card-types-baseline.json に固定し、増えたら落とす。減ったら --update で縮める。
 *
 *   npx tsx scripts/check-card-types.ts           # 検査
 *   npx tsx scripts/check-card-types.ts --update  # ベースラインを今の状態で書き直す
 *
 * ⚠️ 判別子の無い union（条件の `{a} | {b}`）では tsc の余分な欄の検査が甘い。そこは validate-cards が受け持つ。
 */
import { execFileSync } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const root = process.cwd()
const cardsDir = join(root, "data/cards")
const baselinePath = join(root, "data/card-types-baseline.json")
const update = process.argv.includes("--update")

const tmp = mkdtempSync(join(tmpdir(), "card-types-"))
// 1行に1枚書くので、tsc の行番号からカードが引ける（3行目が配列の先頭）
const lines = new Map<string, string[]>()
for (const f of readdirSync(cardsDir).filter(n => n.endsWith(".json")).sort()) {
    const raw = JSON.parse(readFileSync(join(cardsDir, f), "utf8"))
    const cards: unknown[] = Array.isArray(raw) ? raw : raw.cards
    const body = cards.map(c => JSON.stringify(c))
    const name = f.replace(/\.json$/, "").replace(/[^A-Za-z0-9_]/g, "_") + ".ts"
    lines.set(name, body)
    writeFileSync(join(tmp, name),
        `import type { CardData } from ${JSON.stringify(join(root, "server/src/type.ts"))}\n` +
        `export const cards = [\n${body.join(",\n")}\n] satisfies CardData[]\n`)
}

let out = ""
try {
    execFileSync(join(root, "node_modules/.bin/tsc"), [
        "--ignoreConfig", "--noEmit", "--pretty", "false", "--strict", "--exactOptionalPropertyTypes", "--skipLibCheck",
        "--target", "esnext", "--module", "nodenext", "--allowImportingTsExtensions", "--types", "node",
        "--noErrorTruncation",
        ...[...lines.keys()].map(n => join(tmp, n)),
    ], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
} catch (e: any) {
    out = String(e.stdout ?? "") + String(e.stderr ?? "")
    if (!/error TS\d+/.test(out)) { console.error(out); process.exit(2) }
} finally {
    rmSync(tmp, { recursive: true, force: true })
}

interface Found { key: string; cardId: string; message: string; snippet: string }
const found: Found[] = []
const outLines = out.split("\n")
for (let i = 0; i < outLines.length; i++) {
    const m = (outLines[i] ?? "").match(/([^/\\]+\.ts)\((\d+),(\d+)\): error (TS\d+): (.*)$/)
    if (!m) continue
    const [, file, lineStr, colStr, code, first] = m
    // 2行目の補足（どの欄が無い・余分か）があれば一緒に持つ
    const next = outLines[i + 1] ?? ""
    const detail = next.startsWith("  ") ? next.trim() : ""
    const cardLine = lines.get(file!)?.[Number(lineStr) - 3] ?? ""
    const cardId = (cardLine.match(/"id":"([^"]+)"/) ?? [])[1] ?? `${file}:${lineStr}`
    const col = Number(colStr) - 1
    const message = (first + (detail ? " / " + detail : "")).slice(0, 400)
    found.push({
        key: `${cardId}\t${code}\t${message}`,
        cardId, message,
        snippet: cardLine.slice(Math.max(0, col - 20), col + 100),
    })
}

const counts: Record<string, number> = {}
for (const f of found) counts[f.key] = (counts[f.key] ?? 0) + 1

if (update) {
    const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
    writeFileSync(baselinePath, JSON.stringify(sorted, null, 1) + "\n")
    console.log(`ベースラインを書き直しました（${found.length}件）`)
    process.exit(0)
}

const baseline: Record<string, number> = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, "utf8")) : {}
const seen: Record<string, number> = {}
const fresh: Found[] = []
for (const f of found) {
    const n = (seen[f.key] ?? 0) + 1
    seen[f.key] = n
    if (n > (baseline[f.key] ?? 0)) fresh.push(f)
}
const stale = Object.entries(baseline).filter(([k, n]) => (counts[k] ?? 0) < n).length

if (fresh.length) {
    console.error(`❌ カードデータが型に合いません（新しく${fresh.length}件）。型に無い欄・値は書けません:`)
    for (const f of fresh) console.error(`  ${f.cardId}: ${f.message}\n      …${f.snippet}…`)
    console.error("型が古いだけなら型を直す。データの誤記ならデータを直す（ベースラインに足して通さない）。")
    process.exit(1)
}
console.log(`✅ カードデータの型検査に合格（既知 ${found.length}件はベースライン）` +
    (stale ? `。${stale}件が直っています：npx tsx scripts/check-card-types.ts --update で縮めてください` : ""))
