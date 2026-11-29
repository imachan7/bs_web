# SD20 実装メモ（調査役。2026-11-29）

表（`SD20_PLAN_white.md` 29節）の「実装」欄を、部品が実在するかで確かめ直したもの。**effects の id は `<cardId>-eN`**（cardId は `SD20-003` の形）。JSON は effects 配列の1要素。`levels` は表の Lv。カード直下の欄は最後の「データ側」に書く。SD24（P1〜P12）と SD19（P1＝強制ブロックの義務はスピリットだけ、`lifeGuard` の `source.kinds`・`total`）は入れ終えているので、それらはすべて使える前提。

## 凡例
- 書ける：既存の部品だけで書ける
- 足りない：新しい部品が要る（最後の「足りない部品の一覧」）
- 「要確認」：書き方は決まったが、動き方を part で確かめる点（実装役が期待値の場面で確かめる）

## 表の「新しい部品の候補」2つの結論
| 表の候補 | 結論 |
| :-- | :-- |
| 期間つき効果の中身に「条件を満たす間だけ」を載せる枠（003-1） | **足りている（部品は要らない）**。後半は `aura`（target:"self"）に `filter:{"blocking":true}`（現在のバトルのブロッカーだけ）と `condition:{"ownLifeAtMost":3}` を載せて書く。ブロックしている間だけ、ライフが3以下の間だけ +3000 になる（Q16682 の「ブロック中に3以下になればその時点から」を満たす）。先例：P052-e1・BS06-083-e2（`filter.blocking`）、BS06-034-e2（`ownLifeAtMost`） |
| 効果の発生源の種類 `ultimate`（011-2） | **種類の欄は既にある**（`lifeGuard.effectSource.sourceTypes`＝`CardType[]`。`shared/rules/lifeGuard.ts:42` が読む）。足りないのは**数え方**：`per:"spirit"` は ① 発生源がアルティメットだと当たらない（`appliesTo` の `spirit` はスピリットだけ）、② `lifeDealtThisTurn` は**アタック・効果・コストの合算で、ターンの頭から**数える。表は「効果によるぶんだけ・ライフが3以下になってから」（Q24180）。→ 足りない部品 P1 |

## 節ごとの表

効果の JSON 中の **HIT_UNBLOCK**（008・009・010・X01 共通）＝`{"type":"timedEffect","content":[{"type":"unblockable","from":{"kinds":["spirit"]},"opponentOnly":true}],"duration":"battle","target":"self"}`。`from` が相手のスピリットだけに絞るので、相手のアルティメットはブロックできる（`shared/block.ts:174` が `matchesTarget` でブロッカーの種別を見る。`from` の kinds 既定がスピリットなので、`kinds` を書かなくても同じ）。ヒットの判定（相手のデッキの1枚目のコストがこのアルティメットより低い）は `uTrigger` が持つ。

