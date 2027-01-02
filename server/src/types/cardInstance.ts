// 場にある1枚の個体 CardInstance（コア・疲労・合体・期間つきの印など）
import type { EffectDef } from "./effectDef"
import type { CardPick } from "./effectAction"
import type { LeaveCause } from "./leaveCause"
import { PlayerId, Color, SymbolMark, SymbolNegateOrigin, CardType, LevelDef, DestroyContext, ImmuneSource, EffectAction } from "../type"

export type SummonedFrom = "hand" | "deck" | "trash" | "tegamoto" | "burst" | "field" | "kourinOrigin" // field＝フィールドに裏向きで置かれていた分身を表にして召喚（BS33-076。デッキからオープンして召喚した扱いにはしない）

// このターンに召喚したカード1枚の記録（#1812）。場を離れても残るので、
// 「ターンに1枚しか召喚できない」は場の個体でなくこの記録を数える
export interface SummonThisTurnRecord {
    cardId: string
    from: SummonedFrom | null // null＝召喚元が記録されていない個体（テストの直接構築など。本番の召喚経路は createSummoned が必ず書く）
}

// このターンに《煌臨》で重ねたカード1枚の記録（#1914）。重ねた時点で積み、
// 維持コア不足で消滅しても・その後場を離れても残る（「このターン、自分が《煌臨》していたとき」。
// BS40-069-1・077-2）。消え方は summonsThisTurn と同じ（ターンの始め）
export interface KourinThisTurnRecord {
    cardId: string // 重ねたカード
}

// まるごと置き換え（kind:"profileAsGrant"。BSC32-027 ライラ・エイプリル Lv2）の写し。
// 欄は全部必須。変えないもの（効果の記述・チーム・バースト状態・braveKind の制限・手札とトラッシュ）はここに入れない
export interface ProfileAs {
    kind: CardType
    colors: Color[]
    cost: number
    name: string
    families: string[]
    levels: LevelDef[]
    symbols: SymbolMark[]
}

