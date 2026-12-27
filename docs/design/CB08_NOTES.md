# CB08 部品下調べメモ

対象：`docs/design/CB08_PARTS.md` の `FCB08-1`〜`FCB08-26`（部品待ち37枚）および未実装4節（`CB08-049`・`059`・`066`・`075`）。
基準ブランチ：`docs/cb08-notes`（`88354799c`）。コード・データ未変更。

---

## FCB08-1 自デッキ枚数カウンタ（`ownDeck`）＋ `burstSetImmunity` のデッキ枚数条件

対象：`CB08-010` #2、`CB08-011` #1、`CB08-X02` #3

1. **今ある仕組みで書けないか**
   - `EffectCounter`（`server/src/types/effectCounter.ts:9`）：`"ownHand"`・`"ownReserve"` 等はあるが自分のデッキ残枚数を返す軸が無い。
   - `burstSetImmunity`（`server/src/types/effectDef.ts:98`）：`condition?: CardPick`（自トラッシュ参照）と `grandwalkers?: GrandwalkerPick` しかなく、自デッキ枚数の条件が無い。
   - `timedEffect` の `symbolAdd`（`server/src/types/timedContent.ts:56-57`）：`countCounter` / `liveCounter` がすでに `EffectCounter` を受け付けるため、`EffectCounter` に `"ownDeck"` を足すだけで `CB08-X02` #3 の `liveCounter: { div: ["ownDeck", 10] }`（または `countCounter`）と `CB08-010` #2 の `if { count: "ownDeck", atLeast: 20 }` は両方書ける。PARTS の案にある「`addSymbol` の `per` 対応」は不要（`symbolAddGrant.counter?: EffectCounter` も既存 `server/src/types/effectDefSymbol.ts:30` にある）。
2. **型の形**
   ```ts
   // server/src/types/effectCounter.ts (EffectCounter に1行追加)
   | "ownDeck"
   // server/src/types/effectDef.ts (burstSetImmunity に1行追加)
   ownDeckAtLeast?: number
   ```
3. **差し込む場所**
   - `server/src/logic/effectCounters.ts:countEffectCounter`（`"ownHand"` の隣に `if (counter === "ownDeck") return state.players[owner].deck.length`）。`EffectCounter` の読み手は `countEffectCounter` 1か所に集約されている（呼び出し元は `EffectModules.ts`・`ifCond.ts`・`state/continuous.ts`・`actions/*`・`summonGate.ts` 等、計24ファイル）。
   - `shared/rules/level.ts:isBurstSetImmune`（`if (found.ownDeckAtLeast !== undefined && deckCountOf(board.players[holderPid]) < found.ownDeckAtLeast) return false`）。画面とサーバー両方が読むため `shared/rules/level.ts` に置き、`shared/board.ts:deckCountOf` を使う。
   - `isBurstSetImmune` の全読み手（2か所）：`shared/rules/level.ts:isBurstSetDiscardImmune`（239行）、`server/src/logic/keywords/burst.ts:isBurstSetImmune`（485行ラッパー経由で全バースト操作が参照）。
4. **まねするカード**
   - `CB06-005`（`data/cards/CB06-u01.json:338`）：`{ "id": "CB06-005-e1", "kind": "burstSetImmunity", "from": "opponent", "condition": { "family": "仮面" } }`
   - `BSC30-X01`（`data/cards/BSC30.json:2632`）：`{ "type": "symbolAdd", "color": "red", "liveCounter": { "opponentSpirits": { "kinds": ["spirit", "ultimate"], "maxBp": 15000 } } }`
5. **気をつける場面**
   - `CB08-010`・`CB08-011`・`CB08-X02` の該当節には個別の公式Q&Aなし（`CB08-010` Q13545・`CB08-011` Q13546・`CB08-X02` Q13637 は汎用編参照のみ）。なお `CB08-X02` #3 の『このスピリットのアタック時』がアタック中のデッキ枚数変化に追随するなら `liveCounter`、宣言時固定なら `countCounter` になる（未決事項へ記載）。

---

## FCB08-2 お互いの【チェンジ】効果発揮後イベント（`anyChangeResolved`）

対象：`CB08-014` #1・#3

1. **今ある仕組みで書けないか**
   - `FIELD_EVENTS` の `"opponentSpiritSwapped"`（`server/src/types/fieldEvent.ts:85`）：相手のスピリットが実際に入れ替わったときしか発火せず、自分の【チェンジ】や「破棄した（入れ替えなかった）」場合を拾えない。
   - `freeSummonFromHand` の `"opponentKourinEffectResolved"`（`server/src/types/effectDefSelfSummon.ts:346`）：《煌臨》専用で、【チェンジ】効果発揮後は発火しない。
   - `kourinFromHandOnEvent` の `"ownAccelResolved"`（`server/src/logic/handFreeSummon.ts:1050`）：【アクセル】かつ《煌臨》専用で、お互いの【チェンジ】・通常召喚・`fieldEvent` に対応しない。
2. **型の形**
   ```ts
   // server/src/types/fieldEvent.ts (FIELD_EVENTS に追加)
   "anyChangeResolved",
   // server/src/types/effectDefSelfSummon.ts (freeSummonFromHand の共用体に追加)
   | { id: string; kind: "freeSummonFromHand"; event: "anyChangeResolved"; phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }; pay: EffectPay }
   ```
   ※ `phaseTurn` と `pay` は省略すると条件抜け・無償誤爆になるため必須。
3. **差し込む場所**
   - 発火点（【チェンジ】解決末尾＝破棄・入れ替え・`finishMagicUse` 完了後）：`server/src/logic/keywords/change.ts:resolveChangeSwap`（49行・77行の非対話完了後）および `changeSwapInternalHandler`（215行・220行・225行の対話完了後）、または `server/src/logic/magic/inUse.ts:finishMagicUse` で【チェンジ】由来の `MagicInUseEntry` 完了時に1か所で発火させる形が安全（経路ごとに書き足さない原則＝`WORKER_RULES.md:43`）。
   - `server/src/logic/handFreeSummon.ts` に `anyChangeResolvedHandItems(state, pid)` を追加し、`server/src/logic/fieldEventTriggers.ts:fireFieldEventTriggers`（1131行付近、`opponentKourinEffectResolvedHandItems` と同じ並び）で両陣営の手札アイテムを `extraItems` に合流させる。
   - `FIELD_EVENTS` の読み手（全件）：`server/src/types/fieldEvent.ts`、`scripts/validate-cards.ts`（`FIELD_EVENTS` 配列を自動参照）、`server/src/logic/fieldEventTriggers.ts`（発火側が渡す）。画面（`shared/`・`public/`）での直接判定は不要（サーバーが誘発キュー・確認 UI を出す）。
4. **まねするカード**
   - `fieldEvent` + `freeSummonFromHand` 合流の例：`server/src/logic/fieldEventTriggers.ts:1131`（`opponentKourinEffectResolvedHandItems`）および `server/src/logic/handFreeSummon.ts:425`。
5. **気をつける場面**
   - `CB08-014` は公式Q&Aなし。入れ替えを行わず【チェンジ】カードを破棄した場合も「【チェンジ】の効果発揮後」に含まれる点に注意（`swapCardWithFieldSpirit` の中ではなく【チェンジ】解決の出口で発火させる）。

---

## FCB08-3 `symbolWhenSummoning` の【チェンジ】使用対応＋複数色各1シンボル追加

対象：`CB08-017` #2

1. **今ある仕組みで書けないか**
   - `symbolWhenSummoning`（`server/src/types/effectDefCost.ts:9`）：(a) `activeSummoningSymbolEffects`（`shared/cost.ts:1469`）が召喚の `effectiveCost` からしか呼ばれず、【チェンジ】のコスト計算 `handAbilityEffectiveCost`（`shared/cost.ts:1770`）から呼ばれない。(b) `color: Color[]` は「1つのシンボルが配列のどれか1色として使える（OR）」意味（`shared/cost.ts:1553`）であり、「赤と紫を1つずつ（計2シンボル）追加」を表せない。
   - `symbolAddGrant`（`server/src/types/effectDefSymbol.ts:19`）：`summonReductionOnly` + `summonedPick` は召喚時のみで【チェンジ】使用に対応せず、複数色各1つを1エントリで足す形でもない。
   - **小さく済む案**：複数色各1シンボル追加は、`symbolWhenSummoning` エントリを赤1つ・紫1つの2エントリに分ければ `symbols` 欄を増やさずに書ける（ただし `CB08-017` #2 のように同一条件の1節なので `symbols?: SymbolMark[]` を足すか、2エントリに分けるかは選択。`alsoOnChangeCardFilter?: CardPick` は必須で必要）。なお `alsoOnChange` を足すなら `kind: "symbolWhenSummoning"` に `alsoOnChange?: { pick: CardPick }` を足し、`handAbilityEffectiveCost` に `isChange`（または `effect`）を渡すのが最小。
2. **型の形**
   ```ts
   // server/src/types/effectDefCost.ts (symbolWhenSummoning に追加)
   alsoOnChangePick?: CardPick // 指定時は条件に合うカードの【チェンジ】使用時の軽減計算でも追加する
   addColors?: Color[] // 指定時は color の代わりに配列の各色を1シンボルずつ追加する（例: ["red", "purple"]）
   ```
   ※ `color` と `addColors` は判別共用体（`{ color: ...; addColors?: never } | { addColors: Color[]; color?: never }`）にして誤記を塞ぐ。
3. **差し込む場所**
   - **共有判定（画面とサーバー共通）**：`shared/cost.ts:activeSummoningSymbolEffects`（1469行）に `mode: "summon" | "change"` を受け取れるようにし、`shared/cost.ts:handAbilityEffectiveCost`（1770行）で【チェンジ】の軽減計算時にも呼び出す。
   - `handAbilityEffectiveCost` の全呼び出し元（8か所）：
     1. `shared/rules/handUsage.ts:528`（手札【チェンジ】/【アクセル】候補）
     2. `shared/rules/handUsage.ts:726`（トラッシュ等からの候補）
     3. `public/src/ui/play.ts:594`（手札使用コスト表示）
     4. `public/src/ui/play.ts:621`（トラッシュ使用コスト表示）
     5. `server/src/logic/handAbilityGate.ts:51`（使用可否検証）
     6. `server/src/logic/keywords/change.ts:129`（【チェンジ】実行時のコスト支払い）
     7. `server/src/logic/keywords/accelUse.ts:245`（【アクセル】実行）
     8. `server/src/logic/keywords/revealedAccel.ts:224`・`server/src/logic/magic/negate.ts:346`（割り込み/オープン【アクセル】）
   - ※ `handAbilityEffectiveCost` に `isChange?: boolean`（または `keyword?: Keyword`）を渡せば、上記1〜6で【チェンジ】時のみ `activeSummoningSymbolEffects` が効く（`accelUse` 等では効かない）。
4. **まねするカード**
   - `BS42-081`（`data/cards/BS42.json:7950`）：`{ "id": "BS42-081-e1", "kind": "symbolWhenSummoning", "levels": [1, 2], "pick": { "cardType": "spirit", "family": ["虚神", "神将"] }, "color": ["red", "green", "white", "yellow", "blue"], "mode": "alsoColors" }`
5. **気をつける場面**
   - `CB08-017` は公式Q&Aなし。`symbolWhenSummoning` の既存 `color: Color[]`（1シンボルを複数色扱い・Q5060）と混同しないこと（赤1＋紫1は計2シンボルなので、赤軽減1・紫軽減1を同時に満たせる）。

---

## FCB08-4 トラッシュ除外枚数の2倍扱い（`trashExcludeCountAs`）

対象：`CB08-021` #1

1. **今ある仕組みで書けないか**
   - `summonExtraDiscard`（`server/src/types/effectDefCost.ts:187`）：手札破棄専用で、トラッシュ除外にも「別カードの効果による除外枚数を2枚分扱い」にも対応しない。
   - `CB06-041` ゲムデウスバグスター側の本体部品 `FCB06-11`（`summonExtraExclude`、`docs/design/CB06_PARTS.md:18`）がまだリポジトリに未実装（`grep` で 0 件確認）。
   - **重要（効果文の読み違い注意）**：`CB08-021` 原文は「このカードがトラッシュにある間、自分のカード名：「ゲムデウスバグスター」の効果で**カード名に「バグスター」/「パラド」/「ポッピー」を含むカードを** ゲームから除外するとき、**そのカードは**2枚分としても扱う。」であり、PARTS 案の「このカード1枚を2枚分」ではなく、トラッシュに `CB08-021` がある間、該当名カードすべてが各2枚分として数えられる。
2. **型の形**
   ```ts
   // server/src/types/effectDefCost.ts (EffectDefCost に追加)
   | {
         id: string
         kind: "trashExcludeCountAs"
         levels: null
         zone: "trash"
         sourceName: string
         pick: CardPick
         countAs: number
     }
   ```
