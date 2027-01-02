// ドローと手札破棄アクションのハンドラ（noop を含む）
import { takeFaceDownTegamotoCard } from "./tegamotoFaceDown"
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { matchesPick } from "../../../../shared/rules/cardPick"
import { handCardSelfImmune, handImmuneFor } from "../../../../shared/rules/handImmunity"
import { tegamotoAllImmuneFor, tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"
import { discardFromDeck } from "./mill"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { uniquePids } from "./types"
import type { CardInstance, CardPick, CardType, Color, EffectAction, GameState, PlayerId } from "../../type"
import { battlers, currentLevel, effectSources, isBurstSetDiscardImmune } from "../../../../shared/rules/level"
import { pierces, type Pierce } from "../../../../shared/rules/pierce"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import { createInstance, draw, getCard, log, opponentOf, pushResumeFrames, pushSameEffectContinuation } from "../GameState"
import { fireFieldEventTriggers, notifyHandDiscardedByEffect, queueHandReduced } from "../fieldEventTriggers"
import { burstCardIgnoresEffects, fireDiscardedBurstCheck, tryBurstReturnOnSelfDiscard } from "../keywords/burst"
import { tryFreeSummonOnHandDiscard, bothSidesPids, countEffectCounter, drawDoubleCostSource, drawDoubleMultiplier, drawEffectBonusFor, findSpiritAny, requestActivationConfirm, requestCardChoice, requestChoice, resolveAction, spiritHasFamily, tryInteractiveCardChoice } from "../EffectModules"
import { exhaustNexus } from "../state/exhaust"
import { cardIsType, effectSourceTypeMatches, KEYWORDS, canDiscardHand, instanceSymbolCount, ownBurstDiscardBlocked, hasKeyword, isMagicCard } from "../../../../shared/rules"
import { setBurstLeaveBlocked } from "../../../../shared/rules/burstStop"
import { countedAmount } from "../counted"
import { handGainCapRemaining, handGainDenial } from "../handGate"
import { tryReplaceSelfHandGainWithLife } from "../selfHandGainReplace"
import { lastMovedOf, recordAllTargetedDiscarded, recordDrawn, recordMoved } from "../record"
import { ifCondMet } from "../ifCond"
import { commitTegamotoDiscardOrExclude, type TegamotoLeaveEntry } from "../zones/tegamotoLeave"
import { resolveOwnHandDiscardToTegamoto } from "../ownHandDiscardToTegamoto"
import { commitDiscardedHandCards } from "../handDiscardSelf"
import { resolveWeightedHandDiscard } from "./weightedHandDiscard"
import { consumeTurnDrawBonus, findMatchingTurnDrawBonus } from "../turnDrawBonus"
import { vacateBurst } from "../burstSlot"
import { takeFromHand, takeManyFromHand, takeAllFromHand, addToHand } from "../zones/hand"
import { putToTrash } from "../zones/trash"

// ownHandDiscardMod（BS28-071-2 海帝国の秘宝）：持ち主の手札を破棄する枚数の増減。
// 発生源の色・種別で絞る。entryActive が phaseTurn（『自分のアタックステップ』）を読む。
// 破棄される側が効果の持ち主のときだけ呼ぶ（「自分の手札」）。count:"all"・downTo は減らさない（呼び出し側）
export function ownHandDiscardModFor(state: GameState, owner: PlayerId, srcColors: Color[] | undefined, srcType: CardType | undefined, srcExtraTypes?: CardType[]): number {
    let mod = 0
    for (const source of effectSources(state, owner)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "ownHandDiscardMod") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            if (!srcColors?.includes(effect.color)) continue
            if (!effectSourceTypeMatches(effect.sourceTypes, srcType, srcExtraTypes ?? (state.currentEffectSource?.type === srcType ? state.currentEffectSource?.extraSourceTypes : undefined))) continue
            if (effect.sourceFamily !== undefined) {
                const ces = state.currentEffectSource
                const req = ([] as string[]).concat(effect.sourceFamily)
                const ok =
                    ces?.families !== undefined
                        ? req.some((f) => ces.families!.includes(f))
                        : ces?.cardId !== undefined && req.some((f) => getCard(ces.cardId!).family.includes(f))
                if (!ok) continue
            }
            noteCoverage(effect, "ownHandDiscardMod")
            mod += effect.amount
        }
    }
    return mod
}

const noopHandler: ActionHandler<"noop"> = () => {
    // 何もしない（PendingChoice.magicNegate のプレースホルダ）
}

const drawHandler: ActionHandler<"draw"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, srcColors } = ctx
        const drawer = action.side === "opponent" ? opp : owner
        const denied = handGainDenial(state, { pid: drawer, from: "deck", cause: "effect", srcColors })
        if (denied) {
            log(state, `${sourceName}：${denied}ため発動しなかった。`)
            return
        }
        // costSkipCoreStep：「ボイドからコアを自分のリザーブに置かないことで」＝そのコアステップの
        // コア置きを支払いに使う（step.beforeStepAction と対。BS10-087戦場に息づく命）。
        // コア置き区間がこのフラグを見て置かずに進む
        if (action.costSkipCoreStep === true) state.coreStepSkipped = true
        // countCounter（BS12-053オオヅツナナフシ：「相手の手札と同じ枚数」）：count×EffectCounterの値を枚数とする
        // side:"opponent"（BS30-083-1）：相手だけが引く。fillTo・drawDouble・「ドローした枚数につき」は自分のドロー用なので使わない
        if (action.side !== "opponent" && action.fillTo !== undefined && state.players[owner].hand.length >= action.fillTo) {
            log(state, `${sourceName}：手札がすでに${action.fillTo}枚以上のためドローしなかった。`)
            return
        }
        // nth は1枚だけ（デッキの nth 枚目）。count は見ない
        let count =
            action.nth !== undefined
                ? 1
                : action.fillTo !== undefined && action.side !== "opponent"
                ? action.fillTo - state.players[owner].hand.length
                : action.countCounter !== undefined
                ? countedAmount(state, owner, ctx.opp, self, action.count ?? 1, action.countCounter, srcType, action.countMax)
                : action.count
        if (action.countCounter !== undefined && count === 0) {
            log(state, `${sourceName}：カウントが0のためドローしなかった。`)
            return
        }
        if (drawer === owner && count > 0 && state.players[drawer].deck.length > 0 && tryReplaceSelfHandGainWithLife(state, owner, self)) {
            recordDrawn(state, 0)
            return
        }
        // upTo：0〜count の好きな枚数を選んで引く（P17-EXG01。revealAction の任意枚数選択と同じ option 形式）
        if (action.upTo === true && action.drawDoublePaid === undefined) {
            const handCapRem = handGainCapRemaining(state, { pid: drawer, from: "deck", cause: "effect", srcType })
            const max = Math.min(count, state.players[drawer].deck.length, handCapRem ?? Infinity)
            if (max <= 0) {
                log(state, `${sourceName}：ドローできるカードがないためドローしなかった。`)
                recordDrawn(state, 0)
                return
            }
            if (state.interactiveTargets) {
                if (ctx.chosenOption === undefined) {
                    const options = Array.from({ length: max + 1 }, (_, i) => `${i}枚`)
                    requestChoice(state, drawer, `${sourceName}：何枚ドローしますか？（0〜${max}枚）`, [], false, action, self, "option", options)
                    return
                }
                const picked = Number.parseInt(ctx.chosenOption, 10)
                count = Number.isFinite(picked) ? Math.max(0, Math.min(max, picked)) : max
                if (count === 0) {
                    log(state, `${sourceName}：ドローしなかった。`)
                    recordDrawn(state, 0)
                    return
                }
                const { upTo: _u, countCounter: _cc, ...fixed } = action
                action = { ...fixed, count }
            } else {
                count = max
            }
        }
        // F59（BSC24-X02-1）：条件成立後の任意ドロー（破壊不発時のみドロー確認を出す等）
        if (action.optional === true && !action.confirmed && state.interactiveTargets) {
            requestActivationConfirm(
                state,
                drawer,
                `${sourceName}：${action.from === "bottom" ? "デッキの下から" : "デッキから"}${count}枚ドローしますか？`,
                { ...action, confirmed: true },
                self,
                undefined,
                { sourceCardId: ctx.sourceCardId, sourceType: srcType, sourceColors: srcColors },
                "ドローする",
            )
            return
        }
        const handBefore = state.players[drawer].hand.length
        // drawDouble の払い（BS24-094「このネクサスを疲労させることで、ドロー枚数を倍にする」）：
        // 自分のドローの直前に持ち主が払うかを聞き、答えは drawDoublePaid で再入する。side:"both" では聞かない
        let paidInstanceId: string | undefined
        if (action.side !== "both" && action.side !== "opponent" && action.nth === undefined) {
            const dd = drawDoubleCostSource(state, owner, srcType)
            if (dd && count > 0) {
                // "asking" は文字列でもあるので、払い済みの instanceId を読む分岐より先に見る。
                // 順序が逆だと「疲労させて倍にする」と答えても paidInstanceId="asking" になって倍化せず、
                // この分岐が到達不能になる（BS24-094 の対話時の倍化が効かない既存バグ。#869）
                if (action.drawDoublePaid === "asking") {
                    if (ctx.chosenOption === "疲労させて倍にする") {
                        exhaustNexus(state, owner, dd, { kind: "cost", actorPid: owner, sourceType: srcType })
                        log(state, `${getCard(dd.cardId).name}を疲労させ、ドロー枚数を倍にする。`)
                        paidInstanceId = dd.instanceId
                    }
                } else if (typeof action.drawDoublePaid === "string") paidInstanceId = action.drawDoublePaid
                else if (!state.interactiveTargets) {
                    exhaustNexus(state, owner, dd, { kind: "cost", actorPid: owner, sourceType: srcType })
                    log(state, `${getCard(dd.cardId).name}を疲労させ、ドロー枚数を倍にする。`)
                    paidInstanceId = dd.instanceId
                } else if (state.interactiveTargets) {
                    requestChoice(state, owner, `${getCard(dd.cardId).name}を疲労させてドロー枚数を倍にしますか？`, [], false, { ...action, drawDoublePaid: "asking" }, self, "option", ["疲労させて倍にする", "しない"])
                    return
                }
            }
        }
        // F54A-15（BS54-X03・Q8551・Q8554）：このターンの間、条件に合う自分のスピリットの効果ドローを1効果1回だけ+N枚できる権利
        let extraTurnBonus = 0
        if (action.side !== "both" && action.side !== "opponent" && action.nth === undefined && count > 0) {
            const turnBonus = findMatchingTurnDrawBonus(state, drawer, { srcType, self, sourceCardId: ctx.sourceCardId })
            if (turnBonus !== null) {
                const useLabel = `+${turnBonus.amount}枚する`
                if (action.turnDrawBonusDecided === "asking") {
                    if (ctx.chosenOption === useLabel) extraTurnBonus = consumeTurnDrawBonus(state, drawer, turnBonus)
                } else if (action.turnDrawBonusDecided === "use") {
                    extraTurnBonus = consumeTurnDrawBonus(state, drawer, turnBonus)
                } else if (action.turnDrawBonusDecided !== "skip") {
                    if (!turnBonus.optional || !state.interactiveTargets) {
                        extraTurnBonus = consumeTurnDrawBonus(state, drawer, turnBonus)
                    } else {
                        requestChoice(state, owner, `${turnBonus.sourceName}：ドロー枚数を+${turnBonus.amount}枚しますか？`, [], false, { ...action, turnDrawBonusDecided: "asking" }, self, "option", [useLabel, "しない"])
                        return
                    }
                }
            }
        }
        // side:"both"指定時は自分→相手の順で両者が引く（BS03巨猫ブリンクス：お互いドロー）。
        // 封印された魔導書Lv1が働くと片側だけになる（ドローは受ける側の利得なので相手が外れる）
        const burstForbiddenFor: PlayerId | (() => PlayerId | undefined) | undefined =
            ctx.suppressOpponentBurst === true
                ? opp
                : ctx.suppressOpponentBurstAfterCond !== undefined
                  ? () => (ifCondMet(ctx, ctx.suppressOpponentBurstAfterCond!) ? opp : undefined)
                  : undefined
        const extraTypes = state.currentEffectSource?.type === srcType ? state.currentEffectSource?.extraSourceTypes : undefined
        const fromBottom = action.from === "bottom"
        const drawBonusFor = (pid: PlayerId): number =>
            action.nth === undefined && count > 0
                ? drawEffectBonusFor(state, pid, {
                      ...(srcType !== undefined ? { srcType } : {}),
                      srcPid: owner,
                      srcInst: self,
                      ...(ctx.sourceCardId !== undefined ? { srcCardId: ctx.sourceCardId } : {}),
                  })
                : 0
        if (action.side === "both") {
            const pids = bothSidesPids(state, srcType, true)
            for (const pid of uniquePids(owner, opp)) {
                if (!pids.includes(pid)) continue
                draw(state, pid, count * drawDoubleMultiplier(state, pid, srcType !== undefined ? { srcType } : {}) + drawBonusFor(pid), undefined, action.nth, burstForbiddenFor, srcType, extraTypes, fromBottom)
            }
        } else {
            draw(state, drawer, count * drawDoubleMultiplier(state, drawer, { ...(srcType !== undefined ? { srcType } : {}), ...(paidInstanceId !== undefined ? { paidInstanceId } : {}) }) + drawBonusFor(drawer) + extraTurnBonus, undefined, action.nth, burstForbiddenFor, srcType, extraTypes, fromBottom)
        }
        // 「ドローしたカード1枚につき」が読む（自分が引いたカードだけ。相手が引いた分は0）
        recordDrawn(state, drawer === owner ? state.players[owner].hand.length - handBefore : 0)
        return
}