// 盤面インスタンス（可変）。data.md 6.2 に対応
export interface CardInstance {
    instanceId: string
    cardId: string
    cores: number
    // [ソウルコア]がこの個体に載っているかの写し（真格コアの所在ポインタ PlayerState.soulCore のミラー）。
    // ポインタを書き換えてよい moveSoulCore / placeSoulCoreOnSummoned だけが保守する。
    // levelOf は shared 側で PlayerState を見られないため、真界放Lvの免除判定はこの写しを見る
    soulCoreOn?: true
    // [ソウルコア]がこの個体に置かれた時点の通し番号（instanceId と同じ採番。soulCore.ts の
    // stampSoulCorePlaced だけが書き、ソウルコアが離れたら消す）。ソウルコアで働く継続効果が
    // 複数重なったとき「後から働き始めた効果が優先」の判定に使う（BS34-039 八龍2体。#1348）
    soulCorePlacedSeq?: number
    // このスピリットの下に裏向きで置いたカード（BS19-X02）。非公開情報：GameView は相手には underCount（枚数）だけ見せる
    underCards?: string[]
    underCount?: number // GameView 専用の写し（相手視点）。ロジック側では読まない
    // 《煌臨》で重ねられた煌臨元カード（BS39-XX01・XX02。先頭が一番上）。公開情報（Q1068）なので GameView で隠さない。裏向きの underCards とは分ける
    kourinOrigins?: string[]
    // この個体が『このスピリットの煌臨時』効果を発揮したターン（LM17-02 等。《煌臨》で重ね直しても同一個体として引き継ぐ）
    onKourinFiredTurn?: number
    // chooseActionMode の個体単位「ゲームに1回」使用済みキー（BS43-RVXX01-e3。《煌臨》で重ねても同一個体として引き継ぐ。Q7136〜Q7138）
    usedOncePerGameModes?: string[]
    // chooseActionMode の個体単位「ターンに1回」使用済みキー→ターン番号（SD51-X02【滅界放：2】。Q17111）
    usedOncePerTurnModes?: Record<string, number>
    // 【分身】の個体が裏向きで置かれた元のカードの cardId（Q790）。持ち主にだけ見せる。場を離れるとこのカードが表向きでトラッシュへ行く
    bunshinOf?: string
    // F5253-41（BS53-CP01）：デッキの上から裏向きで別プロフィールとして置かれた元のカードの cardId。持ち主にだけ見せる（Q8464）。分身と違い合体・煌臨可（Q8468）、入れ替え不可、手札/手元/デッキに戻るとき破棄（Q8467）
    faceDownCardId?: string
    // C16A-16（CB16-036・Q14618〜Q14625）：裏向きスピリットの追加規則（煌臨・入れ替えで faceDownCardId が消えると一緒に消える）
    faceDownReturnRules?: true // true＝手札/手元/デッキに戻るとき破棄されず元のカードが戻る（手札/デッキは見せず、手元は表向き）、裏向きのまま入れ替え可（Q14621・Q14622）
    faceDownCantCombine?: true // true＝裏向きスピリットの間は合体できない（Q14622・Q14623）
    faceDownReturnAtEachEndStep?: true // true＝裏向きスピリットの間はお互いのエンドステップに相手に見せず手札に戻る（Q14619・Q14623）
    // この分身スピリットの上に重ねられた分身スピリット（BS25-023）。重ねられている間はフィールドから外れており、
    // 体数・シンボル・効果の対象に入らない（Q4772）。バトル終了時かこの個体が場を離れるとき、疲労状態で分離する（Q4775）
    stackedBunshin?: CardInstance
    // この個体が召喚されるときにデッキの横に置いたコアの残り（CB01-X04）。個体ごとに数え（Q12884）、場を離れたらボイドに戻る（Q12885）。公開情報
    deckSideCores?: number
    isRested: boolean
    // 重疲労状態（26系）。立つときは isRested も必ず true（重疲労は疲労状態の一種）。
    // 回復ステップ・回復効果では回復せず疲労状態へ1段戻る（2026-10-08 ユーザー確定）。入口は heavyExhaustSpirit / refreshSpirit だけ
    heavyRested?: true
    summonedTurn: number
    // この個体がどう召喚されたかの永続フラグ（26系【Fチェンジ】参照用）。
    // "summon"=通常GameAction召喚／"fchange"=【Fチェンジ】／"freeEffect"=その他の効果による無償召喚。未指定=記録なし
    summonedBy?: string
    // 召喚元ゾーン（Q5290・Q5294：デッキをオープンして直接召喚された場合も "deck"）
    summonedFrom?: SummonedFrom
    // 効果で召喚されたとき、その効果を使ったプレイヤー（fireSummonSequence が最初の1回だけ書く。通常の手札からの召喚は未設定）。IfCond selfSummonedByEffect が読む
    summonedByEffectActor?: PlayerId
    // 効果で召喚されたとき、その効果の発生源の個体ID（fieldEvent ownSpiritSummoned の bySelfEffectOnly が読む。BS45-008-3）
    summonedByEffectSourceId?: string
    // 効果で召喚されたとき、その効果の発生源のカードID（発生源が場を離れた後の selfSummonedByOwnCardName 判定用。C15A-18・CB15-028）
    summonedByEffectSourceCardId?: string
    // 効果で召喚されたとき、その効果の発生源の色（onSelfSummonedByEffect が読む。F54B-8・BS54-018）
    summonedByEffectColors?: Color[]
    // 召喚時効果を発揮しない召喚で出た。『〜で【転召】したとき』（ownTensho）は効果文で召喚時の一部なので、これも起こさない（2026-10-15）
    noOnSummon?: true
    // この召喚では《神託》でコアを置けない（G46-4・BS46-021/024/025/076）
    noOracle?: true
    tempBpBuff: number // ターン終了時まで有効なBP増減
    battleBpBuff?: number // このバトルの間だけ有効なBP増減（timedEffect の duration:"battle"）。clearBattle でリセットする。
    colorless?: true // 期間つきの無色化と、アタック中の colorlessGrant から作り直す写し。色とシンボルを無いものとして扱う
    colorlessColorOnly?: true // Q17272：色だけ無色として扱う写し（シンボルの色は残し、軽減等に使える）
    bpAsContinuous?: { amount: number; levels?: number[] } // 継続的な「BPを◯として扱う」上書き（kind:"bpAs"。levelAsのBP版。EffectModules.refreshLevelAsOverridesが毎回再計算する。器Q。BS13-X011）。levels＝対象の現在レベルがこのどれかのときだけ置き換える（BS30-X03-2 の Lv3〜5。読み側 effectiveBp が判定）
    bpEqualizeContinuous?: number // 継続的な「Lv1/Lv2/Lv3BPを、発生源のBPと同じとして扱う」（kind:"bpEqualizeFamily"）。扱いは bpAsContinuous と同じ
    bpFixedContinuous?: number // 継続的な BP 固定（kind:"bpEqualizeFamily" の fixed:true。受けた側への BP 修正・ブレイヴ BP+ を上乗せしない。Q5686）
    battleBpAs?: { levels: number[]; amount: number } // 期間つき効果の一覧（bpAs）から作り直す写し
    timedBpSet?: { amount: number; priorAuras: { instanceId: string; effectId: string }[]; priorBraveIds: string[] } // 期間つき効果の一覧（bpSet）から作り直す写し
    timedSymbolsOverride?: Color[] // このバトルの間「シンボルを◯色◯つとして扱う」（一覧 timedEffects から refreshLevelAsOverrides だけが作り直す写し。直接書かない）
    timedUltimateSymbolCount?: number // 究極シンボルだけをこの数に固定する（symbolSet scope:"ultimate"。refreshLevelAsOverrides だけが作り直す写し。直接書かない）
    summonPreludeUsedTurn?: Record<string, number> // 場の summonPrelude（onceScope:"instance"）の効果IDごと使用ターン（C13B-9・CB13-070：Q23847）
    negatedOpponentContinuous?: { turn: number; keys: string[] } // N10（BSC23-034-2）：無効化した時点で発揮されていた相手の継続効果（発生源instanceId:effectId）の記録。そのターン中だけその個体への適用を止める。continuousNegatedFor が読む
    linedUpUntilAttackEnd?: true // N9（BSC23-030-2・032-2）：マイユニットで並べられた側の印。lineUp が立て、そのアタックの終わり（clearBattle）で消える。condition {selfLinedUp:true} が読む
    combinedAttackRepeated?: true // fireAgain 用。1回の合体アタックで「もう1度」は1つの効果にだけ使える（Q4332）。onAttack の誘発を集めるたびに外す
    burstsDiscardedBySelf?: string[] // このアタックの間にこの個体の効果で破棄した相手バーストの cardId（BS34-054-3）。onAttack 開始時に外す
    borrowedAttackEffectOnce?: true // borrowCombinedAttackEffectの再帰ガード（内部専用。cards.jsonには書かない）。
    // 「自身を選べば同じ効果がそのアタックで2回発揮される」（2026-09-08ユーザー確認）を文字どおり2回で
    // 止めるための印。自身を選んで発揮する間だけ立て、次に同じ効果を借りようとしたときは自身を候補から外す
    // （無限再帰の防止。BS13-049イリテバン）
    destroyAsMaxLevel?: true // 破壊処理中、このスピリットのLvを一時的に「そのカードのレベル表の最大Lv」として扱う（levelOf/currentLevelが読む）。destroyAsMaxLevelGrant（器N）によるコア0破壊のときだけdestroySpiritが立てる。すぐトラッシュへ移るインスタンスなので後始末は不要
    // 効果テキストが「このバトルの間、BP+」と明示しているものだけがこちら（BS07ニードルショット）。無記述のBP+はターン終了時まで＝tempBpBuff
    noRefreshUntilOwnEndSteps?: number // 値が1以上の間、この個体はリフレッシュステップ・効果のいずれでも回復しない（refreshSpiritの唯一の入口で判定）。持ち主のエンドステップごとに1減らし、0になったら通常どおり回復する（BS12-078カシオペアシール：「『自分のエンドステップ』を5回行うまで、そのスピリットは回復できない」）
    // ゲーム中回復できない永続印（BS35-XX01 緑の起源龍ヴィリジオラス。Q5840：発生源が場を離れてもゲーム中続く、
    // Q5842：あとから発生源の色・種別に対する耐性を得ている間は回復できる）
    noRefreshUntilGameEnd?: { actorPid: PlayerId; sourceColors: Color[]; sourceType: CardType }[]
    immuneToOpponentThisTurn: boolean // 期間つき効果の一覧（immune）から作り直す写し
    immuneToAllThisTurn?: true // 期間つき効果の一覧（immune from:"any"）から作り直す写し（持ち主・相手双方の効果を受けない。FW1-17）
    immuneAgainstThisTurn?: ImmuneSource[] // 期間つき効果の一覧（immune で against 指定あり）から作り直す写し。対象に選べるかには効かない
    untargetableByOpponentMagicTimed?: true // 期間つき効果（untargetableByOpponentMagic）から作り直す写し
    blockConstraintNegatedThisTurn: boolean // このターンの間、自身の cantBlock/cantBlockLowerBp を無効化（バーストファイア）
    destroyAtBattleEnd?: true // 器BS16：バトル参加者としてonBattleEndまで生き残ったら、そこで破壊される（GameEngine.runBattleStep case8/9が判定）。summonFromTrashFree.destroyAtBattleEndが召喚時に立てる（BS16-075スケープゴート：「バトル終了時、この効果で召喚されたスピリットは破壊される」＝チャンプブロック用の一時召喚）
    countAsThisTurn?: { pid: PlayerId; count: number; sourceTypes?: CardType[] } // 期間つき効果の一覧（countAs）から作り直す写し。pid＝記録を出した側
    activatedUsedTurn?: Record<string, number> // kind:"activated" の oncePerTurn 用。effectId -> 最後に発動したターン番号（state.turn と一致する間は再発動できない。BS08帝竜騎サイクル）
    magicNegateUsedTurn?: number // kind:"magicNegate" の oncePerTurn 用。この個体が最後にマジックを無効にしたターン番号（state.turn と一致する間は再使用できない。BS02鏡の回廊Lv2）
    reviveOnDestroyUsedTurn?: number // kind:"reviveOnDestroy" の oncePerTurn 用。この発生源が最後に復活を成立させたターン番号（magicNegateUsedTurnと同型。BS06暴かれた墓石Lv2）
    reviveOnDestroyUsedCount?: { turn: number; count: number } // kind:"reviveOnDestroy" の limit(per:"turn") 用。この発生源がそのターンに復活を成立させた回数（CB06-019・CB06-041）
    sokuFreeSummonUsedTurn?: number // kind:"sokuFreeSummon" の oncePerTurn 用。この発生源が最後に【神速】召喚を無償化したターン番号（reviveOnDestroyUsedTurnと同型。BS19-087）
    attackedThisTurn?: boolean // このターンに既にアタックを宣言したか（GameEngineがアタック宣言時に立て、ターン終了でリセット）。globalConstraint "attackOncePerTurnBySymbolCount" だけが見る（BS13-068遥かなる衛星砲）
    magicFreeUseTurn?: number // BS11-X05 魔導双神ジェミナイズ Lv2-3用。magicFreeUseCount が最後に更新されたターン番号（一致しない間はcount実質0扱い＝ターンをまたいだ暗黙のリセット。magicNegateUsedTurnと同じ形）
    magicFreeUseCount?: number // 同上：magicFreeUseTurn === state.turn の間だけ有効な、そのターンに実際に無償使用した回数（「ターンに2回しか使えない」の実測カウント。confirmで断った・候補が無かった場合は増えない）
    oncePerTurnMagicCount?: { turn: number; p1: number; p2: number } // magicRestriction:"oncePerTurnAll" の個体ごとの使用回数（Q1911・Q2055・Q3027：召喚後かつ効果有効中に使った回数だけを数える。turn が一致しない間は0扱い）
    triggeredUsedTurn?: Record<string, number> // kind:"triggered" の oncePerTurn 用。effectId -> 最後に発揮したターン番号（stepUsedTurnと同型。BS11-032 天王神獣スレイ・ウラノス）
    triggeredUsedAttackStep?: Record<string, number> // kind:"triggered"・kind:"activated" の oncePerAttackStep 共用（F47-14・BS47-081／F50-11・BS50-046）。effectId -> 最後に発揮したアタックステップ通し番号（GameState.attackStepSeq）
    triggeredUsedCount?: Record<string, { turn: number; count: number }> // kind:"fieldEvent" の maxPerTurn 用。effectId -> そのターンに発揮した回数（BS19-X06「ターンに3回まで」）
    stepUsedTurn?: Record<string, number> // kind:"step" の oncePerTurn 用。effectId -> 最後に発揮したターン番号（activatedUsedTurnと同型。BS10-008 火星神龍アレス・ドラグーン）
    tempAlsoCosts: number[] // このターンの間、実コストに加えてこれらのコストとしても扱われる（ターン終了でリセット。道化師クラン）
    costDeltaContinuous?: number // 継続的なコストの増減（kind:"costDelta"。EffectModules.refreshLevelAsOverridesが毎回再計算し、shared/rules.instCostDelta が読む。BS11-017 ムシャツバメ）
    costAsContinuous?: number // 継続的な「コストNとして扱う」の置き換え（kind:"costDelta" の setTo。BS25-008 アパト。instBaseCost が読む）
    costAsIncludesBravesContinuous?: true // costAsContinuous が合体ブレイヴのコスト込みの値（costDelta combinedOnly の setTo。BS38-064-2。instCostDelta がブレイヴ分を足さない）
    timedAttackStepEffectsDisabled?: ("own" | "opponent")[] // TimedContent attackStepEffectsDisabled の turn の写し（applyTimedCopies だけが作り直す）
    timedEffectsDisabled?: true // TimedContent effectsDisabled の写し（applyTimedCopies だけが作り直す）
    timedEffectsDisabledExceptContinuous?: true // TimedContent effectsDisabled（exceptContinuous）の写し。誘発・起動・Uトリガーだけを止める（BS28-082。applyTimedCopies だけが作り直す）
    timedVanillaAs?: true // TimedContent vanillaAs の写し（applyTimedCopies だけが作り直す）
    timedCountsAsKourin?: true // TimedContent countsAsKourin の写し（applyTimedCopies だけが作り直す。instIsKourin が読む）
    timedCostSetTo?: number // このターンの間の「コストNとして扱う」（timedEffects の cost.setTo の写し。costAsContinuous より優先。instBaseCost が読む）
    timedCostDelta?: number // このターンの間のコストの増減（一覧 timedEffects から refreshLevelAsOverrides だけが作り直す写し。直接書かない）。shared/rules.ts の instCostDelta が読む
    // **tempAlsoCosts とは別物**：あちらは「そのコストとしても扱う」（元のコストも残る）、こちらは増減（元のコストは残らない）
    timedColors: Color[] // 期間つき効果で与えられた色の写し（一覧 timedEffects から refreshLevelAsOverrides だけが作り直す。直接書かない）
    // **待機状態**（docs/design/PENDING_STATE.md）。場を離れることが決まってから、誘発を解決し終えて移動するまでの間だけ立つ。
    // この間もカードはフィールドに存在し、コアも乗ったまま。読むときは shared/rules/waiting.ts の関数を通す（直接読まない）
    waiting?: WaitingState
    coresAtDestruction?: number // 破壊直前に置かれていたコア数（destroySpiritが記録。漆黒鳥ヤタグロス）
    levelCostBonusContinuous?: number // 継続的な「Lvコストを+Nする」。各レベルに必要なコア数がこの数だけ増える（維持コア＝Lv1のコストも上がるので、下回った個体は消滅する）。EffectModules.refreshLevelAsOverridesが毎回再計算し、shared/rules.instLevels が反映する（BS09-017蛇凰神バァラルLv2-3。2026-08-14 ユーザー確認）
    levelCostOpponentMinBonusContinuous?: number // 上の最低Lv維持コアに相手側の levelCostMod／levelCostUp が足した合計（維持コア割れ消滅が相手の効果によるものか判定する。Q6610・Q6611。refreshLevelAsOverrides が毎回再計算する）
    levelCostLv1LockContinuous?: number // 継続的な「Lv1コストを◯にする。この効果以外でLv1コストは変更されない」（F7。BSC17-X02-3）。最低Lvのコストをこの値に固定し、levelCostBonusContinuous では変えない。refreshLevelAsOverrides が毎回再計算し、instLevels が反映する
    levelCostAddsContinuous?: { order: number; amount: number; byOpponent?: true }[] // 最低Lvコストへの増減を、働き始めた順番つきで（shared/rules/levelCostOrder.ts）
    levelCostSetContinuous?: { level: number; value: number; order?: number; domainName?: string } // domainName＝固定した【神域】の発生源のカード名 // 継続的な「Lv◯コストを◯にする」（P16-06-2）。refreshLevelAsOverrides が毎回再計算し、instLevels が反映する
    levelCostBonusByLevelContinuous?: Record<number, number> // 特定Lvだけの継続的なLvコスト増減の合計（F21。BS40-068-2）。refreshLevelAsOverrides が毎回再計算し、instLevels が反映する
    levelCostMinByLevelContinuous?: Record<number, number> // 特定LvだけのLvコスト下限（F21。BS40-068-2「ただし、Lvコストは0にならない」＝下限1。Q22795）。複数重なったときは大きい方を採る
    levelAsContinuous?: number // 継続的な「Lv◯として扱う」上書き。EffectModules.refreshLevelAsOverridesが毎回再計算する（ナイフ投げのジャグリーン／トパーズの流星）
    ignoreEffectLevelContinuous?: true // 継続的な「すべての効果のLvの条件を無視する」（F55A-15・BS55-021 裏・Q8621〜Q8624）。refreshLevelAsOverridesOnce が毎回再構築する
    bpZeroTurn?: number // 最後に BP が 0超→0 になったターン（firstZeroOfSpiritThisTurn 用。recordBp と fireBpReachedTriggers が書く）
    corePlacedByNonOwnEffectTurn?: number // 自分の効果以外（手動移動・合体・相手の効果）でコアが置かれた最新ターン（召喚時の維持コアは含まない Q11719。BSC22-006）
    timedLevel?: number // 期間つき効果の「Lv◯として扱う」の写し（一覧 timedEffects から refreshLevelAsOverrides だけが作り直す。直接書かない）
    lifeCapThisTurn?: number // 期間つき効果（lifeCap）から作り直す写し。このスピリットがこのターンに同じ側のライフを減らせる合計の上限（lifeDealtThisTurn と比べる。26RBS03-079）
    lifeDamageNegatedFor?: PlayerId // 期間つき効果の一覧（noLifeDamage）から作り直す写し。守られるプレイヤー＝記録を出した側
    lifeDamageEffectsNegatedFor?: PlayerId // noLifeDamage の includeEffects 付きから作り直す写し。このスピリットの**効果**でも守られる側のライフは減らない（BS19-106）
    coresLinkedTo?: string // このネクサスのコア数を、リンク元スピリット（instanceId）のコア数と同じものとして扱う
    // （クロスシザース。本来は再指定まで永続だが、このターンの間だけの簡略化。ターン終了でリセット）
    coresOverride?: number // coresLinkedTo設定時、EffectModules.refreshLevelAsOverridesがリンク元スピリットの
    // 現在コア数から毎回同期する。currentLevelはこの値をcoresの代わりに使う（ターン終了でリセット）
    namesAsContinuous?: string[] // 継続的な「カード名に〜が入っているものとして扱う」上書き。EffectModules.refreshLevelAsOverridesが毎回再計算する（BS02アルカナプリンス・オベロ／BS03アルカナプリンセス・アン）
    nameReplacedContinuous?: string // 継続的な「このスピリットのカード名は〜として扱う」置換（F45-7・BS45-014 Lv2）。元の印刷名ではなくこの名前として扱う
    ultimateSymbolAsContinuous?: Color[] // 究極シンボルを色のシンボルとしても数える（ultimateSymbolAs）。colorsAsContinuous と違い極のシンボルにだけ効く
    alsoUltimateSymbolContinuous?: true // この個体のシンボルを究極シンボルとしても扱う（colorAs.alsoUltimateSymbol。G45-35・BS45-X09）
    alsoGodSymbolContinuous?: true // この個体のシンボルを神シンボルとしても扱う（colorAs.alsoGodSymbol。FCB08-10・CB08-044）
    colorsAsContinuous?: Color[] // 継続的な「〜の色としても扱う」上書き。EffectModules.refreshLevelAsOverridesが毎回再計算する（百面相のフラットフェイス／妖精ティングリー）
    symbolColorsAsContinuous?: Color[] // 継続的な「シンボルを◯色としても扱う」上書き（カード/スピリット自身の色は増やさない。colorAs.symbolOnly。F3435-27・P19-20・Q18137）
    symbolPairAsContinuous?: [Color, Color] // F55C-14（BS55-X09）：本来のシンボル2つをそれぞれ別々の色（1つ目=pair[0]、2つ目=pair[1]）としても扱う上書き（カード自身の色は増やさない）
    colorOnlyAsContinuous?: Color[] // 継続的な「色のみ得る」上書き（シンボル色は変えない。colorFromTegamotoBraves・BS39-X04 Q6294）
    colorOverrideContinuous?: Color[] // 継続的な「色とシンボルは◯として扱う」置き換え（colorAs replace:true）。元の色・シンボルを置き換える（BS34-036）
    lentImajinSide?: "left" | "right" // バトル中だけ手元の異魔神ブレイヴの左/右合体時効果を借りる仮想発生源（gainTegamotoImajinSide・BS39-X04）
    lentImajinHostId?: string // 上の借り先ホストの instanceId
    lentSpiritHostId?: string // ターン中だけフィールドに置かれたスピリットカードの効果を得る仮想発生源のホスト instanceId（gainPlacedSpiritEffects・SJ19-02）
    lentHostLevel?: number // 上の仮想発生源が参照するホストの現在Lv（refreshLevelAsOverrides 内の syncLentSpiritLevels だけが同期する）
    teamsAsContinuous?: string[] // 継続的な「チーム：◯◯としても扱う」上書き。refreshLevelAsOverridesが毎回再計算する（grantTeams。BS28-038）
    symbolsForSummonReduction?: ({ symbols: (Color | "ultimate")[]; pick?: CardPick } | { designatedCount: number; pick: CardPick }) & { on: ("summon" | "change")[] } // 「召喚・【チェンジ】の軽減計算のあいだだけ」置き換わるシンボル（kind:"symbolFix" の summonReductionOnly。countSymbols が forSummon のときだけ読む。BS11-039 天使ティアエル・CB06-014）。pick があるときは対象のカードが pick に合うときだけ固定し（BS30-068-1）、pick が無いときは従来どおりスピリットカードの召喚／チェンジで読む
    symbolsOverrideContinuous?: (SymbolMark | { anyOf: Color[] })[] // 継続的な「シンボルを◯個に固定する」上書き。EffectModules.refreshLevelAsOverridesが毎回再計算する（kind:"symbolFix"。{ anyOf } は1つのシンボルで複数色のどれとしても扱う形の写し：BS34-039 × P17-06）。instanceSymbolCount / countSymbols が、カード静的なsymbolの代わりにこちらを見る（BS08海底に眠りし古代都市）
    symbolsZeroContinuous?: true // 継続的な「シンボルは0になる」上書き（globalConstraint:"imajinSymbolsZero"。BS41-081-1）。refreshLevelAsOverrides が毎回再計算し、symbolsOf と braveCompositeOf が読む
    symbolsBorrowedAwayContinuous?: true // 相手の nexusSymbolControl（G45-18・BS45-085）により、このネクサスのシンボルが相手のシンボルとして扱われている印。持ち主のシンボル数からは除き、相手の borrowedSymbolsContinuous に載せる
    symbolColorLockedContinuous?: Color | "god" // nexusSymbolControl（WSB-11・BS49-084 Q20691〜Q20694／F5558-1・SD55-003 Q17223・Q17224・Q28715）により、この創界神ネクサスのシンボルがこの色または無色の神シンボルに固定され、他の効果でシンボルの色を変更・追加できない印（カード自身の色は変えない）
    symbolsAddedContinuous?: (SymbolMark | { anyOf: Color[] })[] // 継続的な「シンボルを追加する」（kind:"symbolAddGrant"。BS12初出。{ anyOf } は1つのシンボルで複数色のどれとしても扱う形：P17-06）。symbolsOverrideContinuousと異なり**加算**で、固定値が有る個体でも固定値+追加分になる。instanceSymbolCount / countSymbols の両方がこの配列の長さぶんを加算する
    symbolsAddedForSummonReduction?: { color: SymbolMark | { anyOf: Color[] }; pick?: CardPick }[] // 召喚の軽減計算の間だけの継続的なシンボル追加（G47-7・BS47-039）。pick があるときは召喚中のカードが pick に合うときだけ加算する
    alsoCostsWhenDestroyed?: number[] // 「破壊されたとき、このコストとしても扱う」値（kind:"alsoCostGrant" の whenDestroyedOnly。【不死】の引き金コスト判定だけが読む。BS11-064 闇の聖剣Lv1）
    alsoCostsContinuous?: number[] // 継続付与された「このコストとしても扱う」値（kind:"alsoCostGrant"。EffectModules.refreshLevelAsOverridesが毎回全消去→再構築し、instHasCost / instMatchesCostFilter が参照する。道化師クラン）
    lentChoiceFamily?: string // 貸与（lendSelfThisTurn 相当）の際にプレイヤーが選んだ系統。仮想発生源にのみ載り、kind:"familyGrant" の familyFromChoice が読む（音鳥クルーク）
    lentChoiceInstanceId?: string // 貸与（targetChoiceLendThisTurn）の際にプレイヤーが選んだ対象インスタンスID（陣営を問わない）。仮想発生源にのみ載り、kind:"vanillaAsGrant"/"spiritEffectsDisabledGrant" のtarget:"chosenInstance"が読む（BS12-081メロディアスハープ）
    lentPaidWithSoulCore?: true // 貸与したマジック等のコスト支払いに[ソウルコア]を使った印。仮想発生源にのみ載り、fieldEvent の誘発が paidWithSoulCore の引数として運ぶ（BS31-105-1）
    lentFromAccel?: true // 【アクセル】の効果で置かれた仮想発生源の印（BS46-030 の効果発揮中の【アクセル】/マジック無効化が読む）
    levelAsEffectsOnly?: true // levelAsContinuous による置き換えが**効果の発揮判定にだけ効く**目印（kind:"levelAs" の effectsOnly）。
    // 立っていると shared/rules.ts の displayLevel（表示・他カードから見えるレベル）はこの置き換えを無視する。
    // BS03ウッド・ゴレム「相手のネクサスすべてのLv2効果は発揮されない」＝Lv1にするわけではない
    lentBuffTargetId?: string // 同じマジックの**直前の効果でBP増加した相手**のinstanceId。仮想発生源にのみ載り、
    // kind:"battleWon" の winnerIsLentBuffTarget が読む。効果文が「**そのスピリットが**、BPを比べ〜したとき」と
    // 前の文を指しているカード用（BS07ニードルショット）。GameState.lastBpBuffTargetId 経由で受け取る
    kyoshuUsed?: { turn: number; count: number; byKeyword?: Partial<Record<"kyoshu" | "daikyoshu", number>> } // 【強襲】/【大強襲】をこのターン何回使ったか（turnがstate.turnと一致する間だけ有効。count は【強襲】、byKeyword は【大強襲】などキーワード別に数える。BS07・BS41）
    timedSymbolsAdded?: (SymbolMark | { anyOf: Color[] })[] // このターンの間の色・究極・複数色({ anyOf })指定の追加シンボル（timedExtraSymbols と同じく写し。symbolAdd.color）
    timedSymbolsAddedEntries?: { recordSeq: number; index: number; mark: SymbolMark | { anyOf: Color[] } }[] // symbolNegateOne 用の由来つき写し
    timedSymbolNegations?: SymbolNegateOrigin[] // このターンの間ないものとして扱うシンボルの由来一覧（F52B-9）
    timedExtraSymbols?: number // このターンの間の追加シンボル数（一覧 timedEffects から refreshLevelAsOverrides だけが作り直す写し。直接書かない）
    lifeDealtGuardedThisTurn?: Record<string, Partial<Record<PlayerId, number>>> // lifeGuard per:"sourceWhileActive" 用。キー＝その lifeGuard を持つ効果の id。ターン終了で消える
    lifeDealtThisTurn?: Partial<Record<PlayerId, number>> // このターンにこのスピリットがライフを減らした量。減らされた側のプレイヤーごとの累計（アタック・効果・コストの合算。SD06-010 / BS15共通器はプレイヤーごとに数える）
    // （ブロック時には発揮しない。ターン終了でリセット。fireTriggerが参照。GameState の同名フラグは両陣営全体版で、こちらは個体単位。BS07マクラーンスラッシュ）
    heavyArmorColorsGranted?: Color[] // 【重装甲】の対象色のうち、**毎回算出が要るもの**（合体中のブレイヴが持つ静的【重装甲】のホストへの反映と、colorsFrom:"selfColors"＝【重装甲：可変】）。
    // armorColorsGranted と同じくEffectModules.refreshLevelAsOverridesが毎回全消去→再構築し、hasHeavyArmorAgainstが参照する。
    // ⚠️ 静的な【重装甲：紫】等はカードのeffectsから直接読むのでここには入らない
    superArmorColorsGranted?: Color[] // 【超装甲】の対象色のうち、**毎回算出が要るもの**（合体中のブレイヴが持つ静的【超装甲】のホストへの反映と、colorsFrom:"selfColors"＝【超装甲：可変】、armorEffectiveGrant の写し）。
    // heavyArmorColorsGranted と同じくEffectModules.refreshLevelAsOverridesが毎回全消去→再構築し、hasSuperArmorAgainstが参照する。
    // ⚠️ 静的な【超装甲：赤】等と、付与先にアルティメットがいる keywordGrant の直接走査分はここには入らない
    armorColorsGranted?: Color[] // 継続付与された装甲の対象色（kind:"keywordGrant"のkeyword:"armor"。
    // EffectModules.refreshLevelAsOverridesが毎回全消去→再構築する。hasArmorAgainstが参照する（BS05白夜の虚空Lv2）
    braveImmuneAll?: true // kind:"braveImmuneGrant"のscope:"all"分。相手のブレイヴの効果を色不問で受けない。EffectModules.refreshLevelAsOverridesが毎回全消去→再構築し、shared/rules.hasBraveImmuneAgainstが参照する（BS12-028セイルフィッシュLv2）
    braveImmuneMatchArmorColors?: true // kind:"braveImmuneGrant"のscope:"matchArmorColors"分。自身が持つ【装甲】の色と一致する相手のブレイヴの効果だけ受けない（BS12-067月光集める塔Lv2）
    braveImmuneMatchArmorFamilyColors?: true // kind:"braveImmuneGrant"のscope:"matchArmorFamilyColors"分。効果名に「装甲」と入っている効果（【装甲】【重装甲】【超装甲】）で指定された色の相手のブレイヴの効果だけ受けない（BS39-RV033月光集める塔【封印時】Lv2）
    grantedMagicNegate?: Extract<EffectDef, { kind: "magicNegate" }>[] // kind:"effectEntryGrant"で継続付与されたmagicNegateエントリ。EffectModules.refreshLevelAsOverridesが毎回全消去→再構築し、triggers.findMagicNegateSourceがcard自身のeffectsと合わせて走査する（BS12-068光の聖剣Lv1）
    timedSymbolLoss?: SymbolMark[] // このターンの間、指定したシンボルを1つ失う（一覧 timedEffects から refreshLevelAsOverrides だけが作り直す写し。直接書かない）。その色のシンボルを持たなければ無変化
    returnToDeckBottomAtEndStep?: boolean // このスピリットはエンドステップに持ち主のデッキの下へ戻る
    // （action:"reveal" の returnToDeckBottomAtEndStep が立てる。PhaseManager.endTurn がステップ誘発の直後に処理する）
    treatedAsVanillaContinuous?: boolean // 継続付与された「カードに効果の記述を持たないスピリットとしても扱う」（kind:"vanillaAsGrant"）。
    // EffectModules.refreshLevelAsOverrides が毎回全消去→再構築し、instIsVanilla が参照する（BS04スイッチヒッター）
    hasCombinedBraveEffects?: true // 効果の記述を持つブレイヴと合体している（同上。matchesWithout で自ブレイヴ分を一時除外する）
    profileAsContinuous?: ProfileAs // まるごと置き換えの写し（kind:"profileAsGrant"）。refreshLevelAsOverrides が毎回全消去→再構築し、instKind・instFamilies・instLevels が読む。色・名前・シンボル・コスト・BP・効果無効は既存の写し（colorOverrideContinuous 等）にも同じ値を書く
    effectsDisabledContinuous?: boolean // このスピリットが持つ効果すべてを発揮させない（kind:"spiritEffectsDisabledGrant"）。
    // EffectModules.refreshLevelAsOverrides が毎回全消去→再構築し、shared/rules の effectSources・activeConstraints・
    // spiritHasKeyword と EffectModules.fireTrigger が参照する（BS07ルナースラッシュ）
    negatedDuringAction?: true // 効果の解決中だけ効果を無効化（G46-16・BS46-094。withOpponentEffectsNegated が立てて終了時に外す）
    asSpiritThisTurn?: { cost: number; family: string[]; levels: LevelDef[] }
    // このターンの間だけ「スピリットとして扱われている」ネクサスに載る上書き（action:"treatOwnNexusesAsSpiritsThisTurn"。BS03ゴーレムクラフト）。
    // **付くのは field.nexuses から field.spirits へ移されたネクサスのインスタンスだけ**で、ターン終了時に元へ戻す目印も兼ねる。
    // スピリットの器（アタック・ブロック・BP比較・体数カウント・対象選択）は field.spirits に入れるだけで全部手に入るので、
    // ここが担うのは「カードの静的な値では出せないぶん」だけ:
    //   - currentLevel / instMinLevelCores が master.levels の代わりに levels を見る（ネクサスのLv1コアは全カード0のため、
    //     これが無いとコア0になっても消滅しない）
    //   - instHasCost / instAllCosts が cost を、spiritHasFamily が family を追加で見る
    //   - instEffectsSuppressed が true を返す（＝「ネクサスとしての効果を失い」。effectSources・activeConstraints・
    //     spiritHasKeyword・fireTrigger の4か所が発揮を止める）／instIsVanilla も true（＝「効果の記述なし」）
    // シンボルは上書きしない（効果文が触れていないため、ネクサス本来のシンボルのまま）
    asSpiritBattleScoped?: true // 上の印と併せて付く。戻すのがステップの終わりではなくバトルの終わり（clearBattle。「このバトル中スピリットとして扱う」26RBS02-092）
    asSpiritAttackStepScoped?: true // 器BJ：上のasSpiritThisTurnの上書きが**そのステップの終わりに**戻される対象であることを示す目印（アルゴ・ゴレムはアタックステップ。「このステップ中スピリットとして扱う」もこれを使い、どのステップでも endStepScoped が戻す）
    asSpiritContinuousSource?: true // kind:"nexusAsSpiritDuringAttackStep" で変換された個体。発生源がLv低下や離脱で効果を失った瞬間にネクサスへ戻す（Q28703）
    asSpiritCantCombine?: true // 上の変換で合体不可（Q5974：青の起源龍パンゲア）。activeConstraints が cantCombine を返す
    inTegamoto?: true // 手元にある間だけ働く継続効果の仮想発生源（effectSources が player.tegamoto から生成。entryActive が whileInTegamoto と突合）
    inTrash?: true // トラッシュにある間だけ働く継続効果の仮想発生源（effectSourcesWithTrash が player.trash から生成。entryActive が whileInTrash と突合）
    // （kind:"nexusAsSpiritDuringAttackStep"。BS13-048古代戦艦アルゴ・ゴレムLv2）。中身はasSpiritThisTurnと同型の
    // 上書きをそのまま流用する（instBaseCost/instFamilies/instLevels/instEffectsSuppressed/instIsVanillaは
    // asSpiritThisTurnの有無だけを見るのでそのまま効く）。戻すタイミングだけがこのフラグの有無で分岐する:
    // PhaseManager.applyAttackStepNexusAsSpirit/revertAttackStepNexusAsSpiritがアタックステップの開始/終了で
    // これが付いた個体だけを移す・戻す（付いていないasSpiritThisTurn＝通常のターン限定はPhaseManager.endTurnの
    // 既存ループがターン終了時に戻す。両方が同時に立つことはない＝変換時にasSpiritThisTurn未設定のネクサスだけを対象にする）
    braveStatsAsContinuous?: { cost: number; family: string[]; braveLevels: LevelDef[] }
    // 継続的な「スピリット状態のブレイヴのステータスを◯として扱う」上書き（kind:"braveStatsAs"）。
    // asSpiritThisTurn と同型（cost/family/レベル表を差し替える）だが**別のフィールド**にしてある:
    // instEffectsSuppressed は asSpiritThisTurn !== undefined を「効果無効」の判定に使っており、
    // asSpiritThisTurn を流用すると「そのブレイヴが元から持つ効果は残す」という確定事項
    // （BRAVE.md §12.7）に反してしまう。**instEffectsSuppressed には足さないこと**。
    // EffectModules.refreshLevelAsOverrides が毎回全消去→再構築する。
    // shared/rules.ts の instBaseCost / instFamilies / instLevels が asSpiritThisTurn より先にこちらを見る
    noRefreshTargetInstanceId?: string // このスピリットが「回復できない」と指定した**相手**スピリットのinstanceId（action:"markNoRefreshTarget"）。
    // このスピリット自身が疲労状態でフィールドにいる間だけ効く（EffectModules.isRefreshBlockedByMark が判定。スクルディア）。
    // 疲労し直すたびに上書きされる。指定先が場を離れても残るが、instanceId が一致しなくなるだけで無害
    braveCombined?: true
    // **合体中のブレイヴ側**に載る目印（docs/design/BRAVE.md §4）。
    // EffectModules.refreshLevelAsOverrides が毎回全消去→再構築し、あわせて coresOverride に
    // **ホストのコア数**を写す。この2つで shared/rules の instLevels が合体状態のレベル表
    // （CardData.braveLevels）を返し、currentLevel がホストのコア数で正しいレベルを出す。
    // ⚠️ ここを素の levels のままにすると、合体中のブレイヴはコア0なので **Lv0 になり、
    // 【合体中】効果が無言で発火しない**（TURN_EFFECT_SOURCES.md §3.3 と同型の事故）
    braveComposite?: { cost: number; colors: Color[]; symbols: SymbolMark[]; symbolEntries?: { braveInstanceId: string; symbol: SymbolMark }[]; grantedColors: Color[] }
    // **合体しているブレイヴがホストへ足すぶん**（docs/design/BRAVE.md §3）。
    // EffectModules.refreshLevelAsOverrides が毎回全消去→再構築する（他の継続上書きと同じ扱い）。
    // ここに入るのは**レベルに依らない値だけ**：コスト・色・シンボル。
    // 「合体時BP+」はホストのコア数で変わる（合体状態のレベル表を引く）ので**ここには入れない**。
    // BP は shared/rules.ts の effectiveBp が board から実体を引いてその場で足す
    braveRefs?: { slot: "left" | "right" | "single"; instanceId: string }[]
    // **合体しているブレイヴへの参照**（ホスト側に載る。docs/design/BRAVE.md §2.3）。実体は field.combinedBraves にあり、
    // ここは instanceId で指すだけ。通常のブレイヴは slot:"single" の1本。異魔神ブレイヴ（1枚がスピリット2体に合体）は
    // **実体1つ・参照2本**になるので、入れ子（host.braves）にせず参照方式にしてある（§11.2）
    tenshin?: { bp: number; until: "turn" | "battle"; noRefresh?: true }
    // 【転神】中の創界神ネクサスに載る印（docs/design/SAGA_BRAVE.md §3）。field.grandwalkers に置いたまま、
    // 戦う処理（shared/rules/tenshin.ts）だけから読む。ターンの終わり・バトルの終わり（until:"battle"）・離脱で消す
}

