# BSC26 計画：多色（7枚）

対象：`data/staging/BSC26.json` のうち `data/cards/` 未収録の多色 7 枚（全体 54 枚中、既収録 0 枚）。
全 18 節（うちバニラ 0 枚、**読み** 0 件、足りない部品 3 件：F2・F3・F6）。

## BSC26-017 公害怪獣ヘドラ（スピリット／赤・紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 017-1 | トラッシュ誘発（任意）：トラッシュにあるこのスピリットカードは、自分の赤または紫のスピリットが召喚されたとき、通常通りコストを支払って召喚できる。 | Q11977〜Q11979（2色・軽減は赤のみ）／Q11980「はい、コストを支払って召喚します。」／同型：`BS34-010`（`trashSummonOnNameSummoned` `pay:"cost"`） | 足りない部品：F2 `trashSummonOnNameSummoned` に `color?: Color | Color[]` 欄を追加。トラッシュのカード自身の誘発は `fieldEvent` に載らず、`sequence`/`if`/`moveCards` の組み合わせではトラッシュから自身誘発させる器が無いため。 | 動く：自分の赤または紫のスピリットを召喚したとき、トラッシュのこのカードを通常コスト支払い（赤軽減可）で召喚できる。動かない：緑や白の単色スピリット召喚では誘発しない／コスト不足なら召喚できない。 |
| 017-2 | Lv1･Lv2『このスピリットのアタック/ブロック時』バトル解決時にこのスピリットとバトルしていた相手のスピリット1体を、バトル終了時に破壊する（バトル解決を待たずにバトルが終わった場合は破壊しない）。 | 同型：`BS25-X05`（`atBattleResolve`）＋ `BS39-X01`（`atBattleEnd`）＋ `26RBS02-019`（`inBattle`） | `triggered`（`onAttack`・`levels:[1,2]`）→ `atBattleResolve` → `atBattleEnd onlyIfBlocked:true` → `destroy count:1 filter:{inBattle:true}`／`triggered`（`onBlock`・`levels:[1,2]`）→ `atBattleResolve` → `atBattleEnd` → `destroy count:1 filter:{inBattle:true}` | —（既存） |

## BSC26-018 完全生命体デストロイア（スピリット／赤・紫／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 018-1 | 手札常在（召喚前処理）：このスピリットカードを召喚するとき、自分のトラッシュの「デストロイア」スピリットカードを7枚まで手札に戻すことで、戻したカード1枚につきこのスピリットカードのコストを-1する。 | Q11981〜Q11983（2色・ダブルシンボル）／同型：`BS39-023`・`BS39-040`（`summonPrelude`） | 足りない部品：F3 `summonPrelude` の `op` に `moveCards`（トラッシュから手札へ戻す）を追加（`reduceBy:{kind:"perCount",amount:1}`）。現行 `SummonPreludeSpec.op` は `"destroy" | "exhaust"` のみで、`sequence`/`pay`/`moveCards` の組み合わせでは召喚コスト支払い前の軽減計算（`validateSummonPreludeAndCost`）に組み込めないため。 | 動く：トラッシュの「デストロイア」スピリット3枚を手札に戻してコスト-3（さらに軽減可）で召喚できる。動かない：トラッシュのネクサス・マジックや「デストロイア」以外は戻せない／8枚以上は選べない。 |
| 018-2 | Lv2『このスピリットのアタック時』任意で自分のデッキ上から5枚破棄できる。その中のスピリットカード1枚につき、BP10000以下の相手のスピリット1体を破壊する。 | 同型：`BS31-019-2`（`lastMilled` カウンタ） | `triggered`（`onAttack`・`levels:[2]`・`optional:true`）→ `sequence`（`mill count:5 side:"own"` → `destroy count:1 countCounter:{lastMilled:{cardType:"spirit"}} filter:{maxBp:10000}`） | —（既存） |

## BSC26-019 サイボーグ怪獣ガイガン（スピリット／赤・白／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 019-1 | Lv1･Lv2･Lv3『自分のアタックステップ』自分の赤のスピリットがアタックしたとき、そのアタックしたスピリットのBP以下の相手のスピリット1体を手札に戻す。 | Q11984・Q11985（2色・赤軽減） | `fieldEvent`（`event:"ownSpiritAttacked"`・`levels:[1,2,3]`・`phase:"attack"`・`turn:"own"`・`subjectFilter:{color:"red"}`）→ `return to:"hand" count:1 filter:{maxBpAsSelf:true}` | —（既存） |
| 019-2 | Lv2･Lv3『自分のアタックステップ』自分の白のスピリットがアタックしたとき、1枚ドローする（ガイガン自身は赤・白なので 019-1 と両方誘発する）。 | Q11987「はい、ドローします。」／同型：`BS24-012` | `fieldEvent`（`event:"ownSpiritAttacked"`・`levels:[2,3]`・`phase:"attack"`・`turn:"own"`・`subjectFilter:{color:"white"}`）→ `draw count:1` | —（既存） |
| 019-3 | Lv3 常在：このスピリットのシンボルは白としても扱う（もともと赤・白のスピリットのため、軽減には赤・白のどちらか1色のみ使える）。 | Q11986「いいえ、軽減できるのはどちらか1つの色だけです。」／同型：`BS39-005-e2` | `colorAs`（`levels:[3]`・`colors:["white"]`） | —（既存） |