type DiscardAction = Extract<EffectAction, { type: "discard"; from: "hand" | "burst" | "tegamoto" | "handAndTegamoto" }>
type StandardDiscardAction = Exclude<DiscardAction, { side: "either" }>

// Q6425・Q6449・Q6450・Q6452：手札にある個別耐性カード（BS40-X04）は相手の効果で破棄されず、公開して手札に残る
const isHandCardSelfImmune = (state: GameState, owner: PlayerId, targetPid: PlayerId, cardId: string): boolean =>
    owner !== targetPid && handCardSelfImmune(state, targetPid, cardId)

function revealSelfImmuneHandCards(state: GameState, targetPid: PlayerId, sourceName: string, cardIds: string[]): void {
    if (cardIds.length === 0) return
    const names = cardIds.map((id) => getCard(id).name).join("、")
    log(state, `${sourceName}：${state.players[targetPid].name}は相手の効果を受けない手札「${names}」を公開した。`)
}

// from:"handAndTegamoto"＋downTo（BS24-112）：手札と手元を合わせた枚数が downTo になるまで破棄する。
// 選ぶのは破棄される側（Q25282：手札/手元の配分はそのプレイヤーが自由）。手札が効果を受けない状態なら
// 手元からだけ破棄する（Q25283）。1枚破棄するごとに同じアクションで再入し、残り枚数はその都度数え直す
function discardHandAndTegamotoDownTo(ctx: ActionCtx, action: StandardDiscardAction): void {
    const { state, owner, opp, self, srcType, sourceName, chosenOption } = ctx
    const targetPid = action.forcedTargetPid ?? (action.side === "own" ? owner : opp)
    // 対話の再入では owner が選択者（targetPid）に変わるため、元の効果の持ち主を side から復元する
    const effectOwner = action.forcedTargetPid !== undefined ? (action.side === "own" ? targetPid : opponentOf(targetPid)) : owner
    const target = state.players[targetPid]
    const downTo = action.downTo ?? 0
    const handUsable = canDiscardHand(state, targetPid) && !(effectOwner !== targetPid && handImmuneFor(state, targetPid, srcType))
    if (chosenOption !== undefined) {
        const zone: "hand" | "tegamoto" | "tegamotoFaceDown" = chosenOption.startsWith("手札：")
            ? "hand"
            : chosenOption.startsWith("手元(裏)：")
                ? "tegamotoFaceDown"
                : "tegamoto"
        const cardName = chosenOption.slice(zone === "tegamotoFaceDown" ? 6 : 3)
        let cardId: string | undefined
        if (zone === "tegamotoFaceDown") {
            cardId = takeFaceDownTegamotoCard(state, targetPid, effectOwner, targetPid, cardName)
        } else {
            const pool = zone === "hand" ? (handUsable ? target.hand : []) : target.tegamoto
            const idx = pool.findIndex((id) =>
                getCard(id).name === cardName &&
                (zone === "hand"
                    ? !isHandCardSelfImmune(state, effectOwner, targetPid, id)
                    : !tegamotoImmuneFor(state, targetPid, effectOwner, { kind: "card", cardId: id, faceDown: false })),
            )
            if (idx >= 0) cardId = zone === "hand" ? (takeFromHand(state, targetPid, idx) ?? undefined) : pool.splice(idx, 1)[0]
        }
        if (cardId !== undefined) {
            if (zone === "hand") {
                putToTrash(state, targetPid, cardId)
                recordMoved(state, [cardId])
                log(state, `${target.name}は手札「${getCard(cardId).name}」を破棄した。`)
                notifyHandDiscardedByEffect(state, targetPid, [cardId], effectOwner, ctx.srcInstanceId)
                tryFreeSummonOnHandDiscard(state, targetPid, cardId, srcType, effectOwner)
            } else {
                const res = commitTegamotoDiscardOrExclude(state, targetPid, effectOwner, "trash", [{ cardId, faceDown: zone === "tegamotoFaceDown" }], sourceName, { srcColors: ctx.srcColors, srcType })
                recordMoved(state, res.committed)
                if (res.committed.length > 0) {
                    log(state, `${target.name}は${zone === "tegamotoFaceDown" ? "裏向きの手元" : "手元"}「${getCard(cardId).name}」を破棄した。`)
                }
                if (res.offered) {
                    pushSameEffectContinuation(state, [{ kind: "action", actorPid: effectOwner, selfInstanceId: self ? self.instanceId : null, action: { ...action, forcedTargetPid: targetPid } }])
                    return
                }
            }
        }
    }
    const discardableHand = handUsable ? target.hand.filter((id) => !isHandCardSelfImmune(state, effectOwner, targetPid, id)) : []
    const discardableTegamoto = target.tegamoto.filter((id) => !tegamotoImmuneFor(state, targetPid, effectOwner, { kind: "card", cardId: id, faceDown: false }))
    const discardableFaceDown = tegamotoImmuneFor(state, targetPid, effectOwner, { kind: "card", faceDown: true }) ? [] : target.tegamotoFaceDown
    const tegamotoCount = tegamotoImmuneFor(state, targetPid, effectOwner, { kind: "count" }) ? 0 : target.tegamoto.length + target.tegamotoFaceDown.length
    const total = (handUsable ? target.hand.length : 0) + tegamotoCount
    const remaining = total - downTo
    if (remaining <= 0) {
        if (chosenOption === undefined) {
            recordMoved(state, [])
            log(state, `${sourceName}：${target.name}の手札/手元の合計が${downTo}枚以下のため発動しなかった。`)
        }
        return
    }
    const options = [
        ...discardableHand.map((id) => `手札：${getCard(id).name}`),
        ...discardableTegamoto.map((id) => `手元：${getCard(id).name}`),
        ...discardableFaceDown.map((id) => `手元(裏)：${getCard(id).name}`),
    ]
    if (options.length === 0) {
        if (handUsable) {
            revealSelfImmuneHandCards(state, targetPid, sourceName, target.hand.filter((id) => isHandCardSelfImmune(state, effectOwner, targetPid, id)))
        }
        recordMoved(state, [])
        log(state, `${sourceName}：${target.name}が破棄できるカードがなかった。`)
        return
    }
    if (state.interactiveTargets) {
        requestChoice(
            state,
            targetPid,
            `${sourceName}：手札/手元を合計${downTo}枚になるように破棄するカードを選んでください（あと${remaining}枚）`,
            [],
            false,
            { ...action, forcedTargetPid: targetPid },
            self,
            "option",
            options,
            undefined,
            undefined,
            {
                optionCards: [
                    ...discardableHand.map((cardId) => ({ cardId, zone: "hand" as const })),
                    ...discardableTegamoto.map((cardId) => ({ cardId, zone: "tegamoto" as const })),
                    ...discardableFaceDown.map((cardId) => ({ cardId, zone: "tegamotoFaceDown" as const })),
                ],
            },
        )
        return
    }
    // 非対話の自動選択は手札の末尾から、尽きたら表向き手元・裏向き手元の末尾から（決定的簡略化）
    let left = remaining
    while (left > 0) {
        const handIdx = handUsable ? (() => {
            for (let j = target.hand.length - 1; j >= 0; j--) {
                if (!isHandCardSelfImmune(state, effectOwner, targetPid, target.hand[j]!)) return j
            }
            return -1
        })() : -1
        const tegamotoIdx = (() => {
            for (let j = target.tegamoto.length - 1; j >= 0; j--) {
                if (!tegamotoImmuneFor(state, targetPid, effectOwner, { kind: "card", cardId: target.tegamoto[j]!, faceDown: false })) return j
            }
            return -1
        })()
        const fromHand = handIdx >= 0
        const cardId = fromHand
            ? (takeFromHand(state, targetPid, handIdx) ?? undefined)
            : tegamotoIdx >= 0
                ? target.tegamoto.splice(tegamotoIdx, 1)[0]
                : takeFaceDownTegamotoCard(state, targetPid, effectOwner, targetPid)
        if (cardId === undefined) {
            if (handUsable) {
                revealSelfImmuneHandCards(state, targetPid, sourceName, target.hand.filter((id) => isHandCardSelfImmune(state, effectOwner, targetPid, id)))
            }
            break
        }
        if (fromHand) {
            putToTrash(state, targetPid, cardId)
            recordMoved(state, [cardId])
            log(state, `${target.name}は手札「${getCard(cardId).name}」を破棄した。`)
            notifyHandDiscardedByEffect(state, targetPid, [cardId], effectOwner, ctx.srcInstanceId)
            tryFreeSummonOnHandDiscard(state, targetPid, cardId, srcType, effectOwner)
        } else {
            const res = commitTegamotoDiscardOrExclude(state, targetPid, effectOwner, "trash", [{ cardId, faceDown: tegamotoIdx < 0 }], sourceName, { srcColors: ctx.srcColors, srcType })
            recordMoved(state, res.committed)
            if (res.committed.length > 0) {
                log(state, `${target.name}は${tegamotoIdx >= 0 ? "手元" : "裏向きの手元"}「${getCard(cardId).name}」を破棄した。`)
            }
        }
        left--
    }
}

