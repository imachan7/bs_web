// 相手による自分のライフ減少をコスト支払い（手元破棄・手札破棄・デッキ上破棄）で防ぐ置換ガードの共通出口。
// - kind:"tegamotoLifeDamageGuard"（BS37-049・055・CP03）：相手の効果によるライフ減少時、手元から破棄（Q6031・Q6038・Q6093）
// - kind:"beforeOwnLifeDamagedFromHand"（BS38-073）：相手の効果によるライフ減少時、手札から破棄して減少を上限以下に抑え、直後にコストを払ってフラッシュ効果を発揮（Q25489）
// - kind:"lifeDamageDeckMillGuard"（BS35-X04）：相手によるライフ減少時（アタック・効果の両方）、デッキ上 N 枚破棄（Q5832）
// - TimedContent "lifeLossDeckExcludeGuard"（BSC33-056）：このターンの間、相手によるライフ減少時にデッキ上を除外して色判定（Q26214）
import type { CardInstance, EffectAction, EffectDef, EffectPay, GameState, OptionCard, PlayerId, TimedContent } from "../type"
import type { ActionCtx, ActionHandler } from "./actions/types"
import { COLOR_LABELS } from "../../../data/constants"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { matchesPick } from "../../../shared/rules/cardPick"
import { noteCoverage } from "../../../shared/coverage"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { onDeckRemoveTop } from "./zones/deckFaceUp"
import { effectiveCost, zoneCardCostAs } from "../../../shared/cost"
import { battlers, effectSources, hostsOf, handCardBanned, tegamotoCardsBanned, trashCardEffectsDisabled, zoneSpiritEffectsDisabled, flashUseDenial, timedContentsFor, timedFlashLocked } from "../../../shared/rules"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { grandwalkerCoresProtected } from "../../../shared/rules/coreGate"
import { normalCoresOn } from "./soulCore"
import { takeCoresFromGrandwalker } from "./grandwalker/cores"
import { isOnceUsed, markOnceUsed } from "./oncePerTurn"
import { entryActive } from "../../../shared/rules/effectStop"
import { summonMinCores } from "../../../shared/rules/summonLevelCost"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { returnSpiritToDeckBottom } from "./bounce"
import { bounceDenial } from "./bounceGate"
import { costSpendableField } from "./coreGate"
import { currentLevel, getCard, log, opponentOf, pushResumeFrames } from "./GameState"
import { collectOpenedExtraToHand, runOpenedExtraToHand } from "./keywords/openedExtraToHand"
import { applyMoveKourinOrigin } from "./keywords/kourin"
import { effectMagicUseDenial, useMagicByEffect } from "./magic/effectUse"
import { inUseOf } from "./magic/inUse"
import { canPayMagicCost, payMagicCostThenResolve } from "./magic/payThenResolve"
import { canPayEffectFlashTax, chargeEffectFlashUse } from "./flashUseTax"
import { summonFreeFromHandIndex, summonFreeFromTegamotoIndex, summonFreeFromTrashIndex } from "./summon"
import { placeMagicCardOnField } from "./zones/fieldMagic"
import { summonDenial } from "./summonGate"
import { requestChoice } from "./targeting"
import { millAllowed, millDeck } from "./zones/mill"
import { putToTrash, takeFromTrash, trashTakeableByEffect } from "./zones/trash"
import { tryLifeLossRevealGuard } from "./lifeGate"
import { tryOfferHandUseNegate } from "./magic/negate"
import { negateBurstActivation } from "./burstNegate"
import { burstActivationBlockedFor, declareBurst } from "./keywords/burst"
import { resolveAction } from "./EffectModules"
import { takeFromHand } from "./zones/hand"

const DECLINE_DISCARD = "破棄しない（ライフを減らす）"
const DECLINE_USE = "使わない（ライフを減らす）"
const DECLINE_SUMMON = "召喚しない（ライフを減らす）"
const isDeclineOption = (opt: string | undefined): boolean => opt === undefined || opt === DECLINE_DISCARD || opt === DECLINE_USE || opt === DECLINE_SUMMON
const declineOptionFor = (candidates: GuardCandidate[]): string =>
    candidates.every((c) => c.kind === "handSummon")
        ? DECLINE_SUMMON
        : candidates.every((c) => c.kind === "freeMagic" || c.kind === "deckExclude" || c.kind === "revealGuard" || c.kind === "handSummon" || c.kind === "setBurst" || c.kind === "trashExcludeReduce")
          ? DECLINE_USE
          : DECLINE_DISCARD

export type HandLifeGuardThenPay =
    | { pid: PlayerId; cardId: string; timing: "flash" | "main" }
    | { pid: PlayerId; cardId: string; summonSelf: Exclude<EffectPay, "free">; skipOracle?: true }
    | { pid: PlayerId; cardId: string; action: EffectAction }

export type EffectLifeGuardResult =
    | { kind: "guarded" }
    | { kind: "proceed" }
    | { kind: "asked" }
    | { kind: "usedMagic" }
    | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay }

type GuardCandidate =
    | { kind: "tegamoto"; index: number; cardId: string; name: string; label: string }
    | { kind: "fieldMagic"; instanceId: string; cardId: string; name: string; label: string }
    | {
          kind: "handDiscard"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode?: never }>
          name: string
          label: string
      }
    | {
          kind: "handSummon"
          zone: "hand" | "tegamoto"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode: "summon" }>
          name: string
          label: string
      }
    | {
          kind: "deckExclude"
          content: Extract<TimedContent, { type: "lifeLossDeckExcludeGuard" }> & { recordId: number }
          name: string
          label: string
      }
    | {
          kind: "revealGuard"
          source: CardInstance
          effect: Extract<EffectDef, { kind: "lifeLossReveal"; noStack: false }>
          name: string
          label: string
      }
    | {
          kind: "freeMagic"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "freeMagicOnLifeLoss" }>
          name: string
          label: string
      }
    | {
          kind: "deckMill"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; millCount: number }>
          name: string
          label: string
      }
    | {
          kind: "selfToDeckBottom"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; cost: "selfToDeckBottom" }>
          name: string
          label: string
      }
    | {
          kind: "discardSelfKourinOrigin"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; cost: "discardSelfKourinOrigin" }>
          name: string
          label: string
      }
    | {
          kind: "grandwalkerCores"
          source: CardInstance
          effect: Extract<ReturnType<typeof getCard>["effects"][number], { kind: "lifeDamageDeckMillGuard"; cost: "grandwalkerCores" }>
          name: string
          label: string
      }
    | {
          kind: "setBurst"
          cardId: string
          effect: Extract<EffectDef, { kind: "burst" }>
          name: string
          label: string
      }
    | {
          kind: "trashExcludeReduce"
          index: number
          cardId: string
          effect: Extract<EffectDef, { kind: "trashExcludeLifeLossReduce" }>
          name: string
          label: string
      }

// 【神域】の支払いは【神技】ではないので、N を変える効果・振り替えは掛けない。[ソウルコア]はボイドに置けない（Q22727）
function canPayDomainCores(state: GameState, pid: PlayerId, self: CardInstance, count: number): boolean {
    return (
        state.players[pid].field.grandwalkers.some((g) => g.instanceId === self.instanceId) &&
        !grandwalkerCoresProtected(state, pid, self, pid, "cost") &&
        normalCoresOn(state.players[pid], self) >= count
    )
}

