# SD26 実装メモ（調査役。2026-11-29）

表（`SD26_PLAN_red.md`。ult-plans ワークツリー。ユーザー確認済み）の「実装」欄を、部品が実在するかで確かめ直したもの。**effects の id は `<cardId>-eN`**（N は効果文の順。エントリを持たない節〔召喚条件・合体条件〕は番号を使わない）。JSON は effects 配列の1要素。SD24 の P1〜P12・SD19〜SD25 の部品は入っている前提（このワークツリーで確認済み）。

## 確かめ方（どこまで動くか）
下の JSON は、カードデータを書き換えずに **`CARD_DB` へ上書きするだけのスクリプト**で part1120〜1124 に当てて確かめた（実装役は同じ JSON をそのまま `data/cards/SD26.json` へ書いてよい）。結果（✅/❌）は「P を足す前」の数。

| part | ✅ | ❌ | ❌ の中身 |
| :-- | --: | --: | :-- |
| 1120（001〜004） | 145 | 0 | なし |
| 1121（005・006） | 233 | 10 | 005-3 の「スピリットがいるとアルティメットでブロックできない」（相談1）／006-3（P2・P1） |
| 1122（007・008・X01） | 237 | 10 | 007-2 Lv4 の手札+1（相談2）／008-3・X01-3 の「006 が Lv4」（P2）／X01-2 の軽減（P3） |
| 1123（009・010・X02・011） | 233 | 30 | 合体条件の ok 3場面（P4）／009-3 の軽減（P3）／X02-2（P5）／X02-4 の「スピリットカードなら何も起きない」（P6）／011-1 の答え（相談3） |
| 1124（012〜015） | 249 | 36 | 013-2 装甲（P7）／014-1・014-2 の手順（相談4）／014-3 の手札+1（相談5）／015-1（P8） |

相談 1〜5 は**期待値テスト側の疑い**で、テストは変更禁止なので質問として下に挙げる（実装は表・既存の動きに合わせて書いた）。

## 凡例
- 書ける：既存の部品だけで書ける（「データ」＝カード直下の欄）
- 足りない：新しい部品が要る（最後の「足りない部品の一覧」）
- 手本は `data/cards` を読んで確かめた実在の効果（表の手本のうち BS24-052-2・BS24-085-2・BS24-079-3・BS24-009-1・BS25-052-2 はデータに無いので、下の手本に置き換えた）

## 共通の書き方
- **召喚条件**（006・007・008・X01、カード直下）：`summonCondition`（下の表の「データ」行）。**今は未設定で `validate:cards` が4枚落とす**。
- **合体条件**（009・010・X02、カード直下）：`braveCondition`。**`validate-cards.ts:631` の許可キーに `kind` が無いので、そのままでは「未知のキー: kind」で3枚落ちる**。許可キーに `"kind"` を足す（P4 の一部。`level.ts` の `braveTermKinds`／`matchesBraveCondition` は `kind` を読む）。
- **Uトリガー**：`{"type":"uTrigger","count":1,"hit":[...]}`。ヒット数は placed の hit 札数。
- **「このスピリット/アルティメットの合体アタック時」**：`trigger:"onAttack"`＋`whileCombined:true`（合体先がスピリットでもアルティメットでも同じ。公式の『合体アタック時』廃止には従わない。BRAVE.md §12.4）。
- **「できる」の無い強制効果**は `"optional":false`。`destroy` は既定で相手のスピリットだけ（アルティメットを含めるなら `filter.kinds:["spirit","ultimate"]`）。

## 節ごとの表

