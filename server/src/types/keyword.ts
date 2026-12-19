// キーワード能力の名前 Keyword

// キーワード効果。今後同名キーワードを持つカードが多数追加されるため、
// カードデータには名前だけを持たせ、挙動は EffectModules のレジストリで解決する。
export type Keyword =
    | "soku" // 神速：手札からフラッシュタイミングで召喚できる
    | "soulSoku" // ソウル神速：お互いのアタックステップのフラッシュで、リザーブの[ソウルコア]1個で召喚コストすべてを支払い、リザーブのコアを上に置いて召喚できる（Q16765：通常コア不可／Q16766：【神速】としては扱わない）
    | "resshinsoku" // 烈神速：お互いのアタックステップ、自分のトラッシュのコアが5個以上のとき、
    // それを自分のフィールド/リザーブに置くことでコストを支払わずに召喚できる（BS16-X03）。【神速】とは別枠
    | "awaken" // 覚醒：フラッシュタイミングで自分のスピリットのコアを集められる
    | "superAwaken" // 超覚醒：【覚醒】＋**コアを置いたとき、このスピリットは回復する**（BS10-X01 幻羅星龍ガイ・アスラ）。
    // ⚠️ **【覚醒】とは別枠のキーワードにする**（2026-08-25 ユーザー確認）。将来「【超覚醒】を持つ〜」を
    // 参照する効果が出うるため。ただし「【覚醒】を持つ〜」の参照には**【超覚醒】も引っかかる**
    // （shared/rules.ts の KEYWORD_INCLUDES）
    | "clash" // 激突（将来弾用に予約）
    | "kido" // 起導：アタック時、このスピリットの[ソウルコア]をトラッシュに置くことでセット中のSバーストを条件無視で発動させる（BS32）。挙動は triggered の pay→activateBurstIgnoringCondition が持ち、エントリの keyword ラベルだけ
    | "soulDrive" // ソウルドライブ：BS33。誘発効果（triggered）の keyword ラベル専用（LABELED_KEYWORDS）。挙動は pay のコスト moveSoulCore to:"removed"（ソウルコアのゲームからの除外）と、解決後に ownKeywordActivated（keyword:"soulDrive"）を発火する keywords/soulDrive.ts
    | "renjin" // 連刃：アタック時、[ソウルコア]をトラッシュに置くことで相手は可能なら2体でブロックし同時にバトルする（BS31-X01）。挙動は triggered の pay→action renjin が持ち、宣言エントリは名前の登録だけ
    | "shinRenjin" // 真・連刃：アタック時、[ソウルコア]をトラッシュに置くことで相手のスピリット/アルティメット2体までを指定して同時にアタックする（BS34-X01）。挙動は triggered の pay→directAttack（maxTargets:2）と battleWon（perBattleOpponentLeft）が持つ
    | "armor" // 装甲（将来弾用に予約）
    | "heavyArmor" // 重装甲：指定色の相手の**スピリット/ブレイヴ/ネクサス/マジック**の効果を受けない（BS12初出）。
    // ⚠️ 【装甲】の上位だが**別枠**（KEYWORD_INCLUDES に足さない。2026-09-03 ユーザー確認）。
    // 「【装甲】を持つ自分のスピリットすべて」（BS12-067 Lv2）に重装甲持ちは含まれない
    // （BS12-068 が「【装甲】/【重装甲】」と両方を併記しているのが根拠）。
    // 装甲との差は**ブレイヴの効果も防ぐ**ことだけ（shared/rules.ts の boardResistanceAgainst）
    | "superArmor" // 超装甲：指定色の相手の**スピリット/アルティメット/ネクサス/マジック**の効果を受けない（BS25初出）。
    // 装甲との差は**アルティメットの効果も防ぐ**ことだけ（ULTIMATE_PLAN B10 の例外。BS25-033-1 の読み。2026-12-04 ユーザー確認）。
    // ブレイヴの効果は装甲と同じく防がない（確定規則：ブレイヴの効果は【装甲】で防げない）。
    // 【装甲】同様に KEYWORD_INCLUDES には入れない（「【装甲】を持つ」の参照に超装甲持ちは含めない。重装甲と同じ扱い）
    | "jugeki" // 呪撃：アタック時、ブロックした相手スピリット1体をバトル終了時に破壊
    | "funsai" // 粉砕：アタック時、相手のデッキを上からこのスピリットのLvと同じ枚数破棄する
    | "kobo" // 光芒：アタック時、バトル終了時に自分がこのバトルで使用したマジックカードすべてを手札に戻す
    | "tensho" // 転召：召喚コスト支払い後、指定コスト以上の自分のスピリット1体の上のコアすべてを指定場所（トラッシュ/ボイド）に置く
    | "burstTensho" // バースト転召：BS18-X01。【転召】を持つものとして扱われるが、転召の手順はバースト効果で召喚するときだけ走る（手札からの召喚では転召しない。BURST.md §7.4）
    | "bofu" // 暴風：ブロックされたとき、**相手が**相手自身のスピリットを指定数だけ疲労させる（BS06初出）
    | "triggerCounter" // トリガーカウンター：ラベル専用（LABELED_KEYWORDS）。マジックは kind:"magic" timing:"triggerCounter" のエントリ、ブレイヴは kind:"braveTriggerCounter" のエントリに付ける
    | "shinseimei" // 神聖命：ラベル専用。【聖命】とは別枠（Q4903。「【聖命】を持つ」の参照に含めない）
    | "seimei" // 聖命：このスピリットのアタックで相手のライフを減らしたとき、ボイドからコア1個を自分のライフに置く（BS07初出）
    | "kyoshu" // 強襲：アタック時、ターン中に指定数まで、自分のネクサス1つを疲労させることで自身を回復できる（BS07初出）
    | "hyoheki" // 氷壁：相手が指定色のマジックの効果を使用したとき、このスピリットを疲労させることでその効果を無効にする（BS08初出）
    | "jumetsugeki" // 呪滅撃：『相手によるこのスピリットの破壊時』相手のライフのコア1個を相手のトラッシュに
    // 置くことで、回復状態でフィールドに残る。実挙動は revive.ts が保持判定（spiritHasKeyword）で
    // 合成して実行する（形A。付与されても効く。#1274）。素持ち3枚の個別 reviveOnDestroy は同形の残置
    | "makobo" // 魔光芒：【光芒】の回収＋マジック再発揮の合成。専用 kind は作らず kobo.ts で合流させる
    | "daifunsai" // 大粉砕：**このキーワードを持つカードはプールに存在しない**（BS14時点）。
    // 「【粉砕】/【大粉砕】を持つ自分のスピリットすべて」のように**参照する側**にのみ使う（BS14-062）
    | "fushi" // 不死：トラッシュにあるこのスピリットカードは、指定コストの自分のスピリットが破壊されたとき、
    // **通常のコストを支払って**召喚できる（BS09初出）。引き金のコストは keyword エントリの triggerCosts が持つ。
    // 発揮は『お互いのアタックステップ』限定で、破壊処理（＞６）のその場で確認する。
    // ⚠️「フィールドに残る」と同時発揮なので、ターンプレイヤーが決める解決順が結果を変える
    //   （残るを先に解決すると破壊されなかったことになり発動できない）。docs/design/BS09_PLAN.md §3
    | "zofuku" // 増幅：26系。kind:"keyword" の宣言エントリは持たず、起動効果（kind:"activated"）の
    // keyword ラベルとしてのみ使う（「【増幅】を持つスピリット」参照は spiritHasLabeledKeyword）
    | "suiryu" // 水流：26系。増幅と同じく起動効果の keyword ラベル専用
    | "chimei" // 地鳴：26系。誘発効果（triggered の onBattleEnd）の keyword ラベル専用。
    // 挙動はレコード本体が持つ（バトル終了時デッキ破棄＋ブロッカーのコストぶんの減算）
    | "soryo" // 操霊：26系。誘発効果（triggered の onSummon）の keyword ラベル専用
    | "majutsu" // 魔述：26系。起動効果（activated の flashBattle）の keyword ラベル専用。
    // 挙動はレコード本体が持つ（手札の指定系統マジック1枚のフラッシュ効果をコストを支払わずに使用）
    | "kyoso" // 響走：26系。誘発効果（triggered の onBattleEnd）の keyword ラベル専用。
    // 挙動はレコード本体が持つ（バトル終了時に指定カード名の自分のスピリット1体を回復）
    | "reawaken" // Re覚醒：26系。起動効果（activated の flash）の keyword ラベル専用。
    // 挙動はレコード本体が持つ（覚醒モードを開く印 openAwakenMode。覚醒そのものはクライアントが覚醒UIから GameAction "awaken" を個別に送る）
    | "fchange" // Fチェンジ：26系。起動効果（activated の main）の keyword ラベル専用。
    // 挙動はレコード本体が持つ（疲労状態の自分を手札に戻し、異なるカード名でコストNの同名1枚を無償召喚。経路はCardInstance.summonedBy="fchange"で記録）
    | "meisai" // 迷彩：26系。kind:"meisai" のレコード（cost=N）が持つ静的能力。
    // 「対戦相手は、スピリットの効果でこのスピリットを指定する時、Nコスト支払わなければ指定できない」
    // ＝指定する側のリザーブからコアN個をトラッシュへ支払わなければ対象に取れず、払えなければ候補から除外される。
    // マジック/ネクサスの効果・持ち主自身の効果には支払い不要。範囲効果は「指定」ではないので対象外。
    // 判定は EffectModules.resistanceAgainst の tryMeisaiToll（候補列挙では払わず実適用の1点だけで払う）
    | "rensa" // 連鎖：ラベル専用（LABELED_KEYWORDS）。連鎖を含む効果のエントリに付け、そのLvで「【連鎖】を持つ」（Q774・Q775。シンボルの有無は問わない）
    | "kyoka" // 強化：keyword エントリの kyoka が効果の種類。数値の加算は server/src/logic/keywords/kyoka.ts
    | "batto" // 抜刀：ラベル専用（LABELED_KEYWORDS）。手札の合体可能な剣刃ブレイヴを無償召喚する誘発効果に付け、そのLvで「【抜刀】を持つ」
    | "myUnit" // マイユニット：ラベル専用（LABELED_KEYWORDS）。【マイユニット：N】の効果のエントリに付ける。挙動は pay のコスト lineUp と logic/keywords/myUnit.ts
    | "bunshin" // 分身：ラベル専用（LABELED_KEYWORDS）。挙動は actions の bunshin アクションと keywords/bunshin.ts
    | "levelup"
    | "onstage" // オンステージ：ラベル専用（LABELED_KEYWORDS）。起動効果（activated の attackInstead）に付ける。デッキの下に戻して手札の指定カードを無償召喚しドロー
    | "dokuba" // 毒刃：BS27。誘発効果（triggered の onBattleStart）の keyword ラベル専用。挙動は action placeUnder と keywordCountBonus（logic/keywords/dokuba.ts）
    | "bunsan" // 分散：BS29。このスピリットのバトル時、自分が相手のスピリット/アルティメット1体を対象としたマジックカードを使用したとき、その対象をN体にする（Q906〜Q917）。数値は keyword エントリの count。挙動は logic/keywords/bunsan.ts（マジック使用時の対象数の書き換え）
    | "uHand" // Uハンド：BS28。自分の手札にある指定色のバーストカードがバースト条件を満たしたとき、そのバーストを手札から発動できる（logic/keywords/burst.ts）
    | "shorai" // 招雷：『このスピリットのバトル時』バトル終了時に自分を破壊することで、同じ系統の指定コストの
    // スピリットカードを手札から無償召喚する（BS25）。宣言エントリの shoraiCosts がコストの列。挙動は logic/keywords/shorai.ts
    | "ikkidachi" // 一騎打：ラベル専用（LABELED_KEYWORDS）。相手のスタートステップの step エントリに付ける。挙動は action ikkidachi（logic/keywords/ikkidachi.ts）
    | "mugenba" // 無限刃：ラベル専用（LABELED_KEYWORDS）。保持は Lv の条件だけで判定し、ソウルコアが置かれていなくても持っている扱い（2026-12-14 ユーザー回答）。ラベル判定に selfHasSoulCore を読まない
    | "shinGekitotsu" // 真・激突：ラベル専用（LABELED_KEYWORDS）。既存の triggered エントリにラベルを付け、mustBlockGrant・期間つき opponentMustBlock の付与分も含めて spiritHasLabeledKeyword で判定する
    | "rokutenRensha" // 六天連鎖：ラベル専用（LABELED_KEYWORDS）。【連鎖】とは別枠（Q16785・Q28126・Q5642）
    | "fuuin" // 封印：十二神皇編。ラベル専用（LABELED_KEYWORDS）。挙動は moveSoulCore to:"life"（自分のソウルコアを自分のライフに置く。任意。Q988）と、移動・消滅の後に ownKeywordActivated（keyword:"fuuin"）を発火する keywords/fuuin.ts（#1503）。《神速封印》等の派生も《封印》として扱う（Q992）ため、派生の節にもこのラベルを付ける想定
    | "accel" // アクセル：十二神皇編。ラベル専用（LABELED_KEYWORDS）。挙動は handActivated（cost.pay）の節と redirectUsedMagic to:"tegamoto" が持ち、「アクセルを持つ」の判定は hasAccel 軸だけ（handActivated にラベルは付けない。#1514）。効果発揮後の出来事は ownKeywordActivated（keyword:"accel"）を keywords/accel.ts が発火する
    | "soloPart" // ソロパート：ラベル専用（LABELED_KEYWORDS）。挙動は immunityGrant（condition selfHasSoulCore）が持ち、エントリの keyword ラベルだけ（BSC23）
    | "friend" // フレンド：十二神皇編。ラベル専用（LABELED_KEYWORDS）。挙動は triggered（onAttack/onBlock）の sequence（revealOpen→moveCards from:"revealed" dest:"summon" exhausted summonedBy:"friend"→残り破棄）が持つ（#1557）
    | "zoushoku" // 増食：十二神皇編。ラベル専用（LABELED_KEYWORDS）。挙動は triggered（onSummon）の sequence（revealOpen 2→moveCards from:"revealed" dest:"summon" summonedBy:"zoushoku"→残り破棄）が持つ（#1557）
    | "shingeki" // 神撃：十二神皇編。ラベル専用（LABELED_KEYWORDS）。挙動は fieldEvent（anySpiritAttacked）の timedEffect blockCost lifeCoreToVoid が持つ（Q6284）
    | "shingun" // 神軍：十二神皇編。ラベル専用（LABELED_KEYWORDS）。手札とトラッシュから系統「神皇」のスピリットカード1枚ずつを無償召喚（Q6285）
    | "jubaku" // 呪縛：十二神皇編。ラベル専用（LABELED_KEYWORDS）。挙動は step（step:"each", beforeStepAction:true）の removeCores が持つ（Q5937〜Q5939）
    | "hogeki" // 砲撃：十二神皇編。ラベル専用（LABELED_KEYWORDS）。挙動は triggered（onAttack）の sequence（revealOpen→lifeCrush→moveCards from:"revealed" dest:"hand"）が持つ（Q6063）
    | "hishou" // 飛翔：十二神皇編。ラベル専用（LABELED_KEYWORDS）。封印中のアタック時に自身へ blockableWhileRested を付与し、バトル終了時に1コスト支払うことで回復する（Q5829・Q5830）
    | "ensouha" // 炎走破：十二神皇編。ラベル専用（LABELED_KEYWORDS）。封印中のアタック時に神皇/十冠の数までBP以下を破壊し指定アタック、ブロックされたバトル終了時にこのバトルで破壊した数だけ相手ライフをリザーブへ（Q6272〜Q6281）