// blocked には、守る効果はあるのにデッキを破棄できず使えない理由を入れる（何も出ないと不具合に見える。2026-12-23 報告）
function guardCandidates(
    state: GameState,
    targetPid: PlayerId,
    cause: "effect" | "attack",
    plannedLoss: number,
    byOpponent: boolean,
    blocked: string[],
    usedExcludeRecordIds: readonly number[] = [],
): GuardCandidate[] {
    const player = state.players[targetPid]
    const list: GuardCandidate[] = []
    // BS41-091（freeMagicOnLifeLoss）：自分の効果で自分のライフが3以上減るときも使える（Q29691）
    for (let i = 0; i < player.hand.length; i++) {
        const cardId = player.hand[i]!
        if (handCardBanned(state, targetPid, cardId) !== null) continue
        const data = getCard(cardId)
        const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "freeMagicOnLifeLoss" }> => e.kind === "freeMagicOnLifeLoss")
        if (!effect || plannedLoss < effect.minLoss) continue
        if (timedFlashLocked(state, targetPid, true, cardId)) continue
        if (effectMagicUseDenial(state, targetPid, data, "flash", undefined, true) !== null) continue
        if (!data.effects.some((e) => e.kind === "magic" && e.timing === "flash")) continue
        list.push({ kind: "freeMagic", index: i, cardId, effect, name: data.name, label: `手札の${data.name}をコストを支払わずに使用する` })
    }
    const addRevealGuards = (): void => {
        if (player.deck.length === 0) return
        const usedIds = state.lifeGuardUsedRevealIds ?? []
        const matched: { source: CardInstance; effect: Extract<EffectDef, { kind: "lifeLossReveal"; noStack: false }>; name: string }[] = []
        for (const source of effectSources(state, targetPid)) {
            if (usedIds.includes(source.instanceId)) continue
            const level = currentLevel(source).level
            const data = getCard(source.cardId)
            for (const effect of data.effects) {
                if (effect.kind !== "lifeLossReveal" || effect.noStack !== false) continue
                if (!entryActive(state, targetPid, source, effect, level)) continue
                if (effect.phaseTurn) {
                    if (state.phase !== effect.phaseTurn.phase) continue
                    if (effect.phaseTurn.turn === "own" && targetPid !== state.turnPlayer) continue
                    if (effect.phaseTurn.turn === "opponent" && targetPid === state.turnPlayer) continue
                }
                matched.push({ source, effect, name: data.name })
            }
        }
        const nameCounts = new Map<string, number>()
        for (const m of matched) nameCounts.set(m.name, (nameCounts.get(m.name) ?? 0) + 1)
        const nameSeen = new Map<string, number>()
        for (const m of matched) {
            const seen = (nameSeen.get(m.name) ?? 0) + 1
            nameSeen.set(m.name, seen)
            const suffix = (nameCounts.get(m.name) ?? 0) > 1 ? `（${seen}体目）` : ""
            list.push({
                kind: "revealGuard",
                source: m.source,
                effect: m.effect,
                name: m.name,
                label: `${m.name}${suffix}：デッキ上${m.effect.count}枚をオープンしてライフを守る`,
            })
        }
    }
    if (!byOpponent) return list
    if (cause === "effect") {
        for (let i = 0; i < player.tegamoto.length; i++) {
            const cardId = player.tegamoto[i]!
            if (tegamotoCardsBanned(state, targetPid, cardId) !== null) continue
            const data = getCard(cardId)
            if (!data.effects.some((e) => e.kind === "tegamotoLifeDamageGuard" && e.zone === undefined)) continue
            list.push({ kind: "tegamoto", index: i, cardId, name: data.name, label: `手元の${data.name}を破棄してライフを守る` })
        }
        // BS48-092：フィールドに置かれているこのカードを破棄して守る形
        for (const inst of player.field.magics) {
            const data = getCard(inst.cardId)
            if (!data.effects.some((e) => e.kind === "tegamotoLifeDamageGuard" && e.zone === "fieldMagic")) continue
            list.push({ kind: "fieldMagic", instanceId: inst.instanceId, cardId: inst.cardId, name: data.name, label: `フィールドの${data.name}を破棄してライフを守る` })
        }
        for (let i = 0; i < player.hand.length; i++) {
            const cardId = player.hand[i]!
            if (handCardBanned(state, targetPid, cardId) !== null) continue
            const data = getCard(cardId)
            const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode?: never }> => e.kind === "beforeOwnLifeDamagedFromHand" && e.mode === undefined)
            if (!effect) continue
            const label =
                effect.reduceBy !== undefined
                    ? `手札の${data.name}を破棄してライフ減少を-${effect.reduceBy}する`
                    : effect.maxDamage <= 0
                      ? `手札の${data.name}を破棄してライフを守る`
                      : `手札の${data.name}を破棄してライフ減少を${effect.maxDamage}に抑える`
            list.push({ kind: "handDiscard", index: i, cardId, effect, name: data.name, label })
        }
        // F5253-4（BS52-013・Q8183・Q8184）：トラッシュにあるこのカードを除外して、相手の効果によるその1回のライフ減少を -reduceBy する
        for (let i = 0; i < player.trashCards.length; i++) {
            const cardId = player.trashCards[i]!
            if (zoneSpiritEffectsDisabled(state, cardId) || trashCardEffectsDisabled(state, cardId, targetPid)) continue
            if (!trashTakeableByEffect(state, cardId, targetPid, targetPid, cardId)) continue
            const data = getCard(cardId)
            const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "trashExcludeLifeLossReduce" }> => e.kind === "trashExcludeLifeLossReduce")
            if (!effect) continue
            list.push({
                kind: "trashExcludeReduce",
                index: i,
                cardId,
                effect,
                name: data.name,
                label: `トラッシュの${data.name}をゲームから除外してライフ減少を-${effect.reduceBy}する`,
            })
        }
        // F48-3（BS48-030）：セットしているバーストが、相手の効果で自分のライフが減るとき、減らすかわりに条件を無視して発動できる
        if (player.burstSet && player.burst !== null) {
            const burstCardId = player.burst
            const alreadyDeclared = (state.declaredBursts ?? []).some((d) => d.pid === targetPid && d.origin === "set" && d.cardId === burstCardId)
            if (!alreadyDeclared) {
                const data = getCard(burstCardId)
                const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && e.activateInsteadOfOpponentEffectLifeLoss === true)
                if (effect && !burstActivationBlockedFor(state, targetPid, burstCardId)) {
                    list.push({
                        kind: "setBurst",
                        cardId: burstCardId,
                        effect,
                        name: data.name,
                        label: `セット中の${data.name}をバースト発動してライフを守る`,
                    })
                }
            }
        }
    }
    // 召喚して守る形（beforeOwnLifeDamagedFromHand mode:"summon"）：相手によって自分のライフが1度に minLoss 以上減るとき、
    // from の置き場から pay で召喚してその1回のライフ減少を防ぐ。cause:"opponentEffect" はアタック経路では候補にしない
    // （BS44-048 は opponentAny/hand、SD46-X03 は opponentEffect/handOrTegamoto。Q7227・Q7228・Q17028）
    for (const zone of ["hand", "tegamoto"] as const) {
        const cards = zone === "hand" ? player.hand : player.tegamoto
        for (let i = 0; i < cards.length; i++) {
            const cardId = cards[i]!
            // 手札禁止は手札分だけ、手元禁止は手元分だけに見る
            if (zone === "hand" ? handCardBanned(state, targetPid, cardId) !== null : tegamotoCardsBanned(state, targetPid, cardId) !== null) continue
            const data = getCard(cardId)
            const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "beforeOwnLifeDamagedFromHand"; mode: "summon" }> => e.kind === "beforeOwnLifeDamagedFromHand" && e.mode === "summon")
            if (!effect || plannedLoss < effect.minLoss) continue
            if (effect.cause === "opponentEffect" && cause !== "effect") continue
            if (zone === "tegamoto" && effect.from !== "handOrTegamoto") continue
            if (effect.ownTrashMonoColor !== undefined) {
                if (player.trashCards.length === 0) continue
                const mono = effect.ownTrashMonoColor
                if (!player.trashCards.every((tid) => { const cs = getCard(tid).colors; return cs.length === 1 && cs[0] === mono })) continue
            }
            const paid = isEffectPayPaid(effect.pay)
            if (summonDenial(state, { pid: targetPid, cardId, from: zone, cause: "effect", ...(paid ? { paid: true as const } : {}) }) !== null) continue
            const { cost } = resolveEffectPay(state, targetPid, data, effect.pay, { fromHand: zone === "hand", effectSummon: true, effectSourceColors: data.colors, summonSuppression: undefined })
            const toll = summonVoidToll(state, data, targetPid, undefined)
            if (!voidTollPayable(state, targetPid, toll) || player.reserve + costSpendableField(state, targetPid) < summonMinCores(state, targetPid, data) + cost + toll) continue
            const zoneLabel = zone === "hand" ? "手札" : "手元"
            list.push({ kind: "handSummon", zone, index: i, cardId, effect, name: data.name, label: `${zoneLabel}の${data.name}をコスト${cost}支払って召喚しライフを守る` })
        }
    }
    for (const source of effectSources(state, targetPid)) {
        const level = currentLevel(source).level
        const data = getCard(source.cardId)
        for (const effect of data.effects) {
            if (effect.kind !== "lifeDamageDeckMillGuard") continue
            if (effect.byAttackOnly && cause !== "attack") continue
            if ("byEffectOnly" in effect && effect.byEffectOnly && cause !== "effect") continue
            if (!entryActive(state, targetPid, source, effect, level)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && targetPid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && targetPid === state.turnPlayer) continue
            }
            if (effect.cost === "grandwalkerCores") {
                if (effect.oncePerTurn === true && isOnceUsed(state, targetPid, source, effect, "triggeredUsedTurn")) continue
                if (!canPayDomainCores(state, targetPid, source, effect.count)) continue
                list.push({ kind: "grandwalkerCores", source, effect, name: data.name, label: `${data.name}：このネクサスのコア${effect.count}個をボイドに置いてライフを守る` })
                continue
            }
            if (effect.cost === "selfToDeckBottom") {
                if (effect.oncePerGameByName === true && (player.usedOncePerGameNames ?? []).includes(data.name)) continue
                const targetSpirit = source.braveCombined ? hostsOf(player, source)[0] : source
                if (!targetSpirit || !battlers(player).some((s) => s.instanceId === targetSpirit.instanceId)) continue
                if (bounceDenial(state, targetPid, targetSpirit, "deckBottom", true) !== null) continue
                list.push({
                    kind: "selfToDeckBottom",
                    source,
                    effect,
                    name: data.name,
                    label: `${data.name}：このスピリットをデッキの下に戻してライフを守る`,
                })
                continue
            }
            if (effect.cost === "discardSelfKourinOrigin") {
                if ((source.kourinOrigins?.length ?? 0) < 1) continue
                list.push({
                    kind: "discardSelfKourinOrigin",
                    source,
                    effect,
                    name: data.name,
                    label: `${data.name}：このスピリットの煌臨元カード1枚を破棄してライフを守る`,
                })
                continue
            }
            // 「〜することで」のコスト支払いなので、指定枚数を破棄できなければ選べない（COST_MODEL）
            if (player.deck.length < effect.millCount) {
                blocked.push(`${data.name}：デッキが${effect.millCount}枚未満のため、ライフを守れない。`)
                continue
            }
            if (millAllowed(state, { pid: targetPid, count: effect.millCount, actorPid: targetPid, sourceType: data.type, sourceCardId: data.cardId }) < effect.millCount) {
                blocked.push(`${data.name}：効果によりデッキを${effect.millCount}枚破棄できないため、ライフを守れない。`)
                continue
            }
            list.push({
                kind: "deckMill",
                source,
                effect,
                name: data.name,
                label: `${data.name}：デッキ上${effect.millCount}枚を破棄してライフを守る`,
            })
        }
    }
    // BSC33-056（lifeLossDeckExcludeGuard）：このターンの記録ごとに候補1件（アタック・効果の両経路）。
    // Q26214 が禁じるのは同じ効果のやり直しだけなので、記録が複数あれば1回の減少でもそれぞれ1回ずつ使える。
    // 同じ減少で失敗した記録（usedExcludeRecordIds）は候補から外す。デッキ0枚では除外するものが無いので候補にしない。
    // 確実に守れる候補より後ろに置く（非対話の自動選択で、色判定の賭けを先に選ばないため）
    if (player.deck.length > 0) {
        for (const c of timedContentsFor(state, targetPid)) {
            if (c.type !== "lifeLossDeckExcludeGuard" || c.recordId === undefined) continue
            if (usedExcludeRecordIds.includes(c.recordId)) continue
            const name = getCard(c.sourceCardId).name
            list.push({
                kind: "deckExclude",
                content: { ...c, recordId: c.recordId },
                name,
                label: `${name}：デッキ上${c.count}枚をゲームから除外する（すべて${COLOR_LABELS[c.color]}1色ならライフは減らない）`,
            })
        }
    }
    addRevealGuards()
    return list
}

