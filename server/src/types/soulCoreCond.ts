// ソウルコアの居場所の条件（部品 E）。継続効果・if・誘発・コスト等の条件欄が
// すべてこの1つの形を共有し、判定は shared/rules/soulCore.ts の soulCoreInZone 1つを通す。
// zone:"field" はスピリット・アルティメット・ネクサスの上、"life" はライフ（。#1503）、"removed" はゲームから除外（BS38-071 F9）
export type SoulCoreZoneCond = { whose: "own" | "opponent"; zone: "reserve" | "trash" | "field" | "life" | "removed" }
