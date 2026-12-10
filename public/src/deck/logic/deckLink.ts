// デッキをリンク／文字列で別端末へ移すための符号化（#943）。サーバーには何も保存しない
// 形：{name, cards} の配列を JSON にし、CompressionStream("deflate-raw") で縮めて base64url 化し、先頭に版 "1." を付ける
// デッキ共有画像（#917）でも同じ文字列を使えるよう、生成と解釈はこのモジュールに寄せる

export interface DeckLinkEntry {
    name: string
    cards: Record<string, number>
}

const VERSION_PREFIX = "1."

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

// デッキの配列をリンク／文字列の形にする
export async function encodeDeckString(decks: DeckLinkEntry[]): Promise<string> {
    const bytes = new TextEncoder().encode(JSON.stringify(decks))
    const compressed = await pumpThrough(new CompressionStream("deflate-raw"), bytes)
    return VERSION_PREFIX + bytesToBase64Url(compressed)
}

// リンク／文字列をデッキの配列に戻す。形がおかしければ Error を投げる（呼び出し側で理由を表示する）
// 中身の検証（知らないカード・上限超え）はここではせず、validateImport に任せる
export async function decodeDeckString(text: string): Promise<DeckLinkEntry[]> {
    const trimmed = text.trim()
    if (!trimmed.startsWith(VERSION_PREFIX)) throw new Error("デッキ文字列の版が対応していません（「1.」で始まる文字列を使ってください）")
    const body = trimmed.slice(VERSION_PREFIX.length).replace(/=+$/, "")
    if (body === "" || !/^[A-Za-z0-9_-]+$/.test(body)) throw new Error("デッキ文字列の形式が正しくありません")
    let compressed: Uint8Array<ArrayBuffer>
    try {
        compressed = base64UrlToBytes(body)
    } catch {
        throw new Error("デッキ文字列の形式が正しくありません")
    }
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

// 貼られたテキストからリンクの種類と中身を取り出す。リンク（#d= / #ds= つき）でも文字列そのままでもよい
export function extractDeckLinkPayload(text: string): { kind: "d" | "ds" | "raw"; payload: string } | null {
    const trimmed = text.trim()
    const ds = /#ds=([A-Za-z0-9._=-]+)/.exec(trimmed)
    if (ds) return { kind: "ds", payload: ds[1]! }
    const d = /#d=([A-Za-z0-9._=-]+)/.exec(trimmed)
    if (d) return { kind: "d", payload: d[1]! }
    if (trimmed.startsWith(VERSION_PREFIX)) return { kind: "raw", payload: trimmed }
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
