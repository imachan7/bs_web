// 個体の「デッキの横のコア」（CardInstance.deckSideCores。CB01-X04）を使うアクション
import type { EffectAction } from "./effectAction"

export type DeckSideCoreAction = {
    // 発生源の個体のデッキの横のコア1個を、ボイドか自分のネクサスに置く。
    // この移動で0個になったときだけ onZero を解決する（はじめから0個のときは何もしない）
    type: "spendSelfDeckSideCore"
    onZero: EffectAction
}
