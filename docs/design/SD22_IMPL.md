# SD22 実装メモ（調査役。2026-11-29）

表（`SD22_PLAN_green.md`。ユーザー確認済み）の「実装」欄を、部品が実在するかで確かめ直したもの。**effects の id は `<cardId>-eN`**。JSON は effects 配列の1要素。SD24 の P1〜P12・SD19 の強制ブロックの直しは入っている前提。SD20 の部品は前提にしない。

## 凡例
- 書ける：既存の部品だけで書ける
- 足りない：新しい部品が要る（最後の「足りない部品の一覧」）
- 「要確認」：書き方は決まったが、動き方を part で確かめる点

## 共通の書き方
- **【神速】**＝`{"id":"SD22-0NN-eK","kind":"keyword","keyword":"soku","levels":null}`（BS10-026-e1 と同形。BS10 は levels [1,2]）。場にいる間も「持つ」に数える（`instHasStaticKeyword` は levels 内なら場でも真。表の読みと一致）。手札の判定は `hasKeyword(cardId,"soku")`（CardPick.keyword）。アルティメット（008）も同じ。手札からの召喚は `RuleValidator.ts:216〜232` の `ownHandKeyword(...,"soku")` の経路で、召喚条件は `summonDenial` が見る。**要確認**：アルティメットの手札からのフラッシュ召喚が通ること（SD22-008 のテストで確かめる）。
- **召喚条件**（008・009・010・X01、カード直下）：`"summonCondition":{"count":{"ownSpirits":{"color":"green"}},"atLeast":1}`（SD24-X01 の blue と同形）。
- **Uトリガー**：`{"type":"uTrigger","count":1,"hit":[...],"hitBonus":[...]}`（SD24 の手本どおり。Lv3 から行うのは levels で書き分ける）。

## 節ごとの表

