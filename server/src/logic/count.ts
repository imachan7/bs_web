// カウント（転醒編。docs/design/TENSEI.md §5）。
// PlayerState.count の読み書きは、このファイルの countOf / addCount だけが行う（scripts/check-count-access.ts で検査）。
import type { GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import type { ActionHandler } from "./actions/types"
import { log } from "./GameState"
import { emitEvent } from "./EffectModules"
import { fireFieldEventTriggers } from "./fieldEventTriggers"

// プレイヤーの現在のカウントを読む唯一の入口。
// 将来「カウントをNとして扱う」効果（後半・Q1336）を入れるときもここで読む
export function countOf(state: GameState, pid: PlayerId): number {
    return state.players[pid].count
}

// プレイヤーのカウントを増やす唯一の入口。実際に増えた数を返す。
// max 指定時、既に max 以上でも減らさない（Q26794）。
// 増えたら「自分のカウントが増えたとき」（ownCountIncreased）を起こす（Q1338）。
// flipCard から呼ぶときは collect を渡し、『転醒時』・「転醒したとき」と同じ列に並べる（Q8266・Q8272）
export function addCount(
    state: GameState,
    pid: PlayerId,
    n: number,
    max?: number,
    opts?: { collect?: CollectedTrigger[]; skipBurst?: boolean; sourceInstanceId?: string | null },
): number {
    if (state.winner || n <= 0) return 0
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

const addCountHandler: ActionHandler<"addCount"> = (ctx, action) => {
    addCount(ctx.state, ctx.owner, action.count, action.max)
}

export default {
    addCount: addCountHandler,
}
