// カード効果の条件欄（filter / pick / condition 等）がエンジンから一度も読まれなかった形を検出する監査スクリプト
// 使い方: npm run audit:unread [-- --shards 4] [-- --part part1814]
import { spawn } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"

const ROOT = path.resolve(__dirname, "..")
const CARDS_DIR = path.join(ROOT, "data", "cards")
const BASELINE_PATH = path.join(ROOT, "data", "unread-conditions-baseline.json")
const HOOK_PATH = path.join(ROOT, "scripts", "unread-hook.ts")
const TSX_BIN = path.join(ROOT, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx")

const WATCH_KEYS = new Set([
    "filter",
    "pick",
    "cond",
    "condition",
    "subjectFilter",
    "partnerFilter",
    "eventFilter",
    "sourceFilter",
    "targetFilter",
    "milledPick",
    "stackedPick",
    "millSourceFilter",
])

const SKIP_KEYS = new Set([
    "type",
    "id",
    "kind",
    "count",
    "levels",
    "optional",
    "cond",
    "condition",
    "then",
    "else",
    "amount",
    "action",
    "actions",
    "effects",
    ...WATCH_KEYS,
])

interface ShapeStat {
    total: number
    hits: number
    touched: number
    examples: string[]
}

interface BaselineEntry {
    reason: string
    count?: number
    example?: string
}

interface BaselineFile {
    version: number
    description: string
    entries: Record<string, BaselineEntry>
}

function parseArgs() {
    const args = process.argv.slice(2)
    let shards = Math.min(4, Math.max(1, os.cpus().length))
    let part: string | null = null
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--shards" && args[i + 1]) {
            shards = Math.max(1, Number(args[++i]) || 1)
        } else if (args[i] === "--part" && args[i + 1]) {
            part = args[++i] ?? null
        }
    }
    return { shards, part }
}

function runChild(scriptRel: string, env: NodeJS.ProcessEnv, extraArgs: string[] = []): Promise<number> {
    return new Promise((resolve, reject) => {
        const child = spawn(TSX_BIN, ["--import", HOOK_PATH, path.join(ROOT, scriptRel), ...extraArgs], {
            cwd: ROOT,
            env,
            stdio: ["ignore", "pipe", "pipe"],
        })
        let stderr = ""
        child.stderr.on("data", (chunk: Buffer) => {
            stderr += chunk.toString()
        })
        child.on("error", reject)
        child.on("close", (code) => {
            if (code !== 0 && stderr.trim()) {
                console.error(stderr.trim().slice(-1000))
            }
            resolve(code ?? 1)
        })
    })
}

function walkEffect(
    obj: unknown,
    effectId: string,
    propPath: string,
    parent: unknown,
    parentType: string,
    readMap: Map<string, Set<string>>,
    stats: Map<string, ShapeStat>,
) {
    if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) {
            const nextPath = propPath ? `${propPath}.${i}` : String(i)
            walkEffect(obj[i], effectId, nextPath, obj, parentType, readMap, stats)
        }
        return
    }
    if (obj === null || typeof obj !== "object") return
    const rec = obj as Record<string, unknown>
    const last = propPath.includes(".") ? propPath.slice(propPath.lastIndexOf(".") + 1) : propPath
    if (WATCH_KEYS.has(last) && parent !== null && typeof parent === "object" && !Array.isArray(parent)) {
        const par = parent as Record<string, unknown>
        const parentPath = propPath === last ? "" : propPath.slice(0, propPath.length - last.length - 1)
        const kindOrType =
            (typeof par.type === "string" && par.type) ||
            (typeof par.kind === "string" && par.kind) ||
            parentType
        const siblingFlags = Object.keys(par)
            .filter((k) => !SKIP_KEYS.has(k))
            .sort()
            .join("+")
        const readSet = readMap.get(effectId)
        const touched = Object.keys(par).some(
            (k) =>
                k !== "type" &&
                k !== "kind" &&
                k !== "id" &&
                k !== last &&
                Boolean(readSet?.has(`${parentPath}.${k}`)),
        )
        for (const k of Object.keys(rec)) {
            const shapeKey = `${kindOrType}[${siblingFlags}] ${last}.${k}`
            let stat = stats.get(shapeKey)
            if (!stat) {
                stat = { total: 0, hits: 0, touched: 0, examples: [] }
                stats.set(shapeKey, stat)
            }
            stat.total += 1
            const hit = Boolean(readSet?.has(`${propPath}.${k}`))
            if (hit) stat.hits += 1
            if (touched) stat.touched += 1
            if (touched && !hit && stat.examples.length < 3) {
                stat.examples.push(`${effectId} ${JSON.stringify(rec).slice(0, 90)}`)
            }
        }
    }
    const nextType =
        (typeof rec.type === "string" && rec.type) ||
        (typeof rec.kind === "string" && rec.kind) ||
        parentType
    for (const [k, v] of Object.entries(rec)) {
        const nextPath = propPath ? `${propPath}.${k}` : k
        walkEffect(v, effectId, nextPath, rec, nextType, readMap, stats)
    }
}

