// kind:"optionalSummonExhausted"：疲労状態で召喚することを選んだ召喚が済んだあとの「そうしたとき」の効果を解決する。
// 召喚時効果などで選択待ちが立っているときは、その続きより後ろ（召喚が済んでから）に積む
import type { GameState, PlayerId } from "../type"
import type { SummonExhaustChoice } from "../../../shared/rules/summonExhaustChoice"
import { noteCoverage } from "../../../shared/coverage"
import { resolveAction } from "./EffectModules"
import { pushResumeFrames } from "./GameState"

export function queueSummonExhaustThen(state: GameState, pid: PlayerId, choice: SummonExhaustChoice): void {
    if (state.winner) return
    const { source, effect } = choice
    noteCoverage(effect, "optionalSummonExhausted")
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: source.instanceId, actorPid: pid, action: effect.then, sourceCardId: source.cardId, sourceInstanceId: source.instanceId }])
        return
    }
    resolveAction(state, pid, source, effect.then, undefined, undefined, undefined, undefined, undefined, source.cardId, undefined, undefined, source.instanceId)
}
