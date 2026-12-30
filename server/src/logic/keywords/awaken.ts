// 【覚醒】：フラッシュタイミングに、自分のスピリットのコアをこのスピリットへ移せるか
import { coreRemovalAllowed } from "../coreGate"
import { normalCoresOn, normalReserveOf, soulCoreInReserve, soulCoreOnInstance } from "../soulCore"
import { findSpirit } from "../GameState"
import { AWAKEN_FROM_RESERVE, canAwaken, canAwakenFromReserve, flashUseDenial } from "../../../../shared/rules"
import type { GameState, PlayerId } from "../../type"

export function validateAwaken(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    fromInstanceId: string,
    count: number,
    includeSoulCore?: boolean,
): string | null {
    if (!state.isFlashTiming) return "フラッシュタイミングではありません"
    if (state.battle && pid !== state.priorityPlayer) {
        return "現在フラッシュの優先権がありません"
    }
    const flashDenial = flashUseDenial(state, pid, instanceId)
    if (flashDenial) return flashDenial
    const player = state.players[pid]
    const target = findSpirit(player, instanceId)
    if (!target) return "覚醒するスピリットが見つかりません"
    // 覚醒の保持判定はクライアントの覚醒バッジ表示と同一の共有実装（静的キーワードのレベル指定を尊重する）
    if (!canAwaken(state, pid, target)) return "このスピリットは【覚醒】を持ちません"
    if (count < 1) return "移動するコア数が不正です"
    if (instanceId === fromInstanceId) return "移動元と移動先が同じです"
    // ディノゾールLv2：【覚醒】の効果が「自分のスピリット上か自分のリザーブから」に書き換わっている間だけ、
    // リザーブを移動元にできる（番兵 AWAKEN_FROM_RESERVE）
    if (fromInstanceId === AWAKEN_FROM_RESERVE) {
        if (!canAwakenFromReserve(state, pid, target)) {
            return "リザーブから【覚醒】できる効果がありません"
        }
        if (player.reserve < count) return "リザーブのコアが足りません"
        if (includeSoulCore === true && !soulCoreInReserve(player)) return "リザーブに[ソウルコア]がありません"
        if (includeSoulCore === false && normalReserveOf(player) < count) return "リザーブの通常コアが足りません"
        return null
    }
    const from = findSpirit(player, fromInstanceId)
    if (!from) return "コアの移動元スピリットが見つかりません"
    if (from.cores < count) return "移動元のコアが足りません"
    if (includeSoulCore === true && !soulCoreOnInstance(player, from.instanceId)) return "移動元に[ソウルコア]がありません"
    if (includeSoulCore === false && normalCoresOn(player, from) < count) return "移動元の通常コアが足りません"
    const soulMode = includeSoulCore === true ? (count === 1 ? "soulOnly" : "any") : includeSoulCore === false ? "normalOnly" : "any"
    if (coreRemovalAllowed(state, { ownerPid: pid, target: from, amount: count, cause: "effect", actorPid: pid, soulMode }) < count) return "そのスピリットのコアは取り除けません"
    return null
}
