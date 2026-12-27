// デッキ共有リンク（/d/<payload>）の紹介絵（OG画像）と、og: を差し込んだ deck.html の配信（#989）
// Discord 等に貼られたとき、紹介文の代わりにカード画像を並べた絵（1200×630）が出るようにする。
// 旧カードの絵も出す。応答には X-Robots-Tag: noindex を付ける（#989 追記でも維持が決まっている）。
// 対戦画面・デッキビルダーの表示は変えない。payload は #d= と同じ encodeDeckString の出力で、
// サーバーには何も保存しない（同じ payload は同じ絵なので immutable キャッシュ＋メモリに数十件）
import { spawn } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"
import type express from "express"
import { decodeDeckString } from "../../public/src/deck/logic/deckLink"
import { ALL_CARDS } from "./logic/GameState"
import type { CardData, CardType, Color } from "./type"
import { CARD_TYPE_LABELS, COLOR_LABELS } from "../../data/constants"

const BASE_OG_WIDTH = 1200
const BASE_OG_HEIGHT = 630
const BASE_SHARE_WIDTH = 1200
const BASE_SHARE_HEIGHT = 760
const SHARE_FOOTER_HEIGHT = 130
// Discord 等で拡大表示しても効果文が読めるよう 3 倍解像度で描く（lg 360px に収まる最大倍率。比率・配置は 1200×630 / 1200×760 のまま）
const IMAGE_SCALE = 3
export const OG_WIDTH = BASE_OG_WIDTH * IMAGE_SCALE
export const OG_HEIGHT = BASE_OG_HEIGHT * IMAGE_SCALE
export const SHARE_WIDTH = BASE_SHARE_WIDTH * IMAGE_SCALE
export const SHARE_HEIGHT = BASE_SHARE_HEIGHT * IMAGE_SCALE
const SITE_ORIGIN = "https://bs-web-battle.app"
// payload は「版.」＋base64url。形が違うもの・長すぎるものは絵を作らず 404（細工した URL で重い生成をさせない）
const PAYLOAD_RE = /^[12]\.[A-Za-z0-9_-]+$/
const MAX_PAYLOAD_LENGTH = 8192
const MAX_KINDS = 120

const CARD_BY_ID = new Map(ALL_CARDS.map((c) => [c.cardId, c]))

// 種類ごとの列の並びと色帯（#917 モック deck-v3 と同じ）
const TYPE_ORDER: (CardType | "other")[] = ["spirit", "ultimate", "brave", "magic", "nexus", "other"]
const TYPE_BAND: Record<CardType | "other", { label: string; color: string }> = {
    spirit: { label: CARD_TYPE_LABELS.spirit, color: "#d64541" },
    ultimate: { label: CARD_TYPE_LABELS.ultimate, color: "#c99700" },
    brave: { label: CARD_TYPE_LABELS.brave, color: "#7b61c9" },
    magic: { label: CARD_TYPE_LABELS.magic, color: "#2f6fd0" },
    nexus: { label: CARD_TYPE_LABELS.nexus, color: "#2e9e62" },
    other: { label: "その他", color: "#777777" },
}

const COLOR_HEX: Record<Color, string> = {
    red: "#ef4444",
    purple: "#a855f7",
    green: "#22c55e",
    white: "#e5e7eb",
    yellow: "#eab308",
    blue: "#3b82f6",
}

interface OgCard {
    cardId: string
    name: string
    type: CardType | "other"
    cost: number
    colors: Color[]
    count: number
    known: boolean
}

function isValidPayload(payload: string): boolean {
    return payload.length <= MAX_PAYLOAD_LENGTH && PAYLOAD_RE.test(payload)
}

// payload の先頭デッキを、種類→コスト→cardId 順のカード一覧にする。読めなければ null
async function readDeck(payload: string): Promise<{ name: string; cards: OgCard[]; total: number } | null> {
    if (!isValidPayload(payload)) return null
    let entries
    try {
        entries = await decodeDeckString(payload)
    } catch {
        return null
    }
    const deck = entries[0]
    if (!deck) return null
    const cards: OgCard[] = []
    let total = 0
    for (const [cardId, count] of Object.entries(deck.cards)) {
        if (!Number.isFinite(count) || count <= 0) continue
        const n = Math.min(Math.floor(count), 999)
        total += n
        const card: CardData | undefined = CARD_BY_ID.get(cardId)
        cards.push(
            card
                ? { cardId, name: card.name, type: card.type, cost: card.cost, colors: card.colors, count: n, known: true }
                : { cardId, name: cardId, type: "other", cost: 0, colors: [], count: n, known: false },
        )
    }
    cards.sort(
        (a, b) =>
            TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.cost - b.cost || a.cardId.localeCompare(b.cardId),
    )
    return { name: deck.name, cards: cards.slice(0, MAX_KINDS), total }
}

