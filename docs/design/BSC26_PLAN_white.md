# BSC26 計画：白（14枚）

対象：`data/staging/BSC26.json` のうち `data/cards/` 未収録の白単色 14 枚（全体 54 枚中、既収録 0 枚）。
全 24 節（うちバニラ 2 枚・2 節、**読み** 0 件、足りない部品 2 件：F7・F8）。

## BSC26-032 ロボット怪獣モゲラ（スピリット／白／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 032-1 | 効果記述なし（バニラ）。 | `data/staging/BSC26.json` | 効果なし（`effects: []`） | —（既存） |

## BSC26-033 ガルガル（スピリット／白／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 033-1 | Lv1･Lv2『このスピリットの破壊時』任意で自分のデッキ上から5枚オープンし（相手にも見せる）、その中のカード名に「ガルガル」を含むスピリットカード1枚をコストを支払わずに召喚できる。召喚しない、または残ったカードは破棄する。 | Q11996「はい、相手にもカードを見せてください。」／同型：`BS24-045` | `triggered`（`onDestroy`・`levels:[1,2]`・`optional:true`）→ `sequence`（`revealOpen count:5` → `moveCards from:"revealed" dest:"summon" count:1 upTo:true pick:{cardType:"spirit",nameIncludes:"ガルガル"}` → `moveCards from:"revealed" dest:"trash" count:"all"`） | —（既存） |
| 033-2 | Lv2 常在：このスピリットの色とシンボルは白であると同時に赤としても扱う（軽減はどちらか1色のみ）。 | Q11997「いいえ、軽減できるのはどちらか1つの色だけです。」／同型：`BS39-005-e2` | `colorAs`（`levels:[2]`・`colors:["red"]`） | —（既存） |

## BSC26-034 サイボーグ怪獣メカゴジラ（スピリット／白／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 034-1 | Lv1･Lv2･Lv3『相手のアタックステップ開始時』任意で相手のスピリット1体を指定できる。そのスピリットは、このステップの最初に可能ならアタックする。 | 同型：`BS08-035`（`timedEffect` `duration:"firstAttack"` `mustAttack`） | `step`（`phase:"attack"`・`turn:"opponent"`・`timing:"enter"`・`levels:[1,2,3]`・`optional:true`）→ `timedEffect side:"opponent" count:1 duration:"firstAttack" content:[{type:"mustAttack"}]` | —（既存） |
| 034-2 | Lv2･Lv3 常在：このスピリットに `[ソウルコア]` が置かれている間、カード名に「メカゴジラ」か「3式機龍」を含む自分のスピリットすべてをBP+5000する。 | 同型：`BS31-045` | `aura`（`levels:[2,3]`・`target:"ownAll"`・`condition:{selfHasSoulCore:true}`・`filter:{nameContains:["メカゴジラ","3式機龍"]}`・`bp:5000`） | —（既存） |

## BSC26-035 92式メーサー戦車（スピリット／白／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 035-1 | Lv1･Lv2『このスピリットのアタック時』このスピリットのコスト以下の相手のスピリット1体を手札に戻す。 | 同型：`BS24-043` | `triggered`（`onAttack`・`levels:[1,2]`）→ `return to:"hand" count:1 filter:{maxCostAsSelf:true}` | —（既存） |

## BSC26-036 にせゴジラ（スピリット／白／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 036-1 | 常在（場・手札・デッキ・トラッシュすべて）：このスピリット/スピリットカードは `[メカゴジラ]` としても扱う。 | 同型：`BSC19-014-e1` | `nameAsGrant`（`levels:null`・`target:"self"`・`nameIncludes:"メカゴジラ"`・`selfInZones:true`） | —（既存） |
| 036-2 | Lv1･Lv2『相手によるこのスピリットの消滅/破壊時』任意で自分のデッキ上から3枚オープンし（相手にも見せる）、その中の「メカゴジラ」か「3式機龍」を含むスピリットカード1枚を手札に加え、残りは破棄する。 | Q11998「はい、相手にもカードを見せてください。」／同型：`BSC19-046` | `triggered`（`onDestroyOrVanishByOpponent`・`levels:[1,2]`・`optional:true`）→ `sequence`（`revealOpen count:3` → `moveCards from:"revealed" dest:"hand" count:1 pick:{cardType:"spirit",nameIncludes:["メカゴジラ","3式機龍"]}` → `moveCards from:"revealed" dest:"trash" count:"all"`） | —（既存） |

