// カード効果のアクション（効果が実際に何をするか）。
// import 側は従来どおり `type.ts` から読めばよい（`type.ts` が re-export している）。

import type { Pierce } from "../../../shared/rules/pierce"
import type { GrandwalkerDestroyFilter } from "./grandwalkerAction"
import type { PayUpToCostTiersAction } from "./payUpToCostTiersAction"
import type {
 AuraCondition,
 AuraCounter,
 BattleState,
 CardInstance,
 CardType,
 Color,
 EffectCounter,
 EffectPay,
 EndStepLock,
 MagicEntryDef,
 MagicUsedDecision,
 FamilyFilter,
 GameAction,
 GameState,
 GrandwalkerPick,
 Keyword,
 LevelDef,
 PendingChoice,
 PlayerId,
 PlayerState,
 PlayerView,
 SymbolMark,
 TargetFilter,
 ResolvedTargetFilter,
 TimedContent,
 TriggerEvent,
} from "../type"
import type { ConstraintDef } from "./constraintDef"
import type { LineUpAction } from "./myUnitAction"
import type { InternalAction } from "./internalAction"
import type { GrandwalkerAction } from "./grandwalkerAction"
import type { StandardOnlyAction } from "./standardAction"
import type { CardPick } from "./cardPick"
import type { KourinByEffectAction } from "./kourin"
import type { MoveKourinOriginAction } from "./kourinOrigin"
import type { CoreRemoveRedirectProgress } from "./choice"
export type { KourinByEffectAction, KourinByEffectCardSource, KourinByEffectTarget } from "./kourin"
import type { PresentedHandCard } from "./choice"
import type { IfCond } from "./ifCond"
import type { AccelAction } from "./effectActionAccel"
import type { UseChangeFreeAction } from "./effectActionChange"
import type { BorrowedEffectAction } from "./effectActionBorrowed"
import type { DeckSideCoreAction } from "./effectActionDeckSide"
import type { ScheduledAction } from "./effectActionScheduled"
import type { RemoveOneOfAnyTypeAction } from "./effectActionRemoveOne"
import type { ReturnAction } from "./effectActionReturn"
import type { ExhaustAction } from "./effectActionExhaust"
import type { BraveAction } from "./effectActionBrave"
import type { DiscardAction } from "./effectActionDiscard"
import type { UsedMagicDestAction } from "./usedMagicDest"
export type { UsedMagicDestAction } from "./usedMagicDest"
export type { CardPick } from "./cardPick"
export type { KourinAddHost, KourinOriginAddSource, KourinOriginCount, KourinOriginDest, KourinOriginHost, KourinOriginSource, MoveKourinOriginAction, MoveKourinOriginAddAction, MoveKourinOriginFromOriginAction } from "./kourinOrigin"
export type { IfCond, StackedOntoInfo } from "./ifCond"

// 【超進化】の提示時（ownKeywordPresented）に決めて召喚される個体へ場に出た時点で付ける期間つき効果（F0911-27。CB11-002-e2 Q13971・Q13972）
export type PresentedSummonGrant = {
    content: TimedContent[]
    duration: "turn" | "battle"
    whileCondition?: AuraCondition
    endsOnCardSwap?: true
    sourceCardId?: string
    sourceName?: string
}

// removeCores.emptiedSoFar＝1体ずつ選ぶ再入までに0個にした体数（入口で記録をこの値から数え直す。以前は入口で0に戻して過少に数えた。#437 R8-4）

// 複数の対象を選び終えた後の、耐性の確認の途中経過（logic/pickTargets.ts）
export type PickedTargets = { ids: string[]; passed: string[]; failed: string[]; settled?: true; redirectedTo?: string }

// 召喚の後半（ブレイヴの召喚の誘発・トラッシュの同名召喚・同名で手札へ戻る・天使長ファニムの疲労）の続き。stage＝次に行う段。
// paidCost＝コストを支払った召喚か（state.summoningPaid の写し。後半で読む前に state の印は消えるので、続きに持たせる。#437 F5）
export type SummonTail = { stage: number; paidCost: boolean; end?: number; paidWithSoulCore?: true; soulCoreTrashed?: true; presentedOppSoulCoreHand?: PresentedHandCard[] } // end＝この段の手前で止める（効果の後へ回した段2〜3だけを出口で解くフレーム。DERIVED_AFTER_EFFECT §11）

// 【Uトリガー】の途中経過。カードデータには書かない（再開フレームの action に載って中断をまたぐ。ULTIMATE_STAGE6.md）
export type UTriggerProgress = {
    stage: "after" | "window" | "placedPay" | "hitReplace" // window＝【トリガーカウンター】の窓（段3）。使うたびに窓へ戻り、使い切る・使わない・ガード・アルティメットが場を離れたら段4 へ進む。placedPay＝置いた札のコスト加算の払いの確認（段2 の前。BS25-069-2）。hitReplace＝段4 のヒット効果の置き換え（BS29-X07-3）の確認。答えで段4 へ戻る
    ultimateInstanceId: string
    placed: { cardId: string; verdict: "hit" | "miss" | "guard" }[]
    placedCostPaid?: string[] // placedPay で下のカードを破棄してコスト加算を払った置かれた札（cardId）。判定と「ヒットしたカードのコスト」の両方に効く（BS25-069-2）
    placedPayDeclined?: string[] // placedPay で払わなかった置かれた札（cardId）。再入時に聞き直さないための内部用
    guardedAll?: true
    startedWaiting?: true // 『破壊時』のUトリガー：始めた時点で破壊待機だった。待機のまま段4まで進む（C10）。カウンターで待機に入ったものは場を離れた扱い（Q865・Q872）
    hitFired?: boolean
    counterCardId?: string // window 限定：使うと決めたカード。ダブルヒットの札の選択待ちをまたぐ間だけ持つ
    forceCritical?: true // 段4 の開始時に【クリティカルヒット】の強制（BS29-063-3）が効いている印。hitBonus の pick 合致数と uTriggerHitCost 条件の解決に使う
}

export type { CreationStoneFilter, PlaceCoresCommon, PlaceCoresGatherAction, PlaceCoresGatherFrom, PlaceCoresOrGrandwalkerAction, PlaceCoresOrTrashAction, PlaceCoresTo, PlaceCoresToCreationStoneAction } from "./placeCoresAction"
import type { PlaceCoresCommon, PlaceCoresGatherAction, PlaceCoresOrGrandwalkerAction, PlaceCoresOrTrashAction, PlaceCoresTo, PlaceCoresToCreationStoneAction } from "./placeCoresAction"

declare global { interface ActionMode {} }
// エンジンが中断・再開で運ぶ進行状態の欄。カードデータには書けない（runtimeMode.ts）
export type Runtime<T> = ActionMode extends { run: true } ? T : never

// 【フレンド】【増食】の解決で起きたことの記録（§4.2 F、#1567）。
// 包み（keywordResolvedWrap）が1つ作り、内側の revealOpen／moveCards と末尾の
// keywordResolvedAfter が同じ参照を持つ。開いた札・トラッシュに置かれた札・召喚した個体は
// それぞれの時点でここへ書き、解決の前後の差分では推し量らない
// （残りをデッキに戻す修飾や、途中で場を離れた個体でも数えられる）。
// arrivedInstanceIds はその解決で場に出た個体（召喚・配置）で、発生源から除く分（Q5952）
export type KeywordResolvedRecord = {
    openedCardIds: string[]
    trashedCardIds: string[]
    summonedInstanceIds: string[]
    arrivedInstanceIds: string[]
    lifeReduced?: boolean
}

// ブレイヴ召喚の合体先選択の進行（#1476。logic/braveCombineChoice.ts）。
// "asked"＝合体先の選択待ちからの再開（答えは targetInstanceId）、
// "spirit"＝選ばずスピリット状態で召喚する（選択済み／効果文で固定）、
// {hostId}＝選んだ（または効果文で固定された）合体先。
// 欄が無い＝まだ聞いていない。対話あり・候補ありなら召喚の入口が必ず聞く
export type BraveCombineChoice = "asked" | "spirit" | { hostId: string }

// 召喚条件を疲労で無視する発生源の選択の進行（SD36-005。logic/summonGate.ts）。
// "asked"＝選択待ちからの再開（答えは targetInstanceId）、{sourceId}＝選んだ発生源。
// 欄が無い＝まだ聞いていない。対話あり・候補2つ以上なら召喚の入口が必ず聞く
// （2026-12-20 ユーザー確認。候補1つ・非対話は自動）
export type SummonConditionExhaustChoice = "asked" | { sourceId: string }

export type { MoveCardsAction, MoveCardsCommon, MoveCardsCount, MoveCardsKimeraAction, MoveCardsOtherAction, MoveCardsSummonAction } from "./moveCardsAction"
import type { MoveCardsAction, MoveCardsKimeraAction, MoveCardsOtherAction, MoveCardsSummonAction } from "./moveCardsAction"
export type { SummonAction, SummonBurstAction, SummonHandAction } from "./summonAction"
import type { SummonBurstAction, SummonHandAction } from "./summonAction"
import type { RefreshGrandwalkersAction } from "./refreshGrandwalkerAction"

// fireEffect の共通部。trigger 枝（『召喚時』等の誘発を発揮させる）と keyword 枝（【フレンド】【増食】等の
// ラベル付きエントリを誘発の種類を問わず発揮させる。§4.2 G）は判別共用体で分け、両方書く形は書けない
type FireEffectCommon = {
    type: "fireEffect"
    all?: true
    filter?: TargetFilter
    oneEffect?: true
    count?: number // all と併用し、候補がこの数を超えるときは持ち主がこの数まで選ぶ（BS28-017「自分のスピリット3体の【毒刃】」）
    ofSelf?: true // 候補を発生源自身だけにする（BS23-060「このスピリットが持つ【分身】」・BS36-046「このスピリットの【増食】」・BS45-X01）
    effectId?: string // 特定の効果エントリIDだけを発揮させる（BS45-X01【龍射撃】）
    includeCombinedBraves?: true // 候補に合体中のブレイヴ個体も足す（BS29-032。合体中のブレイヴの『召喚時』も発揮できる＝Q5169）
    chosenId?: Runtime<string>
    instanceIds?: Runtime<string[]>
    awaitingPick?: Runtime<true> // 【分身】のスピリット選択の答えが targetInstanceId で戻ってくる印
    choosing?: Runtime<true> // count 上限のトグル選択の途中経過
    chosenIds?: Runtime<string[]>
}
export type FireEffectAction =
    | (FireEffectCommon & {
          trigger: "onSummon"
          soryoOnly?: true
          dokubaOnly?: true // 【毒刃】の節だけを発揮させる（BS28-017・074）
          bunshinOnly?: true // 【分身】の節を、誘発の種類（召喚時／破壊時）と条件を問わず直接解決する（trigger は使わない）
          asAttackEffect?: true // 『このスピリットのアタック時』効果として発揮する（BS41-CP01-3・Q6658）：noSummonTriggerByCost 等の召喚時封じに掛からず、召喚時発揮後バーストも起こさない
      })
    | (FireEffectCommon & {
          trigger: "onDestroy" | "onDestroyOrVanishByOpponent" | "onBlock" | "onBattleStart" | "onKourin"
          soryoOnly?: true
          dokubaOnly?: true // 【毒刃】の節だけを発揮させる（BS28-017・074）
          bunshinOnly?: true // 【分身】の節を、誘発の種類（召喚時／破壊時）と条件を問わず直接解決する（trigger は使わない）
      })
    | (FireEffectCommon & {
          keyword: Keyword // そのスピリットが今のLvで持つ、そのキーワードのラベル付きエントリを発揮させる（今のLvで持たなければ発揮できない。Q12055・Q12059）
      })
    | (FireEffectCommon & {
          burst: true // 場のスピリットの持つバースト効果（kind:"burst"）を「このスピリットの効果として」発揮する（WS-5・BS48-015・Q7692）。バースト条件は見ずバースト発動にも当たらない。from:"burst" の召喚等は無操作
      })

