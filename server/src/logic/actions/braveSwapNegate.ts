// kind:"targetNegateByBraveSwap"（F1012-30・CB12-023）の確認応答ハンドラ。
// 手元のブレイヴを選び、合体ブレイヴが2つ以上なら外す側も選んで1コスト払い入れ替える
import type { ActionHandler } from "./types"
import { getCard } from "../GameState"
import { findSpiritAny, requestChoice } from "../EffectModules"
import { braveSwapHostBraves, executeBraveSwapNegate } from "../targetNegate"

export const braveSwapNegateDecideHandler: ActionHandler<"braveSwapNegateDecide"> = (ctx, action) => {
    const { state, chosenCardIndex, chosenOption } = ctx
    const found = findSpiritAny(state, action.targetInstanceId)
    if (!found) {
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    if (action.stage === "pickTegamoto") {
        if (chosenCardIndex === undefined) {
            state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
            ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
            return
        }
        const hostBraves = braveSwapHostBraves(state, found.pid, found.inst)
        if (hostBraves.length === 0) {
            state.payNegateDecision = { targetInstanceId: action.targetInstanceId, paid: false }
            ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
            return
        }
        if (hostBraves.length >= 2) {
            const names = hostBraves.map((b) => getCard(b.cardId).name)
            const optionLabels = hostBraves.map((b, i) =>
                names.filter((n) => n === names[i]).length > 1
                    ? `${names[i]}（${names.slice(0, i + 1).filter((n) => n === names[i]).length}つ目）`
                    : names[i]!,
            )
            requestChoice(
                state,
                ctx.owner,
                `${action.sourceName}：手元と入れ替える合体ブレイヴを選んでください`,
                [],
                false,
                {
                    type: "braveSwapNegateDecide",
                    stage: "pickHostBrave",
                    targetInstanceId: action.targetInstanceId,
                    tegamotoIndex: chosenCardIndex,
                    hostBraveInstanceIds: hostBraves.map((b) => b.instanceId),
                    optionLabels,
                    pay: action.pay,
                    sourceName: action.sourceName,
                    resume: action.resume,
                },
                ctx.self,
                "option",
                optionLabels,
                found.pid,
                undefined,
                { optionCards: hostBraves.map((b) => ({ cardId: b.cardId, zone: "field" as const, note: "手元に置く" })) },
            )
            return
        }
        const paid = executeBraveSwapNegate(state, found.pid, found.inst, hostBraves[0]!, chosenCardIndex, action.pay)
        state.payNegateDecision = paid
            ? { targetInstanceId: action.targetInstanceId, paid: true, label: "ブレイヴを入れ替えて効果を受けなかった" }
            : { targetInstanceId: action.targetInstanceId, paid: false }
        ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
        return
    }
    const index = chosenOption === undefined ? -1 : action.optionLabels.indexOf(chosenOption)
    const oldId = index >= 0 ? action.hostBraveInstanceIds[index] : undefined
    const oldBrave = oldId !== undefined ? braveSwapHostBraves(state, found.pid, found.inst).find((b) => b.instanceId === oldId) : undefined
    const paid = oldBrave !== undefined && executeBraveSwapNegate(state, found.pid, found.inst, oldBrave, action.tegamotoIndex, action.pay)
    state.payNegateDecision = paid
        ? { targetInstanceId: action.targetInstanceId, paid: true, label: "ブレイヴを入れ替えて効果を受けなかった" }
        : { targetInstanceId: action.targetInstanceId, paid: false }
    ctx.resolve(action.resume, { targetInstanceId: action.targetInstanceId })
}
