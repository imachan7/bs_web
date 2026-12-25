// 効果の定義のうち、事象で起きる誘発（召喚時・ステップ・盤面の出来事・破壊時の復活など）
import type { LeaveCause } from "./leaveCause"
import type { BurstDestroyedCond, BurstEvent, CardPick, CardType, Color, EffectAction, EffectCounter, FamilyFilter, FieldEvent, Keyword, Phase, ResolvedTargetFilter, SelfRelativeBpFilter, TargetFilter, TriggerEvent, WhileCombined } from "../type"
import type { SummonedFrom } from "./cardInstance"
import type { MoveKourinOriginFromOriginAction } from "./kourinOrigin"
import type { KourinMode } from "./kourin"
import type { GrandwalkerPick } from "./grandwalkerAction"
import type { DeckEffectSourceFilter } from "./deckSourceFilter"
import type { SoulCoreZoneCond } from "./soulCoreCond"
import type { DateRange } from "../../../shared/rules/dateRange"

// partnerFilter の maxBp だけ、ResolvedTargetFilter に無い "subjectBp"（イベント主体の実効BP以下）を書ける。
// 主体はイベントごとに違う（ownSpiritBlocked＝ブロックされた側）ので、解決は fieldEventTriggers が主体を見て行う
export type PartnerFilter = ResolvedTargetFilter | (Omit<ResolvedTargetFilter, "maxBp"> & { maxBp: "subjectBp" })

// battleWon の勝者のカード名の絞り込み。部分一致（winnerNameContains）と完全一致（winnerName。「[カード名]」。BSC29-005-2）は同時に書けない
type BattleWinnerName = { winnerNameContains?: undefined } | { winnerName?: undefined }

