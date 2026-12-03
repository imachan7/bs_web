# SD19 実装メモ（調査役。2026-11-29）

表（`SD19_PLAN_red.md` 28節）の「実装」欄を、部品が実在するかで確かめ直したもの。**effects の id は `<cardId>-eN`**。JSON は effects 配列の1要素。`levels` は表の Lv。カード直下の欄は最後の「データ側」に書く。SD24（`SD24_IMPL.md`、P1〜P12）は入れ終えているので、P1〜P12 の部品はすべて使える前提。

## 凡例
- 書ける：既存の部品だけで書ける（SD24 で足した P1〜P12 を含む）
- 足りない：新しい部品が要る（最後の「足りない部品の一覧」）
- 「要確認」：書き方は決まったが、動き方を part で確かめる点（実装役が期待値の場面で確かめる）

## 表の「新しい部品の候補」3つの結論
| 表の候補 | 結論 |
| :-- | :-- |
| 条件の軸「自分のアルティメットがいる」 | **足りている**。if の cond は `{"count":{"ownSpirits":{"kinds":["ultimate"]}},"atLeast":1}`、継続効果の condition は `{"ownSpiritMatches":{"kinds":["ultimate"]}}`（P1 済み）。SD24-002-1・007-5 と同じ |
| タイミング「このアタックでスピリットにブロックされたとき」 | **足りている**。`timedEffect`（target:"self"・duration:"battle"）の content に `grantTrigger`（trigger:"onBlocked"）を入れる。BS08 メテオストーム・BS11-054 が先例。「アルティメットのブロックでは減らない」は `targetFilter:{"kinds":["spirit"]}` で書く。`opponentMustBlock` と同じ1つの timedEffect に並べてよい（`timedEffect.ts:1149` の分岐は content のうち記録するもの全部を積む）。**要確認**：アルティメットのアタッカーに付けた `onBlocked` が発火すること |
| 条件の軸「ターンの最初にアタックしたのが自分のアルティメット」 | **足りている**。fieldEvent `anySpiritAttacked` の `condition:{"firstAttackOfTurn":true}`（神鳴る霊峰 Lv2 の形）＋ `subjectFilter.kinds:["ultimate"]` で書ける。「ネクサスが最初のアタックの後に出たら発揮しない」は `attacksThisTurn === 1` の判定で自然に満たす |

## 節ごとの表

