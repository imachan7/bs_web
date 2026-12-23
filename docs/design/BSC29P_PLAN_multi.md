# BSC29P 処理順の表（多色・11枚）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の多色カード 11 枚（全 58 枚のうち多色 11 枚・19 節）。

- 根拠の `Q番号` は `docs/design/{BSC29,LM16,P16}_QA.md` からの原文引用。
- 根拠の `CONFIRMED_RULES.md` は行番号で示す。
- 既存の部品だけで書ける節のテスト欄は `—（既存）`。

## BSC29-007 アイツのカード（ネクサス／赤・紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-007-1 | Lv1・Lv2『自分のメインステップ』。カード名に「ヴルム」を含む自分のスピリットが召喚されたとき、自分はデッキから2枚ドローできる（任意）。カードの色は手札・トラッシュでも赤/紫の2色、シンボルは赤1・紫1。 | Q23635「いいえ、赤であると同時に紫としても扱います。」・Q23636「はい、手札やトラッシュにあるときも2色のネクサスカードになります。」・Q23637「いいえ、できません。赤のシンボル1つと紫のシンボル1つです。」。先例 `BS30-029-e1`（`fieldEvent` `ownSpiritSummoned` `phase:"main"` `turn:"own"`） | `fieldEvent` `event:"ownSpiritSummoned"`, `levels:[1,2]`, `phase:"main"`, `turn:"own"`, `optional:true`, `subjectFilter:{nameContains:"ヴルム"}`, `action:{type:"draw", count:2}` | —（既存） |
| BSC29-007-2 | Lv2『自分のドローステップ』。通常のドローをするかわりに、自分のデッキを上から3枚オープンできる（相手にも見せる）。その中のカード1枚を手札に加え、残ったカードは好きな順番でデッキの上に戻す（このネクサスが2つあってもどちらか1つのみ発揮）。 | Q23638「いいえ、できません。このネクサスが2つあっても、どちらか1つの効果しか発揮しません。」・Q23639「はい、相手にもカードを見せてください。」。先例 `SD03-015-e1`（`revealOpen`＋`moveCards` `dest:"hand"`＋`dest:"deckTop"`）・`BSC29-011-1`（`skipDrawStep`） | `step` `step:"draw"`, `turn:"own"`, `levels:[2]`, `beforeStepAction:true`, `optional:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"skipDrawStep"},{type:"revealOpen", count:3},{type:"moveCards", from:"revealed", count:1, dest:"hand"},{type:"moveCards", from:"revealed", count:"all", dest:"deckTop"}]}` | —（既存） |

## BSC29-009 光と闇の聖剣（ネクサス／紫・白／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-009-1 | Lv1・Lv2。相手のスピリットが合体したとき（ブレイヴを直接合体して召喚したときも含む）、その合体スピリットを疲労させる（強制）。カードの色は手札・トラッシュでも紫/白の2色、シンボルは紫1・白1。 | Q23640「いいえ、紫であると同時に白としても扱います。」・Q23641「はい、手札やトラッシュにあるときも2色のネクサスカードになります。」・Q23642「いいえ、できません。紫のシンボル1つと白のシンボル1つです。」・Q23643「はい、疲労します。」。先例 `BS11-064-e1`（`fieldEvent` `anySpiritCombined` `subjectSide:"opponent"` `exhaust` `target:"self"`） | `fieldEvent` `event:"anySpiritCombined"`, `levels:[1,2]`, `subjectSide:"opponent"`, `action:{type:"exhaust", target:"self", count:1}` | —（既存） |
| BSC29-009-2 | Lv2。自分の合体スピリットが相手によって破壊されたとき、破壊されたスピリットを分離し、そのスピリットだけを手札に戻す（強制。分離したブレイヴはコア0個で、維持コアが要るものは消滅し、0個でよい異魔神は残る）。 | 同じ文の BS38-RV025-e1。CONFIRMED_RULES.md 228行「効果による分離はコア不要で、分離したブレイヴはコア0個のため消滅する」 | `reviveOnDestroy` `levels:[2]`, `scope:"ownAll"`, `filter:{combined:true}`, `when:{byOpponent:true}`, `revived:{toHand:true, braveStay:"refreshed"}`。足りない部品なし（コア0個の普通のブレイヴが消滅することを場面で確かめる） | 動く：スピリットだけ手札に戻る。普通のブレイヴは消滅し、異魔神は残る／動かない：合体していないスピリット、自分の効果による破壊 |

