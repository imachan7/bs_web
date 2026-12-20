# SD36 処理順の表（多色）

対象：`data/staging/SD36.json` のうち `data/cards/` に未実装の多色カード全 **4枚**（SD36 全体は全9枚・既実装0枚：赤4・緑1・多色4）。全 **12節**。

読み欄の頭に **読み** が付く行は、Q&A・`CONFIRMED_RULES.md`・同文面の既存カードで決まらない点を含む節のみ（SD36 多色は **0件**）。

## SD36-001 バーゴイル（アルティメット／赤・緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 001-1 | 召喚条件：自分のライフ2以上（カード自体は手札・トラッシュでも赤/緑の多色カード扱い＝Q19746・Q19747）。 | SD36_QA Q19746・Q19747（多色カード汎用） | `summonCondition`（`ownLifeAtLeast: 2`） | —（既存） |
| 001-2 | Lv3-4『このアルティメットの召喚時』BP5000以下の相手のスピリット1体を破壊する、またはボイドからコア1個をこのアルティメットに置く（2モードから1つ選択）。 | 既存同文面（`chooseActionMode`） | `triggered`（`onSummon`, `levels: [3, 4]`）→ `chooseActionMode`（モード1：`destroy` `count: 1`, `filter: { maxBp: 5000 }`／モード2：`placeCores` `from: "void"`, `to: "spirit"`, `target: "self"`, `count: 1`） | —（既存） |

## SD36-002 ビートルゴン（アルティメット／赤・緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 002-1 | 召喚条件：自分のライフ2以上（多色扱い＝Q19748・Q19749）。 | SD36_QA Q19748・Q19749（多色カード汎用） | `summonCondition`（`ownLifeAtLeast: 2`） | —（既存） |
| 002-2 | Lv3-4『自分のメインステップ』常在：自分がアルティメットカードを召喚するとき、このアルティメットをスピリットとして召喚条件に数えられる（自分のスピリットが0体でも、このアルティメットを赤/緑のスピリット1体と数えて召喚条件を満たせる＝Q19750）。 | SD36_QA Q19750「はい、召喚できます。」 | 足りない部品：**F1** `summonConditionUltimatesAsSpirits` の `selfOnly: true` 欄。既存の `summonConditionUltimatesAsSpirits` は「自分のアルティメットすべて」かネクサス用の固定値 `selfAsSpirits` しかなく、発生源アルティメット自身1体だけをそのままの色・コスト・系統のスピリットとして数える欄がない。 | 動く：自スピリット0体でもLv3-4ビートルゴンがいれば「自分の赤スピリット1体以上」等の召喚条件を満たしてアルティメットを召喚できる／動かない：他のアルティメットまではスピリットに数えず、相手ターンには効かない |
| 002-3 | Lv4『自分のメインステップ』常在：このアルティメットに赤のシンボル1つと緑のシンボル1つを追加する。 | 既存同文面（`symbolAddGrant`） | `symbolAddGrant`（`target: "self"`, `color: "red"`, `levels: [4]`, `phaseTurn: { phase: "main", turn: "own" }`）＋ `symbolAddGrant`（同条件 `color: "green"`） | —（既存） |

