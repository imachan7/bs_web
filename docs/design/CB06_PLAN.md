# CB06 処理順の表（全87枚）

`data/staging/CB06.json`（全87枚）のすべての効果節について、原文を「」で写した上で処理順（読み）・対応する既存／不足部品・公式Q&A根拠（`docs/design/CB06_QA.md`）をまとめた設計表。
足りない部品の一覧は `docs/design/CB06_PARTS.md`（`FCB06-1`〜`FCB06-25` の25件。該当27枚、既存部品のみで即実装できるカード60枚）。

- 根拠欄の は、効果文と公式Q&Aに明記がなく、既存実装や汎用裁定からの読みで置いた箇所を示す（2行：`CB06-074` #1・`CB06-X05` #2）。
- 各行の `読み（処理順）` は `「<data/staging/CB06.json の effect 原文そのまま（改行は " / " で連結）>」：<読み>` の形で記載する。

## CB06-001 仮面ライダーファイズ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中のカード名に「ファイズ」/「カイザ」/「デルタ」/「オルフェノク」を含むスピリットカード1枚を手札に加える。 / 残ったカードは破棄する。」：Lv1･Lv2召喚時、任意でデッキ上3枚をオープンし、カード名に「ファイズ」/「カイザ」/「デルタ」/「オルフェノク」を含むスピリットカード1枚を手札に加え、残りを破棄。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `revealAndPick`（`count: 3, optional: true, picks: [{ cardType: "spirit", nameContains: ["ファイズ","カイザ","デルタ","オルフェノク"], count: 1 }], rest: "trash"`） | 効果文 |
| 2 | 「Lv1･Lv2 / このスピリットの色とシンボルは紫としても扱う。」：Lv1･Lv2で自身の色とシンボルを赤と同時に紫としても扱う（シンボル1つで軽減できるのはどちらか1色のみ）。 | `colorAs`（`levels: [1,2], target: "self", colors: ["purple"], alsoSymbol: true`） | Q13267「いいえ、赤であると同時に紫としても扱います。」・Q13268「いいえ、軽減できるのはどちらか1つの色だけです。」 |

## CB06-002 オートバジン バトルモード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「手札にあるこのカードは、カード名に「ファイズ」を含む自分のスピリットが相手によって破壊されたとき、1コスト支払って召喚できる。」：手札にあるこのカードは、カード名に「ファイズ」を含む自スピリットが相手（バトル・効果）によって破壊されたとき、1コスト支払って任意で召喚できる（有償・効果召喚）。 | `freeSummonFromHand`（`event: "ownSpiritDestroyed", cause: { destroyed: "opponent", vanished: "none" }, filter: { nameContains: "ファイズ" }, zones: ["hand"], pay: { fixed: 1 }`） | Q13269「このカードの「1コスト支払って召喚できる」効果など、通常のコストを支払って召喚する方法以外で召喚されたときのことです。」 |
| 2 | 「Lv1･Lv2『このスピリットの召喚時』 / 効果で召喚されたとき、BP合計7000まで相手のスピリットを好きなだけ破壊する。」：Lv1･Lv2召喚時、効果によって召喚されていたとき、BP合計7000まで相手スピリットを好きなだけ破壊。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `if`（`cond: { selfSummonedByEffect: "any" }`）→ `destroy`（`bpTotal: 7000`） | Q13269「このカードの「1コスト支払って召喚できる」効果など、通常のコストを支払って召喚する方法以外で召喚されたときのことです。」 |
| 3 | 「Lv2 / このスピリットと、系統：「仮面」/「冥主」を持つ自分のスピリットすべては、相手の効果でフィールドから手札/デッキに戻らない。」：Lv2で自身と系統「仮面」/「冥主」を持つ自スピリットすべてに、相手の効果による手札/デッキ戻し耐性を付与。 | `constraintGrant`（`levels: [2], target: "ownAll", includeSelf: true, filter: { family: ["仮面","冥主"] }, constraint: { type: "cantReturnByOpponentEffect" }`） | 効果文 |

## CB06-003 仮面ライダーファイズ ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このカード/スピリットはカード名：「ウルフオルフェノク」としても扱う。」：場および各ゾーンで、元名「仮面ライダーファイズ」に加えカード名「ウルフオルフェノク」としても扱う。 | `nameAsGrant`（`target: "self", selfInZones: true, name: "ウルフオルフェノク"`） | Q13270「はい、その通りです。さらに、効果で、カード名：「ウルフオルフェノク」としても扱います。」・Q13271「はい、扱います。このカードは、効果で、カード名：「ウルフオルフェノク」としても扱うので、カード名の異なるカード/スピリットとしても扱います。」 |
| 2 | 「フラッシュ： / 【チェンジ：コスト3[赤][紫]】 / (この効果は手札から使用できる) / このバトルの間、アタックしている自分のスピリットをBP+2000する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」/「冥主」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から3コスト（赤1紫1軽減）を支払い、このバトル中アタックしている自スピリットをBP+2000し、`settleDerived` 後にこのカードを破棄するか系統「仮面」/「冥主」のコスト6以下の自スピリットと回復状態で入れ替える（バトル中なら継続）。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 3, reduction: ["red","purple"] }, asSpiritEffect: true`）→ `change`（`then: timedEffect(duration: "battle", target: "battleAttacker", content: [{ type: "bp", amount: 2000 }]), swap: { filter: { family: ["仮面","冥主"], maxCost: 6 }, state: "refreshed" }`） | Q13272（【チェンジ】汎用） |
| 3 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 自分はデッキから1枚ドローする。」：Lv1･Lv2･Lv3アタック時、1枚ドロー。 | `triggered`（`onAttack` / `levels: [1,2,3]`）→ `draw`（`1`） | 効果文 |

## CB06-004 仮面ライダーゲイツ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のトラッシュにある系統：「仮面」を持つスピリットカード1枚を手札に戻す。」：Lv1･Lv2･Lv3召喚時、自トラッシュの系統「仮面」のスピリットカード1枚を手札に戻す。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `moveCards`（`from: "trash", to: "hand", pick: { family: "仮面", cardType: "spirit" }, count: 1`） | 効果文 |
| 2 | 「Lv2･Lv3『自分のアタックステップ』 / 系統：「仮面」を持つカードの【チェンジ】を使用するとき、その軽減すべてを満たしたものとして扱う。」：Lv2･Lv3の自アタックステップ中、系統「仮面」を持つカードの【チェンジ】を使用するとき、その軽減シンボルすべてを満たしたものとして扱う。 | **不足部品 `FCB06-1`**（`changeCostMod`：`mode: "fullReduction", levels: [2,3], phaseTurn: { phase: "attack", turn: "own" }, familyFilter: "仮面"`） | 効果文 |

## CB06-005 仮面ライダーファイズ アクセルフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のトラッシュに系統：「仮面」を持つカードがある間、セットしているこのカードは相手の効果を受けない。」：自トラッシュに系統「仮面」のカードが1枚以上ある間、セット中のこのカードは相手の効果（発動禁止・破棄・手札戻し等）を受けない（ライフ減少と同時に破壊されても減少時点ではトラッシュにないため発動不可）。 | `burstSetImmunity`（`from: "opponent", condition: { family: "仮面" }`） | Q13274「「バーストは発動できない」効果を受けないので、バースト条件に合ったタイミングで、バーストを表にして発動できます。」・Q13275「このカードを表にして、効果を受けない効果を相手に確認させた後、再び裏向きでセットしてある状態に戻します。」・Q13276「いいえ、発動できません。バーストの発動は自分のライフが減った時点で宣言しなくてはいけません。ですので、その時点では指定された対象のカードがトラッシュにないので、バーストは相手の「バーストは発動できない」効果を受けて発動の宣言をすることができません。」 |
| 2 | 「【バースト：自分のライフ減少後】 / シンボル1つの相手のスピリット/アルティメット2体を破壊する。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：自分のライフ減少後バースト。シンボル1つの相手スピリット/アルティメット2体を破壊し、`settleDerived` 後に無償召喚。 | `burst`（`trigger: "ownLifeLost"`）→ `sequence`（`destroy(kinds: ["spirit","ultimate"], symbols: 1, count: 2)` → `settleDerived` → `summonSelf(pay: "free")`） | Q13273（バースト汎用） |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットのBP以下の相手のスピリット1体を破壊する。 / この効果で破壊したとき、自分はデッキから1枚ドローする。」：Lv2･Lv3アタック時、自身のBP以下の相手スピリット1体を破壊し、破壊したとき1枚ドロー。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `sequence`（`destroy(maxBpSelf: true, count: 1)` → `if(lastDestroyed)` → `draw(1)`） | 効果文 |

## CB06-006 仮面ライダークウガ ライジングタイタン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のカード名：「仮面ライダークウガ タイタンフォーム」がいる間、このカードの【チェンジ】を【コスト4(3)】にする。」：自フィールドに「仮面ライダークウガ タイタンフォーム」がいる間、手札のこのカードの【チェンジ】をコスト4（赤3軽減）に置換する。 | **不足部品 `FCB06-1`**（`changeCostMod`：`mode: "replace", scope: "self", cost: 4, reduction: ["red","red","red"], condition: { ownFieldNameAtLeast: { nameIs: "仮面ライダークウガ タイタンフォーム", count: 1 } }`） | 効果文 |
| 2 | 「フラッシュ： / 【チェンジ：コスト6[赤][赤]】 / (この効果は手札から使用できる) / 相手のネクサスすべてを破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から6コスト（赤2軽減）を支払い、相手ネクサスすべてを破壊し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["red","red"] }, asSpiritEffect: true`）→ `change`（`then: destroy(kind: "nexus", all: true), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13277（【チェンジ】汎用） |
| 3 | 「Lv1･Lv2･Lv3 / このスピリットは相手の効果で破壊されない。」：Lv1･Lv2･Lv3で相手の効果による破壊耐性を持つ。 | `constraint`（`levels: [1,2,3], constraint: { type: "indestructible", by: "opponentEffect" }`） | 効果文 |

## CB06-007 仮面ライダークウガ ライジングドラゴン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のカード名：「仮面ライダークウガ ドラゴンフォーム」がいる間、このカードの【チェンジ】を【コスト4(3)】にする。」：自フィールドに「仮面ライダークウガ ドラゴンフォーム」がいる間、手札のこのカードの【チェンジ】をコスト4（赤3軽減）に置換する。 | **不足部品 `FCB06-1`**（`changeCostMod`：`mode: "replace", scope: "self", cost: 4, reduction: ["red","red","red"], condition: { ownFieldNameAtLeast: { nameIs: "仮面ライダークウガ ドラゴンフォーム", count: 1 } }`） | 効果文 |
| 2 | 「フラッシュ： / 【チェンジ：コスト6[赤][赤]】 / (この効果は手札から使用できる) / シンボル2つ以上の相手のスピリットすべてを破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から6コスト（赤2軽減）を支払い、シンボル2つ以上の相手スピリットすべてを破壊し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["red","red"] }, asSpiritEffect: true`）→ `change`（`then: destroy(minSymbols: 2, all: true), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13278（【チェンジ】汎用） |
| 3 | 「Lv2『このスピリットのアタック時』 / 相手のブレイヴ1つを破壊する。」：Lv2アタック時、相手のブレイヴ1つ（合体中・スピリット状態とも対象）を破壊。 | `triggered`（`onAttack` / `levels: [2]`）→ `removeOneOfAnyType`（`mode: "destroy", types: ["brave"], count: 1`） | Q13279「はい、破壊できます。」 |

## CB06-008 仮面ライダークウガ ライジングペガサス

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のカード名：「仮面ライダークウガ ペガサスフォーム」がいる間、このカードの【チェンジ】を【コスト4(3)】にする。」：自フィールドに「仮面ライダークウガ ペガサスフォーム」がいる間、手札のこのカードの【チェンジ】をコスト4（赤3軽減）に置換する。 | **不足部品 `FCB06-1`**（`changeCostMod`：`mode: "replace", scope: "self", cost: 4, reduction: ["red","red","red"], condition: { ownFieldNameAtLeast: { nameIs: "仮面ライダークウガ ペガサスフォーム", count: 1 } }`） | 効果文 |
| 2 | 「フラッシュ： / 【チェンジ：コスト6[赤][赤][赤]】 / (この効果は手札から使用できる) / BP合計10000まで相手のスピリットを好きなだけ破壊する。 / この効果で破壊したスピリットの効果は発揮されない。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から6コスト（赤3軽減）を支払い、BP合計10000まで相手スピリットを好きなだけ破壊（破壊されたスピリットの効果は発揮されない）し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["red","red","red"] }, asSpiritEffect: true`）→ `change`（`then: destroy(bpTotal: 10000, negateDestroyedEffects: true), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13280（【チェンジ】汎用） |

## CB06-009 仮面ライダーカイザ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[赤][赤][赤][紫]】 / (この効果は手札から使用できる) / BP9000以下の相手のスピリットすべてを破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」/「冥主」を持つ自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。 / コスト4以下のスピリットと入れ替わっていたとき、このターンのエンドステップにこのスピリットを破壊する。」：フラッシュで手札から6コスト（赤3紫1軽減）を支払い、BP9000以下の相手スピリットすべてを破壊し、`settleDerived` 後に破棄または系統「仮面」/「冥主」の自スピリットと回復状態で入れ替え。コスト4以下のスピリットと入れ替わっていた場合、このターンのエンドステップにこのスピリットを破壊する（その後《煌臨》や別スピリットと入れ替わっても破壊、アルティメットになっていれば破壊されない）。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["red","red","red","purple"] }, asSpiritEffect: true`）→ `change`（`then: destroy(maxBp: 9000, all: true), swap: { filter: { family: ["仮面","冥主"] }, state: "refreshed" }`）＋ **不足部品 `FCB06-2`**（`afterSwap: { replacedFilter: { maxCost: 4 }, action: { type: "atEndStep", action: destroySelf } }`） | Q13281（【チェンジ】汎用）・Q13283「はい、破壊されます。ただし、アルティメットになっていたら、破壊されません。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット1体を指定してアタックできる。 / そうしたとき、自分はデッキから1枚ドローする。」：Lv2･Lv3アタック時、相手のスピリット1体（疲労状態も可）を指定してアタックでき、指定アタックしたとき1枚ドロー。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `directAttack`（`optional: true, constraint: { type: "canDirectAttack" }, then: [draw(1)]`） | Q13282「はい、指定してアタックできます。」 |

