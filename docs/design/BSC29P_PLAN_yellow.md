# BSC29P 処理順の表（黄・15枚）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の黄単色カード 15 枚（全 58 枚のうち黄 15 枚・26 節）。

- 根拠の `Q番号` は `docs/design/{BSC29,LM16,PB16}_QA.md` からの原文引用。
- 根拠の `CONFIRMED_RULES.md` は行番号で示す。
- 既存の部品だけで書ける節のテスト欄は `—（既存）`。
- `LM16-D01`〜`LM16-D05`・`PB16-D01`〜`PB16-D05` の行番号は点検ツールの正規表現（`[A-Z]+\d+-\d+`）に合わせて `D01-1`〜`D05-1` とする。

## BSC29-002 庚申師オンコット・マーリン（スピリット／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-002-1 | メイン【アクセル：コスト4(黄2)】（手札から使用）：自分のデッキを上から3枚オープンできる。その中の系統：「異魔神」を持つブレイヴカード1枚と系統：「神皇」/「十冠」を持つスピリットカード1枚を手札に加え、残ったカードは破棄する。この効果発揮後、このカードはオープンして手元に置く。 | Q12099（【アクセル】編参照）・Q12100「はい、相手にもカードを見せてください。」。先例 `BS39-RV007-e1`・`BS39-030-e1` | `handActivated` `timing:"main"`, `cost:{pay:4, reduction:["yellow","yellow"]}`, `asSpiritEffect:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:3, optional:true},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"brave", family:"異魔神"}},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"spirit", family:["神皇","十冠"]}},{type:"moveCards", from:"revealed", count:"all", dest:"trash"},{type:"settleDerived"},{type:"redirectUsedMagic", to:"tegamoto"}]}` | —（既存） |
| BSC29-002-2 | Lv1・Lv2・Lv3『このスピリットの召喚時』。手元から召喚したとき、自分の手札にある系統：「異魔神」を持つブレイヴカード1枚を、コストを支払わずに召喚できる（召喚したブレイヴの召喚時効果も発揮。手札から召喚時は不発で召喚時バーストも発動不可）。 | Q12101「はい、発揮されます。」・Q12102「いいえ、発動できません。」。先例 `ifCond.ts` 28行（`selfSummonedFrom:"tegamoto"`） | `triggered` `trigger:"onSummon"`, `levels:[1,2,3]`, `optional:true`, `condition:{selfSummonedFrom:"tegamoto"}`, `action:{type:"summon", from:"hand", bravesOnly:true, familyFilter:"異魔神", declinable:true}` | —（既存） |

## BSC29-012 バトルウサギー先生のバトスピ講座！（ネクサス／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-012-1 | Lv1・Lv2『自分のドローステップ』。ステップ開始時、自分の手札にある黄のスピリットカード1枚を破棄することで、このドローステップのドロー枚数を+1枚する（このネクサスが2つあり2枚破棄すれば+2枚）。 | Q23646「はい、できます。」。先例 `BS11-065-e1`（`step` `step:"draw"` `turn:"own"` `beforeStepAction:true` `pay` `discard`→`drawStepBonus`） | `step` `step:"draw"`, `turn:"own"`, `levels:[1,2]`, `beforeStepAction:true`, `optional:true`, `action:{type:"pay", cost:{type:"discard", from:"hand", count:1, pick:{cardType:"spirit", color:"yellow"}}, then:{type:"drawStepBonus", amount:1}}` | —（既存） |
| BSC29-012-2 | Lv2『自分のアタックステップ』。自分の黄のスピリットが相手によって破壊されたとき、自分の手札にあるマジックカード1枚を破棄することで、破壊されたスピリット1体を疲労状態で自分のフィールドに残す（任意）。 | CONFIRMED_RULES.md 26行。先例 `effectDefTrigger.ts` 600–602行（`reviveOnDestroy` `cost:{handDiscardOne:true, handDiscardCardType:"magic"}`） | `reviveOnDestroy` `levels:[2]`, `scope:"ownAll"`, `filter:{color:"yellow"}`, `when:{byOpponent:true}`, `phaseTurn:{phase:"attack", turn:"own"}`, `cost:{handDiscardOne:true, handDiscardCardType:"magic"}`, `revived:{rested:true}`, `optional:true` | —（既存） |

