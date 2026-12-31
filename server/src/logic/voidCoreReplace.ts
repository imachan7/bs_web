// kind:"voidCoreFromLife"（BS32-011 陰陽童。Q5374〜Q5379・Q28729・Q28730）。
// 効果でボイドからコアを増やすとき、移動元を効果の持ち主のライフへ置き換える処理の共通入口。
// ライフ0の勝敗確定と ownLifeLost（バースト抑止つき）は、コアを置き終わってから finishReplacedLifeLoss で行う
import type { CardInstance, CardType, Color, GameState, PlayerId } from "../type"
import { getCard, log } from "./GameState"
import { currentLevel, effectSources } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { matchesFamilyFilter } from "../../../shared/rules/keywordState"
import { noteCoverage } from "../../../shared/coverage"
import { coreGainBlocked, takeCoreGainAllowance } from "./coreGainCap"
import { lifeLossAllowed, recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { normalLifeOf, takeLifeCores } from "./lifeCores"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"

type VoidCoreBurstMode = "cantActivate" | "cantResolveEffect"

// 場に有効な voidCoreFromLife のバースト制限（cantActivate と cantResolveEffect が両方あれば発動不可を優先）
function activeVoidCoreBurstMode(state: GameState): VoidCoreBurstMode | null {
    let found: VoidCoreBurstMode | null = null
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(state, pid)) {
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind !== "voidCoreFromLife") continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (!entryActive(state, pid, inst, effect, currentLevel(inst).level)) continue
                noteCoverage(effect, "voidCoreFromLife")
                if (effect.burstRestriction === "cantActivate") {
                    found = "cantActivate"
                } else if (effect.burstRestriction === "cantResolveEffect") {
                    if (found === null) found = "cantResolveEffect"
                } else {
                    const msg = `想定外の voidCoreFromLife.burstRestriction: ${String((effect as { burstRestriction?: unknown }).burstRestriction)}`
                    if (process.env.NODE_ENV === "production") {
                        log(state, msg)
                        continue
                    }
                    throw new Error(msg)
                }
            }
        }
    }
    return found
}

// 場に有効な voidCoreFromLife があるか（お互い両方に効く）
export function hasVoidCoreFromLife(state: GameState): boolean {
    return activeVoidCoreBurstMode(state) !== null
}

// F5253-19（BS52-RV002）：指定系統を持たない創界神ネクサスへの《神託》コアをライフからに置き換える有効な効果があるか
export function hasOracleVoidCoreFromLife(state: GameState, gwPid: PlayerId, gw: CardInstance): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const inst of effectSources(state, pid)) {
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind !== "voidCoreFromLife" || effect.burstRestriction !== "cantResolveEffect") continue
                if (effect.phase !== undefined && state.phase !== effect.phase) continue
                if (!entryActive(state, pid, inst, effect, currentLevel(inst).level)) continue
                if (matchesFamilyFilter(state, gwPid, gw, effect.oracleExcludeFamily)) continue
                noteCoverage(effect, "voidCoreFromLife")
                return true
            }
        }
    }
    return false
}

// F5253-19（BS52-RV002）：《神託》の置換で持ち主のライフから通常コアだけを取り除く（Q19542：創界神ネクサスに[ソウルコア]は置けない）
export function takeReplacedOracleCores(state: GameState, actorPid: PlayerId, gw: CardInstance, want: number): number {
    const pool = normalLifeOf(state, actorPid)
    if (pool <= 0 || want <= 0) return 0
    const allowed = Math.min(
        pool,
        lifeLossAllowed(state, {
            pid: actorPid,
            amount: want,
            cause: "effect",
            actorPid,
            sourceType: "nexus",
            sourceInstance: gw,
        }),
    )
    if (allowed <= 0) return 0
    const { taken } = takeLifeCores(state, actorPid, allowed, "instance", { toInstanceId: gw.instanceId })
    if (taken <= 0) return 0
    recordLifeLoss(state, actorPid, taken, gw, "effect")
    return taken
}