## CB06-010 仮面ライダーファイズ アクセルフォーム ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[赤][紫]】 / (この効果は手札から使用できる) / BP合計7000まで相手のスピリットを好きなだけ破壊する。 / この効果発揮後、このカードを破棄するか、カード名に「ファイズ」/「ウルフオルフェノク」/「ホースオルフェノク」を含む自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から4コスト（赤1紫1軽減）を支払い、BP合計7000まで相手スピリットを好きなだけ破壊し、`settleDerived` 後に破棄またはカード名に「ファイズ」/「ウルフオルフェノク」/「ホースオルフェノク」を含む自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["red","purple"] }, asSpiritEffect: true`）→ `change`（`then: destroy(bpTotal: 7000), swap: { filter: { nameContains: ["ファイズ","ウルフオルフェノク","ホースオルフェノク"] }, state: "refreshed" }`） | Q13284「はい、その通りです。」・Q13285（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / 1コスト支払うことで、このスピリットはBP20000以下の相手のスピリットからブロックされない。 / そうしたとき、バトル終了時、このスピリットは手札に戻る。」：Lv2･Lv3で自身がアタック中のフラッシュ（ブロック後フラッシュも可）、1コスト支払うことでBP20000以下の相手スピリットからブロックされなくなり、バトル終了時に自身を手札に戻す。ただし支払いでLv1になった場合や別スピリットへ【チェンジ】した場合はブロック不可・バトル終了時手札戻しとも無効（Lv2以上に復帰すれば有効）。 | `activated`（`timing: "flash", levels: [2,3], heading: "attack"`）→ `pay`（`cost: { payFixed: 1 }, then: sequence[timedEffect(duration: "battle", target: "self", whileEntry: true, content: [{ type: "unblockable", from: { maxBp: 20000 } }]), atBattleEnd(returnSelfToHand)]`）＋ **不足部品 `FCB06-3`**（`atBattleEnd.requireSelfEntryActive`） | Q13286「はい、発揮できます。ブロックは成立しているので相手のライフは減らせませんが、バトル終了時にこのスピリットは手札に戻ります。」・Q13287「ブロックされない効果は発揮しますが、Lv1になるので、再度Lv2になるまで一時的に無効になります。このとき、「バトル終了時、このスピリットは手札に戻る」効果は発揮しません。」・Q13288「ブロックされない効果は無効になり、「バトル終了時、このスピリットは手札に戻る」効果は発揮されません。」 |

## CB06-011 仮面ライダーデルタ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[赤][紫]】 / (この効果は手札から使用できる) / このカードの色を無色として扱い、相手のブレイヴ1つを破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」/「冥主」を持つ自分のスピリットと回復状態で入れ替える。」：フラッシュで手札から4コスト（赤1紫1軽減）を支払い、【チェンジ】解決中のみこのカードを無色として扱い（【装甲】/【超装甲】貫通）、相手のブレイヴ1つ（スピリット状態含む）を破壊。`settleDerived` 後に破棄または系統「仮面」/「冥主」の自スピリットと回復状態で入れ替え（入れ替え時点で赤/紫に戻る）。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["red","purple"] }, asSpiritEffect: true`）＋ **不足部品 `FCB06-4`**（`colorless: true`）→ `change`（`then: removeOneOfAnyType(mode: "destroy", types: ["brave"], count: 1), swap: { filter: { family: ["仮面","冥主"] }, state: "refreshed" }`） | Q13289・Q13290・Q13291・Q13292「はい、赤と紫のスピリットの効果ではなくなります。よってこの【チェンジ】の効果は、【装甲】や【超装甲】などで防げなくなります。」・Q13293「はい、破壊できます。」・Q13294「無色として扱うのは、【チェンジ】の効果を解決している間だけで、入れ替わってスピリットになった時点で、色は赤/紫に戻ります。」 |
| 2 | 「Lv2『このスピリットのアタック時』 / BP6000以下の相手のスピリット1体を破壊する。」：Lv2アタック時、BP6000以下の相手スピリット1体を破壊。 | `triggered`（`onAttack` / `levels: [2]`）→ `destroy`（`maxBp: 6000, count: 1`） | 効果文 |

## CB06-012 仮面ライダービルド ファイヤーヘッジホッグフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[赤][白]】 / (この効果は手札から使用できる) / BP7000以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から4コスト（赤1白1軽減）を支払い、BP7000以下の相手スピリット1体を破壊し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["red","white"] }, asSpiritEffect: true`）→ `change`（`then: destroy(maxBp: 7000, count: 1), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13295〜Q13297 |
| 2 | 「Lv2『このスピリットのアタック時』 / 相手のネクサス1つをデッキの下に戻し、自分はデッキから1枚ドローする。」：Lv2アタック時、相手ネクサス1つをデッキの下に戻し、1枚ドロー。 | `triggered`（`onAttack` / `levels: [2]`）→ `sequence`（`return(kind: "nexus", to: "deckBottom", count: 1)` → `draw(1)`） | 効果文 |

## CB06-013 仮面ライダービルド ゴリラモンドフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト3[赤][白]】 / (この効果は手札から使用できる) / シンボル2つ以上の相手のスピリット/アルティメット1体を手札に戻す。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から3コスト（赤1白1軽減）を支払い、シンボル2つ以上の相手スピリット/アルティメット1体を手札に戻し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 3, reduction: ["red","white"] }, asSpiritEffect: true`）→ `change`（`then: return(kinds: ["spirit","ultimate"], minSymbols: 2, to: "hand", count: 1), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13298〜Q13300 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット1体を指定してアタックできる。 / そうしたとき、このスピリットをBP+5000する。」：Lv2･Lv3アタック時、相手スピリット1体（疲労状態も可）を指定してアタックでき、そうしたとき自身をBP+5000。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `directAttack`（`optional: true, constraint: { type: "canDirectAttack" }, then: [timedEffect(duration: "battle", target: "self", content: [{ type: "bp", amount: 5000 }])]`) | Q13301「はい、指定してアタックできます。」 |

## CB06-014 仮面ライダービルド ラビットタンクフォーム ［3］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から2枚オープンできる。 / その中のカード名に「ビルド」/「クローズ」/「グリス」/「ローグ」を含むスピリットカード1枚ずつを手札に加える。 / 残ったカードは破棄する。」：Lv1･Lv2召喚時、任意でデッキ上2枚をオープンし、「ビルド」/「クローズ」/「グリス」/「ローグ」を含むスピリットカードを各枠1枚ずつ手札に加え（例：「クローズビルドフォーム」2枚なら「ビルド」枠と「クローズ」枠で2枚とも加える）、残りを破棄。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `revealAndPick`（`count: 2, optional: true, picks: [{ cardType: "spirit", nameContains: "ビルド", count: 1 }, { cardType: "spirit", nameContains: "クローズ", count: 1 }, { cardType: "spirit", nameContains: "グリス", count: 1 }, { cardType: "spirit", nameContains: "ローグ", count: 1 }], rest: "trash"`） | Q13302〜Q13304・Q13305「はい、「ビルド」を含むスピリットカードと、「クローズ」を含むスピリットカードとして、2枚とも手札に加えます。」 |
| 2 | 「Lv2『自分のアタックステップ』 / 自分が【チェンジ】を使用するとき、このスピリットのシンボルを赤のシンボル2つと青のシンボル2つにする。」：Lv2の自アタックステップ中、自分が【チェンジ】を使用するとき、このスピリットのシンボルを赤2つ・青2つに固定する。 | **不足部品 `FCB06-5`**（`symbolFix` の【チェンジ】軽減対応：`levels: [2], phaseTurn: { phase: "attack", turn: "own" }, target: "self", symbols: ["red","red","blue","blue"], changeOnly: true`） | 効果文 |

## CB06-015 仮面ライダービルド クローズビルドフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：コスト4以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、コスト4以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { minCost: 4 }, window: { phase: "attack", turn: "both", timing: "flash" }, from: ["hand"]`） | Q13306〜Q13308 |
| 2 | 「Lv1･Lv2『このスピリットの煌臨時』 / ブレイヴのコストを無視して、コスト6以下の相手のスピリット1体を破壊する。 / さらに、カード名に「ビルド」/「クローズ」を含むスピリットに《煌臨》していたとき、このスピリットは回復する。」：Lv1･Lv2煌臨時、ブレイヴのコストを無視してコスト6以下の相手スピリット1体を破壊し、カード名に「ビルド」/「クローズ」を含むスピリットに《煌臨》していたとき自身を回復。 | `triggered`（`onKourin` / `levels: [1,2]`）→ `sequence`（`destroy(maxCost: 6, ignoreBraveCost: true, count: 1)` → `if(or: [{ stackedOnto: { kind: "spirit", nameContains: "ビルド" } }, { stackedOnto: { kind: "spirit", nameContains: "クローズ" } }])` → `refresh(target: "self")`） | 効果文 |
| 3 | 「Lv2『このスピリットのアタック時』 / このスピリットの煌臨元カード1枚につき、BP10000以下の相手のスピリット1体を破壊する。」：Lv2アタック時、自身の煌臨元カード1枚につきBP10000以下の相手スピリット1体を破壊。 | `triggered`（`onAttack` / `levels: [2]`）→ `destroy`（`maxBp: 10000, countCounter: { selfKourinOrigins: {} }`） | 効果文 |

## CB06-016 仮面ライダービルド ラビットタンクスパークリングフォーム ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[赤][赤][青][青]】 / (この効果は手札から使用できる) / コスト7以下の相手のスピリット1体を破壊する。 / または、BP4000以下の相手のスピリットすべてを破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から5コスト（赤2青2軽減）を支払い、コスト7以下の相手スピリット1体破壊またはBP4000以下の相手スピリットすべて破壊のいずれかを選び、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 5, reduction: ["red","red","blue","blue"] }, asSpiritEffect: true`）→ `change`（`then: chooseActionMode([destroy(maxCost: 7, count: 1), destroy(maxBp: 4000, all: true)]), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13309〜Q13312 |
| 2 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / 相手のバースト1つを破棄できる。 / そうしたとき、相手のスピリット1体をデッキの下に戻す。」：Lv2･Lv3でアタック中のフラッシュ、任意で相手のバースト1つを破棄でき、そうしたとき相手スピリット1体をデッキの下に戻す。 | `activated`（`timing: "flash", levels: [2,3], heading: "attack"`）→ `sequence`（`discardBurst(side: "opponent", optional: true)` → `if(lastSuccess)` → `return(kind: "spirit", to: "deckBottom", count: 1)`） | 効果文 |

## CB06-017 仮面ライダーキバ キバフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：自分のライフ減少後】 / 相手のスピリット1体のコア2個をリザーブに置く。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：自分のライフ減少後バースト。相手スピリット1体のコア2個をリザーブに置き、`settleDerived` 後に無償召喚。 | `burst`（`trigger: "ownLifeLost"`）→ `sequence`（`removeCores(from: ["spirit"], target: "one", count: 2, to: "reserve")` → `settleDerived` → `summonSelf(pay: "free")`） | Q13313（バースト汎用） |
| 2 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分はデッキから1枚ドローする。」：Lv1･Lv2召喚時、1枚ドロー。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `draw`（`1`） | 効果文 |
| 3 | 「Lv2『相手によるこのスピリットの破壊時』 / 自分の手札1枚を破棄することで、このスピリットは手札に戻る。」：Lv2で相手による破壊時、手札1枚を破棄することで自身を手札に戻す。 | `reviveOnDestroy`（`levels: [2], scope: "self", optional: true, when: { byOpponent: true }, cost: { handDiscardOne: true }, revived: { toHand: true }`） | 効果文 |

## CB06-018 仮面ライダージョーカー

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このカード/スピリットはカード名：「仮面ライダーW」としても扱う。」：場・煌臨元など各ゾーンでカード名「仮面ライダーW」としても扱う。 | `nameAsGrant`（`target: "self", selfInZones: true, name: "仮面ライダーW"`） | Q13314「はい、破棄できます。」 |
| 2 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中のスピリットカードの「W」/「アクセル」1枚と、カード名：「プリズムビッカー」1枚を手札に加える。 / 残ったカードは破棄する。」：Lv1･Lv2召喚時、任意でデッキ上3枚をオープンし、カード名に「W」/「アクセル」を含むスピリットカード1枚とカード名「プリズムビッカー」1枚を手札に加え、残りを破棄。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `revealAndPick`（`count: 3, optional: true, picks: [{ cardType: "spirit", nameContains: ["W","アクセル"], count: 1 }, { name: "プリズムビッカー", count: 1 }], rest: "trash"`） | 効果文 |

## CB06-019 クロコダイルオルフェノク 凶暴態

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3 / 自分の手札は相手の効果を受けない。」：Lv1･Lv2･Lv3の間、自分の手札は相手の効果（手札破棄・使用制限等）を受けない。 | `globalConstraint`（`levels: [1,2,3], constraint: { type: "handImmuneForPid" }`） | Q13315「いいえ、破棄されません。」・Q13316「はい、使用できます。」 |
| 2 | 「Lv1･Lv2･Lv3『相手によるこのスピリットの破壊時』 / ターンに2回、このスピリットは同じ状態でフィールドに残ることができる。 / そうしたとき、このターンの間、このスピリットのLvを1つ上のものとして扱う。」：Lv1･Lv2･Lv3で相手による破壊時、ターンに2回まで同じ状態でフィールドに残ることができ、残ったときこのターン中自身のLvを+1として扱う（2回残れば+2、維持コア低下に追従し0個なら消滅）。 | `reviveOnDestroy`（`levels: [1,2,3], scope: "self", optional: true, when: { byOpponent: true }, revived: { keepState: true }, then: timedEffect(duration: "turn", target: "self", content: [{ type: "level", up: 1 }])`）＋ **不足部品 `FCB06-6`**（`maxPerTurn: 2`） | Q13317「はい、なります。Lvを1つ上げる効果なので、2回発揮すればLvが2つ上がります。」・Q13318「はい、その通りです。」・Q13319「いいえ、コアが0個になったスピリットは消滅します。」 |

## CB06-020 仮面ライダーキバ バッシャーフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[紫][紫]】 / (この効果は手札から使用できる) / 相手のスピリット1体のコア2個を相手のリザーブに置く。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から5コスト（紫2軽減）を支払い、相手スピリット1体のコア2個をリザーブに置き、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 5, reduction: ["purple","purple"] }, asSpiritEffect: true`）→ `change`（`then: removeCores(from: ["spirit"], target: "one", count: 2, to: "reserve"), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13320（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット1体のコア2個を相手のリザーブに置く。」：Lv2･Lv3アタック時、相手スピリット1体のコア2個をリザーブに置く。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `removeCores`（`from: ["spirit"], target: "one", count: 2, to: "reserve"`） | 効果文 |

## CB06-021 仮面ライダーキバ ガルルフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト3[紫]】 / (この効果は手札から使用できる) / このバトルの間、アタックしている自分のスピリットをBP+2000する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から3コスト（紫1軽減）を支払い、このバトル中アタック中の自スピリットをBP+2000し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 3, reduction: ["purple"] }, asSpiritEffect: true`）→ `change`（`then: timedEffect(duration: "battle", target: "battleAttacker", content: [{ type: "bp", amount: 2000 }]), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13321（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットのアタックによって相手のライフを減らしたとき、ターンに1回、このスピリットは回復する。」：Lv2･Lv3で自身のアタックによって相手のライフを減らしたとき、ターンに1回自身を回復。 | `triggered`（`onLifeDamage` / `levels: [2,3], oncePerTurn: true`）→ `refresh`（`target: "self"`） | 効果文 |

## CB06-022 仮面ライダーキバ ドッガフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[紫][紫]】 / (この効果は手札から使用できる) / コア1個以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から4コスト（紫2軽減）を支払い、コア1個以下の相手スピリット1体を破壊し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["purple","purple"] }, asSpiritEffect: true`）→ `change`（`then: destroy(maxCores: 1, count: 1), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13322（【チェンジ】汎用） |
| 2 | 「Lv1･Lv2･Lv3『相手によるこのスピリットの破壊時』 / 自分の手札1枚を破棄することで、このスピリットは疲労状態でフィールドに残る。」：Lv1･Lv2･Lv3で相手による破壊時、手札1枚を破棄することで自身を疲労状態でフィールドに残す。 | `reviveOnDestroy`（`levels: [1,2,3], scope: "self", optional: true, when: { byOpponent: true }, cost: { handDiscardOne: true }, revived: { rested: true }`） | 効果文 |

