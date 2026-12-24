// 並列ワーカースロット（a / b / c …）と Gemini.app の会話 ID の対応付け、およびメール送受信の振り分け。
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"

export const DEFAULT_MAIL_DIR = join(homedir(), "develop/bs-web-gemini-mcp/mail")
export const DEFAULT_CONNECTOR = "gemini-Mymcp"
const DIRECT_NOTE = "【自動配信注記】この本文はチャットへ直接送信されています。wait_inbox は呼ばず、report の返事に wait_inbox と出ても呼ばずにそのまま停止してください。"

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

export function resolvePaths(mailDir = process.env.BS_GEMINI_MAIL || DEFAULT_MAIL_DIR) {
    const stateDir = process.env.BS_GEMINI_BG_STATE_DIR || join(mailDir, ".gemini-bg")
    return {
        mailDir,
        toGeminiDir: join(mailDir, "to-gemini"),
        toClaudeDir: join(mailDir, "to-claude"),
        readDir: join(mailDir, "read"),
        workersDir: join(mailDir, "workers"),
        stateDir,
        stateFile: join(stateDir, "state.json"),
        stateLockFile: join(stateDir, "state.lock"),
        uiLockFile: join(stateDir, "ui.lock"),
        daemonPidFile: join(stateDir, "daemon.pid"),
        daemonLogFile: join(stateDir, "daemon.log"),
    }
}

export function ensureDirectories(paths) {
    for (const d of [paths.mailDir, paths.toGeminiDir, paths.toClaudeDir, paths.readDir, paths.workersDir, paths.stateDir]) {
        mkdirSync(d, { recursive: true })
    }
}

export function ensureWorkerDirs(paths, work) {
    const base = join(paths.workersDir, work)
    const dirs = {
        base,
        toGemini: join(base, "to-gemini"),
        queue: join(base, "queue"),
        toClaude: join(base, "to-claude"),
    }
    for (const d of Object.values(dirs)) mkdirSync(d, { recursive: true })
    return dirs
}

function isPidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false
    try {
        process.kill(pid, 0)
        return true
    } catch (e) {
        return e.code === "EPERM"
    }
}

async function withStateLock(lockFile, fn) {
    mkdirSync(dirname(lockFile), { recursive: true })
    const deadline = Date.now() + 15_000
    for (;;) {
        try {
            const fd = openSync(lockFile, "wx")
            writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }))
            closeSync(fd)
            break
        } catch (e) {
            if (e.code !== "EEXIST") throw e
            try {
                const holder = JSON.parse(readFileSync(lockFile, "utf8"))
                if (!isPidAlive(holder.pid) || Date.now() - holder.at > 30_000) {
                    rmSync(lockFile, { force: true })
                    continue
                }
            } catch {}
            if (Date.now() >= deadline) throw new Error(`状態ロック取得タイムアウト: ${lockFile}`)
            await sleep(50)
        }
    }
    try {
        return await fn()
    } finally {
        rmSync(lockFile, { force: true })
    }
}

export function loadState(paths) {
    if (!existsSync(paths.stateFile)) {
        return { version: 1, slots: {}, history: [] }
    }
    try {
        const parsed = JSON.parse(readFileSync(paths.stateFile, "utf8"))
        return {
            version: 1,
            slots: parsed.slots ?? {},
            history: Array.isArray(parsed.history) ? parsed.history : [],
        }
    } catch {
        return { version: 1, slots: {}, history: [] }
    }
}

export async function updateState(paths, mutator) {
    return withStateLock(paths.stateLockFile, async () => {
        const state = loadState(paths)
        const result = await mutator(state)
        const tmp = `${paths.stateFile}.tmp-${process.pid}`
        writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, "utf8")
        renameSync(tmp, paths.stateFile)
        return result ?? state
    })
}