## BSC29-026 減点（マジック／黄／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-026-1 | フラッシュ：このターンの間、相手のスピリット/アルティメット1体をBP-2000する。この効果でBP0になったスピリット/アルティメットを手札に戻す（すでにBP0だったものは戻さない）。 | CONFIRMED_RULES.md 45行（新しくBP0になったものが対象）。先例 `BSC28-041-e1`（`bpDown` `amount:2000` `onZero:"hand"`） | `magic` `timing:"flash"`, `action:{type:"bpDown", count:1, amount:2000, filter:{kinds:["spirit","ultimate"]}, onZero:"hand"}` | —（既存） |

## BSC29-027 イエローホールド（マジック／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-027-1 | 手札/手元にあるこのカード自身の効果：カード名に「天使長」と入っている自分のスピリットがいる間、手札/手元にあるこのマジックカードのコストを3として扱う（軽減シンボルは適用しない `costMod mode:"set"` の通常規則）。 | 先例 `effectDefCost.ts` 189–197行（`costMod` `mode:"set"` `scope:"self"` `condition:{ownFieldNameAtLeast:{nameContains:"天使長", count:1}}`） | `costMod` `mode:"set"`, `levels:null`, `scope:"self"`, `setTo:3`, `zones:["hand","tegamoto"]`, `condition:{ownFieldNameAtLeast:{nameContains:"天使長", count:1}}`。足りない部品：**F4** `costMod`（`mode:"set"`）の `zones` に `"tegamoto"` を追加。既存の `costMod`（`mode:"set"`）の `zones` は `"hand" | "deck" | "trash"` しか持たず、手元にあるカードのコスト置換を `if` 等の組み合わせではコスト計算に渡せないため。 | 動く：「天使長」スピリットがいる間、手札と手元の両方からこのマジックをコスト3として扱える／動かない：「天使長」がいなければコスト5のままで、トラッシュではコスト5のまま |
| BSC29-027-2 | フラッシュ：相手のスピリット/アルティメット1体を指定し、このターンの間、そのスピリット/アルティメットはアタックとブロックができない。 | 先例 `BS24-109-e1`（`timedEffect` `duration:"turn"` `side:"opponent"` `filter:{kinds:["spirit","ultimate"]}` `content:[{type:"cantAttack"},{type:"cantBlock"}]`） | `magic` `timing:"flash"`, `action:{type:"timedEffect", duration:"turn", side:"opponent", count:1, filter:{kinds:["spirit","ultimate"]}, content:[{type:"cantAttack"},{type:"cantBlock"}]}` | —（既存） |

## LM16-07 茂上家の休日（ネクサス／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-07-1 | Lv1・Lv2『このネクサスの配置時』。自分のライフが5以下のとき、ボイドからコア1個ずつを自分のリザーブと相手のリザーブに置く。 | 先例 `effectAction.ts` 68行（`placeCores` `from:"void"` `to:"reserve"`） | `triggered` `trigger:"onDeploy"`, `levels:[1,2]`, `optional:false`, `condition:{ownLifeAtMost:5}`, `action:{type:"placeCores", from:"void", to:"reserve", side:"both", count:1}`。足りない部品：**F6** `placeCores` に `side?: "own" | "opponent" | "both"`（ボイドから相手リザーブ／両者リザーブへの配置）を追加。既存の `placeCores`（`to:"reserve"`）は常に自分のリザーブにしか置けず、相手リザーブへボイドからコアを置く処理を `sequence`／`moveCards` 等の組み合わせで書けないため。 | 動く：配置時に自分のライフが5以下なら自分と相手のリザーブにボイドからコア1個ずつ置く／動かない：自分のライフが6以上なら置かない |
| LM16-07-2 | Lv2。自分のスピリットすべてをBP+2000する。 | 先例 `BS01-109-e2`（`aura` `bp` `target:"ownAll"` `amount:2000`） | `aura` `levels:[2]`, `aura:{type:"bp", target:"ownAll", amount:2000}` | —（既存） |

