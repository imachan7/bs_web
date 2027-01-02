// C13B-16（CB13-X05 アルケーガンダム・Q14240〜Q14248）：
// 1〜maxCost コストまでを支払うことで、支払ったコスト以上の段を上から順に同時発揮する起動効果アクション。
// 発生源自身が消滅する支払いは不可（noSelfDeplete: true）。各段の phaseTurn・oncePerTurnInstance を個別に判定する。
// 対話モードでは「支払うコストの数を選ぶ」→「PendingChoice.effectCostPay で払うコアを選ぶ」→「段ごとの効果」の順に進める。
import { costPayPlan } from "../../../../shared/rules/coreGate"
import type { CardInstance, EffectAction, GameState, PlayerId } from "../../type"
import { payAutoPlan, requestChoice } from "../EffectModules"
import { currentLevel, instMinLevelCores, log, suspend } from "../GameState"
import type { ActionHandler, ActionRegistry } from "./types"

export function maxPayableCostForTiers(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    maxCost: number,
    noSelfDeplete: boolean,
): number {
    const sourceKeep =
        noSelfDeplete && self !== null
            ? { instanceId: self.instanceId, keepCores: instMinLevelCores(self) }
            : undefined
    for (let c = maxCost; c >= 1; c -= 1) {
        if (costPayPlan(state, owner, c, sourceKeep, false) !== null) return c
    }
    return 0
}

const payUpToCostTiersHandler: ActionHandler<"payUpToCostTiers"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    let paid = action.paidCost

    if (paid === undefined) {
        const maxPayable = maxPayableCostForTiers(state, owner, self, action.maxCost, action.noSelfDeplete)
        if (maxPayable < 1) {
            log(state, `${sourceName}：コストを支払えないため発揮しなかった。`)
            return
        }
        if (chosenOption !== undefined) {
            const m = chosenOption.match(/^(\d+)コスト支払う$/)
            if (m) paid = Number(m[1])
        } else if (state.interactiveTargets) {
            const options: string[] = []
            for (let c = 1; c <= maxPayable; c += 1) options.push(`${c}コスト支払う`)
            requestChoice(
                state,
                owner,
                `${sourceName}：支払うコストを選んでください（最大${maxPayable}コスト）`,
                [],
                true,
                action,
                self,
                "option",
                options,
                owner,
                undefined,
                { skipLabel: "発動しない" },
            )
            return
        } else {
            paid = maxPayable
        }
        if (paid === undefined || paid < 1 || paid > maxPayable) return

        const sourceKeep =
            action.noSelfDeplete && self !== null
                ? { instanceId: self.instanceId, keepCores: instMinLevelCores(self) }
                : undefined
        const sourceCardId = ctx.sourceCardId ?? self?.cardId
        if (state.interactiveTargets && sourceCardId !== undefined) {
            suspend(state, {
                pid: owner,
                kind: "option",
                candidates: [],
                prompt: `${sourceName}：${paid}コストを支払ってください`,
                options: ["支払う"],
                optional: true,
                skipLabel: "発動しない",
                action: { ...action, paidCost: paid },
                selfInstanceId: self ? self.instanceId : null,
                sourceCardId,
                effectSource: {
                    ...(ctx.srcType !== undefined ? { type: ctx.srcType } : {}),
                    ...(ctx.srcColors !== undefined ? { colors: [...ctx.srcColors] } : {}),
                },
                effectCostPay: {
                    pid: owner,
                    need: paid,
                    sourceCardId,
                    ...(sourceKeep !== undefined ? { sourceKeep } : {}),
                },
            })
            return
        }

        const plan = costPayPlan(state, owner, paid, sourceKeep, false)
        if (!plan) {
            log(state, `${sourceName}：${paid}コストを支払えなかった。`)
            return
        }
        payAutoPlan(state, owner, paid, 0, plan)
        log(state, `${sourceName}：${paid}コストを支払った。`)
    }

    // C16B-9（CB16-049・Q14660）：支払い後に発生源が消滅または指定Lv未満になっていたら後続効果は不発
    if (action.noSelfDeplete === false) {
        const alive = self !== null && state.players[owner].field.spirits.some((s) => s.instanceId === self.instanceId)
        if (!alive || !action.requireLevelsAfterPay.includes(currentLevel(self).level)) {
            log(state, `${sourceName}：支払い後にLvを維持できなかったため発揮しなかった。`)
            return
        }
    }

    const actions: EffectAction[] = []
    for (let idx = 0; idx < action.tiers.length; idx += 1) {
        const tier = action.tiers[idx]!
        if (paid < tier.minPaid) continue
        if (tier.phaseTurn !== null) {
            if (state.phase !== tier.phaseTurn.phase) continue
            const turnOk =
                tier.phaseTurn.turn === "both" ||
                (tier.phaseTurn.turn === "own") === (state.turnPlayer === owner)
            if (!turnOk) continue
        }
        if (tier.oncePerTurnInstance && self !== null) {
            const tierKey = `${ctx.sourceCardId ?? sourceName}:tier:${idx}`
            if (self.activatedUsedTurn?.[tierKey] === state.turn) continue
            ;(self.activatedUsedTurn ??= {})[tierKey] = state.turn
        }
        actions.push(...tier.actions)
    }
    if (actions.length === 0) return
    ctx.resolve({ type: "sequence", actions })
}

const handlers = {
    payUpToCostTiers: payUpToCostTiersHandler,
} satisfies Partial<ActionRegistry>

export default handlers