## BSC29-013 究極の力（ネクサス／赤・紫・緑・白・黄・青／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-013-1 | Lv1・Lv2『相手のアタックステップ』。相手によって自分のライフが減ったとき、自分のデッキを上から1枚オープンできる（相手にも見せる）。そのカードがアルティメットカードのとき手札に加え、他のカードのときは破棄する。カードの色は手札・トラッシュでも6色、シンボルは究極シンボル1つ。 | Q23647「赤/紫/緑/白/黄/青のネクサスです。」・Q23648「はい、手札やトラッシュにあるときも6色のネクサスカードとして扱います。」・Q23649「いいえ、違います。このネクサスのシンボルは究極シンボルです。」・Q23650「はい、相手にもカードを見せてください。」。先例 `BS39-060-e1`（`fieldEvent` `ownLifeDamaged` `revealOpen`＋`moveCards`） | `fieldEvent` `event:"ownLifeDamaged"`, `levels:[1,2]`, `phase:"attack"`, `turn:"opponent"`, `optional:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:1},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"ultimate"}},{type:"moveCards", from:"revealed", count:"all", dest:"trash"}]}` | —（既存） |
| BSC29-013-2 | Lv2『自分のアタックステップ』。自分のアルティメットがアタックしたとき、BP5000以下の相手のスピリット1体を破壊する（強制）。 | 先例 `BS39-007-e3`（`fieldEvent` `anySpiritAttacked` `subjectFilter:{kinds:["ultimate"]}`） | `fieldEvent` `event:"anySpiritAttacked"`, `levels:[2]`, `phase:"attack"`, `turn:"own"`, `ownOnly:true`, `subjectFilter:{kinds:["ultimate"]}`, `action:{type:"destroy", count:1, filter:{maxBp:5000}}` | —（既存） |

## BSC29-019 大切なもの（マジック／赤・紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-019-1 | メイン：①自分はデッキから2枚ドローする、または②自分のトラッシュにあるコスト3以下のスピリットカード1枚をコストを支払わずに召喚する（召喚時効果も発揮）、のいずれかを選んで実行する。 | 先例 `BS10-098-e1`（`chooseActionMode`）・`BS14-097-e2`（`moveCards` `from:"trash"` `dest:"summon"` `pay:"free"`） | `magic` `timing:"main"`, `action:{type:"chooseActionMode", modes:[{label:"デッキから2枚ドロー", actions:[{type:"draw", count:2}]},{label:"トラッシュのコスト3以下のスピリットを召喚", actions:[{type:"moveCards", from:"trash", dest:"summon", pay:"free", count:1, pick:{cardType:"spirit", cost:{max:3}}}]}]}` | —（既存） |
| BSC29-019-2 | フラッシュ：このターンの間、自分または相手のスピリット1体をBP+3000する。 | 先例 `BS01-117-e2` | `magic` `timing:"flash"`, `action:{type:"timedEffect", duration:"turn", side:"both", count:1, content:[{type:"bp", amount:3000}]}` | —（既存） |

## BSC29-025 ホワイトリターン（マジック／白・緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-025-1 | フラッシュ：①相手のスピリット1体を手札に戻す、または②相手のスピリット1体を疲労させる、のいずれかを選んで実行する。その後、自分のカード名完全一致「終焉の騎神ラグナ・ロック」がいるとき、自分のスピリットすべてを回復し、同時に相手のスピリットすべてを疲労させる（「その後」は順次、「し、」は同時）。 | CONFIRMED_RULES.md 105行・123行（「し、」は同時、「その後」は順次）。完全一致は `BSC29-028` Q29708 と同形。先例 `BS10-098-e1`（`chooseActionMode`）・`BS32-076-e1`（`sequence`） | `magic` `timing:"flash"`, `action:{type:"sequence", actions:[{type:"chooseActionMode", modes:[{label:"相手のスピリット1体を手札に戻す", actions:[{type:"return", to:"hand", count:1}]},{label:"相手のスピリット1体を疲労させる", actions:[{type:"exhaust", count:1}]}]},{type:"if", cond:{count:{ownSpirits:{nameIs:"終焉の騎神ラグナ・ロック"}}, atLeast:1}, then:{type:"simultaneous", actions:[{type:"refresh", all:true},{type:"exhaust", all:true}]}}]}` | —（既存） |