## CB06-023 クレインオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分はデッキから1枚ドローする。 / さらに、自分の赤のスピリットがいるとき、相手のネクサス1つを破壊する。」：Lv1･Lv2召喚時、1枚ドローし、自分の赤のスピリットがいるとき（Lv2召喚時は自身も赤として数える）相手ネクサス1つを破壊。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `sequence`（`draw(1)` → `if(ownFieldHasColorSpirit: "red")` → `destroy(kind: "nexus", count: 1)`） | Q13325「はい、破壊できます。」 |
| 2 | 「Lv2 / このスピリットの色とシンボルは赤としても扱う。」：Lv2で自身の色とシンボルを紫と同時に赤としても扱う（シンボル1つで軽減できるのはどちらか1色のみ）。 | `colorAs`（`levels: [2], target: "self", colors: ["red"], alsoSymbol: true`） | Q13323「いいえ、紫であると同時に赤としても扱うようになります。」・Q13324「いいえ、軽減できるのはどちらか1つの色だけです。」 |

## CB06-024 センチピードオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のトラッシュにあるカード名：「センチピードオルフェノク」以外のカード名に「オルフェノク」/「ファイズ」/「カイザ」/「デルタ」を含むスピリットカード1枚を手札に戻す。」：Lv1･Lv2召喚時、自トラッシュの同名以外の「オルフェノク」/「ファイズ」/「カイザ」/「デルタ」を含むスピリットカード1枚を手札に戻す。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `moveCards`（`from: "trash", to: "hand", pick: { cardType: "spirit", nameContains: ["オルフェノク","ファイズ","カイザ","デルタ"], excludeName: "センチピードオルフェノク" }, count: 1`） | 効果文 |
| 2 | 「Lv2『このスピリットのアタック時』 / カード名に「センチピードオルフェノク」/「クロコダイルオルフェノク」/「ドラゴンオルフェノク」を含む自分のスピリット1体につき、相手のスピリットのコア1個を相手のリザーブに置く。」：Lv2アタック時、指定名を含む自スピリット1体につき相手スピリットのコア1個（合計N個を配分）を相手リザーブに置く。 | `triggered`（`onAttack` / `levels: [2]`）→ `removeCores`（`from: ["spirit"], target: "spread", countCounter: { ownSpirits: { nameContains: ["センチピードオルフェノク","クロコダイルオルフェノク","ドラゴンオルフェノク"] } }, to: "reserve"`） | 効果文 |

## CB06-025 Rナスカ・ドーパント

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリットのコア1個を相手のリザーブに置く。 / この効果でそのスピリットが消滅しなかったとき、このターンの間、このスピリットはLv3として扱う。」：Lv1･Lv2･Lv3アタック時、相手スピリット1体のコア1個を相手リザーブに置き、そのスピリットが消滅しなかったとき、このターン中自身をLv3として扱う。 | `triggered`（`onAttack` / `levels: [1,2,3]`）→ `sequence`（`removeCores(from: ["spirit"], target: "one", count: 1, to: "reserve")` → `if(cond: { lastEmptied: true }, then: noop, else: timedEffect(duration: "turn", target: "self", content: [{ type: "level", set: 3 }]))`） | 効果文 |
| 2 | 「Lv3『このスピリットのアタック時』 / このスピリットはブロックされない。」：Lv3アタック中、ブロックされない。 | `triggered`（`onAttack` / `levels: [3]`）→ `timedEffect`（`duration: "battle", target: "self", content: [{ type: "unblockable" }]`） | 効果文 |

## CB06-026 仮面ライダーイクサ バーストモード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：相手の『このスピリットの召喚/煌臨時』発揮後】 / 自分の手札にあるスピリットカード1枚を破棄することで、自分はデッキから2枚ドローする。 / 破棄したカードが系統：「仮面」を持つカードのとき、相手のスピリットのコア2個をリザーブに置く。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手の『召喚/煌臨時』発揮後バースト。手札のスピリットカード1枚を破棄することで2枚ドロー（破棄・2ドローできない場合は召喚も不可）。破棄したカードが系統「仮面」なら相手スピリットのコア2個をリザーブへ。`settleDerived` 後に無償召喚。 | `burst`（`trigger: "opponentSummonOrKourinEffect"`）→ `pay`（`cost: discardHand(cardType: "spirit", count: 1), then: sequence[draw(2), if(lastDiscardedMatches: { family: "仮面" }, removeCores(from: ["spirit"], target: "spread", count: 2, to: "reserve")), settleDerived, summonSelf(pay: "free")]`） | Q13326（バースト汎用）・Q13327「いいえ、召喚できません。」 |
| 2 | 「Lv2『このスピリットのアタック時』 / 自分のトラッシュにある紫のスピリットカード1枚を手札に戻す。」：Lv2アタック時、自トラッシュの紫スピリットカード1枚を手札に戻す。 | `triggered`（`onAttack` / `levels: [2]`）→ `moveCards`（`from: "trash", to: "hand", pick: { color: "purple", cardType: "spirit" }, count: 1`） | 効果文 |

## CB06-027 仮面ライダーサガ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 疲労状態の相手のスピリット1体を破壊する。 / この効果で破壊したとき、自分のトラッシュにある系統：「妖蛇」/「夜族」を持つスピリットカード1枚を手札に戻す。」：Lv1･Lv2召喚時、疲労状態の相手スピリット1体を破壊し、破壊したとき自トラッシュの系統「妖蛇」/「夜族」のスピリットカード1枚を手札に戻す。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `sequence`（`destroy(rested: true, count: 1)` → `if(lastDestroyed)` → `moveCards(from: "trash", to: "hand", pick: { family: ["妖蛇","夜族"], cardType: "spirit" }, count: 1)`） | 効果文 |
| 2 | 「Lv2『このスピリットのアタック時』 / このスピリットを手札に戻すことで、自分の手札にあるカード名に「ダークキバ」を含むスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2アタック時、自身を手札に戻すことで手札の「ダークキバ」を含むスピリットカード1枚を無償召喚。 | `triggered`（`onAttack` / `levels: [2]`）→ `pay`（`cost: returnSelfToHand, then: moveCards(from: "hand", to: "summon", pick: { nameContains: "ダークキバ", cardType: "spirit" }, pay: "free")`） | 効果文 |

## CB06-028 ナイトローグ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / このスピリット以外の自分の合体していないスピリット1体を破壊できる。 / この効果で破壊したスピリットのコストよりコストが1高い、自分のトラッシュにあるスピリットカード1枚を、コストを支払わずに召喚できる。」：Lv1･Lv2召喚時、自身以外の自分の合体していないスピリット（スピリット状態のブレイヴ含む）1体を任意で破壊でき、破壊したスピリットのコスト+1のコストを持つ自トラッシュのスピリットカード1枚を任意で無償召喚。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `sequence`（`destroy(side: "own", excludeSelf: true, uncombinedOnly: true, count: 1, optional: true)` → `if(lastDestroyed)` → `moveCards(from: "trash", to: "summon", pay: "free", optional: true)`）＋ **不足部品 `FCB06-7`**（`CardPick.costEqualsLastDestroyedPlus: 1`） | Q13328「はい、召喚できます。」 |
| 2 | 「Lv2『このスピリットのアタック時』 / 疲労状態の相手のスピリット1体を破壊する。」：Lv2アタック時、疲労状態の相手スピリット1体を破壊。 | `triggered`（`onAttack` / `levels: [2]`）→ `destroy`（`rested: true, count: 1`） | 効果文 |

## CB06-029 ラヴリカバグスター

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『お互いのアタックステップ』 / このスピリットは相手によって破壊されたとき、疲労状態でフィールドに残る。」：Lv1･Lv2のお互いのアタックステップ中、相手によって破壊されたとき疲労状態でフィールドに残る。 | `reviveOnDestroy`（`levels: [1,2], scope: "self", phaseTurn: { phase: "attack", turn: "both" }, when: { byOpponent: true }, revived: { rested: true }`） | 効果文 |
| 2 | 「Lv2『相手のリフレッシュステップ』 / 回復した相手のスピリットすべては、このターンの間、アタックできない。」：Lv2の相手リフレッシュステップに回復した相手スピリットすべてに、このターン中アタック不可を付与。 | `fieldEvent`（`event: "anySpiritRefreshed", levels: [2], subjectSide: "opponent", phaseTurn: { phase: "refresh", turn: "opponent" }`）→ `timedEffect`（`duration: "turn", target: "event", content: [{ type: "cantAttack" }]`） | 効果文 |

## CB06-030 ウルフオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[紫][紫][赤][赤]】 / (この効果は手札から使用できる) / 疲労状態の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、カード名に「ファイズ」/「デルタ」を含むコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から6コスト（紫2赤2軽減）を支払い、疲労状態の相手スピリット1体を破壊し、`settleDerived` 後に破棄またはカード名に「ファイズ」/「デルタ」を含むコスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["purple","purple","red","red"] }, asSpiritEffect: true`）→ `change`（`then: destroy(rested: true, count: 1), swap: { filter: { nameContains: ["ファイズ","デルタ"], maxCost: 6 }, state: "refreshed" }`） | Q13329（【チェンジ】汎用） |
| 2 | 「Lv1･Lv2『相手によるこのスピリットの破壊時』 / 自分の手札にあるカード名に「ファイズ」を含むスピリットカード1枚を、1コスト支払って召喚できる。」：Lv1･Lv2で相手による破壊時、手札の「ファイズ」を含むスピリットカード1枚を1コスト支払って任意で召喚。 | `triggered`（`onDestroy` / `by: "opponent"` / `levels: [1,2]`）→ `moveCards`（`from: "hand", to: "summon", pick: { nameContains: "ファイズ", cardType: "spirit" }, pay: { fixed: 1 }, optional: true`） | 効果文 |

## CB06-031 ゴートオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「手札にあるこのカードは、カード名に「ファイズ」/「カイザ」/「デルタ」を含む自分のスピリットが相手によって破壊されたとき、2コスト支払って召喚できる。 / そうしたとき、破壊された自分のスピリットすべてを疲労状態でフィールドに残す。」：手札にあるこのカードは、「ファイズ」/「カイザ」/「デルタ」を含む自スピリットが相手によって破壊されたとき、2コスト支払って任意で召喚でき、そうしたとき同時に破壊された自スピリットすべて（対象名以外も含む）を疲労状態でフィールドに残す。 | `freeSummonFromHand`（`event: "ownSpiritDestroyed", cause: { destroyed: "opponent", vanished: "none" }, filter: { nameContains: ["ファイズ","カイザ","デルタ"] }, zones: ["hand"], pay: { fixed: 2 }, reviveAllDestroyedOwn: { rested: true, optional: false }`） | Q13330「はい、同時に破壊された自分のスピリットすべてが疲労状態でフィールドに残ります。」 |
| 2 | 「Lv2『このスピリットのアタック時』 / このスピリットはコア3個以下の相手のスピリットからブロックされない。」：Lv2アタック中、コア3個以下の相手スピリットからブロックされない。 | `triggered`（`onAttack` / `levels: [2]`）→ `timedEffect`（`duration: "battle", target: "self", content: [{ type: "unblockable", from: { maxCores: 3 } }]`） | 効果文 |

## CB06-032 ダークグラファイトバグスター

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 相手のライフが減るとき、相手のライフのコアはリザーブではなくトラッシュに置かれる。」：Lv1･Lv2･Lv3アタック中、相手のライフが減るとき相手のライフのコアをリザーブではなくトラッシュに置く。 | `globalConstraint`（`levels: [1,2,3], constraint: { type: "opponentLifeDamageToVoid", dest: "trash", whileAttacking: true }`） | 効果文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / コア2個以下の相手のスピリット1体を破壊する。」：Lv2･Lv3アタック時、コア2個以下の相手スピリット1体を破壊。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `destroy`（`maxCores: 2, count: 1`） | 効果文 |

## CB06-033 仮面ライダーローグ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『お互いのアタックステップ』 / このスピリットはBP比べでは破壊されず、相手の効果で疲労しない。」：Lv1･Lv2･Lv3のお互いのアタックステップ中、BP比べで破壊されず相手の効果で疲労しない。 | `constraint`（`levels: [1,2,3], phaseTurn: { phase: "attack", turn: "both" }, constraints: [{ type: "noBpCompareDestroy" }, { type: "cantExhaust", by: "opponentEffect" }]`） | 効果文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 疲労状態の相手のスピリット1体を指定してアタックできる。 / バトルしているそのスピリットが破壊されたとき、そのスピリットの[ソウルコア]以外のコアはリザーブではなくボイドに置かれる。」：Lv2･Lv3アタック時、疲労状態の相手スピリット1体を指定してアタックできる。指定アタックが成立しそのスピリットにブロックされてバトル中に破壊されたとき（相打ち含む、非指定やブロック前破壊は対象外）、そのスピリットのソウルコア以外のコアをボイドに置く。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `directAttack`（`optional: true, constraint: { type: "canDirectAttack", filter: { rested: true } }`）＋ **不足部品 `FCB06-8`**（`TimedContent` の指定アタック対象限定 `destroyedCoresToVoidExceptSoul`） | Q13331・Q13332「いいえ、置かれません。この効果は指定アタックできないと、それ以降の効果は発揮しません。」・Q13333「いいえ、置かれません。この効果で指定アタックしたスピリットにブロックされない限り、それ以降の効果は発揮しません。」・Q13334「はい、置けます。」 |

## CB06-034 仮面ライダーキバ ドガバキフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[紫][紫]】 / (この効果は手札から使用できる) / コア1個以下の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から4コスト（紫2軽減）を支払い、コア1個以下の相手スピリット1体を破壊し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["purple","purple"] }, asSpiritEffect: true`）→ `change`（`then: destroy(maxCores: 1, count: 1), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13335（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリットのコア2個を相手のリザーブに置く。 / さらに、このスピリットのアタックによって相手のライフを減らしたとき、ターンに1回、このスピリットは回復する。」：Lv2･Lv3アタック時、相手スピリットのコア2個を相手リザーブに置く。さらに自身のアタックで相手のライフを減らしたとき、ターンに1回自身を回復。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `removeCores`（`from: ["spirit"], target: "spread", count: 2, to: "reserve"`）＋ `triggered`（`onLifeDamage` / `levels: [2,3], oncePerTurn: true`）→ `refresh`（`target: "self"`） | 効果文 |

## CB06-035 仮面ライダーライジングイクサ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[紫][紫]】 / (この効果は手札から使用できる) / 相手のスピリット1体のコアを1個になるように相手のリザーブに置く。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。 / カード名に「イクサ」を含むスピリットと入れ替わっていたとき、相手のスピリットすべてのコアをそれぞれ1個になるように相手のリザーブに置く。」：フラッシュで手札から4コスト（紫2軽減）を支払い、相手スピリット1体のコアを1個になるようにリザーブへ置き、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。カード名に「イクサ」を含むスピリットと入れ替わっていたとき、相手スピリットすべてのコアをそれぞれ1個になるようにリザーブへ置く。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["purple","purple"] }, asSpiritEffect: true`）→ `change`（`then: removeCores(from: ["spirit"], target: "one", downTo: 1, to: "reserve"), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`）＋ **不足部品 `FCB06-2`**（`afterSwap: { replacedFilter: { nameContains: "イクサ" }, action: removeCores(from: ["spirit"], target: "all", downTo: 1, to: "reserve") }`） | Q13336（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリットのコア1個を相手のリザーブに置く。」：Lv2･Lv3アタック時、相手スピリット1体のコア1個を相手リザーブに置く。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `removeCores`（`from: ["spirit"], target: "one", count: 1, to: "reserve"`） | 効果文 |

