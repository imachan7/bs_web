// カードを選んで動かす統合の器（旧 toHand／toDeck ほか「選ぶ＋送る」の type をここへ寄せる）
import { handCardSelfImmune, handImmuneFor } from "../../../../shared/rules/handImmunity"
import { cardSelfCantReturnOrSwap, cardSelfImmuneInZone } from "../../../../shared/rules/cardSelfImmunity"
import { battlers } from "../../../../shared/rules/level"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { costSpendableField } from "../coreGate"
import { effectMagicUseDenial, useMagicByEffect } from "../magic/effectUse"
import { coreRemovalAllowed } from "../coreGate"
import type { ActionCtx, ActionHandler, ActionRegistry, ResolveOpts } from "./types"
import type { CardInstance, CardPick, CardType, Color, EffectAction, GameState, MoveCardsAction, MoveCardsSummonAction, PlayerId, PlayerState } from "../../type"
import { createInstance, getCard, log, noteBraveHostChoice, summonMinCores, opponentOf, pushResumeFrames, pushSameEffectContinuation, resolveInOrder, suspend } from "../GameState"
import { braveCombineCandidates } from "../../../../shared/summon"
import { tryGrandwalkerSkillOpenSummon } from "../grandwalkerSkillOpenSummon"
import { sourceKeepOf, summonPayPlan } from "../summonCores"
import { fchangeCostAs, flushSummonBatch, startSummonBatch } from "../summon"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { checkNexusDeplete } from "../removal"
import { onDeckInsertAt, onDeckRemoveAt } from "../zones/deckFaceUp"
import { canPayMagicCost, payMagicCostThenResolve } from "../magic/payThenResolve"
import { beginMagicUse } from "../magic/inUse"
import { summonVoidToll } from "../../../../shared/rules/summonToll"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { placeDenial, summonDenial } from "../summonGate"
import { isTrashReturnToDeckBlocked } from "../../../../shared/rules/summonGate"
import { notifyHandDiscardedByEffect, notifyHandGained, queueHandReduced, payCost, recordTimed, summonFreeFromHandIndex, summonFreeFromTegamotoIndex, summonFreeFromTrashIndex } from "../EffectModules"
import { notifyOwnFieldMagicPlaced, tryFreeSummonOnHandDiscard } from "../handFreeSummon"
import { notifyCardsPutToTrashByEffect } from "../zones/putToTrash"
import { handGainCapRemaining, handGainDenial, moveCardsHandGainBlocked, pushHandAndRecord } from "../handGate"
import { canDiscardHand, instMinLevelCores, isTrashCardProtected, trashCardNameMatches } from "../../../../shared/rules"
import { effectiveCost, validatePaySources } from "../RuleValidator"
import { payCostWithSoul } from "../payCost"
import { selfMillDeckSpec, zoneCardCostAs } from "../../../../shared/cost"
import { COLOR_LABELS } from "../../../../data/constants"
import { normalCoresOn } from "../soulCore"
import { countedAmount } from "../counted"
import { destVerb } from "../destVerb"
import { grantedZoneNames, matchesPick } from "./revealAction"
import { friendCostOverridePick, keywordRevealCost, openedByEntries, resolveKeywordRevealCostMod, resolveOpenedWithLifeCrush } from "../keywords/openedBy"
import type { OpenedByEntry } from "../keywords/openedBy"
import { noteCoverage } from "../../../../shared/coverage"
import { ownHandDiscardModFor } from "./drawDiscard"
import { cardNameIs, matchesTarget } from "../../../../shared/rules/targetFilter"
import type { ResolvedTargetFilter } from "../../type"
import { runMoveFromRevealedPerCardDests } from "./moveCardsPerCard"
import { lastLeftCostOf, lastMovedCount, lastMovedOf, recordMoved } from "../record"
import { fieldMagicCandidates, fieldMagicUnifiedEntries, moveFromFieldMagic, trashFieldMagicStep } from "../zones/fieldMagic"
import { moveCardsPicksCandidates, moveWithPicks } from "./moveCardsPicks"
import { keywordRevealRestMod, summonExhaustedAfterMods } from "../keywords/keywordReveal"
import { noteKeywordThenRepeat } from "../keywords/keywordSummonReport"
import { grandwalkerPaySources, isEffectPayPaid, isEffectPayReducible, isValidEffectPay, resolveEffectPay } from "../../../../shared/rules/effectPay"
import { pushDeckBottomWithTegamotoOffer } from "../zones/deckBottomToTegamoto"
import { keywordSummonPayRewrite } from "../../../../shared/rules/keywordSummonPayRewrite"
import { askKeywordSummonPayRewrite, shinkaPayRewrite } from "../keywords/keywordSummonPayRewrite"

type MoveCards = MoveCardsAction
// 召喚の枝か（dest で絞って召喚だけの欄を読む。#1466）
const isSummonMove = (action: MoveCards): action is MoveCardsSummonAction => action.dest === "summon" || action.dest === "summonOrPlace"
// 支払い（通常コスト・固定額・コスト置換・フィールドのコアのみ）を伴う moveCards か。
// 召喚の枝は pay:"free" を必須で持つため、pay !== undefined で支払いありとみなさない
const isPaidMove = (action: MoveCards): boolean => isEffectPayPaid(action.pay)

// noDirectCombineToBatch の召喚では、効果開始時に場にいた個体だけをブレイヴの直接合体先候補にする（Q26623）
function directCombineHosts(state: GameState, pid: PlayerId, cardId: string, action: MoveCardsSummonAction): { hosts: string[]; excludedAll: boolean } {
    const raw = braveCombineCandidates(state, pid, cardId)
    if (action.noDirectCombineToBatch !== true) return { hosts: raw, excludedAll: false }
    const allowed = new Set(action.directCombineAllowedHosts ?? [])
    const hosts = raw.filter((hid) => allowed.has(hid))
    return { hosts, excludedAll: raw.length > 0 && hosts.length === 0 }
}

// F1（BS30-040-1）：色が互いに異なるカードを1枚ずつ選ぶ。選んだカードの集まりに、互いに違う色を
// 1つずつ割り当てられるか（二部マッチング。最大6枚×6色なので総当たりで足りる）を見るだけにし、
// 「担当」は保存しない（#933 承認）。色は印刷の色（getCard(id).colors）。色を持たないカードは割り当てられない
function distinctColorsAssignable(ids: string[]): boolean {
    const ordered = [...ids].sort((a, b) => getCard(a).colors.length - getCard(b).colors.length)
    const used = new Set<Color>()
    const dfs = (i: number): boolean => {
        if (i >= ordered.length) return true
        for (const c of getCard(ordered[i]!).colors) {
            if (used.has(c)) continue
            used.add(c)
            if (dfs(i + 1)) return true
            used.delete(c)
        }
        return false
    }
    return dfs(0)
}

// 同じ印刷コストのカードが need 枚以上揃うコストの集合（BS42-X05-3：コストが同じスピリットカード4枚）
function sameCostViableCosts(ids: string[], need: number): Set<number> {
    const counts = new Map<number, number>()
    for (const id of ids) {
        const c = getCard(id).cost
        counts.set(c, (counts.get(c) ?? 0) + 1)
    }
    const viable = new Set<number>()
    for (const [c, n] of counts) {
        if (n >= need) viable.add(c)
    }
    return viable
}

function zoneOf(player: PlayerState, from: MoveCards["from"] | "burst"): string[] {
    return from === "hand" ? player.hand : from === "deck" ? player.deck : from === "tegamoto" ? player.tegamoto : from === "burst" ? (player.burst === null ? [] : [player.burst]) : player.trashCards
}

function zoneLabel(from: MoveCards["from"] | "burst"): string {
    return from === "hand" ? "手札" : from === "deck" ? "デッキ" : from === "tegamoto" ? "手元" : from === "burst" ? "バースト" : from === "fieldMagic" ? "フィールド" : "トラッシュ"
}

// 読み替え・再入で、きっかけのカード・発生源の色と種別・選択結果をそのまま渡す（ctx.resolve は省略した値を引き継がない）
function carry(ctx: ActionCtx): ResolveOpts {
    return { targetInstanceId: ctx.targetInstanceId, sourceColors: ctx.srcColors, sourceType: ctx.srcType, chosenOption: ctx.chosenOption, chosenCardIndex: ctx.chosenCardIndex }
}

export function millEventIndices(zone: string[], ids: string[]): Set<number> {
    const left = new Map<string, number>()
    for (const id of ids) left.set(id, (left.get(id) ?? 0) + 1)
    const out = new Set<number>()
    for (let j = zone.length - 1; j >= 0; j--) {
        const n = left.get(zone[j]!) ?? 0
        if (n === 0) continue
        left.set(zone[j]!, n - 1)
        out.add(j)
    }
    return out
}

// 1枚を選ぶ「〜できる」で、断るボタンの文言（「選ばない」では何をしないのか分からなかった。2026-11-28 ユーザー合意）
function declineLabel(action: MoveCards): string | undefined {
    switch (action.dest) {
        case "summon":
            return "召喚しない"
        case "placeNexus":
            return "配置しない"
        case "summonOrPlace":
            return "出さない"
        case "hand":
        case "deckTop":
        case "deckBottom":
            return "戻さない"
        case "cast":
            return "使用しない"
        case "trash":
            return "破棄しない"
        case "fieldMagic":
            return "置かない"
        default:
            return undefined
    }
}

function skipLabelOf(action: MoveCards): { skipLabel?: string } {
    const label = declineLabel(action)
    return label === undefined ? {} : { skipLabel: label }
}


// alsoFrom のゾーン選択が済んでいればそちら、まだなら from（deployNexus の pendingZone と同じ形）
function effectiveFrom(action: MoveCards): MoveCards["from"] | "burst" {
    return action.pendingZone ?? action.from
}

// ゾーンにあるカードのコスト。手札／トラッシュ／デッキではその場所にある間の置換（zoneCardCostAs）で見る
function zoneCardCost(state: GameState, action: MoveCards, zonePid: PlayerId, id: string): number {
    const card = getCard(id)
    const from = effectiveFrom(action)
    return from === "hand" || from === "trash" || from === "deck" || from === "tegamoto" ? zoneCardCostAs(state, zonePid, card, from) ?? card.cost : card.cost
}

// カード選択の中断でクライアントへ見せるゾーン（effectiveFrom を cardZone の型へ畳む。
// "revealed" は表示上 "reveal"）
function cardPickZone(action: MoveCards): "hand" | "deck" | "trash" | "tegamoto" | "reveal" | "burst" {
    const z = effectiveFrom(action)
    // fieldMagic は moveFromFieldOrTrash が先に引き取るのでここへは来ない
    return z === "revealed" ? "reveal" : z === "fieldMagic" ? "trash" : z
}

// 候補（ゾーンのインデックス）。選び終わるまでゾーンは変わらないので、選択の途中でも同じ値になる
export function moveCardCandidates(state: GameState, owner: PlayerId, action: MoveCards, targetInstanceId?: string, selfCardId?: string, selfInstance?: CardInstance | null): number[] {
    if ((isSummonMove(action) || action.dest === "hand") && action.picks !== undefined) {
        const { picks, picksOptional: _po, ...rest } = action
        // picks を外した残りは元の枝のまま（orderBy の枝分けで spread の型が枝を失うため明示する）
        return moveCardsPicksCandidates(picks, (p) => moveCardCandidates(state, owner, { ...rest, pick: p } as MoveCards, targetInstanceId, selfCardId, selfInstance))
    }
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    const player = state.players[zonePid]
    const srcZone = effectiveFrom(action)
    const zone = srcZone === "revealed" ? (state.revealedCards?.cardIds ?? []) : zoneOf(player, srcZone)
    // fromEvent：その回に破棄されたカード（state.lastDeckMill）だけ。同じ cardId が複数あるときは新しい方から枚数ぶん当てる
    const fromEventIdx = action.fromEvent ? millEventIndices(zone, state.lastDeckMill?.pid === zonePid ? state.lastDeckMill.cardIds : []) : undefined
    // onlyCardIds：同じ cardId が前からゾーンにあっても取り違えないよう、新しい方から枚数ぶん当てる
    const onlyIdx = action.onlyCardIds !== undefined ? millEventIndices(zone, action.onlyCardIds) : undefined
    const lastMoved = action.lastMovedOnly ? lastMovedOf(state) : undefined
    // トラッシュのカード名は trashNameAs の別名でも一致する。
    // ゾーンにあるスピリットカードに付いた「カード名に『◯◯』が入っているものとして扱う」
    // （BS29-068 の nameAsGrant includeZones）でも一致する
    const { name, nameIncludes, costEqualsLastDestroyedPlus, ...pickBase } = action.pick ?? {}
    let pickRest: CardPick = pickBase
    if (costEqualsLastDestroyedPlus !== undefined) {
        const lastDestroyedIds = lastMovedOf(state)
        const lastId = lastDestroyedIds[lastDestroyedIds.length - 1]
        if (lastId === undefined) return []
        const lastCost = lastLeftCostOf(state, lastId) ?? getCard(lastId).cost
        pickRest = { ...pickBase, cost: lastCost + costEqualsLastDestroyedPlus }
    }
    const nameNeedles = nameIncludes === undefined ? undefined : Array.isArray(nameIncludes) ? nameIncludes : [nameIncludes]
    const nameOk = (id: string): boolean => {
        if (name !== undefined) {
            const granted = grantedZoneNames(state, zonePid, id)
            const exactHit = (effectiveFrom(action) === "trash" ? trashCardNameMatches(id, name, state, true) : getCard(id).name === name) || granted.includes(name)
            if (!exactHit) return false
        }
        if (nameNeedles === undefined) return true
        const granted = grantedZoneNames(state, zonePid, id)
        return nameNeedles.some((n) => (effectiveFrom(action) === "trash" ? trashCardNameMatches(id, n, state) : getCard(id).name.includes(n)) || granted.includes(n))
    }
    return zone
        .map((id, j) => ({ id, j }))
        .filter(
            ({ id, j }) =>
                (effectiveFrom(action) === "burst"
                    ? id === selfCardId
                    : (matchesPick(id, pickRest, effectiveFrom(action) === "hand" || effectiveFrom(action) === "trash" || effectiveFrom(action) === "deck" || effectiveFrom(action) === "tegamoto" ? zoneCardCost(state, action, zonePid, id) : undefined, selfCardId, state, zonePid, selfInstance, effectiveFrom(action) === "hand" ? "hand" : effectiveFrom(action) === "trash" ? "trash" : undefined) || fchangeAsCostMatches(state, zonePid, action, id, pickRest, selfCardId, selfInstance)) &&
                      nameOk(id)) &&
                (!action.unlessSameNameOnField || !sameNameOnField(state, zonePid, id)) &&
                (action.dest !== "summon" || ((getCard(id).type === "spirit" || getCard(id).type === "brave" || getCard(id).type === "ultimate") && !summonDenial(state, { pid: zonePid, cardId: id, from: effectiveFrom(action) === "hand" ? "hand" : effectiveFrom(action) === "deck" ? "deck" : effectiveFrom(action) === "tegamoto" ? "tegamoto" : effectiveFrom(action) === "burst" ? "burst" : "trash", cause: "effect", mayCombine: true, ...(effectiveFrom(action) === "burst" ? { viaBurstAction: true as const } : {}), ...(isEffectPayPaid(action.pay) ? { paid: true as const } : {}), ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}), ...(state.currentEffectSource === undefined && selfInstance ? { effectSource: { pid: owner, type: getCard(selfInstance.cardId).type, cardId: selfInstance.cardId, instanceId: selfInstance.instanceId } } : {}), ...(action.ignoreSummonCondition ? { ignoreCondition: true as const } : {}) }))) &&
                (action.dest !== "placeNexus" || placeDenial(id, isPaidMove(action)) === null) &&
                (onlyIdx !== undefined ? onlyIdx.has(j) : !action.onlyEventCard || id === targetInstanceId) &&
                (effectiveFrom(action) !== "trash" || !isTrashCardProtected(id, state, zonePid, owner)) &&
                (effectiveFrom(action) !== "tegamoto" || !cardSelfImmuneInZone(state, zonePid, id, "tegamoto", owner)) &&
                ((effectiveFrom(action) !== "trash" && effectiveFrom(action) !== "tegamoto") ||
                    (action.dest !== "hand" && action.dest !== "deckTop" && action.dest !== "deckBottom") ||
                    !cardSelfCantReturnOrSwap(id, effectiveFrom(action) as "trash" | "tegamoto", action.dest === "hand" ? "hand" : "deck")) &&
                (effectiveFrom(action) !== "trash" ||
                    (action.dest !== "deckTop" && action.dest !== "deckBottom") ||
                    !isTrashReturnToDeckBlocked(state, zonePid, id, owner, selfInstance)) &&
                (fromEventIdx === undefined || fromEventIdx.has(j)) &&
                (lastMoved === undefined || lastMoved.includes(id)),
        )
        .map(({ j }) => j)
}

