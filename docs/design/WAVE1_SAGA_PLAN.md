# WAVE1 神話ブレイヴ・【転神】 47枚の処理順の表

対象：BS48（34枚）・SD48（12枚）・SD49（1枚）の計47枚。基準ブランチ：`docs/wave1-saga`（`7e52f0771`）。
足りない部品の番号（`WS-1`〜`WS-14`）は `docs/design/WAVE1_SAGA_PARTS.md`、実装の単位（`u01`〜`u08`）は `docs/design/WAVE1_SAGA_UNITS.md` を参照。
神話ブレイヴの共通規則（2つの合体条件・`hostKinds`・【ネクサス合体中】の【神技】のコア支払い元＝合体先創界神ネクサス・【転神】中の合体扱い）は `docs/design/SAGA_BRAVE.md`、`docs/design/TENSHIN_SITES.md`、`docs/design/GRANDWALKER.md` に準拠する。

---

## BS48（34枚）

### BS48-003 ゴッドシーカー 祈祷竜アビナヤ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットの召喚時』「自分のデッキを上から3枚オープンできる。その中の創界神ネクサスカードの「ブラフマー」1枚と、系統：「天渡」/「化神」/「神話」を持つ赤のカード1枚を手札に加える。残ったカードはデッキの上か下だけに戻す。」：①任意でデッキ上3枚オープン ②カード名に「ブラフマー」を含む創界神ネクサスカード1枚と、系統「天渡」/「化神」/「神話」を持つ赤のカード1枚を手札に加える（系統「神話」参照のためカード文通りの `family` 判定） ③残りを好きな順番でデッキの上か下だけに戻す | `CONFIRMED_RULES.md`（ゴッドシーカー）／`CONJUNCTION.md` | 既存：`triggered` `onSummon` + `revealOpen`（`count: 3, optional: true`）+ `moveCards`（`from: "revealed", dest: "hand"` 2枠：`{ cardType: "nexus", nexusKind: "grandwalker", nameIncludes: "ブラフマー" }`・`{ color: "red", family: ["天渡", "化神", "神話"] }`）+ `moveCards`（`dest: "deckTopOrBottom", count: "all"`）。先例：`BS49-002-e1` | 動く：両方該当で2枚回収／動かない：オープン辞退時はデッキ不変 |
| 2 | Lv1・Lv2「お互いのデッキは、ターンに3枚までしか破棄されない。」：お互いのデッキは1ターンに相手の効果・自分の効果を問わず3枚までしか破棄されない（4枚目以降は破棄されない） | `CONFIRMED_RULES.md`（デッキ破棄上限） | 既存：`globalConstraint` `millCap`（`maxCount: 3, perTurn: true, mutual: true, bothSides: true`）。先例：`SD49-001`（`SD49-u03.json`） | 動く：5枚破棄が3枚で止まる／動かない：このスピリットが場を離れた後は上限解除 |

### BS48-008 円斬龍マ・クラム -人態-（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「相手のネクサス1つを破壊し、自分のトラッシュにあるカード名：「円斬龍マ・クラム -人態-」以外の系統：「古竜」/「神話」を持つカード1枚を手札に戻す。」：①相手のネクサス1つを破壊 ②自分のトラッシュから同名以外の系統「古竜」/「神話」を持つカード1枚を手札に戻す（系統「神話」参照のため `family` 判定。①②は「し、」で独立解決） | `CONJUNCTION.md`（「し、」） | 既存：`triggered` `onSummon` + `sequence`（`destroy` `nexus: "only", count: 1`、`moveCards` `from: "trash", dest: "hand", count: 1, pick: { family: ["古竜", "神話"], nameExcludes: ["円斬龍マ・クラム -人態-"] }`）。先例：`BS48-gw01.json` | 動く：相手ネクサス破壊とトラッシュ回収が独立して動く／動かない：同名の「円斬龍マ・クラム -人態-」は回収不可 |
| 2 | Lv2・Lv3『このスピリットのアタック時』「相手のスピリット/アルティメット1体を指定してアタックできる。」：アタック時に相手のスピリット/アルティメット1体を指定アタックできる（【転神】中創界神も指定可：Q7687「はい、指定してアタックできます。」） | `BS48_QA.md` Q7687「はい、指定してアタックできます。」／`TENSHIN_SITES.md` | 既存：`triggered` `onAttack` + `designate`（`filter: { kinds: ["spirit", "ultimate"] }, optional: true`）。先例：`BS44-u01.json` | 動く：相手スピリット／アルティメット／転神中創界神を指定アタックできる／動かない：Lv1では発揮しない |

### BS48-012 無双龍マ・ブゥ -人態-（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分の手札にある神話ブレイヴカード1枚を、コストを支払わずに召喚できる。そうしたとき、BP10000以下の相手のスピリット/アルティメットすべてを破壊する。この効果で破壊したスピリット/アルティメット1体につき、自分はデッキから1枚ドローする。」：①任意で手札の神話ブレイヴカード（`braveKind: "saga"`）1枚をノーコスト召喚 ②召喚できたとき（「そうしたとき」）、BP10000以下の相手のスピリット/アルティメットすべてを破壊 ③実際に破壊した体数ぶんドロー | `CHOUKOURIN_GENERIC_QA.md` Q29236（神話ブレイヴは種別判定）／`CONJUNCTION.md`（「そうしたとき」） | **WS-1**（`CardPick` の `sagaOnly`）＋既存：`triggered` `onSummon` + `pay`（`cost: { type: "moveCards", from: "hand", dest: "summon", count: 1, optional: true, pick: { sagaOnly: true } }`、`then: sequence([destroy(count: "all", maxBp: 10000, kinds: ["spirit", "ultimate"]), draw(count: 0, countCounter: "lastDestroyedCount")])`）。先例：`BS48-gw01.json` | 動く：神話ブレイヴ召喚後にBP10000以下全破壊＋破壊数ドロー／動かない：召喚辞退時や召喚不可時は破壊もドローもしない |
| 2 | 【合体中】Lv2・Lv3『このスピリットのアタック時』「バトル終了時、相手のライフのコア1個を相手のリザーブに置く。」：合体中のアタック時、このバトル終了時に相手のライフのコア1個を相手のリザーブに置く | `CONFIRMED_RULES.md`（バトル終了時遅延） | 既存：`triggered` `onAttack`（`whileCombined: true, levels: [2, 3]`）+ `timedEffect`（`until: "battleEnd"`, `lifeCrush` `count: 1, dest: "reserve"`）。先例：`BS48-SP01-e2` | 動く：合体中Lv2以上のアタックのバトル終了時に相手ライフ1減／動かない：非合体時・Lv1では発揮しない |

### BS48-015 サンダー・Z・ビャッコ（u07）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【バースト：相手の『このスピリット/アルティメットの召喚時』発揮後】「BP15000以下の相手のスピリット/アルティメット1体を破壊する。この効果で破壊したとき、相手のバーストは発動できない。この効果発揮後、このカードをコストを支払わずに召喚する。」：①BP15000以下の相手のスピリット/アルティメット1体を破壊 ②破壊できたらその破壊による相手バースト発動を封じる ③効果発揮後、このカードをノーコスト召喚 | `CONFIRMED_RULES.md`（バースト破壊・バースト封じ） | 既存：`burst`（`event: "opponentSummonEffect"`）+ `destroy`（`count: 1, filter: { maxBp: 15000, kinds: ["spirit", "ultimate"] }, noBurstOnDestroy: true`）+ `summon`（`from: "burst"`）。先例：`BS47-u01.json` | 動く：BP15000以下破壊→相手破壊後バースト不発→ノーコスト召喚／動かない：対象不在でも召喚は行う |
| 2 | Lv2・Lv3『このスピリットのアタック時』「系統：「皇獣」を持つ自分のスピリット1体の持つバースト効果1つを、このスピリットの効果として発揮する。さらに、神話ブレイヴとの合体中、ターンに1回、このスピリットは回復する。」：①系統「皇獣」を持つ自分のスピリット1体を選び、その持つバースト効果1つをこのスピリットの効果として発揮（Q7692「このスピリットの効果として発揮しているので、すでに召喚されているこのスピリットはそのままフィールドに存在し、再度召喚はされません。」） ②さらに、神話ブレイヴ（`braveKind: "saga"`）と合体中なら、ターンに1回このスピリットを回復 | `BS48_QA.md` Q7692／`CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md`（「さらに、」・「ターンに1回、」＝個体ごと） | **WS-5**（`fireEffect` の `burst` 枝）＋**WS-2**（`IfCond` の `selfCombinedWithSagaBrave`）＋既存：`triggered` `onAttack`（`levels: [2, 3]`）+ `sequence`（WS-5、`if` `selfCombinedWithSagaBrave` + 個体ごと `oncePerTurn` `refresh` `target: "self"`） | 動く：自分の皇獣のバースト効果を発揮し再召喚せず場に残る＋神話ブレイヴ合体中なら1回回復／動かない：通常ブレイヴ合体中や同一ターン2回目のアタックでは回復しない |

### BS48-017 ゴッドシーカー 舞踊龍ナタラージャ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットの召喚時』「自分のデッキを上から3枚オープンできる。その中のカード名：「破壊の創界神シヴァ」1枚と、系統：「天渡」/「化神」/「神話」を持つ紫のカード1枚を手札に加える。残ったカードは好きな順番でデッキの上か下だけに戻す。」：①任意でデッキ上3枚オープン ②カード名完全一致「破壊の創界神シヴァ」1枚と、系統「天渡」/「化神」/「神話」を持つ紫のカード1枚を手札に加える ③残りを好きな順番でデッキの上か下だけに戻す | `CONFIRMED_RULES.md`（ゴッドシーカー） | 既存：`triggered` `onSummon` + `revealOpen`（`count: 3, optional: true`）+ `moveCards`（`nameIs: "破壊の創界神シヴァ"`・`{ color: "purple", family: ["天渡", "化神", "神話"] }`）+ `moveCards`（`dest: "deckTopOrBottom", count: "all"`）。先例：`BS49-002-e1` | 動く：対象2枚を回収して残りを上か下へ戻す／動かない：赤の神話カードは紫でないため対象外 |
| 2 | Lv1・Lv2「お互いのデッキは、ターンに4枚以上破棄されない。」：お互いのデッキは1ターンに3枚までしか破棄されない（4枚以上破棄されない＝`maxCount: 3`） | `CONFIRMED_RULES.md`（デッキ破棄上限） | 既存：`globalConstraint` `millCap`（`maxCount: 3, perTurn: true, mutual: true, bothSides: true`）。先例：`SD49-u03.json` | 動く：ターン内4枚目以降の破棄が止まる／動かない：3枚までは通常通り破棄される |

