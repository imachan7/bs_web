// reviveOnDestroy のコスト支払い・可否判定のうち、revive.ts と bounceStayChoice.ts で共用するもの・
// 今回追加した複数枚手札破棄（handDiscardMany）の本体
import { canDiscardHand, cardHasFamily, fieldInstanceAnyZone, instColors, isOnFieldAnyZone } from "../../../shared/rules"
import type { SourceCoreKeep } from "../../../shared/rules/coreGate"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import type { CardInstance, EffectAction, EffectDef, GameState, Phase, PlayerId } from "../type"
import { findBattler, getCard, instMinLevelCores, log, opponentOf, summonMinCores, pushSameEffectContinuation } from "./GameState"
import { tryReplaceOwnLifeGain } from "./replaceOwnLifeGain"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { resolveAction, summonFreeFromHandIndex } from "./EffectModules"
import { ownHandDiscardModFor } from "./actions/drawDiscard"
import { unpayableReason } from "./actions/pay"
import { coreGainAllowance, coreGainBlocked, lifeNonSoulCoreBlockedByEffect, takeCoreGainAllowance } from "./coreGainCap"
import { coreRemovalAllowed } from "./coreGate"
import { fireFieldEventTriggers, queueHandReduced } from "./fieldEventTriggers"
import { handGainDenial } from "./handGate"
import { checkNexusDeplete } from "./nexusVanish"
import { destroySpirit } from "./removal"
import { summonPayPlan } from "./summonCores"
import { summonDenial } from "./summonGate"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { availableReplacedLifeCores, finishReplacedLifeLoss, hasVoidCoreFromLife, takeReplacedVoidCores } from "./voidCoreReplace"
import { applyVoidCoreGainToDraw, canDrawForVoidCoreReplace, checkVoidCoreGainToDrawDirect, findVoidCoreGainToDraw } from "./voidCoreGainToDraw"
import { moveSoulCore, normalCoresOn, normalTrashOf, soulCoreInReserve, soulCoreOnInstance, wouldDeplete } from "./soulCore"
import { soulCoreToTrashBlocked } from "../../../shared/rules/constraints"
import { trashUnderCards } from "./zones/underCards"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { normalLifeOf, takeLifeCores } from "./lifeCores"
import { zoneCardCostAs } from "../../../shared/cost"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { matchesPick } from "./actions/revealAction"
import { doKourinByMode } from "./keywords/kourin"
import { canPayEffectFlashTax, chargeEffectFlashUse } from "./flashUseTax"
import type { ActionHandler } from "./actions/types"

type ReviveDef = Extract<EffectDef, { kind: "reviveOnDestroy" }>

// oncePerTurn（BS06）／onceScope:"name"（BS43-X05）／limit(per:"turn"|"game")（CB06-019・041・CP02）の上限判定と加算
export function reviveLimitBlocked(state: GameState, ownerPid: PlayerId, effect: ReviveDef, sourceInst: CardInstance): boolean {
    if (effect.oncePerTurn === true) {
        if (effect.onceScope === "name") return isOnceNameUsed(state, ownerPid, sourceInst.cardId, effect.id)
        return sourceInst.reviveOnDestroyUsedTurn === state.turn
    }
    if (effect.limit !== undefined) {
        if (effect.limit.per === "turn") {
            const rec = sourceInst.reviveOnDestroyUsedCount
            return rec !== undefined && rec.turn === state.turn && rec.count >= effect.limit.count
        }
        return (state.players[ownerPid].reviveOnDestroyGameCounts?.[effect.id] ?? 0) >= effect.limit.count
    }
    return false
}

export function markReviveLimitUsed(state: GameState, ownerPid: PlayerId, effect: ReviveDef, sourceInst: CardInstance): void {
    if (effect.oncePerTurn === true) {
        if (effect.onceScope === "name") markOnceNameUsed(state, ownerPid, sourceInst.cardId, effect.id)
        else sourceInst.reviveOnDestroyUsedTurn = state.turn
        return
    }
    if (effect.limit !== undefined) {
        if (effect.limit.per === "turn") {
            const rec = sourceInst.reviveOnDestroyUsedCount
            sourceInst.reviveOnDestroyUsedCount = rec !== undefined && rec.turn === state.turn ? { turn: state.turn, count: rec.count + 1 } : { turn: state.turn, count: 1 }
        } else {
            const player = state.players[ownerPid]
            const prev = player.reviveOnDestroyGameCounts?.[effect.id] ?? 0
            player.reviveOnDestroyGameCounts = { ...(player.reviveOnDestroyGameCounts ?? {}), [effect.id]: prev + 1 }
        }
    }
}

// cost.opponentLifeOneToVoid の支払い可否と支払い本体（CB06-041 Q13351。[ソウルコア]はボイドに置けないため通常コアのみ）
export function canPayOpponentLifeOneToVoid(state: GameState, ownerPid: PlayerId, inst: CardInstance): string | null {
    const oppPid = opponentOf(ownerPid)
    if (normalLifeOf(state, oppPid) < 1) return "相手のライフにボイドへ置けるコアがない"
    if (!canPayLife(state, lifeCostQuery(oppPid, 1, inst, ownerPid))) return "相手のライフを減らせない"
    return null
}