// kind:"keywordGrant" で付与できるキーワード（実挙動がエンジン側保持判定か、
// ペア付与で実挙動も配る形のもの）。分類の正は shared/rules/level.ts の
// KEYWORD_GRANT_FORMS（engine / paired）で、level.ts 側で型の一致をコンパイル時に照合する。
// 参照専用（labelOnly）をここに足すと、付与しても発揮しない形が書けてしまう（#1274）
export type GrantableKeyword =
    | "awaken"
    | "superAwaken"
    | "clash"
    | "armor"
    | "heavyArmor"
    | "superArmor"
    | "jugeki"
    | "funsai"
    | "daifunsai"
    | "kobo"
    | "makobo"
    | "bofu"
    | "seimei"
    | "kyoshu"
    | "hyoheki"
    | "jumetsugeki"
    | "kyoka"
    | "shinGekitotsu"
    | "kido"
// ── キーワード専用軸の許可表（#1268 項目8）──────────────────────────────
// kind:"keyword" エントリの軸は、キーワードごとに読み手が決まっている。
// 対象外のキーワードに専用軸を書いても型（effectDef.ts の1つの optional 袋）は
// 通ってしまい、読み手が読まないため無言で無視される（制限が消える／発動しない）。
// JSON データは型検査の外なので、scripts/validate-cards.ts がこの表を import して落とす
// （BURST_EVENTS 方式。許可集合の実体はここ1か所）。
// 許可集合は実データの使用状況ではなく読み手由来：共通軸は entryActive／
// spiritHasKeyword が全キーワードで読むもの、専用軸は各キーワードの読み手が読むもの。
// 新しいキーワードの宣言エントリを書くときは、実挙動の読み手を用意したうえでここへ追加する
// （表に無いキーワードの kind:"keyword" は validate が落とす）。