// F49-23（BS49-064-1 Q7828〜Q7830）：from:"handAndTegamoto"＋count:"all"。
// 対象になった手札/手元をすべて破棄する。手札全体耐性があれば手札は対象外（手元のみ対象）、
// 個別耐性や置換効果（F49-19）で対象の一部が残れば他は破棄しつつ lastAllTargetedDiscarded は false
// kept は残すカードの番号
export function discardHandAndTegamotoAll(ctx: ActionCtx, targetPid: PlayerId, kept: { hand: number[]; tegamoto: number[]; tegamotoFaceDown: number[] } = { hand: [], tegamoto: [], tegamotoFaceDown: [] }): void {
    const { state, owner, srcType, sourceName } = ctx
    const target = state.players[targetPid]
    const handTargeted = canDiscardHand(state, targetPid) && !(owner !== targetPid && handImmuneFor(state, targetPid, srcType))
    let targetedCount = handTargeted ? target.hand.length : 0
    const discardedHandIds: string[] = []
    if (handTargeted && target.hand.length > 0) {
        const keptHand: string[] = []
        const immuneHand: string[] = []
        for (const [i, id] of target.hand.entries()) {
            if (kept.hand.includes(i)) {
                keptHand.push(id)
                targetedCount--
            } else if (isHandCardSelfImmune(state, owner, targetPid, id)) {
                immuneHand.push(id)
                keptHand.push(id)
            } else {
                discardedHandIds.push(id)
            }
        }
        revealSelfImmuneHandCards(state, targetPid, sourceName, immuneHand)
        if (discardedHandIds.length > 0) {
            putToTrash(state, targetPid, discardedHandIds)
            const discardIndices = target.hand.map((_, i) => i).filter((i) => !handCardSelfImmune(state, targetPid, target.hand[i]!))
            takeManyFromHand(state, targetPid, discardIndices)
            log(state, target.hand.length === 0 ? `${target.name}は手札${discardedHandIds.length}枚をすべて破棄した。` : `${target.name}は手札${discardedHandIds.length}枚を破棄した。`)
            notifyHandDiscardedByEffect(state, targetPid, discardedHandIds, owner, ctx.srcInstanceId)
            for (const id of discardedHandIds) tryFreeSummonOnHandDiscard(state, targetPid, id, srcType, owner)
        }
    }
    const tegamotoEntries: TegamotoLeaveEntry[] = []
    if (!tegamotoAllImmuneFor(state, targetPid, owner)) {
        targetedCount += target.tegamoto.length
        const keptTegamoto: string[] = []
        for (const [i, id] of target.tegamoto.entries()) {
            if (kept.tegamoto.includes(i)) {
                keptTegamoto.push(id)
                targetedCount--
            } else if (tegamotoImmuneFor(state, targetPid, owner, { kind: "card", cardId: id, faceDown: false })) {
                keptTegamoto.push(id)
            } else {
                tegamotoEntries.push({ cardId: id, faceDown: false })
            }
        }
        target.tegamoto = keptTegamoto
        if (!tegamotoImmuneFor(state, targetPid, owner, { kind: "card", faceDown: true })) {
            const keptFaceDown: string[] = []
            for (const [i, id] of target.tegamotoFaceDown.entries()) {
                if (kept.tegamotoFaceDown.includes(i)) keptFaceDown.push(id)
                else {
                    targetedCount++
                    tegamotoEntries.push({ cardId: id, faceDown: true })
                }
            }
            target.tegamotoFaceDown = keptFaceDown
        }
    }
    const tegamotoRes = commitTegamotoDiscardOrExclude(state, targetPid, owner, "trash", tegamotoEntries, sourceName, { srcColors: ctx.srcColors, srcType })
    if (tegamotoRes.committed.length > 0) {
        log(state, `${sourceName}：${target.name}の手元「${tegamotoRes.committed.map((id) => getCard(id).name).join("、")}」を破棄した。`)
    }
    const allDiscarded = [...discardedHandIds, ...tegamotoRes.committed]
    recordMoved(state, allDiscarded)
    recordAllTargetedDiscarded(state, targetedCount > 0 && allDiscarded.length === targetedCount)
    if (allDiscarded.length === 0 && tegamotoRes.returnedToHand.length === 0) {
        log(state, `${sourceName}：${target.name}の手札/手元に破棄できるカードがなかった。`)
    }
}

// side:"both" は自分→相手の順に各自が自分で選ぶ。自分側が選択待ちに入ったら相手側は再開スタックへ回す
// （外側から積むので、自分の残り枚数のフレームより後に実行される）
function discardBothHands(ctx: ActionCtx, action: StandardDiscardAction): void {
    const { state, owner, opp, self, srcType } = ctx
    const pids = bothSidesPids(state, srcType)
    for (const pid of uniquePids(owner, opp)) {
        if (!pids.includes(pid)) continue
        if (pid !== owner && handImmuneFor(state, pid, srcType)) {
            log(state, `${ctx.sourceName}の手札破棄：${state.players[pid].name}の手札は効果を受けなかった。`)
            continue
        }
        if (action.downToOrLess === undefined && (action.count === "all" ? state.players[pid].hand.length === 0 : (action.count ?? 1) <= 0)) continue
        const side: "own" | "opponent" = pid === owner ? "own" : "opponent"
        const one: EffectAction =
            action.downToOrLess !== undefined
                ? { type: "discard", from: "hand", side, downToOrLess: action.downToOrLess }
                : { type: "discard", from: "hand", side, count: action.count ?? 1 }
        if (state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, action: one, actorPid: owner }])
            return
        }
        resolveAction(state, owner, self, one)
    }
}

// セット中のバーストを破棄できるか（破棄されない形をまとめて見る）。復活コスト（BSC30-012）の支払い可否でも使う
export function canDiscardBurstOf(state: GameState, pid: PlayerId, discarderPid: PlayerId): boolean {
    const cardId = state.players[pid].burst
    if (cardId === null) return false
    if (burstCardIgnoresEffects(state, pid, cardId, discarderPid)) return false
    if (discarderPid !== pid && isBurstSetDiscardImmune(state, pid, cardId)) return false
    if (ownBurstDiscardBlocked(state, pid)) return false
    return true
}

