// kind:"optionalSummonExhausted"（P16-03）：召喚するとき疲労状態で召喚することを選べるか。
// 選ぶかどうかは召喚の方式（SummonMode の exhausted）として操作に載り、画面の選択肢は summonModesFor が出す。
import type { CardInstance, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"

export type SummonExhaustChoice = { source: CardInstance; effect: Extract<EffectDef, { kind: "optionalSummonExhausted" }> }

// 手札・手元の cardId を召喚するとき、疲労状態での召喚を選べる効果（発生源つき）。無ければ null
export function summonExhaustChoice(board: Board, pid: PlayerId, cardId: string): SummonExhaustChoice | null {
    if (board.turnPlayer !== pid) return null
    const summoned = card(cardId)
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "optionalSummonExhausted") continue
            if (summoned.type !== effect.cardType || !summoned.colors.includes(effect.color)) continue
            if (!entryActive(board, pid, source, effect, level)) continue
            return { source, effect }
        }
    }
    return null
}
