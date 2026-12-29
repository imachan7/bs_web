// FW1-17（BS48-X10 創界神アプロディーテ）：相手のスピリット/アルティメットを、
// アタックステップ開始時の効果解決後に疲労状態でも持ち主自身へアタックさせ、
// バトル終了時にフィールドに残っていれば持ち主のデッキの下に戻す。
import { findCombatant } from "../../../shared/rules/tenshin"
import type { GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { returnSpiritToDeckBottom } from "./bounce"
import { doAttack } from "./GameEngine"
import { getCard, log } from "./GameState"

// アタックステップ開始時効果がすべて終わった直後に呼ぶ。
// 複数回指定されていたら最後に指定した1体だけがアタックする（Q22977）。
// アタックできない状態ならアタックせず、デッキの下にも戻さない
export function runPendingAttackOwnSide(state: GameState): void {
    const matches = state.timedEffects.filter((r) => r.content.some((c) => c.type === "attackOwnSide"))
    if (matches.length === 0) return
    state.timedEffects = state.timedEffects.filter((r) => !r.content.some((c) => c.type === "attackOwnSide"))
    if (state.phase !== "attack" || state.winner || state.battle) return
    const last = matches[matches.length - 1]
    if (!last || last.target.kind !== "instance") return
    const targetId = last.target.instanceId
    const p1Inst = findCombatant(state.players.p1, targetId)
    const p2Inst = p1Inst ? undefined : findCombatant(state.players.p2, targetId)
    const pid: PlayerId | null = p1Inst ? "p1" : p2Inst ? "p2" : null
    const inst = p1Inst ?? p2Inst
    if (!pid || !inst) return
    const sourceName = last.sourceCardId ? getCard(last.sourceCardId).name : "効果"
    const err = doAttack(state, pid, inst.instanceId, undefined, undefined, undefined, true, [], sourceName)
    if (err) {
        log(state, `${sourceName}：${getCard(inst.cardId).name}はアタックできなかった（${err}）。`)
    }
}

// バトル終了時に生存していたら持ち主のデッキの下へ戻す（自身の immuneToAllThisTurn を貫通する）
export function finishAttackOwnSideBattle(state: GameState, pid: PlayerId, instanceId: string, sourceName: string): void {
    if (state.winner) return
    const surviving = findCombatant(state.players[pid], instanceId)
    if (!surviving) return
    returnSpiritToDeckBottom(state, pid, surviving, sourceName, { stoppedOnlyBy: [] })
}

export const attackOwnSideTriggerHandler: ActionHandler<"attackOwnSideTrigger"> = (ctx) => {
    runPendingAttackOwnSide(ctx.state)
}
