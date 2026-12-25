// 【チェンジ】を効果で使用するアクション型
import type { CardPick } from "./cardPick"

// 効果発揮後の入れ替えの扱い。"summonInsteadOfSwap"＝入れ替えられるスピリットがいるときだけ、
// 入れ替えずに「コストを支払わずに召喚する」か「破棄する」かを選ぶ（いなければ破棄。Q13135・Q13136）
export type ChangeSwapMode = "normal" | "summonInsteadOfSwap"

// 【チェンジ】1枚をコストを支払わずに使用する（CB04-050・069・X03）。optional＝使用しないことを選べる
export type UseChangeFreeAction = {
    type: "useChangeFree"
    pick: CardPick
    optional: boolean
    swapMode: ChangeSwapMode
} & (
    | { from: "hand"; discardRestBeforeUse?: never }
    | { from: "revealed"; discardRestBeforeUse: true } // 使う1枚を決めたら、使用する前に残りを破棄する（Q13109）
)
