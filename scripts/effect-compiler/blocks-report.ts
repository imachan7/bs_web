// 開発用の弾（§5.7）の全カードに splitBlocks をかけ、§5.2 の敷き詰めが崩れていないかと
// unparsed になった見出し行の形を数える開発用の報告（EFFECT_COMPILER §6 単位A の終わりの条件）
import { loadCardsBySet } from "../../data/loadCards"
import { DEV_SETS } from "./types"
import { splitBlocks } from "./blocks"
import type { Span } from "./types"

function tilingBroken(effect: string, spans: Span[]): boolean {
    const sorted = [...spans].sort((a, b) => a.start - b.start)
    let cursor = 0
    for (const s of sorted) {
        if (s.start < cursor || s.start > cursor) return true
        cursor = s.end
    }
    return cursor !== effect.length
}

const bySet = loadCardsBySet()
let cards = 0
let headerLines = 0
let unparsedLines = 0
let broken = 0
const unparsedShapes = new Map<string, number>()
const brokenCards: string[] = []

for (const [set, arr] of bySet) {
    if (!DEV_SETS.test(set)) continue
    for (const card of arr) {
        if (!card.effect) continue
        cards++
        const { blocks, unparsed, ignored } = splitBlocks(card.effect)
        headerLines += blocks.filter((b) => b.header !== null).length
        unparsedLines += unparsed.length
        const spans = [...blocks.map((b) => b.span), ...unparsed.map((u) => u.span), ...ignored.map((i) => i.span)]
        if (tilingBroken(card.effect, spans)) {
            broken++
            if (brokenCards.length < 10) brokenCards.push(card.cardId)
        }
        for (const u of unparsed) {
            const shape = u.text.trim().replace(/\d+/g, "N")
            unparsedShapes.set(shape, (unparsedShapes.get(shape) ?? 0) + 1)
        }
    }
}

console.log(`カード数: ${cards}`)
console.log(`見出し行数: ${headerLines}`)
console.log(`unparsed 行数: ${unparsedLines}`)
console.log(`敷き詰めが崩れたカード数: ${broken}${broken ? ` (${brokenCards.join(", ")})` : ""}`)
console.log("unparsed の形の上位20（数字を N に均す）:")
for (const [shape, n] of [...unparsedShapes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
    console.log(`  ${String(n).padStart(4)}  ${shape}`)
}
