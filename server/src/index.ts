// サーバー起動、Socket.io初期化、接続イベントの入口
import * as fs from "node:fs"
import * as http from "node:http"
import * as path from "node:path"
import express from "express"
import compression from "compression"
import { Server, type Socket } from "socket.io"
import type { CardInstance, DeckSpec, GameAction, PlayerId } from "./type"
import { MatchQueue, RoomManager, type Room } from "./roomManager"
import { pumpAi } from "./ai/runner"
import { ALL_CARDS, CARD_DB, getCard, rawLevel, viewFor } from "./logic/GameState"
import { isBackFace } from "../../shared/rules/cardFace"
import { createStartedGame, resolveDeckSpec } from "./matchSetup"
import { handleAction } from "./logic/GameEngine"
import { applyDebugBoard, type DebugBoard } from "./logic/debugBoard"
import { DECK_RECIPES } from "../../data/constants"
import { accessLogMiddleware, logSocketJoin } from "./accessLog"
import { registerAdmin } from "./admin"
import { notePresence, onlineCount } from "./onlinePresence"
import { MatchTickets } from "./matchTickets"
import { canSpectate, createSpectate, findSpectated, passphraseTable, spectateAccessOf, spectateTables } from "./spectators"
import { IMMUTABLE_CACHE, contentVersion, isCurrentVersion, isStaleWorkerRequest, scanAssetVersions, versionHtml } from "./assetVersions"
import { registerDeckOgRoutes } from "./deckOgImage"
import { ERA_REVISIONS, NO_REGULATION, banlistForEra, parseRegulation } from "../../shared/rules/regulation"
import type { BanHistory } from "../../shared/banTimeline"
import { ERAS } from "../../shared/deckEra"

const PORT = Number(process.env.PORT ?? 3000)

const app = express()
// アクセスログは express.static より前（static は該当ファイルを返した時点で後段へ進まない）
app.use(accessLogMiddleware)
app.use(compression())
// 環境変数 REDIRECTS（JSON: {"/パス":"転送先URL"}）にあるパスだけを転送する。転送先はリポジトリに置かず、
// デプロイ先の環境変数で設定する。読めない値なら転送なしで起動する（本番を落とさない）
const REDIRECTS: Record<string, string> = (() => {
    try {
        return JSON.parse(process.env.REDIRECTS ?? "{}")
    } catch {
        console.error("REDIRECTS が JSON として読めないので無視します")
        return {}
    }
})()
app.use((req, res, next) => {
    const to = REDIRECTS[req.path]
    if (to) res.redirect(302, to)
    else next()
})
// カード画像は本番ではバケットをつないだ場所から読む（docs/ops/DEPLOY_CLOUDRUN.md「旧カードの画像」）。読むたびにバケットへ行かないよう、ブラウザに7日覚えさせる
app.use("/imgs/cards", express.static(path.resolve(__dirname, "../../public/imgs/cards"), { maxAge: "7d" }))
// JS・CSS・カードデータは、中身のハッシュを版として URL に付け、ブラウザに長期キャッシュさせる（docs/ops/PERF_PLAN.md §4）。
// 本番だけ：開発中は esbuild --watch が起動後に dist を書き換えるので、起動時に数えた版で覚えさせると古い JS を掴む
const PUBLIC_DIR = path.resolve(__dirname, "../../public")
const CARDS_JSON = JSON.stringify(ALL_CARDS)
// 時代ごとの禁止・制限の一覧（#1292）。画面表示と、クライアント／AI戦 Worker の判定データ配布を兼ねる
// 改定の移り変わりと弾の発売日（年表用）。発売日の出典は公式サイトの商品一覧（2026-12-23）
const BAN_HISTORY = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../data/banHistory.json"), "utf-8")) as BanHistory
// 英語表示のデータ（docs/design/LOCALIZATION.md）。英語を選んだ画面だけが取りに来る
const I18N_DIR = path.resolve(__dirname, "../../data/i18n/en")
const ENGLISH_JSON = JSON.stringify({
    ui: {
        ...JSON.parse(fs.readFileSync(path.join(I18N_DIR, "families.json"), "utf-8")),
        ...JSON.parse(fs.readFileSync(path.join(I18N_DIR, "ui.json"), "utf-8")),
    },
    cards: JSON.parse(fs.readFileSync(path.join(I18N_DIR, "cards.json"), "utf-8")),
    messages: JSON.parse(fs.readFileSync(path.join(I18N_DIR, "messages.json"), "utf-8")),
})
const BANLIST_JSON = JSON.stringify({
    history: {
        ...BAN_HISTORY,
        cardIds: Object.fromEntries(
            [...new Set(BAN_HISTORY.revisions.flatMap((r) => [...r.banned, ...r.limit1, ...r.limit20]))].map((name) => [name, ALL_CARDS.find((c) => !isBackFace(c) && c.name === name)?.cardId]),
        ),
    },
    eras: ERAS.map((era, i) => {
        const banlist = banlistForEra(i)
        const rows = (names: string[] | undefined) =>
            (names ?? []).map((name) => ({
                name,
                cardIds: ALL_CARDS.filter((c) => !isBackFace(c) && c.name === name).map((c) => c.cardId),
            }))
        return {
            era: i,
            heading: era.heading,
            rev: ERA_REVISIONS[i],
            from: banlist?.from ?? "",
            to: banlist?.to ?? "",
            banned: rows(banlist?.banned),
            limit1: rows(banlist?.limit1),
            limit20: rows(banlist?.limit20),
        }
    }),
})
const ASSET_VERSIONS: Map<string, string> =
    process.env.NODE_ENV === "production"
        ? scanAssetVersions(PUBLIC_DIR).set("/api/cards", contentVersion(CARDS_JSON)).set("/api/banlist", contentVersion(BANLIST_JSON)).set("/api/i18n/en", contentVersion(ENGLISH_JSON))
        : new Map()
