// バックグラウンド常駐デーモンおよびスロット別ディスパッチ・完了待機の実行エンジン。
import { execFileSync } from "node:child_process"
import { appendFileSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, watch, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { axNew, axRead, axSend, axStatus } from "./driver.mjs"
import {
    claimReport,
    decideConversationAction,
    DEFAULT_CONNECTOR,
    ensureDirectories,
    ensureWorkerDirs,
    ingestIncomingMailFiles,
    listQueuedSlots,
    loadState,
    parseIncomingMail,
    preparePromptForDirectChat,
    resolvePaths,
    updateState,
} from "./mail-router.mjs"

const chatGraceMs = () => Number(process.env.BS_GEMINI_CHAT_GRACE_MS || 5000)
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

function isPidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false
    try {
        process.kill(pid, 0)
        return true
    } catch (e) {
        return e.code === "EPERM"
    }
}

export function logEvent(paths, level, msg, extra = null) {
    ensureDirectories(paths)
    const line = `${new Date().toISOString()} [${level}] ${msg}${extra ? ` ${JSON.stringify(extra)}` : ""}\n`
    try {
        appendFileSync(paths.daemonLogFile, line, "utf8")
    } catch {}
    if (process.env.BS_GEMINI_BG_VERBOSE === "1") {
        process.stderr.write(line)
    }
}

// 異常終了したプロセスの .sending-<pid> が残っていれば .md に戻して再送可能にする。
export function recoverStaleSendingFiles(paths) {
    if (!existsSync(paths.workersDir)) return
    for (const work of readdirSync(paths.workersDir)) {
        const qDir = join(paths.workersDir, work, "queue")
        if (!existsSync(qDir)) continue
        for (const name of readdirSync(qDir)) {
            const m = name.match(/^(.+\.md)\.sending-(\d+)$/)
            if (!m) continue
            const pid = Number(m[2])
            if (!isPidAlive(pid)) {
                try {
                    renameSync(join(qDir, name), join(qDir, m[1]))
                } catch {}
            }
        }
    }
}

export async function syncLiveStatus(paths) {
    const snap = await axStatus()
    const byId = new Map()
    if (snap.ok && Array.isArray(snap.conversations)) {
        for (const c of snap.conversations) byId.set(c.id, c)
    }
    if (existsSync(paths.stateFile)) {
        await updateState(paths, (state) => {
            for (const slot of Object.values(state.slots)) {
                if (!slot.conversationId) continue
                const live = byId.get(slot.conversationId)
                if (live) {
                    slot.liveState = live.state
                    slot.title = live.title || slot.title
                    slot.pinned = live.pinned
                    slot.missingFromSidebar = false
                } else if (snap.running) {
                    slot.missingFromSidebar = true
                }
                slot.checkedAt = new Date().toISOString()
            }
        })
    }
    return { snap, byId }
}