function escapeXml(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

// 文字幅のざっくり見積もり（全角＝fontSize、半角＝その半分強）で、収まる長さに切り詰める
function truncate(text: string, maxWidth: number, fontSize: number): string {
    let width = 0
    let out = ""
    for (const ch of text) {
        const w = (ch.codePointAt(0) ?? 0) > 0xff ? fontSize : fontSize * 0.55
        if (width + w > maxWidth) return out + "…"
        width += w
        out += ch
    }
    return out
}

const FONT = "'Noto Sans CJK JP','Hiragino Kaku Gothic ProN',sans-serif"

interface PlacedCard extends OgCard {
    x: number
    y: number
}

interface Layout {
    cardW: number
    cardH: number
    labelH: number
    columns: { type: CardType | "other"; x: number; width: number; total: number; cards: PlacedCard[] }[]
}

// 種類ごとの列を横に並べる配置を決める。カード幅を大きい方から試し、高さと横幅に収まる最大のものを選ぶ
function layout(cards: OgCard[], width = BASE_OG_WIDTH, availBottom = BASE_OG_HEIGHT - 14): Layout {
    const marginX = 16
    const top = 66 // 黒帯（54）＋余白
    const availW = width - marginX * 2
    const availH = availBottom - top
    const bandH = 30
    const groups = TYPE_ORDER.map((type) => ({ type, cards: cards.filter((c) => c.type === type) })).filter(
        (g) => g.cards.length > 0,
    )
    for (let cardW = 116; cardW >= 44; cardW -= 2) {
        const cardH = Math.round(cardW * 1.4)
        const labelH = cardW >= 60 ? 18 : 14
        const rowH = cardH + labelH + 8
        const maxRows = Math.floor((availH - bandH - 8 + 8) / rowH)
        if (maxRows < 1) continue
        const cols = groups.map((g) => {
            const perRow = Math.ceil(g.cards.length / maxRows)
            return { ...g, perRow, width: perRow * cardW + (perRow - 1) * 8 }
        })
        const totalW = cols.reduce((s, c) => s + c.width, 0) + 12 * Math.max(0, cols.length - 1)
        if (totalW > availW) continue
        let x = marginX + Math.floor((availW - totalW) / 2)
        const columns = cols.map((col) => {
            const placed = col.cards.map((card, i) => ({
                ...card,
                x: x + (i % col.perRow) * (cardW + 8),
                y: top + bandH + 8 + Math.floor(i / col.perRow) * rowH,
            }))
            const out = {
                type: col.type,
                x,
                width: col.width,
                total: col.cards.reduce((s, c) => s + c.count, 0),
                cards: placed,
            }
            x += col.width + 12
            return out
        })
        return { cardW, cardH, labelH, columns }
    }
    // ここへ来るのは種類が極端に多いときだけ。最小幅で左から詰める（はみ出した分は絵の外）
    return layout(cards.slice(0, 60), width, availBottom)
}

// 共有画像の下部（コストごとの枚数棒グラフ＋色の内訳）の SVG 部品（#917）
function buildStatsFooterSvg(cards: OgCard[], total: number, width: number, topY: number): string {
    const marginX = 20
    let maxCost = 7
    for (const c of cards) {
        if (c.known && c.cost > maxCost) maxCost = c.cost
    }
    const byCost = new Array<number>(maxCost + 1).fill(0)
    const byColor = new Map<string, { colors: Color[]; count: number }>()
    for (const c of cards) {
        if (c.known) byCost[c.cost] = (byCost[c.cost] ?? 0) + c.count
        const key = c.colors.length > 0 ? c.colors.join("/") : "unknown"
        const prev = byColor.get(key)
        byColor.set(key, { colors: c.colors, count: (prev?.count ?? 0) + c.count })
    }
    const colorRows = [...byColor.values()].sort((a, b) => b.count - a.count)
    const peak = Math.max(1, ...byCost)

    // 左側：コスト棒グラフ（x = 20..730）
    const chartX = marginX
    const chartW = 710
    const barTop = topY + 36
    const barMaxH = 60
    const gap = 6
    const barW = Math.floor((chartW - gap * (byCost.length - 1)) / byCost.length)
    const bars = byCost
        .map((n, cost) => {
            const x = chartX + cost * (barW + gap)
            const h = n === 0 ? 0 : Math.max(4, Math.round((n / peak) * barMaxH))
            const y = barTop + (barMaxH - h)
            const fill = n > 0 && n === peak ? "#d99b00" : "#3e7bdb"
            const countText =
                n > 0
                    ? `<text x="${x + barW / 2}" y="${y - 4}" font-family="${FONT}" font-size="11" font-weight="bold" fill="#222222" text-anchor="middle">${n}</text>`
                    : ""
            return (
                `<rect x="${x}" y="${barTop}" width="${barW}" height="${barMaxH}" rx="4" fill="#f1f3f7"/>` +
                (h > 0 ? `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${fill}"/>` : "") +
                countText +
                `<text x="${x + barW / 2}" y="${barTop + barMaxH + 16}" font-family="${FONT}" font-size="12" fill="#555555" text-anchor="middle">${cost}</text>`
            )
        })
        .join("")

    // 右側：色の内訳（x = 760..1180）
    const colorX = 760
    const colorW = width - colorX - marginX
    const stackY = topY + 34
    const stackH = 18
    const defs: string[] = [`<clipPath id="color-bar-clip"><rect x="${colorX}" y="${stackY}" width="${colorW}" height="${stackH}" rx="9"/></clipPath>`]
    let segX = colorX
    const stackSegs = colorRows
        .map((row, idx) => {
            const w = total === 0 ? 0 : idx === colorRows.length - 1 ? colorX + colorW - segX : Math.max(2, Math.round((row.count / total) * colorW))
            let fill = "#9ca3af"
            if (row.colors.length === 1) {
                fill = COLOR_HEX[row.colors[0]!]
            } else if (row.colors.length > 1) {
                const gid = `cg-${idx}`
                const stops = row.colors
                    .map((col, i) => `<stop offset="${Math.round((i / (row.colors.length - 1)) * 100)}%" stop-color="${COLOR_HEX[col]}"/>`)
                    .join("")
                defs.push(`<linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">${stops}</linearGradient>`)
                fill = `url(#${gid})`
            }
            const rect = `<rect x="${segX}" y="${stackY}" width="${w}" height="${stackH}" fill="${fill}"/>`
            segX += w
            return rect
        })
        .join("")

    // 凡例は最大6件を2列×3行で配置する
    const legendItems = colorRows
        .slice(0, 6)
        .map((row, idx) => {
            const col = idx % 2
            const r = Math.floor(idx / 2)
            const lx = colorX + col * 210
            const ly = stackY + stackH + 22 + r * 22
            const pct = total === 0 ? 0 : Math.round((row.count / total) * 100)
            const label = row.colors.length > 0 ? row.colors.map((c) => COLOR_LABELS[c]).join("・") : "不明"
            const dotFill = row.colors.length === 1 ? COLOR_HEX[row.colors[0]!] : row.colors.length > 1 ? `url(#cg-${idx})` : "#9ca3af"
            const dotStroke = row.colors.includes("white") ? ' stroke="#94a3b8" stroke-width="1"' : ""
            return (
                `<circle cx="${lx + 6}" cy="${ly - 4}" r="6" fill="${dotFill}"${dotStroke}/>` +
                `<text x="${lx + 18}" y="${ly}" font-family="${FONT}" font-size="13" fill="#222222">${escapeXml(`${label} ${row.count}枚（${pct}%）`)}</text>`
            )
        })
        .join("")

    return (
        `<defs>${defs.join("")}</defs>` +
        `<line x1="${marginX}" y1="${topY}" x2="${width - marginX}" y2="${topY}" stroke="#e2e5ec" stroke-width="1"/>` +
        `<text x="${chartX}" y="${topY + 20}" font-family="${FONT}" font-size="13" font-weight="bold" fill="#333333">コスト分布</text>` +
        bars +
        `<text x="${colorX}" y="${topY + 20}" font-family="${FONT}" font-size="13" font-weight="bold" fill="#333333">色の内訳</text>` +
        `<g clip-path="url(#color-bar-clip)">${stackSegs}</g>` +
        `<rect x="${colorX}" y="${stackY}" width="${colorW}" height="${stackH}" rx="9" fill="none" stroke="#cbd5e1" stroke-width="1"/>` +
        legendItems
    )
}

// 画像の置き場の弾フォルダ（public/src/cardArt.ts の cardSetDir と同じ決め方）
function cardSetDir(cardId: string): string {
    const dash = cardId.indexOf("-")
    return dash >= 0 ? cardId.slice(0, dash) : cardId.replace(/\d+$/, "")
}

// カード名入りの灰色タイル（画像が無いカード用）の SVG 部品
function grayTile(card: PlacedCard, cardW: number, cardH: number): string {
    const fontSize = Math.max(10, Math.round(cardW / 7))
    const lines: string[] = []
    let rest = card.name
    while (rest.length > 0 && lines.length < 4) {
        const line = truncate(rest, cardW - 10, fontSize)
        lines.push(line.replace(/…$/, ""))
        rest = rest.slice(lines[lines.length - 1]!.length)
        if (line.endsWith("…")) break
    }
    const startY = card.y + cardH / 2 - ((lines.length - 1) * fontSize * 1.3) / 2
    const texts = lines
        .map(
            (line, i) =>
                `<text x="${card.x + cardW / 2}" y="${startY + i * fontSize * 1.3}" font-family="${FONT}" font-size="${fontSize}" fill="#444444" text-anchor="middle" dominant-baseline="middle">${escapeXml(line)}</text>`,
        )
        .join("")
    return `<rect x="${card.x}" y="${card.y}" width="${cardW}" height="${cardH}" rx="4" fill="#dcdcdc" stroke="#bbbbbb"/>${texts}`
}

function resolveCardImageFile(cardId: string, imageDir: string, fallbackImageDir?: string): string | null {
    const rel = path.join(cardSetDir(cardId), `${cardId}.webp`)
    const primary = path.join(imageDir, rel)
    if (fs.existsSync(primary)) return primary
    if (fallbackImageDir) {
        const fallback = path.join(fallbackImageDir, rel)
        if (fs.existsSync(fallback)) return fallback
    }
    return null
}

interface ComposeJob {
    format: "jpeg" | "png"
    baseHead: string
    baseTail: string
    overlay: string
    cards: { file: string | null; width: number; height: number; left: number; top: number; tile: string }[]
}

const COMPOSE_TIMEOUT_MS = 30_000
const COMPOSE_CHILD = path.join(__dirname, "deckImageChild.mjs")

// 貼り合わせは別プログラムにさせる（理由は deckImageChild.mjs）
function composeInChild(job: ComposeJob): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [COMPOSE_CHILD], { stdio: ["pipe", "pipe", "inherit"], timeout: COMPOSE_TIMEOUT_MS, killSignal: "SIGKILL" })
        const out: Buffer[] = []
        child.stdout.on("data", (c: Buffer) => out.push(c))
        child.stdin.on("error", () => undefined) // 途中で落ちたときは close が拾う
        child.on("error", reject)
        child.on("close", (code, signal) => {
            if (code === 0 && out.length > 0) resolve(Buffer.concat(out))
            else reject(new Error(`画像の貼り合わせに失敗しました（code=${code} signal=${signal}）`))
        })
        child.stdin.end(JSON.stringify(job))
    })
}

