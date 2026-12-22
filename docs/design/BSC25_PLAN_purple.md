# BSC25 計画（紫：15枚）

対象：`data/staging/BSC25.json` のうち `data/cards/` 未収録の紫カード 15 枚（23 節）。既存収録済みの紫ブレイヴ（`BSC25-034`・`BSC25-035`・`BSC25-037`）は対象外。

## BSC25-011 蛇司祭ライノラ（スピリット／紫／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 011-1 | Lv1-3『このスピリットの召喚時』自分の手札にある系統：「死竜」を持つスピリットカード/ブレイヴカード1枚を破棄することで、自分はデッキから1枚ドローする | CONFIRMED_RULES.md:107（AすることでB）／既存先例 | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"pay", cost:{type:"moveCards", from:"hand", dest:"trash", count:1, pick:{cardType:["spirit","brave"], family:"死竜"}}, then:{type:"draw", count:1}}` | —（既存） |

## BSC25-012 紫煙鰐（スピリット／紫／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 012-1 | Lv1-2『自分のエンドステップ』自分のトラッシュにある系統：「夜族」/「霊獣」を持つスピリットカード1枚を手札に戻す | 既存先例（`step`＋`moveCards`） | `kind:"step"`, `step:"end"`, `turn:"own"`, `levels:[1,2]`, `action:{type:"moveCards", from:"trash", dest:"hand", count:1, pick:{cardType:"spirit", family:["夜族","霊獣"]}}` | —（既存） |

## BSC25-013 骨門番エスクーダ（スピリット／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 013-1 | Lv1-2 カード名に「骨門番」と入っている自分のスピリットすべては、相手の効果で破壊されたとき、疲労状態でフィールドに残る | 既存先例（`reviveOnDestroy`） | `kind:"reviveOnDestroy"`, `levels:[1,2]`, `scope:"ownAll"`, `filter:{nameContains:"骨門番"}`, `when:{byOpponentEffect:true}`, `revived:{rested:true}` | —（既存） |

## BSC25-014 骨門番ランケア（スピリット／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 014-1 | Lv1-3『このスピリットのアタック時』①相手のスピリットのコア1個を相手のリザーブに置く→②このスピリットに[ソウルコア]が置かれているとき、さらに自分のトラッシュにある[骨門番エスクーダ]1枚をコストを支払わずに召喚できる（任意） | 既存先例（`sequence`＋`removeCores`＋`if selfHasSoulCore`＋`moveCards`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"removeCores", target:"one", count:1}, {type:"if", cond:{selfHasSoulCore:true}, then:{type:"moveCards", from:"trash", dest:"summon", pay:"free", count:1, optional:true, pick:{name:"骨門番エスクーダ"}}}]}` | —（既存） |

## BSC25-015 聖魔デスペリア（スピリット／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 015-1 | Lv1-3『このスピリットのアタック時』①相手のスピリットのコア1個を相手のリザーブに置く→②自分の[聖魔エスペランサ]がいるとき、さらに相手のスピリットのコア2個を相手のリザーブに置く | 既存先例（`sequence`＋`removeCores`＋`if`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"removeCores", target:"one", count:1}, {type:"if", cond:{count:{ownSpirits:{nameIs:"聖魔エスペランサ"}}, atLeast:1}, then:{type:"removeCores", target:"spread", count:2}}]}` | —（既存） |

## BSC25-016 聖魔エスペランサ（スピリット／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 016-1 | 自分のトラッシュにあるこのスピリットカードは、系統：「夜族」/「呪鬼」/「霊獣」を持つ自分のスピリットが相手の効果で破壊されたとき、コストを支払わずに召喚できる（任意） | Q11942「はい、召喚できます。」 | `kind:"freeSummonFromHand"`, `levels:null`, `event:"ownSpiritDestroyed"`, `zones:["trash"]`, `filter:{family:["夜族","呪鬼","霊獣"]}`。<br>足りない部品：**F3** `freeSummonFromHand`（`event:"ownSpiritDestroyed"`）の相手の効果限定破壊（`byOpponentEffectOnly?: true`）：既存の `byOpponent:true` はバトルのBP比べによる破壊も含めてしまい、「相手の効果で破壊されたとき」を区別できない | 動く：対象系統の自スピリットが相手の効果で破壊されトラッシュから無償召喚する／動かない：バトルのBP比べで破壊されたときは誘発しない |

