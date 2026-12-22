# BSC26 計画：赤（19枚）

対象：`data/staging/BSC26.json` のうち `data/cards/` 未収録の赤単色 19 枚（全体 54 枚中、既収録 0 枚）。
全 34 節（うちバニラ 2 枚・2 節、**読み** 0 件、足りない部品 1 件：F1）。

## BSC26-001 海竜マンダ（スピリット／赤／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 001-1 | 効果記述なし（バニラ）。 | `data/staging/BSC26.json` | 効果なし（`effects: []`） | —（既存） |

## BSC26-002 シン・ゴジラ（第1形態）（スピリット／赤／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 002-1 | Lv1･Lv2『このスピリットの召喚時』任意で自分のデッキ上から4枚オープンし（相手にも見せる）、その中のカード名に「シン・ゴジラ」を含むスピリットカード1枚を手札に加え、残りはすべて破棄する。 | Q11964「はい、相手にもカードを見せてください。」／同型：`BSC19-006` | `triggered`（`onSummon`・`levels:[1,2]`・`optional:true`）→ `sequence`（`revealOpen count:4` → `moveCards from:"revealed" dest:"hand" count:1 pick:{cardType:"spirit",nameIncludes:"シン・ゴジラ"}` → `moveCards from:"revealed" dest:"trash" count:"all"`） | —（既存） |
| 002-2 | Lv1･Lv2『自分のメインステップ』起動効果：このスピリット自身を破壊することをコストに、自分の手札の `[シン・ゴジラ（第2形態）]` 1枚をコストを支払わずに召喚する。 | `CONFIRMED_RULES.md` 151行（コストの破壊と召喚）／同型：`BSC19-001` | `activated`（`timing:"main"`・`levels:[1,2]`・`cost:{destroySelf:true}`）→ `moveCards from:"hand" dest:"summon" count:1 pick:{cardType:"spirit",name:"シン・ゴジラ（第2形態）"}`（`requireCandidate:true`） | —（既存） |

## BSC26-003 ゴジラ［1954］（スピリット／赤／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 003-1 | Lv1･Lv2 常在：このスピリットの色とシンボルは赤であると同時に緑としても扱う（軽減に使えるのはどちらか1色のみ）。 | Q11965「いいえ、赤であると同時に緑としても扱います。」／Q11966「いいえ、軽減できるのはどちらか1つの色だけです。」／同型：`BS39-005-e2` | `colorAs`（`levels:[1,2]`・`colors:["green"]`） | —（既存） |

## BSC26-004 ゴジラ［1965］（スピリット／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 004-1 | Lv1･Lv2･Lv3 常在：このスピリットの色とシンボルは赤であると同時に緑としても扱う（軽減はどちらか1色のみ）。 | Q11967「いいえ、赤であると同時に緑としても扱います。」／Q11968「いいえ、軽減できるのはどちらか1つの色だけです。」／同型：`BS39-005-e2` | `colorAs`（`levels:[1,2,3]`・`colors:["green"]`） | —（既存） |
| 004-2 | Lv2･Lv3『このスピリットのアタック時』自分はデッキから1枚ドローする。 | 同型：`BS01-009` | `triggered`（`onAttack`・`levels:[2,3]`）→ `draw count:1` | —（既存） |

## BSC26-005 シン・ゴジラ（第2形態）（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 005-1 | Lv1･Lv2『このスピリットの召喚時』相手のネクサス1つを破壊する。 | 同型：`BSC19-005` | `triggered`（`onSummon`・`levels:[1,2]`）→ `destroy nexus:"only" count:1` | —（既存） |
| 005-2 | Lv1･Lv2『自分のメインステップ』起動効果：このスピリット自身を破壊することをコストに、自分の手札の `[シン・ゴジラ（第3形態）]` 1枚をコストを支払わずに召喚する。 | `CONFIRMED_RULES.md` 151行／同型：`BSC19-001` | `activated`（`timing:"main"`・`levels:[1,2]`・`cost:{destroySelf:true}`）→ `moveCards from:"hand" dest:"summon" count:1 pick:{cardType:"spirit",name:"シン・ゴジラ（第3形態）"}`（`requireCandidate:true`） | —（既存） |