## CB06-036 ブラッドスターク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：相手による自分のスピリット破壊後】 / 相手のスピリット1体のコア3個までを他の相手のスピリット1体に移動させる。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手による自スピリット破壊後バースト。相手スピリット1体のコア3個までを他の相手スピリット1体に移動させ、`settleDerived` 後に無償召喚。 | `burst`（`trigger: "ownSpiritDestroyedByOpponent"`）→ `sequence`（`moveCoresFromSpirit(maxCount: 3)` → `settleDerived` → `summonSelf(pay: "free")`） | Q13337（バースト汎用） |
| 2 | 「Lv2･Lv3 / フラッシュ『自分のアタックステップ』 / このスピリットの[ソウルコア]をアタックしている自分のスピリットに置ける。 / そうしたとき、そのスピリットに紫のシンボル1つを追加し、バトル終了時にそのスピリットを破壊する。」：Lv2･Lv3の自アタックステップのフラッシュ、自身のソウルコアをアタック中の自スピリットに任意で置け、置いたときそのスピリットに紫シンボル1つ��追加（この発生源がLv2-3で場にある間のみ有効、Lv1低下・煌臨・入れ替えで無効）し、バトル終了時にそのスピリットを破壊する（破壊は発生源の煌臨・入れ替え後も発揮）。 | `activated`（`timing: "flash", levels: [2,3], phase: "attack", turn: "own"`）→ `sequence`（`moveSoulCore(from: "self", to: "instance", destKind: "spirit", filter: { attackingOnly: true }, optional: true)` → `if(lastSuccess)` → `sequence[timedEffect(duration: "battle", target: "battleAttacker", whileEntry: true, content: [{ type: "symbolAdd", color: "purple" }]), atBattleEnd(destroy target: "battleAttacker")]`） | Q13338「はい、破壊されます。「バトル終了時に破壊する」効果はこのタイミングで発揮しています。」・Q13339「いいえ、ターンの間など、持続期間がないので、Lv1になったり、《煌臨》したり、入れ替わったら、その時点で「紫のシンボル1つを追加する」効果は無効になります。Lv1になっただけであればアタック中にLv2以上になれば再び有効になります。」 |

## CB06-037 ドラゴンオルフェノク 魔人態

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分はデッキから2枚ドローする。 / その後、自分の手札が6枚以上のとき、相手のスピリット1体のコア2個を相手のリザーブに置く。」：Lv1･Lv2･Lv3召喚時、2枚ドローし、その後自分の手札が6枚以上のとき相手スピリット1体のコア2個をリザーブに置く。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `sequence`（`draw(2)` → `if(ownHandAtLeast: 6)` → `removeCores(from: ["spirit"], target: "one", count: 2, to: "reserve")`） | 効果文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』 / このスピリットとバトルしているコスト6以下の相手のスピリット1体を破壊する。」：Lv2･Lv3アタック/ブロック時（アタック時はブロック宣言タイミング）、自身とバトルしているコスト6以下の相手スピリット1体を破壊。 | `triggered`（`onBlocked` / `onBlock` / `levels: [2,3]`）→ `destroy`（`target: "battleOpponent", maxCost: 6`） | Q13340「いいえ、違います。この効果は、アタック時の場合、ブロック宣言タイミングでブロックしたスピリットを破壊する効果です。」 |

## CB06-038 仮面ライダーダークキバ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 相手のスピリットすべてのコア2個ずつを相手のリザーブに置き、自分のライフのコア1個を自分のトラッシュに置く。 / この効果で自分のバーストは発動できない。」：Lv1･Lv2･Lv3召喚時、相手スピリットすべてのコア2個ずつを相手リザーブに置き、自分のライフのコア1個を自トラッシュに置く（このライフ減少で自分のバーストは発動できない）。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `sequence`（`removeCores(from: ["spirit"], target: "all", count: 2, to: "reserve")` → `placeCores(from: "life", to: "trash", count: 1, noOwnBurst: true)`） | 効果文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット/アルティメット1体のコア3個を相手のリザーブに置く。 / この効果で消滅したとき、自分のトラッシュの[ソウルコア]以外のコア1個を自分のライフに置ける。」：Lv2･Lv3アタック時、相手スピリット/アルティメット1体のコア3個を相手リザーブに置き、この効果で消滅したとき自トラッシュのソウルコア以外のコア1個を任意で自分のライフに置く。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `sequence`（`removeCores(from: ["spirit","ultimate"], target: "one", count: 3, to: "reserve")` → `if(lastEmptied: true)` → `placeCores(from: "trash", to: "life", count: 1, excludeSoulCore: true, optional: true)`） | 効果文 |

## CB06-039 アークオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：「オルフェノク」》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、カード名に「オルフェノク」を含む自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { nameContains: "オルフェノク" }, window: { phase: "attack", turn: "both", timing: "flash" }, from: ["hand"]`） | Q13341（《煌臨》汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨時』 / 相手のスピリットすべてのコア1個ずつを相手のトラッシュに置く。 / この効果で消滅したスピリット1体につき、自分はデッキから1枚ドローする。」：Lv1･Lv2･Lv3煌臨時、相手スピリットすべてのコア1個ずつを相手トラッシュに置き、この効果で消滅したスピリット1体につき1枚ドロー。 | `triggered`（`onKourin` / `levels: [1,2,3]`）→ `sequence`（`removeCores(from: ["spirit"], target: "all", count: 1, to: "trash")` → `draw(countCounter: { lastVanished: {} })`） | 効果文 |
| 3 | 「Lv1･Lv2･Lv3 / カード名：「アークオルフェノク」以外のカード名に「オルフェノク」を含む自分のスピリットすべてのLv1コストを0にする。」：Lv1･Lv2･Lv3の間、同名以外の「オルフェノク」を含む自スピリットすべてのLv1コストを0にする（0コアでも消滅せず0コア召喚も可。自身が相手によって破壊され0コアのスピリットが消滅したときは自分による消滅扱い）。 | `levelCostMod`（`levels: [1,2,3], target: "ownAll", nameContains: "オルフェノク", setLevel: { level: 1, value: 0 }`）＋ **不足部品 `FCB06-9`**（`levelCostMod.excludeName: "アークオルフェノク"`） | Q13342「はい、その通りです。」・Q13343「はい、召喚できます。」・Q13344「いいえ、違います。自分によって消滅したことになります。」 |

## CB06-040 仮面ライダークロノス クロニクルゲーマー

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 相手のスピリットすべてを疲労させる。 / この効果で疲労したスピリットは次の『相手のリフレッシュステップ』で回復できず、次の『自分のスタートステップ』まで、コアを取り除けない。」：Lv1･Lv2･Lv3召喚時、相手スピリットすべてを疲労させ、疲労したスピリットは次の相手リフレッシュステップで回復不可（効果回復は可）、さらに次の自分のスタートステップまでコアを取り除けない（破壊時のルールによるリザーブ移動は通常どおり）。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `sequence`（`exhaust(all: true)` → `timedEffect(duration: "nextRefresh", target: "lastTargets", content: [{ type: "cantRefresh", by: "step" }])` → `timedEffect(duration: "nextOwnStart", target: "lastTargets")`）＋ **不足部品 `FCB06-10`**（`TimedContent` の一般スピリット向け `coresProtected`） | Q13345「いいえ、次の『相手のリフレッシュステップ』で回復しないだけで、カードの効果や、それ以降の『相手のリフレッシュステップ』では回復します 。」・Q13346「はい、次の『自分のスタートステップ』までできなくなります。」・Q13347「破壊されたスピリットのコアは、通常通り、そのスピリットカードがトラッシュに置かれるときに、リザーブに置かれます。」・Q13348「はい、残せます。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 疲労状態の相手のスピリット1体を破壊できる。 / この効果で破壊したとき、このスピリットは回復する。 / この効果で破壊したスピリットの効果は発揮されない。」：Lv2･Lv3アタック時、疲労状態の相手スピリット1体を任意で破壊でき（破壊されたスピリットの効果は発揮されない）、破壊したとき自身を回復。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `sequence`（`destroy(rested: true, count: 1, optional: true, negateDestroyedEffects: true)` → `if(lastDestroyed)` → `refresh(target: "self")`） | 効果文 |

## CB06-041 ゲムデウスバグスター

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このカードを召喚するとき、自分のトラッシュにあるスピリットカード13枚を ゲームから除外しなければ召喚できない。」：このカードを召喚するとき、自トラッシュのスピリットカード13枚をゲームから除外することを追加コストとする。 | **不足部品 `FCB06-11`**（`summonExtraExclude`：`from: "trash", pick: { cardType: "spirit" }, count: 13`） | Q13349・Q13350 |
| 2 | 「Lv1･Lv2 / このスピリットが相手によってフィールドを離れるとき、相手のライフのコア1個をボイドに置くことで、疲労状態でフィールドに残る。」：Lv1･Lv2で相手によって破壊または手札・手元・デッキに戻るとき、相手ライフのコア1個をボイドに置くことで疲労状態でフィールドに残る（消滅時はLv1維持コアがなく残れないため発揮不可）。 | `reviveOnDestroy`（`levels: [1,2], scope: "self", optional: true, when: { byOpponent: true }, alsoOnReturn: "leave", revived: { rested: true }`）＋ **不足部品 `FCB06-6`**（`cost.opponentLifeOneToVoid: true`） | Q13351「このスピリットが、相手の効果やBP比べで破壊されトラッシュに置かれるときと、フィールドから手札や手元、デッキに戻るときです。消滅したときは、このスピリットにLv1コスト以上のコアがなく疲労状態でフィールドに残れないため、相手のライフのコアも減らせません。」 |
| 3 | 「Lv2『このスピリットのアタック時』 / 相手のスピリット1体のコアすべてをトラッシュに置く。 / または、相手のスピリットすべてのコアすべてを相手のリザーブに置く。」：Lv2アタック時、相手スピリット1体のコアすべてをトラッシュに置くか、相手スピリットすべてのコアすべてを相手リザーブに置くかを選ぶ。 | `triggered`（`onAttack` / `levels: [2]`）→ `chooseActionMode`（`[removeCores(from: ["spirit"], target: "one", count: "all", to: "trash"), removeCores(from: ["spirit"], target: "all", count: "all", to: "reserve")]`） | 効果文 |

## CB06-042 ホースオルフェノク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / BP8000以下の相手のスピリット1体を破壊する。 / この効果で破壊したとき、自分はデッキから1枚ドローする。」：Lv1･Lv2召喚時、BP8000以下の相手スピリット1体を破壊し、破壊したとき1枚ドロー。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `sequence`（`destroy(maxBp: 8000, count: 1)` → `if(lastDestroyed)` → `draw(1)`） | Q13352・Q13353 |
| 2 | 「Lv2 / フラッシュ『自分のターン』 / このスピリットをデッキの下に戻すことで、自分の手札/トラッシュにあるカード名：「ホースオルフェノク 疾走態」1枚を、1コスト支払って召喚する。」：Lv2の自ターンフラッシュ、自身をデッキの下に戻すことで手札/トラッシュの「ホースオルフェノク 疾走態」1枚を1コスト支払って召喚。 | `activated`（`timing: "flash", levels: [2], turn: "own"`）→ `pay`（`cost: returnSelfToDeckBottom, then: moveCards(from: ["hand","trash"], to: "summon", pick: { name: "ホースオルフェノク 疾走態" }, pay: { fixed: 1 })`） | 効果文 |

## CB06-043 仮面ライダーエボル ブラックホールフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ『お互いのアタックステップ』 / 手札にあるこのカードは、コスト8以下の相手のスピリット1体を手札に戻すことで、2コスト支払って召喚できる。」：お互いのアタックステップのフラッシュで、手札にあるこのカードはコスト8以下の相手スピリット1体を手札に戻すことで2コスト支払って召喚できる（戻し待機で召喚成立、2コストと維持コアが払えないなら「ことで」全体が不可）。 | **不足部品 `FCB06-12`**（手札からの相手スピリットバウンス付き有償フラッシュ召喚：`phase: "attack", turn: "both", bounceFilter: { maxCost: 8 }, pay: { fixed: 2 }`） | Q13354・Q13355・Q13360「対象は「手札に戻す」待機状態になるので、このカードは2コスト支払って召喚されます。」・Q13361「いいえ、できません。実際にこのカードが召喚できない場合、「ことで」効果全体が発揮できません。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』 / 相手のスピリット/アルティメット1体のコア2個を相手のリザーブに置く。 / この効果で消滅したスピリット/アルティメットはトラッシュに置くかわりに、 ゲームから除外する。」：Lv2･Lv3アタック/ブロック時、相手スピリット/アルティメット1体のコア2個をリザーブに置き、この効果で消滅した対象をトラッシュのかわりにゲームから除外する（消滅時・場離れ時効果は発揮するが、トラッシュに行かないため相手の消滅後バーストは発動不可）。 | `triggered`（`onAttack` / `onBlock` / `levels: [2,3]`）→ `removeCores`（`from: ["spirit","ultimate"], target: "one", count: 2, to: "reserve"`）＋ **不足部品 `FCB06-13`**（`removeCores.vanishTo: "excluded"`） | Q13356〜Q13358・Q13359「いいえ、消滅したスピリットがトラッシュに置かれなかったので、発動できません。」 |

## CB06-044 仮面ライダーW サイクロンジョーカー ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / ボイドからコア1個を自分のリザーブに置く。 / さらに、相手の手札が5枚以上のとき、ボイドからコア1個を自分のトラッシュに置く。」：Lv1･Lv2召喚時、ボイドからコア1個を自分のリザーブに置き、さらに相手の手札が5枚以上のときボイドからコア1個を自トラッシュに置く。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `sequence`（`placeCores(from: "void", to: "reserve", count: 1)` → `if(opponentHandAtLeast: 5)` → `placeCores(from: "void", to: "trash", count: 1)`） | Q13362〜Q13364 |
| 2 | 「Lv2『このスピリットのアタック時』 / 自分のターンの最初のアタックのとき、このスピリットは回復する。」：Lv2アタック時、自分のターンの最初のアタック（1体目のスピリット/アルティメットのアタック）のとき自身を回復。 | `triggered`（`onAttack` / `levels: [2]`）→ `if`（`cond: { firstBattleOfTurn: true }`）→ `refresh`（`target: "self"`） | Q13365「自分の「アタックステップ」になって、1体目のスピリットまたはアルティメットが行うアタックのことです。」 |

## CB06-045 仮面ライダーW サイクロンジョーカーエクストリーム ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：仮面＆コスト3以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、系統「仮面」かつコスト3以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { family: "仮面", minCost: 3 }, window: { phase: "attack", turn: "both", timing: "flash" }, from: ["hand"]`） | Q13366〜Q13369 |
| 2 | 「Lv1･Lv2『このスピリットの煌臨時』 / スピリットの「W」に《煌臨》していたとき、自分のトラッシュの[ソウルコア]をこのスピリットに置く。」：Lv1･Lv2煌臨時、カード名に「W」を含むスピリットに《煌臨》していたとき、自トラッシュのソウルコアを自身に置く。 | `triggered`（`onKourin` / `levels: [1,2]`）→ `if`（`cond: { stackedOnto: { kind: "spirit", nameContains: "W" } }`）→ `moveSoulCore`（`from: "trash", to: "instance", target: "self"`） | 効果文 |
| 3 | 「Lv2 / フラッシュ『このスピリットのアタック/ブロック時』 / ターンに1回、相手のスピリット1体を重疲労させることで、このスピリットは回復する。」：Lv2アタック/ブロック中のフラッシュ、ターンに1回相手スピリット1体を重疲労させることで自身を回復。 | `activated`（`timing: "flash", levels: [2], heading: "attackOrBlock", oncePerTurn: true`）→ `pay`（`cost: heavyExhaust(count: 1), then: refresh(target: "self")`） | Q13370（重疲労汎用） |

