# BSC29P 処理順の表（白・2枚）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の白単色カード 2 枚（全 58 枚のうち白 2 枚・3 節）。

- 根拠の `Q番号` は `docs/design/BSC29_QA.md` からの原文引用。
- 根拠の `CONFIRMED_RULES.md` は行番号で示す。
- 既存の部品だけで書ける節のテスト欄は `—（既存）`。

## BSC29-001 丁未機グロリアス・ラクーン（スピリット／白／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-001-1 | メイン【アクセル：コスト4(白2)】（手札から使用）：自分のデッキを上から3枚オープンできる。その中の系統：「異魔神」を持つブレイヴカード1枚と系統：「神皇」/「十冠」を持つスピリットカード1枚を手札に加え、残ったカードは破棄する。この効果発揮後、このカードはオープンして手元に置く。 | Q12095（【アクセル】編参照）・Q12096「はい、相手にもカードを見せてください。」。先例 `BS39-RV007-e1`・`BS39-030-e1` | `handActivated` `timing:"main"`, `cost:{pay:4, reduction:["white","white"]}`, `asSpiritEffect:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:3, optional:true},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"brave", family:"異魔神"}},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"spirit", family:["神皇","十冠"]}},{type:"moveCards", from:"revealed", count:"all", dest:"trash"},{type:"settleDerived"},{type:"redirectUsedMagic", to:"tegamoto"}]}` | —（既存） |
| BSC29-001-2 | Lv1・Lv2『このスピリットの召喚時』。手元から召喚したとき、自分の手札にある系統：「異魔神」を持つブレイヴカード1枚を、コストを支払わずに召喚できる（召喚したブレイヴの召喚時効果も発揮。手札から召喚時は不発で召喚時バーストも発動不可）。 | Q12097「はい、発揮されます。」・Q12098「いいえ、発動できません。」。先例 `ifCond.ts` 28行（`selfSummonedFrom:"tegamoto"`） | `triggered` `trigger:"onSummon"`, `levels:[1,2]`, `optional:true`, `condition:{selfSummonedFrom:"tegamoto"}`, `action:{type:"summon", from:"hand", bravesOnly:true, familyFilter:"異魔神", declinable:true}` | —（既存） |

## BSC29-024 親子の絆（マジック／白／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-024-1 | フラッシュ：このバトルが終了したとき、アタックステップを終了する。使用時に自分の `[未の十二神皇グロリアス・シープ]`（完全一致）がいるとき、かわりに、このバトルが終了したとき、アタックステップを終了し、ボイドからコア1個を自分のライフに置く（条件は「このバトルが終了したとき」より前に書いてあるので、使ったときに見る）。 | 先例 `BS01-144-e1`（`endAttackStepAfterBattle`）・`BS24-103-e1`（`atBattleEnd`）。完全一致は `BSC29-028` Q29708 と同形 | `magic` `timing:"flash"`, `action:{type:"if", cond:{count:{ownSpirits:{nameIs:"未の十二神皇グロリアス・シープ"}}, atLeast:1}, then:{type:"sequence", actions:[{type:"endAttackStepAfterBattle"},{type:"atBattleEnd", action:{type:"placeCores", from:"void", to:"life", count:1}}]}, else:{type:"endAttackStepAfterBattle"}}` | —（既存） |