const hasCurrentVersion = (req: express.Request): boolean => isCurrentVersion(ASSET_VERSIONS, req.originalUrl.split("?")[0]!, req.query.v)
if (ASSET_VERSIONS.size > 0) {
    for (const name of ["index.html", "deck.html", "bugreport.html"]) {
        const html = versionHtml(fs.readFileSync(path.join(PUBLIC_DIR, name), "utf-8"), ASSET_VERSIONS)
        // HTML 自体は毎回確かめさせる（ここが新しい版の URL を配る入口なので、覚えさせると更新が届かない）
        app.get(name === "index.html" ? ["/", "/index.html"] : `/${name}`, (_req, res) => {
            res.set("Cache-Control", "no-cache").type("html").send(html)
        })
    }
}
// デッキ共有リンク /d/<payload> と紹介絵 /og/d/<payload>.png（#989）。express.static より前に登録する
const DECK_HTML = ASSET_VERSIONS.size > 0 ? versionHtml(fs.readFileSync(path.join(PUBLIC_DIR, "deck.html"), "utf-8"), ASSET_VERSIONS) : null
registerDeckOgRoutes(app, {
    publicDir: PUBLIC_DIR,
    deckHtml: () => DECK_HTML ?? fs.readFileSync(path.join(PUBLIC_DIR, "deck.html"), "utf-8"),
})
// デプロイ前に開いたページへは、新しい AI 戦のプログラムを渡さない（isStaleWorkerRequest）。express.static より前に登録する
app.get("/dist/aiWorker.js", (req, res, next) => {
    if (isStaleWorkerRequest(ASSET_VERSIONS, req.query.v)) return void res.status(410).set("Cache-Control", "no-store").type("text/plain").send("ページが古いため、AI 戦のプログラムを渡せません。再読み込みしてください")
    next()
})
app.use(
    express.static(PUBLIC_DIR, {
        setHeaders: (res) => {
            if (hasCurrentVersion(res.req as express.Request)) res.setHeader("Cache-Control", IMMUTABLE_CACHE)
            // 開発中は版が付かないので、毎回確かめさせる（付けないとスマホのブラウザが推測で古い JS・CSS を使い続ける）
            else if (ASSET_VERSIONS.size === 0) res.setHeader("Cache-Control", "no-cache")
        },
    }),
)
app.use("/data", express.static(path.resolve(__dirname, "../../data")))

const server = http.createServer(app)
const io = new Server(server)
const roomManager = new RoomManager()
const matchQueue = new MatchQueue()
registerAdmin(app, io, roomManager, matchQueue)
const spectate = createSpectate(io, roomManager)

// Azure App Service 等のヘルスチェック用エンドポイント
app.get("/health", (_req, res) => {
    res.json({ ok: true, rooms: roomManager.roomCount })
})

// カードマスターデータ。実体は弾ごとに分割されている（data/cards/BS0N.json）が、
// クライアントには結合済みの1配列を1リクエストで返す。
// ALL_CARDS は起動時に一度だけ読むので、ここでのI/Oは発生しない
app.get("/api/cards", (req, res) => {
    if (hasCurrentVersion(req)) res.set("Cache-Control", IMMUTABLE_CACHE)
    res.type("json").send(CARDS_JSON)
})
app.get("/api/i18n/en", (req, res) => {
    if (hasCurrentVersion(req)) res.set("Cache-Control", IMMUTABLE_CACHE)
    res.type("json").send(ENGLISH_JSON)
})
app.get("/api/banlist", (req, res) => {
    if (hasCurrentVersion(req)) res.set("Cache-Control", IMMUTABLE_CACHE)
    res.type("json").send(BANLIST_JSON)
})
// ---- 接続を張らずに相手を待つ（ランダムマッチ・合言葉ルーム） ----
// クライアントが数秒おきに問い合わせ、相手が決まったら roomId を返す。受け取った2人が socket をつないでそのルームへ join する。
// pool は待ち場所の名前で、ランダムマッチは "random"、合言葉ルームは "room:<合言葉>"、公開ルームは "pub:<id>"
const matchTickets = new MatchTickets(() => roomManager.newRoomId("match"))
app.post("/api/match/wait", express.json({ limit: "16kb" }), (req, res) => {
    const body = req.body ?? {}
    const pool = String(body.pool ?? "").slice(0, 100)
    const isPub = /^pub:[A-Za-z0-9-]{1,40}$/.test(pool)
    if (pool !== "random" && !pool.startsWith("room:") && !isPub) {
        res.status(400).json({ error: "待ち場所の指定が不正です" })
        return
    }
    // ランダムマッチは対戦の条件を使わない（古い画面が送ってきても読まない）
    const parsedRegulation = parseRegulation(pool === "random" ? undefined : body.regulation)
    if ("error" in parsedRegulation) {
        res.status(400).json({ error: parsedRegulation.error })
        return
    }
    // 並び始めるときにデッキを確かめる（相手が決まってから不正と分かると、相手だけがルームに残される）。
    // 公開ルームへ入るだけの人は選んでいないので、部屋（先に待っている人）の選択で確かめる
    if (!matchTickets.has(body.ticket)) {
        const regulation = body.joinOnly === true
            ? (matchTickets.poolRegulation(pool) ?? parsedRegulation.regulation)
            : parsedRegulation.regulation
        const resolved = resolveDeckSpec(body.deck, body.deckCards, regulation)
        if ("error" in resolved) {
            res.status(400).json({ error: resolved.error })
            return
        }
        logSocketJoin(req.headers as Record<string, unknown>, req.socket.remoteAddress, pool === "random" ? "（ランダムマッチ）" : isPub ? "（公開ルーム）" : pool.slice("room:".length))
    }
    // 公開ルーム（pub:）だけが名前の掲示と「入るだけ」を使える
    const opts = isPub
        ? {
              host: body.host ? { name: String(body.host.name ?? "").trim().slice(0, 20) || "プレイヤー" } : undefined,
              joinOnly: body.joinOnly === true,
              regulation: parsedRegulation.regulation,
          }
        : { regulation: parsedRegulation.regulation }
    const result = matchTickets.poll(body.ticket, pool, opts)
    // 同じ合言葉で対戦中の卓があれば、待ちは続けたまま観戦へ案内する（合言葉ルームは待ち合わせで入るので、join が満員になる前にここへ来る）
    const table = "ticket" in result && pool.startsWith("room:") ? passphraseTable(roomManager.list(), pool.slice("room:".length)) : null
    res.json(table ? { ...result, spectate: table.roomId } : result)
})
// ロビーの表示用（認証なし）。待ちの人数と公開ルームの一覧は接続を張らずに数秒おきに取れる
app.get("/api/lobby", (req, res) => {
    notePresence(req.query["ref"])
    res.json({ ...matchTickets.lobby(), tables: spectateTables(roomManager.list()), playing: roomManager.playingCount, online: onlineCount(io) })
})
// sendBeacon（ページを閉じるとき）からも来る
app.post("/api/match/cancel", express.json({ limit: "1kb" }), (req, res) => {
    matchTickets.cancel(req.body?.ticket)
    res.status(204).end()
})

