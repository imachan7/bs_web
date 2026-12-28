// 手札のカード自身が誘発してコストを支払わずに召喚できる効果（kind:"freeSummonFromHand"）の監視
import { instKind, cardNameIs, handCardBanned, hostsOf, magicEffectsOf, matchesTarget, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { hasMagicRestriction } from "../../../shared/cost"
import { bounceDenial as sharedBounceDenial } from "../../../shared/rules/bounceGate"
import { trashCardEffectsDisabled } from "../../../shared/rules/constraints"
import { isGrandwalkerSkillEffect } from "../../../shared/rules/grandwalker"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { noteCoverage } from "../../../shared/coverage"
import type { CardData, CardInstance, CardType, Color, EffectAction, EffectDef, EffectPay, GameState, Keyword, KourinMode, PendingChoice, PlayerId, ResumeFrame } from "../type"
import type { HandFreeSummonInfo, MagicUsedDecision, PresentedHandCard } from "../types/choice"
import type { ActionHandler } from "./actions/types"
import { findBattler, findInstanceAnywhere, getCard, log, noteBraveHostChoice, opponentOf, pushResumeFrames, pushSameEffectContinuation, requestTrashReturn, resolveInOrder, summonMinCores, suspend } from "./GameState"
import { isOnceNameUsed } from "./oncePerTurn"
import { hasDerivedForEffect, settleDerived } from "./derivedSettle"
import { braveCombineCandidates } from "../../../shared/summon"
import { summonVoidToll } from "../../../shared/rules/summonToll"
import type { CollectedTrigger } from "./blockDeclared"
import { summonPayPlan } from "./summonCores"
import { summonFreeFromHandIndex, summonFreeFromTegamotoIndex, summonFreeFromTrashIndex } from "./summon"
import { returnSpiritToHand } from "./bounce"
import { destroyCombinedBrave } from "./brave"
import { destroySpirit } from "./removal"
import { withCoresGainedCount } from "./eventCards"
import { fireFieldEventTriggers, queueHandReduced, type FieldEventExtraItem, type LifeLossCause } from "./fieldEventTriggers"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { matchesPick } from "./actions/revealAction"
import { tryOfferHandUseNegate } from "./magic/negate"
import { doKourinByMode } from "./keywords/kourin"
import { effectMagicUseDenial, useMagicByEffect } from "./magic/effectUse"
import { notifyOwnFieldMagicPlacedTrashReturn } from "./trashFieldMagicReturn"
import { canPayMagicFreeUseSurcharge, payMagicFreeUseSurcharge } from "./magic/freeUseSurcharge"
import { magicTargetMissing } from "./magic/targetRequirement"
import { moveSoulCore, soulCoreInTrash } from "./soulCore"
import { unpayablePayReason } from "./actions/pay"
import { targetableSpirits } from "./targeting"
import { placeDenial } from "./summonGate"
import { resolveAction } from "./EffectModules"

function effectPayPhrase(pay: EffectPay): string {
    if (pay === "free") return "コストを支払わずに"
    if (pay === "cost") return "コストを支払って"
    if (pay === "fieldCoresOnly") return "フィールドのコアだけでコストを支払って"
    if ("fixed" in pay) return `${pay.fixed}コスト支払って`
    if ("allFor" in pay) return `${pay.allFor}コストで召喚コストすべてを支払って`
    if ("fromGrandwalker" in pay) return `創界神ネクサスから${pay.fromGrandwalker.count}コストをボイドに支払って`
    if ("minusPerLastMoved" in pay) return `戻した枚数×-${pay.minusPerLastMoved}コストで`
    return `コスト${pay.as}として`
}

export function effectPayLabel(cardId: string, zone: "hand" | "trash" | "tegamoto", pay: EffectPay): string {
    const zoneLabel = zone === "trash" ? "トラッシュ" : zone === "tegamoto" ? "手元" : "手札"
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
    zone: "hand" | "trash" | "tegamoto",
    pay: EffectPay,
    minMaintain: number,
): boolean {
    if (!isEffectPayPaid(pay)) return canPayFreeSummonSurcharge(state, pid, card, minMaintain, false, false, undefined, card.colors, undefined)
    const origin = zone === "trash" ? "trash" : zone === "tegamoto" ? "tegamoto" : undefined
    const { cost } = resolveEffectPay(state, pid, card, pay, {
        fromHand: zone === "hand",
        ...(origin !== undefined ? { origin } : {}),
        effectSummon: true,
        effectSourceColors: card.colors,
        summonSuppression: undefined,
    })
    const need = cost + minMaintain + summonVoidToll(state, card, pid, undefined)
    return summonPayPlan(state, pid, need, false, false, undefined, minMaintain) !== null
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

// 自分のスピリットの効果で相手のスピリット/アルティメットが消滅したとき、
// 手札の「コストを支払わずに召喚できる」すべて（BS38-016）
export function opponentVanishedByOwnEffectHandItems(
    state: GameState,
    victimPid: PlayerId,
    vanished: CardInstance,
    sourceInstanceId: string | undefined,
): FieldEventExtraItem[] {
    if (sourceInstanceId === undefined) return []
    const oppPid = opponentOf(victimPid)
    const src = findBattler(state.players[oppPid], sourceInstanceId)
    if (!src || instKind(src) !== "spirit") return []
    const vanishedType = instKind(vanished) === "ultimate" ? "ultimate" : "spirit"
    const items: FieldEventExtraItem[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[oppPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, oppPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentSpiritVanishedByOwnEffect")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentSpiritVanishedByOwnEffect") continue
        if (!effect.subjectKinds.includes(vanishedType)) continue
        if (!matchesTarget(state, oppPid, src, effect.sourceFilter, src.instanceId)) continue
        if (!canPayHandSummon(state, oppPid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, oppPid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const nth = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({
            groupOnce: `handFreeSummon:${vanished.waiting?.event ?? ""}:${oppPid}:${cardId}:${nth}`,
            key: `handFreeSummonOnOppVanish:${oppPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid: oppPid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: oppPid,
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
    | { kind: "returnedByOpponent" }

export function matchesLeftFieldHandCard(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    left: CardInstance,
    cause: LeftFieldHandCause,
    zone: "hand" | "trash" | "tegamoto" = "hand",
): Extract<EffectDef, { kind: "freeSummonFromHand"; event: "ownSpiritDestroyed" }> | null {
    if (zoneSpiritEffectsDisabled(state, cardId)) return null
    if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) return null
    if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) return null
    const effect = getCard(cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "freeSummonFromHand"; event: "ownSpiritDestroyed" }> =>
            e.kind === "freeSummonFromHand" &&
            e.event === "ownSpiritDestroyed" &&
            (cause.kind !== "returnedByOpponent" || e.alsoOnReturnByOpponent === true),
    )
    if (!effect) return null
    if (!effect.zones.includes(zone)) return null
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

// 相手の効果で手札かデッキに戻るとき、手札の「コストを支払わずに召喚できる」
// （freeSummonFromHand.alsoOnReturnByOpponent。BS37-047-1、Q6023）を戻りの誘発と同じ列に並べる
export function returnByOpponentHandItems(state: GameState, pid: PlayerId, returned: CardInstance, event: string): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[pid].hand) {
        const effect = matchesLeftFieldHandCard(state, pid, cardId, returned, { kind: "returnedByOpponent" })
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        const nth = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({
            groupOnce: `handFreeSummon:${event}:${pid}:${cardId}:${nth}`,
            key: `handFreeSummonOnReturn:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

function matchesMagicUsedHandCard(
    state: GameState,
    pid: PlayerId,
    magicCard: CardData,
    handCardId: string,
): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId) || handCardBanned(state, pid, handCardId) !== null) return null
    const effect = getCard(handCardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownMagicUsed")
    if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownMagicUsed") return null
    if (effect.phase !== undefined && state.phase !== effect.phase) return null
    if (effect.turn === "own" && pid !== state.turnPlayer) return null
    if (effect.turn === "opponent" && pid === state.turnPlayer) return null
    if (effect.magicPick && !matchesPick(magicCard.cardId, effect.magicPick)) return null
    return effect
}

// マジック本体の効果解決後・派生効果の解決前に手札の該当カードを提示する（Q5582）
export function presentMagicUsedHandCards(state: GameState, pid: PlayerId, card: CardData): PresentedHandCard[] {
    const counts = new Map<string, number>()
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId)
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

// 自分のマジック使用の効果発揮後に手札から召喚できるカードすべて（Q5581・Q5582）。
// 派生効果があるときは派生効果の解決前に提示したカードだけを候補にする（2026-12-14 ユーザー確認：派生効果のドローで引いたカードは召喚できない）
export function magicUsedHandItems(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    presented?: PresentedHandCard[],
): MagicUsedDecision["own"] {
    const items: MagicUsedDecision["own"] = []
    const pushItem = (cardId: string, pay: EffectPay) => {
        items.push({
            key: `handFreeSummonOnMagicUsed:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", pay),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: pid,
                action: { type: "resolveHandFreeSummon", pid, cardId, pay },
            },
        })
    }
    if (presented !== undefined) {
        for (const entry of presented) {
            const effect = matchesMagicUsedHandCard(state, pid, card, entry.cardId)
            if (!effect) continue
            const inHand = state.players[pid].hand.filter((id) => id === entry.cardId).length
            const usable = Math.min(entry.count, inHand)
            if (usable <= 0) continue
            noteCoverage(effect, "freeSummonFromHand")
            for (let i = 0; i < usable; i++) pushItem(entry.cardId, effect.pay)
        }
        return items
    }
    for (const cardId of state.players[pid].hand) {
        const effect = matchesMagicUsedHandCard(state, pid, card, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId, effect.pay)
    }
    return items
}

// 手札のカード自身が持つ「〜の効果で手札から破棄されるとき/破棄されたとき、〜召喚できる」。
// 破棄されてトラッシュに置かれた直後に呼ぶ。複数枚同時に破棄された場合も1枚ずつ確認・召喚する（Q5928）。
export function tryFreeSummonOnHandDiscard(
    state: GameState,
    targetPid: PlayerId,
    cardId: string,
    sourceType: CardType | undefined,
    sourcePid: PlayerId,
): boolean {
    if (state.winner) return false
    // 破棄されてトラッシュに置かれた後に発揮するため、トラッシュでの効果封じも受ける（Q7346）
    if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, targetPid, cardId) !== null || trashCardEffectsDisabled(state, cardId, targetPid)) return false
    const matchesDiscardBy = (by: Extract<EffectDef, { kind: "freeSummonFromHandOnDiscarded" }>["by"]): boolean => {
        if (by === "opponentSpirit") return sourceType === "spirit" && sourcePid !== targetPid
        if (by === "opponent") return sourcePid !== targetPid
        if (by === "ownEffect") return sourcePid === targetPid
        if (by === "any") return true
        if (typeof by === "object" && "ownGrandwalkerSkill" in by) {
            return sourcePid === targetPid && isGrandwalkerSkillEffect(state.currentEffectSource?.cardId, state.currentEffectSource?.effectDefId, by.ownGrandwalkerSkill)
        }
        const _exhaustive: never = by
        throw new Error(`想定外の freeSummonFromHandOnDiscarded.by: ${String(_exhaustive)}`)
    }
    const effect = getCard(cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "freeSummonFromHandOnDiscarded" }> =>
            e.kind === "freeSummonFromHandOnDiscarded" && matchesDiscardBy(e.by),
    )
    if (!effect) return false
    const player = state.players[targetPid]
    const card = getCard(cardId)
    if (!canPayHandSummon(state, targetPid, card, "trash", effect.pay, handSummonMinMaintain(state, targetPid, card))) return false
    const index = player.trashCards.lastIndexOf(cardId)
    if (index === -1) return false
    noteCoverage(effect, "freeSummonFromHandOnDiscarded")
    if (state.pendingChoice) {
        // 同時に複数枚破棄された2枚目以降：前の確認待ちの解決後に続けて提示する（Q5928）
        pushSameEffectContinuation(state, [{
            kind: "action",
            selfInstanceId: null,
            actorPid: targetPid,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "askNext", candidates: [{ pid: targetPid, cardId, zone: "trash", pay: effect.pay, ...(effect.then !== undefined ? { then: effect.then } : {}) }] },
        }])
        return true
    }
    if (state.interactiveTargets) {
        suspend(state, {
            pid: targetPid,
            kind: "option",
            prompt: `${card.name}：破棄されたこのカードを、${effectPayPhrase(effect.pay)}召喚しますか？`,
            candidates: [],
            options: ["召喚する"],
            optional: true,
            confirm: true,
            trashFreeSummon: { pid: targetPid, cardId, trashIndex: index, pay: effect.pay, ...(effect.then !== undefined ? { then: effect.then } : {}) },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return true
    }
    const summonOpts =
        isEffectPayPaid(effect.pay) || effect.then !== undefined
            ? {
                  ...(isEffectPayPaid(effect.pay) ? { effectPay: effect.pay } : {}),
                  ...(effect.then !== undefined ? { then: effect.then } : {}),
              }
            : undefined
    summonFreeFromTrashIndex(state, targetPid, card.name, index, summonOpts)
    return true
}

// 自分のライフが減ったとき（ownLifeLost の列）、手札の「コストを支払わずに召喚できる」すべて。同名が複数あれば1枚ずつ（BSC24-003-1）。
// 場の「自分のライフが減ったとき」の誘発と同じ列に並び、順番はターンプレイヤーが選ぶ（2026-12-23 ユーザー確認）。
// cause が分からない（lifeLossCause を渡さない）減少は、相手のスピリットによるものとは扱わない
export function lifeReducedHandItems(state: GameState, pid: PlayerId, cause: LifeLossCause | undefined): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    const byOpponent = cause !== undefined && cause.pid !== pid && cause.kind !== "cost"
    const byOpponentSpirit = byOpponent && cause.sourceType === "spirit"
    for (const cardId of player.hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownLifeLost")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownLifeLost") continue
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
        if (!canPayHandSummon(state, pid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.thenOnEffectLoss !== undefined && cause?.kind === "effect" ? effect.thenOnEffectLoss : undefined
        items.push({
            key: `handFreeSummonOnLifeReduced:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay, ...(then !== undefined ? { then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

function bounceableOppSpiritsForHandCard(state: GameState, pid: PlayerId, cardId: string): CardInstance[] {
    const oppPid = opponentOf(pid)
    const card = getCard(cardId)
    const src = { pid, type: card.type, colors: card.colors, cardId }
    return targetableSpirits(state, oppPid).filter((sp) => sharedBounceDenial(state, oppPid, sp, "hand", true, src) === null)
}

// 相手の『このスピリットの煌臨時』効果が発揮したとき（finishSummonEffect の S3 通知と同じ時点。BS45-040-1・Q7356）。
// 相手のスピリット1体を手札に戻すことで pay の方法で召喚できる手札のカードすべてを列に並べる
export function opponentKourinEffectResolvedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const player = state.players[pid]
    for (const cardId of player.hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentKourinEffectResolved")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentKourinEffectResolved") continue
        if (effect.cost.kind === "returnOpponentSpiritToHand" && bounceableOppSpiritsForHandCard(state, pid, cardId).length === 0) continue
        if (!canPayHandSummon(state, pid, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, pid, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOppKourinResolved:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay, returnOpponentSpiritAsCost: true },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

type ZoneCandidate = Omit<HandFreeSummonInfo, "remainingZoneCandidates">

// 候補1枚の召喚結果。failedAfterReturn＝アタッカーを手札に戻すコストは払ったが召喚できなかった
// （次の候補では戻し直さない。#1343）
type ApplyResult = "summoned" | "failed" | "failedAfterReturn"

// 確認を出したあとに手札/トラッシュから失われていた場合やコストのアタッカーが場を離れていた場合は何もしない。
// 戻り値は召喚が成立したか（非対話で次の候補を試す判定と、残り候補へ進む判定に使う）
export function applyHandFreeSummon(state: GameState, info: HandFreeSummonInfo, skipHandUseNegate?: true): boolean {
    if (info.oncePerTurnByName && isFreeSummonByNameUsed(state, info.pid, info.cardId)) return false
    if ((info.zone ?? "hand") === "hand" && skipHandUseNegate !== true) {
        const res = tryOfferHandUseNegate(state, info.pid, info.cardId, { kind: "handFreeSummon", info })
        if (res === "asked" || res === "negated") return false
    }
    const summoned = applyZoneCandidate(state, info) === "summoned"
    if (summoned && info.oncePerTurnByName) markFreeSummonByNameUsed(state, info.pid, info.cardId)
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
function continueZoneFreeSummonCandidates(state: GameState, candidates: ZoneCandidate[]): void {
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
    const zoneList = info.zone === "trash" ? state.players[info.pid].trashCards : info.zone === "tegamoto" ? state.players[info.pid].tegamoto : state.players[info.pid].hand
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
    // 相手のスピリット1体を手札に戻すことで召喚する（BS45-040-1・Q7356）：戻せなければ召喚しない
    if (info.returnOpponentSpiritAsCost === true && info.returnCostPaid !== true) {
        const oppPid = opponentOf(info.pid)
        const cands = bounceableOppSpiritsForHandCard(state, info.pid, info.cardId)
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
    if (!summonZoneCandidate(state, info)) declineHandFreeSummon(state, info)
}

// 候補カードを実際に召喚する。召喚が成立したか（置き場からカードが減った／選択待ちが立った）を返す
function summonZoneCandidate(state: GameState, info: HandFreeSummonInfo): boolean {
    const zoneList = info.zone === "trash" ? state.players[info.pid].trashCards : info.zone === "tegamoto" ? state.players[info.pid].tegamoto : state.players[info.pid].hand
    const before = zoneList.filter((id) => id === info.cardId).length
    const index = zoneList.indexOf(info.cardId)
    if (index === -1) return false
    const paidOpts = isEffectPayPaid(info.pay) ? { effectPay: info.pay } : {}
    const thenOpts = info.then !== undefined ? { then: info.then, ...(info.thenTargetInstanceId !== undefined ? { thenTargetInstanceId: info.thenTargetInstanceId } : {}) } : {}
    if (getCard(info.cardId).type === "nexus") {
        resolveAction(state, info.pid, null, { type: "deployNexus", from: info.zone === "trash" ? "trash" : "hand", deployIndex: index }, undefined, undefined, undefined, undefined, undefined, info.cardId)
    } else if (info.zone === "trash") {
        const summonOpts = isEffectPayPaid(info.pay) || info.then !== undefined ? { ...paidOpts, ...thenOpts } : undefined
        summonFreeFromTrashIndex(state, info.pid, getCard(info.cardId).name, index, summonOpts)
    } else if (info.zone === "tegamoto") {
        const srcColors = getCard(info.cardId).colors
        const summonOpts = { ...paidOpts, ...thenOpts, effectSourceColors: srcColors }
        summonFreeFromTegamotoIndex(state, info.pid, getCard(info.cardId).name, index, undefined, summonOpts)
    } else if (isEffectPayPaid(info.pay)) {
        // 有償版（コスト◯として／◯コスト支払って／コストを支払って召喚できる）：支払いは summonFreeFromHandIndex の effectPay 経路
        summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, { effectPay: info.pay, effectSourceColors: getCard(info.cardId).colors, ...thenOpts })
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
                action: { type: "summon", from: "hand", bravesOnly: true, combineHandIndex: index },
                selfInstanceId: null,
                ...(entry !== undefined ? { effectDefId: entry.id } : {}),
            })
            return true
        }
        summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, { effectSourceColors: getCard(info.cardId).colors, ...(info.then !== undefined ? thenOpts : {}) })
    } else {
        summonFreeFromHandIndex(state, info.pid, getCard(info.cardId).name, index, undefined, { effectSourceColors: getCard(info.cardId).colors, ...(info.then !== undefined ? thenOpts : {}) })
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
    const zoneLabel = head.zone === "trash" ? "トラッシュ" : "手札"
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
            if (action.info.returnOpponentSpiritAsCost === true && action.info.returnCostPaid !== true && targetInstanceId !== undefined) {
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
            noteCoverage(effect, "freeSummonFromHand")
            candidates.push({
                pid,
                cardId,
                zone,
                pay: effect.pay,
                attackerInstanceId: attacker.instanceId,
                ...(effect.returnAttackerAsCost ? { returnAttackerAsCost: true as const } : {}),
                ...(effect.oncePerEvent ? { oncePerEvent: true as const } : {}),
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
    const effect = getCard(cardId).effects.find((e) => e.kind === "kourinFromHandOnEvent" && e.id === effectId)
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
    noteCoverage(effect, "kourinFromHandOnEvent")
    doKourinByMode(state, pid, cardId, targetId, mode, () => {})
}

export const resolveHandKourinHandler: ActionHandler<"resolveHandKourin"> = (ctx, action) => {
    const { state, chosenOption } = ctx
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
// ステップ開始時に手札にあった分だけ集める（そのステップで引いた分は使えない。Q12160）。
// 煌臨条件・[ソウルコア]の置き先はカードに書かれたとおり（Q12157）
export function opponentEndStepHandKourinItems(
    state: GameState,
): { pid: PlayerId; cardId: string; effectId: string; mode: KourinMode; occurrence: number }[] {
    const pid = opponentOf(state.turnPlayer)
    const items: { pid: PlayerId; cardId: string; effectId: string; mode: KourinMode; occurrence: number }[] = []
    const seen: Record<string, number> = {}
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "kourinFromHandOnEvent" && e.event === "opponentEndStep",
        )
        if (!effect || effect.kind !== "kourinFromHandOnEvent" || effect.event !== "opponentEndStep") continue
        if (typeof kourinCheckCard(state, pid, cardId, effect.mode) === "string") continue
        const occurrence = (seen[cardId] = (seen[cardId] ?? 0) + 1)
        items.push({ pid, cardId, effectId: effect.id, mode: effect.mode, occurrence })
    }
    return items
}

// 指定名の自分のスピリットがアタックしたとき、手札/手元の「コストを支払わずに召喚できる」すべて（BS43-RVX05-1）。
// アタック宣言の列に混ぜる
export function ownSpiritAttackedHandFreeSummonItems(state: GameState, pid: PlayerId, attacker: CardInstance): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const scanZone = (zone: "hand" | "tegamoto", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) continue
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
                    action: { type: "resolveHandFreeSummon", pid, cardId, zone, pay: effect.pay },
                },
                run: () => resolveHandFreeSummon(state, pid, cardId, effect.pay, undefined, undefined, zone),
            })
        }
    }
    scanZone("hand", state.players[pid].hand)
    scanZone("tegamoto", state.players[pid].tegamoto)
    return items
}

// 相手の効果でスピリットが召喚されたとき、手札の「コストを支払わずに使用できる」マジックすべて（BS43-090-1）。
// 召喚された側の『召喚時』と同じ列に混ぜる（Q25554）
export function opponentEffectSpiritSummonedHandMagicItems(state: GameState, holderPid: PlayerId): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[holderPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, holderPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "freeMagicFromHandOnEvent" && e.event === "opponentEffectSpiritSummoned",
        )
        if (!effect || effect.kind !== "freeMagicFromHandOnEvent") continue
        items.push({
            key: `handFreeMagicOnOppEffectSummon:${holderPid}:${cardId}:${items.length}`,
            label: `${getCard(cardId).name}（手札からのコスト不払い使用）`,
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeMagic", pid: holderPid, cardId, effectId: effect.id },
            },
            run: () => resolveHandFreeMagicAsk(state, holderPid, cardId, effect.id),
        })
    }
    return items
}

// 手札の無償使用マジック1枚分の任意確認。使う場合は resolveHandFreeMagic ハンドラ（magic/effectUse.ts）が使用手続きへ進める
export function resolveHandFreeMagicAsk(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    if (!state.players[pid].hand.includes(cardId)) return
    if (state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${getCard(cardId).name}をコストを支払わずに使用しますか？`,
            candidates: [],
            options: ["使用する", "使用しない"],
            optional: false,
            action: { type: "resolveHandFreeMagic", pid, cardId, effectId },
            selfInstanceId: null,
        })
        return
    }
    useHandFreeMagic(state, pid, cardId, effectId)
}

// 手札の無償使用マジックを使う（使用の制限を受け、無効化・使用時の誘発も通常の使用と同じ）
export function useHandFreeMagic(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    const player = state.players[pid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const card = getCard(cardId)
    if (handCardBanned(state, pid, cardId) !== null) return
    if (effectMagicUseDenial(state, pid, card, "flash", undefined, true) !== null) return
    const effect = card.effects.find((e) => e.kind === "freeMagicFromHandOnEvent" && e.id === effectId)
    if (effect) noteCoverage(effect, "freeMagicFromHandOnEvent")
    player.hand.splice(handIndex, 1)
    queueHandReduced(state, pid, 1)
    log(state, `${player.name}は手札の${card.name}をコストを支払わずに使用した。`)
    useMagicByEffect(state, pid, cardId, "flash", false, undefined, false, undefined, undefined, true)
}

export const resolveHandFreeMagicHandler: ActionHandler<"resolveHandFreeMagic"> = (ctx, action) => {
    const { state, chosenOption } = ctx
    if (chosenOption === undefined) {
        resolveHandFreeMagicAsk(state, action.pid, action.cardId, action.effectId)
        return
    }
    if (chosenOption !== "使用する") {
        log(state, `${getCard(action.cardId).name}は使用しなかった。`)
        return
    }
    useHandFreeMagic(state, action.pid, action.cardId, action.effectId)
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
export function useMainStepStartFreeMagic(state: GameState, pid: PlayerId, cardId: string, effectId: string): void {
    if (!canUseMainStepStartFreeMagic(state, pid, cardId, effectId)) return
    const player = state.players[pid]
    const handIndex = player.hand.indexOf(cardId)
    if (handIndex === -1) return
    const card = getCard(cardId)
    const effect = card.effects.find((e) => e.kind === "freeMagicOnStepStart" && e.id === effectId)
    if (effect) noteCoverage(effect, "freeMagicOnStepStart")
    const totalMoved = player.trashCores
    if (soulCoreInTrash(player)) moveSoulCore(player, { zone: "reserve" })
    player.reserve += player.trashCores
    player.trashCores = 0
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

export function opponentBraveSummonedHandItems(state: GameState, oppPid: PlayerId, braveInst?: CardInstance, braveFamilies?: string[]): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[oppPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, oppPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentBraveSummoned")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentBraveSummoned") continue
        if (effect.excludeFamily !== undefined && braveFamilies?.includes(effect.excludeFamily)) continue
        const destroyBraveInstanceId = effect.destroysEventBrave && braveInst !== undefined ? braveInst.instanceId : undefined
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOppBrave:${oppPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            frame: { kind: "action", selfInstanceId: null, actorPid: oppPid, action: { type: "resolveHandFreeSummon", pid: oppPid, cardId, pay: effect.pay, ...(destroyBraveInstanceId !== undefined ? { destroyBraveInstanceId } : {}) } },
            run: () => resolveHandFreeSummon(state, oppPid, cardId, effect.pay, undefined, undefined, "hand", destroyBraveInstanceId),
        })
    }
    return items
}

// 相手のスピリット/アルティメットが召喚された/《煌臨》したとき、手札・トラッシュの
// 「コストを支払わずに召喚できる」すべて（CB01-028・Q12838：複数枚あればそれぞれ召喚できる）。
// 召喚された側の『召喚時』、または《煌臨》した側の『煌臨時』と同じ列に並べる
function collectOpponentBattlerSummonedOrKourined(
    state: GameState,
    oppPid: PlayerId,
    subjectKind: "spirit" | "ultimate",
): { cardId: string; zone: "hand" | "trash"; pay: EffectPay; label: string }[] {
    const hits: { cardId: string; zone: "hand" | "trash"; pay: EffectPay; label: string }[] = []
    const scanZone = (zone: "hand" | "trash", cards: readonly string[]) => {
        for (const cardId of cards) {
            if (zoneSpiritEffectsDisabled(state, cardId)) continue
            if (zone === "hand" && handCardBanned(state, oppPid, cardId) !== null) continue
            if (zone === "trash" && trashCardEffectsDisabled(state, cardId, oppPid)) continue
            const effect = getCard(cardId).effects.find(
                (e): e is Extract<EffectDef, { kind: "freeSummonFromHand"; event: "opponentBattlerSummonedOrKourined" }> =>
                    e.kind === "freeSummonFromHand" && e.event === "opponentBattlerSummonedOrKourined",
            )
            if (!effect) continue
            if (!effect.zones.includes(zone)) continue
            if (!effect.kinds.includes(subjectKind)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && oppPid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && oppPid === state.turnPlayer) continue
            }
            if (!canPayHandSummon(state, oppPid, getCard(cardId), zone, effect.pay, handSummonMinMaintain(state, oppPid, getCard(cardId)))) continue
            noteCoverage(effect, "freeSummonFromHand")
            hits.push({
                cardId,
                zone,
                pay: effect.pay,
                label: effectPayLabel(cardId, zone, effect.pay),
            })
        }
    }
    scanZone("hand", state.players[oppPid].hand)
    scanZone("trash", state.players[oppPid].trashCards)
    return hits
}

export function opponentBattlerSummonedOrKourinedHandItems(
    state: GameState,
    oppPid: PlayerId,
    subjectKind: "spirit" | "ultimate",
): CollectedTrigger[] {
    const hits = collectOpponentBattlerSummonedOrKourined(state, oppPid, subjectKind)
    return hits.map((h, idx) => ({
        key: `handFreeSummonOnOppBattler:${h.zone}:${oppPid}:${h.cardId}:${idx}`,
        label: h.label,
        frame: {
            kind: "action",
            selfInstanceId: null,
            actorPid: oppPid,
            action: { type: "resolveHandFreeSummon", pid: oppPid, cardId: h.cardId, zone: h.zone, pay: h.pay },
        },
        run: () => resolveHandFreeSummon(state, oppPid, h.cardId, h.pay, undefined, undefined, h.zone),
    }))
}

export function opponentBattlerSummonedOrKourinedHandExtraItems(
    state: GameState,
    oppPid: PlayerId,
    subjectKind: "spirit" | "ultimate",
): FieldEventExtraItem[] {
    const hits = collectOpponentBattlerSummonedOrKourined(state, oppPid, subjectKind)
    return hits.map((h, idx) => ({
        key: `handFreeSummonOnOppBattlerKourin:${h.zone}:${oppPid}:${h.cardId}:${idx}`,
        label: h.label,
        action: { type: "resolveHandFreeSummon", pid: oppPid, cardId: h.cardId, zone: h.zone, pay: h.pay },
        selfInstanceId: null,
        actorPid: oppPid,
    }))
}

// バースト効果以外で相手がコストを支払わずにスピリットを召喚したとき、手札の「ただちに召喚できる」すべて（BS41-069・Q6600）。
// 召喚された側の『召喚時』の列より前に確認・解決する
export function opponentSpiritFreeSummonedHandItems(state: GameState, oppPid: PlayerId): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    for (const cardId of state.players[oppPid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, oppPid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentSpiritFreeSummoned")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentSpiritFreeSummoned") continue
        noteCoverage(effect, "freeSummonFromHand")
        const then = effect.then
        items.push({
            key: `handFreeSummonOnOppSpiritFree:${oppPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            frame: { kind: "action", selfInstanceId: null, actorPid: oppPid, action: { type: "resolveHandFreeSummon", pid: oppPid, cardId, pay: effect.pay, ...(then !== undefined ? { then } : {}) } },
            run: () => resolveHandFreeSummon(state, oppPid, cardId, effect.pay, then),
        })
    }
    return items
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

// 自分のバースト発動後（効果解決終了後。BS38-030・Q6129）、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent ownBurstActivated の extraItems として、場の誘発と同じ列に混ぜる（F12）
export function ownBurstActivatedHandItems(state: GameState, pid: PlayerId, burstColors: Color[]): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    const hand = state.players[pid].hand
    for (let i = 0; i < hand.length; i++) {
        const cardId = hand[i]!
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "freeSummonFromHand" && e.event === "ownBurstActivated" && (e.burstColor === "any" || burstColors.includes(e.burstColor)),
        )
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOwnBurstActivated:${pid}:${cardId}:${i}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// 相手のバースト発動後（効果解決終了後。Q11697）、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent opponentBurstActivated の extraItems として、場の誘発と同じ列に混ぜる（F7・BSC20-X03）
export function opponentBurstActivatedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentBurstActivated")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOpponentBurstActivated:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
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

// 自分のネクサスが配置されたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
// fieldEvent ownNexusDeployed の extraItems として、場の誘発と同じ列に混ぜる（BS14-060）
export function ownNexusDeployedHandItems(state: GameState, pid: PlayerId): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "ownNexusDeployed")
        if (!effect || effect.kind !== "freeSummonFromHand") continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOnOwnNexusDeployed:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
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
    zone: "hand" | "trash" | "tegamoto" = "hand",
    destroyBraveInstanceId?: string,
    trashCardId?: string, // 手札（cardId）のかわりに、トラッシュのこのカードを召喚することも選べる
    returnOpponentSpiritAsCost?: true,
    oncePerTurnByName?: true,
): void {
    if (state.pendingChoice || state.winner) return
    if (oncePerTurnByName && isFreeSummonByNameUsed(state, pid, cardId)) return
    if (zone === "hand" && handCardBanned(state, pid, cardId) !== null) return
    if (zone === "trash" && trashCardEffectsDisabled(state, cardId, pid)) return
    const zoneList = zone === "trash" ? state.players[pid].trashCards : zone === "tegamoto" ? state.players[pid].tegamoto : state.players[pid].hand
    const index = zoneList.indexOf(cardId)
    if (index === -1) return
    // 相手のブレイヴを破壊して召喚する形（BS42-069-1・Q6769）：対象のブレイヴが既に場に無い／破壊待機中なら不発
    if (destroyBraveInstanceId !== undefined && findAliveBraveOnField(state, opponentOf(pid), destroyBraveInstanceId) === null) return
    // 相手のスピリット1体を手札に戻して召喚する形（BS45-040-1・Q7356）：戻せる相手スピリットがいなければ不発
    if (returnOpponentSpiritAsCost === true && bounceableOppSpiritsForHandCard(state, pid, cardId).length === 0) return
    const card = getCard(cardId)
    const isNexus = card.type === "nexus"
    const combineHosts = card.type === "brave" ? braveCombineCandidates(state, pid, cardId) : []
    const minMaintain = combineHosts.length > 0 ? 0 : summonMinCores(state, pid, card)
    if (isNexus) {
        if (placeDenial(cardId, false) !== null) return
    } else if (!canPayHandSummon(state, pid, card, zone, pay, minMaintain)) {
        return
    }
    const zoneLabel = zone === "trash" ? "トラッシュ" : zone === "tegamoto" ? "手元" : "手札"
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
                ...(oncePerTurnByName ? { oncePerTurnByName: true } : {}),
            },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return
    }
    if (destroyBraveInstanceId !== undefined || returnOpponentSpiritAsCost === true) {
        applyZoneCandidate(state, {
            pid,
            cardId,
            zone,
            pay,
            ...(then !== undefined ? { then } : {}),
            ...(thenTargetInstanceId !== undefined ? { thenTargetInstanceId } : {}),
            ...(destroyBraveInstanceId !== undefined ? { destroyBraveInstanceId } : {}),
            ...(returnOpponentSpiritAsCost === true ? { returnOpponentSpiritAsCost: true } : {}),
        })
        return
    }
    if (zone === "hand") {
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
            },
        })
        if (res === "asked" || res === "negated") return
    }
    if (isNexus) {
        if (oncePerTurnByName) markFreeSummonByNameUsed(state, pid, cardId)
        resolveAction(state, pid, null, { type: "deployNexus", from: zone === "trash" ? "trash" : "hand", deployIndex: index }, undefined, undefined, undefined, undefined, undefined, cardId)
        return
    }
    const isPaid = isEffectPayPaid(pay)
    const directHost = combineHosts.length > 0 && !canPayHandSummon(state, pid, card, zone, pay, summonMinCores(state, pid, card)) ? combineHosts[0] : undefined
    const commonOpts =
        isPaid || then !== undefined || directHost !== undefined
            ? {
                  ...(isPaid ? { effectPay: pay } : {}),
                  ...(then !== undefined ? { then, ...(thenTargetInstanceId !== undefined ? { thenTargetInstanceId } : {}) } : {}),
                  ...(directHost !== undefined ? { braveTargetInstanceId: directHost, braveChoice: { hostId: directHost } } : {}),
              }
            : undefined
    if (oncePerTurnByName) markFreeSummonByNameUsed(state, pid, cardId)
    if (zone === "trash") {
        summonFreeFromTrashIndex(state, pid, card.name, index, commonOpts)
        return
    }
    if (zone === "tegamoto") {
        summonFreeFromTegamotoIndex(state, pid, card.name, index, undefined, commonOpts)
        return
    }
    summonFreeFromHandIndex(state, pid, card.name, index, undefined, commonOpts)
}

