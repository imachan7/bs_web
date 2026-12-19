// 両陣営のスピリットについて、疲労状態の回復と回復状態の疲労を同時に行う
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, PlayerId } from "../../type"
import { log } from "../GameState"
import { bothSidesPids, exhaustSpirit, isResisted, refreshSpirit } from "../EffectModules"
import { targetableSpirits } from "../targeting"
import { matchesTarget } from "../../../../shared/rules"
import { attemptOf, exhaustCauseOf, normalizeFilter, SELF_REQUIRED } from "./filter"

const swapRestedHandler: ActionHandler<"swapRested"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcType } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}：条件の参照元がいなかった。`)
        return
    }
    const sides = bothSidesPids(state, srcType)
    const toRefresh: { pid: PlayerId; inst: CardInstance }[] = []
    const toExhaust: { pid: PlayerId; inst: CardInstance }[] = []
    // 1体が回復と疲労の両方を受けないよう、両方の一覧を先に確定してから適用する（Q26587）
    for (const pid of sides) {
        for (const s of targetableSpirits(state, pid, (sp) => matchesTarget(state, pid, sp, filter, self?.instanceId), filter)) {
            if (s.isRested) toRefresh.push({ pid, inst: s })
            else toExhaust.push({ pid, inst: s })
        }
    }
    const attempt = attemptOf(ctx, "other", "area")
    let refreshed = 0
    let exhausted = 0
    for (const { pid, inst } of toRefresh) {
        if (pid !== owner && isResisted(state, pid, inst, attempt)) continue
        if (refreshSpirit(state, pid, inst, srcType)) refreshed++
    }
    for (const { pid, inst } of toExhaust) {
        if (pid !== owner && isResisted(state, pid, inst, attempt)) continue
        if (exhaustSpirit(state, pid, inst, exhaustCauseOf(ctx, "area"))) exhausted++
    }
    log(state, `${sourceName}：スピリット${refreshed}体を回復させ、${exhausted}体を疲労させた。`)
}

const handlers = {
    swapRested: swapRestedHandler,
} satisfies Partial<ActionRegistry>

export default handlers
