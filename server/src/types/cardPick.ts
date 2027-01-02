// カードの絞り込み（手札・トラッシュ・デッキなどのカードを選ぶ条件）。effectAction.ts から移した。

import type { BurstEvent, CardType, Color, EffectCounter, FamilyFilter, Keyword, NexusKind, TriggerEvent } from "../type"

// 払ったスピリットとの関係。pay が払う個体の合計コスト・色（合体中はブレイヴ込み）へ置き換えてから then を解決する（pay.ts の bindPaidValues）。costVsEventTarget＝破壊されたスピリットよりコストが低い（lower）・高い（higher）（fieldEventTriggers が cost に置き換えてから解決する。合体スピリットはホストとブレイヴの合計。BS22-X02）。sameTeamAsEventSubject＝イベント主体のスピリットと同じチーム（fieldEventTriggers が team 配列へ置き換えてから解決する。チーム無しは空配列で不一致。BSC23-045-2）。sameFamilyAsEventSubject＝イベント主体のスピリットと同じ系統（fieldEventTriggers が family 配列へ置き換えてから解決する。系統無しは空配列で不一致。BS38-RVX05-2）。atLeastTaxedCost＝税（effectTax）を課されたカードの印刷コスト以上（effectTax.ts が cost に置き換えてから解決するので matchesPick は読まない）。color の配列＝どれかの色。anyOf＝ほかの軸とは AND。costIn は matchesPick（revealAction。moveCards from:"revealed" の pick 含む）と symbolWhenSummoning の pick が読む（#1557）。differentNameFromSelf・keisho は reveal のみ対応。hasTrigger＝レベル不問（reveal 等のデッキ・手札のカード用）。keywordExclude＝そのキーワードを**持たない**（ラベルは効果の見出しの keyword フィールドで判定。手札のカード用）。distinctColors＝色が互いに異なるカードを1枚ずつ選ぶ（二部マッチングで判定し、担当は保存しない。moveCards の choosable が読む。BS30-040-1）。distinctNames＝カード名が互いに異なるカードを1枚ずつ選ぶ（moveCards の choosable と自動選択が読む。F27・BS34-046-1）。sameName＝最初に選んだカードとすべて同じカード名を選ぶ（moveCards の choosable が既存の pick.name 照合で読む。BS34-076-1）
export type CardPick = {
    declared?: "match"
    cardType?: CardType | CardType[]
    nexusKind?: NexusKind
    oracleFamily?: string // 「神託条件に系統：「〜」がある」。カード自身の系統（family）ではなく《神託》の〔…〕に書かれた系統を見る
    family?: FamilyFilter
    familyAll?: string[]
    familyExclude?: FamilyFilter
    color?: Color | Color[]
    allColors?: Color[] // 配列内の色をすべて持つ（多色・6色。CB05-057 Q26265・CB05-059）
    exactColors?: Color[] // 配列内の色と完全一致する（集合として一致。6色なら6色のみ。CB07-062 Q26286）
    onlyColor?: Color[]
    minColors?: number // 色数の下限（「2色以上のスピリットカード」。6色も含む。P18-04・Q18109。TargetFilter.minColors と同名・同判定）
    anyOf?: CardPick[]
    noBurst?: true
    hasWhileCombined?: true
    symbolless?: true
    imajinOnly?: true
    sagaOnly?: true // 神話ブレイヴだけ（braveKind＝isSagaBrave で判定。系統「神話」では決めない。Q29236）
    doubleFaced?: true // 両面カード（転醒カード等。face === "front" || face === "back"）。手札・デッキ・トラッシュでは必ず表を見る（Q1262・Q1273）
    name?: string
    keyword?: Keyword
    keywordAny?: Keyword[]
    keywordExclude?: Keyword
    keywordNameContains?: string
    nameIncludes?: string | string[]
    nameIncludesAll?: string[] // すべての文字列をカード名に含むもの（AND。CB15-074「カード名にそのカード名と「サバイブ」を含む」）
    nameNotContains?: string | string[] // カード名にこの文字列を含まないものだけ（nameIncludes の否定。配列＝いずれも含まない。F3435-20・BSC35-A019）
    team?: string | string[]
    sameTeamAsEventSubject?: true
    sameFamilyAsEventSubject?: true
    typeTag?: string
    cost?: number | { min?: number; max?: number }
    maxCostCounter?: EffectCounter
    hasBurst?: true
    hasSBurst?: true
    hasAccel?: boolean // true＝【アクセル】を持つ／false＝持たない（BSC32-031-2）。判定は cardHasAccel 1か所
    burstEvent?: BurstEvent
    differentNameFromSelf?: true
    distinctColors?: true
    distinctNames?: true
    sameName?: true
    sameCost?: true
    nameExcludes?: string
    vanilla?: true
    keisho?: true
    costIn?: number[]
    costNotIn?: number[] // F54B-6（BS54-016_B）：印刷コスト（領域コスト変更込み）がこの一覧に含まれない
    hasEx?: true
    hasTrigger?: TriggerEvent
    hasSpiritSoul?: true
    atLeastTaxedCost?: true
    costVsEventTarget?: "lower" | "higher"
    maxCostAsPaid?: true
    costEqualsLastDestroyedPlus?: number // 直前の破壊で破壊されたスピリットの合計コスト + この値と等しいコスト（moveCards が cost に置き換える。CB06-028 Q13328）
    sameColorAsPaid?: true
    exactColorAsPaid?: true // 払ったスピリットの色（合体中はブレイヴ込み）と完全一致する（pay が exactColors へ置き換える。CB07-062 Q26286）
    sameColorAsSelfSymbols?: true
    sameColorAsRevealed?: true // **データ専用の印**：peekOpponentBurst／revealOpponentBurst の then の中だけで書く。見た／オープンしたカードの色（1色でも重なればよい：Q13938）が解決時に color へ置き換わる（色は action で運ぶ。設計の原則3）
    usedInCurrentBattle?: true // F55C-4（BS55-TCP08_B）：このバトル中に自分が使用したカードのみ（state.battle.usedMagics と照合）
}
