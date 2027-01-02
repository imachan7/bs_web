// カード効果の定義（いつ・どんな条件で・何をするか）。type.ts の肥大化を避けるため 2026-09-12 に切り出した（type.tsがre-export）。

import type {
    AuraCondition, AuraCounter, BraveHostKind, CardPick, Color, EffectAction, EffectPay, FamilyFilter, GrandwalkerPick, Keyword, Phase, ResolvedTargetFilter, SymbolMark, TargetFilter, WhileCombined
} from "../type"
import type { EffectDefTrigger } from "./effectDefTrigger"
import type { EffectDefContinuous } from "./effectDefContinuous"
import type { EffectDefMagic } from "./effectDefMagic"
import type { EffectDefSymbol } from "./effectDefSymbol"
import type { EffectDefCost } from "./effectDefCost"
import type { SoulCoreZoneCond } from "./soulCoreCond"
import type { KourinOnto, KourinOntoGrant, KourinSoulPrinted, KourinTargetCostAs } from "./kourin"
export type { EffectDefCost } from "./effectDefCost"
export type { EffectDefContinuous } from "./effectDefContinuous"
export type { EffectDefMagic } from "./effectDefMagic"
export type { EffectDefSymbol } from "./effectDefSymbol"
export type { EffectDefTrigger } from "./effectDefTrigger"

export type ActivatedCondition =
    | "selfInBattle"
    | "selfAttacking"
    | "selfBlocking"
    | { ownAllHaveTeam: string }
    | { ownAllHaveFamily: string }
    | { ownAllBattlersHaveFamily: string } // F50-17（BS50-063）：自分のスピリット/アルティメットすべてが指定系統を持つ（ネクサスは数えない）
    | { ownTeamAtLeast: { team: string; count: number; restedOnly?: true } }
    | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number; color?: Color } } // 指定系統の自分のスピリットがcount体以上（BSC28-CP02-2。枝の cond と同じ数え方）。color を付けるとその色のものだけを数える（SD53-014「系統：「CB」を持つ青のスピリット」）
    | { selfHasSoulCore: true }
    | { soulCoreIn: SoulCoreZoneCond }
    | { ownKeishoExcludedTeamAtLeast: { team: string; count: number } }
    | { selfRested: true }
    | { selfRefreshableByEffect: true } // 疲労状態で、効果で回復できるときだけ（BS43-033【煌飛翔】Q6926。判定は shared/rules/cantRefresh.ts の refreshByEffectDenial）
    | { summonedBy: string }
    | { braveBothSlots: TargetFilter }
    | { ownLifeAtMost: number }
    | { ownAttackerMatches: ResolvedTargetFilter } // アタックしている自分のスピリット/アルティメット（【転神】含む）が絞り込みに合うとき（WSB-14・BS49-XX02）
    | { ownNameCountAtMost: { name: string; count: number } } // F1012-9（CB10-024）：自分のフィールドの指定カード名（完全一致・名前扱い込み）が count 体以下のとき
    | { ownGrandwalkersAtMost: number } // 自分の創界神ネクサスが count つ以下のとき（このネクサス自身も数える。BS51-XX03【神技：3】「自分の創界神ネクサスが2つ以下のとき」）
    | { count: AuraCounter; atLeast: number } // 判定は checkAuraCondition の count 形と共用
    | { anyOf: ActivatedCondition[] } // C16B（CB16-064）：どれか1つを満たせばよい（「カード名：「A」/「B」があるとき」）
    | { ownFieldNameIncludes: string[] } // B35-10（BSC35-A009・A011）：自分のフィールドに、カード名に指定語のそれぞれを含む自分のスピリットがそろっているとき（部分一致・スピリット限定。判定は既存の ownFieldNameIncludes と共通）

// flashSummonFromHand の条件（共有の flashSummonFromHandConditionMet が Board で評価する）。
// count と atLeast は組で必須にし、Board で数えられるカウンタだけを許す（F12・BSC28-X05-1）
export type FlashSummonCounter = { side: "own" | "opponent" | "any"; spirits: ResolvedTargetFilter } | { ownTrashCards: CardPick } // side＝どちらの場を数えるか（own＝自分の場だけ、opponent＝相手の場だけ・F51-33 BS51-074、any＝自分と相手の両方の場・BSC26-042）。ownTrashCards＝自分のトラッシュの pick に合うカードの枚数（既存の count/atLeast 形。BS50-013「トラッシュに系統：「地竜」を持つカードが3枚以上」）

export type FlashSummonCondition = {
    ownLifeLostThisTurn?: true
    ownTrashAllColor?: Color
    ownTrashHasFamily?: string
    ownAllHaveTeam?: string
    soulCoreIn?: SoulCoreZoneCond
    grandwalkers?: GrandwalkerPick // 条件に合う創界神ネクサスがあるとき（G45-6・BS45-031）
    opponentAttacker?: ResolvedTargetFilter // アタックしている相手のスピリット/アルティメットが絞り込みに合うとき（FC5-2・CB05-X01-e1）
    ownNexusHasFamily?: string // 自分のフィールドにこの系統を持つネクサスがあるとき（F5054-7・SD52-001-1）
    ownSixColorSpiritOrNexus?: true // 自分のフィールドに6色（1枚で6色）のスピリット/ネクサス（創界神ネクサスを含む）があるとき（F5558-13・SD57-X01-1）
    ownCount?: { atLeast: number; atMost?: number } | { atLeast?: undefined; atMost: number } // 自分のカウント数の範囲（F53A-7・BS53-033。空オブジェクトは不可）
    anyOf?: FlashSummonCondition[] // いずれか1つを満たすとき（C17A-2・CB17-013）
} & ({ count?: undefined; atLeast?: undefined } | { count: FlashSummonCounter; atLeast: number })

// whileCombined を持つ効果エントリには合体先の種類（hostKinds）を書ける（神話ブレイヴでは CardDataSource で必須）
type WithBraveHostKinds<T> = T extends { whileCombined?: WhileCombined } ? T & { hostKinds?: BraveHostKind[] } : T

