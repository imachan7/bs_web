// ネクサスの破壊（removal.ts から移設。removal.ts が再エクスポートする）
import { instColors } from "../../../shared/rules"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { instanceHasSoulCore } from "../../../shared/rules/soulCore"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import type { CardInstance, DestroyContext, EffectAction, EventBurstCheck, GameState, PlayerId, ResumeFrame } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { destroyDenial } from "./destroyGate"
import { destroyedCoresGoToTrash, resolveAction } from "./EffectModules"
import { fireFieldEventTriggers, type FieldEventExtraItem } from "./fieldEventTriggers"
import { getCard, log, opponentOf, pushResumeFrames, resolveInOrder } from "./GameState"
import { eventBurstsFrame, fireEventBursts } from "./keywords/burst"
import { nexusReviveSource } from "./nexusRevive"
import { takeNexusOffField } from "./nexusZone"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { notifyOwnGrandwalkerDestroyed } from "./grandwalkerDestroyedSummon"
import { byOpponentEffectOf, isOwnEffectsSuppressedByRemoval } from "./removal"
import { collectNexusLeaveRebirths, notifyTrashGained } from "./rebirth"
import { ownBraveOrNexusDestroyedByOpponentHandItems, ownDestroyedByOpponentHandItems, ownNexusDestroyedHandItems } from "./tenseiHandSummon"

// ネクサスを破壊する。破壊耐性（nexusIndestructible）で不発なら false（呼び出し側はカウント・ドロー処理の可否を判定する）。
// after＝破壊がコミットで確定したときにだけ解決するアクション（「相手のネクサスを破壊したときドローする」等。
// ネクサス版 reviveOnDestroy で場に残ったときは解決されない）
export function destroyNexus(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    context?: DestroyContext,
    after?: { actorPid: PlayerId; action: EffectAction },
): boolean {
    const player = state.players[ownerPid]
    const index = nexusInstances(player).findIndex(
        (n) => n.instanceId === instanceId,
    )
    if (index === -1) return false
    const inst = nexusInstances(player)[index]
    if (!inst) return false
    const denial = destroyDenial(state, {
        ownerPid,
        target: inst,
        cause: "effect",
        ...(context?.sourcePid !== undefined ? { actorPid: context.sourcePid } : {}),
        ...(context?.sourceType !== undefined ? { sourceType: context.sourceType } : {}),
        ...(context?.sourceColors !== undefined ? { sourceColors: context.sourceColors } : {}),
        ...(context?.sourceCardId !== undefined ? { sourceCardId: context.sourceCardId } : {}),
        ...(context?.pierce !== undefined ? { pierce: context.pierce } : {}),
    })
    if (denial !== null) {
        log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）は破壊されなかった（${denial}）。`)
        return false
    }
    // 破壊待機状態のネクサスは、そこからさらに破壊されない（TIMING_CHART.md §1.5）
    if (isTrashWaiting(inst)) return false
    // この間もネクサスの効果（誘発・継続効果）は普通に働く（2026-08-14 ユーザー確認）
    inst.waiting = { kind: "destroy", event: inst.instanceId, ...(instanceHasSoulCore(state, inst) ? { soulCoreAtLeave: true as const } : {}) } // 控えだけ（ネクサス自身の誘発は fieldEvent 経由で、この印を読む節はまだ無い）
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）は破壊された。`)
    // 直近に破壊されたネクサスを記録する（「その破壊されたネクサス」を参照する効果用）
    state.lastDestroyedNexus = { pid: ownerPid, cardId: zoneCardId(inst) }
    const effectActorPid = context?.sourceType !== undefined ? context.sourcePid : undefined
    const destroyer =
        context?.sourcePid !== undefined && context?.sourceType !== undefined
            ? {
                  pid: context.sourcePid,
                  sourceType: context.sourceType,
                  families: context.sourceFamilies ?? (context.sourceCardId !== undefined ? [...getCard(context.sourceCardId).family] : []),
              }
            : undefined
    const suppressOwn =
        context?.suppressOwnEffects === true ||
        (typeof context?.suppressOwnEffects === "object" &&
            ("color" in context.suppressOwnEffects
                ? instColors(inst).includes(context.suppressOwnEffects.color)
                : getCard(inst.cardId).cost <= context.suppressOwnEffects.maxCost)) ||
        isOwnEffectsSuppressedByRemoval(state, ownerPid, inst, "destroy", context)
    const effectId = context?.effectId ?? state.currentEffectSource?.effectId
    if (effectId !== undefined && inst.waiting.kind === "destroy") {
        // 効果の中：待機に入れるだけ。列と確定は効果の出口（derivedSettle）
        inst.waiting.effectId = effectId
        inst.waiting.nexus = { byOpponentEffect: byOpponentEffectOf(context, ownerPid), ...(effectActorPid !== undefined ? { effectActorPid } : {}), ...(after ? { after } : {}), ...(suppressOwn ? { suppressOwnEffects: true as const } : {}), ...(destroyer ? { destroyer } : {}) }
        return true
    }
    driveNexusDestruction(state, ownerPid, inst, byOpponentEffectOf(context, ownerPid), after, suppressOwn, effectActorPid, destroyer)
    return true
}

