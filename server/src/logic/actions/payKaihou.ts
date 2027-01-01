// F5253-9（BS52-036 Lv2）：【天照界放】/【天界放】の pay 解決で、指定されたコアを置いたものとして発揮する処理（Q8218）
import type { EffectAction } from "../../type"
import type { ActionCtx } from "./types"
import { log } from "../GameState"
import { requestChoice } from "../targeting"
import { recordGrandwalkerCores } from "../record"
import { KAIHOU_AS_PLACED_OPT, KAIHOU_NORMAL_OPT, kaihouCoreTreatedAsPaid } from "../../../../shared/rules/kaihou"

export function resolveKaihouPayAsPlaced(
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: "pay" }>,
    cost: EffectAction,
    normalPayable: boolean,
): "paid" | "paused" | "normal" {
    const { state, owner, self, sourceName } = ctx
    if (!kaihouCoreTreatedAsPaid(state, owner, cost)) return "normal"
    const mode =
        action.kaihouPayMode ??
        (ctx.chosenOption === KAIHOU_AS_PLACED_OPT ? "asPlaced" : ctx.chosenOption === KAIHOU_NORMAL_OPT ? "normal" : undefined)
    if (mode === "normal") return "normal"
    if (mode === undefined && normalPayable && state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：指定されたコアの扱いを選んでください`, [], false, { ...action, confirmed: true }, self, "option", [KAIHOU_AS_PLACED_OPT, KAIHOU_NORMAL_OPT])
        return "paused"
    }
    if (cost.type === "takeGrandwalkerCores" && typeof cost.count === "number") {
        recordGrandwalkerCores(state, cost.count)
        log(state, `${sourceName}：指定されたコア${cost.count}個を自分のスピリットに置いたものとして発揮した。（コアは移動しない）`)
    }
    return "paid"
}
