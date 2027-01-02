// キーワードの集計と照合。絞り込みのたびに効果文を走査しないよう、読み込み時に1回だけ作って使う
import type { CardData, Keyword } from "../../../../server/src/type"
import { KEYWORDS, LABELED_KEYWORDS } from "../../../../shared/rules"

export const BURST_KEYWORD = "burst" as const
// キーワード能力の表（shared/keywords.ts）に無いが、カードを探す手がかりなので並べるもの。効果文の見出しで見分ける。
// text＝自分が持つときの書き方。【アクセル】・《煌臨》は「：」が続くのが持つ側で、続かないのは「【アクセル】を持つ」のような参照
const TEXT_KEYWORDS = {
    uTrigger: { label: "Uトリガー", text: /【[WX]?Uトリガー】/ }, // WU・XU を含む
    sBurst: { label: "Sバースト", text: /【Sバースト：/ },
    accel: { label: "アクセル", text: /【アクセル：/ },
    spiritSoul: { label: "スピリットソウル", text: /【スピリットソウル[：】]/ },
    criticalHit: { label: "クリティカルヒット", text: /【クリティカルヒット/ },
    doubleHit: { label: "ダブルヒット", text: /【ダブルヒット/ },
    kagemusha: { label: "影武者", text: /【影武者[：】]/ },
    kourin: { label: "煌臨", text: /《煌臨：/ },
    godKourin: { label: "神煌臨", text: /《神煌臨：/ },
    superKourin: { label: "超煌臨", text: /《超煌臨：/ },
    oracle: { label: "神託", text: /《神託》〔/ },
    rebirth: { label: "転醒", text: /《(?:零|六天)?転醒：/ },
    kongenKaiki: { label: "根幻回帰", text: /【根幻回帰】/ },
    godSkill: { label: "神技", text: /【神技：/ },
    godDomain: { label: "神域", text: /^【神域】$/m },
    unseal: { label: "解封", text: /《解封》〔/ },
    mystery: { label: "神秘", text: /^(?:Lv[\d･Lv]+)?【神秘】/m },
    hadou: { label: "覇導", text: /【覇導】/ },
} as const
type TextKeyword = keyof typeof TEXT_KEYWORDS
export const UTRIGGER_KEYWORD = "uTrigger" as const
export type FilterKeyword = Keyword | typeof BURST_KEYWORD | TextKeyword

export function keywordFilterLabel(kw: string): string {
    if (kw === BURST_KEYWORD) return "バースト"
    if (kw in TEXT_KEYWORDS) return TEXT_KEYWORDS[kw as TextKeyword].label
    return KEYWORDS[kw as Keyword]?.label ?? kw
}

// public/src/ui/vfx/keywords.ts の detectKeywordFromText と同じ表記規則で、効果文中の【ラベル】を拾う
const KEYWORD_LABELS: ReadonlyArray<{ kw: FilterKeyword; label: string }> = [
    ...(Object.keys(KEYWORDS) as Keyword[]).map((kw) => ({ kw, label: KEYWORDS[kw].label })),
    { kw: BURST_KEYWORD, label: "バースト" },
    ...(Object.keys(TEXT_KEYWORDS) as TextKeyword[]).filter((kw) => kw !== UTRIGGER_KEYWORD).map((kw) => ({ kw, label: TEXT_KEYWORDS[kw].label })),
]

// キーワードを「持つ」のではなく、付与・参照条件として keyword 欄を使う kind
const NON_OWNED_KEYWORD_KINDS: ReadonlySet<string> = new Set([
    "keywordGrant",
    "handKeywordGrant",
    "accelCostMod", // keyword 欄は「どちらのコストを変えるか」（【アクセル】／【チェンジ】）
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
    for (const kw of Object.keys(TEXT_KEYWORDS) as TextKeyword[]) if (TEXT_KEYWORDS[kw].text.test(card.effect ?? "")) set.add(kw)
    for (const e of card.effects) {
        if (e.kind === "burst") {
            set.add(BURST_KEYWORD)
            continue
        }
        if (e.kind === "keyword") {
            set.add(e.keyword)
            continue
        }
        if (e.kind === "kongenKaiki") {
            set.add("kongenKaiki")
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
        if (!/[【《]/.test(text)) continue
        const owned = ownedKeywordsOf(card)
        const set = new Set<FilterKeyword>()
        for (const { kw, label } of KEYWORD_LABELS) {
            if (owned.has(kw)) continue
            if (text.includes(`【${label}】`) || text.includes(`【${label}：`) || text.includes(`【${label}:`) || text.includes(`《${label}》`)) {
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
