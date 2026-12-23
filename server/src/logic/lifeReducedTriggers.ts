// 効果でライフが減ったあとの誘発（#1886）。ライフを減らす経路ごとに書き足すと漏れるため、
// 相手のライフを効果で減らした経路（lifeCrush と同じ並び）はここを通す。
// ownLifeDamaged はバーストを聞かずに遅らせ、バーストは ownLifeLost 側の1回だけ聞く（#887）。
// 手札の「ライフが減ったとき召喚できる」は ownLifeLost の列に足される（#1868）。
import { emitEvent } from "./EffectModules"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { fireTrigger } from "./triggers"
import type { CardInstance, CardType, GameState, PlayerId } from "../type"

export function fireLifeReducedByEffect(
    state: GameState,
    loserPid: PlayerId,
    actorPid: PlayerId,
    amount: number,
    sourceType: CardType | undefined,
    self: CardInstance | null,
): void {
    if (amount <= 0 || state.winner) return
    if (actorPid === loserPid) {
        // 自分の効果で自分のライフが減ったときは、原因を問わない ownLifeLost だけ（既存の自分のライフ経路と同じ）
        fireFieldEventTriggers(state, loserPid, "ownLifeLost", undefined, undefined, undefined, undefined, {
            lifeReduced: amount,
            lifeLossCause: { pid: actorPid, kind: "effect", sourceType },
        })
        return
    }
    emitEvent(state, { type: "lifeDamage", pid: loserPid, amount })
    fireFieldEventTriggers(state, loserPid, "ownLifeDamaged", undefined, undefined, undefined, undefined, {
        ...(sourceType !== undefined ? { causeType: sourceType } : {}),
        lifeReduced: amount,
        lifeLossCause: { pid: actorPid, kind: "effect", sourceType },
    }, undefined, undefined, undefined, true)
    fireFieldEventTriggers(state, actorPid, "opponentLifeDamaged")
    fireFieldEventTriggers(state, loserPid, "ownLifeLost", undefined, undefined, undefined, undefined, {
        lifeReduced: amount,
        lifeLossCause: { pid: actorPid, kind: "effect", sourceType },
    })
    if ((sourceType === "spirit" || sourceType === "ultimate") && self && !state.winner) {
        fireFieldEventTriggers(state, actorPid, "ownSpiritReducedLife", { pid: actorPid, inst: self })
        if (!state.winner) fireTrigger(state, actorPid, self, "onLifeReduced")
    }
}
