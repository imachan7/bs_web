# BSC34 残り5枚と BSC35-005 の部品と書き方（2026-12-30 設計確定）

処理順は [REST_GW_PLAN.md](./REST_GW_PLAN.md)（008・013・019・X06）と [BSC3435_PLAN_basic.md](./BSC3435_PLAN_basic.md)（X02・BSC35-005）の行。先の7枚は [BSC34_PARTS_gw.md](./BSC34_PARTS_gw.md)。

## 足す部品

| 番号 | カード | 形 | 既存で書けない理由 | 足す場所 |
|:-- |:-- |:-- |:-- |:-- |
| G34-5 | BSC34-X02-1 | `KourinOnto` に `"spiritOrUltimate"` | 手札の《煌臨》は1枚につき最初の1件だけを読むので、2件に分けて書けない | `shared/rules/kourin.ts` の `targetType !== effect.onto` の1か所を小さい関数にする。`onto` を読むほかの場所（画面・AI・`ignoreCondition` の許可）も `grep` で全部確かめる。条件を無視する効果でも、重ねられる種類は広がらない |
| G34-6 | BSC34-X02-2 | `removeCores` に `suppressVanishedOwnEffects?: true` | `destroy` の `suppressOwnEffects` に当たるものがコア除去に無い | 消滅側の判定は `removal.ts`・`revive.ts` が既に `context.suppressOwnEffects` を見ているので、`coreRemoval.ts` から `destroySpirit(…, "deplete", { suppressOwnEffects: true })` へ引数で渡すだけにする。`state` に印を置かない。待機（消滅待機）をまたぐときも引数か待機の記録に載せる |
| G34-7 | BSC35-005-3 | `IfCond.stackedOnto` に `team?: string`、`StackedOntoInfo` に `teams: string[]` | 重ねる前のチームを運ぶ欄が無い | `keywords/kourin.ts` の捕捉する所（付与されたチームも含める。既存のチーム判定の関数を使う）と `eventCards.ts` の `withStackedOnto` |
| G34-8 | BSC34-013-1 | `freeSummonFromHandOnDiscarded.by` に `{ ownSpiritNameContains: string }` | 発生源のスピリットの名前で絞る値が無い | `handFreeSummon.ts` の `matchesDiscardBy`。発生源は `state.currentEffectSource`（スピリットの効果で、持ち主が自分）。名前は付与・変更込みの既存の判定を使う |
| G34-9 | BSC34-013-3 | `timedEffect` の `unblockable` に `activeWhile?: { count: AuraCounter; atLeast: number }` | 途中で条件が外れたら止まる形が `whileOpponentSpiritsNone` しか無い | `shared/block.ts` の `unblockableReason`（ブロック宣言のたびに `checkAuraCondition` で見直す）。`whileOpponentSpiritsNone` はそのまま |
| G34-10 | BSC34-X06-3 | `fieldEvent` に `"ownSpiritUnblocked"` | 「ブロックされなかったとき」は `onUnblocked`（アタックしている本人）だけ | `battleResolve.ts` の `onUnblocked` と同じ地点。本人の誘発と場の誘発を**1つの列に集めて**解決し（`blockDeclared.ts` と同じ集め方）、順番はターンプレイヤーが選ぶ。中断からの再開（step -1）で二重に起こさない |
| G34-11 | BSC34-008-1 | `accelCostMod`（`mode:"replace"`）に `nameContains?`・`cardTypeFilter?`・`zones?: ("hand"\|"tegamoto")[]`・`lentOnly?`、`costMod`（`mode:"replace"`）に `nameContains?`・`lentOnly?` | 名前での絞り込みと、マジックのように「このターンの間」だけ貸した発生源から効かせる形が無い | `shared/cost.ts` の `accelCostReplace`（発生源の一覧を `effectSources` にそろえると貸した発生源も入る。表向きの手元も読む）と `costMod` の `replace` を読む所すべて |

## 部品が要らなくなったもの

| 表の番号 | 理由 |
|:-- |:-- |
| F-RG-8（019-1） | `fieldEvent` `opponentSpiritDestroyed` の `destroyedByOwn:true`（自分のスピリットとのバトルと、自分の効果による破壊の両方。Q20975・Q20976）＋合体先がアタックしている条件＋`oncePerTurn` → `atBattleEnd` → `lifeCrush` で書ける |