## LM16-D01 ［聖剣の乙女］レイ・オーバ（スピリット／黄／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D01-1 | Lv1・Lv2・Lv3『自分のアタックステップ』。【シャイニーハーツ】か【セイクリッドソーズ】を持つ自分のスピリットすべてに、BP10000以下の相手のスピリットからブロックされない効果を与える。 | 先例 `BSC16-039-e1`（`constraintGrant` `unblockable` `from:{maxBp:10000}`） | `constraintGrant` `levels:[1,2,3]`, `phase:"attack"`, `turn:"own"`, `target:"ownAll"`, `filter:{team:["シャイニーハーツ","セイクリッドソーズ"]}`, `constraint:{type:"unblockable", from:{maxBp:10000}, opponentOnly:true}` | —（既存） |
| D01-2 | Lv2・Lv3『このスピリットのアタック時』。カード名の異なる【セイクリッドソーズ】を持つ自分のスピリットが5体以上いるとき、相手のスピリット5体（5体未満ならいるだけ）を選んで同時にデッキの下に戻す。 | CONFIRMED_RULES.md 40行（複数対象は全部選んでから同時適用）。先例 `effectCounter.ts` 95行（`ownDistinctNameSpirits`） | `triggered` `trigger:"onAttack"`, `levels:[2,3]`, `optional:false`, `action:{type:"if", cond:{count:{ownDistinctNameSpirits:{team:"セイクリッドソーズ"}}, atLeast:5}, then:{type:"return", to:"deckBottom", count:5}}` | —（既存） |

## LM16-D02 ［聖剣の乙女］グリーフィア・ダルク（スピリット／黄／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D02-1 | Lv1・Lv2・Lv3『このスピリットの召喚時』。【セイクリッドソーズ】を持つ自分のスピリット1体につき、相手のスピリット1体を選んで同時に手札に戻す。この効果で実際に手札に戻した相手のスピリット1体につき、ボイドからコア1個をこのスピリットに置く。 | CONFIRMED_RULES.md 40行。先例 `effectCounter.ts` 51行（`lastMoved`）・`BSC18-022-e1`（`return` `countCounter`→`placeCores` `countCounter:"lastMoved"`） | `triggered` `trigger:"onSummon"`, `levels:[1,2,3]`, `optional:false`, `action:{type:"sequence", actions:[{type:"return", to:"hand", count:1, countCounter:{ownSpirits:{team:"セイクリッドソーズ"}}},{type:"placeCores", from:"void", to:"spirit", target:"self", count:1, countCounter:"lastMoved"}]}` | —（既存） |
| D02-2 | Lv2・Lv3『このスピリットのアタック/ブロック時』。このターンの間、相手のスピリットすべてをBP-3000する。 | 先例 `BSC16-014-e2`（`triggered` `onAttack`＋`onBlock` `timedEffect` `bp:-3000` `all:true`） | `triggered` `trigger:"onAttack"` および `trigger:"onBlock"`, `levels:[2,3]`, `optional:false`, `action:{type:"timedEffect", duration:"turn", side:"opponent", all:true, content:[{type:"bp", amount:-3000}]}` | —（既存） |

## LM16-D03 ［聖剣の乙女］ネイ・ランテイル（スピリット／黄／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D03-1 | 手札にあるこのカード自身の効果：【トワイライトゴシック】か【セイクリッドソーズ】を持つ自分のスピリットが相手によって破壊されたとき、コストを支払わずに召喚できる（手札に複数枚あればすべて召喚可）。 | Q18963「はい、召喚できます。」。先例 `BS37-047-e1`（`freeSummonFromHand` `event:"ownSpiritDestroyed"` `byOpponent:true`） | `freeSummonFromHand` `event:"ownSpiritDestroyed"`, `levels:null`, `byOpponent:true`, `filter:{team:["トワイライトゴシック","セイクリッドソーズ"]}` | —（既存） |
| D03-2 | Lv2『このスピリットのアタック時』。自分の手札にある【トワイライトゴシック】か【セイクリッドソーズ】を持つコスト7以下のスピリットカード1枚を、コストを支払わずに召喚できる（召喚時効果も発揮）。 | Q18964「はい、発揮されます。」。先例 `BS13-037-e2`（`summon` `from:"hand"` `declinable:true`） | `triggered` `trigger:"onAttack"`, `levels:[2]`, `optional:true`, `action:{type:"moveCards", from:"hand", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"spirit", team:["トワイライトゴシック","セイクリッドソーズ"], cost:{max:7}}}` | —（既存） |

