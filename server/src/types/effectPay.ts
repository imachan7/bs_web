// 効果による召喚・配置の支払い方法（docs/design/SHINKOURIN_PARTS.md §2）。
// 計算本体は shared/rules/effectPay.ts に置く。
import type { GrandwalkerPick } from "./grandwalkerAction"

export type EffectPay =
    | "free"             // コストを支払わずに
    | "cost"             // 通常のコストを支払って（軽減あり）
    | "fieldCoresOnly"   // 今ある形のまま
    | { fixed: number }  // 「Nコスト支払って」。軽減しない
    | { allFor: number } // 「Nコストで召喚コストすべてを支払う」。軽減も余分コストの上乗せもしない（F47-33。BSC32-007-2）
    | { as: number }     // 「コストNとして」。総コストを N に置き換え、軽減はできる
    | { minusPerLastMoved: number } // 「戻したカード1枚につき、このカードのコストを-Nして召喚する」（CB05-054-e1）。軽減はできる
    | { fromGrandwalker: { pick: GrandwalkerPick; count: number; to: "void" } } // 「自分の◯◯の創界神ネクサスからNコストをボイドに支払って」（BS45-092）
