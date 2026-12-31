// 両面カード（表と裏）の相互参照を検証する（docs/design/TENSEI.md §2・§4）。
// 読み込み時（data/loadCards.ts）と validate:cards の両方から同じ検査を呼ぶ。
import type { CardData } from "../server/src/type"

export interface FacePairIssue {
    cardId: string
    message: string
}

export function findFacePairIssues(cards: readonly CardData[]): FacePairIssue[] {
    const byId = new Map(cards.map((c) => [c.cardId, c]))
    const issues: FacePairIssue[] = []
    for (const c of cards) {
        if (c.face === "front") {
            const back = byId.get(c.backFace)
            if (!back) {
                issues.push({ cardId: c.cardId, message: `${c.name}: 裏面 ${c.backFace} が見つかりません` })
            } else if (back.face !== "back") {
                issues.push({ cardId: c.cardId, message: `${c.name}: 裏面 ${c.backFace} が face:"back" ではありません` })
            } else if (back.frontFace !== c.cardId) {
                issues.push({ cardId: c.cardId, message: `${c.name}: 裏面 ${c.backFace} の frontFace（${back.frontFace}）が一致しません` })
            }
        } else if (c.face === "back") {
            const front = byId.get(c.frontFace)
            if (!front) {
                issues.push({ cardId: c.cardId, message: `${c.name}: 表面 ${c.frontFace} が見つかりません` })
            } else if (front.face !== "front") {
                issues.push({ cardId: c.cardId, message: `${c.name}: 表面 ${c.frontFace} が face:"front" ではありません` })
            } else if (front.backFace !== c.cardId) {
                issues.push({ cardId: c.cardId, message: `${c.name}: 表面 ${c.frontFace} の backFace（${front.backFace}）が一致しません` })
            }
            if ((c.reduction as readonly unknown[]).length > 0) {
                issues.push({ cardId: c.cardId, message: `${c.name}: 裏面のカードに軽減シンボルが書かれています` })
            }
        }
    }
    return issues
}

export function assertValidCardFaces(cards: readonly CardData[]): void {
    const issues = findFacePairIssues(cards)
    if (issues.length > 0) {
        const lines = issues.map((i) => `[${i.cardId}] ${i.message}`).join("\n")
        throw new Error(`両面カードの表裏の組が不正です:\n${lines}`)
    }
}
