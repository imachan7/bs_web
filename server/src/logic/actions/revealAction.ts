// オープン統合の器 reveal（docs/design/REVEAL_UNIFY.md §4）。
import { resolveOpponentCorePay } from "../opponentCorePay"
// reveal.ts（旧17 type の置き場）は増やさず、こちらに新設する。
import { placeNexusOnField } from "../nexusZone"
import { recordRevealedAddedToHand, recordTargets } from "../record"
import { referencedNexuses } from "../../../../shared/rules/grandwalker"
import { hasTriggeredEffect } from "../../../../shared/rules/cardPick"
import { askSummonExtraCosts, paySummonExtraCosts, settleSummonExtraCostAnswer } from "../summonCostRules"
import { createSummoned } from "../summonInstance"
import { effectMagicUseDenial, useMagicByEffect } from "../magic/effectUse"
import { chargeEffectFlashUse } from "../flashUseTax"
import { payMagicFreeUseSurcharge } from "../magic/freeUseSurcharge"
import { canPayMagicCost, payMagicCostThenResolve } from "../magic/payThenResolve"
import { beginMagicUse } from "../magic/inUse"
import { handGainCapRemaining, handGainDenial, recordEffectHandGain } from "../handGate"
import { cardSelfImmuneInZone } from "../../../../shared/rules/cardSelfImmunity"
import { summonVoidToll, voidTollPayable } from "../../../../shared/rules/summonToll"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { isImajinBrave } from "../../../../shared/rules/imajin"
import { isSagaBrave } from "../../../../shared/rules/sagaBrave"
import { allBraveHosts, cardHasAccel, isMagicCard, revealedAsEffect } from "../../../../shared/rules"
import { askSurchargePay, canPayFreeSummonSurcharge, payFreeSummonSurchargeKeeping, payVoidToll, surchargeOwed } from "../summonSurcharge"
import { askSummonCores, summonPayPlan } from "../summonCores"
import { askMaintainCoreSource, maintainCoreSourceCandidates, pickDefaultMaintainCoreSource, settleMaintainCoreSourceDeplete, takeMaintainCoreToReserve } from "../maintainCoreFrom"
import { askSummonMillCount } from "../summonMillCost"
import { normalReserveOf, placeSoulCoreOnSummoned, reserveSoulCoreMustBePlaced, soulCoreInReserve } from "../soulCore"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, CardPick, EffectAction, GameState, Keyword, KeywordResolvedRecord, PlayerId, PlayerState } from "../../type"
import { createInstance, currentLevel, getCard, log, opponentOf, summonMinCores, pushResumeFrames, resolveInOrder, suspend } from "../GameState"
import { anyDeckOpenItems, deckOpenSourceFromCtx, offerAnyDeckOpenToHand, openedByEntries, openedBySourceDeckOpenActionEntries, openedBySourceEntries, openerOpenedImmediateEntries, stepAnyDeckOpenToHand } from "../keywords/openedBy"
import { collectOpenedExtraToHand, runOpenedExtraToHand } from "../keywords/openedExtraToHand"
import { collectOpenedDirectCombineSlots } from "../keywords/openedDirectCombineSummon"
import { makeOpenBothAccelDeclareAction, makeRevealedAccelDeclareAction, stepDeclareRevealedAccel } from "../keywords/revealedAccel"
import { startOpenBothSummonAfter } from "./openBothSummon"
import { withKeywordResolvedRecord } from "../keywords/keywordResolved"
import { isDeckIndexFaceUp, onDeckInsertAt, onDeckRemoveAt, onDeckRemoveTop } from "../zones/deckFaceUp"
import { pushDeckBottomWithTegamotoOffer } from "../zones/deckBottomToTegamoto"
import { placeDetachedMagicOnField } from "../zones/fieldMagic"
import { offerMilledSourceToHand } from "../zones/mill"
import { notifyCardsPutToTrashByEffect } from "../zones/putToTrash"
import { openedReturnsToTrash } from "../openedReturnToTrash"
import { countEffectCounter, emitEvent, payAutoPlan, payCost, payCostWithSoul, fireSummonSequence, countSummonThisTurn, fireSummonTrigger, notifyHandGained, requestChoice, resolveTensho } from "../EffectModules"
import { fireFieldEventTriggers, fireNexusDeployed } from "../fieldEventTriggers"
import { deployWithSummonBatch, fireOracleOnSummon } from "../summon"
import { cardColorsInZone, cardHasTeam, hasAtLeastColors, isOnlyColor, isVanillaCard } from "../../../../shared/rules/level"
import { askSummonConditionExhaustChoice, paySummonConditionIgnoreByExhaust, placeDenial, resolveAskedSummonConditionExhaustChoice, summonConditionExhaustChosenId, summonDenial } from "../summonGate"
import { askEffectUltimateSummonTollChoice, payEffectUltimateSummonToll, resolveAskedEffectUltimateSummonTollChoice } from "../effectUltimateSummonToll"
import { askEffectSummonLifeTollChoice, paySummonLifeToll } from "../lifeToll"
import { cardFamilies, cardHasFamily, hasKeyword, instHasColor, instanceSymbolUnits, countSymbols, countNexusesWeighted, battlers, effectSources } from "../../../../shared/rules"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import { effectiveCost } from "../../../../shared/cost"
import { isEffectPayPaid, isEffectPayReducible, resolveEffectPay } from "../../../../shared/rules/effectPay"
import { activateBurstCard, burstCardIgnoresEffects, tryBurstReturnOnSelfDiscard } from "../keywords/burst"
import { attachBrave } from "../brave"
import { lastMovedOf, recordMoved } from "../record"
import { countedAmount } from "../counted"
import { placeSummonedOnField } from "../summonPlacement"
import { askBraveCombineChoice, braveChoiceHostId, resolveAskedBraveCombineChoice } from "../braveCombineChoice"
import { keywordRevealCount } from "../keywords/keywordReveal"
import { noteKeywordSummoned } from "../keywords/keywordSummonReport"
import { vacateBurst } from "../burstSlot"

type RevealDest = NonNullable<Extract<EffectAction, { type: "revealApplyOne" }>["dest"]>

export // バーストエリアのカードを外して返す（オープンしたら元のバーストではなくなる）
function takeOwnBurst(state: GameState, holderPid: PlayerId, effectOwnerPid: PlayerId): string[] {
    const player = state.players[holderPid]
    const cardId = player.burst
    if (cardId === null || burstCardIgnoresEffects(state, holderPid, cardId, effectOwnerPid)) return []
    vacateBurst(player)
    return [cardId]
}

// nameAsGrant includeZones（BS29-068 翡翠の老木 Lv2）／selfInZones（F32。BSC19-014-1）：ゾーンにあるスピリットカードに付いた
// 「カード名に『◯◯』が入っているものとして扱う」付与名の一覧。フィールド側は continuous.ts が読む。
// 系統フィルタは印刷の系統で判定する（ゾーンのカードにインスタンスは無い）
export function grantedZoneNames(state: GameState, pid: PlayerId, cardId: string, zone?: "hand" | "other" | "revealed" | "trash"): string[] {
    const card = getCard(cardId)
    const out: string[] = []
    if (card.type === "spirit") {
        // F32（BSC19-014-1）：このスピリット/スピリットカード自身の名前扱いは、ゾーンにあるときも効く
        for (const effect of card.effects) {
            // C13A-1（CB13-004(A)・Q14104）：カードの状態のときだけの名前扱い
            if (effect.kind === "cardStateNameAs") {
                noteCoverage(effect, "cardStateNameAs")
                if (!out.includes(effect.name)) out.push(effect.name)
                continue
            }
            if (effect.kind !== "nameAsGrant" || effect.target !== "self" || effect.selfInZones !== true) continue
            noteCoverage(effect, "nameAsGrant")
            if (!out.includes(effect.nameIncludes)) out.push(effect.nameIncludes)
        }
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "nameAsGrant" || effect.includeZones !== true) continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.familyFilter !== undefined) {
                    if (!cardHasFamily(state, pid, card, effect.familyFilter)) continue
                }
                if (!out.includes(effect.nameIncludes)) out.push(effect.nameIncludes)
            }
        }
    }
    if (zone === "trash") {
        for (const rec of state.timedEffects) {
            if (rec.target.kind !== "player" || rec.target.pid !== pid) continue
            for (const item of rec.content) {
                if (item.type !== "nameContainsAs" || !item.zones.includes("trash")) continue
                if (!cardHasFamily(state, pid, card, item.family)) continue
                if (!out.includes(item.nameContains)) out.push(item.nameContains)
            }
        }
    }
    return out
}

// handAsSpiritCard（BS29-051 アルティメット・ベヒモス／BS29-054 次代巨神ブライバー）：
// このカードをスピリットカードとして扱うか（ゾーンは問わない。手札にあることは呼び出し側で見る）。
// duringShorai＝【招雷】の召喚元として見るとき（054-2 は shoraiOnly なのでそれ以外では対象外）
export function isSpiritCard(cardId: string, duringShorai: boolean): boolean {
    const card = getCard(cardId)
    if (card.type === "spirit") return true
    if (card.type !== "ultimate") return false
    return card.effects.some((e) => {
        if (e.kind !== "handAsSpiritCard" || (e.shoraiOnly === true && !duringShorai)) return false
        noteCoverage(e, "handAsSpiritCard")
        return true
    })
}

// 手札にあるカードをスピリットカードとして扱うか（matchesPick・shoraiHandCandidates 用）
export function isSpiritCardInHand(state: GameState, pid: PlayerId, cardId: string, duringShorai: boolean): boolean {
    if (!state.players[pid].hand.includes(cardId)) return false
    return isSpiritCard(cardId, duringShorai)
}

