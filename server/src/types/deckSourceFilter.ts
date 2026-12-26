// デッキからのオープン・トラッシュ送り（破棄／《神託》）を起こした効果の発生源の絞り込み。
// openedBy と onMilledFromDeck の両方から同じ型・同じ判定で読む
import type { CardType, Color, NexusKind } from "../type"

export interface DeckEffectSourceFilter {
    side: "own" | "opponent" | "any" // 「自分の〜の効果で」＝"own"（省略不可）
    color?: Color | Color[] // 発生源の現在の色（配列＝OR）
    cardType?: CardType | CardType[] // 発生源の種別（配列＝OR）
    nexusKind?: NexusKind // 発生源のネクサス種別（"grandwalker" 等。BS45-034）
    family?: string | string[] // 発生源の系統（配列＝OR）
    cardName?: string // 発生源のカード名（完全一致）
    grandwalkerNameIncludes?: string // 創界神ネクサスのカード名部分一致
}
