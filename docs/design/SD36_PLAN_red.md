# SD36 処理順の表（赤）

対象：`data/staging/SD36.json` のうち `data/cards/` に未実装の赤カード全 **4枚**（SD36 全体は全9枚・既実装0枚：赤4・緑1・多色4）。全 **10節**。

読み欄の頭に **読み** が付く行は、Q&A・`CONFIRMED_RULES.md`・同文面の既存カードで決まらない点を含む節のみ（SD36 赤は **0件**）。

## SD36-005 邪神域（ネクサス／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 005-1 | Lv1-2 常在：このネクサスの色とシンボルは緑としても扱う。 | SD36_QA Q24210・Q24212（色とシンボル変更汎用） | `colorAs`（`levels: [1, 2]`, `colors: ["green"]`） | —（既存） |
| 005-2 | Lv2 常在：自分がアルティメットカードを召喚するとき（バースト状態の召喚や魂状態からの召喚は対象外＝Q24211・Q24213）、このネクサスを疲労させることで、そのアルティメットカードの召喚条件を無視する。 | SD36_QA Q24211「いいえ、できません。」、Q24213「いいえ、できません。」 | 足りない部品：**F2** `summonConditionIgnore` の `exhaustSelf: true` 欄。既存の `summonConditionIgnore` には `requiresSoulCorePayment` はあるが「このネクサスを疲労させる」任意コストを伴う召喚条件無視がなく、召喚時の疲労選択と組み合わせて書けない。 | 動く：Lv2の回復状態の邪神域を疲労させて召喚条件を満たさないアルティメットを手札から召喚できる／動かない：邪神域が既に疲労済み、またはバースト効果での召喚には使えない |

## SD36-006 イビルドロー（マジック／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 006-1 | メイン：①自分はデッキから2枚ドローする。②さらに、コストの支払いに[ソウルコア]を使用していたら、BP4000以下の相手のスピリット1体を破壊する。 | 既存同文面（`draw`＋`if` `paidWithSoulCore`） | `magic`（`timing: "main"`）→ `sequence`：`draw`（`count: 2`）＋ `if`（`cond: { paidWithSoulCore: true }`, `then: { type: "destroy", count: 1, filter: { maxBp: 4000 } }`） | —（既存） |
| 006-2 | フラッシュ：このターンの間、スピリット/アルティメット1体をBP+2000する。 | 既存同文面（先例 BS33-072） | `magic`（`timing: "flash"`）→ `timedEffect`（`side: "both"`, `count: 1`, `duration: "turn"`, `filter: { kinds: ["spirit", "ultimate"] }`, `content: [{ type: "bp", amount: 2000 }]`） | —（既存） |

## SD36-X01 龍魔皇イビルフリード（アルティメット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X01-1 | 召喚条件：コスト1以上の自分のスピリット/アルティメット1体以上。 | 既存召喚条件 | `summonCondition`（`minCost: 1`, `kinds: ["spirit", "ultimate"]`, `count: 1`） | —（既存） |
| X01-2 | 【Uトリガー】Lv3-5『このアルティメットの召喚時』Uトリガーがヒットしたとき、自分のトラッシュにあるコアすべてをこのアルティメットに置く。 | SD36_QA Q19760（【Uトリガー】汎用） | `triggered`（`onSummon`, `levels: [3, 4, 5]`）→ `uTrigger`（`count: 1`, `hit: [{ type: "moveCores", from: "trash", to: "self", count: "all" }]`） | —（既存） |
| X01-3 | Lv4-5『このアルティメットのアタック時』このアルティメットのBP以下の相手のスピリット1体を破壊することで、自分はデッキから1枚ドローする。 | 既存同文面（`pay` `destroy`＋`draw`） | `triggered`（`onAttack`, `levels: [4, 5]`, `optional: true`）→ `pay`（`cost: { type: "destroy", count: 1, filter: { maxBp: "selfBp" } }`, `then: { type: "draw", count: 1 }`） | —（既存） |

## SD36-X02 獄炎の四魔卿ブラム・ザンド（アルティメット／赤／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X02-1 | 召喚条件：自分のライフ3以下。 | 既存召喚条件 | `summonCondition`（`ownLifeAtMost: 3`） | —（既存） |
| X02-2 | Lv3-5『このアルティメットのアタック時』【ソウルドライブ】このアルティメットの[ソウルコア]をゲームから除外することで、①相手のスピリットすべてを破壊する。②次の『自分のスタートステップ』まで、相手はスピリットカードを召喚できない（バースト召喚や手札耐性持ちも召喚不可＝Q19762・Q19763、【影武者】等で破壊を防いでも召喚禁止は防げない＝Q19769）。 | SD36_QA Q19761（【ソウルドライブ】汎用）、Q19762「いいえ、召喚できません。」、Q19763「いいえ、召喚できません。」、Q19769「いいえ、防げません。」／先例 BS39-RVX02（`PlayerRuleDef` `cantSummonByCostForPid`） | `triggered`（`onAttack`, `keyword: "soulDrive"`, `levels: [3, 4, 5]`, `optional: true`）→ `pay`（`cost: { type: "moveSoulCore", from: "self", to: "removed" }`, `then: { type: "sequence", actions: [{ type: "destroy", all: true }, { type: "timedEffect", side: "opponent", duration: "nextOwnStart", content: [{ type: "playerRule", rule: { type: "cantSummonByCostForPid", cardTypes: ["spirit"] } }] }] }`） | —（既存） |
| X02-3 | Lv5『自分のアタックステップ』このアルティメットの【ソウルドライブ】の効果発揮後、自分のアルティメットが持つ（自身も含む、現在Lvを満たしているもの＝Q19766）【ソウルドライブ】1つをタイミングと[ソウルコア]除外条件を無視して発揮させる（【ソウルドライブ】を含む効果すべてを発揮＝Q19764・Q19765）。この効果はゲーム中に1回しか使えない（同名2体目も不可、相手が使っていても自分は1回可＝Q19767・Q19768）。 | SD36_QA Q19764「はい、その通りです。」、Q19765「はい、その通りです。」、Q19766「いいえ、発揮できません。」、Q19767「いいえ、2体目の効果は使えません。」、Q19768「はい、使えます。」 | 足りない部品：**F3** `fireSoulDrives` の `count`・`includeSelf` 欄および `fieldEvent`（`ownKeywordActivated`）の `soulDrive` 発火点接続。既存の `fireSoulDrives` は他個体から色ごとに複数発揮する専用実装で、「発生源自身を含めて1つだけ選ぶ」指定ができず、`ownKeywordActivated` に `soulDrive` 解決後の発火も未接続。 | 動く：ブラム・ザンド自身の【ソウルドライブ】発揮後、ゲーム中1回だけ自分（自身含む）のLvを満たすアルティメットの【ソウルドライブ】1つをソウルコア除外なしで再発揮できる／動かない：Lv不足の【ソウルドライブ】は選べず、ゲーム中2回目（同名2体目含む）は発揮できない |

## 足りない部品の候補

| 区分 | 部品 | 使うカード | 組み合わせで書けない理由 |
|---|---|---|---|
| F2 | `summonConditionIgnore` の `exhaustSelf: true` 欄 | SD36-005 | 既存の `summonConditionIgnore` には発生源ネクサスを疲労させる任意コストの欄がない |
| F3 | `fireSoulDrives` の `count`・`includeSelf` 欄＋`ownKeywordActivated` の `soulDrive` 発火接続 | SD36-X02 | 既存の `fireSoulDrives` は他個体・色ごと複数発揮専用で、自身を含む1つだけの選択と【ソウルドライブ】発揮後イベント発火が不足している |
