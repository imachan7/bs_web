# WAVE1 神話ブレイヴ・【転神】 実装の単位（計47枚・8単位）

- 対象：BS48（34枚）・SD48（12枚）・SD49（1枚）の計47枚。
- 先頭（`u01`・`u02`）に既存部品だけで書ける19枚を置き、その後は足りない部品（`WS-1`〜`WS-14`）ごとに、1単位あたり新規部品3個以下かつ並行実装でエンジンファイルが衝突しないよう分割した。
- **並行実装の注意**：`u01`・`u02` はエンジン変更なしのためいつでも並行可。`u04`・`u07` は `u03`（`WS-1`・`WS-2`）のマージ後に着手する。`u05` と `u08` は `server/src/types/globalConstraint.ts` が1行追加で重なるのみ、`u04` と `u06` は `server/src/types/effectDefContinuous.ts` が1行追加で重なるのみ（どちらも共用体への1行追加で解決可能）。

| 単位 | 枚数 | 新規部品 | 対象カード | 触るエンジンファイル | 前提・備考 |
|---|---:|---|---|---|---|
| **u01** | 13 | なし（既存のみ） | `BS48-003` `BS48-008` `BS48-017` `BS48-048` `BS48-053` `BS48-073` `BS48-074` `BS48-076` `BS48-078` `BS48-079` `BS48-080` `BS48-082` `BS48-083` | なし（カードデータ＋smokeのみ） | BS48 既存部品のみのスピリット5枚・神話ブレイヴ8枚 |
| **u02** | 6 | なし（既存のみ） | `BS48-X08` `BS48-X09` `SD48-007` `SD48-011` `SD48-012` `SD48-X03` | なし（カードデータ＋smokeのみ） | 【転神】創界神3枚＋SD48既存部品のみ3枚 |
| **u03** | 16 | WS-1, WS-2 | `BS48-012` `BS48-023` `BS48-029` `BS48-035` `BS48-042` `BS48-043` `BS48-044` `BS48-055` `BS48-063` `BS48-068` `BS48-RV007` `BS48-RV012` `SD48-002` `SD48-005` `SD48-006` `SD48-008` | `shared/rules/sagaBrave.ts`, `server/src/types/cardPick.ts`, `shared/rules/cardPick.ts`, `shared/rules/level.ts`, `server/src/types/targetFilter.ts`, `server/src/types/grandwalkerAction.ts`, `server/src/types/ifCond.ts`, `server/src/types/auraCondition.ts`, `server/src/types/effectDefContinuous.ts`, `shared/rules/targetFilter.ts`, `shared/rules/grandwalker.ts`, `shared/rules/bp.ts`, `shared/rules/immunityCondition.ts`, `server/src/logic/actions/ifAction.ts`, `server/src/logic/actions/deckMill.ts` | 神話ブレイヴ判定（`braveKind: "saga"`）の共通基盤。`u04`・`u07` の前提 |
| **u04** | 4 | WS-3, WS-4, WS-13 | `SD48-001` `SD48-004` `SD48-X01` `SD48-X02` | `server/src/types/effectDefContinuous.ts`, `shared/rules/bp.ts`, `shared/rules/lend.ts`, `server/src/logic/triggers.ts`, `server/src/logic/state/continuous.ts`, `server/src/types/effectActionBrave.ts`, `server/src/logic/actions/brave.ts` | 前提：`u03`（WS-1・WS-2）。SD48 の【転神】参照・6色シンボル扱い・創界神からの直接合体 |
| **u05** | 3 | WS-6, WS-9, WS-14 | `BS48-075` `BS48-084` `SD49-005` | `server/src/types/globalConstraint.ts`, `server/src/logic/removal.ts`, `shared/rules/activationUseFee.ts`, `server/src/logic/blockDeclared.ts`, `server/src/logic/PhaseManager.ts` | `u03` と独立して並行可。`globalConstraint` 拡張3種（消滅/創界神抑制・アタック中バースト課金・フラッシュ②スキップ） |
| **u06** | 2 | WS-7, WS-12 | `BS48-077` `BS48-X07` | `server/src/types/grandwalkerAction.ts`, `server/src/types/effectDefContinuous.ts`, `shared/rules/grandwalker.ts`, `server/src/logic/grandwalker/skill.ts` | `u03` と独立して並行可（`grandwalker/skill.ts` に集中） |
| **u07** | 2 | WS-5, WS-8 | `BS48-015` `BS48-081` | `server/src/types/effectAction.ts`, `server/src/logic/actions/fireEffect.ts`, `server/src/logic/magic/cast.ts`, `server/src/logic/fieldEventTriggers.ts` | 前提：`u03`（`BS48-015` が WS-2 を使用）。効果再発揮系2種 |
| **u08** | 1 | WS-10, WS-11 | `BS48-085` | `server/src/types/globalConstraint.ts`, `shared/rules/lifeToll.ts`, `server/src/logic/lifeToll.ts`, `server/src/types/fieldEvent.ts`, `server/src/logic/grandwalker/tenshin.ts` | `u03` と独立して並行可。`lifeToll` 拡張＋`ownTenshin` 誘発 |

## 商品別内訳（検算）

- **BS48（34枚）**：`u01`(13) + `u02`(2: X08, X09) + `u03`(12) + `u05`(2: 075, 084) + `u06`(2: 077, X07) + `u07`(2: 015, 081) + `u08`(1: 085) = **34枚**
- **SD48（12枚）**：`u02`(4: 007, 011, 012, X03) + `u03`(4: 002, 005, 006, 008) + `u04`(4: 001, 004, X01, X02) = **12枚**
- **SD49（1枚）**：`u05`(1: 005) = **1枚**
- **合計**：34 + 12 + 1 = **47枚**
