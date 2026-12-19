#!/usr/bin/env node
// Claude Code 側から Gemini.app の並列ワーカーを直接操作・監視するための MCP サーバー（stdio・依存なし）。
import { createInterface } from "node:readline"
import { axRead } from "./driver.mjs"
import { dispatchPrompt, getDaemonStatus, syncLiveStatus, waitForResult } from "./daemon.mjs"
import {
    claimReport,
    DEFAULT_CONNECTOR,
    enqueueMailForSlot,
    ensureDirectories,
    listQueuedSlots,
    loadState,
    normalizeUnitTag,
    peekUnreadReports,
    resolvePaths,
    updateState,
} from "./mail-router.mjs"

const paths = resolvePaths()
ensureDirectories(paths)

const TOOLS = [
    {
        name: "gemini_status",
        description: "Gemini.app の稼働状態・並列ワーカースロット（a/b/c 等）の会話 ID と状態（running/ready/idle/needs_attention）・未読 report 一覧を返す。",
        inputSchema: { type: "object", properties: {} },
        async call() {
            const daemon = getDaemonStatus(paths)
            const { snap } = await syncLiveStatus(paths)
            const state = loadState(paths)
            const queued = listQueuedSlots(paths).map((q) => ({ work: q.work, count: q.files.length }))
            const unreadReports = peekUnreadReports(paths)
            return JSON.stringify({
                daemon,
                geminiApp: {
                    running: snap.running,
                    pid: snap.pid ?? null,
                    isActive: snap.isActive ?? false,
                    windowTitle: snap.windowTitle ?? "",
                },
                slots: state.slots,
                queued,
                unreadReports,
            }, null, 2)
        },
    },
    {
        name: "gemini_dispatch",
        description: "指定ワーカー（work: a/b/c 等）へ裏でプロンプトを送る。ユーザーの画面フォーカスやキーボードを一切邪魔しない。未作成・new_chat:true・unit 変更時は新規会話を自動作成し、それ以外は同じ会話へ追送する。対象会話が処理中なら queue_if_busy:true（既定）によりメールキューへ積んで自動送信する。",
        inputSchema: {
            type: "object",
            properties: {
                work: { type: "string", description: "作業場所スロット名（例: a, b, c）" },
                prompt: { type: "string", description: "Gemini に送る依頼文またはレビュー返答" },
                new_chat: { type: "boolean", description: "true なら強制的に新しい会話を作成する" },
                unit: { type: "string", description: "担当単位タグ（例: BS32 u10）。前回の単位と異なれば自動で新規会話になる" },
                connector: { type: "string", description: `MCP コネクタ名（既定: ${DEFAULT_CONNECTOR}）` },
                queue_if_busy: { type: "boolean", description: "会話が処理中のときキューへ積んで非同期配信する（既定: true）" },
            },
            required: ["work", "prompt"],
        },
        async call({ work, prompt, new_chat = false, unit = null, connector = DEFAULT_CONNECTOR, queue_if_busy = true }) {
            const mode = new_chat ? "new" : "auto"
            const normUnit = normalizeUnitTag(unit)
            const res = await dispatchPrompt(paths, {
                work,
                rawText: prompt,
                mode,
                unit: normUnit,
                connector,
            })
            if (res.ok) return JSON.stringify(res, null, 2)
            if (res.retryable && queue_if_busy) {
                const queued = enqueueMailForSlot(paths, { work, text: prompt, mode, unit: normUnit, connector })
                return JSON.stringify({
                    ok: true,
                    queued: true,
                    reason: res.error,
                    work,
                    file: queued.name,
                }, null, 2)
            }
            throw new Error(`[${res.code}] ${res.error}`)
        },
    },
    {
        name: "gemini_wait_report",
        description: "指定ワーカー（work）からの report 到着を待つ。他ワーカー宛の report は消費しない。Gemini が「要確認」で止まった場合や、report を呼ばずにチャット欄へ直接回答して完了した場合も自動検出して返す。",
        inputSchema: {
            type: "object",
            properties: {
                work: { type: "string", description: "待つワーカー名（例: a, b, c）" },
                timeout_sec: { type: "number", description: "最大待機秒数（既定: 60。0 なら即座に未読確認のみ）" },
            },
            required: ["work"],
        },
        async call({ work, timeout_sec = 60 }) {
            if (timeout_sec <= 0) {
                const hit = claimReport(paths, work)
                if (hit) return `【report (${hit.name})】\n${hit.text}`
                await syncLiveStatus(paths)
                const slot = loadState(paths).slots[work]
                return JSON.stringify({ ready: false, work, slot: slot ?? null }, null, 2)
            }
            const res = await waitForResult(paths, {
                work,
                timeoutSec: timeout_sec,
                chatFallback: true,
            })
            if (res.ok) {
                const label = res.kind === "report" ? `report: ${res.name}` : `chat: ${res.conversationId}`
                return `【Gemini work:${work} (${label})】\n${res.text}`
            }
            if (res.kind === "timeout") {
                const slot = loadState(paths).slots[work]
                return `まだ完了していません（work: ${work}, 状態: ${slot?.liveState ?? "不明"}, 会話: ${slot?.conversationId ?? "未採番"}）。再度 gemini_wait_report を呼んでください。`
            }
            throw new Error(`[${res.kind}] ${res.error}`)
        },
    },
    {
        name: "gemini_read_chat",
        description: "指定ワーカーまたは会話 ID（c_...）のチャット画面テキストを裏で読み取る。",
        inputSchema: {
            type: "object",
            properties: {
                target: { type: "string", description: "work スロット名（a/b/c）または会話 ID（c_...）" },
            },
            required: ["target"],
        },
        async call({ target }) {
            const state = loadState(paths)
            const convId = state.slots[target]?.conversationId || target
            const res = await axRead({
                conversationId: convId,
                restore: process.env.BS_GEMINI_RESTORE_VIEW === "1",
                lockPath: paths.uiLockFile,
            })
            if (!res.ok) throw new Error(`[${res.code}] ${res.error}`)
            return `題: ${res.windowTitle} (${res.conversationId}) 状態=${res.busy ? "処理中" : "停止"}\n\n${res.text}`
        },
    },
    {
        name: "gemini_reset_slot",
        description: "指定ワーカーの会話紐付けを解除（または既存会話 ID へ付け替え）する。",
        inputSchema: {
            type: "object",
            properties: {
                work: { type: "string" },
                bind_conversation_id: { type: "string", description: "省略時は紐付け解除。指定時はその c_... 会話へ紐付ける" },
                unit: { type: "string" },
            },
            required: ["work"],
        },
        async call({ work, bind_conversation_id, unit }) {
            const now = new Date().toISOString()
            await updateState(paths, (st) => {
                if (!bind_conversation_id) {
                    delete st.slots[work]
                } else {
                    st.slots[work] = {
                        ...(st.slots[work] ?? {}),
                        work,
                        conversationId: bind_conversation_id.replace(/^sidebar\.conversation\./, ""),
                        unitTag: normalizeUnitTag(unit) ?? st.slots[work]?.unitTag ?? null,
                        updatedAt: now,
                        createdAt: st.slots[work]?.createdAt ?? now,
                    }
                }
            })
            return bind_conversation_id ? `紐付け完了: work=${work} → ${bind_conversation_id}` : `解除完了: work=${work}`
        },
    },
]