export function payOpponentLifeOneToVoid(state: GameState, ownerPid: PlayerId, inst: CardInstance): boolean {
    const oppPid = opponentOf(ownerPid)
    const oppPlayer = state.players[oppPid]
    if (normalLifeOf(state, oppPid) < 1) return false
    if (!canPayLife(state, lifeCostQuery(oppPid, 1, inst, ownerPid))) return false
    const { taken } = takeLifeCores(state, oppPid, 1, "void")
    if (taken < 1) return false
    recordLifeLoss(state, oppPid, taken, inst, "cost")
    log(state, `${oppPlayer.name}はライフのコア${taken}個をボイドに置いた。（残りライフ${oppPlayer.life}）`)
    if (settleLifeZero(state, oppPid) !== "lost") {
        fireLifeLostTriggers(state, oppPid, { lifeReduced: taken, lifeLossCause: { pid: ownerPid, kind: "effect", sourceType: getCard(inst.cardId).type, sourceInst: inst } }, "ownFirst")
    }
    return true
}

// cost.discardUnderOne の支払い可否と支払い本体（revive.ts と bounceStayChoice.ts で共用）
export function canPayDiscardUnderOne(inst: CardInstance): string | null {
    return (inst.underCards?.length ?? 0) < 1 ? "下のカードがない" : null
}

export function payDiscardUnderOne(state: GameState, ownerPid: PlayerId, inst: CardInstance): boolean {
    return trashUnderCards(state, ownerPid, inst, 1) >= 1
}

// cost.voidOneToSelf の支払い可否と支払い本体（revive.ts と bounceStayChoice.ts で共用）
export function canPayVoidOneToSelf(state: GameState, ownerPid: PlayerId, inst: CardInstance, source?: CardInstance): string | null {
    const src = source ?? inst
    const srcType = getCard(src.cardId).type
    const isVanish = inst.waiting?.kind === "vanish" || inst.cores <= 0
    const drawReplace = findVoidCoreGainToDraw(state, ownerPid, { self: src, sourceCardId: src.cardId, srcColors: instColors(src) })
    if (drawReplace !== null && !drawReplace.effect.optional) {
        // Q8213：強制置換下では、消滅時はコアが増えず場に残れないため1ドローも不可。破壊時のみドローで残れる
        if (isVanish) return "消滅時はドローに置換するとフィールドに残れない"
        return canDrawForVoidCoreReplace(state, ownerPid, drawReplace) ? null : "ドローできない"
    }
    if (hasVoidCoreFromLife(state)) return availableReplacedLifeCores(state, ownerPid, src, srcType, 1) < 1 ? "ライフからコアを置けない" : null
    return coreGainBlocked(state, "void", "field", instColors(src), ownerPid) || coreGainAllowance(state, ownerPid, srcType, "void", "field") < 1 ? "ボイドからコアを置けない" : null
}

export function payVoidOneToSelf(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    source?: CardInstance,
    soulFromLife?: boolean,
    replaceVoidCoreWithDraw?: boolean,
): boolean {
    const src = source ?? inst
    const srcType = getCard(src.cardId).type
    const isVanish = inst.waiting?.kind === "vanish" || inst.cores <= 0
    const drawReplace = findVoidCoreGainToDraw(state, ownerPid, { self: src, sourceCardId: src.cardId, srcColors: instColors(src) })
    if (drawReplace !== null) {
        if (!drawReplace.effect.optional) {
            if (isVanish || !canDrawForVoidCoreReplace(state, ownerPid, drawReplace)) return false
            applyVoidCoreGainToDraw(state, ownerPid, drawReplace)
            return true
        }
        // Q23130：任意置換は破壊時のみ選べる（消滅時は場に残れないため1ドロー不可＝通常のコア置きへ進む）
        if (!isVanish && replaceVoidCoreWithDraw !== false && (replaceVoidCoreWithDraw === true || !state.interactiveTargets)) {
            if (canDrawForVoidCoreReplace(state, ownerPid, drawReplace)) {
                applyVoidCoreGainToDraw(state, ownerPid, drawReplace)
                return true
            }
        }
    }
    if (hasVoidCoreFromLife(state)) {
        if (availableReplacedLifeCores(state, ownerPid, src, srcType, 1) < 1) return false
        const taken = takeReplacedVoidCores(state, ownerPid, src, srcType, 1, "instance", inst.instanceId, soulFromLife)
        if (taken < 1) return false
        inst.cores += 1
        log(state, `${getCard(inst.cardId).name}：ライフからコア1個を置いた。`)
        finishReplacedLifeLoss(state, ownerPid, 1, src, srcType)
        return true
    }
    if (coreGainBlocked(state, "void", "field", instColors(src), ownerPid)) return false
    if (takeCoreGainAllowance(state, ownerPid, srcType, "void", "field", 1) < 1) return false
    inst.cores += 1
    log(state, `${getCard(inst.cardId).name}：ボイドからコア1個を置いた。`)
    return true
}

