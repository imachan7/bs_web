# SD31・SD32 の実装単位

- 材料は `docs/design/SD31_PLAN.md`・`docs/design/SD32_PLAN.md`（処理順の表）、`data/staging/SD31.json`・`data/staging/SD32.json`（未取り込みの25枚だけ。再録の既存 cardId は対象外）。節の番号は PLAN の表の行（例: `SD31 001-1` ＝ SD31-001 の1行目、`SD32 X02-3` ＝ SD32-X02 の3行目）。
- デッキごとの枚数と節数：SD31 は16枚・26節（すべて緑。再録 `BS10-087` は対象外）、SD32 は9枚・21節（再録12枚 `BS04-082`・`BS12-009`・`BS14-X01`・`BS22-010`・`BS22-057`・`BS22-070`・`BS23-034`・`BS23-X04`・`BS24-102`・`BS24-107`・`P14-29`・`SD06-016` は対象外）。合計25枚・47節。全25枚が PLAN にちょうど1回ずつ、下の単位表にもちょうど1回ずつ入ることを機械で数えた。
- 公式Q&A（`docs/design/SD31_QA.md`・`docs/design/SD32_QA.md`、batspi Wiki の写し）と全行照合済み。Q&A・確定規則・既存カードの書き方で決まる行は読みを付けていない。残る読みは1行（下の一覧）。
- **カードを足す単位は同じ PR で画像も足す**（画像が git 管理外の場合はマージ直後に `npx tsx scripts/download-card-images.ts SD31` / `SD32` → `npx tsx scripts/optimize-card-images.ts` で取り込み、バケットへ上げる運用と合わせる）。
- 全単位共通の完了条件：表の全節を実装（書けない節は「未実装」と PR に明記し、黙って落とさない）、新しい部品・処理順が変わる節は動く／動かない場面を smoke に1つずつ、部品を戻すと落ちること、ソウルコアを動かす・見る節はソウルコアありの場面を1つ入れること、同じ PR で画像も足すこと、typecheck・validate 一式・smoke:quiet・build:client・codemap:check・coverage:check（基準を上げて吸収しない）。

## ユーザー確認待ちの読み（1行）

1. SD31 X01-1（烈風忍者キリカゲ【ソウル神速】）：①余分コストが掛かっているときもリザーブのソウルコア1個で全額払えるか、あるいは余分コストは別途リザーブから払うか（通常のコスト支払いと同じく余分コストは別途リザーブから払う読み）。②上に置くコアはリザーブから1個以上好きな数（Lv2・Lv3分も）置けるか（個数指定が無いため、通常の神速と同じくリザーブから1個以上好きな数置ける読み）。

## 1. 部品の表

表の「足りない部品」をまとめたもの。N は本当に新しい部品、F は既存の器に欄・軸を1つ足すもの。合計6件（N2件・F4件）。

### 本当に新しい部品（N）

| 部品 | 中身 | 使う節 |
|:--|:--|:--|
| N1 【ソウル神速】 | 新しいキーワード `Keyword` `soulSoku` と専用のフラッシュ召喚経路（`server/src/types/keyword.ts`・`server/src/logic/RuleValidator.ts`・`server/src/logic/GameEngine.ts`・`shared/types/gameAction.ts`）。お互いのアタックステップのフラッシュで手札から、リザーブのソウルコア1個のみで召喚コストを全額支払い（Q16765：通常コアでの支払い不可。軽減不要）、上に置く維持コアもリザーブのコアのみ使用する。既存の `soku` は【神速】扱いになり Q16766（「いいえ、扱いません」）に反し、`soulCoreOnlyCast` はマジック専用のため既存では書けない | SD31 X01-1 |
| N2 自分のシンボルの色数カウント＋【六天連鎖】ラベル | 自分のフィールドにあるシンボルから作れる異なる色の最大数を数える共通ヘルパ（`shared/rules/symbols.ts`）。2色以上として扱うシンボル1つはどれか1色だけ数える（1シンボル1色の二部グラフ最大マッチング、Q26613・Q16780・Q16787・Q16788）かつ究極シンボルは数えない（Q16781・Q16789）。これを `EffectCounter`（例: `ownSymbolColors`、`server/src/types/effectCounter.ts`）と `AuraCondition`（例: `ownSymbolColorsAtLeast`、`server/src/types/auraCondition.ts`）から読めるようにする。あわせて `Keyword` に `rokutenRensha` を `LABELED_KEYWORDS` として登録する（Q16785：【連鎖】としては扱わないため既存の `rensa` は流用不可） | SD32 007-1・SD32 X01-1・SD32 X02-2 |

### 既存の器に欄・軸を足す（F）

