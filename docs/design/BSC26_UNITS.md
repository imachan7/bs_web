# BSC26 単位表

対象：`data/staging/BSC26.json` 全 54 枚（`data/cards/` 既収録 0 枚、未収録 54 枚）。
総節数：98 節（赤 19 枚・34 節／緑 14 枚・22 節／白 14 枚・24 節／多色 7 枚・18 節）。

**読み**の行の一覧：0 件（全 98 節が Q&A・`CONFIRMED_RULES.md`・既存先例で確定）。

実装の注意（2026-12-23）：F7 は、期間つきの `timedContent` の `mustBlock` を読んでいる `RuleValidator` の判定に常在分を足す（別の判定を作らない。画面の「ライフで受ける」を隠す `blockObligationReason` にも同じ条件が効くこと）。

## 1. 部品の表

すべて既存の器に欄・分岐を1つ足す形（F＝8 件、N＝0 件）。

| 番号 | 区分 | 部品名 | 使うカード | 組み合わせで書けない理由 |
|---|---|---|---|---|
| F1 | F | `canDirectAttack.bpBonusOnHighestBpTarget` | `BSC26-015` | 指定アタック宣言時に「最もBPの高い相手スピリットを指定したか」を判定する `IfCond` が無く、通常指定アタック経路（`BS39-004-e1` 同型）に乗せる必要があるため。 |
| F2 | F | `trashSummonOnNameSummoned.color` | `BSC26-017` | トラッシュにあるカード自身の誘発は `fieldEvent` に載らず、`sequence`/`if`/`moveCards` ではトラッシュから自身誘発させる器が無いため。 |
| F3 | F | `summonPrelude` の `op:"moveCards"`（トラッシュ→手札） | `BSC26-018` | 召喚コスト支払い前にトラッシュから7枚まで手札へ戻し枚数分コスト-1する処理は `validateSummonPreludeAndCost` 内で解決する必要があり、`sequence`/`pay`/`moveCards` では召喚コスト計算に組み込めないため。 |
| F4 | F | `freeSummonFromHand.reviveDestroyedIfName` | `BSC26-026` | 破壊待機中の元スピリット（`[ガイラ]`）をトラッシュへ送らず回復状態で残す処理は `stayOnFieldRevived` 専用であり、`sequence`/`if`/`moveCards` では破壊待機中の元個体を残せないため。 |
| F5 | F | `CardPick.higherCostThanEventTarget` | `BSC26-027` | `moveCards` の `pick.cost` は静的定数のみで、`sequence`/`if`/`moveCards` では破壊されたイベント対象の合体込みコストを動的に下限へ束縛できないため。 |
| F6 | F | `destroy`（`nexus:"only"`）の `recordDestroyedLevel` 記録 | `BSC26-031` | 現行 `destroyNexusHandler` は `recordNexusCost` のみ記録しており、ネクサス破壊後に `sequence`/`if`/`moveCards` では破壊直前のLvを取得できないため。 |
| F7 | F | `ConstraintDef` `{ type: "mustBlock" }` | `BSC26-041` | ブロック可能なときにライフ受けを拒否する常在制約は `RuleValidator` で読む必要があり、`sequence`/`if`/`chooseActionMode` 等のアクションでは強制できないため。 |
| F8 | F | `FlashSummonCounter` `{ anySpirits: ResolvedTargetFilter }` | `BSC26-042` | フラッシュ召喚の宣言可否は `Board` 上で静的評価するため、`if`/`sequence` 等のアクションではなく `FlashSummonCounter` で両陣営を数える必要があるため。 |

## 2. 単位の表

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
|---|---|---|---|
| u01 | BSC26-001・BSC26-002・BSC26-003・BSC26-004・BSC26-005・BSC26-006・BSC26-007・BSC26-008・BSC26-009・BSC26-010（10枚） | なし（既存のみ） | なし |
| u02 | BSC26-011・BSC26-012・BSC26-013・BSC26-014・BSC26-015・BSC26-016・BSC26-043・BSC26-047・BSC26-X01（9枚） | F1 | なし |
| u03 | BSC26-020・BSC26-021・BSC26-022・BSC26-023・BSC26-024・BSC26-025・BSC26-026・BSC26-027・BSC26-028・BSC26-029（10枚） | F4・F5 | なし |
| u04 | BSC26-030・BSC26-045・BSC26-048・BSC26-X03・BSC26-017・BSC26-018・BSC26-019・BSC26-X02・BSC26-X05（9枚） | F2・F3 | なし |
| u05 | BSC26-031・BSC26-044・BSC26-032・BSC26-033・BSC26-034・BSC26-035・BSC26-036・BSC26-037（8枚） | F6 | なし |
| u06 | BSC26-038・BSC26-039・BSC26-040・BSC26-041・BSC26-042・BSC26-046・BSC26-049・BSC26-X04（8枚） | F7・F8 | なし |