## CB06-046 仮面ライダーエグゼイド アクションゲーマー レベル1

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『相手によるこのスピリットの破壊時』 / 自分のデッキを上から2枚オープンできる。 / その中のカード名に「ゲーマー」を含むスピリットカード1枚を手札に加える。 / 残ったカードは破棄する。」：Lv1･Lv2で相手による破壊時、任意でデッキ上2枚をオープンし、「ゲーマー」を含むスピリットカード1枚を手札に加え、残りを破棄。 | `triggered`（`onDestroy` / `by: "opponent"` / `levels: [1,2]`）→ `revealAndPick`（`count: 2, optional: true, picks: [{ cardType: "spirit", nameContains: "ゲーマー", count: 1 }], rest: "trash"`） | 効果文 |

## CB06-047 仮面ライダーエグゼイド アクションゲーマー レベル2 ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / ボイドからコア1個を自分のトラッシュに置く。」：Lv1･Lv2･Lv3召喚時、ボイドからコア1個を自トラッシュに置く。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `placeCores`（`from: "void", to: "trash", count: 1`） | Q13371「はい、その通りです。」 |

## CB06-048 仮面ライダースナイプ シューティングゲーマー レベル2

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットのアタック時』 / ボイドからコア1個をカード名に「エグゼイド」を含む自分のスピリットか、自分のトラッシュに置く。」：Lv1･Lv2アタック時、ボイドからコア1個を「エグゼイド」を含む自スピリット1体か自トラッシュのいずれかに置く。 | `triggered`（`onAttack` / `levels: [1,2]`）→ `chooseActionMode`（`[placeCores(from: "void", to: "spirit", filter: { nameContains: "エグゼイド" }, count: 1), placeCores(from: "void", to: "trash", count: 1)]`） | 効果文 |

## CB06-049 仮面ライダーブレイブ クエストゲーマー レベル2

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 相手のネクサス1つを手札に戻す。 / カード名に「エグゼイド」を含む自分のスピリットがいるとき、かわりに、相手のネクサス1つをデッキの下に戻す。」：Lv1･Lv2･Lv3召喚時、「エグゼイド」を含む自スピリットがいれば相手ネクサス1つをデッキの下に戻し、いなければ手札に戻す。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `if`（`cond: { ownSpiritMatches: { nameContains: "エグゼイド" } }, then: return(kind: "nexus", to: "deckBottom", count: 1), else: return(kind: "nexus", to: "hand", count: 1)`） | 効果文 |

## CB06-050 仮面ライダーレーザー バイクゲーマー レベル2

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / フラッシュ『お互いのアタックステップ』 / このスピリットを疲労させることで、カード名：「仮面ライダーレーザー バイクゲーマー レベル2」以外の系統：「仮面」を持つ自分のスピリット1体を回復させ、このターンの間、そのスピリットをBP+3000する。」：Lv1･Lv2でお互いのアタックステップのフラッシュ、自身を疲労させることで同名以外の系統「仮面」の自スピリット1体を回復させ、このターン中BP+3000する。 | `activated`（`timing: "flash", levels: [1,2], phase: "attack", turn: "both"`）→ `pay`（`cost: exhaustSelf, then: sequence[refresh(filter: { family: "仮面", excludeName: "仮面ライダーレーザー バイクゲーマー レベル2" }, count: 1), timedEffect(duration: "turn", target: "lastTargets", content: [{ type: "bp", amount: 3000 }])]`） | 効果文 |

## CB06-051 仮面ライダーエグゼイド ハンターアクションゲーマー レベル5

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から2枚オープンできる。 / その中のカード名に「ゲーマー」を含むコスト6以下のスピリットカード1枚を、1コスト支払って召喚できる。 / 残ったカードは破棄する。」：Lv1･Lv2召喚時、任意でデッキ上2枚をオープンし、「ゲーマー」を含むコスト6以下のスピリットカード1枚を1コスト支払って任意で召喚し、残りを破棄。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `revealAndPick`（`count: 2, optional: true, picks: [{ cardType: "spirit", nameContains: "ゲーマー", maxCost: 6, count: 1, dest: "summon", pay: { fixed: 1 }, optional: true }], rest: "trash"`） | 効果文 |
| 2 | 「Lv2 / カード名に「エグゼイド」/「ブレイブ」/「スナイプ」/「レーザー」を含む自分のスピリットすべてに“『このスピリットのアタック/ブロック時』このスピリットをBP+3000する”を与える。」：Lv2の間、指定4名を含む自スピリットすべてに『アタック/ブロック時』BP+3000を付与。 | `effectGrant`（`levels: [2], filter: { nameContains: ["エグゼイド","ブレイブ","スナイプ","レーザー"] }, grant: triggered(onAttack / onBlock → timedEffect(duration: "battle", target: "self", content: [{ type: "bp", amount: 3000 }]))`） | 効果文 |

## CB06-052 仮面ライダースナイプ ハンターシューティングゲーマー レベル5

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3 / カード名に「エグゼイド」/「ブレイブ」/「スナイプ」/「レーザー」を含む自分のスピリットすべてに“【超装甲：赤/白】このスピリットは、相手の赤/白のスピリット/アルティメット/ネクサス/マジックの効果を受けない”を与える。」：Lv1･Lv2･Lv3の間、指定4名を含む自スピリットすべてに【超装甲：赤/白】を付与。 | `keywordGrant`（`levels: [1,2,3], filter: { nameContains: ["エグゼイド","ブレイブ","スナイプ","レーザー"] }, keyword: "chouSoko", colors: ["red","white"]`） | Q13372（【超装甲】汎用） |
| 2 | 「Lv2･Lv3『相手のアタックステップ』 / 相手のスピリットがアタックしたとき、ボイドからコア1個をこのスピリットに置き、このスピリットは回復する。」：Lv2･Lv3の相手アタックステップ中、相手スピリットがアタックしたとき、ボイドからコア1個を自身に置き、自身を回復。 | `fieldEvent`（`event: "anySpiritAttacked", levels: [2,3], subjectSide: "opponent", phaseTurn: { phase: "attack", turn: "opponent" }`）→ `sequence`（`placeCores(from: "void", to: "spirit", target: "self", count: 1)` → `refresh(target: "self")`） | 効果文 |

## CB06-053 仮面ライダーブレイブ ハンタークエストゲーマー レベル5

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / このターンの間、このスピリットはブロックされない。」：Lv1･Lv2･Lv3召喚時、このターン中自身はブロックされない。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `timedEffect`（`duration: "turn", target: "self", content: [{ type: "unblockable" }]`） | 効果文 |
| 2 | 「Lv2･Lv3 / カード名に「エグゼイド」/「ブレイブ」/「スナイプ」/「レーザー」を含む自分のスピリットすべてに“『このスピリットのアタック時』相手のスピリット1体を手札に戻す”を与える。」：Lv2･Lv3の間、指定4名を含む自スピリットすべてに『アタック時』相手スピリット1体手札戻しを付与。 | `effectGrant`（`levels: [2,3], filter: { nameContains: ["エグゼイド","ブレイブ","スナイプ","レーザー"] }, grant: triggered(onAttack → return(kind: "spirit", to: "hand", count: 1))`） | 効果文 |

## CB06-054 仮面ライダーレーザー ハンターバイクゲーマー レベル5

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / カード名に「エグゼイド」/「ブレイブ」/「スナイプ」/「レーザー」を含む自分のスピリットすべてに“『相手のアタックステップ』このスピリットは疲労状態でブロックできる”を与える。」：Lv1･Lv2の間、指定4名を含む自スピリットすべてに『相手のアタックステップ』疲労状態ブロック可を付与。 | `constraintGrant`（`levels: [1,2], filter: { nameContains: ["エグゼイド","ブレイブ","スナイプ","レーザー"] }, phaseTurn: { phase: "attack", turn: "opponent" }, constraint: { type: "canBlockWhileRested" }`） | 効果文 |
| 2 | 「Lv2【超装甲：紫/緑/青】 / このスピリットは、相手の紫/緑/青のスピリット/アルティメット/ネクサス/マジックの効果を受けない。」：Lv2で【超装甲：紫/緑/青】を持つ。 | `keyword`（`levels: [2], keyword: "chouSoko", colors: ["purple","green","blue"]`） | Q13373（【超装甲】汎用） |

## CB06-055 仮面ライダー電王 ソードフォーム ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト5[白][白][白]】 / (この効果は手札から使用できる) / 相手のスピリット1体を手札に戻すことで、ボイドからコア1個を自分のトラッシュに置く。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。」：フラッシュで手札から5コスト（白3軽減）を支払い、相手スピリット1体を手札に戻すことでボイドからコア1個を自トラッシュに置き、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え（手札に戻せる相手スピリットがいない場合「ことで」不成立となり入れ替えもできず破棄される）。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 5, reduction: ["white","white","white"] }, asSpiritEffect: true`）→ `change`（`then: pay(cost: return(kind: "spirit", to: "hand", count: 1), then: placeCores(from: "void", to: "trash", count: 1)), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13374（【チェンジ】汎用）・Q13375「このカードの【チェンジ】は「することで」効果なので、ボイドからコア1個を自分のトラッシュに置くこともできず、「この効果発揮後」以降の効果も発揮できないため【チェンジ】の解決を終え、このカードはトラッシュに置かれます。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット1体を手札に戻す。」：Lv2･Lv3アタック時、相手スピリット1体を手札に戻す。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `return`（`kind: "spirit", to: "hand", count: 1`） | 効果文 |

## CB06-056 仮面ライダースナイプ シミュレーションゲーマー レベル50

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[白][白]】 / (この効果は手札から使用できる) / このバトルの間、アタックしている系統：「仮面」を持つ自分のスピリットはブロックされない。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。」：フラッシュで手札から4コスト（白2軽減）を支払い、このバトル中アタックしている系統「仮面」の自スピリットをブロック不可にし、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["white","white"] }, asSpiritEffect: true`）→ `change`（`then: timedEffect(duration: "battle", target: "battleAttacker", filter: { family: "仮面" }, content: [{ type: "unblockable" }]), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13376（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のバースト1つを破棄し、このバトルの間、このスピリットは相手のスピリットの効果を受けない。」：Lv2･Lv3アタック時、相手のバースト1つを破棄し、このバトル中自身に相手スピリットの効果耐性を付与。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `sequence`（`discardBurst(side: "opponent")` → `timedEffect(duration: "battle", target: "self", content: [{ type: "immune", against: ["spirit"] }])`） | 効果文 |

## CB06-057 仮面ライダーレーザーターボ バイクゲーマー レベル0

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のライフが2以下の間、手札にあるこのカードをコスト0にする。」：自分のライフが2以下の間、手札にあるこのカードのコストを0にする。 | `costMod`（`mode: "set", scope: "self", zones: ["hand"], setTo: 0, condition: { ownLifeAtMost: 2 }`） | 効果文 |
| 2 | 「トラッシュにあるこのカードは、カード名：「仮面ライダーレーザーターボ バイクゲーマー レベル0」以外のカード名に「レーザー」を含む自分のスピリットが相手によって破壊されたとき、1コスト支払って召喚できる。」：トラッシュにあるこのカードは、同名以外の「レーザー」を含む自スピリットが相手によって破壊されたとき、1コスト支払って任意で召喚できる。 | `freeSummonFromHand`（`event: "ownSpiritDestroyed", cause: { destroyed: "opponent", vanished: "none" }, filter: { nameContains: "レーザー", excludeName: "仮面ライダーレーザーターボ バイクゲーマー レベル0" }, zones: ["trash"], pay: { fixed: 1 }`） | 効果文 |
| 3 | 「Lv1･Lv2『このスピリットの召喚時』 / 相手のスピリット1体を手札に戻す。 / さらに、『相手のアタックステップ』なら、このバトルが終了したとき、アタックステップを終了する。」：Lv1･Lv2召喚時、相手スピリット1体を手札に戻し、さらに相手のアタックステップ中ならこのバトル終了時にアタックステップを終了する。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `sequence`（`return(kind: "spirit", to: "hand", count: 1)` → `if(opponentAttackStepNow: true)` → `endAttackStepAfterBattle`） | 効果文 |

## CB06-058 仮面ライダーパラドクス パズルゲーマー レベル50

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：相手のスピリット/アルティメットのアタック後】 / 自分か相手のデッキを上から3枚オープンできる。 / その中のカードを好きなだけデッキの下に戻す。 / 残ったカードは好きな順番でデッキの上に戻す。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手スピリット/アルティメットのアタック後バースト。任意で自分か相手のデッキ上3枚をオープンし、好きなだけデッキの下に戻し残りを好きな順番でデッキの上に戻す。`settleDerived` 後に無償召喚。 | `burst`（`trigger: "opponentAttack"`）→ `sequence`（`revealAndPick(deckSide: "choose", count: 3, optional: true, picks: [{ count: "any", dest: "deckBottom" }], rest: "deckTopOrdered")` → `settleDerived` → `summonSelf(pay: "free")`） | Q13377（バースト汎用） |
| 2 | 「Lv2『このスピリットのアタック/ブロック時』 / バトル終了時、このスピリットを手札に戻すことで、セットしている自分のカード名：「仮面ライダーパラドクス ファイターゲーマー レベル50」をバースト条件を無視して発動できる。」：Lv2アタック/ブロック時、バトル終了時に自身を手札に戻すことで、セット中の自分の「仮面ライダーパラドクス ファイターゲーマー レベル50」をバースト条件を無視して任意で発動。 | `triggered`（`onAttack` / `onBlock` / `levels: [2]`）→ `atBattleEnd`（`pay(cost: returnSelfToHand, then: activateBurstIgnoringCondition(filter: { name: "仮面ライダーパラドクス ファイターゲーマー レベル50" }, optional: true))`） | 効果文 |

## CB06-059 仮面ライダーパラドクス ファイターゲーマー レベル50

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：相手の『このスピリットの召喚/煌臨時』発揮後】 / 相手のスピリット1体をデッキの下に戻す。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手の『召喚/煌臨時』発揮後バースト。相手スピリット1体をデッキの下に戻し、`settleDerived` 後に無償召喚。 | `burst`（`trigger: "opponentSummonOrKourinEffect"`）→ `sequence`（`return(kind: "spirit", to: "deckBottom", count: 1)` → `settleDerived` → `summonSelf(pay: "free")`） | Q13378（バースト汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』 / バトル終了時、このスピリットを手札に戻すことで、セットしている自分のカード名：「仮面ライダーパラドクス パズルゲーマー レベル50」をバースト条件を無視して発動できる。」：Lv2･Lv3アタック/ブロック時、バトル終了時に自身を手札に戻すことで、セット中の自分の「仮面ライダーパラドクス パズルゲーマー レベル50」をバースト条件を無視して任意で発動。 | `triggered`（`onAttack` / `onBlock` / `levels: [2,3]`）→ `atBattleEnd`（`pay(cost: returnSelfToHand, then: activateBurstIgnoringCondition(filter: { name: "仮面ライダーパラドクス パズルゲーマー レベル50" }, optional: true))`） | 効果文 |