export type EffectDefTrigger =
    | {
          id: string
          kind: "extraStepAfterAttackStep" // 既定はターン1回・断れない。アタックステップが無いターンは発揮しない
          levels: number[]
          fixedStep?: "draw" | "refresh" | "refreshAndAttack" // あれば選択待ちを出さず指定ステップを固定で行う（refreshAndAttack＝リフレッシュ→追加アタック）
          condition?:
              | { ownFieldStrictlyOnlyColor: Color }
              | { ownFieldHasNames: string[] }
              | { selfHasSoulCore: true }
              | { soulCoreIn: SoulCoreZoneCond }
              | { count: EffectCounter; atLeast: number } // 自分の場がその色1色だけ／指定名のカードがすべている／自身にソウルコア／個数条件
          optional?: true // 「〜行える」＝任意。interactiveTargets では確認を出し、断れば回数を消費しない
          oncePerTurnByName?: true // 「この効果はターンに1回しか使えない」（プレイヤー・カード名ごと。onceByNameUsed を使う）
          oncePerGameByName?: true // 「この効果はゲーム中に1回しか使えない」（プレイヤー・カード名ごと。usedOncePerGameNames を使う）
          noTurnLimit?: true // ターン1回制限が無い効果（追加のアタックステップ後にも改めて判定する。BS34-032-2）
      }
    | {
          id: string
          kind: "trashReturnAtStep" // トラッシュにある間、持ち主の指定ステップ開始時に自動で手札へ戻る
          step: "end" | "attack" // 戻るステップ（"end"＝自分のエンドステップ、"attack"＝自分のアタックステップ開始時）
          maxCount?: number // cardIdごとの1ターンの上限枚数
          oncePerTurnByName?: true // カード名ごとにターン1回（同名別版も候補に含め、複数枚あれば持ち主が1枚選ぶ。Q26143）
          condition?: { soulCoreIn: SoulCoreZoneCond } | { ownSpiritMatches: ResolvedTargetFilter } // あれば集める時点で条件を満たすときだけ戻る（BS34-080-1・BS35-094-1）
          optional?: true // 任意（「手札に戻すことで〜」など。BS39-073）
          then?: EffectAction // 手札に戻したあとに続けて解決する効果（pay の cost として使う。A も B も完全に解決できるときだけ発揮可。BS39-073）
      }
    | {
          id: string
          kind: "trashSummonAtEndStep" // トラッシュにあるこのカードは、持ち主の『自分のエンドステップ』に通常のコストを払って召喚できる（任意。Q4749・Q4750：エンドステップ開始時点でトラッシュに無いものは発揮しない。枚数ぶんそれぞれ）
      }
    | {
          id: string
          kind: "handDrawStepBonus" // 手札にあるこのカードは、持ち主のドローステップのドローの前にこのカードを破棄することでドローを1枚増やせる（任意。枚数ぶんそれぞれ。Q4758・Q4763：ドローの後には破棄できない）
      }
    | {
          id: string
          kind: "triggered"
          keyword?: Keyword // ラベルのみ（spiritHasLabeledKeyword が判定）
          trigger: TriggerEvent
          levels: number[] | null
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" }
          whileCombined?: WhileCombined
          whileKourin?: true
          hostKinds?: ("spirit" | "ultimate")[] // ブレイヴ側のエントリ用：合体先の種別がこれに含まれるときだけ発揮する（キーワードの hostKinds と同じ意味。合体条件を無視してスピリットに合体しても「このアルティメット」書きの効果は発揮しない＝Q20486・#882）。判定は誘発を集める所（triggers.ts の matches 等）で braveHostKindMatches を使う
          separateEffect?: true // 『』の見出しの区切り。このエントリから別の見出しの効果になる（BS13-049イリテバンが借りる単位。2026-11-16 ユーザー確認）
          combinedBraveColors?: Color[] // 合体中のブレイヴのいずれかがこの色を持つとき（多色は1色でも該当。2026-09-07確認）
          action: EffectAction
          optional: boolean // 「〜できる」＝任意。interactiveTargetsでは発動確認を出す
          eventTarget?: "use" | "ignore" // onBlock/onBlocked/onBattleStart/onBattleResolve/onBattleEnd では必須。"ignore"＝行動に渡さない（condition 等の判定には常に渡す）
          oncePerTurn?: true // 発生源1体につきターン1回
          onceScope?: "name" // oncePerTurn と併用。個体でなくプレイヤー・カード名ごとに1回
          oncePerGameByName?: true // 〔ゲームに1回：同名〕。プレイヤーごとに、同じカード名で2回目以降は発揮できない
          heading?: "attack" | "block" | "attackOrBlock" // 印刷された見出し（『このスピリットのアタック時』等）。結果連動型（onBattleWin 等）にだけ書く。onAttack／onBlock は trigger から導く（shared/rules/effectHeading.ts。#505）
          fromHandOnly?: true // trigger:"onDeploy" 限定。手札から配置されたときのみ
          burstSummonOnly?: true // バースト効果の解決中の召喚のみ（バーストで自身を召喚した場合を含む）
          turn?: "own" | "opponent" // 発生源の持ち主基準
          condition?:
              | { opponentNexusColorsAtLeast: number } // 色数は重複除く
              | { ownSpiritMatches: ResolvedTargetFilter } // 自分のスピリットのうち絞り込みに合うものが1体以上いる（発生源自身も数える。AuraCondition.ownSpiritMatches と同じ判定）
              | { anySideSpiritMatches: ResolvedTargetFilter } // 自分か相手のフィールドのいずれかに絞り込みに合うものが1体以上いる（ownSpiritMatches の両陣営版。CP14-X01R）
              | { ownFieldHasColorNexus: Color } // 自分のフィールド
              | { grandwalkers: GrandwalkerPick } // 条件に合う創界神ネクサスがある（matchingGrandwalkers）
              | { targetSameLevelAsSelf: true } // onBlocked 用
              | { firstAttackOfTurn: true }
              | { lastFunsaiHasNexus: true }
              | { lastFunsaiHasSpirit: true }
              | { targetMinBp: number } // onBlock 用
              | { targetBlockedMaxBp: number } // targetMinBp の鏡（onBlock 用）
              // fieldEvent.condition 側の targetMaxBp とは別物（あちらは onLifeDamaged のアタッカーを見る）
              | { targetHasColor: Color } // onBlocked 用
              | { targetMaxCost: number } // onBlocked 用
              | { targetMinCost: number } // targetMaxCost の鏡。onBlock＝アタッカー、onBlocked＝ブロッカーのコストがこれ以上
              | { targetNotMaxLevel: true } // onBlocked 用
              | { ownNameIncludesCountAtLeast: { names: string[]; count: number } } // 自分のフィールドのスピリットを数える
              | { battleLoserMaxCost: number } // onBattleWin 専用
              | { opponentHandAtLeast: number } // 相手の手札枚数
              | { ownHandAtLeast: number } // 発火しないので確認も出ない
              | { ownHandAtMost: number } // 自分の手札枚数がこれ以下（BS36-053・054）
              | { bothFieldsHaveMinBpSpirit: number } // 両陣営のフィールドにそれぞれ実効BPがこの値以上のスピリットがいる
              | { battleOpponentMatches: SelfRelativeBpFilter } // いま成立しているバトルの、発生源がアタッカーならブロッカー・ブロッカーならアタッカーが絞り込みに合う（AuraCondition 側は発生源でなく持ち主から見た相手側で引く）
              | { battleOpponentMatches: SelfRelativeBpFilter; selfHasSoulCore: true } // 同上＋発生源自身に[ソウルコア]が置かれている（BS34-038-2）
              | { blockedByDirectedTarget: true } // onBlocked／onBattleEnd 限定。このブロックが指定アタックの指定先によるもの。単独でも battleOpponentMatches と組み合わせても効く（判定は条件の分岐の連なりより前で独立に行う。指定の事実は fireTrigger の引数で運ぶ）
              | { blockedByDirectedTarget: true; battleOpponentMatches: SelfRelativeBpFilter } // 同上＋バトル相手が絞り込みに合う（BS30-X01-2 後半）
              | { requirePrevAttackerCombined: true } // ターン開始でリセット
              | { ownLifeAtMost: number } // 自分のライフ
              | { selfSummonedByFushi: true } // onSummon 限定
              | { selfDestroyedByOwnEffect: { sourceFamily: string | string[] } } // onDestroy 限定。sourceFamily＝発生源カードが静的に持つ系統（配列＝OR）。バトルは含まない。waiting.context を読む
              | { selfDestroyedByUltimate: true } // onDestroy 限定。破壊した側が相手のアルティメット（バトルの相手、または効果の発生源。相打ちを含む）
              | { selfDestroyedByOpponent: true } // onDestroy 限定。バトルのBP比較も含む
              | { selfDestroyedByOpponent: true; soulCoreIn: SoulCoreZoneCond } // 同上＋【封印時】（P16-14-3）
              | { selfVanishedByOpponent: true } // onVanish 限定。相手の効果でコアが0個になった消滅のときだけ（waiting.byOpponent）
              | { ownNexusNameKindsAtLeast: { nameContains: string; count: number } } // 枚数でなく異なるカード名の種類数
              | { ownFamilyNameKindsAtLeast: { family: string; count: number } } // 指定系統の自分のスピリットの異なるカード名の種類数（F14。BSC16-X01-3）
              | { ownBurstSet: boolean } // false 指定時はセットしていない間だけ
              | { opponentBurstSet: boolean } // 相手がバーストをセットしている間だけ（false はしていない間）
              | { opponentFieldColorsAtLeast: number; spiritsOnly?: true } // 相手フィールドの色の種類数
              | { ownFieldOnlyColor: Color; spiritsOnly?: true } // 自分のフィールドが指定色1色だけ
              | { ownCardsOnlyColor: { zones: ("field" | "tegamoto" | "trash")[]; color: Color; atLeast: number } } // 自分の指定ゾーンのカードがすべて color を持ち、合計 atLeast 枚以上（【闇奥義・天獄】。BS42-X02-3）
              | { ownFieldOnlySymbolColor: Color; ownColorSymbolsAtLeast: { color: Color; count: number } } // 【輝石奥義・天】（F10。BS40-CP01〜03）：自分のフィールドのシンボルが指定色だけで、その色のシンボルが count 個以上。2つは必ず一緒に書く（片方だけは書けない）。別色としても扱うシンボル・究極シンボルがあると不成立（Q6468・Q6469）
              | { ownTrashOnlySymbolColor: Color; ownTrashColorSymbolsAtLeast: { color: Color; count: number } } // 【輝石奥義・地】（BS41-CP02）：自分のトラッシュのカードに印刷されたシンボルが指定色だけで、その色のシンボルが count 個以上。2つは必ず一緒に書く（片方だけは書けない）。他色シンボル・究極シンボルがあると不成立（Q6662）。シンボルの無いカードは妨げにならない
              | { ownFieldOnlySelfAndNamed: { nameContains: string } } // 自分のスピリット/アルティメットが、発生源自身とカード名に nameContains を含むちょうど1体だけ（LM16-D04-2）
              | "selfWasAttacker" // state.battle.attackerInstanceId と突合
              | { ownAllHaveTeam: string } // 1体以上かつ全員が所属。0体は不成立とする簡略化
              | { ownAllHaveFamily: string }
              | { ownTeamAtLeast: { team: string; count: number; restedOnly?: true } } // AuraCondition.ownTeamAtLeast と同じ判定。restedOnly 指定時は疲労状態の個体だけを数える
              | { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれているとき（部品 A）
              | { soulCoreIn: SoulCoreZoneCond } // [ソウルコア]の居場所（部品 E）
              | { ownKeishoExcludedTeamAtLeast: { team: string; count: number } } // 直近の《継召》で除外したカードを数える
              | { summonedBy: string } // CardInstance.summonedBy と突合
              | { selfHasBraveNamed: string } // 発火したスピリット（合体スピリットのホスト）に、このカード名のブレイヴが合体している
              | { selfHasBraveFamily: FamilyFilter } // 同じく、この系統を持つブレイヴが合体している（いずれか。ブレイヴのカード側の系統を見る）
              | { braveBothSlots: TargetFilter } // 異魔神ブレイヴの左右の合体元が両方ともフィルタを満たすとき
              | { combinedWithSymbollessBrave: true } // 発火したスピリット（合体スピリットのホスト）がシンボルを持たないブレイヴと合体しているとき（BS36 F1）
              | { paidOriginalCost: true } // onSummon 限定。軽減・無償・コスト変更なしで本来のコストを支払って召喚したとき（BS37-XX01。Q6084）
              | { selfSummonedFrom: SummonedFrom } // onSummon 等。発生源自身の召喚元（CardInstance.summonedFrom）が一致するときだけ発揮（BSC29-001〜003・LM16-01〜03。Q12098）
              | { dateRange: DateRange } // 実世界の月日の範囲の間だけ（P16。判定は shared/rules/dateRange.ts の inDateRange）
      }
    | {
          id: string
          kind: "burst" // 発生源は場でなくバーストエリア（docs/design/BURST.md）
          // effectSources には入れない＝継続効果（aura/constraint 等）の発生源にはならない
          event: BurstEvent // バースト条件として書ける出来事だけ（fieldEvent.ts の BURST_EVENTS。#1261）
          immediateOn?: { event: "ownSpiritAttacked"; subjectFilter: ResolvedTargetFilter } // セット中、この出来事の直後にバースト条件を無視して「ただちに」発動できる。出来事で誘発した効果の列より先に解決する（Q13128・Q13129。CB04-055）
          sBurst?: true // Sバースト（BS32）。通常条件でも発動でき、起導では条件無視で発動できる（Q450）。hasSBurst の絞り込みが読む
          summonSourceTypes?: CardType[] // opponentSummonEffectResolved 限定：発揮した『召喚時』効果の発生源の種別（F26。省略時はスピリット／ブレイヴ。BS32-070 はスピリット／アルティメット）
          alsoOnKourin?: true // opponentSummonEffectResolved 限定：『このスピリットの召喚/煌臨時』発揮後（BS44 S3。省略時は『召喚時』のみ反応）
          subjectSide?: "own" | "opponent" // fieldEvent の同名軸と同じ意味
          subjectKinds?: ("spirit" | "ultimate")[] // 事象の主体の種別。省略はスピリットだけ（TargetFilter.kinds と同じ読み方）
          byOpponentEffectOnly?: true // 条件文が相手起因のバースト限定（ownSpiritDestroyed「相手による〜破壊後」／opponentHandAdded「相手の効果によって相手の手札が増えた後」。文面との対応は validate-cards が検査する）
          alsoOnVanishByOpponent?: true // ownSpiritDestroyed＋byOpponentEffectOnly 限定。「相手による自分のスピリット消滅/破壊後」：相手によって消滅したときも発動する（BSC15-005。消滅の事実と相手起因は破壊後バーストの列が info.vanishedByOpponentEffect で運ぶ。通常の破壊バーストは消滅では発動しない）
          destroyedColorFilter?: Color // ownSpiritDestroyed 限定
          destroyedFamilyFilter?: string // ownSpiritDestroyed 限定。見出しの系統制限（「相手による系統：「詩姫」を持つ自分のスピリット破壊後」。BSC28-021・X02、#1563）。destroyedColorFilter と同じく発動可否を絞る
          destroyedMinBp?: number // ownSpiritDestroyed 限定。発動の条件ではなく効果の条件（満たさなければ発動して不発）
          condition?:
              | { ownLifeAtMost: number } // 自分のライフ
              | { ownNexusAtLeast: number } // 自分のフィールドのネクサス数
              | { grandwalkers: GrandwalkerPick } // 条件に合う創界神ネクサスがある（matchingGrandwalkers）
              | { ownTrashColorCountAtLeast: { color: Color; count: number } } // 自分のトラッシュ
              | { ownTrashCardTypeCountAtLeast: { cardType: CardType; count: number } } // 自分のトラッシュ
              | { ownCoresTotalAtLeast: number } // 自分のフィールド/リザーブ/トラッシュのコアの合計
              | { ownHandAtLeast: number } // 自分の手札枚数
              | { bothFieldsRestedSpiritsAtLeast: number } // 自分と相手のフィールドの疲労状態スピリットの合計
              | { ownColorCountAtLeast: { color: Color; count: number } } // 自分の指定色のスピリットの合計体数
              | { ownFieldHasKeywordAny: Keyword[] } // 配列＝OR
              | { opponentHandAtLeast: number } // 相手の手札枚数
              | { burstDestroyedColor: Color } // ownSpiritDestroyed 限定（同時破壊なら全メンバーの色）
              | { burstDestroyed: BurstDestroyedCond } // ownSpiritDestroyed 限定。同時破壊のうち**1体でも**指定（色はOR・コスト・系統・名前部分一致）をすべて満たせば真。メンバーごとに判定するので、別々の個体で満たした組み合わせは偽
              // destroyedColorFilter は発動可否を絞るのに対し、こちらは action 内側の条件分岐用
              | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number } } // family 配列＝OR
              | { opponentFamilyCountAtLeast: { family: FamilyFilter; count: number } } // 相手のフィールドのスピリット
          // 満たさないときは action の解決だけを飛ばす（宣言自体は event の時点で成立。BURST.md §1）
          destroyedAsTarget?: true // 破壊されたスピリットの cardId を targetInstanceId に入れる
          action: EffectAction
          thenPay?: "main" | "flash" // 同カードの kind:"magic" で timing 一致のエントリを追加で発揮できる（任意）
          colorlessWhenVia?: "kido" // 指定の経路で発動したとき、このバースト効果と thenPay のフラッシュ/メイン効果まで発生源の色を空にする（Q25468）
          alsoDrawIfDestroyedColor?: Color // ownSpiritDestroyed 限定。「さらに」＝同時。destroyedColorFilter と違い action 全体は止めない
          returnSelfToHandAfter?: true // finishBurstActivation の既定の行き先（トラッシュ）を上書きし、「その後」に手札へ戻す
          activateWhenDiscardedByOpponent?: true // セットしているこのカードが相手によって破棄されたとき、バースト条件を無視して発動できる（BS28-072・074・081。宣言は破棄の時点で fireDiscardedBurstCheck が取る）
          ignoreOpponentActivationBan?: true // セットしているこのバーストは相手の「バーストを発動できない」効果を受けない（F20。BS40-022。Q6378）
      }
    | {
          id: string
          kind: "step"
          keyword?: Keyword // ラベルのみ（spiritHasLabeledKeyword が判定。一騎打の step エントリ用）
          // ⚠️ ステップ開始時に自動で発揮する（timing:"end" 指定時のみ終了時）。
          // 『自分のメインステップ』でも「ステップ開始時」の明記が無い（任意タイミングで使う）ものは kind:"activated" timing:"main" を使う
          step: Phase | "each" // "each"＝スタート〜エンドの全7ステップ開始時（【呪縛】Q5937）
          turn: "own" | "opponent" | "both" // own=持ち主がturnPlayerの時、opponent=非turnPlayerの時、both=常に
          timing?: "end" // 省略時＝開始時。発火点があるのは attack のみ
          whileCombined?: WhileCombined
          hostKinds?: ("spirit" | "ultimate")[] // triggered の同名欄と同じ（ブレイヴ側のエントリ用。#882）
          oncePerTurn?: true // 発生源1体につきターン1回（同名複数体はそれぞれ1回）
          onceScope?: "name" // oncePerTurn と併用。個体でなくプレイヤー・カード名ごとに1回
          uniqueByName?: true // 「この効果は重複しない」：同名の発生源の同じ効果idは1つのステップで1回だけ発火（Q4798。BS25-038-2）
          // この効果自身が追加のエンドステップを生む場合、無いと無限ループになる
          levels: number[] | null
          action: EffectAction
          optional?: true // triggered.optional と同じ
          beforeStepAction?: true // step:"draw" | "core" | "refresh" | "each" 限定。「ドローしないことで〜」「コアを置かないことで〜」「リフレッシュでコアを戻す前」（Q5938・Q5939）用
          // 指定が無ければ本体の後（2026-08-27）
          condition?:
              | "handNotGreaterThanOpponent" // 持ち主の手札枚数が相手以下
              | "selfWasRefreshedThisStep" // 発生源自身がこのリフレッシュステップで回復した場合のみ
              | { ownSymbolColorAtLeast: { color: Color; count: number }; noAttacksThisTurn?: true } // noAttacksThisTurn 指定時はさらにこのターン未アタックが必要
              | { ownColorTotalAtLeast: { color: Color; count: number } } // スピリット+ネクサス合計
              | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number } } // family 配列＝OR
              | { ownHandAtLeast: number } // 自分の手札枚数
              | { ownNameIncludesCountAtLeast: { names: string[]; count: number } } // 自分のフィールドのスピリットを数える
              | { opponentDeckNotEmpty: true } // 相手のデッキが0枚のときは発揮しない
              | { ownTrashOnlyColor: Color } // 自分のトラッシュ
              | { ownSpiritMinCost: number } // 自分のフィールド
              | { ownSpiritMinBp: number } // 自分のフィールド
              | { ownRefreshedSpiritsAtLeast: number } // 自分のフィールド
              | { ownBurstSet: boolean } // false 指定時はしていない間だけ
              | { noAttacksThisTurn: true } // このターン未アタック
              | { opponentBurstSet: boolean } // false 指定時はしていない間だけ
              | { ownTeamAtLeast: { team: string; count: number; restedOnly?: true } } // AuraCondition.ownTeamAtLeast と同じ判定。restedOnly 指定時は疲労状態の個体だけを数える
              | { ownAllHaveTeam: string } // triggered/activated と同じ判定
              | { ownAllHaveFamily: string }
              | { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれているとき（部品 A）
              | { soulCoreIn: SoulCoreZoneCond } // [ソウルコア]の居場所（部品 E）
              | { ownKeishoExcludedTeamAtLeast: { team: string; count: number } } // 直近の《継召》で除外したカードを数える
              | { summonedBy: string } // CardInstance.summonedBy と突合
              | { ownFieldOnlyColor: Color; spiritsOnly?: true } // 自分のフィールドが指定色1色だけ
              | { braveBothSlots: TargetFilter } // 異魔神ブレイヴの左右の合体元が両方ともフィルタを満たすとき
              | { ownFieldMagicTypeTag: string } // 自分のフィールドに残っているマジック（field.magics）に、指定した【タイプ：X】を持つものがある間（BSC28-X04【呪歌】。Q12084）
              | { dateRange: DateRange } // 実世界の月日の範囲の間だけ（P16。判定は shared/rules/dateRange.ts の inDateRange）
              | { ownKourinThisTurn: true } // このターン、自分が《煌臨》していたとき（state.kourinsThisTurn。BS40-069-1・077-2。#1914）
      }
    | {
          id: string
          kind: "freeSummonFromHandOnDiscarded" // 手札にあるこのカード自身の効果（破棄されるとき/されたときにコストを支払わずに召喚できる）
          by: "opponentSpirit" | "opponent" | "ownEffect" // opponentSpirit＝相手のスピリットの効果（BS09-025）／opponent＝相手の効果（BS14-040）／ownEffect＝自分の効果（BS36-056）
          levels: null // 手札のカードにレベルは無いので常にnull
      }
    | {
          id: string
          kind: "freeSummonFromHandOnOwnSummoned" // 手札/トラッシュにあるこのカード自身の効果（「できる」＝任意）。きっかけの召喚の『召喚時』と同じ列に並ぶ。召喚条件は召喚の直前に判定する（ULTIMATE_PLAN A2）。同名が複数あれば1枚ずつ（Q19150・Q11953・Q11959）
          when: "ultimateSummoned" | "shoraiSummoned" | "braveSummoned" | "ownEffectSpiritOrBraveSummoned" // ultimateSummoned＝自分のアルティメットが召喚されたとき／shoraiSummoned＝【招雷】で自分のスピリットが召喚されたとき／braveSummoned＝自分のブレイヴが召喚されたとき（合体した状態・スピリット状態のどちらも。BS30-X02-1）／ownEffectSpiritOrBraveSummoned＝自分の効果で自分のスピリット/ブレイヴが召喚されたとき（BS34-044-1）
          zones: ("hand" | "trash")[] // 誘発する領域（必須。省略で手札にしない）
          familyFilter?: FamilyFilter // when:"braveSummoned" 用。召喚されたブレイヴの系統の絞り込み（配列＝OR）
          bravePick?: CardPick // when:"braveSummoned" 用。召喚されたブレイヴの絞り込み（BS36 F1）
          cost?: number // 指定時は有償版：そのコストとして召喚できる（軽減はさらに効く。Q5251）。省略時はコストを支払わずに召喚できる
          levels: null
      }
    | {
          id: string
          kind: "freeSummonFromHandOnOwnSummoned"
          when: "spiritSummoned" // 特定のカード名の自分のスピリットが召喚されたとき（BSC25-028・Q11953）
          spiritName: string // 召喚された自分のスピリットのカード名（完全一致。必須）
          zones: ("hand" | "trash")[] // 誘発する領域（必須。省略で手札にしない）
          levels: null
      }
    | {
          id: string
          kind: "freeSummonFromHandOnOwnDeckMill" // 手札にあるこのカード自身の効果（「できる」＝任意）。自分の「相手へのデッキ破棄効果」（【粉砕】を含む。Uトリガーのヒット効果は含まない）で相手のデッキから破棄されたとき。手札に同名が複数あれば1枚ずつ（Q18344）
          levels: null // 手札のカードにレベルは無いので常にnull
          milledPick?: CardPick // 破棄されたカードの中に pick に合うカードが1枚以上あるときだけ（fieldEvent の milledPick と同名・同義。F22）
      }
    | {
          id: string
          kind: "freeSummonFromHand" // 手札/トラッシュ/手元にあるこのカード自身の効果（「できる」＝任意）。自分のスピリットが破壊/消滅/バウンスされた列に並ぶ（SD42-008・BS43-X06 等）
          levels: null // 手札のカードにレベルは無いので常にnull
          event: "ownSpiritDestroyed"
          cause: { destroyed: "any" | "opponent" | "opponentEffect"; vanished: "none" | "opponent" | "opponentEffect" } // 破壊・消滅それぞれの対象範囲（省略不可。opponentEffect＝相手の効果のみ・バトルのBP比べは含まない）
          zones?: ("hand" | "trash" | "tegamoto")[] // 誘発するゾーン（省略時は ["hand"]）
          filter?: TargetFilter // 破壊/消滅された自分のスピリットの絞り込み（色・コスト）
          alsoOnReturnByOpponent?: true // 相手の効果で手札かデッキに戻るときも同じ filter で誘発する（BS37-047-1。Q6023）
          byOpponentSpirit?: true // 相手のスピリットの効果または相手のスピリットとのBP比べで破壊されたときだけ（Q11868）
          then?: EffectAction // 召喚に成功したときに続けて解決する効果
          reviveDestroyedIfName?: { name: string; rested: boolean } // 召喚に成功したあと、破壊待機中の元スピリットが指定名（完全一致）ならフィールドに残す（BSC26 F4・BSC26-026）
          reviveAllDestroyedOwn?: { rested: boolean; optional: boolean } // 召喚に成功したあと、破壊待機中の自分のスピリットすべてを rested 状態でフィールドに残す（optional:true なら任意確認。CB01 FC1-4c・CB01-038-2）
          uniqueByName?: never
      }
    | {
          id: string
          kind: "freeSummonFromHand" // 手札にあるこのカード自身の効果（「できる」＝任意）。event の出来事で誘発した効果の列に並ぶ
          levels: null // 手札のカードにレベルは無いので常にnull
          // ownUTriggerGuarded＝自分のUトリガーのガードで誘発した列に並ぶ（ULTIMATE_PLAN C12 段5）／coresGainedFromVoid＝ボイドからコアが増えた出来事の列に並ぶ（Q5537）／ownSpiritVanishedByAwaken＝【覚醒】で自分のスピリットが消滅した列に並ぶ（Q5512）／opponentSpiritVanishedByOwnEffect＝自分の効果で相手のスピリット/アルティメットが消滅した列に並ぶ（BS38-016）／ownMagicUsed＝自分のマジック使用の効果発揮後に並ぶ（Q5581・Q5582）／opponentSoulCoreTrashed＝相手の[ソウルコア]が相手のトラッシュに置かれたとき、その効果発揮後（派生効果前に提示・解決後に召喚。Q5733〜Q5740）／opponentBurstActivated＝相手のバースト発動後（効果解決終了後。Q11697）／ownNexusDeployed＝自分のネクサスが配置されたとき（通常・効果・復活いずれも含む）
          event: "ownUTriggerGuarded" | "coresGainedFromVoid" | "ownSpiritVanishedByAwaken" | "ownMagicUsed" | "ownAttackEnded" | "opponentSoulCoreTrashed" | "opponentBurstActivated" | "ownKeywordActivated" | "ownNexusDeployed"
          keywordActivatedFilter?: Keyword // ownKeywordActivated 限定：発揮されたキーワードで絞る（BSC23-043-1：onstage）
          zones?: ("hand" | "trash")[] // 誘発するゾーン（省略時は ["hand"]）
          attackerFilter?: ResolvedTargetFilter // ownAttackEnded 限定：アタック終了した自分のスピリットの絞り込み
          returnAttackerAsCost?: true // ownAttackEnded 限定：アタックしたそのスピリットを手札に戻すことをコストにする（BS34-XX02-1）
          oncePerEvent?: true // ownAttackEnded 限定：1回のアタック終了につき1枚まで召喚する
          phase?: Phase // ownMagicUsed 限定
          turn?: "own" | "opponent" // ownMagicUsed 限定（省略＝お互い）
          magicPick?: CardPick // ownMagicUsed 限定
          then?: EffectAction // 召喚に成功したときに続けて解決する効果
          uniqueByName?: never
      }
    | {
          // 「自分の◯◯のスピリットの効果で相手のスピリット/アルティメットが消滅したとき」（BS38-016）。
          // 誰の効果か・何が消滅したかは省略すると意味が変わるので必須にする
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentSpiritVanishedByOwnEffect"
          sourceFilter: ResolvedTargetFilter // 消滅させた自分のスピリットの絞り込み
          subjectKinds: ("spirit" | "ultimate")[] // 消滅した相手の種別
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「自分のライフが減ったとき、コストを支払わずに召喚できる」（手札のカード自身。ownLifeLost の列に並ぶ。2026-12-23 ユーザー確認）。
          // 原因は省略すると意味が変わるので必須：any＝原因を問わない／opponentSpirit＝相手のスピリット（アタックでも効果でも。アルティメットは含まない）によるものだけ
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownLifeLost"
          cause: "any" | "opponentSpirit"
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 『相手のアタックステップ』等の限定（省略＝いつでも）
          condition?: { ownLifeAtMost: number } // 減った後のライフがこの数以下のときだけ
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「手札/手元にあるこのカードは、自分のカード名：「◯◯」がアタックしたとき、コストを支払わずに召喚できる」（BS43-RVX05-1）。
          // アタック宣言の列に並ぶ。アタックしたスピリットの名前（完全一致）と誘発するゾーンは必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSpiritAttacked"
          attackerName: string
          zones: ("hand" | "tegamoto")[]
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「手札にあるこのスピリットカードは、自分の◯のバースト発動後、コストを支払わずに召喚できる」（BS38-030。Q6129）。
          // 色を絞らないときは "any" を明示し、省略による既定値を作らない
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownBurstActivated"
          burstColor: Color | "any"
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「手札にあるこのカードは、自分の◯◯が（【オンステージ】で）召喚されたとき、コストを支払わずに召喚できる」（LM16-D04・PB16-D03）。
          // 召喚されたスピリットの絞り込みと召喚の由来は、省略すると意味が変わるので必須にする（問わない由来は "any"）。
          // 召喚された側のスピリット自身は手札にいないので、自分自身の召喚では誘発しない
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownSpiritSummoned"
          subjectFilter: ResolvedTargetFilter
          summonedBy: "any" | "onstage" // 使うカードが出たら値を足す（誤字を型で止める）
          zones: ("hand" | "trash")[]
          uniqueByName?: true // 「この効果は重複しない」：同名が複数あっても1回の召喚で聞くのは1枚だけ（P16-22）
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
      }
    | {
          // 「トラッシュ/手札にあるこのスピリットカードは、自分の◯◯が《煌臨》したとき、コストを支払わずに召喚できる」（BS41-060。Q6593）。
          // 《煌臨》した自分のスピリットを、重ねた後の姿で見る。subjectFilter・zones は必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownKourinStacked"
          subjectFilter: ResolvedTargetFilter
          zones: ("hand" | "trash")[]
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: true
      }
    | {
          // 「手札にあるこのスピリットカードは、相手がブレイヴを召喚したとき、コストを支払わずに召喚できる」（BS41-XX01。Q6643〜Q6647）。
          // 召喚されたブレイヴの『召喚時』と同じ列に並び、ターンプレイヤーが解決順を決める
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentBraveSummoned"
          excludeFamily?: string // 指定した系統を持つブレイヴの召喚では誘発しない（BS42-069「神銃」を持たないブレイヴ）
          destroysEventBrave?: true // 召喚されたそのブレイヴを破壊してからこのカードを無償召喚する（既に場に無ければ不発＝Q6769。BS42-069）
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 「バースト効果以外で相手がコストを支払わずにスピリットを召喚したとき、手札にあるこのスピリットカードは、コストを支払わずにただちに召喚できる」（BS41-069。Q6600）。
          // 召喚された側の『召喚時』の列より前に確認して解決する。exceptBurst: true は必須
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentSpiritFreeSummoned"
          exceptBurst: true
          then?: EffectAction
          keywordActivatedFilter?: never
          zones?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          reviveDestroyedIfName?: never
          uniqueByName?: never
      }
    | {
          // 『お互いのアタックステップ』等に相手のスピリット/アルティメットが召喚された/《煌臨》したとき、
          // 手札/トラッシュからコストを支払わずに召喚できる（CB01 FC1-4b・CB01-028-1。Q12836〜Q12838）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "opponentBattlerSummonedOrKourined"
          kinds: ("spirit" | "ultimate")[]
          zones: ("hand" | "trash")[]
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
          uniqueByName?: never
      }
    | {
          // F31-13：「〔重複不可〕手札/トラッシュにあるこのカードは、自分のフィールドに【歌】を持つ
          // マジックカードが置かれたとき、コストを支払わずに召喚できる」（BSC31-X03-1）。
          // 置かれたマジックのタイプ（typeTag）と誘発するゾーンは必須。uniqueByName:true 必須
          // （同名が手札とトラッシュの両方にあっても1回の配置で聞くのは1枚だけ。手札を優先する）
          id: string
          kind: "freeSummonFromHand"
          levels: null
          event: "ownFieldMagicPlaced"
          typeTag: string
          zones: ("hand" | "trash")[]
          uniqueByName: true
          keywordActivatedFilter?: never
          attackerFilter?: never
          returnAttackerAsCost?: never
          oncePerEvent?: never
          filter?: never
          byOpponent?: never
          alsoOnReturnByOpponent?: never
          byOpponentSpirit?: never
          phase?: never
          turn?: never
          magicPick?: never
          then?: never
          reviveDestroyedIfName?: never
          reviveAllDestroyedOwn?: never
      }
    | {
          id: string
          kind: "battleWon"
          role: "attacker" | "blocker" | "any" // ネクサスのバトル結果誘発。any＝どちらの役割でも
          levels: number[] | null
          action: EffectAction
          turn?: "own" | "opponent" // 持ち主がturnPlayerのときのみ／turnPlayerでないときのみ
          vanillaWinnerOnly?: true // 勝利したスピリットが効果の記述を持たない（バニラ）ときのみ
          winnerNameContains?: string // 勝ったスピリットのカード名（部分一致）
          winnerName?: string // 勝ったスピリットのカード名（完全一致。「[カード名]」。winnerNameContains と同時に書けない）
          winnerMinCores?: number
          winnerFamilyFilter?: FamilyFilter
          winnerKeywordFilter?: Keyword | Keyword[]
          winnerExcludeSelf?: true // 勝ったのが発生源自身なら発火しない（自身を名指しする別エントリと二重にならないように。BS15-036）
          // 配列＝OR。
          // ⚠️ ORをエントリ2つに分けて書かないこと。両方持つスピリットで二重に発火する
          winnerIsLentBuffTarget?: true // 同じマジックの直前の効果でBP増加した1体のときのみ。lentOnly とセットで使う
          winnerIsLentChoiceTarget?: true // targetChoiceLendThisTurn で選んだ1体のときのみ。lentOnly とセットで使う
          winnerCombinedOnly?: true
          winnerColorFilter?: Color
          loserMinBp?: number // 敗北して破壊された側の実効BP
          loserCostAtMost?: number // 敗北して破壊された側のコスト
          loserKinds?: ("spirit" | "ultimate")[] // 敗北して破壊された側の種別（省略時はスピリットだけ。「スピリット/アルティメットだけを破壊したとき」と書かれたエントリだけ両方を書く。ULTIMATE_PLAN B1）
          whileCombined?: WhileCombined
          selfOnly?: true // 発生源自身が勝利したときのみ
          firstAttackOfTurn?: true
          optional?: true // 「〜できる」＝任意
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurn で貸したもの）からのみ有効
          selfMode?: "source" // self に勝利スピリットでなく発生源インスタンス（ネクサス）を渡す
          condition?: { ownFieldOnlyColor: Color; spiritsOnly?: true }
          uniqueByName?: true // 「この効果は重複しない」（BS21_PLAN §2 の3）：同じ持ち主の同名の発生源の同じ効果idが1つの出来事で複数誘発しても、集めた候補の段階で2つ目以降を除く
          perRenjinDestroyedSpirit?: true // 【連刃】でBPを比べ破壊した相手スピリット1体につき action を解決する（BS31-X01-3）。相打ちでも発揮し（Q5330）、通常の「だけを破壊したとき」の収集（fireBattleWonTriggers）では集めず、破壊待機の列で DestroyContext.renjinDestroyed から集める
          perBattleOpponentLeft?: true // 指定アタックで成立したバトル相手がバトル中に消滅/破壊された1体につき action を解決する（BS34-X01-e4）。通常の fireBattleWonTriggers では集めず、BattleState.battleOpponentLeftTrigger 経由で消滅/破壊待機の列から集める
          onBattleOpponentLeft?: true // 通常バトル（指定アタック含む）でバトルしている相手（loserKinds 省略時はスピリットのみ）が手段を問わず消滅/破壊されたとき、消滅/破壊待機の列で action を解決する（BSC22-071-1・BSC22-X03-2）。通常の fireBattleWonTriggers では集めず、collectNormalBattleOpponentLeftTriggers が集める
      } & BattleWinnerName
    | {
          id: string
          kind: "fieldEvent"
          event: FieldEvent // 既存のFieldEventを流用
          keyword?: Keyword // 【連鎖】等のラベル（spiritHasLabeledKeyword が読む。BS30-017-2）
          levels: number[] | null
          vanishedBy?: "ownerAction" | "awaken" | "opponentEffect" // anySpiritVanished 限定。ownerAction＝消滅した個体の持ち主自身の行動（コストの支払い・自分の効果によるコア除去）による消滅だけ。awaken＝【覚醒】による消滅だけ（BSC20-001-2・003-3）。opponentEffect＝相手の効果による消滅だけ（SD33-011）
          perDestroyed?: true // ownSpiritDestroyed | opponentSpiritDestroyed | anySpiritVanished 限定。同時破壊でも破壊体数ぶん発火（「1体につき」「すべて」用）。省略時は同時破壊グループにつき1回＝Q22359
          oncePerSimultaneousExhaust?: true // ownSpiritExhausted | anySpiritExhausted 限定。1回の効果で同時に何体疲労しても1回（Q22561）。省略時は疲労した1体ごと（既存カードの挙動。全体に広げるかは未決 2026-12-02）
          oncePerTurn?: true // 発生源1体につきターン1回
          oncePerTurnPerSubject?: true // 発生源1体と出来事の主体1体の組ごとにターン1回（Q5513）。確認を断ったら消費しない
          maxPerTurn?: number // 発生源1体につき、このターンにこの回数まで（oncePerTurn の回数版。BS19-X06「ターンに3回まで」）
          onceScope?: "name" // oncePerTurn と併用。個体でなくプレイヤー・カード名ごとに1回
          oncePerGameByName?: true // 「この効果はゲーム中に1回しか使えない」（プレイヤー・カード名ごと。usedOncePerGameNames を使う。SD36-X02）
          whileCombined?: WhileCombined
          whileKourin?: true // 【煌臨中】のときだけ発火（entryActive が読む。BS42-061-e4）
          combinedBraveColors?: Color[] // 合体中のブレイヴのいずれかがこの色を持つとき
          action: EffectAction
          phase?: Phase // このステップでのみ発火
          excludePhase?: Phase // このステップでは発火しない
          turn?: "own" | "opponent" // own=持ち主がturnPlayerの時、opponent=非turnPlayerの時。省略時はどちらでも発火
          subjectSide?: "own" | "opponent" // イベントの主体がどちら側か（turn＝誰のターンかとは別軸。2026-08-16判断）
          subjectFilter?: ResolvedTargetFilter // イベントの主体（selfOverride）の絞り込み。主体が居ないイベントでは不成立。excludeSelf＝主体が発生源自身なら発火しない
          partnerFilter?: PartnerFilter // targetInstanceId（ブロッカー・アタッカーなどの相手役）の絞り込み
          colorFilter?: Color // ownNexusDestroyed 限定（主体が selfOverride を持たず eventColors で渡す）。ほかのイベントは subjectFilter.color
          sourceColorFilter?: Color // 「相手のこの色の〜の効果によって」起きたときだけ（currentEffectSource で判定）。colorFilter はイベント対象、こちらは効果の発生源の色
          sourceTypes?: CardType[] // event:"ownLifeDamaged"＝ライフを減らしたアタッカー（アタック）または効果の発生源の種別の絞り込み（SD22-012）。event:"opponentHandAdded"＝「相手のスピリット/マジックの効果で相手の手札が増えた」の発生源種別の絞り込み（currentEffectSource で判定。効果によらない増加＝ドローステップ等では発火しない。BS19-088）。event:"opponentSpiritExhaustedByOwnSpiritEffect"＝疲労させた効果の種別（eventInfo.causeType で判定。省略時はスピリット/ブレイヴの効果だけ）
          bySelfEffectOnly?: true // event:"opponentSpiritBpReachedZero"・"opponentDeckMilled"・"opponentSpiritExhaustedByOwnSpiritEffect"・"ownFunsaiMilled"・"ownHandDiscardedByEffect"（BS43-064-2「このスピリットの効果で…破棄したとき」）。発生源自身（合体中なら合体スピリット全体）の効果で起きたときだけ発火（出来事に渡した原因の発生源instanceIdで判定。原因が渡されない出来事では発火しない）
          byOwnEffectOnly?: true // event:"opponentDeckMilled"・"anyNexusDestroyed" 限定。自分の効果による相手のデッキ破棄（BS31-068-2）または自分の効果によるネクサス破壊（CB01 FC1-4a・CB01-005-2・Q12804）のときだけ発火
          byAnyEffectOnly?: true // event:"opponentHandAdded" 限定。自分・相手いずれかの効果による手札増加のときだけ発火（ドローステップ等の効果によらない増加では発火しない。sourceTypes 併用時は自分の効果も含める。BSC20-010）
          handCountAtLeast?: number // event:"anyHandAdded" 限定。手札が増えた後の手札枚数がこの値以上のときだけ発火（eventInfo.handCountAfter で判定。N3・BS35-X06）
          millSourceFilter?: ResolvedTargetFilter // event:"opponentDeckMilled" 限定。破棄を起こした自分のフィールド個体（合体中ブレイヴならホスト）が絞り込みに合うときだけ発火（kinds 省略時はスピリットのみ。BS31-096-2 / BS31-X06-2）
          millSourceOnAttackOnly?: true // event:"opponentDeckMilled" 限定。破棄を起こした効果が『このスピリットのアタック時』（【粉砕】を含む）のときだけ発火（BS31-X06-2）
          milledPick?: CardPick // event:"opponentDeckMilled" 限定。その破棄でトラッシュに置かれたカードの中に pick に合うカードが1枚以上あるときだけ発火（BS31-068-2 / BS31-096-2）
          discardedPick?: CardPick // event:"ownHandDiscardedByEffect" 限定。その破棄でトラッシュに置かれた手札のカードの中に pick に合うカードが1枚以上あるときだけ発火（BS43-064-2。milledPick と同型）
          ignoreEventTarget?: true // resolveActionにtargetInstanceIdを渡さない
          selfMode?: "source" // self にイベント対象でなく発生源インスタンス自身を渡す
          bpReachedAt?: number // ownSpiritBpReached 限定。前回BP < この値 <= 今回BP のときだけ
          blockerMaxBp?: number // ownSpiritBlocked 限定。ブロック宣言の時点の実効BP
          subjectMinBp?: number // イベントの主体の実効BP
          subjectRefreshed?: true // そのイベントの時点の状態
          subjectReceivesBpPlus?: true // 期間つき・常時・自身の効果を問わない（receivesBpPlus）
          subjectMinCost?: number // イベントの主体のコスト
          subjectUnderCardsMin?: number // イベントの主体が離れる直前に下にあったカードの枚数（eventInfo.underCardsAtLeave で判定。013-1）
          subjectOriginalNexus?: true // 本来はネクサスのカード（スピリットとして扱われているネクサス）
          subjectDifferentNameFromSelf?: true // 主体が発生源と異なるカード名のときのみ
          subjectTeamFilter?: string // CardData.team
          destroyedByOwnEffect?: { sourceType?: CardType | "accel"; sourceTypes?: (CardType | "accel")[]; sourceFamily?: string | string[]; sourceKeyword?: Keyword } // opponentSpiritDestroyed／opponentSpiritVanished 限定。バトルは含まない。sourceType／sourceTypes 省略＝種別を問わない「自分の効果で」（破壊は eventInfo.byOwnEffect の印、消滅は causeType の有無で判定する。BS29-X08）。"accel"＝【アクセル】の効果限定（usedVia === "accel"。BS37-016）。sourceFamily＝発生源の今の系統（配列＝OR。破壊では付与・合体込み）。sourceKeyword＝発生源のスピリットがその場で持つキーワード（【強化】など。Lv・合体条件は spiritHasKeyword が見る）
          destroyedByOwn?: true // opponentSpiritDestroyed 限定。自分のスピリット/アルティメットとのバトル、または自分の効果による破壊だけ（相手自身の効果・コスト・消滅は除く）
          killerFilter?: ResolvedTargetFilter // opponentSpiritDestroyed 限定。破壊した自分の個体（バトル＝battleOpponent、効果＝sourceInstanceId）を matchesTarget で絞る（消滅は除く。F3）
          killerIsSelf?: true // opponentSpiritDestroyed／ownSpiritDestroyed 限定。破壊した自分の個体が発生源個体そのもの（合体中はホスト・合体中ブレイヴのいずれか）のときだけ（消滅・バトルによる破壊は除く。BS34-CP07-3・BSC24-010-2。ownSpiritDestroyed では eventInfo.sourceInstanceId と突合する）
          bySelfCombinedBraveWhileCombinedEffect?: true // opponentSpiritDestroyed／opponentSpiritVanished 限定。発生源（合体中のブレイヴならホスト）に合体しているブレイヴの【合体時】効果（異魔神の【右合体時】/【左合体時】含む）で相手スピリットを消滅/破壊したときだけ（バトル破壊・ホスト自身の効果・他のカードの効果は除く。SD34-008 Q16808）
          destroyedMaxBp?: number // opponentSpiritDestroyed 限定。破壊直前の実効BP
          byBattleOnly?: true // ownSpiritDestroyed 限定
          attackerOnly?: true // ownSpiritDestroyed 限定
          byAttackOnly?: true // ownLifeDamaged／ownSpiritReducedLife／opponentLifeLost 限定。「アタックによって」ライフが減ったときだけ。
          // 効果・コストによるライフ減少では発火しない。ownLifeDamaged はアタッカーが targetInstanceId に渡ることで、
          // ownSpiritReducedLife はアタック側の発火点（battleResolve）が eventInfo.byAttack の印を載せることで、
          // opponentLifeLost は eventInfo.lifeLossCause.kind === "attack" で区別する（BS39-019。#1895）
          // event:"opponentSpiritBpReachedZero"。BP0 になった個体が、そのターンにまだ BP0 になっていなかったときだけ（個体ごと。oncePerTurn は発生源ごとなので別）
          firstZeroOfSpiritThisTurn?: true
          duringSelfAttack?: true // 発生源自身（合体中のブレイヴならホスト）が今のバトルのアタッカーのときだけ（opponentSpiritDestroyed・opponentSpiritBpReachedZero・opponentDeckMilled で使う）
          selfOnly?: true // ownSpiritDestroyed | ownSpiritExhausted | ownSpiritReducedLife | anySpiritAttacked | soulCorePlaced | ownKeywordActivated（イベントの主体が発生源自身のときだけ。SD36-X02）
          soutenBraveIsSelf?: true // ownSoutenCombined 限定。このブレイヴ自身が【装填】で合体したときだけ発揮する（selfOnly はホストを比べるためブレイヴ個体同士で比べる。BSC30-018-e3）
          exhaustedBy?: "kyoshu" // ownNexusExhausted 限定。【強襲】のコストとしての疲労だけ（pay が exhaust に viaKyoshu を付けて運ぶ）
          causedByOpponent?: true // 疲労イベント・soulCorePlaced 限定。ネクサスの効果も含む（byOpponentEffectOnly は含まない）
          byOpponentOnly?: true // ownSpiritDestroyed | ownSpiritReturnedToHand 限定。後者は相手の効果で戻るときだけ（持ち主が自分の効果で戻すときは発火しない）
          opponentEffectSourceTypes?: CardType[] // 「相手のスピリット/マジックの効果で」はネクサスを含まない
          removedByEffectSourceTypes?: CardType[] // ownSpiritDestroyed 限定。「スピリット/アルティメットの効果で消滅/破壊されたとき」＝両陣営の効果で、バトルのBP比較は含まない。消滅（コア0の維持コア割れ）も含む（BS25-002 Q4733）
          leaveCause?: LeaveCause["kind"] // ownSpiritDestroyed 限定（selfOnly と併用）。消滅も含む。battler＝相手のスピリット/アルティメットに（バトル・効果とも）消滅/破壊されたとき。対象はその個体になる。magic＝相手のマジックの効果で消滅/破壊されたとき
          byOpponentEffectOnly?: true // ownNexusDestroyed | ownSpiritDestroyed | ownSpiritExhausted | ownBraveOnlyDestroyed 限定。
          // ownSpiritDestroyed はバトルのBP比較で敗れた場合も含む。ownSpiritExhausted はネクサスの効果を含まない。
          // destroyNexus に渡された DestroyContext で判定し、発生源不明のときは発火しない側に倒す（文脈不明時に限定を緩める方が誤りが大きいため）
          alsoOnVanishByOpponent?: true // ownNexusDestroyed／ownSpiritDestroyed 限定。相手の効果による消滅でも発火し、同時の破壊／消滅を mergeKey＋subjectIds で1項目に束ねる（BS32-046-1・BS34-068-1）
          alsoOnReturnByOpponent?: true // ownSpiritDestroyed 限定。相手の効果で手札・デッキに戻るときも発火し、同時に複数体離れても1回だけ発揮する（BS41-074-1・BS41-RV003-3。freeSummonFromHand の同名欄と同じ意味）
          causedByOwnEffect?: true | "spirit" // 疲労イベント・soulCorePlaced 限定。"spirit"＝スピリットの効果のみ
          soulCorePlacedTo?: "instance" | "reserve" | "trash" // soulCorePlaced 限定。[ソウルコア]の置き先（instance＝スピリット・ネクサスの上。種別は subjectFilter.kinds で絞る）
          soulCorePlacedBy?: "awaken" | "effect" | "manual" // soulCorePlaced 限定。原因（【覚醒】／効果／操作（手動のコア移動・交換））。支払いでは出来事を出さない。効果の持ち主・種別は causedByOwnEffect・causedByOpponent で絞る
          eventSourceAsTarget?: true // coresGainedFromVoid・opponentDeckMilled 限定。アクションの対象を「その効果を発揮した発生源の個体」（eventInfo.sourceInstanceId）にする。場にいなければ対象なしで不発（BS18-001・BS31-X06-2）
          alsoOracle?: true // coresGainedFromVoid：《神託》でも発火
          nexusKind?: "grandwalker" // ownNexusDeployed：創界神のみ
          byOpponentSpiritEffectOnly?: true // ownSpiritDestroyed 限定。DestroyContext.sourceType=="spirit" かつ sourcePid が持ち主と異なるとき
          refreshSourceTypeFilter?: CardType[] // anySpiritRefreshed 限定。回復させた効果の発生源種別（配列＝OR）
          keywordActivatedFilter?: Keyword | Keyword[] // ownKeywordActivated／ownKeywordResolved／beforeKeywordPay 限定。「【増幅】を発揮した時」＝zofuku 限定。ownKeywordResolved では解決したキーワード（friend／zoushoku／hogeki／shinka／choshinka）と突合する（#1567。配列はOR。keyword 欄はラベル＝「そのキーワードを持つ」判定に使うため、絞り込みには使わない）
          summonedOnly?: true // ownKeywordResolved 限定。その解決でスピリットが召喚されたときだけ（BS36-X05「【増食】でスピリットを召喚したとき」。#1567）
          lifeNotReduced?: true // ownKeywordResolved 限定。その解決で相手のライフが減らなかったときだけ（BS37-X01「自分の【砲撃】で相手のライフが減らなかったとき」）
          rensaColor?: Color // ownKeywordActivated + keywordActivatedFilter:"rensa" 限定。【連鎖】の[色]の節が発揮したときだけ
          myUnitPartnerFilter?: CardPick // ownKeywordActivated + keywordActivatedFilter:"myUnit" 限定。並べたスピリットのどれかがこの絞りに合うときだけ（「【マイユニット】で「ラビィ・ダーリン」を並べたとき」BSC18-001-3）
          myUnitPartnerIsSelf?: true // 同上。発生源自身が並べられたときだけ（「このスピリットを【マイユニット】で並べたとき」BSC18-014-2）。self はアタックしている並べた側のスピリットになる
          rensaDrew?: true // 同上。その節の解決中にドローしたときだけ（「【連鎖】でドローしたとき」）
          summonedSpiritAsTarget?: true // ownSpiritSummoned 限定。selfMode:"source" と併用し、actionTargetId を召喚されたスピリット自身にする
          attackerAsTarget?: true // summonedSpiritAsTarget の同型で、selfOverride を渡すイベント全般で使える。selfMode:"source" と併用
          // 指定時、resolveAction へ渡す対象は通常のイベント対象ではなく、その効果を発揮したスピリット自身（DestroyContext.sourceInstanceId）になる
          condition?:
              | { ownColorTotalAtLeast: { color: Color; count: number } } // スピリット+ネクサス合計
              | { ownHandAtLeast: number } // 自分の手札枚数
              | { ownFieldHasColorNexus: Color } // 自分のフィールド
              | { grandwalkers: GrandwalkerPick } // 条件に合う創界神ネクサスがある（matchingGrandwalkers）
              | { ownFamilyCountAtLeast: { family: FamilyFilter; count: number } } // family 配列＝OR
              | "selfInBattle" // 発生源自身が現在のバトルのアタッカーまたはブロッカーのとき（合体中のブレイヴはホストで見る）
              | "selfIsAttacking" // 発生源自身が現在のバトルのアタッカーのとき
              | { firstAttackOfTurn: true } // anySpiritAttacked 限定
              | { attacksThisTurnAtLeast: number } // anySpiritAttacked 限定。N回目以降のアタック
              | { lastFunsaiHasSpirit: true } // ownFunsaiMilled 限定
              | { lastFunsaiHasCostAtLeast4: true } // ownFunsaiMilled 限定
              | { lastFunsaiHasBurst: true } // ownFunsaiMilled 限定。バースト効果を持つカードを破棄した
              | { lastMilledHasEx: true } // ownChimeiMilled 限定（state.lastDeckMill を見る。#1532 C-6 で triggered 側から移した）
              | { lastMilledHasMagic: true } // ownDeckMilled 限定（state.lastDeckMill を見る）。破棄されたカードにマジックが含まれる
              | { lastMilledHasSpirit: true } // ownDeckMilled 限定（state.lastDeckMill を見る）。破棄されたカードにスピリットカードが含まれる（BS35-080-2）
              | { lastMilledHasUltimate: true } // ownDeckMilled 限定（state.lastDeckMill を見る）。破棄されたカードにアルティメットカードが含まれる（何枚でも1回。Q19133）
              | { opponentHandAtLeastOwnHand: true } // 相手の手札枚数
              | { opponentMagicUsedAtLeast: number } // opponentMagicUsed 限定。このターンの使用回数
              | { burstCostAtMost: number } // ownBurstActivated 限定
              | { burstSummonedSpirit: true } // ownBurstActivated 限定。そのバースト効果の解決で自分のスピリットが召喚された
              | { burstEvent: BurstEvent } // ownBurstActivated 限定。発動したバーストのバースト条件（kind:"burst" の event）
              | { burstColor: Color } // ownBurstActivated／opponentBurstActivated 限定。発動したバーストのカードがその色を含む（多色を含む。BS33-002-2・025-2。eventInfo.burstColors で判定）
              | { burstActivatedVia: "kido"; sourceType?: CardType } // ownBurstActivated 限定。指定の経路（起導）かつ発揮個体の種別で発動したバースト（BS34-065-1）
              | { ownBurstSet: boolean } // false 指定時はしていない間だけ
              | { lifeReducedAtLeast: number } // Q22606：1度の減少数で見る
              | { selfHasSoulCore: true } // 発生源自身に[ソウルコア]が置かれている間だけ（BS31-CP01-1。集める時点で判定し、列の解決中に移っても集めた分は発揮する＝triggered 側と同じ）
              | { soulCoreIn: SoulCoreZoneCond } // [ソウルコア]の居場所（部品 E）
              | { ownCoresTotalAtLeast: number } // 自分のフィールド/リザーブ/トラッシュのコア合計（ソウルコアも含む。集める時点で判定。BS32-XX01-2）
              | { selfLinedUp: true } // N9：発生源自身がマイユニットで並べられている間だけ（そのアタックの終わりまで。BSC23-032-2）
              | { braveBothSlots: TargetFilter } // 異魔神ブレイヴの左右の合体元が両方ともフィルタを満たすとき
          repeatPerCount?: boolean // ownFunsaiMilled | opponentHandAdded | opponentCorePlaced | opponentLifeCoreFromVoid | ownUTriggerHit（ヒットした札の数）用。実カウント数ぶんアクションを繰り返す
          repeatPerN?: number // F18：eventCount をこの数（正の整数）で割った商（切り捨て）回ぶんアクションを繰り返す。0回のときは発火しない（BS39-044「破棄されたカード3枚につき」）
          countMode?: "cores" | "funsaiSpirits" // ownSpiritCoresRemovedByOpponent 限定。repeatPerCount の回数を「取り除かれたコア数」にする
          // "funsaiSpirits"：event: "ownFunsaiMilled" 限定。回数を直前の【粉砕】で破棄したスピリット枚数にする
          minEventCount?: number // eventCountがこの値以上のときのみ
          maxEventCount?: number // eventCountがこの値以下のときのみ（minEventCount の兄弟。「6枚以下しか破棄されなかった」BS24-095）
          byOwnUTriggerHitOnly?: true // event:"opponentDeckMilled" 限定。自分のUトリガーのヒット効果の破棄のときだけ（eventInfo.byUTriggerHit で判定。【粉砕】などの通常の破棄では発火しない。BS24-095）
          magicCostEquals?: number // opponentMagicUsed 限定
          magicTiming?: "main" | "flash" // opponentMagicUsed 限定
          magicPick?: CardPick // ownMagicUsed 限定。eventInfo.magicCardId で判定
          cardPick?: CardPick // ownKeywordActivated（keyword:"accel" 等）限定。使ったカードの番号（eventInfo.keywordCardId）を印刷の色・系統等で絞る（BS42-012・023・086。Q6714）
          magicHasEndAttackStep?: true // opponentMagicUsed 限定。使ったマジックの効果に「アタックステップを終了する」（endAttackStep／endAttackStepAfterBattle）が含まれるときだけ発揮（BS25-011。Q4747）
          hitCardPick?: CardPick // ownUTriggerHit 限定。ヒットした札のうち1枚でも合えば発揮（ダブルヒットでも1回。eventInfo.uTriggerHitCardIds で判定）
          placedPick?: CardPick // opponentUTriggerPlaced 限定。置かれた札のうち合うものが1枚でもあれば発揮し、onlyEventCard の候補は合う札だけになる
          stackedPick?: CardPick // ownKourinStacking／ownKourinStacked 限定。《煌臨》で重ねる／重ねたカードの絞り込み（色・系統・コスト。eventInfo.kourinCardId で判定。BS40-018-2・030-2・061-2。#1914）
          paidCostOnly?: true // ownMagicUsed／anyBraveSummoned／ownSpiritSummoned 限定（召喚は state.summoningPaid）。「コストを支払わずに使用/召喚」経由だけが除外される（2026-09-07確認）
          byEffectOnly?: true // anyBraveSummoned 限定。効果によって召喚されたときだけ発火（手札からの通常召喚は除く。eventInfo.byEffect で判定。F7・BS39-RV002）
          magicFreeUseMaxPerTurn?: number // ownMagicUsed 限定。発生源が実際に無償使用を行った回数（CardInstance.magicFreeUseCount）がこの値未満のときのみ
          // 確認で「使わない」を選んだ・候補が無く不発だったときは消費しない（2026-09-07確認）
          familyFilter?: FamilyFilter // ownTensho 限定（主体が場に居ないので eventInfo.families で判定）。ほかのイベントは subjectFilter.family
          fromHandOnly?: true
          summonedFrom?: SummonedFrom // ownSpiritSummoned / anySpiritSummoned 限定。eventInfo.summonedFrom と一致するときだけ
          subjectNotInBattle?: true // 主体が今のバトルのアタッカーでもブロッカーでもないときのみ
          subjectBlockingSelf?: true // 主体が、発生源自身がアタッカーの今のバトルのブロッカーであるときのみ（SD29-X01-3。合体中のブレイヴが発生源ならホストで見る。連刃の2体目も含む。condition は単一の union で selfIsAttacking と selfHasSoulCore を併記できないため1軸に両方を含める）
          keishoSummonOnly?: true // ownSpiritSummoned 限定。《継召》（トラッシュのEXシンボル持ちを除外してコスト軽減）による召喚のみ
          summonedBy?: string // ownSpiritSummoned／anySpiritSummoned 限定。召喚の由来（eventInfo.summonedBy）と一致するときだけ（【招雷】は "shorai"＝BS25-X02、【フレンド】は "friend"、【増食】は "zoushoku"。#1567 で shoraiSummonOnly を一般化）
          byOpponentVanishOnly?: true // ownSpiritDestroyed 限定。消滅（維持コア割れ。破壊ではない）で、その原因が相手の効果のとき
          byKagemushaEffect?: true // ownSpiritDestroyed 限定。【影武者】によって対象になった効果そのもので消滅/破壊されたとき（2026-12-14 ユーザー確認）
          sokuSummonOnly?: true // ownSpiritSummoned 限定。⚠️ keywordFilter:"soku"（召喚されたカードが【神速】を持つ）とは別物
          fushiSummonOnly?: true // ownSpiritSummoned 限定。【不死】召喚も通常と同じくこのイベントを起こすので限定したいときだけ指定
          firstSummonOfTurn?: true // ownSpiritSummoned 限定。そのターンに最初に召喚されたもの（スピリット・アルティメット・ブレイヴを通算。ネクサス配置は数えない）のときだけ（BS31-091-1。Q22674・Q22675。eventInfo.firstSummonOfTurn で判定）
          costFilter?: { max?: number; min?: number } // ownSpiritSummoned 限定。カード静的な本来のコストで判定する（付与コスト込みの subjectFilter.cost とは別。軽減後の支払いコストでもない）
          eventTargetIsSelf?: true // ownSpiritExhausted | anySpiritExhausted 限定
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurn で貸したもの）からのみ有効
          nameIncludes?: string[] // ownTensho 限定。eventInfo.names（【転召】の犠牲になったスピリットのカード名）で判定。ほかのイベントは subjectFilter.nameContains
          targetSameLevelAsSelf?: true // targetInstanceIdのLvがイベント対象（selfOverride）のLvと同じときのみ。TargetFilter に主体と同じLvを表す軸が無いので partnerFilter へは寄せていない
          ownOnly?: true // anySpiritAttacked 限定
          directedByEffectId?: string // ownSpiritBattleEnded 限定：この効果IDによる指定アタックのバトル終了時のみ発火（BS42-RV002-2）
          optional?: true // 「〜できる」＝任意
          uniqueByName?: true // 「この効果は重複しない」（BS21_PLAN §2 の3）。battleWon の同名軸と同じ意味
      }
    | {
          id: string
          kind: "kourinFromHandOnEvent" // 手札にあるこのカード自身の効果：特定の出来事で条件を満たす対象に《煌臨》で重ねられる（BS42-X03-2。Q6803・Q6812）
          levels: null
          event: "ownBraveSummoned"
          braveFamily: FamilyFilter
          mode: KourinMode
      }
    | {
          id: string
          kind: "kourinFromHandOnEvent" // 自分の【アクセル】の効果発揮後、条件を満たす自分のスピリットに《煌臨》で重ねられる（BS43-019-2。Q6902。【チェンジ】は【アクセル】ではないので出ない）
          levels: null
          event: "ownAccelResolved"
          mode: KourinMode
      }
    | {
          id: string
          kind: "kourinFromHandOnEvent" // 絞り込みに合う自分のスピリットがアタックしたとき、そのスピリットだけに《煌臨》で重ねられる（BS43-033-2）
          levels: null
          event: "ownSpiritAttacked"
          attackerFilter: ResolvedTargetFilter
          mode: KourinMode
      }
    | {
          id: string
          kind: "kourinFromHandOnEvent" // 絞り込みに合う自分のスピリットが相手のライフを減らしたとき（アタック・効果の両方）、そのスピリットだけに《煌臨》で重ねられる。煌臨条件と[ソウルコア]は要る（Q13036）
          levels: null
          event: "ownSpiritReducedLife"
          subjectFilter: ResolvedTargetFilter
          mode: KourinMode
      }
    | {
          id: string
          kind: "kourinFromHandOnEvent" // 相手がマジックカードを使用したとき、効果発揮前に自分のスピリットに《煌臨》で重ね、そうしたらそのマジックを無効にする（BS43-RVX06-2。無効の手順は magicNegate と同じ割り込み口）
          levels: null
          event: "opponentMagicUsed"
          mode: KourinMode
      }
    | {
          id: string
          kind: "kourinFromHandOnEvent" // 『相手のエンドステップ』に、自分のスピリットに《煌臨》で重ねられる（BSC30-X03-2。Q12157・Q12160。ステップ開始時点で手札にあるものだけ列に並ぶ）
          levels: null
          event: "opponentEndStep"
          mode: KourinMode
      }
    | {
          id: string
          kind: "freeMagicFromHandOnEvent" // 手札にあるこのマジックカード自身の効果：相手の効果でスピリットが召喚されたとき、コストを支払わずに使用できる（BS43-090-1。召喚された側の『召喚時』と同じ列。Q25554）
          levels: null
          event: "opponentEffectSpiritSummoned"
      }
    | {
          id: string
          kind: "milledMagicToTegamoto" // デッキが相手の効果で破棄されるとき、中のマジックをトラッシュでなく手元(tegamoto)へ置き手札同様に使用できるようにする
          levels: number[] | null
      }
    | {
          id: string
          kind: "onMilledFromDeck" // このカード自身がデッキから破棄されたときに発揮（手札・フィールドからの破棄は対象外）。
          // millDeck が破棄したカードを1枚ずつ見て発火。トラッシュへ入れた直後に取り除いて解決するため、破棄されたカードはトラッシュに残らない
          levels: null // デッキのカードにレベルは無いので常にnull
          by: "opponentEffect" | "opponentSpiritEffect" | "opponentUTriggerOnly" | "anyEffect" | "ownEffect" // opponentSpiritEffect＝相手のスピリットの効果で。opponentUTriggerOnly＝相手の【Uトリガー】で置かれたときだけ（通常のデッキ破棄経路では発揮しない。BS29-008-1・024-1）。anyEffect＝お互いのデッキ破棄効果で（自分の効果も含む）。ownEffect＝自分の効果で（freeSummonFromHandOnDiscarded.by と同じ軸・値）
          sourceName?: string // 破棄を引き起こした発生源のカード名一致（BS39-031：自分の［未の十二神皇グロリアス・シープ］の効果で）
          then: "castThisMagicFree" | "deployThisNexusFree" | "summonThisSpiritFree" | "destroyMillSource" | "voidOpponentLife" | "returnThisToHand"
          // destroyMillSource＝破棄を引き起こした相手のスピリットを破壊（発生源はトラッシュに残る）。最初の1枚で打ち切る（2026-09-21）
          // voidOpponentLife＝lifeCrush count:1 dest:"void" に委譲し、相手のライフのコア1個をボイドに置く
          // returnThisToHand＝強制で手札に戻る（BS25-080。Uトリガーで置かれた経路でも同じく手札へ）
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
          optional?: true // summonThisSpiritFree 専用。非対話は自動召喚
          alsoByOpponentUTrigger?: true // 相手の【Uトリガー】でデッキからトラッシュに置かれたときも発揮（ULTIMATE_PLAN C2：Uトリガーはデッキ破棄ではないので、この欄が無い札は発揮しない）
          thenProtectDeckThisTurn?: true // 破棄された時点で（召喚の成否・確認より先に）このターンの間デッキは相手の効果では破棄されなくなり、その回の残りの破棄も止まる
          thenBlockAllDeckMillThisTurn?: true // then:"destroyMillSource" 専用。破壊解決後、このターンの間自分の効果も含めデッキは破棄されなくなる
      }
    | {
          id: string
          kind: "onMilledFromDeck" // thenAction 枝（BS29-008-1：draw count:2。BS35-044-1：thenAction 後に任意で自身を無償召喚）。then と併用させないため判別共用体で分離
          levels: null
          by: "opponentEffect" | "opponentSpiritEffect" | "opponentUTriggerOnly" | "anyEffect" | "ownEffect"
          sourceName?: string
          then?: never
          thenAction: EffectAction
          thenSummonThisSpiritFree?: true // thenAction 解決後に自身を任意で無償召喚する（BS35-044-1。Q5813：thenAction を行わなくても召喚できる）
          thenReturnThisToHand?: never // 自身の行き先は召喚と手札で両立しないため判別共用体で分離
          alsoByOpponentUTrigger?: true
          thenProtectDeckThisTurn?: true
      }
    | {
          id: string
          kind: "onMilledFromDeck" // thenAction＋thenReturnThisToHand 枝（BS42-093-1：相手スピリット1体を手札に戻し、このカードを手札に加えることができる）。全体が任意で確認は1回だけ
          levels: null
          by: "opponentEffect" | "opponentSpiritEffect" | "opponentUTriggerOnly" | "anyEffect" | "ownEffect"
          sourceName?: string
          then?: never
          thenAction: EffectAction
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand: true // thenAction 解決後にこのカードをトラッシュから手札に加える（相手スピリットがいなくても加える）
          alsoByOpponentUTrigger?: true
          thenProtectDeckThisTurn?: true
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 破棄される前にトラッシュへ置かず手札へ加え、このターンの残りのデッキ破棄も止める（FC2-9・CB02-069-1 グレイソード。Q26256・Q26257）
          levels: null
          by: "opponentEffect"
          sourceName?: string
          interceptBeforeTrash: true
          preventFurtherMillThisTurn: true
          toHand: true
          then?: never
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
          alsoByOpponentUTrigger?: true
          thenProtectDeckThisTurn?: true
      }
    | {
          id: string
          kind: "onMilledFromDeck" // 発生源絞り込み版（《神託》含む。BS44-086/088/092）
          levels: null
          by: "source"
          source: DeckEffectSourceFilter
          alsoOracle: boolean
          optional: true
          then: "returnThisToHand"
          thenIfAddedFromTrash?: EffectAction
          thenAction?: never
          thenSummonThisSpiritFree?: never
          thenReturnThisToHand?: never
      }
    | {
          id: string
          kind: "magicBeforeOpponentMill" // 手札にあるこのマジックは、相手の「デッキ破棄効果」が発揮するとき、その効果発揮前にコストを支払ってフラッシュ効果を使用できる（BS41-092 アフターイメージ）
          levels: null
      }
    | {
          id: string
          kind: "spiritBeforeOpponentMill" // 手札にあるこのスピリットカードは、相手の「デッキ破棄効果」が発揮するとき（相手自身のデッキを破棄する効果も含む。Q7071）、その解決前に破棄するかコストを支払わずに召喚することで、このターンの間お互いのデッキは破棄されない（BS43-RV003 等6枚。入口は magicBeforeOpponentMill と同じ millInterrupt）
          levels: null
      }
    | {
          id: string
          kind: "summonEffectTakeover" // 手札のこのカードは、相手の『召喚時』効果の発揮が決まったとき、発揮前にコストを支払って召喚することで、その効果を無効にし、このスピリットの召喚時効果として発揮する（logic/summonEffectTakeover.ts）
          levels: null
          from: "hand"
          sourceTypes: ("spirit" | "brave")[] // 引き取れる効果を発揮する相手のカードの種別
      }
    | {
          id: string
          kind: "kourinOriginEffect" // 煌臨元カード自身の効果（N2。BS40-RV004・BS41-RV003）：discardedByHost＝このカードに【煌臨中】のスピリット自身の効果で破棄されたとき、discardedByOwnEffect＝自分の効果で破棄されたとき（コストとしての破棄も含む。元の効果の後に派生として解決）
          levels: null
          when: "discardedByHost" | "discardedByOwnEffect"
          hostColors: Color[] | "any" // ホストの色の絞り込み（"any"＝色不問）
          action: EffectAction
      }
    | {
          id: string
          kind: "kourinOriginEffect" // 煌臨元カード自身の効果（N2。BS40-XX01）：このカードに【煌臨中】のスピリットの効果で破棄されるとき、複数枚分として扱う（コストとしての破棄は対象外）
          levels: null
          when: "discardingByHost"
          hostColors: Color[] | "any" // ホストの色の絞り込み（BS40-XX01 は ["blue"]）
          countAs: number // 何枚分として扱うか（BS40-XX01 は 2）
          optional: boolean // 「できる」＝true（持ち主が選ぶ）
      }
    | ({
          id: string
          kind: "openedBy" // 【フレンド】/【増食】・特定カード名の効果でオープンされたこのカード自身の節（TWELVE_GODS.md §4.2 A。#1563・BS38-002/006）。
          // 判定は revealOpen が keyword つきのエントリ／特定カード名から呼ばれたときと、
          // キーワードの召喚の選択（moveCards summonedBy が keyword と一致するとき）・手札回収時（timing:"onHandReturn"）だけ。
          // keyword 欄は「このキーワードを持つ」のラベルではない（hasKeyword 等のラベル判定から除外する）
          levels: null // オープン中のカードにレベルは無い
      } & (
          | ({
                keyword: Keyword // どのキーワードでオープンされたときの節か
                ownKeywordOnly?: true // 「自分の【フレンド】」＝キーワードの持ち主がこのカードの持ち主と同じときだけ
                sameTeam?: true // 「同じチームの【フレンド】」＝発揮したスピリットとこのカードがチームを1つ以上共有するときだけ
            } & (
                | {
                      timing: "immediate" // オープンした直後、キーワードの選択より先に解決（「ただちに」。Sバーストは activateBurstIgnoringCondition from:"revealed" で書く）
                      action: EffectAction
                  }
                | {
                      timing: "option" // キーワードの選択と同じ場面の選択肢（手札に加える／無償召喚／無償配置。条件を満たさなくても選べる）
                      dest: "hand" | "summon" | "placeNexus"
                      exhausted?: true // dest:"summon" 限定。疲労状態で召喚する（記載が無ければ回復状態）
                  }
                | {
                      timing: "costAs" // キーワードの条件の判定でだけ、このカードのコストを cost として扱う
                      cost: number
                      alsoOriginalCost?: never
                  }
                | {
                      timing: "costAs" // 「コストNとしても扱う」：印刷コストと cost の両方で条件に一致する（P16-25。Q18002）
                      cost: number
                      alsoOriginalCost: true
                  }
            ))
          | {
                sourceName: string // 特定カード名の効果でオープンされたときの節（BS38-002・006。Q6095・Q6105）
                ownSourceOnly?: true // 「自分の[〜]の効果で」＝発生源の持ち主がこのカードの持ち主と同じときだけ
                timing: "onHandReturn" // オープン時に召喚を宣言し、【砲撃】等で手札に加えるタイミングで無償召喚する
                dest: "summon"
                exhausted?: true // 疲労状態で召喚する（記載が無ければ回復状態）
            }
          | {
                keywordLabelContains: string // 効果名に指定文字列を含むキーワード効果でオープンされたときの節（F23。BS40-005「効果名に「砲撃」を含む効果」。Q6362・Q6363）
                timing: "withLifeCrush" // その効果のライフ減少と同時に解決する（ライフ減少が無い経路では公開ゾーンの移動直前に解決）
                action: EffectAction
            }
          | {
                by: "anyDeckOpen" // お互いのどの効果でデッキからオープンされたときでも（F-SD2。SD40-004-1・SD40-X03-1。Q16887・Q16906。dest:"placeNexus"＝ネクサスをコストを支払わずに配置できる。BS43-083-1）
                timing: "immediate"
                dest: "hand" | "placeNexus"
                optional: true
            }
          | {
                by: "sourceDeckOpen" // 発生源絞り込みオープン（BS44-077/086/088/092）
                source: DeckEffectSourceFilter
                timing: "immediate"
                dest: "hand" | "placeNexus"
                optional: true
            }
      ))
    | {
          id: string
          kind: "reviveOnDestroy" // 破壊される代わりに場に留まる
          levels: number[] | null
          scope: "self" | "ownAll" | "opponentAll" | "ownNexus" | "chosenInstance" // opponentAll＝発生源の持ち主の相手のスピリットが破壊されるとき（PB12-03。コスト・optional は持たせない）。 self＝このスピリット自身／ownAll＝発生源の持ち主のスピリットすべて／ownNexus＝発生源の持ち主のネクサスが破壊されるとき、そのネクサスを場に残す（発生源はネクサス。発生源自身が破壊されたときは発揮できない＝破壊待機状態では疲労できずコストが払えない。STARTER_PLAN §2.2 の2）／chosenInstance＝targetChoiceLendThisTurn で選んだ1体だけ（発生源は仮想発生源）
          perDestroyed?: true // scope:"ownAll" 限定。同時破壊でも破壊された体数ぶん確認する（省略時は同時破壊グループにつき1回。Q22359）
          pickMany?: true // scope:"ownAll" 限定。同時に破壊された対象のうち**戻す体を持ち主が複数選ぶ**（トグル選択）。誘発は同時破壊グループにつき1回（Q22359）。cost（handDiscardOne）は選んだ体数ぶん払う（「破棄した1枚につき1体」。BS13-038・BS10-046。2026-11-10）。perDestroyed とは併用しない
          reviveGroupAll?: true // scope:"ownAll" 限定。同時に破壊された該当スピリットすべてを1回のコストで復活させる（Q5323。BS31-065-1）。pickMany・perDestroyed とは併用しない
          whileCombined?: WhileCombined // scope:"self" 専用
          whileKourin?: true
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurn でこのターンだけ貸した効果）からのみ有効
          optional?: true // 承認でコスト支払い＋復活確定、断ればその場で破壊（非対話は即時確定）。省略時は必ず戻る
          filter?: ResolvedTargetFilter // 復活させる（破壊される）スピリットの絞り込み。scope:"self" でも自身に掛かる
          keywordFilter?: Keyword | Keyword[] // scope:"ownAll" 用。filter.keyword に寄せなかった残り（【激突】。matchesTarget は付与込みで見ないため。BS08-056）
          minFamilies?: number // scope:"ownAll" 用。カード静的な family 配列の要素数。TargetFilter に対応する軸が無い
          requireOwnFieldHasName?: string // 持ち主のフィールドにこのカード名の個体が1体以上いるときのみ
          when: {
              byOpponentEffect?: boolean // 相手の効果による破壊のみ
              opponentEffectSourceTypes?: CardType[] // byOpponentEffect をさらに発生源の種類で絞る（「相手のスピリットの効果で」＝["spirit"]。fieldEvent の同名の軸と同じ）
              byOpponent?: boolean // 相手の効果による破壊 または バトルのBP比較による破壊（2026-09-07確認）
              // 自分の効果で自分のスピリットを破壊した場合は含まない。byOpponentEffect より広い
              byBattleVsArmorColor?: boolean // 【装甲】で指定した色の相手とのBP比較による破壊のみ
              byBattleVsHeavyArmorColor?: boolean // 【重装甲】で指定した色の相手とのBP比較による破壊のみ
              byBattle?: boolean
              byBattleKillerLevel?: number // 破壊した側（勝者）の currentLevel
              byBattleKillerMaxBp?: number // 破壊した側（勝者）の実効BP
              byBattleKillerMinBp?: number // byBattleKillerMaxBp の対
              byBattleKillerKinds?: ("spirit" | "ultimate")[] // 破壊した側（勝者）の種別。BPを比べた破壊だけが対象（効果による破壊は成立しない）
              killerFilter?: ResolvedTargetFilter // 破壊した個体そのものの絞り込み（F14。バトル＝バトルの相手（相打ち含む）、効果＝発生源の個体。相手の個体でなければ当たらず、マジック・ネクサスの効果による破壊は発生源の個体が無いので当たらない。合体しているかは破壊解決時点で見る。BS29-060）
              refreshedAtDestroy?: boolean // 破壊された時点で回復状態のときのみ（BS24-033）
          }
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // 発動できるステップ条件
          revived: { rested: boolean } | { keepState: true } | { toHand: true; braveStay?: "rested" | "refreshed" } | { handOrDeckTop: true; braveStay?: "rested" | "refreshed" } | { toBurst: true } | { toTegamoto: true } // keepState＝破壊時の疲労・回復の状態のまま場に残す（BSC05-011 Lv3「同じ状態で」。待機を解くのは stayOnFieldRevived）。handOrDeckTop＝toHand と同じく場に残らず（コアはリザーブへ）、行き先を持ち主が手札かデッキの上から選ぶ（非対話は手札。選択は handleAction の末尾で出す＝pendingReviveDestinations。braveStay も toHand と同じ）。toBurst の Q3469（解決中は発動不可）は未実装（簡略化）。toTegamoto＝トラッシュではなくオープンして手元に置く（BS42-087-1。Q22819・Q22820）
          then?: EffectAction // 復活が成立した後に解決するアクション（BS19-X05「フィールドに残り、1枚ドローする」）
          thenOnlyIfSourceOnField?: true // F31-8（BSC31-045-1・Q12200）：then の解決直前に発生源が場に残っているときだけ then を解決する（発生源自身が手札へ戻ったときはドローしない）
          // false＝回復／true＝疲労。toHand＝場に残らず手札へ（コアはリザーブへ）。braveStay 指定時は合体していたブレイヴを確認なしで指定状態のまま残す。省略時は detachBravesOnLeave へ
          cost?: {
              returnSelfToHand?: true // 発生源自身を手札に戻すことがコスト。発生源が破壊待機中（同時破壊）でも払える（Q2814）。同時に破壊された2体目以降は1回しか払えない（groupOnce）
              returnCombinedBraveToHand?: true // 発生源のブレイヴ（このホストと合体中）を手札に戻すことがコスト（BS30-063【合体時】）。発生源は合体中ブレイヴの走査から引数で渡る。合体が解けていれば支払い不可＝不発
              exhaustSelf?: true // 疲労済みなら支払えず不発
              sourceCoresToTrash?: number // 足りなければ支払い不可＝不発
              keepOneCoreRestToTrash?: boolean // 自身のコアを1個だけ残し、残りをトラッシュへ
              oneCoreToVoid?: boolean // コア1個の個体は支払い不可＝不発
              oneCoreToTrash?: boolean // コア1個の個体でも支払う（2026-08-14確認。破壊待機中はコアが乗ったままなので成立し、待機解除の後に維持コア割れで消滅する）
              reserveCoresToTrash?: number // 自分のリザーブのコアN個をトラッシュへ（F19・SD38-001）
              fieldOrReserveOneToTrash?: boolean // リザーブに無ければ自分のフィールドから（発生源自身を除く）
              handDiscardOne?: boolean // 手札1枚を破棄。対話では持ち主が選ぶ（2026-11-05 ユーザー確認）、非対話は末尾。払えなければ不発
              handDiscardMany?: number // 手札を指定枚数（2以上）破棄する（BS41-X02-3）。候補が足りなければ不発。対話では持ち主が1枚ずつ選び、選び終わってからまとめて破棄する
              alsoFromTegamoto?: true // handDiscardOne の破棄元に手元のマジックも加える（手札か手元かは持ち主が選ぶ）。pickMany とは併用しない
              handDiscardCardType?: CardType // 手札を末尾からその種別に絞って探す
              handDiscardColor?: Color // handDiscardOne で破棄する手札の色を絞る（BS39-037-2：黄のスピリットカード）
              // デッキを上から1枚破棄し、その1枚が条件に合うときだけ成立する。deck＝どちらのデッキか（opponent は P16-06）
              millOneMatching?: { deck: "own"; color: Color; cardType: CardType | CardType[]; thenHandIfNameIncludes?: string } | { deck: "opponent"; cardType: CardType | CardType[] } // cardType の配列＝どれかの種別（BS26-013「紫のスピリット/ブレイヴ」） // 成立可否と独立に、thenHandIfNameIncludes に名前が一致すれば手札へ
              exhaustOwnFamilyOne?: FamilyFilter // 疲労させる1体。exhaustOwnOne の系統だけを書く省略形（データの書き換えはせず両方を読む）
              exhaustOwnOne?: ResolvedTargetFilter // 疲労させる1体をこの絞り込みで選ぶ。対話モードでは持ち主が選ぶ（候補1体なら選ばせない。2026-11-05 ユーザー確認）。非対話は実効BP最小を自動選択
              exhaustOpponentOne?: ResolvedTargetFilter // 疲労させる1体を相手のフィールドからこの絞り込みで選ぶ（BS24-040）。耐性で疲労させられなければ支払い不可＝不発
              exhaustAnyOne?: ResolvedTargetFilter // 自分・相手どちらかのフィールドから（自身以外）回復状態のスピリット1体を疲労させることがコスト（CB02-025-2 Q12930）
              returnOpponentOne?: ResolvedTargetFilter // 手札に戻す1体を相手のフィールドからこの絞り込みで選ぶ（BS41-CP07）。耐性等で戻せなければ支払い不可＝不発
              destroyOwnNexusOne?: true | { nameContains: string } // 破壊する1つ。対話モードでは持ち主が選ぶ（候補1つなら選ばせない。2026-11-05 ユーザー確認）。非対話は先頭を自動選択。nameContains 指定時はその文字列をカード名に含むネクサスのみ（BS42-065-2）
              ownLifeOneToVoid?: boolean // リザーブへは戻らない。ライフ0なら不発。結果0になればそのまま勝敗が決まる
              ownLifeOneToReserve?: boolean // 自分のライフのコア1個を自分のリザーブへ。ライフ0なら不発
              millSelfCount?: number // 自分のデッキを上からこの枚数だけ無条件に破棄
              opponentMillCount?: number // 相手のデッキを上からこの枚数だけ破棄する（相手のデッキが足りなければ払えない。BS26-040）
              opponentUltimateCoreOneToReserve?: true // 相手のアルティメット1体（コアのあるもの）のコア1個を相手のリザーブに置く（持ち主が選ぶ。BS26-009）
              opponentHandDiscardRandomOne?: true // 相手の手札1枚を内容を見ないで選んで破棄する（BS30-035）。相手の手札が無い・破棄できない・手札が効果を受けないなら支払い不可＝不発
              exhaustOwnSameFamilyOne?: true // このスピリット自身の系統と一致する、自身以外の持ち主のフィールドの回復状態スピリット1体
              opponentLifeOneToTrash?: true // 相手のライフが0なら不発。結果0になれば持ち主の勝利が決まる
              discardOwnBurst?: true // 自分のバースト1つを破棄することがコスト
              discardOpponentBurst?: true // 相手のバースト1つを破棄することがコスト（破棄できないバーストなら払えない。BSC30-012）
              discardUnderOne?: true // このスピリットの下のカード1枚を破棄することがコスト（BS19-X02）。無ければ不発
              moveKourinOrigin?: MoveKourinOriginFromOriginAction // 煌臨元カードを動かすことがコスト（N1。BS40-CP04等 dest:trash／SD38-006 dest:hand。host:"eventTarget" は破壊される個体）
              trashCardsToHand?: { pick: CardPick; count: "all"; min: number } | { pick: CardPick; count: number } // 自分のトラッシュにある pick に合うカードを手札に戻すことがコスト（count:"all" はすべて戻す PX14-05、数値は枚数指定 BS41-018。候補が足りなければ不発）
              destroySelf?: true // 発生源自身を破壊することがコスト（BS25-047）。破壊されない状態・破壊待機中なら支払い不可＝不発
              exhaustOwnNexusOne?: true // コア最少の個体を選ぶ簡略化。候補が無い・相手のconstraintで疲労させられないなら不発
              voidOneToSelf?: true // F4（BSC15-007-2）：ボイドからコア1個をこのスピリット自身に置くことがコスト。ボイドからコアを増やせない制限（coreGainCap）で置けなければ支払い不可＝不発
              ownLifeOneToSelf?: true // F29（BS33-046-1）：自分のライフのコア1個をこのスピリット自身に置くことがコスト。ライフ0なら不発
              ownLifeAnyToLeaving?: true // FC2-5b（CB02-X06-2）：自分のライフから任意の個数を、今回フィールドを離れる対象スピリット群へ自由に配分し、1個以上置いた個体すべてを revived 状態で残す
              noOwnBurst?: true // F29：ライフを減らすコストによる減少で、自分のバーストを発動できない
              revealHandCard?: CardPick // 手札の条件に合うカード1枚を相手に見せる（Q5553：見せ続けず手札のまま）
              summonBraveFromHand?: { family: FamilyFilter } // 自分の手札にある指定系統のブレイヴカード1枚をコストを支払わずに召喚することがコスト（破壊待機中の対象への直接合体も可。対象が消滅するコア移動は不可。F6・BS39-RV002・Q6316・Q6317）
              kourinStack?: KourinMode & { pick?: CardPick } // このスピリットに《煌臨》でカードを重ねることがコスト（N5・BS40-052、BS42-025-2）。その回の重ね方を全部書く（KOURIN.md §4.5）。pick は重ねるカードへの絞り込み（省略時は制限なし）。残ったあと『煌臨時』も「《煌臨》したとき」も起きる
              drawOwn?: number // 自分のデッキからN枚ドローすることがコスト（BS41-073-2）。デッキがN枚未満またはドローできない効果を受けているときは払えない
          }
          oncePerTurn?: boolean // 発生源1つにつきターン1回
          onceScope?: "name" // oncePerTurn と併用。プレイヤー・カード名ごとにターン1回（BS43-X05-3 Q7062）
          condition?: { soulCoreIn: SoulCoreZoneCond } | { opponentFieldSymbolColorsAtMost: number } | { ownBurstSet: boolean } | { ownFieldOnlyColor: Color; spiritsOnly?: true } | { ownHandAtLeast: number } | { ownLifeAtMost: number } | { ownSpiritMatches: ResolvedTargetFilter } | { selfHasSoulCore: boolean } | { selfLinedUp: true } | { dateRange: DateRange } | { count: EffectCounter; atLeast?: number; atMost?: number } // selfLinedUp＝発生源自身がマイユニットで並べられている間（N9・BSC23-030-2）。AtMost＝相手シンボル色数（重複除く）がこの値以下／ownBurstSet＝セット中(true)/未(false)／ownLifeAtMost＝破壊された時点で自分のライフがこの値以下（BSC22-X01-3）／selfHasSoulCore＝発生源自身に[ソウルコア]が置かれている間(true)／置かれていない間(false)（F28・F26）／count＝if の count 条件と同型（BS41-025-2）
          alsoVoidCoreToReserve?: number // 復活の成立とセットで、ボイドからリザーブに置くコアの数
          alsoOnReturn?: true // when.byOpponent と同じ条件で手札・デッキに戻るときも、同じコストで revived の状態で場に残る（BS19-X02）。cost が無ければ無償で残る（PX13 共通）
          returnOnly?: true // alsoOnReturn と併用。戻るときだけ残り、破壊・消滅では残らない（PX13 共通。cost・optional は書かない）
          onVanishByOpponent?: true // F4（BSC15-007-2）：破壊ではなく、相手の効果による消滅（消滅待機）のときにだけ場に残る。破壊待機では発揮しない（when は使わない）
          alsoOnVanishByOpponent?: true // F17（BS39-037-2）：when に一致する破壊に加えて、相手の効果による消滅（消滅待機）のときも発動する（onVanishByOpponent・thenOnlyOnVanishByOpponent とは併用しない）
          thenOnlyOnVanishByOpponent?: true // BS41-RV009-3（Q6619）：相手の効果による消滅（消滅待機）のとき、場には残さず then だけを解決する（alsoOnVanishByOpponent・onVanishByOpponent とは併用しない。排他は validate-cards.ts が検査）
      }
    | {
          id: string
          kind: "trashReturnOnOwnHeavyExhaust" // トラッシュにあるこのカード自身の効果：『自分のターン』に自分の効果で相手のスピリットが重疲労した時、familyFilter の系統を持つ自分のスピリット/ネクサスがあれば手札に戻る
          // heavyExhaustSpirit が走査する
          levels: null
          familyFilter: string
      }
    | {
          id: string
          kind: "trashReturnOnOwnSpiritDestroyed" // トラッシュにあるこのカード自身の効果：familyFilter の系統を持つ自分のスピリットが破壊（includeVanish:true なら消滅も）された時、手札に戻せる（任意。removal.ts が持ち主のトラッシュを走査する）
          levels: null
          familyFilter: string
          byOpponentOnly: boolean // true＝「相手によって」（バトル・相手の効果のみ。BS44-089）／false＝原因を問わない（BS41-RV004）
          includeVanish: boolean // true＝「消滅/破壊されたとき」（F44-14・BS44-089）／false＝破壊のみ（BS41-RV004）
          oncePerTurn: boolean // true＝同名ターン1回（Q25560・BS44-089）／false＝複数枚あれば1枚ずつ戻せる（BS41-RV004）
      }
    | {
          id: string
          kind: "onHandDiscardedByOpponentEffect" // F44-12（BS44-032）：手札にあるこのカードが相手の効果で破棄されたとき、任意のアクションを実行する
          levels: null
          optional: boolean
          action: EffectAction
      }
    | {
          id: string
          kind: "stackFromHandOnOwnKourin" // F44-4（BS44-011）：自分のスピリット/アルティメットが《煌臨》したとき、手札にあるこのカードをその煌臨元カードとして追加できる
          levels: null
          subjectFilter: ResolvedTargetFilter
          optional: boolean
      }
    | {
          id: string
          kind: "trashReturnOnOwnKeywordSpiritDestroyed" // トラッシュにあるこのカード自身の効果：keyword を持つ自分のスピリットが相手によって破壊されたとき手札に戻る（強制。同名が複数あればすべて戻る。バトル破壊も含む）
          // trashReturnOnOwnSpiritDestroyed（系統指定・任意・同名ターン1回）の兄弟。発火は logic/trashReturnOnDestroyed.ts
          levels: null
          keyword: Keyword
      }
    | {
          id: string
          kind: "trashReturnOnBattleWon" // トラッシュにあるこのカード自身の効果：winnerColor の自分のスピリットがBPを比べ相手のスピリットだけを破壊したとき手札に戻る（強制。同名が複数あればすべて戻る。Q26204・Q26206）
          // 発火は logic/trashReturnOnBattleWon.ts。勝敗の誘発の入口（battleOutcomeTriggers.collectBattleOutcomeTriggers）が持ち主のトラッシュを走査する
          levels: null
          winnerColor: Color
      }
    | {
          id: string
          kind: "trashReturnOnNameSummoned" // トラッシュにあるこのカード自身の効果：自分のスピリット/アルティメットが召喚されたとき、条件（nameIncludes／family／cost／team／paidCostOnly）を満たせば手札に戻る（既定は強制。optional:true で任意確認。同名が複数あればそれぞれ戻る：Q4462・Q20933・Q20609）
          levels: null
          nameIncludes?: string
          family?: FamilyFilter // あれば召喚されたカードの系統で見る（OR は判定を参照）
          team?: string // あれば召喚されたカードのチームで見る（F31-3・BSC31-017-1）
          paidCostOnly?: true // 「コストを支払って召喚されたとき」（F31-3・BSC31-017-1）
          kinds?: ("spirit" | "ultimate")[] // 無ければ ["spirit"]（既存の挙動）
          cost?: ResolvedTargetFilter["cost"] // あれば召喚された個体のコストで見る（BSC21-011-1）
          optional?: true // 「手札に戻ることができる」（BS39-050 時魔神。Q20609）
          oncePerTurn?: never
          onceScope?: never
      }
    | {
          // oncePerTurn を書くときは onceScope:"name" を必須にする（省略で個体スコープと誤解するのを防ぐ。CB01 FC1-4d・CB01-060-1）
          id: string
          kind: "trashReturnOnNameSummoned"
          levels: null
          nameIncludes?: string
          family?: FamilyFilter
          team?: string
          paidCostOnly?: true
          kinds?: ("spirit" | "ultimate")[]
          cost?: ResolvedTargetFilter["cost"]
          optional?: true
          oncePerTurn: true
          onceScope: "name"
      }
    | ({
          id: string
          kind: "trashSummonOnNameSummoned" // トラッシュにあるこのカード自身の効果：持ち主のスピリットが召喚されたとき召喚できる（任意）
          // 【不死】と同じくトラッシュのカードが発生源なので effectSources では拾えず、fireSummonSequence が持ち主のトラッシュを走査する。維持コアはリザーブから払う
          levels: null
      } & (
          // 召喚されたスピリットの絞り込みは1軸だけ（軸の無い形・複数軸の形は書けない）
          | {
                name: string // 完全一致
                nameIncludes?: never
                family?: never
                colors?: never
                pay?: "cost" // 省略＝無償、"cost"＝通常コスト（BS34-010 前鬼）
            }
          | {
                name?: never
                nameIncludes: string
                family?: never
                colors?: never
                pay?: "cost"
            }
          | {
                name?: never
                nameIncludes?: never
                family: FamilyFilter // BS24-080「系統：「呪鬼」を持つ自分のスピリットが召喚されたとき」
                colors?: never
                pay?: "cost"
            }
          | {
                name?: never
                nameIncludes?: never
                family?: never
                colors: Color[] // 色のどれかを持つ自分のスピリットが召喚されたとき（BSC26-017）
                pay: "cost" // コストを支払って召喚（Q11980）
            }
      ))
    | {
          id: string
          kind: "trashReturnOnShoraiSummon" // トラッシュにあるこのカード自身の効果：【招雷】で自分のスピリットが召喚されたとき、自分のフィールド（ライフ・リザーブを除く）のコア1個をトラッシュに置くことで手札に戻る（任意。同名複数はそれぞれ確認しコアも1枚につき1個。Q25301）
          // 召喚の由来は CardInstance.summonedBy === "shorai" で判定する。fireSummonSequence の後半が持ち主のトラッシュを走査する
          levels: null
      }
    | {
          id: string
          kind: "trashReturnOnOwnBurstActivated" // トラッシュにあるこのカード自身の効果：自分のバースト発動後に手札に戻る（強制。同名が複数あればすべて戻る。Q11473。BSC15-003）
          // 発動開始時点でトラッシュにあった札だけが対象（自身をバーストとして使った発動では戻らない）。
          // 発動開始時点のトラッシュは burstFinish フレームの trashBefore で運び、fireOwnBurstActivated が走査する
          levels: null
      }
    | {
          id: string
          kind: "summonKourinOriginsOnLeave" // 場を離れるとき（待機中の誘発と「残る」が全部終わり、カードを動かす直前）に煌臨元カードを無償召喚する（BS40-X02。KOURIN.md §5）
          scope: "host"
          levels: number[]
          whileKourin: true
          by: "opponentEffect" | "any"
          optional: boolean
          then: "summonAll" | "deployNexusOne" // summonAll＝煌臨元すべてを無償召喚／deployNexusOne＝煌臨元のネクサスカード1枚を無償配置（BS43-041-3。Q6952）。省略で既定にしない
      }
    | {
          id: string
          kind: "summonKourinOriginsOnLeave" // 煌臨元カード自身の効果：このカードに【煌臨中】のカードが場を離れるとき、このカードを無償召喚する（BS40-040。KOURIN.md §5）
          scope: "origin"
          levels: null
          by: "opponentEffect" | "any"
          optional: boolean
      }
    | {
          id: string
          kind: "beforeOnKourinOpen" // 『このスピリットの煌臨時』効果を発揮するとき、その効果発揮前に自分のデッキを上から openCount 枚オープンし、その『煌臨時』効果が指定するカード（revealHandGroups.groups）を各1枚ずつ手札に加え、残りを破棄できる（FC1-6。CB01-055。Q23717・Q23718）
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          subjectFilter: ResolvedTargetFilter
          openCount: number
          optional: true
      }

