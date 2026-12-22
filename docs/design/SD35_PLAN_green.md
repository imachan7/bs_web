# SD35 処理順の表（緑）

対象：`data/staging/SD35.json` のうち `data/cards/` に未実装の緑カード全 **14枚**（全16枚のうち `SD35-010 兎魔神`・`SD35-X01 酉の十二神皇ミストラル・ビット` は `data/cards/SD35.json` に実装済み）。全 **29節**。

読み欄の頭に **読み** が付く行は、Q&A・`CONFIRMED_RULES.md`・同文面の既存カードで決まらない点を含む節のみ（SD35 は **0件**）。

## SD35-001 ネザドワ（スピリット／緑／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 001-1 | Lv1-2 常在：このスピリットの色とシンボルは白としても扱う。 | SD35_QA Q16812・Q16813（色とシンボル変更汎用） | `colorAs`（`levels: [1, 2]`, `colors: ["white"]`） | —（既存） |
| 001-2 | Lv2『相手によるこのスピリットの破壊時』自分のリザーブのコア1個を自分のトラッシュに置くことで、このスピリットは手札に戻る。 | 既存同文面（`onDestroy` `selfDestroyedByOpponent`＋`pay`） | `triggered`（`onDestroy`, `levels: [2]`, `condition: "selfDestroyedByOpponent"`, `optional: true`）→ `pay`（`cost: { type: "moveCores", from: "reserve", to: "trash", count: 1 }`, `then: { type: "returnSelfToHand" }`） | —（既存） |

## SD35-002 ウサコウモリ（スピリット／緑／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 002-1 | フラッシュ【神速】手札にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。 | SD35_QA Q16814（【神速】汎用） | `keyword`（`keyword: "soku"`, `levels: null`） | —（既存） |
| 002-2 | Lv2：フラッシュ『お互いのアタックステップ』このスピリットの[ソウルコア]を自分のトラッシュに置くことで、このスピリットは手札に戻る。 | 既存同文面（`activated` `flash`＋`pay`） | `activated`（`timing: "flash"`, `levels: [2]`, `phase: "attack"`, `turn: "both"`）→ `pay`（`cost: { type: "moveSoulCore", from: "self", to: "trash" }`, `then: { type: "returnSelfToHand" }`） | —（既存） |

## SD35-003 乙の跳獣ドロップロップ（スピリット／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 003-1 | Lv1-2『このスピリットの召喚時』ボイドからコア1個を自分のリザーブに置く。 | 既存同文面 | `triggered`（`onSummon`, `levels: [1, 2]`）→ `placeCores`（`from: "void"`, `to: "reserve"`, `count: 1`） | —（既存） |
| 003-2 | Lv1-2『相手によるこのスピリットの破壊時』自分のリザーブのコア1個を自分のトラッシュに置くことで、このスピリットは手札に戻る。 | 既存同文面 | `triggered`（`onDestroy`, `levels: [1, 2]`, `condition: "selfDestroyedByOpponent"`, `optional: true`）→ `pay`（`cost: { type: "moveCores", from: "reserve", to: "trash", count: 1 }`, `then: { type: "returnSelfToHand" }`） | —（既存） |

## SD35-004 拳闘獣オー・ガンガル（スピリット／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 004-1 | Lv1-3 常在：このスピリットに[ソウルコア]が置かれている間、系統：「遊精」/「爪鳥」を持つ自分のスピリットすべてをBP+4000する。 | 既存同文面（`aura`＋`selfHasSoulCore`） | `aura`（`type: "bp"`, `target: "ownAll"`, `familyFilter: ["遊精", "爪鳥"]`, `amount: 4000`, `levels: [1, 2, 3]`, `condition: { selfHasSoulCore: true }`） | —（既存） |
| 004-2 | 【封印時】Lv1-3 常在：自分のライフに[ソウルコア]が置かれている間、系統：「遊精」/「爪鳥」を持つ自分のスピリットすべてをBP+8000する（同名重複しない）。 | TWELVE_GODS_GENERIC_QA【封印時】／`CONFIRMED_RULES.md` 重複しない | `aura`（`type: "bp"`, `target: "ownAll"`, `familyFilter: ["遊精", "爪鳥"]`, `amount: 8000`, `levels: [1, 2, 3]`, `uniqueByName: true`, `condition: { soulCoreIn: { whose: "own", zone: "life" } }`） | —（既存） |

