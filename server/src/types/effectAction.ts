// カード効果のアクション（効果が実際に何をするか）。
// import 側は従来どおり `type.ts` から読めばよい（`type.ts` が re-export している）。

import type {
 AuraCondition,
 AuraCounter,
 BattleState,
 CardInstance,
 CardType,
 Color,
 EffectCounter,
 EndStepLock,
 MagicUsedDecision,
 FamilyFilter,
 FieldEvent,
 GameAction,
 GameState,
 Keyword,
 LevelDef,
 PendingChoice,
 PlayerId,
 PlayerState,
 PlayerView,
 TargetFilter,
 ResolvedTargetFilter,
 TimedContent,
 TriggerEvent,
} from "../type"
import type { ConstraintDef } from "./constraintDef"

export type CardPick = { declared?: "match"; cardType?: CardType | CardType[]; family?: FamilyFilter; familyAll?: string[]; color?: Color | Color[]; anyOf?: CardPick[]; noBurst?: true; hasWhileCombined?: true; name?: string; keyword?: Keyword; keywordExclude?: Keyword; nameIncludes?: string; team?: string; cost?: number | { min?: number; max?: number }; hasBurst?: true; burstEvent?: FieldEvent; differentNameFromSelf?: true; nameExcludes?: string; vanilla?: true; keisho?: true; costIn?: number[]; hasEx?: true; hasTrigger?: TriggerEvent; hasSpiritSoul?: true; atLeastTaxedCost?: true; lowerCostThanEventTarget?: true; maxCostAsPaid?: true; sameColorAsPaid?: true } // 払ったスピリットとの関係。pay が払う個体の合計コスト・色（合体中はブレイヴ込み）へ置き換えてから then を解決する（pay.ts の bindPaidValues）。lowerCostThanEventTarget＝破壊されたスピリットより低いコスト（fieldEventTriggers が cost.max に置き換えてから解決する。合体スピリットはホストとブレイヴの合計。BS22-X02）。atLeastTaxedCost＝税（effectTax）を課されたカードの印刷コスト以上（effectTax.ts が cost に置き換えてから解決するので matchesPick は読まない）。color の配列＝どれかの色。anyOf＝ほかの軸とは AND。costIn は symbolWhenSummoning の pick だけが読む。differentNameFromSelf・keisho は reveal のみ対応。hasTrigger＝レベル不問（reveal 等のデッキ・手札のカード用）。keywordExclude＝そのキーワードを**持たない**（ラベルは効果の見出しの keyword フィールドで判定。手札のカード用）

// last＝GameState.lastMoved に pick を満たすカードが1枚以上
// event＝誘発のきっかけ（destroyedColor＝このバースト発動時に破壊されたスピリットの色。targetBpAtLeast＝きっかけの個体の実効BP）
// ownAllHaveTeam＝0体では不成立の簡略化（1体以上必要）
// ownTeamAtLeast＝restedOnly指定時は疲労状態の個体だけ数える
// soulCoreInReserve＝自分のリザーブに[ソウルコア]がある
// ownKeishoExcludedTeamAtLeast＝直近の《継召》で除外したカードのうち指定チーム所属がcount枚以上
// ownAttackStepNow＝いま自分のアタックステップ（state.turnPlayer===効果の持ち主）。「アタックステップに置いたなら」の簡略化＝起動時点で判定
// magicUsedVia＝いま解決中のマジックの使用経路が一致（state.magicUsedVia）
// firstBlockOfTurn＝state.blocksThisTurn === 1。『ブロック時』の誘発中に限り「このターンの最初のブロック」（Q4528）
// firstBattleOfTurn＝state.attacksThisTurn === 1 で判定。アタック回数は誘発より前に加算されるので onAttack 時に ===1 なら最初。onBlock は必ずバトル内なので同じ式でよい
// selfNameIs＝発生源（合体中のブレイヴの誘発ならホストの合体スピリット）のカード名が一致（nameIs と同じ判定）。
// selfSummonedBy＝CardInstance.summonedBy が一致。「かわりに」は if/else で書く
// self＝発生源（selfNameIs と同じく、合体中のブレイヴの誘発ならホストの合体スピリット）が filter に合う（「このスピリットが系統：〜を持つとき」）
// ownAllSpiritsHaveFamily.costIn＝すべてが、そのコストのどれかでもあること
// ownMagicUsedThisTurn＝このターンに自分が pick に合うマジックカードを使用していた
// opponentLifeNotLostThisTurn＝このターンに相手のライフが減っていない（state.lifeLostThisTurn）
// lastBuffed＝直前に BP を上げた個体（state.lastBpBuffTargetId）がいまもフィールドにいて filter に合う
// lastEmptied＝直前の removeCores の解決でスピリットのコアが0個になった（lastEmptiedSpirits が1以上）
// removeCores.emptiedSoFar＝1体ずつ選ぶ再入までに0個にした体数（入口で記録をこの値から数え直す。以前は入口で0に戻して過少に数えた。#437 R8-4）
export type IfCond = { allOf: IfCond[] } | { anyOf: IfCond[] } | { last: CardPick } | { lastAll: CardPick } | { lastCombined: true } | { lastEmptied: true } | { opponentAttackStepNow: true } | { opponentMainStepNow: true } | { count: EffectCounter; atLeast?: number; atMost?: number } | { event: { destroyedColor: Color } | { targetBpAtLeast: number } } | { ownAllHaveTeam: string } | { ownAllHaveFamily: string } | { ownTeamAtLeast: { team: string; count: number; restedOnly?: true } } | { soulCoreInReserve: true } | { ownKeishoExcludedTeamAtLeast: { team: string; count: number } } | { ownAttackStepNow: true } | { magicUsedVia: string } | { firstBattleOfTurn: true } | { firstBlockOfTurn: true } | { selfSummonedBy: string } | { lastBuffed: TargetFilter } | { ownMagicUsedThisTurn: CardPick } | { ownLifeLostThisTurn: true } | { opponentLifeNotLostThisTurn: true } | { keishoUsedForSummon: true } | { selfBpAtLeast: number } | { summonPaidWithSoulCore: true } | { soulCoreInTrash: true } | { ownAllSpiritsHaveFamily: string; costIn?: number[] } | { ownSpiritDestroyedThisTurn: true } | { ownSpiritDestroyedByBattleThisTurn: true } | { ownAllNexusesHaveFamily: string } | { selfBlocked: true } | { opponentTurn: true } | { ownEffectDestroyedOwnSpirit: { color: Color } } | { ownEffectRemovedOpponentSpirit: { kinds: ("destroy" | "vanish")[]; spiritMagicOnly?: true } } | { selfRested: boolean } | { blockedAttacker: TargetFilter } | { ownEffectDestroyedOwnOnDestroySpirit: true } | { ownBurstSet: boolean } | { selfNameIs: string } | { self: TargetFilter } | { uTriggerHitting: TargetFilter } | { selfSymbolColor: Color } | { uTriggerHitCost: { min?: number; max?: number } } | { uTriggerHitCard: CardPick } // このスピリット（合体スピリットならブレイヴ込み）がその色のシンボルを持つとき。uTriggerHitCost＝ヒットした札のコストの条件（【クリティカルヒット】。uTrigger の withUTriggerHits が置く時点で allOf:[]／anyOf:[] の真偽に解決する。カウンタは uTrigger の外で読めないため）。uTriggerHitCard＝ヒットした札の絞り込み（BS28-082。withCounterHitCost が置く時点で allOf:[]／anyOf:[] の真偽に解決する。ヒットした札が分からない再入は偽）

// 複数の対象を選び終えた後の、耐性の確認の途中経過（logic/pickTargets.ts）
export type PickedTargets = { ids: string[]; passed: string[]; failed: string[]; settled?: true }

// 召喚の後半（ブレイヴの召喚の誘発・トラッシュの同名召喚・同名で手札へ戻る・天使長ファニムの疲労）の続き。stage＝次に行う段。
// paidCost＝コストを支払った召喚か（state.summoningPaid の写し。後半で読む前に state の印は消えるので、続きに持たせる。#437 F5）
export type SummonTail = { stage: number; paidCost: boolean; end?: number } // end＝この段の手前で止める（効果の後へ回した段2〜3だけを出口で解くフレーム。DERIVED_AFTER_EFFECT §11）

// 【Uトリガー】の途中経過。カードデータには書かない（再開フレームの action に載って中断をまたぐ。ULTIMATE_STAGE6.md）
export type UTriggerProgress = {
    stage: "after" | "window" | "placedPay" // window＝【トリガーカウンター】の窓（段3）。使うたびに窓へ戻り、使い切る・使わない・ガード・アルティメットが場を離れたら段4 へ進む。placedPay＝置いた札のコスト加算の払いの確認（段2 の前。BS25-069-2）
    ultimateInstanceId: string
    placed: { cardId: string; verdict: "hit" | "miss" | "guard" }[]
    placedCostPaid?: string[] // placedPay で下のカードを破棄してコスト加算を払った置かれた札（cardId）。判定と「ヒットしたカードのコスト」の両方に効く（BS25-069-2）
    placedPayDeclined?: string[] // placedPay で払わなかった置かれた札（cardId）。再入時に聞き直さないための内部用
    guardedAll?: true
    startedWaiting?: true // 『破壊時』のUトリガー：始めた時点で破壊待機だった。待機のまま段4まで進む（C10）。カウンターで待機に入ったものは場を離れた扱い（Q865・Q872）
    hitFired?: boolean
    counterCardId?: string // window 限定：使うと決めたカード。ダブルヒットの札の選択待ちをまたぐ間だけ持つ
}