| # | 判定 | effects の JSON（または足りない部品） | 手本 |
| :-- | :-- | :-- | :-- |
| 001 | — | 効果なし（effects は空のまま） | — |
| 002-1 | 書ける | `{"id":"SD19-002-e1","kind":"colorAs","levels":[1,2,3],"colors":["white"]}`。色とシンボルの両方に白を足す（シンボル数は増えない） | SD24-007-e2 |
| 003-1 | 書ける | `{"id":"SD19-003-e1","kind":"triggered","trigger":"onAttack","levels":[2,3],"optional":false,"action":{"type":"draw","count":1}}` | SD24-005-e1（draw） |
| 004-1 | 書ける | `{"id":"SD19-004-e1","kind":"triggered","trigger":"onDestroy","levels":[1,2],"optional":false,"action":{"type":"destroy","count":1,"filter":{"maxBp":4000}}}`。filter の kinds 既定がスピリットなので相手のアルティメットは選ばれない。消滅では onDestroy が出ない | BS14-094-e2（maxBp の destroy）、SD24-002-e1（onDestroy） |
| 005-1 | 書ける（2エントリ） | ①`{"id":"SD19-005-e1","kind":"triggered","trigger":"onAttack","levels":[1,2,3],"optional":false,"action":{"type":"timedEffect","content":[{"type":"bp","amount":3000}],"duration":"battle","target":"self"}}` ②`{"id":"SD19-005-e2","kind":"aura","levels":[1,2,3],"aura":{"type":"bp","target":"self","amount":3000,"filter":{"attackingOnly":true},"condition":{"ownSpiritMatches":{"kinds":["ultimate"]}}}}`。「いる間」は継続効果なので、アルティメットが離れると②の +3000 だけ消える。①の期間は CONFIRMED_RULES §6「期間の書かれていないアタック時の BP+ はそのバトルの間」。→ 相談1 | BS21-003-e1（①）、SD24-007-e5（②の condition） |
| 006-1 | 書ける | `{"id":"SD19-006-e1","kind":"triggered","trigger":"onSummon","levels":[1,2],"optional":false,"action":{"type":"if","cond":{"count":{"ownSpirits":{"kinds":["ultimate"]}},"atLeast":1},"then":{"type":"destroy","nexus":"only","count":1}}}` | BS14-094-e1（nexus:"only"）、SD24-002-e1（if） |
| 006-2 | 書ける | 003-1 と同じ形で `levels:[1,2]`、id は `SD19-006-e2` | 同上 |
| 007-1 | 書ける | `{"id":"SD19-007-e1","kind":"triggered","trigger":"onBattleStart","eventTarget":"ignore","levels":[1,2,3],"optional":false,"action":{"type":"sequence","actions":[{"type":"destroy","count":1,"filter":{"maxBp":3000}},{"type":"if","cond":{"count":{"ownSpirits":{"kinds":["ultimate"]}},"atLeast":1},"then":{"type":"draw","count":1}}]}}`。`sequence` は前が不発でも後ろを解決する（effectAction.ts の説明）ので、破壊の対象がいなくてもドローは行う（表の読みどおり） | SD24-007-e4（onBattleStart・eventTarget:"ignore"） |
| 008-1 | 書ける（データ） | カード直下 `"summonCondition":{"count":{"ownSpirits":{"color":"red"}},"atLeast":1}` | SD24-X01（blue の同形） |
| 008-2 | 足りない（P1） | `{"id":"SD19-008-e1","kind":"triggered","trigger":"onAttack","levels":[4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[HIT_BLOCK]}}`。**HIT_BLOCK**（008・009・010・X01 共通）＝`{"type":"timedEffect","content":[{"type":"opponentMustBlock"},{"type":"grantTrigger","trigger":"onBlocked","targetFilter":{"kinds":["spirit"]},"action":{"type":"lifeCrush","count":1}}],"duration":"battle","target":"self"}`。**書けない所は P1 だけ**：`opponentMustBlock` の義務が、ブロックできるアルティメットも「できるブロッカー」に数える（`hasLegalBlocker` が battlers を全部見る）ので、アルティメットしかブロックできなくてもブロックを強制してしまう | BS20-X02-e1（opponentMustBlock・battle）、BS11-054（grantTrigger onBlocked）、SD24-009-e2（uTrigger の形）、lifeCrush は SD24-009-e2 |
| 009-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| 009-2 | 足りない（P1） | `{"id":"SD19-009-e1","kind":"triggered","trigger":"onAttack","levels":[3,4],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[HIT_BLOCK]}}` | 008-2 と同じ |
| 010-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| 010-2 | 書ける | `{"id":"SD19-010-e1","kind":"triggered","trigger":"onSummon","levels":[3,4],"optional":false,"action":{"type":"destroy","count":1,"filter":{"maxBp":6000}}}` | 004-1 と同じ |
| 010-3 | 足りない（P1） | `{"id":"SD19-010-e2","kind":"triggered","trigger":"onAttack","levels":[4],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[HIT_BLOCK]}}`。Lv3 には書かない | 008-2 と同じ |
| 011-1 | 書ける | `{"id":"SD19-011-e1","kind":"aura","levels":[1,2],"aura":{"type":"bp","target":"ownAll","amount":2000,"filter":{"color":"red","kinds":["spirit","ultimate"]},"phaseTurn":{"phase":"attack","turn":"own"}}}`。色は1エントリ（CONFIRMED_RULES §11） | SD24-011-e2（ownAll・kinds・phaseTurn） |
| 011-2 | 書ける | `{"id":"SD19-011-e2","kind":"fieldEvent","event":"ownLifeDamaged","levels":[2],"phase":"attack","turn":"opponent","optional":false,"action":{"type":"if","cond":{"count":{"ownSpirits":{"kinds":["ultimate"]}},"atLeast":1},"then":{"type":"destroy","count":1,"filter":{"maxBp":5000}},"else":{"type":"destroy","count":1,"filter":{"maxBp":4000}}}}`。`byAttackOnly` は書かない（効果によるライフ減少も含むため）。発火点は battleResolve（同時に2減っても1回）と lifeCrush（相手の効果）だけなので、自分の効果・コストの減少では出ない。**要確認**：自分のコスト・自分の効果で減る場面で発火しないこと | BS09-029（ownLifeDamaged・phase attack・turn opponent）、SD24-002-e1（if/else の destroy） |
| 012-1 | 書ける | `{"id":"SD19-012-e1","kind":"fieldEvent","event":"anySpiritAttacked","levels":[1,2],"phase":"attack","turn":"own","subjectSide":"own","subjectFilter":{"kinds":["ultimate"]},"condition":{"firstAttackOfTurn":true},"optional":false,"action":{"type":"draw","count":1}}`。**要確認**：アルティメットのアタックで `anySpiritAttacked` が発火すること（`attackDeclared.ts:49`。主体の種別の既定は spirit だが `subjectFilter` を書けば通る） | 神鳴る霊峰（condition の形）、SD24-003-e1（subjectFilter.kinds:["ultimate"]） |
| 012-2 | 書ける | `{"id":"SD19-012-e2","kind":"fieldEvent","event":"opponentSpiritDestroyed","levels":[2],"phase":"attack","turn":"own","byBattleOnly":true,"optional":false,"action":{"type":"destroy","nexus":"only","count":1}}`。`byBattleOnly` の判定（fieldEventTriggers.ts:334）は event を限らず `eventInfo.byBattle` を見る（型のコメントは ownSpiritDestroyed 限定だが opponentSpiritDestroyed でも渡る）。主体の既定が spirit なので相手のアルティメットの破壊では出ない。同時の複数体は同じ破壊グループで1回。**要確認**：自分のマジックによる破壊（バトルでない）で出ないこと。型のコメントを「ownSpiritDestroyed・opponentSpiritDestroyed」に直す | BS03-116（byBattleOnly）、BS04-X14（opponentSpiritDestroyed） |
| 013-1 | 書ける | `{"id":"SD19-013-e1","kind":"magic","timing":"main","action":{"type":"sequence","actions":[{"type":"draw","count":2},{"type":"if","cond":{"count":{"ownSpirits":{"kinds":["ultimate"]}},"atLeast":1},"then":{"type":"draw","count":1}}]}}` | BS10-098-e1（main の magic） |
| 013-2 | 書ける | `{"id":"SD19-013-e2","kind":"magic","timing":"flash","action":{"type":"timedEffect","content":[{"type":"bp","amount":1000}],"duration":"turn","side":"both","count":1,"filter":{"kinds":["spirit","ultimate"]}}}` | SD24-014-e2 |
| 014-1 | 書ける | `{"id":"SD19-014-e1","kind":"burst","event":"ownLifeDamaged","action":{"type":"destroy","count":1,"filter":{"maxBp":5000}},"thenPay":"flash"}`。014-2 は `thenPay:"flash"` がそれ（別エントリ不要） | BS14-094-e1（thenPay）、SD24-014-e1 |
| 014-3 | 書ける | `{"id":"SD19-014-e2","kind":"magic","timing":"flash","action":{"type":"pay","cost":{"type":"destroy","side":"own","count":1,"filter":{"color":"red"}},"then":{"type":"timedEffect","content":[{"type":"playerRule","rule":{"type":"lifeGuard","from":"attack","source":{},"max":1}}],"duration":"turn","side":"own"}}}`。`source:{}`（kinds 既定＝スピリット）で相手のアルティメットのアタックには当たらない。`max:1`＝アタック1回の減少ごとの上限。→ 相談2。pay の cost が払えなければ（赤のスピリットがいない）発揮できない | BS02-098-e1（pay destroy side own ＋ filter）、BS07-063-e2（playerRule lifeGuard ＋ source） |
| 015-1 | 書ける | `{"id":"SD19-015-e1","kind":"magic","timing":"flash","action":{"type":"sequence","actions":[{"type":"destroy","count":"any","budget":{"by":"bp","amount":5000}},{"type":"if","cond":{"last":{"cardType":"spirit"}},"then":{"type":"moveCards","from":"trash","count":1,"dest":"hand","pick":{"cardType":"spirit"}}}]}}`。destroy は破壊した札を lastMoved に積む（destroy.ts）ので `if last` が「この効果で破壊したとき」になる（隠れた書き込みを足さない。`ownEffectRemovedOpponentSpirit` は「このターン」の記録なので使わない）。0体で終えられる（SD24-014-1 と同じ）。**要確認**：破壊したスピリット自身は破壊待機で、トラッシュの候補に出ないこと。2体破壊で1回だけ戻すこと | BS05-X19-e3（count:"any"＋budget）、BS03-012-e2（moveCards from trash pick spirit） |
| 016-1 | 書ける | `{"id":"SD19-016-e1","kind":"magic","timing":"flash","action":{"type":"chooseActionMode","modes":[{"label":"BP8000以下の相手のスピリット1体を破壊","actions":[{"type":"destroy","count":1,"filter":{"maxBp":8000}}]},{"label":"BP4000以下のスピリットすべてを破壊","actions":[{"type":"destroy","all":true,"anySide":true,"filter":{"maxBp":4000}}]}]}}`。後者は対象を取らないので使用できる | X009-e1（同じ「A。または、B」の chooseActionMode ＋ `all`＋`anySide`）、BS10-062-e1 |
| X01-1 | 書ける（データ） | 008-1 と同じ | 同上 |
| X01-2 | 足りない（P1） | `{"id":"SD19-X01-e1","kind":"triggered","trigger":"onAttack","levels":[3,4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[HIT_BLOCK]}}` | 008-2 と同じ |
| X01-3 | 書ける | `{"id":"SD19-X01-e2","kind":"activated","timing":"flash","levels":[4,5],"condition":"selfAttacking","action":{"type":"pay","cost":{"type":"placeCores","from":"ownSpirits","to":"self","count":1},"then":{"type":"timedEffect","content":[{"type":"bp","amount":3000}],"duration":"battle","target":"self"}}}`。`activated` に oncePerTurn を付けないので順番が来るたびに何度でも発揮できる（Q19656）。`from:"ownSpirits"` は field.spirits だけを集める（`placeCoresGather.ts:42`）ので自分のアルティメット上のコアは出所にならない。**要確認**：①pay の払える判定（`pay.ts` の placeCores の検査）が from:"ownSpirits" の候補0個で偽になる ②ソウルコアが出所に入らない ③`condition:"selfAttacking"` がアルティメットのアタックで真になる。「【真・覚醒】」はラベルだけなので `keyword` 欄は書かない（キーワード宣言を足すなら別の部品。今は足さない） | BS18-008-e1（placeCores from ownSpirits to self）、SD24-012-e3（activated flash ＋ pay） |

