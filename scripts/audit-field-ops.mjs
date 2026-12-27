// 場のカードの操作点検（npm run audit:field-ops）
// public/dev/field-ops.js に登録した全場面 × PC(1280×800)・スマホ(375×553) を
// ヘッドレス Chrome（CDP）で回し、件数と食い違いの表を出して終了する。CI には入れない。
// 使い方: npm run audit:field-ops -- [場面ID…]
import { spawnSync } from "node:child_process"
import { startBrowserEnv } from "./lib/headless-chrome.mjs"

const sceneFilter = process.argv.slice(2).filter((a) => !a.startsWith("-"))
const JOBS = Math.max(1, Number(process.env.FIELD_OPS_JOBS || 3))
const SIZES = (process.env.FIELD_OPS_SIZES || "pc,se").split(",")
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const startedAt = Date.now()

if (!process.env.FIELD_OPS_SKIP_BUILD) {
    console.log("build:client …")
    const b = spawnSync("npm", ["run", "build:client"], { stdio: "inherit" })
    if (b.status !== 0) { console.error("build:client に失敗"); process.exit(1) }
}

const env = await startBrowserEnv({
    profilePrefix: "field-ops-",
    portEnv: process.env.FIELD_OPS_PORT,
    serverCheckPath: "/dev/ui-gallery.html",
    serverEnv: {},
    target: "browser",
})

let exitCode = 1
try {
    const { base, cdp, on } = env

    on("Fetch.requestPaused", async (p, sessionId) => {
        const { requestId, request } = p
        const reply = (method, params) => cdp(method, { requestId, ...params }, sessionId).catch(() => {})
        if ((request.headers.upgrade || request.headers.Upgrade || "").toLowerCase() === "websocket") {
            return reply("Fetch.continueRequest", {})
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

    // ---- 場面一覧を読む（field-ops.js の fo* 場面のみ） ----
    const probe = await newTab()
    await cdp("Page.navigate", { url: `${base}/dev/ui-gallery.html` }, probe.sessionId)
    let scenes = null
    let sizes = null
    for (let t = 0; t < 30000 && !scenes; t += 300) {
        const v = await probe.evaluate("window.__galleryScenes ? { scenes: window.__galleryScenes, sizes: window.__gallerySizes } : null").catch(() => null)
        if (v) {
            scenes = v.scenes.filter((s) => s.id.startsWith("fo"))
            sizes = v.sizes.filter((z) => SIZES.includes(z.id))
        } else await sleep(300)
    }
    if (!scenes || scenes.length === 0) {
        console.error("field-ops の場面が読めない")
    } else {
        if (sceneFilter.length > 0) {
            scenes = scenes.filter((s) => sceneFilter.includes(s.id))
        }
        if (scenes.length === 0) {
            console.error(`場面が無い: ${sceneFilter.join(", ")}`)
        } else {
            console.log(`audit:field-ops: 場面 ${scenes.length} × 大きさ ${sizes.length} = ${scenes.length * sizes.length} こま（並列 ${JOBS}）`)

            async function runOne(tab, scene, size) {
                await cdp("Emulation.setDeviceMetricsOverride", { width: size.w + 16, height: size.h + 60, deviceScaleFactor: 1, mobile: size.w <= 768 }, tab.sessionId)
                await cdp("Page.navigate", { url: `${base}/dev/ui-gallery.html?scene=${scene.id}&size=${size.id}` }, tab.sessionId)
                let done = null
                for (let t = 0; t < 150000 && !done; t += 400) {
                    done = await tab.evaluate("window.__galleryDone ? { done: window.__galleryDone, fo: window.__fieldOpsLast || null } : null").catch(() => null)
                    if (!done) await sleep(400)
                }
                if (!done) return { scene, size, stopped: "タイムアウト", summary: "", rows: [] }
                const stopIssue = (done.done.issues || []).find((i) => i.startsWith("止まった"))
                return {
                    scene,
                    size,
                    stopped: stopIssue || null,
                    summary: done.fo?.summary || "",
                    rows: done.fo?.rows || [],
                }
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
                        results[i] = await runOne(tab, scene, size)
                    } catch (e) {
                        results[i] = { scene, size, stopped: `止まった：${e.message}`, summary: "", rows: [] }
                    }
                    const r = results[i]
                    const status = r.stopped ? `❌ ${r.stopped}` : `${r.summary || `食い違い ${r.rows.length}件`}`
                    console.log(`[${++finished}/${jobs.length}] ${scene.id} / ${size.id}: ${status}`)
                }
            }))

            const allRows = results.flatMap((r) => r.rows)
            const stopped = results.filter((r) => r.stopped)
            const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1)

            console.log("\n=== audit:field-ops 結果 ===")
            console.log(`場面: ${scenes.length} × 大きさ: ${sizes.length}（所要 ${elapsedSec} 秒）`)
            console.log(`停止: ${stopped.length} 件 / 食い違い: ${allRows.length} 件`)
            console.log("操作｜場面｜大きさ｜種類｜何を押したか")
            if (allRows.length === 0) {
                console.log("（食い違い 0 件）")
            } else {
                for (const r of allRows) {
                    console.log(`${r.op}｜${r.scene}｜${r.size}｜${r.kind}｜${r.target}`)
                }
            }
            for (const s of stopped) {
                console.log(`停止｜${s.scene.id}｜${s.size.name}｜止まった｜${s.stopped}`)
            }
            exitCode = stopped.length > 0 || allRows.length > 0 ? 1 : 0
        }
    }
} finally {
    await env.close()
}
process.exit(exitCode)