// ── reviveOnDestroy の scope×軸 許可表（#1268 項目10）──────────────────
// 読み手（logic/revive.ts）は scope ごとに経路が分かれ、読む軸集合が違う。
// 対象外 scope に軸を書いても型（1つの optional 袋）は通ってしまい、
// 制限が無言で消えて発火する（fail-open）か、軸自体が無視される。
// JSON データは型検査の外なので、scripts/validate-cards.ts がこの表を import して落とす。
// 許可集合は読み手由来（各経路が実際に読む軸だけ）。
export type ReviveOnDestroyScope = "self" | "ownAll" | "opponentAll" | "ownNexus" | "chosenInstance"

// scope ごとに読まれる軸（id/kind/levels/scope/when/cost/revived を除く）
export const REVIVE_ON_DESTROY_SCOPE_AXES: Record<ReviveOnDestroyScope, readonly string[]> = {
    // 自身の経路：keywordFilter/minFamilies/perDestroyed/pickMany/reviveGroupAll/lentOnly は読まれない
    self: [
        "whileCombined", "whileKourin", "optional", "filter", "requireOwnFieldHasName", "phaseTurn", "then", "thenOnlyIfSourceOnField",
        "oncePerTurn", "onceScope", "condition", "alsoVoidCoreToReserve", "alsoOnReturn", "returnOnly", "onVanishByOpponent", "alsoOnVanishByOpponent", "thenOnlyOnVanishByOpponent",
    ],
    // 他の発生源の経路：requireOwnFieldHasName/returnOnly は読まれない
    // （alsoOnReturn は bounceStayChoice が scope:"ownAll" も見る）
    ownAll: [
        "perDestroyed", "pickMany", "reviveGroupAll", "whileCombined", "whileKourin", "lentOnly", "optional", "filter",
        "keywordFilter", "minFamilies", "phaseTurn", "then", "thenOnlyIfSourceOnField", "oncePerTurn", "condition",
        "alsoVoidCoreToReserve", "alsoOnReturn", "onVanishByOpponent", "alsoOnVanishByOpponent",
    ],
    // ownAll と同じ経路だが対象は選んだ1体だけ
    chosenInstance: [
        "perDestroyed", "pickMany", "reviveGroupAll", "whileCombined", "whileKourin", "lentOnly", "optional", "filter",
        "keywordFilter", "minFamilies", "phaseTurn", "then", "thenOnlyIfSourceOnField", "oncePerTurn", "condition",
        "alsoVoidCoreToReserve", "onVanishByOpponent", "alsoOnVanishByOpponent",
    ],
    // 相手側の発生源の経路。確認・コスト支払い・then・alsoVoidCoreToReserve は
    // 破壊された側の持ち主に対して解決されるため、書くと支払者・受益者が逆になる。
    // perDestroyed/pickMany/reviveGroupAll の選択も破壊された側に出るため書けない
    opponentAll: [
        "whileCombined", "whileKourin", "lentOnly", "filter", "keywordFilter", "minFamilies", "phaseTurn", "condition",
        "onVanishByOpponent", "alsoOnVanishByOpponent",
    ],
    // ネクサス版は固定実装（tryNexusReviveOnDestroy）：発生源の疲労（cost.exhaustSelf）で
    // 疲労状態で残るだけ。when/revived/then 等は読まれない（when は空、revived は {rested:true} のみ）
    ownNexus: ["filter", "optional"],
}