3. **差し込む場所**
   - **前提**：`CB06-041` の `summonExtraExclude`（`FCB06-11`）の実装に依存する。`summonExtraDiscard` と同じ配置になる想定で、以下の共有・サーバー経路に重み計算ヘルパー（例：`shared/rules/summonGate.ts` または `server/src/logic/summonCostRules.ts` に `trashExcludeWeight(board, pid, sourceCardId, targetCardId)`）を差し込む：
     - `server/src/logic/summonCostRules.ts`（召喚時の除外枚数チェック・除外対象選択計画：`summonExtraDiscardPlan` と並列）
     - `server/src/logic/handUseDenials.ts`（手札からの召喚可否判定：`58行` と並列）
     - `server/src/logic/RuleValidator.ts`（召喚アクション検証：`506行` と並列）
     - `server/src/logic/GameEngine.ts`（召喚実行時の除外処理：`843行` と並列）
     - 画面側で召喚可否・枚数カウントを出す場合は `shared/`（`shared/rules/handUsage.ts` または `shared/cost.ts`）に重み判定を置く。
   - ※ `FCB06-11` が未実装のため、差し込み先の正確な関数名は `FCB06-11` マージ後に確定（未確認）。
4. **まねするカード**
   - `summonExtraDiscard` の読み手構造：`server/src/logic/summonCostRules.ts:35`（`summonExtraDiscardPlan`）。重み付けの前例としては `countSpiritsWeighted` / `countNexusesWeighted`（`shared/rules/`）。
5. **気をつける場面**
   - `CB08-021` は公式Q&Aなし。トラッシュに `CB08-021` が2枚以上あるときに重みが重複するか（2枚分か3枚分/4枚分か）、また除外枚数がちょうど13枚になる必要があるか（2枚分扱い×7枚＝14枚でも「13枚を除外」を満たせるか）は未決事項へ記載。

---

## FCB08-5 `costMod` のフィールドマジック条件（`ownFieldMagics`）

対象：`CB08-022` #1、`CB08-023` #1、`CB08-024` #1、`CB08-028` #1、`CB08-030` #1、`CB08-067` #1（計6枚）

1. **今ある仕組みで書けないか**
   - `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand", "trash"]`、`server/src/types/effectDefCost.ts:236-254`）：すでに手札/トラッシュでのコスト置換と軽減適用（Q13625）を備えているが、`condition` の共用体に `ownFieldMagics` が無い（`ownFieldNameAtLeast` はスピリット専用で `field.magics` を見ない）。
   - `EffectCounter` の `{ ownFieldMagics: CardPick }`（`server/src/types/effectCounter.ts:100`）：`server/src/logic/zoneCardCount.ts:35` に実装があるが、`costModSetConditionMet` は `shared/cost.ts:904` にあるため `EffectCounter` を直接呼べない。
   - **小さく済む案**：PARTS の案どおり `costMod(mode: "set").condition` に `{ ownFieldMagics: CardPick }` を1軸足すだけで6枚すべて書ける。
2. **型の形**
   ```ts
   // server/src/types/effectDefCost.ts:254 (costMod mode:"set" の condition 共用体に追加)
   | { ownFieldMagics: CardPick }
   ```
3. **差し込む場所**
   - **共有判定（画面とサーバー共通）**：`shared/cost.ts:costModSetConditionMet`（904行）に1分岐追加：`else if ("ownFieldMagics" in cond) { return board.players[pid].field.magics.some((m) => matchesPick(m.cardId, cond.ownFieldMagics, undefined, undefined, board, pid, "other")) }`。
   - `costModSetConditionMet` の全呼び出し元（4か所、すべて `shared/cost.ts` 内）：
     1. `shared/cost.ts:1076`（`zoneCardCostAs` の `scope: "self"`）
     2. `shared/cost.ts:1097`（`zoneCardCostAs` の場発生源）
     3. `shared/cost.ts:1231`（`costSetOverride` の `scope: "self"`）
     4. `shared/cost.ts:1258`（`costSetOverride` の場発生源）
   - 画面のコスト表示・召喚可否も `shared/cost.ts` を通るため、上記1か所への追加だけでサーバー・クライアント両方へ反映される。
4. **まねするカード**
   - `CB08-078`（`data/cards/CB08-u02.json:2174`）：`{ "id": "CB08-078-e1", "kind": "costMod", "levels": null, "mode": "set", "scope": "self", "zones": ["hand"], "setTo": 3, "condition": { "ownAttackerMatches": { "nameContains": "ブレイド" } } }`
5. **気をつける場面**
   - **Q13625**（`CB08-067`）：「はい、可能です。」（自分のフィールドにカード名：「セルメダル」がある間、コスト5にしたうえでさらに軽減シンボルで減らせる。既存の `mode: "set"` は軽減前の総コスト段なので仕様通り）。

---

## FCB08-6 `constraint`（`immuneToEffects`）の例外発生源フィルタ（`exceptSourceFilter`）

対象：`CB08-033` #2

1. **今ある仕組みで書けないか**
   - 実際の型名は PARTS の `immuneToOpponentEffects` ではなく `constraintDef.ts:29` の `immuneToEffects`（`from: "opponent"`）。
   - `immuneToEffects` の既存例外軸は `exceptSelf`・`exceptGrantSource`・`exceptOpponentKourinSpirit`・`exceptSourceNameContains`・`exceptSourceTypes` のみで、「コスト1の相手のスピリット以外」（発生源スピリットのコスト条件）を表せない。
   - `constraintGrant` / `immunityGrant`：いずれも「コストN以下の効果を受けない」方向（耐性側の上限）はあっても、「指定フィルタの個体からの効果だけは通す」例外軸が無い。
2. **型の形**
   ```ts
   // server/src/types/constraintDef.ts:29 (immuneToEffects に1行追加)
   exceptSourceFilter?: ResolvedTargetFilter // 発生源の個体（sourceInstanceId）が条件に合うときだけ耐性を適用しない
   ```
3. **差し込む場所**
   - **共有判定（画面とサーバー共通）**：`shared/rules/resistance.ts:hasFullEffectImmunity`（339行、`exceptSourceNameContains` 判定の直後 370行付近）に、`c.exceptSourceFilter !== undefined` の分岐を追加。`sourceInstanceId` から発生源個体（スピリット/アルティメット等）を引いて `matchesTarget(board, actorPid, sourceInst, c.exceptSourceFilter)` が真なら `return false`（バーストや非場のカード由来なら `sourceInst` が取れないので対象外＝耐性有効）。
   - `immuneToEffects` の全読み手（`shared/rules/resistance.ts` に集約）：
     1. `shared/rules/resistance.ts:hasFullEffectImmunity`（339行）— `boardResistanceAgainst`（105行）・`continuousEffectReaches`（315行）等、耐性判定の唯一の入口がここを呼ぶ。
     2. `shared/rules/resistance.ts:173・222・321` は `exceptGrantSource` / `from: "own" | "any"` 専用の特例なので `from: "opponent"` の `exceptSourceFilter` には影響しない。
   - ※ `shared/rules/resistance.ts:hasFullEffectImmunity` が `sourceInstanceId` を受け取るため、全呼び出し元（`server/src/logic/EffectModules.ts:resistanceAgainst` 等）が `currentEffectSource.instanceId` を補完していることを確認済み（`resistance.ts:65`）。
4. **まねするカード**
   - `BS33-040`（`data/cards/BS33-u10.json:522`）：`{ "id": "BS33-040-e2", "kind": "constraint", "levels": [1, 2, 3], "constraint": { "type": "immuneToEffects", "from": "any", "exceptSourceNameContains": "源氏", "exceptSourceTypes": ["spirit"] } }`
5. **気をつける場面**
   - `CB08-033` #2 には個別の公式Q&Aなし（Q13555 は《煌臨》汎用編のみ）。ブレイヴ合体でコストが変わったスピリットは `matchesTarget` が実効コストを見るため、`sourceInstanceId` で場の個体を参照する設計が必須（`sourceCardId` の印刷コストで見ない）。

---

## FCB08-7 `freeSummonFromHand` の自スピリット手札入れ替え誘発＋`uniqueByName`

対象：`CB08-034` #1、`CB08-069` #1

1. **今ある仕組みで書けないか**
   - `freeSummonFromHand` の `event: "ownSpiritSummoned"`（`server/src/types/effectDefSelfSummon.ts:187`）：`zones: ["hand", "trash", "tegamoto"]` と `uniqueByName?: true`（192行）は**すでに実装済み**（`server/src/logic/handFreeSummon.ts:861`）。足りないのは「自分のスピリットが手札から入れ替わったとき（【チェンジ】等の非召喚入れ替え）」の誘発だけ。
   - `FIELD_EVENTS` の `"opponentSpiritSwapped"`（`server/src/types/fieldEvent.ts:85`）：相手側フィールドの `fieldEvent` しか発火せず、自分側の手札/トラッシュの `freeSummonFromHand` を収集しない（`server/src/logic/handSwap.ts:74-78` の `notifySwapped`）。
   - **小さく済む案**：`CB08-034` #1 は既存の `freeSummonFromHand(event: "ownSpiritSummoned", uniqueByName: true)` をそのまま使い、新規には `freeSummonFromHand(event: "ownSpiritSwappedFromHand")` を1つ足す（`CB08-034` は2エントリ並べるか、`ownSpiritSummoned` に `alsoOnSwapFromHand?: true` を足す。`CB08-069` は入れ替え単独なので独立イベント `event: "ownSpiritSwappedFromHand"` があると両方すっきり書ける）。
2. **型の形**
   ```ts
   // server/src/types/effectDefSelfSummon.ts (freeSummonFromHand の共用体に追加)
   | {
         id: string
         kind: "freeSummonFromHand"
         levels: null
         event: "ownSpiritSwappedFromHand"
         pay: EffectPay
         subjectFilter: ResolvedTargetFilter
         zones: ("hand" | "trash" | "tegamoto")[]
         uniqueByName?: true
     }
   ```
   ※ `pay`・`subjectFilter`・`zones` は必須。
3. **差し込む場所**
   - `server/src/logic/handFreeSummon.ts` に `ownSpiritSwappedFromHandItems(state, pid, swappedInst)` を追加（`ownSummonedHandItems` 837行と同型で `queuedUniqueNames` による `uniqueByName` 抑止付き）。
   - `server/src/logic/handSwap.ts:swapCardWithFieldSpirit`（25行）→ `notifySwapped`（74行）：`oldDest === "hand"`（手札との入れ替え）のときのみ `ownSpiritSwappedFromHandItems(state, pid, target)` を集め、`items` に合流して `holdDerived` へ積む。
   - **重要（Q29242：召喚/入れ替え時点の在籍チェック）**：既存の `ownSummonedHandItems`（`handFreeSummon.ts:837`）は召喚直後（召喚時効果の解決前）に手札/トラッシュを走査して `items` を作るため、召喚時効果でトラッシュに落ちたカードはそもそも `items` に入らない。`notifySwapped` でも同様に、入れ替え直後に走査して候補を確定させる。
   - 画面（`shared/`・`public/`）での直接判定は不要（サーバーが誘発キュー・確認 UI を出す）。
4. **まねするカード**
   - `ownSpiritSummoned`＋`uniqueByName` の実装：`server/src/types/effectDefSelfSummon.ts:184-192`・`server/src/logic/handFreeSummon.ts:854-868`。
5. **気をつける場面**
   - **Q29242**（`CB08-034`）：「いいえ、できません。スピリットが召喚された時点で、このカードがトラッシュになければこの効果は発揮できません。」

---

## FCB08-8 【チェンジ】入れ替え対象指定時の割り込み誘発（`onSelfChangeSwapTarget`）

対象：`CB08-036` #1、`CB08-037` #1

1. **今ある仕組みで書けないか**
   - `FIELD_EVENTS` の `"opponentSpiritSwapped"`（`server/src/logic/handSwap.ts:74`）：入れ替え**後**に派生キューへ積むため、対象スピリットが手札に戻る**前**に割り込んで解決できない（Q13566・Q13567）。
   - `reviveOnDestroy`（`alsoOnReturn`）：相手の効果による離脱置換用であり、自分の【チェンジ】入れ替え対象指定時の割り込み効果（＋入れ替えカードのカード名による「かわりに」分岐）を表せない。
   - `changeSwapInternalHandler`（`server/src/logic/keywords/change.ts:206`）には入れ替え対象確定直後・`swapCardWithFieldSpirit` 実行直前のフックが存在しない。
2. **型の形**
   ```ts
   // server/src/types/effectDefTrigger.ts (EffectDefTrigger に追加)
   | {
         id: string
         kind: "onSelfChangeSwapTarget"
         levels: number[]
         changeCardPick: CardPick // 入れ替える【チェンジ】カードの絞り込み（例: { nameIncludes: "ゲーマー" }）
         action: EffectAction
         altAction?: { whenChangeCard: CardPick; action: EffectAction } // 「〜の【チェンジ】で入れ替えるとき、かわりに」
     }
   ```
   ※ `levels`・`changeCardPick`・`action` は必須。`altAction` を型に持たせれば `IfCond` に一時参照（`changeCard`）を足さずに「かわりに」を明示的に渡せる（設計の3原則 3 に合致）。
3. **差し込む場所**
   - 入れ替え確定直後・`swapCardWithFieldSpirit` 実行直前の全箇所（2か所、どちらも `server/src/logic/keywords/change.ts`）：
     1. `server/src/logic/keywords/change.ts:resolveChangeSwap`（77-79行、非対話経路）
     2. `server/src/logic/keywords/change.ts:changeSwapInternalHandler`（219-225行、対話経路）
   - 共通ヘルパー（例：`runChangeSwapTargetTriggers(state, owner, target, changeCardId)`）を `change.ts` 内に切り出し、上記2か所から呼ぶ。割り込み解決で `pendingChoice` が立ったら、`pushResumeFrames` で `changeSwapInternal`（`swapTriggerDone: true` と `chosenTargetId` を載せた再開フレーム）を積んでから `swapCardWithFieldSpirit` を実行する（`target` が割り込み中に場を離れた場合は入れ替え中止・破棄）。
   - `scripts/validate-cards.ts`・`server/src/logic/actions/pay.ts` 等での `EffectDef` 種別検査が必要か確認する。画面（`shared/`・`public/`）での直接判定は不要。
