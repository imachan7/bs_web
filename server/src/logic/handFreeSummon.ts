// 手札のカード自身が誘発してコストを支払わずに召喚できる効果（kind:"freeSummonFromHand"）の監視
import { instKind, cardNameIs, handCardBanned, hostsOf, isMagicCard, magicEffectsOf, matchesTarget, tegamotoCardsBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { hasMagicRestriction } from "../../../shared/cost"
import { bounceDenial as sharedBounceDenial } from "../../../shared/rules/bounceGate"
import { costPayPlan } from "../../../shared/rules/coreGate"
import { zoneSpiritEffectTaxFor } from "../../../shared/rules/handCardTax"
import { trashCardEffectsDisabled } from "../../../shared/rules/constraints"
import { isGrandwalkerSkillEffect } from "../../../shared/rules/grandwalker"
import { cardNameContains } from "../../../shared/rules/targetFilter"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { effectSources, hasAtLeastColors, instColors } from "../../../shared/rules/level"
import { entryActive } from "../../../shared/rules/effectStop"
import { effectSourceTypeMatches } from "../../../shared/rules/resistance"
import { spiritHasFamily } from "../../../shared/rules/keywordState"
import { matchesPick as matchesCardPick } from "../../../shared/rules/cardPick"
import { noteCoverage } from "../../../shared/coverage"
import type { CardData, CardInstance, CardPick, CardType, Color, EffectAction, EffectDef, EffectPay, GameState, Keyword, KourinMode, PendingChoice, PlayerId, ResumeFrame } from "../type"
import type { HandFreeSummonInfo, MagicUsedDecision, PresentedHandCard } from "../types/choice"
import type { HandSummonBeforeResolved } from "../types/handSummonBefore"
import type { ActionHandler } from "./actions/types"
import { currentLevel, findBattler, findInstanceAnywhere, getCard, log, noteBraveHostChoice, opponentOf, pushResumeFrames, pushSameEffectContinuation, requestTrashReturn, resolveInOrder, summonMinCores, suspend } from "./GameState"
import { discardDeclinedFaceDown } from "./zones/tegamotoLeave"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"
import { offerMilledSourceToHand } from "./zones/mill"
import type { DeckEffectSourceInfo } from "./deckSourceMatch"
import { hasDerivedForEffect, settleDerived } from "./derivedSettle"
import { payZoneSpiritEffectTax } from "./effectTax"
import { braveCombineCandidates } from "../../../shared/summon"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import type { CollectedTrigger } from "./blockDeclared"
import { summonPayPlan } from "./summonCores"
import { summonFreeFromHandIndex, summonFreeFromTegamotoFaceDownIndex, summonFreeFromTegamotoIndex, summonFreeFromTrashIndex } from "./summon"
import { returnSpiritToDeckBottom, returnSpiritToHand } from "./bounce"
import { alsoOnReturnCovers } from "./bounceGate"
import { destroyCombinedBrave } from "./brave"
import { destroySpirit } from "./removal"
import { withCoresGainedCount } from "./eventCards"
import { fireFieldEventTriggers, queueHandReduced, type FieldEventExtraItem, type LifeLossCause } from "./fieldEventTriggers"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { matchesPick } from "./actions/revealAction"
import { tryOfferHandUseNegate } from "./magic/negate"
import { doKourinByMode } from "./keywords/kourin"
import { effectMagicUseDenial, useMagicByEffect } from "./magic/effectUse"
import { chargeEffectFlashUse } from "./flashUseTax"
import { notifyOwnFieldMagicPlacedTrashReturn } from "./trashFieldMagicReturn"
import { canPayMagicFreeUseSurcharge, payMagicFreeUseSurcharge } from "./magic/freeUseSurcharge"
import { magicTargetMissing } from "./magic/targetRequirement"
import { moveSoulCore, normalTrashOf, soulCoreInTrash } from "./soulCore"
import { soulCoreFromTrashBlocked } from "../../../shared/rules/constraints"
import { unpayablePayReason } from "./actions/pay"
import { targetableSpirits } from "./targeting"
import { placeDenial, summonDenial } from "./summonGate"
import { resistanceAgainst, resolveAction } from "./EffectModules"

function effectPayPhrase(pay: EffectPay): string {
    if (pay === "free") return "コストを支払わずに"
    if (pay === "cost") return "コストを支払って"
    if (pay === "fieldCoresOnly") return "フィールドのコアだけでコストを支払って"
    if ("fixed" in pay) return `${pay.fixed}コスト支払って`
    if ("allFor" in pay) return `${pay.allFor}コストで召喚コストすべてを支払って`
    if ("fromGrandwalker" in pay) return `創界神ネクサスから${pay.fromGrandwalker.count}コストをボイドに支払って`
    if ("minusPerLastMoved" in pay) return `戻した枚数×-${pay.minusPerLastMoved}コストで`
    if ("fixedWithOpponentCores" in pay) return `${pay.fixedWithOpponentCores.cost}コスト支払って`
    return `コスト${pay.as}として`
}

export function effectPayLabel(cardId: string, zone: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown", pay: EffectPay): string {
    const zoneLabel = zone === "trash" ? "トラッシュ" : zone === "tegamoto" ? "手元" : zone === "tegamotoFaceDown" ? "裏向きの手元" : "手札"
    const verb = getCard(cardId).type === "nexus" ? "配置" : "召喚"
    const payText = pay === "free" ? `コスト不払い${verb}` : `${effectPayPhrase(pay)}${verb}`
    return `${getCard(cardId).name}（${zoneLabel}からの${payText}）`
}

export function handSummonMinMaintain(state: GameState, pid: PlayerId, card: CardData): number {
    if (card.type === "brave" && braveCombineCandidates(state, pid, card.cardId).length > 0) return 0
    return summonMinCores(state, pid, card)
}

export function canPayHandSummon(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    zone: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown",
    pay: EffectPay,
    minMaintain: number,
): boolean {
    const zoneTax = zone !== "trash" && card.type === "spirit" ? zoneSpiritEffectTaxFor(state, pid).cost : 0
    if (!isEffectPayPaid(pay)) {
        if (zoneTax > 0 && costPayPlan(state, pid, minMaintain + zoneTax, undefined, false) === null) return false
        return canPayFreeSummonSurcharge(state, pid, card, minMaintain, false, false, undefined, card.colors, undefined)
    }
    const origin = zone === "trash" ? "trash" : zone === "tegamoto" || zone === "tegamotoFaceDown" ? "tegamoto" : undefined
    const { cost } = resolveEffectPay(state, pid, card, pay, {
        fromHand: zone === "hand",
        ...(origin !== undefined ? { origin } : {}),
        effectSummon: true,
        effectSourceColors: card.colors,
        summonSuppression: undefined,
    })
    const toll = summonVoidToll(state, card, pid, undefined)
    if (zoneTax > 0 && costPayPlan(state, pid, cost + minMaintain + toll + zoneTax, undefined, false) === null) return false
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + minMaintain + toll, false, false, undefined, minMaintain) !== null
}