## BSC26-006 破壊神スペースゴジラ（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 006-1 | 常在（場・手札・デッキ・トラッシュすべて）：このカード/スピリットはカード名「スペースゴジラ」としても扱う（同名制限とは別枠でデッキに3枚ずつ入れられる）。 | Q11969「はい、入れることができます。」／同型：`BSC19-014-e1` | `nameAsGrant`（`levels:null`・`target:"self"`・`nameIncludes:"スペースゴジラ"`・`selfInZones:true`） | —（既存） |
| 006-2 | Lv1･Lv2･Lv3『このスピリットの召喚時』任意で自分のデッキ上から4枚オープンし（相手にも見せる）、その中のネクサスカード1枚を手札に加え、残りは破棄する。 | Q11970「はい、相手にもカードを見せてください。」／同型：`BSC19-006` | `triggered`（`onSummon`・`levels:[1,2,3]`・`optional:true`）→ `sequence`（`revealOpen count:4` → `moveCards from:"revealed" dest:"hand" count:1 pick:{cardType:"nexus"}` → `moveCards from:"revealed" dest:"trash" count:"all"`） | —（既存） |
| 006-3 | Lv2･Lv3『このスピリットのアタック時』自分のネクサス1つにつき、BP5000以下の相手スピリット1体を破壊する。 | 同型：`BS03-012` | `triggered`（`onAttack`・`levels:[2,3]`）→ `destroy count:1 countCounter:"ownNexuses" filter:{maxBp:5000}` | —（既存） |

## BSC26-007 ゴジラ［1971］（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 007-1 | Lv1･Lv2『このスピリットの召喚時』自分のトラッシュのスピリットカード1枚を手札に戻す。さらに、自分の緑のスピリットに `[ソウルコア]` が置かれているとき、相手のスピリット1体を疲労させる。 | `CONFIRMED_RULES.md` 15行（「さらに」は独立）／同型：`BSC19-012` | `triggered`（`onSummon`・`levels:[1,2]`）→ `sequence`（`moveCards from:"trash" dest:"hand" count:1 pick:{cardType:"spirit"}` → `if cond:{count:{ownSpirits:{color:"green",hasSoulCore:true}},atLeast:1} then:exhaust count:1`） | —（既存） |

## BSC26-008 空の大怪獣ラドン（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 008-1 | Lv1･Lv2『このスピリットのアタック時』期間指定のない常時効果：このスピリットがアタックしている間、このスピリットをBP+5000する。 | `CONFIRMED_RULES.md`（『アタック時』の期間なしBP+は常時効果 `aura`＋`heading`）／同型：`BS01-011` | `aura`（`levels:[1,2]`・`target:"self"`・`heading:"onAttack"`・`filter:{attackingOnly:true}`・`bp:5000`） | —（既存） |

## BSC26-009 宇宙超怪獣キングギドラ（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 009-1 | Lv1･Lv2･Lv3『このスピリットのアタック時』BP4000以下の相手のスピリット1体を破壊する。このスピリットに `[ソウルコア]` が置かれているとき、さらに1枚ドローする。 | `CONFIRMED_RULES.md` 15行（「さらに」は破壊の成否を問わない）／同型：`BS31-006` | `triggered`（`onAttack`・`levels:[1,2,3]`）→ `sequence`（`destroy count:1 filter:{maxBp:4000}` → `if cond:{selfHasSoulCore:true} then:draw count:1`） | —（既存） |

## BSC26-010 怪獣王ゴジラ［2000］（スピリット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 010-1 | Lv1･Lv2･Lv3 常在：相手の効果で破壊されたとき、疲労状態でフィールドに残る。 | 同型：`BS02-012` | `reviveOnDestroy`（`levels:[1,2,3]`・`scope:"self"`・`when:{byOpponentEffect:true}`・`revived:{rested:true}`） | —（既存） |
| 010-2 | Lv2･Lv3『このスピリットのアタック時』BP6000以下の相手のスピリット1体を破壊し、1枚ドローする（破壊対象がいなくてもドローする）。 | `CONFIRMED_RULES.md` 10行（「〜し、〜する」）／同型：`BSC19-011` | `triggered`（`onAttack`・`levels:[2,3]`）→ `sequence`（`destroy count:1 filter:{maxBp:6000}` → `draw count:1`） | —（既存） |

## BSC26-011 デストロイア（飛翔体）（スピリット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 011-1 | 手札誘発（任意）：カード名に「デストロイア」と入っている自分のスピリットが相手（相手の効果またはBP比べ）によって破壊されたとき、手札にあるこのスピリットカードをコストを支払わずに召喚できる。 | Q11971「はい、召喚できます。」／同型：`BSC19-015` | `freeSummonFromHand`（`levels:null`・`event:"ownSpiritDestroyed"`・`byOpponent:true`・`filter:{nameContains:"デストロイア"}`） | —（既存） |
| 011-2 | Lv2『このスピリットの破壊時』任意で、自分の手札のカード名に「デストロイア」を含むコスト8以上のスピリットカード1枚を、通常通りコストを支払って召喚できる。 | Q11972「はい、コストを支払って召喚します。」／同型：`BS34-010`（`pay:"cost"`） | `triggered`（`onDestroy`・`levels:[2]`・`optional:true`）→ `moveCards from:"hand" dest:"summon" count:1 pay:"cost" pick:{cardType:"spirit",nameIncludes:"デストロイア",cost:{min:8}}` | —（既存） |

