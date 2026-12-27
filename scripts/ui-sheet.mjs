// UI 点検ページの全場面×大きさを撮って、場面を行・大きさを列にした一覧画像1枚にする（#971）
// 使い方: node scripts/ui-sheet.mjs [出力.png] [場面ID…]
//   場面IDを指定するとその場面だけ。大きさは PC・375×667・375×553・430×932。
// 開発サーバー（127.0.0.1）とヘッドレス Chrome を自分で立て、Node 標準の WebSocket で
// DevTools Protocol を叩く。新しい依存は足さない。
// Chrome から開発サーバーへ直接つながらない環境でも撮れるよう、HTTP リクエストは
// Fetch ドメインで止めて Node 経由でリレーする（Socket.io はポーリングで通る）。
// カード画像がローカルに無いときは本番バケットから取る（本番ではバケットから直接配る作りのため）。
import { spawnSync } from "node:child_process"
import { createServer } from "node:http"
import { writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startBrowserEnv } from "./lib/headless-chrome.mjs"

const args = process.argv.slice(2)
// 既定は OS の一時フォルダ（撮るたびに作り直す生成物なので、リポジトリに置かない。2026-12-11 #998 レビュー）
const outPng = args.find((a) => a.endsWith(".png")) || join(tmpdir(), "bs-ui-sheet.png")
const sceneFilter = args.filter((a) => !a.endsWith(".png"))
const JOBS = Math.max(1, Number(process.env.UI_SHEET_JOBS || 3))
const SIZES = (process.env.UI_SHEET_SIZES || "pc,phone,se,pro").split(",")
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))

if (!process.env.UI_SHEET_SKIP_BUILD) {
    console.log("build:client …")
    const b = spawnSync("npm", ["run", "build:client"], { stdio: "inherit" })
    if (b.status !== 0) { console.error("build:client に失敗"); process.exit(1) }
}

const env = await startBrowserEnv({
    profilePrefix: "ui-sheet-",
    portEnv: process.env.UI_SHEET_PORT,
    serverCheckPath: "/dev/ui-gallery.html",
    serverEnv: {},
    target: "browser",
})

