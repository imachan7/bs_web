// キーワード能力の名前 Keyword（本体は shared/keywords.ts の KEYWORD_REGISTRY）
import type { GrantableKeyword, Keyword } from "../../../shared/keywords"
export type { GrantableKeyword, Keyword }
// ── キーワード専用軸の許可表（#1268 項目8）──────────────────────────────
// kind:"keyword" エントリの軸は、キーワードごとに読み手が決まっている。
// 対象外のキーワードに専用軸を書いても型（effectDef.ts の1つの optional 袋）は
// 通ってしまい、読み手が読まないため無言で無視される（制限が消える／発動しない）。
// JSON データは型検査の外なので、scripts/validate-cards.ts がこの表を import して落とす
// （BURST_EVENTS 方式。許可集合の実体はここ1か所）。
// 許可集合は実データの使用状況ではなく読み手由来：共通軸は entryActive／
// spiritHasKeyword が全キーワードで読むもの、専用軸は各キーワードの読み手が読むもの。
// 新しいキーワードの宣言エントリを書くときは、実挙動の読み手を用意したうえでここへ追加する
// （表に無いキーワードの kind:"keyword" は validate が落とす）。

// 全キーワード共通で読まれる軸（whileCombined・condition は entryActive、
// hostKinds・outsideFieldOnly は spiritHasKeyword の走査が読む）
export const KEYWORD_ENTRY_COMMON_AXES = ["whileCombined", "condition", "hostKinds", "outsideFieldOnly"] as const

export interface KeywordEntryAxes {
    // 共通軸に加えてこのキーワードで読まれる専用軸
    axes: readonly string[]
    // 必ず書く軸
    required?: readonly string[]
    // 各グループからちょうど1つ書く（必須＋排他）
    exactlyOneOf?: readonly (readonly string[])[]
    // 軸→併用必須の軸（単独で書くと読まれない修飾軸）
    requires?: Readonly<Record<string, string>>
    // outsideFieldOnly（場の外でだけ持つ宣言）でない限り必須の軸
    requiredUnlessOutsideFieldOnly?: readonly string[]
    // colorsFrom に書ける値（読み手がキーワード×値の組み合わせで分岐するため、
    // 対象外の組み合わせは無言で死ぬ。continuous.ts の colorsFrom 処理）
    colorsFromValues?: readonly string[]
}

export const KEYWORD_ENTRY_AXES: Partial<Record<Keyword, KeywordEntryAxes>> = {
    // 専用軸なし（ラベル＋共通軸だけ。実挙動はエンジン側保持判定）
    awaken: { axes: [] },
    superAwaken: { axes: [] },
    clash: { axes: [] },
    jugeki: { axes: [] },
    funsai: { axes: [] },
    kobo: { axes: [] },
    seimei: { axes: [] },
    hyoheki: { axes: [] },
    jumetsugeki: { axes: [] },
    daifunsai: { axes: [] },
    makobo: { axes: [] },
    renjin: { axes: [] },
    shinRenjin: { axes: [] },
    soulSoku: { axes: [] },
    resshinsoku: { axes: [] },
    tsuigeki: { axes: [] },
    daitsuigeki: { axes: [] },
    // 装甲系：colors（固定色）か colorsFrom（都度算出）のどちらか一方。
    // colorsFrom の読み手は opponentFieldSymbols＝armor/heavyArmor/superHeavyArmor、
    // selfColors＝heavyArmor/superArmor の組み合わせだけを見る（continuous.ts・armor.ts）
    armor: { axes: ["colors", "colorsFrom"], exactlyOneOf: [["colors", "colorsFrom"]], colorsFromValues: ["opponentFieldSymbols"] },
    heavyArmor: { axes: ["colors", "colorsFrom"], exactlyOneOf: [["colors", "colorsFrom"]], colorsFromValues: ["opponentFieldSymbols", "selfColors"] },
    superArmor: { axes: ["colors", "colorsFrom"], exactlyOneOf: [["colors", "colorsFrom"]], colorsFromValues: ["selfColors"] },
    superHeavyArmor: { axes: ["colors", "colorsFrom"], exactlyOneOf: [["colors", "colorsFrom"]], colorsFromValues: ["opponentFieldSymbols"] },
    psArmor: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    vpsArmor: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    tpArmor: { axes: ["sourceLevels"], required: ["sourceLevels"] },
    danmaku: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    // count＝指定数（省略時は読み手が1として扱う）
    bofu: { axes: ["count"] },
    kyoshu: { axes: ["count"] },
    daikyoshu: { axes: ["count"] },
    bunsan: { axes: ["count"] },
    // 転召：dest 必須、対象の絞り込みは minCost か familyFilter のどちらか一方（tensho.ts）
    tensho: { axes: ["minCost", "familyFilter", "dest"], required: ["dest"], exactlyOneOf: [["minCost", "familyFilter"]] },
    burstTensho: { axes: ["minCost", "familyFilter", "dest"], required: ["dest"], exactlyOneOf: [["minCost", "familyFilter"]] },
    // 不死：引き金は triggerCosts か triggerFamilies のどちらか一方（revive.ts fushiCandidates。
    // 両方無いと一度も引き金にならない）
    fushi: { axes: ["triggerCosts", "triggerFamilies"], exactlyOneOf: [["triggerCosts", "triggerFamilies"]] },
    // 強化：kyoka（種類）が無いと kyokaBonus が数えない。exceptUltimate は修飾軸。
    // outsideFieldOnly の宣言（BS23-X01「持つものとして扱う」）だけは種類なしでよい
    kyoka: { axes: ["kyoka", "exceptUltimate"], requiredUnlessOutsideFieldOnly: ["kyoka"], requires: { exceptUltimate: "kyoka" } },
    // 招雷：shoraiCosts が本体、shoraiEachLevels は修飾軸（shorai.ts）
    shorai: { axes: ["shoraiCosts", "shoraiEachLevels"], required: ["shoraiCosts"], requires: { shoraiEachLevels: "shoraiCosts" } },
    // Uハンド：color が無いと手札から発動できる色が決まらない（burst.ts）
    uHand: { axes: ["color"], required: ["color"] },
    // 神速：action は召喚に続けて行う処理（summon.ts が soku エントリだけ読む）
    soku: { axes: ["action"] },
}