### BS48-023 魔界騎士ベルドゴーン（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「トラッシュにあるこのカードは、カード名に「魔界」を含む自分のスピリットが破壊されたとき召喚できる。」：自分のカード名に「魔界」を含むスピリットが破壊されたとき、トラッシュからコストを支払ってこのカードを召喚できる | `CONFIRMED_RULES.md`（トラッシュからの誘発召喚） | 既存：`selfSummonFromTrash`（`on: "ownSpiritDestroyed", filter: { nameContains: "魔界" }, payCost: true`）。先例：`BS44-u01.json` | 動く：「魔界」を含む自分スピリット破壊時にトラッシュからコストを払って召喚可／動かない：「魔界」を含まないスピリット破壊時は不可 |
| 2 | Lv1・Lv2・Lv3『このスピリットの召喚時』「疲労状態の相手のスピリット/アルティメット1体を破壊できる。この効果で破壊したとき、自分の手札にある神話ブレイヴカード1枚を、コストを支払わずに召喚できる。」：①任意で疲労状態の相手のスピリット/アルティメット1体を破壊 ②この効果で破壊できたら、任意で手札の神話ブレイヴカード（`braveKind: "saga"`）1枚をノーコスト召喚 | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md` | **WS-1**＋既存：`triggered` `onSummon` + `pay`（`cost: { type: "destroy", count: 1, optional: true, filter: { rested: true, kinds: ["spirit", "ultimate"] } }`、`then: { type: "moveCards", from: "hand", dest: "summon", count: 1, optional: true, pick: { sagaOnly: true } }`） | 動く：疲労相手破壊後に手札の神話ブレイヴをノーコスト召喚／動かない：破壊対象がいない・辞退・耐性で破壊失敗時は召喚不可 |
| 3 | Lv2・Lv3『このスピリットの破壊時』「相手の創界神ネクサスのコア2個をボイドに置く。」：破壊時に相手の創界神ネクサス1つ（または振り分け：`spread`）のコア2個をボイドに置く（「相手の創界神ネクサスのコア2個」は体数指定なしのため `share: "spread"`） | `CONFIRMED_RULES.md`（体数指定なしコア除去＝`spread`）／`GRANDWALKER.md` | 既存：`triggered` `onDestroy`（`levels: [2, 3]`）+ `takeGrandwalkerCores`（`pick: { side: "opponent" }, count: 2, share: "spread", to: "void"`）。先例：`BS48-gw01.json` | 動く：相手創界神1つから2個、または2つから1個ずつボイドへ／動かない：Lv1での破壊時は不発 |

### BS48-029 カタカリドラゴン（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分の手札にある神話ブレイヴカード1枚を、コストを支払わずに召喚できる。そうしたとき、このターンの間、このスピリットの色とシンボルを無色として扱い、コア3個以上の相手のスピリット/アルティメット1体を破壊する。」：①任意で手札の神話ブレイヴカード（`braveKind: "saga"`）1枚をノーコスト召喚 ②召喚できたとき、このターンの間このスピリットの色とシンボルを無色として扱い（Q7708「いいえ、軽減できません。」＝無色シンボルは軽減に使えない）、コア3個以上の相手のスピリット/アルティメット1体を破壊 | `BS48_QA.md` Q7708「いいえ、軽減できません。」／`CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-1**＋既存：`triggered` `onSummon` + `pay`（`cost: moveCards(from:"hand", dest:"summon", count:1, optional:true, pick:{ sagaOnly: true })`、`then: sequence([timedEffect(until:"turn", target:"self", content:{ type:"colorless", includeSymbols: true }), destroy(count:1, filter:{ minCores:3, kinds:["spirit","ultimate"] })])`） | 動く：神話ブレイヴ召喚後に無色化（紫装甲貫通）してコア3個以上を破壊、無色シンボルは軽減に使えない／動かない：召喚辞退時は無色化も破壊もしない |
| 2 | 【合体中】Lv2・Lv3『このスピリットのアタック時』「自分の手札2枚を裏向きで手元に置くことで、自分はデッキから4枚ドローする。」：合体中のアタック時、任意で手札2枚を裏向きで手元に置くことで4枚ドロー | `CONFIRMED_RULES.md`（裏向き手元置き）／`CONJUNCTION.md`（「〜ことで、」） | 既存：`triggered` `onAttack`（`whileCombined: true, levels: [2, 3]`）+ `pay`（`cost: moveCards(from:"hand", dest:"tegamoto", faceDown:true, count:2, optional:true)`, `then: draw(count:4)`）。先例：`BS48-gw01.json` | 動く：手札2枚を裏向き手元置きして4ドロー／動かない：手札1枚以下・非合体時・Lv1では不発 |

### BS48-035 甲羽騎士ツノゼイド（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットの召喚時』「ボイドからコア1個をこのスピリットか、自分の緑の創界神ネクサスに置く。」：ボイドからコア1個をこのスピリットまたは自分の緑の創界神ネクサス1つに置く | `GRANDWALKER.md` | 既存：`triggered` `onSummon` + `placeGrandwalkerCores`（`pick: { side: "own", color: "green" }, from: "void", count: 1, share: "one", orSelf: true`）。先例：`BS49-gw02.json` | 動く：自分スピリットか緑創界神を選んでコア1個配置／動かない：緑創界神がなくてもこのスピリットに置ける |
| 2 | Lv2『このスピリットのアタック時』「相手のスピリット/アルティメット1体を疲労させる。さらに、神話ブレイヴとの合体中、ターンに1回、このスピリットは回復する。」：①相手のスピリット/アルティメット1体を疲労 ②さらに、神話ブレイヴ（`braveKind: "saga"`）と合体中なら、ターンに1回このスピリットを回復 | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md`（「さらに、」・「ターンに1回、」＝個体ごと） | **WS-2**＋既存：`triggered` `onAttack`（`levels: [2]`）+ `sequence`（`exhaust` `count: 1, filter: { kinds: ["spirit", "ultimate"] }`、`if` `selfCombinedWithSagaBrave` + 個体ごと `oncePerTurn` `refresh` `target: "self"`） | 動く：疲労させて神話ブレイヴ合体中なら1回回復／動かない：通常ブレイヴ合体中や2回目のアタックでは回復しない |

### BS48-042 セブンシスターズ ターユゲテー（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットの召喚時』「ボイドからコア1個をこのスピリットに置く。その後、自分の手札にある神話ブレイヴカード1枚を、1コスト支払って召喚できる。」：①ボイドからコア1個をこのスピリットに置く ②その後、任意で手札の神話ブレイヴカード（`braveKind: "saga"`）1枚を1コスト支払って召喚できる | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md`（「その後、」） | **WS-1**＋既存：`triggered` `onSummon` + `sequence`（`placeCores` `from: "void", to: "self", count: 1`、`moveCards` `from: "hand", dest: "summon", count: 1, optional: true, costOverride: 1, pick: { sagaOnly: true }`） | 動く：コア+1後に1コストで神話ブレイヴ召喚（1コスト支払い可）／動かない：通常ブレイヴは対象外 |
| 2 | 【合体中】Lv2『このスピリットのアタック/ブロック時』「神話ブレイヴとの合体中、相手の手札が5枚以上のとき、相手は、相手の手札を2枚になるように破棄する。」：神話ブレイヴ（`braveKind: "saga"`）と合体中、Lv2のアタック/ブロック時に相手の手札が5枚以上なら、相手は手札が2枚になるように選んで破棄する | `CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-2**＋既存：`triggered` `onAttack`・`onBlock`（`levels: [2], whileCombined: true`）+ `if`（`allOf: [selfCombinedWithSagaBrave, { count: "opponentHand", atLeast: 5 }]`）+ `discard`（`from: "hand", side: "opponent", downTo: 2, chooser: "opponent"`） | 動く：相手手札5枚以上なら相手が選んで2枚になるまで破棄／動かない：相手手札4枚以下・通常ブレイヴ合体中では不発 |

### BS48-043 聖刻兵パラトルーパー・メエヘイト（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「手札にあるこのカードは、自分の白1色の神話ブレイヴが召喚されたとき、1コスト支払って召喚できる。」：自分の白1色の神話ブレイヴ（`braveKind: "saga"`・`onlyColor: "white"`）が召喚されたとき、手札から1コスト支払ってこのカードを召喚できる | `CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-1**＋既存：`freeSummonFromHandOnOwnSummoned`（`bravePick: { sagaOnly: true, onlyColor: "white" }, costOverride: 1`）。先例：`BS45-u03.json` | 動く：白1色の神話ブレイヴ召喚時に1コストで手札から召喚可／動かない：白を含む多色の神話ブレイヴや白の通常ブレイヴでは不可 |
| 2 | Lv1・Lv2【重装甲：緑/白/青】「このスピリットは、相手の緑/白/青のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない。さらに、神話ブレイヴとの合体中、このスピリットは相手のアルティメットの効果を受けない。」：①常時【重装甲：緑/白/青】 ②神話ブレイヴ（`braveKind: "saga"`）との合体中、相手のアルティメットの効果を受けない | `CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-2**（`ImmunityCondition` の `selfCombinedWithSagaBrave`）＋既存：`keyword` `heavyArmor`（`["green", "white", "blue"]`）+ `immunity`（`sourceTypes: ["ultimate"], condition: { selfCombinedWithSagaBrave: true }`） | 動く：神話ブレイヴ合体中は相手アルティメット効果を受けない／動かない：非合体時・通常ブレイヴ合体中はアルティメット効果を受ける |
| 3 | Lv2『このスピリットのブロック時』「このスピリットをBP+5000する。」：ブロック時、このバトルの間このスピリットをBP+5000 | `CONFIRMED_RULES.md`（ブロック時BP+＝バトル中） | 既存：`triggered` `onBlock`（`levels: [2]`）+ `timedEffect`（`until: "battle", target: "self", content: { type: "bp", amount: 5000 }`） | 動く：Lv2ブロック時にバトル中BP+5000／動かない：Lv1では不発 |

### BS48-044 月輪機獣ムーン・グリズリー（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットのアタック時』「相手のバースト1つを破棄することで、このスピリットは回復する。この効果で破棄できなかったとき、このスピリットはブロックされない。」：①任意で相手のバースト1つを破棄することでこのスピリットを回復 ②破棄しなかった／セットされていない／耐性で破棄できなかったとき（Q7720「はい、その通りです。」）、このバトルの間ブロックされない | `BS48_QA.md` Q7720「はい、その通りです。」／`CONJUNCTION.md`（「〜ことで、」） | 既存：`triggered` `onAttack` + `pay`（`cost: { type: "discardOpponentBurst", optional: true }`, `then: { type: "refresh", target: "self" }`, `else: { type: "timedEffect", until: "battle", target: "self", content: { type: "unblockable" } }`）。先例：`BS48-gw01.json` | 動く：相手バースト破棄で回復／バーストなし・耐性持ち・破棄辞退時はアンブロッカブル／動かない：破棄して回復したときはブロックされる |
| 2 | 【合体中】Lv2『このスピリットのアタック/ブロック時』「神話ブレイヴとの合体中、ボイドからコア1個を自分の創界神ネクサスに置く。」：神話ブレイヴ（`braveKind: "saga"`）と合体中、Lv2のアタック/ブロック時にボイドからコア1個を自分の創界神ネクサス1つに置く | `CHOUKOURIN_GENERIC_QA.md` Q29236／`GRANDWALKER.md` | **WS-2**＋既存：`triggered` `onAttack`・`onBlock`（`levels: [2], whileCombined: true`）+ `if` `selfCombinedWithSagaBrave` + `placeGrandwalkerCores`（`pick: { side: "own" }, from: "void", count: 1, share: "one"`） | 動く：神話ブレイヴ合体中Lv2のアタック/ブロック時に創界神へコア+1／動かない：通常ブレイヴ合体中・Lv1では不発 |

### BS48-048 ゴッドシーカー 神華の妖精プリムラ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットの召喚時』「自分のデッキを上から3枚オープンできる。その中のカード名：「創界神アプロディーテ」1枚と、系統：「天渡」/「化神」/「神話」を持つ黄のカード1枚を手札に加える。残ったカードは好きな順番でデッキの上か下だけに戻す。」：①任意でデッキ上3枚オープン ②カード名完全一致「創界神アプロディーテ」1枚と、系統「天渡」/「化神」/「神話」を持つ黄のカード1枚を手札に加える ③残りを好きな順番でデッキの上か下だけに戻す | `CONFIRMED_RULES.md`（ゴッドシーカー） | 既存：`triggered` `onSummon` + `revealOpen`（`count: 3, optional: true`）+ `moveCards`（`nameIs: "創界神アプロディーテ"`・`{ color: "yellow", family: ["天渡", "化神", "神話"] }`）+ `moveCards`（`dest: "deckTopOrBottom", count: "all"`）。先例：`BS49-002-e1` | 動く：対象2枚を回収して残りを上か下へ戻す／動かない：黄以外の神話カードは対象外 |
| 2 | Lv1・Lv2「お互いのデッキは、ターンに4枚以上破棄されない。」：お互いのデッキは1ターンに3枚までしか破棄されない（`maxCount: 3`） | `CONFIRMED_RULES.md`（デッキ破棄上限） | 既存：`globalConstraint` `millCap`（`maxCount: 3, perTurn: true, mutual: true, bothSides: true`）。先例：`SD49-u03.json` | 動く：ターン内4枚目以降の破棄が止まる／動かない：場を離れた後は上限解除 |

### BS48-053 神華の妖精イーリス（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットのアタック時』「自分のデッキを上から1枚オープンできる。そのカードが系統：「楽族」/「神話」を持つとき、ターンに1回、このスピリットは回復する。オープンしたカードは手札に加える。」：①任意でデッキ上1枚オープン ②そのカードが系統「楽族」/「神話」を持つとき、個体ごとターンに1回このスピリットを回復 ③オープンしたカードを手札に加える | `CONJUNCTION.md`（「ターンに1回、」＝個体ごと） | 既存：`triggered` `onAttack` + `revealOpen`（`count: 1, optional: true`）+ `sequence`（`if` `last: { family: ["楽族", "神話"] }` + 個体ごと `oncePerTurn` `refresh` `target: "self"`、`moveCards` `from: "revealed", dest: "hand", count: "all"`） | 動く：系統「楽族」/「神話」が出れば回復して手札へ／動かない：他系統でも手札には加わるが回復しない・同ターン2回目は回復しない |
| 2 | Lv2『自分のアタックステップ』「自分のフィールドにマジックカードが置かれたとき、相手のスピリット/アルティメット1体を手札に戻す。」：自分のアタックステップ中、自分のフィールドにマジックカードが置かれたとき、相手のスピリット/アルティメット1体を手札に戻す | `CONFIRMED_RULES.md`（フィールドマジック配置） | 既存：`fieldEvent` `ownFieldMagicPlaced`（`levels: [2], phase: "attack", turn: "own"`）+ `bounce`（`dest: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] }`）。先例：`BS48-u03.json` | 動く：自分アタックステップにフィールドマジックを置くと相手1体バウンス／動かない：メインステップやLv1では不発 |

### BS48-055 神華の妖精ガーベラ（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分の手札にある神話ブレイヴカード1枚を、コストを支払わずに召喚できる。そうしたとき、自分のデッキを上から2枚オープンする。その中の系統：「楽族」を持つカードすべてを手札に加える。残ったカードは好きな順番でデッキの上に戻す。」：①任意で手札の神話ブレイヴカード（`braveKind: "saga"`）1枚をノーコスト召喚 ②召喚できたとき、デッキ上2枚オープン ③系統「楽族」を持つカードすべてを手札に加え、残りを好きな順番でデッキの上に戻す | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md`（「そうしたとき」） | **WS-1**＋既存：`triggered` `onSummon` + `pay`（`cost: moveCards(from:"hand", dest:"summon", count:1, optional:true, pick:{ sagaOnly: true })`、`then: sequence([revealOpen(count:2), moveCards(from:"revealed", dest:"hand", count:"all", pick:{ family:"楽族" }), moveCards(from:"revealed", dest:"deckTop", count:"all")])`） | 動く：神話ブレイヴ召喚後に2枚オープンして楽族すべて回収／動かない：召喚辞退時はオープンしない |
| 2 | 【合体中】Lv2・Lv3『このスピリットのアタック時』「このターンの間、相手のスピリット/アルティメット1体をBP-12000する。この効果でBP0になったとき破壊する。」：合体中Lv2以上のアタック時、相手のスピリット/アルティメット1体をこのターンの間BP-12000し、この効果でBP0になったら破壊 | `CONFIRMED_RULES.md`（BP-0破壊） | 既存：`triggered` `onAttack`（`whileCombined: true, levels: [2, 3]`）+ `timedEffect`（`until: "turn", target: "opponentOne", filter: { kinds: ["spirit", "ultimate"] }, content: { type: "bp", amount: -12000, destroyAtZero: true }`） | 動く：BP12000以下をBP0にして破壊／動かない：非合体時・Lv1では不発 |