// OG画像（#989・JPEG）と共有画像（#917・PNG）の共通レンダラー。論理座標（baseW×baseH）を scale 倍で描く
async function renderDeckImage(
    payload: string,
    imageDir: string,
    opts: {
        baseW: number
        baseH: number
        scale: number
        background: string
        footerHeight: number
        format: "jpeg" | "png"
        fallbackImageDir: string | undefined
    },
): Promise<Buffer | null> {
    const deck = await readDeck(payload)
    if (!deck) return null
    const { baseW, baseH, scale, background, footerHeight, format, fallbackImageDir } = opts
    const outW = baseW * scale
    const outH = baseH * scale
    const { cardW, cardH, columns } = layout(deck.cards, baseW, baseH - footerHeight - 14)
    const placed = columns.flatMap((c) => c.cards)

    // 下地：背景・黒帯・色帯・灰色タイル・（共有画像のみ）下部グラフ（画像があるカードは後から重ねる）
    const cards = placed.map((card) => ({
        file: card.known ? resolveCardImageFile(card.cardId, imageDir, fallbackImageDir) : null,
        width: cardW * scale,
        height: cardH * scale,
        left: card.x * scale,
        top: card.y * scale,
        tile: grayTile(card, cardW, cardH), // 絵が無い・壊れているときだけ使う
    }))
    const bands = columns
        .map((col) => {
            const band = TYPE_BAND[col.type]
            const text = `${band.label}　${col.total}枚`
            // 狭い列（アルティメット1種だけ等）では文字を縮めて帯の中に収める
            const estWidth = [...text].reduce((sum, ch) => sum + ((ch.codePointAt(0) ?? 0) > 0xff ? 1 : 0.55), 0)
            const fontSize = Math.max(9, Math.min(17, Math.floor((col.width - 14) / estWidth)))
            return (
                `<rect x="${col.x}" y="66" width="${col.width}" height="30" rx="6" fill="${band.color}"/>` +
                `<text x="${col.x + 8}" y="81" font-family="${FONT}" font-size="${fontSize}" font-weight="bold" fill="#ffffff" dominant-baseline="middle">${escapeXml(text)}</text>`
            )
        })
        .join("")
    const footer = footerHeight > 0 ? buildStatsFooterSvg(deck.cards, deck.total, baseW, baseH - footerHeight - 4) : ""
    const baseHead =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${baseW} ${baseH}">` +
            `<rect width="${baseW}" height="${baseH}" fill="${background}"/>` +
            `<rect width="${baseW}" height="54" fill="#161616"/>` +
            `<text x="20" y="27" font-family="${FONT}" font-size="28" font-weight="bold" fill="#ffffff" dominant-baseline="middle">メインデッキ ${deck.total}</text>` +
            `<text x="${baseW - 20}" y="27" font-family="${FONT}" font-size="20" fill="#cccccc" text-anchor="end" dominant-baseline="middle">${escapeXml(truncate(deck.name, 560, 20))}</text>` +
            bands
    // 上乗せ：枚数の黒丸とカード下の ID
    const badgeR = cardW >= 70 ? 14 : 11
    const marks = placed
        .map((card) => {
            const cx = card.x + cardW - 2
            const cy = card.y + 2
            return (
                `<rect x="${card.x}" y="${card.y}" width="${cardW}" height="${cardH}" rx="4" fill="none" stroke="#00000022"/>` +
                `<circle cx="${cx}" cy="${cy}" r="${badgeR}" fill="#161616" stroke="#ffffff" stroke-width="2"/>` +
                `<text x="${cx}" y="${cy + 1}" font-family="${FONT}" font-size="${badgeR + 2}" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${card.count}</text>` +
                `<text x="${card.x + cardW / 2}" y="${card.y + cardH + 13}" font-family="${FONT}" font-size="12" fill="#555555" text-anchor="middle">${escapeXml(truncate(card.cardId, cardW + 8, 12))}</text>`
            )
        })
        .join("")
    const overlay =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${baseW} ${baseH}">${marks}</svg>`
    return composeInChild({ format, baseHead, baseTail: `${footer}</svg>`, overlay, cards })
}