export function discardBurstOf(state: GameState, pid: PlayerId, sourceName: string, discarderPid: PlayerId, toHand?: { pierce?: Pierce }, sourceInst?: CardInstance | null): void {
    const player = state.players[pid]
    const cardId = player.burst
    if (cardId === null) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}はバーストをセットしていなかった。`)
        return
    }
    // dest:"hand"（F3。BSC15-007-1「相手のバースト1つを手札に戻す」）：破棄ではなく手札へ戻す。
    // 内容は公開される（ログに名前を出す）。破棄の誘発（ownBurstDiscardedByOpponent 等）は出さない。
    // 相手の効果を受けないバーストは戻せない（Q11483）
    if (toHand !== undefined) {
        if (setBurstLeaveBlocked(state, pid, "hand")) {
            recordMoved(state, [])
            log(state, `${sourceName}：${player.name}のバーストは手札に戻らなかった。`)
            return
        }
        if (!pierces(toHand.pierce, null) && burstCardIgnoresEffects(state, pid, cardId, discarderPid)) {
            recordMoved(state, [])
            log(state, `${sourceName}：${player.name}のバースト「${getCard(cardId).name}」は効果を受けないため、表にして確認させた後、再び裏向きでセットした。`)
            return
        }
        if (handGainDenial(state, { pid, from: "other", cause: "effect" })) {
            recordMoved(state, [])
            log(state, `${sourceName}：${player.name}は手札を増やせないため、バーストはセットしたままになった。`)
            return
        }
        vacateBurst(player)
        recordMoved(state, [cardId])
        addToHand(state, pid, [cardId], { gate: "checked", beforeNotify: () => log(state, `${sourceName}：${player.name}のバースト「${getCard(cardId).name}」を手札に戻した。`) })
        return
    }
    // BS43-071・BS44-012：セットしているこのカードは効果を受けない（Q7010・Q7013・Q7168：表にして確認させた後、再び裏向きでセットする）
    if (burstCardIgnoresEffects(state, pid, cardId, discarderPid)) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}のバースト「${getCard(cardId).name}」は効果を受けないため、表にして確認させた後、再び裏向きでセットした。`)
        return
    }
    // BS39-RV006《封印中》：セットしているこのカードは相手によって破棄されない（Q6321：表にして効果を発揮し、裏向きのセットに戻す＝名前をログに出してセットのまま）
    if (discarderPid !== pid && isBurstSetDiscardImmune(state, pid, cardId)) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}のバースト「${getCard(cardId).name}」は相手によって破棄されないため、表にして効果を発揮し、再び裏向きでセットした。`)
        return
    }
    // F28（CP14-X22-3）：発生源の持ち主のバーストは破棄されない（自分の効果でも相手の効果でも）
    if (ownBurstDiscardBlocked(state, pid)) {
        recordMoved(state, [])
        log(state, `${sourceName}：${player.name}のバーストは破棄されなかった。`)
        return
    }
    vacateBurst(player)
    putToTrash(state, pid, cardId)
    recordMoved(state, [cardId])
    log(state, `${sourceName}：${player.name}のバーストを破棄した。`)
    // 「セットしている自分のバーストが相手によって破棄されたとき」（BS28）。自分の効果・自分のコストでの破棄では出ない。
    // バーストの発動・オープン・召喚でエリアを空にする場合は破棄ではないので、ここ（discard アクション）からだけ出す
    if (discarderPid === pid) {
        tryBurstReturnOnSelfDiscard(state, pid, cardId)
        return
    }
    if (sourceInst !== null && sourceInst !== undefined) (sourceInst.burstsDiscardedBySelf ??= []).push(cardId)
    // 破棄されたカード自身は場にいないので、仮想発生源を発生源として渡す（043-1 の selfOnly が働くため。grant.ts の pushVirtualSource と同じ形）
    const virtualInst = createInstance(cardId, state.turn, 0)
    virtualInst.instanceId = `virtual-${virtualInst.instanceId}`
    fireFieldEventTriggers(state, pid, "ownBurstDiscardedByOpponent", { pid, inst: virtualInst }, undefined, undefined, undefined, { discardedCardIds: [cardId], byOpponentEffect: true }, [virtualInst])
    // カード自身の経路（072・074・081）：宣言は破棄の時点で取る（Q473）。040 の経路の誘発は効果の出口で解決される
    fireDiscardedBurstCheck(state, pid, cardId)
}

function tegamotoDiscardable(state: GameState, pid: PlayerId, cardId: string, effectOwnerPid: PlayerId, pick?: CardPick): boolean {
    return !tegamotoImmuneFor(state, pid, effectOwnerPid, { kind: "card", cardId, faceDown: false }) && (pick === undefined || matchesPick(cardId, pick, undefined, undefined, state, pid))
}

function discardTegamotoOf(state: GameState, pid: PlayerId, sourceName: string, effectOwnerPid: PlayerId, pick?: CardPick, faceUpOnly?: true, faceDownOnly?: true): void {
    const target = state.players[pid]
    const kept: string[] = []
    const ids: string[] = []
    for (const id of target.tegamoto) {
        if (faceDownOnly === true || !tegamotoDiscardable(state, pid, id, effectOwnerPid, pick)) kept.push(id)
        else ids.push(id)
    }
    const faceDownIds: string[] = []
    const keptFaceDown: string[] = []
    if (pick === undefined && !faceUpOnly && !tegamotoImmuneFor(state, pid, effectOwnerPid, { kind: "card", faceDown: true })) {
        faceDownIds.push(...target.tegamotoFaceDown)
    } else {
        keptFaceDown.push(...target.tegamotoFaceDown)
    }
    const entries: TegamotoLeaveEntry[] = [
        ...ids.map((cardId) => ({ cardId, faceDown: false })),
        ...faceDownIds.map((cardId) => ({ cardId, faceDown: true })),
    ]
    if (entries.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：${target.name}の手元に破棄できるカードがなかった。`)
        return
    }
    target.tegamoto = kept
    target.tegamotoFaceDown = keptFaceDown
    const res = commitTegamotoDiscardOrExclude(state, pid, effectOwnerPid, "trash", entries, sourceName)
    recordMoved(state, res.committed)
    if (res.committed.length > 0) {
        log(state, `${sourceName}：${target.name}の手元「${res.committed.map((id) => getCard(id).name).join("、")}」を破棄した。`)
    }
}

// 個数指定の手元破棄（BS24-012・BS48-046）。手元は公開情報なので、破棄するカードは効果の持ち主が選ぶ（Q4646）。
// 相手の裏向きは中身を隠して「裏向きのカード」（ランダム破棄・Q657）、自分の裏向きは中身を見て1枚ずつ選べる
function discardTegamotoCount(ctx: ActionCtx, action: Extract<DiscardAction, { downToOrLess?: never }>, pid: PlayerId): void {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const target = state.players[pid]
    if (action.count === "all") {
        discardTegamotoOf(state, pid, sourceName, owner, action.pick, action.faceUpOnly, action.faceDownOnly)
        return
    }
    const faceDownAllowed = action.pick === undefined && !action.faceUpOnly
    // 選択の再入：直前に選ばれた1枚（targetInstanceId または option の chosenOption）をトラッシュへ移して残り枚数を数える
    let pickedCardId: string | undefined
    let pickedWasFaceDown = false
    if (ctx.targetInstanceId !== undefined) {
        const i = target.tegamoto.findIndex((id) => id === ctx.targetInstanceId && tegamotoDiscardable(state, pid, id, owner, action.pick))
        if (i >= 0) [pickedCardId] = target.tegamoto.splice(i, 1)
    } else if (chosenOption !== undefined) {
        if (chosenOption === "裏向きのカード") {
            if (faceDownAllowed) {
                pickedCardId = takeFaceDownTegamotoCard(state, pid, owner, owner)
                pickedWasFaceDown = pickedCardId !== undefined
            }
        } else if (chosenOption.startsWith("手元(裏)：")) {
            if (faceDownAllowed && pid === owner) {
                pickedCardId = takeFaceDownTegamotoCard(state, pid, owner, owner, chosenOption.slice(6))
                pickedWasFaceDown = pickedCardId !== undefined
            }
        } else {
            const i = target.tegamoto.findIndex((id) => getCard(id).name === chosenOption && tegamotoDiscardable(state, pid, id, owner, action.pick))
            if (i >= 0) [pickedCardId] = target.tegamoto.splice(i, 1)
        }
    }
    if (pickedCardId !== undefined) {
        const res = commitTegamotoDiscardOrExclude(state, pid, owner, "trash", [{ cardId: pickedCardId, faceDown: pickedWasFaceDown }], sourceName, { srcColors: ctx.srcColors, srcType: ctx.srcType })
        recordMoved(state, res.committed)
        if (res.committed.length > 0) {
            log(state, `${sourceName}：${target.name}の${pickedWasFaceDown ? "裏向きの手元" : "手元"}「${getCard(pickedCardId).name}」を破棄した。`)
        }
        if (res.offered && (action.count ?? 1) > 0) {
            pushSameEffectContinuation(state, [{ kind: "action", actorPid: owner, selfInstanceId: self ? self.instanceId : null, action }])
            return
        }
    }
    const count = action.count ?? 1
    const eligibleIndices = target.tegamoto
        .map((id, i) => ({ id, i }))
        .filter(({ id }) => action.faceDownOnly !== true && tegamotoDiscardable(state, pid, id, owner, action.pick))
    const faceDownEligibleCount =
        faceDownAllowed && !tegamotoImmuneFor(state, pid, owner, { kind: "card", faceDown: true })
            ? target.tegamotoFaceDown.length
            : 0
    if (count <= 0 || eligibleIndices.length + faceDownEligibleCount === 0) {
        if (ctx.targetInstanceId === undefined && chosenOption === undefined) {
            recordMoved(state, [])
            log(state, `${sourceName}：${target.name}の手元に破棄できるカードがなかった。`)
        }
        return
    }
    if (eligibleIndices.length + faceDownEligibleCount <= count) {
        discardTegamotoOf(state, pid, sourceName, owner, action.pick, action.faceUpOnly, action.faceDownOnly)
        return
    }
    // 相手の裏向きだけなら、相手からは中身が見えず区別しない（Q657）のでランダムに count 枚破棄する（自分なら中身を見て選ぶ）
    if (eligibleIndices.length === 0 && faceDownEligibleCount > 0 && pid !== owner) {
        const ids: string[] = []
        for (let k = 0; k < count; k++) {
            const picked = takeFaceDownTegamotoCard(state, pid, owner, owner)
            if (picked === undefined) break
            ids.push(picked)
        }
        const res = commitTegamotoDiscardOrExclude(state, pid, owner, "trash", ids.map((cardId) => ({ cardId, faceDown: true })), sourceName, { srcColors: ctx.srcColors, srcType: ctx.srcType })
        recordMoved(state, res.committed)
        if (res.committed.length > 0) {
            log(state, `${sourceName}：${target.name}の裏向きの手元「${res.committed.map((id) => getCard(id).name).join("、")}」を破棄した。`)
        }
        return
    }
    if (state.interactiveTargets) {
        if (faceDownEligibleCount > 0) {
            const options =
                pid === owner
                    ? [...eligibleIndices.map((e) => getCard(e.id).name), ...target.tegamotoFaceDown.map((id) => `手元(裏)：${getCard(id).name}`)]
                    : [...eligibleIndices.map((e) => getCard(e.id).name), "裏向きのカード"]
            const optionCards =
                pid === owner
                    ? [
                          ...eligibleIndices.map((e) => ({ cardId: e.id, zone: "tegamoto" as const })),
                          ...target.tegamotoFaceDown.map((cardId) => ({ cardId, zone: "tegamotoFaceDown" as const })),
                      ]
                    : [...eligibleIndices.map((e) => ({ cardId: e.id, zone: "tegamoto" as const })), null]
            requestChoice(
                state,
                owner,
                `${sourceName}：破棄する手元のカードを選んでください（あと${count}枚）`,
                [],
                false,
                { ...action, count: count - 1 },
                self,
                "option",
                options,
                undefined,
                undefined,
                { optionCards },
            )
            return
        }
        requestChoice(
            state,
            owner,
            `${sourceName}：破棄する手元のカードを選んでください（あと${count}枚）`,
            eligibleIndices.map((e) => e.id),
            false,
            { ...action, count: count - 1 },
            self,
        )
        return
    }
    // 非対話の自動選択は表向きコスト最大から、不足分は裏向きから（相手ならランダム、自分なら末尾）
    const indices = eligibleIndices.map((e) => e.i).sort((a, b) => getCard(target.tegamoto[b]!).cost - getCard(target.tegamoto[a]!).cost).slice(0, count)
    const entries: TegamotoLeaveEntry[] = indices.map((i) => ({ cardId: target.tegamoto[i]!, faceDown: false }))
    for (const i of indices.sort((a, b) => b - a)) target.tegamoto.splice(i, 1)
    const faceDownNeed = Math.min(count - entries.length, faceDownEligibleCount)
    for (let k = 0; k < faceDownNeed; k++) {
        const picked = takeFaceDownTegamotoCard(state, pid, owner, owner)
        if (picked === undefined) break
        entries.push({ cardId: picked, faceDown: true })
    }
    const res = commitTegamotoDiscardOrExclude(state, pid, owner, "trash", entries, sourceName, { srcColors: ctx.srcColors, srcType: ctx.srcType })
    recordMoved(state, res.committed)
    if (res.committed.length > 0) {
        log(state, `${sourceName}：${target.name}の手元「${res.committed.map((id) => getCard(id).name).join("、")}」を破棄した。`)
    }
}

