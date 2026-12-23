// キーワードの集計と照合。絞り込みのたびに効果文を走査しないよう、読み込み時に1回だけ作って使う
import type { CardData, Keyword } from "../../../../server/src/type"
import { KEYWORDS, LABELED_KEYWORDS } from "../../../../shared/rules"

export const BURST_KEYWORD = "burst" as const
// 【Uトリガー】（WU・XU を含む）はキーワード能力の表に無いが、カードを探すときの手がかりなので並べる
export const UTRIGGER_KEYWORD = "uTrigger" as const
const UTRIGGER_TEXT = /【[WX]?Uトリガー】/
export type FilterKeyword = Keyword | typeof BURST_KEYWORD | typeof UTRIGGER_KEYWORD

export function keywordFilterLabel(kw: string): string {
    if (kw === BURST_KEYWORD) return "バースト"
    if (kw === UTRIGGER_KEYWORD) return "Uトリガー"
    return KEYWORDS[kw as Keyword]?.label ?? kw
}

// public/src/ui/vfx/keywords.ts の detectKeywordFromText と同じ表記規則で、効果文中の【ラベル】を拾う
const KEYWORD_LABELS: ReadonlyArray<{ kw: FilterKeyword; label: string }> = [
    ...(Object.keys(KEYWORDS) as Keyword[]).map((kw) => ({ kw, label: KEYWORDS[kw].label })),
    { kw: BURST_KEYWORD, label: "バースト" },
]

// キーワードを「持つ」のではなく、付与・参照条件として keyword 欄を使う kind
const NON_OWNED_KEYWORD_KINDS: ReadonlySet<string> = new Set([
    "keywordGrant",
    "handKeywordGrant",
    "trashReturnOnOwnKeywordSpiritDestroyed",
    "openedBy", // keyword 欄は「どのキーワードでオープンされたか」（#1563）
    "keywordRevealCostAs",
    "keywordRevealCostMod",
    "keywordRevealCount",
    "keywordRevealRest",
    "keywordSummonRefreshed",
])

// カード自身が持つキーワード（shared/rules/level.ts の hasKeyword と同じ基準：kind:"keyword"・LABELED_KEYWORDS・kind:"burst"。付与・参照 kind は除く）
export function ownedKeywordsOf(card: CardData): Set<FilterKeyword> {
    const set = new Set<FilterKeyword>()
    if (UTRIGGER_TEXT.test(card.effect ?? "")) set.add(UTRIGGER_KEYWORD)
    for (const e of card.effects) {
        if (e.kind === "burst") {
            set.add(BURST_KEYWORD)
            continue
        }
        if (e.kind === "keyword") {
            set.add(e.keyword)
            continue
        }
        if (NON_OWNED_KEYWORD_KINDS.has(e.kind)) continue
        const label = (e as { keyword?: Keyword }).keyword
        if (label !== undefined && LABELED_KEYWORDS.has(label)) set.add(label)
    }
    return set
}

// 効果文で扱うキーワード（cardId -> キーワード集合）。自身が持つキーワードは「持つ」側で拾うため除く
export function buildMentionedKeywords(cards: CardData[]): Map<string, Set<FilterKeyword>> {
    const result = new Map<string, Set<FilterKeyword>>()
    for (const card of cards) {
        const text = card.effect ?? ""
        if (!text.includes("【")) continue
        const owned = ownedKeywordsOf(card)
        const set = new Set<FilterKeyword>()
        for (const { kw, label } of KEYWORD_LABELS) {
            if (owned.has(kw)) continue
            if (text.includes(`【${label}】`) || text.includes(`【${label}：`) || text.includes(`【${label}:`)) {
                set.add(kw)
            }
        }
        if (set.size > 0) result.set(card.cardId, set)
    }
    return result
}

// キーワード絞り込みの判定。両方オフになったときは系統と同じく「持つ」として扱う
export function matchesKeywordFilter(
    card: CardData,
    selected: ReadonlySet<string>,
    mentioned: ReadonlySet<FilterKeyword> | undefined,
    keywordHas: boolean,
    keywordMention: boolean,
): boolean {
    if (selected.size === 0) return true
    const useHas = keywordHas || !keywordMention
    const owned = useHas ? ownedKeywordsOf(card) : null
    for (const kw of selected) {
        if (owned?.has(kw as FilterKeyword) || (keywordMention && mentioned?.has(kw as FilterKeyword))) return true
    }
    return false
}
