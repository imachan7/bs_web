# 超煌臨編の残り：BS50-033（2026-12-30）

処理順の表は `BS50_PLAN_gw.md`。食い違うときはこの文書が正しい。part は 2312、JSON は `data/cards/REST-gw6.json`。

| 番号 | 形 |
| :-- | :-- |
| **G50-8** 重疲労の対象に創界神ネクサス | `heavyExhaust` に `alsoGrandwalkers?: true`。スピリット/アルティメット（`filter`）と創界神ネクサスを合わせて `count` 個まで、効果の持ち主が選ぶ。3つに足りなければいるだけ。創界神ネクサスは、既に重疲労のもの・対象にできないもの（`canBeTargeted`）・効果を受けないものを候補から外す。重疲労の持ち方と回復（1回の回復で疲労状態になる）はスピリットと同じ印を使う。【転神】していない創界神ネクサスも選べる |
| **G50-9** 1色の神話ブレイヴの合体条件無視 | `ignoreBraveCondition` に `braveOnlyColor?: Color`（その色1色だけ）と `braveSagaOnly?: true`。今ある `braveColor`・`braveFamily`・`braveSymbolless` と同じ所（`braveConditionIgnored`）で見る。「コスト4以上のアルティメット」の合体条件でも通る（Q7931）。ブレイヴ側の「合体条件を無視できない」（`braveConditionLocked`）は今までどおり優先する |
| **G50-10** 『このアルティメットのアタック時』を『このスピリットのアタック時』として | `ignoreBraveCondition` に `ultimateAttackAsSpirit?: true`。合体中のブレイヴの `hostKinds` が `"ultimate"` だけを許す効果でも、アタック時の効果なら、この能力を持つスピリットに合体している間は働く。アタック時の効果かどうかは `trigger:"onAttack"`・`heading:"attack"`・`whileSelfAttacking`・`battleLockWhileBattling` の `role:"attacker"` で見る。`hostKinds` を見る共通の関数の中で1回だけ判定し、呼び元ごとに書かない。条件は上の G50-9 と同じ（緑1色の神話ブレイヴだけ） |

| 節 | 書き方 |
| :-- | :-- |
| 033-1 | `triggered` `onSummon` `levels:[1,2,3]`・`sequence`［`moveCards` `from:"hand"` `dest:"summon"` `pay:"free"` `count:1` 任意 `pick:{cardType:"brave",sagaOnly:true}` → `if lastMoved` で `heavyExhaust` `count:3` `alsoGrandwalkers:true` `filter:{kinds:["spirit","ultimate"]}`］（手本 BS48-063-e1） |
| 033-2 | `constraint` `levels:[1,2,3]` `ignoreBraveCondition` `braveOnlyColor:"green"` `braveSagaOnly:true` `ultimateAttackAsSpirit:true` |

確かめる実カード：BS48-077 天空双剣ホル＝エッジ（緑1色・合体条件はアルティメット・アルティメットのアタック時にバーストを封じる）。