| 部品 | 中身 | 使う節 |
|:--|:--|:--|
| F1 `timedEffect` の「次の『相手のリフレッシュステップ』が終了するまで回復できない」寿命 | `TimedEffectDuration` に「次の相手のリフレッシュステップ終了まで」を表す寿命（例: `"untilNextOpponentRefreshEnd"`）を追加し、`cantRefresh` と組み合わせてリフレッシュステップの回復も効果による回復も防ぐ（`server/src/types/cantRefresh.ts`・`server/src/logic/actions/timedEffect.ts`・`shared/rules/cantRefresh.ts`・`server/src/logic/PhaseManager.ts`）。既存の `duration: "nextRefresh"` は `shared/rules/cantRefresh.ts:32` で効果による回復を除外し、`PhaseManager.ts:103` でステップ開始時に消費されるため、ステップ終了まで効果回復も止める挙動を書けない | SD31 013-1 |
| F2 `costMod`（`mode: "set"`）の `cardName`（カード名完全一致）軸 | `EffectDefCostMod` の `mode: "set"` にカード名完全一致の `cardName?: string` を追加し、`shared/cost.ts` の `zoneCardCostAs` / `costSetOverride` で照合する（`server/src/types/effectDefCost.ts`・`shared/cost.ts`）。既存の `mode: "set"` は部分一致の `nameContains` しか持たないため「天魔王ゴッド・ゼクス」完全一致を正確に絞れない（なお `shared/cost.ts:1060` で `costSetOverride` の後に軽減が掛かる点は既存で Q16773 と一致） | SD32 002-2 |
| F3 `TargetFilter` の `minColors` 軸 | `TargetFilter` に `minColors?: number` を追加し、`shared/rules/targetFilter.ts` で対象インスタンスの現在色数（`instColors(...).length >= filter.minColors`）を判定する（`server/src/types/targetFilter.ts`・`shared/rules/targetFilter.ts`）。`aura.filter`（SD32 004-3）と `fieldEvent.subjectFilter`（SD32 X02-3）の両方で共通に使える | SD32 004-3・SD32 X02-3 |
| F4 `return`（`to: "hand"`）の `coresToTrash` 軸 | `return` アクション（`to: "hand"`）に、手札に戻したスピリット／アルティメットのコアすべて（ソウルコア含む）をリザーブではなく持ち主のトラッシュに送る軸（例: `coresToTrash?: true`）を追加し、`waiting`（`BounceWaiting`）経由で `flushBounces` でトラッシュへ送る（`server/src/types/effectAction.ts`・`server/src/types/cardInstance.ts`・`server/src/logic/actions/bounce.ts`・`server/src/logic/removal.ts`）。既存の `flushBounces` は常にリザーブへ送るため書けない | SD32 X01-1 |

## 2. 単位の表

1単位＝新しい部品2〜3個まで・カード8枚まで。全25枚がちょうど1回ずつ入ることを機械確認済み。データファイルは `data/cards/SD31-u<NN>.json` / `data/cards/SD32-u<NN>.json`。smoke の part 番号は実装に着手するときに、origin/main と開いている PR の最大の次を使う（並行の作業と重なるため、ここでは決めない）。

| 単位 | カード | 新しい部品 | 依存（先にマージ） | part |
|:--|:--|:--|:--|:--|
| u01 | SD31-001 甲蛾忍ノミカゲ・SD31-002 甲蛾忍ナミテント・SD31-003 忍法師ヒグラシ・SD31-004 異牙忍カタナゼル・SD31-005 シノビコガネ・SD31-006 甲蛾忍ギリゾウ・SD31-007 風魔ベニマトイ・SD31-008 異牙忍センドウギツネ | なし | なし | 1443 |
| u02 | SD31-009 風魔上忍ハイウインド・SD31-010 忍将軍クロハガネ・SD31-011 異牙上忍ヒョウソウガ・SD31-012 テッポウナナフシ・SD31-014 千枚手裏剣・SD31-015 双身転化 | なし（※`009-2` 実装時に `bounce.ts:174` の `returnOwnAsCost` が実際に戻したときだけ `recordMoved` するかを点検・必要なら修正） | なし | 1444 |
| u03 | SD31-013 土遁之術・SD31-X01 烈風忍者キリカゲ | N1・F1 | なし | 1445 |
| u04 | SD32-001 さまよう甲冑・SD32-002 イチバンスピアー・SD32-003 機巧武者ジャコ・SD32-004 機巧武者イテカゼ・SD32-005 折神アントラー・SD32-006 朱に染まる六天城 | F2・F3 | なし | 1446 |
| u05 | SD32-007 魔王刃・SD32-X01 黒皇武将ダークネス・グリフォン・SD32-X02 天魔王ゴッド・ゼクス | N2・F4 | u03・u04（u03 と `server/src/types/keyword.ts` で競合、u04 の F3 `TargetFilter.minColors` を `SD32 X02-3` が使用） | 1447 |

## 3. rules-check lint について

- MCP の `run` コマンドには `rules-check` が含まれていないため、`npx tsx scripts/rules-check.ts lint docs/design/SD31_PLAN.md docs/design/SD32_PLAN.md` は未実行。PR 作成・確認時に依頼者側で実行する。
- なお、`scripts/rules-check.ts` は `SD` 接頭辞の行IDを読めない不具合（#1294 で修正予定）があるため、両 PLAN の表の行IDは `001-1`・`X01-1` の形式で揃えている。実行時に空振り（0件読み取り）した場合は #1294 起因であることを記録する。
- 目視確認として、`docs/design/CONFIRMED_RULES.md` に挙げられた `ng=` 語句を避ける書き方になっていること、全47節に根拠と確認テストがあることを確認済み。


## 他の弾との共通部品

- N2（自分のシンボルの色数＋【六天連鎖】）は BS34-X?（【六天連鎖：条件《シンボル2色》】）でも使う。BS34 の単位表（#1293）と同じ部品として1回だけ作る。先に着手する側が作り、もう片方は依存に書く
