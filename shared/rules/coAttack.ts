// 2体同時アタック（BS49-X08 創界神アレス【神域】）の共有判定（画面・サーバー・AI で共用）
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { instCantAttack } from "./attack"
import {
    attackOncePerTurnByCostLimitApplies,
    attackOncePerTurnLimitApplies,
    attackTotalBySymbolLimitApplies,
    attackTotalOncePerTurnLimitApplies,
} from "./attackLimit"
import {
    cantActByTimed,
    hasGlobalConstraint,
    instCantAttackByCost,
    instCantAttackByFewOwnSpirits,
    instCantAttackByOpponentCost,
    instCostCantAct,
    instSingleCoreCantAct,
    mustBeAttackTargetIds,
    timedCantAttackByCost,
} from "./constraints"
import { entryActive } from "./effectStop"
import { spiritHasFamily } from "./keywordState"
import { currentLevel, effectSources, instKind } from "./level"
import { instanceSymbolCount } from "./symbols"
import { mandatoryDirectAttackTargetIds } from "../block"

export interface CoAttackRule {
    family: string
    maxSymbols: number
}

// 現在 pid が使える同時アタック規則（BS49-X08 Lv2『自分のアタックステップ』等）
export function activeCoAttackRules(board: Board, pid: PlayerId): CoAttackRule[] {
    const out: CoAttackRule[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            const c = effect.constraint
            if (c.type !== "allowCoAttack") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (
                effect.turn !== undefined &&
                effect.turn !== "both" &&
                (effect.turn === "own") !== (board.turnPlayer === pid)
            )
                continue
            noteCoverage(effect, "globalConstraint")
            out.push({ family: c.family, maxSymbols: c.maxSymbols })
        }
    }
    return out
}

// 個体単体が普通にアタック宣言できる基本条件（疲労・Lv・アタック不可制約・回数制限）
function coAttackerBasicError(board: Board, pid: PlayerId, inst: CardInstance): string | null {
    if (inst.isRested) return "疲労しているためアタックできません"
    if (cantActByTimed(board, inst)) return "このターンの間、このスピリットはアタックできません"
    if (currentLevel(inst).level < 1) return "レベル1未満のためアタックできません"
    if (instSingleCoreCantAct(board, pid, inst)) return "コア1個しか置いていないスピリットはアタックできません"
    if (inst.cores === 1 && hasGlobalConstraint(board, "singleCoreCantAttack")) return "コア1個しか置いていないスピリットはアタックできません"
    if (instCostCantAct(board, inst)) return "コストが低いためアタックできません"
    if (instCantAttackByOpponentCost(board, pid, inst)) return "コストによりアタックできません"
    if (instCantAttackByCost(board, inst)) return "コストによりアタックできません"
    if (timedCantAttackByCost(board, pid, inst)) return "コストによりアタックできません"
    if (instCantAttackByFewOwnSpirits(board, pid, inst)) return "自分のフィールドのスピリットが少ないためアタックできません"
    if (instCantAttack(board, pid, inst)) return "このスピリットはアタックできません"
    if (attackOncePerTurnLimitApplies(board, inst)) return "このスピリットは既にこのターンアタックしています"
    if (attackTotalOncePerTurnLimitApplies(board, pid, inst)) return "このターンはコストの低いスピリットがすでにアタックしています"
    if (attackTotalBySymbolLimitApplies(board, pid, inst)) return "このターンはシンボルの多いスピリットがすでにアタックしています"
    if (attackOncePerTurnByCostLimitApplies(board, inst)) return "このスピリットは既にこのターンアタックしています"
    return null
}

function mustDirectAttack(board: Board, pid: PlayerId, inst: CardInstance): boolean {
    return mustBeAttackTargetIds(board, pid, inst).length > 0 || mandatoryDirectAttackTargetIds(board, pid, inst).length > 0
}

// 2枚で同時アタックできるか判定する（null = 可）。画面・サーバー・AI が同じ関数を使う
export function canCoAttackPair(
    board: Board,
    pid: PlayerId,
    first: CardInstance,
    second: CardInstance,
): string | null {
    if (first.instanceId === second.instanceId) return "同じスピリットは2体目に選べません"
    if (board.turnPlayer !== pid) return "自分のターンではありません"
    if (board.phase !== "attack") return "アタックステップではありません"
    if (board.turn === 1) return "先攻1ターン目はアタックできません"
    if (board.battle) return "バトルの解決中です"
    const rules = activeCoAttackRules(board, pid)
    if (rules.length === 0) return "同時アタックできる効果がありません"
    if (instKind(first) !== "spirit" || instKind(second) !== "spirit") {
        return "同時アタックできるのはスピリットだけです"
    }
    const matchesAnyRule = rules.some(
        (r) =>
            spiritHasFamily(board, pid, first, r.family) &&
            spiritHasFamily(board, pid, second, r.family) &&
            instanceSymbolCount(first) <= r.maxSymbols &&
            instanceSymbolCount(second) <= r.maxSymbols,
    )
    if (!matchesAnyRule) return "同時アタックの条件（系統・シンボル数）を満たしていません"
    const err1 = coAttackerBasicError(board, pid, first)
    if (err1) return err1
    const err2 = coAttackerBasicError(board, pid, second)
    if (err2) return err2
    // Q23013：必ず指定アタック（ブロック）されるスピリット2体では同時アタックできない
    // Q23000：指定アタックできるのは1体目（first）のみ。2体目（second）が指定必須なら不可
    if (mustDirectAttack(board, pid, first) && mustDirectAttack(board, pid, second)) {
        return "指定アタックしなければならないスピリット2体では同時アタックできません"
    }
    if (mustDirectAttack(board, pid, second)) {
        return "指定アタックしなければならないスピリットは2体目に選べません"
    }
    return null
}

// 1体目 first と同時アタックできる2体目候補の一覧
export function coAttackCandidatesFor(board: Board, pid: PlayerId, first: CardInstance): CardInstance[] {
    if (activeCoAttackRules(board, pid).length === 0) return []
    return board.players[pid].field.spirits.filter((sp) => canCoAttackPair(board, pid, first, sp) === null)
}
