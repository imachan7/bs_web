// C16B-5（CB16-045 Lv2・Q14641）：
// 破壊待機中の相手スピリット1体を、疲労状態でフィールドに残す（任意）。
// 残した場合は waiting を解除するため、その破壊に紐づいていた相手の破壊時効果（requiresPendingDestructionOf）は発揮されなくなる。
// 残したときのみ action.then を解決する。
import { getCard, log } from "../GameState"
import type { ActionHandler, ActionRegistry } from "./types"

const keepPendingDestroyedOpponentSpiritHandler: ActionHandler<"keepPendingDestroyedOpponentSpirit"> = (ctx, action) => {
    const { state, opp, sourceName, targetInstanceId } = ctx
    if (!targetInstanceId) return
    const target = state.players[opp].field.spirits.find((s) => s.instanceId === targetInstanceId)
    if (!target || target.waiting?.kind !== "destroy") {
        log(state, `${sourceName}：破壊待機中の対象がいないため発揮しなかった。`)
        return
    }
    delete target.waiting
    if (action.rested) target.isRested = true
    log(state, `${sourceName}：${getCard(target.cardId).name}を疲労状態でフィールドに残した。`)
    if (action.then !== undefined) ctx.resolve(action.then)
}

const handlers = {
    keepPendingDestroyedOpponentSpirit: keepPendingDestroyedOpponentSpiritHandler,
} satisfies Partial<ActionRegistry>

export default handlers
