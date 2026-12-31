// ライフが減ったあとの誘発（#1886・#1895）。ライフを減らす経路ごとに書き足すと漏れるため、
// 「自分のライフが減ったとき」（ownLifeLost）と相手側の「相手のライフが減ったとき」
// （opponentLifeLost。原因を問わない。Q6216 の読みを相手側にも当てる）はここを通す。
// ownLifeDamaged はバーストを聞かずに遅らせ、バーストは ownLifeLost 側の1回だけ聞く（#887）。
// 手札の「ライフが減ったとき召喚できる」は ownLifeLost の列に足される（#1868）。
import { emitEvent } from "./EffectModules"
import { declareEventBurst, fireFieldEventTriggers, resolveCollected } from "./fieldEventTriggers"
import type { LifeLossCause } from "./fieldEventTriggers"
import type { CollectedTrigger } from "./blockDeclared"
import { log, opponentOf } from "./GameState"
import { fireOwnSpiritReducedLife } from "./handFreeSummon"
import { fireTrigger } from "./triggers"
import { collectLifeReducedRebirths } from "./rebirth"
import { randomId } from "../../../shared/randomId"
import type { CardInstance, CardType, GameState, PlayerId } from "../type"

// ライフ減少1回分の情報。lifeLossByNoOwnBurst は減った本人のバーストだけを止める印なので、
// 相手側（opponentLifeLost）へは渡さない
export interface LifeLostInfo {
    lifeReduced: number
    lifeLossCause: LifeLossCause
    lifeLossByNoOwnBurst?: true
    soulCoreToReserve?: true
}

// ライフ減少後バーストの宣言。効果の外では、同じ出来事の場の効果と《転醒》を解決した後に宣言する。
// 効果の中では、場の効果と《転醒》は効果の出口まで遅れるが、宣言は減った時点に行う（適用はすべての解決の後。BURST.md §1.4）
function declareOwnLifeLostBurst(state: GameState, loserPid: PlayerId, info: LifeLostInfo): void {
    if (state.winner) return
    const deniedFor = state.currentEffectSource?.denyBurstEffect
    declareEventBurst(state, {
        pid: loserPid,
        event: "ownLifeDamaged",
        info: {
            lifeReduced: info.lifeReduced,
            ...(info.lifeLossByNoOwnBurst === true ? { lifeLossByNoOwnBurst: true } : {}),
            ...(deniedFor !== undefined ? { burstEffectDeniedFor: deniedFor } : {}),
        },
    })
}

function collectOwnLifeLost(state: GameState, loserPid: PlayerId, info: LifeLostInfo, items: CollectedTrigger[], rebirthKey: string): void {
    fireFieldEventTriggers(state, loserPid, "ownLifeLost", undefined, undefined, undefined, undefined, {
        lifeReduced: info.lifeReduced,
        lifeLossCause: info.lifeLossCause,
        ...(info.lifeLossByNoOwnBurst === true ? { lifeLossByNoOwnBurst: true } : {}),
        ...(info.soulCoreToReserve === true ? { soulCoreToReserve: true } : {}),
    }, undefined, undefined, undefined, undefined, items)
    collectLifeReducedRebirths(state, loserPid, loserPid, items, rebirthKey)
}

function collectOpponentLifeLost(state: GameState, loserPid: PlayerId, info: LifeLostInfo, items: CollectedTrigger[], rebirthKey: string): void {
    const oppPid = opponentOf(loserPid)
    fireFieldEventTriggers(state, oppPid, "opponentLifeLost", undefined, undefined, undefined, undefined, {
        lifeReduced: info.lifeReduced,
        lifeLossCause: info.lifeLossCause,
    }, undefined, undefined, undefined, undefined, items)
    collectLifeReducedRebirths(state, loserPid, oppPid, items, rebirthKey)
}

// ライフが減った本人側（ownLifeLost と本人側の《転醒》を同じ列に入れ、解決後にライフ減少後バーストを判定する）。
// バトルの step 0 はここから呼ぶ
export function fireOwnLifeLost(
    state: GameState,
    loserPid: PlayerId,
    info: LifeLostInfo,
    opts?: { skipBurst?: boolean },
): void {
    const items: CollectedTrigger[] = []
    const key = `lifeLost:${loserPid}:${randomId()}`
    collectOwnLifeLost(state, loserPid, info, items, key)
    if (items.length > 0) resolveCollected(state, items)
    if (opts?.skipBurst !== true) declareOwnLifeLostBurst(state, loserPid, info)
}

// 相手側だけ（バトルのライフダメージは段が分かれていて、ownLifeLost の段のあとにここを呼ぶ）
export function fireOpponentLifeLost(state: GameState, loserPid: PlayerId, info: LifeLostInfo): void {
    const items: CollectedTrigger[] = []
    const key = `lifeLost:${loserPid}:${randomId()}`
    collectOpponentLifeLost(state, loserPid, info, items, key)
    if (items.length > 0) resolveCollected(state, items)
}

// 両側を1回ずつ同じ列に集め、解決後にライフ減少後バーストを判定する。
// 並びは経路の従来どおりに呼び出し側が選ぶ（必須の引数。既定は作らない）：
// 相手の効果で減らした経路は opponentFirst（opponentLifeLost → ownLifeLost）、
// コスト・自分の効果の経路は ownFirst（ownLifeLost → opponentLifeLost）
export function fireLifeLostTriggers(
    state: GameState,
    loserPid: PlayerId,
    info: LifeLostInfo,
    order: "ownFirst" | "opponentFirst",
): void {
    const items: CollectedTrigger[] = []
    const rebirthKey = `lifeLost:${loserPid}:${randomId()}`
    if (order === "opponentFirst") {
        collectOpponentLifeLost(state, loserPid, info, items, rebirthKey)
        collectOwnLifeLost(state, loserPid, info, items, rebirthKey)
    } else if (order === "ownFirst") {
        collectOwnLifeLost(state, loserPid, info, items, rebirthKey)
        collectOpponentLifeLost(state, loserPid, info, items, rebirthKey)
    } else {
        const msg = `想定外のライフ減少誘発の並び: ${String(order)}`
        if (process.env.NODE_ENV === "production") {
            log(state, msg)
            return
        }
        throw new Error(msg)
    }
    if (items.length > 0) resolveCollected(state, items)
    declareOwnLifeLostBurst(state, loserPid, info)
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