// 相手の効果（または own:true なら自分の効果・《神託》）でボイドからコアが増えたとき、手札の「召喚できる」すべて（Q5531・Q5537・Q27214・G46-8）
export function coresGainedFromVoidHandItems(
    state: GameState,
    pid: PlayerId,
    gained: number,
    causeSide: "own" | "opponent" = "opponent",
    byOracle = false,
): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "coresGainedFromVoid")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "coresGainedFromVoid") continue
        const wantSide = effect.ownerSide ?? "opponent"
        if (wantSide !== causeSide) continue
        if (byOracle && effect.alsoOracle !== true) continue
        if (effect.pay !== "free" && !canPayHandSummon(state, pid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.then === undefined ? undefined : withCoresGainedCount(effect.then, gained)
        items.push({
            key: `handFreeSummonOnCoresGained:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay, ...(then !== undefined ? { then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 【覚醒】で自分のスピリットが消滅したとき、手札の「コストを支払わずに召喚できる」すべて（Q5512）
export function awakenVanishHandItems(state: GameState, pid: PlayerId, vanished: CardInstance): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritVanishedByAwaken")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        if (!canPayHandSummon(state, pid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const nth = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({
            groupOnce: `handFreeSummon:${vanished.waiting?.event ?? ""}:${pid}:${cardId}:${nth}`,
            key: `handFreeSummonOnAwakenVanish:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 自分のスピリットがフィールドを離れたこと（破壊／相手の効果で手札・デッキに戻る）で、
// 手札のこのカードの freeSummonFromHand（event:"ownSpiritDestroyed"）が誘発するか。
// 破壊側（removal.ts）と戻る側（returnByOpponentHandItems）で同じ照合を使う
export type LeftFieldHandCause =
    | { kind: "destroyed"; byOpponentEffect: boolean; byOpponentSpirit: boolean; byOpponentEffectOnly: boolean }
    | { kind: "vanished"; byOpponentEffect: boolean }
    | { kind: "returnedByOpponent"; to: string }

export function matchesLeftFieldHandCard(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    left: CardInstance,
    cause: LeftFieldHandCause,
    zone: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown" = "hand",
): Extract<EffectDef, { kind: "freeSummonFromHand"; event: "ownSpiritDestroyed" }> | null {
    if (zoneSpiritEffectsDisabled(state, cardId)) return null
    if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) return null
    if (zone === "tegamoto" && tegamotoCardsBanned(state, pid, cardId) !== null) return null
    if (zone === "tegamotoFaceDown" && tegamotoCardsBanned(state, pid, undefined, true) !== null) return null
    if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) return null
    const effect = getCard(cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "freeSummonFromHand"; event: "ownSpiritDestroyed" }> =>
            e.kind === "freeSummonFromHand" &&
            e.event === "ownSpiritDestroyed" &&
            (cause.kind !== "returnedByOpponent" ||
                (e.alsoOnReturnByOpponent !== undefined && alsoOnReturnCovers({ alsoOnReturn: e.alsoOnReturnByOpponent }, cause.to))),
    )
    if (!effect) return null
    if (!effect.zones.includes(zone)) return null
    if (effect.oncePerTurnByName && isFreeSummonByNameUsed(state, pid, cardId)) return null
    if (cause.kind === "destroyed") {
        if (effect.cause.destroyed === "opponent" && !cause.byOpponentEffect) return null
        if (effect.cause.destroyed === "opponentEffect" && !cause.byOpponentEffectOnly) return null
        if (effect.byOpponentSpirit && !cause.byOpponentSpirit) return null
    } else if (cause.kind === "vanished") {
        if (effect.cause.vanished === "none") return null
        if ((effect.cause.vanished === "opponent" || effect.cause.vanished === "opponentEffect") && !cause.byOpponentEffect) return null
    }
    // この kind の filter は色・コストなど静的な軸だけ。self 相対のBP軸はここでは解決しないので除外する
    if (effect.filter) {
        const { maxBp: _maxBp, minBp: _minBp, exactBp: _exactBp, ...resolvedFilter } = effect.filter
        if (!matchesTarget(state, pid, left, resolvedFilter, undefined)) return null
    }
    if (!canPayHandSummon(state, pid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) return null
    return effect
}

// 相手の効果で手札・デッキ・手元・除外へ離れるとき、手札の「コストを支払わずに召喚できる」
// （freeSummonFromHand.alsoOnReturnByOpponent。BS37-047-1・Q6023／BSC35-XXA01・Q12447）を戻りの誘発と同じ列に並べる
export function returnByOpponentHandItems(state: GameState, pid: PlayerId, returned: CardInstance, event: string, to: string): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const seen: Record<string, number> = {}
    const scan = (zone: "hand" | "trash" | "tegamoto", cards: readonly string[]): void => {
        for (const cardId of cards) {
            const effect = matchesLeftFieldHandCard(state, pid, cardId, returned, { kind: "returnedByOpponent", to }, zone)
            if (!effect) continue
            noteCoverage(effect, "freeSummonFromHand")
            const seenKey = `${zone}:${cardId}`
            const nth = (seen[seenKey] = (seen[seenKey] ?? 0) + 1)
            const returnOneOpt = effect.returnOneLeavingOwnToHand
            const thenPart =
                returnOneOpt !== undefined
                    ? { then: { type: "returnOneLeavingByHandSummonInternal" as const, filter: returnOneOpt.filter, sourceName: getCard(cardId).name, sourceCardId: cardId } }
                    : effect.then !== undefined
                      ? { then: effect.then }
                      : {}
            items.push({
                groupOnce: `handFreeSummon:${event}:${pid}:${zone}:${cardId}:${nth}`,
                key: `handFreeSummonOnReturn:${pid}:${zone}:${cardId}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                action: {
                    type: "resolveHandFreeSummon",
                    pid,
                    cardId,
                    pay: effect.pay,
                    ...(zone !== "hand" ? { zone } : {}),
                    ...(effect.oncePerTurnByName ? { oncePerTurnByName: true as const } : {}),
                    summonedBy: cardId,
                    ...thenPart,
                },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    }
    const player = state.players[pid]
    scan("hand", player.hand)
    scan("trash", player.trashCards)
    scan("tegamoto", player.tegamoto)
    return items
}

// Q8489（BS54-010）：場から相手の効果で手札に戻ったカード自身を手札から召喚する候補を返す（移動後に呼ぶ）
export function selfReturnedToHandFreeSummonAction(state: GameState, pid: PlayerId, returned: CardInstance, handCardId: string): EffectAction | null {
    if (!state.players[pid].hand.includes(handCardId)) return null
    const effect = matchesLeftFieldHandCard(state, pid, handCardId, returned, { kind: "returnedByOpponent", to: "hand" }, "hand")
    if (!effect) return null
    noteCoverage(effect, "freeSummonFromHand")
    const returnOneOpt = effect.returnOneLeavingOwnToHand
    const thenPart =
        returnOneOpt !== undefined
            ? { then: { type: "returnOneLeavingByHandSummonInternal" as const, filter: returnOneOpt.filter, sourceName: getCard(handCardId).name, sourceCardId: handCardId } }
            : effect.then !== undefined
              ? { then: effect.then }
              : {}
    return {
        type: "resolveHandFreeSummon",
        pid,
        cardId: handCardId,
        pay: effect.pay,
        ...(effect.oncePerTurnByName ? { oncePerTurnByName: true as const } : {}),
        summonedBy: handCardId,
        ...thenPart,
    }
}

function matchesMagicUsedHandCard(
    state: GameState,
    pid: PlayerId,
    magicCard: CardData,
    handCardId: string,
    fromHand?: boolean,
): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId) || handCardBanned(state, pid, handCardId) !== null) return null
    const effect = getCard(handCardId).effects.find(
        (e) => e.kind === "freeSummonFromHand" && (e.event === "ownMagicUsed" || e.event === "ownMagicUsedOrBurst"),
    )
    if (!effect || effect.kind !== "freeSummonFromHand") return null
    if (effect.event === "ownMagicUsedOrBurst") {
        if (!effect.zones.includes("hand")) return null
        if (effect.useFrom === "hand" && fromHand !== true) return null
        if (!isMagicCard(magicCard, "revealed", state, pid)) return null
        if (!matchesPick(magicCard.cardId, effect.magicPick)) return null
        return effect
    }
    if (effect.event !== "ownMagicUsed") return null
    if (effect.phase !== undefined && state.phase !== effect.phase) return null
    if (effect.turn === "own" && pid !== state.turnPlayer) return null
    if (effect.turn === "opponent" && pid === state.turnPlayer) return null
    if (effect.magicPick && !matchesPick(magicCard.cardId, effect.magicPick)) return null
    return effect
}

// マジック本体の効果解決後・派生効果の解決前に手札の該当カードを提示する（Q5582・Q19638）
export function presentMagicUsedHandCards(state: GameState, pid: PlayerId, card: CardData, fromHand?: boolean): PresentedHandCard[] {
    const counts = new Map<string, number>()
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId, fromHand)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        counts.set(cardId, (counts.get(cardId) ?? 0) + 1)
    }
    const presented: PresentedHandCard[] = []
    for (const [cardId, count] of counts) {
        presented.push({ cardId, count })
        const name = getCard(cardId).name
        log(state, count > 1 ? `${name}を提示した（${count}枚）。` : `${name}を提示した。`)
    }
    return presented
}

// 自分のマジック使用の効果発揮後に手札から召喚できるカードすべて（Q5581・Q5582・Q19638）。
// 派生効果があるときは派生効果の解決前に提示したカードだけを候補にする（2026-12-14 ユーザー確認：派生効果のドローで引いたカードは召喚できない）
export function magicUsedHandItems(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    presented?: PresentedHandCard[],
    fromHand?: boolean,
): MagicUsedDecision["own"] {
    const items: MagicUsedDecision["own"] = []
    const pushItem = (cardId: string, pay: EffectPay, then?: EffectAction) => {
        items.push({
            key: `handFreeSummonOnMagicUsed:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", pay),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandFreeSummon", pid, cardId, pay, ...(then !== undefined ? { then } : {}) },
            },
        })
    }
    if (presented !== undefined) {
        for (const entry of presented) {
            const effect = matchesMagicUsedHandCard(state, pid, card, entry.cardId, fromHand)
            if (!effect) continue
            const inHand = state.players[pid].hand.filter((id) => id === entry.cardId).length
            const usable = Math.min(entry.count, inHand)
            if (usable <= 0) continue
            noteCoverage(effect, "freeSummonFromHand")
            for (let i = 0; i < usable; i++) pushItem(entry.cardId, effect.pay, effect.then ?? undefined)
        }
        return items
    }
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId, fromHand)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId, effect.pay, effect.then ?? undefined)
    }
    return items
}

// 手札の破棄で「場の発生源の継続効果」から付く無償でない召喚（grantSummonOnHandDiscarded・BS50-062-2）。
// カード自身の freeSummonFromHandOnDiscarded が無いときだけ使う。破棄したのが発生源の持ち主の系統を持つスピリットの効果のときだけ当たる。
function grantedHandDiscardSummon(
    state: GameState,
    targetPid: PlayerId,
    cardId: string,
    sourceType: CardType | undefined,
    sourcePid: PlayerId,
): { def: Extract<EffectDef, { kind: "grantSummonOnHandDiscarded" }>; pay: EffectPay } | undefined {
    if (sourcePid !== targetPid) return undefined
    if (!effectSourceTypeMatches(["spirit"], sourceType, state.currentEffectSource?.extraSourceTypes)) return undefined
    const card = getCard(cardId)
    for (const src of effectSources(state, targetPid)) {
        const level = currentLevel(src).level
        for (const eff of getCard(src.cardId).effects) {
            if (eff.kind !== "grantSummonOnHandDiscarded") continue
            if (!entryActive(state, targetPid, src, eff, level)) continue
            if (eff.turn === "own" && state.turnPlayer !== targetPid) continue
            if (!discarderHasFamily(state, targetPid, eff.sourceFamily)) continue
            if (!matchesCardPick(cardId, eff.pick, undefined, src.cardId, state, targetPid, "trash", { pid: targetPid, colors: card.colors, type: card.type })) continue
            return { def: eff, pay: eff.pay }
        }
    }
    return undefined
}

// 破棄を引き起こした自分のスピリットが系統を持つか（付与された系統も含む）。場を離れていれば発生源の系統の控えで見る
function discarderHasFamily(state: GameState, pid: PlayerId, family: string): boolean {
    const src = state.currentEffectSource
    if (src?.instanceId === undefined) return false
    const inst = findInstanceAnywhere(state, src.instanceId)
    if (inst !== undefined) return spiritHasFamily(state, pid, inst, family)
    return src.families?.includes(family) === true
}