// 全キーワード共通で読まれる軸（whileCombined・condition は entryActive、
// hostKinds・outsideFieldOnly は spiritHasKeyword の走査が読む）
export const KEYWORD_ENTRY_COMMON_AXES = ["whileCombined", "condition", "hostKinds", "outsideFieldOnly"] as const

export interface KeywordEntryAxes {
    // 共通軸に加えてこのキーワードで読まれる専用軸
    axes: readonly string[]
    // 必ず書く軸
    required?: readonly string[]
    // 各グループからちょうど1つ書く（必須＋排他）
    exactlyOneOf?: readonly (readonly string[])[]
    // 軸→併用必須の軸（単独で書くと読まれない修飾軸）
    requires?: Readonly<Record<string, string>>
    // outsideFieldOnly（場の外でだけ持つ宣言）でない限り必須の軸
    requiredUnlessOutsideFieldOnly?: readonly string[]
    // colorsFrom に書ける値（読み手がキーワード×値の組み合わせで分岐するため、
    // 対象外の組み合わせは無言で死ぬ。continuous.ts の colorsFrom 処理）
    colorsFromValues?: readonly string[]
}

export const KEYWORD_ENTRY_AXES: Partial<Record<Keyword, KeywordEntryAxes>> = {
    // 専用軸なし（ラベル＋共通軸だけ。実挙動はエンジン側保持判定）
    awaken: { axes: [] },
    superAwaken: { axes: [] },
    clash: { axes: [] },
    jugeki: { axes: [] },
    funsai: { axes: [] },
    kobo: { axes: [] },
    seimei: { axes: [] },
    hyoheki: { axes: [] },
    jumetsugeki: { axes: [] },
    daifunsai: { axes: [] },
    makobo: { axes: [] },
    renjin: { axes: [] },
    shinRenjin: { axes: [] },
    soulSoku: { axes: [] },
    resshinsoku: { axes: [] },
    // 装甲系：colors（固定色）か colorsFrom（都度算出）のどちらか一方。
    // colorsFrom の読み手は opponentFieldSymbols＝armor/heavyArmor、
    // selfColors＝heavyArmor/superArmor の組み合わせだけを見る（continuous.ts）
    armor: { axes: ["colors", "colorsFrom"], exactlyOneOf: [["colors", "colorsFrom"]], colorsFromValues: ["opponentFieldSymbols"] },
    heavyArmor: { axes: ["colors", "colorsFrom"], exactlyOneOf: [["colors", "colorsFrom"]], colorsFromValues: ["opponentFieldSymbols", "selfColors"] },
    superArmor: { axes: ["colors", "colorsFrom"], exactlyOneOf: [["colors", "colorsFrom"]], colorsFromValues: ["selfColors"] },
    // count＝指定数（省略時は読み手が1として扱う）
    bofu: { axes: ["count"] },
    kyoshu: { axes: ["count"] },
    bunsan: { axes: ["count"] },
    // 転召：dest 必須、対象の絞り込みは minCost か familyFilter のどちらか一方（tensho.ts）
    tensho: { axes: ["minCost", "familyFilter", "dest"], required: ["dest"], exactlyOneOf: [["minCost", "familyFilter"]] },
    burstTensho: { axes: ["minCost", "familyFilter", "dest"], required: ["dest"], exactlyOneOf: [["minCost", "familyFilter"]] },
    // 不死：引き金は triggerCosts か triggerFamilies のどちらか一方（revive.ts fushiCandidates。
    // 両方無いと一度も引き金にならない）
    fushi: { axes: ["triggerCosts", "triggerFamilies"], exactlyOneOf: [["triggerCosts", "triggerFamilies"]] },
    // 強化：kyoka（種類）が無いと kyokaBonus が数えない。exceptUltimate は修飾軸。
    // outsideFieldOnly の宣言（BS23-X01「持つものとして扱う」）だけは種類なしでよい
    kyoka: { axes: ["kyoka", "exceptUltimate"], requiredUnlessOutsideFieldOnly: ["kyoka"], requires: { exceptUltimate: "kyoka" } },
    // 招雷：shoraiCosts が本体、shoraiEachLevels は修飾軸（shorai.ts）
    shorai: { axes: ["shoraiCosts", "shoraiEachLevels"], required: ["shoraiCosts"], requires: { shoraiEachLevels: "shoraiCosts" } },
    // Uハンド：color が無いと手札から発動できる色が決まらない（burst.ts）
    uHand: { axes: ["color"], required: ["color"] },
    // 神速：action は召喚に続けて行う処理（summon.ts が soku エントリだけ読む）
    soku: { axes: ["action"] },
}

