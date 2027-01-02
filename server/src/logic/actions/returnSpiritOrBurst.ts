// 相手のスピリットとセット中バーストを1つの候補一覧から選んでデッキの下に戻す（BS55-X06・Q8719・Q8720）
import type { EffectAction, GameState, PlayerId } from "../../type"
import type { Pierce } from "../../../../shared/rules/pierce"
import { burstZoneChoiceId, effectiveBp, matchesTarget, pierces } from "../../../../shared/rules"
import { findSpiritAny, flushBounces, markBounce, pickEnemyCandidates } from "../EffectModules"
import { getCard, log } from "../GameState"
import { setBurstLeaveBlocked } from "../../../../shared/rules/burstStop"
import { burstCardIgnoresEffects } from "../keywords/burst"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import { recordMoved } from "../record"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import type { ActionCtx } from "./types"

type DeckBottomReturn = Extract<EffectAction, { type: "return"; to: "deckBottom" }>

// セット中バーストをデッキの下に戻す候補に含められるか（全部を戻す効果と、1つを選ぶ効果の両方がここを通る）
export function canTargetSetBurstToDeckBottom(
    state: GameState,
    targetPid: PlayerId,
    actorPid: PlayerId,
    pierce?: Pierce,
): boolean {
    const burstCardId = state.players[targetPid].burst
    if (burstCardId === null) return false
    // 「お互いのバーストは離れない」（BS55-XX02）。「相手の効果では防げない」なら、効果を使う側が出しているものだけで止まる
    if (setBurstLeaveBlocked(state, targetPid, "deck", pierces(pierce, null) ? actorPid : undefined)) return false
    if (!pierces(pierce, null) && burstCardIgnoresEffects(state, targetPid, burstCardId, actorPid)) return false
    return true
}

export function returnSpiritOrBurstToDeckBottom(ctx: ActionCtx, action: DeckBottomReturn): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}のデッキの下戻し：BP参照元がいなかった。`)
        return
    }
    const pierceOpt = action.pierce !== undefined ? { pierce: action.pierce } : undefined
    const spirits = pickEnemyCandidates(
        state,
        opp,
        owner,
        Infinity,
        (s) => matchesTarget(state, opp, s, filter, self?.instanceId),
        srcColors,
        srcType,
        "bounce",
        filter,
        action.pierce,
    )
    const burstId = burstZoneChoiceId(opp)
    const burstOk = canTargetSetBurstToDeckBottom(state, opp, owner, action.pierce)
    const candidateIds = [...spirits.map((s) => s.instanceId), ...(burstOk ? [burstId] : [])]
    if (candidateIds.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：デッキの下に戻せる相手のスピリット/バーストがいなかった。`)
        return
    }
    const count = typeof action.count === "number" ? action.count : 1
    let ids: string[] | null
    if (state.interactiveTargets) {
        // バースト候補は burstZoneChoiceId（裏向きのまま、カードIDは渡さない）
        ids = pickTargets(ctx, action, {
            candidates: candidateIds,
            count,
            upTo: action.upTo === true,
            prompt: `${sourceName}：デッキの下に戻す相手のスピリット/バーストを選んでください`,
            verb: "デッキの下に戻す",
        })
        if (ids === null) return
    } else if (ctx.targetInstanceId !== undefined && candidateIds.includes(ctx.targetInstanceId)) {
        ids = [ctx.targetInstanceId]
    } else {
        const sortedSpirits = [...spirits].sort((a, b) => effectiveBp(state, opp, b) - effectiveBp(state, opp, a)).map((s) => s.instanceId)
        ids = [...sortedSpirits, ...(burstOk ? [burstId] : [])].slice(0, count)
    }

    const spiritIds = ids.filter((id) => id !== burstId)
    const pickedBurst = ids.includes(burstId)
    let passedSpirits: string[] = []
    if (spiritIds.length > 0) {
        const passed = gatePickedTargets(
            ctx,
            action,
            spiritIds,
            spirits.map((s) => s.instanceId),
            (id) => findSpiritAny(state, id) ?? undefined,
            attemptOf(ctx, "bounce", "targeted", pierceOpt),
            (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            (pid) => pid === owner,
        )
        if (passed === null) return
        passedSpirits = passed
    }

    const moved: string[] = []
    for (const id of passedSpirits) {
        const found = findSpiritAny(state, id)
        if (!found) continue
        if (markBounce(state, found.pid, found.inst, "deckBottom", sourceName, pierceOpt)) {
            moved.push(found.inst.cardId)
        }
    }
    if (pickedBurst) {
        const burstCardId = state.players[opp].burst
        if (burstCardId !== null) {
            // Q8720：セットしているバーストをデッキの下に戻すとき、そのカードの内容を公開する
            log(state, `${state.players[opp].name}のバースト「${getCard(burstCardId).name}」が公開された。`)
            state.players[opp].burstWaiting = { kind: "return", to: "deckBottom", rank: 0, sourceName }
            moved.push(burstCardId)
        }
    }
    if (moved.length > 0) {
        if (pickedBurst) flushBounces(state)
        else flushBounces(state, passedSpirits)
    }
    recordMoved(state, moved)
}
