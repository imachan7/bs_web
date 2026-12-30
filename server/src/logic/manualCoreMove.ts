// メインステップにプレイヤーが自分でコアを動かす操作（＋／−・[ソウルコア]の交換）の検証
import { coreRemovalAllowed } from "./coreGate"
import type { GameState, PlayerId } from "../type"
import { normalReserveOf, soulCoreInReserve, soulCoreOnInstance } from "./soulCore"
import { findNexus, instMinLevelCores, findBattler } from "./GameState"
import { coreIntakeRefused } from "../../../shared/rules"
import { checkMainTiming } from "./RuleValidator"

export function validateSwapSoulCore(state: GameState, pid: PlayerId, fromInstanceId: string, toInstanceId: string): string | null {
    if (state.battle || state.phase !== "main" || state.turnPlayer !== pid) {
        return "メインステップの自分のターンにしか交換できません"
    }
    const player = state.players[pid]
    if (fromInstanceId === toInstanceId) return "同じ個体同士では交換できません"
    const from = findBattler(player, fromInstanceId) ?? findNexus(player, fromInstanceId)
    const to = findBattler(player, toInstanceId) ?? findNexus(player, toInstanceId)
    if (!from || !to) return "自分のスピリット/アルティメット/ネクサスが見つかりません"
    if (!soulCoreOnInstance(player, fromInstanceId)) return "[ソウルコア]が載った個体を選んでください"
    if (to.cores - (soulCoreOnInstance(player, toInstanceId) ? 1 : 0) < 1) return "通常コア1個以上が置かれた個体と交換できます"
    // 「コアを取り除けない」は、プレイヤーの操作でも取り除けない。交換にも効く
    if (coreRemovalAllowed(state, { ownerPid: pid, target: from, amount: 1, cause: "player", actorPid: pid, soulMode: "soulOnly" }) < 1 || coreRemovalAllowed(state, { ownerPid: pid, target: to, amount: 1, cause: "player", actorPid: pid, soulMode: "normalOnly" }) < 1) {
        return "コアを取り除けない個体とは交換できません"
    }
    return null
}

export function validateMoveCore(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    direction: "add" | "remove",
    confirmDeplete?: true,
    // [ソウルコア]を動かすメインステップ操作（docs/design/SOULCORE.md §1.4の自由なコア移動の一部。
    // add=リザーブの[ソウルコア]をこの個体へ、remove=この個体の[ソウルコア]をリザーブへ）
    soulCore?: boolean,
): string | null {
    const timing = checkMainTiming(state, pid)
    if (timing) return timing
    const player = state.players[pid]
    // ネクサスもレベルを上げ下げできる。ネクサスの Lv1 は全カード0コアのため、維持コア判定でそのまま0まで戻せる
    const inst = findBattler(player, instanceId) ?? findNexus(player, instanceId)
    if (!inst) return "対象のカードが見つかりません"
    if (direction === "add" && coreIntakeRefused(inst)) return "このカードには、このカード自身の効果以外ではコアを置けません"
    if (soulCore) {
        // [ソウルコア]の移動検証: 通常コアの数値は不動のため reserve/cores の検証は不要。
        // 取り除くと維持コアを割るときは通常コアと同じ confirmDeplete の確認が要る
        if (direction === "add") {
            if (!soulCoreInReserve(player)) return "リザーブに[ソウルコア]がありません"
        } else {
            if (!soulCoreOnInstance(player, instanceId)) return "この個体に[ソウルコア]がありません"
            if (coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: 1, cause: "player", actorPid: pid, soulMode: "soulOnly" }) < 1) return "このカードのコアは取り除けません"
            if (inst.cores - 1 < instMinLevelCores(inst) && !confirmDeplete) {
                return "維持コア（Lv1）を下回るため[ソウルコア]を取り除けません"
            }
        }
        return null
    }
    if (direction === "add") {
        if (player.reserve < 1) return "リザーブにコアがありません"
        // 案B-inside: リザーブに[ソウルコア]しか無いなら通常の＋では動かせない（魂＋を使う）
        if (normalReserveOf(player) < 1) return "リザーブに[ソウルコア]しかありません"
    } else {
        if (inst.cores < 1) return "コアが置かれていません"
        if (inst.cores - (soulCoreOnInstance(player, instanceId) ? 1 : 0) < 1) return "このカードには[ソウルコア]しか置かれていません"
        // プレイヤーの操作でも、取り除けない系の禁止・バトル中の保護・下限が効く（2026-08-25 / 10-30 ユーザー確認）
        if (coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: 1, cause: "player", actorPid: pid, soulMode: "normalOnly" }) < 1) return "このカードのコアは取り除けません"
        const need = instMinLevelCores(inst)
        // confirmDeplete：維持コア割れを承知のうえで取り除く（doMoveCore がそのスピリットを消滅させる）。
        // クライアントが確認を取ってからこのフラグを立てる（2026-08-23 ユーザー要望）
        if (inst.cores - 1 < need && !confirmDeplete) {
            return "維持コア（Lv1）を下回るためコアを取り除けません"
        }
    }
    return null
}
