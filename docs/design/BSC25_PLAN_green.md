# BSC25 計画（緑：15枚）

対象：`data/staging/BSC25.json` のうち `data/cards/` 未収録の緑カード 15 枚（25 節）。既存収録済みの緑ブレイヴ（`BSC25-038`〜`040`）は対象外。

## BSC25-021 疾走猫デボン（スピリット／緑／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 021-1 | フラッシュ【神速】手札にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる | Q11949（【神速】共通） | `kind:"soku"`, `levels:null` | —（既存） |
| 021-2 | Lv1-2 系統：「異魔神」を持つブレイヴと合体している自分のスピリットがいる間、このスピリットをBP+5000する | 既存先例（`bpGrant`＋`AuraCondition.ownSpiritMatches`） | `kind:"bpGrant"`, `levels:[1,2]`, `target:"self"`, `amount:5000`, `condition:{ownSpiritMatches:{combined:true, braveFamily:"異魔神"}}` | —（既存） |

## BSC25-022 クルマホッパー（スピリット／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 022-1 | Lv1-2『このスピリットの召喚時』①ボイドからコア1個ずつを自分の合体スピリット2体に置く→②この効果でコアが置かれたスピリット2体が同じブレイヴと合体しているとき、ボイドからコア1個を自分のリザーブに置く | CONFIRMED_RULES.md（可能な限り解決） | `placeCores(from:"void", to:"ownSpirit", count:1, targets:2, filter:{combined:true}, recordTargets:true)`→`if`→`placeCores(from:"void", to:"reserve", count:1)`。<br>足りない部品：**F8** `IfCond` の直前 `placeCores` 対象2体が同一ブレイヴと合体している判定（`lastTargetsShareBrave: true`）：既存の `ownImajinHasTwoSpirits` は場の存在しか見ず、コアを置いた2体が同じ異魔神ブレイヴを共有しているかを判定できない | 動く：同じ異魔神ブレイヴの左右に合体している2体にコアを置き追加でリザーブ+1コア／動かない：別のブレイヴと合体した2体に置いたときや1体しか置けなかったときは追加コアなし |

## BSC25-023 辛騎士アルバ・ゼピュロス（スピリット／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 023-1 | Lv1-2『このスピリットのアタック時』①自分のデッキの上から2枚オープンできる（任意）→②その中のカード名に「騎士」と入っているスピリットカード1枚をコストを支払わずに召喚できる（任意。`summonedBy:"BSC25-023"` を付与）→③召喚しない、または残ったカードは破棄する | Q11950「はい、相手にもカードを見せてください。」／Q11951「はい、どういう読み方でも、「騎士」という漢字がカード名に入っていればかまいません。」 | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2]`, `action:{type:"sequence", actions:[{type:"revealOpen", count:2, optional:true}, {type:"moveCards", from:"revealed", dest:"summon", pay:"free", count:1, optional:true, summonedBy:"BSC25-023", pick:{cardType:"spirit", nameContains:"騎士"}}, {type:"moveCards", from:"revealed", dest:"trash", count:"all"}]}` | —（既存） |
| 023-2 | 【合体時】Lv2『自分のアタックステップ』系統：「爪鳥」を持つ自分のスピリットがアタックしたとき、相手のスピリット1体を疲労させる | 既存先例（`fieldEvent` `anySpiritAttacked`） | `kind:"fieldEvent"`, `event:"anySpiritAttacked"`, `levels:[2]`, `whileCombined:"required"`, `phase:"attack"`, `turn:"own"`, `subjectSide:"own"`, `subjectFilter:{family:"爪鳥"}`, `action:{type:"exhaust", count:1}` | —（既存） |

## BSC25-024 辛騎士ブラスト・コンドル（スピリット／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 024-1 | Lv1-3『このスピリットの召喚時』①相手のスピリット2体を疲労させる→②[辛騎士アルバ・ゼピュロス]の効果で召喚されたとき、さらに系統：「爪鳥」を持つ自分のスピリットすべてを回復させる | 既存先例（`exhaust`＋`if selfSummonedBy`＋`refresh`） | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"exhaust", count:2}, {type:"if", cond:{selfSummonedBy:"BSC25-023"}, then:{type:"refresh", all:true, filter:{family:"爪鳥"}}}]}` | —（既存） |
| 024-2 | Lv2-3『自分のアタックステップ』自分の合体スピリットがアタックしたとき、疲労状態の相手のスピリット1体を手札に戻す | 既存先例（`fieldEvent` `anySpiritAttacked`） | `kind:"fieldEvent"`, `event:"anySpiritAttacked"`, `levels:[2,3]`, `phase:"attack"`, `turn:"own"`, `subjectSide:"own"`, `subjectFilter:{combined:true}`, `action:{type:"return", to:"hand", count:1, filter:{rested:true}}` | —（既存） |