## LM16-D04 ［聖剣の乙女］ジャンヌ・ドラニエス（スピリット／黄／コスト9）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D04-1 | 手札にあるこのカード自身の効果：カード名に「レイ・オーバ」と入っている自分のスピリットが召喚されたとき、コストを支払わずに召喚できる（手札に複数枚あればすべて召喚可）。 | Q18965「いいえ、違います。カード名に「レイ・オーバ」と入っているスピリットであれば大丈夫です。」・Q18966「はい、召喚できます。」 | 足りない部品：**F7** `freeSummonFromHand` に `event:"ownSpiritSummoned"`（`subjectFilter`・`summonedBy` つき）を追加。手札のカード自身の誘発は `fieldEvent` に乗らず、既存の `freeSummonFromHand`／`freeSummonFromHandOnOwnSummoned` は特定名の自分スピリット召喚の監視を持たないため `if` 等の組み合わせで書けない。 | 動く：「レイ・オーバ」を含む自分のスピリットが召喚されたとき手札の同名3枚すべてを無償召喚できる／動かない：別のスピリット召喚や相手の「レイ・オーバ」召喚では誘発しない |
| D04-2 | Lv1・Lv2・Lv3『このスピリットの召喚時』。自分のフィールドに、このスピリットとカード名に「レイ・オーバ」と入っているスピリット1体以外のスピリット/アルティメットがいないとき、相手のスピリット/アルティメットすべてを手札に戻す（「レイ・オーバ」がちょうど1体いて、ほかに誰もいないときだけ。このスピリット1体だけのときは発揮しない）。 | 2026-12-23 ユーザーの見立て（公式Q&Aに答えなし。出たら見直す）。同じ言い回しの PB16-D04 は「その「レイ・オーバ」」と、いることを前提にしている。Q18965「いいえ、違います。カード名に「レイ・オーバ」と入っているスピリットであれば大丈夫です。」。先例 `ifCond.ts` 28行（`allOf`＋`count` `ownSpirits`） | `triggered` `trigger:"onSummon"`, `levels:[1,2,3]`, `optional:false`, `action:{type:"if", cond:{allOf:[{count:{ownSpirits:{kinds:["spirit","ultimate"]}}, atLeast:2, atMost:2},{count:{ownSpirits:{excludeSelf:true, kinds:["spirit","ultimate"], nameContains:"レイ・オーバ"}}, atLeast:1, atMost:1}]}, then:{type:"return", to:"hand", all:true, filter:{kinds:["spirit","ultimate"]}}}` | —（既存） |

## LM16-D05 ［聖剣の乙女］ダイヤ・ルーン（スピリット／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D05-1 | Lv1・Lv2【マイユニット：1】『このスピリットのアタック時』。系統：「詩姫」を持つ回復状態の自分のスピリット1体をこのスピリットの右隣に並べることで、自分はデッキの下から1枚ドローする。 | Q18967（【マイユニット】編参照）。先例 `BSC28-001-e1`（`draw` `from:"bottom"`）・`BSC18-021-e1`（`lineUp` `count:1` `filter:{family:"詩姫"}`） | `triggered` `trigger:"onAttack"`, `keyword:"myUnit"`, `levels:[1,2]`, `optional:true`, `action:{type:"lineUp", count:1, filter:{family:"詩姫"}, then:{type:"draw", count:1, from:"bottom"}}` | —（既存） |