// ブラウザの中で動く AI戦（public/src/aiWorker/）は接続を張らないので、始めた件数だけここで数える
app.post("/api/ai-start", (req, res) => {
    logSocketJoin(req.headers as Record<string, unknown>, req.socket.remoteAddress, "（AI戦）")
    res.status(204).end()
})
// 旧パスの互換維持。分割前は /data の静的配信で cards.json をそのまま返していたので、
// 古いクライアント（キャッシュ済みのJS）や外部ツールが404にならないよう同じ内容を返す。
// data/cards.json は既に存在せず、上の express.static は next() で素通りするのでここへ届く
app.get("/data/cards.json", (_req, res) => {
    res.type("json").send(CARDS_JSON)
})
// おまかせデッキの一覧。ロビーのデッキ選択が使う
app.get("/api/deck-recipes", (_req, res) => {
    // 公開していない弾のカードが入っているデッキは出さない（data/released-sets.json）
    res.json(Object.fromEntries(Object.entries(DECK_RECIPES).filter(([, r]) => Object.keys(r.cards).every((id) => CARD_DB.has(id)))))
})

// ---- お知らせ ----
// トップ画面の「お知らせ」欄が読む。実体は data/announcements.json。
//
// **かつては git log のコミットメッセージ（[release] 始まり）から作っていたが、JSONへ移した**（2026-08-09）。
// 理由は3つ:
//   1. 文面を直すのに履歴の書き換えが要る（実際に誤記を1件直せなかった）
//   2. .git が無い環境（Azureのデプロイ成果物）では常に空になる＝本番で機能しない
//   3. 開発者向けのコミット履歴と、対戦者が読む文面は目的が別
//
// クライアントとのレスポンス契約は据え置き（{date, message, hash}[]）。message は
// "[release:fix] …" の形に組み立てて返し、プレフィックスの解釈・除去は従来どおり
// クライアントの parseReleaseMessage が行う。hash はJSON由来では空文字。
const ANNOUNCEMENTS_FILE = path.resolve(__dirname, "../../data/announcements.json")
const ANNOUNCEMENT_LIMIT = 50
const ANNOUNCEMENT_CACHE_MS = 60 * 1000
const ANNOUNCEMENT_CATEGORIES = ["fix", "ui", "new", "info", "update"]
let announcementCache: { at: number; mtimeMs: number; entries: { date: string; message: string; hash: string }[] } | null = null

function readAnnouncements(): { date: string; message: string; hash: string }[] {
    let mtimeMs = 0
    try {
        mtimeMs = fs.statSync(ANNOUNCEMENTS_FILE).mtimeMs
    } catch {
        // ファイルが無い＝お知らせなし（画面には「更新情報はありません」が出る）
        return []
    }
    // 更新時刻が変わっていれば即座に読み直す（編集がすぐ画面へ反映されるように）
    if (
        announcementCache &&
        announcementCache.mtimeMs === mtimeMs &&
        Date.now() - announcementCache.at < ANNOUNCEMENT_CACHE_MS
    ) {
        return announcementCache.entries
    }
    let entries: { date: string; message: string; hash: string }[] = []
    try {
        const raw = JSON.parse(fs.readFileSync(ANNOUNCEMENTS_FILE, "utf-8")) as {
            entries?: { date?: unknown; category?: unknown; text?: unknown }[]
        }
        entries = (raw.entries ?? [])
            .filter((e) => typeof e.date === "string" && typeof e.text === "string" && e.text !== "")
            .map((e) => {
                const category = typeof e.category === "string" && ANNOUNCEMENT_CATEGORIES.includes(e.category)
                    ? e.category
                    : "update"
                return { date: String(e.date), message: `[release:${category}] ${String(e.text)}`, hash: "" }
            })
            // 新しい順。日付が同じものはファイルの並び順を保つ（安定ソート）
            .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
            .slice(0, ANNOUNCEMENT_LIMIT)
    } catch (e) {
        // 壊れたJSONで画面を落とさない。サーバーログにだけ残す
        console.error("data/announcements.json の読み込みに失敗しました:", e)
        entries = []
    }
    announcementCache = { at: Date.now(), mtimeMs, entries }
    return entries
}

