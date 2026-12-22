# SD34 処理順の表（紫）

対象：`data/staging/SD34.json` のうち `data/cards/` に未実装の紫カード全 **14枚**（全15枚のうち `SD34-X01 龍魔神` は `data/cards/SD34.json` に実装済み）。全 **24節**。

読み欄の頭に **読み** が付く行は、Q&A・`CONFIRMED_RULES.md`・同文面の既存カードで決まらない点を含む節のみ（SD34 は **0件**）。

## SD34-001 クリスタニードル（スピリット／紫／コスト0）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 001-1 | Lv1-3『相手によるこのスピリットの消滅/破壊時』相手のネクサス1つを破壊する。 | 既存同文面（`onDestroy` `selfDestroyedByOpponent`＋`onVanish` `selfVanishedByOpponent`） | `triggered`（`onDestroy`, `levels: [1, 2, 3]`, `condition: { selfDestroyedByOpponent: true }`）＋ `triggered`（`onVanish`, `levels: [1, 2, 3]`, `condition: { selfVanishedByOpponent: true }`）→ `destroy`（`nexus: "only"`, `count: 1`） | —（既存） |

## SD34-002 シャズネーク（スピリット／紫／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 002-1 | Lv1-2『相手によるこのスピリットの消滅/破壊時』相手のスピリット/アルティメット1体を疲労させる。 | 既存同文面 | `triggered`（`onDestroy`, `levels: [1, 2]`, `condition: { selfDestroyedByOpponent: true }`）＋ `triggered`（`onVanish`, `levels: [1, 2]`, `condition: { selfVanishedByOpponent: true }`）→ `exhaust`（`count: 1`, `filter: { kinds: ["spirit", "ultimate"] }`） | —（既存） |

## SD34-003 蛇僧侶ハリム（スピリット／紫／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 003-1 | Lv1-2『このスピリットの召喚時』自分はデッキから1枚ドローする。 | 既存同文面 | `triggered`（`onSummon`, `levels: [1, 2]`）→ `draw`（`count: 1`） | —（既存） |
| 003-2 | Lv1-2『相手によるこのスピリットの消滅/破壊時』相手のスピリット/アルティメット1体を疲労させる。 | 既存同文面 | `triggered`（`onDestroy`, `levels: [1, 2]`, `condition: { selfDestroyedByOpponent: true }`）＋ `triggered`（`onVanish`, `levels: [1, 2]`, `condition: { selfVanishedByOpponent: true }`）→ `exhaust`（`count: 1`, `filter: { kinds: ["spirit", "ultimate"] }`） | —（既存） |

## SD34-004 蛇拳士ジャギー（スピリット／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 004-1 | Lv1-3『相手によるこのスピリットの消滅/破壊時』相手のスピリット/アルティメット1体のコア3個を相手のリザーブに置く。 | 既存同文面 | `triggered`（`onDestroy`, `levels: [1, 2, 3]`, `condition: { selfDestroyedByOpponent: true }`）＋ `triggered`（`onVanish`, `levels: [1, 2, 3]`, `condition: { selfVanishedByOpponent: true }`）→ `removeCores`（`count: 3`, `singleTarget: true`, `dest: "reserve"`, `filter: { kinds: ["spirit", "ultimate"] }`） | —（既存） |
| 004-2 | Lv2-3 常在：このスピリットに[ソウルコア]が置かれている間、系統：「妖蛇」/「死竜」を持つ自分のスピリットすべてをBP+4000する。 | 既存同文面（`aura`＋`selfHasSoulCore`） | `aura`（`type: "bp"`, `target: "ownAll"`, `familyFilter: ["妖蛇", "死竜"]`, `amount: 4000`, `levels: [2, 3]`, `condition: { selfHasSoulCore: true }`） | —（既存） |