// 自分か相手の手元から1枚を選んで破棄する（BS42-035-2）。選ぶのは常に効果の持ち主（相手の裏向きは隠してランダム、自分の裏向きは中身を見て選べる）
function discardTegamotoEither(ctx: ActionCtx, action: Extract<DiscardAction, { side: "either" }>): void {
    const { state, owner, opp, self, sourceName, chosenOption } = ctx
    if (chosenOption !== undefined) {
        const ownFaceDown = chosenOption.startsWith("自分(裏)：")
        const targetPid: PlayerId = ownFaceDown || chosenOption.startsWith("自分：") ? owner : opp
        const cardName = chosenOption.slice(ownFaceDown ? 6 : 3)
        const target = state.players[targetPid]
        let cardId: string | undefined
        const wasFaceDown = ownFaceDown || cardName === "裏向きのカード"
        if (wasFaceDown) {
            cardId = takeFaceDownTegamotoCard(state, targetPid, owner, owner, ownFaceDown ? cardName : undefined)
        } else {
            const idx = target.tegamoto.findIndex((id) => getCard(id).name === cardName && !tegamotoImmuneFor(state, targetPid, owner, { kind: "card", cardId: id, faceDown: false }))
            if (idx >= 0) [cardId] = target.tegamoto.splice(idx, 1)
        }
        if (cardId !== undefined) {
            const res = commitTegamotoDiscardOrExclude(state, targetPid, owner, "trash", [{ cardId, faceDown: wasFaceDown }], sourceName, { srcColors: ctx.srcColors, srcType: ctx.srcType })
            recordMoved(state, res.committed)
            if (res.committed.length > 0) {
                log(state, `${sourceName}：${target.name}の${wasFaceDown ? "裏向きの手元" : "手元"}「${getCard(cardId).name}」を破棄した。`)
            }
            return
        }
        recordMoved(state, [])
        return
    }
    type EitherEntry =
        | { pid: PlayerId; faceDown: false; id: string; idx: number; label: string; optionCard: { cardId: string; zone: "tegamoto"; note: string } }
        | { pid: PlayerId; faceDown: true; chosenName?: string; label: string; optionCard: { cardId: string; zone: "tegamotoFaceDown"; note: string } | null }
    const oppCards: EitherEntry[] = state.players[opp].tegamoto
        .map((id, idx) => ({ pid: opp, faceDown: false as const, id, idx, label: `相手：${getCard(id).name}`, optionCard: { cardId: id, zone: "tegamoto" as const, note: "相手の手元" } }))
        .filter((e) => !tegamotoImmuneFor(state, opp, owner, { kind: "card", cardId: e.id, faceDown: false }))
    if (!tegamotoImmuneFor(state, opp, owner, { kind: "card", faceDown: true }) && state.players[opp].tegamotoFaceDown.length > 0) {
        oppCards.push({ pid: opp, faceDown: true, label: "相手：裏向きのカード", optionCard: null })
    }
    const ownCards: EitherEntry[] = state.players[owner].tegamoto
        .map((id, idx) => ({ pid: owner, faceDown: false as const, id, idx, label: `自分：${getCard(id).name}`, optionCard: { cardId: id, zone: "tegamoto" as const, note: "自分の手元" } }))
        .filter((e) => !tegamotoImmuneFor(state, owner, owner, { kind: "card", cardId: e.id, faceDown: false }))
    for (const id of state.players[owner].tegamotoFaceDown) {
        ownCards.push({
            pid: owner,
            faceDown: true,
            chosenName: getCard(id).name,
            label: `自分(裏)：${getCard(id).name}`,
            optionCard: { cardId: id, zone: "tegamotoFaceDown", note: "自分の手元" },
        })
    }
    const all = [...oppCards, ...ownCards]
    if (all.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：自分・相手ともに手元にカードがなかった。`)
        return
    }
    if (state.interactiveTargets && all.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：破棄する手元のカードを選んでください`,
            [],
            false,
            action,
            self,
            "option",
            all.map((e) => e.label),
            undefined,
            undefined,
            { optionCards: all.map((e) => e.optionCard) },
        )
        return
    }
    // 非対話（または候補1種）：相手の手元を優先し、同じ側の中では表向きコスト最大→裏向き（相手ならランダム、自分なら末尾）
    const pickBest = (list: EitherEntry[]): EitherEntry | undefined => {
        const faceUp = list.filter((e): e is Extract<EitherEntry, { faceDown: false }> => !e.faceDown).sort((a, b) => getCard(b.id).cost - getCard(a.id).cost)
        return faceUp[0] ?? list[0]
    }
    const picked = pickBest(oppCards) ?? pickBest(ownCards)!
    const target = state.players[picked.pid]
    const cardId = picked.faceDown
        ? takeFaceDownTegamotoCard(state, picked.pid, owner, owner)
        : target.tegamoto.splice(picked.idx, 1)[0]
    if (cardId === undefined) {
        recordMoved(state, [])
        return
    }
    const res = commitTegamotoDiscardOrExclude(state, picked.pid, owner, "trash", [{ cardId, faceDown: picked.faceDown }], sourceName, { srcColors: ctx.srcColors, srcType: ctx.srcType })
    recordMoved(state, res.committed)
    if (res.committed.length > 0) {
        log(state, `${sourceName}：${target.name}の${picked.faceDown ? "裏向きの手元" : "手元"}「${getCard(cardId).name}」を破棄した。`)
    }
}

const discardHandler: ActionHandler<"discard"> = (ctx, action) => {
    if (action.from === "deck") return discardFromDeck(ctx, action)
    if (action.from === "tegamoto" && action.side === "either") {
        discardTegamotoEither(ctx, action)
        return
    }
    const { state, owner, opp, self, srcType, srcColors, sourceName } = ctx
    // countCounter は枚数に直してから入り直す（side:"both" の各自にも同じ枚数）
    if (action.countCounter !== undefined) {
        const n = countedAmount(state, owner, opp, self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType)
        if (n <= 0) {
            log(state, `${sourceName}：カウントが0のため発動しなかった。`)
            return
        }
        const { countCounter: _cc, ...rest } = action
        ctx.resolve({ ...rest, count: n })
        return
    }
    if (action.from === "handAndTegamoto") {
        if (action.count === "all") discardHandAndTegamotoAll(ctx, action.forcedTargetPid ?? (action.side === "own" ? ctx.owner : ctx.opp))
        else discardHandAndTegamotoDownTo(ctx, action)
        return
    }
    if (action.from === "hand") {
        if (action.side === "both" && action.forcedTargetPid === undefined) discardBothHands(ctx, action)
        else discardHand(ctx, action)
        return
    }
    const sides = action.side === "both" ? bothSidesPids(state, srcType) : [action.side === "own" ? owner : opp]
    for (const pid of uniquePids(owner, opp)) {
        if (!sides.includes(pid)) continue
        if (action.from === "burst") discardBurstOf(state, pid, sourceName, owner, action.dest === "hand" ? { ...(action.pierce !== undefined ? { pierce: action.pierce } : {}) } : undefined, ctx.self)
        else if (action.count === "all") discardTegamotoOf(state, pid, sourceName, owner, action.pick, action.faceUpOnly, action.faceDownOnly)
        else discardTegamotoCount(ctx, action, pid)
    }
}

