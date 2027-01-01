// アタック可否の共有判定（サーバー validateAttack・画面 fieldCard.ts・アタック代替 attackInsteadDenial で共有）
import type { CardInstance, CardType, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { activeConstraints, activeConstraintsWithSource, canDiscardHand } from "./constraints"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { handCardImmuneFor } from "./handImmunity"
import { currentLevel, effectSources, instAllCosts } from "./level"
import { braveKindRules } from "./braveKind"
import { spiritHasKeyword } from "./keywordState"

// 疲労状態から【追撃】／【大追撃】で重疲労アタックできるか（FTS-3・Q17234・Q8546）。
// サーバー（validateAttack / doAttack）・画面（fieldCard.ts）・CPU（validateAttack 経由）が同じ判定を見る
export function canTsuigekiAttack(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    return (
        board.turnPlayer === pid &&
        board.phase === "attack" &&
        inst.isRested &&
        !inst.heavyRested &&
        (spiritHasKeyword(board, pid, inst, "tsuigeki") || spiritHasKeyword(board, pid, inst, "daitsuigeki"))
    )
}

// 疲労・重疲労の向きとしてアタック宣言できるか（回復状態、または【追撃】による疲労状態）。
// サーバー（validateAttack）・画面（fieldCard.ts）・CPU（validateAttack 経由）が同じ判定を見る
export function canAttackInCurrentPosture(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    if (!inst.isRested) return true
    return canTsuigekiAttack(board, pid, inst)
}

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

// F31-9：アタック（アタックするかわりの起動能力を含む）の宣言に要る手札破棄の枚数と、
// 破棄できる手札の位置。判定はここ1か所で、validateAttack・attackInsteadDenial・画面の確認が同じ読みを使う。
// コストはアタック時の今のコスト（instAllCosts のどれかが上限以下。attackRequiresCoreToll と同じ読み）。
// 複数の発生源は合計する（attackRequiresCoreToll と同じ）。
// 破棄候補は、破棄そのものが止められておらず（canDiscardHand）、どの発生源に対しても
// 手札耐性（handCardImmuneFor）で守られていないカードだけ（Q23654：手札が効果を受けなければアタックできない）
export function attackHandDiscardRequirement(
    board: Board,
    attackerPid: PlayerId,
    inst: CardInstance,
    coInsts?: readonly CardInstance[],
): { count: number; eligibleHandIndices: number[] } {
    const targets = coInsts && coInsts.length > 0 ? [inst, ...coInsts] : [inst]
    let count = 0
    const sourceTypes: CardType[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, pid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                const constraint = effect.constraint
                if (constraint.type !== "attackRequiresHandDiscard") continue
                if (!entryActive(board, pid, source, effect, level)) continue
                if (constraint.side === "opponent" && attackerPid === pid) continue
                if (effect.phase !== undefined && board.phase !== effect.phase) continue
                if (
                    effect.turn !== undefined &&
                    effect.turn !== "both" &&
                    (effect.turn === "own") !== (board.turnPlayer === pid)
                )
                    continue
                if (!targets.some((t) => instAllCosts(t).some((cost) => cost <= constraint.maxCost))) continue
                noteCoverage(effect, "globalConstraint")
                count += constraint.count
                sourceTypes.push(card(source.cardId).type)
            }
        }
    }
    if (count === 0 || !canDiscardHand(board, attackerPid)) return { count, eligibleHandIndices: [] }
    const hand = board.players[attackerPid].hand ?? []
    const eligibleHandIndices = hand
        .map((cardId, i) => ({ cardId, i }))
        .filter(({ cardId }) => !sourceTypes.some((t) => handCardImmuneFor(board, attackerPid, cardId, t)))
        .map(({ i }) => i)
    return { count, eligibleHandIndices }
}