// ライフが減る直前に使える守り方。1つも無く、デッキを破棄できないのが理由なら、ログに出す
function usableGuards(
    state: GameState,
    targetPid: PlayerId,
    cause: "effect" | "attack",
    plannedLoss: number,
    byOpponent: boolean,
    usedExcludeRecordIds: readonly number[] = [],
): GuardCandidate[] {
    const blocked: string[] = []
    const list = guardCandidates(state, targetPid, cause, plannedLoss, byOpponent, blocked, usedExcludeRecordIds)
    if (list.length === 0) for (const reason of new Set(blocked)) log(state, reason)
    return list
}

type HandLifeGuardNegateCtx = {
    kind: "tegamotoLifeGuard"
    cause: "effect" | "attack"
    effectAction?: Extract<EffectAction, { tegamotoGuardDecided?: true }>
    actorPid?: PlayerId
    selfInstanceId?: string | null
    attackerPid?: PlayerId
    attackerInstanceId?: string
    usedExcludeRecordIds: number[]
}

function applyGuardCandidate(
    state: GameState,
    targetPid: PlayerId,
    c: GuardCandidate,
    negateCtx?: HandLifeGuardNegateCtx,
    currentLoss = 1,
): ApplyGuardResult {
    const player = state.players[targetPid]
    if (c.kind === "freeMagic") {
        const cardId = player.hand[c.index]
        if (cardId === undefined) return { kind: "none" }
        const res = chargeEffectFlashUse(state, targetPid, {
            paid: false,
            again: { type: "freeMagicOnLifeLossUse", pid: targetPid, cardId, flashTaxPaid: true },
            selfInstanceId: null,
            sourceCardId: cardId,
        })
        if (res === "cannot") return { kind: "none" }
        if (res === "asked") {
            if (negateCtx?.cause === "effect" && negateCtx.effectAction !== undefined && negateCtx.actorPid !== undefined) {
                pushResumeFrames(state, [
                    { kind: "action", actorPid: negateCtx.actorPid, selfInstanceId: negateCtx.selfInstanceId ?? null, action: withoutGuardDecided(negateCtx.effectAction) },
                ])
            } else if (negateCtx?.cause === "attack" && negateCtx.attackerPid !== undefined && negateCtx.attackerInstanceId !== undefined) {
                pushResumeFrames(state, [
                    {
                        kind: "action",
                        actorPid: negateCtx.attackerPid,
                        selfInstanceId: negateCtx.attackerInstanceId,
                        action: {
                            type: "applyAttackLifeDamageGuardInternal",
                            attackerPid: negateCtx.attackerPid,
                            attackerInstanceId: negateCtx.attackerInstanceId,
                            usedExcludeRecordIds: negateCtx.usedExcludeRecordIds,
                        },
                    },
                ])
            }
            return { kind: "asked" }
        }
        noteCoverage(c.effect, "freeMagicOnLifeLoss")
        takeFromHand(state, targetPid, c.index)
        log(state, `${player.name}は手札の${c.name}をコストを支払わずに使用した。`)
        useMagicByEffect(state, targetPid, cardId, "flash", false, undefined, false, undefined, undefined, true)
        return { kind: "usedMagic" }
    }
    if (c.kind === "tegamoto") {
        const cardId = player.tegamoto[c.index]
        if (cardId === undefined) return { kind: "none" }
        // 手元から自身を破棄して発揮する効果も手元の使用（Q7866 の手元版）。効果発揮前に割り込む
        if (negateCtx !== undefined) {
            const res = tryOfferHandUseNegate(state, targetPid, cardId, { ...negateCtx, candidateLabel: c.label }, false, c.index, "tegamoto")
            if (res === "asked") return { kind: "asked" }
            if (res === "negated") return { kind: "proceed" }
        }
        const data = getCard(cardId)
        const effect = data.effects.find((e) => e.kind === "tegamotoLifeDamageGuard")
        if (effect) noteCoverage(effect, "tegamotoLifeDamageGuard")
        player.tegamoto.splice(c.index, 1)
        putToTrash(state, targetPid, cardId)
        log(state, `${player.name}は手元の${data.name}を破棄し、効果によるライフの減少を防いだ。`)
        notifyCardsPutToTrashByEffect(state, targetPid, [{ cardId, from: "tegamoto" }])
        return { kind: "guarded" }
    }
    if (c.kind === "fieldMagic") {
        const inst = player.field.magics.find((m) => m.instanceId === c.instanceId)
        if (!inst) return { kind: "none" }
        const data = getCard(inst.cardId)
        const effect = data.effects.find((e) => e.kind === "tegamotoLifeDamageGuard" && e.zone === "fieldMagic")
        if (effect) noteCoverage(effect, "tegamotoLifeDamageGuard")
        player.field.magics.splice(player.field.magics.indexOf(inst), 1)
        const zid = zoneCardId(inst)
        putToTrash(state, targetPid, zid)
        log(state, `${player.name}はフィールドの${data.name}を破棄し、効果によるライフの減少を防いだ。`)
        return { kind: "guarded" }
    }
    if (c.kind === "handSummon") {
        const cardId = (c.zone === "hand" ? player.hand : player.tegamoto)[c.index]
        if (cardId === undefined) return { kind: "none" }
        if (negateCtx !== undefined) {
            const res = tryOfferHandUseNegate(state, targetPid, cardId, { ...negateCtx, candidateLabel: c.label }, false, c.index, c.zone)
            if (res === "asked") return { kind: "asked" }
            if (res === "negated") return { kind: "proceed" }
        }
        noteCoverage(c.effect, "beforeOwnLifeDamagedFromHand")
        log(state, `${player.name}は${c.zone === "hand" ? "手札" : "手元"}の${c.name}を召喚してライフの減少を防いだ。`)
        if (c.zone === "hand") summonFreeFromHandIndex(state, targetPid, c.name, c.index, undefined, { effectPay: c.effect.pay, effectSourceColors: getCard(cardId).colors })
        else summonFreeFromTegamotoIndex(state, targetPid, c.name, c.index, undefined, { effectPay: c.effect.pay, effectSourceColors: getCard(cardId).colors })
        return { kind: "guarded" }
    }
    if (c.kind === "deckExclude") {
        // BSC33-056：デッキ上をある分だけゲームから除外し、すべて指定色1色ならその1回だけ無効。
        // 失敗しても除外は戻らない。同じ記録はやり直せないが、残りの守り方は使える（Q26214）。
        // 成否によらずその後フィールドに置くか聞く
        const n = Math.min(c.content.count, player.deck.length)
        if (n <= 0) return { kind: "none" }
        const excluded = player.deck.splice(0, n)
        player.excludedCards.push(...excluded)
        const allMono = excluded.every((id) => { const cs = getCard(id).colors; return cs.length === 1 && cs[0] === c.content.color })
        log(
            state,
            allMono
                ? `${player.name}は${c.name}の効果でデッキ上${n}枚をゲームから除外し、すべて${COLOR_LABELS[c.content.color]}1色だったためライフの減少を防いだ。`
                : `${player.name}は${c.name}の効果でデッキ上${n}枚をゲームから除外したが、すべて${COLOR_LABELS[c.content.color]}1色ではなかったためライフは減る。`,
        )
        queueLifeGuardPlaceSelfOnField(state, targetPid, c.content.sourceCardId)
        return allMono ? { kind: "guarded" } : { kind: "proceed" }
    }
    if (c.kind === "revealGuard") {
        // F54C-8（BS54-RV004・Q8544）：デッキ上 count 枚をオープンし、pick に合うカードがあればライフは減らない。
        // オープンしたカードは openedExtraToHand の追加回収を挟んだ後、残りをゲームから除外する。
        // 外れてもオープンしたカードは戻らず、同じ個体はやり直せないが2体目以降は順に使える
        const n = Math.min(c.effect.count, player.deck.length)
        if (n <= 0) return { kind: "none" }
        noteCoverage(c.effect, "lifeLossReveal")
        const opened = player.deck.splice(0, n)
        onDeckRemoveTop(player, n)
        const srcCard = getCard(c.source.cardId)
        const matched = opened.some((id) =>
            matchesPick(id, c.effect.pick, zoneCardCostAs(state, targetPid, getCard(id), "deck"), c.source.cardId, state, targetPid),
        )
        const extraCtx: ActionCtx = {
            state,
            owner: targetPid,
            opp: opponentOf(targetPid),
            self: c.source,
            sourceName: c.name,
            srcColors: srcCard.colors,
            srcType: srcCard.type,
            srcExtraTypes: undefined,
            sourceCardId: c.source.cardId,
            srcInstanceId: c.source.instanceId,
            destroyContext: {},
            targetInstanceId: undefined,
            chosenOption: undefined,
            chosenCardIndex: undefined,
            paySources: undefined,
            usedVia: undefined,
            paidWithSoulCore: undefined,
            soulCoreAtLeave: undefined,
            resolve: (subAction, opts) => {
                resolveAction(state, targetPid, opts?.self !== undefined ? opts.self : c.source, subAction, opts?.targetInstanceId, opts?.sourceColors, opts?.sourceType, opts?.chosenOption, opts?.chosenCardIndex, opts?.sourceCardId)
            },
        }
        const extraToHand = collectOpenedExtraToHand(extraCtx, "ownDeck", targetPid)
        state.revealedCards = { pid: targetPid, cardIds: [...opened], ...(extraToHand.length > 0 ? { extraToHand } : {}) }
        log(
            state,
            `${c.name}：デッキの上から${n}枚をオープンした（${opened.map((id) => getCard(id).name).join("・")}）。` +
                (matched ? `${player.name}のライフは減らない。` : "該当カードがなかったためライフは減る。"),
        )
        const finishAction: EffectAction = { type: "finishLifeLossRevealExcludeInternal", pid: targetPid }
        const suspended = runOpenedExtraToHand(state, finishAction, extraCtx)
        if (suspended) {
            if (matched) {
                delete state.lifeGuardUsedRevealIds
                return { kind: "guarded" }
            }
            state.lifeGuardUsedRevealIds = [...(state.lifeGuardUsedRevealIds ?? []), c.source.instanceId]
            return { kind: "usedMagic" }
        }
        excludeRemainingRevealed(state, targetPid)
        if (matched) {
            delete state.lifeGuardUsedRevealIds
            return { kind: "guarded" }
        }
        state.lifeGuardUsedRevealIds = [...(state.lifeGuardUsedRevealIds ?? []), c.source.instanceId]
        return { kind: "proceed" }
    }
    if (c.kind === "handDiscard") {
        const cardId = player.hand[c.index]
        if (cardId === undefined) return { kind: "none" }
        if (negateCtx !== undefined) {
            const res = tryOfferHandUseNegate(state, targetPid, cardId, { ...negateCtx, candidateLabel: c.label }, false, c.index)
            if (res === "asked") return { kind: "asked" }
            if (res === "negated") return { kind: "proceed" }
        }
        noteCoverage(c.effect, "beforeOwnLifeDamagedFromHand")
        takeFromHand(state, targetPid, c.index)
        putToTrash(state, targetPid, cardId)
        notifyCardsPutToTrashByEffect(state, targetPid, [{ cardId, from: "hand" }])
        if (c.effect.reduceBy !== undefined) {
            const nextLoss = Math.max(0, currentLoss - c.effect.reduceBy)
            if (nextLoss <= 0) {
                log(state, `${player.name}は手札の${c.name}を破棄し、効果によるライフの減少を0にした。`)
                return { kind: "guarded" }
            }
            log(state, `${player.name}は手札の${c.name}を破棄し、効果によるライフの減少を-${c.effect.reduceBy}した（残り${nextLoss}）。`)
            return { kind: "reduced", nextLoss }
        }
        if (c.effect.maxDamage <= 0) {
            log(state, `${player.name}は手札の${c.name}を破棄し、効果によるライフの減少を防いだ。`)
        } else {
            log(state, `${player.name}は手札の${c.name}を破棄し、効果によるライフの減少を${c.effect.maxDamage}に抑えた。`)
        }
        const thenPay: HandLifeGuardThenPay | undefined =
            c.effect.thenPay === "none"
                ? undefined
                : typeof c.effect.thenPay === "object" && "action" in c.effect.thenPay
                  ? { pid: targetPid, cardId, action: c.effect.thenPay.action }
                  : typeof c.effect.thenPay === "object"
                    ? {
                          pid: targetPid,
                          cardId,
                          summonSelf: c.effect.thenPay.summonSelf,
                          ...(c.effect.thenPay.skipOracle === true ? { skipOracle: true as const } : {}),
                      }
                    : { pid: targetPid, cardId, timing: c.effect.thenPay }
        if (c.effect.maxDamage <= 0) {
            finishHandLifeGuardThenPay(state, thenPay)
            return { kind: "guarded" }
        }
        return { kind: "capped", maxDamage: c.effect.maxDamage, ...(thenPay ? { thenPay } : {}) }
    }
    if (c.kind === "trashExcludeReduce") {
        const cardId = takeFromTrash(state, targetPid, c.index, { effectOf: targetPid, sourceCardId: c.cardId })
        if (cardId === null) return { kind: "none" }
        noteCoverage(c.effect, "trashExcludeLifeLossReduce")
        player.excludedCards.push(cardId)
        const nextLoss = Math.max(0, currentLoss - c.effect.reduceBy)
        if (nextLoss <= 0) {
            log(state, `${player.name}はトラッシュの${c.name}をゲームから除外し、効果によるライフの減少を0にした。`)
            return { kind: "guarded" }
        }
        log(state, `${player.name}はトラッシュの${c.name}をゲームから除外し、効果によるライフの減少を-${c.effect.reduceBy}した（残り${nextLoss}）。`)
        return { kind: "reduced", nextLoss }
    }
    if (c.kind === "setBurst") {
        if (!player.burstSet || player.burst !== c.cardId) return { kind: "none" }
        noteCoverage(c.effect, "burst")
        const record = { pid: targetPid, cardId: c.cardId, event: c.effect.event, origin: "set" as const, ignoreCondition: true as const, lifeReduced: 0 }
        log(state, `${player.name}はライフを減らすかわりに、セット中の${c.name}のバーストを発動した。`)
        if (!negateBurstActivation(state, targetPid, c.cardId, { kind: "declare", record })) {
            declareBurst(state, record)
        }
        return { kind: "guarded" }
    }
    if (c.kind === "grandwalkerCores") {
        if ((c.effect.oncePerTurn === true && isOnceUsed(state, targetPid, c.source, c.effect, "triggeredUsedTurn")) || !canPayDomainCores(state, targetPid, c.source, c.effect.count)) return { kind: "none" }
        noteCoverage(c.effect, "lifeDamageDeckMillGuard")
        if (c.effect.oncePerTurn === true) markOnceUsed(state, targetPid, c.source, c.effect, "triggeredUsedTurn")
        takeCoresFromGrandwalker(state, targetPid, c.source, c.effect.count, "void", targetPid, null, `${c.name}の【神域】`)
        log(state, `${player.name}は${c.name}のコア${c.effect.count}個をボイドに置き、ライフの減少を防いだ。`)
        return { kind: "guarded" }
    }
    if (c.kind === "selfToDeckBottom") {
        if (c.effect.oncePerGameByName === true && (player.usedOncePerGameNames ?? []).includes(c.name)) return { kind: "none" }
        const targetSpirit = c.source.braveCombined ? hostsOf(player, c.source)[0] : c.source
        if (!targetSpirit || !battlers(player).some((s) => s.instanceId === targetSpirit.instanceId)) return { kind: "none" }
        if (bounceDenial(state, targetPid, targetSpirit, "deckBottom", true) !== null) return { kind: "none" }
        noteCoverage(c.effect, "lifeDamageDeckMillGuard")
        if (c.effect.oncePerGameByName === true) {
            ;(player.usedOncePerGameNames ??= []).push(c.name)
        }
        returnSpiritToDeckBottom(state, targetPid, targetSpirit, c.name)
        log(state, `${player.name}は${getCard(targetSpirit.cardId).name}をデッキの下に戻し、ライフの減少を防いだ。`)
        return { kind: "guarded" }
    }
    if (c.kind === "discardSelfKourinOrigin") {
        if ((c.source.kourinOrigins?.length ?? 0) < 1) return { kind: "none" }
        noteCoverage(c.effect, "lifeDamageDeckMillGuard")
        const res = applyMoveKourinOrigin({
            state,
            owner: targetPid,
            self: c.source,
            eventTargetId: undefined,
            action: {
                type: "moveKourinOrigin",
                source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" },
                dest: { to: "trash" },
                asCost: true,
            },
            sourceName: c.name,
            srcType: getCard(c.source.cardId).type,
            srcInstanceId: c.source.instanceId,
            asCost: true,
        })
        if (res.status === "failed") return { kind: "none" }
        log(state, `${player.name}は${c.name}の煌臨元カード1枚を破棄し、ライフの減少を防いだ。`)
        return { kind: "guarded" }
    }
    noteCoverage(c.effect, "lifeDamageDeckMillGuard")
    const milled = millDeck(state, targetPid, c.effect.millCount, targetPid, {
        sourceType: getCard(c.source.cardId).type,
        sourceInstanceId: c.source.instanceId,
        sourceCardId: c.source.cardId,
    })
    if (milled < c.effect.millCount) return { kind: "none" }
    log(state, `${player.name}は${c.name}の効果でデッキを上から${milled}枚破棄し、ライフの減少を防いだ。`)
    return { kind: "guarded" }
}

