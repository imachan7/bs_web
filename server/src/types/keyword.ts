// キーワード能力の名前 Keyword

// キーワード効果。今後同名キーワードを持つカードが多数追加されるため、
// カードデータには名前だけを持たせ、挙動は EffectModules のレジストリで解決する。
export type Keyword =
    | "soku" // 神速：手札からフラッシュタイミングで召喚できる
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
