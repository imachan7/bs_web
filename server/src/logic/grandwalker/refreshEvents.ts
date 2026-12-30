// 創界神ネクサスの回復にかかわる判定と出来事（BS50-045・【転神】の決まり）。
// 回復の処理そのものは refreshSpirit（state/exhaust.ts）が1か所で持つ。
import type { CardInstance, GameState, PlayerId } from "../../type"
import { isTenshin } from "../../../../shared/rules/tenshin"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

export function isGrandwalkerInst(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    return state.players[pid].field.grandwalkers.includes(inst)
}

// 【転神】していない創界神ネクサス（スピリットとして扱われていない）は「このスピリットが回復したとき」などを起こさない
export function isNonTenshinGrandwalker(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    return isGrandwalkerInst(state, pid, inst) && !isTenshin(inst)
}

export function fireGrandwalkerRefreshed(state: GameState, pid: PlayerId, inst: CardInstance): void {
    fireFieldEventTriggers(state, pid, "ownGrandwalkerRefreshed", { pid, inst })
}