| # | 判定 | effects の JSON（または足りない部品） | 手本 |
| :-- | :-- | :-- | :-- |
| 001 | — | 効果なし（effects は空のまま） | — |
| 002-1 | 書ける | `{"id":"SD20-002-e1","kind":"colorAs","levels":[1,2,3],"colors":["red"]}`。色とシンボルの両方に赤を足す（白は残る） | SD19-002-e1 |
| 003-1 | 書ける（2エントリ） | ①`{"id":"SD20-003-e1","kind":"triggered","trigger":"onBlock","eventTarget":"use","levels":[1,2],"optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":3000}],"duration":"battle","target":"self"}}` ②`{"id":"SD20-003-e2","kind":"aura","levels":[1,2],"aura":{"type":"bp","target":"self","amount":3000,"filter":{"blocking":true},"condition":{"ownLifeAtMost":3}}}`。②は「ブロックしている間、ライフが3以下の間」。ブロック宣言の時点で3以下なら合計+6000、ブロック中に3以下になればその時点から+3000、バトルが終われば②は消える（このスピリットがブロッカーでなくなる）。**要確認**：ブロックしていない（アタックしている・待機している）ときは②が効かないこと | BS01-081-e1（①）、P052-e1（②の blocking）、BS06-034-e2（②の ownLifeAtMost） |
| 004-1 | 書ける | `{"id":"SD20-004-e1","kind":"constraint","levels":[1,2,3],"phaseTurn":{"phase":"attack","turn":"opponent"},"constraint":{"type":"canBlockWhileRested"}}`。相手のアルティメットのアタックにも効く（B5） | BS21-030-e1 |
| 004-2 | 書ける | `{"id":"SD20-004-e2","kind":"keyword","keyword":"heavyArmor","levels":[2,3],"colors":["red"]}`。相手のアルティメットの効果は赤でも受ける（B10。SD24 で入れ済みの前提。**要確認**：赤のアルティメットの効果が通ること） | BS21-030-e2 |
| 005-1 | 書ける | 004-2 と同じ形で `"id":"SD20-005-e1","levels":[1,2,3]` | BS21-030-e2 |
| 005-2 | 書ける | `{"id":"SD20-005-e2","kind":"triggered","trigger":"onBlock","eventTarget":"use","levels":[2,3],"optional":false,"action":{"type":"placeCores","from":"void","to":"spirit","count":1,"filter":{"color":"white"}}}`。置く先は自分で選ぶ（このスピリット自身も可）。filter の kinds 既定がスピリットなので白のアルティメットには置けない | BS09-020-e1（placeCores）、BS01-081-e1（onBlock） |
| 006-1 | 書ける | `{"id":"SD20-006-e1","kind":"triggered","trigger":"onSummon","levels":[1,2],"optional":false,"action":{"type":"if","cond":{"count":"ownLife","atMost":3},"then":{"type":"return","to":"hand","count":2,"filter":{"maxBp":5000}},"else":{"type":"return","to":"hand","count":1,"filter":{"maxBp":5000}}}}`。「さらに」は同時なので、解決の開始時に1回だけライフを見て2体／1体を選ぶ。候補が足りなければいる分だけ。**要確認**：count:2 の return が2体を選んでから同時に戻すこと、候補が1体なら1体だけ戻ること | BS19-073-e1（maxBp の return）、BS17-X05-e1（`count:"ownLife"` の if） |
| 007-1 | 書ける | `{"id":"SD20-007-e1","kind":"aura","levels":[1,2],"aura":{"type":"bp","target":"self","amount":4000,"condition":{"ownLifeAtMost":3}}}` | BS06-034-e2 |
| 007-2 | 書ける | `{"id":"SD20-007-e2","kind":"triggered","trigger":"onAttack","levels":[2],"optional":false,"action":{"type":"discard","from":"burst","side":"opponent"}}`。バーストが無ければ不発 | SD24-009-e2（discard from:burst）、BS22-083-e1 |
| 008-1 | 書ける（データ） | カード直下 `"summonCondition":{"count":{"ownSpirits":{"color":"white"}},"atLeast":1}` | SD19-008（red の同形） |
| 008-2 | 書ける | `{"id":"SD20-008-e1","kind":"triggered","trigger":"onAttack","levels":[4],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[HIT_UNBLOCK]}}`。Lv3 には書かない | SD19-008-e1（uTrigger の hit に timedEffect）、SD24-008-e2 |
| 009-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| 009-2 | 書ける | 008-2 と同じ形で `"id":"SD20-009-e1","levels":[3,4,5]` | 同上 |
| 010-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| 010-2 | 書ける | 008-2 と同じ形で `"id":"SD20-010-e1","levels":[3,4]` | 同上 |
| 010-3 | 書ける | `{"id":"SD20-010-e2","kind":"step","step":"end","turn":"own","levels":[4],"action":{"type":"refresh","target":"self"}}`。`step` の走査は `battlers`（スピリット＋アルティメット）で場に出ているアルティメットに届く（`stepTriggers.ts:236`）。**要確認**：アタックして疲労したアルティメットが回復すること（`refresh` の self がアルティメットでも通ること） | BS20-060-e1（`whileCombined` は書かない） |
| 011-1 | 書ける | `{"id":"SD20-011-e1","kind":"aura","levels":[1,2],"aura":{"type":"bp","target":"ownAll","amount":2000,"filter":{"color":"white","kinds":["spirit","ultimate"]},"phaseTurn":{"phase":"attack","turn":"opponent"}}}` | SD19-011-e1（turn を opponent にしたもの） |
| 011-2 | 足りない（P1） | `{"id":"SD20-011-e2","kind":"globalConstraint","levels":[2],"phase":"attack","turn":"opponent","condition":{"ownLifeAtMost":3},"constraint":{"type":"lifeGuard","side":"own","from":"effect","byOpponentOnly":true,"effectSource":{"sourceTypes":["ultimate"]},"max":1,"per":"sourceWhileActive"}}`。`per:"sourceWhileActive"` が P1。`condition`（globalConstraint の継続条件）は `entryActive` が一か所で見る（`effectStop.ts:35`）ので、ライフが4以上の間はこの制限自体が働かない | BS22-031-e1（lifeGuard per:spirit）、SD19-014-e1 |
| 012-1 | 書ける | `{"id":"SD20-012-e1","kind":"fieldEvent","event":"ownSpiritDestroyed","levels":[1,2],"byOpponentOnly":true,"subjectFilter":{"kinds":["spirit","ultimate"]},"optional":false,"action":{"type":"return","to":"hand","nexus":"only","count":1}}`。`byOpponentOnly` は相手の効果による破壊と相手とのバトルでの破壊の両方（`fieldEventTriggers.ts:360`）。主体の既定はスピリットなので `subjectFilter.kinds` に ultimate を足す（P2 の先例）。同時に複数体が破壊されても1回。**要確認**：`return` の `nexus:"only"` が相手のネクサスを持ち主の手札へ戻すこと（`destroy` の同名欄が先例。`return` の型にも `nexus` がある）、アルティメットが破壊されたときに発火すること | BS13-066-e1、SD24-003-e1（subjectFilter の kinds） |
| 012-2 | 書ける | 012-1 と同じ形で `"id":"SD20-012-e2","levels":[2],"phase":"attack","turn":"opponent"`、action は `{"type":"return","to":"hand","count":1}`（filter の kinds 既定がスピリットなので相手のアルティメットは戻さない） | 同上 |
| 013-1 | 書ける | `{"id":"SD20-013-e1","kind":"magic","timing":"flash","action":{"type":"timedEffect","content":[{"type":"bp","amount":3000}],"duration":"turn","side":"both","count":1,"filter":{"kinds":["spirit","ultimate"]}}}` | SD19-013-e2（BP+1000 の同形） |
| 014-1 | 書ける | `{"id":"SD20-014-e1","kind":"burst","event":"ownLifeDamaged","action":{"type":"placeCores","from":"void","to":"spirit","count":1,"filter":{"color":"white"}},"thenPay":"flash"}`。白のスピリットがいなければコア置きは不発で、その後（`thenPay`）には進む | SD06-016-e1（thenPay）、BS09-020-e1 |
| 014-2 | 書ける | `{"id":"SD20-014-e2","kind":"magic","timing":"flash","action":{"type":"timedEffect","content":[{"type":"playerRule","rule":{"type":"lifeGuard","from":"attack","source":{"kinds":["spirit"],"cost":{"min":4}},"max":0}}],"duration":"turn","side":"own"}}`。合体スピリットのコストはブレイヴ込みの合計（`instCostDelta` が `braveComposite.cost` を足す）。アルティメットのアタックには当たらない。**要確認**：合体スピリット（ホスト2＋ブレイヴ2＝4）で止まること | SD19-014-e2、BS12-043-e1（max:0）、BS12.json の `"cost":{"in":[…]}` の source |
| 015-1 | 書ける | `{"id":"SD20-015-e1","kind":"magic","timing":"flash","action":{"type":"chooseActionMode","modes":[{"label":"コスト3以下の相手のスピリットすべてを手札に戻す","actions":[{"type":"return","to":"hand","all":true,"filter":{"cost":{"max":3}}}]},{"label":"相手の合体していないスピリット1体を手札に戻す","actions":[{"type":"return","to":"hand","count":1,"filter":{"combined":false}}]}]}}`。前者は対象を取らないので、コスト3以下がいなくても使用できる。**要確認**：`return` の `all:true` が相手側だけを範囲にすること（自分のスピリットを戻さない） | BS10-062-e1（chooseActionMode）、SD19-016-e1（all のモード） |
| 016-1 | 書ける | `{"id":"SD20-016-e1","kind":"magic","timing":"flash","action":{"type":"sequence","actions":[{"type":"return","to":"hand","count":1},{"type":"refresh"}]}}`。`sequence` は前が不発でも後ろを解決する（SD19-007-e1 と同じ）。`refresh` は target を書かない形（自分の疲労スピリットから自分が選ぶ。`interactiveTargets`）。**要確認**：候補が2体以上いるとき自動でBP最大を選ばず自分が選ぶこと（`count` は書かない。書くと実効BP最大から自動で選ぶ） | BS19-073-e1（return）、SD19-007-e1（sequence） |
| X01-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| X01-2 | 書ける | `{"id":"SD20-X01-e1","kind":"triggered","trigger":"onSummon","levels":[3,4,5],"optional":false,"action":{"type":"return","to":"hand","count":1}}` | BS19-073-e1（召喚時版） |
| X01-3 | 書ける | 008-2 と同じ形で `"id":"SD20-X01-e2","levels":[3,4,5]` | 同上 |
| X01-4 | 書ける | 010-3 と同じ形で `"id":"SD20-X01-e3","levels":[4,5]` | 同上 |