## SD35-005 ムサザビー（スピリット／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 005-1 | フラッシュ【神速】手札にあるこのスピリットカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。 | SD35_QA Q16815（【神速】汎用） | `keyword`（`keyword: "soku"`, `levels: null`） | —（既存） |
| 005-2 | Lv1-2『このスピリットの召喚時』このターンの間、このスピリットをBP+3000する。 | 既存同文面 | `triggered`（`onSummon`, `levels: [1, 2]`）→ `timedEffect`（`target: "self"`, `duration: "turn"`, `content: [{ type: "bp", amount: 3000 }]`） | —（既存） |

## SD35-006 癸の槍獣ヤリアラシ（スピリット／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 006-1 | Lv1-3 常在：このスピリットの色とシンボルは白としても扱う。 | SD35_QA Q16816・Q16817（色とシンボル変更汎用） | `colorAs`（`levels: [1, 2, 3]`, `colors: ["white"]`） | —（既存） |
| 006-2 | Lv1-3『自分のエンドステップ』このスピリットは回復する。 | 既存同文面 | `step`（`step: "end"`, `turn: "own"`, `levels: [1, 2, 3]`）→ `refresh`（`target: "self"`） | —（既存） |
| 006-3 | Lv2-3『相手によるこのスピリットの破壊時』疲労状態の相手のスピリット1体をデッキの下に戻す。 | 既存同文面 | `triggered`（`onDestroy`, `levels: [2, 3]`, `condition: "selfDestroyedByOpponent"`）→ `return`（`to: "deckBottom"`, `count: 1`, `filter: { restedOnly: true }`） | —（既存） |

## SD35-007 丁の跳獣ロケット・レッキス（スピリット／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 007-1 | Lv1-2『このスピリットの召喚時』相手は、相手のスピリット2体を疲労させる（選ぶのは相手）。 | `CONFIRMED_RULES.md` 相手が選ぶ疲労（`chooserIsTarget: true`） | `triggered`（`onSummon`, `levels: [1, 2]`）→ `exhaust`（`count: 2`, `chooserIsTarget: true`） | —（既存） |
| 007-2 | Lv2『このスピリットのアタック時』自分のターンの最初のアタック（自分のアタックステップで1体目のスピリット/アルティメットのアタック）のとき、このスピリットは回復する。 | SD35_QA Q16818「はい、その通りです。」／`effectDefTrigger.ts` `firstAttackOfTurn: true` | `triggered`（`onAttack`, `levels: [2]`, `condition: { firstAttackOfTurn: true }`）→ `refresh`（`target: "self"`） | —（既存） |

## SD35-008 己の跳獣皇ライオ・ビット（スピリット／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 008-1 | Lv1-2『自分のアタックステップ』常在：系統：「遊精」/「爪鳥」を持つ自分のスピリット（自身も含む＝Q16819）がアタックしたとき、相手はスピリット2体かアルティメット2体（スピ1＋アル1は不可＝Q16820）を同時に疲労させなければブロックできない。ブロックされたとき、自分が選んだどちらか1体とだけバトルし（Q16821）、バトルしない1体は疲労状態のままでブロック時効果も発揮されない（Q16822・Q16823）。 | SD35_QA Q16819「はい、含みます。」、Q16820「いいえ、できません。」、Q16821「はい、その通りです。」、Q16822「はい、疲労状態のままになります。」、Q16823「いいえ、発揮されません。」／`constraintDef.ts` `blockRequiresCount` | `constraintGrant`（`levels: [1, 2]`, `target: "ownAll"`, `familyFilter: ["遊精", "爪鳥"]`, `phaseTurn: { phase: "attack", turn: "own" }`, `constraint: { type: "blockRequiresCount", count: 2, ultimateCount: 2 }`） | —（既存） |
| 008-2 | Lv2：フラッシュ『お互いのアタックステップ』1コスト支払うことで、系統：「遊精」/「爪鳥」を持つ自分のスピリット1体を手札に戻す。 | 既存同文面（`activated` `flash`＋`pay` `payCost`） | `activated`（`timing: "flash"`, `levels: [2]`, `phase: "attack"`, `turn: "both"`）→ `pay`（`cost: { type: "payCost", cost: 1 }`, `then: { type: "return", side: "own", to: "hand", count: 1, filter: { family: ["遊精", "爪鳥"] } }`） | —（既存） |