function matchesSoulCoreTrashedHandCard(state: GameState, holderPid: PlayerId, handCardId: string): Extract<EffectDef, { kind: "freeSummonFromHand" }> | null {
    if (zoneSpiritEffectsDisabled(state, handCardId) || handCardBanned(state, holderPid, handCardId) !== null) return null
    const effect = getCard(handCardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentSoulCoreTrashed")
    if (!effect || effect.kind !== "freeSummonFromHand") return null
    return effect
}

// 相手の[ソウルコア]が相手のトラッシュに置かれたとき、派生効果の解決前に手札の該当カードを提示する（BS34-X03-1・Q5740）
export function presentSoulCoreTrashedHandCards(state: GameState, trashedPid: PlayerId): PresentedHandCard[] {
    const holderPid = opponentOf(trashedPid)
    const counts = new Map<string, number>()
    for (const cardId of state.players[holderPid].hand) {
        const effect = matchesSoulCoreTrashedHandCard(state, holderPid, cardId)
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

// 相手の[ソウルコア]が相手のトラッシュに置かれたとき、手札から召喚できるカードすべて（BS34-X03-1・Q5733）
export function soulCoreTrashedHandItems(
    state: GameState,
    trashedPid: PlayerId,
    presented?: PresentedHandCard[],
): MagicUsedDecision["opponent"] {
    const holderPid = opponentOf(trashedPid)
    const items: MagicUsedDecision["opponent"] = []
    const pushItem = (cardId: string, pay: EffectPay) => {
        items.push({
            key: `handFreeSummonOnSoulCoreTrashed:${holderPid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", pay),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: holderPid,
                action: { type: "resolveHandFreeSummon", pid: holderPid, cardId, pay },
            },
        })
    }
    if (presented !== undefined) {
        for (const entry of presented) {
            const effect = matchesSoulCoreTrashedHandCard(state, holderPid, entry.cardId)
            if (!effect) continue
            const inHand = state.players[holderPid].hand.filter((id) => id === entry.cardId).length
            const usable = Math.min(entry.count, inHand)
            if (usable <= 0) continue
            noteCoverage(effect, "freeSummonFromHand")
            for (let i = 0; i < usable; i++) pushItem(entry.cardId, effect.pay)
        }
        return items
    }
    for (const cardId of state.players[holderPid].hand) {
        const effect = matchesSoulCoreTrashedHandCard(state, holderPid, cardId)
        if (!effect) continue
        noteCoverage(effect, "freeSummonFromHand")
        pushItem(cardId, effect.pay)
    }
    return items
}

export function presentSoulCoreTrashedHandCardsForPids(
    state: GameState,
    trashedPids: PlayerId[],
): Partial<Record<PlayerId, PresentedHandCard[]>> | undefined {
    const unique = [...new Set(trashedPids)]
    const byPid: Partial<Record<PlayerId, PresentedHandCard[]>> = {}
    let any = false
    for (const pid of unique) {
        const cards = presentSoulCoreTrashedHandCards(state, pid)
        if (cards.length > 0) {
            byPid[pid] = cards
            any = true
        }
    }
    return any ? byPid : undefined
}

export function resolveSoulCoreTrashedHandItems(
    state: GameState,
    trashedPids: PlayerId[],
    presentedByPid?: Partial<Record<PlayerId, PresentedHandCard[]>>,
): void {
    if (state.winner) return
    const pids = [...new Set(trashedPids)]
    const items = pids.flatMap((pid) => soulCoreTrashedHandItems(state, pid, presentedByPid?.[pid]))
    if (items.length === 0) return
    resolveInOrder(state, items, {
        resolve: (i) => {
            if (i.frame.kind === "action" && i.frame.action.type === "resolveHandFreeSummon") {
                resolveHandFreeSummon(state, i.frame.action.pid, i.frame.action.cardId, i.frame.action.pay)
            }
        },
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
}

// 効果・起導・召喚などの出口で、派生効果の前に手札の該当カードを提示し、派生効果解決後に召喚する（Q5740）
export const resolveSoulCoreTrashedAfterEffectHandler: ActionHandler<"resolveSoulCoreTrashedAfterEffect"> = (ctx, action) => {
    const { state } = ctx
    if (state.winner) return
    if (action.settled === true) {
        resolveSoulCoreTrashedHandItems(state, action.trashedPids, action.presentedByPid)
        return
    }
    const hasDerived = hasDerivedForEffect(state, action.effectId)
    const presentedByPid = hasDerived ? presentSoulCoreTrashedHandCardsForPids(state, action.trashedPids) : undefined
    if (hasDerived) {
        settleDerived(state, action.effectId, undefined, true)
        if (state.pendingChoice && !state.winner) {
            pushResumeFrames(state, [
                {
                    kind: "action",
                    selfInstanceId: null,
                    action: {
                        type: "resolveSoulCoreTrashedAfterEffect",
                        trashedPids: action.trashedPids,
                        effectId: action.effectId,
                        settled: true,
                        ...(presentedByPid !== undefined ? { presentedByPid } : {}),
                    },
                },
            ])
            return
        }
    }
    resolveSoulCoreTrashedHandItems(state, action.trashedPids, presentedByPid)
}

// 効果の途中で中断したとき、その効果の最後のフレームの後ろに resolveSoulCoreTrashedAfterEffect を積む（既存フレームがあれば trashedPids へ合流）
export function queueSoulCoreTrashedAfterEffect(state: GameState, effectId: string, pids: PlayerId[]): void {
    if (pids.length === 0) return
    const existing = state.resumeStack.find(
        (f): f is Extract<ResumeFrame, { kind: "action" }> =>
            f.kind === "action" && f.action.type === "resolveSoulCoreTrashedAfterEffect" && f.action.effectId === effectId,
    )
    if (existing && existing.action.type === "resolveSoulCoreTrashedAfterEffect") {
        existing.action.trashedPids = [...new Set([...existing.action.trashedPids, ...pids])]
        return
    }
    let insertAt = 0
    for (let i = state.resumeStack.length - 1; i >= 0; i--) {
        const f = state.resumeStack[i]
        if (f && ((f.kind === "action" && f.effectId === effectId) || (f.kind === "destroyBatch" && f.context?.effectId === effectId) || (f.kind === "kagemushaStep" && f.effectId === effectId))) {
            insertAt = i + 1
            break
        }
    }
    state.resumeStack.splice(insertAt, 0, {
        kind: "action",
        selfInstanceId: null,
        action: { type: "resolveSoulCoreTrashedAfterEffect", trashedPids: [...new Set(pids)], effectId },
    })
}

// 効果が最後まで終わった側で、同じ effectId の積み済みフレームを取り除いてその trashedPids を返す
export function takeQueuedSoulCoreTrashedPids(state: GameState, effectId: string): PlayerId[] {
    const pids: PlayerId[] = []
    for (let i = state.resumeStack.length - 1; i >= 0; i--) {
        const f = state.resumeStack[i]
        if (f?.kind === "action" && f.action.type === "resolveSoulCoreTrashedAfterEffect" && f.action.effectId === effectId) {
            pids.unshift(...f.action.trashedPids)
            state.resumeStack.splice(i, 1)
        }
    }
    return [...new Set(pids)]
}
