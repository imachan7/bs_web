// バトルしているスピリットを決める唯一の入口。BattleState の3つの欄は readonly なので、ここを通さないと書き換えられない。
// 引き継ぎ・入れ替えで、種類としてバトルできないもの（異魔神ブレイヴ）が入るのを防ぐ（Q575。2026-12-23）
import { braveKindRules, instCantAttack } from "../../../shared/rules"
import type { BattleState, CardInstance, GameState, PlayerId } from "../type"

export type BattleRole = "attacker" | "coAttacker" | "blocker" | "coBlocker"
type Writable = { -readonly [K in keyof BattleState]: BattleState[K] }
const FIELD = { attacker: "attackerInstanceId", coAttacker: "coAttackerInstanceId", blocker: "blockerInstanceId", coBlocker: "coBlockerInstanceId" } as const

export function battleRoleOf(state: GameState, instanceId: string): BattleRole | null {
    return (["attacker", "coAttacker", "blocker", "coBlocker"] as const).find((r) => state.battle?.[FIELD[r]] === instanceId) ?? null
}

// 「スピリット状態でもアタックできる」（BS38-RVX06）を受けている異魔神ブレイヴは、アタックだけ引き継げる
export function canTakeBattleRole(state: GameState, pid: PlayerId, inst: CardInstance, role: BattleRole): boolean {
    const rules = braveKindRules(inst.cardId)
    return role === "attacker" || role === "coAttacker" ? rules.attacks || !instCantAttack(state, pid, inst) : rules.blocks
}

// 入れられなければ false（バトルは今のまま続く）
export function setBattler(state: GameState, pid: PlayerId, inst: CardInstance, role: BattleRole): boolean {
    if (!state.battle || !canTakeBattleRole(state, pid, inst, role)) return false
    ;(state.battle as Writable)[FIELD[role]] = inst.instanceId
    return true
}

export function clearAttacker(battle: BattleState, instanceId?: string): void {
    const b = battle as Writable
    if (instanceId !== undefined && b.coAttackerInstanceId === instanceId) {
        delete b.coAttackerInstanceId
        return
    }
    if (instanceId === undefined || b.attackerInstanceId === instanceId) {
        if (b.blockerInstanceId === null && b.coAttackerInstanceId !== undefined) {
            b.attackerInstanceId = b.coAttackerInstanceId
            delete b.coAttackerInstanceId
        } else {
            b.attackerInstanceId = ""
        }
    }
}

// 2体同時アタックで2体目がブロックされたとき、ブロックされた方を attackerInstanceId、もう1枚を coAttackerInstanceId に入れ替える
export function swapAttackersForBlock(battle: BattleState, instanceId: string): void {
    if (battle.coAttackerInstanceId !== instanceId) return
    const b = battle as Writable
    b.coAttackerInstanceId = b.attackerInstanceId
    b.attackerInstanceId = instanceId
}

// 指定アタックの成立。2体同時アタックの2体目が指定したら、その個体がブロックされる側になる（Q22999）
export function designateAttackTarget(state: GameState, battle: BattleState, attacker: CardInstance, target: CardInstance): void {
    swapAttackersForBlock(battle, attacker.instanceId)
    battle.directed = true
    battle.directedTargetInstanceId = target.instanceId
    battle.directedSeq = ++state.eventSeq
    delete battle.renjin // 【連刃】と競合したら後から発揮した方が残る（Q943）
}

export function clearBlockers(battle: BattleState): void {
    const b = battle as Writable
    b.blockerInstanceId = null
    delete b.coBlockerInstanceId
}
