# 超煌臨編の残り：回復・離脱・BP破壊上限の7枚（2026-12-30）

処理順の表は `BS50_PLAN_basic.md`・`BS50_PLAN_gw.md`・`BS51_PLAN_basic.md`・`REST_GW_PLAN.md` の各カードの節。裏向きの手元と、3か所をまたぐ選択は、表を書いたあとに部品ができている。

## 部品

| 番号 | 使うカード | 形 |
| :-- | :-- | :-- |
| **G50-12** | BS50-045・BS50-CP01 | アクション `refreshGrandwalkers: { pick: GrandwalkerPick; all?: true }`。候補は `matchingGrandwalkers`。`all` が無ければ1つを持ち主が選ぶ（回復状態も選べる。確定規則298行目）。回復は必ず `refreshSpirit` を通す（重疲労は1段だけ戻る・回復を止める効果も効く）。`GrandwalkerPick` に `tenshin?: true`（【転神】している）と `excludeName?: string`（完全一致）を足し、`family` を配列でも書けるようにする（どれか） |
| **G50-13** | BS50-045 | `fieldEvent` に `ownGrandwalkerRefreshed`。`fireRefreshedSideEvents` で、個体が創界神ネクサスなら起こす。【転神】していない創界神ネクサスでは「スピリットが回復したとき」（`ownSpiritRefreshed`・`anySpiritRefreshed`）を起こさない。`derivedSettle` の `HELD_EVENTS` に足し、疲労の出来事と同じ `mergeKey` を付ける（1つの効果で2つ回復しても1回だけ） |
| **F-RG-10** | CB12-019 | `onLeaveField` の条件 `{ selfLeftByOpponent: true }`（バトルでの破壊も含む。Q14064）。`fireTrigger` の最後の引数に `leftByOpponent` を足して渡す。破壊・消滅の側は `leaveCause.ts` の `leftByOpponent`、戻す側は今の `leftByOpponentEffect` と同じ値。今ある `selfLeftByOpponentEffect` の意味は変えない |
| **F-RG-12** | CB11-019 | `PlayerRuleDef` に `{ type: "destroyBpThresholdBonusForPid"; amount: number }`。`shared/rules/targetCandidates.ts` の `destroyBonusTotal` で、`metric` が `bp` かつ数値指定のときだけ足す（Q23817。【アクセル】・バースト・マジックも含む）。「BP破壊効果」の範囲は今ある `destroyBpThresholdBonus` と同じ |

## 効果節ごとの書き方

| 節 | 書き方 |
| :-- | :-- |
| BS50-021-1 | `onAttack`・`removeCores`（相手のスピリットだけ・リザーブへ・`countCounter:"ownTegamotoFaceDown"`・`target:"spread"`）。強制 |
| BS50-021-2 | `reviveOnDestroy` `levels:[2]` `scope:"self"` `when:{byOpponent:true}` `revived:{rested:true}` `cost:{action:{type:"moveCards",from:"deck",dest:"tegamotoFaceDown",count:1}}`（手本 BS48-019-e2 の `cost.action`）。デッキ0枚では残れない |
| BS50-031-1 | BP+3000 は `aura`（`target:"self"`・`heading:"attack"`・`condition:{opponentBurstSet:true}`）。後半は `onAttack`＋`timedEffect` `duration:"battle"` `side:"opponent"` `playerRule` `noBurstEffectForPid`（`cost`・`cardType` は書かない＝すべて。手本 SD53-X02-e4） |
| BS50-031-2・3 | `onAttack`＋`placeCores`（自身へ1個）／`onAttack` `levels:[2]` `condition:{firstAttackOfTurn:true}`＋`refresh` `target:"self"` |
| BS51-025-1 | `onSummon` 任意・`moveCards` `from:"hand"` `alsoFrom:["tegamoto","trash"]` `dest:"summon"` 無償・`pick:{cardType:"brave",family:"剣刃"}` → `if lastMoved` で1ドロー。裏向きの手元からは選べない（カード名も系統も分からない扱い。Q653） |
| BS51-025-2 | `onAttack` `levels:[2]` `whileCombined:true`＋`timedEffect` `target:"self"` `duration:"battle"` `blockCost` `cost:"spiritCoreToVoid"` `count:1`（手本 BS43-X02-e3） |
| BS50-045-1 | `keyword` `heavyArmor`（赤/緑/白） |
| BS50-045-2 | `step` `refresh` `turn:"opponent"` 強制・`sequence`［`refresh` `all:true`（スピリットだけ・甲竜/インディーダ）、`refreshGrandwalkers` `all:true` `pick:{side:"own",family:["甲竜","インディーダ"]}`］ |
| BS50-045-3 | `fieldEvent` `ownGrandwalkerRefreshed` `levels:[2,3]` `phase:"refresh"` `turn:"opponent"` 白1色だけ・任意・`uniqueByName`＋`lifeCrush` 1個 `dest:"reserve"` |
| BS50-CP01 | 共通の決まり・《神託》（コスト3以上・上限5個）・【転神：3】は手本 BS49-X09・BS48-X08。【神技：3】は `activated` `ability:"skill"` `levels:[2]` 自分のアタックステップのフラッシュ・ターンに1回・コア3個・`refreshGrandwalkers` `pick:{side:"own",tenshin:true,excludeName:"天翔ける創界神アレックス"}`。相手が居ない（選べるものが無い）ときに支払えるかは、ほかの【神技】と同じ扱いにする |
| CB12-019-1 | `burst` `ownLifeDamaged`・【旋風：2】（手本 BS45-037-e1）→ 無償で召喚 |
| CB12-019-2 | `onLeaveField` `condition:{selfLeftByOpponent:true}` 強制・ボイドからコア2個を「ゼロワン」を含む自分のスピリットか創界神ネクサス**1つ**へ。スピリットと創界神ネクサスを混ぜて選ぶ書き方は CB10・CB11 の「〜を含む自分のスピリット/創界神ネクサス」を手本にする |
| CB11-019 | 共通の決まり・《神託》・シンボルは紫としても扱う・【神技：3】（ターンに1回・自分のメインステップ。1ドロー＋F-RG-12 を `timedEffect` `duration:"turn"` `side:"own"`）・【神域】Lv2（自分のアタックステップに相手のスピリットが消滅/破壊されたとき、究極体の赤/紫のスピリット1体を任意で回復。コストの支払いで消滅しても働く。Q23818）。手本は同じ形の CB11-020 |

part は 2305（BS50・BS51 の5枚）と 2306（CB11・CB12 の2枚）。JSON は `data/cards/REST-gw3a.json`・`data/cards/REST-gw3b.json`。

## 後回し
- BS50-026：026-1 の「相手の効果で破棄される／デッキに戻るとき」の経路の調査が先
- BS51-026（G51-3）：【転神】の起動の入口に「アタックステップ開始時」を足す形を、BS51-027 と一緒に決める
