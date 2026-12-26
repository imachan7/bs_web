// カードプールのルールを共有リンク（#r=）にする・読み戻す純粋関数（docs/design/CARD_POOL_UI.md §6）。
// 圧縮・base64url 化は deckLink.ts と同じ部品を使う
import type { CardPoolRule } from "../../../../shared/rules/cardPool"
import { parseRegulation } from "../../../../shared/rules/regulation"
import { compressBase64Url, decompressBase64Url } from "./deckLink"

const V1 = "1."

export const CARD_POOL_LINK_LIMITS = {
    maxNameLength: 40,
    maxCardRules: 300,
    maxSets: 300,
    maxPayloadLength: 32768,
    maxSetKeyLength: 32,
    maxCardNameLength: 80,
} as const

export interface DecodedCardPoolRule {
    name: string
    rule: CardPoolRule
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v)
}

// 既存のルール名と重なる場合、「名前 (2)」「名前 (3)」… と連番を付けて上書きを避ける
export function uniqueRuleName(baseName: string, existingNames: readonly string[]): string {
    const existing = new Set(existingNames)
    if (!existing.has(baseName)) return baseName
    for (let n = 2; ; n++) {
        const candidate = `${baseName} (${n})`
        if (!existing.has(candidate)) return candidate
    }
}

// URL やハッシュから #r= の後ろの文字列を取り出す
export function extractCardPoolRulePayload(text: string): string | null {
    const trimmed = text.trim()
    const m = /#r=([A-Za-z0-9._=-]+)/.exec(trimmed)
    if (m) return m[1]!
    if (trimmed.startsWith(V1)) return trimmed
    return null
}

// ルールをリンクのペイロード文字列（"1.<base64url>"）にする
export async function encodeCardPoolRuleLink(name: string, rule: CardPoolRule): Promise<string> {
    const json = JSON.stringify({ name, rule })
    const bytes = new TextEncoder().encode(json)
    return V1 + (await compressBase64Url(bytes as Uint8Array<ArrayBuffer>))
}

// ペイロード文字列（または #r= 付き文字列）を検証してルールに戻す。壊れていたり上限を超えていたら null
export async function decodeCardPoolRuleLink(text: string): Promise<DecodedCardPoolRule | null> {
    const payload = extractCardPoolRulePayload(text)
    if (!payload || !payload.startsWith(V1)) return null
    if (payload.length > CARD_POOL_LINK_LIMITS.maxPayloadLength) return null
    const body = payload.slice(V1.length).replace(/=+$/, "")
    if (body === "" || !/^[A-Za-z0-9_-]+$/.test(body)) return null

    let raw: Uint8Array
    try {
        raw = await decompressBase64Url(body)
    } catch {
        return null
    }
    let parsed: unknown
    try {
        const json = new TextDecoder("utf-8", { fatal: true }).decode(raw)
        parsed = JSON.parse(json)
    } catch {
        return null
    }
    if (!isPlainObject(parsed)) return null
    if (typeof parsed.name !== "string" || Array.from(parsed.name).length > CARD_POOL_LINK_LIMITS.maxNameLength) {
        return null
    }
    if (!isPlainObject(parsed.rule)) return null
    const r = parsed.rule
    if (!isPlainObject(r.regulation)) return null
    const regResult = parseRegulation(r.regulation)
    if (!("regulation" in regResult)) return null

    let sets: string[] | null
    if (r.sets === null) {
        sets = null
    } else if (Array.isArray(r.sets)) {
        if (r.sets.length === 0 || r.sets.length > CARD_POOL_LINK_LIMITS.maxSets) return null
        const out: string[] = []
        for (const s of r.sets) {
            if (typeof s !== "string" || s.length === 0 || s.length > CARD_POOL_LINK_LIMITS.maxSetKeyLength) return null
            out.push(s)
        }
        sets = out
    } else {
        return null
    }

    if (!Array.isArray(r.banned) || !Array.isArray(r.limits)) return null
    if (r.banned.length + r.limits.length > CARD_POOL_LINK_LIMITS.maxCardRules) return null

    const banned: string[] = []
    for (const b of r.banned) {
        if (typeof b !== "string" || b.length === 0 || b.length > CARD_POOL_LINK_LIMITS.maxCardNameLength) return null
        banned.push(b)
    }
    const limits: { name: string; max: 1 | 2 }[] = []
    for (const item of r.limits) {
        if (!isPlainObject(item)) return null
        if (typeof item.name !== "string" || item.name.length === 0 || item.name.length > CARD_POOL_LINK_LIMITS.maxCardNameLength) return null
        if (item.max !== 1 && item.max !== 2) return null
        limits.push({ name: item.name, max: item.max })
    }

    return {
        name: parsed.name,
        rule: {
            regulation: regResult.regulation,
            sets,
            banned,
            limits,
        },
    }
}
