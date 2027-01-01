// テスト用（BS_DEBUG_CHECKS=1）：場の置き場に別の種類のカードを入れて試すと、種類や置き場を見る判定の不具合を拾えない
// （「フィールドのコア」を取る効果が実在のアルティメットに当たらないのを part1073 が、
// 「創界神スサノヲすべてを Lv2 として扱う」が本物の創界神ネクサスに当たらないのを BS50-066 のテストが見逃した。2026-12-30）
import type { GameState } from "../../type"
import { getCard } from "../GameState"

// カードの種類ごとの、場の置き場。合体していないブレイヴはスピリット状態としてスピリットの置き場に入る
export function fieldZoneOf(cardId: string): "spirits" | "ultimates" | "nexuses" | "grandwalkers" | "creationStones" {
    const card = getCard(cardId)
    if (card.type === "ultimate") return "ultimates"
    if (card.type === "nexus") {
        if (card.nexusKind === "grandwalker") return "grandwalkers"
        if (card.nexusKind === "creationStone") return "creationStones"
        return "nexuses"
    }
    return "spirits"
}

export function checkFieldZones(state: GameState): void {
    if (process.env.BS_DEBUG_CHECKS !== "1") return
    for (const { field } of Object.values(state.players)) {
        for (const zone of ["spirits", "ultimates", "nexuses", "grandwalkers", "creationStones"] as const) {
            // ネクサスは「スピリットとして扱う」効果でスピリットの置き場に移るので、スピリットの置き場にいてもよい
            const wrong = field[zone].find((i) => fieldZoneOf(i.cardId) !== zone && !(zone === "spirits" && getCard(i.cardId).type === "nexus"))
            if (wrong) throw new Error(`場の置き場 ${zone} に ${wrong.cardId} がいる（正しい置き場は ${fieldZoneOf(wrong.cardId)}。テストは helpers の putOnField で置く）`)
        }
    }
}