| # | 判定 | effects の JSON（または足りない部品） | 手本 |
| :-- | :-- | :-- | :-- |
| 001 | — | 効果なし（effects は空のまま） | — |
| 002-1 | 書ける | `{"id":"SD22-002-e1","kind":"keyword","keyword":"soku","levels":null}`。リザーブだけで払う・手札以外には効かないはエンジン側の【神速】の規則のまま | BS10-026-e1 |
| 003-1 | 足りない（P1） | `{"id":"SD22-003-e1","kind":"triggered","trigger":"onSummon","levels":[1,2],"optional":false,"action":{"type":"placeCores","from":"void","to":"spirit","count":1,"filter":{"family":["新生","刃虫"],"kinds":["spirit","ultimate"]}}}`。family の配列は OR（subjectFilter.family の配列と同じ）。**書けない所は P1 だけ**：`placeCoresPoolCandidates`（placeCores.ts:163）の置き先が `player.field.spirits` のため、kinds にアルティメットを書いても候補に出ない | BS19-090-e1（placeCores to spirit ＋ filter） |
| 003-2 | 書ける | `{"id":"SD22-003-e2","kind":"triggered","trigger":"onAttack","levels":[2],"optional":false,"action":{"type":"placeCores","from":"void","to":"reserve","count":1}}` | BS08-066-e1（void→reserve） |
| 004-1 | 書ける | 002-1 と同じ形（id は `SD22-004-e1`） | BS10-026-e1 |
| 004-2 | 書ける | `{"id":"SD22-004-e2","kind":"triggered","trigger":"onDestroy","levels":[2],"optional":false,"action":{"type":"if","cond":{"count":{"ownSpirits":{"kinds":["ultimate"]}},"atLeast":1},"then":{"type":"placeCores","from":"void","to":"reserve","count":1}}}`。onDestroy は消滅では出ない。条件は解決時に見る（表の読み）。破壊待機中のアルティメットを数えるかは `count.ownSpirits` が `fieldCandidates` を通る経路の挙動に従う（表は数える。**要確認**：場に残る破壊待機のアルティメットを数えること） | SD24-002-e1（onDestroy ＋ if ＋ ownSpirits kinds）、BS08-066（placeCores） |
| 005-1 | 書ける | 002-1 と同じ形（id は `SD22-005-e1`） | BS10-026-e1 |
| 005-2 | 書ける（要確認） | `{"id":"SD22-005-e2","kind":"triggered","trigger":"onSummon","levels":[1,2],"phaseTurn":{"phase":"attack","turn":"both"},"optional":false,"action":{"type":"placeCores","from":"void","to":"reserve","count":1}}`。`phaseTurn` は発火時の `state.phase` を見る（triggers.ts:748。turn:"both" は持ち主判定を通す）。**onSummon に phaseTurn を書いた先例は無い**ので、アタックステップのフラッシュ【神速】で出ること・メインの通常召喚で出ないことを part で確かめる | triggers.ts:748 の分岐、BS08-066（placeCores） |
| 006-1 | 書ける | `{"id":"SD22-006-e1","kind":"colorAs","levels":[1],"colors":["purple"]}`。色とシンボルの両方に足す（シンボル数は増えない） | SD19-002-e1・SD24-007-e2 |
| 006-2 | 書ける | `{"id":"SD22-006-e2","kind":"colorAs","levels":[2],"colors":["red"]}` | 同上 |
| 006-3 | 書ける | `{"id":"SD22-006-e3","kind":"colorAs","levels":[3],"colors":["white"]}` | 同上 |
| 007-1 | 書ける（要確認） | `{"id":"SD22-007-e1","kind":"aura","levels":[1,2,3],"aura":{"type":"bp","target":"ownAll","amount":3000,"filter":{"keyword":"soku","kinds":["spirit","ultimate"]},"phaseTurn":{"phase":"attack","turn":"own"}}}`。ownAll がアルティメットに届くのは SD24 P4 で済み。`filter.keyword:"soku"` は `matchesTarget` の `spiritHasKeywordOrLabel`（付与込み）。**要確認**：場のアルティメット（008 など）に +3000 が付くこと | SD19-011-e1（ownAll・kinds・phaseTurn） |
| 007-2 | 足りない（P1） | `{"id":"SD22-007-e2","kind":"triggered","trigger":"onAttack","levels":[2,3],"optional":false,"action":{"type":"placeCores","from":"void","to":"spirit","count":1,"targets":2,"filter":{"keyword":"soku","kinds":["spirit","ultimate"]}}}`。`targets:2` は別々の個体を1体ずつ選ばせる（placeCores.ts:317 の picks。候補が2体以下なら全員）。足りないのは P1 のみ | BS20 系の `targets` 指定、003-1 と同じ P1 |
| 008-1 | 書ける（データ） | カード直下の `summonCondition`（上の共通） | SD24-X01 |
| 008-2 | 書ける | `{"id":"SD22-008-e1","kind":"keyword","keyword":"soku","levels":null}`（要確認は共通の書き方） | BS10-026-e1 |
| 008-3 | 足りない（P2） | `{"id":"SD22-008-e2","kind":"triggered","trigger":"onBattleStart","eventTarget":"ignore","levels":[4],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"timedEffect","content":[{"type":"grantTrigger","trigger":"onBattleWin","targetFilter":{"kinds":["spirit"]},"action":{"type":"refresh","target":"self"}}],"duration":"battle","target":"self"}]}}`。ヒット効果が、そのバトルの間だけ『BPを比べ相手のスピリットだけを破壊したとき』を持たせる（`onBattleWin`＝敗者の破壊待機の列に並ぶ誘発。battleOutcomeTriggers.ts）。**新しい器は作らず** SD19 の HIT_BLOCK と同じ timedEffect＋grantTrigger（BS08 メテオストーム先例）で書く。書けない所は P2 だけ：`onBattleWin` は敗者がアルティメットでも出るうえ、grantTrigger の `targetFilter` は `fireTrigger` の `targetInstanceId`（相手役）を見る（triggers.ts:494）が、onBattleWin の発火は敗者を渡していない（battleOutcomeTriggers.ts:26）。ブロックされなかったアタックには BP 比較が無いので回復しない。Lv3 は書かない | SD19 の HIT_BLOCK、BS08 メテオストーム（grantTrigger）、BS21-003-e1（refresh target self） |
| 009-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| 009-2 | 書ける（要確認） | `{"id":"SD22-009-e1","kind":"triggered","trigger":"onAttack","levels":[3,4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"moveCards","from":"hand","count":1,"dest":"summon","declinable":true,"pick":{"cardType":["spirit","ultimate"],"keyword":"soku"}}]}}`。`moveCards{dest:"summon"}` の候補は `summonDenial`（召喚条件の関門）を通ったものだけ（moveCards.ts:125）。コストは払わない（`pay` を書かない）。召喚時効果は発揮する（`skipOnSummon` を書かない）。「できる」は `declinable`。**要確認**：手札のアルティメットを `moveCards` で召喚できること（ULTIMATE.md 段4 の注記どおり `summon{from:"hand"}` はスピリット限定のまま）、Lv を選ぶこと、余分のコスト | moveCards.ts（dest:"summon"）、SD24 の uTrigger |
| 010-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| 010-2 | 書ける | `{"id":"SD22-010-e1","kind":"triggered","trigger":"onAttack","levels":[3,4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"exhaust","count":2,"chooserIsTarget":true}]}}`。既定 kinds はスピリット（アルティメットは候補に入らない）。`chooserIsTarget` で選ぶのは相手 | BS17-020-e1・SD24-X01-e1（chooserIsTarget）、SD24-010-e2（uTrigger の中の対象指定） |
| 010-3 | 書ける（要確認） | `{"id":"SD22-010-e2","kind":"triggered","trigger":"onBattleStart","eventTarget":"use","levels":[4,5],"optional":false,"action":{"type":"timedEffect","content":[{"type":"battleLock","lock":"burst"}],"duration":"battle"}}`。アタック宣言・ブロック宣言の両方で出る。**要確認**：ブロックされなかったアタックでもバトルの終わりまで効くこと。eventTarget は手本どおり "use" | BS15-X03-e1（『このスピリットのバトル時』相手はバーストを発動できない） |
| 011-1 | 書ける | `{"id":"SD22-011-e1","kind":"fieldEvent","event":"ownSpiritSummoned","levels":[1,2],"phase":"attack","turn":"both","subjectFilter":{"keyword":"soku","kinds":["spirit","ultimate"]},"optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":4000}],"duration":"turn","target":"self"}}`。fieldEvent の既定の self は召喚されたカード（fieldEventTriggers.ts:572）。アルティメットの召喚でも `ownSpiritSummoned` が出る（SD24 P2 済み） | SD24-003-e1（subjectFilter.kinds ultimate）、BS18-040 系（timedEffect target self） |
| 011-2 | 足りない（P1） | `{"id":"SD22-011-e2","kind":"fieldEvent","event":"ownSpiritSummoned","levels":[2],"phase":"attack","turn":"both","oncePerTurn":true,"onceScope":"name","subjectFilter":{"keyword":"soku","kinds":["spirit","ultimate"]},"optional":false,"action":{"type":"placeCores","from":"void","to":"spirit","target":"self","count":1}}`。「ターンに1回」は同名ネクサスを並べても合計1回（`onceScope:"name"`。fieldEvent にある）。011-1 と別エントリなので、制限は 011-2 だけに掛かる（表の読み＝制限文はそのブロックの中だけ）。足りないのは P1：`target:"self"` が召喚されたアルティメットを選ぶのは `battlers` を通るので通るが、Lv が上がる配置（`placeCoresOnSpirit`）がアルティメットで動くかを part で確かめる | SD24-003-e1（placeCores target self）、BS19-X06 系の oncePerTurn |
| 012-1 | 足りない（P3） | `{"id":"SD22-012-e1","kind":"fieldEvent","event":"ownLifeDamaged","levels":[1,2],"phase":"attack","turn":"opponent","sourceTypes":["spirit","ultimate"],"optional":false,"action":{"type":"draw","count":1}}`。同時に2個減っても1回の発火（battleResolve の発火は1回）。足りないのは P3（原因の種類を見る欄）。**P3 を入れない縮小案**は `byAttackOnly:true`（相手のスピリット/アルティメットのアタックだけで引く。効果による減少＝X01-3 の【クリティカルヒット】では引かない）→ 相談1 | BS09-029（ownLifeDamaged・phase attack・turn opponent）、`sourceTypes` は opponentHandAdded が先例 |
| 012-2 | 書ける | `{"id":"SD22-012-e2","kind":"fieldEvent","event":"ownSpiritSummoned","levels":[2],"turn":"both","subjectFilter":{"kinds":["ultimate"]},"optional":false,"action":{"type":"exhaust","count":1}}`。`phase` は書かない（どの時間帯でも）。exhaust の既定は相手のスピリット（アルティメットは候補に入らない）。選ぶのは自分。**要確認**：`phase` を省略した fieldEvent が召喚時に出ること | SD24-003-e1（subjectFilter.kinds ultimate）、BS17-X03-e2（exhaust） |
| 013-1 | 書ける（要確認） | `{"id":"SD22-013-e1","kind":"burst","event":"anySpiritAttacked","subjectSide":"opponent","action":{"type":"moveCards","from":"hand","count":1,"dest":"summon","skipOnSummon":true,"pick":{"cardType":["spirit","ultimate"],"cost":{"max":4}}},"thenPay":"flash"}`。`subjectKinds` を書かない＝既定 spirit なので相手のアルティメットのアタックでは発動しない（SD24 P2(c)）。コストは払わない（BURST《1》）。`skipOnSummon` で『このスピリット/アルティメットの召喚時』を発揮しない（ほかのカードの「召喚されたとき」は出る）。**要確認**：召喚するカードの Lv 選択・召喚条件を満たさないアルティメットは候補に出ず、候補0でもバーストは発動できて `thenPay` に進むこと | BS15-078-e1（anySpiritAttacked ＋ subjectSide opponent）、SD24-013-e1（thenPay） |
| 013-2 | 書ける | 013-1 の `thenPay:"flash"` がそれ（別エントリ不要） | SD24-013-e1 |
| 013-3 | 書ける | `{"id":"SD22-013-e2","kind":"magic","timing":"flash","action":{"type":"chooseActionMode","modes":[{"label":"相手のスピリット1体を疲労","actions":[{"type":"exhaust","count":1}]},{"label":"コスト4以下の相手のスピリット3体を疲労","actions":[{"type":"exhaust","count":3,"filter":{"cost":{"max":4}}}]}]}}`。どちらかに対象があれば使える。候補が3体未満なら人数ぶんだけ | SD19-016-e1（同じ「A。または、B」の chooseActionMode）、SD24-010-e2（cost filter） |
| 014-1 | 書ける（要確認） | `{"id":"SD22-014-e1","kind":"magic","timing":"main","action":{"type":"timedEffect","content":[{"type":"bp","amount":5000}],"duration":"turn","all":true,"side":"own","filter":{"keyword":"soku","kinds":["spirit","ultimate"]}}}`。`all:true` は「すべて」を規則として持ち、後から出たものにも効く（timedEffect.ts:327）。**要確認**：`all` の判定（`applyTimedCopies`）がアルティメットを含むこと。対象0体でも使用できること | SD24-016-e1（all ＋ side own）、BS 系の「すべて」 |
| 014-2 | 書ける | `{"id":"SD22-014-e2","kind":"magic","timing":"flash","action":{"type":"timedEffect","content":[{"type":"bp","amount":5000}],"duration":"turn","side":"both","count":1,"filter":{"kinds":["spirit","ultimate"]}}}` | SD19-013-e2、SD24-014-e2 |
| 015-1 | 書ける | `{"id":"SD22-015-e1","kind":"magic","timing":"main","action":{"type":"pay","cost":{"type":"discard","from":"hand","side":"own","count":"all"},"then":{"type":"draw","count":3}}}`。同じ文面のカードの形そのまま（手札0枚なら払えず発揮しない＝Q26571） | BS16-081-e1 |
| 015-2 | 書ける | 014-2 と同じ形（id は `SD22-015-e2`） | SD19-013-e2 |
| 016-1 | 書ける | `{"id":"SD22-016-e1","kind":"burst","event":"ownLifeDamaged","action":{"type":"exhaust","count":1},"thenPay":"flash"}`。ownLifeDamaged は原因を問わない（スピリットのアタックでも、アルティメットのアタックでも、効果でも発動）。**要確認**：アルティメットのアタックでライフが減ったときバーストが発動すること（SD24-006・SD19-014 と同じ経路） | SD19-014-e1、SD24-006-e1 |
| 016-2 | 書ける | 016-1 の `thenPay:"flash"` がそれ | SD24-014-e1 |
| 016-3 | 書ける | `{"id":"SD22-016-e2","kind":"magic","timing":"flash","action":{"type":"exhaust","count":1,"filter":{"kinds":["spirit","ultimate"]}}}` | SD24-014-e2 の kinds、BS17-020-e1 |
| X01-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| X01-2 | 書ける | `{"id":"SD22-X01-e1","kind":"triggered","trigger":"onAttack","levels":[3,4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"exhaust","count":2,"chooserIsTarget":true}],"hitBonus":[{"need":1,"pick":{"cost":{"max":3}},"actions":[{"type":"lifeCrush","count":1}]}]}}`。X01-3 の【クリティカルヒット】は同じ uTrigger の `hitBonus`（SD24 P9 の `pick`＝ヒットした札の絞り込み）。ヒットは「コストが6以下」、クリティカルは「ヒットした札のコストが3以下」。`hitBonus` は `hit` と別の枠なので、相手のスピリットがいなくても発揮する（Q806） | SD24-X01-e1（hitBonus ＋ pick）、BS01-X03（lifeCrush） |
| X01-3 | 書ける | 上の X01-2 の `hitBonus`。`lifeCrush` は相手のライフのコア1個を相手のリザーブへ | 同上 |
| X01-4 | 書ける | `{"id":"SD22-X01-e2","kind":"triggered","trigger":"onAttack","levels":[4,5],"optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":1000,"amountCounter":"selfCores"}],"duration":"battle","target":"self"}}`。このエントリは X01-e1 の後に書く（同じカードの複数エントリはテキスト順。表）。値の固定は `selfCores` が「置くときに束縛」（timedEffect.ts:252）で満たすか、`countOnce:true` を足す。**要確認**：アタック後にコアを足し引きしても値が変わらないこと（表は固定の読み） | BS13-020-e1（`amountCounter:"selfCores"`） |

