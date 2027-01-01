// F5253-36（BS53-061）：重み付き手札破棄（例：手札2枚を破棄するか、WBSスピリット1枚を破棄する）
// Q8401：WBSスピリットは1枚しか破棄できず、それと合わせて2枚は破棄できない
// Q8402：海帝国の秘宝Lv2（ownHandDiscardMod -1）の下ではWBSスピリットは0枚扱いで破棄できず、
//        それ以外の手札1枚を破棄する。該当が無ければ手札すべてを相手に公開して破棄しない
import { matchesPick } from "../../../../shared/rules/cardPick"
import { handCardSelfImmune } from "../../../../shared/rules/handImmunity"
import { canDiscardHand } from "../../../../shared/rules"
import type { CardType, Color, GameState, PlayerId } from "../../type"
import type { DiscardAction } from "../../types/effectActionDiscard"
import type { ActionCtx } from "./types"
import { getCard, log, pushSameEffectContinuation } from "../GameState"
import { emitEvent, requestCardChoice } from "../EffectModules"
import { queueHandReduced } from "../fieldEventTriggers"
import { lastMovedOf, recordMoved } from "../record"
import { resolveOwnHandDiscardToTegamoto } from "../ownHandDiscardToTegamoto"
import { commitDiscardedHandCards } from "../handDiscardSelf"
import { ownHandDiscardModFor } from "./drawDiscard"

export type WeightedHandDiscardAction = Extract<DiscardAction, { type: "discard"; from: "hand"; weighted: object }>

export function weightedHandDiscardPayable(
    state: GameState,
    pid: PlayerId,
    action: WeightedHandDiscardAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
): boolean {
    if (!canDiscardHand(state, pid)) return false
    const mod = ownHandDiscardModFor(state, pid, srcColors, srcType)
    const need = action.count - mod
    if (need <= 0) return false
    const weightAllowed = Math.ceil(action.count / action.weighted.weight) - mod > 0
    let sum = 0
    for (const id of state.players[pid].hand) {
        const isW = matchesPick(id, action.weighted.pick, undefined, undefined, state, pid, "hand")
        if (isW) {
            if (weightAllowed) sum += action.weighted.weight
        } else {
            sum += 1
        }
    }
    return sum >= need
}

function revealHandForWeightedFailure(ctx: ActionCtx, targetPid: "p1" | "p2"): void {
    const { state, sourceName } = ctx
    const target = state.players[targetPid]
    if (target.hand.length === 0) return
    emitEvent(state, { type: "reveal", pid: targetPid, cardIds: [...target.hand] })
    log(
        state,
        `${sourceName}：${target.name}は破棄できる手札が無いため手札すべてを公開した「${target.hand.map((id) => getCard(id).name).join("、")}」。`,
    )
}