## BSC26-012 シン・ゴジラ（第3形態）（スピリット／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 012-1 | Lv1･Lv2･Lv3『自分のメインステップ』起動効果：このスピリット自身を破壊することをコストに、自分の手札の `[シン・ゴジラ（第4形態）]` 1枚をコストを支払わずに召喚する。 | `CONFIRMED_RULES.md` 151行／同型：`BSC19-001` | `activated`（`timing:"main"`・`levels:[1,2,3]`・`cost:{destroySelf:true}`）→ `moveCards from:"hand" dest:"summon" count:1 pick:{cardType:"spirit",name:"シン・ゴジラ（第4形態）"}`（`requireCandidate:true`） | —（既存） |
| 012-2 | Lv2･Lv3『このスピリットのアタック時』BP5000以下の相手のスピリット1体を破壊することをコストに、このスピリットは回復する。 | `CONFIRMED_RULES.md` 22行（「〜することで」＝任意コスト）／同型：`BS14-012` | `triggered`（`onAttack`・`levels:[2,3]`）→ `pay cost:{type:"destroy",count:1,filter:{maxBp:5000}} then:{type:"refresh",target:"self"}` | —（既存） |

## BSC26-013 魔海獣ダガーラ（スピリット／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 013-1 | 効果記述なし（バニラ）。 | `data/staging/BSC26.json` | 効果なし（`effects: []`） | —（既存） |

## BSC26-014 宇宙超魔獣デスギドラ（スピリット／赤／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 014-1 | 【バースト：自分のライフ減少後】このスピリットカードをコストを支払わずに召喚する。 | Q11973（汎用編：バースト参照）／同型：`BS14-013` | `burst`（`event:"ownLifeDamaged"`）→ `summonSelf` | —（既存） |
| 014-2 | Lv1･Lv2･Lv3『このスピリットの召喚時』「BP5000以下の相手のスピリットすべてを破壊する」か「BP15000以下の相手の緑のスピリットすべてを破壊する」のどちらか1つを選んで解決する。 | 同型：`BS15-011`（`chooseActionMode`） | `triggered`（`onSummon`・`levels:[1,2,3]`）→ `chooseActionMode`（枝1：`destroy all:true filter:{maxBp:5000}`／枝2：`destroy all:true filter:{color:"green",maxBp:15000}`） | —（既存） |
| 014-3 | Lv2･Lv3『自分のアタックステップ』カード名に「ギドラ」を含む自分のスピリットすべてに赤シンボル1つを追加する。 | 同型：`BS24-012` | `symbolAddGrant`（`levels:[2,3]`・`target:"ownAll"`・`phaseTurn:{phase:"attack",turn:"own"}`・`filter:{nameContains:"ギドラ"}`・`color:"red"`・`count:1`） | —（既存） |

## BSC26-015 ゴジラ［1989］（スピリット／赤／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 015-1 | Lv1･Lv2･Lv3『このスピリットのアタック時』相手のスピリット1体を指定してアタックできる（疲労状態も指定可）。この効果で最もBPの高い相手のスピリットにアタックしたとき、このバトルの間、このスピリットをBP+10000する（期間は `BS39-004-e1` と同型）。 | Q11974「はい、指定してアタックできます。」／同型：`BS39-004-e1`（`canDirectAttack`＋条件付きBP+） | 足りない部品：F1 `canDirectAttack` に `bpBonusOnHighestBpTarget?: number` 欄。`directAttack` と `sequence`/`if` の組み合わせでは指定アタック宣言時に「最もBPの高い相手スピリットを指定したか」を判定する `IfCond` が無く、通常の指定アタック経路（`BS39-004-e1` の `bpBonusOnUltimateTarget` と同型）に乗せる必要があるため。 | 動く：相手で最もBPが高いスピリットを指定アタックするとBP+10000（同値最高BPでも動く）。動かない：2番目に高いBPのスピリットを指定、または通常アタックではBP+しない。 |
| 015-2 | Lv3『このスピリットのアタック時』BPを比べ相手のスピリットだけを破壊したとき、相手のスピリット1体を破壊する。 | 同型：`BSC19-033` | `battleWon`（`levels:[3]`・`role:"attacker"`・`turn:"own"`）→ `destroy count:1` | —（既存） |