| # | 判定 | effects の JSON（または足りない部品） | 手本・確かめ |
| :-- | :-- | :-- | :-- |
| 001-1 | 書ける | `{"id":"SD26-001-e1","kind":"triggered","trigger":"onAttack","levels":[2],"optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":3000}],"duration":"battle","target":"self"}}` | BS02-005-e2（BP値だけ違う同形）。part1120 ✅ |
| 002-1 | 書ける | `{"id":"SD26-002-e1","kind":"triggered","trigger":"onAttack","levels":[1,2,3],"optional":false,"action":{"type":"draw","count":1}}` | BS01-034-e1（levels だけ違う） |
| 002-2 | 書ける | `{"id":"SD26-002-e2","kind":"aura","levels":[2,3],"aura":{"type":"bp","target":"ownAll","filter":{"nameContains":"リューマン","kinds":["spirit","ultimate"]},"amount":1000}}`。`ownAll` の絞り込みに `nameContains` と `kinds` を同時に書ける（自身・後から出た個体にも効く。part1120 ✅） | SJ12-07-e1（nameContains）＋ SD19-011-e1（filter.kinds） |
| 003-1 | 書ける | `{"id":"SD26-003-e1","kind":"triggered","trigger":"onSummon","levels":[1,2],"optional":false,"action":{"type":"sequence","keepScope":true,"actions":[{"type":"revealOpen","count":4},{"type":"moveCards","from":"revealed","count":1,"dest":"hand","pick":{"cardType":"brave","family":"剣刃"}},{"type":"moveCards","from":"revealed","count":"all","dest":"trash"}]}}`。「その中の剣刃のブレイヴ1枚」は `pick.cardType:"brave"` で剣刃のスピリットを除く。強制なので `optional` は付けない。残りは `dest:"trash"` | BS01-067-e1（強制・revealOpen→moveCards 1枚→残り全部。行き先だけ deckBottom→trash）、BS16-051-e1（残りを trash へ） |
| 003-2 | 書ける | `{"id":"SD26-003-e2","kind":"aura","levels":[2],"whileCombined":true,"aura":{"type":"bp","target":"self","amount":5000}}` | BS14-070-e2（`whileCombined` の `target:"self"` BP+。そちらは filter 付き） |
| 004-1 | 書ける | `{"id":"SD26-004-e1","kind":"triggered","trigger":"onAttack","levels":[1,2,3],"optional":false,"action":{"type":"destroy","count":1,"filter":{"maxBp":"selfBp"}}}`。`maxBp:"selfBp"` は【強化】の+1000が乗らない（destroy.ts の `typeof action.filter?.maxBp === "number"` のみ）。アルティメットは候補に出ない（kinds 既定） | SD17-009-e2・SD17-X01-e1（同形） |
| 005-1 | 書ける | `{"id":"SD26-005-e1","kind":"burst","event":"ownLifeDamaged","action":{"type":"summon","from":"burst"}}` | BS16-X01-e1（同形） |
| 005-2 | 書ける | `{"id":"SD26-005-e2","kind":"triggered","trigger":"onSummon","levels":[1,2,3],"optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":10000}],"duration":"turn","target":"self"}}` | BS14-025-e2（`all` 版）。001-1 の `duration` を `turn` にした形 |
| 005-3 | 書ける（要確認：相談1） | `{"id":"SD26-005-e3","kind":"triggered","trigger":"onAttack","levels":[2,3],"optional":false,"action":{"type":"timedEffect","content":[{"type":"opponentMustBlock","includeUltimate":true}],"duration":"battle","target":"self"}}`。`includeUltimate` はこのワークツリーに入っている（SD25 の P2）。【真・激突】のキーワード表示（ラベル）は付けない（参照する側が SD26 に無い。BS25-052-2 の付与のときに足す） | SD25-005-e2（`opponentMustBlock`＋`includeUltimate`。そちらは uTrigger の hit の中） |
| 006-1 | 書ける（データ） | カード直下 `"summonCondition":`{"count":{"ownSpirits":{"color":"red"}},"atLeast":1}` | SD19-008 |
| 006-2 | 書ける | `{"id":"SD26-006-e1","kind":"triggered","trigger":"onAttack","levels":[3,4],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"timedEffect","content":[{"type":"opponentMustBlock"},{"type":"grantTrigger","trigger":"onBlocked","targetFilter":{"kinds":["spirit"]},"action":{"type":"lifeCrush","count":1}}],"duration":"battle","target":"self"}]}}` | SD19-010-e2（levels だけ違う。同文） |
| 006-3 | 足りない（P2。場面「スピリットの【強化】では上がらない」は P1 も要る） | `{"id":"SD26-006-e2","kind":"destroyBpThresholdBonus","levels":[4],"amount":2000,"forUltimate":true}`（`forUltimate` は P2 で足す欄） | BS16-061-e1（`destroyBpThresholdBonus`） |
| 007-1 | 書ける（データ） | カード直下 `"summonCondition":`{"count":{"ownSpirits":{"cost":{"min":1}}},"atLeast":1}` | SD24-008（同形） |
| 007-2 | 書ける（場面の食い違い：相談2） | `{"id":"SD26-007-e1","kind":"triggered","trigger":"onBattleStart","eventTarget":"ignore","levels":[3,4],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"timedEffect","content":[{"type":"bp","amount":10000}],"duration":"battle","target":"self"}]}}` | SD25-X01-e2（`onBattleStart`＋`eventTarget:"ignore"`）＋ SD23-008-e1（uTrigger の hit に `timedEffect` BP+） |
| 007-3 | 書ける | `{"id":"SD26-007-e2","kind":"fieldEvent","event":"anySpiritAttacked","levels":[4],"phase":"attack","turn":"own","ownOnly":true,"subjectFilter":{"nameContains":"リューマン","kinds":["spirit","ultimate"]},"noStackByName":true,"action":{"type":"draw","count":1}}`。`noStackByName` で「重複しない」（2枚でも1アタック1枚）。自身のアタックでも引く（part1122 ✅） | BS18-061-e1（anySpiritAttacked＋ownOnly＋subjectFilter）＋ BS21-001-e1（noStackByName） |
| 008-1 | 書ける（データ） | 006-1 と同じ `summonCondition` | SD19-008 |
| 008-2 | 書ける | `{"id":"SD26-008-e1","kind":"triggered","trigger":"onSummon","levels":[3,4,5],"optional":false,"action":{"type":"moveCards","from":"trash","count":1,"dest":"hand","pick":{"cardType":"brave","family":"剣刃"}}}` | SD10-009-e1（from trash→hand・pick）・BS08-018-e2 |
| 008-3 | 書ける（「006 が Lv4」の場面は P2 待ち） | `{"id":"SD26-008-e2","kind":"triggered","trigger":"onAttack","levels":[4,5],"whileCombined":true,"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"destroy","count":1,"filter":{"maxBp":10000,"kinds":["spirit","ultimate"]}}]}}`。`kinds` を書かないと相手のアルティメットが候補に出ない | SD24-X01-e1（uTrigger の hit に destroy）＋ P044-e1（`whileCombined` の `onAttack`＝合体アタック時） |
| 009-1 | 書ける | `{"id":"SD26-009-e1","kind":"symbolAddGrant","levels":[1],"whileSpirit":true,"target":"self","color":"red","phaseTurn":{"phase":"main","turn":"own"}}` | BS22-010-e1（`phaseTurn` main own）＋ BS21-059-e1（`whileSpirit`） |
| 009-2 | 足りない（P4。データは書ける） | カード直下 `"braveCondition":`{"kind":"ultimate","minCost":3}` | —（`kind` は shared/rules/level.ts の `braveTermKinds` が読む。ULTIMATE.md §8） |
| 009-3 | 足りない（P3） | `{"id":"SD26-009-e2","kind":"symbolAddGrant","levels":null,"whileCombined":true,"target":"self","color":"red","phaseTurn":{"phase":"main","turn":"own"}}` | BS23-066-e2（`whileCombined`・`target:"self"` の symbolAddGrant） |
| 010-1 | 書ける | `{"id":"SD26-010-e1","kind":"triggered","trigger":"onSummon","levels":null,"optional":false,"action":{"type":"moveCards","from":"trash","count":1,"dest":"hand","pick":{"cardType":"ultimate","color":"red","cost":{"max":5}}}}` | BS18-055-e1（ブレイヴの `onSummon`・levels null）＋ BS14-005-e1（pick.cost） |
| 010-2 | 足りない（P4。データは書ける） | カード直下 `"braveCondition":`{"kind":["spirit","ultimate"],"minCost":3}` | — |
| 010-3 | 書ける | `{"id":"SD26-010-e2","kind":"triggered","trigger":"onAttack","levels":null,"whileCombined":true,"optional":false,"action":{"type":"destroy","nexus":"only","count":1}}`。スピリット・アルティメットのどちらの合体でも発揮（part1123 ✅） | SD03-011-e2（`sequence` で包む必要は無い） |
| 010-4 | 書ける | `{"id":"SD26-010-e3","kind":"fieldEvent","event":"ownUTriggerHit","levels":null,"whileCombined":true,"eventTargetIsSelf":true,"selfMode":"source","phase":"attack","turn":"own","optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":7000}],"duration":"battle","target":"self"}}`。`eventTargetIsSelf` で「合体先自身の U トリガー」だけ（ほかのアルティメットのヒットでは出ない）。`phase:"attack"`＋`turn:"own"` で「合体アタック時」に限る。ガードされたら `ownUTriggerHit` が出ない（part1123 ✅） | BS14-068（`eventTargetIsSelf`）。`ownUTriggerHit` は ULTIMATE_STAGE6.md §3 |
| 011-1 | 書ける（場面の食い違い：相談3） | `{"id":"SD26-011-e1","kind":"reviveOnDestroy","levels":[1,2],"scope":"ownAll","perDestroyed":true,"filter":{"nameContains":"リューマン","kinds":["spirit","ultimate"]},"when":{"byOpponentEffect":true},"phaseTurn":{"phase":"attack","turn":"both"},"revived":{"rested":true},"optional":true}`。アルティメットが破壊されても残れる（調査役が偽マジックで確認）。BP 比べの破壊は `byOpponentEffect` に含まれない | BS20-002-e1（同形。`filter` と `phaseTurn` だけ違う） |
| 011-2 | 書ける | `{"id":"SD26-011-e2","kind":"aura","levels":[2],"aura":{"type":"bp","target":"ownAll","amount":3000,"filter":{"color":"red","kinds":["spirit","ultimate"]},"phaseTurn":{"phase":"attack","turn":"own"}}}` | SD19-011-e1（BP値・levels だけ違う） |
| 012-1 | 書ける | `{"id":"SD26-012-e1","kind":"fieldEvent","event":"ownLifeDamaged","levels":[1,2],"ignoreEventTarget":true,"phase":"attack","turn":"opponent","optional":false,"action":{"type":"destroy","count":1,"filter":{"maxBp":5000}}}`。**`ignoreEventTarget:true` が要る**：無いと誘発の `targetInstanceId`（アタッカー）が破壊の対象に入り、BP5000 以下の別の個体が選ばれず不発（調査役が part1124 で確認）。SD19-011-e2 は `if` で包んでいて偶然動く | SD19-011-e2、SD10-013-e1 |
| 012-2 | 書ける | `{"id":"SD26-012-e2","kind":"drawStepBonus","levels":[2],"amount":1}`。2つなら +2（part1124 ✅）。先攻1ターン目は PhaseManager.ts:166 のとおり通常どおり引くが、Lv2 のネクサスは1ターン目のドローには間に合わないので影響しない | BS06-073-e1（`drawStepBonus`）。BS14-074-e2・BS01-099-e1 は同文を `step`＋`draw` で書いている（統一の候補：相談8） |
| 013-1 | 書ける | `{"id":"SD26-013-e1","kind":"magic","timing":"main","action":{"type":"sequence","actions":[{"type":"draw","count":2},{"type":"if","cond":{"count":"ownLife","atMost":2},"then":{"type":"draw","count":1}}]}}` | SD19-013-e1・BS17-X05-e1（`count:"ownLife"`） |
| 013-2 | 足りない（P7） | `{"id":"SD26-013-e2","kind":"magic","timing":"flash","action":{"type":"timedEffect","content":[{"type":"bp","amount":2000}],"duration":"turn","side":"both","count":1,"filter":{"kinds":["spirit","ultimate"]}}}`。JSON は SD20-013-e1 と同形で書ける。足りないのは「【装甲】しか相手がいなければ使用できない」 | SD20-013-e1・SD19-013-e2 |
| 014-1 | 書ける（場面の食い違い：相談4） | `{"id":"SD26-014-e1","kind":"burst","event":"anySpiritAttacked","subjectSide":"opponent","subjectKinds":["spirit","ultimate"],"action":{"type":"timedEffect","content":[{"type":"bp","amount":5000}],"duration":"turn","side":"own","count":1,"filter":{"kinds":["spirit","ultimate"]}},"thenPay":"flash"}` | SD24-016-e1（同じバースト）＋ X017-e2（`side:"own"`＋`count:1`＋filter） |
| 014-2 | 書ける | 014-1 の `thenPay:"flash"`（上の JSON に含む） | BS17-078-e1・BS15-076-e1 |
| 014-3 | 書ける（場面の食い違い：相談5） | `{"id":"SD26-014-e2","kind":"magic","timing":"flash","ownTurnForbidden":true,"mainForbidden":true,"action":{"type":"pay","cost":{"type":"destroy","side":"own","count":1,"filter":{"color":"red"}},"then":{"type":"endAttackStepAfterBattle"}}}` | SD10-015-e1（同形。part750 に場面） |
| 015-1 | 足りない（P8） | `{"id":"SD26-015-e1","kind":"magic","timing":"triggerCounter","guardIfHitCard":{"color":"red"},"action":{"type":"draw","count":2}}`（`timing:"triggerCounter"` と `guardIfHitCard` は P8 で足す欄。JSON はまだ動かない） | —（共通部品。ULTIMATE_PARTS.md 段6） |
| 015-2 | 書ける | `{"id":"SD26-015-e2","kind":"magic","timing":"flash","action":{"type":"lendSelfThisTurn"}}` ＋ `{"id":"SD26-015-e3","kind":"battleWon","role":"any","levels":null,"lentOnly":true,"winnerCombinedOnly":true,"action":{"type":"opponentLifeToReserve","count":1}}`。`winnerCombinedOnly` が「合体スピリット/合体アルティメット」。相打ちは勝者が無いので出ない。誘発は敗者の破壊待機の列に並ぶ（battleOutcomeTriggers.ts） | BS01-123-e1・e2（`lendSelfThisTurn`＋`lentOnly`）、SD10-013-e2（`battleWon` role any）、BS16-057-e2（`opponentLifeToReserve`） |
| X01-1 | 書ける（データ） | 006-1 と同じ `summonCondition` | SD19-008 |
| X01-2 | 足りない（P3） | `{"id":"SD26-X01-e1","kind":"symbolAddGrant","levels":[3,4,5],"whileCombined":true,"target":"self","color":"red"}` | BS23-066-e2 |
| X01-3 | 書ける（「006 が Lv4」の場面は P2 待ち） | `{"id":"SD26-X01-e2","kind":"triggered","trigger":"onAttack","levels":[4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"if","cond":{"self":{"combined":true,"kinds":["ultimate"]}},"then":{"type":"destroy","count":1,"filter":{"maxBp":15000,"kinds":["spirit","ultimate"]}},"else":{"type":"destroy","count":1,"filter":{"maxBp":7000}}}]}}`。`if` の `self` に `kinds:["ultimate"]` が要る（無いと既定のスピリットで自分が合致せず、合体時でも else が出る。調査役が確認） | SD19-011-e2（if/else の「かわりに」） |
| X02-1 | 足りない（P4。データは書ける） | カード直下 `"braveCondition":`{"kind":"ultimate","minCost":4}` | — |
| X02-2 | 足りない（P5） | `{"id":"SD26-X02-e1","kind":"globalConstraint","levels":null,"whileCombined":true,"constraint":{"type":"braveCostZero","selfOnly":true}}`（`selfOnly` は P5 で足す欄） | BS22-050-e1（両陣営版の `braveCostZero`） |
| X02-3 | 書ける | `{"id":"SD26-X02-e2","kind":"triggered","trigger":"onAttack","levels":null,"whileCombined":true,"optional":false,"action":{"type":"destroy","count":1,"filter":{"maxBp":4000}}}`。X02 の合体条件はアルティメットだけなので、合体先の種別を見る条件は要らない（スピリットが合体している場面は起きない）。006-3 の +2000 が乗るかは相談6 | P044-e1・SJ13-01-e1 |
| X02-4 | 足りない（P6） | `{"id":"SD26-X02-e3","kind":"fieldEvent","event":"ownUTriggerHit","levels":null,"whileCombined":true,"eventTargetIsSelf":true,"selfMode":"source","phase":"attack","turn":"own","hitCardPick":{"cardType":"ultimate"},"optional":false,"action":{"type":"destroy","count":1,"filter":{"kinds":["ultimate"],"combined":false}}}`（`hitCardPick` は P6 で足す欄）。「相手の合体していないアルティメット」は `filter:{"kinds":["ultimate"],"combined":false}`（既存の軸） | —（`ownUTriggerHit` は 010-4 と同じ） |

## 足りない部品の一覧

どれも「単純な効果の組み合わせでは表せない、足りない部品1つ」。1枚専用の type は作らない。

| # | 部品（種別） | 差し込み先 | 組み合わせで書けない理由 | 使う節 |
| :-- | :-- | :-- | :-- | :-- |
| P1 | 【強化】の「アルティメット以外」。種別：継続効果の欄（既存キーワードの絞り込み） | ①`server/src/types/effectDef.ts:32`（keyword エントリ）と `effectDefContinuous.ts:274`（keywordGrant）に `exceptUltimate?: true`。②`server/src/logic/keywords/kyoka.ts` `kyokaBonus(state, pid, kind, srcType?)`：`srcType==="ultimate"` のとき `exceptUltimate` のエントリを数えない（付与の数え `continuousKeywordGrantCount`〔shared/rules/keywordState.ts:209〕も同じ欄を見る）。③`srcType` が手元にある呼び出しへ渡す：`logic/actions/destroy.ts:102・237・424・883`（`budgetOf` は srcType 引数あり）、`exhaustRefresh.ts:264・669・743`、`pay.ts:229`、`removeCores.ts:58`、`timedEffect.ts:1099`、`mill.ts:22`、`buff.ts:58`。④**データ**：テキストに「アルティメット以外の自分の「…」」が書かれた17枚の【強化】エントリに `"exceptUltimate":true`（BS19-057・BS19-059・BS19-X08・BS20-X08・BS21-X04・BS21-X07・BS22-X03・BS22-X07・BS23-041・BS23-X01〔keywordGrant〕・BS23-X02・BS23-X08・SD10-001・SD10-009・SD10-X02・SD16-002・SD16-003。各カードの `kyoka` エントリすべて。ブレイヴは levels 付きと null の2本） | 今は【強化】が発生源の種別を見ず、アルティメットの効果にも効く（SD10-001 の「アルティメット以外」の効果文に反する。006-3 の場面「スピリットの【強化】だけではアルティメットの上限は上がらない」で露見）。【強化】の数え方そのものは変えず、除外の1欄だけ足す。**既存カードの挙動が変わる**（アルティメットが出す「BP破壊・疲労・コア除去…」に、該当17枚の【強化】が乗らなくなる。「アルティメット以外」と書かれていない【強化】は変わらない） | 006-3（場面）。ほか既存17枚 |
| P2 | アルティメットの「BP破壊効果」の上限加算。種別：継続効果の欄（既存 `destroyBpThresholdBonus` の絞り込み） | ①`effectDefContinuous.ts:431` に `forUltimate?: true`。②`server/src/logic/EffectModules.ts:507` `destroyBpThresholdBonusFor(state, ownerPid, srcType, numeric)`：`forUltimate` のエントリは `srcType==="ultimate"` かつ `numeric`（`typeof action.filter?.maxBp === "number"`）のときだけ数え、無いエントリは従来どおり `spirit|magic` のときだけ。③呼び出し `destroy.ts:100`（使用可否の判定）と `:231`（解決）の `srcType === "spirit" \|\| "magic"` の条件を外して引数で判定させ、`shared/rules/activation.ts:332`（`card(source.cardId).type === "spirit"` の判定）も同じ関数に寄せる | 既存の `destroyBpThresholdBonus` は発生源がスピリット/マジックだけで、数値以外の上限（`selfBp`）にも乗る。ult 版は「アルティメットの数値の上限だけ」（表 006-3）なので、発生源の種別と数値限定の2つが要る（欄は `forUltimate` 1つにまとめた） | 006-3（場面は 008-3・X01-3） |
| P3 | 軽減・色の参照のシンボル集計にアルティメットを含める。種別：集計の対象 | `shared/rules/symbols.ts:99` `countSymbols` の `all` と `:131` `flexibleSymbolUnits` の走査、`shared/cost.ts:489` `ownFieldSymbolColors` の `all` に `...player.field.ultimates` を足す（待機状態も数える既存の扱いのまま）。`symbolsOf` は `symbolsAddedContinuous` を読むので、`symbolAddGrant` が足した赤がそのまま軽減に使える。極シンボル自体は `onlyColors` で色として数えない（B11）。**副作用**：極の軽減枠（`reduction` に "ultimate"）を満たせるのはアルティメットの極シンボルだけで、今は集計に入らないため枠が満たせない状態（ULTIMATE.md §5「軽減（極）は数える」と食い違う）。この直しで SD26 の 003・004・005・010・X02 の「極」の軽減も効くようになる | 今 `countSymbols` は `field.spirits`＋`field.nexuses` だけ。アルティメットが持つシンボル（足された赤）が軽減に使えない（X01-2・009-3 の場面「合体中の赤シンボルで軽減」が「コアが足りません」で落ちる） | 009-3・X01-2 |
| P4 | メインステップの任意合体でアルティメットをホストにできる。種別：判定（バグ直し） | `server/src/logic/GameEngine.ts:1078` `doCombineBrave` の `findSpirit(player, hostInstanceId)` が `field.spirits` だけを見るので、候補（`braveCombineCandidates`＝アルティメットも列挙済み）に出たアルティメットで「対象のカードが見つかりません」になる。`battlers(player).find(...)` に変える。同じ型の `doExchangeBrave`（`:1108` の `to`）も確かめる。**データ**：`validate-cards.ts:631` の許可キーに `"kind"` を足す | 新しい部品ではなく既存の経路の直し。SD27・SD28 のアルティメット合体ブレイヴ（SD28-010 ほか）も同じ場面で落ちる | 009-2・010-2・X02-1（場面） |
| P5 | 「このブレイヴだけ」のコスト0扱い。種別：継続効果の軸（既存 `braveCostZero` の範囲指定） | `server/src/types/globalConstraint.ts:38` を `{ type: "braveCostZero"; selfOnly?: true }`。`shared/rules/constraints.ts:442` `braveCostZeroFor(board, hostPid, brave?)`：`selfOnly` のエントリは発生源の個体が `brave` と同じときだけ真（`selfOnly` なしは従来どおり全員）。`server/src/logic/state/continuous.ts:195` `braveCompositeOf` は `costZero` をブレイヴごとに引く（今は1回だけ）。ヒット判定の合体コストは `braveComposite.cost` を読むのでそのまま直る | 既存の `braveCostZero` は「両陣営の合体スピリットすべて」（BS22-050）か期間つきで、「このブレイヴだけ（X02 は合体先のコストを増やさない）」が書けない | X02-2 |
| P6 | Uトリガーでヒットした札の絞り込み。種別：条件の軸（fieldEvent） | `effectDefTrigger.ts` の fieldEvent に `hitCardPick?: CardPick`（`event:"ownUTriggerHit"` 限定：ヒットした札〔verdict が hit〕のうち1枚でも合えば）。`server/src/logic/uTrigger.ts` `uTriggerAfter` の `fire(event)` に `eventInfo`（`fireFieldEventTriggers` の8番目の引数）を渡せるようにして `{ uTriggerHitCardIds }` を入れる（出来事の引数で運ぶ。state には書かない）。`fieldEventTriggers.ts` の絞り込みの並び（`subjectDifferentNameFromSelf` の付近）に `hitCardPick` を足し、`matchesPick(cardId, pick)`（`actions/revealAction.ts`）で見る。`eventInfo` の型（fieldEventTriggers.ts:77〜）にも欄を足す | `ownUTriggerHit` は札の情報を持たず、「ヒットしたカードがアルティメットカードなら」を書く軸が無い（`uTriggerHitting` は盤面のヒット中の印だけ）。1つの `if` では「ヒットした札」を読めない | X02-4 |
| P7 | マジックの使用可否に相手の【装甲】を反映する。種別：判定 | `server/src/logic/actions/pay.ts:158〜165`（`timedEffect` の払える判定）の候補列挙で、`pid !== owner` の側を `pickEnemyCandidates(state, pid, Infinity, matches, srcColors, srcType, "other", filter)`（【装甲】・指定不可を除く。同ファイルに import 済み）で数える。自分側は今のまま | 今は `fieldCandidates`＋`matchesTarget` だけで【装甲】を見ないので、相手が【装甲：赤】のスピリットだけでも使用できてしまう（013-2 の場面）。`bpMinus` など他の型は `targetRequirement.ts` で `pickEnemyCandidates` を使っている | 013-2 |
| P8 | 【トリガーカウンター】を使うタイミング（ULTIMATE_PLAN C6〜C8、段3）。種別：タイミング（共通部品。BS26 以降の約20節） | 下の「P8 の設計」 | `uTriggerWindow`（uTrigger.ts:47）は空の関数のまま。防御側が手札から割り込んで払って使う手順は、既存の使用経路にも誘発にも無い | 015-1 |

### P8 の設計（メインループ確認用。相談7）
1. **型**：`effectDef.ts:41〜43` の magic エントリの `timing` に `"triggerCounter"` を足し、`guardIfHitCard?: CardPick`（そのUトリガーでヒットした札のうち1枚でも合えばガード。`{}` は無条件）を足す。`timing` が main/flash でないエントリは通常の使用の入口（`RuleValidator` の `e.timing === timing` 系）に出ないので、手元からは使えない（C6）。内部専用の action `{ type:"uTriggerGuard"; ultimateInstanceId: string }` を `effectAction.ts` に足す（カードデータには書かない。`uTrigger.progress` と同じ扱い）。`UTriggerProgress.stage` に `"window"` を足す。
2. **中断と再開**（`uTrigger.ts`。RESUME_STACK §3「積む順」）：`uTriggerStart` の段2のあと、`n>=1` で防御側（`ctx.opp`）の手札に使える counter があれば、段4 を組まずに `ctx.resolve({ ...action, progress: { stage:"window", ultimateInstanceId, placed, tried: [] } })` を返す。`resolveUTrigger` が stage `"window"` を `uTriggerWindow(ctx, action, progress)` へ渡す。
3. **uTriggerWindow**：候補＝防御側の手札のうち `triggerCounter` エントリを持ち、`canPayMagicCost`（`logic/magic/payThenResolve.ts`）で払えて、マジックの使用禁止（`cantUseMagicForPid`・バトル中の `battleLock:"magic"`）に当たらないもの、から `progress.tried` を除く。0枚なら**段4 へ**（現行の `uTriggerStart` の後半を関数に切り出して呼ぶ。ガード済み〔`progress.guardedAll`〕・アルティメットが場にいない場合は hit を積まない）。いれば `requestChoice(state, ctx.opp, prompt, [], true, {...action, progress}, self, "option", [カード名..., "使わない"], ctx.opp)`（`chooserPid` で選ぶのは防御側。解決は発生源の持ち主の効果のまま。`control.ts` の `chooseActionMode` が手本）。候補が2枚以上のときの**順番**はターンプレイヤーが決める（C6。`askOrder` の形）。
4. **再入**（`ctx.chosenOption` あり）：「使わない」→ 段4。カード名 → ①ヒット札が2枚以上なら使う側がヒット札から1枚選ぶ（C8。`cardIndex` の選択待ち。1枚なら聞かない）。②**先に**続き `{...action, progress: {...progress, tried:[...progress.tried, cardId]}}`（stage `"window"`）を `pushResumeFrames` で再開スタックへ積む。③手札から1枚を取り出し、`payMagicCostThenResolve(state, ctx.opp, cardId, cost, { type:"sequence", actions:[entry.action, { type:"uTriggerGuard", ultimateInstanceId }（`guardIfHitCard` に合うヒット札があるときだけ）] })`（支払いの確認「支払う」が出る。断る・払えなければ続きだけが走る＝次の候補へ。使用後はマジックの手順どおりトラッシュへ）。
5. **`uTriggerGuard` の解決**：`clearUTriggerHitter(state, ultimateInstanceId)`（バトル中の印を外す）＋再開スタックの先頭側にある「同じ `ultimateInstanceId` の `uTrigger` の続き」（②で積んだフレーム）の `progress.guardedAll` を `true` に書き換える。**運び方は action（フレームの action）の書き換えで、state の一時フィールドは増やさない**。続きの stage `"window"` は `guardedAll` なら次の候補を聞かずに `uTriggerAfter` へ（C7：ガード・アルティメットが場を離れたら残りは使えない）、そうでなければ次の候補を聞く。
6. **既存への影響**：`uTriggerAfter` は `guardedAll` を既に読む（`ownUTriggerGuarded`）。XU のヒット（C14）にもタイミングが出るよう、XU の uTrigger 解決も同じ入口を通す。テストの形は `drain(t, 4, yes, cardPick(0), PAY)` で、確認→（ヒット札の選択）→支払いの順で答える。コストを払えない（リザーブ0）場面は候補が0なので何も聞かない。

## データ側の直し（カード直下）
- SD26-006・SD26-008・SD26-X01：`"summonCondition":`{"count":{"ownSpirits":{"color":"red"}},"atLeast":1}``
- SD26-007：`"summonCondition":`{"count":{"ownSpirits":{"cost":{"min":1}}},"atLeast":1}``
- SD26-009：`"braveCondition":`{"kind":"ultimate","minCost":3}``／SD26-010：`"braveCondition":`{"kind":["spirit","ultimate"],"minCost":3}``／SD26-X02：`"braveCondition":`{"kind":"ultimate","minCost":4}``
- `scripts/validate-cards.ts:631` の許可キーに `"kind"`（P4）。新しい欄（`forUltimate`・`hitCardPick`・`guardIfHitCard`・`exceptUltimate`）は型へ足すまで `validate:cards` が「型宣言の無いキー」で落とす。
- 入れ終えたら `npm run gaps:update`（SD26 の17枚が `effect-gaps-baseline.json` に残っているので、消さないと `validate:gaps` が「ベースラインに残ったまま」で落ちる）。`validate:notes` は SD26 に関しては追加なし。

## 数え方
| 項目 | 数 |
| :-- | --: |
| 効果節の総数（表の行） | 43 |
| 既存の部品だけで書ける | 33（うち場面の食い違いがあるもの：005-3・007-2・011-1・014-1・014-2・014-3。「006 が Lv4」の場面が P2 待ち：008-3・X01-3） |
| 足りない部品が要る | 10 節（006-3＝P2〔場面は P1 も〕、009-2・010-2・X02-1＝P4、009-3・X01-2＝P3、013-2＝P7、X02-2＝P5、X02-4＝P6、015-1＝P8） |
| 足りない部品の数 | 8（P1〜P8。うち P4・P7 は既存の経路の直し、P1・P2・P3 は既存カードの挙動も変わる） |

## 相談事項（表・確定規則・期待値テスト・既存の動きと食い違う／決めないと書けない）
1. **005-3：どちらでブロックしてよいか。** 表 005-3 は「相手の回復状態のスピリット/アルティメットのうち1体が可能ならブロックする（どれかは相手が選ぶ）」、SD25 の part1118（`ult-chosen`：スピリットがいてもアルティメットでブロックすれば義務は果たされる）と同じ読み。一方 part1121 の「005-3 動く：ブロックできるスピリットがいる間は、アルティメットでブロックできない」は逆（`actRejected` でアルティメットのブロックを拒否）。JSON は SD25-005-e2 と同形（`includeUltimate`）なので、このテストだけ落ちる。どちらに合わせるか。
2. **007-2 の Lv4 の場面（part1122）。** 007-3「Lv4 で、このアルティメット自身のアタックでも1枚引く」が同じアタックで起きるので、Lv4（cores 3）の場面は「自分.デッキ枚数: 40 → 39／自分.手札: なし → ロクケラトプス」が増える。期待値にこの2行が無い（007-3 側の場面は引く期待）。テスト側の書き漏れの疑い。
3. **011-1 の答え。** テスト部品 `yes`（sd24blue.ts）は `{type:"resolveChoice", option:"発動する"}` だが、`reviveOnDestroy` の確認（revive.ts:110）の選択肢は「復活させる」。既存の part151・part180 も「復活させる」で答える。`yes` を「復活させる」に差し替えると 011-1 の4場面は通る（調査役が確認）。
4. **014-1・014-2 の手順。** part1124 の `flow14` は「attack → closeFlash → takeLife → バーストの確認（`tryAns(yes)`）」の順だが、既存（SD24-016 の part1085）は「アタック宣言の**直後**にバーストの確認が出る」（`attack → ans(yes) → … → closeFlash → takeLife`）。この順に直すと 014-1・014-2 の場面は通る（調査役が写しを直して確認）。
5. **014-3 の場面（part1124 `014-3-use`）。** 期待に「アタックステップ終了→相手のターン終了→自分のターンのドロー（手札+1・デッキ-1）」が無い。part750 の SD10-015 は「自分のターンのドロー・コア・リフレッシュまで進む」と書いている。同じ処理なのでドローが起きる。
6. **006-3 と X02-3。** X02-3 の破壊はブレイヴ（X02）が持つ効果で、発生源の種別はブレイヴ。既存の `destroyBpThresholdBonus` は「ブレイヴ自身・ネクサスの効果には効かない」（Q22378〜Q22382）ので、P2 のとおり `srcType==="ultimate"` だけに乗せると、X02-3 の BP4000 は 006-3 が Lv4 でも 6000 にならない（表は「読み」。テストは見ていない）。乗せる読みなら、合体中のブレイヴの効果の `srcType` をホストのアルティメットにする別の直しが要る。
7. **P8 の続きの運び方。** ガード結果を `uTriggerGuard` が「②で積んだ続きのフレーム」の `progress` を書き換えて運ぶ案で書いた（state の一時フィールドを増やさない）。フレームの書き換えを避けるなら、`battle.uTriggerHitters`（ヒット中の印）を「バトル外のUトリガー（召喚時など）にも使える `GameState` の印」に広げて読む案になるが、印の読み書きが2か所に分かれる。どちらにするか。
8. **統一の候補。** 「ドローの枚数を+1枚する」は SD26-012（`drawStepBonus`）・BS06-073 が `drawStepBonus`、BS14-074・BS01-099 が `step`＋`draw`（別の動き）で書かれている。012-2 は文面どおりの `drawStepBonus` で書いたが、同じ文面が2つの器にあるのは別 PR で寄せる候補。
9. **X02-4 のダブルヒット。** 表は「ダブルヒットなら札ごとに見る」。`ownUTriggerHit` は1回しか出ない（C12。2026-11-28）ので、「ヒット札のうち1枚でもアルティメットカードなら1回破壊」で書いた（札ごとに破壊するなら `eventCount` で繰り返す別の直し）。SD26 でダブルヒットできるのは WU を持つ SD25-X02 が相手のとき（同じアルティメットに X02 が合体する場面）に限る。

## 実装役への注意
- 期待値テスト（part1120〜1124・`sd26red.ts`）は変更しない。相談1〜5は質問として報告する（実装を寄せて黙らせない）。
- 調査役が確認した JSON（上の表）は part1120 で全通過、ほか4つは上の表の ❌ だけが残る。P1〜P8 を足したあとに同じ part を回し、相談1〜5以外が全て ✅ になることを確かめる。
- 新しい欄・部品を足したら `npm run codemap`・`validate:size`（型ファイルの大きさ）・`validate:cards`・`validate:gaps`・`gaps:update` を回す。
- P1・P2・P3 は既存カードの挙動が変わる（PR に「変えた条件を読む場所」と「戻すと落ちるか」を書く）。P3 は `coverage:check` と `audit:parity`（クライアントの軽減表示）も回す。
- コメントには、コードとカードデータから読めない情報（裁定・簡略化・形にした理由）だけを書く。

## 調査役の訂正（調査役が上限で反映できなかった分）
- P3 の `flexibleSymbolUnits` は `:129`。P6 の `fieldEventTriggers.ts` は `:80〜`。
- P4：「SD27・SD28 のアルティメット合体ブレイヴも同じ場面で落ちる」は、「SD28-010 など、アルティメットに合体するブレイヴの手札からの合体も同じ経路を通る」に読み替える。
- P7：ハンドラの引数に `srcColors`・`srcType` を足す。
- 012-1：`if` で包んだ形（SD19-011-e2）でも通ることを確認した（偶然ではない）。

## 相談事項の結論（メインループ。2026-11-29）
1. 005-3：表どおり、どれでブロックするかは相手が選ぶ（アルティメットでもよい。2026-11-28 確認ページで ok）。part1121 の spirit-first はメインループが直した。
2〜5. 007-2 の Lv4 の 007-3 のドロー・011-1 の選択肢の文言・014-1/014-2 のバーストの確認の時点（アタック宣言の直後。既存 part1085 と同じ）・014-3 のターン終了後のドロー：期待値テストの書き漏れ。**実装役はテストを直さず、落ちた場面を報告する**。メインループが実装の後に直す。
6. X02-3・006-3 の +2000：合体アルティメットの【合体時】の効果（ブレイヴ側に書かれた効果を含む）は、合体スピリットを1体として扱う（CONFIRMED_RULES §8）ので上がる。合体していないブレイヴ（スピリット状態）の効果は上がらない。
7. P8 の運び方：続きのフレーム（action）を書き換える案にする（設計の原則3。`battle.uTriggerHitters` を広げる案は state に書いて後で読む形なので採らない）。
8. 「ドローの枚数+1」の統一はこの PR ではしない（別の作業として残す）。
9. X02-4：「1枚でも合えば1回」でよい（「ヒットしたとき」の誘発は WU でも1回。CONFIRMED_RULES §9、2026-11-28 ユーザー回答）。