// payload から OG画像（JPEG 品質85・3600×1890）を作る。読めない payload は null
// imageDir はカード画像の lg フォルダ（本番はバケットをつないだ public/imgs/cards/lg）。無ければ fallbackImageDir（md）へ落とす
export async function renderDeckOgPng(
    payload: string,
    imageDir: string,
    fallbackImageDir?: string,
): Promise<Buffer | null> {
    return renderDeckImage(payload, imageDir, {
        baseW: BASE_OG_WIDTH,
        baseH: BASE_OG_HEIGHT,
        scale: IMAGE_SCALE,
        background: "#faf8f2",
        footerHeight: 0,
        format: "jpeg",
        fallbackImageDir,
    })
}

// payload から共有画像（PNG 3600×2280、白地＋下部コスト棒グラフ・色内訳）を作る（#917）
export async function renderDeckSharePng(
    payload: string,
    imageDir: string,
    fallbackImageDir?: string,
): Promise<Buffer | null> {
    return renderDeckImage(payload, imageDir, {
        baseW: BASE_SHARE_WIDTH,
        baseH: BASE_SHARE_HEIGHT,
        scale: IMAGE_SCALE,
        background: "#ffffff",
        footerHeight: SHARE_FOOTER_HEIGHT,
        format: "png",
        fallbackImageDir,
    })
}