4. **まねするカード**
   - 割り込み実行＋再開フレーム積みの前例：`server/src/logic/keywords/change.ts:179-193`（`pushResumeFrames` で `changeSwapInternal` を積む形）。
5. **気をつける場面**
   - **Q13566**（`CB08-036`）：「カード名に「ゲーマー」を含むカードの【チェンジ】の効果を解決していて、入れ替える対象に、このスピリットを指定したとき、このスピリットを手札に戻す前に割り込んで発揮します。」
   - **Q13567**（`CB08-037`）：「カード名に「ゲーマー」を含むカードの【チェンジ】の効果を解決していて、入れ替える対象に、このスピリットを指定したとき、このスピリットを手札に戻す前に割り込んで発揮します。」

---

## FCB08-9 `moveCards`（`picks`）の全枠召喚必須チェック（`requireAllPicks`）

対象：`CB08-039` #2

1. **今ある仕組みで書けないか**
   - `moveCards` の `picks`（`server/src/types/moveCardsAction.ts:91-92`）：複数枠の1枚ずつ召喚自体は `moveWithPicks`（`server/src/logic/actions/moveCards.ts:1491`）がすでに行えるが、起動可否チェック `moveCardsPayableShared`（`shared/rules/payMoveCards.ts:149-151`）は `picksOptional === true` の場合に `picks.some(...)` しか見ておらず、`picksOptional` 無しで「全枠に有効な候補が揃っていなければ起動不可（Q13568）」を検証する分岐が無い。
   - `requireCandidate?: true`（`server/src/types/moveCardsAction.ts:27`）：単一 `pick` 用の候補存在チェックであり、`picks` の全枠同時充足（L と R の両方が手札/トラッシュから召喚可能）を検証しない。
   - **小さく済む案**：`picks` の判別共用体に `requireAllPicks: true`（`picksOptional?: never`）を足し、`moveCardsPayableShared`（起動可否）と `moveWithPicks`（解決開始時チェック）の2か所で全枠充足を確認する。
2. **型の形**
   ```ts
   // server/src/types/moveCardsAction.ts:91-92 (picks の判別共用体に追加)
   | { picks: CardPick[]; picksOptional?: never; requireAllPicks?: true }
   | { picks: CardPick[]; picksOptional: true; requireAllPicks?: never }
   ```
   ※ `picksOptional: true` と `requireAllPicks: true` の矛盾した組み合わせを型で塞ぐ。
3. **差し込む場所**
   - **共有判定（画面とサーバー共通）**：`shared/rules/payMoveCards.ts:moveCardsPayableShared`（149行付近）：`action.picks !== undefined && action.requireAllPicks === true` のとき、全 `p` について `from`（および `alsoFrom`）に召喚可能な候補が1枚以上あること（`picks.every(...)`、さらに同一1枚の重複カウントを防ぐなら2枠で別々のカードが取れること）を要求する。
   - `moveCardsPayableShared` の全読み手（1か所）：`shared/rules/payResolve.ts:1433`（画面のフラッシュ起動ボタン可否とサーバーの `RuleValidator` の両方がここを経由する）。
   - **解決時の防御**：`server/src/logic/actions/moveCards.ts:1478-1492`（`picks` 入口）：`action.requireAllPicks === true && action.picksQueue === undefined`（初回開始時）に全枠の候補が揃っていなければ不発にする。
4. **まねするカード**
   - `picks`＋`dest: "summon"` の既存実装：`shared/rules/payMoveCards.ts:149-152`・`server/src/logic/actions/moveCards.ts:1478-1493`。
5. **気をつける場面**
   - **Q13568**（`CB08-039`）：「いいえ、この効果は「仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX L」と「仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX R」を1枚ずつ召喚できなければ発揮できません。」

---

## FCB08-10 `colorAs` の神シンボル扱い（`alsoGodSymbol`）

対象：`CB08-044` #2

1. **今ある仕組みで書けないか**
   - `colorAs`（`server/src/types/effectDefContinuous.ts:945-957`）：`colors: Color[]`（6色追加）と `alsoUltimateSymbol?: true`（究極シンボルとしても扱う、`BS45-X09`）は既にあるが、神シンボル（`"god"`）としても扱う欄が無い。
   - `symbolAddGrant`（`server/src/types/effectDefSymbol.ts:19`）：シンボル数を増やす効果であり、「このスピリットのシンボルは紫/神としても扱う」（総数は増やさず既存の白シンボルを紫・神としても数える）には使えない。
   - **小さく済む案**：PARTS の `alsoSymbols?: SymbolMark[]` よりも、既存の `alsoUltimateSymbol?: true` と対称な `alsoGodSymbol?: true` を1行足す方が最小かつ既存コードと完全に揃う。
2. **型の形**
   ```ts
   // server/src/types/effectDefContinuous.ts:948 (colorAs に1行追加)
   alsoGodSymbol?: true // シンボルを神シンボルとしても扱う（カードの色には加えない）
   // server/src/types/cardInstance.ts:160 (CardInstance に1行追加)
   alsoGodSymbolContinuous?: true
   ```
3. **差し込む場所**（`alsoUltimateSymbol` の全読み手と1対1対応、全5か所）
   1. `server/src/logic/state/continuous.ts:521`（再計算冒頭で `delete inst.alsoGodSymbolContinuous`）
   2. `server/src/logic/state/continuous.ts:1142`（`colorAs` 適用時に `if (effect.alsoGodSymbol === true) target.alsoGodSymbolContinuous = true`）
   3. **共有判定**：`shared/rules/symbols.ts:expandSymbolUnit`（引数に `alsoGod` を追加し、`alsoGod` が真なら `"god"` を展開候補へ足す）
   4. **共有判定**：`shared/rules/symbols.ts:countSymbols`（395-408行：`alsoGod` を `expandSymbolUnit` へ渡す）
   5. **共有判定**：`shared/rules/symbols.ts:symbolUnitsForInstance`（426-429行：`alsoGod` を `expandSymbolUnit` へ渡す。`flexibleSymbolUnits` 444行はここ経由で自動的に神軽減にも対応）
4. **まねするカード**
   - `BS45-X09`（`data/cards/BS45-u11.json:1123`）：`{ "id": "BS45-X09-e1", "kind": "colorAs", "levels": [1, 2], "colors": ["blue"], "alsoUltimateSymbol": true, "ability": null }`
5. **気をつける場面**
   - `CB08-044` #2 には個別の公式Q&Aなし（Q13572・Q13573 は6色/2色扱いのみ）。`alsoGodSymbol` はシンボルの数自体は増やさず、`symbolUnitToEntry`（`shared/rules/symbols.ts:435`）や軽減計算の `maxReductionMatch` で1つのシンボルを白・紫・神のいずれか1つとして使えるようにする。

---

## FCB08-11 《檀黎斗神煌臨》（`kourinKind` の `kuroto` 変種）

対象：`CB08-045` #1

1. **今ある仕組みで書けないか**
   - `kourinKind: { type: "god"; coreTo: "anySpirit" }`（`server/src/types/effectDef.ts:239`）：支払い手順・UI・検証は《神煌臨》と共通だが、①コアを取る創界神ネクサスを「カード名に『檀黎斗』を含む」に絞れない、②《神煌臨》としては扱わない（Q13576）の2点が表せない。
   - **確定設計**：`kourinKind` に `{ type: "kuroto"; coreTo: "anySpirit"; nexusNameContains: "檀黎斗" }` を足し、《神煌臨》のチェック・支払い・UIを丸ごと再利用しつつ、上記2点だけ分岐する。
2. **型の形**
   ```ts
   // server/src/types/effectDef.ts:239 (kourinKind に1変種追加)
   kourinKind:
       | "normal"
       | { type: "god"; coreTo: "ownSpirit" | "anySpirit" }
       | { type: "kuroto"; coreTo: "ownSpirit" | "anySpirit"; nexusNameContains: string }
   ```
3. **差し込む場所**（`kourinKind` の全読み手6か所 + `scripts/check-kourin-text.ts`）
   1. **共有判定**：`shared/rules/kourin.ts:godKourinSourceGrandwalkers`（576行）：`nexusNameContains?: string` を省略可引数で受け取り、指定時は `card(g.cardId).name.includes(nexusNameContains)` で絞る。
   2. **共有判定**：`shared/rules/kourin.ts:canGodKourinPay`（618行）：`nexusNameContains?: string` を受けて `godKourinSourceGrandwalkers` へ転送する。
   3. **共有判定**：`shared/rules/kourin.ts:kourinCheck`（503-506行・513行）：`effect.kourinKind !== "normal"` で `nexusNameContains`（`effect.kourinKind.type === "kuroto" ? effect.kourinKind.nexusNameContains : undefined`）を `canGodKourinPay` へ渡す。513行のエラー文言は `kourinKind !== "normal"` のまま流用（必要なら `"kuroto"` 用文言）。
   4. `server/src/logic/keywords/kourin.ts:doKourinByMode`（401行）：`kourinKind: checked.effect.kourinKind === "normal" ? "normal" : "god"` を **`checked.effect.kourinKind !== "normal" && checked.effect.kourinKind.type === "god" ? "god" : "normal"`** へ修正する（`type === "kuroto"` は《神煌臨》として扱わないため `"god"` を渡さない）。
   5. `server/src/logic/keywords/kourin.ts:stackKourin`（553-556行・626行）：`godKourinSourceGrandwalkers(state, pid, nexusNameContains)` へ `nexusNameContains` を渡す。
   6. `scripts/check-kourin-text.ts`（28-39行）：`《檀黎斗神煌臨》` 見出しを正規表現で認識し、`kourinKind.type === "kuroto"` と整合チェックする。
   ※ `public/src` に `kourinKind` の直接参照は 0 件（UIは `shared/rules/kourin.ts` と `server` の `pendingChoice` のみ経由）。
4. **まねするカード**
   - `BS46-u11.json:222`（`BS46` 《神煌臨》カード）：`"kourinKind": { "type": "god", "coreTo": "anySpirit" }`
5. **気をつける場面**
   - **Q13576**（`CB08-045`）：「はい、扱います。ただし、《檀黎斗神煌臨》は《神煌臨》としては扱いません。」

---

## FCB08-12 バトル中の自スピリット条件（`AuraCondition.ownInBattleMatches`）

対象：`CB08-046` #2

1. **今ある仕組みで書けないか**
   - `AuraCondition.ownAttackerMatches`（`server/src/types/auraCondition.ts:23`）：自分のアタック中スピリットしか見ず、自分のブロック中スピリット（「バトルしている間」）を拾えない。
   - `AuraCondition.selfInBattle`（`server/src/types/auraCondition.ts:44`）：効果の持ち主自身がバトル中かしか見ず、他の自スピリット（「自分のスピリットがバトルしている間」）を判定できない。
   - したがって `ownInBattleMatches: TargetFilter` を1つ足すのが最小。
2. **型の形**
   ```ts
   // server/src/types/auraCondition.ts:23 (ownAttackerMatches の隣に1行追加)
   | { ownInBattleMatches: TargetFilter }
   ```
3. **差し込む場所**（`ownAttackerMatches` の全読み手と同一、全1か所）
   - **共有判定（画面とサーバー共通）**：`shared/rules/bp.ts:checkAuraCondition`（340-346行付近）：`"ownInBattleMatches" in cond` 分岐を追加。`board.battle` が存在するとき、`attackerInstanceId` / `blockerInstanceId` のうち `sourcePid` のフィールドに居る個体が `fieldCandidates(board.players[sourcePid], cond.ownInBattleMatches)` に含まれるか（`filter` は `matchesTarget` で確認）を返す。
   - ※ `CB08-046` #2 は `kind: "constraint"` で使うため `scripts/validate-cards.ts:669`（`costMod` 専用チェック）の修正は不要。
4. **まねするカード**
   - `CB08-054`（`data/cards/CB08-u02.json:2184`）：`"condition": { "ownAttackerMatches": { "types": ["spirit"], ... } }`
5. **気をつける場面**
   - `CB08-046` には公式Q&Aなし。「自分のスピリットがバトルしている間」なので、`attackerInstanceId`（自分のターン）だけでなく `blockerInstanceId`（相手のターンに自分のスピリットがブロックした瞬間〜バトル終了まで）も対象にする。

---

## FCB08-13 【チェンジ】解決後の手元行き（`changeDiscardToTegamoto`）

対象：`CB08-048` #2

1. **今ある仕組みで書けないか**
   - `finishMagicUse`（`server/src/logic/magic/inUse.ts:31-58`）：`entry.dest === "tegamoto"` なら使用後トラッシュへ送らない処理自体は既にあるが、【チェンジ】実行側（`server/src/logic/keywords/change.ts:runChangeUse`）が `entry.dest` を書き換えたり「入れ替えられなかった／手札へ入れ替えなかったとき手元に置く」分岐を持っていない。
   - `useChange` / `changeSwap` の `then`：`then` は【チェンジ】の入れ替え完了後に走る通常アクションだが、`CB08-048` #2 は「この【チェンジ】の効果発揮後、このカードは破棄せず手元に置く」という使用後行き先の置換なので、`runChangeUse` / `resolveChangeSwap` 側で行き先を扱う必要がある。
   - **小さく済む案**：`ChangeSwapAction`（または `handActivated` 側）に `discardToTegamoto?: true` を1つ足し、入れ替えを行わず破棄する経路（回復状態の入れ替え対象なし・任意キャンセル・入れ替え不能）で `trashCards` ではなく `tegamoto` へ移す。
