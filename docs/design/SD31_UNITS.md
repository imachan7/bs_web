# SD31 の実装単位（SD32 は docs/design/SD32_UNITS.md）

- 材料は `docs/design/SD31_PLAN_deck.md`・`docs/design/SD32_PLAN_deck.md`（処理順の表）、`data/staging/SD31.json`・`data/staging/SD32.json`（未取り込みの25枚だけ。再録の既存 cardId は対象外）。節の番号は PLAN の表の行（例: `SD31 001-1` ＝ SD31-001 の1行目、`SD32 X02-3` ＝ SD32-X02 の3行目）。
- デッキごとの枚数と節数：SD31 は16枚・26節（すべて緑。再録 `BS10-087` は対象外）、SD32 は9枚・21節（再録12枚 `BS04-082`・`BS12-009`・`BS14-X01`・`BS22-010`・`BS22-057`・`BS22-070`・`BS23-034`・`BS23-X04`・`BS24-102`・`BS24-107`・`P14-29`・`SD06-016` は対象外）。合計25枚・47節。全25枚が PLAN にちょうど1回ずつ、下の単位表にもちょうど1回ずつ入ることを機械で数えた。
- 公式Q&A（`docs/design/SD31_QA.md`・`docs/design/SD32_QA.md`、batspi Wiki の写し）と全行照合済み。Q&A・確定規則・既存カードの書き方で決まる行は読みを付けていない。残る読みは1行（下の一覧）。
- **カードを足す単位は同じ PR で画像も足す**（画像が git 管理外の場合はマージ直後に `npx tsx scripts/download-card-images.ts SD31` / `SD32` → `npx tsx scripts/optimize-card-images.ts` で取り込み、バケットへ上げる運用と合わせる）。
- 全単位共通の完了条件：表の全節を実装（書けない節は「未実装」と PR に明記し、黙って落とさない）、新しい部品・処理順が変わる節は動く／動かない場面を smoke に1つずつ、部品を戻すと落ちること、ソウルコアを動かす・見る節はソウルコアありの場面を1つ入れること、同じ PR で画像も足すこと、typecheck・validate 一式・smoke:quiet・build:client・codemap:check・coverage:check（基準を上げて吸収しない）。

## 1. 部品の表

表の「足りない部品」をまとめたもの。N は本当に新しい部品、F は既存の器に欄・軸を1つ足すもの。合計6件（N2件・F4件）。

### 本当に新しい部品（N）

| 部品 | 中身 | 使う節 |
|:--|:--|:--|
| N1 【ソウル神速】 | 新しいキーワード `Keyword` `soulSoku` と専用のフラッシュ召喚経路（`server/src/types/keyword.ts`・`server/src/logic/RuleValidator.ts`・`server/src/logic/GameEngine.ts`・`shared/types/gameAction.ts`）。お互いのアタックステップのフラッシュで手札から、リザーブのソウルコア1個のみで召喚コストを全額支払い（Q16765：通常コアでの支払い不可。軽減不要）、上に置く維持コアもリザーブのコアのみ使用する。既存の `soku` は【神速】扱いになり Q16766（「いいえ、扱いません」）に反し、`soulCoreOnlyCast` はマジック専用のため既存では書けない | SD31 X01-1 |

### 既存の器に欄・軸を足す（F）

| 部品 | 中身 | 使う節 |
|:--|:--|:--|
| F1 `timedEffect` の「次の『相手のリフレッシュステップ』が終了するまで回復できない」寿命 | `TimedEffectDuration` に「次の相手のリフレッシュステップ終了まで」を表す寿命（例: `"untilNextOpponentRefreshEnd"`）を追加し、`cantRefresh` と組み合わせてリフレッシュステップの回復も効果による回復も防ぐ（`server/src/types/cantRefresh.ts`・`server/src/logic/actions/timedEffect.ts`・`shared/rules/cantRefresh.ts`・`server/src/logic/PhaseManager.ts`）。既存の `duration: "nextRefresh"` は `shared/rules/cantRefresh.ts:32` で効果による回復を除外し、`PhaseManager.ts:103` でステップ開始時に消費されるため、ステップ終了まで効果回復も止める挙動を書けない | SD31 013-1 |

## 2. 単位の表

1単位＝新しい部品2〜3個まで・カード8枚まで。全25枚がちょうど1回ずつ入ることを機械確認済み。データファイルは `data/cards/SD31-u<NN>.json` / `data/cards/SD32-u<NN>.json`。smoke の part 番号は実装に着手するときに、origin/main と開いている PR の最大の次を使う（並行の作業と重なるため、ここでは決めない）。

| 単位 | カード | 新しい部品 | 依存（先にマージ） | part |
|:--|:--|:--|:--|:--|
| u01 | SD31-001 甲蛾忍ノミカゲ・SD31-002 甲蛾忍ナミテント・SD31-003 忍法師ヒグラシ・SD31-004 異牙忍カタナゼル・SD31-005 シノビコガネ・SD31-006 甲蛾忍ギリゾウ・SD31-007 風魔ベニマトイ・SD31-008 異牙忍センドウギツネ | なし | なし | 実装時 |
| u02 | SD31-009 風魔上忍ハイウインド・SD31-010 忍将軍クロハガネ・SD31-011 異牙上忍ヒョウソウガ・SD31-012 テッポウナナフシ・SD31-014 千枚手裏剣・SD31-015 双身転化 | なし（※`009-2` 実装時に `bounce.ts:174` の `returnOwnAsCost` が実際に戻したときだけ `recordMoved` するかを点検・必要なら修正） | なし | 実装時 |
| u03 | SD31-013 土遁之術・SD31-X01 烈風忍者キリカゲ | N1・F1 | なし | 実装時 |

## 3. rules-check lint について

- MCP の `run` コマンドには `rules-check` が含まれていないため、`npx tsx scripts/rules-check.ts lint docs/design/SD31_PLAN_deck.md docs/design/SD32_PLAN_deck.md` は未実行。PR 作成・確認時に依頼者側で実行する。
- なお、`scripts/rules-check.ts` は `SD` 接頭辞の行IDを読めない不具合（#1294 で修正予定）があるため、両 PLAN の表の行IDは `001-1`・`X01-1` の形式で揃えている。実行時に空振り（0件読み取り）した場合は #1294 起因であることを記録する。
- 目視確認として、`docs/design/CONFIRMED_RULES.md` に挙げられた `ng=` 語句を避ける書き方になっていること、全47節に根拠と確認テストがあることを確認済み。


