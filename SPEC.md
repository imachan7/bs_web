# 実装仕様・開発メモ

このファイルは bs-web の仕様・実装状況・今後の課題をまとめる開発用ドキュメント。
仕様が固まったり実装が進むたびにここへ追記していく。
（データ構造そのものの定義は [data.md](./data.md)、公開用の紹介は [README.md](./README.md)）

⚠️ ここには `REFACTOR.md`（共有ルール層の抽出と `resolveAction` の分割）へのリンクがあったが、
**その文書は既に削除されている**（リンク切れだった。2026-07-31 に除去）。共有ルール層への一本化は
`3f02796` で完了済み（2章の冒頭を参照）、`resolveAction` も `server/src/logic/actions/` へ分割済み。

**先行設計（いずれも設計のみ・実装未着手）**: [BRAVE.md](./docs/design/BRAVE.md)（ブレイヴ。§11＝異魔神ブレイヴ）・
[ULTIMATE.md](./docs/design/ULTIMATE.md)（アルティメット）・[SOULCORE.md](./docs/design/SOULCORE.md)（ソウルコア）・
[BURST.md](./docs/design/BURST.md)（バースト）。**Wiki を出典に「確定した事実」と「未確定」を分けて記録**してあり、
実装順の依存関係は ULTIMATE ↔ SOULCORE が `minLevelCores` を共有、異魔神ブレイヴは BRAVE の
データモデル選択に影響する（詳細は各文書の §0）。

**2026-08-24：ブレイヴの設計を実装着手前に見直し、3点を確定した**（BRAVE.md 冒頭の表）。
① 合体中ブレイヴの置き場は**参照方式**（`field.combinedBraves` ＋ `braveRefs`。異魔神が乗る）／
② 分離時のコアは**プレイヤーに選ばせる**（支払いモードの起点を1つ足す。簡略化しない）／
③ **エンジンを先に作る**（ブレイヴのカードはプールに1枚も無い＝BS10以降が未取り込み）。
着手時は BRAVE.md §12「実装前に確認を取る論点」の7件を先に片付けること。

---

## 1. カードプール

`data/cards/BS01.json`〜`BS13.json` に第一弾〜第十三弾の全 **1464枚** を収録（弾ごとに分割済み。
読み書きは `data/loadCards.ts` の `loadAllCards()` / `loadCardsBySet()` を通すこと）。

**⚠️ この章の弾ごとの節は第八弾までしか無い。** 第九弾以降は各弾の計画書
（`docs/design/BS10_PLAN.md`〜`BS13_PLAN.md`）に、確定した解釈と器の一覧がある。

Wiki からの取り込みは `scripts/fetch_wiki_cards.py` に常設化した（弾ごとに `--set` / `--refer` / `--pages` を渡す）。
`--verify` を付けると既存 `data/cards.json` と全項目を突き合わせて差分を報告するので、
**パーサーを変更したら既存の弾で差分0を確認してから新しい弾に使うこと**
（BS04 118枚・BS03 153枚・BS05 88枚で差分0を確認済み。BS02 のみ既知の Wiki 表記ゆれ1件）。

### 第一弾（BS01・136枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 赤 | 25 | 2 | 7 | 39 |
| 紫 | 20 | 2 | 7 | 30 |
| 緑 | 21 | 2 | 7 | 38 |（※ 緑は欠番込みで集計）
| 白 | 18 | 2 | 7 | 28 |
| Xレア | 4 | - | - | 4 |

