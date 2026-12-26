# SD43・SD44 残り12枚（創界神関連＋未実装）実装計画

対象：`data/staging/SD43.json`・`data/staging/SD44.json` のうち未登録の14枚から、`SD44-008`（氷刃の大空洞）・`SD44-CP02`（白夜王ヤイバ）の2枚を除いた12枚を `data/cards/SDBSC47-u07.json` へ入れる。
- 除外（2枚）：`SD44-008`・`SD44-CP02`（無償召喚の記録部品待ち。この作業では入れない）

書式は `docs/design/BS45_PLAN_gw.md` に揃える。

---

## SD43-CP01 馬神 弾（ネクサス／赤／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | 《神託》〔星竜/星魂/神星/光導/界渡＆コスト3以上〕〔ブレイヴ〕：対象の自分のスピリット/ブレイヴを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く（任意）。配置時、同名の自分の創界神ネクサスが無ければデッキ上から3枚をトラッシュに置け、その中の対象カード1枚につきボイドからコア1個をこのネクサスに置く。 | Q24220「いいえ、系統：「星竜/星魂/神星/光導/界渡」を持つコスト3以上のスピリットが対象です。」／Q24221「はい、その通りです。」／`GRANDWALKER.md` §4 | 既存 `oracle`（`targets: [{ cardType: "spirit", family: ["星竜", "星魂", "神星", "光導", "界渡"], cost: { min: 3 } }, { cardType: "brave" }]`, `limit: null`） | 動：コスト3以上の星竜/光導スピリットやブレイヴ（コスト問わず）の召喚・配置時3枚トラッシュでコア増加／不動：コスト2以下の星竜スピリットや対象外系統では増えず、同名2枚目配置時はトラッシュ不可 |
| 2 | 【神技：2】Lv1・Lv2 フラッシュ：自分のメインステップ・お互いのアタックステップのフラッシュタイミングで起動可。このネクサスのコア2個をボイドに置くことで、「BP4000以下の相手のスピリット1体を破壊する」または「相手のネクサス1つを破壊する」を選んで発揮する。 | Q24222「はい、その通りです。」 | 既存 `activated`（`ability: "skill"`, `timing: "flash"`, `levels: [1, 2]`）＋ `pay`（`cost`: `grandwalkerCores` `count: 2` → `then`: `chooseActionMode`［`destroy` `count: 1`, `filter: { maxBp: 4000, kinds: ["spirit"] }`／`destroy` `nexus: "only"`, `count: 1`］） | 動：自分のメインステップやフラッシュでコア2個ボイド送りでBP4000以下破壊または相手ネクサス破壊／不動：コア1個以下・対象両方なし・BP4001以上のみでは不可 |
| 3 | 【神域】Lv2『自分のアタックステップ』：自分の合体スピリットのバトル終了時（バトル終了時にアタックしている合体スピリットが存在しているときのみ）、相手のライフのコア1個を相手のリザーブに置く。 | Q24223「いいえ、発揮しません。バトル終了時にアタックしている合体スピリットが存在していれば発揮します。」 | 既存 `fieldEvent`（`ability: "domain"`, `event: "ownCombinedSpiritBattleEnded"`, `levels: [2]`, `phase: "attack"`, `turn: "own"`, `subjectFilter: { kinds: ["spirit"] }`, `selfMode: "source"`, `action: { type: "lifeCrush", dest: "reserve", count: 1 }`） | 動：Lv2で自分の合体スピリットがバトル終了まで生き残ると相手ライフ1をリザーブへ／不動：Lv1・非合体スピリット・バトル中破壊された合体スピリット・相手ターンでは不発 |

