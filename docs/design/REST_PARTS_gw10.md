# 超煌臨編の残り：BS50-X10・BS50-XX01・BS51-X04・BS51-X10

節ごとの読みは BS50_PLAN_gw・BS51_PLAN_gw の該当カード。部品だけここで確定する。

| カード | 確定した形 |
|:--|:--|
| BS50-X10（G50-40） | 新しい欄は足さない。`fieldEvent` の `event:"anyHandAdded"`＋`subjectSide:"own"`＋今ある `byAnyEffectOnly` を、`anyHandAdded` でも書けるようにする（型の注記と検査の一覧だけ。判定 `fieldEventTriggers.ts` は出来事を問わず見ている）。効果の持ち主は自分でも相手でもよい（Q23027）。ドローステップでは起きない |
| BS50-XX01（G50-42・G50-43） | ラベル `zennoukaihou`（全能界放。`seikaihou` と同じ形）。破棄は今ある `keepAndReturnRest` の行き先に `to: "trash"` を足す（`keep:1`・`zones:["hand","tegamoto"]`）。破棄のときは順番を決める段を出さず、残り全部を同時に破棄する。手札は今の「手札を破棄する」処理、手元は今の「手元を破棄する」処理を通し、破棄の誘発と「破棄されない」効果を効かせる。裏向きの手元も指定・破棄の対象（Q649・Q650） |
| BS51-X04（G51-33） | カードの欄にしない。「バトル終了時に解決する、すでに発揮している効果」には対象の変更を挟めない（Q968。TARGET_REDIRECT §1 の「割り込めないもの」）ので、`resolveBattleEndActions`／`resolveBattleResolveActions` が予約を解決する所で共通に印を付ける。印は `currentEffectSource` に `alreadyActivated: true`（今ある `burst: true` と同じ運び方）で、`designation.ts` の付け替えの確認（場の付け替え・【影武者】・対象を守る召喚）を出さない。途中で選択待ちになって再開しても印が残ること。公開済みで挙動が変わるのは、相手の個体を選ぶ予約を持つ BSC26-017 だけの見込み（全カードを数えて確かめる） |
| BS51-X10（G51-39） | `colorAs` に `colorOnly?: true`（カードの色だけに足し、シンボルの色には足さない）を足す。`symbolOnly` と同時に書けない型にする。1枚に2エントリ：色＝赤・`colorOnly`、シンボル＝緑・`symbolOnly` |