// 同じカード名・同じ種別の自分の個体がフィールドにいるか
function sameNameOnField(state: GameState, pid: PlayerId, id: string): boolean {
    const card = getCard(id)
    return battlers(state.players[pid]).some((s) => getCard(s.cardId).type === card.type && cardNameIs(s, card.name))
}

// 【Fチェンジ】で召喚するときだけ、手札のカードが「コストMにできる」なら、そのコストでも候補にする
function fchangeAsCostMatches(state: GameState, pid: PlayerId, action: MoveCards, id: string, pick: CardPick, selfCardId?: string, selfInstance?: CardInstance | null): boolean {
    if (!isSummonMove(action) || action.summonedBy !== "fchange") return false
    const asCost = fchangeCostAs(state, pid, id)
    return asCost !== undefined && matchesPick(id, pick, asCost, selfCardId, state, pid, selfInstance, effectiveFrom(action) === "hand" ? "hand" : undefined)
}

// pay の then に置けるか（「書いてある数どおり」動かせるか）。upTo は0枚でも成り立つので扱わない
export function moveCardsPayable(state: GameState, owner: PlayerId, self: CardInstance | null, action: MoveCards, srcType: CardType | undefined, srcColors?: Color[]): boolean {
    // 「好きなだけ」（count:"all"＋upTo）は0枚でも払える。ほかの upTo は数が決まらないので扱わない
    // 召喚・配置・使用の「できる」(upTo) は、候補が1枚でもあれば成り立つ（払ったあとで選ばずに終えることはできる。26RSD07-001）
    // 「手札N枚までを破棄することで」（BS18-012）：N 以下の任意枚数を払えるので 0 枚でも成り立つ
    if (action.upTo && typeof action.count === "number" && action.from === "hand" && action.dest === "trash") return true
    const hasMinCount = !isSummonMove(action) && action.minCount !== undefined
    if (action.upTo && !hasMinCount && (action.count === "all" || !(action.dest === "summon" || action.dest === "placeNexus" || action.dest === "cast"))) return action.count === "all"
    // 相手の手札が効果を受けない間は払えない（Q13494。画面側は payMoveCards.ts）
    if (action.from === "hand" && action.side === "opponent" && handImmuneFor(state, opponentOf(owner), srcType)) return false
    if (action.from === "hand" && action.dest === "trash" && action.alsoFrom === undefined && !canDiscardHand(state, action.side === "opponent" ? opponentOf(owner) : owner)) return false
    if (moveCardsHandGainBlocked(state, owner, action, srcColors, srcType)) return false
    const zonePid = action.side === "opponent" ? opponentOf(owner) : owner
    const handAllowed = !(action.from === "hand" && action.dest === "trash" && !canDiscardHand(state, zonePid))
    const primaryCands = action.from === "fieldMagic" || !handAllowed ? [] : moveCardCandidates(state, owner, action, undefined, self?.cardId, self)
    const alsoCands = action.alsoFrom !== undefined && action.from !== "fieldMagic" && action.alsoFrom !== "fieldMagic" ? moveCardCandidates(state, owner, { ...action, pendingZone: action.alsoFrom } as MoveCards, undefined, self?.cardId, self) : []
    const alsoFieldMagicCount = action.alsoFrom === "fieldMagic" && action.from !== "fieldMagic" ? fieldMagicCandidates(state, owner, action, self?.cardId).length : 0
    // from:"fieldMagic"（F19）は候補が field.magics 側にある（moveCardCandidates はトラッシュを見てしまう）。
    // alsoFrom:"trash" ならトラッシュ側の候補も数える。pay のコストとして書くときの成立判定（BSC18-028-3・032-2）
    const found = action.from === "fieldMagic"
        ? fieldMagicCandidates(state, owner, action, self?.cardId).length +
          (action.alsoFrom === "trash" ? moveCardCandidates(state, owner, { ...action, from: "trash" }, undefined, self?.cardId, self).length : 0)
        : primaryCands.length + alsoCands.length + alsoFieldMagicCount
    if (action.count === "all" || action.costBudget !== undefined || action.dest === "summon" || action.dest === "placeNexus" || action.dest === "cast") {
        if (found >= 1) return true
        const rw = action.from === "hand" ? shinkaPayRewrite(state, owner, action) : null
        return rw !== null && moveCardCandidates(state, owner, rw.rewritten, undefined, self?.cardId, self).some((j) => affordable(state, zonePid, rw.rewritten, zoneOf(state.players[zonePid], "hand")[j]!, viaSoryo(rw.rewritten), self, srcColors))
    }
    const need = action.upTo && hasMinCount ? (action as { minCount: number }).minCount : action.countCounter !== undefined ? countedAmount(state, owner, self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType) : (typeof action.count === "number" ? action.count : 1)
    // ownHandDiscardMod（BS28-071-2）：手札→トラッシュの枚数は count − 減算で、0 以下なら払えない（Q22641）。count:"all"・downTo は減らさない。
    // 破棄される側が効果の持ち主のときだけ適用する（「自分の手札」）
    const effectiveNeed =
        action.from === "hand" && action.dest === "trash"
            ? need - (zonePid === owner ? ownHandDiscardModFor(state, owner, srcColors, srcType) : 0)
            : need
    if (action.from === "hand" && action.dest === "trash" && effectiveNeed <= 0) return false
    if (action.pick?.sameCost === true && action.from !== "fieldMagic") {
        const allIds = [
            ...primaryCands.map((j) => zoneOf(state.players[zonePid], effectiveFrom(action))[j]!),
            ...(action.alsoFrom !== undefined && action.alsoFrom !== "fieldMagic" ? alsoCands.map((j) => zoneOf(state.players[zonePid], action.alsoFrom!)[j]!) : []),
        ]
        return sameCostViableCosts(allIds, effectiveNeed).size > 0
    }
    return found >= effectiveNeed
}

// 【操霊】での召喚か（selfSummonCost.viaSoryo 用。【操霊】の効果は summonedBy:"soryo" を持つ）
function viaSoryo(action: MoveCards): boolean {
    return action.dest === "summon" && action.summonedBy === "soryo"
}

// 払えるか（自動で選ぶときに払えないカードを避ける。pay:"cost" の召喚は候補そのものから外す＝旧 summonFromTrashFree.payCost と同じ）
function affordable(state: GameState, pid: PlayerId, action: MoveCards, cardId: string, soryo = false, self: CardInstance | null = null, effectSourceColors?: readonly Color[]): boolean {
    const player = state.players[pid]
    const card = getCard(cardId)
    const fieldCores = costSpendableField(state, pid)
    if (action.dest === "summon") {
        const sourceKeep = sourceKeepOf(self, action.sourceKeepLevel)
        const minCores = action.lv1CostZeroThisTurn ? 0 : summonMinCores(state, pid, card)
        const srcColors = effectSourceColors ?? (self ? getCard(self.cardId).colors : [])
        const suppCtx = suppressionContextFromEffect(pid, isEffectPayPaid(action.pay), card, action.summonedBy, state.currentEffectSource)
        if (action.pay === "free") return canPayFreeSummonSurcharge(state, pid, card, minCores, true, false, sourceKeep, srcColors, suppCtx)
        if (!isEffectPayPaid(action.pay) || action.pay === "fieldCoresOnly") return false
        const gwSources = grandwalkerPaySources(state, pid, action.pay)
        if (gwSources !== null && gwSources.length === 0) return false
        const srcFrom = effectiveFrom(action)
        const origin = srcFrom === "deck" || srcFrom === "revealed" ? "deck" : srcFrom === "trash" ? "trash" : srcFrom === "tegamoto" ? "tegamoto" : undefined
        const reducible = isEffectPayReducible(action.pay)
        const millSpec = reducible ? selfMillDeckSpec(state, pid, card, soryo, origin ?? (srcFrom === "hand" ? "hand" : "other")) : null
        const maxMill = millSpec ? Math.min(millSpec.maxCount, player.deck.length) : 0
        const { cost } = resolveEffectPay(state, pid, card, action.pay, {
            viaSoryo: soryo,
            fromHand: srcFrom === "hand",
            fullReduction: action.fullReduction === true,
            ...(origin !== undefined ? { origin } : {}),
            effectSummon: true,
            millDeckCount: maxMill,
            lastMovedCount: lastMovedCount(state),
            summonSuppression: suppCtx,
            effectSourceColors: srcColors,
        })
        const totalNeed = minCores + cost + summonVoidToll(state, card, pid, suppCtx)
        if (action.payRequirement === "soulCore") {
            return cost >= 1 && summonPayPlan(state, pid, totalNeed, action.reserveOnly === true, true, sourceKeep, minCores) !== null
        }
        if (sourceKeep !== undefined) return summonPayPlan(state, pid, totalNeed, action.reserveOnly === true, false, sourceKeep, minCores) !== null
        return player.reserve + fieldCores >= totalNeed
    }
    if (action.dest === "cast") return action.pay === "cost" ? canPayMagicCost(state, pid, effectiveCost(state, pid, card, false, [], false, true, false, effectiveFrom(action) === "trash" ? "trash" : undefined)) : true
    if (action.pay === "fieldCoresOnly") {
        const { cost } = resolveEffectPay(state, pid, card, "fieldCoresOnly", { fromHand: true, ...(effectiveFrom(action) === "trash" ? { origin: "trash" as const } : {}), summonSuppression: undefined })
        return fieldCoresSpendable(state, pid).reduce((sum, x) => sum + x.max, 0) >= cost
    }
    if (action.dest === "placeNexus" && isEffectPayPaid(action.pay)) {
        const srcFrom = effectiveFrom(action)
        const origin = srcFrom === "deck" || srcFrom === "revealed" ? "deck" : srcFrom === "trash" ? "trash" : srcFrom === "tegamoto" ? "tegamoto" : undefined
        const { cost } = resolveEffectPay(state, pid, card, action.pay, { fromHand: srcFrom === "hand", ...(origin !== undefined ? { origin } : {}), effectSummon: false, summonSuppression: undefined })
        return summonPayPlan(state, pid, summonMinCores(state, pid, card) + cost + summonVoidToll(state, card, pid, undefined), false, false, undefined, summonMinCores(state, pid, card)) !== null
    }
    return player.reserve >= summonMinCores(state, pid, card)
}

// フィールドから取り出せるコア（維持コアぶんは残す。案B-inside：[ソウルコア]は動かさない）
export function fieldCoresSpendable(state: GameState, pid: PlayerId): { inst: CardInstance; max: number }[] {
    const player = state.players[pid]
    return [
        ...player.field.nexuses.map((n) => ({ inst: n, max: normalCoresOn(player, n) })),
        ...battlers(player).map((sp) => ({ inst: sp, max: isTrashWaiting(sp) ? sp.cores : Math.max(0, sp.cores - instMinLevelCores(sp)) })),
    ].map((x) => ({ inst: x.inst, max: Math.min(x.max, coreRemovalAllowed(state, { ownerPid: pid, target: x.inst, amount: x.max, cause: "cost", actorPid: pid, soulMode: "normalOnly" })) })).filter((x) => x.max > 0)
}

// 「〜できる」の召喚・配置は、支払いの選択待ちで「しない」を選べる。declinable はカードを選ぶ段階を変えずにこれだけを付けるデータの印
// （効果全体の optional は支払いまで届かず、選ぶ段階を任意にする optional/upTo を足すと、確認のあとにもう一度選ばせることになった。2026-11-28）
const declinableOf = (action: MoveCards): { declinable?: true } => (action.declinable === true || action.optional === true || action.upTo === true || action.ask === true || isPaidMove(action) ? { declinable: true as const } : {})