## BSC25-017 双璧武者シバタ・ガーディアン（スピリット／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 017-1 | Lv1-3 このスピリットの色とシンボルは白としても扱う | Q11943「いいえ、紫であると同時に白としても扱います。」／Q11944「いいえ、軽減できるのはどちらか1つの色だけです。」 | `kind:"colorAs"`, `levels:[1,2,3]`, `color:"white"`, `alsoSymbol:true` | —（既存） |
| 017-2 | Lv1-3『相手のアタックステップ』相手のスピリットがアタックしたとき、相手のスピリット1体のコア1個を相手のリザーブに置き、ボイドからコア1個をこのスピリットに置く | 既存先例（`fieldEvent` `anySpiritAttacked`） | `kind:"fieldEvent"`, `event:"anySpiritAttacked"`, `levels:[1,2,3]`, `phase:"attack"`, `turn:"opponent"`, `subjectSide:"opponent"`, `selfMode:"source"`, `action:{type:"sequence", actions:[{type:"removeCores", target:"one", count:1}, {type:"placeCores", from:"void", to:"self", count:1}]}` | —（既存） |
| 017-3 | 【合体時】Lv2-3 自分の[双璧武者サクマ・ガーディアン]がいる間、このスピリットは相手の効果で破壊されない | 既存先例（`BS35-059-e1` 同型 `immunityGrant`） | `kind:"immunityGrant"`, `levels:[2,3]`, `whileCombined:"required"`, `target:"self"`, `against:"destroy"`, `condition:{ownFieldHasAllNames:["双璧武者サクマ・ガーディアン"]}` | —（既存） |

## BSC25-018 双璧武者サクマ・ガーディアン（スピリット／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 018-1 | Lv1-3『このスピリットの召喚時』①自分はデッキから1枚ドローする→②【連鎖：条件《白シンボル》】自分の白シンボルがあるとき、相手のスピリット/アルティメット1体を手札に戻す | Q11945（【連鎖】共通） | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"draw", count:1}, {type:"if", rensa:true, cond:{count:{ownSymbols:"white"}, atLeast:1}, then:{type:"return", to:"hand", count:1, filter:{kinds:["spirit","ultimate"]}}}]}` | —（既存） |
| 018-2 | 【合体時】Lv2-3『このスピリットのアタック時』自分のシンボルの色1色につき、相手のスピリットのコア1個を相手のリザーブに置く | Q11946「いいえ、どちらか1色として数えます。」／Q11947「いいえ、数えません。」 | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[2,3]`, `whileCombined:"required"`, `action:{type:"removeCores", target:"spread", countCounter:"ownSymbolColors"}` | —（既存） |

## BSC25-019 聖龍騎パラディウム（スピリット／紫／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 019-1 | Lv1-2『このスピリットの召喚時』自分のトラッシュにある系統：「死竜」を持つスピリットカード1枚を召喚できる（任意・通常コスト支払い）。この効果で[暗黒龍騎ダークス]を召喚するとき、コストを支払わずに召喚する | Q11948「はい、支払います。」 | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2]`, `action:{type:"moveCards", from:"trash", dest:"summon", pay:"cost", count:1, optional:true, pick:{cardType:"spirit", family:"死竜"}}`。<br>足りない部品：**F4** `moveCards`（`dest:"summon"`, `pay:"cost"`）の特定カード無償化（`freeIfPick?: CardPick`）：既存の `MoveCardsSummonAction` は `pay:"cost"` と `pay:"free"` の二択で、選んだ1枚が特定カードのときだけ無償にする分岐が無い | 動く：トラッシュの[暗黒龍騎ダークス]を選んでコスト0で召喚する／動かない：別の系統：「死竜」スピリットを選んだときは通常コスト支払いが必要（コア不足なら選べない） |
| 019-2 | 【合体時】Lv2『このスピリットのアタック時』相手のスピリット1体のコア3個を相手のリザーブに置く | 既存先例 | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[2]`, `whileCombined:"required"`, `action:{type:"removeCores", target:"one", count:3}` | —（既存） |

## BSC25-020 暗黒龍騎ダークス（スピリット／紫／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 020-1 | Lv1-3『このスピリットの召喚時』①自分の手札1枚を破棄する→②破棄したカードのコスト1につき、相手のスピリットのコア1個を相手のリザーブに置く | 既存先例（`discard`＋`removeCores` `countCounter:"lastCost"`） | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"discard", from:"hand", count:1}, {type:"removeCores", target:"spread", countCounter:"lastCost"}]}` | —（既存） |
| 020-2 | Lv2-3『このスピリットのアタック時』①相手のリザーブのコア3個を相手のトラッシュに置く→②この効果で[ソウルコア]を相手のトラッシュに置いたとき、相手のスピリット/アルティメット1体を破壊する | CONFIRMED_RULES.md（効果結果の分岐） | `removeCores(target:"reserve", to:"trash", count:3)`→`if`→`destroy(count:1, filter:{kinds:["spirit","ultimate"]})`。<br>足りない部品：**F5** `IfCond` の直前 `removeCores` によるソウルコアのトラッシュ移動判定（`lastMovedSoulCoreToTrash: true`）：既存の `soulCoreIn` は元からトラッシュにあった場合も真になってしまい「この効果で置いたとき」を判定できない | 動く：相手リザーブから[ソウルコア]を含めてトラッシュに置き、相手スピリット/アルティメット1体を破壊する／動かない：[ソウルコア]が元からトラッシュにある、またはリザーブから通常コアだけ置いたときは破壊しない |