## BSC26-016 魔王八岐大蛇（スピリット／赤／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 016-1 | Lv1･Lv2･Lv3『このスピリットの召喚時』BP6000以下の相手のスピリット8体と、相手のネクサス8つを同時に破壊する（対象が8未満でも可能な限り破壊する）。 | Q11975（汎用編）／Q11976「いいえ、違います。対象がいない場合でも必ず発揮し、可能な限り破壊します。」／同型：`BS30-006-1` | `triggered`（`onSummon`・`levels:[1,2,3]`）→ `simultaneous`（`destroy count:8 filter:{maxBp:6000}`＋`destroy nexus:"only" count:8`） | —（既存） |
| 016-2 | Lv3『このスピリットのアタック時』BP8000以上の相手のスピリット1体を破壊する。 | 同型：`BS14-014` | `triggered`（`onAttack`・`levels:[3]`）→ `destroy count:1 filter:{minBp:8000}` | —（既存） |

## BSC26-043 シン・ゴジラの侵攻（ネクサス／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 043-1 | Lv1･Lv2『自分のドローステップ』ドローの枚数を+1枚する。ドロー後、自分は手札1枚を破棄する（2枚配置時は先に合計3枚ドローしてから合計2枚を破棄する）。 | Q23624「いいえ、先に3枚ドローしてから、2枚を選んで破棄します。」／同型：`BS01-104`（百識の谷） | `drawStepBonus`（`levels:[1,2]`・`amount:1`）＋ `step`（`phase:"draw"`・`turn:"own"`・`timing:"enter"`・`drawTiming:"after"`・`levels:[1,2]`）→ `moveCards from:"hand" dest:"trash" count:1` | —（既存） |
| 043-2 | Lv2『自分のアタックステップ』カード名に「シン・ゴジラ」を含む自分のスピリットがアタックしたとき、自分のトラッシュの「シン・ゴジラ」スピリットカード2枚を好きな順番でデッキの下に戻すことをコストに、そのアタックしたスピリットを回復させる。 | `CONFIRMED_RULES.md` 22行（「〜することで」＝任意コスト）／同型：`BS24-085` | `fieldEvent`（`event:"ownSpiritAttacked"`・`levels:[2]`・`phase:"attack"`・`turn:"own"`・`subjectFilter:{nameContains:"シン・ゴジラ"}`）→ `pay cost:{type:"moveCards",from:"trash",dest:"deckBottom",count:2,pick:{cardType:"spirit",nameIncludes:"シン・ゴジラ"}} then:{type:"refresh",target:"self"}` | —（既存） |

## BSC26-047 シン・ゴジラ撃退作戦（マジック／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 047-1 | フラッシュ：BP合計5000まで相手のスピリットを好きなだけ破壊する。カード名に「ゴジラ」を含む自分か相手のスピリットがいるとき、かわりにBP合計15000まで好きなだけ破壊する。 | Q26175「はい、スピリット2体のBP合計は5000ですので、破壊できます。」／Q26176「はい、破壊できます。BP合計0～5000までの間で好きな数を選べます。」／同型：`BSC19-023` | `magic`（`timing:"flash"`）→ `if cond:{count:{anyNameIncludes:"ゴジラ"},atLeast:1} then:destroy bpBudget:15000 else:destroy bpBudget:5000` | —（既存） |

## BSC26-X01 シン・ゴジラ（第4形態）（スピリット／赤／コスト12）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| X01-1 | Lv1･Lv2･Lv3『このスピリットのアタック時』BP合計15000まで相手のスピリットを好きなだけ破壊する。 | Q12004「はい、スピリット2体のBP合計は15000ですので、破壊できます。」／Q12005「はい、破壊できます。BP合計0～15000までの間で好きな数を選べます。」／同型：`BS15-015` | `triggered`（`onAttack`・`levels:[1,2,3]`）→ `destroy bpBudget:15000` | —（既存） |
| X01-2 | Lv2･Lv3『相手のアタックステップ』相手のスピリットがアタックしたとき、このスピリットのBP以下の相手のスピリット1体を破壊する。 | 同型：`BS24-013` | `fieldEvent`（`event:"opponentSpiritAttacked"`・`levels:[2,3]`・`phase:"attack"`・`turn:"opponent"`・`selfMode:"source"`）→ `destroy count:1 filter:{maxBpAsSelf:true}` | —（既存） |
| X01-3 | Lv3 常在：このスピリットは相手のブレイヴ/ネクサス/マジックの効果を受けない。 | 同型：`BS15-060`（`immuneToEffects`） | `constraint`（`levels:[3]`・`constraint:{type:"immuneToEffects",from:"opponent",against:["brave","nexus","magic"]}`） | —（既存） |
