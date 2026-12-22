// 封印（十二神皇編）の発揮通知（#1503）。
// 自分のソウルコアを自分のライフに置く移動そのものは moveSoulCore to:"life" が持ち、
// 移動と元の個体の消滅（afterLeave）を終えた直後にハンドラが fuuinActivated を積む。
// ここでは「自分の《封印》の効果発揮後」（ownKeywordActivated、keyword:"fuuin"）を起こすだけ。
// 《神速封印》《バースト封印》等も《封印》として扱う（Q992）ため、派生の節も同じ
// moveSoulCore to:"life" で書けばこの出来事が出る。
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { findInstanceAnywhere, opponentOf } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

const fuuinActivatedHandler: ActionHandler<"fuuinActivated"> = (ctx, action) => {
    const { state, owner } = ctx
    // 封印した個体が自身を消滅させていても主体として渡す（Q993）。場に残っていれば今の個体を使う
    const inst = findInstanceAnywhere(state, action.source.instanceId) ?? action.source
    fireFieldEventTriggers(state, owner, "ownKeywordActivated", { pid: owner, inst }, undefined, undefined, undefined, {
        keyword: "fuuin",
    })
    // 【自分か相手の《封印》後】バースト（PX16-01〜06）は封印した側がどちらでも発動できるため、
    // 両プレイヤーのバースト判定へ渡す（F3）
    for (const pid of [owner, opponentOf(owner)]) {
        fireFieldEventTriggers(state, pid, "anyFuuin", { pid: owner, inst })
    }
}

const handlers = {
    fuuinActivated: fuuinActivatedHandler,
} satisfies Partial<ActionRegistry>

export default handlers