function guardCardOf(state: GameState, pid: PlayerId, c: GuardCandidate): OptionCard {
    switch (c.kind) {
        case "tegamoto":
            return { cardId: c.cardId, zone: "tegamoto", note: "手元から破棄" }
        case "fieldMagic":
            return { cardId: c.cardId, zone: "field", note: "フィールドから破棄" }
        case "handDiscard":
            return { cardId: c.cardId, zone: "hand", note: "手札から破棄" }
        case "handSummon":
            return { cardId: c.cardId, zone: c.zone, note: c.zone === "hand" ? "手札から召喚" : "手元から召喚" }
        case "deckExclude":
            return {
                cardId: c.content.sourceCardId,
                zone: state.players[pid].field.magics.some((m) => m.cardId === c.content.sourceCardId) ? "field" : "trash",
                note: `デッキ${c.content.count}枚を除外`,
            }
        case "freeMagic":
            return { cardId: c.cardId, zone: "hand", note: "使用する" }
        case "deckMill":
            return { cardId: c.source.cardId, zone: "field", note: `デッキ${c.effect.millCount}枚を破棄` }
        case "grandwalkerCores":
            return { cardId: c.source.cardId, zone: "field", note: `コア${c.effect.count}個をボイドに置く` }
        case "revealGuard":
            return { cardId: c.source.cardId, zone: "field", note: `デッキ${c.effect.count}枚をオープン` }
        case "selfToDeckBottom":
            return { cardId: c.source.cardId, zone: "field", note: "デッキの下に戻す" }
        case "discardSelfKourinOrigin":
            return { cardId: c.source.cardId, zone: "field", note: "煌臨元を破棄" }
        case "setBurst":
            return { cardId: c.cardId, zone: "burst", note: "バースト発動" }
        case "trashExcludeReduce":
            return { cardId: c.cardId, zone: "trash", note: "トラッシュから除外" }
    }
}