// 手札のカード自身が持つ「〜の効果で手札から破棄されるとき/破棄されたとき、〜召喚できる」。
// 破棄されてトラッシュに置かれた直後に呼ぶ。複数枚同時に破棄された場合も1枚ずつ確認・召喚する（Q5928）。
export function tryFreeSummonOnHandDiscard(
    state: GameState,
    targetPid: PlayerId,
    cardId: string,
    sourceType: CardType | undefined,
    sourcePid: PlayerId,
    handDiscardSource?: DeckEffectSourceInfo, // 手札から破棄した効果の発生源（創界神ヘラの【神技】など）。渡された呼び元だけ、手札に加える選択を出す（BS50-024-1）
): boolean {
    if (state.winner) return false
    // 破棄されてトラッシュに置かれた後に発揮するため、トラッシュでの効果封じも受ける（Q7346）
    if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, targetPid, cardId) !== null || trashCardEffectsDisabled(state, cardId, targetPid)) return false
    if (handDiscardSource !== undefined) offerMilledSourceToHand(state, targetPid, [cardId], handDiscardSource, false, "hand")
    const matchesDiscardByAtom = (by: import("../types/effectDefSelfSummon").HandDiscardByAtom): boolean => {
        if (by === "opponentSpirit") return sourceType === "spirit" && sourcePid !== targetPid
        if (by === "opponent") return sourcePid !== targetPid
        if (by === "ownEffect") return sourcePid === targetPid
        if (by === "any") return true
        if (typeof by === "object" && "ownGrandwalkerSkill" in by) {
            return sourcePid === targetPid && isGrandwalkerSkillEffect(state, targetPid, state.currentEffectSource?.cardId, state.currentEffectSource?.effectDefId, by.ownGrandwalkerSkill)
        }
        // カード名に指定語を含む自分のスピリットの効果だけ（BSC34-013-1。発生源は currentEffectSource の個体。付与・変更した名前も数える）
        if (typeof by === "object" && "ownSpiritNameContains" in by) {
            const src = state.currentEffectSource?.instanceId !== undefined ? findInstanceAnywhere(state, state.currentEffectSource.instanceId) : undefined
            return sourcePid === targetPid && sourceType === "spirit" && src !== undefined && cardNameContains(src, by.ownSpiritNameContains)
        }
        // 指定したカード名の自分のカードの効果だけ（F5253-33・BS53-057。創界神ネクサスや【転神】中も含む）
        if (typeof by === "object" && "ownCardName" in by) {
            if (sourcePid !== targetPid) return false
            const src = state.currentEffectSource?.instanceId !== undefined ? findInstanceAnywhere(state, state.currentEffectSource.instanceId) : undefined
            if (src !== undefined) return cardNameIs(src, by.ownCardName)
            return state.currentEffectSource?.cardId !== undefined && getCard(state.currentEffectSource.cardId).name === by.ownCardName
        }
        const _exhaustive: never = by
        throw new Error(`想定外の freeSummonFromHandOnDiscarded.by: ${String(_exhaustive)}`)
    }
    const matchesDiscardBy = (by: Extract<EffectDef, { kind: "freeSummonFromHandOnDiscarded" }>["by"]): boolean => {
        if (typeof by === "object" && "anyOf" in by) {
            if (by.anyOf.length < 2) throw new Error(`freeSummonFromHandOnDiscarded.by.anyOf は2件以上必要: ${by.anyOf.length}`)
            return by.anyOf.some((atom) => matchesDiscardByAtom(atom))
        }
        return matchesDiscardByAtom(by)
    }
    const own = getCard(cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "freeSummonFromHandOnDiscarded" }> =>
            e.kind === "freeSummonFromHandOnDiscarded" && e.zone === undefined && matchesDiscardBy(e.by),
    )
    const granted = own === undefined ? grantedHandDiscardSummon(state, targetPid, cardId, sourceType, sourcePid) : undefined
    if (own === undefined && granted === undefined) return false
    const pay: EffectPay = own !== undefined ? own.pay : granted!.pay
    const then = own?.then
    const player = state.players[targetPid]
    const card = getCard(cardId)
    if (!canPayHandSummon(state, targetPid, card, "trash", pay, handSummonMinMaintain(state, targetPid, card))) return false
    const index = player.trashCards.lastIndexOf(cardId)
    if (index === -1) return false
    if (own !== undefined) noteCoverage(own, "freeSummonFromHandOnDiscarded")
    else noteCoverage(granted!.def, "grantSummonOnHandDiscarded")
    if (state.pendingChoice) {
        // 同時に複数枚破棄された2枚目以降：前の確認待ちの解決後に続けて提示する（Q5928）
        pushSameEffectContinuation(state, [{
            kind: "action",
            selfInstanceId: null,
            actorPid: targetPid,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "askNext", candidates: [{ pid: targetPid, cardId, zone: "trash", pay, ...(then !== undefined ? { then } : {}) }] },
        }])
        return true
    }
    if (state.interactiveTargets) {
        suspend(state, {
            pid: targetPid,
            kind: "option",
            prompt: `${card.name}：破棄されたこのカードを、${effectPayPhrase(pay)}召喚しますか？`,
            candidates: [],
            options: ["召喚する"],
            optional: true,
            confirm: true,
            trashFreeSummon: { pid: targetPid, cardId, trashIndex: index, pay, ...(then !== undefined ? { then } : {}) },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return true
    }
    const summonOpts =
        isEffectPayPaid(pay) || then !== undefined
            ? {
                  ...(isEffectPayPaid(pay) ? { effectPay: pay } : {}),
                  ...(then !== undefined ? { then } : {}),
              }
            : undefined
    summonFreeFromTrashIndex(state, targetPid, card.name, index, summonOpts)
    return true
}

// 自分のライフが減ったとき（ownLifeLost の列）、手札／トラッシュの「召喚できる」すべて。同名が複数あれば1枚ずつ（BSC24-003-1）。
// 場の「自分のライフが減ったとき」の誘発と同じ列に並び、順番はターンプレイヤーが選ぶ（2026-12-23 ユーザー確認）。
// 見るゾーンはエントリの zones が決める（F3435-31：PB02-G08 はトラッシュ限定。トラッシュの効果が止まっている間は出さない）。
// cause が分からない（lifeLossCause を渡さない）減少は、相手のスピリットによるものとは扱わない
export function lifeReducedHandItems(state: GameState, pid: PlayerId, cause: LifeLossCause | undefined): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    const byOpponent = cause !== undefined && cause.pid !== pid && cause.kind !== "cost"
    const byOpponentSpirit = byOpponent && cause.sourceType === "spirit"
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownLifeLost")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownLifeLost") continue
            if (!effect.zones.includes(zone)) continue
            if (effect.cause === "opponent" && !byOpponent) continue
            if (effect.cause === "opponentSpirit" && !byOpponentSpirit) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && pid === state.turnPlayer) continue
            }
            // 減った後のライフで判定する（呼ばれるのはライフが減ったあと）
            if (effect.condition && player.life > effect.condition.ownLifeAtMost) continue
            // 維持コア・召喚コストを払えないなら召喚できないので、列にも並べない
            if (!canPayHandSummon(state, pid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
            noteCoverage(effect, "freeSummonFromHand")
            const then =
                effect.then !== undefined
                    ? effect.then
                    : effect.thenOnEffectLoss !== undefined && cause?.kind === "effect"
                      ? effect.thenOnEffectLoss
                      : undefined
            items.push({
                key: `handFreeSummonOnLifeReduced:${zone}:${pid}:${cardId}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                action: { type: "resolveHandFreeSummon", pid, cardId, zone, pay: effect.pay, ...(then !== undefined ? { then } : {}) },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    }
    scanZone("hand", player.hand)
    scanZone("trash", player.trashCards)
    return items
}

export function bounceableOppSpiritsForHandCard(state: GameState, pid: PlayerId, cardId: string, to: "hand" | "deckBottom"): CardInstance[] {
    const oppPid = opponentOf(pid)
    const card = getCard(cardId)
    const src = { pid, type: card.type, colors: card.colors, cardId }
    return targetableSpirits(state, oppPid).filter(
        (sp) =>
            sharedBounceDenial(state, oppPid, sp, to, true, src) === null &&
            resistanceAgainst(state, oppPid, sp, { actorPid: pid, sourceType: card.type, sourceColors: card.colors, sourceCardId: cardId, op: "bounce", scope: "targeted" }) === null,
    )
}

// 転醒編の手札誘発召喚（handSummonBefore.ts）の条件が今も成り立つか。戻す処理そのものは applyZoneCandidate が行う
export function handSummonBeforeMet(state: GameState, pid: PlayerId, cardId: string, before: HandSummonBeforeResolved): boolean {
    switch (before.kind) {
        case "none":
            return true
        case "returnOpponentSpiritToDeckBottom":
            return bounceableOppSpiritsForHandCard(state, pid, cardId, "deckBottom").length > 0
        case "eventSpiritStillOnField": {
            const owner = state.players[before.ownerPid]
            const inst = [...owner.field.spirits, ...owner.field.ultimates, ...owner.field.nexuses, ...owner.field.grandwalkers, ...owner.field.creationStones].find((i) => i.instanceId === before.instanceId)
            return inst !== undefined && inst.waiting === undefined
        }
        case "notSummonedNameContainsThisTurn":
            return !(state.summonsThisTurn?.[pid] ?? []).some((r) => {
                const summoned = getCard(r.cardId)
                return summoned.type === "spirit" && summoned.name.includes(before.nameContains)
            })
    }
}

type ZoneCandidate = Omit<HandFreeSummonInfo, "remainingZoneCandidates">

// 候補1枚の召喚結果。failedAfterReturn＝アタッカーを手札に戻すコストは払ったが召喚できなかった
// （次の候補では戻し直さない。#1343）
type ApplyResult = "summoned" | "failed" | "failedAfterReturn"

// 確認を出したあとに手札/トラッシュから失われていた場合やコストのアタッカーが場を離れていた場合は何もしない。
// 戻り値は召喚が成立したか（非対話で次の候補を試す判定と、残り候補へ進む判定に使う）
export function applyHandFreeSummon(state: GameState, info: HandFreeSummonInfo, skipHandUseNegate?: true): boolean {
    if (info.oncePerTurnByName && isFreeSummonByNameUsed(state, info.pid, info.cardId)) return false
    if (info.onceEffectId !== undefined && isOnceNameUsed(state, info.pid, info.cardId, info.onceEffectId)) return false
    if (((info.zone ?? "hand") === "hand" || info.zone === "tegamoto") && skipHandUseNegate !== true) {
        const res = tryOfferHandUseNegate(state, info.pid, info.cardId, { kind: "handFreeSummon", info }, false, undefined, info.zone === "tegamoto" ? "tegamoto" : "hand")
        if (res === "asked" || res === "negated") return false
    }
    const summoned = applyZoneCandidate(state, info) === "summoned"
    if (summoned && info.oncePerTurnByName) markFreeSummonByNameUsed(state, info.pid, info.cardId)
    if (summoned && info.onceEffectId !== undefined) markOnceNameUsed(state, info.pid, info.cardId, info.onceEffectId)
    // 同じ出来事で候補すべてを提示する形は、召喚できたら残り候補へ進む
    // （辞退・失敗は applyZoneCandidate 側の declineHandFreeSummon が残りへ進める）
    if (info.summonAllCandidates === true && info.remainingZoneCandidates?.length) {
        // 失敗側は declineHandFreeSummon が残りへ進めている場合がある（そのときは確認待ちが立っている）。
        // 立っていなければ、ここで残りへ進める
        if (summoned || !state.pendingChoice) {
            continueZoneFreeSummonCandidates(state, info.remainingZoneCandidates)
        }
    }
    return summoned
}

// 候補列の先頭から提示・召喚を続ける。別の選択待ちが立っていたら、その解決後に続ける
// （残り候補は再開フレームの引数で運ぶ）
export function continueZoneFreeSummonCandidates(state: GameState, candidates: ZoneCandidate[]): void {
    const [head, ...rest] = candidates
    if (!head || state.winner) return
    if (state.pendingChoice) {
        pushResumeFrames(state, [{
            kind: "action",
            selfInstanceId: null,
            actorPid: head.pid,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "askNext", candidates },
        }])
        return
    }
    if (state.interactiveTargets) {
        askNextZoneFreeSummon(state, candidates)
        return
    }
    applyHandFreeSummon(state, { ...head, ...(rest.length > 0 ? { remainingZoneCandidates: rest } : {}) })
}

function findAliveBraveOnField(state: GameState, braveOwnerPid: PlayerId, braveInstanceId: string):
    | { kind: "spirit"; inst: CardInstance }
    | { kind: "combined"; inst: CardInstance; host: CardInstance }
    | null {
    const p = state.players[braveOwnerPid]
    const sp = p.field.spirits.find((s) => s.instanceId === braveInstanceId && s.waiting === undefined)
    if (sp) return { kind: "spirit", inst: sp }
    const cb = p.field.combinedBraves.find((b) => b.instanceId === braveInstanceId && b.waiting === undefined)
    if (cb) {
        const host = hostsOf(p, cb)[0]
        if (host) return { kind: "combined", inst: cb, host }
    }
    return null
}

function applyZoneCandidate(state: GameState, info: HandFreeSummonInfo): ApplyResult {
    const zoneList = info.zone === "trash" ? state.players[info.pid].trashCards : info.zone === "tegamoto" ? state.players[info.pid].tegamoto : info.zone === "tegamotoFaceDown" ? state.players[info.pid].tegamotoFaceDown : state.players[info.pid].hand
    const index = zoneList.indexOf(info.cardId)
    if (index === -1) {
        declineHandFreeSummon(state, info)
        return "failed"
    }
    // 相手のブレイヴを破壊して召喚する（BS42-069-1・Q6769〜Q6775）：破壊が成立しなければ召喚しない
    if (info.destroyBraveInstanceId !== undefined && info.returnCostPaid !== true) {
        const oppPid = opponentOf(info.pid)
        const found = findAliveBraveOnField(state, oppPid, info.destroyBraveInstanceId)
        if (!found) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        const card = getCard(info.cardId)
        const ctx = { sourcePid: info.pid, sourceColors: card.colors, sourceType: card.type, sourceCardId: info.cardId }
        if (found.kind === "spirit") {
            const ok = destroySpirit(state, oppPid, found.inst.instanceId, "destroy", ctx)
            if (!ok) {
                declineHandFreeSummon(state, info)
                return "failed"
            }
        } else {
            destroyCombinedBrave(state, oppPid, found.host, found.inst, ctx)
            if (findAliveBraveOnField(state, oppPid, info.destroyBraveInstanceId) !== null) {
                declineHandFreeSummon(state, info)
                return "failed"
            }
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [{
                kind: "action",
                selfInstanceId: null,
                actorPid: info.pid,
                action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info: { ...info, returnCostPaid: true } },
            }])
            return "summoned"
        }
        if (findAliveBraveOnField(state, oppPid, info.destroyBraveInstanceId) !== null) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        info = { ...info, returnCostPaid: true }
    }
    // 転醒編の手札誘発召喚の条件（きっかけのスピリットが場にいる／このターン未召喚）は、確認の後にもう一度見る
    if (info.beforeSummon !== undefined && info.beforeSummon.kind !== "returnOpponentSpiritToDeckBottom" && !handSummonBeforeMet(state, info.pid, info.cardId, info.beforeSummon)) {
        declineHandFreeSummon(state, info)
        return "failed"
    }
    // 相手のスピリット1体をデッキの下に戻して召喚する（BS52-X05-1）：両方行うか、どちらも行わないか。
    // 戻せる相手がいない・この効果を受けないときは召喚もできない
    if (info.beforeSummon?.kind === "returnOpponentSpiritToDeckBottom" && info.returnCostPaid !== true) {
        const oppPid = opponentOf(info.pid)
        const cands = bounceableOppSpiritsForHandCard(state, info.pid, info.cardId, "deckBottom")
        if (cands.length === 0) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        const chosen =
            info.returnOpponentSpiritId !== undefined
                ? cands.find((sp) => sp.instanceId === info.returnOpponentSpiritId)
                : cands.length === 1 || !state.interactiveTargets
                  ? cands[0]
                  : undefined
        if (chosen === undefined) {
            if (info.returnOpponentSpiritId !== undefined) {
                declineHandFreeSummon(state, info)
                return "failed"
            }
            suspend(state, {
                pid: info.pid,
                kind: "target",
                prompt: `${getCard(info.cardId).name}：デッキの下に戻す相手のスピリットを1体選んでください`,
                candidates: cands.map((sp) => sp.instanceId),
                optional: false,
                sourceCardId: info.cardId,
                action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info },
                selfInstanceId: null,
            })
            return "summoned"
        }
        const card = getCard(info.cardId)
        const prevSrc = state.currentEffectSource
        state.currentEffectSource = { pid: info.pid, type: card.type, colors: card.colors, cardId: info.cardId }
        try {
            returnSpiritToDeckBottom(state, oppPid, chosen, card.name)
        } finally {
            if (prevSrc === undefined) delete state.currentEffectSource
            else state.currentEffectSource = prevSrc
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [{
                kind: "action",
                selfInstanceId: null,
                actorPid: info.pid,
                action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info: { ...info, returnOpponentSpiritId: chosen.instanceId, returnCostPaid: true } },
            }])
            return "summoned"
        }
        if (state.players[oppPid].field.spirits.some((sp) => sp.instanceId === chosen.instanceId)) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        info = { ...info, returnOpponentSpiritId: chosen.instanceId, returnCostPaid: true }
    }
    // 相手のスピリット1体を手札に戻すことで召喚する（BS45-040-1・Q7356）：戻せなければ召喚しない
    if (info.returnOpponentSpiritAsCost === true && info.returnCostPaid !== true) {
        const oppPid = opponentOf(info.pid)
        const cands = bounceableOppSpiritsForHandCard(state, info.pid, info.cardId, "hand")
        if (cands.length === 0) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        const chosen =
            info.returnOpponentSpiritId !== undefined
                ? cands.find((sp) => sp.instanceId === info.returnOpponentSpiritId)
                : cands.length === 1 || !state.interactiveTargets
                  ? cands[0]
                  : undefined
        if (chosen === undefined) {
            if (info.returnOpponentSpiritId !== undefined) {
                declineHandFreeSummon(state, info)
                return "failed"
            }
            suspend(state, {
                pid: info.pid,
                kind: "target",
                prompt: `${getCard(info.cardId).name}：手札に戻す相手のスピリットを1体選んでください`,
                candidates: cands.map((sp) => sp.instanceId),
                optional: false,
                sourceCardId: info.cardId,
                action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info },
                selfInstanceId: null,
            })
            return "summoned"
        }
        const card = getCard(info.cardId)
        const prevSrc = state.currentEffectSource
        state.currentEffectSource = { pid: info.pid, type: card.type, colors: card.colors, cardId: info.cardId }
        let ok = false
        try {
            ok = returnSpiritToHand(state, oppPid, chosen, card.name)
        } finally {
            if (prevSrc === undefined) delete state.currentEffectSource
            else state.currentEffectSource = prevSrc
        }
        if (!ok) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [{
                kind: "action",
                selfInstanceId: null,
                actorPid: info.pid,
                action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info: { ...info, returnOpponentSpiritId: chosen.instanceId, returnCostPaid: true } },
            }])
            return "summoned"
        }
        if (state.players[oppPid].field.spirits.some((sp) => sp.instanceId === chosen.instanceId)) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        info = { ...info, returnOpponentSpiritId: chosen.instanceId, returnCostPaid: true }
    }
    if (info.returnAttackerAsCost && info.returnCostPaid !== true && info.attackerInstanceId !== undefined) {
        const attacker = findBattler(state.players[info.pid], info.attackerInstanceId)
        if (!attacker) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        const ok = returnSpiritToHand(state, info.pid, attacker, getCard(info.cardId).name)
        if (!ok) {
            // 戻せなかった（耐性等）。戻す途中で立った別の選択待ちは decline 側で上書きしない
            declineHandFreeSummon(state, info)
            return "failed"
        }
        if (state.pendingChoice) {
            // 戻す途中で「手札に戻ったとき」等の選択待ちが立った。アタッカーはまだ場にいるが
            // 戻しは確定しているので、選択待ちの解決後に召喚へ続ける（#1343）
            pushResumeFrames(state, [{
                kind: "action",
                selfInstanceId: null,
                actorPid: info.pid,
                action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info: { ...info, returnCostPaid: true } },
            }])
            return "summoned"
        }
        if (findBattler(state.players[info.pid], info.attackerInstanceId) !== undefined) {
            declineHandFreeSummon(state, info)
            return "failed"
        }
        info = { ...info, returnCostPaid: true }
    }
    return summonZoneCandidate(state, info) ? "summoned" : info.returnCostPaid === true ? "failedAfterReturn" : "failed"
}

// アタッカーを手札に戻し終わったあとの続き（attackEndedZoneFreeSummonInternal の afterReturn）。
// 選択待ちの解決でアタッカーが場に残っていたら（「残る」等）召喚は捨てて残り候補へ進む
export function resumeHandFreeSummonAfterReturn(state: GameState, info: HandFreeSummonInfo): void {
    if (info.attackerInstanceId !== undefined && findBattler(state.players[info.pid], info.attackerInstanceId) !== undefined) {
        declineHandFreeSummon(state, info)
        return
    }
    if (info.destroyBraveInstanceId !== undefined && findAliveBraveOnField(state, opponentOf(info.pid), info.destroyBraveInstanceId) !== null) {
        declineHandFreeSummon(state, info)
        return
    }
    if (info.returnOpponentSpiritAsCost === true && info.returnOpponentSpiritId !== undefined && state.players[opponentOf(info.pid)].field.spirits.some((sp) => sp.instanceId === info.returnOpponentSpiritId)) {
        declineHandFreeSummon(state, info)
        return
    }
    if (info.beforeSummon?.kind === "returnOpponentSpiritToDeckBottom" && info.returnOpponentSpiritId !== undefined && state.players[opponentOf(info.pid)].field.spirits.some((sp) => sp.instanceId === info.returnOpponentSpiritId)) {
        declineHandFreeSummon(state, info)
        return
    }
    if (!summonZoneCandidate(state, info)) declineHandFreeSummon(state, info)
}

// 候補カードを実際に召喚する。召喚が成立したか（置き場からカードが減った／選択待ちが立った）を返す
function summonZoneCandidate(state: GameState, info: HandFreeSummonInfo): boolean {
    const zoneList = info.zone === "trash" ? state.players[info.pid].trashCards : info.zone === "tegamoto" ? state.players[info.pid].tegamoto : info.zone === "tegamotoFaceDown" ? state.players[info.pid].tegamotoFaceDown : state.players[info.pid].hand
    const before = zoneList.filter((id) => id === info.cardId).length
    const index = zoneList.indexOf(info.cardId)
    if (index === -1) return false
    const summonCard = getCard(info.cardId)
    if (info.zone !== "trash" && summonCard.type === "spirit") {
        const zoneTax = zoneSpiritEffectTaxFor(state, info.pid)
        if (zoneTax.cost > 0) {
            const minMaintain = handSummonMinMaintain(state, info.pid, summonCard)
            if (!canPayHandSummon(state, info.pid, summonCard, info.zone ?? "hand", info.pay, minMaintain)) return false
            payZoneSpiritEffectTax(state, info.pid, zoneTax.cost, zoneTax.sources, minMaintain)
        }
    }
    const paidOpts = isEffectPayPaid(info.pay) ? { effectPay: info.pay } : {}
    const summonedByOpts = info.summonedBy !== undefined ? { summonedBy: info.summonedBy } : {}
    const ignoreCondOpts = info.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}
    const thenOpts = info.then !== undefined ? { then: info.then, ...(info.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: info.thenTargetInstanceId } : {}) } : {}
    if (getCard(info.cardId).type === "nexus") {
        resolveAction(state, info.pid, null, { type: "deployNexus", from: info.zone === "trash" ? "trash" : "hand", deployIndex: index }, undefined, undefined, undefined, undefined, undefined, info.cardId)
    } else if (info.zone === "trash") {
        const summonOpts = isEffectPayPaid(info.pay) || info.then !== undefined || info.summonedBy !== undefined || info.ignoreSummonCondition ? { ...paidOpts, ...thenOpts, ...summonedByOpts, ...ignoreCondOpts } : undefined
        summonFreeFromTrashIndex(state, info.pid, getCard(info.cardId).name, index, summonOpts)
    } else if (info.zone === "tegamoto") {
        const srcColors = getCard(info.cardId).colors
        const summonOpts = { ...paidOpts, ...thenOpts, ...summonedByOpts, ...ignoreCondOpts, effectSourceColors: srcColors }
        summonFreeFromTegamotoIndex(state, info.pid, getCard(info.cardId).name, index, undefined, summonOpts)
    } else if (info.zone === "tegamotoFaceDown") {
        const srcColors = getCard(info.cardId).colors
        const summonOpts = { ...paidOpts, ...thenOpts, ...summonedByOpts, ...ignoreCondOpts, effectSourceColors: srcColors }
        summonFreeFromTegamotoFaceDownIndex(state, info.pid, getCard(info.cardId).name, index, undefined, summonOpts)
    } else if (isEffectPayPaid(info.pay)) {
        // 有償版（コスト◯として／◯コスト支払って／コストを支払って召喚できる）：支払いは summonFreeFromHandIndex の effectPay 経路
        summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, { effectPay: info.pay, effectSourceColors: getCard(info.cardId).colors, ...thenOpts, ...summonedByOpts, ...ignoreCondOpts })
    } else if (getCard(info.cardId).type === "brave" && state.interactiveTargets) {
        // ブレイヴは効果による召喚と同じ合体先の選択（選ばなければスピリット状態）。選択の解決は summon{from:"hand"} の combineHandIndex が受ける
        const hosts = braveCombineCandidates(state, info.pid, info.cardId)
        if (hosts.length > 0) {
            noteBraveHostChoice(info.pid, info.cardId)
            const entry = getCard(info.cardId).effects.find((e) => e.kind === "freeSummonFromHand")
            suspend(state, {
                pid: info.pid,
                kind: "target",
                prompt: `${getCard(info.cardId).name}を合体させるスピリットを選んでください（選ばない場合は単体で召喚します）`,
                candidates: hosts,
                optional: true,
                resolveOnSkip: true,
                action: { type: "summon", from: "hand", bravesOnly: true, combineHandIndex: index, ...summonedByOpts },
                selfInstanceId: null,
                ...(entry !== undefined ? { effectDefId: entry.id } : {}),
            })
            return true
        }
        summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, { effectSourceColors: getCard(info.cardId).colors, ...(info.then !== undefined ? thenOpts : {}), ...summonedByOpts, ...ignoreCondOpts })
    } else {
        summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, { effectSourceColors: getCard(info.cardId).colors, ...(info.then !== undefined ? thenOpts : {}), ...summonedByOpts, ...ignoreCondOpts })
    }
    if (state.pendingChoice) return true
    return zoneList.filter((id) => id === info.cardId).length < before
}

function askNextZoneFreeSummon(state: GameState, candidates: ZoneCandidate[]): void {
    const [head, ...rest] = candidates
    if (!head) return
    if (state.pendingChoice) {
        // 別の選択待ちを上書きしない。その解決後に確認を出す（#1343）
        pushResumeFrames(state, [{
            kind: "action",
            selfInstanceId: null,
            actorPid: head.pid,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "askNext", candidates },
        }])
        return
    }
    const card = getCard(head.cardId)
    const zoneLabel = head.zone === "trash" ? "トラッシュ" : head.zone === "tegamotoFaceDown" ? "裏向きの手元" : "手札"
    suspend(state, {
        pid: head.pid,
        kind: "option",
        prompt: `${card.name}：${zoneLabel}から${effectPayPhrase(head.pay)}召喚しますか？`,
        candidates: [],
        options: ["召喚する"],
        optional: true,
        confirm: true,
        handFreeSummon: {
            ...head,
            ...(rest.length > 0 ? { remainingZoneCandidates: rest } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: null,
    })
}

export function declineHandFreeSummon(state: GameState, info: HandFreeSummonInfo): void {
    discardDeclinedFaceDown(state, info)
    if (info.remainingZoneCandidates?.length) {
        // アタッカーを戻すコストを払い済みなら、残り候補でも戻し直さない（#1343）
        const rest = info.returnCostPaid === true
            ? info.remainingZoneCandidates.map((c) => ({ ...c, returnCostPaid: true as const }))
            : info.remainingZoneCandidates
        askNextZoneFreeSummon(state, rest)
    }
}

// 再開フレーム attackEndedZoneFreeSummonInternal の解決（actions/destroy.ts のハンドラから呼ぶ）
export function resolveAttackEndedZoneFreeSummonInternal(
    state: GameState,
    action: Extract<EffectAction, { type: "attackEndedZoneFreeSummonInternal" }>,
    targetInstanceId?: string,
): void {
    if (action.stage === "afterReturn") {
        if (action.info) {
            if ((action.info.returnOpponentSpiritAsCost === true || action.info.beforeSummon?.kind === "returnOpponentSpiritToDeckBottom") && action.info.returnCostPaid !== true && targetInstanceId !== undefined) {
                applyZoneCandidate(state, { ...action.info, returnOpponentSpiritId: targetInstanceId })
                return
            }
            resumeHandFreeSummonAfterReturn(state, action.info)
        }
        return
    }
    const candidates = action.candidates ?? []
    if (candidates.length === 0 || state.winner) return
    if (candidates[0]?.summonAllCandidates === true) {
        continueZoneFreeSummonCandidates(state, candidates)
        return
    }
    if (state.interactiveTargets) {
        askNextZoneFreeSummon(state, candidates)
        return
    }
    tryZoneCandidatesNonInteractive(state, candidates)
}

// 非対話：候補を順に試し、召喚できなかったら次の候補へ（#1343）
function tryZoneCandidatesNonInteractive(state: GameState, candidates: ZoneCandidate[]): void {
    let returnCostPaid = false
    for (const cand of candidates) {
        const result = applyZoneCandidate(state, { ...cand, ...(returnCostPaid ? { returnCostPaid: true as const } : {}) })
        if (result === "summoned") return
        if (result === "failedAfterReturn") returnCostPaid = true
        if (state.pendingChoice || state.winner) return
    }
}

// 自分のスピリットのアタック終了時（生存しているアタッカー）、手札/トラッシュの「アタック終了時〜召喚する」を確認する（BS34-XX02-1）
export function tryAttackEndedZoneFreeSummon(state: GameState, pid: PlayerId, attacker: CardInstance): void {
    if (state.winner) return
    const candidates: ZoneCandidate[] = []
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownAttackEnded")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownAttackEnded") continue
            if (!effect.zones.includes(zone)) continue
            if (effect.attackerFilter !== undefined && !matchesTarget(state, pid, attacker, effect.attackerFilter)) continue
            if (effect.oncePerTurnByName && isFreeSummonByNameUsed(state, pid, cardId)) continue
            if (effect.reducedOpponentLife && ((state.battle?.lifeDealtByInstance?.[attacker.instanceId]?.[opponentOf(pid)] ?? 0) === 0 || !findBattler(state.players[pid], attacker.instanceId))) continue
            noteCoverage(effect, "freeSummonFromHand")
            candidates.push({
                pid,
                cardId,
                zone,
                pay: effect.pay,
                attackerInstanceId: attacker.instanceId,
                ...(effect.returnAttackerAsCost ? { returnAttackerAsCost: true as const } : {}),
                ...(effect.oncePerEvent ? { oncePerEvent: true as const } : {}),
                ...(effect.oncePerTurnByName ? { oncePerTurnByName: true as const } : {}),
            })
        }
    }
    scanZone("hand", state.players[pid].hand)
    scanZone("trash", state.players[pid].trashCards)
    if (candidates.length === 0) return
    if (state.pendingChoice) {
        // バトル終了時の誘発が先に選択待ちを立てた。確認を消さず、誘発の解決後に必ず出す（#1343）
        pushResumeFrames(state, [{
            kind: "action",
            selfInstanceId: null,
            actorPid: pid,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "ask", candidates },
        }])
        return
    }
    if (state.interactiveTargets) {
        askNextZoneFreeSummon(state, candidates)
        return
    }
    tryZoneCandidatesNonInteractive(state, candidates)
}

function freeSummonByNameKey(cardId: string): string {
    return `freeSummonByName:${getCard(cardId).name}`
}

export function isFreeSummonByNameUsed(state: GameState, pid: PlayerId, cardId: string): boolean {
    return state.players[pid].onceByNameUsed?.[freeSummonByNameKey(cardId)] === state.turn
}

function markFreeSummonByNameUsed(state: GameState, pid: PlayerId, cardId: string): void {
    ;(state.players[pid].onceByNameUsed ??= {})[freeSummonByNameKey(cardId)] = state.turn
}

// 自分の召喚をきっかけにした、手札/トラッシュの「召喚できる」すべて（1枚ずつ列に並ぶ。Q19150・Q11953・Q11959）。
// summonedFamilies・summonedCardId は when:"braveSummoned" のとき召喚されたブレイヴの情報（引数で運ぶ。#935 論点3・BS36 F1）。
// summonedInst は when:"spiritSummoned" のとき召喚されたスピリット自身（BSC25 F7・BSC25-028）
export function ownSummonedHandItems(
    state: GameState,
    pid: PlayerId,
    when: "ultimateSummoned" | "shoraiSummoned" | "braveSummoned" | "ownEffectSpiritOrBraveSummoned" | "spiritSummoned",
    summonedFamilies?: string[],
    summonedCardId?: string,
    summonedInst?: CardInstance,
): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    // uniqueByName（「この効果は重複しない」。P16-22）：同名を既に列へ入れたら2枚目以降は聞かない
    const queuedUniqueNames = new Set<string>()
    const scanZone = (zone: "hand" | "trash" | "tegamoto", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "tegamoto" && tegamotoCardsBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            // 召喚されたスピリットの名前・系統・召喚の由来で絞る形（F7）。カード名の完全一致だけの形（下の spiritSummoned）とは別の kind
            const byFilter = when === "spiritSummoned" && summonedInst !== undefined
                ? getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritSummoned")
                : undefined
            if (byFilter?.kind === "freeSummonFromHand" && byFilter.event === "ownSpiritSummoned" && summonedInst !== undefined) {
                if (!byFilter.zones.includes(zone)) continue
                if (byFilter.summonedBy !== "any" && summonedInst.summonedBy !== byFilter.summonedBy) continue
                if (!matchesTarget(state, pid, summonedInst, byFilter.subjectFilter)) continue
                if (byFilter.oncePerTurnByName && isFreeSummonByNameUsed(state, pid, cardId)) continue
                if (byFilter.uniqueByName) {
                    const name = getCard(cardId).name
                    if (queuedUniqueNames.has(name)) continue
                    queuedUniqueNames.add(name)
                }
                noteCoverage(byFilter, "freeSummonFromHand")
                items.push(freeSummonItem(cardId, zone, byFilter.pay, byFilter.oncePerTurnByName))
                continue
            }
            if (zone === "tegamoto") continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHandOnOwnSummoned" && e.when === when)
            if (!effect || effect.kind !== "freeSummonFromHandOnOwnSummoned") continue
            if (!effect.zones.includes(zone)) continue
            if (effect.when === "spiritSummoned") {
                if (summonedInst === undefined || !cardNameIs(summonedInst, effect.spiritName)) continue
            } else {
                if (effect.familyFilter !== undefined) {
                    const wanted = Array.isArray(effect.familyFilter) ? effect.familyFilter : [effect.familyFilter]
                    if (!wanted.some((f) => (summonedFamilies ?? []).includes(f))) continue
                }
                if (effect.bravePick !== undefined) {
                    if (summonedCardId === undefined || !matchesPick(summonedCardId, effect.bravePick, undefined, cardId, state, pid)) continue
                }
            }
            noteCoverage(effect, "freeSummonFromHandOnOwnSummoned")
            items.push(freeSummonItem(cardId, zone, effect.pay))
        }
    }
    const freeSummonItem = (cardId: string, zone: "hand" | "trash" | "tegamoto", pay: EffectPay, oncePerTurnByName?: true): CollectedTrigger => {
        return {
            key: `handFreeSummonOn:${when}:${zone}:${pid}:${cardId}`,
            label: effectPayLabel(cardId, zone, pay),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandFreeSummon", pid, cardId, zone, pay, ...(oncePerTurnByName ? { oncePerTurnByName: true } : {}) },
            },
            run: () => resolveHandFreeSummon(state, pid, cardId, pay, undefined, undefined, zone, undefined, undefined, undefined, oncePerTurnByName),
        }
    }
    scanZone("hand", state.players[pid].hand)
    scanZone("trash", state.players[pid].trashCards)
    scanZone("tegamoto", state.players[pid].tegamoto)
    return items
}

// 自分のスピリットが《煌臨》したとき、手札/トラッシュ/手元の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。BS41-060・Q6593・BSC32-006）。
// fieldEvent ownKourinStacked の extraItems として『煌臨時』と同じ列に混ぜる
export function ownKourinStackedHandItems(state: GameState, pid: PlayerId, stacked: CardInstance): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    // uniqueByName（「この効果は重複しない」。BS42-RV003）：同名を既に列へ入れたら2枚目以降は聞かない
    const queuedUniqueNames = new Set<string>()
    const scanZone = (zone: "hand" | "trash" | "tegamoto", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "tegamoto" && tegamotoCardsBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownKourinStacked")
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownKourinStacked") continue
            if (!effect.zones.includes(zone)) continue
            if (!matchesTarget(state, pid, stacked, effect.subjectFilter)) continue
            if (effect.uniqueByName) {
                const name = getCard(cardId).name
                if (queuedUniqueNames.has(name)) continue
                queuedUniqueNames.add(name)
            }
            noteCoverage(effect, "freeSummonFromHand")
            items.push({
                key: `handFreeSummonOnKourin:${zone}:${pid}:${cardId}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                action: { type: "resolveHandFreeSummon", pid, cardId, zone, pay: effect.pay },
                selfInstanceId: null,
                actorPid: pid,
            })
        }
    }
    scanZone("hand", state.players[pid].hand)
    scanZone("trash", state.players[pid].trashCards)
    scanZone("tegamoto", state.players[pid].tegamoto)
    return items
}