// パスは歴史的に /api/changelog のまま（クライアントが参照しているため変えない）
app.get("/api/changelog", (_req, res) => {
    res.json(readAnnouncements())
})

// 30秒おきに取っていた古いタブ向け。いまの画面はロビーの返事の online を使う
app.get("/api/online", (_req, res) => {
    res.json({ count: onlineCount(io) })
})

// ---- バグ報告フォーム ----
// ファイルは /api/bug-reports で直近の報告を見るためのもの（Cloud Run ではデプロイで消える。正本はログ）
const BUG_REPORT_DIR = process.env.BUG_REPORT_DIR || path.resolve(__dirname, "../../data")
const BUG_REPORT_FILE = path.join(BUG_REPORT_DIR, "bug-reports.jsonl")
const BUG_CATEGORIES = ["対戦（ルール・効果）", "対戦（画面・操作）", "デッキビルダー", "その他"]

// 素朴なレート制限（IPごとに1分5件まで）
const bugReportHits = new Map<string, number[]>()
function bugReportAllowed(ip: string): boolean {
    const now = Date.now()
    const hits = (bugReportHits.get(ip) ?? []).filter((t) => now - t < 60_000)
    if (hits.length >= 5) return false
    hits.push(now)
    bugReportHits.set(ip, hits)
    return true
}

// クライアントから送られた画面状況（任意）。長さを切り詰めて保存する
function sanitizeClientContext(raw: unknown): Record<string, unknown> | undefined {
    if (!raw || typeof raw !== "object") return undefined
    const c = raw as Record<string, unknown>
    const out: Record<string, unknown> = {}
    if (typeof c.phase === "string") out.phase = c.phase.slice(0, 32)
    if (typeof c.turn === "number" && Number.isFinite(c.turn)) out.turn = c.turn
    if (typeof c.uiMode === "string") out.uiMode = c.uiMode.slice(0, 32)
    if (typeof c.lastError === "string" && c.lastError !== "") out.lastError = c.lastError.slice(0, 300)
    return Object.keys(out).length > 0 ? out : undefined
}

// スピリット／ネクサス1体を1行の文字列にする（"BS01-001 花丸ガンダーラ Lv2 コア3 疲労"）
function describeInstance(inst: CardInstance): string {
    let name = inst.cardId
    try {
        name = `${inst.cardId} ${getCard(inst.cardId).name}`
    } catch {
        // 未知の cardId（データ差し替え中など）は ID のみ
    }
    const parts = [name, `Lv${rawLevel(inst)}`, `コア${inst.cores}`]
    if (inst.isRested) parts.push("疲労")
    if (inst.tempBpBuff !== 0) parts.push(`BP${inst.tempBpBuff > 0 ? "+" : ""}${inst.tempBpBuff}`)
    return parts.join(" ")
}

// cardId 配列を「ID 名前」の配列にする（手札・トラッシュ・手元）
function describeCards(cardIds: string[]): string[] {
    return cardIds.map((cardId) => {
        try {
            return `${cardId} ${getCard(cardId).name}`
        } catch {
            return cardId
        }
    })
}

// gameId から進行中の対戦を引いて、バグ調査に使う盤面サマリとログ末尾を作る。
// 相手の手札・デッキも含める（サーバー内のみに保存する調査用データで、配信はしない）
function buildGameAttachment(gameId: string): Record<string, unknown> | null {
    const room = roomManager.findByGameId(gameId)
    const state = room?.game
    if (!state) return null
    const players: Record<string, unknown> = {}
    for (const pid of ["p1", "p2"] as const) {
        const p = state.players[pid]
        players[pid] = {
            name: p.name,
            life: p.life,
            reserve: p.reserve,
            trashCores: p.trashCores,
            deckCount: p.deck.length,
            hand: describeCards(p.hand),
            spirits: p.field.spirits.map(describeInstance),
            ultimates: p.field.ultimates.map(describeInstance),
            nexuses: p.field.nexuses.map(describeInstance),
            grandwalkers: p.field.grandwalkers.map(describeInstance),
            creationStones: p.field.creationStones.map(describeInstance),
            tegamoto: describeCards(p.tegamoto),
            tegamotoFaceDown: describeCards(p.tegamotoFaceDown),
            kimeraCards: describeCards(p.kimeraCards),
            trashCards: describeCards(p.trashCards.slice(-20)), // 全部は多すぎるので直近20枚
        }
    }
    return {
        gameId: state.gameId,
        roomId: room.roomId,
        turn: state.turn,
        turnPlayer: state.turnPlayer,
        phase: state.phase,
        priorityPlayer: state.priorityPlayer,
        isFlashTiming: state.isFlashTiming,
        battle: state.battle,
        pendingChoice: state.pendingChoice,
        winner: state.winner,
        players,
        logTail: state.log.slice(-200), // 全文ではなく末尾200行（jsonl 1行が肥大しすぎないように）
    }
}