// 1通の本文を指定スロットへ即時送信する（新規会話の自動作成または既存会話への追送）。
export async function dispatchPrompt(paths, {
    work,
    rawText,
    mode = null,
    unit = null,
    connector = null,
    restore = process.env.BS_GEMINI_RESTORE_VIEW === "1",
    force = false,
    addDirectNote = process.env.BS_GEMINI_NO_FOOTER !== "1",
}) {
    ensureDirectories(paths)
    const parsed = parseIncomingMail(rawText, work || "a")
    if (work) parsed.work = work
    if (mode && mode !== "auto") parsed.mode = mode
    if (unit) parsed.unitTag = unit
    const effectiveConnector = connector ?? parsed.connector ?? process.env.BS_GEMINI_CONNECTOR ?? DEFAULT_CONNECTOR

    const { snap, byId } = await syncLiveStatus(paths)
    const state = loadState(paths)
    const slotState = state.slots[parsed.work] ?? null
    const liveMap = snap.running ? byId : null
    const decision = decideConversationAction({ parsed, slotState, liveConversationsById: liveMap })

    if (decision.action === "missing") {
        return { ok: false, retryable: false, code: "CONVERSATION_NOT_FOUND", error: decision.reason, work: parsed.work }
    }

    if (decision.action === "send" && liveMap) {
        const live = liveMap.get(decision.conversationId)
        if (live?.state === "running") {
            return {
                ok: false,
                retryable: true,
                code: "CONVERSATION_RUNNING",
                error: `スロット ${parsed.work} の会話 (${decision.conversationId}) は現在処理中です`,
                work: parsed.work,
                conversationId: decision.conversationId,
            }
        }
        if (live?.state === "needs_attention") {
            return {
                ok: false,
                retryable: true,
                code: "CONVERSATION_NEEDS_ATTENTION",
                error: `スロット ${parsed.work} の会話 (${decision.conversationId}) が「要確認」で停止しています`,
                work: parsed.work,
                conversationId: decision.conversationId,
            }
        }
    }

    const messageText = preparePromptForDirectChat(parsed.body, {
        connector: effectiveConnector,
        addDirectNote,
    })

    let res
    if (decision.action === "new") {
        res = await axNew({
            connector: effectiveConnector,
            messageText,
            restore,
            force,
            lockPath: paths.uiLockFile,
        })
    } else {
        res = await axSend({
            conversationId: decision.conversationId,
            connector: effectiveConnector,
            messageText,
            restore,
            force,
            lockPath: paths.uiLockFile,
        })
    }

    if (!res.ok) {
        return { ...res, work: parsed.work, action: decision.action }
    }

    const now = new Date().toISOString()
    const convId = res.conversationId || decision.conversationId || ""
    await updateState(paths, (st) => {
        const prev = st.slots[parsed.work]
        if (decision.action === "new" && prev?.conversationId && prev.conversationId !== convId) {
            st.history.unshift({
                work: parsed.work,
                conversationId: prev.conversationId,
                unitTag: prev.unitTag ?? null,
                title: prev.title ?? "",
                retiredAt: now,
            })
            if (st.history.length > 50) st.history.length = 50
        }
        st.slots[parsed.work] = {
            work: parsed.work,
            conversationId: convId,
            unitTag: parsed.unitTag ?? (decision.action === "send" ? prev?.unitTag ?? null : null),
            title: res.windowTitle || prev?.title || "",
            connector: effectiveConnector,
            liveState: "running",
            lastAction: decision.action,
            lastReason: decision.reason,
            lastSentAt: now,
            sentCount: (decision.action === "send" ? (prev?.sentCount ?? 0) : 0) + 1,
            createdAt: decision.action === "new" ? now : (prev?.createdAt ?? now),
            updatedAt: now,
        }
    })

    logEvent(paths, "INFO", `送信完了 work=${parsed.work} action=${decision.action} conv=${convId}`, {
        reason: decision.reason,
        unitTag: parsed.unitTag,
        frontmostPreserved: res.frontmostPreserved,
    })

    return {
        ok: true,
        work: parsed.work,
        action: decision.action,
        reason: decision.reason,
        conversationId: convId,
        unitTag: parsed.unitTag,
        windowTitle: res.windowTitle,
        frontmostPreserved: res.frontmostPreserved,
        geminiIsActive: res.geminiIsActive,
    }
}

// Mac の画面がロックされている間は Gemini.app の窓が無く、操作できない。送らずに溜めておき、外れたら次の周期で送る
// （2026-12-23：NEW_CHAT_TIMEOUT を30分繰り返して気づかなかった）
export function screenLocked() {
    if (process.env.BS_GEMINI_AX_MOCK) return process.env.BS_GEMINI_LOCK_MOCK === "1"
    const out = execFileSync("/usr/sbin/ioreg", ["-n", "Root", "-d1", "-a"], { encoding: "utf8" })
    return /ScreenIsLocked<\/key>\s*<true\/>/.test(out)
}
let heldByLock = false
function holdWhileLocked(paths) {
    const waiting = readdirSync(paths.workersDir).filter((w) => {
        const q = join(paths.workersDir, w, "queue")
        return existsSync(q) && readdirSync(q).some((n) => n.endsWith(".md"))
    })
    if (waiting.length === 0) return false
    const locked = screenLocked()
    if (locked !== heldByLock) logEvent(paths, "INFO", locked ? `画面がロックされているので送信を止める 待ち=${waiting.join(",")}` : "画面のロックが外れたので送信を再開する")
    heldByLock = locked
    return locked
}