// 守り方が1つだけのときは、はい・いいえの確認なので、カードから選ぶ欄にしない（CARD_PICK.md §2.2）
function buildOptions(state: GameState, pid: PlayerId, candidates: GuardCandidate[]): { options: string[]; extra: { sourceCardId: string; optionCards?: (OptionCard | null)[] } } {
    const distinct = candidates.filter((c, i) => candidates.findIndex((x) => x.label === c.label) === i)
    return {
        options: [...distinct.map((c) => c.label), declineOptionFor(candidates)],
        extra: { sourceCardId: guardCardOf(state, pid, distinct[0]!).cardId, ...(distinct.length > 1 ? { optionCards: [...distinct.map((c) => guardCardOf(state, pid, c)), null] } : {}) },
    }
}

// 確認の文の頭に出す名前。減らす側でなく、守る効果を持つカードを出す（何の効果で聞かれているか分かるように。2026-12-23 報告）
function guardNames(candidates: GuardCandidate[]): string {
    return [...new Set(candidates.map((c) => c.name))].join("・")
}

// 守り方の判定済みの印を外す。手札のマジックを使った後（usedMagic）に、呼び出し側が同じ効果を最初からやり直すときに使う
export function withoutGuardDecided<A extends { tegamotoGuardDecided?: true }>(action: A): A {
    const copy = { ...action }
    delete copy.tegamotoGuardDecided
    return copy
}