// alsoVoidCoreToRevived（F47-25・SD47-003-2）：残した個体にボイドからコアを置く。
// 置けない制限下では置かれずに終わる（消滅で残した個体は維持コア割れで消滅する側に倒れる）
export function placeVoidCoresOnRevived(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    source: CardInstance | undefined,
    count: number,
    replaceVoidCoreWithDraw?: boolean,
): void {
    const src = source ?? inst
    const drawReplace = findVoidCoreGainToDraw(state, ownerPid, { self: src, sourceCardId: src.cardId, srcColors: instColors(src) })
    if (drawReplace !== null && replaceVoidCoreWithDraw !== false && (!drawReplace.effect.optional || replaceVoidCoreWithDraw === true || !state.interactiveTargets)) {
        // 複数個置く効果でもドロー置換は1回だけ（Q8212）
        payVoidOneToSelf(state, ownerPid, inst, source, undefined, replaceVoidCoreWithDraw)
        return
    }
    for (let i = 0; i < count; i += 1) {
        if (!payVoidOneToSelf(state, ownerPid, inst, source, undefined, false)) return
    }
}

// cost.reserveOneToSelf の支払い可否と支払い本体（BSC35-A002-1。revive.ts と bounceStayChoice.ts で共用）
// リザーブのコア1個をこのスピリット自身に置く。[ソウルコア]だけが残っているときはそれを置く（coresToLeaving の ownReserve と同じ）
export function canPayReserveOneToSelf(state: GameState, ownerPid: PlayerId): string | null {
    return state.players[ownerPid].reserve < 1 ? "リザーブにコアがない" : null
}

export function payReserveOneToSelf(state: GameState, ownerPid: PlayerId, inst: CardInstance): boolean {
    const player = state.players[ownerPid]
    if (player.reserve < 1) return false
    const takeSoul = soulCoreInReserve(player) && player.reserve === 1
    player.reserve -= 1
    inst.cores += 1
    if (takeSoul) moveSoulCore(player, { zone: "instance", instanceId: inst.instanceId })
    log(state, `${player.name}はリザーブのコア1個を${getCard(inst.cardId).name}に置いた。（残りリザーブ${player.reserve}）`)
    return true
}

// cost.voidOneToLife の支払い可否と支払い本体（BS44-052-2）
export function canPayVoidOneToLife(state: GameState, ownerPid: PlayerId, inst: CardInstance, source?: CardInstance): string | null {
    const src = source ?? inst
    const srcType = getCard(src.cardId).type
    const drawReplace = findVoidCoreGainToDraw(state, ownerPid, { self: src, sourceCardId: src.cardId, srcColors: instColors(src) })
    if (drawReplace !== null && !drawReplace.effect.optional) {
        return canDrawForVoidCoreReplace(state, ownerPid, drawReplace) ? null : "ドローできない"
    }
    if (drawReplace !== null && drawReplace.effect.optional && canDrawForVoidCoreReplace(state, ownerPid, drawReplace)) {
        return null
    }
    if (hasVoidCoreFromLife(state)) return "ライフからライフにコアを置けない"
    const blocked = coreGainBlocked(state, "void", "life", instColors(src), ownerPid)
    if (blocked !== null) return blocked
    return coreGainAllowance(state, ownerPid, srcType, "void", "life") < 1 ? "ボイドからライフにコアを置けない" : null
}

export function payVoidOneToLife(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    source?: CardInstance,
    lifeGainReplaceDeclinedIds?: readonly string[],
    finishAction?: EffectAction,
    replaceVoidCoreWithDraw?: boolean,
): "paid" | "failed" | "pending" {
    const src = source ?? inst
    const srcType = getCard(src.cardId).type
    const decision = replaceVoidCoreWithDraw === true ? "draw" : replaceVoidCoreWithDraw === false ? "core" : undefined
    if (checkVoidCoreGainToDrawDirect(state, ownerPid, { self: src, sourceCardId: src.cardId, srcColors: instColors(src) }, decision).status === "replaced") {
        return "paid"
    }
    if (hasVoidCoreFromLife(state)) return "failed"
    if (coreGainBlocked(state, "void", "life", instColors(src), ownerPid)) return "failed"
    if (coreGainAllowance(state, ownerPid, srcType, "void", "life") < 1) return "failed"
    const rep = tryReplaceOwnLifeGain(state, ownerPid, {
        source: { actorPid: ownerPid, inst: src, srcType },
        ...(lifeGainReplaceDeclinedIds !== undefined ? { declinedIds: lifeGainReplaceDeclinedIds } : {}),
        makeDeclineAction: (nextDeclinedIds) => ({
            type: "completeLifeGainInternal",
            kind: "voidOneToLife",
            lifePid: ownerPid,
            instId: inst.instanceId,
            sourceId: source ? source.instanceId : null,
            lifeGainReplaceDeclinedIds: nextDeclinedIds,
        }),
        runReplacement: (repAction, repSource) => resolveAction(state, ownerPid, repSource, repAction),
    })
    if (rep === "asked") {
        // Q8213：置換しても「〜することで」の後ろ（場に残る処理）は発揮できるため、確認の後ろに積む
        if (finishAction !== undefined) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: src.instanceId, actorPid: ownerPid, action: finishAction }])
        }
        return "pending"
    }
    if (rep === "replaced") return "paid"
    if (takeCoreGainAllowance(state, ownerPid, srcType, "void", "life", 1) < 1) return "failed"
    state.players[ownerPid].life += 1
    log(state, `${getCard(inst.cardId).name}：ボイドからコア1個を自分のライフに置いた。`)
    fireFieldEventTriggers(state, opponentOf(ownerPid), "opponentLifeCoreFromVoid", undefined, undefined, undefined, 1)
    return "paid"
}