const reply = (msg) => ({ jsonrpc: "2.0", ...msg })

async function handle(req) {
    const { id, method, params } = req
    if (id === undefined) return undefined
    try {
        if (method === "initialize") {
            return reply({
                id,
                result: {
                    protocolVersion: params?.protocolVersion ?? "2025-06-18",
                    capabilities: { tools: {} },
                    serverInfo: { name: "gemini-bg-orchestrator", version: "1.0.0" },
                    instructions: "Gemini.app を非アクティブのまま並列制御するオーケストレータ。gemini_dispatch で並列送信し、gemini_wait_report で各 work の報告を受け取る。",
                },
            })
        }
        if (method === "ping") return reply({ id, result: {} })
        if (method === "tools/list") {
            return reply({
                id,
                result: {
                    tools: TOOLS.map(({ call, ...t }) => ({ ...t, annotations: { destructiveHint: false } })),
                },
            })
        }
        if (method === "tools/call") {
            const tool = TOOLS.find((t) => t.name === params?.name)
            if (!tool) return reply({ id, error: { code: -32602, message: `不明なツール: ${params?.name}` } })
            try {
                const out = await tool.call(params?.arguments ?? {})
                return reply({ id, result: { content: [{ type: "text", text: String(out) }] } })
            } catch (e) {
                return reply({ id, result: { content: [{ type: "text", text: `エラー: ${e.message}` }], isError: true } })
            }
        }
        return reply({ id, error: { code: -32601, message: `未対応のメソッド: ${method}` } })
    } catch (e) {
        return reply({ id, error: { code: -32603, message: e.message } })
    }
}

createInterface({ input: process.stdin }).on("line", async (line) => {
    if (!line.trim()) return
    let req
    try {
        req = JSON.parse(line)
    } catch {
        process.stdout.write(`${JSON.stringify(reply({ id: null, error: { code: -32700, message: "JSON 解析エラー" } }))}\n`)
        return
    }
    const out = await handle(req)
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`)
})
