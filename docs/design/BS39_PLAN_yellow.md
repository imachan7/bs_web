# BS39 実装計画（黄）

対象：8枚（`data/staging/BS39.json` のうち `data/cards/BS39.json` 未実装の黄カード全8枚）。

## BS39-035 ハムタン（スピリット／黄／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 035-1 | Lv1-3 常時：自分のスピリットすべてのコアの数は、相手によってLv1コストより少なくならない。 | `globalConstraint.ts`（`coreFloorByCost`） | `globalConstraint`（`coreFloorByCost`） | —（既存） |
| 035-2 | Lv1-3『相手のアタックステップ』：コスト3以下の相手のスピリットがアタックしたとき、ボイドからコア1個を自分のライフに置く。 | 既存 `fieldEvent`（相手アタック時）＋ライフ増加 | `fieldEvent`（`opponentAttacked`, `phaseTurn: { phase: "attack", turn: "opponent" }`, `filter: { maxCost: 3 }`）→ `placeCores`（`to: "life"`, `count: 1`） | —（既存） |

## BS39-037 壬の道化チンチラー（スピリット／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 037-1 | Lv1-3 召喚時（任意）：相手のスピリット1体をデッキの下に戻すことで、相手のトラッシュにあるスピリットカード1枚をコストを支払わずに相手フィールドに召喚させる（置くコアの移動は相手が行う）。 | Q6255「いいえ、違います。召喚するのは、相手のフィールドです。」／Q26940・Q26941（BS39_QA.md） | `triggered`（`onSummon`, `optional: true`）→ `pay`（`return` `to: "deckBottom"`, `count: 1`）→ 足りない部品：**N6**（`opponentFieldSummonFromOpponentTrash`：既存の `moveCards` 召喚は自分のフィールドへの召喚専用で、相手のトラッシュから相手フィールドへ無償召喚させコア移動を相手に行わせる経路がない） | 動く：相手スピリット1体をデッキ下に戻すと相手トラッシュのスピリット1枚が相手フィールドに無償召喚され、維持コアは相手が移動する／動かない：相手スピリットを戻せない、または相手トラッシュにスピリットがないときは召喚しない |
| 037-2 | Lv1-3 相手による消滅/破壊時（任意）：自分の手札にある黄のスピリットカード1枚を破棄することで、このスピリットは手札に戻る。 | `effectDefTrigger.ts` 494行（`reviveOnDestroy` `handDiscardOne`） | `reviveOnDestroy`（`dest: "hand"`, `cost: handDiscardOne` `color: "yellow"`）。足りない部品：**F17**（既存の `reviveOnDestroy` は `onVanishByOpponent` が消滅専用で、相手による消滅と破壊の両方を1エントリで受ける `alsoOnVanishByOpponent` 欄がない） | 動く：相手による破壊または消滅時に手札の黄スピリット1枚を破棄して手札に戻る／動かない：手札に黄スピリットがない、または自分の効果による破壊/消滅では戻らない |

