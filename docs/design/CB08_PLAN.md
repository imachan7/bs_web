# CB08 処理順の表

対象：`data/staging/CB08.json`（全86枚：`CB08-001`〜`CB08-079`、`CB08-X01`〜`CB08-X06`、`CB08-XX01`）
Q&A 出典：`docs/design/CB08_QA.md`
不足部品一覧：`docs/design/CB08_PARTS.md`

---

## CB08-001 仮面ライダージオウ ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のデッキを上から4枚オープンできる。 / その中の系統：「仮面」を持つスピリットカード1枚と、カード名に「ジオウ」を含むカード1枚を手札に加える。 / 残ったカードは破棄する。」：召喚時（任意）。デッキ上から4枚をオープンし、その中から系統「仮面」スピリットカード1枚とカード名に「ジオウ」を含むカード1枚（計最大2枚）を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`, `optional: true`）：`sequence`（`revealOpen(count: 4)`, `moveCards(from: "revealed", picks: [{ pick: { cardType: "spirit", family: "仮面" }, count: 1, dest: "hand" }, { pick: { nameIncludes: "ジオウ" }, count: 1, dest: "hand" }], restDest: "trash")`） | Q13538「はい、その通りです。ただし、このカード3枚と「CB06-X05 仮面ライダージオウ」3枚を同時にデッキに入れられます。」（`name` の `［2］` 処理は共通仕様） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分はフラッシュタイミングを先に行う。」：Lv2・3のこのスピリットがアタックしている間、自分のアタックステップでも自分が相手より先にフラッシュタイミングを行う。 | `globalConstraint`（`levels: [2,3]`, `constraint: { type: "ownFlashFirst" }`, `condition: { selfAttacking: true }`） | Q13539「はい、使えます。」 |

## CB08-002 仮面ライダーウォズ フューチャーリング クイズ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト3[赤]】 / (この効果は手札から使用できる) / 相手はコスト1つを指定する。 / その後、自分のデッキを上から2枚破棄する。 / この効果で相手が指定したコストのカードが破棄されなかったとき、BP10000以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト3（赤1軽減）でフラッシュ使用。相手がコスト1つを宣言→自分のデッキ上から2枚破棄→破棄された2枚の中に宣言コストのカードが1枚も無かったとき、BP10000以下の相手スピリット1体を破壊→破棄するか、系統「仮面」・コスト6以下の自スピリットと回復状態で入れ替え（バトル中なら継続）。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 3, reduction: ["red"] }`）：`change`（`then: declare(what: "cost", chooser: "opponent", then: sequence(discard(from: "deck", side: "own", count: 2), if(cond: { last: { declared: "match" } }, then: [], else: destroy(filter: { maxBp: 10000 }, count: 1))))`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | Q13540「→カードの効果　汎用編　【チェンジ】編　を参照」 |

## CB08-003 仮面ライダージオウ フォーゼアーマー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 相手のブレイヴ1つを破壊する。」：召喚時に相手のブレイヴ（スピリット状態・合体中いずれか）1つを破壊する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`destroy`（`kinds: ["brave"]`, `count: 1`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のトラッシュにある系統：「仮面」を持つカード1枚をデッキの下に戻すことで、自分はデッキから1枚ドローする。」：アタック時に自トラッシュの系統「仮面」カード1枚をデッキの下へ戻す（任意コスト）ことで1枚ドローする。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`pay`（`cost: moveCards(from: "trash", pick: { family: "仮面" }, dest: "deckBottom", count: 1)`, `then: draw(1)`） | 既存と同文 |

## CB08-004 キャッスルハードスマッシュ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 相手のネクサス1つを破壊する。 / この効果で破壊したとき、BP6000以下の相手のスピリット1体を破壊する。」：召喚時に相手ネクサス1つを破壊し、破壊できたときBP6000以下の相手スピリット1体を破壊する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`）：`sequence`（`destroy(kinds: ["nexus"], count: 1)`, `if(cond: { last: { destroyed: true } }, then: destroy(filter: { maxBp: 6000 }, count: 1))`） | 既存と同文 |
| 2 | 「Lv2『自分のアタックステップ』 / カード名に「グリス」/「ハードスマッシュ」を含む自分のスピリットがアタックしたとき、自分はデッキから1枚ドローする。」：自分のアタックステップ中、カード名に「グリス」または「ハードスマッシュ」を含む自スピリットのアタック時に1枚ドローする。 | `fieldEvent`（`event: "ownSpiritAttacked"`, `levels: [2]`, `actorFilter: { nameContains: ["グリス", "ハードスマッシュ"] }`）：`draw`（`count: 1`） | 既存と同文 |

## CB08-005 仮面ライダーゲイツ ゴーストアーマー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のデッキを上から4枚オープンできる。 / その中のカード名に「ゲイツ」を含むカード1枚と、カード名に「タイムマジーン」を含むカード1枚を手札に加える。 / 残ったカードは破棄する。」：召喚時（任意）。デッキ上から4枚をオープンし、「ゲイツ」を含むカード1枚と「タイムマジーン」を含むカード1枚を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`, `optional: true`）：`sequence`（`revealOpen(count: 4)`, `moveCards(from: "revealed", picks: [{ pick: { nameIncludes: "ゲイツ" }, count: 1, dest: "hand" }, { pick: { nameIncludes: "タイムマジーン" }, count: 1, dest: "hand" }], restDest: "trash")`） | 既存と同文 |

## CB08-006 仮面ライダージオウ 鎧武アーマー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[赤][赤][赤]】 / (この効果は手札から使用できる) / BP10000以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト5（赤3軽減）でフラッシュ使用。BP10000以下の相手スピリット1体を破壊→破棄または系統「仮面」・コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 5, reduction: ["red","red","red"] }`）：`change`（`then: destroy(filter: { maxBp: 10000 }, count: 1)`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | Q13541「→カードの効果　汎用編　【チェンジ】編　を参照」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のデッキを上から3枚オープンできる。 / その中の系統：「仮面」/「主君」を持つカード1枚を手札に加える。 / 残ったカードは破棄する。」：アタック時（任意）。デッキ上から3枚オープンし、系統「仮面」または「主君」のカード1枚を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`, `optional: true`）：`sequence`（`revealOpen(count: 3)`, `moveCards(from: "revealed", pick: { family: ["仮面", "主君"] }, count: 1, dest: "hand", restDest: "trash")`） | 既存と同文 |

## CB08-007 仮面ライダーウォズ フューチャーリング シノビ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[赤][赤]】 / (この効果は手札から使用できる) / 自分のデッキを上から1枚破棄する。 / それが系統：「仮面」を持つスピリットカードのとき、コストを支払わずに召喚できる。 / この効果でカード名に「ウォズ」を含むスピリットが召喚されたとき、BP8000以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト4（赤2軽減）でフラッシュ使用。自分のデッキ上から1枚破棄→それが系統「仮面」スピリットカードなら無償召喚できる→その召喚で「ウォズ」を含むスピリットが出たとき、BP8000以下の相手スピリット1体を破壊→破棄または系統「仮面」・コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 4, reduction: ["red","red"] }`）：`change`（`then: sequence(discard(from: "deck", side: "own", count: 1), if(cond: { last: { cardType: "spirit", family: "仮面" } }, then: sequence(moveCards(from: "trash", lastMovedOnly: true, dest: "summon", pay: { kind: "free" }, optional: true), if(cond: { last: { nameIncludes: "ウォズ" } }, then: destroy(filter: { maxBp: 8000 }, count: 1)))))`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | Q13542「→カードの効果　汎用編　【チェンジ】編　を参照」 |

## CB08-008 仮面ライダージオウ ディケイドアーマービルドフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト3[赤][赤]】 / (この効果は手札から使用できる) / このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト3（赤2軽減）でフラッシュ使用。破棄または系統「仮面」・コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 3, reduction: ["red","red"] }`）：`change`（`then: noop`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | Q13543「→カードの効果　汎用編　【チェンジ】編　を参照」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のトラッシュにある系統：「仮面」を持つカード1枚をデッキの上に戻す。 / または、自分はデッキの下から1枚ドローする。」：アタック時に二者択一（自トラッシュの系統「仮面」カード1枚をデッキの上へ戻す／デッキの下から1枚ドロー）。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`chooseActionMode`（`modes: [moveCards(from: "trash", pick: { family: "仮面" }, dest: "deckTop", count: 1), draw(count: 1, from: "bottom")]`） | 既存と同文 |

## CB08-009 仮面ライダーゲイツ ゲンムアーマー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[赤][赤][赤]】 / (この効果は手札から使用できる) / シンボル2つ以上の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト5（赤3軽減）でフラッシュ使用。シンボル2つ以上の相手スピリット1体を破壊→破棄または系統「仮面」・コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 5, reduction: ["red","red","red"] }`）：`change`（`then: destroy(filter: { minSymbols: 2 }, count: 1)`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | Q13544「→カードの効果　汎用編　【チェンジ】編　を参照」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のトラッシュにある系統：「仮面」を持つカード1枚をデッキの下に戻すことで、BP12000以下の相手のスピリット1体を破壊する。」：アタック時に自トラッシュの系統「仮面」カード1枚をデッキの下へ戻す（任意コスト）ことで、BP12000以下の相手スピリット1体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`pay`（`cost: moveCards(from: "trash", pick: { family: "仮面" }, dest: "deckBottom", count: 1)`, `then: destroy(filter: { maxBp: 12000 }, count: 1)`） | 既存と同文 |

## CB08-010 仮面ライダージオウ クウガアーマー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[赤][赤]】 / (この効果は手札から使用できる) / このバトルの間、系統：「仮面」を持つ自分のスピリット1体のシンボルを赤のシンボル2つにする。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト4（赤2軽減）でフラッシュ使用。このバトルの間、系統「仮面」の自スピリット1体のシンボルを赤2つに変更→破棄または系統「仮面」・コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 4, reduction: ["red","red"] }`）：`change`（`then: timedEffect(duration: "battle", target: { side: "own", filter: { family: "仮面" }, count: 1 }, content: [{ type: "setSymbols", symbols: ["red", "red"] }])`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | Q13545「→カードの効果　汎用編　【チェンジ】編　を参照」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のデッキが20枚以上のとき、シンボル1つの相手のスピリット1体を破壊できる。」：アタック時に自分のデッキが20枚以上なら、シンボル1つの相手スピリット1体を任意で破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`if`（`cond: { counter: "ownDeck", atLeast: 20 }`, `then: destroy(filter: { symbolCount: 1 }, count: 1, optional: true)`）— **不足部品 `FCB08-1`**（`EffectCounter` に自デッキ枚数カウンタがない） | 既存と同文 |

## CB08-011 仮面ライダージオウ ディケイドアーマー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分のデッキが10枚以上の間、セットしているこのカードは相手の効果を受けない。」：自分のデッキが10枚以上の間、バーストセット中のこのカードは相手の効果を受けない。 | `burstSetImmunity`（`levels: null`, `condition: { ownDeckAtLeast: 10 }`）— **不足部品 `FCB08-1`**（`burstSetImmunity` に自デッキ枚数条件がない） | 既存と同文 |
| 2 | 「【バースト：相手の効果によって相手の手札が増えた後】 / 自分の手札1枚につき、BP10000以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手の効果で相手の手札が増えた後に発動。自分の手札枚数と同数までBP10000以下の相手スピリットを破壊し、その後このカードを無償召喚する。 | `burst`（`event: "opponentHandAdded"`, `byOpponentEffectOnly: true`）：`sequence`（`destroy(filter: { maxBp: 10000 }, countCounter: "ownHand")`, `settleDerived`, `summon(from: "burst", pay: { kind: "free" })`） | Q13546「→カードの効果　汎用編　バースト編　を参照」 |
| 3 | 「Lv2『このスピリットのアタック時』 / BP9000以下の相手のスピリット1体を破壊できる。」：Lv2アタック時にBP9000以下の相手スピリット1体を任意破壊。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`destroy`（`filter: { maxBp: 9000 }`, `count: 1`, `optional: true`） | 既存と同文 |
| 4 | 「Lv3『このスピリットのアタック時』 / BP12000以上の相手のスピリット1体を破壊できる。」：Lv3アタック時にBP12000以上の相手スピリット1体を任意破壊。 | `triggered`（`trigger: "onAttack"`, `levels: [3]`）：`destroy`（`filter: { minBp: 12000 }`, `count: 1`, `optional: true`） | 既存と同文 |

## CB08-012 仮面ライダーウォズ フューチャーリング キカイ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト3[赤][赤]】 / (この効果は手札から使用できる) / このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト3（赤2軽減）でフラッシュ使用。破棄または系統「仮面」・コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 3, reduction: ["red","red"] }`）：`change`（`then: noop`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | Q13547「→カードの効果　汎用編　【チェンジ】編　を参照」 |
| 2 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / ターンに1回、自分のトラッシュにある系統：「仮面」を持つカード5枚を好きな順番でデッキの下に戻すことで、相手のライフのコア1個を相手のリザーブに置く。」：このスピリットのアタック中のフラッシュタイミングでターン1回。自トラッシュの系統「仮面」カード5枚を好きな順でデッキの下に戻すことで、相手ライフ1個を相手リザーブに置く。 | `activated`（`timing: "flashBattle"`, `condition: { selfAttacking: true }`, `levels: [2,3]`, `oncePerTurn: true`）：`pay`（`cost: moveCards(from: "trash", pick: { family: "仮面" }, dest: "deckBottom", count: 5)`, `then: lifeCrush(count: 1, dest: "reserve")`） | 既存と同文 |

## CB08-013 仮面ライダーファイズ ブラスターフォーム ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[赤][赤][紫]】 / (この効果は手札から使用できる) / BP13000以下の相手のスピリット/アルティメット2体と、相手のネクサス1つを破壊する。 / この効果で破壊したスピリット/アルティメットの効果は発揮されない。 / この効果発揮後、このカードを破棄するか、カード名に「ファイズ」/「オルフェノク」を含む自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト6（赤2紫1軽減）でフラッシュ使用。BP13000以下の相手スピリット/アルティメット2体（破壊時効果等の発揮を封じる）と相手ネクサス1つを破壊→破棄または「ファイズ」/「オルフェノク」を含む自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 6, reduction: ["red","red","purple"] }`）：`change`（`then: sequence(destroy(filter: { kinds: ["spirit","ultimate"], maxBp: 13000 }, count: 2, suppressEffects: true), destroy(kinds: ["nexus"], count: 1))`, `swap: { filter: { nameContains: ["ファイズ", "オルフェノク"] }, state: "refreshed" }`） | Q13548「はい、その通りです。ただし、このカード3枚と「CB06-X01 仮面ライダーファイズ ブラスターフォーム」3枚を同時にデッキに入れられます。」 / Q13549「→カードの効果　汎用編　【チェンジ】編　を参照」 |
| 2 | 「Lv3『このスピリットのアタック時』 / バトル終了時、相手のライフのコア2個を相手のトラッシュに置く。」：このスピリットがLv3でアタックしているバトルの終了時に、相手ライフのコア2個を相手トラッシュに置く（アタック中に【チェンジ】で入れ替わってLv3になっていた場合も発揮する）。 | `triggered`（`trigger: "onBattleEnd"`, `levels: [3]`, `condition: { selfAttacking: true }`）：`lifeCrush`（`count: 2`, `dest: "trash"`） | Q13550「はい、減らせます。」 |

