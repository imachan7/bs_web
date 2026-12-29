// 「A か B を破棄することで」のように複数のコストから払える1つを選んで支払う処理（F3435-8・BSC34-X01）
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { EffectAction } from "../../type"
import { log } from "../GameState"
import { requestChoice } from "../targeting"

type PayAction = Extract<EffectAction, { type: "pay" }>
type ChooseOneCostAction = Extract<EffectAction, { type: "chooseOneCost" }>

export type ChooseOneCostResult =
    | { status: "picked"; cost: EffectAction }
    | { status: "pending" }
    | { status: "unpayable" }

// 払える選択肢だけを集め、1つだけなら聞かずに返し、2つ以上なら対話で選ばせる（非対話は先頭）
export function resolveChooseOneCost(
    ctx: ActionCtx,
    action: PayAction,
    chooseCost: ChooseOneCostAction,
    canPay: (cost: EffectAction) => boolean,
): ChooseOneCostResult {
    const payable = chooseCost.options.filter((o) => canPay(o.cost))
    if (payable.length === 0) return { status: "unpayable" }
    if (payable.length === 1) return { status: "picked", cost: payable[0]!.cost }
    if (ctx.chosenOption !== undefined) {
        const picked = payable.find((o) => o.label === ctx.chosenOption)
        if (picked !== undefined) return { status: "picked", cost: picked.cost }
        const msg = `chooseOneCost: 想定外の選択肢: ${ctx.chosenOption}`
        if (process.env.NODE_ENV !== "production") throw new Error(msg)
        log(ctx.state, msg)
        return { status: "unpayable" }
    }
    if (!ctx.state.interactiveTargets) return { status: "picked", cost: payable[0]!.cost }
    requestChoice(
        ctx.state,
        ctx.owner,
        `${ctx.sourceName}：支払うコストを選んでください`,
        [],
        false,
        { ...action, confirmed: true },
        ctx.self,
        "option",
        payable.map((o) => o.label),
    )
    return { status: "pending" }
}

const chooseOneCostHandler: ActionHandler<"chooseOneCost"> = (ctx) => {
    const msg = "chooseOneCost は pay の cost 以外では解決できない"
    if (process.env.NODE_ENV !== "production") throw new Error(msg)
    log(ctx.state, msg)
}

const handlers = {
    chooseOneCost: chooseOneCostHandler,
} satisfies Partial<ActionRegistry>

export default handlers