// when の軸（matchesWhen が読むもの。未知の軸は条件が無言で消える）
export const REVIVE_ON_DESTROY_WHEN_AXES = [
    "byOpponentEffect", "opponentEffectSourceTypes", "byOpponent", "byBattleVsArmorColor",
    "byBattleVsHeavyArmorColor", "byBattle", "byBattleKillerLevel", "byBattleKillerMaxBp",
    "byBattleKillerMinBp", "byBattleKillerKinds", "killerFilter", "refreshedAtDestroy",
] as const

// cost の本軸。applyCost は if 連鎖で先頭の1つだけ払うため、本軸は最大1つ
// （exhaustOwn* の3表記は同じ「自分の1体を疲労」スロットで、合わせて1つと数える。
// exhaustOwnOne と系統表記の併用は候補の絞り込みとして両方読まれる）
export const REVIVE_ON_DESTROY_COST_AXES = [
    "returnSelfToHand", "returnCombinedBraveToHand", "exhaustSelf", "sourceCoresToTrash",
    "keepOneCoreRestToTrash", "oneCoreToVoid", "oneCoreToTrash", "reserveCoresToTrash",
    "fieldOrReserveOneToTrash", "handDiscardOne", "handDiscardMany", "millOneMatching", "exhaustOwnFamilyOne",
    "exhaustOwnOne", "exhaustOpponentOne", "exhaustAnyOne", "returnOpponentOne", "destroyOwnNexusOne", "ownLifeOneToVoid",
    "ownLifeOneToReserve", "millSelfCount", "opponentMillCount", "opponentUltimateCoreOneToReserve",
    "opponentHandDiscardRandomOne", "exhaustOwnSameFamilyOne", "opponentLifeOneToTrash",
    "discardOwnBurst", "discardOpponentBurst", "discardUnderOne", "moveKourinOrigin", "trashCardsToHand", "destroySelf",
    "exhaustOwnNexusOne", "voidOneToSelf", "ownLifeOneToSelf", "ownLifeAnyToLeaving", "revealHandCard", "summonBraveFromHand",
    "kourinStack", "drawOwn",
] as const

// cost の修飾軸→併用必須の本軸（単独で書くと読まれない）
export const REVIVE_ON_DESTROY_COST_MODIFIERS: Readonly<Record<string, string>> = {
    alsoFromTegamoto: "handDiscardOne",
    handDiscardCardType: "handDiscardOne",
    handDiscardColor: "handDiscardOne",
    noOwnBurst: "ownLifeOneToSelf",
}

// revived の軸（braveStay は toHand/handOrDeckTop の修飾）
export const REVIVE_ON_DESTROY_REVIVED_AXES = [
    "rested", "keepState", "toHand", "handOrDeckTop", "toBurst", "toTegamoto", "braveStay",
] as const