数え方：29節のうち **書ける 28（うちデータのみ4＝008-1・009-1・010-1・X01-1）・足りない 1（011-2。部品 P1）**。001 は効果なし（29節に含めない）。

## 足りない部品の一覧

| # | 部品（種別） | 型の欄・直す場所 | 組み合わせで書けない理由 | 使う節 |
| :-- | :-- | :-- | :-- | :-- |
| P1 | `lifeGuard` の数え方 `per:"sourceWhileActive"`（アクションではなく継続効果の数え方の軸。ターンごと・減らす発生源ごと・**この制限が効いている間の効果によるぶんだけ**の累計） | (a) `types/lifeGuard.ts`：`per` に `"sourceWhileActive"` を足す。(b) `shared/rules/lifeGuard.ts` `appliesTo`：`per:"spirit"` の `!spirit` 判定のほかに、`sourceWhileActive` は発生源がスピリットまたはアルティメット（`q.sourceInstance` がある）のとき当たる。(c) 数える先は `CardInstance` に新しい欄 `lifeDealtGuardedThisTurn?: Record<string, Partial<Record<PlayerId, number>>>`（キー＝その lifeGuard を持つ効果の id、値＝減らされた側ごとの量）。`lifeGuardBounds` が `dealt` をここから読み、`PhaseManager.ts:506`（`lifeDealtThisTurn` を消す所）で一緒に消す。(d) 書き込み：`lifeGate.ts` の `recordLifeLoss` に**原因（`cause`）と問い合わせ**を渡して、`sourceWhileActive` の guard が**今効いていて（`guardsProtecting` を通り）当たる**ときだけキー付きで足す（`noteLifeGuardTotal` と同じ形。呼び出しは `life.ts:19`・`battleFlow.ts:353`・`revive.ts:1102/1112/1137`・`mill.ts:392`・`voidGainedCores.ts:24`・`placeCoresGather.ts:75`）。**何を数えるかは `appliesTo` に任せる**ので、アタックでの減少（`from:"effect"` に当たらない）・ライフ4以上の間（`entryActive` が通らない）は数えられない | 既存の `per:"spirit"` は ① アルティメットに当たらない（`shared/rules/lifeGuard.ts:43` の `spirit` はスピリット限定）、② `lifeDealtThisTurn`（アタック・効果・コストの合算で、ターンの頭から）を読む。表（Q24180・CONFIRMED_RULES §6）は「相手のアルティメットの効果で、ライフが3以下になってから、そのアルティメットごとに1まで」。`total`/`used` は期間つきの記録（`playerRule`）にしか書けず、場のカードの `lifeGuard` はカードデータなので書き換えられない（`noteLifeGuardTotal` のコメント）。「効いている間だけ」は別の軸で、`per` の既存値を流用すると意味が変わる | 011-2 |

