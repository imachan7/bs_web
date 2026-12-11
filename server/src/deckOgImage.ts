// デッキ共有リンク（/d/<payload>）の紹介絵（OG画像）と、og: を差し込んだ deck.html の配信（#989）
// Discord 等に貼られたとき、紹介文の代わりにカード画像を並べた絵（1200×630）が出るようにする。
// 旧カードの絵も出す。応答には X-Robots-Tag: noindex を付ける（#989 追記でも維持が決まっている）。
// 対戦画面・デッキビルダーの表示は変えない。payload は #d= と同じ encodeDeckString の出力で、
// サーバーには何も保存しない（同じ payload は同じ絵なので immutable キャッシュ＋メモリに数十件）
import * as fs from "node:fs"
import * as path from "node:path"
import type express from "express"
import sharp from "sharp"
import { decodeDeckString } from "../../public/src/deck/logic/deckLink"
import { ALL_CARDS } from "./logic/GameState"
import type { CardData, CardType } from "./type"
import { CARD_TYPE_LABELS } from "../../data/constants"

export const OG_WIDTH = 1200
export const OG_HEIGHT = 630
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

interface OgCard {
    cardId: string
    name: string
    type: CardType | "other"
    cost: number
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
                ? { cardId, name: card.name, type: card.type, cost: card.cost, count: n, known: true }
                : { cardId, name: cardId, type: "other", cost: 0, count: n, known: false },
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
function layout(cards: OgCard[]): Layout {
    const marginX = 16
    const top = 66 // 黒帯（54）＋余白
    const availW = OG_WIDTH - marginX * 2
    const availH = OG_HEIGHT - top - 14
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
    return layout(cards.slice(0, 60))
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

// payload から OG画像（PNG 1200×630）を作る。読めない payload は null
// imageDir はカード画像の md フォルダ（本番はバケットをつないだ public/imgs/cards/md）
export async function renderDeckOgPng(payload: string, imageDir: string): Promise<Buffer | null> {
    const deck = await readDeck(payload)
    if (!deck) return null
    const { cardW, cardH, columns } = layout(deck.cards)
    const placed = columns.flatMap((c) => c.cards)

    // 下地：背景・黒帯・色帯・灰色タイル（画像があるカードは後から重ねる）
    const tiles: string[] = []
    const overlays: { input: Buffer; left: number; top: number }[] = []
    for (const card of placed) {
        const file = card.known ? path.join(imageDir, cardSetDir(card.cardId), `${card.cardId}.webp`) : null
        let art: Buffer | null = null
        if (file && fs.existsSync(file)) {
            try {
                art = await sharp(file).resize(cardW, cardH, { fit: "cover" }).png().toBuffer()
            } catch {
                art = null // 壊れた画像は灰色タイルに落とす
            }
        }
        if (art) overlays.push({ input: art, left: card.x, top: card.y })
        else tiles.push(grayTile(card, cardW, cardH))
    }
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
    const base = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}">` +
            `<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="#faf8f2"/>` +
            `<rect width="${OG_WIDTH}" height="54" fill="#161616"/>` +
            `<text x="20" y="27" font-family="${FONT}" font-size="28" font-weight="bold" fill="#ffffff" dominant-baseline="middle">メインデッキ ${deck.total}</text>` +
            `<text x="${OG_WIDTH - 20}" y="27" font-family="${FONT}" font-size="20" fill="#cccccc" text-anchor="end" dominant-baseline="middle">${escapeXml(truncate(deck.name, 560, 20))}</text>` +
            bands +
            tiles.join("") +
            `</svg>`,
    )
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
    const overlay = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}">${marks}</svg>`,
    )
    return sharp(base)
        .composite([...overlays, { input: overlay, left: 0, top: 0 }])
        .png()
        .toBuffer()
}

function escapeHtmlAttr(text: string): string {
    return escapeXml(text).replace(/'/g, "&#39;")
}

// deck.html に og:title / og:image 等を差し込む。deckName が null（読めない payload）なら元のまま
export function buildDeckPageHtml(baseHtml: string, payload: string, deckName: string | null): string {
    if (deckName === null || !isValidPayload(payload)) return baseHtml
    const title = `デッキ「${deckName}」｜バトスピWeb対戦`
    const imageUrl = `${SITE_ORIGIN}/og/d/${payload}.png`
    const pageUrl = `${SITE_ORIGIN}/d/${payload}`
    const tags =
        `<meta property="og:image" content="${escapeHtmlAttr(imageUrl)}" />` +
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

// /og/d/<payload>.png と /d/<payload> を登録する。deckHtml は版付き HTML（本番）を返す関数
export function registerDeckOgRoutes(
    app: express.Express,
    opts: { publicDir: string; deckHtml: () => string },
): void {
    const imageDir = path.join(opts.publicDir, "imgs", "cards", "md")
    // 同じ payload は同じ絵。最近の数十件だけメモリに覚える
    const cache = new Map<string, Buffer>()
    app.get(/^\/og\/d\/(.+)\.png$/, async (req, res) => {
        const payload = req.params[0] ?? ""
        res.set("X-Robots-Tag", "noindex")
        const cached = cache.get(payload)
        if (cached) {
            res.set("Cache-Control", "public, max-age=31536000, immutable").type("png").send(cached)
            return
        }
        let png: Buffer | null
        try {
            png = await renderDeckOgPng(payload, imageDir)
        } catch (e) {
            console.error("OG画像の生成に失敗しました", e)
            res.status(500).end()
            return
        }
        if (!png) {
            res.status(404).end()
            return
        }
        if (cache.size >= 32) cache.delete(cache.keys().next().value as string)
        cache.set(payload, png)
        res.set("Cache-Control", "public, max-age=31536000, immutable").type("png").send(png)
    })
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