// cost.trashNonSoulOneToLife の支払い可否と支払い本体（F46-8・BS46-018-2）
export function canPayTrashNonSoulOneToLife(state: GameState, ownerPid: PlayerId): string | null {
    const blocked = lifeNonSoulCoreBlockedByEffect(state, ownerPid)
    if (blocked !== null) return blocked
    return normalTrashOf(state.players[ownerPid]) < 1 ? "トラッシュに[ソウルコア]以外のコアがない" : null
}

export function payTrashNonSoulOneToLife(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    lifeGainReplaceDeclinedIds?: readonly string[],
    finishAction?: EffectAction,
): "paid" | "failed" | "pending" {
    if (lifeNonSoulCoreBlockedByEffect(state, ownerPid) !== null) return "failed"
    const player = state.players[ownerPid]
    if (normalTrashOf(player) < 1) return "failed"
    const rep = tryReplaceOwnLifeGain(state, ownerPid, {
        source: { actorPid: ownerPid, inst, srcType: getCard(inst.cardId).type },
        ...(lifeGainReplaceDeclinedIds !== undefined ? { declinedIds: lifeGainReplaceDeclinedIds } : {}),
        makeDeclineAction: (nextDeclinedIds) => ({
            type: "completeLifeGainInternal",
            kind: "trashNonSoulOneToLife",
            lifePid: ownerPid,
            instId: inst.instanceId,
            lifeGainReplaceDeclinedIds: nextDeclinedIds,
        }),
        runReplacement: (repAction, repSource) => resolveAction(state, ownerPid, repSource, repAction),
    })
    if (rep === "asked") {
        // Q8213：置換しても「〜することで」の後ろ（場に残る処理）は発揮できるため、確認の後ろに積む
        if (finishAction !== undefined) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: inst.instanceId, actorPid: ownerPid, action: finishAction }])
        }
        return "pending"
    }
    if (rep === "replaced") return "paid"
    player.trashCores -= 1
    player.life += 1
    log(state, `${getCard(inst.cardId).name}：自分のトラッシュの[ソウルコア]以外のコア1個を自分のライフに置いた。`)
    return "paid"
}

// cost.handDiscardMany（BS41-X02-3）の支払い可否判定。pay.ts の discardPayable と同じ扱い
export function canPayHandDiscardMany(state: GameState, ownerPid: PlayerId, count: number, inst: CardInstance, source?: CardInstance): string | null {
    if (!canDiscardHand(state, ownerPid)) return "手札を破棄できない"
    const src = source ?? inst
    const need = count - ownHandDiscardModFor(state, ownerPid, instColors(src), getCard(src.cardId).type)
    return need > 0 && state.players[ownerPid].hand.length >= need ? null : "手札に破棄できるカードがない"
}