2. **型の形**
   ```ts
   // server/src/types/effectAction.ts (ChangeSwapAction に1行追加)
   discardToTegamoto?: true // 入れ替えを行わず破棄する代わりに手元に置く（表向き）
   ```
3. **差し込む場所**
   - `server/src/logic/keywords/change.ts:resolveChangeSwap`（38-84行）：入れ替え対象なし／キャンセル等でカードを破棄する箇所で、`action.discardToTegamoto === true` なら `player.trashCards` ではなく `player.tegamoto` に追加し、表向きで手元に置いたログを出す。
   - `server/src/logic/keywords/change.ts:runChangeUse`（107-198行）：【チェンジ】開始時に `inUse` へ登録する際、末尾で `finishMagicUse` が二重にトラッシュへ送らないよう `discardToTegamoto` 経路と `inUse.dest` の整合を取る（`resolveChangeSwap` がすでに手元へ移した場合は `inUse.dest = "tegamoto"` にする）。
   - `server/src/logic/keywords/change.ts:changeSwapInternalHandler`（206-230行）：選択結果で「入れ替えない」を選んだ場合も同じ分岐を通す。
4. **まねするカード**
   - `server/src/logic/magic/inUse.ts:45`（`dest: "tegamoto"` で使用後トラッシュ送りを抑止する既存実装）。
5. **気をつける場面**
   - `CB08-048` #2 には個別の公式Q&Aなし（Q13577 は #1 のみ）。入れ替えが成立した場合は通常どおりフィールドに召喚され、入れ替えを行わなかった場合（対象不在または任意で入れ替えない）にのみ破棄せず手元へ行く点に注意する。

---

## FCB08-14 他カードの『このスピリットの召喚時/アタック時』効果を発揮する（`fireLastMovedTrigger` 拡張）

対象：`CB08-051` #2、`CB08-053` #2、`CB08-070` #2、`CB08-X06` #1

1. **今ある仕組みで書けないか**
   - `fireLastMovedTrigger`（`server/src/types/effectActionBorrowed.ts:11`・`server/src/logic/actions/movedCardTrigger.ts:15-50`）：すでに `lastMovedOf(state)[0]` の `onAttack` 効果を発揮する仕組みはあるが、①`trigger` が `"onAttack"` 固定で `"onSummon"`（`CB08-053`）を扱えない、②`self: null` 固定で「このスピリット」参照や Lv 条件・【煌臨中】・【合体中】を借り元スピリット（`self`）基準で解決できない（Q13583・Q13584）、③複合見出し（『このスピリットの召喚/アタック時』等）を拾えない（Q13582・Q13590）、④`sourceColors` / `sourceType` を借り元（黄のスピリット／チェンジ元の黄カード）にする切替が無い（Q13585・Q13592）、⑤手元/除外/場のカードを選ぶ `pick` 入力や「このターン中、フラッシュで何回でも使える」（Q13587・Q13654）に対応していない。
   - **小さく済む案**：既存の `fireLastMovedTrigger` を拡張し、①`trigger: "onAttack" | "onSummon"`（複合トリガーも含めて照合）、②`asSelf?: true`（借り元スピリットを `self` かつ `sourceColors`/`sourceType` に使う。`CB08-051`/`070`/`X06` 用；`CB08-053` は `asSelf` なしで `self: null`・`sourceColors: ["yellow"]`）、③`cardId` が `Runtime<string>` または直前 `moveCards` 結果だけでなく、手元／指定ゾーンから選んだカードIDも渡せるようにする。フラッシュ反復使用（`CB08-051`・`CB08-X06`）は `grantTimedEffect` で借り先カードの `onAttack` 効果群を `kind: "activated"`（`timing: "flash"`）相当の1ターン時限効果として `self` に付与するか、専用の時限エントリで処理する（詳細は末尾「決められなかったこと」参照）。
2. **型の形**
   ```ts
   // server/src/types/effectActionBorrowed.ts:11 (fireLastMovedTrigger を拡張)
   | {
         type: "fireLastMovedTrigger"
         trigger: "onAttack" | "onSummon"
         cardId?: Runtime<string>
         asSelf?: true // true: 発揮元スピリットを self・sourceColors・sourceType として解決（Q13584・Q13585）
         ignoreLevels?: true // true: 借り先カードの Lv 条件を無視（Q13583）
         includeCompoundTriggers?: true // true: 『召喚/アタック時』等の複合見出しも含める（Q13582・Q13590）
     }
   ```
3. **差し込む場所**
   - `server/src/logic/actions/movedCardTrigger.ts:runFireLastMovedTrigger`（15-50行）：
     - `trigger` の照合で `includeCompoundTriggers` が真なら複合見出し（例：`onSummonOrAttack` 等、データ上の表現に合わせて `triggers` 配列または複合トリガー）も拾う。
     - `asSelf === true` のときは `self` に発動元スピリットを渡し、`sourceColors` / `sourceType` も発動元のものを使う。`whileKourin` / `whileCombined` / `condition`（《封印中》等）は発動元 `self` と自プレイヤー状態で判定する（Q13584・Q13591）。
     - `asSelf` が未指定（`CB08-053`）のときは `self: null` とし、発動元カード（黄）の `sourceColors` / `sourceType` を渡す（Q13592）。また「相手が『このスピリットの召喚時』効果を発揮したとき」のバースト条件は踏まない（Q13593、既存 `resolve` 直接呼び出しなので元々踏まない）。
   - `CB08-051`・`CB08-X06` の「このターンの間、このスピリットのアタック時効果としてフラッシュで発揮できる（1ターンに複数回可、Q13587・Q13654）」については、時限付与（`server/src/types/timedContent.ts` + `shared/rules/activation.ts` + `server/src/logic/activateAbility.ts`）に借りた `cardId` の `onAttack` 効果を起動可能にする枠を足す。
4. **まねするカード**
   - `CB01-051`（`data/cards/CB01.json:4557`）：`{ "type": "fireLastMovedTrigger", "trigger": "onAttack" }`
5. **気をつける場面**
   - **Q13582**（`CB08-051`）：「はい、選んで発揮できます。」
   - **Q13583**（`CB08-051`）：「はい、このスピリットのLvに関係なく、選んだカードのLv1・Lv2・Lv3どのアタック時効果でも発揮できます。」
   - **Q13584**（`CB08-051`）：「いいえ、このスピリットが【煌臨中】/《封印中》/【合体中】であれば発揮できます。」
   - **Q13585**（`CB08-051`）：「いいえ、このスピリットの黄の効果として扱います。」
   - **Q13586**（`CB08-051`）：「はい、発揮できます。」（手元のそのカードが離れても発揮可）
   - **Q13587**（`CB08-051`）：「はい、1ターンに何回でも発揮できます。」
   - **Q13590**（`CB08-053`）：「はい、選んで発揮できます。」
   - **Q13592**（`CB08-053`）：「いいえ、このカードの黄の効果として扱います。」
   - **Q13593**（`CB08-053`）：「いいえ、召喚時効果を発揮したことにはなりますが、スピリットを召喚したわけではないので発動できません。」
   - **Q13595**（`CB08-053`）：「いいえ、実際にBP0になって破壊されなければ発揮できません。」

---

## FCB08-15 手札起動効果（【チェンジ】等）の同名ターン1制限（`handActivated.oncePerTurnByName`）

対象：`CB08-060` #1

1. **今ある仕組みで書けないか**
   - `magic` の `oncePerTurnByName?: true`（`server/src/types/effectDef.ts:127`）：マジックには既に同名ターン1制限があり、`board.magicEffectsUsedByName` で記録・判定しているが、`handActivated`（`server/src/types/effectDef.ts:135-145`）には `oncePerTurnByName` 欄が無い。
   - `flashSummonFromHand` の `oncePerTurn` + `onceScope: "name"`（`server/src/types/effectDef.ts:159-160`）：フラッシュ召喚専用であり、`handActivated`（【チェンジ】）のゲート（`handAbilityGate.ts` / `handUsage.ts`）では読まれない。
   - **小さく済む案**：`handActivated` に `oncePerTurnByName?: true` を1行足し、既存の `board.magicEffectsUsedByName`（または同等のターンリセット配列）に `${cardData.name}|handActivated|${handAbility.id}`（同名カードで共通にするため `cardData.name` キー）を記録・参照する。
2. **型の形**
   ```ts
   // server/src/types/effectDef.ts:144 (handActivated に1行追加)
   oncePerTurnByName?: true // 「この効果はターンに1回しか使えない」（同名カード共通でターン1）
   ```
3. **差し込む場所**（`handActivated` の起動可否・検証・記録の全3か所）
   1. **共有判定（画面のボタン可否）**：`shared/rules/handUsage.ts`（490-519行の `handAbilities` ループ）：`handAbility.oncePerTurnByName === true` かつ `board.magicEffectsUsedByName?.[pid]?.includes(`${m.name}|handActivated`)` なら拒否文言を返す。
   2. **サーバー検証**：`server/src/logic/handAbilityGate.ts:validateUseHandAbility`（13-63行）：同じ条件でエラーを返す。
   3. **使用記録**：`server/src/logic/keywords/change.ts:runChangeUse`（107行〜、および汎用 `handActivated` 実行箇所）：`oncePerTurnByName === true` の効果を使用した時点で `state.magicEffectsUsedByName[pid]`（`server/src/logic/record.ts:174` と同じターン終了時リセットの枠）に `${card.name}|handActivated` を記録する。
4. **まねするカード**
   - `BS47-u03.json:574`（`oncePerTurnByName: true` を持つマジックカード）：`"oncePerTurnByName": true`
5. **気をつける場面**
   - `CB08-060` には個別のターン1 Q&Aなし（Q13605 は【チェンジ】全般参照）。同名カード2枚が手札にあっても「この効果はターンに1回しか使えない」は同名共通で1回なので、キーには `instanceId` ではなく `card.name` を使う。

---

## FCB08-16 フィールドマジック配置時のトラッシュ回収（`trashReturnOnFieldMagicPlaced`）

対象：`CB08-064` #1

1. **今ある仕組みで書けないか**
   - `freeSummonFromHand` の `event: "ownFieldMagicPlaced"`（`server/src/logic/handFreeSummon.ts:1603-1645`）：フィールドにマジックが置かれた通知の入口（`notifyOwnFieldMagicPlaced`）自体は既にあるが、手札/トラッシュからの召喚専用で、トラッシュから手札へ戻す処理を持たない。
   - `trashReturnOnNameSummoned` / `trashReturnOnOwnBurstActivated` / `trashReturnOnOwnSpiritDestroyed`（`server/src/types/effectDefTrigger.ts:882-1015`）：既存のトラッシュ自己回収はそれぞれ召喚・バースト発動・破壊イベントに紐づいており、`ownFieldMagicPlaced` を受け取らない。
   - **小さく済む案**：`EffectDefTrigger` に `kind: "trashReturnOnFieldMagicPlaced"`（`placedPick: CardPick; oncePerTurnByName: true; optional: true`）を1つ足し、既存の単一入口 `notifyOwnFieldMagicPlaced` から呼んで、既存の内部アクション `trashReturnToHandInternal`（`ask: true, matchByName: true, onceEffectId`）へ流す。
2. **型の形**
   ```ts
   // server/src/types/effectDefTrigger.ts (trashReturn 系に1変種追加)
   | {
         id: string
         kind: "trashReturnOnFieldMagicPlaced" // 自分のフィールドに placedPick に合うマジックが置かれたときトラッシュから手札に戻せる
         levels: null
         placedPick: CardPick
         optional: true
         oncePerTurnByName: true // 同名カードはターンに1回（Q13616）
     }
   ```
3. **差し込む場所**
   - `server/src/logic/handFreeSummon.ts:notifyOwnFieldMagicPlaced`（1603行）：フィールドマジック配置の唯一の入口（`zones/fieldMagic.ts:108,117,125` と `actions/moveCards.ts:1830` の全4か所がここを呼ぶ）。ここで `state.players[pid].trashCards` を走査し、`trashCardEffectsDisabled` と `placedPick` と `oncePerTurnByName`（`state.triggeredUsedTurn` 等）を満たすカードについて `trashReturnToHandInternal`（`ask: true, matchByName: true, onceEffectId: effect.id`）フレームを積む。
   - `server/src/logic/actions/trashRecover.ts:trashReturnToHandInternalHandler`（24行）：既存の回収・任意確認・`onceEffectId` 記録をそのまま流用。
4. **まねするカード**
   - `BSC15-003`（`trashReturnOnOwnBurstActivated`、`server/src/logic/keywords/burst.ts:412`）および `BS25-082`（`trashReturnOnShoraiSummon`）。
5. **気をつける場面**
   - **Q13616**（`CB08-064`）：「はい、このカードがトラッシュに何枚あっても、この効果はターンに1回しか使えないため、1枚しか手札に戻せません。」

---

## FCB08-17 最低コストの相手スピリット指定アタック（`canDirectAttack.targetLowestCost`）

