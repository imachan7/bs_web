#!/usr/bin/env node
// Gemini.app バックグラウンド並列制御システムの統合 CLI（gemini-bg）。
import { execFileSync, spawn } from "node:child_process"
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { axRead } from "./driver.mjs"
import {
    dispatchPrompt,
    getDaemonStatus,
    processQueuesOnce,
    runDaemonLoop,
    syncLiveStatus,
    waitForResult,
} from "./daemon.mjs"
import {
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

const HERE = dirname(fileURLToPath(import.meta.url))
const SELF = fileURLToPath(import.meta.url)
const LAUNCHD_LABEL = "com.bsweb.gemini-bg"
const LAUNCHD_PLIST = join(homedir(), "Library/LaunchAgents", `${LAUNCHD_LABEL}.plist`)

const STATE_JA = {
    running: "処理中",
    ready: "準備完了",
    idle: "待機中",
    needs_attention: "要確認",
}

function readInputText(positionalFile, inlineText) {
    if (typeof inlineText === "string") return inlineText
    if (positionalFile && positionalFile !== "-") {
        return readFileSync(positionalFile, "utf8")
    }
    if (process.stdin.isTTY) {
        throw new Error("送信本文がありません（ファイル名・--text・標準入力のいずれかで渡してください）")
    }
    return readFileSync(0, "utf8")
}

function parseFlags(argv) {
    const pos = []
    const flags = {
        mode: "auto",
        unit: null,
        connector: null,
        noConnector: false,
        text: undefined,
        restore: process.env.BS_GEMINI_RESTORE_VIEW === "1",
        force: false,
        noFooter: process.env.BS_GEMINI_NO_FOOTER === "1",
        wait: false,
        timeoutSec: 1800,
        json: false,
        chatFallback: true,
        all: false,
        noAutostart: false,
        mailDir: process.env.BS_GEMINI_MAIL || undefined,
    }
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i]
        if (a === "--new") flags.mode = "new"
        else if (a === "--continue") flags.mode = "continue"
        else if (a === "--unit" && i + 1 < argv.length) flags.unit = normalizeUnitTag(argv[++i])
        else if (a === "--connector" && i + 1 < argv.length) flags.connector = argv[++i]
        else if (a === "--no-connector") flags.noConnector = true
        else if (a === "--text" && i + 1 < argv.length) flags.text = argv[++i]
        else if (a === "--restore") flags.restore = true
        else if (a === "--force") flags.force = true
        else if (a === "--no-footer") flags.noFooter = true
        else if (a === "--wait") flags.wait = true
        else if (a === "--timeout" && i + 1 < argv.length) flags.timeoutSec = Number(argv[++i])
        else if (a === "--mail-dir" && i + 1 < argv.length) flags.mailDir = argv[++i]
        else if (a === "--json") flags.json = true
        else if (a === "--no-chat-fallback") flags.chatFallback = false
        else if (a === "--all") flags.all = true
        else if (a === "--no-autostart") flags.noAutostart = true
        else pos.push(a)
    }
    return { pos, flags }
}

function startBackgroundDaemonProcess(paths) {
    ensureDirectories(paths)
    const cur = getDaemonStatus(paths)
    if (cur.running) return cur
    const outFd = openSync(paths.daemonLogFile, "a")
    const child = spawn(process.execPath, [SELF, "daemon", "run", "--mail-dir", paths.mailDir], {
        cwd: HERE,
        detached: true,
        stdio: ["ignore", outFd, outFd],
        env: { ...process.env, BS_GEMINI_MAIL: paths.mailDir },
    })
    child.unref()
    closeSync(outFd)
    return { running: true, pid: child.pid, startedNow: true }
}

async function stopBackgroundDaemonProcess(paths) {
    const cur = getDaemonStatus(paths)
    if (!cur.running) return { stopped: false, reason: "停止中" }
    try {
        process.kill(cur.pid, "SIGTERM")
    } catch {}
    for (let i = 0; i < 25; i++) {
        await new Promise((ok) => setTimeout(ok, 100))
        if (!getDaemonStatus(paths).running) return { stopped: true, pid: cur.pid }
    }
    try {
        process.kill(cur.pid, "SIGKILL")
    } catch {}
    rmSync(paths.daemonPidFile, { force: true })
    return { stopped: true, pid: cur.pid, forced: true }
}