let exitCode = 1
try {
    const { base, cdp, on } = env
    console.log(`開発サーバー: ${base}`)

    // HTTP リクエストを Node 経由でリレーする
    on("Fetch.requestPaused", async (p, sessionId) => {
        const { requestId, request } = p
        const reply = (method, params) => cdp(method, { requestId, ...params }, sessionId).catch(() => {})
        if ((request.headers.upgrade || request.headers.Upgrade || "").toLowerCase() === "websocket") {
            return reply("Fetch.continueRequest", {}) // 直接つながなければ Socket.io がポーリングに落ちる
        }
        try {
            const doFetch = (url) => fetch(url, {
                method: request.method,
                headers: Object.fromEntries(Object.entries(request.headers).filter(([k]) => k.toLowerCase() !== "host")),
                body: ["GET", "HEAD"].includes(request.method) ? undefined : request.postData,
                redirect: "manual",
            })
            let res = await doFetch(request.url)
            if (res.status === 404 && request.url.includes("/imgs/cards/")) {
                res = await doFetch("https://storage.googleapis.com/bs-web-card-images/" + request.url.split("/imgs/cards/")[1])
            }
            const buf = Buffer.from(await res.arrayBuffer())
            const headers = []
            res.headers.forEach((v, k) => {
                if (!["content-length", "content-encoding", "transfer-encoding", "connection"].includes(k)) headers.push({ name: k, value: v })
            })
            await reply("Fetch.fulfillRequest", { responseCode: res.status, responseHeaders: headers, body: buf.toString("base64") })
        } catch {
            await reply("Fetch.failRequest", { errorReason: "Failed" })
        }
    })

    async function newTab() {
        // タブごとにブラウザコンテキストを分ける（localStorage の player_ref を共有すると
        // 並列に作る場面どうしでプレイヤーの同一性が混ざる）
        const { browserContextId } = await cdp("Target.createBrowserContext", {})
        const { targetId } = await cdp("Target.createTarget", { url: "about:blank", browserContextId })
        const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true })
        await cdp("Page.enable", {}, sessionId)
        await cdp("Runtime.enable", {}, sessionId)
        await cdp("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId)
        const evaluate = async (expression) => {
            const r = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId)
            if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || "evaluate 失敗")
            return r.result.value
        }
        return { targetId, sessionId, evaluate }
    }

    // ---- 場面と大きさの一覧を点検ページから読む ----
    const probe = await newTab()
    await cdp("Page.navigate", { url: `${base}/dev/ui-gallery.html` }, probe.sessionId)
    let scenes = null
    let sizes = null
    for (let t = 0; t < 30000 && !scenes; t += 300) {
        const v = await probe.evaluate("window.__galleryScenes ? { scenes: window.__galleryScenes, sizes: window.__gallerySizes } : null").catch(() => null)
        if (v) { scenes = v.scenes; sizes = v.sizes.filter((z) => SIZES.includes(z.id)) }
        else await sleep(300)
    }
    if (!scenes) {
        console.error("点検ページから場面の一覧が読めない")
    } else {
        if (sceneFilter.length) {
            scenes = scenes.filter((s) => sceneFilter.includes(s.id))
        }
        if (!scenes.length) {
            console.error(`場面が無い: ${sceneFilter.join(", ")}`)
        } else {
            console.log(`場面 ${scenes.length} × 大きさ ${sizes.length} = ${scenes.length * sizes.length} こま（並列 ${JOBS}）`)

            // ---- 1こま撮る ----
            async function shoot(tab, scene, size) {
                await cdp("Emulation.setDeviceMetricsOverride", { width: size.w + 16, height: size.h + 60, deviceScaleFactor: 1, mobile: size.w <= 768 }, tab.sessionId)
                await cdp("Page.navigate", { url: `${base}/dev/ui-gallery.html?scene=${scene.id}&size=${size.id}` }, tab.sessionId)
                let done = null
                for (let t = 0; t < 150000 && !done; t += 400) {
                    done = await tab.evaluate("window.__galleryDone || null").catch(() => null)
                    if (!done) await sleep(400)
                }
                if (!done) return { scene, size, ok: false, issues: ["止まった：撮影の待ち時間切れ"], motion: [], img: null }
                // カード画像の読み込みを待つ（最大5秒）
                for (let t = 0; t < 5000; t += 400) {
                    const pendingImgs = await tab.evaluate(`(() => {
                        let n = 0
                        for (const f of document.querySelectorAll("iframe")) {
                            try { for (const i of f.contentDocument.querySelectorAll("img")) if (!i.complete) n++ } catch {}
                        }
                        return n
                    })()`).catch(() => 0)
                    if (!pendingImgs) break
                    await sleep(400)
                }
                await sleep(400)
                const r = done.rect
                const shot = await cdp("Page.captureScreenshot", {
                    format: "jpeg", quality: 72,
                    clip: { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.w, size.w), height: Math.min(r.h, size.h), scale: 1 },
                }, tab.sessionId)
                return { scene, size, ok: done.ok, issues: done.issues || [], motion: done.motion || [], img: Buffer.from(shot.data, "base64") }
            }

            const jobs = scenes.flatMap((scene) => sizes.map((size) => ({ scene, size })))
            const results = new Array(jobs.length)
            let next = 0
            let finished = 0
            await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, async () => {
                const tab = await newTab()
                for (;;) {
                    const i = next++
                    if (i >= jobs.length) break
                    const { scene, size } = jobs[i]
                    try {
                        results[i] = await shoot(tab, scene, size)
                    } catch (e) {
                        results[i] = { scene, size, ok: false, issues: [`止まった：${e.message}`], motion: [], img: null }
                    }
                    console.log(`[${++finished}/${jobs.length}] ${scene.name} / ${size.name}：崩れ ${results[i].issues.length} 件${results[i].issues.length ? "（" + results[i].issues[0] + "）" : ""}`)
                    for (const m of results[i].motion || []) console.log(`    動き: ${m}`)
                }
            }))

            // ---- 一覧画像にまとめる ----
            const cellOf = (scene, size) => results[jobs.findIndex((j) => j.scene.id === scene.id && j.size.id === size.id)]
            const colW = { pc: 384, phone: 150, se: 150, pro: 150 }
            const ruleCounts = new Map()
            for (const r of results) for (const i of r.issues) {
                const rule = i.split(":")[0].split("：")[0].replace(/\(.*$/, "").trim()
                ruleCounts.set(rule, (ruleCounts.get(rule) || 0) + 1)
            }
            const summary = [...ruleCounts.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}件`).join("／") || "なし"
            const rows = scenes.map((scene) => {
                const cells = sizes.map((size) => {
                    const r = cellOf(scene, size)
                    const idx = results.indexOf(r)
                    const cap = r.issues.length ? `崩れ ${r.issues.length} 件：${esc(r.issues[0])}` : "崩れなし"
                    return `<td style="width:${colW[size.id]}px">${r.img ? `<img src="/cell/${idx}.jpg">` : `<div class="noimg">撮れなかった</div>`}<div class="cap ${r.issues.length ? "ng" : "ok"}">${esc(scene.name)} / ${esc(size.name)}<br>${cap}</div></td>`
                }).join("")
                return `<tr><th>${esc(scene.name)}</th>${cells}</tr>`
            }).join("")
            const reportRows = results.flatMap((r) => r.issues.map((i) => `<tr><td>${esc(r.scene.name)}</td><td>${esc(r.size.name)}</td><td>${esc(i)}</td></tr>`)).join("")
            const sheetHtml = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
body{font:13px sans-serif;margin:8px;background:#222;color:#eee}
h1{font-size:18px;margin:4px 0}table{border-collapse:collapse}td,th{border:1px solid #555;vertical-align:top;padding:2px}
th{font-size:12px;text-align:left;max-width:110px}img{width:100%;display:block;background:#000}
.cap{font-size:11px;line-height:1.35;padding:2px}.cap.ng{color:#f88}.cap.ok{color:#8f8}
.noimg{height:120px;display:flex;align-items:center;justify-content:center;color:#f88}
#report td{font-size:12px;padding:2px 6px}
</style></head><body>
<h1>UI 点検 一覧（場面 ${scenes.length} × 大きさ ${sizes.length}）</h1>
<div>崩れの決まりごと：${esc(summary)}</div>
<table><tr><th></th>${sizes.map((z) => `<th>${esc(z.name)}</th>`).join("")}</tr>${rows}</table>
<h1>崩れの報告 全件</h1>
${reportRows ? `<table id="report"><tr><th>場面</th><th>大きさ</th><th>内容</th></tr>${reportRows}</table>` : "<div>なし</div>"}
</body></html>`

            const sheetServer = createServer((req, res) => {
                if (req.url === "/sheet.html") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(sheetHtml); return }
                const m = /^\/cell\/(\d+)\.jpg$/.exec(req.url || "")
                if (m && results[Number(m[1])]?.img) { res.writeHead(200, { "Content-Type": "image/jpeg" }); res.end(results[Number(m[1])].img); return }
                res.writeHead(404); res.end()
            })
            env.addCleanup(() => { try { sheetServer.close() } catch {} })
            await new Promise((r) => sheetServer.listen(0, "127.0.0.1", r))
            const sheetPort = sheetServer.address().port

            const tab = await newTab()
            await cdp("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false }, tab.sessionId)
            await cdp("Page.navigate", { url: `http://127.0.0.1:${sheetPort}/sheet.html` }, tab.sessionId)
            for (let t = 0; t < 60000; t += 400) {
                const ready = await tab.evaluate("document.readyState === 'complete' && [...document.images].every((i) => i.complete)").catch(() => false)
                if (ready) break
                await sleep(400)
            }
            const dims = await tab.evaluate("({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight })")
            const dsf = Math.min(1, 16000 / dims.h, 16000 / dims.w)
            await cdp("Emulation.setDeviceMetricsOverride", { width: dims.w, height: dims.h, deviceScaleFactor: dsf, mobile: false }, tab.sessionId)
            await sleep(500)
            const shot = await cdp("Page.captureScreenshot", {
                format: "png", captureBeyondViewport: true,
                clip: { x: 0, y: 0, width: dims.w, height: dims.h, scale: dsf },
            }, tab.sessionId)
            writeFileSync(outPng, Buffer.from(shot.data, "base64"))
            console.log(`一覧画像: ${outPng}（${Math.round(dims.w * dsf)}×${Math.round(dims.h * dsf)}）`)
            console.log(`崩れの決まりごと：${summary}`)
            // 動きの点検（#972）の集計：種類ごとに件数と、場面ごとの一覧
            const motionKinds = new Map()
            for (const r of results) for (const m of r.motion || []) {
                const kind = m.startsWith("演出なし:") ? `演出なし（${m.split(" ").pop()}）` : m.split(":")[0]
                motionKinds.set(kind, (motionKinds.get(kind) || 0) + 1)
            }
            console.log(`動きの点検：${[...motionKinds.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}件`).join("／") || "なし"}`)
            for (const r of results) for (const m of r.motion || []) console.log(`  ${r.scene.name} / ${r.size.name}：${m}`)

            exitCode = results.some((r) => r.issues.some((i) => i.startsWith("止まった"))) ? 1 : 0
        }
    }
} finally {
    await env.close()
}
process.exit(exitCode)