## BSC26-031 破壊の魔獣バトラ（スピリット／緑・赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 031-1 | 常在（場・手札・デッキ・トラッシュすべて）：このスピリット/スピリットカードは `[バトラ]` としても扱う（同名制限とは別枠でデッキに3枚ずつ入れられる）。 | Q11992「はい、入れることができます。」／Q11993〜Q11995（2色・軽減は緑のみ）／同型：`BSC19-014-e1` | `nameAsGrant`（`levels:null`・`target:"self"`・`nameIncludes:"バトラ"`・`selfInZones:true`） | —（既存） |
| 031-2 | Lv1･Lv2『このスピリットのアタック時』相手のネクサス1つを破壊する。ボイドから、この効果で破壊したネクサスのLvと同じ数のコアをこのスピリットに置く。 | 同型（スピリット破壊Lv参照）：`BS38-069-1`（`lastDestroyedLevel`） | 足りない部品：F6 `destroy`（`nexus:"only"`）の破壊時に `recordDestroyedLevel` を記録する。現行 `destroyNexusHandler` は `recordNexusCost` のみ記録しており、ネクサス破壊後に `sequence`/`if`/`moveCards` の組み合わせで破壊直前のLvを参照する手段が無いため。 | 動く：Lv2の相手ネクサスを破壊するとボイドから2コアをこのスピリットに置く。動かない：ネクサスが破壊耐性で破壊されなかった、または相手ネクサスが無いときは0コア。 |
| 031-3 | Lv2『このスピリットのアタック時』BP5000以下の相手のスピリット1体を破壊する。 | 同型：`BSC19-014-e3` | `triggered`（`onAttack`・`levels:[2]`）→ `destroy count:1 filter:{maxBp:5000}` | —（既存） |

## BSC26-044 怪獣王出現（ネクサス／赤・緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 044-1 | Lv1･Lv2 誘発：相手がドローしたとき（ドローステップのドローも含む）、カード名に「ゴジラ」を含む自分のスピリット1体を回復させる。 | Q23625〜Q23627（2色・2コスト軽減）／Q23628「はい、できます。」／同型：`BS01-058`（`opponentDrew`） | `fieldEvent`（`event:"opponentDrew"`・`levels:[1,2]`）→ `refresh count:1 filter:{nameContains:"ゴジラ"}` | —（既存） |
| 044-2 | Lv2 常在：カード名に「ゴジラ」を含む自分のスピリットすべては、相手の効果ではフィールドから手札/デッキに戻らない。 | 同型：`P14-25-e1`（`immunityGrant`） | `immunityGrant`（`levels:[2]`・`target:"ownAll"`・`nameIncludes:["ゴジラ"]`・`against:"bounce"`・`toDeck:true`） | —（既存） |

## BSC26-X02 怪獣王バーニングゴジラ（スピリット／赤・緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X02-1 | Lv1･Lv2･Lv3 常在：お互い、このスピリットのコアを取り除くことはできない（効果・コスト支払い・コア移動すべて不可）。 | Q12006〜Q12008（2色・ダブルシンボル）／Q12009「いいえ、使えません。」／同型：`BS10-X01`（`coresProtected` 無制限） | `constraint`（`levels:[1,2,3]`・`constraint:{type:"coresProtected"}`） | —（既存） |
| X02-2 | Lv1･Lv2･Lv3『自分のエンドステップ』ボイドからコア2個をこのスピリットに置く。その後、このスピリットのコアが8個以上のとき、このスピリットを破壊し、BP20000以下の相手のスピリットすべてを破壊する（同時破壊）。 | `CONFIRMED_RULES.md` 10行（「その後」「〜し、〜する」）／同型：`BS34-058-1`（`simultaneous`） | `step`（`phase:"end"`・`turn:"own"`・`timing:"enter"`・`levels:[1,2,3]`）→ `sequence`（`placeCores from:"void" to:"self" count:2` → `if cond:{count:"selfCores",atLeast:8} then:simultaneous([destroy target:"self", destroy all:true filter:{maxBp:20000}])`） | —（既存） |
| X02-3 | Lv2･Lv3『このスピリットのアタック時』BP12000以下の相手のスピリット1体を破壊する。 | 同型：`BSC19-014-e2` | `triggered`（`onAttack`・`levels:[2,3]`）→ `destroy count:1 filter:{maxBp:12000}` | —（既存） |

## BSC26-X05 サイボーグ怪獣メカキングギドラ（スピリット／白・赤／コスト9）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X05-1 | 手札誘発（任意）：カード名に「ギドラ」を含む自分のスピリットが相手によって破壊されたとき、手札にあるこのスピリットカードをコストを支払わずに召喚できる。 | Q12014〜Q12016（2色・ダブルシンボル）／Q12017「はい、召喚できます。」／同型：`BSC19-015` | `freeSummonFromHand`（`levels:null`・`event:"ownSpiritDestroyed"`・`byOpponent:true`・`filter:{nameContains:"ギドラ"}`） | —（既存） |
| X05-2 | Lv1･Lv2『このスピリットの召喚時』相手のスピリット1体をデッキの上に戻す。その後、BP10000以下の相手のスピリット2体を破壊する。 | `CONFIRMED_RULES.md` 10行（「その後」）／同型：`BS24-047` | `triggered`（`onSummon`・`levels:[1,2]`）→ `sequence`（`return to:"deckTop" count:1` → `destroy count:2 filter:{maxBp:10000}`） | —（既存） |
| X05-3 | Lv2 誘発（任意）：自分の赤または白のスピリットが回復したとき、このスピリットの『このスピリットの召喚時』効果を発揮できる。 | 同型：`BS13-024-e3`（`ownSpiritRefreshed`）＋ `BS29-032`（`fireEffect`） | `fieldEvent`（`event:"ownSpiritRefreshed"`・`levels:[2]`・`selfMode:"source"`・`optional:true`・`subjectFilter:{color:["red","white"]}`）→ `fireEffect ofSelf:true trigger:"onSummon"` | —（既存） |
