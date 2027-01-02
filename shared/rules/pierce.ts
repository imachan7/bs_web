// 耐性の貫通（S1・F53A-8）。名前で挙げた耐性だけが防げる形・名前で挙げた耐性だけを貫く形・特定カード種別の効果による防ぎを貫く形を1つにまとめる
import type { CardType } from "../../server/src/type"
import type { Keyword } from "../keywords"

export type ArmorName = Extract<Keyword, "armor" | "heavyArmor" | "superArmor" | "superHeavyArmor" | "psArmor" | "vpsArmor" | "tpArmor" | "danmaku">

// 効果名に「装甲」を含む耐性のすべて（【弾幕】は「装甲」を含まないため入れない）
export const ALL_ARMOR_NAMES: ArmorName[] = ["armor", "heavyArmor", "superArmor", "superHeavyArmor", "psArmor", "vpsArmor", "tpArmor"]

// 名前で挙げた耐性だけが防げる（空なら何でも貫く）／名前で挙げた耐性だけを貫く／
// 指定カード種別の効果による耐性・防ぎだけを貫く（F53A-8：BS53-044B・054・063・XX02「相手のアルティメットの効果では防げない」）／
// 複数の貫通条件の合成（combinePierce 用）
export type Pierce =
    | { stoppedOnlyBy: ArmorName[]; notStoppedBy?: never; ignoreSourceTypes?: never; all?: never }
    | { notStoppedBy: ArmorName[]; stoppedOnlyBy?: never; ignoreSourceTypes?: never; all?: never }
    | { ignoreSourceTypes: CardType[]; stoppedOnlyBy?: never; notStoppedBy?: never; all?: never }
    | { all: Pierce[]; stoppedOnlyBy?: never; notStoppedBy?: never; ignoreSourceTypes?: never }

// 貫通 pierce が、耐性 by（null＝「効果を受けない」「破壊されない」「疲労しない」「コア除去耐性」など名前の無い耐性）を貫くか。
// sourceType はその耐性を出している発生源のカード種別（ignoreSourceTypes の判定に使う）
export function pierces(pierce: Pierce | null | undefined, by: ArmorName | null, sourceType?: CardType): boolean {
    if (pierce === undefined || pierce === null) return false
    if ("all" in pierce) return pierce.all.some((p) => pierces(p, by, sourceType))
    if ("ignoreSourceTypes" in pierce) {
        return sourceType !== undefined && pierce.ignoreSourceTypes.includes(sourceType)
    }
    if ("stoppedOnlyBy" in pierce) {
        return by === null || !pierce.stoppedOnlyBy.includes(by)
    }
    return by !== null && pierce.notStoppedBy.includes(by)
}

// 発生源種別による貫通（ignoreSourceTypes）を含むか。含まないときは従来の高速経路（boolean写し等）をそのまま使える
export function hasSourceTypePierce(pierce: Pierce | null | undefined): boolean {
    if (pierce === undefined || pierce === null) return false
    if ("all" in pierce) return pierce.all.some(hasSourceTypePierce)
    return "ignoreSourceTypes" in pierce
}
