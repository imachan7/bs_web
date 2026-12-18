// アクセル（十二神皇編）の発揮通知（#1514）。
// 使ったカードを手元に置く移動そのものは redirectUsedMagic to:"tegamoto" が持ち、
// 手元に置いた直後にハンドラが accelActivated を積む（アクセル持ちのときだけ）。
// ここでは「自分のアクセルの効果発揮後」（ownKeywordActivated、keyword:"accel"）を起こすだけ。
// 主体の個体は無く、使ったカード自身も運ばない（読む節が無いため。ownMagicUsed と同じ主体なしの形）。
import type { ActionHandler, ActionRegistry } from "../actions/types"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

const accelActivatedHandler: ActionHandler<"accelActivated"> = (ctx) => {
    const { state, owner } = ctx
    fireFieldEventTriggers(state, owner, "ownKeywordActivated", undefined, undefined, undefined, undefined, {
        keyword: "accel",
    })
}

const handlers = {
    accelActivated: accelActivatedHandler,
} satisfies Partial<ActionRegistry>

export default handlers