## BSC25-036 聖魔神（ブレイヴ／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 036-1 | 右合体条件：コスト4以上【右合体時】『このスピリットのアタック時』自分のトラッシュにある、自分のライフのコアの数以下のコストのスピリットカード1枚を、コストを支払わずに召喚できる（任意） | 既存先例（`moveCards` `from:"trash"` `dest:"summon"`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:null`, `whileCombined:"right"`, `action:{type:"moveCards", from:"trash", dest:"summon", pay:"free", count:1, optional:true, pick:{cardType:"spirit"}}`。<br>足りない部品：**F6** `CardPick` の動的コスト上限（`maxCostCounter?: EffectCounter`）：既存の `CardPick.cost` は固定値のみで、自分のライフ数（`"ownLife"`）を上限に取る欄が無い | 動く：自分のライフ3のときトラッシュのコスト3スピリットを無償召喚できる／動かない：コスト4のスピリットは候補にならない |
| 036-2 | 左合体条件：コスト4以上【左合体時】『このスピリットのアタック時』自分のライフが5以下のとき、このスピリットのコア1個を自分のライフに置く（[ソウルコア]は置けない） | Q20946「いいえ、置くことはできません。」／TWELVE_GODS.md §1.4（`removeCores` `to:"life"` はソウルコアを除外済み） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:null`, `whileCombined:"left"`, `action:{type:"if", cond:{count:"ownLife", atMost:5}, then:{type:"removeCores", side:"own", target:"self", to:"life", count:1}}` | —（既存） |

## BSC25-042 聖と魔の凱旋門（ネクサス／紫／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 042-1 | Lv1-2 系統：「異魔神」を持つ自分のブレイヴが召喚されたとき、自分はデッキから1枚ドローする | Q29241（`imajinOnly:true`） | `kind:"fieldEvent"`, `event:"anyBraveSummoned"`, `levels:[1,2]`, `subjectSide:"own"`, `subjectFilter:{imajinOnly:true}`, `action:{type:"draw", count:1}` | —（既存） |
| 042-2 | Lv2『自分のアタックステップ』自分の合体スピリットがアタックしたとき、相手のスピリットのコア1個を相手のリザーブに置く | 既存先例（`fieldEvent` `anySpiritAttacked`） | `kind:"fieldEvent"`, `event:"anySpiritAttacked"`, `levels:[2]`, `phase:"attack"`, `turn:"own"`, `subjectSide:"own"`, `subjectFilter:{combined:true}`, `action:{type:"removeCores", target:"one", count:1}` | —（既存） |

## BSC25-046 イマジンリターン（マジック／紫／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 046-1 | フラッシュ：自分のトラッシュにある系統：「異魔神」を持つブレイヴカード1枚を召喚する（コスト支払い） | Q26172「はい、その通りです。」 | `kind:"magicFlash"`, `action:{type:"moveCards", from:"trash", dest:"summon", pay:"cost", count:1, pick:{cardType:"brave", imajinOnly:true}}` | —（既存） |

## BSC25-047 デスハザード（マジック／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 047-1 | フラッシュ：系統：「異魔神」を持つブレイヴと合体している自分の合体スピリットがいるなら相手のスピリットのコア4個、いなければ3個を、相手が相手のリザーブに置く | 既存先例（`if`/`else`＋`removeCores` `chooser:"owner"`） | `kind:"magicFlash"`, `action:{type:"if", cond:{count:{ownSpirits:{combined:true, braveFamily:"異魔神"}}, atLeast:1}, then:{type:"removeCores", target:"spread", count:4, chooser:"owner"}, else:{type:"removeCores", target:"spread", count:3, chooser:"owner"}}` | —（既存） |

## BSC25-X02 魔神竜騎ガルデア（スピリット／紫／コスト9）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X02-1 | 自分のトラッシュにあるこのスピリットカードは、自分の異魔神ブレイヴが召喚されたとき、コストを支払わずに召喚できる（任意） | Q11959「はい、召喚できます。」／Q11960「いいえ、召喚できません。」／Q29241「はい、召喚できます。古い記述のカードも裁定は最新の記述にあわせます。」 | `kind:"freeSummonFromHandOnOwnSummoned"`, `levels:null`, `when:"braveSummoned"`, `bravePick:{imajinOnly:true}`。<br>足りない部品：**F7** `freeSummonFromHandOnOwnSummoned` のトラッシュ誘発対応（`zones?: ("hand" | "trash")[]`）＋特定カード名スピリット召喚時（`when:"spiritSummoned"`, `spiritName?: string`）：既存の `freeSummonFromHandOnOwnSummoned` は手札専用で、既存の `trashSummonOnNameSummoned` はスピリット召喚専用のため、トラッシュから異魔神ブレイヴ召喚時に誘発できない | 動く：自分の異魔神ブレイヴ召喚時にトラッシュのこのカードを無償召喚する／動かない：通常のブレイヴ召喚時や、手札にあるこのカードでは誘発しない |
| X02-2 | 【合体中】Lv3『このスピリットのアタック時』このスピリットが異魔神ブレイヴと合体している間、コア3個以上の相手のスピリット1体を破壊する | Q29241（異魔神ブレイヴとの合体中） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[3]`, `whileCombined:"required"`, `action:{type:"if", cond:{self:{braveFamily:"異魔神"}}, then:{type:"destroy", count:1, filter:{minCores:3}}}` | —（既存） |
