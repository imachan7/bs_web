// 召喚するカードの個体を作る。召喚の経路（手札・トラッシュ・公開・バースト・【不死】など）はすべてここを通す
import type { CardInstance, GameState, PlayerId } from "../type"
import type { SummonedFrom } from "../types/cardInstance"
import { isImajinBrave, summonExhausted } from "../../../shared/rules"
import { createInstance, getCard } from "./GameState"

// 「疲労状態で召喚する」は「疲労する」ではないため exhaustSpirit を経由しない（ownSpiritExhausted は発火しない。Q20431）。
// ダイレクトブレイヴは後続の attachBrave の疲労合成がこの疲労を拾い、合体先へ伝播する。
// 異魔神ブレイヴは疲労できないため、疲労召喚の効果を受けても回復状態で召喚する（Q573）
export function createSummoned(state: GameState, pid: PlayerId, cardId: string, cores: number, from: SummonedFrom, by?: Parameters<typeof createInstance>[3], exhausted?: true, byEffectActorPid?: PlayerId): CardInstance {
    const inst = createInstance(cardId, state.turn, cores, by, from)
    // exhausted＝効果文の「疲労状態で召喚する」（【フレンド】#1557）。summonExhausted（制約）と同じ場所で疲労させる
    const byEffect = byEffectActorPid !== undefined ? { actorPid: byEffectActorPid } : undefined
    if ((exhausted === true || summonExhausted(state, getCard(cardId), pid, byEffect)) && !isImajinBrave(cardId)) inst.isRested = true
    return inst
}