// 相手がブレイヴを召喚したとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。BS41-XX01・Q6643〜Q6647）。
// 召喚されたブレイヴの『召喚時』と同じ列に混ぜ、ターンプレイヤーが解決順を決める
// 自分のブレイヴが召喚されたとき、手札の「その合体スピリットかブレイヴに《煌臨》で重ねられる」すべて（BS42-X03-2。Q6803・Q6812）。
// 召喚されたブレイヴの『召喚時』と同じ列に混ぜる。手札に複数枚あれば1枚ずつ列に並び、1枚目が重ねた後に2枚目も重ねられる
export function ownBraveSummonedHandKourinItems(
    state: GameState,
    pid: PlayerId,
    braveInst: CardInstance,
    braveFamilies: string[],
): CollectedTrigger[] {
    const player = state.players[pid]
    const isCombined = player.field.combinedBraves.some((b) => b.instanceId === braveInst.instanceId)
    const targetInstanceId = isCombined ? hostsOf(player, braveInst)[0]?.instanceId : braveInst.instanceId
    if (targetInstanceId === undefined) return []
    const items: CollectedTrigger[] = []
    for (const cardId of player.hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "kourinFromHandOnEvent" && e.event === "ownBraveSummoned",
        )
        if (!effect || effect.kind !== "kourinFromHandOnEvent" || effect.event !== "ownBraveSummoned") continue
        const reqFams = Array.isArray(effect.braveFamily) ? effect.braveFamily : [effect.braveFamily]
        if (!reqFams.some((f) => braveFamilies.includes(f))) continue
        if (typeof kourinCheckCard(state, pid, cardId, effect.mode, targetInstanceId) === "string") continue
        items.push({
            key: `handKourinOnBrave:${pid}:${cardId}:${items.length}`,
            label: `${getCard(cardId).name}（手札からの《煌臨》）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandKourin", pid, cardId, effectId: effect.id, targetInstanceId, mode: effect.mode },
            },
            run: () => resolveHandKourin(state, pid, cardId, effect.id, targetInstanceId, effect.mode),
        })
    }
    return items
}

export function resolveHandKourin(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    effectId: string,
    targetInstanceId: string | undefined,
    mode: KourinMode,
): void {
    const player = state.players[pid]
    if (!player.hand.includes(cardId)) return
    const checked = kourinCheckCard(state, pid, cardId, mode, targetInstanceId)
    if (typeof checked === "string") return
    const kourinCard = getCard(cardId)
    if (kourinCard.type === "spirit") {
        const zoneTax = zoneSpiritEffectTaxFor(state, pid)
        const soulNeed = mode.soul === "asPrinted" ? 1 : 0
        if (zoneTax.cost > 0 && costPayPlan(state, pid, soulNeed + zoneTax.cost, undefined, false) === null) return
    }
    const effect = kourinCard.effects.find((e) => e.kind === "kourinFromHandOnEvent" && e.id === effectId)
    if (!effect) return
    if (state.interactiveTargets) {
        // 重ねる先が決まっていないとき（BS43-019-2）は、候補を並べて持ち主に選ばせる。断る選択も同じ確認に入れる
        const options = targetInstanceId === undefined
            ? [...checked.candidates.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}に煌臨する`), "煌臨しない"]
            : ["煌臨する", "煌臨しない"]
        const target = targetInstanceId === undefined ? undefined : checked.candidates.find((c) => c.instanceId === targetInstanceId)
        if (targetInstanceId !== undefined && !target) return
        suspend(state, {
            pid,
            kind: "option",
            prompt: target
                ? `${getCard(cardId).name}を${getCard(target.cardId).name}に《煌臨》しますか？`
                : `${getCard(cardId).name}をどのスピリットに《煌臨》しますか？`,
            candidates: [],
            options,
            ...(targetInstanceId === undefined ? { optionCards: [...checked.candidates.map((c) => ({ cardId: c.cardId, zone: "field" as const })), null] } : {}),
            sourceCardId: cardId,
            optional: false,
            action: { type: "resolveHandKourin", pid, cardId, effectId, ...(targetInstanceId !== undefined ? { targetInstanceId } : {}), mode },
            selfInstanceId: null,
        })
        return
    }
    const targetId = targetInstanceId ?? checked.candidates[0]?.instanceId
    if (targetId === undefined) return
    const tax = chargeEffectFlashUse(state, pid, {
        paid: false,
        again: { type: "resolveHandKourin", pid, cardId, effectId, targetInstanceId: targetId, mode, flashTaxPaid: true },
        selfInstanceId: null,
        sourceCardId: cardId,
    })
    if (tax !== "go") return
    if (kourinCard.type === "spirit") {
        const zoneTax = zoneSpiritEffectTaxFor(state, pid)
        if (zoneTax.cost > 0) {
            const reserveKeep = mode.soul === "asPrinted" && state.players[pid].soulCore?.zone === "reserve" ? 1 : 0
            payZoneSpiritEffectTax(state, pid, zoneTax.cost, zoneTax.sources, reserveKeep)
        }
    }
    noteCoverage(effect, "kourinFromHandOnEvent")
    doKourinByMode(state, pid, cardId, targetId, mode, () => {})
}