// costOverride＝待機状態に入ったときのコスト（記録があるとき。if の cond.last）
// selfCardId＝発生源のカード（differentNameFromSelf の比較相手）
// state・pid＝ゾーンのカードに対する付与を読むときに渡す（F6① nameAsGrant・F6② handAsSpiritCard）。
// 渡さない呼び出しは従来どおりカード印刷だけで判定する
export function matchesPick(id: string, pick: CardPick | undefined, costOverride?: number | number[], selfCardId?: string, state?: GameState, pid?: PlayerId, selfInstance?: CardInstance | null, zone?: "hand" | "other" | "revealed" | "trash"): boolean {
    if (!pick) return true
    const card = getCard(id)
    const revAs = (zone === "revealed" || zone === "trash") && state !== undefined && pid !== undefined ? revealedAsEffect(card, pid, state.currentEffectSource, zone) : undefined
    if (pick.differentNameFromSelf === true && selfCardId !== undefined && card.name === getCard(selfCardId).name) return false
    if (pick.nameExcludes !== undefined && card.name === pick.nameExcludes) return false
    if (pick.name !== undefined) {
        const granted = state !== undefined && pid !== undefined ? grantedZoneNames(state, pid, id, zone) : []
        if (card.name !== pick.name && !granted.includes(pick.name)) return false
    }
    if (pick.cardType !== undefined) {
        const wanted = Array.isArray(pick.cardType) ? pick.cardType : [pick.cardType]
        if (!wanted.includes(card.type)) {
            // 手札のアルティメットカードをスピリットカードとして扱う（BS29-051/054）
            const asSpirit = wanted.includes("spirit") && state !== undefined && pid !== undefined && isSpiritCardInHand(state, pid, id, false)
            // N3（BS32-040/042・X05-1）：ゾーンにあるスピリットカードをマジックカードとしても扱う
            const asMagic = wanted.includes("magic") && isMagicCard(card, "hand", state, pid)
            // F46-4（BS46-087・090・RV009〜RV012）：自分の指定色の効果でデッキからオープンされたとき指定種別としても扱う
            const asRevealed = revAs !== undefined && wanted.includes(revAs.cardType)
            if (!asSpirit && !asMagic && !asRevealed) return false
        }
    }
    if (pick.nexusKind !== undefined && (card.type !== "nexus" || card.nexusKind !== pick.nexusKind)) return false
    if (pick.oracleFamily !== undefined && !(card.oracle?.targets ?? []).some((t) => ([] as string[]).concat(t.family ?? [], t.familyAll ?? []).includes(pick.oracleFamily!))) return false
    const baseFams = state !== undefined && pid !== undefined ? cardFamilies(state, pid, card) : card.family
    const fams = revAs !== undefined && !baseFams.includes(revAs.addFamily) ? [...baseFams, revAs.addFamily] : baseFams
    if (pick.family !== undefined) {
        const wanted = Array.isArray(pick.family) ? pick.family : [pick.family]
        if (!wanted.some((f) => fams.includes(f))) return false
    }
    if (pick.familyAll !== undefined && !pick.familyAll.every((f) => fams.includes(f))) return false
    if (pick.familyExclude !== undefined && ([] as string[]).concat(pick.familyExclude).some((f) => fams.includes(f))) return false
    const colors = cardColorsInZone(card, zone === "revealed" || zone === "trash" ? "other" : zone)
    if (pick.color !== undefined && !(Array.isArray(pick.color) ? pick.color : [pick.color]).some((c) => colors.includes(c))) return false
    if (pick.allColors !== undefined && !pick.allColors.every((c) => colors.includes(c))) return false
    if (pick.exactColors !== undefined) {
        const want = [...new Set(pick.exactColors)]
        if (colors.length !== want.length || !want.every((c) => colors.includes(c))) return false
    }
    if (pick.onlyColor !== undefined && !isOnlyColor(colors, pick.onlyColor)) return false
    // minColors は印刷色数で見る（P18-04・Q18109。shared/rules/cardPick.ts と同じ）
    if (pick.minColors !== undefined && !hasAtLeastColors(card.colors, pick.minColors)) return false
    // F19（BS35-071-3）：発生源（合体スピリットならブレイヴ込み）が現在持つシンボルの色のいずれかと同じ色
    if (pick.sameColorAsSelfSymbols === true) {
        if (!selfInstance) return false
        const symColors = new Set(instanceSymbolUnits(selfInstance).flat())
        if (symColors.size === 0 || !colors.some((c) => symColors.has(c))) return false
    }
    if (pick.anyOf !== undefined && !pick.anyOf.some((p) => matchesPick(id, p, costOverride, selfCardId, state, pid, selfInstance, zone))) return false
    if (pick.noBurst === true && card.effects.some((e) => e.kind === "burst")) return false
    if (pick.hasWhileCombined === true && !card.effects.some((e) => "whileCombined" in e && e.whileCombined !== undefined)) return false
    if (pick.symbolless === true && card.symbol.length !== 0) return false
    if (pick.imajinOnly === true && !isImajinBrave(id)) return false
    if (pick.sagaOnly === true && !isSagaBrave(id)) return false
    if (pick.doubleFaced === true && card.face !== "front" && card.face !== "back") return false
    if (pick.hasTrigger !== undefined && !hasTriggeredEffect(card, pick.hasTrigger)) return false
    // 【スピリットソウル】は印刷文言で持つ（「【スピリットソウル】を持つ」と書いただけのカードは含めない）
    if (pick.hasSpiritSoul === true && !card.effect.includes("【スピリットソウル：")) return false
    if (pick.keyword !== undefined && !hasKeyword(id, pick.keyword)) return false
    // keywordExclude はラベル（効果の見出しの keyword フィールド）で判定。手札のカード用で、kind:"keyword" 宣言も同じ形で拾う
    if (pick.keywordExclude !== undefined && (hasKeyword(id, pick.keywordExclude) || card.effects.some((e) => e.kind !== "openedBy" && e.kind !== "keywordRevealCostAs" && e.kind !== "keywordRevealCostMod" && (e as { keyword?: Keyword }).keyword === pick.keywordExclude))) return false
    if (pick.hasEx === true && card.symbolEx !== true) return false
    if (pick.nameIncludes !== undefined) {
        // ゾーンにあるスピリットカードに付いた「カード名に『◯◯』が入っているものとして扱う」
        // （BS29-068。フィールド側の付与名は cardNameContains が読むが、ゾーンのカードには
        // インスタンスが無いのでここで見る）
        const needles = Array.isArray(pick.nameIncludes) ? pick.nameIncludes : [pick.nameIncludes]
        const granted = state !== undefined && pid !== undefined ? grantedZoneNames(state, pid, id, zone) : []
        if (!needles.some((n) => card.name.includes(n) || granted.some((g) => g.includes(n)))) return false
    }
    if (pick.nameNotContains !== undefined) {
        const needles = Array.isArray(pick.nameNotContains) ? pick.nameNotContains : [pick.nameNotContains]
        const granted = state !== undefined && pid !== undefined ? grantedZoneNames(state, pid, id, zone) : []
        if (needles.some((n) => card.name.includes(n) || granted.some((g) => g.includes(n)))) return false
    }
    if (pick.team !== undefined && !([] as string[]).concat(pick.team).some((t) => cardHasTeam(card, t))) return false
    if (pick.typeTag !== undefined && !(card.typeTags ?? []).includes(pick.typeTag)) return false
    const costs = costOverride === undefined ? [card.cost] : Array.isArray(costOverride) ? costOverride : [costOverride]
    if (pick.cost !== undefined) {
        const wanted = pick.cost
        const hit = typeof wanted === "number"
            ? costs.includes(wanted)
            : costs.some((cost) => (wanted.min === undefined || cost >= wanted.min) && (wanted.max === undefined || cost <= wanted.max))
        if (!hit) return false
    }
    if (pick.maxCostCounter !== undefined) {
        if (state === undefined || pid === undefined) return false
        const maxCost = countEffectCounter(state, pid, opponentOf(pid), selfInstance ?? null, pick.maxCostCounter)
        if (!costs.some((cost) => cost <= maxCost)) return false
    }
    if (pick.costIn !== undefined && !costs.some((cost) => pick.costIn!.includes(cost))) return false
    if (pick.costNotIn !== undefined && costs.every((cost) => pick.costNotIn!.includes(cost))) return false
    if (pick.vanilla === true && !isVanillaCard(card)) return false
    if (pick.keisho === true && !card.effects.some((e) => e.kind === "exTrashReduction")) return false
    if (pick.hasBurst === true && !card.effects.some((e) => e.kind === "burst")) return false
    if (pick.hasSBurst === true && !card.effects.some((e) => e.kind === "burst" && e.sBurst === true)) return false
    if (pick.hasAccel !== undefined && cardHasAccel(card) !== pick.hasAccel) return false
    if (pick.burstEvent !== undefined && !card.effects.some((e) => e.kind === "burst" && e.event === pick.burstEvent)) return false
    return true
}

// dest の失敗（型不一致・維持コア不足・召喚禁止）時の行き先。orHand指定時のみ手札、それ以外はトラッシュ
function failDest(ctx: ActionCtx, orHand: boolean | undefined, cardId: string, fromDeck?: true, record?: KeywordResolvedRecord, addedSource: "thisEffect" | "other" = "thisEffect"): void {
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    // デッキから選んだカードが行き先に行けなければデッキに残る（トラッシュへは落とさない）
    if (fromDeck) {
        player.deck.push(cardId)
        log(state, `${sourceName}：${getCard(cardId).name}はデッキに残った。`)
        return
    }
    if (orHand && !handGainDenial(state, { pid: owner, from: "revealed", cause: "effect", srcColors: ctx.srcColors })) {
        player.hand.push(cardId)
        recordEffectHandGain(state, owner, 1)
        recordRevealedAddedToHand(state, addedSource)
        notifyHandGained(state, owner, 1)
        log(state, `${sourceName}：${getCard(cardId).name}を手札に加えた。`)
    } else {
        player.trashCards.push(cardId)
        record?.trashedCardIds.push(cardId)
        notifyCardsPutToTrashByEffect(state, owner, [{ cardId, from: "revealed" }])
    }
}