## BSC26-037 スーパーXII（スピリット／白／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 037-1 | Lv1･Lv2【超装甲：赤/紫】このスピリットは、相手の赤/紫のスピリット/アルティメット/ネクサス/マジックの効果を受けない。 | 同型：`BS28-039` | `keyword`（`keyword:"choSoko"`・`levels:[1,2]`・`colors:["red","purple"]`） | —（既存） |
| 037-2 | Lv2『このスピリットのアタック時』任意で相手のバースト1つを破棄できる。そうしたとき、相手のスピリット1体を手札に戻す。 | `CONFIRMED_RULES.md` 15行（「そうしたとき」）／同型：`BS18-043` | `triggered`（`onAttack`・`levels:[2]`・`optional:true`）→ `pay cost:{type:"discardOpponentBurst"} then:{type:"return",to:"hand",count:1}` | —（既存） |

## BSC26-038 特殊戦闘機グリフォン（スピリット／白／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 038-1 | 効果記述なし（バニラ）。 | `data/staging/BSC26.json` | 効果なし（`effects: []`） | —（既存） |

## BSC26-039 ガルガルII（スピリット／白／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 039-1 | Lv1･Lv2『このスピリットのアタック/ブロック時』コスト5以下の相手のスピリット1体を手札に戻す。このスピリットの `[ソウルコア]` を自分のトラッシュに置くことをコストに、さらにこのスピリットは回復する。 | `CONFIRMED_RULES.md` 15・22行（「〜することで」＝任意コスト、バウンス成否と独立）／同型：`BS31-046` | `triggered`（`onAttack`＋`onBlock`・`levels:[1,2]`）→ `sequence`（`return to:"hand" count:1 filter:{cost:{max:5}}` → `pay cost:{type:"removeCores",target:"self",from:["spirit"],to:"trash",soulCoreOnly:true,count:1} then:{type:"refresh",target:"self"}`） | —（既存） |
| 039-2 | Lv2 常在：このスピリットの色とシンボルは白であると同時に赤としても扱う（軽減はどちらか1色のみ）。 | Q11999「いいえ、軽減できるのはどちらか1つの色だけです。」／同型：`BS39-005-e2` | `colorAs`（`levels:[2]`・`colors:["red"]`） | —（既存） |

## BSC26-040 MOGERAII-SRF（スピリット／白／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 040-1 | Lv1･Lv2･Lv3【超装甲：赤/緑/青】 | Q12000（汎用編：超装甲参照）／同型：`BS28-039` | `keyword`（`keyword:"choSoko"`・`levels:[1,2,3]`・`colors:["red","green","blue"]`） | —（既存） |
| 040-2 | Lv1･Lv2･Lv3『このスピリットのブロック時』期間指定のない常時効果：このスピリットがブロックしている間、このスピリットをBP+5000する。 | `CONFIRMED_RULES.md`（『ブロック時』の期間なしBP+は常時効果 `aura`＋`heading`）／同型：`BS01-075` | `aura`（`levels:[1,2,3]`・`target:"self"`・`heading:"onBlock"`・`filter:{blocking:true}`・`bp:5000`） | —（既存） |
| 040-3 | Lv2･Lv3『相手のアタックステップ』このスピリットは疲労状態でブロックできる。 | 同型：`BS01-077` | `constraint`（`levels:[2,3]`・`phase:"attack"`・`turn:"opponent"`・`constraint:{type:"canBlockWhileRested"}`） | —（既存） |

## BSC26-041 対G特殊兵器3式機龍（暴走）（スピリット／白／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 041-1 | Lv1･Lv2･Lv3『お互いのアタックステップ』このスピリットは可能なら必ずアタック/ブロックする（アタック順は自由、ブロック可能なときにブロックしない選択は不可）。 | Q12001（汎用編）／Q12002「はい、アタックする順番は何番目でもかまいません。」／Q12003「はい、かまいません。ただし、このスピリットがブロックできる場合、ブロックしないことは選択できません。」／同型（アタック強制）：`BS01-018`・（期間つきブロック強制）：`26RSD03-007` | 足りない部品：F7 `ConstraintDef` に `{ type: "mustBlock" }` を追加（アタック側は既存の `{ type: "mustAttack" }` と併用）。`timedContent` には `{ type: "mustBlock" }` があるが常在制約 `ConstraintDef` に無く、`sequence`/`if`/`chooseActionMode` 等のアクションではブロック宣言の検証（ライフ受け拒否）を強制できないため。 | 動く：相手アタック時にこのスピリットがブロック可能ならライフ受けを拒否し、他の回復スピリットでブロックは可（Q12003）。動かない：疲労状態やブロック不可制約があるときはライフ受けできる。 |
| 041-2 | Lv2･Lv3『このスピリットのアタック時』このスピリットのBP以下の相手のスピリットすべてを手札に戻す。 | 同型：`BS24-048` | `triggered`（`onAttack`・`levels:[2,3]`）→ `return to:"hand" all:true filter:{maxBpAsSelf:true}` | —（既存） |

