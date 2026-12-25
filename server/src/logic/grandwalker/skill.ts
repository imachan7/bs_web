// 【神技】の支払い（創界神ネクサスのコアをボイドに置く）と、発揮し終えたことの通知
import { canPayGrandwalkerSkill, grandwalkerSkillCost } from "../../../../shared/rules/grandwalker"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, EffectAction } from "../../type"
import { findInstanceAnywhere, getCard, log, opponentOf } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

const grandwalkerCoresHandler: ActionHandler<"grandwalkerCores"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    if (self === null || !canPayGrandwalkerSkill(state.players[owner], self, action.count)) {
        log(state, `${sourceName}：ボイドに置くコアが足りなかった。`)
        state.effectFizzled = true
        return
    }
    const cost = grandwalkerSkillCost(action.count)
    self.cores -= cost
    log(state, `${state.players[owner].name}は${getCard(self.cardId).name}の【神技】で、コア${cost}個をボイドに置いた。`)
}

function paysGrandwalkerCores(cost: EffectAction): boolean {
    return cost.type === "grandwalkerCores" || (cost.type === "sequence" && cost.actions.some(paysGrandwalkerCores))
}

// 【神技】の効果と派生効果を解決し終えてから、発揮したことを知らせる。【神技】でない支払いは then をそのまま返す
export function withSkillActivated(cost: EffectAction, then: EffectAction, self: CardInstance | null): EffectAction {
    if (self === null || !paysGrandwalkerCores(cost)) return then
    return { type: "sequence", actions: [then, { type: "settleDerived" }, { type: "grandwalkerSkillActivated", source: structuredClone(self) }] }
}

const grandwalkerSkillActivatedHandler: ActionHandler<"grandwalkerSkillActivated"> = (ctx, action) => {
    const { state, owner } = ctx
    const inst = findInstanceAnywhere(state, action.source.instanceId) ?? action.source
    // 「相手の【神技】発揮後」のバーストも読むので両者へ渡す。どちらの【神技】かは subjectSide で絞る
    for (const pid of [owner, opponentOf(owner)]) {
        fireFieldEventTriggers(state, pid, "anyGrandwalkerSkill", { pid: owner, inst })
    }
}

const handlers = {
    grandwalkerCores: grandwalkerCoresHandler,
    grandwalkerSkillActivated: grandwalkerSkillActivatedHandler,
} satisfies Partial<ActionRegistry>

export default handlers
