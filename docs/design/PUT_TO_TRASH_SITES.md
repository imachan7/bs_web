# `trashCards.push` の表（「効果によってトラッシュに置かれたとき」を通知するか）

BSC32-002-2（kind `onSelfPutToTrashByEffect`、#2125 F47-28）。通知入口は
`server/src/logic/zones/putToTrash.ts` の `notifyCardsPutToTrashByEffect` 1か所で、
置く側の経路が「効果による移動」のときだけ呼ぶ（直接・`notifyHandDiscardedByEffect` 経由・`noteMilled` 経由）。

**発揮しないのは、バーストエリアから・フィールドから・マジックや【アクセル】を使い終わったときだけ**
（2026-12-27 レビュー）。《神託》・「デッキの上からN枚をトラッシュに置く」効果・【Uトリガー】は
デッキ破棄でなくても「効果によってデッキからトラッシュに置かれた」ことになる（Q22870・Q12216）ので、
`placeDeckTopToTrash` の中で1回呼ぶ。カードの効果文に書かれた召喚時の手札破棄（追加コスト・破棄払い・
召喚前段・フラッシュ召喚の破棄コスト）も「〜を破棄することで」と同じく効果による破棄なので呼ぶ。

新しく `trashCards.push` を書くときは、出所（デッキ/オープン/手札/手元か、バーストエリア/フィールドか）と
効果による移動かで分け、呼ぶかどうかを決めてこの表の数を直す。`scripts/smoke/part2051.ts` が
ファイルごとの数をこの表と照らし、数が変わったら落ちる。

## ファイルごとの数

「呼ぶ」は `notifyCardsPutToTrashByEffect` を通知する push の数（共通入口経由を含む）。呼ばない分は理由の欄に書く。「増えた通知」は `notifyTrashGained`（《転醒》の「自分のトラッシュに〜カードが増えたとき」など）を呼ぶか、呼ばない理由。`notifyCardsPutToTrashByEffect` を呼ぶ行はその中から1回通知する。

