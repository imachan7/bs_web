// テスト用（BS_DEBUG_CHECKS=1）：アルティメットの置き場に別の種類のカードを入れて試すと、カードの種類を見る判定の不具合を拾えない
// （「フィールドのコア」を取る効果が実在のアルティメットに当たらないのを part1073 が見逃した。2026-12-30）
import type { GameState } from "../../type"
import { getCard } from "../GameState"

export function checkUltimateZone(state: GameState): void {
    if (process.env.BS_DEBUG_CHECKS !== "1") return
    for (const p of Object.values(state.players)) {
        const wrong = p.field.ultimates.find((u) => getCard(u.cardId).type !== "ultimate")
        if (wrong) throw new Error(`アルティメットの置き場に、アルティメットでない ${wrong.cardId} がいる（テストは実在のアルティメットで組む）`)
    }
}