## データ側の直し（カード直下）
- SD20-008・009・010・X01：`"summonCondition":{"count":{"ownSpirits":{"color":"white"}},"atLeast":1}`（`summonConditionText` は既にある）
- 他の欄の直しは不要（レベル欄・色・シンボル・系統は入っている）

## 検査側の直し（`npm run validate:cards` を今の SD20.json で回した結果）
| 指摘 | 原因 | 直し |
| :-- | :-- | :-- |
| `[SD20-008/009/010/X01] アルティメットに summonCondition が無い` | データの未記入 | 上の「データ側の直し」 |
| `[SD20-014] 効果文の「ことで」1か所に対し、確認関門を通る器が0つ` | effects が空 | 実装すれば消える。014-1 の `thenPay:"flash"` 1つで足りる（「ことで」は1か所。SD19-014 のように `pay` は要らない）。**検査側の直しは不要** |
| `validate:gaps`（参考） | effects 0件のため16枚が出る | 実装すれば消える。アルティメット4枚のブロック数をテキスト側がどう数えるかは SD24・SD19 と同じ（実装後に不足を見逃さないか1回見る） |
| 全カードの火入れ part197・`coverage:check` | アルティメットは part197 で場に置けない | アルティメット前提の節（008・009・010・X01 の全節・011-1 のアルティメット側・011-2・012 のアルティメット側・013-1 のアルティメット側）は基準入りになる見込み。SD24・SD19 と同じ扱いで基準を更新 |

