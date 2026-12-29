// 概念: 特定動作への割り込み税・無効化（kind:"actionTaxNegate"。N4。Q5515・Q5516）。
// 解決中の特定動作（endAttackStep 系）の直前に割り込み、任意コストを払うことで
// 相手に軽減不可の追加コストを課し、払わなければその動作だけを無効にする（他の効果は継続する）。
import { noteCoverage } from "../../../shared/coverage"
import { effectSources, instColors } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { isSelfSoulCoreToTrashCost, selfSoulCoreToTrashRewriteOption } from "../../../shared/rules/soulCorePayRewrite"
import type { CardInstance, CardType, EffectAction, EffectDef, GameState, PendingChoice, PlayerId } from "../type"
import { payAutoPlan, resolveAction } from "./EffectModules"
import { currentLevel, findInstanceAnywhere, getCard, log, opponentOf, suspend } from "./GameState"
import { unpayableReason } from "./actions/pay"
import { canPaySelfSoulCoreRewrite } from "./actions/soulCorePayRewrite"
import type { ActionCtx } from "./actions/types"
import { summonPayPlan } from "./summonCores"

type TargetAction = Extract<EffectAction, { type: "endAttackStep" | "endAttackStepAfterBattle" | "endCurrentStep" }>
type TaxNegateEntry = Extract<EffectDef, { kind: "actionTaxNegate" }>
type TaxNegateInfo = NonNullable<PendingChoice["actionTaxNegate"]>

function actionSourceType(ctx: ActionCtx): CardType | undefined {
    return ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).type : ctx.srcType
}

function findActionTaxNegateSource(
    state: GameState,
    casterPid: PlayerId,
    sourceType: CardType | undefined,
    actionType: TargetAction["type"],
    checkedIds: string[],
): { pid: PlayerId; inst: CardInstance; effect: TaxNegateEntry } | null {
    if (sourceType === undefined) return null
    const defenderPid = opponentOf(casterPid)
    for (const inst of effectSources(state, defenderPid)) {
        if (checkedIds.includes(inst.instanceId)) continue
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "actionTaxNegate") continue
            if (!entryActive(state, defenderPid, inst, effect, level)) continue
            if (!effect.sourceTypes.includes(sourceType)) continue
            if (!effect.actionTypes.includes(actionType)) continue
            const normalOk = unpayableReason(state, defenderPid, inst, effect.cost, instColors(inst), getCard(inst.cardId).type) === null
            if (!normalOk && !canPaySelfSoulCoreRewrite(state, defenderPid, inst, effect.cost, false)) continue
            return { pid: defenderPid, inst, effect }
        }
    }
    return null
}

function resumeTargetAction(state: GameState, info: TaxNegateInfo, nextCheckedIds: string[]): void {
    const self = info.casterSelfInstanceId ? findInstanceAnywhere(state, info.casterSelfInstanceId) ?? null : null
    resolveAction(
        state,
        info.casterPid,
        self,
        { ...info.action, taxNegateCheckedIds: nextCheckedIds },
        undefined,
        info.casterSourceColors,
        info.casterSourceType,
        undefined,
        undefined,
        info.casterSourceCardId,
        undefined,
        undefined,
        info.casterSourceInstanceId,
    )
}

function applyActionTaxPayment(state: GameState, info: TaxNegateInfo, taxCost: number, nextCheckedIds: string[]): void {
    const casterName = state.players[info.casterPid].name
    const magicName = info.casterSourceCardId !== undefined ? getCard(info.casterSourceCardId).name : "効果"
    const plan = summonPayPlan(state, info.casterPid, taxCost, false, false, undefined, 0)
    if (plan === null) {
        log(state, `${casterName}は${taxCost}コストを支払えないため、${magicName}のアタックステップを終了する効果は無効になった。`)
        return
    }
    const resume: TargetAction = { ...info.action, taxNegateCheckedIds: nextCheckedIds }
    if (state.interactiveTargets) {
        // リザーブだけで払える場合でも「払わない（無効にする）」を選べるよう、必ず支払い確認を立てる
        suspend(state, {
            pid: info.casterPid,
            actorPid: info.casterPid,
            kind: "option",
            candidates: [],
            prompt: `${magicName}のアタックステップを終了する効果を発揮するために、${taxCost}コストを支払いますか？`,
            options: ["支払う"],
            optional: true,
            skipLabel: "支払わない",
            action: resume,
            selfInstanceId: info.casterSelfInstanceId,
            ...(info.casterSourceCardId !== undefined ? { sourceCardId: info.casterSourceCardId } : {}),
            effectSource: {
                ...(info.casterSourceType !== undefined ? { type: info.casterSourceType } : {}),
                ...(info.casterSourceColors !== undefined ? { colors: info.casterSourceColors } : {}),
                ...(info.casterSourceInstanceId !== undefined ? { instanceId: info.casterSourceInstanceId } : {}),
            },
            effectCostPay: {
                pid: info.casterPid,
                need: taxCost,
                sourceCardId: info.casterSourceCardId ?? info.sourceInstanceId,
                keep: 0,
                surcharge: true,
            },
        })
        return
    }
    payAutoPlan(state, info.casterPid, taxCost, 0, plan)
    log(state, `${casterName}は${taxCost}コストを支払った。`)
    resumeTargetAction(state, info, nextCheckedIds)
}