## SD43-CP02 月光のバローネ（ネクサス／白／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | 《神託》〔武装/星魂/神星/光導/界渡＆コスト3以上〕〔ブレイヴ〕：対象の自分のスピリット/ブレイヴを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く。配置時、同名が無ければデッキ上3枚をトラッシュに置け、対象枚数分コアを置く。 | Q24224「いいえ、系統：「武装/星魂/神星/光導/界渡」を持つコスト3以上のスピリットが対象です。」／Q24225「はい、その通りです。」 | 既存 `oracle`（`targets: [{ cardType: "spirit", family: ["武装", "星魂", "神星", "光導", "界渡"], cost: { min: 3 } }, { cardType: "brave" }]`, `limit: null`） | 動：コスト3以上の武装スピリットやコスト不問ブレイヴの召喚でコア増加／不動：コスト2以下の武装スピリットや対象外系統では増えない |
| 2 | 【神技：2】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：個体ごとにターン1回（2つあれば各1回ずつ）。このネクサスのコア2個をボイドに置くことで、系統：「武装」/「星魂」/「神星」/「光導」を持つ自分のスピリット1体を回復させる。 | Q24226「はい、その通りです。」 | 既存 `activated`（`ability: "skill"`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `levels: [1, 2]`, `oncePerTurn: true`）＋ `pay`（`cost`: `grandwalkerCores` `count: 2` → `then`: `refresh` `count: 1`, `filter: { family: ["武装", "星魂", "神星", "光導"] }`） | 動：お互いのアタックステップでコア2個ボイド送りで対象系統スピリット1体回復、2枚目も別個に1回使用可／不動：同一個体2回目・メインステップ・対象外系統のみでは不可 |
| 3 | 【神域】Lv2『自分のアタックステップ』：系統：「武装」/「星魂」/「神星」/「光導」を持つ自分のスピリットがブロックされたとき、そのスピリットを回復させる。 | カードテキスト | 既存 `fieldEvent`（`ability: "domain"`, `event: "ownSpiritBlocked"`, `levels: [2]`, `phase: "attack"`, `turn: "own"`, `subjectFilter: { family: ["武装", "星魂", "神星", "光導"] }`, `action: { type: "refresh", target: "self" }`） | 動：Lv2で自分の武装/光導スピリットがブロックされると回復／不動：Lv1・対象外系統のスピリット・ブロックされないアタックでは回復しない |

## SD43-RV001 ブレイドラ（スピリット／赤／コスト0／制限1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | Lv1・Lv2・Lv3『自分のメインステップ』〔重複不可〕：自分が創界神ネクサスを配置したとき、自分はデッキから1枚ドローする（同名複数いても1枚のみ）。 | カードテキスト | 既存 `fieldEvent`（`event: "ownNexusDeployed"`, `nexusKind: "grandwalker"`, `levels: [1, 2, 3]`, `phase: "main"`, `turn: "own"`, `uniqueByName: true`, `selfMode: "source"`, `action: { type: "draw", count: 1 }`） | 動：自分のメインステップに創界神ネクサス配置で1枚ドロー／不動：通常ネクサス配置・相手ターン・アタックステップでは不発（同名2体いても1枚のみ） |