数え方：効果節 **34**（001 の効果なし除く）のうち、書ける 29・足りない 5（003-1・007-2・011-2＝P1、008-3＝P2、012-1＝P3）。うち 008-1・009-1・010-1・X01-1 はカード直下のデータ。

## 足りない部品の一覧

| # | 部品（種別） | 型の欄・直す場所 | 組み合わせで書けない理由 | 使う節 |
| :-- | :-- | :-- | :-- | :-- |
| P1 | placeCores の置き先候補にアルティメットを含める（`to:"spirit"` の置き先を `filter.kinds` で決める） | `server/src/logic/actions/placeCores.ts`：`placeCoresPoolCandidates`（163 行）の `player.field.spirits` を `fieldCandidates(player, filter)`（shared/rules/targetFilter.ts）に。同じファイルの 266 行（upTo の再入）と 303 行（givenTarget の確認）も同じ置き換え。`pay.ts` の checker は `placeCoresPoolCandidates` を共有するのでここで直る | `filter.kinds` にアルティメットを書いても、置き先の集め方が `field.spirits` 固定のため候補に出ない（ULTIMATE.md 段5「ほかのアクションは `fieldCandidates` へ寄せる」の未実施分） | 003-1・007-2・011-2（target:"self" は battlers を通るので 011-2 の本体は動くが、将来の `to:"spirit"` 全般のため同じ直し） |
| P2 | 勝敗の誘発（onBattleWin・onBattleDestroy）の発火に敗者の instanceId を渡す | `server/src/logic/battleOutcomeTriggers.ts:26・27`：`fireTrigger(..., winner.role, loser.instanceId, ...)`（第6引数 `targetInstanceId`）。`triggers.ts:494` の grantTrigger の `targetFilter` が相手役＝敗者を見られるようになる | grantTrigger の `targetFilter` は相手役を `targetInstanceId` から引くが、onBattleWin では渡していないので「相手のスピリットだけ」（敗者がアルティメットでは回復しない）を絞れない。**影響**：onBattleWin／onBattleDestroy を持つ既存カードの action が `targetInstanceId` を受け取るようになる（読んでいる箇所を grep で確かめてから入れる） | 008-3 |
| P3 | `ownLifeDamaged` の原因の種類の絞り込み（既存の `sourceTypes` を流用する） | `effectDefTrigger.ts` の `sourceTypes` の注記に ownLifeDamaged を足す。発火側：`battleResolve.ts:246`（アタッカーの種別を eventInfo に渡す）と `actions/battleFlow.ts:365・371`（lifeCrush の `srcType` を渡す）。`fieldEventTriggers.ts` で `sourceTypes` を ownLifeDamaged でも見る | 原因の種類を見る軸が ownLifeDamaged には無い。`byAttackOnly` は「アタックだけ」で効果を含められない。**新しい欄は作らず既存の `sourceTypes` を使う**（opponentHandAdded と同じ読み方） | 012-1 |