// 選ばれた1枚を dest へ送る。fromRevealed なら公開ゾーンからここで抜く（それ以外は呼び出し側が除いてある）
function applyPicked(ctx: ActionCtx, action: Extract<EffectAction, { type: "revealApplyOne" }>): void {
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    const cardId = action.cardId
    const card = getCard(cardId)
    // 【フレンド】【増食】の包みの記録（§4.2 F）。トラッシュに置いた札・召喚した個体をその時点で書く
    const record = action.keywordResolvedRecord
    // Lv の待ちの間は公開ゾーンに残す（どのゾーンにも無い状態を作らない）。待ちを立てる前に戻し、立たなければ抜き直す
    // （立てた後に戻すと、smoke の中断ガードが「中断後に盤面が変化した」と落とす）
    const zone = state.revealedCards
    // 同名のカードが公開ゾーンに複数あり得るので、有無ではなく「末尾に積む／末尾のものを抜く」で対にする
    const deck = action.fromDeck ? state.players[action.srcPid].deck : undefined
    let deckAt = -1
    let deckWasFaceUp = false
    const putBack = (): void => {
        if (deck) {
            const at = Math.max(deckAt, 0)
            deck.splice(at, 0, cardId)
            onDeckInsertAt(state.players[action.srcPid], at, 1, deckWasFaceUp)
        } else if (zone) {
            zone.cardIds.push(cardId)
            if (zone.taken?.at(-1)?.cardId === cardId) zone.taken.pop()
            if (zone.taken?.length === 0) delete zone.taken
        }
    }
    const takeOut = (): void => {
        if (deck) {
            deckAt = deck.indexOf(cardId)
            if (deckAt >= 0) {
                deckWasFaceUp = isDeckIndexFaceUp(state.players[action.srcPid], deckAt)
                deck.splice(deckAt, 1)
                onDeckRemoveAt(state.players[action.srcPid], deckAt, 1)
            }
            return
        }
        const at = zone ? zone.cardIds.lastIndexOf(cardId) : -1
        if (zone && at >= 0) {
            zone.cardIds.splice(at, 1)
            const d = action.dest === "summonOrPlace" ? (card.type === "nexus" ? "placeNexus" : "summon") : (action.dest ?? "hand")
            ;(zone.taken ??= []).push({ cardId, to: d === "hand" || d === "summon" || d === "cast" ? d : d === "placeNexus" ? "place" : "other" })
        }
    }
    const askCores = (cost: number, resume: typeof action, surcharge = false, lv1CostZero = false, maxPlaceCores?: number): boolean => {
        putBack()
        // ここで「召喚しない」を選ぶと続きへ来ないので、動かしたカードの記録から外しておき、置くコアが決まった再開で入れ直す
        const moved = lastMovedOf(state)
        const at = moved.lastIndexOf(cardId)
        if (at >= 0) recordMoved(state, moved.filter((_, i) => i !== at))
        if (askSummonCores(state, owner, card, cost, resume, surcharge, false, action.declinable === true, false, undefined, false, lv1CostZero, maxPlaceCores)) return true
        recordMoved(state, moved)
        takeOut()
        return false
    }
    if (action.fromRevealed || action.fromDeck || action.placeCores !== undefined) takeOut()
    if (action.placeCores !== undefined) recordMoved(state, [...lastMovedOf(state), cardId])
    // 「召喚/配置できる」：ネクサスは配置、それ以外は召喚
    const dest: RevealDest = action.dest === "summonOrPlace" ? (card.type === "nexus" ? "placeNexus" : "summon") : (action.dest ?? "hand")
    switch (dest) {
        case "hand":
            // 手札へ加えられないカードは残りの行き先（デッキの上など）へは行かず、破棄される（Q3589・Q4506）
            if (handGainDenial(state, { pid: owner, from: "revealed", cause: "effect", srcColors: ctx.srcColors })) {
                player.trashCards.push(cardId)
                record?.trashedCardIds.push(cardId)
                log(state, `${sourceName}：効果によって手札が増やせないため、${card.name}は手札に加えられず破棄された。`)
                notifyCardsPutToTrashByEffect(state, owner, [{ cardId, from: action.fromDeck ? "deck" : "revealed" }])
                return
            }
            player.hand.push(cardId)
            recordEffectHandGain(state, owner, 1)
            recordRevealedAddedToHand(state, action.addedByOtherEffect ? "other" : "thisEffect")
            notifyHandGained(state, owner, 1)
            log(state, `${player.name}は${sourceName}の効果で、${card.name}を手札に加えた。`)
            return
        case "trash":
            // 公開したカードは持ち主のトラッシュへ置く。公開ゾーンの破棄はデッキ破棄ではない（Q256・2026-11-29 ユーザー確認）
            state.players[action.srcPid].trashCards.push(cardId)
            record?.trashedCardIds.push(cardId)
            log(state, `${player.name}は${sourceName}の効果で、${card.name}を破棄した。`)
            notifyCardsPutToTrashByEffect(state, action.srcPid, [{ cardId, from: action.fromDeck ? "deck" : "revealed" }])
            // オープンした自分のバーストを効果文どおり「破棄する」形（BS14-053）だけ、手札に戻せる確認を出す
            if (action.openedBurstDiscard && action.srcPid === owner) tryBurstReturnOnSelfDiscard(state, owner, cardId)
            return
        case "deckBottom": {
            const toDeckIds = pushDeckBottomWithTegamotoOffer(state, action.srcPid, [cardId], owner, ctx.srcColors, "revealed")
            if (toDeckIds.length > 0) log(state, `${sourceName}：${card.name}をデッキの下に戻した。`)
            return
        }
        case "excluded":
            state.players[action.srcPid].excludedCards.push(cardId)
            log(state, `${sourceName}：${card.name}をゲームから除外した。`)
            return
        case "activateBurst":
            if (!activateBurstCard(state, owner, cardId, "revealed", action.ignoreBurstCondition === true)) {
                log(state, `${sourceName}：${card.name}は発動を禁じられているため発動できなかった。`)
                if (state.revealedCards) state.revealedCards.cardIds.push(cardId)
            }
            return
        case "tegamoto":
            player.tegamoto.push(cardId)
            log(state, `${player.name}は${sourceName}の効果で、${card.name}を手元に置いた。`)
            return
        case "tegamotoFaceDown":
            // 相手には中身を見せないので、ログにもカード名を出さない
            player.tegamotoFaceDown.push(cardId)
            log(state, `${player.name}は${sourceName}の効果で、1枚を裏向きで手元に置いた。`)
            return
        case "fieldMagic":
            placeDetachedMagicOnField(state, owner, cardId)
            return
        case "placeNexus": {
            if (card.type !== "nexus") {
                player.trashCards.push(cardId)
                record?.trashedCardIds.push(cardId)
                notifyCardsPutToTrashByEffect(state, owner, [{ cardId, from: action.fromDeck ? "deck" : "revealed" }])
                return
            }
            const resolved = resolveEffectPay(state, owner, card, action.pay ?? "free", { fromHand: false, origin: "deck", effectSummon: false, summonSuppression: undefined })
            const isPaid = resolved.paid
            if (placeDenial(cardId, isPaid) !== null) {
                log(state, `${sourceName}：${card.name}はコストを支払わなければ配置できないため配置できなかった。`)
                player.trashCards.push(cardId)
                record?.trashedCardIds.push(cardId)
                notifyCardsPutToTrashByEffect(state, owner, [{ cardId, from: action.fromDeck ? "deck" : "revealed" }])
                return
            }
            // placeCores が付いていれば、置くコアの選択待ちでコストは払い済み（summonCores.ts）
            const maintain = action.placeCores ?? summonMinCores(state, owner, card)
            const fullCost = resolved.cost
            let cost = action.placeCores !== undefined || action.costPaid ? 0 : fullCost
            if (action.pay && typeof action.pay === "object" && "fixedWithOpponentCores" in action.pay && !action.costPaid && action.placeCores === undefined) {
                const spec = action.pay.fixedWithOpponentCores
                const tollCheck = summonVoidToll(state, card, owner, undefined)
                const canPayOwn = voidTollPayable(state, owner, tollCheck) && summonPayPlan(state, owner, fullCost + maintain + tollCheck, false, false, undefined, maintain) !== null
                const outcome = resolveOpponentCorePay(state, owner, sourceName, card, spec, {
                    choice: action.opponentCorePayChoice,
                    chosenOption: ctx.chosenOption,
                    canPayOwn,
                    makeResume: () => ({ ...action, opponentCorePayChoice: "asked" as const }),
                    selfInstanceId: ctx.self ? ctx.self.instanceId : null,
                    sourceCardId: ctx.sourceCardId,
                    effectDefId: state.currentEffectSource?.effectDefId,
                })
                if (outcome.mode === "asked") return
                if (outcome.mode === "paid") {
                    cost = Math.max(0, cost - spec.cost)
                }
            }
            if (action.placeCores === undefined && askCores(cost, cost === 0 && isPaid ? { ...action, costPaid: true as const } : action)) return
            const toll = summonVoidToll(state, card, owner, undefined)
            const cannotPay = isPaid
                ? (action.placeCores !== undefined ? player.reserve < maintain + toll : !voidTollPayable(state, owner, toll) || summonPayPlan(state, owner, cost + maintain + toll, false, false, undefined, maintain) === null)
                : player.reserve < maintain + toll
            if (cannotPay) {
                log(state, `${sourceName}：リザーブが足りず${card.name}を配置できなかった。`)
                player.trashCards.push(cardId)
                record?.trashedCardIds.push(cardId)
                notifyCardsPutToTrashByEffect(state, owner, [{ cardId, from: action.fromDeck ? "deck" : "revealed" }])
                return
            }
            payVoidToll(state, owner, card, undefined)
            const autoPlan = isPaid && action.placeCores === undefined && ctx.paySources === undefined ? summonPayPlan(state, owner, cost + maintain, false, false, undefined, maintain) : undefined
            let placedFromField = 0
            let soulMaintain = action.placeSoulCore === true && maintain >= 1 && player.soulCore?.zone === "reserve"
            if (autoPlan) {
                ;({ placedFromField, soulMaintain } = payAutoPlan(state, owner, cost, maintain, autoPlan))
            } else {
                placedFromField = payCost(state, owner, cost, action.placeCores === undefined ? ctx.paySources : undefined, maintain)
            }
            player.reserve -= maintain - placedFromField - (soulMaintain ? 1 : 0)
            const inst = createInstance(cardId, state.turn, maintain)
            record?.arrivedInstanceIds.push(inst.instanceId)
            placeNexusOnField(player, inst)
            if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
            log(state, `${player.name}は${sourceName}の効果で、${card.name}を${isPaid ? `コスト${fullCost}を支払って` : "コストを支払わずに"}配置した。`)
            if (!deployWithSummonBatch(state, inst)) fireNexusDeployed(state, owner, inst, [])
            return
        }
        case "cast": {
            // C16B-11（CB16-059）：コストを支払って使用する形。タイミングは通常の使用と同じ（バトル中はフラッシュ）
            if (isEffectPayPaid(action.pay)) {
                if (!isMagicCard(card, "revealed", state, owner)) {
                    failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                    return
                }
                const hasMain = card.effects.some((e) => e.kind === "magic" && e.timing === "main")
                const timing: "main" | "flash" = state.battle ? "flash" : hasMain ? "main" : "flash"
                const denial = effectMagicUseDenial(state, owner, card, timing, undefined, false, true)
                if (denial) {
                    log(state, `${sourceName}：${card.name}を使用できなかった（${denial}）。`)
                    failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                    return
                }
                const cost = effectiveCost(state, owner, card, false, [], false, false, false, "deck")
                if (!canPayMagicCost(state, owner, cost)) {
                    log(state, `${sourceName}：${card.name}のコストを支払えないため使用しなかった。`)
                    failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                    return
                }
                beginMagicUse(state, owner, cardId)
                log(state, `${state.players[owner].name}はオープンした${card.name}を使用する。（コスト${cost}）`)
                payMagicCostThenResolve(state, owner, cardId, cost, { type: "useMagicCard", cardId, timing, paidCost: true, inUse: true }, { decline: { magicReturn: { cardId, to: "revealedFail", ...(action.orHand ? { orHand: true as const } : {}), ...(action.fromDeck ? { fromDeck: true as const } : {}) } } })
                return
            }
            if (action.flashTaxDeclined === true || !isMagicCard(card, "revealed", state, owner)) {
                failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                return
            }
            // 「使用」なので使用の制限を受ける。使えなければ「使用しない」として扱う（magic/effectUse.ts）
            const denial = effectMagicUseDenial(state, owner, card, "flash")
            if (denial) {
                log(state, `${sourceName}：${card.name}を使用できなかった（${denial}）。`)
                failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                return
            }
            const tax = chargeEffectFlashUse(state, owner, {
                paid: action.flashTaxPaid === true,
                again: { ...action, flashTaxPaid: true },
                selfInstanceId: ctx.self ? ctx.self.instanceId : null,
                sourceCardId: cardId,
                onDecline: { ...action, flashTaxDeclined: true },
            })
            if (tax === "asked") return
            if (tax === "cannot") {
                log(state, `${sourceName}：フラッシュ効果の代価を支払えず、${card.name}を使用できなかった。`)
                failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                return
            }
            const resume = { type: "useMagicCard" as const, cardId, timing: "flash" as const, paidCost: false }
            const paid = payMagicFreeUseSurcharge(state, owner, card, resume, { magicReturn: { cardId, to: "revealedFail", ...(action.orHand ? { orHand: true as const } : {}), ...(action.fromDeck ? { fromDeck: true as const } : {}) } })
            if (paid === "cannot") {
                log(state, `${sourceName}：余分のコストを支払えず、${card.name}を使用できなかった。`)
                failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                return
            }
            log(state, `${sourceName}：${card.name}のフラッシュ効果をコストを支払わずに使用した。`)
            if (paid === "paid") useMagicByEffect(state, owner, cardId, "flash", false)
            return
        }
        case "summon": {
            if (card.type !== "spirit" && card.type !== "brave" && card.type !== "ultimate") {
                failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                return
            }
            action = settleSummonExtraCostAnswer(action, ctx.chosenCardIndex)
            // 合体先選択の答え（#1476）：選択待ちからの再開なら運べる形に直して action に載せ直す
            // （後の置くコア・余分の選択待ちの再開でも失わない）
            if (action.braveChoice === "asked") {
                action = { ...action, braveChoice: resolveAskedBraveCombineChoice(state, owner, cardId, ctx.targetInstanceId) }
            }
            // 召喚条件を疲労で無視する発生源の選択の答え（SD36-005）も同じく運べる形に直す
            if (action.conditionExhaustChoice === "asked") {
                const resolved = resolveAskedSummonConditionExhaustChoice(state, owner, card, "revealed", ctx.targetInstanceId)
                const { conditionExhaustChoice: _asked, ...rest } = action
                action = resolved !== undefined ? { ...rest, conditionExhaustChoice: resolved } : rest
            }
            if (action.ultimateTollChoice?.askingIndex !== undefined) {
                const resolved = resolveAskedEffectUltimateSummonTollChoice(state, owner, card, action.ultimateTollChoice, ctx.targetInstanceId)
                const { ultimateTollChoice: _asked, ...rest } = action
                action = resolved !== undefined ? { ...rest, ultimateTollChoice: resolved } : rest
            }
            const isPaid = isEffectPayPaid(action.pay)
            const reducible = isEffectPayReducible(action.pay)
            const hostId = action.braveTargetInstanceId ?? braveChoiceHostId(action.braveChoice)
            const denial = summonDenial(state, { pid: owner, cardId, from: "revealed", cause: "effect", braveTargetInstanceId: hostId, ...(isPaid ? { paid: true as const } : {}), ...(action.ignoreSummonCondition ? { ignoreCondition: true as const } : {}) })
            if (denial) {
                log(state, `${sourceName}：${denial}：${card.name}を召喚できなかった。`)
                failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                return
            }
            // 合体先選択の共通ゲート（#1476）：対話あり・ブレイヴ・候補ありで合体先が
            // 決まっていなければ、維持コア・コストの判定より前に必ず聞く。
            // moveCards 経由は既に聞いて braveChoice:"spirit"／{hostId} を渡してくるので素通りする。
            // 選択待ちの間カードは元の置き場（公開ゾーン／デッキ）に戻す（askCores と同じ）
            if (hostId === undefined && action.braveChoice === undefined && action.placeCores === undefined) {
                const inZone = action.fromRevealed === true || action.fromDeck === true
                if (inZone) putBack()
                const asked = askBraveCombineChoice(state, owner, cardId, { ...action, braveChoice: "asked" }, ctx.self ? ctx.self.instanceId : null, { sourceName })
                if (asked) return
                if (inZone) takeOut()
            }
            // 召喚条件を疲労で無視できる発生源が2つ以上あるときはどれを疲労させるか選ばせる
            // （SD36-005。置くコア・余分の選択より前に聞く。選択待ちの間カードは元の置き場に戻す）
            if (action.ignoreSummonCondition !== true && action.conditionExhaustChoice === undefined && action.placeCores === undefined) {
                const inZone = action.fromRevealed === true || action.fromDeck === true
                if (inZone) putBack()
                const asked = askSummonConditionExhaustChoice(state, owner, card, "revealed", { ...action, conditionExhaustChoice: "asked" }, ctx.self ? ctx.self.instanceId : null)
                if (asked) return
                if (inZone) takeOut()
            }
            // globalConstraint "lifeToll"（gate:"summon"：SD40-001）：ライフのコアをボイドに置くか確認
            if (action.placeCores === undefined) {
                const inZone = action.fromRevealed === true || action.fromDeck === true
                if (inZone) putBack()
                const lifeRes = askEffectSummonLifeTollChoice(
                    state,
                    owner,
                    card,
                    "revealed",
                    (lifeTollChoice) => ({ ...action, lifeTollChoice }),
                    ctx.self ? ctx.self.instanceId : null,
                    action.lifeTollChoice,
                    ctx.chosenOption,
                )
                if (lifeRes === "suspended") return
                if (lifeRes === "decline") {
                    if (inZone) takeOut()
                    failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                    return
                }
                if (inZone) takeOut()
            }
            // N7（BS39-045）：効果によるアルティメット召喚の追加コスト（デッキ下に戻すアルティメット）が複数候補なら選ばせる
            if (action.placeCores === undefined) {
                const inZone = action.fromRevealed === true || action.fromDeck === true
                if (inZone) putBack()
                const asked = askEffectUltimateSummonTollChoice(
                    state,
                    owner,
                    card,
                    (ultimateTollChoice) => ({ ...action, ultimateTollChoice }),
                    ctx.self ? ctx.self.instanceId : null,
                    action.ultimateTollChoice,
                )
                if (asked) return
                if (inZone) takeOut()
            }
            const inZoneForCost = action.fromRevealed === true || action.fromDeck === true
            if (inZoneForCost) putBack()
            const extraCost = askSummonExtraCosts(state, owner, card, action, (answer) => ({ ...action, ...answer }), ctx.self ? ctx.self.instanceId : null)
            if (extraCost === "asked") return
            if (inZoneForCost) takeOut()
            action = { ...action, ...extraCost }
            // placeCores が付いていれば、置くコアの選択待ちでコストと余分は払い済み（summonCores.ts）
            const srcColors = ctx.srcColors ?? (ctx.self ? getCard(ctx.self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
            const suppCtx = suppressionContextFromEffect(owner, isPaid, card, action.summonedBy, state.currentEffectSource)
            // 直接合体でも置くコアを選べる（0個から。Q21005・#2358）
            const maintainSpec = action.maintainCoreFrom
            const maintain = maintainSpec !== undefined ? maintainSpec.count : (action.placeCores ?? (hostId !== undefined ? 0 : summonMinCores(state, owner, card)))
            const costAt = (n: number) => (isPaid ? resolveEffectPay(state, owner, card, action.pay!, { fromHand: false, origin: "deck", effectSummon: true, millDeckCount: n, effectSourceColors: srcColors, summonSuppression: suppCtx }).cost : 0)
            let millDeckCount = action.millDeckCount ?? 0
            if (reducible && action.placeCores === undefined && action.millDeckCount === undefined && ctx.paySources === undefined) {
                const millRes = askSummonMillCount({
                    state,
                    pid: owner,
                    card,
                    costAt,
                    resume: action,
                    from: "other",
                    declinable: action.declinable === true,
                    ...(hostId !== undefined ? { payableAt: (c: number) => normalReserveOf(player) >= summonVoidToll(state, card, owner, suppCtx) && summonPayPlan(state, owner, c + summonVoidToll(state, card, owner, suppCtx), false, false, undefined, 0) !== null } : {}),
                })
                if (millRes.status === "suspended") return
                if (millRes.status === "unpayable") {
                    log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
                    failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                    return
                }
                if (millRes.status === "done") millDeckCount = millRes.millDeckCount
            }
            const fullCost = costAt(millDeckCount)
            const cost = action.placeCores !== undefined ? 0 : fullCost
            if (action.surchargePrepaid) state.summonSurchargePaid = owner
            const owed = isPaid ? fullCost : surchargeOwed(state, owner, card, true, true, srcColors, suppCtx)
            const surchargeOnly = !isPaid && owed > 0
            const toll = summonVoidToll(state, card, owner, suppCtx)
            let resumeAction = millDeckCount > 0 || action.millDeckCount !== undefined ? { ...action, millDeckCount } : action
            let maintainCoreFieldSourceId = action.maintainCoreFieldSourceId
            let maintainCoreSoul = action.maintainCoreSoul === true
            if (maintainSpec !== undefined && action.placeCores === undefined && action.maintainCoreTaken !== true) {
                const candIds = maintainCoreSourceCandidates(state, owner, card, cost, toll, maintainSpec)
                if (candIds.length === 0) {
                    log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
                    failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                    return
                }
                const pickedSource = action.maintainCoreAsking === true && ctx.targetInstanceId !== undefined && candIds.includes(ctx.targetInstanceId) ? ctx.targetInstanceId : undefined
                if (pickedSource === undefined && state.interactiveTargets && candIds.length >= 2) {
                    const inZone = action.fromRevealed === true || action.fromDeck === true
                    if (inZone) putBack()
                    const asked = askMaintainCoreSource(state, owner, card, candIds, maintainSpec, { ...resumeAction, maintainCoreAsking: true }, ctx.self ? ctx.self.instanceId : null)
                    if (asked) return
                    if (inZone) takeOut()
                }
                const sourceId = pickedSource ?? pickDefaultMaintainCoreSource(state, owner, candIds, maintainSpec)
                if (sourceId === undefined) {
                    log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
                    failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                    return
                }
                const taken = takeMaintainCoreToReserve(state, owner, sourceId, maintain)
                maintainCoreFieldSourceId = taken.fieldSourceId
                maintainCoreSoul = taken.tookSoulCore
                const { maintainCoreAsking: _asking, ...restResume } = resumeAction
                resumeAction = {
                    ...restResume,
                    maintainCoreTaken: true,
                    ...(taken.fieldSourceId !== undefined ? { maintainCoreFieldSourceId: taken.fieldSourceId } : {}),
                    ...(taken.tookSoulCore ? { maintainCoreSoul: true } : {}),
                }
            }
            if (action.placeCores === undefined && (maintainSpec === undefined || owed > 0 || toll > 0) && askCores(owed, surchargeOnly ? { ...resumeAction, surchargePrepaid: true } : resumeAction, surchargeOnly, hostId !== undefined, maintainSpec?.count)) return
            // 支払いは手札・トラッシュからの召喚と同じ（リザーブとフィールドのコア。summonPayPlan。ユーザー決定 2026-11-20）。
            // placeCores 付きはコストを置くコアの待ちで払い済みなので、置くコアだけを見る
            const cannotPay = isPaid ? (action.placeCores !== undefined ? player.reserve < maintain + toll : !voidTollPayable(state, owner, toll) || summonPayPlan(state, owner, cost + maintain + toll, false, false, undefined, maintain) === null) : !canPayFreeSummonSurcharge(state, owner, card, maintain, true, false, undefined, srcColors, suppCtx)
            if (cannotPay) {
                log(state, `${sourceName}：コアが足りず${card.name}を召喚できなかった。`)
                failDest(ctx, action.orHand, cardId, action.fromDeck, action.keywordResolvedRecord, action.addedByOtherEffect ? "other" : "thisEffect")
                return
            }
            if (!isPaid && action.placeCores === undefined && askSurchargePay(state, owner, card, true, maintain, { ...action, surchargePrepaid: true }, { declinable: action.declinable === true, effectSourceColors: srcColors, summonSuppression: suppCtx })) return
            if (isPaid) payVoidToll(state, owner, card, suppCtx)
            const autoPlan = isPaid && action.placeCores === undefined && ctx.paySources === undefined ? summonPayPlan(state, owner, cost + maintain, false, false, undefined, maintain) : undefined
            let placedFromField = 0
            // 置くコアにリザーブの[ソウルコア]を選んだ分は、通常コアの支払いから外す（#1428）
            let soulMaintain = action.placeSoulCore === true && maintain >= 1 && player.soulCore?.zone === "reserve"
            let soulTrashed = false
            if (!isPaid) {
                const paid = payFreeSummonSurchargeKeeping(state, owner, card, true, maintain - (soulMaintain ? 1 : 0), false, undefined, srcColors, suppCtx)
                placedFromField = paid?.placedFromField ?? 0
                soulMaintain = soulMaintain || (paid?.soulMaintain ?? false)
            } else if (autoPlan) {
                ;({ placedFromField, soulMaintain, soulTrashed } = payAutoPlan(state, owner, cost, maintain, autoPlan))
            } else {
                ;({ placedFromField, soulTrashed } = payCostWithSoul(state, owner, cost, action.placeCores === undefined ? ctx.paySources : undefined, maintain))
            }
            if (!soulMaintain && maintain - placedFromField >= 1 && soulCoreInReserve(player) && (maintainCoreSoul || reserveSoulCoreMustBePlaced(player, maintain - placedFromField))) {
                soulMaintain = true
            }
            const paidWithSoulCore = isPaid && (action.paidWithSoulCore === true || ctx.paySources?.some((s) => s.includeSoulCore === true) === true || soulTrashed) ? (true as const) : undefined
            player.reserve -= maintain - placedFromField - (soulMaintain ? 1 : 0)
            settleMaintainCoreSourceDeplete(state, owner, maintainCoreFieldSourceId)
            if (!paySummonLifeToll(state, owner, cardId, { from: "revealed", cause: "effect" })) return
            if (action.ignoreSummonCondition !== true) paySummonConditionIgnoreByExhaust(state, owner, card, "revealed", summonConditionExhaustChosenId(action.conditionExhaustChoice))()
            payEffectUltimateSummonToll(state, owner, card, action.ultimateTollChoice)()
            paySummonExtraCosts(state, owner, card, extraCost)
            const inst = createSummoned(state, owner, cardId, maintain, action.summonedFrom ?? "deck", action.summonedBy, action.exhausted, owner)
            recordTargets(state, [inst.instanceId])
            record?.summonedInstanceIds.push(inst.instanceId)
            record?.arrivedInstanceIds.push(inst.instanceId)
            if (soulMaintain) placeSoulCoreOnSummoned(player, inst)
            // skipOnSummon（F16）：自身の『召喚時』だけ止める（noOnSummon を fireSummonSequence が読む。
            // 他のカードの「召喚されたとき」は通常どおり。noSummonEffects は全部止める別物）
            if (action.skipOnSummon) inst.noOnSummon = true
            if (action.skipOracle) inst.noOracle = true
            if (action.returnToDeckBottomAtEndStep) inst.returnToDeckBottomAtEndStep = true
            if (action.destroyAtBattleEnd) inst.destroyAtBattleEnd = true
            const braveHost = hostId === undefined ? undefined : allBraveHosts(player).find((sp) => sp.instanceId === hostId)
            if (braveHost !== undefined) attachBrave(state, owner, braveHost, inst, { summoned: true })
            else placeSummonedOnField(state, owner, inst)
            // 【フレンド】【増食】の召喚が実際に起きたことを包みへ報告する（§4.2 D の
            // notSummoned 判定。召喚時効果で場を離れても「召喚された」まま）
            if (action.summonedBy === "friend" || action.summonedBy === "zoushoku") {
                noteKeywordSummoned(state, owner, action.summonedBy, ctx.self?.instanceId)
            }
            log(state, `${player.name}は${sourceName}の効果で、${braveHost !== undefined ? `${getCard(braveHost.cardId).name}に合体させて` : ""}${card.name}を${isPaid ? `コスト${fullCost}を支払って` : "コストを支払わずに"}召喚した。`)
            if (isPaid) state.summoningPaid = true
            if (fullCost === 0) state.summoningPaidZero = true // 実際に払った召喚コスト0（S10・Q8093）
            if (action.tensho === undefined) {
                if (!state.winner) resolveTensho(state, owner, inst)
                if (state.pendingChoice) {
                    pushResumeFrames(state, [
                        {
                            kind: "action",
                            selfInstanceId: inst.instanceId,
                            actorPid: owner,
                            action: { type: "revealFinishSummon", ...(action.noSummonEffects ? { noSummonEffects: true as const } : {}), ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}), ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}), ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}), ...(soulTrashed ? { soulCoreTrashed: true as const } : {}) },
                        },
                    ])
                    return
                }
                if (action.noSummonEffects) {
                    // 召喚自体は起きているので「ターンの最初の召喚」の数だけ進める（BS31-091-1）
                    countSummonThisTurn(state, owner, inst)
                    log(state, `${sourceName}：『召喚時』効果は発揮されない。`)
                    fireOracleOnSummon(state, owner, inst)
                    return
                }
                if (!state.winner) fireSummonSequence(state, owner, inst, false, paidWithSoulCore, undefined, soulTrashed, undefined, action.asPaidOriginalCost)
                return
            }
            if (action.noSummonEffects) {
                countSummonThisTurn(state, owner, inst)
                log(state, `${sourceName}：『召喚時』効果は発揮されない。`)
                fireOracleOnSummon(state, owner, inst)
                return
            }
            // asIfDone：【転召】を発揮したものとして扱うため resolveTensho は呼ばない。
            // 召喚時効果は fireSummonTrigger のみ（fieldEvent ownSpiritSummoned は起こさない。旧revealAndSummonKeywordの挙動を踏襲）
            if (action.tensho === "asIfDone") {
                countSummonThisTurn(state, owner, inst)
                fireOracleOnSummon(state, owner, inst)
                if (!state.winner) fireSummonTrigger(state, owner, inst, false, undefined, false, paidWithSoulCore, action.asPaidOriginalCost)
                return
            }
            // none：転召させない。効果は通常どおり
            if (!state.winner) fireSummonSequence(state, owner, inst, false, paidWithSoulCore, undefined, soulTrashed, undefined, action.asPaidOriginalCost)
            return
        }
    }
}

