// globalConstraint "coreGainCap"（BS17-063 黒き聖杯）。
// 2026-10-17 ユーザー確認：マジックの効果は数えない／累計は相手の効果すべての合計／
// コアステップ・コストの支払い（効果ではない）は対象外。
import { isOnlyColor } from "../../../shared/rules/level"
import { entryActive } from "../../../shared/rules/effectStop"
import type { CardType, Color, GameState, PlayerId } from "../type"
import { currentLevel, getCard } from "./GameState"
import { effectSourceTypeMatches, effectSources, hasGlobalConstraint, isEndStepLocked, timedPlayerRulesWithOwner } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"

export type CoreGainFrom = "void" | "trash"
export type CoreGainTo = "life" | "field" | "reserve"

// pid が自分の from から自分の to へ、srcType の効果で置けるコアの残り個数（制限が無ければ Infinity）。
// 制限は pid の相手のフィールドの発生源が掛ける（side:"both" の発生源は自分側のものも掛かる）
export function coreGainAllowance(
    state: GameState,
    pid: PlayerId,
    srcType: CardType | undefined,
    from: string,
    to: string,
    srcColors?: Color[] | undefined,
): number {
    return coreGainAllowanceDetail(state, pid, srcType, from, to, srcColors).remaining
}

function effectCoreGainKey(state: GameState, pid: PlayerId): string | null {
    const eid = state.currentEffectSource?.effectId
    return eid !== undefined ? `${eid}:${pid}` : null
}

export function coreGainAllowanceDetail(
    state: GameState,
    pid: PlayerId,
    srcType: CardType | undefined,
    from: string,
    to: string,
    srcColors?: Color[] | undefined,
): { remaining: number; hasTurnCap: boolean; hasPerEffectCap: boolean } {
    if (from !== "void" && from !== "trash") return { remaining: Infinity, hasTurnCap: false, hasPerEffectCap: false }
    if (to !== "life" && to !== "field" && to !== "reserve") return { remaining: Infinity, hasTurnCap: false, hasPerEffectCap: false }
    let remaining = Infinity
    let hasTurnCap = false
    let hasPerEffectCap = false
    const colors = srcColors ?? state.currentEffectSource?.colors
    const effectKey = effectCoreGainKey(state, pid)
    // FTS-4（Q17258）：相手の効果では防げないバースト解決中のコア増加は、相手の上限を受けない
    const unpreventable = state.currentEffectSource?.unpreventableByOpponent === true && state.currentEffectSource.pid === pid
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        if (unpreventable && sourcePid !== pid) continue
        for (const source of effectSources(state, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint" || effect.constraint.type !== "coreGainCap") continue
                if (!entryActive(state, sourcePid, source, effect, level)) continue
                const c = effect.constraint
                if (c.side !== "both" && sourcePid === pid) continue
                // sourceTypes 省略＝原因を問わない（効果によらない動きも含む）。指定時は
                // 効果の発生源種別で絞る（srcType が無い＝効果によらない動きは対象外）
                if (c.sourceTypes !== undefined && !effectSourceTypeMatches(c.sourceTypes, srcType, srcType !== undefined && state.currentEffectSource?.type === srcType ? state.currentEffectSource.extraSourceTypes : undefined)) continue
                if (c.sourceColors !== undefined && (colors === undefined || !colors.some((col) => c.sourceColors!.includes(col)))) continue
                if (!c.from.includes(from as "void" | "trash") || !c.to.includes(to as "life" | "field" | "reserve")) continue
                // エントリ直下の phase / turn（「お互いのメインステップ」など。hasGlobalConstraint は
                // この軸を見ないので、ここで先回りして見る。refreshBlockedByRule と同じ形）
                if (effect.phase !== undefined && effect.phase !== state.phase) continue
                if (effect.turn === "own" && state.turnPlayer !== sourcePid) continue
                if (effect.turn === "opponent" && state.turnPlayer === sourcePid) continue
                noteCoverage(effect, "globalConstraint")
                if (c.perEffect) {
                    hasPerEffectCap = true
                    const used = effectKey !== null ? (state.coreGainCountByEffect[effectKey] ?? 0) : 0
                    remaining = Math.min(remaining, c.max - used)
                } else {
                    hasTurnCap = true
                    remaining = Math.min(remaining, c.max - (state.coreGainCountThisTurn[pid] ?? 0))
                }
            }
        }
    }
    return { remaining: Math.max(remaining, 0), hasTurnCap, hasPerEffectCap }
}

// 実際に置けた個数を累計へ足す（制限が掛かる配置だけ呼べばよいが、掛からない配置で呼んでも無害ではないので
// allowance が有限のときだけ呼ぶこと）
export function recordCoreGain(state: GameState, pid: PlayerId, count: number, flags?: { turn?: boolean; perEffect?: boolean }): void {
    if (count <= 0) return
    if (flags === undefined || flags.turn) {
        state.coreGainCountThisTurn[pid] = (state.coreGainCountThisTurn[pid] ?? 0) + count
    }
    if (flags === undefined || flags.perEffect) {
        const key = effectCoreGainKey(state, pid)
        if (key !== null) state.coreGainCountByEffect[key] = (state.coreGainCountByEffect[key] ?? 0) + count
    }
}

