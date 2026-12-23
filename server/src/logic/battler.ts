// バトルしているスピリットを決める唯一の入口。BattleState の3つの欄は readonly なので、ここを通さないと書き換えられない。
// 引き継ぎ・入れ替えで、種類としてバトルできないもの（異魔神ブレイヴ）が入るのを防ぐ（Q575。2026-12-23）
import { braveKindRules, instCantAttack } from "../../../shared/rules"
import type { BattleState, CardInstance, GameState, PlayerId } from "../type"

export type BattleRole = "attacker" | "blocker" | "coBlocker"
type Writable = { -readonly [K in keyof BattleState]: BattleState[K] }
const FIELD = { attacker: "attackerInstanceId", blocker: "blockerInstanceId", coBlocker: "coBlockerInstanceId" } as const

export function battleRoleOf(state: GameState, instanceId: string): BattleRole | null {
    return (["attacker", "blocker", "coBlocker"] as const).find((r) => state.battle?.[FIELD[r]] === instanceId) ?? null
}

// 「スピリット状態でもアタックできる」（BS38-RVX06）を受けている異魔神ブレイヴは、アタックだけ引き継げる
export function canTakeBattleRole(state: GameState, pid: PlayerId, inst: CardInstance, role: BattleRole): boolean {
    const rules = braveKindRules(inst.cardId)
    return role === "attacker" ? rules.attacks || !instCantAttack(state, pid, inst) : rules.blocks
}

// 入れられなければ false（バトルは今のまま続く）
export function setBattler(state: GameState, pid: PlayerId, inst: CardInstance, role: BattleRole): boolean {
    if (!state.battle || !canTakeBattleRole(state, pid, inst, role)) return false
    ;(state.battle as Writable)[FIELD[role]] = inst.instanceId
    return true
}

export function clearAttacker(battle: BattleState): void {
    ;(battle as Writable).attackerInstanceId = ""
}

export function clearBlockers(battle: BattleState): void {
    const b = battle as Writable
    b.blockerInstanceId = null
    delete b.coBlockerInstanceId
}