export const resolveHandKourinHandler: ActionHandler<"resolveHandKourin"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    if (action.flashTaxPaid === true && action.targetInstanceId !== undefined) {
        const player = state.players[action.pid]
        if (!player.hand.includes(action.cardId)) return
        const checked = kourinCheckCard(state, action.pid, action.cardId, action.mode, action.targetInstanceId)
        if (typeof checked === "string") return
        const effect = getCard(action.cardId).effects.find((e) => e.kind === "kourinFromHandOnEvent" && e.id === action.effectId)
        if (effect) noteCoverage(effect, "kourinFromHandOnEvent")
        doKourinByMode(state, action.pid, action.cardId, action.targetInstanceId, action.mode, () => {})
        return
    }
    if (chosenOption === undefined) {
        resolveHandKourin(state, action.pid, action.cardId, action.effectId, action.targetInstanceId, action.mode)
        return
    }
    const player = state.players[action.pid]
    if (!player.hand.includes(action.cardId)) return
    const checked = kourinCheckCard(state, action.pid, action.cardId, action.mode, action.targetInstanceId)
    if (typeof checked === "string") return
    let targetId = action.targetInstanceId
    if (targetId === undefined) {
        const picked = checked.candidates[parseInt(chosenOption, 10) - 1]
        if (!picked) {
            log(state, `${getCard(action.cardId).name}は《煌臨》しなかった。`)
            return
        }
        targetId = picked.instanceId
    } else if (chosenOption !== "煌臨する") {
        log(state, `${getCard(action.cardId).name}は《煌臨》しなかった。`)
        return
    }
    const tax = chargeEffectFlashUse(state, action.pid, {
        paid: false,
        again: { type: "resolveHandKourin", pid: action.pid, cardId: action.cardId, effectId: action.effectId, targetInstanceId: targetId, mode: action.mode, flashTaxPaid: true },
        selfInstanceId: null,
        sourceCardId: action.cardId,
    })
    if (tax !== "go") return
    const effect = getCard(action.cardId).effects.find((e) => e.kind === "kourinFromHandOnEvent" && e.id === action.effectId)
    if (effect) noteCoverage(effect, "kourinFromHandOnEvent")
    doKourinByMode(state, action.pid, action.cardId, targetId, action.mode, () => {})
}

