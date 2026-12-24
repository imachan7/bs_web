// gemini-bg 一式の自動検証スイート（単体・並列キュー・デーモン自動配信・MCP プロトコル・ネイティブビルド）。
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { createInterface } from "node:readline"
import { fileURLToPath } from "node:url"
import { ensureAxBinary } from "./driver.mjs"
import { processQueuesOnce, waitForResult } from "./daemon.mjs"
import {
    claimReport,
    decideConversationAction,
    ensureDirectories,
    loadState,
    normalizeUnitTag,
    parseIncomingMail,
    preparePromptForDirectChat,
    resolvePaths,
} from "./mail-router.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))
const CLI = join(HERE, "cli.mjs")
const SEND_WRAP = join(HERE, "send")
const WATCH_WRAP = join(HERE, "watch")
const MCP = join(HERE, "orchestrator-mcp.mjs")
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// 1. ネイティブドライバのコンパイル検証
const builtBin = ensureAxBinary(`/tmp/gemini-ax-check-${process.pid}`)
assert.ok(existsSync(builtBin), "gemini-ax バイナリがビルドできる")
rmSync(builtBin, { force: true })

// 2. メール解析と単位正規化の検証
assert.equal(normalizeUnitTag("BS32 u09"), "bs32-u09")
assert.equal(normalizeUnitTag("bs32-u09"), "bs32-u09")

const p1 = parseIncomingMail("work: b / BS32 u09 の依頼です。最初に brief を読んでください。\n【作業場所】work: b（ブランチ feat/bs32-u09）")
assert.equal(p1.work, "b")
assert.equal(p1.unitTag, "bs32-u09")
assert.equal(p1.mode, "auto")

const p2 = parseIncomingMail("@gemini-Mymcp 実装依頼\n【作業場所】work: a（ブランチ feat/bs32-u03。切り替え済み）")
assert.equal(p2.work, "a")
assert.equal(p2.unitTag, "bs32-u03")
const prep2 = preparePromptForDirectChat(p2.body)
assert.ok(!prep2.startsWith("@gemini-Mymcp"), "二重 @コネクタ を除去する")
assert.match(prep2, /【自動配信注記】/)

const p3 = parseIncomingMail('<!-- gemini-bg: work=c mode=new unit="BS32 u12" -->\nテスト本文')
assert.equal(p3.work, "c")
assert.equal(p3.mode, "new")
assert.equal(p3.unitTag, "bs32-u12")
assert.equal(p3.body, "テスト本文")

// 新規 vs 継続判定
const liveSet = new Map([["c_001", { id: "c_001", state: "idle" }]])
assert.equal(decideConversationAction({ parsed: p1, slotState: null, liveConversationsById: liveSet }).action, "new")
assert.equal(
    decideConversationAction({
        parsed: parseIncomingMail("work: b\n設計案OKです。実装してください。"),
        slotState: { conversationId: "c_001", unitTag: "bs32-u09" },
        liveConversationsById: liveSet,
    }).action,
    "send",
)
assert.equal(
    decideConversationAction({
        parsed: parseIncomingMail("work: b / BS32 u15 の依頼です"),
        slotState: { conversationId: "c_001", unitTag: "bs32-u09" },
        liveConversationsById: liveSet,
    }).action,
    "new",
    "単位が変わったら自動で新規会話にする",
)

// 3. モック Gemini.app ドライバを使った並列ディスパッチ・ビジー待機・レポート分離・デーモン検証
const sandboxDir = mkdtempSync("/tmp/gemini-bg-test-")
const mailDir = join(sandboxDir, "mail")
const mockStateFile = join(sandboxDir, "mock-ax-state.json")
const mockBin = join(sandboxDir, "mock-gemini-ax.mjs")

writeFileSync(mockStateFile, JSON.stringify({
    seq: 0,
    userTyping: false,
    conversations: [],
    messagesByConv: {},
}, null, 2))

