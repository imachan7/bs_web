// 効果文と、自分の創界神ネクサスのコアの取り方（takeGrandwalkerCores の share）の食い違いを検査する。
// 「創界神ネクサスのコアN個を」は複数から合わせて出してよい（Q1165）ので spread、「〜1つのコアN個を」だけが one。
// 手で one と書いて、同名の創界神ネクサスから合わせて出せないカードが8枚あった（2026-12-30）
import type { CardData } from "../server/src/type"

export function checkGrandwalkerCoreText(c: CardData, add: (cardId: string, message: string) => void): void {
    const text = String(c.effect ?? "").normalize("NFKC")
    const walk = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(walk)
        if (!node || typeof node !== "object") return
        const rec = node as Record<string, unknown>
        const pick = rec.pick as { side?: string; self?: true } | undefined
        if (rec.type === "takeGrandwalkerCores" && pick?.self !== true && typeof rec.count === "number" && rec.count > 1) {
            const oneInText = new RegExp(`1つのコア${rec.count}個`).test(text)
            const manyInText = new RegExp(`(?<!1つの)コア${rec.count}個`).test(text)
            if (rec.share === "one" && !oneInText && manyInText) add(c.cardId, `効果文は「コア${rec.count}個」で、創界神ネクサス「1つの」と書いていない。share は "spread"（Q1165）`)
            if (rec.share === "spread" && oneInText && !manyInText) add(c.cardId, `効果文は創界神ネクサス「1つのコア${rec.count}個」。share は "one"`)
        }
        Object.values(rec).forEach(walk)
    }
    walk(c.effects)
}