## CB06-060 仮面ライダーブレイブ ファンタジーゲーマー レベル50

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[白][白][神]】 / (この効果は手札から使用できる) / 相手のスピリット1体をデッキの下に戻す。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から6コスト（白2神1軽減）を支払い、相手スピリット1体をデッキの下に戻し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["white","white","god"] }, asSpiritEffect: true`）→ `change`（`then: return(kind: "spirit", to: "deckBottom", count: 1), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13379（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』 / 相手のスピリット1体を手札に戻し、ボイドからコア1個をこのスピリットに置く。」：Lv2･Lv3アタック/ブロック時、相手スピリット1体を手札に戻し、ボイドからコア1個を自身に置く。 | `triggered`（`onAttack` / `onBlock` / `levels: [2,3]`）→ `sequence`（`return(kind: "spirit", to: "hand", count: 1)` → `placeCores(from: "void", to: "spirit", target: "self", count: 1)`） | 効果文 |

## CB06-061 仮面ライダーエグゼイド マキシマムゲーマー レベル99

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[白][白][神]】 / (この効果は手札から使用できる) / 相手のスピリット/アルティメット1体を手札に戻す。 / カード名に「エグゼイド」を含む自分のスピリットがいるとき、かわりに、相手のスピリット/アルティメット1体をデッキの下に戻す。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。」：フラッシュで手札から4コスト（白2神1軽減）を支払い、「エグゼイド」を含む自スピリットがいれば相手スピリット/アルティメット1体をデッキの下に、いなければ手札に戻し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["white","white","god"] }, asSpiritEffect: true`）→ `change`（`then: if(cond: { ownSpiritMatches: { nameContains: "エグゼイド" } }, then: return(kinds: ["spirit","ultimate"], to: "deckBottom", count: 1), else: return(kinds: ["spirit","ultimate"], to: "hand", count: 1)), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13380（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット1体を手札に戻す。」：Lv2･Lv3アタック時、相手スピリット1体を手札に戻す。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `return`（`kind: "spirit", to: "hand", count: 1`） | 効果文 |

## CB06-062 仮面ライダーパラドクス パーフェクトノックアウトゲーマー レベル99

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[白][白][神]】 / (この効果は手札から使用できる) / ブレイヴのコストを無視して、コスト6以下の相手のスピリットすべてを手札に戻す。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から6コスト（白2神1軽減）を支払い、ブレイヴのコストを無視してコスト6以下の相手スピリットすべてを手札に戻し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["white","white","god"] }, asSpiritEffect: true`）→ `change`（`then: return(kind: "spirit", maxCost: 6, ignoreBraveCost: true, to: "hand", all: true), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13381（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のバーストがセットされている間、このスピリットはブロックされない。」：Lv2･Lv3アタック中、自分のバーストがセットされている間ブロックされない。 | `constraint`（`levels: [2,3], whileAttacking: true, condition: { ownBurstSet: true }, constraint: { type: "unblockable" }`） | 効果文 |

## CB06-063 仮面ライダー電王 超クライマックスフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：「電王」＆コスト8以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、カード名に「電王」を含みコスト8以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { nameContains: "電王", minCost: 8 }, window: { phase: "attack", turn: "both", timing: "flash" }, from: ["hand"]`） | Q13382（《煌臨》汎用） |
| 2 | 「Lv1･Lv2･Lv3 / このスピリットは白のブレイヴ5つまでと合体でき、このスピリットのシンボルが5つ以上の間、このスピリットはブロックされない。」：Lv1･Lv2･Lv3の間、白を含むブレイヴ5つまでと合体でき（2つ以上合体時はすべて白を含む必要あり、効果喪失時は1つ残し分離）、自身のシンボルが5つ以上の間ブロックされない。 | `constraint`（`levels: [1,2,3], constraints: [{ type: "combineLimit", limit: 5, braveColors: ["white"] }, { type: "unblockable", condition: { count: "selfSymbols", atLeast: 5 } }]`） | Q13383「いいえ、できません。この効果で、ブレイヴ2つ以上と合体するときは、すべて白を含むブレイヴでなければいけません。」・Q13384〜Q13386 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットのブレイヴ1つにつき、相手のスピリット1体をデッキの上か下に戻す。」：Lv2･Lv3アタック時、自身に合体しているブレイヴ1つにつき相手スピリット1体をデッキの上か下に戻す。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `return`（`kind: "spirit", to: "deckTopOrBottom", countCounter: "selfBraveCount"`） | 効果文 |

## CB06-064 仮面ライダーゲンム アクションゲーマー レベル0

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のライフが2以下の間、手札にあるこのカードをコスト0にする。」：自分のライフが2以下の間、手札にあるこのカードのコストを0にする。 | `costMod`（`mode: "set", scope: "self", zones: ["hand"], setTo: 0, condition: { ownLifeAtMost: 2 }`） | Q13387・Q13388 |
| 2 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から4枚オープンできる。 / その中のカード名に「ゲーマー」を含むスピリットカード1枚と、カード名に「檀黎斗」を含むネクサスカード1枚を手札に加える。 / 残ったカードは破棄する。」：Lv1･Lv2召喚時、任意でデッキ上4枚をオープンし、「ゲーマー」を含むスピリットカード1枚と「檀黎斗」を含むネクサスカード1枚を手札に加え、残りを破棄。 | `triggered`（`onSummon` / `levels: [1,2]`）→ `revealAndPick`（`count: 4, optional: true, picks: [{ cardType: "spirit", nameContains: "ゲーマー", count: 1 }, { cardType: "nexus", nameContains: "檀黎斗", count: 1 }], rest: "trash"`） | 効果文 |
| 3 | 「Lv2『このスピリットのアタック/ブロック時』 / 相手のスピリット1体のコアを、1つ下のLvコストと同じになるようにリザーブに置く。」：Lv2アタック/ブロック時、相手スピリット1体のコアを1つ下のLvコストと同数になるようにリザーブへ置く（Lv1対象は1つ下のLvがないため0個）。 | `triggered`（`onAttack` / `onBlock` / `levels: [2]`）→ `removeCores`（`from: ["spirit"], target: "one", count: "toLowerLevel", to: "reserve"`） | Q13389「1つ下のLvは存在しないので、コアは1つもリザーブに置けません。」 |

## CB06-065 仮面ライダーゲンム ゾンビアクションゲーマー レベルX-0

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のトラッシュにあるこのカードは、『お互いのエンドステップ』に3コスト支払って召喚できる。」：自トラッシュにあるこのカードは、お互いのエンドステップに3コスト支払って任意で召喚できる。 | **不足部品 `FCB06-14`**（`trashSummonAtEndStep` の `turn: "both", pay: { fixed: 3 }` 対応） | Q13390・Q13391 |
| 2 | 「フラッシュ： / 【チェンジ：コスト4[白][紫]】 / (この効果は手札から使用できる) / コスト6以下の疲労状態の相手のスピリット1体を破壊する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から4コスト（白1紫1軽減）を支払い、コスト6以下の疲労状態の相手スピリット1体を破壊し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["white","purple"] }, asSpiritEffect: true`）→ `change`（`then: destroy(maxCost: 6, rested: true, count: 1), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13392（【チェンジ】汎用） |

## CB06-066 仮面ライダービルド キードラゴンフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト4[黄][青]】 / (この効果は手札から使用できる) / 相手のスピリット1体を指定する。 / このターンの間、そのスピリットはアタック/ブロックできない。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から4コスト（黄1青1軽減）を支払い、相手スピリット1体を指定してこのターン中アタック/ブロック不可を付与し、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 4, reduction: ["yellow","blue"] }, asSpiritEffect: true`）→ `change`（`then: timedEffect(duration: "turn", side: "opponent", count: 1, content: [{ type: "cantAttack" }, { type: "cantBlock" }]), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13393〜Q13395 |
| 2 | 「Lv1･Lv2 / このスピリットのシンボルは青としても扱う。」：Lv1･Lv2で自身のシンボルを黄と同時に青としても扱う（シンボル1つで軽減できるのはどちらか1色のみ）。 | `colorAs`（`levels: [1,2], target: "self", symbolOnly: true, colors: ["blue"]`） | Q13396「いいえ、軽減できるのはどちらか1つの色だけです。」 |
| 3 | 「Lv2『このスピリットのアタック時』 / コスト5以下の相手のスピリット1体を破壊する。」：Lv2アタック時、コスト5以下の相手スピリット1体を破壊。 | `triggered`（`onAttack` / `levels: [2]`）→ `destroy`（`maxCost: 5, count: 1`） | 効果文 |

## CB06-067 仮面ライダークローズマグマ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：コスト6以上》『自分のアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：自アタックステップのフラッシュでソウルコアをトラッシュに置き、コスト6以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { minCost: 6 }, window: { phase: "attack", turn: "own", timing: "flash" }, from: ["hand"]`） | Q13397〜Q13399 |
| 2 | 「Lv1･Lv2『このスピリットのアタック時』 / このスピリットをBP+10000する。 / さらに、カード名に「ビルド」/「クローズ」/「グリス」を含む煌臨元カード1枚につき、このスピリットをBP+10000する。」：Lv1･Lv2アタック時、自身をBP+10000し、さらに両陣営のすべてのスピリット/アルティメットにある「ビルド」/「クローズ」/「グリス」を含む煌臨元カード1枚につきBP+10000。 | `triggered`（`onAttack` / `levels: [1,2]`）→ `sequence`（`timedEffect(duration: "battle", target: "self", content: [{ type: "bp", amount: 10000 }])` → `timedEffect(duration: "battle", target: "self", content: [{ type: "bp", amount: 10000 }])`）＋ **不足部品 `FCB06-15`**（`EffectCounter.allFieldKourinOrigins: { nameContains: ["ビルド","クローズ","グリス"] }`） | Q13404「はい、その通りです。」 |
| 3 | 「Lv2『このスピリットのアタック時』 / バトル終了時、相手のライフのコア1個を相手のトラッシュに置く。」：Lv2アタック時、バトル終了時に相手ライフのコア1個を相手トラッシュに置く。 | `triggered`（`onAttack` / `levels: [2]`）→ `atBattleEnd`（`lifeCrush(count: 1, dest: "trash")`） | 効果文 |

## CB06-068 仮面ライダーグリスブリザード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：コスト4以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、コスト4以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { minCost: 4 }, window: { phase: "attack", turn: "both", timing: "flash" }, from: ["hand"]`） | Q13400〜Q13402 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨時』 / 最もコストの高い相手のスピリット1体を破壊する。 / さらに、コスト6以下のスピリットに《煌臨》していたとき、このターンのエンドステップにこのスピリットを破壊する。」：Lv1･Lv2･Lv3煌臨時、最もコストの高い相手スピリット1体を破壊し、コスト6以下のスピリットに《煌臨》していたとき、このターンのエンドステップに自身を破壊（更に煌臨・別スピリット入れ替えしても破壊、アルティメットなら破壊されない）。 | `triggered`（`onKourin` / `levels: [1,2,3]`）→ `sequence`（`destroy(highestCost: true, count: 1)` → `if` → `atEndStep(destroySelf)`）＋ **不足部品 `FCB06-16`**（`IfCond.stackedOnto.maxCost: 6`） | Q13403「はい、破壊されます。ただし、アルティメットになっていたら、破壊されません。」 |
| 3 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / カード名に「グリス」を含む煌臨元カード1枚を破棄することで、このバトルの間、このスピリットはブロックされない。」：Lv2･Lv3アタック中のフラッシュ、対象にできる両陣営のスピリット/アルティメットにある「グリス」を含む煌臨元カード1枚を破棄することで、このバトル中自身はブロックされない。 | `activated`（`timing: "flash", levels: [2,3], heading: "attack"`）→ `pay`（`cost: moveKourinOrigin(pick: { nameContains: "グリス" }, count: { kind: "exact", count: 1 }, dest: { to: "trash" }), then: timedEffect(duration: "battle", target: "self", content: [{ type: "unblockable" }])`）＋ **不足部品 `FCB06-17`**（`KourinOriginHost: "anyField"`） | Q13407「はい、その煌臨元カードがあるスピリット/アルティメットが対象にできれば、破棄できます。」 |

## CB06-069 キバットバットIII世

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1『このブレイヴの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中のカード名に「キバ」を含むカード1枚を手札に加える。 / 残ったカードは破棄する。」：Lv1召喚時、任意でデッキ上3枚をオープンし、「キバ」を含むカード1枚を手札に加え、残りを破棄。 | `triggered`（`onSummon` / `levels: [1]`）→ `revealAndPick`（`count: 3, optional: true, picks: [{ nameContains: "キバ", count: 1 }], rest: "trash"`） | 効果文 |
| 2 | 「Lv1 / スピリット状態のこのブレイヴは、カード名に「キバ」を含むカードの【チェンジ】で入れ替えられる。 / そうしたとき、このブレイヴは手札に戻らず、入れ替えたスピリットに合体できる。」：Lv1でスピリット状態のこのブレイヴは、「キバ」を含むカードの【チェンジ】の入れ替え対象にでき（系統・コスト条件無視）、入れ替えたとき手札に戻らず任意で入れ替えたスピリットに合体できる（合体しない場合は手札に戻る、合体しても召喚時効果は発揮しない）。 | `constraint`（`levels: [1], whileSpirit: true, constraint: { type: "allowChangeSwapAsBrave" }`）＋ **不足部品 `FCB06-18`**（`nameContains: "キバ", combineAfterSwap: true`） | Q20999「はい、入れ替えられます。」・Q21000「いいえ、合体しない場合は、手札に戻ります。」・Q21001「いいえ、発揮されません。これはブレイヴを召喚する効果ではありません。」 |
| 3 | 「【合体中】 / 自分の【チェンジ】で入れ替えるとき、このブレイヴをコスト0にする。」：合体中、自分の【チェンジ】で入れ替えるときのコスト判定のみこのブレイヴのコストを0として扱う。 | `globalConstraint`（`whileCombined: true, constraint: { type: "changeSwapBraveCostZero" }`） | 効果文 |

## CB06-070 モモタロス ［2］

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「手札/手元にあるこのカードは、カード名に「電王」を含む自分のスピリットを召喚/《煌臨》したとき、1コスト支払って召喚できる。」：手札/手元にあるこのカードは、「電王」を含む自スピリットを召喚または《煌臨》したとき、1コスト支払って任意で召喚できる。 | `freeSummonFromHand`（`event: "ownSpiritSummoned", subjectFilter: { nameContains: "電王" }, summonedBy: "any", zones: ["hand","tegamoto"], pay: { fixed: 1 }`）＋ `freeSummonFromHand`（`event: "ownKourinStacked", subjectFilter: { nameContains: "電王" }, zones: ["hand","tegamoto"], pay: { fixed: 1 }`） | Q21002「はい、その通りです。」 |
| 2 | 「【合体中】 / 自分の【チェンジ】で入れ替えるとき、このブレイヴをコスト0にする。」：合体中、自分の【チェンジ】で入れ替えるときのコスト判定のみこのブレイヴのコストを0として扱う。 | `globalConstraint`（`whileCombined: true, constraint: { type: "changeSwapBraveCostZero" }`） | 効果文 |
| 3 | 「【合体中】『このスピリットのアタック時』 / このスピリットの効果で相手のスピリットを手札/デッキに戻したとき、ターンに1回、このスピリットは回復する。」：合体中でアタック中、このスピリットの効果で相手スピリットを手札/デッキに戻したとき、ターンに1回自身を回復。 | `fieldEvent`（`event: "opponentSpiritReturnedByOwnSpirit", whileCombined: true, whileAttacking: true, oncePerTurn: true`）→ `refresh`（`target: "self"`） | 効果文 |

