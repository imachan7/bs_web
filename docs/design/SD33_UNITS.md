# SD33 単位の表

- 対象枚数：15枚（赤15枚。`data/staging/SD33.json` 全15枚中、既実装0枚）
- 節数：24節
- **読み** の行：0件（すべて Q&A・`CONFIRMED_RULES.md`・既存同文面で確定）

## 1. 部品の表

| # | 区分 | 部品 | 使うカード | 概要 |
|---|---|---|---|---|
| F1 | F | `costMod`（加算枝）の `minOriginalCost` 欄 | SD33-010 | 手札の「本来のコストがN以上」のスピリット召喚時にコストを加減する絞り込み欄を追加 |
| F2 | F | `fieldEvent`（`anySpiritVanished`）の `vanishedBy: "opponentEffect"` | SD33-011 | 相手の効果による自分のスピリットの消滅だけを拾う `vanishedBy` 値を追加 |
| N1 | N | 【走破】キーワード（`souha`）＋ `effectGrant` の `soulCoreIn` 条件・`atBattleEnd` の付与有効性チェック | SD33-X01 | `shared/keywords.ts` へ `souha` を登録し、`effectGrant` に封印中条件と重複付与許可（Q16805）、バトル終了時の付与元生存/封印継続チェック（Q16801）を追加 |

## 2. 単位の表

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
|---|---|---|---|
| u01 | SD33-001, SD33-002, SD33-003, SD33-004, SD33-005, SD33-006, SD33-007, SD33-008, SD33-009, SD33-012 | — | なし |
| u02 | SD33-010, SD33-011, SD33-013, SD33-014, SD33-X01 | F1, F2, N1 | なし |
