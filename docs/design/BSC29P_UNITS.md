# BSC29P 単位の表（段5：BSC29・LM16・PB16・SJ16・P16）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の全 **58 枚**（BSC29 29枚・LM16 14枚・PB16 5枚・SJ16 6枚・P16 4枚。既登録の `BSC29-014` 神皇の時計台・`PB16-DD01` 光魔神・`SJ16-11` 全魔神を除く）。

- 総枚数：58 枚（赤 14・紫 4・緑 9・白 2・黄 15・青 3・多色 11）
- 総節数：110 節（赤 30・紫 7・緑 19・白 3・黄 26・青 6・多色 19）
- 足りない部品：11 個（N 1・F 10）
- 単位数：6 単位（すべて依存なし・並列可）

### 読みの行

残り0件。LM16-D04 の召喚時効果は、「レイ・オーバ」がちょうど1体いて、ほかに誰もいないときだけ発揮する（2026-12-23 ユーザーの見立て。公式Q&Aに答えなし。出たら見直す）。

## 1. 部品の表

| 番号 | 区分 | 名前 | 使うカード |
| --- | --- | --- | --- |
| N1 | N | `trashReturnOnBattleWon`（トラッシュにあるこのマジックカード自身の効果：指定色の自分のスピリットがBPを比べ相手のスピリットだけを破壊したとき、手札に戻る。強制・複数枚すべて戻る Q26204・Q26206） | `BSC29-016-1`・`BSC29-023-1` |
| F1 | F | `battleWon.winnerName`（勝者スピリットのカード名完全一致） | `BSC29-005-2` |
| F3 | F | `costMod`（`mode:"set"`）の `keywordFilter` 配列化（`["soku","soulSoku","retsuSoku","sokuFuuin"]` 等・Q26205）＋`optional?: true`（「コストを4にできる」） | `BSC29-021-1` |
| F4 | F | `costMod`（`mode:"set"`）の `zones` に `"tegamoto"` を追加（手元のカードのコスト置換） | `BSC29-027-1` |
| F5 | F | `withLifeReducedCount`（`eventCards.ts`）の対象を `draw` 限定から `countCounter:"lifeReducedThisEvent"` を持つアクション全般（`placeCores` 等）へ拡張 | `LM16-05-2` |
| F6 | F | `placeCores` に `side?: "own" \| "opponent" \| "both"`（ボイドから相手リザーブ／両者リザーブへの配置）を追加 | `LM16-07-1` |
| F7 | F | `freeSummonFromHand` に `event:"ownSpiritSummoned"`（`subjectFilter`・`summonedBy` つき）を追加 | `LM16-D04-1`・`PB16-D03-1` |
| F8 | F | `symbolFix.condition` に「自分のフィールドにこのスピリットと指定名1体以外のスピリット/アルティメットがいない」条件を追加 | `PB16-D04-2` |
| F9 | F | `IfCond` に `{selfSummonedByOwnEffect: true}` を追加（`self.summonedByEffect?.actorPid === owner` を読む） | `PB16-D02-1` |
| F10 | F | `lifeDamageToVoid`（`constraintGrant`）をそのスピリットの効果による相手のライフ減少（`actions/life.ts`・`removeCores.ts`）にも適用する（Q17984・Q17985） | `P16-11-3` |

## 2. 単位の表

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
| --- | --- | --- | --- |
| u01 | `BSC29-001`・`BSC29-002`・`BSC29-003`・`LM16-01`・`LM16-02`・`LM16-03`・`BSC29-004`・`BSC29-006`・`BSC29-015`・`BSC29-017`（10枚） | なし（既存のみ） | なし |
| u02 | `BSC29-005`・`BSC29-018`・`LM16-04`・`SJ16-01`・`SJ16-07`・`SJ16-08`・`P16-04`・`P16-11`・`BSC29-008`・`BSC29-020`（10枚） | F1・F10 | なし |
| u03 | `BSC29-016`・`BSC29-021`・`BSC29-023`・`BSC29-010`・`BSC29-011`・`BSC29-022`・`SJ16-02`・`SJ16-09`・`SJ16-10`・`P16-21`（10枚） | N1・F3 | なし |
| u04 | `BSC29-007`・`BSC29-009`・`BSC29-013`・`BSC29-019`・`BSC29-025`・`BSC29-029`・`BSC29-030`・`LM16-05`・`LM16-06`・`LM16-09`（10枚） | F5 | なし |
| u05 | `BSC29-012`・`BSC29-026`・`BSC29-027`・`LM16-07`・`LM16-D01`・`LM16-D02`・`LM16-D03`・`LM16-D05`・`P16-27`（9枚） | F4・F6 | なし |
| u06 | `LM16-D04`・`PB16-D01`・`PB16-D02`・`PB16-D03`・`PB16-D04`・`PB16-D05`・`BSC29-024`・`BSC29-028`・`LM16-08`（9枚） | F7・F8・F9 | なし |


実装の注意（2026-12-23）：F3 の「コストを4にできる」は、既存の `optionalSummonCost`（使い方の一覧に「コスト◯で召喚」が並ぶ。BS36-007）をこのターンの間だけ与える形で書けないかを先に見る。4 は総コストで、そのあと軽減できる（確定規則142行）。
