// デッキからのオープン・トラッシュ送り（破棄／《神託》）を起こした効果の発生源の絞り込み。
// openedBy と onMilledFromDeck の両方から同じ型・同じ判定で読む
import type { CardType, Color, NexusKind } from "../type"

export interface DeckEffectSourceSingleFilter {
    side: "own" | "opponent" | "any" // 「自分の〜の効果で」＝"own"（省略不可）
    color?: Color | Color[] // 発生源の現在の色（配列＝OR）
    cardType?: CardType | CardType[] // 発生源の種別（配列＝OR）
    nexusKind?: NexusKind // 発生源のネクサス種別（"grandwalker" 等。BS45-034）
    family?: string | string[] // 発生源の系統（配列＝OR）
    cardName?: string // 発生源のカード名（完全一致）
    grandwalkerNameIncludes?: string // 創界神ネクサスのカード名部分一致
    anyOf?: never
}

export type DeckEffectSourceFilter =
    | DeckEffectSourceSingleFilter
    | {
          anyOf: DeckEffectSourceSingleFilter[] // いずれかの条件に一致すればよい（例：「自分の緑のスピリット/創界神ネクサス」SD47-CP01）
          side?: never
          color?: never
          cardType?: never
          nexusKind?: never
          family?: never
          cardName?: never
          grandwalkerNameIncludes?: never
      }