app.post("/api/bug-report", express.json({ limit: "32kb" }), (req, res) => {
    const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "unknown").split(",")[0] ?? "unknown"
    if (!bugReportAllowed(ip)) {
        res.status(429).json({ ok: false, error: "送信が多すぎます。しばらく待ってから再送してください" })
        return
    }
    const body = req.body ?? {}
    const category = String(body.category ?? "")
    const summary = String(body.summary ?? "").trim()
    const detail = String(body.detail ?? "").trim()
    const contact = String(body.contact ?? "").trim()
    if (!BUG_CATEGORIES.includes(category)) {
        res.status(400).json({ ok: false, error: "カテゴリが不正です" })
        return
    }
    if (summary.length === 0 || summary.length > 100) {
        res.status(400).json({ ok: false, error: "概要は1〜100文字で入力してください" })
        return
    }
    if (detail.length === 0 || detail.length > 4000) {
        res.status(400).json({ ok: false, error: "詳細は1〜4000文字で入力してください" })
        return
    }
    if (contact.length > 200) {
        res.status(400).json({ ok: false, error: "連絡先が長すぎます" })
        return
    }
    // 対戦中からの報告（任意）。gameId が一致する対戦が生きていればサーバー側でログと盤面を添付する。
    // 一致しない・すでに解散済みの場合は attachedGame を付けずに受理する（報告自体は失敗させない）
    const gameId = String(body.gameId ?? "").slice(0, 100)
    const you = body.you === "p1" || body.you === "p2" ? (body.you as PlayerId) : undefined
    const clientContext = sanitizeClientContext(body.clientContext)
    const attachedGame = gameId !== "" ? buildGameAttachment(gameId) : null

    const entry = {
        ts: new Date().toISOString(),
        category,
        summary,
        detail,
        contact: contact || undefined,
        ua: String(req.headers["user-agent"] ?? "").slice(0, 300),
        gameId: gameId || undefined,
        you,
        clientContext,
        attachedGame: attachedGame ?? undefined,
        attachError: gameId !== "" && !attachedGame ? "該当する対戦が見つかりませんでした（終了済み・再起動後など）" : undefined,
    }
    // Cloud Run のディスクはデプロイで消えるので、Cloud Logging に残るログを正本にする（1行のJSONは構造化ログとして取り込まれる）。
    // 読み方は docs/ops/DEPLOY_CLOUDRUN.md §4.3
    console.log(JSON.stringify({
        severity: "NOTICE",
        message: `バグ報告を受信: [${category}] ${summary}${attachedGame ? "（対戦ログ添付あり）" : ""}`,
        bugReport: entry,
    }))
    try {
        fs.mkdirSync(BUG_REPORT_DIR, { recursive: true })
        fs.appendFileSync(BUG_REPORT_FILE, JSON.stringify(entry) + "\n")
    } catch (e) {
        console.error("バグ報告の保存に失敗:", e)
        res.status(500).json({ ok: false, error: "保存に失敗しました。時間をおいて再送してください" })
        return
    }
    res.json({ ok: true })
})

// 報告の閲覧（管理用。環境変数 BUG_REPORT_KEY を設定し ?key= で一致したときのみ）
app.get("/api/bug-reports", (req, res) => {
    const key = process.env.BUG_REPORT_KEY
    if (!key || req.query.key !== key) {
        res.status(404).end()
        return
    }
    let lines: string[] = []
    try {
        lines = fs.readFileSync(BUG_REPORT_FILE, "utf-8").trim().split("\n").filter((l) => l !== "")
    } catch {
        // ファイル未作成＝報告0件
    }
    res.json({ ok: true, count: lines.length, reports: lines.map((l) => JSON.parse(l)) })
})

// デバッグ用の盤面差し替えを有効にするか（2026-08-16 ユーザー判断：**ローカル実行時だけ**）。
// Azure App Service は WEBSITE_SITE_NAME、Cloud Run は K_SERVICE を必ず設定するので、どちらも無いときだけ受け付ける
// （Cloud Run へ移った後も WEBSITE_SITE_NAME だけを見ていて、本番で有効になっていた）。
// 明示的に切り替えたいときは BS_DEBUG_TOOLS=1 / 0
const DEBUG_TOOLS =
    process.env.BS_DEBUG_TOOLS === "1" ||
    (process.env.BS_DEBUG_TOOLS !== "0" && !process.env.WEBSITE_SITE_NAME && !process.env.K_SERVICE)

// クライアントが「デバッグ機能を出してよいか」を判定するために叩く
app.get("/api/debug/enabled", (_req, res) => {
    res.json({ enabled: DEBUG_TOOLS })
})

// 進行中の対戦の盤面を、指定した内容で差し替える。
// 対戦画面は既存のものをそのまま使い、ここでは状態だけを入れ替えて通常の配信に載せる
app.post("/api/debug/setup", express.json({ limit: "256kb" }), (req, res) => {
    if (!DEBUG_TOOLS) {
        res.status(403).json({ ok: false, error: "デバッグ機能はこのサーバーでは無効です" })
        return
    }
    const body = req.body as { roomId?: unknown; board?: unknown }
    const roomId = typeof body.roomId === "string" ? body.roomId : ""
    if (roomId === "") {
        res.status(400).json({ ok: false, error: "roomId を指定してください" })
        return
    }
    const room = roomManager.getRoom(roomId)
    if (!room) {
        res.status(404).json({ ok: false, error: `ルームが見つかりません: ${roomId}` })
        return
    }
    if (!room.game) {
        res.status(409).json({ ok: false, error: "対戦がまだ始まっていません（2人揃ってから実行してください）" })
        return
    }
    const debugBoard = (body.board ?? {}) as DebugBoard
    const error = applyDebugBoard(room.game, debugBoard)
    if (error) {
        res.status(400).json({ ok: false, error })
        return
    }
    if ((debugBoard.debugCards?.length ?? 0) > 0) {
        for (const pid of ["p1", "p2"] as const) {
            const player = room.players[pid]
            if (player?.connected) io.to(player.socketId).emit("debugCards", debugBoard.debugCards)
        }
    }
    broadcastState(room)
    res.json({ ok: true })
})