export function normalizeUnitTag(raw) {
    if (!raw) return null
    const cleaned = String(raw).trim().toLowerCase()
    const mSetUnit = cleaned.match(/\b([a-z]{1,6}\d{1,3})[\s_-]+(u\d{1,3})\b/)
    if (mSetUnit) return `${mSetUnit[1]}-${mSetUnit[2]}`
    const mIssue = cleaned.match(/^(#\d+)$/)
    if (mIssue) return mIssue[1]
    return cleaned.replace(/\s+/g, "-") || null
}

// メール本文やメタコメントから work（作業場所）・mode（new/continue/auto）・単位タグを抽出する。
export function parseIncomingMail(rawText, fallbackWork = "a") {
    let text = String(rawText ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n")
    let directiveWork = null
    let directiveMode = null
    let directiveUnit = null
    let directiveConnector = null

    const headerMatch = text.match(/^\s*<!--\s*gemini-bg:([\s\S]*?)-->\s*\n?/)
    if (headerMatch) {
        const kvText = headerMatch[1]
        text = text.slice(headerMatch[0].length)
        for (const m of kvText.matchAll(/([a-zA-Z_]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g)) {
            const key = m[1].toLowerCase()
            const val = m[2] ?? m[3] ?? m[4] ?? ""
            if (key === "work" || key === "slot") directiveWork = val
            else if (key === "mode" || key === "chat") directiveMode = val.toLowerCase()
            else if (key === "unit") directiveUnit = val
            else if (key === "connector") directiveConnector = val
        }
    }

    const headLines = text.split("\n").slice(0, 15).join("\n")
    const workMatch = headLines.match(/\bwork\s*[:=]\s*([A-Za-z0-9_-]+)/i)
    const work = directiveWork || (workMatch ? workMatch[1] : fallbackWork)

    let unitTag = normalizeUnitTag(directiveUnit)
    if (!unitTag) {
        const firstLine = text.split("\n").find((l) => l.trim().length > 0) ?? ""
        const mUnit1 = firstLine.match(/\b([A-Za-z]{1,6}\d{1,3}\s+u\d{1,3})\b/)
        if (mUnit1) unitTag = normalizeUnitTag(mUnit1[1])
    }
    if (!unitTag) {
        const mBranch = headLines.match(/ブランチ\s+(?:feat|fix|refactor|chore)\/([A-Za-z0-9_-]+)/)
        if (mBranch) unitTag = normalizeUnitTag(mBranch[1])
    }

    let mode = "auto"
    if (directiveMode === "new" || directiveMode === "continue") {
        mode = directiveMode
    }

    return {
        work,
        mode,
        unitTag,
        connector: directiveConnector,
        body: text.trim(),
    }
}

export function preparePromptForDirectChat(body, { connector = DEFAULT_CONNECTOR, addDirectNote = process.env.BS_GEMINI_NO_FOOTER !== "1" } = {}) {
    let cleaned = String(body ?? "").trim()
    if (connector) {
        const prefixRe = new RegExp(`^@${connector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i")
        cleaned = cleaned.replace(prefixRe, "")
    }
    if (addDirectNote && !cleaned.includes("【自動配信注記】")) {
        cleaned = `${cleaned}\n\n${DIRECT_NOTE}`
    }
    return cleaned
}

// スロットの既存状態と Gemini.app 上の生存状況から、新規会話を作るか既存会話へ送るかを決める。
export function decideConversationAction({ parsed, slotState, liveConversationsById }) {
    if (parsed.mode === "new") {
        return { action: "new", reason: "明示的に新規会話が指定された" }
    }
    const existingId = slotState?.conversationId
    if (!existingId) {
        return { action: "new", reason: "スロットに紐付く会話がまだ無い" }
    }
    // 1件も読めないときは、サイドバーが閉じているだけ（2026-12-23）。消えたと決めず、一覧を開いてから探す送信側に任せる
    if (liveConversationsById && liveConversationsById.size > 0 && !liveConversationsById.has(existingId)) {
        // 続きの連絡を黙って新しいチャットへ送ると、前後の話が無いまま届く（2026-12-16 a・c で発生）。
        // 新しいチャットにしたいときは送る側が --new を付ける
        return { action: "missing", reason: `前回の会話 ${existingId} がサイドバーに見つからない（新しいチャットにするなら --new で依頼の全文を送る）` }
    }
    if (parsed.mode === "continue") {
        return { action: "send", conversationId: existingId, reason: "明示的に既存会話への継続が指定された" }
    }
    if (parsed.unitTag && slotState?.unitTag && parsed.unitTag !== slotState.unitTag) {
        return { action: "new", reason: `担当単位が ${slotState.unitTag} → ${parsed.unitTag} に変わったため新規作成` }
    }
    return { action: "send", conversationId: existingId, reason: "同一スロット・同一単位の継続連絡" }
}

// mail/to-gemini と mail/workers/<slot>/to-gemini に置かれた .md を各スロットの queue へ原子的に取り込む。
export function ingestIncomingMailFiles(paths) {
    ensureDirectories(paths)
    const ingested = []

    const rootFiles = readdirSync(paths.toGeminiDir).filter((n) => n.endsWith(".md")).sort()
    for (const name of rootFiles) {
        const src = join(paths.toGeminiDir, name)
        let raw
        try {
            raw = readFileSync(src, "utf8")
        } catch {
            continue
        }
        const parsed = parseIncomingMail(raw, "a")
        const wDirs = ensureWorkerDirs(paths, parsed.work)
        const dst = join(wDirs.queue, name)
        try {
            renameSync(src, dst)
            ingested.push({ work: parsed.work, file: dst, name })
        } catch {
            // 別プロセスが先に移動した場合は無視
        }
    }

    if (existsSync(paths.workersDir)) {
        for (const work of readdirSync(paths.workersDir).sort()) {
            const wBase = join(paths.workersDir, work)
            try {
                if (!statSync(wBase).isDirectory()) continue
            } catch {
                continue
            }
            const wDirs = ensureWorkerDirs(paths, work)
            const files = readdirSync(wDirs.toGemini).filter((n) => n.endsWith(".md")).sort()
            for (const name of files) {
                const src = join(wDirs.toGemini, name)
                const dst = join(wDirs.queue, name)
                try {
                    renameSync(src, dst)
                    ingested.push({ work, file: dst, name })
                } catch {}
            }
        }
    }

    return ingested
}

export function listQueuedSlots(paths) {
    if (!existsSync(paths.workersDir)) return []
    const result = []
    for (const work of readdirSync(paths.workersDir).sort()) {
        const qDir = join(paths.workersDir, work, "queue")
        if (!existsSync(qDir)) continue
        const files = readdirSync(qDir).filter((n) => n.endsWith(".md")).sort()
        if (files.length > 0) {
            result.push({ work, files: files.map((n) => join(qDir, n)) })
        }
    }
    return result
}

export function enqueueMailForSlot(paths, { work, text, mode = "auto", unit = null, connector = null }) {
    ensureDirectories(paths)
    const wDirs = ensureWorkerDirs(paths, work)
    const attrs = [`work=${work}`]
    if (mode && mode !== "auto") attrs.push(`mode=${mode}`)
    if (unit) attrs.push(`unit="${String(unit).replace(/"/g, "")}"`)
    if (connector) attrs.push(`connector=${connector}`)
    const payload = `<!-- gemini-bg: ${attrs.join(" ")} -->\n${String(text).trim()}\n`
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    const name = `${stamp}-${Math.random().toString(36).slice(2, 6)}.md`
    const tmp = join(wDirs.toGemini, `.${name}.tmp`)
    const finalPath = join(wDirs.toGemini, name)
    writeFileSync(tmp, payload, "utf8")
    renameSync(tmp, finalPath)
    return { name, path: finalPath }
}

export function matchReportWork(reportText) {
    const head = String(reportText ?? "").split("\n").slice(0, 10).join("\n")
    const m = head.match(/\bwork\s*[:=]\s*([A-Za-z0-9_-]+)/i)
    return m ? m[1] : null
}

// Gemini からの report（mail/to-claude/*.md または workers/<work>/to-claude/*.md）を取り出す。
// targetWork 指定時は該当スロットの報告だけを取り出し、他ワーカー宛の報告には一切触らない。
export function claimReport(paths, targetWork = null) {
    ensureDirectories(paths)
    if (targetWork) {
        const slotDir = join(paths.workersDir, targetWork, "to-claude")
        if (existsSync(slotDir)) {
            const slotFiles = readdirSync(slotDir).filter((n) => n.endsWith(".md")).sort()
            for (const name of slotFiles) {
                const src = join(slotDir, name)
                const dst = join(paths.readDir, `claude-${targetWork}-${name}`)
                try {
                    const text = readFileSync(src, "utf8")
                    renameSync(src, dst)
                    return { work: targetWork, name, text, archivedTo: dst, source: "worker-outbox" }
                } catch {}
            }
        }
    }

    const sharedFiles = readdirSync(paths.toClaudeDir).filter((n) => n.endsWith(".md")).sort()
    for (const name of sharedFiles) {
        const src = join(paths.toClaudeDir, name)
        let text
        try {
            text = readFileSync(src, "utf8")
        } catch {
            continue
        }
        const detectedWork = matchReportWork(text)
        if (targetWork) {
            if (!detectedWork || detectedWork.toLowerCase() !== targetWork.toLowerCase()) {
                continue
            }
        }
        const tag = detectedWork || targetWork || "unknown"
        const dst = join(paths.readDir, `claude-${tag}-${name}`)
        try {
            renameSync(src, dst)
            return { work: detectedWork || targetWork, name, text, archivedTo: dst, source: "to-claude" }
        } catch {
            // 並列の別プロセスが先に取得した場合は次を探す
        }
    }
    return null
}

export function peekUnreadReports(paths) {
    const items = []
    if (existsSync(paths.toClaudeDir)) {
        for (const name of readdirSync(paths.toClaudeDir).filter((n) => n.endsWith(".md")).sort()) {
            try {
                const full = join(paths.toClaudeDir, name)
                const text = readFileSync(full, "utf8")
                const firstLine = (text.split("\n").find((l) => l.trim()) ?? "").slice(0, 100)
                items.push({ name, work: matchReportWork(text), firstLine, path: full })
            } catch {}
        }
    }
    return items
}
