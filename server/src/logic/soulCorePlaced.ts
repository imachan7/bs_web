// [ソウルコア]を個体へ置く移動と、その誘発（部品 G）の配線。
// 位置を書き換えるのは soulCore.ts の moveSoulCore だけ。ここは「置かれた」出来事を
// fireTrigger へ渡すためだけの薄い包みで、soulCore.ts ↔ triggers.ts の循環を避ける。
import type { CardInstance, GameState, PlayerId, SoulCoreLocation } from "../type"
import { findBattler, findNexus } from "./GameState"
import { moveSoulCore } from "./soulCore"
import { fireTrigger } from "./triggers"

// ソウルコアを to へ移し、移動先が個体で実際に置かれた（元の場所と違う）ときは
// soulCorePlacedOnSelf を発火する。byAwaken＝【覚醒】で置かれたか（引数で渡す）。
// 戻り値: 実際に移動したか
export function moveSoulCoreWithTrigger(
    state: GameState,
    pid: PlayerId,
    to: SoulCoreLocation,
    opts?: { byAwaken?: boolean; fromInst?: CardInstance },
): boolean {
    const player = state.players[pid]
    const before = player.soulCore
    if (before === null) return false
    const samePlace =
        before.zone === to.zone && (to.zone !== "instance" || (before.zone === "instance" && before.instanceId === to.instanceId))
    if (samePlace) return false
    moveSoulCore(player, to, opts?.fromInst)
    if (to.zone === "instance") {
        const inst = findBattler(player, to.instanceId) ?? findNexus(player, to.instanceId)
        if (inst) fireSoulCorePlaced(state, pid, inst, opts?.byAwaken === true)
    }
    return true
}

// 置かれた出来事だけを発火する。【覚醒】のように、移動の後に通常コアの移動や
// ログ・回復が続く手順では、手順を終えてからこれを呼ぶ（途中の盤面で誘発を解かない）
export function fireSoulCorePlaced(state: GameState, pid: PlayerId, inst: CardInstance, byAwaken: boolean): void {
    fireTrigger(
        state, pid, inst, "soulCorePlacedOnSelf",
        undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
        undefined, undefined, undefined, undefined, undefined, undefined, byAwaken,
    )
}