// 1枚ずつ順番に作る。同時に10枚作ると手元で1GBを超えた。並びが MAX_WAITING を超えたら作らずに断る（呼び出し側は 503）
const MAX_WAITING = 8
export class ImageQueueFullError extends Error {}
export function createImageQueue<T>(maxWaiting = MAX_WAITING): (key: string, job: () => Promise<T>) => Promise<T> {
    const waiting = new Map<string, Promise<T>>()
    let tail: Promise<unknown> = Promise.resolve()
    return (key, job) => {
        const same = waiting.get(key)
        if (same) return same
        if (waiting.size >= maxWaiting) return Promise.reject(new ImageQueueFullError("画像の生成が混み合っています"))
        const run = tail.then(job).finally(() => waiting.delete(key))
        tail = run.catch(() => undefined)
        waiting.set(key, run)
        return run
    }
}

function escapeHtmlAttr(text: string): string {
    return escapeXml(text).replace(/'/g, "&#39;")
}

// deck.html に og:title / og:image 等を差し込む。deckName が null（読めない payload）なら元のまま
export function buildDeckPageHtml(baseHtml: string, payload: string, deckName: string | null): string {
    if (deckName === null || !isValidPayload(payload)) return baseHtml
    const title = `デッキ「${deckName}」｜BSweb`
    const imageUrl = `${SITE_ORIGIN}/og/d/${payload}.jpg`
    const pageUrl = `${SITE_ORIGIN}/d/${payload}`
    const tags =
        `<meta property="og:image" content="${escapeHtmlAttr(imageUrl)}" />` +
        `<meta property="og:image:type" content="image/jpeg" />` +
        `<meta property="og:image:width" content="${OG_WIDTH}" />` +
        `<meta property="og:image:height" content="${OG_HEIGHT}" />` +
        `<meta name="twitter:card" content="summary_large_image" />`
    return baseHtml
        .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtmlAttr(title)}</title>`)
        .replace(
            /<meta property="og:title" content="[^"]*" \/>/,
            `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
        )
        .replace(
            /<meta property="og:url" content="[^"]*" \/>/,
            `<meta property="og:url" content="${escapeHtmlAttr(pageUrl)}" />`,
        )
        .replace("</head>", `${tags}</head>`)
}

