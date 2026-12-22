# BSC29P 処理順の表（紫・4枚）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の紫単色カード 4 枚（全 58 枚のうち紫 4 枚・7 節）。

- 根拠の `Q番号` は `docs/design/{BSC29,LM16,P16}_QA.md` からの原文引用。
- 根拠の `CONFIRMED_RULES.md` は行番号で示す。
- 既存の部品だけで書ける節のテスト欄は `—（既存）`。

## BSC29-008 ぱーぷるとーく（ネクサス／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-008-1 | Lv1・Lv2『自分のアタックステップ』。コスト5以上の自分の紫のスピリットがアタックしたとき、相手のスピリット1体のコア1個を相手のリザーブに置く。 | CONFIRMED_RULES.md 157行。先例 `BS13-064-e1`（`fieldEvent` `anySpiritAttacked` `removeCores`） | `fieldEvent` `event:"anySpiritAttacked"`, `levels:[1,2]`, `phase:"attack"`, `turn:"own"`, `ownOnly:true`, `subjectFilter:{color:"purple", minCost:5}`, `action:{type:"removeCores", from:["spirit"], to:"reserve", count:1, target:"one"}` | —（既存） |
| BSC29-008-2 | Lv2『自分のエンドステップ』。自分はデッキから1枚ドローする。 | 先例 `BS02-078-e2`（`step` `step:"end"` `turn:"own"` `draw`） | `step` `step:"end"`, `turn:"own"`, `levels:[2]`, `action:{type:"draw", count:1}` | —（既存） |

## BSC29-020 ヴァイオレットニードル（マジック／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-020-1 | フラッシュ：疲労状態のコスト6以下の相手のスピリット/アルティメット1体を破壊する。解決時にカード名に「魔界七将」と入っている自分のスピリットがいれば、さらに相手のスピリット/アルティメットすべてのコア1個ずつを相手のリザーブに置く（「さらに」は同時）。 | CONFIRMED_RULES.md 105行（「さらに」は同時）。先例 `BS34-074-e1`（`destroy` `filter:{rested:true, maxCost:6, kinds:["spirit","ultimate"]}`＋`removeCores` `target:"all"`） | `magic` `timing:"flash"`, `action:{type:"if", cond:{count:{ownSpirits:{nameContains:"魔界七将"}}, atLeast:1}, then:{type:"simultaneous", actions:[{type:"destroy", count:1, filter:{kinds:["spirit","ultimate"], rested:true, maxCost:6}},{type:"removeCores", from:["spirit","ultimate"], to:"reserve", count:1, target:"all"}]}, else:{type:"destroy", count:1, filter:{kinds:["spirit","ultimate"], rested:true, maxCost:6}}}` | —（既存） |

## LM16-02 壬辰竜ウロヴォドラ（スピリット／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-02-1 | メイン【アクセル：コスト4(紫2)】（手札から使用）：自分のデッキを上から3枚オープンできる。その中の系統：「異魔神」を持つブレイヴカード1枚と系統：「神皇」/「十冠」を持つスピリットカード1枚を手札に加え、残ったカードは破棄する。この効果発揮後、このカードはオープンして手元に置く。 | Q18955（【アクセル】編参照）・Q18956「はい、相手にもカードを見せてください。」。先例 `BS39-RV007-e1`・`BS39-030-e1` | `handActivated` `timing:"main"`, `cost:{pay:4, reduction:["purple","purple"]}`, `asSpiritEffect:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:3, optional:true},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"brave", family:"異魔神"}},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"spirit", family:["神皇","十冠"]}},{type:"moveCards", from:"revealed", count:"all", dest:"trash"},{type:"settleDerived"},{type:"redirectUsedMagic", to:"tegamoto"}]}` | —（既存） |
| LM16-02-2 | Lv1・Lv2・Lv3『このスピリットの召喚時』。手元から召喚したとき、自分の手札にある系統：「異魔神」を持つブレイヴカード1枚を、コストを支払わずに召喚できる（召喚したブレイヴの召喚時効果も発揮。手札から召喚時は不発で召喚時バーストも発動不可）。 | Q18957「はい、発揮されます。」・Q18958「いいえ、発動できません。」。先例 `ifCond.ts` 28行（`selfSummonedFrom:"tegamoto"`） | `triggered` `trigger:"onSummon"`, `levels:[1,2,3]`, `optional:true`, `condition:{selfSummonedFrom:"tegamoto"}`, `action:{type:"summon", from:"hand", bravesOnly:true, familyFilter:"異魔神", declinable:true}` | —（既存） |

## P16-21 獄炎公爵ブラム・ザンド・ノワール（アルティメット／紫／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| P16-21-1 | 召喚条件：自分のライフ3以下。Lv3・Lv4・Lv5『このアルティメットのアタック時』【ソウルドライブ】：このアルティメットの `[ソウルコア]` をゲームから除外することで、相手のスピリット/ネクサスすべてのコア2個ずつを相手のトラッシュに置き、相手は次の『相手のリフレッシュステップ』でトラッシュのコアすべてをリザーブに戻せなくなる（カードの効果やその次のリフレッシュステップでは戻せる）。 | Q19884（【ソウルドライブ】編参照）・Q19885「いいえ、次の『相手のリフレッシュステップ』でリザーブに戻せないだけで、カードの効果や、それ以降の『相手のリフレッシュステップ』ではリザーブに戻せます 。」。先例 `BS39-X02-e1`（`pay` `moveSoulCore` `to:"removed"`＋`timedEffect` `duration:"nextRefresh"` `trashCoreReturnCap` `max:0`） | `summonCondition:{ownLifeAtMost:3}`。`triggered` `trigger:"onAttack"`, `keyword:"soulDrive"`, `levels:[3,4,5]`, `optional:true`, `action:{type:"pay", cost:{type:"moveSoulCore", from:"self", to:"removed"}, then:{type:"simultaneous", actions:[{type:"removeCores", from:["spirit","nexus"], to:"trash", count:2, target:"all"},{type:"timedEffect", duration:"nextRefresh", side:"opponent", target:"player", content:[{type:"trashCoreReturnCap", max:0}]}]}}` | —（既存） |
| P16-21-2 | Lv4・Lv5『このアルティメットのアタック時』。相手のスピリット1体のコアを、1個になるように相手のトラッシュに置く（コアが1個以下のスピリットは移動なし）。 | 先例 `BS25-014-e2`（`removeCores` `from:["spirit"]` `to:"trash"` `count:"all"` `leaveAtLeast:1` `target:"one"`） | `triggered` `trigger:"onAttack"`, `levels:[4,5]`, `optional:false`, `action:{type:"removeCores", from:["spirit"], to:"trash", count:"all", leaveAtLeast:1, target:"one"}` | —（既存） |