// 置換後に効果の持ち主（actorPid）のライフから取り出せる個数（0〜want）。
// 実際に発揮しているコア増加効果の持ち主は元のまま（Q28729）なので actorPid = pid、原因は "effect"（Q28730）
export function availableReplacedLifeCores(
    state: GameState,
    actorPid: PlayerId,
    self: CardInstance | null,
    srcType: CardType | undefined,
    want = Number.POSITIVE_INFINITY,
): number {
    const life = state.players[actorPid].life
    if (life <= 0 || want <= 0) return 0
    const allowed = lifeLossAllowed(state, {
        pid: actorPid,
        amount: want,
        cause: "effect",
        actorPid,
        sourceType: srcType,
        sourceInstance: self ?? undefined,
    })
    return Math.min(life, allowed)
}

// ライフから取れる分だけ取り除く。勝敗確定と ownLifeLost 発火は、コアを置き終えた後に呼び出し側が finishReplacedLifeLoss で行う。
// dest は置き先（[ソウルコア]がライフにあるときの所在の行き先。instance のときは toInstanceId が必須）
export function takeReplacedVoidCores(
    state: GameState,
    actorPid: PlayerId,
    self: CardInstance | null,
    srcType: CardType | undefined,
    want: number,
    dest: "reserve" | "trash" | "void" | "instance",
    toInstanceId?: string,
    soulFromLife?: boolean,
): number {
    const allowed = availableReplacedLifeCores(state, actorPid, self, srcType, want)
    if (allowed <= 0) return 0
    const { taken, soulToReserve } = takeLifeCores(state, actorPid, allowed, dest, {
        ...(toInstanceId !== undefined ? { toInstanceId } : {}),
        ...(soulFromLife ? { soulFromLife: true } : {}),
    })
    if (taken <= 0) return 0
    recordLifeLoss(state, actorPid, taken, self, "effect")
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [actorPid])
    return taken
}

// コアを置き終えた後の事後処理：ライフ0の勝敗確定と、バースト抑止つき ownLifeLost の発火
export function finishReplacedLifeLoss(
    state: GameState,
    actorPid: PlayerId,
    taken: number,
    self: CardInstance | null,
    srcType: CardType | undefined,
    burstMode?: VoidCoreBurstMode,
): void {
    if (taken <= 0) return
    if (settleLifeZero(state, actorPid) === "lost") return
    const mode = burstMode ?? activeVoidCoreBurstMode(state)
    fireLifeLostTriggers(state, actorPid, {
        lifeReduced: taken,
        ...(mode === "cantResolveEffect" ? { burstEffectDeniedFor: "both" as const } : { lifeLossByNoOwnBurst: true as const }),
        lifeLossCause: { pid: actorPid, kind: "effect", sourceType: srcType, sourceInst: self },
    }, "ownFirst")
}

// ボイドからコアを得る入口用の共通取り出し（voidCoreFromLife 置換・禁止・上限をまとめて見る）
export function takeVoidOrLifeCores(
    state: GameState,
    actorPid: PlayerId,
    self: CardInstance | null,
    srcType: CardType | undefined,
    to: "field" | "reserve",
    want: number,
    sourceName: string,
    srcColors?: Color[],
    toInstanceId?: string,
): { placed: number; fromLife: boolean } {
    if (hasVoidCoreFromLife(state)) {
        const placed = takeReplacedVoidCores(state, actorPid, self, srcType, want, to === "field" ? "instance" : "reserve", toInstanceId)
        if (placed <= 0) log(state, `${sourceName}：ライフからコアを置けなかった。`)
        return { placed, fromLife: true }
    }
    const blocked = coreGainBlocked(state, "void", to, srcColors, actorPid)
    if (blocked) {
        log(state, `${sourceName}：${blocked}ため置かなかった。`)
        return { placed: 0, fromLife: false }
    }
    const placed = takeCoreGainAllowance(state, actorPid, srcType, "void", to, want)
    if (placed <= 0) log(state, `${sourceName}：効果により、これ以上コアを置けなかった。`)
    return { placed, fromLife: false }
}