## SD43-X01 太陽龍ジーク・アポロドラゴンX（スピリット／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1a | Lv1・Lv2・Lv3『このスピリットのアタック時』：回復状態の相手のスピリット/アルティメット1体を指定してアタックできる。 | カードテキスト | 既存 `constraint` `canDirectAttack`（`levels: [1, 2, 3]`, `targetFilter: "recovered"`, `includeUltimate: true`） | 動：回復状態の相手スピリット・アルティメットを指定アタックできる／不動：疲労状態の相手スピリットは指定不可 |
| 1b | 指定アタックしたとき、ブロックした相手の対象1体（スピリット/アルティメット）を破壊する。 | カードテキスト | 既存 `triggered`（`trigger: "onBlocked"`, `heading: "attack"`, `eventTarget: "use"`, `levels: [1, 2, 3]`, `condition: { blockedByDirectedTarget: true }`, `action: { type: "destroy", count: 1, eventTargetOnly: true, filter: { kinds: ["spirit", "ultimate"] } }`） | 動：指定アタック先（スピリット/アルティメット）にブロックされるとブロック宣言時にその1体を破壊／不動：通常アタックでブロックされたときは不発 |
| 2 | Lv2・Lv3『このスピリットのアタック時』：BP9000以下の相手のスピリット/アルティメット1体を破壊する。さらに、自分の赤の創界神ネクサスがあるとき、相手のライフのコア1個をリザーブに置く（破壊対象がいなくてもライフ減少は発揮）。 | カードテキスト | 既存 `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）＋ `sequence`（`destroy` `count: 1`, `filter: { maxBp: 9000, kinds: ["spirit", "ultimate"] }` → `if` `cond: { count: { grandwalkers: { side: "own", color: "red" } }, atLeast: 1 }`, `then: { type: "lifeCrush", dest: "reserve", count: 1 }`） | 動：Lv2でBP9000以下の相手アルティメット破壊＋赤創界神ありで相手ライフ1減少／不動：Lv1では両方不発、白創界神のみ・創界神なしではライフ減らない |

## SD43-X02 月光龍ストライク・ジークヴルムX（スピリット／白／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | Lv1・Lv2・Lv3『お互いのアタックステップ』：相手のスピリットが疲労したとき、このスピリットは回復する。 | カードテキスト | 既存 `fieldEvent`（`event: "anySpiritExhausted"`, `subjectSide: "opponent"`, `levels: [1, 2, 3]`, `phase: "attack"`, `selfMode: "source"`, `action: { type: "refresh", target: "self" }`） | 動：お互いのアタックステップ中に相手スピリットが疲労すると回復／不動：メインステップ中の疲労や自分のスピリットの疲労では回復しない |
| 2 | Lv1・Lv2・Lv3『このスピリットのアタック/ブロック時』：このスピリットのBP以下の相手のスピリット1体をデッキの下に戻す。さらに、このバトルの間、このスピリットは相手のスピリットの効果を受けない。 | カードテキスト／`CONFIRMED_RULES.md`（アタック/ブロック時の耐性付与はバトル終了まで） | 既存 `triggered`（`trigger: "onAttack"` と `trigger: "onBlock"` `eventTarget: "ignore"` の2エントリ、`levels: [1, 2, 3]`）＋ `sequence`（`return` `to: "deckBottom"`, `count: 1`, `filter: { maxBp: "selfBp", kinds: ["spirit"] }` → `timedEffect` `whileEntry: true`, `duration: "battle"`, `target: "self"`, `content: [{ type: "immune", against: ["spirit"] }]`） | 動：アタック/ブロック時に自BP以下の相手スピリットをデッキ下へ戻し、バトル中は相手スピリット効果を受けない／不動：自BP超は戻せず、相手マジック効果は防げずバトル終了後に耐性消滅 |
| 3a | Lv2・Lv3『このスピリットのアタック/ブロック時』：このバトルの間、このスピリットをBP+5000する。 | カードテキスト／`CONFIRMED_RULES.md` | 既存 `triggered`（`trigger: "onAttack"` と `trigger: "onBlock"` `eventTarget: "ignore"` の2エントリ、`levels: [2, 3]`）＋ `timedEffect`（`whileEntry: true`, `duration: "battle"`, `target: "self"`, `content: [{ type: "bp", amount: 5000 }]`） | 動：Lv2以上でアタック/ブロック時にBP+5000／不動：Lv1では不発、バトル終了で消滅 |
| 3b | Lv2・Lv3：自分の白の創界神ネクサスがある間、アタックしているこのスピリットはブロックされない。 | カードテキスト | 既存 `constraint`（`levels: [2, 3]`, `condition: { grandwalkers: { side: "own", color: "white" } }`, `constraint: { type: "unblockableBy" }`） | 動：Lv2以上で自分の白創界神がある間はブロックされない／不動：Lv1や白創界神が無いとき（赤創界神のみ等）はブロック可能 |

## SD44-001 ボーライド・ドラゴン（スピリット／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | Lv1・Lv2『自分のメインステップ』：このスピリットに白のシンボル2つを追加する。 | カードテキスト | 既存 `symbolAddGrant`（`levels: [1, 2]`, `target: "self"`, `color: "white"`, `count: 2`, `phaseTurn: { phase: "main", turn: "own" }`） | 動：自分のメインステップ中は白シンボル2つ追加（計赤1白2）／不動：アタックステップや相手ターンでは追加されない |
| 2 | Lv1・Lv2『このスピリットのアタック時』：自分はデッキから1枚ドローする。 | カードテキスト | 既存 `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`）＋ `draw` `count: 1` | 動：アタック時に1枚ドロー／不動：ドロー禁止中は引けない |
| 3 | Lv2『相手によるこのスピリットの破壊時』：ボイドからコア1個を自分の白1色の創界神ネクサスに置く。 | カードテキスト | 既存 `triggered`（`trigger: "onDestroy"`, `levels: [2]`, `condition: { selfDestroyedByOpponent: true }`）＋ `placeGrandwalkerCores`（`pick: { side: "own", onlyColor: ["white"] }`, `from: "void"`, `count: 1`, `share: "one"`） | 動：Lv2で相手による破壊時に白1色の創界神へコア1個追加／不動：Lv1・自壊・赤白2色や赤1色の創界神には置けない |

## SD44-003 光の剣聖グランドクロス・ドラゴン（スピリット／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | 手札・場など全般：自分のライフが3以下の間、このカードをコスト4にする。 | カードテキスト | 既存 `selfCostAs`（`levels: null`, `counter: { fixed: 4 }`, `condition: { ownLifeAtMost: 3 }`） | 動：自ライフ3以下でコスト4として召喚可／不動：自ライフ4以上では元コスト6のまま |
| 2 | Lv1・Lv2・Lv3『お互いのアタックステップ』：系統：「剣使」を持つ自分のスピリットすべてをBP+3000する。 | カードテキスト | 既存 `aura`（`levels: [1, 2, 3]`, `aura: { type: "bp", target: "ownAll", filter: { family: ["剣使"] }, amount: 3000, phaseTurn: { phase: "attack", turn: "both" } }`） | 動：お互いのアタックステップで自分の「剣使」スピリットすべてBP+3000／不動：メインステップや「剣使」を持たないスピリットには効かない |
| 3 | Lv2・Lv3『このスピリットのアタック時』：BP10000以下の相手のスピリット1体を破壊する。【連鎖：条件《神シンボル》】[神]：自分の神シンボルがあるとき、バトル終了時、相手のライフのコア1個を相手のリザーブに置く。 | カードテキスト／Q16960 | 既存 `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`, `keyword: "rensa"`）＋ `sequence`（`destroy` `count: 1`, `filter: { maxBp: 10000, kinds: ["spirit"] }` → `if` `rensa: true`, `cond: { count: { ownColorSymbols: "god" }, atLeast: 1 }`, `then: { type: "atBattleEnd", action: { type: "lifeCrush", dest: "reserve", count: 1 } }`） | 動：Lv2アタック時にBP10000以下破壊＋神シンボルありでバトル終了時に相手ライフ1減少／不動：Lv1では不発、神シンボル無しではライフ減らず、BP10001以上は破壊不可 |

## SD44-005 ダークネス・コカドリーユ（スピリット／白／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | フラッシュ【アクセル：コスト4(白2神1)】：手札から使用。BP7000以下の相手のスピリット1体をデッキの下に戻す。この効果でスピリットをデッキの下に戻したとき、ボイドからコア1個を自分の赤1色の創界神ネクサスに置く。効果発揮後、このカードはオープンして手元に置く。 | カードテキスト／Q16963 | 既存 `handActivated`（`timing: "flash"`, `cost: { pay: 4, reduction: ["white", "white", "god"] }`, `asSpiritEffect: true`）＋ `sequence`（`return` `to: "deckBottom"`, `count: 1`, `filter: { maxBp: 7000, kinds: ["spirit"] }` → `if` `cond: { last: {} }`, `then: { type: "placeGrandwalkerCores", pick: { side: "own", onlyColor: ["red"] }, from: "void", count: 1, share: "one" }` → `settleDerived` → `redirectUsedMagic` `to: "tegamoto"`） | 動：フラッシュでBP7000以下をデッキ下へ戻すと赤1色創界神にコア+1し手元へ／不動：戻せなかったとき（対象なし・BP7001以上のみ）はコア増えず、赤白2色創界神にも置けない |

## SD44-CP01 ツルギ・タテワキ（ネクサス／赤／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | 《神託》〔星竜/剣使/界渡＆コスト3以上〕〔剣刃＆ブレイヴ〕：対象の自分のスピリット/ブレイヴを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く。配置時、同名が無ければデッキ上3枚をトラッシュに置け、対象枚数分コアを置く。 | Q24228「いいえ、系統：「星竜/剣使/界渡」を持つコスト3以上のスピリットが対象です。」／Q24229「はい、その通りです。」 | 既存 `oracle`（`targets: [{ cardType: "spirit", family: ["星竜", "剣使", "界渡"], cost: { min: 3 } }, { cardType: "brave", family: ["剣刃"] }]`, `limit: null`） | 動：コスト3以上の星竜/剣使やコスト不問の剣刃ブレイヴでコア増加／不動：コスト2以下の星竜や剣刃でないブレイヴでは増えない |
| 2 | 【神技：2】Lv1・Lv2 フラッシュ『自分のターン』：このネクサスのコア2個をボイドに置くことで、BP5000以下の相手のスピリット/アルティメット1体を破壊する。コア5個のLv2から支払ってコア3個（Lv1）になっても、自身の【神域】+10000が乗りBP15000以下を破壊できる。 | Q24230「はい、破壊できます。」 | 既存 `activated`（`ability: "skill"`, `timing: "flash"`, `ownTurnOnly: true`, `levels: [1, 2]`）＋ `pay`（`cost`: `grandwalkerCores` `count: 2` → `then`: `destroy` `count: 1`, `filter: { maxBp: 5000, kinds: ["spirit", "ultimate"] }`）＋足りない部品：**SD44-1** | 動：自分ターンのフラッシュでコア5個のLv2から2個払いBP15000の相手スピリット/アルティメットを破壊／不動：相手ターン・コア4個（Lv1）でBP15000・コア1個以下では不可 |
| 3 | 【神域】Lv2：このネクサスの「BP破壊効果」の上限を+10000する。さらに、このネクサス以外の自分のスピリット/創界神ネクサス/マジックの「BP破壊効果」の上限を+5000する（バースト効果含む。数値指定のみ。「同じBP」「このスピリットのBP以下」等は対象外）。 | Q24230「はい、破壊できます。」／Q24231「はい、バースト効果でも数値で指定されたBP破壊効果なら上限を+5000されます。」／Q24232「いいえ、同じBPなど数値で指定されていない効果は上限は+5000されません。」 | 足りない部品：**SD44-1**（`destroyBpThresholdBonus` に `sourceScope: "self" \| "excludeSelf"` と `sourceTypes` の `"grandwalker"` 対応、および `activation.ts`/`destroy.ts` のネクサス発生源・アルティメット候補対応と支払い前Lv保持を追加） | 動：Lv2で自身+10000、他の自スピリット・他創界神・マジック（バースト含む）の数値BP破壊上限+5000／不動：Lv1・通常ネクサス・ブレイヴ自身・非数値BP破壊（自BP以下等）には乗らない |

## SD44-RV002 機甲剣聖ミノタウロス（スピリット／白／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | Lv1・Lv2『このスピリットのアタック時』：BP12000以下の相手のスピリット1体を手札に戻す。【連鎖：条件《神シンボル》】[神]：自分の神シンボルがあるとき、自分はデッキから1枚ドローする。その後、自分の手札/手元にある系統：「剣刃」を持つブレイヴカード1枚を1コスト支払って召喚できる（任意。無償召喚禁止下でも1コスト支払うので召喚可）。 | Q16966「はい、召喚できます。」 | 既存 `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`, `keyword: "rensa"`）＋ `sequence`（`return` `to: "hand"`, `count: 1`, `filter: { maxBp: 12000, kinds: ["spirit"] }` → `if` `rensa: true`, `cond: { count: { ownColorSymbols: "god" }, atLeast: 1 }`, `then: sequence [draw count:1, moveCards from:"hand" alsoFrom:"tegamoto" dest:"summon" count:1 upTo:true optional:true pick:{cardType:"brave", family:"剣刃"} pay:{fixed:1}]`） | 動：アタック時にBP12000以下バウンス＋神シンボルありで1ドロー後、手札/手元の剣刃ブレイヴを1コスト召喚（無償召喚禁止下でも可）／不動：神シンボル無しではドローも召喚も不発、剣刃以外のブレイヴは召喚不可 |

## SD44-X01 龍輝神シャイニング・ドラゴン・オーバーレイX（スピリット／赤／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | 手札・場など全般：自分のライフが3以下の間、このカードをコスト6にする。 | カードテキスト | 既存 `selfCostAs`（`levels: null`, `counter: { fixed: 6 }`, `condition: { ownLifeAtMost: 3 }`） | 動：自ライフ3以下でコスト6として召喚可／不動：自ライフ4以上では元コスト8のまま |
| 2 | Lv1・Lv2・Lv3：系統：「剣使」を持つ自分のスピリットすべては、ブレイヴ2つまでと合体できる（異魔神ブレイヴは1つまで、通常＋異魔神の2つも不可）。 | Q16967〜Q16972「いいえ、合体できません。複数のブレイヴと合体できるスピリットでも、異魔神ブレイヴと合体するときは、異魔神ブレイヴ1つとしか合体することはできません。」 | 既存 `constraintGrant`（`levels: [1, 2, 3]`, `target: "ownAll"`, `filter: { family: "剣使" }`, `constraint: { type: "combineLimit", limit: 2 }`） | 動：自分の「剣使」スピリットが通常ブレイヴ2つと合体できる／不動：「剣使」以外は2つ不可、異魔神ブレイヴ絡みの2つ合体は不可 |
| 3 | Lv1・Lv2・Lv3『自分のターン』：相手のスピリットが破壊されたとき、このスピリットは回復する。 | カードテキスト | 既存 `fieldEvent`（`event: "opponentSpiritDestroyed"`, `levels: [1, 2, 3]`, `turn: "own"`, `selfMode: "source"`, `action: { type: "refresh", target: "self" }`） | 動：自分ターンに相手スピリット破壊で回復／不動：相手ターン中の相手スピリット破壊や自分のスピリット破壊では回復しない |
| 4a | Lv2・Lv3『このスピリットのアタック時』：BP15000以下の相手のスピリット1体を破壊する。 | カードテキスト | 既存 `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）＋ `destroy`（`count: 1`, `filter: { maxBp: 15000, kinds: ["spirit"] }`） | 動：Lv2アタック時にBP15000以下の相手スピリット1体を破壊／不動：Lv1やBP15001以上では破壊不可 |
| 4b | Lv2・Lv3：自分の赤の創界神ネクサスがある間、アタックしているこのスピリットに赤のシンボル1つを追加する。 | カードテキスト | 既存 `symbolAddGrant`（`levels: [2, 3]`, `target: "self"`, `filter: { attackingOnly: true }`, `color: "red"`, `count: 1`, `condition: { count: { grandwalkers: { side: "own", color: "red" } }, atLeast: 1 }`） | 動：Lv2以上で赤創界神がありアタック中なら赤シンボル+1／不動：非アタック中・Lv1・赤創界神無し（白創界神のみ等）では増えない |

