// 内部専用 summonPreludeResumeInternal：summonPrelude（BS39-023 等）の疲労を相手が防ぐか確認したあと、
// 防がれた場合は支払いを選び直して召喚を再開する
import type { ActionHandler, ActionRegistry } from "./types"
import { doPlayerSummonAction } from "../playerSummon"
import { resolveFreeSummonPreludeStep, type SummonPreludeResolution } from "../summonPrelude"
import { resolveAction } from "../EffectModules"
import { summonMinCores } from "../GameState"
import { getCard } from "../GameState"

const summonPreludeResumeInternalHandler: ActionHandler<"summonPreludeResumeInternal"> = (ctx, action) => {
    const { state } = ctx
    const pid = action.summonerPid
    const decided: Record<string, "prevented" | "declined"> = { ...action.decided }
    let targetNegateDeclined = action.targetNegateDeclined ? [...action.targetNegateDeclined] : undefined
    let repaid: SummonPreludeResolution["repaid"]

    if (action.step.kind === "targetNegate") {
        const decision = state.payNegateDecision
        const paid = decision !== undefined && decision.targetInstanceId === action.step.targetInstanceId && decision.paid
        if (decision !== undefined && decision.targetInstanceId === action.step.targetInstanceId) {
            delete state.payNegateDecision
        }
        if (paid) {
            decided[action.step.key] = "prevented"
        } else {
            targetNegateDeclined = [...(targetNegateDeclined ?? []), action.step.key]
        }
    } else if (action.step.kind === "exhaustPrevent") {
        decided[action.step.key] = action.step.prevented === true ? "prevented" : "declined"
    } else if (action.step.kind === "repaid") {
        const player = state.players[pid]
        const cardId = action.summon.fromTegamotoFaceDown ? player.tegamotoFaceDown[action.summon.handIndex] : action.summon.fromTegamoto ? player.tegamoto[action.summon.handIndex] : player.hand[action.summon.handIndex]
        const minCores = cardId !== undefined ? summonMinCores(state, pid, getCard(cardId)) : 1
        repaid = {
            placeCores: action.placeCores ?? minCores,
            ...(action.placeSoulCore ? { placeSoulCore: true as const } : {}),
            ...(action.paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
        }
    } else {
        const _exhaustive: never = action.step
        throw new Error(`未対応の summonPreludeResumeInternal step: ${JSON.stringify(_exhaustive)}`)
    }

    const resolution: SummonPreludeResolution = {
        decided,
        ...(targetNegateDeclined !== undefined ? { targetNegateDeclined } : {}),
        ...(repaid !== undefined ? { repaid } : {}),
    }
    doPlayerSummonAction(state, pid, action.summon, resolution)
}

const freeSummonPreludeStepInternalHandler: ActionHandler<"freeSummonPreludeStepInternal"> = (ctx, action) => {
    const resume = resolveFreeSummonPreludeStep(ctx.state, ctx.owner, action, ctx.chosenOption, ctx.targetInstanceId)
    if (resume !== null) resolveAction(ctx.state, ctx.owner, ctx.self, resume)
}

export default {
    summonPreludeResumeInternal: summonPreludeResumeInternalHandler,
    freeSummonPreludeStepInternal: freeSummonPreludeStepInternalHandler,
} satisfies Partial<ActionRegistry>