type ApplyGuardResult =
    | { kind: "none" }
    | { kind: "guarded" }
    | { kind: "proceed" }
    | { kind: "asked" }
    | { kind: "usedMagic" }
    | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay }
    | { kind: "reduced"; nextLoss: number }

// 除外判定に失敗した記録の番号を、続きの action の引数で運ぶための形。
// 失敗した記録だけを除いて候補を作り直す（Q26214：禁じられるのは同じ効果のやり直しだけ）
function usedAfterFailure(used: readonly number[], hit: GuardCandidate): number[] {
    return hit.kind === "deckExclude" ? [...used, hit.content.recordId] : [...used]
}

// 非対話：先頭の候補を自動で使い、除外判定に失敗したら使った記録を除いて次の候補も使う
function applyFirstGuard(
    state: GameState,
    targetPid: PlayerId,
    cause: "effect" | "attack",
    plannedLoss: number,
    byOpponent: boolean,
    usedExcludeRecordIds: readonly number[] = [],
): { res: ApplyGuardResult; usedExcludeRecordIds: number[] } {
    let used = [...usedExcludeRecordIds]
    let remainingLoss = plannedLoss
    for (;;) {
        const candidates = usableGuards(state, targetPid, cause, remainingLoss, byOpponent, used)
        if (candidates.length === 0) {
            delete state.lifeGuardUsedRevealIds
            return {
                res: remainingLoss < plannedLoss ? { kind: "capped", maxDamage: remainingLoss } : { kind: "proceed" },
                usedExcludeRecordIds: used,
            }
        }
        const hit = candidates[0]!
        const res = applyGuardCandidate(
            state,
            targetPid,
            hit,
            {
                kind: "tegamotoLifeGuard",
                cause,
                usedExcludeRecordIds: [...used],
            },
            remainingLoss,
        )
        if (res.kind === "reduced") {
            remainingLoss = res.nextLoss
            continue
        }
        if (res.kind === "capped" && remainingLoss < plannedLoss) {
            return { res: { ...res, maxDamage: Math.min(res.maxDamage, remainingLoss) }, usedExcludeRecordIds: used }
        }
        if (res.kind !== "proceed" || (hit.kind !== "deckExclude" && hit.kind !== "revealGuard" && hit.kind !== "handDiscard" && hit.kind !== "handSummon")) return { res, usedExcludeRecordIds: used }
        used = usedAfterFailure(used, hit)
    }
}

function toEffectGuardResult(
    state: GameState,
    actorPid: PlayerId,
    action: Extract<EffectAction, { tegamotoGuardDecided?: true }>,
    self: CardInstance | null,
    res: ApplyGuardResult,
): EffectLifeGuardResult {
    if (res.kind === "none") return { kind: "proceed" }
    if (res.kind === "reduced") return { kind: "capped", maxDamage: res.nextLoss }
    if (res.kind === "usedMagic" && state.pendingChoice !== null) {
        // マジックの解決が済んだら、減る数と残りの守り方を求め直す（判定済みの印を外して同じ効果をやり直す。
        // 失敗した除外の記録の番号は action に残るので、同じ記録はやり直さない）
        pushResumeFrames(state, [{ kind: "action", actorPid, selfInstanceId: self ? self.instanceId : null, action: withoutGuardDecided(action) }])
        return { kind: "asked" }
    }
    return res
}

function askEffectGuard(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    action: Extract<EffectAction, { tegamotoGuardDecided?: true }>,
    self: CardInstance | null,
    sourceName: string,
    candidates: GuardCandidate[],
    usedExcludeRecordIds: readonly number[],
): void {
    const guard = buildOptions(state, targetPid, candidates)
    requestChoice(
        state,
        actorPid,
        `${guardNames(candidates)}：${sourceName}の効果によるライフの減少を防ぎますか？`,
        [],
        false,
        {
            ...action,
            tegamotoGuardDecided: true,
            ...(usedExcludeRecordIds.length > 0 ? { lifeGuardUsedExcludeRecordIds: [...usedExcludeRecordIds] } : {}),
        },
        self,
        "option",
        guard.options,
        targetPid,
        undefined,
        guard.extra,
    )
}

// 効果で targetPid のライフが減る直前に呼ぶ。
// 戻り値: guarded=減少を無効にした / capped=減少上限を抑えた / usedMagic=マジックを解決したので、呼び出し側が最初からやり直す / proceed=そのまま減らす / asked=持ち主に聞いて中断した
export function tegamotoLifeDamageGuardDecision(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    action: Extract<EffectAction, { tegamotoGuardDecided?: true }>,
    self: CardInstance | null,
    sourceName: string,
    chosenOption: string | undefined,
    plannedLoss: number,
): EffectLifeGuardResult {
    // 後段の[ソウルコア]選択からの再入時は、ガード判定はすでに通過済み
    if ("soulChoiceTarget" in action && action.soulChoiceTarget === "life") return { kind: "proceed" }
    if (action.tegamotoGuardDecided !== true && actorPid !== targetPid && tryLifeLossRevealGuard(state, targetPid, actorPid)) {
        return { kind: "guarded" }
    }
    const used = action.lifeGuardUsedExcludeRecordIds ?? []
    const effectiveLoss = action.lifeGuardCap !== undefined ? Math.min(plannedLoss, action.lifeGuardCap) : plannedLoss
    const proceedOrCapped = (): EffectLifeGuardResult => {
        delete state.lifeGuardUsedRevealIds
        return action.lifeGuardCap !== undefined ? { kind: "capped", maxDamage: action.lifeGuardCap } : { kind: "proceed" }
    }
    const candidates = usableGuards(state, targetPid, "effect", effectiveLoss, actorPid !== targetPid, used)
    if (candidates.length === 0) return proceedOrCapped()
    // G47-26（BS47-X09）：手札ガードへの無効化確認を断られた直後は、同じガード候補を聞き直さずにそのまま適用する
    if (state.handUseNegateDeclined?.pid === targetPid) {
        const declined = state.handUseNegateDeclined
        delete state.handUseNegateDeclined
        const hit = candidates.find((c) => c.label === declined.label)
        if (hit) return toEffectGuardResult(state, actorPid, action, self, applyGuardCandidate(state, targetPid, hit, undefined, effectiveLoss))
    }
    if (action.tegamotoGuardDecided === true) {
        if (isDeclineOption(chosenOption)) return proceedOrCapped()
        const hit = candidates.find((c) => chosenOption === c.label)
        if (!hit) return proceedOrCapped()
        const res = applyGuardCandidate(
            state,
            targetPid,
            hit,
            {
                kind: "tegamotoLifeGuard",
                cause: "effect",
                effectAction: action,
                actorPid,
                selfInstanceId: self ? self.instanceId : null,
                usedExcludeRecordIds: [...used],
            },
            effectiveLoss,
        )
        if (res.kind === "asked") return { kind: "asked" }
        if (res.kind === "reduced") {
            // Q8184：まだ減る数が残っていれば、他のトラッシュ除外など残りの守り方を重ねられる
            const remaining = usableGuards(state, targetPid, "effect", res.nextLoss, actorPid !== targetPid, used)
            if (remaining.length === 0) return { kind: "capped", maxDamage: res.nextLoss }
            if (!state.interactiveTargets) {
                const next = applyFirstGuard(state, targetPid, "effect", res.nextLoss, actorPid !== targetPid, used)
                const nextRes = next.res.kind === "proceed" ? ({ kind: "capped", maxDamage: res.nextLoss } as const) : next.res
                return toEffectGuardResult(state, actorPid, { ...action, lifeGuardCap: res.nextLoss, lifeGuardUsedExcludeRecordIds: next.usedExcludeRecordIds }, self, nextRes)
            }
            askEffectGuard(state, actorPid, targetPid, { ...action, lifeGuardCap: res.nextLoss }, self, sourceName, remaining, used)
            return { kind: "asked" }
        }
        if (res.kind === "proceed") {
            // 除外判定に失敗した。使った記録を除いて候補を作り直し、残っていればもう一度聞く（Q26214）
            const usedAfter = usedAfterFailure(used, hit)
            const remaining = usableGuards(state, targetPid, "effect", effectiveLoss, actorPid !== targetPid, usedAfter)
            if (remaining.length === 0) return proceedOrCapped()
            if (!state.interactiveTargets) {
                const next = applyFirstGuard(state, targetPid, "effect", effectiveLoss, actorPid !== targetPid, usedAfter)
                return toEffectGuardResult(state, actorPid, { ...action, lifeGuardUsedExcludeRecordIds: next.usedExcludeRecordIds }, self, next.res)
            }
            askEffectGuard(state, actorPid, targetPid, action, self, sourceName, remaining, usedAfter)
            return { kind: "asked" }
        }
        return toEffectGuardResult(state, actorPid, action, self, res)
    }
    if (!state.interactiveTargets) {
        const first = applyFirstGuard(state, targetPid, "effect", effectiveLoss, actorPid !== targetPid, used)
        return toEffectGuardResult(state, actorPid, { ...action, lifeGuardUsedExcludeRecordIds: first.usedExcludeRecordIds }, self, first.res)
    }
    askEffectGuard(state, actorPid, targetPid, action, self, sourceName, candidates, used)
    return { kind: "asked" }
}