writeFileSync(mockBin, `#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs"
const stateFile = ${JSON.stringify(mockStateFile)}
const st = JSON.parse(readFileSync(stateFile, "utf8"))
const save = () => writeFileSync(stateFile, JSON.stringify(st, null, 2))
const [cmd, ...args] = process.argv.slice(2)
const argOf = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : "" }

if (cmd === "status") {
    console.log(JSON.stringify({
        ok: true,
        running: true,
        pid: 99999,
        isActive: st.userTyping,
        isHidden: false,
        windowTitle: "Gemini - Mock",
        selectedConversationId: st.conversations[0]?.id ?? "",
        conversations: st.conversations,
    }))
    process.exit(0)
}
if (st.userTyping && !args.includes("--force")) {
    console.log(JSON.stringify({ ok: false, code: "USER_ACTIVE_IN_GEMINI", error: "user typing", retryable: true }))
    process.exit(75)
}
if (cmd === "new") {
    const msg = readFileSync(argOf("--message-file"), "utf8")
    const id = "c_mock_" + (++st.seq)
    for (const c of st.conversations) c.selected = false
    st.conversations.unshift({ id, title: "Task " + st.seq, pinned: false, state: "running", selected: true, rawDesc: "Task" })
    st.messagesByConv[id] = [msg]
    save()
    console.log(JSON.stringify({ ok: true, conversationId: id, windowTitle: "Gemini - Task " + st.seq, geminiIsActive: false, frontmostPreserved: true }))
    process.exit(0)
}
if (cmd === "send") {
    const cid = argOf("--conversation")
    const conv = st.conversations.find((c) => c.id === cid)
    if (!conv) {
        console.log(JSON.stringify({ ok: false, code: "CONVERSATION_NOT_FOUND", error: "not found", retryable: false }))
        process.exit(1)
    }
    if (conv.state === "running") {
        console.log(JSON.stringify({ ok: false, code: "CONVERSATION_RUNNING", error: "running", retryable: true }))
        process.exit(75)
    }
    const msg = readFileSync(argOf("--message-file"), "utf8")
    conv.state = "running"
    st.messagesByConv[cid].push(msg)
    save()
    console.log(JSON.stringify({ ok: true, conversationId: cid, windowTitle: "Gemini - " + conv.title, geminiIsActive: false, frontmostPreserved: true }))
    process.exit(0)
}
if (cmd === "read") {
    const cid = argOf("--conversation") || st.conversations[0]?.id
    const lines = st.messagesByConv[cid] ?? []
    console.log(JSON.stringify({ ok: true, conversationId: cid, windowTitle: "Gemini - Read", busy: false, lines, text: lines.join("\\n---\\n") }))
    process.exit(0)
}
`)
chmodSync(mockBin, 0o755)
process.env.BS_GEMINI_AX_MOCK = mockBin
process.env.BS_GEMINI_CHAT_GRACE_MS = "300"

const paths = resolvePaths(mailDir)
ensureDirectories(paths)

const readMock = () => JSON.parse(readFileSync(mockStateFile, "utf8"))
const updateMock = (fn) => {
    const s = readMock()
    fn(s)
    writeFileSync(mockStateFile, JSON.stringify(s, null, 2))
}