## BSC29-029 お告げ（マジック／赤・紫・緑・白・黄・青／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-029-1 | メイン：自分のデッキを上から5枚オープンする（相手にも見せる）。その中のカード名に「十二神皇」と入ったスピリットカード1枚を手札に加え、残ったカードは好きな順番でデッキの下に戻す。 | Q26208「はい、相手にもカードを見せてください。」。先例 `BS34-072-e2`・`BSC19-007-e1`（`revealOpen`＋`moveCards` `dest:"hand"`＋`dest:"deckBottom"`） | `magic` `timing:"main"`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:5},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"spirit", nameIncludes:"十二神皇"}},{type:"moveCards", from:"revealed", count:"all", dest:"deckBottom"}]}` | —（既存） |
| BSC29-029-2 | フラッシュ：このターンの間、自分または相手のスピリット1体をBP+2000する。 | 先例 `BS01-117-e2` | `magic` `timing:"flash"`, `action:{type:"timedEffect", duration:"turn", side:"both", count:1, content:[{type:"bp", amount:2000}]}` | —（既存） |

## BSC29-030 ・・・（マジック／赤・紫・緑・白・黄・青／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-030-1 | フラッシュ：お互いのスピリット/アルティメットすべてを同時に疲労させる。 | 先例 `P14-20-e1`（`exhaust` `all:true` `anySide:true`）・`SD31-015-e2`（`filter:{kinds:["spirit","ultimate"]}`） | `magic` `timing:"flash"`, `action:{type:"exhaust", all:true, anySide:true, filter:{kinds:["spirit","ultimate"]}}` | —（既存） |

## LM16-05 バトルスピリッツ ダブルドライブ（ネクサス／赤・緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-05-1 | Lv1・Lv2。系統：「神皇」/「十冠」を持つ自分のスピリットが召喚されたとき、自分はデッキから1枚ドローする（同名ネクサスが複数あってもターンに1回のみ）。カードの色は手札・トラッシュでも赤/緑の2色。 | Q24467「赤/緑のネクサスです。」・Q24468「はい、手札やトラッシュにあるときも2色のネクサスカードとして扱います。」・Q24469「いいえ、1枚しかドローできません。2枚同じカードがあっても、「この効果はターンに1回しか使えない」と書かれた効果はターンに1回しか使えません。」。先例 `BS21-012-e1`（`fieldEvent` `ownSpiritSummoned` `oncePerTurn:true` `onceScope:"name"`） | `fieldEvent` `event:"ownSpiritSummoned"`, `levels:[1,2]`, `subjectFilter:{family:["神皇","十冠"]}`, `oncePerTurn:true`, `onceScope:"name"`, `action:{type:"draw", count:1}` | —（既存） |
| LM16-05-2 | 【封印時】Lv2『相手のアタックステップ』。自分のライフが減ったとき、減ったライフのコア1個につき、ボイドからコア1個を自分のスピリットに置く。 | 先例 `BSC19-022-e1`（`fieldEvent` `ownLifeDamaged`）・`effectCounter.ts` 124行（`lifeReducedThisEvent`） | `fieldEvent` `event:"ownLifeDamaged"`, `levels:[2]`, `phase:"attack"`, `turn:"opponent"`, `condition:{soulCoreIn:{whose:"own", zone:"life"}}`, `action:{type:"placeCores", from:"void", to:"spirit", count:1, countCounter:"lifeReducedThisEvent"}`。足りない部品：**F5** `withLifeReducedCount`（`eventCards.ts`）の対象を `draw` 限定から `countCounter:"lifeReducedThisEvent"` を持つアクション全般（`placeCores` 等）へ拡張。既存の `withLifeReducedCount` は `a.type === "draw"` のみ書き換えており、`placeCores` に渡しても 0 になるため `sequence`／`if` 等では減ったライフ数ぶんのコア配置を書けない。 | 動く：封印時に相手のアタックでライフが2減ったときボイドからコア2個を自分のスピリットに置く／動かない：ソウルコアがライフにないとき、または自分のターンでは発揮しない |

