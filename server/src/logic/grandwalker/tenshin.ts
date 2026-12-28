// 【転神】アクションの実行（docs/design/SAGA_BRAVE.md §3。Q1170〜Q1193）。
// 創界神ネクサスを field.grandwalkers から動かさず、inst.tenshin の印だけを付ける
import type { EffectAction } from "../../type"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { getCard, log } from "../GameState"
import { refreshLevelAsOverrides } from "../state/continuous"

// アクション内に【転神】本体が含まれるか（【神技】と同じ grandwalkerCores で払うが、【神技】発揮後イベントは出さない）
export function containsTenshinAction(action: EffectAction): boolean {
    if (action.type === "tenshin") return true
    if (action.type === "sequence") return action.actions.some(containsTenshinAction)
    if (action.type === "simultaneous") return action.actions.some(containsTenshinAction)
    if (action.type === "if") return containsTenshinAction(action.then) || (action.else !== undefined && containsTenshinAction(action.else))
    if (action.type === "pay") return containsTenshinAction(action.then) || (action.else !== undefined && containsTenshinAction(action.else))
    return false
}

const tenshinHandler: ActionHandler<"tenshin"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    if (self === null || !state.players[owner].field.grandwalkers.some((g) => g.instanceId === self.instanceId)) {
        log(state, `${sourceName}：対象の創界神ネクサスが場になかった。`)
        state.effectFizzled = true
        return
    }
    self.tenshin = {
        bp: action.bp,
        until: action.until,
        ...(action.noRefresh === true ? { noRefresh: true } : {}),
    }
    refreshLevelAsOverrides(state)
    const period = action.until === "battle" ? "このバトルの間" : "このターンの間"
    const noRefreshText = action.noRefresh === true ? "回復しない" : ""
    log(state, `${state.players[owner].name}の${getCard(self.cardId).name}は【転神】した（${period}、BP${action.bp}の${noRefreshText}スピリットとしても扱う）。`)
    fireFieldEventTriggers(state, owner, "ownTenshin", { pid: owner, inst: self })
}

const handlers: Pick<ActionRegistry, "tenshin"> = {
    tenshin: tenshinHandler,
}

export default handlers