## BSC25-025 空の騎士ゴルド・フェザント（スピリット／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 025-1 | Lv1-3『このスピリットのアタック時』ボイドからコア1個ずつを系統：「爪鳥」を持つ自分のスピリット2体に置く | 既存先例（`placeCores` `targets:2`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2,3]`, `action:{type:"placeCores", from:"void", to:"ownSpirit", count:1, targets:2, filter:{family:"爪鳥"}}` | —（既存） |

## BSC25-026 空の騎士シルバ・クレイン（スピリット／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 026-1 | Lv1-2『このスピリットのアタック時』①相手のスピリット1体を疲労させる→②自分の[空の騎士ゴルド・フェザント]がいるとき、さらにボイドからコア1個をこのスピリットに置く | 既存先例（`sequence`＋`exhaust`＋`if`＋`placeCores`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[1,2]`, `action:{type:"sequence", actions:[{type:"exhaust", count:1}, {type:"if", cond:{count:{ownSpirits:{nameIs:"空の騎士ゴルド・フェザント"}}, atLeast:1}, then:{type:"placeCores", from:"void", to:"self", count:1}}]}` | —（既存） |

## BSC25-027 疾走猫ソマリリィ（スピリット／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 027-1 | フラッシュ【神速】手札にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる | Q11952（【神速】共通） | `kind:"soku"`, `levels:null` | —（既存） |
| 027-2 | Lv1-3『このスピリットのアタック/ブロック時』自分の[疾走猫メインクー]がいるとき、相手のスピリット3体を疲労させる | 既存先例（`onAttack`/`onBlock`＋`if`＋`exhaust`） | `kind:"triggered"`, `trigger:["onAttack","onBlock"]`, `levels:[1,2,3]`, `action:{type:"if", cond:{count:{ownSpirits:{nameIs:"疾走猫メインクー"}}, atLeast:1}, then:{type:"exhaust", count:3}}` | —（既存） |

## BSC25-028 疾走猫メインクー（スピリット／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 028-1 | 手札にあるこのスピリットカードは、自分の[疾走猫ソマリリィ]が召喚されたとき、コストを支払わずに召喚できる（任意） | Q11953「はい、召喚できます。」 | `kind:"freeSummonFromHandOnOwnSummoned"`, `levels:null`。<br>足りない部品：**F7** `freeSummonFromHandOnOwnSummoned` の特定カード名スピリット召喚時（`when:"spiritSummoned"`, `spiritName:"疾走猫ソマリリィ"`）：既存の `when` は4種のみで、特定カード名の自分のスピリット召喚時が書けない | 動く：自分の[疾走猫ソマリリィ]召喚時に手札から無償召喚する／動かない：別のスピリット召喚時や、相手が[疾走猫ソマリリィ]を召喚したときは誘発しない |
| 028-2 | Lv1-2『このスピリットの召喚時』ボイドからコア2個をこのスピリットに置く | 既存先例 | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2]`, `action:{type:"placeCores", from:"void", to:"self", count:2}` | —（既存） |

## BSC25-029 甲蛾忍ヒゲナガ（スピリット／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 029-1 | Lv1-3『このスピリットの召喚時』①相手のスピリット2体を疲労させる→②召喚コストに[ソウルコア]を使用していたら、さらにボイドからコア3個をこのスピリットに置く | 既存先例（`exhaust`＋`if paidWithSoulCore`＋`placeCores`） | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"exhaust", count:2}, {type:"if", cond:{paidWithSoulCore:true}, then:{type:"placeCores", from:"void", to:"self", count:3}}]}` | —（既存） |
| 029-2 | Lv2-3『このスピリットのアタック時』自分の合体している[甲蛾忍ヒゲナガ]と[甲蛾忍ノコギリ]がいるとき、[甲蛾忍ヒゲナガ]以外の自分のスピリットすべてを回復させる | 既存先例（`if allOf`＋`refresh` `nameExcludes`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[2,3]`, `action:{type:"if", cond:{allOf:[{count:{ownSpirits:{nameIs:"甲蛾忍ヒゲナガ", combined:true}}, atLeast:1}, {count:{ownSpirits:{nameIs:"甲蛾忍ノコギリ", combined:true}}, atLeast:1}]}, then:{type:"refresh", all:true, filter:{nameExcludes:["甲蛾忍ヒゲナガ"]}}}` | —（既存） |

## BSC25-030 甲蛾忍ノコギリ（スピリット／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 030-1 | Lv1-2『自分のアタックステップ』系統：「殻人」を持つ自分のスピリットがアタックしたとき、相手は、ブロックするスピリット以外の相手の回復状態のスピリット1体を疲労させなければブロックできない（このスピリットの効果を受けない相手スピリットは疲労コストに選べない） | Q11954「いいえ、相手は、相手のスピリット1体を疲労させなければブロックできません。」／Q11955「相手のスピリットすべては、このスピリットのLv1・Lv2効果でスピリットを疲労させることができないため、このスピリットをブロックすることができません。」 | `kind:"constraintGrant"`, `levels:[1,2]`, `phaseTurn:{phase:"attack", turn:"own"}`, `target:"ownAll"`, `filter:{family:"殻人"}`, `constraint:{type:"blockExhaustSpirit"}`。<br>足りない部品：**F9** `blockExhaustSpirit` の発生源つき耐性判定（`blockExhaustSpiritCandidates`）：現行の `RuleValidator.ts`／`GameEngine.ts` はブロック側以外の回復スピリット有無しか見ず、発生源（緑スピリット）の効果を受けない相手スピリット（【超装甲：緑】等）を候補から外さないため Q11955 を満たせない | 動く：相手回復スピリット2体のうち1体を疲労させてブロックできる／動かない：相手回復スピリットが1体のみ、または他方のスピリットが【超装甲：緑】で疲労させられないときはブロックできない |
| 030-2 | Lv2『このスピリットのアタック時』自分の合体している[甲蛾忍ノコギリ]と[甲蛾忍ヒゲナガ]がいるとき、相手のスピリット/アルティメットすべてを疲労させる | 既存先例（`if allOf`＋`exhaust`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[2]`, `action:{type:"if", cond:{allOf:[{count:{ownSpirits:{nameIs:"甲蛾忍ノコギリ", combined:true}}, atLeast:1}, {count:{ownSpirits:{nameIs:"甲蛾忍ヒゲナガ", combined:true}}, atLeast:1}]}, then:{type:"exhaust", all:true, filter:{kinds:["spirit","ultimate"]}}}` | —（既存） |