// 非対話の一括ループ用（voidGainedCores）
export function tryTegamotoLifeDamageGuard(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    plannedLoss: number,
): { kind: "guarded" } | { kind: "usedMagic" } | { kind: "proceed" } | { kind: "capped"; maxDamage: number; thenPay?: HandLifeGuardThenPay } {
    if (actorPid !== targetPid && tryLifeLossRevealGuard(state, targetPid, actorPid)) return { kind: "guarded" }
    const { res } = applyFirstGuard(state, targetPid, "effect", plannedLoss, actorPid !== targetPid)
    return res.kind === "none" || res.kind === "asked" ? { kind: "proceed" } : res.kind === "reduced" ? { kind: "capped", maxDamage: res.nextLoss } : res
}

export type AttackLifeGuardResult = {
    kind: "guarded" | "usedMagic" | "proceed" | "asked"
    usedExcludeRecordIds: number[]
}

function askAttackGuard(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
    candidates: GuardCandidate[],
    usedExcludeRecordIds: readonly number[],
): void {
    const guard = buildOptions(state, defenderPid, candidates)
    requestChoice(
        state,
        attackerPid,
        `${guardNames(candidates)}：${getCard(attacker.cardId).name}のアタックによるライフの減少を防ぎますか？`,
        [],
        false,
        {
            type: "applyAttackLifeDamageGuardInternal",
            attackerPid,
            attackerInstanceId: attacker.instanceId,
            ...(usedExcludeRecordIds.length > 0 ? { usedExcludeRecordIds: [...usedExcludeRecordIds] } : {}),
        },
        candidates.map((c) => ("source" in c ? c.source : null)).find((s) => s !== null) ?? null,
        "option",
        guard.options,
        defenderPid,
        undefined,
        guard.extra,
    )
}

// 相手のアタックで defenderPid のライフが減る直前に呼ぶ（battleResolve.ts）。
// 戻り値: "guarded"=減少を無効にした / "usedMagic"=マジックを解決したので、呼び出し側が聞き直す / "proceed"=そのまま減らす / "asked"=持ち主に聞いて中断した
export function attackLifeDamageGuardDecision(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
    plannedLoss: number,
    usedExcludeRecordIds: readonly number[] = [],
): AttackLifeGuardResult {
    if (attackerPid !== defenderPid && tryLifeLossRevealGuard(state, defenderPid, attackerPid)) {
        return { kind: "guarded", usedExcludeRecordIds: [...usedExcludeRecordIds] }
    }
    const candidates = usableGuards(state, defenderPid, "attack", plannedLoss, true, usedExcludeRecordIds)
    if (candidates.length === 0) return { kind: "proceed", usedExcludeRecordIds: [...usedExcludeRecordIds] }
    if (!state.interactiveTargets) {
        const first = applyFirstGuard(state, defenderPid, "attack", plannedLoss, true, usedExcludeRecordIds)
        if (first.res.kind === "guarded") return { kind: "guarded", usedExcludeRecordIds: first.usedExcludeRecordIds }
        if (first.res.kind === "usedMagic") return { kind: "usedMagic", usedExcludeRecordIds: first.usedExcludeRecordIds }
        return { kind: "proceed", usedExcludeRecordIds: first.usedExcludeRecordIds }
    }
    askAttackGuard(state, attackerPid, defenderPid, attacker, candidates, usedExcludeRecordIds)
    return { kind: "asked", usedExcludeRecordIds: [...usedExcludeRecordIds] }
}

// アタックによるライフ減少の置換ガード選択からの再開用（battleResolve.ts）。
// 除外判定に失敗したら、使った記録を除いて残りの守り方をもう一度聞く（Q26214）
export function resolveAttackLifeDamageGuardChoice(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    attacker: CardInstance,
    chosenOption: string | undefined,
    plannedLoss: number,
    usedExcludeRecordIds: readonly number[] = [],
): AttackLifeGuardResult {
    const used = [...usedExcludeRecordIds]
    const candidates = guardCandidates(state, defenderPid, "attack", plannedLoss, true, [], used)
    // G47-26（BS47-X09）：手札ガードへの無効化確認を断られた直後は、同じガード候補を聞き直さずにそのまま適用する
    if (state.handUseNegateDeclined?.pid === defenderPid) {
        const declined = state.handUseNegateDeclined
        delete state.handUseNegateDeclined
        const hit = candidates.find((c) => c.label === declined.label)
        if (hit) {
            const res = applyGuardCandidate(state, defenderPid, hit)
            if (res.kind === "guarded") return { kind: "guarded", usedExcludeRecordIds: used }
            if (res.kind === "usedMagic") return { kind: "usedMagic", usedExcludeRecordIds: used }
        }
        return { kind: "proceed", usedExcludeRecordIds: used }
    }
    if (isDeclineOption(chosenOption)) {
        delete state.lifeGuardUsedRevealIds
        return { kind: "proceed", usedExcludeRecordIds: used }
    }
    const hit = candidates.find((c) => chosenOption === c.label)
    if (!hit) {
        delete state.lifeGuardUsedRevealIds
        return { kind: "proceed", usedExcludeRecordIds: used }
    }
    const res = applyGuardCandidate(state, defenderPid, hit, {
        kind: "tegamotoLifeGuard",
        cause: "attack",
        attackerPid,
        attackerInstanceId: attacker.instanceId,
        usedExcludeRecordIds: used,
    })
    if (res.kind === "asked") return { kind: "asked", usedExcludeRecordIds: used }
    if (res.kind === "guarded") return { kind: "guarded", usedExcludeRecordIds: used }
    if (res.kind === "usedMagic") return { kind: "usedMagic", usedExcludeRecordIds: used }
    if (res.kind === "proceed") {
        const usedAfter = usedAfterFailure(used, hit)
        const remaining = usableGuards(state, defenderPid, "attack", plannedLoss, true, usedAfter)
        if (remaining.length === 0) {
            delete state.lifeGuardUsedRevealIds
            return { kind: "proceed", usedExcludeRecordIds: usedAfter }
        }
        askAttackGuard(state, attackerPid, defenderPid, attacker, remaining, usedAfter)
        return { kind: "asked", usedExcludeRecordIds: usedAfter }
    }
    return { kind: "proceed", usedExcludeRecordIds: used }
}

