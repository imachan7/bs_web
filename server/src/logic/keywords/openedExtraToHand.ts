// 発生源の継続効果によるオープン追加回収（kind:"openedExtraToHand"。F5054-8。SD52-004・SD54-002・SD54-013・BS49-042・BS51-033）
// 有効判定はオープンした時点（revealOpen）で行い、結果を state.revealedCards.extraToHand に載せて運ぶ。
// 元の効果の手札回収が終わった後、残りをデッキやトラッシュへ動かす直前（revealRest／flushRevealedCardsIfIdle）で解決する。
import { noteCoverage } from "../../../../shared/coverage"
import { checkAuraCondition } from "../../../../shared/rules/bp"
import { cardSelfImmuneInZone } from "../../../../shared/rules/cardSelfImmunity"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { entryActive } from "../../../../shared/rules/effectStop"
import { matchesFamilyFilter } from "../../../../shared/rules/keywordState"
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
    const fromSpirit = effectSourceTypeMatches(["spirit"], srcType, extraTypes)

    const slots: RevealedExtraToHandSlot[] = []
    for (const src of effectSources(state, owner)) {
        const srcCard = getCard(src.cardId)
        const level = currentLevel(src).level
        for (const eff of srcCard.effects) {
            if (eff.kind !== "openedExtraToHand") continue
            // opener:"ownEffect"（自分の効果すべて）はスピリットの効果に限らない。ほかの opener は従来どおりスピリットの効果だけ
            if (eff.opener !== "ownEffect" && !fromSpirit) continue
            if (!entryActive(state, owner, src, eff, level)) continue
            if (eff.opener === "self") {
                if (self === null || src.instanceId !== self.instanceId) continue
            } else if (typeof eff.opener === "object") {
                if (eff.opener.kind !== "ownSpirit") {
                    const msg = `openedExtraToHand: 想定外の opener.kind: ${String(eff.opener.kind)}`
                    if (process.env.NODE_ENV === "production") {
                        log(state, msg)
                        continue
                    }
                    throw new Error(msg)
                }
                const familyFilter = eff.opener.family
                const matched =
                    self !== null
                        ? matchesFamilyFilter(state, owner, self, familyFilter)
                        : ctx.sourceCardId !== undefined &&
                          (Array.isArray(familyFilter)
                              ? familyFilter.some((f) => getCard(ctx.sourceCardId!).family.includes(f))
                              : getCard(ctx.sourceCardId).family.includes(familyFilter))
                if (!matched) continue
            } else if (eff.opener !== "ownSpirit" && eff.opener !== "ownEffect") {
                const msg = `openedExtraToHand: 想定外の opener: ${String(eff.opener)}`
                if (process.env.NODE_ENV === "production") {
                    log(state, msg)
                    continue
                }
                throw new Error(msg)
            }
            if (eff.openerColor !== undefined && ctx.srcColors?.includes(eff.openerColor) !== true) continue
            if (eff.condition !== undefined && !checkAuraCondition(state, owner, eff.condition, src)) continue
            const resolvedCount: RevealedExtraToHandSlot["count"] =
                typeof eff.count === "object"
                    ? eff.count.base + (checkAuraCondition(state, owner, eff.count.plusWhen.cond, src) ? eff.count.plusWhen.amount : 0)
                    : eff.count
            slots.push({
                ownerPid: owner,
                sourceCardId: src.cardId,
                sourceName: srcCard.name,
                effectId: eff.id,
                pick: eff.pick,
                count: resolvedCount,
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

// 選択待ちにする。afterAction（残りの処理）は最初の一度だけ積む。再開（openedExtraToHandPick）の runOpenedExtraToHand には渡さないので、2枚目以降で二重に積まれない
function suspendPick(
    state: GameState,
    queue: RevealedExtraToHandSlot[],
    slot: RevealedExtraToHandSlot,
    cands: number[],
    prompt: string,
    opts: { optional: boolean; requeue: boolean; resolveOnSkip?: true },
    afterAction?: EffectAction,
    afterCtx?: ActionCtx,
): void {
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
    // 同じ控えをもう一度（count:"all"＋上限・count:"any"）。先頭に戻して、再開のときに続きから処理する
    if (opts.requeue) queue.unshift(slot)
    suspend(state, {
        pid: slot.ownerPid,
        sourceCardId: slot.sourceCardId,
        effectDefId: slot.effectId,
        kind: "card",
        prompt,
        candidates: [],
        cardZone: "reveal",
        cardIndices: cands,
        optional: opts.optional,
        // 「選ばない」もこの処理に渡す（count:"any" の終わり。渡さないと控えが残ったまま続きへ進む）
        ...(opts.resolveOnSkip === true ? { resolveOnSkip: true as const } : {}),
        action: { type: "openedExtraToHandPick", slot },
        selfInstanceId: null,
    })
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

        // count:"any"（好きなだけ）：対話では候補が1枚でも1枚ずつ聞く。やめた（選ばない）ら、この控えは終わり
        if (slot.count === "any" && state.interactiveTargets) {
            suspendPick(state, zone.extraToHand, slot, cands, `${slot.sourceName}：手札に加えるカードを選んでください（好きなだけ。選ばなければ終わり）`, { optional: true, requeue: true, resolveOnSkip: true }, afterAction, afterCtx)
            return true
        }

        if (slot.count === "all" || slot.count === "any") {
            const limit = capRem !== undefined ? Math.min(cands.length, capRem) : cands.length
            if (capRem !== undefined && cands.length > capRem && state.interactiveTargets) {
                // 上限により選び分けが要るときは1枚ずつ聞く
                suspendPick(state, zone.extraToHand, slot, cands, `${slot.sourceName}：手札に加えるカードを選んでください（あと${capRem}枚）`, { optional: false, requeue: true }, afterAction, afterCtx)
                return true
            }
            const chosen = cands.slice(0, limit)
            for (let i = chosen.length - 1; i >= 0; i--) {
                takeOneToHand(state, zone, slot, chosen[i]!)
            }
            continue
        }

        // 枚数指定（1枚／条件つき加算の複数枚）：取れる上限まで回収
        const want = capRem !== undefined ? Math.min(slot.count, capRem) : slot.count
        if (want <= 0) continue
        if (cands.length <= want) {
            for (let i = cands.length - 1; i >= 0; i--) {
                takeOneToHand(state, zone, slot, cands[i]!)
            }
            continue
        }
        // 候補が取れる枚数より多く、かつ対話なら持ち主が1枚ずつ選ぶ
        if (state.interactiveTargets) {
            const nextSlot = want > 1 ? { ...slot, count: want - 1 } : slot
            const prompt =
                want > 1
                    ? `${slot.sourceName}：手札に加えるカードを選んでください（あと${want}枚）`
                    : `${slot.sourceName}：手札に加えるカードを選んでください`
            suspendPick(state, zone.extraToHand, nextSlot, cands, prompt, { optional: false, requeue: want > 1 }, afterAction, afterCtx)
            return true
        }
        // 非対話（コスト最大・同コストは前から want 枚）
        const picked = [...cands]
            .sort((a, b) => getCard(zone.cardIds[b]!).cost - getCard(zone.cardIds[a]!).cost || a - b)
            .slice(0, want)
            .sort((a, b) => b - a)
        for (const pickedIdx of picked) {
            takeOneToHand(state, zone, slot, pickedIdx)
        }
    }

    delete zone.extraToHand
    return false
}

export const openedExtraToHandPickHandler: ActionHandler<"openedExtraToHandPick"> = (ctx, action) => {
    const { state, chosenCardIndex } = ctx
    const zone = state.revealedCards
    if (!zone) return
    const took = chosenCardIndex !== undefined && chosenCardIndex >= 0 && chosenCardIndex < zone.cardIds.length
    if (took) takeOneToHand(state, zone, action.slot, chosenCardIndex)
    // count:"any" で「選ばない」＝この控えは終わり（先頭に戻してある同じ控えを捨てる）
    else if (action.slot.count === "any") zone.extraToHand?.shift()
    // 同じスロットの続き（count:"all"＋上限・count:"any"）または次のスロットへ進む。afterAction は既に resumeStack に積んである
    runOpenedExtraToHand(state)
}
