// 自分の手札を破棄するとき「破棄したものとして」手元に置く置き換え（F51-17・BS51-040-1）
import { cardHasFamily, effectSources, matchesFamilyFilter } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, CardType, EffectAction, EffectDef, GameState, PlayerId } from "../type"
import { currentLevel, findBattler, getCard, log } from "./GameState"
import { requestActivationConfirm } from "./EffectModules"
import type { ActionCtx } from "./actions/types"
import { putToTrash } from "./zones/trash"

type OwnHandDiscardToTegamotoEffect = Extract<EffectDef, { kind: "ownHandDiscardToTegamoto" }>
type HandDiscardActionWithDecision = Exclude<
    Extract<EffectAction, { type: "discard"; from: "hand" | "burst" | "tegamoto" | "handAndTegamoto" }>,
    { side: "either" }
>

function sourceMatches(
    state: GameState,
    actorPid: PlayerId,
    self: CardInstance | null,
    srcType: CardType | undefined,
    bySources: OwnHandDiscardToTegamotoEffect["bySources"],
): boolean {
    const effSrc = state.currentEffectSource
    if (effSrc !== undefined && effSrc.pid !== actorPid) return false
    const srcCardId = effSrc?.cardId ?? self?.cardId
    const srcCard = srcCardId !== undefined ? getCard(srcCardId) : undefined
    const srcInst = self ?? (effSrc?.instanceId !== undefined ? findBattler(state.players[actorPid], effSrc.instanceId) : undefined)
    for (const spec of bySources) {
        if ("cardName" in spec) {
            if (srcCard !== undefined && srcCard.name === spec.cardName) return true
        } else {
            const isSpirit = srcType === "spirit" || srcCard?.type === "spirit"
            if (!isSpirit) continue
            if (srcInst !== undefined && matchesFamilyFilter(state, actorPid, srcInst, spec.family)) return true
            if (srcInst === undefined && srcCard !== undefined && cardHasFamily(state, actorPid, srcCard, spec.family)) return true
        }
    }
    return false
}

export function findOwnHandDiscardToTegamoto(
    state: GameState,
    targetPid: PlayerId,
    actorPid: PlayerId,
    self: CardInstance | null,
    srcType: CardType | undefined,
): { source: CardInstance; effect: OwnHandDiscardToTegamotoEffect } | null {
    if (targetPid !== actorPid) return null
    for (const source of effectSources(state, targetPid)) {
        const level = currentLevel(source).level
        const srcName = getCard(source.cardId).name
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "ownHandDiscardToTegamoto") continue
            if (!entryActive(state, targetPid, source, effect, level)) continue
            if (effect.oncePerGameByName === true && (state.players[targetPid].usedOncePerGameNames ?? []).includes(srcName)) continue
            if (!sourceMatches(state, actorPid, self, srcType, effect.bySources)) continue
            return { source, effect }
        }
    }
    return null
}

function consumeOwnHandDiscardToTegamoto(
    state: GameState,
    targetPid: PlayerId,
    source: CardInstance,
    effect: OwnHandDiscardToTegamotoEffect,
): void {
    noteCoverage(effect, "ownHandDiscardToTegamoto")
    const srcName = getCard(source.cardId).name
    if (effect.oncePerGameByName === true) {
        const used = (state.players[targetPid].usedOncePerGameNames ??= [])
        if (!used.includes(srcName)) used.push(srcName)
    }
    log(state, `${srcName}：破棄する手札すべてを破棄したものとして、オープンして手元に置く。`)
}

// 戻り値："tegamoto"＝手元に置く、"trash"＝通常通りトラッシュに置く、"suspended"＝確認待ちで中断した
export function resolveOwnHandDiscardToTegamoto(
    ctx: ActionCtx,
    targetPid: PlayerId,
    action: HandDiscardActionWithDecision,
    hasEligibleCards: boolean,
): "tegamoto" | "trash" | "suspended" {
    const { state, owner, self, srcType } = ctx
    if (action.handDiscardToTegamoto === "applied") return "tegamoto"
    if (action.handDiscardToTegamoto === "no") return "trash"
    if (action.handDiscardToTegamoto === "yes") {
        const hit = findOwnHandDiscardToTegamoto(state, targetPid, owner, self, srcType)
        if (hit === null) return "trash"
        consumeOwnHandDiscardToTegamoto(state, targetPid, hit.source, hit.effect)
        return "tegamoto"
    }
    if (!hasEligibleCards) return "trash"
    const hit = findOwnHandDiscardToTegamoto(state, targetPid, owner, self, srcType)
    if (hit === null) return "trash"
    if (state.interactiveTargets) {
        const srcName = getCard(hit.source.cardId).name
        requestActivationConfirm(
            state,
            targetPid,
            `${srcName}：破棄する手札すべてを破棄したものとして、オープンして手元に置きますか？`,
            { ...action, handDiscardToTegamoto: "yes" } as EffectAction,
            self,
            undefined,
            {
                ...(ctx.targetInstanceId !== undefined ? { targetInstanceId: ctx.targetInstanceId } : {}),
                ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
                ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                ...(ctx.srcInstanceId !== undefined ? { sourceInstanceId: ctx.srcInstanceId } : {}),
                declineAction: { ...action, handDiscardToTegamoto: "no" } as EffectAction,
            },
            "置く",
        )
        return "suspended"
    }
    consumeOwnHandDiscardToTegamoto(state, targetPid, hit.source, hit.effect)
    return "tegamoto"
}

export function pushDiscardedHandCards(state: GameState, targetPid: PlayerId, cardIds: readonly string[], toTegamoto: boolean): void {
    if (toTegamoto) state.players[targetPid].tegamoto.push(...cardIds)
    else putToTrash(state, targetPid, cardIds)
}
