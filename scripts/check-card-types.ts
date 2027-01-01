/**
 * カードデータ（JSON）を一時ディレクトリに `satisfies CardDataSource[]` の TS として写し、tsc にかける（#1268）。
 * JSON を import して型を付ける方式では余分な欄の検査が効かない（新鮮なオブジェクトリテラルでないため）ので、写す。
 * 既存の食い違いは data/card-types-baseline.json に固定し、増えたら落とす。減ったら --update で縮める。
 *
 *   npm run validate:types                              # 全ファイル検査（CI用。約40秒）
 *   npm run validate:types -- data/cards/BS14.json      # 指定ファイルだけ検査（数秒）
 *   npm run validate:types -- BS14.json BS31-u11.json   # 複数指定。ファイル名だけでも可
 *   npm run validate:types -- BS14,BS31-u11             # カンマ区切り・拡張子省略も可
 *   npm run validate:types -- 'BS3*.json'               # glob（data/cards 内で展開。引用符で囲む）
 *   npm run validate:types -- --changed                 # git で変更中のカードファイルだけ検査
 *   npx tsx scripts/check-card-types.ts --update        # ベースラインを今の状態で書き直す（全体のみ）
 *
 * ⚠️ 型定義（server/src/type.ts・server/src/types/）を変えた場合は、指定検査では足りない。
 *    全カードが対象になるので、指定なしで全体を回すこと（--changed は型定義の変更を検出して全体に切り替える）。
 * ⚠️ 判別子の無い union（条件の `{a} | {b}`）では tsc の余分な欄の検査が甘い。そこは validate-cards が受け持つ。
 */
import { execFileSync } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, basename, resolve, relative } from "node:path"

const root = process.cwd()
const cardsDir = join(root, "data/cards")
const baselinePath = join(root, "data/card-types-baseline.json")
const allFiles = readdirSync(cardsDir).filter(n => n.endsWith(".json")).sort()

const usage = [
    "使い方:",
    "  npm run validate:types                            # 全ファイル検査（CI用）",
    "  npm run validate:types -- <ファイル...>           # 指定ファイルだけ検査（複数・カンマ区切り・glob可）",
    "  npm run validate:types -- --changed               # git で変更中のカードファイルだけ検査",
    "型定義（server/src/type.ts・server/src/types/）を変えた場合は指定なしで全体を回すこと。",
].join("\n")

function fail(message: string): never {
    console.error(`❌ ${message}\n${usage}`)
    process.exit(2)
}

const args = process.argv.slice(2)
const update = args.includes("--update")
const changed = args.includes("--changed")
if (args.includes("--help") || args.includes("-h")) { console.log(usage); process.exit(0) }
const unknown = args.filter(a => a.startsWith("-") && a !== "--update" && a !== "--changed")
if (unknown.length) fail(`知らない指定です: ${unknown.join(" ")}`)
// カンマ区切りを展開する（glob の中にカンマは来ない前提）
const specs = args.filter(a => !a.startsWith("-")).flatMap(a => a.split(",").map(s => s.trim()).filter(Boolean))

// glob（* と ? のみ）を data/cards 内のファイル名に当てる
function globToRegExp(pattern: string): RegExp {
    const body = pattern.split("").map(c =>
        c === "*" ? ".*" : c === "?" ? "." : c.replace(/[.+^${}()|[\]\\]/g, "\\$&")).join("")
    return new RegExp(`^${body}$`)
}

// 指定1件を data/cards 内のファイル名に解決する。解決できなければ止める（無言で素通りさせない）
function resolveSpec(spec: string): string[] {
    if (/[*?]/.test(spec)) {
        // パス付き glob は末尾のファイル名部分だけを data/cards 内で当てる
        const pattern = basename(spec)
        const matched = allFiles.filter(f => globToRegExp(pattern).test(f) || globToRegExp(pattern + ".json").test(f))
        if (!matched.length) fail(`glob に当たるカードファイルがありません: ${spec}`)
        return matched
    }
    const candidates = [resolve(root, spec), join(cardsDir, spec), join(cardsDir, spec + ".json")]
    for (const candidate of candidates) {
        if (!existsSync(candidate)) continue
        const rel = relative(cardsDir, candidate)
        if (rel.startsWith("..") || rel.includes("/") || !rel.endsWith(".json")) {
            fail(`検査対象は data/cards/*.json だけです: ${spec}（型定義を変えた場合は指定なしで全体を回してください）`)
        }
        return [rel]
    }
    fail(`カードファイルが見つかりません: ${spec}`)
}