// 両プレイヤーへそれぞれの視点の状態を送信する。
// AI戦のルームなら、配信のあとに AI が打てる手を打ち切るまで進める（1手ごとに再びここへ戻る）
function broadcastState(room: Room): void {
    if (!room.game) return
    room.lastActivityAt = Date.now()
    for (const pid of ["p1", "p2"] as const) {
        const player = room.players[pid]
        if (player?.connected) {
            io.to(player.socketId).emit("state", viewFor(room.game, { kind: "player", pid }))
        }
    }
    spectate.broadcast(room)
    if (room.ai) {
        // 二重起動は pumpAi 側が防ぐ（同じ GameState で走っている間は何もせず戻る）
        pumpAi(room.game, room.ai.pid, {
            isActive: () => roomManager.getRoom(room.roomId) !== null,
            onStateChanged: () => broadcastState(room),
            onGiveUp: (message, stack) => console.warn(`[AI] ${room.roomId}: ${message}${stack !== undefined ? `\n${stack}` : ""}`),
        })
    }
}

// 2人そろったルームで対戦を開始する。合言葉ルーム・ランダムマッチ・AI戦の共通処理
function startGame(room: Room): void {
    const p1 = room.players.p1
    const p2 = room.players.p2
    if (!p1 || !p2 || room.game) return
    room.game = createStartedGame(room.roomId, { p1: p1.name, p2: p2.name }, { p1: p1.deck, p2: p2.deck })
    broadcastState(room)
}

// 待機中の全員へ現在の待ち人数を配信する
function broadcastQueueSize(): void {
    for (const entry of matchQueue.list()) {
        io.to(entry.socketId).emit("matchWaiting", { waiting: matchQueue.size })
    }
}

// 待機列の先頭2人でルームを作って対戦を始める。
// 取り出した相手がすでに切断していた場合は、その人だけ捨ててもう一方を列の先頭へ戻す
function tryMatch(): void {
    for (;;) {
        const pair = matchQueue.takePair()
        if (!pair) return
        const sockets = pair.map((entry) => io.sockets.sockets.get(entry.socketId))
        const aliveIndex = sockets.map((s, i) => (s ? i : -1)).filter((i) => i >= 0)
        if (aliveIndex.length < 2) {
            // 生き残っている側だけ列へ戻して、次のマッチを待たせる
            for (const i of aliveIndex) matchQueue.add(pair[i]!)
            broadcastQueueSize()
            if (aliveIndex.length === 0) continue
            return
        }
        const roomId = roomManager.newRoomId("match")
        pair.forEach((entry, i) => {
            const socket = sockets[i]
            if (!socket) return
            const result = roomManager.join(roomId, entry.socketId, entry.name, entry.deck, entry.playerRef, NO_REGULATION, { kind: "anyone" })
            if (!("room" in result)) return
            spectate.leave(socket.id)
            socket.join(roomId)
            socket.emit("matchFound", { roomId })
            socket.emit("joined", { playerId: result.playerId, roomId })
        })
        broadcastQueueSize()
        const room = roomManager.getRoom(roomId)
        if (room) startGame(room)
        return
    }
}

// ---- メモリの記録 ----
// 1分ごとに内訳を出す（heap＝対戦やカードなど Node の中、ほか＝画像の作業用など Node の外）。本番が固まったとき、外からは何が増えたか分からなかった（2026-12-27）
setInterval(() => {
    const m = process.memoryUsage()
    const mb = (n: number): number => Math.round(n / 1048576)
    console.log(`#MEMORY\trss=${mb(m.rss)}\theap=${mb(m.heapUsed)}/${mb(m.heapTotal)}\texternal=${mb(m.external)}\trooms=${roomManager.list().length}\tsockets=${io.sockets.sockets.size}`)
}, 60_000).unref()

// ---- 放置接続の切断 ----
// Cloud Run は WebSocket が1本でも張られている間ずっと課金されるので、ロビーや結果画面の
// タブ放置で無料枠が尽きる（docs/ops/DEPLOY_CLOUDRUN.md §5）。対戦していない状態が続いた接続を切る。
// クライアントは次の操作で黙って再接続する（ロビーの状態はクライアントにしか無いので失うものは無い）
const IDLE_DISCONNECT_MS = Number(process.env.IDLE_DISCONNECT_MS ?? 15 * 60 * 1000)
const idleSince = new Map<string, number>()
const ROOM_IDLE_MS = Number(process.env.ROOM_IDLE_MS ?? 20 * 60 * 1000)
// 人間が全員切れた対局を残しておく時間。全員が切れるとインスタンス自体が15分ほどで止まり部屋ごと消えるので、それより長くしても意味がない
const RESUME_GRACE_MS = Number(process.env.RESUME_GRACE_MS ?? 15 * 60 * 1000)