// kind:"keywordGrant" の軸。付与先の絞り込み・発揮条件は
// keywordGrantTargetMatches／continuousKeywordGrantCount が全キーワードで読む共通軸で、
// whileKourin は entryActive が全付与で判定する（BS42-042-3【煌臨中】合体スピリットすべてに【重装甲：∞】）。
// キーワード専用なのは colors（装甲系）・kyoka/exceptUltimate（強化）・count（指定数）だけ。
// count の値を読むのは kyoshuLimitOf（強襲）で、暴風・分散は「指定数」の意味を持つため許可する
// （省略時は1。BS07-060 の暴風付与は count 省略で正しい）
export const KEYWORD_GRANT_COMMON_AXES = [
    "target", "filter", "familyFilter", "colorFilter", "costFilter", "keywordFilter", "keywordFilterAny",
    "vanillaFilter", "braveInSpiritState", "minBp", "combinedFilter", "uncombinedFilter",
    "phase", "turn", "condition", "lentOnly", "whileCombined", "whileKourin", "onlyWhileSpiritState",
] as const

export const KEYWORD_GRANT_AXES: Partial<Record<Keyword, KeywordEntryAxes>> = {
    armor: { axes: ["colors"], required: ["colors"] },
    heavyArmor: { axes: ["colors"], required: ["colors"] },
    superArmor: { axes: ["colors"], required: ["colors"] },
    superHeavyArmor: { axes: ["colors"], required: ["colors"] },
    psArmor: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    vpsArmor: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    tpArmor: { axes: ["sourceLevels"], required: ["sourceLevels"] },
    danmaku: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    kyoka: { axes: ["kyoka", "exceptUltimate"], required: ["kyoka"], requires: { exceptUltimate: "kyoka" } },
    bofu: { axes: ["count"] },
    kyoshu: { axes: ["count"] },
    daikyoshu: { axes: ["count"] },
    bunsan: { axes: ["count"] },
    kido: { axes: ["colors"], required: ["colors"] },
    spiritSoul: { axes: ["colors"], required: ["colors"] },
}

// 期間つき付与（timedContent の type:"keyword"）の軸。colors を読むのは
// hasArmorAgainst／hasSuperArmorAgainst／hasSuperHeavyArmorAgainst だけで、重装甲の期間つき付与は色が読まれない
// （heavyArmorColorsGranted は継続付与と静的エントリからしか再構築されない）。
// count を読むのは kyoshuLimitOf と bunsan の指定数判定
export const TIMED_KEYWORD_AXES: Partial<Record<Keyword, KeywordEntryAxes>> = {
    armor: { axes: ["colors"], required: ["colors"] },
    superArmor: { axes: ["colors"], required: ["colors"] },
    superHeavyArmor: { axes: ["colors"], required: ["colors"] },
    psArmor: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    vpsArmor: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    tpArmor: { axes: ["sourceLevels"], required: ["sourceLevels"] },
    danmaku: { axes: ["sourceMaxCost"], required: ["sourceMaxCost"] },
    kyoshu: { axes: ["count"] },
    daikyoshu: { axes: ["count"] },
    bunsan: { axes: ["count"] },
}
