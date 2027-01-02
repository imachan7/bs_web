// 効果データが指定するカード名に、実在のカードが1枚も当たらないものを拾う（名前の打ち間違い・完全一致と部分一致の取り違え）
import fs from "node:fs"
import path from "node:path"
import type { CardData } from "../server/src/type"

const EXACT = new Set(["name", "nameIs", "cardName", "excludeName", "excludeNames", "spiritName", "braveName", "hostName", "sourceName", "attackerName", "winnerName"])
const PARTIAL = new Set(["names", "nameIncludes", "nameContains", "nameExcludes", "grandwalkerNameIncludes", "braveNameContains", "winnerNameContains", "summonedNameIncludes", "hostNameContains"])

// 元データ（data/staging）にも無い名前。収録したら消す
const NOT_RELEASED = new Set(["魔界七将デスペルト", "ケルディム", "サバーニャ", "シン・ゴジラ(第4形態)", "ミネバ", "ミネバ・ラオ・ザビ", "ラクス・クライン"])

export function findUnknownCardNames(cards: CardData[]): { cardId: string; message: string }[] {
    const names = new Set(cards.map((c) => c.name))
    // 実装前のカードを名前で指すことがあるので、元データの名前も実在とみなす
    const staging = path.join(__dirname, "../data/staging")
    for (const f of fs.readdirSync(staging).filter((x) => x.endsWith(".json"))) {
        const data: unknown = JSON.parse(fs.readFileSync(path.join(staging, f), "utf-8"))
        if (Array.isArray(data)) for (const c of data as { name?: string }[]) if (c.name !== undefined) names.add(c.name)
    }
    const partialHit = new Map<string, boolean>()
    const includes = (s: string): boolean => {
        const known = partialHit.get(s) ?? [...names].some((n) => n.includes(s))
        partialHit.set(s, known)
        return known
    }
    const issues: { cardId: string; message: string }[] = []
    const walk = (node: unknown, cardId: string, effectId: string): void => {
        if (Array.isArray(node)) return node.forEach((x) => walk(x, cardId, effectId))
        if (typeof node !== "object" || node === null) return
        for (const [key, value] of Object.entries(node)) {
            if (EXACT.has(key) || PARTIAL.has(key)) {
                for (const s of Array.isArray(value) ? value : [value]) {
                    if (typeof s !== "string" || NOT_RELEASED.has(s)) continue
                    if (EXACT.has(key) ? names.has(s) : includes(s)) continue
                    const hint = EXACT.has(key) && includes(s) ? "。名前の一部なら nameIncludes／nameContains で書く" : ""
                    issues.push({ cardId, message: `${effectId}：${key} の「${s}」に当たるカードが1枚も無い${hint}` })
                }
            }
            walk(value, cardId, effectId)
        }
    }
    for (const c of cards) for (const e of c.effects) walk(e, c.cardId, e.id)
    return issues
}
