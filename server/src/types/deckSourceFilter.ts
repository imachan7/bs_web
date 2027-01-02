// デッキからのオープン・トラッシュ送り（破棄／《神託》）を起こした効果の発生源の絞り込み。
// openedBy と onMilledFromDeck の両方から同じ型・同じ判定で読む
import type { CardType, Color, NexusKind } from "../type"

export interface DeckEffectSourceSingleFilter {
    side: "own" | "opponent" | "any" // 「自分の〜の効果で」＝"own"（省略不可）
    color?: Color | Color[] // 発生源の現在の色（配列＝OR）
    onlyColor?: Color // 発生源の現在の色がこの1色だけ（FW1-6・BS48-065「自分の緑1色のアルティメット」）
    cardType?: CardType | CardType[] // 発生源の種別（配列＝OR）
    nexusKind?: NexusKind // 発生源のネクサス種別（"grandwalker" 等。BS45-034）
    family?: string | string[] // 発生源の系統（配列＝OR）
    familyAll?: string[] // 発生源がすべての系統を持つ（AND。CB15-065・066「系統：「仮面」と「戦騎」を持つ自分のスピリット」）
    cardName?: string // 発生源のカード名（完全一致）
    cardNameIncludes?: string // 発生源のカード名（部分一致。cardNameContains で別名扱いも含めて見る。F1012-19・CB10-066）
    grandwalkerNameIncludes?: string // 創界神ネクサスのカード名部分一致
    grandwalkerSkillName?: string // 創界神ネクサスの【神技】限定で、カード名が完全一致（FW1-6・BS47-034・BS48-065。《神託》・【神域】は不一致）
    anyOf?: never
}

export type DeckEffectSourceFilter =
    | DeckEffectSourceSingleFilter
    | {
          anyOf: DeckEffectSourceSingleFilter[] // いずれかの条件に一致すればよい（例：「自分の緑のスピリット/創界神ネクサス」SD47-CP01）
          side?: never
          color?: never
          onlyColor?: never
          cardType?: never
          nexusKind?: never
          family?: never
          familyAll?: never
          cardName?: never
          cardNameIncludes?: never
          grandwalkerNameIncludes?: never
          grandwalkerSkillName?: never
      }
