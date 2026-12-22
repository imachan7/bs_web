# BSC26 計画：緑（14枚）

対象：`data/staging/BSC26.json` のうち `data/cards/` 未収録の緑単色 14 枚（全体 54 枚中、既収録 0 枚）。
全 22 節（うちバニラ 2 枚・2 節、**読み** 0 件、足りない部品 2 件：F4・F5）。

## BSC26-020 マタンゴ（スピリット／緑／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 020-1 | 効果記述なし（バニラ）。 | `data/staging/BSC26.json` | 効果なし（`effects: []`） | —（既存） |

## BSC26-021 原始モスラ（スピリット／緑／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 021-1 | Lv1･Lv2 常在：このスピリット以外のカード名に「モスラ」を含む自分のスピリットすべては、相手によって破壊されたとき、このスピリット自身を疲労させることをコストに、疲労状態でフィールドに残る（このスピリット自身が同時に破壊待機状態にある場合は疲労できず残せない）。 | Q11988「いいえ、破壊状態のこのスピリットは疲労できないので、残せません。」／同型：`BS06-073`（`reviveOnDestroy`＋`exhaustSelf`） | `reviveOnDestroy`（`levels:[1,2]`・`scope:"ownAll"`・`optional:true`・`filter:{nameContains:"モスラ",excludeSelf:true}`・`when:{byOpponent:true}`・`cost:{exhaustSelf:true}`・`revived:{rested:true}`） | —（既存） |

## BSC26-022 光速モード・モスラ（スピリット／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 022-1 | フラッシュ【神速】手札にあるこのスピリットカードは、召喚コストと上に置くコアをリザーブから支払うことでフラッシュタイミングで召喚できる。 | Q11989（汎用編：神速参照）／同型：`BS01-053` | `keyword`（`keyword:"soku"`・`levels:null`） | —（既存） |
| 022-2 | Lv1･Lv2『このスピリットの召喚時』カード名に「モスラ」を含む自分のスピリット1体を回復させる。 | 同型：`BSC19-037` | `triggered`（`onSummon`・`levels:[1,2]`）→ `refresh count:1 filter:{nameContains:"モスラ"}` | —（既存） |

## BSC26-023 守護神獣モスラ（スピリット／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 023-1 | Lv1･Lv2『このスピリットのアタック/ブロック時』ボイドからコア1個をこのスピリットに置く。このスピリットに `[ソウルコア]` が置かれているとき、さらにこのバトルの間、このスピリットをBP+3000する（期間は `BS01-056` と同型）。 | `CONFIRMED_RULES.md` 15行（「さらに」）／同型：`BS31-031` | `triggered`（`onAttack`＋`onBlock`・`levels:[1,2]`）→ `sequence`（`placeCores from:"void" to:"self" count:1` → `if cond:{selfHasSoulCore:true} then:timedEffect target:"self" duration:"battle" content:[{type:"bp",amount:3000}]`） | —（既存） |

## BSC26-024 クモンガ（スピリット／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 024-1 | 効果記述なし（バニラ）。 | `data/staging/BSC26.json` | 効果なし（`effects: []`） | —（既存） |

## BSC26-025 ガイラ（スピリット／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 025-1 | Lv1･Lv2『このスピリットのアタック時』任意で自分か相手のスピリット1体を疲労させることができる。この効果でコスト6以上のスピリットを疲労させたとき、このスピリットは回復する。 | `CONFIRMED_RULES.md` 15行（「この効果で〜したとき」）／同型：`BS24-030` | `triggered`（`onAttack`・`levels:[1,2]`・`optional:true`）→ `sequence`（`exhaust side:"any" count:1` → `if cond:{lastTargetMatches:{cost:{min:6}}} then:refresh target:"self"`） | —（既存） |

