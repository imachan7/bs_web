// 選択待ちで止まった召喚の続きを進めるアクションハンドラ（cards.json には書かない内部専用）
import { cardHasFamily, matchesCostFilter } from "../../../../shared/rules"
import { zoneCardCostAs } from "../../../../shared/cost"
import { fireSummonSequence, fireSummonTrigger } from "../EffectModules"
import { getCard } from "../GameState"
import { finishSummonSequence, flushSummonBatch, resolveSummonBatchSequences } from "../summon"
import { summonDenial } from "../summonGate"
import { resolveSummonRepeatPaid } from "./summonRepeat"
import type { ActionHandler, ActionRegistry } from "./types"

export const summonBatchPaidInternalHandler: ActionHandler<"summonBatchPaidInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    const matchesCardId = (candidateId: string): boolean => {
        const candidate = getCard(candidateId)
        if (candidate.type !== "spirit") return false
        if (action.familyFilter !== undefined && !cardHasFamily(state, owner, candidate, action.familyFilter)) return false
        const cf = action.costFilter
        if (!matchesCostFilter(zoneCardCostAs(state, owner, candidate, "hand") ?? candidate.cost, typeof cf === "number" ? { in: [cf] } : cf)) return false
        return summonDenial(state, { pid: owner, cardId: candidateId, from: "hand", cause: "effect", paid: true }) === null
    }
    resolveSummonRepeatPaid(ctx, action, matchesCardId)
}

// 【転召】の対象選択で中断した召喚の続き（cards.jsonには書かない内部専用）。
// GameEngine が pendingChoice.queue へ積み、選択の解決後にここで召喚時効果以降へ合流する
const summonSequenceHandler: ActionHandler<"summonSequence"> = (ctx, action) => {
    const { state, owner, self } = ctx
    if (!self) return
    // triggerOnly：召喚時と「召喚されたとき」の列が止まったあと、召喚時だけを再開する
    if (action.tail) finishSummonSequence(state, owner, self, action.tail)
    else if (action.triggerOnly) {
        if (self.waiting !== undefined) return
        fireSummonTrigger(state, owner, self, action.byFushi === true, undefined, action.byBurst === true, action.paidWithSoulCore === true || ctx.paidWithSoulCore === true, action.paidOriginalCost === true, false, action.takeover, action.paidCost === true)
    } else {
        // 「手札から召喚したとき」（fromHandOnly）の判定は、確認で止まった後も引き継ぐ
        if (action.fromHand === true) state.summoningFromHand = true
        fireSummonSequence(state, owner, self, action.byFushi === true, action.paidWithSoulCore === true || ctx.paidWithSoulCore === true, action.bySokuAction === true, action.soulCoreTrashed === true, action.flashSummonEffectId, action.paidOriginalCost === true, action.exhaust, action.oppFreeSummonChecked === true, action.takeover, action.oracleHandled === true, action.summonActorPid === undefined ? undefined : {
            actorPid: action.summonActorPid,
            paid: action.summonPaid === true,
            paidZero: action.summonPaidZero === true,
            burst: action.summonBurst === true,
            bySoku: action.bySokuAction === true,
            ...(action.summonGroupId !== undefined ? { groupId: action.summonGroupId } : {}),
        }, action.forbidOpponentBurst)
    }
}

const summonBatchFlushHandler: ActionHandler<"summonBatchFlush"> = (ctx) => {
    flushSummonBatch(ctx.state, ctx.owner)
}

const summonBatchSequencesHandler: ActionHandler<"summonBatchSequences"> = (ctx, action) => {
    resolveSummonBatchSequences(ctx.state, action.pid, action.entries, action.together, action.deployed)
}

const handlers = {
    summonBatchPaidInternal: summonBatchPaidInternalHandler,
    summonSequence: summonSequenceHandler,
    summonBatchFlush: summonBatchFlushHandler,
    summonBatchSequences: summonBatchSequencesHandler,
} satisfies Partial<ActionRegistry>

export default handlers
