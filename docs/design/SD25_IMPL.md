# SD25 実装メモ（調査役。2026-11-29）

表（`SD25_PLAN_red.md`。ult-plans ワークツリー。ユーザー確認済み）の「実装」欄を、部品が実在するかで確かめ直したもの。**effects の id は `<cardId>-eN`**（N は効果文の順）。JSON は effects 配列の1要素。SD24 の P1〜P12、SD19〜SD23 の部品は入っている前提（このワークツリーで確認済み）。

## 凡例
- 書ける：既存の部品だけで書ける（「要確認」は動き方を part で確かめる点）
- 足りない：新しい部品が要る（最後の「足りない部品の一覧」）
- 手本は `grep`／`python3` で JSON を読んで確かめた実在の効果。**表の手本のうち BS24-001・BS24-006・BS25-046・BS26-002・BS24-004・BS24-002 は、このリポジトリのデータに無い**（BS24 以降は未取り込み）ので、下の手本に置き換えた

## 共通の書き方
- **召喚条件**（005・X02、カード直下）：`"summonCondition":{"count":{"ownSpirits":{"color":"red"}},"atLeast":1}`（SD19-008 と同形。`summonConditionText` は SD25.json に入っている。**今は未設定で `validate:cards` が2枚落とす**）。
- **Uトリガー**：`{"type":"uTrigger","count":N,"hit":[...],"hitBonus":[...]}`。ヒット数 n は `placed` の hit 札数（ガード札は数えない。`server/src/logic/uTrigger.ts` `uTriggerStart`）。
- **バースト**：`{"kind":"burst","event":"ownLifeDamaged"|"ownSpiritDestroyed",...}`。「相手による自分のスピリット破壊後」は `"byOpponentEffectOnly":true`（**バトル破壊を含む**。`keywords/burst.ts:376` のコメント。名前に反して BP 比べも通る）。主体の種別は既定スピリット（アルティメットの破壊では発動しない。B9）。
- **「できる」の無い強制効果**は `"optional":false`。`destroy` は既定で相手のスピリットだけ（`anySide` なし）・種別は既定スピリット（アルティメットは候補に出ない）。

## 節ごとの表