## BSC26-042 対G特殊兵器3式機龍〈改〉（スピリット／白／コスト9）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 042-1 | フラッシュ『相手のアタックステップ』手札にあるこのスピリットカードは、カード名に「ゴジラ」を含む自分か相手のスピリットがいるとき、コストを支払わずに召喚できる。 | 同型（無償フラッシュ召喚）：`BS35-033` | 足りない部品：F8 `FlashSummonCounter` に `{ anySpirits: ResolvedTargetFilter }` を追加。現行 `FlashSummonCounter` は `{ ownSpirits }` のみで相手側の「ゴジラ」を数えられず、フラッシュ召喚可否は `Board` 上で静的評価するため `if`/`sequence` 等のアクションでは代替できないため。 | 動く：相手のアタックステップのフラッシュで自分か相手の場に「ゴジラ」がいれば手札から無償召喚できる。動かない：自分のターンやメインステップ、または両陣営に「ゴジラ」がいないときは召喚できない。 |
| 042-2 | Lv2『このスピリットのブロック時』BPを比べ相手のスピリットだけを破壊したとき、このスピリットを回復させる。 | 同型：`BS04-044` | `battleWon`（`levels:[2]`・`role:"blocker"`）→ `refresh target:"self"` | —（既存） |

## BSC26-046 メカキングギドラ頭部残骸（ネクサス／白／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 046-1 | Lv1･Lv2『相手のアタックステップ』自分の白のスピリットすべてをBP+3000する。 | 同型：`BS01-116` | `aura`（`levels:[1,2]`・`target:"ownAll"`・`phaseTurn:{phase:"attack",turn:"opponent"}`・`filter:{color:"white"}`・`bp:3000`） | —（既存） |
| 046-2 | Lv2『自分のエンドステップ』カード名に「メカゴジラ」か「3式機龍」か「メカキングギドラ」を含む自分のスピリットすべてを回復させる。 | 同型：`BS04-082` | `step`（`phase:"end"`・`turn:"own"`・`timing:"enter"`・`levels:[2]`）→ `refresh all:true filter:{nameContains:["メカゴジラ","3式機龍","メカキングギドラ"]}` | —（既存） |

## BSC26-049 レーザー引力光線（マジック／白／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 049-1 | フラッシュ：相手のスピリット1体を手札に戻す。コストの支払いに `[ソウルコア]` を使用していたら、さらにカード名に「ギドラ」を含む自分のスピリット1体を回復させる。 | `CONFIRMED_RULES.md` 15行（「さらに」）／同型：`BS31-101` | `magic`（`timing:"flash"`）→ `sequence`（`return to:"hand" count:1` → `if cond:{paidWithSoulCore:true} then:refresh count:1 filter:{nameContains:"ギドラ"}`） | —（既存） |

## BSC26-X04 対G兵器スーパーメカゴジラ（スピリット／白／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X04-1 | 【バースト：相手による自分のスピリット消滅/破壊後】自分のデッキ上から3枚オープンし（相手にも見せる）、その中の「メカゴジラ」か「3式機龍」を含むスピリットカードをコストを支払わずに好きなだけ召喚する。残りは破棄する。この効果発揮後、このカードをコストを支払わずに召喚する。 | Q12012（汎用編）／Q12013「はい、相手にもカードを見せてください。」／同型：`BS28-034`（`from:"revealed"` 複数無償召喚） | `burst`（`event:"ownSpiritDestroyedOrVanishByOpponent"`）→ `sequence`（`revealOpen count:3` → `moveCards from:"revealed" dest:"summon" count:"all" upTo:true pick:{cardType:"spirit",nameIncludes:["メカゴジラ","3式機龍"]}` → `moveCards from:"revealed" dest:"trash" count:"all"` → `summonSelf`） | —（既存） |
| X04-2 | Lv2『自分のアタックステップ』`[ソウルコア]` が置かれている自分の白のスピリットは、相手のスピリットからブロックされない。 | 同型：`BS31-047` | `constraintGrant`（`levels:[2]`・`target:"ownAll"`・`phaseTurn:{phase:"attack",turn:"own"}`・`filter:{color:"white",hasSoulCore:true}`・`constraint:{type:"unblockableBy",filter:{kinds:["spirit"]}}`） | —（既存） |