export type EffectAction =
 | { type: "draw"; count: number; side?: "own" | "both"; fillTo?: number; costSkipCoreStep?: true; countCounter?: EffectCounter; countMax?: number; costSacrificeChosen?: true; nth?: number; drawDoublePaid?: string | "asking" | "declined" } // 自分がデッキから引く。nth＝デッキの上から nth 枚目を引く（上の nth-1 枚はそのまま残す）。デッキが nth 枚未満なら引かない（2026-11-20）。countMaxはmill.countMaxと同義。side:"both"は自分→相手の順の両者、省略時は自分のみ。costSkipCoreStep＝そのコアステップの処理を支払いに使う（GameState.coreStepSkipped）。drawDoublePaid は drawDouble の払い（BS24-094）の答えを運ぶ内部用（払ったネクサスのinstanceId／聞いた直後／払わない）。fillTo＝手札がその枚数になるまで引く（count は見ない。0〜N の upTo とは別の意味）
 | { type: "destroy"; picked?: PickedTargets; eachFilter?: ResolvedTargetFilter[]; eachChosen?: string[]; filter?: TargetFilter; count: number | "any"; budget?: { by: "bp" | "cost"; amount?: number; fromFamilyBpSum?: FamilyFilter; counter?: EffectCounter; atLeast?: "paidCost" | number }; suppressOnDestroy?: true; suppressOwnEffects?: true; braveCantRemain?: true; chosenIds?: string[]; asCost?: true; choosing?: true; all?: true; voidCoreToSelfPerDestroyed?: true; countCounter?: EffectCounter; countPerOpponentTrashMagicColors?: boolean; anySide?: true; side?: "own" | "both"; excludeTarget?: true; chooserIsTarget?: true; drawPerDestroyed?: number; millPerDestroyed?: number; thenDrawFixed?: number; lowestCost?: true; highestCost?: true; kindSwitch?: "asked" | "done"; costSacrificeChosen?: true; upTo?: true; nexus?: "only"; levelFilter?: number[]; target?: "self"; nexusProgress?: { s: number; i: number; d: number }; awaiting?: true; recordAppend?: true; forbidOpponentDestroyBurst?: true; ifBraveRemained?: EffectAction } // 相手スピリットを破壊（既定。nexus:"only"＝ネクサスを破壊（levelFilter は表示レベルで判定。anySide は自分か相手のネクサスを持ち主が選び非対話は相手側優先。side:"both"＝両陣営それぞれ。awaiting／nexusProgress は再入用の内部軸）。target:"self"＝このカード自身を破壊（ネクサス自身も可）。side:"own"は自分側で、選ぶのは持ち主＝pay { cost: destroy{side:"own"} } の器）。upTo＝0〜count の好きな数（非対話は count 体まで破壊）。thenDrawFixed は破壊処理後に発火（「その後」＝0体でも）。lowestCost は自動選択の基準をコスト最小にする（同コストはBP最大）。drawPerDestroyed は「残る」で残った個体を数えない。chooserIsTarget は破壊される側（相手）が選ぶ（実行は発生源の持ち主の効果）。filter省略時はBP不問。anySide の自動選択は実効BP最大（同値は相手側優先）。excludeTarget は誘発が渡す targetInstanceId を避ける。recordAppend は「残りN体」の分割再開フレームの内部印：lastMoved への記録を上書きでなく追記にする（選択のたびに再入しても「この効果で破壊した1体につき」が全数を見られる） // braveCantRemain＝この効果で合体スピリットを破壊したとき、ブレイヴはスピリット状態で残せない（残す確認を出さずトラッシュへ。BS22-016） // ifBraveRemained＝この効果で破壊した合体スピリットのブレイヴがフィールドに残ったときにだけ解決する（破壊できなかった・残さなかったときは解決しない。BS25-074）

 | { type: "destroyDuplicateNames"; choosing?: true; keptIds?: string[] } // カード名1つにつき1体だけ残して残りを破壊する。**どれを残すかは持ち主が選ぶ**（効果文に主語が無いので発生源の持ち主。2026-08-24）。choosing / keptIds は内部フィールド
 | { type: "activateBurstIgnoringCondition"; from: "set" | "revealed" | "hand" | "discarded"; filter?: CardPick; optional?: true; confirmed?: true; handIndex?: number; cardId?: string } // バースト条件を無視してバーストを発動する（BS18。from:"hand"＝手札のバースト持ち1枚を選んで発動。BS25-006-1。from:"discarded"＝相手によって破棄されたばかりのセット中のバーストを、宣言だけする。BS28-040-1）。きっかけの出来事に依存する参照は不発。confirmed は確認済みの再入印、handIndex は手札の選択済み位置の再入印、cardId は出来事が運ぶ破棄された札（bindEventAction が eventInfo.discardedCardIds から結ぶ）で、どれも内部用
 | { type: "summon"; from: "burst"; payCost?: true; thenBuffSelf?: number; surchargePrepaid?: true; placeCores?: number; tenshoDone?: true } // tenshoDone＝【バースト転召】の転召（対象のコアをボイドへ）まで済んだ印。再開で頭から再実行されても転召とゲートを繰り返さない（内部用）。 placeCores＝置くコアの選択待ちで選ばれた数（内部用。付いていれば payCost のコストと余分は待ちで払い済み）。 payCost＝通常の召喚コストも支払う（リザーブのみ）。バースト専用：発動中のバーストのカード自身を召喚する（スピリット/ネクサスのみ）。維持コア不足なら不発






 | { type: "setBurstFromHand"; ask?: true } // ask＝「〜できる」を式の中で確認する（候補が1枚でも選択を出し、スキップ可）。外側に optional の確認が無い sequence の中で使う。 バースト専用：自分の手札のバースト効果持ち1枚をセットする。setBurst（GameAction）と違い**ターン1回制限を受けない**。自動選択はコスト最大の1枚（決定的簡略化）

 // chooserIsTarget（count:1・side省略時のみ対応）は破壊される側が対象を選ぶ（解決は発生源の持ち主の効果＝PendingChoice.actorPid）。chooseColor＝使用者が先に色を指定して colorFilter へ載せ解決し直す（自動選択は破壊できる数が最大の色。同数はred/purple/green/white/yellow/blueの順）。colorFilter の多色はOR
 | { type: "bunshin"; max: number; left?: number; fromVoid?: boolean; voidAsked?: true } // 【分身：N】（keywords/bunshin.ts）。left は個体ごとのコア個数の選択から戻る再入用。fromVoid／voidAsked はコアの出所をボイドに置き換えるか（BS24-089）の答えと、聞いたかどうかの再入用の印
 | { type: "bunshinStack"; hostInstanceId?: string; pickedId?: string } // バトル中の自分の分身スピリット（self）に、回復状態の別の自分の分身スピリット1体を上に重ねる（BS25-023。keywords/bunshin.ts）。hostInstanceId／pickedId は選択から戻る再入用
 | { type: "bunshinSeparate"; hostInstanceId: string } // 上に重ねた分身スピリットを疲労状態で分離する（BS25-023。バトル終了時の予約から）
 | { type: "spawnToken"; token: string; count: number; upTo?: true } // 召喚ではない（actions/token.ts）。upTo＝「N体まで」
 | { type: "soulCoreToTrash"; from?: "reserve" | "self" } // 省略＝リザーブ・場の個体のどこにあっても。reserve＝リザーブにあるときだけ／self＝発生源自身の上にあるときだけ。無いときは不発。pay の cost に書ける
 | { type: "placeUnderSelf"; from: "hand" | "deck"; upTo: number; count?: number; declared?: "match" } // 自分の手札をupTo枚、発生源のスピリットの下に裏向きで置く（BS19-X02）。対話・非対話とも手札末尾から置けるだけ置く（決定的簡略化）。from:"deck" は山札の上からupTo枚（BS23-018）。count／declared は declare{what:"count"} で選んだ枚数（0〜upTo。BS25-069-1）
 | { type: "placeUnder"; count: number; countBonusKeyword?: "dokuba" } // 相手のデッキの上から1枚ずつ、置く側が選んだ相手のスピリット/アルティメットの下へ裏向きで置くのを count 回（【毒刃】。BS27）。選ぶたびに残り枚数を action に載せて再入する。countBonusKeyword＝発生源に合体中のブレイヴの keywordCountBonus を最初の1回だけ足す
 | { type: "moveUnder" } // 直前の指定（designate。recordTargets の先頭）の個体の下のカードすべてを、それ以外の相手のスピリット/アルティメット1体の下へ裏向きのまま移す（BS27-078。Q25334：指定した個体が破壊されなくても移す）。移し先が居なければ何もしない（下のカードは指定した個体が場を離れるとき破棄される）
 | { type: "discardUnder"; count: number } // 発生源のスピリットの下のカードcount枚を持ち主のトラッシュへ破棄（BS19-X02）。pay の cost に書ける
 | { type: "placeSoulCore"; from?: "reserve" | "trash"; target?: "self" | "one"; filter?: TargetFilter } // from省略時はトラッシュ。target:"self"＝効果発生源自身、省略時はfilterに合う自分の個体1体。置いた個体にはコア増加の誘発が効く
 // 対象スピリットのコアを持ち主のリザーブへ。drawIfEmptied＝**この効果で**対象のコアが0個になったときだけ自分がドロー。leaveAtLeast＝この数を下回らないところまでしか取り除かない。dest:"void"はボイド（消滅）、"trash"は持ち主のトラッシュ。anySide の自動選択は実効BP最大（同値は相手側優先）。all＝countを無視
 | { type: "exhaustAndForceBlock"; picked?: PickedTargets; filter?: TargetFilter } // アタックしていない相手（アタッカー側）のスピリット1体を疲労させ、ブロック前のフラッシュ後のブロック宣言をそのスピリットで行う。2026-10-23 ユーザー裁定。使う側＝防御側
 | { type: "exhaust"; viaKyoshu?: true; picked?: PickedTargets; filter?: TargetFilter; count: number | "any"; all?: true; anySide?: true; excludeTarget?: true; chooserIsTarget?: true; countFromBofu?: true; bofuSourcePid?: PlayerId; countCounter?: EffectCounter; noRefreshUntilOwnEndSteps?: number; side?: "own"; autoPickMaxBp?: true; target?: "self"; upTo?: true; nexus?: "only" | "also"; nexusOnly?: true; excludeIds?: string[]; untilRefreshedCount?: number; budget?: { by: "bp" | "cost"; amount: number }; choosing?: true; chosenIds?: string[]; kyokaSettled?: true; recordAppend?: true; kindSwitch?: "asked" | "done" } // kindSwitch は内部用（exhaustKindSwitch の確認を聞いた／済んだ印。再入で2度聞かない）。 excludeIds は内部用。kyokaSettled は内部用（【強化】の体数加算の判断済み。keywords/kyoka.ts）。recordAppend は内部用（選択の再入で lastMoved に追記する印）。耐性で受けなかった個体は回復状態のままなので、疲労済みの除外では足りない。既定は相手のスピリット。bofuSourcePid は内部専用（chooserIsTarget で再入すると owner が入れ替わるため持ち回る）。noRefreshUntilOwnEndSteps は anySide／countCounter の経路では付かない簡略化。side own の自動選択は実効BP最小。nexus:"only"＝相手のネクサスだけ、"also"＝相手のスピリット/ネクサス合わせた候補から count 個（非対話は実効BP最大のスピリット優先→残り枠をネクサスへ）。untilRefreshedCount＝回復状態のスピリットがこの数になるまで疲労させる（count は使わない）。upTo の count は上限で、選ばずに終えたら以降も疲労させない
 | { type: "rensaActivated"; color: Color; drawFrom: number } // 内部専用。【連鎖】の[色]の節（if の then）を解決し終えた直後に if が積み、fieldEvent "ownKeywordActivated"（keyword:"rensa"）を発火する。drawFrom＝節の解決前の drawCount（節の中でドローしたかの判定用）
 | { type: "openAwakenMode" } // 【Re覚醒】覚醒モードを開く印。サーバー側は no-op で、覚醒そのものはクライアントが GameAction "awaken" を送る（2026-10-08ユーザー確認）
 | { type: "bpMinus"; picked?: PickedTargets; amount: number; all?: true; count?: number; excludeIds?: string[]; filter?: TargetFilter; scope?: "battle"; per?: { counter: EffectCounter; amount: number }; chosenByPlayer?: true; onlyRecordNewlyZero?: true } // all＝相手のスピリットすべて（「それら」として全員を控える）。per＝「◯1体につき、このBP-を-N する」の加算。対象は state.lastBpBuffTargetId に控える（「その後、それがBP0なら破壊する」は destroy の filter { lastBpBuffTarget, maxBp: 0 }）。chosenByPlayer は内部用。onlyRecordNewlyZero＝この効果で BP0 になった個体だけを recordTargets に残す（元から BP0 の個体は除く。Q5071・Q5072。BS28-044）
 | { type: "bpBuffAll"; familyFilter?: FamilyFilter; teamFilter?: string; amount: number } // familyFilter省略時は系統を問わない。配列＝OR
 | { type: "discard"; from: "hand" | "burst" | "tegamoto" | "handAndTegamoto"; side: "own" | "opponent" | "both"; count?: number | "all"; countCounter?: EffectCounter; downTo?: number; random?: boolean; cardTypeFilter?: CardType; chooserIsSource?: boolean; revealAllHandIfNone?: true; countAttackerSymbols?: true; forcedTargetPid?: PlayerId; handDiscardModApplied?: true } // 破棄したカードを lastMoved に書く。both＝自分→相手の順に各自が自分で選ぶ。count "all"＝選ばせず全部。burst はセットしていれば1つ。from:"handAndTegamoto"＋downTo＝手札と手元を合わせた枚数が downTo になるまで破棄する（BS24-112。選ぶのは破棄される側で、手札と手元の配分はそのプレイヤーが自由に決める。Q25282）。handDiscardModApplied は内部用（ownHandDiscardMod の減算済みの印。対話で1枚ずつ選ぶ再入で二重に引かない）
 | { type: "discard"; from: "deck"; side: "own" | "opponent"; count: number; downTo?: number; countCounter?: EffectCounter; countMax?: number; until?: CardPick; chimei?: true; deckMillTaxed?: true; fromUTriggerHit?: true } // デッキの上から count 枚をトラッシュへ（downTo 指定時は count を無視し、デッキが downTo 枚になるまで。【強化】は乗せない＝「〇枚以下になるよう」を超えて破棄しない。不足時は可能な分だけ。【粉砕】の器）。countMax には millCapBonus が乗る。chimei＝【地鳴】の破棄（【地鳴】の枚数+N が乗り、「【地鳴】で破棄した時」が起きる）。deckMillTaxed は実行時専用（effectTax on:"deckMill" で pay に包んだ印。二重課税の回避）
 // downTo＝手札が downTo 枚になるまで。countAttackerSymbols＝ctx.targetInstanceId のスピリットのシンボル数が枚数（ownLifeDamaged のアタッカー）。random＝誰も選ばない（「内容を見ないで」。2026-08-17ユーザー確認。CHOOSER_RULES.md §1.6）。chooserIsSource＝発生源の持ち主が相手の手札を見て選ぶ（非対話の自動選択はコスト最大＝決定的簡略化）。revealAllHandIfNone＝破棄できる対象が無いとき手札をログにだけ公開（簡略化）。forcedTargetPid は内部設定（選択者=破棄される側で owner が逆算できなくなるのを避ける）
 | { type: "return"; to: "hand"; choosing?: true; chosenIds?: string[]; picked?: PickedTargets; count: number; countCounter?: EffectCounter; all?: true; lowestCost?: true; maxBpFromSelf?: boolean; countPerOpponentNexus?: boolean; anySide?: true; side?: "own" | "both"; filter?: TargetFilter; costSacrificeChosen?: true; target?: "self" | "selfBrave" | "opponentBrave" | "ownBrave"; battlingOnly?: true; braveCantRemain?: true; costBudget?: EffectCounter; budget?: { by: "cost" | "bp"; amount?: number; counter?: EffectCounter }; budgetLeft?: number; nexus?: "only" | "also"; voidCoreToOwnTrashIfOpponent?: number; bounceProgress?: number } // 対象を持ち主の手札に戻す。target self/selfBrave はコスト用で、自分のコストなので耐性は見ない。costBudget＝好きなだけ・コストの合計がカウンタの値まで（count は使わない。budgetLeft は内部用）。side:"own"は自分側。戻すのは破壊ではないので onDestroy は誘発しない。maxBpFromSelf＝selfの実効BP以下の相手のみ。anySide の自動選択は実効BP最大（同値は相手側優先）。nexus は exhaust.nexus と同じ意味 // opponentBrave＝相手の合体スピリットのブレイヴ1つを手札に戻す（ホストは場に残る。battlingOnly＝いまのバトルの相手側ホストだけ）。braveCantRemain＝合体スピリットが戻るときブレイヴを残せない（トラッシュへ。BS22-062）
 // picked は選択の再開用（選び終わるまでゾーンから抜かない）。chooserIsTarget＝戻すカードの持ち主が選ぶ
 | { type: "returnToBurst"; side?: "own"; count?: number; filter?: TargetFilter } // バウンスと同じ場の離れ方でバーストエリアにセット（乗っていたコアはリザーブへ）。バーストが既にセット済みなら不発。count は1のみ
 | { type: "return"; to: "deckTop"; choosing?: true; chosenIds?: string[]; picked?: PickedTargets; target?: "self" | "opponentBrave"; anySide?: true; side?: "own"; count?: number; upTo?: true; chooserIsTarget?: true; filter?: TargetFilter; all?: true; orderedIds?: string[]; excludeIds?: string[]; nexus?: "only"; bounceProgress?: number } // 対象を持ち主のデッキの一番上に戻す。excludeIds は内部用。count 体を1体ずつ選ぶ連鎖で、選んだ個体を除く印（耐性で受けなかった個体は場に残るため）。side:"own"は自分側。count指定時は1体ずつ選ぶので最後に選んだものが一番上＝「好きな順番で戻す」を表現（中断時は残り体数を再開スタックへ）。chooserIsTarget＝戻される側（相手）が選ぶ（解決は発生源の持ち主の効果）。all＝filterの候補すべてを選んだ順に戻す（count/anySide/sideは無視。orderedIdsは内部専用）。target:"opponentBrave"＝相手の合体スピリットのブレイヴ1つをデッキの上に戻す（ホストは場に残る。BS24-039）
 | { type: "return"; to: "deckBottom"; choosing?: true; chosenIds?: string[]; picked?: PickedTargets; target?: "self"; anySide?: true; side?: "own"; count?: number; countCounter?: EffectCounter; leaveCount?: true; upTo?: true; chooserIsTarget?: true; filter?: TargetFilter; all?: true; orderedIds?: string[]; excludeIds?: string[] } // 対象を持ち主のデッキの一番下に戻す。target:"self"＝コスト用（耐性は見ない）。軸の意味は returnToDeckTop と同じ（「好きな順番で」）。all＝候補すべてを選んだ順に戻す（count/anySide/sideは無視。orderedIdsは内部専用）。leaveCount＝countを「戻す体数」でなく「残す体数」として扱う（候補からcount体を選んで残し、残りすべてをデッキの下へ。count≥候補数なら何も戻さない。BS25-X06。countCounterはuTriggerのwithUTriggerHitsがcountへ解決する）

 | { type: "voidGainedCores" } // coresGainedFromVoid の誘発から。直近のイベントで増えたコアを置かれた場所からボイドへ戻す（すでに動いていればその分だけ）
 | { type: "placeCores"; from: "void" | "reserve" | "trash" | "self" | "field" | "ownSpirits" | "life" | "destroyed" | "paidSpirit" | ("void" | "reserve" | "trash" | "self" | "field" | "ownSpirits" | "life" | "destroyed" | "paidSpirit")[]; to: "reserve" | "trash" | "life" | "spirit" | "nexus" | "deckSide" | "self"; target?: "self" | "one" | "all"; anyField?: true; anySide?: true; targets?: number; targetsCounter?: EffectCounter; filter?: TargetFilter; fromInstanceId?: string; count: number | "all" | "any"; countCounter?: EffectCounter; upTo?: true; fillTo?: number; upToLevel?: number; orReserve?: true; excludeIds?: string[]; upToTargetId?: string; spread?: true; spreadRemaining?: number; spreadChosen?: string[]; gathered?: number; gatherNeed?: number; lifeTaken?: true; gatherPick?: string; noOwnBurst?: true; seimeiChecked?: true; excludeUltimate?: true; maxLife?: number } // excludeUltimate＝from:["field"]（持ち主が選ぶ形）でアルティメットのコアを取り元にしない（Q4877）。maxLife＝to:"life" でライフがこの数になるまでしか置かない（「ライフは最大5まで」Q19217）。 // from:"destroyed"＝破壊待機中のイベント対象のスピリットから取る（ownSpiritDestroyed の誘発の中だけ。保護・下限・消滅の判定は通さない。PENDING_STATE。BS22-038）。配列の from／ownSpirits（自分のスピリット。to:"self" のときは発生源自身を除く）／life／to:"self"／count:"any" は logic/actions/placeCoresGather.ts が処理し、どこから何個取るかは持ち主が選ぶ。gathered／gatherNeed／gatherPick は gather の内部用。 anyField＝置き先を自分のスピリットとネクサスの両方から選ぶ（同じ個体は2回選ばない）。anySide＝置き先を両陣営のスピリットから持ち主が選ぶ（to:"spirit" 専用。BS01-124。「スピリット1体」に自分・相手の別が無い場合の読み）。spread＝count個を別々の置き先に1個ずつ振り分ける。fillTo＝この数になるまで不足分だけ置く。upTo＝count は上限で0〜count の好きな数（2026-09-28 ユーザー決定）。spreadRemaining／spreadChosen／excludeIds／upToTargetId は内部用。noOwnBurst＝このアクションで自分のライフが減っても、その減少をきっかけに自分のバーストは発動を聞かない（BS21_PLAN §3 N14）
 | { type: "removeCores"; picked?: PickedTargets; side?: "opponent" | "own" | "any" | "both"; from?: ("spirit" | "nexus" | "field" | "reserve" | "trash" | "life")[]; to?: "reserve" | "trash" | "void" | "life"; target?: "one" | "spread" | "all" | "self" | "event"; targets?: number; filter?: TargetFilter; count: number | "all" | "toLowerLevel" | "any"; anyMax?: number; countCounter?: EffectCounter; targetsCounter?: EffectCounter; leaveAtLeast?: number; downTo?: number | "equalize"; chooser?: "owner"; spreadRemaining?: number; emptiedSoFar?: number; vanishedSoFar?: string[]; excludeIds?: string[]; sideIndex?: number; reserveOnly?: true; kyokaSettled?: true; soulChoiceTarget?: string; soulAnswers?: Record<string, boolean>; floorPayTarget?: string; floorPayAnswers?: Record<string, boolean | "paid">; floorPayRevealPick?: true; vanishPayTarget?: string; vanishPayAnswers?: Record<string, number> } // soulChoiceTarget＝[ソウルコア]を含めるかを持ち主に聞いている個体、soulAnswers＝個体ごとの答え（どちらも再入用の内部欄）。floorPayTarget/floorPayAnswers は coreFloorByPay の確認の答え（"paid"＝見せるコストの支払い済み）。soulAnswers と同じ再入用の内部欄。floorPayRevealPick＝見せる手札を選ぶ選択待ち // vanishPayTarget/vanishPayAnswers は vanishSaveByPay（BS24-038）の確認（置くコアの数。0＝消滅）の答え。同じ再入用の内部欄 // kyokaSettled は内部用（【強化】の加算対象でない内部派生。keywords/kyoka.ts）。 // reserveOnly＝「リザーブのコアN個を〜」の字義どおり、リザーブだけから払う（「Nコスト支払う」はフィールドのコアでも払えるのでそれと区別する。pay.ts の isReserveToll が外す）。コアを「取り除く」器（docs/design/CORE_UNIFY_REMOVE.md §3）。spreadRemaining/excludeIds/sideIndex/anyMax は内部用。count:"any"＝好きなだけ（取り除いた数を lastCores に書く）。to:"life"＝持ち主のライフへ置く。既定は[ソウルコア]を含めない
 | { type: "funsaiOnBlock" } // 内部専用：ブロック宣言時の同時発揮の列に並べる【粉砕】（blockDeclared.ts）。カードデータには書かない
 | { type: "fireShorai" } // 破壊済み（破壊待機中）のスピリットの【招雷】を発揮する（BS25-070-1）。すでに破壊されているので自己破壊はせず手札からの無償召喚だけ行う。対象は誘発が渡すイベント対象（targetInstanceId）
 | { type: "shoraiDecide"; targetInstanceId: string; mode: "battleEnd" | "destroyed"; costs?: number[]; zone?: "hand" | "trash" } // 内部専用：【招雷】の「発動しますか？」の確認への答えを受けて解決する（keywords/shorai.ts）。mode:"battleEnd"＝バトル終了時の自己破壊＋召喚／"destroyed"＝破壊済みの発揮（fireShorai の確認後）。カードデータには書かない
 | { type: "queueWhenSummonedInternal"; whenSummoned: { familyFilter?: FamilyFilter; action: EffectAction; optional?: true } } // 内部専用：追加コストの支払いで中断した召喚の再開後に、summon.whenSummoned を召喚時の列へ並べる
 | { type: "shoraiDestroySelfInternal"; targetInstanceId: string } // 内部専用：【招雷】の召喚の解決後に発動した側のスピリットを破壊する（Q4813：破壊時効果は召喚の後）。カードデータには書かない
 | { type: "shoraiTrashReturnInternal"; cardId: string; ask?: true } // 内部専用：trashReturnOnShoraiSummon の「戻しますか？」の確認とその答え（keywords/shorai.ts）。カードデータには書かない
 | { type: "shoraiTrashReturnCoreInternal"; cardId: string } // 内部専用：trashReturnOnShoraiSummon のコアを置く対象を選んだ再開（対象は ctx.targetInstanceId）。カードデータには書かない
 | { type: "endBattle" } // 今行っているバトルをただちに終了（BP比較・ライフダメージなし。バトル外はno-op）
 | { type: "swapBattler" } // バトルしている自分のスピリット1体を、疲労状態の自分のスピリット1体と入れ替える（テレポートチェンジ。バトル外・使用者がバトル非参加・疲労スピリット不在はno-op）
 | { type: "returnOwnNexusToDeckBottom"; filter?: TargetFilter } // 自分のネクサス1つ（filter に合うもの）を持ち主のデッキの下に戻す（破壊ではない。コスト用。選ぶのは持ち主）
 | { type: "lifeCrush"; count: number; countCounter?: EffectCounter; countMax?: number; dest?: "trash" | "void"; neverZero?: true } // 相手のライフのコアcount個を相手のリザーブへ。dest:"trash"は相手のトラッシュ（再利用されないぶんリソースが減る）、"void"はゲームから取り除く。neverZero＝**この効果によっては**相手のライフを0にしない（下限1。このアクション自身だけの下限）。ライフ0以下で勝敗決定
 | { type: "randomOpponentHandMagicDiscard" } // 内容を見ないで（＝ランダムに）選び、マジックカードならトラッシュへ、それ以外は手札に残す（誰も選ばないので決定的簡略化はしない。SEMANTICS_AUDIT.md §3.14）。手札0枚なら不発
 | { type: "heavyExhaust"; picked?: PickedTargets; filter?: TargetFilter; count?: number; countCounter?: EffectCounter; upTo?: true; escalate?: true; chooserIsTarget?: true; chosenByPlayer?: true; kyokaSettled?: true } // 相手のスピリットを重疲労させる。chooserIsTarget＝相手が自分のスピリットから選ぶ（非対話は実効BP最小）。既に重疲労の個体は候補外。escalate＝回復状態なら疲労、疲労状態なら重疲労。count 既定1・upTo＝0〜count。chosenByPlayer は内部フラグ。kyokaSettled は内部用（【強化】の体数加算の判断済み。keywords/kyoka.ts）
