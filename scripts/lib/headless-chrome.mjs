// ヘッドレス Chrome と開発サーバーの起動・CDP 接続・終了時の後始末を共通化する。
// 途中で例外・タイムアウト・強制終了（SIGKILL）が起きても子プロセスと一時プロファイルを残さない。
import { spawn } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { createServer as createNetServer } from "node:net"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 親 Node が SIGKILL で即死すると JS の finally も exit ハンドラも走らないため、
// 標準入力パイプの EOF で親の消滅を検知してプロセスグループごと片付ける番人を別プロセスで立てる
const WATCHDOG_SH = `
nl='
'
pids=""
dirs=""
while IFS= read -r line; do
    case "$line" in
        pid:*) pids="\${pids}\${nl}\${line#pid:}" ;;
        dir:*) dirs="\${dirs}\${nl}\${line#dir:}" ;;
        clear) pids=""; dirs="" ;;
    esac
done
IFS="$nl"
has_pid=""
for p in $pids; do
    if [ -n "$p" ]; then
        has_pid=1
        kill -TERM -"$p" "$p" 2>/dev/null
    fi
done
[ -n "$has_pid" ] && sleep 0.4
for p in $pids; do
    [ -n "$p" ] && kill -KILL -"$p" "$p" 2>/dev/null
done
for d in $dirs; do
    [ -n "$d" ] && rm -rf -- "$d" 2>/dev/null
done
`

export function findChrome() {
    if (process.env.CHROME_PATH) return process.env.CHROME_PATH
    const roots = [join(homedir(), ".cache/puppeteer/chrome-headless-shell"), join(homedir(), ".cache/puppeteer/chrome")]
    for (const root of roots) {
        if (!existsSync(root)) continue
        for (const v of readdirSync(root).sort().reverse()) {
            for (const rel of [
                "chrome-headless-shell-linux64/chrome-headless-shell",
                "chrome-linux64/chrome",
                "chrome-headless-shell-mac-arm64/chrome-headless-shell",
                "chrome-headless-shell-mac-x64/chrome-headless-shell",
                "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
                "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
            ]) {
                const p = join(root, v, rel)
                if (existsSync(p)) return p
            }
        }
    }
    for (const p of [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
    ]) {
        if (existsSync(p)) return p
    }
    return null
}

function probePort(port) {
    return new Promise((resolve) => {
        const srv = createNetServer()
        srv.once("error", () => resolve(null))
        srv.listen(port, "127.0.0.1", () => {
            const addr = srv.address()
            const assigned = typeof addr === "object" && addr ? addr.port : null
            srv.close(() => resolve(assigned))
        })
    })
}

async function resolvePort(portEnv) {
    if (portEnv !== undefined && portEnv !== "") {
        const want = Number(portEnv)
        if (!Number.isInteger(want) || want <= 0 || want > 65535) {
            throw new Error(`不正なポート番号: ${portEnv}`)
        }
        const ok = await probePort(want)
        if (ok === null) {
            throw new Error(`${want} 番がほかのプロセスに使われている`)
        }
        return want
    }
    const free = await probePort(0)
    if (free === null) throw new Error("開発サーバー用の空きポートを取得できない")
    return free
}

function killGroup(pid, sig) {
    if (!pid) return
    try { process.kill(-pid, sig) } catch {}
    try { process.kill(pid, sig) } catch {}
}

function isGroupAlive(pid) {
    if (!pid) return false
    try { process.kill(-pid, 0); return true } catch {}
    try { process.kill(pid, 0); return true } catch {}
    return false
}

