// ライフが減ったあとの誘発（#1886・#1895）。ライフを減らす経路ごとに書き足すと漏れるため、
// 「自分のライフが減ったとき」（ownLifeLost）と相手側の「相手のライフが減ったとき」
// （opponentLifeLost。原因を問わない。Q6216 の読みを相手側にも当てる）はここを通す。
// ownLifeDamaged はバーストを聞かずに遅らせ、バーストは ownLifeLost 側の1回だけ聞く（#887）。
// 手札の「ライフが減ったとき召喚できる」は ownLifeLost の列に足される（#1868）。
import { emitEvent } from "./EffectModules"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import type { LifeLossCause } from "./fieldEventTriggers"
import { log, opponentOf } from "./GameState"
import { fireOwnSpiritReducedLife } from "./handFreeSummon"
import { fireTrigger } from "./triggers"
import type { CardInstance, CardType, GameState, PlayerId } from "../type"

// ライフ減少1回分の情報。lifeLossByNoOwnBurst は減った本人のバーストだけを止める印なので、
// 相手側（opponentLifeLost）へは渡さない
export interface LifeLostInfo {
    lifeReduced: number
    lifeLossCause: LifeLossCause
    lifeLossByNoOwnBurst?: true
    burstEffectDeniedFor?: PlayerId | "both"
    soulCoreToReserve?: true
}

// 相手側だけ（バトルのライフダメージは段が分かれていて、ownLifeLost の段のあとにここを呼ぶ）
export function fireOpponentLifeLost(state: GameState, loserPid: PlayerId, info: LifeLostInfo): void {
    fireFieldEventTriggers(state, opponentOf(loserPid), "opponentLifeLost", undefined, undefined, undefined, undefined, {
        lifeReduced: info.lifeReduced,
        lifeLossCause: info.lifeLossCause,
        ...(info.burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor: info.burstEffectDeniedFor } : {}),
    })
}

// 両側を1回ずつ。並びは経路の従来どおりに呼び出し側が選ぶ（必須の引数。既定は作らない）：
// 相手の効果で減らした経路は opponentFirst（ownLifeDamaged → opponentLifeLost → ownLifeLost）、
// コスト・自分の効果の経路は ownFirst（従来の ownLifeLost とそのバースト判定のあとに相手側を足す）
export function fireLifeLostTriggers(
    state: GameState,
    loserPid: PlayerId,
    info: LifeLostInfo,
    order: "ownFirst" | "opponentFirst",
): void {
    const fireOwn = (): void =>
        fireFieldEventTriggers(state, loserPid, "ownLifeLost", undefined, undefined, undefined, undefined, {
            lifeReduced: info.lifeReduced,
            lifeLossCause: info.lifeLossCause,
            ...(info.lifeLossByNoOwnBurst === true ? { lifeLossByNoOwnBurst: true } : {}),
            ...(info.burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor: info.burstEffectDeniedFor } : {}),
            ...(info.soulCoreToReserve === true ? { soulCoreToReserve: true } : {}),
        })
    if (order === "opponentFirst") {
        fireOpponentLifeLost(state, loserPid, info)
        fireOwn()
    } else if (order === "ownFirst") {
        fireOwn()
        fireOpponentLifeLost(state, loserPid, info)
    } else {
        const msg = `想定外のライフ減少誘発の並び: ${String(order)}`
        if (process.env.NODE_ENV === "production") {
            log(state, msg)
            return
        }
        throw new Error(msg)
    }
}

export function fireLifeReducedByEffect(
    state: GameState,
    loserPid: PlayerId,
    actorPid: PlayerId,
    amount: number,
    sourceType: CardType | undefined,
    self: CardInstance | null,
    soulCoreToReserve?: boolean,
): void {
    if (amount <= 0 || state.winner) return
    const soulOpt = soulCoreToReserve === true ? { soulCoreToReserve: true as const } : {}
    if (actorPid === loserPid) {
        // 自分の効果で自分のライフが減ったときも、相手側の「相手のライフが減ったとき」は働く（#1895）
        fireLifeLostTriggers(state, loserPid, {
            lifeReduced: amount,
            lifeLossCause: { pid: actorPid, kind: "effect", sourceType, sourceInst: self },
            ...soulOpt,
        }, "ownFirst")
        return
    }
    emitEvent(state, { type: "lifeDamage", pid: loserPid, amount })
    fireFieldEventTriggers(state, loserPid, "ownLifeDamaged", undefined, undefined, undefined, undefined, {
        ...(sourceType !== undefined ? { causeType: sourceType } : {}),
        lifeReduced: amount,
        lifeLossCause: { pid: actorPid, kind: "effect", sourceType, sourceInst: self },
    }, undefined, undefined, undefined, true)
    fireLifeLostTriggers(state, loserPid, {
        lifeReduced: amount,
        lifeLossCause: { pid: actorPid, kind: "effect", sourceType, sourceInst: self },
        ...soulOpt,
    }, "opponentFirst")
    if ((sourceType === "spirit" || sourceType === "ultimate") && self && !state.winner) {
        fireOwnSpiritReducedLife(state, actorPid, self)
        if (!state.winner) fireTrigger(state, actorPid, self, "onLifeReduced")
    }
}