// 対象動作の解決直前に呼ぶ。割り込み（確認待ち・無効化・支払い後の再入）を行ったら true を返し、元のハンドラを止める
export function interceptActionTaxNegate(ctx: ActionCtx, action: TargetAction): boolean {
    const { state, owner, self, srcColors, srcType, sourceCardId, srcInstanceId } = ctx
    const checkedIds = action.taxNegateCheckedIds ?? []
    const found = findActionTaxNegateSource(state, owner, actionSourceType(ctx), action.type, checkedIds)
    if (!found) return false
    noteCoverage(found.effect, "actionTaxNegate")
    const info: TaxNegateInfo = {
        defenderPid: found.pid,
        sourceInstanceId: found.inst.instanceId,
        effectId: found.effect.id,
        casterPid: owner,
        casterSelfInstanceId: self ? self.instanceId : null,
        ...(sourceCardId !== undefined ? { casterSourceCardId: sourceCardId } : {}),
        ...(srcColors !== undefined ? { casterSourceColors: srcColors } : {}),
        ...(srcType !== undefined ? { casterSourceType: srcType } : {}),
        ...(srcInstanceId !== undefined ? { casterSourceInstanceId: srcInstanceId } : {}),
        action,
        checkedIds,
    }
    if (state.interactiveTargets) {
        const defenderCardName = getCard(found.inst.cardId).name
        const magicName = sourceCardId !== undefined ? getCard(sourceCardId).name : "効果"
        const normalOk = unpayableReason(state, found.pid, found.inst, found.effect.cost, instColors(found.inst), getCard(found.inst.cardId).type) === null
        const rw = isSelfSoulCoreToTrashCost(found.effect.cost) ? selfSoulCoreToTrashRewriteOption(state, found.pid, found.inst) : null
        const rwOk = rw !== null && summonPayPlan(state, found.pid, rw.payCost, false, false, undefined, 0) !== null
        const options = rwOk && rw !== null
            ? [...(normalOk ? ["[ソウルコア]をトラッシュに置いて発揮する"] : []), `${rw.payCost}コスト支払って発揮する`]
            : ["発揮する"]
        suspend(state, {
            pid: found.pid,
            kind: "option",
            prompt: `${defenderCardName}の効果を発揮し、${magicName}のアタックステップを終了する効果に${found.effect.taxCost}コストを課しますか？`,
            candidates: [],
            options,
            optional: true,
            confirm: true,
            actionTaxNegate: info,
            action: { type: "noop" },
            selfInstanceId: found.inst.instanceId,
            sourceCardId: found.inst.cardId,
        })
        return true
    }
    applyActionTaxNegateChoice(state, info)
    return true
}

export function applyActionTaxNegateChoice(state: GameState, info: TaxNegateInfo, chosenOption?: string): void {
    const nextCheckedIds = [...info.checkedIds, info.sourceInstanceId]
    const inst = findInstanceAnywhere(state, info.sourceInstanceId)
    if (!inst) {
        resumeTargetAction(state, info, nextCheckedIds)
        return
    }
    const effect = getCard(inst.cardId).effects.find((e): e is TaxNegateEntry => e.kind === "actionTaxNegate" && e.id === info.effectId)
    if (!effect) {
        resumeTargetAction(state, info, nextCheckedIds)
        return
    }
    const normalOk = unpayableReason(state, info.defenderPid, inst, effect.cost, instColors(inst), getCard(inst.cardId).type) === null
    const rw = isSelfSoulCoreToTrashCost(effect.cost) ? selfSoulCoreToTrashRewriteOption(state, info.defenderPid, inst) : null
    const rwPlan = rw !== null ? summonPayPlan(state, info.defenderPid, rw.payCost, false, false, undefined, 0) : null
    const useRewrite = rw !== null && rwPlan !== null && (chosenOption === `${rw.payCost}コスト支払って発揮する` || (!normalOk && chosenOption === undefined))
    if (!useRewrite && !normalOk) {
        resumeTargetAction(state, info, nextCheckedIds)
        return
    }
    if (useRewrite && rw !== null && rwPlan !== null) {
        payAutoPlan(state, info.defenderPid, rw.payCost, 0, rwPlan)
        log(state, `${getCard(inst.cardId).name}の[ソウルコア]トラッシュコストを${rw.payCost}コスト支払いに変更した。`)
    } else {
        // コストの支払いでこのスピリット自身が消滅しても税は掛かる（SOULCORE.md §1）
        resolveAction(state, info.defenderPid, inst, effect.cost)
    }
    if (state.winner) return
    applyActionTaxPayment(state, info, effect.taxCost, nextCheckedIds)
}

export function declineActionTaxNegateChoice(state: GameState, info: TaxNegateInfo): void {
    const inst = findInstanceAnywhere(state, info.sourceInstanceId)
    if (inst) log(state, `${getCard(inst.cardId).name}の効果を発揮しなかった。`)
    resumeTargetAction(state, info, [...info.checkedIds, info.sourceInstanceId])
}
