// 長押しでカードの詳細が出るかの点検（npm run audit:press）。
// Android は置いているだけの指でも細かい移動を知らせるので、揺れる指でも出ること・スクロールでは出ないことを見る（2026-12-23 報告）
import { startBrowserEnv } from "./lib/headless-chrome.mjs"

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const env = await startBrowserEnv({
    profilePrefix: "lp-",
    portEnv: process.env.AUDIT_PRESS_PORT,
    serverCheckPath: "/",
    serverEnv: { BS_DEBUG_TOOLS: "1" },
    target: "page",
})

let exitCode = 1
try {
    const send = env.cdp
    const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.value
    await send("Page.enable")
    await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1100, deviceScaleFactor: 1, mobile: false })
    await send("Emulation.setTouchEmulationEnabled", { enabled: true })
    await send("Page.navigate", { url: `${env.base}/dev/ui-gallery.html?scene=brave&size=phone` })
    for (let i = 0; i < 120; i++) {
        if (await ev("!!window.__galleryDone")) break
        await sleep(500)
    }
    const at = async (sel) => JSON.parse(await ev(`(()=>{const f=[...document.querySelectorAll("iframe")][0],s=f.getBoundingClientRect(),k=s.width/f.contentWindow.innerWidth,r=f.contentDocument.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return JSON.stringify({x:s.x+(r.x+r.width/2)*k,y:s.y+(r.y+r.height/3)*k})})()`))
    const shown = () => ev(`(()=>{const d=document.querySelector("iframe").contentDocument,t=d.getElementById("effect-tooltip");return !!t&&!t.classList.contains("hidden")&&t.getBoundingClientRect().width>0})()`)
    const touch = (type, p) => send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] })
    const close = async () => {
        await ev(`document.querySelector("iframe").contentDocument.getElementById("effect-tooltip")?.click()`)
        await sleep(200)
    }
    let bad = 0
    for (const [name, sel] of [["自分のスピリット", "#my-spirits .card"], ["相手のスピリット", "#opp-spirits .card"], ["手札", "#hand .card"]]) {
        const p = await at(sel)
        for (const [label, jitter] of [["動かない", 0], ["2px ずつ揺れる", 2], ["40px 動かす（スクロール）", 40]]) {
            await touch("touchStart", p)
            for (let i = 0; i < 12; i++) {
                await sleep(55)
                if (jitter) await touch("touchMove", { x: p.x + (jitter > 10 ? (jitter * i) / 12 : (i % 2) * jitter), y: p.y })
            }
            const ok = await shown()
            await touch("touchEnd")
            await sleep(250)
            const want = jitter <= 10
            if (ok !== want) bad++
            console.log(ok === want ? "✅" : "❌", name, "|", label, "|", ok ? "出た" : "出ない")
            await close()
        }
    }
    exitCode = bad > 0 ? 1 : 0
} finally {
    await env.close()
}
process.exit(exitCode)