## BSC25-043 眠れる風の異魔神（ネクサス／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 043-1 | Lv1-2 系統：「異魔神」を持つ自分のブレイヴが召喚されたとき、ボイドからコア1個を自分のリザーブに置く | Q29241（`imajinOnly:true`） | `kind:"fieldEvent"`, `event:"anyBraveSummoned"`, `levels:[1,2]`, `subjectSide:"own"`, `subjectFilter:{imajinOnly:true}`, `action:{type:"placeCores", from:"void", to:"reserve", count:1}` | —（既存） |
| 043-2 | Lv2『自分のエンドステップ』自分の合体スピリットすべてを回復させる | 既存先例（`step`＋`refresh`） | `kind:"step"`, `step:"end"`, `turn:"own"`, `levels:[2]`, `action:{type:"refresh", all:true, filter:{combined:true}}` | —（既存） |

## BSC25-048 ダブルソニック（マジック／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 048-1 | フラッシュ：系統：「異魔神」を持つブレイヴと合体している自分の合体スピリットがいるなら自分が選んで相手のスピリット2体を疲労させる、いなければ相手が選んで相手のスピリット2体を疲労させる | 既存先例（`if`/`else`＋`exhaust` `chooserIsTarget`） | `kind:"magicFlash"`, `action:{type:"if", cond:{count:{ownSpirits:{combined:true, braveFamily:"異魔神"}}, atLeast:1}, then:{type:"exhaust", count:2}, else:{type:"exhaust", count:2, chooserIsTarget:true}}` | —（既存） |

