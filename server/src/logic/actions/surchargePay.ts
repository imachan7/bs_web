// 召喚の余分（転召の祭壇など）の支払い待ちから、払い済みとして無償召喚を再開する内部専用アクション
import type { ActionHandler, ActionRegistry } from "./types"
import { summonFreeFromHandIndex, summonFreeFromTegamotoFaceDownIndex, summonFreeFromTegamotoIndex, summonFreeFromTrashIndex } from "../summon"
import { applyFushiSummon } from "../revive"
import { applySpiritMillFreeSummon } from "../millFreeSummon"
import { summonSurcharge } from "../../../../shared/cost"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { getCard, pushSameEffectContinuation } from "../GameState"
import { millForSummonCost } from "../summonMillCost"
import { settleSummonExtraCostAnswer } from "../summonCostRules"
import { doPlayerSummonAction } from "../playerSummon"
import { resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { resolveAskedSummonConditionExhaustChoice } from "../summonGate"
import { resolveAskedEffectUltimateSummonTollChoice } from "../effectUltimateSummonToll"
import { isLifeTollPayOption } from "../lifeToll"
import type { EffectAction } from "../../type"

const summonFreeIndexInternalHandler: ActionHandler<"summonFreeIndexInternal"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    // 同じ召喚の余分は払い済み。batch の「払い済み」の印を立てて、召喚側が二重に請求しないようにする
    // 余分の無い召喚（置くコアの選択だけを挟んだ再開）では印を立てない。同じ効果の次の1体の余分が無料になってしまう
    const zoneCard = action.zone === "hand" ? state.players[owner].hand[action.index] : action.zone === "tegamoto" ? state.players[owner].tegamoto[action.index] : action.zone === "tegamotoFaceDown" ? state.players[owner].tegamotoFaceDown[action.index] : state.players[owner].trashCards[action.index]
    const effectSourceColors = action.effectSourceColors ?? ctx.srcColors ?? (ctx.self ? getCard(ctx.self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
    if (zoneCard !== undefined && summonSurcharge(state, owner, getCard(zoneCard), true, effectSourceColors, suppressionContextFromEffect(owner, false, getCard(zoneCard), undefined, state.currentEffectSource)) > 0) state.summonSurchargePaid = owner
    // 合体先選択の答え（#1476）：選択待ちからの再開なら targetInstanceId を運べる形に直す
    const braveChoice =
        action.braveChoice === "asked" && zoneCard !== undefined
            ? resolveAskedBraveCombineChoice(state, owner, zoneCard, ctx.targetInstanceId)
            : action.braveChoice
    // 召喚条件を疲労で無視する発生源の選択の答え（SD36-005）も同じく運べる形に直す
    const conditionExhaustChoice =
        action.conditionExhaustChoice === "asked" && zoneCard !== undefined
            ? resolveAskedSummonConditionExhaustChoice(state, owner, getCard(zoneCard), action.zone === "tegamotoFaceDown" ? "tegamoto" : action.zone, ctx.targetInstanceId)
            : action.conditionExhaustChoice
    const ultimateTollChoice =
        action.ultimateTollChoice?.askingIndex !== undefined && zoneCard !== undefined
            ? resolveAskedEffectUltimateSummonTollChoice(state, owner, getCard(zoneCard), action.ultimateTollChoice, ctx.targetInstanceId)
            : action.ultimateTollChoice
    if (action.lifeTollChoice === "asked" && !isLifeTollPayOption(ctx.chosenOption)) return
    const lifeTollChoice = action.lifeTollChoice === "asked" ? ("paid" as const) : action.lifeTollChoice
    const costAnswer = settleSummonExtraCostAnswer(action, ctx.chosenCardIndex)
    const grandwalkerPaySourceId = action.grandwalkerPaySourceId === "asked" ? ctx.targetInstanceId : action.grandwalkerPaySourceId
    const opts = {
        surchargeBatch: true as const,
        ...(braveChoice !== undefined ? { braveChoice } : {}),
        ...(conditionExhaustChoice !== undefined ? { conditionExhaustChoice } : {}),
        ...(ultimateTollChoice !== undefined ? { ultimateTollChoice } : {}),
        ...(lifeTollChoice !== undefined ? { lifeTollChoice } : {}),
        ...(costAnswer.extraExcludeTrashIndices !== undefined ? { extraExcludeTrashIndices: costAnswer.extraExcludeTrashIndices } : {}),
        ...(costAnswer.handCostIndices !== undefined ? { handCostIndices: costAnswer.handCostIndices } : {}),
        ...(grandwalkerPaySourceId !== undefined ? { grandwalkerPaySourceId } : {}),
        ...(action.paidAsIf !== undefined ? { paidAsIf: action.paidAsIf } : {}),
        ...(action.reserveOnly ? { reserveOnly: true as const } : {}),
        ...(action.sourceKeep !== undefined ? { sourceKeep: action.sourceKeep } : {}),
        ...(action.payCost ? { payCost: true as const } : {}),
        ...(action.effectPay !== undefined ? { effectPay: action.effectPay } : {}),
        ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
        ...(action.payRequirement ? { payRequirement: action.payRequirement } : {}),
        ...(action.fullReduction ? { fullReduction: true as const } : {}),
        ...(action.costPaid ? { costPaid: true as const } : {}),
        ...(action.costOverride !== undefined ? { costOverride: action.costOverride } : {}),
        ...(action.placeCores !== undefined ? { placeCores: action.placeCores } : {}),
        ...(action.placeSoulCore ? { placeSoulCore: true as const } : {}),
        ...(action.paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
        ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
        ...(action.skipOracle ? { skipOracle: true as const } : {}),
        ...(effectSourceColors !== undefined ? { effectSourceColors } : {}),
        ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
        ...(action.exhausted ? { exhausted: true as const } : {}),
        ...(action.declinable ? { declinable: true as const } : {}),
        ...(action.then !== undefined ? { then: action.then } : {}),
        ...(action.takeover !== undefined ? { takeover: action.takeover } : {}),
        ...(action.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: action.thenTargetInstanceId } : {}),
        ...(action.millDeckCount !== undefined ? { millDeckCount: action.millDeckCount } : {}),
        ...(action.keywordResolvedRecord !== undefined ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}),
        ...(action.byEffectActorPid !== undefined ? { byEffectActorPid: action.byEffectActorPid } : {}),
        ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        ...(action.presentedSummonGrants !== undefined && action.presentedSummonGrants.length > 0 ? { presentedSummonGrants: action.presentedSummonGrants } : {}),
        ...(action.freePreludeDone ? { freePreludeDone: true as const } : {}),
        ...(action.preludeTargets !== undefined ? { preludeTargets: action.preludeTargets } : {}),
    }
    if (action.zone === "hand" || action.zone === "tegamoto" || action.zone === "tegamotoFaceDown") {
        const summonFromZone = action.zone === "hand" ? summonFreeFromHandIndex : action.zone === "tegamotoFaceDown" ? summonFreeFromTegamotoFaceDownIndex : summonFreeFromTegamotoIndex
        summonFromZone(state, owner, sourceName, action.index, action.skipTensho, {
            ...opts,
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}),
            ...(action.atEndStep !== undefined ? { atEndStep: action.atEndStep, ...(action.sourceCardId !== undefined ? { sourceCardId: action.sourceCardId } : {}) } : {}),
            ...(action.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: action.braveTargetInstanceId } : {}),
        })
    } else {
        summonFreeFromTrashIndex(state, owner, sourceName, action.index, {
            ...opts,
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.atEndStep !== undefined ? { atEndStep: action.atEndStep } : {}),
            ...(action.lv1CostZeroThisTurn ? { lv1CostZeroThisTurn: true as const } : {}),
            ...(action.sourceCardId !== undefined ? { sourceCardId: action.sourceCardId } : {}),
            ...(state.currentEffectSource?.effectDefId !== undefined ? { effectDefId: state.currentEffectSource.effectDefId } : {}),
            ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            ...(action.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: action.braveTargetInstanceId } : {}),
            ...(action.opponentCorePayChoice !== undefined ? { opponentCorePayChoice: action.opponentCorePayChoice } : {}),
            ...(action.opponentCorePayChoice === "asked" && ctx.chosenOption !== undefined ? { opponentCorePayOption: ctx.chosenOption } : {}),
        })
    }
}

