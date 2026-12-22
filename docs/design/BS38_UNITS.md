# BS38 単位表（段5 実装計画）

- 対象：88枚（`data/staging/BS38.json` 140枚のうち、`data/cards/` 未実装の残りすべて。赤 17・紫 16・緑 19・白 13・黄 7・青 16・多色 0）。
- 全節数：173節（赤 37・紫 28・緑 37・白 26・黄 14・青 31）。
- 各色の処理順の表：`docs/design/BS38_PLAN_red.md`・`BS38_PLAN_purple.md`・`BS38_PLAN_green.md`・`BS38_PLAN_white.md`・`BS38_PLAN_yellow.md`・`BS38_PLAN_blue.md`。
- **読み** の行の一覧（全 1件）：
  - `BS38-RVX01` 光龍騎神サジット・アポロドラゴン（`RVX01-1`）：このスピリットが左右に異魔神ブレイヴを1つずつ合体しているとき、外側の空き枠に別スピリットを合体できるか、および離脱時の2体の残留・分離順（公式Q&Aなし）。

## 1. 部品の表

足りない部品（色をまたいで重複統合）：新しい部品 **N** 4個・既存の器に欄を足す **F** 21個（計 25個）。

| 番号 | 区分 | 部品名 | 使うカード（節） | 組み合わせで書けない理由 |
| :-- | :-- | :-- | :-- | :-- |
| N1 | N | 相手の効果によるライフ減少適用直前の手札破棄割り込み契機（`beforeOwnLifeDamagedFromHand`） | BS38-073（073-1） | 減少上限1化（`lifeGuard`）と直後のフラッシュ使用（`thenPay`）は既存で書けるが、ライフ減少適用直前に手札から破棄して割り込む誘発の契機が無い |
| N2 | N | 異魔神ブレイヴのターン1回アタック許可制約（`allowImajinAttack`：`oncePerTurn: true`） | BS38-RVX06（RVX06-1） | 効果無効・疲労せずアタック・ステータス書換は既存（＋F15）で書けるが、`shared/rules/attack.ts` が異魔神を無条件でアタック不可にしておりターン1回アタック可へ上書きする制約が無い |
| N3 | N | 手札バースト複数同時宣言・遅延順次解決（`activateHandBurstsIgnoringCondition`） | BS38-X06（X06-2） | 既存の `activateBurstIgnoringCondition`（`from: "hand"`）は1枚即時解決のみで、複数枚の同時宣言・割込1回集約・他アタック時効果後への遅延順次解決を書けない |
| N4 | N | 異魔神ブレイヴの左右2体同時合体（`combineLimit` `imajinLeftAndRight`） | BS38-RVX01（RVX01-1） | 既存の `combineLimit` は通常ブレイヴの数上限のみで、`shared/summon.ts` が異魔神2体同時合体を禁止しており1ホストに異魔神2体を保持する仕組みが無い |
| F1 | F | `openedBy` のカード名発生源軸（`sourceName`）＋【砲撃】手札回収時無償召喚経路 | BS38-002（002-1）・BS38-006（006-1） | 既存の `openedBy` はキーワード名のみで、特定カード名の【砲撃】等でオープン時に宣言を取りライフ減少後の手札回収タイミングで召喚する差し込み口が無い |
| F2 | F | `targetKindsGrant` の `kidoBurstOnly: true` 軸 | BS38-005（005-1） | バースト効果の解決中かつ【起導】経由で発動したかを `targetKindsGrant` の判定が読めない |
| F3 | F | `destroy` の破壊対象不成立判定軸（`lastDestroyAttemptedCount` 等） | BS38-007（007-1） | 既存の `lastDestroyedCount` は復活残留と破壊対象不在を区別できず、「破壊できなかったとき（復活残留は破壊扱い）」を書けない |
| F4 | F | `draw` の `fromBottom: true` 軸 | BS38-066（066-1） | 既存の `draw` はデッキの上から引くか `nth` 枚目を引く形のみで、デッキの下から順に2枚引く処理を書けない |
| F5 | F | `EffectCounter` の `ownDistinctNameSpirits: TargetFilter` 軸 | BS38-012（012-2） | 既存の `distinctNameSpirits` は両陣営を数える固定仕様で、自分のスピリットだけに絞れない |
| F6 | F | `colorlessGrant` の対象種別軸（`kinds: ["ultimate"]`）と `phaseTurn` | BS38-015（015-2） | 既存の `colorlessGrant` はスピリット専用で、アタック中の自分のアルティメットに適用できずステップ限定も無い |
| F7 | F | `freeSummonFromHand` の `opponentSpiritVanishedByOwnEffect` イベント＋発生源フィルタ軸 | BS38-016（016-1） | 既存の `freeSummonFromHand.event` に相手スピリット/アルティメットの消滅誘発が無く、発生源の系統を絞る軸も無い |
| F8 | F | `EffectCounter` の `lastDestroyedLevel` 軸 | BS38-069（069-1） | `record.ts` が破壊数・シンボル数しか記録しておらず、破壊されたスピリットの破壊直前のLvを後続の `draw.countCounter` に渡せない |
| F9 | F | `SoulCoreZoneCond` への `"removed"` 値追加 | BS38-071（071-1） | 既存の `SoulCoreZoneCond` は場・リザーブ・トラッシュ・ライフの4箇所しか見ず、除外されたソウルコアを判定できない |
| F10 | F | `TargetFilter` のキーワード名部分一致軸（`keywordNameContains: "神速"` 等） | BS38-RV009（RV009-1）・BS38-RV010（RV010-2）・BS38-X03（X03-2） | 既存の `keyword` は1個の一致のみで、《神速封印》・【ソウル神速】等を含む効果名部分一致を書けない |
| F11 | F | `revealOpen` の `untilMatch: { pick, count }` 軸＋`moveCards` の `ignoreSummonCondition: true` 軸 | BS38-XX01（XX01-1） | 事前に必要なオープン枚数が決まらないため固定枚数 `revealOpen` で書けず、アルティメットの召喚条件無視召喚も無い |
| F12 | F | `freeSummonFromHand` の `event: "ownBurstActivated"` と `burstColor` 軸 | BS38-030（030-1） | 既存の `freeSummonFromHand` に自分のバースト発動後イベントと色絞り込みが無い |
| F13 | F | `ownSetBurstAlsoOn` の拡張（`color`・`"opponentAttacked"`・生存再検証・`lifeAs`） | BS38-CP06（CP06-1） | 既存の `ownSetBurstAlsoOn` に白限定・相手アタック後・解決直前の生存再検証・特定名バースト発揮時のライフ3みなしが無い |
| F14 | F | `costMod` カウンタへの `ownTegamotoCards` 追加 | BS38-037（037-2） | `shared/cost.ts` の `countCostModCounter` に自分の手元のカード枚数カウンタが無い |
| F15 | F | `braveStatsAs` への `phaseTurn`・`filter`（異魔神・コア1個以上）・`symbolCount` 省略可の追加 | BS38-RVX06（RVX06-1） | 既存の `braveStatsAs` は常時・全ブレイヴ対象・シンボル1固定で、自分のアタックステップ限定・コア1個以上の異魔神限定・シンボル未付与を書けない |
| F16 | F | `fieldEvent`（`ownSpiritSummoned`）での `paidCostOnly` 対応＋`CardPick` の `sameFamilyAsEventSubject` 軸 | BS38-RVX05（RVX05-2） | 無償召喚と有償召喚の区別および、召喚されたスピリットと共通系統を持つ手札カードの動的絞り込みが既存軸で書けない |
| F17 | F | `TargetFilter` への `maxCostAsBurstEvent: true` 軸 | BS38-044（044-2） | 発動したバーストのコストは動的に決まるため固定の `maxCost` で書けない |
| F18 | F | `EffectCounter` への `"attackerCost"` 追加 | BS38-047（047-1） | アタックしているスピリット/アルティメットの現在コストを `discard.countCounter` に渡す手段が無い |
| F19 | F | `TargetFilter` への `lowestCost: true` 軸 | BS38-059（059-1） | 候補の中で最小コストの個体だけを抽出してプレイヤーに1体選ばせる絞り込み（`highestCost` の対）が無い |
| F20 | F | `FieldEvent` への `ownHandDiscardedByEffect` 追加 | BS38-065（065-1） | お互いの効果による自分の手札破棄の発火点が `fieldEvent` に存在しない |
| F21 | F | `IfCond` への `burstActivatedFromHand: true` 条件追加 | BS38-076（076-1）・BS38-RV021（RV021-1）・BS38-RV041（RV041-1） | バースト発動元が手札かセットかを `if` で分岐する条件軸が無い |