## SD35-009 大跳獣フレミッシュベース（スピリット／緑／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 009-1 | 【バースト：自分のライフ減少後】このスピリットカードをコストを支払わずに召喚する。 | SD35_QA Q16824（バースト汎用） | `burst`（`event: "ownLifeDamaged"`, `action: { type: "summonSelf" }`） | —（既存） |
| 009-2 | Lv1-2『このスピリットの召喚時』疲労状態の相手のスピリット3体を好きな順番でデッキの下に戻す。 | 既存同文面 | `triggered`（`onSummon`, `levels: [1, 2]`）→ `return`（`to: "deckBottom"`, `count: 3`, `filter: { restedOnly: true }`） | —（既存） |
| 009-3 | Lv2『自分のアタックステップ』系統：「遊精」/「爪鳥」を持つ自分のスピリット（自身も含む＝Q16825）のアタックによって相手のライフを減らしたとき（効果による減少は不可＝Q16826）、相手のライフのコア1個を相手のリザーブに置く。 | SD35_QA Q16825「はい、減らせます。」、Q16826「いいえ、減らせません。」 | `fieldEvent`（`event: "ownSpiritReducedLife"`, `levels: [2]`, `phase: "attack"`, `turn: "own"`, `byAttackOnly: true`, `subjectFilter: { family: ["遊精", "爪鳥"] }`, `action: { type: "lifeCrush", count: 1 }`） | —（既存） |

## SD35-011 No.46 ディアチャイルドアイランド（ネクサス／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 011-1 | Lv1-2『お互いのメインステップ』常在：お互い、系統：「遊精」/「爪鳥」を持たないコスト5以下のスピリットカードを召喚するとき（バースト効果による召喚も含み、手札耐性があっても対象＝Q24206・Q24207）、疲労状態で召喚する（疲労時効果は発揮されない＝Q24205）。 | SD35_QA Q24205「いいえ、発揮されません。」、Q24206「はい、疲労状態で召喚されます。」、Q24207「はい、疲労状態で召喚されます。」／`globalConstraint.ts` `summonExhausted` | `globalConstraint`（`levels: [1, 2]`, `phaseTurn: { phase: "main", turn: "both" }`, `constraint: { type: "summonExhausted", familyExclude: ["遊精", "爪鳥"], costFilter: { max: 5 } }`） | —（既存） |
| 011-2 | Lv2『自分のコアステップ』ボイドからコアをリザーブに置かないことで、自分はデッキから1枚ドローする（同名重複しない＝Q24208、別名の同種効果とは併用して計2枚ドロー可＝Q24209）。 | SD35_QA Q24208「いいえ、1枚しかドローできません。」、Q24209「はい、できます。」／先例 BS27-072 | `step`（`step: "core"`, `turn: "own"`, `levels: [2]`, `uniqueByName: true`, `optional: true`, `action: { type: "draw", count: 1, costSkipCoreStep: true }`） | —（既存） |

## SD35-012 ジャンピングバインド（マジック／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 012-1 | 【Sバースト：自分のライフ減少後】ボイドからコア1個を自分のリザーブに置く。この効果発揮後、このカードをコストを支払ってフラッシュ効果として使用する。 | SD35_QA Q26618（Sバースト汎用） | `burst`（`sBurst: true`, `event: "ownLifeDamaged"`, `thenPay: "flash"`, `action: { type: "placeCores", from: "void", to: "reserve", count: 1 }`） | —（既存） |
| 012-2 | フラッシュ：相手のスピリット1体を疲労させる、またはコスト3以下の相手のスピリット3体を疲労させる（2モードから1つ選択）。 | 既存同文面（`chooseActionMode`） | `magic`（`timing: "flash"`）→ `chooseActionMode`（モード1：`exhaust` `count: 1`／モード2：`exhaust` `count: 3`, `filter: { maxCost: 3 }`） | —（既存） |

