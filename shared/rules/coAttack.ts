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
    maxCount: number
}

// 現在 pid が使える同時アタック規則（BS49-X08 Lv2『自分のアタックステップ』・BS50-X03 Lv2 等）
export function activeCoAttackRules(board: Board, pid: PlayerId): CoAttackRule[] {
    const overrides: { grandwalkerName: string; max: number; effect: Extract<ReturnType<typeof card>["effects"][number], { kind: "globalConstraint" }> }[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            const c = effect.constraint
            if (c.type !== "coAttackCountOverride") continue
            if (!entryActive(board, pid, source, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (
                effect.turn !== undefined &&
                effect.turn !== "both" &&
                (effect.turn === "own") !== (board.turnPlayer === pid)
            )
                continue
            overrides.push({ grandwalkerName: c.grandwalkerName, max: c.max, effect })
        }
    }
    const out: CoAttackRule[] = []
    for (const source of effectSources(board, pid)) {
        const level = currentLevel(source).level
        const sourceName = card(source.cardId).name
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
            let maxCount = 2
            for (const ov of overrides) {
                if (ov.grandwalkerName === sourceName && ov.max > maxCount) {
                    maxCount = ov.max
                    noteCoverage(ov.effect, "globalConstraint")
                }
            }
            out.push({ family: c.family, maxSymbols: c.maxSymbols, maxCount })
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

// 2枚以上（2体または3体）で同時アタックできるか判定する（null = 可）。画面・サーバー・AI が同じ関数を使う
export function canCoAttackGroup(
    board: Board,
    pid: PlayerId,
    first: CardInstance,
    coAttackers: readonly CardInstance[],
): string | null {
    if (coAttackers.length === 0) return null
    const all = [first, ...coAttackers]
    const seen = new Set<string>()
    for (const inst of all) {
        if (seen.has(inst.instanceId)) return "同じスピリットは重複して選べません"
        seen.add(inst.instanceId)
    }
    if (board.turnPlayer !== pid) return "自分のターンではありません"
    if (board.phase !== "attack") return "アタックステップではありません"
    if (board.turn === 1) return "先攻1ターン目はアタックできません"
    if (board.battle) return "バトルの解決中です"
    const rules = activeCoAttackRules(board, pid)
    if (rules.length === 0) return "同時アタックできる効果がありません"
    if (all.some((s) => instKind(s) !== "spirit")) {
        return "同時アタックできるのはスピリットだけです"
    }
    const maxAllowed = rules.reduce((m, r) => Math.max(m, r.maxCount), 0)
    if (all.length > maxAllowed) {
        return `同時アタックできるのは${String(maxAllowed)}体までです`
    }
    const matchesAnyRule = rules.some(
        (r) =>
            all.length <= r.maxCount &&
            all.every((s) => spiritHasFamily(board, pid, s, r.family) && instanceSymbolCount(s) <= r.maxSymbols),
    )
    if (!matchesAnyRule) return "同時アタックの条件（系統・シンボル数）を満たしていません"
    for (const s of all) {
        const err = coAttackerBasicError(board, pid, s)
        if (err) return err
    }
    // Q23013：必ず指定アタック（ブロック）されるスピリットは1体目（first）のみ。2体目以降が指定必須なら不可
    for (const co of coAttackers) {
        if (mustDirectAttack(board, pid, first) && mustDirectAttack(board, pid, co)) {
            return "指定アタックしなければならないスピリット複数体では同時アタックできません"
        }
        if (mustDirectAttack(board, pid, co)) {
            return "指定アタックしなければならないスピリットは2体目以降に選べません"
        }
    }
    return null
}

// 2枚で同時アタックできるか判定する（null = 可）
export function canCoAttackPair(
    board: Board,
    pid: PlayerId,
    first: CardInstance,
    second: CardInstance,
): string | null {
    return canCoAttackGroup(board, pid, first, [second])
}

// 1体目 first と既に選んだ coAttackers に追加して同時アタックできる候補の一覧
export function coAttackCandidatesFor(
    board: Board,
    pid: PlayerId,
    first: CardInstance,
    coAttackers: readonly CardInstance[] = [],
): CardInstance[] {
    if (activeCoAttackRules(board, pid).length === 0) return []
    return board.players[pid].field.spirits.filter((sp) => canCoAttackGroup(board, pid, first, [...coAttackers, sp]) === null)
}
