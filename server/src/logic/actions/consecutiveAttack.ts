// 概念: バトル終了後、続けてもう1回アタックするアクション（BS38-CP01【ダブルドライブ】。Q20592〜Q20598）
import type { ActionHandler, ActionRegistry } from "./types"
import { log } from "../GameState"

const consecutiveAttackHandler: ActionHandler<"consecutiveAttack"> = (ctx) => {
    const { state, owner, self, sourceName } = ctx
    if (!self) {
        log(state, `${sourceName}：続けてアタックする対象が見つからなかった。`)
        return
    }
    // バトル終了処理（clearBattle・アタックステップ終了判定）の直後に settleAfterResolution が消費する予約
    state.consecutiveAttackPending = { pid: owner, instanceId: self.instanceId }
}

const handlers = {
    consecutiveAttack: consecutiveAttackHandler,
} satisfies Partial<ActionRegistry>

export default handlers