## SD44-X02 黒皇機獣ダークネス・グリフォンX（スピリット／白／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:--|:--|:--|:--|:--|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：自分のトラッシュの[ソウルコア]以外のコア2個を自分の白の創界神ネクサス1つに置ける（任意）。さらに、相手のバースト1つを破棄する。【連鎖：条件《神シンボル》】[神]：相手のスピリット/アルティメット2体を手札に戻す。 | カードテキスト／Q630（トラッシュから創界神へソウルコアは置けない） | 既存 `triggered`（`trigger: "onSummon"`, `levels: [1, 2, 3]`, `keyword: "rensa"`）＋ `sequence`（`placeGrandwalkerCores` `from: "ownTrash"`, `count: 2`, `share: "one"`, `pick: { side: "own", color: "white" }`, `optional: true` → `discard` `from: "burst"`, `side: "opponent"`, `count: 1` → `if` `rensa: true`, `cond: { count: { ownColorSymbols: "god" }, atLeast: 1 }`, `then: return to:"hand" count:2 filter:{kinds:["spirit","ultimate"]}`）＋足りない部品：**SD44-2** | 動：召喚時にトラッシュの通常コア2個を白創界神へ任意配置（拒否可）、相手バースト破棄、神シンボルありで相手スピリット/アルティメット2体バウンス／不動：トラッシュにソウルコアのみでは置けず、神シンボル無しではバウンス不発 |
| 2 | Lv2・Lv3『このスピリットのアタック/ブロック時』：ターンに1回、このスピリットは回復できる（任意。回復しないを選べばターン1回は消費しない）。【連鎖：条件《神シンボル》】[神]：自分はデッキから1枚ドローできる（任意。回復がターン1回済みでも【連鎖】はターン2回以上発揮する）。 | Q16974「はい、発揮します。」／`SD44-004` 同構造 | 既存 `triggered`（`trigger: "onAttack"` と `trigger: "onBlock"` `eventTarget: "ignore"` の2エントリ、`levels: [2, 3]`, `keyword: "rensa"`）＋ `sequence`（`if` `oncePerTurn: "SD44-X02-e2"`, `cond: { selfRested: true }`, `optional: true`, `then: refresh target:"self"` → `if` `rensa: true`, `cond: { count: { ownColorSymbols: "god" }, atLeast: 1 }`, `then: draw count:1 optional:true`）＋足りない部品：**SD44-2** | 動：Lv2アタック/ブロック時に任意回復（ターン1回）＋神シンボルありで任意1ドロー、同ターン2回目アタックでも1ドロー発揮、回復を断ればターン1回未消費で次バトルに回復可／不動：Lv1では不発、回復済み2回目では再回復しない、神シンボル無しではドロー不可 |