const trashSummonPaidInternalHandler: ActionHandler<"trashSummonPaidInternal"> = (ctx, action) => {
    const info = { pid: ctx.owner, cardId: action.cardId, trashIndex: action.trashIndex, ...(action.beforeTrash ? { beforeTrash: true as const } : {}) }
    if (action.via === "mill") {
        const braveChoice =
            action.braveChoice === "asked"
                ? resolveAskedBraveCombineChoice(ctx.state, ctx.owner, action.cardId, ctx.targetInstanceId)
                : action.braveChoice
        applySpiritMillFreeSummon(
            ctx.state,
            info,
            action.braveChoice === "asked" || action.askingExtraExclude || action.askingHandCost ? undefined : true,
            action.placeCores,
            action.placeSoulCore,
            braveChoice,
            settleSummonExtraCostAnswer(action, ctx.chosenCardIndex),
        )
    } else {
        applyFushiSummon(ctx.state, { ...info, ...(action.freeNexusInstanceId !== undefined ? { freeNexusInstanceId: action.freeNexusInstanceId } : {}) }, action.via === "fushiFree" ? true : undefined, true, action.placeCores, action.placeSoulCore)
    }
}

const summonTrashHandCostInternalHandler: ActionHandler<"summonTrashHandCostInternal"> = (ctx, action) => {
    const { handCostIndices } = settleSummonExtraCostAnswer(action, ctx.chosenCardIndex)
    doPlayerSummonAction(ctx.state, ctx.owner, { ...action.summon, ...(handCostIndices !== undefined ? { handCostIndices } : {}) })
}

const summonMillChooseInternalHandler: ActionHandler<"summonMillChooseInternal"> = (ctx, action) => {
    const idx = action.labels.indexOf(ctx.chosenOption ?? "")
    if (idx < 0) return
    const count = action.counts[idx]!
    const card = getCard(action.cardId)
    if (count > 0) millForSummonCost(ctx.state, ctx.owner, card, count)
    if (ctx.state.winner) return
    const next = { ...action.resume, millDeckCount: count } as EffectAction
    if (ctx.state.pendingChoice) {
        pushSameEffectContinuation(ctx.state, [{ kind: "action", selfInstanceId: ctx.self?.instanceId ?? null, actorPid: ctx.owner, action: next }])
        return
    }
    ctx.resolve(next)
}

const handlers = {
    summonFreeIndexInternal: summonFreeIndexInternalHandler,
    trashSummonPaidInternal: trashSummonPaidInternalHandler,
    summonTrashHandCostInternal: summonTrashHandCostInternalHandler,
    summonMillChooseInternal: summonMillChooseInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