## CB08-014 仮面ライダーディケイド（2018ver.）

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「手札にあるこのカードは、お互いのアタックステップに、お互いの【チェンジ】の効果発揮後、コストを支払わずに召喚できる。」：お互いのアタックステップ中、お互いの【チェンジ】効果発揮後に手札から無償召喚できる。 | `freeSummonFromHand`（`event: "anyChangeResolved"`, `phaseTurn: { phase: "attack", turn: "both" }`, `pay: { kind: "free" }`）— **不足部品 `FCB08-2`**（【チェンジ】効果発揮後イベントがない） | 既存と同文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 自分の手札にある系統：「仮面」を持つコスト6以下のスピリットカード1枚を、コストを支払わずに召喚できる。 / そうしたとき、BP10000以下の相手のスピリット1体を破壊する。」：アタック時に手札から系統「仮面」・コスト6以下のスピリット1枚を任意で無償召喚し、召喚できたときBP10000以下の相手スピリット1体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [1,2,3]`）：`sequence`（`moveCards(from: "hand", pick: { cardType: "spirit", family: "仮面", cost: { max: 6 } }, dest: "summon", pay: { kind: "free" }, optional: true)`, `if(cond: { last: { moved: true } }, then: destroy(filter: { maxBp: 10000 }, count: 1))`） | 既存と同文 |
| 3 | 「Lv2･Lv3『お互いのアタックステップ』 / お互いの【チェンジ】の効果発揮後、このスピリットは回復できる。」：お互いのアタックステップ中、お互いの【チェンジ】効果発揮後にこのスピリットを任意回復する。 | `fieldEvent`（`event: "anyChangeResolved"`, `phaseTurn: { phase: "attack", turn: "both" }`, `levels: [2,3]`）：`refresh`（`target: "self"`, `optional: true`）— **不足部品 `FCB08-2`** | 既存と同文 |

## CB08-015 イカジャガーヤミー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「手札/トラッシュにあるこのカードは、自分のカード名：「カザリ」が召喚されたとき、1コスト支払って召喚できる。」：自分の「カザリ」召喚時に手札またはトラッシュから1コスト支払って召喚できる。 | `freeSummonFromHandOnOwnSummoned`（`when: "spiritSummoned"`, `spiritName: "カザリ"`, `zones: ["hand","trash"]`, `pay: { kind: "fixed", cost: 1 }`） | 既存と同文 |
| 2 | 「Lv1･Lv2『このスピリットの破壊時』 / 自分のデッキを上から3枚破棄できる。 / その後、自分のトラッシュにあるカード名：「セルメダル」3枚までを手札に戻す。」：破壊時に自分のデッキ上から3枚破棄（任意）。破棄の有無にかかわらず「その後」自トラッシュの「セルメダル」3枚までを手札に戻す。 | `triggered`（`trigger: "onDestroy"`, `levels: [1,2]`）：`sequence`（`discard(from: "deck", side: "own", count: 3, optional: true)`, `moveCards(from: "trash", pick: { name: "セルメダル" }, dest: "hand", count: 3, upTo: true)`） | 既存と同文 |
| 3 | 「Lv2『このスピリットのアタック時』 / カード名に「ライダー」を含む疲労状態の相手のスピリット1体を破壊する。」：Lv2アタック時に疲労状態の「ライダー」を含む相手スピリット1体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`destroy`（`filter: { nameContains: "ライダー", rested: true }`, `count: 1`） | 既存と同文 |

## CB08-016 リクガメヤミー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「手札/トラッシュにあるこのカードは、自分のカード名：「ガメル」が召喚されたとき、1コスト支払って召喚できる。」：自分の「ガメル」召喚時に手札またはトラッシュから1コスト支払って召喚できる。 | `freeSummonFromHandOnOwnSummoned`（`when: "spiritSummoned"`, `spiritName: "ガメル"`, `zones: ["hand","trash"]`, `pay: { kind: "fixed", cost: 1 }`） | 既存と同文 |
| 2 | 「Lv2『このスピリットのアタック時』 / 自分の手札1枚か、自分のフィールドにあるカード名：「セルメダル」1枚を破棄できる。 / そうしたとき、コア2個以下の相手のスピリット1体を破壊する。」：Lv2アタック時に手札1枚または自フィールドの「セルメダル」1枚を任意破棄し、破棄できたときコア2個以下の相手スピリット1体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`sequence`（`moveCards(from: "hand", alsoFrom: "fieldMagic", alsoFromPick: { name: "セルメダル" }, dest: "trash", count: 1, optional: true)`, `if(cond: { last: { moved: true } }, then: destroy(filter: { maxCores: 2 }, count: 1))`） | 既存と同文 |

## CB08-017 スネークオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分はデッキから1枚ドローする。」：召喚時に1枚ドローする。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`）：`draw`（`count: 1`） | 既存と同文 |
| 2 | 「Lv1･Lv2 / 自分が、カード名に「ホースオルフェノク」/「クレインオルフェノク」/「ファイズ」を含むスピリットを召喚するか、カード名に「ファイズ」を含むカードの【チェンジ】を使用するとき、このスピリットに赤と紫のシンボル1つずつを追加する。」：自分が「ホースオルフェノク」/「クレインオルフェノク」/「ファイズ」を含むスピリットを召喚するとき、または「ファイズ」を含むカードの【チェンジ】を使用するとき、このスピリットに赤シンボル1つと紫シンボル1つ（計2つ）を追加する。 | `symbolWhenSummoning` 拡張（`levels: [1,2]`, 対象召喚＋【チェンジ】使用時に `symbols: ["red", "purple"]` 追加）— **不足部品 `FCB08-3`**（`symbolWhenSummoning` が【チェンジ】使用時と複数色各1追加に未対応） | 既存と同文 |

## CB08-018 バッタヤミー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「手札/トラッシュにあるこのカードは、自分のカード名：「ウヴァ」が召喚されたとき、1コスト支���って召喚できる。」：自分の「ウヴァ」召喚時に手札またはトラッシュから1コスト支払って召喚できる。 | `freeSummonFromHandOnOwnSummoned`（`when: "spiritSummoned"`, `spiritName: "ウヴァ"`, `zones: ["hand","trash"]`, `pay: { kind: "fixed", cost: 1 }`） | 既存と同文 |
| 2 | 「Lv1･Lv2『このスピリットの破壊時』 / 自分のデッキを上から3枚破棄できる。 / その後、自分のトラッシュにあるカード名：「セルメダル」3枚までを手札に戻す。」：破壊時に自分のデッキ上から3枚任意破棄し、その後自トラッシュの「セルメダル」3枚までを手札に戻す。 | `triggered`（`trigger: "onDestroy"`, `levels: [1,2]`）：`sequence`（`discard(from: "deck", side: "own", count: 3, optional: true)`, `moveCards(from: "trash", pick: { name: "セルメダル" }, dest: "hand", count: 3, upTo: true)`） | 既存と同文 |
| 3 | 「Lv2『このスピリットのアタック時』 / 相手のスピリットのコア1個を相手のリザーブに置くことで、自分はデッキから1枚ドローする。」：Lv2アタック時に相手スピリットのコア1個を相手リザーブへ置く（任意コスト）ことで1枚ドローする。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`pay`（`cost: removeCores(side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1)`, `then: draw(1)`） | 既存と同文 |

## CB08-019 仮面ライダーイクサ セーブモード

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中のカード名に「キバ」/「イクサ」を含むスピリットカード1枚を手札に加える。 / 残ったカードは破棄する。」：召喚時（任意）。デッキ上から3枚オープンし、「キバ」または「イクサ」を含むスピリットカード1枚を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`, `optional: true`）：`sequence`（`revealOpen(count: 3)`, `moveCards(from: "revealed", pick: { cardType: "spirit", nameIncludes: ["キバ", "イクサ"] }, count: 1, dest: "hand", restDest: "trash")`） | 既存と同文 |
| 2 | 「Lv2『このスピリットのアタック時』 / このスピリットのアタックによって相手のライフを減らしたとき、自分はデッキから1枚ドローする。」：Lv2のこのスピリットのアタックで相手ライフを減らしたとき1枚ドローする。 | `triggered`（`trigger: "onLifeDealt"`, `levels: [2]`）：`draw`（`count: 1`） | 既存と同文 |

## CB08-020 サメヤミー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「手札/トラッシュにあるこのカードは、自分のカード名：「メズール」が召喚されたとき、1コスト支払って召喚できる。」：自分の「メズール」召喚時に手札またはトラッシュから1コスト支払って召喚できる。 | `freeSummonFromHandOnOwnSummoned`（`when: "spiritSummoned"`, `spiritName: "メズール"`, `zones: ["hand","trash"]`, `pay: { kind: "fixed", cost: 1 }`） | 既存と同文 |
| 2 | 「Lv1･Lv2『このスピリットの破壊時』 / 自分のデッキを上から3枚破棄できる。 / その後、自分のトラッシュにあるカード名：「セルメダル」3枚までを手札に戻す。」：破壊時に自分のデッキ上から3枚任意破棄し、その後自トラッシュの「セルメダル」3枚までを手札に戻す。 | `triggered`（`trigger: "onDestroy"`, `levels: [1,2]`）：`sequence`（`discard(from: "deck", side: "own", count: 3, optional: true)`, `moveCards(from: "trash", pick: { name: "セルメダル" }, dest: "hand", count: 3, upTo: true)`） | 既存と同文 |
| 3 | 「Lv2『このスピリットのアタック時』 / 疲労状態のコスト4以下の相手のスピリット1体を破壊する。」：Lv2アタック時に疲労状態のコスト4以下の相手スピリット1体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`destroy`（`filter: { rested: true, cost: { max: 4 } }`, `count: 1`） | 既存と同文 |

## CB08-021 バガモンバグスター

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「このカードがトラッシュにある間、自分のカード名：「ゲムデウスバグスター」の効果でカード名に「バグスター」/「パラド」/「ポッピー」を含むカードを ゲームから除外するとき、そのカードは2枚分としても扱う。」：トラッシュにある間、自分の「ゲムデウスバグスター」の効果による「バグスター」/「パラド」/「ポッピー」を含むカードのゲームからの除外において、このカード1枚を2枚分として扱える。 | `trashExcludeCountAs`（`sourceName: "ゲムデウスバグスター"`, `pick: { nameIncludes: ["バグスター","パラド","ポッピー"] }`, `countAs: 2`）— **不足部品 `FCB08-4`**（除外枚数2倍扱いの継続効果がない） | 既存と同文 |
| 2 | 「Lv1･Lv2･Lv3『相手によるこのスピリットの破壊時』 / 自分はデッキから1枚ドローする。」：相手による破壊時に1枚ドローする。 | `triggered`（`trigger: "onDestroy"`, `byOpponent: true`, `levels: [1,2,3]`）：`draw`（`count: 1`） | 既存と同文 |
| 3 | 「Lv2･Lv3『相手によるこのスピリットの破壊時』 / 自分はデッキから1枚ドローする。」：Lv2・3の相手による破壊時に1枚ドローする（#2とは別効果で同時発揮）。 | `triggered`（`trigger: "onDestroy"`, `byOpponent: true`, `levels: [2,3]`）：`draw`（`count: 1`） | 既存と同文 |

## CB08-022 メズール

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分のフィールドにカード名：「セルメダル」がある間、手札/トラッシュにあるこのカードをコスト3にする。」：自フィールドに「セルメダル」がある間、手札およびトラッシュにあるこのカードのコストを3にする（軽減シンボルによる軽減も可能）。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand","trash"]`, `setTo: 3`, `condition: { ownFieldMagics: { name: "セルメダル" } }`）— **不足部品 `FCB08-5`**（`costMod.condition` にフィールドマジック条件がない） | CB08-067 Q13625「はい、可能です。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中のカード名：「セルメダル」1枚と、系統：「冥主」を持つスピリットカード1枚を手札に加える。 / 残ったカードは破棄する。」：召喚時（任意）。デッキ上から3枚オープンし、「セルメダル」1枚と系統「冥主」スピリットカード1枚を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`, `optional: true`）：`sequence`（`revealOpen(count: 3)`, `moveCards(from: "revealed", picks: [{ pick: { name: "セルメダル" }, count: 1, dest: "hand" }, { pick: { cardType: "spirit", family: "冥主" }, count: 1, dest: "hand" }], restDest: "trash")`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のフィールドにあるカード名：「セルメダル」1枚を破棄することで、疲労状態の相手のスピリット1体を破壊する。」：アタック時に自フィールドの「セルメダル」1枚を破棄（任意コスト）することで、疲労状態の相手スピリット1体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`pay`（`cost: moveCards(from: "fieldMagic", pick: { name: "セルメダル" }, dest: "trash", count: 1)`, `then: destroy(filter: { rested: true }, count: 1)`） | 既存と同文 |

## CB08-023 ガメル

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分のフィールドにカード名：「セルメダル」がある間、手札/トラッシュにあるこのカードをコスト3にする。」：自フィールドに「セルメダル」がある間、手札およびトラッシュにあるこのカードのコストを3にする（軽減も可能）。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand","trash"]`, `setTo: 3`, `condition: { ownFieldMagics: { name: "セルメダル" } }`）— **不足部品 `FCB08-5`** | CB08-067 Q13625「はい、可能です。」 |
| 2 | 「Lv1･Lv2･Lv3 / 自分のカード名：「メズール」がいる間、このスピリットをBP+10000する。」：自フィールドに「メズール」がいる間、このスピリットをBP+10000する。 | `aura`（`levels: [1,2,3]`, `target: "self"`, `bp: 10000`, `condition: { ownFieldNameAtLeast: { nameIs: "メズール", count: 1 } }`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットのBP10000につき、このスピリットに紫のシンボル1つを追加する。」：アタック中、このスピリットのBP10000ごとに紫シンボルを1つ追加する。 | `addSymbol`（`levels: [2,3]`, `target: "self"`, `color: "purple"`, `per: { selfBpStep: 10000 }`, `condition: { selfAttacking: true }`） | 既存と同文 |

## CB08-024 カザリ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分のフィールドにカード名：「セルメダル」がある間、手札/トラッシュにあるこのカードをコスト3にする。」：自フィールドに「セルメダル」がある間、手札およびトラッシュにあるこのカードのコストを3にする（軽減も可能）。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand","trash"]`, `setTo: 3`, `condition: { ownFieldMagics: { name: "セルメダル" } }`）— **不足部品 `FCB08-5`** | CB08-067 Q13625「はい、可能です。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / このスピリット以外の自分のスピリット1体を破壊できる。 / この効果で破壊したとき、相手のスピリット1体を相手が破壊する。」：召喚時にこのスピリット以外の自スピリット1体を任意破壊し、破壊できたとき相手が自身のスピリット1体を選んで破壊する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`sequence`（`destroy(side: "own", filter: { excludeSelf: true }, count: 1, optional: true)`, `if(cond: { last: { destroyed: true } }, then: destroy(side: "opponent", chooser: "opponent", count: 1))`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のトラッシュにある系統：「冥主」を持つスピリットカード1枚を手札に戻せる。」：アタック時に自トラッシュの系統「冥主」スピリットカード1枚を任意で手札に戻す。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`moveCards`（`from: "trash"`, `pick: { cardType: "spirit", family: "冥主" }`, `dest: "hand"`, `count: 1`, `optional: true`） | 既存と同文 |

## CB08-025 プテラノドンヤミー（♂・♀）

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「手札/トラッシュにあるこのカードは、自分のカード名：「恐竜グリード」が召喚されたとき、1コスト支払って召喚できる。」：自分の「恐竜グリード」召喚時に手札またはトラッシュから1コスト支払って召喚できる。 | `freeSummonFromHandOnOwnSummoned`（`when: "spiritSummoned"`, `spiritName: "恐竜グリード"`, `zones: ["hand","trash"]`, `pay: { kind: "fixed", cost: 1 }`） | 既存と同文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの破壊時』 / 自分のデッキを上から3枚破棄できる。 / その後、自分のトラッシュにあるカード名：「セルメダル」3枚までを手札に戻す。」：破壊時に自分のデッキ上から3枚任意破棄し、その後自トラッシュの「セルメダル」3枚までを手札に戻す。 | `triggered`（`trigger: "onDestroy"`, `levels: [1,2,3]`）：`sequence`（`discard(from: "deck", side: "own", count: 3, optional: true)`, `moveCards(from: "trash", pick: { name: "セルメダル" }, dest: "hand", count: 3, upTo: true)`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / コア1個以下の相手のスピリット2体を破壊する。」：アタック時にコア1個以下の相手スピリット2体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`destroy`（`filter: { maxCores: 1 }`, `count: 2`） | 既存と同文 |

