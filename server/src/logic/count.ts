// カウント（転醒編。docs/design/TENSEI.md §5・TENSEI_LATTER.md §4）。
// PlayerState.count の読み書きは、このファイルの countOf / addCount / spendCount だけが行う（scripts/check-count-access.ts で検査）。
import type { EffectAction, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import type { ActionCtx, ActionHandler } from "./actions/types"
import { log, pushSameEffectContinuation } from "./GameState"
import { emitEvent } from "./EffectModules"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { requestChoice } from "./targeting"
import { fixedCountFor } from "../../../shared/rules/count"
import { unknownCondition } from "../../../shared/unknownCondition"

// プレイヤーの現在のカウントを読む唯一の入口。
// 「カウントをNとして扱う」効果（TENSEI_LATTER.md §4・BS54-TX01_B・Q1336）が有効ならその値を返す
export function countOf(state: GameState, pid: PlayerId): number {
    return fixedCountFor(state, pid) ?? state.players[pid].count
}

// プレイヤーのカウントを増やす唯一の入口。実際に増えた数を返す。
// max 指定時、既に max 以上でも減らさない（Q26794）。
// 「カウントをNとして扱う」効果の適用中は増やせない（Q23189・Q1336）。
// 増えたら「自分のカウントが増えたとき」（ownCountIncreased）を起こす（Q1338・Q8548）。
// flipCard から呼ぶときは collect を渡し、『転醒時』・「転醒したとき」と同じ列に並べる（Q8266・Q8272）
export function addCount(
    state: GameState,
    pid: PlayerId,
    n: number,
    max?: number,
    opts?: { collect?: CollectedTrigger[]; skipBurst?: boolean; sourceInstanceId?: string | null },
): number {
    if (state.winner || n <= 0) return 0
    if (fixedCountFor(state, pid) !== null) return 0
    const before = countOf(state, pid)
    const room = max !== undefined ? Math.max(0, max - before) : n
    const actual = Math.min(n, room)
    if (actual <= 0) return 0
    state.players[pid].count += actual
    const after = countOf(state, pid)
    log(state, `${state.players[pid].name}のカウント+${actual}（現在${after}）。`)
    emitEvent(state, {
        type: "countUp",
        pid,
        amount: actual,
        total: after,
        sourceInstanceId: opts?.sourceInstanceId ?? null,
    })
    fireFieldEventTriggers(
        state,
        pid,
        "ownCountIncreased",
        undefined,
        undefined,
        undefined,
        actual,
        { countAfter: after },
        undefined,
        undefined,
        undefined,
        opts?.skipBurst ? true : undefined,
        opts?.collect,
    )
    return actual
}

// プレイヤーのカウントを減らす唯一の入口（TENSEI_LATTER.md §4）。
// 指定個数に満たないとき、または「カウントをNとして扱う」効果の適用中は1個も減らさず 0 を返す（Q8550・Q8552・Q23189）
export function spendCount(state: GameState, pid: PlayerId, n: number): number {
    if (state.winner || n <= 0) return 0
    if (fixedCountFor(state, pid) !== null) return 0
    const before = countOf(state, pid)
    if (before < n) return 0
    state.players[pid].count -= n
    const after = countOf(state, pid)
    log(state, `${state.players[pid].name}のカウント-${n}（現在${after}）。`)
    return n
}

function candidatePidsForCount(owner: PlayerId, opp: PlayerId, side: "own" | "opponent" | "any"): PlayerId[] {
    if (side === "own") return [owner]
    if (side === "opponent") return [opp]
    if (side === "any") return owner === opp ? [owner] : [owner, opp]
    const _exhaustive: never = side
    unknownCondition("count.side", _exhaustive)
    return []
}

function runCountThen(ctx: ActionCtx, thenAction: EffectAction | undefined): void {
    if (thenAction === undefined || ctx.state.winner) return
    if (ctx.state.pendingChoice) {
        pushSameEffectContinuation(ctx.state, [
            {
                kind: "action",
                actorPid: ctx.owner,
                selfInstanceId: ctx.self?.instanceId ?? null,
                action: thenAction,
                ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
                ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
            },
        ])
    } else {
        ctx.resolve(thenAction)
    }
}

const addCountHandler: ActionHandler<"addCount"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName } = ctx
    const eligible = candidatePidsForCount(owner, opp, action.side).filter((pid) => {
        if (action.count <= 0 || fixedCountFor(state, pid) !== null) return false
        const cur = countOf(state, pid)
        return action.max === undefined || cur < action.max
    })
    if (eligible.length === 0) {
        log(state, `${sourceName}：カウントを増やせるプレイヤーがいなかった。`)
        return
    }
    const ownLabel = `自分のカウントを+${action.count}する`
    const oppLabel = `相手のカウントを+${action.count}する`
    let targetPid: PlayerId
    if (eligible.length === 1) {
        targetPid = eligible[0]!
    } else if (ctx.chosenOption === ownLabel) {
        targetPid = owner
    } else if (ctx.chosenOption === oppLabel) {
        targetPid = opp
    } else if (state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：どちらのカウントを+${action.count}しますか？`, [], false, action, self, "option", [ownLabel, oppLabel])
        return
    } else {
        targetPid = eligible[0]!
    }
    const actual = addCount(state, targetPid, action.count, action.max)
    if (actual > 0) runCountThen(ctx, action.then)
}

const spendCountHandler: ActionHandler<"spendCount"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName } = ctx
    const eligible = candidatePidsForCount(owner, opp, action.side).filter((pid) => action.count > 0 && fixedCountFor(state, pid) === null && countOf(state, pid) >= action.count)
    if (eligible.length === 0) {
        log(state, `${sourceName}：カウントを減らせるプレイヤーがいなかった。`)
        return
    }
    const ownLabel = `自分のカウントを-${action.count}する`
    const oppLabel = `相手のカウントを-${action.count}する`
    let targetPid: PlayerId
    if (eligible.length === 1) {
        targetPid = eligible[0]!
    } else if (ctx.chosenOption === ownLabel) {
        targetPid = owner
    } else if (ctx.chosenOption === oppLabel) {
        targetPid = opp
    } else if (state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：どちらのカウントを-${action.count}しますか？`, [], false, action, self, "option", [ownLabel, oppLabel])
        return
    } else {
        targetPid = eligible[0]!
    }
    const actual = spendCount(state, targetPid, action.count)
    if (actual > 0) runCountThen(ctx, action.then)
}

export default {
    addCount: addCountHandler,
    spendCount: spendCountHandler,
}
