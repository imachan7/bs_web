// プール一覧の「色→タイプ→コスト」並び順と、見出し（色×タイプ、多色は別枠）の生成
import type { CardData, CardType } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { tr, trText } from "../../../../shared/i18n"
import { FAMILY_GROUPS } from "./families"

// デッキ欄（DeckPane.svelte）と共用するカード種別の並び順
export const CARD_TYPE_ORDER: readonly CardType[] = ["spirit", "ultimate", "brave", "nexus", "magic"]

const COLOR_ORDER_MAP = new Map<string, number>(FAMILY_GROUPS.map(([key], i) => [key, i]))
const COLOR_LABEL_MAP = new Map<string, string>(FAMILY_GROUPS)
const TYPE_ORDER_MAP = new Map<CardType, number>(CARD_TYPE_ORDER.map((t, i) => [t, i]))

// 多色カードは単色と分けて "multi" 枠に入れる
export function colorGroupOf(card: CardData): string {
    return card.colors.length > 1 ? "multi" : (card.colors[0] ?? "multi")
}

export function groupKeyOf(card: CardData): string {
    return `${colorGroupOf(card)}:${card.type}`
}

export function groupLabelOf(card: CardData): string {
    const colorKey = colorGroupOf(card)
    const colorLabel = COLOR_LABEL_MAP.get(colorKey) ?? "多色"
    return tr`${trText(colorLabel)}・${trText(CARD_TYPE_LABELS[card.type])}`
}

export function compareByColorTypeCost(a: CardData, b: CardData): number {
    const ca = COLOR_ORDER_MAP.get(colorGroupOf(a)) ?? FAMILY_GROUPS.length
    const cb = COLOR_ORDER_MAP.get(colorGroupOf(b)) ?? FAMILY_GROUPS.length
    if (ca !== cb) return ca - cb
    const ta = TYPE_ORDER_MAP.get(a.type) ?? CARD_TYPE_ORDER.length
    const tb = TYPE_ORDER_MAP.get(b.type) ?? CARD_TYPE_ORDER.length
    if (ta !== tb) return ta - tb
    return a.cost - b.cost || a.cardId.localeCompare(b.cardId)
}

export interface PoolGroup {
    key: string
    colorKey: string
    label: string
    totalCount: number
    cards: CardData[]
}

// 段階表示（shown = visible.slice(0, limit)）から見出し付きグループを作る。
// visible が色→タイプ順で並んでいる前提なので、shown に含まれるカードだけから連続グループを組むことで
// 「カード0枚の見出し」や「もっと見る後の重複見出し」が構造上起きない
export function groupPoolCards(shown: readonly CardData[], totalVisible: readonly CardData[]): PoolGroup[] {
    if (shown.length === 0) return []
    const totals = new Map<string, number>()
    for (const card of totalVisible) {
        const key = groupKeyOf(card)
        totals.set(key, (totals.get(key) ?? 0) + 1)
    }
    const groups: PoolGroup[] = []
    for (const card of shown) {
        const key = groupKeyOf(card)
        const last = groups[groups.length - 1]
        if (last && last.key === key) {
            last.cards.push(card)
        } else {
            groups.push({
                key,
                colorKey: colorGroupOf(card),
                label: groupLabelOf(card),
                totalCount: totals.get(key) ?? 1,
                cards: [card],
            })
        }
    }
    return groups
}
