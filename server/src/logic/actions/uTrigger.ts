// 【Uトリガー】の action ハンドラ登録（手順は logic/uTrigger.ts）
import type { ActionHandler, ActionRegistry } from "./types"
import { resolveUTrigger } from "../uTrigger"
import { useTriggerCounter } from "../uTriggerCounter"

const uTriggerHandler: ActionHandler<"uTrigger"> = (ctx, action) => resolveUTrigger(ctx, action)

const handlers = {
    uTrigger: uTriggerHandler,
    uTriggerCounterUse: (ctx, action) => useTriggerCounter(ctx, action),
} satisfies Partial<ActionRegistry>

export default handlers
