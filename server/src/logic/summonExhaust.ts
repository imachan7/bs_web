// kind:"optionalSummonExhausted"（P16-03）：召喚の手順の先頭（召喚時効果を集める前）で、疲労状態で召喚するかを聞き、
// 選んだら「そうしたとき」を解決する。ふつうの召喚は使い方の一覧で選ぶので聞かず、doSummon が答えを持たせる。
// 「そうしたとき」は召喚時効果より前に解決する（2026-12-23 ユーザー確認。この効果の解決の途中だから）
import type { CardInstance, EffectAction, GameState, PlayerId } from "../type"
import type { SummonExhaustAnswer } from "../../../shared/rules/summonMode"
import { summonExhaustChoice } from "../../../shared/rules/summonExhaustChoice"
import { noteCoverage } from "../../../shared/coverage"
import { resolveAction } from "./EffectModules"
import { getCard, pushResumeFrames } from "./GameState"
import { requestChoice } from "./targeting"
import { summonRestBlocked } from "./summonInstance"

type SummonSequenceAction = Extract<EffectAction, { type: "summonSequence" }>

// "suspended" は選択待ちが立って、続きを再開スタックへ積んだ（呼び出し側はそのまま戻る）
export function settleSummonExhaust(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    answer: SummonExhaustAnswer | undefined,
    sequence: (answer: SummonExhaustAnswer) => SummonSequenceAction,
): "continue" | "suspended" {
    if (answer === "settled") return "continue"
    if (answer === undefined) {
        // 疲労状態で召喚された個体・回復状態で召喚する効果が優先する召喚には聞かない。対話なし（AI を含む）は「いいえ」
        if (inst.isRested || summonRestBlocked(state, pid, inst)) return "continue"
        if (summonExhaustChoice(state, pid, inst.cardId) === null || !state.interactiveTargets) return "continue"
        const yes = "疲労状態で召喚する"
        const ask: EffectAction = { type: "chooseActionMode", modes: [{ label: yes, actions: [sequence("chosen")] }, { label: "疲労状態で召喚しない", actions: [sequence("settled")] }] }
        requestChoice(state, pid, `${getCard(inst.cardId).name}：疲労状態で召喚しますか`, [], false, ask, inst, "option", [yes, "疲労状態で召喚しない"])
        return state.pendingChoice ? "suspended" : "continue"
    }
    // chosen：疲労状態にして（疲労する、ではないので疲労の出来事は起こさない。Q20431）「そうしたとき」を解決する
    if (!summonRestBlocked(state, pid, inst)) inst.isRested = true
    const choice = summonExhaustChoice(state, pid, inst.cardId)
    if (choice === null) return "continue"
    const { source, effect } = choice
    noteCoverage(effect, "optionalSummonExhausted")
    resolveAction(state, pid, source, effect.then, undefined, undefined, undefined, undefined, undefined, source.cardId, undefined, undefined, source.instanceId)
    if (!state.pendingChoice) return "continue"
    pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: sequence("settled") }])
    return "suspended"
}