// 待機列に並んでいる・ルームで相手を待っている・決着前で相手も接続中の対局（の観戦）、のどれかなら対戦中
function isPlaying(socketId: string): boolean {
    if (matchQueue.has(socketId)) return true
    const room = roomManager.findBySocket(socketId)?.room ?? findSpectated(roomManager.list(), socketId)
    if (!room) return false
    const { game, players } = room
    if (!game) return true
    if (game.winner) return false
    return (["p1", "p2"] as const).every((pid) => players[pid]?.connected === true)
}

setInterval(() => {
    const now = Date.now()
    for (const socket of io.sockets.sockets.values()) {
        if (isPlaying(socket.id)) {
            idleSince.delete(socket.id)
            continue
        }
        const since = idleSince.get(socket.id)
        if (since === undefined) idleSince.set(socket.id, now)
        else if (now - since >= IDLE_DISCONNECT_MS) socket.disconnect(true)
    }
    // 決着前のまま誰も操作しない対局は、接続を切って課金を止める（2026-11-13 ユーザー決定：20分）。
    // 席は残るので、戻ってきて操作すればクライアントが繋ぎ直して続きから遊べる
    for (const room of roomManager.list()) {
        if (!room.game || room.game.winner || now - (room.lastActivityAt ?? now) < ROOM_IDLE_MS) continue
        for (const pid of ["p1", "p2"] as const) {
            const player = room.players[pid]
            if (!player?.connected || player.isAi) continue
            io.to(player.socketId).emit("errorMessage", "しばらく操作が無かったため接続を切りました。画面を操作すると続きから再開します")
            io.sockets.sockets.get(player.socketId)?.disconnect(true)
        }
    }
    spectate.sweep()
    roomManager.sweepAbandoned(now, RESUME_GRACE_MS)
}, Math.min(60_000, IDLE_DISCONNECT_MS)).unref()