## SD34-005 ダークネスワイバーン（スピリット／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 005-1 | Lv1-2『このスピリットの召喚時』召喚コストに[ソウルコア]を使用していたら、ドローのかわりに疲労状態の相手のスピリット1体を破壊する。使用していなければデッキから1枚ドローする。 | 既存同文面（`if` `paidWithSoulCore`） | `triggered`（`onSummon`, `levels: [1, 2]`）→ `if`（`cond: { paidWithSoulCore: true }`, `then: { type: "destroy", count: 1, filter: { restedOnly: true } }`, `else: { type: "draw", count: 1 }`） | —（既存） |
| 005-2 | 【合体時】Lv2『このスピリットのアタック時』常在：合体してアタックしている間、このスピリットの色を無いものとして扱う（元の色も紫も含めて無色になり、軽減シンボルにも使えない）。 | SD34_QA Q16806「はい、その通りです。」、Q16807「いいえ、できません。」／先例 SJ-01 等（`colorlessGrant`） | `colorlessGrant`（`target: "self"`, `levels: [2]`, `whileCombined: true`, `whileAttacking: true`） | —（既存） |

## SD34-006 デスクロードラゴン（スピリット／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 006-1 | 効果なし（バニラ）。 | 効果テキストなし | `effects: []` | —（既存） |

## SD34-007 フライングスネーク（スピリット／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 007-1 | Lv1-2『このスピリットの召喚時』相手のスピリットのコア2個を相手のリザーブに置く。 | 既存同文面 | `triggered`（`onSummon`, `levels: [1, 2]`）→ `removeCores`（`count: 2`, `dest: "reserve"`） | —（既存） |
| 007-2 | Lv2『このスピリットのアタック時』相手のスピリット/アルティメットのコア1個を相手のリザーブに置く。 | 既存同文面 | `triggered`（`onAttack`, `levels: [2]`）→ `removeCores`（`count: 1`, `dest: "reserve"`, `filter: { kinds: ["spirit", "ultimate"] }`） | —（既存） |

## SD34-008 水晶龍アメジスト・ドラゴン（スピリット／紫／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 008-1 | Lv1-3『このスピリットの召喚時』自分の手札/トラッシュにある系統：「異魔神」を持つブレイヴカード1枚を、コストを支払わずに召喚できる。この効果でブレイヴが召喚されたとき、自分はデッキから2枚ドローする。 | 既存同文面（`moveCards` `alsoFrom: "trash"`＋`if` `last`） | `triggered`（`onSummon`, `levels: [1, 2, 3]`）→ `sequence`：`moveCards`（`from: "hand"`, `alsoFrom: "trash"`, `dest: "summon"`, `count: 1`, `optional: true`, `pick: { cardType: "brave", family: "異魔神" }`）＋ `if`（`cond: { last: true }`, `then: { type: "draw", count: 2 }`） | —（既存） |
| 008-2 | 【合体時】Lv2-3『このスピリットのアタック時』このスピリットに合体しているブレイヴの【合体時】効果（異魔神ブレイヴの【右合体時】/【左合体時】効果を含む）で相手のスピリットを消滅/破壊したとき、相手のライフのコア1個を相手のリザーブに置く。 | SD34_QA Q16808「はい、減らせます。」 | 足りない部品：**F1** `fieldEvent`（`opponentSpiritDestroyed` / `opponentSpiritVanished`）の `bySelfCombinedBraveWhileCombinedEffect` 軸。既存の `killerIsSelf`・`destroyedByOwnEffect` は合体スピリット全体の効果しか判別できず、「合体しているブレイヴの【合体時】（左右合体時含む）効果による消滅/破壊」だけを切り分けられない。 | 動く：合体した異魔神ブレイヴの【右合体時】効果で相手スピリットを消滅/破壊したとき相手ライフ1減／動かない：ホスト自身の効果・バトルのBP比べ・他のスピリットやマジックの効果で破壊した場合は減らない |

## SD34-009 魔竜デスラー（スピリット／紫／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 009-1 | 【バースト：自分のライフ減少後】このスピリットカードをコストを支払わずに召喚する。 | SD34_QA Q16809（バースト汎用） | `burst`（`event: "ownLifeDamaged"`, `action: { type: "summonSelf" }`） | —（既存） |
| 009-2 | Lv1-3『このスピリットの召喚時』自分はデッキから2枚ドローする。 | 既存同文面 | `triggered`（`onSummon`, `levels: [1, 2, 3]`）→ `draw`（`count: 2`） | —（既存） |
| 009-3 | 【合体時】Lv2-3 常在：このスピリットをBP+7000する。 | 既存同文面 | `aura`（`type: "bp"`, `target: "self"`, `amount: 7000`, `levels: [2, 3]`, `whileCombined: true`） | —（既存） |

