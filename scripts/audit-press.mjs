// 長押しでカードの詳細が出るかの点検（npm run audit:press）。
// Android は置いているだけの指でも細かい移動を知らせるので、揺れる指でも出ること・スクロールでは出ないことを見る（2026-12-23 報告）
import { spawn } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
const PORT = 3261, sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sv = spawn("npx", ["tsx", "server/src/index.ts"], { env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", BS_DEBUG_TOOLS: "1" }, stdio: "ignore", detached: true })
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) break } catch {} await sleep(500) }
const dir = mkdtempSync(join(tmpdir(), "lp-")), ch = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: "ignore" })
let port; for (let i = 0; i < 50 && !port; i++) { try { port = readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0] } catch { await sleep(300) } }
const pg = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"), ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let n = 0; const w = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); w.get(d.id)?.(d.result); w.delete(d.id) }
const send = (method, params = {}) => new Promise((r) => { const id = ++n; w.set(id, r); ws.send(JSON.stringify({ id, method, params })) }), ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.value
await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1100, deviceScaleFactor: 1, mobile: false }); await send("Emulation.setTouchEmulationEnabled", { enabled: true })
await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/dev/ui-gallery.html?scene=brave&size=phone` })
for (let i = 0; i < 120; i++) { if (await ev("!!window.__galleryDone")) break; await sleep(500) }
const at = async (sel) => JSON.parse(await ev(`(()=>{const f=[...document.querySelectorAll("iframe")][0],s=f.getBoundingClientRect(),k=s.width/f.contentWindow.innerWidth,r=f.contentDocument.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return JSON.stringify({x:s.x+(r.x+r.width/2)*k,y:s.y+(r.y+r.height/3)*k})})()`))
const shown = () => ev(`(()=>{const d=document.querySelector("iframe").contentDocument,t=d.getElementById("effect-tooltip");return !!t&&!t.classList.contains("hidden")&&t.getBoundingClientRect().width>0})()`)
const touch = (type, p) => send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] })
let bad = 0
const close = async () => { await ev(`document.querySelector("iframe").contentDocument.getElementById("effect-tooltip")?.click()`); await sleep(200) }
for (const [name, sel] of [["自分のスピリット", "#my-spirits .card"], ["相手のスピリット", "#opp-spirits .card"], ["手札", "#hand .card"]]) {
    const p = await at(sel)
    for (const [label, jitter] of [["動かない", 0], ["2px ずつ揺れる", 2], ["40px 動かす（スクロール）", 40]]) {
        await touch("touchStart", p)
        for (let i = 0; i < 12; i++) { await sleep(55); if (jitter) await touch("touchMove", { x: p.x + (jitter > 10 ? (jitter * i) / 12 : (i % 2) * jitter), y: p.y }) }
        const ok = await shown(); await touch("touchEnd"); await sleep(250); const want = jitter <= 10; if (ok !== want) bad++; console.log(ok === want ? "✅" : "❌", name, "|", label, "|", ok ? "出た" : "出ない"); await close()
    }
}
ch.kill(); process.kill(-sv.pid); process.exit(bad > 0 ? 1 : 0)
