# WAVE1 神話ブレイヴ・【転神】 BS49（30枚）実装の単位（計30枚・8単位）

- 対象：BS49 の神話ブレイヴ・【転神】関連 **30枚**（`BS49-005`・`015`・`022`・`028`・`034`・`045`・`048`・`050`・`056`・`057`・`059`・`063`・`068`・`072`・`077`・`078`・`079`・`080`・`081`・`082`・`083`・`084`・`085`・`086`・`RV002`・`RV007`・`X07`・`X09`・`XX01`・`XX02`）。
- 方針：1単位あたり**新規部品は最大3種まで、カードは3〜8枚**。単位どうしで触るエンジンファイルが極力重ならないよう分割し、重なるファイルについては着手順を明記した。
- **全体前提**：`b01`・`b02`・`b03`・`b05` の一部が使う `CardPick.sagaOnly`（WS-1）は work `e`（`feat/wave1-saga-pick`）で実装中。`b04` の `BS49-XX01` が使う `transferGrandwalkerBraveToSelf`（WS-13）は `WAVE1_SAGA_UNITS.md` の `u04` と共通。

## 単位一覧

| 単位 | 枚数 | 新規部品 | 対象カード | 触るファイル（エンジン＋カード＋smoke） | 前提・着手順 |
|---|---:|---|---|---|---|
| **b01** | 7 | なし（既存＋`CardPick.sagaOnly`） | `BS49-005` `BS49-015` `BS49-056` `BS49-057` `BS49-059` `BS49-068` `BS49-RV002` | `data/cards/BS49-saga01.json`, `scripts/smoke/part*.ts`（新規） | `feat/wave1-saga-pick`（`CardPick.sagaOnly`）合流後すぐ並行可。エンジン変更なし |
| **b02** | 3 | なし（既存のみ） | `BS49-077` `BS49-079` `BS49-081` | `data/cards/BS49-saga02.json`, `scripts/smoke/part*.ts`（新規） | いつでも並行可。エンジン変更なし |
| **b03** | 4 | WSB-1, WSB-2 | `BS49-022` `BS49-045` `BS49-048` `BS49-050` | `server/src/types/effectCounter.ts`, `server/src/types/auraCounter.ts`, `server/src/types/effectDefCost.ts`, `server/src/types/effectDef.ts`, `server/src/types/constraintDef.ts`, `server/src/logic/counters.ts`, `server/src/logic/blockDeclared.ts`, `shared/rules/bp.ts`, `shared/rules/cost.ts`, `shared/rules/entryActive.ts`, `shared/rules/keywords.ts`, `shared/rules/constraints.ts`, `data/cards/BS49-saga03.json`, `scripts/smoke/part*.ts`（新規） | **先頭グループ**。`b04`・`b05`・`b06`・`b07`・`b08` の一部と型ファイルが重なるため先にマージすると安全 |
| **b04** | 3 | WSB-3, WSB-4, WSB-5（＋WS-13 拡張） | `BS49-028` `BS49-034` `BS49-XX01` | `server/src/types/moveCardsAction.ts`, `server/src/logic/actions/moveCards.ts`, `server/src/logic/actions/tegamotoFaceDown.ts`, `shared/rules/payMoveCards.ts`, `server/src/types/effectActionReturn.ts`, `server/src/logic/actions/bounce.ts`, `shared/rules/sagaBrave.ts`, `server/src/types/type.ts`, `server/src/logic/payment.ts`, `server/src/logic/actions/coreMove.ts`, `shared/rules/constraints.ts`, `server/src/types/effectActionBrave.ts`, `server/src/logic/actions/brave.ts`, `data/cards/BS49-saga04.json`, `scripts/smoke/part*.ts`（新規） | 前提：PR #2407（`moveCards.ts` / `tegamotoFaceDown.ts`）合流後、かつ `b03` の後（`shared/rules/constraints.ts`）。`WS-13`（`u04`）合流後に `BS49-XX01` を合わせる |
| **b05** | 4 | WSB-6, WSB-7 | `BS49-063` `BS49-072` `BS49-078` `BS49-RV007` | `server/src/types/effectDefOpenedBy.ts`, `server/src/logic/actions/revealAction.ts`, `server/src/logic/summon.ts`, `shared/rules/cardPick.ts`, `shared/rules/grandwalker.ts`, `shared/rules/entryActive.ts`, `server/src/types/targetFilter.ts`, `server/src/types/effectDefSelfSummon.ts`, `server/src/types/globalConstraint.ts`, `server/src/logic/fieldEventTriggers.ts`, `server/src/logic/lifeDamage.ts`, `shared/rules/targetFilter.ts`, `shared/rules/lifeGuard.ts`, `shared/rules/summonMode.ts`, `data/cards/BS49-saga05.json`, `scripts/smoke/part*.ts`（新規） | 前提：`feat/wave1-saga-pick`（`revealAction.ts`・`cardPick.ts`）および `feat/bs49-gw-u08`（`summon.ts`・`fieldEventTriggers.ts`・`summonMode.ts`）合流後、かつ `b03` の後（`entryActive.ts`） |
| **b06** | 3 | WSB-9, WSB-10, WSB-12 | `BS49-082` `BS49-083` `BS49-085` | `shared/rules/pierce.ts`, `shared/rules/immunity.ts`, `server/src/types/effectDefContinuous.ts`, `server/src/logic/actions/exhaustRefresh.ts`, `server/src/logic/actions/bounce.ts`, `server/src/logic/removal.ts`, `server/src/types/globalConstraint.ts`, `server/src/logic/actions/coreMove.ts`, `server/src/logic/actions/pay.ts`, `server/src/logic/grandwalker/skill.ts`, `server/src/logic/attackDeclared.ts`, `shared/rules/constraints.ts`, `shared/rules/grandwalker.ts`, `data/cards/BS49-saga06.json`, `scripts/smoke/part*.ts`（新規） | 前提：`b04` の後（`bounce.ts`・`coreMove.ts`・`constraints.ts`）、`b05` の後（`globalConstraint.ts`・`grandwalker.ts`） |
| **b07** | 3 | WSB-8, WSB-13 | `BS49-080` `BS49-086` `BS49-X09` | `server/src/types/globalConstraint.ts`, `server/src/types/effectDefCost.ts`, `server/src/logic/grandwalker/skill.ts`, `server/src/logic/grandwalker/tenshin.ts`, `shared/rules/grandwalker.ts`, `data/cards/BS49-saga07.json`, `scripts/smoke/part*.ts`（新規） | 前提：`b03` の後（`effectDefCost.ts`）、`b06` の後（`globalConstraint.ts`・`grandwalker/skill.ts`・`shared/rules/grandwalker.ts`）。`BS49-X09` は既存部品のみだが創界神テストをまとめて実施 |
| **b08** | 3 | WSB-11, WSB-14 | `BS49-084` `BS49-XX02` `BS49-X07` | `server/src/types/effectDefSymbol.ts`, `server/src/logic/state/continuous.ts`, `shared/rules/symbols.ts`, `server/src/types/effectAction.ts`, `server/src/types/effectDef.ts`, `server/src/logic/grandwalker/skill.ts`, `shared/rules/activation.ts`, `data/cards/BS49-saga08.json`, `scripts/smoke/part*.ts`（新規） | 前提：`b03` の後（`effectDef.ts`）、`b07` の後（`grandwalker/skill.ts`）、`feat/tenshin-ui` 合流後（`shared/rules/activation.ts`）。`BS49-X07` は既存部品のみ |