export type BounceRedirectThen = {
    pid: PlayerId
    sourceInstanceId: string
    sourceCardId: string
    effectId: string
    action: EffectAction
}

// kind は「何を待っているか」。destroy・vanish（維持コア割れ）はトラッシュ、return は to の場所へ移る。
// byOpponent：vanish は相手の効果で消滅した（byOpponentVanishOnly が読む）、return は相手の効果で戻される
export type WaitingState =
    // 待機の出来事の id。同時に待機に入ったカードで共通（同時破壊は destroyGroup.id）。対象に取れるかの判定に使う（PENDING_STATE §3 C2）
    // context：その破壊の発生源など（「フィールドに残る」の判定と、破壊時効果の条件が読む）。
    // skipRevive：「フィールドに残る」を見ない（復活を断った後の破壊）。
    // burstInfo：破壊後バースト用に、破壊直前（まだ場にいてコアも乗っている時点）で確定させた値。トラッシュ行きの確定で読む
    | { kind: "destroy"; event: string; byOpponentSpirit?: { families: string[] }; context?: DestroyContext; skipRevive?: true; burstInfo?: DestroyBurstInfo; effectId?: string; derived?: DerivedDestroy; nexus?: DerivedNexusDestroy; soulCoreAtLeave?: true; burstTrackId?: string; byOpponentBurst?: true; firedOpponentLeaveTrigger?: true; kourinLeaveDone?: true; leaveCause?: LeaveCause; redirectToHand?: { sourceCardId: string }; redirectToDeckBottom?: true; burstEffectDeniedFor?: PlayerId | "both" } // soulCoreAtLeave＝待機に入る時点で[ソウルコア]が置かれていた（BS31-021-1。列の action に写して if の selfHasSoulCore だけが読む。instanceHasSoulCore は変えない。#1138）。firedOpponentLeaveTrigger＝待機中に相手起因の破壊時効果を発揮した（SD34-011 Lv2）。kourinLeaveDone＝離れる直前の煌臨元召喚（KOURIN.md §5）を済ませた印。redirectToHand＝待機中の行き先を手札へ変える（F3435-24・BSC35-XXA01）。redirectToDeckBottom＝破壊した側の継続効果でトラッシュのかわりにデッキの下へ戻す（F5054-10・SD52-012）。burstEffectDeniedFor＝denyBurstEffect で待機に入った印（CB12-018）
    | { kind: "vanish"; event: string; byOpponentSpirit?: { families: string[] }; byOpponent?: true; vanishTo?: "excluded"; burstInfo?: DestroyBurstInfo; effectId?: string; derived?: DerivedDestroy; coreRemoval?: { actorPid: PlayerId; srcType?: CardType; extraSourceTypes?: CardType[]; usedVia?: string; sourceInstanceId?: string; sourceCardId?: string; sourceFamilies?: string[] }; ownerAction?: true; byAwaken?: true; levelAtVanish?: number; soulCoreAtLeave?: true; burstTrackId?: string; byOpponentBurst?: true; firedOpponentLeaveTrigger?: true; kourinLeaveDone?: true; leaveCause?: LeaveCause; redirectToHand?: { sourceCardId: string }; burstEffectDeniedFor?: PlayerId | "both" } // levelAtVanish＝取り除き直前のLv。消滅待機の解決は直前のLvで行う（PENDING_STATE §1）。firedOpponentLeaveTrigger＝待機中に相手起因の消滅時効果を発揮した（SD34-011 Lv2）。burstEffectDeniedFor＝denyBurstEffect で消滅待機に入った印（CB12-018）
    // resolving＝誘発の列を始めた（flushBounces が付ける）。列が選択待ちで止まっている間に flushBounces がもう一度呼ばれても、列を始め直さない
    // rank：効果の中で控えた「移す順番」（好きな順にデッキへ戻す）。出口で流すときに order へ戻す
    | { kind: "return"; event: string; byOpponentSpirit?: { families: string[] }; to: "hand" | "deckTop" | "deckBottom" | "burst" | "tegamoto" | "excluded" | "trash"; byOpponent?: true; byOpponentBurst?: true; sourcePid?: PlayerId; sourceType?: CardType; extraSourceTypes?: CardType[]; sourceInstanceId?: string; sourceCardId?: string; sourceEffectDefId?: string; braveCantRemain?: true; suppressLeaveEffects?: true; negatedDuringMark?: true; coresToTrash?: true | number; coresToTrashSoul?: boolean; resolving?: true; rank?: number; bounceRedirect?: true; bounceRedirectAsked?: true; bounceOrderChooser?: PlayerId; redirectThen?: BounceRedirectThen; orderAfterTriggers?: true; orderChooser?: PlayerId; skipDeckOrderPick?: true; kourinLeaveDone?: true; depleted?: true; stayDeferred?: true; stayDeferredTo?: "hand" | "deckTop" | "deckBottom" | "tegamoto"; tenseiLeftQueued?: true } // bounceRedirect＝手札行きがデッキの上/下/除外へ振り替わった（順番選択と、合体ブレイヴの行き先を手札のままにする判定が読む）。bounceRedirectAsked＝任意の振り替え確認を済ませた印（断った後に聞き直さない）。bounceOrderChooser＝振り替え分の順番を選ぶ人（戻す効果の使用者）。redirectThen＝reviveOnReturnRedirect が行き先を変えた後に実行する付随効果（F51-24・BS51-063-1）。orderAfterTriggers＝待機時誘発の解決後に orderChooser が戻す順番を選ぶ（Q29480）。skipDeckOrderPick＝戻す順を既にまとめて決定済みなので煌臨元込みの個別順番選択を挟まない（BS43-X04）。coresToTrash＝手札に戻ったときにコアすべてを持ち主のトラッシュへ送る（SD32-X01-1）。depleted＝戻す待機中に維持コア割れで消滅した印（Q1120・Q1123・CB02_PARTS 決まったこと #1）。suppressLeaveEffects＝この戻しで戻るスピリット自身の効果を発揮させない（F49-16・BS49-RV004）。negatedDuringMark＝negateOpponentEffectsDuringResolve 中に待機へ入った印（解除後の flushBounces で非任意の残る効果を再判定する。Q17164）。stayDeferred＝相手の「フィールドを離れるとき」（opponentSpiritLeftField）が集まりうるので、非任意の「残る」を markBounce で即適用せず誘発の列へ遅らせた印（F3435-32・Q18281）。stayDeferredTo は遅らせる前の行き先（alsoOnReturn の範囲は mark 時点の行き先で見る）。tenseiLeftQueued＝BS52-X05-1 の手札提示を戻りの誘発の列へ集めた印（移動後に二度提示しない）