const revealApplyOneHandler: ActionHandler<"revealApplyOne"> = (ctx, action) => {
    applyPicked(ctx, action)
}

const revealFinishSummonHandler: ActionHandler<"revealFinishSummon"> = (ctx, action) => {
    const { state, owner, self } = ctx
    if (!self || state.winner) return
    if (action.noSummonEffects) {
        countSummonThisTurn(state, owner, self)
        fireOracleOnSummon(state, owner, self)
        return
    }
    fireSummonSequence(state, owner, self, false, action.paidWithSoulCore, undefined, action.soulCoreTrashed, undefined, action.asPaidOriginalCost)
}

// オープン中のカードから count 枚を使用者が1枚ずつ選んでデッキの上に戻す。残りは公開中のまま
function returnChosenToDeckTop(ctx: ActionCtx, action: Extract<EffectAction, { type: "revealRest" }>, count: number): void {
    const { state, owner, self, sourceName } = ctx
    const zone = state.revealedCards!
    const player = state.players[action.destPid]
    // 相手の効果を受けないカードはデッキへ戻せない（残りを戻す手順がトラッシュに置く。Q7373）
    const candidates = zone.cardIds.map((_, i) => i).filter((i) => !cardSelfImmuneInZone(state, action.destPid, zone.cardIds[i]!, "revealed", owner))
    const index = ctx.chosenCardIndex ?? (state.interactiveTargets && candidates.length > 1 ? undefined : candidates[0])
    if (index === undefined && candidates.length === 0) return
    if (index === undefined) {
        suspend(state, {
            pid: owner,
            kind: "card",
            prompt: `${sourceName}：${player.name}のデッキの上に戻すカードを選んでください`,
            candidates: [],
            cardZone: "reveal",
            cardOwner: owner,
            cardIndices: candidates,
            optional: false,
            action,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    const [id] = zone.cardIds.splice(index, 1)
    if (id === undefined) return
    if (openedReturnsToTrash(state, owner, action.destPid, self)) {
        player.trashCards.push(id)
        log(state, `${sourceName}：オープンされた${getCard(id).name}はデッキに戻らず、トラッシュに置かれた。`)
        notifyCardsPutToTrashByEffect(state, action.destPid, [{ cardId: id, from: "revealed" }])
    } else {
        player.deck.unshift(id)
        onDeckInsertAt(player, 0, 1)
        log(state, `${player.name}は${getCard(id).name}をデッキの上に戻した。`)
    }
    if (count > 1) ctx.resolve({ ...action, count: count - 1 })
}

const revealRestHandler: ActionHandler<"revealRest"> = (ctx, action) => {
    const { state, owner, sourceName, self, chosenOption, chosenOrder } = ctx
    // 残りをデッキやトラッシュへ動かす直前に、オープン時点で有効だった追加回収（F5054-8）を解決する
    if (action.pool === undefined && runOpenedExtraToHand(state, action, ctx)) return
    const destPlayer = state.players[action.destPid]
    let rest = action.rest ?? "deckBottom"
    if (action.count !== undefined && (state.revealedCards?.cardIds.length ?? 0) > action.count) {
        returnChosenToDeckTop(ctx, action, action.count)
        return
    }
    // オープンされてデッキに戻るはずのカードを、すべてトラッシュへ置く（BS51-X06 Lv2。Q8152）。全部トラッシュに行くので上下も順番も聞かない
    if (action.pool === undefined && (rest === "deckTop" || rest === "deckBottom" || rest === "deckTopOrBottom") && openedReturnsToTrash(state, owner, action.destPid, self)) {
        const ids = [...(state.revealedCards?.cardIds ?? [])]
        delete state.revealedCards
        if (ids.length > 0) {
            destPlayer.trashCards.push(...ids)
            log(state, `${sourceName}：オープンされた${ids.map((id) => getCard(id).name).join("・")}はデッキに戻らず、トラッシュに置かれた。`)
            notifyCardsPutToTrashByEffect(state, action.destPid, ids.map((cardId) => ({ cardId, from: "revealed" as const })))
        }
        return
    }
    // 「デッキの上か下に戻す」：上下は残り全体でまとめて1回選ぶ。非対話（自動解決）は下
    if (rest === "deckTopOrBottom") {
        if ((state.revealedCards?.cardIds.length ?? 0) === 0) {
            delete state.revealedCards
            return
        }
        if (chosenOption === undefined && state.interactiveTargets) {
            requestChoice(state, owner, `${sourceName}：残りをデッキの上と下のどちらに戻しますか`, [], false, action, self, "option", ["デッキの上", "デッキの下"])
            return
        }
        rest = chosenOption === "デッキの上" ? "deckTop" : "deckBottom"
    }
    if (rest === "trash" || rest === "hand" || rest === "excluded") {
        const zone = state.revealedCards
        const rawIds = zone ? zone.cardIds : []
        const immuneIds = rest !== "trash" ? rawIds.filter((id) => cardSelfImmuneInZone(state, action.destPid, id, "revealed", owner)) : []
        const ids = immuneIds.length > 0 ? rawIds.filter((id) => !cardSelfImmuneInZone(state, action.destPid, id, "revealed", owner)) : rawIds
        if (immuneIds.length > 0) {
            if (zone) zone.cardIds = [...ids]
            destPlayer.trashCards.push(...immuneIds)
            log(state, `${immuneIds.map((id) => getCard(id).name).join("・")}は相手の効果を受けないためトラッシュに置かれた。`)
            notifyCardsPutToTrashByEffect(state, action.destPid, immuneIds.map((cardId) => ({ cardId, from: "revealed" as const })))
        }
        if (ids.length > 0) {
            if (rest === "excluded") {
                destPlayer.excludedCards.push(...ids)
                log(state, `${destPlayer.name}は残り${ids.length}枚をゲームから除外した。`)
            } else if (rest === "trash") {
                destPlayer.trashCards.push(...ids)
                action.keywordResolvedRecord?.trashedCardIds.push(...ids)
                log(state, `${destPlayer.name}は残り${ids.length}枚をトラッシュに置いた。`)
                notifyCardsPutToTrashByEffect(state, action.destPid, ids.map((cardId) => ({ cardId, from: "revealed" as const })))
                // オープンした自分のバーストを効果文どおり「破棄する」形（BS14-053）だけ、手札に戻せる確認を出す
                if (action.openedBurstDiscard && action.destPid === owner) for (const id of ids) tryBurstReturnOnSelfDiscard(state, owner, id)
            } else if (handGainDenial(state, { pid: action.destPid, from: "revealed", cause: "effect", srcColors: ctx.srcColors, srcType: ctx.srcType })) {
                destPlayer.trashCards.push(...ids)
                action.keywordResolvedRecord?.trashedCardIds.push(...ids)
                log(state, `${sourceName}：効果によって手札が増やせないため、残り${ids.length}枚はトラッシュに置かれた。`)
                notifyCardsPutToTrashByEffect(state, action.destPid, ids.map((cardId) => ({ cardId, from: "revealed" as const })))
            } else {
                const capRem = handGainCapRemaining(state, { pid: action.destPid, from: "revealed", cause: "effect", srcType: ctx.srcType })
                if (ctx.chosenCardIndex !== undefined && zone !== undefined) {
                    const picked = zone.cardIds[ctx.chosenCardIndex]
                    if (picked !== undefined) {
                        zone.cardIds.splice(ctx.chosenCardIndex, 1)
                        destPlayer.hand.push(picked)
                        recordRevealedAddedToHand(state, action.addedByOtherEffect ? "other" : "thisEffect")
                        recordEffectHandGain(state, action.destPid, 1)
                        notifyHandGained(state, action.destPid, 1)
                        log(state, `${destPlayer.name}は${getCard(picked).name}を手札に加えた。`)
                    }
                    const nextCap = handGainCapRemaining(state, { pid: action.destPid, from: "revealed", cause: "effect", srcType: ctx.srcType })
                    const remIds = zone.cardIds
                    if (remIds.length > 0 && nextCap !== undefined && nextCap > 0 && remIds.length > nextCap && state.interactiveTargets) {
                        suspend(state, {
                            pid: action.destPid,
                            kind: "card",
                            prompt: `${sourceName}：手札に加えるカードを選んでください（あと${nextCap}枚）`,
                            candidates: [],
                            cardZone: "reveal",
                            cardIndices: remIds.map((_, idx) => idx),
                            optional: false,
                            action,
                            selfInstanceId: self ? self.instanceId : null,
                        })
                        return
                    }
                    if (remIds.length > 0) {
                        if (nextCap !== undefined && nextCap <= 0) {
                            destPlayer.trashCards.push(...remIds)
                            action.keywordResolvedRecord?.trashedCardIds.push(...remIds)
                            log(state, `${sourceName}：効果によって手札が増やせないため、残り${remIds.length}枚はトラッシュに置かれた。`)
                            notifyCardsPutToTrashByEffect(state, action.destPid, remIds.map((cardId) => ({ cardId, from: "revealed" as const })))
                        } else {
                            destPlayer.hand.push(...remIds)
                            recordRevealedAddedToHand(state, action.addedByOtherEffect ? "other" : "thisEffect")
                            recordEffectHandGain(state, action.destPid, remIds.length)
                            notifyHandGained(state, action.destPid, remIds.length)
                            log(state, `${destPlayer.name}は残り${remIds.length}枚を手札に加えた。`)
                        }
                    }
                } else if (capRem !== undefined && ids.length > capRem) {
                    if (state.interactiveTargets && zone !== undefined) {
                        suspend(state, {
                            pid: action.destPid,
                            kind: "card",
                            prompt: `${sourceName}：手札に加えるカードを選んでください（上限${capRem}枚）`,
                            candidates: [],
                            cardZone: "reveal",
                            cardIndices: ids.map((_, idx) => idx),
                            optional: false,
                            action,
                            selfInstanceId: self ? self.instanceId : null,
                        })
                        return
                    }
                    const taken = ids.slice(0, capRem)
                    const leftover = ids.slice(capRem)
                    if (taken.length > 0) {
                        destPlayer.hand.push(...taken)
                        recordRevealedAddedToHand(state, action.addedByOtherEffect ? "other" : "thisEffect")
                        recordEffectHandGain(state, action.destPid, taken.length)
                        notifyHandGained(state, action.destPid, taken.length)
                        log(state, `${destPlayer.name}は${taken.length}枚を手札に加えた。`)
                    }
                    if (leftover.length > 0) {
                        destPlayer.trashCards.push(...leftover)
                        action.keywordResolvedRecord?.trashedCardIds.push(...leftover)
                        log(state, `${sourceName}：効果によって手札が増やせないため、残り${leftover.length}枚はトラッシュに置かれた。`)
                        notifyCardsPutToTrashByEffect(state, action.destPid, leftover.map((cardId) => ({ cardId, from: "revealed" as const })))
                    }
                } else {
                    destPlayer.hand.push(...ids)
                    if (ids.length > 0) recordRevealedAddedToHand(state, action.addedByOtherEffect ? "other" : "thisEffect")
                    recordEffectHandGain(state, action.destPid, ids.length)
                    notifyHandGained(state, action.destPid, ids.length)
                    log(state, `${destPlayer.name}は残り${ids.length}枚を手札に加えた。`)
                }
            }
        }
        const fromHand = zone?.fromHand === true
        if (zone) delete state.revealedCards
        // オープン後の破棄で反応する効果（alsoFromRevealed:true）だけを候補にする（BS46-091/092/094/095。Q25600・Q256）
        if (rest === "trash" && !fromHand && action.openedBurstDiscard !== true && ids.length > 0) {
            offerMilledSourceToHand(state, action.destPid, ids, deckOpenSourceFromCtx(ctx), false, "revealed")
        }
        return
    }
    // deckTop／deckBottom：戻す順番を1回で選ばせる（使用者(ctx.owner)が選ぶ。公開したのが相手のデッキでも同じ。#1784。
    // orderBy:"deckOwner" のときだけデッキの持ち主が選ぶ。「オープンしたカードは相手がデッキの下に戻す」BSC31-028・029）
    const toTop = rest === "deckTop"
    const placed = action.placed ?? 0
    const rawPool = action.pool ? [...action.pool] : [...(state.revealedCards?.cardIds ?? [])]
    // 相手の効果を受けないオープン中カード（BS45-051・Q7373）はデッキへ戻さずトラッシュに置く
    const immuneDeck = action.pool === undefined ? rawPool.filter((id) => cardSelfImmuneInZone(state, action.destPid, id, "revealed", owner)) : []
    const pool = immuneDeck.length > 0 ? rawPool.filter((id) => !cardSelfImmuneInZone(state, action.destPid, id, "revealed", owner)) : rawPool
    if (immuneDeck.length > 0) {
        destPlayer.trashCards.push(...immuneDeck)
        log(state, `${immuneDeck.map((id) => getCard(id).name).join("・")}は相手の効果を受けないためトラッシュに置かれた。`)
        notifyCardsPutToTrashByEffect(state, action.destPid, immuneDeck.map((cardId) => ({ cardId, from: "revealed" as const })))
    }
    // 選択待ちの間は表示のために公開中へ戻しているので、再開時も必ず消す（残すとエンジンの後始末が同じカードをもう一度戻す）
    const { taken, noMatch } = state.revealedCards ?? {}
    delete state.revealedCards
    if (chosenOrder !== undefined) {
        const ids = chosenOrder.map((k) => pool[Number(k)]).filter((id): id is string => id !== undefined)
        if (toTop) {
            destPlayer.deck.splice(placed, 0, ...ids)
            onDeckInsertAt(destPlayer, placed, ids.length)
            for (const id of ids) log(state, `${destPlayer.name}は${getCard(id).name}をデッキの上に戻した。`)
        } else {
            const toDeckIds = pushDeckBottomWithTegamotoOffer(state, action.destPid, ids, owner, ctx.srcColors, "revealed")
            for (const id of toDeckIds) log(state, `${destPlayer.name}は${getCard(id).name}をデッキの下に戻した。`)
        }
        return
    }
    if (pool.length === 0) return
    if (state.interactiveTargets && pool.length >= 2) {
        state.revealedCards = { pid: action.destPid, cardIds: pool, ...(taken ? { taken } : {}) }
        const chooser = action.orderBy === "deckOwner" ? action.destPid : owner
        suspend(state, {
            pid: chooser,
            kind: "card",
            prompt: `${sourceName}：${noMatch && !taken ? "該当なし。" : ""}${destPlayer.name}のデッキの${toTop ? "上" : "下"}に戻す順番（${pool.length}枚。先に選んだカードが${toTop ? "上" : "下寄り"}）`,
            candidates: [],
            cardZone: "reveal",
            cardOwner: chooser,
            cardIndices: pool.map((_, i) => i),
            orderPick: { keys: pool.map((_, i) => String(i)), cardIds: [...pool] },
            optional: false,
            action: { type: "revealRest", destPid: action.destPid, rest, ...(action.orderBy !== undefined ? { orderBy: action.orderBy } : {}), pool, placed, ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}) },
            selfInstanceId: self ? self.instanceId : null,
            // 順番を選ぶのが持ち主で、効果の解決は使用者のまま（再開時の ctx.owner を使用者に戻す）
            ...(chooser !== owner ? { actorPid: owner } : {}),
        })
        return
    }
    if (toTop) {
        destPlayer.deck.splice(placed, 0, ...pool)
        onDeckInsertAt(destPlayer, placed, pool.length)
    } else pushDeckBottomWithTegamotoOffer(state, action.destPid, pool, owner, ctx.srcColors, "revealed")
}

// オープンするだけ（選ぶ・残りを送るのは moveCards from:"revealed"）
const revealOpenHandler: ActionHandler<"revealOpen"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType } = ctx
    const from = action.from ?? "ownDeck"
    const fromBottom = from === "ownDeckBottom"
    const srcPid: PlayerId = from === "opponentDeck" ? opp : owner
    const srcPlayer = state.players[srcPid]
    // FW1-15（BS48-X01【創聖】Q7742）：条件に合うカードが出るたびに繰り返すか選ぶ（合計 repeatMax 回まで）
    if (action.repeatAsking === true) {
        if (ctx.chosenOption === "オープンを終える" || srcPlayer.deck.length === 0) return
        if (ctx.chosenOption === undefined && state.interactiveTargets) {
            const done = action.repeatDone ?? 1
            const maxRepeat = action.untilMatch?.repeatMax ?? done
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：続けてオープンしますか？（${done}/${maxRepeat}回目完了）`,
                candidates: [],
                options: ["続けてオープンする", "オープンを終える"],
                optional: false,
                action,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        const { repeatAsking: _ra, ...nextAction } = action
        action = nextAction
    }
    const countPer = action.countPer
    const baseCount = action.countFromSelfLevel && self
        ? currentLevel(self).level
        : countPer
          ? "ownColorTotal" in countPer
              ? [...state.players[owner].field.spirits, ...referencedNexuses(state.players[owner])].filter((s) => instHasColor(s, countPer.ownColorTotal)).length
              : "keishoExcluded" in countPer
                ? state.keishoExcludedCardIds?.length ?? 0
                : "ownSymbols" in countPer
                ? countSymbols(state.players[owner], [countPer.ownSymbols])
                : countNexusesWeighted(state, owner, undefined, srcType)
          : action.countCounter !== undefined
            ? countedAmount(state, owner, ctx.opp, self, action.count ?? 1, action.countCounter, srcType)
            : action.keyword ? keywordRevealCount(state, owner, action.keyword, action.count ?? 0) : (action.count ?? 0)
    // countPlus：「支払うことで、〜の数だけ+1枚する」の加算（BS50-X06。G50-38）。count に足す枚数を、加算の数え方で数える
    const count = action.countPlus !== undefined ? baseCount + countedAmount(state, owner, ctx.opp, self, 1, action.countPlus, srcType) : baseCount
    // upTo（F27）：0〜上限の枚数を持ち主が選ぶ。対話では枚数を聞き、選んだ枚数で入り直す（chosenOption で運ぶ）。
    // 非対話は上限まで開く（moveCards の upTo と同じ自動選択）
    if (action.upTo && from !== "burst" && ctx.chosenOption === undefined && state.interactiveTargets) {
        const max = Math.min(count, srcPlayer.deck.length)
        if (max >= 1) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：デッキの${fromBottom ? "下" : "上"}から何枚オープンしますか（0〜${max}枚）`,
                candidates: [],
                options: Array.from({ length: max + 1 }, (_, i) => `${i}枚`),
                optional: false,
                action,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
    }
    const openCount =
        action.untilMatch !== undefined && from !== "burst"
            ? (() => {
                  const limit = action.untilMatch.max === "none" ? Infinity : action.untilMatch.max
                  let matched = 0
                  let n = 0
                  const order = fromBottom ? [...srcPlayer.deck].reverse() : srcPlayer.deck
                  for (const id of order) {
                      if (n >= limit) break
                      n++
                      if (matchesPick(id, action.untilMatch.pick, undefined, ctx.sourceCardId, state, srcPid, self, "revealed")) {
                          matched++
                          if (matched >= action.untilMatch.count) break
                      }
                  }
                  return n
              })()
            : action.upTo && ctx.chosenOption !== undefined
              ? Math.min(parseInt(ctx.chosenOption, 10) || 0, count)
              : count
    const revealed =
        from === "burst"
            ? takeOwnBurst(state, srcPid, owner)
            : fromBottom
              ? (() => {
                    const actual = Math.min(openCount, srcPlayer.deck.length)
                    return actual > 0 ? srcPlayer.deck.splice(srcPlayer.deck.length - actual, actual).reverse() : []
                })()
              : srcPlayer.deck.splice(0, openCount)
    // 【フレンド】【増食】の包みの記録（§4.2 F）。開いた札はその時点で書く
    action.keywordResolvedRecord?.openedCardIds.push(...revealed)
    if (from !== "burst" && revealed.length > 0) {
        if (fromBottom) onDeckRemoveAt(srcPlayer, srcPlayer.deck.length, revealed.length)
        else onDeckRemoveTop(srcPlayer, revealed.length)
    }
    const isRepeatAppend = (action.repeatDone ?? 0) > 0 && state.revealedCards !== undefined && state.revealedCards.pid === srcPid
    if (!isRepeatAppend) recordRevealedAddedToHand(state, "reset")
    if (revealed.length === 0) {
        if (!isRepeatAppend) recordMoved(state, [])
        log(state, from === "burst" ? `${sourceName}：バーストをセットしていなかった。` : action.upTo && openCount === 0 ? `${sourceName}：オープンしなかった。` : `${sourceName}：デッキにカードがないため公開できなかった。`)
        return
    }
    log(state, `${srcPlayer.name}は${from === "burst" ? "バースト" : `${fromBottom ? "デッキ下" : "デッキ上"}${revealed.length}枚`}（${revealed.map((id) => getCard(id).name).join("、")}）を公開した。`)
    if (isRepeatAppend && state.revealedCards) {
        state.revealedCards.cardIds.push(...revealed)
        recordMoved(state, [...state.revealedCards.cardIds])
    } else {
        recordMoved(state, [...revealed])
        const extraToHand = collectOpenedExtraToHand(ctx, from, srcPid)
        state.revealedCards = {
            pid: srcPid,
            cardIds: revealed,
            ...(action.keyword !== undefined ? { openedKeyword: action.keyword } : {}),
            ...(ctx.fromGrandwalkerSkill !== undefined && from !== "burst" ? { openedByGrandwalkerSkill: { ownerPid: owner, name: ctx.fromGrandwalkerSkill } } : {}),
            ...(extraToHand.length > 0 ? { extraToHand } : {}),
        }
    }
    emitEvent(state, { type: "reveal", pid: srcPid, cardIds: [...revealed] })
    // 自分の効果でデッキからオープンしたこと（BS51-081 の効果）。出口まで遅らせるので、オープンした後の処理の途中には割り込まない
    if (from !== "burst" && self !== null) {
        const openedCostTotal = revealed.reduce((n, id) => n + getCard(id).cost, 0)
        fireFieldEventTriggers(state, owner, "ownEffectOpenedDeck", undefined, undefined, undefined, revealed.length, { sourceInstanceId: self.instanceId, openedCostTotal })
    }
    if (action.destroySelfIf && revealed.some((id) => matchesPick(id, action.destroySelfIf, undefined, ctx.sourceCardId, state, srcPid, self, "revealed"))) ctx.resolve({ type: "destroy", target: "self", count: 1 })
    // 【フレンド】/【増食】でオープンされたカード自身の「ただちに」の節（openedBy timing:"immediate"。
    // TWELVE_GODS.md §4.2 A、#1563）は、オープンした直後・キーワードの選択より先に解決する。
    // Sバーストはフィールドの効果の解決を待たない（Q12038）。発動したカードはオープン中から出るので
    // キーワードでは召喚できない（Q12048）。召喚されなければオープン中に残り、キーワードで召喚できる（Q12071）
    const postOpen: { action: EffectAction; sourceCardId?: string }[] = []
    if (action.keyword !== undefined && !state.pendingChoice) {
        const keyword = action.keyword
        const immediates = revealed.flatMap((cardId) =>
            openedByEntries(state, cardId, keyword, { ownerPid: owner, zonePid: srcPid, source: self })
                .filter((e) => e.timing === "immediate")
                .map((e) => {
                    noteCoverage(e, "openedBy")
                    // immediate 節で場に出た個体も包みの記録へ書く（発生源から除く分。Q5952）
                    const act = action.keywordResolvedRecord ? withKeywordResolvedRecord(e.action, action.keywordResolvedRecord) : e.action
                    return { action: act, sourceCardId: cardId }
                }),
        )
        postOpen.push(...immediates)
        // F5558-17（SD58-011-3。Q17309・Q17310）：オープンした側自身の節は、召喚/配置の選択
        // （後続の moveCards）より前にただちに1回だけ解決する
        for (const entry of openerOpenedImmediateEntries(state, owner, self, keyword, revealed)) {
            noteCoverage(entry, "openerOpenedImmediate")
            postOpen.push({ action: entry.action })
        }
    }
    // 特定カード名の効果でオープンされたカードの召喚宣言（openedBy sourceName timing:"onHandReturn"。BS38-002・006。Q6095・Q6105）。
    // オープンした時点で召喚するかを宣言し、ライフ減少後・手札に加えるタイミングで無償召喚する
    const srcCard = self ? getCard(self.cardId) : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId) : undefined
    if (srcCard !== undefined && !state.pendingChoice) {
        const srcNames = [srcCard.name]
        const declareCandidates: { index: number; exhausted?: true }[] = []
        revealed.forEach((cardId, index) => {
            const matched = openedBySourceEntries(cardId, srcNames, { ownerPid: owner, zonePid: srcPid, source: self }).find(
                (e) => e.timing === "onHandReturn" && e.dest === "summon",
            )
            if (matched === undefined) return
            if (summonDenial(state, { pid: srcPid, cardId, from: "revealed", cause: "effect" }) !== null) return
            declareCandidates.push({ index, ...(matched.exhausted ? { exhausted: true as const } : {}) })
        })
        if (declareCandidates.length > 0) {
            postOpen.push({ action: { type: "declareOpenedSummon", candidates: declareCandidates, cursor: 0, declared: [] } })
        }
    }
    // デッキからオープンされたときに手札に加えられる任意効果（SD40-004・SD40-X03・BS43-083・BS44-077/086/088/092）
    if (from !== "burst" && !state.pendingChoice) {
        const items = anyDeckOpenItems(state, revealed.map((cardId) => ({ pid: srcPid, cardId })), deckOpenSourceFromCtx(ctx))
        if (items.length > 0) postOpen.push({ action: { type: "addOpenedToHand", items, cursor: 0 } })
        // 場のカードの「自分のデッキが効果でオープンされたとき、その中の神話ブレイヴ1枚を創界神ネクサスへ直接合体召喚できる」（WSB-6・BS49-063/072）
        const directCombineSlots = collectOpenedDirectCombineSlots(state, srcPid)
        if (directCombineSlots.length > 0) postOpen.push({ action: { type: "openedDirectCombineSummonStep", slots: directCombineSlots, cursor: 0 } })
        // デッキからオープンされたカード自身の【アクセル】使用宣言（F47-27。SD47-006。Q19783）。
        // 召喚する対象の指定（後続の moveCards）より前に宣言を取り、発揮は派生の束へ積む
        const declare = makeRevealedAccelDeclareAction(ctx, revealed.map((cardId, index) => ({ pid: srcPid, cardId, index })))
        if (declare !== null) postOpen.push({ action: declare })
    }
    if (from !== "burst" && !state.pendingChoice) {
        const openSource = deckOpenSourceFromCtx(ctx)
        for (const cardId of revealed) {
            for (const entry of openedBySourceDeckOpenActionEntries(state, cardId, srcPid, openSource)) {
                noteCoverage(entry, "openedBy")
                postOpen.push({ action: entry.action, sourceCardId: cardId })
            }
        }
    }
    if (from !== "burst" && action.untilMatch?.repeatMax !== undefined && !state.pendingChoice) {
        const done = (action.repeatDone ?? 0) + 1
        const matchedThisRound = revealed.filter((id) => matchesPick(id, action.untilMatch!.pick, undefined, ctx.sourceCardId, state, srcPid, self, "revealed")).length
        if (matchedThisRound >= action.untilMatch.count && done < action.untilMatch.repeatMax && srcPlayer.deck.length > 0) {
            postOpen.push({ action: { ...action, repeatDone: done, repeatAsking: true } })
        }
    }
    if (postOpen.length > 0) {
        resolveInOrder(state, postOpen, {
            resolve: (item) => ctx.resolve(item.action, { sourceColors: ctx.srcColors, sourceType: ctx.srcType, ...(item.sourceCardId !== undefined ? { sourceCardId: item.sourceCardId } : {}) }),
            frame: (item) => ({
                kind: "action" as const,
                selfInstanceId: self ? self.instanceId : null,
                actorPid: owner,
                action: item.action,
                ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
                ...(item.sourceCardId !== undefined ? { sourceCardId: item.sourceCardId } : {}),
            }),
        })
    }
}