### BS48-063 三叉銃の神海賊ディアマンテ（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分の手札にある神話ブレイヴカード1枚を、コストを支払わずに召喚できる。そうしたとき、ブレイヴのコストを無視して、コスト6以下の相手のスピリット/アルティメット1体を破壊できる。」：①任意で手札の神話ブレイヴカード（`braveKind: "saga"`）1枚をノーコスト召喚 ②召喚できたとき、任意でブレイヴのコストを無視してコスト6以下の相手のスピリット/アルティメット1体を破壊 | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONFIRMED_RULES.md`（`costIgnoringBraves`） | **WS-1**＋既存：`triggered` `onSummon` + `pay`（`cost: moveCards(from:"hand", dest:"summon", count:1, optional:true, pick:{ sagaOnly: true })`、`then: destroy(count:1, optional:true, filter:{ costIgnoringBraves: { max: 6 }, kinds: ["spirit", "ultimate"] })`） | 動く：コスト6＋ブレイヴコスト5の合体スピリットも破壊できる／動かない：召喚辞退時や元コスト7以上は不可 |
| 2 | Lv2・Lv3『このスピリットのアタック時』「相手のデッキを上から5枚破棄する。さらに、このスピリットのシンボルを0にする。神話ブレイヴとの合体中、このスピリットの「相手へのデッキ破棄効果」の枚数を+3枚する。」：①アタック時に相手のデッキ上5枚破棄＋このバトルの間（またはターンの間？アタック時「さらに、このスピリットのシンボルを0にする」はバトル中）シンボル0 ②常時（神話ブレイヴ合体中）：このスピリットの「相手へのデッキ破棄効果」の枚数を+3枚（合計8枚破棄） | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONFIRMED_RULES.md`（`deckMillBonus`） | **WS-2**（`deckMillBonus` に `selfCombinedWithSagaBrave` 条件）＋既存：`triggered` `onAttack`（`levels: [2, 3]`）+ `sequence`（`discard` `from: "deck", side: "opponent", count: 5`、`timedEffect` `until: "battle", target: "self", content: { type: "symbolFix", count: 0 }`）＋`deckMillBonus`（`levels: [2, 3], sourceFilter: { cardName: "三叉銃の神海賊ディアマンテ" }, amount: 3, condition: { selfCombinedWithSagaBrave: true }`）。先例：`BS46-u06.json` | 動く：神話ブレイヴ合体中なら8枚破棄＋シンボル0／動かない：通常ブレイヴ合体中は5枚破棄 |

### BS48-068 聖刻騎兵エース・ヘジェウル（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【召喚条件：自分の武装スピリット/アルティメット1体以上】：系統「武装」を持つ自分のスピリット/アルティメットが1体以上いるとき召喚可 | `CONFIRMED_RULES.md`（アルティメット召喚条件） | 既存：`summonCondition`（`{ family: "武装", kinds: ["spirit", "ultimate"], count: 1 }`） | 動く：武装スピリットまたは武装アルティメット1体以上で召喚可／動かない：0体時は召喚不可 |
| 2 | Lv3・Lv4・Lv5『このアルティメットの召喚時』「相手の創界神ネクサスすべてのコアすべてをボイドに置ける。この効果はゲーム中に1回しか使えない。」：ゲーム中1回（カード名単位）、任意で相手の創界神ネクサスすべてのコアすべてをボイドに置く | `CONFIRMED_RULES.md`（「この効果はゲーム中に1回しか使えない」＝カード名ごと）／`GRANDWALKER.md` | 既存：`triggered` `onSummon`（`levels: [3, 4, 5], oncePerGameByName: true`）+ `takeGrandwalkerCores`（`pick: { side: "opponent" }, count: "all", share: "each", to: "void", optional: true`）。先例：`SD36.json` | 動く：相手創界神すべてから全コア除去／動かない：ゲーム中2体目の召喚時は使えない・辞退時は使用済みにならない |
| 3 | Lv4・Lv5『このアルティメットのアタック時』「ボイドからコア1個を自分のカード名：「創界神トト」に置く。さらに、神話ブレイヴとの合体中、このアルティメットはブロックされない。」：①ボイドからコア1個を自分のカード名完全一致「創界神トト」に置く ②さらに、神話ブレイヴ（`braveKind: "saga"`）と合体中なら、このバトルの間ブロックされない | `CHOUKOURIN_GENERIC_QA.md` Q29236／`GRANDWALKER.md` | **WS-2**＋既存：`triggered` `onAttack`（`levels: [4, 5]`）+ `sequence`（`placeGrandwalkerCores` `pick: { side: "own", name: "創界神トト" }, from: "void", count: 1, share: "one"`、`if` `selfCombinedWithSagaBrave` + `timedEffect` `until: "battle", target: "self", content: { type: "unblockable" }`） | 動く：創界神トトにコア+1し、神話ブレイヴ合体中ならアンブロッカブル／動かない：通常ブレイヴ合体中はブロックされる |

### BS48-073 聖蓮神剣リグ・ヴェーダ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：インディーダ＆創界神ネクサス」：コスト4以上のスピリット、または系統「インディーダ」を持つ創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own", family: "インディーダ" }` | 動く：コスト4以上スピリットまたはインディーダ創界神に合体可／動かない：オリン創界神には合体不可 |
| 2 | 【スピリット合体中】『このスピリットのアタック時』「相手のスピリット/アルティメット1体を指定してアタックできる。」：`hostKinds: ["spirit"]`（【転神】中の創界神ネクサスにも適用）。アタック時に相手のスピリット/アルティメット1体を指定してアタックできる（Q20668「はい、指定してアタックできます。」） | `SAGA_BRAVE.md` §3・§4／`BS48_QA.md` Q20668「はい、指定してアタックできます。」 | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], ability: null`）+ `designate`（`filter: { kinds: ["spirit", "ultimate"] }, optional: true`） | 動く：合体スピリット／転神中創界神のアタック時に指定アタック可／動かない：スピリット状態単独や非転神創界神では不発 |
| 3 | 【ネクサス合体中】【神域】『自分のアタックステップ』「〔このネクサスにコア3個以上〕系統：「古竜」/「創界神」を持つ自分のスピリットがブロックされたとき、相手のスピリット/アルティメット1体を破壊する。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神ネクサスにコア3個以上あるとき、系統「古竜」/「創界神」を持つ自分のスピリット（【転神】中創界神含む）がブロックされたら相手のスピリット/アルティメット1体を破壊 | `SAGA_BRAVE.md` §3・§4／`TENSHIN_SITES.md` | 既存：`fieldEvent` `ownSpiritBlocked`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "own", condition: { grandwalkers: { side: "own", self: true, minCores: 3 } }, subjectFilter: { family: ["古竜", "創界神"], kinds: ["spirit"] }`）+ `destroy`（`count: 1, filter: { kinds: ["spirit", "ultimate"] }`） | 動く：コア3個以上の合体中、古竜や転神中創界神がブロックされたら相手1体破壊／動かない：合体先コア2個以下では不発 |

### BS48-074 神双刃ゴッドエッジ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：創界神ネクサス」：コスト4以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト4以上スピリット／任意の創界神ネクサスに合体可／動かない：通常ネクサスには合体不可 |
| 2 | 【スピリット合体中】『このスピリットのアタック時』「このスピリットが相手のスピリットを破壊したとき、ターンに1回、このスピリットは回復する。」：`hostKinds: ["spirit"]`。アタック中にこのスピリットが相手のスピリットをバトル／効果で破壊したとき、個体ごとターンに1回回復する | `SAGA_BRAVE.md` §3／`CONJUNCTION.md`（「ターンに1回、」） | 既存：`fieldEvent` `opponentSpiritDestroyedBySelf`（`whileCombined: true, hostKinds: ["spirit"], ability: null, whileSelfAttacking: true, oncePerTurn: true`）+ `refresh`（`target: "self"`） | 動く：アタック中の破壊で1回回復／動かない：ブロック時の破壊・アルティメット破壊・2回目は不発 |
| 3 | 【ネクサス合体中】【神技：4】フラッシュ『自分のアタックステップ』「〔このネクサスのコア4個をボイドに置く〕BP8000以下の相手のスピリット1体を破壊する。この効果で破壊したスピリットの効果は発揮されない。」：`hostKinds: ["grandwalker"]`, `ability: "skill"`。合体先の創界神ネクサスのコア4個をボイドに置いて支払い、BP8000以下の相手スピリット1体を破壊し、その破壊したスピリットの効果を発揮させない | `SAGA_BRAVE.md` §3・§5（合体先創界神ネクサスからコア支払い） | 既存：`activated`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "skill", timing: "flash", phase: "attack", turn: "own"`）+ `pay`（`cost: { type: "grandwalkerCores", count: 4 }`, `then: { type: "destroy", count: 1, filter: { maxBp: 8000, kinds: ["spirit"] }, suppressDestroyedEffects: true }`） | 動く：合体先創界神から4個ボイド置きでBP8000以下破壊＆破壊時効果不発／動かない：相手アタックステップ・コア3個以下では起動不可 |

### BS48-075 破壊龍槍トリシューラ（u05）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：インディーダ＆創界神ネクサス」：コスト4以上のスピリット、または系統「インディーダ」を持つ創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own", family: "インディーダ" }` | 動く：コスト4以上スピリット／インディーダ創界神に合体可／動かない：他系統の創界神には合体不可 |
| 2 | 【スピリット合体中】『このスピリットのアタック時』「このターンの間、このスピリットの色とシンボルを無色として扱い、コア2個以下の相手のスピリット/アルティメット1体を破壊する。」：`hostKinds: ["spirit"]`。このターンの間このスピリットの色とシンボルを無色として扱い（Q20669「いいえ、軽減できません。」）、コア2個以下の相手のスピリット/アルティメット1体を破壊 | `SAGA_BRAVE.md` §3／`BS48_QA.md` Q20669「いいえ、軽減できません。」 | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], ability: null`）+ `sequence`（`timedEffect` `until: "turn", target: "self", content: { type: "colorless", includeSymbols: true }`、`destroy` `count: 1, filter: { maxCores: 2, kinds: ["spirit", "ultimate"] }`） | 動く：無色化により装甲を貫通してコア2個以下を破壊／動かない：無色シンボルは軽減に使えない |
| 3 | 【ネクサス合体中】【神域】『お互いのアタックステップ』「系統：「死竜」/「創界神」を持つ自分のスピリット/創界神ネクサスが、相手のスピリット/アルティメットを消滅/破壊したとき、そのスピリット/アルティメットの効果は発揮されない。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。お互いのアタックステップ中、フィールドの系統「死竜」/「創界神」を持つ自分のスピリット/創界神ネクサスが相手のスピリット/アルティメットを消滅/破壊したとき、その効果を発揮させない（Q20670「はい、発揮します。この効果は、系統：「死竜」/「創界神」を持つ自分のスピリット/創界神ネクサスが対象なので、スピリットカードで発揮する効果は対象に含まれません。」＝手札カード効果は対象外） | `SAGA_BRAVE.md` §3／`BS48_QA.md` Q20670 | **WS-6**（`destroyedByOwnEffectSuppressed` の消滅＋`grandwalker` 発生源拡張）：`globalConstraint`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "both"`）+ `destroyedByOwnEffectSuppressed`（`by: "effectOrBattle", includeVanish: true, source: { kinds: ["spirit", "grandwalker"], family: ["死竜", "創界神"] }, targetKinds: ["spirit", "ultimate"]`） | 動く：死竜スピリットやシヴァの【神域】による消滅/破壊で相手の破壊時・消滅時効果が不発／動かない：手札の死竜カードの【アクセル】破壊では相手効果が発揮する |