## PB16-D01 ［クリスマスパーティ］レイ・オーバ（スピリット／黄／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D01-1 | Lv1・Lv2・Lv3『このスピリットの召喚時』。自分の手札にあるブレイヴカード1枚と系統：「衣装」を持つスピリットカード1枚を、コストを支払わずに召喚できる（同時召喚。召喚したスピリット・ブレイヴの召喚時効果も発揮）。 | Q18367「はい、発揮されます。」。CONFIRMED_RULES.md 145行（同時召喚）。先例 `BS34-X04-e1`（`moveCards` `from:"hand"` `dest:"summon"` `pay:"free"`） | `triggered` `trigger:"onSummon"`, `levels:[1,2,3]`, `optional:true`, `action:{type:"simultaneous", actions:[{type:"moveCards", from:"hand", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"brave"}},{type:"moveCards", from:"hand", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"spirit", family:"衣装"}}]}` | —（既存） |
| D01-2 | Lv3『自分のアタックステップ』。カード名に「クリスマスパーティ」を含む自分のスピリットすべて（このスピリット自身も含む）は、相手のスピリットからブロックされない。 | Q18368「はい、その通りです。」。先例 `BSC16-039-e1`（`constraintGrant` `unblockable`） | `constraintGrant` `levels:[3]`, `phase:"attack"`, `turn:"own"`, `target:"ownAll"`, `filter:{nameContains:"クリスマスパーティ"}`, `constraint:{type:"unblockable", opponentOnly:true}` | —（既存） |

## PB16-D02 ［クリスマスパーティ］フォンニーナ（スピリット／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D02-1 | Lv1・Lv2『このスピリットの召喚時』。相手のスピリット2体を選んで同時に疲労させる。さらに、このスピリットが自分の効果で召喚していたとき、ボイドからコア2個をこのスピリットに置く（「さらに」は同時）。 | CONFIRMED_RULES.md 40行・105行（複数対象・「さらに」は同時）。先例 `BSC18-017-e1`（召喚時＋「さらに、〜で召喚していたとき」） | `triggered` `trigger:"onSummon"`, `levels:[1,2]`, `optional:false`, `action:{type:"if", cond:{selfSummonedByOwnEffect:true}, then:{type:"simultaneous", actions:[{type:"exhaust", count:2},{type:"placeCores", from:"void", to:"spirit", target:"self", count:2}]}, else:{type:"exhaust", count:2}}`。足りない部品：**F9** `IfCond` に `{selfSummonedByOwnEffect: true}` を追加（`self.summonedByEffect?.actorPid === owner` を読む）。既存の `IfCond.selfSummonedBy` は単一文字列の完全一致しか判定できず、任意の自分の効果による召喚を `anyOf` で列挙しても漏れが出るため。 | 動く：【オンステージ】やマジックなど自分の効果で召喚されたとき疲労2体とコア+2が同時発揮／動かない：通常のメイン召喚や相手の効果による召喚ではコア+2しない |

## PB16-D03 ［クリスマスパーティ］ディアナ・フルール（スピリット／黄／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D03-1 | 手札にあるこのカード自身の効果：カード名に「ノア・フルール」と入っている自分のスピリットが【オンステージ】で召喚されたとき、コストを支払わずに召喚できる（手札に複数枚あればすべて召喚可）。 | Q18369「いいえ、違います。カード名に「ノア・フルール」と入っているスピリットが【オンステージ】で召喚されたときに発揮できます。」・Q18370「はい、召喚できます。」 | 足りない部品：**F7** `freeSummonFromHand` `event:"ownSpiritSummoned"`（`subjectFilter:{nameContains:"ノア・フルール"}`, `summonedBy:"onstage"`）。手札のカード自身の誘発は `fieldEvent` に乗らず、既存の `freeSummonFromHand` は特定名＋召喚由来（`onstage`）の監視を持たないため `if` 等の組み合わせで書けない。 | 動く：「ノア・フルール」を含む自分のスピリットが【オンステージ】で召喚されたとき手札の同名3枚すべてを無償召喚できる／動かない：通常召喚の「ノア・フルール」や別名の【オンステージ】では誘発しない |
| D03-2 | Lv2・Lv3『このスピリットのアタック時』。【トワイライトゴシック】か【シャイニーハーツ】を持つ自分のスピリット2体につき、相手のスピリット/アルティメット1体を選んで同時に手札に戻す。 | CONFIRMED_RULES.md 40行。先例 `effectCounter.ts` 20行（`div`） | `triggered` `trigger:"onAttack"`, `levels:[2,3]`, `optional:false`, `action:{type:"return", to:"hand", count:1, countCounter:{div:[{ownSpirits:{team:["トワイライトゴシック","シャイニーハーツ"]}}, 2]}, filter:{kinds:["spirit","ultimate"]}}` | —（既存） |