function runHandLifeGuardThenPay(state: GameState, thenPay: HandLifeGuardThenPay, chosenOption: string | undefined, flashTaxPaid = false): void {
    const { pid, cardId } = thenPay
    if (state.winner) return
    const card = getCard(cardId)
    if ("action" in thenPay) {
        // FW1-5（BS48-036）：破棄の続きをそのまま発揮する（任意確認なし。「さらに」）
        resolveAction(state, pid, null, thenPay.action, undefined, card.colors, card.type, undefined, undefined, cardId)
        return
    }
    if ("summonSelf" in thenPay) {
        const player = state.players[pid]
        const trashIndex = player.trashCards.lastIndexOf(cardId)
        if (trashIndex < 0) return
        const denial = summonDenial(state, { pid, cardId, from: "trash", cause: "effect", paid: true })
        if (denial !== null) {
            log(state, `${card.name}：${denial}：召喚できなかった。`)
            return
        }
        const { cost } = resolveEffectPay(state, pid, card, thenPay.summonSelf, {
            fromHand: false,
            effectSummon: true,
            effectSourceColors: card.colors,
            summonSuppression: undefined,
        })
        const toll = summonVoidToll(state, card, pid, undefined)
        if (!voidTollPayable(state, pid, toll) || player.reserve + costSpendableField(state, pid) < summonMinCores(state, pid, card) + cost + toll) {
            log(state, `${card.name}：コストのコアが足りないため召喚しなかった。`)
            return
        }
        if (state.interactiveTargets && chosenOption === undefined) {
            requestChoice(
                state,
                pid,
                `${card.name}：コスト${cost}を支払ってこのカードを召喚しますか？`,
                [],
                true,
                {
                    type: "handLifeGuardThenPay",
                    pid,
                    cardId,
                    summonSelf: thenPay.summonSelf,
                    ...(thenPay.skipOracle === true ? { skipOracle: true as const } : {}),
                },
                null,
                "option",
                [`コスト${cost}を支払って召喚する`],
                pid,
            )
            return
        }
        summonFreeFromTrashIndex(state, pid, card.name, trashIndex, {
            effectPay: thenPay.summonSelf,
            ...(thenPay.skipOracle === true ? { skipOracle: true as const } : {}),
            effectSourceColors: card.colors,
        })
        return
    }
    const { timing } = thenPay
    if (timing === "flash" && flashUseDenial(state, pid)) {
        log(state, `${card.name}：効果により、このバトルの間フラッシュ効果を発揮できない。`)
        return
    }
    const entry = card.effects.find((e): e is Extract<EffectDef, { kind: "magic" }> => e.kind === "magic" && e.timing === timing)
    if (!entry) return
    const cost = effectiveCost(state, pid, card, false, [], false, false)
    if (!canPayMagicCost(state, pid, cost) || (timing === "flash" && !flashTaxPaid && !canPayEffectFlashTax(state, pid, cost))) {
        log(state, `${card.name}：コストのコアが足りないため発揮しなかった。`)
        return
    }
    if (state.interactiveTargets && chosenOption === undefined && !flashTaxPaid) {
        const timingLabel = timing === "main" ? "メイン" : "フラッシュ"
        requestChoice(
            state,
            pid,
            `${card.name}：コスト${cost}を支払って${timingLabel}効果を発揮しますか？`,
            [],
            true,
            { type: "handLifeGuardThenPay", pid, cardId, timing },
            null,
            "option",
            [`コスト${cost}を支払って発揮する`],
            pid,
        )
        return
    }
    if (timing === "flash") {
        const res = chargeEffectFlashUse(state, pid, {
            paid: flashTaxPaid,
            again: { type: "handLifeGuardThenPay", pid, cardId, timing, flashTaxPaid: true },
            selfInstanceId: null,
            sourceCardId: cardId,
            needAfterCores: cost,
        })
        if (res !== "go") return
    }
    payMagicCostThenResolve(state, pid, cardId, cost, entry.action, { usedVia: "handLifeGuard" })
}

// ライフ減少が上限に抑えられた直後に呼ぶ。選択待ち中なら resumeStack に積み、そうでなければ即座に実行する
export function finishHandLifeGuardThenPay(state: GameState, thenPay: HandLifeGuardThenPay | undefined): void {
    if (!thenPay || state.winner) return
    if (state.pendingChoice !== null) {
        pushResumeFrames(state, [
            {
                kind: "action",
                actorPid: thenPay.pid,
                selfInstanceId: null,
                action: { type: "handLifeGuardThenPay", ...thenPay },
            },
        ])
        return
    }
    runHandLifeGuardThenPay(state, thenPay, undefined)
}

// beforeOwnLifeDamagedFromHand（BS38-073 / G47-8 BS47-040）で手札から破棄した直後、コストを支払ってフラッシュ/メイン効果を発揮または自身を召喚する
export const handLifeGuardThenPayHandler: ActionHandler<"handLifeGuardThenPay"> = (ctx, action) => {
    runHandLifeGuardThenPay(ctx.state, action, ctx.chosenOption, action.flashTaxPaid === true)
}

export const freeMagicOnLifeLossUseHandler: ActionHandler<"freeMagicOnLifeLossUse"> = (ctx, action) => {
    const { state } = ctx
    const player = state.players[action.pid]
    const index = player.hand.indexOf(action.cardId)
    if (index === -1) return
    const data = getCard(action.cardId)
    const effect = data.effects.find((e): e is Extract<EffectDef, { kind: "freeMagicOnLifeLoss" }> => e.kind === "freeMagicOnLifeLoss")
    if (effect) noteCoverage(effect, "freeMagicOnLifeLoss")
    takeFromHand(state, action.pid, index)
    log(state, `${player.name}は手札の${data.name}をコストを支払わずに使用した。`)
    useMagicByEffect(state, action.pid, action.cardId, "flash", false, undefined, false, undefined, undefined, true)
}

// BSC33-056 の除外判定の後、「その後、このカードを自分のフィールドに置ける」。
// 対話ありでは、ライフ減少の処理が済んだ後に聞くため再開スタックへ積む（判定の最中に聞くと減少処理と競合する）。
// 非対話では placeSelfOnField の ask と同じく自動で置く。すでにフィールドに置いてある／どこにも無いときは聞かない
// （置いた後もターン中の記録は残り、2回目の減少でも使える読み。Q26215 は再使用の禁止で、記録の消去ではない）
function queueLifeGuardPlaceSelfOnField(state: GameState, pid: PlayerId, cardId: string): void {
    if (state.winner) return
    const player = state.players[pid]
    const placeable = inUseOf(state, pid, cardId) || player.burst === cardId || player.trashCards.includes(cardId)
    if (!placeable) return
    if (!state.interactiveTargets) {
        placeMagicCardOnField(state, pid, cardId)
        return
    }
    pushResumeFrames(state, [
        { kind: "action", actorPid: pid, selfInstanceId: null, action: { type: "lifeGuardPlaceSelfOnField", pid, cardId, ask: true } },
    ])
}

export const lifeGuardPlaceSelfOnFieldHandler: ActionHandler<"lifeGuardPlaceSelfOnField"> = (ctx, action) => {
    const { state } = ctx
    const { pid, cardId } = action
    if (state.winner) return
    const player = state.players[pid]
    const placeable = inUseOf(state, pid, cardId) || player.burst === cardId || player.trashCards.includes(cardId)
    if (!placeable) return
    if (action.ask === true) {
        if (!state.interactiveTargets) {
            placeMagicCardOnField(state, pid, cardId)
            return
        }
        requestChoice(
            state,
            pid,
            `${getCard(cardId).name}：このマジックカードを自分のフィールドに置きますか？`,
            [],
            true,
            { type: "lifeGuardPlaceSelfOnField", pid, cardId },
            null,
            "option",
            ["置く"],
            pid,
            undefined,
            { sourceCardId: cardId, confirm: true },
        )
        return
    }
    // confirm の確認は選んだラベルを渡さず、断ると action 自体が解決されない（choice.ts）。ここに来たら置く
    placeMagicCardOnField(state, pid, cardId)
}

function excludeRemainingRevealed(state: GameState, pid: PlayerId): void {
    const zone = state.revealedCards
    if (!zone) return
    if (zone.cardIds.length > 0) {
        state.players[pid].excludedCards.push(...zone.cardIds)
    }
    delete state.revealedCards
}

export const finishLifeLossRevealExcludeHandler: ActionHandler<"finishLifeLossRevealExcludeInternal"> = (ctx, action) => {
    excludeRemainingRevealed(ctx.state, action.pid)
}