| { type: "refreshOwnNexus"; upTo?: true; chosenByPlayer?: true } // 自分の疲労状態のネクサス1つを回復させる。upTo＝指定そのものが任意（対話時は選ばずに終えられる）。chosenByPlayer は内部フラグ
| { type: "refresh"; target?: "self"; countCounter?: EffectCounter; filter?: TargetFilter; all?: boolean; anySide?: true; count?: number; chosenByPlayer?: true; eventTargetOnly?: true; thenLevelUpThisTurn?: true; thenCantAttackThisTurn?: true; thenBpIfCombined?: number; upTo?: true; kyokaSettled?: true } // thenBpIfCombined＝回復させた1体が合体スピリットのとき、さらにこのターンの間その1体をBP+する（SJ14-19。回復と同じ action で運ぶ）。 自分の疲労スピリット1体を回復（family は spiritHasFamily 判定＝付与系統も考慮）。eventTargetOnly＝誘発が渡す targetInstanceId だけを回復対象にする（選択しない）。chosenByPlayer は内部フラグ（これが無い targetInstanceId は誘発が渡すイベント対象であって回復対象ではない）。**interactiveTargets ならプレイヤーが選ぶ**（2026-08-23。候補1体なら聞かない）。count＝その体数まで回復（実効BP最大から順。cantAttackThisTurn は付与しない）。all も cantAttackThisTurn を付与しない。upTo の count は上限で、選ばずに終えたら以降も回復させない。thenCantAttackThisTurn＝回復させたそのスピリットはこのターンアタックできない。thenLevelUpThisTurn＝実際に回復させた対象へ levelUpThisTurn と同じ処理を続ける。kyokaSettled は内部用（【強化】の体数加算の判断済み。keywords/kyoka.ts）
| { type: "swapRested"; filter?: TargetFilter } // 両陣営のスピリットについて疲労状態の回復と回復状態の疲労を同時に行う（Q26587）
 | { type: "endAttackStepAfterBattle"; excludeCombined?: true; ifOwnLifeAtMost?: number; alsoOutsideBattle?: true } // バトル外はno-op（alsoOutsideBattle＝バトル外の相手効果による発揮でもそのままアタックステップを終了する。Q22606）。excludeCombined＝現在のバトルのアタッカー/ブロッカーのいずれかが合体スピリットなら不発。ifOwnLifeAtMost＝バトル終了時に、使った側のライフがこの値以下のときだけ終了する（使用時ではなく終了時に判定。BS23-081。Q25247・Q25248）
 | { type: "remainOnFieldSelf"; rested: boolean } // 発生源（self）がいま破壊待機中なら破壊を取り消してフィールドに残る（rested＝疲労状態で残す）。破壊待機でなければ何もしない。『破壊時』効果の中で、直前のアクションの結果を見てから使う（BS20-X02）
 | { type: "destroyBlockerAfterBattle" } // 現在のバトルのブロッカーを**バトル終了後**（＞７。【呪撃】と同じ位置）に破壊する予約を立てる（BattleState.endBattleDestroy）。
 // self は発生源自身（fieldEvent 側で selfMode:"source" を指定する）。コアが足りない／バトルがない／ブロッカーがいないときは不発（ログのみ）。
 // **支払いでレベルが下がっても予約は残る**（発揮はコストを払った時点で成立している。2026-08-16 ユーザー確認）。
 // 破壊そのものは通常の destroy 経路で解決するので、装甲・効果耐性は**バトル終了後のその時点**で判定される




 // 自分のトラッシュのスピリットカードを手札に戻す。costBudget＝countを無視し、コスト合計がbudget以下で好きなだけ（コスト最大から貪欲に選ぶ決定的簡略化）。anyCardType＝カード種別を問わない。vanillaFilter＝効果の記述を持たないカードのみ（isVanillaCard）。bravesOnly＝ブレイヴカードだけ（includeBravesの「両方」とは別軸）。colorFilter は静的なcolorsで判定。costSkipDraw＝そのドローステップのドローを支払いに使う（実際に戻せたときだけ GameState.drawStepSkipped を立てる）。keywordFilter は静的に持つエントリで判定、keywordFilterAny は OR。thenDestroyIfFamily＝戻したカードがその系統（配列＝OR）を持つときだけ続けて maxBp以下の相手スピリット1体を破壊。自動選択は末尾＝新しい方から（本来は選択の簡略化）。all＝countを無視しfamilyFilter該当カードすべて
 | { type: "settleDerived" } // その時点までに効果の中で待機に入った破壊・消滅の列を解決して確定する（「この効果発揮後」の区切り）。通常は効果の出口が自動で行うので、データには「この効果発揮後」の位置にだけ書く
 | { type: "uTrigger"; count: number; hitOncePerGameByName?: true; hit: EffectAction[]; hitBonus?: { need: number | "all"; pick?: CardPick; actions: EffectAction[] }[]; xu?: EffectAction[]; progress?: UTriggerProgress } // 【Uトリガー】。相手のデッキ上 count 枚をトラッシュへ置き、置いた札ごとにヒット／ガード／ミスを決める（デッキ破棄ではない。C2）。hit はヒットあり、hitBonus の need はヒット枚数（"all"＝count 枚すべて）で発揮。xu は段6b。hitOncePerGameByName＝ヒット効果をゲーム中に同名で1回だけ発揮する（BS28-065。Q19291：反転しても発揮したものとして数える。ガード・不ヒット・場離れは数えない）
 | { type: "loseGame"; side: "opponent" | "own" } // 効果で敗北させる（相手は負けたことになる）。side は効果の持ち主から見た負ける側
 | { type: "restartGame" } // お互いのカードすべてをデッキへ戻して切り直し、1ターン目からゲームを再開する（PB13-05）。ゲーム中に1回だけで、2回目以降は何もしない。除外ゾーンとライフは残る
 | { type: "noop" } // 何もしない。magicNegate の確認など、アクション解決以外の pendingChoice のプレースホルダ。カードデータには書かない
 | { type: "repeatCombinedAttackMarker" } // 何もしない目印。同じ個体が合体中のブレイヴの『合体アタック時』効果の後に「もう1度」を聞く（BS22-009）。実体は fireAgain への包み込み（combinedAttackRepeat.ts）
 | { type: "fireAgain"; action: EffectAction; confirmed?: true } // 解決後に「同じ効果をもう1度だけ発揮できる」と聞き、承諾されたら action をもう1度解決する（対象は選び直す）
 | { type: "borrowTrashSummonEffect"; nameExcludes?: string; chosenCardIndex?: number } // 自分のトラッシュのスピリットカード1枚の『召喚時』効果1つを、発生源の効果として発揮する（BS22-045）。chosenCardIndex は選択の再入用
 | { type: "repeatBurstEffect" } // 直前に自分が発動したバースト（GameState.lastBurstActivated）のアクションをもう1度解決する。対象は選び直す（P072。Q17811〜Q17813）。pay の then に置くと、選べる対象が無いときは疲労などのコストも払わない
 | { type: "peekOpponentBurst" } // 効果の持ち主だけが見る（盤面は変わらない）。PlayerState.peekedOpponentBurstCardId に控える。バーストが無ければ不発
 | { type: "peekOpponentHand" } // 相手の手札1枚を**内容を見ないで選び**（ランダム。SEMANTICS_AUDIT.md §3.14）、その内容だけを見る。PlayerState.peekedOpponentCardIds に積み、持ち主の PlayerView にだけ返す
