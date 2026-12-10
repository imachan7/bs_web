// デッキをリンク／文字列で別端末へ移すための符号化（#943、#953）。サーバーには何も保存しない
// 形：版 "2." はバイト列（数はすべて LEB128 varint）を base64url 化したもの。deflate は掛けない
//     版 "1." は {name, cards} の配列を JSON にし、CompressionStream("deflate-raw") で縮めたもの（読み手だけ残す）
// デッキ共有画像（#917）でも同じ文字列を使えるよう、生成と解釈はこのモジュールに寄せる
//
// 版 "2." のバイト列：
//   デッキ数
//   デッキごと：
//     名前のバイト数, 名前（UTF-8）
//     グループ数
//     グループごと：
//       接頭辞のバイト数, 接頭辞（ASCII）   例 "BS30-"・"BS30-X"・"SD26-X"
//       番号の桁数                           例 3（"001"）・2（"07"）。0＝桁をそろえない
//       カード種類数
//       種類ごと：varint( 番号 << 2 | 枚数 )   枚数 1〜3。枚数が 4 以上なら 0 を入れ、直後に varint で枚数
// cardId は /^(.*?)(\d+)$/ で「接頭辞」と「末尾の数字」に分け、（接頭辞, 数字の桁数）が同じものを1グループにする。
// 末尾が数字でない ID は、接頭辞＝ID 全体・桁数 0・番号 0 のグループに1枚ずつ入れる。
// グループと種類の並びは ID の昇順（同じデッキはいつも同じ文字列になる）

export interface DeckLinkEntry {
    name: string
    cards: Record<string, number>
}

const VERSION_PREFIX_V1 = "1."
const VERSION_PREFIX_V2 = "2."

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

// ── 版 "2." の符号化 ──

function splitCardId(cardId: string): { prefix: string; digits: number; num: number } {
    const m = /^(.*?)(\d+)$/.exec(cardId)
    if (!m) return { prefix: cardId, digits: 0, num: 0 }
    return { prefix: m[1]!, digits: m[2]!.length, num: Number(m[2]!) }
}

function encodeDeckBytes(decks: DeckLinkEntry[]): Uint8Array {
    const out: number[] = []
    const pushVarint = (n: number): void => {
        let rest = n
        for (;;) {
            const byte = rest % 128
            rest = Math.floor(rest / 128)
            out.push(rest > 0 ? byte | 0x80 : byte)
            if (rest === 0) return
        }
    }
    const encoder = new TextEncoder()
    const pushText = (text: string): void => {
        const bytes = encoder.encode(text)
        pushVarint(bytes.length)
        for (const b of bytes) out.push(b)
    }
    pushVarint(decks.length)
    for (const deck of decks) {
        pushText(deck.name)
        const groups = new Map<string, { prefix: string; digits: number; kinds: { num: number; count: number }[] }>()
        for (const cardId of Object.keys(deck.cards).sort()) {
            const count = deck.cards[cardId]!
            if (!Number.isInteger(count) || count < 0) throw new Error(`枚数が不正です: ${cardId} × ${count}`)
            const { prefix, digits, num } = splitCardId(cardId)
            const key = `${digits}\n${prefix}`
            let group = groups.get(key)
            if (!group) {
                group = { prefix, digits, kinds: [] }
                groups.set(key, group)
            }
            group.kinds.push({ num, count })
        }
        pushVarint(groups.size)
        for (const group of groups.values()) {
            pushText(group.prefix)
            pushVarint(group.digits)
            pushVarint(group.kinds.length)
            for (const { num, count } of group.kinds) {
                if (count >= 1 && count <= 3) {
                    pushVarint(num * 4 + count)
                } else {
                    pushVarint(num * 4)
                    pushVarint(count)
                }
            }
        }
    }
    return new Uint8Array(out)
}

// 版 "2." のバイト列の読み手。形がおかしければ Error を投げる
class ByteReader {
    private pos = 0

    constructor(private readonly bytes: Uint8Array) {}

    varint(): number {
        let value = 0
        let scale = 1
        for (let i = 0; ; i++) {
            if (this.pos >= this.bytes.length) throw new Error("デッキ文字列の内容が読めませんでした")
            const byte = this.bytes[this.pos++]!
            value += (byte & 0x7f) * scale
            if (!Number.isSafeInteger(value)) throw new Error("デッキ文字列の内容が読めませんでした")
            if ((byte & 0x80) === 0) return value
            scale *= 128
            if (i >= 9) throw new Error("デッキ文字列の内容が読めませんでした")
        }
    }

    text(): string {
        const length = this.varint()
        if (length > this.bytes.length - this.pos) throw new Error("デッキ文字列の内容が読めませんでした")
        const bytes = this.bytes.subarray(this.pos, this.pos + length)
        this.pos += length
        try {
            return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
        } catch {
            throw new Error("デッキ文字列の内容が読めませんでした")
        }
    }