## CB08-026 ロブスターオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のトラッシュにあるカード名：「ロブスターオルフェノク」以外のカード名に「オルフェノク」/「ファイズ」/「カイザ」/「デルタ」を含むコスト7以下のスピリットカード1枚を、コストを支払わずに召喚できる。」：召喚時に自トラッシュの「ロブスターオルフェノク」以外の指定名含むコスト7以下スピリット1枚を任意で無償召喚する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`）：`moveCards`（`from: "trash"`, `pick: { cardType: "spirit", nameExcludes: "ロブスターオルフェノク", nameIncludes: ["オルフェノク","ファイズ","カイザ","デルタ"], cost: { max: 7 } }`, `dest: "summon"`, `pay: { kind: "free" }`, `optional: true`） | 既存と同文 |
| 2 | 「Lv2 / カード名に「オルフェノク」を含む自分のスピリットが相手の効果で破壊されたとき、自分はデッキから1枚ドローする。」：Lv2の間、「オルフェノク」を含む自スピリットが相手の効果で破壊されたとき1枚ドローする。 | `fieldEvent`（`event: "ownSpiritDestroyed"`, `byOpponentEffectOnly: true`, `levels: [2]`, `actorFilter: { nameContains: "オルフェノク" }`）：`draw`（`count: 1`） | 既存と同文 |

## CB08-027 スパイダーオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分の手札1枚を破棄することで、相手のスピリット1体のコア2個までを相手のリザーブに置く。 / この効果で系統：「魔影」を持つカードを破棄したとき、相手のスピリット1体のコア2個を相手のトラッシュに置く。」：召喚時に手札1枚を破棄（任意コスト）することで、相手スピリット1体のコア2個までを相手リザーブへ置く。破棄したカードが系統「魔影」を持っていたとき、さらに相手スピリット1体のコア2個を相手トラッシュに置く。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`pay`（`cost: discard(from: "hand", side: "own", count: 1)`, `then: sequence(removeCores(side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 2, upTo: true), if(cond: { lastPaid: { family: "魔影" } }, then: removeCores(side: "opponent", from: ["spirit"], to: "trash", target: "one", count: 2)))`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 疲労状態の相手のスピリット1体を破壊することで、自分はデッキから1枚ドローする。」：アタック時に疲労状態の相手スピリット1体を破壊（任意コスト）することで1枚ドローする。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`pay`（`cost: destroy(filter: { rested: true }, count: 1)`, `then: draw(1)`） | 既存と同文 |

## CB08-028 ウヴァ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分のフィールドにカード名：「セルメダル」がある間、手札/トラッシュにあるこのカードをコスト4にする。」：自フィールドに「セルメダル」がある間、手札およびトラッシュにあるこのカードのコストを4にする（軽減も可能）。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand","trash"]`, `setTo: 4`, `condition: { ownFieldMagics: { name: "セルメダル" } }`）— **不足部品 `FCB08-5`** | CB08-067 Q13625「はい、可能です。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分はデッキから2枚ドローする。」：召喚時に2枚ドローする。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`draw`（`count: 2`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリットのコア1個を相手のリザーブに置く。 / 自分のフィールドにあるカード名：「セルメダル」1枚につき、この効果でリザーブに置くコアを+1個する。」：アタック時に相手スピリットのコア「1＋自フィールドの『セルメダル』枚数」個を相手リザーブへ置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`removeCores`（`side: "opponent"`, `from: ["spirit"]`, `to: "reserve"`, `target: "spread"`, `count: 1`, `countCounter: { ownFieldMagics: { name: "セルメダル" } }`） | 既存と同文 |

## CB08-029 アンク（ロスト）

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】 / 相手のブレイヴ1つを破壊し、自分はデッキから1枚ドローする。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手のスピリット/ブレイヴ召喚時効果発揮後に発動。相手ブレイヴ1つを破壊して1枚ドローし、その後このカードを無償召喚する。 | `burst`（`event: "opponentSummonEffectResolved"`, `summonSourceTypes: ["spirit","brave"]`）：`sequence`（`destroy(kinds: ["brave"], count: 1)`, `draw(1)`, `settleDerived`, `summon(from: "burst", pay: { kind: "free" })`） | Q13551「→カードの効果　汎用編　バースト編　を参照」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のフィールドにあるカード名：「セルメダル」を好きなだけ破棄する。 / この効果で破棄したカード1枚につき、自分はデッキから1枚ドローする。」：召喚時に自フィールドの「セルメダル」を好きなだけ破棄し、破棄した枚数分ドローする。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`sequence`（`moveCards(from: "fieldMagic", pick: { name: "セルメダル" }, dest: "trash", count: "any")`, `draw(countCounter: "lastMovedCount")`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のフィールドにあるカード名：「セルメダル」1枚につき、コア3個以下の相手のスピリット1体を破壊する。」：アタック時に自フィールドの「セルメダル」1枚につきコア3個以下の相手スピリット1体を破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`destroy`（`filter: { maxCores: 3 }`, `countCounter: { ownFieldMagics: { name: "セルメダル" } }`） | 既存と同文 |

## CB08-030 恐竜グリード

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分のフィールドにカード名：「セルメダル」がある間、手札/トラッシュにあるこのカードをコスト5にする。」：自フィールドに「セルメダル」がある間、手札およびトラッシュにあるこのカードのコストを5にする（軽減も可能）。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand","trash"]`, `setTo: 5`, `condition: { ownFieldMagics: { name: "セルメダル" } }`）— **不足部品 `FCB08-5`** | CB08-067 Q13625「はい、可能です。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 相手のスピリットのコア2個を相手のリザーブに置ける。 / 自分のフィールドにあるカード名：「セルメダル」1枚につき、この効果でリザーブに置くコアを+2個する。」：召喚時（任意）。相手スピリットのコア「2＋自フィールドの『セルメダル』枚数×2」個を相手リザーブに置く。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`, `optional: true`）：`removeCores`（`side: "opponent"`, `from: ["spirit"]`, `to: "reserve"`, `target: "spread"`, `count: 2`, `plusPer: { ownFieldMagics: { name: "セルメダル" }, amount: 2 }`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のフィールドにあるカード名：「セルメダル」3枚を破棄することで、このスピリットのシンボルを紫のシンボル3つにする。」：アタック時に自フィールドの「セルメダル」3枚を破棄（任意コスト）することで、このアタック中（バトル終了まで）このスピリットのシンボルを紫3つにする。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`pay`（`cost: moveCards(from: "fieldMagic", pick: { name: "セルメダル" }, dest: "trash", count: 3)`, `then: timedEffect(duration: "battle", target: "self", content: [{ type: "setSymbols", symbols: ["purple","purple","purple"] }])`） | 既存と同文 |

## CB08-031 仮面ライダーキバ 飛翔態

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：紫＆コスト6以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュへ置き、紫かつコスト6以上の自スピリットに手札から《煌臨》する。 | `kourin`（`filter: { color: "purple", cost: { min: 6 } }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | Q13552「→カードの効果　汎用編 《煌臨》編　を参照」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨/アタック時』 / コア3個以上の相手のスピリット/アルティメット1体を破壊し、破壊したとき、自分のトラッシュにある系統：「仮面」を持つスピリットカード1枚を手札に戻せる。」：煌臨時またはアタック時にコア3個以上の相手スピリット/アルティメット1体を破壊し、破壊できたとき自トラッシュの系統「仮面」スピリットカード1枚を任意で手札に戻す。 | `triggered`（`trigger: ["onKourin","onAttack"]`, `levels: [1,2,3]`）：`sequence`（`destroy(filter: { kinds: ["spirit","ultimate"], minCores: 3 }, count: 1)`, `if(cond: { last: { destroyed: true } }, then: moveCards(from: "trash", pick: { cardType: "spirit", family: "仮面" }, dest: "hand", count: 1, optional: true))`） | 既存と同文 |
| 3 | 「Lv2･Lv3『自分のアタックステップ』 / カード名に「キバ」/「イクサ」を含む自分のスピリットすべてに紫シンボル1つを追加する。」：自分のアタックステップ中、「キバ」または「イクサ」を含む自スピリットすべてに紫シンボル1つを追加する。 | `addSymbol`（`levels: [2,3]`, `phaseTurn: { phase: "attack", turn: "own" }`, `filter: { nameContains: ["キバ","イクサ"] }`, `color: "purple"`, `count: 1`） | 既存と同文 |

## CB08-032 ゲムデウスクロノス

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：紫＆コスト6以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュで紫・コスト6以上の自スピリットに《煌臨》する。 | `kourin`（`filter: { color: "purple", cost: { min: 6 } }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | Q13553「→カードの効果　汎用編 《煌臨》編　を参照」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨時』 / 疲労状態の相手のスピリット1体を破壊する。 / この効果で破壊したスピリットの効果は発揮されず、そのコアすべては、リザーブではなくトラッシュに置かれる。」：煌臨時に疲労状態の相手スピリット1体を破壊し、その効果を発揮させず、載っていたコアすべてを相手トラッシュへ置く。 | `triggered`（`trigger: "onKourin"`, `levels: [1,2,3]`）：`destroy`（`filter: { rested: true }`, `count: 1`, `suppressEffects: true`, `coresTo: "trash"`） | 既存と同文 |
| 3 | 「Lv2･Lv3 / このスピリットが相手によってフィールドを離れるとき、自分の手札にあるカード名：「超ゲムデウス」1枚を、このスピリットに《煌臨》することで、同じ状態でフィールドに残る。」：相手による破壊または手札・手元・デッキ戻しでフィールドを離れるとき（消滅時はLv1コア不足で残れないため不可）、手札の「超ゲムデウス」1枚をこのスピリットに《煌臨》することで同じ状態でフィールドに残る。 | `reviveOnDestroy`（`levels: [2,3]`, `scope: "self"`, `when: { byOpponent: true }`, `alsoOnReturn: "leave"`, `cost: { kourinStack: { pick: { name: "超ゲムデウス" } } }`, `revived: { keepState: true }`） | Q13554「このスピリットが、相手の効果やBP比べで破壊されトラッシュに置かれるときと、フィールドから手札や手元、デッキに戻るときです。消滅したときは、このスピリットにLv1コスト以上のコアがなく同じ状態でフィールドに残れないため、このスピリットに《煌臨》させることもできません。」 |

## CB08-033 超ゲムデウス

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：「クロノス」/「ゲムデウス」》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュで「クロノス」または「ゲムデウス」を含む自スピリットに《煌臨》する。 | `kourin`（`filter: { nameContains: ["クロノス","ゲムデウス"] }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | Q13555「→カードの効果　汎用編 《煌臨》編　を参照」 |
| 2 | 「【煌臨中】 / Lv1･Lv2･Lv3 / このスピリットは、コスト1の相手のスピリット以外の相手の効果を受けない。 / さらに、コスト1の相手のスピリットがアタックしたとき、このスピリットのコア2個を自分のリザーブに置く。」：煌臨中の間、コスト1の相手スピリット以外の相手の効果をすべて受けない。さらにコスト1の相手スピリットがアタックしたとき、このスピリットのコア2個を自分のリザーブに置く。 | `constraint`（`levels: [1,2,3]`, `whileKourin: true`, `constraint: { type: "immuneToOpponentEffects", exceptSourceFilter: { kinds: ["spirit"], cost: { in: [1] } } }`）＋ `fieldEvent`（`event: "opponentSpiritAttacked"`, `whileKourin: true`, `actorFilter: { cost: { in: [1] } }`, `action: removeCores(side: "own", from: ["spirit"], target: "self", count: 2, to: "reserve")`）— **不足部品 `FCB08-6`**（`immuneToOpponentEffects` に例外発生源フィルタがない） | 既存と同文 |
| 3 | 「Lv2･Lv3『自分のアタックステップ』 / カード名に「クロノス」/「バグスター」/「パラド」/「ポッピー」を含む自分のスピリットすべてに紫のシンボル1つを追加する。」：自分のアタックステップ中、指定名を含む自スピリットすべてに紫シンボル1つを追加する。 | `addSymbol`（`levels: [2,3]`, `phaseTurn: { phase: "attack", turn: "own" }`, `filter: { nameContains: ["クロノス","バグスター","パラド","ポッピー"] }`, `color: "purple"`, `count: 1`） | 既存と同文 |

## CB08-034 仮面ライダーマッドローグ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「〔重複不可〕手札/トラッシュにあるこのカードは、自分のスピリットの「エボル」が召喚されたか、手札から入れ替わったとき、コストを支払わずに召喚できる。」：自分のスピリットの「エボル」が召喚された時点、または手札から入れ替わった時点で既に手札/トラッシュにあったこのカードを重複不可で無償召喚できる（召喚時効果でトラッシュに落ちた場合は不可）。 | `freeSummonFromHand` 拡張（`zones: ["hand","trash"]`, `events: ["ownSpiritSummoned","ownSpiritSwappedFromHand"]`, `filter: { nameContains: "エボル" }`, `pay: { kind: "free" }`, `uniqueByName: true`）— **不足部品 `FCB08-7`**（自スピリット手札入れ替え誘発＋`uniqueByName`） | Q13556「紫/白のスピリットです。」 / Q13557「はい、手札やトラッシュにあるときも2色のカードになります。」 / Q29242「いいえ、できません。スピリットが召喚された時点で、このカードがトラッシュになければこの効果は発揮できません。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分はデッキから2枚ドローする。」：召喚時に2枚ドローする。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`draw`（`count: 2`） | 既存と同文 |
| 3 | 「Lv2･Lv3『自分のアタックステップ』 / このスピリットか、自分のスピリットの「エボル」がアタックしている間、相手は、相手のスピリット1体を破壊しなければブロックできない。」：自分のアタックステップ中、このスピリットまたは「エボル」を含む自スピリットがアタックしている間、相手はブロックするスピリット以外の自分のスピリット1体を同時に破壊しなければブロックできない（【超装甲：紫】持ちでのブロックでも破壊が必要で、破壊できる対象がなければブロック不可。「ブロックされない」効果ではない）。 | `constraintGrant`（`levels: [2,3]`, `phaseTurn: { phase: "attack", turn: "own" }`, `target: { selfOr: { nameContains: "エボル" } }`, `constraint: { type: "blockDestroyOwnSpirit", count: 1 }`） | Q13558「はい、その通りです。それによりブロックは成立してブロック時に発揮する効果と、破壊したスピリットの破壊時に発揮する効果が同時に発揮します。」 / Q13559「いいえ、できません。ブロックするスピリット以外に破壊するスピリット1体を選ばなくてはいけません。」 / Q13560「いいえ、相手は、相手のスピリット1体を破壊しなければブロックできません。」 / Q13561「相手のスピリットすべては、このスピリットのLv2・Lv3効果では破壊できないため、このスピリットをブロックすることができません。」 / Q13562「いいえ、このスピリットは「ブロックされない」効果を持つスピリットではありません。」 |

## CB08-035 エボルト（怪人態）

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[紫][紫][紫]】 / (この効果は手札から使用できる) / 相手のスピリット/アルティメット1体のコア3個を相手のリザーブに置く。 / この効果発揮後、このカードを破棄するか、カード名に「エボル」を含む自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：手札からコスト6（紫3軽減）でフラッシュ使用。相手スピリット/アルティメット1体のコア3個を相手リザーブへ置く→破棄または「エボル」を含む自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 6, reduction: ["purple","purple","purple"] }`）：`change`（`then: removeCores(side: "opponent", from: ["spirit"], filter: { kinds: ["spirit","ultimate"] }, target: "one", count: 3, to: "reserve")`, `swap: { filter: { nameContains: "エボル" }, state: "refreshed" }`） | Q13563「紫/白のスピリットです。」 / Q13564「はい、手札やトラッシュにあるときも2色のカードになります。」 / Q13565「→カードの効果　汎用編　【チェンジ】編　を参照」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリットが消滅/破壊されたとき、自分は相手の手札1枚を内容を見ないで破棄する。」：このスピリットのアタック中、相手スピリットが消滅または破壊されたとき、相手の手札1枚をランダム（内容を見ずに）破棄する。 | `fieldEvent`（`event: "opponentSpiritDestroyed"`, `alsoOnVanish: true`, `levels: [2,3]`, `condition: { selfAttacking: true }`）：`discard`（`from: "hand"`, `side: "opponent"`, `count: 1`, `random: true`） | 既存と同文 |

