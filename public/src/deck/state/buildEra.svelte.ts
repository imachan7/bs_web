// 「どの時代のルールで作るか」（2026-12-23 ユーザー案）。選ぶと、その時代より後のカードを一覧から外し、禁止・制限に札を付ける。
// 入れること自体は止めない（あとで時代を変えることもあるので、使えないものはデッキ欄に並べるだけ）
import type { CardData } from "../../../../server/src/type"
import { eraIndexOfCardId, ERAS } from "../../../../shared/deckEra"
import { banlistForEra, eraHasBanlist, regulationProblems } from "../../../../shared/rules/regulation"
import { cardStore } from "./cards.svelte"
import { deckCards } from "./deck.svelte"

const STORAGE_KEY = "bs_build_era"

function load(): number | null {
    try {
        const n = Number(localStorage.getItem(STORAGE_KEY) ?? "")
        return localStorage.getItem(STORAGE_KEY) !== null && Number.isInteger(n) && n >= 0 && n < ERAS.length ? n : null
    } catch {
        return null
    }
}

export const buildEra = $state<{ era: number | null }>({ era: load() })

export function setBuildEra(era: number | null): void {
    buildEra.era = era
    try {
        if (era === null) localStorage.removeItem(STORAGE_KEY)
        else localStorage.setItem(STORAGE_KEY, String(era))
    } catch {
        // 保存できない環境では、開いている間だけ覚える
    }
}

const lists = $derived.by(() => {
    if (buildEra.era === null || !cardStore.banlistLoaded) return null
    const b = banlistForEra(buildEra.era)
    return b ? { banned: new Set(b.banned), limit1: new Set(b.limit1), limit20: new Set(b.limit20) } : null
})

export type EraMark = "out" | "banned" | "limit1" | "limit20"

export function eraMarkOf(card: CardData): EraMark | null {
    if (buildEra.era === null) return null
    const idx = eraIndexOfCardId(card.cardId)
    if (idx === null || idx > buildEra.era) return "out"
    if (lists?.banned.has(card.name)) return "banned"
    if (lists?.limit1.has(card.name)) return "limit1"
    if (lists?.limit20.has(card.name)) return "limit20"
    return null
}

export const ERA_MARK_LABELS: Record<EraMark, string> = { out: "時代外", banned: "禁止", limit1: "制限1", limit20: "制限20" }

// いまのデッキのうち、選んだ時代では使えないもの
export function buildEraProblems(): string[] {
    if (buildEra.era === null || !cardStore.loaded || deckCards.size === 0) return []
    const banlist = eraHasBanlist(buildEra.era) && cardStore.banlistLoaded
    return regulationProblems(Object.fromEntries(deckCards), { from: null, to: buildEra.era, banlist })
}