## 相談事項（仕様と既存の部品の動きが食い違う／判断が要る）
1. **011-2 を P1 で書く案と、既存の `per:"spirit"` を広げるだけの簡略案**。表は「効果によるぶんだけ・ライフが3以下になってから」。簡略案（`per:"spirit"` をアルティメットにも当たるように広げるだけ）は部品が小さいが、(a) そのアルティメットが同じターンにアタックでライフを減らした分も「累計」に入る、(b) ライフが4以上のときの効果の減少も入る、の2点が表（Q24180）と違い、**ライフを減らす手順の読みが変わる**。表のとおり P1 で書く案を先に出す（呼び出し側が9か所で重いが、読みが正しくなる）。どちらにするか。
2. **003-1 後半を aura で書く差**：表は「ブロック時の解決で+3000を足す（ブロックしている間、ライフを見続ける）」。aura 案は、ブロッカーになった瞬間（誘発の解決前）から +3000 が見えるが、結果は同じ。SD19-005・SD24-007-5 の相談と同じ種類の差で、同じ答えで揃えたい。
3. **012-1 の「消滅」**：`fieldEventTriggers.ts:25` のコメントは `ownSpiritDestroyed` を「破壊（または消滅）」と書いている。表は「破壊されたとき」で消滅は含まない。消滅で発火してしまうなら（`removal.ts:518` の呼び出し元）、012-1・012-2 は BS13-066 と同じ直しが要る。実装役が part で確かめる（消滅では出ない盤面を1つ足す）。
4. **014-2 の「コスト4以上」の盤面**：合体スピリットはブレイヴとの合計（CONFIRMED_RULES §8）。`source.cost.min` は `instMatchesCostFilter`＝`instBaseCost` を見るので合算になる。ただし**アタック中のスピリットが合体を解かれた**場合（バトル中に合体が外れる）は、アタック宣言時の値で見るか今の値で見るかが別。期間つきの `lifeGuard` は減少の時点で `source` を見るので「今の値」になる。表は触れていない。

## 相談事項の結論（メインループ。2026-11-29）
1. P1 で書く（表と Q24180 のとおり。簡略案は読みが変わるので採らない）。
2. aura で書く。SD20-003 は Lv1・Lv2 しか無いので、レベルが変わって aura だけ外れる差も起きない。
3. 消滅は破壊ではないので誘発しない。期待値役に「消滅では出ない」場面を足させた。発火してしまったら直す。
4. 今の値（ライフが減る時点）で見る。SD20 の確認で「ライフを減らす時点で見る」と答えをもらっている。期待値役に合体が外れる場面を足させた。
