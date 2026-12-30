# 超煌臨編の残り：4枚（BS51-X08・BS51-X09・BS51-078・BS51-RV012）

節ごとの読みは BS51_PLAN_gw の該当カード。部品だけここで確定する。Q&A の原文は BS51_QA.md。

| 部品 | 確定した形 |
|:--|:--|
| G51-34（X08-6） | `lifeDamageDeckMillGuard` の判別共用体に `cost:"grandwalkerCores"`＋`count:3`＋`onceScope:"name"` の形を1つ足す（ターンに1回の記録は `oncePerTurn.ts` の既存の仕組み）。払うのは発生源の創界神ネクサス自身のコア（ボイドへ。創界神のコアを払う既存の関数を使い、ソウルコアの扱いもそれに従う）。足りなければ候補に出さない。アタック・効果のどちらのライフ減少にも使える（「相手によって」。計画表 X08-6 の「効果によるライフ減少では使えない」は効果文と合わないので直す） |
| G51-35（X08-8） | fieldEvent `opponentSpiritLeftByOwnSpirit` を足す。`opponentSpiritLeftByOwnBurst` と同じ2か所（`bounce.ts`・`removal.ts`）で、離れることが確定した時に発火する。原因の自分のスピリットの系統は、待機（`inst.waiting`）に `byOpponentSpirit: { families }` として、待機になる時点で明示的に載せる（あとで場を探して引き直さない）。条件はエントリの欄（系統のどれか）で見る。対象は、フィールドにいる自分のスピリットの効果とバトル（BP比べ）による破壊・消滅・手札/手元/デッキ戻し・除外。バースト効果・【アクセル】・【チェンジ】・マジック・ネクサス・ブレイヴは含めない（Q23045）。相打ちで原因のスピリットも破壊された場合は発揮する（バトルの時点でフィールドにいる）。同時に離れた分は1回（既存のバースト版と同じ）。「重複しない」は `uniqueByName` |
| G51-36（X09-4 前半） | Lv1コストの `setLevel` を「働き始めた順」で決める。`GameState.levelCostOrder?: string[]`（`発生源の instanceId:効果 id`）を継続効果の組み直しで更新する：働かなくなったものを外し、新しく働き始めたものを末尾に足す。最低Lvへの `setLevel` は、それより**後**に働き始めた加算だけを足す（Q23048：後から出た +1 で 1、神域が後なら 0）。最低Lvでない `setLevel`（P16-06）は今のまま（Q24386）。`setLv1.lock` も今のまま（「この効果以外で変更されない」と書いてある）。期間つきの加算（`levelCostUp`）は、記録された時点で働き始めたとみなして同じ並びに入れる。場の個体（`continuous.ts`）・これから出すカード（`summonLevelCost.ts`）・画面（`GameView` にも渡す）の3つが同じ関数を読む。公開済みの CB06-039・BS44-020・CB10-013 にも同じ規則が効く（挙動が変わる：後から出た +1 で消滅しうる） |
| X09-4 の召喚 | `summonLevelCost.ts` は `setLevel` を読んでいない。Q23047 のため、これから出す「冥府」のスピリット（スピリット状態のブレイヴを含む）の必要コアを0にする。CB06-039 も同じ経路で直る |
| X09-4 の消滅 | Q23049：神域が消えたことによる消滅は自分による消滅（相手による加算が原因のときだけ相手による。既存の `levelCostOpponentMinBonusContinuous` は、順番で効かなかった加算を数えないようにする）。Q23050・Q23052 は既存の処理で満たすはず。テストで確かめる |
| G51-37（X09-4 後半） | `globalConstraint` に `{ type: "ownCantReturnFromTrashToHand"; exceptNameContains: string }` を足し、`shared/rules/handGate.ts` の from:"trash" の判定で見る。カードごとに変わるので、判定にカード id を渡していない呼び出しがあれば渡す。候補を選ばせる側（画面・AI）も同じ判定を読む。Q23051 |
| G51-38（X09-6） | `treatAsUnblocked` の `when` に `"blockerDestroyed"` を足し、神技の action を `sequence[destroy, if(破壊したのがブロックしている相手) treatAsUnblocked]` で書く。「破壊した」は実際に破壊された（フィールドに残っていない）こと。`battleResolve.ts` でブロッカーがいないときの終わり方（`endBattleWithoutBlocker` の手前2か所）で、この印があり、ほかにブロッカーが残っていなければ `resolveLifeDamage` へ進む。既存の `"always"` などの挙動は変えない |
| G51-14（078-2） | `levelAs`：`target:"ownSpiritsAll"`・`treatAs:"max"`・`condition:{ grandwalkers: … }`（合体先が発生源。既にある）に、対象を「カード名：創界神ディオニュソスの【神域】で Lv1コストが0になっていて、コアが0個」に限る欄を1つ足す。Lvコスト固定を写すときに固定した発生源のカード名を個体に載せ、それを見る（ほかの効果でコア0個になっているスピリットは対象外） |
| G51-29（RV012-3） | 新しい部品は作らない。`chooseActionMode` の2択（遊精の自分のスピリット1体／【転神】している自分の創界神サラスヴァティー1つ）で、それぞれ `timedEffect` の `grantTrigger`。選べない方は出さない。中身は「BPを比べ相手のスピリット/アルティメットだけを破壊したとき、このスピリットは回復する」の既存のカードと同じ書き方（効果文で grep して揃える） |

テストの置き場：`scripts/smoke/part2321.ts`（X08・RV012）、`scripts/smoke/part2322.ts`（X09・078）。