function printUsage() {
    console.log(`使い方: gemini-bg <コマンド> [オプション]

コマンド:
  status [--json]
      Gemini.app の会話一覧・並列スロット状態・未読報告・デーモン状態を表示する
  send <work> [--new|--continue] [--unit <単位>] [--text <本文>] [--wait] [ファイル]
      指定スロットへ裏で即座に送信する（未作成・単位変更時は新規会話を自動作成）
  queue <work> [--new|--continue] [--unit <単位>] [--text <本文>] [ファイル]
      メールボックスへ依頼を積み、バックグラウンドデーモンに自動配信させる
  watch [work] [--timeout <秒>] [--no-chat-fallback] [--json]
      指定スロット（省略時は全スロット）からの report 到着を待つ
  read <work|c_id> [--restore] [--json]
      指定スロットまたは会話 ID の画面テキストを裏で読み取る
  bind <work> <c_id> [--unit <単位>]
      既存の Gemini.app 会話 ID（c_...）をスロットに紐付ける
  reset <work|--all>
      スロットの会話紐付けを解除する（次回送信時に新規会話を作成）
  tick [--json]
      メールボックスの未配信キューを1回処理して終了する
  daemon <start|stop|restart|status|logs|run>
      メールボックス自動監視デーモンを管理する
  launchd <install|uninstall|status>
      macOS ログイン時自動起動（LaunchAgent）を設定・解除する`)
}

