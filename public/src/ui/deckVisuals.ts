// デッキのグラフィカル表示（切り札・表紙カード・色配分・種別内訳・構築済みコード抽出）
// ロビーとSvelte版デッキビルダーの両方から共通で使う
import type { CardData, CardType, Color } from "../../../server/src/type"
import { DECK_MIN_SIZE } from "../../../data/constants"
import { tr } from "../../../shared/i18n"

const COVERS_STORAGE_KEY = "bsweb:deckCovers"

const RARITY_RANK: Record<string, number> = {
    XX: 7,
    X: 6,
    PX: 5,
    M: 4,
    R: 3,
    U: 2,
    C: 1,
}

const TYPE_RANK: Record<CardType, number> = {
    ultimate: 5,
    spirit: 4,
    brave: 3,
    nexus: 2,
    magic: 1,
}

export const SYMBOL_IMG: Record<Color | "god", string> = {
    red: "/imgs/symbols/red_symbol.png",
    purple: "/imgs/symbols/violet_symbol.png",
    green: "/imgs/symbols/green_symbol.png",
    white: "/imgs/symbols/white_symbol.png",
    yellow: "/imgs/symbols/yellow_symbol.png",
    blue: "/imgs/symbols/blue_symbol.png",
    god: "/imgs/symbols/god_symbol.png",
}

export interface DeckColorSlice {
    color: Color
    count: number
    pct: number
}

export interface DeckVisualSummary {
    total: number
    valid: boolean
    colors: DeckColorSlice[]
    primaryColor: Color
    secondaryColor: Color
    types: Record<CardType, number>
    aceCard: CardData | null
    isManualCover: boolean
}

function readCovers(): Record<string, string> {
    try {
        const raw = localStorage.getItem(COVERS_STORAGE_KEY)
        if (!raw) return {}
        const parsed = JSON.parse(raw)
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {}
        const out: Record<string, string> = {}
        for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "string") out[k] = v
        }
        return out
    } catch {
        return {}
    }
}

function writeCovers(map: Record<string, string>): void {
    try {
        localStorage.setItem(COVERS_STORAGE_KEY, JSON.stringify(map))
    } catch {
        // 保存できない環境では無視する
    }
}

export function getDeckCover(deckName: string): string | null {
    return readCovers()[deckName] ?? null
}

// 保存済みデッキに設定されている表紙カードIDをすべて返す（バトル時の切り札演出に使用）
export function getAllDeckCoverIds(): Set<string> {
    return new Set(Object.values(readCovers()))
}

export function setDeckCover(deckName: string, cardId: string | null): void {
    const map = readCovers()
    if (cardId === null) delete map[deckName]
    else map[deckName] = cardId
    writeCovers(map)
}

export function renameDeckCover(oldName: string, newName: string): void {
    const map = readCovers()
    if (map[oldName] === undefined) return
    map[newName] = map[oldName]
    delete map[oldName]
    writeCovers(map)
}

export function deleteDeckCover(deckName: string): void {
    const map = readCovers()
    if (map[deckName] === undefined) return
    delete map[deckName]
    writeCovers(map)
}

function cardMaxBp(card: CardData): number {
    if (!card.levels || card.levels.length === 0) return 0
    return Math.max(...card.levels.map((lv) => lv.bp))
}

function rarityScore(rarity: string): number {
    const normalized = rarity.trim().toUpperCase()
    return RARITY_RANK[normalized] ?? 0
}

// 構築済みデッキの表示名から商品コード（SD01 等）とタイトル本体を切り分ける
export function parseStarterLabel(key: string, label: string): { code: string; title: string } {
    const cleaned = label.replace(/（構築済み\d+枚）$/, "").trim()
    const m = cleaned.match(/^([A-Za-z]+\d+[A-Za-z]?)\s+(.+)$/)
    if (m) return { code: m[1]!.toUpperCase(), title: m[2]!.trim() }
    const fromKey = key.match(/^([a-z]+\d+[a-z]?)/i)
    return { code: fromKey ? fromKey[1]!.toUpperCase() : tr`構築済み`, title: cleaned }
}

// デッキ内のカード一覧から表紙（切り札）・色構成・タイプ内訳を算出する
export function summarizeDeck(
    cards: Record<string, number>,
    lookup: (cardId: string) => CardData | undefined,
    manualCoverCardId?: string | null,
): DeckVisualSummary {
    let total = 0
    const colorCounts = new Map<Color, number>()
    const types: Record<CardType, number> = { spirit: 0, brave: 0, nexus: 0, magic: 0, ultimate: 0 }
    const candidates: { card: CardData; count: number }[] = []

    for (const [cardId, count] of Object.entries(cards)) {
        if (count <= 0) continue
        total += count
        const card = lookup(cardId)
        if (!card) continue
        types[card.type] = (types[card.type] ?? 0) + count
        for (const c of card.colors) colorCounts.set(c, (colorCounts.get(c) ?? 0) + count)
        candidates.push({ card, count })
    }

    const totalColorWeight = Array.from(colorCounts.values()).reduce((a, b) => a + b, 0)
    const colors: DeckColorSlice[] = Array.from(colorCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([color, count]) => ({
            color,
            count,
            pct: totalColorWeight > 0 ? Math.round((count / totalColorWeight) * 100) : 0,
        }))

    const primaryColor: Color = colors[0]?.color ?? "red"
    const secondaryColor: Color = colors[1] && colors[1].pct >= 20 ? colors[1].color : primaryColor

    // 手動設定された表紙カードがまだデッキ内に残っていれば最優先で使う
    if (manualCoverCardId && (cards[manualCoverCardId] ?? 0) > 0) {
        const manual = lookup(manualCoverCardId)
        if (manual) {
            return {
                total,
                valid: total >= DECK_MIN_SIZE,
                colors,
                primaryColor,
                secondaryColor,
                types,
                aceCard: manual,
                isManualCover: true,
            }
        }
    }

    // 自動選出：高レアリティ（X > PX > M > R）＞ スピリット/アルティメット ＞ 高コスト ＞ 高BP ＞ 採用枚数
    candidates.sort((a, b) => {
        const rDiff = rarityScore(b.card.rarity) - rarityScore(a.card.rarity)
        if (rDiff !== 0) return rDiff
        const tDiff = (TYPE_RANK[b.card.type] ?? 0) - (TYPE_RANK[a.card.type] ?? 0)
        if (tDiff !== 0) return tDiff
        const cDiff = b.card.cost - a.card.cost
        if (cDiff !== 0) return cDiff
        const bpDiff = cardMaxBp(b.card) - cardMaxBp(a.card)
        if (bpDiff !== 0) return bpDiff
        return b.count - a.count
    })

    return {
        total,
        valid: total >= DECK_MIN_SIZE,
        colors,
        primaryColor,
        secondaryColor,
        types,
        aceCard: candidates[0]?.card ?? null,
        isManualCover: false,
    }
}
