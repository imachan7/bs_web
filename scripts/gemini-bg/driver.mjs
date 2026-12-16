// Gemini.app 用ネイティブ Accessibility ドライバ（gemini-ax.m）の自動ビルド・呼び出し・UI 排他ロック。
import { execFile, execFileSync } from "node:child_process"
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC_PATH = join(HERE, "gemini-ax.m")
const DEFAULT_BIN_DIR = "/tmp/bs-web-gemini-bg"
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

export function ensureAxBinary(binPath = process.env.BS_GEMINI_AX_BIN ?? join(DEFAULT_BIN_DIR, "gemini-ax")) {
    mkdirSync(dirname(binPath), { recursive: true })
    const needBuild = !existsSync(binPath) || statSync(SRC_PATH).mtimeMs > statSync(binPath).mtimeMs
    if (needBuild) {
        const tmpOut = `${binPath}.build-${process.pid}`
        execFileSync("/usr/bin/clang", ["-O2", "-Wall", "-Wextra", "-fobjc-arc", "-framework", "Cocoa", "-framework", "ApplicationServices", SRC_PATH, "-o", tmpOut], { stdio: "pipe" })
        execFileSync("/bin/mv", ["-f", tmpOut, binPath])
    }
    return binPath
}

function isPidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false
    try {
        process.kill(pid, 0)
        return true
    } catch (e) {
        return e.code === "EPERM"
    }
}

// 複数ワーカーの送信要求が同時刻に来ても、Gemini.app の単一ウインドウ上の UI 操作（約2〜3秒）だけは直列化する。
// 送信完了後の Gemini 側の推論・MCP ツール実行は各会話で並列に進む。
export async function withUiLock(lockPath, fn, { timeoutMs = 90_000 } = {}) {
    mkdirSync(dirname(lockPath), { recursive: true })
    const deadline = Date.now() + timeoutMs
    for (;;) {
        try {
            const fd = openSync(lockPath, "wx")
            writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }))
            closeSync(fd)
            break
        } catch (e) {
            if (e.code !== "EEXIST") throw e
            try {
                const holder = JSON.parse(readFileSync(lockPath, "utf8"))
                // 保持プロセスが既に消えていれば孤児ロックとして回収する
                if (!isPidAlive(holder.pid) || Date.now() - holder.at > 180_000) {
                    rmSync(lockPath, { force: true })
                    continue
                }
            } catch {
                // 書き込み途中の競合は次の周期で再確認
            }
            if (Date.now() >= deadline) {
                throw new Error(`Gemini.app の UI ロック取得がタイムアウトしました: ${lockPath}`)
            }
            await sleep(200)
        }
    }
    try {
        return await fn()
    } finally {
        rmSync(lockPath, { force: true })
    }
}

function invokeBinary(args, { timeoutMs = 45_000 } = {}) {
    const bin = process.env.BS_GEMINI_AX_MOCK || ensureAxBinary()
    return new Promise((resolve, reject) => {
        execFile(bin, args, { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
            const trimmed = (stdout ?? "").trim()
            if (trimmed) {
                try {
                    const parsed = JSON.parse(trimmed)
                    parsed.exitCode = err && typeof err.code === "number" ? err.code : 0
                    return resolve(parsed)
                } catch {
                    // JSON でない出力は下のエラー経路へ流す
                }
            }
            if (err) {
                return reject(new Error(`gemini-ax 失敗 (${args[0]}): ${err.message}${stderr ? `\n${stderr}` : ""}${trimmed ? `\n${trimmed}` : ""}`))
            }
            reject(new Error(`gemini-ax の出力が空です (${args.join(" ")})`))
        })
    })
}

async function withTempMessageFile(text, fn) {
    mkdirSync(DEFAULT_BIN_DIR, { recursive: true })
    const file = join(DEFAULT_BIN_DIR, `msg-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`)
    writeFileSync(file, text, { encoding: "utf8", mode: 0o600 })
    try {
        return await fn(file)
    } finally {
        rmSync(file, { force: true })
    }
}

// Gemini.app はウインドウを開き直すと Hydrogen に戻るので、送るたびに選び直す。Neon（2026-12-16 ユーザー指定。Carbon は使わない）。空文字で選ばない
const DEFAULT_MODEL = process.env.BS_GEMINI_MODEL ?? "Neon"

export async function axStatus() {
    return invokeBinary(["status"], { timeoutMs: 15_000 })
}

export async function axNew({ connector = "gemini-Mymcp", model = DEFAULT_MODEL, messageText, restore = false, force = false, lockPath }) {
    const run = () => withTempMessageFile(messageText, (msgFile) => {
        const args = ["new", "--message-file", msgFile]
        if (connector) args.push("--connector", connector)
        else args.push("--no-connector")
        if (restore) args.push("--restore")
        if (force) args.push("--force")
        if (model) args.push("--model", model)
        return invokeBinary(args, { timeoutMs: 60_000 })
    })
    return lockPath ? withUiLock(lockPath, run) : run()
}

export async function axSend({ conversationId, connector = "gemini-Mymcp", model = DEFAULT_MODEL, messageText, restore = false, force = false, lockPath }) {
    const run = () => withTempMessageFile(messageText, (msgFile) => {
        const args = ["send", "--conversation", conversationId, "--message-file", msgFile]
        if (connector) args.push("--connector", connector)
        else args.push("--no-connector")
        if (restore) args.push("--restore")
        if (force) args.push("--force")
        if (model) args.push("--model", model)
        return invokeBinary(args, { timeoutMs: 60_000 })
    })
    return lockPath ? withUiLock(lockPath, run) : run()
}

export async function axRead({ conversationId = "", restore = false, force = false, lockPath }) {
    const run = () => {
        const args = ["read"]
        if (conversationId) args.push("--conversation", conversationId)
        if (restore) args.push("--restore")
        if (force) args.push("--force")
        return invokeBinary(args, { timeoutMs: 30_000 })
    }
    return lockPath ? withUiLock(lockPath, run) : run()
}