対象：`CB08-065` #2

1. **今ある仕組みで書けないか**
   - `canDirectAttack.targetHighestCost`（`server/src/types/constraintDef.ts:30`・`shared/block.ts:592-599`）：最高コストの相手スピリット指定はあるが、最低コスト（`targetLowestCost`）が無い。
   - `targetMaxCost`（`shared/rules/activation.ts:778`）：固定値以下であり、盤面上の最小コストを動的に求めることができない。
   - **小さく済む案**：`targetHighestCost?: true` の対称形として `targetLowestCost?: true` を足す。ただし Q13619 に要注意：既存の `targetHighestCost` は全スピリットから最大コストを取っているが、Q13619 は「**ブロックできないスピリットや効果を受けないスピリットを除いて**、最もコストの低いスピリット」と明言しているため、最低コストの算出は「指定可能な候補（耐性・ブロック不可除外後）」の中で最小コストを取る。
2. **型の形**
   ```ts
   // server/src/types/constraintDef.ts:30 (canDirectAttack に1行追加)
   targetLowestCost?: true // ブロック不可・効果を受けないスピリットを除いた中で最もコストの低い相手スピリットのみ指定できる（Q13619）
   // shared/rules/activation.ts:772 (DirectAttackFilter に1行追加)
   targetLowestCost?: true
   ```
3. **差し込む場所**（`targetHighestCost` の全読み手と同一、全2か所）
   1. **共有判定**：`shared/rules/activation.ts:directAttackFilterOf`（803行付近）：`if (constraint.targetLowestCost) filter.targetLowestCost = true` を転送する。
   2. **共有判定（画面のハイライト・サーバーの `RuleValidator`・`battleFlow.ts` 共通）**：`shared/block.ts:matchesDirectedAttackFilter`（592行付近）：`filter.targetLowestCost` 分岐を追加。相手フィールドのスピリットのうち、耐性・ブロック不可・支払い必要チェック（557-576行と同じ条件）を通るスピリット集合から `Math.min(...eligible.flatMap((s) => instAllCosts(s)))` を求め、`Math.min(...instAllCosts(target)) > minCost` なら拒否する。
4. **まねするカード**
   - `CB07-041`（`data/cards/CB07-u02.json:1252`）：`"targetHighestCost": true`
5. **気をつける場面**
   - **Q13618**（`CB08-065`）：「はい、指定してアタックできます。」
   - **Q13619**（`CB08-065`）：「ブロックできないスピリットや効果を受けないスピリットを除いて、最もコストの低いスピリットの中から1体を指定します。」

---

## FCB08-18 ドローステップ追加ドロー後の手札破棄＋手札から手元置きドロー（`drawStepBonus.discardAfter` / `handDrawStepBonus` 拡張）

対象：`CB08-072` #1、`CB08-X01` #1

1. **今ある仕組みで書けないか**
   - `drawStepBonus`（`server/src/types/effectDefContinuous.ts:468-473`・`server/src/logic/PhaseManager.ts:140`）：場のネクサスによるドローステップ+1枚は既にあるが、ドロー後に手札を1枚破棄する（`CB08-072` #1）仕組みが無い。
   - `handDrawStepBonus`（`server/src/logic/stepTriggers.ts:575-607`）：手札から破棄してドローステップのドローを増やす仕組みは既にあるが、①破棄先が `dest: "trash"` 固定で手元（`dest: "tegamoto"`、`CB08-X01` #1）にできない、②即座に `{ type: "draw", count: 1 }` で効果ドローしており、「ドローステップのドロー枚数自体を+1し、ドロー後に複数枚の破棄をまとめて行う（Q13634・Q13636・Q23792）」にならない。
   - **小さく済む案**：
     - `drawStepBonus` に `discardAfter?: number` を足す（`CB08-072` #1：`amount: 1, discardAfter: 1`）。
     - `handDrawStepBonus` に `dest?: "trash" | "tegamoto"`（既定 `"trash"`）と `asDrawStepBonus?: true` + `discardAfter?: number` を足す（`CB08-X01` #1：`dest: "tegamoto", asDrawStepBonus: true, discardAfter: 1`）。ドローステップのドロー本体（`runDrawStepGain`）の前に手札の `handDrawStepBonus` を任意解決して「このドローステップの追加ドロー枚数・ドロー後破棄枚数」を合算し、`runDrawStepGain` で一括ドローした直後に `drawStepBonus` と `handDrawStepBonus` の `discardAfter` 合計枚数を**まとめて1回の手札破棄選択**で破棄する（Q23792・Q13636 の同時破棄に完全一致）。
2. **型の形**
   ```ts
   // server/src/types/effectDefContinuous.ts:468 (drawStepBonus に1行追加)
   discardAfter?: number // ドローステップのドロー直後に破棄する手札枚数（複数発生源は合算して同時破棄：Q23792）
   // server/src/types/effectDefTrigger.ts (handDrawStepBonus に追加)
   dest?: "trash" | "tegamoto" // 省略時は "trash"（既存動作）
   discardAfter?: number // ドロー後に破棄する手札枚数（asDrawStepBonus と併用：Q13636）
   ```
3. **差し込む場所**
   - `server/src/logic/EffectModules.ts:drawStepBonusFor`（706行）：戻り値を `{ draw: number; discard: number }`（または別途 `drawStepDiscardAfterFor(state, pid): number` を併設）にして、`discardAfter` 合計を返す。
   - `server/src/logic/stepTriggers.ts:collectHandDrawBonuses` / `handDrawBonusAction`（575-607行）：`dest: "tegamoto"` のときは `moveCards(from: "hand", dest: "tegamoto")` を行い、効果ドローではなく `state.drawStepPendingBonus`（`{ draw: number; discard: number }`、ドローステップ終了時に消去）へ加算する。
   - `server/src/logic/PhaseManager.ts:runDrawStepGain`（139-141行および呼び出し元）：`1 + drawStepBonusFor + pending.draw` を一括で `draw(..., true)` した後、`totalDiscard = drawStepDiscardAfterFor + pending.discard` が 1 以上なら `moveCards(from: "hand", dest: "trash", count: totalDiscard)` を1回だけ解決する。
4. **まねするカード**
   - `BS25`（`data/cards/BS25.json:1469`）：`"kind": "handDrawStepBonus"`
   - `CB04`（`data/cards/CB04.json:6441`）：`"kind": "drawStepBonus"`
5. **気をつける場面**
   - **Q23792**（`CB08-072`）：「いいえ、先に3枚ドローしてから、2枚を選んで破棄します。」
   - **Q13633**（`CB08-X01`）：「はい、できます。」
   - **Q13634**（`CB08-X01`）：「いいえ、されません。この効果で+1枚されるのは、効果ではない、ドローステップのドローのみです。」
   - **Q13635**（`CB08-X01`）：「いいえ、手元に置けません。」
   - **Q13636**（`CB08-X01`）：「2枚破棄します。ドローした後の手札の破棄は複数の効果であっても同時に破棄します。」

---

## FCB08-19 ネクサスを【チェンジ】の入れ替え対象にする（`allowChangeSwapAsNexus`）

対象：`CB08-072` #2

1. **今ある仕組みで書けないか**
   - `changeSwapCandidates`（`shared/rules/handSwap.ts:109-118`）：`board.players[pid].field.spirits` しか走査しておらず、ネクサス（`field.nexuses`）を候補に含められない。
   - `canSwapWithFieldSpirit` / `swapCardWithFieldSpirit`（`shared/rules/handSwap.ts`・`server/src/logic/handSwap.ts`）：どちらも `field.spirits` 前提で組まれており、ネクサス上コアが1個以上あること・入れ替え時にネクサスを手札へ戻し新スピリットを `field.spirits` へ置く処理が無い。
   - **小さく済む案**：`EffectDefContinuous` に `kind: "allowChangeSwapAsNexus"`（`levels: number[] | null; changeCardPick: CardPick; minCores?: number`）を1つ足し、`changeSwapCandidates` と `swapCardWithFieldSpirit` にネクサス経路を足す。Q23793 により、【チェンジ】側の「系統：「仮面」を持つコスト6以下のスピリット」等の入れ替え条件は無視して、ネクサス側条件（コア1個以上＋カード名に「ジオウ」/「ゲイツ」/「ウォズ」を含むカードの【チェンジ】）だけで入れ替え候補にする。
2. **型の形**
   ```ts
   // server/src/types/effectDefContinuous.ts (1変種追加)
   | {
         id: string
         kind: "allowChangeSwapAsNexus" // このネクサスを changeCardPick に合う【チェンジ】の入れ替え対象にできる（Q23793）
         levels: number[] | null
         changeCardPick: CardPick // 入れ替えを許可する【チェンジ】カード条件（nameIncludes: ["ジオウ","ゲイツ","ウォズ"]）
         minCores: number // 例: 1（コア1個以上）
     }
   ```
3. **差し込む場所**
   1. **共有判定**：`shared/rules/handSwap.ts:changeSwapCandidates`（109-118行）：通常の `field.spirits` に加えて、`field.nexuses` のうち `allowChangeSwapAsNexus` が現在レベルで有効・`n.cores >= eff.minCores`・`matchesCardPick(card(sourceCardId), eff.changeCardPick)`（かつネクサスがバウンス耐性／手札戻し禁止で阻まれない）ものを候補へ加える。
   2. `server/src/logic/handSwap.ts:swapCardWithFieldSpirit`（入れ替え実行の単一入口）：`target` が `field.nexuses` にあるときは `field.nexuses` から取り除き、コア（ソウルコア含む）をそのまま引き継いだ新スピリットを `field.spirits` に回復状態で配置し、元のネクサスを手札に戻す（手札戻し時の `fieldEvent` も通常どおり整合させる）。
   3. `server/src/logic/keywords/change.ts:resolveChangeSwap` / `changeSwapInternalHandler`（48行・206行）：候補は `changeSwapCandidates` から取るため、選択結果の `target` 検索を `spirits` だけでなく `nexuses` にも広げる。
4. **まねするカード**
   - `shared/rules/handSwap.ts:109-118`（既存の `changeSwapCandidates`）。
5. **気をつける場面**
   - **Q23793**（`CB08-072`）：「はい、入れ替えられます。」（スピリット側のコスト・系統条件を満たさなくても、コア1個以上のこのネクサスは対象になる）。コアが0個のネクサスは入れ替え不可（スピリットと異なりコア0で存在できるため `minCores: 1` を必須にする）。

---

## FCB08-20 手元からの【チェンジ】/《煌臨》許可＋他の回復自スピリット条件（`tegamotoUseGrant` / `AuraCondition.otherOwnRefreshedSpirit`）

対象：`CB08-074` #1、#2

1. **今ある仕組みで書けないか**
   - **#1（手元からの【チェンジ】/《煌臨》許可）**：
     - `kourin.from`（`shared/rules/kourin.ts:435`・`shared/rules/handUsage.ts:670`）：カード自身の印刷 `from.includes("tegamoto")` しか見ておらず、場のネクサスが「手元にある系統：『仮面』を持つカード」に手元からの《煌臨》を許可する仕組みが無い。
     - `tegamotoUsageOptions`（`shared/rules/handUsage.ts:634-690`）と `useHandAbility`（`server/src/types/gameAction.ts:20`・`server/src/logic/handAbilityGate.ts:16-63`）：手元のカードに対して `handActivated`（【チェンジ】）の選択肢生成・`fromTegamoto` 実行経路が無い（現状 `fromTrash` のみ）。
   - **#2（他の回復自スピリット条件）**：
     - `AuraCondition`（`server/src/types/auraCondition.ts`）：`opponentAttackerRefreshed` はあるが、「このネクサス以外に回復状態の自分のスピリットがいる」を表す条件が無い。
   - **小さく済む案**：
     - #1：`EffectDefContinuous` に `kind: "tegamotoUseGrant"`（`levels: number[] | null; pick: CardPick; allow: ("change" | "kourin")[]`）を1つ足し、共有ヘルパ `tegamotoGrantedAllows(board, pid, cardId, kind)` を `shared/rules/` に置いて、UI・`kourinCheck`・`handAbilityGate` が同じ1関数を読む。
     - #2：`AuraCondition` に `{ ownSpiritCountAtLeast: { refreshed: true; count: number } }`（または `{ ownFieldHas: TargetFilter }` が既にあるか確認し、既存の `ownFieldHas` に `refreshed: true` が書けるなら**部品は要らない**→未確認のため後述・`TargetFilter` に `state: "refreshed"` があるならそのまま書ける！）。
2. **型の形**
   ```ts
   // server/src/types/effectDefContinuous.ts (1変種追加)
   | {
         id: string
         kind: "tegamotoUseGrant" // 手元の pick に合うカードに【チェンジ】／《煌臨》の使用を許可する
         levels: number[] | null
         pick: CardPick
         allow: ("change" | "kourin")[]
     }
   // server/src/types/gameAction.ts:20 (useHandAbility に1欄追加)
   fromTegamoto?: true // 手元から handActivated（【チェンジ】等）を使用する
   ```