## CB08-036 仮面ライダースナイプ シューティングゲーマー レベル1

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3 / このスピリットをカード名に「ゲーマー」を含むカードの【チェンジ】で入れ替えるとき、相手のスピリット1体を手札に戻す。 / カード名に「スナイプ」を含むカードの【チェンジ】で入れ替えるとき、かわりに、相手のスピリット/アルティメット1体をデッキの下に戻す。」：「ゲーマー」を含むカードの【チェンジ】解決で入れ替え対象にこのスピリットを指定したとき、手札に戻る前に割り込んで発揮する。「スナイプ」を含む【チェンジ】ならかわりに相手スピリット/アルティメット1体をデッキの下へ、それ以外の「ゲーマー」【チェンジ】なら相手スピリット1体を手札へ戻す。 | `onSelfChangeSwapTarget`（`levels: [1,2,3]`, `changeCardFilter: { nameIncludes: "ゲーマー" }`, `action: if(cond: { changeCard: { nameIncludes: "スナイプ" } }, then: return(filter: { kinds: ["spirit","ultimate"] }, to: "deckBottom", count: 1), else: return(to: "hand", count: 1))`）— **不足部品 `FCB08-8`**（【チェンジ】入れ替え対象指定時の割り込み誘発がない） | Q13566「カード名に「ゲーマー」を含むカードの【チェンジ】の効果を解決していて、入れ替える対象に、このスピリットを指定したとき、このスピリットを手札に戻す前に割り込んで発揮します。」 |
| 2 | 「Lv3 / フラッシュ『このスピリットのアタック時』 / このスピリットのコア4個を自分のトラッシュに置くことで、相手のスピリット1体をデッキの下に戻す。」：Lv3アタック中のフラッシュタイミングで、このスピリットのコア4個を自トラッシュに置くことで相手スピリット1体をデッキの下に戻す。 | `activated`（`timing: "flashBattle"`, `condition: { selfAttacking: true }`, `levels: [3]`）：`pay`（`cost: removeCores(side: "own", from: ["spirit"], target: "self", count: 4, to: "trash")`, `then: return(to: "deckBottom", count: 1)`） | 既存と同文 |

## CB08-037 仮面ライダーブレイブ クエストゲーマー レベル1

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2 / このスピリットをカード名に「ゲーマー」を含むカードの【チェンジ】で入れ替えるとき、ボイドからコア1個を自分のトラッシュに置く。 / カード名に「ブレイブ」を含むカードの【チェンジ】で入れ替えるとき、かわりに、ボイドからコア2個を自分のトラッシュに置く。」：「ゲーマー」を含むカードの【チェンジ】解決で入れ替え対象にこのスピリ��トを指定したとき、手札に戻る前に割り込んで発揮する。「ブレイブ」を含む【チェンジ】ならかわりにボイドから2個、それ以外なら1個を自トラッシュに置く。 | `onSelfChangeSwapTarget`（`levels: [1,2]`, `changeCardFilter: { nameIncludes: "ゲーマー" }`, `action: if(cond: { changeCard: { nameIncludes: "ブレイブ" } }, then: placeCores(from: "void", to: "trash", count: 2), else: placeCores(from: "void", to: "trash", count: 1))`）— **不足部品 `FCB08-8`** | Q13567「カード名に「ゲーマー」を含むカードの【チェンジ】の効果を解決していて、入れ替える対象に、このスピリットを指定したとき、このスピリットを手札に戻す前に割り込んで発揮します。」 |
| 2 | 「Lv2『このスピリットのアタック/ブロック時』 / BP3000以下の相手のスピリット1体を手札に戻す。 / または、カード名に「バグスター」/「ゲムデウス」を含む相手のスピリット1体を手札に戻す。」：Lv2アタックまたはブロック時に二者択一（BP3000以下の相手スピリット1体／「バグスター」または「ゲムデウス」を含む相手スピリット1体を手札に戻す）。 | `triggered`（`trigger: ["onAttack","onBlock"]`, `levels: [2]`）：`chooseActionMode`（`modes: [return(filter: { maxBp: 3000 }, to: "hand", count: 1), return(filter: { nameContains: ["バグスター","ゲムデウス"] }, to: "hand", count: 1)]`） | 既存と同文 |

## CB08-038 仮面ライダーレーザー バイクゲーマー レベル1

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『相手によるこのスピリットの破壊時』 / 相手のスピリット1体を手札に戻す。」：相手による破壊時に相手スピリット1体を手札に戻す。 | `triggered`（`trigger: "onDestroy"`, `byOpponent: true`, `levels: [1,2]`）：`return`（`to: "hand"`, `count: 1`） | 既存と同文 |
| 2 | 「Lv2 / カード名に「ゲーマー」を含む自分のスピリットすべてをBP+2000する。」：Lv2の間、「ゲーマー」を含む自スピリットすべてをBP+2000する。 | `aura`（`levels: [2]`, `filter: { nameContains: "ゲーマー" }`, `bp: 2000`） | 既存と同文 |

## CB08-039 仮面ライダーエグゼイド ダブルアクションゲーマー レベルX

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中のカード名に「ゲーマー」を含むスピリットカード1枚を手札に加える。 / 残ったカードは破棄する。」：召喚時（任意）。デッキ上から3枚オープンし、「ゲーマー」を含むスピリットカード1枚を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`, `optional: true`）：`sequence`（`revealOpen(count: 3)`, `moveCards(from: "revealed", pick: { cardType: "spirit", nameIncludes: "ゲーマー" }, count: 1, dest: "hand", restDest: "trash")`） | 既存と同文 |
| 2 | 「Lv1･Lv2 / フラッシュ『自分のアタックステップ』 / このスピリットを手札に戻すことで、自分の手札/トラッシュにあるカード名：「仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX L」と「仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX R」1枚ずつを、コストを支払わずに召喚する。」：自分のアタックステップのフラッシュタイミングで、LとRの2枚を両方1枚ずつ召喚できるときに限り（片方のみでは発揮不可）、このスピリットを手札に戻すことで手札/トラッシュからLとRを1枚ずつ無償召喚する。 | `activated`（`timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `levels: [1,2]`）：`pay`（`cost: return(target: "self", to: "hand")`, `then: moveCards(from: "hand", alsoFrom: "trash", picks: [{ pick: { name: "仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX L" }, count: 1 }, { pick: { name: "仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX R" }, count: 1 }], requireAllPicks: true, dest: "summon", pay: { kind: "free" })`）— **不足部品 `FCB08-9`**（`moveCards` の複数枠すべて召喚可能であることの事前検証 `requireAllPicks` がない） | Q13568「いいえ、この効果は「仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX L」と「仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX R」を1枚ずつ召喚できなければ発揮できません。」 |

## CB08-040 仮面ライダーポッピー ときめきクライシスゲーマー レベルX

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のトラッシュにあるカード名：「仮面ライダーポッピー ときめきクライシスゲーマー レベルX」以外のカード名に「ゲーマー」/「バグスター」を含むスピリットカード1枚と、カード名に「檀黎斗」を含むネクサスカード1枚を手札に戻す。」：召喚時に自トラッシュから同名以外の「ゲーマー」/「バグスター」を含むスピリットカード1枚と、「檀黎斗」を含むネクサスカード1枚を手札に戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`）：`moveCards`（`from: "trash"`, `picks: [{ pick: { cardType: "spirit", nameExcludes: "仮面ライダーポッピー ときめきクライシスゲーマー レベルX", nameIncludes: ["ゲーマー","バグスター"] }, count: 1 }, { pick: { cardType: "nexus", nameIncludes: "檀黎斗" }, count: 1 }]`, `dest: "hand"`） | 既存と同文 |
| 2 | 「Lv2 / カード名に「ゲーマー」/「バグスター」を含む自分のスピリットすべては、相手のネクサスの効果を受けない。」：Lv2の間、「ゲーマー」/「バグスター」を含む自スピリットすべてに相手ネクサス効果耐性を与える。 | `constraintGrant`（`levels: [2]`, `filter: { nameContains: ["ゲーマー","バグスター"] }`, `constraint: { type: "immuneToOpponentEffects", fromKinds: ["nexus"] }`） | 既存と同文 |

## CB08-041 仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX R

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『お互いのアタックステップ』 / 自分がカード名に「ゲーマー」を含むカードを《煌臨》するとき、自分のスピリットすべてをコスト7にできる。」：お互いのアタックステップ中、自分が「ゲーマー」を含むカードを《煌臨》するとき、自スピリットすべてのコストを7として扱える（任意）。 | `kourinTargetCostAs`（`levels: [1,2,3]`, `target: "ownAll"`, `cost: { set: 7 }`, `kourinCardFilter: { nameIncludes: "ゲーマー" }`, `phaseTurn: { phase: "attack", turn: "both" }`） | 既存と同文 |
| 2 | 「Lv2･Lv3 / カード名に「ゲーマー」を含む自分のスピリットすべてに“【超装甲：赤/緑】このスピリットは、相手の赤/緑のスピリット/アルティメット/ネクサス/マジックの効果を受けない”を与える。」：Lv2・3の間、「ゲーマー」を含む自スピリットすべてに【超装甲：赤/緑】を付与する。 | `grantKeyword`（`levels: [2,3]`, `filter: { nameContains: "ゲーマー" }`, `keyword: "超装甲"`, `colors: ["red","green"]`） | Q13569「→カードの効果　汎用編　【超装甲】編　を参照」 |

## CB08-042 仮面ライダーエグゼイド ダブルアクションゲーマー レベルXX L

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『お互いのアタックステップ』 / 自分がカード名に「ゲーマー」を含むカードを《煌臨》するとき、自分のスピリットすべてをコスト7にできる。」：お互いのアタックステップ中、自分が「ゲーマー」を含むカードを《煌臨》するとき、自スピリットすべてのコストを7として扱える（任意）。 | `kourinTargetCostAs`（`levels: [1,2,3]`, `target: "ownAll"`, `cost: { set: 7 }`, `kourinCardFilter: { nameIncludes: "ゲーマー" }`, `phaseTurn: { phase: "attack", turn: "both" }`） | 既存と同文 |
| 2 | 「Lv2･Lv3 / カード名に「ゲーマー」を含む自分のスピリットすべてに“【超装甲：紫/白】このスピリットは、相手の紫/白のスピリット/アルティメット/ネクサス/マジックの効果を受けない”を与える。」：Lv2・3の間、「ゲーマー」を含む自スピリットすべてに【超装甲：紫/白】を付与する。 | `grantKeyword`（`levels: [2,3]`, `filter: { nameContains: "ゲーマー" }`, `keyword: "超装甲"`, `colors: ["purple","white"]`） | Q13570「→カードの効果　汎用編　【超装甲】編　を参照」 |

## CB08-043 仮面ライダーブレイブ レガシーゲーマー レベル100

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：白＆コスト4以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュで白・コスト4以上の自スピリットに《煌臨》する。 | `kourin`（`filter: { color: "white", cost: { min: 4 } }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | Q13571「→カードの効果　汎用編 《煌臨》編　を参照」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚/煌臨時』 / 相手のスピリット1体を手札に戻す。 / さらに、カード名に「ゲーマー」を含むスピリットに《煌臨》していたとき、ボイドからコア1個を自分のライフに置く。」：召喚時または煌臨時に相手スピリット1体を手札に戻し、さらに「ゲーマー」を含むスピリットに《煌臨》していたならボイドからコア1個を自ライフに置く。 | `triggered`（`trigger: ["onSummon","onKourin"]`, `levels: [1,2,3]`）：`sequence`（`return(to: "hand", count: 1)`, `if(cond: { kourinOriginMatches: { nameContains: "ゲーマー" } }, then: placeCores(from: "void", to: "life", count: 1))`） | 既存と同文 |
| 3 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / ターンに1回、相手のスピリット1体を手札に戻し、このスピリットは回復できる。」：Lv2・3アタック中のフラッシュタイミングでターン1回、相手スピリット1体を手札に戻し、このスピリットを任意回復する。 | `activated`（`timing: "flashBattle"`, `condition: { selfAttacking: true }`, `levels: [2,3]`, `oncePerTurn: true`）：`sequence`（`return(to: "hand", count: 1)`, `refresh(target: "self", optional: true)`） | 既存と同文 |

## CB08-044 仮面ライダーゲンム アクションゲーマー レベル1

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 2コスト支払うことで、自分のデッキを上から3枚オープンする。 / その中のカード名に「檀黎斗」を含むネクサスカード1枚を手札に加える。 / 残ったカードは破棄する。」：召喚時に2コスト支払う（任意コスト）ことでデッキ上から3枚オープンし、「檀黎斗」を含むネクサスカード1枚を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`pay`（`cost: { cores: 2 }`, `then: sequence(revealOpen(count: 3), moveCards(from: "revealed", pick: { cardType: "nexus", nameIncludes: "檀黎斗" }, count: 1, dest: "hand", restDest: "trash"))`） | Q13572「紫/白のスピリットです。」 / Q13573「はい、手札やトラッシュにあるときも2色のカードになります。」 |
| 2 | 「Lv2･Lv3 / このスピリットのシンボルは紫/神としても扱う。」：Lv2・3の間、このスピリットのシンボルを本来の白に加え紫および神シンボルとしても扱う。 | `colorAs` 拡張（`levels: [2,3]`, `alsoSymbols: ["purple", "god"]`）— **不足部品 `FCB08-10`**（`colorAs` に神シンボル扱いがない） | 既存と同文 |

## CB08-045 仮面ライダーゲンム ゴッドマキシマムゲーマー レベルビリオン

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《檀黎斗神煌臨：紫/白＆コスト5以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くか、カード名に「檀黎斗」を含む自分の創界神ネクサスのコア1個をスピリットに置くことで、対象の自分のスピリットに手札から重ねる。」：新キーワード《檀黎斗神煌臨》。お互いのアタックステップのフラッシュで、自分のソウルコアをトラッシュに置くか、「檀黎斗」を含む自創界神ネクサスのコア1個を自分のスピリットに置くことで、紫/白かつコスト5以上の自スピリットに手札から重ねる。《煌臨》としては扱うが、《神煌臨》としては扱わない。 | `kourin` 新キーワード `《檀黎斗神煌臨》`（`filter: { color: ["purple","white"], cost: { min: 5 } }`, `window: { phase: "attack", turn: "both", timing: "flash" }`, `altCost: { grandwalkerCoreToSpirit: { nameIncludes: "檀黎斗", count: 1 } }`, `countsAsKourin: true`, `countsAsGodKourin: false`）— **不足部品 `FCB08-11`**（新キーワード《檀黎斗神煌臨》） | Q13574「紫/白のスピリットです。」 / Q13575「はい、手札やトラッシュにあるときも2色のカードになります。」 / Q13576「はい、扱います。ただし、《檀黎斗神煌臨》は《神煌臨》としては扱いません。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨/アタック時』 / 相手のスピリット1体をデッキの下に戻し、戻したとき、このバトルの間、このスピリットに紫シンボル1つを追加する。」：煌臨時またはアタック時に相手スピリット1体をデッキの下へ戻し、戻せたときこのバトルの間このスピリットに紫シンボル1つを追加する。 | `triggered`（`trigger: ["onKourin","onAttack"]`, `levels: [1,2,3]`）：`sequence`（`return(to: "deckBottom", count: 1)`, `if(cond: { last: { moved: true } }, then: timedEffect(duration: "battle", target: "self", content: [{ type: "addSymbol", color: "purple", count: 1 }]))`） | 既存と同文 |
| 3 | 「Lv2･Lv3 / フラッシュ『自分のアタックステップ』 / 自分の手札/トラッシュにあるカード名に「ゲーマー」を含むスピリットカード1枚を、2コスト支払って召喚できる。」：Lv2・3の自分のアタックステップのフラッシュタイミングで、手札またはトラッシュの「ゲーマー」を含むスピリットカード1枚を2コスト支払って召喚できる。 | `activated`（`timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `levels: [2,3]`）：`moveCards`（`from: "hand"`, `alsoFrom: "trash"`, `pick: { cardType: "spirit", nameIncludes: "ゲーマー" }`, `dest: "summon"`, `pay: { kind: "fixed", cost: 2 }`, `optional: true`） | 既存と同文 |

## CB08-046 仮面ライダーギャレン

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分の手札にある系統：「四道」を持つスピリットカード1枚を手元に置ける。 / そうしたとき、自分はデッキから1枚ドローする。」：召喚時に手札の系統：「四道」スピリットカード1枚を任意でオープンして手元に置き、置いたとき1枚ドローする。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`sequence`（`moveCards(from: "hand", pick: { cardType: "spirit", family: "四道" }, dest: "tegamoto", count: 1, optional: true)`, `if(cond: { last: { moved: true } }, then: draw(count: 1))`） | 既存と同文 |
| 2 | 「Lv2･Lv3『お互いのアタックステップ』 / 自分のスピリットの「ブレイド」がバトルしている間、このスピリットは、相手のスピリットの効果を受けない。」：お互いのアタックステップで、カード名に「ブレイド」を含む自分のスピリットがアタックまたはブロックしてバトルしている間、このスピリットは相手のスピリットの効果を受けない。 | `constraint`（`levels: [2,3]`, `phaseTurn: { phase: "attack", turn: "both" }`, `condition: { ownInBattleMatches: { nameContains: "ブレイド" } }`, `constraint: { type: "immuneToOpponentEffects", fromKinds: ["spirit"] }`）— **不足部品 `FCB08-12`** | 既存 `AuraCondition` には `ownAttackerMatches` のみ |
| 3 | 「Lv3『このスピリットのアタック時』 / このターンの間、相手のスピリット1体をBP-10000し、BP0になったとき破壊する。」：Lv3アタック時にターン中相手スピリット1体をBP-10000し、この効果でBP0になったとき破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [3]`）：`sequence`（`bpMinus(amount: -10000, count: 1, onlyRecordNewlyZero: true)`, `destroy(filter: { lastBpBuffTarget: true, maxBp: 0 })`） | 既存と同文 |