## ファイル重複と推奨マージ順

完全に独立して並行着手できる組と、重複ファイルを避ける順序は次の通り：

1. **即時並行（エンジン変更なし）**：`b02`（今すぐ可）、`b01`（`feat/wave1-saga-pick` 合流後すぐ可）
2. **第1波**：`b03`（`effectDef.ts`・`effectDefCost.ts`・`entryActive.ts`・`constraints.ts` の起点）
3. **第2波（`b03` 合流後、互いに並行可）**：
   - `b04`（`bounce.ts`・`coreMove.ts`・`constraints.ts`）
   - `b05`（`revealAction.ts`・`globalConstraint.ts`・`grandwalker.ts`・`entryActive.ts`）
   - ※ `b04` と `b05` は触るエンジンファイルが**一切重複しない**ため完全並行可。
4. **第3波（`b04`・`b05` 合流後）**：`b06`（`bounce.ts`・`coreMove.ts`・`constraints.ts`・`globalConstraint.ts`・`grandwalker/skill.ts`）
5. **第4波（`b06` 合流後）**：`b07`（`globalConstraint.ts`・`grandwalker/skill.ts`・`shared/rules/grandwalker.ts`）
6. **第5波（`b07` 合流後）**：`b08`（`grandwalker/skill.ts`・`continuous.ts`・`activation.ts`）

## 枚数検算

- `b01`(7) + `b02`(3) + `b03`(4) + `b04`(3) + `b05`(4) + `b06`(3) + `b07`(3) + `b08`(3) = **30枚**
- 新規部品：`b03`(WSB-1, 2) + `b04`(WSB-3, 4, 5) + `b05`(WSB-6, 7) + `b06`(WSB-9, 10, 12) + `b07`(WSB-8, 13) + `b08`(WSB-11, 14) = **14種（WSB-1〜WSB-14）**