    get done(): boolean {
        return this.pos === this.bytes.length
    }
}

function decodeDeckBytes(bytes: Uint8Array): DeckLinkEntry[] {
    const reader = new ByteReader(bytes)
    const deckCount = reader.varint()
    const entries: DeckLinkEntry[] = []
    for (let d = 0; d < deckCount; d++) {
        const name = reader.text()
        const groupCount = reader.varint()
        const cards: Record<string, number> = {}
        for (let g = 0; g < groupCount; g++) {
            const prefix = reader.text()
            const digits = reader.varint()
            const kindCount = reader.varint()
            for (let k = 0; k < kindCount; k++) {
                const packed = reader.varint()
                const num = Math.floor(packed / 4)
                const inline = packed % 4
                const count = inline === 0 ? reader.varint() : inline
                const numText = digits === 0 ? (num === 0 ? "" : String(num)) : String(num).padStart(digits, "0")
                cards[prefix + numText] = count
            }
        }
        entries.push({ name, cards })
    }
    if (!reader.done) throw new Error("デッキ文字列の内容が読めませんでした")
    return entries
}

// ── 版 "1." の読み手（出回っているリンクを読むためだけに残す） ──

async function decodeDeckJson(compressed: Uint8Array<ArrayBuffer>): Promise<DeckLinkEntry[]> {
    let json: string
    try {
        json = new TextDecoder().decode(await pumpThrough(new DecompressionStream("deflate-raw"), compressed))
    } catch {
        throw new Error("デッキ文字列を展開できませんでした")
    }
    let parsed: unknown
    try {
        parsed = JSON.parse(json)
    } catch {
        throw new Error("デッキ文字列の内容が読めませんでした")
    }
    if (!Array.isArray(parsed)) throw new Error("デッキ文字列の内容が読めませんでした")
    const entries: DeckLinkEntry[] = []
    for (const item of parsed) {
        if (typeof item !== "object" || item === null || Array.isArray(item)) throw new Error("デッキ文字列の内容が読めませんでした")
        const obj = item as Record<string, unknown>
        if (typeof obj.name !== "string" || typeof obj.cards !== "object" || obj.cards === null || Array.isArray(obj.cards)) {
            throw new Error("デッキ文字列の内容が読めませんでした")
        }
        const cards: Record<string, number> = {}
        for (const [cardId, count] of Object.entries(obj.cards as Record<string, unknown>)) {
            if (typeof count !== "number") throw new Error("デッキ文字列の内容が読めませんでした")
            cards[cardId] = count
        }
        entries.push({ name: obj.name, cards })
    }
    return entries
}

// デッキの配列をリンク／文字列の形にする（版 "2." で出す）
export async function encodeDeckString(decks: DeckLinkEntry[]): Promise<string> {
    return VERSION_PREFIX_V2 + bytesToBase64Url(encodeDeckBytes(decks))
}

// リンク／文字列をデッキの配列に戻す（版 "1." と "2." の両方を読む）。
// 形がおかしければ Error を投げる（呼び出し側で理由を表示する）
// 中身の検証（知らないカード・上限超え）はここではせず、validateImport に任せる
export async function decodeDeckString(text: string): Promise<DeckLinkEntry[]> {
    const trimmed = text.trim()
    const version = trimmed.startsWith(VERSION_PREFIX_V2) ? 2 : trimmed.startsWith(VERSION_PREFIX_V1) ? 1 : 0
    if (version === 0) {
        throw new Error("デッキ文字列の版が対応していません（「1.」か「2.」で始まる文字列を使ってください）")
    }
    const body = trimmed.slice(VERSION_PREFIX_V1.length).replace(/=+$/, "")
    if (body === "" || !/^[A-Za-z0-9_-]+$/.test(body)) throw new Error("デッキ文字列の形式が正しくありません")
    let bytes: Uint8Array<ArrayBuffer>
    try {
        bytes = base64UrlToBytes(body)
    } catch {
        throw new Error("デッキ文字列の形式が正しくありません")
    }
    return version === 2 ? decodeDeckBytes(bytes) : decodeDeckJson(bytes)
}

// 貼られたテキストからリンクの種類と中身を取り出す。リンク（#d= / #ds= つき）でも文字列そのままでもよい
export function extractDeckLinkPayload(text: string): { kind: "d" | "ds" | "raw"; payload: string } | null {
    const trimmed = text.trim()
    const ds = /#ds=([A-Za-z0-9._=-]+)/.exec(trimmed)
    if (ds) return { kind: "ds", payload: ds[1]! }
    const d = /#d=([A-Za-z0-9._=-]+)/.exec(trimmed)
    if (d) return { kind: "d", payload: d[1]! }
    if (trimmed.startsWith(VERSION_PREFIX_V1) || trimmed.startsWith(VERSION_PREFIX_V2)) return { kind: "raw", payload: trimmed }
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
