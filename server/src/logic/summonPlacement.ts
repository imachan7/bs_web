// 召喚したカードを場に置く入口。置き場はカードの種別で決まる（アルティメットは field.ultimates。ULTIMATE.md §3）。
// ブレイヴの合体・ネクサス・トークンなどアルティメットになりえない置き方はここを通さない
import type { CardInstance, GameState, PlayerId } from "../type"
import { braveCombineCandidates } from "../../../shared/summon"
import { consumeBraveHostChoice, getCard, noteMissedBraveHostAsk } from "./GameState"

// ブレイヴがスピリット状態で場に出る直前の検査（BS_DEBUG_CHECKS=1 のときだけ記録する）。
// 合体先候補があるのに合体先選択を通った印が無ければ、その召喚経路が選択を素通りしている。
// 直接合体で出る側の同じ検査は brave.attachBrave の summoned 検査（#1476）
export function checkBraveHostAsk(state: GameState, pid: PlayerId, inst: CardInstance): void {
    if (getCard(inst.cardId).type !== "brave") return
    const noted = consumeBraveHostChoice(pid, inst.cardId)
    if (!state.interactiveTargets || noted) return
    if (braveCombineCandidates(state, pid, inst.cardId).length > 0) {
        noteMissedBraveHostAsk(`${getCard(inst.cardId).name}：合体先候補があるのに合体先選択を通らずスピリット状態で召喚された`)
    }
}

export function placeSummonedOnField(state: GameState, pid: PlayerId, inst: CardInstance): void {
    checkBraveHostAsk(state, pid, inst)
    const field = state.players[pid].field
    if (getCard(inst.cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
}
