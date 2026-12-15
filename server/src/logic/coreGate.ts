// コアを取り除く問い合わせ：「取り除けない」系の禁止を1か所に集める（EFFECT_GATE.md §4 の 5c）
//
// 「取り除けない」は対象に取られることを防がない（10-30 ユーザー確認）。効果の候補には出し、取り除く時点で止める。
// コストと【転召】だけは、全部動かせるときだけ払える／対象にできるので、呼び出し側が amount に払う数を渡して比べる
import { activeConstraints, battlers, currentLevel, effectSourceTypeMatches, effectSources, hasGlobalConstraint, matchesTarget, timedBattleContents } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { CoresProtectedRule } from "../types/coresProtected"
import { entryActive } from "../../../shared/rules/effectStop"
import type { CardInstance, CardType, GameState, PlayerId } from "../type"
import { coreFloorFor, isInCurrentBattle } from "./removal"
import { getCard } from "./GameState"
import { normalCoresOn } from "./soulCore"

export type CoreRemovalAttempt = {
    ownerPid: PlayerId
    target: CardInstance
    amount: number
    // player＝プレイヤーの操作（コア移動・ソウルコア交換・支払い元の指定）
    cause: "effect" | "cost" | "tensho" | "player"
    actorPid: PlayerId
    sourceType?: CardType | undefined
    extraSourceTypes?: CardType[] | undefined
    pierce?: "all"
    // 取り除いたコアの行き先がリザーブか（coresImmovableByOpponent の toReserveOnly が見る）
    toReserve?: true
}

function ruleBlocks(r: CoresProtectedRule, a: CoreRemovalAttempt): boolean {
    if (r.causes !== undefined && !r.causes.includes(a.cause)) return false
    if (r.by === "opponent" && a.actorPid === a.ownerPid) return false
    if (r.exceptOwnerEffects && a.cause === "effect" && a.actorPid === a.ownerPid) return false
    if (r.sourceTypes !== undefined && !effectSourceTypeMatches(r.sourceTypes, a.sourceType, a.extraSourceTypes)) return false
    if (r.to === "reserve" && !a.toReserve) return false
    return true
}

// 効くルールのなかで最も強い「残すコアの下限」。null＝どのルールも効かない。
// leaveAtLeast の無いルールは全止め（下限＝今置かれているコア数）
function ruleFloor(r: CoresProtectedRule, a: CoreRemovalAttempt): number | null {
    if (!ruleBlocks(r, a)) return null
    return r.leaveAtLeast ?? a.target.cores
}

function protectionFloor(state: GameState, a: CoreRemovalAttempt, numericOnly: boolean): number | null {
    const { ownerPid, target } = a
    let floor: number | null = null
    const see = (r: CoresProtectedRule) => {
        // numericOnly のときは全止め（leaveAtLeast の無いルール）を床として数えない
        if (numericOnly && r.leaveAtLeast === undefined) return
        const f = ruleFloor(r, a)
        if (f !== null && (floor === null || f > floor)) floor = f
    }
    for (const c of activeConstraints(state, ownerPid, target)) {
        if (c.type === "coresProtected") see(c)
    }
    if (state.battle?.blockerInstanceId === target.instanceId) {
        for (const c of timedBattleContents(state)) {
            if (c.type === "coresProtected") see(c)
        }
    }
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(state, sourcePid)) {
            const level = currentLevel(inst).level
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coresProtected") continue
                const c = effect.constraint
                if (!entryActive(state, sourcePid, inst, effect, level)) continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (effect.turn === "own" && sourcePid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && sourcePid === state.turnPlayer) continue
                if (c.side === "own" && ownerPid !== sourcePid) continue
                if (c.side === "opponent" && ownerPid === sourcePid) continue
                if (c.battle === "participants" && !isInCurrentBattle(state, target)) continue
                if (c.filter !== undefined && !matchesTarget(state, sourcePid, target, c.filter, inst.instanceId)) continue
                if (numericOnly && c.leaveAtLeast === undefined) continue
                if (ruleFloor(c, a) === null) continue
                noteCoverage(effect, "globalConstraint")
                see(c)
            }
        }
    }
    return floor
}