export function resolveWeightedHandDiscard(ctx: ActionCtx, action: WeightedHandDiscardAction): void {
    const { state, owner, self, sourceName, srcColors, srcType, chosenCardIndex } = ctx
    const targetPid = action.forcedTargetPid ?? owner
    const target = state.players[targetPid]
    if (!canDiscardHand(state, targetPid)) {
        log(state, `${target.name}は、効果により手札を破棄できない。`)
        return
    }
    const isWeighted = (cardId: string): boolean =>
        matchesPick(cardId, action.weighted.pick, undefined, undefined, state, targetPid, "hand")

    // 対話選択から戻ってきた場合：選んだ1枚を破棄し、残りがあれば再入する
    if (chosenCardIndex !== undefined && action.weightedProgress !== undefined) {
        const cardId = target.hand[chosenCardIndex]
        if (cardId === undefined) {
            log(state, `${sourceName}の手札破棄：対象がいなかった。`)
            return
        }
        const weight = isWeighted(cardId) ? action.weighted.weight : 1
        target.hand.splice(chosenCardIndex, 1)
        const toTegamoto = action.handDiscardToTegamoto === "applied" || action.handDiscardToTegamoto === "yes"
        recordMoved(state, action.weightedProgress.recordAppend === true ? [...lastMovedOf(state), cardId] : [cardId])
        log(state, `${target.name}は手札「${getCard(cardId).name}」を破棄した。`)
        queueHandReduced(state, targetPid, 1)
        commitDiscardedHandCards(state, targetPid, [cardId], {
            effectOwnerPid: targetPid,
            srcType,
            srcInstanceId: ctx.srcInstanceId,
            sourceCardId: ctx.sourceCardId,
            toTegamotoByField: toTegamoto,
            tryFreeSummon: true,
        })
        const nextRemaining = action.weightedProgress.remaining - weight
        if (nextRemaining > 0 && target.hand.length > 0) {
            const nextAction: WeightedHandDiscardAction = {
                ...action,
                forcedTargetPid: targetPid,
                weightedProgress: {
                    remaining: nextRemaining,
                    weightAllowed: action.weightedProgress.weightAllowed,
                    recordAppend: true,
                },
            }
            if (state.pendingChoice) {
                pushSameEffectContinuation(state, [{
                    kind: "action",
                    selfInstanceId: self ? self.instanceId : null,
                    action: nextAction,
                    actorPid: owner,
                    ...(state.recordScope !== undefined ? { recordScope: state.recordScope } : {}),
                    ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                }])
            } else {
                ctx.resolve(nextAction)
            }
        }
        return
    }

    // 初回突入時は ownHandDiscardMod を1回だけ適用する
    const progress = (() => {
        if (action.weightedProgress !== undefined) return action.weightedProgress
        const mod = ownHandDiscardModFor(state, targetPid, srcColors, srcType)
        const remaining = Math.max(0, action.count - mod)
        // Q8402：重み付き枝の必要枚数（count / weight 切り上げ）から mod を引いて 0 以下なら、重み付きカードは破棄できない
        const weightedNeed = Math.ceil(action.count / action.weighted.weight) - mod
        return { remaining, weightAllowed: weightedNeed > 0 }
    })()

    if (progress.remaining <= 0) {
        if (progress.recordAppend !== true) recordMoved(state, [])
        return
    }
    if (target.hand.length === 0) {
        if (progress.recordAppend !== true) recordMoved(state, [])
        log(state, `${sourceName}の手札破棄：${target.name}の手札がなかった。`)
        return
    }

    const canPickCard = (cardId: string, rem: number): boolean => {
        if (owner !== targetPid && handCardSelfImmune(state, targetPid, cardId)) return false
        if (isWeighted(cardId)) return progress.weightAllowed && action.weighted.weight <= rem
        return true
    }

    const eligible = target.hand.map((_, i) => i).filter((i) => canPickCard(target.hand[i]!, progress.remaining))
    if (eligible.length === 0) {
        if (progress.recordAppend !== true) recordMoved(state, [])
        revealHandForWeightedFailure(ctx, targetPid)
        return
    }

    const destMode = resolveOwnHandDiscardToTegamoto(ctx, targetPid, action, true)
    if (destMode === "suspended") return
    const toTegamoto = destMode === "tegamoto"
    const carriedDecision: "applied" | "no" | undefined = toTegamoto ? "applied" : action.handDiscardToTegamoto === "no" ? "no" : undefined

    if (state.interactiveTargets) {
        requestCardChoice(
            state,
            targetPid,
            `${sourceName}の手札破棄：破棄するカードを選んでください`,
            "hand",
            eligible,
            false,
            {
                ...action,
                forcedTargetPid: targetPid,
                weightedProgress: progress,
                ...(carriedDecision !== undefined ? { handDiscardToTegamoto: carriedDecision } : {}),
            },
            self,
        )
        return
    }

    // 非対話：枚数が少なくて済む重み付きカード（末尾）を優先し、無ければ通常カード（末尾）を破棄する
    let rem = progress.remaining
    const discardedIds: string[] = []
    const discardedNames: string[] = []
    while (rem > 0) {
        const weightedIdx = (() => {
            if (!progress.weightAllowed || action.weighted.weight > rem) return -1
            for (let j = target.hand.length - 1; j >= 0; j--) {
                const id = target.hand[j]!
                if (canPickCard(id, rem) && isWeighted(id)) return j
            }
            return -1
        })()
        const idx =
            weightedIdx !== -1
                ? weightedIdx
                : (() => {
                      for (let j = target.hand.length - 1; j >= 0; j--) {
                          if (canPickCard(target.hand[j]!, rem)) return j
                      }
                      return -1
                  })()
        if (idx === -1) break
        const [cardId] = target.hand.splice(idx, 1)
        if (cardId === undefined) break
        const w = isWeighted(cardId) ? action.weighted.weight : 1
        rem -= w
        discardedIds.push(cardId)
        discardedNames.push(getCard(cardId).name)
    }
    recordMoved(state, progress.recordAppend === true ? [...lastMovedOf(state), ...discardedIds] : discardedIds)
    if (discardedIds.length === 0) {
        revealHandForWeightedFailure(ctx, targetPid)
        return
    }
    log(state, `${target.name}は手札「${discardedNames.join("、")}」を破棄した。`)
    queueHandReduced(state, targetPid, discardedIds.length)
    commitDiscardedHandCards(state, targetPid, discardedIds, {
        effectOwnerPid: targetPid,
        srcType,
        srcInstanceId: ctx.srcInstanceId,
        sourceCardId: ctx.sourceCardId,
        toTegamotoByField: toTegamoto,
            tryFreeSummon: true,
    })
    if (rem > 0 && target.hand.length > 0) {
        revealHandForWeightedFailure(ctx, targetPid)
    }
}
