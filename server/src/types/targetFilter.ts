// 対象選択の絞り込み軸 TargetFilter（どのアクションの filter にも書ける共通の軸）
import { Color, FamilyFilter, EffectCounter, TriggerEvent, Keyword, SymbolMark } from "../type"

// ---- 対象選択の絞り込み軸（TargetFilter） ----
//
// 従来は destroy.maxBp / exhaust.levelFilter / refresh.colorFilter … のように、
// **同じ軸がアクションごとに個別フィールドとして後付けされていた**
// （BS01〜BS04 で計28個。全アクションフィールド117個の23%）。
// 新しいアクションはこの型を `filter` に持たせるだけでよく、エンジン改修なしで軸を組み合わせられる。
//
// 既存アクションの個別フィールドは normalizeFilter() がこの型へ畳み込むため **データ移行は不要**
// （cards.json は無変更のまま。個別フィールドの削除は第2段階の別タスク）。
export interface TargetFilter {
    maxBp?: number | "selfBp" | "subjectBp" // 実効BPがこれ以下。"selfBp"=発生源の実効BP以下（BS04七龍帝の玉座Lv2）。"subjectBp"=イベント主体の実効BP以下（fieldEvent の action の filter 専用。BS20-X03鳥武神シシグイ＝「アタックしたスピリットのBP以下の相手」）
    bpIgnoresBraves?: true // maxBp と比べるとき、合体しているブレイヴの「BP+」を除いた BP で見る（BS41-X01-2）。上限は maxBp に書く（上限を引き上げる効果がそのまま掛かる）
    minBp?: number | "selfBp" // 実効BPがこれ以上。"selfBp"=発生源の実効BP以上（BS05火龍王ボルケノス：BP7000以上）
    orMinBp?: number // maxBp と併用：実効BPが maxBp 以下、または orMinBp 以上（26RBS02-045「5000以下か8000以上」）
    exactBp?: "selfBp" // 発生源と実効BPが同じものだけ（BS01プテラトマホーク）
    color?: Color | Color[] // この色を持つ（多色カードはOR判定。instHasColor/cardHasColor 経由）。配列＝いずれかの色を持てばよい（OR）
    colorExclude?: Color // この色を持つものを除外（「赤のスピリット以外の」。多色でもその色を持てば除外）
    notOnlyColor?: Color // 「青以外の」＝この色1色だけのものを除外。この色を含む多色は「以外」に入る（Q5349・Q8271・Q23089）
    onlyColor?: Color | Color[] // 今の色がちょうどこの1色だけ（配列＝そのいずれか1色だけ。合体ブレイヴの色・付与された色込みの instColors で判定。BS32-056-3「赤1色」Q20554・CB05-027-2「緑1色/紫1色」）
    minColors?: number // 今の色の種類数がこれ以上（colorAs や合体ブレイヴの色込みの instColors で判定。Q16779）
    reductionColorsAtLeast?: number // 軽減シンボルの色数（6色のみ、究極シンボル等は数えない：Q22719）がこれ以上（BS34-068-2）
    reductionSymbol?: SymbolMark // カードの軽減シンボルにこのシンボル（"god" を含む）を持つ（BS52-005-2）
    colorNotIn?: Color[] // 並べた色以外の色を1つでも持つ（「指定されなかった色のスピリット」）
    declared?: "match" | "except" // declare の then の中だけで書く。解決前に color／family／cost／colorNotIn へ置き換わる（DECLARE_UNIFY §1）
    family?: FamilyFilter // 系統（配列＝いずれかでOR。付与系統も考慮）
    familyExclude?: FamilyFilter // 並べた系統をどれも持たない（付与系統も見る）
    originalFamily?: FamilyFilter // 元から持つ系統（付与された系統は見ない。配列＝いずれかでOR。Q20909「与えられた系統は数えない」）
    familyAll?: string[] // 指定した系統すべてを持つ（AND。familyのOR配列とは別軸。BS13-061戴冠する活火山Lv2：系統「地竜」と系統「竜人」両方）
    exSymbol?: Color // この色のEXシンボルを持つ（CardData.symbolEx かつ symbol にこの色。26系「黄のEXシンボルを持つ」）
    team?: string // このチームに所属するカードだけ（26系【チーム：X】。カード静的な team 配列を見る。「【レッドステラ】を持つ」参照はこの軸）
    teamExclude?: string // このチームに所属しないカードだけ（「【アブソリューツ】を持たないスピリット」。BSC28-021、#1563。familyExclude と同じ形）
    sameTeamAsSelf?: true // 発生源（合体中ブレイヴならホスト）と1つ以上同じチームに所属する個体だけ（基準がチームを持たないときは対象なし。Q20941・Q20943。BSC23-042-1・23-043-2）
    cost?: { max?: number; min?: number; in?: number[]; notIn?: number[] } // in＝いずれかのコストと一致。notIn＝付与コスト込みでどのコストも一致しない
    minPrintedCost?: number // 本来のコスト（印刷コスト。合体ブレイヴ・コスト増減・付与コストを無視）がこれ以上（BS50-RV010「本来のコストが6以下」。costIgnoringBraves とは別）
    maxPrintedCost?: number // 本来のコストがこれ以下（同上）
    printedCostIn?: number[] // 本来のコストがいずれかと一致（C16B-9・CB16-049）
    costIgnoringBraves?: number | { max?: number; min?: number } // 合体ブレイヴのコストを0として数えたコスト（instCostWithoutBraves）への絞り込み。数値＝完全一致、{max/min}＝範囲。通常の cost 軸とは独立に AND で効く（BS29-053・BS31-114。コスト0扱いはこの絞り込みの中だけで、破壊時点のコスト記録は元のまま＝Q19343・Q19344・Q25425。解決中の他の効果にも及ばない＝Q25426）
    colorNotInRevealed?: true // **データ専用の印**：revealOpponentBurst の then の中だけで書く。オープンしたカードの色が解決時に colorNotIn へ置き換わる（色は action で運ぶ。設計の原則3）。置き換え前の形を matchesTarget は読まない
    level?: number[] // currentLevel がこれに含まれる
    minLevel?: number // currentLevel がこれ以上（levelの完全一致とは別軸。BS13-023マウンテン・セイカイLv1-3：「Lv2以上の自分のスピリットすべて」）
    keyword?: Keyword | Keyword[] // 配列はOR。 指定キーワード持ち（一時付与・継続付与も考慮）
    keywordNameContains?: string // 効果名（キーワード名）にこの文字列を含む効果を持つ（BS38 F10：Q6154・Q6171・Q6173。《神速封印》等の派生名も含め、通常《封印》とは区別する）
    keywordNameExcludes?: string // 効果名（キーワード名）にこの文字列を含む効果を持たない（keywordNameContains の否定。CB09【クロックアップ】Q1199）
    vanilla?: boolean // true＝効果の記述を持たない／false＝持つ
    minSymbols?: number // シンボル数がこれ以上
    symbolCount?: number // シンボル数が**これと完全一致**（minSymbols＝以上とは別軸。「シンボル1つを持つ相手のスピリット」「シンボル2つを持つ相手の合体スピリット」。instanceSymbolCountで判定＝合体しているブレイヴのシンボルも数える。BS12初出）
    excludeSelf?: boolean // 発生源自身を対象から外す
    selfOnly?: boolean // 発生源自身だけに絞る（anyOf と組み合わせて「このスピリットか〜」を表す。CB15-037）
    kinds?: ("spirit" | "ultimate")[] // 対象にする場の個体の種別。省略時は ["spirit"]（「スピリット」と書いた効果はアルティメットに当たらない。ULTIMATE_PLAN B1）。印刷が「スピリット/アルティメット」「アルティメット」のときだけ書く
    hasSoulCore?: boolean // [ソウルコア]が置かれている(true)/置かれていない(false)（部品 B。対象選択・fieldEvent の主語・数の条件は同じ filter を通るので1か所で効く）
    receivingKeywordImmunity?: Keyword[] // 指定キーワード（【ソロパート】/【デュエットパート】等）の immunityGrant が今この個体に掛かっているものだけ（B35-5・BSC35-035）。判定は与え側の掛かり具合で見る（shared/rules/immunity.ts の receivingKeywordImmunity。個体に印は書かないので、与え側の[ソウルコア]が無くなれば外れる）。配列＝いずれかでOR
    kourin?: boolean // 【煌臨中】(true)/【煌臨中】ではない(false)（F2。判定は shared/rules/kourin.ts の instIsKourin。裏向き underCards は数えない Q1041・Q1042）
    onKourinFiredThisTurn?: boolean // このターン『このスピリットの煌臨時』効果を発揮した(true)/発揮していない(false)個体（CardInstance.onKourinFiredTurn === board.turn。LM17-02 等）
    shinkaiho?: boolean // 真界放状態/真界放していない（26系《真界放》。true=《真界放》のLv（常にLv2）に現在いる個体、false=いない個体。《真界放》マーカー自体が無いカードは常にfalse側。instInShinkaihoStateで判定。コアの内訳は問わない 2026-10-07 ユーザー裁定）
    summonedBy?: string // 召喚経路が一致するものだけ（26系「【Fチェンジ】で召喚されているか」等。CardInstance.summonedByと突合）
    summonedThisTurn?: true // このターンに召喚された個体だけ（summonedTurn === 現在のターン。26RBS02-077）
    cores?: number // 実際に置かれているコア数がこれと一致する（BS05ドラグノ爆弾兵：コア1個）
    minCores?: number // 実際に置かれているコア数がこれ以上
    originallyNexus?: true // カードデータの種別がネクサスの個体だけ（いまスピリットとして扱われているネクサス。26RBS02-X18「本来はネクサスの自分のスピリット」）
    face?: "front" | "back" | "any" | "notBack" // 両面カード（転醒カード）の面による絞り込み（front=転醒前、back=転醒後、any=両面カードすべて、notBack=転醒後以外［片面＋転醒前］。F55A-5）。Lvや効果の有無でなくカードの face 欄で決まる（Q1273・Q1275）
    hasBpMinus?: true // 「BP-効果」を受けている個体（Q8520：BP+と重なって実効BPが元以上でも対象。F54B-13・BS54-041。receivesBpMinus）
    tenshinOnly?: true // 【転神】している創界神ネクサスだけ（isTenshin で判定。WSB-7・BS49-078・BS49-RV007）
    imajinOnly?: true // 異魔神ブレイヴだけ（braveKind＝isImajinBrave で判定。系統を書き換えられても維持される。Q29235・BS38-RVX06）
    maxCores?: number // 実際に置かれているコア数がこれ以下（cores＝完全一致とは別軸。BS03水龍王リヴァイア：コアが3個以下）
    uncombined?: true // **合体していない**スピリットだけ（instIsCombined が false。BS11-X04 宝瓶神機アクア・エリシオン＝リフレッシュステップで1体しか回復できない対象）
    heavyRested?: true // 重疲労状態
    notHeavyRested?: true // 重疲労状態ではない
    notAttacking?: true // 現在のバトルのアタッカーではない
    notBlocking?: true // 現在のバトルのブロッカーではない（バトル外では全員が該当）
    blocking?: true // 現在のバトルのブロッカー（board.battle.blockerInstanceId と一致）
    notInBattle?: true // 現在のバトルのアタッカーでもブロッカーでもない（inBattle の否定。バトル外では全員が該当）
    attackedThisTurn?: true // このターンにアタックを宣言した個体だけ（CardInstance.attackedThisTurn。F49-2・BS49-041 等）
    underCardsMin?: number // 下にあるカード（裏向き）がこの枚数以上（BS27）
    inBattle?: true // 現在のバトルのアタッカーかブロッカー（26RBS02-019「アタック/ブロックしている相手のスピリット」）
    rested?: true // 疲労状態（isRested）のものだけ（BS05吸血女王カーミラ：範囲破壊の疲労限定）
    refreshed?: true // 回復状態（!isRested）のものだけ（restedの逆。BS12-039導化姫トリックスターLv2＝「回復状態の相手のスピリット」）
    nameIs?: string // カード名の完全一致（「〜として扱う」名も一致。declare what:"name" が declared:"match" から置き換える）
    rarity?: string[] // レアリティ欄（"X,PX" のような複数表記は「,」で区切る）のどれかが一覧と一致するカード。GX07「Xレア」は X・PX・XX で、EX・GX は含めない（2026-11-20 ユーザー決定）
    nameNotContains?: string | string[] // カード名にこの文字列を含まないものだけ（nameContains の否定。配列＝いずれも含まない。BS31-094-2＝「No.」が入っていない）
    nameContains?: string | string[] // カード名にこの文字列を含むものだけ（BS04獣使いドヴェルグ＝「鎧装獣」／ニーベルングリング＝「ジーク」）。配列＝いずれかの文字列を含めばよい（OR。BS08ダークパワー：「ダーク」/「ブラック」）
    nameExcludes?: string[] // カード名がこのいずれかに完全一致するものを除く（「[カード名]以外の」）。nameIs の否定で、部分一致の nameContains とは違い完全一致
    sameColorAsBattleLoser?: true // 直前のバトルで破壊された側と同じ色（normalizeFilter が state.lastBattleDestroyedColors を color 軸へ解決する。記録が無ければ対象なし。BS04獣使いドヴェルグ）
    keywordCount?: number // keyword（単数のときだけ）と併用。カードに静的に書かれた指定数が一致するもの（【暴風：1】限定。付与された暴風は対象外）
    sameLevelAsSource?: true // 効果の発生源（ctx.self）のスピリットと同じLv（normalizeFilter が level 軸へ解決する。発生源が場にいなければ対象なし）
    sameLevelAsBattleLoser?: true // 直前のバトルで破壊された側と同じLv（normalizeFilter が state.lastBattleDestroyedLevel を level 軸へ解決する。記録が無ければ対象なし）
    excludeBattleLoser?: true // 直前のバトルで破壊したスピリット自身を外す（効果文の「破壊したスピリット以外の」。勝敗の誘発は敗者の破壊待機の列で解決するので、敗者はまだ場にいる。normalizeFilter が excludeInstanceId へ解決する。BS18-X04）
    onlyBattleLoser?: true // 直前のバトルで破壊したスピリット自身だけ（効果文の「破壊したスピリット1体を」。まだ破壊待機で場にいる。normalizeFilter が onlyInstanceId へ解決する。記録が無ければ対象なし。BS17-034）
    excludeInstanceId?: string // 解決後の軸（カードデータには書かない）
    onlyInstanceId?: string // 同上
    sameFamilyAsBattleLoser?: true // 直前のバトルで破壊された側と同じ系統（normalizeFilter が state.lastBattleDestroyedFamilies を family 軸へ解決する。記録が無ければ対象なし。BS04ニーベルングリング）
    sameFamilyAsDestroyed?: true // 直近に破壊された相手のスピリットと同じ系統（state.lastOpponentSpiritDestroyedFamilies。記録が無ければ対象なし）
    sameFamilyAsLastDestroyed?: true // 同じ効果の直前の destroy で実際に破壊した個体と同じ系統（recordScope の lastDestroyedFamilies。破壊できなければ記録は空で対象なし。F47-23 の続き）
    sameFamilyAsHitCard?: true // Uトリガーでヒットしたカードと同じ系統（BS30-053-3）。uTrigger の withUTriggerHits が置く時点で family 軸へ解決する（複数枚ヒットは先に札を選ぶ chooseActionMode へ。系統を持たない札は family:[] で対象なし）。解決されずに normalizeFilter へ来たら対象なし
    sameBpAsBattleLoser?: true // 直前のバトルで破壊された側と同じ実効BP（normalizeFilter が state.lastBattleDestroyedBp を exactBp 軸へ解決する。記録が無ければ対象なし。BS03熾烈極める最前線Lv2）
    lowerBpThanBattleLoser?: true // 直前のバトルで破壊された側より実効BPが低い（normalizeFilter が state.lastBattleDestroyedBp-1 を maxBp 軸へ解決する＝厳密な未満。記録が無ければ対象なし。BS10-X04月光龍ストライク・ジークヴルム Lv2：「そのスピリットよりBPの低い」）
    costSameAsOwn?: FamilyFilter // この系統を持つ自分のスピリット（発生源も含む）のいずれかと同じコスト（normalizeFilter が cost.in に畳む）
    sameCostAsSelf?: true // self（＝この効果を解決するときの基準インスタンス。fieldEvent ではイベント対象＝召喚されたスピリット等）と同じコスト。normalizeFilter が cost 軸へ解決する。self がいなければ対象なし（BS09-060緑翼の大樹＝「そのスピリットと同じコストの相手」）
    costNotSameAsSelf?: true // self と同じコストでないもの（sameCostAsSelf の否定。resolveSelfRelative／normalizeFilter が cost.notIn へ解決する。self がいなければ対象なし。BS31-060-1＝「アタッカーと同じコストでしかブロックできない」）
    sameLevelAsSelf?: true // Lv が self と同じ。maxLevelAsSelf と同じく matchesTarget が selfInstanceId の個体を盤面から探して比べる（常時効果の battleOpponentMatches は発生源を渡す。BS04-041）
    maxLevelAsSelf?: true // Lv が self 以下。matchesTarget は selfInstanceId の個体を盤面から探して比べる（見つからなければ対象なし）
    notMaxLevel?: true // 現在のLvがそのカードの最高Lv未満（「最高Lvではない」。BSC24-052-1）
    isMaxLevel?: true // 現在のLvがそのカードの最高Lv以上（「最高Lvの〜」。BSC25-032 双頭魔神。Q20944）
    maxCostLastMagic?: true // 直前に使ったマジック（GameState.lastMagicUsed）の**印刷コスト（軽減前）**以下。記録が無ければ対象なし（P033・P076。2026-10-31 ユーザー確認）
    maxCostAsSelf?: true | { plus: number } // self と同じかそれ以下のコスト（sameCostAsSelfの以下版）。{plus} は self のコスト＋plus 以下（BS51-10thX03「このスピリットのコスト以下…この効果の上限を+10」）。normalizeFilter が cost 軸（max）へ解決する。self がいなければ対象なし（BS10-X06天蠍神騎スコル・スピア＝「このスピリットのコスト以下の相手」）
    maxCostAsSelfIgnoringBraves?: true // ブレイヴのコストを無視して self のコスト以下（normalizeFilter が costIgnoringBraves: { max } へ解決。self 側は合体ブレイヴ込みの今のコスト＝CB02-052-2）
    lowerBpThanSelf?: true // self の実効BPより低い（同じBPは含まない。BS26-008 皇帝龍カイゼルドラゴン【合体時】Lv2：「このスピリットよりBPの低い」）。matchesTarget が selfInstanceId の個体の実効BPと比べる（self が場に無ければ対象なし）
    battleOpponentMatches?: TargetFilter // いまのバトルでこの個体の相手側（アタッカーならブロッカー、ブロッカーならアタッカー）が絞り込みに合う（BS26-019 プロキワン：「アルティメットとバトルしている自分のスピリット」）。相手側の判定は matchesTarget の再帰で行う
    notHasTrigger?: TriggerEvent // hasTrigger の否定。指定トリガーの誘発効果を現在のレベルで持たないもの（BS26-X08 宝瓶星鎧ブレイヴアクエリアス：『このブレイヴの召喚時』効果を持たないブレイヴ）
    lowerCostThanSelf?: true // self のコストより低い（同じコストは含まない。maxCostAsSelf の未満版）。normalizeFilter が cost 軸（max）へ解決する。self がいなければ対象なし（BS20-061近衛機メッセンジャー【合体時】＝「このスピリットよりコストの低い自分のスピリット」。self が合体スピリットなら instAllCosts でブレイヴ込みのコストになる）
    sameIceWallColorAs?: true // self（＝この効果を解決するときの基準インスタンス。fieldEvent ではイベント対象＝アタックしたスピリット等）が持つ【氷壁】の色（iceWallColorsOfで判定。複数色ならOR）のいずれかを持つもの。normalizeFilter が colorAny 軸へ解決する。self がいない／【氷壁】の色を持たなければ対象なし（BS16-036氷聖女ジャンヌダルク【合体時】：「そのスピリットが持つ【氷壁】と同じ色の相手のスピリット」）
    sameHeavyArmorColorAs?: true // self が持つ【重装甲】の色（heavyArmorColorsOfで判定。付与・合体ブレイヴ含む。複数色ならOR）のいずれかを持つもの。normalizeFilter・resolveSelfRelative が colorAny 軸へ解決する
    sameColorAsSelf?: true // self の今の色（合体しているブレイヴの色も含む）のどれかを持つもの。normalizeFilter が colorAny 軸へ解決する。self がいなければ対象なし
    maxLv1BpOfSelf?: true // self（sameCostAsSelfと同じ意味＝fieldEventではイベント対象。召喚されたスピリット等）の**カードのLv1BP**（実効BPでなく印刷値。levels配列のlevel:1のbp）以下。normalizeFilter が maxBp 軸へ解決する。self がいなければ対象なし（BS10-080炎の結晶石Lv2＝「そのスピリットのLv1BP以下の相手のスピリット」）
    sameCostAsLast?: true // 直前に動いたカード（logic/record.ts）の先頭と同じコスト。記録が空なら対象なし
    sameCostAsAnyLast?: true // 直前に動いたカード群（logic/record.ts）のどれかと同じコスト（normalizeFilter が cost.in に畳む。BSC24-040-1）。記録が空なら対象なし
    maxCostAsLast?: true // 直前に動いたカードの先頭のコスト以下（sameCostAsLast の以下版）。記録が空なら対象なし
    maxLv1BpOfLast?: true // 直前に動いたカードの先頭の印刷Lv1BP以下（CB07-056【カードスラッシュ】）。記録が空またはLv1が無ければ対象なし
    sameFamilyAsLast?: true // 直前に動いたカードの先頭と同じ系統（いずれかOR。CB07-050）。記録が空または系統が無ければ対象なし
    maxCostAsOpenedTotal?: true // その【フレンド】【増食】の解決でオープンしたカードのコスト合計以下（BS36-047。Q5919）。ownKeywordResolved の発火時に bindEventAction が cost.max へ束縛する。束縛されずに normalizeFilter へ来たら対象なし（#1567）
    maxCostAsBurstEvent?: true // 発動したバーストのカードのコスト以下（BS38-044-2。F17）。ownBurstActivated の発火時に bindEventAction が eventInfo.burstCost を cost.max へ束縛する。束縛されずに normalizeFilter へ来たら対象なし
    maxCostAsPaid?: true // 払ったスピリットの合計コスト以下（pay が払う個体の値へ置き換えてから読む。bindPaidValues）。CardPick 側も同名で読む（activateBurstIgnoringCondition の filter）
    sameColorAsPaid?: true // 払ったスピリットの色（合体中はブレイヴ込み）を1色でも共有する（pay が置き換える。CardPick 側も同名で読む）
    maxCostAsEventTarget?: true // イベント対象のコスト以下（sameCostAsEventTarget の以下版）
    sameCostAsEventTarget?: true // **イベント対象**（ctx.targetInstanceId）と同じコスト（normalizeFilter が cost 軸へ解決する。対象が見つからなければ対象なし）。
    // イベント対象は誘発ごとに違う（onBlocked＝ブロッカー、onBlock＝アタックしている相手）
    unblockableOnly?: true // 「ブロックされない」効果を持つものだけ（継続的な制約 unblockableBy ／期間つき効果の unblockable のどちらでもよい。BS09-049炎蜥蜴クトゥグマLv3）
    hasCantBlock?: true // 『ブロックできない』効果（constraint／constraintGrant の cantBlock・cantBlockLowerBp、globalConstraint の cantBlockByCost、期間つき効果 cantBlock）が今効いているものだけ（BSC22-119 バーストファイア）
    hasUnblockableEffectOrActive?: true // BS15共通器：カード自身の効果文に「ブロックされない」（kind:"constraint" constraint:"unblockableBy"）を持てば**条件の成否を問わず**対象。加えて、unblockableOnlyと同じく他の効果で**今まさに**ブロックされなくなっているスピリットも対象（両方のOR。BS15-051虚海獣エメヒドラルLv2：「『ブロックされない』効果を持つ相手のスピリット1体」＝2026-09-18ユーザー確認G）
    keywords?: Keyword[] // 指定したキーワードの**いずれか**を持つもの（keyword の複数版。OR。BS09-068ランドマイン＝覚醒/呪撃/神速/光芒/粉砕）
    keywordExclude?: Keyword // 指定キーワードを**持たない**もの（一時付与・継続付与も考慮。keyword の否定。BS07剣王獣ビャク・ガロウLv2＝【転召】を持たない相手）
    anyOf?: TargetFilter[] // どれか1つに合えばよい（OR）。子は normalizeFilter を通らないので self 相対・記録参照の軸は書けない（BSC05-028「合体していない、または【転召】を持たない」）
    attackingOnly?: true // 現在のバトルのアタッカー（board.battle.attackerInstanceId）だけ。バトルが無ければ対象なし（「アタックしている自分のスピリット」。BS07桜の妖精オウカ）
    unblockedOnly?: true // 現在のバトルのアタッカーかつまだブロックされていない状態だけ（CB16-051・CB16-053「ブロックされていないこのスピリットは」）
    bunshin?: true // 分身スピリット（bunshinOf を持つ個体）だけ。BS22
    hasTrigger?: TriggerEvent | TriggerEvent[] // 指定トリガーの誘発効果を現在のレベルで静的に持つものだけ（配列はOR。instHasTriggerEffectで判定。継続付与は見ない。BS08プテラディア捕獲部隊＝『召喚時』効果持ち、BS44-X06＝『召喚/煌臨時』効果持ち）
    hasSpiritSoul?: true // 効果文に【スピリットソウル：を含む個体だけ（CardPick.hasSpiritSoul の場の個体版。BS27-036）。ソウルコア・煌臨は範囲外なので印刷の有無だけ見る
    // ---- ブレイヴ（BS10。docs/design/BRAVE.md）----
    combined?: boolean // true=**合体スピリット**（ブレイヴが合体している）だけ／false=**合体していない**スピリットだけ。
    // 判定は shared/rules.ts の instIsCombined（braveRefs を持つホスト ‖ 合体中のブレイヴ自身）。
    // BS10 に20枚以上ある（「相手の合体スピリット1体を破壊」／「合体していない相手のスピリット1体を手札に戻す」）
    braveFamily?: FamilyFilter // この系統を持つブレイヴと合体しているスピリットだけ（ホスト自身の系統ではなく、合体しているブレイヴのカード側を見る。配列＝いずれか）
    braveName?: string // このカード名のブレイヴと合体しているスピリットだけ（braveFamily の兄弟。ホスト自身の名前ではなく、合体しているブレイヴのカード名を見る。BSC16-023-2）
    braveNameContains?: string | string[] // カード名にこの文字列を含むブレイヴと合体しているスピリットだけ（配列＝OR。CB13-076）
    combinedWithSymbollessBrave?: true // シンボルを持たないブレイヴと合体しているスピリットだけ（合体中のブレイヴの現在シンボル数が0のものが1つ以上。BS36 F1）
    combinedWithSagaBrave?: true // 神話ブレイヴ（braveKind: "saga"）と合体している個体だけ（系統「神話」では決めない。Q29236）
    symbolless?: true // 現在シンボル数が0の個体だけ（ブレイヴ自身のシンボル0判定等。BS36 F1）
    braveInSpiritState?: true // **スピリット状態のブレイヴ**だけ（＝カード種別がブレイヴで、合体せず field.spirits にいる個体）。
    sagaOnly?: true // 神話ブレイヴだけ（braveKind＝isSagaBrave で判定。系統「神話」では決めない。Q29236）。braveInSpiritState と組んで「スピリット状態の神話ブレイヴ」
    // BS10-083 魔星輝く古戦場Lv2／BS10-086 巨星望む大樹／BS10-X06 天蠍神騎スコル・スピア
    hasBurst?: boolean // カードの effects に kind:"burst" を持つものだけ（docs/design/BURST.md）。false指定時は**持たない**ものだけ（BS15-034ミブロック・ジーナス：「バースト効果を持たない相手のスピリット」）
    hasAccel?: true // アクセルを持つものだけ（effects に kind:"handActivated" で cost に pay を持つ節がある。判定は shared/rules/targetFilter.ts の cardHasAccel。false形は無い。#1514）
    noEffectsExceptAccel?: true // F46-18（BS46-060）：【アクセル】以外の効果を持たないスピリット（効果の記述を持たないスピリットも含む。判定は shared/rules/level.ts の instHasNoEffectsExceptAccel）
    bofuExhausted?: "any" | "self" // このバトル中に【暴風】で疲労した相手のスピリット（GameState.bofuExhaustedThisBattle）。"self"は発生源（self）の【暴風】で疲労したものに限る
    damagedOwnLife?: true // このバトル中に発生源の持ち主のライフを減らした相手のスピリット（このバトル中の全員と、バースト発動時の1体の和集合）
    lastBpBuffTarget?: true // 直前のBP増加対象1体
    maxBpPerOwn?: { per: TargetFilter; amount: number } // maxBp と併用。per に合う自分のスピリット（発生源自身も含む）1体につき maxBp に amount を足す（normalizeFilter が解決。26RBS02-X12「ブロック時効果を持つ自分のスピリット1体につき、指定するBPを+1000する」）
    maxBpPer?: { counter: EffectCounter; amount: number } // maxBp と併用。counter の数×amount を maxBp に足す（normalizeFilter が解決。26RBS03-X01「この継召で除外した〜EXシンボル1つにつき、指定するBPを+2000する」）
    maxCostPer?: { counter: EffectCounter; amount: number } // cost.max と併用。counter の数×amount を cost.max に足す（normalizeFilter が解決。26RSD06-013「破壊したネクサスのコスト1につき、指定するコストを+1する」＝lastNexusCost）
    maxCoresPer?: { counter: EffectCounter; amount: number } // maxCores と併用。counter の数×amount を maxCores に足す（normalizeFilter が解決。F0911-12・CB09-042-2「自分のフィールドにあるカード名：『セルメダル』の枚数以下のコアの相手のスピリット1体を破壊する」）
    maxCostPerOwn?: { per: TargetFilter; amount: number; includeNexus?: true } // cost.max と併用。per に合う自分のスピリット（includeNexus 指定時はネクサスも。per.kinds に "ultimate" を書けばアルティメットも。発生源自身も含む）1つにつき cost.max に amount を足す（26RCB01-071「自分のスピリット/ネクサス1つにつき、指定するコストを+1する」）
    sameCostAsLastTarget?: true // 直前に指定した自分のスピリット（lastTargetsOf の先頭）と同じ印刷コスト。normalizeFilter が cost 軸へ解決する（P058）
    sameNameAsLastTarget?: true // 直前の対象（lastTargetsOf の先頭）と同じカード名。normalizeFilter が nameIs 軸へ解決する（BS31-103-1。「として扱う」名も一致）
    maxBpOfPaidDestination?: true // pay の cost（moveSoulCore）でソウルコアを置いた先のスピリットの実効BP以下。pay が置き先を選んで maxBpOfInstance へ束縛し、normalizeFilter が解決時点の実効BPへ解決する（BS32-062-2。数値で書かれた上限ではないので、BP破壊の上限加算は付かない）
    maxCostOfPaidSource?: true // pay の cost（moveSoulCore）でソウルコアを移した元の個体の今のコスト以下。pay が移し元のコストを cost.max へ束縛する
    paidDestination?: true // pay の cost（moveSoulCore）でソウルコアを置いた先そのもの。pay が置き先を選んで instanceIn へ束縛する（BS32-067-2）
    maxBpOfInstance?: string // 内部用：この個体の実効BP以下（pay が maxBpOfPaidDestination から束縛する。カードデータには書かない）
    maxLv1BpOfLastTarget?: true // 直前の対象（自分のスピリット1体）のカードのLv1BP（印刷値。効果による増減は含めない）以下。normalizeFilter が maxBp 軸へ解決する（26RCB01-066）
    maxBpAsLastTarget?: true // 直前に指定した個体（lastTargetsOf の先頭）の実効BP以下。normalizeFilter が maxBp 軸へ解決する（PR19-3 PX19-01。指定が無ければ対象なし）
    lastTarget?: true // 直前の対象（recordTargets の記録。placeCores で置き先にした個体など）
    eventTargets?: true // その誘発のまとまりの体（「BP0になったスピリットすべて」）。発火元が渡した一覧へ fieldEventTriggers.bindEventTargets が instanceIn として置き換える
    instanceIn?: string[] // 内部用：対象をこの個体に限る（bindEventTargets が書く。カードデータには書かない）
    instanceIds?: string[] // 指定した個体の instanceId（directAttack が続く action へ書き換えて運ぶ）
    highestBp?: true // 候補の中で実効BPが最も高いものだけ（同値が複数なら対象選択で使い側が選ぶ。destroy の相手側プールで解決）
    lowestBp?: true // 候補の中で実効BPが最も低いものだけ（同値が複数なら対象選択で使い側が選ぶ。効果を受けないものを除く Q17211。destroy の相手側プールで解決）
    highestLevel?: true // 候補の中で現在Lvが最も高いものだけ（同Lvが複数なら対象選択で使い側が選ぶ。exhaust の相手側プールで解決）
    highestCost?: true // 候補の中でコスト（合体・増減込み）が最も高いものだけ（同値が複数なら対象選択で使う側が選ぶ。destroy の相手側プールで解決。F26・BS35-X06-3）
    lowestCost?: true // 候補の中でコスト（合体・増減込み）が最も低いものだけ（同値が複数なら対象選択で使う側が選ぶ。destroy の相手側プールで解決。F19・BS38-059-1）
    highestCores?: true // 候補の中でコア数が最も多い個体だけに絞る（anySide:true と併用時は両陣営合算の最大。CB02-036-2 Q12947・Q12948）
    lowestCores?: true // C16A-11（CB16-022(B)-2・Q14581）：候補の中でコア数が最も少ない個体だけに絞る（効果を受ける候補の中で最小。同数は自分が1体選ぶ）
}