type EffectDefBase =
    | EffectDefTrigger
    | EffectDefContinuous
    | EffectDefMagic
    | EffectDefSymbol
    | EffectDefCost
    | {
          id: string
          kind: "keyword"
          keyword: Keyword
          levels: number[] | null
          whileCombined?: WhileCombined // 合体中のみ発揮（一次資料はBRAVE.md §12.3）
          condition?: { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } | { count: AuraCounter; atLeast: number } // 発生源自身（合体中のブレイヴはホスト）に[ソウルコア]が置かれている間だけ持つ（BS31-079-3。entryActive の F1 の1か所と spiritHasKeyword の走査で読む）。soulCoreIn は【封印時】（#1553）。count は自分の神話ブレイヴがある間等（WSB-1）
          hostKinds?: BraveHostKind[] // ブレイヴ側のエントリ用：合体先の種別がこれに含まれるときだけホストが持つ（BS29-065【強襲】。合体条件を無視してスピリットに合体しても「このアルティメット」書きのキーワードは持たない＝Q20486）
          outsideFieldOnly?: true // 手札・デッキ・トラッシュなど場の外でだけ持つ（BS23-X01「このカードは【強化】を持つものとして扱う」。場では持たない＝Q4582・Q4583）
          // ⚠️ このキーはゲートを実装したkindにしか宣言できない（他kindに書くとvalidate:cardsが落ちる）
          colors?: Color[] // 装甲用: この色の相手効果を受けない
          sourceMaxCost?: number // PS装甲・VPS装甲・弾幕用: このコスト（VPS装甲は本来のコスト）以下の相手効果を受けない（Q1213〜Q1218・Q1232〜Q1234・Q1404〜Q1408）
          sourceLevels?: number[] // TP装甲用: このLvの相手スピリットの効果を受けない（Q1362〜Q1364）
          color?: Color | "all" // Uハンド用: 手札から発動できるバーストカードの色（"all"＝全色。colors は装甲用の欄なので流用しない）
          colorsFrom?: "opponentFieldSymbols" | "selfColors" // 装甲/重装甲用: 固定値の代わりに相手フィールド色または自分の色（instColors込み）を毎回算出（【装甲：∞】【重装甲：可変】）
          count?: number // 暴風用: 指定数（【暴風：2】＝2体）
          minCost?: number // 転召用: 対象スピリットのコスト下限
          familyFilter?: FamilyFilter // 転召用: 対象スピリットの系統（配列＝OR）。minCostとは排他
          dest?: "trash" | "void" // 転召用: コアの行き先（trash=持ち主のトラッシュ、void=消滅）
          triggerCosts?: number[] // 不死用: 引き金になる自分のスピリットのコスト（省略時は「キーワードを持つ」宣言だけ）
          kyoka?: "bpDestroy" | "coreRemove" | "exhaust" | "refresh" | "bpMinus" | "deckMill" // 強化用: 数値を足す効果の種類（BS19_PLAN §2.1）
          exceptUltimate?: true // 強化用: 「アルティメット以外の自分の…」。アルティメットの効果には乗らない（SD26-006。【強化】が発生源の種別を見る唯一の欄）
          triggerFamilies?: FamilyFilter // 不死用: 引き金になる自分のスピリットの系統。triggerCostsとはどちらか一致で可
          shoraiEachLevels?: number[] // 招雷用: このLvの間、shoraiCosts の各コスト1体ずつを召喚できる
          shoraiCosts?: number[] // 招雷用: 無償召喚するスピリットカードのコスト（【招雷：コスト3/4】＝[3,4]）
          action?: EffectAction // 神速用: 【神速】で召喚したときに続けて行う処理（『召喚時』効果ではない。BS32-021）
      }
    | {
          id: string
          kind: "cardSelfImmunity" // 手札・手元・トラッシュ・オープン中・煌臨元・フィールドマジックにあるこのカード自身が効果を受けない／破棄されない（S7・F50-14。判定は shared/rules/cardSelfImmunity.ts）
          zones: ("hand" | "tegamoto" | "trash" | "revealed" | "kourinOrigin" | "fieldMagic")[] // 必須（空配列不可）
          from: "any" | "opponent" // 必須。"any"＝一切の効果、"opponent"＝相手の効果
          protectMagicUse?: true // マジックとして使用したこのカードの効果も相手の無効化（magicNegate）を受けない（BS45-051・Q7371）
      }
    | {
          id: string
          kind: "selfCantReturnOrSwap" // F46-16（BS46-050）：お互いの効果でフィールド/トラッシュ/手元から、手札/デッキに戻らない（"swap" を含めるときは入れ替わらない。無効化不可 Q27196・Q27198、煌臨元なら破棄 Q7482・Q7851）
          zones: ("field" | "trash" | "tegamoto")[] // 必須（空配列不可）
          to: ("hand" | "deck" | "swap")[] // 必須（空配列不可）
      }
    | {
          id: string
          kind: "burstSetDiscardImmunity" // セットしているこのカードは相手によって破棄されない（BS39-RV006《封印中》。Q6321：表にして効果を発揮し、裏向きのセットに戻す）。判定は shared/rules/level.ts の isBurstSetDiscardImmune（drawDiscard の discardBurstOf が呼ぶ）。自分の効果・コストでの破棄は止めない
          condition?: { soulCoreIn: SoulCoreZoneCond } // 《封印中》＝自分のライフに[ソウルコア]がある間だけ
      }
    | {
          id: string
          kind: "burstSetImmunity" // セットしているこのカードが効果を受けない（BS43-071 Q7010〜Q7016・BS44-012 Q7167〜Q7172・BS46-10thX01。S2・G46-17）。判定は shared/rules/level.ts の isBurstSetImmune
          from: "any" | "opponent" // 必須。"any"＝一切の効果（BS43-071）、"opponent"＝相手の効果（BS44-012 等）
          condition?: CardPick // 省略時は無条件。指定時は自分のトラッシュに条件に合うカードがある間だけ有効（Q7171：参照のみのため trashFrozen 中も有効）
          grandwalkers?: GrandwalkerPick // 指定時は条件に合う創界神ネクサスがある間だけ有効（G46-17・BS46-10thX01）
          ownDeckAtLeast?: number // 指定時は自分のデッキが指定枚数以上の間だけ有効（CB08-011）
          auraCondition?: AuraCondition // F3435-5（BSC34-015・BSC35-XA04）：指定時は AuraCondition を満たす間だけ有効（判定は checkAuraCondition を共用）
          ownSpiritNameIncludes?: string[] // F1012-12（CB10-030）：自分のフィールドにカード名に指定語のいずれかを含むスピリットがいる間だけ有効（判定は cardNameContains）
      }
    | {
          id: string
          kind: "burstReturnToHandOnSelfDiscard" // セットしているこのカードは、自分で破棄するとき、オープンして手札に戻せる（BS44-RV008 Q25570・BS47-RV001 Q25613・BS47-RV006 Q25622。新しいバーストをセットするための破棄を含む）。判定は shared/rules/level.ts の hasBurstReturnToHandOnSelfDiscard、確認は keywords/burst.ts の tryBurstReturnOnSelfDiscard。相手の効果で破棄されたときは戻せない
      }
    | {
          id: string
          kind: "triggerCounterSummon" // スピリット／ブレイヴの【トリガーカウンター】。手札から通常のコストで召喚（ブレイヴは直接合体も可）し、そのあと action（■）を発揮する。召喚時効果はその後（logic/uTriggerCounter.ts）
          keyword?: Keyword
          guardIfHitCard?: CardPick // magic の同名欄と同じ。■の解決でヒットした札が合えばそのUトリガー全体をガードする
          action: EffectAction
      }
    | ({
          id: string
          kind: "magic"
          keyword?: Keyword // 【連鎖】のように効果の見出しに付くキーワードのラベル（triggered と同型。マジックは場の個体でないため参照側は無いが、効果の分類のために付ける）
          guardIfHitCard?: CardPick // timing:"triggerCounter" 限定。ヒットした札（ダブルヒットなら使う側が選んだ1枚）が合えば、そのUトリガー全体をガードする。{} は無条件
          action: EffectAction
          afterBlockForbidden?: true // trueならブロック宣言後のフラッシュタイミングでは使用不可
          useWindow?: "beforeBlock" // 相手のアタックのブロック宣言前のフラッシュタイミングでだけ使用できる（メイン・ブロック後・自分のアタックでは不可）
          mainForbidden?: boolean // trueならこのエントリがtimingとして採用されるメインステップでの使用そのものを拒否
          ownTurnForbidden?: true // trueなら発生源の持ち主のターン中は使用不可
          usableAtOpponentMainEnd?: true // timing:"flash"限定：相手がメインステップ終了を宣言した瞬間にも使用できる
          usableAtOpponentAttackStart?: true // timing:"flash"限定：相手のアタックステップ開始時にも手札から使用できる（BS35-094-2）
          oncePerTurnByName?: true // 「自身は同じカード名のこの効果をターンに1回しか使えない」：プレイヤーごとに、そのカード名のその効果（timing）をターンに1回。2回目は使用できない（2026-10-08 ユーザー確定）
          oncePerTurn?: true // 使用者ごと・カード名ごとにそのターン1回だけ発揮。2枚目は使用はできるが効果は発揮されない
          condition?: MagicCondition // 「〜とき、〜する」：使うことはでき、解決の時点で満たさなければこのエントリは発揮しない
          useCondition?: MagicCondition // 「この効果は〜ないと使えない」：使う前に見て、満たさなければ使用できない（解決の時点でも見る。2026-09-26 ユーザー確認）
          requiresSoulCorePayment?: true // 「コストの支払いに[ソウルコア]を使用していたら〜」：ソウルコアを使わない支払いでは何も起きないので、その支払い方では使用できない（BS31-101-2。判定は shared/cost.ts の soulCorePaymentError 1か所。#1138）
          colorless?: true | { condition: AuraCondition } // このマジックカードの色を無いものとして扱う（BS41-086・Q25536／条件付きは CB07-059・FCB07-14。shared/cost.ts の magicEffectiveColors の1か所だけで読む。軽減やコストの計算には効かない）
          allowFromTrash?: { ownFieldHas: ResolvedTargetFilter } // トラッシュにあるこのマジックは、自分のフィールドに条件に合うスピリット等がいる間、フラッシュタイミングで使用できる（Q26305）
      } & (
          | {
                timing: "zeroCounter" // 相手の無償召喚窓（logic/zeroCounter.ts）でだけ使う。対象種別は F54C-13（BS54-X09・Q25726）で必須化
                zeroCounterCardTypes: ("spirit" | "brave")[] | ("spirit" | "ultimate" | "brave")[]
            }
          | {
                timing: "main" | "flash" | "triggerCounter" | "paidZeroCounter" // triggerCounter は手札から通常の使用はできず、相手のUトリガーのヒットの窓（logic/uTriggerCounter.ts）でだけ使う。paidZeroCounter は相手の召喚窓（logic/zeroCounter.ts）でだけ使う
                zeroCounterCardTypes?: never
            }
      ))
    | {
          id: string
          kind: "handActivated" // 手札にあるこのカードを使う効果
          keyword?: Keyword // 効果の見出しに付くキーワードのラベル（【チェンジ】等。spiritHasLabeledKeyword が参照）
          timing: "flash" | "main" | "onOpponentMagicUse" // main＝自分のメインステップ・バトル外／onOpponentMagicUse＝相手がマジックを使用した効果発揮前の割り込み（BS37-X03）
          phase?: Phase // 指定時、このステップ中のみ使用できる
          turn?: "own" | "opponent" | "both" // 指定時、そのターン中のみ使用できる（省略時は制限なし）
          cost: { discardSelf: true } | { discardSelfFromTegamoto: true } | { pay: number; reduction: SymbolMark[] } | { present: true } // discardSelfFromTegamoto＝手元にあるこのカードを破棄して使う（F5253-30・BS53-041）／pay＝【アクセル：コストN(軽減)】のNと軽減（神シンボル "god" も含む）／present＝手札のこのカードを提示して手札に残したまま解決（【アーマー進化】・【ジョグレス進化】）
          alsoFromTrash?: true // トラッシュからでも使用できる（BS42-XX01-1）
          asSpiritEffect?: true // resolveActionにsrcColors=このカードの色／srcType="spirit"を渡す印
          colorless?: true // この効果（【チェンジ】等）を解決している間だけこのカードの色を無色として扱う（FCB06-4・CB06-011 Q13292・Q13294）
          oncePerTurnByName?: true // 「この効果はターンに1回しか使えない」（カード名単位。CB07-014・FCB07-2。magicEffectsUsedByName を共用）
          action: EffectAction
      }
    | {
          id: string
          kind: "flashSummonFromHand" // 手札/手元のこのカードをフラッシュで召喚できる（shared の activeFlashSummonFromHand）。【神速】としては扱わない（Q6291・Q16829）
          flashEffect: boolean // 効果文の見出しに「フラッシュ」がある＝フラッシュ効果（true。「フラッシュ効果を使えない」で止まる）。見出しが無く「フラッシュタイミングで」とだけあるものは false で止まらない（BS53-X04 Q8430）。validate:text の flash-summon-effect-heading が見出しと突き合わせる
          from?: "hand" | "tegamoto" | "handOrTegamoto" | "handOrTegamotoFaceDown" | "handOrTrash" // 省略時は手札（"hand"）。手元専用（BS37-026・BS37-028 等）は "tegamoto"。"handOrTegamoto" は手札と表向きの手元から召喚できる（CB16-X04）。"handOrTegamotoFaceDown" は手札と裏向きの手元から召喚できる（BS49-X02・Q7853）。"handOrTrash" は手札とトラッシュから通常コストで召喚できる（F1012-28・CB12-009）
          keyword?: Exclude<Keyword, "topGun"> // ラベル（【雷神速】"raishinsoku"・【神速封印】"fuuin" 等）
          levels: null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 省略時はフラッシュタイミング全般（【神速封印】Q16827）
          condition?: FlashSummonCondition // 書いたものをすべて満たすときだけ召喚できる。ownTrashAllColor＝自分のトラッシュのカードすべてがその色（0枚は成立。ownTrashOnlyColor と同じ空虚な真）／ownAllHaveTeam＝自分のスピリット/ネクサスすべてがそのチーム
          costAs?: number // フラッシュ召喚時の総コスト置換（①総コスト決定の値。軽減は効く。【雷神速】Q6287）
          fixedCost?: number // フラッシュ召喚時の固定コスト支払い（軽減は効かない。余分コスト summonSurcharge は別に加算。BS45-058）
          ownCost?: { total: number; reduction: Color[] } // 効果に書かれた総コストと軽減で支払う（costAs・fixedCost とは併用しない）。手札のカードのコスト・軽減を変える効果は受けない（【武力介入】Q1236）
          fullReduction?: true // C15A-8（CB15-025）：この効果で召喚するとき軽減シンボルすべてを満たす
          skipOracle?: true // この効果で召喚したとき《神託》は発揮されない（BS45-058）
          requireOtherHandAtLeast?: number // 「ことで」：召喚するこのカード自身以外の自分の手札がこの枚数以上ないと召喚できない（BS49-X02・Q7853）
          trashExcludeCostMod?: { pick: CardPick; max: number; amountPerCard: number } // この効果で召喚するとき、自分のトラッシュの pick に合うカードを max 枚までゲームから除外することで、1枚につきコストを amountPerCard だけ変更する（負の値で軽減。軽減シンボルはその後に適用：F54C-10・BS54-X06・Q8556）
          payment: "normal" // 支払い元制限なし（フィールドからも払える。【雷神速】Q6287）
          noOwnNonBraveSpirits?: never
          then?: EffectAction
          oncePerTurn?: true
          onceScope?: "name" // 「自身は同じカード名のこの効果をターンに1回しか使えない」。この許可で召喚した時に枠を消費する（GameEngine.summon）
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: true // 【トップガン】（CB16・Q1409〜Q1415）。ステップの指定がないフラッシュ効果（メインステップでも使用可・Q1415）
          keyword: "topGun"
          levels: null
          ownCost: { total: number; reduction: Color[] } // 効果に書かれた総コストと軽減で支払う。手札のコスト・軽減変更を受けない（Q1410）
          payment: "normal" // 通常のコストの支払いと同じようにフィールド/リザーブから支払う（Q1409）
          noOwnNonBraveSpirits: true // 「ブレイヴ以外の自分のスピリットがいないとき」（必須・他の枝では書けない。Q1409・Q1414）
          // 他の枝の欄はこの枝に書けない
          from?: never
          phaseTurn?: never
          condition?: never
          costAs?: never
          fixedCost?: never
          skipOracle?: never
          requireOtherHandAtLeast?: never
          trashExcludeCostMod?: never
          orGrandwalkerCost?: never
          grandwalkerPay?: never
          alsoInMainReserveOnly?: never
          discardHandCost?: never
          returnOwnSpiritFilter?: never
          then?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          from?: "hand" | "tegamoto"
          keyword?: Exclude<Keyword, "topGun">
          levels: null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: FlashSummonCondition
          fixedCost: number // 通常の固定コスト支払い（軽減不可。余分コスト summonSurcharge は別に加算）
          orGrandwalkerCost: { pick: GrandwalkerPick; count: number; to: "void" } // W49-5（BS49-025）：かわりに条件に合う創界神ネクサスからコア count 個をボイドに置いて召喚コストを支払う選択（維持コアは通常どおり）
          payment: "normal"
          noOwnNonBraveSpirits?: never
          then?: EffectAction
          oncePerTurn?: true
          onceScope?: "name"
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          from?: "hand" | "tegamoto"
          keyword?: Exclude<Keyword, "topGun">
          levels: null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: FlashSummonCondition
          costAs?: number
          payment: "reserveOnly" // 召喚コストと上に置くコアをリザーブからのみ支払う（BS37-026・BS37-028 等）
          alsoInMainReserveOnly?: undefined
          noOwnNonBraveSpirits?: never
          then?: EffectAction
          oncePerTurn?: true
          onceScope?: "name"
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          from?: "hand" | "tegamoto"
          keyword?: Exclude<Keyword, "topGun">
          levels: null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: FlashSummonCondition
          costAs?: number
          payment: "reserveOnly" // リザーブのみ支払い＋自分のメインステップでもリザーブのみ支払いなら then を発揮（【神速封印】Q16828）
          alsoInMainReserveOnly: true
          noOwnNonBraveSpirits?: never
          then: EffectAction
          oncePerTurn?: true
          onceScope?: "name"
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          from?: "hand" | "tegamoto" | "handOrTrash" // "handOrTrash" は手札とトラッシュの両方からフラッシュ召喚できる（F-SD4。SD41-002）
          keyword?: Exclude<Keyword, "topGun">
          levels: null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          condition?: FlashSummonCondition
          payment: "free" // コストを支払わずに召喚する（余分コスト summonSurcharge は払う・上に置くコアは通常どおり。BS35-033・確定規則133行）
          discardHandCost?: number // 自分の手札をこの枚数破棄することを召喚コストとする（手札から使うときは自身以外の枚数。F-SD4。SD41-002）
          noOwnNonBraveSpirits?: never
          then?: EffectAction
          oncePerTurn?: true
          onceScope?: "name"
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          keyword: "onsoku" // 【音速】（BS51-031・037・038。#2525）。【神速】としては扱わない
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          payment: "reserveOrGrandwalker" // 召喚コストはリザーブか、pick に合う創界神ネクサスのコアをボイドに置いて支払う（混ぜ払い可 Q1027）。フィールドのコアは召喚コストに使えず、置くコアと余分コストにだけ使える（Q1026・Q1028）
          grandwalkerPay: { pick: GrandwalkerPick }
          // 他の枝の欄はこの枝に書けない（#2525 の確定形）
          from?: never
          condition?: never
          costAs?: never
          fixedCost?: never
          ownCost?: never
          noOwnNonBraveSpirits?: never
          skipOracle?: never
          requireOtherHandAtLeast?: never
          trashExcludeCostMod?: never
          orGrandwalkerCost?: never
          alsoInMainReserveOnly?: never
          discardHandCost?: never
          returnOwnSpiritFilter?: never
          exhaustOwnNexusFilter?: never
          then?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          keyword: "zettaiOnsoku" // 【絶対音速】（BS52-X03・Q8263）。【音速】としては扱わない
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          payment: "normalWithSoulCore" // 通常の召喚コストの支払いに[ソウルコア]を含めることが必須（リザーブか自分のフィールドから。トラッシュからは出せない）
          // 他の枝の欄はこの枝に書けない（F5253-22・F5253-28）
          from?: never
          condition?: never
          costAs?: never
          fixedCost?: never
          ownCost?: never
          noOwnNonBraveSpirits?: never
          skipOracle?: never
          requireOtherHandAtLeast?: never
          trashExcludeCostMod?: never
          orGrandwalkerCost?: never
          grandwalkerPay?: never
          alsoInMainReserveOnly?: never
          discardHandCost?: never
          returnOwnSpiritFilter?: never
          exhaustOwnNexusFilter?: never
          then?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          payment: "returnOwnSpiritToHand" // F54C-2（BS54-057・Q8536・Q8537）：条件に合う自分のスピリット1体を手札に戻す待機状態にして、通常の召喚コストを支払って召喚する（待機中のシンボルは軽減に使えず、コアを全部使って消滅しても手札に戻る）
          returnOwnSpiritFilter: ResolvedTargetFilter
          // 他の枝の欄はこの枝に書けない
          from?: never
          keyword?: never
          condition?: never
          costAs?: never
          fixedCost?: never
          ownCost?: never
          noOwnNonBraveSpirits?: never
          skipOracle?: never
          requireOtherHandAtLeast?: never
          trashExcludeCostMod?: never
          orGrandwalkerCost?: never
          grandwalkerPay?: never
          alsoInMainReserveOnly?: never
          discardHandCost?: never
          exhaustOwnNexusFilter?: never
          then?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "flashSummonFromHand"
          flashEffect: boolean
          levels: null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          payment: "freeExhaustOwnNexus" // C13A-8（CB13-031(A)）：条件に合う回復状態の自分のネクサス1つを疲労させることで、コストを支払わずに召喚する
          exhaustOwnNexusFilter: { color: Color; family: string }
          then: EffectAction
          // 他の枝の欄はこの枝に書けない
          from?: never
          keyword?: never
          condition?: never
          costAs?: never
          fixedCost?: never
          ownCost?: never
          skipOracle?: never
          requireOtherHandAtLeast?: never
          trashExcludeCostMod?: never
          orGrandwalkerCost?: never
          grandwalkerPay?: never
          alsoInMainReserveOnly?: never
          discardHandCost?: never
          returnOwnSpiritFilter?: never
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          id: string
          kind: "jugekiCoreToVoid" // 発生源が場にありレベル有効の間、持ち主のスピリットの【呪撃】で破壊される相手スピリット上のコアをcount個ボイドへ
          levels: number[] | null
          count: number
      }
    | {
          id: string
          kind: "battleSwapSummon" // 手札のスピリットを、フラッシュ中のバトルで「バトル中の自分のsubstituteName一致スピリット1体を手札に戻す」ことを追加コストに疲労状態で召喚し、バトルを引き継ぐ
          // 召喚コストは通常どおり支払う
          levels: number[] | null // 手札のカードが対象なので実質レベル不問だが、効果文の見出しに合わせて持つ
          substituteName: string // 手札に戻す対象のカード名。完全一致（部分一致にすると自分自身も対象になりうる）
      }
    | {
          id: string
          kind: "handSwapWithField" // 手札のこのカードを、自分の場の条件に合うスピリット1体と非召喚で同じ状態のまま入れ替える（元のスピリットは手札に戻る。BS35-XX02／C16A-15【換装】フラッシュ型）
          keyword?: Keyword // ラベル（【換装】"kansou" 等。C16A-15）
          levels: null
          timing: "flash"
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          targetFilter: ResolvedTargetFilter
          turnLimit?: { scope: "playerByKeyword"; keyword: Keyword } | "none" // プレイヤーごとのターン回数制限（Q1220。C16A-15）
          cost?: { voidOneToTarget: true } // 「ボイドからコア1個を対象のスピリットに置くことで」（C16A-15・CB16-032・034）
      }
    | {
          id: string
          kind: "handSwapOnEvent" // 手札にあるこのカードは、条件に合う自分のスピリットが指定イベントを起こしたとき、そのスピリットと非召喚で入れ替えられる（F5054-4・【換装】Q1219〜Q1231）
          keyword?: Keyword // ラベル（【換装】"kansou" 等）
          levels: null
          event: "ownSpiritAttackOrBlock" // 自分のスピリットのアタック宣言またはブロック宣言
          subjectFilter: ResolvedTargetFilter // 入れ替える対象（宣言した自分のスピリット）の条件
          posture: "keep" | "refreshed" // 入れ替え後の状態（省略不可）
          turnLimit: { scope: "playerByKeyword"; keyword: Keyword } | "none" // プレイヤーごとのターン回数制限（省略不可。Q1220）
      }
    | {
          id: string
          kind: "swapWithHand" // 場のこのスピリットを、自分の手札の pick に合うカード1枚と非召喚で入れ替える（元のスピリットは手札に戻る。F31-1・BSC31-002等／F5054-21【NT-D】）。判定は shared/rules/handSwap.ts の swapWithHandCheck 1か所（画面・サーバー・AI共通）、入れ替え本体は logic/handSwap.ts の swapCardWithFieldSpirit 共用
          keyword?: Keyword // 【NT-D】等のキーワードラベル（表示・後の誘発参照用）
          levels: number[]
          phaseTurn: { phase: "attack"; turn: "own" | "both" } | { phase: "any"; turn: "own" | "both" } // "any"＝フラッシュであれば自分のメインステップでも使える（【NT-D】Q1248）
          refreshed?: true // true＝回復状態で入れ替える（【NT-D】Q1246・Q1259）。省略時は同じ状態のまま
          condition?: { anyFieldSpiritMinSymbols: number } // 自分か相手、またはその両方のフィールドにシンボルがこの数以上のスピリットがいる（アルティメットは数えない。Q1246）
          pick: CardPick
          beforeSwap?: EffectAction // 入れ替える前に解決する効果（【NT-D】「このとき、〜」Q1246・Q17213・Q17215）。破壊等が不発でも入れ替えは行う
          then?: EffectAction // 入れ替えが成立した直後に解決する追加効果（005のバウンス・007の破壊）。省略＝追加効果なし
      }
    | ({
          id: string
          kind: "kourin" // 《煌臨》／《神煌臨》／《超煌臨》：手札にあるこのカードを、条件に合う自分のスピリット／アルティメットに同じ状態で重ねる（KOURIN.md §4.5。kourinKind・soul・onto・filter・window は全部必須で、省略時の既定は無い）
          levels: null
          onto: KourinOnto // 重ねる先の種類。filter.kinds で重ねる先を決める書き方はしない
          filter: TargetFilter // 条件（色・系統・コスト等）
          window:
              | { phase: Phase | "any"; turn: "own" | "opponent" | "both"; timing: "flash" | "stepStart" }
              | { phase: "main"; turn: "own"; timing: "main" } // timing はフラッシュ／ステップ開始時（BS43-010）／メイン（P17-06）。phase:"any"＝ステップを問わない（『自分のターン』BS43-X01）。省略しない（#2007 u08）
          from: ("hand" | "tegamoto" | "trash")[] // どの領域から《煌臨》できるか（必須。通常 ["hand"]、手元可 ["hand", "tegamoto"]、トラッシュ可 ["hand", "trash"]）
          fromCondition?: Partial<Record<"hand" | "tegamoto" | "trash", { ownLifeAtMost: number }>> // F51-32（BS51-028）：置き場所ごとの《煌臨》条件（例：{ trash: { ownLifeAtMost: 3 } }）
          soulWhen?: {
              onto: ResolvedTargetFilter
              soul: "keep" | "treatAsPlaced"
              ignoreCondition?: true
              ownLifeAtMost?: number
              from?: "hand"
          } // 指定条件の重ね先に《煌臨》するとき[ソウルコア]を置かずに（keep：SD41-007-2）／置いたものとして（treatAsPlaced：F0911-29 CB11-X01・X02）重ねられる。ignoreCondition＝この重ね方だけ条件（色・コスト）を無視、ownLifeAtMost＝自分のライフN以下のときだけ、from＝指定領域からのときだけ
          extraOrigins?: {
              zones: ("field" | "trash" | "hand" | "tegamoto")[]
              slots: { nameContains: string }[]
          } // F0911-7（CB09-030）：《煌臨》するとき、指定領域から各枠1枚ずつ（重複なし・重ね先と自身を除く）を下に重ねなければ《煌臨》できない
          ignoreConditionOnto?: TargetFilter // F47-1（BS47-012）：対象がこの絞り込みに合うとき、条件（filter）を無視して《煌臨》できる（種類・[ソウルコア]・タイミング・制限は残る。KOURIN.md §4.3）
          requireSummonCondition?: true // 【召喚/煌臨条件】：カードの summonCondition を《煌臨》の条件にも使う。召喚条件を無視する効果は煌臨には効かない（CB04-XX01）
          altPayLifeToVoid?: { from: "hand"; noOwnBurst: boolean } // F1012-16（CB10-048）：手札にあるとき、[ソウルコア]をトラッシュに置くかわりに自分のライフのコア1個をボイドに置くことで《煌臨》できる（Q13911：[ソウルコア]がトラッシュに置ける状態でなければ不可。noOwnBurst＝この効果で自分のバーストは発動できない）
      } & (
          | {
                kourinKind:
                    | "normal"
                    | { type: "god"; coreTo: "ownSpirit" | "anySpirit" }
                    | { type: "kuroto"; coreTo: "ownSpirit" | "anySpirit"; nexusNameContains: string } // "normal"＝《煌臨》、{ type:"god", coreTo }＝《神煌臨》（BS46-X01 は anySpirit、BS46-X05 は ownSpirit）、{ type:"kuroto", coreTo, nexusNameContains }＝《檀黎斗神煌臨》（CB08-045・Q13576：《神煌臨》としては扱わない）
                soul: "trash" | "exclude" // [ソウルコア]の払い方（トラッシュに置く／ゲームから除外する）
            }
          | {
                kourinKind: "super" // 《超煌臨》（G51-24・BS51-10thX04）：toOwnSpirit とだけ組める
                soul: { toOwnSpirit: TargetFilter }
            }
      ))
    | {
          id: string
          kind: "kourinOntoGrant" // 重ねる先の許可・制限（KOURIN.md §4.2。types/kourin.ts の KourinOntoGrant）。判定は shared/rules/kourin.ts の1関数が読む
          levels: number[] | null
          grant: KourinOntoGrant
      }
    | {
          id: string
          kind: "kourinTargetCostAs" // 自分が《煌臨》するとき、このスピリットをコストNにできる（F4。KOURIN.md §4.3。判定は shared/rules/kourin.ts が読む）
          levels: number[] | null
          costAs: KourinTargetCostAs
      }
    | {
          id: string
          kind: "kourinSoulToLife" // 【煌封印】：このスピリットに《煌臨》でカードを重ねるとき、[ソウルコア]をトラッシュに置くかわりにライフに置ける（F5。BS40-CP01〜03。KOURIN.md §6）。置く直前に持ち主が置き先を選ぶ（logic/keywords/kourin.ts の stackKourin）。ライフに置いたら《封印》として扱う（Q992）
          keyword?: Keyword // 【煌封印】のラベル
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" } // 効果文のステップ（『自分のアタックステップ』）
      }
    | {
          id: string
          kind: "kourinSoulByHandDiscard" // このスピリットに《煌臨》でカードを重ねるとき、手札discardCount枚を破棄することで[ソウルコア]をトラッシュに置いたものとして扱える（BS43-002。トラッシュにあってもよい Q6876）。置く直前に持ち主が払い方を選ぶ（logic/keywords/kourin.ts の stackKourin）
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" } // 効果文のステップ（『自分のアタックステップ』）
          discardCount: number
      }
    | {
          id: string
          kind: "soutenCombine" // 【装填】：スピリット状態のこのブレイヴに《煌臨》したとき、煌臨元カードになったこのブレイヴを、重ねたスピリットに合体できる（任意・合体条件要。Q1111〜Q1118。KOURIN.md §7.3）。スピリット状態のこのブレイヴに重ねる許可は kourinOntoGrant（onto:"self"）で別に書く
          keyword?: Keyword // 【装填】のラベル
          levels: number[] | null
      }
    | {
          id: string
          kind: "gainTrashTriggers" // 自分のトラッシュの pick に合うカードが持つ『〜時』（trigger）効果すべてを、この個体が得る。得た効果はこの個体の効果（色・種別・Lv はこの個体）
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          pick: CardPick
          trigger: "onAttack"
      }
    | {
          id: string
          kind: "initSelfDeckSideCores" // 召喚するとき、ボイドからコア count 個をこの個体のデッキの横（CardInstance.deckSideCores）に置く。召喚の一部なので、効果の無効・Lv では止まらない
          levels: null
          count: number
      }
    | {
          id: string
          kind: "skipOracleOnEffectSummon" // このカードを効果で召喚するとき、《神託》は発揮されない（W49-1・BS49-007）
          levels: null
      }
    | {
          id: string
          kind: "kourinOriginFreeSummon" // 重ねた直後・『煌臨時』の前に、煌臨元カードになったこのカードを pay の方法で召喚できる（BS42-X01-2・BS45-030-3。Q6793・Q7341・KOURIN.md §7.3）。レベル・whileSelfAttacking・phaseTurn・stackedPick は重ねる直前の状態で判定する
          levels: number[]
          pay: EffectPay // 支払い方法（必須。無償も "free" と明示する。SHINKOURIN_PARTS §2）
          whileSelfAttacking?: true // アタックしている間に重ねられたときだけ発揮（BS42-X01-2）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 『自分のアタックステップ』等の限定（BS45-030-3）
          stackedPick?: CardPick // 重ねた《煌臨》カードの絞り込み（BS45-030-3：コスト8の緑のスピリット）
          stackedCountsAsKourin?: { duration: "turn" } // 召喚したとき、重ねた側のスピリットを duration の間【煌臨中】として扱う（G50-4・BS50-010-2。Q7906）
      }
    | {
          id: string
          kind: "kourinConditionReplace" // 自分が《煌臨》で cardPick に合うカードを重ねるとき、条件（filter）を condition に書き換えられる（F-W5。BS41-RV007-1 等。KOURIN.md §4.3）。「できる」なので、もとの条件か書き換えた条件のどちらかに合えば重ねられる。重ねる先の種類・[ソウルコア]・重ねるカードの制限はそのまま
          levels: number[] | null
          cardPick: CardPick // 重ねるカードへの絞り込み（例：系統「虚神」のスピリットカード）
          condition: TargetFilter // 書き換え後の《煌臨》条件
      }
    | {
          id: string
          kind: "awakenFromReserve" // 発生源が場にありレベル有効の間、持ち主のスピリットすべての【覚醒】は「自分のスピリット上」に加え自分のリザーブからもコアを置けるようになる
          levels: number[] | null
          target: "ownAll"
          superAwakenOnly?: true // 指定時は【超覚醒】を持つスピリットにだけ有効
      }
    | {
          id: string
          kind: "bunshinCoreFromVoid" // 発生源が場にありレベル有効の間、持ち主の【分身】で置くコアをリザーブのかわりにボイドから1個ずつにできる（BS24-089。Q22562・Q22569〜Q22571。置き換えるかは【分身】のたびに持ち主が選ぶ）
          levels: number[] | null
      }
    | {
          id: string
          kind: "activated"
          keyword?: Keyword // 【増幅】等のキーワード能力を持つことを示すラベル（triggered と同型。spiritHasLabeledKeyword が判定）
          oncePerGameByKeyword?: Keyword // 「この効果はゲーム中に1回しか使えない」のキーワード単位・プレイヤーごとの回数制限（【EXドライブ】Q18059・Q18060）
          oncePerGameByName?: true // 「この効果はゲーム中に1回しか使えない」（プレイヤー・カード名ごと。usedOncePerGameNames を使う。SD54-014・Q24275）
          oncePerBattle?: true // 〔バトル1回〕。同バトルで発動済みなら拒否（使用済み記録は activatedUsedTurn と別のバトル単位で持ち、clearBattle で消える）
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】：煌臨元カードが1枚以上ある間だけ起動できる（BS40-X01。entryActive が判定）
          // 起動の対象は合体中のブレイヴ自身のinstanceIdだが、効果のselfにはホスト（合体スピリット）が渡る
          timing: "flashBattle" | "flash" | "main" | "attackInstead" // attackInstead＝自分のアタックステップでアタックを宣言するかわりに使う（shared/rules/onstage.ts の attackInsteadDenial。優先権は見ない）／flashBattle＝フラッシュ中のバトルのみ／flash＝フラッシュで使えるタイミング全般／
          // main＝自分のメインステップ中の任意のタイミング（バトル中は不可、フラッシュ優先権も見ない）。
          // 『自分のメインステップ』としか書かれておらず「ステップ開始時」の指定が無い効果はこちら
          levels: number[] | null
          ownTurnOnly?: true // 『自分のターン』：ステップを絞らず自分のターンだけ（26RBS02-X07）
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 『自分のアタックステップ』等の絞り込み（AuraDef.phaseTurnと同型）。
          // timingだけでは「フラッシュで使えるタイミング全般」になり相手ターンにも撃ててしまうため、ステップを明示しているカードには必ず付ける
          cost?: { reserveToTrash: number; reserveOnly?: true } | { exhaustSelf: true } | { selfCoresToTrash: number } | { discardHandFamily: FamilyFilter } | { exhaustOwnFamilyOne: FamilyFilter } | { discardHandOne: true; exhaustSelf: true } | { discardHandKeyword: Keyword } | { discardHandColor: Color } // 発動コスト。reserveToTrash=リザーブから／exhaustSelf=自身を疲労。省略時は追加コストなし
          // discardHandColor=手札にある指定色のカード（種別不問）1枚を破棄。selfCoresToTrash=発生源自身の上のコアをこの数だけトラッシュへ。
          // discardHandFamily=手札にある指定系統（配列＝OR）のスピリットカード1枚を破棄。exhaustOwnFamilyOne=フィールドの指定系統（配列＝OR）の回復状態スピリット1体を疲労。
          // { discardHandOne; exhaustSelf }=手札1枚を破棄しこのスピリット自身を疲労。選択式コストは候補2つ以上で対話モードなら持ち主が選ぶ（COST_MODEL.md §2。非対話は自動選択）。{ discardHandKeyword }=指定キーワードを静的に持つ手札のスピリットカード1枚を破棄
          oncePerTurn?: true // 「ターンに1回」。発生源のスピリット1体につきターン1回
          oncePerAttackStep?: true // F50-11（BS50-046）：発生源1体につきアタックステップに1回（追加アタックステップでは再び使える。記録は triggeredUsedAttackStep を共用）
          onceScope?: "name" // oncePerTurn と併用。個体でなくプレイヤーごと・カード名ごとに1回（「この効果はターンに1回しか使えない」）
          maxPerTurn?: number // 「ターンにN回まで」。oncePerTurn の回数版。onceScope:"name" と併用でプレイヤーごと・カード名ごとに数える（BS20-X01「ターンに3回までしか使えない」）
          condition?: ActivatedCondition | { allOf: ActivatedCondition[] } // 発動条件（単一または allOf によるAND併記。BSC21-X04-2）
          action: EffectAction // 発動時の効果
      }
    | {
          id: string
          kind: "altSummonFromHand" // 手札にあるこのカード自身の代替召喚ルート。通常の召喚コストの代わりに指定の支払い（cost）をして召喚できる
          levels: null
          timing: "main" // 自分のメインステップ中の任意のタイミング
          cost: { returnOwnNexusToDeckBottom: { color: Color; count: number } } // 指定色の自分のネクサスcount個をデッキの下（末尾）に戻すことがコスト
      }
    | {
          id: string
          kind: "funsaiOnBlock" // 持ち主のスピリットの【粉砕】を『このスピリットのブロック時』にも発揮させる
          levels: number[] | null
      }
    | {
          id: string
          kind: "jugekiOnBlockReplace" // 持ち主のスピリットの【呪撃】の発揮タイミングを『このスピリットのブロック時』へ差し替える
          levels: number[] | null
          phaseTurn?: { phase?: Phase; turn?: "own" | "opponent" | "both" }
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurnで貸したもの）からのみ有効
      }
    | {
          id: string
          kind: "bofuOnBlock" // 発生源が場にありレベル有効の間、持ち主のスピリットの【暴風】を『このスピリットのアタック時』でなく『このスピリットのブロック時』に発揮させる
          levels: number[] | null
          phase?: Phase // 指定時はこのステップ中のみ有効
          turn?: "own" | "opponent" // 指定時、持ち主がturnPlayerのとき(own)／でないとき(opponent)のみ有効（『相手のアタックステップ』＝opponent）
      }
    | {
          id: string
          kind: "bofuChooserSelf" // 発生源が場にありレベル有効の間、持ち主のスピリットの【暴風】で疲労させる相手のスピリットを持ち主自身が選ぶ
          levels: number[] | null
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurnで貸したもの）からのみ有効
          phase?: Phase // 指定時はこのステップでのみ有効
      }
    | {
          id: string
          kind: "ikkidachiChooserSelf" // 発生源が場にありレベル有効の間、持ち主の【一騎打】でBPを比べる相手のスピリットを持ち主自身が指定できる（Q5632）
          levels: number[] | null
          phase?: Phase
          turn?: "own" | "opponent"
      }
    | {
          id: string
          kind: "kyoshuOnBlock" // 持ち主のスピリットの【強襲】を『このスピリットのブロック時』にも発揮させる
          levels: number[] | null
          phase?: Phase // 指定時はこのステップでのみ有効
      }
    | {
          id: string
          // 【強襲】のコスト（ネクサスの疲労）の代わりに、cost の支払いで払える。回数の上限は変わらない。
          // cost は発生源を self として解決する（P055＝自身の疲労、BS32-051-2＝トラッシュのネクサスカードを手札に戻す）。
          // 判定・支払いは actions/pay.ts（kyoshuAlternativePays が有効な付与を集める）
          kind: "kyoshuAlternativePayGrant"
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          forKeywords: ("kyoshu" | "daikyoshu" | "chokyoshu")[] // 代替できる効果名（【強襲】だけ／「効果名に『強襲』を含む」＝大・超も。Q7115）
          cost: EffectAction // 代替の支払い
          payLabel: string // 支払い方の選択肢に出す文言
      }
    | {
          id: string
          kind: "koboOnBlock" // 持ち主のスピリットの【光芒】を『このスピリットのブロック時』にも発揮させる
          levels: number[] | null
      }
    | {
          id: string
          kind: "fushiFreeByExhaust" // 【不死】召喚をこの発生源（未疲労ネクサス）の疲労でコスト無償化（維持コアは通常どおり要る）。対象はカード記載コストがmaxCost以下の【不死】のみ
          // 無償召喚を選んだ場合、召喚時効果は発揮されない（BS15_PLAN.md §7.4）
          levels: number[] | null
          maxCost: number
      }
    | {
          id: string
          kind: "meisai" // 【迷彩：N】「対戦相手は、スピリットの効果でこのスピリットを指定する時、Nコスト支払わなければ指定できない」。
          // 指定する側（対戦相手）がリザーブからコアN個をトラッシュへ支払わなければこのスピリットを対象に取れず、
          // 払えなければ候補から除外される。マジック/ネクサスの効果・持ち主自身の効果には支払い不要。
          // 範囲効果（「すべてに」等）は「指定」ではないので対象外。判定は EffectModules.resistanceAgainst
          // の tryMeisaiToll（サーバー側のみ。候補列挙では払わず、実適用の1点だけで払う）
          keyword?: Keyword // 【迷彩】を持つ参照（spiritHasLabeledKeyword）用のラベル
          levels: number[] | null
          cost: number // 指定時に要求するコア数（リザーブ→トラッシュ）
      }
    | {
          id: string
          kind: "asNexusDuringKeyword" // F3435-4（BSC34-012）：自分が keyword（【大煌海】）を発揮するとき、このスピリットはネクサスとしても扱う（Q12332）。uncombinedOnly:true は合体していない間だけ
          levels: number[]
          keyword: Keyword
          uncombinedOnly: boolean
      }
    | {
          id: string
          kind: "kongenKaiki" // 【根幻回帰】相手の効果でフィールドを離れるとき、裏返して配置できる（転醒編。TENSEI.md §6。裏のカードのデータにしか書けない）
          levels: [number, ...number[]]
      }

