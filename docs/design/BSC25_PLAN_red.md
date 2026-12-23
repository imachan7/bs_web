# BSC25 計画（赤：14枚）

対象：`data/staging/BSC25.json` のうち `data/cards/` 未収録の赤カード 14 枚（23 節）。既存収録済みの赤ブレイヴ（`BSC25-031`〜`033`・`BSC25-X04`）は対象外。

## BSC25-001 モダニック・ドラゴン（スピリット／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 001-1 | Lv1-2『自分のメインステップ』自分が系統：「古竜」を持つスピリットカードを召喚するとき、このスピリットに赤シンボル2つを追加する | 既存先例（`BS33-001-e1` 同型） | `kind:"symbolWhenSummoning"`, `levels:[1,2]`, `step:"main"`, `turn:"own"`, `pick:{cardType:"spirit", family:"古竜"}`, `color:"red"`, `amount:2` | —（既存） |

## BSC25-002 甲馬ペルシュロン（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 002-1 | Lv1-3『このスピリットのアタック時』BP5000以下の相手のスピリット1体を破壊する | 既存先例 | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2,3]`, `action:{type:"destroy", count:1, filter:{maxBp:5000}}` | —（既存） |

## BSC25-003 丙の黒皇馬アンダルーシャ（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 003-1 | Lv1-3『このスピリットのアタック時』①自分のデッキの上から3枚オープンできる（任意）→②その中の系統：「皇獣」を持つスピリットカード1枚を手札に加える。選んだカードが[丙の白皇馬リピッツナー]のとき、手札に加えるかわりにコストを支払わずに召喚できる→③残ったカードは破棄する | Q11936「はい、相手にもカードを見せてください。」 | `revealOpen(3, optional:true)`→`moveCards(from:"revealed", dest:"hand", count:1, pick:{cardType:"spirit", family:"皇獣"})`→`moveCards(from:"revealed", dest:"trash", count:"all")`。<br>足りない部品：**F1** `moveCards`（`dest:"hand"`）の特定カード無償召喚置き換え（`summonInsteadPick?: CardPick`）：既存の `orHand:true` は召喚が主で全候補に掛かり、「手札に加える1枚が特定カード名のときだけかわりに無償召喚できる」を表現できない | 動く：公開3枚に[丙の白皇馬リピッツナー]があり選んで無償召喚する／動かない：別の系統：「皇獣」スピリットを選んだときは手札に加えるのみで召喚選択肢が出ない |
| 003-2 | Lv2-3 自分のマジックの「BP破壊効果」の上限を+5000する | 既存先例（`destroyBpThresholdBonus`） | `kind:"destroyBpThresholdBonus"`, `levels:[2,3]`, `sourceTypes:["magic"]`, `amount:5000` | —（既存） |

## BSC25-004 コリトザウラー（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 004-1 | Lv1-2『このスピリットのアタック時』①自分はデッキから1枚ドローする→②自分の[ケラトザウラー]がいるとき、さらにこのバトルの間、相手のスピリットは可能ならブロックする | 既存先例（`draw`＋`if`＋`timedEffect`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2]`, `action:{type:"sequence", actions:[{type:"draw", count:1}, {type:"if", cond:{count:{ownSpirits:{nameIs:"ケラトザウラー"}}, atLeast:1}, then:{type:"timedEffect", duration:"battle", target:"self", content:[{type:"opponentMustBlock"}]}}]}` | —（既存） |
| 004-2 | 【合体時】Lv2『自分のアタックステップ』系統：「地竜」を持つ自分のスピリットすべてをBP+5000する | 既存先例（`bpGrant`） | `kind:"bpGrant"`, `levels:[2]`, `whileCombined:"required"`, `phaseTurn:{phase:"attack", turn:"own"}`, `target:"ownAll"`, `filter:{family:"地竜"}`, `amount:5000` | —（既存） |

## BSC25-005 ケラトザウラー（スピリット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 005-1 | Lv1-3『このスピリットの召喚時』BP6000以下の相手のスピリット1体を破壊する | 既存先例 | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"destroy", count:1, filter:{maxBp:6000}}` | —（既存） |

## BSC25-006 ドラゴノイド・ファイア（スピリット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 006-1 | 【合体時】Lv1-2『このスピリットのアタック時』自分の[ドラゴノイド・ブリザード]がいるならBP10000以下、いなければBP5000以下の相手のスピリット1体を破壊する | 既存先例（`if`/`else`＋`destroy`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2]`, `whileCombined:"required"`, `action:{type:"if", cond:{count:{ownSpirits:{nameIs:"ドラゴノイド・ブリザード"}}, atLeast:1}, then:{type:"destroy", count:1, filter:{maxBp:10000}}, else:{type:"destroy", count:1, filter:{maxBp:5000}}}` | —（既存） |