// 1枚を送る。送れたら true（払えない・種別が違うなどで送れなければゾーンに残して false）
function sendOne(ctx: ActionCtx, action: MoveCards, pid: PlayerId, j: number, hostId?: string, hostAsked?: true): boolean {
    const { state, sourceName } = ctx
    const sourceKeep = sourceKeepOf(ctx.self, isSummonMove(action) ? action.sourceKeepLevel : undefined)
    const player = state.players[pid]
    const zone = zoneOf(player, effectiveFrom(action))
    const cardId = zone[j]
    if (cardId === undefined) return false
    const card = getCard(cardId)
    if (action.dest === "trash" && action.from === "hand") {
        zone.splice(j, 1)
        player.trashCards.push(cardId)
        log(state, `${player.name}は${zoneLabel(effectiveFrom(action))}から${card.name}を破棄した。`)
        return true
    }
    if (action.dest === "excluded") {
        zone.splice(j, 1)
        player.excludedCards.push(cardId)
        log(state, `${state.players[ctx.owner].name}は${player.name}の${zoneLabel(effectiveFrom(action))}の${card.name}をゲームから除外した。`)
        return true
    }
    if (action.dest === "summon" && effectiveFrom(action) === "burst") {
        ctx.resolve({ type: "summon", from: "burst" }, { ...carry(ctx), sourceCardId: ctx.sourceCardId ?? cardId, chosenCardIndex: undefined, chosenOption: undefined })
        return player.burst !== cardId || state.pendingChoice !== null
    }
    // summonOrPlace（BS42-X06-2）：ブレイヴは召喚、ネクサスは下の配置分岐へ
    if ((action.dest === "summon" || (action.dest === "summonOrPlace" && card.type !== "nexus")) && effectiveFrom(action) === "hand") {
        const before = zone.length
        const paidOpts = isEffectPayPaid(action.pay) && action.pay !== "fieldCoresOnly"
            ? { payCost: true as const, effectPay: action.pay, ...(action.payRequirement ? { payRequirement: action.payRequirement } : {}), ...(action.fullReduction ? { fullReduction: true as const } : {}), ...(ctx.paySources ? { paySources: ctx.paySources } : {}), ...(action.reserveOnly ? { reserveOnly: true as const } : {}) }
            : {}
        summonFreeFromHandIndex(state, pid, sourceName, j, action.skipTensho, {
            ...paidOpts,
            ...(sourceKeep !== undefined ? { sourceKeep } : {}),
            ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
            ...(action.skipOracle ? { skipOracle: true as const } : {}),
            ...(ctx.srcColors !== undefined ? { effectSourceColors: ctx.srcColors } : {}),
            ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
            summonedBy: action.summonedBy ?? "freeEffect",
            ...(pid !== ctx.owner ? { byEffectActorPid: ctx.owner } : {}),
            ...(summonExhaustedAfterMods(state, ctx.owner, ctx.self, action.summonedBy, action.exhausted) ? { exhausted: true as const } : {}),
            surchargeBatch: true,
            ...declinableOf(action),
            ...(hostId !== undefined ? { braveTargetInstanceId: hostId } : {}),
            // 合体先を聞いたあとなら、その答えを入口のゲートへ渡して二重に聞かない（#1476）
            ...(hostAsked ? { braveChoice: hostId !== undefined ? { hostId } : ("spirit" as const) } : {}),
            ...(action.keywordResolvedRecord !== undefined ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}),
            ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            ...(action.atEndStep !== undefined ? { atEndStep: action.atEndStep, ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}) } : {}),
        })
        return zone.length < before || state.pendingChoice !== null
    }
    // 手元からの召喚（alsoFrom:"tegamoto"。BS42-021-2）。実行部は手札版と共通で置き場だけ違う
    if (action.dest === "summon" && effectiveFrom(action) === "tegamoto") {
        const before = zone.length
        const paidOpts = isEffectPayPaid(action.pay) && action.pay !== "fieldCoresOnly"
            ? { payCost: true as const, effectPay: action.pay, ...(action.payRequirement ? { payRequirement: action.payRequirement } : {}), ...(action.fullReduction ? { fullReduction: true as const } : {}), ...(ctx.paySources ? { paySources: ctx.paySources } : {}), ...(action.reserveOnly ? { reserveOnly: true as const } : {}) }
            : {}
        summonFreeFromTegamotoIndex(state, pid, sourceName, j, action.skipTensho, {
            ...paidOpts,
            ...(sourceKeep !== undefined ? { sourceKeep } : {}),
            ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
            ...(action.skipOracle ? { skipOracle: true as const } : {}),
            ...(ctx.srcColors !== undefined ? { effectSourceColors: ctx.srcColors } : {}),
            ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
            summonedBy: action.summonedBy ?? "freeEffect",
            ...(pid !== ctx.owner ? { byEffectActorPid: ctx.owner } : {}),
            ...(summonExhaustedAfterMods(state, ctx.owner, ctx.self, action.summonedBy, action.exhausted) ? { exhausted: true as const } : {}),
            surchargeBatch: true,
            ...declinableOf(action),
            ...(hostId !== undefined ? { braveTargetInstanceId: hostId } : {}),
            ...(hostAsked ? { braveChoice: hostId !== undefined ? { hostId } : ("spirit" as const) } : {}),
            ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        })
        return zone.length < before || state.pendingChoice !== null
    }
    // デッキからの召喚は公開ゾーン経由と同じ revealApplyOne に渡す（ブレイヴの合体・コスト支払い・【転召】をそこで持つ）
    if (action.dest === "summon" && action.from === "deck") {
        if (card.type !== "spirit" && card.type !== "brave") return false
        ctx.resolve({
            type: "revealApplyOne",
            cardId,
            srcPid: pid,
            fromDeck: true,
            dest: "summon",
            ...(isEffectPayPaid(action.pay) ? { pay: action.pay } : {}),
            ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
            ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
            ...(action.skipOracle ? { skipOracle: true as const } : {}),
            ...(action.skipTensho ? { tensho: "none" as const } : {}),
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
            ...(summonExhaustedAfterMods(state, ctx.owner, ctx.self, action.summonedBy, action.exhausted) ? { exhausted: true as const } : {}),
            ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}),
            ...(hostId !== undefined ? { braveTargetInstanceId: hostId } : {}),
            ...(hostAsked ? { braveChoice: hostId !== undefined ? { hostId } : ("spirit" as const) } : {}),
            ...declinableOf(action),
        })
        return true
    }
    if (action.dest === "summon") {
        if (effectiveFrom(action) !== "trash") return false
        const before = zone.length
        const paidOpts = isEffectPayPaid(action.pay) && action.pay !== "fieldCoresOnly"
            ? { payCost: true as const, effectPay: action.pay, ...(action.payRequirement ? { payRequirement: action.payRequirement } : {}), ...(action.fullReduction ? { fullReduction: true as const } : {}), ...(ctx.paySources ? { paySources: ctx.paySources } : {}), ...(action.reserveOnly ? { reserveOnly: true as const } : {}) }
            : {}
        summonFreeFromTrashIndex(state, pid, sourceName, j, {
            ...(action.summonedBy ? { summonedBy: action.summonedBy } : {}),
            ...(summonExhaustedAfterMods(state, ctx.owner, ctx.self, action.summonedBy, action.exhausted) ? { exhausted: true as const } : {}),
            ...paidOpts,
            ...(sourceKeep !== undefined ? { sourceKeep } : {}),
            ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}),
            ...(action.skipOracle ? { skipOracle: true as const } : {}),
            ...(ctx.srcColors !== undefined ? { effectSourceColors: ctx.srcColors } : {}),
            ...(action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.atEndStep !== undefined ? { atEndStep: action.atEndStep, ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}) } : {}),
            ...(action.lv1CostZeroThisTurn ? { lv1CostZeroThisTurn: true as const } : {}),
            ...(action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
            ...(hostId !== undefined ? { braveTargetInstanceId: hostId } : {}),
            ...(hostAsked ? { braveChoice: hostId !== undefined ? { hostId } : ("spirit" as const) } : {}),
            ...(pid !== ctx.owner ? { byEffectActorPid: ctx.owner } : {}),
            surchargeBatch: true,
            ...declinableOf(action),
        })
        return zone.length < before || state.pendingChoice !== null
    }
    if (action.dest === "exMark") {
        if (action.from !== "trash" || action.exColor === undefined) return false
        recordTimed(state, { content: [{ type: "playerRule", rule: { type: "trashCardAsEx", cardId, color: action.exColor } }], target: { kind: "player", pid }, until: "step", ownerPid: ctx.owner })
        log(state, `${sourceName}：このステップの間、トラッシュの${card.name}の${COLOR_LABELS[action.exColor]}シンボル1つを${COLOR_LABELS[action.exColor]}のEXシンボルとして扱う。`)
        return true
    }
    if (action.dest === "cast" && action.pay === "cost") return castWithCost(ctx, pid, zone, j, effectiveFrom(action) === "trash" ? "trash" : undefined)
    if (action.dest === "placeNexus" && action.pay === "fieldCoresOnly") return deployByFieldCores(ctx, pid, zone, j, action.from === "hand" ? "hand" : "trash")
    // 配置／使用：オープンしたカードと同じ送り先の処理に渡す
    if (card.type !== (action.dest === "cast" ? "magic" : "nexus") || !affordable(state, pid, action, cardId, false, ctx.self)) return false
    zone.splice(j, 1)
    if (zone === player.deck) onDeckRemoveAt(player, j, 1)
    if (zone === player.hand) queueHandReduced(state, pid, 1)
    ctx.resolve({ type: "revealApplyOne", cardId, srcPid: pid, dest: action.dest === "cast" ? "cast" : "placeNexus", ...(action.dest === "placeNexus" && isEffectPayPaid(action.pay) ? { pay: action.pay } : {}), ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}), ...declinableOf(action) })
    return true
}

// BS09-065名工集いし大工房Lv2：**自分のフィールドのコアだけ**を使ってコストを支払って配置する（リザーブは使わない。2026-08-14 ユーザー確認）。
// 取るのはネクサス上→コアの多いスピリットの順で、**維持コアを割る個体からは取らない**（決定的簡略化）
function deployByFieldCores(ctx: ActionCtx, pid: PlayerId, zone: string[], j: number, from: "hand" | "trash"): boolean {
    const { state, sourceName } = ctx
    const player = state.players[pid]
    const cardId = zone[j]!
    const cost = effectiveCost(state, pid, getCard(cardId), false, [], false, from === "hand", false, from === "trash" ? "trash" : undefined)
    const pool = fieldCoresSpendable(state, pid)
    if (pool.reduce((sum, x) => sum + x.max, 0) < cost) {
        log(state, `${sourceName}：フィールドのコアが足りないため配置できなかった。`)
        return false
    }
    let remaining = cost
    const paidFrom: CardInstance[] = []
    for (const x of [...pool].sort((a, b) => b.max - a.max)) {
        if (remaining <= 0) break
        const take = Math.min(remaining, x.max)
        x.inst.cores -= take
        player.trashCores += take
        remaining -= take
        if (take > 0) paidFrom.push(x.inst)
    }
    log(state, `${player.name}はフィールドのコア${String(cost)}個を支払った。`)
    for (const inst of paidFrom) checkNexusDeplete(state, pid, inst, pid)
    // 置くコアの数（Lv）の選択と配置は、コストを払わない配置と同じ（deployNexus）。カードは選択待ちのあいだ元のゾーンに残る
    ctx.resolve({ type: "deployNexus", from, deployIndex: j })
    return true
}

// トラッシュのマジックを、手札にあるときと同様にコストを支払って使用する（BS08堕天使ミカファールLv2-3）。
// 支払い元はリザーブ＋フィールドのスピリット/ネクサス上のコア（手札から使うときと同じ。2026-08-24 ユーザー確認）
function castWithCost(ctx: ActionCtx, pid: PlayerId, zone: string[], j: number, origin?: "trash"): boolean {
    const { state, sourceName } = ctx
    const player = state.players[pid]
    const cardId = zone[j]!
    const card = getCard(cardId)
    const hasMain = card.effects.some((e) => e.kind === "magic" && e.timing === "main")
    const timing: "main" | "flash" = state.battle ? "flash" : hasMain ? "main" : "flash"
    const denial = effectMagicUseDenial(state, pid, card, timing, ctx.paySources, false, true)
    if (denial) {
        log(state, `${sourceName}：${card.name}を使用できなかった（${denial}）。`)
        return false
    }
    const cost = effectiveCost(state, pid, card, false, [], false, true, false, origin)
    // 支払い元の指定が無いときは払い方を聞く（対話）／自動で払う。払う間、カードは使用中に置く（magic/inUse.ts）
    if (!ctx.paySources && ctx.paySoulCoreFromReserve !== true) {
        if (!canPayMagicCost(state, pid, cost)) {
            log(state, `${sourceName}：${card.name}のコストを支払えないため発動しなかった。`)
            return false
        }
        zone.splice(j, 1)
        beginMagicUse(state, pid, cardId)
        log(state, `${player.name}はトラッシュの${card.name}を手札にあるときと同様に使用する。（コスト${cost}）`)
        payMagicCostThenResolve(state, pid, cardId, cost, { type: "useMagicCard", cardId, timing, paidCost: true, inUse: true }, { decline: { magicReturn: { cardId, to: "trash" } } })
        return true
    }
    const payError = validatePaySources(state, pid, cost, ctx.paySources, ctx.paySoulCoreFromReserve, undefined, undefined, ctx.paySoulCoreFromReserve === true)
    if (payError !== null) {
        log(state, `${sourceName}：${card.name}のコストを支払えないため発動しなかった（${payError}）。`)
        return false
    }
    zone.splice(j, 1)
    const { soulTrashed } = payCostWithSoul(state, pid, cost, ctx.paySources, 0, ctx.paySoulCoreFromReserve)
    if (soulTrashed) ctx.notifySoulCoreTrashed?.(pid)
    const paidWithSoulCore = ctx.paySoulCoreFromReserve === true || ctx.paySources?.some((s) => s.includeSoulCore === true) === true
    log(state, `${player.name}はトラッシュの${card.name}を手札にあるときと同様に使用した。（コスト${cost}）`)
    useMagicByEffect(state, pid, cardId, timing, true, undefined, false, undefined, undefined, false, undefined, paidWithSoulCore)
    return true
}