// 特定カード名の効果でオープンされたカードの召喚宣言を1枚ずつ取る（BS38-002・006。Q6095・Q6105）
const declareOpenedSummonHandler: ActionHandler<"declareOpenedSummon"> = (ctx, action) => {
    const { state, self, chosenOption } = ctx
    const zone = state.revealedCards
    if (!zone) return
    const declared = [...action.declared]
    const markDeclared = (cand: { index: number; exhausted?: true }): void => {
        declared.push(cand)
        const cid = zone.cardIds[cand.index]
        if (cid === undefined) return
        const entry = getCard(cid).effects.find((e) => e.kind === "openedBy" && "sourceName" in e && e.timing === "onHandReturn")
        if (entry !== undefined) noteCoverage(entry, "openedBy")
    }
    if (action.cursor > 0 && chosenOption === "召喚する") {
        const prev = action.candidates[action.cursor - 1]
        if (prev !== undefined) markDeclared(prev)
    }
    if (!state.interactiveTargets) {
        for (let i = action.cursor; i < action.candidates.length; i++) {
            markDeclared(action.candidates[i]!)
        }
        if (declared.length > 0) zone.declaredSummons = declared
        return
    }
    if (action.cursor >= action.candidates.length) {
        if (declared.length > 0) zone.declaredSummons = declared
        return
    }
    const cand = action.candidates[action.cursor]!
    const cardId = zone.cardIds[cand.index]
    if (cardId === undefined) return
    suspend(state, {
        pid: zone.pid,
        kind: "option",
        prompt: `${getCard(cardId).name}：手札に加えるタイミングでコストを支払わずに召喚する効果を発揮しますか？`,
        candidates: [],
        options: ["召喚する"],
        optional: true,
        resolveOnSkip: true,
        action: { ...action, cursor: action.cursor + 1, declared },
        selfInstanceId: self ? self.instanceId : null,
    })
}

