// C15B-10（CB15-064 仮面ライダーサウザー）：相手のスピリット/ブレイヴ1つの『このスピリット/ブレイヴの召喚時』効果1つをこのスピリットの効果として発揮し、バースト召喚時はその対象を破壊する
import { currentLevel, effectActiveAtLevel, hostsOf, instColors } from "../../../../shared/rules"
import type { ActionCtx, ActionRegistry, ActionHandler } from "./types"
import type { CardInstance, DestroyContext, EffectDef } from "../../type"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { destroyCombinedBrave, destroyTargetsBatch, requestActivationConfirm, requestChoice, resolveAction } from "../EffectModules"
import { summonedByBurst } from "../triggers"
import { triggeredConditionMet } from "../triggeredCondition"
import { destroyDenial } from "../destroyGate"

type TriggerEntry = Extract<EffectDef, { kind: "triggered" }>

interface SummonCandidate {
    inst: CardInstance
    isCombinedBrave: boolean
    entry: TriggerEntry
}

function collectCandidates(ctx: ActionCtx): SummonCandidate[] {
    const { state, owner, opp, self } = ctx
    if (!self) return []
    const selfLevel = currentLevel(self).level
    const oppPlayer = state.players[opp]
    const usedOnceNames = state.players[owner].usedOncePerGameNames ?? []
    const usedOnceKeywords = state.players[owner].usedOncePerGameKeywords ?? []
    const out: SummonCandidate[] = []
    const inspect = (inst: CardInstance, isCombinedBrave: boolean): void => {
        const card = getCard(inst.cardId)
        for (const effect of card.effects) {
            if (effect.kind !== "triggered" || effect.trigger !== "onSummon") continue
            if (effect.action.type === "borrowOpponentSummonEffect") continue
            if (!effectActiveAtLevel(effect.levels, selfLevel)) continue
            if (effect.oncePerGameByName === true && usedOnceNames.includes(card.name)) continue
            if (effect.oncePerGameByKeyword !== undefined && usedOnceKeywords.includes(effect.oncePerGameByKeyword)) continue
            if (
                effect.condition !== undefined &&
                !triggeredConditionMet(state, owner, self, self, selfLevel, effect.condition, {
                    targetInstanceId: undefined,
                    byFushi: false,
                    byOpponent: false,
                    blockedByDirectedTarget: false,
                    paidOriginalCost: false,
                })
            ) {
                continue
            }
            out.push({ inst, isCombinedBrave, entry: effect })
        }
    }
    for (const s of oppPlayer.field.spirits) inspect(s, false)
    for (const b of oppPlayer.field.combinedBraves) inspect(b, true)
    return out
}

function destroyBorrowedTarget(ctx: ActionCtx, targetId: string, isCombinedBrave: boolean): void {
    const { state, owner, opp, self, sourceName, sourceCardId } = ctx
    const oppPlayer = state.players[opp]
    const colors = self ? instColors(self) : ctx.srcColors
    const srcType = self ? getCard(self.cardId).type : ctx.srcType
    const destroyCtx: DestroyContext = {
        sourcePid: owner,
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(colors !== undefined ? { sourceColors: colors } : {}),
        ...(self !== null ? { sourceInstanceId: self.instanceId } : {}),
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
    }
    if (!isCombinedBrave) {
        const target = oppPlayer.field.spirits.find((s) => s.instanceId === targetId)
        if (!target) return
        const denial = destroyDenial(state, {
            ownerPid: opp,
            target,
            cause: "effect",
            actorPid: owner,
            ...(srcType !== undefined ? { sourceType: srcType } : {}),
            ...(colors !== undefined ? { sourceColors: colors } : {}),
            ...(self !== null ? { sourceInstanceId: self.instanceId } : {}),
            ...(sourceCardId !== undefined ? { sourceCardId } : {}),
        })
        if (denial !== null) {
            log(state, `${sourceName}：${getCard(target.cardId).name}は${denial}のため破壊されない。`)
            return
        }
        destroyTargetsBatch(state, opp, [{ pid: opp, instanceId: target.instanceId }], destroyCtx)
        return
    }
    const brave = oppPlayer.field.combinedBraves.find((b) => b.instanceId === targetId)
    if (!brave) return
    const host = hostsOf(oppPlayer, brave)[0]
    if (!host) return
    const denial = destroyDenial(state, {
        ownerPid: opp,
        target: brave,
        cause: "effect",
        actorPid: owner,
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(colors !== undefined ? { sourceColors: colors } : {}),
        ...(self !== null ? { sourceInstanceId: self.instanceId } : {}),
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
    })
    if (denial !== null) {
        log(state, `${sourceName}：${getCard(brave.cardId).name}は${denial}のため破壊されない。`)
        return
    }
    destroyCombinedBrave(state, opp, host, brave, destroyCtx)
}