// cost.handDiscardMany の実行。対話で選択が要るときは remaining と nextPicked を返し、呼び出し元が suspend する
export function applyHandDiscardMany(
    state: GameState,
    ownerPid: PlayerId,
    count: number,
    inst: CardInstance,
    source: CardInstance | undefined,
    chosen?: { cardIndex?: number; pickedCardIndices?: number[] },
): { status: "done" | "failed" } | { status: "pick"; remaining: number[]; nextPicked: number[]; need: number } {
    if (!canDiscardHand(state, ownerPid)) return { status: "failed" }
    const src = source ?? inst
    const need = count - ownHandDiscardModFor(state, ownerPid, instColors(src), getCard(src.cardId).type)
    const player = state.players[ownerPid]
    if (need <= 0 || player.hand.length < need) return { status: "failed" }
    const indices = player.hand.map((_, i) => i)
    const nextPicked = [...(chosen?.pickedCardIndices ?? [])]
    if (chosen?.cardIndex !== undefined) {
        if (!indices.includes(chosen.cardIndex) || nextPicked.includes(chosen.cardIndex)) return { status: "failed" }
        nextPicked.push(chosen.cardIndex)
    }
    let toDiscard: number[]
    if (nextPicked.length >= need) {
        toDiscard = nextPicked.slice(0, need)
    } else {
        const remaining = indices.filter((i) => !nextPicked.includes(i))
        const restNeed = need - nextPicked.length
        if (remaining.length < restNeed) return { status: "failed" }
        if (remaining.length === restNeed) {
            toDiscard = [...nextPicked, ...remaining]
        } else if (!state.interactiveTargets) {
            toDiscard = [...nextPicked, ...remaining.slice(remaining.length - restNeed)]
        } else {
            return { status: "pick", remaining, nextPicked, need }
        }
    }
    const discardSet = new Set(toDiscard)
    const discarded = toDiscard.map((i) => player.hand[i]!)
    player.hand = player.hand.filter((_, i) => !discardSet.has(i))
    player.trashCards.push(...discarded)
    log(state, `${player.name}は手札の${discarded.map((id) => getCard(id).name).join("・")}を破棄した。`)
    queueHandReduced(state, ownerPid, discarded.length)
    notifyCardsPutToTrashByEffect(state, ownerPid, discarded.map((cardId) => ({ cardId, from: "hand" as const })))
    return { status: "done" }
}

// reviveOnDestroy の then 解決。thenOnlyIfSourceOnField は発生源が場に残っているときだけ（BSC31-045 / Q12200）、
// thenOnlyIfSourceSelf は復活・手札戻しの対象が発生源自身であるときだけ実行する（BS46-077）
export function runReviveThen(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }> | undefined,
    sourceInstanceId: string | undefined,
): void {
    if (!effect?.then) return
    if (effect.thenOnlyIfSourceOnField && (!sourceInstanceId || !isOnFieldAnyZone(state.players[ownerPid], sourceInstanceId))) return
    if (effect.thenOnlyIfSourceSelf && (!sourceInstanceId || inst.instanceId !== sourceInstanceId)) return
    // 「このスピリットを〜」は、戻った側でなく効果の発生源を指す（CB05-022）
    const source = sourceInstanceId !== undefined ? fieldInstanceAnyZone(state.players[ownerPid], sourceInstanceId) : undefined
    resolveAction(state, ownerPid, source ?? inst, effect.then)
}

