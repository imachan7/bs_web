// audit:reach（#1826）：全カードの選択の場面を本物の画面に映し、
// エンジンが受け付ける答えが実際に押して送れるかを確かめる検査。
//
//   1. collect.ts が fireAll（対話あり）の選択待ちを形ごとに代表1件へ集め、
//      エンジンが受け付ける答えと選ぶ人の view を求める
//   2. 本物の画面（public/index.html + dist/main.js）に socket の差し替えを注入して
//      view を渡し、PC 1280×800 と 375×553 で答えごとに実際に押す（press.ts）
//   3. 押せなかったものを「形｜代表カード｜大きさ｜答え｜種類」で出し、
//      data/ui-reach-baseline.json（理由つき）に無いものがあれば終了コード1
//
// 画面のコード（public/src）は直さない。見つかったものは issue に貼って別PRで直す。
// CI にはまだ入れない（手元で5分以内が目安）。
import { spawn, spawnSync, type ChildProcess } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { collectScenes, type ReachScene } from "./collect"
import { PRESS_SCRIPT, type PressResult, type ReverseResult } from "./press"

const SIZES = [
    { id: "pc", name: "PC 1280×800", w: 1280, h: 800 },
    { id: "se", name: "375×553", w: 375, h: 553 },
] as const
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const BASELINE_PATH = "data/ui-reach-baseline.json"

interface Finding {
    shape: string
    // baseline 照合用。代表の形は実行ごとに変わりうる（fireAll の盤面の揺れ）ので、
    // 画面の形（uiSignature）で照合する
    sig: string
    cardId: string
    label: string
    size: string
    answer: string
    answerKey: string
    kind: string
    detail: string
}

interface BaselineEntry {
    sig: string
    size: string
    answerKey: string
    kind: string
    reason: string
}

const findingKey = (f: { sig: string; size: string; answerKey: string; kind: string }): string =>
    [f.sig, f.size, f.answerKey, f.kind].join("\n")

// 代表カードが変わっても baseline が追えるよう、答えの鍵はカード名でなく
// 押し方・居場所・選択肢の文言で作る
function answerKeyOf(scene: ReachScene, index: number): string {
    const a = scene.answers[index]!
    if (a.press === "option") return `option:${a.label.replace(/^コア\d+個（Lv\d+）$/, "コア上限近く（置く数）")}`
    if (a.press === "skip") return "skip"
    if (a.press === "order") return "order"
    if (a.press === "allocation") return `allocation:${a.where}`
    return `${a.press}:${a.where}`
}

const KIND_LABEL: Record<PressResult["status"], string> = {
    ok: "",
    missing: "出ていない",
    hidden: "隠れている",
    wrong: "違うものが送られる",
    unsupported: "未対応",
}

// socket の差し替え。送信は記録だけし、state の受け口を外から呼べるようにする。
// 支払い方式は手動に固定する（自動だと支払いシートを開かず送ってしまい、押せるか見られない）
const SOCKET_STUB = `
try { localStorage.setItem("bs_pay_mode", "manual"); localStorage.removeItem("bs_in_match") } catch {}
window.__reach = { handlers: {}, sent: [] }
window.io = () => ({
    connected: true,
    emit: (ev, p) => { window.__reach.sent.push({ ev, p }) },
    on: (ev, h) => { (window.__reach.handlers[ev] ??= []).push(h) },
    off: () => {},
    connect: () => {},
})
`
// カード画像は中身を見ないので1pxの絵で済ませる（配信元へ取りに行かない）
const TINY_PNG =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII="

function findChrome(): string | null {
    if (process.env.CHROME_PATH) return process.env.CHROME_PATH
    const roots = [join(homedir(), ".cache/puppeteer/chrome-headless-shell"), join(homedir(), ".cache/puppeteer/chrome")]
    for (const root of roots) {
        if (!existsSync(root)) continue
        for (const v of readdirSync(root).sort().reverse()) {
            for (const rel of ["chrome-headless-shell-linux64/chrome-headless-shell", "chrome-linux64/chrome"]) {
                const p = join(root, v, rel)
                if (existsSync(p)) return p
            }
        }
    }
    for (const p of ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]) {
        if (existsSync(p)) return p
    }
    return null
}

