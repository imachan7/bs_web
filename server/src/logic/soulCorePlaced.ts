// [ソウルコア]を置く移動と、その出来事 soulCorePlaced（部品 G）の配線。
// 位置を書き換えるのは soulCore.ts の moveSoulCore だけ。ここは「置かれた」出来事を
// 両者のフィールド発生源へ渡すためだけの薄い包みで、soulCore.ts ↔ fieldEventTriggers.ts の循環を避ける。
// 置き先（個体／リザーブ／トラッシュ）と原因（【覚醒】／効果／操作）は出来事の引数で渡し、
// 「このスピリット」は主語の絞り込み（selfOnly）で書く。支払いでトラッシュへ送る経路では発火しない
// （2026-12-12 判断。取り込み時に確認）。
import type { CardInstance, CardType, GameState, PlayerId, SoulCoreLocation } from "../type"
import { findBattler, findNexus, opponentOf } from "./GameState"
import { moveSoulCore } from "./soulCore"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { ownSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"

// 置かれた原因。effect のときは、その効果の持ち主・種別・発生源個体も引数で渡す
// （「自分のスピリットの効果で」は causedByOwnEffect:"spirit" で絞る）
export interface SoulCorePlacedCause {
    by: "awaken" | "effect" | "manual"
    effectPid?: PlayerId
    effectType?: CardType
    effectInstanceId?: string
}

// ソウルコアを to へ移し、実際に置かれた（元の場所と違う）ときは soulCorePlaced を発火する。
// 戻り値: 実際に移動したか
export function moveSoulCoreWithTrigger(
    state: GameState,
    pid: PlayerId,
    to: SoulCoreLocation,
    cause: SoulCorePlacedCause,
    fromInst?: CardInstance,
): boolean {
    const player = state.players[pid]
    const before = player.soulCore
    if (before === null) return false
    const samePlace =
        before.zone === to.zone && (to.zone !== "instance" || (before.zone === "instance" && before.instanceId === to.instanceId))
    if (samePlace) return false
    moveSoulCore(player, to, fromInst)
    fireSoulCorePlaced(state, pid, to, cause)
    return true
}

// 置かれた出来事だけを発火する。【覚醒】のように、移動の後に通常コアの移動や
// ログ・回復が続く手順では、手順を終えてからこれを呼ぶ（途中の盤面で誘発を解かない）
export function fireSoulCorePlaced(state: GameState, pid: PlayerId, to: SoulCoreLocation, cause: SoulCorePlacedCause): void {
    // 除外はどこにも「置かれない」ので soulCorePlaced は出さない（ソウルドライブの発揮は ownKeywordActivated が伝える）
    if (to.zone === "removed") return
    const player = state.players[pid]
    const inst = to.zone === "instance" ? (findBattler(player, to.instanceId) ?? findNexus(player, to.instanceId)) : undefined
    const eventInfo = {
        soulCoreOwnerPid: pid,
        soulCoreTo: to.zone,
        soulCoreBy: cause.by,
        ...(cause.effectPid !== undefined ? { causePid: cause.effectPid } : {}),
        ...(cause.effectType !== undefined ? { causeType: cause.effectType } : {}),
        ...(cause.effectInstanceId !== undefined ? { sourceInstanceId: cause.effectInstanceId } : {}),
    }
    for (const fieldPid of [pid, opponentOf(pid)] as const) {
        const extra = to.zone === "reserve" && fieldPid === pid ? ownSoulCoreToReserveHandItems(state, pid) : undefined
        fireFieldEventTriggers(state, fieldPid, "soulCorePlaced", inst ? { pid, inst } : undefined, undefined, undefined, undefined, eventInfo, undefined, extra)
    }
}
