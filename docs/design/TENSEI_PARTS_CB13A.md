# 足りない部品一覧（CB13 前半：CB13-001〜CB13-042）

`docs/design/TENSEI_PLAN_CB13A.md` のうち、`実装` 列が **足りない（C13A-*）** のものを部品ごとにまとめた一覧。
`docs/design/TENSEI_CB.md` で設計済みの《零転醒》・【TP装甲】・【VPS装甲】・転醒後→転醒前（コア移動なし）の戻しは「設計どおり」とし、ここには載せない。
※ 旧 `C13A-12`（`CB13-038(B)`・`CB13-039(B)` の 2節）は `TargetFilter.anyOf`＋`costIgnoringBraves`（先例 `BS44-RV006`）で既存対応できるため削除し、欠番とした。

| 部品ID | 足りない部品 | 使うカード（節） | 既存の仕組みで足りない理由 |
| --- | --- | --- | --- |
| C13A-1 | カード状態のときだけ別名扱いする常時効果（フィールドでは別名扱いしない） | **CB13-004(A)**（1節） | 既存の `nameAsGrant`（`selfInZones: true`）はフィールドでも別名扱いし、`trashNameAs` はトラッシュ限定。場を除きカード状態のゾーンのみに効かせる軸（`zonesOnly?: true` 等）が無い（Q14104）。 |
| C13A-2 | `RebirthWhen` の拡張（`flashTiming` の自分ターン限定・条件付き、相手スピリットのアタック/ブロック時） | **CB13-010(A)**（2節）、**CB13-027(A)**（3節）、**CB13-029(A)**（2節） | 既存の `RebirthWhen`（`server/src/types/cardFace.ts`）の `flashTiming` には `turn`（`"own"` 限定）と `condition` が無く、相手スピリットのアタック/ブロック時（`opponentSpiritAttacksOrBlocks` 等）も無い。 |
| C13A-3 | `costMod`（`mode: "set"`）の条件に「指定条件の相手スピリットがいない間」を追加 | **CB13-013**（1節） | `EffectDefCost` の `costMod`（`mode: "set"`）の `condition` は `{ count: AuraCounter; atLeast: number }` 等のみで、「系統：「袖付き」を持つ相手のスピリットがいない間」を表す `atMost: 0` / `noOpponentSpiritMatches` 等が書けない。 |
| C13A-4 | 相手の【NT-D】の発揮を封じる `GlobalConstraintDef` | **CB13-016**（2節） | `GlobalConstraintDef` に相手の `swapWithHand`（`keyword: "ntd"`）の発揮を止める制約が無い。 |
| C13A-5 | 複数の `fieldEvent`（召喚と転醒）で個体ごとの `oncePerTurn` 枠を共有する仕組み | **CB13-023**（1節） | `ownSpiritSummoned` と `ownFlipped` は別々の `fieldEvent` であり、2エントリに分けると個体ごとの「ターンに1回」が別々に消費されてしまう（共有キー `onceKey` または複合イベントが必要。Q14129〜Q14131）。 |
| C13A-6 | `Pierce`（`ArmorName`）への `vpsArmor` 追加（「【PS装甲】/【VPS装甲】以外では防げない」） | **CB13-028(B)**（2節） | `shared/rules/pierce.ts` の `ArmorName` は現在 `"psArmor"` までで `"vpsArmor"` が無い（`TENSEI_CB.md` の【VPS装甲】実装と併せて `stoppedOnlyBy: ["psArmor", "vpsArmor"]` を通す拡張が必要。Q14141）。 |
| C13A-7 | 【換装】で入れ替える直前に『このスピリットの転醒時』効果を発揮する割り込みフック | **CB13-030(B)**（4節） | `handSwapOnEvent`（`logic/keywords/kansou.ts`）に、入れ替え対象（場から手札に戻る側）の割り込み効果を手札に戻る前に発火させる仕組みが無い（Q14158）。 |
| C13A-8 | `flashSummonFromHand` のコストに「指定ネクサス1つを疲労させることでコストを支払わずに召喚」を追加 | **CB13-031(A)**（1節） | `flashSummonFromHand` の `payment: "free"` は `discardHandCost` のみ対応で、自分のネクサス1つを疲労させるコストが無い。 |
| C13A-9 | `GlobalConstraintDef` の「効果でバトルを終了できない」 | **CB13-032**（2節） | 既存の `cantEndAttackStepByEffect` はアタックステップ終了のみを止め、バトルを終了する効果（`endBattle` 等）を止める軸が無い（Q14165）。 |
| C13A-10 | `freeSummonFromHand` の新規きっかけ3種（相手ライフ減少＋ライフ上限／相手ブレイヴ・ネクサス効果での相手手札増加／自分のスピリットまたはネクサスが相手によって破壊されたとき） | **CB13-035**（1節）、**CB13-037**（1節）、**CB13-038(A)**（1節） | `EffectDefSelfSummon`（`freeSummonFromHand`）に上記3種のきっかけが無い（既存の `ownSpiritDestroyed` はネクサス破壊に反応しない）。 |
| C13A-11 | 相手の高コスト効果の対象になったとき手札から1コスト支払って召喚し、その効果の対象を自身以外の自分のスピリット1体のみに変更する割り込み | **CB13-036**（1節） | 既存の `targetRedirect` 手札召喚は `onlyOp: "coreRemove"` 限定または召喚した自身への付け替え（`to: "summoned"`）のみ。発生源コスト5以上の相手効果全般に対し、召喚して対象を「自身以外の自分のスピリット1体のみ」に変更＋`uniqueByName: true` の仕組みが無い（Q14169〜Q14173）。 |
| C13A-13 | `ConstraintDef.ignoreBraveCondition` のカード名指定（`braveName`） | **CB13-042**（1節） | `server/src/types/constraintDef.ts` の `ignoreBraveCondition` は `braveColor` / `braveFamily` / `braveSymbolless` / `braveOnlyColor` / `braveSagaOnly` のみで、特定カード名指定（`braveName`）が無い。 |
| C13A-14 | 場の発生源による、手札の指定カード名召喚時の「軽減シンボルすべてを満たした扱い」 | **CB13-042**（2節） | `reductionFill` は固定個数 `count` 指定のみで「すべて」が無く、`summonPayOff`（`treatAs: "fullReduction"`）は破壊/疲労コスト必須、`selfSummonCost`（`mode: "fullReduction"`）は召喚カード自身のみ。 |
| C13A-15 | `GlobalConstraintDef` の `ownNexusIndestructible` に通常ネクサス限定の `families` 指定を追加 | **CB13-008**（2節） | `server/src/types/globalConstraint.ts` の `ownNexusIndestructible` は現在 `families` が `includeGrandwalkers: true`（創界神ネクサス含む、`SD56-RV007`）と対になっており、通常ネクサス限定の系統指定（系統：「母艦」を持つ自分のネクサスすべては相手の効果で破壊されない）が書けない。 |
