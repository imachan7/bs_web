# SD28 実装メモ（調査役。2026-11-29）

表（`SD28_PLAN_green.md`。ult-plans ワークツリー。ユーザー確認済み）の「実装」欄を、部品が実在するかで確かめ直したもの。**effects の id は `<cardId>-eN`**（N は効果文の順。エントリを持たない節〔召喚条件・合体条件〕はカード直下の欄）。JSON は effects 配列の1要素。SD19〜SD27 の部品（`uTrigger`＋`xu`・`uTriggerCounter`・`targetKindsGrant`・アルティメットのコアでの支払い・アルティメットへの合体召喚）は入っている前提（このワークツリーで確認済み）。

## 確かめ方（どこまで動くか）
下の JSON を、カードデータを書き換えずに **`CARD_DB` へ上書きするだけのスクリプト**で part1128〜1132 に当てて確かめた（実装役は同じ JSON をそのまま `data/cards/SD28.json` へ書いてよい）。結果は「P を足す前」の数。

| part | ✅ | ❌ | ❌ の中身 |
| :-- | --: | --: | :-- |
| 1128（001〜004） | 227 | 10 | 002-1 revert（相談1）／004-2（P1） |
| 1129（005〜007） | 195 | 16 | 006-3（P2）／007-2・007-3（P3・P4）／007 の cond-ok（相談2） |
| 1130（008〜010） | 約240 | 約10 | 008 の cond-ok（相談2）／008-3 の x02（相談3）／010-1 の合体召喚（相談7） |
| 1131（011〜014） | 323 | 44 | 011-1・011-3 の合体場面（相談7）／011-4（相談3）／012-2（相談5）／013-2（相談4）／014-1・014-2（P5）／014-3（P6） |
| 1132（015・X01・X02） | 241 | 30 | 015-1・015-2（P7・P8）／X01-3（相談6）／X02-1（P9・相談7）／X02-3（P10）／X02-4（相談7） |

## 凡例
- 書ける：既存の部品だけで書ける（「データ」＝カード直下の欄）／足りない：新しい部品が要る（最後の一覧）／要確認：書き方は決まったが動かない場面が残る点
- 手本は `data/cards` を読んで確かめた実在の効果。**BS24 以降の手本（BS24-028-3・BS25-003・BS26-057・BS28-021 など）はデータに無い**ので、実在する SD19〜SD27・BS01〜BS23 の同形に置き換えた

## 共通の書き方・データの直し
- **召喚条件**（007・008・009・X01）と**合体条件**（010・011・X02）は、下の表の「データ」行のとおりカード直下へ。**今は未設定で `validate:cards` が落ちる**。合体条件の `kind` は SD26 の P4 で許可済み。
- **自分自身を指す効果（`target:"self"` の `placeCores` など）が、アルティメットでは `filter.kinds:["ultimate"]` が無いと不発**（`matchesTarget` の既定がスピリットだけ）。009-2 で実測。
- 「このアルティメットのバトル時」＝`onBattleStart`＋`eventTarget`（`ignore`＝対象を使わない／`use`）。ブレイヴの【合体時】は `whileCombined:true`。
- 依頼文の「SD28-006 の `braveCondition`（光導…）」は **SD27-006 の話**で、SD28-006 はスピリット（合体条件なし）。SD28 で `braveCondition` が要るのは 010・011・X02。

## 節ごとの表