// 自分の【アクセル】の効果発揮後、手札の「自分のスピリットに《煌臨》で重ねられる」すべて（BS43-019-2）。
// ownKeywordActivated（keyword:"accel"）の extraItems として同じ列に混ぜる。【チェンジ】はこの入口を通らない
export function ownAccelResolvedHandKourinItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "kourinFromHandOnEvent" && e.event === "ownAccelResolved",
        )
        if (!effect || effect.kind !== "kourinFromHandOnEvent" || effect.event !== "ownAccelResolved") continue
        if (typeof kourinCheckCard(state, pid, cardId, effect.mode) === "string") continue
        items.push({
            key: `handKourinOnAccel:${pid}:${cardId}:${items.length}`,
            label: `${getCard(cardId).name}（手札からの《煌臨》）`,
            action: { type: "resolveHandKourin", pid, cardId, effectId: effect.id, mode: effect.mode },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 絞り込みに合う自分のスピリットがアタックしたとき、手札の「そのスピリットに《煌臨》で重ねられる」すべて（BS43-033-2）。
// アタック宣言の列に混ぜ、重ねる先はアタックしたスピリットだけ
export function ownSpiritAttackedHandKourinItems(state: GameState, pid: PlayerId, attacker: CardInstance): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "kourinFromHandOnEvent" && e.event === "ownSpiritAttacked",
        )
        if (!effect || effect.kind !== "kourinFromHandOnEvent" || effect.event !== "ownSpiritAttacked") continue
        if (!matchesTarget(state, pid, attacker, effect.attackerFilter)) continue
        if (typeof kourinCheckCard(state, pid, cardId, effect.mode, attacker.instanceId) === "string") continue
        items.push({
            key: `handKourinOnAttack:${pid}:${cardId}:${items.length}`,
            label: `${getCard(cardId).name}（手札からの《煌臨》）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandKourin", pid, cardId, effectId: effect.id, targetInstanceId: attacker.instanceId, mode: effect.mode },
            },
            run: () => resolveHandKourin(state, pid, cardId, effect.id, attacker.instanceId, effect.mode),
        })
    }
    return items
}

// 絞り込みに合う自分のスピリットが相手のライフを減らしたとき、手札の「そのスピリットに《煌臨》で重ねられる」すべて（CB04-009-2）
function ownSpiritReducedLifeHandKourinItems(state: GameState, pid: PlayerId, spirit: CardInstance): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "kourinFromHandOnEvent" && e.event === "ownSpiritReducedLife",
        )
        if (!effect || effect.kind !== "kourinFromHandOnEvent" || effect.event !== "ownSpiritReducedLife") continue
        if (!matchesTarget(state, pid, spirit, effect.subjectFilter)) continue
        if (typeof kourinCheckCard(state, pid, cardId, effect.mode, spirit.instanceId) === "string") continue
        items.push({
            key: `handKourinOnReducedLife:${pid}:${cardId}:${items.length}`,
            label: `${getCard(cardId).name}（手札からの《煌臨》）`,
            action: { type: "resolveHandKourin", pid, cardId, effectId: effect.id, targetInstanceId: spirit.instanceId, mode: effect.mode },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 自分のスピリットが相手のライフを減らしたとき。アタック・効果のどの経路もここを通す（場の誘発と手札の《煌臨》を同じ列に並べる）
export function fireOwnSpiritReducedLife(state: GameState, pid: PlayerId, spirit: CardInstance, attack?: { colors: Color[] }): void {
    fireFieldEventTriggers(
        state,
        pid,
        "ownSpiritReducedLife",
        { pid, inst: spirit },
        attack?.colors,
        undefined,
        undefined,
        attack !== undefined ? { byAttack: true } : { byEffect: true },
        undefined,
        ownSpiritReducedLifeHandKourinItems(state, pid, spirit),
    )
}

// 『相手のエンドステップ』に手札から《煌臨》で重ねられるすべて（BSC30-X03-2）。

// 指定名の自分のスピリットがアタックしたとき、手札/手元の「コストを支払わずに召喚できる」すべて（BS43-RVX05-1）。
// アタック宣言の列に混ぜる
export function ownSpiritAttackedHandFreeSummonItems(state: GameState, pid: PlayerId, attacker: CardInstance): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const scanZone = (zone: "hand" | "tegamoto", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "tegamoto" && tegamotoCardsBanned(state, pid, cardId) !== null) continue
            const effect = getCard(cardId).effects.find(
                (e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritAttacked",
            )
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownSpiritAttacked") continue
            if (!effect.zones.includes(zone)) continue
            if (!cardNameIs(attacker, effect.attackerName)) continue
            noteCoverage(effect, "freeSummonFromHand")
            items.push({
                key: `handFreeSummonOnAttack:${zone}:${pid}:${cardId}:${items.length}`,
                label: effectPayLabel(cardId, zone, effect.pay),
                frame: {
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: pid,
                    action: {
                        type: "resolveHandFreeSummon",
                        pid,
                        cardId,
                        zone,
                        pay: effect.pay,
                        ...(effect.returnAttackerAsCost ? { attackerInstanceId: attacker.instanceId, returnAttackerAsCost: true as const } : {}),
                    },
                },
                run: () => resolveHandFreeSummon(
                    state,
                    pid,
                    cardId,
                    effect.pay,
                    undefined,
                    undefined,
                    zone,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    effect.returnAttackerAsCost ? attacker.instanceId : undefined,
                    effect.returnAttackerAsCost ? true : undefined,
                ),
            })
        }
    }
    scanZone("hand", state.players[pid].hand)
    scanZone("tegamoto", state.players[pid].tegamoto)
    return items
}

// 『自分のメインステップ開始時』にトラッシュのコアすべてをリザーブに置いて無償使用できるか（BS46-RV009〜RV012。F46-7）
export function canUseMainStepStartFreeMagic(state: GameState, pid: PlayerId, cardId: string, effectId: string): boolean {
    const player = state.players[pid]
    if (!player.hand.includes(cardId)) return false
    if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) return false
    const card = getCard(cardId)
    const effect = card.effects.find((e) => e.kind === "freeMagicOnStepStart" && e.id === effectId)
    if (!effect || effect.kind !== "freeMagicOnStepStart") return false
    if (player.trashCores < effect.cost.minCores) return false
    if (hasMagicRestriction(state, pid, "noFreeCastOpponent")) return false
    if (effectMagicUseDenial(state, pid, card, "flash", undefined, true) !== null) return false
    if (!canPayMagicFreeUseSurcharge(state, pid, card)) return false
    if (magicTargetMissing(state, pid, card, "flash")) return false
    const flashEntries = magicEffectsOf(card, state, pid).filter((e) => e.timing === "flash")
    if (flashEntries.length > 0 && flashEntries.every((e) => e.action.type === "pay")) {
        if (!flashEntries.some((e) => e.action.type === "pay" && unpayablePayReason(state, pid, e.action, card, null) === null)) return false
    }
    return true
}

// ターンプレイヤーの手札から、『自分のメインステップ開始時』に無償使用できるマジックを集める（BS46-RV009〜RV012。F46-7）
export function mainStepStartFreeMagicItems(state: GameState): { pid: PlayerId; cardId: string; effectId: string; occurrence: number }[] {
    const pid = state.turnPlayer
    const out: { pid: PlayerId; cardId: string; effectId: string; occurrence: number }[] = []
    const seen = new Map<string, number>()
    for (const cardId of state.players[pid].hand) {
        const occurrence = seen.get(cardId) ?? 0
        seen.set(cardId, occurrence + 1)
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeMagicOnStepStart" && e.step === "main" && e.turn === "own")
        if (!effect || effect.kind !== "freeMagicOnStepStart") continue
        if (!canUseMainStepStartFreeMagic(state, pid, cardId, effect.id)) continue
        out.push({ pid, cardId, effectId: effect.id, occurrence })
    }
    return out
}

// 『自分のメインステップ開始時』の手札無償使用マジック1枚分の確認（対話は任意確認、非対話は自動使用）
export function resolveMainStepStartFreeMagicAsk(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    if (!canUseMainStepStartFreeMagic(state, pid, cardId, effectId)) return
    if (state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${getCard(cardId).name}：自分のトラッシュのコアすべてをリザーブに置くことで、コストを支払わずに使用しますか？`,
            candidates: [],
            options: ["使用する", "使用しない"],
            optional: false,
            action: { type: "resolveMainStepStartFreeMagic", pid, cardId, effectId },
            selfInstanceId: null,
            sourceCardId: cardId,
        })
        return
    }
    useMainStepStartFreeMagic(state, pid, cardId, effectId)
}