## LM16-06 お正月だよ！ バトルスピリッツ（ネクサス／赤・紫・緑・白・黄・青／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-06-1 | Lv1・Lv2。自分の合体スピリットすべてに【超装甲：紫/青】（相手の紫/青のスピリット/アルティメット/ネクサス/マジックの効果を受けない）を与える。カードの色は手札・トラッシュでも6色、シンボルは白のシンボル1つ。 | Q24470「赤/紫/緑/白/黄/青のネクサスです。」・Q24471「はい、手札やトラッシュにあるときも6色のネクサスカードとして扱います。」・Q24472「いいえ、違います。このネクサスのシンボルは白のシンボルです。」・Q24473（【超装甲】編参照）。CONFIRMED_RULES.md 262行。先例 `BS35-079-e2`（`keywordGrant` `keyword:"superArmor"` `combinedFilter:true` `colors:["purple","blue"]`） | `keywordGrant` `levels:[1,2]`, `keyword:"superArmor"`, `target:"ownAll"`, `combinedFilter:true`, `colors:["purple","blue"]` | —（既存） |
| LM16-06-2 | Lv2『自分のエンドステップ』。自分の合体スピリット1体を回復させる。 | 先例 `BSC05-018-e2`（`step` `step:"end"` `turn:"own"` `refresh` `filter:{combined:true}`） | `step` `step:"end"`, `turn:"own"`, `levels:[2]`, `action:{type:"refresh", count:1, filter:{combined:true}}` | —（既存） |

## LM16-09 ファイア＆ウィンド（マジック／赤・緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-09-1 | フラッシュ：①BP5000以下の相手のスピリット/アルティメット1体を破壊する、または②相手のスピリット/アルティメット1体を疲労させる、のいずれかを選んで実行する。 | 先例 `BS39-RV040-e2`（`chooseActionMode`） | `magic` `timing:"flash"`, `action:{type:"chooseActionMode", modes:[{label:"BP5000以下の相手スピリット/アルティメット1体を破壊", actions:[{type:"destroy", count:1, filter:{kinds:["spirit","ultimate"], maxBp:5000}}]},{label:"相手のスピリット/アルティメット1体を疲労", actions:[{type:"exhaust", count:1, filter:{kinds:["spirit","ultimate"]}}]}]}` | —（既存） |

## P16-27 W勇者の大冒険！（マジック／赤・紫・緑・白・黄・青／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| P16-27-1 | メイン：自分の手札にあるカード名に「十二神皇」を含むスピリットカード1枚を、コストを支払わずに召喚できる（任意）。さらに、この効果でカード名に「十二神皇エグゼシード」を含むスピリットを召喚したとき、自分の手札にあるカード名に「十二神皇ゲイル・フェニックス」を含むスピリットカード1枚を、コストを支払わずに召喚できる（任意）。カードの色は手札・トラッシュでも6色。 | Q26741「赤/紫/緑/白/黄/青のマジックです。」・Q26742「はい、手札や「トラッシュ」にあるときも6色のマジックカードになります。」。先例 `moveCards.ts` 492行（`recordMoved`）・`ifCond.ts` 28行（`last: CardPick`） | `magic` `timing:"main"`, `action:{type:"sequence", actions:[{type:"moveCards", from:"hand", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"spirit", nameIncludes:"十二神皇"}},{type:"if", cond:{last:{cardType:"spirit", nameIncludes:"十二神皇エグゼシード"}}, then:{type:"moveCards", from:"hand", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"spirit", nameIncludes:"十二神皇ゲイル・フェニックス"}}}]}` | —（既存） |
| P16-27-2 | フラッシュ：このターンの間、自分または相手のスピリット1体をBP+3000する。 | 先例 `BS01-117-e2` | `magic` `timing:"flash"`, `action:{type:"timedEffect", duration:"turn", side:"both", count:1, content:[{type:"bp", amount:3000}]}` | —（既存） |