## PB16-D04 ［クリスマスパーティ］ジャンヌ・ドラニエス（スピリット／黄／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D04-1 | Lv1・Lv2・Lv3『自分のアタックステップ』。カード名に「クリスマスパーティ」と入っている自分のスピリットすべてのシンボルを黄のシンボル2つに固定する（合体ブレイヴのシンボルも加算されず必ず黄2つになる）。 | Q18371「いいえ、違います。この効果が発揮しているとき、カード名に「クリスマスパーティ」と入っている自分のスピリットのシンボルは、必ず黄のシンボル2つになります。」。先例 `effectDefContinuous.ts` 830–845行（`symbolFix` `nameContains` `color:"yellow"` `count:2`） | `symbolFix` `levels:[1,2,3]`, `target:"ownAll"`, `nameContains:"クリスマスパーティ"`, `color:"yellow"`, `count:2`, `phaseTurn:{phase:"attack", turn:"own"}` | —（既存） |
| D04-2 | Lv2・Lv3『自分のアタックステップ』。自分のフィールドに、このスピリットとカード名に「レイ・オーバ」と入っているスピリット1体以外のスピリット/アルティメットがいない間、その「レイ・オーバ」1体のシンボルを黄のシンボル3つに固定する。 | Q18372「いいえ、違います。カード名に「レイ・オーバ」と入っているスピリットであれば大丈夫です。」。先例 `effectDefContinuous.ts` 830–845行（`symbolFix`） | `symbolFix` `levels:[2,3]`, `target:"ownAll"`, `nameContains:"レイ・オーバ"`, `color:"yellow"`, `count:3`, `phaseTurn:{phase:"attack", turn:"own"}`。足りない部品：**F8** `symbolFix.condition` に「自分のフィールドにこのスピリットと指定名1体以外のスピリット/アルティメットがいない」条件を追加。既存の `symbolFix.condition` は4種（`ownBurstSet`・`selfHasSoulCore`・`soulCoreIn`・`ownSymbolColorsAtLeast`）しか持たず、`if` 等では常時シンボル固定の器に載せられないため。 | 動く：自分の場に自身と「レイ・オーバ」1体だけの間、「レイ・オーバ」のシンボルが黄3つに固定される／動かない：3体目のスピリットやアルティメットが出ると条件が外れ元の固定（黄2つ等）に戻る |

## PB16-D05 ［クリスマスパーティ］ブラックスター（スピリット／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| D05-1 | Lv1・Lv2・Lv3『このスピリットのアタック時』。自分の手札/手元にあるカード名に「クリスマスパーティ」と入っているスピリットカード1枚を、コストを支払わずに召喚できる（召喚時効果も発揮）。そうしたとき、自分はデッキから1枚ドローする。 | Q18373「はい、発揮されます。」（Q&A文中の「召喚時効果で」は公式原文の表記揺れ。カード本文は『アタック時』）。先例 `BS37-045-e2`（`moveCards` `from:["hand","tegamoto"]` `dest:"summon"` `pay:"free"`→`if` `last`→`draw`） | `triggered` `trigger:"onAttack"`, `levels:[1,2,3]`, `optional:true`, `action:{type:"sequence", actions:[{type:"moveCards", from:["hand","tegamoto"], dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"spirit", nameIncludes:"クリスマスパーティ"}},{type:"if", cond:{last:{cardType:"spirit"}}, then:{type:"draw", count:1}}]}` | —（既存） |
