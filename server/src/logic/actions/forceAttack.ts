// 概念: 自分のスピリット1体をただちにアタックさせるアクション（F3435-19・BSC35-A018・Q23694）。
// アタック宣言の可否と処理はプレイヤーのアタック宣言（validateAttack / doAttack）をそのまま通す
import type { ActionHandler, ActionRegistry } from "./types"
import { log } from "../GameState"
import { doAttack } from "../GameEngine"
import { validateAttack } from "../RuleValidator"
import { requestChoice } from "../targeting"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import { battlers, matchesTarget } from "../../../../shared/rules"

const forceAttackHandler: ActionHandler<"forceAttack"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}：アタックできるスピリットがいなかった。`)
        return
    }
    const candidates = battlers(state.players[owner]).filter(
        (s) => matchesTarget(state, owner, s, filter, self?.instanceId) && validateAttack(state, owner, s.instanceId) === null,
    )
    if (candidates.length === 0) {
        log(state, `${sourceName}：アタックできるスピリットがいなかった。`)
        return
    }
    let chosen = targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : undefined
    if (chosen === undefined) {
        if (targetInstanceId !== undefined) {
            log(state, `${sourceName}：選んだスピリットはアタックできなかった。`)
            return
        }
        if (state.interactiveTargets && candidates.length > 1) {
            requestChoice(
                state,
                owner,
                `${sourceName}：アタックさせるスピリットを選んでください`,
                candidates.map((s) => s.instanceId),
                false,
                action,
                self,
            )
            return
        }
        chosen = candidates[0]!
    }
    const err = doAttack(state, owner, chosen.instanceId)
    if (err !== null) log(state, `${sourceName}：アタックできなかった（${err}）。`)
}

const handlers = {
    forceAttack: forceAttackHandler,
} satisfies Partial<ActionRegistry>

export default handlers
