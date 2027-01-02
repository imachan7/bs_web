// ライフが減ったあとの誘発（#1886・#1895）。ライフを減らす経路ごとに書き足すと漏れるため、
// 「自分のライフが減ったとき」（ownLifeLost）と相手側の「相手のライフが減ったとき」
// （opponentLifeLost。原因を問わない。Q6216 の読みを相手側にも当てる）はここを通す。
// ownLifeDamaged はバーストを聞かずに遅らせ、バーストは ownLifeLost 側の1回だけ聞く（#887）。
// 手札の「ライフが減ったとき召喚できる」は ownLifeLost の列に足される（#1868）。
import { emitEvent } from "./EffectModules"
import { declareEventBurst, fireFieldEventTriggers } from "./fieldEventTriggers"
import type { LifeLossCause } from "./fieldEventTriggers"
import type { CollectedTrigger } from "./blockDeclared"
import { log, opponentOf } from "./GameState"
import { fireOwnSpiritReducedLife } from "./handFreeSummon"
import { fireTrigger } from "./triggers"
import { collectLifeReducedRebirths, resolveWithRebirths } from "./rebirth"
import { collectUnseal, unsealLifeReducedItems } from "./creationStone/unseal"
import { randomId } from "../../../shared/randomId"
import type { CardInstance, CardType, GameState, PlayerId } from "../type"

// ライフ減少1回分の情報。lifeLossByNoOwnBurst は減った本人のバーストだけを止める印なので、
// 相手側（opponentLifeLost）へは渡さない
export interface LifeLostInfo {
    lifeReduced: number
    lifeLossCause: LifeLossCause
    lifeLossByNoOwnBurst?: true
    soulCoreToReserve?: true
    burstEffectDeniedFor?: PlayerId | "both" // バーストは発動できるが、効果を発揮できない（BS52-RV002 Q8248・BS53-046 Q8379）
}

function fireOwnSide(state: GameState, loserPid: PlayerId, info: LifeLostInfo, skipBurst?: true, collect?: CollectedTrigger[]): void {
    fireFieldEventTriggers(state, loserPid, "ownLifeLost", undefined, undefined, undefined, undefined, {
        lifeReduced: info.lifeReduced,
        lifeLossCause: info.lifeLossCause,
        ...(info.lifeLossByNoOwnBurst === true ? { lifeLossByNoOwnBurst: true } : {}),
        ...(info.burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor: info.burstEffectDeniedFor } : {}),
        ...(info.soulCoreToReserve === true ? { soulCoreToReserve: true } : {}),
    }, undefined, undefined, undefined, skipBurst, collect)
}

function fireOpponentSide(state: GameState, loserPid: PlayerId, info: LifeLostInfo, collect?: CollectedTrigger[]): void {
    fireFieldEventTriggers(state, opponentOf(loserPid), "opponentLifeLost", undefined, undefined, undefined, undefined, {
        lifeReduced: info.lifeReduced,
        lifeLossCause: info.lifeLossCause,
        ...(info.burstEffectDeniedFor !== undefined ? { burstEffectDeniedFor: info.burstEffectDeniedFor } : {}),
    }, undefined, undefined, undefined, undefined, collect)
}

// 《転醒》と同じ列で場の効果を解決した後の、ライフ減少後バーストの宣言（適用はすべての解決の後。BURST.md §1.4）。
// 《転醒》が無いとき・効果の中では、今までどおり fireFieldEventTriggers の末尾が宣言する
function declareOwnLifeLostBurst(state: GameState, loserPid: PlayerId, info: LifeLostInfo): void {
    if (state.winner) return
    const deniedFor = info.burstEffectDeniedFor ?? state.currentEffectSource?.denyBurstEffect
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

function lifeRebirths(state: GameState, loserPid: PlayerId, sides: PlayerId[], cause?: LifeLossCause): CollectedTrigger[] {
    const items: CollectedTrigger[] = []
    const key = `lifeLost:${loserPid}:${randomId()}`
    items.push(...collectUnseal(state, unsealLifeReducedItems(state, sides)))
    for (const pid of sides) collectLifeReducedRebirths(state, loserPid, pid, items, key, cause)
    return items
}

// ライフが減った本人側だけ（バトルの step 0）。skipBurst＝同時アタックのまとめで、バーストは後で聞く
export function fireOwnLifeLost(state: GameState, loserPid: PlayerId, info: LifeLostInfo, opts: { skipBurst: boolean }): void {
    const rebirths = lifeRebirths(state, loserPid, [loserPid], info.lifeLossCause)
    let collected = false
    resolveWithRebirths(state, "ownLifeLost", rebirths, (collect) => {
        collected = collect !== undefined
        fireOwnSide(state, loserPid, info, opts.skipBurst ? true : undefined, collect)
    })
    if (collected && !opts.skipBurst) declareOwnLifeLostBurst(state, loserPid, info)
}

// 相手側だけ（バトルのライフダメージは段が分かれていて、ownLifeLost の段のあとにここを呼ぶ）
export function fireOpponentLifeLost(state: GameState, loserPid: PlayerId, info: LifeLostInfo): void {
    resolveWithRebirths(state, "opponentLifeLost", lifeRebirths(state, loserPid, [opponentOf(loserPid)], info.lifeLossCause), (collect) => fireOpponentSide(state, loserPid, info, collect))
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
    if (order !== "ownFirst" && order !== "opponentFirst") {
        const msg = `想定外のライフ減少誘発の並び: ${String(order)}`
        if (process.env.NODE_ENV === "production") {
            log(state, msg)
            return
        }
        throw new Error(msg)
    }
    let collected = false
    resolveWithRebirths(state, "ownLifeLost", lifeRebirths(state, loserPid, [loserPid, opponentOf(loserPid)], info.lifeLossCause), (collect) => {
        collected = collect !== undefined
        if (order === "opponentFirst") fireOpponentSide(state, loserPid, info, collect)
        fireOwnSide(state, loserPid, info, undefined, collect)
        if (order === "ownFirst") fireOpponentSide(state, loserPid, info, collect)
    })
    if (collected) declareOwnLifeLostBurst(state, loserPid, info)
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
