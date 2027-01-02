// 内部専用 summonEffectLifeTollResume / nexusDeployLifeTollResume：
// globalConstraint "lifeToll"（gate:"summonEffect"：BS42-003・BS42-009）の確認待ち・支払い後再開
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import type { ActionHandler, ActionRegistry } from "./types"
import { lifeTollRequirementsForSummonEffect } from "../../../../shared/rules/lifeToll"
import { fireLifeTollLost, isLifeTollPayOption, payLifeTolls } from "../lifeToll"
import { findInstanceAnywhere, getCard, log, pushResumeFrames } from "../GameState"
import { fireSummonTrigger } from "../triggers"
import { fireDeployColumn, fireNexusDeployed, notifyNexusDeployed } from "../fieldEventTriggers"

const summonEffectLifeTollResumeHandler: ActionHandler<"summonEffectLifeTollResume"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    const inst = findInstanceAnywhere(state, action.instanceId)
    if (!inst) return
    if (action.paid !== true) {
        if (!isLifeTollPayOption(chosenOption)) {
            log(state, `${getCard(inst.cardId).name}：ライフのコアをボイドに置かなかったため召喚時効果は発揮されなかった。`)
            return
        }
        const reqs = lifeTollRequirementsForSummonEffect(state, owner, inst, false)
        const ok = payLifeTolls(state, owner, reqs, "now")
        if (!ok) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: owner, action: { ...action, paid: true } }])
            return
        }
    }
    fireSummonTrigger(
        state,
        owner,
        inst,
        action.byFushi === true,
        action.onlyEffectIds,
        action.byBurst === true,
        action.paidWithSoulCore,
        action.paidOriginalCost,
        true,
        action.takeover,
        undefined,
        action.allowWhileWaiting,
    )
}

const nexusDeployLifeTollResumeHandler: ActionHandler<"nexusDeployLifeTollResume"> = (ctx, action) => {
    const { state, owner, chosenOption } = ctx
    const inst = nexusInstances(state.players[owner]).find((n) => n.instanceId === action.instanceId)
    if (!inst) {
        notifyNexusDeployed(state, owner)
        return
    }
    if (action.paid !== true) {
        if (!isLifeTollPayOption(chosenOption)) {
            log(state, `${getCard(inst.cardId).name}：ライフのコアをボイドに置かなかったため配置時効果は発揮されなかった。`)
            fireDeployColumn(state, owner, inst, action.placedTogether, null)
            return
        }
        const reqs = lifeTollRequirementsForSummonEffect(state, owner, inst, true)
        const ok = payLifeTolls(state, owner, reqs, "now")
        if (!ok) return
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: owner, action: { ...action, paid: true } }])
            return
        }
    }
    fireNexusDeployed(state, owner, inst, action.placedTogether, action.fromHand === true, action.paidWithSoulCore, true)
}

// 召喚のために払ったライフが減った後の誘発・バースト（召喚が終わってから解決する）
const lifeTollLostInternalHandler: ActionHandler<"lifeTollLostInternal"> = (ctx, action) => fireLifeTollLost(ctx.state, ctx.owner, action.lifeReduced, action.burst)

// F55B-6（BS55-052・Q8671）：配置時効果前割り込み（freeSummonFromHand.opponentDeployTriggerNexusDeployed）解決後にネクサス配置手続きへ戻る
const nexusDeployBeforeResumeInternalHandler: ActionHandler<"nexusDeployBeforeResumeInternal"> = (ctx, action) => {
    const { state } = ctx
    const inst = nexusInstances(state.players[action.ownerPid]).find((n) => n.instanceId === action.instanceId)
    if (!inst) {
        notifyNexusDeployed(state, action.ownerPid)
        return
    }
    fireNexusDeployed(state, action.ownerPid, inst, action.placedTogether, action.fromHand === true, action.paidWithSoulCore, action.skipLifeToll === true, true)
}

export default {
    lifeTollLostInternal: lifeTollLostInternalHandler,
    summonEffectLifeTollResume: summonEffectLifeTollResumeHandler,
    nexusDeployLifeTollResume: nexusDeployLifeTollResumeHandler,
    nexusDeployBeforeResumeInternal: nexusDeployBeforeResumeInternalHandler,
} satisfies Partial<ActionRegistry>