export type EffectDef = WithBraveHostKinds<EffectDefBase>

// カードマスターデータ（不変）。data.md 4 / 6.1 に対応

// マジックの条件（判定は shared/magicCondition.ts）
export type MagicCondition =
    | { ownFamilyCountAtLeast: { family: string; count: number; kinds?: ("spirit" | "ultimate")[] } } // 指定系統を持つ自分のスピリットがcount体以上のときのみ実行。kinds で数える種類を絞る（BS30-072-1：系統「剣使」のアルティメット）
    | { ownFieldHasMinSymbolSpirit: number } // 自分のフィールドにシンボル数がこれ以上のスピリットが1体以上いるときのみ実行
    | { ownFieldSymbolColorsAtLeast: number } // 自分のフィールド全体が持つシンボルの色の種類数（重複除く）がこれ以上のときのみ実行
    | { bothFieldsHaveNexus: true } // お互いのフィールドにネクサスが1つ以上あるときのみ実行
    | { all: MagicCondition[] } // すべて満たすとき
    | { ownBattlingSpiritHasFamily: string } // いまのバトルのアタッカーかブロッカーに、この系統を持つ自分のスピリットがいるときのみ
    | { ownHandHasCardType: "spirit" | "brave" | "magic" | "nexus" } // 自分の手札にこの種類のカードが1枚以上あるときのみ
    | { ownSpiritIsBlocking: true } // 自分のスピリットが現在のバトルでブロッカーになっているときのみ実行
    | { ownSpiritCountAtLeast: number } // 自分のフィールドのスピリット数がこれ以上のときのみ実行
    | { opponentSpiritCountAtLeast: number } // 相手のフィールドのスピリット数がこれ以上のときのみ実行
    | { ownFieldHasColorSpirits: Color[] } // 自分のフィールドに指定した色のスピリットがそれぞれ1体以上いるときのみ実行（1体が多色で複数色満たしてもよい）
    | { ownFieldHasAllNames: string[] } // 自分のフィールドに指定したカード名すべてが1体ずつ揃っているときのみ実行（cardIdでなく名前の完全一致）
    | { ownNameIncludesCountAtLeast: { names: string[]; count: number } } // 自分のフィールドに names のいずれかをカード名に含むスピリットが count 体以上いるときのみ実行
    | { opponentFieldColorsAtLeast: number; spiritsOnly?: true } // 相手フィールドの色の種類数がこれ以上のときのみ実行
    | { ownUltimateAttacking: true } // いまのバトルのアタッカーが自分のアルティメットのときのみ実行（BS24-111「自分のアルティメットがアタックしている間しか使えない」）
    | { ownUltimateCountAtLeast: number } // 自分のフィールドのアルティメット数がこれ以上のときのみ実行（指定するだけの節は対象を取る効果として数えられないので、使用の可否はここで見る）
    | { ownBurstSet: true } // 自分のバーストがセットされているときのみ実行（BS28-073・075・076。#910）
    | { ownAttackerBeforeBlockHasFamily: string } // ブロック宣言前のフラッシュで、指定系統を持つ自分のスピリットがアタックしているときのみ使用可（Q27609・Q1583）
    | { ownTegamotoCostGroupCounts: { family: string; counts: number[] } } // 自分の手元に、異なるコストごとに指定系統のカードが counts 枚以上ずつ揃っているか（BS43-094）