### BS48-076 神魔爪ゴッドネイル（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1『このブレイヴの召喚時』「相手のスピリット/アルティメット1体のコア2個を相手のリザーブに置く。この効果で消滅したとき、自分はデッキから1枚ドローする。」：①相手のスピリット/アルティメット1体のコア2個を相手のリザーブに置く ②この効果で消滅（コア0個）したとき1ドロー | `CONFIRMED_RULES.md`（消滅時ドロー） | 既存：`triggered` `onSummon` + `sequence`（`removeCores` `side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2, filter: { kinds: ["spirit", "ultimate"] }`、`if` `lastEmptied` + `draw` `count: 1`） | 動く：コア2個以下を消滅させたら1ドロー／動かない：コア3個以上で消滅しなかったらドローしない |
| 2 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：創界神ネクサス」：コスト4以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト4以上スピリット／創界神ネクサスに合体可／動かない：コスト3以下スピリットには合体不可 |

### BS48-077 天空双剣ホル＝エッジ（u06）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「合体している間、このブレイヴをコスト0にする。」：合体している間、このブレイヴのコストを0にする | `SAGA_BRAVE.md` §2／`CONFIRMED_RULES.md` | 既存：`globalConstraint` `braveCostAs`（`value: 0, selfOnly: true, whileCombined: true`）。先例：`BS47-u02.json` | 動く：合体中はブレイヴコスト+0／動かない：スピリット状態単独ではコスト5のまま |
| 2 | 合体条件1「合体条件：コスト4以上のアルティメット」／合体条件2「合体条件：「創界神ホルス」」：コスト4以上のアルティメット、またはカード名「創界神ホルス」に合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4, kinds: ["ultimate"] }`、`nexusBraveCondition: { side: "own", name: "創界神ホルス" }` | 動く：コスト4以上アルティメット／「創界神ホルス」に合体可／動かない：スピリットや他名の創界神には合体不可 |
| 3 | 【アルティメット合体中】『このアルティメットのアタック時』「相手のバーストは発動できない。」：`hostKinds: ["ultimate"]`。合体アルティメットがアタックしている間、相手はバーストを発動できない | `SAGA_BRAVE.md` §3（【転神】中創界神はアルティメットではない：Q1189） | 既存：`globalConstraint` `battleLockWhileBattling`（`whileCombined: true, hostKinds: ["ultimate"], ability: null, lock: "burst", role: "attacker"`）。先例：`BS48-u02.json` | 動く：合体アルティメットのアタック中、相手バースト不可／動かない：創界神合体中（転神中含む）は不発 |
| 4 | 【ネクサス合体中】【神域】『自分のアタックステップ』「〔このネクサスにコア4個以上〕系統：「爪鳥」を持つ自分のスピリット/アルティメットが相手の効果で破壊されたとき、このネクサスのLv1・Lv2【神技】を、コアをボイドに置いたものとしてただちに発揮できる。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神にコア4個以上あるとき、系統「爪鳥」を持つ自分のスピリット/アルティメットが相手の効果で破壊されたら、任意で合体先創界神のLv1・Lv2【神技】をコアをボイドに置いたものとしてただちに発揮できる | `SAGA_BRAVE.md` §3・§5 | **WS-7**（`useGrandwalkerSkill` の `target: "self"`・`levels: [1, 2]`・`optional: true` 対応）：`fieldEvent` `ownSpiritDestroyed`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "own", by: "opponentEffect", condition: { grandwalkers: { side: "own", self: true, minCores: 4 } }, subjectFilter: { family: "爪鳥", kinds: ["spirit", "ultimate"] }`）+ `useGrandwalkerSkill`（`target: "self", paidBy: "treatedAsPaid", treatedCount: null, levels: [1, 2], optional: true`） | 動く：爪鳥が相手効果で破壊されたとき合体先ホルスの【神技】をコア消費なしで発揮／動かない：バトル破壊や合体先コア3個以下では不発 |

### BS48-078 神刃牙ゴッドファング（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：創界神ネクサス」：コスト4以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト4以上スピリット／創界神ネクサスに合体可／動かない：コスト3以下には合体不可 |
| 2 | 【スピリット合体中】『このスピリットのアタック時』「疲労状態の相手のスピリット/アルティメット1体を手元に置く。この効果でコスト6以下のスピリット/アルティメットを手元に置いたとき、ボイドからコア1個をこのスピリットに置く。」：`hostKinds: ["spirit"]`。①疲労状態の相手のスピリット/アルティメット1体を相手の手元に置く ②手元に置いたカードがコスト6以下なら、ボイドからコア1個をこのスピリットに置く | `SAGA_BRAVE.md` §3／`CONFIRMED_RULES.md`（手元バウンス） | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], ability: null`）+ `sequence`（`bounce` `dest: "tegamoto", count: 1, filter: { rested: true, kinds: ["spirit", "ultimate"] }`、`if` `last: { cost: { max: 6 } }` + `placeCores` `from: "void", to: "self", count: 1`） | 動く：疲労コスト6以下を手元に置いてコア+1／動かない：コスト7以上を手元に置いた場合はコア+1しない |
| 3 | 【ネクサス合体中】【神域】『自分のアタックステップ』「〔このネクサスにコア4個以上〕コスト5以上の自分のスピリットがアタックしている間、相手のバーストは発動できない。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神にコア4個以上あり、コスト5以上の自分のスピリットがアタックしている間、相手はバーストを発動できない | `SAGA_BRAVE.md` §3 | 既存：`globalConstraint` `battleLockWhileBattling`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "own", condition: { grandwalkers: { side: "own", self: true, minCores: 4 } }, lock: "burst", role: "attacker", ownBattler: { cost: { min: 5 }, kinds: ["spirit"] }`）。先例：`SD28.json` | 動く：コア4個以上の合体中、コスト5以上スピリットのアタック中に相手バースト不可／動かない：コスト4以下のアタックや合体先コア3個以下では発動可 |

### BS48-079 聖刻神銃ジェフト＝グリフ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「合体している間、このブレイヴをコスト0にする。」：合体している間、このブレイヴのコストを0にする | `SAGA_BRAVE.md` §2 | 既存：`globalConstraint` `braveCostAs`（`value: 0, selfOnly: true, whileCombined: true`）。先例：`BS47-u02.json` | 動く：合体中コスト+0／動かない：スピリット状態ではコスト5 |
| 2 | 合体条件1「合体条件：コスト5以上のアルティメット」／合体条件2「合体条件：「創界神トト」」：コスト5以上のアルティメット、またはカード名「創界神トト」に合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 5, kinds: ["ultimate"] }`、`nexusBraveCondition: { side: "own", name: "創界神トト" }` | 動く：コスト5以上アルティメット／「創界神トト」に合体可／動かない：スピリットには合体不可 |
| 3 | 【アルティメット合体中】『このアルティメットのアタック時』「このアルティメットのBP以下の相手のスピリット1体をデッキの下に戻す。」：`hostKinds: ["ultimate"]`。合体アルティメットの実効BP以下の相手スピリット1体をデッキの下に戻す | `SAGA_BRAVE.md` §3 | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["ultimate"], ability: null`）+ `bounce`（`dest: "deckBottom", count: 1, filter: { maxBp: "selfBp", kinds: ["spirit"] }`） | 動く：合体後BP以下の相手スピリットをデッキ下へ／動かない：アルティメットは対象外 |
| 4 | 【ネクサス合体中】【神技：2】フラッシュ『お互いのアタックステップ』「〔アタックステップに1回、このネクサスのコア2個をボイドに置く〕系統：「武装」を持つ自分のアルティメット1体を回復させる。」：`hostKinds: ["grandwalker"]`, `ability: "skill"`。アタックステップに1回、合体先創界神ネクサスのコア2個をボイドに置いて支払い、系統「武装」を持つ自分のアルティメット1体を回復 | `SAGA_BRAVE.md` §3・§5 | 既存：`activated`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "skill", timing: "flash", phase: "attack", turn: "both", oncePerAttackStep: true`）+ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`, `then: { type: "refresh", count: 1, filter: { family: "武装", kinds: ["ultimate"] } }`）。先例：`BS47-u12.json` | 動く：合体先創界神からコア2個ボイド置きで武装アルティメット1体回復／動かない：同一アタックステップ2回目は起動不可 |

### BS48-080 神剛槍ゴッドランス（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：創界神ネクサス」：コスト4以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト4以上スピリット／創界神ネクサスに合体可／動かない：コスト3以下には合体不可 |
| 2 | 【スピリット合体中】『このスピリットのアタック時』「相手のスピリット1体を手札に戻す。この効果で戻したスピリットがコスト5以下のとき、ターンに1回、このスピリットは回復する。」：`hostKinds: ["spirit"]`。①相手スピリット1体を手札に戻す ②戻したスピリットがコスト5以下なら個体ごとターンに1回このスピリットを回復 | `SAGA_BRAVE.md` §3／`CONJUNCTION.md` | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], ability: null`）+ `sequence`（`bounce` `dest: "hand", count: 1, filter: { kinds: ["spirit"] }`、`if` `last: { cost: { max: 5 } }` + 個体ごと `oncePerTurn` `refresh` `target: "self"`） | 動く：コスト5以下バウンスで1回回復／動かない：コスト6以上バウンス・2回目は回復しない |
| 3 | 【ネクサス合体中】【神域】『自分のアタックステップ』「〔このネクサスにコア5個以上〕ブレイヴのコストを無視して、コスト8以上の自分のスピリットすべては、相手の合体していないスピリットからブロックされない。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神にコア5個以上あるとき、ブレイヴコストを除いてコスト8以上の自分のスピリットすべては、相手の合体していないスピリットからブロックされない | `SAGA_BRAVE.md` §3／`CONFIRMED_RULES.md`（`costIgnoringBraves`・`uncombined`） | 既存：`constraintGrant`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phaseTurn: { phase: "attack", turn: "own" }, condition: { grandwalkers: { side: "own", self: true, minCores: 5 } }, target: "ownAll", filter: { costIgnoringBraves: { min: 8 }, kinds: ["spirit"] }, constraint: { type: "unblockableBy", filter: { uncombined: true, kinds: ["spirit"] } }`） | 動く：元コスト8以上の自分スピリットは相手非合体スピリットにブロックされない／動かない：元コスト5＋ブレイヴコスト4（合計9）は対象外・相手合体スピリットからはブロック可 |

