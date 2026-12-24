// 『召喚時』効果1つの指し先（どのカードのどのエントリか）。相手の召喚時効果を引き取る割り込み（summonEffectTakeover）が action で運ぶ
export interface SummonEffectRef {
    cardId: string
    effectId: string
    level: number // 発揮した側の Lv。引き取った側は自分の Lv でなくこの値でエントリの levels を見る
}
