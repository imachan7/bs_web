// lifeCrush.upTo（FC2-10・CB02-XX01-3 オメガモン）：
// 「相手のライフのコアN個までを相手のトラッシュに置く」の 0〜上限（allowed）の個数選択。
// 決まったこと#6：0個を選ぶこともできる。非対話・AI は上限個数（false を返して通常処理へ）。
import type { ActionCtx } from "./types"
import type { EffectAction } from "../../type"
import { log } from "../GameState"
import { requestChoice } from "../EffectModules"

type LifeCrushAction = Extract<EffectAction, { type: "lifeCrush" }>

export function handleLifeCrushUpTo(
    ctx: ActionCtx,
    action: LifeCrushAction,
    allowed: number,
    finishNoCrush: () => void,
    reenter: (chosenN: number) => void,
): boolean {
    if (action.upTo !== true || action.upToChosen !== undefined) return false
    const { state, owner, opp, self, sourceName, chosenOption } = ctx
    const player = state.players[opp]
    if (chosenOption !== undefined && action.soulChoiceTarget === undefined && action.tegamotoGuardDecided !== true) {
        const chosenN = Math.max(0, Math.min(allowed, Number(chosenOption) || 0))
        if (chosenN <= 0) {
            log(state, `${sourceName}：${player.name}のライフのコアを置かなかった。`)
            finishNoCrush()
            return true
        }
        reenter(chosenN)
        return true
    }
    if (!state.interactiveTargets) return false
    requestChoice(
        state,
        owner,
        `${sourceName}：${player.name}のライフのコアを何個置きますか？（最大${allowed}個）`,
        [],
        false,
        action,
        self,
        "option",
        Array.from({ length: allowed + 1 }, (_, i) => String(i)),
        undefined,
        true,
    )
    return true
}