### BS48-081 美神霊杖バタフライ・エフェクト（u07）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：オリン＆創界神ネクサス」：コスト4以上のスピリット、または系統「オリン」を持つ創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own", family: "オリン" }` | 動く：コスト4以上スピリット／オリン創界神に合体可／動かない：インディーダ創界神には合体不可 |
| 2 | 【スピリット合体中】『このスピリットのアタック時』「自分がマジックカードを使用したとき、その効果発揮後、このバトルの間、このスピリットはブロックされない。」：`hostKinds: ["spirit"]`。このスピリットがアタックしている間、自分がマジックカードを使用しその効果発揮後、このバトルの間このスピリットはブロックされない | `SAGA_BRAVE.md` §3 | 既存：`fieldEvent` `ownMagicUsed`（`whileCombined: true, hostKinds: ["spirit"], ability: null, whileSelfAttacking: true`）+ `timedEffect`（`until: "battle", target: "self", content: { type: "unblockable" }`）。先例：`BS48-u03.json` | 動く：アタック中のフラッシュでマジック使用後にアンブロッカブル／動かない：非アタック時や相手マジック使用では不発 |
| 3 | 【ネクサス合体中】【神域】『お互いのアタックステップ』「〔このネクサスにコア4個以上〕自分が系統：「楽族」を持つマジックカードを使用したとき、その効果発揮後、同じ効果をもう1度だけ発揮できる。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神にコア4個以上あるとき、お互いのアタックステップに自分が系統「楽族」を持つマジックカードを使用したら、その効果発揮後に任意で同じ効果をもう1度だけ発揮できる（Q20671「はい、その通りです。」・Q22976「いいえ、置けません。このネクサスはマジックの使用に対して《神託》しますが、マジックの効果の発揮では《神託》しません。」＝再使用ではなく効果の再発揮） | `SAGA_BRAVE.md` §3／`BS48_QA.md` Q20671・Q22976 | **WS-8**（`repeatLastUsedMagicEffect`）：`fieldEvent` `ownMagicUsed`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "both", condition: { grandwalkers: { side: "own", self: true, minCores: 4 } }, pick: { family: "楽族" }`）+ `repeatLastUsedMagicEffect`（`optional: true`） | 動く：楽族マジックのフラッシュ効果発揮後にもう1度同じ効果を発揮し、《神託》は1回のみ／動かない：楽族以外のマジックや合体先コア3個以下では不発 |

### BS48-082 神星杖ゴッドスタッフ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「合体している間、このブレイヴをコスト0にする。」：合体している間、このブレイヴのコストを0にする | `SAGA_BRAVE.md` §2 | 既存：`globalConstraint` `braveCostAs`（`value: 0, selfOnly: true, whileCombined: true`）。先例：`BS47-u02.json` | 動く：合体中コスト+0／動かない：スピリット状態ではコスト5 |
| 2 | 合体条件1「合体条件：コスト5以上のアルティメット」／合体条件2「合体条件：創界神ネクサス」：コスト5以上のアルティメット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 5, kinds: ["ultimate"] }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト5以上アルティメット／創界神ネクサスに合体可／動かない：スピリットには合体不可 |
| 3 | 【アルティメット合体中】『このアルティメットのアタック時』「このターンの間、相手のスピリット/アルティメット1体をBP-8000する。この効果でBP0になったとき破壊する。」：`hostKinds: ["ultimate"]`。相手のスピリット/アルティメット1体をこのターンの間BP-8000し、BP0になったら破壊 | `SAGA_BRAVE.md` §3 | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["ultimate"], ability: null`）+ `timedEffect`（`until: "turn", target: "opponentOne", filter: { kinds: ["spirit", "ultimate"] }, content: { type: "bp", amount: -8000, destroyAtZero: true }`） | 動く：BP8000以下をBP0破壊／動かない：創界神合体中（転神中含む）は不発 |
| 4 | 【ネクサス合体中】【神技：3】フラッシュ『自分のアタックステップ』「〔このネクサスのコア3個をボイドに置く〕自分のライフのコア1個を自分のトラッシュに置くことで、相手のスピリット/アルティメット1体をデッキの下に戻す。」：`hostKinds: ["grandwalker"]`, `ability: "skill"`。合体先創界神ネクサスのコア3個をボイドに置いて起動し、任意で自分のライフのコア1個を自分のトラッシュに置くことで相手のスピリット/アルティメット1体をデッキの下に戻す | `SAGA_BRAVE.md` §3・§5 | 既存：`activated`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "skill", timing: "flash", phase: "attack", turn: "own"`）+ `pay`（`cost: { type: "grandwalkerCores", count: 3 }`, `then: pay(cost: removeCores(side:"own", from:["life"], to:"trash", count:1, optional:true), then: bounce(dest:"deckBottom", count:1, filter:{ kinds:["spirit","ultimate"] }))`） | 動く：合体先コア3個ボイド＋自分ライフ1個トラッシュで相手1体デッキ下／動かない：相手アタックステップやコア2個以下では起動不可 |

### BS48-083 神海三叉槍トリアイナ・ギガ（u01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：異合＆コスト4以上」／合体条件2「合体条件：「創界神ポセイドン」」：系統「異合」を持つコスト4以上のスピリット、またはカード名「創界神ポセイドン」に合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { family: "異合", minCost: 4 }`、`nexusBraveCondition: { side: "own", name: "創界神ポセイドン" }` | 動く：異合コスト4以上スピリット／「創界神ポセイドン」に合体可／動かない：他系統スピリットや他創界神には合体不可 |
| 2 | 【スピリット合体中】『このスピリットのアタック時』「相手のデッキを上から3枚破棄する。」：`hostKinds: ["spirit"]`。アタック時に相手のデッキ上から3枚破棄 | `SAGA_BRAVE.md` §3 | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], ability: null`）+ `discard`（`from: "deck", side: "opponent", count: 3`） | 動く：合体スピリットのアタック時に相手デッキ3枚破棄／動かない：非合体時は不発 |
| 3 | 【ネクサス合体中】【神域】『自分のアタックステップ』「〔このネクサスにコア3個以上〕系統：「異合」を持つ自分のスピリットがアタックしたとき、ボイドからコア1個を系統：「異合」を持つ自分のスピリットに置く。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神にコア3個以上あるとき、系統「異合」を持つ自分のスピリットがアタックしたら、ボイドからコア1個を系統「異合」を持つ自分のスピリット1体に置く | `SAGA_BRAVE.md` §3 | 既存：`fieldEvent` `ownSpiritAttacked`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "own", condition: { grandwalkers: { side: "own", self: true, minCores: 3 } }, subjectFilter: { family: "異合", kinds: ["spirit"] }`）+ `placeCores`（`from: "void", to: "ownSpirit", count: 1, filter: { family: "異合", kinds: ["spirit"] }`） | 動く：コア3個以上の合体中、異合スピリットのアタック時に異合スピリットへコア+1／動かない：コア2個以下や非異合アタックでは不発 |

### BS48-084 神魔剣ゴッドブレイド（u05）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「合体している間、このブレイヴをコスト0にする。」：合体している間、このブレイヴのコストを0にする | `SAGA_BRAVE.md` §2 | 既存：`globalConstraint` `braveCostAs`（`value: 0, selfOnly: true, whileCombined: true`）。先例：`BS47-u02.json` | 動く：合体中コスト+0／動かない：スピリット状態ではコスト5 |
| 2 | 合体条件1「合体条件：コスト4以上のアルティメット」／合体条件2「合体条件：創界神ネクサス」：コスト4以上のアルティメット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4, kinds: ["ultimate"] }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト4以上アルティメット／創界神ネクサスに合体可／動かない：スピリットには合体不可 |
| 3 | 【アルティメット合体中】『このアルティメットのアタック時』「相手がバーストを発動するとき、相手は3コスト支払わなければ発動できない。」：`hostKinds: ["ultimate"]`。合体アルティメットがアタックしている間、相手がバーストを発動宣言するとき3コスト余分に支払わなければ発動できない（Q20672「バーストの発動を宣言するときに支払います。その後、そのバーストが発動できなくなっても支払ったコストは戻りません。」・Q20673「そのバーストは発動できないので、そのまま元の状態に戻します。」・Q20674「いいえ、発動できません。この効果はセットしているカードではなく、プレイヤーが対象です。」） | `SAGA_BRAVE.md` §3／`BS48_QA.md` Q20672・Q20673・Q20674 | **WS-9**（`activationUseFee.ts` で `whileSelfAttacking` 判定）：`globalConstraint` `opponentActivationUseCost`（`whileCombined: true, hostKinds: ["ultimate"], ability: null, whileSelfAttacking: true, on: ["burst"], amount: 3`）。先例：`BS34-u19.json` | 動く：アタック中の相手バースト発動に3コスト必要（耐性持ちバーストにも適用）／動かない：アタック時以外は3コスト不要 |
| 4 | 【ネクサス合体中】【神技：1】フラッシュ『お互いのアタックステップ』「〔このネクサスのコア1個をボイドに置く〕コスト3以下の相手のスピリット/アルティメット1体を破壊する。」：`hostKinds: ["grandwalker"]`, `ability: "skill"`。合体先創界神ネクサスのコア1個をボイドに置いて支払い、コスト3以下の相手のスピリット/アルティメット1体を破壊 | `SAGA_BRAVE.md` §3・§5 | 既存：`activated`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "skill", timing: "flash", phase: "attack", turn: "both"`）+ `pay`（`cost: { type: "grandwalkerCores", count: 1 }`, `then: { type: "destroy", count: 1, filter: { cost: { max: 3 }, kinds: ["spirit", "ultimate"] } }`） | 動く：合体先コア1個ボイド置きでコスト3以下破壊／動かない：メインステップやコスト4以上は不可 |

### BS48-085 ブラフマーの創造神殿（u08）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「このカードは系統：「天渡」を持つ。」：領域を問わず系統「天渡」を持つ | `CONFIRMED_RULES.md` | 既存：カードデータ `family: ["天渡"]` | 動く：ゴッドシーカー等の系統「天渡」参照に該当 |
| 2 | Lv1・Lv2『お互いのアタックステップ』「相手は、バースト効果以外でコスト5以上のスピリットカード/アルティメットカードを召喚するとき、ライフのコア1個をボイドに置かなければ召喚できない。この効果でバーストは発動できない。」：お互いのアタックステップ中、相手がバースト効果以外でコスト5以上のスピリット/アルティメットカードを召喚するとき、通常ライフのコア1個をボイドに置かなければ召喚できない（Q22965「いいえ、違います。同時なら1個だけでかまいません。」・Q22966/Q22967：カードと効果発揮元の両方が耐性を持つ場合のみ免除・Q22968「はい、選べます。」）。この効果でのライフ減少でバーストは発動できない | `BS48_QA.md` Q22965・Q22966・Q22967・Q22968 | **WS-10**（`lifeToll` の `side: "opponent"`・`excludeBurst: true`・同時召喚1個対応）：`globalConstraint` `lifeToll`（`levels: [1, 2], phase: "attack", turn: "both", gate: "summon", side: "opponent", excludeBurst: true, oncePerSimultaneousSummon: true, count: 1, pick: { cardTypes: ["spirit", "ultimate"], cost: { min: 5 } }, noBurst: true`）。先例：`SD40.json` | 動く：アタックステップに相手がコスト5以上を効果召喚するときライフ1個ボイド（同時2体でも1個）・バースト不発／動かない：バースト召喚・コスト4以下・メインステップ・自分の召喚には掛からない |
| 3 | Lv2『自分のアタックステップ』「自分が【転神】を発揮したとき、自分はデッキから1枚ドローする。」：自分のアタックステップ中、自分が【転神】を発揮したとき1ドロー | `TENSHIN_SITES.md` | **WS-11**（`FIELD_EVENTS` の `"ownTenshin"`）：`fieldEvent` `ownTenshin`（`levels: [2], phase: "attack", turn: "own"`）+ `draw`（`count: 1`） | 動く：Lv2で自分アタックステップに【転神】発揮で1ドロー／動かない：Lv1や相手ターンでは不発 |

### BS48-RV007 ブレイヴドロー（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | メイン：「自分はデッキから2枚ドローする。その後、自分のデッキを上から3枚オープンする。その中の神話ブレイヴカード1枚を手札に加える。残ったカードは好きな順番でデッキの上か下だけに戻す。」：①2ドロー ②その後、デッキ上3枚オープン ③その中の神話ブレイヴカード（`braveKind: "saga"`）1枚を手札に加え、残りを好きな順番でデッキの上か下だけに戻す | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md` | **WS-1**＋既存：`magic` `main` + `sequence`（`draw` `count: 2`、`revealOpen` `count: 3`、`moveCards` `from: "revealed", dest: "hand", count: 1, pick: { sagaOnly: true }`、`moveCards` `from: "revealed", dest: "deckTopOrBottom", count: "all"`） | 動く：2ドロー後に神話ブレイヴ1枚回収し残りを上か下へ／動かない：通常ブレイヴは回収不可 |
| 2 | フラッシュ：「このターンの間、スピリット1体をBP+2000する。」：このターンの間、スピリット1体（自分・相手問わず）をBP+2000 | `CONFIRMED_RULES.md` | 既存：`magic` `flash` + `timedEffect`（`until: "turn", target: "anyOne", filter: { kinds: ["spirit"] }, content: { type: "bp", amount: 2000 }`） | 動く：スピリット1体をターン中BP+2000／動かない：アルティメットは対象外 |

