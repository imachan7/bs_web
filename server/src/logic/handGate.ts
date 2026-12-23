// カードが手札に入ってよいかの問い合わせ。判定本体は shared/rules/handGate.ts の handGainDenial 1か所
import type { Color, GameState, PlayerId } from "../type"
import { handGainDenial as sharedHandGainDenial, type HandGainFrom } from "../../../shared/rules/handGate"

export type { HandGainFrom }

// 手札にカードを加えてよいか。止めるなら理由、よいなら null。
export function handGainDenial(
    state: GameState,
    q: { pid: PlayerId; from: HandGainFrom; cause: "effect" | "rule"; srcColors?: Color[] | undefined },
): string | null {
    return sharedHandGainDenial(state, q, state.currentEffectSource)
}
