# BSC34 残り7枚の部品と書き方（2026-12-30 設計確定）

処理順は [REST_GW_PLAN.md](./REST_GW_PLAN.md)（001・005・009・011）と [BSC3435_PLAN_basic.md](./BSC3435_PLAN_basic.md)（002・006・010）の行。ここは「どう書くか」だけを決める。

## 足す部品（4つ）

| 番号 | カード | 形 | 既存で書けない理由 | 足す場所 |
|:-- |:-- |:-- |:-- |:-- |
| G34-1 | BSC34-001-2 | `ActivatedCondition` に `{ count: AuraCounter; atLeast: number }`。値は `{"count":{"ownBraves":{"sagaOnly":true}},"atLeast":1}`（`costMod` の BS49-050-e1 と同じ書き方） | 起動の条件に「数えて N 以上」の形が無い | `effectDef.ts` の `ActivatedCondition`、判定は `shared/rules/activatedCondition.ts` で `checkAuraCondition` を呼ぶだけ。数え方を作り直さない |
| G34-2 | BSC34-009-2（後で 008-2） | `battleWon.condition` に同じ `{ count, atLeast }` | `{ ownFieldOnlyColor }` しか無い | `effectDefTrigger.ts`。判定を1つの関数 `battleWonConditionMet` にまとめ、`battleWon` を集める**3か所すべて**（`stepTriggers.ts` の通常の収集、`battleOutcomeTriggers.ts` の【連刃】と `onBattleOpponentLeft`）で呼ぶ。今は後の2か所が `condition` を黙って無視している |
| G34-3 | BSC34-002-1・005-1 | `onMilledFromDeck`（`then` の枝）に `thenProtectDeckGame?: true` | `thenProtectDeckThisTurn` はターンの間だけ | `zones/mill.ts` の `protects` と同じ場所。`recordPlayerRule` に期間の引数（既定 `"turn"`）を足し、`"game"` で `noDeckMill`（`by:"opponent"`）を残す。残りの破棄もその場で止まる（Q12318・Q12322）。召喚を断っても残る（Q12319・Q12323）。トラッシュの効果を使えない間は付かない（Q12320・Q12324） |
| G34-4 | BSC34-006 | ① `discard` `from:"tegamoto"` に `faceDownOnly?: true`（`faceUpOnly` の逆）② `moveCards` `from:"revealed"` に `dest:"tegamotoFaceDown"` | ① 裏向きだけの破棄が無い ② 裏向きで置く出どころは手札・デッキだけ | ① `drawDiscard.ts` と `pay.ts` の支払えるかの判定（裏向きが4枚無ければ発揮できない）。② `moveCardsAction.ts` の型と `revealAction.ts`。置いたあとの通知は `dest:"tegamoto"` の枝と、手札・デッキから裏向きに置く既存の経路に合わせる |

## 部品が要らなくなったもの

| 表の番号 | 理由 |
|:-- |:-- |
| F-RG-5（011-1 前半） | `costMod`（`mode:"set"`・`scope:"self"`・`zones:["hand"]`・`condition:{count:{ownBraves:{sagaOnly,onlyColor}},atLeast:1}`）で書ける。手本 BS49-050-e1。`setTo:2`・`onlyColor:"yellow"` |
| F3435-2（002-2） | 「選んだカードが創造なら、戻すかわりに召喚できる」は、`chooseActionMode`（`viableOnly:true`）の2つの選び方と結果が同じ。①条件に合う1枚を手札に戻す ②赤で系統「創造」のスピリットカード1枚を、コストを支払って召喚する（`moveCards` `from:"trash"` `dest:"summon"` `pay:"cost"`）。ネクサスは召喚できないので②に入れない |
| F3435-3（010-2） | `exhaust` の `side:"own"`・`fieldMagicOnly:true`・`count:1`（BS48-X05-e2） |

## 節ごとの書き方（部品が要らない節も含む）

| 節 | 書き方 | 手本 |
|:-- |:-- |:-- |
| 001-1 | `triggered` onSummon → `moveCards` `from:"trash"` `dest:"hand"` `count:1` `pick:{sagaOnly:true}`。強制 | — |
| 001-2 | `activated`・Lv2・フラッシュ・お互いのアタックステップ・コスト2の支払い・G34-1 → `destroy` `filter:{maxBp:6000,kinds:["spirit","ultimate"]}`。ターンに何回でも使える | — |
| 009-1 | 【重装甲：赤/緑】Lv1・2。`keyword` の `heavyArmor`（ほかのカードの書き方を引く） | — |
| 009-2 | `battleWon` `role:"any"` `turn:"opponent"` `levels:[2]` `loserKinds:["spirit","ultimate"]` ＋G34-2 → `lifeCrush` `count:2` `dest:"reserve"`。発生源がバトルしていなくても、自分のスピリットが勝てば発揮する（`selfOnly` は書かない）。勝った側にアルティメットは入らない | — |
| 011-1 | 前半は上の表。後半は `selfSummonCost` `effectSummonOnly:true` `setTo:2` `from:"hand"` | BS47-060-e1 |
| 011-2 | `triggered` onSummon・`oncePerTurn`＋`onceScope:"name"` → `draw` を `countCounter:{ownBraves:{sagaOnly:true}}` で | — |
| 011-3 | `triggered` onAttack・Lv3 → `if` `cond:{ownLifeAtMost:5}` → `placeCores` `from:"void"` `to:"life"` `count:1` | — |
| 002-1・005-1 | `onMilledFromDeck` `by:"opponentEffect"` `then:"summonThisSpiritFree"` `optional:true` ＋G34-3 | BS13-034-e1 |
| 005-2 | `triggered` onSummon・任意 → `sequence`［`moveCards` `from:"hand"` `alsoFrom:"trash"` `dest:"summon"` `pay:{fixed:1}` `pick:{sagaOnly:true}` `count:1`、`if`（召喚できた）→ 相手の手元1枚を破棄（表向き・裏向きの両方が対象。相手の手元が無くてもドローはする）＋1枚ドロー］ | BS29-062-e1 |
| 006-1 | `triggered` onSummon・任意 → `pay`［`discard` G34-4① `count:4` → `removeCores` 相手のスピリット/アルティメットのコア1個をボイドへ］ | — |
| 006-2 | `triggered` onAttack・Lv2・任意 → `sequence`（`keepScope:true`）［`revealOpen` 2、`moveCards` G34-4② `count:1`、残り全部を `dest:"trash"`］ | BS43-007-e1 |
| 010-1 | `step` エンドステップ・自分・`uniqueByName:true` → `if` `{count:{ownFieldMagics:{family:"楽族"}},atLeast:1}` → `draw` 1 | — |
| 010-2 | `triggered` onAttack と onBlock の2つ・Lv2・3・任意 → `pay`［場のマジック1枚の疲労 → `bpMinus` 7000・1（スピリット/アルティメット）＋ BP0 になったら `destroy`］ | BS48-X05-e2・BS48-051-e1 |

## 単位

| 単位 | カード | 部品 | part |
|:-- |:-- |:-- |:-- |
| saga | BSC34-001・009・011 | G34-1・G34-2 | part2300 |
| deck | BSC34-002・005・006・010 | G34-3・G34-4 | part2301 |