### BS48-RV012 スピニングソード（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | フラッシュ：「相手のバースト1つの内容を見て、相手のデッキを上から、そのバーストのコストと同じ枚数破棄する。さらに、自分の神話ブレイヴがあるとき、そのバーストがコスト4/6/8なら破棄する。この効果はターンに1回しか使えない。」：カード名単位ターン1回。①相手のバースト1つの内容を見る（耐性持ちバーストは確認後に裏向きで戻し `lastMoved` 空で後続不発：Q25642「いいえ、破棄できません。」） ②そのバーストのコストと同じ枚数だけ相手デッキを上から破棄（`lastMoved` が上書きされる前に `costIn: [4, 6, 8]` を分岐判定して解決順を維持） ③さらに自分の場に神話ブレイヴ（`braveKind: "saga"`、スピリット状態・合体中を問わず）があり、見たバーストがコスト4/6/8ならそのバーストを破棄 | `BS48_QA.md` Q25642「いいえ、破棄できません。」／`CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md`（「この効果はターンに1回しか使えない」＝カード名ごと） | **WS-2**（`IfCond` の `ownSagaBrave`）＋既存：`magic` `flash`（`oncePerTurnByName: true`）+ `sequence`（`peekOpponentBurst`、`if` `last: { costIn: [4, 6, 8] }` `then: sequence([discard(from:"deck", side:"opponent", count:0, countCounter:"lastCost"), if(ownSagaBrave, discardOpponentBurst)])` `else: discard(from:"deck", side:"opponent", count:0, countCounter:"lastCost")`）。先例：`BS44-u05.json` | 動く：コスト6バースト確認→6枚破棄→自分の神話ブレイヴがあればバースト破棄／動かない：耐性バーストやコスト5バーストは破棄不可・同一ターン同名2枚目不可 |

### BS48-X07 神話宝剣グラン・デーヴァ（u06）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 6色扱い（赤/紫/緑/白/黄/青）：手札やトラッシュにあるときも6色のカードとして扱う（Q20675「赤/紫/緑/白/黄/青のブレイヴです。」・Q20676「はい、手札やトラッシュにあるときも6色のカードになります。」） | `BS48_QA.md` Q20675・Q20676 | 既存：`colors: ["red", "purple", "green", "white", "yellow", "blue"]` | 動く：6色すべてとして各色参照・軽減に該当 |
| 2 | 合体条件1「合体条件：コスト6以上」／合体条件2「合体条件：創界神ネクサス」：コスト6以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 6 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト6以上スピリット／創界神ネクサスに合体可／動かない：コスト5以下スピリットには合体不可 |
| 3 | 【スピリット合体中】【界放：2】『このスピリットのアタック時』「自分の創界神ネクサスのコア2個をこのスピリットに置くことで、相手のスピリット/アルティメット1体を手札に戻す。」：`hostKinds: ["spirit"]`。アタック時に任意で自分の創界神ネクサスからコア2個をこのスピリットに置くことで、相手のスピリット/アルティメット1体を手札に戻す | `SAGA_BRAVE.md` §3／`GRANDWALKER.md` | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], ability: null, keyword: "kaiho"`）+ `pay`（`cost: takeGrandwalkerCores(pick:{ side:"own" }, count:2, share:"spread", to:"self", optional:true)`, `then: bounce(dest:"hand", count:1, filter:{ kinds:["spirit","ultimate"] })`） | 動く：創界神コア2個をこのスピリットに移して相手1体バウンス／動かない：創界神コア1個以下では不発 |
| 4 | 【ネクサス合体中】【神域】『お互いのアタックステップ』「〔このネクサスにコア3個以上〕ターンに1回、このネクサスの【神技】/【転神】を使用するとき、ボイドに置くコア3個までを自分のトラッシュに置ける。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神にコア3個以上あるとき、個体ごとターンに1回、合体先創界神の【神技】/【転神】のコストでボイドに置くコアのうち3個までを任意で自分のトラッシュに置ける（Q20677「はい、置けます。」＝4個以上置く場合も3個までトラッシュ・残りをボイドへ） | `SAGA_BRAVE.md` §3／`BS48_QA.md` Q20677「はい、置けます。」 | **WS-12**（`grandwalkerSkillCoreRedirect`）：`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phaseTurn: { phase: "attack", turn: "both" }, condition: { grandwalkers: { side: "own", self: true, minCores: 3 } }, maxCores: 3, to: "ownTrash", oncePerTurn: true` | 動く：【神技：4】使用時に3個をトラッシュ・1個をボイドへ置ける／動かない：合体先コア2個以下や同ターン2回目は不可 |

### BS48-X08 創造の創界神ブラフマー（u02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 《神託》〔古竜/天渡/化神＆コスト3以上〕〔赤＆神装＆ブレイヴ〕：配置時（同名創界神が場になければデッキ上3枚トラッシュ、対象1枚につきコア+1）および対象スピリット/ブレイヴの召喚/煌臨時にコア+1できる | `GRANDWALKER.md` | 既存：`nexusKind: "grandwalker"`、`oracle: { targets: [{ cardType: "spirit", family: ["古竜", "天渡", "化神"], cost: { min: 3 } }, { cardType: "brave", color: "red", family: "神装" }], limit: null }`。先例：`BS48-SP01` | 動く：古竜コスト3以上や赤の神装ブレイヴ召喚でコア+1／動かない：コスト2以下の古竜や紫の神装ブレイヴは対象外 |
| 2 | Lv1・Lv2「このネクサスのシンボルは赤としても扱う。」：神シンボルを赤シンボルとしても扱う | `GRANDWALKER.md` | 既存：`colorAs`（`levels: [1, 2], colors: ["red"], ability: null`）。先例：`BS44-X07-e1` | 動く：赤軽減シンボル1つ分として使える |
| 3 | 【転神：2】Lv1・Lv2 フラッシュ『自分のアタックステップ』「〔このネクサスのコア2個をボイドに置く〕このターンの間、このネクサスは、Lv1/Lv2BPが3000のスピリットとしても扱い、創界神ネクサス以外では破壊されない。」：条件＝自分アタックステップのフラッシュでコア2個をボイドに置く／BP＝Lv1/Lv2とも3000／アタック可否＝スピリットとしても扱うためアタック・ブロック可（神話ブレイヴ合体中なら【スピリット合体中】効果も発揮・BP加算あり：Q1179・Q1205）／終了タイミング＝このターンの終了時（`until: "turn"`）／破壊耐性＝創界神ネクサス以外では破壊されない | `TENSHIN_SITES.md`／`SAGA_BRAVE.md` §4／`CHOUKOURIN_GENERIC_QA.md` Q1170〜Q1193 | 既存：`activated`（`ability: "skill", keyword: "tenshin", timing: "flash", phase: "attack", turn: "own", levels: [1, 2]`）+ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`, `then: { type: "tenshin", bp: 3000, until: "turn" }`） | 動く：自分アタックステップのフラッシュで2個支払い→ターン終了までBP3000のスピリットとしてアタック可＆創界神以外では破壊されない／動かない：相手ターンやコア1個以下では起動不可 |
| 4 | 【神技：2】Lv2 フラッシュ『お互いのアタックステップ』「〔このネクサスのコア2個をボイドに置く〕自分の手札/手元にある系統：「創造」を持つカード1枚を召喚する。」：Lv2（コア2個以上）でお互いのアタックステップのフラッシュにコア2個をボイドに置き、手札/手元から系統「創造」を持つカード1枚をコストを支払って召喚（Q22973「はい、召喚できます。フィールドの創界神ネクサスの効果で、手元のカードを対象にしているだけで、手元のカードの効果を使っているわけではありません。」） | `BS48_QA.md` Q22973／`GRANDWALKER.md` | 既存：`activated`（`ability: "skill", timing: "flash", phase: "attack", turn: "both", levels: [2]`）+ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`, `then: { type: "moveCards", from: ["hand", "tegamoto"], dest: "summon", count: 1, payCost: true, pick: { family: "創造" } }`） | 動く：手札/手元の系統「創造」カードを召喚（手元効果使用禁止中でも手元から召喚可）／動かない：Lv1（コア1個以下）では起動不可 |

### BS48-X09 破壊の創界神シヴァ（u02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 《神託》〔死竜/天渡/化神＆コスト3以上〕〔紫＆神装＆ブレイヴ〕：配置時（同名創界神が場になければデッキ上3枚トラッシュ、対象1枚につきコア+1）および対象スピリット/ブレイヴの召喚/煌臨時にコア+1できる | `GRANDWALKER.md` | 既存：`nexusKind: "grandwalker"`、`oracle: { targets: [{ cardType: "spirit", family: ["死竜", "天渡", "化神"], cost: { min: 3 } }, { cardType: "brave", color: "purple", family: "神装" }], limit: null }` | 動く：死竜コスト3以上や紫の神装ブレイヴ召喚でコア+1／動かない：コスト2以下死竜や赤の神装ブレイヴは対象外 |
| 2 | Lv1・Lv2「このネクサスのシンボルは紫としても扱う。」：神シンボルを紫シンボルとしても扱う | `GRANDWALKER.md` | 既存：`colorAs`（`levels: [1, 2], colors: ["purple"], ability: null`）。先例：`BS44-X07-e1` | 動く：紫軽減シンボル1つ分として使える |
| 3 | 【転神：2】Lv1・Lv2 フラッシュ『自分のアタックステップ』「〔このネクサスのコア2個をボイドに置く〕このターンの間、このネクサスは、Lv1/Lv2BPが3000のスピリットとしても扱い、創界神ネクサス以外では破壊されない。」：条件＝自分アタックステップのフラッシュでコア2個をボイドに置く／BP＝Lv1/Lv2とも3000／アタック可否＝スピリットとしても扱うためアタック・ブロック可／終了タイミング＝このターンの終了時（`until: "turn"`）／破壊耐性＝創界神ネクサス以外では破壊されない | `TENSHIN_SITES.md`／`SAGA_BRAVE.md` §4 | 既存：`activated`（`ability: "skill", keyword: "tenshin", timing: "flash", phase: "attack", turn: "own", levels: [1, 2]`）+ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`, `then: { type: "tenshin", bp: 3000, until: "turn" }`） | 動く：自分アタックステップのフラッシュで2個支払い→ターン終了までBP3000でアタック可／動かない：相手ターン・コア1個以下は不可 |
| 4 | 【神域】Lv2 フラッシュ『お互いのアタックステップ』「ターンに1回、自分の手札1枚を裏向きで手元に置くことで、コア3個以下の相手のスピリット/アルティメット1体を破壊する。」：Lv2（コア4個以上）でお互いのアタックステップのフラッシュに個体ごとターンに1回、手札1枚を裏向きで手元に置くことでコア3個以下の相手のスピリット/アルティメット1体を破壊 | `GRANDWALKER.md`／`CONJUNCTION.md` | 既存：`activated`（`ability: "domain", timing: "flash", phase: "attack", turn: "both", levels: [2], oncePerTurn: true`）+ `pay`（`cost: moveCards(from:"hand", dest:"tegamoto", faceDown:true, count:1)`, `then: destroy(count:1, filter:{ maxCores:3, kinds:["spirit","ultimate"] })`） | 動く：Lv2フラッシュで手札1枚裏向き手元置き→相手コア3個以下破壊／動かない：Lv1（コア3個以下）・手札0枚・同ターン2回目は不可 |

---

## SD48（12枚）