type Collected = Awaited<ReturnType<typeof collectScenes>>

// 場面集めは全カード総当たりで2分ほどかかる。AUDIT_REACH_COLLECT_JOBS を上げると
// カードを分けて子プロセスで並列に集める（形の代表は組の順に先勝ちで決定的。
// このVMでは並列にしても速くならなかったので既定は1）
async function collectParallel(): Promise<Collected> {
    const jobs = Math.max(1, Number(process.env.AUDIT_REACH_COLLECT_JOBS ?? 1))
    if (jobs === 1) return collectScenes()
    const dir = mkdtempSync(join(tmpdir(), "ui-reach-collect-"))
    const t0 = Date.now()
    try {
        const runs: Promise<void>[] = []
        for (let i = 1; i <= jobs; i++) {
            runs.push(new Promise((resolve, reject) => {
                const child = spawn("node_modules/.bin/tsx", ["scripts/ui-reach/run.ts"], {
                    env: { ...process.env, AUDIT_REACH_COLLECT_SHARD: `${i}/${jobs}`, AUDIT_REACH_COLLECT_OUT: join(dir, `${i}.json`) },
                    stdio: ["ignore", "inherit", "inherit"],
                })
                child.on("error", reject)
                child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`場面集めの子プロセス ${i}/${jobs} が失敗 (${code})`))))
            }))
        }
        await Promise.all(runs)
        const byShape = new Map<string, ReachScene>()
        let pendings = 0
        const crashes: string[] = []
        for (let i = 1; i <= jobs; i++) {
            const part = JSON.parse(readFileSync(join(dir, `${i}.json`), "utf8")) as Collected
            pendings += part.pendings
            crashes.push(...part.crashes)
            for (const scene of part.scenes) if (!byShape.has(scene.shape)) byShape.set(scene.shape, scene)
        }
        return { scenes: [...byShape.values()], pendings, crashes, ms: Date.now() - t0 }
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
}

// 画面の形は、PendingChoice の欄のうち画面が読むものと候補の居場所・数で決まる。
// action.type や再開用の欄だけが違う形は画面が同じなので、押すのは代表1件で済ませる
// （650形を全部押すと5分に収まらない。形そのものは集めた件数として出す）
const UI_FIELDS = [
    "orderPick", "distributeCores", "coreSpread", "stepper", "effectCostPay", "meisaiPay",
    "braveKeep", "renjinSecondBlocker", "blockerDesignate", "triggerOrder", "confirm",
    "counter", "selectedIds", "selectedCardIndices", "skipLabel", "burstThenPay",
    "handFreeSummon", "trashFreeSummon", "magicNegate", "revivePickMany",
    "effectSource", "sourceCardId", "burst", "cardOwner",
]
function uiSignature(scene: ReachScene): string {
    const pc = scene.view.pendingChoice as unknown as Record<string, unknown> | null
    if (!pc) return scene.shape
    const count = (pc["options"] as unknown[] | undefined)?.length
        ?? (pc["candidates"] as unknown[] | undefined)?.length
        ?? (pc["cardIndices"] as unknown[] | undefined)?.length ?? 0
    const bucket = count === 0 ? "0" : count === 1 ? "1" : count === 2 ? "2" : count <= 4 ? "3-4" : "5+"
    const wheres = [...new Set(scene.answers.map((a) => a.where))].sort().join("+")
    const fields = UI_FIELDS.filter((f) => pc[f] !== undefined).join(",")
    return [pc["kind"], pc["cardZone"] ?? "-", pc["optional"] ? "可" : "不可", wheres, bucket, fields].join("｜")
}

