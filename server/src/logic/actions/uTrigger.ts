// 【Uトリガー】の action ハンドラ登録（手順は logic/uTrigger.ts）
import type { ActionHandler, ActionRegistry } from "./types"
import { getCard, log } from "../GameState"
import { resolveUTrigger, resolveBorrowUTrigger } from "../uTrigger"
import { uTriggerCounterHandlers, useTriggerCounter } from "../uTriggerCounter"
import { removePendingHostUTrigger } from "./pendingHostUTrigger"

const uTriggerHandler: ActionHandler<"uTrigger"> = (ctx, action) => resolveUTrigger(ctx, action)

// N1（BS30-058-3）：ほかのアルティメットの Uトリガーを借りる
const borrowUTriggerHandler: ActionHandler<"borrowUTrigger"> = (ctx, action) => resolveBorrowUTrigger(ctx, action)

// N2（BS29-055-3・059-3）：合体中のブレイヴのホストの、待機中の Uトリガーフレームを1つ取り除くのが支払い。
// 取り除いたフレームの段6（XU）も一緒に消える。払えない（待機中の Uトリガーが無い）ときは pay の CHECKER が
// 先に止めているので、ここでは取り除けなかったら何もしない
const skipHostUTriggerHandler: ActionHandler<"skipHostUTrigger"> = (ctx) => {
    const host = removePendingHostUTrigger(ctx.state, ctx.owner, ctx.self)
    if (host !== null) log(ctx.state, `${ctx.sourceName}：${getCard(host.cardId).name}のUトリガーを発揮しないことにした。`)
}

const handlers = {
    uTrigger: uTriggerHandler,
    borrowUTrigger: borrowUTriggerHandler,
    uTriggerCounterUse: (ctx, action) => useTriggerCounter(ctx, action),
    skipHostUTrigger: skipHostUTriggerHandler,
    ...uTriggerCounterHandlers,
} satisfies Partial<ActionRegistry>

export default handlers