| # | 判定 | effects の JSON（または足りない部品） | 手本・確かめ |
| :-- | :-- | :-- | :-- |
| 001-1 | 書ける | `{"id":"SD28-001-e1","kind":"keyword","keyword":"soku","levels":null}` | BS02-026-e1（キーワード神速）。Lv の見出しが無いので `levels:null`（SD22-008-e1 と同じ） |
| 002-1 | 書ける | `{"id":"SD28-002-e1","kind":"symbolWhenSummoning","levels":[1,2],"color":"green","count":1,"pick":{"cardType":"ultimate"}}` | SD25-001-e1（赤→緑） |
| 002-2 | 書ける | `{"id":"SD28-002-e2","kind":"triggered","trigger":"onDestroy","levels":[1,2],"optional":false,"action":{"type":"exhaust","count":1,"filter":{"kinds":["ultimate"],"combined":false}}}`。`exhaust` の `filter.kinds:["ultimate"]`＋`combined:false`（合体していないアルティメット）で part1128 通過 | BS14-013-e1（onDestroy＋exhaust） |
| 003-1 | 書ける | `{"id":"SD28-003-e1","kind":"triggered","trigger":"onSummon","levels":[1,2],"optional":false,"action":{"type":"placeCores","from":"void","to":"reserve","count":1}}` | BS01-061-e1 |
| 003-2 | 書ける | `{"id":"SD28-003-e2","kind":"effectGrant","levels":[2],"target":"ownAll","familyFilter":"殻人","filter":{"kinds":["ultimate"]},"granted":{"trigger":"onBattleStart","action":{"type":"timedEffect","content":[{"type":"battleLock","lock":"burst"}],"duration":"battle"}}}`。**ユーザー指定（2026-11-29）どおり、既存の「バトル時に相手はバーストを発動できない」型と同じ部品 `battleLock:"burst"`** を `effectGrant`（付与先は系統「殻人」のアルティメットだけ）で与える。ライフ減少後のバースト（part1128 の sd28-003-2-life-lock）も含め場面は全部通る。発生源のスピリットが Lv2 を外れれば付与も消える | BS19-033-e2・BS16-065-e2（`effectGrant`＋`onBattleStart`＋`battleLock burst`）、SD22-010-e2（battleLock）。BS24-028-3 はデータ未取込 |
| 004-1 | 書ける | `{"id":"SD28-004-e1","kind":"immunityGrant","levels":[1,2],"target":"self","against":"destroy"}` | SD25-002-e3（同文） |
| 004-2 | 足りない（P1） | `{"id":"SD28-004-e2","kind":"fieldEvent","event":"opponentUTriggerPlaced","levels":[2],"phase":"attack","turn":"both","placedPick":{"color":"green"},"optional":true,"action":{"type":"moveCards","from":"trash","dest":"hand","count":"all","onlyEventCard":true}}` | 手本なし（BS28-021-2 は未取込） |
| 005-1 | 書ける | `{"id":"SD28-005-e1","kind":"aura","levels":[1,2],"aura":{"type":"bp","target":"ownAll","filter":{"family":["殻人","刃虫"],"kinds":["spirit","ultimate"]},"amount":3000,"phaseTurn":{"phase":"attack","turn":"both"}}}` | BS18-065-e1（系統の OR）＋SD24-011-e2（kinds） |
| 006-1 | 書ける | `{"id":"SD28-006-e1","kind":"triggered","trigger":"onSummon","levels":[1,2,3],"optional":true,"action":{"type":"summon","declinable":true,"from":"hand","bravesOnly":true,"familyFilter":"剣刃","colorFilter":"green"}}` | BS07-045-e1（`summon from:hand declinable`）＋`bravesOnly`・`familyFilter`・`colorFilter` |
| 006-2 | 書ける | `{"id":"SD28-006-e2","kind":"triggered","trigger":"onAttack","levels":[2,3],"optional":false,"action":{"type":"exhaust","count":1}}` | BS19-033-e1 |
| 006-3 | 足りない（P2） | `{"id":"SD28-006-e3","kind":"exhaustKindSwitch","levels":[3],"whileCombined":true,"phaseTurn":{"phase":"attack","turn":"own"}}` | 手本なし |
| 007-1 | 書ける（データ） | カード直下 `"summonCondition":`{"count":{"ownSpirits":{"cost":{"min":1}}},"atLeast":1}` | SD26-007・SD27-005 |
| 007-2 | 足りない（P3） | `{"id":"SD28-007-e1","kind":"summonConditionIgnore","levels":[3,4],"colorFilter":"green"}` | 手本なし |
| 007-3 | 足りない（P4） | `{"id":"SD28-007-e2","kind":"ultimateSymbolAs","levels":[3,4],"familyFilter":"殻人","color":"green"}` | 手本なし |
| 007-4 | 書ける | `{"id":"SD28-007-e3","kind":"triggered","trigger":"onAttack","levels":[4],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"exhaust","count":2}]}}` | SD22-X01-e1（`uTrigger`。ヒット効果の `chooserIsTarget` を外す）。part1129 通過 |
| 008-1 | 書ける（データ） | カード直下 `"summonCondition":`{"count":{"ownSpirits":{"cost":{"min":1}}},"atLeast":1}` | 007-1 と同じ |
| 008-2 | 書ける | `{"id":"SD28-008-e1","kind":"triggered","trigger":"onBattleStart","levels":[3,4],"optional":false,"action":{"type":"exhaust","count":1,"filter":{"cost":{"max":5}}},"eventTarget":"ignore"}` | BS09-040-e1（コスト上限の絞り込み）＋SD22-010-e2（onBattleStart） |
| 008-3 | 書ける | `{"id":"SD28-008-e2","kind":"triggered","trigger":"onAttack","levels":[4],"whileCombined":true,"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"return","to":"deckTop","count":1,"filter":{"rested":true}}]}}`。`return to:deckTop` は既存（`filter.rested:true`）。part1130 の 008-3 は X02 の緑シンボルで相手ライフが2減る点だけ食い違い（相談3） | SD26-X01-e2（onAttack＋whileCombined＋uTrigger） |
| 009-1 | 書ける（データ） | カード直下 `"summonCondition":`{"count":{"ownSpirits":{"cost":{"min":3}}},"atLeast":1}` | 007-1 と同じ（下限3） |
| 009-2 | 書ける | `{"id":"SD28-009-e1","kind":"triggered","trigger":"onSummon","levels":[3,4,5],"optional":false,"action":{"type":"placeCores","from":"void","to":"spirit","target":"self","count":2,"filter":{"kinds":["ultimate"]}}}`。**自分自身を指す `placeCores target:"self"` は `filter.kinds` が既定でスピリットだけなので、アルティメットには `filter:{"kinds":["ultimate"]}` が要る**（無いと「対象がいなかった」で不発になる。実測） | PX15-e1 |
| 009-3・009-4・009-5 | 書ける | `{"id":"SD28-009-e2","kind":"triggered","trigger":"onAttack","levels":[4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"exhaust","count":2}],"xu":[{"type":"if","cond":{"count":"ownLife","atMost":3},"then":{"type":"uTrigger","count":1,"hit":[{"type":"removeCores","side":"opponent","from":["life"],"to":"trash","count":1}]}}]}}`。XU は `uTrigger.xu` の中の `if`（ライフ3以下）＋入れ子の `uTrigger`。part1130 の 009-3〜5 全通過 | SD25-X02-e1（uTrigger）、BS22-X05-e1（`removeCores … from:["life"] to:"trash"`）、part1078（xu） |
| 010-1 | 書ける | `{"id":"SD28-010-e1","kind":"keyword","keyword":"soku","levels":null}`。合体条件は **カード直下** `"braveCondition":`{"kind":"ultimate","minCost":3}` | LM13-02-e1・SD26-009 |
| 010-2 | 書ける（データ） | 010-1 の `braveCondition` | SD26-009 |
| 010-3 | 書ける | `{"id":"SD28-010-e2","kind":"triggered","trigger":"onBattleStart","eventTarget":"use","levels":null,"whileCombined":true,"optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":5000}],"duration":"battle","target":"self"}}` | PX12-e3（onBattleStart＋whileCombined＋bp battle） |
| 011-1 | 書ける | `{"id":"SD28-011-e1","kind":"triggered","trigger":"onSummon","levels":[1],"optional":false,"action":{"type":"placeCores","from":"void","to":"spirit","count":1,"filter":{"kinds":["ultimate"]}}}` | SD22-007-e2（placeCores to:spirit＋filter.kinds）。『このブレイヴの召喚時』は `levels:[1]`（合体中も発揮：BRAVE §12-8） |
| 011-2 | 書ける（データ） | カード直下 `"braveCondition":`{"kind":["spirit","ultimate"],"minCost":3}` | SD26-010 |
| 011-3 | 書ける | `{"id":"SD28-011-e2","kind":"triggered","trigger":"onAttack","levels":null,"whileCombined":true,"optional":false,"action":{"type":"if","cond":{"self":{"kinds":["spirit"]}},"then":{"type":"timedEffect","content":[{"type":"bp","amount":5000}],"duration":"battle","target":"self"}}}`。「合体先がスピリットのとき」を `if cond self.kinds` で表す | BS21-055-e2＋SD26-X01-e2（`if self`） |
| 011-4 | 書ける | `{"id":"SD28-011-e3","kind":"triggered","trigger":"onAttack","levels":null,"whileCombined":true,"optional":false,"action":{"type":"if","cond":{"self":{"kinds":["ultimate"]}},"then":{"type":"exhaust","count":1}}}` | BS10-068-e1＋同上 |
| 012-1 | 書ける | `{"id":"SD28-012-e1","kind":"fieldEvent","event":"ownLifeDamaged","levels":[1,2],"phase":"attack","turn":"opponent","optional":false,"action":{"type":"draw","count":1}}` | BS19-085-e2（ownLifeDamaged＋draw） |
| 012-2 | 書ける（要確認） | `{"id":"SD28-012-e2","kind":"activated","timing":"flash","levels":[2],"phaseTurn":{"phase":"attack","turn":"both"},"cost":{"exhaustSelf":true},"action":{"type":"sequence","keepScope":true,"actions":[{"type":"revealOpen","count":2},{"type":"moveCards","from":"revealed","count":1,"dest":"hand","pick":{"cardType":"brave","family":"剣刃","color":"green"}},{"type":"moveCards","from":"revealed","count":"all","dest":"deckBottom"}]}}`。`activated` の `cost.exhaustSelf` は既存。part1131 の 012-2 はデッキ枚数 40→39 の行がテスト側に無いだけ（相談5） | SD23-002-e1（revealOpen→moveCards 1枚→残り）。残りの行き先は `deckBottom` |
| 013-1 | 書ける | `{"id":"SD28-013-e1","kind":"magic","timing":"triggerCounter","guardIfHitCard":{"color":"green"},"action":{"type":"sequence","actions":[]}}`。効果は「ガード判定だけ」なので `action` は空の `sequence`（part1131 の 013-1 通過） | SD26-015-e1（`guardIfHitCard`） |
| 013-2 | 書ける | `{"id":"SD28-013-e2","kind":"magic","timing":"flash","action":{"type":"exhaust","count":1}}`。「全員疲労」「アルティメットしかいない」で使用を断る場面は通らない（相談4） | BS01-134-e1 |
| 014-1 | 足りない（P5） | `{"id":"SD28-014-e1","kind":"burst","event":"opponentHandAdded","byOpponentEffectOnly":true,"thenPay":"flash","action":{"type":"placeCores","from":"void","to":"reserve","count":1,"countCounter":"burstEventCount"}}` | 手本なし（BS20-030-e2 は fieldEvent 側） |
| 014-2 | 書ける | 014-1 の `thenPay:"flash"` | SD25-006-e1 |
| 014-3 | 足りない（P6） | `{"id":"SD28-014-e2","kind":"magic","timing":"flash","action":{"type":"exhaust","count":1,"countCounter":{"div":["opponentHand",2]}}}`。割り算は既存 `{div:[…,2]}`（足りないのは「使用できるか」の判定だけ） | 手本なし |
| 015-1 | 足りない（P7） | `{"id":"SD28-015-e1","kind":"magic","timing":"flash","action":{"type":"sequence","actions":[{"type":"refresh","all":true,"count":1,"filter":{"kinds":["ultimate"],"combined":true}},{"type":"timedEffect","content":[{"type":"uTriggerSuppressed"}],"duration":"turn","all":true,"side":"own","filter":{"lastTarget":true}}]}}`の前半（`refresh`） | SD22-014 系の「すべて」＋`recordTargets` |
| 015-2 | 足りない（P8） | 015-1 と同じ `sequence` の後半 `timedEffect` の `uTriggerSuppressed` | 手本なし |
| X01-1 | 書ける（データ） | カード直下 `"summonCondition":`{"count":{"ownSpirits":{"color":"green","kinds":["spirit","ultimate"]}},"atLeast":1}` | SD27-X02 |
| X01-2 | 書ける | `{"id":"SD28-X01-e1","kind":"burst","event":"ownSpiritDestroyed","subjectSide":"own","subjectKinds":["spirit","ultimate"],"byOpponentEffectOnly":true,"action":{"type":"sequence","actions":[{"type":"chooseActionMode","modes":[{"label":"相手のスピリット2体を疲労","actions":[{"type":"exhaust","count":2}]},{"label":"相手のアルティメット1体を疲労","actions":[{"type":"exhaust","count":1,"filter":{"kinds":["ultimate"]}}]}]},{"type":"settleDerived"},{"type":"summon","from":"burst"}]}}` | BS17-057-e1（burst＋settleDerived＋summon from:burst）＋SD22-013-e2（chooseActionMode） |
| X01-3 | 書ける（要確認） | `{"id":"SD28-X01-e2","kind":"triggered","trigger":"onBattleStart","levels":[4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"timedEffect","content":[{"type":"grantTrigger","trigger":"onBattleEnd","optional":true,"action":{"type":"pay","cost":{"type":"return","to":"hand","target":"self","count":1},"then":{"type":"refresh","count":1,"filter":{"kinds":["ultimate"]}}}}],"duration":"battle","target":"self"}]},"eventTarget":"ignore"}`。part1132 の ok／alone が落ちる（原因未特定。相談6） | SD22-008-e2（grantTrigger）、BS20-026-e2（grantTrigger onBattleEnd）、BS13-008-e2（pay の cost に return） |
| X02-1 | 足りない（P9） | `{"id":"SD28-X02-e1","kind":"freeSummonFromHandOnOwnUltimateSummoned","levels":null}` | BS14-060-e1（同型・出来事が別） |
| X02-2 | 書ける（データ） | カード直下 `"braveCondition":`{"kind":"ultimate","minCost":5}` | SD26-X02 |
| X02-3 | 足りない（P10） | `{"id":"SD28-X02-e2","kind":"globalConstraint","levels":null,"whileCombined":true,"constraint":{"type":"braveCostZero","selfOnly":true,"unlessHostHasXU":true}}` | SD26-X02-e1 |
| X02-4 | 書ける | `{"id":"SD28-X02-e3","kind":"triggered","trigger":"onBattleStart","eventTarget":"use","levels":null,"whileCombined":true,"optional":false,"action":{"type":"timedEffect","content":[{"type":"battleLock","lock":"burst"}],"duration":"battle"}}` | BS19-X07-e2 |

## 足りない部品の一覧

| Pn | 名前・種別 | 差し込み先 | 形 | 使う節 | 組み合わせで書けない理由 |
| :-- | :-- | :-- | :-- | :-- | :-- |
| P1 | 出来事 `opponentUTriggerPlaced`（相手のUトリガーで自分のデッキから札がトラッシュに置かれたあと。置かれた札の一覧を eventInfo で運ぶ） | ①`server/src/types/fieldEvent.ts` に出来事、`effectDefTrigger.ts` の fieldEvent に `placedPick?: CardPick`。②`server/src/logic/uTrigger.ts` の `uTriggerAfter` の最後（`ownUTriggered` の後。XU の入れ子でも同じ）で、**防御側**（`ctx.opp`）として `fireFieldEventTriggers(state, ctx.opp, "opponentUTriggerPlaced", undefined, …, { uTriggerPlacedCardIds: progress.placed.map(p=>p.cardId) })`。③`fieldEventTriggers.ts` の eventInfo に `uTriggerPlacedCardIds` を足し、`placedPick` に合う札があるときだけ発揮、action の `moveCards.onlyEventCard` を `onlyCardIds`（置かれた札）に書き換えて運ぶ（`keywords/burst.ts` の `withEventCards` と同じ。共通の置き場へ移す）。④`server/src/logic/actions/moveCards.ts:127` の `onlyCardIds` 判定を `millEventIndices(zone, onlyCardIds)`（:114 と同じ。新しい方から枚数ぶん）に替え、同名の札が前からトラッシュにあっても取り違えない | `{"id":"SD28-004-e2","kind":"fieldEvent","event":"opponentUTriggerPlaced","levels":[2],"phase":"attack","turn":"both","placedPick":{"color":"green"},"optional":true,"action":{"type":"moveCards","from":"trash","dest":"hand","count":"all","onlyEventCard":true}}` | 004-2 | 既存の「デッキから破棄されたとき」はデッキ破棄に紐づき、Uトリガーは破棄ではない（C2）。置いた札を action に入れて運ぶ点は `uTriggerHitCardIds`・`withEventCards` の既存の形 |
| P2 | 継続効果 `exhaustKindSwitch`（この合体スピリットの「相手への疲労効果」の対象の種類をスピリット→アルティメットに、効果ごとの確認つきで変える） | ①型：`effectDefContinuous.ts` に `{id,kind:"exhaustKindSwitch",levels,whileCombined?,phaseTurn?}`。②新ファイル `server/src/logic/exhaustKindSwitch.ts` の `grantedExhaustSwitch(state, ownerPid, self)`（`targetKindsGrant.ts` と同じ作り：`effectSources` から有効な entry を探し、発生源の合体スピリット自身（またはそのブレイヴの効果の `self`）のときだけ真）。③`server/src/logic/actions/exhaustRefresh.ts` の入口 `exhaustHandler`（`actions/exhaustRefresh.ts:60`）の先頭で、`side` が相手・`filter.kinds` が既定（スピリット）の疲労のとき、確認（`requestChoice`、選択肢「アルティメットに変更する」「変更しない」。持ち主が選ぶ）を出し、変更なら action を `{...action, filter:{...filter, kinds:["ultimate"]}, kindSwitched:true}` にして再入（`kindSwitched` で2度聞かない） | 006-3 の JSON（表） | `targetRedirect` は対象の指定を変える部品、`targetKindsGrant`（SD27）は候補に**足す**部品で、どちらも「スピリットを外してアルティメットに替える」「効果ごとに選ぶ」はできない |
| P3 | 継続効果 `summonConditionIgnore`（自分の緑のアルティメットカードの召喚条件を無視する） | ①`effectDefContinuous.ts` に `{id,kind:"summonConditionIgnore",levels,colorFilter?:Color}`。②`server/src/logic/summonGate.ts` の `summonConditionMet`：引数に召喚の経路（`SummonAttempt.from`）を足し、`from!=="burst"`（Q19740）で、`effectSources(state,pid)` に有効な entry があり `colorFilter` に合うなら真を返す（呼び出しは `summonDenial` の1か所）。③`noteCoverage` 1行 | 007-2 の JSON（表） | 召喚条件を「満たさなくてよい」に変える入口が `summonConditionMet` に無い |
| P4 | 継続効果 `ultimateSymbolAs`（系統を持つ自分のアルティメットの**究極シンボル**を緑のシンボルとしても扱う） | ①`effectDefContinuous.ts` に `{id,kind:"ultimateSymbolAs",levels,familyFilter,color}`、`cardInstance.ts` に `ultimateSymbolAsContinuous?: Color[]`。②`server/src/logic/state/continuous.ts`（`colorsAsContinuous` を組み直す所。:219・:568）で同様に毎回組み直す。③`shared/rules/symbols.ts`：`countSymbols` は極のシンボルを `ultimateSymbolAsContinuous` の色としても数え（1つのシンボルは1回だけ）、`flexibleSymbolUnits` の `unit(sym)` は極のとき `["ultimate", ...その色]`、`instanceSymbolUnits`（画面用）も同じ。**既存の「極は色を付与されても極のまま」（:140 のコメント）は `colorAs` 系の付与にだけ残す**。シンボルの数（`instanceSymbolCount`）は変えない（極を1つと数えるまま。2026-11-27 ユーザー指摘） | 007-3 の JSON（表） | `symbolAddGrant`・`colorAs` は極のシンボルを色として扱わない（B11）。この効果だけが極を色としても数える |
| P5 | バースト `event:"opponentHandAdded"` の対応と「増えた枚数」 | ①`fieldEventTriggers.ts` の `notifyHandGained`：`byOpponentEffect`（`state.currentEffectSource` があり発生源の持ち主が手札を得た側）と `count` を eventInfo に入れて発火。②`server/src/types/choice.ts` の `EventBurstCheck.info`・`DeclaredBurst` に `count?: number` を足し、`keywords/burst.ts` の発動条件（:387 付近）で `byOpponentEffectOnly` を `opponentHandAdded` にも使う。③**増えた枚数の運び方は action に書き換える**（`uTrigger` の `withUTriggerHits` と同じ形）：`placeCores.countCounter:"burstEventCount"` を、適用の直前に `count` へ置き換える関数（`burst.ts` の `withEventCards` の隣）。`burstEventCost` のような `GameState` の一時フィールドは増やさない（設計の原則3） | 014-1 の JSON（表） | バーストに掛かる出来事は4種だけで、手札加入の出来事・枚数を運ぶ引数が無い |
| P6 | マジックの「対象を取れるか」に数え方つき `exhaust` を含める | `server/src/logic/magic/targetRequirement.ts` の `anyStateMissing`：`exhaust` の `countCounter !== undefined` で `return null`（常に使用可）になっている。`countEffectCounter(state, pid, null, action.countCounter)` が0なら `true`（使用できない）を返し、1以上なら通常の候補判定へ | 014-3（表の `countCounter:{div:["opponentHand",2]}`） | 新しい欄は足さない。既存の判定の取りこぼし |
| P7 | `refresh`（回復）がアルティメットに届く | `server/src/logic/actions/exhaustRefresh.ts` の `refresh` の「すべて」の枝（:773 `field.spirits`）、`eventTargetOnly`（:750）、`refreshSpiritsOfFamily`（:974）、`refreshOneOwnCandidates`（:604・:620）を `battlers(player)`（スピリット＋アルティメット）に替える。`matchesTarget` の `kinds` が既定でスピリットだけなので、データの `filter.kinds:["ultimate"]` で足りる | 015-1 の JSON（表） | 新しい部品でなく既存の取りこぼし（`exhaust` はアルティメットに届く） |
| P8 | 期間つき `timedEffect` の中身 `uTriggerSuppressed`（このターンの間、この個体のUトリガーは発揮しない） | ①`server/src/types/timedContent.ts` に `{type:"uTriggerSuppressed"}`。②`server/src/logic/uTrigger.ts` の `resolveUTrigger` 先頭（`progress===undefined` のとき）：`timedContentsOn(state, self)` に `uTriggerSuppressed` があれば何もしない（置かない・窓も開かない）。XU の入れ子も同じ入口を通る。③`timedEffect.ts` に付与（`all:true`＋`filter.lastTarget`＝015-1 の `refresh` が `recordTargets` に残した「実際に回復した個体」） | 015-2 の JSON（表） | `triggerSuppression` は**相手**のスピリットのトリガー種別を止める継続効果で、個体指定・自分の個体・Uトリガーという種別が無い |
| P9 | 手札誘発の出来事「自分のアルティメットが召喚されたとき」 | `freeSummonFromHandOnOwnUltimateSummoned`（`effectDefTrigger.ts:166` の同型）。`fieldEventTriggers.ts:830` の `tryHandFreeSummonOnOwnNexusDeployed` と同じ作りの `tryHandFreeSummonOnOwnUltimateSummoned` を足し、アルティメットの召喚の出口（`ownSpiritSummoned` の発火の隣）から呼ぶ。召喚されたアルティメットの『召喚時』と同じ列に並ぶ（TIMING_CHART §0）。**ブレイヴの合体先選択・置くコア（Lv）の選択がこの経路（`handFreeSummon`）に通るかを part1132 の X02-1 で確かめる**（今は spirit 用の確認だけ） | X02-1 の JSON（表） | 手札からの誘発は出来事ごとに kind が分かれている現状に従う（統一は別の作業。相談8） |
| P10 | `braveCostZero` の条件 `unlessHostHasXU` | `server/src/types/globalConstraint.ts:38` に `unlessHostHasXU?: true`。`shared/rules/constraints.ts:447` `braveCostZeroFor`：合体先（`braveRefs` から辿る）の**今のLvで有効な効果**に `uTrigger.xu` を持つエントリがあるとき（`entryActive`）は 0 にしない。コストの再計算（`state/continuous.ts:197`）はLv変化のたびに走ることを part1132 の X02-3 で確かめる | X02-3 の JSON（表） | `braveCostZero` は無条件で、合体先の効果を見る軸が無い |
| P11 | データ検査 | `scripts/validate-cards.ts` の許可キーに新しい欄（`placedPick`・`unlessHostHasXU`・`exhaustKindSwitch` など）を足す。`npm run gaps:update`・`codemap`・`validate:size` | 全部 | 型へ足すまで `validate:cards` が「型宣言の無いキー」で落とす |

## 数え方
| 項目 | 数 |
| :-- | --: |
| 効果節の総数（表の行 44＝009-3〜5 を1行にまとめた。節では 46） | 46 |
| 既存の部品だけで書ける | 36（うちデータ直下の欄 7、要確認 2：012-2・X01-3） |
| 足りない部品が要る | 10 節（004-2＝P1、006-3＝P2、007-2＝P3、007-3＝P4、014-1＝P5、014-3＝P6、015-1＝P7、015-2＝P8、X02-1＝P9、X02-3＝P10） |
| 足りない部品の数 | 10（＋検査 P11）。うち P6・P7 は既存の取りこぼし直し、P1・P5 は既存の出来事への足し算 |

## 相談事項（表・確定規則・期待値テスト・既存の動きと食い違う／決めないと書けない）
1. **002-1 revert（part1128）**：1枚目の召喚のあと2枚目がリザーブ5個でも通る。`symbolWhenSummoning` は SD25-001 と同形で、効果は「召喚の間だけ」戻る（シンボル自体は戻っている）。2枚目は場のコアでも払える（コスト6−緑1＋置く1）ので通る疑い＝テストの前提（払えない）側。どちらか。
2. **007・008 の cond-ok（part1129・1130）**：支払いに使う「コスト1以上のスピリット」が赤の VAN で、007 の軽減（緑・極）に効かないため、リザーブ`cost−1`＋スピリット1コアでは足りない（実測：「コスト+置くコアで4個必要」）。テスト側の書き漏れの疑い（緑のスピリットなら軽減が効く）。
3. **008-3 x02（part1130）・X02-3 zero（part1132）・011-4 spirit-host（part1131）**：X02 は緑のシンボル1つ（カードデータ）を持つので、合体するとシンボルが2つになり相手のライフが2減る（期待は1減）。011-4 は spirit-host で 011-3（スピリットに合体なら BP+5000）が働く（期待に BP 行が無い）。いずれもテスト側の書き漏れの疑い。
4. **013-2・014-3 の「使用できない」場面**：「全員が疲労状態」は確定規則「疲労状態のスピリットも『疲労させる』の対象に選べる」（2026-10-22）と食い違うので、使用できるのが正しい（テストが誤り）。「アルティメットしかいない」で使用できてしまうのは未解明（P6 は 014-3 の数え方の分だけ）。
5. **012-2**：デッキ枚数 40→39（剣刃の緑のブレイヴを1枚手札へ）の行がテストに無い。
6. **X01-3（part1132）**：ok・alone の2場面で「戻して回復」が起きない（`grantTrigger onBattleEnd`＋`pay{cost: return self, then: refresh}`）。支払いの順（戻す→回復）だと戻したアルティメットは待機状態で、`then` の回復が空振りで「完全に解決できない」になる疑い（Q19745 は1体だけでも発揮できるとする）。**回復を先、戻すを後にする（`pay` を使わず `sequence`）のか、`then` の候補に戻す前の自分を含めるのか**を決めたい。
7. **合体召喚の場面（010-1・011-1・011-3・X02-1・X02-4）**：ホストがアルティメットのとき、手札のブレイヴが「合体した状態」を選べず、スピリット状態で出るか「スピリット状態で残しますか」の確認が出る。ブレイヴの `braveCondition` は入れてある（`matchesBraveCondition` は真）。SD26 は通っているので SD28 固有の差（テスト盤面か、置くコア）か。実装役が最初に原因を特定する。
8. **統一の候補**：手札からの誘発 kind（`freeSummonFromHandOn…` が出来事ごとに5本目になる）。出来事を引数に持つ1本の kind に寄せる案は別の作業。

## 実装役への注意
- 期待値テスト（part1128〜1132・`sd28green.ts`）は変更しない。相談1〜7は質問として報告する。
- 新しい欄・部品を足したら `npm run codemap`・`validate:size`・`validate:cards`・`validate:gaps`・`gaps:update` を回す。P1・P5・P7 は既存カードの挙動に触れる（PR に「変えた条件を読む場所」と「戻すと落ちるか」を書く）。
- 入口（ENTRY_POINTS.md）：召喚は `summonFreeFromHandIndex`、バーストは `fireBurstOnEvent`、コアは `placeCores`、破壊・戻すは既存の経路。入口の外から下位関数を直接呼ばない。
- コメントには、コードとカードデータから読めない情報（裁定・簡略化・形にした理由）だけを書く。

## 相談事項の結論（2026-11-29 メインループ・ユーザー。本文より優先）
1・2・3・5：期待値テストの書き漏れ。実装役は直さず落ちた場面を報告する（メインループが実装の後に直す）。召喚・使用のコストはフィールドのコアからも払える（確定規則 always）。
4：疲労状態のスピリットも「疲労させる」の対象に選べる（確定規則 2026-10-22）。013-2・014-3 は全員疲労でも使用できるのが正しい（テストはメインループが直す）。**アルティメットしかいないときに使用できてしまうのは実装側の誤りなので、使用できないように直す**（「スピリット」はアルティメットに当たらない。B1）。
6：X01-3 は (a)。「AすることでB」の可否は発揮する時点で見る。対象を決める時点では、このアルティメット自身も疲労状態のアルティメットとして数える。手札に戻したあとの回復は空振りでよい（Q19745・2026-11-29 ユーザー）。
7：実装役が最初に原因を特定する。直し方が既存の合体の手順を変えるなら、直す前に質問として報告する。
8：別の作業（SD 系列の後に相談）。今回は既存の形で5本目を足してよい。
003-2：既存の「バトル時に相手はバースト不可」型と同じ部品（本文どおり）。
