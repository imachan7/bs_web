// 発生源の継続効果によるオープン追加回収（kind:"openedExtraToHand"。F5054-8。SD52-004・SD54-002・SD54-013・BS49-042・BS51-033）
// 有効判定はオープンした時点（revealOpen）で行い、結果を state.revealedCards.extraToHand に載せて運ぶ。
// 元の効果の手札回収が終わった後、残りをデッキやトラッシュへ動かす直前（revealRest／flushRevealedCardsIfIdle）で解決する。
import { noteCoverage } from "../../../../shared/coverage"
import { checkAuraCondition } from "../../../../shared/rules/bp"
import { cardSelfImmuneInZone } from "../../../../shared/rules/cardSelfImmunity"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { entryActive } from "../../../../shared/rules/effectStop"
import { effectSources } from "../../../../shared/rules/level"
import { effectSourceTypeMatches } from "../../../../shared/rules/resistance"
import type { EffectAction, GameState, PlayerId } from "../../type"
import type { RevealedExtraToHandSlot } from "../../types/effectDefOpenedBy"
import type { ActionCtx, ActionHandler } from "../actions/types"
import { currentLevel, getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import { notifyHandGained } from "../EffectModules"
import { handGainCapRemaining, handGainDenial, recordEffectHandGain } from "../handGate"
import { recordRevealedAddedToHand } from "../record"

// 自分のスピリットの効果で自分のデッキをオープンした時点で、有効な openedExtraToHand を集める
export function collectOpenedExtraToHand(
    ctx: ActionCtx,
    from: "ownDeck" | "ownDeckBottom" | "opponentDeck" | "burst",
    srcPid: PlayerId,
): RevealedExtraToHandSlot[] {
    if (from !== "ownDeck" && from !== "ownDeckBottom") return []
    const { state, owner, self, srcType, srcExtraTypes } = ctx
    if (srcPid !== owner) return []
    const extraTypes =
        srcExtraTypes ??
        (state.currentEffectSource?.type === srcType ? state.currentEffectSource?.extraSourceTypes : undefined)
    const spiritSource = effectSourceTypeMatches(["spirit"], srcType, extraTypes)

    const slots: RevealedExtraToHandSlot[] = []
    for (const src of effectSources(state, owner)) {
        const srcCard = getCard(src.cardId)
        const level = currentLevel(src).level
        for (const eff of srcCard.effects) {
            if (eff.kind !== "openedExtraToHand") continue
            if (!entryActive(state, owner, src, eff, level)) continue
            if (eff.turn === "own" && state.turnPlayer !== owner) continue
            if (eff.opener === "self" || eff.opener === "ownSpirit") {
                if (!spiritSource) continue
                if (eff.opener === "self" && (self === null || src.instanceId !== self.instanceId)) continue
            } else if (ctx.srcColors?.includes(eff.opener.ownEffectColor) !== true) continue
            if (eff.condition !== undefined && !checkAuraCondition(state, owner, eff.condition, src)) continue
            slots.push({
                ownerPid: owner,
                sourceCardId: src.cardId,
                sourceName: srcCard.name,
                effectId: eff.id,
                pick: eff.pick,
                count: eff.count,
            })
        }
    }
    return slots
}

function recordSlotCoverage(slot: RevealedExtraToHandSlot): void {
    const def = getCard(slot.sourceCardId).effects.find((e) => e.id === slot.effectId)
    if (def !== undefined) noteCoverage(def, "openedExtraToHand")
}

function takeOneToHand(state: GameState, zone: NonNullable<GameState["revealedCards"]>, slot: RevealedExtraToHandSlot, index: number): void {
    const cardId = zone.cardIds[index]
    if (cardId === undefined) return
    zone.cardIds.splice(index, 1)
    if (!zone.taken) zone.taken = []
    zone.taken.push({ cardId, to: "hand" })
    state.players[slot.ownerPid].hand.push(cardId)
    recordSlotCoverage(slot)
    recordRevealedAddedToHand(state, "other") // 場の継続効果の追加回収（B35-1）
    recordEffectHandGain(state, slot.ownerPid, 1)
    notifyHandGained(state, slot.ownerPid, 1)
    log(state, `${slot.sourceName}：${state.players[slot.ownerPid].name}は${getCard(cardId).name}を手札に加えた。`)
}

function matchingIndices(state: GameState, zone: NonNullable<GameState["revealedCards"]>, slot: RevealedExtraToHandSlot): number[] {
    const out: number[] = []
    const srcCard = getCard(slot.sourceCardId)
    for (let i = 0; i < zone.cardIds.length; i++) {
        const cardId = zone.cardIds[i]!
        if (cardSelfImmuneInZone(state, zone.pid, cardId, "revealed", slot.ownerPid)) continue
        if (matchesPick(cardId, slot.pick, undefined, slot.sourceCardId, state, zone.pid, "other", { pid: slot.ownerPid, colors: srcCard.colors, type: srcCard.type })) {
            out.push(i)
        }
    }
    return out
}

// 残ったカードを動かす直前に、revealedCards.extraToHand を順に処理する。
// 選択待ちで中断したら true（呼び出し元はその場で return する）、すべて終えたら false を返す。
export function runOpenedExtraToHand(
    state: GameState,
    afterAction?: EffectAction,
    afterCtx?: ActionCtx,
): boolean {
    const zone = state.revealedCards
    if (!zone || !zone.extraToHand || zone.extraToHand.length === 0) return false

    while (zone.extraToHand.length > 0) {
        const slot = zone.extraToHand.shift()!
        if (zone.cardIds.length === 0) continue
        const srcCard = getCard(slot.sourceCardId)
        if (handGainDenial(state, { pid: slot.ownerPid, from: "revealed", cause: "effect", srcColors: srcCard.colors, srcType: srcCard.type })) {
            log(state, `${slot.sourceName}：効果によって手札が増やせないため、追加で手札に加えられなかった。`)
            continue
        }
        const capRem = handGainCapRemaining(state, { pid: slot.ownerPid, from: "revealed", cause: "effect", srcType: srcCard.type })
        if (capRem !== undefined && capRem <= 0) {
            log(state, `${slot.sourceName}：効果によって手札が増やせないため、追加で手札に加えられなかった。`)
            continue
        }
        const cands = matchingIndices(state, zone, slot)
        if (cands.length === 0) continue

        if (slot.count === "all") {
            const limit = capRem !== undefined ? Math.min(cands.length, capRem) : cands.length
            if (capRem !== undefined && cands.length > capRem && state.interactiveTargets) {
                // 上限により選び分けが要るときは1枚ずつ聞く
                if (afterAction !== undefined && afterCtx !== undefined) {
                    pushSameEffectContinuation(state, [
                        {
                            kind: "action",
                            selfInstanceId: afterCtx.self ? afterCtx.self.instanceId : null,
                            actorPid: afterCtx.owner,
                            action: afterAction,
                            ...(afterCtx.srcColors !== undefined ? { sourceColors: afterCtx.srcColors } : {}),
                            ...(afterCtx.srcType !== undefined ? { sourceType: afterCtx.srcType } : {}),
                        },
                    ])
                }
                zone.extraToHand.unshift(slot)
                suspend(state, {
                    pid: slot.ownerPid,
                    kind: "card",
                    prompt: `${slot.sourceName}：手札に加えるカードを選んでください（あと${capRem}枚）`,
                    candidates: [],
                    cardZone: "reveal",
                    cardIndices: cands,
                    optional: false,
                    action: { type: "openedExtraToHandPick", slot },
                    selfInstanceId: null,
                })
                return true
            }
            const chosen = cands.slice(0, limit)
            for (let i = chosen.length - 1; i >= 0; i--) {
                takeOneToHand(state, zone, slot, chosen[i]!)
            }
            continue
        }

        // count === 1：候補が2枚以上かつ対話なら持ち主が選ぶ
        if (cands.length >= 2 && state.interactiveTargets) {
            if (afterAction !== undefined && afterCtx !== undefined) {
                pushSameEffectContinuation(state, [
                    {
                        kind: "action",
                        selfInstanceId: afterCtx.self ? afterCtx.self.instanceId : null,
                        actorPid: afterCtx.owner,
                        action: afterAction,
                        ...(afterCtx.srcColors !== undefined ? { sourceColors: afterCtx.srcColors } : {}),
                        ...(afterCtx.srcType !== undefined ? { sourceType: afterCtx.srcType } : {}),
                    },
                ])
            }
            suspend(state, {
                pid: slot.ownerPid,
                kind: "card",
                prompt: `${slot.sourceName}：手札に加えるカードを選んでください`,
                candidates: [],
                cardZone: "reveal",
                cardIndices: cands,
                optional: false,
                action: { type: "openedExtraToHandPick", slot },
                selfInstanceId: null,
            })
            return true
        }
        // 候補が1枚、または非対話（コスト最大・同コストは前）
        const pickedIdx =
            cands.length === 1
                ? cands[0]!
                : [...cands].sort((a, b) => getCard(zone.cardIds[b]!).cost - getCard(zone.cardIds[a]!).cost || a - b)[0]!
        takeOneToHand(state, zone, slot, pickedIdx)
    }

    delete zone.extraToHand
    return false
}

export const openedExtraToHandPickHandler: ActionHandler<"openedExtraToHandPick"> = (ctx, action) => {
    const { state, chosenCardIndex } = ctx
    const zone = state.revealedCards
    if (!zone) return
    if (chosenCardIndex !== undefined && chosenCardIndex >= 0 && chosenCardIndex < zone.cardIds.length) {
        takeOneToHand(state, zone, action.slot, chosenCardIndex)
    }
    // 同じスロットの続き（count:"all"＋上限）または次のスロットへ進む。afterAction は既に resumeStack に積んである
    runOpenedExtraToHand(state)
}