export type EffectAction =
 | ({ type: "draw"; count: number; side?: "own" | "both" | "opponent"; fillTo?: number; upTo?: true; optional?: true; confirmed?: Runtime<true>; costSkipCoreStep?: true; countCounter?: EffectCounter; countMax?: number; costSacrificeChosen?: Runtime<true>; drawDoublePaid?: Runtime<string | "asking" | "declined">; turnDrawBonusDecided?: Runtime<"asking" | "use" | "skip"> } & ({ from: "bottom"; nth?: never } | { from?: never; nth?: number })) // 自分がデッキから引く。from:"bottom"＝デッキの下から引く（BSC28-001・013。nth とは排他）。nth＝デッキの上から nth 枚目を引く（上の nth-1 枚はそのまま残す）。デッキが nth 枚未満なら引かない（2026-11-20）。countMaxはmill.countMaxと同義。side:"both"は自分→相手の順の両者、side:"opponent"は相手だけ（BS30-083-1）、省略時は自分のみ。costSkipCoreStep＝そのコアステップの処理を支払いに使う（GameState.coreStepSkipped）。drawDoublePaid は drawDouble の払い（BS24-094）の答えを運ぶ内部用（払ったネクサスのinstanceId／聞いた直後／払わない）。fillTo＝手札がその枚数になるまで引く（count は見ない）。upTo＝0〜count の好きな枚数を選んで引く（P17-EXG01）
 | ({ type: "destroy"; unblockIfBlocker?: true; picked?: Runtime<PickedTargets>; eachFilter?: ResolvedTargetFilter[]; eachChosen?: Runtime<string[]>; eachOwnSymbolColor?: true; filter?: TargetFilter; anyMax?: Runtime<number>; budget?: { by: "bp" | "bpIgnoringBraves" | "cost" | "costIgnoringBraves" | "symbols"; amount?: number; fromFamilyBpSum?: FamilyFilter; counter?: EffectCounter; atLeast?: "paidCost" | number; fromPaidBp?: never } | { by: "bp"; fromPaidBp: true | Runtime<number>; amount?: never; fromFamilyBpSum?: never; counter?: never; atLeast?: never }; suppressOnDestroy?: true; suppressOwnEffects?: true | { color: Color } | { maxCost: number }; braveCantRemain?: true; alsoNexus?: true; alsoGrandwalker?: true; pierce?: Pierce; chosenIds?: Runtime<string[]>; asCost?: true; choosing?: Runtime<true>; voidCoreToSelfPerDestroyed?: true; countCounter?: EffectCounter; countPerOpponentTrashMagicColors?: boolean; anySide?: true; side?: "own" | "both"; excludeTarget?: true; eventTargetOnly?: true; chooserIsTarget?: true; drawPerDestroyed?: number; millPerDestroyed?: number; addToSelf?: "symbols" | "bpAndSymbols"; remainRestedIfFilter?: ResolvedTargetFilter; thenDrawFixed?: number; lowestCost?: true; highestCost?: true; highestCores?: true; lowestCores?: true; kindSwitch?: Runtime<"asked" | "done">; costSacrificeChosen?: Runtime<true>; upTo?: true; nexus?: "only"; levelFilter?: number[]; target?: "self"; nexusProgress?: Runtime<{ s: number; i: number; d: number }>; nexusExcludeIds?: Runtime<string[]>; awaiting?: Runtime<true>; recordAppend?: Runtime<true>; forbidOpponentDestroyBurst?: true; ifBraveRemained?: EffectAction; destroyRedirect?: { kind: "coresToVoidByLevel" } | { kind: "toDeckBottom" } | { kind: "coresToTrash" }; voidNonSoulCoreIfOpponent?: number; summonBottomKourinOriginOnLeave?: { cardType: CardType; skipOnSummon: boolean }; bpZeroDestroy?: true; activationLevel?: Runtime<number>; repeatCount?: number; simultaneousRepeatCounter?: EffectCounter; pendingTargets?: Runtime<string[]> } & ({ count: number | "any"; all?: true; keepOne?: never } | { all: true; count?: number | "any"; keepOne?: never } | { keepOne: true; all?: never; count?: never })) // 相手スピリットを破壊（既定。keepOne:true＝効果を受ける候補から使用者が1体を選んで残し、それ以外すべてを同時破壊。Q19482。nexus:"only"＝ネクサスを破壊（levelFilter は表示レベルで判定。anySide は自分か相手のネクサスを持ち主が選び非対話は相手側優先。side:"both"＝両陣営それぞれ。awaiting／nexusProgress／nexusExcludeIds は再入用の内部軸。nexusExcludeIds＝ネクサス破壊で破壊耐性により破壊できなかった個体を、残りの候補から外す印。#858）。target:"self"＝このカード自身を破壊（ネクサス自身も可）。side:"own"は自分側で、選ぶのは持ち主＝pay { cost: destroy{side:"own"} } の器）。upTo＝0〜count の好きな数（非対話は count 体まで破壊）。anyMax は内部用（pay が後半を解決しきれる数として渡す「好きなだけ」の上限。BS32-074-1・PB13-02）。thenDrawFixed は破壊処理後に発火（「その後」＝0体でも）。lowestCost は自動選択の基準をコスト最小にする（同コストはBP最大）。drawPerDestroyed は「残る」で残った個体を数えない。addToSelf＝破壊した個体の破壊した時点の実効BPとシンボルすべて（合体ブレイヴ分・追加分込みの内訳）を、このバトルの間 self へ追加する（SJ15-09-1。内訳は破壊バッチの after 引数で運び、実際に破壊できたときだけ追加する。self 自身を破壊したら追加先が無いので何も起きない）。chooserIsTarget は破壊される側（相手）が選ぶ（実行は発生源の持ち主の効果）。filter省略時はBP不問。anySide の自動選択は実効BP最大（同値は相手側優先）。excludeTarget は誘発が渡す targetInstanceId を避ける。recordAppend は「残りN体」の分割再開フレームの内部印：lastMoved への記録を上書きでなく追記にする（選択のたびに再入しても「この効果で破壊した1体につき」が全数を見られる） // ignoresArmor＝F47-23：この破壊は効果名に「装甲」を含む効果では防げない（ignoreAllArmor。装甲以外の耐性・破壊されないは通常どおり）。braveCantRemain＝この効果で合体スピリットを破壊したとき、ブレイヴはスピリット状態で残せない（残す確認を出さずトラッシュへ。BS22-016） // ifBraveRemained＝この効果で破壊した合体スピリットのブレイヴがフィールドに残ったときにだけ解決する（破壊できなかった・残さなかったときは解決しない。BS25-074）

 | { type: "destroyDuplicateNames"; choosing?: Runtime<true>; keptIds?: Runtime<string[]>} // カード名1つにつき1体だけ残して残りを破壊する。**どれを残すかは持ち主が選ぶ**（効果文に主語が無いので発生源の持ち主。2026-08-24）。choosing / keptIds は内部フィールド
 | ({ type: "activateBurstIgnoringCondition"; side?: "opponent"; stayInTrash?: true; filter?: CardPick; optional?: true; confirmed?: Runtime<true>; cardId?: Runtime<string>; then?: EffectAction; via?: "kido"; thenLevels?: number[]; targetAll?: true; treatOwnLifeAs?: { value: number; nameContains?: string } } & ({ from: "hand"; count?: "any"; handIndex?: Runtime<number>; suppressOpponentUntilAfterBurst?: never; unpreventableIfMatch?: never } | { from: "handOrSet"; count?: never; handIndex?: never; suppressOpponentUntilAfterBurst?: never; unpreventableIfMatch?: never } | { from: "set"; count?: never; handIndex?: never; suppressOpponentUntilAfterBurst?: never; unpreventableIfMatch?: never } | { from: "set"; count?: never; handIndex?: never; suppressOpponentUntilAfterBurst: { cardTypes: ("spirit" | "nexus")[]; maxCost: number }; unpreventableIfMatch?: never } | { from: "set"; count?: never; handIndex?: never; suppressOpponentUntilAfterBurst?: never; unpreventableIfMatch: CardPick } | { from: "revealed" | "discarded"; count?: never; handIndex?: never; suppressOpponentUntilAfterBurst?: never; unpreventableIfMatch?: never })) // targetAll＝発揮されるバースト効果の対象が1体のとき、その対象をすべてにする（Q5601〜Q5603）。side:"opponent"＋stayInTrash＝この個体の効果で破棄した相手のバーストを自分が発動しトラッシュから移動させない（BS34-054-3・Q5714〜Q5717）。from:"handOrSet"＝F47-42：手札にあるかセットしているバースト1つを選んで発動する（両方あるときは持ち主が選ぶ）。from:"hand"＋count:"any"＝手札のバーストを好きなだけ宣言し、他のアタック時効果等の解決後に宣言順で1枚ずつ解決する（BS38-X06・Q19472〜Q19474）。suppressOpponentUntilAfterBurst＝F5558-3：そのバースト発動後まで指定種別・コスト以下の相手の効果をすべて発揮させない（SD56-CP01・Q24290・Q24291）。unpreventableIfMatch＝FTS-4：条件に合うカードのバースト効果は相手の効果では防げない（SD56-TX01(B)・Q17254〜Q17258）
 | SummonBurstAction






 | { type: "setBurstFromHand"; from?: "hand" | "tegamoto" | "trash" | "handAndTegamoto" | "revealed"; pick?: CardPick; ask?: true; then?: EffectAction } // ask＝「〜できる」を式の中で確認する（候補が1枚でも選択を出し、スキップ可）。外側に optional の確認が無い sequence の中で使う。from 省略時は手札、from:"tegamoto" は手元、from:"handAndTegamoto" は手札/手元の両方から選ぶ。then＝実際にセットできたときだけ解決する後続アクション（スキップ・候補無しでは走らない）。setBurst（GameAction）と違い**ターン1回制限を受けない**。自動選択はコスト最大の1枚（決定的簡略化）
 | { type: "resetSelfBurst"; pay: EffectPay; costPaid?: Runtime<true> } // F45-16（BS45-042）：発動中のこのバースト自身を、pay のコストを支払って再びバーストとしてセットする（ターン1回制限外）。costPaid は支払い待ちから戻る再入用

 // chooserIsTarget（count:1・side省略時のみ対応）は破壊される側が対象を選ぶ（解決は発生源の持ち主の効果＝PendingChoice.actorPid）。chooseColor＝使用者が先に色を指定して colorFilter へ載せ解決し直す（自動選択は破壊できる数が最大の色。同数はred/purple/green/white/yellow/blueの順）。colorFilter の多色はOR
 | { type: "bunshin"; max: number; left?: Runtime<number>; fromVoid?: Runtime<boolean>; voidAsked?: Runtime<true>; soulChoiceTarget?: Runtime<string>; lifeTaken?: Runtime<number>} // 【分身：N】（keywords/bunshin.ts）。left は個体ごとのコア個数の選択から戻る再入用。fromVoid／voidAsked はコアの出所をボイドに置き換えるか（BS24-089）の答えと、聞いたかどうかの再入用の印。soulChoiceTarget／lifeTaken は陰陽童置換時のライフ[ソウルコア]選択の再入用
 | { type: "ikkidachi"; chooser: "opponent" | "self"; then: EffectAction; choosing?: Runtime<true>; chosenIds?: Runtime<string[]>; picked?: Runtime<PickedTargets>} // 一騎打／武士道（keywords/ikkidachi.ts）。chooser:"opponent" は相手が指定（【一騎打】）、chooser:"self" は自分が指定（【武士道】）。相手のスピリット1体と self のBPを比べ、同じか低い方を破壊する。相手のスピリットだけを破壊したとき then を破壊の列で解決する。choosing 等は指定の選択から戻る再入用（pickTargets）
 | { type: "tosshin"; choosing?: Runtime<true>; chosenIds?: Runtime<string[]>; picked?: Runtime<PickedTargets> } // 【突進】（BS36-X06。keywords/tosshin.ts）。最もコストの低い相手のスピリット1体を指定してアタックし、ブロックしたスピリットを破壊したとき次の最低コスト相手スピリットを指定してブロック宣言へ戻す（Q5954〜Q5969）。choosing 等は同コスト複数体の選択から戻る再入用（pickTargets）
 | { type: "godatsu" } // 【強奪】（BS39-X06。keywords/godatsu.ts）。相手の手札すべてを見てマジック1枚（godatsuAllowAccel 適用時は【アクセル】持ちスピリットも可）を破棄し、そのメイン/フラッシュ効果（または【アクセル】）を自分の効果としてコストを支払わずにただちに発揮できる。カードはトラッシュから移動しない（Q6299〜Q6304・Q22783）
 | { type: "bunshinStack"; hostInstanceId?: Runtime<string>;} // バトル中の自分の分身スピリット（self）に、回復状態の別の自分の分身スピリット1体を上に重ねる（BS25-023。keywords/bunshin.ts）。hostInstanceId／pickedId は選択から戻る再入用
 | { type: "flipBunshin"; pick: CardPick } // 自分の分身1体を表にし、pick に合うスピリットカードなら無償召喚・それ以外は破棄（BS33-076・F54B-11 BS54-028。keywords/bunshin.ts）
 | { type: "placeDeckFaceDownAsSpirit"; max: number; profileCardId: string; coreFrom: "trash"; excludeSoulCore: true; coresPerCard: number } // F5253-41（BS53-CP01）：デッキの上から max 枚までを裏向きでフィールドに置き、トラッシュの[ソウルコア]以外のコアを1枚ごとに coresPerCard 個置くことで profileCardId のスピリットにする（召喚扱いではない Q8469）
 | { type: "placeDeckFaceDownAsSpirit"; max: number; profileCardId: string; coreFrom: "reserve"; minCores: number; requireNoFaceDownSpirit?: true; cantCombine?: true; returnToHandAtEachEndStep?: true; faceDownReturnRules?: true; chosenCores?: Runtime<number>; includeSoulCore?: Runtime<boolean> } // C16A-16（CB16-036・Q14618〜Q14625）：自分の裏向きのスピリットがいないとき、デッキの上から裏向きで置きリザーブのコア minCores 個以上を置くことで profileCardId のスピリットにする（非召喚・合体不可・お互いのエンドステップ手札戻り・裏向き離脱規則）
 | { type: "moveSoulCore"; side?: never; from?: "reserve" | "trash" | "self" | "field" | "life" | ("reserve" | "trash" | "self" | "field" | "life")[]; fromFilter?: TargetFilter; to: "reserve" | "trash" | "removed"; target?: never; destKind?: never; filter?: never; optional?: never }
 | { type: "moveSoulCore"; side?: never; from?: "reserve" | "trash" | "self" | "field" | ("reserve" | "trash" | "self" | "field")[]; fromFilter?: TargetFilter; to: "life"; target?: never; destKind?: never; filter?: never; optional?: true }
 | { type: "moveSoulCore"; side?: never; from?: "reserve" | "trash" | "self" | "field" | "life" | ("reserve" | "trash" | "self" | "field" | "life")[]; fromFilter?: TargetFilter; to: "instance"; target: "self"; destKind?: never; filter?: never; optional?: true }
 | { type: "moveSoulCore"; side?: never; from?: "reserve" | "trash" | "self" | "field" | "life" | ("reserve" | "trash" | "self" | "field" | "life")[]; fromFilter?: TargetFilter; to: "instance"; target?: "one"; destKind: "spirit" | "spiritOrNexus"; filter?: TargetFilter; optional?: true } // [ソウルコア]を移す（部品 D）。from 省略＝どこにあっても（配列＝OR。self＝発生源自身の上、field＝場の個体の上、life＝自分のライフ）。fromFilter は場の個体に載っているときの絞り込み（kinds 未指定はスピリットのみ）。to:"removed" はゲームからの除外（ソウルドライブ。除外したソウルコアは再使用できない）。to:"life" は自分のライフ（【封印】。ライフの数に含め、移動と元の個体の消滅の後に ownKeywordActivated keyword:"fuuin" を発火する。keywords/fuuin.ts）。to:"instance" の置き先の種別は destKind で必ず書く（"spirit"＝効果文「スピリットに置く」、"spiritOrNexus"＝「スピリットかネクサスに置く」BSC22-025。filter.kinds は置き先の種別を表せない＝matchesTarget はネクサスを spirit 側に読むため書かない。#1620）。target:"self"＝発生源自身。optional＝「移動できる」。to:"instance" で置き先候補が1体でも、選ばずに終えられる確認を出す（BSC23-007-2）。to:"life" でも置くかどうかの確認を出す（Q988。#1503）。pay の cost に書ける（「コア2個か、ソウルコア1個」は chooseOne で並べる）
 | { type: "moveSoulCore"; side: "opponent"; from: ("field" | "reserve")[]; to: "trash"; fromFilter?: never; target?: never; destKind?: never; filter?: never; optional?: never } // 相手の[ソウルコア]を相手のトラッシュへ
 | { type: "swapLifeSoulCoreWithSelfCore" } // 自分のライフの[ソウルコア]と発生源スピリット（self）のコア1個を同時に入れ替える（BS39-034。Q6252・Q6253）。ライフ増減・バースト・消滅・敗北を起こさない。通常コアをソウルコアの代わりにできない。pay の cost に書ける
 | { type: "swapOpponentTrashAndLifeNonSoulCores" } // F5253-43（BS53-CP07）：相手のトラッシュとライフの[ソウルコア]以外のコアすべてを入れ替える（増減の誘発なし Q8475・置けない／移動できない制限を見る Q8477）
 | { type: "swapReserveSoulCoreWithLifeCore"; optional?: true } // 自分のリザーブの[ソウルコア]と自分のライフのコア1個を同時に入れ替える（【謎封印】。SD47-002。Q17030・Q17031）。《封印》として扱い（fuuinGate の fuuinDenial・fuuinActivated を通す）、ライフ増減・バーストを起こさない
 | { type: "placeUnderSelf"; from: "hand" | "deck" | "trash"; upTo: number; count?: Runtime<number>; declared?: "match"; pick?: CardPick; hostFilter?: ResolvedTargetFilter; pickedCardIndex?: Runtime<number> } // 自分の手札をupTo枚、発生源のスピリットの下に裏向きで置く（BS19-X02）。対話・非対話とも手札末尾から置けるだけ置く（決定的簡略化）。from:"deck" は山札の上からupTo枚（BS23-018）。from:"trash" はトラッシュから pick に合うカードを選び、hostFilter があれば条件に合う自分のスピリット1体（無ければ発生源自身）の下に裏向きで置く（F51-13・BS51-030-2。煌臨元ではない：Q8125）。pickedCardIndex は対話再開用の内部欄。count／declared は declare{what:"count"} で選んだ枚数（0〜upTo。BS25-069-1）
 | { type: "placeUnder"; count: number; countBonusKeyword?: "dokuba"; placedEventFired?: Runtime<true>} // 相手のデッキの上から1枚ずつ、置く側が選んだ相手のスピリット/アルティメットの下へ裏向きで置くのを count 回（【毒刃】。BS27）。選ぶたびに残り枚数を action に載せて再入する。countBonusKeyword＝発生源に合体中のブレイヴの keywordCountBonus を最初の1回だけ足す。placedEventFired は内部用（cardPlacedUnderOpponent の出来事は1回の解決で1回だけ出すための印。再入側で立てる）
 | { type: "moveUnder" } // 直前の指定（designate。recordTargets の先頭）の個体の下のカードすべてを、それ以外の相手のスピリット/アルティメット1体の下へ裏向きのまま移す（BS27-078。Q25334：指定した個体が破壊されなくても移す）。移し先が居なければ何もしない（下のカードは指定した個体が場を離れるとき破棄される）
 | { type: "discardUnder"; count: number } // 発生源のスピリットの下のカードcount枚を持ち主のトラッシュへ破棄（BS19-X02）。pay の cost に書ける
 | MoveKourinOriginAction // N1（types/kourinOrigin.ts）
 | { type: "castKourinOriginMagic"; thenSummonSpiritFree: true }
 | KourinByEffectAction // 効果で《煌臨》させる器（KOURIN.md §7.2。types/kourin.ts）
 // 対象スピリットのコアを持ち主のリザーブへ。drawIfEmptied＝**この効果で**対象のコアが0個になったときだけ自分がドロー。leaveAtLeast＝この数を下回らないところまでしか取り除かない。dest:"void"はボイド（消滅）、"trash"は持ち主のトラッシュ。anySide の自動選択は実効BP最大（同値は相手側優先）。all＝countを無視
 | LineUpAction
 | ExhaustAction // 疲労・回復（effectActionExhaust.ts）
 | ReturnAction // 手札・デッキ・手元へ戻す（effectActionReturn.ts）
 | BraveAction // ブレイヴの合体・分離・破壊（effectActionBrave.ts）
 | { type: "deployNexus"; from: "hand" | "trash" | "burst"; alsoFrom?: "trash"; pendingZone?: Runtime<"hand" | "trash">; colors?: Color[]; all?: boolean; nameContains?: string; optional?: boolean; count?: number; countCounter?: EffectCounter; picked?: Runtime<{ zone: "hand" | "trash"; index: number; placeCores?: Runtime<number>; coresDrawn?: true; placeSoulCore?: Runtime<true>}[]>; coreAskAt?: Runtime<number>; asked?: Runtime<true>; fireInstanceId?: Runtime<string>; fireFromHand?: Runtime<true>; placedTogether?: Runtime<string[]>; deployIndex?: Runtime<number>; placeCores?: number; placeSoulCore?: true } // deployIndex・placeCores・placeSoulCore・picked・coreAskAt・asked・fireInstanceId・fireFromHand は内部専用（選択待ちからの再開）。手札またはトラッシュから、指定色のネクサスカードをコストを支払わず自分のフィールドに配置。nameContains と colors は AND。colors省略時は色を問わない。該当なしはno-op。all＝該当するネクサスカードをすべて配置。optional＝印刷テキストが「配置できる」の札に付ける（候補が1枚でも「配置しない」を選べる）。alsoFrom:"trash"＝手札とトラッシュのどちらからも選ぶ（BS25-062）。pendingZone は内部専用（alsoFrom の選択待ちからの再開）。from:"burst"＝発動中のこのネクサスカード自身を配置する（F27。置くコアは通常どおり選ぶ）。count／countCounter＝上限枚数まで先に全部選び、置くコアを1枚ずつ聞いてから同時に配置する（F28。picked.coresDrawn は置くコアをリザーブから引き済みの印で、配置できなければ戻す）
 | SummonHandAction
 | { type: "swapOpponentCores"; filter?: TargetFilter; choosing?: Runtime<true>; firstChosen?: Runtime<string>} // 相手のスピリット（filter.kinds でアルティメットも可。P15-12-2）2体の上のコアをすべて入れ替える。効果文が「2体を**指定する**」なので、実対戦では2体とも持ち主が選ぶ（2026-08-24。自動選択は実効BP上位2体）。choosing/firstChosen は内部専用（choosing が無い targetInstanceId は誘発が渡すイベント対象なので取り違えない）。2体未満、またはコア数・ソウルコア有無が同じなら不発。入れ替えの結果、維持コアを下回った側は消滅する
 | { type: "redistributeCores"; choosing?: Runtime<true>;} // 直前の designate で指定した相手のスピリット／アルティメット2体のコアを、合計を変えずに置き換える（BS28-080）。1体目を A、2体目を B とし、A の新しい数を 1..合計-1 から選ぶ（同数可。Q25360）。非対話の既定は入れ替え（A が B の数を取る）。choosing/countA は内部専用（countA＝選択済みの A のコア数）。減る側は coreRemovalAllowed で通し、足りなければ置き換え自体をしない（swapOpponentCores と同じ）。維持コアを下回った側は消滅する。指定が2体未満なら不発
 | GrandwalkerAction
 | (ActionMode extends { run: true } ? InternalAction : never) // 内部専用の種別はカードデータに書けない（#1450）
 | StandardOnlyAction // standard 版（26系）の語彙。カードに書ける（standardAction.ts）
 | ({ type: "bpMinus"; picked?: Runtime<PickedTargets>; amount: number; pierce?: Pierce; excludeIds?: Runtime<string[]>; filter?: TargetFilter; scope?: "battle"; per?: { counter: EffectCounter; amount: number }; chosenByPlayer?: Runtime<true>; onlyRecordNewlyZero?: true; repeatStage?: Runtime<"confirm" | "second">; repeatLeft?: Runtime<number>; newlyZeroSoFar?: Runtime<string[]>; pendingTargets?: Runtime<string[]> } & ({ onResult?: never; all?: true; count?: number; countCounter?: EffectCounter; repeatOptional?: true; repeatCount?: number; simultaneousRepeatCounter?: EffectCounter; optionalRepeatCounter?: never } | { onResult: { newlyZero: EffectAction; notZero: EffectAction }; all?: never; count?: never; countCounter?: never; repeatOptional?: never; repeatCount?: never; simultaneousRepeatCounter?: never; optionalRepeatCounter?: never } | { optionalRepeatCounter: EffectCounter; onlyRecordNewlyZero: true; onResult?: never; all?: never; count?: never; countCounter?: never; repeatOptional?: never; repeatCount?: never; simultaneousRepeatCounter?: never })) // all＝相手のスピリットすべて（「それら」として全員を控える）。per＝「◯1体につき、このBP-を-N する」の加算。対象は state.lastBpBuffTargetId に控える（「その後、それがBP0なら破壊する」は destroy の filter { lastBpBuffTarget, maxBp: 0 }）。chosenByPlayer は内部用。onlyRecordNewlyZero＝この効果で BP0 になった個体だけを recordTargets に残す（元から BP0 の個体は除く。Q5071・Q5072。BS28-044）。onResult＝1体対象で適用された結果により分岐する必須の組（CB07-061・Q26285：この効果で BP0 になったとき newlyZero、ならなかったとき［元から BP0 を含む］notZero。対象不在・耐性で不発のときはどちらも走らない）。repeatOptional＝「さらに、この効果をもう1度だけ発揮できる」（F30。BS40-RV010-1）。repeatCount＝「この効果をN回発揮し」（FC2-7。CB02-043-2。同一対象も再選択可）。repeatStage・repeatLeft・newlyZeroSoFar は複数回分の BP0 対象を引数で運ぶ内部用。simultaneousRepeatCounter＝カウンタの回数ぶん対象（重複可）を選んでから同時に BP- を適用する（G46-22・BS46-X05・Q7530）。pendingTargets は途中選択を運ぶ内部用
 | DiscardAction // カードの破棄（effectActionDiscard.ts）
 | { type: "returnToBurst"; target: "self"; side?: never; count?: never; filter?: never; optional?: never } // 発生源自身をバウンスと同じ場の離れ方でバーストエリアにセット（乗っていたコアはリザーブへ。効果によるセットでターン1回制限外。BS36-026-2・Q5903）。バーストが既にセット済みなら不発
 | { type: "returnToBurst"; target?: never; side?: "own"; count?: number; filter?: TargetFilter; optional?: true } // バウンスと同じ場の離れ方でバーストエリアにセット（乗っていたコアはリザーブへ）。バーストが既にセット済みなら不発。count は1のみ

 | { type: "voidGainedCores" } // coresGainedFromVoid の誘発から。直近のイベントで増えたコアを置かれた場所からボイドへ戻す（すでに動いていればその分だけ）
 | PlaceCoresOrTrashAction // orTrash＝ボイドから1個ずつ自分のスピリット/トラッシュを選んで置く（G51-5。orReserve と同時には書けない）
 | PlaceCoresOrGrandwalkerAction // orGrandwalker＝ボイドから条件に合う創界神ネクサスまたは自分のスピリットを選んで置く（G50-11）
 | PlaceCoresToCreationStoneAction // F54A-2＝ボイドから自分の創界石ネクサス（または自身/創界石ネクサス）へ置く（BS54-027・050・060）
 | (PlaceCoresCommon & { from: "void" | "destroyed" | "paidSpirit"; to: Exclude<PlaceCoresTo, "self" | "creationStone" | "selfOrCreationStone">; count: number | "all" })
 | (PlaceCoresCommon & { from: "void"; to: "reserve"; side: "opponent" | "both"; count: number }) // ボイドから相手のリザーブ／お互いのリザーブへ置く（LM16-07-1）。自分のリザーブだけなら side を書かない従来の形。コアが増えない制限は置かれる側のプレイヤーで見る
 | PlaceCoresGatherAction // replacedFromVoid＝voidCoreFromLife で移動元をボイドからライフへ置換済み（内部用）。downTo＝取り元がこの数になるまで残りすべてを取る（SJ15-07-2。spread と併用時は配分を途中で止められない）。excludeUltimate＝from:["field"] でアルティメットを取り元にしない（Q4877）。maxLife＝to:"life" でライフがこの数になるまでしか置かない（「ライフは最大5まで」Q19217）。countMax＝数えた数の上限（draw と同義）。 // from:"destroyed"＝破壊待機中のイベント対象のスピリットから取る（ownSpiritDestroyed の誘発の中だけ。保護・下限・消滅の判定は通さない。PENDING_STATE。BS22-038）。配列の from／ownSpirits／life／to:"self"／count:"any" は placeCoresGather.ts が処理。gathered 等は内部用。 anyField＝置き先を自分のスピリットとネクサスの両方から選ぶ（同じ個体は2回選ばない）。anySide＝置き先を両陣営のスピリットから持ち主が選ぶ（to:"spirit" 専用。BS01-124。「スピリット1体」に自分・相手の別が無い場合の読み）。spread＝count個を別々の置き先に1個ずつ振り分ける。fillTo＝この数になるまで不足分だけ置く。upTo＝count は上限で0〜count の好きな数（2026-09-28 ユーザー決定）。spreadRemaining／spreadChosen／excludeIds／upToTargetId は内部用。noOwnBurst＝このアクションで自分のライフが減っても、その減少をきっかけに自分のバーストは発動を聞かない（BS21_PLAN §3 N14）
 | ({ type: "removeCores"; picked?: Runtime<PickedTargets>; pierce?: Pierce; suppressVanishedOwnEffects?: true; side?: "opponent" | "own" | "any" | "both"; from: ("spirit" | "nexus" | "grandwalker" | "field" | "reserve" | "trash" | "life")[]; to?: "reserve" | "trash" | "void" | "life"; vanishTo?: "excluded"; target?: "one" | "spread" | "all" | "self" | "event"; targets?: number; filter?: TargetFilter; anyMax?: number; countCounter?: EffectCounter; countMax?: number; targetsCounter?: EffectCounter; leaveAtLeast?: number; downTo?: number | "equalize"; chooser?: "owner"; declareBeforeRedirect?: true; spreadPlan?: Runtime<Record<string, number>>; spreadExec?: Runtime<{ id: string; count: number }[]>; spreadRemaining?: Runtime<number>; spreadBodiesUsed?: Runtime<string[]>; spreadPicked?: Runtime<Record<string, number>>; emptiedSoFar?: Runtime<number>; vanishedSoFar?: Runtime<string[]>; movedSoulCoreToTrashSoFar?: Runtime<boolean>; excludeIds?: Runtime<string[]>; reserveOnly?: true; kyokaSettled?: Runtime<true>; soulChoiceTarget?: Runtime<string>; soulAnswers?: Runtime<Record<string, boolean>>; floorPayTarget?: Runtime<string>; floorPayAnswers?: Runtime<Record<string, boolean | "paid">>; floorPayRevealPick?: Runtime<true>; vanishPayTarget?: Runtime<string>; vanishPayAnswers?: Runtime<Record<string, number>>; vanishPaySoulAnswers?: Runtime<Record<string, boolean>>; lifeAsEffect?: Runtime<true>; extraCoreRemoveBonus?: Runtime<number>; coreRemoveBonusAsked?: Runtime<string[]>; coreRemoveBonusAsking?: Runtime<{ cardId: string; effectId: string; key: string; amount: number }>; recordMovedTargets?: true; soulCore?: { exclude: true } | { nonSoulTo: "reserve" | "trash" | "void" }; movedTargetsSoFar?: Runtime<string[]>; tegamotoGuardDecided?: Runtime<true>; lifeGuardUsedExcludeRecordIds?: Runtime<number[]>; lifeGuardCap?: Runtime<number>; lifeTriggersByCaller?: Runtime<true>; taxSource?: Runtime<{ colors: Color[]; type: CardType }>; coreRedirect?: Runtime<CoreRemoveRedirectProgress>; repeatPaid?: Runtime<number>; repeatPayPlan?: Runtime<Record<string, number>>; repeatPayRemaining?: Runtime<number>; repeatPayApplied?: Runtime<true>; lifeGainReplaceDeclinedIds?: Runtime<string[]> } & ({ count: "all"; minCount?: number } | { count: number | "toLowerLevel" | "toSelfCores" | "any"; minCount?: never }) & ({ repeatByGrandwalkerPay: { pick: { side: "own"; onlyColor: Color[] }; to: "void"; max: number; share: "spread" }; side: "opponent"; from: ["spirit"]; to: "reserve"; target: "spread"; count: number; countCounter?: never; targetsCounter?: never; downTo?: never; targets?: never; declareBeforeRedirect?: never; anyMax?: never; leaveAtLeast?: never; chooser?: never } | { repeatByGrandwalkerPay?: never })) // lifeTriggersByCaller は内部用（lifeDamageReplace の置き換え先。ライフ減少の誘発は呼び出し側の settle がアタックとして発火するので、ここでは発火しない。#1886）。declareBeforeRedirect＝配分を宣言してから場の分だけ付け替え確認を挟む（Q19433）。spreadPlan/spreadExec は内部用 // soulChoiceTarget＝[ソウルコア]を含めるかを持ち主に聞いている個体、soulAnswers＝個体ごとの答え（どちらも再入用の内部欄）。floorPayTarget/floorPayAnswers は coreFloorByPay の確認の答え（"paid"＝見せるコストの支払い済み）。soulAnswers と同じ再入用の内部欄。floorPayRevealPick＝見せる手札を選ぶ選択待ち // vanishPayTarget/vanishPayAnswers は vanishSaveByPay（BS24-038）の確認（置くコアの数。0＝消滅）の答え。同じ再入用の内部欄 // lifeAsEffect は内部用（count:"any" で選んだ自分のライフ置きはコストでなく効果として置く。resolveAny が立て、resolveLife が原因 "effect" で記録する。BS29-X08） // kyokaSettled は内部用（【強化】の加算対象でない内部派生。keywords/kyoka.ts）。 // reserveOnly＝「リザーブのコアN個を〜」の字義どおり、リザーブだけから払う（「Nコスト支払う」はフィールドのコアでも払えるのでそれと区別する。pay.ts の isReserveToll が外す）。コアを「取り除く」器（docs/design/CORE_UNIFY_REMOVE.md §3）。spreadRemaining/excludeIds/sideIndex/anyMax/spreadBodiesUsed/spreadPicked（取り元ごとの取った数。選択画面の内訳表示用）は内部用。target:"spread" のとき targets は「選べるスピリットの体数の上限」として resolveSpread が読む（【分散】が書き換えて立てる。Q911。targets が無ければ上限なし＝従来どおり）。count:"any"＝好きなだけ（取り除いた数を lastCores に書く）。to:"life"＝持ち主のライフへ置く。既定は[ソウルコア]を含めない。repeatByGrandwalkerPay＝C-19「創界神ネクサスのコアN個までをボイドに置くことで、1個につきこの効果を1回発揮する」（BSC33-X04・Q12305〜Q12307。支払い個数の宣言と追加回数分の配分を同時指定し、支払いと除去を同時解決。repeatPaid/repeatPayPlan/repeatPayRemaining/repeatPayApplied は内部用）
 | { type: "fireShorai" } // 破壊済み（破壊待機中）のスピリットの【招雷】を発揮する（BS25-070-1）。すでに破壊されているので自己破壊はせず手札からの無償召喚だけ行う。対象は誘発が渡すイベント対象（targetInstanceId）
 | { type: "endBattle" } // 今行っているバトルをただちに終了（BP比較・ライフダメージなし。バトル外はno-op）
 | { type: "swapBattler" } // バトルしている自分のスピリット1体を、疲労状態の自分のスピリット1体と入れ替える（テレポートチェンジ。バトル外・使用者がバトル非参加・疲労スピリット不在はno-op）
 | ({ type: "lifeCrush"; upTo?: true; kaihouVoid?: "tenkaihou" | "yamikaihou"; upToChosen?: Runtime<number>; countCounter?: EffectCounter; countMax?: number; neverZero?: true; ifNotReduced?: EffectAction; soulChoiceTarget?: Runtime<string>; tegamotoGuardDecided?: Runtime<true>; lifeGuardUsedExcludeRecordIds?: Runtime<number[]>; lifeGuardCap?: Runtime<number>; keywordResolvedRecord?: Runtime<KeywordResolvedRecord> } & ({ count: number; declared?: never } | { declared: "match"; count?: never }) & ({ dest: "reserve" | "trash" | "void"; soulCoreOnly?: never } | { dest: "reserve" | "trash"; soulCoreOnly: true })) // upTo＝countは上限（対話では0〜上限から選択、非対話・AIは上限。CB02-XX01-3）。upToChosenは内部用。相手のライフのコアcount個を相手のリザーブへ。dest:"trash"は相手のトラッシュ（再利用されないぶんリソースが減る）、"void"はゲームから取り除く。soulCoreOnly:true は相手のライフの[ソウルコア]だけを対象にする（ボイドには置けないため dest:"void" は不可。無ければ不発）。neverZero＝**この効果によっては**相手のライフを0にしない（下限1。このアクション自身だけの下限）。ifNotReduced＝相手のライフが減らなかったときに解決するアクション（【砲撃】BS37-X01）。ライフ0以下で勝敗決定
 | { type: "randomOpponentHandMagicDiscard" } // 内容を見ないで（＝ランダムに）選び、マジックカードならトラッシュへ、それ以外は手札に残す（誰も選ばないので決定的簡略化はしない。SEMANTICS_AUDIT.md §3.14）。手札0枚なら不発
 | { type: "endAttackStepAfterBattle"; excludeCombined?: true; cond?: IfCond; alsoOutsideBattle?: true; taxNegateCheckedIds?: Runtime<string[]>} // バトル外はno-op（alsoOutsideBattle で終了。Q22606）。excludeCombined＝合体スピリットのバトルでは不発。cond＝バトル終了時に if と同じ条件型で判定（F17。BS23-081・BSC16-037）。taxNegateCheckedIds は actionTaxNegate の確認済み発生源（内部用）
 | { type: "remainOnFieldSelf"; rested: boolean | "keep" } // 発生源（self）がいま破壊待機中なら破壊を取り消してフィールドに残る（rested＝疲労状態で残す。"keep"＝同じ状態で残す。BSC28-022）。破壊待機でなければ何もしない。『破壊時』効果の中で、直前のアクションの結果を見てから使う（BS20-X02）
 | { type: "destroyBlockerAfterBattle" } // 現在のバトルのブロッカーを**バトル終了後**（＞７。【呪撃】と同じ位置）に破壊する予約を立てる（BattleState.endBattleDestroy）。
 // self は発生源自身（fieldEvent 側で selfMode:"source" を指定する）。コアが足りない／バトルがない／ブロッカーがいないときは不発（ログのみ）。
 // **支払いでレベルが下がっても予約は残る**（発揮はコストを払った時点で成立している。2026-08-16 ユーザー確認）。
 // 破壊そのものは通常の destroy 経路で解決するので、装甲・効果耐性は**バトル終了後のその時点**で判定される




 // 自分のトラッシュのスピリットカードを手札に戻す。costBudget＝countを無視し、コスト合計がbudget以下で好きなだけ（コスト最大から貪欲に選ぶ決定的簡略化）。anyCardType＝カード種別を問わない。vanillaFilter＝効果の記述を持たないカードのみ（isVanillaCard）。bravesOnly＝ブレイヴカードだけ（includeBravesの「両方」とは別軸）。colorFilter は静的なcolorsで判定。costSkipDraw＝そのドローステップのドローを支払いに使う（実際に戻せたときだけ GameState.drawStepSkipped を立てる）。keywordFilter は静的に持つエントリで判定、keywordFilterAny は OR。thenDestroyIfFamily＝戻したカードがその系統（配列＝OR）を持つときだけ続けて maxBp以下の相手スピリット1体を破壊。自動選択は末尾＝新しい方から（本来は選択の簡略化）。all＝countを無視しfamilyFilter該当カードすべて
 | { type: "settleDerived"; separateAfterCommit?: Runtime<boolean>} // その時点までに効果の中で待機に入った破壊・消滅の列を解決して確定する（「この効果発揮後」の区切り）。通常は効果の出口が自動で行うので、データには「この効果発揮後」の位置にだけ書く。separateAfterCommit は出口から積んだフレームだけが立て、列の確定の直後に合体条件・合体数上限の分離を行う（#885）
 | { type: "uTrigger"; count: number; hitOncePerGameByName?: true; oncePerGameName?: Runtime<string>; oncePerGameOwner?: Runtime<PlayerId>; hit: EffectAction[]; hitBonus?: { need: number | "all"; pick?: CardPick; actions: EffectAction[] }[]; xu?: EffectAction[]; progress?: Runtime<UTriggerProgress>; uTriggerRepeatCount?: Runtime<number>; xuOuterStartedWaiting?: Runtime<boolean>} // 【Uトリガー】。相手のデッキ上 count 枚をトラッシュへ置き、置いた札ごとにヒット／ガード／ミスを決める（デッキ破棄ではない。C2）。hit はヒットあり、hitBonus の need はヒット枚数（"all"＝count 枚すべて）で発揮。xu は段6b。hitOncePerGameByName＝ヒット効果をゲーム中に同名で1回だけ発揮する（BS28-065。Q19291：反転しても発揮したものとして数える。ガード・不ヒット・場離れは数えない）。oncePerGameName／oncePerGameOwner は借りた Uトリガー用（BS30-058-3）：記録する名前と持ち主を、発生源（ホスト）ではなく借り元のカード名・持ち主にする。省略時は発生源のカード名・解決者の持ち主。uTriggerRepeatCount＝追加発揮（BS29-X06-4）で済ませた回数。uTriggerStart は progress を作り直すので、回数は progress ではなく action 側に持つ。xuOuterStartedWaiting＝段6で積む入れ子の Uトリガーだけに付け、外側の Uトリガーが始まった時点で発生源がトラッシュ待機だったかを運ぶ（SD28-009-4。カードデータには書かない）
 | { type: "skipHostUTrigger" } // 【Uトリガーを発揮させないこと】をコストにする（BS29-055-3・059-3。N2）。発生源は合体中のブレイヴ（self）で、ホストの待機中の Uトリガーフレームを1つ取り除くのが支払い。pay の cost にだけ書く
 | { type: "loseGame"; side: "opponent" | "own" } // 効果で敗北させる（相手は負けたことになる）。side は効果の持ち主から見た負ける側
 | { type: "restartGame" } // お互いのカードすべてをデッキへ戻して切り直し、1ターン目からゲームを再開する（PB13-05）。ゲーム中に1回だけで、2回目以降は何もしない。除外ゾーンとライフは残る
 | { type: "repeatCombinedAttackMarker" } // 何もしない目印。同じ個体が合体中のブレイヴの『合体アタック時』効果の後に「もう1度」を聞く（BS22-009）。実体は fireAgain への包み込み（combinedAttackRepeat.ts）
 | { type: "borrowTrashSummonEffect"; nameExcludes?: string; chosenCardIndex?: Runtime<number>} // 自分のトラッシュのスピリットカード1枚の『召喚時』効果1つを、発生源の効果として発揮する（BS22-045）。chosenCardIndex は選択の再入用
 | { type: "repeatBurstEffect" } // 直前に自分が発動したバースト（GameState.lastBurstActivated）のアクションをもう1度解決する。対象は選び直す（P072。Q17811〜Q17813）。pay の then に置くと、選べる対象が無いときは疲労などのコストも払わない
 | { type: "peekOpponentBurst"; then?: EffectAction[] } // 効果の持ち主だけが見る（盤面は変わらない）。PlayerState.peekedOpponentBurstCardId に控える。バーストが無ければ不発。then＝見たカードの色を絞り込みへ束縛して解決する続き（F1012-18・CB10-065。効果を受けないバーストは公開のみで見たことにならず、then は発揮しない：Q13940）
 | { type: "peekOpponentHand"; count: 1 | "all" } // 1＝相手の手札1枚を**内容を見ないで選び**（ランダム。SEMANTICS_AUDIT.md §3.14）、その内容だけを見る。"all"＝手札すべてを見る。PlayerState.peekedOpponentCardIds に積み、持ち主の PlayerView にだけ返す
