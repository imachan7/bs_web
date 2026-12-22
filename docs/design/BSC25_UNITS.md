# BSC25 単位表

対象：`data/staging/BSC25.json`（全 54 枚）のうち `data/cards/` 未収録の **44 枚**（赤 14 枚・23 節／紫 15 枚・23 節／緑 15 枚・25 節、計 **71 節**）。既存収録済み 10 枚（`BSC25-031`〜`035`・`037`〜`040`・`X04`）は対象外。

## 読みの行

該当なし（全 71 節とも `BSC25_QA.md`・`CONFIRMED_RULES.md`・既存先例で確定）。

確かめ直した行（2026-12-23）：X05-2 の期間は効果文に無いが、同じ形（アタック時・期間なし・相手はマジックを使用できない）の P077-e3 に合わせて「このバトルの間」。020-2 で [ソウルコア] を含めるかは持ち主が選ぶ（SOULCORE.md §1）。

F1・F4 は、実装の前に既存の部品の組み合わせ（特定カードの無償召喚を先に出し、しなかったときに手札に加える／通常の召喚に進む）で書けないかを先に確かめる。書ければ部品を足さない。

## 1. 部品の表

新規部品（N）は 0 件、既存器への欄・分岐追加（F）は 11 件。

| 番号 | 名前 | 使うカード | 組み合わせで書けない理由 |
|---|---|---|---|
| F1 | `moveCards`（`dest:"hand"`）の特定カード無償召喚置き換え（`summonInsteadPick`） | `BSC25-003` | 既存の `orHand:true` は召喚が主で全候補に掛かり、「手札に加える1枚が特定カードのときだけかわりに無償召喚できる」が書けない |
| F2 | `opponentSpiritDestroyed` の `killerFilter`＋発生源自身（バトル破壊含む）OR（`killerAlsoSelf`） | `BSC25-008` | `killerIsSelf:true` はバトル破壊を除外し、`killerFilter` の `TargetFilter` には発生源自身のみを指す軸が無い |
| F3 | `freeSummonFromHand`（`ownSpiritDestroyed`）の相手の効果限定破壊（`byOpponentEffectOnly`） | `BSC25-016` | 既存の `byOpponent:true` はバトルのBP比べによる破壊も含めてしまい、「相手の効果で破壊されたとき」を区別できない |
| F4 | `moveCards`（`dest:"summon"`, `pay:"cost"`）の特定カード無償化（`freeIfPick`） | `BSC25-019` | 既存の `MoveCardsSummonAction` は `pay:"cost"` と `pay:"free"` の二択で、選んだ1枚が特定カードのときだけ無償にする分岐が無い |
| F5 | `IfCond` の直前 `removeCores` によるソウルコアのトラッシュ移動判定（`lastMovedSoulCoreToTrash`） | `BSC25-020` | 既存の `soulCoreIn` は元からトラッシュにあった場合も真になってしまい「この効果で置いたとき」を判定できない |
| F6 | `CardPick` の動的コスト上限（`maxCostCounter`） | `BSC25-036` | 既存の `CardPick.cost` は固定値のみで、自分のライフ数（`"ownLife"`）を上限に取る欄が無い |
| F7 | `freeSummonFromHandOnOwnSummoned` のトラッシュ誘発（`zones`）＋特定カード名スピリット召喚時（`when:"spiritSummoned"`, `spiritName`） | `BSC25-X02`・`BSC25-028` | 既存の `freeSummonFromHandOnOwnSummoned` は手札専用かつ特定名スピリット召喚時が無く、`trashSummonOnNameSummoned` はブレイヴ召喚（`imajinOnly`）に非対応 |
| F8 | `IfCond` の直前 `placeCores` 対象2体が同一ブレイヴと合体している判定（`lastTargetsShareBrave`） | `BSC25-022` | 既存の `ownImajinHasTwoSpirits` は場の存在しか見ず、コアを置いた2体が同じブレイヴと合体しているかを判定できない |
| F9 | `blockExhaustSpirit` の発生源つき耐性判定（`blockExhaustSpiritCandidates`） | `BSC25-030` | 現行の `RuleValidator.ts`／`GameEngine.ts` は回復スピリット有無しか見ず、発生源の効果を受けない相手スピリットを疲労コスト候補から除外しない（Q11955） |
| F10 | `combineOwnBrave` の異魔神空き枠合体（分離不可・`imajinEmptySlotOnly`）＋合体させたホストを `pay.then` の `refresh` へ渡す欄 | `BSC25-049` | 既存の `alsoCombinedBraves:true` は既存ホストを分離して付け替える仕様のため Q26173 に反し、合体させたホストを `then` の `refresh` 対象に引き渡す経路も無い |
| F11 | `pay`（`bindPaidValues`）× `cantUseMagicForPid` の破壊した相手スピリットと同色指定（`colors:"paid"`） | `BSC25-X05` | 既存の `cantUseMagicForPid.colors` は固定配列か `"event"` のみで、`pay` の `cost:destroy` で破壊した相手スピリットの色を束縛する経路が無い |

## 2. 単位の表

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
|---|---|---|---|
| u01 | BSC25-001・BSC25-002・BSC25-004・BSC25-005・BSC25-006・BSC25-007・BSC25-009・BSC25-010・BSC25-041・BSC25-044・BSC25-045・BSC25-X01 | なし | — |
| u02 | BSC25-003・BSC25-008・BSC25-011・BSC25-012・BSC25-013・BSC25-014・BSC25-015・BSC25-017 | F1・F2 | — |
| u03 | BSC25-016・BSC25-018・BSC25-019・BSC25-020・BSC25-042・BSC25-046・BSC25-047・BSC25-021 | F3・F4・F5 | — |
| u04 | BSC25-036・BSC25-X02・BSC25-022・BSC25-023・BSC25-024・BSC25-025・BSC25-026・BSC25-028 | F6・F7・F8 | — |
| u05 | BSC25-027・BSC25-029・BSC25-030・BSC25-043・BSC25-048・BSC25-049・BSC25-X03・BSC25-X05 | F9・F10・F11 | — |