## CB08-047 仮面ライダーブレイド

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中の系統：「四道」を持つカード1枚を手札に加える。 / 残ったカードは破棄する。」：召喚時に任意でデッキ上3枚をオープンし、その中の系統：「四道」カード1枚を手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`, `optional: true`）：`sequence`（`revealOpen(count: 3)`, `moveCards(from: "revealed", pick: { family: "四道" }, dest: "hand", count: 1, restDest: "trash")`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / このターンの間、相手のスピリット1体をBP-4000し、BP0になったとき破壊する。」：Lv2・3アタック時にターン中相手スピリット1体をBP-4000し、BP0になったとき破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`sequence`（`bpMinus(amount: -4000, count: 1, onlyRecordNewlyZero: true)`, `destroy(filter: { lastBpBuffTarget: true, maxBp: 0 })`） | 既存と同文 |

## CB08-048 仮面ライダーカリス

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「相手の効果で自分のライフが減るとき、手札/手元にあるこのカードを破棄することで、自分のライフは減らない。」：相手の効果で自分のライフが減るとき、手札または手元のこのカードを破棄することで、そのときのライフ減少を防ぐ（その後、別の効果ではライフを減らされる）。 | `beforeOwnLifeDamagedFromHand`（`source: "opponentEffect"`, `alsoFrom: "tegamoto"`, `cost: "discardSelf"`, `prevent: true`）＋ `tegamotoLifeDamageGuard` | Q13577「いいえ、違います。この効果を使ったときライフが減らないだけで、その後、別の効果ではライフを減らされます。」 |
| 2 | 「Lv1･Lv2･Lv3 / 自分の手札から使用した【チェンジ】のカードを破棄せずに、オープンして手元に置ける。」：自分の手札から使用した【チェンジ】のカードを解決後に破棄するかわりに、任意でオープンして手元に置ける。 | `changeDiscardToTegamoto`（`levels: [1,2,3]`, `fromHandOnly: true`, `optional: true`）— **不足部品 `FCB08-13`** | 既存 `change` に破棄先の手元置換なし（足りない部品 `FCB08-13`） |

## CB08-049 オウルハードスマッシュ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から5枚オープンできる。 / その中のカード名に「グリス」/「ハードスマッシュ」を含むスピリットカードすべてを手札に加える。 / 残ったカードは好きな順番でデッキの下に戻す。」：召喚時に任意でデッキ上5枚をオープンし、「グリス」または「ハードスマッシュ」を含むスピリットカードすべてを手札に加え、残りを好きな順番でデッキ下へ戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`, `optional: true`）：`sequence`（`revealOpen(count: 5)`, `moveCards(from: "revealed", pick: { cardType: "spirit", nameIncludes: ["グリス","ハードスマッシュ"] }, dest: "hand", all: true, restDest: "deckBottom")`） | 既存と同文 |
| 2 | 「Lv2『お互いのアタックステップ開始時』 / このターンの間、カード名の異なる、カード名に「グリス」/「ハードスマッシュ」を含む自分のスピリット1体につき、相手のスピリットすべてをBP-1000する。」：お互いのアタックステップ開始時に、このターンの間、カード名の異なる「グリス」/「ハードスマッシュ」を含む自スピリットの種類数×1000だけ相手スピリットすべてをBPマイナスする（BP0破壊なし、ターン中も枚数変動に追随する）。 | `step`（`step: "attack"`, `turn: "both"`, `levels: [2]`）：`timedEffect`（`duration: "turn"`, `target: { side: "opponent", all: true }`, `content: [{ type: "bp", amount: -1000, per: { distinctNames: true, side: "own", filter: { nameContains: ["グリス","ハードスマッシュ"] } }, dynamic: true }]`） | Q13578「いいえ、破壊されません。また、この効果でBP0になったスピリットは、その後で他のBP-の効果を受けても、BP0になったときの効果は発揮しません。」 / Q13579「はい、変わります。お互いのアタックステップの間、条件に含まれるスピリットの数が変わるたびに、変化します。」 |

## CB08-050 仮面ライダーレンゲル

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「【バースト：相手による自分のスピリット破壊後】 / 自分の手元/トラッシュにある系統：「仮面」と「四道」を持つスピリットカードをコスト合計6まで、コストを支払わずに好きなだけ召喚する。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手による自スピリット破壊後に発動し、手元またはトラッシュの系統：「仮面」かつ「四道」のスピリットカードをコスト合計6まで好きなだけ無償召喚し、その後自身を無償召喚する。 | `burst`（`event: "ownSpiritDestroyed"`）：`sequence`（`moveCards(from: "tegamoto", alsoFrom: "trash", pick: { cardType: "spirit", familyAll: ["仮面","四道"] }, dest: "summon", budget: { by: "cost", amount: 6 }, pay: { kind: "free" })`, `settleDerived`, `summon(from: "burst", pay: { kind: "free" })`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / Lv2の相手のスピリット1体を手札に戻すことで、このスピリットは回復する。」：Lv2・3アタック時にLv2の相手スピリット1体を手札に戻すことでこのスピリットを回復する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`pay`（`cost: return(to: "hand", filter: { level: [2] }, count: 1)`, `then: refresh(target: "self")`） | 既存と同文 |

## CB08-051 仮面ライダーブレイド ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分の手札にある系統：「四道」を持つスピリットカード1枚を手元に置ける。 / そうしたとき、自分はデッキから1枚ドローする。」：召喚時に手札の系統：「四道」スピリットカード1枚を任意で手元に置き、置いたとき1枚ドローする。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`sequence`（`moveCards(from: "hand", pick: { cardType: "spirit", family: "四道" }, dest: "tegamoto", count: 1, optional: true)`, `if(cond: { last: { moved: true } }, then: draw(count: 1))`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分の手元にある系統：「四道」を持つスピリットカードに書かれた『このスピリットのアタック時』を含む効果1つを、Lvを無視してこのスピリットの効果として発揮できる。」：Lv2・3アタック時に、手元の系統：「四道」スピリットカードが持つ『このスピリットのアタック時』を含む効果（複合タイミングやフラッシュ『アタック時』も含む）1つをLv無視でこのスピリットの効果として発揮できる。【煌臨中】等の状態条件はこのスピリット側で満たす必要があり、色耐性は黄として判定され、発揮後に参照元が手元から離れても無効にならない。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`fireLastMovedTrigger` 拡張（`BorrowedEffectAction`：`source: { zone: "tegamoto", pick: { cardType: "spirit", family: "四道" } }`, `trigger: "onAttack"`, `matchCompound: true`, `includeFlashAttack: true`, `asOwner: "self"`, `optional: true`）— **不足部品 `FCB08-14`** | Q13582「はい、発揮できます。」 / Q13583「はい、Lvを無視するので、発揮できます。」 / Q13584「いいえ、発揮できません。Lvは無視できますが、【煌臨中】や《封印中》、【合体中】といった条件は、このスピリットが満たしていないと発揮できません。」 / Q13585「いいえ、このスピリットの効果として発揮するので、【超装甲：紫】では防がれません。【超装甲：黄】では防がれます。」 / Q13586「いいえ、無効にはなりません。この効果はすでに、このスピリットが発揮している効果であり、効果を参照したスピリットカードの状態は関係なくなります。」 / Q13587「はい、発揮できます。その場合、フラッシュタイミングで何回でもその効果を発揮できます。」 |

## CB08-052 仮面ライダーギャレン ジャックフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[黄][黄][黄]】 / (この効果は手札から使用できる) / 相手のスピリット1体を指定する。 / このターンの間、そのスピリットはアタック/ブロックできない。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト5（黄黄黄）を支払い、相手スピリット1体をターン中アタック・ブロック不可にし、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 5, reduction: ["yellow","yellow","yellow"] }`）：`change`（`then: timedEffect(duration: "turn", target: { side: "opponent", count: 1 }, content: [{ type: "cantAttack" }, { type: "cantBlock" }])`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / このターンの間、相手のスピリット1体をBP-8000する。 / この効果でBP0になったスピリットを破壊する。」：Lv2・3アタック時にターン中相手スピリット1体をBP-8000し、この効果でBP0になったスピリットを破壊する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`sequence`（`bpMinus(amount: -8000, count: 1, onlyRecordNewlyZero: true)`, `destroy(filter: { lastBpBuffTarget: true, maxBp: 0 })`） | 既存と同文 |

## CB08-053 仮面ライダーブレイド ジャックフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[黄][黄][黄]】 / (この効果は手札から使用できる) / このターンの間、相手のスピリット1体をBP-10000する。 / この効果でBP0になったスピリットを破壊し、そのスピリットに書かれた『このスピリットの召喚時』効果1つを、このカードの【チェンジ】の効果として発揮できる。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト5（黄黄黄）を支払い、相手スピリット1体をターン中BP-10000してBP0になったら破壊し、破壊できたときのみそのスピリットの『このスピリットの召喚時』を含む効果1つをこのカードの【チェンジ】効果として任意で発揮する（黄の効果扱い・召喚時バースト不可・「このスピリット」対象は対象なし・《封印中》等は自分側で判定）。その後、破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 5, reduction: ["yellow","yellow","yellow"] }`）：`change`（`then: sequence(bpMinus(amount: -10000, count: 1, onlyRecordNewlyZero: true), destroy(filter: { lastBpBuffTarget: true, maxBp: 0 }), if(cond: { last: { destroyed: true } }, then: fireLastMovedTrigger(source: "lastDestroyed", trigger: "onSummon", matchCompound: true, asOwner: "changeCard", optional: true)))`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`）— **不足部品 `FCB08-14`** | Q13590「はい、発揮できます。」 / Q13591「いいえ、発揮できません。ただし、自分が《封印中》なら相手が《封印中》でなくても発揮できます。」 / Q13592「いいえ、このカードの効果として発揮するので、【超装甲：紫】では防がれません。【超装甲：黄】では防がれます。」 / Q13593「いいえ、その効果は召喚時効果ではなく、このカードの【チェンジ】として発揮しているので、発動できません。」 / Q13594「このカードの【チェンジ】として発揮しているので、このスピリットを対象にする効果は対象がいないことになります。」 / Q13595「いいえ、発揮できません。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / Lv2/Lv3の相手のスピリットすべてはブロックできない。」：Lv2・3アタック時にこのバトルの間、Lv2・Lv3の相手スピリットすべてをブロック不可にする。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`timedEffect`（`duration: "battle"`, `target: { side: "opponent", filter: { level: [2,3] }, all: true }`, `content: [{ type: "cantBlock" }]`） | 既存と同文 |

## CB08-054 仮面ライダーブレイド ジャックフォーム ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト3[黄][黄]】 / (この効果は手札から使用できる) / このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト3（黄黄）を支払い、破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 3, reduction: ["yellow","yellow"] }`）：`change`（`then: noop`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のトラッシュにある系統：「四道」を持つカード1枚をオープンして手元に置く。」：Lv2・3アタック時に自トラッシュの系統：「四道」カード1枚をオープンして手元に置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`moveCards`（`from: "trash"`, `pick: { family: "四道" }`, `dest: "tegamoto"`, `count: 1`） | 既存と同文 |

## CB08-055 仮面ライダーワイルドカリス

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[黄][黄]】 / (この効果は手札から使用できる) / このターンの間、相手のスピリットすべての効果を発揮させない。 / この効果発揮後、このカードを破棄するか、系統：「四道」を持つコスト3/4/6/8の自分のスピリットと回復状態で入れ替える。」：フラッシュで手札からコスト5（黄黄）を支払い、このターンの間フィールドにいる相手スピリットすべての効果を発揮させなくする（カードからの効果やブレイヴの効果は止まらないが、バースト等で召喚された時点でスピリットの効果は止まる）。その後、破棄するか系統：「四道」かつコスト3/4/6/8の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 5, reduction: ["yellow","yellow"] }`）：`change`（`then: timedEffect(duration: "turn", target: { side: "opponent", all: true }, content: [{ type: "suppressEffects" }])`, `swap: { filter: { family: "四道", cost: { in: [3,4,6,8] } }, state: "refreshed" }`） | Q13599「いいえ、「相手のスピリットすべての効果は発揮されない」効果は、フィールドにいるスピリットだけが対象なので、スピリットカードから発揮する効果は発揮できます。」 / Q13600「コストを支払わずに召喚しますが、召喚した時点で、このスピリットの【チェンジ】によって効果が発揮できなくなるので、「その後」以降の効果は発揮できず、アタックステップを終了することもできません。」 / Q13601「はい、スピリット状態でも直接合体でもブレイヴの効果なので発揮します。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / ターンに1回、ボイドからコア1個を自分のライフに置く。」：Lv2・3アタック時にターン1回、ボイドからコア1個を自ライフに置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`, `oncePerTurn: true`）：`placeCores`（`from: "void"`, `to: "life"`, `count: 1`） | 既存と同文 |

## CB08-056 仮面ライダーレンゲル ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[黄][黄][黄]】 / (この効果は手札から使用できる) / 自分のトラッシュにある系統：「仮面」と「四道」を持つスピリットカード1枚を、コストを支払わずに召喚する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。」：フラッシュで手札からコスト5（黄黄黄）を支払い、自トラッシュの系統：「仮面」かつ「四道」のスピリットカード1枚を無償召喚し、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 5, reduction: ["yellow","yellow","yellow"] }`）：`change`（`then: moveCards(from: "trash", pick: { cardType: "spirit", familyAll: ["仮面","四道"] }, dest: "summon", count: 1, pay: { kind: "free" })`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分の手元にある系統：「四道」を持つカード1枚を破棄することで、このバトルの間、このスピリットはブロックされない。」：Lv2・3アタック時に手元の系統：「四道」カード1枚を破棄することで、このバトルの間ブロックされない。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`pay`（`cost: moveCards(from: "tegamoto", pick: { family: "四道" }, dest: "trash", count: 1)`, `then: timedEffect(duration: "battle", target: "self", content: [{ type: "unblockable" }])`） | 既存と同文 |

## CB08-057 仮面ライダーオーズ タトバ コンボ ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から2枚オープンできる。 / その中のカード名に「オーズ」/「アンク」/「バース」を含むカードすべてを手札に加える。 / 残ったカードは好きな順番でデッキの下に戻す。」：召喚時に任意でデッキ上2枚をオープンし、「オーズ」/「アンク」/「バース」を含むカードすべてを手札に加え、残りを好きな順番でデッキ下へ戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`, `optional: true`）：`sequence`（`revealOpen(count: 2)`, `moveCards(from: "revealed", pick: { nameIncludes: ["オーズ","アンク","バース"] }, dest: "hand", all: true, restDest: "deckBottom")`） | 既存と同文 |
| 2 | 「Lv2 / カード名に「オーズ」/「アンク」/「バース」を含む自分のスピリットが相手の効果で破壊されたとき、自分の手札1枚を破棄することで、そのスピリット1体を疲労状態でフィールドに残す。」：Lv2の間、「オーズ」/「アンク」/「バース」を含む自スピリットが相手の効果で破壊されたとき、手札1枚を破棄することでそのスピリット1体を疲労状態で残せる。 | `reviveOnDestroy`（`levels: [2]`, `scope: "own"`, `filter: { nameContains: ["オーズ","アンク","バース"] }`, `when: { byOpponentEffect: true }`, `cost: { discardHand: 1 }`, `revived: { rested: true }`） | 既存と同文 |

