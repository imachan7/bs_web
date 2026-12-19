// 既存 ./send 互換の実装本体。標準入力またはファイルから依頼を受け取り、work を自動判定してキューへ積む。
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseIncomingMail } from "./mail-router.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))
const CLI = join(HERE, "cli.mjs")

const args = process.argv.slice(2)
let work = null
const passFlags = []
let fileArg = null

for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === "--new" || a === "--continue" || a === "--no-autostart" || a === "--json") {
        passFlags.push(a)
    } else if ((a === "--unit" || a === "--mail-dir" || a === "--connector") && i + 1 < args.length) {
        passFlags.push(a, args[++i])
    } else if (!work && /^[A-Za-z0-9_-]+$/.test(a)) {
        work = a
    } else if (!fileArg) {
        fileArg = a
    }
}

const raw = fileArg ? readFileSync(fileArg, "utf8") : readFileSync(0, "utf8")
const resolvedWork = work || parseIncomingMail(raw, process.env.BS_GEMINI_WORK || "a").work

const res = spawnSync(process.execPath, [CLI, "queue", resolvedWork, ...passFlags], {
    input: raw,
    encoding: "utf8",
    stdio: ["pipe", "inherit", "inherit"],
})
process.exit(res.status ?? 1)