// F45-17（BS45-X04）・G45-8（BS45-035）：reviveOnDestroy.cost.summonSpiritFromHand で召喚できる手札スピリットの添字一覧。
// alsoVoidCoreToSelf があるときは、ボイドから置ける分を加味して維持コア割れしないか判定する（Q7429・Q7431）。
// revived が toHand のときは場に残らないため維持コア保護を掛けず、手札増加の禁止だけ確認する（BS45-035）
export function summonSpiritFromHandCandidates(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    source: CardInstance | undefined,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
): number[] {
    const spec = effect.cost?.summonSpiritFromHand
    if (!spec) return []
    const player = state.players[ownerPid]
    const toHand = "toHand" in effect.revived
    if (toHand && handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" }) !== null) return []
    const voidBonus =
        effect.alsoVoidCoreToSelf !== undefined &&
        effect.alsoVoidCoreToSelf > 0 &&
        canPayVoidOneToSelf(state, ownerPid, inst, source) === null
            ? effect.alsoVoidCoreToSelf
            : 0
    const minSelf = instMinLevelCores(inst)
    // 場に残る効果でボイドからコアを置けない制限下では、消滅（コア0）など維持コア未満の個体は残れない（Q7431）
    if (!toHand && inst.cores + voidBonus < minSelf) return []
    const keep: SourceCoreKeep | undefined = toHand ? undefined : { instanceId: inst.instanceId, keepCores: minSelf }
    const isPaid = isEffectPayPaid(spec.pay)
    if (voidBonus > 0) inst.cores += voidBonus
    try {
        return player.hand.flatMap((id, i) => {
            const card = getCard(id)
            if (card.type !== "spirit") return []
            if (!cardHasFamily(state, ownerPid, card, spec.family)) return []
            if (spec.cost !== undefined && card.cost !== spec.cost) return []
            if (summonDenial(state, { pid: ownerPid, cardId: id, from: "hand", cause: "effect", ...(isPaid ? { paid: true as const } : {}) }) !== null) return []
            const maintain = summonMinCores(state, ownerPid, card)
            const srcColors = instColors(source ?? inst)
            if (!isPaid) {
                return canPayFreeSummonSurcharge(state, ownerPid, card, maintain, false, false, keep, srcColors, undefined) ? [i] : []
            }
            const cost = resolveEffectPay(state, ownerPid, card, spec.pay, { fromHand: true, effectSummon: true, effectSourceColors: srcColors, summonSuppression: undefined }).cost
            return summonPayPlan(state, ownerPid, cost + maintain, false, false, keep, maintain) !== null ? [i] : []
        })
    } finally {
        if (voidBonus > 0) inst.cores -= voidBonus
    }
}

// F45-17（BS45-X04）・G45-8（BS45-035）：alsoVoidCoreToSelf を置いてから手札スピリットを召喚し、完了後に reviveFinishInternal で残す／手札へ戻す
export function startReviveSummonSpiritFromHand(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    source: CardInstance | undefined,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    mode: "destroy" | "bounce",
    handIndex: number,
): void {
    const spec = effect.cost?.summonSpiritFromHand
    if (!spec) return
    if (effect.alsoVoidCoreToSelf !== undefined && effect.alsoVoidCoreToSelf > 0) {
        for (let k = 0; k < effect.alsoVoidCoreToSelf; k += 1) {
            if (canPayVoidOneToSelf(state, ownerPid, inst, source) !== null) break
            payVoidOneToSelf(state, ownerPid, inst, source)
        }
    }
    const toHand = "toHand" in effect.revived
    const keep: SourceCoreKeep | undefined = toHand ? undefined : { instanceId: inst.instanceId, keepCores: instMinLevelCores(inst) }
    const rested = "keepState" in effect.revived ? inst.isRested === true : "rested" in effect.revived ? effect.revived.rested : true
    const srcInst = source ?? inst
    const sourceName = getCard(srcInst.cardId).name
    const isPaid = spec.pay !== "free"
    summonFreeFromHandIndex(state, ownerPid, sourceName, handIndex, undefined, {
        ...(spec.pay !== "free" ? { payCost: true as const, effectPay: spec.pay } : {}),
        summonedBy: isPaid ? "effect" : "freeEffect",
        effectSourceColors: instColors(srcInst),
        ...(keep !== undefined ? { sourceKeep: keep } : {}),
        then: {
            type: "reviveFinishInternal",
            targetInstanceId: inst.instanceId,
            sourceInstanceId: srcInst.instanceId,
            effectId: effect.id,
            rested,
            sourceName,
            mode,
        },
    })
}

// reviveOnDestroy.cost.action を払えるかの共通判定（破壊経路 revive.ts・戻し経路 bounceStayChoice.ts の両方が呼ぶ）
export function reviveActionUnpayableReason(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    source: CardInstance | undefined,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
): string | null {
    const action = effect.cost?.action
    if (!action) return null
    const src = source ?? inst
    return unpayableReason(state, ownerPid, src, action, instColors(src), getCard(src.cardId).type)
}

// G45-3（BS45-009）・G45-9（BS45-046）：reviveOnDestroy.cost.action を既存の pay 経由で支払い、完了後に reviveFinishInternal で残す
export function startRevivePayAction(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    source: CardInstance | undefined,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    mode: "destroy" | "bounce",
): void {
    const costAction = effect.cost?.action
    if (!costAction) return
    const rested = "keepState" in effect.revived ? inst.isRested === true : "rested" in effect.revived ? effect.revived.rested : true
    const srcInst = source ?? inst
    const sourceName = getCard(srcInst.cardId).name
    resolveAction(state, ownerPid, srcInst, {
        type: "pay",
        confirmed: true,
        cost: costAction,
        then: {
            type: "reviveFinishInternal",
            targetInstanceId: inst.instanceId,
            sourceInstanceId: srcInst.instanceId,
            effectId: effect.id,
            rested,
            sourceName,
            mode,
        },
    })
}

// pickMany＋cost.action：1体につき払うコスト（count を持つアクション）を times 倍したコストアクションを作る（BS48-049 等）
export function scaleReviveCostAction(action: EffectAction, times: number): EffectAction | null {
    if (times <= 0) return null
    if ("count" in action && typeof action.count === "number") {
        return { ...action, count: action.count * times } as EffectAction
    }
    return null
}

// pickMany＋cost.action で最大何体ぶん払えるか（1..maxNeeded のうち unpayableReason が null の最大数）
export function maxPayableReviveAction(
    state: GameState,
    ownerPid: PlayerId,
    source: CardInstance,
    action: EffectAction,
    maxNeeded: number,
): number {
    const srcColors = instColors(source)
    const srcType = getCard(source.cardId).type
    let max = 0
    for (let k = 1; k <= maxNeeded; k += 1) {
        const scaled = scaleReviveCostAction(action, k)
        if (!scaled) break
        if (unpayableReason(state, ownerPid, source, scaled, srcColors, srcType) !== null) break
        max = k
    }
    return max
}

// pickMany＋cost.action の支払い本体。bodyIds.length 体ぶんのコストを pay 経由で支払い、
// bounce 経路では支払い完了後に各個体を reviveFinishInternal で残す（destroy 経路は destroyGroup.pickMany へ記録済みなので noop）
export function startRevivePickManyPayAction(
    state: GameState,
    ownerPid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    bodyIds: readonly string[],
    mode: "destroy" | "bounce",
): boolean {
    const costAction = effect.cost?.action
    if (!costAction || bodyIds.length === 0) return false
    const scaled = scaleReviveCostAction(costAction, bodyIds.length)
    if (!scaled) return false
    const sourceName = getCard(source.cardId).name
    if (mode === "destroy") {
        // destroy 経路は呼び出し側で destroyGroup.pickMany へ記録済みのため、コストアクションを直接解決する
        resolveAction(state, ownerPid, source, scaled)
        return true
    }
    const finishes: EffectAction[] = bodyIds.map((id) => {
        const inst = state.players[ownerPid].field.spirits.find((s) => s.instanceId === id) ?? state.players[ownerPid].field.ultimates.find((s) => s.instanceId === id)
        const rested = "keepState" in effect.revived ? inst?.isRested === true : "rested" in effect.revived ? effect.revived.rested : true
        return {
            type: "reviveFinishInternal",
            targetInstanceId: id,
            sourceInstanceId: source.instanceId,
            effectId: effect.id,
            rested,
            sourceName,
            mode: "bounce",
        }
    })
    const thenAction: EffectAction = finishes.length === 1 ? finishes[0]! : { type: "sequence", actions: finishes }
    resolveAction(state, ownerPid, source, {
        type: "pay",
        confirmed: true,
        cost: scaled,
        then: thenAction,
    })
    return true
}

// cost.ownLifeOneToSelf（BS33-046-1・BS48-070・CB09-056）の支払い可否と支払い本体。
// 破壊・消滅（revive.ts）と戻し（bounceStayChoice.ts）で共用する。
// [ソウルコア]がライフにあるときの選択（needsLifeSoulChoice）は呼び出し側が聞き、答えを soulFromLife で渡す
export function canPayOwnLifeOneToSelf(state: GameState, ownerPid: PlayerId, inst: CardInstance): string | null {
    return state.players[ownerPid].life <= 0 || !canPayLife(state, lifeCostQuery(ownerPid, 1, inst)) ? "ライフを減らせない" : null
}

export function payOwnLifeOneToSelf(state: GameState, ownerPid: PlayerId, inst: CardInstance, effect: ReviveDef, soulFromLife?: boolean): boolean {
    const player = state.players[ownerPid]
    if (canPayOwnLifeOneToSelf(state, ownerPid, inst) !== null) return false
    const { taken } = takeLifeCores(state, ownerPid, 1, "instance", { toInstanceId: inst.instanceId, ...(soulFromLife ? { soulFromLife: true } : {}) })
    recordLifeLoss(state, ownerPid, taken, inst, "cost")
    inst.cores += taken
    log(state, `${player.name}はライフのコア${taken}個を${getCard(inst.cardId).name}に置いた。（残りライフ${player.life}）`)
    if (settleLifeZero(state, ownerPid) !== "lost") {
        fireLifeLostTriggers(state, ownerPid, {
            lifeReduced: taken,
            lifeLossCause: { pid: ownerPid, kind: "cost", sourceInst: inst },
            ...(effect.cost?.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}),
            ...(effect.cost?.denyBurstEffect === true ? { burstEffectDeniedFor: "both" as const } : {}),
        }, "ownFirst")
    }
    return true
}