## CB08-058 仮面ライダーバース

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から5枚オープンできる。 / その中のカード名に「バース」/「セルメダル」を含むカードすべてを手札に加える。 / 残ったカードは好きな順番でデッキの下に戻す。」：召喚時に任意でデッキ上5枚をオープンし、「バース」/「セルメダル」を含むカードすべてを手札に加え、残りを好きな順番でデッキ下へ戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2]`, `optional: true`）：`sequence`（`revealOpen(count: 5)`, `moveCards(from: "revealed", pick: { nameIncludes: ["バース","セルメダル"] }, dest: "hand", all: true, restDest: "deckBottom")`） | 既存と同文 |
| 2 | 「Lv2 / ターンに1回、自分のフィールドにカード名：「セルメダル」が置かれたとき、自分のトラッシュのコア1個をこのスピリットに置く。」：Lv2の間ターンに1回、自フィールドに「セルメダル」が置かれたとき、自トラッシュのコア1個をこのスピリットに置く。 | `fieldEvent`（`event: "ownFieldMagicPlaced"`, `placedMagicPick: { name: "セルメダル" }`, `levels: [2]`, `oncePerTurn: true`）：`placeCores`（`from: "trash"`, `to: "self"`, `count: 1`） | 既存と同文 |

## CB08-059 スタッグハードスマッシュ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2 / このスピリットはコスト6以下の相手の効果で破壊されない。」：Lv1・2の間、コスト6以下の相手の効果による破壊耐性を持つ。 | `immunityGrant`（`levels: [1,2]`, `against: "destroy"`, `by: "opponent"`, `sourceMaxCost: 6`） | 既存と同文 |
| 2 | 「Lv2 / カード名に「グリス」/「ハードスマッシュ」を含む自分のスピリットすべてを、そのスピリットが持つ最高Lvとして扱う。」：Lv2の間、「グリス」/「ハードスマッシュ」を含む自スピリットすべてを最高Lv扱いとする。 | `aura`（`levels: [2]`, `filter: { nameContains: ["グリス","ハードスマッシュ"] }`, `treatAsMaxLevel: true`） | 既存と同文 |

## CB08-060 仮面ライダーオーズ シャウタ コンボ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[青][青]】 / (この効果は手札から使用できる) / 自分はデッキから2枚ドローする。 / その後、自分は手札1枚を破棄する。 / この効果はターンに1回しか使えない。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト4（青青）を支払い、2枚ドローして手札1枚を破棄し（同名ターン1回制限）、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 4, reduction: ["blue","blue"] }`, `oncePerTurn: true`, `onceScope: "name"`）：`change`（`then: sequence(draw(count: 2), discard(from: "hand", side: "own", count: 1))`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`）— **不足部品 `FCB08-15`** | 既存 `handActivated` に `oncePerTurn` / `onceScope` なし |
| 2 | 「Lv2 / 相手のトラッシュにあるカードすべては、この効果以外の一切の効果を受けず、その効果を使えない。」：Lv2の間、相手トラッシュのカードすべては一切の効果を受けず、その効果を使えない。 | `globalConstraint`（`levels: [2]`, `constraint: { type: "trashFrozen", opponentOnly: true }`） | 既存と同文 |

## CB08-061 仮面ライダーオーズ ガタキリバ コンボ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「このカードはデッキに何枚でも入れることができる。」：デッキ構築時の3枚制限を受けず何枚でも入れられ、フィールドにも何体でも召喚できる。 | `deckRule`（`rule: "anyCopies"`） | Q13606「はい、公式・公認大会でもこのカードは何枚でもデッキに入れられます。」 / Q13607「はい、何体でも召喚できます。」 |
| 2 | 「フラッシュ： / 【チェンジ：コスト3[青][青]】 / (この効果は手札から使用できる) / このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト3（青青）を支払い、破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 3, reduction: ["blue","blue"] }`）：`change`（`then: noop`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |
| 3 | 「Lv2『このスピリットのアタック時』 / 自分の手札にあるカード名：「仮面ライダーオーズ ガタキリバ コンボ」を好きなだけ召喚できる。」：Lv2アタック時に手札の「仮面ライダーオーズ ガタキリバ コンボ」を（コストを支払って）好きなだけ召喚できる。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`moveCards`（`from: "hand"`, `pick: { name: "仮面ライダーオーズ ガタキリバ コンボ" }`, `dest: "summon"`, `count: "any"`, `optional: true`） | 既存と同文 |

## CB08-062 仮面ライダーオーズ ラトラーター コンボ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[青][青][青]】 / (この効果は手札から使用できる) / コスト4以下の相手のスピリット2体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト4（青青青）を支払い、コスト4以下の相手スピリット2体を破壊し、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 4, reduction: ["blue","blue","blue"] }`）：`change`（`then: destroy(filter: { cost: { max: 4 } }, count: 2)`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |
| 2 | 「Lv2『このスピリットのアタック時』 / コスト1つを指定できる。 / このターンの間、相手は、指定したコストのバースト効果を発揮できない。」：Lv2アタック時に任意でコスト1つを指定し、このターンの間相手は指定したコストのバースト効果を発揮できない（発動自体は可能で『発動後』も発揮するが、バースト効果全体が発揮不可、複数回発揮で複数コストを同時指定可）。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`declare`（`what: "cost"`, `optional: true`, `then: timedEffect(duration: "turn", target: "opponentPlayer", content: [{ type: "forbidBurstEffect", cost: "declared" }])`） | Q13610「いいえ、発動条件を満たしていれば発動自体はできます。しかし、発動したバーストがこのスピリットのLv2効果で指定されているコストだった場合、効果は発揮できません。」 / Q13611「はい、発揮します。」 / Q13612「いいえ、できません。バースト効果に書かれているすべての効果が発揮できません。マジックの場合、メイン/フラッシュ効果を発揮するためのコストを支払うこともできません。」 / Q13613「はい、両方効果を発揮できません。」 |

## CB08-063 仮面ライダーオーズ サゴーゾ コンボ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[青][青][青]】 / (この効果は手札から使用できる) / ブレイヴのコストを無視して、コスト7以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト6（青青青）を支払い、ブレイヴコスト無視でコスト7以下の相手スピリット1体を破壊し、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 6, reduction: ["blue","blue","blue"] }`）：`change`（`then: destroy(filter: { costIgnoringBraves: { max: 7 } }, count: 1)`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |

## CB08-064 バース・デイ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「トラッシュにあるこのカードは、自分のフィールドにカード名：「セルメダル」が置かれたとき、手札に戻せる。 / この効果はターンに1回しか使えない。」：トラッシュにあるとき、自フィールドに「セルメダル」が置かれたら任意で手札に戻せる。トラッシュに複数枚あってもターンに1回（同名1枚）しか使えない。 | `trashReturnOnFieldMagicPlaced`（`placedMagicPick: { name: "セルメダル" }`, `oncePerTurnByName: true`, `optional: true`）— **不足部品 `FCB08-16`** | Q13616「はい、このカードがトラッシュに何枚あっても、この効果はターンに1回しか使えないため、1枚しか手札に戻せません。」 |
| 2 | 「【バースト：相手による自分のスピリット消滅/破壊後】 / ブレイヴのコストを無視して、コスト6以下の相手のスピリット/アルティメット2体を破壊する。 / または、自分のフィールドにあるカード名：「セルメダル」6枚を破棄することで、ブレイヴのコストを無視して、コスト9以下の相手のスピリット/アルティメットすべてを破壊する。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手による自スピリット消滅・破壊後に発動し、二者択一（ブレイヴコスト無視でコスト6以下の相手スピリット/アルティメット2体破壊／自フィールドの「セルメダル」6枚を破棄してブレイヴコスト無視でコスト9以下の相手スピリット/アルティメットすべて破壊）のあと、自身を無償召喚する。 | `burst`（`event: "ownSpiritDestroyed"`, `alsoOnVanishByOpponent: true`）：`sequence`（`chooseActionMode(modes: [destroy(filter: { kinds: ["spirit","ultimate"], costIgnoringBraves: { max: 6 } }, count: 2), pay(cost: moveCards(from: "fieldMagic", pick: { name: "セルメダル" }, dest: "trash", count: 6), then: destroy(filter: { kinds: ["spirit","ultimate"], costIgnoringBraves: { max: 9 } }, all: true))])`, `settleDerived`, `summon(from: "burst", pay: { kind: "free" })`） | 既存と同文 |

## CB08-065 仮面ライダーオーズ タジャドル コンボ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト3[青]】 / (この効果は手札から使用できる) / 自分のトラッシュにあるカード名：「アンク」1枚を召喚する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト3（青）を支払い、自トラッシュの「アンク」1枚を（コストを支払って）召喚し、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 3, reduction: ["blue"] }`）：`change`（`then: moveCards(from: "trash", pick: { name: "アンク" }, dest: "summon", count: 1)`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 最もコストの低い相手のスピリット1体を指定してアタックできる。 / そうしたとき、ブロックされたこのスピリットは回復する。」：Lv2・3アタック時に、ブロック不可や効果を受けないスピリットを除いて最もコストの低い相手スピリット1体（疲労状態でも可）を指定アタックでき、指定したときブロックされたこのスピリットは回復する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`directAttack`（`constraint: { type: "canDirectAttack", targetLowestCost: true }`, `optional: true`, `then: timedEffect(duration: "battle", target: "self", content: [{ type: "onBlocked", action: refresh(target: "self") }])`）— **不足部品 `FCB08-17`** | Q13618「はい、指定してアタックできます。」 / Q13619「ブロックできないスピリットや効果を受けないスピリットを除いて、最もコストの低いスピリットの中から1体を指定します。」 |

## CB08-066 仮面ライダーオーズ タトバ コンボ（真のオーズ）

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：「オーズ」》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、「オーズ」を含む自スピリットに手札から重ねる。 | `kourin`（`filter: { nameContains: "オーズ" }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | 既存と同文 |
| 2 | 「Lv1･Lv2『このスピリットの煌臨/アタック時』 / コスト6以下の相手のスピリット/アルティメットすべてを破壊する。 / この効果で破壊したスピリット/アルティメット1体につき、ボイドからコア1個をこのスピリットに置く。 / このターンのエンドステップにこのスピリットを破壊する。」：煌臨時またはアタック時にコスト6以下の相手スピリット/アルティメットすべてを破壊し、破壊した数だけボイドからこのスピリットにコアを置き、このターンのエンドステップにこのスピリットを破壊する予約を付ける（エンドステップ時にLv2なら自身の耐性で破壊されないが、煌臨や入れ替えで別スピリットになっていれば破壊される）。 | `triggered`（`trigger: ["onKourin","onAttack"]`, `levels: [1,2]`）：`sequence`（`destroy(filter: { kinds: ["spirit","ultimate"], cost: { max: 6 } }, all: true)`, `placeCores(from: "void", to: "self", countCounter: "lastDestroyedCount")`, `timedEffect(duration: "turn", target: "self", content: [{ type: "atEndStep", action: destroy(target: "self") }])`） | Q13621「はい、破壊されません。」 / Q13622「はい、破壊されます。ただし、アルティメットになっていたら、破壊されません。」 |
| 3 | 「Lv2 / このスピリットは効果で破壊されない。」：Lv2の間、効果による破壊耐性を持つ。 | `immunityGrant`（`levels: [2]`, `against: "destroy"`, `by: "any"`） | 既存と同文 |

## CB08-067 アンク グリード態

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分のフィールドにカード名：「セルメダル」がある間、手札/トラッシュにあるこのカードをコスト5にする。」：自フィールドに「セルメダル」がある間、手札またはトラッシュにあるこのカードのコストを5にする（さらに軽減シンボルで減らせる）。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand","trash"]`, `setTo: 5`, `condition: { ownFieldMagics: { name: "セルメダル" } }`）— **不足部品 `FCB08-5`** | Q13625「はい、可能です。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / コスト合計8まで相手のスピリット/アルティメットを好きなだけ破壊する。 / この効果で破壊したとき、自分はデッキから2枚ドローする。」：召喚時にコスト合計8まで相手スピリット/アルティメットを好きなだけ破壊し、破壊できたとき2枚ドローする。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`sequence`（`destroy(filter: { kinds: ["spirit","ultimate"] }, budget: { by: "cost", amount: 8 })`, `if(cond: { last: { destroyed: true } }, then: draw(count: 2))`） | 既存と同文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のリザーブの[ソウルコア]以外のコア1個を自分のライフに置く。 / その後、自分のライフが4以上のとき、相手のスピリット/アルティメット1体のコア2個を相手のリザーブに置く。」：Lv2・3アタック時に自リザーブの非ソウルコア1個を自ライフに置き、その後自ライフが4以上なら相手スピリット/アルティメット1体のコア2個を相手リザーブに置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`sequence`（`placeCores(from: "reserve", to: "life", count: 1, soulCore: { exclude: true })`, `if(cond: { ownLifeAtLeast: 4 }, then: removeCores(side: "opponent", from: ["spirit"], filter: { kinds: ["spirit","ultimate"] }, target: "one", count: 2, to: "reserve"))`） | 既存と同文 |

## CB08-068 仮面ライダービルド トライアルフォーム（ラビットドラゴン）

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[赤][赤][青][青]】 / (この効果は手札から使用できる) / コスト8以上の相手のスピリット1体を破壊する。 / この効果で破壊したとき、ボイドからコア2個を自分のリザーブに置く。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト6（赤赤青青）を支払い、コスト8以上の相手スピリット1体を破壊し、破壊したときボイドからコア2個を自リザーブに置き、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 6, reduction: ["red","red","blue","blue"] }`）：`change`（`then: sequence(destroy(filter: { cost: { min: 8 } }, count: 1), if(cond: { last: { destroyed: true } }, then: placeCores(from: "void", to: "reserve", count: 2)))`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`） | 既存と同文 |
| 2 | 「Lv2『このスピリットのアタック時』 / 相手は、相手のリザーブのコア2個を相手のトラッシュに置かなければブロックできない。」：Lv2アタック時に、相手プレイヤーへ「ブロック時に相手リザーブから2個を相手トラッシュに置く」条件を課す（超装甲持ちやアルティメットでのブロック時も必要、リザーブ不足ならブロック不可、「ブロックされない」効果扱いではない）。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）：`timedEffect`（`duration: "battle"`, `target: "self"`, `content: [{ type: "blockToll", coresFromReserveToTrash: 2 }]`） | Q13629「はい、ブロックできません。」 / Q13630「はい、この効果はプレイヤーを対象にしている効果なので置かなければいけません。」 / Q13631「はい、その通りです。この効果はアルティメットでブロックする場合も発揮します。」 / Q13632「いいえ、このスピリットは「ブロックされない」効果を持つスピリットではありません。」 |

