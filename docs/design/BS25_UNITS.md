# BS25 の実装単位（色でなく「同じ表記・同じ処理」でまとめた）

- 材料の前例 id は grep で data/cards の effects を確認済み。欄・部品の有無は server/src/types/*.ts・server/src/logic を grep して確認した。
- 節の番号は docs/design/BS25_PLAN_<色>.md の行（例: 001-2 ＝ BS25-001 の2文目）。
- 処理順の表（PLAN の「新しい部品の候補」）は BS24 実装前に書かれたため、候補の多くは既にある。表が「無い」と読めても器があったものは「既存」に置いた（確かめること参照）。

## 1. 部品の表

### 既存で書ける（器と手本）

| 部品 | 器・手本の効果 id | 使う節 |
| :-- | :-- | :-- |
| 自分のアルティメットがいる | if/aura の ownSpiritMatches kinds ultimate（BS24） | 003-3・004-2・014-2・016-4・027-2・042-3 |
| 自分のアルティメットがアタックした | fieldEvent ownUltimateAttacked・BS24-039 | 004-3・037-3 |
| ライフを減らした側の名前・種別 | ownSpiritDealtLife + subjectFilter nameContains・BS21-054 | 024-2・X04-4 |
| 自分のアルティメットが召喚された | ownSpiritSummoned + subjectFilter kinds ultimate（BS24） | 036-1・065-1 |
| 自分のUトリガーがヒットした | ownUTriggerHit・SD26-010 | 050-2・066-2 |
| ブロックされたとき（ブロッカーの絞り込み） | ownSpiritBlocked + partnerFilter・BS01-104 | 064-2・053-3・X07-3 |
| BPを比べ相手だけを破壊した | trigger onBattleWin／battleWon・BS17-071 | X01-3 |
| Lv 比べでブロックされない | treatAsUnblocked levelAtLeastBlocker・SD02-016／blockerLevel1 | 061-2・025-4 |
| 発生源のBP以下を対象 | maxBp:"selfBp"・KF-13 | 053-2 |
| Uトリガーをガード | kind uTriggerGuard（使用例なし ultimateMaxCost 付き） | 019-1 |
| Uトリガーで置かれた札の発揮 | onMilledFromDeck alsoByOpponentUTrigger・CP14-X01R | 042-1 |
| デッキは破棄されない | noDeckMillSuppression・BS24-X08 | 042-2・080-2 |
| 同じ系統の手札から召喚 | summon sameFamilyAsSelf・BS02-048 | 045-1・046-2・049-1 |
| 召喚時効果なし／トラッシュから召喚 | skipOnSummon・BS17-034／moveCards dest:"summon" | 034・040-2・X04-2 |
| ネクサスを無償配置 | deployNexus from:"trash"・BS17-049 | 062-1 |
| ヒット札の種類・コスト条件 | uTrigger hitBonus pick・SD22-X01 | X03-3・X04-3・X05-3・X07-2・X08-4 |
| バトル終了時の予約 | atBattleEnd・BS24-071 | 045-1 |
| 他の札の破壊時効果を発揮 | fireEffect trigger:"onDestroy" | 017-2 |
| 破壊時効果を封じる | triggerSuppression | 006-2・076-2 |
| 召喚時効果を封じる | immuneToOpponentSummonEffects | 068-2 |
| 系統・種別で数える | counter ownSpirits/ownFamily | 055-1・X05-2 |
| バーストを破棄 | discard from:"burst" | X06-4 |
| デッキの下に戻す | return to:"deckBottom" | X05-3 |
| 破壊された相手のコアをボイドへ | battleLoserCoresToVoid | X03-4 |
| シンボルを無いものとして扱う | symbolLoss | 081-2 |
| マジックを無償使用 | magicFreeGrant／castMagic | X07-2 |
| コアを置く（フィルター付き） | placeCores filter | 027-3・032-1・X03-2（from ownSpirits to self） |
| 系統を与える | familyGrant・BS21/BS07 | 043-2 |
| BP+自分のBP | bp amountCounter selfBp | 026-1 |
| ブロックのコア支払い | blockPayCost | 015-2 |
| 疲労状態でブロック | canBlockWhileRested・SD25-002-e2 | 058-1 |

### 既存の器に欄を1つ足せば書ける

| 部品 | 器・足す欄 | 使う節 |
| :-- | :-- | :-- |
| F1 名前で絞った自分のアルティメットをLv扱い | levelAs の target（effectDefContinuous.ts） | 005-3 |
| F2 コスト増減の対象に色・アルティメット | costDelta の target（effectDefCost.ts） | 010-1・010-2・041-1 |
| F3 手札の自分のカードのコスト置換に条件 | costMod mode:"set" に condition（effectDefCost.ts） | 007-1 |
| F4 手札のバーストを条件無視で発動 | activateBurstIgnoringCondition に from:"hand"（effectAction.ts） | 006-1 |
| F5 期間「このアタックの間」 | timedEffect の duration に "thisAttack"（effectAction.ts） | 006-2・053-3 |
| F6 ブロック義務にアルティメットを含む（真・激突） | mustBlock/mustBlockGrant に含む/除く軸（constraintDef.ts） | 052-2・072-1 |
| F7 軽減シンボル[極] | reductionAlsoColor に「極」と個数（effectDefCost.ts） | 064-1 |
| F8 破棄にアルティメットカードが含まれるか | ownDeckMilled に lastMilledHasUltimate（effectDefTrigger.ts） | 054-2 |
| F9 相手のマジックの効果内容で絞る | opponentMagicUsed に「アタックステップを終了する」欄（effectDefTrigger.ts） | 011-2 |
| F10 ドロー・コアステップの枚数に系統合計条件 | drawStepBonus/coreStepBonus の condition（effectDefContinuous.ts） | 038-2・038-4 |
| F11 手札の札をドローステップに使う | handActivated に timing:"draw"（effectDef.ts） | 017-1 |
| F12 耐性に状態条件（疲労・回復） | immunityGrant に condition（effectDefContinuous.ts） | 026-2・038-1 |
| F13 置かれた札が手札に戻る | onMilledFromDeck の then に returnThisToHand（effectDefTrigger.ts） | 080-1 |
| F14 トラッシュからエンドステップに召喚 | trashReturnAtEndStep に行き先 summon（effectDefContinuous.ts） | 012-1 |
| F15 バトル中・アタック中のBP上昇 | bpBuffAll に battling/attacking・keywordFilter（effectAction.ts） | 048-1・066-1・071-1 |
| F16 相手のスピリットがいない間ブロックされない | unblockableBy に条件（constraintDef.ts） | 059-3 |
| F17 N体を残して他すべて戻す | return deckBottom に leaveCount/countCounter（effectAction.ts） | X06-2・X06-3 |
| F18 相手がバーストをセットしていない条件 | aura/reductionGrant に opponentBurstNotSet | 027-1・078-1 |
| F19 消滅時のトリガー | TriggerEvent に onVanish（type.ts） | 020-1 |
| F20 効果で消滅したことも拾う | ownSpiritDestroyed に消滅を含む欄（effectDefTrigger.ts） | 002-1 |
| F21 破壊した合体のブレイヴが場に残った | fieldEvent に新出来事（fieldEvent.ts） | 074-2 |

### 本当に新しい部品（設計の3原則に従う）

| 部品 | 置くファイル・関数 | 使う節 |
| :-- | :-- | :-- |
| N1 個体コアの floor（お互いの効果で0個にならない） | logic/coreRemoval.ts + effectDefContinuous.ts の新 kind | 001-2・003-2・005-2 |
| N2 場のカードのコストをNとして扱う（braveCostZero の一般化） | effectDefContinuous.ts の新 kind + EffectModules.refreshLevelAsOverrides | 008-1・008-2 |
| N3 Uトリガー判定コストの加算（置かれた札のコスト+1/+2） | logic/uTrigger.ts + effectDefContinuous.ts の新 kind | 033-2・040-2・069-2 |
| N4 相手のリフレッシュステップに自分も行う | logic のステップ処理（refreshStep の呼び出し口） | 033-3 |
| N5 招雷（キーワード＋バトル終了時の自己破壊召喚＋召喚由来「招雷」） | types/keyword.ts + logic/keywords/shorai.ts（新）＋ summon 出来事の引数 | 045-1・046-2・049-1・047-3・051-1・063-1・082-1・X02-2・X02-3 |
| N6 破壊済みのスピリットの招雷を発揮する | effectAction.ts の新アクション + keywords/shorai.ts | 070-1 |
| N7 分身の重ね合わせ・分離（コスト/BP/シンボルの書き換え） | logic/keywords/bunshin.ts | 023-1・023-2・023-3 |
| N8 Uトリガーのヒットで召喚する枚数の変更（引数で渡す） | logic/uTrigger.ts + summon.ts | 013-2・X04-2 |
| N9 cantCombine による既存合体の自動分離 | logic の合体管理（EffectModules/brave の再適用） | 016-1・016-2 |
| N10 破壊されたとき手札に戻る置換 | logic/removal.ts + effectDefContinuous.ts の新 kind | 022-3 |
| N11 見た相手の手札のコストを効果に渡す | types/effectCounter.ts の新カウンタ + peek | 083-1 |

## 2. 単位の表

順番: U01 → U02（招雷の由来軸を使う）。U03〜U12 は互いに独立（下の「同時に回せない」だけ守る）。D1・D2 は最後。

| 単位 | カード | 新しい部品 | 触るエンジンのファイル | 同時に回せない |
| :-- | :-- | :-- | :-- | :-- |
| U01 招雷の心臓（青） | 045 テリー・046 バディ・047 アーチボルド・049 クリフォード・051 ジュニアス・070 海賊旗・082 サポートフラッグ | N5・N6 | types/keyword.ts, types/effectDefTrigger.ts, types/effectAction.ts, logic/keywords/shorai.ts(新), logic/summon.ts | U02 U04 U05 U07 U08 U12 |
| U02 造兵とバトル中BP（青・緑） | 048 パラキート・050 アダマント・062 ガラドルグ・063 レーヴェン・066 翠牙草・071 採掘場・083 ランダムボム・X02 デュラン・キッド・X08 オリハルコン | F15・N11 | types/effectAction.ts, types/effectCounter.ts | U01 U04 U12 |
| U03 赤のコアとコスト | 001 デブリ・ザード・003 ネオ・アーク・007 マキシマス・008 アパト | N1・N2・F3 | types/effectDefContinuous.ts, types/effectDefCost.ts, logic/coreRemoval.ts, logic/EffectModules.ts | U04 U06 U07 U09 U10 U11 |
| U04 赤のアルティメット支援 | 004 リューマン・ティーガー・005 ダークマター・006 ライトニング・053 エクス・キャリバス・X03 ガイ・アスラ | F1・F4・F5 | types/effectDefContinuous.ts, types/effectAction.ts | U01 U02 U03 U07 U09 U10 U11 |
| U05 赤の真・激突と軽減 | 002 ムーンボウ・052 ジークヴルム・064 惑星十字直列・072 アグレッシブレイジ・073 コールオブロスト | F6・F7・F20 | types/constraintDef.ts, types/effectDefCost.ts, types/effectDefTrigger.ts | U01 U03 U06 U07 U12 |
| U06 紫の合体とコスト | 009 アロケイン・010 ボーン・サーベルタイガー・014 エリゲイル・016 ダークヴルム・041 アサエル | N9・F2 | types/effectDefCost.ts, logic/EffectModules.ts, logic の brave 系 | U03 U05 U11 |
| U07 紫のステップとマジック | 011 ヴァサーゴ・012 ルーンマスターナーガ・015 モラックス・017 アイニ | F9・F14・F11 | types/effectDef.ts, types/effectDefContinuous.ts, types/effectDefTrigger.ts | U01 U03 U04 U05 U08 U09 U10 U12 |
| U08 紫のアルティメット | 013 フォカロール・054 バクルス・055 ベリト・074 ブレイヴクリメイション・X04 ベルゼビート | N8・F8・F21 | logic/uTrigger.ts, types/effectDefTrigger.ts, types/fieldEvent.ts, logic/summon.ts | U01 U05 U07 U10 U12 |
| U09 緑の分身 | 019 セセリ・020 フーガ・021 リカオスパーダ・022 ラッキーキャット・023 ナイトアイビス・024 ダンドリオン・025 グランディクワガー | N7・F19・N10 | server/src/type.ts, logic/keywords/bunshin.ts, logic/removal.ts, types/effectDefContinuous.ts | U03 U04 U07 U10 U11 |
| U10 白の超装甲とUトリガー判定 | 030 グレイガルム・033 ヴェルザンディ・034 ヒスイ・067 シールドニア・068 狩り場・069 パイプオルガン・040 ラクェル・X01 エンタープライズ | 超装甲（重装甲にアルティメット軸）・N3・N4 | shared/rules/resistance.ts, logic/uTrigger.ts, logic のステップ処理, types/effectDefContinuous.ts | U03 U04 U07 U08 U09 U11 |
| U11 白黄の状態とステップ | 026 フルングニル・027 ヘッツァー・038 アーシア・078 ホワイトクラック | F12・F18・F10 | types/effectDefContinuous.ts, types/effectDefCost.ts | U03 U04 U06 U09 U10 |
| U12 白黄のUトリガー周り | 042 ペンタン・059 イグドラシル・060 サラティ・061 クー・シー・080 パワーダウン・X06 グラン・ウォーデン | F13・F16・F17 | types/effectDefTrigger.ts, types/effectAction.ts, types/constraintDef.ts | U01 U02 U04 U05 U07 U08 |
| D1 データだけ（1） | 018 ハクビソード・028 ウル・ディフェンダー・029 スタードライアン・031 サンストーン・032 モビル・ゴレム・035 ウィズエル・036 ケリュネイアー・058 モノケロック・065 アンテノーラ・075 ポイズンシュート・076 ウィンドサークル・077 バインディングスケイル・079 ドリームリボン・X05 ビャク・ガロウ | なし | data/cards/BS25.json, テスト | なし |
| D2 データだけ（2） | 037 メイル・039 カリュドーン・043 コーギー・044 ゲッコ・ゴレム・056 カラカロッサム・057 アメンボーグ・081 ゴールデンカウンター・X07 イスフィール・CP14-X03〜X08（6枚） | なし | data/cards/BS25.json, テスト | なし |

並べて回せる組（ファイルが重ならない）: {U01, U03} / {U02, U03} / {U04, U05} / {U06, U07} / {U05, U09} / {U10, U12} / {U11, U12} / {U08, U11}

## 3. 確かめること（判断しない。実装時に確認する）

1. 「このアタックの間」（006-2・053-3）: 処理順の表は新期間と読めるが、ブロックされたときの予約（grantTrigger onBlocked）なら duration:"battle" で足りるかもしれない。F5 が本当に要るか。
2. X01-3「BPを比べ相手だけを破壊したとき」: 表は「予約の器が無い」と読めるが、trigger onBattleWin／kind battleWon がある。ブロック側・アルティメット相手でも発火するか。
3. 030-1: fieldEvent ownSpiritBattleLost の主体にアルティメットが含まれるか（fieldEvent.ts のコメントは「スピリット」と書く）。
4. 069-1: placeUnderSelf がネクサス発生源で使えるか（手本 BS23-018・BS19-X02 はスピリット）。使えなければ欄が1つ要る。
5. 074-2「相手がブレイヴをフィールドに残したとき」: 既存の出来事（ownBraveOnlyDestroyed 等）で拾えるか。拾えなければ F21。
6. 015-2: blockPayCost の支払いが「相手のフィールドのコア1個をトラッシュに」の文言と一致するか（blockReserveToTrash はリザーブのみ）。
7. 063-3「コスト1/2/3/4の相手のスピリット1体ずつ」: destroy の filter でコストの列挙（in）が書けるか。
8. X05-4「バトル解決時に〜デッキの下に戻す」: 表は新部品と読めるが、grantTrigger onBattleResolve が使えるか。
9. 055-1「自分のアルティメット1体につき」: counter ownSpirits {kinds:["ultimate"]} を removeCores の countCounter として使えるか。
10. 002-1「消滅/破壊されたとき」: ownSpiritDestroyed に消滅が含まれるか。含まれなければ F20。
11. 047-3「このスピリットを破壊することで、そのスピリットを疲労状態でフィールドに残す」: reviveOnDestroy の cost に「発生源自身を破壊する」が書けるか。
12. 013-2 と X04-2: ヒット効果の召喚枚数を、013 の効果から X04-2 の summon の引数で渡せるか（state に置かない）。
13. 処理順の表が「無い」としていたもののうち、BS24 で既に入っていたもの: ownUltimateAttacked（004-3）・ownSpiritSummoned のアルティメット（036-1）・ownUTriggerHit（050-2・066-2）・ownSpiritBlocked の partnerFilter（064-2）・treatAsUnblocked levelAtLeastBlocker（061-2）・maxBp:"selfBp"（053-2）・uTriggerGuard（019-1）・onMilledFromDeck の alsoByOpponentUTrigger（042-1・080-1）。表の読みと器の現状の食い違いはこの通り。

## 4. 実装の記録

- D1：13枚を入れた（2026-12-03、Large 4）。**X05 ビャク・ガロウは外した**：X05-4「バトル解決時（BP を比べる前）にデッキの下に戻す」の予約が既存の atBattleEnd（BP 比較後）・onBattleResolve（ブロックされないと来ない）のどちらでも書けない。確かめること 8 と合わせて、予約の部品を作る単位で入れる

## 5. 赤の使い回し（2026-12-03 ユーザー指摘を実装と照らして決めた。実装役はこの行を優先する）

| 節 | 書き方 | 手本 |
| :-- | :-- | :-- |
| 001-2・003-2・005-2（お互いの効果でコアは0個にならない） | N1 は作らない。constraint `coresProtected`（X007-e1・BS13-X03-e3）に「1個は残す」の欄を足す（取れるだけ取り、最後の1個で止まる。原因は効果だけ・両陣営） | X007-e1 |
| 002-1（スピリット/アルティメットの効果で消滅/破壊されたとき） | 自身の破壊誘発 `onDestroy` の `when` に、発生源の種類で絞る欄（自分・相手どちらの効果も。既存の `opponentEffectSourceTypes` の両陣営版）と、消滅も含める欄を足す。BP 比べの破壊では出ない | onDestroy の when.byOpponentEffect・opponentEffectSourceTypes |
| 003-3（アルティメットがいるとき BP+5000 し1枚ドロー） | 既存の `if`（ownSpiritMatches kinds ultimate）＋ timedEffect bp（battle）＋ draw。新しい部品なし | KF-14-e2（if＋timedEffect bp） |
| 005-3（「ガイ・アスラ」のアルティメットすべてを Lv6 として扱う） | `levelAs` の `nameContains` に `kinds`（今は ownSpiritsByFamily 限定）を使えるようにする欄の広げ。Lv の書き換え自体は既存 | levelAs（effectDefContinuous.ts）・BS21-X08-e1 |
| 006-1（手札のバースト持ちを条件無視で発動） | 既存 `activateBurstIgnoringCondition` の `from` に "hand" を足す（F4 のまま） | BS18-016-e1 |
| 006-2（相手の破壊時効果を発揮させない） | 既存 `suppressTrigger`（BS25-076-e2・BS04-093-e1）。期間は表の読みのとおり | BS25-076-e2 |
| 008-1・008-2（「新生」のアルティメットすべてをコスト6/7として扱う） | N2 は作らない。`costDelta`（BS11-017）に「N にする」の欄と系統・種別の絞り込みを足す。phaseTurn は既存 | BS11-017 |
| 064-1（軽減シンボル[赤]1つを[極]としても扱う） | 既存 `reductionAlsoColor`（BS22-071-e2）。color に "ultimate"（SymbolMark にある）と「1つだけ」の欄 | BS22-071-e2 |
| 072-1（BP+3000 と【真・激突】の付与） | timedEffect の bp と、アタック時の誘発の付与で opponentMustBlock includeUltimate（SD26-005-e3 と同じ中身）。新しい部品なし | SD26-005-e3 |
| 073-1（トラッシュのコスト7以下の赤のカードを手札に戻す） | 既存の手札に戻す＋コスト・色・種別の絞り込み。005-1 と同じ形 | 005-1 |
| X03-4（破壊された相手のコアはボイドへ） | 既存 `destroyedCoresTo` to void（BS10-X01-e3 と同文） | BS10-X01-e3 |
| X03-2（自分のスピリットのコアすべてをこのアルティメットに置き、1個以上置かれたらライフ1） | 既存 placeCores（from ownSpirits・to self・all）＋ `if`。書けなければ報告 | — |
| X03-3（【クリティカルヒット】） | 既存 uTrigger の `hitBonus`（SD22-X01） | SD22-X01 |
- D2：13枚を入れた（Large 4）。**037 は外した**（継続効果の「〜いるとき、かわりに」に条件の否定が無い）。004-2・027-2・037-2 が同じ表記なので、U04 で AuraCondition に `{ not }` を足し、037 も U04 に入れた。027-2 は白の単位でこれを使う

## 6. 紫の使い回し（2026-12-03 ユーザー指摘を実装と照らした）

| 節 | 書き方 | 手本 |
| :-- | :-- | :-- |
| 009-2（相手による破壊時、手札の紫のスピリットカードを破棄することで疲労状態で残る） | 「ことで」の既存の形。払うものだけ替える | BS24-X02-1 |
| 010-1・010-2（このターンの間、紫のアルティメットすべてのコスト+1） | 赤 008 と同じ `costDelta` の欄（絞り込み・種別）を、期間つきで使う | BS11-017・U03 |
| 011-2（相手がマジックの「アタックステップを終了する」効果を発揮したとき） | 既存の「相手がマジックを使ったとき」の誘発（opponentMagicUsed）に、使ったマジックの効果の中身（アタックステップの終了を持つ）で絞る欄を足す | opponentMagicUsed・magicPick |
| 013-2（ベルゼビートのUトリガーがヒットしたとき、召喚を2枚にできる） | BS26-X05-3 ライオドラスと同じ種類（ヒットが決まった時点から、【トリガーカウンター】より前に効く「ヒットしている間」の常時効果。CONFIRMED_RULES 195行）。条件は既存の AuraCondition `uTriggerHitting`。ヒット効果の召喚の枚数をこの常時効果から読む欄を1つ足す | AuraCondition uTriggerHitting |
| 014-2（アルティメットがいるとき、さらに疲労状態の相手1体を破壊） | 既存の `if`（ownSpiritMatches kinds ultimate）＋ destroy | BS24-009-e1 |
| 015-2（フラッシュ、「冥主」1体を破壊することで1枚ドロー） | 既存の「ことで」（pay）。新しい部品なし | — |
| 016-1（合体スピリットのブレイヴすべてを破壊） | 既存のブレイヴの破壊を、対象すべてにする。相手の【装甲：紫】のブレイヴは壊れない（Q4755） | — |
| 016-2（スピリットすべては合体できない） | 既存 constraintGrant cantCombine（BS22-018-e2・e3）。**【装甲：紫】を持つスピリットは合体できる**（Q4756。表の誤りを 12-03 に直した）。装甲の効果を受けない判定に乗せる | BS22-018-e2 |
| 017-2（自分のスピリットすべての破壊時効果を、破壊させずに発揮できる） | 既存 `fireEffect` trigger:"onDestroy" | — |
| 054-1（相手の「デッキ破棄効果」で自分のデッキからアルティメットカードが破棄されたとき） | Uトリガーは含まない。既存の「デッキから破棄されたとき」の誘発（ownDeckMilled／onMilledFromDeck の手本）に、破棄されたカードの種類（アルティメット）の絞り込みを足す | ownDeckMilled |
| 054-3（コアを1個だけになるようにリザーブへ） | 既存 removeCores count:"all"＋leaveAtLeast:1 | BS20-013-e2 |
| 055-1（自分のアルティメット1体につき、相手のコア1個をリザーブへ） | 既存 removeCores の数をカウンタ（自分のアルティメットの数）で | — |
| 055-2（Uトリガーヒット時、疲労状態の相手を破壊することで手札に戻る） | 既存の uTrigger の hit に「ことで」（pay）＋手札に戻す | — |
| 065-1（ステップ開始時、手札1枚を破棄することで BP+2000） | 既存のステップ開始時＋「ことで」＋ timedEffect bp | — |
| 074-1（破壊の後、相手がブレイヴをフィールドに残したとき2枚ドロー） | 条件を満たしたら追加効果のマジックの形：destroy の後の `if`（`cond.last` で「ブレイヴが残った」を読む）。破壊の結果は action の戻り値で渡す（原則3） | BS12-053-e1 |
| X04-3（【クリティカルヒット】相手1体のコアすべてをトラッシュへ） | 既存 removeCores all。「0個にならない」系の耐性で止まるのは既存の判定に任せる | — |
| X04-4（アタックでライフを減らしたとき、疲労状態の相手1体を破壊） | 既存 fieldEvent `ownSpiritDealtLife`（発生源自身か自分のスピリット）＋ destroy。**誘発が先で、ライフ減少後のバーストはその後**（2026-12-03 ユーザー。CONFIRMED_RULES §7）。今のエンジンはバーストの発動（battleResolve.ts の runLifeDamageStep step0）が先なので、エンジンの直しが要る（既存カードの順番も変わる。別の PR） | BS06-X22 |

## 7. 緑・黄・白・青の使い回し（2026-12-03 ユーザー）

元の判定は BS25_REVIEW_green_yellow.md・BS25_REVIEW_white_blue.md。「欄の追加」の20件は見直し役の判定どおり。

| 節 | 決定 |
| :-- | :-- |
| 019-1・042-1・080-1・040-2・069-2・033-2 | 「Uトリガーで置かれた」は1つの部品にまとめる。019-1 はヒットの判定を書き換えず、判定の時点でUトリガーでトラッシュに置かれていればガードになる（確定規則 §7） |
| 040-2・069-2・033-2 | 置かれたカードのコスト増減は新しい部品（3枚で共有。069-2 は「ことで」を付けるだけ） |
| 023-1 | 重ねる【分身】は新しい部品 |
| 066-2 | 「Uトリガーがヒットしたとき」の誘発（ヒット時誘発）を新しく作る。順番は確定規則 §7 の①〜⑤（例外は 013・BS26-X05 だけ） |
| X05-4 | 新しく作る。タイミングは「バトル解決時にブロックされなかったものとして扱う」（SD02-016 `treatAsUnblocked`、battleFlow.ts）と同じ所に寄せる |
| 033-3 | 新しく作る。お互いの回復は同時、リフレッシュステップの誘発はターンプレイヤーが順番を選ぶ（確定規則 §7） |
| 083-1 | 欄の追加。相手の手札1枚を見る器 `peekOpponentHand`（effectAction.ts:148）が既にあるので、見たカードのコストを後ろに渡す欄を足す |