// 各スロットの queue 先頭を1件ずつ処理する。処理中会話のスロットは飛ばし、別スロットは並列で先に送る。
export async function processQueuesOnce(paths, options = {}) {
    ensureDirectories(paths)
    recoverStaleSendingFiles(paths)
    ingestIncomingMailFiles(paths)

    if (!existsSync(paths.workersDir)) return []
    if (holdWhileLocked(paths)) return []
    const results = []
    for (const work of readdirSync(paths.workersDir).sort()) {
        const wDirs = ensureWorkerDirs(paths, work)
        const nextName = readdirSync(wDirs.queue).filter((n) => n.endsWith(".md")).sort()[0]
        if (!nextName) continue

        const src = join(wDirs.queue, nextName)
        const claiming = `${src}.sending-${process.pid}`
        try {
            renameSync(src, claiming)
        } catch {
            continue
        }

        let rawText
        try {
            rawText = readFileSync(claiming, "utf8")
        } catch (e) {
            rmSync(claiming, { force: true })
            continue
        }

        try {
            const res = await dispatchPrompt(paths, { work, rawText, ...options })
            if (res.ok) {
                const archived = join(paths.readDir, `gemini-${work}-${basename(nextName)}`)
                renameSync(claiming, archived)
                results.push({ ...res, file: nextName, archivedTo: archived })
            } else if (res.retryable) {
                // 会話が処理中または利用者が入力中のときはキュー先頭へ戻して次周期で再試行する
                renameSync(claiming, src)
                logEvent(paths, "WAIT", `再試行待ち work=${work} code=${res.code}`, { error: res.error })
                results.push({ ...res, file: nextName })
            } else {
                const failedPath = join(paths.readDir, `failed-${work}-${basename(nextName)}`)
                renameSync(claiming, failedPath)
                logEvent(paths, "ERROR", `送信失敗 work=${work} code=${res.code}`, { error: res.error, failedPath })
                // 依頼者が受け箱を見れば気付けるよう、失敗を返事と同じ場所に置く
                writeFileSync(join(paths.toClaudeDir, `${new Date().toISOString().replace(/[:.]/g, "-")}-failed-${work}.md`),
                    `work: ${work} / 送信失敗（デーモン）\n\n- code: ${res.code}\n- ${res.error}\n- 送れなかった本文: ${failedPath}\n`)
                results.push({ ...res, file: nextName, failedPath })
            }
        } catch (e) {
            try { renameSync(claiming, src) } catch {}
            logEvent(paths, "ERROR", `例外発生 work=${work}: ${e.message}`)
            results.push({ ok: false, work, error: e.message, retryable: true })
        }
    }
    return results
}