// cost.ownLifeOneToTrash（F5253-14・BS52-055）：自分のライフのコア1個を自分のトラッシュに置く。
// 破壊（revive.ts）と戻し（bounceStayChoice.ts）で共用する。
export function canPayOwnLifeOneToTrash(state: GameState, ownerPid: PlayerId, inst: CardInstance): string | null {
    if (state.players[ownerPid].life <= 0 || !canPayLife(state, lifeCostQuery(ownerPid, 1, inst))) return "ライフを減らせない"
    if (soulCoreToTrashBlocked(state, ownerPid) && normalLifeOf(state, ownerPid) <= 0) return "[ソウルコア]はトラッシュに置けない"
    return null
}

export function payOwnLifeOneToTrash(state: GameState, ownerPid: PlayerId, inst: CardInstance, effect: ReviveDef, soulFromLife?: boolean): boolean {
    const player = state.players[ownerPid]
    if (canPayOwnLifeOneToTrash(state, ownerPid, inst) !== null) return false
    const { taken } = takeLifeCores(state, ownerPid, 1, "trash", { ...(soulFromLife ? { soulFromLife: true } : {}) })
    recordLifeLoss(state, ownerPid, taken, inst, "cost")
    player.trashCores += taken
    log(state, `${player.name}はライフのコア${taken}個をトラッシュに置いた。（残りライフ${player.life}）`)
    if (settleLifeZero(state, ownerPid) !== "lost") {
        fireLifeLostTriggers(state, ownerPid, {
            lifeReduced: taken,
            lifeLossCause: { pid: ownerPid, kind: "cost", sourceInst: inst },
            ...(effect.cost?.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}),
        }, "ownFirst")
    }
    return true
}

