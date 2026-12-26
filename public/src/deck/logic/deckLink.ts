// デッキをリンク／文字列で別端末へ移すための符号化（#943）。サーバーには何も保存しない
// 版 "2."（出す形）：cardId を「接頭辞＋末尾の数字」に分けて弾ごとにまとめ、varint で詰め、deflate-raw で縮めて base64url 化する（#953。18種のデッキ1つで約70字。
// deflate はデッキ1つでは1字ほど増えるが、棚ごと送るときに弾の接頭辞の繰り返しが縮み、10個で3割短くなる）
// 版 "1."（読むだけ。#943 で出回った分）：{name, cards} の配列の JSON を deflate-raw で縮めて base64url 化したもの
// デッキ共有画像（#917）でも同じ文字列を使えるよう、生成と解釈はこのモジュールに寄せる
import { tr } from "../../../../shared/i18n"

export interface DeckLinkEntry {
    name: string
    cards: Record<string, number>
}

const V1 = "1."
const V2 = "2."

async function pumpThrough(stream: TransformStream<BufferSource, Uint8Array>, bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
    const writer = stream.writable.getWriter()
    const written = (async () => {
        await writer.write(bytes)
        await writer.close()
    })()
    const chunks: Uint8Array[] = []
    const reader = stream.readable.getReader()
    const readAll = (async () => {
        for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            if (value) chunks.push(value)
        }
    })()
    await Promise.all([written, readAll])
    const out = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0))
    let offset = 0
    for (const c of chunks) {
        out.set(c, offset)
        offset += c.length
    }
    return out
}

function bytesToBase64Url(bytes: Uint8Array): string {
    let bin = ""
    const CHUNK = 0x8000
    for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/")
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4)
    const bin = atob(padded)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return bytes
}

function pushVarint(out: number[], n: number): void {
    while (n >= 0x80) {
        out.push((n & 0x7f) | 0x80)
        n = Math.floor(n / 0x80)
    }
    out.push(n)
}

function pushText(out: number[], text: string): void {
    const bytes = new TextEncoder().encode(text)
    pushVarint(out, bytes.length)
    out.push(...bytes)
}

// 末尾が数字でない cardId は接頭辞＝ID 全体・桁数 0・番号 0 のグループに1枚ずつ入れる
function splitCardId(cardId: string): { prefix: string; width: number; num: number } {
    const m = /^(.*?)(\d+)$/.exec(cardId)
    return m ? { prefix: m[1]!, width: m[2]!.length, num: Number(m[2]) } : { prefix: cardId, width: 0, num: 0 }
}

function encodeV2(decks: DeckLinkEntry[]): Uint8Array {
    const out: number[] = []
    pushVarint(out, decks.length)
    for (const deck of decks) {
        pushText(out, deck.name)
        const groups: { prefix: string; width: number; cards: { num: number; count: number }[] }[] = []
        for (const cardId of Object.keys(deck.cards).sort()) {
            const { prefix, width, num } = splitCardId(cardId)
            let g = groups.at(-1)
            if (g === undefined || g.prefix !== prefix || g.width !== width || width === 0) {
                g = { prefix, width, cards: [] }
                groups.push(g)
            }
            g.cards.push({ num, count: deck.cards[cardId]! })
        }
        pushVarint(out, groups.length)
        for (const g of groups) {
            pushText(out, g.prefix)
            pushVarint(out, g.width)
            pushVarint(out, g.cards.length)
            for (const c of g.cards) {
                // 枚数 1〜3 は番号と同じ数に詰める。4枚以上は 0 を入れて直後に枚数
                if (c.count >= 1 && c.count <= 3) pushVarint(out, c.num * 4 + c.count)
                else {
                    pushVarint(out, c.num * 4)
                    pushVarint(out, c.count)
                }
            }
        }
    }
    return Uint8Array.from(out)
}

function decodeV2(bytes: Uint8Array): DeckLinkEntry[] {
    let pos = 0
    const varint = (): number => {
        let n = 0
        let mul = 1
        for (;;) {
            if (pos >= bytes.length) throw new Error(tr`デッキ文字列の内容が読めませんでした`)
            const b = bytes[pos++]!
            n += (b & 0x7f) * mul
            if ((b & 0x80) === 0) return n
            mul *= 0x80
            if (mul > 2 ** 35) throw new Error(tr`デッキ文字列の内容が読めませんでした`)
        }
    }
    const text = (): string => {
        const len = varint()
        if (pos + len > bytes.length) throw new Error(tr`デッキ文字列の内容が読めませんでした`)
        const t = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(pos, pos + len))
        pos += len
        return t
    }
    const decks: DeckLinkEntry[] = []
    const deckCount = varint()
    for (let d = 0; d < deckCount; d++) {
        const name = text()
        const cards: Record<string, number> = {}
        const groupCount = varint()
        for (let g = 0; g < groupCount; g++) {
            const prefix = text()
            const width = varint()
            const n = varint()
            for (let i = 0; i < n; i++) {
                const v = varint()
                const count = v % 4 === 0 ? varint() : v % 4
                const num = Math.floor(v / 4)
                cards[width === 0 ? prefix : prefix + String(num).padStart(width, "0")] = count
            }
        }
        decks.push({ name, cards })
    }
    if (pos !== bytes.length) throw new Error(tr`デッキ文字列の内容が読めませんでした`)
    return decks
}

export async function compressBase64Url(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    return bytesToBase64Url(await pumpThrough(new CompressionStream("deflate-raw"), bytes))
}

export async function decompressBase64Url(body: string): Promise<Uint8Array> {
    const compressed = base64UrlToBytes(body)
    return pumpThrough(new DecompressionStream("deflate-raw"), compressed)
}

