// 耐性の貫通（S1）。名前で挙げた耐性だけが防げる形と、名前で挙げた耐性だけを貫く形を1つにまとめる
import type { Keyword } from "../keywords"

export type ArmorName = Extract<Keyword, "armor" | "heavyArmor" | "superArmor" | "superHeavyArmor" | "psArmor" | "danmaku">

// 効果名に「装甲」を含む耐性のすべて（【弾幕】は「装甲」を含まないため入れない）
export const ALL_ARMOR_NAMES: ArmorName[] = ["armor", "heavyArmor", "superArmor", "superHeavyArmor", "psArmor"]

// 名前で挙げた耐性だけが防げる（空なら何でも貫く）／名前で挙げた耐性だけを貫く
export type Pierce = { stoppedOnlyBy: ArmorName[] } | { notStoppedBy: ArmorName[] }

// 貫通 pierce が、耐性 by（null＝「効果を受けない」「破壊されない」「疲労しない」など名前の無い耐性）を貫くか
export function pierces(pierce: Pierce | null | undefined, by: ArmorName | null): boolean {
    if (pierce === undefined || pierce === null) return false
    if ("stoppedOnlyBy" in pierce) {
        return by === null || !pierce.stoppedOnlyBy.includes(by)
    }
    return by !== null && pierce.notStoppedBy.includes(by)
}