async function main() {
    const [subcmd, ...rest] = process.argv.slice(2)
    if (!subcmd || subcmd === "help" || subcmd === "--help" || subcmd === "-h") {
        printUsage()
        return
    }

    const { pos, flags } = parseFlags(rest)
    const paths = resolvePaths(flags.mailDir)
    if (subcmd !== "status") ensureDirectories(paths)

    if (subcmd === "status") {
        const daemon = getDaemonStatus(paths)
        const { snap } = await syncLiveStatus(paths)
        const state = loadState(paths)
        const queued = listQueuedSlots(paths)
        const unread = peekUnreadReports(paths)
        const payload = {
            daemon,
            geminiApp: {
                running: snap.running,
                pid: snap.pid ?? null,
                isActive: snap.isActive ?? false,
                windowTitle: snap.windowTitle ?? "",
                selectedConversationId: snap.selectedConversationId ?? "",
                totalSidebarConversations: snap.conversations?.length ?? 0,
            },
            slots: state.slots,
            queued: queued.map((q) => ({ work: q.work, count: q.files.length })),
            unreadReports: unread,
            recentConversations: (snap.conversations ?? []).slice(0, 10),
        }
        if (flags.json) {
            console.log(JSON.stringify(payload, null, 2))
            return
        }
        console.log(`デーモン: ${daemon.running ? `稼働中 (PID ${daemon.pid})` : "停止"}`)
        console.log(`Gemini.app: ${snap.running ? `稼働中 (PID ${snap.pid}, 前面=${snap.isActive ? "はい" : "いいえ"}, 表示="${snap.windowTitle}")` : "未起動"}`)
        const slots = Object.values(state.slots)
        if (slots.length === 0) {
            console.log("管理スロット: なし")
        } else {
            console.log("管理スロット:")
            for (const s of slots) {
                const qCount = queued.find((q) => q.work === s.work)?.files.length ?? 0
                const stLabel = STATE_JA[s.liveState] ?? s.liveState ?? "不明"
                console.log(`  - work: ${s.work} | 会話=${s.conversationId || "(未採番)"} | 状態=${stLabel}${s.missingFromSidebar ? " (一覧外)" : ""} | 単位=${s.unitTag || "-"} | 待ち=${qCount}件 | 題="${s.title || ""}"`)
            }
        }
        if (unread.length > 0) {
            console.log(`未読 report (${unread.length}件):`)
            for (const r of unread) {
                console.log(`  - ${r.name} [work: ${r.work || "不明"}] ${r.firstLine}`)
            }
        }
        return
    }

    if (subcmd === "send") {
        const work = pos[0]
        if (!work) throw new Error("work（例: a, b, c）を指定してください")
        const rawText = readInputText(pos[1], flags.text)
        const dispatchedAtMs = Date.now()
        const connector = flags.noConnector ? "" : (flags.connector ?? DEFAULT_CONNECTOR)

        // 対象会話が処理中または利用者が入力中なら、完了まで待ってから送る
        let res
        for (;;) {
            res = await dispatchPrompt(paths, {
                work,
                rawText,
                mode: flags.mode,
                unit: flags.unit,
                connector,
                restore: flags.restore,
                force: flags.force,
                addDirectNote: !flags.noFooter,
            })
            if (res.ok) break
            if (res.retryable && (res.code === "CONVERSATION_RUNNING" || res.code === "USER_ACTIVE_IN_GEMINI")) {
                await new Promise((ok) => setTimeout(ok, 2500))
                continue
            }
            if (flags.json) console.log(JSON.stringify(res, null, 2))
            else console.error(`エラー [${res.code}]: ${res.error}`)
            process.exit(1)
        }

        if (!flags.wait) {
            if (flags.json) {
                console.log(JSON.stringify(res, null, 2))
            } else {
                console.log(`送信しました: work=${res.work} (${res.action === "new" ? "新規会話" : "既存会話へ追送"}) 会話=${res.conversationId} 前面維持=${res.frontmostPreserved ? "OK" : "変化あり"}`)
            }
            return
        }

        const waited = await waitForResult(paths, {
            work: res.work,
            timeoutSec: flags.timeoutSec,
            chatFallback: flags.chatFallback,
            dispatchedAtMs,
        })
        if (flags.json) {
            console.log(JSON.stringify({ send: res, reply: waited }, null, 2))
        } else if (waited.ok) {
            console.log(`【Gemini work:${res.work} (${waited.kind === "report" ? waited.name : waited.conversationId})】`)
            console.log(waited.text)
        } else {
            console.error(`エラー [${waited.kind}]: ${waited.error}`)
            process.exit(1)
        }
        return
    }

    if (subcmd === "queue") {
        const work = pos[0]
        if (!work) throw new Error("work（例: a, b, c）を指定してください")
        const text = readInputText(pos[1], flags.text)
        const enq = enqueueMailForSlot(paths, {
            work,
            text,
            mode: flags.mode,
            unit: flags.unit,
            connector: flags.noConnector ? "" : flags.connector,
        })
        let daemonInfo = getDaemonStatus(paths)
        if (!daemonInfo.running && !flags.noAutostart) {
            daemonInfo = startBackgroundDaemonProcess(paths)
        }
        if (flags.json) {
            console.log(JSON.stringify({ ok: true, work, queued: enq, daemon: daemonInfo }, null, 2))
        } else {
            console.log(`キューに積みました: work=${work} file=${enq.name} (デーモンPID=${daemonInfo.pid ?? "未起動"})`)
        }
        return
    }

    if (subcmd === "watch") {
        const work = pos[0] || null
        const res = await waitForResult(paths, {
            work,
            timeoutSec: flags.timeoutSec,
            chatFallback: work ? flags.chatFallback : false,
        })
        if (flags.json) {
            console.log(JSON.stringify(res, null, 2))
            if (!res.ok) process.exit(1)
            return
        }
        if (!res.ok) {
            console.error(`エラー [${res.kind}]: ${res.error}`)
            process.exit(1)
        }
        const label = res.kind === "report" ? res.name : `チャット画面 (${res.conversationId})`
        console.log(`【Gemini${res.work ? ` work:${res.work}` : ""} から ${label}】`)
        console.log(res.text)
        return
    }

    if (subcmd === "read") {
        const target = pos[0] || ""
        const state = loadState(paths)
        const convId = state.slots[target]?.conversationId || target
        const res = await axRead({
            conversationId: convId,
            restore: flags.restore,
            force: flags.force,
            lockPath: paths.uiLockFile,
        })
        if (flags.json) {
            console.log(JSON.stringify(res, null, 2))
        } else if (res.ok) {
            console.log(`題: ${res.windowTitle} (${res.conversationId}) 状態=${res.busy ? "処理中" : "停止"}`)
            console.log(res.text)
        } else {
            console.error(`エラー [${res.code}]: ${res.error}`)
            process.exit(1)
        }
        return
    }

    if (subcmd === "bind") {
        const [work, rawConvId] = pos
        if (!work || !rawConvId) throw new Error("使い方: gemini-bg bind <work> <c_id> [--unit <単位>]")
        const convId = rawConvId.replace(/^sidebar\.conversation\./, "")
        const now = new Date().toISOString()
        await updateState(paths, (st) => {
            st.slots[work] = {
                ...(st.slots[work] ?? {}),
                work,
                conversationId: convId,
                unitTag: flags.unit ?? st.slots[work]?.unitTag ?? null,
                updatedAt: now,
                createdAt: st.slots[work]?.createdAt ?? now,
            }
        })
        console.log(`紐付けました: work=${work} → ${convId}${flags.unit ? ` (単位=${flags.unit})` : ""}`)
        return
    }

    if (subcmd === "reset") {
        const work = pos[0]
        if (!work && !flags.all) throw new Error("使い方: gemini-bg reset <work|--all>")
        await updateState(paths, (st) => {
            const targets = flags.all ? Object.keys(st.slots) : [work]
            const now = new Date().toISOString()
            for (const w of targets) {
                const prev = st.slots[w]
                if (prev?.conversationId) {
                    st.history.unshift({
                        work: w,
                        conversationId: prev.conversationId,
                        unitTag: prev.unitTag ?? null,
                        title: prev.title ?? "",
                        retiredAt: now,
                    })
                }
                delete st.slots[w]
            }
        })
        console.log(flags.all ? "すべてのスロットの紐付けを解除しました" : `スロット ${work} の紐付けを解除しました`)
        return
    }

    if (subcmd === "tick") {
        const out = await processQueuesOnce(paths, {
            restore: flags.restore,
            force: flags.force,
            addDirectNote: !flags.noFooter,
        })
        if (flags.json) console.log(JSON.stringify(out, null, 2))
        else console.log(`処理件数: ${out.length}`)
        return
    }

    if (subcmd === "daemon") {
        const action = pos[0] || "status"
        if (action === "run") {
            await runDaemonLoop(paths)
            return
        }
        if (action === "start") {
            const st = startBackgroundDaemonProcess(paths)
            if (flags.json) console.log(JSON.stringify(st, null, 2))
            else console.log(st.startedNow ? `デーモンを起動しました (PID ${st.pid})` : `デーモンは既に稼働中です (PID ${st.pid})`)
            return
        }
        if (action === "stop") {
            const st = await stopBackgroundDaemonProcess(paths)
            if (flags.json) console.log(JSON.stringify(st, null, 2))
            else console.log(st.stopped ? `デーモンを停止しました (PID ${st.pid})` : "デーモンは既に停止しています")
            return
        }
        if (action === "restart") {
            await stopBackgroundDaemonProcess(paths)
            const st = startBackgroundDaemonProcess(paths)
            console.log(`デーモンを再起動しました (PID ${st.pid})`)
            return
        }
        if (action === "status") {
            const st = getDaemonStatus(paths)
            if (flags.json) console.log(JSON.stringify(st, null, 2))
            else console.log(st.running ? `稼働中 (PID ${st.pid}, 開始 ${st.startedAt})` : "停止")
            return
        }
        if (action === "logs") {
            if (!existsSync(paths.daemonLogFile)) {
                console.log("ログファイルはまだありません")
                return
            }
            const lines = readFileSync(paths.daemonLogFile, "utf8").trimEnd().split("\n")
            console.log(lines.slice(-60).join("\n"))
            return
        }
        throw new Error(`不明な daemon サブコマンド: ${action}`)
    }

    if (subcmd === "launchd") {
        const action = pos[0] || "status"
        const uid = process.getuid()
        if (action === "install") {
            mkdirSync(dirname(LAUNCHD_PLIST), { recursive: true })
            const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>${LAUNCHD_LABEL}</string>
    <key>ProgramArguments</key>
    <array>
        <string>${process.execPath}</string>
        <string>${SELF}</string>
        <string>daemon</string>
        <string>run</string>
        <string>--mail-dir</string>
        <string>${paths.mailDir}</string>
    </array>
    <key>EnvironmentVariables</key>
    <dict>
        <key>BS_GEMINI_MAIL</key>
        <string>${paths.mailDir}</string>
        <key>PATH</key>
        <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    </dict>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>${paths.daemonLogFile}</string>
    <key>StandardErrorPath</key>
    <string>${paths.daemonLogFile}</string>
</dict>
</plist>
`
            await stopBackgroundDaemonProcess(paths)
            writeFileSync(LAUNCHD_PLIST, plist, "utf8")
            try { execFileSync("launchctl", ["bootout", `gui/${uid}`, LAUNCHD_PLIST], { stdio: "ignore" }) } catch {}
            execFileSync("launchctl", ["bootstrap", `gui/${uid}`, LAUNCHD_PLIST], { stdio: "inherit" })
            console.log(`LaunchAgent を登録・起動しました: ${LAUNCHD_PLIST}`)
            return
        }
        if (action === "uninstall") {
            try { execFileSync("launchctl", ["bootout", `gui/${uid}`, LAUNCHD_PLIST], { stdio: "ignore" }) } catch {}
            rmSync(LAUNCHD_PLIST, { force: true })
            await stopBackgroundDaemonProcess(paths)
            console.log(`LaunchAgent を解除しました: ${LAUNCHD_PLIST}`)
            return
        }
        if (action === "status") {
            console.log(`plist: ${existsSync(LAUNCHD_PLIST) ? `登録済み (${LAUNCHD_PLIST})` : "未登録"}`)
            const st = getDaemonStatus(paths)
            console.log(`daemon: ${st.running ? `稼働中 (PID ${st.pid})` : "停止"}`)
            return
        }
        throw new Error(`不明な launchd サブコマンド: ${action}`)
    }

    throw new Error(`不明なコマンド: ${subcmd}（gemini-bg --help を参照）`)
}

main().catch((e) => {
    console.error(`エラー: ${e.message}`)
    process.exit(1)
})