| # | 判定 | effects の JSON（または足りない部品） | 手本 |
| :-- | :-- | :-- | :-- |
| 001-1 | 書ける | `{"id":"SD25-001-e1","kind":"symbolWhenSummoning","levels":[1,2,3],"color":"red","count":1,"pick":{"cardType":"ultimate"}}`。スピリットカードの召喚では足されない（`pick.cardType`）。2体いれば各1つ | SD24-007-e3（`pick.cardType:"ultimate"`。こちらは `color:"summoned"`） |
| 001-2 | 書ける | `{"id":"SD25-001-e2","kind":"aura","levels":[2,3],"aura":{"type":"bp","target":"ownAll","amount":1000,"phaseTurn":{"phase":"attack","turn":"own"}}}`。`ownAll` は既定でスピリットだけ（`bp.ts` `auraAppliesTo` が `fieldCandidates` 経由。アルティメットに届かない）・自身を含む・後から出た個体にも効く | BS02-054-e1（phaseTurn の ownAll BP+1000）、BS01-102-e1 |
| 002-1 | 書ける | `{"id":"SD25-002-e1","kind":"colorAs","levels":[1,2,3],"colors":["white"]}`（色とシンボル。シンボルの数は増えない） | SD19-002-e1 |
| 002-2 | 書ける | `{"id":"SD25-002-e2","kind":"constraintGrant","levels":[1,2,3],"target":"ownAll","filter":{"family":"星竜"},"phaseTurn":{"phase":"attack","turn":"opponent"},"constraint":{"type":"canBlockWhileRested"}}`。「星竜」の自身も含む。アルティメットに付かないこと（STAR_U の場面）は part で確かめる（constraintGrant の ownAll が kinds 既定スピリットか） | BS13-029-e1（filter は constraint 内でなく grant 側。こちらは絞りなし）、BS06-088-e1（`family` 絞り） |
| 002-3 | **足りない（P1）** | `{"id":"SD25-002-e3","kind":"immunityGrant","levels":[2,3],"target":"self","against":"destroy"}`。表の「既存 immuneToEffects」は誤り：`immuneToEffects` は破壊だけに絞れない（バウンス・疲労・コア除去も防いでしまう）。表の手本 BS25-046-1 はデータに無い。破壊の耐性は EFFECT_GATE §4 の5b が `immunityGrant` に置く設計 | 型の置き場は BS02-062-e1（`immunityGrant`。against は今は magic・bounce だけ） |
| 003-1 | 書ける | `{"id":"SD25-003-e1","kind":"triggered","trigger":"onSummon","levels":[1,2,3],"optional":false,"action":{"type":"destroy","count":1,"filter":{"maxBp":3000}}}` | BS01-023-e1（onSummon＋maxBp。そちらは all）、SD19-010-e1（アルティメットの onSummon） |
| 003-2 | 書ける | `{"id":"SD25-003-e2","kind":"triggered","trigger":"onAttack","levels":[2,3],"optional":false,"action":{"type":"if","cond":{"count":{"ownSpirits":{"kinds":["ultimate"]}},"atLeast":1},"then":{"type":"destroy","count":1,"filter":{"maxBp":5000}}}}`。条件は解決時に見る。相手のアルティメットだけがいても不発（`ownSpirits` は自分側） | CP14-02-e2（if＋count.ownSpirits kinds ultimate）、SD19-007-e1（destroy maxBp 3000） |
| 004-1 | 書ける | `{"id":"SD25-004-e1","kind":"reductionAlsoColor","levels":null,"scope":"self","colors":["red","purple","green","white","yellow"]}` | SD24-007-e1 |
| 004-2 | 書ける | `{"id":"SD25-004-e2","kind":"colorAs","levels":[1,2,3],"colors":["red","purple","green","white","yellow"]}` | SD24-007-e2 |
| 004-3 | 書ける | `{"id":"SD25-004-e3","kind":"symbolWhenSummoning","levels":[1,2,3],"color":"summoned","count":2,"pick":{"cardType":"ultimate"}}`。**表の「確かめたいこと」004-3 は決着済み**：2026-11-29 ユーザー（SD24-007-3）で「N つのままで、その N つがアルティメットのどの色としても数えられる」。`"summoned"` がその意味（各色2つずつの6エントリにしない） | SD24-007-e3（同文） |
| 004-4 | 書ける（要確認） | `{"id":"SD25-004-e4","kind":"triggered","trigger":"onBattleStart","eventTarget":"ignore","levels":[2,3],"optional":false,"action":{"type":"sequence","actions":[{"type":"draw","count":1},{"type":"destroy","count":1,"filter":{"maxBp":3000}}]}}`。「しして」は同時だが、ドローは対象を取らないので sequence で結果が同じ（引いたカードで対象は変わらない）。デッキ0枚で引けなくても破壊は行う（draw は不発で負けず、次へ進む）ことを part で確かめる。アタック宣言・ブロック宣言の両方で出る | SD24-007-e4（onBattleStart＋draw）、SD19-007-e1（onBattleStart＋destroy maxBp 3000） |
| 005-1 | 書ける（データ） | カード直下の `summonCondition`（共通の書き方） | SD19-008 |
| 005-2 | 書ける（要確認） | `{"id":"SD25-005-e1","kind":"triggered","trigger":"onSummon","levels":[3,4,5],"optional":false,"action":{"type":"destroyBrave"}}`。ホストの候補は `targetableSpirits`（既定スピリット）なので、ホストがアルティメットの合体（合体アルティメットのブレイヴ）は候補に出ない。part1118 の「合体アルティメットのブレイヴは選べない」で確かめる。アルティメットの効果は装甲で防げない（B10 済み） | BS11-014-e2（`destroyBrave` の onDestroy 版）、BS16-013-e2 |
| 005-3 | **足りない（P2）** | `{"id":"SD25-005-e2","kind":"triggered","trigger":"onAttack","levels":[3,4,5],"optional":false,"action":{"type":"uTrigger","count":1,"hit":[{"type":"timedEffect","content":[{"type":"opponentMustBlock","includeUltimate":true},{"type":"grantTrigger","trigger":"onBlocked","targetFilter":{"kinds":["spirit"]},"action":{"type":"lifeCrush","count":1}}],"duration":"battle","target":"self"}]}}`。**表の足りない部品「ブロックされたときのタイミング」は不要**：SD19-008-e1・SD23-008-e1 の `grantTrigger onBlocked`＋`targetFilter.kinds:["spirit"]` で書ける（アルティメットのブロックでは出ない）。足りないのは `opponentMustBlock` がアルティメットにも義務を掛ける欄（今は義務がスピリットだけ。RuleValidator.ts:1404・:1538） | SD19-008-e1（opponentMustBlock＋grantTrigger onBlocked の hit） |
| 006-1 | 書ける | `{"id":"SD25-006-e1","kind":"burst","event":"ownSpiritDestroyed","subjectSide":"own","byOpponentEffectOnly":true,"action":{"type":"draw","count":2},"thenPay":"flash"}` | BS14-091-e1（同じバースト）、BS14-101-e1 |
| 006-2 | 書ける | `{"id":"SD25-006-e2","kind":"magic","timing":"flash","action":{"type":"destroy","count":1,"filter":{"maxBp":4000}}}`。対象がいなければ使用できない（`magicTargetMissing`→`canPayResolve`。destroy は ONE_TARGET_TYPES）。thenPay で払う前に対象がいなければ確認が出ない（既存の #312 の経路） | BS12-076-e1（flash の単独 destroy 系）、BS14-091-e2 |
| 007-1 | 書ける | `{"id":"SD25-007-e1","kind":"burst","event":"ownLifeDamaged","action":{"type":"destroy","count":"any","budget":{"by":"bp","amount":7000}},"thenPay":"flash"}`。0体選んで確定してもよい（`count:"any"`＋budget） | BS07-009-e2（budget by bp 6000。そちらは optional）、BS05-X19-e3（強制の budget）、BS16-078-e1（ownLifeDamaged＋thenPay） |
| 007-2 | **足りない（P3）** | `{"id":"SD25-007-e2","kind":"magic","timing":"flash","action":{"type":"chooseActionMode","modes":[{"label":"このターンの間、スピリット/アルティメット1体をBP+3000する","actions":[{"type":"timedEffect","content":[{"type":"bp","amount":3000}],"duration":"turn","side":"both","count":1,"filter":{"kinds":["spirit","ultimate"]}}]},{"label":"相手の合体スピリットのブレイヴ1つを破壊する","actions":[{"type":"destroyBrave"}]}]}}`。JSON は既存の部品で書ける。足りないのは**使用可否**：`targetRequirement.ts` の `targetMissing` は `chooseActionMode` を判定できず null（＝使える）を返す。部品なしだと「スピリットもアルティメットもブレイヴの対象もいなければ使用できない」が通らない。選ぶのは解決時（control.ts の `requestChoice`。表の本文「使った後、解決するときに選ぶ」と同じ。表の「確かめたいこと」007-2 は使う時点と読むと書いてあり**食い違う**→相談3） | SD20-013-e1（BP+3000 の timedEffect 形そのまま）、BS14-091-e2（chooseActionMode＋destroyBrave） |
| X01-1 | 書ける | `{"id":"SD25-X01-e1","kind":"burst","event":"ownLifeDamaged","action":{"type":"if","cond":{"count":"ownLife","atMost":3},"then":{"type":"sequence","actions":[{"type":"destroy","count":1,"filter":{"maxBp":10000}},{"type":"settleDerived"},{"type":"summon","from":"burst"}]}}}`。BS14-X01-e1 と BP 値以外同じ。召喚は無償（SD25 は《1》）・置くコアは選ぶ。ライフ4以上なら破壊も召喚も無くトラッシュへ | BS14-X01-e1（完全に同形）、BS15-004-e1 |
| X01-2 | 書ける | `{"id":"SD25-X01-e2","kind":"triggered","trigger":"onBattleStart","eventTarget":"ignore","levels":[2,3],"optional":false,"action":{"type":"draw","count":1}}` | SD24-007-e4 |
| X01-3 | 書ける | `{"id":"SD25-X01-e3","kind":"fieldEvent","event":"anySpiritAttacked","levels":[3],"phase":"attack","turn":"own","ownOnly":true,"subjectFilter":{"family":"星竜"},"selfMode":"source","action":{"type":"refresh","target":"self"}}`。`subjectFilter` を書くと `matchesTarget` の既定でスピリットだけ（星竜のアルティメットのアタックでは出ない） | BS06-075-e2（ownOnly＋turn own＋refresh）、BS04-037-e2（selfMode source） |
| X02-1 | 書ける（データ） | カード直下の `summonCondition`（共通の書き方） | SD19-008 |
| X02-2 | **足りない（P4）** | `{"id":"SD25-X02-e1","kind":"triggered","trigger":"onAttack","levels":[3,4,5],"optional":false,"action":{"type":"uTrigger","count":2,"hit":[{"type":"destroy","count":1,"countCounter":"uTriggerHits","filter":{"maxBp":15000}}],"hitBonus":[{"need":2,"actions":[<X02-3 の行>]}]}}`。N 体を先に全部選んで同時に破壊するには `destroy` の `count` に N を渡す必要がある。`hit`＋`hitBonus` に destroy を2つ並べる案は、2体目の選択が1体目の待機中の個体を選べてしまい（待機状態は参照できる）、「全部選んでから同時」にならない | BS13-X01-e3（`count:1`＋`countCounter` で動的な数）、SD24-010-e2（uTrigger hit の destroy） |
| X02-3 | **足りない（P5）** | X02-2 の `hitBonus` 内：`{"need":2,"actions":[{"type":"timedEffect","content":[{"type":"symbolAdd","color":"ultimate","count":1}],"duration":"battle","target":"self"}]}`。2枚ともヒット（ガード札なし）のときだけ。ライフを減らす数は極も1つと数える（B12）ので、ブロックされなければライフ2。足りないのは `symbolAdd` が究極シンボルを足せないこと（`color` は `Color` 型で「ultimate」が入らない）。**期間**：表は「場にいる間ずっと」と読むが、期限なしのシンボル追加の既存データ（BS19-X06-e1・BS23-064-e1）はどちらも `duration:"battle"` →相談2 | BS19-X06-e1（symbolAdd color count＋battle＋target self）、SD23-008-e1（uTrigger hit の timedEffect target self） |
| X02-4 | **足りない（P6。設計の確定が要る）** | 指定する効果：`{"id":"SD25-X02-e2","kind":"triggered","trigger":"onAttack","levels":[4,5],"optional":false,"action":<P6 で確定>}`。「指定アタック」は既存の `directAttack`（LM13-01-e2：`{"type":"directAttack","constraint":{"type":"canDirectAttack","targetFilter":"any"}}`）で相手のスピリット1体を立てられる。ただし①指定だけして攻撃しない（Q19704・Q19706・Q19707）②「指定の時点で Uトリガーがヒットしていたか」を見る③指定したスピリットの破壊で相手のライフのコア1個をリザーブへ、の3つは今の `directAttack` に無い。ヒットの判定は IfCond `{"uTriggerHitting":{}}`（battle.uTriggerHitters を見る。`effectAction.ts` の IfCond に実在）を指定の時点で使える | LM13-01-e2（directAttack）、SD23-010 の BP0 の見張り（bpMinusSourceBy）は「隠れた記録」なので手本にしない |

