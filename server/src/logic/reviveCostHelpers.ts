// reviveOnDestroy のコスト支払い・可否判定のうち、revive.ts と bounceStayChoice.ts で共用するもの・
// 今回追加した複数枚手札破棄（handDiscardMany）の本体
import { canDiscardHand, cardHasFamily, instColors, isOnFieldAnyZone } from "../../../shared/rules"
import type { SourceCoreKeep } from "../../../shared/rules/coreGate"
import { isEffectPayPaid, resolveEffectPay } from "../../../shared/rules/effectPay"
import { grandwalkerTakeableCores, matchingGrandwalkers } from "../../../shared/rules/grandwalker"
import type { CardInstance, EffectDef, GameState, GrandwalkerCoreShare, GrandwalkerCoreTo, GrandwalkerPick, PlayerId } from "../type"
import { getCard, instMinLevelCores, log, opponentOf, summonMinCores } from "./GameState"
import { resolveAction, summonFreeFromHandIndex } from "./EffectModules"
import { ownHandDiscardModFor } from "./actions/drawDiscard"
import { coreGainAllowance, coreGainBlocked, lifeNonSoulCoreBlockedByEffect, takeCoreGainAllowance } from "./coreGainCap"
import { fireFieldEventTriggers, queueHandReduced } from "./fieldEventTriggers"
import { takeCoresFromGrandwalker } from "./grandwalker/cores"
import { handGainDenial } from "./handGate"
import { payAutoPlan } from "./payCost"
import { summonPayPlan } from "./summonCores"
import { summonDenial } from "./summonGate"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { availableReplacedLifeCores, finishReplacedLifeLoss, hasVoidCoreFromLife, takeReplacedVoidCores } from "./voidCoreReplace"
import { normalTrashOf } from "./soulCore"
import { trashUnderCards } from "./zones/underCards"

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
    if (hasVoidCoreFromLife(state)) return availableReplacedLifeCores(state, ownerPid, src, srcType, 1) < 1 ? "ライフからコアを置けない" : null
    return coreGainBlocked(state, "void", "field", instColors(src), ownerPid) || coreGainAllowance(state, ownerPid, srcType, "void", "field") < 1 ? "ボイドからコアを置けない" : null
}

export function payVoidOneToSelf(state: GameState, ownerPid: PlayerId, inst: CardInstance, source?: CardInstance, soulFromLife?: boolean): boolean {
    const src = source ?? inst
    const srcType = getCard(src.cardId).type
    if (hasVoidCoreFromLife(state)) {
        if (availableReplacedLifeCores(state, ownerPid, src, srcType, 1) < 1) return false
        const taken = takeReplacedVoidCores(state, ownerPid, src, srcType, 1, "instance", inst.instanceId, soulFromLife)
        if (taken < 1) return false
        inst.cores += 1
        log(state, `${getCard(inst.cardId).name}：ライフからコア1個を置いた。`)
        finishReplacedLifeLoss(state, ownerPid, 1)
        return true
    }
    if (coreGainBlocked(state, "void", "field", instColors(src), ownerPid)) return false
    if (takeCoreGainAllowance(state, ownerPid, srcType, "void", "field", 1) < 1) return false
    inst.cores += 1
    log(state, `${getCard(inst.cardId).name}：ボイドからコア1個を置いた。`)
    return true
}

// cost.voidOneToLife の支払い可否と支払い本体（BS44-052-2）
export function canPayVoidOneToLife(state: GameState, ownerPid: PlayerId, inst: CardInstance, source?: CardInstance): string | null {
    const src = source ?? inst
    const srcType = getCard(src.cardId).type
    if (hasVoidCoreFromLife(state)) return "ライフからライフにコアを置けない"
    const blocked = coreGainBlocked(state, "void", "life", instColors(src), ownerPid)
    if (blocked !== null) return blocked
    return coreGainAllowance(state, ownerPid, srcType, "void", "life") < 1 ? "ボイドからライフにコアを置けない" : null
}

export function payVoidOneToLife(state: GameState, ownerPid: PlayerId, inst: CardInstance, source?: CardInstance): boolean {
    const src = source ?? inst
    const srcType = getCard(src.cardId).type
    if (hasVoidCoreFromLife(state)) return false
    if (coreGainBlocked(state, "void", "life", instColors(src), ownerPid)) return false
    if (takeCoreGainAllowance(state, ownerPid, srcType, "void", "life", 1) < 1) return false
    state.players[ownerPid].life += 1
    log(state, `${getCard(inst.cardId).name}：ボイドからコア1個を自分のライフに置いた。`)
    fireFieldEventTriggers(state, opponentOf(ownerPid), "opponentLifeCoreFromVoid", undefined, undefined, undefined, 1)
    return true
}

// cost.trashNonSoulOneToLife の支払い可否と支払い本体（F46-8・BS46-018-2）
export function canPayTrashNonSoulOneToLife(state: GameState, ownerPid: PlayerId): string | null {
    const blocked = lifeNonSoulCoreBlockedByEffect(state, ownerPid)
    if (blocked !== null) return blocked
    return normalTrashOf(state.players[ownerPid]) < 1 ? "トラッシュに[ソウルコア]以外のコアがない" : null
}