## BSC25-007 ドラゴノイド・ブリザード（スピリット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 007-1 | 【合体時】Lv1-3『このスピリットのアタック時』①自分はデッキから1枚ドローする→②自分の[ドラゴノイド・ファイア]がいるとき、さらに1枚ドローする | 既存先例（`sequence`＋`draw`＋`if`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2,3]`, `whileCombined:"required"`, `action:{type:"sequence", actions:[{type:"draw", count:1}, {type:"if", cond:{count:{ownSpirits:{nameIs:"ドラゴノイド・ファイア"}}, atLeast:1}, then:{type:"draw", count:1}}]}` | —（既存） |

## BSC25-008 泰平龍ピースメーカー（スピリット／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 008-1 | Lv1-2『このスピリットのアタック時』このスピリットのアタックによって相手のライフを減らすとき、かわりに自分の手札にある系統：「古竜」を持つスピリットカード1枚をコストを支払わずに召喚できる（選んだ場合ライフは減らない） | Q11937「実際にアタックによってライフを減らすときに、かわりに召喚するかどうか選びます。」／Q11938「いいえ、できません。かわりに召喚することを選んだ場合、ライフは減らせません。」 | `kind:"lifeDamageReplace"`, `levels:[1,2]`, `target:"self"`, `optional:true`, `noLifeReduction:true`, `action:{type:"moveCards", from:"hand", dest:"summon", pay:"free", count:1, pick:{cardType:"spirit", family:"古竜"}}` | —（既存） |
| 008-2 | Lv2『自分のアタックステップ』このスピリットか自分の[大戦龍ウォーモンガー]が相手のスピリットを破壊したとき（バトル・効果の両方）、系統：「古竜」を持つ自分のスピリット1体を回復させる | 既存先例（`fieldEvent` `opponentSpiritDestroyed` の `killerFilter` はバトル・効果の両方を拾う） | `kind:"fieldEvent"`, `event:"opponentSpiritDestroyed"`, `levels:[2]`, `phase:"attack"`, `turn:"own"`, `action:{type:"refresh", count:1, filter:{family:"古竜"}}`。<br>足りない部品：**F2** `opponentSpiritDestroyed` の `killerFilter`＋発生源自身（バトル破壊含む）OR（`killerAlsoSelf?: true`）：`killerIsSelf:true` はバトル破壊を除外し、`killerFilter` の `TargetFilter` には発生源自身のみを指す軸が無い（カード名指定だと別個体の同名まで拾ってしまう） | 動く：このスピリットまたは[大戦龍ウォーモンガー]がバトルまたは効果で相手スピリットを破壊し古竜1体を回復する／動かない：別個体の[泰平龍ピースメーカー]や他の古竜が破壊したときは発火しない |

## BSC25-009 大戦龍ウォーモンガー（スピリット／赤／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 009-1 | Lv1-3『このスピリットの召喚時』①BP合計10000まで相手のスピリットを好きなだけ破壊する→②破壊したスピリット1体につき自分はデッキから1枚ドローする | Q11939「はい、スピリット2体のBP合計は10000ですので、破壊できます。」／Q11940「はい、破壊できます。BP合計0～10000までの間で好きな数を選べます。」 | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"destroy", budget:{by:"bp", amount:10000}}, {type:"draw", countCounter:"lastDestroyedCount"}]}` | —（既存） |
| 009-2 | 【合体時】Lv2-3『自分のアタックステップ』系統：「古竜」を持つ自分のスピリットがBPを比べ相手のスピリットだけを破壊したとき、相手のライフのコア2個を相手のリザーブに置く | 既存先例（`fieldEvent` `ownSpiritBattleWon`） | `kind:"fieldEvent"`, `event:"ownSpiritBattleWon"`, `levels:[2,3]`, `whileCombined:"required"`, `phase:"attack"`, `turn:"own"`, `subjectFilter:{family:"古竜"}`, `action:{type:"lifeCrush", count:2}` | —（既存） |