function loadBaseline(): BaselineFile {
    if (!fs.existsSync(BASELINE_PATH)) {
        return { version: 1, description: "", entries: {} }
    }
    return JSON.parse(fs.readFileSync(BASELINE_PATH, "utf-8")) as BaselineFile
}

async function main() {
    const startedAt = Date.now()
    const { shards, part } = parseArgs()
    const unreadDir = fs.mkdtempSync(path.join(os.tmpdir(), "bs-unread-"))

    try {
        if (part) {
            const partPath = part.endsWith(".ts") ? part : `scripts/smoke/${part}.ts`
            const code = await runChild(partPath, {
                ...process.env,
                BS_DEBUG_CHECKS: "1",
                UNREAD_DIR: unreadDir,
            })
            if (code !== 0) {
                console.error(`❌ テストが失敗しました (${partPath}, exit=${code})`)
                process.exitCode = 1
                return
            }
        } else {
            const codes = await Promise.all(
                Array.from({ length: shards }, (_, idx) =>
                    runChild(
                        "scripts/smoke.ts",
                        {
                            ...process.env,
                            BS_DEBUG_CHECKS: "1",
                            SMOKE_SHARD: `${idx + 1}/${shards}`,
                            UNREAD_DIR: unreadDir,
                        },
                        ["--quiet"],
                    ),
                ),
            )
            const failed = codes.findIndex((c) => c !== 0)
            if (failed !== -1) {
                console.error(`❌ smoke テストが失敗しました (shard ${failed + 1}/${shards}, exit=${codes[failed]})`)
                process.exitCode = 1
                return
            }
        }

        const readMap = new Map<string, Set<string>>()
        const traceFiles = fs.readdirSync(unreadDir).filter((f) => f.endsWith(".json"))
        for (const file of traceFiles) {
            const pairs = JSON.parse(
                fs.readFileSync(path.join(unreadDir, file), "utf-8"),
            ) as Array<[string, string[]]>
            for (const [effectId, keys] of pairs) {
                let set = readMap.get(effectId)
                if (!set) {
                    set = new Set<string>()
                    readMap.set(effectId, set)
                }
                for (const key of keys) set.add(key)
            }
        }

        const stats = new Map<string, ShapeStat>()
        const cardFiles = fs.readdirSync(CARDS_DIR).filter((f) => f.endsWith(".json")).sort()
        for (const file of cardFiles) {
            const cards = JSON.parse(
                fs.readFileSync(path.join(CARDS_DIR, file), "utf-8"),
            ) as Array<{ cardId: string; effects?: Array<{ id?: string }> }>
            for (const card of cards) {
                for (const eff of card.effects ?? []) {
                    walkEffect(eff, eff.id ?? card.cardId, "", null, "?", readMap, stats)
                }
            }
        }

        const unread = [...stats.entries()]
            .filter(([, stat]) => stat.hits === 0 && stat.touched > 0)
            .sort((a, b) => b[1].touched - a[1].touched || a[0].localeCompare(b[0]))

        const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1)
        console.log(
            `効果 ${readMap.size} / 形 ${stats.size} / 読まれない形 ${unread.length} (${elapsedSec}s)`,
        )

        const baseline = loadBaseline()
        const unexpected = unread.filter(([key]) => !(key in baseline.entries))
        const unreadKeys = new Set(unread.map(([key]) => key))
        const resolved = Object.keys(baseline.entries).filter((key) => !unreadKeys.has(key))

        for (const [key, stat] of unread) {
            const mark = key in baseline.entries ? " [baseline]" : " [NEW]"
            console.log(`${stat.touched}/${stat.total} ${key} ｜ ${stat.examples[0] ?? ""}${mark}`)
        }

        if (resolved.length > 0 && !part) {
            console.log(`ℹ️ ベースラインから解消済み (${resolved.length}件):`)
            for (const key of resolved) console.log(`  - ${key}`)
        }

        if (unexpected.length > 0) {
            console.error(`❌ ベースラインにない未読条件が ${unexpected.length} 件あります`)
            process.exitCode = 1
            return
        }

        console.log(`✅ 未読条件の増加はありません (baseline ${Object.keys(baseline.entries).length}件以内)`)
    } finally {
        fs.rmSync(unreadDir, { recursive: true, force: true })
    }
}

main().catch((err) => {
    console.error(err)
    process.exitCode = 1
})
