// 復活（reviveOnDestroy）の確認が出るかの下見と、プレイヤーの承認・コスト選択・辞退を受ける処理。
// revive.ts（tryReviveOnDestroy）を呼ぶ一方向依存。
import { isTrashWaiting } from "../../../shared/rules/waiting"
import type { DestroyContext, GameState, PendingChoice, PlayerId } from "../type"
import { findBattler, getCard, log } from "./GameState"
import { destroySpirit } from "./removal"
import { tryReviveOnDestroy } from "./revive"
import { revertDestroyGroupUsage } from "./triggers"

// この個体を今このコンテキストで破壊しようとしたとき、
// 「破壊される代わりに復活させますか？」の確認が出るか（**副作用なし**）。
// 同時破壊で解決順をターンプレイヤーに聞くかどうかの判定にだけ使う
export function wouldAskReviveConfirm(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    context?: DestroyContext,
): boolean {
    const inst = findBattler(state.players[ownerPid], instanceId)
    if (!inst) return false
    return tryReviveOnDestroy(state, ownerPid, inst, context, undefined, true, "confirm")
}

// 保留していた復活の確認で「復活させる」が選ばれたときの後処理。
// ここで初めてコストを支払い、復活先（場に残る／手札へ戻る）を適用する。
// コストを払えなければ復活は成立せず、そのまま破壊する
export function applyReviveConfirm(
    state: GameState,
    entry: NonNullable<PendingChoice["reviveConfirm"]>,
): void {
    const player = state.players[entry.pid]
    const inst = findBattler(player, entry.instanceId)
    if (!inst) return // 確認を出したあとに場から居なくなっていたら何もしない
    // 保留したときと同じ判定経路を、対象のエントリだけに絞って**確定モード**で通す
    // （forced 指定時は optional の保留分岐に入らない）。コストが払えない等で成立しなければ破壊する
    if (!tryReviveOnDestroy(state, entry.pid, inst, entry.context, { effectId: entry.effectId, skipConfirm: true, ...(entry.sourceInstanceId !== undefined ? { sourceInstanceId: entry.sourceInstanceId } : {}) })) {
        log(state, `${getCard(inst.cardId).name}：条件を満たさないため発動しなかった。`)
        declineReviveConfirm(state, entry)
        return
    }
    // 復活が成立した＝破壊されていない（場に残る／手札へ戻るのどちらでも）
    state.lastReviveDestroyed = false
}

// 「フィールドに残る」のコストの選択（reviveCostPick）に答えたときの後処理。
// 選んだ対象でコストを払って復活を確定させる。選んだ候補がもう使えなくなっていたら不発＝破壊する
export function applyReviveCostPick(
    state: GameState,
    entry: NonNullable<PendingChoice["reviveCostPick"]>,
    instanceId?: string,
    cardIndex?: number,
    source?: { fromHand?: true; tegamotoCardId?: string; soulFromLife?: boolean; kourinOriginKey?: string; replaceVoidCoreWithDraw?: boolean; afterCostPaid?: true },
): void {
    const player = state.players[entry.pid]
    const inst = findBattler(player, entry.instanceId)
    if (!inst) return // 選択を出したあとに場から居なくなっていたら何もしない
    if (
        !tryReviveOnDestroy(state, entry.pid, inst, entry.context, { effectId: entry.effectId, skipConfirm: true, ...(entry.sourceInstanceId !== entry.instanceId ? { sourceInstanceId: entry.sourceInstanceId } : {}) }, undefined, undefined, undefined, {
            ...(instanceId !== undefined ? { instanceId } : {}),
            ...(cardIndex !== undefined ? { cardIndex } : {}),
            ...(entry.pickedCardIndices ? { pickedCardIndices: entry.pickedCardIndices } : {}),
            ...source,
        })
    ) {
        log(state, `${getCard(inst.cardId).name}：条件を満たさないため発動しなかった。`)
        declineReviveConfirm(state, entry)
        return
    }
    state.lastReviveDestroyed = false
}

// 保留していた復活の確認で「復活させない」が選ばれたときの後処理。見送っていた破壊をここで行う
export function declineReviveConfirm(
    state: GameState,
    entry: NonNullable<PendingChoice["reviveConfirm"]>,
): void {
    const player = state.players[entry.pid]
    const inst = findBattler(player, entry.instanceId)
    if (!inst) return
    log(state, `${player.name}の${getCard(inst.cardId).name}は復活しなかった。`)
    // 同時破壊グループの仮消費を戻す（このsourceInstanceIdはscope:"self"のときは元々マークしていないので
    // 何もしない。次に破壊される1体でまたこの発生源の枠を提示できるようにする。fix/destroyed-trigger-once）
    revertDestroyGroupUsage(state, entry.sourceInstanceId, entry.effectId)
    // 待機の列の中で断った（破壊待機・消滅待機 F4）：待機のまま、列の続き（他の「残る」・破壊時など）と
    // 確定へ進む。破壊をやり直すと誘発の列が組み直され、既に断った『破壊時』確認が再表示される（#1524）。
    // 確定は列の後ろの destroyCommit／destroyBatch／derivedSettle が受け持つので、ここでは何もしない。
    // 消滅待機は消滅のまま進み、破壊に変えない
    if (isTrashWaiting(inst)) {
        state.lastReviveDestroyed = true
        return
    }
    // 待機に入る前に保留されていた確認（pendingReviveConfirms）を断った場合だけ、見送っていた破壊をここで行う。
    // 破壊バッチが中断から再開したときに「破壊できた数」へ算入できるよう結果を残す
    state.lastReviveDestroyed = destroySpirit(
        state,
        entry.pid,
        entry.instanceId,
        "destroy",
        entry.context,
        { skipRevive: true },
    )
}