| { type: "peekOpponentDeckTop" } // 相手のデッキの1番上の内容だけを見る（盤面は変わらない。BS26-021）。PlayerState.peekedOpponentDeckTop に控え、持ち主の PlayerView にだけ返す
 | { type: "flipDeckTop"; side?: "own" | "opponent" | "any" } // 自分／相手のデッキの1番上のカードをひっくり返す（表↔裏。N7・BS33-045。side:"any"は持ち主が選ぶ）
 | { type: "peekOwnDeckTop"; count: number; takeToHand: number; pick?: CardPick; revealToTake?: true; stage?: Runtime<"take" | "bottom" | "top">; taken?: Runtime<number[]>; bottom?: Runtime<number[]>} // 自分のデッキ上を自分だけが見て、takeToHand 枚を手札に加え（0＝加えない。pick 指定時は条件一致カードのみ、revealToTake:true は相手に見せることで手札に加える・見せずに戻すことも選べる：C16A-1 CB16-001 Q14544）、残りを下／上へ振り分ける（BS33-064。Q22701。位置だけ運ぶ）
 // all＝countを無視し、各自の手札すべて（枚数は各自バラバラ。count自体は0を置く）
 // countCounter指定時はcountを無視し、EffectCounterの値を破棄枚数として使う（0ならログのみ）
 | { type: "renjin"; levels?: number[] } // 【連刃】（BS31-X01-3 の pay の then）：このバトルに2体ブロックの義務を立てる（BattleState.renjin）。指定アタックと競合したら後から発揮した方が残る（Q943）。levels 指定時は義務判定で発生源の現在Lvと照らす（Q18673：Lv低下で一時無効・復帰で再有効）
 | { type: "treatAsUnblocked"; when?: "blockerLevel1" | "levelAtLeastBlocker" | { blockerMaxBp: number } | { blockerMaxLevel: number } | { blockerMinCost: number } | { blockerBpBelowSelf: true }; attackerSideOnly?: true } // このバトルの解決で、when を満たせば BP を比べずブロックされなかったものとして扱う（when を省くと無条件）。blockerBpBelowSelf＝ブロッカーの実効BPが発生源（このスピリット）の実効BPより低いとき。attackerSideOnly＝使用者が現在のバトルのアタッカー側（state.battle.attackerPid === ctx.owner）のときだけ記録する（BS34-047-2）
 // 継続効果を期間つきで置く（ACTION_VOCABULARY §3）。対象は相手のスピリット、選ぶのは発生源の持ち主。
 // 内容をすべて既に持つ個体は候補にしない。all:true は個体を選ばず「条件に合うものすべて」をルールとして置く
 // （解決後に場に出たスピリットにも効く。いまは期間 turn だけ）。side と内容 bp は all のときだけ
 // target:"self" は「このスピリット自身をBP+」（旧 selfBuff 相当）：対象は常に発生源自身で、filter/side/count/targetInstanceIdは見ない
