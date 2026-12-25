// 効果による召喚・配置の支払い方法（docs/design/SHINKOURIN_PARTS.md §2）。
// 計算本体は shared/rules/effectPay.ts に置く。
export type EffectPay =
    | "free"             // コストを支払わずに
    | "cost"             // 通常のコストを支払って（軽減あり）
    | "fieldCoresOnly"   // 今ある形のまま
    | { fixed: number }  // 「Nコスト支払って」。軽減しない
    | { as: number }     // 「コストNとして」。総コストを N に置き換え、軽減はできる