## CB06-071 オートバジン ビークルモード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / フラッシュ『お互いのアタックステップ』 / このネクサスを手札に戻すことで、手札にあるカード名：「オートバジン バトルモード」1枚を、コストを支払わずに召喚する。」：Lv1･Lv2でお互いのアタックステップのフラッシュ、自身を手札に戻すことで手札の「オートバジン バトルモード」1枚を無償召喚。 | `activated`（`timing: "flash", levels: [1,2], phase: "attack", turn: "both"`）→ `pay`（`cost: returnSelfToHand, then: moveCards(from: "hand", to: "summon", pick: { name: "オートバジン バトルモード" }, pay: "free")`） | 効果文 |
| 2 | 「Lv2『自分のアタックステップ』 / 自分のターンの最初のアタックのとき、アタックしているスピリットは、相手のスピリット1体を指定してアタックできる。」：Lv2の自アタックステップ中、自分のターンの最初のアタック（1体目のスピリット/アルティメットのアタック）のとき、アタックしているスピリットは相手スピリット1体（疲労状態も可）を指定してアタックできる。 | `constraintGrant`（`levels: [2], phaseTurn: { phase: "attack", turn: "own" }, target: "ownAll", constraint: { type: "canDirectAttack", firstAttackOfTurnOnly: true }`） | Q23762「自分の「アタックステップ」になって、1体目のスピリットまたはアルティメットが行うアタックのことです。」・Q23763「はい、指定してアタックできます。」 |

## CB06-072 スマートブレイン社

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『自分のドローステップ』 / 自分の手札にあるカード名に「オルフェノク」/「ファイズ」/「カイザ」/「デルタ」を含むカード1枚を破棄することで、ドローの枚数を+2枚する。 / この効果は重複しない。」：Lv1･Lv2の自ドローステップ（ドロー前）、手札の指定名カード1枚を破棄することでドロー枚数を+2枚する（同名重複不可・2枚破棄して+4枚不可・ドロー後の破棄不可）。 | `step`（`phase: "draw", turn: "own", levels: [1,2], uniqueByName: true`）→ `pay`（`cost: discardHand(pick: { nameContains: ["オルフェノク","ファイズ","カイザ","デルタ"] }, count: 1), then: drawBonus(2)`） | Q23764「いいえ、できません。」・Q23765「いいえ、できません。「重複しない」効果は1度に1回しか発揮しません。」・Q23766「いいえ、破棄できません。」・Q29227「いいえ、できません。」 |
| 2 | 「Lv2 / このネクサスの色とシンボルは赤としても扱う。」：Lv2で自身の色とシンボルを紫と同時に赤としても扱う（シンボル1つで軽減できるのはどちらか1色のみ）。 | `colorAs`（`levels: [2], target: "self", colors: ["red"], alsoSymbol: true`） | Q23767「いいえ、紫であると同時に赤としても扱うようになります。」・Q23768「いいえ、軽減できるのはどちらか1つの色だけです。」 |

## CB06-073 キャッスルドラン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / フラッシュ『自分のアタックステップ』 / このネクサスを疲労させることで、手札にあるカード名に「ガルル」/「バッシャー」/「ドッガ」/「エンペラー」を含むカード1枚の【チェンジ】を、コストを支払わずに使用する。」：Lv1･Lv2の自アタックステップのフラッシュ、自身を疲労させることで手札の「ガルル」/「バッシャー」/「ドッガ」/「エンペラー」を含むカード1枚の【チェンジ】をコストを支払わずに使用。 | `activated`（`timing: "flash", levels: [1,2], phase: "attack", turn: "own"`）→ `pay`（`cost: exhaustSelf, then: useChangeFree(from: "hand", swapMode: "normal", pick: { nameContains: ["ガルル","バッシャー","ドッガ","エンペラー"] })`） | 効果文 |
| 2 | 「Lv2『自分のアタックステップ開始時』 / このターンの間、このネクサスは、ネクサスとしての効果を発揮せず“コスト6/系統：「古竜」/<1>Lv1 BP10000/効果の記述なし”のスピリットとして扱える。」：Lv2の自アタックステップ開始時、任意でこのターン中ネクサス効果を発揮せずコスト6・系統「古竜」・Lv1(1)BP10000のバニラスピリットとして扱う（スピリット対象効果を受けネクサス対象効果は受けず、コア2個以上でもLv1、0個で消滅、合体・《煌臨》・【チェンジ】入れ替え不可）。 | `step`（`phase: "attackStart", turn: "own", levels: [2], optional: true`）→ `treatOwnNexusesAsSpiritsThisTurn`（`target: "self", cost: 6, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 10000 }]`） | Q23769「はい、スピリットを対象とした効果を受けます。ネクサスを対象とした効果は受けません。」・Q23770「いいえ、このネクサスのLvコストは関係なく、コアを何個置いても、Lv1です。」・Q23771「コアが0個になったら、Lv1に必要なコアがないスピリットとして消滅します。」・Q23794「いいえ、この効果でスピリットとして扱っているネクサスに対し、合体や《煌臨》、【チェンジ】で入れ替えることはできません。」 |

## CB06-074 ゲームエリア

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「手札にあるこのカードは、カード名に「ゲーマー」を含む自分のスピリットが召喚されたか、手札から入れ替わったとき、コストを支払わずに配置できる。」：手札にあるこのカードは、「ゲーマー」を含む自スピリットが召喚されたとき、または手札から入れ替わったとき（【チェンジ】等の入れ替え完了直後の誘発列で、複数枚手札にあるときは1枚ずつ確認）、コストを支払わずに任意で配置できる。 | **不足部品 `FCB06-19`**（手札からのネクサス無償配置誘発：`events: ["ownSpiritSummoned","ownSpiritSwappedFromHand"], subjectFilter: { nameContains: "ゲーマー" }, pay: "free"`） | （手札入れ替え完了時の誘発列・複数枚1枚ずつ確認は既存の召喚時手札誘発と同一規則） |
| 2 | 「Lv1･Lv2 / カード名に「ゲーマー」を含む自分のスピリットすべてをBP+2000する。」：Lv1･Lv2の間、「ゲーマー」を含む自スピリットすべてをBP+2000。 | `aura`（`levels: [1,2], filter: { nameContains: "ゲーマー" }, bp: 2000`） | 効果文 |
| 3 | 「Lv2『お互いのアタックステップ』 / 自分がカード名に「ゲーマー」を含むカードを《煌臨》するとき、自分のスピリットすべてのコストを+2する。」：Lv2のお互いのアタックステップ中、自分が「ゲーマー」を含むカードを《煌臨》するとき、自スピリットすべてのコストを+2として扱う。 | `kourinTargetCostAs`（`levels: [2], costAs: { cost: { add: 2 }, target: "ownAll", targetFilter: {}, kourinCardFilter: { nameContains: "ゲーマー" }, phaseTurn: { phase: "attack", turn: "both" }, whileAttacking: false }`） | 効果文 |

## CB06-075 パンドラボックス

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / 自分が系統：「仮面」を持つスピリットを召喚/系統：「仮面」を持つカードの【チェンジ】を使用するとき、このネクサスのシンボルは赤/紫/緑/黄/青としても扱う。」：Lv1･Lv2の間、自分が系統「仮面」のスピリットを召喚するとき、または系統「仮面」のカードの【チェンジ】を使用するとき、このネクサスのシンボルを白に加えて赤/紫/緑/黄/青としても扱う。 | `symbolWhenSummoning`（`levels: [1,2], mode: "alsoColors", color: ["red","purple","green","yellow","blue"], pick: { cardType: "spirit", family: "仮面" }`）＋ **不足部品 `FCB06-5`**（【チェンジ】軽減計算への対応） | Q23772・Q23773 |
| 2 | 「Lv2『相手によるこのネクサスの破壊時』 / 自分はデッキから3枚ドローする。 / その後、『相手のターン』なら、そのターンを終了させる。」：Lv2で相手による破壊時、3枚ドローし、その後相手のターンなら現在のターンを終了させる（派生効果・解決待ち解決後にターン終了、バトル終了時やエンドステップの効果は発揮しない）。 | `triggered`（`onDestroy` / `by: "opponent"` / `levels: [2]`）→ `sequence`（`draw(3)` → `if(opponentTurn: true)` → `endTurn(onlyOpponentTurn: true)`） | Q23774「この効果を解決した後、そこから派生する効果をすべて解決し、「ただちに終了する」効果ではないので、その時点で解決待ちの効果もすべて解決し終えた時点で、そのターン中に発生していた一時的な効果がすべて無効になり、ターンを終了するということです。」・Q23775「いいえ、発揮しません。」 |

## CB06-076 クリムゾンスマッシュ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「カード名に「ファイズ」を含む自分のスピリットがアタックしている間、手札にあるこのカードをコスト3にする。」：「ファイズ」を含む自スピリットがアタックしている間、手札のこのカードのコストを3にする（軽減シンボルによる軽減も可）。 | `costMod`（`mode: "set", scope: "self", zones: ["hand"], setTo: 3, condition: { ownAttackerMatches: { nameContains: "ファイズ" } }`） | Q26270「はい、可能です。」 |
| 2 | 「フラッシュ： / 相手のスピリット/アルティメット1体を指定する。 / そのスピリット/アルティメットは、可能ならブロックする。 / ブロックしているそのスピリット/アルティメットが破壊されたとき、相手のライフのコア2個を相手のトラッシュに置く。」：フラッシュで相手スピリット/アルティメット1体を指定し、このバトルの間可能ならブロックさせ、ブロックしているその対象が破壊されたとき相手ライフのコア2個を相手トラッシュに置く（ブロック後フラッシュ指定＋破壊も可、2回使用で4個、メイン使用時は解決終了時に失効、分散2体指定時はどちらか1体がブロック）。 | `magic`（`timing: "flash"`）→ **不足部品 `FCB06-20`**（`timedEffect(duration: "battle", side: "opponent", kinds: ["spirit","ultimate"], count: 1, content: [{ type: "mustBlock" }, { type: "onDestroyWhileBlocking", action: lifeCrush(count: 2, dest: "trash"), stackable: true }])`） | Q26274「はい、減らせます。」・Q26275「はい、その通りです。」・Q26294「アタックステップで使用した場合、そのバトルの間、持続します。」・Q26296「ブロック前のフラッシュタイミングで2体を指定された場合、指定されたどちらか1体で可能な限りブロックします。」 |

## CB06-077 ダークネスムーンブレイク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「カード名に「キバ」を含む自分のスピリットがアタックしている間、手札にあるこのカードをコスト3にする。」：「キバ」を含む自スピリットがアタックしている間、手札のこのカードのコストを3にする（軽減シンボルによる軽減も可）。 | `costMod`（`mode: "set", scope: "self", zones: ["hand"], setTo: 3, condition: { ownAttackerMatches: { nameContains: "キバ" } }`） | Q26271「はい、可能です。」 |
| 2 | 「フラッシュ： / 相手のスピリットのコア2個を相手のリザーブに置き、消滅したとき、自分の手札/トラッシュにあるカード名：「キャッスルドラン」1枚を、コストを支払わずに配置できる。」：フラッシュで相手スピリットのコア2個を相手リザーブに置き、消滅したとき自分の手札/トラッシュの「キャッスルドラン」1枚を無償で任意配置。 | `magic`（`timing: "flash"`）→ `sequence`（`removeCores(from: ["spirit"], target: "spread", count: 2, to: "reserve")` → `if(lastEmptied: true)` → `moveCards(from: ["hand","trash"], to: "placeNexus", pick: { name: "キャッスルドラン" }, pay: "free", optional: true)`） | 効果文 |

## CB06-078 ボルテックフィニッシュ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「カード名に「ビルド」を含む自分のスピリットがアタックしている間、手札にあるこのカードをコスト3にする。」：「ビルド」を含む自スピリットがアタックしている間、手札のこのカードのコストを3にする（軽減シンボルによる軽減も可）。 | `costMod`（`mode: "set", scope: "self", zones: ["hand"], setTo: 3, condition: { ownAttackerMatches: { nameContains: "ビルド" } }`） | Q26272「はい、可能です。」 |
| 2 | 「フラッシュ： / 自分のスピリットの色1色につき、コスト7以下の相手のスピリット1体を破壊する。」：フラッシュで自スピリットの色の種類数（多色は色の数だけ数える）ぶん、コスト7以下の相手スピリットを破壊。 | `magic`（`timing: "flash"`）→ `destroy`（`maxCost: 7, countCounter: "ownFieldSpiritColors"`） | Q26273「はい、赤であると同時に紫としても扱うスピリットなので2色として数えて、2体破壊できます。」 |

## CB06-CP01 仮面ライダージオウ ビルドアーマー

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト2】 / (この効果は手札から使用できる) / 自分のデッキを上から2枚オープンする。 / その中の系統：「仮面」を持つカード1枚を手札に加える。 / 残ったカードは破棄する。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュで手札から2コスト支払い、デッキ上2枚をオープンし系統「仮面」のカード1枚を手札に加え残りを破棄、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 2, reduction: [] }, asSpiritEffect: true`）→ `change`（`then: revealAndPick(count: 2, picks: [{ family: "仮面", count: 1 }], rest: "trash"), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13425・Q13426・Q13429（【チェンジ】汎用） |
| 2 | 「Lv1･Lv2 / このスピリットのシンボルは紫/緑/白/黄/青としても扱う。」：Lv1･Lv2で自身のシンボルを赤に加えて紫/緑/白/黄/青としても扱う（シンボル1つで軽減できるのは6色のうち1つだけ）。 | `colorAs`（`levels: [1,2], target: "self", symbolOnly: true, colors: ["purple","green","white","yellow","blue"]`） | Q13427「いいえ、軽減できるのは6色のうち1つだけです。」 |
| 3 | 「Lv2『このスピリットのアタック時』 / BP6000以下の相手のスピリット1体を破壊する。」：Lv2アタック時、BP6000以下の相手スピリット1体を破壊。 | `triggered`（`onAttack` / `levels: [2]`）→ `destroy`（`maxBp: 6000, count: 1`） | 効果文 |

## CB06-CP02 新檀黎斗

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このネクサスは創界神ネクサス対象の効果しか受けない。 / このネクサスには神託と創界神ネクサス対象の効果でしかコアを置けず、そのコアは創界神ネクサス対象の効果しか受けず移動できない。」：創界神ネクサス共通の耐性・コア移動制限。 | `grandwalker`（創界神共通ルール） | Q23780・Q23781 |
| 2 | 「《神託》〔仮面〕 / ◆対象の自分のスピリットを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く。 / ◆このネクサスを配置したとき、同じカード名の自分の創界神ネクサスがなければ、自分のデッキの上から3枚をトラッシュに置ける。 / その中の対象カード1枚につき、ボイドからコア1個をこのネクサスに置く。」：対象「仮面」の《神託》（【チェンジ】での入れ替えは召喚でないためコアを置けない）。 | `oracle`（`family: "仮面"`） | Q23782「いいえ、置けません。入れ替える効果は、召喚ではありません。」 |
| 3 | 「【神域】 / Lv1･Lv2 / 系統：「仮面」を持つ自分のスピリットが破壊されたとき、このネクサスのコア2個をボイドに置くことで、そのスピリット1体を疲労状態でフィールドに残す。 / この効果は ゲーム中に99回しか使えない。」：Lv1･Lv2の【神域】。系統「仮面」の自スピリットが破壊されたとき、このネクサスのコア2個をボイドに置くことで1体だけを疲労状態でフィールドに残す（同時複数破壊時も1体のみ、コア4個で2体残すのも不可、ゲーム中99回まで）。 | `reviveOnDestroy`（`levels: [1,2], scope: "ownAll", filter: { family: "仮面" }, optional: true, when: { byOpponent: false }, cost: { action: takeGrandwalkerCores(self, 2) }, revived: { rested: true }`）＋ **不足部品 `FCB06-6`**（`maxPerGame: 99, maxTargetsPerBatch: 1`） | Q23783「はい、その通りです。また、コア4個をボイドに置いて、2体残すこともできません。」 |
| 4 | 「【神技：3】 / Lv2 / フラッシュ『お互いのアタックステップ』 / 〔ターンに1回、このネクサスのコア3個をボイドに置く〕自分の手札にある【チェンジ】1枚を、コストを支払わずに使用できる。」：Lv2のお互いのアタックステップのフラッシュ、ターンに1回このネクサスのコア3個をボイドに置き、手札の【チェンジ】1枚をコストを支払わずに任意で使用。 | `activated`（`keyword: "shingi", timing: "flash", levels: [2], phase: "attack", turn: "both", oncePerTurn: true, cost: { grandwalkerCores: 3 }`）→ `useChangeFree`（`from: "hand", swapMode: "normal", optional: true`） | 効果文 |