// N6（BS29-081-1）：お互いのデッキの上1枚をオープンし、印刷コストを比べる。
// どちらかのデッキが0枚ならオープンも比較も then もなし（承認回答2。もう片方だけ開けない）。
// 開いた2枚は then の解決より先に再開フレームへ積み、それぞれのデッキの下へ戻す（then の
// 対象選択で中断しても戻し忘れない）。中断しなかった場合はその場でフレームを外して直接戻す
// （再開スタックは選択の解決後にしか消化されないため）。then は素の timedEffect で、if では包まない（Q914・Q915）
// ので、【分散】の走査が then の timedEffect に届く。state.revealedCards は使わない（読み手が多いため）
const openBothCompareCostHandler: ActionHandler<"openBothCompareCost"> = (ctx, action) => {
    const { state, owner, opp, sourceName } = ctx
    const own = state.players[owner]
    const foe = state.players[opp]
    if (own.deck.length === 0 || foe.deck.length === 0) {
        log(state, `${sourceName}：どちらかのデッキが0枚のため、オープンも比較もしなかった。`)
        return
    }
    const ownCardId = own.deck.shift()!
    const oppCardId = foe.deck.shift()!
    onDeckRemoveTop(own, 1)
    onDeckRemoveTop(foe, 1)
    log(state, `${own.name}はデッキの上から${getCard(ownCardId).name}を、${foe.name}はデッキの上から${getCard(oppCardId).name}をオープンした。`)
    // コストはオープンした時点の値で比べる（SD40-004/X03 で手札へ移っても比較は続ける）
    const after = {
        type: "openBothCompareCost" as const,
        ownCardId,
        oppCardId,
        ownCost: getCard(ownCardId).cost,
        oppCost: getCard(oppCardId).cost,
        then: action.then,
    }
    const { suspended, added } = offerAnyDeckOpenToHand(
        ctx,
        [{ pid: owner, cardId: ownCardId }, { pid: opp, cardId: oppCardId }],
        after,
    )
    if (suspended) return
    finishOpenBothCompareCostAfterAccel(ctx, after, added)
}