// ネクサスの破壊で誘発するものを items へ集める（効果の出口では他の破壊の列と1本にするため、集める部分だけ分けてある）
// suppressOwnEffects（F13③）：破壊されたネクサス自身を発生源とする項目と、「フィールドに残す」項目を出さない
// （スピリット側の suppressOwnEffects の定義と揃える。Q25387）
export function collectNexusDestructionItems(state: GameState, ownerPid: PlayerId, inst: CardInstance, byOpponentEffect: boolean, items: CollectedTrigger[], suppressOwnEffects = false, effectActorPid?: PlayerId): void {
    const collectedFrom = items.length
    const guard = { pendingDestructionOf: inst.instanceId }
    // 破壊した/された側を問わず両陣営のフィールドから。バウンスはここを通らない
    const ownInfo = effectActorPid === ownerPid ? { ...guard, byOwnEffect: true as const } : guard
    const oppPid = opponentOf(ownerPid)
    const oppInfo = effectActorPid === oppPid ? { ...guard, byOwnEffect: true as const } : guard
    fireFieldEventTriggers(state, ownerPid, "anyNexusDestroyed", undefined, undefined, undefined, undefined, ownInfo, undefined, undefined, undefined, undefined, items)
    fireFieldEventTriggers(state, oppPid, "anyNexusDestroyed", undefined, undefined, undefined, undefined, oppInfo, undefined, undefined, undefined, undefined, items)
    const revive = suppressOwnEffects ? null : nexusReviveSource(state, ownerPid, inst, byOpponentEffect)
    const extraItems: FieldEventExtraItem[] = [
        // 破壊されたネクサス自身の『破壊時』（BS43-087『配置/破壊時』）。スピリットと同じく列の先頭グループ
        ...(!suppressOwnEffects && getCard(inst.cardId).effects.some((e) => e.kind === "triggered" && e.trigger === "onDestroy")
            ? [{
                  key: `selfOnDestroy:${inst.instanceId}`,
                  label: `${state.players[ownerPid].name}の${getCard(inst.cardId).name}（破壊時）`,
                  action: { type: "resolveOwnDestroyTriggers" as const, instanceId: inst.instanceId, ...(byOpponentEffect ? { byOpponent: true as const } : {}) },
                  selfInstanceId: inst.instanceId,
                  actorPid: ownerPid,
                  requiresPendingDestructionOf: inst.instanceId,
                  first: true as const,
              }]
            : []),
        ...(revive
        ? [
              {
                  key: `nexusRevive:${revive.source.instanceId}`,
                  label: `${getCard(revive.source.cardId).name}（フィールドに残す）`,
                  action: { type: "applyNexusReviveOnDestroy" as const, instanceId: inst.instanceId, byOpponentEffect },
                  selfInstanceId: inst.instanceId,
                  actorPid: ownerPid,
                  requiresPendingDestructionOf: inst.instanceId,
              },
          ]
        : []),
        ...(byOpponentEffect ? ownDestroyedByOpponentHandItems(state, ownerPid, inst, inst.waiting?.event ?? inst.instanceId, inst.instanceId) : []),
        ...ownNexusDestroyedHandItems(state, ownerPid, inst, byOpponentEffect, inst.waiting?.event ?? inst.instanceId, inst.instanceId),
        ...(byOpponentEffect ? ownBraveOrNexusDestroyedByOpponentHandItems(state, ownerPid, [inst], inst.waiting?.event ?? inst.instanceId, inst.instanceId) : []),
    ]
    // 破壊されたネクサス自身は破壊待機状態でまだ場にいるので、そのネクサス自身が持つ形も走査に含まれる。
    // eventColors を渡さないと fieldEvent.colorFilter が常に外れる
    fireFieldEventTriggers(state, ownerPid, "ownNexusDestroyed", undefined, instColors(inst), undefined, undefined, { byOpponentEffect, ...guard, eventTargetIds: [inst.instanceId] }, undefined, extraItems, undefined, undefined, items)
    collectNexusLeaveRebirths(state, ownerPid, inst, "destroy", byOpponentEffect, suppressOwnEffects, items, `nexusDestroy:${inst.instanceId}`)
    if (suppressOwnEffects) {
        // 今回集めた分から、破壊されたネクサス自身を発生源とする項目（frame.levelRecheck が発生源の個体を持つ）を落とす
        for (let i = items.length - 1; i >= collectedFrom; i--) {
            const frame = items[i]!.frame
            if (frame.kind === "action" && frame.levelRecheck?.instanceId === inst.instanceId) items.splice(i, 1)
        }
    }
}

