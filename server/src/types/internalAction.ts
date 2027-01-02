// 内部専用の action：エンジンが中断・再開のために自分で積むもので、カードデータには書けない。
// effectAction.ts の EffectAction は、カードデータの検査のときだけこの union を外す（#1450）。
// カードデータで使う枝（exhaust・return to:"deckTop"・summon from:"hand" など）は effectAction.ts 側に置く。

import type { EffectUltimateSummonTollChoice } from "./summonAction"
import type { SummonPreludeTarget } from "./gameAction"
import type { MaintainCoreFrom } from "./moveCardsAction"
import type { PresentedSummonGrant } from "./effectAction"
import type { EventBurstCheck } from "./choice"
import type { OpenedDirectCombineSlot, RevealedExtraToHandSlot } from "./effectDefOpenedBy"
import type { SummonEffectRef } from "./summonEffectRef"
import type {
 AuraCondition,
 AuraCounter,
 BattleState,
 CardInstance,
 CardPick,
 CardType,
 Color,
 EffectDef,
 FlipCause,
 EffectPay,
 EndStepLock,
 GameAction,
 MagicEntryDef,
 MagicUsedDecision,
 FamilyFilter,
 GameState,
 Keyword,
 PendingChoice,
 PlayerId,
 PlayerState,
 PlayerView,
 ResolvedTargetFilter,
 TimedContent,
} from "../type"
import type { ConstraintDef } from "./constraintDef"
import type { GrandwalkerPick, OracleArrivalKind } from "./grandwalkerAction"
import type { HandFreeSummonInfo, PresentedHandCard } from "./choice"
import type { HandSummonBeforeResolved } from "./handSummonBefore"
import type { SummonedFrom } from "./cardInstance"
import type { MoveKourinOriginAddAction, MoveKourinOriginFromOriginAction } from "./kourinOrigin"
import type { KourinMode } from "./kourin"
import type { IfCond, StackedOntoInfo } from "./ifCond"
import type { MoveCardsSummonAction } from "./moveCardsAction"
import type { BraveCombineChoice, EffectAction, KeywordResolvedRecord, KourinByEffectAction, PickedTargets, Runtime, SummonConditionExhaustChoice, SummonTail, UTriggerProgress } from "./effectAction"

// 効果による召喚の追加コストの答え（logic/summonCostRules.ts の askSummonExtraCosts）。
// asking～ は直前の選択待ちがどちらを聞いたか
export type SummonExtraCostAnswer = { extraExcludeTrashIndices?: number[]; askingExtraExclude?: true; handCostIndices?: number[]; askingHandCost?: true }

