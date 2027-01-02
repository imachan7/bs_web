// 継続効果の量に使う数え方 AuraCounter
import type { CardPick } from "./effectAction";
import type { GrandwalkerPick } from "./grandwalkerAction";
import { TargetFilter } from "./targetFilter";
import { Keyword } from "./keyword";
import { Color, FamilyFilter } from "../type";

// 常時BP修正（オーラ）のカウンタ。発生源の持ち主基準で数える。
export type AuraCounter =
    | "ownLife" // 自分のライフのコア数
    | "opponentLife" // 相手のライフのコア数（BS54-016 転醒条件等）
    | "ownCount" // 自分のカウントエリアのコア数（F52A-1・BS52-026/037/048/RV004）
    | { ownCountPer: number } // 自分のカウントを N で割った切り捨て（BS53-008「自分のカウント2につき」）
    | "ownReserve" // 自分のリザーブのコア数
    | "bothReserve" // お互いのリザーブのコア数の合計（CB07-019）
    | "ownNexuses" // 自分のネクサス数
    | "allNexuses" // 両者のネクサス数の合計
    | "ownExhausted" // 自分の疲労スピリット数
    | "targetArmorColors" // **対象自身**（発生源ではない）が持つ【装甲】の指定色数。静的・一時付与・継続付与を合算・重複除く（BS05アイシクルアサルト）
    | "targetBofuCount" // 対象自身が持つ【暴風】の指定数（bofuCountFor）
    | "targetReductionSymbols" // **対象自身**の軽減シンボルの数（カード静的な reduction の個数。SD01-038 エメラルドブースト＝軽減シンボル1つにつきBP+1000）
    | "ownRestedUltimatesBpSum" // 自分の疲労状態のアルティメットすべての実効BPの合計（アルティメットは含むが、場に無ければ0。BS26-044 猫人剣士バーマン Lv2：「疲労状態の自分のアルティメットすべてのBP合計」）。合計そのものを量にするので BP+ は常時追従する
    | { anyFamily: string | string[] } // 両陣営の指定系統のスピリット数（発生源自身も含む。アルティメットは数えない。BS26-035 グリーフィア・ダルク：「系統「詩姫」を持つ自分と相手のスピリット1体につき」）
    | { ownFamily: string | string[]; otherThanTarget?: true } // 自分フィールドの指定系統を持つスピリット数（発生源自身も含む）。otherThanTarget＝対象自身（target:"self" のオーラでは発生源）を数えない（26RBS03-003「このスピリット以外の」）。配列＝いずれかの系統でOR（EffectCounterの同名軸と同じ）
    | { ownTeam: string } // 自分フィールドの指定チーム（CardData.team）所属スピリット数（発生源自身も含む。AuraCondition.ownTeamAtLeastと同じ数え方。26系ライカ・ロンシア「【ブルービート】を持つ自分のスピリット1体につき」）
    | "ownDistinctTeamSpirits" // チーム名が異なる自分のスピリット数（チーム無しは除外・2チーム持ちは二部マッチングで最大化。ownDistinctTeamSpiritCount。BSC23-039-2・Q11846）
    | "ownExTrashReductionSpirits" // 自分フィールドの《継召》持ち（カードの effects に exTrashReduction がある）スピリット数（発生源自身も含む。26RBS02-003）
    | "ownSymbolColors" // 自分のフィールドのシンボルから作れる異なる色の最大数（1シンボル1色・究極シンボル除外。ownSymbolColorCount。BS34-033-2）
    | { ownNameIncludes: string } // 自分フィールドでカード名にこの文字列を含むスピリット数（発生源自身も含む。アルカナプリンス・オベロ）
    | { ownCost: number } // 自分フィールドの指定コストのスピリット数（発生源自身も含む。instHasCostで判定＝付与コストも考慮。BS06細剣の猫騎士ケット・シー）
    | "ownHand" // 自分の手札枚数（BS10-049妖精神官アンドロメダ：「自分の手札1枚につき、このスピリットをBP+1000する」）
    | "opponentHand" // 相手の手札枚数
    | "ownHandPlusTegamoto" // 自分の手札と手元のカードの合計枚数（EffectCounter と共用。F49-17・BS49-041/047）
    | "opponentHandPlusTegamoto" // 相手の手札と手元のカードの合計枚数（同上）
    | "opponentTegamoto" // 相手の手元にあるカードの枚数（EffectCounter と共用。F49-17・BS49-075）
    | { minus: [AuraCounter, AuraCounter] } // 2つのカウンタの差（a - b。負になりうる。EffectCounter と同形。F49-17）
    | { div: [AuraCounter, number] } // カウンタの値を整数で割った切り捨て（EffectCounter と同形。F54B-12・BS54-041）
    | "ownTegamotoFaceDown" // 自分の手元にある裏向きのカードの枚数（BS48-026）
    | "opponentSpirits" // 相手フィールドのスピリット数（BS14-080神代の森Lv1：「相手のスピリット1体につき」）
    | { ownColor: Color } // 自分フィールドの指定色スピリット数（発生源自身も含む。AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定。BS14-041バスター・フェンリルキャノン：「自分の白のスピリット1体につき」）
    | { ownColorPairs: [Color, Color] } // 自分の指定2色のスピリットを重複なく1体ずつ組にした最大組数（多色1体は片方にのみ使用：Q8647。F55A-20・BS55-037）
    | "opponentFieldColors" // AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定（shared/rules.opponentFieldColorCount。BS15共通器）
    | "opponentFieldSpiritColors" // opponentFieldColorsのスピリット限定版（BS15共通器）
    | "exhaustedEnemies" // AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定（相手フィールドの疲労状態スピリット数）
    | "targetSymbols" // AuraCounter版＝継続オーラ用。timedRuleBp の対象（第4引数targetInst）が持つシンボル数
    | "ownRestedNexuses" // AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定（自分の疲労状態のネクサス数）
    | "targetSameFamilyOwn" // AuraCounter版＝継続オーラ用。対象（targetInst）と系統を1つ以上共有する自分のスピリット数（対象自身も数える）
    | "readyEnemies" // AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定（相手フィールドの回復状態スピリット数）
    | "ownTrashCores" // AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定（自分のトラッシュのコア数。P18-06）
    | "opponentTrashCores" // AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定（相手のトラッシュのコア数。selfBuff由来はowner基準で対象に依らない）
    | "opponentReserveTrashCores" // 相手のリザーブとトラッシュのコア数の合計（BS24-X04「相手のリザーブ/トラッシュのコア1個につき」）
    | "ownBraveSpirits" // AuraCounter版＝継続オーラ用。EffectCounterの同名軸と同じ判定（自分フィールドのスピリット状態のブレイヴ数）
    | { bpOfInstance: string } // 束縛した個体（instanceId）の今の実効 BP。場を離れたら 0。EffectCounter の { lastTargetBp } を timedEffect が置くときに束縛した形
    | "selfCores" // AuraCounter版＝継続オーラ用。**対象自身**（targetInst）の上に置かれているコア数（timedEffect の target:"self"／aura の target:"self" でのみ使う＝targetInstは常に発生源自身）
    | "targetCores" // **対象自身**（targetInst。オーラの対象ごと）の上に置かれているコア数。selfCores と違い target:"ownAll" でも対象ごとに数える（BS20-025「バトルしている自分のスピリットのコア1個につき」）
    | "battlingOpponentSymbols" // AuraCounter版＝継続オーラ用。**対象自身**（targetInst）が参加しているバトルの相手側のシンボル数
    | "battlingOpponentCombinedSymbols" // battlingOpponentSymbolsの合体スピリット限定版
    | { anyNameIncludes: string } // 両陣営のフィールドでカード名にこの文字列を含むスピリット数（EffectCounterの同名軸と同じ判定）
    | { ownSpiritsMatching: TargetFilter; otherThanTarget?: true } // 絞り込みに合う自分のスピリット数（発生源自身も数える。26RBS02-042「ブロック時効果を持つ自分のスピリット1体につき」）。otherThanTarget＝対象自身（target:"self" のオーラでは発生源）を数えない（ownFamily と同じ。BS30-006-3「このスピリット以外の」）
    | { ownSpirits: TargetFilter } // EffectCounter の同名軸と同じ形（BS49-XX01-e2 の timedEffect BP など）
    | { opponentSpirits: TargetFilter } // 絞り込みに合う相手の個体数（filter.kinds でアルティメットも数えられる。EffectCounter の同名軸と同じ形。BSC22-135-1）
    | { ownNexusColor: Color } // 自分フィールドの指定色ネクサス数（EffectCounterの同名軸と同じ判定）
    | { ownKeyword: Keyword | Keyword[] } // 自分フィールドで指定キーワードを持つスピリット数（EffectCounterの同名軸と同じ判定）
    | { ownFieldMagics: CardPick } // 自分フィールドに残っているマジック（field.magics）で pick に合う枚数（EffectCounter の同名軸と同じ判定。BSC23-048-2・F48-11 BS48-093）
    | { ownFieldName: string } // 自分のフィールドにある指定カード名（完全一致）の枚数（種別を問わず・fieldCountAsName 込み。EffectCounter と共有判定 countOwnFieldByName。F0911-12・CB09-042/043）
    | { ownTegamotoCards: CardPick } // 自分の手元で pick に合うカードの枚数（EffectCounterの同名軸と同じ判定。BS37-065）
    | { ownTrashCards: CardPick; per?: number } // 自分のトラッシュで pick に合うカードの枚数（per 指定時は N 枚につき1＝切り捨て。EffectCounter の同名軸と共有判定。BS51-022）
    | { ownDistinctNameSpirits: TargetFilter } // 絞り込みに合う自分のスピリットの異なるカード名数（EffectCounterの同名軸と同じ判定。CB08-049）
    | { ownBraves: { symbolCount?: number; family?: FamilyFilter; color?: Color; onlyColor?: Color; sagaOnly?: true; nameContains?: string } } // 自分のブレイヴすべて（スピリット状態＋合体中。EffectCounter の同名軸と共有判定 countOwnBraves。WSB-1）
    | "selfBraveCount" // 対象（合体中ブレイヴならホスト）に合体しているブレイヴの数（EffectCounter の同名軸と共有判定 countSelfBraves。F0911-16・CB09-068）
    | { selfBraveCount: { nameContains: string } } // 同上・カード名に nameContains を含むブレイヴの数（countSelfBraves。F0911-16）
    | { enemyCost: { max?: number; min?: number } }
    | { grandwalkerCores: GrandwalkerPick } // 条件に合う創界神ネクサス上のコアの合計数（EffectCounter の同名軸と同じ判定 grandwalkerCoreTotal。BS46-010）
    | { grandwalkers: GrandwalkerPick } // 条件に合う創界神ネクサスの数（EffectCounter の同名軸と同じ判定 matchingGrandwalkers。B35-3・BSC35-013「お互いの創界神ネクサスの「アルテミス」1つにつき」）
    | { opponentNexuses: TargetFilter } // 絞り込みに合う相手のネクサス（通常・創界神・創界石含む）の数（EffectCounter の同名軸と同じ判定 countOpponentNexuses。BS55-065）