// 配置1回ぶんの入口：requested のうち置いてよい個数を返し、累計に加える
export function takeCoreGainAllowance(
    state: GameState,
    pid: PlayerId,
    srcType: CardType | undefined,
    from: string,
    to: string,
    requested: number,
    srcColors?: Color[] | undefined,
): number {
    const { remaining: allowed, hasTurnCap, hasPerEffectCap } = coreGainAllowanceDetail(state, pid, srcType, from, to, srcColors)
    if (allowed === Infinity) return requested
    const n = Math.min(requested, allowed)
    recordCoreGain(state, pid, n, { turn: hasTurnCap, perEffect: hasPerEffectCap })
    return n
}

// F46-15（BS46-043）：actorPid が効果でライフに[ソウルコア]以外のコアを置けない状態か
export function lifeNonSoulCoreBlockedByEffect(state: GameState, actorPid: PlayerId): string | null {
    const unpreventable = state.currentEffectSource?.unpreventableByOpponent === true && state.currentEffectSource.pid === actorPid
    if (
        hasGlobalConstraint(state, "noNonSoulCoreToLifeByEffect", (effect, srcPid) => {
            if (effect.constraint.type !== "noNonSoulCoreToLifeByEffect") return false
            if (unpreventable && srcPid !== actorPid) return false
            return effect.constraint.side === "both" || srcPid !== actorPid
        })
    ) {
        return "効果でライフに[ソウルコア]以外のコアを置けない"
    }
    return null
}

// 行き先がフィールドの呼び方。種類が分かっていれば spirit・nexus・ultimate（混ざるなら mixedField）、呼び出し側が分けていなければ field（スピリットとして扱う）
const CORE_GAIN_FIELD_KINDS: ReadonlySet<string> = new Set(["field", "spirit", "nexus", "ultimate", "mixedField"])

// コアを置くの問い合わせ（EFFECT_GATE.md §4 の 5j）：止める禁止の理由（無ければ null）。原因を問わない
// actorPid＝その効果の持ち主（コアが置かれる側とは限らない）。省略できる形にすると、渡し忘れで制限が働かない
export function coreGainBlocked(state: GameState, from: string, to: string, srcColors: Color[] | undefined, actorPid: PlayerId): string | null {
    // FTS-4（Q17258）：相手の効果では防げないバースト解決中は、相手のライフ/コア増加阻害を受けない
    const unpreventable = state.currentEffectSource?.unpreventableByOpponent === true && state.currentEffectSource.pid === actorPid
    if (to === "life") {
        if (!unpreventable && (from === "void" || from === "reserve") && isEndStepLocked(state, "lifeChargeFromVoidOrReserve")) return "ボイド/リザーブからライフにコアを置けない"
        if (from === "void" && hasGlobalConstraint(state, "noVoidToLife", (_effect, srcPid) => !unpreventable || srcPid === actorPid)) return "ボイドからライフにコアを置けない"
        const lifeBlocked = lifeNonSoulCoreBlockedByEffect(state, actorPid)
        if (lifeBlocked !== null) return lifeBlocked
    }
    if (from === "void" && (to === "reserve" || CORE_GAIN_FIELD_KINDS.has(to)) && state.phase !== "core" && hasGlobalConstraint(state, "voidCoreBlockedOutsideCoreStep", (_effect, srcPid) => !unpreventable || srcPid === actorPid)) {
        return "コアステップ以外はボイドからコアを置けない"
    }
    if (from === "void") {
        // F54C-5（BS54-075・Q25722）：プレイヤーに掛かるボイドコア増加禁止
        if (
            timedPlayerRulesWithOwner(state, actorPid).some(
                ({ rule, ownerPid }) => rule.type === "noVoidCoreGainByEffectForPid" && (!unpreventable || ownerPid === actorPid),
            )
        ) {
            return "効果によってボイドからコアを増やせない"
        }
        const colors = srcColors ?? state.currentEffectSource?.colors
        if (hasGlobalConstraint(state, "noVoidCoreGainByEffect", (effect, srcPid) => {
            const c = effect.constraint
            if (c.type !== "noVoidCoreGainByEffect") return false
            if (unpreventable && srcPid !== actorPid) return false
            if (c.side === "opponent" && srcPid === actorPid) return false
            if (c.to !== undefined) {
                return (to === "reserve" && c.to.includes("reserve")) || ((to === "spirit" || to === "field") && c.to.includes("spirit"))
            }
            const except = c.exceptSourceOnlyColor
            if (except !== undefined && colors !== undefined && isOnlyColor(colors, except)) return false
            return true
        })) return "効果によってボイドからコアを増やせない"
    }
    return null
}

// 置いてよい個数（0〜count）。禁止と、黒き聖杯・魂の海塔の上限をまとめて見る。累計には足さない（足すのは takeCoreGainAllowance）
export function coreGainAllowed(state: GameState, a: { pid: PlayerId; from: string; to: string; count: number; srcType?: CardType | undefined; srcColors?: Color[] | undefined }): number {
    if (coreGainBlocked(state, a.from, a.to, a.srcColors, a.pid)) return 0
    return Math.max(0, Math.min(a.count, coreGainAllowance(state, a.pid, a.srcType, a.from, a.to, a.srcColors)))
}