## SD35-013 ワイルドライド（マジック／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 013-1 | トラッシュ誘発：自分のトラッシュにある[ワイルドライド]1枚は、自分のエンドステップに手札に戻る（ターンに1回。2枚以上あっても1枚のみ＝Q26619）。 | SD35_QA Q26619「いいえ、1枚だけです。」／`effectDefTrigger.ts` `trashReturnAtStep` | `trashReturnAtStep`（`step: "end"`, `oncePerTurnByName: true`） | —（既存） |
| 013-2 | フラッシュ：このターンの間、自分のスピリット1体をBP+3000し、“『このスピリットのアタック/ブロック時』BPを比べ相手のスピリットだけを破壊したとき、このスピリットは回復する”を与える。 | 既存同文面（`timedEffect` `bp`＋`grantTrigger` `onBattleWin`） | `magic`（`timing: "flash"`）→ `timedEffect`（`side: "own"`, `count: 1`, `duration: "turn"`, `content: [{ type: "bp", amount: 3000 }, { type: "grantTrigger", trigger: "onBattleWin", action: { type: "refresh", target: "self" } }]`） | —（既存） |

## SD35-014 ミストラルフィニッシュ（マジック／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 014-1 | 【Sバースト：相手による自分のスピリット消滅/破壊後】①自分のデッキを上から3枚オープンする（相手にも見せる＝Q26621）。②その中の緑のブレイヴカードと系統：「神皇」/「十冠」を持つ緑のスピリットカードをコストを支払わずに好きなだけ召喚する（召喚時効果は発揮される＝Q26622。同時に召喚したスピリットにブレイヴを直接合体させることはできない＝Q26623）。③残ったカードは好きな順番でデッキの上に戻す。④その後、このカードをコストを支払ってフラッシュ効果として使用する。 | SD35_QA Q26620（Sバースト汎用）、Q26621「はい、オープンするので相手にも見せます。」、Q26622「はい、発揮されます。」、Q26623「いいえ、同時に召喚するので直接合体して召喚できません。」 | 足りない部品：**F1** `moveCards`（`dest: "summon"`）の `noDirectCombineToBatch` 欄。既存の `moveCards` は複数枚召喚を1枚ずつ処理するため、同じ効果で先に召喚したスピリットが後続ブレイヴの直接合体候補に入ってしまい Q26623 を満たせない。対象絞り込み自体は既存の `pick.anyOf` で書ける（`thenPay: "flash"` 併用）。 | 動く：オープンした3枚から緑ブレイヴと「神皇」/「十冠」緑スピリットを好きなだけ無償召喚し、既存の場のスピリットへは直接合体できる／動かない：この効果で同時に召喚したスピリットにはブレイヴを直接合体できない |
| 014-2 | フラッシュ：疲労状態の相手のスピリット/アルティメット1体を手札に戻す。そうしたとき、自分のスピリット1体を回復させる。 | 既存同文面（`return`＋`if` `last`＋`refresh`） | `magic`（`timing: "flash"`）→ `sequence`：`return`（`to: "hand"`, `count: 1`, `filter: { restedOnly: true, kinds: ["spirit", "ultimate"] }`）＋ `if`（`cond: { last: true }`, `then: { type: "refresh", side: "own", count: 1 }`） | —（既存） |

## SD35-015 エメロードバリア（マジック／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 015-1 | フラッシュ：相手のスピリット2体を疲労させる。 | 既存同文面 | `magic`（`timing: "flash"`, `keyword: "rensa"`）→ `sequence` の1手目：`exhaust`（`count: 2`） | —（既存） |
| 015-2 | 【連鎖：条件《白シンボル》】自分の白シンボルがあるとき続けて発揮：このターンの間、自分のライフはコスト4以上の相手のスピリット/アルティメットのアタックでは減らない。 | SD35_QA Q26624（【連鎖】汎用）／先例 BS32-078（`playerRule` `lifeGuard`） | `sequence` の2手目：`if`（`rensa: true`, `cond: { ownColorSymbolsAtLeast: { color: "white", count: 1 } }`, `then: { type: "timedEffect", side: "own", duration: "turn", content: [{ type: "playerRule", rule: { type: "lifeGuard", from: "attack", source: { kinds: ["spirit", "ultimate"], cost: { min: 4 } }, max: 0 } }] }`） | —（既存） |

## 足りない部品の候補

| 区分 | 部品 | 使うカード | 組み合わせで書けない理由 |
|---|---|---|---|
| F1 | `moveCards`（`dest: "summon"`）の `noDirectCombineToBatch` 欄 | SD35-014 | 既存の `moveCards` は複数枚召喚を1枚ずつ進めるため、同じ効果で同時に召喚したスピリットがブレイヴの直接合体先に含まれてしまい Q26623 を表現できない |
