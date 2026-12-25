// 「カードから選ぶ欄」として画面へ送る形。サーバーの1か所（logic/cardPickView.ts）で選択待ちから作り、画面はこれだけを見て描く（docs/design/CARD_PICK.md §4）。
// カードの絞り込みの条件（types/cardPick.ts の CardPick）とは別のもの
import type { OptionCardZone } from "./choice"

// reveal＝オープン中、deck＝選ぶ人だけが見たデッキの中、oppHandSeen＝内容を見た相手の手札、oppHandHidden＝裏向きのまま選ぶ相手の手札
export type CardPickZone = OptionCardZone | "reveal" | "deck" | "oppHandSeen" | "oppHandHidden"

export type CardPickAudience = "both" | "you" | "none"

export interface CardPickView {
    source: { cardId: string; effectId?: string }
    ask: string
    audience: CardPickAudience
    // key は resolveChoice の答えにそのまま使う値（選択肢の文字・位置・instanceId）。cardId が null なら裏向き
    cards: { key: string; cardId: string | null; zone: CardPickZone; enabled: boolean }[]
    mode: { kind: "one" } | { kind: "many"; min: number; max: number } | { kind: "order" }
    decline: string | null // 断るボタンの文字。null＝断れない
}