// cost.kourinStack（BS40-052・CB08-032）で重ねられる手札の添字一覧。条件は無視できず（Q6415。
// BS42-025 は mode.condition:"ignore"）、[ソウルコア]の扱いもその回の重ね方どおりに判定する（KOURIN.md §4）
export function kourinStackCandidates(state: GameState, ownerPid: PlayerId, inst: CardInstance, effect: ReviveDef): number[] {
    const mode = effect.cost?.kourinStack
    if (!mode) return []
    if (!canPayEffectFlashTax(state, ownerPid)) return []
    return state.players[ownerPid].hand.flatMap((id, i) => {
        if (mode.pick && !matchesPick(id, mode.pick, zoneCardCostAs(state, ownerPid, getCard(id), "hand"), undefined, state, ownerPid)) {
            return []
        }
        return typeof kourinCheckCard(state, ownerPid, id, mode, inst.instanceId, { allowWaitingTarget: true }) === "string"
            ? []
            : [i]
    })
}

// cost.kourinStack の重ねる手順。待機（破壊・戻し）を解いて同じ状態で残ったあとに、
// 通常の《煌臨》と同じ手順（doKourinByMode）で重ねる。『煌臨時』も「《煌臨》したとき」も通常どおり起きる（BS40-052-2）
export function applyKourinStack(state: GameState, ownerPid: PlayerId, inst: CardInstance, effect: ReviveDef, cardId: string): void {
    const mode = effect.cost?.kourinStack
    if (!mode) return
    const tax = chargeEffectFlashUse(state, ownerPid, {
        paid: false,
        again: { type: "kourinStackFlashInternal", pid: ownerPid, instanceId: inst.instanceId, cardId, mode, flashTaxPaid: true },
        selfInstanceId: inst.instanceId,
    })
    if (tax !== "go") return
    const result = doKourinByMode(state, ownerPid, cardId, inst.instanceId, mode, () => {})
    if (result === "failed") {
        log(state, `${getCard(cardId).name}は《煌臨》できなくなったため、重ねなかった。`)
    }
}

export const kourinStackFlashInternalHandler: ActionHandler<"kourinStackFlashInternal"> = (ctx, action) => {
    const { state } = ctx
    const inst = fieldInstanceAnyZone(state.players[action.pid], action.instanceId)
    if (!inst) return
    const result = doKourinByMode(state, action.pid, action.cardId, inst.instanceId, action.mode, () => {})
    if (result === "failed") {
        log(state, `${getCard(action.cardId).name}は《煌臨》できなくなったため、重ねなかった。`)
    }
}

// cost.sourceCoresToTrash の支払い可否と支払い本体（revive.ts・revivePickMany.ts・bounceStayChoice.ts で共用）。
// Q13863（F1012-8）：revived.keepState で発生源自身も残す側に含まれるときは、支払った後のコアが Lv1 コスト以上でなければ払えない
export function canPaySourceCoresToTrash(
    state: GameState,
    ownerPid: PlayerId,
    source: CardInstance | undefined,
    effect: ReviveDef,
    sourceIncludedInRevived: boolean,
): string | null {
    const need = effect.cost?.sourceCoresToTrash
    if (need === undefined) return null
    if (!source) return "コアが足りない"
    const player = state.players[ownerPid]
    const payable = soulCoreToTrashBlocked(state, ownerPid) ? normalCoresOn(player, source) : source.cores
    if (payable < need) return "コアが足りない"
    if (coreRemovalAllowed(state, { ownerPid, target: source, amount: need, cause: "cost", actorPid: ownerPid }) < need) return "コアが足りない"
    if ("keepState" in effect.revived && sourceIncludedInRevived && source.cores - need < instMinLevelCores(source)) return "コアが足りない"
    return null
}

export function paySourceCoresToTrash(
    state: GameState,
    ownerPid: PlayerId,
    source: CardInstance | undefined,
    effect: ReviveDef,
    sourceIncludedInRevived: boolean,
): boolean {
    const need = effect.cost?.sourceCoresToTrash
    if (need === undefined) return true
    if (!source || canPaySourceCoresToTrash(state, ownerPid, source, effect, sourceIncludedInRevived) !== null) return false
    const player = state.players[ownerPid]
    if (soulCoreOnInstance(player, source.instanceId) && normalCoresOn(player, source) < need) {
        moveSoulCore(player, { zone: "trash" })
    }
    source.cores -= need
    player.trashCores += need
    checkNexusDeplete(state, ownerPid, source, ownerPid)
    if (!sourceIncludedInRevived && source.waiting === undefined && findBattler(player, source.instanceId) && wouldDeplete(state, ownerPid, source)) {
        destroySpirit(state, ownerPid, source.instanceId, "deplete")
    }
    return true
}

// 破壊・消滅（revive.ts）と、手札・デッキ等へ戻るとき（bounceStayChoice.ts）で同じ判定を使う
export function matchesRevivePhaseTurn(state: GameState, ownerPid: PlayerId, phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" }): boolean {
    if (!phaseTurn) return true
    if (phaseTurn.phase !== undefined && state.phase !== phaseTurn.phase) return false
    if (phaseTurn.turn === "own" && ownerPid !== state.turnPlayer) return false
    if (phaseTurn.turn === "opponent" && ownerPid === state.turnPlayer) return false
    return true
}