// 手札回収の後、開いた札の【アクセル】使用宣言（F47-27）を挟んでから比較の続きへ進む
function finishOpenBothCompareCostAfterAccel(
    ctx: ActionCtx,
    after: { type: "openBothCompareCost"; ownCardId: string; oppCardId: string; ownCost: number; oppCost: number; then: EffectAction },
    added: { pid: PlayerId; cardId: string }[],
): void {
    const declare = makeOpenBothAccelDeclareAction(
        ctx,
        [{ pid: ctx.owner, cardId: after.ownCardId }, { pid: ctx.opp, cardId: after.oppCardId }],
        after,
        added,
    )
    if (declare !== null) {
        const { suspended, declared } = stepDeclareRevealedAccel(ctx, declare)
        if (suspended) return
        finishOpenBothCompareCost(ctx, after, [...added, ...declared])
        return
    }
    finishOpenBothCompareCost(ctx, after, added)
}

function finishOpenBothCompareCost(
    ctx: ActionCtx,
    after: { type: "openBothCompareCost"; ownCardId: string; oppCardId: string; ownCost: number; oppCost: number; then: EffectAction },
    added: { pid: PlayerId; cardId: string }[],
): void {
    const { state, owner, opp, sourceName } = ctx
    const skipOwn = added.some((a) => a.pid === owner && a.cardId === after.ownCardId)
    const skipOpp = added.some((a) => a.pid === opp && a.cardId === after.oppCardId)
    const returnFrame =
        !skipOwn || !skipOpp
            ? {
                  type: "returnOpenedToDeckBottom" as const,
                  ownCardId: after.ownCardId,
                  oppCardId: after.oppCardId,
                  ...(skipOwn ? { skipOwn: true as const } : {}),
                  ...(skipOpp ? { skipOpp: true as const } : {}),
              }
            : null
    if (returnFrame !== null) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: owner, action: returnFrame }])
    }
    if (after.ownCost >= after.oppCost) {
        // opts なし：self=null・色・種別はマジック（081）のものを引き継ぐ
        ctx.resolve(after.then)
    } else {
        log(state, `${sourceName}：オープンした自分のカードのコストが相手より低かったため、BPは変わらなかった。`)
    }
    if (!state.pendingChoice && returnFrame !== null) {
        // 再開スタックは選択の解決後にしか消化されないため、then が中断しなかった場合は
        // ここでフレームを外して直接戻す（積んだままにすると開いた2枚がデッキから消えたままになり、
        // カード総数の不変条件が崩れる）。中断した場合は積んだままにし、選択の解決後の
        // drainResumeStack が戻す（pushResumeFrames はフレームを複製することがあるため、参照
        // ではなく action の中身で探す）
        const idx = state.resumeStack.findIndex(
            (f) => f.kind === "action" && f.action.type === "returnOpenedToDeckBottom" && f.action.ownCardId === after.ownCardId && f.action.oppCardId === after.oppCardId,
        )
        if (idx >= 0) {
            state.resumeStack.splice(idx, 1)
            returnOpenedToDeckBottom(state, owner, opp, after.ownCardId, after.oppCardId, skipOwn, skipOpp)
        }
    }
}