## 2. 単位の表

全 10単位（1単位 8〜9枚、新部品 0〜3個）。

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
| :-- | :-- | :-- | :-- |
| u01 | BS38-001 BS38-003 BS38-004 BS38-008 BS38-048 BS38-049 BS38-060 BS38-067 BS38-RV001（9枚・赤既存） | なし | なし |
| u02 | BS38-002 BS38-005 BS38-006 BS38-007 BS38-RV026 BS38-X01 BS38-009 BS38-010 BS38-011（9枚・赤6＋紫既存3） | F1・F2・F3 | なし |
| u03 | BS38-066 BS38-RVX01 BS38-012 BS38-013 BS38-014 BS38-050 BS38-051 BS38-061 BS38-068（9枚・赤2＋紫7） | N4・F4・F5 | なし |
| u04 | BS38-015 BS38-016 BS38-069 BS38-CP04 BS38-RV004 BS38-018 BS38-019 BS38-020 BS38-021（9枚・紫5＋緑既存4） | F6・F7・F8 | u03（EffectCounter） |
| u05 | BS38-RV028 BS38-022 BS38-023 BS38-052 BS38-053 BS38-071 BS38-RV009 BS38-RV010 BS38-X03（9枚・紫1＋緑8） | F9・F10 | なし |
| u06 | BS38-070 BS38-CP05 BS38-RV008 BS38-RV024 BS38-RV037 BS38-RVX03 BS38-XX01 BS38-030 BS38-073（9枚・緑7＋白2） | N1・F11・F12 | u04（freeSummonFromHand） |
| u07 | BS38-026 BS38-027 BS38-031 BS38-054 BS38-055 BS38-063 BS38-072 BS38-CP06 BS38-037（9枚・白8＋黄1） | F13・F14 | なし |
| u08 | BS38-025 BS38-RV013 BS38-032 BS38-038 BS38-056 BS38-RV033 BS38-RV039 BS38-RVX05 BS38-RVX06（9枚・白2＋黄6＋青1） | N2・F15・F16 | なし |
| u09 | BS38-024 BS38-040 BS38-041 BS38-042 BS38-044 BS38-047 BS38-058 BS38-059（8枚・白既存1＋青7） | F17・F18・F19 | u04・u05（EffectCounter・TargetFilter） |
| u10 | BS38-065 BS38-076 BS38-RV019 BS38-RV020 BS38-RV021 BS38-RV034 BS38-RV041 BS38-X06（8枚・青8） | N3・F20・F21 | なし |