| { type: "peekOpponentDeckTop" } // 相手のデッキの1番上の内容だけを見る（盤面は変わらない。BS26-021）。PlayerState.peekedOpponentDeckTop に控え、持ち主の PlayerView にだけ返す
 // all＝countを無視し、各自の手札すべて（枚数は各自バラバラ。count自体は0を置く）
 // countCounter指定時はcountを無視し、EffectCounterの値を破棄枚数として使う（0ならログのみ）
 | { type: "treatAsUnblocked"; when?: "blockerLevel1" | "levelAtLeastBlocker" | { blockerMaxBp: number } | { blockerMaxLevel: number } | { blockerBpBelowSelf: true } } // このバトルの解決で、when を満たせば BP を比べずブロックされなかったものとして扱う（when を省くと無条件）。blockerBpBelowSelf＝ブロッカーの実効BPが発生源（このスピリット）の実効BPより低いとき
 // 継続効果を期間つきで置く（ACTION_VOCABULARY §3）。対象は相手のスピリット、選ぶのは発生源の持ち主。
 // 内容をすべて既に持つ個体は候補にしない。all:true は個体を選ばず「条件に合うものすべて」をルールとして置く
 // （解決後に場に出たスピリットにも効く。いまは期間 turn だけ）。side と内容 bp は all のときだけ
 // target:"self" は「このスピリット自身をBP+」（旧 selfBuff 相当）：対象は常に発生源自身で、filter/side/count/targetInstanceIdは見ない