// --changed: git で変更中のファイルから対象を決める。型定義が変わっていたら全体に切り替える
function changedTargets(): string[] | null {
    let status = ""
    try {
        status = execFileSync("git", ["status", "--porcelain=v1", "-z"], { cwd: root, encoding: "utf8" })
    } catch {
        fail("--changed は git リポジトリの中でだけ使えます")
    }
    const paths: string[] = []
    const entries = status.split("\0").filter(Boolean)
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]!
        paths.push(entry.slice(3))
        // rename/copy は旧パスが次の要素に入る
        if (/[RC]/.test(entry.slice(0, 2))) i++
    }
    const typeTouched = paths.filter(p => p === "server/src/type.ts" || p.startsWith("server/src/types/"))
    if (typeTouched.length) {
        console.log(`型定義が変更されています（${typeTouched.join(", ")}）。全体を検査します。`)
        return null
    }
    const cardFiles = paths
        .filter(p => p.startsWith("data/cards/") && p.endsWith(".json"))
        .map(p => basename(p))
        .filter(f => allFiles.includes(f))
    if (!cardFiles.length) {
        console.log("✅ 変更中のカードファイルはありません（検査対象なし）")
        process.exit(0)
    }
    return [...new Set(cardFiles)].sort()
}

if (changed && specs.length) fail("--changed とファイル指定は同時に使えません")
const targets: string[] | null = changed ? changedTargets()
    : specs.length ? [...new Set(specs.flatMap(resolveSpec))].sort()
    : null
if (update && targets) fail("--update は全体検査のときだけ使えます（指定検査でベースラインを縮めると既知の件が消えます）")

const files = targets ?? allFiles
const scope = targets ? `指定${files.length}ファイル（${files.join(", ")}）` : `全${files.length}ファイル`

const tmp = mkdtempSync(join(tmpdir(), "card-types-"))
// 1行に1枚書くので、tsc の行番号からカードが引ける（3行目が配列の先頭）
const lines = new Map<string, string[]>()
for (const f of files) {
    const raw = JSON.parse(readFileSync(join(cardsDir, f), "utf8"))
    const cards: unknown[] = Array.isArray(raw) ? raw : raw.cards
    const body = cards.map(c => JSON.stringify(c))
    const name = f.replace(/\.json$/, "").replace(/[^A-Za-z0-9_]/g, "_") + ".ts"
    lines.set(name, body)
    writeFileSync(join(tmp, name),
        `import type { CardDataSource } from ${JSON.stringify(join(root, "server/src/type.ts"))}\n` +
        `export const cards = [\n${body.join(",\n")}\n] satisfies CardDataSource[]\n`)
}

// 型の間違いの説明を省略なしで書き出す指定（--noErrorTruncation）は付けない。型が大きいので、間違いがあると何時間も終わらず、
// 「時間切れ＝未確認」のまま21枚の書き間違いが通りかけた（2026-12-27 CB06）。それでも終わらないときは落とす
const TIME_LIMIT_MS = 8 * 60_000

let out = ""
try {
    execFileSync(process.execPath, [
        join(root, "node_modules/typescript7/bin/tsc"), // ネイティブ版。型が大きく、JS 版は3倍以上の時間とメモリが要る
        "--ignoreConfig", "--noEmit", "--pretty", "false", "--strict", "--exactOptionalPropertyTypes", "--skipLibCheck",
        "--target", "esnext", "--module", "nodenext", "--allowImportingTsExtensions", "--types", "node",
        ...[...lines.keys()].map(n => join(tmp, n)),
    ], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, timeout: TIME_LIMIT_MS, killSignal: "SIGKILL" })
} catch (e: any) {
    if (e.code === "ETIMEDOUT" || e.signal === "SIGKILL") {
        console.error(`❌ 型検査が${TIME_LIMIT_MS / 60000}分で終わらない（${scope}）。どこかのカードが型に大きく合っていない疑い。ファイルを指定して絞り込む`)
        process.exit(1)
    }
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
// ベースラインが縮んだかは全体検査のときだけ判定できる（指定検査では未検査分を「直った」と誤認する）
const stale = targets ? 0 : Object.entries(baseline).filter(([k, n]) => (counts[k] ?? 0) < n).length

if (fresh.length) {
    console.error(`❌ カードデータが型に合いません（${scope}、新しく${fresh.length}件）。型に無い欄・値は書けません:`)
    for (const f of fresh) console.error(`  ${f.cardId}: ${f.message}\n      …${f.snippet}…`)
    if (fresh.some((f) => f.cardId.includes(".ts"))) console.error("エンジンの .ts が出ているのは、型ファイル（server/src/types）がエンジンのコード（shared/rules など）を取り込んだため。その型の定義を server/src/types に移す。")
    console.error("型が古いだけなら型を直す。データの誤記ならデータを直す（ベースラインに足して通さない）。")
    process.exit(1)
}
console.log(`✅ カードデータの型検査に合格（${scope}、既知 ${found.length}件はベースライン）` +
    (stale ? `。${stale}件が直っています：npx tsx scripts/check-card-types.ts --update で縮めてください` : "") +
    (targets ? "。型定義を変えた場合は指定なしで全体を回してください" : ""))