// 効果の中で待機に入った破壊・消滅が、効果の出口（derivedSettle）で列を集めるために持つ控え。effectId は出口で集めたら消す
export type DerivedDestroy = {
    context?: DestroyContext
    options?: { skipRevive?: true; allowSuspend?: true; suppressOnDestroy?: true; includeFushi?: boolean }
    wasAttacker: boolean
    bySpiritEffect: boolean
    byOpponentEffect: boolean
    sourceInstanceId?: string
    byKagemushaEffect?: true
    // 同時破壊で持ち主が選んだ「戻す体」（destroyGroup.pickMany）。出口で合わせて復活判定に渡す
    pickMany?: Record<string, string[]>
}

// ネクサスの破壊が、効果の出口で列を集めるために持つ控え（after＝破壊した側の「破壊したとき〜」）
// suppressOwnEffects＝DestroyContext の印の引き継ぎ（F13③。立っているときは破壊されたネクサス自身を発生源とする項目と「フィールドに残す」項目を出さない）
export type NexusDestroyerInfo = { pid: PlayerId; sourceType: CardType; families: string[] }
export type DerivedNexusDestroy = { byOpponentEffect: boolean; effectActorPid?: PlayerId; after?: { actorPid: PlayerId; action: EffectAction }; suppressOwnEffects?: true; destroyer?: NexusDestroyerInfo }

export type DestroyBurstInfo = { byOpponentEffect: boolean; bp: number; sourceType?: CardType; extraSourceTypes?: CardType[]; forbiddenBy?: PlayerId }