// 召喚・配置・使用は1枚ずつ送り、残りは選び直す（【転召】などの選択で止まりうるため、先にまとめて抜かない）。
// count は残りの枚数、costBudget は残りの予算として減らしていく
function moveOneAtATime(ctx: ActionCtx, action: MoveCards, cands: number[]): void {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    const pid = action.side === "opponent" ? opponentOf(owner) : owner
    const player = state.players[pid]
    const zone = zoneOf(player, effectiveFrom(action))
    const done = action.done ?? []
    if (isSummonMove(action) && action.noDirectCombineToBatch === true && action.directCombineAllowedHosts === undefined) {
        action = { ...action, directCombineAllowedHosts: battlers(state.players[pid]).map((b) => b.instanceId) }
    }
    // 1回の効果で続けて召喚するあいだだけ余分の支払い済みを持つ
    if (done.length === 0 && action.dest === "summon" && action.combineIndex === undefined) {
        delete state.summonSurchargePaid
        if (action.count === "all" || (action.count ?? 1) >= 2 || action.costBudget !== undefined) startSummonBatch(state)
    }
    const end = (): void => {
        recordMoved(state, done)
        if (action.dest === "trash" && action.from === "hand" && done.length > 0) {
            // alsoFrom:"tegamoto" で手元から破棄した分は出所が手元。手札破棄の出来事にも
            // 「手札からトラッシュに置かれたとき」にも数えず、手元として通知する（#2196）
            const doneFrom = action.doneFrom ?? done.map(() => action.from)
            const handDone = done.filter((_, i) => doneFrom[i] === "hand")
            const tegamotoDone = done.filter((_, i) => doneFrom[i] === "tegamoto")
            if (handDone.length > 0) {
                queueHandReduced(state, pid, handDone.length)
                notifyHandDiscardedByEffect(state, pid, handDone, ctx.srcInstanceId)
            }
            if (tegamotoDone.length > 0) {
                notifyCardsPutToTrashByEffect(state, pid, tegamotoDone.map((cardId) => ({ cardId, from: "tegamoto" as const })))
            }
        }
        if (action.dest === "summon") flushSummonBatch(state, pid)
        if (done.length === 0) log(state, `${sourceName}：${zoneLabel(effectiveFrom(action))}に対象がなかった。`)
    }
    function deliver(j: number, hostId?: string, hostAsked?: true): void {
        const cardId = zone[j]!
        const fromZone = effectiveFrom(action)
        // 召喚の余分の支払い待ちで止まったときは、払ったあとの再開で召喚される（待ちが立っていれば失敗ではない）
        const sent = sendOne(ctx, action, pid, j, hostId, hostAsked)
        if (!sent && !state.pendingChoice) {
            end()
            return
        }
        // 手札から破棄されたカード自身の無償召喚（BS36-056・BS09-025 等。#2076）。
        // discard 経路と同じく1枚ごとに確認し、確認待ちが立てば残りの破棄は下の継続へ回る（Q5928）。
        // 手元（alsoFrom:"tegamoto"）から破棄した分は「手札にあるこのカード」ではないので対象外
        if (sent && action.dest === "trash" && fromZone === "hand") {
            tryFreeSummonOnHandDiscard(state, pid, cardId, ctx.srcType, owner)
        }
        // 進捗の欄（asked・picked・combineIndex）を落として残りを選び直す。picked はそれ以外の枝、
        // combineIndex は召喚の枝だけの欄なので、枝ごとに落とす（#1466）
        const nextCount = action.count === "all" || action.count === undefined ? "all" : action.count - 1
        const nextBudget = action.costBudget !== undefined ? { costBudget: action.costBudget - zoneCardCost(state, action, pid, cardId) } : {}
        // 手札/トラッシュの合計で N 枚まで（Q6375）なので、選んだ場所は1枚ごとに選び直す
        const doneFrom = [...(action.doneFrom ?? done.map(() => action.from)), fromZone]
        const next: MoveCards = isSummonMove(action)
            ? (() => { const { asked: _a, combineIndex: _c, pendingZone: _z, alsoFromCandidateKeys: _k, ...rest } = action; return { ...rest, count: nextCount, done: [...done, cardId], doneFrom, ...nextBudget } })()
            : (() => { const { asked: _a, picked: _p, pendingZone: _z, alsoFromCandidateKeys: _k, ...rest } = action; return { ...rest, count: nextCount, done: [...done, cardId], doneFrom, ...nextBudget } })()
        if (state.winner) return
        // 続きは同じ効果の同じ記録枠で（枠が変わると end() の recordMoved が別枠に入り、後段の cond.last が読めない。#1358）
        if (state.pendingChoice) pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: next }])
        else ctx.resolve(next, { ...carry(ctx), chosenCardIndex: undefined })
    }
    // ブレイヴの合体先の選択待ちからの再開（targetInstanceId＝合体先、無ければスピリット状態。BRAVE.md §12.6）
    if (isSummonMove(action) && action.combineIndex !== undefined) {
        deliver(action.combineIndex, ctx.targetInstanceId, true)
        return
    }
    // 効果で召喚するブレイヴは合体先を選べる。非対話はスピリット状態（手札からの効果召喚と同じ）
    const deliverAskingHost = (j: number): void => {
        const id = zone[j]!
        if (action.dest !== "summon") {
            deliver(j)
            return
        }
        const { hosts, excludedAll } = getCard(id).type === "brave" && state.interactiveTargets ? directCombineHosts(state, pid, id, action) : { hosts: [], excludedAll: false }
        if (hosts.length === 0) {
            if (excludedAll) noteBraveHostChoice(pid, id)
            deliver(j, undefined, excludedAll ? true : undefined)
            return
        }
        noteBraveHostChoice(pid, id)
        suspend(state, {
            pid: owner,
            kind: "target",
            prompt: `${sourceName}：${getCard(id).name}を合体させるスピリットを選んでください（選ばない場合は単体で召喚します）`,
            candidates: hosts,
            optional: true,
            resolveOnSkip: true,
            action: { ...action, combineIndex: j },
            selfInstanceId: self ? self.instanceId : null,
        })
    }
    if (chosenCardIndex !== undefined) {
        deliverAskingHost(chosenCardIndex)
        return
    }
    // 選択を出したあとスキップされた（resolveOnSkip で cardIndex なしに戻る）
    if (action.asked) {
        end()
        return
    }
    const sameCostSet =
        action.pick?.sameCost === true && done.length === 0 && typeof action.count === "number" && !action.upTo
            ? sameCostViableCosts(cands.map((k) => zone[k]!), action.count)
            : null
    const srcColors = ctx.srcColors ?? (self ? getCard(self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
    const shinkaRw = state.interactiveTargets && done.length === 0 && effectiveFrom(action) === "hand" && isSummonMove(action) && action.keywordPayRewriteDecided === undefined ? shinkaPayRewrite(state, owner, action) : null
    if (shinkaRw !== null && moveCardCandidates(state, owner, shinkaRw.rewritten, ctx.targetInstanceId, ctx.sourceCardId ?? self?.cardId, self).some((j) => (action.costBudget === undefined || zoneCardCost(state, shinkaRw.rewritten, pid, zone[j]!) <= action.costBudget) && affordable(state, pid, shinkaRw.rewritten, zone[j]!, viaSoryo(shinkaRw.rewritten), self, srcColors)) && askKeywordSummonPayRewrite(state, owner, self, shinkaRw.key, shinkaRw.rewritten, { ...action, keywordPayRewriteDecided: true as const } as MoveCards)) return
    const choosable = cands.filter(
        (j) =>
            (action.costBudget === undefined || zoneCardCost(state, action, pid, zone[j]!) <= action.costBudget) &&
            (action.dest !== "summon" || (action.pay === "free" ? canPayFreeSummonSurcharge(state, pid, getCard(zone[j]!), 0, true, false, sourceKeepOf(self, isSummonMove(action) ? action.sourceKeepLevel : undefined), srcColors, suppressionContextFromEffect(pid, false, getCard(zone[j]!), action.summonedBy, state.currentEffectSource)) : isEffectPayPaid(action.pay) && action.pay !== "fieldCoresOnly" ? affordable(state, pid, action, zone[j]!, viaSoryo(action), self, srcColors) : false)) &&
            (!(action.dest === "placeNexus" && isPaidMove(action)) || affordable(state, pid, action, zone[j]!, false, self)) &&
            (!(action.dest === "cast" && action.pay === "cost") || affordable(state, pid, action, zone[j]!)) &&
            // F1：既に送ったカードと合わせて色の割り当てが存在する候補だけ（担当は保存しない）
            (action.pick?.distinctColors !== true || distinctColorsAssignable([...done, zone[j]!])) &&
            (action.pick?.distinctNames !== true || !done.some((id) => getCard(id).name === getCard(zone[j]!).name)) &&
            (action.pick?.sameCost !== true || (done.length > 0 ? getCard(zone[j]!).cost === getCard(done[0]!).cost : sameCostSet === null || sameCostSet.has(getCard(zone[j]!).cost))),
    )
    if ((action.count !== "all" && action.count !== undefined && action.count <= 0) || choosable.length === 0) {
        end()
        return
    }
    // 支払いがあるときと「N枚まで」「〜できる」(optional)は候補1枚でも聞く（やめる・支払い元を選ぶ機会がここにしか無い）
    // costBudget（「合計コスト○まで好きなだけ」）も対話では1枚ずつ選ばせ、スキップで終える（#437 SP-2）
    const optional = isPaidMove(action) || action.upTo === true || action.optional === true || action.costBudget !== undefined
    if (state.interactiveTargets && (choosable.length >= 2 || optional)) {
        const chooser = action.chooserIsTarget ? pid : owner
        suspend(state, {
            pid: chooser,
            ...(chooser !== owner ? { actorPid: owner } : {}),
            kind: "card",
            prompt: `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください${optional ? "（選ばない場合は終了します）" : ""}`,
            candidates: [],
            cardZone: cardPickZone(action),
            cardOwner: pid,
            cardIndices: choosable,
            optional,
            ...(optional ? { resolveOnSkip: true } : {}),
            ...(optional && action.count === 1 && !action.upTo && action.costBudget === undefined ? skipLabelOf(action) : {}),
            action: { ...action, asked: true },
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    // 自動（テスト・AI）：手札の破棄は末尾（新しい方）から。ほかは払えるものの中でコスト最大、同コストは新しい方
    if (action.dest === "trash") {
        deliver(choosable[choosable.length - 1]!)
        return
    }
    const pool = choosable.filter((j) => affordable(state, pid, action, zone[j]!, viaSoryo(action), self, ctx.srcColors))
    const best = (pool.length > 0 ? pool : choosable).reduce((b, j) => (getCard(zone[j]!).cost >= getCard(zone[b]!).cost ? j : b))
    deliverAskingHost(best)
}

function candidatesForAsk(ctx: ActionCtx, action: MoveCards): boolean {
    const p = ctx.state.players[action.side === "opponent" ? ctx.opp : ctx.owner]
    // 付与を読む持ち主は、選ぶカードがあるゾーンの持ち主（オープン中のカードは zone.pid）
    const zonePid = action.from === "revealed" ? (ctx.state.revealedCards?.pid ?? ctx.owner) : action.side === "opponent" ? ctx.opp : ctx.owner
    const ids = action.from === "revealed" ? ctx.state.revealedCards?.cardIds ?? [] : zoneOf(p, action.from)
    // 【フレンド】/【増食】の条件判定はオープン中のコストの扱いを通す（moveRevealed と同じ判定。#1563）
    const keyword = action.from === "revealed" && isSummonMove(action) && (action.summonedBy === "friend" || action.summonedBy === "zoushoku") ? action.summonedBy : undefined
    const pick = keyword === "friend" ? friendCostOverridePick(ctx.state, ctx.owner, ctx.self, action.pick) : action.pick
    return ids.some((id) =>
        matchesPick(
            id,
            pick,
            keyword !== undefined
                ? keywordRevealCost(ctx.state, id, keyword, { ownerPid: ctx.owner, zonePid, source: ctx.self })
                : action.from === "hand" || action.from === "trash" || action.from === "deck"
                  ? zoneCardCostAs(ctx.state, zonePid, getCard(id), action.from)
                  : action.from === "revealed"
                    ? zoneCardCostAs(ctx.state, zonePid, getCard(id), "deck")
                    : undefined,
            ctx.sourceCardId,
            ctx.state,
            zonePid,
            ctx.self,
            action.from === "revealed" ? "revealed" : action.from === "hand" ? "hand" : action.from === "trash" ? "trash" : undefined,
        ),
    )
}

function moveFromFieldOrTrash(ctx: ActionCtx, action: MoveCards): void {
    if (action.from !== "fieldMagic") return // 呼び出し側で from:"fieldMagic" のときだけ来る（keyword の枝を型から外すための絞り込み）
    const { state, owner, self, sourceName, chosenOption } = ctx
    const { alsoFrom: _a, pendingZone: _p, ...rest } = action
    const trashAction: MoveCards = { ...rest, from: "trash" }
    if (action.alsoFrom === "trash" && action.pendingZone === undefined) {
        const selfCardId = ctx.sourceCardId ?? self?.cardId
        const inField = fieldMagicCandidates(state, owner, action, selfCardId).length > 0
        const inTrash = moveCardCandidates(state, owner, trashAction, ctx.targetInstanceId, selfCardId, self).length > 0
        // 選び済み → そのゾーン。片方だけ候補 → そちら。両方なし → フィールド（対象なしのログへ）。両方あり → 対話は聞く・非対話はフィールド
        let zone: "fieldMagic" | "trash" | undefined
        if (chosenOption !== undefined) zone = chosenOption === "トラッシュから選ぶ" ? "trash" : "fieldMagic"
        else if (inField !== inTrash) zone = inTrash ? "trash" : "fieldMagic"
        else if (!inField || !state.interactiveTargets) zone = "fieldMagic"
        if (zone === undefined) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：${destVerb(action.dest, action.from)}マジックをフィールド／トラッシュのどちらから選びますか`,
                candidates: [],
                options: ["フィールドから選ぶ", "トラッシュから選ぶ"],
                optional: action.optional === true,
                action,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        ctx.resolve(zone === "trash" ? trashAction : { ...action, pendingZone: "fieldMagic" }, carry(ctx))
        return
    }
    moveFromFieldMagic(ctx, action)
}

// オープン中のカード（GameState.revealedCards）から。pick 無し・count:"all" でデッキ/トラッシュ/手札行きは「残り」（revealRest：デッキへは戻す順番を選ばせる）。
// それ以外は選んだ1枚ずつ revealApplyOne へ送る。count:1 の自動選択はコスト最大（同コストは前）、2以上と "all" は前から（旧 reveal のまま）
function moveRevealed(ctx: ActionCtx, action: MoveCards): void {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    const zone = state.revealedCards
    if (!zone) return
    if (zone.openedKeyword !== undefined && zone.withLifeCrushDone !== true && resolveOpenedWithLifeCrush(ctx)) {
        pushResumeFrames(state, [
            {
                kind: "action",
                selfInstanceId: self ? self.instanceId : null,
                actorPid: owner,
                action,
                ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
                ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
            },
        ])
        return
    }
    if (isSummonMove(action) && action.noDirectCombineToBatch === true && action.directCombineAllowedHosts === undefined) {
        action = { ...action, directCombineAllowedHosts: battlers(state.players[owner]).map((b) => b.instanceId) }
    }
    const dest = action.dest
    if (dest === "exMark" || dest === "fieldMagic") return
    if (action.pick === undefined && action.count === "all" && !(dest === "hand" && zone.declaredSummons !== undefined && zone.declaredSummons.length > 0)) {
        if (dest !== "deckTop" && dest !== "deckBottom" && dest !== "deckTopOrBottom" && dest !== "trash" && dest !== "hand" && dest !== "excluded") return
        // §4.2 E：キーワードの「残りを破棄」は、継続効果があれば pick に合うカードだけ行き先を置き換える
        if (dest === "trash" && !isSummonMove(action) && action.keyword !== undefined && zone.cardIds.length > 0) {
            const found = keywordRevealRestMod(state, owner, action.keyword, self)
            if (found) {
                const mod = found.effect
                const matching = zone.cardIds.filter((id) => matchesPick(id, mod.pick, undefined, ctx.sourceCardId, state, zone.pid, self, "revealed"))
                if (matching.length > 0) {
                    const destLabel = mod.dest === "hand" ? "手札に加える" : "デッキの上に戻す"
                    if (mod.optional && state.interactiveTargets && ctx.chosenOption === undefined) {
                        suspend(state, {
                            pid: owner,
                            kind: "option",
                            prompt: `${sourceName}：オープンされたカードを${destLabel}ことができます`,
                            candidates: [],
                            options: [destLabel, "破棄する"],
                            optional: false,
                            action,
                            selfInstanceId: self ? self.instanceId : null,
                        })
                        return
                    }
                    if (!mod.optional || !state.interactiveTargets || ctx.chosenOption === destLabel) {
                        const rest = zone.cardIds.filter((id) => !matching.includes(id))
                        if (rest.length > 0) {
                            state.players[zone.pid].trashCards.push(...rest)
                            action.keywordResolvedRecord?.trashedCardIds.push(...rest)
                            log(state, `${state.players[zone.pid].name}は残り${rest.length}枚をトラッシュに置いた。`)
                            notifyCardsPutToTrashByEffect(state, zone.pid, rest.map((cardId) => ({ cardId, from: "revealed" as const })))
                        }
                        zone.cardIds = matching
                        // 置き換えが起きたら「もう1度」を包みへ報告する（判定は keywordRepeatAfter。
                        // もう1度の発揮の中では repeatDone が付いていて、さらに起きない）
                        if (mod.thenRepeat && !action.repeatDone) {
                            noteKeywordThenRepeat(state, owner, action.keyword, self?.instanceId, {
                                sourceInstanceId: found.src.instanceId,
                                sourceCardId: found.src.cardId,
                            })
                        }
                        ctx.resolve({ type: "revealRest", destPid: zone.pid, rest: mod.dest, ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}) })
                        return
                    }
                }
            }
        }
        ctx.resolve({ type: "revealRest", destPid: zone.pid, rest: dest, ...(action.orderBy !== undefined ? { orderBy: action.orderBy } : {}), ...("openedBurstDiscard" in action && action.openedBurstDiscard ? { openedBurstDiscard: true as const } : {}), ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}) })
        return
    }
    if (dest === "deckTop" || dest === "deckTopOrBottom") return
    // G47-4（BS47-030/032・Q7575）：創界神【神技】のオープン召喚と openedBy(withSkillSummon) の同時宣言・同時召喚
    if (isSummonMove(action) && tryGrandwalkerSkillOpenSummon(ctx, action, zone)) return
    // 【フレンド】/【増食】の召喚の選択（#1563）：条件の判定はオープン中のコストの扱い
    // （openedBy costAs・keywordRevealCostAs）を通し、オープンしたカード自身の option 節を
    // 同じ場面の選択肢に足す。どのキーワードかは summonedBy で運ぶ
    const keyword = isSummonMove(action) && action.count === 1 && (action.summonedBy === "friend" || action.summonedBy === "zoushoku") ? action.summonedBy : undefined
    const revealCtx = { ownerPid: owner, zonePid: zone.pid, source: self }
    let revealCostDeltas: Record<number, number> | undefined = isSummonMove(action) ? action.revealCostDeltas : undefined
    let chosenOptionForMove = ctx.chosenOption
    if (keyword !== undefined && isSummonMove(action)) {
        const mod = resolveKeywordRevealCostMod(ctx, action, zone, keyword, revealCtx)
        if (mod.suspended) return
        action = mod.action
        revealCostDeltas = mod.action.revealCostDeltas
        if (mod.consumedOption) chosenOptionForMove = undefined
    }
    const applyOne = (cardId: string, hostId?: string, hostAsked?: true, override?: { dest: "hand" | "summon" | "placeNexus" | "trash"; exhausted?: true }): EffectAction => ({
        type: "revealApplyOne",
        cardId,
        srcPid: zone.pid,
        ...(hostId !== undefined ? { braveTargetInstanceId: hostId } : {}),
        // 合体先を聞いたあとなら、その答えを入口のゲートへ渡して二重に聞かない（#1476）
        ...(hostAsked ? { braveChoice: hostId !== undefined ? { hostId } : ("spirit" as const) } : {}),
        // 自分の番が来るまで公開ゾーンに残す。まとめて抜くと、前のカードの選択待ちの間どのゾーンにも無いカードができる
        fromRevealed: true,
        dest: override?.dest ?? dest,
        ...(!isSummonMove(action) && action.ignoreBurstCondition ? { ignoreBurstCondition: true as const } : {}),
        ...(isSummonMove(action) && action.ignoreSummonCondition ? { ignoreSummonCondition: true as const } : {}),
        ...(isSummonMove(action) && action.tensho !== undefined ? { tensho: action.tensho } : {}),
        ...(isSummonMove(action) && action.noSummonEffects ? { noSummonEffects: true as const } : {}),
        ...(isSummonMove(action) && action.skipOnSummon ? { skipOnSummon: true as const } : {}),
        ...(isSummonMove(action) && action.skipOracle ? { skipOracle: true as const } : {}),
        ...(action.orHand ? { orHand: true as const } : {}),
        ...(isSummonMove(action) && action.returnToDeckBottomAtEndStep ? { returnToDeckBottomAtEndStep: true as const } : {}),
        ...(isSummonMove(action) && action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
        ...(isSummonMove(action) && action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}),
        // option 節の召喚は節の exhausted（疲労状態で召喚できる／記載が無ければ回復状態）が正で、
        // キーワード本体の exhausted（【フレンド】の疲労召喚）は引き継がない。
        // 本体の召喚は §4.2 H（回復状態で召喚）の修飾を通す
        ...(override !== undefined ? (override.exhausted ? { exhausted: true as const } : {}) : isSummonMove(action) && summonExhaustedAfterMods(state, owner, self, action.summonedBy, action.exhausted) ? { exhausted: true as const } : {}),
        ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}),
        ...("openedBurstDiscard" in action && action.openedBurstDiscard ? { openedBurstDiscard: true as const } : {}),
        ...(override === undefined && isEffectPayPaid(action.pay) && (dest === "summon" || dest === "summonOrPlace" || dest === "placeNexus") ? { pay: action.pay } : {}),
        ...(override === undefined && isSummonMove(action) && action.asPaidOriginalCost ? { asPaidOriginalCost: true as const } : {}),
        ...declinableOf(action),
    })
    // 取り出した順に送る（途中で選択待ちになったら残りは再開スタックへ）
    const sendAll = (ids: string[], after?: EffectAction, hostId?: string, hostAsked?: true): void => {
        const together = ids.length >= 2 && (dest === "summon" || dest === "summonOrPlace")
        if (together) startSummonBatch(state)
        const frames = [...ids.map((id) => applyOne(id, hostId, hostAsked)), ...(after ? [after] : []), ...(together ? [{ type: "summonBatchFlush" } as const] : [])]
        resolveInOrder(state, frames, {
            resolve: (a) => ctx.resolve(a),
            frame: (a) => ({ kind: "action" as const, selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: a }),
        })
    }
    // コストを支払う召喚・配置は、リザーブとフィールドのコアで払えるカードに限る（支払い方は revealApplyOne が置くコアの待ちで聞く）。公開中の札はデッキ出どころ（F2）
    const payable = (id: string, pay: MoveCards["pay"] = action.pay): boolean => {
        if (dest !== "summon" && dest !== "summonOrPlace" && dest !== "placeNexus") return true
        if (!isEffectPayPaid(pay)) return true
        const card = getCard(id)
        const srcColors = ctx.srcColors ?? (self ? getCard(self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
        const deckSupp = card.type !== "nexus" ? suppressionContextFromEffect(owner, isEffectPayPaid(pay), card, undefined, state.currentEffectSource) : undefined
        const { cost } = resolveEffectPay(state, owner, card, pay, card.type !== "nexus" ? { fromHand: false, origin: "deck", effectSummon: true, effectSourceColors: srcColors, summonSuppression: deckSupp } : { fromHand: false, origin: "deck", effectSummon: false, summonSuppression: undefined })
        return summonPayPlan(state, owner, summonMinCores(state, owner, card) + cost + summonVoidToll(state, card, owner, deckSupp), false, false, undefined, summonMinCores(state, owner, card)) !== null
    }
    // 召喚を禁じられているカード（コストを支払わなければ召喚できない等）は対象にできない＝候補に入れず、残りのカードとして後の手順へ回る
    // F46-4（Q22903・Q25602・Q25604）：ブレイヴカードとしても扱うネクサス/マジックは、本来の種別で召喚・配置可否を判定する
    const summonable = (id: string, pay: MoveCards["pay"] = action.pay): boolean => {
        if (action.dest !== "summon" && action.dest !== "summonOrPlace") return true
        const t = getCard(id).type
        if (action.dest === "summon" && t !== "spirit" && t !== "brave" && t !== "ultimate") return false
        if (action.dest === "summonOrPlace" && t === "magic") return false
        if (t !== "spirit" && t !== "brave" && t !== "ultimate") return true
        return summonDenial(state, { pid: owner, cardId: id, from: "revealed", cause: "effect", ...(isEffectPayPaid(pay) ? { paid: true as const } : {}), ...(isSummonMove(action) && action.ignoreSummonCondition ? { ignoreCondition: true as const } : {}) }) === null
    }
    // コストを支払わずに配置する効果では、コストを支払わなければ配置できないネクサス（noFreeSummon）は対象にできない
    const placeable = (id: string): boolean => (dest !== "placeNexus" && dest !== "summonOrPlace") || placeDenial(id, isPaidMove(action)) === null
    const revealCardCost = (id: string, i: number): number | number[] | undefined => {
        if (keyword === undefined) return zoneCardCostAs(state, zone.pid, getCard(id), "deck")
        const base = keywordRevealCost(state, id, keyword, revealCtx)
        const delta = revealCostDeltas?.[i]
        if (delta === undefined) return base
        return Array.isArray(base) ? base.map((n) => Math.max(0, n + delta)) : Math.max(0, (base ?? getCard(id).cost) + delta)
    }
    const friendPick = keyword === "friend" ? friendCostOverridePick(state, owner, self, action.pick) : action.pick
    const candidates = (pay: MoveCards["pay"] = action.pay): number[] => zone.cardIds.map((id, i) => ({ id, i })).filter((x) => !cardSelfImmuneInZone(state, zone.pid, x.id, "revealed", owner) && matchesPick(x.id, friendPick, revealCardCost(x.id, x.i), ctx.sourceCardId, state, zone.pid, self, "revealed") && payable(x.id, pay) && summonable(x.id, pay) && placeable(x.id) && (!action.unlessSameNameOnField || !sameNameOnField(state, owner, x.id)) && (action.costBudget === undefined || zoneCardCost(state, action, zone.pid, x.id) <= action.costBudget)).map((x) => x.i)
    // 1枚を送る。効果で召喚するブレイヴは合体先を選べる（BRAVE.md §12.6）。非対話はスピリット状態。
    // 再開（combineIndex）は選んだ位置のカードを、合体先（無ければスピリット状態）で送る
    const sendPicked = (i: number, hostId?: string, doneBase?: string[]): void => {
        const id = zone.cardIds[i]
        if (id === undefined) return
        const left = typeof action.count === "number" ? action.count - 1 : 0
        const nextBudget = action.costBudget !== undefined ? { costBudget: action.costBudget - zoneCardCost(state, action, zone.pid, id) } : {}
        // count:"all" の1枚ずつ送る経路（done あり）は、送った分を積んで同じ手順へ戻る
        const done = doneBase ?? action.done
        const afterOf = (rest: MoveCards): MoveCards | undefined =>
            action.count === "all" && done !== undefined ? { ...rest, ...nextBudget, done: [...done, id] } : left > 0 ? { ...rest, ...nextBudget, count: left, upTo: true as const, done: [...(done ?? []), id] } : undefined
        if (isSummonMove(action)) {
            const { combineIndex: _c, asked: _asked, ...rest } = action
            const { hosts, excludedAll } = hostId === undefined && action.combineIndex === undefined && getCard(id).type === "brave" && state.interactiveTargets ? directCombineHosts(state, owner, id, action) : { hosts: [], excludedAll: false }
            if (hosts.length > 0) {
                noteBraveHostChoice(owner, id)
                suspend(state, {
                    pid: owner,
                    kind: "target",
                    prompt: `${sourceName}：${getCard(id).name}を合体させるスピリットを選んでください（選ばない場合は単体で召喚します）`,
                    candidates: hosts,
                    optional: true,
                    resolveOnSkip: true,
                    action: { ...rest, combineIndex: i, ...(done !== undefined ? { done } : {}) },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            // combineIndex 付きの再開、または noDirectCombineToBatch で合体先候補が0になったときは選択済み（スピリット状態）として送る
            if (excludedAll) noteBraveHostChoice(owner, id)
            if (action.count !== "all") recordMoved(state, [...(done ?? []), id])
            sendAll([id], afterOf(rest), hostId, action.combineIndex !== undefined || excludedAll ? true : undefined)
            return
        }
        const { asked: _asked, ...rest } = action
        if (action.count !== "all") recordMoved(state, [...(done ?? []), id])
        sendAll([id], afterOf(rest), hostId)
    }
    if (isSummonMove(action) && action.combineIndex !== undefined) {
        sendPicked(action.combineIndex, ctx.targetInstanceId)
        return
    }
    if (chosenCardIndex !== undefined) {
        sendPicked(chosenCardIndex)
        return
    }
    // BSC33-052-1：【フレンド】の「コストを支払わずに」を有償に変更できる間は、
    // オープンしたカードを選ぶ前に変更するか聞く（#2156 回答）。変更側で召喚できる候補が
    // 無い（払えない・候補が無い）ときは聞かず無償のまま。非対話（AI）は変更しない。
    // 他の効果の無償召喚（summonedBy が friend でないもの）では聞かない
    if (state.interactiveTargets && keyword === "friend" && isSummonMove(action) && action.pay === "free" && action.keywordPayRewriteDecided === undefined) {
        const rewrite = keywordSummonPayRewrite(state, owner, "friend")
        if (rewrite !== null && candidates(rewrite.pay).length > 0) {
            // count/countCounter/costBudget の判別共用体は spread で枝が保てないので MoveCards として渡す（他の再開箇所と同じ）
            const rewritten = { ...action, pay: rewrite.pay, keywordPayRewriteDecided: true as const } as MoveCards
            const original = { ...action, keywordPayRewriteDecided: true as const } as MoveCards
            if (askKeywordSummonPayRewrite(state, owner, self, "friend", rewritten, original)) return
        }
    }
    if (isSummonMove(action) && action.perCardDests !== undefined) {
        runMoveFromRevealedPerCardDests(ctx, { ...action, perCardDests: action.perCardDests }, zone, chosenOptionForMove, revealCardCost, summonable, payable, applyOne)
        return
    }
    const cands = candidates()
    if (cands.length === 0 && zone.taken === undefined) zone.noMatch = true
    // 【フレンド】/【増食】でオープンされたカード自身の option 節（#1563）：キーワードの条件を
    // 満たさなくても選べ、使う人がキーワードの召喚とどちらかを選ぶ（Q12073・Q12076）。
    // 【増食】では条件に合うほかのカード1枚と同時に召喚する（Q5951）
    if (keyword !== undefined) {
        type Send = { index: number; dest: "hand" | "summon" | "placeNexus"; exhausted?: true; entry?: OpenedByEntry }
        const optionSends: Send[] = []
        zone.cardIds.forEach((id, i) => {
            for (const entry of openedByEntries(state, id, keyword, revealCtx)) {
                if (entry.timing !== "option") continue
                // 召喚・配置できないカードは選択肢に出さない（条件召喚の候補と同じ門）
                if (entry.dest === "summon" && !summonable(id)) continue
                if (entry.dest === "placeNexus" && placeDenial(id, false) !== null) continue
                optionSends.push({ index: i, dest: entry.dest, ...(entry.exhausted ? { exhausted: true as const } : {}), entry })
            }
        })
        if (optionSends.length > 0) {
            const conditionSends: Send[] = cands.map((i) => ({ index: i, dest: "summon" as const }))
            const sendLabel = (s: Send): string => {
                const name = getCard(zone.cardIds[s.index]!).name
                return s.dest === "hand" ? `${name}を手札に加える` : s.dest === "placeNexus" ? `${name}を配置する` : `${name}を召喚する`
            }
            type Choice = { label: string; sends: Send[] }
            const choices: Choice[] = []
            if (keyword === "zoushoku") {
                for (const o of optionSends)
                    for (const c of conditionSends)
                        if (c.index !== o.index) choices.push({ label: `${sendLabel(o)}＋${sendLabel(c)}（同時）`, sends: [o, c] })
            }
            for (const o of optionSends) choices.push({ label: sendLabel(o), sends: [o] })
            for (const c of conditionSends) {
                // option と同じカード・同じ行き先・同じ疲労状態の重複は出さない
                // （疲労の有無が違う召喚は別の選択肢として残す）
                const keywordExhausted = isSummonMove(action) && action.exhausted === true
                if (optionSends.some((o) => o.index === c.index && o.dest === c.dest && (o.exhausted === true) === keywordExhausted)) continue
                choices.push({ label: sendLabel(c), sends: [c] })
            }
            // 同名カードが複数オープンされたときのラベル重複を一意にする（答えはラベルで照合する）
            const seen = new Map<string, number>()
            for (const choice of choices) {
                const n = (seen.get(choice.label) ?? 0) + 1
                seen.set(choice.label, n)
                if (n >= 2) choice.label = `${choice.label}（${n}）`
            }
            const runChoice = (choice: Choice): void => {
                for (const s of choice.sends) if (s.entry !== undefined) noteCoverage(s.entry, "openedBy")
                const frames = choice.sends.map((s) =>
                    s.entry !== undefined
                        ? applyOne(zone.cardIds[s.index]!, undefined, undefined, { dest: s.dest, ...(s.exhausted ? { exhausted: true as const } : {}) })
                        : applyOne(zone.cardIds[s.index]!),
                )
                const together = frames.length >= 2
                if (together) startSummonBatch(state)
                resolveInOrder(state, [...frames, ...(together ? [{ type: "summonBatchFlush" } as const] : [])], {
                    resolve: (a) => ctx.resolve(a),
                    frame: (a) => ({ kind: "action" as const, selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: a }),
                })
            }
            if (chosenOptionForMove !== undefined) {
                const choice = choices.find((c) => c.label === chosenOptionForMove)
                if (choice !== undefined) {
                    runChoice(choice)
                    return
                }
                // 想定外の答え（ラベルが再現できない）は無言で別の処理に回さず止める
                log(state, `${sourceName}：オープンしたカードの選択を再現できなかった。`)
                return
            }
            if (state.interactiveTargets && (choices.length >= 2 || action.optional === true)) {
                suspend(state, {
                    pid: owner,
                    kind: "option",
                    prompt: `${sourceName}：オープンしたカードの扱いを選んでください`,
                    candidates: [],
                    options: choices.map((c) => c.label),
                    optionCards: choices.map((c) => {
                        if (c.sends.length > 1) return null
                        const { index, dest } = c.sends[0]!
                        return { cardId: zone.cardIds[index]!, zone: "reveal" as const, note: dest === "hand" ? "手札に加える" : dest === "placeNexus" ? "配置する" : "召喚する" }
                    }),
                    optional: action.optional === true,
                    action,
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            // 非対話の自動選択：同時（増食）＞option の召喚・配置＞条件召喚＞option の手札。
            // 条件召喚できるカード自身の手札 option より条件召喚を優先する決定的な簡略化
            const auto =
                choices.find((c) => c.sends.length >= 2) ??
                choices.find((c) => c.sends[0]!.entry !== undefined && c.sends[0]!.dest !== "hand") ??
                choices.find((c) => c.sends[0]!.entry === undefined) ??
                choices[0]!
            runChoice(auto)
            return
        }
    }
    // count:"all" を1枚ずつ送る経路の終わり（候補が尽きた／「好きなだけ」で選ばずに終えた）。
    // 動かした分を記録し、同時召喚の召喚時効果をここでまとめて発揮する
    if (action.count === "all" && action.done !== undefined && (action.asked === true || cands.length === 0)) {
        recordMoved(state, action.done)
        // 同時召喚バッチの発揮は召喚系だけ。手札行き等で外側のバッチを途中で発揮しない（#1469）
        if ((dest === "summon" || dest === "summonOrPlace") && action.done.length > 0 && state.summonBatch !== undefined) flushSummonBatch(state, owner)
        return
    }
    // オープン中から動かした枚数も記録する（「その中の〜1枚につき」が revealOpen の記録＝オープンした全枚数を拾わないように）
    const handCapRem = dest === "hand" ? handGainCapRemaining(state, { pid: owner, from: "revealed", cause: "effect", srcType: ctx.srcType }) : undefined
    if (cands.length === 0 || (typeof action.count === "number" && action.count <= 0) || handCapRem === 0) {
        recordMoved(state, action.done ?? [])
        return
    }
    if (dest === "tegamoto" && "fillTo" in action && action.fillTo !== undefined) {
        const room = Math.max(0, action.fillTo - state.players[owner].tegamoto.length)
        if (room <= 0) {
            recordMoved(state, action.done ?? [])
            return
        }
        // 空きが候補枚数以上：対象すべてを置くか、1枚も置かないか（Q26796：一部だけ置くことはできない）
        if (cands.length <= room) {
            if (action.optional === true && state.interactiveTargets && action.asked !== true) {
                recordMoved(state, [])
                suspend(state, {
                    pid: owner,
                    kind: "option",
                    prompt: `${sourceName}：オープンした対象${cands.length}枚すべてを手元に置きますか？`,
                    candidates: [],
                    options: ["手元に置く"],
                    optional: true,
                    confirm: true,
                    action: { ...action, asked: true },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            const ids = cands.map((i) => zone.cardIds[i]!)
            recordMoved(state, ids)
            sendAll(ids)
            return
        }
        // 空きが候補枚数未満：空き枚数（room 枚）だけ選んで手元に置く（または1枚も置かない）
        if (state.interactiveTargets) {
            if (action.optional === true && action.asked !== true && (action.done ?? []).length === 0) {
                recordMoved(state, [])
                suspend(state, {
                    pid: owner,
                    kind: "option",
                    prompt: `${sourceName}：手元が${action.fillTo}枚になるまで（${room}枚）手元に置きますか？`,
                    candidates: [],
                    options: ["手元に置く"],
                    optional: true,
                    confirm: true,
                    action: { ...action, asked: true },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            suspend(state, {
                pid: owner,
                kind: "card",
                prompt: `${sourceName}：手元に置くカードを選んでください（あと${room}枚）`,
                candidates: [],
                cardZone: "reveal",
                cardIndices: cands,
                optional: false,
                action: { ...action, count: room, asked: true },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        const take = cands.slice(0, room)
        const ids = take.map((i) => zone.cardIds[i]!)
        recordMoved(state, ids)
        sendAll(ids)
        return
    }
    if (action.count === "all" && (handCapRem === undefined || cands.length <= handCapRem || (dest === "hand" && zone.declaredSummons !== undefined && zone.declaredSummons.length > 0))) {
        // オープン時に召喚宣言されたカード（openedBy sourceName timing:"onHandReturn"。BS38-002・006。Q6095・Q6105）は、
        // 手札に加えるタイミングで手札に加えずコストを支払わずに召喚し、残りを手札に加える
        if (dest === "hand" && zone.declaredSummons !== undefined && zone.declaredSummons.length > 0) {
            const declaredMap = new Map(zone.declaredSummons.map((d) => [d.index, d]))
            delete zone.declaredSummons
            const handIds: string[] = []
            const summonItems: { cardId: string; exhausted?: true }[] = []
            for (const i of cands) {
                const cid = zone.cardIds[i]!
                const decl = declaredMap.get(i)
                if (decl !== undefined) {
                    summonItems.push({ cardId: cid, ...(decl.exhausted ? { exhausted: true as const } : {}) })
                } else {
                    handIds.push(cid)
                }
            }
            recordMoved(state, handIds)
            const handFrames = handIds.map((id) => applyOne(id))
            const summonFrames = summonItems.map((s) =>
                applyOne(s.cardId, undefined, undefined, { dest: "summon", ...(s.exhausted ? { exhausted: true as const } : {}) }),
            )
            const together = summonFrames.length >= 2
            if (together) startSummonBatch(state)
            const cleanup: EffectAction[] = action.pick === undefined ? [{ type: "revealRest", destPid: zone.pid, rest: "hand", ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}) }] : []
            resolveInOrder(state, [...handFrames, ...summonFrames, ...(together ? [{ type: "summonBatchFlush" } as const] : []), ...cleanup], {
                resolve: (a) => ctx.resolve(a),
                frame: (a) => ({ kind: "action" as const, selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: a }),
            })
            return
        }
        let ids = cands.map((i) => zone.cardIds[i]!)
        if (action.costBudget !== undefined && !state.interactiveTargets) {
            let remaining = action.costBudget
            const pickedIdx: number[] = []
            for (;;) {
                const best = cands
                    .filter((i) => !pickedIdx.includes(i) && zoneCardCost(state, action, zone.pid, zone.cardIds[i]!) <= remaining)
                    .reduce<number | undefined>((b, i) => (b === undefined || zoneCardCost(state, action, zone.pid, zone.cardIds[i]!) > zoneCardCost(state, action, zone.pid, zone.cardIds[b]!) ? i : b), undefined)
                if (best === undefined) break
                pickedIdx.push(best)
                remaining -= zoneCardCost(state, action, zone.pid, zone.cardIds[best]!)
            }
            ids = pickedIdx.map((i) => zone.cardIds[i]!)
        }
        if (action.pick?.distinctNames === true) {
            const seen = new Set<string>()
            ids = ids.filter((id) => {
                const name = getCard(id).name
                if (seen.has(name)) return false
                seen.add(name)
                return true
            })
        }
        // askAll（BS28-034）：召喚できる候補が1枚以上あるときだけ、まとめて召喚する前に1回聞く。
        // 断れば1体も召喚せず、カードは公開ゾーンに残って次の「残りすべてを破棄」の対象になる。非対話は全召喚
        if (isSummonMove(action) && action.askAll === true && state.interactiveTargets && ids.length > 0) {
            const { askAll: _askAll, ...confirmed } = action
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：公開中のカードを召喚しますか？`,
                candidates: [],
                options: ["召喚する"],
                optional: true,
                confirm: true,
                action: confirmed,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        // 対話の「好きなだけ」（upTo、行き先不問。#1469）、召喚で候補にブレイヴがいる場合、
        // および1枚ごとにコストを支払う召喚・配置（途中で払えなくなったら残りを公開ゾーンに残す）は1枚ずつ送る。
        // 送った分は done に積んで同じ手順へ戻り、終わりに記録と（召喚系は）同時召喚の発揮をまとめる
        const sequential =
            (isPaidMove(action) && (dest === "summon" || dest === "summonOrPlace" || dest === "placeNexus")) ||
            (state.interactiveTargets &&
                (action.upTo === true ||
                    action.costBudget !== undefined ||
                    ((dest === "summon" || dest === "summonOrPlace") && ids.some((id) => getCard(id).type === "brave"))))
        if (sequential) {
            const done = action.done ?? []
            if ((dest === "summon" || dest === "summonOrPlace") && done.length === 0 && ids.length >= 2) startSummonBatch(state)
            // distinctNames：既に送ったカードと同名の候補は選べない
            const doneNames = new Set(done.map((id) => getCard(id).name))
            const seenNames = new Set<string>()
            const pickable = cands.filter((i) => {
                const name = getCard(zone.cardIds[i]!).name
                if (action.pick?.distinctNames === true && (doneNames.has(name) || seenNames.has(name))) return false
                seenNames.add(name)
                return true
            })
            if (pickable.length === 0) {
                recordMoved(state, done)
                if ((dest === "summon" || dest === "summonOrPlace") && done.length > 0 && state.summonBatch !== undefined) flushSummonBatch(state, owner)
                return
            }
            if (state.interactiveTargets && (action.upTo === true || action.costBudget !== undefined)) {
                suspend(state, {
                    pid: owner,
                    kind: "card",
                    prompt:
                        action.costBudget !== undefined
                            ? `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください（残りコスト${action.costBudget}まで。選ばずに終えることもできる）`
                            : `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください（好きなだけ。選ばずに終えることもできる）`,
                    candidates: [],
                    cardZone: "reveal",
                    cardIndices: pickable,
                    optional: true,
                    resolveOnSkip: true,
                    action: { ...action, done, asked: true },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            sendPicked(pickable[0]!, undefined, done)
            return
        }
        recordMoved(state, ids)
        sendAll(ids)
        return
    }
    const n = Math.min(action.count === "all" ? cands.length : (action.count ?? 1), handCapRem ?? Infinity)
    if (state.interactiveTargets) {
        // 2枚以上は「Nまで」（選ばずに終えられる。続きの選択も upTo を引き継ぐ）。1枚は「できる」なら候補1枚でも聞く
        const optional = (action.count !== "all" && n >= 2) || action.upTo === true || action.optional === true
        if (cands.length >= 2 || optional) {
            // 選ばずに終えたとき、後段の cond.last が revealOpen の記録（オープンした全枚数）を「動かしたカード」と読まないように、動かした分だけにする
            recordMoved(state, action.done ?? [])
            suspend(state, {
                pid: owner,
                kind: "card",
                prompt: n >= 2 || action.upTo ? `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください（あと${n}枚まで。選ばずに終えることもできる）` : `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください`,
                candidates: [],
                cardZone: "reveal",
                cardIndices: cands,
                optional,
                ...(optional && n < 2 && !action.upTo ? skipLabelOf(action) : {}),
                action: n !== action.count ? ({ ...action, count: n } as MoveCards) : action,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
    }
    if (n >= 2) {
        if (isPaidMove(action) && (dest === "summon" || dest === "summonOrPlace" || dest === "placeNexus")) {
            sendPicked(cands[0]!)
            return
        }
        const take = cands.slice(0, n)
        const ids = take.map((i) => zone.cardIds[i]!)
        recordMoved(state, ids)
        sendAll(ids)
        return
    }
    let best = cands[0]!
    for (const i of cands) if (getCard(zone.cardIds[i]!).cost > getCard(zone.cardIds[best]!).cost) best = i
    sendPicked(best)
}

// combineToEach：ホストごとに別のブレイヴを選び、全員ぶん決めてから同時に直接合体で召喚する。
// 選び途中の組は action.combinePairs に持つ。デッキは選び終えるまで動かさないので deckIdx は再開しても有効。
// 選ぶのをやめると、そのホストには付けず（action.combineSkipped で運ぶ）次のホストへ進む。選べた組だけを召喚する（「合体させるだけ」）
function moveCombineToEach(ctx: ActionCtx, action: MoveCardsSummonAction): void {
    const { state, owner, self, sourceName, chosenCardIndex } = ctx
    const deck = state.players[owner].deck
    const filter = action.combineToEach!.filter as unknown as ResolvedTargetFilter
    let pairs = action.combinePairs ?? []
    let skipped = action.combineSkipped ?? []
    function candidatesFor(hostId: string, taken: { deckIdx: number }[]): number[] {
        return deck
            .map((id, i) => ({ id, i }))
            .filter((x) => !taken.some((t) => t.deckIdx === x.i) && braveCombineCandidates(state, owner, x.id).includes(hostId) && summonDenial(state, { pid: owner, cardId: x.id, from: "deck", cause: "effect" }) === null)
            .map((x) => x.i)
    }
    // 組になっていないホストのうち、最初の「選べるブレイヴがあるもの」
    function nextHost(taken: { hostId: string; deckIdx: number }[]): { hostId: string; cands: number[] } | undefined {
        for (const sp of state.players[owner].field.spirits) {
            if (skipped.includes(sp.instanceId) || taken.some((t) => t.hostId === sp.instanceId) || !matchesTarget(state, owner, sp, filter, self?.instanceId)) continue
            const cands = candidatesFor(sp.instanceId, taken)
            if (cands.length > 0) return { hostId: sp.instanceId, cands }
        }
        return undefined
    }
    function finish(done: { hostId: string; deckIdx: number }[]): void {
        const ids = done.map((p) => deck[p.deckIdx]!)
        recordMoved(state, ids)
        if (done.length === 0) {
            log(state, `${sourceName}：合体させるブレイヴがなかった。`)
            return
        }
        delete state.summonSurchargePaid
        if (done.length >= 2) startSummonBatch(state)
        // 合体先はホストごとに選んだ（選ばないホストには付けない）ので、入口のゲートは素通りする（#1476）
        for (const id of ids) noteBraveHostChoice(owner, id)
        const frames: EffectAction[] = [
            ...done.map((p, k) => ({ type: "revealApplyOne", cardId: ids[k]!, srcPid: owner, fromDeck: true, dest: "summon", braveTargetInstanceId: p.hostId, braveChoice: { hostId: p.hostId }, ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}), ...(summonExhaustedAfterMods(state, owner, self, action.summonedBy, action.exhausted) ? { exhausted: true as const } : {}), ...(action.keywordResolvedRecord ? { keywordResolvedRecord: action.keywordResolvedRecord } : {}) }) as EffectAction),
            ...(done.length >= 2 ? [{ type: "summonBatchFlush" } as EffectAction] : []),
        ]
        resolveInOrder(state, frames, {
            resolve: (a) => ctx.resolve(a),
            frame: (a) => ({ kind: "action" as const, selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: a }),
        })
    }
    if (chosenCardIndex !== undefined) {
        const host = nextHost(pairs)
        if (host) pairs = [...pairs, { hostId: host.hostId, deckIdx: chosenCardIndex }]
    } else if (action.asked) {
        const host = nextHost(pairs)
        if (host) skipped = [...skipped, host.hostId]
    }
    for (;;) {
        const host = nextHost(pairs)
        if (!host) {
            finish(pairs)
            return
        }
        if (state.interactiveTargets) {
            const { asked: _a, ...rest } = action
            const hostName = getCard(battlers(state.players[owner]).find((s) => s.instanceId === host.hostId)!.cardId).name
            suspend(state, {
                pid: owner,
                kind: "card",
                prompt: `${sourceName}：${hostName}に合体させるブレイヴを選んでください（選ばない場合はこのスピリットには付けず次へ進みます）`,
                candidates: [],
                cardZone: "deck",
                cardOwner: owner,
                cardIndices: host.cands,
                optional: true,
                resolveOnSkip: true,
                action: { ...rest, combinePairs: pairs, combineSkipped: skipped, asked: true },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        pairs = [...pairs, { hostId: host.hostId, deckIdx: host.cands[0]! }]
    }
}

// ⚠️ 選び終わるまでゾーンから抜かない（インデックスで控える）。途中で抜くと「どのゾーンにも無いカード」ができ、保存則の検査に引っかかる。
// 「count枚まで」でも upTo が無ければ途中でやめられず、候補が尽きるか count 枚まで選ばせる。
// upTo 指定時は0〜count枚を選べる（2026-09-28ユーザー決定。途中で1枚も選ばずに終えられる）
const moveCardsHandler: ActionHandler<"moveCards"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, chosenCardIndex, chosenOption } = ctx
    // 召喚の枝は EffectPay（fieldCoresOnly 除く）を明示で読む（省略・想定外を無償へ倒さない）
    if (isSummonMove(action) && (!isValidEffectPay(action.pay) || action.pay === "fieldCoresOnly")) {
        const msg = `moveCards(${action.dest}): 想定外の pay (${JSON.stringify(action.pay)})`
        if (process.env.NODE_ENV === "production") {
            log(state, msg)
            return
        }
        throw new Error(msg)
    }
    if (action.dest === "placeNexus" && action.pay !== undefined && !isValidEffectPay(action.pay)) {
        const msg = `moveCards(placeNexus): 想定外の pay (${JSON.stringify(action.pay)})`
        if (process.env.NODE_ENV === "production") {
            log(state, msg)
            return
        }
        throw new Error(msg)
    }
    // F19（BSC18-008・026）：フィールドに残っているマジックから。alsoFrom:"trash" ならトラッシュとどちらから選ぶかを先に聞き、
    // トラッシュを選んだら from:"trash" の通常の経路へ入り直す（手札＋トラッシュの alsoFrom と同じ形）
    if (action.from === "fieldMagic") {
        moveFromFieldOrTrash(ctx, action)
        return
    }
    // 承認後の再入は ask を外した同じ action で来るので二度聞かない。断ると確認の解決側が再開スタックの次の手順へ進む
    if (action.ask && state.interactiveTargets && chosenCardIndex === undefined && candidatesForAsk(ctx, action)) {
        const { ask: _ask, ...confirmed } = action
        // requestActivationConfirm は moveCardsPayable（revealed を数えない）で不発扱いにするので、同じ形の確認を直接出す
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：${destVerb(action.dest, action.from).endsWith("する") ? `${destVerb(action.dest, action.from).slice(0, -2)}しますか` : `${destVerb(action.dest, action.from)}か`}？`,
            candidates: [],
            options: [destVerb(action.dest, action.from)],
            optional: true,
            confirm: true,
            action: confirmed,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }
    if (isSummonMove(action) && action.combineToEach) {
        moveCombineToEach(ctx, action)
        return
    }
    if ((isSummonMove(action) || action.dest === "hand") && (("picks" in action && action.picks !== undefined) || ("picksQueue" in action && action.picksQueue !== undefined))) {
        const { picks: _p, picksOptional: _po, ...rest } = action
        const candsForPick = (p: CardPick, pendingZone?: "hand" | "trash" | "tegamoto"): number[] => {
            if (action.from === "revealed") {
                const zone = state.revealedCards
                if (!zone) return []
                return zone.cardIds
                    .map((id, i) => ({ id, i }))
                    .filter((x) => matchesPick(x.id, p, zoneCardCostAs(state, zone.pid, getCard(x.id), "deck"), ctx.sourceCardId, state, zone.pid, self, "revealed"))
                    .map((x) => x.i)
            }
            return moveCardCandidates(state, owner, { ...rest, pick: p, ...(pendingZone !== undefined ? { pendingZone } : {}) } as MoveCards, ctx.targetInstanceId, ctx.sourceCardId ?? self?.cardId, self)
        }
        moveWithPicks(ctx, action, candsForPick)
        return
    }
    if (action.from === "revealed") {
        moveRevealed(ctx, action)
        return
    }
    // F8①（BS29-062-1）：alsoFrom＝from と alsoFrom のどちらからも選ぶ（手本 deployNexus。
    // 手札／トラッシュ、手元／トラッシュ＝BS37-018。#1514）。
    // pendingZone が未設定のうちにゾーンを決め、pendingZone を付けて入り直す。両方空なら通常の
    // 対象なしログへ（pendingZone を from にして下へ進む）。対話＋両方ありはゾーンを先に聞く。
    // 片方だけならそのゾーン。非対話は from 優先・なければ alsoFrom
    if (action.alsoFrom !== undefined && action.pendingZone === undefined) {
        const zones = [action.from, action.alsoFrom] as readonly ["hand" | "trash" | "tegamoto" | "burst" | "fieldMagic", "hand" | "trash" | "tegamoto" | "burst" | "fieldMagic"]
        // 手元・バースト・フィールドマジックを含む召喚・破棄（BS42-021-2・BS42-X05-3・BS48-049）は、
        // ゾーンを先に聞かず、置き場名つきの同じ候補一覧で1枚選ばせる。既存の alsoFrom は従来どおりゾーン先行
        if ((zones.includes("tegamoto") || zones.includes("burst") || zones.includes("fieldMagic")) && (action.dest === "summon" || action.dest === "trash") && (!action.asked || chosenOption !== undefined)) {
            const zonePid = action.side === "opponent" ? opp : owner
            if (chosenOption !== undefined && action.alsoFromCandidateKeys !== undefined) {
                const n = Number(/^(\d+)\./.exec(chosenOption)?.[1] ?? "0")
                const [zoneName, indexText, cardId] = action.alsoFromCandidateKeys[n - 1]?.split(":") ?? []
                const zone = zones.find((z) => z === zoneName)
                const { asked: _a, alsoFromCandidateKeys: _k, ...rest } = action
                if (zone === "fieldMagic") {
                    if (!trashFieldMagicStep(ctx, zonePid, indexText, cardId, rest as MoveCards, carry(ctx))) ctx.resolve({ ...rest, pendingZone: zones[0], asked: true } as MoveCards, { ...carry(ctx), chosenOption: undefined, chosenCardIndex: undefined })
                    return
                }
                const index = Number(indexText)
                if (zone === undefined || !Number.isInteger(index) || zoneOf(state.players[zonePid], zone)[index] !== cardId) {
                    ctx.resolve({ ...rest, pendingZone: zones[0], asked: true } as MoveCards, { ...carry(ctx), chosenOption: undefined, chosenCardIndex: undefined })
                    return
                }
                ctx.resolve({ ...rest, pendingZone: zone } as MoveCards, { ...carry(ctx), chosenOption: undefined, chosenCardIndex: index })
                return
            }
            const done = action.done ?? []
            type UnifiedEntry = { zone: "hand" | "trash" | "tegamoto" | "burst" | "fieldMagic"; index: number; instanceId: string | undefined; cardId: string }
            const rawEntries: UnifiedEntry[] = zones.flatMap<UnifiedEntry>((z) =>
                z === "fieldMagic"
                    ? fieldMagicUnifiedEntries(state, owner, action, ctx.sourceCardId ?? self?.cardId, done, (cid) => (action.costBudget === undefined || zoneCardCost(state, { ...action, pendingZone: "fieldMagic" } as MoveCards, zonePid, cid) <= action.costBudget) && (action.pick?.distinctColors !== true || distinctColorsAssignable([...done, cid])))
                    : z === "hand" && action.dest === "trash" && !canDiscardHand(state, zonePid)
                      ? []
                      : moveCardCandidates(state, owner, { ...action, pendingZone: z } as MoveCards, ctx.targetInstanceId, ctx.sourceCardId ?? self?.cardId, self)
                            .filter((j) => {
                                const id = zoneOf(state.players[zonePid], z)[j]!
                                return (action.costBudget === undefined || zoneCardCost(state, { ...action, pendingZone: z } as MoveCards, zonePid, id) <= action.costBudget) && (action.pick?.distinctColors !== true || distinctColorsAssignable([...done, id])) && (action.pick?.distinctNames !== true || !done.some((d) => getCard(d).name === getCard(id).name)) && (action.pick?.sameCost !== true || done.length === 0 || getCard(id).cost === getCard(done[0]!).cost)
                            })
                            .map((j) => ({ zone: z, index: j, instanceId: undefined as string | undefined, cardId: zoneOf(state.players[zonePid], z)[j]! })),
            )
            const viableCosts =
                action.pick?.sameCost === true && done.length === 0 && typeof action.count === "number" && !action.upTo
                    ? sameCostViableCosts(rawEntries.map((e) => e.cardId), action.count)
                    : null
            const entries = viableCosts === null ? rawEntries : rawEntries.filter((e) => viableCosts.has(getCard(e.cardId).cost))
            if (entries.length === 0 || (action.count !== "all" && action.count !== undefined && action.count <= 0)) {
                ctx.resolve({ ...action, pendingZone: zones[0] } as MoveCards, carry(ctx))
                return
            }
            if (state.interactiveTargets) {
                const canStop = (done.length > 0 || action.count === "all") && (action.upTo === true || action.optional === true)
                suspend(state, {
                    pid: owner,
                    kind: "option",
                    prompt: `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください${canStop ? "（選ばない場合は終了します）" : ""}`,
                    candidates: [],
                    options: entries.map((e, i) => `${i + 1}. ${getCard(e.cardId).name}（${zoneLabel(e.zone)}）`),
                    optionCards: entries.map((e) => (e.zone === "hand" || e.zone === "trash" || e.zone === "tegamoto" || e.zone === "burst" ? { cardId: e.cardId, zone: e.zone } : null)),
                    optional: canStop || action.optional === true,
                    ...(canStop ? { resolveOnSkip: true as const } : {}),
                    action: { ...action, alsoFromCandidateKeys: entries.map((e) => `${e.zone}:${e.zone === "fieldMagic" ? e.instanceId : e.index}:${e.cardId}`), ...(canStop ? { asked: true as const } : {}) },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            // 非対話：破棄は末尾から。召喚は両ゾーンを通してコスト最大（同コストは from 側優先）
            if (action.dest === "trash") {
                const pick = entries[entries.length - 1]!
                const { asked: _a, alsoFromCandidateKeys: _k, ...rest } = action
                if (pick.zone === "fieldMagic" && trashFieldMagicStep(ctx, zonePid, pick.instanceId, pick.cardId, rest as MoveCards, carry(ctx))) return
                ctx.resolve({ ...rest, pendingZone: pick.zone } as MoveCards, { ...carry(ctx), chosenOption: undefined, chosenCardIndex: pick.index })
                return
            }
            // 非対話：両ゾーンを通してコスト最大（同コストは from 側優先）。払えない候補は避ける
            const pool = entries.filter((e) =>
                action.pay === "free"
                    ? canPayFreeSummonSurcharge(state, zonePid, getCard(e.cardId), 0, true, false, sourceKeepOf(self, isSummonMove(action) ? action.sourceKeepLevel : undefined), ctx.srcColors ?? (self ? getCard(self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : []), suppressionContextFromEffect(zonePid, false, getCard(e.cardId), isSummonMove(action) ? action.summonedBy : undefined, state.currentEffectSource))
                    : affordable(state, zonePid, { ...action, pendingZone: e.zone } as MoveCards, e.cardId, viaSoryo(action), self, ctx.srcColors),
            )
            const best = (pool.length > 0 ? pool : entries).reduce((b, e) => (getCard(e.cardId).cost > getCard(b.cardId).cost ? e : b))
            const { asked: _a, alsoFromCandidateKeys: _k, ...rest } = action
            ctx.resolve({ ...rest, pendingZone: best.zone } as MoveCards, { ...carry(ctx), chosenOption: undefined, chosenCardIndex: best.index })
            return
        }
        if (chosenOption !== undefined) {
            const zone = zones.find((z) => chosenOption === `${zoneLabel(z)}から選ぶ`) ?? zones[0]
            const { asked: _a, ...rest } = action
            ctx.resolve({ ...rest, pendingZone: zone } as MoveCards, carry(ctx))
            return
        }
        // 2枚目以降の場所選びをスキップした：asked のまま下へ送り、moveOneAtATime に終わりの処理をさせる
        if (action.asked) {
            ctx.resolve({ ...action, pendingZone: zones[0] } as MoveCards, carry(ctx))
            return
        }
        const cands = zones.map((z) => moveCardCandidates(state, owner, { ...action, pendingZone: z } as MoveCards, ctx.targetInstanceId, ctx.sourceCardId ?? self?.cardId, self))
        if (cands[0]!.length === 0 && cands[1]!.length === 0) {
            ctx.resolve({ ...action, pendingZone: zones[0] } as MoveCards, carry(ctx))
            return
        }
        if (state.interactiveTargets && cands[0]!.length > 0 && cands[1]!.length > 0 && (action.count === undefined || action.count === "all" || action.count > 0)) {
            const canStop = (action.done?.length ?? 0) > 0 && (action.upTo === true || action.optional === true)
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：${destVerb(action.dest, action.from)}カードを${zoneLabel(zones[0])}／${zoneLabel(zones[1])}のどちらから選びますか${canStop ? "（選ばない場合は終了します）" : ""}`,
                candidates: [],
                options: zones.map((z) => `${zoneLabel(z)}から選ぶ`),
                optional: canStop || action.optional === true,
                ...(canStop ? { resolveOnSkip: true as const } : {}),
                action: canStop ? { ...action, asked: true } : action,
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        ctx.resolve({ ...action, pendingZone: cands[0]!.length > 0 ? zones[0] : zones[1] } as MoveCards, carry(ctx))
        return
    }
    // 相手の手札を動かす効果は、手札が「相手の効果を受けない」なら発揮しない（drawDiscard の手札破棄と同じ判定。2026-11-11 監査で発見）
    if (action.from === "hand" && action.side === "opponent" && handImmuneFor(state, opp, srcType)) {
        recordMoved(state, [])
        log(state, `${sourceName}：${state.players[opp].name}の手札は効果を受けなかった。`)
        return
    }
    // BS11-065 満天の牧草地：『お互いのメインステップ』手札を破棄できない
    if (action.from === "hand" && action.dest === "trash" && !canDiscardHand(state, action.side === "opponent" ? opp : owner)) {
        recordMoved(state, [])
        log(state, `${state.players[action.side === "opponent" ? opp : owner].name}は、効果によりメインステップに手札を破棄できない。`)
        return
    }
    if (!isSummonMove(action) && action.downTo !== undefined) {
        const { downTo, ...rest } = action
        const n = state.players[action.side === "opponent" ? opp : owner].hand.length - downTo
        if (n <= 0) {
            recordMoved(state, [])
            log(state, `${sourceName}：手札は${downTo}枚以下のため発動しなかった。`)
            return
        }
        ctx.resolve({ ...rest, count: n, handDiscardModApplied: true }, carry(ctx))
        return
    }
    // 手札へ戻す禁止は、トラッシュ・デッキ・手元から手札へのとき（配置／召喚には掛からない）
    const denial = (action.from === "trash" || action.from === "deck" || action.from === "tegamoto") && action.dest === "hand" && action.alsoFrom === undefined ? handGainDenial(state, { pid: owner, from: action.from, cause: "effect", srcColors: ctx.srcColors, srcType: ctx.srcType }) : null
    if (denial) {
        log(state, `${sourceName}：${denial}ため発動しなかった。`)
        return
    }
    // countCounter：一度だけ数え、countCounter を落とした action へ入り直す（選択の再入で数え直さない）
    if (action.countCounter !== undefined) {
        const n = countedAmount(state, owner, self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType)
        if (n === 0) {
            recordMoved(state, [])
            log(state, `${sourceName}：カウントが0のため発動しなかった。`)
            return
        }
        const { countCounter: _cc, ...rest } = action
        ctx.resolve({ ...rest, count: n }, carry(ctx))
        return
    }
    // ownHandDiscardMod（BS28-071-2）：手札→トラッシュの枚数を入口で1回だけ減らし、印をつけて入り直す。
    // countCounter は上で枚数を確定して入り直すので、ここでは確定した count を減らす。count:"all"・downTo は減らさない。
    // 破棄される側が効果の持ち主のときだけ適用する（「自分の手札」）
    if (action.from === "hand" && action.dest === "trash" && typeof action.count === "number" && action.handDiscardModApplied !== true) {
        const pid = action.side === "opponent" ? opp : owner
        const mod = pid === owner ? ownHandDiscardModFor(state, owner, ctx.srcColors, srcType) : 0
        if (mod > 0) {
            const n = Math.max(0, action.count - mod)
            if (n === 0) {
                recordMoved(state, [])
                return
            }
            ctx.resolve({ ...action, count: n, handDiscardModApplied: true }, carry(ctx))
            return
        }
    }
    const zonePid = action.side === "opponent" ? opp : owner
    const player = state.players[zonePid]
    // G47-19（BS47-CP05）：デッキの上からN枚をゲームから除外する（公開ゾーン excludedCards へ）
    if (!isSummonMove(action) && action.from === "deck" && action.dest === "excluded") {
        const count = typeof action.count === "number" ? action.count : player.deck.length
        if (count <= 0 || player.deck.length === 0) {
            recordMoved(state, [])
            if (player.deck.length === 0) log(state, `${sourceName}：${player.name}のデッキがなかった。`)
            return
        }
        const n = Math.min(count, player.deck.length)
        const movedIds = player.deck.splice(0, n)
        onDeckRemoveAt(player, 0, movedIds.length)
        player.excludedCards.push(...movedIds)
        recordMoved(state, movedIds)
        const names = `「${movedIds.map((id) => getCard(id).name).join("、")}」`
        log(state, `${player.name}はデッキの上から${movedIds.length}枚（${names}）をゲームから除外した。`)
        return
    }
    // random 指定（手札→デッキ下。BS42-X04-2）：内容を見ないで無作為に選びデッキの下へ戻す（自己耐性カードは公開して手札に残す）
    if (!isSummonMove(action) && action.random === true && action.from === "hand" && action.dest === "deckBottom") {
        const count = typeof action.count === "number" ? action.count : player.hand.length
        if (count <= 0 || player.hand.length === 0) {
            recordMoved(state, [])
            if (player.hand.length === 0) log(state, `${sourceName}：${player.name}の手札がなかった。`)
            return
        }
        const pool = player.hand.map((_, j) => j)
        const pickedIdx: number[] = []
        for (let i = 0; i < count && pool.length > 0; i++) {
            const k = Math.floor(Math.random() * pool.length)
            pickedIdx.push(pool.splice(k, 1)[0]!)
        }
        const movedIds: string[] = []
        const revealedImmune: string[] = []
        for (const pick of pickedIdx.sort((a, b) => b - a)) {
            const cardId = player.hand[pick]
            if (cardId === undefined) continue
            if (zonePid !== owner && handCardSelfImmune(state, zonePid, cardId)) {
                revealedImmune.push(cardId)
                continue
            }
            player.hand.splice(pick, 1)
            player.deck.push(cardId)
            movedIds.push(cardId)
        }
        if (revealedImmune.length > 0) {
            const names = revealedImmune.map((id) => getCard(id).name).join("・")
            log(state, `${sourceName}：内容を見ないで選んだカード「${names}」は効果を受けないため公開して手札に残った。`)
        }
        recordMoved(state, movedIds)
        if (movedIds.length > 0) {
            log(state, `${sourceName}：${player.name}の手札${movedIds.length}枚を内容を見ないでデッキの下に戻した。`)
            queueHandReduced(state, zonePid, movedIds.length)
        }
        return
    }
    const zone = zoneOf(player, effectiveFrom(action))
    const picked: number[] = "picked" in action ? (action.picked ?? []) : []
    // 選び途中の位置を載せて入り直す。picked はそれ以外の枝だけの欄。summonOrPlace は
    // from:"revealed" 以外では生成されないが、このまとめて動かす経路に残るため、
    // 従来どおり picked を落とさずに運ぶ（#1466。経路の扱い自体は変えない）
    const withPicked = (nextPicked: number[]): MoveCards => (isSummonMove(action) ? Object.assign({}, action, { picked: nextPicked }) : { ...action, picked: nextPicked })
    const chooser = action.chooserIsTarget ? zonePid : owner
    const toDeck = action.dest === "deckTop" || action.dest === "deckBottom"
    const all = moveCardCandidates(state, owner, action, ctx.targetInstanceId, ctx.sourceCardId ?? self?.cardId, self)
    // F17（BS34-076-1）：最初に選んだカードと同じカード名だけを候補にする（既存の pick.name 照合をそのまま使う）
    const sameNameOk = (exclude: number[], j: number): boolean =>
        action.pick?.sameName !== true ||
        exclude.length === 0 ||
        matchesPick(zone[j]!, { name: getCard(zone[exclude[0]!]!).name }, undefined, undefined, state, zonePid)
    const sameCostOk = (exclude: number[], j: number): boolean =>
        action.pick?.sameCost !== true ||
        exclude.length === 0 ||
        getCard(zone[j]!).cost === getCard(zone[exclude[0]!]!).cost
    // F1：exclude＝既に選んだ位置。候補は、既に選んだカードと合わせて色の割り当てが存在するものだけ
    const choosable = (exclude: number[]): number[] =>
        all.filter(
            (j) =>
                !exclude.includes(j) &&
                sameNameOk(exclude, j) &&
                sameCostOk(exclude, j) &&
                (action.pick?.distinctColors !== true || distinctColorsAssignable([...exclude, j].map((k) => zone[k]!))) &&
                (action.pick?.distinctNames !== true || !exclude.some((k) => getCard(zone[k]!).name === getCard(zone[j]!).name)),
        )
    // 召喚・配置・使用と、手札の破棄（旧 discardSelfChoose：選んだ1枚をその場で捨ててから次を聞く）、
    // 2ゾーン併用（alsoFrom）での除外（BS41-CP02-3：相手のトラッシュ／手元から合計2枚）は1枚ずつ送る
    if (action.dest === "summon" || action.dest === "summonOrPlace" || action.dest === "placeNexus" || action.dest === "cast" || action.dest === "exMark" || (action.from === "hand" && action.dest === "trash") || (action.dest === "excluded" && action.alsoFrom !== undefined)) {
        moveOneAtATime(ctx, action, all)
        return
    }
    // all：候補すべて。選び終わるまでゾーンは変わらないので毎回同じ値になる
    const allCount = action.pick?.distinctNames === true ? new Set(choosable([]).map((j) => getCard(zone[j]!).name)).size : choosable([]).length
    const count = Math.min(action.count === "all" ? allCount : (action.count ?? 1), (action.dest === "hand" && effectiveFrom(action) === "deck" ? handGainCapRemaining(state, { pid: zonePid, from: "deck", cause: "effect", srcType: ctx.srcType }) : undefined) ?? Infinity)
    const finish = (inOrder: number[]): void => {
        const order = !isSummonMove(action) && action.exact && inOrder.length < count ? [] : inOrder
        if (order.length === 0) {
            recordMoved(state, []) // 「戻したなら」が前の記録を拾わないように
            log(state, `${sourceName}：${toDeck ? "デッキに戻せるカードがなかった。" : `${zoneLabel(effectiveFrom(action))}に対象がなかった。`}`)
            return
        }
        const movedIds = order.map((j) => zone[j]!)
        for (const j of [...order].sort((a, b) => b - a)) {
            zone.splice(j, 1)
            if (zone === player.deck) onDeckRemoveAt(player, j, 1)
        }
        if (zone === player.hand && movedIds.length > 0) queueHandReduced(state, zonePid, movedIds.length)
        recordMoved(state, movedIds)
        const names = `「${movedIds.map((id) => getCard(id).name).join("、")}」`
        if (toDeck) {
            if (action.dest === "deckTop") {
                for (const id of movedIds) {
                    player.deck.unshift(id)
                    onDeckInsertAt(player, 0, 1)
                }
                const what = action.from === "hand" ? (!isSummonMove(action) && action.revealed ? `手札の${names}を見せて` : `手札${movedIds.length}枚`) : `トラッシュの${names}`
                log(state, `${player.name}は${what}をデッキの上に戻した。`)
            } else {
                const fromZ = effectiveFrom(action)
                const toDeckIds = pushDeckBottomWithTegamotoOffer(state, zonePid, movedIds, owner, ctx.srcColors, fromZ === "hand" || fromZ === "trash" || fromZ === "tegamoto" || fromZ === "deck" || fromZ === "revealed" ? fromZ : undefined)
                if (toDeckIds.length > 0) {
                    const deckNames = `「${toDeckIds.map((id) => getCard(id).name).join("、")}」`
                    const what = action.from === "hand" ? (!isSummonMove(action) && action.revealed ? `手札の${deckNames}を見せて` : `手札${toDeckIds.length}枚`) : `トラッシュの${deckNames}`
                    log(state, `${player.name}は${what}をデッキの下に戻した。`)
                }
            }
            return
        }
        if (action.dest === "trash") {
            player.trashCards.push(...movedIds)
            log(state, `${player.name}は手札${names}を破棄した。`)
            // 手札分は moveOneAtATime の notifyHandDiscardedByEffect が拾う。ここに来るのは手元分（fieldMagic は出所が場なので除く）
            if (effectiveFrom(action) === "tegamoto") {
                notifyCardsPutToTrashByEffect(state, zonePid, movedIds.map((cardId) => ({ cardId, from: "tegamoto" as const })))
            }
            return
        }
        // N4（BS36-X03-2・Q5943〜Q5946・BS43-XX01）：dest:"excluded"＝指定領域のカードをゲームから除外（公開ゾーン excludedCards へ）
        if (action.dest === "excluded") {
            player.excludedCards.push(...movedIds)
            log(state, `${player.name}は${zoneLabel(effectiveFrom(action))}の${names}をゲームから除外した。`)
            return
        }
        // F8①（BS29-062-1）：dest:"tegamoto"＝手元に置く。手元は手札ではないので、手札行きの
        // handGainDenial 判定より前に分岐する（Q22579）。型にだけあってハンドラに無かった分岐
        if (action.dest === "tegamoto") {
            player.tegamoto.push(...movedIds)
            log(state, `${player.name}は${names}を手元に置いた。`)
            return
        }
        // F40（BSC23-018-2・BSC23-022-2）：dest:"fieldMagic"＝オープンしてフィールドに置く（Q11811・Q11815）
        if (action.dest === "fieldMagic") {
            for (const id of movedIds) player.field.magics.push(createInstance(id, state.turn, 0))
            log(state, `${player.name}は${names}をオープンしてフィールドに置いた。`)
            // F31-13：置かれたマジックごとに誘発する（〔重複不可〕は notify 側で同名1枚に絞る）
            for (const id of movedIds) notifyOwnFieldMagicPlaced(state, zonePid, id)
            return
        }
        const fromZone = effectiveFrom(action)
        if (handGainDenial(state, { pid: zonePid, from: fromZone === "deck" ? "deck" : fromZone === "trash" ? "trash" : fromZone === "tegamoto" ? "tegamoto" : "other", cause: "effect", srcColors: ctx.srcColors, srcType: ctx.srcType })) {
            zone.push(...movedIds)
            recordMoved(state, [])
            log(state, `${player.name}：効果によって手札が増やせないため、${names}は元の場所に残った。`)
            return
        }
        pushHandAndRecord(state, zonePid, movedIds)
        log(state, `${player.name}は${names}を${zoneLabel(fromZone)}から手札に戻した。`)
        notifyHandGained(state, zonePid, movedIds.length)
    }

    // costBudget：コストの大きい順に、合計が予算以下になる範囲で取れるだけ（同コストは古い方。旧 recoverSpiritFromTrash.costBudget のまま）
    if (action.costBudget !== undefined) {
        // 対話：「好きなだけ」なので、残り予算に収まるものから1枚ずつ選ばせ、スキップで確定する（#437 SP-2）。
        // 動かすのは確定してからまとめて
        if (state.interactiveTargets) {
            const sel = chosenCardIndex !== undefined ? [...picked, chosenCardIndex] : picked
            const left = action.costBudget - sel.reduce((n, j) => n + zoneCardCost(state, action, zonePid, zone[j]!), 0)
            const next = choosable(sel).filter((j) => zoneCardCost(state, action, zonePid, zone[j]!) <= left)
            if (next.length === 0 || ("picked" in action && action.picked !== undefined && chosenCardIndex === undefined)) {
                finish(sel)
                return
            }
            suspend(state, {
                pid: chooser,
                kind: "card",
                prompt: `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください（合計コスト${action.costBudget}まで。残り${left}。選び終えたらスキップ）`,
                candidates: [],
                cardZone: cardPickZone(action),
                cardOwner: zonePid,
                cardIndices: next,
                optional: true,
                resolveOnSkip: true,
                action: withPicked(sel),
                selfInstanceId: self ? self.instanceId : null,
                ...(chooser !== owner ? { actorPid: owner } : {}),
            })
            return
        }
        let remaining = action.costBudget
        const order: number[] = []
        for (;;) {
            const best = choosable(order)
                .filter((j) => zoneCardCost(state, action, zonePid, zone[j]!) <= remaining)
                .reduce<number | undefined>((b, j) => (b === undefined || zoneCardCost(state, action, zonePid, zone[j]!) > zoneCardCost(state, action, zonePid, zone[b]!) ? j : b), undefined)
            if (best === undefined) break
            order.push(best)
            remaining -= zoneCardCost(state, action, zonePid, zone[best]!)
        }
        finish(order)
        return
    }

    const ask = (soFar: number[], candidates: number[], optional: boolean): void => {
        suspend(state, {
            pid: chooser,
            kind: "card",
            prompt: optional
                ? `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください（最大${count}枚。${soFar.length}枚選択済み）`
                : `${sourceName}：${destVerb(action.dest, action.from)}カードを選んでください（${soFar.length + 1}/${count}枚目）`,
            candidates: [],
            cardZone: cardPickZone(action),
            cardOwner: zonePid,
            cardIndices: candidates,
            optional,
            ...(optional ? { resolveOnSkip: true } : {}),
            action: withPicked(soFar),
            selfInstanceId: self ? self.instanceId : null,
            ...(chooser !== owner ? { actorPid: owner } : {}),
        })
    }
    // upTo：候補があるかぎり1枚ずつ聞き直し、スキップ（resolveOnSkip）でその時点の枚数を確定する
    const askUpTo = (soFar: number[]): void => {
        const candidates = choosable(soFar)
        const minCount = !isSummonMove(action) && action.minCount !== undefined ? action.minCount : 0
        if (candidates.length === 0 || soFar.length >= count) finish(soFar)
        else ask(soFar, candidates, soFar.length >= minCount)
    }

    if (chosenCardIndex !== undefined) {
        const next = [...picked, chosenCardIndex]
        if (action.upTo && state.interactiveTargets) {
            if (next.length >= count) finish(next)
            else askUpTo(next)
            return
        }
        if (next.length < count && choosable(next).length > 0) ctx.resolve(withPicked(next), { ...carry(ctx), chosenCardIndex: undefined })
        else finish(next)
        return
    }

    if (action.upTo && state.interactiveTargets) {
        if (!isSummonMove(action) && action.exact && !("picked" in action && action.picked !== undefined) && choosable([]).length < count) {
            finish([])
            return
        }
        // action.picked が定義済み＝askUpTo のスキップから戻ってきた（どちらも picked=[] であり得るので中身では区別できない）
        if ("picked" in action && action.picked !== undefined) finish(picked)
        else askUpTo(picked)
        return
    }

    const candidates = choosable(picked)
    // デッキへは戻す順番に、手札の破棄は1枚ずつの確認に意味があるので候補2枚以上なら聞く（旧 toDeck／discardSelfChoose のまま）。
    // それ以外は全部取れるなら聞かない
    const discard = action.from === "hand" && action.dest === "trash"
    if (state.interactiveTargets && candidates.length >= 2 && (toDeck || discard || candidates.length > count - picked.length)) {
        ask(picked, candidates, false)
        return
    }
    // 非対話（テスト・AI）と選ぶ余地が無いとき：末尾（新しい方）から。既に選んだぶんが先
    // F1：まとめて取ると、個々には割り当て可でも全体で不可になる組み合わせが入るため、候補を
    // 1枚ずつ割り当て可否を見ながら積む（自動選択も同じ判定を通す。#933 承認）
    if (action.pick?.sameName === true) {
        const taken: number[] = [...picked]
        for (const j of candidates.reverse()) {
            if (taken.length >= count) break
            if (sameNameOk(taken, j)) taken.push(j)
        }
        finish(taken)
        return
    }
    if (action.pick?.distinctColors === true) {
        const taken: number[] = [...picked]
        for (const j of candidates.reverse()) {
            if (taken.length >= count) break
            if (distinctColorsAssignable(taken.map((k) => zone[k]!).concat(zone[j]!))) taken.push(j)
        }
        finish(taken)
        return
    }
    if (action.pick?.distinctNames === true) {
        const taken: number[] = [...picked]
        for (const j of candidates.reverse()) {
            if (taken.length >= count) break
            if (!taken.some((k) => getCard(zone[k]!).name === getCard(zone[j]!).name)) taken.push(j)
        }
        finish(taken)
        return
    }
    finish([...picked, ...candidates.reverse().slice(0, count - picked.length)])
}

const handlers = {
    moveCards: moveCardsHandler,
} satisfies Partial<ActionRegistry>

export default handlers