3. **差し込む場所**
   1. **共有判定**：`shared/rules/kourin.ts:kourinCheck`（435行）および `shared/rules/handUsage.ts:tegamotoUsageOptions`（670行）：`effect.from.includes("tegamoto") || tegamotoGrantedAllows(board, pid, cardId, "kourin")` とする。
   2. **共有判定**：`shared/rules/handUsage.ts:tegamotoUsageOptions`（667行付近）：`tegamotoGrantedAllows(board, pid, cardId, "change")` が真なら、`isChangeEntry(e)` な `handActivated` を選択肢に追加し、`action` に `fromTegamoto: true` を付ける。
   3. **サーバー検証・実行**：`server/src/logic/handAbilityGate.ts:validateUseHandAbility`（16-63行）と `server/src/logic/GameEngine.ts:doUseHandAbility`（425-426行）と `server/src/logic/keywords/change.ts:runChangeUse`：`fromTegamoto: true` を受け付け、`player.tegamoto` からカードを取り出し `tegamotoCardsBanned` を確認する（手札専用 `handCardBanned` は呼ばない）。
   4. `CB08-074` #2 の「他に回復状態の自分のスピリットがいる間」は、`AuraCondition` の既存 `ownFieldHas`（`TargetFilter`）で `state: "refreshed"` が書ければ新規部品不要、無ければ `AuraCondition` に `{ ownRefreshedSpiritExists: true }` を1行足して `shared/rules/bp.ts:checkAuraCondition` で判定する。
4. **まねするカード**
   - `BS42-013-2`（手元からの《煌臨》、`shared/rules/handUsage.ts:667`）・`BS42-XX01-1`（トラッシュからの `useHandAbility`、`shared/rules/handUsage.ts:694`）。
5. **気をつける場面**
   - `CB08-074` には公式Q&Aなし。手元から【チェンジ】を使用したとき、手札ではなく**手元**からカードが取り除かれ、入れ替えられたスピリットは通常どおり**手札**に戻る（【チェンジ】本来のテキストどおり）。また手元使用禁止（`tegamotoCardsBanned`）は効かせる。

---

## FCB08-21 `revealedAs` の色不問＋トラッシュ対応 ＆ `EffectCounter.ownAttackerBp`

対象：`CB08-076` #1、#2

1. **今ある仕組みで書けないか**
   - **#1（オープン/トラッシュで系統：「仮面」を持つスピリットカードとしても扱う）**：
     - `revealedAs`（`server/src/types/effectDefContinuous.ts:408-413`・`shared/rules/magicAs.ts:77-90`）：「自分の指定色の効果でデッキからオープンされたとき」専用で、①`byOwnColor: Color` が必須で色不問の「自分の効果でデッキからオープンされたとき」を書けない、②「自分のトラッシュにあるとき」に対応していない（`revealAction.ts:117` の `zone === "revealed"` のみ）。
   - **#2（アタック中の「ジオウ」自スピリットのBPを上限に加算）**：
     - `EffectCounter`（`server/src/logic/effectCounters.ts`）：`selfBp` や `lastBp` はあるが、「現在アタックしている、フィルタに合う自分のスピリットのBP」（マジック解決時は `self === null` なので `selfBp` は使えない）を返すカウンタが無い。
   - **小さく済む案**：
     - #1：`revealedAs` の `byOwnColor` を `byOwnColor?: Color`（省略＝自分の任意の効果）にし、`alsoInTrash?: true` を足す。`matchesPick`（`server/src/logic/actions/revealAction.ts:117`）で `zone === "trash"` のとき `alsoInTrash === true` の `revealedAs` も参照する（召喚・配置可否は既存の `revealedAs` と同じく本来の種別＝マジックで判定するため Q26287 もそのまま満たす）。
     - #2：`EffectCounter` に `{ ownAttackerBp: TargetFilter }` を1つ足し、`effectCounters.ts` で `state.battle?.attackerInstanceId` が `owner` のスピリットかつ `matchesTarget` に合うなら `effectiveBp`、そうでなければ `0` を返す。
2. **型の形**
   ```ts
   // server/src/types/effectDefContinuous.ts:408 (revealedAs を拡張)
   byOwnColor?: Color // 省略時は自分の任意の効果でオープンされたとき有効
   alsoInTrash?: true // 自分のトラッシュにあるときも cardType・addFamily として扱う
   // server/src/types/effectCounter.ts (1変種追加)
   | { ownAttackerBp: TargetFilter } // アタック中の自スピリットが filter に合えばその実効BP、いなければ 0（Q26288）
   ```
3. **差し込む場所**
   1. **共有判定**：`shared/rules/magicAs.ts:revealedAsEffect`（77-90行）：`e.byOwnColor === undefined || effectSource.colors?.includes(e.byOwnColor)` にし、`zone === "trash"` 用の `trashAsEffect(cardData)`（または引数 `zone: "revealed" | "trash"`）で `alsoInTrash === true` を返す。
   2. `server/src/logic/actions/revealAction.ts:matchesPick`（117行）：`zone === "trash"` のときも `alsoInTrash === true` の `revealedAs` を適用する（トラッシュから回収・参照する `moveCards` 等の全箇所が `matchesPick` を通る）。
   3. `server/src/logic/effectCounters.ts:countEffectCounter`（48行付近）：`typeof counter === "object" && "ownAttackerBp" in counter` を追加し、`state.battle?.attackerInstanceId` が `owner` のフィールドに居て `matchesTarget(state, owner, inst, counter.ownAttackerBp)` なら `effectiveBp(state, owner, inst)`、違えば `0` を返す。
4. **まねするカード**
   - `BS46-087`（`revealedAs`、`shared/rules/magicAs.ts:75`）
   - `selfBp`（`server/src/logic/effectCounters.ts:48`）
5. **気をつける場面**
   - **Q26287**（`CB08-076`）：「いいえ、本来はマジックカードなので、召喚することはできません。」
   - **Q26288**（`CB08-076`）：「はい、その通りです。」

---

## FCB08-22 セルメダルのフィールド配置（`placeSelfOnField` で実装可能）

対象：`CB08-077` #2、#3

1. **今ある仕組みで書けないか**
   - **部品は要らない**。既存のアクション `placeSelfOnField`（`server/src/logic/zones/fieldMagic.ts:131-160`）がまさに「解決中（使用中）のこのマジックを自分のフィールド（`player.field.magics`）に置く」機能であり、内部で `redirectMagicInUse(state, owner, sourceCardId, "field", placed.instanceId)` を呼んで使用後トラッシュ送りを抑止し、枚数上限なく何枚でも置けて（Q26292）、再使用は不可（Q26293）、さらに `notifyOwnFieldMagicPlaced`（`FCB08-16` の発火点）も自動で呼ぶ。
   - **データ形**：`CB08-077` の `magic`（`timing: "main"` / `"flash"`）の `sequence` 先頭に `{ "type": "placeSelfOnField" }` を置くだけでよい（`CB08_PARTS.md` が挙げていた `redirectUsedMagic(to: "fieldMagic")` の新設は不要）。
2. **型の形**
   - 追加なし（既存の `{ type: "placeSelfOnField" }` をそのまま使用）。
3. **差し込む場所**
   - コード変更なし（既存：`server/src/logic/zones/fieldMagic.ts:placeSelfOnField` 131-160行・`placeMagicCardOnField` 101-127行）。
4. **まねするカード**
   - `BSC33-u04.json:1049`（`placeSelfOnField` を使用するマジックカード）：`{ "type": "placeSelfOnField" }`
5. **気をつける場面**
   - **Q26292**（`CB08-077`）：「はい、何枚でも置くことができます。」
   - **Q26293**（`CB08-077`）：「いいえ、発揮できません。」

---

## FCB08-23 手元からのステップ開始時無償召喚（`tegamotoStepSummon`）

対象：`CB08-X01` #2

1. **今ある仕組みで書けないか**
   - `trashSummonAtStep`（`server/src/logic/stepTriggers.ts:276,346,384`）：トラッシュからステップ開始時に召喚する仕組みは既にあるが、走査対象が `player.trashCards` 固定で `player.tegamoto` を走査しない。
   - `flashSummonFromHand`（`server/src/types/effectDef.ts:148-161`）：`from: "tegamoto"` 自体は持つが、フラッシュタイミング専用であり、「自分のアタックステップ開始時にコストを支払わずに召喚できる」ステップ開始誘発として発火しない。
   - **小さく済む案**：既存の `trashSummonAtStep` と同じ設計で `EffectDefTrigger` に `kind: "tegamotoStepSummon"`（または既存 `trashSummonAtStep` に `from?: "trash" | "tegamoto"` を足す）を設ける。既存 `stepTriggers.ts` の `trashSummon` 列に載せれば、ステップ開始時の同時発揮・任意確認・召喚処理がすべて共通化できる。
2. **型の形**
   ```ts
   // server/src/types/effectDefTrigger.ts (1変種追加、または既存 trashSummonAtStep の拡張)
   | {
         id: string
         kind: "tegamotoStepSummon" // 手元にある間、自分の指定ステップ開始時に条件を満たせば無償召喚できる
         levels: null
         step: "start" | "attack" | "end"
         turn: "own" | "opponent" | "both"
         condition?: { anySpiritMatches: TargetFilter } // 例: コスト6以上のスピリットが盤面にいる（自他不問）
         optional: true
     }
   ```
3. **差し込む場所**
   - `server/src/logic/stepTriggers.ts`（`StepFiring` 384行付近・ステップ開始収集・`skip` 276行・`frame` 346行）：手元（`player.tegamoto`）から `tegamotoStepSummon` を収集し、`tegamotoCardsBanned` と `zoneSpiritEffectsDisabled` と `condition` と `summonDenial(..., from: "tegamoto")` を確認した上で、既存の `summonFreeIndexInternal`（`zone: "tegamoto"`）または任意確認付き無償召喚フレームを積む。
4. **まねするカード**
   - `server/src/logic/stepTriggers.ts:384`（`trashSummon` の同時発揮列）。
5. **気をつける場面**
   - `CB08-X01` #2 には公式Q&Aなし。「コスト6以上のスピリットがいるとき」は主語が無いため**お互いのフィールド**のスピリットを見る（`anySpiritMatches`）。また、手元使用禁止（`tegamotoCardsBanned`）や召喚禁止（`summonDenial`）が効いているときは召喚できない。

---

## FCB08-24 フィールド全カード数カウンタ＋自己コスト減算＋相手破壊時非ソウルコアボイド送り

対象：`CB08-X04` #1・#2、`CB08-XX01` #1

1. **今ある仕組みで書けないか**
   - **A. フィールドにあるカード枚数（`ownAllFieldCards` / `bothAllFieldCards`）**：
     - 既存の `EffectCounter` はスピリット数・ネクサス数・ブレイヴ数を個別に数えるものはあるが、「スピリット/アルティメット/ネクサス/創界神ネクサス/合体中ブレイヴ/フィールドに置かれたマジック/裏向きで下にあるカードすべて（ただし煌臨元カードとセット中バーストは除く、Q13642・Q13658）」を合算するカウンタが無い。
   - **B. `selfSummonCost` のカウンタ比例減算（`CB08-XX01` #1）**：
     - `selfSummonCost`（`server/src/types/effectDefCost.ts:412-432`）：`mode: "perOwnFamilySpirit"` は自フィールドの特定系統スピリット数に固定されており、任意のカウンタ（`bothAllFieldCards` 1枚につき -3）を渡せない。
   - **C. 破壊した相手スピリットの非ソウルコア1個ボイド送り（`CB08-X04` #2）**：
     - `destroyedCoresTo`（`server/src/types/timedContent.ts:75`）：プレイヤーへの期間つき効果で全コアをボイドへ送る仕組みであり、「この破壊効果で破壊した**相手の**スピリット1体だけ、ソウルコア以外のコア1個をボイドに置く（自分のスピリットを破壊したときはボイドに置かない、Q13643）」を表せない。
     - `destroy` の `filter: { excludeSelf: true, highestCost: true }` + `anySide: true`：Q13643 の「効果を受けないスピリットを除いて最もコストの高いスピリット（自他問わず）」に合うか、破壊候補抽出時に耐性除外後に最大コストを取る必要がある。
   - **小さく済む案**：
     - A：`shared/rules/` に単一の枚数関数 `countAllFieldCards(board, pid)` を置く（`spirits.length + ultimates.length + nexuses.length + grandwalkers.length + combinedBraves.length + magics.length + underCards合計`、`kourinOrigins` と `burst` は除外）。これを `EffectCounter`（`"ownAllFieldCards" | "bothAllFieldCards"`）と `selfSummonCost` の両方から呼ぶ。
     - B：`selfSummonCost` に `mode: "perAllFieldCards"`（`side: "own" | "both"; per: number`、負数 `-3`）を足し、`shared/cost.ts:1565`（`perOwnFamilySpirit` と同じ総コスト加減算位置）で `countAllFieldCards` を掛ける。
     - C：`DestroyAction` に `voidNonSoulCoreIfOpponent?: number` を足し、`server/src/logic/removal.ts:1316-1330` の破壊時コア行き先処理（既に `partialVoid` による部分ボイド送りがある！）で、破壊された対象が `actorPid !== ownerPid` のとき非ソウルコアから最大 `N` 個をボイドへ送る（ソウルコアしかない場合はボイドへ送らない）。
2. **型の形**
   ```ts
   // server/src/types/effectCounter.ts (2変種追加)
   | "ownAllFieldCards" | "bothAllFieldCards" // 煌臨元・セット中バーストを除くフィールド全カード数（Q13642・Q13658）
   // server/src/types/effectDefCost.ts:416 (selfSummonCost.mode に1変種追加)
   mode: ... | "perAllFieldCards" // side?: "own" | "both", per: number（例: -3）
   // server/src/types/effectAction.ts:155 (DestroyAction に1欄追加)
   voidNonSoulCoreIfOpponent?: number // 相手スピリットを破壊したときのみ、非ソウルコアを最大N個ボイドへ置く
   ```