## 節ごとの書き方

| 節 | 書き方 |
|:-- |:-- |
| X02-1 | `kourin` `onto:"spiritOrUltimate"` `soul:"trash"` `filter:{cost:{min:5}}`、お互いのアタックステップのフラッシュ（手本 BSC34-X04-e1） |
| X02-2 | `triggered` onKourin・全Lv・強制 → `removeCores` `side:"opponent"` `from:["field"]` `filter:{kinds:["spirit","ultimate"]}` `targets:5` `count:3` `to:"reserve"` ＋G34-6 |
| X02-3 | `triggered` onAttack・Lv2・3 → `timedEffect` `duration:"battle"` `target:"self"` `content:[{type:"blockCost",cost:"destroyOwnSpirit",count:5,includeUltimates:true}]`。ブロックする個体は5体に含めない（Q12344） |
| BSC35-005-1 | `kourin`（手本 BS40-053-e1） |
| BSC35-005-3 | `onSummon`・`onKourin` の2件 → `simultaneous`［`return` `to:"deckBottom"` `count:2` `filter:{rested:true}`、`if` `cond:{anyOf:[{stackedOnto:{kind:"spirit",team:"アブソリューツ"}},{stackedOnto:{kind:"spirit",family:"星麗"}}]}` → `placeCores` ボイドから自分のスピリット1体へ3個］（書き方の手本 CB09-020-e2b） |
| BSC35-005-4 | `onAttack`・`onBlock` の2件・Lv2・3 → `refresh` self。ターンに1回はアタックとブロックで共通（手本 BS38-031-e2・e3） |
| 013-2 | `keyword` の `funsai`（手本 BS03-066-e1） |
| 013-3 | `triggered` onAttack・Lv2・3 → `sequence`［`symbolSet` 0（手本 BS49-066-e2）、`timedEffect` `duration:"battle"` `unblockable` `fromMaxCostSelf:true` `opponentOnly:true` `from:{kinds:["spirit"]}` ＋G34-9（`{ownBraves:{sagaOnly:true}}` が1以上）］。アタックした時に神話ブレイヴが無くても、ブロックまでに出れば効く |
| 019-1 | 上の表。`subjectFilter:{kinds:["spirit","ultimate"],maxBp:6000}`。BP は破壊される直前の値で見る |
| 019-2 | `activated` 【神技：4】（手本 BS48-078-e2）→ `destroy` `filter:{minBp:12000,kinds:["spirit","ultimate"]}` |
| X06-1 | `kourin` 青・コスト4以上・スピリット |
| X06-2 | `triggered` onKourin → `destroy` を `countCounter`（自分の青1色の創界神ネクサスの数）で。コスト8以下はブレイヴのコストを無視して見る（手本 BS46-067-e1） |
| X06-3 | `fieldEvent` G34-10・Lv2・3・自分のアタックステップ・`subjectFilter:{nameContains:["神海","海賊"]}`（配列＝どちらか。書けるかを確かめる）→ 相手のデッキの上から5枚を除外（手本 BS48-X06-e1） |
| 008-1 | `handActivated` フラッシュ・コスト3（緑2軽減）・メインステップでは使えない → `lendSelfThisTurn`、手元に置く（手本 BS43-RV001-e1）。貸した発生源の `costMod`・`accelCostMod`（G34-11）でコスト2（緑1）。スピリットカードだけ |
| 008-2 | `battleWon` `onBattleOpponentLeft:true` `role:"any"` `turn:"own"` `winnerFamilyFilter:"殻人"` ＋G34-2 → `lifeCrush` `dest:"trash"` 1 |

## 単位

| 単位 | カード | 部品 | part | 待つもの |
|:-- |:-- |:-- |:-- |:-- |
| rudra | BSC34-X02・BSC35-005 | G34-5・6・7 | part2302 | なし |
| unblock | BSC34-013・019・X06 | G34-8・9・10 | part2303 | なし |
| usubarou | BSC34-008 | G34-11 | part2304 | 単位 saga（G34-2） |