// デッキの配列をリンク／文字列の形にする
export async function encodeDeckString(decks: DeckLinkEntry[]): Promise<string> {
    return V2 + (await compressBase64Url(encodeV2(decks) as Uint8Array<ArrayBuffer>))
}

// リンク／文字列をデッキの配列に戻す。形がおかしければ Error を投げる（呼び出し側で理由を表示する）
// 中身の検証（知らないカード・上限超え）はここではせず、validateImport に任せる
export async function decodeDeckString(text: string): Promise<DeckLinkEntry[]> {
    const trimmed = text.trim()
    const isV2 = trimmed.startsWith(V2)
    if (!isV2 && !trimmed.startsWith(V1)) throw new Error(tr`デッキ文字列の版が対応していません（「2.」か「1.」で始まる文字列を使ってください）`)
    const body = trimmed.slice(2).replace(/=+$/, "")
    if (body === "" || !/^[A-Za-z0-9_-]+$/.test(body)) throw new Error(tr`デッキ文字列の形式が正しくありません`)
    let compressed: Uint8Array<ArrayBuffer>
    try {
        compressed = base64UrlToBytes(body)
    } catch {
        throw new Error(tr`デッキ文字列の形式が正しくありません`)
    }
    let raw: Uint8Array
    try {
        raw = await pumpThrough(new DecompressionStream("deflate-raw"), compressed)
    } catch {
        throw new Error(tr`デッキ文字列を展開できませんでした`)
    }
    if (isV2) {
        try {
            return decodeV2(raw)
        } catch {
            throw new Error(tr`デッキ文字列の内容が読めませんでした`)
        }
    }
    let json: string
    try {
        json = new TextDecoder().decode(raw)
    } catch {
        throw new Error(tr`デッキ文字列の内容が読めませんでした`)
    }
    let parsed: unknown
    try {
        parsed = JSON.parse(json)
    } catch {
        throw new Error(tr`デッキ文字列の内容が読めませんでした`)
    }
    if (!Array.isArray(parsed)) throw new Error(tr`デッキ文字列の内容が読めませんでした`)
    const entries: DeckLinkEntry[] = []
    for (const item of parsed) {
        if (typeof item !== "object" || item === null || Array.isArray(item)) throw new Error(tr`デッキ文字列の内容が読めませんでした`)
        const obj = item as Record<string, unknown>
        if (typeof obj.name !== "string" || typeof obj.cards !== "object" || obj.cards === null || Array.isArray(obj.cards)) {
            throw new Error(tr`デッキ文字列の内容が読めませんでした`)
        }
        const cards: Record<string, number> = {}
        for (const [cardId, count] of Object.entries(obj.cards as Record<string, unknown>)) {
            if (typeof count !== "number") throw new Error(tr`デッキ文字列の内容が読めませんでした`)
            cards[cardId] = count
        }
        entries.push({ name: obj.name, cards })
    }
    return entries
}

// 貼られたテキストからリンクの種類と中身を取り出す。リンク（#d= / #ds= つき）でも文字列そのままでもよい
export function extractDeckLinkPayload(text: string): { kind: "d" | "ds" | "raw"; payload: string } | null {
    const trimmed = text.trim()
    const ds = /#ds=([A-Za-z0-9._=-]+)/.exec(trimmed)
    if (ds) return { kind: "ds", payload: ds[1]! }
    const d = /#d=([A-Za-z0-9._=-]+)/.exec(trimmed)
    if (d) return { kind: "d", payload: d[1]! }
    // 共有リンク /d/<payload> を貼られた場合も同じに読む（#989）
    const path = /\/d\/([12]\.[A-Za-z0-9_-]+)/.exec(trimmed)
    if (path) return { kind: "d", payload: path[1]! }
    if (trimmed.startsWith(V2) || trimmed.startsWith(V1)) return { kind: "raw", payload: trimmed }
    return null
}

// カード構成が同じか（cardId と枚数の組が一致するか）
export function sameDeckCards(a: Record<string, number>, b: Record<string, number>): boolean {
    const aKeys = Object.keys(a)
    if (aKeys.length !== Object.keys(b).length) return false
    return aKeys.every((k) => b[k] === a[k])
}

export interface ShelfImportPlan {
    add: DeckLinkEntry[]
    skipped: string[]
    renamed: { from: string; to: string }[]
}

// 棚へのまとめて追加の計画。同名で中身が同じなら飛ばし、中身が違えば「（2）」「（3）」…を付けて別に足す（上書きしない）
export function planShelfImport(existing: DeckLinkEntry[], incoming: DeckLinkEntry[]): ShelfImportPlan {
    const byName = new Map<string, Record<string, number>>()
    for (const d of existing) byName.set(d.name, d.cards)
    const plan: ShelfImportPlan = { add: [], skipped: [], renamed: [] }
    for (const deck of incoming) {
        const same = byName.get(deck.name)
        if (same === undefined) {
            byName.set(deck.name, deck.cards)
            plan.add.push(deck)
            continue
        }
        if (sameDeckCards(same, deck.cards)) {
            plan.skipped.push(deck.name)
            continue
        }
        for (let n = 2; ; n++) {
            const candidate = `${deck.name}（${n}）`
            const atCandidate = byName.get(candidate)
            if (atCandidate === undefined) {
                byName.set(candidate, deck.cards)
                plan.add.push({ name: candidate, cards: deck.cards })
                plan.renamed.push({ from: deck.name, to: candidate })
                break
            }
            if (sameDeckCards(atCandidate, deck.cards)) {
                plan.skipped.push(deck.name)
                break
            }
        }
    }
    return plan
}