export type InternalAction =
 // 次の3つの self は、《神託》・【神技】を発揮する創界神ネクサス。confirmed＝「〜しますか？」に「はい」と答えた後の再入
 | { type: "oracleArrival"; kind: OracleArrivalKind; fromInstanceIds: string[]; confirmed?: true }
 | { type: "oracleDeploy"; confirmed?: true }
 | { type: "unsealTrigger"; confirmed?: true } // 創界石ネクサスの《解封》（self は対象の創界石ネクサス。TENSEI_LATTER.md §1）
 | { type: "grandwalkerSkillActivated"; source: CardInstance } // source は支払う前の写し（解決の間に場を離れても主体として渡す）
 | { type: "discardDeclaredBurstInternal"; burstPid: PlayerId; cardId: string; origin: import("./choice").BurstOrigin; result: Runtime<{ discarded: boolean }> } // 内部専用。FW1-24（SD51-X03）：手札から召喚した直後に、発動を宣言されたそのバースト1つを破棄する（破棄できないバーストは破棄せず result に残す。Q17115）。カードデータには書かない
 | { type: "resumeDeclaredBurstInternal"; burstPid: PlayerId; cardId: string; resume: import("./choice").BurstNegateResume; result: Runtime<{ discarded: boolean }> } // 内部専用。FW1-24：破棄できなかった宣言バーストを、続きの効果のあとに発揮する（破棄できたときは何もしない）。カードデータには書かない
 | { type: "handSwapWithFieldInternal"; handIndex: number; effectId: string } // 内部専用。kind:"handSwapWithField" で候補スピリットが2体以上のとき、対象選択（pendingChoice）から再開する（logic/handSwap.ts）
 | { type: "swapWithHandInternal"; instanceId: string; effectId: string; handIndex?: number; beforeDone?: true } // 内部専用。kind:"swapWithHand" で手札候補が2枚以上のとき、カード選択（pendingChoice kind:"card"）または beforeSwap の選択待ちから再開する。選んだ手札位置は handIndex ?? ctx.chosenCardIndex（logic/handSwap.ts）
 | { type: "changeSwapInternal"; cardId: string; swap: { filter: import("../type").ResolvedTargetFilter; state: "refreshed" }; afterSwap?: { replacedFilter: import("../type").ResolvedTargetFilter; action: import("../type").EffectAction }; swapMode: import("./effectActionChange").ChangeSwapMode; magicUseId: string; fromZone: import("./effectActionChange").ChangeFromZone; swapDest?: "hand" | "trash"; decided?: true; targetInstanceId?: string; swapOutDecided?: true; swapTriggerDone?: true; combineBrave?: { braveCardId: string; hostInstanceId: string } } // 内部専用。【チェンジ】の then と派生効果の解決後、入れ替え対象を選ぶ／破棄する手順（logic/keywords/change.ts）。swapOutDecided＝入れ替え対象自身の onChangeSwapOut（CB06-X05）を確認・解決済みの印。swapTriggerDone＝onSelfChangeSwapTarget（FCB08-8）を解決済みの印。combineBrave＝FCB06-18（CB06-069）の入れ替え後任意合体の選択待ちからの再開
 | { type: "kourinAfterSeparateInternal"; targetInstanceId: string; fromLife: boolean; noOwnBurst?: true; originCardId?: string; stackedOnto?: StackedOntoInfo; originFreeSummonEffectId?: string; deferTriggers?: true } // 内部専用。《煌臨》の合体条件見直し・異魔神分離で選択待ちになったあと、維持コア確認→重ねた直後の煌臨元効果→onKourin→ライフ減少後を再開する（logic/keywords/kourin.ts）
 | { type: "kourinPostStackOriginInternal"; targetInstanceId: string; originCardId: string; fromLife: boolean; noOwnBurst?: true; stackedOnto?: StackedOntoInfo; originFreeSummonEffectId?: string; stage?: "ask" | "summon"; braveChoice?: BraveCombineChoice; placeCores?: number; placeSoulCore?: true; costPaid?: true } // 内部専用。【装填】など「重ねた直後・煌臨時の前」に働く煌臨元カード自身の効果の選択・召喚から再開する（logic/keywords/souten.ts。Q1115・Q6793・Q7341・KOURIN.md §7.3）
 | { type: "kourinAfterPostStackInternal"; targetInstanceId: string; fromLife: boolean; noOwnBurst?: true; stackedOnto?: StackedOntoInfo; summonedOriginInstanceId?: string } // 内部専用。「重ねた直後・煌臨時の前」の煌臨元カード自身の効果が終わったあと、onKourin（召喚した煌臨元の誘発があれば同じ列にまとめる：Q6793）→ライフ減少後を再開する（logic/keywords/kourin.ts）
 | { type: "moveKourinOriginInternal"; action: MoveKourinOriginFromOriginAction; eventTargetId?: string; candidateKeys?: string[]; doneCount?: number; movedCardIds?: string[]; pendingCountAs?: { key: string; countAs: number }; summon?: { hostInstanceId: string; cardId: string; braveChoice?: BraveCombineChoice; costPaid?: true } & SummonExtraCostAnswer; placeCores?: number; placeSoulCore?: true; paidWithSoulCore?: true } // 内部専用。煌臨元カードの移動（N1）の選択・召喚の支払い待ちからの再開。candidateKeys＝選択肢の候補（hostInstanceId:index:cardId）、doneCount＝動かし終えた枚数、movedCardIds＝記録用の枚数展開済みカードID、pendingCountAs＝2枚分扱い確認待ち（N2）。summon＝召喚の途中（合体先・置くコアの選択待ち）
 | { type: "moveKourinOriginAddInternal"; action: MoveKourinOriginAddAction; stage: "chooseHost" | "pickSource" | "pickSpreadHost" | "continue"; eventTargetId?: string; hostInstanceId?: string; pendingSource?: { kind: "field"; instanceId: string; cardKind: "spirit" | "nexus" } | { kind: "zone"; zone: "hand" | "trash"; index: number } | { kind: "revealed"; index: number } | { kind: "milled"; index: number }; zoneKeys?: { zone: "hand" | "trash"; index: number }[]; remainingMilledIds?: string[]; doneCount: number; movedCardIds: string[]; destHostIds: string[] } // 内部専用。場・手札・トラッシュ・オープン・直前破棄から煌臨元カードとして足す（KOURIN.md §7.1）の選択待ち・ブレイヴ残置待ちからの再開（logic/keywords/kourinAdd.ts）
 | { type: "kourinStackInternal"; cardId: string; targetInstanceId: string; mode: KourinMode; deferTriggers?: true } // 内部専用。「《煌臨》で重ねるとき」（ownKourinStacking）の解決で選択待ちになったあと、条件を確かめ直して重ねる手順を再開する（logic/keywords/kourin.ts。#1914）。mode＝その回の重ね方（KOURIN.md §4.5）
 | { type: "kourinByEffectInternal"; action: KourinByEffectAction; stage: "ask" | "pickCard" | "pickTarget"; eventTargetId?: string; sourceCardId?: string; candidateKeys?: { from: KourinMode["from"]; cardId: string }[]; selectedCard?: { from: KourinMode["from"]; cardId: string }; targetIds?: string[]; flashTaxPaid?: true; flashTaxTargetId?: string } // 内部専用。効果による《煌臨》（KOURIN.md §7.2）の任意確認・カード選択・重ね先選択からの再開（logic/keywords/kourinByEffect.ts）
 | { type: "kourinStepStartInternal"; cardId: string; candidateIds?: string[] } // 内部専用。ステップ開始時の《煌臨》（BS43-010）の提示と対象選択の答え（candidateIds があるときは対象選択の再開。logic/keywords/kourin.ts）
 | { type: "kourinSoulChoiceInternal"; cardId: string; targetInstanceId: string; mode: KourinMode; discardCandidates?: string[]; godStage?: "payMethod" | "pickGrandwalker" | "pickDestSpirit"; godGrandwalkerId?: string; superStage?: "pickDestSpirit"; fieldMagicCores?: true; extraOriginStage?: { slotIndex: number; candidates: import("./kourin").KourinExtraOriginPick[]; picked: import("./kourin").KourinExtraOriginPick[] }; extraOriginsPicked?: import("./kourin").KourinExtraOriginPick[] } // 内部専用。【煌封印】（F5）の[ソウルコア]の置き先選択（トラッシュ／ライフ）、BS43-002 の手札破棄の選択（discardCandidates＝破棄するカードの候補）、《神煌臨》（G46-20）の支払い方／創界神／置き先スピリットの選択、《超煌臨》（G51-24）の[ソウルコア]置き先スピリットの選択、場マジックへの《煌臨》（F3435-11）でリザーブから置くコア数の選択、F0911-7（CB09-030）の下に重ねるカードの選択から重ねる手順を再開する（logic/keywords/kourin.ts。KOURIN.md §6）
 | { type: "resolveKourinTriggers"; instanceId: string; stackedOnto?: StackedOntoInfo; beforeOpened?: true } // 内部専用。重ねたスピリット自身の『煌臨時』を「《煌臨》したとき」（ownKourinStacked）と同じ列の1項目として解決する（logic/keywords/kourin.ts。Q1115・Q1067）。beforeOpened＝beforeOnKourinOpen（CB01-055）確認済み印
 | { type: "kourinLifeLostInternal"; noOwnBurst?: true } // 内部専用。ライフの[ソウルコア]を使った《煌臨》の onKourin が選択待ちになったあと、ライフ減少後の誘発・バーストを再開する（logic/keywords/kourin.ts。Q1048）
 | { type: "kourinTrashReturnInternal"; instanceId: string } // 内部専用。《煌臨》したとき、トラッシュの trashReturnOnNameSummoned（on に "kourin" を含む）を解決する（SD45-014）
 | { type: "kourinDeckOrderInternal"; ownerPid: PlayerId; cardIds: string[]; top: boolean } // 内部専用。《煌臨》していたスピリットと煌臨元カードをデッキへ戻すときの順番選択（logic/keywords/kourin.ts。Q1040）
 | { type: "kourinLeaveSummonInternal"; items: { pid: PlayerId; instanceId: string; byOpponentEffect: boolean; bottomSummon?: { cardType: CardType; skipOnSummon: boolean } }[]; stage: "bottom" | "hostAsk" | "hostPick" | "origin" | "summon" | "deployNexus"; deploy?: { cardId: string }; hostDone?: true; originIndex?: number; remainingOriginIds?: string[]; summon?: SummonExtraCostAnswer & { cardId: string; originIndex?: number; skipOnSummon?: true; sourceName: string; nextStage: "hostPick" | "origin"; braveChoice?: BraveCombineChoice }; placeCores?: number; placeSoulCore?: true } // 内部専用。場を離れる直前の煌臨元カード召喚（KOURIN.md §5）の選択待ち・召喚途中からの再開（logic/keywords/kourinLeaveSummon.ts）
 | { type: "soulDriveActivated"; source: CardInstance } // 内部専用。pay のコスト moveSoulCore to:"removed"（ソウルドライブ）の then と派生効果を解決し終えた直後に pay が積み、fieldEvent "ownKeywordActivated"（keyword:"soulDrive"）を発火する（keywords/soulDrive.ts。BS33-021-2）。source は発揮した個体の写し（除外で消滅しても主体として渡すため。Q983）
 | { type: "fuuinActivated"; source: CardInstance } // 内部専用。【封印】（moveSoulCore to:"life"）の移動と元の個体の消滅を終えた直後にハンドラが積み、fieldEvent "ownKeywordActivated"（keyword:"fuuin"）を発火する（keywords/fuuin.ts。#1503）。source は封印した個体の写し（自身を消滅させながら封印しても主体として渡すため。Q993）
 | { type: "applyAttackLifeDamageInternal"; attackerPid: PlayerId; attackerInstanceId: string; damage: number; dest: "reserve" | "trash" | "redirectedVoid"; victimPid?: PlayerId; coAttackerLifeOnly?: true } // 内部専用。アタックによるライフ減少で[ソウルコア]を含めるかの選択待ちから再開する（battleResolve.ts。Q990・Q22728）
 | { type: "applyAttackLifeDamageGuardInternal"; attackerPid: PlayerId; attackerInstanceId: string; askAgain?: true; usedExcludeRecordIds?: number[]; coAttackerLifeOnly?: true } // 内部専用。アタックによるライフ減少のデッキ破棄置換（BS35-X04 等）の選択待ちから再開する（battleResolve.ts）。usedExcludeRecordIds は同じ減少で除外判定に失敗した記録の番号（同じ記録をやり直さない。Q26214）
 | { type: "finishLifeLossRevealExcludeInternal"; pid: PlayerId } // 内部専用。F54C-8（BS54-RV004）のオープン中に openedExtraToHand の選択待ちを挟んだ後、残りのオープンカードをゲームから除外する（tegamotoLifeGuard.ts）
 | { type: "chooseCoAttackLifeOrderInternal"; attackerPid: PlayerId; ids: string[]; coAttackerLifeOnly?: true } // 内部専用。同時アタックでブロックされなかった複数体のうち、先にライフを減らすスピリットを選んだあとの再開（BS49-X08・BS50-X03・Q23001）
 | { type: "accelActivated"; cardId: string } // 内部専用。アクセルのカードが手元に置かれた直後に redirectUsedMagic ハンドラが積み、fieldEvent "ownKeywordActivated"（keyword:"accel"、keywordCardId:cardId）を発火する（keywords/accel.ts。#1514・BS42_PARTS.md §1）
 | { type: "returnFieldAccelToTegamoto"; instanceId: string; cardId: string; fireActivated?: true } // 内部専用。フィールドの【アクセル】を発揮した後にそのスピリット/ブレイヴを手元へ置く（BS42-X05-2・Q6819）
 | { type: "accelRepeatAfter"; cardId: string; effectId: string; sourceInstanceId: string; confirmed?: true } // 内部専用。【アクセル】の効果発揮後に手元でもう1度だけ同じ効果を発揮するかの確認と解決（F31。BS40-RV010-2。Q6439・Q6440）
 | { type: "resolveCoreStepReplace"; sourceInstanceId: string; effectId: string } // 内部専用。コアステップのコア増加を置き換える効果の選択待ちから再開する（N4。BS40-042-3）
 | { type: "keywordResolvedWrap"; keyword: Keyword; instanceId: string; action: EffectAction; record?: Runtime<KeywordResolvedRecord> } // 内部専用。【フレンド】【増食】のエントリの解決を包み、keywordResolvedAfter を末尾に付ける（§4.2 F。logic/keywords/keywordResolved.ts）。record は解決で起きたことの記録で、包みが作って内側の revealOpen／moveCards と末尾の keywordResolvedAfter に同じ参照を渡す。確認を断れば包んだ列ごと解決されないので、出来事は起きない（2026-12-19 ユーザー確認）
 | { type: "keywordResolvedAfter"; keyword: Keyword; instanceId: string; record: Runtime<KeywordResolvedRecord> } // 内部専用。キーワード解決完了の出来事（fieldEvent "ownKeywordResolved"）を起こす。オープンした札・トラッシュに置かれた札・召喚した個体は record を読むだけ（それぞれの時点で書かれている）
 | { type: "keywordActivatedInternal"; keyword: Keyword; source: CardInstance; effectId: string } // 内部専用。キーワードラベルを持つ起動効果（activated）の解決完了後に doActivateAbility が sequence の末尾に積み、fieldEvent "ownKeywordActivated" を発火する。選択待ちを挟んでも再開スタック経由で1回だけ発火し、不発（effectFizzled）・キャンセルでは発火しない（BSC23-001-3）。source は発揮した個体の写し（オンステージで場を離れていても主体として渡すため）
 | { type: "rensaActivated"; color: Color; drawFrom: number } // 内部専用。【連鎖】の[色]の節（if の then）を解決し終えた直後に if が積み、fieldEvent "ownKeywordActivated"（keyword:"rensa"）を発火する。drawFrom＝節の解決前の drawCount（節の中でドローしたかの判定用）
 | { type: "funsaiOnBlock" } // 内部専用：ブロック宣言時の同時発揮の列に並べる【粉砕】（blockDeclared.ts）。カードデータには書かない
 | { type: "shoraiDecide"; targetInstanceId: string; mode: "battleEnd" | "destroyed"; costs?: number[]; zone?: "hand" | "trash" } // 内部専用：【招雷】の「発動しますか？」の確認への答えを受けて解決する（keywords/shorai.ts）。mode:"battleEnd"＝バトル終了時の自己破壊＋召喚／"destroyed"＝破壊済みの発揮（fireShorai の確認後）。カードデータには書かない
 | { type: "queueWhenSummonedInternal"; whenSummoned: { familyFilter?: FamilyFilter; action: EffectAction; optional?: true } } // 内部専用：追加コストの支払いで中断した召喚の再開後に、summon.whenSummoned を召喚時の列へ並べる
 | { type: "shoraiDestroySelfInternal"; targetInstanceId: string } // 内部専用：【招雷】の召喚の解決後に発動した側のスピリットを破壊する（Q4813：破壊時効果は召喚の後）。カードデータには書かない
 | { type: "shoraiTrashReturnInternal"; cardId: string; ask?: true } // 内部専用：trashReturnOnShoraiSummon の「戻しますか？」の確認とその答え（keywords/shorai.ts）。カードデータには書かない
 | { type: "shoraiTrashReturnCoreInternal"; cardId: string } // 内部専用：trashReturnOnShoraiSummon のコアを置く対象を選んだ再開（対象は ctx.targetInstanceId）。カードデータには書かない
 | { type: "renjinDestroyedCount"; destroyedSpiritIds: string[]; action: EffectAction; remaining?: number } // **内部専用**。perRenjinDestroyedSpirit の battleWon（BS31-X01-3）が破壊待機の列で解決する形：解決時点でまだ破壊待機の体数ぶん action を解決する（「残る」で戻った体は数えない）。remaining＝途中で選択待ちが立ったときの残り回数（数え直さずこの回数だけ続ける。#1473）
 | { type: "battleOpponentLeftCount"; opponentIds: string[]; sourceInstanceId: string; effectId: string; alreadyCommitted?: true; remaining?: number } // **内部専用**。perBattleOpponentLeft の battleWon（BS34-X01-e4）が消滅/破壊待機の列で解決する形：解決時点で発生源が場または破壊待機でLv条件を満たすなら、離脱が有効な体数ぶん効果エントリの action を解決する。remaining＝途中で選択待ちが立ったときの残り回数（数え直さずこの回数だけ続ける。#1343）
 | { type: "attackEndedZoneFreeSummonInternal"; stage: "ask" | "askNext" | "afterReturn"; candidates?: Omit<HandFreeSummonInfo, "remainingZoneCandidates">[]; info?: HandFreeSummonInfo } // **内部専用**。アタック終了時の手札/トラッシュ無償召喚（BS34-XX02）が選択待ちと重なったときの再開形（#1343）：ask＝候補ぜんぶの確認を誘発の解決後に出す／askNext＝残り候補の確認を別の選択待ちの後に出す／afterReturn＝アタッカーを手札に戻す途中で選択待ちが立ったあと、戻し終わってから召喚する
 | { type: "resolveOwnBattleLoseTriggers"; instanceId: string; winnerKind?: "spirit" | "ultimate"; loserRole?: "attacker" | "blocker" } // **内部専用**。破壊待機の列で、敗者自身（合体中のブレイヴを含む）の『BPを比べ相手のスピリットに破壊されたとき』を発揮する。winnerKind は破壊が起きた時点で決めた勝者の種別（解決時に id から引き直さない。先に解決した効果で勝者が場を離れていても判定できる）。loserRole は同じく破壊が起きた時点で決めた敗者の役割（見出し付き onBattleLose の側絞り＝firesAt が読む。#882：無いと見出しが付いていてもブロック側の敗北で発揮してしまう）
 | { type: "resolveOwnDestroyTriggers"; instanceId: string; byOpponent?: true; wasAttacker?: boolean; soulCoreAtLeave?: true } // **内部専用**。破壊された自身の『破壊時』効果を発揮する。破壊で誘発した効果の列に「自身の破壊時ぜんぶ」を1グループとして入れるために使う（TIMING_CHART.md）。wasAttacker は破壊が起きた時点で決めた「アタッカーだったか」（付与誘発の selfWasAttacker が読む。BS14-032）
 | { type: "resolveOwnVanishTriggers"; instanceId: string; byOpponent?: true; soulCoreAtLeave?: true } // **内部専用**。resolveOwnDestroyTriggers の消滅版。消滅した自身の『消滅時』効果を発揮する（BS25-020）
 | { type: "resolveFushiSummon"; pid: PlayerId; cardId: string } // **内部専用**。破壊で誘発した効果の列に並ぶ【不死】1枚分。解決時にトラッシュからカードIDで引き直すので、位置がずれても動く // **内部専用**。指定した reviveOnDestr
 | { type: "resolveHandFreeSummon"; pid: PlayerId; cardId: string; zone?: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown"; pay: EffectPay; then?: EffectAction; thenTargetInstanceId?: string; destroyBraveInstanceId?: string; returnOpponentSpiritAsCost?: true; beforeSummon?: HandSummonBeforeResolved; attackerInstanceId?: string; returnAttackerAsCost?: true; trashCardId?: string; oncePerTurnByName?: true; onceEffectId?: string; summonedBy?: string; ignoreSummonCondition?: true } // **内部専用**。破壊・召喚・コア増加で誘発した効果の列に並ぶ、手札/トラッシュ/手元の「〜のとき召喚できる」1枚分。解決時に指定領域からカードIDで引き直す。pay＝支払い方法（SHINKOURIN_PARTS §2）。then＝召喚成立後に続けて解決する効果。thenTargetInstanceId＝then へ渡す対象個体ID（確認待ち PendingChoice.handFreeSummon へそのまま運ぶ）。destroyBraveInstanceId＝召喚前に破壊する相手のブレイヴの個体ID（BS42-069-1）。returnOpponentSpiritAsCost＝召喚前に相手のスピリット1体を手札に戻すコスト（BS45-040-1）。attackerInstanceId／returnAttackerAsCost＝アタックしたそのスピリットを手札に戻すコスト（F0911-9・CB09-038/039/042）
 | { type: "resolveBurstSetSummon"; pid: PlayerId; cardId: string; effectId: string } // **内部専用**。宣言済みのセット中カード自身の召喚（burstSetSummonOnAttack。SD46-005-1）をアタック時効果の列の1項目として解決する。解決時にセット中かを引き直す（logic/burstSetSummon.ts）
 | { type: "resolveHandKourin"; pid: PlayerId; cardId: string; effectId: string; targetInstanceId?: string; mode: KourinMode; flashTaxPaid?: true } // **内部専用**。kind:"kourinFromHandOnEvent"（BS42-X03-2）で手札の《煌臨》カード1枚分を解決する。任意確認の答えが ctx.chosenOption に入る。targetInstanceId 省略＝重ねる先を持ち主が選ぶ（BS43-019-2）
 | { type: "resolveHandSwapOnEvent"; pid: PlayerId; event: "ownSpiritAttackOrBlock"; targetInstanceId: string } // **内部専用**。kind:"handSwapOnEvent"（【換装】）で宣言したスピリットと手札のカードの入れ替えを確認・解決する（logic/keywords/kansou.ts）
 | { type: "resolveKansouBeforeReturn"; pid: PlayerId; targetInstanceId: string; handCardId: string; handEffectId: string; swapKind?: "onEvent" | "withField"; handIndex?: number } // **内部専用**。C13A-7（CB13-030(B)・Q14158）／C16A-15（CB16-031・Q14602）：【換装】で手札に戻る前の割り込み効果（転醒時効果・召喚時効果）の確認と発揮（logic/keywords/kansou.ts）
 | { type: "completeHandSwapOnEvent"; pid: PlayerId; targetInstanceId: string; handCardId: string; handEffectId: string; swapKind?: "onEvent" | "withField"; handIndex?: number } // **内部専用**。C13A-7／C16A-15：【換装】の戻る前割り込み解決後に、手札との入れ替え本体を実行する（logic/keywords/kansou.ts）
 | { type: "resolveHandFreeMagic"; pid: PlayerId; cardId: string; effectId: string; flashTaxPaid?: true } // **内部専用**。kind:"freeMagicFromHandOnEvent"（BS43-090-1）で手札のマジック1枚分を解決する。任意確認の答えが ctx.chosenOption に入る
 | { type: "resolveHadouMagic"; pid: PlayerId; cardId: string; effectId: string; flashTaxPaid?: true } // **内部専用**。kind:"hadou"（BS55-TCP04〜TCP09・TENSEI_LATTER.md §3）で手札の【覇導】マジック1枚分を解決する。任意確認の答えが ctx.chosenOption に入る
 | { type: "finishHadouInternal"; pid: PlayerId; cardId: string; effectId: string; magicUseId: string } // **内部専用**。【覇導】の効果の後に条件を判定し、満たしていれば転醒（hadouSucceeded）へ進む
 | { type: "flipMagicSpiritCoreInternal"; magicUseId: string; rebirthIndex: number; cause: import("../type").FlipCause; pickedCoreLabels?: string[] } // **内部専用**。マジックから裏のスピリットへ《転醒》するときのコア選択（自分のフィールド/リザーブから好きなだけ）
 | { type: "resolveMainStepStartFreeMagic"; pid: PlayerId; cardId: string; effectId: string; flashTaxPaid?: true } // **内部専用**。kind:"freeMagicOnStepStart"（BS46-RV009〜RV012。F46-7）で手札のマジック1枚分を解決する。任意確認の答えが ctx.chosenOption に入る
 | { type: "castKourinOriginMagicInternal"; stage: "summon"; cardId: string; trashIndex: number } // **内部専用**。castKourinOriginMagic（BS43-057-3）のフラッシュ効果発揮後、スピリットカードなら無償召喚する段。trashIndex は破棄したカードのトラッシュ内の位置（ずれていたら召喚しない）
 | { type: "resolveSoulCoreTrashedAfterEffect"; trashedPids: PlayerId[]; effectId: string; presentedByPid?: Partial<Record<PlayerId, PresentedHandCard[]>>; settled?: true } // **内部専用**。相手の[ソウルコア]が相手のトラッシュに置かれたとき、派生効果の解決前に提示し、派生効果の解決後に召喚する再開フレーム（BS34-X03-1・Q5740）
 | { type: "resolveOwnSoulCoreToReserve"; pids: PlayerId[] } // **内部専用**。自分のリザーブに[ソウルコア]が置かれたときの手札召喚（freeSummonFromHand.ownSoulCoreToReserve。CB09-037-1）を中断後に再開するフレーム
 | { type: "voidKaihouPlacedCoresInternal"; dest: { kind: "instance"; ownerPid: PlayerId; instanceId: string } | { kind: "trash"; ownerPid: PlayerId } | { kind: "reserve"; ownerPid: PlayerId }; count: number } // **内部専用**。F5253-1（BS52-005-1）：相手の界放系効果で創界神ネクサスから置かれた指定コアすべてをボイドに置く // **内部専用**。自分のリザーブに[ソウルコア]が置かれたときの手札召喚（freeSummonFromHand.ownSoulCoreToReserve。CB09-037-1）を中断後に再開するフレーム
 | { type: "summonSequence"; takeover?: SummonEffectRef; byFushi?: true; byBurst?: true; triggerOnly?: true; tail?: SummonTail; paidWithSoulCore?: true; soulCoreTrashed?: true; bySokuAction?: true; flashSummonEffectId?: string; paidOriginalCost?: true; paidCost?: true; oppFreeSummonChecked?: true; summonActorPid?: PlayerId; summonPaid?: true; summonPaidZero?: true; summonBurst?: true; summonGroupId?: string; forbidOpponentBurst?: true; oracleHandled?: true; fromHand?: true; exhaust?: import("../../../shared/rules/summonMode").SummonExhaustAnswer } // oracleHandled＝《神託》は同時召喚のまとまりが1回だけ受け持つ（Q627）。exhaust＝疲労状態で召喚するかの答え（省略＝未確認。ふつうの召喚は doSummon が答えを持たせる）。byFushi＝【不死】による召喚として「自分のスピリットが召喚されたとき」を発火する（fieldEvent.fushiSummonOnlyの判定に使う）。**内部専用**：【転召】の対象選択で中断したとき、GameEngineがpendingChoice.queueへ積んで選択の解決後に合流させる
 | { type: "useMagicCard"; cardId: string; timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"; paidCost: boolean; usedVia?: "majutsu" | "mainStepStart"; inUse?: true; hitCardId?: string; ultimateInstanceId?: string; fromHand?: true; asBurst?: true; magicEntries?: MagicEntryDef[]; repeatOptional?: true; then?: EffectAction; thenSelfInstanceId?: string } // **内部専用**。then＝使ったときだけ、その効果発揮後に続ける効果（BS49-055-1・BS52-RV005-2）。thenSelfInstanceId＝支払い待ちを挟む経路で then の self を復元する個体ID。repeatOptional＝発揮後に同じフラッシュ効果をもう1度だけ任意発揮（F55B-7・BS55-056）。ゾーンから抜いて支払いを済ませたマジック1枚を「使用」する（支払いの選択の後の続き。magic/effectUse.ts）。ultimateInstanceId＝【トリガーカウンター】で使われたとき、そのUトリガーをヒットさせたアルティメット（BS29-080-1。timedEffect target:"event" の主語として resolveMagic の eventTargetInstanceId へ渡す。targetInstanceId には混ぜない）
 | { type: "repeatMagicFlashOptionalInternal"; cardId: string; timing: "flash" } // **内部専用**。F55B-7（BS55-056）：マジック無償使用後、同じフラッシュ効果をもう1度だけ任意で発揮する
 | { type: "returnUsedMagicToHandInternal"; cardId: string } // **内部専用**。C17A-9（CB17-045(A)・Q14769）：magicFreeUseFromTrash の thenReturnToHand 後続
 | { type: "nexusDeployBeforeResumeInternal"; instanceId: string; ownerPid: PlayerId; placedTogether: string[]; fromHand?: true; paidWithSoulCore?: true; skipLifeToll?: true } // **内部専用**。F55B-6（BS55-052・Q8671）：配置時効果前割り込み（freeSummonFromHand.opponentDeployTriggerNexusDeployed）解決後にネクサス配置手続きへ戻る
 | { type: "uTriggerCounterUse"; cardId: string; guard: boolean; ultimateInstanceId: string; hitCardId?: string }
 | { type: "zeroCounterWindow"; stage: "present"; responderPid: PlayerId; actorPid: PlayerId; subjects: { instanceId: string; ownerPid: PlayerId; cardType: "spirit" | "ultimate" | "brave"; freeByEffect?: boolean; paidZero?: boolean }[] } // **内部専用**。【ゼロカウンター】／paidZeroCounter の提示窓（logic/zeroCounter.ts）。subjects は無償／0コスト召喚された個体
 | { type: "zeroCounterWindow"; stage: "resolve"; responderPid: PlayerId; actorPid: PlayerId; subjects: { instanceId: string; ownerPid: PlayerId; cardType: "spirit" | "ultimate" | "brave"; freeByEffect?: boolean; paidZero?: boolean }[]; presented: string[]; phase: import("../type").Phase; turn: number } // **内部専用**。提示済み【ゼロカウンター】／paidZeroCounter を順に解決する。条件を満たさなくなったものは手札に戻す。phase/turn は提示したステップの同一性（ステップ終了で残りを次のステップで解決しないため）
 | { type: "endCurrentStepTransition"; phase: import("../type").Phase } // **内部専用**。endCurrentStep の then が選択待ちで止まった後のステップ遷移
 | { type: "summonBatchSequences"; pid: PlayerId; entries: { instanceId: string; ownerPid?: PlayerId; paidOriginalCost?: true; only?: "oracle" | "deploy" }[]; together: boolean; deployed: string[] } // **内部専用**。同時召喚の割り込み窓の後に各体の召喚手順を解決する // **内部専用**。ヒットされた側が手札の【トリガーカウンター】1枚を使う（logic/uTriggerCounter.ts）。guard はヒットした札が guardIfHitCard に合ったこと。hitCardId＝カウンターが参照する「ヒットしたカード」（ダブルヒットなら使う側が選んだ1枚）
 | { type: "uTriggerCounterSummonAfter"; cardId: string; before: string[]; ultimateInstanceId: string; hitCardId?: string } // **内部専用**。【トリガーカウンター】のスピリット／ブレイヴの召喚が済んだあと、召喚した個体の■を発揮し、後回しにした召喚時効果を並べる（logic/uTriggerCounter.ts）。ultimateInstanceId＝Uトリガーを発揮したアルティメット（uTriggerAttackerCost の参照用）
 | { type: "finishMagicUse"; magicUseId?: string } // **内部専用**。選択待ちで止まったマジックを、解決し終えた時点でトラッシュ（または変えた行き先）へ置く
 | { type: "resumeMagicAfterEffects"; cardId: string; timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"; targetInstanceId?: string; eventTargetInstanceId?: string; paidCost: boolean; repeatSourceId?: string; repeatSourceCardId?: string; triggers: MagicUsedDecision; hitCardId?: string; paidWithSoulCore?: true; soulCoreTrashed?: true; fromHand?: true; taxFrom?: import("./useFrom").UseFrom; magicEntries?: MagicEntryDef[]; presentedHand?: PresentedHandCard[]; presentedOppSoulCoreHand?: PresentedHandCard[]; settleEffectId?: string } // **内部専用**。選択待ちで止まったマジックの、効果を解決し終えたあとの再発揮の確認と「マジックを使用したとき」の誘発。magicEntries＝使用決定時点で捕捉した効果エントリの一覧（選んだ側だけ。BS32-X05-1・#1213。再発揮でも同じ効果を使う）。presentedHand＝派生効果の前に提示した手札のカード一覧（Q5582）。presentedOppSoulCoreHand＝相手側の提示済み手札（BS34-X03-1）。settleEffectId＝マジック本体の途中で中断したとき、本体完了後に派生効果の前の提示と settleDerived を行うための effectId
 | { type: "resumeMagicEntry"; cardId: string; effectId: string; hitCardId?: string; eventTargetInstanceId?: string; isUse?: true; paidWithSoulCore?: true; magicEntry?: MagicEntryDef } // **内部専用**。選択待ちで止まったマジックの残りのエントリ1つを、条件の判定から解決し直す。isUse＝この解決が「マジックカードの使用」である印（【分散】の書き換え用。cast／effectUse から resolveMagic 経由でだけ立つ。hitCardId と同じ持ち回り方）
 | { type: "returnOpenedToDeckBottom"; ownCardId: string; oppCardId: string; skipOwn?: true; skipOpp?: true } // **内部専用**。openBothCompareCost が開いた2枚を、それぞれの持ち主のデッキの下へ戻す再開フレーム（action で運ぶ。state.revealedCards は使わない。カードデータには書かない）
 | SummonExtraCostAnswer & { type: "openBothSummonStep"; effectOwner: PlayerId; phase: "opp" | "own"; oppCardId: string; ownCardId: string; oppAdded?: true; ownAdded?: true; pick?: CardPick; summoned: { pid: PlayerId; instanceId: string }[]; asked?: true; placeCores?: number; placeSoulCore?: true; surchargePrepaid?: true; braveChoice?: BraveCombineChoice; conditionExhaustChoice?: SummonConditionExhaustChoice; ultimateTollChoice?: EffectUltimateSummonTollChoice; lifeTollChoice?: "asked" | "paid" } // **内部専用**。openBothSummon で開いた2枚を相手・自分の順に無償召喚するか決め、不召喚は持ち主のデッキ下へ戻す途中経過（logic/actions/openBothSummon.ts）
 | { type: "openBothSummonFinish"; summoned: { pid: PlayerId; instanceId: string }[] } // **内部専用**。openBothSummon で場に出た両者のスピリットの召喚時効果をターンプレイヤーの指定順で解決する（Q17966）
 | SummonExtraCostAnswer & { type: "revealApplyOne"; cardId: string; srcPid: PlayerId; fromRevealed?: true; fromDeck?: true; dest?: "hand" | "summon" | "summonOrPlace" | "cast" | "placeNexus" | "tegamoto" | "tegamotoFaceDown" | "deckBottom" | "activateBurst" | "trash" | "excluded" | "fieldMagic"; ignoreBurstCondition?: true; ignoreSummonCondition?: true; tensho?: "asIfDone" | "none"; noSummonEffects?: true; skipOnSummon?: true; skipOracle?: true; orHand?: true; returnToDeckBottomAtEndStep?: true; destroyAtBattleEnd?: true; pay?: Exclude<EffectPay, "free">; costPaid?: true; opponentCorePayChoice?: "asked" | "own"; asPaidOriginalCost?: true; surchargePrepaid?: true; placeCores?: number; placeSoulCore?: true; paidWithSoulCore?: true; maintainCoreFrom?: MaintainCoreFrom; maintainCoreAsking?: true; maintainCoreTaken?: true; maintainCoreFieldSourceId?: string; maintainCoreSoul?: true; braveTargetInstanceId?: string; braveChoice?: BraveCombineChoice; conditionExhaustChoice?: SummonConditionExhaustChoice; ultimateTollChoice?: EffectUltimateSummonTollChoice; lifeTollChoice?: "asked" | "paid"; declinable?: true; millDeckCount?: number; summonedFrom?: SummonedFrom; summonedBy?: string; exhausted?: true; openedBurstDiscard?: true; addedByOtherEffect?: true; keywordResolvedRecord?: Runtime<KeywordResolvedRecord>; flashTaxPaid?: true; flashTaxDeclined?: true } // 内部専用：revealで選ばれた1枚を dest へ送る。addedByOtherEffect＝オープンされたカード自身の option 節で送る印（手札回収の発生源の区別。B35-1）。fromDeck＝デッキから抜く。placeCores・surchargePrepaid・declinable・millDeckCount は内部用。summonedFrom＝召喚元の上書き（省略時は公開ゾーン経由として "deck"。分身の表返しは "field"）
 | { type: "revealRest"; destPid: PlayerId; count?: number; rest?: "trash" | "deckTop" | "deckBottom" | "deckTopOrBottom" | "hand" | "excluded"; orderBy?: "deckOwner"; pool?: string[]; placed?: number; openedBurstDiscard?: true; addedByOtherEffect?: true; keywordResolvedRecord?: Runtime<KeywordResolvedRecord> } // 内部専用：revealで選ばれなかった残りをrest先へ送る。count＝その枚数だけ使用者が選んで送り、残りは公開中のまま次の手順へ渡す（rest:"deckTop" だけ。BS50-X06・Q8008）。addedByOtherEffect＝残りの行き先を置き換えた継続効果で手札へ送る印（B35-1）。デッキへ戻すときは順番を1回で選ばせる（destPidが持ち主。選ぶのはctx.owner、orderBy:"deckOwner" のときだけ持ち主。BSC31-028・029）
 | { type: "summonBatchFlush" } // 内部専用：オープンから複数体を同時に召喚し終えたあと、後回しにした召喚時効果をまとめて発揮する（summon.ts flushSummonBatch）
 | { type: "revealFinishSummon"; noSummonEffects?: true; skipOnSummon?: true; asPaidOriginalCost?: true; paidWithSoulCore?: true; soulCoreTrashed?: true } // 内部専用：revealApplyOneのdest:summon（tensho既定）で【転召】の対象選択から中断したときの続き。selfが召喚済みのインスタンス
 | { type: "declareOpenedSummon"; candidates: { index: number; exhausted?: true }[]; cursor: number; declared: { index: number; exhausted?: true }[] } // 内部専用：revealOpen で特定カード名（openedBy sourceName timing:"onHandReturn"）によりオープンされたカードの召喚宣言を1枚ずつ取る（BS38-002・006。Q6095）
 | ({ type: "declareRevealedAccel"; outerEffectId: string; cursor: number } & (
       | { source: "revealed"; items: { pid: PlayerId; cardId: string; index: number }[]; declared: { pid: PlayerId; cardId: string; index: number; accelEffectId: string }[]; started?: true }
       | { source: "openBoth"; items: { pid: PlayerId; cardId: string }[]; declared: { pid: PlayerId; cardId: string; accelEffectId: string }[]; added: { pid: PlayerId; cardId: string }[]; after: { type: "openBothCompareCost"; ownCardId: string; oppCardId: string; ownCost: number; oppCost: number; then: EffectAction } | { type: "openBothSummon"; oppCardId: string; ownCardId: string; pick?: CardPick } }
   )) // 内部専用：デッキからオープンされたカード（kind:"accelUseWhenRevealed"）の【アクセル】使用宣言を1枚ずつ取る（F47-27。SD47-006。Q19781・Q19783）。宣言した札はオープン中／召喚候補から抜き、発揮は outerEffectId の派生の束へ積む。started＝revealed の候補をいまの公開ゾーンで作り直し済み
 | { type: "resolveRevealedAccel"; pid: PlayerId; cardId: string; entryId: string; accelEffectId: string; paidCost?: number; flashTaxPaid?: true; flashTaxDeclined?: true } // 内部専用：宣言済みのオープン【アクセル】1枚分を派生の束で発揮する（F47-27。払えなければ破棄。Q19785）。paidCost＝支払い元選択（effectCostPay）で支払い済みのコスト
 | { type: "addOpenedToHand"; items: { pid: PlayerId; cardId: string; dest: "hand" | "placeNexus" | "tegamoto" | "fieldMagic" | "summon" | ["hand", "placeNexus"]; placePayFixed?: number; summonPay?: "free" | "cost" | { fixed: number }; summonExhausted?: true; oncePerTurnByName?: true; effectId?: string }[]; cursor: number; skipPrev?: true; added?: { pid: PlayerId; cardId: string }[]; after?: { type: "openBothCompareCost"; ownCardId: string; oppCardId: string; ownCost: number; oppCost: number; then: EffectAction } | { type: "openBothSummon"; oppCardId: string; ownCardId: string; pick?: CardPick } } // 内部専用：デッキからオープンされたカード（openedBy by:"anyDeckOpen" / "sourceDeckOpen"）を1枚ずつ任意で手札に加える／無償または固定コスト支払いで配置する／コストを支払って／支払わずに疲労状態で召喚する（F-SD2・F5558-18。SD40-004・SD40-X03・BS43-083・BS44-077/086/088/092・BS46-091/092/094/095・BSC32-009・BS49-001・BS51-036/044。Q16887・Q16906・Q28146・Q8071・Q8081）
 | { type: "openedExtraToHandPick"; slot: RevealedExtraToHandSlot } // 内部専用：openedExtraToHand（F5054-8）で候補が複数あるときの手札回収選択の再開（logic/keywords/openedExtraToHand.ts）
 | { type: "tenshoResume"; dest: "trash" | "void"; stage: "afterTargetTrigger" | "afterEvent"; skipSubstitute?: true } // 【転召】の途中で**誘発が選択待ちを立てた**ときの再開専用（内部専用）。手順は「コアを外す＋対象スピリットの効果発揮 → 対象の消滅 → 召喚時効果」で、**消滅は効果の発揮が解決しきってから**（2026-08-13ユーザー確認）。stage:"afterTargetTrigger"＝『転召の対象になったとき』の誘発の後（置換の判断から再開）、"afterEvent"＝『転召が解決したとき』の誘発の後（コア処理と消滅だけ）
 | { type: "exhaustPayDecide"; targetInstanceId: string; sourceInstanceId: string; effectId: string; causePid: PlayerId; causeType: CardType; bofuSourcePid?: PlayerId | undefined; bofuSourceInstanceId?: string | undefined; sourceColors?: Color[] | undefined; effectSourceInstanceId?: string | undefined; sourceCardId?: string | undefined; extraSourceTypes?: CardType[] | undefined; scope?: "targeted" | "area" | undefined; ask?: true; resume?: EffectAction } // **内部専用**：kind:"exhaustPreventByPay" の「払って疲労を防ぐか」の確認専用。chosenOption が「払う」ならコストを払って疲労せず、それ以外は疲労させる（resume 指定時は疲労させず結果を resume へ渡す）
 | { type: "payNegateDecide"; targetInstanceId: string; discardCount: number; chosenIndices?: number[]; sourceName: string; resume: EffectAction; once?: { sourceInstanceId: string; effectId: string } } // once＝oncePerTurn の耐性で、払ったときに「ターンに1回」を消費する印。 // 「自分の手札1枚を破棄することで、その効果を受けない」の**確認専用**（内部専用）。答えを GameState.payNegateDecision に置いてから resume を解決し直す。スキップでも resume を解決するので requestCardChoice の resolveOnSkip を立てる
 | ({ type: "exhaustNegateDecide"; targetInstanceId: string; sourceName: string; resume: EffectAction } & (
       | { payKind: "self"; exhaustSourceInstanceId: string } // chosenOption が「疲労させる」なら発生源自身を疲労させる（BS39-RV019）
       | { payKind: "opponentSpirit"; sourceInstanceId: string; candidateInstanceIds: string[]; optionLabels: string[] } // chosenOption が optionLabels のどれかなら、同じ位置の相手スピリットを疲労させる（BSC32-003）
   )) // **内部専用**：kind:"targetNegateByExhaust" の確認専用。払えたら payNegateDecision に paid:true を置いてから resume を解決し直す
 | { type: "tegamotoNegateDecide"; targetInstanceId: string; count: number; sourceName: string; resume: EffectAction } // **内部専用**：kind:"targetNegateByTegamotoToHand" の「手元のカードを手札に戻すことで、その効果を受けない」の確認専用（F47-10。BS47-045）。選んだ手元カードを手札に戻して payNegateDecision に paid:true を置き resume を解決し直す
 | ({ type: "braveSwapNegateDecide"; targetInstanceId: string; pay: number; sourceName: string; resume: EffectAction } & (
       | { stage: "pickTegamoto" }
       | { stage: "pickHostBrave"; tegamotoIndex: number; hostBraveInstanceIds: string[]; optionLabels: string[] }
   )) // **内部専用**：kind:"targetNegateByBraveSwap"（F1012-30・CB12-023）の確認専用。手元のブレイヴと合体中のブレイヴを選んで1コスト払い入れ替え、payNegateDecision に paid:true を置いて resume を解決し直す
 | ({ type: "kourinNegateDecide"; targetInstanceId: string; resume: EffectAction } & (
       | { stage: "pick"; candidateCardIds: string[]; optionLabels: string[] }
       | { stage: "afterKourin"; cardId: string }
   )) // **内部専用**：kind:"targetNegateByKourin"（F0911-18・CB09-064）の確認専用。手札から[ソウルコア]をトラッシュに置いたものとして《煌臨》し、payNegateDecision に paid:true を置いて resume を解決し直す
 | { type: "tenshoSubstituteChoice"; dest: "trash" | "void"; exhaustInstanceId?: string } // 【転召】置換（constraint "tenshoCoreSubstitute"）の任意発動の再開専用（内部専用）。chosenOption が「疲労する」なら疲労してコアを維持、それ以外は通常どおりコアをdestへ。exhaustInstanceId＝**selfでなくこのインスタンス**（宣言した発生源＝ネクサス）を疲労させる
 | { type: "keywordSummonPayRewriteChoice"; rewritten: EffectAction; original: EffectAction } // 【オンステージ】/【フレンド】の「コストを支払わずに」を有償の支払いに変更するかの確認専用（内部専用。BSC33-052-1）。chosenOption が変更側なら rewritten（支払い差し替え済みの召喚）、それ以外は original（無償のまま）を解決する。待つ間カードは元の置き場（手札/手元/公開ゾーン）に残るので、待ちが捨てられてもカードは消えない
 | { type: "burstPreEffectInternal"; actorPid: PlayerId; action: EffectAction; sourceCardId?: string; sourceInstanceId?: string; sourceColors?: Color[]; sourceType?: CardType } // 内部専用。バースト発動時にその効果の解決前に、掛けた側（actorPid）の効果として action を解決する（B35-12。logic/burstPreEffect.ts。カードデータには書かない）
 | { type: "onstageSubstituteChoice"; choices: { label: string; exhaustInstanceId: string; restTarget: "self" | "subject" }[]; then: EffectAction; full: EffectAction; subject: { kind: "host" } | { kind: "handCard"; cardId: string } } // 【オンステージ】／【アーマー進化】の戻しを疲労で代える（globalConstraint "onstageReturnSubstitute"／"armorShinkaReturnSubstitute"。BSC18-039-1・BSC23-X02-2・CB05-056-e3）任意発動の再開専用（内部専用）。subject で場のホスト戻し（デッキの下）と手札カード起動の戻し（手札）を区別する。chosenOption が一致した候補の exhaustInstanceId を疲労させて then だけ解決、それ以外は full（pay 全体）を解決する
 | { type: "grantedTriggerAskInternal"; action: EffectAction } // **内部専用**：期間つきで与えた任意の誘発（grantTrigger.optional）を、発火したとき「発動しますか？」と聞いてから解決する（非対話なら発動する）
 | { type: "trashReturnToHandInternal"; cardId: string; onceEffectId?: string; ask?: true; matchByName?: true; includeFieldMagics?: true } // **内部専用**：トラッシュの自分のカードを手札に戻す。ask＝持ち主に「戻しますか？」を聞く（非対話なら戻す）。trashReturnOnOwnSpiritDestroyed／trashReturnOnOwnHeavyExhaust の「手札に戻せる」（任意。2026-10-11 ユーザー確認）。onceEffectId＝同名ターン1回の枠（戻したときに取る）。matchByName＝カード名一致の別版も候補に含め、複数枚あれば持ち主が1枚選ぶ（BSC22-123・Q26143）。includeFieldMagics＝自分のフィールドに置かれているマジック（field.magics）も候補に含める（BS48-RV011・Q25637）
 | { type: "askBraveBattleContinueInternal"; pid: PlayerId; hostInstanceId: string; keptIds: string[]; role: "attacker" | "coAttacker" | "blocker" | "coBlocker" } // **内部専用**：合体スピリットのブレイヴを2つ以上残したときの「どちらでバトルを継続しますか」を、残した直後に別の選択待ち（remainedAction 等）が立っていた場合に再開スタックから聞く（#869）。カードデータには書かない
 | { type: "summonFreeFromTrashIndexInternal"; trashIndex: number; pay: EffectPay; cardId?: string; ask?: true } // **内部専用**：トラッシュの指定位置のカードを pay の方法で召喚する。trashSummonOnNameSummoned の確認に答えたとき・複数枚目の確認の解決に使う
 | SummonExtraCostAnswer & { type: "trashSummonPaidInternal"; via: "fushi" | "fushiFree" | "mill"; cardId: string; trashIndex: number; freeNexusInstanceId?: string; placeCores?: number; placeSoulCore?: true; braveChoice?: BraveCombineChoice; beforeTrash?: true } // 【不死】（fushiFree＝魔門で無償）・ミノガメンの支払い待ち（effectCostPay）から、払い済みとして召喚を再開する内部専用。beforeTrash＝トラッシュに置くかわりの召喚（Q6491）
 | SummonExtraCostAnswer & { type: "summonFreeIndexInternal"; zone: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown"; index: number; grandwalkerPaySourceId?: string; opponentCorePayChoice?: "asked" | "own"; takeover?: SummonEffectRef; ignoreSummonCondition?: true; skipTensho?: true; skipOnSummon?: true; skipOracle?: true; effectSourceColors?: Color[]; summonedBy?: string; exhausted?: true; destroyAtBattleEnd?: true; forbidOpponentBurst?: true; atEndStep?: EffectAction; lv1CostZeroThisTurn?: true; sourceCardId?: string; braveTargetInstanceId?: string; braveChoice?: BraveCombineChoice; conditionExhaustChoice?: SummonConditionExhaustChoice; ultimateTollChoice?: EffectUltimateSummonTollChoice; lifeTollChoice?: "asked" | "paid"; freePreludeDone?: true; preludeTargets?: SummonPreludeTarget[]; placeCores?: number; placeSoulCore?: true; paidWithSoulCore?: true; payCost?: true; effectPay?: Exclude<EffectPay, "free">; asPaidOriginalCost?: true; payRequirement?: "soulCore"; fullReduction?: true; costPaid?: true; costOverride?: number; paidAsIf?: number; reserveOnly?: true; sourceKeep?: { instanceId: string; keepCores: number }; surchargeBatch?: true; declinable?: true; millDeckCount?: number; then?: EffectAction; thenTargetInstanceId?: string; keywordResolvedRecord?: KeywordResolvedRecord; byEffectActorPid?: PlayerId; presentedSummonGrants?: PresentedSummonGrant[] } // **内部専用**：召喚の余分の支払い待ちを挟んだ召喚の続き（summonSurcharge.ts）。costPaid＝payCost のコストは置くコアの待ちで払い済み。costOverride＝payCost の総コストの置き換え（「コスト◯として召喚できる」。軽減はさらに効く。BS30-X02-1）
 | { type: "freeSummonPreludeStepInternal"; cardId: string; effectId: string; sourceInstanceId: string | null; stage: "confirm" | "pickCore"; picked?: Record<string, number>; resume: Extract<EffectAction, { type: "summonFreeIndexInternal" }> } // **内部専用**：効果による手札召喚時の summonPrelude（onFreeSummon:"ask"）の確認と相手の創界神ネクサスのコア割り振り選択から再開する
 | { type: "summonMillChooseInternal"; cardId: string; labels: string[]; counts: number[]; resume: EffectAction } // **内部専用**：効果召喚のコスト支払い時の任意デッキ破棄枚数選択（F12）から再開する
 | { type: "bunshinSeparate"; hostInstanceId: string } // 上に重ねた分身スピリットを疲労状態で分離する（BS25-023。バトル終了時の予約から）
 | SummonExtraCostAnswer & { type: "summonTrashHandCostInternal"; summon: Extract<GameAction, { type: "summonFromTrash" }> } // 内部専用：プレイヤーのトラッシュ召喚で払う手札を選んだ後、同じ操作をやり直す
 | { type: "noop" } // 何もしない。magicNegate の確認など、アクション解決以外の pendingChoice のプレースホルダ。カードデータには書かない
 | { type: "fireAgain"; action: EffectAction; confirmed?: true } // 解決後に「同じ効果をもう1度だけ発揮できる」と聞き、承諾されたら action をもう1度解決する（対象は選び直す）
 | { type: "keywordRepeatWrap"; keyword: Keyword; instanceId: string; action: EffectAction } // 内部専用。【フレンド】【増食】の解決を包み、解決中に起きたこと（召喚したか・残りを加えたか）の報告を受けて keywordRepeatAfter へ引数で渡す（§4.2 D。logic/keywords/keywordRepeat.ts）。確認を断れば包んだ列ごと解決されないので、もう1度は起きない
 | { type: "keywordRepeatAfter"; keyword: Keyword; instanceId: string; summoned: boolean; thenRepeat?: { sourceInstanceId: string; sourceCardId: string }; settled?: true; repeaterKeys?: string[] } // 内部専用。キーワード解決後の「もう1度だけ発揮」（kind:"keywordRepeat"／keywordRevealRest thenRepeat）の判定。summoned＝そのキーワードの召喚が実際に起きたか（召喚の完了点から報告され、場に残っているかでは見ない）。settled＝派生誘発の区切り（settleDerived）を挟んだ後。もう1度が起きると判定したときだけ区切りを挟む（Q12040）
 | { type: "keywordRepeatFire"; keyword: Keyword; instanceId: string } // 内部専用。keywordRepeat の任意確認に承諾したあと、そのスピリットのキーワードをもう1度発揮する（2回目なのでさらに繰り返さない）
 | { type: "burstMagicFreeOrThenPay"; cardId: string; payTiming?: "main" | "flash"; payCost?: number; drawn?: number; colorless?: true; flashTaxPaid?: true; flashTaxMode?: "freeFlash" | "payFlash" } // burstMagicFreeEffect（BS16-070）の選択肢の解決専用。keywords/burst.tsのtryBurstMagicFreeOrThenPayが積み、actions/control.tsのハンドラがchosenOptionの文言で分岐する。drawn＝バースト効果の解決中に引いた枚数（Q22650：thenPay との合算上限の元になる。無償の分岐には使わない）
 | { type: "applyReviveOnDestroy"; instanceId: string; effectId: string; sourceInstanceId?: string; sourceCardId?: string; sourcePid?: PlayerId }
 | { type: "applyBounceStay"; instanceId: string; queueEvent: string; sourceInstanceId: string; sourceCardId: string; effectId: string } // **内部専用**。戻しの誘発の列に並べた任意の「フィールドに残る」1件（F3435-32・#2607②）
 | { type: "applyBounceStayNonOptional"; instanceId: string; queueEvent: string } // **内部専用**。同・非任意の「フィールドに残る」1件（順番だけ選べて、残ること自体は断れない）
 | { type: "reviveFinishInternal"; targetInstanceId: string; sourceInstanceId: string; effectId: string; rested: boolean; sourceName: string; mode?: "destroy" | "bounce" } // **内部専用**。reviveOnDestroy.cost.summonBraveFromHand / summonSpiritFromHand で召喚が終わった直後に破壊待機・戻し待機中の対象を復活確定させる（F6・BS39-RV002／F45-17・BS45-X04）
 | { type: "reviveDestroyedByHandSummonInternal"; targetInstanceId: string; rested: boolean; sourceName: string } // **内部専用**。freeSummonFromHand.reviveDestroyedIfName で召喚が終わった直後に破壊待機中の元スピリットをフィールドに残す（BSC26 F4・BSC26-026）
 | { type: "reviveAllDestroyedByHandSummonInternal"; rested: boolean; optional: boolean; sourceName: string; confirmed?: true }
 | { type: "reviveOneDestroyedByHandSummonInternal"; filter: ResolvedTargetFilter; sourceName: string; rested: boolean } // **内部専用**。freeSummonFromHand.reviveOneDestroyedOwn で召喚が終わった直後に、破壊待機中の自分のスピリットで filter に合う1体を持ち主が選んで同じ状態でフィールドに残す（BS49-038-1）。対象は ctx.targetInstanceId
 | { type: "returnOneLeavingByHandSummonInternal"; filter: ResolvedTargetFilter; sourceName: string; sourceCardId: string } // **内部専用**。freeSummonFromHand.returnOneLeavingOwnToHand で召喚が終わった直後に、離脱待機中（破壊・消滅・戻し）の自分のスピリットで filter に合う1体を持ち主が選んで手札に戻す（F3435-24・BSC35-XXA01・Q12447）。対象は ctx.targetInstanceId
 | { type: "applyNexusReviveOnDestroy"; instanceId: string; byOpponentEffect?: boolean } 
 | { type: "tenshoCoreDump"; dest: "trash" | "void" } // 【転召】のpendingChoice再開専用。維持コア割れは既存の消滅処理（destroySpirit "deplete"）に委ねる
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
 | { type: "myUnitActivated"; partnerIds: string[] } // 内部専用。lineUp が「AすることでB」の B を解き終えた直後に積み、fieldEvent "ownKeywordActivated"（keyword:"myUnit"、並べたスピリットは eventInfo.myUnitPartners）を発火する
 | { type: "attachImajinSlotInternal"; pid: PlayerId; hostInstanceId: string; braveInstanceId: string; braveInst?: CardInstance; afterCombine?: true } // 内部専用。異魔神ブレイヴの1体目の合体で左右どちらの枠に合体するかの選択から再開する（Q565）
 | { type: "tosshinNextTarget"; blockerInstanceId: string; choosing?: Runtime<true>; chosenIds?: Runtime<string[]>; picked?: Runtime<PickedTargets> } // 内部専用。【突進】でブロックしたスピリットが破壊されたとき破壊待機の列で解決し、次にブロックさせる最低コストの相手スピリット1体を指定する（keywords/tosshin.ts。Q5954・Q5964）
 | { type: "godatsuResume"; stage: "pick" | "cast"; allowAccel?: true; cardId?: string; flashTaxPaid?: true; flashTaxOption?: string } // 内部専用。【強奪】（keywords/godatsu.ts）の選択待ちからの再開。stage:"pick"＝公開した相手手札から破棄する1枚を選ぶ／stage:"cast"＝破棄したカードの効果を発揮するか（メイン/フラッシュの選択を含む）を選ぶ。allowAccel は発動時の godatsuAllowAccel 有無を引数で運ぶ（Q22783）
 | { type: "invokeFieldMagicEffectResume"; stage: "pickTiming" | "returnToHand"; instanceId: string; thenMayReturnToHand?: true; flashTaxPaid?: true; flashTaxChoiceLabel?: string } // 内部専用。F48-10（actions/invokeFieldMagic.ts）：場のマジック効果発揮のタイミング選択／発揮後の手札戻し確認からの再開
 | { type: "invokeFieldMagicEffectResume"; stage: "confirmRevealed"; cardId: string; restTo: "hand"; flashTaxPaid?: true; flashTaxChoiceLabel?: string } // 内部専用。F1012-24（actions/invokeFieldMagic.ts）：オープンしたマジックの効果発揮選択からの再開
 | { type: "invokeFieldMagicEffectResume"; stage: "runDeferred"; cardId: string; choiceLabel: string; flashTaxPaid?: true } // 内部専用。F1012-24（actions/invokeFieldMagic.ts）：残ったカードを手札に加えた直後に選んだマジック効果を発揮する
 | ({ type: "handLifeGuardThenPay"; pid: PlayerId; cardId: string; flashTaxPaid?: true } & ({ timing: "flash" | "main" } | { summonSelf: Exclude<EffectPay, "free">; skipOracle?: true } | { action: EffectAction })) // 内部専用。beforeOwnLifeDamagedFromHand（BS38-073 / G47-8 BS47-040）で手札から破棄した直後にコストを支払ってフラッシュ/メイン効果を発揮、または自身を召喚する
 | { type: "lifeGuardPlaceSelfOnField"; pid: PlayerId; cardId: string; ask?: true } // 内部専用。lifeLossDeckExcludeGuard（BSC33-056）の除外判定の後、「このカードをフィールドに置ける」を聞く（ask＝まだ聞いていない）
 | { type: "millInterruptUse"; cardIds: string[]; flashTaxPaid?: true } // 内部専用。magicBeforeOpponentMill（BS41-092）で相手のデッキ破棄効果発揮前に手札から使用する選択の実行
 | { type: "resumeFunsaiAfterInterrupt"; spiritInstanceId: string } // 内部専用。magicBeforeOpponentMill の割り込み後に【粉砕】を再開する（再確認しない）
 | { type: "pickBounceCoresToTrashSoul"; pid: PlayerId; instanceId: string; event: string; order?: string[] } // 内部専用。coresToTrash:N で手札に戻る個体にソウルコアがありコア数がNより多いとき、持ち主の選択を受けて moveReturned を再開する（BSC33-013）
 | {
     type: "summonPreludeResumeInternal"
     summonerPid: PlayerId
     summon: Extract<GameAction, { type: "summon" }>
     decided: Record<string, "prevented" | "declined">
     targetNegateDeclined?: string[]
     step:
         | { kind: "targetNegate"; key: string; targetInstanceId: string }
         | { kind: "exhaustPrevent"; key: string; prevented?: boolean }
         | { kind: "repaid" }
     placeCores?: number
     placeSoulCore?: true
     paidWithSoulCore?: true
 } // 内部専用。summonPrelude（BS39-023 等）の疲労を相手がコスト支払いで防ぐか確認し、防がれた場合は支払いを選び直して召喚を再開する
 | { type: "summonEffectLifeTollResume"; instanceId: string; takeover?: SummonEffectRef; paid?: true; byFushi?: true; onlyEffectIds?: string[]; byBurst?: true; paidWithSoulCore?: true; paidOriginalCost?: true; allowWhileWaiting?: true } // 内部専用。globalConstraint "lifeToll"（gate:"summonEffect"）の確認・支払い後に『召喚時』効果を再開する（BS42-003・BS42-009）
 | { type: "lifeTollLostInternal"; lifeReduced: number; burst: "noActivation" | "noEffect" | null } // 内部専用。召喚のために払ったライフが減った後の誘発・バースト（lifeToll.ts）
 | { type: "nexusDeployLifeTollResume"; instanceId: string; placedTogether: string[]; paid?: true; fromHand?: true; paidWithSoulCore?: true } // 内部専用。globalConstraint "lifeToll"（gate:"summonEffect"）の確認・支払い後に『配置時』効果を再開する（BS42-003・BS42-009）
 | { type: "voidCoreEffectRepeatInternal"; stage: "wrap" | "after" | "fire"; action?: EffectAction; repeatAction: EffectAction; sourceCardId: string; sourceType: CardType; sourceColors: Color[]; sourceInstanceId?: string; selfInstanceId: string | null; effectId?: string; targetInstanceId?: string; usedVia?: string; gained?: boolean; startedDestroyWaiting?: true; startedVanishWaiting?: true } // 内部専用。voidCoreEffectRepeat（BS42-XX02-2。BS42_PARTS.md §8.1）の包み・解決後判定・2回目の実行
 | SummonExtraCostAnswer & { type: "kourinOriginRedirectSummonInternal"; sourceInstanceId: string; cardId: string; originIndex: number; sourceName: string; braveChoice?: BraveCombineChoice; placeCores?: number; placeSoulCore?: true } // 内部専用。targetRedirect（to:"summoned", summonFrom:"kourinOrigin"）の煌臨元無償召喚と選択待ちからの再開（BS43-X03【煌空蝉】）
 | { type: "keepAndReturnReorderInternal"; targetPid: PlayerId; preDeck: string[]; nonFieldCardIds: string[]; fieldScheduledCardIds: string[]; desiredOrder: { cardId: string; kind: "nonField" | "field" }[] } // 内部専用。keepAndReturnRest（BS43-X04・Q7044）で手札・手元・フィールドの戻しがすべて完了した後、実際にデッキの下に加わったカードを決めた順番へ並べ直す
 | { type: "beforeOnKourinOpenInternal"; sourceInstanceId: string; effectId: string; openCount: number; groups: CardPick[]; stage: "ask" | "open" | "pick"; chosenIndices?: number[] } // 内部専用。beforeOnKourinOpen（CB01-055。FC1-6）の任意確認・オープン・指定カード各1枚回収＋残り破棄（logic/keywords/beforeOnKourinOpen.ts）
 | { type: "followBraveOnChoshinkaInternal"; hostInstanceId: string; oldHostInstanceId: string; braveInstanceId: string; effectId: string; refreshOnFollow?: true } // 内部専用。followBraveOnKeywordSummon（CB03-CP01-2。FC2-1c）の任意合体確認からの再開
 | { type: "swapSelfWithZoneInternal"; targetInstanceId: string; sourceCardId: string; entries: { zone: "hand" | "trash"; cardId: string }[]; refreshed?: true } // 内部専用。swapSelfWithZone（FC4-10・CB04-057、F49-10・BS49-020）の選択待ちからの再開
 | { type: "offerTrashToHand"; items: { pid: PlayerId; cardId: string; effectId: string; dest?: "tegamoto"; thenAction?: EffectAction; summonPay?: { fixed: number } | "free"; placePayFixed?: number; payGrandwalkerPick?: GrandwalkerPick; stayInTrashAction?: EffectAction; stayInTrashOptional?: boolean }[]; cursor: number } // 内部専用。onMilledFromDeck（by:"source"・《神託》含む）でトラッシュに置かれたカードを1枚ずつ手札に加えるか（dest:"tegamoto" は手元に置くか、summonPay 指定時は固定コスト支払いまたは無償で召喚するか、placePayFixed 指定時は固定コスト配置か強制手札回収か、stayInTrashAction 指定時はトラッシュに残ったまま強制/任意でアクションを解決するか）聞き、加えたときだけ thenAction を実行する（BS44-086/088/092・BS45-034・BS48-001/004・BS50-001/015/037・BSC32-009・BS52-074・BS53-078）
 | { type: "offerDeckBottomToTegamoto"; pid: PlayerId; cardIds: string[]; cursor: number } // 内部専用。onDeckBottomToTegamoto（G45-16・BS45-062）：自分の青の効果でデッキの下に戻すカードを1枚ずつオープンして手元に置くか聞く
 | { type: "offerTrashToHandSummon"; pid: PlayerId; cardIds: string[]; cursor: number; srcColors?: Color[]; actorPid?: PlayerId } // 内部専用。summonInsteadOfTrashToHand（F54B-3・BS54-012）：トラッシュから手札に戻るカードを1枚ずつ無償召喚するか聞く
 | { type: "onHandDiscardedByOpponentEffectInternal"; cardId: string; effectId: string; optional: boolean; action: EffectAction } // 内部専用。F44-12（BS44-032）：手札から相手の効果で破棄されたカード自身の効果解決と任意確認
 | { type: "onHandDiscardedOrToTegamotoInternal"; cardId: string; effectId: string; optional: boolean; oncePerTurnByName: boolean; action: EffectAction } // 内部専用。F5253-34（BS53-059）：手札から自分の指定発生源の効果で破棄/手元行きしたカード自身の効果解決
 | { type: "offerDeployInsteadOnTrashed"; pid: PlayerId; gwInstanceId: string; placedCardIds: string[]; offerItems: { cardId: string; effectId: string }[]; cursor: number; acceptedCardIds: string[] } // 内部専用。F53B-2（BS53-066）：配置時《神託》でトラッシュに置かれるカードを配置置換するか聞く
 | { type: "offerHandDiscardSelfToTegamoto"; pid: PlayerId; offerCardIds: string[]; cursor: number; putToTrashIds: string[]; allDiscardedIds: string[]; effectOwnerPid: PlayerId | null; tryFreeSummon: boolean; sourceInstanceId?: string; sourceCardId?: string; sourceType?: CardType; sourceExtraTypes?: CardType[] } // 内部専用。F5253-35（BS53-061・062）：手札から破棄されるカードを1枚ずつトラッシュのかわりに手元に置くか聞く
 | { type: "stackFromHandOnOwnKourinInternal"; cardId: string; effectId: string; targetInstanceId: string; optional: boolean } // 内部専用。F44-4（BS44-011）：自分の《煌臨》時に手札から煌臨元カードとして追加する任意確認・実行
 | { type: "grandwalkerSkillOpenSummon"; skillAction: MoveCardsSummonAction; phase: "pickSkill" | "pickSelf"; skillPicked: number[]; selfCursor: number; selfPicked: { index: number; pay: Exclude<EffectPay, "free">; effectId: string }[]; askingSkill?: true; askingSelf?: true } // 内部専用。G47-4（BS47-030/032・Q7575）：創界神【神技】のオープン召喚と openedBy(withSkillSummon) の同時宣言・同時召喚
 | { type: "onSelfPutToTrashByEffectInternal"; cardId: string; effectId: string; action: EffectAction } // 内部専用。F47-28（BSC32-002-2）：効果によってトラッシュに置かれたカード自身の効果解決（派生の束に並ぶ）
 | { type: "onExcludedByDestroyedVanishedInternal"; sourceInstanceId: string; sourceCardId: string; effectId: string; action: EffectAction } // 内部専用。F47-38（BSC32-034-1）：消滅/破壊の行き先置き換えで除外したときの、発生源1枚ごとの誘発解決（派生の束に並ぶ）
 | { type: "finishHandDiscardNotifyInternal"; cardId: string } // 内部専用。BS46-X10【神技：4】で破棄したカードの召喚時効果を解決し終えた後に、破棄誘発（BS46-026 の自己召喚等）とトラッシュ移動通知を流す（Q22920）
 | { type: "deferredEventBurstInternal"; check: EventBurstCheck } // 内部専用。W49-14（BS49-091・094）：suppressOpponentBurst(afterPay) の解決中に起きた相手バースト判定を、afterPay 確認まで derivedItems に保留する
 | { type: "suppressOpponentEffectsAndBurstsInternal"; effectId: string; opp: PlayerId; handReducedCountBefore: number } // 内部専用。W49-14：afterPay 成立時に、この効果で積まれた相手側の派生効果・保留バースト・手札減少通知を取り消す
 | { type: "flushDeferredEventBurstsInternal"; effectId: string } // 内部専用。W49-14：afterPay を支払わなかったとき、derivedItems に保留していた相手バースト判定を解放して判定する
 | { type: "openedDirectCombineSummonStep"; slots: OpenedDirectCombineSlot[]; cursor: number; askingCard?: true; chosenIndex?: number } // 内部専用。WSB-6（BS49-063・072）：デッキオープン直後に神話ブレイヴ1枚を創界神ネクサスへ直接合体召喚する手順と選択待ちからの再開
 | { type: "attackOwnSideTrigger" } // 内部専用。FW1-17（BS48-X10）：アタックステップ開始時効果の選択待ち再開後、最後に指定された個体で持ち主自身への強制アタックを実行する
 | { type: "attackStepStartAfterBurst" } // 内部専用。F1012-34（CB12-X01）：相手のアタックステップ開始時のバースト宣言確認の後、開始時誘発（fireStepTriggers）と attackOwnSideTrigger を続ける
 | { type: "burstThenPayFlash"; pid: PlayerId; cardId: string; cost: number; action: EffectAction; drawn?: number; colorless?: true; flashTaxPaid?: true } // 内部専用。G7-3：バースト発動後のフラッシュ thenPay でフラッシュ効果の代価を払った後に payMagicCostThenResolve を再開する
 | { type: "freeMagicOnLifeLossUse"; pid: PlayerId; cardId: string; flashTaxPaid?: true } // 内部専用。G7-3：ライフ減少時の無償マジック（BS41-091）でフラッシュ効果の代価を払った後に使用する
 | { type: "applyProvocationUseInternal"; pid: PlayerId; cardId: string; atAttackStart?: true; endTurnIfDeclined?: true; flashTaxPaid?: true } // 内部専用。G7-3：プロボケイション／マジックロープでフラッシュ効果の代価を払った後に使用する
 | { type: "castMoveCardFlashInternal"; pid: PlayerId; from: import("./moveCardsAction").MoveCardsAction["from"] | "burst"; cardId: string; origin?: "trash"; fixedCost?: number; castTiming?: "flash"; flashTaxPaid?: true } // 内部専用。G7-3：moveCards（castWithCost）でフラッシュ効果の代価を払った後に使用する
 | { type: "kourinStackFlashInternal"; pid: PlayerId; instanceId: string; cardId: string; mode: KourinMode; flashTaxPaid?: true } // 内部専用。G7-3：revive cost.kourinStack でフラッシュ効果の代価を払った後に《煌臨》で重ねる
 | { type: "flipAfterSeparateInternal"; flippedFrom: CardInstance; cause: FlipCause } // 内部専用。flipCard の手順3（ブレイヴ分離）の選択待ち解決後に手順4〜6（最低Lv消滅・カウント・誘発）を再開する
 | ({ type: "flipBraveChoiceInternal"; cause: FlipCause; magicUseId?: string; needSpiritCore?: true } & (
      | { stage: "host" }
      | { stage: "slot"; hostInstanceId: string }
      | { stage: "spiritCore" }
  )) // 内部専用。裏がブレイヴの転醒で、裏返す前の合体先／スピリット状態・異魔神左右・スピリット状態時のコア取り元の選択から再開する（logic/flipBrave.ts。Q28145・Q565・Q25789）
 | {
      type: "rebirthBundleInternal"
      reason: string
      entries: (
          | { instanceId: string; rebirthIndex: number; leaveKind?: "destroy" | "vanish" | "return"; hostInstanceId?: string; magicUseId?: never; requireDestroyWaitingIds?: never }
          | { magicUseId: string; rebirthIndex: number; requireDestroyWaitingIds: string[]; instanceId?: never; leaveKind?: never }
      )[]
      chosen?:
          | { instanceId: string; rebirthIndex: number; leaveKind?: "destroy" | "vanish" | "return"; hostInstanceId?: string; magicUseId?: never; requireDestroyWaitingIds?: never }
          | { magicUseId: string; rebirthIndex: number; requireDestroyWaitingIds: string[]; instanceId?: never; leaveKind?: never }
      stage?: "pick" | "pay" | "cores" | "flip"
      fromFlash?: true
  } // 内部専用。fromFlash＝フラッシュのボタンから使った。同じ出来事で条件を満たした同一持ち主の《転醒》を1項目に束ねた選択・支払い・コア移動・裏返し（logic/rebirth.ts。Q1279）
 | { type: "rebirthNexusVanishCommitInternal"; ownerPid: PlayerId; instanceId: string; actorPid?: PlayerId; deferTrigger?: true } // 内部専用。相手によるネクサス消滅で《転醒》（selfLeavesField）を確認したあと、裏返らず残っていれば消滅を確定する（logic/nexusVanish.ts）
 | { type: "finishHandPaySelfMagicNegate"; pid: PlayerId; cardId: string; handIndex: number; effectId: string; info: NonNullable<import("./choice").PendingChoice["magicNegate"]> } // 内部専用。F5253-38（BS53-072）：effectCostPay でコストを払い終えた後に手札から破棄して相手マジックを無効にする
 | { type: "kongenKaikiInternal"; instanceId: string; leaveKind: "destroy" | "vanish" | "return"; stage?: "confirm" | "deploy"; frontCardId?: string; backCardId?: string; placeCores?: number; placeSoulCore?: true; paidWithSoulCore?: true } // 内部専用。【根幻回帰】の確認・ブレイヴ分離・コストを支払っての表ネクサス配置（logic/kongenKaiki.ts。Q1369〜Q1372・Q31613）
 | { type: "attackDeclareRedirectInternal"; attackerInstanceId: string; coAttackerIds: string[]; targetSpiritInstanceId: string; exhaustedByAttack: boolean; coExhaustedIds: string[]; picked?: Runtime<PickedTargets> } // 内部専用。アタック宣言の指定に対する【天魔・影武者】の確認後の再開（GameEngine.ts doAttack・Q17280）
 | ({ type: "completeLifeGainInternal"; lifePid: PlayerId } & (
      | { kind: "resumeAction"; actorPid: PlayerId; selfInstanceId: string | null; sourceCardId: string | null; srcType: CardType | null; action: EffectAction }
      | { kind: "fuuin"; subjectInstanceId: string | null; sourceName: string; srcType: CardType | null; srcInstanceId: string | null; keepInstanceId: string | null; lifeGainReplaceDeclinedIds: string[] }
      | { kind: "coreStepToLife"; lifeGainReplaceDeclinedIds: string[] }
      | { kind: "coreStepReserveBonus"; count: number }
      | { kind: "voidOneToLife"; instId: string; sourceId: string | null; lifeGainReplaceDeclinedIds: string[] }
      | { kind: "trashNonSoulOneToLife"; instId: string; lifeGainReplaceDeclinedIds: string[] }
  )) // 内部専用。F53B-9（BS53-X05・Q8433）：replaceOwnLifeGain の確認待ちで「置き換えない」を選んだときに本来のライフ増加処理を再開する
 | { type: "destroyBorrowedSummonTargetInternal"; targetInstanceId: string; isCombinedBrave: boolean } // 内部専用。C15B-10（CB15-064）：借りた召喚時効果の解決後に、バースト召喚時なら元の相手スピリット/ブレイヴを破壊する
 | { type: "grandwalkerReviveDecideInternal"; gwOwnerPid: PlayerId; gwInstanceId: string; sourceInstanceId: string; effectId: string; destroySourceName: string; byOpponent: boolean; braveCantRemain: boolean; suppressOwnEffects: boolean } // 内部専用。C15B-13（CB15-071）：創界神ネクサス破壊時の「フィールドに残ることができる」の確認結果を受けて残置または破壊を確定する