export function coreProtectionFloor(state: GameState, a: CoreRemovalAttempt): number | null {
    return protectionFloor(state, a, false)
}

// 下限（leaveAtLeast）を持つルールだけが張る床（0＝床なし）。全止めのルールは含めない。
// 「N個より少なくならない」型の床で取り尽くしたかどうかを見る用途（spread の候補判定）で使う。
// 全止めは対象に取ることを防がないので、そちらは coreProtectionFloor／coreRemovalAllowed 側で見る
export function coreProtectionLeaveFloor(state: GameState, a: CoreRemovalAttempt): number {
    return protectionFloor(state, a, true) ?? 0
}

// 個体の constraint・場全体の globalConstraint・このバトルのブロッカーへの期間つき効果のどれかが、この取り除きを止めるか
export function coreProtectedBy(state: GameState, a: CoreRemovalAttempt): boolean {
    return coreProtectionFloor(state, a) !== null
}

// 取り除いてよい数（0〜min(amount, target.cores)）
export function coreRemovalAllowed(state: GameState, a: CoreRemovalAttempt): number {
    // スピリットカードをマジックとして使用した効果の元の種別（BS32-X05 C）。呼び出し側が渡さなければ解決中の効果から補う
    if (a.extraSourceTypes === undefined && a.sourceType !== undefined && state.currentEffectSource?.type === a.sourceType && state.currentEffectSource.extraSourceTypes !== undefined) {
        a = { ...a, extraSourceTypes: state.currentEffectSource.extraSourceTypes }
    }
    const { ownerPid, target, cause, actorPid } = a
    const have = Math.min(a.amount, target.cores)
    if (a.pierce === "all" && cause === "effect") return have
    let allowed = Math.max(0, Math.min(have, target.cores - coreFloorFor(state, target, ownerPid, actorPid)))
    const floor = coreProtectionFloor(state, a)
    if (floor !== null) allowed = Math.min(allowed, Math.max(0, target.cores - floor))
    // noCoreZeroOutsideEffect（BS19-103）：効果以外の手段（コア移動・コスト・【転召】）ではスピリットのコアを0個にできない。
    // 効果によるコア除去（cause:"effect"）は従来どおり通る
    if (cause !== "effect" && getCard(target.cardId).type === "spirit" && hasGlobalConstraint(state, "noCoreZeroOutsideEffect")) {
        allowed = Math.min(allowed, Math.max(0, target.cores - 1))
    }
    return allowed
}

// 支払いでその個体から取り除けるコアの合計（[ソウルコア]込み）。コアの下限（天守閣・マサムネの
// coreFloorByCost など）で止まる分は除く。サーバーの支払い検証（validatePaySources の
// coreRemovalAllowed）と同じ数で、画面へは GameView.costRemovalAllowed で渡す（#1279）
export function costRemovalAllowedOn(state: GameState, pid: PlayerId, inst: CardInstance): number {
    return coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: inst.cores, cause: "cost", actorPid: pid })
}

// 支払い（コスト・置くコア）に使える通常コアの数。コアの下限と[ソウルコア]を除く（#743）。
// 通常コアの割り当て上限はこれで数える。画面へは GameView.costSpendable で渡す
export function costSpendableOn(state: GameState, pid: PlayerId, inst: CardInstance): number {
    return Math.min(normalCoresOn(state.players[pid], inst), costRemovalAllowedOn(state, pid, inst))
}

// 「払えるか」を先に見る判定は、[ソウルコア]込みの取り除ける合計で数える（#1279）。
// 通常コアだけを足すと、ソウルコアのみの個体が払えない扱いになった
export function costSpendableField(state: GameState, pid: PlayerId): number {
    const f = state.players[pid].field
    return [...battlers(state.players[pid]), ...f.nexuses].reduce((sum, i) => sum + costRemovalAllowedOn(state, pid, i), 0)
}
