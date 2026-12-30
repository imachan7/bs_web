// 創界神ネクサスを回復させる器（refreshGrandwalkers）。候補は shared/rules/grandwalker.ts の matchingGrandwalkers と同じ絞り込み
import type { Runtime } from "./effectAction"
import type { GrandwalkerPick } from "./grandwalkerAction"

export type RefreshGrandwalkersAction = {
    type: "refreshGrandwalkers"
    pick: GrandwalkerPick
    all?: true // 候補すべてを回復する。無ければ1つを持ち主が選ぶ（回復状態のものも選べる。確定規則298行目）
    chosenByPlayer?: Runtime<true> // 内部用。対話で選ばれた1つを再開するときに付く
}