export function payTrashNonSoulOneToLife(state: GameState, ownerPid: PlayerId, inst: CardInstance): boolean {
    if (lifeNonSoulCoreBlockedByEffect(state, ownerPid) !== null) return false
    const player = state.players[ownerPid]
    if (normalTrashOf(player) < 1) return false
    player.trashCores -= 1
    player.life += 1
    log(state, `${getCard(inst.cardId).name}：自分のトラッシュの[ソウルコア]以外のコア1個を自分のライフに置いた。`)
    return true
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
    resolveAction(state, ownerPid, inst, effect.then)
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
            if (!isPaid) {
                return canPayFreeSummonSurcharge(state, ownerPid, card, maintain, false, false, keep) ? [i] : []
            }
            const cost = resolveEffectPay(state, ownerPid, card, spec.pay, { fromHand: true, effectSummon: true }).cost
            return summonPayPlan(state, ownerPid, cost + maintain, false, false, keep) !== null ? [i] : []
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

// G45-3（BS45-009）：reviveOnDestroy.cost.grandwalkerCores の支払い可否と支払い本体
export function canPayGrandwalkerCores(
    state: GameState,
    ownerPid: PlayerId,
    spec: { pick: GrandwalkerPick; count: number; to: GrandwalkerCoreTo; share: GrandwalkerCoreShare },
): string | null {
    const matches = matchingGrandwalkers(state, ownerPid, spec.pick)
    const takeables = matches.map((m) => grandwalkerTakeableCores(state.players[m.pid], m.inst, spec.to))
    if (spec.share === "one") {
        return takeables.some((n) => n >= spec.count) ? null : "創界神ネクサスのコアが足りない"
    }
    const total = takeables.reduce((sum, n) => sum + n, 0)
    return total >= spec.count ? null : "創界神ネクサスのコアが足りない"
}

export function applyGrandwalkerCoresCost(
    state: GameState,
    ownerPid: PlayerId,
    spec: { pick: GrandwalkerPick; count: number; to: GrandwalkerCoreTo; share: GrandwalkerCoreShare },
    sourceName: string,
    chosenInstanceId?: string,
): { status: "done" | "failed" } | { status: "pick"; instanceIds: string[] } {
    const matches = matchingGrandwalkers(state, ownerPid, spec.pick)
    const takeableOf = (m: { pid: PlayerId; inst: CardInstance }): number => grandwalkerTakeableCores(state.players[m.pid], m.inst, spec.to)
    if (spec.share === "one") {
        const cands = matches.filter((m) => takeableOf(m) >= spec.count)
        if (cands.length === 0) return { status: "failed" }
        const picked = chosenInstanceId !== undefined ? cands.find((c) => c.inst.instanceId === chosenInstanceId) : undefined
        if (chosenInstanceId !== undefined && !picked) return { status: "failed" }
        if (!picked && cands.length > 1 && state.interactiveTargets) {
            return { status: "pick", instanceIds: cands.map((c) => c.inst.instanceId) }
        }
        const target = picked ?? cands.reduce((best, cur) => (takeableOf(cur) > takeableOf(best) ? cur : best))
        const moved = takeCoresFromGrandwalker(state, target.pid, target.inst, spec.count, spec.to, ownerPid, null, sourceName)
        return moved >= spec.count ? { status: "done" } : { status: "failed" }
    }
    // share === "spread"：複数の創界神ネクサスから分散して支払う
    const cands = matches.filter((m) => takeableOf(m) > 0)
    const total = cands.reduce((sum, m) => sum + takeableOf(m), 0)
    if (total < spec.count) return { status: "failed" }
    const picked = chosenInstanceId !== undefined ? cands.find((c) => c.inst.instanceId === chosenInstanceId) : undefined
    if (chosenInstanceId !== undefined && !picked) return { status: "failed" }
    if (!picked && cands.length > 1 && total > spec.count && state.interactiveTargets) {
        return { status: "pick", instanceIds: cands.map((c) => c.inst.instanceId) }
    }
    const ordered = picked
        ? [picked, ...cands.filter((c) => c.inst.instanceId !== picked.inst.instanceId)]
        : [...cands].sort((a, b) => takeableOf(b) - takeableOf(a))
    let remaining = spec.count
    for (const target of ordered) {
        if (remaining <= 0) break
        const take = Math.min(remaining, takeableOf(target))
        if (take <= 0) continue
        remaining -= takeCoresFromGrandwalker(state, target.pid, target.inst, take, spec.to, ownerPid, null, sourceName)
    }
    return remaining <= 0 ? { status: "done" } : { status: "failed" }
}

// G45-9（BS45-046）：reviveOnDestroy.cost.payCores（通常コスト支払い）の可否判定と実行
export function canPayReviveCores(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    amount: number,
    toHand: boolean,
): string | null {
    const keep: SourceCoreKeep | undefined = toHand ? undefined : { instanceId: inst.instanceId, keepCores: instMinLevelCores(inst) }
    return summonPayPlan(state, ownerPid, amount, false, false, keep) !== null ? null : "コストを支払えない"
}

export function payReviveCores(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    amount: number,
    toHand: boolean,
    sourceName: string,
): boolean {
    const keep: SourceCoreKeep | undefined = toHand ? undefined : { instanceId: inst.instanceId, keepCores: instMinLevelCores(inst) }
    const plan = summonPayPlan(state, ownerPid, amount, false, false, keep)
    if (!plan) return false
    payAutoPlan(state, ownerPid, amount, 0, plan)
    log(state, `${sourceName}：${amount}コストを支払った。`)
    return true
}