## 足りない部品の一覧

どれも「単純な効果の組み合わせでは表せない、足りない部品1つ」。1枚専用の type は作らない（P1・P4・P5・P6 は他の弾でも使う）。

| # | 部品（種別） | 型の欄・直す場所 | 組み合わせで書けない理由 | 使う節 |
| :-- | :-- | :-- | :-- | :-- |
| P1 | 破壊の耐性（`immunityGrant` の against に "destroy"）。種別：継続効果の軸 | ①`server/src/types/effectDefContinuous.ts:353` の `against: "magic" \| "bounce"` に `"destroy"`（`sourceTypes` 省略＝相手のすべての効果。ネクサス・ブレイヴ・アルティメット・バーストを含む）。②`shared/rules/constraints.ts` の `hasImmunityAgainst`（`against` の型に "destroy" を足す）と、`hasBounceImmunity` の隣に `hasDestroyImmunity(board, ownerPid, inst, sourceType?)` を export。③`server/src/logic/destroyGate.ts` `destroyDenial`：`getCard(...).type !== "nexus"` で null を返す手前（:21）に、`cause:"effect"` かつ `actorPid` が持ち主と違うとき `hasDestroyImmunity` なら "破壊耐性" を返す枝。④`server/src/logic/removal.ts` `enterDestroyWaiting`（`const master = getCard(...)` の直後、待機に入れる前）で、`cause==="destroy"`・`context?.sourceType!==undefined`・**`context.battle===undefined`**・`context.sourcePid!==ownerPid` のとき `destroyDenial` を呼び、null でなければログして `null` を返す | `immuneToEffects` は破壊以外の操作も防ぐ。スピリット側に「破壊だけ」を防ぐ軸が無い（`destroyDenial` のスピリットは bpCompare しか見ない）。罠：バトルの破壊の `attackerContext`（`battleResolve.ts:663`）も `sourceType:"spirit"` を持つので、sourceType だけで見ると BP 比べの破壊まで止める。`battle` の有無で除くこと。消滅（deplete）・バウンス・自分の効果・コストの破壊は止めない | 002-3 |
| P2 | 強制ブロックの義務をアルティメットにも掛ける欄。種別：継続効果（期間つき）の欄 | ①`server/src/types/timedContent.ts:20` `{ type: "opponentMustBlock"; includeUltimate?: true }`。②`server/src/logic/RuleValidator.ts`：`hasMustBlockAgainst`（:1497）が返す `{source}` に `includeUltimate` を載せる。`hasLegalBlocker`（:1531）は `forcedBy` に `includeUltimate` があるとき、:1538 の「義務はスピリットにだけ」の除外を行わない。`blockDuty`（:1574）は義務の種類（アルティメットも負うか）を返し、`validateBlock` :1404 の「アルティメットで済ませて義務を逃れられない」は `includeUltimate` の義務のときは掛けない（アルティメットでブロックすれば義務を果たす）。`validateTakeLife`（:1604）は変更なし。③`timedEffect.ts:1161` は content ごと記録するので変更なし（確認のみ） | SD19 の義務は「スピリットだけ・ブロックできるスピリットがいる間はアルティメットでブロックできない」（2026-11-29 ユーザー確認）。SD25-005 は書かれているので両方が義務を負い、どちらでブロックしてもよい（part1118 の ult-only・ult-chosen）。既存の挙動はそのまま、欄があるときだけ変える | 005-3 |
| P3 | マジックの使用可否に `chooseActionMode`・`destroyBrave` を加える。種別：判定（組み合わせ方の既存器の読み取り） | `server/src/logic/magic/targetRequirement.ts` `targetMissing`：①`chooseActionMode`：各モードを `{type:"sequence",actions:m.actions}` として再帰判定し、どれか null なら null、全モードが true（対象なし）なら true を返す（モードの対象不足は「選べる」が、どれも成立しなければ使用できない）。②`destroyBrave`：相手の合体スピリット（ホストの種別がスピリット）に破壊できるブレイヴがいなければ true。判定は `actions/battleFlow.ts:1082` `destroyBraveHandler` の候補（`affectableBraves`・`targetableSpirits`）を共通の関数に出して使う（候補の集め方を二重に持たない） | 今は `chooseActionMode` も `destroyBrave` も「判定できない＝使える」（ONE_TARGET_TYPES にも個別枝にも無い）。BS14-091 は無条件に使える状態になっている | 007-2（007-1 の thenPay の後も同じ判定を通るかは `RuleValidator` の payFailures〔#312〕で確かめる） |
| P4 | 量の軸「ヒットしたUトリガーの札の数」。種別：条件・数え方の軸 | `server/src/types/effectCounter.ts:8` の `EffectCounter` に `"uTriggerHits"`。`server/src/logic/uTrigger.ts` `uTriggerStart`：`hit`／`hitBonus.actions` を列に積む時点で、`countCounter:"uTriggerHits"` を持つ action を `count: n`（n＝hit 札数）に書き換えて `countCounter` を外す。**数を action の中に入れて運ぶ**（`progress` や state は読まない。設計の3原則の3）。`EffectModules.ts:1026` 付近の `countCounter` の評価には足さない（uTrigger の外で書いたら不明なカウンタとして検査で落とす） | 既存の数え方は「置いた札のコスト」（`countCounter` の既存名）などで、ヒット札（ガード札を除く）の数を数えない。`hit`＋`hitBonus` に destroy を重ねる案は上記のとおり同時にならない | X02-2（X02-3 の need:2 は `hitBonus` の既存機能で足りる） |
| P5 | `symbolAdd` が究極シンボルを足せる。種別：継続効果の欄（期間つき） | `server/src/types/timedContent.ts:39` `color?: Color` → `Color \| "ultimate"`（`SymbolMark`）。`server/src/types/cardInstance.ts:99` `timedSymbolsAdded?: Color[]` → `SymbolMark[]`。`server/src/logic/state/continuous.ts:98` の `new Array<Color>` → `SymbolMark`。`server/src/logic/actions/timedEffect.ts:243〜247` のログ `COLOR_LABELS[c.color]` に「究極」の分岐。`shared/rules/symbols.ts:45` の `symbolsOf` は `SymbolMark[]` を返すので数える側は変更なし（色の参照は `onlyColors` が極を除く） | 究極シンボルを足す手段が無い（`Color` に ultimate が無い）。シンボルの色の参照では極を色として数えない（B6）規則は `onlyColors` が既に守る | X02-3 |
| P6 | 「指定したスピリットを破壊したとき」の効果を、指定の時点の判定つきで運ぶ部品。種別：アクション（`directAttack` の拡張）＋タイミング | **設計未確定→相談1**。手元の案は相談1に書く | 既存の「破壊後」の誘発は誰の破壊かを区別せず、指定した1体に絞れない。指定の時点のヒットの記録を、あとで読む state の欄に置くと設計の3原則の3に反する | X02-4 |