3. **差し込む場所**
   1. **共有判定**：`shared/board.ts`（または `shared/rules/`）：`countAllFieldCards(board, pid)` を1か所に定義。
   2. `server/src/logic/effectCounters.ts:countEffectCounter`：`"ownAllFieldCards"` / `"bothAllFieldCards"` で `countAllFieldCards` を呼ぶ。
   3. **共有判定（画面のコスト表示とサーバー支払い共通）**：`shared/cost.ts`（1565行の `perOwnFamilySpirit` の隣）：`selfSummonCostNotes(..., "perAllFieldCards")` を処理して総コストへ `count * e.per` を加算する（下限0）。
   4. `server/src/logic/actions/destroy.ts` + `server/src/logic/removal.ts`（1305-1330行）：`destroy` から `voidNonSoulCoreIfOpponent` を破壊コンテキスト経由で `removal.ts` のコア回収処理へ渡し、`ownerPid !== actorPid` かつ非ソウルコア数 `inst.cores - (soulCoreOnInstance ? 1 : 0)` から `Math.min(n, nonSoulCores)` 個をボイドへ送る。また `destroy.ts` の `highestCost` 計算で効果を受けないスピリットを除外してから最大コストを取ることを確認する（Q13643）。
4. **まねするカード**
   - `perOwnFamilySpirit`（`shared/cost.ts:1565`）
   - `partialVoid`（`server/src/logic/removal.ts:1316-1322`）
5. **気をつける場面**
   - **Q13642**（`CB08-X04`）：「その中で、煌臨元カード以外を数えます。また、セットしているバーストはフィールドではなくバーストエリアにあるため数えられません。」
   - **Q13643**（`CB08-X04`）：「効果を受けないスピリットを除いて、最もコストの高いスピリットの中から1体を指定します。自分のスピリットが最もコストが高ければそのスピリットが破壊されます。」
   - **Q13658**（`CB08-XX01`）：「その中で、煌臨元カード以外を数えます。また、セットしているバーストはフィールドではなくバーストエリアにあるため数えられません。」

---

## FCB08-25 デッキ上から煌臨元補充（`fillTo`）＋`ownBraves.color`＋追加煌臨元コスト合計カウンタ

対象：`CB08-X05` #2

1. **今ある仕組みで書けないか**
   - `KourinOriginAddSource`（`server/src/types/kourinOrigin.ts:40-46`）：`self` / `eventTarget` / `field` / `hand` / `trash` / `revealed` / `milled` からの煌臨元追加はあるが、①デッキ上から直接（`from: "deckTop"`）追加する枝が無い、②「煌臨元カードが7枚になるように不足分を追加（途中止め不可、Q13645）」の `fillTo: number` が無い。
   - `EffectCounter.ownBraves`（`server/src/types/effectCounter.ts:88`・`server/src/logic/effectCounters.ts:266-278`）：スピリット状態＋合体中の自分のブレイヴを数える器は既にあるが、絞り込み欄が `symbolCount` と `family` だけで `color?: Color` が無い（Q13646：ブレイヴ自身の色を参照）。
   - `destroy` の `budget: { by: "cost", ... }`：コスト合計までの複数破壊は既存にあるが、「直前に煌臨元として追加したカードすべてのコスト合計」を返すカウンタが無い（Q13647）。
   - **小さく済む案**：
     - `KourinOriginAddSource` に `{ from: "deckTop"; fillTo: number }` を1枝追加し、`kourinAdd.ts` で `Math.max(0, fillTo - (host.kourinOrigins?.length ?? 0))` 枚（デッキ残数上限）を上から追加して `lastMoved` に追加カードIDを記録する。
     - `EffectCounter.ownBraves` に `color?: Color` を1行追加し、`effectCounters.ts:274` で `instHasColor(b, spec.color)` を確認する（合体先スピリットの色ではなくブレイヴ個体 `b` 自身の色＝Q13646 に完全一致）。
     - 追加したカードのコスト合計は既存の `lastMovedCostTotal`（無ければ `EffectCounter` に `"lastMovedCostTotal"` を1行追加）で `destroy.budget` に渡す。
2. **型の形**
   ```ts
   // server/src/types/kourinOrigin.ts:46 (KourinOriginAddSource に1枝追加)
   | { from: "deckTop"; fillTo: number } // 煌臨元が fillTo 枚になるようにデッキ上から不足分を追加（途中止め不可：Q13645）
   // server/src/types/effectCounter.ts:88 (ownBraves に1欄追加)
   | { ownBraves: { symbolCount?: number; family?: FamilyFilter; color?: Color } }
   // server/src/types/effectCounter.ts (1変種追加、既存に無ければ)
   | "lastMovedCostTotal" // 直前に動かしたカード（lastMoved）の印刷コスト合計（Q13647）
   ```
3. **差し込む場所**
   1. `server/src/logic/keywords/kourinAdd.ts`（`moveKourinOriginAdd` / `moveKourinOriginAddPayable`）：`source.from === "deckTop"` を追加。`optional: true` なら「追加する／しない」の1回確認のみ出し（途中止め不可）、実行時は `need = Math.max(0, source.fillTo - (host.kourinOrigins?.length ?? 0))` 枚をデッキ上から `host.kourinOrigins` へ追加し、`recordMoved` に記録する。
   2. `server/src/logic/effectCounters.ts:countEffectCounter`（266-278行）：`ownBraves` に `(spec.color === undefined || instHasColor(b, spec.color))` を追加。また `"lastMovedCostTotal"` で `lastMovedOf(state)` の `getCard(id).cost` 合計を返す。
4. **まねするカード**
   - `BS41-033`（`moveKourinOrigin` の `from: "revealed"`、`server/src/types/kourinOrigin.ts:45`）
   - `BS29-066`（`ownBraves` カウンタ、`server/src/types/effectCounter.ts:88`）
5. **気をつける場面**
   - **Q13645**（`CB08-X05`）：「いいえ、できません。この効果は煌臨元カードが7枚になるように追加しないといけません。」
   - **Q13646**（`CB08-X05`）：「いいえ、違います。自分のフィールドにスピリット状態か合体した青のブレイヴがあるときです。ブレイヴの色を参照しているので、青のスピリットと合体した緑のブレイヴがあっても効果は発揮しません。」
   - **Q13647**（`CB08-X05`）：「いいえ、違います。追加したカードの合計コストが20なら、相手のスピリット/アルティメットをコスト合計20まで好きなだけ破壊できます。」

---

## FCB08-26 `useChangeFree` の固定コスト支払い＋発揮後 `then`

対象：`CB08-XX01` #3

1. **今ある仕組みで書けないか**
   - `UseChangeFreeAction`（`server/src/types/effectActionChange.ts:9-17`・`server/src/logic/keywords/change.ts:236-270`）：手札から【チェンジ】を効果で使用する器は既にあるが、①`runChangeUse` へ `pay: "free"` をハードコードしており「1コスト支払って使用できる（固定1コスト）」が書けない、②「その【チェンジ】の効果発揮後、自分はデッキから1枚ドローする」の `then?: EffectAction` が無い。
   - **小さく済む案**：`UseChangeFreeAction` に `fixedCost?: number` と `then?: EffectAction` を足し、`useChangeFreeHandler` で支払い（`fixedCost` 分のコアをフィールド/リザーブから支払う、または `pay` 選択）を通してから `runChangeUse` を呼び、入れ替え/破棄完了の直後に `then` を再開フレームとして積む。
2. **型の形**
   ```ts
   // server/src/types/effectActionChange.ts:9 (UseChangeFreeAction に2欄追加)
   fixedCost?: number // 省略時は無償（"free"）。指定時は軽減なしの固定コストを支払って使用する
   then?: EffectAction // その【チェンジ】の効果発揮後（入れ替え/破棄後）に解決する
   ```
3. **差し込む場所**（`useChangeFree` の全読み手3か所）
   1. `server/src/logic/keywords/change.ts:changeFreeCandidates`（236-243行）：`action.fixedCost !== undefined` のとき、持ち主が `fixedCost` を支払えるコア数があること（`reserve + field 取れるコア >= fixedCost`）を確認し、払えなければ空配列を返す。
   2. `server/src/logic/keywords/change.ts:useChangeFreeHandler`（245-270行）：`fixedCost` がある場合は既存の支払い手順（`payCore` / `EffectPay`）で固定コストを支払ってから `runChangeUse` を呼ぶ。また `action.then !== undefined` のときは、`runChangeUse` の末尾（`finishMagicUseOrDefer` の直後＝【チェンジ】の効果発揮後）に `action.then` を `ResumeFrame` として積む（`settleDerived` を挟んでから `then` を解決）。
   3. `server/src/logic/actions/pay.ts:841`・`server/src/ai/legalMoves.ts:608`：どちらも `changeFreeCandidates` を呼んでいるため、1. の修正だけで起動可否・AI合法手チェックが自動追従する。
4. **まねするカード**
   - `CB04-069`（`useChangeFree`、`server/src/types/effectActionChange.ts:8`）。
5. **気をつける場面**
   - `CB08-XX01` #3 には個別の公式Q&Aなし。「その【チェンジ】の効果発揮後、自分はデッキから1枚ドローする」は、選んだ【チェンジ】の入れ替え／破棄まで含めて解決し終えた後（派生解決 `settleDerived` の後）に1枚ドローする。

---

# 未実装4節の下調べ（`data/card-notes.json` 記載分）

## 未実装1：`CB08-049`（オウルハードスマッシュ）#2 — カード名異なる自スピリット数に応じた動的BPマイナス

対象：`CB08-049` Lv2『お互いのアタックステップ開始時』

1. **今ある仕組みで書けないか**
   - `timedEffect` の `{ type: "bp", amount: -1000, amountCounter: ... }`（`server/src/types/timedContent.ts:10,40`）：`amountCounter` は `countOnce` を付けない限り計算のたびに自動で数え直す動的変動であり（Q13579 をそのまま満たす）、また `timedEffect` の BP マイナスは BP0 破壊を行わない（Q13578 をそのまま満たす）。
   - `EffectCounter.distinctNameSpirits`（`server/src/types/effectCounter.ts:105`）：カード名の種類数カウンタ自体は既にあるが、両陣営合算固定であり「**自分の**スピリット」に絞れない。
   - **小さく済む案**：`EffectCounter` に `{ ownDistinctNameSpirits: TargetFilter }`（または `distinctNameSpirits` と対称な `ownSpirits` に `distinctByName?: true` を追加）を1行足すだけで書ける。
2. **型の形**
   ```ts
   // server/src/types/effectCounter.ts:105 (distinctNameSpirits の隣に1行追加)
   | { ownDistinctNameSpirits: TargetFilter } // 自分の場のスピリットのうち、絞り込みに合うもののカード名の種類数（Q13579）
   ```
3. **差し込む場所**
   - `server/src/logic/effectCounters.ts:countEffectCounter`（`distinctNameSpirits` の隣）：`state.players[owner].field.spirits` から `matchesTarget` に合うものの `getCard(s.cardId).name` の `Set.size` を返す（`timedContent.ts` の `bp` 動的計算は既存のまま動作）。
4. **まねするカード**
   - `distinctNameSpirits`（`server/src/types/effectCounter.ts:105`）＋ `timedEffect` の `amountCounter`（`server/src/types/timedContent.ts:40`）。
5. **気をつける場面**
   - **Q13578**（`CB08-049`）：「いいえ、破壊されません。また、この効果でBP0になったスピリットは、その後で他のBP-の効果を受けても、BP0になったときの効果は発揮しません。」
   - **Q13579**（`CB08-049`）：「はい、変わります。お互いのアタックステップの間、条件に含まれるスピリットの数が変わるたびに、変化します。」

---

## 未実装2：`CB08-059`（スタッグハードスマッシュ）#1 — コスト6以下の相手の効果で破壊されない

対象：`CB08-059` Lv1･Lv2

1. **今ある仕組みで書けないか**
   - `immunityGrant`（`against: "destroy"`, `by: "opponent"`、`shared/rules/immunity.ts:72-152`）：相手の効果による破壊耐性自体は既にあるが、発生源の種別（`sourceTypes`）絞りしかなく、「**コスト6以下の**相手の効果」（発生源カードのコスト上限 `sourceMaxCost`）で絞る欄が無い。
   - `destroyDenial`（`shared/rules/targetCandidates.ts:454-480`）：`DestroyDenialQuery` に `sourceCardId` / `sourceCost` が渡っていないため、`hasDestroyImmunity` 側で発生源コストを判定できない。
   - **小さく済む案**：`immunityGrant`（`against: "destroy"`）に `sourceMaxCost?: number` を1行足し、`DestroyDenialQuery` に `sourceCardId?: string`（または `sourceCost?: number`、合体時は合体元コストも含む実効コストかカードコストかは未決事項）を転送して `hasImmunityAgainst` で照合する。
2. **型の形**
   ```ts
   // server/src/types/effectDefContinuous.ts (immunityGrant の against:"destroy" に1行追加)
   sourceMaxCost?: number // 発生源のコストがこの値以下の効果による破壊だけを防ぐ
   ```