## SD36-003 闇騎士ダスクドラゴン（アルティメット／赤・緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 003-1 | 召喚条件：自分のライフ3以下（多色扱い＝Q19751・Q19752）。 | SD36_QA Q19751・Q19752（多色カード汎用） | `summonCondition`（`ownLifeAtMost: 3`） | —（既存） |
| 003-2 | Lv3-5『このアルティメットのアタック時』相手のスピリット/アルティメット1体を指定し、それにアタックできる（疲労状態でも指定できる＝Q19753）。 | SD36_QA Q19753「はい、指定できます。」 | `constraint`（`levels: [3, 4, 5]`, `constraint: { type: "canDirectAttack", targetFilter: "any", includeUltimate: true }`） | —（既存） |
| 003-3 | Lv3-5『このアルティメットのアタック/ブロック時』【ソウルドライブ】このアルティメットの[ソウルコア]をゲームから除外することで、自分のアルティメットすべてを回復させる。 | SD36_QA Q19754（【ソウルドライブ】汎用） | `triggered`（`onAttack`, `keyword: "soulDrive"`, `levels: [3, 4, 5]`, `optional: true`）＋ `triggered`（`onBlock`, 同内容）→ `pay`（`cost: { type: "moveSoulCore", from: "self", to: "removed" }`, `then: { type: "refresh", side: "own", all: true, filter: { kinds: ["ultimate"] } }`） | —（既存） |
| 003-4 | Lv4-5『自分のアタックステップ』常在：自分の赤/緑のアルティメット（自身を含む＝Q19755）がアタックしている間、相手はバーストを発動できない。 | SD36_QA Q19755「はい、発動できません。」／`globalConstraint.ts` `battleLockWhileBattling` | `globalConstraint`（`levels: [4, 5]`, `phaseTurn: { phase: "attack", turn: "own" }`, `constraint: { type: "battleLockWhileBattling", lock: "burst", role: "attacker", ownBattler: { kinds: ["ultimate"], color: ["red", "green"] } }`） | —（既存） |

## SD36-X03 甲殻伯メタリフェル（アルティメット／緑・赤／コスト9）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X03-1 | 召喚条件：自分のライフ2以上（多色扱い＝Q19770・Q19771）。 | SD36_QA Q19770・Q19771（多色カード汎用） | `summonCondition`（`ownLifeAtLeast: 2`） | —（既存） |
| X03-2 | 【Sバースト：相手の効果によって相手の手札が増えた後】BP合計20000まで相手のスピリットを好きなだけ破壊する。この効果発揮後、このアルティメットカードを召喚条件を無視せず（通常バースト規則どおり召喚条件を確認し）コストを支払わずに召喚する。 | SD36_QA Q19772（Sバースト汎用）／先例 BS33-071・BS24-036 | `burst`（`sBurst: true`, `event: "opponentHandAdded"`, `byOpponentEffectOnly: true`, `action: { type: "sequence", actions: [{ type: "destroy", count: "any", budget: { by: "bp", amount: 20000 } }, { type: "settleDerived" }, { type: "summon", from: "burst" }] }`） | —（既存） |
| X03-3 | 【Uトリガー】Lv4-5『このアルティメットのアタック時』Uトリガーがヒットしたとき、相手のスピリット/アルティメット2体を指定する（疲労状態でも指定可＝Q19775）。指定された相手を疲労させ、それらは次の『相手のリフレッシュステップ』で回復できない（効果やそれ以降のリフレッシュステップでは回復できる＝Q19774）。 | SD36_QA Q19773（【Uトリガー】汎用）、Q19774「いいえ、回復できます。」、Q19775「はい、指定できます。」／先例 BSC19-024 | `triggered`（`onAttack`, `levels: [4, 5]`）→ `uTrigger`（`count: 1`, `hit: [{ type: "sequence", actions: [{ type: "designate", side: "opponent", count: 2, filter: { kinds: ["spirit", "ultimate"] } }, { type: "timedEffect", target: "lastTargets", duration: "nextRefresh", content: [{ type: "cantRefresh", by: "step" }] }, { type: "exhaust", target: "lastTargets" }] }]`） | —（既存） |

## 足りない部品の候補

| 区分 | 部品 | 使うカード | 組み合わせで書けない理由 |
|---|---|---|---|
| F1 | `summonConditionUltimatesAsSpirits` の `selfOnly: true` 欄 | SD36-002 | 既存の `summonConditionUltimatesAsSpirits` は自アルティメット全体かネクサス固定値用で、発生源アルティメット自身1体だけをそのままの色・コスト・系統のスピリットとして数えられない |