## データ側の直し（カード直下）
- SD25-005・SD25-X02：`"summonCondition":{"count":{"ownSpirits":{"color":"red"}},"atLeast":1}`（今 `validate:cards` が「アルティメットに summonCondition が無い」で2枚落とす。`validate-cards.ts:562`）
- `AWAITING_MIGRATION`（`validate-cards.ts:809`）は空なので `uTrigger` を外す作業は無い

## 数え方
| 項目 | 数 |
| :-- | --: |
| 効果節の総数（表の行） | 25 |
| 既存の部品だけで書ける | 19（うち要確認 3：002-2・004-4・005-2） |
| 足りない部品が要る | 6 節（P1〜P6。うち P6 は設計の確定待ち） |
| 足りない部品の数 | 6 |

## 相談事項（表・確定規則・既存の動きと食い違う／決めないと書けない）

1. **P6（X02-4）の設計**。決めたいこと：指定した相手のスピリットを「自分のバトル・効果で破壊したとき」に相手のライフのコア1個をリザーブへ置く効果を、どう運ぶか。手元の案2つ。**案A**（action に載せて運ぶ）：`directAttack` に `reward?: { condition?: AuraCondition; action: EffectAction }` を足す。指定の時点で `condition`（`uTriggerHitting`）を判定し、真のときだけ `battle` に「指定した個体 id＋置く効果」の1組を書き、`removal.ts` の破壊の確定（`commitPendingDestruction`）がその個体のときにだけ効果を積む。指定アタックするかは `directAttack` の確認で分ける。→ `battle` への書き込みと `removal.ts` への特例が要る（`directedTargetInstanceId` と同じ置き場だが、設計の3原則の3の「書いてから後で読む」に近い）。**案B**（`fieldEvent` に寄せる）：指定した個体に「この効果の発生源 id」の印を `CardInstance` に付け、新しい出来事 `designatedSpiritDestroyed` を `fieldEventTriggers` に足す。→ 印を消す手順が要る（SD23 の `bpMinusSourceBy` と同じ型の隠れた記録）。どちらも決める必要がある（X02 の2節に響き、テストの「指定アタックをしなくても自分の効果で破壊すれば置く」場面も出る）。**現状のテスト（part1118 の X02-4）は「指定アタックして BP で破壊」だけを見ている**ので、案A の「指定アタックの BP 勝ちの破壊」だけを先に入れる縮小もできる。どれにするかメインループで確定を。
2. **X02-3 の究極シンボルの期間**。表は「このアルティメットが場にいる間ずっと」と読む（確かめたいこと）。既存の「期限の書いてないシンボル追加」は `duration:"battle"`（BS19-X06-e1・BS23-064-e1）。表どおりにするには「場にいる間」という期間の新設が要る。本メモの JSON は先例に合わせ `battle` で書いた（part1118 のテストは1回のアタックしか見ないのでどちらでも通る）。次のアタックでも極が2つ残るか→ユーザーに確認が要る。
3. **007-2 の二択を選ぶ時点**。表の行本文は「使った後、解決するときに選ぶ」、表の「確かめたいこと」は「使う時点（コストを払う前）に選ぶと読んだ」と書き、**表の中で食い違う**。既存の `chooseActionMode` は解決時に選ぶ（control.ts:67）。確定規則の「AするB。または、CするD。」も「選ぶのは使った後の解決のとき」。JSON は解決時で書いた。使用可否（P3）は両方のモードに対象が無いときだけ使えない形（モードの対象不足は選べる）で、表と一致。
4. **表の実装欄の手本の差し替え（読みは変わらない）**。002-3 は「既存 immuneToEffects（手本 BS25-046-1）」→ 実際は P1 が要る。005-3 は「足りない部品：ブロックされたらタイミング」→ 既存の `grantTrigger onBlocked` で書けるので不要で、足りないのは P2。X02-4 の「手本 BS24-006-2・BS26-002-2」はデータに無い。表のほうの文言を直すか、IMPL のこの記述を正とするかを決めたい（読み・テストの期待値は変えない）。
5. **X01-1 の「対象がいないときの召喚」**（表の確かめたいこと）。JSON は BS14-X01-e1 と同形（`sequence`＋`settleDerived`）なので、対象がいなくても破壊の不発のあと召喚へ進む動きになる。既存の BS14-X01 と同じ。変えるなら BS14-X01 も同時に変えること。