// kind:"keywordGrant" の軸。付与先の絞り込み・発揮条件は
// keywordGrantTargetMatches／continuousKeywordGrantCount が全キーワードで読む共通軸で、
// キーワード専用なのは colors（装甲系）・kyoka/exceptUltimate（強化）・count（指定数）だけ。
// count の値を読むのは kyoshuLimitOf（強襲）で、暴風・分散は「指定数」の意味を持つため許可する
// （省略時は1。BS07-060 の暴風付与は count 省略で正しい）
export const KEYWORD_GRANT_COMMON_AXES = [
    "target", "filter", "familyFilter", "colorFilter", "costFilter", "keywordFilter", "keywordFilterAny",
    "vanillaFilter", "braveInSpiritState", "minBp", "combinedFilter", "uncombinedFilter",
    "phase", "turn", "condition", "lentOnly", "whileCombined", "onlyWhileSpiritState",
] as const

export const KEYWORD_GRANT_AXES: Partial<Record<Keyword, KeywordEntryAxes>> = {
    armor: { axes: ["colors"], required: ["colors"] },
    heavyArmor: { axes: ["colors"], required: ["colors"] },
    superArmor: { axes: ["colors"], required: ["colors"] },
    kyoka: { axes: ["kyoka", "exceptUltimate"], required: ["kyoka"], requires: { exceptUltimate: "kyoka" } },
    bofu: { axes: ["count"] },
    kyoshu: { axes: ["count"] },
    bunsan: { axes: ["count"] },
    kido: { axes: ["colors"], required: ["colors"] },
}

// 期間つき付与（timedContent の type:"keyword"）の軸。colors を読むのは
// hasArmorAgainst／hasSuperArmorAgainst だけで、重装甲の期間つき付与は色が読まれない
// （heavyArmorColorsGranted は継続付与と静的エントリからしか再構築されない）。
// count を読むのは kyoshuLimitOf と bunsan の指定数判定
export const TIMED_KEYWORD_AXES: Partial<Record<Keyword, KeywordEntryAxes>> = {
    armor: { axes: ["colors"], required: ["colors"] },
    superArmor: { axes: ["colors"], required: ["colors"] },
    kyoshu: { axes: ["count"] },
    bunsan: { axes: ["count"] },
}
