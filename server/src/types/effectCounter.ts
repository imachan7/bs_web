// 効果の量に使う数え方 EffectCounter（「〜1体につき」「〜の数」）
import type { CardPick } from "./effectAction";
import type { GrandwalkerPick } from "./grandwalkerAction";
import { TargetFilter } from "./targetFilter";
import { Color, FamilyFilter, Keyword, ResolvedTargetFilter, SymbolMark } from "../type";

// 効果の実行内容。EffectModules のアクションハンドラと 1:1 で対応する。
// 新しい効果を足すときは「ここに型を追加」→「ハンドラを追加」の2手で完結する。
export type EffectCounter =
    | "readyEnemies" // 相手フィールドの回復状態スピリット数
    | "ownAttacksThisTurn" // 自分のターンならこのターンのアタック回数（state.attacksThisTurn）、相手のターンなら0
    | "exhaustedEnemies" // 相手フィールドの疲労状態スピリット数
    | "opponentHand" // 相手の手札枚数
    | { opponentHandCards: CardPick } // 相手の手札のうち pick に合う枚数。内容を見た効果（peekOpponentHand count:"all"）の続きでだけ使う
    | "ownHandPlusTegamoto" // 自分の手札と手元のカードの合計枚数（opponentHandPlusTegamoto の自分版。BS50-041・043「相手と同じか少ない」は { minus: ["ownHandPlusTegamoto", "opponentHandPlusTegamoto"] } の atMost: 0 で書く）
    | "opponentHandPlusTegamoto" // 相手の手札と手元のカードの合計枚数（BS24-112「手札にある/手元に置いてあるカードが合計5枚以上」）
    | "opponentTegamoto" // 相手の手元にあるカードの枚数（BS45-X03）
    | "ownTegamotoFaceDown" // 自分の手元にある裏向きのカードの枚数（BS48-025・026）
    | "ownSpiritsCostTotal" // 自分のスピリット/アルティメットの印刷コストの合計（合体中のブレイヴは含まない）
    | { ownFieldCostTotal: TargetFilter } // 絞り込みに合う自分のスピリット/アルティメットの今のコスト合計（Q5587）
    | "ownHand" // 自分の手札枚数（IfCond count「自分の手札が4枚以下なら」。26RBS01-107 ほか）
    | "ownDeck" // 自分のデッキの残枚数（state.players[owner].deck.length。CB08-010・CB08-X02）
    | "ownSetBursts" // 自分のセットしているバーストの枚数（0 か 1。召喚条件「自分のバーストがセットされている」用。BS38-049）
    | "topKourinOriginCost" // このスピリット（self）の1番上の煌臨元カードのコスト（無ければ0。G46-22・BS46-X05）
    | "lastDestroyedChimei" // 直前に破壊したカードの【地鳴】で指定された枚数（効果で増えたぶん込み。26RBS01-125）
    | "opponentCoresTotal" // 相手のフィールド・リザーブ・トラッシュのコアの合計（ownCoresTotal の相手版）
    | { div: [EffectCounter, number] } // 1つ目 ÷ 2つ目（切り捨て）。「◯2体につき1体」（26RDB01-052）
    | { plus: [EffectCounter, number | EffectCounter] } // 1つ目 + 定数（または2つ目のカウンタ。BS17-075 の総コア＋ライフ）。「置くコアを+1個する」のように基本量に数えた量を足す形（count=1 と組む。26RBS01-028）
    | { minus: [EffectCounter, EffectCounter] } // 1つ目 − 2つ目（負なら0）。「〜と同じ数になるように」
    | "bothNexusColors" // お互いのフィールドのネクサスの色の種類数（重複を除く）
    | "ownOtherSpirits" // self以外の自分フィールドのスピリット数
    | "ownReserve" // 自分のリザーブのコア数
    | "keishoExcludedCount" // 直近の召喚の《継召》で除外した枚数（26系「この継召でN枚以上除外していたなら」。召喚時効果の解決中に読む前提）
    | "opponentUnderCardsTotal" // 相手のスピリット/アルティメットすべての下にあるカードの合計枚数（BS27。「3枚につき」は div と組む）
    | "opponentReserve" // 相手のリザーブのコア数
    | "selfBp" // このスピリット（self）自身の実効BP（selfがnullなら0。26RBS02-012「このスピリットのBP10000につき」は div と組む）
    | { keishoExcludedFamily: string[] } // 直近の《継召》で除外したカードのうち、系統のどれかが配列に含まれる枚数（カードデータの静的な系統で判定。26RBS03-X01「系統：「紅雲」/「煉翼」を持つカードのEXシンボル1つにつき」。EXシンボル持ちはシンボル1つなので枚数＝EXシンボル数）
    | "ownNexuses" // 自分のネクサス数
    | "ownAllFieldCards" // 自分のフィールドにあるカードの総枚数（FCB08-24・Q13642。煌臨元・セット中バースト除く）
    | "bothAllFieldCards" // お互いのフィールドにあるカードの総枚数（FCB08-24・Q13658。煌臨元・セット中バースト除く）
    | "restedEnemyNexuses" // 持ち主から見た相手フィールドの疲労状態のネクサス数（BS09-080エグゾーストネクサス）
    | "ownRestedNexuses" // 自分の疲労状態のネクサス数（【強襲】がネクサスを疲労させるため。BS07ネクサスアタック）
    | "allNexuses" // 両者のネクサス数の合計
    | "ownExhausted" // 自分の疲労スピリット数
    | "allExhausted" // 両陣営の疲労スピリット数の合計（ownExhausted + exhaustedEnemies。BS05大甲帝デスタウロス）
    | "selfCoresAtDestruction" // 破壊時点でこのスピリット上に置かれていたコア数（destroySpiritが破壊直前に記録。漆黒鳥ヤタグロス）
    | "lastBattleDestroyedCores" // 直前のバトル解決でBP比較により破壊されたブロッカーが持っていたコア数（GameEngine.resolveBattleが記録、次のバトル解決の冒頭でリセット。魔界七将デストロード）
    | "ownTrashCores" // 自分のトラッシュに置かれているコア数（PlayerState.trashCores。P18-06）
    | "opponentTrashCores" // 相手のトラッシュに置かれているコア数（PlayerState.trashCores。BS04吸血鬼ダンピール）
    | "opponentTrashCards" // 相手のトラッシュにあるカードの枚数（PlayerState.trashCards.length）
    | { opponentTrashCards: CardPick } // 相手のトラッシュで pick に合うカードの枚数（BSC32-029）
    | "selfLevel" // このスピリット（self）自身の現在のLv（selfがnullなら0。BS09-018暗空の勇者皇ザンバ：「このスピリットのLvと同じ個数」）
    | "selfCost" // このスピリット（self）自身のコスト（instBaseCost＝合体中はホストとブレイヴの合計。selfがnullなら0。BS21-054）
    | "ownCoresTotal" // 自分のフィールド（合体中ブレイヴを含む）・リザーブ・トラッシュのコアの合計
    | "ownFieldCores" // 自分のフィールド（スピリット/アルティメット/通常ネクサス/合体中ブレイヴ。創界神・創界石は除外）のコア合計（BS55-TX02(B)）
    | "ownReserveBattlerCores" // 自分のリザーブ＋自分のスピリット＋自分のアルティメットのコア合計（ネクサス・合体中ブレイヴ・トラッシュ・ライフは含まない。BS33-029-2。除外したソウルコアを含める形は { plus: ["ownReserveBattlerCores", 1] } とデータ側で足す）
    | "lastCost" // 直前に動いたカードの印刷コストの合計
    | { lastCost: { kinds: ("spirit" | "ultimate")[] } } // 直前に動いたカードのうち種別が合うものだけのコスト合計（場を離れたときのコスト。スピリット状態のブレイヴはスピリットとして数える＝matchesTarget の kinds と同じ読み。BS31-113）
    | "lastTargetCount" // 直前に記録した個体（recordTargets）の数。exhaustOwnNexuses が実際に疲労させたネクサスの数（26RBS02-073）
    | "lastDestroyedCount" // 直前の destroy（まとめて破壊する経路）で実際に破壊できた体数。0体なら0（logic/record.ts。復活して残った個体は数えない）
    | "lastDestroyedSymbols" // 直前の destroy（まとめて破壊する経路）で実際に破壊できた個体のシンボル数合計（合体ブレイヴ・究極シンボル込み。BS34-X06-2）
    | "lastDestroyedLevel" // 直前の destroy（まとめて破壊する経路）で実際に破壊できた個体の破壊直前のLv合計（BS38-069-1）
    | "lastMoved" // 直前に動いたカードの枚数（logic/record.ts）
    | { lastMoved: CardPick } // 直前に動いたカード（lastMovedOf）のうち pick に合う枚数（W49-24。BS49-032-1）
    | "lastSummonedCount" // 直前にこの効果で召喚したスピリットの体数（同時召喚は全員。logic/record.ts の lastSummoned。C-16）
    | "lastNexusCost" // 直前に破壊した自分のネクサスの印刷コスト（26RSD06-013「破壊したネクサスのコスト1につき」。lastCost は続く破壊で lastMoved が書き換わるので別に持つ）
    | "lastDrawn" // 直前のドローで引いた枚数（logic/record.ts。26RBS02-X17「ドローしたカード1枚につき」）
    | "lastCores" // 直前の removeCores が取り除いたコアの数（logic/record.ts）
    | "lastPlacedCores" // 直前の placeCores が実際に置いたコアの数（logic/record.ts。「〜に置ける。そうしたとき、〜」に使う）
    | { lastPlacedCores: ResolvedTargetFilter } // 直前の placeCores で ResolvedTargetFilter に合う置き先（複数体なら合算）に実際に置いたコアの数（F54B-1・BS54-006）
    | "lastGrandwalkerCores" // 直前の placeGrandwalkerCores／takeGrandwalkerCores が実際に動かしたコアの数（logic/record.ts）
    | { grandwalkers: GrandwalkerPick; distinctByName?: true } // 条件に合う創界神ネクサスの数（matchingGrandwalkers。distinctByName:true はカード名の種類数。BSC32-040）
    | { grandwalkerCores: GrandwalkerPick } // 条件に合う創界神ネクサス上のコアの合計数（G46-2・BS46-010）
    | "lastEmptiedSpirits" // 直前の removeCores の解決でコアが0個になった体数（logic/record.ts）
    | { lastTargetBp: true } // 直前に指定（designate）した個体の今の BP。bp の amountCounter として置くとき、指定した個体の instanceId を { bpOfInstance } に束縛し直す（timedEffect の target:"self"）
    | { ownAttackerBp: TargetFilter } // アタック中の自分の個体で filter に合うものがあればその実効BP、なければ0（CB08-076）
    | "imajinPartnerBp" // 異魔神ブレイヴのもう片方の枠に合体しているスピリットの今の実効 BP（PB16-DD01 光魔神。timedEffect の target:"self" で { bpOfInstance } に束縛し直す）
    | { bpOfInstance: string } // 指定した個体の今の実効 BP（計算のたびに数え直す。場を離れたら 0）。AuraCounter と同じ
    | "lastBp" // 直前に疲労させた個体の実効BP（logic/record.ts）
    | "burstEventCount" // opponentHandAdded のバースト：増えた枚数。宣言に載せて運び、適用の直前に count へ書き換える（withBurstEventCount）ので、数える側は読まない
    | "fieldEventCount" // fieldEvent の eventCount（opponentHandAdded の増えた枚数など）。適用の直前に count へ掛け合わせて書き換える（withFieldEventCount）ので、数える側は読まない
    | "burstEventCost" // BS15共通器：GameState.burstEventCost（同時破壊では対話で発動者が1値を選ぶ／非対話は最大値）。未設定なら0（BS15-084爆砕轟神掌／BS15-X06鉄の覇王サイゴード・ゴレム）
    | "burstEventCostTotal" // バースト発動時に消滅/破壊された自分のスピリットすべてのコスト合計（合体ブレイヴ込み、場に残したブレイヴは除く）。宣言記録の members から適用直前に count へ書き換える（withBurstDestroyed）。未束縛なら0（BS47-RV006爆砕轟神掌）
    | "selfCores" // このスピリット（self）自身の上に置かれているコア数（selfがnullなら0。BS13-020ブッシュベイベ：「このスピリット上のコア1個につき」）
    | "selfSymbols" // このスピリット（self）自身が持つシンボル数（instanceSymbolCount。selfがnullなら0。BS05碧緑の竜使いグリューン：「このスピリットのシンボルと同じ数」）
    | "targetSameFamilyOwn" // 対象スピリットと系統を1つ以上共有する自分のスピリットの数（**対象自身も数える**。
    // 効果文が「このスピリット以外の」と書いていないため。SD02-015 フレンドリーパワー）。
    // targetSymbols と同じく、対象を選んだ後に logic/counted.ts が数える（countEffectCounter には来ない）
    | "targetSymbols" // **対象スピリット自身**（timedEffect の bp が解決するtargetInstanceId等）が持つシンボル数。selfSymbolsと異なりself（発生源）ではなく対象基準。マジックはself=nullのためselfSymbolsが使えない場合に使う（対象を選んだ後に logic/counted.ts が数える。BS06サベージパワー）
    | "targetBofuCount" // 対象自身が持つ【暴風】の指定数（bofuCountFor）
    | "lastFunsaiTotal" // 直前の【粉砕】で破棄した総枚数（GameState.lastFunsai。次のアタック宣言でリセット。BS03巨人王ランドルフ）
    | "lastFunsaiSpirits" // 直前の【粉砕】で破棄したカードのうちスピリットカードの枚数（GameState.lastFunsai。BS04二刀流のアムブローズ）
    | "lastMilledMagic" // 直前のデッキ破棄（GameState.lastDeckMill）で破棄したカードのうちマジックカードの枚数（BS24-084「この効果でマジックカードが破棄されるたび」）
    | { lastMilled: CardPick } // 直前のデッキ破棄（GameState.lastDeckMill）で破棄したカードのうち pick に合う枚数（F7。BS31-019-2）
    | "lastMilledCost" // C15B-7（CB15-056）：直前のデッキ破棄（GameState.lastDeckMill）で破棄したカードの印刷コスト合計（0枚なら0）
    | { revealed: CardPick } // オープン中（state.revealedCards）のカードのうち pick に合う枚数（【砲撃】BS37-X01）
    | "ownCombinedSpirits" // 自分のフィールドの合体スピリット数（braveRefsを持つホストの数。instIsCombinedで判定。BS10-029木星神龍ノブナガード・ゼウシスLv2-3＝「自分の合体スピリット1体につき」）
    | "ownBraveSpirits" // 自分のフィールドで**スピリット状態のブレイヴ**数（card.type==="brave"かつfield.spiritsにいる個体。合体中はfield.combinedBravesなので対象外。BS12-004ドラゴン・フェゼント：「自分のスピリット状態のブレイヴ1体につき」）
    | "ownCombinedBraves" // 自分の合体スピリットに合体しているブレイヴの合計数（braveRefs の長さの総和。スピリット状態のブレイヴは数えない）
    | { ownBraves: { symbolCount?: number; family?: FamilyFilter; color?: Color; onlyColor?: Color; sagaOnly?: true; nameContains?: string } } // 自分のブレイヴすべて（スピリット状態＋合体中。合体先がスピリットでもアルティメットでも創界神ネクサスでも数える＝Q22643・Q5123・Q5124）。symbolCount はブレイヴ個体自身の実効シンボル数との完全一致（ホストのシンボルは含まない）。family はブレイヴの系統の絞り（BS29-066・012）。color はブレイヴ個体自身の色（合体先の色は含まない＝FCB08-25・CB08-X05 Q13646）。onlyColor はブレイヴ個体自身がその1色だけのもの（2色は数えない。WSB-1）。sagaOnly は神話ブレイヴ（braveKind: "saga"）だけ（系統「神話」では決めない。Q29236）。nameContains はカード名部分一致（CB13-075）
    | "ownLife" // 自分のライフのコア数（player.life）。BS13-061戴冠する活火山Lv2：「自分のライフのコア1個につき」
    | "ownCount" // 自分のカウント数（logic/count.ts の countOf。転醒編。TENSEI.md §5）
    | "opponentLife" // 相手のライフのコア数（発生源の持ち主から見て）
    | "selfBraveCount" // このスピリット（self）に合体しているブレイヴの数（countSelfBraves。合体中ブレイヴが self ならホストで数える。BS13-X01光龍騎神サジット・アポロドラゴン【合体中】Lv3：「このスピリットのブレイヴ1つにつき」）
    | { selfBraveCount: { nameContains: string } } // このスピリット（self）に合体しているブレイヴのうち、カード名に nameContains を含むものの数（countSelfBraves。F0911-16・CB09-051・CB09-X04）
    | "battlingOpponentCombinedSymbols" // 器YC：selfが参加している現在のバトルの相手側（state.battle.attacker/blockerInstanceId）が**合体スピリットのときだけ**そのシンボル数（instanceSymbolCount）、合体していない相手や非バトル中は0（BS12-036星犬ポメラン：「バトルしている相手の合体スピリットのシンボル1つにつき」）
    | "battlingOpponentSymbols" // battlingOpponentCombinedSymbolsの合体限定を外した版：selfが参加している現在のバトルの相手側のシンボル数（instanceSymbolCount）。合体していなくても数える。非バトル中は0（BS13-056ホーク・ブレイカー【合体時】：「バトルしている相手のスピリットのシンボル1つにつき」）
    | "blockerCost" // 現在のバトルのブロッカーのコスト。ブロッカーがフィールドにいなければ0（PX13）
    | "attackerCost" // 現在のバトルのアタッカーのコスト。アタッカーがフィールドにいなければ0（BS38-047-1。F18）
    | { lastVanished: TargetFilter & { hadSoulCore?: boolean } } // 直前の removeCores で消滅待機になった個体のうち絞り込みに合う数（「この効果で消滅したアルティメット1体につき」。今の状態で絞る。hadSoulCore は消滅時点の待機控え waiting.soulCoreAtLeave で判定。BSC20-X02-1）
    | { opponentSpirits: TargetFilter } // 絞り込みに合う相手のスピリットの数
    | { ownTrashDistinctNames: CardPick } // 自分のトラッシュで pick に合うカードの、カード名の種類数（「［2］」は元の名前・両面カードは表の名前。CB15-X01 Q14532）
    | { ownTrashCards: CardPick } // 自分のトラッシュで pick に合うカードの枚数（26系「自分のトラッシュに系統：「瞳剣」を持つマジックカードが2枚以上あるなら」）
    | { ownTegamotoCards: CardPick } // 自分の手元で pick に合うカードの枚数（ownTrashCards の手元版。「自分の手元のアクセルを持つスピリットカード1枚につき」BS37-015・020。#1514）
    | { opponentTegamotoCards: CardPick } // 相手の手元で pick に合うカードの枚数（ownTegamotoCards の相手版。BS48-033）
    | { ownFieldMagics: CardPick } // 自分のフィールドに残っているマジック（field.magics）で pick に合う枚数（「【歌】を持つマジックカードが自分のフィールドにあるとき」。BSC18-025-3）
    | { ownCardsWithColor: { zones: ("field" | "trash")[]; color: Color } } // 自分の指定領域のカードのうち、指定色を1色でも含む枚数（ownCardsOnlyColor と同じ集め方。多色も数える。BS50-X01の【闇界放】の条件）
    | { ownFieldName: string } // 自分のフィールドにある指定カード名（完全一致）の枚数（種別を問わず・fieldCountAsName 込み。AuraCounter と共有判定 countOwnFieldByName。F0911-12・CB09-042/043）
    | { waitingEventSubjects: true | string[]; vanished?: true } // 同時に破壊／消滅した対象（eventTargetIds）のうち、解決時点でまだ破壊待機中の個数（vanished:true なら消滅した個数）。bindEventTargets が true を配列へ束縛し、mergeKey 統合時に widenEventTargets が配列を広げる（BS32-046-1）
    | { ownFieldCards: TargetFilter } // 絞り込みに合う自分のスピリットとネクサスの数
    | { ownSpirits: TargetFilter } // 絞り込みに合う自分のスピリットの数（declare の then の中なら declared を書ける）
    | { ownNexuses: TargetFilter } // 絞り込みに合う自分のネクサスの数（CB05-027-2「緑1色/紫1色のネクサス」等。付与色込みの instColors を matchesTarget で判定）
    | { opponentNexuses: TargetFilter } // 絞り込みに合う相手のネクサス（創界神・創界石含む）の数（F55A-9・BS55-012・BS55-027。付与色込みの instColors を matchesTarget で判定）
    | { distinctNameSpirits: TargetFilter } // 両方の場のスピリットのうち、絞り込みに合うもののカード名の種類数（同名は場をまたいでも1種類）。持ち主の書かれていない範囲は両陣営（CONFIRMED_RULES 88行）
    | { ownDistinctNameSpirits: TargetFilter } // 自分の場のスピリットのうち、絞り込みに合うもののカード名の種類数（同名は1種類。BS38-012-2）
    | { ownFamily: string | string[] } // 配列＝いずれかの系統でOR（BS10-X02双魚賊神ピスケガレオン：「光導」/「星魂」）
    | { ownNameIncludes: string }
    | { anyNameIncludes: string } // 両陣営のフィールドでカード名にこの文字列を含むスピリット数（ownNameIncludesの両陣営版。BS06アルカナナイト・ヘクス：修飾なしの「スピリット」）
    | { ownColor: Color } // 自分のフィールドの指定色スピリット数
    | { ownColorPairs: [Color, Color] } // 自分の指定2色のスピリットを重複なく1体ずつ組にした最大組数（多色1体は片方にのみ使用：Q8647。F55A-20・BS55-037）
    | { ownColorSymbols: SymbolMark } // 自分のフィールドの指定色シンボルの合計数（BS04機動要塞キャッスル・ゴレム＝青シンボル）。**スピリットとネクサスの両方**を数える（2026-08-20 修正。以前はスピリットだけを見ていた）。数え方は shared/rules.countSymbols に一本化してあり、symbolFix による固定・バウンス待機の除外・「◯色としても扱う」で得た色も見る。"ultimate" を書くと究極シンボルを数える（色には数えず、色シンボルは究極に数えない。BS29の【連鎖】）
    | { ownKeyword: Keyword | Keyword[] } // 自分のフィールドで指定キーワードを持つスピリット数（静的・一時付与・継続付与すべて考慮。spiritHasKeywordで判定。BS05双剣虎ジェン・フー：【神速】持ち1体につき）
    | { ownNexusColor: Color } // 自分のフィールドの指定色ネクサス数（BS03武器コレクターのゴドフリー：青のネクサス1つにつき）
    | { ownNexusNameIncludes: string } // 自分のフィールドで、カード名に指定文字列を含むネクサス数（同名重複もそのまま数える。ownNexusNameKindsAtLeastの「種類数」とは別軸。BS13-045巨人船長イアソンLv2：「カード名に「古代戦艦」と入っている自分のネクサス1つにつき」）
    | { enemyCost: { max?: number; min?: number } } // 持ち主から見た相手フィールドの、コスト条件を満たすスピリット数（instMatchesCostFilterで判定＝付与コストも見る。BS07バジリザード：コスト3以下の相手1体につき）
    | "opponentFieldColors" // 持ち主から見た相手フィールド（スピリット+ネクサス）の色の種類数（重複除く。多色は複数色、合体中ブレイヴの色も数える。shared/rules.opponentFieldColorCount。BS15共通器）
    | "opponentFieldSymbols" // 相手フィールドのシンボル合計数（ownFieldSymbolUnits(state.players[opp]).length。CB15-036）
    | "opponentFieldColorsWithUltimates" // 相手フィールドのスピリット/アルティメット/ネクサスの色の種類数（重複除く。BS32-026）
    | "opponentFieldSpiritColors" // opponentFieldColorsのスピリット限定版（ネクサスを含めない。BS15共通器）
    | "ownFieldSpiritColors" // 自分のフィールドのスピリットの色の種類数（重複除く。多色1体は色の数だけ数える。ネクサスは含めない。fieldColorCount を自分側で使う）
    | "ownMonoColorSpiritDistinctColors" // G46-30（BS46-XX01）：色が異なる自分の色1色のスピリットの数（多色スピリットは除外し、単色スピリットが持つ色の種類数を数える）
    | "ownSymbolColors" // 自分のフィールドのシンボルから作れる異なる色の最大数（1シンボル1色・究極シンボル除外。ownSymbolColorCount。Q26613・Q16780・Q16781）
    | "ownDistinctTeamSpirits" // チーム名が異なる自分のスピリット数（チーム無しは除外・2チーム持ちは二部マッチングで最大化。ownDistinctTeamSpiritCount。BSC23-039-2・Q11846）
    | { ownSpiritSymbolColors: FamilyFilter } // 系統で絞った自分のスピリットのシンボルの色数（BS34-009-2）
    | "boundCount" // sequence.bindCount で解決開始時に1回だけ数えた値を展開する印（BS34-009-2）
    | "lastBattleDestroyedBp" // 直前のバトルで破壊されたスピリットの破壊直前の実効BP（記録が無ければ0）
    | "lastBattleDestroyedCost" // 直前のバトルで破壊されたスピリットのコスト
    | "lastBattleBlockerTrashCost" // このバトルでブロックした相手のスピリット（スピリットカードのみ）のうち、
    // バトル終了時点で防御側のトラッシュにあるカードの印刷コストの合計（26系【地鳴】の減算用。
    // resolveBattle が onBattleEnd 発火の直前に記録し、次のバトル解決の冒頭でリセット。
    // トラッシュ内の同名カードは区別しない簡略化）
    | { const: number } // 定数（減算算術の被減数に使う。【地鳴：N】のN）
    | "selfBofuCount"
    | "uTriggerHits" // 【Uトリガー】の中でヒットした札の枚数（uTriggerStart が action.count に書き換えて運ぶ）
    | "eventSubjectCost" // 出来事の主体（破壊されたスピリット）の場を離れる直前のコスト。適用の直前に eventInfo.costs[0] で discard の count へ書き換える（withEventSubjectCost。P14-06）
    | "openedCostTotal" // その【フレンド】【増食】の解決でオープンしたカードの印刷コスト合計（Q5919：3と4なら7）。適用の直前に eventInfo.openedCostTotal で count／filter の maxCostAsOpenedTotal へ書き換える（withOpenedCostTotal。#1567）
    | "lifeReducedThisEvent" // そのライフ減少の出来事で減ったライフの数。適用の直前に eventInfo.lifeReduced で count へ書き換える（withLifeReducedCount。draw＝BS24-090・placeCores＝LM16-05-2）
    | "coresGainedThisEvent" // そのボイドからのコア増加の出来事で増えたコアの数。適用の直前に増えた数で count へ書き換える（withCoresGainedCount。BS33-020）
    | "uTriggerHitCardCost" // 【Uトリガー】の中でヒットした札の印刷コストの合計（uTriggerHitEffects が action.count に書き換えて運ぶ。「コスト1につき」BS24-058）
    | "uTriggerAttackerCost" // 【トリガーカウンター】の中でUトリガーを発揮したアルティメットのコスト（withCounterHitCost が action.count に書き換えて運ぶ。「コスト1につき」BS39-RV020）
    | { kidoBurstRemovedOpponentSpirits: true | string } // 起導で発動したバースト効果で消滅/破壊が確定した相手スピリット数（true は起導の入口で trackId 文字列へ束縛して運ぶ。BSC21-X01-2）
    | "destroyedThisBattle" // このバトル中に自分の効果または自分のBP比べで破壊され実際にトラッシュへ置かれたスピリット/アルティメットの総数（BattleState.destroyedBattlersBy。BS39-X01【炎走破】）
    | { selfKourinOrigins: CardPick } // このスピリット/アルティメット（self）の煌臨元カードのうち pick に合う枚数（F8。絞り込み無しは {}。self が null なら 0）
    | { allFieldKourinOrigins: CardPick } // 両陣営すべてのスピリット/アルティメットの煌臨元カードのうち pick に合う総枚数（FCB06-15。Q13404）