## BSC26-026 サンダ（スピリット／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 026-1 | 手札誘発（任意）：自分の緑のスピリットが相手（相手の効果またはBP比べ）によって破壊されたとき、手札にあるこのスピリットカードをコストを支払わずに召喚できる。その後、その破壊されたスピリットが `[ガイラ]` のとき、回復状態でフィールドに残す。 | Q11990「はい、召喚できます。」／同型（召喚部）：`BSC19-015` | 足りない部品：F4 `freeSummonFromHand`（`event:"ownSpiritDestroyed"`）に破壊待機中の元スピリットを名指し条件でフィールドに残す `reviveDestroyedIfName?: { name: string; rested: boolean }` 欄。破壊待機中の元スピリットをトラッシュへ送らず残す処理は `stayOnFieldRevived` 専用であり、`sequence`/`if`/`moveCards`（トラッシュからの移動）の組み合わせでは破壊待機中の元個体を参照して残せないため。 | 動く：`[ガイラ]` が相手によって破壊されたとき手札から無償召喚し、`[ガイラ]` が回復状態で場に残る。動かない：`[ガイラ]` 以外の緑スピリットが破壊された場合はサンダだけ召喚され元スピリットは残らない／サンダを召喚しない場合は残らない。 |

## BSC26-027 巨蛾モスラ（スピリット／緑／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 027-1 | Lv1･Lv2･Lv3 誘発（任意）：カード名に「モスラ」か「バトラ」を含む自分のスピリットが相手によって破壊されたとき、手札にある、破壊されたスピリットよりコストの高い緑のスピリットカード1枚をコストを支払わずに召喚できる。 | 同型（逆向きコスト比較）：`BS22-X02`（`lowerCostThanEventTarget`） | 足りない部品：F5 `CardPick` に `higherCostThanEventTarget?: true` 欄（`fieldEventTriggers` が破壊対象の合体込みコスト+1を `cost.min` に束縛）。`moveCards` の `pick.cost` は静的定数のみで、`sequence`/`if`/`moveCards` の組み合わせでは破壊されたイベント対象のコストを下限に動的に渡せないため。 | 動く：コスト3の「モスラ」が相手によって破壊されたとき手札のコスト4以上の緑スピリットを無償召喚できる。動かない：コスト3以下の緑スピリットや緑以外のスピリットは選べない／自分の効果で破壊されたときは誘発しない。 |
| 027-2 | Lv2･Lv3『このスピリットのアタック/ブロック時』相手のスピリット1体を疲労させる。 | 同型：`BSC19-030` | `triggered`（`onAttack`＋`onBlock`・`levels:[2,3]`）→ `exhaust count:1` | —（既存） |

## BSC26-028 水中モード・モスラ（スピリット／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 028-1 | Lv1･Lv2『このスピリットの召喚時』カード名に「モスラ」を含む自分のスピリット1体につき、相手のスピリット1体を疲労させる。 | 同型：`BS05-032` | `triggered`（`onSummon`・`levels:[1,2]`）→ `exhaust count:1 countCounter:{ownNameIncludes:"モスラ"}` | —（既存） |

## BSC26-029 昆虫怪獣メガロ（スピリット／緑／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 029-1 | 【バースト：相手の効果によって相手の手札が増えた後】このスピリットカードをコストを支払わずに召喚する。 | Q11991（汎用編：バースト参照）／同型：`BS18-030` | `burst`（`event:"opponentHandAdded"`）→ `summonSelf` | —（既存） |
| 029-2 | Lv1･Lv2『このスピリットの召喚時』相手の手札2枚につき、相手のスピリット1体を疲労させる（切り捨て）。 | 同型：`26RDB01-052`（`div` カウンタ） | `triggered`（`onSummon`・`levels:[1,2]`）→ `exhaust count:1 countCounter:{div:["opponentHand",2]}` | —（既存） |
| 029-3 | Lv2『このスピリットのアタック時』このスピリットのアタックによって相手のライフを減らしたとき、相手のライフのコア1個を相手のリザーブに置く。 | 同型：`BS10-031` | `triggered`（`onLifeDamageByAttack`・`levels:[2]`）→ `lifeCrush count:1 dest:"reserve"` | —（既存） |