数え方：28節のうち **書ける 24・書ける（データのみ）4（008-1・009-1・010-1・X01-1）・足りない 4（008-2・009-2・010-3・X01-2。すべて部品 P1 ひとつ）**。001 は効果なし。

## 足りない部品の一覧

足りないのは1つだけ（Uトリガーのヒット効果4節が共通で使う）。

| # | 部品（種別） | 型の欄・直す場所 | 組み合わせで書けない理由 | 使う節 |
| :-- | :-- | :-- | :-- | :-- |
| P1 | 強制ブロックの義務をスピリットだけに課す（ULTIMATE_PLAN B4。【激突】分も同じ判定） | `server/src/logic/RuleValidator.ts` `hasLegalBlocker`（約1520行）：`forcedBy` が渡された（＝義務の判定の）ときは `getCard(s.cardId).type === "ultimate"` の個体を数えない。呼び出しは【激突】（約1584）・`mustBlockGrant`／`opponentMustBlock`（約1594）の3つで、**すべて義務の判定なのでこの1か所でよい**（B4 は【激突】で書かれているが同じ規則）。（b）ブロック宣言側：義務が掛かっていてスピリットがブロックできるとき、アルティメットをブロッカーにする宣言を弾くか → 相談3 | `opponentMustBlock` に「ブロッカーの種別」の欄を足すより、義務の判定を1か所で直すほうが【激突】・`mustBlockGrant` にも同じ規則が及ぶ（B4 が【激突】にも同じ規則を要求）。効果データの組み合わせ（timedEffect＋grantTrigger）では義務の判定の中身は変えられない | 008-2・009-2・010-3・X01-2 |