try {
    // 3a. 従来の mail/to-gemini に a と b の2件を同時に置いたとき、別々の新規会話を自動作成して並列配信する
    writeFileSync(join(paths.toGeminiDir, "01-req-a.md"), "work: a / BS32 u01 の依頼です\n実装お願いします")
    writeFileSync(join(paths.toGeminiDir, "02-req-b.md"), "work: b / BS32 u02 の依頼です\n設計お願いします")

    // 画面がロックされている間は送らずに溜め、外れたら同じ依頼を送る
    process.env.BS_GEMINI_LOCK_MOCK = "1"
    assert.deepEqual(await processQueuesOnce(paths), [])
    delete process.env.BS_GEMINI_LOCK_MOCK

    const r1 = await processQueuesOnce(paths)
    assert.equal(r1.length, 2)
    assert.ok(r1.every((x) => x.ok && x.action === "new"))

    const st1 = loadState(paths)
    assert.equal(st1.slots.a.conversationId, "c_mock_1")
    assert.equal(st1.slots.b.conversationId, "c_mock_2")
    assert.equal(st1.slots.a.unitTag, "bs32-u01")
    assert.equal(st1.slots.b.unitTag, "bs32-u02")

    // 3b. work: a が処理中（running）の間に a への追送と c への新規依頼が来た場合：
    //     a は待たせてキューに残し、c はブロックせず即座に新規作成して並列起動する
    writeFileSync(join(paths.toGeminiDir, "03-followup-a.md"), "work: a\nレビュー指摘です")
    writeFileSync(join(paths.toGeminiDir, "04-req-c.md"), "work: c / BS32 u03 の依頼です")

    const r2 = await processQueuesOnce(paths)
    const resA2 = r2.find((x) => x.work === "a")
    const resC2 = r2.find((x) => x.work === "c")
    assert.equal(resA2.ok, false)
    assert.equal(resA2.code, "CONVERSATION_RUNNING")
    assert.equal(resC2.ok, true)
    assert.equal(resC2.conversationId, "c_mock_3")

    // a が完了（ready）になった後、かつ利用者が一時的に入力中（userTyping=true）なら邪魔せず待つ
    updateMock((m) => {
        m.conversations.find((c) => c.id === "c_mock_1").state = "ready"
        m.userTyping = true
    })
    const r3 = await processQueuesOnce(paths)
    assert.equal(r3[0].code, "USER_ACTIVE_IN_GEMINI")

    // 利用者が入力を終えたら、a の同じ会話（c_mock_1）へ追送される
    updateMock((m) => { m.userTyping = false })
    const r4 = await processQueuesOnce(paths)
    assert.equal(r4.length, 1)
    assert.equal(r4[0].ok, true)
    assert.equal(r4[0].action, "send")
    assert.equal(r4[0].conversationId, "c_mock_1")
    assert.equal(readMock().messagesByConv.c_mock_1.length, 2)

    // 3c. to-claude の並列レポート分離（他ワーカーの報告を奪わない）
    writeFileSync(join(paths.toClaudeDir, "10-legacy.md"), "work: legacy / 既存の未読報告")
    writeFileSync(join(paths.toClaudeDir, "11-from-b.md"), "work: b / BS32 u02 / 設計案\n内容B")
    writeFileSync(join(paths.toClaudeDir, "12-from-a.md"), "work: a / BS32 u01 / 報告\n内容A")

    const claimB = claimReport(paths, "b")
    assert.equal(claimB.work, "b")
    assert.match(claimB.text, /内容B/)
    assert.ok(existsSync(join(paths.toClaudeDir, "10-legacy.md")), "legacy の未読報告は残る")
    assert.ok(existsSync(join(paths.toClaudeDir, "12-from-a.md")), "a の未読報告は残る")

    const claimA = claimReport(paths, "a")
    assert.equal(claimA.work, "a")
    assert.match(claimA.text, /内容A/)
    assert.ok(existsSync(join(paths.toClaudeDir, "10-legacy.md")), "legacy の未読報告はまだ残る")

    // 3d. 「要確認」（needs_attention）検知の検証
    updateMock((m) => {
        m.conversations.find((c) => c.id === "c_mock_3").state = "needs_attention"
    })
    const attn = await waitForResult(paths, { work: "c", timeoutSec: 5, pollMs: 200 })
    assert.equal(attn.ok, false)
    assert.equal(attn.kind, "needs_attention")

    // 4. バックグラウンドデーモン常駐プロセス（daemon start → ファイル置くだけで自動配信 → daemon stop）
    const env = { ...process.env, BS_GEMINI_MAIL: mailDir, BS_GEMINI_AX_MOCK: mockBin }
    execFileSync(process.execPath, [CLI, "daemon", "start"], { env, stdio: "pipe" })
    try {
        writeFileSync(join(paths.toGeminiDir, "20-auto-d.md"), "work: d / BS32 u20 の自動配信テスト")
        let slotD = null
        for (let i = 0; i < 30; i++) {
            await sleep(150)
            slotD = loadState(paths).slots.d
            if (slotD?.conversationId) break
        }
        assert.equal(slotD?.conversationId, "c_mock_4", "デーモンがメールを検知して裏で自動的に新規会話を作成・送信する")

        // ./send と ./watch 互換シェルスクリプトラッパーの検証
        execFileSync(SEND_WRAP, ["--no-autostart"], {
            env,
            input: "work: f / BS32 u30 ラッパー送信テスト\n",
            stdio: ["pipe", "pipe", "pipe"],
        })
        let slotF = null
        for (let i = 0; i < 30; i++) {
            await sleep(150)
            slotF = loadState(paths).slots.f
            if (slotF?.conversationId) break
        }
        assert.equal(slotF?.conversationId, "c_mock_5", "./send ラッパーからスロット f が自動判定・新規作成される")
        writeFileSync(join(paths.toClaudeDir, "25-from-f.md"), "work: f / ラッパー受信OK")
        const watchOut = execFileSync(WATCH_WRAP, ["f", "--timeout", "5"], { env, encoding: "utf8" })
        assert.match(watchOut, /ラッパー受信OK/)

        // report 無しで高速完了（selected のまま idle になった場合）でも chat_transcript で回収できることの検証
        updateMock((m) => {
            m.conversations.find((c) => c.id === "c_mock_5").state = "idle"
            m.messagesByConv.c_mock_5.push("チャット直書き回答OK")
        })
        await sleep(350)
        const fallbackRes = await waitForResult(paths, { work: "f", timeoutSec: 5, pollMs: 150, chatFallback: true })
        assert.equal(fallbackRes.ok, true)
        assert.equal(fallbackRes.kind, "chat_transcript")
        assert.match(fallbackRes.text, /チャット直書き回答OK/)
    } finally {
        execFileSync(process.execPath, [CLI, "daemon", "stop"], { env, stdio: "pipe" })
    }

    // 5. Claude 側用 orchestrator-mcp.mjs の JSON-RPC 往復検証
    const mcpProc = spawn(process.execPath, [MCP], { env, stdio: ["pipe", "pipe", "inherit"] })
    try {
        const pending = new Map()
        createInterface({ input: mcpProc.stdout }).on("line", (line) => {
            const msg = JSON.parse(line)
            pending.get(msg.id)?.(msg)
            pending.delete(msg.id)
        })
        let seq = 0
        const rpc = (method, params) => new Promise((ok) => {
            const id = ++seq
            pending.set(id, ok)
            mcpProc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`)
        })

        const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {} })
        assert.equal(init.result.serverInfo.name, "gemini-bg-orchestrator")

        const list = await rpc("tools/list", {})
        assert.ok(list.result.tools.some((t) => t.name === "gemini_dispatch"))

        const disp = await rpc("tools/call", {
            name: "gemini_dispatch",
            arguments: { work: "e", prompt: "work: e / MCP 経由の並列起動テスト", unit: "BS32 u99" },
        })
        const dispJson = JSON.parse(disp.result.content[0].text)
        assert.equal(dispJson.ok, true)
        assert.equal(dispJson.conversationId, "c_mock_6")

        writeFileSync(join(paths.toClaudeDir, "30-from-e.md"), "work: e / MCP テスト報告OK")
        const rep = await rpc("tools/call", {
            name: "gemini_wait_report",
            arguments: { work: "e", timeout_sec: 5 },
        })
        assert.match(rep.result.content[0].text, /MCP テスト報告OK/)
    } finally {
        mcpProc.kill("SIGTERM")
    }
} finally {
    rmSync(sandboxDir, { recursive: true, force: true })
}

console.log("すべての自己点検に合格しました (gemini-bg)")
