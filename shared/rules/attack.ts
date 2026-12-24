// アタック可否の共有判定（サーバー validateAttack・画面 fieldCard.ts・アタック代替 attackInsteadDenial で共有）
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { activeConstraints, activeConstraintsWithSource } from "./constraints"
import { braveKindRules } from "./braveKind"

// 異魔神ブレイヴのスピリット状態は効果ではなくルールなので、効果打ち消しでは無効にならない（Q571）
export function instCantAttack(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    const cs = activeConstraints(board, pid, inst)
    if (cs.some((c) => c.type === "cantAttack")) return true
    if (!braveKindRules(inst.cardId).attacks) {
        // allowImajinAttack が付与されている間はアタックできる（oncePerTurn 指定時は既にアタック済みなら不可。BS38-RVX06）
        const allowed = cs.some((c) => c.type === "allowImajinAttack" && !(c.oncePerTurn && inst.attackedThisTurn))
        if (!allowed) return true
    }
    return false
}

// 指定アタックを許可した canDirectAttack 制約の発生元効果 ID 一覧（BS42-RV002-e2→e3）
export function directedAttackEffectIds(
    board: Board,
    pid: PlayerId,
    attacker: CardInstance,
    target: CardInstance | undefined,
): string[] {
    if (target === undefined) return []
    return [
        ...new Set(
            activeConstraintsWithSource(board, pid, attacker)
                .filter((c) => {
                    if (c.constraint.type !== "canDirectAttack" || c.effectId === undefined) return false
                    if (c.constraint.targetFilter === "rested" && !target.isRested) return false
                    if (c.constraint.targetFilter === "recovered" && target.isRested) return false
                    if (c.constraint.targetFilter === "singleCore" && target.cores !== 1) return false
                    return true
                })
                .map((c) => c.effectId!),
        ),
    ]
}