3. **差し込む場所**
   1. **共有判定**：`shared/rules/immunity.ts:hasDestroyImmunity` / `hasImmunityAgainst`（72-152行）：引数に `sourceCost?: number` を追加し、`effect.sourceMaxCost !== undefined` のときは `sourceCost !== undefined && sourceCost <= effect.sourceMaxCost` のみ耐性を成立させる。
   2. **共有判定**：`shared/rules/targetCandidates.ts:destroyDenial`（454-469行）：`DestroyDenialQuery` に `sourceCost?: number` を追加し、`hasDestroyImmunity` へ渡す。
   3. `server/src/logic/actions/destroy.ts` / `server/src/logic/destroyGate.ts`（`destroyDenial` 呼び出し箇所）：破壊発生源のコスト（`ctx.self` があれば `instBaseCost` 等、マジック等なら `getCard(ctx.sourceCardId).cost`）を渡す。
4. **まねするカード**
   - `immunityGrant`（`against: "destroy"`, `by: "opponent"`, `target: "self"`、`shared/rules/immunity.ts:111-128`）。
5. **気をつける場面**
   - `CB08-059` には公式Q&Aなし。「コスト6以下の相手の効果」には相手のスピリット・ブレイヴ・ネクサス・マジックの効果がすべて含まれ（カード種別不問）、ブレイヴと合体してコスト7以上になっている相手スピリットの効果は防がない点に注意する。

---

## 未実装3：`CB08-066`（仮面ライダーオーズ タトバ コンボ（真のオーズ））#2 — エンドステップ自己破壊

対象：`CB08-066` Lv1･Lv2『このスピリットの煌臨/アタック時』末尾「このターンのエンドステップにこのスピリットを破壊する。」

1. **今ある仕組みで書けないか**
   - `atEndStep`（`server/src/types/effectActionScheduled.ts:6`・`server/src/logic/actions/timedEffect.ts:1795-1799`）＋ `destroySelf`（`server/src/logic/actions/destroy.ts:1381-1401`）：エンドステップ予約の仕組み自体は既にあるが、2か所だけ足りない：
     1. `atEndStepHandler`（`timedEffect.ts:1799`）が `selfInstanceId: self?.instanceId` を保存しておらず、エンドステップ実行時に `self` が `null` になってしまう（`stepTriggers.ts:276,403` は既に `selfInstanceId` を読む実装を持っている）。
     2. `destroySelfHandler`（`destroy.ts:1395-1399`）が自分の効果による自破壊のときに `destroyDenial`（「効果で破壊されない」：Lv2 効果による Q13621）を確認しておらず、また対象がアルティメットに変化していた場合（Q13622）のガードが無い。
   - **小さく済む案**：新規アクション型は不要。`atEndStepHandler` で `selfInstanceId` を引き継ぎ、`destroySelfHandler` に `destroyDenial` チェックと（`self` がスピリット指定のとき）`instKind(self) === "spirit"` チェックを足すだけで完結する。
2. **型の形**
   ```ts
   // server/src/types/effectActionScheduled.ts:6 (atEndStep に1欄追加、または省略可)
   | { type: "atEndStep"; action: EffectAction; bindSelf?: true } // bindSelf:true で selfInstanceId を紐づけてエンドステップへ渡す（Q13622）
   ```
3. **差し込む場所**
   1. `server/src/logic/actions/timedEffect.ts:atEndStepHandler`（1795-1799行）：`action.bindSelf === true && self` のとき `selfInstanceId: self.instanceId` を `turnEndActions` に記録する（`stepTriggers.ts:276,306,403` はすでに `selfInstanceId` 生存確認と `self` 引き渡しに対応済み）。
   2. `server/src/logic/actions/destroy.ts:destroySelfHandler`（1394-1400行）：`destroyDenial(state, { ownerPid: selfPid, target: self, cause: "effect", actorPid: owner, sourceType: srcType })` が非 null なら破壊せずログを出して終了する（Q13621）。また、元の効果が「このスピリットを破壊する」のとき `instKind(self) === "ultimate"` なら破壊しない（Q13622）。
4. **まねするカード**
   - `CB04-053`（`summon.ts:1016-1020` の `scheduleAtEndStep` が `selfInstanceId: inst.instanceId` を付けて `turnEndActions` へ積む既存実装）。
5. **気をつける場面**
   - **Q13621**（`CB08-066`）：「はい、破壊されません。」
   - **Q13622**（`CB08-066`）：「はい、破壊されます。ただし、アルティメットになっていたら、破壊されません。」

---

## 未実装4：`CB08-075`（ライドベンダー）#1 — セルメダル破棄で相手バースト確認

対象：`CB08-075` Lv1･Lv2 フラッシュ

1. **今ある仕組みで書けないか**
   - **部品は要らない**。既存の `pay` の `cost: { type: "moveCards", from: "fieldMagic", dest: "trash", count: 1, pick: { name: "セルメダル" } }` と、`then: { type: "peekOpponentBurst" }`（`server/src/types/effectAction.ts:245`）がすでに存在する。
   - `server/src/logic/actions/pay.ts:314` にも `peekOpponentBurst: (state, owner) => state.players[opponentOf(owner)].burst !== null` が実装済みのため、相手がバーストをセットしていないときは起動不可になり、起動時は持ち主だけが見て裏向きセットのまま残る（Q23796 に完全一致）。
   - **データ形**：`CB08-075` の `effects` に `kind: "activated", timing: "flash", levels: [1, 2], action: { type: "pay", cost: { type: "moveCards", from: "fieldMagic", dest: "trash", count: 1, pick: { name: "セルメダル" } }, then: { type: "peekOpponentBurst" } }` を追加するだけ。
2. **型の形**
   - 追加なし（既存の `{ type: "peekOpponentBurst" }` を使用）。
3. **差し込む場所**
   - コード変更なし（既存：`server/src/types/effectAction.ts:245`、`server/src/logic/actions/pay.ts:314,925`）。
4. **まねするカード**
   - `CB08-075-e2`（`data/cards/CB08-u02.json:2100-2121` の同一 `pay.cost`）＋ `{ "type": "peekOpponentBurst" }`。
5. **気をつける場面**
   - **Q23796**（`CB08-075`）：「内容を確認したら、裏向きにしてセットしてあるバーストに戻します。」

---

# 順番と組み分け

全41枚（部品待ち37枚＋未実装4節の4枚）を、同じファイルを触る部品が同じ組に収まるよう **4組（9〜11枚ずつ）** に分ける。4組はほぼ独立して並行実装できる（`CB08-021` の `FCB08-4` のみ `FCB06-11` 実装後に着手が望ましい）。

| 組 | 枚数 | 担当カード | 担当部品 | 主に触るファイル |
|---|---:|---|---|---|
| **組1**（チェンジ・手元・ステップ・フィールド数） | 10枚 | `CB08-014`, `036`, `037`, `048`, `060`, `072`, `074`, `X01`, `X04`, `XX01` | `FCB08-2`, `8`, `13`, `15`, `18`, `19`, `20`, `23`, `24`, `26` | `server/src/logic/keywords/change.ts`, `server/src/logic/handSwap.ts`, `shared/rules/handSwap.ts`, `shared/rules/handUsage.ts`, `server/src/logic/handAbilityGate.ts`, `server/src/logic/stepTriggers.ts`, `server/src/logic/PhaseManager.ts`, `server/src/logic/removal.ts`, `shared/board.ts` |
| **組2**（コスト・セルメダル・指定アタック） | 11枚 | `CB08-017`, `022`, `023`, `024`, `028`, `030`, `064`, `065`, `067`, `075`(#1), `077` | `FCB08-3`, `5`, `16`, `17`, `22`(不要), 未実装`075`(#1・不要) | `shared/cost.ts`, `server/src/types/effectDefCost.ts`, `server/src/logic/handFreeSummon.ts`, `shared/block.ts`, `shared/rules/activation.ts`, `server/src/types/constraintDef.ts` |
| **組3**（煌臨・煌臨元・除外・移送・エンド破壊） | 9枚 | `CB08-021`, `033`, `034`, `039`, `044`, `045`, `066`(#2), `069`, `X05` | `FCB08-4`, `6`, `7`, `9`, `10`, `11`, `25`, 未実装`066`(#2) | `shared/rules/kourin.ts`, `server/src/logic/keywords/kourin.ts`, `server/src/logic/keywords/kourinAdd.ts`, `scripts/check-kourin-text.ts`, `server/src/logic/actions/moveCards.ts`, `shared/rules/payMoveCards.ts`, `shared/rules/symbols.ts`, `server/src/logic/state/continuous.ts`, `server/src/logic/actions/timedEffect.ts`, `server/src/logic/actions/destroy.ts` |
| **組4**（借り効果・カウンタ・耐性・オーラ・オープン扱い） | 11枚 | `CB08-010`, `011`, `046`, `049`(#2), `051`, `053`, `059`(#1), `070`, `076`, `X02`, `X06` | `FCB08-1`, `12`, `14`, `21`, 未実装`049`(#2), 未実装`059`(#1) | `server/src/types/effectCounter.ts`, `server/src/logic/effectCounters.ts`, `shared/rules/level.ts`, `server/src/types/auraCondition.ts`, `shared/rules/bp.ts`, `server/src/types/effectActionBorrowed.ts`, `server/src/logic/actions/movedCardTrigger.ts`, `shared/rules/magicAs.ts`, `server/src/logic/actions/revealAction.ts`, `shared/rules/immunity.ts`, `shared/rules/targetCandidates.ts` |

- **着手順のおすすめ**：
  1. 先に **組2**（部品不要2枚＋小粒4部品で最も軽く、`shared/cost.ts` の変更を先に確定できる）と **組4**（`effectCounter.ts` の土台と重めの `FCB08-14` を早めに着手）。
  2. 並行して **組3**（`FCB08-11`《檀黎斗神煌臨》は設計確定済み。`CB08-021` のみ `FCB06-11` 待ちのため最後尾に回す）。
  3. **組1**（`change.ts` に6部品が集約されるため、1人が連続して組むと衝突ゼロで最も速い。`shared/cost.ts` の `FCB08-24` 1行追加だけは組2のマージ後または別行追加で整合）。

---

# 決めたこと（2026-12-27 Claude。効果文と既存の同じ文のカードで決めた）

- `CB08-X02` #3：アタック中のデッキ枚数に合わせて変わる。「トラッシュにあるカード10枚につき」の `SD41-X02-e2`（`symbolAddGrant`＋`attackingOnly`＋`div`）と同じ形で書く
- `CB08-021` #1：`CB08-021` がトラッシュにある間、対象のカードはどれも2枚分として扱う（自身を除外するときだけではない）。「扱える」でなく「扱う」だが「2枚分として**も**」なので、1枚分と数えてもよい
- `CB08-059` #1：合体しているスピリットのコストは、ブレイヴを足したもので見る（ほかのコスト判定と同じ）
- `CB08-051`・`CB08-X06`：借りたフラッシュ『アタック時』は、期間つきの効果（`timedContent`）として付ける。`CardInstance` に専用の欄は足さない

# 下調べの時点で決められなかったこと（上で決めた）

| 問い | 読みの案 | 影響するカード |
|---|---|---|
| `CB08-X02` #3『このスピリットのアタック時』「自分のデッキ10枚につき、このスピリットに赤のシンボル1つを追加する」は、アタック宣言時の枚数固定か、バトル中のデッキ枚数変動に追随するか（公式Q&Aなし） | 案A：アタック中のデッキ枚数変化に追随（`liveCounter`）／案B：アタック時効果解決時の枚数で固定（`countCounter`） | `CB08-X02` |
| `CB08-021` #1「自分の『ゲムデウスバグスター』の効果でトラッシュのカードを除外するとき」は、トラッシュに `CB08-021` がある間、他の「バグスター」/「パラド」/「ポッピー」カードを除外する場合も1枚を2枚として数えるか、`CB08-021` 自身を除外するときだけ2枚分か（公式Q&Aなし、かつ `FCB06-11` 未実装） | 案A：テキストどおり `CB08-021` がトラッシュにある間、任意の「バグスター」/「パラド」/「ポッピー」1枚を2枚分として数える（`CB08-021` 自身を除外しても可）／案B：`CB08-021` 自身を除外するときのみ2枚分 | `CB08-021` |
| `CB08-051`・`CB08-X06`（`FCB08-14`）で借りた相手のフラッシュ『このスピリットのアタック時』効果を「フラッシュタイミングで何回でも発揮できる（Q13587・Q13655）」のを、時限付与（`timedContent` に借りた `cardId` 起動効果を持たせる）で実装するか、専用の一時起動スロットにするか | 案A：`timedContent` に `{ type: "borrowedFlashAttack"; cardId: string; effectId: string }` を1ターン付与し、`shared/rules/activation.ts` と `activateAbility.ts` で通常フラッシュ効果と同じ起動列へ載せる／案B：専用フィールドを `CardInstance` に持つ | `CB08-051`, `CB08-X06` |
| `CB08-059` #1「コスト6以下の相手の効果で破壊されない」で、相手スピリットがブレイヴと合体しているときの「コスト6以下」は合体後の合計コストで見るか、元のスピリットコストで見るか（公式Q&Aなし） | 案A：バトスピ総合ルールどおり、合体スピリットのコストはブレイヴのコストを加算した値（`instAllCosts` の最大値、ただしブレイヴ自身の【合体中】効果でも合体スピリットの効果として扱うか要確認）／案B：カード印刷コストのみ | `CB08-059` |




