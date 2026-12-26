// reviveOnDestroy のコスト支払い・可否判定のうち、revive.ts と bounceStayChoice.ts で共用するもの・
// 今回追加した複数枚手札破棄（handDiscardMany）の本体
import { canDiscardHand, instColors, isOnFieldAnyZone } from "../../../shared/rules"
import type { CardInstance, EffectDef, GameState, PlayerId } from "../type"
import { getCard, log, opponentOf } from "./GameState"
import { resolveAction } from "./EffectModules"
import { ownHandDiscardModFor } from "./actions/drawDiscard"
import { coreGainAllowance, coreGainBlocked, lifeNonSoulCoreBlockedByEffect, takeCoreGainAllowance } from "./coreGainCap"
import { fireFieldEventTriggers, queueHandReduced } from "./fieldEventTriggers"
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
