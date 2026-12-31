// kind:"targetNegateByKourin"（F0911-18・CB09-064）の確認応答ハンドラ。
// 対象になった自分のスピリットに手札から[ソウルコア]をトラッシュに置いたものとして《煌臨》し、その効果を受けない
import type { ActionHandler } from "./types"
import { pushSameEffectContinuation } from "../GameState"
import { findSpiritAny } from "../EffectModules"
import { executeKourinNegate } from "../targetNegate"

export const kourinNegateDecideHandler: ActionHandler<"kourinNegateDecide"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    const found = findSpiritAny(state, action.targetInstanceId)
    if (!found) {
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    if (action.stage === "afterKourin") {
        const stacked = found.inst.cardId === action.cardId
        state.payNegateDecision = stacked
            ? { targetInstanceId: action.targetInstanceId, paid: true, label: "《煌臨》して効果を受けなかった" }
            : { targetInstanceId: action.targetInstanceId, paid: false }
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    const index = chosenOption === undefined ? -1 : action.optionLabels.indexOf(chosenOption)
    const cardId = index >= 0 ? action.candidateCardIds[index] : undefined
    if (cardId === undefined) {
        state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    const res = executeKourinNegate(state, found.pid, found.inst, cardId)
    if (res === "pending") {
        pushSameEffectContinuation(state, [
            {
                kind: "action",
                actorPid: ctx.owner,
                selfInstanceId: ctx.self ? ctx.self.instanceId : null,
                action: {
                    type: "kourinNegateDecide",
                    stage: "afterKourin",
                    targetInstanceId: action.targetInstanceId,
                    cardId,
                    resume: action.resume,
                },
            },
        ])
        return
    }
    state.payNegateDecision =
        res === "done"
            ? { targetInstanceId: action.targetInstanceId, paid: true, label: "《煌臨》して効果を受けなかった" }
            : { targetInstanceId: action.targetInstanceId, paid: false }
    ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
}
