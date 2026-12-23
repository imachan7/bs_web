// ライフを減らすアクション（ライフを増やすのは placeCores の to:"life"）
import { lifeLossAllowed, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { lifeCoresRedirectToVoid, lifeSoulInclusionDecision, spiritLifeSource, takeLifeCores } from "../lifeCores"
import { finishHandLifeGuardThenPay, tegamotoLifeDamageGuardDecision } from "../tegamotoLifeGuard"
import type { ActionHandler, ActionRegistry } from "./types"
import { log } from "../GameState"
import { fireTrigger } from "../triggers"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

// BS15-X01刀の覇王ムサシード・アシュライガーLv3：相手のライフのコアをcount個、相手のリザーブへ置く
// （相手のライフがcountに満たなければあるだけ移す。0枚なら不発）
const opponentLifeToReserveHandler: ActionHandler<"opponentLifeToReserve"> = (ctx, action) => {
    const { state, opp, sourceName } = ctx
    const target = state.players[opp]
    const allowed = lifeLossAllowed(state, { pid: opp, amount: Math.min(action.count, target.life), cause: "effect", actorPid: ctx.owner, sourceType: ctx.srcType, extraSourceTypes: ctx.srcExtraTypes, sourceInstance: ctx.self ?? undefined })
    if (allowed <= 0) {
        log(state, `${sourceName}：${target.name}のライフが無いため発動しなかった。`)
        return
    }
    const guard = tegamotoLifeDamageGuardDecision(state, ctx.owner, opp, action, ctx.self, sourceName, ctx.chosenOption)
    if (guard.kind === "asked" || guard.kind === "guarded") return
    const cap = guard.kind === "capped" ? guard.maxDamage : action.lifeGuardCap
    const thenPay = guard.kind === "capped" ? guard.thenPay : undefined
    const effectiveAllowed = cap !== undefined ? Math.min(allowed, cap) : allowed
    const nextAction = cap !== undefined ? { ...action, lifeGuardCap: cap } : action
    const dest = lifeCoresRedirectToVoid(state, opp, spiritLifeSource(ctx.owner, ctx.srcType, ctx.self)) ? "redirectedVoid" : "reserve"
    const soulDecision = lifeSoulInclusionDecision(state, ctx.owner, opp, effectiveAllowed, dest, nextAction, ctx.self, sourceName, ctx.chosenOption)
    if (soulDecision === "asked") {
        finishHandLifeGuardThenPay(state, thenPay)
        return
    }
    const { taken: moved, soulTaken } = takeLifeCores(state, opp, effectiveAllowed, dest, { soulFromLife: soulDecision })
    recordLifeLoss(state, opp, moved, ctx.self, "effect")
    if (dest === "redirectedVoid") {
        if (soulTaken) target.reserve += 1
        log(state, `${sourceName}：${target.name}のライフのコア${moved}個を${soulTaken ? "ボイド（[ソウルコア]はリザーブ）" : "ボイド"}に置いた。`)
    } else {
        target.reserve += moved
        log(state, `${sourceName}：${target.name}のライフのコア${moved}個をリザーブに置いた。`)
    }
    if (settleLifeZero(state, opp) === "lost") return
    fireFieldEventTriggers(state, opp, "ownLifeLost", undefined, undefined, undefined, undefined, { lifeReduced: moved, lifeLossCause: { pid: ctx.owner, kind: "effect", sourceType: ctx.srcType } })
    if (ctx.srcType === "spirit" && ctx.self) fireFieldEventTriggers(state, ctx.owner, "ownSpiritReducedLife", { pid: ctx.owner, inst: ctx.self })
    // アルティメットの効果によるライフ減少も同じ出来事で流す。主体がアルティメットなので、
    // subjectFilter.kinds に ultimate を書いたエントリだけが反応する（BS24-091）
    if (ctx.srcType === "ultimate" && ctx.self) fireFieldEventTriggers(state, ctx.owner, "ownSpiritReducedLife", { pid: ctx.owner, inst: ctx.self })
    // アルティメットの効果によるライフ減少も onLifeReduced を流す（BS28-X06。ownSpiritReducedLife は上で両方とも既に流している）
    if ((ctx.srcType === "spirit" || ctx.srcType === "ultimate") && ctx.self && !state.winner) fireTrigger(state, ctx.owner, ctx.self, "onLifeReduced")
    finishHandLifeGuardThenPay(state, thenPay)
}

const handlers = {
    opponentLifeToReserve: opponentLifeToReserveHandler,
} satisfies Partial<ActionRegistry>

export default handlers