io.on("connection", (socket: Socket) => {
    socket.on("disconnect", () => idleSince.delete(socket.id))
    const givenRef: unknown = socket.handshake.auth?.["playerRef"]
    const playerRef = typeof givenRef === "string" && givenRef.length >= 16 && givenRef.length <= 64 ? givenRef : undefined

    spectate.attach(socket, playerRef)

    // 接続が切れて繋ぎ直したクライアントが、決着前の対局の席に戻る
    socket.on("resume", () => {
        const found = playerRef === undefined ? null : roomManager.resume(playerRef, socket.id)
        if (!found) {
            socket.emit("resumeFailed")
            return
        }
        if (found.replaced) io.sockets.sockets.get(found.replaced)?.disconnect(true)
        socket.join(found.room.roomId)
        const other = found.room.players[found.playerId === "p1" ? "p2" : "p1"]
        if (other?.connected && !other.isAi) io.to(other.socketId).emit("opponentBack")
        broadcastState(found.room)
        if (found.room.spectators.size > 0) {
            spectate.notifySeat(found.room, found.playerId)
            spectate.notice(found.room, `${found.room.players[found.playerId]!.name}が戻りました`)
        }
    })
    socket.on(
        "join",
        (payload: {
            roomId?: string
            name?: string
            deck?: string
            deckCards?: Record<string, number>
            regulation?: unknown
        }) => {
            const roomId = String(payload.roomId || "room1")
            const name = String(payload.name || "プレイヤー")
            // /api/match/wait で相手が決まって入ってくる分は、待ち始めたときに記録済み
            if (!roomId.startsWith("match-")) {
                logSocketJoin(
                    socket.handshake.headers as Record<string, unknown>,
                    socket.handshake.address,
                    roomId,
                )
            }

            const parsedRegulation = parseRegulation(payload.regulation)
            if ("error" in parsedRegulation) {
                socket.emit("errorMessage", parsedRegulation.error)
                return
            }
            // 部屋の禁止・制限は作った人の選択。待ち合わせで決まった部屋・既にある部屋はその選択で確かめ、
            // 後から入る人が送ってきた選択は使わない（公開ルームの客は選んでいないため）
            const regulation =
                matchTickets.regulationForRoom(roomId) ??
                roomManager.getRoom(roomId)?.regulation ??
                parsedRegulation.regulation
            const resolved = resolveDeckSpec(payload.deck, payload.deckCards, regulation)
            if ("error" in resolved) {
                socket.emit("errorMessage", resolved.error)
                return
            }
            const deckSpec: DeckSpec = resolved.deck

            const access = spectateAccessOf(matchTickets.poolForRoom(roomId), roomId)
            const result = roomManager.join(roomId, socket.id, name, deckSpec, playerRef, regulation, access)
            if ("error" in result) {
                if (result.full && canSpectate(result.full)) socket.emit("roomFull", { roomId, canSpectate: true })
                else socket.emit("errorMessage", result.error)
                return
            }
            // 2回目の「対戦ルームに入る」は参加の取り消し（同じ人が両方の席に座るのを防ぐ）。
            // クライアントは joinCancelled を受けたら待機表示を消してロビーに戻す
            if ("cancelled" in result) {
                socket.leave(roomId)
                socket.emit("joinCancelled", { roomId })
                socket.emit("errorMessage", "ルームへの参加を取り消しました")
                return
            }

            const { room, playerId } = result
            // ランダムマッチで待っている最中に合言葉ルームへ座ったら、待機は取り消す。
            // **両方に居させると壊れる**：後からマッチが成立すると同じ socket が2つのルームに座り、
            // findBySocket が返すルームが不定になって action がどちらの対戦に届くか分からなくなる。
            // 席の確保に成功したここで外す（デッキ不正などで参加に失敗したときは待機を続けさせる）
            if (matchQueue.remove(socket.id)) {
                socket.emit("matchCancelled", {})
                broadcastQueueSize()
            }
            spectate.leave(socket.id)
            socket.join(roomId)
            socket.emit("joined", { playerId, roomId })

            // 2人そろったらゲーム開始
            startGame(room)
        },
    )

    // ---- ランダムマッチ ----
    // 合言葉を決めずに待機列へ並び、先に待っていた2人から順に対戦が始まる。
    // 「対戦ルームに入る」と同じく**2回目の送信は取り消し**として扱う（join のトグルと揃える）
    socket.on(
        "randomMatch",
        (payload: { name?: string; deck?: string; deckCards?: Record<string, number> }) => {
            if (matchQueue.has(socket.id)) {
                matchQueue.remove(socket.id)
                socket.emit("matchCancelled", {})
                broadcastQueueSize()
                return
            }
            if (roomManager.findBySocket(socket.id)) {
                socket.emit("errorMessage", "すでに対戦に参加しています")
                return
            }
            const resolved = resolveDeckSpec(payload?.deck, payload?.deckCards, NO_REGULATION)
            if ("error" in resolved) {
                socket.emit("errorMessage", resolved.error)
                return
            }
            const name = String(payload?.name || "プレイヤー")
            logSocketJoin(
                socket.handshake.headers as Record<string, unknown>,
                socket.handshake.address,
                "（ランダムマッチ）",
            )
            matchQueue.add({
                socketId: socket.id,
                name,
                deck: resolved.deck,
                ...(playerRef !== undefined && { playerRef }),
            })
            socket.emit("matchQueued", { waiting: matchQueue.size })
            broadcastQueueSize()
            tryMatch()
        },
    )

    // 待機の取り消し（画面の「やめる」から。二重送信のトグルとは別に明示の口を用意する）
    socket.on("cancelRandomMatch", () => {
        if (!matchQueue.remove(socket.id)) return
        socket.emit("matchCancelled", {})
        broadcastQueueSize()
    })

    // ---- AI戦 ----
    // 自分のデッキと**AIのデッキ**の両方を指定して、その場で1人用の対戦を始める。
    // AI は p2 に座り、人間が1手打つたびにサーバー側で打ち返す（server/src/ai/）
    socket.on(
        "startAi",
        (payload: {
            name?: string
            deck?: string
            deckCards?: Record<string, number>
            aiName?: string
            aiDeck?: string
            aiDeckCards?: Record<string, number>
            regulation?: unknown
        }) => {
            if (roomManager.findBySocket(socket.id)) {
                socket.emit("errorMessage", "すでに対戦に参加しています")
                return
            }
            // ランダムマッチを待っている最中に AI戦を選んだら、待機は取り消す
            if (matchQueue.remove(socket.id)) {
                socket.emit("matchCancelled", {})
                broadcastQueueSize()
            }
            const parsedRegulation = parseRegulation(payload?.regulation)
            if ("error" in parsedRegulation) {
                socket.emit("errorMessage", parsedRegulation.error)
                return
            }
            const mine = resolveDeckSpec(payload?.deck, payload?.deckCards, parsedRegulation.regulation)
            if ("error" in mine) {
                socket.emit("errorMessage", mine.error)
                return
            }
            const theirs = resolveDeckSpec(payload?.aiDeck, payload?.aiDeckCards, parsedRegulation.regulation)
            if ("error" in theirs) {
                socket.emit("errorMessage", `AIの${theirs.error}`)
                return
            }
            const name = String(payload?.name || "プレイヤー")
            const aiName = String(payload?.aiName || "AI").slice(0, 20)
            logSocketJoin(
                socket.handshake.headers as Record<string, unknown>,
                socket.handshake.address,
                "（AI戦）",
            )
            spectate.leave(socket.id)
            const { room, playerId } = roomManager.createAiRoom(
                socket.id,
                name,
                mine.deck,
                aiName,
                theirs.deck,
                playerRef,
                parsedRegulation.regulation,
            )
            socket.join(room.roomId)
            socket.emit("joined", { playerId, roomId: room.roomId })
            startGame(room)
        },
    )

    socket.on("action", (action: GameAction) => {
        const found = roomManager.findBySocket(socket.id)
        if (!found || !found.room.game) {
            socket.emit("errorMessage", "ゲームが開始されていません")
            return
        }
        const error = handleAction(found.room.game, found.playerId, action)
        if (error) {
            socket.emit("errorMessage", error)
        } else if (action.type !== "setOracleMode") {
            // 設定はどの画面にも見えない。盤面を配ると、選んでいる途中の支払いや対象が両者の画面で消える
            broadcastState(found.room)
        }
    })

    socket.on("disconnect", () => {
        // 待機列に並んだまま閉じられた場合は列から外す（幽霊が先頭に残るとマッチが1回空振りする）
        if (matchQueue.remove(socket.id)) broadcastQueueSize()
        const found = roomManager.leave(socket.id)
        if (found) {
            const other: PlayerId = found.playerId === "p1" ? "p2" : "p1"
            const otherPlayer = found.room.players[other]
            if (otherPlayer?.connected) {
                io.to(otherPlayer.socketId).emit("opponentLeft")
            }
            if (!found.room.game?.winner) spectate.notice(found.room, `${found.room.players[found.playerId]!.name}の接続が切れました（しばらくは戻れます）`)
        }
    })
})

server.listen(PORT, process.env.HOST, () => { // HOST 未指定なら全インターフェース（撮影用は 127.0.0.1 に絞る）
    console.log(`bs_web server: http://localhost:${PORT}`)
})
