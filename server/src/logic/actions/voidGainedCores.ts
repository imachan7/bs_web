// coresGainedFromVoid で増えたコアを、置かれた場所からボイドへ戻す（BS18-013）
import type { ActionHandler, ActionRegistry } from "./types"
import { getCard, log, opponentOf, findBattler } from "../GameState"
import { removeCoresToVoid } from "../EffectModules"
import { coreRemovalAllowed } from "../coreGate"
import { checkNexusDeplete } from "../removal"
import { lifeLossAllowed, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { coreCauseOf } from "./filter"
import { takeLifeCores } from "../lifeCores"
import { finishHandLifeGuardThenPay, tryTegamotoLifeDamageGuard } from "../tegamotoLifeGuard"
import { fireLifeReducedByEffect } from "../lifeReducedTriggers"
import { normalReserveOf } from "../soulCore"

// 「すべて」でも直近の1イベントぶんだけ。その場所のコアがすでに減っていれば残りぶんだけ戻す
const voidGainedCoresHandler: ActionHandler<"voidGainedCores"> = (ctx) => {
    const { state, owner, sourceName } = ctx
    const g = state.lastCoresGained
    if (!g) {
        log(state, `${sourceName}：戻すコアがなかった。`)
        return
    }
    const gp = state.players[g.gainerPid]
    for (const pl of g.places) {
        if (pl.where === "reserve") {
            const n = Math.min(pl.n, normalReserveOf(gp)) // [ソウルコア]はボイドへ行けない（#2399）
            gp.reserve -= n
            if (n > 0) log(state, `${gp.name}のリザーブのコア${n}個をボイドに置いた。`)
        } else if (pl.where === "life") {
            const calcAllowed = (amount: number): number =>
                lifeLossAllowed(state, { pid: g.gainerPid, amount, cause: "effect", actorPid: owner, sourceType: ctx.srcType, extraSourceTypes: ctx.srcExtraTypes, sourceInstance: ctx.self ?? undefined })
            let allowed = calcAllowed(Math.min(pl.n, gp.life))
            const plannedLoss = calcAllowed(pl.n)
            let guard = allowed > 0 ? tryTegamotoLifeDamageGuard(state, owner, g.gainerPid, plannedLoss) : { kind: "proceed" as const }
            if (guard.kind === "guarded") continue
            if (guard.kind === "usedMagic") {
                allowed = calcAllowed(Math.min(pl.n, gp.life))
                if (allowed <= 0) continue
                guard = tryTegamotoLifeDamageGuard(state, owner, g.gainerPid, calcAllowed(pl.n))
                if (guard.kind === "guarded") continue
            }
            const effectiveAllowed = guard.kind === "capped" ? Math.min(allowed, guard.maxDamage) : allowed
            const { taken: n } = takeLifeCores(state, g.gainerPid, effectiveAllowed, "void")
            recordLifeLoss(state, g.gainerPid, n, ctx.self, "effect")
            if (n > 0) log(state, `${gp.name}のライフのコア${n}個をボイドに置いた。`)
            if (settleLifeZero(state, g.gainerPid) !== "lost") {
                fireLifeReducedByEffect(state, g.gainerPid, owner, n, ctx.srcType, ctx.self)
            }
            if (guard.kind === "capped") finishHandLifeGuardThenPay(state, guard.thenPay)
        } else {
            const spirit = pl.instanceId === undefined ? undefined : findBattler(gp, pl.instanceId)
            if (spirit) {
                removeCoresToVoid(state, g.gainerPid, spirit, pl.n, coreCauseOf(ctx, "area"))
                continue
            }
            const nexus = gp.field.nexuses.find((i) => i.instanceId === pl.instanceId)
            if (nexus) {
                const n = coreRemovalAllowed(state, { ownerPid: g.gainerPid, target: nexus, amount: pl.n, cause: "effect", actorPid: owner, sourceType: ctx.srcType, soulMode: "normalOnly" })
                nexus.cores -= n
                if (n > 0) log(state, `${gp.name}の${getCard(nexus.cardId).name}のコア${n}個をボイドに置いた。`)
                checkNexusDeplete(state, g.gainerPid, nexus, owner)
            }
        }
    }
}

const handlers = { voidGainedCores: voidGainedCoresHandler } satisfies Partial<ActionRegistry>
export default handlers
