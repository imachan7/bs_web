// バトルしているスピリットを決める唯一の入口。BattleState の3つの欄は readonly なので、ここを通さないと書き換えられない。
// 引き継ぎ・入れ替えで、種類としてバトルできないもの（異魔神ブレイヴ）が入るのを防ぐ（Q575。2026-12-23）
import { braveKindRules, instCantAttack } from "../../../shared/rules"
import type { BattleState, CardInstance, GameState, PlayerId } from "../type"

export type BattleRole = "attacker" | "coAttacker" | "blocker" | "coBlocker"
type Writable = { -readonly [K in keyof BattleState]: BattleState[K] }

export function battleRoleOf(state: GameState, instanceId: string): BattleRole | null {
    const b = state.battle
    if (!b) return null
    if (b.attackerInstanceId === instanceId) return "attacker"
    if (b.coAttackerInstanceIds?.includes(instanceId)) return "coAttacker"
    if (b.blockerInstanceId === instanceId) return "blocker"
    if (b.coBlockerInstanceId === instanceId) return "coBlocker"
    return null
}

// 「スピリット状態でもアタックできる」（BS38-RVX06）を受けている異魔神ブレイヴは、アタックだけ引き継げる
export function canTakeBattleRole(state: GameState, pid: PlayerId, inst: CardInstance, role: BattleRole): boolean {
    const rules = braveKindRules(inst.cardId)
    return role === "attacker" || role === "coAttacker" ? rules.attacks || !instCantAttack(state, pid, inst) : rules.blocks
}

// 入れられなければ false（バトルは今のまま続く）
export function setBattler(state: GameState, pid: PlayerId, inst: CardInstance, role: BattleRole): boolean {
    if (!state.battle || !canTakeBattleRole(state, pid, inst, role)) return false
    const b = state.battle as Writable
    if (role === "attacker") {
        b.attackerInstanceId = inst.instanceId
    } else if (role === "coAttacker") {
        const cur = [...(b.coAttackerInstanceIds ?? [])]
        if (!cur.includes(inst.instanceId)) cur.push(inst.instanceId)
        b.coAttackerInstanceIds = cur
    } else if (role === "blocker") {
        b.blockerInstanceId = inst.instanceId
    } else {
        b.coBlockerInstanceId = inst.instanceId
    }
    return true
}

export function clearAttacker(battle: BattleState, instanceId?: string): void {
    const b = battle as Writable
    if (instanceId !== undefined && b.coAttackerInstanceIds?.includes(instanceId)) {
        const rest = b.coAttackerInstanceIds.filter((id) => id !== instanceId)
        if (rest.length > 0) b.coAttackerInstanceIds = rest
        else delete b.coAttackerInstanceIds
        return
    }
    if (instanceId === undefined || b.attackerInstanceId === instanceId) {
        if (b.blockerInstanceId === null && b.coAttackerInstanceIds && b.coAttackerInstanceIds.length > 0) {
            const [next, ...rest] = b.coAttackerInstanceIds
            b.attackerInstanceId = next!
            if (rest.length > 0) b.coAttackerInstanceIds = rest
            else delete b.coAttackerInstanceIds
        } else {
            b.attackerInstanceId = ""
        }
    }
}

// 同時アタックの2体目以降がブロック・指定アタック・【連刃】の当事者になったとき、attackerInstanceId に入れ替える。該当しなければ何もしない
export function promoteToAttacker(battle: BattleState, instanceId: string): void {
    if (!battle.coAttackerInstanceIds?.includes(instanceId)) return
    const b = battle as Writable
    b.coAttackerInstanceIds = battle.coAttackerInstanceIds.map((id) => (id === instanceId ? battle.attackerInstanceId : id))
    b.attackerInstanceId = instanceId
}

// 指定アタックの成立。2体同時アタックの2体目が指定したら、その個体がブロックされる側になる（Q22999）
export function designateAttackTarget(state: GameState, battle: BattleState, attacker: CardInstance, target: CardInstance): void {
    promoteToAttacker(battle, attacker.instanceId)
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