## CB08-069 魔皇剣ザンバットソード

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「トラッシュにあるこのカードは、コスト6以上の自分のスピリットが手札から入れ替わったとき、1コスト支払って召喚できる。」：トラッシュにあるとき、コスト6以上の自スピリットが手札から入れ替わったら、任意で1コスト支払って召喚できる。 | `freeSummonFromHand`（`zones: ["trash"]`, `event: "ownSpiritSwappedFromHand"`, `filter: { cost: { min: 6 } }`, `pay: { kind: "fixed", cost: 1 }`, `optional: true`）— **不足部品 `FCB08-7`** | 既存 `freeSummonFromHand` に手札入れ替え誘発なし |
| 2 | 「合体条件：カード名に「キバ」を含む」：カード名に「キバ」を含む自分のスピリットに合体できる。 | `braveCondition`（`{ nameContains: "キバ" }`） | 既存と同文 |
| 3 | 「【合体中】 / フラッシュ『このスピリットのアタック時』 / 自分のデッキを上から3枚 ゲームから除外することで、このスピリットをBP+3000する。」：合体中アタック時のフラッシュで、自デッキ上3枚をゲームから除外することでこのスピリットをBP+3000する（期間表記なしのため同構造の既存カード `BS13-060` に合わせ `duration: "battle"`・`whileEntry: true`。除外カードはお互いいつでも確認可能）。 | `activated`（`whileCombined: true`, `timing: "flashBattle"`, `condition: { selfAttacking: true }`）：`pay`（`cost: moveCards(from: "deckTop", dest: "excluded", count: 3)`, `then: timedEffect(duration: "battle", whileEntry: true, target: "self", content: [{ type: "bp", amount: 3000 }])`） | 既存 `BS13-060`（期間表記なしの【合体時】『アタック時』BP+と同文、`duration: "battle"`） / Q21020「デッキ、手札、フィールド、トラッシュにある他のカードと混ざらないように、それ以外の場所に置いてください。」 / Q21021「はい、お互いいつでも確認できます。」 |
| 4 | 「【合体中】『このスピリットのアタック時』 / このスピリットが相手のスピリット/アルティメットを破壊したバトルの終了時、相手のライフのコア1個を相手のリザーブに置く。」：合体中アタック時に、このスピリットが相手スピリット/アルティメットを破壊したバトルの終了時に相手ライフ1個を相手リザーブに置く予約を付ける。 | `triggered`（`trigger: "onAttack"`, `whileCombined: true`）：`timedEffect`（`duration: "battle"`, `target: "self"`, `content: [{ type: "atBattleEndIfDestroyedOpponent", action: lifeCrush(count: 1, dest: "reserve") }]`） | 既存と同文 |

## CB08-070 醒剣ブレイラウザー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「合体条件：仮面＆四道」：系統：「仮面」と「四道」の両方を持つ自分のスピリットに合体できる。 | `braveCondition`（`{ familyAll: ["仮面", "四道"] }`） | 既存と同文 |
| 2 | 「【合体中】 / 自分の【チェンジ】で入れ替えるとき、このブレイヴをコスト0にする。」：合体中、自分の【チェンジ】で入れ替えるときのコスト参照でこのブレイヴのコストを0にする。 | `globalConstraint`（`whileCombined: true`, `constraint: { type: "changeSwapBraveCostZero" }`） | 既存と同文 |
| 3 | 「【合体中】『このスピリットのアタック時』 / このターンの間、相手のスピリット1体をBP-5000する。 / この効果でBP0になったスピリットを破壊する。 / この効果で破壊したスピリットに書かれた『このスピリットのアタック時』を含む効果1つを、Lvを無視してこのスピリットの効果として発揮できる。」：合体中アタック時にターン中相手スピリット1体をBP-5000し、BP0になったら破壊し、破壊したスピリットの『このスピリットのアタック時』を含む効果1つをLv無視でこの合体スピリットの効果として任意で発揮できる（【煌臨中】等は合体スピリット側で満たす必要があり、色耐性は合体スピリットの色で判定、発揮後に参照元が非公開領域へ移っても無効にならない）。 | `triggered`（`trigger: "onAttack"`, `whileCombined: true`）：`sequence`（`bpMinus(amount: -5000, count: 1, onlyRecordNewlyZero: true)`, `destroy(filter: { lastBpBuffTarget: true, maxBp: 0 })`, `if(cond: { last: { destroyed: true } }, then: fireLastMovedTrigger(source: "lastDestroyed", trigger: "onAttack", matchCompound: true, includeFlashAttack: true, asOwner: "self", optional: true))`）— **不足部品 `FCB08-14`** | Q21022「はい、発揮できます。」 / Q21023「はい、Lvを無視するので、発揮できます。」 / Q21024「いいえ、発揮できません。Lvは無視できますが、【煌臨中】や《封印中》、【合体中】といった条件は、合体したスピリットが満たしていないと発揮できません。」 / Q21025「いいえ、この合体スピリットの効果として発揮するので、【超装甲：紫】では防がれません。【超装甲：黄】では防がれます。」 / Q21026「いいえ、無効にはなりません。この効果はすでに、このスピリットが発揮している効果であり、効果を参照したスピリットカードの状態は関係なくなります。」 |

## CB08-071 アンク

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1『このブレイヴの召喚時』 / 自分のデッキを上から2枚オープンできる。 / その中のカード名に「オーズ」/「アンク」/「セルメダル」を含むカードすべてを手札に加える。 / 残ったカードは破棄する。」：召喚時に任意でデッキ上2枚をオープンし、「オーズ」/「アンク」/「セルメダル」を含むカードすべてを手札に加え、残りを破棄する。 | `triggered`（`trigger: "onSummon"`, `levels: [1]`, `optional: true`）：`sequence`（`revealOpen(count: 2)`, `moveCards(from: "revealed", pick: { nameIncludes: ["オーズ","アンク","セルメダル"] }, dest: "hand", all: true, restDest: "trash")`） | 既存と同文 |
| 2 | 「合体条件：カード名に「オーズ」/「アンク」を含む」：カード名に「オーズ」または「アンク」を含む自分のスピリットに合体できる。 | `braveCondition`（`{ nameContains: ["オーズ", "アンク"] }`） | 既存と同文 |
| 3 | 「【合体中】 / 自分の【チェンジ】で入れ替えるとき、このブレイヴをコスト0にする。」：合体中、自分の【チェンジ】で入れ替えるときのコスト参照でこのブレイヴのコストを0にする。 | `globalConstraint`（`whileCombined: true`, `constraint: { type: "changeSwapBraveCostZero" }`） | 既存と同文 |
| 4 | 「【合体中】『このスピリットのアタック時』 / このスピリットを最高Lvとして扱う。」：合体中アタック時（バトル中）、このスピリットを最高Lv扱いとする。 | `triggered`（`trigger: "onAttack"`, `whileCombined: true`）：`timedEffect`（`duration: "battle"`, `target: "self"`, `content: [{ type: "treatAsMaxLevel" }]`） | 既存と同文 |

## CB08-072 タイムマジーン ビークルモード

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2『自分のドローステップ』 / ドローの枚数を+1枚する。 / ドロー後、自分は手札1枚を破棄する。」：自分のドローステップのドロー枚数を+1枚し、ドロー後に手札1枚を破棄する（複数枚あるときは合計枚数を先にドローしてから合計枚数を同時破棄する）。 | `drawStepBonus`（`levels: [1,2]`, `bonus: 1`, `discardAfter: { count: 1 }`）— **不足部品 `FCB08-18`** | Q23792「いいえ、先に3枚ドローしてから、2枚を選んで破棄します。」 |
| 2 | 「Lv2『お互いのアタックステップ』 / コア1個以上のこのネクサスは、カード名に「ジオウ」/「ゲイツ」/「ウォズ」を含むカードの【チェンジ】で入れ替えられる。」：Lv2のお互いのアタックステップで、コア1個以上のこのネクサスを「ジオウ」/「ゲイツ」/「ウォズ」を含むカードの【チェンジ】の入れ替え対象にできる。 | `allowChangeSwapAsNexus`（`levels: [2]`, `phaseTurn: { phase: "attack", turn: "both" }`, `minCores: 1`, `changeCardFilter: { nameIncludes: ["ジオウ","ゲイツ","ウォズ"] }`）— **不足部品 `FCB08-19`** | Q23793「はい、入れ替えられます。」 |

## CB08-073 欲望の館

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2 / フラッシュ『お互いのアタックステップ』 / このネクサスを疲労させることで、自分の手札/トラッシュにあるカード名に「ウヴァ」/「カザリ」/「メズール」/「ガメル」/「アンク」/「恐竜グリード」を含むカード1枚を召喚する。 / この効果はターンに1回しか使えない。」：お互いのアタックステップのフラッシュでターン1回、このネクサスを疲労させることで手札またはトラッシュの指定名カード1枚を（コストを支払って）召喚する。 | `activated`（`timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `levels: [1,2]`, `oncePerTurn: true`）：`pay`（`cost: exhaust(target: "self")`, `then: moveCards(from: "hand", alsoFrom: "trash", pick: { nameIncludes: ["ウヴァ","カザリ","メズール","ガメル","アンク","恐竜グリード"] }, dest: "summon", count: 1)`） | Q23795「はい、その通りです。」 |
| 2 | 「Lv2 / 系統：「冥主」を持つ自分のスピリットが相手のスピリットを消滅/破壊したとき、自分はデッキから1枚ドローする。」：Lv2の間、系統：「冥主」の自スピリットが相手スピリットを消滅または破壊したとき1枚ドローする。 | `fieldEvent`（`event: "opponentSpiritDestroyed"`, `alsoOnVanish: true`, `actorFilter: { family: "冥主" }`, `levels: [2]`）：`draw`（`count: 1`） | 既存と同文 |

## CB08-074 BOARD

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2 / 自分の手元にある系統：「仮面」と「四道」を持つカードは、手元からでも【チェンジ】/《煌臨》できる。」：手元の系統：「仮面」かつ「四道」を持つカードについて、手元からの【チェンジ】および《煌臨》を許可する。 | `tegamotoChangeAndKourinGrant`（`levels: [1,2]`, `pick: { familyAll: ["仮面","四道"] }`）— **不足部品 `FCB08-20`** | 既存に手元からの【チェンジ】/《煌臨》許可なし |
| 2 | 「Lv2 / バトルしている自分のスピリットは、そのスピリット以外の回復状態の自分のスピリットがいる間、BP+4000される。」：Lv2の間、バトル中の自スピリットは自身以外の回復状態の自スピリットがいる間BP+4000される。 | `aura`（`levels: [2]`, `filter: { inBattle: true }`, `condition: { otherOwnRefreshedSpirit: true }`, `bp: 4000`）— **不足部品 `FCB08-20`** | 既存 `AuraCondition` に「バトル中以外の回復自スピリット存在」なし |

## CB08-075 ライドベンダー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「Lv1･Lv2 / フラッシュ： / 自分のフィールドにあるカード名：「セルメダル」1枚を破棄することで、相手のバースト1つの内容を見る。」：フラッシュで自フィールドの「セルメダル」1枚を破棄することで、相手のセット中バースト1つの内容を確認し裏向きに戻す。 | `activated`（`timing: "flash"`, `levels: [1,2]`）：`pay`（`cost: moveCards(from: "fieldMagic", pick: { name: "セルメダル" }, dest: "trash", count: 1)`, `then: peekOpponentBurst`） | Q23796「内容を確認したら、裏向きにしてセットしてあるバーストに戻します。」 |
| 2 | 「Lv2 / フラッシュ『自分のアタックステップ』 / 自分のフィールドにあるカード名：「セルメダル」1枚を破棄することで、このターンの間、カード名に「オーズ」/「バース」を含む自分のスピリット1体に青のシンボル1つを追加する。 / この効果はターンに1回しか使えない。」：Lv2の自アタックステップのフラッシュでターン1回、自フィールドの「セルメダル」1枚を破棄することで、このターンの間「オーズ」/「バース」を含む自スピリット1体に青シンボル1つを追加する（ターン中に条件を満たさなくなれば無効、再び満たせば有効）。 | `activated`（`timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `levels: [2]`, `oncePerTurn: true`）：`pay`（`cost: moveCards(from: "fieldMagic", pick: { name: "セルメダル" }, dest: "trash", count: 1)`, `then: timedEffect(duration: "turn", target: { side: "own", filter: { nameContains: ["オーズ","バース"] }, count: 1 }, targetCondition: { nameContains: ["オーズ","バース"] }, content: [{ type: "addSymbol", color: "blue", count: 1 }])`） | Q23797「はい、無効になります。そのターンの間に、再び、《煌臨》や【チェンジ】などで、条件を満たすようになれば、効果はまた有効になります。」 |

## CB08-076 タイムブレーク

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「自分の効果でデッキからオープンされたか、トラッシュにあるこのカードは、系統：「仮面」を持つスピリットカードとしても扱う。」：自分の効果でデッキからオープンされたとき、またはトラッシュにあるとき、系統：「仮面」を持つスピリットカードとしても扱う（ただし本来マジックのため召喚は不可）。 | `revealedAs`（`ownEffectOnly: true`, `alsoInTrash: true`, `cardType: "spirit"`, `family: "仮面"`, `cannotSummon: true`）— **不足部品 `FCB08-21`** | Q26287「いいえ、本来はマジックカードなので、召喚することはできません。」 |
| 2 | 「フラッシュ： / BP6000以下の相手のスピリット/アルティメット1体を破壊する。 / カード名に「ジオウ」を含む自分のスピリットがアタックしているとき、この「BP破壊効果」の上限を+(そのスピリット1体のBP)する。」：フラッシュでBP6000以下の相手スピリット/アルティメット1体を破壊する。「ジオウ」を含む自スピリットがアタック中なら、BP上限にそのスピリットの現在BPを加算する。 | `magic`（`timing: "flash"`）：`destroy`（`filter: { kinds: ["spirit","ultimate"], maxBp: 6000, maxBpPer: { counter: { ownAttackerBp: { nameContains: "ジオウ" } }, amount: 1 } }`, `count: 1`）— **不足部品 `FCB08-21`** | Q26288「はい、その通りです。」 |

## CB08-077 セルメダル

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「このカードはデッキに何枚でも入れることができる。」：デッキに何枚でも入れられる。 | `deckRule`（`rule: "anyCopies"`） | Q26291「はい、公式・公認大会でもこのカードは何枚でもデッキに入れられます。」 |
| 2 | 「メイン： / このカードを自分のフィールドに置く。 / その後、系統：「冥主」を持つ自分のスピリットか、カード名に「オーズ」/「バース」を含む自分のスピリットのコア1個をトラッシュに置くことで、自分はデッキから1枚ドローする。」：メインでこのカードを自フィールドに置き（何枚でも置けて再使用不可）、その後系統：「冥主」または「オーズ」/「バース」を含む自スピリットのコア1個を自トラッシュに置くことで1枚ドローする。 | `magic`（`timing: "main"`）：`sequence`（`redirectUsedMagic(to: "fieldMagic")`, `pay(cost: removeCores(side: "own", from: ["spirit"], to: "trash", target: "one", count: 1, filter: { anyOf: [{ family: "冥主" }, { nameContains: ["オーズ","バース"] }] }), then: draw(count: 1))`）— **不足部品 `FCB08-22`** | Q26292「はい、何枚でも置くことができます。」 / Q26293「いいえ、発揮できません。」 |
| 3 | 「フラッシュ： / このカードを自分のフィールドに置く。 / その後、このターンの間、スピリット1体をBP+2000する。」：フラッシュでこのカードを自フィールドに置き、その後ターン中スピリット1体をBP+2000する。 | `magic`（`timing: "flash"`）：`sequence`（`redirectUsedMagic(to: "fieldMagic")`, `timedEffect(duration: "turn", target: { side: "both", count: 1 }, content: [{ type: "bp", amount: 2000 }])`）— **不足部品 `FCB08-22`** | Q26292「はい、何枚でも置くことができます。」 / Q26293「いいえ、発揮できません。」 |

## CB08-078 ライトニングブラスト

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「カード名に「ブレイド」を含む自分のスピリットがアタックしている間、手札にあるこのカードをコスト3にする。」：「ブレイド」を含む自スピリットがアタックしている間、手札のこのカードのコストを3にする。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand"]`, `setTo: 3`, `condition: { ownAttackerMatches: { nameContains: "ブレイド" } }`） | 既存と同文 |
| 2 | 「フラッシュ： / このターンの間、相手のスピリット/アルティメットすべてをBP-6000する。 / 自分の手元にコスト5と6のカードがあるとき、かわりに、このターンの間、相手のスピリット/アルティメットすべてをBP-12000する。 / これらの効果でBP0になったスピリット/アルティメットすべてを破壊する。」：フラッシュでターン中相手スピリット/アルティメットすべてをBP-6000（自手元にコスト5とコスト6の両方のカードがあるときはかわりにBP-12000）し、この効果でBP0になったスピリット/アルティメットすべてを破壊する。 | `magic`（`timing: "flash"`）：`sequence`（`if(cond: { allOf: [{ ownTegamoto: { cost: 5, min: 1 } }, { ownTegamoto: { cost: 6, min: 1 } }] }, then: bpMinus(filter: { kinds: ["spirit","ultimate"] }, all: true, amount: -12000, onlyRecordNewlyZero: true), else: bpMinus(filter: { kinds: ["spirit","ultimate"] }, all: true, amount: -6000, onlyRecordNewlyZero: true))`, `destroy(filter: { kinds: ["spirit","ultimate"], lastBpBuffTarget: true, maxBp: 0 }, all: true)`） | Q26295「はい、その通りです。手元にコスト5と6のカード両方なければいけません。」 |