// 開いたカードをそれぞれの持ち主のデッキの下へ戻す（手札に加えた分は除く）
function returnOpenedToDeckBottom(state: GameState, owner: PlayerId, opp: PlayerId, ownCardId: string, oppCardId: string, skipOwn = false, skipOpp = false): void {
    const returned: string[] = []
    if (!skipOwn) {
        state.players[owner].deck.push(ownCardId)
        returned.push(getCard(ownCardId).name)
    }
    if (!skipOpp) {
        state.players[opp].deck.push(oppCardId)
        returned.push(getCard(oppCardId).name)
    }
    if (returned.length > 0) log(state, `${returned.join("と")}を、それぞれの持ち主のデッキの下に戻した。`)
}

// openBothCompareCost の再開フレーム：開いた2枚（手札に加えた分を除く）をそれぞれの持ち主のデッキの下へ戻す
const returnOpenedToDeckBottomHandler: ActionHandler<"returnOpenedToDeckBottom"> = (ctx, action) => {
    const { state, owner, opp } = ctx
    returnOpenedToDeckBottom(state, owner, opp, action.ownCardId, action.oppCardId, action.skipOwn === true, action.skipOpp === true)
}

// デッキからオープンされたカードを手札に加える任意効果（SD40-004・SD40-X03）
const addOpenedToHandHandler: ActionHandler<"addOpenedToHand"> = (ctx, action) => {
    const { suspended, added } = stepAnyDeckOpenToHand(ctx, action)
    if (suspended || action.after === undefined) return
    if (action.after.type === "openBothCompareCost") {
        finishOpenBothCompareCostAfterAccel(ctx, action.after, added)
    } else if (action.after.type === "openBothSummon") {
        startOpenBothSummonAfterAccel(ctx, action.after, added)
    }
}

// 手札回収の後、開いた札の【アクセル】使用宣言（F47-27）を挟んでから召喚の続きへ進む
function startOpenBothSummonAfterAccel(
    ctx: ActionCtx,
    after: { type: "openBothSummon"; oppCardId: string; ownCardId: string; pick?: CardPick },
    added: { pid: PlayerId; cardId: string }[],
): void {
    const declare = makeOpenBothAccelDeclareAction(
        ctx,
        [{ pid: ctx.opp, cardId: after.oppCardId }, { pid: ctx.owner, cardId: after.ownCardId }],
        after,
        added,
    )
    if (declare !== null) {
        const { suspended, declared } = stepDeclareRevealedAccel(ctx, declare)
        if (suspended) return
        startOpenBothSummonAfter(ctx, after, [...added, ...declared])
        return
    }
    startOpenBothSummonAfter(ctx, after, added)
}

// オープン【アクセル】の使用宣言（F47-27）。宣言が終わったら openBoth の続きへ進む
// （宣言した札は召喚候補・デッキ下戻しから除くため added に合流させる）
const declareRevealedAccelHandler: ActionHandler<"declareRevealedAccel"> = (ctx, action) => {
    const { suspended, declared } = stepDeclareRevealedAccel(ctx, action)
    if (suspended || action.source !== "openBoth") return
    if (action.after.type === "openBothCompareCost") {
        finishOpenBothCompareCost(ctx, action.after, [...action.added, ...declared])
    } else {
        startOpenBothSummonAfter(ctx, action.after, [...action.added, ...declared])
    }
}

const handlers = {
    revealOpen: revealOpenHandler,
    revealApplyOne: revealApplyOneHandler,
    revealRest: revealRestHandler,
    revealFinishSummon: revealFinishSummonHandler,
    declareOpenedSummon: declareOpenedSummonHandler,
    declareRevealedAccel: declareRevealedAccelHandler,
    addOpenedToHand: addOpenedToHandHandler,
    openBothCompareCost: openBothCompareCostHandler,
    returnOpenedToDeckBottom: returnOpenedToDeckBottomHandler,
} satisfies Partial<ActionRegistry>

export default handlers
