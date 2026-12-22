/**
 * 全カード×全エントリで効果文の節対応（shared/rules/effectSectionMatch.ts）を検査する。
 *
 * 1. 選んだ節の見出しの Lv がエントリの levels と食い違うもの（lvMismatch）
 * 2. 1つに決まらないもの（matched.length !== 1）の件数と上位の形
 *
 * 使い方:
 *   npx tsx scripts/check-effect-sections.ts [--check]
 */
import { loadAllCards } from "../data/loadCards"
import type { CardData, EffectDef } from "../server/src/type"
import { matchEffectSections } from "../shared/rules/effectSectionMatch"

export interface SectionCheckSummary {
    totalCards: number
    totalEntries: number
    uniqueCount: number
    ambiguousZero: number
    ambiguousMulti: number
    lvMismatchUnique: string[]
    lvMismatchAny: string[]
    ambiguousByPattern: [string, number][]
    elapsedMs: number
}

function patternOf(e: EffectDef): string {
    if (e.kind === "triggered") return `triggered:${e.trigger}`
    if (e.kind === "fieldEvent") return `fieldEvent:${e.phase ?? "noPhase"}`
    return e.kind
}

export function checkEffectSections(cards: readonly CardData[] = loadAllCards()): SectionCheckSummary {
    const t0 = Date.now()
    let totalEntries = 0
    let uniqueCount = 0
    let ambiguousZero = 0
    let ambiguousMulti = 0
    const lvMismatchUnique: string[] = []
    const lvMismatchAny: string[] = []
    const patternCounts = new Map<string, number>()

    for (const card of cards) {
        for (const e of card.effects) {
            totalEntries++
            const matched = matchEffectSections(card, e, { stripReminders: true })
            if (matched.length === 1) {
                uniqueCount++
            } else {
                if (matched.length === 0) ambiguousZero++
                else ambiguousMulti++
                const pat = patternOf(e)
                patternCounts.set(pat, (patternCounts.get(pat) ?? 0) + 1)
            }
            const levels = "levels" in e ? e.levels : null
            if (Array.isArray(levels) && levels.length > 0) {
                const bad = matched.find((s) => s.levels !== null && !levels.every((lv) => s.levels!.includes(lv)))
                if (bad !== undefined) {
                    const msg = `${e.id}（${card.name}・${e.kind}）entryLv=[${levels.join(",")}] secLv=[${bad.levels!.join(",")}] 見出し="${bad.heading.replace(/\n/g, " / ")}"`
                    lvMismatchAny.push(msg)
                    if (matched.length === 1) lvMismatchUnique.push(msg)
                }
            }
        }
    }

    const ambiguousByPattern = [...patternCounts.entries()].sort((a, b) => b[1] - a[1])
    return {
        totalCards: cards.length,
        totalEntries,
        uniqueCount,
        ambiguousZero,
        ambiguousMulti,
        lvMismatchUnique,
        lvMismatchAny,
        ambiguousByPattern,
        elapsedMs: Date.now() - t0,
    }
}

if (require.main === module) {
    const checkMode = process.argv.includes("--check")
    const res = checkEffectSections()
    const ambTotal = res.ambiguousZero + res.ambiguousMulti
    console.log(
        `効果文の節対応検査（${res.totalCards}枚 / ${res.totalEntries}エントリ / ${res.elapsedMs}ms）`,
    )
    console.log(`  一意特定: ${res.uniqueCount}件（${((res.uniqueCount / res.totalEntries) * 100).toFixed(1)}%）`)
    console.log(`  1つに決まらない: ${ambTotal}件（0件=${res.ambiguousZero}・複数=${res.ambiguousMulti}）`)
    console.log(`  Lv食い違い（一意特定）: ${res.lvMismatchUnique.length}件`)
    console.log(`  Lv食い違い（複数候補含む）: ${res.lvMismatchAny.length}件`)
    console.log("  1つに決まらない上位の形:")
    for (const [pat, count] of res.ambiguousByPattern.slice(0, 10)) {
        console.log(`    - ${pat}: ${count}件`)
    }
    if (res.lvMismatchUnique.length > 0) {
        console.log("  ❌ Lv食い違い（一意特定）:")
        for (const m of res.lvMismatchUnique.slice(0, 20)) console.log(`    ${m}`)
    }
    if (checkMode && res.lvMismatchUnique.length > 0) {
        process.exit(1)
    }
}