const borrowOpponentSummonEffectHandler: ActionHandler<"borrowOpponentSummonEffect"> = (ctx, action) => {
    const { state, owner, self, sourceName, sourceCardId, targetInstanceId, chosenOption } = ctx
    if (!self) return
    const cands = collectCandidates(ctx)
    if (cands.length === 0) {
        log(state, `${sourceName}：発揮できる相手の召喚時効果がない。`)
        return
    }
    const wasBurst = action.burstSummoned ?? (self.summonedFrom === "burst" || summonedByBurst(state, owner))
    if (action.optional && state.interactiveTargets && !action.confirmed) {
        requestActivationConfirm(
            state,
            owner,
            `${sourceName}：相手のスピリット/ブレイヴ1つの召喚時効果を発揮しますか？`,
            { ...action, confirmed: true, burstSummoned: wasBurst },
            self,
            undefined,
            { sourceCardId },
        )
        return
    }
    const uniqueInstIds = [...new Set(cands.map((c) => c.inst.instanceId))]
    let chosenInstId = action.borrowInstanceId ?? targetInstanceId
    if (chosenInstId === undefined) {
        if (state.interactiveTargets && uniqueInstIds.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}：召喚時効果を発揮する相手のスピリット/ブレイヴ1つを選んでください`,
                uniqueInstIds,
                action.optional === true,
                { ...action, confirmed: true, burstSummoned: wasBurst },
                self,
            )
            return
        }
        chosenInstId = uniqueInstIds[0]!
    }
    const instCands = cands.filter((c) => c.inst.instanceId === chosenInstId)
    if (instCands.length === 0) return
    let chosen: SummonCandidate | undefined
    if (instCands.length === 1) {
        chosen = instCands[0]
    } else if (chosenOption !== undefined) {
        chosen = instCands.find((c, i) => `${getCard(c.inst.cardId).name} 効果${i + 1}` === chosenOption) ?? instCands[0]
    } else if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：発揮する召喚時効果1つを選んでください`,
            [],
            false,
            { ...action, confirmed: true, burstSummoned: wasBurst, borrowInstanceId: chosenInstId },
            self,
            "option",
            instCands.map((c, i) => `${getCard(c.inst.cardId).name} 効果${i + 1}`),
        )
        return
    } else {
        chosen = instCands[0]
    }
    if (!chosen) return
    const borrowedCard = getCard(chosen.inst.cardId)
    if (chosen.entry.oncePerGameByName === true) {
        const names = state.players[owner].usedOncePerGameNames ?? []
        if (!names.includes(borrowedCard.name)) state.players[owner].usedOncePerGameNames = [...names, borrowedCard.name]
    }
    if (chosen.entry.oncePerGameByKeyword !== undefined) {
        const kws = state.players[owner].usedOncePerGameKeywords ?? []
        if (!kws.includes(chosen.entry.oncePerGameByKeyword)) {
            state.players[owner].usedOncePerGameKeywords = [...kws, chosen.entry.oncePerGameByKeyword]
        }
    }
    log(state, `${sourceName}：${borrowedCard.name}の召喚時効果をこのスピリットの効果として発揮する。`)
    const selfColors = instColors(self)
    const selfType = getCard(self.cardId).type
    resolveAction(state, owner, self, chosen.entry.action, undefined, selfColors, selfType, undefined, undefined, sourceCardId)
    if (action.destroyIfBurstSummoned && wasBurst) {
        if (state.pendingChoice !== null) {
            pushSameEffectContinuation(state, [
                {
                    kind: "action",
                    selfInstanceId: self.instanceId,
                    actorPid: owner,
                    action: {
                        type: "destroyBorrowedSummonTargetInternal",
                        targetInstanceId: chosen.inst.instanceId,
                        isCombinedBrave: chosen.isCombinedBrave,
                    },
                    waitingEvent: null,
                    sourceColors: selfColors,
                    sourceType: selfType,
                    ...(sourceCardId !== undefined ? { sourceCardId } : {}),
                },
            ])
        } else {
            destroyBorrowedTarget(ctx, chosen.inst.instanceId, chosen.isCombinedBrave)
        }
    }
}

const destroyBorrowedSummonTargetInternalHandler: ActionHandler<"destroyBorrowedSummonTargetInternal"> = (ctx, action) => {
    destroyBorrowedTarget(ctx, action.targetInstanceId, action.isCombinedBrave)
}

export default {
    borrowOpponentSummonEffect: borrowOpponentSummonEffectHandler,
    destroyBorrowedSummonTargetInternal: destroyBorrowedSummonTargetInternalHandler,
} satisfies Partial<ActionRegistry>