// 指定スロット（省略時は任意スロット）の report 到着または会話完了を待つ。
export async function waitForResult(paths, {
    work = null,
    timeoutSec = 1800,
    pollMs = 2000,
    chatFallback = Boolean(work),
    dispatchedAtMs = 0,
} = {}) {
    ensureDirectories(paths)
    const started = Date.now()
    const deadline = started + timeoutSec * 1000
    let sawRunning = false
    let idleSinceMs = 0
    let lastStatusCheck = 0

    for (;;) {
        const hit = claimReport(paths, work)
        if (hit) {
            if (hit.work) {
                await updateState(paths, (st) => {
                    if (st.slots[hit.work]) {
                        st.slots[hit.work].lastReportAt = new Date().toISOString()
                        st.slots[hit.work].lastReportName = hit.name
                    }
                })
            }
            return { ok: true, kind: "report", ...hit }
        }

        const now = Date.now()
        if (work && now - lastStatusCheck >= Math.min(Math.max(pollMs, 500), 3000)) {
            lastStatusCheck = now
            try {
                // 未配信のメールがまだキューに残っている間は前のターンの画面を誤読しないよう待つ
                const hasPendingMail = listQueuedSlots(paths).some((q) => q.work === work && q.files.length > 0)
                    || (existsSync(paths.toGeminiDir) && readdirSync(paths.toGeminiDir).some((n) => n.endsWith(".md")))
                if (!hasPendingMail) {
                    const { byId } = await syncLiveStatus(paths)
                    const slot = loadState(paths).slots[work]
                    const conv = slot?.conversationId ? byId.get(slot.conversationId) : null
                    const sentMs = Math.max(dispatchedAtMs, slot?.lastSentAt ? Date.parse(slot.lastSentAt) || 0 : 0)
                    if (conv) {
                        if (conv.state === "needs_attention") {
                            return {
                                ok: false,
                                kind: "needs_attention",
                                work,
                                conversationId: conv.id,
                                title: conv.title,
                                error: `Gemini.app の会話「${conv.title}」(${conv.id}) が「要確認」（権限承認または確認待ち）で停止しています`,
                            }
                        }
                        if (conv.state === "running") {
                            sawRunning = true
                            idleSinceMs = 0
                        } else if (conv.state === "ready" || conv.state === "idle") {
                            const grace = chatGraceMs()
                            const eligibleAfterSend = sentMs > 0 && now - sentMs >= grace
                            if (sawRunning || eligibleAfterSend) {
                                if (idleSinceMs === 0) idleSinceMs = now
                                // report ツール書き込み直後のタイムラグを待っても to-claude に無ければ、チャット欄直書きを回収する
                                if (chatFallback && now - idleSinceMs >= grace) {
                                    const recheck = claimReport(paths, work)
                                    if (recheck) return { ok: true, kind: "report", ...recheck }
                                    const transcript = await axRead({
                                        conversationId: conv.id,
                                        restore: process.env.BS_GEMINI_RESTORE_VIEW === "1",
                                        lockPath: paths.uiLockFile,
                                    })
                                    if (transcript.ok) {
                                        return {
                                            ok: true,
                                            kind: "chat_transcript",
                                            work,
                                            conversationId: conv.id,
                                            windowTitle: transcript.windowTitle,
                                            text: transcript.text,
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            } catch {
                // 一時的な AX 読み取り競合は次の周期で再確認
            }
        }

        if (Date.now() >= deadline) {
            return {
                ok: false,
                kind: "timeout",
                work,
                error: `${timeoutSec} 秒以内に${work ? ` work: ${work} の` : ""}応答が届きませんでした`,
            }
        }
        await sleep(pollMs)
    }
}

export function getDaemonStatus(paths) {
    if (!existsSync(paths.daemonPidFile)) return { running: false, pid: null }
    try {
        const info = JSON.parse(readFileSync(paths.daemonPidFile, "utf8"))
        if (isPidAlive(info.pid)) {
            return { running: true, pid: info.pid, startedAt: info.startedAt }
        }
        rmSync(paths.daemonPidFile, { force: true })
    } catch {}
    return { running: false, pid: null }
}

// 常駐ループを起動する。fs.watch と定期ポーリングを併用し、ファイル投入から約1秒以内に自動配信する。
export async function runDaemonLoop(paths, { intervalMs = 1500 } = {}) {
    ensureDirectories(paths)
    const existing = getDaemonStatus(paths)
    if (existing.running && existing.pid !== process.pid) {
        throw new Error(`デーモンは既に起動しています (PID ${existing.pid})`)
    }

    writeFileSync(paths.daemonPidFile, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }))
    logEvent(paths, "INFO", `デーモン起動 pid=${process.pid} mail=${paths.mailDir}`)

    let stopping = false
    let busy = false
    let wakePending = false
    const watchers = []

    const cleanup = () => {
        if (stopping) return
        stopping = true
        for (const w of watchers) {
            try { w.close() } catch {}
        }
        try {
            const cur = JSON.parse(readFileSync(paths.daemonPidFile, "utf8"))
            if (cur.pid === process.pid) rmSync(paths.daemonPidFile, { force: true })
        } catch {}
        logEvent(paths, "INFO", `デーモン停止 pid=${process.pid}`)
        process.exit(0)
    }

    process.on("SIGTERM", cleanup)
    process.on("SIGINT", cleanup)

    const trigger = async () => {
        if (stopping) return
        if (busy) {
            wakePending = true
            return
        }
        busy = true
        try {
            do {
                wakePending = false
                await processQueuesOnce(paths)
            } while (wakePending && !stopping)
        } finally {
            busy = false
        }
    }

    for (const dir of [paths.toGeminiDir, paths.workersDir]) {
        try {
            watchers.push(watch(dir, { persistent: false }, () => { void trigger() }))
        } catch {}
    }

    let statusTick = 0
    while (!stopping) {
        await trigger()
        statusTick += 1
        // 約9秒おきに全スロットの状態も同期しておく
        if (statusTick % 6 === 0) {
            try { await syncLiveStatus(paths) } catch {}
        }
        await sleep(intervalMs)
    }
}