## SD34-010 死龍大帝バスカール（スピリット／紫／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 010-1 | Lv1-3『このスピリットの召喚時』相手は、相手のスピリット/アルティメットのコア4個を相手のトラッシュに置く（選ぶのは相手）。 | `CONFIRMED_RULES.md` 相手が選ぶコア除去（`chooserIsTarget: true`） | `triggered`（`onSummon`, `levels: [1, 2, 3]`）→ `removeCores`（`count: 4`, `dest: "trash"`, `chooserIsTarget: true`, `filter: { kinds: ["spirit", "ultimate"] }`） | —（既存） |
| 010-2 | Lv2-3『このスピリットのアタック時』このバトルの間、相手は相手のスピリット1体のコア2個を相手のトラッシュに置かなければブロックできない。①【超装甲：紫】を持つスピリットでブロックする場合でも、他の耐性のないスピリット1体からコア2個を置かなければブロックできない（Q16810）。②相手のスピリットすべてが【超装甲：紫】等を持つ場合はコアを置けないためブロックできない（Q16811）。 | SD34_QA Q16810「いいえ、できません。ブロックするとき、相手のスピリット1体のコア2個をトラッシュに置かなければ、ブロックできません。」、Q16811「いいえ、ブロックできません。」 | 足りない部品：**F2** `timedContent`（`blockCost`）の `cost: "spiritCoreToTrash"`。既存の `fieldCoreToTrash` はネクサスや複数体からの合算支払いを許すため、「相手のスピリット1体からまとめて2個」かつ「効果耐性を持つスピリットは支払元にできない（Q16810・Q16811）」を表現できない。 | 動く：相手が耐性のない自スピリット1体からコア2個をトラッシュに置けば（超装甲：紫持ちでも）ブロックできる／動かない：コア2個以上のスピリットがいない、または全員が紫耐性持ちの場合はブロックできない |

## SD34-011 紫水晶の古宮殿（ネクサス／紫／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 011-1 | Lv1-2『このネクサスの配置時』自分のデッキを上から5枚オープンできる（相手にも見せる）。その中の系統：「死竜」を持つスピリットカードか、系統：「異魔神」を持つブレイヴカード1枚を手札に加える。残ったカードは好きな順番でデッキの下に戻す。 | SD34_QA Q24201「はい、オープンするので相手にも見せます。」／`cardPick.ts` `anyOf` | `triggered`（`onDeploy`, `levels: [1, 2]`, `optional: true`）→ `sequence`：`revealOpen`（`count: 5`）＋ `moveCards`（`from: "revealed"`, `dest: "hand"`, `count: 1`, `pick: { anyOf: [{ cardType: "spirit", family: "死竜" }, { cardType: "brave", family: "異魔神" }] }`）＋ `moveCards`（`from: "revealed"`, `dest: "deckBottom"`, `count: "all"`） | —（既存） |
| 011-2 | Lv2 常在：『相手によるこのスピリットの消滅/破壊時』効果（『相手によるこのスピリットの消滅時』・『相手によるこのスピリットの破壊時』も含む。単なる『このスピリットの破壊時』は対象外＝Q24203）を発揮した自分のスピリットすべては、トラッシュに置かれず手札に戻る。①手札に戻ったスピリットでは破壊後バーストを発動できない（Q24202）。②「フィールドから手札/デッキに戻らない」効果を受けていても、トラッシュに置かれず手札に戻る（Q24204）。 | SD34_QA Q24202「いいえ、発動できません。」、Q24203「はい、手札に戻ります。ただし、『このスピリットの破壊時』効果を発揮したスピリットは手札に戻りません。」、Q24204「はい、手札に戻ります。」 | 足りない部品：**N1** 継続効果 `redirectToHandOnOpponentLeaveTrigger`。消滅/破壊待機中に相手起因の消滅/破壊時誘発を実際に発揮した自スピリットの行き先をトラッシュから手札へ置換する（バウンス耐性を貫通＝Q24204、トラッシュ送りでないため破壊後バーストを発火させない＝Q24202）。 | 動く：『相手による消滅/破壊時』『相手による破壊時』『相手による消滅時』効果を発揮した自スピリットがトラッシュに行かず手札に戻る（バウンス不可効果下でも戻る・破壊後バーストは不発）／動かない：効果を発揮しなかった場合や、単なる『このスピリットの破壊時』効果の場合は通常どおりトラッシュに置かれる |