## データ側の直し（カード直下）
- SD22-008・009・010・X01：`"summonCondition":{"count":{"ownSpirits":{"color":"green"}},"atLeast":1}`（`summonConditionText` は staging に既にある）
- 他の欄の直しは不要（レベル欄・色・シンボルは staging に入っている）。`data/cards/SD22.json` は staging を写して effects を空で入れる。

## 検査側の直し
| 指摘 | 原因 | 直し |
| :-- | :-- | :-- |
| `validate:cards` の「ことで」確認関門 | 013（`thenPay`）・015（`pay`）・016（`thenPay`） | 実装すれば消える。**検査側の直しは不要** |
| `validate:gaps` | effects 0件のため 16 枚が出る | 実装すれば消える。アルティメット4枚のブロック数をテキスト側が1と数える点は SD24・SD19 と同じ |
| 全カードの火入れ part197・`coverage:check` | アルティメットは part197 で場に置けない | 008・009・010・X01 の誘発、011-1・011-2 のアルティメット側、012-2 は基準入りになる見込み（SD24-003-e1 と同じ扱い）。基準を更新する |

## 相談事項（仕様と既存の部品の動きが食い違う／判断が要る）
1. **012-1 の「スピリット/アルティメットによって」の範囲（P3 を入れるか）**：表の読みは「アタックだけでなく、相手のスピリット/アルティメットの効果による減少も含める」。今の `ownLifeDamaged` は効果起因の発火に原因の種類を渡しておらず、`byAttackOnly` ならアタックだけ。(a) P3 を入れる（表どおり。相手のマジックの減少では引かない）／(b) `byAttackOnly` で足りるとして X01-3 の【クリティカルヒット】で減ったときは引かない。表の読みは (a)。
2. **008-3 の P2 の波及**：onBattleWin／onBattleDestroy を持つ既存カードが多数ある。敗者の instanceId を渡すと、action の `targetInstanceId` を読む既存の処理が敗者を受け取る。読んでいる箇所の洗い出しを実装役の最初の仕事にしたい。回避案は `onBattleWin` ではなく `grantTrigger` に `battleWinnerFilter`（敗者の種別）を足すことだが、欄が1つ増える。
3. **007-1 の `filter.keyword:"soku"`**：場のスピリットの【神速】を数えるのは `instHasStaticKeyword` の「現在のレベルの keyword エントリ」。`levels:null` で書くので全レベルで数える（表の読み）。006-1 と同じく「持つ」判定を手札のカードの `ownHandKeyword` とは別に持つため、場と手札で数え方が食い違うことは無い。念のため part で、場にいる 002 に 007-1 の +3000 が付くことを確かめる。
4. **005-2 の onSummon ＋ phaseTurn**：先例が無いので、表の「召喚された時点の時間帯」と「発火時の `state.phase`」が一致することを part で確かめる（フラッシュ【神速】はアタックステップ中なので一致する）。食い違えば `condition` の新設が要る。
5. **X01-4 の固定**：`amountCounter:"selfCores"` は「置くときに束縛」の経路か解決時に数えて固定するかを part で確かめる（表の読みは固定）。動的に追従するなら `countOnce:true` を足す。

## 相談事項の結論（メインループ。2026-11-29）
1. P3 を入れる。表の読み（効果による減少も含め、相手のマジックでは引かない）はユーザー確認済み。
2. P2 は、SD19 の `onBlocked` と同じく、敗者をその誘発の「イベントの対象」として渡し、grantTrigger の targetFilter で絞る。既存の onBattleWin／onBattleDestroy の action がイベントの対象を読んでいるかを最初に grep し、読んでいて挙動が変わるものがあれば実装せずに報告する。読んでいなければ、そのまま渡してよい。
3・4 は part で確かめる。食い違ったら報告する。
5. 表の読みどおり固定する。追従してしまうなら `countOnce:true` などの既存の欄で固定する（新しい欄は作らない）。
