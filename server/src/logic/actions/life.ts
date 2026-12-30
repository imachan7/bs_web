// ライフを減らすアクション（ライフを増やすのは placeCores の to:"life"）
import { lifeLossAllowed, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { lifeCoresRedirectDest, lifeSoulInclusionDecision, spiritEffectLifeLossBonus, spiritLifeSource, takeLifeCores } from "../lifeCores"
import { finishHandLifeGuardThenPay, tegamotoLifeDamageGuardDecision, withoutGuardDecided } from "../tegamotoLifeGuard"
import type { ActionHandler, ActionRegistry } from "./types"
import { log } from "../GameState"
import { fireLifeReducedByEffect } from "../lifeReducedTriggers"

// BS15-X01刀の覇王ムサシード・アシュライガーLv3：相手のライフのコアをcount個、相手のリザーブへ置く
// （相手のライフがcountに満たなければあるだけ移す。0枚なら不発）
const opponentLifeToReserveHandler: ActionHandler<"opponentLifeToReserve"> = (ctx, action) => {
    const { state, opp, sourceName } = ctx
    const target = state.players[opp]
    const totalCount = action.count > 0 ? action.count + spiritEffectLifeLossBonus(state, ctx.owner, ctx.srcType) : action.count
    const calcAllowed = (amount: number): number =>
        lifeLossAllowed(state, { pid: opp, amount, cause: "effect", actorPid: ctx.owner, sourceType: ctx.srcType, extraSourceTypes: ctx.srcExtraTypes, sourceInstance: ctx.self ?? undefined })
    const allowed = calcAllowed(Math.min(totalCount, target.life))
    if (allowed <= 0) {
        log(state, `${sourceName}：${target.name}のライフが無いため発動しなかった。`)
        return
    }
    const plannedLoss = calcAllowed(totalCount)
    const guard = tegamotoLifeDamageGuardDecision(state, ctx.owner, opp, action, ctx.self, sourceName, ctx.chosenOption, plannedLoss)
    if (guard.kind === "asked" || guard.kind === "guarded") return
    if (guard.kind === "usedMagic") {
        opponentLifeToReserveHandler({ ...ctx, chosenOption: undefined }, withoutGuardDecided(action))
        return
    }
    const cap = guard.kind === "capped" ? guard.maxDamage : action.lifeGuardCap
    const thenPay = guard.kind === "capped" ? guard.thenPay : undefined
    const effectiveAllowed = cap !== undefined ? Math.min(allowed, cap) : allowed
    const nextAction = cap !== undefined ? { ...action, lifeGuardCap: cap } : action
    const dest = lifeCoresRedirectDest(state, opp, spiritLifeSource(ctx.owner, ctx.srcType, ctx.self), "reserve", { pid: ctx.owner, type: ctx.srcType, inst: ctx.self, ...(ctx.sourceCardId !== undefined ? { cardId: ctx.sourceCardId } : {}) }) ?? "reserve"
    const soulDecision = lifeSoulInclusionDecision(state, ctx.owner, opp, effectiveAllowed, dest, nextAction, ctx.self, sourceName, ctx.chosenOption)
    if (soulDecision === "asked") {
        finishHandLifeGuardThenPay(state, thenPay)
        return
    }
    const { taken: moved, soulTaken, soulToReserve } = takeLifeCores(state, opp, effectiveAllowed, dest, { soulFromLife: soulDecision })
    recordLifeLoss(state, opp, moved, ctx.self, "effect")
    if (dest === "redirectedVoid") {
        if (soulTaken) target.reserve += 1
        log(state, `${sourceName}：${target.name}のライフのコア${moved}個を${soulTaken ? "ボイド（[ソウルコア]はリザーブ）" : "ボイド"}に置いた。`)
    } else if (dest === "trash") {
        target.trashCores += moved
        log(state, `${sourceName}：${target.name}のライフのコア${moved}個をトラッシュに置いた。`)
    } else {
        target.reserve += moved
        log(state, `${sourceName}：${target.name}のライフのコア${moved}個をリザーブに置いた。`)
    }
    if (settleLifeZero(state, opp) === "lost") return
    // ownLifeDamaged・opponentLifeLost・ownLifeLost・ownSpiritReducedLife・onLifeReduced（#1886 の同型）
    fireLifeReducedByEffect(state, opp, ctx.owner, moved, ctx.srcType, ctx.self, soulToReserve)
    finishHandLifeGuardThenPay(state, thenPay)
}

const handlers = {
    opponentLifeToReserve: opponentLifeToReserveHandler,
} satisfies Partial<ActionRegistry>

export default handlers