// /og/d/<payload>.jpg（旧 .png も互換で受ける）・/api/deck-image/<payload>.png・/d/<payload> を登録する
export function registerDeckOgRoutes(
    app: express.Express,
    opts: { publicDir: string; deckHtml: () => string },
): void {
    // 2倍解像度ではカード1枚が最大232px幅になるため lg（360px）を優先し、無ければ md（144px）へ落とす
    const lgDir = path.join(opts.publicDir, "imgs", "cards", "lg")
    const mdDir = path.join(opts.publicDir, "imgs", "cards", "md")
    const enqueue = createImageQueue<Buffer | null>()
    // 同じ payload は同じ絵。最近の数十件だけメモリに覚える
    const registerImageRoute = (
        pattern: RegExp,
        render: (payload: string, dir: string, fallbackDir?: string) => Promise<Buffer | null>,
        mime: "jpeg" | "png",
        label: string,
    ): void => {
        const cache = new Map<string, Buffer>()
        app.get(pattern, async (req, res) => {
            const payload = req.params[0] ?? ""
            res.set("X-Robots-Tag", "noindex")
            const cached = cache.get(payload)
            if (cached) {
                res.set("Cache-Control", "public, max-age=31536000, immutable").type(mime).send(cached)
                return
            }
            let buf: Buffer | null
            try {
                buf = await enqueue(`${label}:${payload}`, () => render(payload, lgDir, mdDir))
            } catch (e) {
                if (e instanceof ImageQueueFullError) {
                    res.set("Retry-After", "10").status(503).end()
                    return
                }
                console.error(`${label}の生成に失敗しました`, e)
                res.status(500).end()
                return
            }
            if (!buf) {
                res.status(404).end()
                return
            }
            if (cache.size >= 32) cache.delete(cache.keys().next().value as string)
            cache.set(payload, buf)
            res.set("Cache-Control", "public, max-age=31536000, immutable").type(mime).send(buf)
        })
    }
    registerImageRoute(/^\/og\/d\/(.+)\.(?:jpg|png)$/, renderDeckOgPng, "jpeg", "OG画像")
    registerImageRoute(/^\/api\/deck-image\/(.+)\.png$/, renderDeckSharePng, "png", "デッキ共有画像")
    app.get(/^\/d\/(.+)$/, async (req, res) => {
        const payload = req.params[0] ?? ""
        const deck = await readDeck(payload)
        // 読めない payload でも deck.html は返す（開いた人にデッキビルダー側で理由を出す）
        res.set("X-Robots-Tag", "noindex")
            .set("Cache-Control", "no-cache")
            .type("html")
            .send(buildDeckPageHtml(opts.deckHtml(), payload, deck?.name ?? null))
    })
}