// F23（BS35-059-2・084-2・X06-2。Q5821・Q5836）：手札が downToOrLess 枚以下（0〜downToOrLess 枚を残す形）
// になるように、破棄される本人が1枚ずつ選んで破棄する。downToOrLess を超えている間はキャンセル不可、
// 以下になってからはキャンセル可で追加破棄を続けられる。非対話では最低必要枚数だけ末尾から破棄する
function discardHandDownToOrLess(
    ctx: ActionCtx,
    action: Extract<DiscardAction, { downToOrLess: number }>,
): void {
    const { state, owner, opp, self, sourceName, srcColors, srcType, chosenCardIndex } = ctx
    const targetPid = action.forcedTargetPid ?? (action.side === "own" ? owner : opp)
    const effectOwnerPid = action.side === "own" ? targetPid : opponentOf(targetPid)
    const target = state.players[targetPid]
    const limit = action.downToOrLess
    if (!canDiscardHand(state, targetPid)) {
        log(state, `${state.players[targetPid].name}は、効果によりメインステップに手札を破棄できない。`)
        return
    }
    if (owner !== targetPid && handImmuneFor(state, targetPid, srcType)) {
        log(state, `${sourceName}の手札破棄：${target.name}の手札は効果を受けなかった。`)
        return
    }
    if (chosenCardIndex !== undefined) {
        const cardId = target.hand[chosenCardIndex]
        if (cardId === undefined) {
            log(state, `${sourceName}の手札破棄：対象がいなかった。`)
            return
        }
        takeFromHand(state, targetPid, chosenCardIndex)
        putToTrash(state, targetPid, cardId)
        recordMoved(state, [cardId])
        log(state, `${target.name}は手札「${getCard(cardId).name}」を破棄した。`)
        notifyHandDiscardedByEffect(state, targetPid, [cardId], effectOwnerPid, ctx.srcInstanceId)
        tryFreeSummonOnHandDiscard(state, targetPid, cardId, srcType, owner)
        if (target.hand.length > 0) {
            const next: Extract<DiscardAction, { downToOrLess: number }> = {
                type: "discard",
                from: "hand",
                side: action.side,
                downToOrLess: limit,
                forcedTargetPid: targetPid,
                handDiscardModApplied: true,
            }
            if (state.pendingChoice) {
                pushSameEffectContinuation(state, [{
                    kind: "action",
                    selfInstanceId: self ? self.instanceId : null,
                    action: next,
                    actorPid: owner,
                    ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                }])
            } else {
                ctx.resolve(next)
            }
        }
        return
    }
    if (target.hand.length === 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：${target.name}の手札がなかった。`)
        return
    }
    const eligibleIndices = target.hand.map((_, i) => i).filter((i) => !isHandCardSelfImmune(state, owner, targetPid, target.hand[i]!))
    if (eligibleIndices.length === 0) {
        revealSelfImmuneHandCards(state, targetPid, sourceName, target.hand.filter((id) => isHandCardSelfImmune(state, owner, targetPid, id)))
        recordMoved(state, [])
        return
    }
    if (state.interactiveTargets) {
        const mustDiscard = target.hand.length > limit
        const prompt = mustDiscard
            ? `${sourceName}：手札が${limit}枚以下になるように破棄するカードを選んでください（あと最低${target.hand.length - limit}枚）`
            : `${sourceName}：さらに手札を破棄しますか？（0〜${limit}枚を残せます）`
        requestCardChoice(
            state,
            owner,
            prompt,
            "hand",
            eligibleIndices,
            !mustDiscard,
            {
                type: "discard",
                from: "hand",
                side: action.side,
                downToOrLess: limit,
                forcedTargetPid: targetPid,
                handDiscardModApplied: true,
            },
            self,
            true,
            false,
            targetPid,
        )
        return
    }
    const mustCount = target.hand.length - limit
    if (mustCount <= 0) {
        recordMoved(state, [])
        log(state, `${sourceName}：${target.name}の手札は${limit}枚以下のため破棄しなかった。`)
        return
    }
    const discarded: string[] = []
    const discardedIds: string[] = []
    for (let i = 0; i < mustCount; i++) {
        const idx = (() => {
            for (let j = target.hand.length - 1; j >= 0; j--) {
                if (!isHandCardSelfImmune(state, owner, targetPid, target.hand[j]!)) return j
            }
            return -1
        })()
        if (idx === -1) break
        const cardId = takeFromHand(state, targetPid, idx) ?? undefined
        if (cardId === undefined) break
        putToTrash(state, targetPid, cardId)
        discardedIds.push(cardId)
        discarded.push(getCard(cardId).name)
        tryFreeSummonOnHandDiscard(state, targetPid, cardId, srcType, owner)
    }
    if (target.hand.length > limit) {
        revealSelfImmuneHandCards(state, targetPid, sourceName, target.hand.filter((id) => isHandCardSelfImmune(state, owner, targetPid, id)))
    }
    recordMoved(state, discardedIds)
    if (discarded.length > 0) {
        log(state, `${target.name}は手札「${discarded.join("、")}」を破棄した。`)
        notifyHandDiscardedByEffect(state, targetPid, discardedIds, effectOwnerPid, ctx.srcInstanceId)
    }
}

function discardHand(ctx: ActionCtx, action: StandardDiscardAction): void {
    if (action.weighted !== undefined) {
        resolveWeightedHandDiscard(ctx, action)
        return
    }
    if (action.downToOrLess !== undefined) {
        discardHandDownToOrLess(ctx, action)
        return
    }
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId, chosenCardIndex } = ctx
    const targetPid = action.forcedTargetPid ?? (action.side === "own" ? owner : opp)
    const effectOwnerPid = action.side === "own" ? targetPid : opponentOf(targetPid)
    const target = state.players[targetPid]
    if (action.downTo !== undefined) {
        const n = target.hand.length - action.downTo
        if (n <= 0) {
            log(state, `${sourceName}：${target.name}の手札は${action.downTo}枚以下のため発動しなかった。`)
            recordMoved(state, [])
        }
        // downTo は ownHandDiscardMod で減らさない（印をつけて入り直す）
        else { const { downTo: _, ...rest } = action; ctx.resolve({ ...rest, count: n, handDiscardModApplied: true }) }
        return
    }
    // countAttackerSymbols：countを無視し、targetInstanceIdが指すスピリット（fieldEvent ownLifeDamaged が渡すアタッカー）の
    // シンボル数を枚数にして入り直す
    if (action.countAttackerSymbols) {
        const attacker = targetInstanceId ? findSpiritAny(state, targetInstanceId) : null
        const { countAttackerSymbols: _cas, ...rest } = action
        ctx.resolve({ ...rest, count: attacker ? instanceSymbolCount(attacker.inst) : 0 })
        return
    }
    // forcedTargetPid＝選択式の再突入。選択者は破棄される本人で、再突入時の owner は pending.pid になり元の効果所有者を指さないため、
    // 対象プレイヤーは最初に action へ固定して持ち回る
    // BS11-065 満天の牧草地：『お互いのメインステップ』手札を破棄できない
    if (!canDiscardHand(state, targetPid)) {
        log(state, `${state.players[targetPid].name}は、効果によりメインステップに手札を破棄できない。`)
        return
    }
        // revealAllHandIfNone（BS12-072海賊王の秘宝島Lv2）：破棄できないときのフォールバック。
        // その場で見せて終わり＝ゲーム状態は変えずログにだけ出す（§1 #15。2026-09-07ユーザー確認）
        const revealAllHandFallback = (): void => {
            if (!action.revealAllHandIfNone) return
            if (target.hand.length === 0) {
                log(state, `${sourceName}：${target.name}の手札は無かった。`)
                return
            }
            log(
                state,
                `${sourceName}：${target.name}は手札すべてを公開した「${target.hand.map((id) => getCard(id).name).join("、")}」。`,
            )
        }
        // BS12-067月光集める塔Lv1：発生源の持ち主の手札は、相手のスピリット/ブレイヴ/マジックの効果を受けない
        // （ネクサスの効果は防がない）。自分自身の効果はそもそもtargetPid===ownerで弾かれない
        if (owner !== targetPid && handImmuneFor(state, targetPid, srcType)) {
            log(state, `${sourceName}の手札破棄：${target.name}の手札は効果を受けなかった。`)
            return
        }
        if (action.count === "all") {
            if (target.hand.length === 0) {
                recordMoved(state, [])
                recordAllTargetedDiscarded(state, false)
                log(state, `${sourceName}：手札がないため破棄しなかった。`)
                return
            }
            if (action.chooserIsSource) {
                log(
                    state,
                    `${sourceName}：${target.name}の手札すべてを見た「${target.hand.map((id) => getCard(id).name).join("、")}」。`,
                )
            }
            const matchesAllType = (cardId: string): boolean =>
                action.cardTypeFilter === undefined || cardIsType(state, targetPid, getCard(cardId), action.cardTypeFilter)
            const keptIds: string[] = []
            const immuneIds: string[] = []
            const discardIds: string[] = []
            for (const id of target.hand) {
                if (!matchesAllType(id)) {
                    keptIds.push(id)
                } else if (isHandCardSelfImmune(state, owner, targetPid, id)) {
                    immuneIds.push(id)
                    keptIds.push(id)
                } else {
                    discardIds.push(id)
                }
            }
            revealSelfImmuneHandCards(state, targetPid, sourceName, immuneIds)
            if (discardIds.length === 0) {
                recordMoved(state, discardIds)
                recordAllTargetedDiscarded(state, false)
                if (immuneIds.length === 0) log(state, `${sourceName}の手札破棄：対象になるカードがなかった。`)
                return
            }
            const destModeAll = resolveOwnHandDiscardToTegamoto(ctx, targetPid, action, true)
            if (destModeAll === "suspended") return
            const toTegamotoAll = destModeAll === "tegamoto"
            recordMoved(state, discardIds)
            recordAllTargetedDiscarded(state, immuneIds.length === 0)
            const keepCounts = new Map<string, number>()
            for (const id of keptIds) keepCounts.set(id, (keepCounts.get(id) ?? 0) + 1)
            const removeIndices: number[] = []
            for (let i = 0; i < target.hand.length; i++) {
                const id = target.hand[i]!
                const rem = keepCounts.get(id) ?? 0
                if (rem > 0) keepCounts.set(id, rem - 1)
                else removeIndices.push(i)
            }
            takeManyFromHand(state, targetPid, removeIndices)
            log(state, keptIds.length === 0 ? `${target.name}は手札${discardIds.length}枚をすべて破棄した。` : `${target.name}は手札${discardIds.length}枚を破棄した。`)
            commitDiscardedHandCards(state, targetPid, discardIds, { effectOwnerPid, srcType, srcInstanceId: ctx.srcInstanceId, sourceCardId: ctx.sourceCardId, toTegamotoByField: toTegamotoAll, tryFreeSummon: true })
            return
        }
        // ownHandDiscardMod（BS28-071-2）：破棄される側が効果の持ち主のときだけ枚数を減らす。
        // 対話で1枚ずつ選ぶ再入では印（handDiscardModApplied）を見て二重に引かない。count:"all"・downTo は上で別経路
        const count =
            action.handDiscardModApplied === true
                ? action.count ?? 1
                : Math.max(0, (action.count ?? 1) - (targetPid === owner ? ownHandDiscardModFor(state, owner, srcColors, srcType) : 0))
        // chooserIsSource の選択から戻ってきた：公開ゾーンから1枚をトラッシュへ、**残りは手札へ戻す**。
        // 公開ゾーンは手札からカードを移して作る（コピーではない）。コピーにすると
        // 同じカードが手札と公開ゾーンに二重に数えられ、保存則チェックが落ちる
        if (action.chooserIsSource && chosenCardIndex !== undefined) {
            const revealed = state.revealedCards
            if (!revealed) return
            const cardId = revealed.cardIds[chosenCardIndex]
            const rest = revealed.cardIds.filter((_, i) => i !== chosenCardIndex)
            delete state.revealedCards
            addToHand(state, targetPid, rest, { noGainReason: "restoreRevealed" })
            if (cardId === undefined) {
                log(state, `${sourceName}の手札破棄：対象がいなかった。`)
                return
            }
            recordMoved(state, action.recordAppend === true ? [...lastMovedOf(state), cardId] : [cardId])
            log(state, `${target.name}は手札「${getCard(cardId).name}」を破棄した。`)
            queueHandReduced(state, targetPid, 1)
            commitDiscardedHandCards(state, targetPid, [cardId], { effectOwnerPid, srcType, srcInstanceId: ctx.srcInstanceId, sourceCardId: ctx.sourceCardId, toTegamotoByField: action.handDiscardToTegamoto === "applied" || action.handDiscardToTegamoto === "yes", tryFreeSummon: true })
            // count が2以上（BS32-053-2「カード2枚を破棄する」）は、残りを手札へ戻した上で
            // もう一度見て選ぶ。手札が count 未満ならある分だけになる。
            // 破棄したカードの召喚確認（BS09-025）が選択待ちを立てていたら、2枚目はその場で
            // 解決せず再開フレームに積む（相手が1枚ずつ選ぶ経路 tryInteractiveCardChoice と同じ形。
            // 待ちの上に次の選択を立てると確認が上書きされて消える。#1207 差し戻し2）
            if (count > 1 && target.hand.length > 0) {
                const rest: DiscardAction = { ...action, count: count - 1, handDiscardModApplied: true, recordAppend: true, forcedTargetPid: targetPid }
                if (state.pendingChoice) {
                    pushResumeFrames(state, [{
                        kind: "action",
                        selfInstanceId: self ? self.instanceId : null,
                        action: rest,
                        actorPid: owner,
                        ...(state.recordScope !== undefined ? { recordScope: state.recordScope } : {}),
                        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                        ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    }])
                } else {
                    ctx.resolve(rest)
                }
            }
            return
        }
        if (chosenCardIndex !== undefined) {
            const cardId = target.hand[chosenCardIndex]
            if (cardId === undefined) {
                log(state, `${sourceName}の手札破棄：対象がいなかった。`)
                return
            }
            takeFromHand(state, targetPid, chosenCardIndex)
            recordMoved(state, action.recordAppend === true ? [...lastMovedOf(state), cardId] : [cardId])
            log(state, `${target.name}は手札「${getCard(cardId).name}」を破棄した。`)
            commitDiscardedHandCards(state, targetPid, [cardId], { effectOwnerPid, srcType, srcInstanceId: ctx.srcInstanceId, sourceCardId: ctx.sourceCardId, toTegamotoByField: action.handDiscardToTegamoto === "applied" || action.handDiscardToTegamoto === "yes", tryFreeSummon: true })
            return
        }
        if (count <= 0) {
            recordMoved(state, [])
            return
        }
        if (target.hand.length === 0) {
            if (action.recordAppend !== true) recordMoved(state, [])
            log(state, `${sourceName}の手札破棄：${target.name}の手札がなかった。`)
            revealAllHandFallback()
            return
        }
        // cardTypeFilter（BS08関将龍皇ドラグロン：相手の手札を見てスピリットカード1枚を破棄）：
        // このカード種別のカードだけを候補にする。該当がなければ不発
        const matchesType = (cardId: string): boolean =>
            (action.cardTypeFilter === undefined || cardIsType(state, targetPid, getCard(cardId), action.cardTypeFilter)) &&
            (action.pick === undefined || matchesPick(cardId, action.pick, undefined, undefined, state, targetPid, "hand"))
        const hasEligibleForTegamoto = target.hand.some((id) => matchesType(id) && !isHandCardSelfImmune(state, owner, targetPid, id))
        const destMode = resolveOwnHandDiscardToTegamoto(ctx, targetPid, action, hasEligibleForTegamoto)
        if (destMode === "suspended") return
        const toTegamoto = destMode === "tegamoto"
        const carriedDecision: "applied" | "no" | undefined = toTegamoto ? "applied" : action.handDiscardToTegamoto === "no" ? "no" : undefined
        // random 指定時は**誰も選ばない**。効果文「自分は、相手の手札1枚を内容を見ないで破棄する」は
        // 自分も相手も中身を見ないので、選択式にすると相手が不要牌を差し出せてしまう
        // （髑髏騎士ズ・ガイン／巨猫ブリンクス。2026-08-17 ユーザー確認）。
        // Q6449：内容を見ないで選んだカードが相手の効果を受けないカードだった場合、公開して手札に残し代わりに他を破棄しない
        if (action.random) {
            const candidates = target.hand.map((_, j) => j).filter((j) => matchesType(target.hand[j]!))
            const picked: number[] = []
            const pool = [...candidates]
            for (let i = 0; i < count && pool.length > 0; i++) {
                const k = Math.floor(Math.random() * pool.length)
                picked.push(pool.splice(k, 1)[0]!)
            }
            const discardedRandom: string[] = []
            const discardedIds: string[] = []
            const revealedImmune: string[] = []
            for (const pick of picked.sort((a, b) => b - a)) {
                const cardId = target.hand[pick]
                if (cardId === undefined) continue
                if (isHandCardSelfImmune(state, owner, targetPid, cardId)) {
                    revealedImmune.push(cardId)
                    continue
                }
                takeFromHand(state, targetPid, pick)
                discardedIds.push(cardId)
                discardedRandom.push(getCard(cardId).name)
            }
            revealSelfImmuneHandCards(state, targetPid, sourceName, revealedImmune)
            recordMoved(state, discardedIds)
            if (discardedRandom.length === 0) {
                if (revealedImmune.length === 0) log(state, `${sourceName}の手札破棄：対象になるカードがなかった。`)
                return
            }
            log(state, `${target.name}は手札「${discardedRandom.join("、")}」をランダムに破棄した。`)
            commitDiscardedHandCards(state, targetPid, discardedIds, { effectOwnerPid, srcType, srcInstanceId: ctx.srcInstanceId, sourceCardId: ctx.sourceCardId, toTegamotoByField: toTegamoto, tryFreeSummon: true })
            return
        }
        // chooserIsSource：効果文が「自分は相手の**手札すべてを見て**、その中の◯◯カード1枚を破棄する」。
        // 選ぶのは発生源の持ち主なので、相手の手札を公開ゾーンへ載せて自分に選ばせる
        // （相手は自分の手札を既に知っているため、公開しても情報は漏れない。2026-08-17 ユーザー確認）
        if (action.chooserIsSource) {
            const eligible = target.hand.map((_, i) => i).filter((i) => matchesType(target.hand[i]!) && !isHandCardSelfImmune(state, owner, targetPid, target.hand[i]!))
            if (eligible.length === 0) {
                const immuneMatching = target.hand.filter((id) => matchesType(id) && isHandCardSelfImmune(state, owner, targetPid, id))
                revealSelfImmuneHandCards(state, targetPid, sourceName, immuneMatching)
                if (immuneMatching.length === 0) log(state, `${sourceName}の手札破棄：対象になるカードがなかった。`)
                return
            }
            if (state.interactiveTargets) {
                // 効果文どおり**手札すべて**を見せる（選べるのは該当種別かつ耐性を持たないカードだけ＝cardIndices で絞る）。
                // カードは手札から公開ゾーンへ**移す**（選択後に、選ばれた1枚以外を手札へ戻す）
                state.revealedCards = { pid: targetPid, cardIds: takeAllFromHand(state, targetPid, { noReduceReason: "revealToInspect" }), fromHand: true }
                requestCardChoice(
                    state,
                    owner,
                    `${sourceName}：${target.name}の手札から破棄するカードを選んでください`,
                    "reveal",
                    eligible,
                    false,
                    { ...action, count, forcedTargetPid: targetPid, ...(carriedDecision !== undefined ? { handDiscardToTegamoto: carriedDecision } : {}) },
                    self,
                )
                return
            }
            // 非対話：自分が選ぶので**自分に有利なカード**＝該当カードのうちコスト最大から count 枚落とす（決定的簡略化）
            const discardedIds: string[] = []
            for (let n = 0; n < count; n++) {
                const rest = target.hand.map((_, i) => i).filter((i) => matchesType(target.hand[i]!) && !isHandCardSelfImmune(state, owner, targetPid, target.hand[i]!))
                if (rest.length === 0) break
                let best = rest[0]!
                for (const i of rest) {
                    if (getCard(target.hand[i]!).cost > getCard(target.hand[best]!).cost) best = i
                }
                const cardId = takeFromHand(state, targetPid, best) ?? undefined
                if (cardId === undefined) break
                discardedIds.push(cardId)
                log(state, `${target.name}は手札「${getCard(cardId).name}」を破棄した。`)
            }
            recordMoved(state, discardedIds)
            if (discardedIds.length > 0) {
                commitDiscardedHandCards(state, targetPid, discardedIds, { effectOwnerPid, srcType, srcInstanceId: ctx.srcInstanceId, sourceCardId: ctx.sourceCardId, toTegamotoByField: toTegamoto, tryFreeSummon: true })
            }
            return
        }
        if (state.interactiveTargets) {
            const indices = target.hand.map((_, i) => i).filter((i) => matchesType(target.hand[i]!) && !isHandCardSelfImmune(state, owner, targetPid, target.hand[i]!))
            if (indices.length === 0) {
                if (action.recordAppend !== true) recordMoved(state, [])
                const immuneMatching = target.hand.filter((id) => matchesType(id) && isHandCardSelfImmune(state, owner, targetPid, id))
                revealSelfImmuneHandCards(state, targetPid, sourceName, immuneMatching)
                if (immuneMatching.length === 0) log(state, `${sourceName}の手札破棄：対象になるカードがなかった。`)
                revealAllHandFallback()
                return
            }
            const firstAction: DiscardAction = {
                type: "discard",
                from: "hand",
                side: action.side,
                count: 1,
                forcedTargetPid: targetPid,
                ...(action.recordAppend === true ? { recordAppend: true as const } : {}),
                ...(carriedDecision !== undefined ? { handDiscardToTegamoto: carriedDecision } : {}),
            }
            const restAction: DiscardAction | null =
                count > 1
                    ? {
                          type: "discard",
                          from: "hand",
                          side: action.side,
                          count: count - 1,
                          forcedTargetPid: targetPid,
                          handDiscardModApplied: true,
                          recordAppend: true,
                          ...(carriedDecision !== undefined ? { handDiscardToTegamoto: carriedDecision } : {}),
                          ...(action.cardTypeFilter !== undefined ? { cardTypeFilter: action.cardTypeFilter } : {}),
                          ...(action.pick !== undefined ? { pick: action.pick } : {}),
                          ...(action.upTo ? { upTo: true as const } : {}),
                      }
                    : null
            if (action.upTo === true) {
                if (action.handDiscardModApplied !== true) recordMoved(state, [])
                if (restAction !== null) {
                    pushResumeFrames(state, [{
                        kind: "action",
                        selfInstanceId: self ? self.instanceId : null,
                        action: restAction,
                        actorPid: owner,
                        ...(state.recordScope !== undefined ? { recordScope: state.recordScope } : {}),
                        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                        ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    }])
                }
                requestCardChoice(
                    state,
                    targetPid,
                    `${sourceName}の手札破棄：破棄するカードを選んでください（破棄しないことも選べる）`,
                    "hand",
                    indices,
                    true,
                    firstAction,
                    self,
                    true,
                )
                return
            }
            if (
                tryInteractiveCardChoice(
                    state,
                    targetPid,
                    self,
                    `${sourceName}の手札破棄：破棄するカードを選んでください`,
                    "hand",
                    indices,
                    firstAction,
                    restAction,
                )
            ) {
                return
            }
        }
        // 既存の決定的自動選択：本来は相手が選ぶが、簡略化して手札末尾からcount枚を破棄する
        // （cardTypeFilter指定時は末尾から見て最初に一致した1枚を破棄する）
        const discarded: string[] = []
        const discardedIds: string[] = []
        for (let i = 0; i < count; i++) {
            const idx = (() => {
                for (let j = target.hand.length - 1; j >= 0; j--) {
                    if (matchesType(target.hand[j]!) && !isHandCardSelfImmune(state, owner, targetPid, target.hand[j]!)) return j
                }
                return -1
            })()
            if (idx === -1) break
            const cardId = takeFromHand(state, targetPid, idx) ?? undefined
            if (cardId === undefined) break
            discardedIds.push(cardId)
            discarded.push(getCard(cardId).name)
        }
        recordMoved(state, discardedIds)
        if (discarded.length === 0) {
            const immuneMatching = target.hand.filter((id) => matchesType(id) && isHandCardSelfImmune(state, owner, targetPid, id))
            revealSelfImmuneHandCards(state, targetPid, sourceName, immuneMatching)
            if (immuneMatching.length === 0) log(state, `${sourceName}の手札破棄：対象になるカードがなかった。`)
            revealAllHandFallback()
            return
        }
        log(
            state,
            `${target.name}は手札「${discarded.join("、")}」を破棄した。`,
        )
        commitDiscardedHandCards(state, targetPid, discardedIds, { effectOwnerPid, srcType, srcInstanceId: ctx.srcInstanceId, sourceCardId: ctx.sourceCardId, toTegamotoByField: toTegamoto, tryFreeSummon: true })
        return
}

// 「内容を見ないで選ぶ」＝誰も選ばないランダム（決定的簡略化をしない。SEMANTICS_AUDIT.md §3.14）。
// discardOpponent の random+cardTypeFilter とは違い、**候補をマジックに絞ってから選ばない**
// （フィルタしてから選ぶと必ずマジックが当たってしまい、印刷テキストの「内容を見ないで」に反する）
const randomOpponentHandMagicDiscardHandler: ActionHandler<"randomOpponentHandMagicDiscard"> = (ctx) => {
    const { state, owner, opp, sourceName, srcType } = ctx
    // BS11-065 満天の牧草地：『お互いのメインステップ』手札を破棄できない
    if (!canDiscardHand(state, opp)) {
        log(state, `${state.players[opp].name}は、効果によりメインステップに手札を破棄できない。`)
        return
    }
    if (handImmuneFor(state, opp, srcType)) {
        log(state, `${state.players[opp].name}の手札は${sourceName}の効果を受けなかった。`)
        return
    }
    const target = state.players[opp]
    if (target.hand.length === 0) {
        log(state, `${sourceName}：${target.name}の手札がなかった。`)
        return
    }
    const pick = Math.floor(Math.random() * target.hand.length)
    const cardId = target.hand[pick]!
    if (handCardSelfImmune(state, opp, cardId)) {
        revealSelfImmuneHandCards(state, opp, sourceName, [cardId])
        return
    }
    if (isMagicCard(getCard(cardId), "hand", state, opp)) {
        takeFromHand(state, opp, pick)
        putToTrash(state, opp, cardId)
        log(state, `${sourceName}：${target.name}の手札から内容を見ないで選んだ「${getCard(cardId).name}」はマジックカードだったため破棄した。`)
        notifyHandDiscardedByEffect(state, opp, [cardId], owner, ctx.srcInstanceId)
        // BS09-025忍者サルトベ：相手のスピリットの効果で破棄されたカード自身が召喚できる
        tryFreeSummonOnHandDiscard(state, opp, cardId, srcType, owner)
    } else {
        log(state, `${sourceName}：${target.name}の手札から内容を見ないで選んだ「${getCard(cardId).name}」はマジックカードではなかったため、そのまま手札に残った。`)
    }
    return
}



// pay.ts の判定表からも使う
// 「自分の手札discardCount枚を破棄することで、自分はデッキからdrawCount枚ドローする」
// （BS10-019土星神龍クロノ・ボロス）。COST_MODEL.md §1：コストと効果の両方が完全に解決できる
// ときだけ発揮できる＝手札がdiscardCount枚未満なら不発（部分的に破棄しない）。
// discardCountは「残り破棄枚数」を持ち回る内部利用も兼ねる（1枚選ぶたびに-1して再入）
// 手札の指定種別1枚を破棄することで、相手のスピリットのコアを取り除く（BS11-075 トーテンタンツ）。
// コストと本体の両方が完全に解決できるときだけ発揮する（COST_MODEL.md §1）




// BS09-055転生の谷Lv1-2：自分の手札にある【転召】持ちスピリットカード1枚を破棄することで、
// ドローの枚数を+1する。手札に該当が無ければ**何も起きない**（払えないコストは発揮できない。COST_MODEL.md §1）



// お互いが手札1枚を選び終えてから同時に破棄し、必要なら破棄したカードのコストを比べて後続へ進む（BS39-012）。
// 選んだカードの情報は state の一時欄や recordScope を使わず、action の引数で受け渡す
const simultaneousHandDiscardHandler: ActionHandler<"simultaneousHandDiscard"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, chosenCardIndex } = ctx
    const ownerPlayer = state.players[owner]
    const oppPlayer = state.players[opp]
    const ownerCan = canDiscardHand(state, owner) && ownerPlayer.hand.length > 0
    const oppEligible = oppPlayer.hand.map((_, i) => i).filter((i) => !handCardSelfImmune(state, opp, oppPlayer.hand[i]!))
    const oppCan = canDiscardHand(state, opp) && !handImmuneFor(state, opp, srcType) && oppEligible.length > 0

    const finishSimultaneous = (ownerIdx: number | undefined, oppIdx: number | undefined): void => {
        const ownerCardId = ownerIdx !== undefined ? ownerPlayer.hand[ownerIdx] : undefined
        const oppCardId = oppIdx !== undefined ? oppPlayer.hand[oppIdx] : undefined
        if (ownerIdx !== undefined && ownerCardId !== undefined) {
            takeFromHand(state, owner, ownerIdx)
            putToTrash(state, owner, ownerCardId)
            notifyHandDiscardedByEffect(state, owner, [ownerCardId], owner, ctx.srcInstanceId)
            log(state, `${ownerPlayer.name}は手札「${getCard(ownerCardId).name}」を破棄した。`)
        }
        if (oppIdx !== undefined && oppCardId !== undefined) {
            takeFromHand(state, opp, oppIdx)
            putToTrash(state, opp, oppCardId)
            notifyHandDiscardedByEffect(state, opp, [oppCardId], owner, ctx.srcInstanceId)
            log(state, `${oppPlayer.name}は手札「${getCard(oppCardId).name}」を破棄した。`)
        }
        if (ownerCardId === undefined && oppCardId === undefined) {
            log(state, `${sourceName}の手札破棄：お互い破棄できる手札がなかった。`)
            return
        }
        if (ownerCardId !== undefined) tryFreeSummonOnHandDiscard(state, owner, ownerCardId, srcType, owner)
        if (oppCardId !== undefined) tryFreeSummonOnHandDiscard(state, opp, oppCardId, srcType, owner)

        if (!action.compare) return
        // Q6229：自分か相手どちらかの手札が破棄できなかったときは比較・後続効果を発揮しない
        if (ownerCardId === undefined || oppCardId === undefined) return
        if (action.compare.when === "opponentCostLower") {
            if (getCard(oppCardId).cost < getCard(ownerCardId).cost) {
                if (state.pendingChoice) {
                    pushSameEffectContinuation(state, [{
                        kind: "action",
                        selfInstanceId: self ? self.instanceId : null,
                        action: action.compare.then,
                        actorPid: owner,
                        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                        ...(srcType !== undefined ? { sourceType: srcType } : {}),
                    }])
                } else {
                    ctx.resolve(action.compare.then)
                }
            }
            return
        }
        const _exhaustive: never = action.compare.when
        throw new Error(`想定外の simultaneousHandDiscard.compare.when: ${String(_exhaustive)}`)
    }

    const askOpponentOrFinish = (ownerIdx: number | undefined): void => {
        if (canDiscardHand(state, opp) && !handImmuneFor(state, opp, srcType) && oppPlayer.hand.length > 0 && oppEligible.length === 0) {
            revealSelfImmuneHandCards(state, opp, sourceName, oppPlayer.hand.filter((id) => handCardSelfImmune(state, opp, id)))
        }
        if (state.interactiveTargets && oppCan && oppEligible.length >= 2) {
            requestCardChoice(
                state,
                owner,
                `${sourceName}：同時に破棄する手札を1枚選んでください`,
                "hand",
                oppEligible,
                false,
                { ...action, stage: "pickOpponent", ...(ownerIdx !== undefined ? { ownerCardIndex: ownerIdx } : {}) },
                self,
                false,
                false,
                opp,
            )
            return
        }
        const oppIdx = oppCan ? oppEligible[oppEligible.length - 1] : undefined
        finishSimultaneous(ownerIdx, oppIdx)
    }

    if (action.stage === "pickOpponent") {
        finishSimultaneous(action.ownerCardIndex, chosenCardIndex)
        return
    }
    if (action.stage === "pickOwner") {
        askOpponentOrFinish(chosenCardIndex)
        return
    }
    if (state.interactiveTargets && ownerCan && ownerPlayer.hand.length >= 2) {
        requestCardChoice(
            state,
            owner,
            `${sourceName}：同時に破棄する手札を1枚選んでください`,
            "hand",
            ownerPlayer.hand.map((_, i) => i),
            false,
            { ...action, stage: "pickOwner" },
            self,
        )
        return
    }
    const ownerIdx = ownerCan ? ownerPlayer.hand.length - 1 : undefined
    askOpponentOrFinish(ownerIdx)
}

const addDrawStepCountHandler: ActionHandler<"addDrawStepCount"> = (ctx, action) => {
    const { state, sourceName } = ctx
    state.drawStepExtraCount = (state.drawStepExtraCount ?? 0) + action.amount
    if (action.discardAfter !== undefined && action.discardAfter > 0) {
        ;(state.drawStepPendingDiscards ??= []).push({
            count: action.discardAfter,
            ...(action.discardMinHand !== undefined ? { minHandAfterDraw: action.discardMinHand } : {}),
        })
    }
    log(state, `${sourceName}：このドローステップのドロー枚数を+${action.amount}枚する。`)
}

const handlers = {
    draw: drawHandler,
    addDrawStepCount: addDrawStepCountHandler,
    discard: discardHandler,
    simultaneousHandDiscard: simultaneousHandDiscardHandler,
    randomOpponentHandMagicDiscard: randomOpponentHandMagicDiscardHandler,
    noop: noopHandler,
} satisfies Partial<ActionRegistry>

export default handlers
