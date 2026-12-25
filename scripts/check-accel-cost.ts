// 【アクセル：コストN(軽減)】と handActivated の cost を照らす（validate-cards.ts から呼ぶ）。
// 2026-12-26 に、軽減3つのカード2枚（BS38-RV002・BS39-RV021）が2つで入っていて、1コスト余計に払わせていた
import type { CardData } from "../server/src/type"

const SYMBOLS: Record<string, string> = { 赤: "red", 紫: "purple", 緑: "green", 白: "white", 黄: "yellow", 青: "blue", 極: "ultimate", 神: "god" }

export function findAccelCostMismatches(cards: readonly CardData[]): { cardId: string; message: string }[] {
    const issues: { cardId: string; message: string }[] = []
    for (const card of cards) {
        const texts = [...(card.effect ?? "").matchAll(/【アクセル：コスト(\d+)\(([^)]*)\)】/g)]
        const entries = card.effects.filter((e) => e.kind === "handActivated" && "pay" in e.cost)
        if (texts.length !== 1 || entries.length !== 1) continue // 2つ以上あるカードは、どれがどれか決められない
        const [, pay, inner] = texts[0]!
        const cost = (entries[0] as unknown as { cost: { pay: number; reduction?: string[] } }).cost
        const got = [...(cost.reduction ?? [])].sort()
        const colored = [...inner!.matchAll(/([赤紫緑白黄青極神])(\d)/g)].flatMap((m) => Array.from({ length: Number(m[2]) }, () => SYMBOLS[m[1]!]!)).sort()
        // 「(3)」のように色が書かれていないときは、数だけ照らす
        const ok = cost.pay === Number(pay) && (colored.length > 0 ? colored.join() === got.join() : got.length === Number(inner))
        if (!ok) issues.push({ cardId: card.cardId, message: `${card.name}: ${texts[0]![0]} なのに cost が { pay: ${cost.pay}, reduction: ${got.join("・")} }` })
    }
    return issues
}