## データ側の直し（カード直下）
- SD19-008・009・010・X01：`"summonCondition":{"count":{"ownSpirits":{"color":"red"}},"atLeast":1}`（`summonConditionText` は既にある）
- 他の欄の直しは不要（レベル欄・色・シンボルは入っている）

## 検査側の直し（`npm run validate:cards` を今の SD19.json で回した結果）
| 指摘 | 原因 | 直し |
| :-- | :-- | :-- |
| `[SD19-008/009/010/X01] アルティメットに summonCondition が無い` | データの未記入 | 上の「データ側の直し」 |
| `[SD19-014] 「ことで」2か所に対し、確認関門を通る器が0つ` | effects が空 | 実装すれば消える。014-1 の `thenPay:"flash"` と 014-3 の `pay` で2つ。**検査側の直しは不要** |
| `[SD19-X01] 「ことで」1か所に対し、確認関門を通る器が0つ` | 同上 | X01-3 の `pay` で消える |
| `VALID_TYPES` の "ultimate" | SD24 で直し済み（今回は指摘に出ない） | なし |
| `validate:gaps`（参考） | effects 0件のため17枚中16枚が出る | 実装すれば消える。アルティメット3枚（008・010・X01）のブロック数をテキスト側が1と数えている点は SD24 と同じ（実装後に不足を見逃さないか1回見る） |
| `scripts/validate-cards.ts:809` の `AWAITING_MIGRATION` の "uTrigger" | SD24 で uTrigger を使っているのでもう要らないはず | 実装役が外して `validate:cards` が通るか確かめる（SD24_IMPL にも同じ指示） |
| 全カードの火入れ part197・`coverage:check` | アルティメットは part197 で場に置けない | SD19 のアルティメット前提の節（012-1・012-2 の主体がアルティメットの経路・X01-3・Uトリガー4節・011-1 のアルティメット側）は基準入りになる見込み。SD24-003-e1 と同じ扱いで基準を更新 |

