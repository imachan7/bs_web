# 超煌臨編の残り：BS50-X02・X04・X05・X07

節ごとの読みは BS50_PLAN_gw の該当カード。部品だけここで確定する。

| カード | 確定した形 |
|:--|:--|
| BS50-X02（G50-33） | `moveSoulCore` に `side: "opponent"`・`from`（`field`／`reserve` の配列、必須）・`to: "trash"` の形を1つ足す（判別共用体。置き先・絞り込みの欄は書けない）。相手の[ソウルコア]がその場所に無ければ何もしない。相手のコアを守る効果・[ソウルコア]をトラッシュに置けない効果・効果を受けない個体は既存の判定を通す。スピリットの上から取って0個になれば消滅。既存の出来事 `opponentSoulCoreTrashed` を起こす。「し、」なので、続くコア3個の除去と同時（順次にしない） |
| BS50-X04（G50-36 は取り下げ） | 部品は不要。`chooseActionMode`（任意）の2択：①`pay`｛相手のスピリット1体を手札に戻す｝→自身を回復（BS50-046-e2a の形）②`pay`｛`discard` `from:"burst"`・`side:"opponent"`・`dest:"hand"`（BSC29-011 の形）｝→自身を回復。煌臨時とアタック時の2エントリ。片方しかできないときはできる方だけ選べる。回復状態か回復できないときは発揮できない（Q8001） |
| BS50-X05（G50-37） | `freeSummonFromHand` の `event: "ownAttackEnded"` に `reducedOpponentLife?: true`（アタックしたそのスピリットが、このバトルで相手のライフを減らしていて、バトル終了時まで場にいるときだけ。Q8002）。`attackerFilter` で系統、`oncePerTurnByName` でターン1回 |
| BS50-X07（G50-39） | `grandwalkerSkillCostMod` に `hostOnly?: true`（発生源のブレイヴの合体先のネクサスだけ）と `min?: number`（この効果で下げられる下限。省略時は今までどおり0）を足す。「コア3個以上」は既存の `condition` の `grandwalkers`（`self:true`・`minCores:3`）。【神技：3/5】は 2/4 になり、元の数で決まる効果は発揮できない（Q20709） |
