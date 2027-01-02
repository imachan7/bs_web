// 【チェンジ】を効果で使用するアクション型
import type { CardPick } from "./cardPick"
import type { EffectAction, Runtime } from "./effectAction"

// 使う【チェンジ】のある場所。kourinOrigin＝煌臨元からデッキの下に戻して使う（FCB06-22）
export type ChangeFromZone = "hand" | "revealed" | "tegamoto" | "kourinOrigin" | "trash"

// 効果発揮後の入れ替えの扱い。"summonInsteadOfSwap"＝入れ替えられるスピリットがいるときだけ、
// 入れ替えずに「コストを支払わずに召喚する」か「破棄する」かを選ぶ（いなければ破棄。Q13135・Q13136）
export type ChangeSwapMode = "normal" | "summonInsteadOfSwap" | "effectOnly"

// 【チェンジ】1枚をコストを支払わずに（または fixedCost を支払って）使用する（CB04-050・069・X03／FCB08-26・CB08-XX01）。
// optional＝使用しないことを選べる。then＝その【チェンジ】の効果発揮後に解決する後続アクション
export type UseChangeFreeAction = {
    type: "useChangeFree"
    pick: CardPick
    optional: boolean
    swapMode: ChangeSwapMode
    fixedCost?: number
    then?: EffectAction
    flashTaxPaid?: Runtime<true>
    flashTaxPickedIndex?: Runtime<number>
    changeCostPaid?: Runtime<true>
} & (
    | { from: "hand"; discardRestBeforeUse?: never }
    | { from: "revealed"; discardRestBeforeUse: true } // 使う1枚を決めたら、使用する前に残りを破棄する（Q13109）
    | { from: "kourinOrigin"; discardRestBeforeUse?: never } // FCB06-22（CB06-X06）：自身の煌臨元カード1枚をデッキの下に戻すことで、その【チェンジ】を無償発揮する（Q13424・Q13428・Q13430）
    | { from: "trash"; discardRestBeforeUse?: never; pay: "free" | "cost"; stayInTrash: boolean; swapDest: "hand" | "trash" } // C15B-6（CB15-051・CB15-CP02）：トラッシュにある【チェンジ】を使用する（stayInTrash＝トラッシュから移動させない、swapDest＝入れ替えた場のスピリットの行き先）
)