### SD48-001 小古龍シャルラ・ハロート（u04）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットのアタック時』「自分はデッキから1枚ドローする。」：アタック時に1ドロー | `CONFIRMED_RULES.md` | 既存：`triggered` `onAttack` + `draw`（`count: 1`） | 動く：アタック時に1ドロー |
| 2 | Lv2「神話ブレイヴと合体している自分のスピリット/創界神ネクサスすべてをBP+3000する。」：神話ブレイヴ（`braveKind: "saga"`）と合体している自分のスピリットおよび【転神】中の創界神ネクサスすべてをBP+3000（Q17044「いいえ、創界神ネクサスはBPを持たないので、BP+されません。」＝非【転神】の創界神ネクサスには乗らない） | `SD48_QA.md` Q17044「いいえ、創界神ネクサスはBPを持たないので、BP+されません。」／`CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-2**（`TargetFilter.combinedWithSagaBrave`）＋**WS-3**（`aura` の【転神】中創界神合流）：`aura`（`levels: [2], type: "bp", target: "ownAll", amount: 3000, filter: { combinedWithSagaBrave: true, kinds: ["spirit"] }, includeTenshinGrandwalkers: true`） | 動く：神話ブレイヴ合体中スピリットと転神中創界神がBP+3000／動かない：非転神の創界神ネクサス・通常ブレイヴ合体中・Lv1では不適用 |

### SD48-002 仙龍シュローカ（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分のデッキを上から4枚オープンできる。その中のネクサスカードの「ブラフマー」1枚と、「ジェネレイター」1枚と、神話ブレイヴカード1枚を手札に加える。残ったカードはデッキの下に戻す。」：①任意でデッキ上4枚オープン ②カード名に「ブラフマー」を含むネクサスカード1枚、カード名に「ジェネレイター」を含むカード1枚、神話ブレイヴカード（`braveKind: "saga"`）1枚を手札に加える ③残りをデッキの下に戻す | `CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-1**＋既存：`triggered` `onSummon` + `revealOpen`（`count: 4, optional: true`）+ `moveCards`（3枠：`{ cardType: "nexus", nameIncludes: "ブラフマー" }`・`{ nameIncludes: "ジェネレイター" }`・`{ sagaOnly: true }`）+ `moveCards`（`dest: "deckBottom", count: "all"`） | 動く：3枠該当で最大3枚回収し残りをデッキ下へ／動かない：通常ブレイヴは神話ブレイヴ枠で回収不可 |
| 2 | Lv2・Lv3「このスピリットは、相手の効果でフィールドを離れるとき、自分の手札1枚を破棄することで、同じ状態でフィールドに残る。」：相手の効果で破壊／バウンスによりフィールドを離れるとき、任意で手札1枚を破棄することで同じ状態で残る（Q17045「このスピリットが、相手の効果やBP比べで破壊されトラッシュに置かれるときと、フィールドから手札や手元、デッキに戻るときです。消滅したときは、このスピリットにLv1コスト以上のコアがなく同じ状態でフィールドに残れないため、手札1枚を破棄することもできません。」） | `SD48_QA.md` Q17045 | 既存：`stayOnLeave`（`levels: [2, 3], by: "opponentEffect", keepState: true, cost: { type: "discard", from: "hand", side: "own", count: 1 }`）。先例：`BS48-gw01.json` | 動く：相手効果の破壊/バウンス時に手札1枚破棄で同じ状態で残る／動かない：コア0個の消滅時や手札0枚時は残れない |

### SD48-004 火槍龍ティール・マーナム（u04）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットの召喚時』「BP5000以下の相手のスピリット1体を破壊することで、自分はデッキから1枚ドローする。」：BP5000以下の相手スピリット1体を破壊することで1ドロー | `CONJUNCTION.md`（「〜ことで、」） | 既存：`triggered` `onSummon` + `pay`（`cost: destroy(count:1, filter:{ maxBp:5000, kinds:["spirit"] })`, `then: draw(count:1)`） | 動く：BP5000以下破壊成功で1ドロー／動かない：対象不在・耐性で破壊失敗時はドローしない |
| 2 | Lv2『自分のアタックステップ』「神話ブレイヴと合体している自分のスピリット/創界神ネクサスすべてに“『このスピリットのアタック時』このスピリットのBP以下の相手のスピリット/アルティメット1体を破壊する”を与える。」：自分のアタックステップ中、神話ブレイヴ（`braveKind: "saga"`）と合体している自分のスピリットおよび【転神】中の創界神ネクサスすべてに当該アタック時効果を与える（Q17046「いいえ、スピリットとして扱っていないので、与えられません。」＝非【転神】の創界神ネクサスには与えない） | `SD48_QA.md` Q17046「いいえ、スピリットとして扱っていないので、与えられません。」／`CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-2**＋**WS-3**（`effectGrant` の【転神】中創界神合流）：`effectGrant`（`levels: [2], phaseTurn: { phase: "attack", turn: "own" }, filter: { combinedWithSagaBrave: true, kinds: ["spirit"] }, includeTenshinGrandwalkers: true, granted: { kind: "triggered", event: "onAttack", action: destroy(count:1, filter:{ maxBp:"selfBp", kinds:["spirit","ultimate"] }) }`） | 動く：神話ブレイヴ合体中スピリット／転神中創界神のアタック時にBP以下破壊／動かない：非転神創界神・通常ブレイヴ合体中・Lv1では付与されない |

### SD48-005 四拳龍ムドラー（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットのアタック時』「自分のデッキを上から1枚オープンできる。そのカードが神話ブレイヴカードのとき、BP10000以下の相手のスピリット1体を破壊する。オープンしたカードは手札に加える。」：①任意でデッキ上1枚オープン ②そのカードが神話ブレイヴカード（`braveKind: "saga"`）ならBP10000以下の相手スピリット1体を破壊 ③オープンしたカードを手札に加える | `CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-1**＋既存：`triggered` `onAttack` + `revealOpen`（`count: 1, optional: true`）+ `sequence`（`if` `last: { sagaOnly: true }` + `destroy` `count: 1, filter: { maxBp: 10000, kinds: ["spirit"] }`、`moveCards` `from: "revealed", dest: "hand", count: "all"`） | 動く：神話ブレイヴが出たらBP10000以下破壊＋手札へ／動かない：通常ブレイヴが出ても手札には加わるが破壊しない |
| 2 | Lv2『このスピリットのアタック時』「ボイドからコア1個を自分の赤の創界神ネクサスに置く。」：ボイドからコア1個を自分の赤の創界神ネクサス1つに置く | `GRANDWALKER.md` | 既存：`triggered` `onAttack`（`levels: [2]`）+ `placeGrandwalkerCores`（`pick: { side: "own", color: "red" }, from: "void", count: 1, share: "one"`） | 動く：Lv2アタック時に赤創界神へコア+1／動かない：Lv1や赤以外の創界神のみでは不発 |

### SD48-006 溶弾龍ジャティス・ワラム（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットのアタック時』「BP4000以下の相手のスピリット/アルティメット1体を破壊する。」：BP4000以下の相手のスピリット/アルティメット1体を破壊 | `CONFIRMED_RULES.md` | 既存：`triggered` `onAttack` + `destroy`（`count: 1, filter: { maxBp: 4000, kinds: ["spirit", "ultimate"] }`） | 動く：BP4000以下の相手スピリット/アルティメット破壊 |
| 2 | Lv2「神話ブレイヴと合体している自分のスピリットすべては、相手の効果でフィールドから手札/デッキに戻らない。」：神話ブレイヴ（`braveKind: "saga"`）と合体している自分のスピリットすべてに、相手効果による手札/デッキバウンス耐性を付与 | `CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-2**＋既存：`constraintGrant`（`levels: [2], target: "ownAll", filter: { combinedWithSagaBrave: true, kinds: ["spirit"] }, constraint: { type: "cantBounce", by: "opponentEffect", dests: ["hand", "deck"] }`） | 動く：神話ブレイヴ合体中スピリットは手札/デッキに戻らない／動かない：通常ブレイヴ合体中や手元バウンスは防げない |

### SD48-007 古代象龍マンモ・ラーガ（u02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットのアタック時』「相手のスピリット/アルティメット1体を指定してアタックできる。そうしたとき、このバトルの間、このスピリットをBP+10000する。」：①任意で相手のスピリット/アルティメット1体を指定アタック（Q17047「はい、指定してアタックできます。」＝【転神】中創界神も可） ②指定したとき、このバトルの間BP+10000 | `SD48_QA.md` Q17047「はい、指定してアタックできます。」／`CONJUNCTION.md`（「そうしたとき」） | 既存：`triggered` `onAttack` + `pay`（`cost: designate(filter:{ kinds:["spirit","ultimate"] }, optional:true)`, `then: timedEffect(until:"battle", target:"self", content:{ type:"bp", amount:10000 })`） | 動く：指定アタック成功でバトル中BP+10000／動かない：指定アタックしなかった場合はBP+されない |
| 2 | 【合体中】Lv2『このスピリットのアタック時』「バトル終了時、相手のライフのコア1個を相手のリザーブに置く。」：合体中Lv2のアタック時、バトル終了時に相手のライフのコア1個を相手のリザーブに置く | `CONFIRMED_RULES.md` | 既存：`triggered` `onAttack`（`whileCombined: true, levels: [2]`）+ `timedEffect`（`until: "battleEnd", lifeCrush(count:1, dest:"reserve")`） | 動く：合体中Lv2アタックのバトル終了時に相手ライフ1減／動かない：非合体時・Lv1は不発 |

### SD48-008 古龍隊長ソルカットゥ（u03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分のデッキを上から3枚オープンできる。その中の神話ブレイヴカード1枚を、1コスト支払って召喚できる。残ったカードは破棄する。」：①任意でデッキ上3枚オープン ②その中の神話ブレイヴカード（`braveKind: "saga"`）1枚を任意で1コスト支払って召喚 ③残ったカードをトラッシュに破棄 | `CHOUKOURIN_GENERIC_QA.md` Q29236 | **WS-1**＋既存：`triggered` `onSummon` + `revealOpen`（`count: 3, optional: true`）+ `sequence`（`moveCards` `from: "revealed", dest: "summon", count: 1, optional: true, costOverride: 1, pick: { sagaOnly: true }`、`moveCards` `from: "revealed", dest: "trash", count: "all"`） | 動く：オープンした神話ブレイヴを1コスト召喚し残り破棄／動かない：通常ブレイヴは召喚不可 |
| 2 | Lv2・Lv3『このスピリットのアタック時』「BP10000以下の相手のスピリット1体を破壊する。この効果で破壊したスピリットの効果は発揮されない。」：BP10000以下の相手スピリット1体を破壊し、その破壊したスピリットの効果を発揮させない | `CONFIRMED_RULES.md` | 既存：`triggered` `onAttack`（`levels: [2, 3]`）+ `destroy`（`count: 1, filter: { maxBp: 10000, kinds: ["spirit"] }, suppressDestroyedEffects: true`） | 動く：BP10000以下破壊＆破壊時効果不発／動かない：Lv1やアルティメットは不可 |

### SD48-011 神拳甲ガンドレット（u02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1『このブレイヴの召喚時』「BP5000以下の相手のスピリット1体を破壊する。」：BP5000以下の相手スピリット1体を破壊 | `CONFIRMED_RULES.md` | 既存：`triggered` `onSummon` + `destroy`（`count: 1, filter: { maxBp: 5000, kinds: ["spirit"] }`） | 動く：召喚時にBP5000以下の相手スピリット破壊 |
| 2 | 合体条件1「合体条件：コスト4以上」／合体条件2「合体条件：創界神ネクサス」：コスト4以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 4 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト4以上スピリット／創界神ネクサスに合体可／動かない：コスト3以下には合体不可 |

### SD48-012 神環杖リガ・シャクティ（u02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 合体条件1「合体条件：コスト3以上」／合体条件2「合体条件：創界神ネクサス」：コスト3以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 3 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト3以上スピリット／創界神ネクサスに合体可／動かない：コスト2以下には合体不可 |
| 2 | 【スピリット合体中】『相手のアタックステップ』「相手のスピリットがアタックしたとき、このスピリットは回復する。」：`hostKinds: ["spirit"]`。相手のアタックステップ中、相手スピリットがアタックしたとき合体スピリットを回復 | `SAGA_BRAVE.md` §3 | 既存：`fieldEvent` `opponentSpiritAttacked`（`whileCombined: true, hostKinds: ["spirit"], ability: null, phase: "attack", turn: "opponent", subjectFilter: { kinds: ["spirit"] }`）+ `refresh`（`target: "self"`） | 動く：相手スピリットのアタックごとに回復／動かない：相手アルティメットのアタックや自分ターンでは不発 |
| 3 | 【ネクサス合体中】【神技：2】フラッシュ『相手のアタックステップ』「〔このネクサスのコア2個をボイドに置く〕自分のスピリット1体を回復させる。」：`hostKinds: ["grandwalker"]`, `ability: "skill"`。相手アタックステップのフラッシュに、合体先創界神ネクサスのコア2個をボイドに置いて支払い、自分のスピリット1体を回復 | `SAGA_BRAVE.md` §3・§5 | 既存：`activated`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "skill", timing: "flash", phase: "attack", turn: "opponent"`）+ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`, `then: { type: "refresh", count: 1, filter: { kinds: ["spirit"] } }`） | 動く：相手アタックステップにコア2個ボイド置きで自分スピリット1体回復／動かない：自分アタックステップやコア1個以下では不可 |

### SD48-X01 創造龍ジェネレイタードラゴン（u04）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』「BP10000以下の相手のスピリット1体を破壊し、自分の手札にある神話ブレイヴカード1枚を、1コスト支払って召喚できる。」：①BP10000以下の相手スピリット1体を破壊 ②任意で手札の神話ブレイヴカード（`braveKind: "saga"`）1枚を1コスト支払って召喚（「し、」で独立解決） | `CHOUKOURIN_GENERIC_QA.md` Q29236／`CONJUNCTION.md`（「し、」） | **WS-1**＋既存：`triggered` `onAttack` + `sequence`（`destroy` `count: 1, filter: { maxBp: 10000, kinds: ["spirit"] }`、`moveCards` `from: "hand", dest: "summon", count: 1, optional: true, costOverride: 1, pick: { sagaOnly: true }`） | 動く：破壊対象がいなくても手札の神話ブレイヴを1コスト召喚可／動かない：通常ブレイヴは対象外 |
| 2 | Lv1・Lv2・Lv3 フラッシュ『お互いのアタックステップ』「自分の創界神ネクサスのブレイヴ1つを分離させ、このスピリットに合体できる。そうしたとき、このスピリットは回復する。」：フラッシュで任意に自分の創界神ネクサスに合体中のブレイヴ1つをスピリット状態にせず直接このスピリットへ合体させ（Q17050「いいえ、スピリット状態にならずにそのままこのスピリットに合体します。その際、コアの移動はできません。」）、合体できたときこのスピリットを回復する（Q17051：合体条件不一致等で合体できない場合は分離したブレイヴをLv1以上コア置きでスピリット状態にするか破棄するか持ち主が選び、このスピリットは回復しない） | `SD48_QA.md` Q17050・Q17051 | **WS-13**（`transferGrandwalkerBraveToSelf`）：`activated`（`timing: "flash", phase: "attack", turn: "both", levels: [1, 2, 3]`）+ `transferGrandwalkerBraveToSelf`（`optional: true, then: { type: "refresh", target: "self" }`） | 動く：創界神のブレイヴを直接合体して回復（コア移動なし）／動かない：合体不能時は分離後にスピリット化/破棄を選び、回復しない |
| 3 | Lv2・Lv3『自分のアタックステップ』「神話ブレイヴと合体している自分のスピリット/創界神ネクサスすべてに赤のシンボル1つを追加する。」：自分のアタックステップ中、神話ブレイヴ（`braveKind: "saga"`）と合体している自分のスピリットおよび創界神ネクサス（非【転神】含む）すべてに赤シンボル1つを追加 | `CHOUKOURIN_GENERIC_QA.md` Q29236／`SAGA_BRAVE.md` §4 | **WS-2**（`TargetFilter.combinedWithSagaBrave`・`GrandwalkerPick.combinedWithSagaBrave`）＋既存：`symbolAddGrant`（`levels: [2, 3], target: "ownAll", filter: { combinedWithSagaBrave: true, kinds: ["spirit"] }, alsoGrandwalkers: { side: "own", combinedWithSagaBrave: true }, color: "red", count: 1, phaseTurn: { phase: "attack", turn: "own" }`）。先例：`server/src/logic/state/continuous.ts:1206` | 動く：神話ブレイヴ合体中スピリットと創界神（非転神含む）に赤シンボル+1／動かない：通常ブレイヴ合体中や相手ターン・Lv1では追加されない |

### SD48-X02 大神剣アラマンディー（u04）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 6色扱い（赤/紫/緑/白/黄/青）：手札やトラッシュにあるときも6色のカードとして扱う（Q21645「赤/紫/緑/白/黄/青のブレイヴです。」・Q21646「はい、手札やトラッシュにあるときも6色のカードになります。」） | `SD48_QA.md` Q21645・Q21646 | 既存：`colors: ["red", "purple", "green", "white", "yellow", "blue"]` | 動く：6色すべてとして扱われる |
| 2 | 合体条件1「合体条件：コスト5以上」／合体条件2「合体条件：創界神ネクサス」：コスト5以上のスピリット、または創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { minCost: 5 }`、`nexusBraveCondition: { side: "own" }` | 動く：コスト5以上スピリット／創界神ネクサスに合体可／動かない：コスト4以下スピリットには合体不可 |
| 3 | 【スピリット合体中】『このスピリットのアタック時』「BP10000以下の相手のスピリット/アルティメット1体を破壊し、自分はデッキから1枚ドローする。」：`hostKinds: ["spirit"]`。①BP10000以下の相手のスピリット/アルティメット1体を破壊 ②1ドロー（「し、」で独立解決） | `SAGA_BRAVE.md` §3／`CONJUNCTION.md`（「し、」） | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], ability: null`）+ `sequence`（`destroy` `count: 1, filter: { maxBp: 10000, kinds: ["spirit", "ultimate"] }`、`draw` `count: 1`） | 動く：破壊対象がいなくても1ドロー／動かない：非合体時は不発 |
| 4 | 【ネクサス合体中】【神域】「このネクサスのシンボルは赤/紫/緑/白/黄/青としても扱う。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。合体先創界神ネクサスのシンボルを6色すべてとしても扱う | `SAGA_BRAVE.md` §3 | **WS-4**（`colorAs` の `whileCombined`・`hostKinds` 対応）：`colorAs`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", symbolOnly: true, colors: ["red", "purple", "green", "white", "yellow", "blue"]`） | 動く：合体先創界神のシンボルが6色すべての軽減に使える／動かない：分離後は元のシンボル色に戻る |

