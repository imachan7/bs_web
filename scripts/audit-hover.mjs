// PC で、場のカードからコア操作のボタンまでカーソルを動かしてもボタンが消えないかの点検（npm run audit:hover）。
// カードとボタンの隙間で :hover が切れると、押す前に消える（2026-12-23 報告。ネクサスだけ隙間を埋めていなかった）
import { writeFileSync } from "node:fs"
import { startBrowserEnv } from "./lib/headless-chrome.mjs"

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const env = await startBrowserEnv({
    profilePrefix: "hv-",
    portEnv: process.env.AUDIT_HOVER_PORT,
    serverCheckPath: "/",
    serverEnv: { BS_DEBUG_TOOLS: "1" },
    target: "page",
})

let exitCode = 1
try {
    const send = env.cdp
    const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.value
    await send("Page.enable")
    await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1100, deviceScaleFactor: 1, mobile: false })
    await send("Page.navigate", { url: `${env.base}/dev/ui-gallery.html?scene=idle&size=pc` })
    for (let i = 0; i < 120; i++) {
        if (await ev("!!window.__galleryDone")) break
        await sleep(500)
    }
    const move = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })
    const rects = async (host) => JSON.parse(await ev(`(()=>{const f=document.querySelector("iframe"),s=f.getBoundingClientRect(),k=s.width/f.contentWindow.innerWidth,h=f.contentDocument.querySelector(${JSON.stringify(host)});if(!h)return "null";const R=(e)=>{const r=e.getBoundingClientRect();return{x:s.x+r.x*k,y:s.y+r.y*k,w:r.width*k,h:r.height*k}};return JSON.stringify({card:R(h),btns:[...h.querySelectorAll(":scope > .core-buttons button")].map(R)})})()`))
    const hit = (host, i, x, y) => ev(`(()=>{const f=document.querySelector("iframe"),s=f.getBoundingClientRect(),k=s.width/f.contentWindow.innerWidth,b=f.contentDocument.querySelectorAll(${JSON.stringify(host)}+" > .core-buttons button")[${i}],e=f.contentDocument.elementFromPoint((${x}-s.x)/k,(${y}-s.y)/k);return !!b&&(b===e||b.contains(e))&&f.contentWindow.getComputedStyle(b).visibility==="visible"})()`)
    let bad = 0
    for (const [name, host] of [["ネクサス", "#my-nexuses .nexus-slot"], ["スピリット", "#my-spirits .card"]]) {
        const r = await rects(host)
        if (!r || r.btns.length === 0) { console.log("❌", name, "| ボタンが無い"); bad++; continue }
        for (let i = 0; i < r.btns.length; i++) {
            for (const [from, fy] of [["上", 0.25], ["中", 0.5], ["下", 0.8]]) {
                const a = { x: r.card.x + r.card.w * 0.5, y: r.card.y + r.card.h * fy }
                const b = { x: r.btns[i].x + r.btns[i].w / 2, y: r.btns[i].y + r.btns[i].h / 2 }
                await move(5, 5); await sleep(350); await move(a.x, a.y); await sleep(350)
                const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2)
                for (let s = 1; s <= steps; s++) await move(a.x + ((b.x - a.x) * s) / steps, a.y + ((b.y - a.y) * s) / steps)
                await sleep(350)
                const ok = await hit(host, i, b.x, b.y)
                if (!ok) bad++
                console.log(ok ? "✅" : "❌", name, `| ${from}からボタン${i + 1}へ |`, ok ? "押せる" : "消えた")
            }
        }
    }
    if (process.env.SHOT) writeFileSync(process.env.SHOT, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"))
    exitCode = bad > 0 ? 1 : 0
} finally {
    await env.close()
}
process.exit(exitCode)