## 相談事項（仕様と既存の部品の動きが食い違う／判断が要る）
1. **005-1 の「いる間」を aura で書く差**：表は「アタック時の解決で、アルティメットがいれば +3000 を足す。いる間なので離れたらその分だけ消える」。aura 案（`attackingOnly`＋`ownSpiritMatches ultimate`）は、離れたら消えるを満たす唯一の形だが、(a) アタック宣言の瞬間（誘発の解決前）から +3000 が見える、(b) アタック時にアルティメットがいなくても、そのバトルのうちにアルティメットが出れば +3000 が付く、の2点が表と違う。SD24-007-5（相談2）と同じ差なので、同じ答えで揃えたい。
2. **014-3 の「1しか減らない」の数え方**：表（Q26559〜26561）は「アタック1回につき1まで」。一方 CONFIRMED_RULES §6 の一般則は「Nしか減らない」は**使ってからの合計**（SD01-039 は `total:true`）。表の読みどおり `max:1`（1回ごと）で書く案だが、合計で数えるなら `"total":true` を足す書き方になる（相手のスピリットが2回アタックしたとき、2回目は0になる）。Q26560 の答えが「合計」を否定しているか確かめてから決めたい。→ 2026-11-29 ユーザー確認で「使ってからの合計で1まで」に決着（CONFIRMED_RULES §6。データは total:true）
3. **P1(b)：アルティメットでのブロックを義務の途中で許すか**：表は「スピリットがブロックできればそのうち1体が必ずブロックする」。ブロックできるスピリットがいるのに、相手が**アルティメットでブロックする**宣言を出せるか（出せればライフは減らず義務を逃れる）。（a）判定だけ直す（アルティメットで済ませる抜け道を許す）／（b）スピリットがブロックできるなら、アルティメットのブロック宣言を弾く。表の読みは（b）。ULTIMATE_PLAN B4 は「アルティメットはブロックしなくてよい」だけを書いていて、この抜け道は書かれていない。
4. **P1 は【激突】・`mustBlockGrant` にも効く**：今の挙動（アルティメットも「ブロックできる個体」に数える）が変わる。プールにまだ強制ブロックを持つアルティメットが相手側に出る場面は SD24 まででは無いので既存対戦への影響は無いが、PR の「変わる挙動」には書く。
5. **011-2 の fieldEvent の出る範囲**：`ownLifeDamaged` の発火点（battleResolve・lifeCrush）は「相手の効果」だけを数える作りで、自分のライフコスト（`protectLifeByCostThisTurn` 系）では出ない、と読んだ。確かめた上で、出る場面があれば `byAttackOnly` ではなく別の条件が要る。
6. **X01-3 の「真・覚醒」のラベル**：キーワード名の宣言（`keyword`）は足さない。【覚醒】（`awaken`）はプレイヤーの GameAction（効果ではない）なので流用できず、効果データの activated で書く。「【真・覚醒】を持つ」を参照するカードがプールに出たら、キーワードの欄を足す。