## CB06-X01 仮面ライダーファイズ ブラスターフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：赤/紫＆コスト5以上》『自分のターン』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：自ターンのフラッシュでソウルコアをトラッシュに置き、赤/紫かつコスト5以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { colors: ["red","purple"], minCost: 5 }, window: { phase: "any", turn: "own", timing: "flash" }, from: ["hand"]`） | Q13405（《煌臨》汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット/アルティメットは、可能ならブロックする。 / ブロックされたとき、このスピリットのシンボル1つにつき、相手のライフのコア1個を相手のリザーブに置く。」：Lv1･Lv2･Lv3アタック中、相手スピリット/アルティメットに可能ならブロック義務を課し、ブロックされた瞬間に自身のシンボル1つにつき相手ライフのコア1個をリザーブに置く（ブロック前フラッシュ《煌臨》は有効、ブロック後フラッシュ《煌臨》はタイミング通過済みで不可）。 | `mustBlockGrant`（`levels: [1,2,3], target: "self", includeUltimate: true`）＋ `triggered`（`onBlocked` / `levels: [1,2,3]`）→ `lifeCrush`（`countCounter: "selfSymbols", dest: "reserve"`） | Q13406「はい、相手のスピリットがブロックしたとき、相手のライフを減らします。」・Q13410「はい、その通りです。」・Q13412「いいえ、置けません。このLv1・Lv2・Lv3効果が発揮するのは、ブロック宣言タイミングなのですでに過ぎています。」 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットに紫のシンボル1つを追加する。 / さらに、このスピリット以外の自分の紫のスピリットがいるとき、赤のシンボル1つを追加する。」：Lv2･Lv3でアタック中、自身に紫シンボル1つを追加し、自身以外の自分の紫スピリットがいる間さらに赤シンボル1つを追加（アタック中に発揮し続ける動的効果）。 | `symbolAddGrant`（`levels: [2,3], target: "self", filter: { attackingOnly: true }, color: "purple", count: 1`）＋ `symbolAddGrant`（`levels: [2,3], target: "self", filter: { attackingOnly: true }, color: "red", count: 1, condition: { ownOtherColorSpirit: "purple" }`） | Q13414「はい、追加されます。このスピリットのLv2・Lv3効果はアタック中に発揮し続ける効果です。その後で、他の紫のスピリットがいなくなったり、Lv1になったりすれば、追加されたシンボルの数は減り、また条件を満たせば増えます。」 |

## CB06-X02 仮面ライダーキバ エンペラーフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト6[紫][紫][紫]】 / (この効果は手札から使用できる) / 相手のスピリットすべてのコア2個ずつをリザーブに置く。 / この効果発揮後、このカードを破棄するか、系統：「仮面」を持つコスト6以下の自分のスピリットと回復状態で入れ替える。」：フラッシュで手札から6コスト（紫3軽減）を支払い、相手スピリットすべてのコア2個ずつをリザーブに置き、`settleDerived` 後に破棄または系統「仮面」コスト6以下の自スピリットと回復状態で入れ替え。 | `handActivated`（`keyword: "change", timing: "flash", cost: { pay: 6, reduction: ["purple","purple","purple"] }, asSpiritEffect: true`）→ `change`（`then: removeCores(from: ["spirit"], target: "all", count: 2, to: "reserve"), swap: { filter: { family: "仮面", maxCost: 6 }, state: "refreshed" }`） | Q13408（【チェンジ】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / コア3個以下の相手のスピリット/アルティメット1体を破壊し、破壊したとき、相手のライフのコア1個をトラッシュに置く。」：Lv2･Lv3アタック時、コア3個以下の相手スピリット/アルティメット1体を破壊し、破壊したとき相手ライフのコア1個をトラッシュに置く。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `sequence`（`destroy(kinds: ["spirit","ultimate"], maxCores: 3, count: 1)` → `if(lastDestroyed)` → `lifeCrush(count: 1, dest: "trash")`） | 効果文 |

## CB06-X03 ホースオルフェノク 疾走態

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：相手のスピリット/アルティメットのアタック後】 / このカードをコストを支払わずに召喚する。」：相手スピリット/アルティメットのアタック後バースト。自身を無償召喚。 | `burst`（`trigger: "opponentAttack"`）→ `summonSelf`（`pay: "free"`） | Q13409・Q13411・Q13413（バースト汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / BP10000以下の相手のスピリット1体を破壊する。 / この効果で破壊したとき、自分の手札/トラッシュにあるコスト6以下の赤/紫のスピリットカード1枚を、1コスト支払って召喚できる。」：Lv1･Lv2･Lv3召喚時、BP10000以下の相手スピリット1体を破壊し、破壊したとき手札/トラッシュのコスト6以下の赤/紫スピリットカード1枚を1コスト支払って任意で召喚。 | `triggered`（`onSummon` / `levels: [1,2,3]`）→ `sequence`（`destroy(maxBp: 10000, count: 1)` → `if(lastDestroyed)` → `moveCards(from: ["hand","trash"], to: "summon", pick: { colors: ["red","purple"], maxCost: 6, cardType: "spirit" }, pay: { fixed: 1 }, optional: true)`） | 効果文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット/アルティメットのコア2個を相手のトラッシュに置く。」：Lv2･Lv3アタック時、相手スピリット/アルティメットのコア2個を相手トラッシュに置く。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `removeCores`（`from: ["spirit","ultimate"], target: "spread", count: 2, to: "trash"`） | 効果文 |

## CB06-X04 仮面ライダーエグゼイド ムテキゲーマー

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：白＆コスト7以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、白かつコスト7以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { color: "white", minCost: 7 }, window: { phase: "attack", turn: "both", timing: "flash" }, from: ["hand"]`） | Q13415（《煌臨》汎用） |
| 2 | 「【煌臨中】 / Lv1･Lv2･Lv3 / このスピリットは相手のスピリット/ブレイヴ/マジックの効果を受けない。」：【煌臨中】かつLv1･Lv2･Lv3の間、相手のスピリット/ブレイヴ/マジックの効果を受けない。 | `constraint`（`levels: [1,2,3], whileKourin: true, constraint: { type: "immuneToEffects", against: ["spirit","brave","magic"] }`） | 効果文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット/アルティメット1体をデッキの下に戻し、ターンに1回、このスピリットは回復する。」：Lv2･Lv3アタック時、相手スピリット/アルティメット1体をデッキの下に戻し、ターンに1回自身を回復（2回目のアタックでも回復はできないがデッキ下戻しは可能）。 | `triggered`（`onAttack` / `levels: [2,3]`）→ `sequence`（`return(kinds: ["spirit","ultimate"], to: "deckBottom", count: 1)` → `if(oncePerTurn: true)` → `refresh(target: "self")`） | Q13416「はい、戻せます。」 |

## CB06-X05 仮面ライダージオウ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このカードの軽減シンボルは紫/緑/白/黄/青としても扱う。」：このカードの軽減シンボル（赤4）を紫/緑/白/黄/青としても扱う。 | `reductionAlsoColor`（`scope: "self", colors: ["purple","green","white","yellow","blue"]`） | Q13417・Q13418 |
| 2 | 「Lv1･Lv2･Lv3『お互いのアタックステップ』 / このスピリットを【チェンジ】で入れ替えるとき、自分のトラッシュの[ソウルコア]以外のコアすべてをこのスピリットに置ける。」：Lv1･Lv2･Lv3のお互いのアタックステップ中、自身を【チェンジ】で入れ替える直前に、任意で自トラッシュのソウルコア以外のコアすべてを自身に置いてから新スピリットへ引き継ぐ。 | **不足部品 `FCB06-21`**（`onChangeSwapOut`：`levels: [1,2,3], phaseTurn: { phase: "attack", turn: "both" }, optional: true, action: placeCores(from: "trash", to: "spirit", target: "self", count: "all", excludeSoulCore: true)`） | （入れ替え直前に自身へ置き新スピリットへ引き継ぐ処理順） |
| 3 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 自分はデッキから1枚ドローする。」：Lv1･Lv2･Lv3アタック時、1枚ドロー。 | `triggered`（`onAttack` / `levels: [1,2,3]`）→ `draw`（`1`） | 効果文 |
| 4 | 「Lv2･Lv3『自分のアタックステップ』 / 系統：「仮面」を持つ自分のスピリットがアタックしている間、自分はフラッシュタイミングを先に行う。」：Lv2･Lv3の自アタックステップ中、系統「仮面」の自スピリットがアタックしている間、自分が相手より先にフラッシュタイミングを行う。 | `globalConstraint`（`levels: [2,3], phase: "attack", turn: "own", condition: { ownAttackerMatches: { family: "仮面" } }, constraint: { type: "ownFlashFirst" }`） | Q13419「はい、使えます。」 |

## CB06-X06 仮面ライダービルド ジーニアスフォーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：コスト6以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュでソウルコアをトラッシュに置き、コスト6以上の自スピリットに手札から重ねる。 | `kourin`（`kourinKind: "normal", soul: "trash", onto: "spirit", filter: { minCost: 6 }, window: { phase: "attack", turn: "both", timing: "flash" }, from: ["hand"]`） | Q13420〜Q13422 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨/アタック時』 / 自分の手札/トラッシュにあるカード名に「ビルド」を含むカード1枚をこのスピリットの下に煌臨元カードとして追加できる。 / そうしたとき、このスピリットは回復する。」：Lv1･Lv2･Lv3煌臨/アタック時、手札/トラッシュの「ビルド」を含むカード1枚（スピリット以外も可）を任意で自身の煌臨元カードとして追加でき、追加したとき自身を回復。 | `triggered`（`onKourin` / `onAttack` / `levels: [1,2,3]`）→ `sequence`（`moveKourinOrigin(source: { from: ["hand","trash"], pick: { nameContains: "ビルド" }, count: { kind: "exact", count: 1 } }, dest: { to: "kourinOrigin", host: "self" }, optional: true)` → `if(lastSuccess)` → `refresh(target: "self")`） | Q13423「はい、追加できます。」 |
| 3 | 「Lv2･Lv3 / フラッシュ『お互いのアタックステップ』 / このスピリットの【チェンジ】を持つ煌臨元カード1枚をデッキの下に戻すことで、その【チェンジ】1つをコストを支払わずに発揮する。 / ただし、そのカードはデッキから移動しない。」：Lv2･Lv3でお互いのアタックステップのフラッシュ、自身の【チェンジ】を持つ煌臨元カード1枚をデッキの下に戻すことで、その【チェンジ】の効果を元スピリットの効果として無償発揮する（入れ替えはできず、その【チェンジ】解決中のみデッキから移動しない）。 | `activated`（`timing: "flash", levels: [2,3], phase: "attack", turn: "both"`）→ **不足部品 `FCB06-22`**（`pay`＋`useChangeFree(from: "kourinOrigin", swapMode: "effectOnly")`） | Q13424「いいえ、できません。【チェンジ】の効果を発揮したカードはデッキの下のままです。」・Q13428「いいえ、違います。その【チェンジ】を持つスピリットの効果として発揮されると同時に、そのカードはデッキの下に戻ります。」・Q13430「いいえ、違います。その【チェンジ】の効果を解決している間、移動しないだけで、そのあと他の効果では移動できます。」 |

## CB06-XX01 檀黎斗神

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このネクサスは創界神ネクサス対象の効果しか受けない。 / このネクサスには神託と創界神ネクサス対象の効果でしかコアを置けず、そのコアは創界神ネクサス対象の効果しか受けず移動できない。」：創界神ネクサス共通の耐性・コア移動制限。 | `grandwalker`（創界神共通ルール） | Q23776・Q23777 |
| 2 | 「《神託》〔仮面〕 / ◆対象の自分のスピリットを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く。 / ◆このネクサスを配置したとき、同じカード名の自分の創界神ネクサスがなければ、自分のデッキの上から3枚をトラッシュに置ける。 / その中の対象カード1枚につき、ボイドからコア1個をこのネクサスに置く。」：対象「仮面」の《神託》（【チェンジ】入れ替えは召喚でないため《神託》では置けない）。 | `oracle`（`family: "仮面"`） | Q23778「いいえ、《神託》では置けません。入れ替える効果は、召喚ではありません。ただし、このカードは【チェンジ】の効果発揮後にボイドからコアをこのネクサスに置く効果を持っています。」 |
| 3 | 「Lv1･Lv2 / 自分の【チェンジ】の効果発揮後、ボイドからコア1個をこのネクサスに置く。」：Lv1･Lv2の間、自分の【チェンジ】の効果発揮後にボイドからコア1個をこのネクサスに置く（《神託》とは別の効果）。 | **不足部品 `FCB06-23`**（`fieldEvent` の `event: "ownChangeUsed", levels: [1,2]` → `placeGrandwalkerCores(target: "self", count: 1)`） | Q23778「ただし、このカードは【チェンジ】の効果発揮後にボイドからコアをこのネクサスに置く効果を持っています。」 |
| 4 | 「【神技：5】 / Lv1･Lv2『自分のメインステップ』 / 〔ターンに1回、このネクサスのコア5個をボイドに置く〕自分のデッキを上から4枚オープンする。 / その中のカード名に「ゲーマー」を含むスピリットカードを好きなだけ、コストを支払わずに召喚するか、手札に加える。 / 残ったカードは破棄する。 / この効果で《神託》は発揮されない。」：Lv1･Lv2の自メインステップ、ターンに1回このネクサスのコア5個をボイドに置き、デッキ上4枚をオープンし「ゲーマー」を含むスピリットカードを1枚ごとに無償召喚（《神託》不可）・手札に加え・破棄から任意に選び、残りを破棄。 | `activated`（`keyword: "shingi", timing: "main", levels: [1,2], phase: "main", turn: "own", oncePerTurn: true, cost: { grandwalkerCores: 5 }`）→ **不足部品 `FCB06-24`**（`revealAndPick(count: 4, picks: [{ cardType: "spirit", nameContains: "ゲーマー", dests: ["summonFree","hand","trash"], skipOracle: true }], rest: "trash")`） | Q23779「はい、選べます。」 |
| 5 | 「【神域】 / Lv2 / 自分のスピリットすべてに神シンボル1つを追加する。」：Lv2の【神域】。自スピリットすべてに神シンボル1つを追加。 | **不足部品 `FCB06-25`**（`symbolAddGrant` の `color: "god"` 対応：`levels: [2], target: "ownAll", color: "god", count: 1`） | 効果文 |

