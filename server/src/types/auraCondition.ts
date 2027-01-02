// 継続効果が発揮される条件 AuraCondition
import { TargetFilter } from "./targetFilter";
import { Keyword } from "./keyword";
import type { CardPick } from "./effectAction";
import type { GrandwalkerPick } from "./grandwalkerAction";
import type { SoulCoreZoneCond } from "./soulCoreCond";
import { AuraCounter, Color, FamilyFilter, Phase, ResolvedTargetFilter, SelfRelativeBpFilter, SymbolMark } from "../type";

// 常時BP修正（オーラ）の発動条件。満たすときのみ amount を適用する。
export type AuraCondition =
    | { hasOwnColor: Color } // 自分フィールドに指定色のスピリットまたはネクサスがある
    | { hasOwnColorSpirit: Color } // 自分フィールドに指定色のスピリットがいる
    | { hasOwnFamily: FamilyFilter } // 自分フィールドに指定系統のスピリットがいる（自身を含んでよい。配列＝いずれかの系統でOR。BS05黄道の虚空）
    | { firstBattleOfTurn: true } // どちらのターンでもよい
    | { ownAttacksAtLeast: number } // 自分のターン中で、このターンのアタック回数（宣言済みの今のアタックを含む）がN回以上（26RBS02-057「ターンのN回目以降のアタックなら」）
    | { selfHasSoulCore: true } // 発生源自身（合体中のブレイヴはホスト）に[ソウルコア]が置かれている間（部品 A）
    | { soulCoreIn: SoulCoreZoneCond } // 自分／相手の[ソウルコア]が指定の場所にある間（部品 E）
    | "ownReserveNotEmpty" // 自分のリザーブが1個以上
    | { selfBpAtMost: number } // 発生源自身の実効BPがこの値以下の間（kind:"constraint" の condition だけが発生源を渡す。26RBS02-001「このスピリットがBP3000以下なら、アタック/ブロックできない」）
    | { selfBpAtLeast: number } // 発生源自身の実効BPがこの値以上の間（kind:"constraint" の condition だけが発生源を渡す。BS34-059-2「このスピリットがBP20000以上のとき」）
    | { selfNotCombined: true } // 発生源自身が合体していない間（合体したらその場で外れる。auraAmount だけが発生源を渡す）
    | { selfRested: boolean } // 発生源自身が疲労状態(true)／回復状態(false)の間（auraAmount だけが発生源を渡す。それ以外の呼び出しでは不成立。26RBS03-035）
    | { otherOwnRefreshedSpirit: true } // FCB08-20（CB08-074-2）：対象スピリット以外に回復状態の自分のスピリットがいる間
    | "opponentAttackerRefreshed" // アタックしている相手のスピリットが回復状態（疲労していない）のとき（バトル中のアタッカーが相手側の場合のみ。26RBS03-043）
    | { ownAttackerMatches: TargetFilter } // 自分のスピリット（filter.kinds 指定時はその種別）のうち絞り込みに合うものがアタックしている間（BS36-052 バビレーサー等）
    | { ownInBattleMatches: TargetFilter } // 自分のスピリット（filter.kinds 指定時はその種別）のうち絞り込みに合うものがバトルしている間（アタック中・ブロック中。CB08-046）
    | { ownHasKeyword: Keyword } // 自分フィールドに指定キーワードを持つスピリットがいる（spiritHasKeywordで判定、付与キーワードも考慮。ブロントライデント）
    | { ownLifeAtMost: number } // 自分のライフ（コア数）がこの値以下（BS06鉄拳のカクタスガルー：ライフ3以下の間BP+3000）
    | { ownLifeExactly: number } // 自分のライフがちょうどこの値の間（BS31-XX02-3）
    | { ownHandAtMost: number } // 自分の手札枚数がこの値以下の間（BS35-057・BS35-062）
    | { opponentHandAtLeast: number } // 相手の手札枚数がこれ以上（PlayerView.handCountと同じ「非公開だが枚数だけは見える」情報。BoardPlayer.handCountがあればそれを、無ければhand.length（サーバー内部は常に実配列）を使う。BS08ブラックウガルルムLv2：相手の手札5枚以上
    | "hasOwnBurstSet" // 自分がバーストエリアにカードをセットしている間（docs/design/BURST.md）
    | { ownTrashOnlyColor: Color } // 自分のトラッシュにあるカードがこの色のカードだけの間（トラッシュ0枚なら該当色以外のカードが無いので成立＝空虚な真。BS14-003スカートゥース：「自分のトラッシュにあるカードが赤のカードだけの間」）
    | { opponentFieldColorsAtLeast: number; spiritsOnly?: true } // 持ち主から見た相手フィールドの色の種類数がこれ以上（shared/rules.opponentFieldColorCount。BS15共通器）
    | { ownFieldOnlyColor: Color; spiritsOnly?: true } // 自分フィールドのスピリット/ネクサスがすべてこの色1色だけの間（多色混在・0枚は不成立。shared/rules.ownFieldOnlyColor。BS15共通器）
    | { ownFieldOnlySymbolColor: Color } // 自分のフィールドにあるシンボルがこの色だけの間（他色としても扱うシンボル・究極シンボル・シンボル0は不成立。shared/rules/symbols.ts の ownFieldOnlySymbolColor）
    | { ownCardsOnlyColor: { zones: ("field" | "tegamoto" | "trash")[]; color: Color; atLeast: number } } // 【闇奥義・地獄】ほか（BS42-X03-3・Q6804〜Q6810）：指定領域のカードが指定色のみ（無色扱いは阻害せず枚数にも数えない・合体ブレイヴは個別に数え煌臨元/セット中バーストは数えない）で atLeast 枚以上
    | { opponentBurstSet: boolean } // 発生源の持ち主から見た**相手**がバーストをセットしている間（false指定時はセットしていない間）だけ有効（triggered.conditionの同名軸と同じ判定。BS15共通器：kind:"constraint"のcondition用。BS15-060バンディット・アームズ【合体時】：「相手がバーストをセットしている間」）
    | { uTriggerHitting: ResolvedTargetFilter } // このバトルで、絞り込みに合う持ち主のアルティメットの【Uトリガー】がヒットしている間（BattleState.uTriggerHitters。ULTIMATE_STAGE6.md §5）
    | { maxOwnSpirits: number } // 自分のスピリット（発生源を含む）がこの数以下の間
    | { battleOpponentMatches: SelfRelativeBpFilter } // 現在のバトルで、持ち主から見た相手側の当事者が絞り込みに合う間（triggered.condition の同名軸は発生源のバトル相手で引く）
    | { ownTeamAtLeast: { team: string; count: number; restedOnly?: true } } // 自分フィールドに指定チーム（CardData.team）所属のスピリットがcount体以上いる間。restedOnly指定時は疲労状態の個体だけを数える（26系ジェーン・ボゥ：「疲労状態の【レッドステラ】を持つ自分のスピリットが2体以上いるなら」）
    | { ownAllHaveTeam: string } // 自分のフィールドのスピリット/ネクサスが1体以上あり、そのすべてが指定チーム（CardData.team）に所属する間（26系「自分のスピリット/ネクサスすべてが【X】を持つなら」。0体では不成立。条件系のownAllHaveTeamと同じ判定）
    | { ownAllHaveFamily: string }
    | { ownAllBattlersHaveFamily: string } // 自分のスピリット/アルティメットすべて（ネクサスは数えない。1体以上必要）がこの系統を持つ間（BS49-044-2。shared/rules/level.ts の ownAllBattlersHaveFamily）
    | { ownAllSpiritsHaveFamily: string; costIn?: number[] } // 自分のスピリットすべて（ネクサスは見ない。1体以上必要）が系統を持ち、costIn指定時はコストもそのどれかである間（26RBS03-055/060「すべてがコスト2/4/6/8で系統：「黄玉」を持つなら」。IfCond.ownAllSpiritsHaveFamily と同じ判定）
    | { allOf: AuraCondition[] } // すべてが成り立つ間（anyOf のAND版。BS25-027-1「相手がバーストをセットしていない間」×「自分のアルティメットがいない間」）
    | { selfInBattle: boolean } // 発生源自身が今のバトルのアタッカー/ブロッカーである(true)／でない(false)間（BS25-026-2「バトルしていない疲労状態のこのスピリットは〜」）
    | { duringIkkidachi: true } // 一騎打のBP比べの間だけ（BS33-009-1）。通常の実効BPでは不成立で、一騎打の解決が effectiveBp の引数で明示したときだけ成立する
    | { duringBattleCompare: true } // バトルのBP比べの間だけ（F14・BSC22-016-2）。通常の実効BPでは不成立で、battleBp（バトル解決のBP比べ）が effectiveBp の引数で明示したときだけ成立する
    | { anyOf: AuraCondition[] } // いずれか1つが成り立つ間（重ねない。X13-16 Lv2-4：「バーストをセットしている間／バースト効果を持つ相手のスピリットがいる間」＝どちらか成立で+10000。オーラを2つに分けると両方成立で二重になる）
    | { not: AuraCondition } // 条件が成り立っていない間（BS25-004-2・BS25-037-2「自分のアルティメットがいるとき、かわりに」＝排他のもう一方の aura）
    | { opponentSpiritMatches: TargetFilter } // 持ち主から見た相手のスピリットのうち絞り込みに合うものが1体以上いる間（ownSpiritMatches の相手側。X13-16）
    | { opponentCardMatches: { kinds: ("spirit" | "brave" | "nexus")[]; family: FamilyFilter; printedCostIn: number[] } } // C13B-1（CB13-044 Lv2）：相手の場に指定種別・系統・本来のコスト一致のカードが1枚以上いる間
    | { ownSpiritMatches: TargetFilter } // 自分のスピリットのうち絞り込みに合うものが1体以上いる間（発生源自身も数える。excludeSelf は効かない。26RBS03-062「効果の記述を持たない自分の青のスピリットがいるなら」）
    | { selfSpiritCores: { atLeast?: number; atMost?: number } } // 発生源のスピリット（合体中のブレイヴはホスト）の上のコア数が範囲内の間（BS17-057「このスピリットのコアが2個の間」）
    | { ownColorSymbolsAtLeast: { color: SymbolMark; count: number } } // 自分のフィールドの指定色・神シンボルの合計がcount個以上（スピリット/ネクサス/創界神。countSymbols と同じ数え方。26RSD04-002・Q600）
    | { ownSymbolColorsAtLeast: number } // 自分のフィールドのシンボルから作れる異なる色の最大数がこれ以上（1シンボル1色・究極シンボル除外。ownSymbolColorCount。【六天連鎖】等。Q16787〜Q16789）
    | { ownTrashAllColor: Color } // 自分のトラッシュのカードすべてがこの色を持つ間（多色は色のどれかが一致すれば可。**0枚は不成立**＝ownTrashOnlyColor と逆。26RBS02-X06「トラッシュのカードすべてが紫なら」）
    | { ownEffectVanishedOpponentSpirit: true } // このターンに自分の効果で相手のスピリットが消滅（破壊ではない。コア0で場を離れた）していた間（oppSpiritRemovedByEffectThisTurn の "vanish"。26RSD02-X02）
    | { ownVanillaSpiritsAtLeast: number } // 自分のバニラスピリット（付与でバニラ扱いのものも含む）がN体以上
    | { allOwnNexusesHaveColor: Color } // 自分のネクサスすべてがこの色（0個でも成立。発生源がネクサスなら自身も数える）
    | { allOwnNexusesHaveFamily: string } // 自分のネクサスが1個以上あり、すべてがこの系統（0個は不成立）
    | { ownNexusCountExactly: number } // 自分のネクサスがちょうどN個の間
    | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number } } // 指定系統（配列＝OR）のスピリットがcount体以上（triggered 側の同名軸と同じ判定）
    | { ownFamilyNameKindsAtLeast: { family: string; count: number } } // 指定系統の自分のスピリットの異なるカード名の種類数がcount以上（F14。BSC16-033-1）
    | { ownDistinctTeamSpiritsAtLeast: number } // チーム名の異なる自分のスピリットがN体以上いる間（2チーム持ちは1体につき1チーム分の頭数。二部マッチングで最大化する ownDistinctTeamSpiritCount。BSC28-X03-3【詩姫連鎖】、Q12082・Q12083）
    | { ownNexusAtLeast: number } // 自分のネクサスがN個以上ある間（26RBS01-080「自分のネクサスがあるなら」）
    | { ownNexusColorAtLeast: { color: Color; count: number } }
    | { grandwalkers: GrandwalkerPick } // 条件に合う創界神ネクサスがある間（matchingGrandwalkers）
    | { ownCreationStone: { color: Color | "any" } } // F54A-6（BS54-013・034 等）：条件に合う自分の創界石ネクサスがある間（color は必須で既定色を作らない）
    | { ownFieldHasAllNames: string[] } // 自分のフィールドに指定したカード名すべてが1体ずつ揃っている間（MagicCondition の同名軸と同じ判定。名前の完全一致。BS24-043）
    | { ownFieldNameIncludes: { nameContains: string; kinds: ("spirit" | "ultimate" | "brave" | "nexus")[] } } // F46-5：自分のフィールドにカード名に nameContains を含む指定種別の個体がある間（BS46-RV001・069・RV002）
    | { ownFieldNameAtLeast: { nameContains?: string; nameIs?: string; count: number } } // カード名に nameContains を含む（nameIs は完全一致）自分のスピリットが count 体以上いる間（costMod の同名軸と同じ数え方。BSC33-054）
    | { ownUltimateAtLeast: number; color?: Color }
    | { ownFieldMagicTypeTag: string } // 自分のフィールドに残っているマジック（field.magics）に、指定した【タイプ：X】を持つものがある間（BSC18-030-3・032-3【歌】。F18）
    | { braveBothSlots: TargetFilter } // 異魔神ブレイヴの左右の合体元が両方ともフィルタを満たす間
    | { combinedWithSymbollessBrave: true } // 発生源自身がシンボルを持たないブレイヴと合体している間（BS36 F1）
    | { selfMatches: ResolvedTargetFilter } // 発生源自身（合体しているブレイヴの効果なら合体先のスピリット）がフィルタを満たす間（F-W14。SD39-010-2・SD39-011-3）
    | { keywordSpirit: { side: "own" | "opponent" | "both"; keyword: Keyword } } // 指定陣営のフィールドに指定キーワードを持つスピリットがいる間（「《煌臨》を持つスピリットがいる間」＝both、「自分の〜」＝own）
    | { opponentHasArmorNamed: true } // 相手のフィールドに効果名に「装甲」を含む効果（【装甲】【重装甲】【超装甲】【超重装甲】）を持つスピリット/アルティメットがいる間（G45-4・BS45-027）
    | { selfAttacking: true } // 発生源自身がアタックしている間（G45-5・BS45-072）
    | { count: AuraCounter; atLeast: number; atMost?: never } // 数えた値が atLeast 以上の間（if の count 条件と同形。カウンタは共有層で数え直せる AuraCounter に限る。P18-06「自分のトラッシュのコアが5個以上の間」）
    | { count: AuraCounter; atMost: number; atLeast?: number }
    | { phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" } } // 指定ステップかつ指定陣営のターンの間（CB11-002-e2「『自分のアタックステップ』このスピリットは相手によって破壊されない」）
    | { ownTrashDistinctNamesAtLeast: { pick: CardPick; count: number } } // C15A-6（CB15-005 等）：自分のトラッシュにある pick 一致カードの異なるカード名の種類数が count 以上ある間
    | { ownSpiritsCoverNames: { names: string[]; filter: TargetFilter } } // C15B-12（CB15-X02・Q14534）：filter に合う自分のスピリットから、names の言葉をそれぞれ含むものを別々に1体ずつ割り当てられる間（「それぞれ1体以上いるとき」）