async function main(): Promise<number> {
    const t0 = Date.now()
    // 場面集めの子プロセス（collectParallel から呼ばれる）
    const shardSpec = process.env.AUDIT_REACH_COLLECT_SHARD
    if (shardSpec) {
        const [index, total] = shardSpec.split("/").map(Number)
        const part = await collectScenes({ index: index!, total: total! })
        writeFileSync(process.env.AUDIT_REACH_COLLECT_OUT!, JSON.stringify(part))
        return 0
    }
    const limit = Number(process.env.AUDIT_REACH_LIMIT ?? 0)
    const filter = process.env.AUDIT_REACH_FILTER ?? ""

    // 開発用：AUDIT_REACH_CACHE に場面を保存・再利用する（集めるのに2分ほどかかるため）。
    // 指定が無ければ毎回集め直す
    const cachePath = process.env.AUDIT_REACH_CACHE ?? ""
    const collected =
        cachePath && existsSync(cachePath)
            ? (JSON.parse(readFileSync(cachePath, "utf8")) as Awaited<ReturnType<typeof collectScenes>>)
            : await collectParallel()
    if (cachePath && !existsSync(cachePath)) writeFileSync(cachePath, JSON.stringify(collected))
    let scenes = collected.scenes
    if (filter) scenes = scenes.filter((s) => s.shape.includes(filter) || s.cardId.includes(filter) || s.label.includes(filter))
    const offset = Number(process.env.AUDIT_REACH_OFFSET ?? 0)
    if (offset > 0) scenes = scenes.slice(offset)
    if (limit > 0) scenes = scenes.slice(0, limit)
    const shapeTotal = scenes.length
    if (!filter && limit === 0) {
        const bySig = new Map<string, ReachScene>()
        const shared = new Map<string, number>()
        for (const scene of scenes) {
            const sig = uiSignature(scene)
            shared.set(sig, (shared.get(sig) ?? 0) + 1)
            if (!bySig.has(sig)) bySig.set(sig, scene)
        }
        scenes = [...bySig.values()]
        for (const scene of scenes) {
            const n = shared.get(uiSignature(scene)) ?? 1
            if (n > 1) scene.label += `（同じ画面の形 ${n} 件の代表）`
        }
    }
    const answerTotal = scenes.reduce((a, s) => a + s.answers.length, 0)
    console.log(
        `場面を集めた: 選択待ち ${collected.pendings} 件 → 形 ${collected.scenes.length} 件` +
            `（対象 ${shapeTotal} 形 → 画面の形 ${scenes.length} 件・答え ${answerTotal} 件）／集めるのに ${Math.round(collected.ms / 1000)} 秒`,
    )
    if (collected.crashes.length > 0) {
        console.log(`fireAll（対話あり）で選択待ちが解消しなかったもの ${collected.crashes.length} 件（この検査の対象外）:`)
        for (const c of collected.crashes) console.log(`  ${c}`)
    }

    if (!process.env.AUDIT_REACH_SKIP_BUILD) {
        const b = spawnSync("npm", ["run", "build:client"], { stdio: "inherit" })
        if (b.status !== 0) throw new Error("build:client に失敗")
    }

    // ---- 開発サーバー（カードデータと画面の配信だけ使う。対戦はしない） ----
    const port = 3300 + Math.floor(Math.random() * 400)
    const tsx = existsSync("node_modules/.bin/tsx") ? "node_modules/.bin/tsx" : "npx"
    const server: ChildProcess = spawn(tsx, tsx === "npx" ? ["tsx", "server/src/index.ts"] : ["server/src/index.ts"], {
        env: { ...process.env, HOST: "127.0.0.1", PORT: String(port) },
        stdio: ["ignore", "pipe", "pipe"],
    })
    let serverLog = ""
    server.stdout?.on("data", (d) => { serverLog += d })
    server.stderr?.on("data", (d) => { serverLog += d })
    const base = `http://127.0.0.1:${port}`
    const chromePath = findChrome()
    if (!chromePath) throw new Error("Chrome が見つからない（CHROME_PATH で指定できる）")
    const profile = mkdtempSync(join(tmpdir(), "ui-reach-"))
    const chrome = spawn(chromePath, [
        "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
        `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
    ], { stdio: ["ignore", "pipe", "pipe"] })

    try {
        for (let t = 0; ; t += 300) {
            try {
                if ((await fetch(`${base}/`)).ok) break
            } catch { /* まだ */ }
            if (t > 30000) throw new Error(`開発サーバーが立たない\n${serverLog}`)
            await sleep(300)
        }
        let wsUrl: string | null = null
        for (let t = 0; t < 30000 && !wsUrl; t += 200) {
            const f = join(profile, "DevToolsActivePort")
            if (existsSync(f)) {
                const [p, path] = readFileSync(f, "utf8").trim().split("\n")
                wsUrl = `ws://127.0.0.1:${p}${path}`
            } else await sleep(200)
        }
        if (!wsUrl) throw new Error("Chrome の DevTools ポートが開かない")

        // ---- CDP（Node 標準 WebSocket。scripts/ui-sheet.mjs と同じやり方） ----
        const ws = new WebSocket(wsUrl)
        await new Promise<void>((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error("CDP 接続失敗")) })
        let seq = 0
        const pending = new Map<number, { res: (v: never) => void; rej: (e: Error) => void }>()
        const handlers = new Map<string, ((params: never, sessionId?: string) => void)[]>()
        ws.onmessage = (ev) => {
            const m = JSON.parse(String(ev.data)) as { id?: number; method?: string; params?: never; sessionId?: string; result?: never; error?: unknown }
            if (m.id !== undefined) {
                const p = pending.get(m.id)
                if (p) {
                    pending.delete(m.id)
                    if (m.error) p.rej(new Error(JSON.stringify(m.error)))
                    else p.res(m.result as never)
                }
            } else if (m.method && handlers.has(m.method)) {
                for (const h of handlers.get(m.method)!) h(m.params as never, m.sessionId)
            }
        }
        const cdp = <T,>(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<T> =>
            new Promise<T>((res, rej) => {
                const id = ++seq
                pending.set(id, { res: res as (v: never) => void, rej })
                ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
            })
        const on = (method: string, h: (params: never, sessionId?: string) => void): void => {
            if (!handlers.has(method)) handlers.set(method, [])
            handlers.get(method)!.push(h)
        }

        // HTTP は Node 経由でリレーする（socket.io の実物は差し替え、画像は1pxで済ませる）
        on("Fetch.requestPaused", async (p: { requestId: string; request: { url: string; method: string; headers: Record<string, string>; postData?: string } }, sessionId) => {
            const { requestId, request } = p
            const reply = (method: string, params: Record<string, unknown>) =>
                cdp(method, { requestId, ...params }, sessionId).catch(() => {})
            try {
                if (request.url.includes("/socket.io/socket.io.js")) {
                    return await reply("Fetch.fulfillRequest", {
                        responseCode: 200,
                        responseHeaders: [{ name: "content-type", value: "text/javascript" }],
                        body: Buffer.from(SOCKET_STUB).toString("base64"),
                    })
                }
                if (/\.(png|jpe?g|webp|gif|svg)(\?|$)/.test(request.url)) {
                    return await reply("Fetch.fulfillRequest", {
                        responseCode: 200,
                        responseHeaders: [{ name: "content-type", value: "image/png" }],
                        body: TINY_PNG,
                    })
                }
                const res = await fetch(request.url, {
                    method: request.method,
                    headers: Object.fromEntries(Object.entries(request.headers).filter(([k]) => k.toLowerCase() !== "host")),
                    ...(["GET", "HEAD"].includes(request.method) ? {} : { body: request.postData ?? "" }),
                    redirect: "manual",
                })
                const buf = Buffer.from(await res.arrayBuffer())
                const headers: { name: string; value: string }[] = []
                res.headers.forEach((v, k) => {
                    if (!["content-length", "content-encoding", "transfer-encoding", "connection"].includes(k)) {
                        headers.push({ name: k, value: v })
                    }
                })
                await reply("Fetch.fulfillRequest", { responseCode: res.status, responseHeaders: headers, body: buf.toString("base64") })
            } catch {
                await reply("Fetch.failRequest", { errorReason: "Failed" })
            }
        })

        const findings: Finding[] = []
        const unsupported = new Map<string, number>()
        let pressed = 0
        let okCount = 0

        // 大きさごとにタブを立て、場面を分けて並列に押す（ui-sheet と同じく既定3並列）
        const jobs = Math.max(1, Number(process.env.AUDIT_REACH_JOBS ?? 3))
        const queue: { size: (typeof SIZES)[number]; scene: ReachScene }[] = []
        for (const size of SIZES) for (const scene of scenes) queue.push({ size, scene })
        let nextJob = 0
        const worker = async (size: (typeof SIZES)[number]): Promise<void> => {
            const { browserContextId } = await cdp<{ browserContextId: string }>("Target.createBrowserContext")
            const { targetId } = await cdp<{ targetId: string }>("Target.createTarget", { url: "about:blank", browserContextId })
            const { sessionId } = await cdp<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true })
            await cdp("Page.enable", {}, sessionId)
            await cdp("Runtime.enable", {}, sessionId)
            await cdp("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId)
            await cdp("Emulation.setDeviceMetricsOverride", {
                width: size.w, height: size.h, deviceScaleFactor: 1, mobile: size.w <= 768,
            }, sessionId)
            const evaluate = async <T,>(expression: string): Promise<T> => {
                const r = await cdp<{ result: { value: T }; exceptionDetails?: { text?: string; exception?: { description?: string } } }>(
                    "Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId,
                )
                if (r.exceptionDetails) {
                    throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? "evaluate 失敗")
                }
                return r.result.value
            }
            await cdp("Page.navigate", { url: `${base}/` }, sessionId)
            for (let t = 0; ; t += 300) {
                const ready = await evaluate<boolean>("!!window.__bsReady && !!window.__reach").catch(() => false)
                if (ready) break
                if (t > 60000) throw new Error("画面が読み込めない")
                await sleep(300)
            }
            await evaluate(PRESS_SCRIPT)
            // 演出の途中経過は見ない（終わった後の盤面として押す）。アニメーションを止めて速くする
            await evaluate("const st=document.createElement('style');st.textContent='*{animation:none!important;transition:none!important}';document.head.appendChild(st)")
            for (;;) {
                const job = queue[nextJob++]
                if (!job) break
                if (job.size !== size) {
                    // 大きさの違う仕事は他のタブに回す（取り直しで空回りしないよう戻す）
                    nextJob--
                    await sleep(50)
                    if (queue.slice(nextJob).every((j) => j.size !== size)) break
                    continue
                }
                const scene = job.scene
                const arg = JSON.stringify([scene.view, scene.answers, scene.refused, scene.accepted ?? []])
                const out = await evaluate<{ results: PressResult[]; reverse: ReverseResult[] }>(
                    `window.__reachPressScene(...${arg})`,
                )
                for (const r of out.results) {
                    pressed++
                    if (r.status === "ok") {
                        okCount++
                        continue
                    }
                    const a = scene.answers[r.index]!
                    if (r.status === "unsupported") {
                        const k = `${scene.shape}（${a.press}）`
                        unsupported.set(k, (unsupported.get(k) ?? 0) + 1)
                    }
                    findings.push({
                        shape: scene.shape,
                        sig: uiSignature(scene),
                        cardId: scene.cardId,
                        label: scene.label,
                        size: size.name,
                        answer: `${a.label}（${a.where}）`,
                        answerKey: answerKeyOf(scene, r.index),
                        kind: KIND_LABEL[r.status],
                        detail: r.detail + (r.sent ? ` 送信=${JSON.stringify(r.sent)}` : ""),
                    })
                }
                for (const rev of out.reverse) {
                    findings.push({
                        shape: scene.shape,
                        sig: uiSignature(scene),
                        cardId: scene.cardId,
                        label: scene.label,
                        size: size.name,
                        answer: `${rev.label} ${JSON.stringify(rev.payload)}`,
                        answerKey: `reverse:${JSON.stringify(rev.payload)}`,
                        kind: "押すと断られる",
                        detail: "画面で押せるのにエンジンが断る",
                    })
                }
            }
            await cdp("Target.closeTarget", { targetId }).catch(() => {})
        }
        const workers: Promise<void>[] = []
        for (let i = 0; i < jobs; i++) workers.push(worker(SIZES[i % SIZES.length]!))
        await Promise.all(workers)
        console.log(`押した ${pressed} 件中 ${okCount} 件送信できた`)
        ws.close()

        findings.sort((a, b) => findingKey(a).localeCompare(findingKey(b)) || a.answer.localeCompare(b.answer))
        // ---- 出力と baseline 照合 ----
        console.log(`\n押せなかったもの ${findings.length} 件（形｜代表カード｜大きさ｜答え｜種類）:`)
        for (const f of findings) {
            console.log(`${f.shape}｜${f.cardId}（${f.label}）｜${f.size}｜${f.answer}｜${f.kind}｜${f.detail}`)
        }
        if (unsupported.size > 0) {
            console.log(`\n未対応の形 ${unsupported.size} 種（黙って飛ばさず出す）:`)
            for (const [k, n] of [...unsupported.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${n} 件 ${k}`)
        }

        if (process.env.AUDIT_REACH_UPDATE_BASELINE === "1") {
            const seen = new Set<string>()
            const entries: BaselineEntry[] = []
            for (const f of findings) {
                const k = findingKey(f)
                if (seen.has(k)) continue
                seen.add(k)
                entries.push({ sig: f.sig, size: f.size, answerKey: f.answerKey, kind: f.kind, reason: "TODO: 理由を書く" })
            }
            writeFileSync(BASELINE_PATH, JSON.stringify(entries, null, 2) + "\n")
            console.log(`\n${BASELINE_PATH} を ${entries.length} 件で書き直した（reason を埋めること）`)
            return 0
        }
        const baseline: BaselineEntry[] = existsSync(BASELINE_PATH)
            ? (JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as BaselineEntry[])
            : []
        const baseKeys = new Set(baseline.map(findingKey))
        const foundKeys = new Set(findings.map(findingKey))
        const fresh = findings.filter((f) => !baseKeys.has(findingKey(f)))
        // 部分実行（filter/limit/offset）では、実行していない形の baseline を古いと判定しない
        const partial = filter !== "" || limit > 0 || offset > 0
        const stale = partial ? [] : baseline.filter((b) => !foundKeys.has(findingKey(b)))
        console.log(
            `\nbaseline ${baseline.length} 件／新規 ${fresh.length} 件／古くなった baseline ${stale.length} 件` +
                `／全体 ${Math.round((Date.now() - t0) / 1000)} 秒`,
        )
        for (const f of fresh) console.log(`  新規: ${f.cardId}｜${f.size}｜${f.answer}｜${f.kind}`)
        for (const b of stale) console.log(`  古い baseline（もう起きていない）: ${b.size}｜${b.answerKey}｜${b.kind}｜${b.sig}`)
        return fresh.length > 0 || stale.length > 0 ? 1 : 0
    } finally {
        chrome.kill()
        server.kill()
        // 閉じかけの Chrome がまだ書いていることがある
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    }
}

main().then(
    (code) => process.exit(code),
    (e) => {
        console.error(e instanceof Error ? e.stack : e)
        process.exit(1)
    },
)
