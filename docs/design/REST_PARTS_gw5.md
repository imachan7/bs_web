# 超煌臨編の残り：BS50-060・BS50-026（2026-12-30）

処理順の表は `BS50_PLAN_gw.md`（060）・`BS50_PLAN_basic.md`（026）。食い違うときはこの文書が正しい。

## 部品

| 番号 | 使うカード | 形 |
| :-- | :-- | :-- |
| **G50-16** | BS50-060-2 | `reviveOnDestroy` の `cost.action` と一緒に使う `cost.actionStaysIf?: IfCond`。コスト（`action`）を最後まで解決した後にこの条件を見て、成り立たなければ「残る」を断ったときと同じ経路で元の行き先へ動かす。判定は `reviveFinishInternal` を処理する所（`finishReviveAfterSummon`）で行い、破壊（`mode:"destroy"`）と戻す（`mode:"bounce"`）の両方で効くこと。途中で選択待ちになっても、答えた後に判定すること |
| **F50-2 残り** | BS50-026-1 | `freeSummonFromHandOnDiscarded` に `zone?: "tegamotoFaceDown"`（書いたら手札では働かない）と `alsoToDeck?: true`。裏向きで手元にあるこのカードが、相手の効果でトラッシュかデッキに動く直前に、持ち主へ召喚するか聞く。召喚したら動かさない。断ったら元どおり動く。除外・手札に戻る・使用で動くときは働かない |

## 効果節ごとの書き方

| 節 | 書き方 |
| :-- | :-- |
| BS50-060-1 | `onSummon` 任意・`moveCards` `from:"fieldMagic"` `dest:"hand"` `count:1`（手本 BS48-051-e1 の後半）。`levels:[1,2,3]` |
| BS50-060-2 | `reviveOnDestroy` `levels:[2,3]` `scope:"self"` `optional:true` `when:{byOpponentEffect:true}` `alsoOnReturn:"leave"` `revived:{rested:true}` `cost:{action:{type:"sequence",keepScope:true,actions:[revealOpen 1枚, moveCards from:"revealed" dest:"hand" count:"all"]}, actionStaysIf:{last:{family:["楽族","創界神"]}}}`。めくったカードは合っても合わなくても手札に加える。**除外されるときも残れる**（同じ文面の BS48 の裁定に「除外されるとき」とある。表の「除外では残れない」は誤り）。消滅では残れない（Q7963）。デッキが0枚なら聞かない |
| BS50-026-1 | 上の F50-2 残り。`levels:null` `pay:"free"` `by:"opponent"` |
| BS50-026-2 | `onSummon` 任意・`pay`［`moveCards` `from:"hand"` `alsoFrom:["tegamoto","tegamotoFaceDown"]` `dest:"excluded"` `count:2` → `moveCards` `from:"deck"` `dest:"tegamotoFaceDown"` `count:3`］。合わせて2枚に足りなければ払えない。デッキが3枚未満のときの払えるかは、ほかの `moveCards from:"deck"` の `then` と同じ判定に任せる |
| BS50-026-3 | `onAttack` `levels:[2,3]`・`moveCards` `from:"tegamotoFaceDown"` `dest:"hand"` `count:1` 任意 → `if lastMoved` で `destroy` `count:1` `filter:{kinds:["spirit"],maxCores:2}` |

part は 2309。JSON は `data/cards/REST-gw5.json`。