## 実装役への注意
- 期待値テスト（part1116〜1119・`sd25red.ts`）は変更しない。落ちたら質問として報告する。
- P1 の `battle` の除外（`attackerContext` が sourceType を持つ罠）と、P2 の既存の SD19 の挙動を変えないことは、part1116（002-3）・part1118（005-3）に加えて既存の SD19 の part（強制ブロック）が戻って落ちないことで確かめる。
- 新しい部品を足したら `npm run codemap`・`validate:size`（型ファイルの大きさ）を回す。

## 相談事項の結論（メインループ。2026-11-29）
1. **P6 は案A・案B のどちらでもなく、既存の部品の組み合わせ＋小さな部品で書く**（設計の原則3：state に書いて後で読む案A は採らない）。X02-4 の action は `sequence`：
   ①指定：`directAttack` に `optional:true`（指定だけしてアタックしないを選べる。Q19704・Q19706・Q19707）を足す。指定した個体の instanceId は、続く action に**書き換えで入れて運ぶ**（手本：`server/src/logic/burst.ts` の `withEventCards` が moveCards の `onlyEventCard` を `onlyCardIds` に書き換える形）。
   ②`if {"uTriggerHitting":{}}`（指定の時点で判定）→ `timedEffect`（target self・duration `battle`）の `grantEntry` で fieldEvent `opponentSpiritDestroyed` を与える。`subjectFilter` に指定した個体の instanceId（①で書き換えて入る欄。名前は `instanceIds`）、破壊したのが自分（自分のスピリットとのバトル・自分の効果。相手の効果・コストは除く）に絞る軸、action は `lifeCrush` count 1。
   足りない部品は「directAttack の optional」「指定した個体を続く action に入れる書き換え」「subjectFilter の instanceIds」「破壊したのが自分の軸（既存に無ければ）」。BS14-033（onBattleWin → lifeCrush）はバトルだけなので、効果の破壊も拾うために fieldEvent にする。
2. X02-3 の究極シンボルは**このアタックの間だけ**（2026-11-28 ユーザー回答）。duration `battle` でよい。
3. 007-2 の二択は解決時に選び、選択肢は常に全部出す（2026-08-16 ユーザー確認・CONFIRMED_RULES §4）。P3 は「どれかのモードに対象がいれば使える」（CONFIRMED_RULES §6）。
4. 表の実装欄の訂正（005-3 は grantTrigger onBlocked、手本の差し替え）はメモどおり。
5. X01-1 は BS14-X01 と同形（対象がいなくても召喚する。2026-11-28 ユーザー回答）。