// 『自分のメインステップ開始時』にトラッシュのコアすべて（ソウルコア含む）をリザーブに置き、コストを支払わずに使用する
export function useMainStepStartFreeMagic(state: GameState, pid: PlayerId, cardId: string, effectId: string, flashTaxPaid = false): void {
    if (!canUseMainStepStartFreeMagic(state, pid, cardId, effectId)) return
    const player = state.players[pid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const tax = chargeEffectFlashUse(state, pid, {
        paid: flashTaxPaid,
        again: { type: "resolveMainStepStartFreeMagic", pid, cardId, effectId, flashTaxPaid: true },
        selfInstanceId: null,
        sourceCardId: cardId,
    })
    if (tax !== "go") return
    const card = getCard(cardId)
    const effect = card.effects.find((e) => e.kind === "freeMagicOnStepStart" && e.id === effectId)
    if (effect) noteCoverage(effect, "freeMagicOnStepStart")
    const soulBlocked = soulCoreInTrash(player) && soulCoreFromTrashBlocked(state, pid, "reserve")
    const soulMoved = soulCoreInTrash(player) && !soulBlocked
    if (soulMoved) moveSoulCore(player, { zone: "reserve" })
    const normalMoved = soulBlocked ? normalTrashOf(player) : player.trashCores
    player.reserve += normalMoved
    player.trashCores -= normalMoved
    const totalMoved = normalMoved + (soulMoved ? 1 : 0)
    player.hand.splice(handIndex, 1)
    queueHandReduced(state, pid, 1)
    log(state, `${player.name}はトラッシュのコア${totalMoved}個すべてをリザーブに置き、手札の${card.name}をコストを支払わずに使用した。`)
    const resume = { type: "useMagicCard" as const, cardId, timing: "flash" as const, paidCost: false, usedVia: "mainStepStart" as const, fromHand: true as const }
    const surcharge = payMagicFreeUseSurcharge(state, pid, card, resume)
    if (surcharge === "cannot" || surcharge === "asked") return
    useMagicByEffect(state, pid, cardId, "flash", false, "mainStepStart", false, undefined, undefined, true)
}

export const resolveMainStepStartFreeMagicHandler: ActionHandler<"resolveMainStepStartFreeMagic"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    if (action.flashTaxPaid === true) {
        useMainStepStartFreeMagic(state, action.pid, action.cardId, action.effectId, true)
        return
    }
    if (chosenOption === undefined) {
        resolveMainStepStartFreeMagicAsk(state, action.pid, action.cardId, action.effectId)
        return
    }
    if (chosenOption !== "使用する") {
        log(state, `${getCard(action.cardId).name}は使用しなかった。`)
        return
    }
    useMainStepStartFreeMagic(state, action.pid, action.cardId, action.effectId)
}

// 自分のUトリガーがガードされたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent ownUTriggerGuarded の extraItems として、ガードされた側の誘発と同じ列に混ぜる
export function uTriggerGuardedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownUTriggerGuarded")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnUTriggerGuarded:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

function matchesBurstActivatedHandCard(
    state: GameState,
    pid: PlayerId,
    burstCard: CardData,
    handCardId: string,
): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId) || handCardBanned(state, pid, handCardId) !== null) return null
    const effect = getCard(handCardId).effects.find(
        (e) => e.kind === "freeSummonFromHand" && (e.event === "ownBurstActivated" || e.event === "ownMagicUsedOrBurst"),
    )
    if (!effect || effect.kind !== "freeSummonFromHand") return null
    if (effect.event === "ownBurstActivated") {
        return effect.burstColor === "any" || burstCard.colors.includes(effect.burstColor) ? effect : null
    }
    if (effect.event === "ownMagicUsedOrBurst") {
        if (!effect.zones.includes("hand")) return null
        if (!isMagicCard(burstCard, "revealed", state, pid)) return null
        return matchesPick(burstCard.cardId, effect.magicPick) ? effect : null
    }
    return null
}

