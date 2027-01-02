// 召喚するカードの個体を作る。召喚の経路（手札・トラッシュ・公開・バースト・【不死】など）はすべてここを通す
import type { CardInstance, GameState, PlayerId } from "../type"
import type { SummonedFrom } from "../types/cardInstance"
import { isImajinBrave, summonExhausted } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import { createInstance, getCard, log } from "./GameState"
import { ownEffectSummonRefreshed } from "./keywords/keywordReveal"

// 召喚時に疲労状態で出すかの判定（優先順はここ1か所で決める）。
// 相手の「疲労状態で召喚させる」継続効果（summonExhausted）と自分の「効果で召喚するとき回復状態で召喚する」
// （ownEffectSummonRefreshed）が重なったときは、回復状態で召喚する側を優先する（BSC28-X05-2 の読み）。
// 逆の裁定になった場合は、下の `if (ownEffectSummonRefreshed(...)) return false` を
// `summonExhausted` の判定より後ろへ移すだけで切り替わる
function resolveSummonRested(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    exhausted: true | undefined,
    byEffect: { actorPid: PlayerId } | undefined,
    initialRested: boolean,
): boolean {
    if (isImajinBrave(cardId)) return false
    const summonedCard = getCard(cardId)
    if (ownEffectSummonRefreshed(state, pid, summonedCard, byEffect)) return false
    return initialRested || exhausted === true || summonExhausted(state, summonedCard, pid, byEffect)
}

// 疲労状態で召喚することを選べない個体（異魔神ブレイヴ・回復状態で召喚する効果が優先する召喚）
export function summonRestBlocked(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    if (isImajinBrave(inst.cardId)) return true
    return ownEffectSummonRefreshed(state, pid, getCard(inst.cardId), inst.summonedByEffectActor !== undefined ? { actorPid: inst.summonedByEffectActor } : undefined)
}

// 「疲労状態で召喚する」は「疲労する」ではないため exhaustSpirit を経由しない（ownSpiritExhausted は発火しない。Q20431）。
// ダイレクトブレイヴは後続の attachBrave の疲労合成がこの疲労を拾い、合体先へ伝播する。
// 異魔神ブレイヴは疲労できないため、疲労召喚の効果を受けても回復状態で召喚する（Q573）
export function createSummoned(state: GameState, pid: PlayerId, cardId: string, cores: number, from: SummonedFrom, by?: Parameters<typeof createInstance>[3], exhausted?: true, byEffectActorPid?: PlayerId): CardInstance {
    const inst = createInstance(cardId, state.turn, cores, by, from)
    if (byEffectActorPid !== undefined) inst.summonedByEffectActor = byEffectActorPid
    if (byEffectActorPid !== undefined && state.currentEffectSource?.instanceId !== undefined) {
        inst.summonedByEffectSourceId = state.currentEffectSource.instanceId
    }
    if (byEffectActorPid !== undefined && state.currentEffectSource?.cardId !== undefined) {
        inst.summonedByEffectSourceCardId = state.currentEffectSource.cardId
    }
    // exhausted＝効果文の「疲労状態で召喚する」（【フレンド】#1557）。summonExhausted（制約）と同じ場所で疲労させる
    const byEffect = byEffectActorPid !== undefined ? { actorPid: byEffectActorPid } : undefined
    inst.isRested = resolveSummonRested(state, pid, cardId, exhausted, byEffect, inst.isRested)
    initSelfDeckSideCores(state, inst)
    if (byEffectActorPid !== undefined) applySkipOracleOnEffectSummon(inst)
    return inst
}

// 「このカードを効果で召喚するとき、《神託》は発揮されない」（W49-1・BS49-007）。
// 効果で召喚された（byEffectActorPid !== undefined）すべての入口が createSummoned を通るため、ここ1か所で noOracle を立てる
function applySkipOracleOnEffectSummon(inst: CardInstance): void {
    for (const e of getCard(inst.cardId).effects) {
        if (e.kind !== "skipOracleOnEffectSummon") continue
        inst.noOracle = true
        noteCoverage(e, "skipOracleOnEffectSummon")
        return
    }
}

// 「このカードを召喚するとき、ボイドからコアをデッキの横に置く」。《煌臨》・【チェンジ】は召喚ではないので置かない
function initSelfDeckSideCores(state: GameState, inst: CardInstance): void {
    for (const e of getCard(inst.cardId).effects) {
        if (e.kind !== "initSelfDeckSideCores") continue
        inst.deckSideCores = (inst.deckSideCores ?? 0) + e.count
        noteCoverage(e, "initSelfDeckSideCores")
        log(state, `${getCard(inst.cardId).name}：ボイドからコア${e.count}個をデッキの横に置いた。`)
    }
}
