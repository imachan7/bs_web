# BSC29P 処理順の表（青・3枚）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の青単色カード 3 枚（全 58 枚のうち青 3 枚・6 節）。

- 根拠の `Q番号` は `docs/design/{BSC29,LM16}_QA.md` からの原文引用。
- 根拠の `CONFIRMED_RULES.md` は行番号で示す。
- 既存の部品だけで書ける節のテスト欄は `—（既存）`。

## BSC29-003 癸亥坊カラミティ・ウリ（スピリット／青／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-003-1 | メイン【アクセル：コスト4(青2)】（手札から使用）：自分のデッキを上から3枚オープンできる。その中の系統：「異魔神」を持つブレイヴカード1枚と系統：「神皇」/「十冠」を持つスピリットカード1枚を手札に加え、残ったカードは破棄する。この効果発揮後、このカードはオープンして手元に置く。 | Q12103（【アクセル】編参照）・Q12104「はい、相手にもカードを見せてください。」。先例 `BS39-RV007-e1`・`BS39-030-e1` | `handActivated` `timing:"main"`, `cost:{pay:4, reduction:["blue","blue"]}`, `asSpiritEffect:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:3, optional:true},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"brave", family:"異魔神"}},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"spirit", family:["神皇","十冠"]}},{type:"moveCards", from:"revealed", count:"all", dest:"trash"},{type:"settleDerived"},{type:"redirectUsedMagic", to:"tegamoto"}]}` | —（既存） |
| BSC29-003-2 | Lv1・Lv2『このスピリットの召喚時』。手元から召喚したとき、自分の手札にある系統：「異魔神」を持つブレイヴカード1枚を、コストを支払わずに召喚できる（召喚したブレイヴの召喚時効果も発揮。手札から召喚時は不発で召喚時バーストも発動不可）。 | Q12105「はい、発揮されます。」・Q12106「いいえ、発動できません。」。先例 `ifCond.ts` 28行（`selfSummonedFrom:"tegamoto"`） | `triggered` `trigger:"onSummon"`, `levels:[1,2]`, `optional:true`, `condition:{selfSummonedFrom:"tegamoto"}`, `action:{type:"summon", from:"hand", bravesOnly:true, familyFilter:"異魔神", declinable:true}` | —（既存） |

## BSC29-028 ブルーインパクト（マジック／青／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-028-1 | メイン：最もコストの低い相手のスピリット/アルティメット1体を自分が選んで破壊する（同コストが複数なら使用者が1体選ぶ）。解決時に自分の `[巨人大帝アレクサンダー]`（完全一致。「X」「XV」は不可）がいるとき、さらに自分のトラッシュにあるネクサスカード3枚まで（0〜3枚）をコストを支払わずに配置できる（「さらに」は同時）。 | Q26207「いいえ、自分がどちらか1体だけを選んで破壊します。」・Q29708「いいえ、発揮できません。この効果はカード名：「巨人大帝アレクサンダー」を参照しているので、カード名が完全一致していなければ発揮できません。」。CONFIRMED_RULES.md 40行（3枚まで＝0〜3）・105行（「さらに」は同時）。先例 `BS34-077-e1`（`destroy` `lowestCost:true`）・`effectAction.ts` 175行（`deployNexus` `from:"trash"` `count:3` `optional:true`） | `magic` `timing:"main"`, `action:{type:"if", cond:{count:{ownSpirits:{nameIs:"巨人大帝アレクサンダー"}}, atLeast:1}, then:{type:"simultaneous", actions:[{type:"destroy", count:1, lowestCost:true, filter:{kinds:["spirit","ultimate"]}},{type:"deployNexus", from:"trash", count:3, optional:true}]}, else:{type:"destroy", count:1, lowestCost:true, filter:{kinds:["spirit","ultimate"]}}}` | —（既存） |
| BSC29-028-2 | フラッシュ：このターンの間、自分または相手のスピリット1体をBP+3000する。 | 先例 `BS01-117-e2` | `magic` `timing:"flash"`, `action:{type:"timedEffect", duration:"turn", side:"both", count:1, content:[{type:"bp", amount:3000}]}` | —（既存） |

## LM16-08 バトルスキー先生のバトスピ講座！（ネクサス／青／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-08-1 | Lv1・Lv2『このネクサスの配置時』。このターンの間、自分のスピリット1体をそのスピリットが持つ最高Lv（Lv3までならLv3、Lv2までならLv2）として扱う。 | Q24474「Lv3まであるスピリットはLv3、Lv2までのスピリットはLv2として扱うということです。」。先例 `BSC16-047-e1`（`timedEffect` `level` `max:true`） | `triggered` `trigger:"onDeploy"`, `levels:[1,2]`, `optional:false`, `action:{type:"timedEffect", duration:"turn", side:"own", count:1, content:[{type:"level", max:true}]}` | —（既存） |
| LM16-08-2 | Lv2。自分のスピリットが相手の効果で破壊されたとき（同時破壊でも1回）、ボイドからコア1個を自分のリザーブに置く。 | CONFIRMED_RULES.md 26行（同時破壊でも誘発は1回）。先例 `BS17-068-e2`（`fieldEvent` `ownSpiritDestroyed` `byOpponentEffectOnly:true`） | `fieldEvent` `event:"ownSpiritDestroyed"`, `levels:[2]`, `byOpponentEffectOnly:true`, `action:{type:"placeCores", from:"void", to:"reserve", count:1}` | —（既存） |