// target:"lastBuffed" は「そのスピリット」：直前の timedEffect が BP を上げた個体（state.lastBpBuffTargetId）に BP を足す。その個体が場にいなければ何もしない。content は bp のみ
 | { type: "timedEffect"; content: TimedContent[]; duration: "game" | "turn" | "battle" | "nextRefresh" | "nextOpponentRefreshEnd" | "nextOpponentAttackStep" | "nextOpponentEndStep" | "nextOwnEndStep" | "nextOwnStart" | "nextOwnMainStep" | "nextOpponentStart" | "nextOpponentTurn" | "step" | "firstAttack" | "firstAttackBattle" | "beforeBlock" | "effect"; pierce?: Pierce; colorOptional?: true; count?: number | "any"; anyMax?: number; choosing?: true; chosenIds?: Runtime<string[]>; countCounter?: EffectCounter; filter?: TargetFilter; grandwalkerTarget?: GrandwalkerPick; all?: true; side?: "own" | "both" | "opponent"; target?: "self" | "braveHost" | "lastBuffed" | "lastTargets" | "nextAttack" | "event" | "battleAttacker"; eventTargetInstanceId?: Runtime<string>; kyokaSettled?: Runtime<true>; picked?: Runtime<PickedTargets>; whileEntry?: true | { sourceInstanceId: string; effectId: string; slot?: number; copyKey?: string }; whileTargetMatches?: ResolvedTargetFilter; whileCondition?: AuraCondition; endsOnCardSwap?: true } // endsOnCardSwap＝F51-6（Q8050）：期間の書かれていない効果。《煌臨》・入れ替わりで cardId が差し替わった時点で消える。whileTargetMatches・whileCondition は TimedRecord の同名の欄（whileCondition＝条件が成り立つ間だけ効く。BSC18-032-3）。whileEntry: true は宣言時の処理に続く BP+・シンボル追加（アタック時の期間の書いていない効果）の印。誘発の発火側（triggers.ts・fieldEventTriggers.ts の entryBinding）が発生源とエントリ id に束縛し直し、記録はそのエントリが有効な間だけ効く。slot はエントリの中のどの手か（#888：同じエントリの別の手は別の記録として重ね、同じ手の再発火は重複除去で重ねない）。kyokaSettled は内部用（【強化】の負のBP加算の判断済み。keywords/kyoka.ts）。target:"event"＝解決中の出来事の主語（BS29-080-1。選ばない）。主語は ctx.targetInstanceId ではなく eventTargetInstanceId で運ぶ（ctx.resolve は targetInstanceId を引き継がないため、if の中に入ると落ちる。counterHitCost.ts の withEventTarget が解決時に印を付ける）side:"opponent"＝相手の陣営が対象（BS26-060・BS27-067・BS27-082・BS29-X01 など。placeBp の自動選択は相手の陣営から選ぶ）
 | { type: "reserveSummonTimedEffect"; content: TimedContent[]; duration: "turn" | "battle"; whileCondition?: AuraCondition; endsOnCardSwap?: true } // F0911-27（CB11-002-e2 Q13971・Q13972）：ownKeywordPresented で決めた期間つき効果を続きの召喚アクションへ載せ、場に出た時点でその個体に付ける
 | { type: "markUnblockableByIceWallColorThisTurn" } // 【氷壁】を持つ自分のスピリット1体を指定し、このターンの間、その【氷壁】の色と同じ色の相手のスピリットからブロックされない（指定時点の色で記録。このターン中に【氷壁】が無効化されても保持＝Q25026〜Q25028）
 | { type: "pay"; cost: EffectAction; then: EffectAction; else?: EffectAction; chooser?: "opponent"; thenLevels?: number[]; confirmAtResolve?: true; confirmed?: Runtime<true>; grandwalkerCoresTreatedAsPaid?: Runtime<true>; resolvedKeyword?: Runtime<Keyword>; beforeKeywordPayDone?: Runtime<true>; presentedCardId?: Runtime<string>; presentedDone?: Runtime<true>; presentedSummonGrants?: Runtime<PresentedSummonGrant[]>; tax?: Runtime<{ source: string; target: string; phrase: string; verb: { prompt: string; accept: string } }>; costOnly?: true; bindSourceAtActivation?: true; onceRevert?: Runtime<{ instanceId: string; effectId: string; oncePerGameName?: { pid: PlayerId; name: string } }>; eventTargetId?: Runtime<string>; limitByKeyword?: "kyoshu" | "daikyoshu" | "chokyoshu"; oncePerTurn?: true; paidChoosing?: Runtime<true>; kyoshuPayVia?: Runtime<"nexus" | { instanceId: string; effectId: string } | { pickLabel: string }>; soulDrivePayVia?: Runtime<"soulCore" | { instanceId: string }>; kaihouPayMode?: Runtime<"asPlaced" | "normal">} // chooser:"opponent"＋else＝相手がコストを払うか選び、払えない・払わないなら else を実行する（FCB07-6・CB07-040 Q13493/Q13494）。thenLevels＝コストを支払った後の発生源のLvがここに含まれないときは払えない（BS34-046-2） // bindSourceAtActivation＝コスト支払い前の発生源のLv・色を then へ束縛する（Q19432） // kyoshuPayVia は内部用（強襲の支払い方の選択結果。pay が写しに載せて運ぶ。BS32-051-2。pickLabel は「文言は選んだが、発生源自身を対象にする付与が複数あるので発生源の選択待ち」の印で、答えが来たら instanceId/effectId に置き換える。#1207 差し戻し1） // oncePerTurn＝この発生源・この効果 id でターンに1回まで（BS21_PLAN §2 の5。【強襲】と同じ中身だが【強襲】の回数・【強襲】を参照する効果には数えないので limitByKeyword は使わない） // costOnly＝then が空振りでもコストは払うので then は成立判定しない。「〜することで〜する」の汎用の器（COST_MODEL.md §1）：cost・thenとも書いてある数どおりに解決できるときだけ発揮する。対応typeは actions/pay.ts の PAYABLE_TYPES
 | { type: "chooseOneCost"; options: { label: string; cost: EffectAction }[] } // 複数のコストから払える1つを選んで支払う（F3435-8・BSC34-X01）。払える選択肢だけを表示し、1つしか払えなければ聞かずに払う
 // 手札がdiscardCount枚未満なら不発（部分的な破棄はしない）。破棄は COST_MODEL.md §2どおり interactiveTargets 時は持ち主が1枚ずつ選び、自動選択は手札末尾
 // discardCountは選択の再入をまたいで「残り破棄枚数」を持ち回る（0になった時点でdrawCount枚ドロー）
 | { type: "coreDrainAllOthers"; rewardDraw?: true; opponentCount?: number; soulChoiceTarget?: Runtime<string>; soulAnswers?: Runtime<Record<string, boolean>>; coreRedirect?: Runtime<{ offered: true }> } // 両陣営。この効果で消滅した数ぶんボイドからselfへコアを置く（selfがnullならno-op）。opponentCount＝相手側から取り除く個数（省略時1）。soulChoiceTarget／soulAnswers は再入用の内部欄。coreRedirect はコア除去の指定し直し（BS47-033）の提示済みの印で、再入用の内部欄
 // rewardDraw指定時は、コアをselfへ置く代わりに消滅した数ぶん自分がドローする
 | { type: "negateOwnBlockConstraint" } // 自分のスピリット1体が持つ cantBlock/cantBlockLowerBp を、このターンの間無効化する
 | { type: "negateOpponentEffectsOnOwnOne" } // N10（BSC23-034-2）：自分のスピリット/アルティメット1体を選び、その時点で発揮されている相手の効果（期間つき記録＋継続効果）を、その個体についてだけターン終了まで無効にする
 | { type: "endStepLock"; turns: number; locks: ("attackStep" | "deckMill" | "lifeChargeFromVoidOrReserve" | "summonTrigger")[] } // summonTrigger＝お互いの『このスピリットの召喚時』効果が発揮されない（noSummonTriggerByCostが読む）。turns 回数えるまで両陣営にかける（GameState.endStepLocks）
 | ScheduledAction
 | { type: "negateContinuousMagicByName"; nameIncludes: string } // 相手側が発揮中のendStepLockのうち、発生源カード名にこの文字列を含むものだけを解除する。トラッシュ・手札のカードには何もしない
 | { type: "negateActiveMagicOrAccel"; color: Color; count: number | "all"; side?: "opponent" | "both"; excludeField?: true } // 効果発揮中の指定色の【アクセル】/マジックの効果を無効にする（BS46-030・BS49-XX02。timedEffects／仮想発生源／endStepLocks／battleEndActions／endAttackStepAfterBattle から選ぶ）
 | { type: "negateOneSymbol"; side: "opponent"; kinds: ("spirit" | "grandwalker")[]; duration: "turn"; chosenInstanceId?: Runtime<string> } // F52B-9（BS52-064_B。Q23081〜Q23084）：相手のスピリット/創界神ネクサスが持つシンボル1つを選び、このターンの間ないものとして扱う
 | { type: "lifeCoresBySymbolDiff"; selfBonusCounter?: EffectCounter; dest: "reserve" | "trash" | "void" } // onBlocked（self=アタッカー、targetInstanceId=ブロッカー）で解決。シンボル数の差が正のとき、その数ぶん相手のライフのコアを相手のリザーブへ（dest 指定時は相手のトラッシュ／ボイドへ。lifeCrush.dest へそのまま渡す。BS39-RVX01。内部でlifeCrushへ委譲）。selfBonusCounter＝「この効果でシンボルの数を比べるとき」だけ自分に足すシンボル数（常時のシンボル追加にしない。軽減に効いてしまったため。2026-11-12）
 | { type: "battleLoserCoresToVoid" } // 直前のバトルで破壊された相手のスピリット上のコアすべてを、リザーブでなく**ボイド**へ送る。破壊待機中（コアが乗ったまま）に呼ぶ前提
 | { type: "extraTurnAfterThis"; sameTurn: "once" | "stack"; skipSteps?: ("core" | "main")[]; handCounterChecked?: Runtime<true> } // このターン終了後に追加ターン（GameState.extraTurns）。sameTurn:"stack"=重複可/"once"=同ターン2回目以降不発（BS41-X01）。skipSteps=追加ターンで行えないステップの並び（BS46-X09=["main"]・CB10-011=["core","main"]）。handCounterChecked=手札誘発確認済み
 | { type: "cancelNextExtraTurn" } // 次の追加ターンを1回行えなくする（BS48-040-1）
 | { type: "extraTurnSteps" } // このターンのアタックステップ終了後に、コア・ドロー・リフレッシュ・メイン・アタックの各ステップを1回ずつ行う（GameState.extraTurnStepsPending）。自分のターンでなければ不発
 | { type: "swapOpponentSteps" } // 【煌革命】（BS42-X05）：次の【煌革命】までの間、相手は『リフレッシュステップ』と『アタックステップ』を入れ替えて行う（GameState.swappedStepsPid = opponentOf(owner)。Q6817・Q6818）
 | { type: "extraAttackStep" } // アタックステップとエンドステップを順番にもう1回ずつ行う（GameState.extraAttackStepPending を立てる）。既に立っていれば何もしない
 | { type: "endAttackStep"; onlyOpponentTurn?: boolean; immediate?: true; taxNegateCheckedIds?: Runtime<string[]>} // 今行っているアタックステップの終了フラグを立てる（onlyOpponentTurn=true時は自分のターンなら発動しない）。immediate=true はただちにアタックステップを終了（解決待ち・バトル解決・バトル終了時を飛ばしてターン終了へ。BSC35-XXA01・Q12448）。taxNegateCheckedIds は actionTaxNegate の確認済み発生源（内部用）
 | { type: "endCurrentStep"; then: EffectAction; taxNegateCheckedIds?: Runtime<string[]> } // ただちに現在のステップを終了させる（【ゼロカウンター】#2147）。解決待ちの効果を捨て、then（この効果発揮後）を解決してから次のステップへ進む。アタックステップを終了できない効果があるときは then も発揮しない（Q29880）
 | { type: "endTurn"; onlyOpponentTurn?: true } // 今のターンを終了させる（onlyOpponentTurn=true 時は自分のターンなら発動しない。BS37-X06 維持神ヴィシューテン）。エンドステップは行わず、派生効果・宣言済みバースト・ドローステップの通常ドローを終えた地点でターンを閉じる（Q6077〜Q6079・Q6081）
 // interactiveTargets では**両プレイヤーが順に**色を選ぶ。選択の進捗は chosenOwn / chosenOpp / awaiting に持たせて再入する
 // （相手に選ばせる段は PendingChoice.actorPid で「選択者＝相手・実行者＝発生源の持ち主」にする）。
 // 自動選択は従来どおり、お互い自分フィールドで最多の色を自動指定する
 | { type: "mutualDestroyChoice"; chosenOwn?: Runtime<string>; chosenOpp?: Runtime<string>; awaiting?: Runtime<"own" | "opponent">; keywordExclude?: Keyword; eachOwn?: true } // keywordExclude＝そのキーワードを持たないスピリットだけが候補（一時付与・継続付与も見る）。destroyAllExceptChosenColorsと同じ二段階choice：発生源の持ち主→相手の順にフィールド（両陣営どちらでも可）から1体を指定し、2体（重複可）をそれぞれ破壊する。進捗はchosenOwn/chosenOpp/awaiting。自動選択は各プレイヤーが相手フィールドの実効BP最大（決定的簡略化）
 | { type: "mutualKeepChoice"; chosenOwn?: Runtime<string>; chosenOpp?: Runtime<string>; awaiting?: Runtime<"own" | "opponent">} // mutualDestroyChoiceの否定版：各自は**自分の**フィールドから1体を指定し、その2体を除く両陣営のスピリットすべてを破壊する。破壊待機中のself自身は候補に含めない。自動選択は各自の実効BP最大（決定的簡略化）
 | { type: "destroyAllExceptOpponentChosenAndSelf"; chosenOpp?: Runtime<string>; awaiting?: Runtime<"opponent"> } // C15A-12（CB15-019(B)）：相手のスピリット1体を相手が指定（0体なら指定なしで続行：Q14411）し、そのスピリットとこのスピリット以外のスピリットすべてを破壊する
 | UsedMagicDestAction
 | { type: "magicMirrorRepeat" } // 相手が直前に使用したマジックの効果を自分が使用したものとして解決し直す（対象・コストは無償の再現。GameState.lastMagicCast。相手の使用でなければ不発。[マジックミラー]自身は対象にできない＝連鎖ミラー防止）
 | { type: "magicFreeUseFromHandOrTegamoto"; colorFilter?: Color; familyFilter?: FamilyFilter; typeTag?: string; handOnly?: true; alsoKourinOrigins?: true; chooseTiming?: "mainOrFlash"; allowBurstInsteadOfFlash?: true; maxCost?: number; repeatOptional?: true; then?: EffectAction; flashTaxPaid?: Runtime<true>; flashTaxPicked?: Runtime<{ zone: "hand" | "tegamoto" | "kourinOrigin"; cardId: string; timing: "main" | "flash"; asBurst: boolean }> } // 手札/手元（handOnly:true 時は手札のみ、alsoKourinOrigins:true 時はこのスピリットの煌臨元カードも含む）のマジック1枚を無償使用（BS36-043・Q5914・BS29-X01・F3435-12 BSC34-X05）。chooseTiming:"mainOrFlash" 時はバトル中かに関わらずメイン/フラッシュ効果1つを選んで使用できる maxCost＝使用できるマジックのコスト上限、repeatOptional＝効果発揮後に同じフラッシュ効果をもう1度だけ任意発揮（F55B-7・BS55-056・Q8677）、then＝使用した効果の発揮後に実行する後続アクション（F49-21・BS49-055-1）
 | { type: "magicFreeUseFromTrash"; pick: CardPick; timing: "flash"; optional: boolean; thenReturnToHand?: true; flashTaxPaid?: Runtime<true>; flashTaxCardId?: Runtime<string> } // F55B-4（BS55-050・Q8667）：自分のトラッシュの条件に合うマジック1枚のフラッシュ効果をコストを支払わずにただちに使用する（使用後はトラッシュに置く。thenReturnToHand＝C17A-9 CB17-045(A)：発揮後にトラッシュまたは入れ替え先のフィールドから手札に戻す）
 | { type: "useMagicFromHand"; pay: "cost"; timing: "flash"; then?: EffectAction; flashTaxPaid?: Runtime<true>; flashTaxCardId?: Runtime<string> } // 手札のマジックカード1枚のフラッシュ効果をコストを支払って使用し、発揮後に then を実行する（F5253-21・BS52-RV005。Q8255・Q8256）
 | ({ type: "invokeFieldMagicEffect"; filter: CardPick; flashTaxPaid?: Runtime<true>; flashTaxPicked?: Runtime<{ instanceId?: string; cardId: string; choiceLabel: string }> } & (
     | { source: "fieldMagic"; thenMayReturnToHand?: true }
     | { source: "revealed"; restTo: "hand" }
 )) // F48-10（BS48-056）・F1012-24（CB10-073-2）：source:"fieldMagic" は自分のフィールドのマジック1枚、source:"revealed" はオープン中のマジック1枚のメイン/フラッシュ効果1つをコストを支払わずに発揮できる（使用ではない）。source:"revealed" は発揮するかを選んだあと restTo へ残ったカードを移動し、この効果解決直後に選んだ効果を発揮する（Q23816）
 | { type: "designateTegamotoCard"; side: "own" | "opponent" } // F1012-29（CB12-011-2）：手元にある表向きカード1枚を動かさずに指定し、lastMoved に載せる（直後の maxCostAsLast 等がコストを読む）
 | { type: "fireMagicFlashFromTegamoto"; cost: number; flashTaxPaid?: Runtime<true>; flashTaxCardId?: Runtime<string> } // 手元の印刷コストが cost と一致しフラッシュ効果を持つマジック1枚の、最初のフラッシュ効果の action を発生源（合体先アルティメット）の効果として直接解決する（BS29-062-3・N5）。「使用」ではない：カードは手元に残し、コストを支払わず、recordMagicUse・useMagicByEffect・effectMagicUseDenial・applyBunsan を通らない（Q20477〜Q20479）。候補0なら不発。非対話は先頭の候補（全てコスト一致なので決定的）
 | { type: "returnLastUsedMagicToHand"; dest: "hand" | "deckBottom"; explicitCardId?: string } // 直前に自分が使用したマジック（GameState.lastMagicUsed）を dest（手札／デッキの下）に戻す。使用中なら行き先を書き換え、トラッシュにあればトラッシュから戻す。ownMagicUsed の中で使う＝効果発揮後に戻る（タイミングはバトル終了時ではない。2026-10-11 ユーザー確認）。explicitCardId＝遅延解決（atBattleEnd）のときの予約元のカードを指定し、間に別のマジックを使われてもこのカードを戻す（BS24-103）
 | ({ type: "treatOwnNexusesAsSpiritsThisTurn"; cost: number; family: string[]; levels: LevelDef[] } & ({ minCores: number; target?: never } | { target: "self"; minCores?: never })) // 自分のネクサスを、このターンの間スピリットとして扱う（minCores＝コアが minCores 個以上置かれた自分のネクサスすべて、target:"self"＝このネクサス自身のみ。必須の区別）。field.nexusesからfield.spiritsへ**同じインスタンスのまま**移し、asSpiritThisTurn で cost/family/levels を上書き。ターン終了時に PhaseManager.endTurn が生き残りを戻す（破壊された個体はトラッシュに残る）
 | { type: "swapCombinedHost" } // BS36-020（N3）：このスピリット（self）と自分の合体スピリット1体の合体元を入れ替える。ブレイヴの合体先を self へ付け替え、コア・疲労状態は各スピリットに残す。合体条件を満たすブレイヴだけが対象。異魔神ブレイヴは交換した片側の合体元だけを入れ替える（CONFIRMED_RULES 2026-12-20）
 | { type: "borrowOpponentAttackEffect"; confirmed?: Runtime<true>; borrowInstanceId?: Runtime<string>;} // BSC24-032-2：相手スピリット1体の『このスピリットのアタック時』効果1つを、このスピリットの効果として発揮する。資格は参照元の現在Lv・合体していないこと・『アタック/ブロック時』でないことで判定し、選んだ参照元と効果idを引数で運ぶ
 | { type: "borrowCombinedAttackEffect"; confirmed?: Runtime<true>; borrowInstanceId?: Runtime<string>} // 再入専用：借りる元のカード（選んだ後に「どの効果を借りるか」を聞き直すとき、その答えと一緒に戻すため）。合体スピリットのブレイヴ（発生源自身を含む）が持つ『合体アタック時』（onAttack whileCombined:true）効果を1つ選び、発生源自身（self＝合体スピリット。BRAVE.md §12）の効果として発揮する。レベル判定もself基準。同じ個体の借りるエントリ（triggered と指定アタック constraint）は effects の順にすべて発揮する（2026-11-16 ユーザー確認。#583）
 | { type: "borrowUTrigger"; borrowInstanceId?: Runtime<string>} // 再入専用：選んだ借り先の個体（1枚に借りられるエントリが2つ以上あるとき、「どのエントリか」の選択の再入で運ぶ。カード選択の再入は targetInstanceId）。このアルティメット以外のお互いのアルティメットの『アタック時』Uトリガー1つを、発生源（合体アルティメット）のUトリガーとして発揮する（BS30-058-3。Q20502〜Q20509）。Lv・【合体時】などの条件は借り元の個体で判定する。バトル時のエントリは合体アタック時に選んでその場で発揮する（TIMING_CHART §1.9。遅らせない）。XUだけのエントリは借りられない（Q20506）。ヒット判定は発生源（ホスト）のコストで行う（Q20502）
 | { type: "directAttack"; picked?: Runtime<PickedTargets>; constraint: Extract<ConstraintDef, { type: "canDirectAttack" }>; condition?: AuraCondition; optional?: true; allowRedesignate?: true; designatedId?: Runtime<string>; confirmed?: Runtime<true>; then?: EffectAction[]; uTriggerHit?: Runtime<true>; maxTargets?: number; allowRested?: true; kinds?: ("spirit" | "ultimate")[]; minLevel?: number; battleOpponentLeftEffectId?: string; chosenIds?: Runtime<string[]>;} // アタック中に効果の解決の途中で指定アタックの相手を立てる（イリテバンが借りた指定。2026-11-16 ユーザー確認。#583）。optional＝指定は強制で「そのスピリットにアタックできる」の確認だけ任意（Q19704・Q19706・Q19707）。allowRedesignate＝既に別の効果で指定先が立っていても指定し直せる（【走破】の重複発揮 Q16805）。designatedId/confirmed/chosenIds/designatedIds は実行時専用。maxTargets/allowRested/kinds/minLevel/battleOpponentLeftEffectId＝複数体指定やアルティメット・疲労指定・Lv維持条件・バトル相手離脱誘発（真・連刃 BS34-X01 等）。then＝指定した後に続ける効果で、指定した個体は subjectFilter.instanceIds に書き換えて入る。カードデータでは「この効果発揮後、〜を指定し、アタックできる」等だけに使い、ほかの指定アタックは constraint canDirectAttack で書く（2026-11-20 ユーザー決定。LM13-01）。【連鎖】などの条件は指定を立てる時点で判定する（2026-11-16 ユーザー指示）。uTriggerHit＝段4 で付けた Uトリガーのヒット効果の印（BS29-002-2。targetKindsGrant の uTriggerHitOnly が読む）
 | RemoveOneOfAnyTypeAction
 | { type: "destructionCoresToOwnSpirit" } // 破壊時：selfが破壊直前に置いていたコア数（coresAtDestruction）ぶんを、リザーブから自分の実効BP最大のスピリットへ移す（destroySpiritがリザーブへ移した分の付け替え。対象がいなければリザーブに残る。決定的簡略化）
 // targetInstanceIdが見つからなければ不発（ログのみ）
 | { type: "reviveLastDestroyedNexus"; coreCost?: number; costFrom?: "ownFieldOrReserve" } // costFrom:"ownFieldOrReserve"＝コストをself上ではなく自分のフィールド/リザーブのコアから払う（リザーブ優先）。coreCost省略時はself上のコアすべて。コア不足なら不発。GameState.lastDestroyedNexus をトラッシュから戻す
 | { type: "negateLifeDamageFromTarget"; picked?: Runtime<PickedTargets>; choosing?: Runtime<true>; chosenIds?: Runtime<string[]>; count?: number; cap?: number; filter?: TargetFilter; includeEffects?: true } // count 指定時は重複しない count 体まで指定する（F5253-39・BS53-073）。cap 指定時は「減らない」ではなく「このターン、それから合計capしか減らされない」（lifeCap。filter で相手のスピリットを絞る）。対象のアタックでは、このターン自分のライフが減らない（CardInstance.lifeDamageNegatedFor）。includeEffects＝対象のスピリットの**効果**によるライフ減少（lifeCrush 等）も減らない（BS19-106「アタック/効果によって」）。対話中は対象を持ち主が選び、非対話はBP最大の相手
 | { type: "returnToHandEachHeavyArmorColor"; remainingColors?: Runtime<Color[]>} // selfが**その時点で実際に持つ【重装甲】の色**（静的keyword＋heavyArmorColorsGranted。hasHeavyArmorAgainstと同じ元データ）ごとに、
 // その色を持つ相手のスピリット1体ずつを手札に戻す（色が無ければ何もしない。多色1体で複数の色枠を埋めない＝色ごとに独立した対象選択）。
 // remainingColorsは選択待ちで中断したときの**残り色の再開用内部専用**。destroyOnePerCost.costsの再開と同型）
 // 1個ぶんの実処理は coreRemove count:1 に委譲する（装甲・効果耐性・維持コア割れの消滅・leaveAtLeast の判定を1箇所に保つため）。
 // dest:"void" 指定時はリザーブでなくボイドへ。leaveAtLeast 指定時は、どの1体もその数を下回るところまでは取れない
 // （「この効果で〜コアを0個にはできない」＝leaveAtLeast:1。
 // この制限は**その『』ブロックの中だけ**に効く。docs/design/CONJUNCTION.md「効果ブロック（『』）の範囲」）。
 // chooserIsTarget 指定時は、**コアを取られる側（相手）が対象を選ぶ**（「**相手は**、相手のスピリット上のコア3個を〜置く」。
 // 解決は発生源の持ち主の効果として行う＝PendingChoice.actorPid。exhaust.chooserIsTarget と同型。docs/design/CHOOSER_RULES.md）

 // コストごとに独立して選ぶ（同じ個体は二度選べない＝コストが一致する個体は1体につき1回）。
 // 対象がいないコストは飛ばす。interactiveTargets 時はコストごとに選択を出し、非対話では実効BP最大を自動選択
 // 。系統は付与も考慮する（spiritHasFamily）。
 // **発生源自身も数える**（効果文が「このスピリット以外の」と書いていない）。
 // interactiveTargets 時は kind:"option" で系統を選ばせ、非対話では**引ける枚数が多い方**を選ぶ決定的簡略化
 | { type: "sequence"; actions: EffectAction[]; keepScope?: true; passEventTarget?: true; bindCount?: EffectCounter } // bindCount＝解決開始時に1回だけ数え、actions 内の countCounter:"boundCount" へ展開して運ぶ（BS34-009-2） // passEventTarget＝誘発が渡すイベント対象を各アクションにも渡す（既定は渡さない。eventSourceAsTarget の後ろの removeCores target:"event" 用）。keepScope＝記録の枠を新しく作らない（外の「〜したなら」が中の記録を読む）。効果文の「Aする。その後、Bする。」（CONJUNCTION.md）：actionsを常に順番どおり全部解決する。Aが不完全にしか解決できなくてもBは解決する（例：疲労させる対象がいなくてもその後の回復は行う）。選択で中断したら残りは resolveInOrder が再開スタックへ積む
 | { type: "simultaneous"; actions: EffectAction[]; allowOverlapFirstWins?: true; choosing?: Runtime<true>; chosenIds?: Runtime<string[]>; picked?: Runtime<PickedTargets>; memberChosen?: Runtime<string[][]>; choosingMember?: Runtime<number>} // 「Aして、B」＝同時（CONJUNCTION.md）。対象をすべて集めて1回で破壊待機に入れる。書けるのは destroy{all}・destroy{target:"self"}・destroy{side:"own", count:数}・相手側を選ぶ destroy{count:数}（side 省略。BS30-X07-4）・相手のネクサスを選ぶ destroy{nexus:"only", count:数}（BS30-006-1）・if の then の destroyBrave（相手の合体ブレイヴ1つを選ぶ形。BS31-074-1）・if の then の destroy{nexus:"only", count:数}（条件つきで相手のネクサスを選ぶ形。BS31-006-1）・if の then の destroy{all}（条件つきで相手すべてを破壊する形。BS34-058-1）・if の then の相手側を選ぶ destroy{count:数}（条件つきで相手のスピリット/アルティメットを選ぶ形。BS31-022-2・SD29-009-1・010-2）、相手側を選ぶ exhaust{count:数}（filter あり可。BS30-X02-2）＋if の then の timedEffect{side:"own", count:1}（BS33-077）＋自分のスピリットを選ぶ refresh（素・if の then。P15-10-1）、moveCards{from:"hand"|"trash", dest:"summon", count:1}（手札とトラッシュから同時召喚。BS39-X02【神軍】Q6285）、return メンバー（return{to:"deckBottom", leaveCount}・if の then の return{to:"hand"}・return{to:"deckTop"/"deckBottom", count}。Q19172：デッキの下へ戻す体と手札に戻す体を同時に指定する。BS25-X06。上1体＋下1体で相手が1体だけのときは上か下かを使う人が選ぶ。BSC28-X02）、および「先に対象を全部決めて、まとめて解決する」組（draw{count:数}＋destroyGrandwalker{count:数}：ドロー前に破壊対象を指定する。F5253-24・BS52-X09-3・Q29696／removeOneOfAnyType{toDeckBottom}＋destroyGrandwalker{count:数}＋timedEffect{duration:"game"}：戻す対象と破壊する創界神を先に両方指定する。SD56-RV010。組の列挙は simultaneousPickFirstMembers.ts）。choosing／chosenIds・memberChosen／choosingMember は内部用。allowOverlapFirstWins＝段ごとに同じ対象を選べて、前の段の移動先を優先（F52A-7・Q27527）
 | { type: "chooseActionMode"; modes: { label: string; cond?: IfCond; oncePerTurnInstance?: string; oncePerGameInstance?: string; oncePerGameByName?: true; colorless?: true; actions: EffectAction[] }[]; chooser?: "opponent"; viableOnly?: true } // 効果文の「〜する。**または**、〜する」。使用者が modes からどれか1つを選び、その actions を順に解決する。viableOnly＝成立するモードだけ提示（BSC15-X01・BSC16-036・038）。cond＝その枝を選べる条件（満たさない枝は選択肢に出さない。BSC28-CP02-2、Q12090〜Q12092）。oncePerTurnInstance＝この枝を個体ごとターン1回に絞る（SD51-X02 Q17111）。colorless＝この枝の解決中だけ無色の効果として扱う（SD51-X02 Q17110）
 // 選択肢は**常に全部出す**：破壊は「〜することで」ではないので、対象が足りなくても発揮でき、いる分だけ破壊する
 // （2026-08-16 ユーザー確認。docs/design/COST_MODEL.md の「コストではない」側）。
 // interactiveTargets が無い（テスト・自動解決）ときは modes の先頭を選ぶ決定的簡略化
 // pickCountが数値（2以上）のとき「N枚まで」＝1枚ずつ選び、途中でやめられる（BS16-044）。非対話時は
 // matchesPickに合うものを前からN枚まで自動で選ぶ
 | MoveCardsSummonAction
 | MoveCardsKimeraAction
 | RefreshGrandwalkersAction
 | MoveCardsOtherAction // カードを選んで動かす統合の器。from:"fieldMagic"＝場に残るマジック（dest は trash／hand。BSC18-008）。alsoFrom:"trash"＝from:"hand"／"fieldMagic" のときトラッシュからも選ぶ（BS29-062-1。pendingZone は内部用）。combineToEach＝from:"deck" dest:"summon" 専用。filter に合う自分のスピリットそれぞれに別のデッキのブレイヴを1枚ずつ、全員ぶん選んでから同時に直接合体で召喚する（combinePairs は選び途中の組・内部用。ホストごとに「付けない」で飛ばせる＝combineSkipped）。combineIndex は内部用（ブレイヴの合体先の選択待ちからの再開。BRAVE.md §12.6）。from:"deck"＝自分のデッキ全体から選ぶ（選ぶ本人にだけ中身を見せる。PendingChoice.cardIds）。ask＝「〜すべてを〜できる」：動かす前に「発動する」を1回確認する（断れば動かさず次の手順へ。候補0枚なら聞かない。非対話は発動する扱い）。askAll＝from:"revealed"＋count:"all"＋pick の一括召喚の前に、召喚できる候補が1枚以上あるときだけ1回確認する（断れば召喚せず、カードは公開ゾーンに残る。BS28-034）。handDiscardModApplied は内部用（ownHandDiscardMod の減算済みの印。count を直して入り直したあとの再入で二重に引かない）。picked・done・asked は内部用。countCounter＝count×カウンタの値を枚数に。costBudget＝「コスト合計N以下」（大きい順に自動で選ぶ簡略化）。onlyEventCard＝きっかけの破壊で落ちたカードだけ（burst.destroyedAsTarget が targetInstanceId の枠に入れた cardId）。chooserIsTarget＝ゾーンの持ち主が選ぶ（「相手は、相手の手札1枚を〜」）。lastMovedOnly＝直前の動作で動いたカードだけ（同じ cardId は区別しない簡略化）。fromEvent＝from:"trash"限定、その回に破棄されたカード（state.lastDeckMill）だけ。dest の summon/placeNexus/cast は1枚ずつ送ってから残りを選び直す。exact＝upTo と併用し、ちょうど count 枚か0枚（途中でやめたり候補が足りないときは1枚も動かさない）。pay 省略時はコストを支払わない。pay:"cost"＝通常のコスト（リザーブとフィールドのコア）、"fieldCoresOnly"＝フィールドのコアだけ（placeNexus）。summonedBy＝召喚経路の記録（【Fチェンジ】は "fchange"、【操霊】は "soryo"＝selfSummonCost.viaSoryo もこれで判じる）。requireCandidate＝候補が1枚も無ければ起動そのものを断る（RuleValidator）。downTo＝from:"hand" で手札がこの枚数になるまで（count を解いた時点の手札で決める）。手札から dest:"trash" は「破棄する」（手札を破棄できない効果があれば何もしない）。「好きなだけ破棄する」は count:"all"＋upTo。from:"revealed"＝pick を書かず count:"all" で dest がデッキ/トラッシュ/手札なら「残り」（deckTopOrBottom＝上か下かを1回選ぶ。デッキへは戻す順番を選ばせる）、それ以外は選んだカードを1枚ずつ revealApplyOne へ送る。count:1 の自動選択はコスト最大、2以上は前から。lastMoved は書かない：オープンの記録を「オープンしたカードが〜なら」が読むため
 | { type: "removeDeckFromGame" } // 自分のデッキすべてを除外ゾーン（PlayerState.excludedCards。保存則は数える）へ移す。以後どのゾーンにも戻らない
 | { type: "excludeFromGame"; target: "self" } // 発生源自身をゲームから除外する（公開ゾーン excludedCards。破壊・消滅待機中だけ。待機を解いてトラッシュに置かずに除外。F0911-8・CB09-033-2・Q13710・Q13711）
 | { type: "shuffleDeck" } // 自分のデッキをシャッフルする
 | { type: "skipDrawStep" } // このドローステップのドローを行わない（「ドローしないことで」の支払い。step.beforeDraw から呼ぶ）
 | ({ type: "designate"; picked?: Runtime<PickedTargets>; filter?: TargetFilter; count?: number; upTo?: true; add?: true; budget?: { by: "bp" | "cost"; amount: number }; chosen?: Runtime<string[]>; awaiting?: Runtime<true>; choosing?: Runtime<true> } & ({ side: "opponent"; nexus?: "also" } | { side?: "own"; nexus?: never })) // budget＝合計がこの値まで好きなだけ（count は見ない。BSC18-009）。選んだ個体を直前の対象（recordTargets）に書き、後ろの効果は filter.lastTarget で使う。相手側は装甲などの「指定されない」を通す。nexus:"also" は side:"opponent" 専用で通常ネクサスも候補に含める（創界神・創界石は除く）。add＝直前の指定を消さずに足す。chosen／awaiting は内部用
 | { type: "revealOpen"; keyword?: Keyword; declared?: "match"; from?: "ownDeck" | "ownDeckBottom" | "opponentDeck" | "burst"; count?: number; upTo?: true; countCounter?: EffectCounter; countPlus?: EffectCounter; countPer?: { ownColorTotal: Color } | { ownNexuses: true } | { ownSymbols: Color } | { keishoExcluded: true }; countFromSelfLevel?: true; untilMatch?: { pick: CardPick; count: number; max: number | "none"; repeatMax?: number }; repeatDone?: Runtime<number>; repeatAsking?: Runtime<true>; destroySelfIf?: CardPick; keywordResolvedRecord?: Runtime<KeywordResolvedRecord> } // keyword＝どのキーワードの解決中のオープンか（【フレンド】/【増食】のエントリから呼ばれた印。オープンしたカードの openedBy timing:"immediate" をキーワードの選択より先に解決するために運び、修飾 §4.2 も読む。#1563・#1564）。デッキの上からオープンするだけ（from:"ownDeckBottom" は自分のデッキの下から・F3435-16、バーストならバーストをオープン）。公開ゾーン（GameState.revealedCards）に置き、lastMoved に書く。選ぶ・残りを送るのは moveCards from:"revealed"。upTo＝0〜上限の枚数を持ち主が選ぶ（F27。BSC18-024-2。非対話は上限まで開く）。untilMatch.repeatMax＝条件に合うカードが出るたびに続けるか選び、合計 repeatMax 回まで繰り返す（FW1-15・BS48-X01【創聖】Q7742。repeatDone・repeatAsking は内部用）
 | { type: "openBothCompareCost"; then: EffectAction } // お互いのデッキの上1枚をオープンし、印刷コストを比べ、自分の方が以上なら then を解決する（BS29-081-1・N6）。どちらかのデッキが0枚ならオープンも比較も then もなし。開いた2枚は then の解決より先に積んだ再開フレーム（returnOpenedToDeckBottom）でそれぞれのデッキの下へ戻す。then は素の timedEffect（if で包まない。Q914・Q915）で書く
 | { type: "openBothSummon"; pick?: CardPick } // お互いのデッキの上1枚を同時にオープンし、条件（既定はスピリットカード）に合うなら相手・自分の順で持ち主が任意に無償召喚する（P15-19-1・N1）。召喚しない・対象外のカードは持ち主のデッキの下へ戻し、両者の召喚時効果はターンプレイヤーの指定順で解決する（Q17965・Q17966）
 | { type: "grantFamilyChoiceAll"; targetFamily: string } // targetFamily持ちが自分のフィールドにも手札にも1枚もなければ不発。あれば全系統から選び、CardInstance.lentChoiceFamily に載せた仮想発生源を積む（lendSelfThisTurnと同じ貸与。以後は familyGrant の familyFromChoice エントリが継続付与する）
 | { type: "linkNexusCoresChoice"; designated?: Runtime<string>} // 自分のネクサス1つの指定は必須。「同じとして扱うことができる」なので、指定したあと扱うかを確認する（designated＝指定済みのネクサス。2026-11-12 ユーザー確認：「〜できる」は確認式）。扱えばそのネクサスの coresLinkedTo に self の instanceId を設定する（selfがnullなら不発）
 // what の値を1つ指定し、then の中の declared を実際の値に置き換えて解決する（DECLARE_UNIFY）。picked は再開用
 | { type: "replayOpponentSummonEffect"; chosenId?: Runtime<string>} // バーストのきっかけになった相手の『召喚時』効果を、自分のスピリット1体（選ぶ）が発揮したものとして解決する（BURST.md §7.4。BS18-081）。条件・任意はエントリごとには見ない
 | { type: "revealHandCard"; pick?: CardPick } // 自分の手札の条件に合う1枚を移さずに相手へ見せ、lastMoved に載せる（pay の cost に置く。選べる札は pay が then の解決できるものに絞る）
 | { type: "revealHandGroups"; groups: CardPick[]; choosing?: Runtime<true>; chosenIndices?: Runtime<number[]> } // FC1-1
 | { type: "revealOpponentBurst"; then?: EffectAction[] } // 相手のバーストを両者に公開する（セットされたまま。lastMoved に載せるので続きは if { last } と discardOpponentBurst）。peekOpponentBurst は持ち主だけが見る別物。then＝オープンしたカードの色で続きを解決する形（BS29-082）。色は recordScope から読まず、then の中の filter.colorNotInRevealed の印を、開いたカードの色で colorNotIn へ置き換えて運ぶ（設計の原則3）
 | FireEffectAction
 | { type: "fireSoulDrives"; mode: "eachColor"; excludeNames?: string[]; usedColors?: Runtime<Color[]>; awaitingPick?: Runtime<true>} // 他個体の【ソウルドライブ】節を色重複なし・Lv条件あり・コストとタイミング無視で順次発揮させる（Q19439〜Q19441。usedColors・awaitingPick は再開用）
 | { type: "fireSoulDrives"; mode: "pick"; count: number; includeSelf?: true; nameIs?: string; firedCount?: Runtime<number>; awaitingPick?: Runtime<true>} // 自分のアルティメットが持つ【ソウルドライブ】を count 個まで選んで発揮させる（Lv条件あり・タイミングと[ソウルコア]除外条件は無視。includeSelf＝発生源自身も候補。nameIs＝指定カード名のみ候補（BS39-007）。SD36-X02。Q19764〜Q19768。firedCount・awaitingPick は再開用）
 | ({ type: "declare"; optional?: true; fromSide?: "opponent"; minSameName?: number; chooser?: "opponent" | "each"; autoFrom?: { ownTrash: CardPick }; then: EffectAction; picked?: Runtime<Partial<Record<PlayerId, string | number>>> } & (
     | { what: "family"; from?: never; options?: never; range?: never; lead: "ownSpirits" | "ownBraves" }
     | { what: "family"; from: "spirits" | "nexuses"; options?: never; range?: never; lead?: never }
     | { what: "family"; options: (string | number)[]; from?: never; range?: never; lead?: never }
     | { what: "count"; range: { max: number; countCounter: EffectCounter }; options?: never; from?: never; lead?: never }
     | { what: "count"; options: number[]; range?: never; from?: never; lead?: never }
     | { what: "color" | "cost" | "level" | "name" | "cardType"; options?: (string | number)[]; range?: never; from?: "spirits" | "nexuses"; lead?: never }
 ))
 | ({ type: "if"; cond?: IfCond; then: EffectAction; else?: EffectAction; rensa?: true; optional?: true; confirmed?: Runtime<true>; rensaSymbolSnapshot?: Runtime<Partial<Record<SymbolMark, number>>> } & ({ oncePerTurn?: never; onceScope?: never; oncePerGameByName?: never } | { oncePerTurn: string; onceScope?: "name"; oncePerGameByName?: never } | { oncePerGameByName: true; oncePerTurn?: never; onceScope?: never })) // 「〜とき／〜なら」（docs/design/IF_UNIFY.md §5）。oncePerTurn は then の「ターンに1回」の枠名（既定は発生源の個体ごと、onceScope:"name" でプレイヤー・カード名ごと＝BS38-X03-2 のアタック/ブロック共有等。条件を満たさなかった発火では枠を使わない。エントリ全体の oncePerTurn との違い。BS22 X01・X13-01）。oncePerGameByName は then だけの「ゲーム中に1回：同名」（F52B-14・BS52-X01・Q8261）
 | { type: "takeLast"; pick: CardPick; to: "hand" | "summon"; skipOnSummon?: true } // 直前に動いたカード（record.ts）のうち pick に合う最後の1枚を、まだトラッシュにあれば to へ（「その後、トラッシュにあるそのカード」）
 | { type: "grantKeywordToHandCard"; keyword: Keyword; familyFilter?: FamilyFilter; cardType?: "spirit" | "nexus" | "magic"; all?: true } // 自分の手札の条件一致カード1枚に、このターンの間キーワードを付与（PlayerState.tempHandKeywordGrants。自動選択は手札末尾。付与はcardId単位＝同名重複カードにも効く簡略化）。all＝選択を挟まず条件一致する手札カードすべて
 | { type: "markNoRefreshTarget"; picked?: Runtime<PickedTargets>} // 相手の疲労状態のスピリット1体を「回復できない」と指定する。発生源＝selfに noRefreshTargetInstanceId として記録し、**selfが疲労状態で持ち主のフィールドにいる間**だけ効く（PhaseManagerのリフレッシュステップがisRefreshBlockedByMarkで参照）。対象は実効BP最大の1体を自動選択する決定的簡略化（アタック宣言中に発火しうるため pendingChoice を立てない）
 | { type: "toTegamoto"; count: number | "any"; upTo?: number; pick?: CardPick; open?: true; placed?: Runtime<string[]>; awaitingSkip?: Runtime<true>; anyMax?: Runtime<number>} // count:"any"＝好きなだけ（0枚も可）。open＝オープンして相手に提示（Q22703）。手元のカードは置いた効果を問わず手札と同様に使える（2026-11-29 ユーザー）。lastMoved に書く。placed／awaitingSkip／anyMax は内部用（anyMax は pay が後半を解決しきれる数として渡す上限）
 | { type: "toTegamoto"; side: "opponent"; count: number; random: true } // F46-11（BS46-033）：相手の手札を内容を見ないでランダムに相手の手元に置き、置いたカードを recordMoved へ残す（手札耐性を通す）
 | { type: "toTegamoto"; side: "opponent" | "both"; count: "all"; open: true } // C13B-17（CB13-X06 ダブルオーライザー）・C16B-19（CB16-XX01）：相手（またはお互い）の手札すべてをオープンして持ち主の手元に置く（手札耐性があるカードは手札に残る）
 | PayUpToCostTiersAction
 // **置くのを全部済ませてからまとめてドローする**。1枚ごとにドローすると、引いたマジックカードをそのまま次に置けてデッキが尽きるまで回せてしまう（drawPerHandDiscard と同じ不具合。2026-08-10 修正）。
 // interactiveTargets時はcard choice（cardZone:"hand"、optional=スキップ可）を1枚ずつ繰り返し、スキップ・max到達・手札のマジックが尽きた時点でドロー。自動時は該当カードをmax枚まで（未指定なら全部）一括移動して同数ドロー（決定的簡略化）
 // placedSoFar / awaitingSkip は解決の途中経過を持ち回る内部フィールドで、cards.json には書かない
 // **破棄をすべて済ませてからまとめてドローする**。1枚破棄するたびにドローすると、引いたカードをまた破棄できてデッキが尽きるまで回せてしまう（2026-08-10 に実対戦で発覚）。
 // discardedSoFar / awaitingSkip は内部フィールド（awaitingSkip は「スキップされて戻ってきた＝破棄終了」の目印）
 | { type: "lendSelfThisTurn" } // このマジック自身を、このターンの間だけ自分の仮想発生源（PlayerState.turnVirtualInstances）として場に置いたものとして扱う。
 | { type: "targetChoiceLendThisTurn"; filter?: TargetFilter; side?: "own"; sourceCardId?: Runtime<string>} // sourceCardId は内部用（選択待ちから再開するときのマジックのカードID）。 「スピリット1体は」（どちらの陣営でもよい）を選び、このターンの間その1体だけへ効果を貸す。colorChoiceLendThisTurnの対象インスタンス版（CardInstance.lentChoiceInstanceId）
 // 同じカードの他の効果エントリ（levels:null必須）が effectSources() 経由で継続効果として一斉に有効になる（TURN_EFFECT_SOURCES.md §3）
 // **1つのアクションにまとめてあるのが要点**：疲労（コスト）と貸与（効果）を別エントリに分けると確認が2回に割れて「疲労だけして効果が出ない」が起きる（2026-08-10 修正）
 // 既に疲労している場合は支払えないので不発（ログのみ）
 | { type: "lendSelfThisGame" } // 積む先が PlayerState.gameVirtualInstances（消えない）になるだけで、貸与の仕組みは同一
 | { type: "addDrawStepCount"; amount: number; discardAfter?: number; discardMinHand?: number } // F44-21：このドローステップのドロー枚数を +amount 枚する（BS44-083 等。重複可・Q22850）。discardAfter/discardMinHand＝ドロー後の同時破棄（FCB08-18・CB08-X01）
 | { type: "registerTurnDrawBonus"; amount: number; sourceFilter: { family: FamilyFilter; onlyColor: Color }; sourceType: "spirit"; oncePerEffect: true; optional: boolean } // F54A-15（BS54-X03）：このターンの間、条件に合う自分のスピリットの効果ドローを1度だけ（1効果1回）+amount枚できる権利を1つ積む（Q8551・Q8554）
 | { type: "lendSelfThisBattle" } // 積む先が PlayerState.battleVirtualInstances になるだけで、貸与の仕組みは同一
 | { type: "gainTegamotoImajinSide" } // 自分の手元にある系統：「異魔神」を持つブレイヴカードすべてのシンボルと、【左合体時】/【右合体時】効果すべてをこのバトルの間得る（N5・BS39-X04。Q6293/Q6295/Q29461）
 | { type: "gainPlacedSpiritEffects"; count: number; picked?: Runtime<number[]> } // フィールドに置かれた自分のスピリットカードを count 枚指定し、このターンの間そのシンボルと効果すべてを得る（SJ19-02 カオティック・キマイラガン。Q18795〜Q18811）
 | { type: "addCount"; side: "own" | "opponent" | "any"; count: number; max?: number; then?: EffectAction } // カウントを増やす（転醒編。TENSEI.md §5・F54C-9。side 必須。max 指定時は既に max を超えていても減らさない：Q26794。then は実際に増えたときだけ解決：Q8549）
 | { type: "spendCount"; side: "own" | "opponent" | "any"; count: number; then?: EffectAction } // カウントを減らす（TENSEI_LATTER.md §4・F54C-9。side 必須。count 個に満たないときは減らさず then も解決しない：Q8550・Q8552）
 | { type: "flip"; side: "own"; targetType: "nexus" | "spirit"; face: "front"; color?: Color | Color[]; count: 1; choosing?: Runtime<true>; picked?: Runtime<PickedTargets> } // 転醒カードを裏返す効果（TENSEI.md §3・§4。コアの欄は型に持たない：Q1283。転醒として扱う：Q1278。1枚のみ）
 | { type: "flipBackToFront"; cores: "allToReserve" | "keep" } // F55C-10（BS55-TX04(B)）・CB13-046（Q14200）：転醒後を転醒前へ戻す（allToReserve＝全コアをリザーブへ・coresProtected貫通：Q23218、keep＝コアをそのまま残す。転醒ではないのでカウント増減・転醒時効果なし）
 | { type: "flipOwnFrontSpirit"; filter: ResolvedTargetFilter; choosing?: Runtime<true>; picked?: Runtime<PickedTargets> } // F55C-11（BS55-X03）：条件一致する自分の転醒前スピリット1体を裏返す（payのコストとしても使用可）
 | { type: "flipSummonedRebirthBrave"; confirmed?: Runtime<true>; targetInstanceId?: Runtime<string> } // C16B-18（CB16-078）：直前の効果で召喚した転醒前ブレイヴをカウント条件を無視して任意で転醒させる（Q26363）
 | { type: "placeSelfOnField"; ask?: true } // ask＝置く前に確認（BSC18-042）。このマジック自身を、破棄条件を満たすまで自分のフィールド（PlayerState.field.magics）に置く。
 // 使用直後（トラッシュへ置かれた直後）のこのカードをトラッシュから取り上げて移す。同じカードの他の効果エントリ（levels:null）が
 // effectSources() 経由で継続効果・fieldEvent として効き始める（BS19-099 等）
 | { type: "trashSelfFromField" } // フィールドに置いてあるこのマジック自身（self）を持ち主のトラッシュへ破棄する（破棄条件の fieldEvent の action）
 | { type: "returnSelfFromField" } // フィールドに置いてあるこのマジック自身（self）を持ち主の手札へ戻す（F5054-21・SD54-015-2）
 // clearBattle でリセットされるため、同じターンの2回目のバトルには持ち越さない。効果テキストが「このバトルの間」のマジックはこちらを使うこと
 // count＝costBudgetの代わりに**枚数指定**（costFilterはcostBudget指定時と違い有効に効く。コスト最大から貪欲に選ぶ決定的簡略化、足りなければ可能な分だけ）
 // skipOnSummon指定時は召喚時効果を発揮させない
 // 自分のトラッシュのスピリットカード1枚をコストを支払わずに召喚（コスト最大、同コストは末尾＝新しい方から自動選択。決定的簡略化）。whileCombinedFilter＝【合体時】効果を持つカードのみ（静的に判定）。payCost＝**通常の召喚コストを支払う**（支払い元はリザーブ＋フィールドのコア＝paySources。払えないカードは候補にも出さない）。colorFilter省略時は色不問。維持コアはリザーブから置き、不足なら不発。この効果で召喚されたスピリットのonSummon効果は発揮されない。costBudget＝costFilterを省略でき、コスト合計がbudget以下で複数枚を召喚（コスト最大から貪欲、維持コアが払えなくなった時点で打ち切り）
 | { type: "moveCoresLeavingOne"; picked?: Runtime<PickedTargets>; anySide?: true; selfTarget?: true; allowNexusDest?: true } // 対象スピリット上のコアを1個だけ残し、それ以外を同じフィールドの別のスピリット（先頭側＝決定的簡略化）へ移す。移動先がいなければ不発。allowNexusDest＝スピリットがいなければ自分のネクサス（先頭側）へ
 | { type: "distributeSelfCores"; filter: ResolvedTargetFilter; grantToRecipients?: { duration: "battle" | "turn"; content: import("./timedContent").TimedContent[] }; distributedIds?: Runtime<string[]> } // C16B-14（CB16-068）：発生源上のコアすべてを filter 一致の自分のスピリットへ任意配分し、1個以上コアを置いた個体すべてへ grantToRecipients を付与する（Q23881：後に系統を失っても継続）
 | { type: "moveCoresFromSpirit"; picked?: Runtime<PickedTargets>; anySide?: true; maxCount: number; exactCount?: true; sourceId?: Runtime<string>; plannedCount?: Runtime<number>; soulChoiceTarget?: Runtime<string>; includeSoul?: Runtime<boolean>; soulMoved?: Runtime<true>; movedSoFar?: Runtime<number>} // 指定したスピリット1体のコアを最大 maxCount 個まで（exactCount 時はちょうど maxCount 個）同じフィールドの他のスピリットへ1個ずつ分けて移す（Q26146・Q26147・Q20919）。picked／sourceId／plannedCount／soulChoiceTarget／includeSoul／soulMoved／movedSoFar は再入用の内部欄
 | { type: "forceEndMainStep"; who?: "opponent" | "turnPlayer" } // 相手がいま自分のメインステップなら、強制的にアタックステップへ進める（PhaseManager.toAttackPhase。ターンを飛ばすのではなく召喚・ネクサス配置ができなくなるだけ）。発動条件はこれを使う側の fieldEvent/triggered が持つ。who省略時は"opponent"（発生源の持ち主から見た相手のメインステップだけ）。"turnPlayer"＝誰のターンかを問わずメインステップにいれば強制終了（自分がマジックを使っても自分のメインステップが終わる）
 | { type: "skipBpCompare" } // バトル解決時まで進め、BP の比較（とその結果の破壊）だけを飛ばす（TIMING_CHART §1.12）。ただちに終わらせるのは endBattle
 | { type: "millUntilMagicCastFree"; maxCount?: number; discardCardType: "spirit" | "nexus" | "magic" } // 自分の手札の指定種別カード1枚を破棄して（任意コスト。該当なしはno-op）、自分のデッキを上からマジックカードが出るまで破棄し、出たらそのフラッシュ効果をコストを支払わずに発揮する（出ないままデッキ切れなら何も起きない）。maxCountは**省略時は上限なし**（デッキ枚数に上限が無いため、固定値を書くと原文に無い天井になる）
 | { type: "opponentLifeToReserve"; count: number; soulChoiceTarget?: Runtime<string>; tegamotoGuardDecided?: Runtime<true>; lifeGuardUsedExcludeRecordIds?: Runtime<number[]>; lifeGuardCap?: Runtime<number> } // お互いのフィールド+リザーブ+トラッシュのコア合計を比べ、多かった方の持ち主が、少ない方と同じ合計になるまでボイドへ置く（同数なら不発）。取り先は多かった方が選ぶ（coresDownToLimit へ委譲。CHOOSER_RULES.md）
 | { type: "returnFieldAndHandToDeckBottom"; picked?: Runtime<PickedTargets>; targetPid?: Runtime<PlayerId>; pickedHandIndices?: Runtime<number[]>} // 対象プレイヤーの手札を非公開で先にデッキの下へ戻し、スピリット/アルティメット/ネクサスは待機状態にして誘発後に戻される側が順番を決めてデッキの下へ戻す（Q5410・Q29480）。Q29481（手札で相手の効果を受けない個別カードを見せて除く選択）は該当カードを足すときに対応する
 | ({ type: "keepAndReturnRest"; side: "opponent"; keep: number; keptFieldIds?: Runtime<string[]>; keptHandIndices?: Runtime<number[]>; keptTegamotoIndices?: Runtime<number[]>; keptTegamotoFaceDownIndices?: Runtime<number[]>; keptKimeraIndices?: Runtime<number[]>; picked?: Runtime<PickedTargets>; kourinPhase?: Runtime<"kept" | "rest">; restNonFieldDone?: Runtime<true>; faceDownSummon?: Runtime<"done" | { fieldBefore: string[]; keptCards: string[] }> } & ({ zones: ("hand" | "tegamoto" | "field" | "grandwalker")[]; to: "deckBottom" } | { zones: ("hand" | "tegamoto")[]; to: "trash" })) // to:"trash" は残り全部を同時に破棄（裏向きの手元も指定・破棄の対象。Q649・Q650） // 相手の手札・手元・フィールド（合体ブレイヴ個別可・オープンして置かれたスピリットカード kimeraCards 含む）・創界神ネクサス（"grandwalker"・BS49-031）から keep 枚を残すカードとして指定し、指定外を自分が決めた順でデッキの下へ戻す（BS43-X04・Q7044〜Q7050）
 | ({ type: "suppressOpponentBurst"; action: EffectAction } & (
     | { cond?: undefined; condTiming?: never; afterPay?: never; alsoOpponentEffects?: never }
     | { cond: IfCond; condTiming?: "before" | "after"; afterPay?: never; alsoOpponentEffects?: never }
     | { afterPay: EffectAction; alsoOpponentEffects: true; cond?: never; condTiming?: never }
   )) // F10・F51-11・W49-14：cond を満たす（省略時は常に）ときこの効果由来の相手バーストを抑止（condTiming 省略/"before"=解決前、"after"=解決後）。afterPay＋alsoOpponentEffects:true は解決後に任意で afterPay を支払ったとき、この効果で誘発する相手の効果と相手バーストの両方を抑止（BS49-091・094）
 | { type: "denyBurstEffect"; side: "own" | "opponent" | "both"; action: EffectAction } // CB12-018（Q14058）：この効果で誘発した指定陣営（own/opponent/both）のバーストは、発動はできるがバースト効果を発揮できない（カードはトラッシュへ行き発動後誘発は起きる）
 | { type: "consecutiveAttack" } // バトル終了後、このスピリットで疲労状態でも続けてもう1回アタックする（BS38-CP01【ダブルドライブ】。Q20592〜Q20598）。バトル中は再開スタック末尾へ内部アクションを積み、clearBattle・アタックステップ終了判定の直後に実行する
 | { type: "forceAttack"; filter?: TargetFilter } // 自分のスピリット1体をただちにアタックさせる（F3435-19・BSC35-A018・Q23694）。アタック宣言は GameEngine.doAttack をそのまま通す
 | { type: "change"; then: EffectAction; swap: { filter: ResolvedTargetFilter; state: "refreshed" }; afterSwap?: { replacedFilter: ResolvedTargetFilter; action: EffectAction } } // 【チェンジ】：then を派生効果まで解決し終えた後、このカードを破棄するか、swap.filter に合う自分のスピリットと swap.state 状態で入れ替える（SD42。Q1137〜Q1144）。afterSwap＝入れ替え前の姿が replacedFilter に合うとき入れ替え後に新個体を self として解決（FCB06-2）
 | { type: "excludeDeckAndTrash"; deckRemaining: number } // 【EXドライブ】のコスト：自分のデッキを下から deckRemaining 枚残して上から除外し、自分のトラッシュのカードすべてもゲームから除外する（P17-EXG01〜06。Q18056〜Q18096）
 | { type: "swapSelfWithZone"; zones: ("hand" | "trash")[]; pick: CardPick; refreshed?: true } // このスピリット（self）を、自分の zones（手札・トラッシュ。必須）にある pick に合うカード1枚と非召喚で入れ替える。refreshed:true＝入れ替え後のスピリットを回復状態にする（F49-10・BS49-020）。省略時は同じ状態のまま。元のスピリット（と煌臨元）は取り元のゾーンへ移る（手札→手札、トラッシュ→トラッシュ。FC4-10・CB04-057。2026-12-25 ユーザー確認）
 | { type: "placeDeckTopToTrash"; side: "opponent" | "own"; count: number } // デッキの上から count 枚をトラッシュに置く（デッキ破棄ではない＝millDeck を通さず【強化】・デッキ破棄無効・破棄時誘発は関係しない。BS45-X06）
 | { type: "stayEventSubjectsOnField"; rested: boolean; instanceIn?: Runtime<string[]> } // G46-24（BS46-X08）：待機中（破壊・戻し等）の出来事の主体（bindEventTargets が instanceIn へ束縛）を、最低Lv維持コアを満たすものだけ指定状態でフィールドに残す（消滅など維持コア不足は残れない：Q19527）
 | { type: "mirrorNextOpponentSteps"; steps: ("core" | "draw" | "refresh")[] } // G47-22（BS47-X04）：次の相手の指定ステップに自分も同じステップを行う予約（Q19553/Q19554）
 | { type: "replaceNextOwnSteps"; from: ("core" | "main" | "attack")[]; to: "draw" } // FP18-16（PX18-02）：次の自分のターンの指定ステップを別のステップに変更する予約（Q18547/Q18549/Q18551）
 | { type: "extraAttackStepAfterStart" } // G47-25（BS47-X08）：スタートステップ終了後に追加でアタックステップを1回だけ行う予約（Q22947/Q22948）
 | { type: "setKeywordTurnLimit"; keyword: Keyword; max: number } // F5054-5（SD52-001-2）：このターンの間、指定キーワード（【換装】等）のターン使用上限を max 回（現在の上限との大きい方）にする（Q17129・Q17130）
 | { type: "reduceCoresToTotal"; side: "opponent"; keep: number; zones: ("grandwalker" | "field" | "reserve" | "trash")[]; to: "void"; pierce?: Pierce; cost?: Extract<EffectAction, { type: "moveCards" }>; costPaid?: Runtime<true>; redirectedFieldId?: Runtime<string>; keptSlots?: Runtime<Record<string, number>>; picked?: Runtime<PickedTargets>; choosing?: Runtime<true>; protectChecked?: Runtime<true> } // CB10-XX01【タイムベント】：創界神ネクサス/フィールド/リザーブ/トラッシュのコアを合計 keep 個になるように相手が選んでボイドに置く（[ソウルコア]は必ず残る・Q13965〜Q13967）
 | AccelAction
 | UseChangeFreeAction
 | BorrowedEffectAction
 | DeckSideCoreAction
 | { type: "keepPendingDestroyedOpponentSpirit"; rested: true; then?: EffectAction } // C16B-5（CB16-045 Lv2・Q14641）：破壊待機中の相手スピリット1体を疲労状態で残す

// 【天魔・影武者】の②：効果の「相手」を「自分」に変更する実行時の印（docs/design/TENMA_KAGEMUSHA.md）。
// resolveAction の入口で opp = owner にして解決する。カードデータには書けない
export function isOpponentIsSelf(action: EffectAction): boolean {
    return (action as { opponentIsSelf?: Runtime<true> }).opponentIsSelf === true
}
export function withOpponentIsSelf<T extends EffectAction>(action: T): T {
    return { ...action, opponentIsSelf: true as Runtime<true> }
}

// selfBuff / timedEffect の bp / voidCoreToSelf / draw / coreGain 共通のカウンタ定義。
// { ownFamily: string } は自分のフィールドの指定系統スピリット数、{ ownNameIncludes: string } は
// 自分のフィールドでカード名にこの文字列を含むスピリット数（いずれも onDestroy 等では発火時点で
// selfはすでにフィールドから除去されているため、self自身はカウントに含まれない）