## BS39-038 美食の妖精ドルチェ（スピリット／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 038-1 | Lv1-2 召喚/破壊時：自分のトラッシュにある系統「漂精」を持つスピリットカード1枚を手札に戻す。 | 既存トラッシュ回収 | `triggered`（`onSummon` / `onDestroy`）→ `moveCards`（`from: "trash"`, `dest: "hand"`, `count: 1`, `pick: { cardType: "spirit", family: "漂精" }`） | —（既存） |
| 038-2 | Lv2 フラッシュ『自分のアタックステップ』：系統「漂精」を持つ自分のスピリット1体を手札に戻すことで、戻したスピリットのコスト以下の相手のスピリット1体を手札に戻す。 | 既存フラッシュ起動＋バウンスコスト＋`lastCost` 参照バウンス | `activated`（`timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `levels: [2]`）→ `pay`（`return` `side: "own"`, `to: "hand"`, `count: 1`, `filter: { family: "漂精" }`）→ `return`（`to: "hand"`, `count: 1`, `filter: { maxCostCounter: "lastCost" }`） | —（既存） |

## BS39-040 火龍果ピタージャ（スピリット／黄／コスト10）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 040-1 | 手札常時：このスピリットカードを召喚するとき、系統「漂精」を持つ自分のスピリットを5体まで好きなだけ破壊できる。この効果で破壊したスピリット1体につき、このカードの召喚コストを-2する（軽減後0まで下がる）。 | Q6258「はい、コスト0になります。」 | 足りない部品：**N3**（`summonPrelude`（仮）：召喚前に既存 `EffectAction` を1つ解決し、結果で召喚コストを下げる共通器。040 は `scope: "self"` で任意・上限5体の `destroy`＋`reduceBy: { kind: "perCount", amount: 2 }`。`summonPayOff` は場の単一ID同期破壊専用のため新設、BS39-023 と共用） | 動く：漂精5体を破壊するとコスト10が0になり召喚できる／動かない：漂精以外のスピリットは破壊対象に選べず、5体を超えては破壊できない |
| 040-2 | Lv2-3 アタック/ブロック時（ターンに1回・任意）：自分のトラッシュにある系統「漂精」を持つスピリットカード1枚を手札に戻すことで、このスピリットは回復する。 | 既存ターン1回＋トラッシュ回収コスト＋自身回復 | `triggered`（`onAttack` / `onBlock`, `levels: [2, 3]`, `oncePerTurn: true`, `optional: true`）→ `pay`（`moveCards` `from: "trash"`, `dest: "hand"`, `count: 1`, `pick: { cardType: "spirit", family: "漂精" }`）→ `refresh`（`target: "self"`） | —（既存） |

## BS39-075 チアリングサポート（マジック／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 075-1 | フラッシュ：コスト2の自分のスピリットすべてを回復させる。この効果で3体以上回復したとき、デッキから1枚ドローする。 | `effectAction.ts` 193行（`refresh` `recordOnlyRefreshed: true`）＋`lastTargetCount` | `magic`（`timing: "flash"`）→ `sequence`（`refresh` `all: true`, `filter: { cost: 2 }`, `recordOnlyRefreshed: true` ＋ `if` `{ count: "lastTargetCount", atLeast: 3 }` → `draw` `count: 1`） | —（既存） |

## BS39-RV015 星馬コルット（スピリット／黄／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| RV015-1 | Lv1-2 破壊時：相手の合体しているブレイヴすべてを手札に戻す。 | `effectAction.ts` 178行（`return` `to: "hand"`, `target: "opponentBrave"`, `all: true`） | `triggered`（`onDestroy`）→ `return`（`to: "hand"`, `target: "opponentBrave"`, `all: true`） | —（既存） |
| RV015-2 | Lv1-2 常時：回復状態のこのスピリットは相手の効果を受けない。 | 既存 `constraint`（`whileRefreshed: true`, `immune: true`） | `constraint`（`whileRefreshed: true`, `immune: true`） | —（既存） |

## BS39-RV016 星鳥クージャ（スピリット／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| RV016-1 | Lv1-3 常時：系統「十冠」を持つ自分のスピリットすべては、相手の効果で破壊されたとき、疲労状態でフィールドに残ることができる。 | Q6331（BS39_QA.md：バトルによる破壊には発揮しない） | `reviveOnDestroy`（`familyFilter: "十冠"`, `byEffectOnly: true`, `exhausted: true`, `optional: true`） | —（既存） |
| RV016-2 | Lv3 常時：系統「十冠」を持つ自分のスピリットが相手によって破壊されたとき、デッキから1枚ドローし、ボイドからコア1個を自分のリザーブに置く。 | 既存 `fieldEvent`（`ownSpiritDestroyed`, `byOpponent: true`） | `fieldEvent`（`levels: [3]`, `ownSpiritDestroyed`, `byOpponent: true`, `filter: { family: "十冠" }`）→ `sequence`（`draw` 1 ＋ `placeCores` `to: "reserve"`, `count: 1`） | —（既存） |

## BS39-RVX05 戦神乙女ヴィエルジェ（スピリット／黄／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| RVX05-1 | Lv1-3 召喚時：自分のライフが5以下のとき、ボイドからコア1個を自分のライフに置き、相手のスピリット1体を手札に戻す。 | 既存条件付きライフ増加＋バウンス | `triggered`（`onSummon`, `condition: { ownLifeAtMost: 5 }`）→ `sequence`（`placeCores` `to: "life"`, `count: 1` ＋ `return` `to: "hand"`, `count: 1`） | —（既存） |
| RVX05-2 | Lv1-3『相手のアタックステップ』：コスト2/3/5/7/11/13の相手のスピリット/アルティメットはアタックできない。 | `globalConstraint.ts`（`opponentCantAttackByCost`, `kinds`） | `globalConstraint`（`opponentCantAttackByCost`, `costs: [2, 3, 5, 7, 11, 13]`, `kinds: ["spirit", "ultimate"]`, `phaseTurn: { phase: "attack", turn: "opponent" }`） | —（既存） |
| RVX05-3 | Lv2-3 常時：系統「神皇」/「楽族」を持つ自分のスピリットすべては、相手によって破壊されたとき手札に戻る。 | 既存 `reviveOnDestroy`（`dest: "hand"`） | `reviveOnDestroy`（`levels: [2, 3]`, `familyFilter: ["神皇", "楽族"]`, `dest: "hand"`） | —（既存） |
