// アタック／ブロック宣言時の「このスピリットのコアをボイドに置く」支払い（attackBlockSelfCoreToVoidToll）
import type { CardInstance, GameState, PlayerId } from "../type"
import { selfCoreToVoidToll } from "../../../shared/rules"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { getCard, log } from "./GameState"
import { destroySpirit } from "./removal"
import { wouldDepleteOf } from "./soulCore"

export function paySelfCoreToVoidToll(state: GameState, pid: PlayerId, inst: CardInstance, act: "アタック" | "ブロック"): void {
    const voidToll = selfCoreToVoidToll(state, pid, inst).count
    if (voidToll <= 0) return
    const player = state.players[pid]
    inst.cores -= voidToll
    log(state, `${player.name}は${act}のため${getCard(inst.cardId).name}のコア${String(voidToll)}個をボイドに置いた。`)
    if (!isTrashWaiting(inst) && wouldDepleteOf(player, inst)) {
        destroySpirit(state, pid, inst.instanceId, "deplete", { ownerAction: true })
    }
}