// target:"lastBuffed" は「そのスピリット」：直前の timedEffect が BP を上げた個体（state.lastBpBuffTargetId）に BP を足す。その個体が場にいなければ何もしない。content は bp のみ
 | { type: "timedEffect"; content: TimedContent[]; duration: "turn" | "battle" | "nextRefresh" | "nextOpponentAttackStep" | "step" | "firstAttack" | "beforeBlock" | "effect"; colorOptional?: true; count?: number | "any"; anyMax?: number; choosing?: true; chosenIds?: string[]; countCounter?: EffectCounter; filter?: TargetFilter; all?: true; side?: "own" | "both"; target?: "self" | "lastBuffed" | "lastTargets" | "nextAttack"; kyokaSettled?: true; picked?: PickedTargets; whileEntry?: true | { sourceInstanceId: string; effectId: string } } // whileEntry: true は宣言時の処理に続く BP+・シンボル追加（アタック時の期間の書いていない効果）の印。誘発の発火側（triggers.ts entryBinding）が発生源とエントリ id に束縛し直し、記録はそのエントリが有効な間だけ効く。kyokaSettled は内部用（【強化】の負のBP加算の判断済み。keywords/kyoka.ts）
 | { type: "markUnblockableByIceWallColorThisTurn" } // 【氷壁】を持つ自分のスピリット1体を指定し、このターンの間、その【氷壁】の色と同じ色の相手のスピリットからブロックされない（指定時点の色で記録。このターン中に【氷壁】が無効化されても保持＝Q25026〜Q25028）
 | { type: "pay"; cost: EffectAction; then: EffectAction; confirmed?: true; tax?: { source: string; target: string; phrase: string; verb: string }; costOnly?: true; onceRevert?: { instanceId: string; effectId: string }; eventTargetId?: string; limitByKeyword?: "kyoshu"; oncePerTurn?: true; paidChoosing?: true } // oncePerTurn＝この発生源・この効果 id でターンに1回まで（BS21_PLAN §2 の5。【強襲】と同じ中身だが【強襲】の回数・【強襲】を参照する効果には数えないので limitByKeyword は使わない） // costOnly＝then が空振りでもコストは払うので then は成立判定しない。「〜することで〜する」の汎用の器（COST_MODEL.md §1）：cost・thenとも書いてある数どおりに解決できるときだけ発揮する。対応typeは actions/pay.ts の PAYABLE_TYPES
 // 手札がdiscardCount枚未満なら不発（部分的な破棄はしない）。破棄は COST_MODEL.md §2どおり interactiveTargets 時は持ち主が1枚ずつ選び、自動選択は手札末尾
 // discardCountは選択の再入をまたいで「残り破棄枚数」を持ち回る（0になった時点でdrawCount枚ドロー）
 | { type: "coreDrainAllOthers"; rewardDraw?: true } // 両陣営。この効果で消滅した数ぶんボイドからselfへコアを置く（selfがnullならno-op）
 // rewardDraw指定時は、コアをselfへ置く代わりに消滅した数ぶん自分がドローする
 | { type: "grantKeywordThisTurn"; keyword: Keyword; filter?: TargetFilter } // 候補0体なら不発、対話時2体以上は選択
 | { type: "negateOwnBlockConstraint" } // 自分のスピリット1体が持つ cantBlock/cantBlockLowerBp を、このターンの間無効化する
 | { type: "endStepLock"; turns: number; locks: ("attackStep" | "deckMill" | "lifeChargeFromVoidOrReserve" | "summonTrigger")[] } // summonTrigger＝お互いの『このスピリットの召喚時』効果が発揮されない（noSummonTriggerByCostが読む）。turns 回数えるまで両陣営にかける（GameState.endStepLocks）
 | { type: "atTurnEnd"; action: EffectAction } // このターン終了時に action を解決する（記録はGameState.turnEndActions）。発生源が場を離れていても解決する（公式Q&A Q22394〜Q22396）
 | { type: "atEndStep"; action: EffectAction } // このターンのエンドステップに、エンドステップの誘発と同じ列で1回だけ解決する（記録はGameState.turnEndActions・atEndStep の印つき）。atTurnEnd は「エンドステップの誘発の後」なので別物。発生源が場を離れていても解決する（BS01-124）
 | { type: "atBattleEnd"; action: EffectAction; withSelf?: true } // いま進行中のバトルの終了時に1回だけ解決する予約（記録はGameState.battleEndActions。バトル終了時の段で解決する）。ブロッカーの『バトル終了時』の誘発の後、印の破壊と【光芒】の前になる。バトルの外で使われたときは予約しない（BS24-103）。withSelf＝予約した時点の発生源の個体を、解決時の self として運ぶ（BS26-062 の【招雷】発揮）
 | { type: "atBattleResolve"; action: EffectAction } // いま進行中のバトルの解決時に1回だけ解決する予約（記録はGameState.battleResolveActions）。BP を比べる前・ブロックされなければライフを減らす前に解決する（Q19168「はい、その通りです。」）。バトル解決を待たずにバトルが終わったときは解決せずに捨てる（BS25-X05）
 | { type: "burstMagicFreeOrThenPay"; cardId: string; payTiming?: "main" | "flash"; payCost?: number } // burstMagicFreeEffect（BS16-070）の選択肢の解決専用。keywords/burst.tsのtryBurstMagicFreeOrThenPayが積み、actions/control.tsのハンドラがchosenOptionの文言で分岐する
 | { type: "negateContinuousMagicByName"; nameIncludes: string } // 相手側が発揮中のendStepLockのうち、発生源カード名にこの文字列を含むものだけを解除する。トラッシュ・手札のカードには何もしない
 | { type: "lifeCoresBySymbolDiff"; selfBonusCounter?: EffectCounter } // onBlocked（self=アタッカー、targetInstanceId=ブロッカー）で解決。シンボル数の差が正のとき、その数ぶん相手のライフのコアを相手のリザーブへ（内部でlifeCrushへ委譲）。selfBonusCounter＝「この効果でシンボルの数を比べるとき」だけ自分に足すシンボル数（常時のシンボル追加にしない。軽減に効いてしまったため。2026-11-12）
 | { type: "battleLoserCoresToVoid" } // 直前のバトルで破壊された相手のスピリット上のコアすべてを、リザーブでなく**ボイド**へ送る。破壊待機中（コアが乗ったまま）に呼ぶ前提
 | { type: "extraTurnAfterThis" } // このターン終了後に、発生源の持ち主の追加ターンをもう1回行う（PlayerState.pendingExtraTurns に積み、PhaseManager.endTurn が消費）
 | { type: "extraTurnSteps" } // このターンのアタックステップ終了後に、コア・ドロー・リフレッシュ・メイン・アタックの各ステップを1回ずつ行う（GameState.extraTurnStepsPending）。自分のターンでなければ不発
 | { type: "extraAttackStep" } // アタックステップとエンドステップを順番にもう1回ずつ行う（GameState.extraAttackStepPending を立てる）。既に立っていれば何もしない
 | { type: "endAttackStep"; onlyOpponentTurn?: boolean } // 今行っているアタックステップの終了フラグを立てる（onlyOpponentTurn=true時は自分のターンなら発動しない）
 // interactiveTargets では**両プレイヤーが順に**色を選ぶ。選択の進捗は chosenOwn / chosenOpp / awaiting に持たせて再入する
 // （相手に選ばせる段は PendingChoice.actorPid で「選択者＝相手・実行者＝発生源の持ち主」にする）。
 // 自動選択は従来どおり、お互い自分フィールドで最多の色を自動指定する
 | { type: "resolveOwnBattleLoseTriggers"; instanceId: string; winnerKind?: "spirit" | "ultimate" } // **内部専用**。破壊待機の列で、敗者自身（合体中のブレイヴを含む）の『BPを比べ相手のスピリットに破壊されたとき』を発揮する。winnerKind は破壊が起きた時点で決めた勝者の種別（解決時に id から引き直さない。先に解決した効果で勝者が場を離れていても判定できる）
 | { type: "resolveOwnDestroyTriggers"; instanceId: string; byOpponent?: true; wasAttacker?: boolean } // **内部専用**。破壊された自身の『破壊時』効果を発揮する。破壊で誘発した効果の列に「自身の破壊時ぜんぶ」を1グループとして入れるために使う（TIMING_CHART.md）。wasAttacker は破壊が起きた時点で決めた「アタッカーだったか」（付与誘発の selfWasAttacker が読む。BS14-032）
 | { type: "resolveOwnVanishTriggers"; instanceId: string; byOpponent?: true } // **内部専用**。resolveOwnDestroyTriggers の消滅版。消滅した自身の『消滅時』効果を発揮する（BS25-020）
 | { type: "applyReviveOnDestroy"; instanceId: string; effectId: string } 
 | { type: "applyNexusReviveOnDestroy"; instanceId: string } 
 | { type: "resolveFushiSummon"; pid: PlayerId; cardId: string } // **内部専用**。破壊で誘発した効果の列に並ぶ【不死】1枚分。解決時にトラッシュからカードIDで引き直すので、位置がずれても動く // **内部専用**。指定した reviveOnDestr
 | { type: "resolveHandFreeSummon"; pid: PlayerId; cardId: string } // **内部専用**。破壊・アルティメットの召喚で誘発した効果の列に並ぶ、手札の「〜のときコストを支払わずに召喚できる」1枚分。解決時に手札からカードIDで引き直すoy エントリを適用する。上と同じ列に1グループとして入る
 | { type: "mutualDestroyChoice"; chosenOwn?: string; chosenOpp?: string; awaiting?: "own" | "opponent"; keywordExclude?: Keyword; eachOwn?: true } // keywordExclude＝そのキーワードを持たないスピリットだけが候補（一時付与・継続付与も見る）。destroyAllExceptChosenColorsと同じ二段階choice：発生源の持ち主→相手の順にフィールド（両陣営どちらでも可）から1体を指定し、2体（重複可）をそれぞれ破壊する。進捗はchosenOwn/chosenOpp/awaiting。自動選択は各プレイヤーが相手フィールドの実効BP最大（決定的簡略化）
 | { type: "mutualKeepChoice"; chosenOwn?: string; chosenOpp?: string; awaiting?: "own" | "opponent" } // mutualDestroyChoiceの否定版：各自は**自分の**フィールドから1体を指定し、その2体を除く両陣営のスピリットすべてを破壊する。破壊待機中のself自身は候補に含めない。自動選択は各自の実効BP最大（決定的簡略化）
 | { type: "summonSequence"; byFushi?: true; byBurst?: true; triggerOnly?: true; tail?: SummonTail } // byFushi＝【不死】による召喚として「自分のスピリットが召喚されたとき」を発火する（fieldEvent.fushiSummonOnlyの判定に使う）。**内部専用**：【転召】の対象選択で中断したとき、GameEngineがpendingChoice.queueへ積んで選択の解決後に合流させる
 | { type: "useMagicCard"; cardId: string; timing: "main" | "flash" | "triggerCounter"; paidCost: boolean; usedVia?: "majutsu"; inUse?: true; hitCardId?: string } // **内部専用**。ゾーンから抜いて支払いを済ませたマジック1枚を「使用」する（支払いの選択の後の続き。magic/effectUse.ts）
 | { type: "uTriggerCounterUse"; cardId: string; guard: boolean; ultimateInstanceId: string; hitCardId?: string } // **内部専用**。ヒットされた側が手札の【トリガーカウンター】1枚を使う（logic/uTriggerCounter.ts）。guard はヒットした札が guardIfHitCard に合ったこと。hitCardId＝カウンターが参照する「ヒットしたカード」（ダブルヒットなら使う側が選んだ1枚）
 | { type: "uTriggerCounterBraveAfter"; cardId: string; before: string[]; hitCardId?: string } // **内部専用**。【トリガーカウンター】のブレイヴの召喚が済んだあと、召喚したブレイヴの■を発揮し、後回しにした召喚時効果を並べる（logic/uTriggerCounter.ts）
 | { type: "finishMagicUse" } // **内部専用**。選択待ちで止まったマジックを、解決し終えた時点でトラッシュ（または変えた行き先）へ置く
 | { type: "resumeMagicAfterEffects"; cardId: string; timing: "main" | "flash" | "triggerCounter"; targetInstanceId?: string; paidCost: boolean; repeatSourceId?: string; triggers: MagicUsedDecision; hitCardId?: string } // **内部専用**。選択待ちで止まったマジックの、効果を解決し終えたあとの再発揮の確認と「マジックを使用したとき」の誘発
 | { type: "resumeMagicEntry"; cardId: string; effectId: string; hitCardId?: string } // **内部専用**。選択待ちで止まったマジックの残りのエントリ1つを、条件の判定から解決し直す
 | { type: "magicMirrorRepeat" } // 相手が直前に使用したマジックの効果を自分が使用したものとして解決し直す（対象・コストは無償の再現。GameState.lastMagicCast。相手の使用でなければ不発。[マジックミラー]自身は対象にできない＝連鎖ミラー防止）
 | { type: "magicFreeUseFromHandOrTegamoto"; colorFilter?: Color; familyFilter?: FamilyFilter } // 手札/手元(tegamoto)のマジック1枚をコストを支払わずに使用（任意。候補0なら不発）。自動選択は手札→手元の順でコスト最大（決定的簡略化）。paidCost=false で解決するので ownMagicUsed の paidCostOnly は連鎖しない。カード側で optional:true と併用する。anyTegamoto＝手元は使用権の無いカードも候補（Q3417）。familyFilter の配列＝OR
 | { type: "deployNexus"; from: "hand" | "trash"; alsoFrom?: "trash"; pendingZone?: "hand" | "trash"; colors?: Color[]; all?: boolean; nameContains?: string; optional?: boolean; deployIndex?: number; placeCores?: number } // deployIndex・placeCores は内部専用（置くコアの選択待ちからの再開。logic/summonCores.ts）。手札またはトラッシュから、指定色のネクサスカード1枚をコストを支払わず自分のフィールドに配置。nameContains と colors は AND。colors省略時は色を問わない。該当なしはno-op。all＝該当するネクサスカードをすべて配置。optional＝印刷テキストが「配置できる」の札に付ける（候補が1枚でも「配置しない」を選べる）。alsoFrom:"trash"＝手札とトラッシュのどちらからも選ぶ（BS25-062「手札/トラッシュにある」）。pendingZone は内部専用（alsoFrom の選択待ちからの再開）
 | { type: "levelOverrideOpponentNexuses"; level: number } // 相手の全ネクサスの timedLevel を level に設定（このターンの間）
 | { type: "levelAsSelfThisBattle"; level: number } // 発生源個体（self）をこのバトルの間 level として扱う（timedLevel への書き込み。BPもそのレベルの表になる。26系【レベルアップ】）
 | { type: "returnLastUsedMagicToHand"; explicitCardId?: string } // 直前に自分が使用したマジック（GameState.lastMagicUsed）がトラッシュにあれば手札に戻す。ownMagicUsed の中で使う＝効果発揮後に戻る（タイミングはバトル終了時ではない。2026-10-11 ユーザー確認）。explicitCardId＝遅延解決（atBattleEnd）のときの予約元のカードを指定し、間に別のマジックを使われてもこのカードを戻す（BS24-103）
 | { type: "exhaustOwnNexuses"; started?: true } // 自分の回復状態のネクサスを好きなだけ（0個も可）疲労させる。実際に疲労させた数を recordTargets に残す（counter lastTargetCount で数える）。疲労状態のネクサスは候補に出さない。started は内部専用（選び直しの再入で記録を消さない印）
 | { type: "nexusAsSpiritThisStep"; target?: "self"; filter?: TargetFilter; upTo?: true; placeCores?: true; until?: "battle"; levels: LevelDef[]; chosenId?: string } // ネクサス1つ（target:"self"＝自身、省略時は filter に合う1つ）を、このステップの終わりまでスピリットとして扱う（ネクサスの効果は発揮されない）。cost・系統はネクサスカードのまま、Lv表は levels。placeCores＝先に自分のリザーブのコア1個以上をそれに置く（数は使う人が選ぶ。非対話は1個。「フィールドから」は未対応）。同じインスタンスのまま field.nexuses→field.spirits へ移し、ステップの終わりに PhaseManager.endStepScoped が戻す（コア・疲労はそのまま）。upTo＝選ばずに終えられる（対話時は候補が1つでも聞く）。until:"battle"＝戻すのがバトルの終わり（バトル外ならステップの終わり）。chosenId は内部専用
 | { type: "treatOwnNexusesAsSpiritsThisTurn"; minCores?: number; cost: number; family: string[]; levels: LevelDef[] } // minCores個以上のコアが置かれた自分のネクサス（省略時1）を、このターンの間スピリットとして扱う。field.nexusesからfield.spiritsへ**同じインスタンスのまま**移し、asSpiritThisTurn で cost/family/levels を上書き。ターン終了時に PhaseManager.endTurn が生き残りを戻す（破壊された個体はトラッシュに残る）
 | { type: "destroyBrave"; side?: "opponent" | "both"; allHosts?: true; allBraves?: true; filter?: TargetFilter; hostKinds?: ("spirit" | "ultimate")[]; recordHost?: true } // 相手の合体スピリットのブレイヴだけを破壊する（従来形。side 省略＝相手）。recordHost＝破壊が成立したときだけ、そのホストを recordTargets に残す（BS28-083。then 側は timedEffect target:"lastTargets" で読む）。side:"both"＝両陣営（allHosts と併用のみ。「合体スピリットのブレイヴすべてを破壊する」BS25-016。lastDestroyedCount は最後に解決した陣営ぶんになる）。ホストは無傷で場に残る（BRAVE.md §6.5）。allHosts＝相手の合体スピリットすべてから1つずつ。省略時は1体ぶんで、複数なら選ぶ。allBraves＝allHosts と併用し各ホストのブレイヴすべて（同時破壊）。filter＝ブレイヴ個々への絞り込み。実際に破壊できた数は lastDestroyedCount に残す（効果を受けない・破壊されないブレイヴは数えない）ホストは無傷で場に残る（BRAVE.md §6.5）。allHosts＝相手の合体スピリットすべてから1つずつ。省略時は1体ぶんで、複数なら選ぶ。allBraves＝allHosts と併用し各ホストのブレイヴすべて（同時破壊）。filter＝ブレイヴ個々への絞り込み。実際に破壊できた数は lastDestroyedCount に残す（効果を受けない・破壊されないブレイヴは数えない） hostKinds＝ブレイヴの合体先の種別。省略時はスピリットだけ（合体アルティメットのブレイヴは「合体スピリットのブレイヴ」に当たらない。ULTIMATE_PLAN B13）。「合体スピリット/合体アルティメットのブレイヴ」は ["spirit","ultimate"]
 | { type: "destroyOwnBrave"; hostSelf?: true } // 自分のブレイヴ1つ（合体スピリットのブレイヴ／スピリット状態のブレイヴ）を使用者が選んで破壊し、そのカードを lastMoved に書く（BS23-075）
 | { type: "destroyBrave"; side: "own"; hostSelf: true; cardId: string } // side:"own"＝発生源（self＝合体スピリットのホスト）に合体している、カードIDが cardId のブレイヴだけを破壊する（ホストは残る。X07 の「このブレイヴを破壊することで」の支払い）
 | { type: "combineOwnBrave"; chosenBraveInstanceId?: string; hostSelf?: true; thenFireWhileCombinedTrigger?: TriggerEvent } // 効果から合体させる入口（メインステップの任意合体 GameAction "combineBrave" とは別）。合体先の候補は shared/summon.ts の braveCombineCandidates。自動選択は先頭。chosenBraveInstanceId は内部専用。hostSelf＝合体先を**発生源自身に固定**（host選択をスキップ）。thenFireWhileCombinedTrigger＝**合体が実際に成立したときだけ**、新たに合体したブレイヴの「trigger一致・whileCombined:true」の誘発を発揮（2026-09-07ユーザー確認。BRAVE.md §12.3〜12.4。ホスト自身の同条件エントリは fireTrigger の通常ループが拾うので、ここで拾うのはブレイヴが持ち込む分だけ）
 | { type: "refreshSelfBraveThenCombine" } // targetInstanceId＝fieldEventのイベント対象。**回復と合体はセット**＝selfが既に合体済み・バトル中・合体条件を満たさないなら回復もしない
 | { type: "borrowCombinedAttackEffect"; confirmed?: true; borrowInstanceId?: string } // 再入専用：借りる元のカード（選んだ後に「どの効果を借りるか」を聞き直すとき、その答えと一緒に戻すため）。合体スピリットのブレイヴ（発生源自身を含む）が持つ『合体アタック時』（onAttack whileCombined:true）効果を1つ選び、発生源自身（self＝合体スピリット。BRAVE.md §12）の効果として発揮する。レベル判定もself基準。同じ個体の借りるエントリ（triggered と指定アタック constraint）は effects の順にすべて発揮する（2026-11-16 ユーザー確認。#583）
 | { type: "directAttack"; constraint: Extract<ConstraintDef, { type: "canDirectAttack" }>; condition?: AuraCondition; optional?: true; designatedId?: string; confirmed?: true; then?: EffectAction[] } // アタック中に効果の解決の途中で指定アタックの相手を立てる（イリテバンが借りた指定。2026-11-16 ユーザー確認。#583）。optional＝指定は強制で「そのスピリットにアタックできる」の確認だけ任意（Q19704・Q19706・Q19707）。designatedId/confirmed は実行時専用。then＝指定した後に続ける効果で、指定した個体は subjectFilter.instanceIds に書き換えて入る。カードデータでは「この効果発揮後、〜を指定し、アタックできる」等だけに使い、ほかの指定アタックは constraint canDirectAttack で書く（2026-11-20 ユーザー決定。LM13-01）。【連鎖】などの条件は指定を立てる時点で判定する（2026-11-16 ユーザー指示）
 | { type: "removeOneOfAnyType"; picked?: PickedTargets; mode: "destroy" | "toHand" | "toDeckBottom"; types?: ("spirit" | "brave" | "nexus")[]; maxBpFromSelf?: true; count?: number; countCounter?: EffectCounter } // mode:"toDeckBottom"＝destroy/toHandの兄弟（スピリット/ブレイヴ/ネクサスで振り分け）。count/countCounter＝「◯につき」の複数回（countCounter優先。0ならログのみ。候補が尽きたぶんは不発）。複数ならinteractiveTargetsで1体ずつ選び、残り回数はresumeフレームへ。相手の**スピリット/ブレイヴ/ネクサスのどれか1つ**が対象。「ブレイヴ」は**合体中もスピリット状態も含む**（2026-09-02ユーザー確認）。合体中のブレイヴを選んだときはホストを残してそれだけが場を離れる。types＝候補をこの種別（配列＝OR）に絞る（省略時は3種すべて）。maxBpFromSelf＝self以下のみ（ネクサスは対象外）。自動選択はスピリット→合体中のブレイヴ→ネクサスの順に先頭
 | { type: "detachOpponentBrave"; allHosts?: true; minSymbols?: number; battlingOnly?: true; side?: "both"; filter?: TargetFilter; braveFilter?: TargetFilter } // 相手の合体スピリットを**分離させる**。⚠️ 効果による自分の分離（"detachBrave"。コア不要）とは**別の手順**で、「分離するときのコアの移動は相手が行う」＝ブレイヴの持ち主に「残すか・どのコアを置くか」を聞く（場を離れるときと同じ pendingBraveKeeps。BRAVE.md §12.5.1）。allHosts＝条件を満たす相手の合体スピリットすべて。省略時は1体ぶんで、複数なら効果の使用者が選ぶ（自動選択は先頭）。battlingOnly＝現在のバトルに参加している相手側のみ // side:"both"＝自分と相手の両方の合体スピリット（コアの移動は各ブレイヴの持ち主が行う）。filter＝ホスト（合体スピリット）への絞り込み、braveFilter＝分離させるブレイヴ個々への絞り込み。allHosts と併用
 | { type: "detachBrave"; combineToChosenSpirit?: true; thenRefreshHost?: true; detachedBraveInstanceId?: string } // 効果によるブレイヴの分離（BRAVE.md §12.5：コアは要らない。detachBravesOnLeave とは別の手順）。分離元ホストは ctx.targetInstanceId、無ければ自分の合体スピリット1体から選ぶ（自動選択は先頭）。分離したブレイヴはホストの疲労状態を引き継ぐ。combineToChosenSpirit＝分離後に自分のスピリット1体へ合体できる（任意。自動選択は合体させず終える＝bravesOnly自動フォールバックと同じ簡略化）。thenRefreshHost＝分離した直後にホストだけ回復（ブレイヴは回復しない）。detachedBraveInstanceId は内部専用
 | { type: "summon"; from: "hand"; declinable?: true; reserveOnly?: true; symbolCount?: number; costSacrificeChosen?: true; colorFilter?: Color | Color[]; sameFamilyAsSelf?: boolean; familyFilter?: FamilyFilter; costFilter?: number | { max?: number; min?: number; in?: number[] }; nameIncludes?: string; maxCostFromOwnTrashCores?: true; count?: number; keywordFilter?: Keyword; skipTensho?: true; payCost?: true; costPaidAsIfCounter?: EffectCounter; skipOnSummon?: true; cancelable?: true; bravesOnly?: true; combinableWithSelf?: true; combineToSelf?: true; combineToLastTarget?: true; destroyAtBattleEnd?: true; costDestroyOwnSpiritSameCost?: true; combineHandIndex?: number; repeatWhileChosen?: true; thenDraw?: number; spiritStateOnly?: true; combineNameIncludes?: string; thenRefreshCombinedHost?: true; upTo?: true; alsoFrom?: "trash"; nameExcludes?: string; namePair?: string[]; namePairUsed?: string[]; nameExcludesSelf?: true; requireCandidate?: true; costBudget?: number; costBudgetSpent?: number; summonedBy?: string; pendingZone?: "hand" | "trash"; zoneBounds?: { hand: number; trash: number } /* 内部用。alsoFrom で、効果を始めた時点の手札・トラッシュの枚数（途中で来たカードは同時の召喚なので選べない。COST_MODEL §11） */; countCounter?: EffectCounter; chooseEach?: true; whenSummoned?: { familyFilter?: FamilyFilter; action: EffectAction; optional?: true } } // whenSummoned＝「この効果で〜が召喚されたとき」。召喚できたカードが familyFilter に合うときだけ、召喚されたカードの『召喚時』と同じ列（ターンプレイヤーが順を決める）へ action を発生源の誘発として並べる。optional＝「〜できる」（列で順番が来たとき確認する）。 // costPaidAsIfCounter＝payCost 併用：通常のコストのうちカウンタの値ぶんを支払ったものとして扱う（BS22-073。0未満にはならない）。countCounter＝count×カウンタの枚数を1体ずつ召喚（対話中は持ち主が1枚ずつ必ず選ぶ。非対話はコスト最大から）。chooseEach・pendingZone・combineHandIndex は内部専用。alsoFrom:"trash"＝手札とトラッシュの合計でcount枚まで（upToと組み合わせる）。nameExcludesSelf＝発生源自身と同じカード名を除く（発生源が不在なら無視）。summonedBy＝CardInstance.summonedBy に記録する経路（未指定は"freeEffect"。【Fチェンジ】は"fchange"）。requireCandidate＝手札に候補が1枚もなければ起動自体を拒否（RuleValidator.validateActivateAbility が summonFromHandFreeCandidateMatches で事前判定。2026-10-08 blindテスト指摘で簡略化から変更）。spiritStateOnly（bravesOnly併用）＝合体先を選ばせず**スピリット状態のまま**召喚（combineToSelfの逆）。repeatWhileChosen＝「好きなだけ」召喚（BRAVE.md §12.6。自動選択はコスト最大から貪欲に候補が尽きるまですべてスピリット状態で出す簡略化）。costBudget＝コスト合計の上限（BS19-042「コスト合計12まで」。repeatWhileChosen と組み合わせ、予算に収まる候補だけを対話では選ばせ非対話では貪欲に選ぶ。costBudgetSpent は中断再開用の内部記録）。thenDraw＝実際に召喚できたときだけドロー。combinableWithSelf（bravesOnly併用。【抜刀】）＝候補を、合体条件が発生源に合うブレイヴだけにする（合体禁止中でも残す＝Q798。コストの数え方は braveCombinableWithHost）。combineToLastTarget（bravesOnly併用）＝直前の指定（designate）の1体に**直接合体**して召喚する（合体できないときは召喚しない。BS23 X13-11）。destroyAtBattleEnd＝召喚したカードにバトル終了時の破壊の印を付ける。combineToSelf（bravesOnly併用）＝**発生源自身に直接合体**する（条件を満たさないときはスピリット状態）。bravesOnly＝候補がブレイヴカードだけで、常に合体先（ダイレクトブレイヴ／スピリット状態）を選ばせる（スキップ＝単体召喚）。costDestroyOwnSpiritSameCost＝自分のスピリット1体の破壊がコストで、**破壊したスピリットと同じコストのブレイヴカードだけ**が候補（成立しなければ発動しない＝破壊も起きない。解決後は破壊したコストをcostFilterに積んで再入）。combineNameIncludes＝合体先をカード名の部分一致で絞る（候補が無ければ発動しない）。thenRefreshCombinedHost＝実際に合体できたときだけ合体先を回復。cancelable＝候補が1枚でも必ず選択を出し、やめられる（やめた場合は起動能力の「ターンに1回」も消費しない＝doActivateAbility が PendingChoice.revertActivated で巻き戻す）。payCost＝**通常の召喚コストを支払う**（払えなければ不発）。アクション名のFreeは既定の挙動で、payCostはその例外。skipOnSummon＝召喚時効果と「召喚されたとき」の誘発を発揮させない（効果文に明記があるカードだけ。既定では発揮する＝2026-08-17修正）。maxCostFromOwnTrashCores＝「自分のトラッシュにあるコアの数以下のコスト」が上限。色の配列＝OR。自動選択は条件を満たすコスト最大の1枚（同コストは手札の先頭側。決定的簡略化）。維持コアはリザーブから置き、不足なら不発。sameFamilyAsSelf＝発生源と系統を1つ以上共通。costFilter は完全一致（{in}はいずれかのコストと一致）。count＝「count枚まで」の複数体召喚（コスト最大から貪欲に選び、維持コアが払えなくなった時点で打ち切り。自動選択のみ）。skipTensho＝召喚後の【転召】解決をスキップ（既定はコストを払わない召喚でも転召は必ず行うが、この効果は転召を発揮したものとして扱う旨の記載があるため例外） // namePair＝指定した名前を1枚ずつ（alsoFrom 併用。名前ごとに1枚まで。SJ14-12）。namePairUsed は選び済みの名前（内部用）
 | { type: "destructionCoresToOwnSpirit" } // 破壊時：selfが破壊直前に置いていたコア数（coresAtDestruction）ぶんを、リザーブから自分の実効BP最大のスピリットへ移す（destroySpiritがリザーブへ移した分の付け替え。対象がいなければリザーブに残る。決定的簡略化）
 // targetInstanceIdが見つからなければ不発（ログのみ）
 | { type: "reviveLastDestroyedNexus"; coreCost?: number; costFrom?: "ownFieldOrReserve" } // costFrom:"ownFieldOrReserve"＝コストをself上ではなく自分のフィールド/リザーブのコアから払う（リザーブ優先）。coreCost省略時はself上のコアすべて。コア不足なら不発。GameState.lastDestroyedNexus をトラッシュから戻す
 | { type: "negateLifeDamageFromTarget"; picked?: PickedTargets; cap?: number; filter?: TargetFilter; includeEffects?: true } // cap 指定時は「減らない」ではなく「このターン、それから合計capしか減らされない」（lifeCap。filter で相手のスピリットを絞る）。対象のアタックでは、このターン自分のライフが減らない（CardInstance.lifeDamageNegatedFor）。includeEffects＝対象のスピリットの**効果**によるライフ減少（lifeCrush 等）も減らない（BS19-106「アタック/効果によって」）。対話中は対象を持ち主が選び、非対話はBP最大の相手
 | { type: "returnToHandEachHeavyArmorColor"; remainingColors?: Color[] } // selfが**その時点で実際に持つ【重装甲】の色**（静的keyword＋heavyArmorColorsGranted。hasHeavyArmorAgainstと同じ元データ）ごとに、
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
 | { type: "sequence"; actions: EffectAction[]; keepScope?: true; passEventTarget?: true } // passEventTarget＝誘発が渡すイベント対象を各アクションにも渡す（既定は渡さない。eventSourceAsTarget の後ろの removeCores target:"event" 用）。keepScope＝記録の枠を新しく作らない（外の「〜したなら」が中の記録を読む）。効果文の「Aする。その後、Bする。」（CONJUNCTION.md）：actionsを常に順番どおり全部解決する。Aが不完全にしか解決できなくてもBは解決する（例：疲労させる対象がいなくてもその後の回復は行う）。選択で中断したら残りは resolveInOrder が再開スタックへ積む
 | { type: "simultaneous"; actions: EffectAction[]; choosing?: true; chosenIds?: string[]; picked?: PickedTargets; memberChosen?: string[][]; choosingMember?: number } // 「Aして、B」＝同時（CONJUNCTION.md）。対象をすべて集めて1回で破壊待機に入れる。書けるのは destroy{all}・destroy{target:"self"}・destroy{side:"own", count:数}、および return メンバー（return{to:"deckBottom", leaveCount}・if の then の return{to:"hand"}。Q19172：デッキの下へ戻す体と手札に戻す体を同時に指定する。BS25-X06）。choosing／chosenIds・memberChosen／choosingMember は内部用
 | { type: "chooseActionMode"; modes: { label: string; actions: EffectAction[] }[]; chooser?: "opponent" } // 効果文の「〜する。**または**、〜する」。使用者が modes からどれか1つを選び、その actions を順に解決する
 // 選択肢は**常に全部出す**：破壊は「〜することで」ではないので、対象が足りなくても発揮でき、いる分だけ破壊する
 // （2026-08-16 ユーザー確認。docs/design/COST_MODEL.md の「コストではない」側）。
 // interactiveTargets が無い（テスト・自動解決）ときは modes の先頭を選ぶ決定的簡略化
 | { type: "revealReturnToDeck"; toTop?: true; placed?: number } // 公開ゾーンの残りをデッキの下へ戻す。**戻す順番は1枚ずつ選ばせる**（スキップで現在の順のまま）。toTop＝デッキの**上**へ（先に選んだカードが上＝次に引くカード）
 // pickCountが数値（2以上）のとき「N枚まで」＝1枚ずつ選び、途中でやめられる（BS16-044）。非対話時は
 // matchesPickに合うものを前からN枚まで自動で選ぶ
 | { type: "moveCards"; unlessSameNameOnField?: true; from: "trash" | "hand" | "revealed" | "deck"; declinable?: true; side?: "opponent"; chooserIsTarget?: true; pick?: CardPick; count: number | "all"; upTo?: true; exact?: true; countCounter?: EffectCounter; costBudget?: number; onlyEventCard?: true; onlyCardIds?: string[]; hitCardOnly?: true; dest: "hand" | "deckTop" | "deckBottom" | "deckTopOrBottom" | "summon" | "placeNexus" | "cast" | "summonOrPlace" | "tegamoto" | "activateBurst" | "trash" | "exMark"; exColor?: Color; downTo?: number; optional?: true; ask?: true; askAll?: true; handDiscardModApplied?: true; ignoreBurstCondition?: true; ignoreSummonCondition?: true; tensho?: "asIfDone" | "none"; noSummonEffects?: true; orHand?: true; returnToDeckBottomAtEndStep?: true; pay?: "cost" | "fieldCoresOnly"; reserveOnly?: true; skipOnSummon?: true; skipTensho?: true; summonedBy?: string; requireCandidate?: true; lastMovedOnly?: true; fromEvent?: true; revealed?: true; destroyAtBattleEnd?: true; picked?: number[]; done?: string[]; asked?: true; combineIndex?: number; combineToEach?: { filter: TargetFilter }; combinePairs?: { hostId: string; deckIdx: number }[]; combineSkipped?: string[] } // カードを選んで動かす統合の器。combineToEach＝from:"deck" dest:"summon" 専用。filter に合う自分のスピリットそれぞれに別のデッキのブレイヴを1枚ずつ、全員ぶん選んでから同時に直接合体で召喚する（combinePairs は選び途中の組・内部用。ホストごとに「付けない」で飛ばせる＝combineSkipped）。combineIndex は内部用（ブレイヴの合体先の選択待ちからの再開。BRAVE.md §12.6）。from:"deck"＝自分のデッキ全体から選ぶ（選ぶ本人にだけ中身を見せる。PendingChoice.cardIds）。ask＝「〜すべてを〜できる」：動かす前に「発動する」を1回確認する（断れば動かさず次の手順へ。候補0枚なら聞かない。非対話は発動する扱い）。askAll＝from:"revealed"＋count:"all"＋pick の一括召喚の前に、召喚できる候補が1枚以上あるときだけ1回確認する（断れば召喚せず、カードは公開ゾーンに残る。BS28-034）。handDiscardModApplied は内部用（ownHandDiscardMod の減算済みの印。count を直して入り直したあとの再入で二重に引かない）。picked・done・asked は内部用。countCounter＝count×カウンタの値を枚数に。costBudget＝「コスト合計N以下」（大きい順に自動で選ぶ簡略化）。onlyEventCard＝きっかけの破壊で落ちたカードだけ（burst.destroyedAsTarget が targetInstanceId の枠に入れた cardId）。chooserIsTarget＝ゾーンの持ち主が選ぶ（「相手は、相手の手札1枚を〜」）。lastMovedOnly＝直前の動作で動いたカードだけ（同じ cardId は区別しない簡略化）。fromEvent＝from:"trash"限定、その回に破棄されたカード（state.lastDeckMill）だけ。dest の summon/placeNexus/cast は1枚ずつ送ってから残りを選び直す。exact＝upTo と併用し、ちょうど count 枚か0枚（途中でやめたり候補が足りないときは1枚も動かさない）。pay 省略時はコストを支払わない。pay:"cost"＝通常のコスト（リザーブとフィールドのコア）、"fieldCoresOnly"＝フィールドのコアだけ（placeNexus）。summonedBy＝召喚経路の記録（【Fチェンジ】は "fchange"、【操霊】は "soryo"＝selfSummonCost.viaSoryo もこれで判じる）。requireCandidate＝候補が1枚も無ければ起動そのものを断る（RuleValidator）。downTo＝from:"hand" で手札がこの枚数になるまで（count を解いた時点の手札で決める）。手札から dest:"trash" は「破棄する」（手札を破棄できない効果があれば何もしない）。「好きなだけ破棄する」は count:"all"＋upTo。from:"revealed"＝pick を書かず count:"all" で dest がデッキ/トラッシュ/手札なら「残り」（deckTopOrBottom＝上か下かを1回選ぶ。デッキへは戻す順番を選ばせる）、それ以外は選んだカードを1枚ずつ revealApplyOne へ送る。count:1 の自動選択はコスト最大、2以上は前から。lastMoved は書かない：オープンの記録を「オープンしたカードが〜なら」が読むため
 | { type: "removeDeckFromGame" } // 自分のデッキすべてを除外ゾーン（PlayerState.excludedCards。保存則は数える）へ移す。以後どのゾーンにも戻らない
 | { type: "shuffleDeck" } // 自分のデッキをシャッフルする
 | { type: "skipDrawStep" } // このドローステップのドローを行わない（「ドローしないことで」の支払い。step.beforeDraw から呼ぶ）
 | { type: "designate"; picked?: PickedTargets; side?: "own" | "opponent"; filter?: TargetFilter; count?: number; upTo?: true; add?: true; chosen?: string[]; awaiting?: true } // 選んだ個体を直前の対象（recordTargets）に書き、後ろの効果は filter.lastTarget で使う。相手側は装甲などの「指定されない」を通す。add＝直前の指定を消さずに足す。chosen／awaiting は内部用
 | { type: "revealOpen"; declared?: "match"; from?: "ownDeck" | "opponentDeck" | "burst"; count?: number; countCounter?: EffectCounter; countPer?: { ownColorTotal: Color } | { ownNexuses: true } | { ownSymbols: Color } | { keishoExcluded: true }; countFromSelfLevel?: true; destroySelfIf?: CardPick } // デッキの上からオープンするだけ（バーストならバーストをオープン）。公開ゾーン（GameState.revealedCards）に置き、lastMoved に書く。選ぶ・残りを送るのは moveCards from:"revealed"
 | { type: "revealApplyOne"; cardId: string; srcPid: PlayerId; fromRevealed?: true; fromDeck?: true; dest?: "hand" | "summon" | "summonOrPlace" | "cast" | "placeNexus" | "tegamoto" | "deckBottom" | "activateBurst" | "trash"; ignoreBurstCondition?: true; ignoreSummonCondition?: true; tensho?: "asIfDone" | "none"; noSummonEffects?: true; orHand?: true; returnToDeckBottomAtEndStep?: true; destroyAtBattleEnd?: true; pay?: "cost"; surchargePrepaid?: true; placeCores?: number; braveTargetInstanceId?: string; declinable?: true } // declinable＝moveCards の任意の印の引き継ぎ（支払いの選択待ちで「しない」を選べる。内部用）。fromDeck＝srcPid のデッキから抜く（置くコアの待ちの間はデッキへ戻しておく。fromRevealed の公開ゾーン版）。braveTargetInstanceId＝ブレイヴを直接合体させる先（moveCards from:"deck" の合体先の選択結果）。placeCores＝置くコアの選択待ちで選ばれた数（内部用。付いていれば pay:"cost" のコストと余分は待ちで払い済み。summonCores.ts）。surchargePrepaid＝召喚の余分の支払いを払い済み（内部用）。pay:"cost"＝dest:"summon" で通常の召喚コストも支払う（リザーブだけ）。内部専用：revealで選ばれた1枚（元のゾーンから取り除き済み）を dest へ送る。【転召】の対象選択から再開する経路もここを通る
 | { type: "revealRest"; destPid: PlayerId; rest?: "trash" | "deckTop" | "deckBottom" | "deckTopOrBottom" | "hand"; pool?: string[]; placed?: number } // 内部専用：revealで選ばれなかった残りをrest先へ送る。デッキへ戻すときは1枚ずつ順番を選ばせる（destPidが持ち主。相手のデッキでも選ぶのはctx.owner）
 | { type: "summonBatchFlush" } // 内部専用：オープンから複数体を同時に召喚し終えたあと、後回しにした召喚時効果をまとめて発揮する（summon.ts flushSummonBatch）
 | { type: "revealFinishSummon"; noSummonEffects?: true } // 内部専用：revealApplyOneのdest:summon（tensho既定）で【転召】の対象選択から中断したときの続き。selfが召喚済みのインスタンス
 | { type: "grantFamilyChoiceAll"; targetFamily: string } // targetFamily持ちが自分のフィールドにも手札にも1枚もなければ不発。あれば全系統から選び、CardInstance.lentChoiceFamily に載せた仮想発生源を積む（lendSelfThisTurnと同じ貸与。以後は familyGrant の familyFromChoice エントリが継続付与する）
 | { type: "linkNexusCoresChoice"; designated?: string } // 自分のネクサス1つの指定は必須。「同じとして扱うことができる」なので、指定したあと扱うかを確認する（designated＝指定済みのネクサス。2026-11-12 ユーザー確認：「〜できる」は確認式）。扱えばそのネクサスの coresLinkedTo に self の instanceId を設定する（selfがnullなら不発）
 // what の値を1つ指定し、then の中の declared を実際の値に置き換えて解決する（DECLARE_UNIFY）。picked は再開用
 | { type: "replayOpponentSummonEffect"; chosenId?: string } // バーストのきっかけになった相手の『召喚時』効果を、自分のスピリット1体（選ぶ）が発揮したものとして解決する（BURST.md §7.4。BS18-081）。条件・任意はエントリごとには見ない
 | { type: "revealHandCard"; pick?: CardPick } // 自分の手札の条件に合う1枚を移さずに相手へ見せ、lastMoved に載せる（pay の cost に置く。選べる札は pay が then の解決できるものに絞る）
 | { type: "revealOpponentBurst" } // 相手のバーストを両者に公開する（セットされたまま。lastMoved に載せるので続きは if { last } と discardOpponentBurst）。peekOpponentBurst は持ち主だけが見る別物
 | { type: "fireSoryoSelf" } // このスピリット自身の【操霊】（keyword:"soryo" の召喚時効果）の中身をそのまま発揮する（26RBS02-023。レベルが合うものだけ）
 | { type: "fireEffect"; trigger: "onSummon" | "onDestroy" | "onBlock" | "onBattleStart"; all?: true; filter?: TargetFilter; oneEffect?: true; soryoOnly?: true; dokubaOnly?: true; count?: number; bunshinOnly?: true; ofSelf?: true; chosenId?: string; instanceIds?: string[]; awaitingPick?: true; choosing?: true; chosenIds?: string[] } // chosenId・instanceIds・awaitingPick・choosing・chosenIds は再開用（awaitingPick＝【分身】のスピリット選択の答えが targetInstanceId で戻ってくる。choosing／chosenIds＝count 上限のトグル選択の途中経過）。bunshinOnly＝【分身】の節を、誘発の種類（召喚時／破壊時）と条件を問わず直接解決する（trigger は使わない）。dokubaOnly＝【毒刃】の節だけを発揮させる（BS28-017・074）。count＝all と併用し、候補がこの数を超えるときは持ち主がこの数まで選ぶ（BS28-017「自分のスピリット3体の【毒刃】」）。ofSelf＝候補を発生源自身だけにする（BS23-060「このスピリットが持つ【分身】」）
 | { type: "declare"; optional?: true; what: "color" | "family" | "cost" | "level" | "name" | "count"; options?: (string | number)[]; from?: "spirits" | "nexuses"; fromSide?: "opponent"; minSameName?: number; chooser?: "opponent" | "each"; autoFrom?: { ownTrash: CardPick }; then: EffectAction; picked?: Partial<Record<PlayerId, string | number>> }
 | { type: "if"; cond?: IfCond; then: EffectAction; else?: EffectAction; oncePerTurn?: string; rensa?: true } // 「〜とき／〜なら」（docs/design/IF_UNIFY.md §5）。oncePerTurn は then の「ターンに1回」の枠名（発生源の個体ごと。条件を満たさなかった発火では枠を使わない。エントリ全体の oncePerTurn との違い。BS22 X01・X13-01）
 | { type: "takeLast"; pick: CardPick; to: "hand" | "summon"; skipOnSummon?: true } // 直前に動いたカード（record.ts）のうち pick に合う最後の1枚を、まだトラッシュにあれば to へ（「その後、トラッシュにあるそのカード」）
 | { type: "grantKeywordToHandCard"; keyword: Keyword; familyFilter?: FamilyFilter; cardType?: "spirit" | "nexus" | "magic"; all?: true } // 自分の手札の条件一致カード1枚に、このターンの間キーワードを付与（PlayerState.tempHandKeywordGrants。自動選択は手札末尾。付与はcardId単位＝同名重複カードにも効く簡略化）。all＝選択を挟まず条件一致する手札カードすべて
 | { type: "tenshoResume"; dest: "trash" | "void"; stage: "afterTargetTrigger" | "afterEvent"; skipSubstitute?: true } // 【転召】の途中で**誘発が選択待ちを立てた**ときの再開専用（内部専用）。手順は「コアを外す＋対象スピリットの効果発揮 → 対象の消滅 → 召喚時効果」で、**消滅は効果の発揮が解決しきってから**（2026-08-13ユーザー確認）。stage:"afterTargetTrigger"＝『転召の対象になったとき』の誘発の後（置換の判断から再開）、"afterEvent"＝『転召が解決したとき』の誘発の後（コア処理と消滅だけ）
 | { type: "tenshoCoreDump"; dest: "trash" | "void" } // 【転召】のpendingChoice再開専用。維持コア割れは既存の消滅処理（destroySpirit "deplete"）に委ねる
 | { type: "markNoRefreshTarget"; picked?: PickedTargets } // 相手の疲労状態のスピリット1体を「回復できない」と指定する。発生源＝selfに noRefreshTargetInstanceId として記録し、**selfが疲労状態で持ち主のフィールドにいる間**だけ効く（PhaseManagerのリフレッシュステップがisRefreshBlockedByMarkで参照）。対象は実効BP最大の1体を自動選択する決定的簡略化（アタック宣言中に発火しうるため pendingChoice を立てない）
 | { type: "exhaustPayDecide"; targetInstanceId: string; sourceInstanceId: string; effectId: string; causePid: PlayerId; causeType: CardType; bofuSourcePid?: PlayerId | undefined; bofuSourceInstanceId?: string | undefined; ask?: true } // **内部専用**：kind:"exhaustPreventByPay" の「払って疲労を防ぐか」の確認専用。chosenOption が「払う」ならコストを払って疲労せず、それ以外は疲労させる
 | { type: "payNegateDecide"; targetInstanceId: string; discardCount: number; sourceName: string; resume: EffectAction; once?: { sourceInstanceId: string; effectId: string } } // once＝oncePerTurn の耐性で、払ったときに「ターンに1回」を消費する印。 // 「自分の手札1枚を破棄することで、その効果を受けない」の**確認専用**（内部専用）。答えを GameState.payNegateDecision に置いてから resume を解決し直す。スキップでも resume を解決するので requestCardChoice の resolveOnSkip を立てる
 | { type: "tenshoSubstituteChoice"; dest: "trash" | "void"; exhaustInstanceId?: string } // 【転召】置換（constraint "tenshoCoreSubstitute"）の任意発動の再開専用（内部専用）。chosenOption が「疲労する」なら疲労してコアを維持、それ以外は通常どおりコアをdestへ。exhaustInstanceId＝**selfでなくこのインスタンス**（宣言した発生源＝ネクサス）を疲労させる
 | { type: "toTegamoto"; count: number | "any"; upTo?: number; pick?: CardPick; placed?: string[]; awaitingSkip?: true; anyMax?: number } // count:"any"＝好きなだけ（0枚も可）。手元のカードは置いた効果を問わず手札と同様に使える（2026-11-29 ユーザー）。lastMoved に書く。placed／awaitingSkip／anyMax は内部用（anyMax は pay が後半を解決しきれる数として渡す上限）
 // **置くのを全部済ませてからまとめてドローする**。1枚ごとにドローすると、引いたマジックカードをそのまま次に置けてデッキが尽きるまで回せてしまう（drawPerHandDiscard と同じ不具合。2026-08-10 修正）。
 // interactiveTargets時はcard choice（cardZone:"hand"、optional=スキップ可）を1枚ずつ繰り返し、スキップ・max到達・手札のマジックが尽きた時点でドロー。自動時は該当カードをmax枚まで（未指定なら全部）一括移動して同数ドロー（決定的簡略化）
 // placedSoFar / awaitingSkip は解決の途中経過を持ち回る内部フィールドで、cards.json には書かない
 // **破棄をすべて済ませてからまとめてドローする**。1枚破棄するたびにドローすると、引いたカードをまた破棄できてデッキが尽きるまで回せてしまう（2026-08-10 に実対戦で発覚）。
 // discardedSoFar / awaitingSkip は内部フィールド（awaitingSkip は「スキップされて戻ってきた＝破棄終了」の目印）
 | { type: "lendSelfThisTurn" } // このマジック自身を、このターンの間だけ自分の仮想発生源（PlayerState.turnVirtualInstances）として場に置いたものとして扱う。
 | { type: "targetChoiceLendThisTurn"; filter?: TargetFilter; side?: "own"; sourceCardId?: string } // sourceCardId は内部用（選択待ちから再開するときのマジックのカードID）。 「スピリット1体は」（どちらの陣営でもよい）を選び、このターンの間その1体だけへ効果を貸す。colorChoiceLendThisTurnの対象インスタンス版（CardInstance.lentChoiceInstanceId）
 // 同じカードの他の効果エントリ（levels:null必須）が effectSources() 経由で継続効果として一斉に有効になる（TURN_EFFECT_SOURCES.md §3）
 // **1つのアクションにまとめてあるのが要点**：疲労（コスト）と貸与（効果）を別エントリに分けると確認が2回に割れて「疲労だけして効果が出ない」が起きる（2026-08-10 修正）
 // 既に疲労している場合は支払えないので不発（ログのみ）
 | { type: "lendSelfThisGame" } // 積む先が PlayerState.gameVirtualInstances（消えない）になるだけで、貸与の仕組みは同一
 | { type: "lendSelfThisBattle" } // 積む先が PlayerState.battleVirtualInstances になるだけで、貸与の仕組みは同一
 | { type: "placeSelfOnField" } // このマジック自身を、破棄条件を満たすまで自分のフィールド（PlayerState.field.magics）に置く。
 // 使用直後（トラッシュへ置かれた直後）のこのカードをトラッシュから取り上げて移す。同じカードの他の効果エントリ（levels:null）が
 // effectSources() 経由で継続効果・fieldEvent として効き始める（BS19-099 等）
 | { type: "trashSelfFromField" } // フィールドに置いてあるこのマジック自身（self）を持ち主のトラッシュへ破棄する（破棄条件の fieldEvent の action）
 // clearBattle でリセットされるため、同じターンの2回目のバトルには持ち越さない。効果テキストが「このバトルの間」のマジックはこちらを使うこと
 | { type: "grantedTriggerAskInternal"; action: EffectAction } // **内部専用**：期間つきで与えた任意の誘発（grantTrigger.optional）を、発火したとき「発動しますか？」と聞いてから解決する（非対話なら発動する）
 | { type: "trashReturnToHandInternal"; cardId: string; onceEffectId?: string; ask?: true } // **内部専用**：トラッシュの自分のカードを手札に戻す。ask＝持ち主に「戻しますか？」を聞く（非対話なら戻す）。trashReturnOnOwnSpiritDestroyed／trashReturnOnOwnHeavyExhaust の「手札に戻せる」（任意。2026-10-11 ユーザー確認）。onceEffectId＝同名ターン1回の枠（戻したときに取る）
 | { type: "summonFreeFromTrashIndexInternal"; trashIndex: number } // **内部専用**：トラッシュの指定位置のカードを、コストを支払わずに召喚する。trashSummonOnNameSummoned の確認に答えたときの解決に使う
 | { type: "trashSummonPaidInternal"; via: "fushi" | "fushiFree" | "mill"; cardId: string; trashIndex: number; freeNexusInstanceId?: string; placeCores?: number } // 【不死】（fushiFree＝魔門で無償）・ミノガメンの支払い待ち（effectCostPay）から、払い済みとして召喚を再開する内部専用
 | { type: "summonFreeIndexInternal"; zone: "hand" | "trash"; index: number; ignoreSummonCondition?: true; skipTensho?: true; skipOnSummon?: true; summonedBy?: string; destroyAtBattleEnd?: true; braveTargetInstanceId?: string; placeCores?: number; payCost?: true; costPaid?: true; declinable?: true } // costPaid＝payCost のコストは置くコアの待ちで払い済み。**内部専用**：召喚の余分の支払い待ちを挟んだ無償召喚の続き（summonSurcharge.ts）。払い済みとして手札／トラッシュの指定位置を召喚する
 // count＝costBudgetの代わりに**枚数指定**（costFilterはcostBudget指定時と違い有効に効く。コスト最大から貪欲に選ぶ決定的簡略化、足りなければ可能な分だけ）
 // skipOnSummon指定時は召喚時効果を発揮させない
 // 自分のトラッシュのスピリットカード1枚をコストを支払わずに召喚（コスト最大、同コストは末尾＝新しい方から自動選択。決定的簡略化）。whileCombinedFilter＝【合体時】効果を持つカードのみ（静的に判定）。payCost＝**通常の召喚コストを支払う**（支払い元はリザーブ＋フィールドのコア＝paySources。払えないカードは候補にも出さない）。colorFilter省略時は色不問。維持コアはリザーブから置き、不足なら不発。この効果で召喚されたスピリットのonSummon効果は発揮されない。costBudget＝costFilterを省略でき、コスト合計がbudget以下で複数枚を召喚（コスト最大から貪欲、維持コアが払えなくなった時点で打ち切り）
 | { type: "moveCoresLeavingOne"; picked?: PickedTargets; anySide?: true; selfTarget?: true; allowNexusDest?: true } // 対象スピリット上のコアを1個だけ残し、それ以外を同じフィールドの別のスピリット（先頭側＝決定的簡略化）へ移す。移動先がいなければ不発。allowNexusDest＝スピリットがいなければ自分のネクサス（先頭側）へ
 | { type: "swapOpponentCores"; choosing?: true; firstChosen?: string } // 相手のスピリット2体の上のコアをすべて入れ替える。効果文が「相手のスピリット2体を**指定する**」なので、実対戦では2体とも持ち主が選ぶ（2026-08-24。自動選択は実効BP上位2体）。choosing/firstChosen は内部専用（choosing が無い targetInstanceId は誘発が渡すイベント対象なので取り違えない）。スピリットが2体未満、またはコア数が同じなら不発。入れ替えの結果、維持コア（Lv1）を下回った側は消滅する
 | { type: "redistributeCores"; choosing?: true; countA?: number } // 直前の designate で指定した相手のスピリット／アルティメット2体のコアを、合計を変えずに置き換える（BS28-080）。1体目を A、2体目を B とし、A の新しい数を 1..合計-1 から選ぶ（同数可。Q25360）。非対話の既定は入れ替え（A が B の数を取る）。choosing/countA は内部専用（countA＝選択済みの A のコア数）。減る側は coreRemovalAllowed で通し、足りなければ置き換え自体をしない（swapOpponentCores と同じ）。維持コアを下回った側は消滅する。指定が2体未満なら不発
 | {
 type: "summonBatchPaidInternal" // 内部専用（カードデータには書かない）。summon{from:"hand"} の repeatWhileChosen＋payCost を、手札をまとめて選び（対話時）合計コスト＋召喚の余分1回を1回で払う手順で解く（summonRepeat.ts）
 familyFilter?: FamilyFilter
 costFilter?: number | { max?: number; min?: number; in?: number[] }
 // choosing/chosenIdx/prepaid は選択の途中経過。prepaid＝合計コストを支払い待ちで払い済み
 choosing?: true
 chosenIdx?: number[]
 lvCores?: number[] // 体ごとに選んだ置くコアの数。lvAsk＝その途中の質問の答えを受けて再開する
 lvAsk?: true
 prepaid?: true
 // 【転召】の対象は決定のあと・支払いの前に選ぶ（2026-10-15 ユーザー確認）。confirmed＝決定済み、tenshoPicks＝chosenIdx と同じ並びの対象（null＝転召なし・対象なし）、tenshoRest＝召喚後に残っている転召
 confirmed?: true
 tenshoPicks?: (string | null)[]
 tenshoRest?: { name: string; targetId: string; dest: "trash" | "void" }[]
 } // この手順で召喚したスピリットの召喚時効果は発揮されない（skipOnSummon を常に立てた扱い）
 | { type: "forceEndMainStep"; who?: "opponent" | "turnPlayer" } // 相手がいま自分のメインステップなら、強制的にアタックステップへ進める（PhaseManager.toAttackPhase。ターンを飛ばすのではなく召喚・ネクサス配置ができなくなるだけ）。発動条件はこれを使う側の fieldEvent/triggered が持つ。who省略時は"opponent"（発生源の持ち主から見た相手のメインステップだけ）。"turnPlayer"＝誰のターンかを問わずメインステップにいれば強制終了（自分がマジックを使っても自分のメインステップが終わる）
 | { type: "grantHostUnblockableThisTurn" } // このターンの間、**このブレイヴ（self）がいま合体しているホスト**はブロックされない（target.kind:"braveHost" で記録し、読むたびにホストを引き直す。self＝ブレイヴ自身が必須）
 | { type: "skipBpCompare" } // バトル解決時まで進め、BP の比較（とその結果の破壊）だけを飛ばす（TIMING_CHART §1.12）。ただちに終わらせるのは endBattle
 | { type: "millUntilMagicCastFree"; maxCount?: number; discardCardType: "spirit" | "nexus" | "magic" } // 自分の手札の指定種別カード1枚を破棄して（任意コスト。該当なしはno-op）、自分のデッキを上からマジックカードが出るまで破棄し、出たらそのフラッシュ効果をコストを支払わずに発揮する（出ないままデッキ切れなら何も起きない）。maxCountは**省略時は上限なし**（デッキ枚数に上限が無いため、固定値を書くと原文に無い天井になる）
 | { type: "opponentLifeToReserve"; count: number } // お互いのフィールド+リザーブ+トラッシュのコア合計を比べ、多かった方の持ち主が、少ない方と同じ合計になるまでボイドへ置く（同数なら不発）。取り先は多かった方が選ぶ（coresDownToLimit へ委譲。CHOOSER_RULES.md）

// selfBuff / timedEffect の bp / voidCoreToSelf / draw / coreGain 共通のカウンタ定義。
// { ownFamily: string } は自分のフィールドの指定系統スピリット数、{ ownNameIncludes: string } は
// 自分のフィールドでカード名にこの文字列を含むスピリット数（いずれも onDestroy 等では発火時点で
// selfはすでにフィールドから除去されているため、self自身はカウントに含まれない）
