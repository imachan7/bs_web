// 「カードから選ぶ欄」として画面へ送る形。サーバーの1か所（logic/cardPickView.ts）で選択待ちから作り、画面はこれだけを見て描く（docs/design/CARD_PICK.md §4）。
// カードの絞り込みの条件（types/cardPick.ts の CardPick）とは別のもの
import type { OptionCardZone, RebirthOptionInfo } from "./choice"

// reveal＝オープン中、deck＝選ぶ人だけが見たデッキの中、oppHandSeen＝選ぶ人だけが内容を見た相手の手札、handOpen＝全部見せている手札（持ち主はもともと知っている）、oppHandHidden＝裏向きのまま選ぶ相手の手札、oppTegamotoFaceDownHidden＝裏向きのまま選ぶ相手の裏向きの手元
export type CardPickZone = OptionCardZone | "reveal" | "deck" | "oppHandSeen" | "handOpen" | "oppHandHidden" | "oppTegamotoFaceDownHidden" | "oppTegamotoFaceDownSeen"

export type CardPickAudience = "both" | "you" | "none"

export interface CardPickView {
    source: { cardId: string; effectId?: string } | null // null＝何の効果か分からない。画面は止めずに選べるようにし、増えたら火入れの検査（part190）が落とす
    ask: string
    audience: CardPickAudience
    // key は resolveChoice の答えにそのまま使う値（選択肢の文字・位置・instanceId）。cardId が null なら裏向き
    // note は、同じカードを見分けるための短い文字（「コア3個」など）。あれば置き場の印の代わりに出す
    // effectNote は、カードを押したときの効果欄の先頭に1行添える注意書き
    cards: { key: string; cardId: string | null; zone: CardPickZone; enabled: boolean; note?: string; effectNote?: string; rebirth?: RebirthOptionInfo }[]
    others: string[] // カードの付かない選択肢（「配置しない」など）。断るボタンと同じ段に出し、押したらそのまま答えになる
    mode: { kind: "one" } | { kind: "many"; min: number; max: number } | { kind: "order" }
    decline: string | null // 断るボタンの文字。null＝断れない
}
