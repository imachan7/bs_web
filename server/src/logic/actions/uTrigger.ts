// 【Uトリガー】の action ハンドラ登録（手順は logic/uTrigger.ts）
import type { ActionHandler, ActionRegistry } from "./types"
import { resolveUTrigger } from "../uTrigger"
import { uTriggerCounterHandlers, useTriggerCounter } from "../uTriggerCounter"

const uTriggerHandler: ActionHandler<"uTrigger"> = (ctx, action) => resolveUTrigger(ctx, action)

const handlers = {
    uTrigger: uTriggerHandler,
    uTriggerCounterUse: (ctx, action) => useTriggerCounter(ctx, action),
    ...uTriggerCounterHandlers,
} satisfies Partial<ActionRegistry>

export default handlers
