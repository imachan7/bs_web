// 個体が持つ「デッキの横のコア」（CardInstance.deckSideCores。CB01-X04）。
// プレイヤー単位の PlayerState.deckSideCores（BS12-078）とは別に数える（2体分をまとめない：Q12884）
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardInstance } from "../../type"
import { coreIntakeRefused } from "../../../../shared/rules"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { placeCoresOnSpirit, requestChoice } from "../EffectModules"
import { targetableNexuses } from "../targeting"

const TO_VOID = "ボイドに置く"
const TO_NEXUS = "自分のネクサスに置く"

const spendSelfDeckSideCoreHandler: ActionHandler<"spendSelfDeckSideCore"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    if (self === null || (self.deckSideCores ?? 0) <= 0) return
    const nexuses = targetableNexuses(state, owner, (n) => n.waiting === undefined && !coreIntakeRefused(n, self.instanceId))
    let nexus: CardInstance | undefined
    if (nexuses.length > 0 && state.interactiveTargets) {
        if (ctx.targetInstanceId !== undefined) nexus = nexuses.find((n) => n.instanceId === ctx.targetInstanceId)
        else if (ctx.chosenOption === TO_NEXUS) {
            requestChoice(state, owner, `${sourceName}：コアを置く自分のネクサスを選んでください`, nexuses.map((n) => n.instanceId), false, action, self)
            return
        } else if (ctx.chosenOption !== TO_VOID) {
            requestChoice(state, owner, `${sourceName}：デッキの横のコア1個をどこに置きますか？`, [], false, action, self, "option", [TO_VOID, TO_NEXUS])
            return
        }
    } else {
        // 自動選択はネクサスがあれば先頭のネクサス（ボイドに置くより損にならない）
        nexus = nexuses[0]
    }
    self.deckSideCores = self.deckSideCores! - 1
    log(state, `${sourceName}：デッキの横のコア1個を${nexus ? getCard(nexus.cardId).name : "ボイド"}に置いた。（残り${self.deckSideCores}個）`)
    if (nexus) placeCoresOnSpirit(state, nexus, 1, owner, { from: "deckSide", srcType: ctx.srcType, srcExtraTypes: ctx.srcExtraTypes, actorPid: owner })
    if (self.deckSideCores > 0) return
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self.instanceId, action: action.onZero, actorPid: owner }])
        return
    }
    ctx.resolve(action.onZero, { sourceColors: ctx.srcColors, sourceType: ctx.srcType })
}

export default { spendSelfDeckSideCore: spendSelfDeckSideCoreHandler } satisfies Partial<ActionRegistry>