## BSC25-010 丙の白皇馬リピッツナー（スピリット／赤／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 010-1 | Lv1-2『このスピリットのアタック時』①相手のスピリット1体を指定してアタックできる（常時制約）→②アタック時、このスピリット以外の系統：「皇獣」を持つ自分のスピリットがいるとき、自分のトラッシュにある赤のマジックカード1枚を手札に戻す | Q11941「はい、指定してアタックできます。」 | `kind:"constraint"`, `levels:[1,2]`, `constraint:{type:"canDirectAttack", targetFilter:"any"}` ＋ `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2]`, `action:{type:"if", cond:{count:{ownSpirits:{family:"皇獣", excludeSelf:true}}, atLeast:1}, then:{type:"moveCards", from:"trash", dest:"hand", count:1, pick:{cardType:"magic", color:"red"}}}` | —（既存） |
| 010-2 | 【合体時】Lv2『自分のアタックステップ』自分のマジックの効果で相手のスピリットを破壊したとき、相手のライフのコア1個を相手のリザーブに置く | 既存先例（`fieldEvent` `opponentSpiritDestroyed`） | `kind:"fieldEvent"`, `event:"opponentSpiritDestroyed"`, `levels:[2]`, `whileCombined:"required"`, `phase:"attack"`, `turn:"own"`, `destroyedByOwnEffect:{sourceType:"magic"}`, `action:{type:"lifeCrush", count:1}` | —（既存） |

## BSC25-041 目覚める炎の異魔神（ネクサス／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 041-1 | Lv1-2 系統：「異魔神」を持つ自分のブレイヴが召喚されたとき、BP5000以下の相手のスピリット1体を破壊する | Q29241（異魔神ブレイヴは系統変更されても `imajinOnly:true` で判定） | `kind:"fieldEvent"`, `event:"anyBraveSummoned"`, `levels:[1,2]`, `subjectSide:"own"`, `subjectFilter:{imajinOnly:true}`, `action:{type:"destroy", count:1, filter:{maxBp:5000}}` | —（既存） |
| 041-2 | Lv2『自分のアタックステップ』自分の合体スピリットすべてをBP+3000する | 既存先例（`bpGrant`） | `kind:"bpGrant"`, `levels:[2]`, `phaseTurn:{phase:"attack", turn:"own"}`, `target:"ownAll"`, `filter:{combined:true}`, `amount:3000` | —（既存） |

## BSC25-044 イマジンドロー（マジック／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 044-1 | メイン：①自分はデッキから2枚ドローする→②その後、自分のデッキの上から3枚をオープンする→③その中の系統：「異魔神」を持つブレイヴカード1枚をコストを支払わずに召喚できる（任意）→④召喚しない、または残ったカードは破棄する | Q26171「はい、相手にもカードを見せてください。」 | `kind:"magicMain"`, `action:{type:"sequence", actions:[{type:"draw", count:2}, {type:"revealOpen", count:3}, {type:"moveCards", from:"revealed", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"brave", imajinOnly:true}}, {type:"moveCards", from:"revealed", dest:"trash", count:"all"}]}` | —（既存） |
| 044-2 | フラッシュ：このターンの間、スピリット1体をBP+3000する | 既存先例 | `kind:"magicFlash"`, `action:{type:"timedEffect", duration:"turn", target:"anySpirit", content:[{type:"bpMod", amount:3000}]}` | —（既存） |

## BSC25-045 フレイムブロウ（マジック／赤／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 045-1 | フラッシュ：①BP10000以下の相手のスピリットすべてを破壊する→②系統：「異魔神」を持つブレイヴと合体している自分の合体スピリットがいるとき、さらに相手の合体スピリット1体を破壊する | 既存先例（`sequence`＋`destroy`＋`if`） | `kind:"magicFlash"`, `action:{type:"sequence", actions:[{type:"destroy", all:true, filter:{maxBp:10000}}, {type:"if", cond:{count:{ownSpirits:{combined:true, braveFamily:"異魔神"}}, atLeast:1}, then:{type:"destroy", count:1, filter:{combined:true}}}]}` | —（既存） |

## BSC25-X01 庚炎皇ブレイゼル（スピリット／赤／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X01-1 | 【バースト：自分のライフ減少後】①BP10000以下の相手のスピリット1体を破壊する→②この効果発揮後、このスピリットカードをコストを支払わずに召喚する | Q11956（バースト共通） | `kind:"burst"`, `trigger:"onOwnLifeDamaged"`, `action:{type:"destroy", count:1, filter:{maxBp:10000}}`, `summonAfter:true` | —（既存） |
| X01-2 | Lv1-3『このスピリットの召喚時』自分の手札にある系統：「異魔神」を持つブレイヴカード1枚をコストを支払わずに召喚できる（任意） | 既存先例 | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"moveCards", from:"hand", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"brave", imajinOnly:true}}` | —（既存） |
| X01-3 | 【合体時】Lv2-3『このスピリットのアタック時』BP合計8000まで相手のスピリットを好きなだけ破壊する | Q11957「はい、スピリット2体のBP合計は8000ですので、破壊できます。」／Q11958「はい、破壊できます。BP合計0～8000までの間で好きな数を選べます。」 | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[2,3]`, `whileCombined:"required"`, `action:{type:"destroy", budget:{by:"bp", amount:8000}}` | —（既存） |