### SD48-X03 創界神ブラフマー（u02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 6色扱い（赤/紫/緑/白/黄/青）：手札やトラッシュにあるときも6色のカードとして扱う（Q24236「赤/紫/緑/白/黄/青のネクサスです。」・Q24237「はい、手札やトラッシュにあるときも6色のカードになります。」） | `SD48_QA.md` Q24236・Q24237 | 既存：`colors: ["red", "purple", "green", "white", "yellow", "blue"]` | 動く：6色すべてとして各色参照に該当 |
| 2 | 《神託》〔古竜/界渡/化神＆コスト3以上〕〔神装＆ブレイヴ〕：配置時（同名創界神が場になければデッキ上3枚トラッシュ、対象1枚につきコア+1）および対象スピリット/ブレイヴの召喚/煌臨時にコア+1できる | `GRANDWALKER.md` | 既存：`nexusKind: "grandwalker"`、`oracle: { targets: [{ cardType: "spirit", family: ["古竜", "界渡", "化神"], cost: { min: 3 } }, { cardType: "brave", family: "神装" }], limit: null }` | 動く：古竜/界渡/化神コスト3以上・神装ブレイヴ召喚でコア+1／動かない：霊装ブレイヴやコスト2以下は対象外 |
| 3 | 【転神：2】Lv1・Lv2『自分のアタックステップ開始時』「〔このネクサスのコア2個をボイドに置く〕このターンの間、このネクサスは、Lv1/Lv2BPが5000のスピリットとしても扱い、創界神ネクサス以外では破壊されない。」：条件＝自分のアタックステップ開始時に任意でコア2個をボイドに置く／BP＝Lv1/Lv2とも5000／アタック可否＝スピリットとしても扱うためアタック・ブロック可／終了タイミング＝このターンの終了時（`until: "turn"`）／破壊耐性＝創界神ネクサス以外では破壊されない | `TENSHIN_SITES.md`／`SAGA_BRAVE.md` §4 | 既存：`step`（`step: "ownAttackStart", ability: "skill", keyword: "tenshin", levels: [1, 2]`）+ `pay`（`cost: { type: "grandwalkerCores", count: 2, optional: true }`, `then: { type: "tenshin", bp: 5000, until: "turn" }`） | 動く：自分アタックステップ開始時に2個支払い→ターン終了までBP5000でアタック可／動かない：コア1個以下や辞退時は転神しない |
| 4 | 【神域】Lv2『自分のアタックステップ』「自分の合体スピリットがアタックしている間、相手は効果でアタックステップを終了できない。」：Lv2（コア4個以上）で自分の合体スピリット（【転神】中かつ合体中の創界神ネクサスも含む：Q24239「はい、終了しなくなります。」）がアタックしている間、相手は効果でアタックステップを終了できない | `SD48_QA.md` Q24239「はい、終了しなくなります。」／`TENSHIN_SITES.md` | 既存：`globalConstraint` `cantEndAttackStepByEffect`（`ability: "domain", levels: [2], phase: "attack", turn: "own", side: "opponent", condition: { ownAttacker: { combined: true, kinds: ["spirit"] } }`）。先例：`BS44-u08.json` | 動く：合体スピリット／合体＋転神中創界神のアタック中に相手の絶甲氷盾等のステップ終了を止める／動かない：非合体スピリットのアタックやLv1（コア3個以下）では終了できる |

---

## SD49（1枚）

### SD49-005 十二星槍ゾディアックランサー（u05）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「このカードの軽減シンボルは赤/紫/緑/白/黄/青としても扱う。」：手札等から召喚するとき、神軽減シンボル3つを6色いずれのシンボルでも軽減できる | `CONFIRMED_RULES.md` | 既存：`reductionAlsoColor`（`scope: "self", colors: ["red", "purple", "green", "white", "yellow", "blue"]`）。先例：`BS47-u12.json` | 動く：赤〜青のいずれのシンボルでも軽減可 |
| 2 | 合体条件1「合体条件：光導＆コスト5以上」／合体条件2「合体条件：光導＆創界神ネクサス」：系統「光導」を持つコスト5以上のスピリット、または系統「光導」を持つ創界神ネクサスに合体できる（神話ブレイヴ） | `SAGA_BRAVE.md` §1・§2 | 既存：`braveKind: "saga"`、`braveCondition: { family: "光導", minCost: 5 }`、`nexusBraveCondition: { side: "own", family: "光導" }` | 動く：光導コスト5以上スピリット／光導創界神に合体可／動かない：他系統には合体不可 |
| 3 | 【スピリット合体中】『このスピリットのアタック時』「指定する効果以外でブロックされたとき、お互い、フラッシュタイミングを行えない。さらに、BPを比べ相手のスピリット/アルティメットだけを破壊したとき、相手のライフのコア1個を相手のリザーブに置く。」：`hostKinds: ["spirit"]`。①通常ブロック（指定アタック等以外）されたとき、お互いブロック後のフラッシュタイミング（フラッシュ②）を行えず直ちにバトル解決へ進む（Q19790〜Q19795：フラッシュ効果・《煌臨》・【神技】・【アクセル】等はすべて「いいえ、行えません。」／「いいえ、使用できません。」、バースト発動のみ可） ②さらに、BP比べで相手のスピリット/アルティメットだけを破壊したとき（相打ち除く）、相手のライフのコア1個を相手のリザーブに置く | `SAGA_BRAVE.md` §3／`SD49_QA.md` Q19788〜Q19795 | **WS-14**（`skipPostBlockFlash`）＋既存：`globalConstraint`（`whileCombined: true, hostKinds: ["spirit"], ability: null, whileSelfAttacking: true, constraint: { type: "skipPostBlockFlash", excludeDesignatedBlock: true }`）＋`triggered` `onBattleWin`（`whileCombined: true, hostKinds: ["spirit"], ability: null, bpCompareOnly: true, opponentOnlyDestroyed: true`）+ `lifeCrush`（`count: 1, dest: "reserve"`） | 動く：通常ブロック時にフラッシュ②を飛ばしてBP比べ→相手のみ破壊でライフ1減／動かない：指定アタックによるブロック時はフラッシュ②を行える・相打ち時はライフ減少なし |
| 4 | 【ネクサス合体中】【神域】『自分のエンドステップ』「系統：「光導」を持つ自分のスピリットすべてを回復させる。」：`hostKinds: ["grandwalker"]`, `ability: "domain"`。自分のエンドステップに系統「光導」を持つ自分のスピリットすべてを回復させる | `SAGA_BRAVE.md` §3 | 既存：`step`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", step: "ownEnd"`）+ `refresh`（`count: "all", filter: { family: "光導", kinds: ["spirit"] }`） | 動く：自分エンドステップに光導スピリットすべて回復／動かない：相手エンドステップや他系統は回復しない |
