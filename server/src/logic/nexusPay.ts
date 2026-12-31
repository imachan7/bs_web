// ネクサスの配置コストの支払い方の決め方（validateSetNexus・doSetNexus 共用）
import { canPayNexusCostByMill } from "../../../shared/cost"
import type { GameState, PaySource, PlayerId } from "../type"

// ネクサスの配置コストをデッキ破棄で支払う枚数を決める。
// **コア払いとの併用はできない**（2026-08-24 ユーザー確認）。返る値は 0（全額コア）か cost（全額デッキ破棄）のみ。
// millPay が渡っていればその意思表示、無ければ「コアで足りるならコア、足りなければ全額デッキ」を自動選択（AI・旧クライアント向け）。
// validateSetNexus と doSetNexus が同じ値を出すよう、必ずこの関数を通すこと
export function nexusMillPayAmount(
    state: GameState,
    pid: PlayerId,
    cost: number,
    maintain: number,
    paySources: PaySource[] | undefined,
    millPay?: number,
): number {
    if (!canPayNexusCostByMill(state, pid)) return 0
    const player = state.players[pid]
    if (cost > player.deck.length) return 0 // 全額は払えない＝デッキ破棄という選択肢自体がない
    if (millPay !== undefined) return millPay > 0 ? cost : 0
    const fromSources = (paySources ?? []).reduce((sum, s) => sum + Math.max(0, s.count), 0)
    const available = player.reserve + fromSources
    return available < cost + maintain ? cost : 0
}