export async function startBrowserEnv({ profilePrefix, portEnv, serverCheckPath, serverEnv, target }) {
    const chromePath = findChrome()
    if (!chromePath) throw new Error("Chrome が見つからない（CHROME_PATH で指定できる）")
    const port = await resolvePort(portEnv)

    const watchdog = spawn("/bin/sh", ["-c", WATCHDOG_SH], {
        stdio: ["pipe", "ignore", "ignore"],
        detached: true,
    })
    watchdog.unref()
    watchdog.stdin.on("error", () => {})
    watchdog.stdin.unref()
    const track = (line) => {
        try { watchdog.stdin.write(`${line}\n`) } catch {}
    }

    const profile = mkdtempSync(join(tmpdir(), profilePrefix))
    track(`dir:${profile}`)

    let server = null
    let chrome = null
    let ws = null
    let failAllCdp = null
    const extraCleanups = []
    let closed = false

    const sigHandlers = [
        ["SIGINT", 130],
        ["SIGTERM", 143],
        ["SIGHUP", 129],
    ].map(([sig, code]) => {
        const fn = () => {
            closeSync()
            process.exit(code)
        }
        process.on(sig, fn)
        return [sig, fn]
    })

    function removeSigHandlers() {
        for (const [sig, fn] of sigHandlers) process.off(sig, fn)
    }

    function runExtraCleanups() {
        if (failAllCdp) failAllCdp("終了処理")
        if (ws) {
            try { ws.close() } catch {}
            ws = null
        }
        while (extraCleanups.length > 0) {
            const fn = extraCleanups.pop()
            try { fn() } catch {}
        }
    }

    // シグナル受信時は await できないため、SIGTERM 送信後の追跡とディレクトリ削除を番人に引き継ぐ
    function closeSync() {
        if (closed) return
        closed = true
        removeSigHandlers()
        runExtraCleanups()
        if (chrome?.pid) killGroup(chrome.pid, "SIGTERM")
        if (server?.pid) killGroup(server.pid, "SIGTERM")
        try { watchdog.stdin.end() } catch {}
    }

    async function close() {
        if (closed) return
        closed = true
        removeSigHandlers()
        runExtraCleanups()
        const pids = [chrome?.pid, server?.pid].filter(Boolean)
        for (const pid of pids) killGroup(pid, "SIGTERM")
        for (let t = 0; t < 600 && pids.some(isGroupAlive); t += 50) await sleep(50)
        for (const pid of pids) {
            if (isGroupAlive(pid)) killGroup(pid, "SIGKILL")
        }
        for (let t = 0; t < 200 && pids.some(isGroupAlive); t += 50) await sleep(50)
        try {
            rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
        } catch {}
        track("clear")
        try { watchdog.stdin.end() } catch {}
    }

    try {
        const tsx = existsSync("node_modules/.bin/tsx") ? "node_modules/.bin/tsx" : "npx"
        server = spawn(tsx, tsx === "npx" ? ["tsx", "server/src/index.ts"] : ["server/src/index.ts"], {
            env: { ...process.env, ...serverEnv, HOST: "127.0.0.1", PORT: String(port) },
            stdio: ["ignore", "pipe", "pipe"],
            detached: true,
        })
        if (server.pid) track(`pid:${server.pid}`)
        let serverLog = ""
        const appendServerLog = (d) => {
            serverLog = (serverLog + String(d)).slice(-16_384)
        }
        server.stdout.on("data", appendServerLog)
        server.stderr.on("data", appendServerLog)

        const chromeArgs = target === "page"
            ? ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"]
            : ["--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"]
        // パイプを読み捨てないと OS のパイプバッファ（64KB）が埋まった時点で Chrome 側が write で固まる
        chrome = spawn(chromePath, chromeArgs, {
            stdio: ["ignore", "pipe", "pipe"],
            detached: true,
        })
        if (chrome.pid) track(`pid:${chrome.pid}`)
        let chromeLog = ""
        chrome.stdout.resume()
        chrome.stderr.on("data", (d) => {
            chromeLog = (chromeLog + String(d)).slice(-8_192)
        })

        const base = `http://127.0.0.1:${port}`
        for (let t = 0; ; t += 250) {
            if (server.exitCode !== null || server.signalCode !== null) {
                throw new Error(`開発サーバーが起動直後に終了した\n${serverLog}`)
            }
            try {
                if ((await fetch(`${base}${serverCheckPath}`)).ok) break
            } catch {}
            if (t > 30_000) throw new Error(`開発サーバーが立たない\n${serverLog}`)
            await sleep(250)
        }

        let devtoolsPort = null
        let devtoolsPath = null
        const activePortFile = join(profile, "DevToolsActivePort")
        for (let t = 0; t < 30_000 && !devtoolsPort; t += 150) {
            if (chrome.exitCode !== null || chrome.signalCode !== null) {
                throw new Error(`Chrome が起動直後に終了した\n${chromeLog}`)
            }
            if (existsSync(activePortFile)) {
                const lines = readFileSync(activePortFile, "utf8").trim().split("\n")
                if (lines[0] && (target === "page" || lines[1])) {
                    devtoolsPort = lines[0]
                    devtoolsPath = lines[1] || ""
                } else {
                    await sleep(150)
                }
            } else {
                await sleep(150)
            }
        }
        if (!devtoolsPort) throw new Error(`Chrome の DevTools ポートが開かない\n${chromeLog}`)

        let wsUrl = `ws://127.0.0.1:${devtoolsPort}${devtoolsPath}`
        if (target === "page") {
            let pageWs = null
            for (let t = 0; t < 10_000 && !pageWs; t += 150) {
                try {
                    const list = await (await fetch(`http://127.0.0.1:${devtoolsPort}/json/list`)).json()
                    pageWs = list.find((item) => item.type === "page" && item.webSocketDebuggerUrl)?.webSocketDebuggerUrl || null
                } catch {}
                if (!pageWs) await sleep(150)
            }
            if (!pageWs) throw new Error("Chrome の初期ページターゲットが見つからない")
            wsUrl = pageWs
        }

        ws = new WebSocket(wsUrl)
        await new Promise((res, rej) => {
            const timer = setTimeout(() => {
                try { ws.close() } catch {}
                rej(new Error("CDP WebSocket の接続が15秒でタイムアウト"))
            }, 15_000)
            ws.onopen = () => { clearTimeout(timer); res() }
            ws.onerror = () => { clearTimeout(timer); rej(new Error("CDP WebSocket の接続に失敗")) }
        })

        let seq = 0
        let closedReason = null
        const pending = new Map()
        const handlers = new Map()

        failAllCdp = (reason) => {
            if (closedReason) return
            closedReason = reason
            for (const [id, p] of pending) {
                clearTimeout(p.timer)
                pending.delete(id)
                p.rej(new Error(`${reason} (${p.method})`))
            }
        }
        ws.onclose = () => failAllCdp("CDP 接続が閉じた")
        ws.onerror = () => failAllCdp("CDP 接続エラー")
        ws.onmessage = (ev) => {
            const m = JSON.parse(String(ev.data))
            if (m.id !== undefined) {
                const p = pending.get(m.id)
                if (p) {
                    clearTimeout(p.timer)
                    pending.delete(m.id)
                    if (m.error) p.rej(new Error(JSON.stringify(m.error)))
                    else p.res(m.result)
                }
            } else if (m.method && handlers.has(m.method)) {
                for (const h of handlers.get(m.method)) h(m.params, m.sessionId)
            }
        }

        const cdp = (method, params = {}, sessionId = undefined) => new Promise((res, rej) => {
            if (closedReason || !ws || ws.readyState !== WebSocket.OPEN) {
                rej(new Error(closedReason || `CDP 未接続 (${method})`))
                return
            }
            const id = ++seq
            const timer = setTimeout(() => {
                pending.delete(id)
                rej(new Error(`${method} が60秒返らない`))
            }, 60_000)
            pending.set(id, { res, rej, timer, method })
            try {
                ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
            } catch (e) {
                clearTimeout(timer)
                pending.delete(id)
                rej(e instanceof Error ? e : new Error(String(e)))
            }
        })

        const on = (method, h) => {
            if (!handlers.has(method)) handlers.set(method, [])
            handlers.get(method).push(h)
        }

        // alert・confirm が開くとページの評価が止まるため自動で閉じる
        on("Page.javascriptDialogOpening", (_p, sessionId) => {
            cdp("Page.handleJavaScriptDialog", { accept: true }, sessionId).catch(() => {})
        })

        return {
            port,
            base,
            ws,
            cdp,
            on,
            addCleanup: (fn) => { extraCleanups.push(fn) },
            close,
        }
    } catch (e) {
        await close()
        throw e
    }
}