// ネクサスの破壊処理（＞６）。この破壊で誘発するものは**すべて1つの列**に並べ、ターンプレイヤーが1つずつ選んで解決する
// （スピリットと同じ。2026-11-14 ユーザー確認。#553。docs/design/TIMING_CHART.md §1.5）。
// 「疲労させて残す」「フィールドに戻す」が先に解決して破壊待機が解除されたら、列の残りは発揮しない
export function driveNexusDestruction(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byOpponentEffect: boolean,
    after?: { actorPid: PlayerId; action: EffectAction },
    suppressOwnEffects = false,
    effectActorPid?: PlayerId,
    destroyer?: { pid: PlayerId; sourceType: import("../type").CardType; families: string[] },
): void {
    const items: CollectedTrigger[] = []
    collectNexusDestructionItems(state, ownerPid, inst, byOpponentEffect, items, suppressOwnEffects, effectActorPid)
    resolveInOrder(state, items, {
        skip: (i) => i.skip?.() === true,
        resolve: (i) => i.run(),
        frame: (i) => i.frame,
        askOrder: { pid: state.turnPlayer, label: (i) => i.label, key: (i) => i.key },
    })
    finishNexusDestruction(state, ownerPid, inst, byOpponentEffect, after, destroyer)
}

// 列を解決し終えたら確定する。after（破壊した側の「破壊したとき〜」）とバーストは、実際にトラッシュへ置いたときだけ
// （「残す」も「フィールドに戻す」も破壊待機の解除で、破壊は無かったことになる。2026-11-14 ユーザー確認）
function finishNexusDestruction(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    byOpponentEffect: boolean,
    after?: { actorPid: PlayerId; action: EffectAction },
    destroyer?: { pid: PlayerId; sourceType: import("../type").CardType; families: string[] },
): void {
    if (state.pendingChoice && !state.winner) {
        // 列（とその項目の続き）の後ろに積む（suspendDestroyCommit と同じ）
        pushResumeFrames(state, [{ kind: "destroyNexusCommit", pid: ownerPid, instanceId: inst.instanceId, byOpponentEffect, ...(after ? { after } : {}), ...(destroyer ? { destroyer } : {}) }])
        return
    }
    const colors = instColors(inst)
    if (!commitPendingNexusDestruction(state, ownerPid, inst)) return
    if (getCard(inst.cardId).nexusKind === "grandwalker") notifyOwnGrandwalkerDestroyed(state, ownerPid, inst)
    if (after) resolveAction(state, after.actorPid, null, after.action)
    if (state.winner) return
    const checks: EventBurstCheck[] = [
        { pid: ownerPid, event: "anyNexusDestroyed", ...(destroyer ? { info: { destroyedOwnerPid: ownerPid, destroyer } } : {}) },
        { pid: opponentOf(ownerPid), event: "anyNexusDestroyed", ...(destroyer ? { info: { destroyedOwnerPid: ownerPid, destroyer } } : {}) },
        { pid: ownerPid, event: "ownNexusDestroyed", colors, info: { byOpponentEffect } },
    ]
    if (state.pendingChoice) pushResumeFrames(state, [eventBurstsFrame(state, checks)])
    else fireEventBursts(state, checks)
}

export function resumeDestroyNexusCommit(
    state: GameState,
    frame: Extract<ResumeFrame, { kind: "destroyNexusCommit" }>,
): void {
    const inst = nexusInstances(state.players[frame.pid]).find((n) => n.instanceId === frame.instanceId)
    if (!inst || !isTrashWaiting(inst)) return
    finishNexusDestruction(state, frame.pid, inst, frame.byOpponentEffect, frame.after, frame.destroyer)
}

export function commitPendingNexusDestruction(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
): boolean {
    // 戻り値＝実際にトラッシュへ置いたか（reviveOnDestroy で待機が解除済みのときは false）
    if (!isTrashWaiting(inst)) return false
    const player = state.players[ownerPid]
    let soulToReserve = false
    const coresToTrash = destroyedCoresGoToTrash(state, ownerPid, "nexus")
    const left = takeNexusOffField(state, ownerPid, inst.instanceId, () => { soulToReserve = true }, coresToTrash)
    delete inst.waiting
    if (left === undefined) return false
    player.trashCards.push(zoneCardId(inst))
    notifyTrashGained(state, ownerPid, [zoneCardId(inst)])
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
    return true
}