## BSC26-030 守護神獣レインボーモスラ（スピリット／緑／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 030-1 | Lv1･Lv2･Lv3『このスピリットのアタック時』「相手のスピリット1体を疲労させる」か「コスト4以下の相手のスピリット3体を疲労させる」のどちらか1つを選んで解決する。 | 同型：`BS15-011`（`chooseActionMode`） | `triggered`（`onAttack`・`levels:[1,2,3]`）→ `chooseActionMode`（枝1：`exhaust count:1`／枝2：`exhaust count:3 filter:{cost:{max:4}}`） | —（既存） |
| 030-2 | Lv2･Lv3『自分のアタックステップ』カード名に「モスラ」を含む自分のスピリットがアタックしたとき、疲労状態の相手のスピリット1体を手札に戻す。 | 同型：`BS24-032` | `fieldEvent`（`event:"ownSpiritAttacked"`・`levels:[2,3]`・`phase:"attack"`・`turn:"own"`・`subjectFilter:{nameContains:"モスラ"}`）→ `return to:"hand" count:1 filter:{rested:true}` | —（既存） |

## BSC26-045 湖に咲く薔薇（ネクサス／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 045-1 | Lv1･Lv2 誘発：コスト4以上の自分の緑スピリットが召喚されたとき、ボイドからコア1個をこのネクサスに置く。 | 同型：`BS04-077` | `fieldEvent`（`event:"ownSpiritSummoned"`・`levels:[1,2]`・`selfMode:"source"`・`subjectFilter:{color:"green",cost:{min:4}}`）→ `placeCores from:"void" to:"self" count:1` | —（既存） |
| 045-2 | Lv2 フラッシュ『お互いのアタックステップ』起動効果：このネクサスのコア5個を自分のトラッシュに置くことをコストに、自分の手札のカード名に「ビオランテ」を含むスピリットカード1枚をコストを支払わずに召喚できる。 | 同型：`BS11-065`（`selfCoresToTrash`） | `activated`（`timing:"flash"`・`phase:"attack"`・`turn:"both"`・`levels:[2]`・`cost:{selfCoresToTrash:5}`）→ `moveCards from:"hand" dest:"summon" count:1 pick:{cardType:"spirit",nameIncludes:"ビオランテ"}`（`requireCandidate:true`） | —（既存） |

## BSC26-048 鱗粉＆プリズム光線（マジック／緑／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 048-1 | フラッシュ：相手のスピリット1体を疲労させる。その後、カード名に「モスラ」を含む自分のスピリットと「バトラ」を含む自分のスピリットが1体ずつ（各1体以上）いるとき、疲労状態の相手のスピリット1体をデッキの下に戻す。 | `CONFIRMED_RULES.md` 10行（「その後」）／同型：`BSC19-036` | `magic`（`timing:"flash"`）→ `sequence`（`exhaust count:1` → `if cond:{allOf:[{count:{ownNameIncludes:"モスラ"},atLeast:1},{count:{ownNameIncludes:"バトラ"},atLeast:1}]} then:return to:"deckBottom" count:1 filter:{rested:true}`） | —（既存） |

## BSC26-X03 バイオ怪獣ビオランテ（スピリット／緑／コスト10）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X03-1 | Lv1･Lv2･Lv3 常在：お互いのスピリット/アルティメットすべてのコアは、効果・コスト支払い・コア移動のいずれでも取り除くことができない。 | Q12010「いいえ、使えません。」／Q12011（汎用編）／同型：`BS10-X01`（`coresProtected` 無制限） | `globalConstraint`（`levels:[1,2,3]`・`constraint:{type:"coresProtected",side:"both",filter:{kinds:["spirit","ultimate"]}}`） | —（既存） |
| X03-2 | Lv2･Lv3『このスピリットのアタック/ブロック時』相手のスピリット1体を疲労させる。この効果でコアが2個以下のスピリットを疲労させたとき、このスピリットは回復する。 | `CONFIRMED_RULES.md` 15行（「この効果で〜したとき」）／同型：`BS24-030` | `triggered`（`onAttack`＋`onBlock`・`levels:[2,3]`）→ `sequence`（`exhaust count:1` → `if cond:{lastTargetMatches:{cores:{max:2}}} then:refresh target:"self"`） | —（既存） |