- 取得元: [バトスピ Wiki リスト解析](https://batspi.com/index.php?cmd=listcard&sdan=BS01)
- 取得方法: `curl` で全ページ（`&rowid=...&pcnt1=N`）のHTMLを取得し、要約を介さず原文をパース
- **BS01 のリストには欠番が18件ある**（構築済みデッキ「混沌の守護神」等でのみ配られたカード）。
  リスト解析には出てこないので、必要になったものだけカード個別ページから取り込む
  （2026-08-16 に BS01-104 千本槍の古戦場を追加。SD04 デスクロスブーストの構成に必要だった）
- 各カードが持つ情報: コスト・軽減シンボル・系統・各レベルのコア数とBP・シンボル・効果テキスト（原文）・レアリティ・禁止フラグ・構造化済み効果（`effects`）

### 第二弾：激翔（BS02・115枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 黄 | 28 | 4 | 8 | 40 |
| 赤 | 13 | 2 | 4 | 19 |
| 紫 | 13 | 2 | 4 | 19 |
| 緑 | 12 | 2 | 4 | 18 |
| 白 | 13 | 2 | 4 | 19 |

（Xレア4枚 BS02-X05〜X08 は各色の内訳に含む。通常ナンバーは 001〜111 で欠番なし）

- 取得元: `https://batspi.com/index.php?cmd=listcard&sdan=BS02&refer=第二弾：激翔`（`refer` パラメータ必須、
  `rowid=59632&pcnt1=1..3` の3ページ。1ページ50枚）
- 新色 **黄** が追加（`Color` 型は当初から対応済み。デッキビルダーのフィルタ/プリセット・
  ロビーのデッキ選択・CSS の色クラスも黄対応済み。青は第三弾で登場予定のため未使用）
- 禁止カード4枚: BS02-063（冥犬ケルル・ベロス）・BS02-085・BS02-097・BS02-099
- 新キーワード: **【装甲：色】**（指定色の相手スピリット/ネクサス/マジックの効果を受けない）、
  **【呪撃】**（ブロックした相手スピリットをバトル終了時に破壊）— **実装済み**（2章のキーワード表を参照）
- 構造化の進捗: キーワード5枚＋赤・紫15枚＋緑・白11枚＋黄6枚＋エンジン小拡張バッチ8枚
  （BS02-004/018/019/061/071/075/084/106。cantAttack・recovered指定アタック・levelFilter・
  色フィルタ・系統カウンタ・refreshAllByCost・destroyOwnByCost を新設）＋キーワード付与バッチ3枚
  （BS02-089/100/X05。grantKeyword・keywordGrant・aura keywordFilter を新設）＋バッチ2の4枚
  （BS02-009/013/024/X06。anyNexusDestroyed・onBlocked・destroyExhausted anySide・
  exhaustAllByLevel・destroyAllExceptChosenColors を新設、ケンドラゴス e2 追加）＋バッチ3の7枚
  （BS02-006/016/050/058/067/102/107。bpEqualsSelf・onBattleEnd/destroySelf・lifeDamageToVoid・
  reductionGrant・refireSummonEffect を新設）＋バッチ4の11枚（BS02-027/034/043/057/072/080/081/
  097/099/101/110。recoverMagicFromTrash・trashCoresToSpirit・grantKeywordAll・aura の
  phaseTurn/minCores・fieldEvent ownMagicUsed・トリガー onLifeDealt・ターン限定全体制約
  turnConstraints/banActByCostThisTurn を新設）＋バッチ5の9枚（BS02-031/035/048/062/068/069/086/
  095/X07 と太古の断層の追加エントリ。aura costFilter・unblockableBy costNot・noRestWhenBlockingColor・
  selfCoresAtDestruction カウンタ・costMod の cardType/side/phaseTurn 拡張・immunityGrant＝マジック効果耐性・
  deployNexus・sacrificeNexusThenWipeEnemyNexusCores を新設）＋バッチ6のレベル置換3枚
  （BS02-002/073/085。CardInstance の levelAsContinuous / levelOverrideThisTurn、kind "levelAs"、
  refreshLevelAsOverrides 事後フック、levelOverrideOpponentNexuses を新設。currentLevel/levelOf が
  上書きを優先参照、rawLevel で発生源の再帰回避）＋バッチ4のデータ入れ忘れ修正1枚（BS02-081
  緑芽吹く原野＝ownMagicUsed のエンジンだけ実装されデータ未登録だった）＋バッチ7の系統付与・無料召喚
  （BS02-054 ポム・082 尖兵の familyGrant/aura familyFilter、034 トレントン・048 アースガルドの
  summon{from:"hand"}。spiritHasFamily で系統参照を状態対応化）＋波1（2026-07-18 再開。
  波1a: プレシオス・ラングリーズ・スクルディアe1・花の子リップ・決闘台地e2 —
  destroyAllNexusesExceptChosenColors・destructionCoresToOwnSpirit・noRefresh・
  fieldEvent ownSpiritBlocked/condition・levelOverrideTarget・refreshOne all を新設。
  波1b: オベロe1・デストロードe2・ミカファールe1・スレイプホース — AuraCounter ownNameIncludes・
  lastBattleDestroyedCores・deckReveal countPer/pickAllOfType・kind magicBuffBonus を新設。
  副産物として aura の phaseTurn が target:"self" で無視されるバグを修正）＋波2の pendingChoice 基盤
  （コキュートスを構造化。2章の「効果解決中のプレイヤー選択」を参照）＋波3a（エンジェルボイス＝
  BattleState.compareByLevel の Lv比較バトル、ケン＝kind effectGrant の誘発効果付与、クラン＝
  instHasCost の「コストとしても扱う」（2026-07-31 に kind "alsoCostGrant" の継続効果へ移行）、魔導書e2＝kind drawDouble の効果ドロー倍化）の
  計95枚＋波3b（チャガマル・紫水晶の森・鏡の回廊e1＝kind reviveOnDestroy による破壊への割り込み復活
  （destroySpirit に破壊文脈を伝播、「できる」は常時発動の簡略化）、アディショナルカラー・クルーク＝
  pendingChoice の kind:"option"（ボタン選択UI）と tempColors・instHasColor。クルークの系統付与は
  2026-07-31 に継続効果へ移行し、tempFamilies は廃止）の
  計100枚＋最終波（クロスシザース＝coresLinkedTo/coresOverride のコア数リンク choice、夢魔の寝所＝
  exhaustOnManualCoreAdd（手動コア増加の検知）と constraintGrant（制約の付与。activeConstraints が
  フィールド発生源からの付与も合成）、ケルル・ベロス e1＝既存 constraint のみ）で
  **効果文を持つ全103枚の構造化が完了（2026-07-18）**。
- 未対応として残る効果は2つのみ: ケルル・ベロス e2（強奪。禁止カードのため優先度なし）と
  紫水晶の森 Lv2（ステップ終了時ドロー。ステップ終了フック不在）
  ※ 2026-07-24 追記: 手元ゾーン実装により マジックブック main（手札マジック→手元＋ドロー）と
  ミカファール Lv2（手元/手札マジック無償使用）も構造化完了（2章「手元ゾーン」参照）
  ※「このスピリットの〜時に勝ったとき」系は battleWon（持ち主の全スピリット勝利で発火）ではなく
  `triggered onBattleWin + heading`（自身の勝利のみ）で構造化すること（BS02-036/041 で修正済みの罠）
- BS02-X06 の効果文はリストページで「Lv2」と「スピリットすべてを疲労させる。」が
  `<br>` で分断されていたが、個別ページで「Lv2スピリットすべてを疲労させる。」（レベル2の全スピリット疲労）が
  正であることを確認し修正済み
- 軽減シンボルは「コスト(軽減数)」表記から自色×個数で再構成（BS02 は全カード単色）

### 第三弾：覇闘（BS03・153枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 青 | 32 | 5 | 9 | 46 |
| 黄 | 23 | 3 | 7 | 33 |
| 赤 | 12 | 2 | 4 | 18 |
| 紫 | 12 | 2 | 4 | 18 |
| 緑 | 13 | 2 | 4 | 19 |
| 白 | 13 | 2 | 4 | 19 |

- 取得元: `cmd=listcard&sdan=BS03&refer=第三弾：覇闘`（4ページ・BS02 と同じパーサーを流用。
  複数レアリティ表記「C,R」対応を追加）。通常001〜141＋Xレア X09〜X12、欠番なし
- 新色 **青** 追加（UI・デッキビルダー・CSS 対応済み）。禁止カード: BS03-030 の1枚
- 新キーワード **実装済み**: **【粉砕】**（`funsai`。アタック時、相手のデッキを上からこのスピリットの
  Lvと同じ枚数トラッシュへ。millDeck。デッキ0でも敗北はドロー不能時のみ）・
  **【光芒】**（`kobo`。バトル終了時、自分がこのバトルで使用したマジックカードをトラッシュから手札へ回収。
  BattleState.usedMagicCardIds で追跡、全バトル終了経路で解決）。
  キーワード保持カードは粉砕3枚・光芒4枚（他は参照のみ）。激突は今弾も未収録
- 構造化の進捗: キーワード7枚＋赤・紫バッチ21枚（全文10・部分11。スキップ9枚の未対応概念は
  課題リストに集約: コア数フィルタ破壊・バニラ参照・手札公開・動的Lv/BP比較・シンボル付与など）の
  計28枚＋緑・白バッチ13枚（全文8・部分5。スキップ19枚の主因: 各種Perアクションのカウンタが
  固定的・付与系kindにcolorFilterが無い・バニラ参照など）＋エンジン拡張バッチ8枚
  （EffectCounter 統一＝Per系アクションのカウンタを12種に一般化、keywordGrant/effectGrant の colorFilter、
  exhaust の levelFilter。BS03-030/031/032/036/046/048/128/X10）＋黄バッチ14枚（全文5・部分9。
  スキップ12枚の主因: 色/名前の継続付与・トリガーの色条件ゲート・マジック無償化・疲労免疫など）の
  計62枚＋青バッチ13枚（全文6・部分7。スキップ22枚の最多要因は「相手のデッキを◯枚破棄」の
  汎用ミルアクション不在＝8枚前後。ほか手札加入検知・任意コスト誘発・効果無効など）の
  計73枚＋仕上げ拡張バッチ（mill/millPer・EffectCounter ownColor・bpBuffAll familyFilter・
  deployNexus all を新設、BS03-073/087/097/100/144/145/148/X12）の計78枚＋条件ゲートバッチ10枚
  （2026-07-21 再開。triggered condition に ownFieldHasColorSpirit/ownFieldHasColorNexus/
  targetSameLevelAsSelf、magic condition ownFamilyCountAtLeast、AuraCondition ownHasKeyword、
  新アクション destroyAllNexusesWithCores・voidCoreToAllOwnByFamily・voidCoreToTarget・
  refreshByFamilyAuto を新設。BS03-004/007/008/035/056/057/065/126/129/149。
  refreshByFamilyAuto は「系統1つを指定」を疲労中スピリットの最多系統の自動指定で簡略化）の
  計88枚＋粉砕連動バッチ4枚（BS03-086/090/115/117。粉砕解決を resolveFunsai に共通化し、
  fieldEvent "ownFunsaiMilled"（repeatPerCount で「置かれるたび」対応）・kind "funsaiBonus"＝
  破棄枚数修正・kind "funsaiOnBlock"＝ブロック時にも粉砕発揮・levelAs 拡張
  （target ownSpiritsByKeyword／treatAs "max"／phase・turn／condition anyFieldHasColorSpirit）を新設。
  millDeck が実破棄枚数を返すようになった）の計92枚＋バニラ参照バッチ6枚
  （BS03-102/104/106/108/111/114 の各色ネクサス群。isVanillaCard＝効果原文が空のカード判定を新設し、
  aura vanillaFilter・reviveOnDestroy の when byBattle/byBattleKillerLevel と revived toHand・
  fieldEvent vanillaOnly/byBattleOnly・battleWon の role "any"/turn/vanillaWinnerOnly/selfMode "source"・
  refreshOne vanillaFilter・levelAs ownSpiritsVanilla/coresScaled・
  globalConstraint ownNexusIndestructible（バニラ数条件付き）を追加。
  DestroyContext.battle に attackerLevel を伝播。運命分かつ岐路 e2 の「自分か相手のスピリット1体を疲労」は
  相手側のみに簡略化）の計98枚＋任意コスト支払いバッチ5枚（BS03-033/088/092/107/124。
  新アクション selfBuffByHandDiscard・grantKeywordToHandCard・coreTradeToOpponentTrash、
  reviveOnDestroy の keywordFilter・cost.reserveOneToTrash・phaseTurn turn:"both" を新設。
  PlayerState.tempHandKeywordGrants で手札カードへの一時キーワード付与を管理し、
  RuleValidator の神速召喚判定とクライアントの手札フラッシュ使用可能ハイライトの双方に反映
  （副次効果として、既存の神速持ちカードもクライアントから手札フラッシュ召喚が操作可能になった＝
  従来はサーバーのみ許可でクライアントUIが未実装だった潜在バグの修正）。
  果て無き地平線 e1（Lv1スピリットがLv2BPを参照するBP参照元の置換）は未対応のためスキップ）の
  計103枚＋マジック制約バッチ5枚（2026-07-24。BS03-069/075/079/113/116。
  kind "magicRestriction"＝oncePerTurnAll（フォクシン）／noReductionOpponent（イワトビペンタン）／
  colorLockOpponent（力奪う凱旋門 e1）を新設し validateCastMagic / effectiveCost に反映
  （noReduction はクライアントのコスト表示にもミラー）。fieldEvent "opponentHandAdded"
  （notifyHandGained をドロー・トラッシュ回収・バウンス・deckReveal 等の手札追加11箇所に配線、
  repeatPerCount で枚数連動）と familyFilter（英雄の喪失 e2＝勇傑）を追加。
  GameState.magicUsedThisTurn を新設。凱旋門 e2（コスト無償化の打ち消し）は概念未実装のためスキップ。
  マードックの「フィールド/リザーブから」はフィールドのみに簡略化）の
  計108枚＋条件付き誘発バッチ6枚（BS03-021/027/040/050/082/101。
  lastBattleDestroyedLevel＝破壊ブロッカーLvの記録と exhaustAllByLevel の動的Lv対応、
  FieldEvent "ownNexusDestroyed"、fieldEvent condition "selfIsAttacking"、
  reductionGrant keywordFilter、refreshOne familyFilter、kind "coreStepBonus"
  （カード名そろい条件つきコアステップ増加）、voidCoreToOwnNexuses を新設）の
  計114枚＋色・シンボル・レベル操作バッチ4枚（BS03-053/058/121/141。
  CardInstance.colorsAsContinuous（kind "colorAs"、フラットフェイス。レベル表記は完全一致で有効。
  ティングリーは 2026-07-31 に colorAs target:"ownAll" の継続効果へ移行）・
  tempExtraSymbols（ダブルハート。ライフダメージとコスト軽減シンボル集計に反映）、
  アクション addSymbolThisTurn・levelUpThisTurn（ビルドアップ。
  最大Lvキャップ）を新設。ダブルハート/ビルドアップの「自分か相手のスピリット1体」は
  自分側のみに簡略化）の計118枚＋新概念バッチ4a の5枚（BS03-047/095/112/131/139。
  kind "exhaustImmunityGrant"＝相手効果の疲労免疫（トランプの王国。exhaust系3経路にガード）・
  kind "lifeDamageNegate"＝非ブロックアタッカーBPが発生源以下ならライフ減少無効（フレイア）、
  アクション discardOpponentDownTo（オリバー。捨てる側選択の discardOpponent に委譲）・
  bpBuffByExhaustOwn（ユナイテッドパワー。2段choice）・exhaustOpponentToMatch（セイムタイアード）を
  新設）の計123枚＋最終バッチ4b の4枚＋凱旋門e2（BS03-064/085/109/138 と BS03-113 e2。
  kind "magicFreeGrant"＝色指定マジック無償化（バロッサ）と magicRestriction "noFreeCastOpponent"＝
  無償化打ち消し（凱旋門 e2。これで凱旋門は完全構造化）、levelAs の sourceLevels 完全一致・
  target "opponentNexusesAll"（ウッド・ゴレム＝相手ネクサスをLv1扱いにして「Lv2効果は発揮されない」を
  表現。レベル表示も1になる簡略化）、FieldEvent "ownSpiritCoresRemovedByOpponent"（極光の大地 e1。
  コア除去6アクションに actorPid 伝播）・coreStepBonus condition ownFieldHasFamily（同 e2）、
  アクション swapBattler（テレポートチェンジ＝バトル参加スピリットを疲労状態の自分のスピリットと
  入れ替え）を新設）の計 **127枚** / 効果文持ち128枚。
- **BS03 の構造化はこれで完了（2026-07-24）**。同日中に公開ゾーン「手元」を実装し、
  最後まで表示のみだったエクリア（BS03-016）も構造化済み（2章「手元ゾーン」参照）。
  部分構造化で残るのは果て無き地平線 e1（Lv1スピリットのLv2BP参照）のみ

### 第四弾：龍帝（BS04・118枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 青 | 19 | 3 | 6 | 28 |
| 赤 | 12 | 2 | 4 | 18 |
| 紫 | 12 | 2 | 4 | 18 |
| 緑 | 12 | 2 | 4 | 18 |
| 白 | 12 | 2 | 4 | 18 |
| 黄 | 12 | 2 | 4 | 18 |

（Xレア4枚 BS04-X13〜X16 は各色の内訳に含む。通常ナンバーは 001〜114 で欠番なし。全カード単色）

- 取得元: `cmd=listcard&sdan=BS04&refer=第四弾：龍帝`（3ページ・BS02/BS03 と同じパーサーを流用。
  タイプ行の「(禁止カード)」「(制限カード<1>)」表記への対応を追加）。**cards.json へ追加済み（2026-07-24）**
- 禁止カード4枚: BS04-088（栄光の表彰台）・BS04-089（グレートリンク）・BS04-096（インフェルノアイズ）・
  BS04-105（トリックプランク）。**制限カード1枚**: BS04-082（侵されざる聖域、1枚制限）—
  カードデータに `limitCount: 1` を新設（**現在は適用しない**。§5.5 の禁止・制限の適用ポリシー参照）
- 新キーワード **【転召：コストN以上/トラッシュorボイド】**: 召喚コスト支払い後、自分のコストN以上の
  スピリット1体の上のコアすべてを指定先に置かなければならない。保持8枚＝六帝サイクル
  （BS04-010/020/031/044/055/073、コスト5以上/トラッシュ）＋ Xレア2枚（X13/X15、コスト6以上/ボイド）
- **ダブルシンボル初登場**: シンボル2つ持ち8枚（転召持ちと同一）。`symbol` 配列は2要素
  （ライフダメージ・シンボル集計のエンジン対応は要確認）
- 装甲の複数色表記が初登場: BS04-034（装甲：赤/緑）・BS04-082（装甲：紫/緑/白/黄/青、付与型）
- 既存キーワード保持: 神速4・粉砕3・覚醒4・呪撃3・光芒3・装甲3。激突は今弾も未収録
- 効果文なしのバニラ21枚（効果文持ち97枚）
- 構造化の進捗: 転召8枚（基盤エンジンバッチ。上記）＋キーワードバッチ11枚
  （soku/awaken/jugeki/armor/funsai/kobo の keyword エントリ＋セブンスポット coreBonus・
  シャドウジャグラー破壊時ドロー）＋赤・紫バッチ（全文3枚: カメレウィップ・ゾン・サウル・アゼル、
  部分9枚: ドラグノ近衛兵・バ・ゴゥ・ダンピール・ケツァルカトル・魔影街・ドラゴンズラッシュ・
  ヴェノムショット・X13・X14。データのみ・既存アクションの範囲）
- 緑・白バッチ（全文4: ファル・コンドル・槍蟲ルカニドス・オッドセイ・ジャングルロウ、
  部分3: スカラベール・ワルキューレ・ヒルド・フルアッド）＋副産物として **onBlock トリガーの欠陥修正**
  （fireTrigger が targetInstanceId＝アタッカーを渡しておらず targetSameLevelAsSelf 等の対象条件が
  発火しなかった。修正のうえフェンリルキャノンMk-II e2 を構造化）＋黄・青バッチ
  （全文7: BS04-051/067/068/071/074/111/113、部分9: 050/053/065/084/087/105/106/108/109）で
  **全色一巡完了（2026-07-24）**
- 赤・紫バッチのスキップ（新概念が必要。エンジン拡張バッチの設計候補）:
  自陣キーワード有無の triggered 条件（001）・コストフィルタ付き破壊/疲労破壊（011/017/021）・
  手札任意破棄→枚数連動（022/094）・ネクサス無条件全破壊（011）・手札枚数条件 step（018）・
  系統OR配列の aura/bpBuffAll（076）・reductionGrant 系統フィルタ（077）・ドロー枚数修正（079）・
  一時トリガー付与・トリガー付け替え（007/008/090/092/093）・シンボル数条件/制限マジック（091/096）・
  相手コア単体ボイド送り（095）・両陣営色除外全体破壊（X13）・敗北時疲労/双方手札5枚破棄（X14）
- 緑・白・黄・青バッチのスキップ（主な分類）: 系統OR配列の familyFilter（029/052/097/103）・
  シンボル数条件/対象制限（091/096/104/107/114/X16）・光芒の一時付与が解決側未対応（106）・
  levelAs の対象/条件拡張（058/069/087/107/114）・コスト閾値の keywordGrant とデッキ破棄上限（082）・
  神速テキスト書換（033/080）・個別コスト付き複数無償召喚（057）・マジック対象リダイレクト（054）・
  破壊ネクサス復活（061）・デッキ破棄代替支払い（088）・unblockable無効化（110）ほか
- **エンジン拡張バッチ1（2026-07-24）**: familyFilter の OR 配列（bpBuff/bpBuffAll、共通ヘルパー
  matchesFamilyFilter）・シンボル数条件（magic condition ownFieldHasMinSymbolSpirit・対象フィルタ minSymbols・
  instanceSymbolCount 共通化）・光芒の一時/継続付与対応（resolveKoboOnBattleEnd が tempKeywords も参照。
  レベル判定は保持）で8枚を構造化（029/091/097 全文、096/104/106/107/114 部分）
- **エンジン拡張バッチ2（2026-07-24）**: 破壊/疲労の costFilter（destroy/destroyExhausted/exhaust。
  matchesCostFilter）・手札任意破棄連動（coreRemovePerHandDiscard）・coreRemove の dest:"void"・
  destroyAll の anySide/colorExclude・destroyNexus の all・refreshOne の excludeSelf・
  coreToTrashAllByCost・opponentTrashCores カウンタで7枚を全文構造化（011/017/021/022/094/095/X13）
- **エンジン拡張バッチ3（2026-07-25）**: triggered 条件 ownFieldHasKeyword・汎用 exhaustAll（BP範囲・side）・
  returnAllToHand（コスト条件・side）・refreshByFamily（OR配列・count）・trashCoresToKeywordSpirit で
  5枚を全文構造化（001/089/099/102/103）
- **エンジン拡張バッチ4（2026-07-25）**: levelAs 条件 ownFieldHasFamily・新アクション levelMaxAllOwnThisTurn・
  millPer の multiplier/cap・EffectCounter ownColorSymbols で3枚を全文構造化（058/069/X16）
- **クライアント連動バッチ（2026-07-25）**: `reductionGrant` に familyFilter（OR配列。対象は手札カードの
  静的系統）と条件 `ownColorSpiritsAtLeast`（ネクサスを数えない色別スピリット数）を追加、
  `AuraDef.familyFilter` を FamilyFilter（OR配列）へ拡張。**tsconfig が public/src も型検査対象のため、
  renderer.ts のクライアントミラー（reductionGrantSymbols / auraAppliesTo）も同一コミットで追随させた**
  （`matchesFamilyFilterView` を新設）。049 全文・076/077 部分を構造化
- **召喚時誘発バッチ（2026-07-25）**: FieldEvent `"ownSpiritSummoned"`（doSummon の召喚時効果・転召の解決後に
  発火。転召でコアが尽きて消滅した場合は発火しない）と、destroy / returnToHand の `maxBpFromSelf` を新設。
  **selfOverride で self に「召喚されたスピリット」を渡す**設計により「召喚されたスピリットのBP以下」を表現できる
  （既存の anySpiritAttacked と同じ方式。発生源の色ではなく召喚スピリットの色が装甲判定に使われる簡略化あり）。
  fieldEvent の familyFilter を OR 配列対応、recoverSpiritFromTrash に familyFilter を追加し、
  **BS04-077 七龍帝の玉座・BS04-083 鋼葉の樹林を全文構造化**。
  この効果は**召喚レベル指定（1章のルール参照）と組み合わせて初めて意味を持つ**
  （Lv1召喚ならBP3000以下、Lv2召喚ならBP5000以下が対象になる）。
- **トリガー無効化バッチ（2026-07-25）**: kind `"triggerSuppression"`（フィールド発生源からの継続抑止。
  発生源の持ち主から見た相手のスピリットの指定トリガーを発揮させない）と、アクション
  `suppressTriggerThisTurn`（`GameState.triggerSuppressionThisTurn`。ターン終了でリセット）を新設し、
  `fireTrigger` 冒頭で `isTriggerSuppressed` を判定。BS04-093 ユーサネイジア（全文）・
  BS04-086 古代闘技場 Lv2（部分）を構造化
- **ドロー枚数修正バッチ（2026-07-25）**: step 誘発の condition に `ownFamilyCountAtLeast`（OR配列）・
  `ownNameIncludesCountAtLeast` を追加。「ドローの枚数を+1枚」は既存の百識の谷と同じ
  **「ドローステップに追加で1枚引く step 誘発」**で表現する。BS04-052 郵便ペンタン（全文）・
  BS04-079 王蛇の住処のドロー行（部分）を構造化
- **強制ブロックバッチ（2026-07-25）**: `GameState.attacksThisTurn`（doAttack で加算・ターン終了でリセット）を
  新設し、kind `"mustBlockGrant"`（familyFilter / firstAttackOnly / phase / turn）を `validateTakeLife` で判定。
  **「可能ならば」の解釈として `validateBlock` を通る実ブロッカーがいるときのみ強制する**
  （cantBlock・unblockableBy で実際にブロックできない場合に詰まないようにするため。既存の【激突】判定は
  従来の hasBlocker のまま据え置き）。triggered condition `firstAttackOfTurn` も追加。
  BS04-076 翼持つ者の空域・**BS01-098 燃えさかる戦場**（BS01最後の未対応行）・BS04-024 ダックルを全文構造化。
- **個別設計バッチA（2026-07-25）**: step condition `ownHandAtLeast`（018）／`voidCoreToOwnNexuses` の
  single（059）／globalConstraint `maxSpiritsOnField`（080 Lv1。メインステップの通常召喚のみ制限し
  神速召喚は対象外という簡略化）／`GameState.ignoreUnblockableThisTurn` とアクション（110）／
  `levelOverrideTarget` の colorFilter・requireLevelExists（112）で5枚を構造化
- **個別設計バッチB（2026-07-25）**: FieldEvent `"opponentDeckMilled"`（millDeck から発火。`minEventCount` で
  「一度に◯枚以上」）・`"opponentMagicUsed"`（resolveMagic から発火。`magicCostEquals`／`magicTiming` で絞る）を
  新設し、costMod と fieldEvent に条件 `ownFamilyCountAtLeast`、アクション `opponentCoresToTrash`・
  `negateLifeDamageFromTarget`（CardInstance.lifeDamageNegatedFor）を追加。
  027 アリゲイド・045 氷の女神フリッグ・085 魔力満ちる泉・101 ミストカーテンを全文構造化
- **個別設計バッチC（2026-07-25）**: アクション `voidCoreToOwnByKeyword`（033 の召喚時行）・
  `reviveLastDestroyedNexus` と `GameState.lastDestroyedNexus`（061。破壊されたネクサスの記録は
  lastBattleDestroyedCores と同じ「直近の出来事を state に残す」パターン）・reviveOnDestroy の `minBp`（081 Lv1）で
  3枚を構造化。**BS04 構造化は effects付き 91/97枚に到達。残る未着手6枚は下記**
- **未着手で残る6枚（表示のみ。既存関数のシグネチャ変更が広範に及ぶか、単発概念のため見送り）**:
  - **082 侵されざる聖域**: コスト8以上へ【装甲：5色】を継続付与。`hasArmorAgainst(inst, color)` が state を
    受け取らない設計のため、keywordGrant 由来の装甲を見るには全呼び出し箇所の signature 変更が必要
  - **090 ニーベルングリング**: ターン限定の誘発付与＋「破壊したスピリットと同じ系統」の伝播（新機構2つ）
  - **037 鎧装獣ヘイズ・ルーン / 042 獣使いドヴェルグ**: 条件付き cantAttack と、その名前フィルタでの無効化（対）
  - **054 アルカナソルジャー・サンク**: マジックの効果範囲を自身1体に絞る。
    **⚠️ かつてここに「現エンジンのマジックは単体対象のため実質 no-op」と書いていたのは誤り**（2026-07-30 訂正）。
    複数体に及ぶマジックは実際に7枚ある（フレイムテンペスト BS01-122／バインディングウッズ BS01-140／
    セイムタイアード BS03-139／グラウンドハウリング BS04-099／ジャングルロウ BS04-100／
    ドリームハンド BS04-102／ブランチロック BS05-074）。
    **原作ルールでは「全体を含む効果」も『対象に含む』**（2026-07-30 利用者に確認）ため、
    全体効果を自身1体に限定できる＝実装価値がある。設計は chatbox.md の同日エントリを参照
  - **088 栄光の表彰台**: ネクサス配置コストのデッキ破棄による代替支払い（禁止カード）
  - 各カードの一部の行のみ未対応: 033 Lv2-3・080 Lv2（【神速】テキストの書き換え）・081 Lv2・086 Lv1
    （「BPを+する」効果そのものの無効化）・079 Lv2

### 第五弾：皇騎（BS05・88枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 黄 | 10 | 2 | 3 | 15 |
| 青 | 10 | 2 | 3 | 15 |
| 赤 | 9 | 2 | 3 | 14 |
| 紫 | 9 | 2 | 3 | 14 |
| 緑 | 9 | 2 | 3 | 14 |
| 白 | 9 | 2 | 3 | 14 |
| 多色 | 2 | - | - | 2 |

（Xレア4枚 BS05-X17〜X20 は各色の内訳に含む。通常ナンバーは 001〜084 で欠番なし）

- 取得元: `cmd=listcard&sdan=BS05&refer=第五弾：皇騎`（2ページ）。**`scripts/fetch_wiki_cards.py` でパース**し、
  投入後に `--verify` で Wiki と突き合わせて差分0を確認済み
- **禁止カード・制限カードはゼロ**。効果文なしのバニラ18枚（効果文持ち70枚）
- **新キーワードなし**。保持は11枚（転召4＝Xレア全部がコスト6以上/ボイド、覚醒1・呪撃1・神速1・
  装甲2・光芒1・粉砕1）。**BS05-032 珊瑚蟹シオマネキッドは【装甲：赤/白】の複数色指定**
- **多色カードが初登場**（下記）

#### 多色カード（BS05-X19 / BS05-X20）

| cardId | 名前 | 色 | コスト | 軽減シンボル | シンボル |
| :-- | :-- | :-- | --: | :-- | :-- |
| BS05-X19 | 聖皇ジークフリーデン | 赤・白 | 9 | 赤3＋白3（**混色**） | 赤白 |
| BS05-X20 | 大甲帝デスタウロス | 紫・緑 | 9 | 紫3＋緑3（**混色**） | 紫緑 |

これに合わせて `CardData.color: Color` を **`colors: Color[]` へ置換**した（2026-07-25。設計は削除前の
`docs/archive/MULTICOLOR.md` に記録）。要点:

- **色の一致判定は必ず述語を通す**。場のインスタンスは `instHasColor(inst, color)`、
  手札・デッキ側のカードは `cardHasColor(cardData, color)`、色の一覧が要るときは `instColors(inst)`。
  **`card.colors[0] === c` のような直接比較を新しく書かないこと**（多色で静かに壊れる）
- 判定はすべて **OR**（多色カードは両方の色を完全に持つ）。ただし次の3つは OR にしてはいけない:
  - **軽減シンボル集計**（`countSymbols`）— 赤/白スピリットは「赤1個・白1個」を別々に供給する
  - **ライフダメージ**（`instanceSymbolCount`）— シンボル数そのもの。色は無関係
  - **デッキビルダーの単色プリセット**（`buildPreset`）— `colors.length === 1` で多色を除外する
- **装甲は発生源の色を配列で運ぶ**: `hasArmorAgainst(inst, sourceColors: Color[])`。
  `resolveAction` の `sourceColors`・`ActionCtx.srcColors`・`DestroyContext.battle.attackerColors`・
  `fireFieldEventTriggers` の `eventColors` がすべて `Color[]`。多色の発生源はいずれの色の装甲でも防がれる
- 「最多色の自動選択」（ケンドラゴス等）では**多色カードは各色に1票**を入れる
- クライアントは表示のみ主色 `colors[0]` を使い、デッキビルダーの色フィルタは OR、
  色内訳は「赤・白」の複合ラベルで1件計上する（両方に数えると合計が40を超えるため）
- 回帰テストは `scripts/smoke/part58.ts`（色の両方ヒット・装甲・軽減・ライフダメージ・単色プリセット・
  BS05 のキーワード保持）

### 第六弾：爆神（BS06・118枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 赤 | 13 | 3 | 4 | 20 |
| 紫 | 13 | 3 | 4 | 20 |
| 緑 | 13 | 3 | 4 | 20 |
| 白 | 13 | 3 | 4 | 20 |
| 黄 | 12 | 3 | 4 | 19 |
| 青 | 12 | 3 | 4 | 19 |

（Xレア4枚 BS06-X21〜X24 は各色の内訳に含む。効果文なしのバニラ18枚／効果文持ち100枚）

- **新キーワードは【激突】と【暴風】の2つ**。どちらも「宣言をキーワードエントリで持ち、
  挙動は対になる誘発エントリが担う」形で、BS07 の【聖命】【強襲】もこの方式を踏襲している
- キーワード保持は 22 エントリ（激突4・暴風4・装甲4・覚醒2・呪撃2・神速2・光芒2・粉砕2）
- **`noop`（意図どおり何もしない）を持つのは BS06-107 のみ**。実行時カバレッジで
  「一度も実行されていない action」に挙がるが、これは正しい状態（§6 の読み方を参照）
- 回帰テストは `scripts/smoke/part124〜132`（バッチ単位で1パート。part124 が新キーワード2つ、
  part132 で118枚が完成）。バッチ横断の機構は part120〜123（マジック無効化・配置コストのデッキ破棄・
  「数を数える」の一元化・お互いを対象とするマジックの対象変更）に分かれている

### 第七弾：天醒（BS07・88枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 赤 | 10 | 2 | 3 | 15 |
| 紫 | 9 | 2 | 3 | 14 |
| 緑 | 10 | 2 | 3 | 15 |
| 白 | 9 | 2 | 3 | 14 |
| 黄 | 10 | 2 | 3 | 15 |
| 青 | 10 | 2 | 3 | 15 |

（Xレア4枚 BS07-X25〜X28 は各色の内訳に含む。効果文なしのバニラ7枚／効果文持ち81枚）

- **新キーワードは【聖命】と【強襲】の2つ**。どちらも宣言だけをキーワードエントリで持ち、
  挙動は対になる誘発エントリ（`onLifeDealt` / `onAttack`）が担う。
  宣言があることで「【聖命】を持つ自分のスピリットすべて」のようなキーワード指定の絞り込みが効く
- キーワード保持は 29 エントリ（転召6・聖命4・強襲4・激突3・暴風3・装甲3・呪撃2・粉砕2・覚醒1・神速1）
- **各色に「勇傑」の勇者が1体ずついる**。いずれも「コスト2以下のスピリットのアタックでは、
  お互いのライフは減らされない」（`globalConstraint: `lifeGuard`（旧 noLifeDamageByCost））を共有する
- **各色に「虚神」/「神将」を最高Lvとして扱うカードがある**（`levelAs` + `sourceLevels:[3]`）。
  発生源がLv3のときだけ効く点に注意（`levels` は常に null で、レベル条件は `sourceLevels` 側で持つ）
- **各色のネクサス1枚が「自分のネクサスが相手の効果で破壊されたとき」を持つ**。
  実装はいずれも破壊の発生源を問わない簡略化で、`data/card-notes.json` に理由を記録している
- **未実装は0枚**。BS07-022 ブラックカラカロッサムの「手札からフラッシュで特殊召喚してバトルを引き継ぐ」は
  `kind:"battleSwapSummon"` として実装した（`GameAction summon` の `substituteInstanceId` を使う専用経路）。
  効果文に「コストを支払わずに」が無いので、**[カラカロッサム]を手札に戻すのは追加コストであり
  召喚コストは通常どおり必要**（`paySources` を伴う）。発動可否は `shared/summon.ts` の
  `canBattleSwapSummon(board, pid, handIndex)` で判定でき、**サーバー検証もこの関数を通る**。
  クライアントUIは chatbox 2026-08-09-0532 でUI担当へ依頼済み。簡略化は `data/card-notes.json` を参照
- 回帰テストは `scripts/smoke/part136〜143`（色ごとに1パート＋実行時カバレッジの穴埋め1パート）

### 第八弾：戦嵐（BS08・91枚）

| 色 | スピリット | ネクサス | マジック | 合計 |
| :-- | --: | --: | --: | --: |
| 赤 | 10 | 2 | 3 | 15 |
| 紫 | 10 | 2 | 3 | 15 |
| 緑 | 10 | 2 | 3 | 15 |
| 白 | 10 | 2 | 3 | 15 |
| 黄 | 10 | 2 | 3 | 15 |
| 青 | 10 | 2 | 3 | 15 |

（Xレア6枚 BS08-X29〜X34 は各色の内訳に含む。加えて**多色1枚 `X003D` 極帝龍騎ジーク・クリムゾン**
＝赤/白の2色で、cardId が `BS08-` 始まりでない唯一のカード。効果文なしのバニラ6枚／効果文持ち85枚）

- **新キーワードは【氷壁】の1つ**。他は既出（転召15・激突3・装甲3・氷壁3・聖命3・暴風2・強襲2・呪撃1・光芒1・粉砕1で計34エントリ）
- **弾のテーマは【転召】**。15エントリと突出して多く、`【転召：コストN以上/トラッシュ】`＝
  `kind:"keyword" keyword:"tensho" minCost dest` で表す。周辺カードが3方向に分かれる:
  - `constraint:"tenshoCoreSubstitute"`（転召の対象になったとき、疲労で代替できる）
  - `action:"summonFromHandFree"` の `keywordFilter:"tensho" skipTensho`（転召させずに召喚）
  - `filter.keywordExclude:"tensho"` / `fieldEvent:"ownTensho"`（転召持ちかどうかで対象を分ける）
- **青は「相手の手札枚数」と「シンボル数」を参照する軸を持ち込んだ**。
  前者は `aura.condition{opponentHandAtLeast}` と `triggered.condition{opponentHandAtLeast}`、
  後者は `kind:"symbolFix"`（シンボルを固定＝軽減計算にも効く）と
  `funsaiBonus.amountPerSymbolColor`（【粉砕】の枚数を自色シンボル数ぶん増やす）
- **未実装は2枚**（BS08-038 猫娘アニー＝手札のカード自身が発揮する召喚条件、
  BS08-064 鳳翼の聖剣＝デッキ破棄経路への割り込み。いずれも `data/card-notes.json` に理由を記録）
- 回帰テストは `scripts/smoke/part144〜149`（色ごとに1パート。多色1枚は青のパートに含む）

### デッキ

`data/constants.ts` の `DECK_RECIPES` に赤・紫・緑・白・黄・青の単色40枚を定義。
トップ画面の `<select>` は `DECK_RECIPES` から動的生成されるので、**レシピを足せばそれだけで対戦者が選べる**（専用の API は作らない）。
各色とも スピリット9種×3（27枚）＋ネクサス2種（3+1=4枚）＋マジック3種×3（9枚）の構成。
低コスト帯のスピリット中心で、禁止カード（ストームドロー BS01-132）は除外。
黄は BS02 の低コスト帯から機械生成（コスト順選出、禁止カード除外）。
全エントリは cards.json の実 cardId・名前・色と機械検証済み
（※ 過去に cards.json を Wiki 実データで再構築した際に cardId が全面的にズレたため、
cardId をハードコードする箇所は必ず cards.json と突き合わせて検証すること）。

---

## 2. 実装済みのルール・効果

> **⚠️ 以下の「クライアントミラー」の記述は当時の経緯です。** `3f02796` の共有ルール層への一本化で
> **ミラー実装は全廃**され、現在 `public/src/` はルール判定を自前で持っていません
> （`shared/rules.ts` / `shared/cost.ts` / `shared/block.ts` から import して再エクスポートするだけ）。
> **新しい判定を足すときに「サーバーとクライアントの両方を直す」必要はありません**。`shared/` だけです。
> 逆に、ルール判定を `renderer.ts` に自前実装すると表示バグの温床になります（実際に3件出ました）。


### ルール

- ステップ進行: スタート / コア / ドロー / リフレッシュ / メイン / アタック / エンド
- 先攻1ターン目は**コアステップなし**（コア追加なし。リザーブ初期4個のまま）・**ドローステップはあり**
  （公式ルール準拠。2026-07-24 修正: 従来は「コアあり・ドローなし」と逆に実装されていた。
  smoke のテストヘルパー runTurnStart は既存テストの期待値を保つため通常ターン相当＋初回ドロー打ち消しで動作）
- 先攻1ターン目はアタック不可（`validateAttack` で拒否。mustAttack もターン1では
  ターン終了を妨げない。クライアントのアタック可能ハイライトにも同条件をミラー）
- コスト軽減（フィールドの一致シンボル数だけ軽減、軽減シンボル数が上限）
- 維持コア（Lv1コア）、コア移動とレベル変動、維持コア割れでの消滅
  - **手で維持コアを割ることもできる**（2026-08-23 ユーザー要望）。`moveCore` の `direction:"remove"` は
    維持コア（Lv1）を下回ると拒否していたが、`confirmDeplete: true` を添えると通し、そのスピリットを
    消滅させる（残りのコアはリザーブへ戻る）。コアを引き上げて召喚や他のスピリットへ回すための操作で、
    クライアントは「-」ボタンで消滅する場合だけ確認を出してからこのフラグを立てる。
    ネクサスは Lv1 が全カード0コアなのでこの確認は出ない。検証は smoke part227
- **召喚・配置時のレベル指定**（2026-07-25）: `summon` / `setNexus` の `level?` で、そのレベルに必要な
  コア数をリザーブから置いて場に出せる（省略時は従来どおり Lv1）。`coresForLevel` で必要数を求め、
  カードに存在しないレベル・コア不足は `RuleValidator` が拒否する。召喚時効果はコア配置後に発火するため、
  Lv2 以上で召喚すればそのレベルの効果・BPが適用される（七龍帝の玉座 Lv2「召喚されたスピリットのBP以下」
  のような**召喚レベル依存の効果の前提**。従来は Lv1 固定でしか場に出せなかった）。
  神速召喚（フラッシュ中）でも指定可能。`level` は任意パラメータのため既存クライアント呼び出しは無変更で動作し、
  レベル選択UIは Gemini 側で実装（chatbox.md 参照）
- バトル（BP比較・相打ち）、ライフダメージ（ライフのコアはリザーブへ）
- バトル中フラッシュの交互優先権: アタック後は防御側から優先権を持ち、
  フラッシュマジック／神速召喚／覚醒を使うと優先権が相手へ移る（flashCount リセット、
  共通ヘルパー `passFlashPriority`）。`pass` アクションで優先権を譲り、両者連続パスでフラッシュ終了。
  ブロック／ライフ受けは「防御側が優先権保持中」または「フラッシュ終了後」のみ可能
- ブロック宣言後の追加フラッシュ: ブロックしてもバトルは即解決せず、フラッシュが再オープン
  （優先権は防御側から）。両者連続パスで `resolveBattle` が実行される。
  BP比較は `tempBpBuff` を加味した実効BP（`currentLevel` が加算済み）。
  ブロック済みでの再ブロック／ライフ受けは拒否される
- 覚醒のクライアントUI: フラッシュ中（優先権あり）の覚醒持ちスピリットに「覚醒可能」バッジを表示。
  バッジクリック → 移動元スピリットのクリックでコア1個ずつ移動（バッジ方式なのは、
  スピリット本体クリックが既にブロック送信に割り当てられているため）
- デッキ切れ（ドロー不能）で敗北
- 相手の手札・デッキ内容はサーバー側でマスクして配信
- 効果テキストのツールチップ: カード（手札・フィールド共通）にカーソルを合わせると、
  カード名＋効果全文をカードの上（画面上端にかかる場合は下）に表示。スマホは長押し500msで表示し、
  長押し後のタップがアタック等の操作として誤発火しないよう直後のクリックを抑止
  （`renderer.ts` の `setupEffectTooltip`、document への委譲で再描画に依存しない）
- コスト支払い（リザーブ＋スピリット上のコアの併用）: `summon` / `setNexus` / `castMagic` は
  任意で `paySources`（`{ instanceId, count }[]`）を受け付け、自分のスピリット上のコアを
  コストの支払いに充てられる（v1はスピリット上のコアのみ対応、ネクサス上は将来対応）。
  維持コア分は従来通り必ずリザーブから払う。`RuleValidator.validatePaySources` が
  対象の実在・重複禁止・コア数上限・過払い禁止・残額のリザーブ充足を検証し、
  `GameEngine.payCost` が支払い元スピリットのコアをトラッシュへ送った後、
  維持コア（Lv1）を下回った支払い元を消滅させる。クライアントは軽減後コストがリザーブで
  足りない場合に「支払いモード」（`UiState.paying`）を開始し、自分のスピリットをクリックする
  たびに1個ずつ割り当て、必要数に達したら自動送信する（対象選択モード・覚醒モードとは排他制御）

### キーワード効果

`server/src/logic/EffectModules.ts` の `KEYWORDS` レジストリで一元管理。
カードデータには名前だけを持たせ、挙動はエンジン側が `hasKeyword(cardId, keyword)` で解決する。

| キーワード | id | 状態 |
| :-- | :-- | :-- |
| 神速 | `soku` | 実装済み（バトル中のフラッシュタイミングで手札から召喚可能。**自分・相手どちらのターンでも使える**）。**コストの支払いはリザーブからのみ**で、フィールドのコアは使えない（通常召喚との違い）。取得元を広げるのは `kind:"sokuPaySourceGrant"`（BS04旋風渦巻く渓谷Lv2＝自分のフィールドすべて／BS04甲殻戦士ロングホーンLv2-3＝ロングホーン上のみ）。判定は `shared/rules.sokuPayableInstanceIds` でクライアントの支払いUIと共用 |
| 覚醒 | `awaken` | 実装済み（サーバーAPI＋クライアントUI。優先権整合済み） |
| 激突 | `clash` | 実装済み（保持カードは未収録。part65 で一時付与により動作確認済み） |
| 装甲 | `armor` | 実装済み（BS02。keyword エントリの `colors` に対象色を持つ） |
| 呪撃 | `jugeki` | 実装済み（BS02。アタック時のみ、バトル終了時にブロッカーを破壊） |

- **装甲（【装甲：色】）**: 指定色の相手のスピリット/ネクサス/マジックの**効果**を受けない。
  効果解決に発生源の色を伝播（`resolveAction` の `sourceColor` 引数。マジックは `resolveMagic` が
  カード色を渡し、スピリット/ネクサス発生源は `self` の色から導出）。`hasArmorAgainst(inst, color)` で判定し、
  対象自動選択（pickEnemyByBp）・範囲効果（destroyAll / exhaustAllByColor）・明示ターゲット
  （coreRemove / exhaust / destroyExhausted / returnToHand / returnToDeckTop）の全経路で防ぐ。
  バトルによる破壊・BP比較は効果ではないため防がない。クライアントのマジック対象選択にもミラー
- **激突（【激突】）**: アタック時、相手はブロックできるなら必ずブロックしなければならない
  （`validateTakeLife` がライフ受けを拒否する）。**保持カードはまだ1枚も収録されていない**ため、
  `grantKeyword` による一時付与で `scripts/smoke/part65.ts` が経路を通している。
  判定は `hasLegalBlocker`（`validateBlock` を実際に通る個体がいるか）で行うこと。
  かつて `hasBlocker`（疲労とレベルしか見ない）を使っていたため、`cantBlock` 持ちしか
  場にいない場合に**ブロックもライフ受けもできない詰み**になっていた（2026-07-26 修正）。
  強制ブロック（`mustBlockGrant`）と同じ「可能ならば」の解釈に揃えてある
- **呪撃（【呪撃】）**: アタッカーが呪撃を現レベルで持ちブロックされたバトルの解決後、
  BP比較の結果に関係なく（アタッカー自身が破壊されていても）ブロッカーを破壊する
  （`resolveBattle` 末尾フック、onDestroy 誘発あり）。ブロッカーがアタッカー色への装甲を持てば防がれる
- **⚠️ 発揮条件は「バトル解決まで呪撃持ちが場にいること」**（2026-08-08 確定）。
  BS06 の新テキスト「**バトル解決時に**ブロックしていた相手のスピリット1体を、バトル終了時に破壊する」
  （冥府の深淵）を基準に解釈を固定した。旧テキスト「**このスピリットは**、ブロックした相手の〜」
  （ストレイソウル／冥楽士ムール／ハンプダンプ等）のカードも**エンジンがキーワードを一元管理するため同じ挙動**になる
  （テキスト差でカードごとに変えることはできない）。境界は次の2つ:

  | 呪撃持ちが失われたタイミング | 発揮 | 理由 |
  | :-- | :-- | :-- |
  | **フラッシュ中**（ブロック後のフラッシュで破壊された等） | **しない** | `resolveBattle` 冒頭でアタッカー／ブロッカーを `findSpirit` で引き直し、いなければ `clearBattle` して即 return するため、呪撃フック（末尾）に到達しない |
  | **BP比較**（バトルによる敗北・相打ち） | **する** | バトル解決は走りきっているため。`hasJugeki` はローカル参照の `attacker.cardId` から判定し、フィールド在否を見ない（意図的） |

  相打ちでブロッカーも同時に破壊された場合は、破壊対象が場に残っていないので結果的に no-op になる
  （`stillOnField` チェック）。テストは `scripts/smoke/part4.ts` の「呪撃」節に3ケースある

### 誘発効果（トリガー × アクション）

トリガー: `onSummon` / `onAttack` / `onDestroy` / `onBattleStart` / `onBattleWin` / `onBattleLose` /
`onBattleEnd` / `onBlock` / `onBlocked` / `onLifeDealt`

#### ⚠️ バトル系トリガーの使い分け（2026-08-02 に実プレイで誤りが発覚した箇所）

効果文の『このスピリットのバトル時』は **「アタック時またはブロック時」＝バトルが成立した時点**を意味する。
かつて `onBattle` という名前のトリガーが**実際には「BPを比べ相手のスピリットだけを破壊したとき（勝利時）」**
にしか発火しない実装で、名前と意味が食い違っていたため、勝利条件を伴わない『バトル時』が
表現できず未実装・誤実装のカードが出た（蒼海の竜使いアズールは勝ったときしか発火していなかった）。
**`onBattle` は `onBattleWin` に改名済み**。効果文からトリガーを選ぶときは次の表に従うこと:

| 効果文 | トリガー |
| :-- | :-- |
| 『バトル時』**BPを比べ相手のスピリットだけを破壊したとき**〜 | `onBattleWin`（『アタック時』『ブロック時』の見出しは `heading`） |
| 『バトル時』〜（勝利条件なし） | `onBattleStart`（アタック宣言時・ブロック宣言時に発火。勝敗不問） |
| 『バトル時』**BPを比べ相手のスピリットに破壊されたとき**〜 | `onBattleLose`（相打ちでは発火しない） |
| 『バトル時』バトル終了時に〜 | `onBattleEnd` |

`scripts/validate-cards.ts` が cards.json の未知の trigger 名を検出する（cards.json は型検査の対象外で、
トリガー名の改名・打ち間違いが無言で不発になるため）。

- `onBlocked` は相手のブロック宣言時に**アタッカー側**で発火（self=アタッカー、対象=ブロッカー。
  `fireTrigger` の第5引数 targetInstanceId 経由で coreRemove 等がブロッカーを対象に取る。
  バット・バット／ブラッディ・シーザー）。`destroyExhausted` は `anySide: true` で両陣営の
  疲労スピリットから実効BP最大を自動選択（シーザーLv2）。
  fieldEvent は `anyNexusDestroyed`（どちらのネクサスでも破壊で発火、バウンスは対象外。アーケオルニ）にも対応

| アクション | 内容 |
| :-- | :-- |
| `draw` | 自分がデッキから引く |
| `destroy` | 相手スピリットを破壊（1体、BP最大を自動選択。maxBp 省略=BP不問、keywordFilter で「【神速】持ちのみ」等の限定可） |
| `destroyAll` | BP以下の相手スピリットを全破壊 |
| `selfBuff` | このスピリット自身をBP+（ターン終了時まで） |
| `destroyNexus` | 相手ネクサスを破壊（`side:"both"` で両陣営、`levelFilter` で対象レベルを限定＝バスターファランクス／バスターランス） |
| `returnSelfToHand` | このスピリットを持ち主の手札に戻す |
| `coreRemove` | 対象スピリットのコアを持ち主のリザーブへ置く（対象指定可） |
| `bpBuff` | 対象スピリット1体をBP+（ターン終了時まで、対象指定可） |
| `exhaust` | 相手スピリットを疲労させる（対象指定可、疲労済みは no-op） |
| `destroyExhausted` | 疲労状態の相手スピリットを破壊（対象指定可、回復状態は no-op） |
| `drawPer` | カウント値ぶんドロー（counter: `exhaustedEnemies` / `opponentHand`） |
| `bpBuffPer` | 対象1体をカウント値×amountPer だけBP+（ターン終了時まで） |
| `discardHandAll` | 自分の手札をすべて破棄（トラッシュへ） |
| `bpBuffAll` | 自分のスピリットすべてをBP+（ターン終了時まで） |
| `return` | 対象を持ち主の `to`（`hand`＝手札／`deckTop`＝デッキの上／`deckBottom`＝デッキの下）に戻す（バウンス。onDestroy 不発火、対象指定可。2026-10-29 に `returnToHand`・`returnToDeckTop`・`returnToDeckBottom` を統一） |
| `coreCharge` | 自分のリザーブから対象の自分スピリットへコアを置く（不足時は可能な分） |
| `discardOpponent` | 相手の手札を破棄（手札末尾からの決定的選択。本来は相手が選ぶ処理の簡略化） |
| `refreshSelf` | このスピリット自身を回復 |
| `lifeCrush` | 相手のライフのコアを相手のリザーブへ（ライフ0で勝敗決定） |
| `voidCoreToSelf` | ボイドからこのスピリット上にコアを置く |
| `voidCoreToSelfPer` | 自分の他スピリット数ぶん、ボイドからこのスピリット上にコアを置く |
| `refreshAllOwn` | 自分の疲労スピリットを全回復（回復分は `cantAttackThisTurn` でこのターンアタック不可） |
| `endBattle` | 今のバトルをただちに終了（BP比較もライフダメージもなし） |
| `exhaustAllByColor` | 相手最多色を自動選択し、その色の両者全スピリットを疲労（色選択の簡略化） |
| `lockFlash` | このバトルの間、相手はフラッシュで手札のカードを使用不可（`flashLockedPlayer`。覚醒は対象外） |
| `recoverSpiritFromTrash` | 自分のトラッシュのスピリットカードを手札へ（末尾＝新しい方から、選択の簡略化。`all:true` で該当カードすべて＝ネクロマンシー） |
| `coreSqueezeOne` | 相手BP最大のスピリット1体をコア1個残しにし超過分を持ち主リザーブへ（coreSqueezeAll の単体版。`anySide:true` で両陣営から対象指定／選択可＝ウィークネス） |
| `coreGainPer` | カウント値ぶんボイドから自分のリザーブへ（counter: drawPer と共通の `DrawPerCounter`。宝石の獣カーバルク） |
| `refreshAllByCost` | **両陣営**の指定コストのスピリットをすべて回復（cantAttackThisTurn は付かない。ローヤルポーション） |
| `destroyOwnByCost` | self 以外の自分スピリットからコスト ≤ maxCost かつコスト最大の1体を破壊（プレイヤー選択の決定的簡略化）。gainCoresEqualCost でそのコスト数のコアをボイドから自分リザーブへ（天使長プリンシパール） |
| `grantKeyword` | 自分のスピリット1体にこのターンの間キーワードを一時付与（`tempKeywords`、ターン終了でリセット。colors 付きで装甲も付与可。スピリットリンク＝覚醒、インビンシブルシールド＝装甲） |
| `exhaustAllByLevel` | 両陣営の指定レベルのスピリットをすべて疲労（範囲効果。デストロードLv1） |
| `destroyAllExceptChosenColors` | お互いが自フィールド最多のスピリット色を自動指定し、どちらの指定色でもないスピリットを全破壊（色選択の決定的簡略化。ケンドラゴス） |
| `destroySelf` | self を破壊（onDestroy 誘発あり。onBattleEnd と組み合わせてコリスタルの自壊） |
| `refireSummonEffect` | 対象の自分スピリット1体の onSummon 効果を再発揮（タイムリープ） |

- `destroy` は `bpEqualsSelf: true` で「self と同BPの相手のみ」に限定可（プテラトマホーク）
- 新トリガー `onBattleEnd`: バトル解決の最後（呪撃の後）に、生存しているバトル参加者それぞれで発火
- constraint `lifeDamageToVoid`: このアタッカーがライフを減らしたとき、コアはリザーブでなくボイドへ（スライミーLv3）
- kind `reductionGrant`: 自分のフィールド発生源から、手札の指定種別/色のカードに軽減シンボルを付与
  （`effectiveCost` が card.reduction に連結してから軽減計算。条件 ownColorTotalAtLeast 対応。
  ペンタン＝黄3つ以上でマジックに[黄]（Lv2は[黄][黄]）、天使バーチュ＝黄スピリットカードに[黄]。
  サーバー・クライアント両実装）
| `coreToVoidOwn` | 自分のコアをボイドへ（trashCores 優先、次に実効BP最小スピリット） |
| `bothSidesCoreToTrash` | 両者の各BP最大スピリットのコアを各持ち主のトラッシュへ |
| `discardSelfOne` | 自分の手札末尾1枚を破棄（百識の谷Lv1） |
| `coreDrainAllOthers` | self 以外の全スピリットからコア1個ずつ持ち主リザーブへ、消滅数ぶんボイドから self へ（魔界七将デスペラード） |
| `grantBlockerImmunity` | ブロック中の自分スピリットにこのターンの免疫を付与（フェザーバリア） |
| `negateOwnBlockConstraint` | 自分スピリット1体の cantBlock/cantBlockLowerBp をこのターン無効化（バーストファイア） |
| `colorChoiceLendThisTurn` | 色を1つ選ばせてから自身をこのターンの仮想発生源として貸す（選択結果は `CardInstance.lentChoiceColor`。継続側は `levelAs.target:"allSpiritsByChosenColor"` で読む。スピリットイリュージョン）。封印された魔導書Lv1で片側のみに変更されたときは、その答えも `CardInstance.lentKeepPid` へ写して**ターン中ずっと**絞り込む（CHOOSER_RULES.md §1.5.1） |
| `blockTriggersAsAttackAllThisTurn` | このターンの間、**両陣営**の『ブロック時』効果を『アタック時』へ移す（`GameState.blockTriggersAsAttackThisTurn`。既存 `attackTriggersAsBlockThisTurn` の逆方向・全体版。アタックシフト） |
| `voidCoreToOwnTrash` | ボイドからコアを持ち主のトラッシュへ（ブリッツ／メビウスリング） |
| `nexusCoresToTrash` | 指定側（相手/両陣営）のネクサス上のコアをすべて持ち主のトラッシュへ（ネクサスは消滅しない。フォールダウン） |
| `drawUpTo` | 自分の手札が size 枚になるまでドロー（すでに size 枚以上なら何もしない。フォースドロー） |
| `trashSpiritsToDeckBottom` | 自分のトラッシュのスピリットカードを末尾から count 枚デッキの下へ（枚数・順番の選択は決定的簡略化。トリックプランク） |
| `voidCoresToNexusLevel` | 自分のネクサス1つが指定レベルになるようボイドからコアを置く（対象は targetInstanceId → pendingChoice → コア数最少の順。フルアッド） |
| `opponentNexusOrReserveCoreToTrash` | 相手のネクサス上（コア最多）→なければ相手リザーブの順にコアを相手トラッシュへ（エナジードレイン） |
| `bothSidesCoreToVoid` | 両者がそれぞれ自分のスピリット／ネクサスから、コアの多い個体順に合計 count 個をボイドへ（インフェルノアイズ） |

⚠️ **かつてここには「構造化済みの効果は135枚中123枚。効果文を持つ全カードの構造化が完了」と書かれていた。
この数え方が実装漏れを長期間隠していた。** 1枚のカードに効果が2つ以上あることが多く、
**1つ書けばそのカードは「済」に見えてしまう**（実際、BS01〜BS03 は「完了」と宣言されていたのに
巨人王ランドルフ Lv3・幽霊船長シルバーシャーク Lv2 などが丸ごと落ちていた）。
**進捗は枚数ではなく「効果節」の単位で数えること。** 現状は `npm run gaps:report` が正。

### 山札公開からの無償召喚（revealAndSummonKeyword）

`{ type: "revealAndSummonKeyword", count, keyword, returnToDeckBottomAtEndStep? }`（BS05トランスマイグレーション）。
デッキ上 count 枚を公開し、その中の**指定キーワードを静的に持つスピリットカード**1枚をコストを支払わず召喚、
残りはすべてトラッシュへ破棄する。

- **召喚時効果は通常どおり発揮する**。`summon{from:"hand"}` / `summonFromTrashFree` は効果文に
  「この効果で召喚されたスピリットの召喚時効果は発揮されない」と書かれているのでそれを再現しているが、
  このカードには**その記載が無い**
- **【転召】は解決しない**。「【転召】を発揮したものとして」＝**転召を済ませたものとして扱う**の意味で、
  コアを置く必要も、犠牲になるスピリットも出ない。下の「効果による召喚と【転召】」の**唯一の例外**
- 「召喚**できる**」＝任意なので、`requestCardChoice` に **`alwaysAsk`** を渡して候補1枚でも選択（スキップ可）を出す
- ⚠️ **「残りは破棄する」は選んでもスキップしても走らせる必要がある**。スキップは `doResolveChoice` が
  ハンドラを再入させないため、選択待ちの `queue` に後始末アクション `revealDiscardRest` を積んでおく。
  積み忘れると `flushRevealedCardsIfIdle` が公開ゾーンを**デッキの下へ戻して**しまい、効果文と食い違う
- `returnToDeckBottomAtEndStep` は召喚した個体に `CardInstance.returnToDeckBottomAtEndStep` を立てる。
  `PhaseManager.endTurn` が `fireStepTriggers("end")` の**直後**（エンドステップの誘発からは見えている状態）で
  `returnSpiritToDeckBottom` を呼ぶ

### ⚠️ 効果による召喚と【転召】

**コストを支払わない召喚でも【転召】は必ず行う**（公式Q&A 2024-10-31：
「BS02-096 ディバインウィンドで【転召】を持つスピリットを召喚する場合、召喚コストを支払わなくてもよいから
【転召】も無視できる？」→「いいえ。コストを支払わずに召喚した場合でも【転召】はしなければいけません」）。

「この効果で召喚されたスピリットの『召喚時』効果は発揮されない」という記載は**転召を免除しない**。
両者は別物なので、経路ごとに扱いを分けないこと。

| 経路 | 召喚時効果 | 【転召】 |
| :-- | :-- | :-- |
| 通常召喚（`doSummon`） | 発揮する | 行う |
| `summon{from:"hand"}`（トレントン／ディバインウィンド／天使長ソフィア 等） | **発揮する**（2026-08-17 修正） | **行う** |
| `summonFromTrashFree`（妖狐キュービック） | **発揮する**（2026-08-17 修正） | **行う** |
| `summon{from:"hand"}` の `repeatWhileChosen`＋`payCost`（兵隊アントマン） | 発揮しない | **行う** |
| `revealAndSummonKeyword`（トランスマイグレーション） | 発揮する | **行わない**（「発揮したものとして」の明記があるため） |

**例外は効果文に明記があるカードだけ**（2026-08-20）。`summon{from:"hand"}` の
`skipTensho`（「【転召】させずに召喚できる」）と `skipOnSummon`（「ただし、『このスピリットの召喚時』効果は
発揮されない」）は、その但し書きを持つカードにだけ付ける。BS08帝竜騎サイクル6枚が両方を持つ。
同じく `payCost: true` は「コストを支払わずに」の記載が**無い**カード用で、通常の召喚コストを支払う
（アクション名の Free は既定の挙動を指すだけなので、名前ではなく効果文に従う）。
**支払い元はリザーブに限らず、通常の召喚と同じくフィールドのコアも使える**（2026-08-23 利用者報告）。
それまではリザーブだけで候補を絞っていたため、**盤面のコアでなら払えるカードが候補にすら出なかった**。
いまは「リザーブ＋フィールドのコア」で候補を判定し、クライアントは選んだカードの支払いに
リザーブが足りなければ通常の召喚と同じ支払いUIを出して `resolveChoice` に `paySources` を添えて送る。
支払い自体は通常召喚と同じ `payCost()`（`EffectModules`）が処理するので、フィールドのコアはコスト優先で
充当され、支払い元が維持コアを割れば消滅する。検証は smoke part228。
`cancelable: true` は**起動能力から使う効果を、対象を見てからやめられるようにする**軸で、
候補が1枚でも必ず選択を出し、やめたときは起動能力の「ターンに1回」も消費しない
（2026-08-21 利用者確定。手順は docs/design/INTERRUPTION_POINTS.md §3）。

検証は smoke part114（一般側）と part113（例外側）。

**手札からの召喚では【転召】は必須のコスト**（2026-08-13 利用者報告で修正）。
コアを置く対象になる自分のスピリットが1体もいなければ `validateSummon` が召喚を拒否する
（判定と解決はどちらも `tenshoSpecOf` / `tenshoCandidates` を通す）。

**候補は「召喚コストの支払い後に残るスピリット」で数える**（2026-08-21 利用者報告で修正）。
【転召】は支払いの**後**に解決するため、フィールドのコアを支払い元にして候補が維持コアを割ると
（`payCost` が支払い後に `"deplete"` で消滅させる）、**対象がいないまま召喚が成立**していた。
`validateSummon` が `paySources` の減少ぶんを引いてから候補を数えるようにしてある。
検証は smoke part224。

解決の順序は **「召喚できるかの判定 → 【転召】の対象選択 → 対象の消滅 → 召喚 → 召喚時効果」**。
以前は召喚時効果が先に発揮されており、召喚時効果が犠牲を破壊してしまうカード
（BS08-054 異神獣クトゥルム）では転召そのものが不発になっていた。
転召の対象選択で中断した場合は、内部専用 action `"summonSequence"` を `pendingChoice.queue` へ積んで
選択の解決後に「召喚時効果 →『召喚されたとき』誘発 → 天使長ファニムの疲労付与」へ合流する。

対象になったスピリットは**破壊ではなく維持コア割れによる消滅**なので、破壊時効果は発揮されない。
検証は smoke part175。

### 山札公開（deckReveal）

`{ type: "deckReveal", count, pickType? }`。自分のデッキ上から count 枚を公開し、pickType に一致する
最初の1枚（省略時は先頭）を手札へ、残りを元の順で山札の下に戻す。スワロウアイヴィー。

実対戦（interactiveTargets）では公開ゾーン（`GameState.revealedCards`）へ積み、手札に加える1枚を選ばせる。
**この選択からの再入で、冒頭の `deck.splice(0, count)` がもう一度走ってデッキの上から count 枚が
消えていた**（2026-08-11 に card-notes の突き合わせで発見。スワロウアイヴィー5枚・サルベージ5枚・
闘将カタパルドス2枚・古将ドグウ・ゴレムはネクサス数ぶん）。再入はデッキに触る前に処理して抜ける。

`pickNone` を書くと手札に加えず公開して戻すだけになり、`returnToTop` と併用すると
「好きな順番でデッキの上に戻す」になる（BS06-107 セカンドサイト）。戻す順番は
`revealReturnToDeck`（`toTop` / 内部専用の `placed` で先に選んだカードを上へ）が1枚ずつ選ばせる。

### 手元ゾーン（PlayerState.tegamoto）

公開ゾーン「手元」（2026-07-24 実装）。`PlayerState.tegamoto: string[]`（cardId 配列）で、
viewFor は公開ゾーンとして両者分をそのまま配信する（`GameView.players[pid].tegamoto`）。

- `handMagicToTegamotoDraw` — 自分の手札のマジックカードを好きなだけ手元に置き、置いた枚数ぶんドロー
  （マジックブック main。interactive 時は optional な card choice を1枚ずつ繰り返し、スキップで終了。
  テスト時は全マジック一括の決定的簡略化）
- `discardOpponentTegamotoDestroyPer` — 相手の手元すべてを相手トラッシュへ破棄し、枚数ぶん既存 `destroy`
  に委譲（エクリア。装甲/免疫・interactive 対象選択は destroy 経路を継承。
  「オープンして置かれたカードか」の由来は問わない簡略化）
- `magicFreeGrant` の `scope: "allMagicHandAndTegamoto"` — 色を問わず持ち主の手札/手元のマジックを無償化
  （ミカファール Lv2）。`castMagic` の `fromTegamoto: true` で手元のカードを使用（handIndex は手元の
  インデックス）。手元からの使用はこの scope を持つ発生源が有効なときのみ許可され、
  `noFreeCastOpponent`（凱旋門 e2）で打ち消される。使用後は通常どおり持ち主のトラッシュへ
- クライアント UI（手元パネル・fromTegamoto 送信）は Gemini 担当で実装中（chatbox.md 参照）

### マジックが「このターンの間」継続効果を貸す（turnVirtualInstances / lendSelfThisTurn）

マジックは使用後トラッシュへ行くため、従来は「このターンの間、〜する」という**継続効果**を
表現できなかった（BS05 だけで10枚前後がこれで構造化できずにいた）。
`PlayerState.turnVirtualInstances: CardInstance[]` に**このターンだけの仮想発生源**を持たせて解決する。
設計の全文は `docs/design/TURN_EFFECT_SOURCES.md`。

- **データの書き方**: マジック自身の `effects` に `kind:"magic"` の `{ type: "lendSelfThisTurn" }` と、
  貸したい継続効果を **`levels: null`** で並べる。実例は BS05-071 リアニメイト
  （`reviveOnDestroy` を貸して「【呪撃】持ちが破壊されたら疲労状態で戻る」を1ターンだけ成立させる）
- **新しい kind を作らなくてよい**のが利点。`reviveOnDestroy` / `constraint` / `aura` /
  `keywordGrant` / `mustBlockGrant` などが一斉にマジックから使えるようになる
- **スピリットの「このターンの間」効果も同じ器を使う**（2026-07-31 ルール確認：「このターンの間、
  自分のスピリットすべて〜」は**使用後に召喚したスピリットにも乗る**継続効果が正）。誘発／スタートステップ側の
  action を `lendSelfThisTurn` にし、継続エントリに **`lentOnly: true`** を付ける。
  `lentOnly` は「仮想発生源（`isVirtualSource`）からのみ有効」の意味で、実在するスピリットが同じエントリを
  持っていても恒久化しないためのゲート。`aura` / `keywordGrant` 相当・`colorAs` / `familyGrant` /
  `alsoCostGrant` が対応する。これにより発生源が破壊されてもそのターンは効果が持続する（原作どおり）
- 選択を伴う貸与（BS02-064 音鳥クルーク＝与える系統を選ぶ）は、選択結果を仮想発生源の
  `CardInstance.lentChoiceFamily` に載せ、継続エントリ側は `familyGrant.familyFromChoice: true` で読む
- 走査は `shared/rules.ts` の **`effectSources(board, pid)`** に集約する。
  「フィールドに実在する発生源＋実在しないが効果を出す発生源」を返す器で、将来ここに種類が増える
- **「このバトルの間」は別の器**（2026-08-10 追加）。効果テキストがそう書いているものは
  `{ type: "lendSelfThisBattle" }` を使い、`PlayerState.battleVirtualInstances` へ積む。
  `effectSources` が両方を混ぜて返すので**継続エントリ側の書き方は同じ**（`levels: null` / `lentOnly: true`）で、
  違いは寿命だけ（`clearBattle` で切れる＝同じターンの2回目のバトルには効かない）。
  BS07 のフラッシュ3枚（ダーティフィスト／ニードルショット／ブルームフルート）が該当。
  BP増減も同様に、テキストが「このバトルの間」のものは `bpBuff` の **`scope: "battle"`**
  （`CardInstance.battleBpBuff`。無指定は従来どおりターン終了時まで）

#### ⚠️ 3つの罠（いずれも「無言で壊れる」ため必ず守ること）

| 罠 | 内容 |
| :-- | :-- |
| **`levels: null` 必須** | 既存の走査はすべて `effectActiveAtLevel(effect.levels, currentLevel(source).level)` を通す。仮想発生源はコア0なのでレベル0になり、`levels` を書くと**無言で発火しない**。`scripts/validate-cards.ts` が検査する |
| **`self` は使えない** | マジックの `resolveAction` は `self = null` で呼ばれる。ハンドラで `if (!self) return` と書くと**唯一の用途で必ず no-op** になる（型検査も smoke も通ってしまう）。発生源は **`ctx.sourceCardId`** から取る |
| **走査の A/B 分類** | 「誰が継続効果を出しているか」＝A（`effectSources` を使う）。「盤面に何が存在するか」＝B（`player.field` を直接見る）。**関数単位ではなく、その走査が何を問うているかで判定する**。`countSymbols`（軽減シンボル集計）・`ownFieldSymbolColors`（色ロック）・`checkAuraCondition` の `hasOwnColor` 分岐はB。混ぜると「場に赤が1枚も無いのに赤のマジックを貸しただけで条件成立」「軽減シンボルが増える」といった別のバグになる |

現在 `effectSources` へ差し替え済みのA分類は11個（`tryReviveOnDestroy` / `activeConstraints` /
`hasContinuousKeywordGrant` / `checkAuraCondition` / `effectiveBp` のaura走査 / `mustBlockGrant` 走査 /
`spiritHasFamily` の familyGrant 走査 / `refreshLevelAsOverrides` / **`hasGlobalConstraint`** /
**`costCantAct`** / **`fireFieldEventTriggers`**）。残りは段階移行の対象。

`fireFieldEventTriggers` を寄せたことで、**マジックから誘発効果も貸せる**ようになった
（BS05ソウルクラッシュ＝「このターンの間、『魔界七将』が召喚されたとき疲労スピリットを全破壊」）。
`kind:"fieldEvent"` は action を持つため `validate-cards.ts` の貸与検査からは既定で外れているので、
**貸す側は `lentOnly: true` を必ず書く**こと（書けば検査対象に戻り、`levels: null` が強制される）。

`effectSources` は `kind:"nexusEffectsDisabled"` を持つ発生源が相手にいる間、**対象プレイヤーのネクサスを
一覧から丸ごと外す**（BS05ネクサスブロケイド＝「相手のネクサスすべての効果は発揮されない」）。
判定関数は再帰を避けるため相手側の配列を直接走査する。

⚠️ `hasGlobalConstraint` / `costCantAct` は 2026-08-01 まで `player.field` の直接走査だったため、
**マジックから貸した globalConstraint が無言で無視されていた**（グレートウォール実装時に発覚）。
同時に、クライアントのアタック/ブロックのハイライトが `costCantAct` を一度も呼んでおらず、
実在カード（白夜の虚空・青嵐の虚空）でも表示と実際の可否が食い違っていたため是正した。

`instHasCost` / `instHasColor` のように **state を受け取らない純粋述語**が読む値は、走査ではなく
`refreshLevelAsOverrides` が `CardInstance` へ**都度全消去→再構築**する
（`colorsAsContinuous` / `alsoCostsContinuous` / `armorColorsGranted` / **`treatedAsVanillaContinuous`**）。
全呼び出し箇所の signature を変えずに継続効果へ対応させる定石。

⚠️ バニラ判定は **`instIsVanilla(inst)`** に一本化した（2026-08-07）。`isVanillaCard(card(inst.cardId))` を
直接書くと `kind:"vanillaAsGrant"` の継続付与（BS04スイッチヒッター＝「造兵をバニラとしても扱う」）が
**無言で無視される**。カード（手札・デッキ側＝インスタンスが無い経路）を判定するときだけ `isVanillaCard` を使う。

### 効果の無効化・読み替え（2026-08-01 バッチ）

「効果そのものに介入する」層。既存の走査点に最小の分岐を足す方針で、4枚ぶんの器を入れた。

| 器 | 内容 | 走査点 |
| :-- | :-- | :-- |
| `kind:"bpBuffSuppression"` | 発生源の持ち主から見た**相手**の「BPを+する」効果を発揮させない（古代闘技場Lv1） | BP増加アクションは `actions/buff.ts` の**レジストリを包んで**1箇所でゲート／BP増加オーラは `effectiveBp` のオーラ走査。BPを-する効果は対象外 |
| `globalConstraint:"battlingEffectImmune"` | バトル中の両陣営スピリットは、お互いの**スピリット/マジック**の効果を受けない（茨の決戦地Lv2。ネクサスの効果は通る） | `isEffectBlocked` を装甲・マジック効果耐性と**同じガード地点すべて**へ（破壊・コア除去・疲労・バウンス・候補列挙・マジック対象検証） |
| `action:"attackTriggersAsBlockThisTurn"` | 対象1体の『アタック時』効果をこのターン『ブロック時』へ移す（ブレイブチャージ） | `fireTrigger`（`CardInstance.attackTriggersAsBlockThisTurn`。アタック時には発揮されなくなる） |
| `kind:"awakenFromReserve"` | 【覚醒】のコア移動元に**自分のリザーブ**を追加する（ディノゾールLv2の効果差し替え） | `validateAwaken` / `doAwaken`。`GameAction awaken` の `fromInstanceId` に番兵 `AWAKEN_FROM_RESERVE` を渡す（判定は shared の `canAwakenFromReserve` でクライアントと共用） |

### カード名参照とバトル敗者参照（2026-08-01 バッチ）

BS04 の未実装カードが要求した2つの軸。いずれも `TargetFilter` の軸として足したので、
既存アクション（`destroy` / `destroyAll` / `exhaust` …）にそのまま乗る。

| 軸 | 内容 |
| :-- | :-- |
| `filter.nameContains` | カード名の部分一致（`shared/rules.cardNameContains`）。`battleWon.winnerNameContains` / `constraintSuppression.nameContains` も同じ判定 |
| `filter.sameColorAsBattleLoser` / `sameFamilyAsBattleLoser` | 直前のバトルで「BPを比べ相手のスピリットだけを破壊した」ときの**破壊された側**の色／系統。`normalizeFilter` が `GameState.lastBattleDestroyedColors / Families` を読んで既存の `color` / `family` 軸へ畳む（記録が空なら不発） |

あわせて入れた器:

- `kind:"constraintSuppression"` — 持ち主の対象スピリットが持つ指定タイプの制約を発揮させない
  （`activeConstraints` が合成結果から除外する。獣使いドヴェルグ＝「鎧装獣」の `cantAttack`）
- `ConstraintDef.cantAttack.unlessOpponentHasColorSpirit` — 「相手のフィールドに指定色がいない間」だけ有効。
  **条件判定は `activeConstraints` が行う**ので、`cantAttack` を読む側は変更不要
- `kind:"magicTargetRedirect"` — 相手のマジックがこのスピリットを対象に含むとき、対象をこの1体に絞る
  （アルカナソルジャー・サンクLv2）。`resolveMagic` が `GameState.magicRedirectTo` を**アクションごとに**立て、
  `isEffectBlocked` が各ガードで参照する。対象に含むかは「明示ターゲットが自身」または
  「明示ターゲット無し（全体効果）かつ自身が action.filter に合致」で判定する
- `fieldEvent.selfMode:"source"` — イベント対象ではなく発生源自身を self にする（`battleWon.selfMode` と同型）

⚠️ 免疫のガードは**5ファイル18箇所に散っている**（`hasArmorAgainst` / `hasMagicImmunity` /
`isImmuneToArea` / `isUntargetableByOpponent` の組み合わせ）。新しい「効果を受けない」ルールは**述語 `isEffectBlocked` の中へ足す**こと（ガード地点を再び18箇所さわらずに済む）。
ガード地点そのものを増やすときは1箇所も漏らさないこと。1箇所漏らすと、その経路だけ無言ですり抜ける。
`grep -n "hasArmorAgainst\|hasMagicImmunity"` の各ヒットの前後に新しい述語が同居しているかを機械確認する。

### 起動能力（kind: "activated"）

`{ kind: "activated", timing, levels, cost?, oncePerTurn?, condition?, whileCombined?, action }`。
プレイヤーが任意のタイミングで発動する能力の汎用の器。GameAction `activateAbility{instanceId, effectId}` で発動、
`validateActivateAbility`（タイミング・条件 selfInBattle・優先権・「ターンに1回」・コスト）→ `doActivateAbility`
（コスト支払い→消費の記録→resolveAction→passFlashPriority）。個別効果は `action` に載せるだけ。
クライアントは「起動」バッジUI（覚醒バッジ踏襲）。グラン・ドルバルカン（コア1個で endBattle）。

- `timing`: `flashBattle`＝フラッシュ中のバトルのみ／`flash`＝フラッシュ全般（バトル外＝自分のメインステップも含む）／
  **`main`＝自分のメインステップ中の任意のタイミング**（バトル中は不可。フラッシュ優先権も見ない。2026-08-20 追加）
- `cost` は**省略できる**（追加コスト無し）。省略時は発動するだけで効果が解決される
- `oncePerTurn`: 「ターンに1回」。**発生源1体につき**ターン1回（同名が2体いればそれぞれ1回）。
  消費は `CardInstance.activatedUsedTurn`（effectId → ターン番号）に記録する
- ⚠️ **発動可否の判定は2か所にある**：サーバーの `validateActivateAbility` と、UIのボタン表示を決める
  `shared/rules.activatableAbility`。片方だけ直すと「ボタンが出るのにサーバーが弾く」ズレになる（過去に発生）
- `whileCombined`: 【合体時】の起動能力。**合体しているブレイヴが持つ**（BS12-050 突機竜アーケランサー）。
  バッジはホストに出し、起動対象は**ブレイヴの instanceId**、効果の `self` には**ホスト**を渡す
  （レベル・バトル参加・疲労の判定もホスト。[BRAVE.md](./docs/design/BRAVE.md) §12.3）
- 『自分のメインステップ』でも効果文に「ステップ開始時」と書いてあるものは `kind:"step"` が正しい。
  使い分けは `docs/design/SEMANTICS_AUDIT.md` §3.6

### コア配置修飾（kind: "coreBonus"）

`{ kind: "coreBonus", levels, amount }`。このスピリットに効果でコアが置かれるとき置く数を +amount（ボイド由来）。
コアを置く各アクション（coreCharge / voidCoreToSelf / voidCoreToOther）が `placeCoresOnSpirit` 経由で参照。グラーバ。
逆向きが `{ kind: "coreReturnBonus", levels, amount }`（効果でスピリットからリザーブへ置かれるコアを +amount。
`removeCores`＝リザーブ行きの経路だけが見る。トラッシュ／ボイド行きには効かない。効果文が陣営を限定していないので
**両陣営の発生源**を数える。置かれているコア数は超えない。BS02チャウーLv2）。
⚠️ かつて「マジックは32枚すべて構造化完了」と書かれていたが、**これも枚数ベースの誤った完了宣言**だった。
実際には「メイン：〈固有効果〉／フラッシュ：〈BP+N〉」型のマジック48枚で**メイン側が丸ごと落ちていた**
（フラッシュ側だけ構造化されていたため「そのカードは実装済み」に見えていた）。§4 を参照。
fieldEvent に `opponentDrew`（相手のドロー時に発火。シダフクロウ）を追加。

### 対象選択の絞り込み軸（TargetFilter）— 直交化完了

対象の絞り込み（BP・色・系統・コスト・レベル・キーワード・バニラ・シンボル数・コア数・疲労・self除外）は
`server/src/type.ts` の **`TargetFilter`** に一本化されている。アクションは `filter?: TargetFilter` を持つだけでよく、
新しい軸の組み合わせを表現するのにエンジン改修は要らない。

- 判定は `shared/rules.ts` の `matchesTarget(state, pid, inst, filter, selfInstanceId?)`
- self 相対のBP指定（`maxBp: "selfBp"` / `minBp` / `exactBp`）は
  `server/src/logic/actions/filter.ts` の **`normalizeFilter`** が数値へ解決する
  （self 不在なら `SELF_REQUIRED` を返し、呼び出し側は「対象がいなかった」で no-op）
- `filter` を通るアクション: `destroy` / `destroyAll` / `destroyExhausted` / `exhaust` /
  `refreshOne` / `bpBuff` / `bpBuffAll`。**新しいアクションはこの形で書く**

経緯: 従来は `destroy.maxBp` / `refreshOne.colorFilter` のように**同じ軸がアクションごとに個別フィールドとして
後付け**されていた（BS01〜BS04 で計28個）。第1段階で互換層 `legacyToSpec` を挟んで経路を新形式へ一本化し、
**第2段階（2026-07-30）で cards.json の40箇所・35枚を `filter` へ移行し、旧フィールドと互換層を削除**した。

⚠️ **cards.json は tsc の型検査対象外**なので、旧フィールドを書いても TypeScript は何も言わず、
`normalizeFilter` は `filter` しか見ないため**絞り込みが無言で消えて効果が広く当たる**。
`npm run validate:cards` が (1) 旧フィールドの残存、(2) `filter` の未知の軸（キーの打ち間違い）、
(3) そのアクションが見ない軸（`exhaustAll` は `cores` / `excludeSelf` のみ対応）の3つを検査する。

### 免疫・効果無効

- `constraint untargetableByOpponent`（ワルキューレ）: 相手の**対象を取る**効果（`pickEnemyByBp` 自動選択・
  明示ターゲット）の対象にならない。範囲効果（destroyAll 等）には無力
- CardInstance の一時フラグ `immuneToOpponentThisTurn`（フェザーバリア、ターン終了でリセット）:
  相手のカード効果を一切受けない（対象＋範囲の両方から除外）
- CardInstance の一時フラグ `blockConstraintNegatedThisTurn`（バーストファイア）:
  validateBlock で自身の cantBlock/cantBlockLowerBp を無視。免疫判定はクライアントの対象選択にもミラー

### コスト修飾（kind: "costMod"）

`{ kind: "costMod", levels, colorFilter, amount }`。フィールドの発生源から、指定色のカードの
使用コストを両プレイヤー分 amount だけ増やす（`effectiveCost` にフック、サーバー/クライアント両方）。
例: ルビーの太陽（白カードのコスト+1）。

### フィールドイベント誘発（kind: "fieldEvent"）

`{ kind: "fieldEvent", event: "ownLifeDamaged" | "ownSpiritDestroyed" | "anySpiritAttacked", phase?, turn?, levels, action }`。
自分のライフ被弾（致死時は発火しない）・自分のスピリット破壊（destroy/deplete 両方、onDestroy の後）・
アタック宣言（両陣営のフィールドから発火、self はアタックしたスピリット）に反応してフィールドから発火する。
phase / turn で『相手のアタックステップ』等の限定が可能。
例: 命の果実（被弾で draw、Lv2 は +coreGain）、侵食されゆく銀世界 Lv2、魔帝の墓標 Lv2（アタック宣言で自コアをトラッシュへ）。
アクション `refreshOne`（キーワード／色フィルタ付き1体回復。天使エンジュ＝黄限定）・`coreRemoveSelf`・`coreToTrashSelf`、
オーラの `summonedThisTurnOnly`（風吹く丘陵 Lv2「このターン召喚された自分のスピリット+1000」）も追加。
fieldEvent は `colorFilter`（ownSpiritDestroyed で破壊されたスピリットの色を限定。祝福されし大聖堂＝黄）にも対応。

イベント対象で絞る軸（いずれも `selfOverride` のインスタンスを見る）:
- `nameIncludes: string[]` — イベント対象のカード名がいずれかを含むときのみ（BS05ペンタン帝国Lv2＝「ペンタン」/「アンプルール」）
- `targetSameLevelAsSelf` — `targetInstanceId` のスピリットのLvがイベント対象と同じときのみ（ペンタン帝国Lv2＝同Lvにブロックされたとき）
- `eventTargetIsSelf` — イベント対象が発生源自身のときのみ（スクルディア＝「**この**スピリットが疲労したとき」）

⚠️ **イベント対象を `self` にするということは、解決の主体もその持ち主になる**（2026-08-16 に実バグ）。
「**相手の**スピリットが〜したとき、**自分は**ドローする」を素直に書くと**相手がドローする**ので、
そういうエントリには **`selfMode: "source"`**（self＝発生源、主体＝発生源の持ち主）を必ず付ける。
SD01-028 呪われし神殿Lv2 がこれで相手にドローさせていた。

⚠️ `ownSpiritBlocked` は **self にブロックされた自分のスピリット（アタッカー）を渡す**
（`refreshSelf` が「ブロックされたこのスピリットを回復」として機能する。2026-08-07 に selfOverride を追加）。
`targetInstanceId` は従来どおりブロッカー。花の子リップの `levelOverrideTarget` は targetInstanceId しか見ないため影響を受けない。

### フィールド全体制約（kind: "globalConstraint"）

`{ kind: "globalConstraint", levels, constraint }`。フィールドの発生源から**両陣営の全スピリット／ネクサス**に効く。
`hasGlobalConstraint(state, type)` で判定。
- `singleCoreCantAct` — コア1個のスピリットはアタック/ブロック不可（魔帝の墓標）。validateAttack/Block と
  クライアントのハイライトに反映
- `nexusIndestructible` — すべてのネクサスは破壊されない（オーディーン Lv2-3）。destroyNexus 冒頭で遮断
  （バウンス returnNexusToHand は破壊ではないため対象外）
- `coresToOpponentReserveGoToTrash` — 発生源の持ち主から見た**相手**のリザーブへ、スピリット/ブレイヴ/マジックの
  効果で置かれるコアは、その相手のトラッシュへ振り替わる（BS12-X02 魔羯邪神シュタイン・ボルグ Lv2-3）。
  **主語が無いので両陣営の効果が対象**（2026-09-06 ユーザー確認。BS12-072 と同じ読み）。
  ネクサスの効果とルール処理（バトル・場を離れるとき）は対象外で、判定は `removal.ts` のコア移動の共通経路1か所

### キーワード付与（tempKeywords / kind: "keywordGrant"）

- **一時付与**: `grantKeyword` アクションが対象の `CardInstance.tempKeywords` に
  `{ keyword, colors? }` を push（ターン終了でリセット。PhaseManager の一時フラグ処理）
- **継続付与**: `{ kind: "keywordGrant", levels, keyword, target: "ownAll", familyFilter?, phase? }` —
  発生源が場にありレベル有効の間、持ち主の familyFilter 一致スピリットすべてに付与。
  phase 指定でそのステップ中のみ（ターンプレイヤー不問＝『お互いの〜ステップ』。暴双龍ディラノス Lv2-3）
- **状態対応の判定** `spiritHasKeyword(state, ownerPid, inst, keyword)`: 静的 ‖ 一時付与 ‖ 継続付与。
  フィールド上のスピリットを判定する箇所（覚醒API・unblockableBy keywordFilter・激突・
  destroy/refreshOne の keywordFilter・aura keywordFilter）はすべてこちらを使う。
  手札の神速判定はカード静的（hasKeyword）のまま。付与された装甲は `hasArmorAgainst` が
  tempKeywords も見るので機能する。クライアントは `spiritHasKeywordView` でミラー
  （覚醒バッジ・ブロック可否・装甲対象選択・実効BP表示）
- aura は `keywordFilter?: Keyword` に対応（「【覚醒】を持つ自分のスピリットすべて+1000」＝ディラノス Lv1-3。
  keywordGrant で付与された覚醒もカウントされる）

### 効果解決中のプレイヤー選択（pendingChoice）

`GameState.pendingChoice = { pid, kind: "target", prompt, candidates, optional, action, selfInstanceId, queue }`。
効果解決が対象選択を要するとき中断してセットし、選択待ち中は `resolveChoice` 以外のアクションを拒否する。
`{ type: "resolveChoice", instanceId? }` で再開（省略＝スキップは optional のみ）。中断時に残っていた
誘発エントリは queue（instanceId ベースで直列化可能）に積まれ、選択後に順に消化される（再中断も可）。
候補1件は選択なしで即解決、0件は不発。viewFor は相手視点の candidates をマスクする。
クライアントは candidates を `targetable` ハイライトし、クリックで送信（「選ばない」ボタンは optional 時のみ）。
共通ヘルパー `requestChoice`。選択を使う初のアクションは `coreToOpponentTrashChoice`
（魔界侯爵コキュートス: 自分のリフレッシュステップで自身が回復したとき（step condition
`selfWasRefreshedThisStep`）、相手のスピリット/ネクサスを選んでコアを相手トラッシュへ）。
**既存の自動選択アクションは変更していない**（選択式への置き換えは今後 opt-in で段階導入）。

#### トグル選択（「予算内で好きなだけ破壊する」。2026-08-24）

体数が決まっていない選択（`destroyByCostBudget` / `destroyByBpBudget`）は、
1体ずつ聞き直すのではなく**トグル**で選ばせる。クリックで選択、もう一度クリックで選択解除。

- **選択済みも `candidates` に残す**（＝もう一度押すと外れる）
- `PendingChoice.selectedIds` が選択済み。クライアントは `.choice-selected`（緑枠）で描く
- 選んだ合計は `prompt` に出す（「コスト合計 4／5」）。予算に収まらない未選択は候補から外れる
- `PendingChoice.skipLabel` でスキップボタンを「これで破壊する（2体）」に差し替える。
  **このパターンではスキップが中止ではなく確定**なので `resolveOnSkip` とセットで使う
  （`resolveOnSkip` は `kind:"card"` 限定だったのを `kind:"target"` にも広げた）
- 破壊は選び切ってから `destroyTargetsBatch` へまとめる（復活の確認で中断してもバッチが続きを回せる）
- 非対話（テスト・自動解決）は従来の貪欲選択のまま

> **「ここでプレイヤーに選ばせたい」となったら [docs/design/INTERRUPTION_POINTS.md](./docs/design/INTERRUPTION_POINTS.md) を先に読む。**
> 中断できるかは**どの層にいるか**で決まる（`shared/rules` の述語からは中断できない）。
> 層ごとの可否と実装パターン（アクションハンドラで聞く／途中経過を action に載せて再入する／
> トグルで選ばせる／意思をあらかじめ盤面の状態にする）、新設の手順をそこにまとめてある。

### 「アタック時 → ブロック時」の読み替え

**書き換えはすべて「追加」**で、元の時にも発揮する（Q24527・Q1953・Q24677。2026-11-13 ユーザー確定。以前は移し替えだった）。
判定は `shared/rules/effectHeading.ts` に集めてある：`firesAs`（書き換えを足した見出し。いつ発揮するか）と
`printedSides`／`printedTrigger`（印刷された見出し。「『アタック時』効果は発揮されない」が見る。Q24751）。
結果連動型（『ブロック時』BPを比べ破壊したとき 等）も書き換えに従う（Q20008 セイバーシャーク）。

| 器 | 期間 | カード |
| :-- | :-- | :-- |
| `timedEffect` の `triggerSwap`（`from`） | このターン | ブレイブチャージ・アタックシフト・マクラーンスラッシュ・セイバーシャーク |
| `kind:"attackTriggersAsBlockGrant"` | 発生源が場にある間 | BS04ドラグノ近衛兵Lv1-2 |
| `kind:"blockTriggersAsAttackGrant"` | 発生源が場にある間 | BS07大械獣ギガ・テリウム・SD11-008 |
| `kind:"funsaiOnBlock"` | 発生源が場にある間 | 士気高き大本営 |
| `kind:"koboOnBlock"` | 発生源が場にある間 | BS03星降る巡礼地Lv2 |

`attackTriggersAsBlockGrant` は `target:"anyAll"`（効果文が修飾なしの「スピリット」＝両陣営）に対応するため、
**両プレイヤーの発生源**を走査する。`phaseTurn` は
**発生源の持ち主**基準で判定する（『相手のアタックステップ』＝発生源の持ち主が非ターンプレイヤー）。

`koboOnBlock` は `resolveBattle` の末尾で、ブロッカーの持ち主基準で
`resolveKoboOnBattleEnd` をもう一度呼ぶ（アタッカー側の解決はそのまま）。

### バトル結果誘発（heading / kind: "battleWon"）

- triggered の `heading?: "attack" | "block" | "attackOrBlock"` — 印刷された見出し。その側で発揮するときだけ発火する
  （キングタウロス大公 Lv2-3「アタック時に相手だけ破壊→ライフクラッシュ」）。`npm run validate:gaps` が効果文と突き合わせる
- `{ kind: "battleWon", role, levels, action }` — 持ち主のスピリットが指定役割で勝利したとき、
  フィールドのネクサス等から発火。**resolveAction の self には勝利したスピリットが渡る**
  （refreshSelf が「勝った自分のスピリットを回復」として機能する。無限蟲の蟻塚・古龍の縄張り Lv2）。
  勝者の絞り込み軸は vanillaWinnerOnly / winnerNameContains / winnerMinCores / winnerFamilyFilter /
  **winnerKeywordFilter**（BS03熾烈極める最前線Lv2＝覚醒持ち）
- 敗者の参照軸は `TargetFilter` の sameColorAsBattleLoser / sameFamilyAsBattleLoser /
  **sameBpAsBattleLoser**（`GameState.lastBattleDestroyedBp` を exactBp へ解決する。記録が無ければ対象なし）

### 必ずアタック（constraint: mustAttack）

`validateEndTurn` が、レベル有効な mustAttack 持ちでアタック可能（回復状態・cantAttack でない）な
スピリットがいる間はターン終了を拒否する（ウィル・オーブ・ディザスター）。

### ブロック制約（kind: "constraint"）

`{ kind: "constraint", levels, constraint: ConstraintDef }`。RuleValidator.validateBlock が参照する宣言的ルールで、
クライアントのブロック可能ハイライトにも同判定をミラー。
`kind: "constraintGrant"` は同じ `ConstraintDef` を自分のスピリットへ継続付与する
（対象の絞り込み軸は minLevel / keywordFilter / vanillaFilter / **minSymbols**（シンボル数。BS05最古龍の顎Lv2＝2つ以上）／
**nameIncludes**（カード名。BS05天焦がす大聖火Lv2＝「巨人」）／phaseTurn）。
- `cantBlock` — このスピリットはブロックできない（テラノセイバー等）
- `cantAttack` — このスピリットはアタックできない（カイザレオン大帝Lv1。mustAttack の対象からも除外）
- `cantBlockLowerBp` — 自分より実効BPが低いアタッカーをブロックできない（リザードマン等）
- `immuneToOpponentSummonEffects` — このスピリットは、**相手のスピリットの**『このスピリットの召喚時』効果を受けない
  （BS05リトルナイト・ランスロットLv3）。`fireSummonTrigger` が解決中だけ `GameState.resolvingSummonTriggerPid` を立て、
  `isEffectBlocked` がそれを見て判定する。フラグは選択待ちを跨いでも残り、`handleAction` の事後フックが
  選択の解決後にクリアする
- `unblockableBy`（colorFilter / keywordFilter / maxCores / levelFilter / costAtMostAttacker / **nonVanilla**）— このスピリットの
  アタックは指定色／キーワード持ち／コア数以下／**指定レベル**／**アタッカーのコスト以下**／
  **カードに効果の記述を持つ**スピリットにブロックされない（ボーン・グラディエイター＝緑、ラビクリスタ＝赤、
  スピノアックス＝神速、悪魔スプラー・デースペル＝レベル基準、ポテンシャルパワー＝相対コスト、
  BS05幻獣王リーンLv3＝効果持ち）。
  条件つきの2軸は `activeConstraints` が判定して制約自体を外す:
  `requireOwnFieldColorNexus`（持ち主の場に指定色のネクサスがある間。鷹人ホークアイLv2）／
  `requireOwnCostCountAtLeast`（持ち主の場に指定コストのスピリットがN体以上いる間。幻獣王リーンLv3＝コスト2が3体以上）
- `mustAttack` — アタック可能なら必ずアタック（ウィル・オーブ等）
- `untargetableByOpponent` — 相手の対象を取る効果の対象にならない（ワルキューレ）
- `canDirectAttack`（targetFilter: rested / singleCore / recovered / any、targetMinBp、**targetMinCost**、
  targetCombinedOnly、**targetHighestBp**）— アタック時に条件を満たす相手スピリットを
  指定してアタックできる（指定アタック）。attack アクションの `targetSpiritInstanceId` で対象を渡す。
  **手順は [TIMING_CHART.md](./docs/design/TIMING_CHART.md) §1.10**（2026-09-06 ユーザー提供）：
  ブロックが確定するのは**アタック時効果と【バースト】をすべて解決した後**で、それまでは
  `battle.directedTargetInstanceId` に控えるだけ。指定は**正規のブロック宣言として成立**するので
  疲労状態のままでも成立し『ブロック時』効果も発揮する。**【装甲】/【重装甲】持ちは指定できない**。
  指定先が場を離れる／アタッカーが効果を失うと**通常のアタックに戻る**（フラッシュタイミングは消えない）。
  クライアントは「アタッカー→対象選択 or プレイヤーへ」の分岐UI（イリュージョナ＝疲労指定、スモゥグ＝コア1個指定、
  BS12-008＝BP最大指定）
- `tenshoCoreSubstitute` — このスピリットが【転召】の対象になったとき、**疲労することで**上のコアすべてを
  指定場所に置いたものとして扱う（実際にはコアを失わない代替。BS05の竜使い6枚＝各色1枚。
  BS05-007/017/026/034/043/053）。「〜することで」は**任意**なので、`dumpAllCoresTensho` は
  interactiveTargets 時に「疲労してコアを維持する／疲労せずコアを置く」の option choice
  （action `tenshoSubstituteChoice`）を出す。すでに疲労中はコストを払えないため確認を出さず通常の転召になる。
  自動時（テスト）は疲労側を選ぶ決定的簡略化

### アタックステップ終了（endAttackStep）

`{ type: "endAttackStep", onlyOpponentTurn? }` は既存の遅延フラグ `endAttackStepAfterBattle` を立て、
handleAction 事後フック `forceEndTurnIfFlagged` がバトル終了後に安全にターンを終了する
（サイレントウォールと同じ機構）。`onlyOpponentTurn:true` は相手ターン限定（妖機妃ソール onDestroy）。

`onBattle` は「BPを比べて勝った側（相手だけを破壊した側）」にのみ発火し相打ちでは発火しないため、
効果文『BPを比べ相手のスピリットだけを破壊したとき』と厳密に等価
（フェニキオス・ナージャ・ブランボアーを構造化。『アタック時』限定は `heading` で対応済み）。

未構造化の残り（31枚）— **※ この一覧は当時（BS01作業中）の履歴。現在は BS01〜BS03 の効果文を持つ
全カードが構造化済みで、ここに挙がったカードもすべて対応済み**:
- マジック2枚: バーストファイア（効果無効）・フェザーバリア（効果耐性）
- ネクサス3枚: 燃えさかる戦場Lv2（強制ブロック。2026-07-25 に mustBlockGrant で対応）・
  ルビーの太陽（コスト増ルール）・百識の谷（ドロー枚数修正）・
  魔帝の墓標（全体アタック/ブロック制約＋アタック時コアボイド送り）等
- スピリット: 効果耐性・破壊耐性、疲労スピリットへの指定アタック、トラッシュ回収（選択依存）、
  コア再配置（プレイヤー選択依存: 要塞龍ギガLv2・チェンジングコアmain等）、
  相手ドロー時誘発、条件付きバトル効果の一部など

`fireTrigger` は同一トリガーの複数エントリを配列順にすべて実行する（複合可。
例: ジークフリード Lv3 破壊時 = coreGain + lifeCharge で「ボイド→ライフ」を厳密等価に表現）。

### バトル終了後の破壊（destroyBlockerAfterBattle）

`{ type: "destroyBlockerAfterBattle", costSelfCoresToTrash }` は、発生源（ネクサス）上のコアを
そのトラッシュへ置くことで、**いま宣言されたブロッカーを＞７（バトル終了）で破壊する予約**を立てる
（`BattleState.endBattleDestroy`）。破壊は `runBattleStep` の＞７で、【呪撃】の直後に解決する。

- 発揮（＝コストの支払い）は**ブロック宣言の時点**。支払いでレベルが下がっても予約は残る
- 予約時に発生源の色を控える（発生源が場を離れた後でも装甲の判定ができるようにするため）
- 装甲・効果耐性は**＞７のその時点**で `resistanceAgainst` により判定する
- データ側は `kind:"fieldEvent"` `event:"ownSpiritBlocked"` に `selfMode:"source"`（self＝発生源）と
  `optional:true`（「〜することで」＝任意コスト）を添えて使う。BS01-104 千本槍の古戦場Lv2

規則の一次資料は [TIMING_CHART.md](./docs/design/TIMING_CHART.md) §2。

### ステップ誘発（kind: "step"）

`{ kind: "step", step: Phase, turn: "own"|"opponent"|"both", levels, action, timing? }`。
PhaseManager が各ステップ処理直後に `fireStepTriggers(state, step)` を呼び、
両者のフィールド（スピリット＋ネクサス）から該当効果を実行する（勝敗決定で打ち切り）。
`timing: "end"` を書くと「そのステップの**終了時**」に発火する（省略時＝ステップ開始時）。
`beforeDraw: true`（step:"draw" 限定）を書くと**ドローより前**に発火する。ドローステップは
「ドロー前の効果」と「ドロー本体＋それ以外の効果」の2区間に分かれており、前者で
`GameState.drawStepSkipped` が立つと後者は引かずに進む（BS07-058 常闇の聖堂Lv2
「ドローしないことで」＝ドロー自体が支払い。`recoverSpiritFromTrash.costSkipDraw`）。
区間を分けているのは、発動確認で中断したときの再開が `turnStartResumeStep` で
「次の区間から」になるため。指定の無い step:"draw" は従来どおりドローの後に発火する
（引いたカードを破棄の対象にできる百識の谷Lv1が依存している）。
いまは `attack` にだけ発火点があり、`PhaseManager.endTurn` がエンドステップへ移る直前に
`fireStepTriggers(state, "attack", undefined, "end")` を呼ぶ（紫水晶の森Lv2）。
例: 千年雪の尖塔（自分スタートステップにネクサス/スピリットバウンス）、
侵食されゆく銀世界（相手アタックステップにトラッシュコア全回収）、
賢者の樹 Lv2（自分エンドステップに全回復）。

### 常時BP修正（kind: "aura"）

`{ kind: "aura", levels, aura: AuraDef }`。AuraDef は
対象（self / ownAll）× colorFilter × battlingOnly × 量（amount 固定 / amountPer×counter）×
condition（色・系統・リザーブ有無）の組み合わせ。
`effectiveBp(state, pid, inst)` が基礎BP（tempBpBuff込み）にオーラを加算し、
**バトル解決（resolveBattle）・効果の対象自動選択（pickEnemyByBp / destroyAll）・
クライアントのBP表示**はすべて実効BPを使う。
counter: ownReserve / ownNexuses / allNexuses / ownExhausted / {ownFamily}。
発生源のレベル判定は素の currentLevel（再帰回避）。
例: ガウシルヴィア（リザーブ数比例）、オーディーン（両者ネクサス数比例）、
主無き古城（自分の紫全体+1000）、燃えさかる戦場（バトル中の自分スピリット+1000）。

`destroy` は `maxBp` 省略（BP不問）と `keywordFilter`（指定キーワード持ちのみ）に対応
（晶輝龍ディアマット「【神速】を持つスピリット1体を破壊できる」を構造化）。

### 複合効果（1タイミング複数アクション）

`resolveMagic` は timing に一致する**すべての** magic 効果を配列順に実行する
（例: ハンドリバース main = 手札全破棄 → 相手手札数ぶんドロー）。
既存カードに同一 timing の複数エントリは無かったため、この変更で挙動が変わったカードはない。

### マジックの対象指定

`castMagic` コマンドは `targetInstanceId`（任意）を受け付ける。
`resolveMagic` → `resolveAction` へ伝播し、`coreRemove` / `bpBuff` / `exhaust` / `destroyExhausted` が対象として使用する。
対象未指定時のフォールバック: `coreRemove` は相手フィールドのBP最大スピリット、
`bpBuff` はバトル中の自分スピリット優先（いなければ自分フィールド先頭）。
クライアントは `magicTargetSide()` で対象側（自分/相手）を判定し、
手札クリック → 対象スピリットクリックの2段階UIで送信する。
`RuleValidator` は指定された対象がフィールドに実在するかを検証する。

**対象選択はサーバー側（pendingChoice）へ一本化する**（2026-08-21 利用者確定）。
クライアントが先に対象を選ぶ形は「どちら側か」しか見ておらず、効果の条件（`filter`）・
対象の体数（`count`）・**選ぶのが相手かどうか**（`chooserIsTarget`）が反映されないため、
27枚で食い違いが出ていた。移行の受け口として `GameEngine.usableMagicTarget` が

- 効果の `filter` を満たさない対象
- `count` が2以上＝**複数体が対象**なのに1体しか渡されていない場合（体数を表すアクションのみ。
  `COUNT_IS_BODIES` のホワイトリストで判定する。`coreCharge` のコア個数や
  `countAsMultipleThisTurn` の「◯体分として数える」と混同しないため）
- `chooserIsTarget`＝**選ぶのは相手**の効果

を捨て、対象未指定として解決へ進める（＝サーバーが候補を出して選ばせる）。検証は smoke part223。

`anySide`（自分か相手のどちらでも選べる）は、クライアントが片側しか選ばせられず
サーバーに届かなかったため、**クライアント側で先取りをやめた**（2026-08-23）。
`magicTargetSide` は `anySide` の効果に対して `null` を返し、対象未指定で `castMagic` を送る。
これで該当8枚がサーバーの `pendingChoice` を通り、両陣営から選べるようになった。
`bpBuff` だけは選択待ちを立てる経路が無かったので追加してある
（`anySide` かつ対話時のみ。非対話は従来どおり自分の場から自動選択）。
なお `bpBuff` の型に `anySide` が無く、**ストロングドローのデータに書かれていたのに無視されていた**。
同文（陣営を書いていない「スピリット1体をBP+」）のダークコフィンのフラッシュ側は
`anySide` 自体が抜けていたので足した。検証は smoke part229。

### 効果実装漏れの解消で足した器（2026-08-07）

`docs/design/EFFECT_GAPS_PLAYBOOK.md` の残件を片付けるために追加したもの。
どれも「1つ足すと1〜2枚が書ける」粒度なので、似た効果文を書くときはまずここを見る。

| 器 | 意味 | 判定を持つ場所 | 代表カード |
| :-- | :-- | :-- | :-- |
| `battleWon.selfOnly` / `.optional` | 発生源自身が勝ったときだけ発火／「〜できる」 | `fireBattleWonTriggers` | 要塞龍ギガ Lv2 |
| `action:"swapOpponentCores"` | 相手スピリット2体（実効BP上位）のコアをすべて入れ替える | `actions/cores.ts` | 天使スローン Lv2･Lv3 |
| `step.timing:"end"` ／ `condition.ownRefreshedSpiritsAtLeast` | ステップ終了時の誘発／回復状態スピリットの体数条件 | `fireStepTriggers`・`PhaseManager.endTurn` | 紫水晶の森 Lv2 |
| `magicRestriction:"costLimitAll"`（`maxCost` / `requireOwnKeyword` / `phase`） | お互い、指定コスト以下のマジックを使用できない | `shared/cost.hasMagicCostLock` | 青嵐の虚空 Lv2 |
| `magicTargetRedirect.protectFamily` / `.protectColor` | 「持ち主の指定系統・色のスピリットが対象」で発動し、対象を発生源へ付け替える | `setMagicRedirect` | プリンセス・スノーホワイト |
| `kind:"jugekiCoreToVoid"` | 【呪撃】で破壊する相手スピリットのコアをボイドへ（破壊の直前に取り除く） | `applyJugekiCoreToVoid` | 魔影街 Lv1 |
| `action:"markUnblockableThisTurn"` ＋ `CardInstance.unblockableOnceThisTurn` | 「ターンに1回ブロックされない」印。`clearBattle` で使い切る | `shared/block.canBlock` | 強者統べる大地 Lv2 |
| `action:"discardBothHands"` | お互いが手札からN枚を破棄（末尾から＝簡略化） | `actions/battleFlow.ts` | 魔界七将パンデミウム Lv3 |
| `kind:"battleBpAsLevel"` | **バトルのBP比較のときだけ**別レベルのBPを使う | `EffectModules.battleBp` | 果て無き地平線 Lv1 |
| `kind:"familySuppression"` | 条件に合うスピリットは系統をないものとして扱う | `shared/rules.spiritHasFamily` の先頭 | 暗礁海域 Lv1 |
| `kind:"handKeywordGrant"` | **手札**のカードへの継続付与（手札に書き込まず場の発生源を見る） | `shared/rules.hasHandKeywordGrant` | 緑芽吹く原野 Lv2 |
| `kind:"bothSidesTargetRedirect"` | 「お互いを対象とするマジックの効果」の対象を片側のみに変更 | `EffectModules.bothSidesPids` | 封印された魔導書 Lv1 |

> `bothSidesPids` は**両陣営を対象にするアクション8種の共通入口**になった
> （`destroyNexus` / `exhaustAll` / `returnAllToHand` / `nexusCoresToTrash` の `side:"both"`、
> `bothSidesCoreToTrash`、`bothSidesCoreToVoid`、`draw side:"both"`、`discardBothHands`）。
> 新しく「お互い」のアクションを足すときは `["p1","p2"]` を直書きせず、これを呼ぶこと。

### カード種別を一時的に変える（2026-08-10）

BS03-147 ゴーレムクラフト「自分のネクサスすべては、このターンの間、ネクサスとしての効果を失い
"コスト:1/系統:「造兵」/Lv1コスト:1/Lv1BP:2000/効果の記述なし"のスピリットとして扱う」で追加した軸。

**ネクサスをアタック・ブロック・バトルに参加させる仕組みは作っていない。**
`field.nexuses` から `field.spirits` へ**同じインスタンスのまま移す**方式にしたので、
スピリットの器（アタック・ブロック・BP比較・全体破壊・体数カウント・対象選択＝エンジン内で
`field.spirits` を列挙している数百箇所）がそのまま効く。別カードへ差し替えないため
`cardId` も変わらず、破壊時は `destroySpirit` がネクサスのカードをトラッシュへ送る（追加実装なし）。

| 器 | 意味 | 判定を持つ場所 |
| :-- | :-- | :-- |
| `action:"treatOwnNexusesAsSpiritsThisTurn"` | 対象ネクサスを spirits へ移し、上書きを載せる | `actions/grant.ts` |
| `CardInstance.asSpiritThisTurn`（`cost` / `family` / `levels`） | スピリットとしてのステータス上書き。ターン終了時に元へ戻す目印も兼ねる | `PhaseManager.endTurn` が戻す |
| `instLevels` / `instMinLevelCores` | レベル表・維持コアを**インスタンスから**求める。**ネクサスのLv1コアは全107枚が0**なので、これが無いとコア0でも消滅しない | `shared/rules` |
| `instBaseCost` / `instFamilies` | コスト・系統の上書き（`instHasCost` / `instAllCosts` / `spiritHasFamily` が経由する） | `shared/rules` |
| `instEffectsSuppressed` | 「持つ効果すべてを発揮しない」の**共通述語**。`effectsDisabledContinuous`（BS07ルナースラッシュ）と `asSpiritThisTurn`（＝「ネクサスとしての効果を失い」）を1つにまとめた | `shared/rules` |

> 発揮を止める箇所は必ず `instEffectsSuppressed` を通すこと（`effectSources` / `activeConstraints` /
> `spiritHasKeyword` / `EffectModules.fireTrigger` の4か所）。
> 片方の軸だけを直接見ると、もう一方が無言ですり抜ける。
> 同じ理由で、**場のインスタンスの維持コアは `minLevelCores(getCard(...))` ではなく
> `instMinLevelCores(inst)` を使う**（手札のカードから求める召喚・配置の経路は `minLevelCores` のままでよい）。

### 保留確認（アクションの奥から任意コストを尋ねる）— 2026-08-10 に2例目

「〜**することで**、〜する」は任意コストなので、実対戦では確認を出さなければならない。
ところがその判定点は `destroySpirit` や `millDeck` のように**アクションハンドラの奥**にあり、
その場では中断できない（`pendingChoice.queue` は `EffectAction` の列しか運べない）。

対処は次の3段構えで統一する。**新しく「〜することで無効にする／〜のかわりに」を足すときはこの形に倣うこと。**

1. 判定点では**結果を見送って** `GameState.pending◯◯s` の行列へ積む（本来の処理は行わない）
2. `GameEngine.handleAction` の末尾＝アクションを解決しきった安全な地点で、行列から1件だけ
   `pendingChoice` を立てる（`confirm: true` / `optional: true` / `action: {type:"noop"}`）
3. `doResolveChoice` で、承認ならコストを払って確定、**拒否なら見送っていた処理をそこで行う**。
   再入して無限に確認が出ないよう、やり直す呼び出しには打ち切りフラグを渡す

| 例 | 行列 | 見送るもの | 打ち切りフラグ |
| :-- | :-- | :-- | :-- |
| `reviveOnDestroy.optional`（BS06暴かれた墓石Lv2） | `pendingReviveConfirms` | 破壊 | `destroySpirit(..., { skipRevive })` |
| `kind:"deckMillNegate"`（BS08鳳翼の聖剣Lv2） | `pendingDeckMillNegates` | デッキ破棄 | `millDeck(..., { skipNegate })` |

> 非対話（smoke の既定）では確認を出せないので、**その場で支払って発動する**簡略化にそろえる。
> 復活の確認と1点だけ違うのは、**発生源が場を離れていた項目を捨てないこと**。
> 復活は捨てれば「復活しなかった」で済むが、破棄を捨てると「破棄されないまま消える」ので、
> そのときは見送っていた破棄を実行する。
>
### 効果耐性は1つの入口に集約する（2026-08-10）

**新しく「相手のスピリットに何かをする」処理を書くときは、耐性の述語を並べずに
`EffectModules.resistanceAgainst` を1回呼ぶこと。** 判定表は `shared/rules.boardResistanceAgainst` にある。

```ts
const resisted = resistanceAgainst(state, targetOwnerPid, target, attemptOf(ctx, "destroy", "targeted"))
if (resisted) { log(state, `…は効果を受けなかった（${resisted.label}）。`); return }
```

集約前は6つの述語に分かれていて、**呼び出し側が「どれを見るべきか」を毎回自分で判断していた**（約70か所）。
書き忘れても型は通り smoke も落ちないため、実際に穴が空いていた:
範囲コア奪取が【装甲】を素通り／destroy の対象指定経路だけ完全耐性が抜け／
exhaustAllByColor だけ完全耐性が抜け／クライアントの対象ハイライトにも同じ抜け。

判定軸は2つ。**どちらも渡さないと無言で挙動が変わる**:

| 軸 | 値 | 効くもの |
| :-- | :-- | :-- |
| `op` | `destroy` / `bounce` / `exhaust` / `coreRemove` / `other` | `bounce` と `exhaust` **だけ**が専用の耐性を持つ |
| `scope` | `targeted` / `area` | 「相手の効果の対象にならない」は **`area` では効かない** |

- 「相手限定の耐性は自分の効果には働かない」は入口が `actorPid` で自動的に扱う。
  **anySide 系の非対称ルールを呼び出し側で書き分ける必要はない**
- 発生源の色（`sourceColors`）を渡し忘れると装甲が判定できない。ハンドラでは `actions/filter.attemptOf(ctx, …)` を通す
- 候補列挙（`pickEnemyCandidates` / `pickEnemyByBp` / `pickAnySide*`）も内部でこれを呼ぶ。
  **戻す・疲労させる効果の候補列挙では第7引数に `op` を渡すこと**（渡さないとバウンス耐性・疲労耐性が効かない）
- 返り値の `category` は**分岐用ではなくログ・UI表示用**。呼び出し側は「防がれたかどうか」だけ見る
- `hasArmorAgainst` などの個別述語は入口の内部実装。**直接呼んでよいのはバトル文脈の装甲だけ**
  （【呪撃】を装甲で防ぐ判定と `reviveOnDestroy.byBattleVsArmorColor`。どちらも「効果が届くか」ではなく装甲の色そのものを問う）

判定表そのものは `scripts/smoke/part158.ts` が固定している。表を変えるとそこが落ちる。

#### コストを払って受けない耐性（`EffectAttempt.probing`）

`kind:"targetNegateByHandDiscard"`（BS08竜騎集う円卓Lv2「手札1枚を破棄することで、その効果を受けない」）だけは
**判定に副作用がある**。素直に純粋述語へ足すと候補フィルタが1体ごとに呼ぶので手札が溶びる。2段に分けてある:

| 段 | 呼ぶ側 | 挙動 |
| :-- | :-- | :-- |
| `probing: true` | 候補列挙（`pickEnemy*` / `pickAnySide*`）**だけ**が立てる | 防がない＝**対象にはなる**（コストも払わない） |
| 未指定（既定） | 実際に適用する1点 | ここで初めてコストを払って防ぐ |

実際のルールも「対象にはなる → そのあと受けない」なので、この順序が原作に合う。

> **`probing` の向きは意図的に「既定＝適用する」にしてある。**
> 立て忘れると *払いすぎる*＝テストで見える失敗になる。逆向き（既定が probing）だと、
> 立て忘れが「耐性が無言で効かない」になり、このプロジェクトで繰り返してきた検出できない失敗に戻る。
>
> コスト付きの判定は**盤面だけで決まる耐性を全部見たあと**に置く（先に払うと、装甲などで
> 元々防げていた対象化にまで手札を使う）。判定はサーバー側にしかない＝
> **クライアントの対象ハイライトにこの耐性が出ないのは正しい**（対象にはなるため）。

### コストを「コア以外」で支払う（2026-08-10 に2例目）

「コスト1につき◯◯することで支払える」は、**どこまでその方法で払うかを選ばせない**。
コアで足りない分だけを自動で回す簡略化にそろえる（選択UIを増やさないため。card-notes に明記する）。

| 器 | 対象 | 支払い方 | 枚数を決める関数 |
| :-- | :-- | :-- | :-- |
| `kind:"nexusCostMillPay"` | ネクサスの配置コスト | デッキを上から1枚破棄 | `RuleValidator.nexusMillPayAmount` |
| `kind:"summonCostHandDiscardPay"` | スピリットの召喚コスト | 手札1枚を破棄 | `RuleValidator.summonHandDiscardPayAmount` |

> どちらも**置くコア（維持コア）は払えない**。上限は「コスト」「コアの不足分」「支払い元の残量」の最小値。
> **検証（validate◯◯）と実行（do◯◯）が必ず同じ関数を通ること**。別々に計算すると
> 「サーバーが受け付けるのにクライアントが支払いモードへ入る」ズレが出る。
> クライアントの支払い可否判定も共有層の述語（`shared/cost.ts`）を通してそろえる。
>
> ビクティムは「スピリットカード**1枚**の召喚に」なので、`lendSelfThisTurn` で貸した仮想発生源を
> 実際に使った時点で取り除く（`consumeSummonHandDiscardPay`）。使わなければターン終了で自然に消える。

> `deckMillNegate` の限定軸は `by:"opponentSpiritEffect"` と `exceptFunsai`。
> **`cause.funsai` を立てるのは `resolveFunsai` だけ**（`action:"mill"` は効果文で
> 「デッキを破棄する」と書かれた通常の効果なので立てない）。

---

## 3. 効果・キーワードの追加方法（3層設計）

[data.md](./data.md) 5章の方針に沿い、以下の手順で追加する。既存処理に影響を与えない。

1. **型を足す**: 置き場は3つに分かれている（2026-09-12 に `type.ts` の肥大化対策で分割。
   利用側の import は従来どおり `type.ts` から。`type.ts` が re-export している）

   | 足すもの | ファイル |
   | :-- | :-- |
   | `EffectAction`（効果が実際に何をするか） | `server/src/types/effectAction.ts` |
   | `EffectDef` の `kind`（いつ・どんな条件で発揮するか） | `server/src/types/effectDef.ts` |
   | `Keyword` / `TriggerEvent` / `TargetFilter` など上記以外 | `server/src/type.ts` |

   **3つとも開かないこと。触る型が入っている1ファイルだけ読む**（各5万トークン級）
2. **ハンドラを足す**: `server/src/logic/EffectModules.ts` の `resolveAction`（アクション）または `KEYWORDS` レジストリ（キーワード）に処理を追加
3. **データに書く**: `data/cards.json` の対象カードの `effects` 配列に定義を追加

キーワードは名前参照（`hasKeyword`）で判定するため、「神速を持つスピリットを参照する効果」のような
カード間の参照も使い回せる。

#### 共有ルール層（`shared/`）— UIが発動可否を出す効果はここに判定を置く

クライアントが「発動できるか」を自前で組むと、サーバー検証との二重実装になり、
**型エラーにならず実対戦でしか露見しないズレ**を生む（`activatableAbility` が実際にサーバーより
厳しくズレていた）。UIにボタン・ハイライトを出す判定は共有層に置き、**サーバー側の
`RuleValidator` からも同じ関数を呼ぶ**こと。

| ファイル | 中身 |
| :-- | :-- |
| `shared/board.ts` | `Board` / `BoardPlayer`＝`GameState` と `GameView` の共通部分。**隠匿情報は入れない**（相手の手札は `hand: null` で表現） |
| `shared/rules.ts` | 盤面とカードマスタだけで決まる述語（BP・キーワード・レベル・装甲・対象条件） |
| `shared/cost.ts` | コスト計算（`rules.ts` に依存） |
| `shared/block.ts` | ブロック可否 |
| `shared/summon.ts` | 召喚可否のうち `rules.ts` と `cost.ts` の**両方**に依存するもの（入れ替え召喚）|

依存は一方向（`rules → cost → summon`）に保つ。両方を使う判定を `rules.ts` に書くと循環参照になる。
制約として、共有層は node 組み込みモジュール（`node:fs` 等）を import しない
（esbuild でクライアントへバンドルするため）。カードマスタは `shared/cardDb.ts` の注入経由で参照する。

### ⚠️ データを書くときの原則（違反すると無言で挙動が変わる）

`data/cards.json` は **tsc の型検査の対象外**なので、以下の取り違えは実行時まで発覚しない。
効果文からデータを起こすときは必ずこの表で照合すること。

| 効果文の表現 | 対象 | 書き方 |
| :-- | :-- | :-- |
| 「**相手の**スピリット」 | 相手のみ | 既定のまま（`anySide` を付けない） |
| 「**自分の**スピリット」 | 自分のみ | 自分側を対象にする軸を使う |
| **修飾なしの「スピリット」**／「**自分か相手の**スピリット」／「**お互いの**スピリット」 | **両陣営** | **`anySide: true`（アクションにより `side: "both"`）を明示する** |

| 「色と**シンボル**は◯としても扱う」 | シンボル数は増えない | **`colorAs` だけを書く**。`symbolFix` は使わない |

**「シンボルは◯としても扱う」に専用の器は要らない**（2026-09-06 ユーザー確認。BS12-009 ソードール）。
`countSymbols` / `ownFieldSymbolColors` は既に「`colorAs` / `tempColors` で得た色のシンボルとしても数える」
（2026-08-20 に決めた規則）ので、`colorAs` を1件書けば**紫のシンボル1つが白のシンボル1つとしても数え**、
シンボル数は1のまま＝ライフダメージも1になる。ここに `symbolFix` を足すと**元の色のシンボルを失う**（置換のため）。

**修飾なしの「スピリット」は自分と相手の両方を指す**のがバトルスピリッツのルール。ところが
`destroy` / `exhaust` / `destroyExhausted` / `returnToHand` / `returnToDeckTop` / `coreRemove` /
`coreSqueezeOne` などのアクションは**既定が「相手のみ」**なので、`anySide` を書き忘れると
**絞り込みが無言で片側に限定される**。2026-08-02 に実プレイで発覚し、BS01 だけで16枚が該当した
（効果文に「自分か相手の」と明記されているダークウィッチ等3枚も相手限定になっていた）。
**BS02〜BS05 は未点検**。

**逆向きに既定が「自分のみ」のアクションもある**。`bpBuff` がそれで、こちらは
`anySide` を書き忘れると**相手のスピリットを選べなくなる**（BS01ダークコフィンのフラッシュ
「スピリット1体をBP+4000」が該当。2026-08-23 に修正）。しかも `bpBuff` の**型に `anySide` が無く**、
同文のストロングドローは**データに書いてあったのに無視されていた**。型に無い軸はデータに書いても
効かないので、`anySide` を足すときは型・ハンドラ・データの3層がそろっているかを確認すること。

非対話時（smoke）の `anySide` の自動選択は**両陣営から実効BP最大の1体**（同値は相手側優先）。
自分自身が最大BPなら自分を対象に取る。実対戦は `interactiveTargets` が有効なのでプレイヤーが選ぶ。

**「〜することで」は「〜できる」と同じ任意発動**（2026-08-07 ユーザー指摘）。
『コア1個をボイドに置く**ことで**…する』『このスピリットを疲労させる**ことで**…』は、
コストを払うかどうかをプレイヤーが選べる効果であって、条件を満たしたら自動で払う効果ではない。

| 器 | 任意発動の書き方 |
| :-- | :-- |
| `triggered` / `step` / `fieldEvent` 等の action 持ち | **`"optional": true`** を書く（`requestActivationConfirm` が「発動しますか？」を出す） |
| `activated`（`cost` を持つ起動能力） | 器そのものがプレイヤー起動なので追加不要 |
| constraint 等の置換効果 | ハンドラ側で option choice を出す（`tenshoCoreSubstitute` が実例） |

`costReserveToVoid` のような「アクション側に埋めたコスト」を書いても、それだけでは**強制**になる。
カイザーアトラス皇帝（BS04-X15）はこれで自動発動になっていた（2026-08-07 に `optional: true` へ修正）。

---

## 4. 未対応（表示のみ）の効果

**実装状況の台帳は `data/card-notes.json`**（`npm run validate:notes` で検査）。
status は `unimplemented`（未実装）/ `partial`（一部未実装）/ `simplified`（簡略化）の3種で、
**デッキビルダー `/deck.html` がこれを読んでプレイヤーに警告を表示する**（`public/src/deck/`。Svelte。#703）。
この章は要約であり、**個別の状況は card-notes.json を正とする**。

### 現状（2026-08-24 時点。全1065枚）

| 状態 | 枚数 | 中身 |
| :-- | --: | :-- |
| `unimplemented`（効果が発揮されない） | **0** | 無し |
| `partial`（一部の節が未実装） | 1 | BS02-063 冥犬ケルル・ベロス。**禁止カードとして適用しているので実装しない方針**（2026-08-24 ユーザー判断） |
| `simplified`（挙動が原作と少し違う） | 2 | BS08-062 超時空重力炉（シンボル白3つを「白1＋白2追加」で代用。軽減量は同じ）／BS04-081 強者統べる大地（「ターンに1回ブロックされない」印を次の1回のアタックで使い切る） |

機械検査もすべてゼロを維持している（`npm run validate:gaps`）:
テキストブロック数不足0 / **キーワード実装漏れ0**（2026-08-24 に検査対象へ追加。それまでレポートにしか出ず、
定型の検証をすり抜けていた）/ 対象レベルの不一致0。

かつてここにあった「効果が丸ごと未実装の6枚」（2026-08-01 時点。ヘイズ・ルーン／ドヴェルグ／サンク／
栄光の表彰台／ニーベルングリング／スリーカード）は**すべて解消または方針決定済み**。

### 台帳に載っていない未実装（2026-08-01 発見 → 2026-08-02 から解消中）

**マジック48枚で「メイン：」側の効果が未実装なのに、card-notes.json に注意書きがない**問題。
「メイン：〈固有の効果〉／フラッシュ：〈BP+N〉」という構造のマジックで、**フラッシュ側の
単純な BP バフだけが構造化され、メイン側が丸ごと落ちていた**。
スキップ自体は §5 の方針（既存アクションで完全表現できる場合のみ構造化）どおりの意図的なものだったが、
**注意書きが無いためデッキビルダーで警告が出ず、プレイヤーには完全実装に見えていた**。

**注意書きを足すのではなく、実装して解消する方針に切り替えた**（2026-08-02）。進捗:

| バッチ | 内容 | 枚数 |
| :-- | :-- | --: |
| 1 | コア／ゾーン操作系（コールオブロスト・バスターファランクス・インフェルノアイズ等） | 16 ✅ |
| 2 | `lendSelfThisTurn` の継続効果（パーフェクトガード・ポテンシャルパワー・キラーテレスコープ等） | 8 ✅ |
| 3a | レベル読み替え（フォーカード・ジャッジメントライツ・スピリットイリュージョン・アタックシフト・ブリッツ） | 5 ✅ |
| 残り | プレイヤー選択／新概念を要するもの（下記19枚） | 19 |

残り19枚（`data/cards.json` を機械照合。2026-08-02 時点）:
BS01-123 リターンドロー／BS01-130 チェンジングコア／BS01-132 ストームドロー／BS02-088 クロスファイア／
BS02-090 マインドフレア／BS02-091 セブンスクリムゾン／BS02-094 ブラッディレイン／BS02-096 ディバインウィンド／
BS02-098 キャストオフ／BS03-134 パペットストリング／BS03-146 ネクサスレジスター／BS03-147 ゴーレムクラフト／
BS04-104 グラシアルブレス／BS04-108 ストレートフラッシュ／BS04-109 スイッチヒッター／BS04-114 タイダルタイド／
BS05-069 トランスマイグレーション／BS05-070 ソウルクラッシュ／BS05-081 ネクサスブロケイド

### スピリット／ネクサスの取りこぼし（2026-08-02 に機械照合で発見）

「効果文の見出し数 > 実装エントリ数」で照合したところ、**効果が丸ごと落ちているカードが13枚**見つかった
（実プレイで巨人王ランドルフ Lv3 が発動しないという報告が発端）。うち BS05-025 神樹ディオネアス・
BS03-036 神鳥ピーゴッドは対応済み。**残り11枚は未着手**:

| cardId | 名前 | 落ちている効果 |
| :-- | :-- | :-- |
| BS03-096 | 巨人王ランドルフ | Lv3『アタック時』【粉砕】で破棄する枚数ぶんコアを相手リザーブへ |
| BS04-063 | 二刀流のアムブローズ | Lv2-3『アタック時』【粉砕】で破棄したスピリット1枚につきBP+1000 |
| BS04-075 | 伝説巨人ジュード | Lv2-3『アタック時』【粉砕】で破棄した中にネクサスがあれば回復 |
| BS02-X07 | 巨神機トール | Lv1-3・Lv3『アタック時』の2件 |
| BS03-017 | 幽霊船長シルバーシャーク | Lv2『破壊時』コア2個のスピリット1体を破壊できる |
| BS03-059 | アルカナビースト・ペイラ | Lv3『自分のアタックステップ』「アルカナ」全体BP+2000 |
| BS03-070 | 天使長エクスシア | Lv2-3『アタック時』紫のネクサスがあれば1ドロー |
| BS03-X11 | 大天使ヴァリエル | Lv1-3『召喚時』緑/黄1色を指定しトラッシュのマジック回収 |
| BS04-057 | 天使長セラフィー | Lv1-3『召喚時』天霊を好きなだけ無償召喚 |
| BS04-X14 | 魔界七将パンデミウム | Lv2-3 の敗北時誘発／Lv3『破壊時』お互い手札5枚破棄 |
| BS01-025 | 要塞龍ギガ | Lv2『バトル時』勝ったとき自身のコアを他へ自由配置 |

**13枚のうち8枚がキーワード持ち**（【粉砕】【光芒】【呪撃】）という強い偏りがある。
`effects` に `{"kind":"keyword"}` を1件書いた時点で「実装済み」と見なされ、
**同じカードの2つ目の効果が落ちる**というパターンが繰り返されている。
なお【粉砕】で破棄した枚数・内容を参照する器（ランドルフ／アムブローズ／ジュード）はまだ無い。

この照合方法では**「見出し数が一致していて中身が違う」ケースは検出できない**（1つの見出しに動作が
2つ書かれていて片方だけ実装、など）。全609枚を「効果文の一節 ↔ 実装エントリ」で1対1照合する
パスを弾ごとに回すのが確実。

同様の台帳漏れがスピリット／ネクサスにもある（例: BS01-100 ルビーの太陽 Lv2 の
「白のスピリットはコア増減で疲労する」）。

検出方法（`data/cards.json` を python3 でパースする）:

- **マジック**: `effect` テキストが「メイン：」と「フラッシュ：」の両方を持ち、
  かつ**本文が異なる**のに、`effects` の `kind:"magic"` の `timing` が片方しか無いもの
  → 48件検出（全件 `timing:"flash"` のみ実装。うち注意書きありは0件）
- **スピリット／ネクサス**: 効果テキストの見出し行数（`Lv1･Lv2` / `『…』`）が
  `effects` 件数を上回るもの → 133件が候補に挙がるが**誤検出が多い**
  （1エントリの `levels` が複数レベルを兼ねるため）。個別確認が必要

**残作業**: (1) 未着手のバッチ3〜4（24枚）の実装、(2) 実装しないと判断したものへの `partial` 注記、
(3) `npm run validate:notes` への網羅性チェックの組み込み。
現状の `validate:notes` は注意書きと cards.json の整合は見るが、
**「注意書きが無いこと」自体は検出できない**（上記48件が長く見過ごされた原因）。

---

## 5. 既知の簡略化・今後の課題

### 未着手の課題

#### ソウルコア（未着手・計画済み）

計画は [SOULCORE.md](./docs/design/SOULCORE.md)（2026-10-06 改訂、決定事項は §2）。烈火伝の取り込みまで無効のまま入れる。

#### ~~範囲コア奪取が【装甲】等の耐性を素通りする~~ — **2026-08-10 解消**

「1体ずつ選んで取る」効果（`coreRemove` 等）は候補選び（`pickEnemy*`）が装甲・免疫を弾いていたが、
「範囲でまとめて奪う」効果は候補を自前で走査していたため、**【装甲】もバトル中のコア保護
（BS05茨の決戦地Lv1）もコア下限（BS08聖なる柱状彫刻）も素通り**していた。根本原因は、
それらのハンドラが共通ヘルパーを通さず `inst.cores -= n` を直接いじっていたこと。

対応: `removeCores` / `removeCoresToTrash` / `removeCoresToVoid` が**実際に取り除けた数を返す**ように
してから、範囲側のハンドラをそこへ寄せた。手前には共通の `canTakeCoresFrom`
（判定軸は `returnAllToHand` と同じ）を置いている。回帰テストは `scripts/smoke/part154.ts`。

**この穴は塞がった（2026-09-02 に確認して閉じた）**:

- コアを入れ替える系（`swapOpponentCores`）は 2026-08-24 に耐性（`isResisted`）と
  コア下限（`coreFloorFor`）の両方を通るようになっている
- **ネクサス上のコアに下限は効かない。** かつてここに「本来効くはず」と書いてあったが、
  BS08-059 聖なる柱状彫刻の効果文は「**スピリットすべての**上のコアの数は〜」で、
  ネクサスを含まない。`coreFloorFor` がスピリット以外に 0 を返すのは**正しい**
  （装甲・維持コアもスピリットの概念なので、ネクサスから直接引くのは仕様どおり）

### 残りの未対応カード（**枚数は `data/card-notes.json` が唯一の実態**。下表は 2026-08-10 時点）

**BS01〜BS03 に「表示のみ」のカードは1枚も残っていない**（かつてここにあった「BS02 の未対応20枚」の表は
すべて解消済みのため削除した）。現在の残りは `data/card-notes.json` の状態で数えるのが正確:

| 状態 | 枚数 | 内訳 |
| :-- | --: | :-- |
| `unimplemented`（効果が発揮されない） | 0 | **0枚**。全906枚が何らかの形で構造化済み（2026-08-10 達成） |
| `partial`（一部のレベル・節だけ未実装） | 1 | BS02-063 のみ。**禁止カードのため実装しない方針**なので、実質の残りは0枚（2026-08-10 達成） |
| `simplified`（原作と挙動が異なる簡略化） | 28 | 対戦は成立する。カード詳細に注記を表示している |

**`docs/design/EFFECT_GAPS_PLAYBOOK.md` が対象にしていた実装漏れは 2026-08-07 に解消済み**
（`npm run validate:gaps` のベースラインは 17 件 → 5 件。残り5件はすべて上表の見送り分で、
`data/card-notes.json` に理由を明記してある）。

### BS02 構造化で洗い出された未対応概念（履歴。対応済みは取り消し線）

黄で追加された主な未対応概念: 系統・カード名の付与（ポムLv2・オベロ・クルーク）、
手札カードへの軽減シンボル付与（ペンタン・バーチュ・トパーズの流星）、
コスト/レベル/色の置換（クラン・リップ・アンプルール・螺旋の塔・アディショナルカラー・X08 等）、
マジック限定の効果耐性（ポークン）、相手スピリットの一時強奪（ケルル・ベロス）、
トラッシュからのマジック回収（トリックスター）、破壊からの復活（チャガマル）。

緑・白のスキップ20枚（BS02-027/028/031/033/034/035/038/042/043/048/080/081/082/083/
097/099/100/101/102/X07）も大半が下記と同系統（選択依存・一時的キーワード付与・効果無効・
条件付きバトル効果・「疲労しない」等の新概念）。

後続の弾でも再出現しそうなものから優先度をつけて対応する:

- ~~一時的キーワード付与（スピリットリンク・ディラノスLv2-3・インビンシブルシールド）と
  aura の keywordFilter（ディラノスLv1）~~ — **キーワード付与バッチで対応済み（2026-07-17）**
- ~~ネクサス破壊への誘発トリガー（アーケオルニ）／相手のブロック宣言への攻撃側誘発（バット・バット・シーザー）／
  レベル指定の全体疲労（デストロードLv1）／色指定の全体破壊（ケンドラゴス。自動色指定で簡略化）~~
  — **バッチ2で対応済み（2026-07-17）**。デストロードLv2（破壊コア数連動）とプレシオス（条件付き・ネクサス版）は未対応のまま
- ~~**条件付きレベル変更**「スピリット2体以下の間Lv3として扱う」（ジャグリーン）~~ — **対応済み**（kind "levelAs" の condition maxOwnSpirits）
- ~~レベル基準のブロック制限（スプラー・デースペル）~~ / ~~回復状態への指定アタック（オルカリア）~~ /
  ~~色フィルタ回復・fieldEvent（エンジュ・大聖堂）~~ / ~~系統カウンタ（カーバルク）~~ /
  ~~コスト指定全回復（ローヤルポーション）~~ / ~~自陣営破壊＋コスト連動コア獲得（プリンシパール）~~
  — **エンジン小拡張バッチで対応済み（2026-07-17）**
- ~~プレシオス／スライミー／シーザー／コキュートス／夢魔の寝所／紫水晶の森／サクリファイス／
  プテラトマホーク~~ — **いずれも構造化済み**（2026-08-01 に実データで確認。紫水晶の森のみ Lv2 が partial）

- フラッシュの交互優先権パス・ブロック宣言後の追加フラッシュは実装済み（バトル中のみ）。
  メインステップのフラッシュ（バトル外）は優先権制の対象外
- コスト支払いはスピリット上・**ネクサス上**のコアとの併用に対応済み（2026-07-19 対戦体験改善②。
  ネクサスは維持コア割れでも消滅せずレベルが下がるだけ。クライアントの支払いモードもネクサスクリック対応）
- **ネクサスもメインステップの手動コア移動（`moveCore`）でレベルを上げ下げできる**（2026-08-01）。
  従来は `findSpirit` のみを見ていたため、配置時に指定したレベルから変えられなかった。
  ネクサスの Lv1 は全カード0コアなので、既存の維持コア判定のままコア0まで戻せる。
  `exhaustOnManualCoreAdd`（夢魔の寝所／魔影街）は効果文が「コアの数を増やした**スピリット**」のため
  ネクサスへの追加では発火させない
- **「置くコア」（指定Lvぶんのコア）もフィールドのコアで賄える**（2026-08-01 利用者確認）。
  `paySources` の上限は `cost + maintain`。フィールドから取ったコアは**先にコストへ充当し、
  余りを置くコアへ**回す（コスト充当分はトラッシュへ、置くコア分は召喚/配置したカードの上へ直接置かれる）。
  召喚レベル選択UIは、リザーブだけでは足りないレベルを「フィールドから取得」と表示して選べるようにしている。
  **【神速】召喚だけは基礎ルールでリザーブのみ**（`sokuPaySourceGrant` が緩和する。上のキーワード表を参照）
- ブロック後フラッシュ中に攻撃側／ブロック側が破壊された場合は、双方パス時の
  `resolveBattle` の不在ガードで安全終了する簡略実装（破壊時点での即時バトル終了は未対応）
- マジックの対象選択UIは実装済み。誘発効果の対象は **実対戦では選択式**（`GameState.interactiveTargets`。
  サーバー index.ts がゲーム開始時に true を設定し、destroy / coreRemove / exhaust / destroyExhausted /
  returnToHand / returnToDeckTop の6アクションで候補2体以上なら pendingChoice を発行。destroy の count≥2 は
  queue で連続選択）。テスト（interactiveTargets=false 既定）では従来の自動選択（破壊は相手のBP最大）を維持
- カード選択も choice 化済み（pendingChoice kind:"card"、cardZone hand/trash）: discardOpponent は
  **捨てられる側の相手**が選ぶ（原作準拠）、トラッシュ回収・無料召喚・無償ネクサス配置は使用者が選ぶ。
  手札はハイライトクリック、トラッシュはカード名ボタンで選択。ネイチャーフォースの
  「メインステップで使えない」制限も `mainForbidden` で忠実化
- メインステップのフラッシュ優先権は**実装しない**（原作にメインステップの相手応答フラッシュは存在せず、
  現行実装が原作準拠のため。2026-07-19 判断）
- マジックの構造化は「タイミングの文面が既存アクション（複合可）で完全表現できる場合のみ」。
  条件付き・色選択・未対応概念（効果無効・効果耐性・バトル終了系など）はスキップ
  （バウンス・コア操作系は `returnToHand` / `returnToDeckTop` / `coreCharge` / `placeCores` で対応済み）
- クライアントの `magicTargetSide` はタイミング内の**最初の**効果で対象側を判定する。
  複合効果で対象付きアクションが2番目以降に来ると対象選択UIが誤判定する可能性
  （現構造化データでは該当なし）
- `cantAttackThisTurn` は「アタック不可」バッジ（左上・グレー）＋アタックハイライト除外、
  `flashLockedPlayer` はバトル文言への「フラッシュ封印中」追記＋手札の使用可能ハイライト抑止で
  クライアント表示済み（クリック自体は可能で、サーバー拒否は既存のトースト表示）
- カードデータはWiki由来。効果文の細部は実カードとの突き合わせ確認まではしていない

---

## 5.5 デッキビルダー

`/deck.html` にデッキ構築ページを実装（`public/src/deck/`〔Svelte 5。#703 で作り直し〕→ `dist/deck.js`・`dist/deck.css`、土台の CSS は `css/deck-base.css`）。

- カードプール面: 全135枚のグリッド表示。色・タイプ・コスト帯・名前検索の複合フィルタ。
  禁止カードは追加不可。ホバー/クリックで効果テキスト全文の詳細パネル
- デッキ面: 種別リスト（±操作）、`枚数/40` 常時表示、コストカーブ・色/タイプ内訳の統計
- 制約検証: 合計40枚ちょうど・**同名**3枚まで（cardId でなく名前で合算）・禁止カード不可
- **禁止・制限の適用ポリシー**（`server/src/logic/deckPolicy.ts`。2026-08-18 ユーザー指示）:
  公式（Wiki）の禁止・制限リストは**基本的に適用しない**。実際に禁止として効かせるのは
  **BS02-063 冥犬ケルル・ベロスの1枚だけ**で、**制限カード（`limitCount`）は1枚も適用しない**
  （BS04-082 侵されざる聖域・BS06-084 侵食されゆく尖塔・BS08-066 海底に眠りし古代都市・
  BS08-X32 翼神機グラン・ウォーデンはいずれも同名3枚まで入る）。
  カードデータ側の `limited` / `limitCount` は Wiki 表記から取り込んだ**事実の記録**なので消さず、
  `ALL_CARDS` を組む時点で `applyDeckPolicy` を通して上書きする。
  これで `validateDeckCards` と `GET /api/cards`（＝UIの禁止マーク・追加可否）が同じ値を見る
- 保存: localStorage（キー `bsweb:decks`）に保存/読込/削除、JSONダウンロード、
  JSONインポート（不正データは内容表示して中止。合計≠40のみ警告付きで許容）、4色プリセット自動生成
- **対戦ロビー統合（実装済み）**: ロビーに「デッキ構築」リンク、deck-select に localStorage の
  カスタムデッキを列挙（40枚でないものは disabled）。join は `deckCards`（`Record<cardId, 枚数>`）を
  受け付け、サーバー側 `validateDeckCards`（GameState.ts。実在ID・合計40枚・同名3枚・禁止カード不可）で
  検証してエラー時は join 拒否。`DeckSpec = string | Record<string, number>` で色キーと共存
- 既知の簡略化: ロビーのカスタムデッキ一覧はページ表示時に読み込む（ビルダーで保存直後は
  ロビーのリロードで反映。storage イベントによるライブ更新は未実装）

---

## 5.6 対戦の入口（合言葉ルーム・ランダムマッチ・AI戦）

対戦の始め方が3つある。**どれもゲーム開始後は同じ**（`startGame` が `createGame` →
`interactiveTargets = true` → `runTurnStart` → 配信）で、違うのは席が埋まるまでの経路だけ。

| 入口 | socket イベント | 席の決まり方 |
| :-- | :-- | :-- |
| 合言葉ルーム | `join` | 同じ `roomId` に来た2人。空席へ p1 → p2 の順 |
| ランダムマッチ | `randomMatch` | 待機列の先頭2人。先に待っていた側が p1 |
| AI戦 | `startAi` | 人間が p1、AI が p2（相手を待たない） |

### ランダムマッチ（`MatchQueue`。server/src/roomManager.ts）

順番待ちだけを持つ。レーティング・条件指定は扱わない（2026-08-23 ユーザー判断。12-18 に対戦の条件で分けたが、相手が見つからず理由も見えなかったので 12-26 に戻した）。

- `randomMatch { name, deck | deckCards }` → `matchQueued { waiting }`。
  **2回目の送信は取り消し**（`join` のトグルと同じ思想）→ `matchCancelled`
- 明示の取り消しは `cancelRandomMatch` → `matchCancelled`
- 待機中の全員へ `matchWaiting { waiting }`（待ち人数の表示用）
- 2人揃うと自動生成の `match-xxxxxxxx` ルームで開始 → 両者へ `matchFound { roomId }` → `joined`
- 取り出した相手がすでに切断していたら、その人だけ捨てて生き残りを列の先頭へ戻す
- 切断時は列から外す（幽霊が先頭に残るとマッチが1回空振りするため）

### AI戦

- `startAi { name, deck | deckCards, aiName, aiDeck | aiDeckCards }` → `joined { playerId: "p1", roomId }`。
  **相手デッキも対戦者が選ぶ**（2026-08-23 ユーザー判断）
- AI の席（p2）は `RoomPlayer.isAi` を持ち、`socketId` は実在しないダミー。
  **`leave` の破棄判定は「人間が誰も残っていないか」で数える**（AIは常に connected のため）
- AI は `broadcastState` の末尾から駆動する。1手打つたびに配信して戻ってくるので、
  人間側の画面では AI の手が1手ずつ流れる
- 中身は `server/src/ai/`。設計・点数表・限界は **[docs/design/AI_OPPONENT.md](./docs/design/AI_OPPONENT.md)**

### UI

ロビーの導線（「ランダムマッチ」「AIと対戦」ボタン、待ち人数の表示、AI相手のデッキ選択）は
**UI担当の担当**。サーバー側は上記のイベントを受けるところまでで、`public/` は変更していない。

---

## 6. テスト

| コマンド | 内容 |
| :-- | :-- |
| `npm run typecheck` | `tsc --noEmit` による型チェック |
| `npm run smoke` | エンジン単体の動作確認（召喚時破壊・アタック時BP+・神速召喚など） |
| E2E | `PORT=3100 npx tsx server/src/index.ts` 起動後に `PORT=3100 npx tsx scripts/e2e.ts` |

| `npm run smoke:quiet` | 失敗と集計のみ表示（全 ✅ 行を出さない。委譲時はこちらを使わせる） |
| データ取り込みの検証 | `python3 scripts/fetch_wiki_cards.py --set BS04 --refer '第四弾：龍帝' --pages 3 --verify` |

| `npm run validate:cards` | cards.json の構造検査（型検査では止まらないデータ誤りの本体。costMod mode:"set" の setTo 必須、TargetFilter の旧フィールド残存・未知の軸など） |
| `npm run coverage:effects` | **実行時カバレッジ**。HEAD の使い捨て worktree に計測コードを差し込んで smoke を回し、どの効果エントリが実際に適用されたかを数える（`--all` で ★一覧を全件表示） |

smoke テストの本体は `scripts/smoke/part1〜135.ts` に分割（`scripts/smoke.ts` はランナー、
共通ヘルパー＝assert/act/テスト用 runTurnStart/summary は `scripts/smoke/helpers.ts`）。
テストを追加するときは新しい partN.ts を作って smoke.ts に import を1行足す。
現在の合格数は **5,296件**。

### 実行時カバレッジの読み方（2026-08-08 時点）

`coverage:effects` は3つの指標を出す。**★が最重要**で、「カードは場に出ているのに
その効果行だけ一度も適用されていない＝通っているつもりで通っていない」を指す。

| 指標 | 現在値 |
| :-- | :-- |
| ★ 場に出ているのに未適用 | 49件（triggered=25 / aura=6 / constraint=4 ほか） |
| (a) 一度も実行されていない action.type | 1種（`noop`＝BS06-107。意図どおり何もしない） |
| (b) 手で組んだ action でしか実行されていない（カードデータ経由が未検証） | 2種 |
| action を持つ効果の実行率 | 552/653（84.5%） |
| 継続効果（計測対応済み）の実行率 | 313/356（87.9%） |
| 継続効果（未計測の kind） | 30件（22種。nameAsGrant / magicTargetRedirect 等の後発 kind） |

**プール全体を回すハーネス**（2026-08-08 追加。カードIDを直書きせずデータから列挙するので、
新しい弾で同型のカードが増えても自動的に検証対象に入る）:

| パート | 対象 |
| :-- | :-- |
| part133 | マジックのフラッシュ側「このターンの間、スピリット1体をBP+N」82件 |
| part134 | 【神速】12枚／【覚醒】10枚／【激突】4枚 |
| part135 | 【装甲】16件／【転召】12枚／【粉砕】9枚／【呪撃】10枚／【光芒】9枚／【暴風】4枚 |

**⚠️ 計測が丸ごと no-op になる事故に注意**（2026-08-08）。GameState.ts へ差し込む記録コードが
`fs.writeFileSync` を使っていたが、カード読み込みが `data/loadCards.ts` へ移って同ファイルの
`fs` import が消えたため ReferenceError になり、それを `catch` が飲んで **act/inst の記録が
丸ごと0**になっていた（アクション実行率が実際の 74% に対し 2.3% と表示されていた）。
現在は `require("fs")` を使い、3つの記録ファイルが揃っていなければ落とす検査を入れてある。

**⚠️ 計測点の追随が要る**: 走査点を増やす／改名するとカバレッジが誤検出になる。実例——
`costMod` の `amount` → `setTo` 改名で計測スクリプトが起動時に落ちた（2026-07-30 修正）。
装甲の `keywordGrant` は `hasContinuousKeywordGrant` を通らず
`refreshLevelAsOverrides` が `armorColorsGranted` へ materialize する別経路のため、
実際に効いているのに「未適用」と出ていた（同日、materialize 地点にも計測点を追加）。
2026-08-08 には差し込みアンカー13箇所がエンジンの変更（`instIsVanilla` への一本化、
`hasActiveGlobalConstraint` への統合、`exhaustSpirit` の一元化、levelAs の分岐追加）とズレていた。
**【暴風】は挙動を対になる `triggered` エントリが持つ**ため、keyword エントリ自体を読むのは
颶風高原が指定数を引く1箇所だけ——そこが計測点になる。

---

## 7. 変更履歴

実装の変更ログは [CHANGELOG.md](./CHANGELOG.md) に分離（SPEC の肥大を防ぐため）。