## SD34-012 ネクロリバース（マジック／紫／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 012-1 | フラッシュ（『相手のアタックステップ』限定）：自分のトラッシュにあるコスト3以下のスピリットカード1枚を、コストを支払わずに召喚する（召喚時効果は発揮される＝Q26615）。バトル終了時、そのスピリットを破壊する（破壊時効果は発揮される＝Q26616）。 | SD34_QA Q26615「はい、発揮されます。」、Q26616「はい、発揮されます。」／`moveCardsAction.ts` `destroyAtBattleEnd: true` | `magic`（`timing: "flash"`, `mainForbidden: true`, `ownTurnForbidden: true`）→ `moveCards`（`from: "trash"`, `dest: "summon"`, `count: 1`, `destroyAtBattleEnd: true`, `pick: { cardType: "spirit", cost: { max: 3 } }`） | —（既存） |

## SD34-013 ナイトメアドレイン（マジック／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 013-1 | 【バースト：相手による自分のスピリット/アルティメット破壊後】相手のスピリット/アルティメットのコア2個を相手のトラッシュに置く。この効果発揮後、このカードをコストを支払ってフラッシュ効果として使用する。 | SD34_QA Q26617（バースト汎用） | `burst`（`event: "ownSpiritDestroyed"`, `subjectKinds: ["spirit", "ultimate"]`, `byOpponentEffectOnly: true`, `thenPay: "flash"`, `action: { type: "removeCores", count: 2, dest: "trash", filter: { kinds: ["spirit", "ultimate"] } }`） | —（既存） |
| 013-2 | フラッシュ：コスト4以下の相手のスピリット/アルティメットすべてのコア1個ずつを相手のリザーブに置く。 | 既存同文面 | `magic`（`timing: "flash"`）→ `removeCores`（`all: true`, `count: 1`, `dest: "reserve"`, `filter: { maxCost: 4, kinds: ["spirit", "ultimate"] }`） | —（既存） |

## SD34-014 デスシュート（マジック／紫／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 014-1 | フラッシュ：コストの支払いに[ソウルコア]を使用していたら、かわりに疲労状態のコスト5以下の相手のスピリット/アルティメット1体を破壊する。使用していなければ相手のスピリット/アルティメットのコア1個を相手のリザーブに置く。 | 既存同文面（`if` `paidWithSoulCore`） | `magic`（`timing: "flash"`）→ `if`（`cond: { paidWithSoulCore: true }`, `then: { type: "destroy", count: 1, filter: { restedOnly: true, maxCost: 5, kinds: ["spirit", "ultimate"] } }`, `else: { type: "removeCores", count: 1, dest: "reserve", filter: { kinds: ["spirit", "ultimate"] } }`） | —（既存） |

## 足りない部品の候補

| 区分 | 部品 | 使うカード | 組み合わせで書けない理由 |
|---|---|---|---|
| F1 | `fieldEvent` の `bySelfCombinedBraveWhileCombinedEffect` 軸 | SD34-008 | 既存の `killerIsSelf`・`destroyedByOwnEffect` は合体スピリット全体しか見られず、合体中ブレイヴの【合体時】効果（左右合体時含む）による消滅/破壊だけを切り分けられない |
| F2 | `timedContent`（`blockCost`）の `cost: "spiritCoreToTrash"` | SD34-010 | 既存の `fieldCoreToTrash` はネクサスや複数体からの合算支払いを許すため、「相手のスピリット1体からまとめて2個」かつ耐性チェック（Q16810・Q16811）を表現できない |
| N1 | 継続効果 `redirectToHandOnOpponentLeaveTrigger` | SD34-011 | 相手起因の消滅/破壊時効果を発揮した自スピリットだけを対象に、バウンス耐性を貫通してトラッシュ送りを手札戻しへ置換する（かつ破壊後バーストを起こさない）既存の器がない |