## BSC25-049 アッセンブルウィンド（マジック／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 049-1 | フラッシュ：自分の合体していない疲労状態で回復できるスピリット1体を、系統：「異魔神」を持つ自分のブレイヴ（スピリット状態または片側が空いている合体中異魔神。他スピリットを分離不可・合体条件を満たす必要あり）に合体させることで、そのスピリットは回復する（回復状態のスピリットや回復できない効果を受けた疲労状態のスピリットには使用不可） | Q26173「いいえ、できません。この効果では、他のスピリットを分離することはできないので、左合体のみ可能です。」／Q26174「いいえ、できません。」 | `kind:"magic"`, `timing:"flash"`, `action:{type:"pay", cost:{type:"combineOwnBrave", hostUncombinedOnly:true, braveFamily:"異魔神", imajinEmptySlotOnly:true, hostFilter:{rested:true}}, then:{type:"refresh", filter:{lastTarget:true}}}`。<br>足りない部品：**F10** `combineOwnBrave` の異魔神空き枠合体（分離不可・`imajinEmptySlotOnly?: true`）＋合体させたホストを `pay.then` の `refresh` 対象として引き渡す欄：既存の `alsoCombinedBraves:true` は既存ホストを分離して付け替える仕様のため Q26173 に反し、かつ合体させたホストを `then` の `refresh` へ渡す経路が無い | 動く：片側が空いている異魔神ブレイヴに条件を満たす未合体疲労スピリットを合体させて回復する／動かない：両枠が埋まった異魔神（分離が必要）、合体条件を満たさないスピリット、回復状態のスピリット、回復不可効果を受けたスピリットでは使用できない |

## BSC25-X03 白凰孔雀シルヴィアス（スピリット／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X03-1 | Lv1-3『このスピリットの召喚時』①自分のデッキの上から6枚オープンできる（任意）→②その中の系統：「異魔神」を持つブレイヴカードをコストを支払わずに好きなだけ召喚する→③残ったカードは破棄する | Q11961「はい、相手にもカードを見せてください。」 | `kind:"triggered"`, `trigger:"onSummon"`, `levels:[1,2,3]`, `action:{type:"sequence", actions:[{type:"revealOpen", count:6, optional:true}, {type:"moveCards", from:"revealed", dest:"summon", pay:"free", count:"all", upTo:true, pick:{cardType:"brave", imajinOnly:true}}, {type:"moveCards", from:"revealed", dest:"trash", count:"all"}]}` | —（既存） |
| X03-2 | Lv2-3『このスピリットのアタック時』①自分のデッキの上から3枚オープンできる（任意）→②その中の系統：「爪鳥」を持つスピリットカード1枚を手札に加える→③残ったカードは破棄する | 既存先例（`revealOpen`＋`moveCards`） | `kind:"triggered"`, `trigger:"onAttack"`, `levels:[2,3]`, `action:{type:"sequence", actions:[{type:"revealOpen", count:3, optional:true}, {type:"moveCards", from:"revealed", dest:"hand", count:1, pick:{cardType:"spirit", family:"爪鳥"}}, {type:"moveCards", from:"revealed", dest:"trash", count:"all"}]}` | —（既存） |

## BSC25-X05 風魔神（ブレイヴ／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X05-1 | 右合体条件：コスト5以上【右合体時】『このスピリットのアタック時』相手は、ブロックするならスピリット2体かアルティメット2体でないとブロックできない。ブロックされたとき、どれか1体とだけバトルする（バトル相手はアタック側が選ぶ） | Q20950「いいえ、ブロックできません。」／Q20951「はい、自分が選びます。」／Q20952「いいえ、疲労したままです。」／Q20953「いいえ、バトルすると決めたスピリットの効果しか発揮しません。」／既存先例（`BS26-X07-e1`） | `kind:"constraint"`, `levels:null`, `whileCombined:"right"`, `constraint:{type:"blockRequiresCount", count:2, ultimateCount:2}` | —（既存） |
| X05-2 | 左合体条件：コスト5以上【左合体時】『このスピリットのアタック時』コスト4以下の相手のスピリット1体を破壊することで、このバトルの間、相手は破壊したスピリットと同じ色のマジックカードを使用できない | Q20954「はい、その通りです。」 | `kind:"triggered"`, `trigger:"onAttack"`, `levels:null`, `whileCombined:"left"`, `action:{type:"pay", cost:{type:"destroy", count:1, filter:{cost:{max:4}}}, then:{type:"timedEffect", duration:"battle", side:"opponent", content:[{type:"playerRule", rule:{type:"cantUseMagicForPid"}}]}}`。<br>足りない部品：**F11** `pay`（`bindPaidValues`）× `cantUseMagicForPid` の破壊した相手スピリットと同色指定（`colors:"paid"`）：既存の `cantUseMagicForPid.colors` は固定配列かバースト由来の `"event"` のみで、`pay` の `cost:destroy` で破壊した相手スピリットの色を `timedEffect` 内の `cantUseMagicForPid` へ束縛する経路が無い | 動く：コスト4以下の赤の相手スピリットを破壊し、そのバトル中は相手の赤マジック使用を禁じる（多色なら両色禁止）／動かない：コスト4以下の相手スピリットがいないときは発動せず、別色のマジックは使用できる |