---

## 足りない部品の一覧

| 番号 | 部品 | 使うカード | 設計（最小変更） |
|:--|:--|:--|:--|
| **SD44-1** | `destroyBpThresholdBonus` の創界神ネクサス対応・`sourceScope`・Q24230 支払い前Lv保持 | `SD44-CP01` | ① `effectDefContinuous.ts`: `destroyBpThresholdBonus` に `sourceTypes?: (CardType \| "grandwalker")[]` と `sourceScope?: "self" \| "excludeSelf"` を追加（`"grandwalker"` と通常 `"nexus"` を厳密区別）。② `EffectModules.ts`: `destroyBpBonusEntryMatches` で `sourceScope`・`"grandwalker"`・`activationLevel`（`source.instanceId === sourceInst?.instanceId` のとき `Math.max(currentLevel(source).level, activationLevel ?? 0)`）を評価。③ `effectAction.ts`＋`grandwalker/skill.ts`: `destroy` に `activationLevel?: Runtime<number>` を足し、`withSkillActivated` で支払い前の `currentLevel(self).level` を載せて渡す。④ `destroy.ts`: `enemyDestroyCandidatesForPay` を `findInstanceAnywhere` 化し、`destroyBpThresholdBonusFor` に `action.activationLevel` を渡す。⑤ `shared/rules/activation.ts`: `srcKind === "nexus"` にもボーナスを適用し、`fieldCandidates(board.players[opp], filter)` でアルティメット候補も数える。 |
| **SD44-2** | `placeGrandwalkerCores`・`if` の `optional?: true` | `SD44-X02` | ① `grandwalkerAction.ts`＋`grandwalker/cores.ts`: `placeGrandwalkerCores` に `optional?: true`・`confirmed?: Runtime<true>` を追加（`draw` の `optional` と同じ `requestActivationConfirm`）。② `effectAction.ts`＋`actions/control.ts`: `if` に `optional?: true`・`confirmed?: Runtime<true>` を追加し、`oncePerTurn` 消費前に確認を出して拒否時は消費しない。 |