// バースト本体の効果解決後・派生効果の解決前に手札の該当カードを提示する（F3435-7・Q19638）
export function presentBurstActivatedHandCards(state: GameState, pid: PlayerId, burstCard: CardData): PresentedHandCard[] {
    const counts = new Map<string, number>()
    for (const cardId of state.players[pid].hand) {
        const effect = matchesBurstActivatedHandCard(state, pid, burstCard, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        counts.set(cardId, (counts.get(cardId) ?? 0) + 1)
    }
    const presented: PresentedHandCard[] = []
    for (const [cardId, count] of counts) {
        presented.push({ cardId, count })
        const name = getCard(cardId).name
        log(state, count > 1 ? `${name}を提示した（${count}枚）。` : `${name}を提示した。`)
    }
    return presented
}

// 自分のバースト発動後（効果解決終了後。BS38-030・Q6129・BSC34-018・Q19638）、手札の「召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent ownBurstActivated の extraItems として、場の誘発と同じ列に混ぜる（F12・F3435-7）
export function ownBurstActivatedHandItems(
    state: GameState,
    pid: PlayerId,
    burstCard: CardData,
    presented?: PresentedHandCard[],
): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const hand = state.players[pid].hand
    const pushItem = (cardId: string, idx: number, pay: EffectPay, then?: EffectAction) => {
        items.push({
            key: `handFreeSummonOnOwnBurstActivated:${pid}:${cardId}:${idx}`,
            label: effectPayLabel(cardId, "hand", pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay, ...(then !== undefined ? { then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    if (presented !== undefined) {
        for (const entry of presented) {
            const effect = matchesBurstActivatedHandCard(state, pid, burstCard, entry.cardId)
            if (!effect) continue
            const inHand = hand.filter((id) => id === entry.cardId).length
            const usable = Math.min(entry.count, inHand)
            if (usable <= 0) continue
            noteCoverage(effect, "freeSummonFromHand")
            for (let i = 0; i < usable; i++) pushItem(entry.cardId, i, effect.pay, effect.then ?? undefined)
        }
        return items
    }
    for (let i = 0; i < hand.length; i++) {
        const cardId = hand[i]!
        const effect = matchesBurstActivatedHandCard(state, pid, burstCard, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId, i, effect.pay, effect.then ?? undefined)
    }
    return items
}

// 自分のスピリットが指定キーワード（【オンステージ】等）を発揮したとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。Q20942）
export function keywordActivatedHandItems(state: GameState, pid: PlayerId, keyword: Keyword): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = keyword === "accel" ? ownAccelResolvedHandKourinItems(state, pid) : []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "freeSummonFromHand" && e.event === "ownKeywordActivated" && (e.keywordActivatedFilter === undefined || e.keywordActivatedFilter === keyword),
        )
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnKeywordActivated:${keyword}:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

function nexusDeployedMatches(state: GameState, nexusOwnerPid: PlayerId, inst: CardInstance | undefined, pick: CardPick | null): boolean {
    if (pick === null) return true
    if (inst === undefined) return false
    if (pick.minColors !== undefined) {
        if (!hasAtLeastColors(instColors(inst), pick.minColors)) return false
        const { minColors: _omit, ...rest } = pick
        return matchesCardPick(inst.cardId, rest, undefined, undefined, state, nexusOwnerPid)
    }
    return matchesCardPick(inst.cardId, pick, undefined, undefined, state, nexusOwnerPid)
}

function collectNexusDeployedHandItems(
    state: GameState,
    pid: PlayerId,
    nexusOwnerPid: PlayerId,
    event: "ownNexusDeployed" | "opponentNexusDeployed",
    deployedInst?: CardInstance,
): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === event)
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== event) continue
        if (!effect.zones.includes("hand")) continue
        if (!nexusDeployedMatches(state, nexusOwnerPid, deployedInst, effect.nexusPick)) continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOn:${event}:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay, ...(effect.then !== undefined ? { then: effect.then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 自分のネクサスが配置されたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent ownNexusDeployed の extraItems として、場の誘発と同じ列に混ぜる（BS14-060・BS55-026）
export function ownNexusDeployedHandItems(state: GameState, pid: PlayerId, deployedInst?: CardInstance): FieldEventExtraItem[] {
    return collectNexusDeployedHandItems(state, pid, pid, "ownNexusDeployed", deployedInst)
}

// 相手のネクサスが配置されたとき、手札の「コストを支払わずに召喚できる」すべて（F55A-16・BS55-030）
export function opponentNexusDeployedHandItems(state: GameState, pid: PlayerId, deployedOwnerPid: PlayerId, deployedInst?: CardInstance): FieldEventExtraItem[] {
    return collectNexusDeployedHandItems(state, pid, deployedOwnerPid, "opponentNexusDeployed", deployedInst)
}

// 自分の「相手へのデッキ破棄効果」で相手のデッキが破棄されたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。Q18344）。
// fieldEvent opponentDeckMilled の extraItems として、破棄を起こした側の誘発と同じ列に混ぜる
export function deckMillHandItems(state: GameState, pid: PlayerId, milledCardIds: string[]): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHandOnOwnDeckMill")
        if (!effect || effect.kind !== "freeSummonFromHandOnOwnDeckMill") continue
        // F22：破棄されたカードの絞り込みは印刷だけで判定する（バースト効果の有無も印刷で決まる）
        if (effect.milledPick !== undefined && !milledCardIds.some((id) => matchesPick(id, effect.milledPick))) continue
        noteCoverage(effect, "freeSummonFromHandOnOwnDeckMill")
        items.push({
            key: `handFreeSummonOnDeckMill:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

const HAND_SUMMON_OPTION = "手札から召喚する"
export const TRASH_SUMMON_OPTION = "トラッシュから召喚する"

// F31-13：自分のフィールドにタイプ（【歌】等）を持つマジックが置かれたとき、
// 手札/トラッシュの「コストを支払わずに召喚できる」（BSC31-X03-1）。
// 配置は効果解決の途中であることが多いので、その場で確認を出さず再開スタックへ積み、
// 現在の効果の続きの後に解決する（置かれた直後の誘発列）。
// 〔重複不可〕：同名は1枚だけ。手札とトラッシュの両方にあれば、どちらから召喚するかを持ち主が選ぶ（非対話は手札）
export function notifyOwnFieldMagicPlaced(state: GameState, pid: PlayerId, placedCardId: string): void {
    notifyOwnFieldMagicPlacedFreeSummon(state, pid, placedCardId)
    notifyOwnFieldMagicPlacedTrashReturn(state, pid, placedCardId)
    // F47-41：場の発生源の「自分のフィールドに【歌】を持つマジックカードが置かれたとき」（BSC33-017）。
    // 置かれた札は placedMagicPick で絞る。発火はここ1か所（placeSelfOnField・moveCards dest:"fieldMagic" の両方）
    if (!state.winner) fireFieldEventTriggers(state, pid, "ownFieldMagicPlaced", undefined, undefined, undefined, undefined, { placedMagicCardId: placedCardId })
}

function notifyOwnFieldMagicPlacedFreeSummon(state: GameState, pid: PlayerId, placedCardId: string): void {
    if (state.winner) return
    const placed = getCard(placedCardId)
    const found = new Map<string, { cardId: string; zone: "hand" | "trash"; pay: EffectPay; trashCardId?: string }>()
    for (const zone of ["hand", "trash"] as const) {
        const list = zone === "hand" ? state.players[pid].hand : state.players[pid].trashCards
        for (const cardId of list) {
            const name = getCard(cardId).name
            const first = found.get(name)
            if (first !== undefined && (first.zone === zone || first.trashCardId !== undefined)) continue
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) continue
            const effect = getCard(cardId).effects.find(
                (e) => e.kind === "freeSummonFromHand" && e.event === "ownFieldMagicPlaced",
            )
            if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownFieldMagicPlaced") continue
            if (!effect.zones.includes(zone)) continue
            if (!(placed.typeTags ?? []).includes(effect.typeTag)) continue
            if (!canPayHandSummon(state, pid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
            noteCoverage(effect, "freeSummonFromHand")
            if (first !== undefined) first.trashCardId = cardId
            else found.set(name, { cardId, zone, pay: effect.pay })
        }
    }
    const frames: ResumeFrame[] = [...found.values()].map(({ cardId, zone, pay, trashCardId }) => ({
        kind: "action",
        selfInstanceId: null,
        actorPid: pid,
        action: { type: "resolveHandFreeSummon", pid, cardId, zone, pay, ...(trashCardId !== undefined ? { trashCardId } : {}) },
    }))
    if (frames.length === 0) return
    if (state.pendingChoice) {
        pushResumeFrames(state, frames)
        return
    }
    // 選択待ちが無ければ、その場で順に解決する（非対話は自動召喚、対話は確認待ちになる。
    // 確認待ちになった残りは再開スタックへ積む）
    for (let i = 0; i < frames.length; i++) {
        const frame = frames[i]!
        if (frame.kind !== "action" || frame.action.type !== "resolveHandFreeSummon") continue
        resolveHandFreeSummon(state, pid, frame.action.cardId, frame.action.pay, undefined, undefined, frame.action.zone ?? "hand", undefined, frame.action.trashCardId)
        if (state.pendingChoice) {
            pushResumeFrames(state, frames.slice(i + 1))
            return
        }
    }
}

// 破壊・召喚などで誘発した効果の列に並んだ「〜のとき召喚できる」1枚分。
// 実対戦では確認を出し、非対話では自動で召喚する
export function resolveHandFreeSummon(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    pay: EffectPay,
    then?: EffectAction,
    thenTargetInstanceId?: string,
    zone: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown" = "hand",
    destroyBraveInstanceId?: string,
    trashCardId?: string, // 手札（cardId）のかわりに、トラッシュのこのカードを召喚することも選べる
    returnOpponentSpiritAsCost?: true,
    oncePerTurnByName?: true,
    summonedBy?: string, // 召喚した個体の summonedBy に記録する値（BS51-021-2「このスピリットの効果で召喚していたとき」）
    ignoreSummonCondition?: true, // 召喚条件を無視して召喚する（WSB-7・BS49-078-e1）
    onceEffectId?: string, // oncePerTurn.ts の onceByNameUsed（カード名＋効果ID）でターン1回を数える（CB10-016）
    attackerInstanceId?: string, // returnAttackerAsCost 用：手札に戻すアタックしたスピリットの個体ID（F0911-9・CB09-038/039/042）
    returnAttackerAsCost?: true,
    beforeSummon?: HandSummonBeforeResolved, // 転醒編の手札誘発召喚の、召喚前に付く処理・条件
): void {
    if (state.pendingChoice || state.winner) return
    if (oncePerTurnByName && isFreeSummonByNameUsed(state, pid, cardId)) return
    if (onceEffectId !== undefined && isOnceNameUsed(state, pid, cardId, onceEffectId)) return
    if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) return
    if (zone === "tegamoto" && tegamotoCardsBanned(state, pid, cardId) !== null) return
    if (zone === "tegamotoFaceDown" && tegamotoCardsBanned(state, pid, undefined, true) !== null) return
    if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) return
    const zoneList = zone === "trash" ? state.players[pid].trashCards : zone === "tegamoto" ? state.players[pid].tegamoto : zone === "tegamotoFaceDown" ? state.players[pid].tegamotoFaceDown : state.players[pid].hand
    const index = zoneList.indexOf(cardId)
    if (index === -1) return
    // 相手のブレイヴを破壊して召喚する形（BS42-069-1・Q6769）：対象のブレイヴが既に場に無い／破壊待機中なら不発
    if (destroyBraveInstanceId !== undefined && findAliveBraveOnField(state, opponentOf(pid), destroyBraveInstanceId) === null) return
    // 相手のスピリット1体を手札に戻して召喚する形（BS45-040-1・Q7356）：戻せる相手スピリットがいなければ不発
    if (returnOpponentSpiritAsCost === true && bounceableOppSpiritsForHandCard(state, pid, cardId, "hand").length === 0) return
    // アタックしたそのスピリットを手札に戻して召喚する形（F0911-9・CB09-038/039/042）：アタッカーが既に場に無ければ不発
    if (returnAttackerAsCost === true && (attackerInstanceId === undefined || findBattler(state.players[pid], attackerInstanceId) === undefined)) return
    if (beforeSummon !== undefined && !handSummonBeforeMet(state, pid, cardId, beforeSummon)) return
    const card = getCard(cardId)
    const isNexus = card.type === "nexus"
    const combineHosts = card.type === "brave" ? braveCombineCandidates(state, pid, cardId) : []
    const minMaintain = combineHosts.length > 0 ? 0 : summonMinCores(state, pid, card)
    if (isNexus) {
        if (placeDenial(cardId, false) !== null) return
    } else if (
        summonDenial(state, { pid, cardId, from: zone === "tegamotoFaceDown" ? "tegamoto" : zone, cause: "effect", ...(isEffectPayPaid(pay) ? { paid: true as const } : {}), ...(ignoreSummonCondition ? { ignoreCondition: true as const } : {}) }) !== null ||
        !canPayHandSummon(state, pid, card, zone, pay, minMaintain)
    ) {
        return
    }
    const zoneLabel = zone === "trash" ? "トラッシュ" : zone === "tegamoto" ? "手元" : zone === "tegamotoFaceDown" ? "裏向きの手元" : "手札"
    const payPhrase = effectPayPhrase(pay)
    if (state.interactiveTargets && zone === "hand" && trashCardId !== undefined && state.players[pid].trashCards.includes(trashCardId)) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${card.name}：どちらを${payPhrase}召喚しますか？`,
            candidates: [],
            options: [HAND_SUMMON_OPTION, TRASH_SUMMON_OPTION],
            optionCards: [{ cardId, zone: "hand" }, { cardId: trashCardId, zone: "trash" }],
            optional: true,
            handFreeSummon: { pid, cardId, zone, pay, trashCardId },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return
    }
    if (state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "option",
            prompt:
                destroyBraveInstanceId !== undefined
                    ? `${card.name}：相手のブレイヴを破壊して${zoneLabel}から${payPhrase}召喚しますか？`
                    : returnOpponentSpiritAsCost === true
                      ? `${card.name}：相手のスピリット1体を手札に戻して${zoneLabel}から${payPhrase}召喚しますか？`
                      : returnAttackerAsCost === true
                        ? `${card.name}：アタックしたスピリットを手札に戻して${zoneLabel}から${payPhrase}召喚しますか？`
                        : beforeSummon?.kind === "returnOpponentSpiritToDeckBottom"
                          ? `${card.name}：相手のスピリット1体をデッキの下に戻し、${zoneLabel}から${payPhrase}召喚しますか？`
                          : `${card.name}：${zoneLabel}から${payPhrase}${isNexus ? "配置" : "召喚"}しますか？`,
            candidates: [],
            options: [isNexus ? "配置する" : "召喚する"],
            optional: true,
            confirm: true,
            sourceCardId: cardId,
            handFreeSummon: {
                pid,
                cardId,
                zone,
                pay,
                ...(then !== undefined ? { then } : {}),
                ...(thenTargetInstanceId !== undefined ? { thenTargetInstanceId } : {}),
                ...(destroyBraveInstanceId !== undefined ? { destroyBraveInstanceId } : {}),
                ...(returnOpponentSpiritAsCost === true ? { returnOpponentSpiritAsCost: true } : {}),
                ...(beforeSummon !== undefined ? { beforeSummon } : {}),
                ...(attackerInstanceId !== undefined ? { attackerInstanceId } : {}),
                ...(returnAttackerAsCost === true ? { returnAttackerAsCost: true as const } : {}),
                ...(oncePerTurnByName ? { oncePerTurnByName: true } : {}),
                ...(onceEffectId !== undefined ? { onceEffectId } : {}),
                ...(summonedBy !== undefined ? { summonedBy } : {}),
                ...(ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return
    }
    if (destroyBraveInstanceId !== undefined || returnOpponentSpiritAsCost === true || returnAttackerAsCost === true || beforeSummon !== undefined) {
        const info: HandFreeSummonInfo = {
            pid,
            cardId,
            zone,
            pay,
            ...(then !== undefined ? { then } : {}),
            ...(thenTargetInstanceId !== undefined ? { thenTargetInstanceId } : {}),
            ...(destroyBraveInstanceId !== undefined ? { destroyBraveInstanceId } : {}),
            ...(returnOpponentSpiritAsCost === true ? { returnOpponentSpiritAsCost: true } : {}),
            ...(beforeSummon !== undefined ? { beforeSummon } : {}),
            ...(attackerInstanceId !== undefined ? { attackerInstanceId } : {}),
            ...(returnAttackerAsCost === true ? { returnAttackerAsCost: true as const } : {}),
            ...(ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        }
        if (returnAttackerAsCost === true || beforeSummon !== undefined) applyHandFreeSummon(state, info)
        else applyZoneCandidate(state, info)
        return
    }
    if (zone === "hand" || zone === "tegamoto") {
        const res = tryOfferHandUseNegate(state, pid, cardId, {
            kind: "handFreeSummon",
            info: {
                pid,
                cardId,
                zone,
                pay,
                ...(then !== undefined ? { then } : {}),
                ...(thenTargetInstanceId !== undefined ? { thenTargetInstanceId } : {}),
                ...(oncePerTurnByName ? { oncePerTurnByName: true } : {}),
                ...(summonedBy !== undefined ? { summonedBy } : {}),
                ...(ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            },
        }, false, undefined, zone)
        if (res === "asked" || res === "negated") return
    }
    if (isNexus) {
        if (oncePerTurnByName) markFreeSummonByNameUsed(state, pid, cardId)
        if (onceEffectId !== undefined) markOnceNameUsed(state, pid, cardId, onceEffectId)
        resolveAction(state, pid, null, { type: "deployNexus", from: zone === "trash" ? "trash" : "hand", deployIndex: index }, undefined, undefined, undefined, undefined, undefined, cardId)
        return
    }
    const isPaid = isEffectPayPaid(pay)
    const directHost = combineHosts.length > 0 && !canPayHandSummon(state, pid, card, zone, pay, summonMinCores(state, pid, card)) ? combineHosts[0] : undefined
    const commonOpts =
        isPaid || then !== undefined || directHost !== undefined || summonedBy !== undefined || ignoreSummonCondition
            ? {
                  ...(isPaid ? { effectPay: pay } : {}),
                  ...(then !== undefined ? { then, ...(thenTargetInstanceId !== undefined ? { thenTargetInstanceId } : {}) } : {}),
                  ...(directHost !== undefined ? { braveTargetInstanceId: directHost, braveChoice: { hostId: directHost } } : {}),
                  ...(summonedBy !== undefined ? { summonedBy } : {}),
                  ...(ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
              }
            : undefined
    if (oncePerTurnByName) markFreeSummonByNameUsed(state, pid, cardId)
    if (onceEffectId !== undefined) markOnceNameUsed(state, pid, cardId, onceEffectId)
    if (zone === "trash") {
        summonFreeFromTrashIndex(state, pid, card.name, index, commonOpts)
        return
    }
    if (zone === "tegamoto") {
        summonFreeFromTegamotoIndex(state, pid, card.name, index, undefined, commonOpts)
        return
    }
    if (zone === "tegamotoFaceDown") {
        summonFreeFromTegamotoFaceDownIndex(state, pid, card.name, index, undefined, commonOpts)
        return
    }
    summonFreeFromHandIndex(state, pid, card.name, index, undefined, commonOpts)
}