## CB08-079 タトバキック

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「カード名に「オーズ」を含む自分のスピリットがアタックしている間、手札にあるこのカードをコスト3にする。」：「オーズ」を含む自スピリットがアタックしている間、手札のこのカードのコストを3にする。 | `costMod`（`mode: "set"`, `scope: "self"`, `zones: ["hand"]`, `setTo: 3`, `condition: { ownAttackerMatches: { nameContains: "オーズ" } }`） | 既存と同文 |
| 2 | 「フラッシュ： / 最もコストの低い相手のスピリット1体を破壊する。 / この効果で破壊したとき、自分のフィールドにあるカード名：「セルメダル」を好きなだけ手札に戻す。」：フラッシュで最もコストの低い相手スピリット1体を破壊し、破壊できたとき自フィールドの「セルメダル」を好きなだけ手札に戻す。 | `magic`（`timing: "flash"`）：`sequence`（`destroy(filter: { lowestCost: true }, count: 1)`, `if(cond: { last: { destroyed: true } }, then: moveCards(from: "fieldMagic", pick: { name: "セルメダル" }, dest: "hand", count: "any"))`） | 既存と同文 |

## CB08-X01 仮面ライダーウォズ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「手札にあるこのカードを自分のドローステップにオープンして手元に置くことで、ドローの枚数を+1枚する。 / ドロー後、自分の手札が4枚以上のとき、自分は手札1枚を破棄する。」：自分のドローステップの通常ドロー前に手札のこのカードをオープンして手元に置くことで（複数枚併用可）、通常ドローの枚数を+1枚し、ドロー後に手札が4枚以上なら手札1枚を破棄する（複数枚使ったときは同時に合計枚数を破棄する）。 | `handDrawStepToTegamotoBonus`（`bonus: 1`, `discardAfter: { count: 1, ifHandAtLeast: 4 }`）— **不足部品 `FCB08-18`** | Q13633「はい、できます。」 / Q13634「いいえ、されません。この効果で+1枚されるのは、効果ではない、ドローステップのドローのみです。」 / Q13635「いいえ、手元に置けません。」 / Q13636「2枚破棄します。ドローした後の手札の破棄は複数の効果であっても同時に破棄します。」 |
| 2 | 「手元にあるこのカードは、コスト6以上のスピリットがいるとき、自分のアタックステップ開始時に、コストを支払わずに召喚できる。」：手元にあるとき、盤面にコスト6以上のスピリットがいれば、自分のアタックステップ開始時に無償召喚できる。 | `tegamotoStepSummon`（`step: "attack"`, `turn: "own"`, `condition: { anySpirit: { cost: { min: 6 }, min: 1 } }`, `pay: { kind: "free" }`, `optional: true`）— **不足部品 `FCB08-23`** | 既存に手元からのステップ開始時無償召喚なし |
| 3 | 「Lv2･Lv3 / フラッシュ『自分のアタックステップ』 / このスピリットを疲労させることで、このターンの間、カード名に「ウォズ」を含まないコスト6以上の自分のスピリット1体をBP+10000し、相手のライフのコア1個を相手のリザーブに置く。」：Lv2・3の自アタックステップのフラッシュで、このスピリットを疲労させることで、「ウォズ」を含まないコスト6以上の自スピリット1体をターン中BP+10000し、相手ライフ1個を相手リザーブに置く。 | `activated`（`timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `levels: [2,3]`）：`pay`（`cost: exhaust(target: "self")`, `then: sequence(timedEffect(duration: "turn", target: { side: "own", filter: { nameNotContains: "ウォズ", cost: { min: 6 } }, count: 1 }, content: [{ type: "bp", amount: 10000 }]), lifeCrush(count: 1, dest: "reserve"))`） | 既存と同文 |

## CB08-X02 仮面ライダージオウII

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：赤＆コスト5以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、赤かつコスト5以上の自スピリットに手札から重ねる。 | `kourin`（`filter: { color: "red", cost: { min: 5 } }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | 既存と同文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨時』 / 自分の手札/トラッシュにある系統：「仮面」を持つカード20枚までを好きな順番でデッキの下に戻す。 / 戻したカード2枚につき、BP15000以下の相手のスピリット/アルティメット1体を破壊する。」：煌臨時に手札またはトラッシュの系統：「仮面」カード20枚までを好きな順番でデッキ下に戻し（デッキ0枚でも可）、戻した2枚につきBP15000以下の相手スピリット/アルティメット1体を破壊する。 | `triggered`（`trigger: "onKourin"`, `levels: [1,2,3]`）：`sequence`（`moveCards(from: "hand", alsoFrom: "trash", pick: { family: "仮面" }, dest: "deckBottom", count: 20, upTo: true)`, `destroy(filter: { kinds: ["spirit","ultimate"], maxBp: 15000 }, countCounter: { counter: "lastMovedCount", div: 2 })`） | Q13638「はい、できます。」 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のデッキ10枚につき、このスピリットに赤のシンボル1つを追加する。」：Lv2・3アタック時に（バトル中）、自デッキ10枚につきこのスピリットに赤シンボル1つを追加する。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`timedEffect`（`duration: "battle"`, `target: "self"`, `content: [{ type: "addSymbol", color: "red", count: { counter: "ownDeck", div: 10 } }]`）— **不足部品 `FCB08-1`** | 既存 `EffectCounter` に `ownDeck` なし |

## CB08-X03 仮面ライダーブレイド キングフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：黄＆コスト5以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、黄かつコスト5以上の自スピリットに手札から重ねる。 | `kourin`（`filter: { color: "yellow", cost: { min: 5 } }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | 既存と同文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨時』 / 自分の手札/トラッシュにある系統：「四道」を持つカード5枚までをオープンして手元に置く。」：煌臨時に手札またはトラッシュの系統：「四道」カード5枚までをオープンして手元に置く。 | `triggered`（`trigger: "onKourin"`, `levels: [1,2,3]`）：`moveCards`（`from: "hand"`, `alsoFrom: "trash"`, `pick: { family: "四道" }`, `dest: "tegamoto"`, `count: 5`, `upTo: true`） | 既存と同文 |
| 3 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / 自分の手元にあるカード1枚を破棄できる。 / そうしたとき、このスピリットは回復し、このターンの間、相手のスピリット1体をBP-13000する。 / その後、BP0の相手のスピリットすべてを破壊する。」：Lv2・3アタック時のフラッシュで手元のカード1枚を任意で破棄でき、破棄したときこのスピリットを回復しターン中相手スピリット1体をBP-13000し、その後（前からBP0だったものも含め）BP0の相手スピリットすべてを破壊する。 | `activated`（`timing: "flashBattle"`, `condition: { selfAttacking: true }`, `levels: [2,3]`）：`sequence`（`moveCards(from: "tegamoto", dest: "trash", count: 1, optional: true)`, `if(cond: { last: { moved: true } }, then: sequence(refresh(target: "self"), bpMinus(amount: -13000, count: 1), destroy(filter: { maxBp: 0 }, all: true)))`） | Q13640「はい、その通りです。」 |

## CB08-X04 仮面ライダーオーズ プトティラ コンボ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[青][青]】 / (この効果は手札から使用できる) / コスト4以下の相手のスピリット1体を破壊する。 / 自分のフィールドにあるカード1枚につき、この効果で破壊するコストを+1する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札からコスト4（青青）を支払い、自フィールドにあるカード（煌臨元・セット中バーストを除く）1枚につき上限+1したコスト以下の相手スピリット1体を破壊し、その後破棄するか系統：「仮面」コスト6以下の自スピリットと回復状態で入れ替える。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 4, reduction: ["blue","blue"] }`）：`change`（`then: destroy(filter: { cost: { max: 4 }, maxCostPer: { counter: "ownAllFieldCards", amount: 1 } }, count: 1)`, `swap: { filter: { family: "仮面", cost: { max: 6 } }, state: "refreshed" }`）— **不足部品 `FCB08-24`** | Q13642「その中で、煌臨元カード以外を数えます。また、セットしているバーストはフィールドではなくバーストエリアにあるため数えられません。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリット以外の最もコストの高いスピリット1体を破壊する。 / この効果で破壊した相手のスピリットの[ソウルコア]以外のコア1個をボイドに置く。」：Lv2・3アタック時に、このスピリットと効果を受けないスピリットを除いて最もコストの高い（自他問わず）スピリット1体を破壊し、破壊したのが相手スピリットならその非ソウルコア1個をボイドに置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`destroy`（`anySide: true`, `filter: { excludeSelf: true, highestCost: true }`, `count: 1`, `voidNonSoulCoreIfOpponent: 1`）— **不足部品 `FCB08-24`** | Q13643「効果を受けないスピリットを除いて、最もコストの高いスピリットの中から1体を指定します。自分のスピリットが最もコストが高ければそのスピリットが破壊されます。」 |

## CB08-X05 仮面ライダーオーズ タジャドル コンボ（最終回ver.）

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「フラッシュ《煌臨：青＆コスト6以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、青かつコスト6以上の自スピリットに手札から重ねる。 | `kourin`（`filter: { color: "blue", cost: { min: 6 } }`, `window: { phase: "attack", turn: "both", timing: "flash" }`） | 既存と同文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨時』 / 自分のデッキの上からこのスピリットの煌臨元カードが7枚になるようにカードを追加できる。 / 自分の青のブレイヴがあるとき、追加したカードすべてのコスト合計まで相手のスピリット/アルティメットを好きなだけ破壊する。」：煌臨時に任意で、デッキ上からこのスピリットの煌臨元カードがちょうど7枚になるように不足分を追加し（途中止め不可）、自フィールドに青のブレイヴ（スピリット状態・合体中）があるとき、追加したカードのコスト合計まで相手スピリット/アルティメットを好きなだけ破壊する。 | `triggered`（`trigger: "onKourin"`, `levels: [1,2,3]`）：`sequence`（`moveKourinOrigin(from: "deckTop", fillTo: 7, optional: true)`, `if(cond: { allOf: [{ last: { moved: true } }, { ownBraves: { color: "blue", atLeast: 1 } }] }, then: destroy(filter: { kinds: ["spirit","ultimate"] }, budget: { by: "cost", counter: "lastAddedKourinOriginCostSum" }))`）— **不足部品 `FCB08-25`** | Q13645「いいえ、できません。この効果は煌臨元カードが7枚になるように追加しないといけません。」 / Q13646「いいえ、違います。自分のフィールドにスピリット状態か合体した青のブレイヴがあるときです。ブレイヴの色を参照しているので、青のスピリットと合体した緑のブレイヴがあっても効果は発揮しません。」 / Q13647「いいえ、違います。追加したカードの合計コストが20なら、相手のスピリット/アルティメットをコスト合計20まで好きなだけ破壊できます。」 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / バトル終了時、このスピリットの煌臨元カード1枚を破棄することで、このスピリットは回復する。」：Lv2・3アタック時に、バトル終了時に煌臨元カード1枚を破棄することでこのスピリットを回復する予約を付ける。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`timedEffect`（`duration: "battle"`, `target: "self"`, `content: [{ type: "atBattleEnd", action: pay(cost: moveKourinOrigin(source: "self", dest: "trash", count: 1), then: refresh(target: "self")) }]`） | 既存と同文 |

## CB08-X06 ジョーカー

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「【バースト：自分のライフ減少後】 / このバースト発動時に減ったライフのコア1個につき、相手のスピリット/アルティメット1体の[ソウルコア]以外のコア1個をボイドに置く。 / この効果で消滅したとき、自分はデッキから2枚ドローする。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：自分のライフ減少後に発動し、減ったライフ1個につき相手スピリット/アルティメット1体の非ソウルコア1個をボイドに置き、この効果で消滅させたとき2枚ドローし、その後自身を無償召喚する。 | `burst`（`event: "ownLifeDamaged"`）：`sequence`（`removeCores(side: "opponent", from: ["spirit"], filter: { kinds: ["spirit","ultimate"] }, target: "one", count: 1, countCounter: "lifeLostCount", soulCore: { exclude: true }, to: "void")`, `if(cond: { last: { vanished: true } }, then: draw(count: 2))`, `settleDerived`, `summon(from: "burst", pay: { kind: "free" })`） | 既存と同文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 疲労状態の相手のスピリット1体を破壊する。 / この効果で破壊したスピリットに書かれた『このスピリットのアタック時』を含む効果1つを、Lvを無視してこのスピリットの効果として発揮できる。」：Lv2・3アタック時に疲労状態の相手スピリット1体を破壊し、破壊したスピリットの『このスピリットのアタック時』を含む効果（複合タイミング・フラッシュ『アタック時』も含む）1つをLv無視でこのスピリットの効果として任意で発揮できる（【煌臨中】等は自身側で判定、発揮後に参照元が非公開領域へ移っても無効にならない）。 | `triggered`（`trigger: "onAttack"`, `levels: [2,3]`）：`sequence`（`destroy(filter: { rested: true }, count: 1)`, `if(cond: { last: { destroyed: true } }, then: fireLastMovedTrigger(source: "lastDestroyed", trigger: "onAttack", matchCompound: true, includeFlashAttack: true, asOwner: "self", optional: true))`）— **不足部品 `FCB08-14`** | Q13651「はい、発揮できます。」 / Q13652「はい、Lvを無視するので、発揮できます。」 / Q13653「いいえ、発揮できません。Lvは無視できますが、【煌臨中】や【合体中】、《封印中》といった条件は、このスピリットが満たしていないと発揮できません。」 / Q13654「いいえ、無効にはなりません。この効果はすでに、このスピリットが発揮している効果であり、効果を参照したスピリットカードの状態は関係なくなります。」 / Q13655「はい、発揮できます。その場合、フラッシュタイミングで何回でもその効果を発揮できます。」 |

## CB08-XX01 仮面ライダーオーマジオウ

| # | 読み（処理順） | 実装 | 根拠 |
|---|---|---|---|
| 1 | 「このカードを召喚するとき、お互いのフィールドにあるカード1枚につき、このカードのコストを-3する。」：このカードを召喚するとき、お互いのフィールドにあるカード（煌臨元・セット中バーストを除く）1枚につきコストを-3する。 | `selfSummonCost`（`minusPer: 3`, `counter: "bothAllFieldCards"`）— **不足部品 `FCB08-24`** | Q13658「その中で、煌臨元カード以外を数えます。また、セットしているバーストはフィールドではなくバーストエリアにあるため数えられません。」 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / コスト20以下の相手のスピリット/アルティメット1体を破壊する。」：召喚時にコスト20以下の相手スピリット/アルティメット1体を破壊する。 | `triggered`（`trigger: "onSummon"`, `levels: [1,2,3]`）：`destroy`（`filter: { kinds: ["spirit","ultimate"], cost: { max: 20 } }`, `count: 1`） | 既存と同文 |
| 3 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / 自分の手札にある系統：「仮面」を持つスピリットカード1枚の【チェンジ】を1コスト支払って使用できる。 / その【チェンジ】の効果発揮後、自分はデッキから1枚ドローする。」：Lv2・3アタック時のフラッシュで、手札の系統：「仮面」スピリットカード1枚の【チェンジ】を1コスト支払って使用でき、その【チェンジ】の効果発揮後（破棄・入れ替え後）に1枚ドローする。 | `activated`（`timing: "flashBattle"`, `condition: { selfAttacking: true }`, `levels: [2,3]`）：`useChangeFree`（`pick: { cardType: "spirit", family: "仮面" }`, `pay: { kind: "fixed", cost: 1 }`, `then: draw(count: 1)`, `optional: true`）— **不足部品 `FCB08-26`** | 既存 `useChangeFree` に固定コスト支払い＋発揮後 `then` なし |

