// moveCards の候補と支払いの判定（どのカードを選べるか・払えるか。動かす処理は moveCards.ts）
import { noteCoverage } from "../../../../shared/coverage"
import { ownCantReturnFromTrashToHand } from "../../../../shared/rules/constraints"
import { handImmuneFor } from "../../../../shared/rules/handImmunity"
import { cardSelfCantReturnOrSwap } from "../../../../shared/rules/cardSelfImmunity"
import { tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"
import { battlers } from "../../../../shared/rules/level"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { costSpendableField } from "../coreGate"
import { coreRemovalAllowed } from "../coreGate"
import type { ActionCtx, ResolveOpts } from "./types"
import type { CardInstance, CardPick, CardType, Color, GameState, MoveCardsAction, MoveCardsSummonAction, PlayerId, PlayerState } from "../../type"
import { getCard, summonMinCores, opponentOf } from "../GameState"
import { braveCombineCandidates } from "../../../../shared/summon"
import { sourceKeepOf, summonPayPlan } from "../summonCores"
import { fchangeCostAs } from "../summon"
import { canPayFreeSummonSurcharge } from "../summonSurcharge"
import { canPayMagicCost } from "../magic/payThenResolve"
import { summonVoidToll, voidTollPayable } from "../../../../shared/rules/summonToll"
import { suppressionContextFromEffect } from "../../../../shared/rules/summonSuppression"
import { placeDenial, summonDenial } from "../summonGate"
import { isTrashReturnToDeckBlocked } from "../../../../shared/rules/summonGate"
import { payCost } from "../EffectModules"
import { handGainDenial, moveCardsHandGainBlocked } from "../handGate"
import { canDiscardHand, instMinLevelCores, isTrashCardProtected, trashCardNameMatches } from "../../../../shared/rules"
import { effectiveCost } from "../RuleValidator"
import { freeSummonPreludeSetCost } from "../../../../shared/rules/summonPrelude"
import { fixedMagicCost, selfMillDeckSpec, zoneCardCostAs } from "../../../../shared/cost"
import { normalCoresOn } from "../soulCore"
import { countedAmount } from "../counted"
import { grantedZoneNames, matchesPick } from "./revealAction"
import { ownHandDiscardModFor } from "./drawDiscard"
import { cardNameIs } from "../../../../shared/rules/targetFilter"
import { lastLeftCostOf, lastMovedCount, lastMovedOf } from "../record"
import { fieldMagicCandidates } from "../zones/fieldMagic"
import { moveCardsPicksCandidates } from "./moveCardsPicks"
import { grandwalkerPaySources, isEffectPayPaid, isEffectPayReducible, resolveEffectPay } from "../../../../shared/rules/effectPay"
import { opponentPayableCores } from "../opponentCorePay"
import { shinkaPayRewrite } from "../keywords/keywordSummonPayRewrite"

export type MoveCards = MoveCardsAction
// 召喚の枝か（dest で絞って召喚だけの欄を読む。#1466）
export const isSummonMove = (action: MoveCards): action is MoveCardsSummonAction => action.dest === "summon" || action.dest === "summonOrPlace"
// 支払い（通常コスト・固定額・コスト置換・フィールドのコアのみ）を伴う moveCards か。
// 召喚の枝は pay:"free" を必須で持つため、pay !== undefined で支払いありとみなさない
export const isPaidMove = (action: MoveCards): boolean => isEffectPayPaid(action.pay)

// noDirectCombineToBatch の召喚では、効果開始時に場にいた個体だけをブレイヴの直接合体先候補にする（Q26623）
export function directCombineHosts(state: GameState, pid: PlayerId, cardId: string, action: MoveCardsSummonAction): { hosts: string[]; excludedAll: boolean } {
    const raw = braveCombineCandidates(state, pid, cardId)
    if (action.noDirectCombineToBatch !== true) return { hosts: raw, excludedAll: false }
    const allowed = new Set(action.directCombineAllowedHosts ?? [])
    const hosts = raw.filter((hid) => allowed.has(hid))
    return { hosts, excludedAll: raw.length > 0 && hosts.length === 0 }
}

// F1（BS30-040-1）：色が互いに異なるカードを1枚ずつ選ぶ。選んだカードの集まりに、互いに違う色を
// 1つずつ割り当てられるか（二部マッチング。最大6枚×6色なので総当たりで足りる）を見るだけにし、
// 「担当」は保存しない（#933 承認）。色は印刷の色（getCard(id).colors）。色を持たないカードは割り当てられない
export function distinctColorsAssignable(ids: string[]): boolean {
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
export function sameCostViableCosts(ids: string[], need: number): Set<number> {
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

export function zoneOf(player: PlayerState, from: MoveCards["from"] | "burst"): string[] {
    return from === "hand" ? player.hand : from === "deck" ? player.deck : from === "tegamoto" ? player.tegamoto : from === "tegamotoFaceDown" ? player.tegamotoFaceDown : from === "burst" ? (player.burst === null ? [] : [player.burst]) : player.trashCards
}

export function zoneLabel(from: MoveCards["from"] | "burst"): string {
    return from === "hand" ? "手札" : from === "deck" ? "デッキ" : from === "tegamoto" || from === "tegamotoFaceDown" ? "手元" : from === "burst" ? "バースト" : from === "fieldMagic" ? "フィールド" : "トラッシュ"
}

// 読み替え・再入で、きっかけのカード・発生源の色と種別・選択結果をそのまま渡す（ctx.resolve は省略した値を引き継がない）
export function carry(ctx: ActionCtx): ResolveOpts {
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
        case "kimeraCards":
            return "置かない"
        default:
            return undefined
    }
}

export function skipLabelOf(action: MoveCards): { skipLabel?: string } {
    const label = declineLabel(action)
    return label === undefined ? {} : { skipLabel: label }
}


// alsoFrom のゾーン選択が済んでいればそちら、まだなら from（deployNexus の pendingZone と同じ形）
export function effectiveFrom(action: MoveCards): MoveCards["from"] | "burst" {
    return action.pendingZone ?? action.from
}

// ゾーンにあるカードのコスト。手札／トラッシュ／デッキではその場所にある間の置換（zoneCardCostAs）で見る
export function zoneCardCost(state: GameState, action: MoveCards, zonePid: PlayerId, id: string): number {
    const card = getCard(id)
    const from = effectiveFrom(action)
    return from === "hand" || from === "trash" || from === "deck" || from === "tegamoto" ? zoneCardCostAs(state, zonePid, card, from) ?? card.cost : card.cost
}

// F55A-22（BS55-039）：「手札/トラッシュにあるカードを召喚する」効果を発揮するとき、任意でコストを変更できる値（optionalEffectSummonCost）
export function optionalEffectSummonCosts(id: string, from: string): number[] {
    if (from !== "hand" && from !== "trash") return []
    const out: number[] = []
    for (const e of getCard(id).effects) {
        if (e.kind === "optionalEffectSummonCost" && e.zones.includes(from)) {
            if (!out.includes(e.setTo)) out.push(e.setTo)
        }
    }
    return out
}

// 計測用：「コスト setTo にできる」で実際に支払うときに記録する
export function noteOptionalEffectSummonCost(id: string): void {
    noteCoverage(getCard(id).effects.find((e) => e.kind === "optionalEffectSummonCost"), "optionalEffectSummonCost")
}

// 有償の召喚で、コスト setTo として支払うときの支払い方。pick がそのコストでも当てはまるときだけ（「コスト6以上」のように本来のコストでしか選べない効果では変えない）。
// 安い方がいつも得なので聞かずに使う。払えるかの判定（affordable）と実際の支払い（sendOne）の両方がここを通る
export function optionalEffectSummonPay(state: GameState, pid: PlayerId, action: MoveCards, id: string, self: CardInstance | null): { as: number } | undefined {
    if (action.pay !== "cost" || !isSummonMove(action)) return undefined
    const from = effectiveFrom(action)
    if (from !== "hand" && from !== "trash") return undefined
    const costs = optionalEffectSummonCosts(id, from).filter((c) => c < getCard(id).cost && matchesPick(id, action.pick ?? {}, c, self?.cardId, state, pid, self, from))
    return costs.length > 0 ? { as: Math.min(...costs) } : undefined
}

// カード選択の中断でクライアントへ見せるゾーン（effectiveFrom を cardZone の型へ畳む。
// "revealed" は表示上 "reveal"）
export function cardPickZone(action: MoveCards): "hand" | "deck" | "trash" | "tegamoto" | "reveal" | "burst" {
    const z = effectiveFrom(action)
    // fieldMagic は moveFromFieldOrTrash が先に引き取るのでここへは来ない
    return z === "revealed" ? "reveal" : z === "fieldMagic" ? "trash" : z === "tegamotoFaceDown" ? "tegamoto" : z
}

// 候補（ゾーンのインデックス）。選び終わるまでゾーンは変わらないので、選択の途中でも同じ値になる
export function moveCardCandidates(state: GameState, owner: PlayerId, oppPid: PlayerId, action: MoveCards, targetInstanceId?: string, selfCardId?: string, selfInstance?: CardInstance | null): number[] {
    if ((isSummonMove(action) || action.dest === "hand") && action.picks !== undefined) {
        const { picks, picksOptional: _po, ...rest } = action
        // picks を外した残りは元の枝のまま（orderBy の枝分けで spread の型が枝を失うため明示する）
        return moveCardsPicksCandidates(picks, (p) => moveCardCandidates(state, owner, oppPid, { ...rest, pick: p } as MoveCards, targetInstanceId, selfCardId, selfInstance))
    }
    const zonePid = action.side === "opponent" ? oppPid : owner
    const player = state.players[zonePid]
    const srcZone = effectiveFrom(action)
    if (action.dest === "hand" && (srcZone === "tegamoto" || srcZone === "tegamotoFaceDown")) {
        if (handGainDenial(state, { pid: zonePid, from: "tegamoto", cause: "effect", actorPid: owner }) !== null) return []
    }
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
        return nameNeedles.some((n) => (effectiveFrom(action) === "trash" ? trashCardNameMatches(id, n, state) : getCard(id).name.includes(n)) || granted.some((g) => g.includes(n)))
    }
    // 「召喚/配置」（summonOrPlace）は、ネクサスなら配置・それ以外なら召喚として判定する。
    // マジックはどちらもできないので候補にならない（SD58-X01 が「Dr」を含むマジックを選べて例外になっていた）
    const destFor = (id: string): MoveCards["dest"] => (action.dest === "summonOrPlace" ? (getCard(id).type === "nexus" ? "placeNexus" : "summon") : action.dest)
    return zone
        .map((id, j) => ({ id, j }))
        .filter(
            ({ id, j }) =>
                (effectiveFrom(action) === "burst"
                    ? id === selfCardId
                    : (matchesPick(id, pickRest, effectiveFrom(action) === "hand" || effectiveFrom(action) === "trash" || effectiveFrom(action) === "deck" || effectiveFrom(action) === "tegamoto" ? zoneCardCost(state, action, zonePid, id) : undefined, selfCardId, state, zonePid, selfInstance, effectiveFrom(action) === "hand" ? "hand" : effectiveFrom(action) === "trash" ? "trash" : undefined) ||
                          (isSummonMove(action) &&
                              destFor(id) === "summon" &&
                              optionalEffectSummonCosts(id, effectiveFrom(action)).some((optCost) =>
                                  matchesPick(id, pickRest, optCost, selfCardId, state, zonePid, selfInstance, effectiveFrom(action) === "hand" ? "hand" : "trash"),
                              )) ||
                          fchangeAsCostMatches(state, zonePid, action, id, pickRest, selfCardId, selfInstance)) &&
                      nameOk(id)) &&
                (!action.unlessSameNameOnField || !sameNameOnField(state, zonePid, id)) &&
                (!isSummonMove(action) || destFor(id) !== "summon" || ((getCard(id).type === "spirit" || getCard(id).type === "brave" || getCard(id).type === "ultimate") && !summonDenial(state, { pid: zonePid, cardId: id, from: effectiveFrom(action) === "hand" ? "hand" : effectiveFrom(action) === "deck" ? "deck" : effectiveFrom(action) === "tegamoto" ? "tegamoto" : effectiveFrom(action) === "burst" ? "burst" : "trash", cause: "effect", mayCombine: true, ...(effectiveFrom(action) === "burst" ? { viaBurstAction: true as const } : {}), ...(isEffectPayPaid(action.pay) ? { paid: true as const } : {}), ...(action.summonedBy !== undefined ? { summonedBy: action.summonedBy } : {}), ...(state.currentEffectSource === undefined && selfInstance ? { effectSource: { pid: owner, type: getCard(selfInstance.cardId).type, cardId: selfInstance.cardId, instanceId: selfInstance.instanceId } } : {}), ...(action.ignoreSummonCondition ? { ignoreCondition: true as const } : {}) }))) &&
                (destFor(id) !== "placeNexus" || placeDenial(id, isPaidMove(action)) === null) &&
                (onlyIdx !== undefined ? onlyIdx.has(j) : !action.onlyEventCard || id === targetInstanceId) &&
                (effectiveFrom(action) !== "trash" || !isTrashCardProtected(id, state, zonePid, owner, selfCardId ?? selfInstance?.cardId ?? null)) &&
                (effectiveFrom(action) !== "trash" || action.dest !== "hand" || !ownCantReturnFromTrashToHand(state, zonePid, id)) &&
                (effectiveFrom(action) !== "tegamoto" || !tegamotoImmuneFor(state, zonePid, owner, { kind: "card", cardId: id, faceDown: false })) &&
                (effectiveFrom(action) !== "tegamotoFaceDown" || !tegamotoImmuneFor(state, zonePid, owner, { kind: "card", faceDown: true })) &&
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
export function sameNameOnField(state: GameState, pid: PlayerId, id: string): boolean {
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
    if (action.upTo && !hasMinCount && (action.count === "all" || !(action.dest === "summon" || action.dest === "summonOrPlace" || action.dest === "placeNexus" || action.dest === "cast"))) return action.count === "all"
    // 相手の手札が効果を受けない間は払えない（Q13494。画面側は payMoveCards.ts）
    if (action.from === "hand" && action.side === "opponent" && handImmuneFor(state, opponentOf(owner), srcType)) return false
    if (action.from === "hand" && action.dest === "trash" && action.alsoFrom === undefined && !canDiscardHand(state, action.side === "opponent" ? opponentOf(owner) : owner)) return false
    if (moveCardsHandGainBlocked(state, owner, action, srcColors, srcType)) return false
    const opp = opponentOf(owner)
    const zonePid = action.side === "opponent" ? opp : owner
    const handAllowed = !(action.from === "hand" && action.dest === "trash" && !canDiscardHand(state, zonePid))
    const alsoList = action.alsoFrom === undefined ? [] : Array.isArray(action.alsoFrom) ? action.alsoFrom : [action.alsoFrom]
    const primaryCands = action.from === "fieldMagic" || !handAllowed ? [] : moveCardCandidates(state, owner, opp, action, undefined, self?.cardId, self)
    const alsoCandsList = alsoList.map((z) => ({
        zone: z,
        indices:
            z === "tegamotoFaceDown"
                ? (tegamotoImmuneFor(state, zonePid, owner, { kind: "card", faceDown: true }) ? [] : state.players[zonePid].tegamotoFaceDown.map((_, j) => j))
                : action.from !== "fieldMagic" && z !== "fieldMagic"
                  ? moveCardCandidates(state, owner, opp, { ...action, pendingZone: z } as MoveCards, undefined, self?.cardId, self)
                  : [],
    }))
    const alsoFieldMagicCount = alsoList.includes("fieldMagic") && action.from !== "fieldMagic" ? fieldMagicCandidates(state, owner, action, self?.cardId).length : 0
    // from:"fieldMagic"（F19）は候補が field.magics 側にある（moveCardCandidates はトラッシュを見てしまう）。
    // alsoFrom:"trash" ならトラッシュ側の候補も数える。pay のコストとして書くときの成立判定（BSC18-028-3・032-2）
    const found = action.from === "fieldMagic"
        ? fieldMagicCandidates(state, owner, action, self?.cardId).length +
          (alsoList.includes("trash") ? moveCardCandidates(state, owner, opp, { ...action, from: "trash" }, undefined, self?.cardId, self).length : 0)
        : primaryCands.length + alsoCandsList.reduce((sum, item) => sum + item.indices.length, 0) + alsoFieldMagicCount
    if (action.count === "all" || action.costBudget !== undefined || action.dest === "summon" || action.dest === "summonOrPlace" || action.dest === "placeNexus" || action.dest === "cast") {
        if (found >= 1) return true
        const rw = action.from === "hand" ? shinkaPayRewrite(state, owner, action) : null
        return rw !== null && moveCardCandidates(state, owner, opp, rw.rewritten, undefined, self?.cardId, self).some((j) => affordable(state, zonePid, rw.rewritten, zoneOf(state.players[zonePid], "hand")[j]!, viaSoryo(rw.rewritten), self, srcColors))
    }
    const need = action.upTo && hasMinCount ? (action as { minCount: number }).minCount : action.countCounter !== undefined ? countedAmount(state, owner, opp, self, typeof action.count === "number" ? action.count : 1, action.countCounter, srcType) : (typeof action.count === "number" ? action.count : 1)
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
            ...alsoCandsList.flatMap((item) =>
                item.zone !== "fieldMagic" && item.zone !== "tegamotoFaceDown"
                    ? item.indices.map((j) => zoneOf(state.players[zonePid], item.zone)[j]!)
                    : [],
            ),
        ]
        return sameCostViableCosts(allIds, effectiveNeed).size > 0
    }
    return found >= effectiveNeed
}

// 【操霊】での召喚か（selfSummonCost.viaSoryo 用。【操霊】の効果は summonedBy:"soryo" を持つ）
export function viaSoryo(action: MoveCards): boolean {
    return action.dest === "summon" && action.summonedBy === "soryo"
}

// 払えるか（自動で選ぶときに払えないカードを避ける。pay:"cost" の召喚は候補そのものから外す＝旧 summonFromTrashFree.payCost と同じ）
export function affordable(state: GameState, pid: PlayerId, action: MoveCards, cardId: string, soryo = false, self: CardInstance | null = null, effectSourceColors?: readonly Color[]): boolean {
    const player = state.players[pid]
    const card = getCard(cardId)
    const fieldCores = costSpendableField(state, pid)
    const effDest = action.dest === "summonOrPlace" ? (card.type === "nexus" ? "placeNexus" : "summon") : action.dest
    const oppPayAvail = typeof action.pay === "object" && "fixedWithOpponentCores" in action.pay
        ? opponentPayableCores(state, pid, action.pay.fixedWithOpponentCores).total
        : 0
    if (isSummonMove(action) && effDest === "summon") {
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
        const preludeCost = srcFrom === "hand" && action.pay === "cost" ? freeSummonPreludeSetCost(state, pid, card.cardId) : undefined
        const { cost } = resolveEffectPay(state, pid, card, optionalEffectSummonPay(state, pid, action, cardId, self) ?? action.pay, {
            viaSoryo: soryo,
            fromHand: srcFrom === "hand",
            fullReduction: action.fullReduction === true,
            ...(origin !== undefined ? { origin } : {}),
            ...(preludeCost !== undefined ? { costOverride: preludeCost } : {}),
            effectSummon: true,
            millDeckCount: maxMill,
            lastMovedCount: lastMovedCount(state),
            summonSuppression: suppCtx,
            effectSourceColors: srcColors,
        })
        const toll = summonVoidToll(state, card, pid, suppCtx)
        if (!voidTollPayable(state, pid, toll)) return false
        const ownCost = Math.max(0, cost - oppPayAvail)
        const totalNeed = minCores + ownCost + toll
        if (action.payRequirement === "soulCore") {
            return cost >= 1 && summonPayPlan(state, pid, totalNeed, action.reserveOnly === true, true, sourceKeep, minCores) !== null
        }
        if (sourceKeep !== undefined) return summonPayPlan(state, pid, totalNeed, action.reserveOnly === true, false, sourceKeep, minCores) !== null
        return player.reserve + fieldCores >= totalNeed
    }
    if (action.dest === "cast") {
        if (action.pay === "cost") return canPayMagicCost(state, pid, effectiveCost(state, pid, card, false, [], false, true, false, effectiveFrom(action) === "trash" ? "trash" : undefined))
        if (typeof action.pay === "object" && "fixed" in action.pay) return canPayMagicCost(state, pid, fixedMagicCost(state, pid, card, action.pay.fixed))
        return true
    }
    if (action.pay === "fieldCoresOnly") {
        const { cost } = resolveEffectPay(state, pid, card, "fieldCoresOnly", { fromHand: true, ...(effectiveFrom(action) === "trash" ? { origin: "trash" as const } : {}), summonSuppression: undefined })
        return fieldCoresSpendable(state, pid).reduce((sum, x) => sum + x.max, 0) >= cost
    }
    if (effDest === "placeNexus" && isEffectPayPaid(action.pay)) {
        const srcFrom = effectiveFrom(action)
        const origin = srcFrom === "deck" || srcFrom === "revealed" ? "deck" : srcFrom === "trash" ? "trash" : srcFrom === "tegamoto" ? "tegamoto" : undefined
        const { cost } = resolveEffectPay(state, pid, card, action.pay, { fromHand: srcFrom === "hand", ...(origin !== undefined ? { origin } : {}), effectSummon: false, summonSuppression: undefined })
        const ownCost = Math.max(0, cost - oppPayAvail)
        const toll = summonVoidToll(state, card, pid, undefined)
        return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, summonMinCores(state, pid, card) + ownCost + toll, false, false, undefined, summonMinCores(state, pid, card)) !== null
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