<<<<<<< HEAD
| ファイル | 数 | 呼ぶ | 呼ばない理由 | 増えた通知 |
| :-- | --: | --: | :-- | :-- |
| `server/src/logic/EffectModules.ts` | 2 | 1 | フィールドのネクサス（ownLifeFloor のコスト） | 呼ぶ（残り1件も直接呼ぶ） |
| `server/src/logic/GameEngine.ts` | 1 | 1 | —（破棄払い） | 呼ぶ（共通入口経由） |
| `server/src/logic/actions/control.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/actions/drawDiscard.ts` | 9 | 8 | バーストエリアの破棄（手札破棄の通常押し込みは `ownHandDiscardToTegamoto.ts` に集約） | 呼ぶ（残り1件も直接呼ぶ） |
| `server/src/logic/actions/grant.ts` | 3 | 1 | 使用中マジックをトラッシュ経由で召喚する分（使用後相当） | 1件は共通入口経由。残り2件は呼ばない（`magicsInUse` から「トラッシュに置かずに召喚」するための一時経由） |
| `server/src/logic/actions/mill.ts` | 2 | 2 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/actions/moveCards.ts` | 3 | 3 | —（手札分は `end()`、手元分は出所を分けて通知） | 呼ぶ（共通入口経由） |
| `server/src/logic/actions/revealAction.ts` | 14 | 14 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/actions/summonFromBurst.ts` | 1 | 0 | バーストエリア（召喚不発） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/activateAbility.ts` | 4 | 4 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/attackDiscardToll.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/blockDiscardToll.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/bounce.ts` | 6 | 0 | フィールド個体・煌臨元・分身の元カード（to: "trash" の自己トラッシュ行きを含む） | 呼ぶ（全6件で直接呼ぶ） |
| `server/src/logic/bounceStayChoice.ts` | 1 | 1 | —（F47-25：戻しで残すコストの手札破棄） | 呼ぶ（共通入口経由） |
| `server/src/logic/brave.ts` | 3 | 0 | フィールドのブレイヴ離脱 | 呼ぶ（全3件で直接呼ぶ） |
| `server/src/logic/braveConditionGate.ts` | 1 | 0 | フィールドのスピリット状態ブレイヴ | 呼ぶ（直接呼ぶ） |
| `server/src/logic/burstNegate.ts` | 2 | 0 | バーストエリア／【Uハンド】で手札から発動して無効化された分（決定：発動・宣言したカードなので呼ばない。2026-12-27） | 呼ぶ（全2件で直接呼ぶ） |
| `server/src/logic/choice.ts` | 2 | 1 | トラッシュから使用したマジックの支払い辞退でトラッシュへ戻す分 | 1件は共通入口経由。残り1件は呼ばない（トラッシュから一度抜いて戻すだけなので増えたに数えない） |
| `server/src/logic/grandwalker/cores.ts` | 1 | 0 | フィールドの創界神 | 呼ぶ（直接呼ぶ） |
| `server/src/logic/grandwalker/skill.ts` | 1 | 1 | —（ヘラの【神技】の手札破棄。`notifyHandDiscardedByEffect` の中で通知） | 呼ぶ（共通入口経由） |
| `server/src/logic/handAbility.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/handBurstEffect.ts` | 1 | 0 | 手札/手元からバースト効果を使ったカード自身（使用後） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/handSwap.ts` | 1 | 0 | フィールド個体の元のカード | 呼ぶ（直接呼ぶ） |
| `server/src/logic/keywords/accelUse.ts` | 1 | 0 | オープン【アクセル】発揮と同時に破棄（Q6757、使用後） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/keywords/beforeOnKourinOpen.ts` | 2 | 2 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/keywords/bunshin.ts` | 1 | 0 | フィールドの分身を表にした非スピリット | 呼ぶ（直接呼ぶ） |
| `server/src/logic/keywords/burst.ts` | 4 | 0 | 上書き・宣言バースト解決後・バーストエリア解決後／バースト効果を持たないカードの防御コード（通らない） | 3件で直接呼ぶ（宣言バースト解決後は `origin === "trash"` の戻しを除外）。防御コード1件は呼ばない（通らない） |
| `server/src/logic/keywords/godatsu.ts` | 2 | 2 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/keywords/kourin.ts` | 3 | 1 | 煌臨元が本体の行き先に追随・煌臨元破棄（いずれも場の下） | 呼ぶ（1件は共通入口経由、残り2件は直接呼ぶ） |
| `server/src/logic/keywords/kourinAdd.ts` | 1 | 0 | フィールド個体の下の裏向きカード | 呼ぶ（直接呼ぶ） |
| `server/src/logic/keywords/kourinOriginMagic.ts` | 1 | 0 | 煌臨元マジックを破棄してフラッシュ発揮（場の下） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/lifeGate.ts` | 1 | 1 | —（手札を増やせない間のオープン残りの破棄。C-18） | 呼ぶ（共通入口経由） |
| `server/src/logic/keywords/revealedAccel.ts` | 1 | 0 | 宣言済みオープン【アクセル】が発揮されず破棄される分（決定：発動・宣言したカードなので呼ばない。2026-12-27） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/magic/inUse.ts` | 1 | 0 | 使用し終わったマジックの行き先 | 呼ぶ（直接呼ぶ。`fromTrash === true` の戻しは除外） |
| `server/src/logic/magic/negate.ts` | 1 | 0 | 手札/手元から使用宣言して無効化されたカード（呼ばない） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/millInterrupt.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/nexusVanish.ts` | 1 | 0 | フィールドのネクサス消滅 | 呼ぶ（直接呼ぶ） |
| `server/src/logic/removal.ts` | 2 | 0 | フィールド個体の破壊・消滅（分身/煌臨元含む） | 呼ぶ（全2件で直接呼ぶ） |
| `server/src/logic/nexusDestruction.ts` | 1 | 0 | ネクサスの破壊（removal.ts から移設） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/ownHandDiscardToTegamoto.ts` | 1 | 1 | —（手札破棄の通常押し込み。呼び元の `drawDiscard.ts` が `notifyHandDiscardedByEffect` で通知） | 呼ぶ（共通入口経由） |
| `server/src/logic/revive.ts` | 10 | 7 | バースト破棄コスト・押し出された旧バースト（バーストエリア）／`toTrash` のフィールド個体 | 呼ぶ（7件は共通入口経由、残り3件は直接呼ぶ） |
| `server/src/logic/reviveCostHelpers.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/revivePickMany.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/stepEnd.ts` | 1 | 0 | ステップ終了で宣言済みオープン【アクセル】を破棄する分（決定：発動・宣言したカードなので呼ばない。2026-12-27） | 呼ぶ（直接呼ぶ） |
| `server/src/logic/summonHandCost.ts` | 1 | 1 | —（召喚の追加コスト。除外する形は破棄ではないので trashCards に入れない） | 呼ぶ（共通入口経由） |
| `server/src/logic/summonPrelude.ts` | 1 | 1 | —（召喚前段の効果で手札破棄） | 呼ぶ（共通入口経由） |
| `server/src/logic/targetNegate.ts` | 1 | 1 | — | 呼ぶ（共通入口経由） |
| `server/src/logic/tegamotoLifeGuard.ts` | 3 | 2 | フィールドのマジック破棄（BS48-092。フィールド個体の破棄なので通知しない） | 呼ぶ（2件は共通入口経由、残り1件は直接呼ぶ） |
| `server/src/logic/trashSummon.ts` | 1 | 1 | —（フラッシュ召喚の手札破棄コスト） | 呼ぶ（共通入口経由） |
| `server/src/logic/zones/fieldMagic.ts` | 1 | 0 | フィールドに置かれたマジックの破棄 | 呼ぶ（直接呼ぶ） |
| `server/src/logic/zones/mill.ts` | 4 | 3 | 破棄時発揮でトラッシュから抜いたマジックの戻し（元のミルは `noteMilled` 済み） | 3件は共通入口経由。残り1件は呼ばない（トラッシュから一度抜いて戻すだけなので増えたに数えない） |
| `server/src/logic/zones/tegamotoLeave.ts` | 1 | 1 | —（手元破棄の共通入口。置換で手札に戻した分は通知しない） | 呼ぶ（共通入口経由） |
| `server/src/logic/zones/underCards.ts` | 1 | 0 | フィールド個体の下のカード破棄（場離れ・コスト共用） | 呼ぶ（直接呼ぶ） |
=======
| ファイル | 数 | 呼ぶ | 呼ばない理由 |
| :-- | --: | --: | :-- |
| `server/src/logic/EffectModules.ts` | 2 | 1 | フィールドのネクサス（ownLifeFloor のコスト） |
| `server/src/logic/GameEngine.ts` | 1 | 1 | —（破棄払い） |
| `server/src/logic/actions/control.ts` | 1 | 1 | — |
| `server/src/logic/actions/drawDiscard.ts` | 9 | 8 | バーストエリアの破棄（手札破棄の通常押し込みは `ownHandDiscardToTegamoto.ts` に集約） |
| `server/src/logic/actions/grant.ts` | 3 | 1 | 使用中マジックをトラッシュ経由で召喚する分（使用後相当） |
| `server/src/logic/actions/mill.ts` | 2 | 2 | — |
| `server/src/logic/actions/moveCards.ts` | 3 | 3 | —（手札分は `end()`、手元分は出所を分けて通知） |
| `server/src/logic/actions/revealAction.ts` | 14 | 14 | — |
| `server/src/logic/actions/summonFromBurst.ts` | 1 | 0 | バーストエリア（召喚不発） |
| `server/src/logic/activateAbility.ts` | 4 | 4 | — |
| `server/src/logic/attackDiscardToll.ts` | 1 | 1 | — |
| `server/src/logic/blockDiscardToll.ts` | 1 | 1 | — |
| `server/src/logic/bounce.ts` | 6 | 0 | フィールド個体・煌臨元・分身の元カード（to: "trash" の自己トラッシュ行きを含む） |
| `server/src/logic/bounceStayChoice.ts` | 1 | 1 | —（F47-25：戻しで残すコストの手札破棄） |
| `server/src/logic/brave.ts` | 3 | 0 | フィールドのブレイヴ離脱 |
| `server/src/logic/braveConditionGate.ts` | 1 | 0 | フィールドのスピリット状態ブレイヴ |
| `server/src/logic/burstNegate.ts` | 2 | 0 | バーストエリア／【Uハンド】で手札から発動して無効化された分（決定：発動・宣言したカードなので呼ばない。2026-12-27） |
| `server/src/logic/choice.ts` | 2 | 1 | トラッシュから使用したマジックの支払い辞退でトラッシュへ戻す分 |
| `server/src/logic/grandwalker/cores.ts` | 1 | 0 | フィールドの創界神 |
| `server/src/logic/grandwalker/skill.ts` | 1 | 1 | —（ヘラの【神技】の手札破棄。`notifyHandDiscardedByEffect` の中で通知） |
| `server/src/logic/handAbility.ts` | 1 | 1 | — |
| `server/src/logic/handBurstEffect.ts` | 1 | 0 | 手札/手元からバースト効果を使ったカード自身（使用後） |
| `server/src/logic/handSwap.ts` | 1 | 0 | フィールド個体の元のカード |
| `server/src/logic/keywords/accelUse.ts` | 1 | 0 | オープン【アクセル】発揮と同時に破棄（Q6757、使用後） |
| `server/src/logic/keywords/beforeOnKourinOpen.ts` | 2 | 2 | — |
| `server/src/logic/keywords/bunshin.ts` | 1 | 0 | フィールドの分身を表にした非スピリット |
| `server/src/logic/keywords/burst.ts` | 4 | 0 | 上書き・宣言バースト解決後・バーストエリア解決後／バースト効果を持たないカードの防御コード（通らない） |
| `server/src/logic/keywords/godatsu.ts` | 2 | 2 | — |
| `server/src/logic/keywords/kourin.ts` | 3 | 1 | 煌臨元が本体の行き先に追随・煌臨元破棄（いずれも場の下） |
| `server/src/logic/keywords/kourinAdd.ts` | 1 | 0 | フィールド個体の下の裏向きカード |
| `server/src/logic/keywords/kourinOriginMagic.ts` | 1 | 0 | 煌臨元マジックを破棄してフラッシュ発揮（場の下） |
| `server/src/logic/lifeGate.ts` | 1 | 1 | —（手札を増やせない間のオープン残りの破棄。C-18） |
| `server/src/logic/keywords/revealedAccel.ts` | 1 | 0 | 宣言済みオープン【アクセル】が発揮されず破棄される分（決定：発動・宣言したカードなので呼ばない。2026-12-27） |
| `server/src/logic/magic/inUse.ts` | 1 | 0 | 使用し終わったマジックの行き先 |
| `server/src/logic/magic/negate.ts` | 2 | 1 | 手札/手元から使用宣言して無効化されたカード（呼ばない）／手札から破棄して無効にするカード（呼ぶ・BS53-072） |
| `server/src/logic/millInterrupt.ts` | 1 | 1 | — |
| `server/src/logic/nexusVanish.ts` | 1 | 0 | フィールドのネクサス消滅 |
| `server/src/logic/removal.ts` | 2 | 0 | フィールド個体の破壊・消滅（分身/煌臨元含む） |
| `server/src/logic/nexusDestruction.ts` | 1 | 0 | ネクサスの破壊（removal.ts から移設） |
| `server/src/logic/ownHandDiscardToTegamoto.ts` | 1 | 1 | —（手札破棄の通常押し込み。呼び元の `drawDiscard.ts` が `notifyHandDiscardedByEffect` で通知） |
| `server/src/logic/revive.ts` | 10 | 7 | バースト破棄コスト・押し出された旧バースト（バーストエリア）／`toTrash` のフィールド個体 |
| `server/src/logic/reviveCostHelpers.ts` | 1 | 1 | — |
| `server/src/logic/revivePickMany.ts` | 1 | 1 | — |
| `server/src/logic/stepEnd.ts` | 1 | 0 | ステップ終了で宣言済みオープン【アクセル】を破棄する分（決定：発動・宣言したカードなので呼ばない。2026-12-27） |
| `server/src/logic/summonHandCost.ts` | 1 | 1 | —（召喚の追加コスト。除外する形は破棄ではないので trashCards に入れない） |
| `server/src/logic/summonPrelude.ts` | 1 | 1 | —（召喚前段の効果で手札破棄） |
| `server/src/logic/targetNegate.ts` | 1 | 1 | — |
| `server/src/logic/tegamotoLifeGuard.ts` | 3 | 2 | フィールドのマジック破棄（BS48-092。フィールド個体の破棄なので通知しない） |
| `server/src/logic/trashSummon.ts` | 1 | 1 | —（フラッシュ召喚の手札破棄コスト） |
| `server/src/logic/zones/fieldMagic.ts` | 1 | 0 | フィールドに置かれたマジックの破棄 |
| `server/src/logic/zones/mill.ts` | 4 | 3 | 破棄時発揮でトラッシュから抜いたマジックの戻し（元のミルは `noteMilled` 済み） |
| `server/src/logic/zones/tegamotoLeave.ts` | 1 | 1 | —（手元破棄の共通入口。置換で手札に戻した分は通知しない） |
| `server/src/logic/zones/underCards.ts` | 1 | 0 | フィールド個体の下のカード破棄（場離れ・コスト共用） |
>>>>>>> f271f5986 (BS53-064・BS53-072・BS53-073 を部品3つつきで入れる)
