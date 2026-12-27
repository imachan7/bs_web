# CB07 処理順の表（全72枚）

`data/staging/CB07.json`（全72枚・全175節）のすべての効果節について、原文を「」で写した上で処理順（読み）・対応する既存／不足部品・公式Q&A根拠（`docs/design/CB07_QA.md`）をまとめた設計表。
足りない部品の一覧は `docs/design/CB07_PARTS.md`（`FCB07-1`〜`FCB07-20` の20件。該当23枚、既存部品のみで即実装できるカード49枚）。

- 根拠欄の **読み** は、効果文と公式Q&Aに明記がなく、既存実装や汎用裁定からの読みで置いた箇所を示す（1行：`CB07-056` #2）。
- 各行の `読み（処理順）` は `「<data/staging/CB07.json の effect 原文そのまま（改行は " / " で連結）>」：<読み>` の形で記載する。

## CB07-001 ギルモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のデッキを上から5枚オープンできる。 / その中のカード名：「松田 啓人」1枚と、系統：「滅龍」を持つスピリットカード1枚と、カード名：「グラニ」1枚を手札に加える。 / 残ったカードは好きな順番でデッキの下に戻す。」：Lv1･Lv2･Lv3召喚時、任意でデッキ上5枚をオープンし、カード名「松田 啓人」1枚・系統「滅龍」のスピリットカード1枚・カード名「グラニ」1枚を各1枚まで手札に加え、残りを好きな順番でデッキの下に戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2, 3]`）→ `revealAndPick`（`count: 5`, `optional: true`, `picks: [{ cardName: "松田 啓人", count: 1 }, { family: "滅龍", cardType: "spirit", count: 1 }, { cardName: "グラニ", count: 1 }]`, `rest: "deckBottom"`） | 効果文 |
| 2 | 「Lv2･Lv3【進化：赤】『自分のアタックステップ開始時』 / このスピリットを手札に戻すことで、手札にある系統：「成熟期」を持つ赤のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2･Lv3の自アタックステップ開始時、自身を手札に戻すことで手札の系統「成熟期」の赤スピリットカード1枚を無償召喚。 | `step`（`phase: "attack"`, `turn: "own"`, `levels: [2, 3]`, `keyword: "shinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "shinka"`, `pick: { cardType: "spirit", color: "red", family: "成熟期" }`） | Q13431（【進化】汎用） |

## CB07-002 レオモン（テイマーズ）

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『相手によるこのスピリットの消滅/破壊時』 / 自分の手札にある系統：「究極体」を持つ赤1色のスピリットカード1枚を、1コスト支払って召喚できる。」：Lv1･Lv2･Lv3で相手による消滅/破壊時、任意で手札の系統「究極体」の赤1色スピリットカード1枚を1コスト支払って召喚（有償召喚）。 | `triggered`（`trigger: "onDestroyOrVanish"`, `by: "opponent"`, `levels: [1, 2, 3]`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `optional: true`, `pick: { cardType: "spirit", singleColor: "red", family: "究極体" }`） | 効果文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分はデッキから1枚ドローできる。」：Lv2･Lv3アタック時、任意で1枚ドロー。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `draw`（`count: 1`, `optional: true`） | 効果文 |
| 3 | 「Lv3【超進化：赤】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ赤のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv3アタック時、自身を手札に戻すことで手札の系統「完全体」の赤スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [3]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "red", family: "完全体" }`） | Q13432（【超進化】汎用） |

## CB07-003 ダークティラノモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットのアタック時』 / このスピリットをBP+3000する。」：Lv1･Lv2アタック時、このバトル中自身をBP+3000。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`）→ `timedEffect`（`duration: "battle"`, `target: "self"`, `content: [{ type: "bp", amount: 3000 }]`） | 効果文 |
| 2 | 「Lv1･Lv2【真・激突】『このスピリットのアタック時』 / 相手のスピリット/アルティメットは、可能ならブロックする。」：Lv1･Lv2アタック時、相手のスピリット/アルティメットに可能ならブロックを強制。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`, `keyword: "shinGekitotsu"`）→ `timedEffect`（`duration: "battle"`, `content: [{ type: "opponentMustBlock", includeUltimate: true }]`） | Q13433（【真・激突】汎用） |
| 3 | 「Lv2【超進化：赤/紫】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ赤/紫のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2アタック時、自身を手札に戻すことで手札の系統「完全体」の赤/紫スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", colors: ["red", "purple"], family: "完全体" }`） | Q13434（【超進化】汎用） |

## CB07-004 グラウモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3 / 相手は、このスピリットのコアを取り除けない。」：Lv1･Lv2･Lv3常時、相手はこのスピリットのコアを取り除けない。 | `coresProtected`（`levels: [1, 2, 3]`, `target: "self"`, `by: "opponent"`） | 効果文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / BP7000以下の相手のスピリット1体を破壊する。 / または、相手のネクサス1つを破壊する。」：Lv1･Lv2･Lv3アタック時、BP7000以下の相手スピリット1体破壊か相手ネクサス1つ破壊のいずれかを選んで解決。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2, 3]`）→ `choose`（`[destroy({ side: "opponent", kinds: ["spirit"], maxBp: 7000 }, count: 1), destroy({ side: "opponent", kinds: ["nexus"] }, count: 1)]`） | 効果文 |
| 3 | 「Lv2･Lv3【超進化：赤】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ赤のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2･Lv3アタック時、自身を手札に戻すことで手札の系統「完全体」の赤スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "red", family: "完全体" }`） | Q13435（【超進化】汎用） |

## CB07-005 ミヒラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 相手のネクサス2つを破壊する。」：Lv1･Lv2召喚時、相手ネクサス2つを破壊。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `destroy`（`filter: { side: "opponent", kinds: ["nexus"] }`, `count: 2`） | 効果文 |
| 2 | 「Lv2『このスピリットのアタック時』 / 自分のデッキを上から1枚オープンできる。 / そのカードが系統：「完全体」/「究極体」を持つスピリットカードのとき、BP6000以下の相手のスピリット3体を破壊する。 / そのカードは手札に加える。」：Lv2アタック時、任意でデッキ上1枚をオープンし、系統「完全体」/「究極体」のスピリットカードならBP6000以下の相手スピリット3体を破壊し、オープンしたカードは条件の成否にかかわらず手札に加える。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）→ `revealAndPick`（`count: 1`, `optional: true`, `thenIfMatch: { pick: { cardType: "spirit", family: ["完全体", "究極体"] }, action: destroy({ side: "opponent", kinds: ["spirit"], maxBp: 6000 }, count: 3) }`, `rest: "hand"`） | 効果文 |

## CB07-006 インダラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / 系統：「完全体」/「究極体」を持つ自分のスピリットすべてに“『このスピリットのアタック時』相手のスピリット/アルティメットは、可能ならブロックする。 / ブロックされたバトルの終了時、相手のライフのコア1個を相手のリザーブに置く”を与える。」：Lv1･Lv2常時、系統「完全体」/「究極体」を持つ自スピリットすべてに、アタック時の相手スピリット/アルティメット強制ブロックとブロックされたバトル終了時の相手ライフ1コアを相手リザーブ送りを付与。 | `effectGrant`（`levels: [1, 2]`, `familyFilter: ["完全体", "究極体"]`, `granted: { kind: "triggered", trigger: "onAttack", action: sequence([timedEffect(duration: "battle", content: [{ type: "opponentMustBlock", includeUltimate: true }]), atBattleEnd(onlyIfBlocked: true, action: lifeCrush(1, to: "reserve"))]) }`） | 効果文 |
| 2 | 「Lv2『相手のアタックステップ』 / BP5000以下の相手のスピリットがアタックしたとき、そのスピリットを破壊する。」：Lv2の相手アタックステップ中、BP5000以下の相手スピリットがアタックしたとき、そのアタックしたスピリットを破壊。 | `fieldEvent`（`event: "opponentSpiritAttacked"`, `levels: [2]`, `phase: "attack"`, `turn: "opponent"`, `filter: { kinds: ["spirit"], maxBp: 5000 }`）→ `destroy`（`target: "eventTrigger"`） | 効果文 |

## CB07-007 メガログラウモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3 / 相手は、系統：「滅龍」を持つ自分のスピリットすべてのコアを取り除けない。」：Lv1･Lv2･Lv3常時、相手は系統「滅龍」を持つ自スピリットすべてのコアを取り除けない。 | `coresProtected`（`levels: [1, 2, 3]`, `target: "ownAll"`, `filter: { family: "滅龍" }`, `by: "opponent"`） | 効果文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 相手のブレイヴ1つを破壊し、自分はデッキから2枚ドローできる。」：Lv1･Lv2･Lv3アタック時、相手ブレイヴ1つを破壊し、任意で2枚ドロー（ブレイヴがなくても2枚ドローは可能）。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2, 3]`）→ `sequence`（`[destroy({ side: "opponent", kinds: ["brave"] }, count: 1), draw(count: 2, optional: true)]`） | 効果文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / シンボル1つの相手のスピリット/アルティメット1体を破壊できる。」：Lv2･Lv3アタック時、任意でシンボル1つの相手スピリット/アルティメット1体を破壊。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit", "ultimate"], exactSymbols: 1 }`, `count: 1`, `optional: true`） | 効果文 |

## CB07-008 スーツェーモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：完全体》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュで、自分のソウルコアをトラッシュに置き、系統「完全体」の自スピリットに手札から重ねる。 | `kourin`（`family: "完全体"`, `phase: "attack"`, `turn: "both"`） | Q13436（《煌臨》汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨時』 / 自分のデッキを上から7枚オープンできる。 / その中の系統：「究極体」/「神皇」を持つスピリットカードを、コストを支払わずに好きなだけ召喚する。 / 残ったカードは好きな順番でデッキの下に戻す。」：Lv1･Lv2･Lv3煌臨時、任意でデッキ上7枚をオープンし、系統「究極体」/「神皇」のスピリットカードを好きなだけ無償召喚し、残りを好きな順番でデッキの下に戻す。 | `triggered`（`trigger: "onKourin"`, `levels: [1, 2, 3]`）→ `revealAndPick`（`count: 7`, `optional: true`, `picks: [{ cardType: "spirit", family: ["究極体", "神皇"], count: "any", dest: "summon", pay: "free" }]`, `rest: "deckBottom"`） | 効果文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 系統：「究極体」/「神皇」を持つ自分のスピリット1体につき、BP12000以下の相手のスピリット/アルティメット1体を破壊する。」：Lv2･Lv3アタック時、系統「究極体」/「神皇」を持つ自スピリットの数までBP12000以下の相手スピリット/アルティメットを破壊。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit", "ultimate"], maxBp: 12000 }`, `countCounter: { ownSpirits: { family: ["究極体", "神皇"] } }`） | 効果文 |

## CB07-009 メギドラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のトラッシュに系統：「滅龍」を持つカードがある間、セットしているこのカードは相手の効果を受けない。」：自トラッシュに系統「滅龍」を持つカードがある間、セット状態の自身は相手の効果を受けない。 | `burstSetImmunity`（`from: "opponent"`, `condition: { ownTrashCards: { family: "滅龍" }, atLeast: 1 }`） | 効果文 |
| 2 | 「【バースト：相手の『このスピリットの召喚/煌臨時』発揮後】 / BP合計15000まで相手のスピリットを好きなだけ破壊する。 / この効果で破壊したスピリットの効果は発揮されない。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手の『このスピリットの召喚/煌臨時』発揮後のバーストで、BP合計15000まで相手スピリットを好きなだけ破壊（破壊時等の効果無効化）し、派生解決（`settleDerived`）後、自身を無償召喚。 | `burst`（`event: "opponentSpiritSummonOrKourinEffect"`）→ `sequence`（`[destroy({ side: "opponent", kinds: ["spirit"] }, maxTotalBp: 15000, negateDestroyedEffects: true), settleDerived, summonSelf(pay: "free")]`） | Q13437（バースト汎用） |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットのBP以下の相手のスピリット1体を破壊する。」：Lv2･Lv3アタック時、自身のBP以下の相手スピリット1体を破壊。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit"], maxBpRef: "selfBp" }`, `count: 1`） | 効果文 |

## CB07-010 インプモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中の系統：「究極体」/「呪鬼」を持つスピリットカード1枚を手札に加える。 / 残ったカードは破棄する。」：Lv1･Lv2召喚時、任意でデッキ上3枚をオープンし、系統「究極体」/「呪鬼」のスピリットカード1枚を手札に加え、残りを破棄。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `revealAndPick`（`count: 3`, `optional: true`, `picks: [{ cardType: "spirit", family: ["究極体", "呪鬼"], count: 1 }]`, `rest: "trash"`） | 効果文 |
| 2 | 「Lv2『このスピリットのアタック時』 / このスピリットのアタックによって相手のライフが減るとき、相手のライフの[ソウルコア]以外のコアはリザーブではなくボイドに置かれる。」：Lv2アタック中、自身のアタックによる相手ライフ減少時、ソウルコア以外のコアの移動先をボイドに変更（ソウルコアと通常コアの両方がある場合は相手がどちらか選べる）。 | `globalConstraint`（`levels: [2]`, `whileSelfAttacking: true`, `constraint: { type: "opponentLifeDamageToVoid", dest: "void", excludeSoulCore: true, whileAttacking: true }`） | Q13438「はい、選べます。」 |

## CB07-011 ゴブリモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 疲労状態のコスト4以下の相手のスピリット1体を破壊できる。」：Lv1･Lv2召喚時、任意で疲労状態のコスト4以下の相手スピリット1体を破壊。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit"], exhausted: true, maxCost: 4 }`, `count: 1`, `optional: true`） | 効果文 |
| 2 | 「Lv2【進化：紫】『自分のアタックステップ開始時』 / このスピリットを手札に戻すことで、手札にある系統：「成熟期」を持つ紫のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2の自アタックステップ開始時、自身を手札に戻すことで手札の系統「成熟期」の紫スピリットカード1枚を無償召喚。 | `step`（`phase: "attack"`, `turn: "own"`, `levels: [2]`, `keyword: "shinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "shinka"`, `pick: { cardType: "spirit", color: "purple", family: "成熟期" }`） | Q13439（【進化】汎用） |

## CB07-012 アイスデビモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2【超進化：紫】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ紫のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv1･Lv2アタック時、自身を手札に戻すことで手札の系統「完全体」の紫スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "purple", family: "完全体" }`） | Q13440（【超進化】汎用） |
| 2 | 「Lv2『このスピリットのアタック時』 / 相手のスピリットのコア1個を相手のトラッシュに置ける。 / この効果で消滅したとき、ボイドからコア1個を自分の創界神ネクサスに置く。」：Lv2アタック時、任意で相手スピリットのコア1個を相手トラッシュに置き、この効果で消滅したときボイドからコア1個を自分の創界神ネクサスに置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）→ `sequence`（`[removeCores(from: "spirit", count: 1, to: "trash", optional: true), if(lastVanishedCount >= 1, placeGrandwalkerCores(count: 1, target: "ownGrandwalker"))]`） | 効果文 |

## CB07-013 デビドラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットのアタック時』 / 相手のスピリット/ネクサスのコア1個を相手のリザーブに置くことで、自分はデッキから1枚ドローする。」：Lv1･Lv2アタック時、相手スピリット/ネクサスのコア1個を相手リザーブに置くことで1枚ドロー。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`）→ `pay`（`removeCores` `from: ["spirit", "nexus"]`, `count: 1`, `to: "reserve"`）→ `draw`（`count: 1`） | 効果文 |
| 2 | 「Lv2【超進化：赤/紫】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ赤/紫のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2アタック時、自身を手札に戻すことで手札の系統「完全体」の赤/紫スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", colors: ["red", "purple"], family: "完全体" }`） | Q13441（【超進化】汎用） |

## CB07-014 ドーベルモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【アクセル：コスト3(神1)】 / (この効果は手札から使用できる) / 自分の手札にある《煌臨》と系統：「究極体」を持つスピリットカード1枚を、[ソウルコア]をトラッシュに置いたものとして自分のスピリットに《煌臨》できる。 / この効果はターンに1回しか使えず、『自分のアタックステップ』でしか使えない。 / この効果発揮後、このカードはオープンして手元に置く。」：自アタックステップのフラッシュで同名ターン1回のみ使用可（コスト3・神1軽減）。手札の《煌臨》と系統「究極体」を持つスピリットカード1枚を、ソウルコアをトラッシュに置いたものとして（ソウルコアがトラッシュにあっても可、煌臨条件は無視不可）自スピリットに任意で《煌臨》し、派生解決（`settleDerived`）後オープンして手元へ置く。 | `handActivated`（`keyword: "accel"`, `timing: "flash"`, `phase: "attack"`, `turn: "own"`, `cost: { pay: 3, reduction: ["god"] }`, `oncePerTurn: true`, `onceScope: "name"`：**不足部品 `FCB07-2`**）→ `sequence`（`[kourinByEffect(from: "hand", pick: { cardType: "spirit", hasKeyword: "kourin", family: "究極体" }, soul: "treatAsPlaced", condition: "asPrinted", optional: true), settleDerived, redirectUsedMagic(to: "tegamoto")]`） | Q13442（【アクセル】汎用）・Q13444「いいえ、無視できません。」・Q13445「はい、《煌臨》できます。」 |
| 2 | 「Lv2【超進化：紫】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ紫のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2アタック時、自身を手札に戻すことで手札の系統「完全体」の紫スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "purple", family: "完全体" }`） | Q13443（【超進化】汎用） |

## CB07-015 サンティラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『お互いのアタックステップ』 / 系統：「完全体」/「究極体」を持つ自分のスピリットが相手の効果で破壊されたとき、自分のトラッシュにあるカード名：「サンティラモン」以外の系統：「神皇」を持つカード1枚を、1コスト支払って召喚できる。」：Lv1･Lv2･Lv3のお互いのアタックステップ中、系統「完全体」/「究極体」を持つ自スピリットが相手の効果で破壊されたとき、任意で自トラッシュの「サンティラモン」以外の系統「神皇」カード1枚を1コスト支払って召喚。 | `fieldEvent`（`event: "ownSpiritDestroyed"`, `levels: [1, 2, 3]`, `phase: "attack"`, `turn: "both"`, `byOpponentEffect: true`, `filter: { family: ["完全体", "究極体"] }`）→ `moveCards`（`from: "trash"`, `dest: "summon"`, `pay: { fixed: 1 }`, `optional: true`, `pick: { family: "神皇", excludeCardName: "サンティラモン" }`） | 効果文 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット1体か相手のネクサス1つのコア2個を相手のリザーブに置く。」：Lv2･Lv3アタック時、相手スピリット1体または相手ネクサス1つのコア2個を相手リザーブに置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `removeCores`（`from: ["spirit", "nexus"]`, `targets: 1`, `count: 2`, `to: "reserve"`） | 効果文 |

## CB07-016 メフィスモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 疲労状態の相手のスピリット1体を破壊できる。」：Lv1･Lv2召喚時、任意で疲労状態の相手スピリット1体を破壊。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit"], exhausted: true }`, `count: 1`, `optional: true`） | 効果文 |
| 2 | 「Lv2『お互いのアタックステップ』 / 相手のスピリットすべては、そのスピリットのコア1個を相手のトラッシュに置かなければ、アタック/ブロックできない。 / 自分のトラッシュにカード名：「アポカリモン」がある間、この効果でトラッシュに置く、[ソウルコア]以外のコアはボイドに置かれる。」：Lv2のお互いのアタックステップ中、相手スピリットすべては自身のコア1個を相手トラッシュに置かなければアタック/ブロック不可（耐性持ちは置かずに可、コア1個で消滅するスピリットは不可）。自トラッシュに「アポカリモン」がある間、この効果で置く通常コアはボイド送り（ソウルコアはトラッシュのまま）。 | `globalConstraint`（`levels: [2]`, `phase: "attack"`, `turn: "both"`, `constraint: { type: "attackRequiresCoreToll", from: "self", count: 1, nonSoulToVoidWhen: { ownTrashHasName: "アポカリモン" } }` + `{ type: "blockRequiresSelfCoreToll", count: 1, nonSoulToVoidWhen: { ownTrashHasName: "アポカリモン" } }`：**不足部品 `FCB07-3`**） | Q13446「はい、アタック/ブロックできます。」・Q13447「いいえ、消滅するスピリットではブロックできません。」 |

## CB07-017 マジラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『相手のメインステップ開始時』 / 相手のリザーブ/スピリットのコア1個を相手のトラッシュに置ける。」：Lv1･Lv2･Lv3の相手メインステップ開始時、任意で相手リザーブ/スピリットのコア1個を相手トラッシュに置く。 | `step`（`phase: "main"`, `turn: "opponent"`, `levels: [1, 2, 3]`）→ `removeCores`（`from: ["reserve", "spirit"]`, `count: 1`, `to: "trash"`, `optional: true`） | 効果文 |
| 2 | 「Lv2･Lv3『自分のターン』 / 系統：「完全体」/「究極体」を持つ自分のスピリットが相手によって破壊されたとき、破壊されたスピリット1体につき、相手のライフのコア1個を相手のリザーブに置く。 / この効果は重複しない。」：Lv2･Lv3の自ターン中、系統「完全体」/「究極体」を持つ自スピリットが相手によって破壊されたとき、破壊された体数ぶん相手ライフのコアを相手リザーブに置く（重複不可）。 | `fieldEvent`（`event: "ownSpiritDestroyed"`, `levels: [2, 3]`, `turn: "own"`, `byOpponent: true`, `filter: { family: ["完全体", "究極体"] }`, `nonStacking: true`）→ `lifeCrush`（`countCounter: "eventCount"`, `to: "reserve"`） | 効果文 |

## CB07-018 ガルフモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：紫＆完全体》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュで、ソウルコアをトラッシュに置き、紫かつ系統「完全体」の自スピリットに手札から重ねる。 | `kourin`（`colors: ["purple"]`, `family: "完全体"`, `phase: "attack"`, `turn: "both"`） | Q13448（《煌臨》汎用） |
| 2 | 「Lv1･Lv2『このスピリットの煌臨時』 / 疲労状態の相手のスピリット1体につき、自分はデッキから1枚ドローする。 / その後、疲労状態の相手のスピリットすべてを破壊する。」：Lv1･Lv2煌臨時、疲労状態の相手スピリット1体につき1枚ドローし、その後疲労状態の相手スピリットすべてを破壊。 | `triggered`（`trigger: "onKourin"`, `levels: [1, 2]`）→ `sequence`（`[draw(countCounter: { opponentSpirits: { exhausted: true } }), destroy({ side: "opponent", kinds: ["spirit"], exhausted: true }, count: "all")]`） | 効果文 |
| 3 | 「Lv2『このスピリットのアタック時』 / 相手のスピリット3体のコア1個ずつを相手のリザーブに置く。」：Lv2アタック時、相手スピリット3体を選び各1個ずつコアを相手リザーブに置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）→ `removeCores`（`from: "spirit"`, `targets: 3`, `count: 1`, `to: "reserve"`） | 効果文 |

## CB07-019 シンドゥーラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / ボイドからコア2個を自分のリザーブに置く。 / さらに、ボイドからコア1個を、このスピリット以外の系統：「完全体」を持つ自分のスピリットに置く。」：Lv1･Lv2召喚時、ボイドからコア2個を自リザーブに置き、さらに自身以外の系統「完全体」を持つ自スピリット1体にボイドからコア1個を置く。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `sequence`（`[placeCores(count: 2, to: "reserve"), placeCores(count: 1, to: "ownSpirit", filter: { family: "完全体", excludeSelf: true })]`） | 効果文 |
| 2 | 「Lv1･Lv2 / お互いのリザーブのコア1個につき、このスピリットをBP+1000する。」：Lv1･Lv2常時、お互いのリザーブのコア合計1個につき自身をBP+1000。 | `bpBuff`（`levels: [1, 2]`, `target: "self"`, `perCore: 1000`, `counter: "bothReserveCores"`） | 効果文 |
| 3 | 「Lv2『このスピリットのアタック時』 / ターンに1回、3コスト支払うことで、このスピリットは回復する。」：Lv2アタック時、カードごとターン1回、3コスト支払うことで自身を回復。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`, `oncePerTurn: true`）→ `pay`（`cost: { fixed: 3 }`）→ `refresh`（`target: "self"`） | 効果文 |

## CB07-020 シェンウーモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：相手の効果によるスピリット/ブレイヴの召喚後】 / 相手のスピリット/アルティメット2体を疲労させる。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：相手の効果によるスピリット/ブレイヴ召喚後のバーストで、相手スピリット/アルティメット2体を疲労させ、派生解決（`settleDerived`）後、自身を無償召喚。 | `burst`（`event: "opponentEffectSummon"`, `cardTypes: ["spirit", "brave"]`）→ `sequence`（`[exhaust({ side: "opponent", kinds: ["spirit", "ultimate"] }, count: 2), settleDerived, summonSelf(pay: "free")]`） | Q13449（バースト汎用） |
| 2 | 「Lv2･Lv3【旋風：2】『このスピリットのアタック/ブロック時』 / 相手のスピリット/アルティメット2体を重疲労させる。 / (重疲労状態のカードは逆向きにし、1回の回復で疲労状態になる)」：Lv2･Lv3アタック/ブロック時、相手スピリット/アルティメット2体を重疲労。 | `triggered`（`trigger: "onAttackOrBlock"`, `levels: [2, 3]`, `keyword: "senpu"`）→ `exhaust`（`filter: { side: "opponent", kinds: ["spirit", "ultimate"] }`, `count: 2`, `heavy: true`） | Q13450（【旋風】・重疲労汎用） |
| 3 | 「Lv3 / 系統：「究極体」/「樹魔」を持つ自分のスピリットが4体以上いる間、相手は、相手のスピリットすべての、コアを取り除けない。」：Lv3常時、系統「究極体」/「樹魔」の自スピリットが4体以上いる間、相手は自身のスピリットすべてのコアを効果・コア移動・コスト支払いのいずれでも取り除けない（耐性持ちは取り除ける。破壊時のトラッシュ送りによるコア移動や合体ブレイヴ残しは通常通り可能）。 | `coresProtected`（`levels: [3]`, `target: "opponentAll"`, `causes: ["effect", "manual", "cost"]`, `condition: { ownFamilyCountAtLeast: { family: ["究極体", "樹魔"], count: 4 } }`） | Q13451「はい、できなくなります。」・Q13452「はい、取り除くことができます。」・Q13453「いいえ、破壊されたスピリット上のコアは、通常通り、そのカードがトラッシュに置かれるときに、持ち主のリザーブに置かれます。」・Q13454「はい、残せます。ブレイヴをフィールドに残すときは、合体スピリットのスピリットカードがトラッシュに置かれ、そのコアがリザーブに置かれたあとなので、リザーブのコアをフィールドに残すブレイヴに置けます。」 |

## CB07-021 テリアモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のデッキを上から3枚オープンできる。 / その中のカード名：「李 健良」1枚と、系統：「漂精」/「機人」を持つスピリットカード1枚を手札に加える。 / 残ったカードは好きな順番でデッキの下に戻す。」：Lv1･Lv2･Lv3召喚時、任意でデッキ上3枚をオープンし、「李 健良」1枚と系統「漂精」/「機人」のスピリットカード1枚を各1枚まで手札に加え、残りを好きな順番でデッキの下に戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2, 3]`）→ `revealAndPick`（`count: 3`, `optional: true`, `picks: [{ cardName: "李 健良", count: 1 }, { cardType: "spirit", family: ["漂精", "機人"], count: 1 }]`, `rest: "deckBottom"`） | 効果文 |
| 2 | 「Lv2･Lv3【進化：白】『自分のアタックステップ開始時』 / このスピリットを手札に戻すことで、手札にある系統：「成熟期」を持つ白のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2･Lv3の自アタックステップ開始時、自身を手札に戻すことで手札の系統「成熟期」の白スピリットカード1枚を無償召喚。 | `step`（`phase: "attack"`, `turn: "own"`, `levels: [2, 3]`, `keyword: "shinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "shinka"`, `pick: { cardType: "spirit", color: "white", family: "成熟期" }`） | Q13455（【進化】汎用） |

## CB07-022 ガードロモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3 / 系統：「成熟期」/「完全体」を持つ自分の白のスピリットすべては、相手のスピリット/ネクサスの効果を受けない。」：Lv1･Lv2･Lv3常時、系統「成熟期」/「完全体」を持つ自白スピリットすべてに相手スピリット/ネクサス耐性を付与。 | `immunity`（`levels: [1, 2, 3]`, `target: { side: "own", kinds: ["spirit"], color: "white", family: ["成熟期", "完全体"] }`, `from: ["spirit", "nexus"]`） | 効果文 |
| 2 | 「Lv3【超進化：白】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ白のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv3アタック時、自身を手札に戻すことで手札の系統「完全体」の白スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [3]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "white", family: "完全体" }`） | Q13456（【超進化】汎用） |

## CB07-023 ガルゴモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2【超進化：白】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ白のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv1･Lv2アタック時、自身を手札に戻すことで手札の系統「完全体」の白スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "white", family: "完全体" }`） | Q13457（【超進化】汎用） |
| 2 | 「Lv2『このスピリットのアタック時』 / 相手のバースト1つを破棄する。 / この効果で破棄できなかったとき、ボイドからコア1個をこのスピリットに置く。」：Lv2アタック時、相手のバースト1つを破棄し、相手のバーストがない・耐性で破棄できない等で破棄できなかったときボイドからコア1個を自身に置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`）→ `sequence`（`[discardBurst(side: "opponent", count: 1), if(lastMoved == 0, placeCores(count: 1, to: "self"))]`） | Q13458「はい、置けます。」 |

## CB07-024 パジラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『相手のアタックステップ』 / このスピリットは、相手のスピリットの効果を受けない。」：Lv1･Lv2･Lv3の相手アタックステップ中、自身は相手スピリットの効果を受けない。 | `immunity`（`levels: [1, 2, 3]`, `phase: "attack"`, `turn: "opponent"`, `target: "self"`, `from: ["spirit"]`） | 効果文 |
| 2 | 「Lv2･Lv3『相手のアタックステップ開始時』 / 相手のスピリット1体を指定できる。 / そのスピリットは、このステップの最初に、可能ならこのスピリットにアタックする。」：Lv2･Lv3の相手アタックステップ開始時、任意で相手スピリット1体を指定し、指定されたスピリットはこのステップの最初に可能なら自身へアタックする。 | `step`（`phase: "attack"`, `turn: "opponent"`, `levels: [2, 3]`）→ `timedEffect`（`duration: "firstAttack"`, `side: "opponent"`, `filter: { kinds: ["spirit"] }`, `count: 1`, `optional: true`, `content: [{ type: "mustAttack", targetSelf: true }]`） | Q13459「いいえ、指定されたスピリットは可能ならば必ず一番最初にアタックしなければなりません。」 |
| 3 | 「Lv2･Lv3『相手のアタックステップ』 / 系統：「完全体」を持つ自分のスピリットすべては疲労状態でブロックできる。」：Lv2･Lv3の相手アタックステップ中、系統「完全体」を持つ自スピリットすべてが疲労状態でもブロック可。 | `constraintGrant`（`levels: [2, 3]`, `phase: "attack"`, `turn: "opponent"`, `filter: { side: "own", kinds: ["spirit"], family: "完全体" }`, `constraint: "canBlockWhileRested"`） | 効果文 |

## CB07-025 メイルドラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ【アーマー進化：成長期/成熟期】 / 手札にあるこのカードは、系統：「成長期」/「成熟期」を持つ自分のスピリット1体を手札に戻すことで、1コスト支払って召喚する。」：フラッシュタイミング、系統「成長期」/「成熟期」の自スピリット1体を手札に戻すことで手札から1コスト支払って有償召喚。 | `handActivated`（`keyword: "armorShinka"`, `timing: "flash"`, `cost: { present: true }`）→ `pay`（`return` `to: "hand"`, `side: "own"`, `count: 1`, `filter: { family: ["成長期", "成熟期"] }`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `summonedBy: "armorShinka"`） | Q13460（【アーマー進化】汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚/アタック時』 / 自分のデッキを上から1枚破棄できる。 / その破棄したカードのコスト以下の相手のスピリット1体を手札に戻すことで、破棄したカードを手札にする。」：Lv1･Lv2･Lv3召喚/アタック時、任意で自デッキ上1枚を破棄。破棄したカードのコスト以下の相手スピリット1体を手札に戻すことで、その破棄したカードを必ず手札に加える。 | `triggered`（`trigger: "onSummonOrAttack"`, `levels: [1, 2, 3]`）→ `sequence`（`[discard(from: "deck", count: 1, optional: true), if(lastDeckMill >= 1, pay(return(to: "hand", filter: { side: "opponent", kinds: ["spirit"], maxCostOfLastMilled: true }, count: 1), moveCards(from: "trash", dest: "hand", onlyLastMilled: true)))]`：**不足部品 `FCB07-4`**） | Q13462「はい、手札に加えなければいけません。」 |
| 3 | 「Lv2･Lv3【重装甲：紫/白】 / このスピリットは、相手の紫/白のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない。」：Lv2･Lv3常時、相手の紫/白のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない。 | `immunity`（`levels: [2, 3]`, `keyword: "heavyArmor"`, `colors: ["purple", "white"]`） | Q13461（【重装甲】汎用） |

## CB07-026 ヴァジラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：自分のライフ減少後】 / このカードをコストを支払わずに召喚する。」：自ライフ減少後のバーストで、自身を無償召喚。 | `burst`（`event: "ownLifeDamaged"`）→ `summonSelf`（`pay: "free"`） | Q13463（バースト汎用） |
| 2 | 「Lv1･Lv2『このスピリットの召喚時』 / 相手のスピリット1体をデッキの下に戻す。」：Lv1･Lv2召喚時、相手スピリット1体をデッキの下に戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `return`（`to: "deckBottom"`, `filter: { side: "opponent", kinds: ["spirit"] }`, `count: 1`） | 効果文 |
| 3 | 「Lv2『お互いのアタックステップ』 / 系統：「完全体」を持つ回復状態の自分のスピリットすべては、相手のネクサス/マジックの効果を受けない。」：Lv2のお互いのアタックステップ中、回復状態の系統「完全体」自スピリットすべてに相手ネクサス/マジック耐性を付与。 | `immunity`（`levels: [2]`, `phase: "attack"`, `turn: "both"`, `target: { side: "own", kinds: ["spirit"], family: "完全体", refreshed: true }`, `from: ["nexus", "magic"]`） | 効果文 |

## CB07-027 ラピッドモン（テイマーズ）

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3【重装甲：赤/緑/白】 / このスピリットは、相手の赤/緑/白のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない。」：Lv1･Lv2･Lv3常時、相手の赤/緑/白のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない。 | `immunity`（`levels: [1, 2, 3]`, `keyword: "heavyArmor"`, `colors: ["red", "green", "white"]`） | Q13464（【重装甲】汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 相手のスピリット2体を手札に戻す。」：Lv1･Lv2･Lv3アタック時、相手スピリット2体を手札に戻す。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2, 3]`）→ `return`（`to: "hand"`, `filter: { side: "opponent", kinds: ["spirit"] }`, `count: 2`） | 効果文 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットは相手の紫/黄/青のスピリット/アルティメットからブロックされない。」：Lv2･Lv3アタック時、相手の紫/黄/青のスピリット/アルティメットからブロックされない。 | `constraintGrant`（`levels: [2, 3]`, `whileSelfAttacking: true`, `constraint: { type: "unblockableBy", from: { kinds: ["spirit", "ultimate"], colors: ["purple", "yellow", "blue"] } }`） | 効果文 |

## CB07-028 バイフーモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：完全体》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。 / このカードは、手元からでも《煌臨》できる。」：お互いのアタックステップのフラッシュで、ソウルコアをトラッシュに置き、系統「完全体」の自スピリットに手札または手元から重ねる。 | `kourin`（`family: "完全体"`, `phase: "attack"`, `turn: "both"`, `from: ["hand", "tegamoto"]`） | Q13465（《煌臨》汎用） |
| 2 | 「フラッシュ： / 【アクセル：コスト5(3)】 / (この効果は手札から使用できる) / BP合計12000まで相手のスピリットを好きなだけ手札に戻す。 / この効果発揮後、このカードはオープンして手元に置く。」：フラッシュでコスト5（白3軽減）を支払って使用し、BP合計12000まで相手スピリットを好きなだけ手札に戻し、派生解決（`settleDerived`）後オープンして手元に置く。 | `handActivated`（`keyword: "accel"`, `timing: "flash"`, `cost: { pay: 5, reduction: ["white", "white", "white"] }`）→ `sequence`（`[return(to: "hand", filter: { side: "opponent", kinds: ["spirit"] }, maxTotalBp: 12000), settleDerived, redirectUsedMagic(to: "tegamoto")]`） | Q13466（【アクセル】汎用） |
| 3 | 「Lv2 / 【煌臨中】 / 『相手のアタックステップ開始時』 / 相手のスピリット/アルティメット1体を指定できる。 / このターンの間、指定されたスピリット/アルティメットはアタックできない。」：Lv2の煌臨中、相手アタックステップ開始時に任意で相手スピリット/アルティメット1体を指定し、このターンの間アタック不可にする。 | `step`（`phase: "attack"`, `turn: "opponent"`, `levels: [2]`, `whileKourin: true`）→ `timedEffect`（`duration: "turn"`, `side: "opponent"`, `filter: { kinds: ["spirit", "ultimate"] }`, `count: 1`, `optional: true`, `content: [{ type: "cantAttack" }]`） | 効果文 |

## CB07-029 モノドラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 自分のトラッシュにあるネクサスカード1枚を手札に戻せる。」：Lv1･Lv2召喚時、任意で自トラッシュのネクサスカード1枚を手札に戻す（白/青の2色カード）。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `moveCards`（`from: "trash"`, `dest: "hand"`, `pick: { cardType: "nexus" }`, `count: 1`, `optional: true`） | Q13467「白/青のスピリットです。」・Q13468「はい、手札やトラッシュにあるときも2色のカードになります。」 |
| 2 | 「Lv1･Lv2【進化：白/青】『自分のアタックステップ開始時』 / このスピリットを手札に戻すことで、手札にある系統：「成熟期」を持つ白/青のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv1･Lv2の自アタックステップ開始時、自身を手札に戻すことで手札の系統「成熟期」の白/青スピリットカード1枚を無償召喚。 | `step`（`phase: "attack"`, `turn: "own"`, `levels: [1, 2]`, `keyword: "shinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "shinka"`, `pick: { cardType: "spirit", colors: ["white", "blue"], family: "成熟期" }`） | Q13469（【進化】汎用） |
| 3 | 「Lv2【超進化：白/青】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ白/青のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2アタック時、自身を手札に戻すことで手札の系統「完全体」の白/青スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", colors: ["white", "blue"], family: "完全体" }`） | Q13470（【超進化】汎用） |

## CB07-030 サイバードラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2【重装甲：紫/緑/黄】 / このスピリットは、相手の紫/緑/黄のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない。」：Lv1･Lv2常時、相手の紫/緑/黄のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない（白/青の2色カード）。 | `immunity`（`levels: [1, 2]`, `keyword: "heavyArmor"`, `colors: ["purple", "green", "yellow"]`） | Q13471「白/青のスピリットです。」・Q13472「はい、手札やトラッシュにあるときも2色のカードになります。」・Q13473（【重装甲】汎用） |
| 2 | 「Lv1･Lv2『お互いのアタックステップ』 / このスピリットは可能なら必ずアタック/ブロックする。 / 自分のアタックステップ終了時、このスピリットは回復する。」：Lv1･Lv2のお互いのアタックステップ中、自身は可能なら必ずアタック/ブロックする（順番は自由だが未アタックのまま任意終了不可、他でブロックするのは可だが自身でブロック可能時にブロックしない選択は不可）。自アタックステップ終了時に自身を回復。 | `constraintGrant`（`levels: [1, 2]`, `phase: "attack"`, `turn: "both"`, `target: "self"`, `constraints: ["mustAttack", "mustBlock"]`）＋ `step`（`phase: "attackEnd"`, `turn: "own"`, `levels: [1, 2]`）→ `refresh`（`target: "self"`） | Q13474「いいえ、アタックステップ中にどの順番でアタック/ブロックしてもかまいません。ただし、疲労したり、効果でアタックステップが終了されない限り、アタック/ブロックしないまま、自分の任意でアタックステップを終了することはできません。」・Q13475「はい、かまいません。ただし、このスピリットがブロックできる場合、ブロックしないことは選択できません。」 |
| 3 | 「Lv2『相手のエンドステップ』 / このスピリットが回復状態のとき、相手のライフのコア1個を相手のリザーブに置く。 / この効果は重複しない。」：Lv2の相手エンドステップ開始時、自身が回復状態なら相手ライフのコア1個を相手リザーブに置く（重複不可）。 | `step`（`phase: "end"`, `turn: "opponent"`, `levels: [2]`, `condition: "selfRefreshed"`, `nonStacking: true`）→ `lifeCrush`（`count: 1`, `to: "reserve"`） | 効果文 |

## CB07-031 クンビラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / 自分の手札にある系統：「完全体」を持つスピリットカードすべての軽減シンボルは黄としても扱う。」：Lv1･Lv2常時、手札の系統「完全体」を持つスピリットカードすべての軽減シンボルを黄としても扱う。 | `reductionAlsoColor`（`levels: [1, 2]`, `cardTypes: ["spirit"]`, `familyFilter: "完全体"`, `color: "yellow"`） | 効果文 |
| 2 | 「Lv2『お互いのアタックステップ』 / 系統：「神皇」を持つ自分のスピリットと、自分のカード名：「スーツェーモン」が相手の効果で破壊されたとき、そのスピリットすべてを疲労状態でフィールドに残すことができる。」：Lv2のお互いのアタックステップ中、系統「神皇」の自スピリットまたは自「スーツェーモン」が相手の効果で破壊されたとき、任意でそれらすべてを疲労状態でフィールドに残す。 | `revive`（`levels: [2]`, `phase: "attack"`, `turn: "both"`, `scope: "ownAll"`, `when: { byOpponentEffect: true }`, `filter: { anyOf: [{ family: "神皇" }, { cardName: "スーツェーモン" }] }`, `revived: { rested: true }`, `optional: true`） | 効果文 |

## CB07-032 レナモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / 自分のデッキを上から4枚オープンできる。 / その中のカード名：「牧野 留姫」1枚と、系統：「妖戒」/「魔人」を持つスピリットカード1枚を手札に加える。 / 残ったカードは好きな順番でデッキの下に戻す。」：Lv1･Lv2･Lv3召喚時、任意でデッキ上4枚をオープンし、「牧野 留姫」1枚と系統「妖戒」/「魔人」のスピリットカード1枚を各1枚まで手札に加え、残りを好きな順番でデッキの下に戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2, 3]`）→ `revealAndPick`（`count: 4`, `optional: true`, `picks: [{ cardName: "牧野 留姫", count: 1 }, { cardType: "spirit", family: ["妖戒", "魔人"], count: 1 }]`, `rest: "deckBottom"`） | 効果文 |
| 2 | 「Lv2･Lv3【進化：黄】『自分のアタックステップ開始時』 / このスピリットを手札に戻すことで、手札にある系統：「成熟期」を持つ黄のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2･Lv3の自アタックステップ開始時、自身を手札に戻すことで手札の系統「成熟期」の黄スピリットカード1枚を無償召喚。 | `step`（`phase: "attack"`, `turn: "own"`, `levels: [2, 3]`, `keyword: "shinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "shinka"`, `pick: { cardType: "spirit", color: "yellow", family: "成熟期" }`） | Q13476（【進化】汎用） |

## CB07-033 ロップモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3 / 系統：「完全体」を持つ自分のスピリットが召喚されたとき、自分はデッキから1枚ドローする。 / この効果はターンに1回しか使えない。」：Lv1･Lv2･Lv3常時、系統「完全体」の自スピリットが召喚されたとき1枚ドロー（同名ターン1回）。 | `fieldEvent`（`event: "ownSpiritSummoned"`, `levels: [1, 2, 3]`, `filter: { family: "完全体" }`, `oncePerTurn: true`, `onceScope: "name"`）→ `draw`（`count: 1`） | 効果文 |
| 2 | 「Lv2･Lv3【進化：黄】『自分のアタックステップ開始時』 / このスピリットを手札に戻すことで、手札にある系統：「成熟期」を持つ黄のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2･Lv3の自アタックステップ開始時、自身を手札に戻すことで手札の系統「成熟期」の黄スピリットカード1枚を無償召喚。 | `step`（`phase: "attack"`, `turn: "own"`, `levels: [2, 3]`, `keyword: "shinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "shinka"`, `pick: { cardType: "spirit", color: "yellow", family: "成熟期" }`） | Q13477（【進化】汎用） |
| 3 | 「Lv3【超進化：黄】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ黄のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv3アタック時、自身を手札に戻すことで手札の系統「完全体」の黄スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [3]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "yellow", family: "完全体" }`） | Q13478（【超進化】汎用） |

## CB07-034 マクラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 系統：「完全体」を持つ自分のスピリット1体につき、自分はデッキから1枚ドローする。 / この効果はターンに1回しか使えない。」：Lv1･Lv2召喚時、系統「完全体」の自スピリット1体につき1枚ドロー（同名ターン1回）。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`, `oncePerTurn: true`, `onceScope: "name"`）→ `draw`（`countCounter: { ownSpirits: { family: "完全体" } }`） | 効果文 |
| 2 | 「Lv2 / フラッシュ『お互いのアタックステップ』 / 手元/フィールドのカード名：「クルモン」1体をデッキの下に戻すことで、自分の手札の系統：「完全体」/「究極体」を持つスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2のお互いのアタックステップのフラッシュで、自他の手元/フィールドの「クルモン」1体を持ち主のデッキの下に戻すことで、手札の系統「完全体」/「究極体」のスピリットカード1枚を無償召喚。 | `activated`（`timing: "flash"`, `phase: "attack"`, `turn: "both"`, `levels: [2]`）→ `pay`（`return` `to: "deckBottom"`, `anySide: true`, `includeTegamoto: true`, `filter: { cardName: "クルモン" }`, `count: 1`：**不足部品 `FCB07-5`**）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `pick: { cardType: "spirit", family: ["完全体", "究極体"] }`） | Q13479「はい、その通りです。その「クルモン」は自分のなら自分の、相手のなら相手の、デッキの下に戻します。」 |

## CB07-035 キュウビモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / このターンの間、相手のスピリットすべてをBP-5000できる。 / この効果でBP0になったスピリットすべてを疲労させる。」：Lv1･Lv2･Lv3召喚時、任意で相手スピリットすべてをターン中BP-5000し、この効果でBP0になったスピリットすべてを疲労させる。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2, 3]`）→ `sequence`（`[bpMinus(side: "opponent", kinds: ["spirit"], all: true, amount: 5000, duration: "turn", optional: true, onlyRecordNewlyZero: true), if(lastTargetCount >= 1, exhaust(target: "lastTargets"))]`） | 効果文 |
| 2 | 「Lv2･Lv3【超進化：黄】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ黄のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2･Lv3アタック時、自身を手札に戻すことで手札の系統「完全体」の黄スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "yellow", family: "完全体" }`） | Q13480（【超進化】汎用） |

## CB07-036 ウェンディモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットのアタック時』 / 相手の創界神ネクサス1つのコア2個をボイドに置き、自分はデッキから1枚ドローする。」：Lv1･Lv2アタック時、相手の創界神ネクサス1つのコア2個をボイドに置き、1枚ドロー（相手の創界神がなくてもドロー可能）。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`）→ `sequence`（`[removeCores(from: "grandwalker", side: "opponent", targets: 1, count: 2, to: "void"), draw(count: 1)]`） | 効果文 |
| 2 | 「Lv2【超進化：黄】『このスピリットのアタック時』 / このスピリットを手札に戻すことで、手札にある系統：「完全体」を持つ黄のスピリットカード1枚を、コストを支払わずに召喚する。」：Lv2アタック時、自身を手札に戻すことで手札の系統「完全体」の黄スピリットカード1枚を無償召喚。 | `triggered`（`trigger: "onAttack"`, `levels: [2]`, `keyword: "choshinka"`）→ `pay`（`return` `to: "hand"`, `target: "self"`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `summonedBy: "choshinka"`, `pick: { cardType: "spirit", color: "yellow", family: "完全体" }`） | Q13481（【超進化】汎用） |

## CB07-037 タオモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』 / このターンの間、相手のスピリットすべてをBP-8000する。 / その後、BP0の相手のスピリットすべてをデッキの下に戻す。」：Lv1･Lv2･Lv3召喚時、相手スピリットすべてをターン中BP-8000し、その後、すでにBP0だったものも含めBP0の相手スピリットすべてをデッキの下に戻す。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2, 3]`）→ `sequence`（`[bpMinus(side: "opponent", kinds: ["spirit"], all: true, amount: 8000, duration: "turn"), return(to: "deckBottom", filter: { side: "opponent", kinds: ["spirit"], maxBp: 0 }, count: "all")]`） | Q13483「はい、その通りです。」 |
| 2 | 「Lv2･Lv3『自分のアタックステップ』 / 系統：「妖戒」/「魔人」を持つ自分のスピリットすべてに“【聖命】『このスピリットのアタック時』このスピリットのアタックによって相手のライフを減らしたとき、ボイドからコア1個を自分のライフに置く”を与える。」：Lv2･Lv3の自アタックステップ中、系統「妖戒」/「魔人」の自スピリットすべてに【聖命】を付与。 | `effectGrant`（`levels: [2, 3]`, `phase: "attack"`, `turn: "own"`, `familyFilter: ["妖戒", "魔人"]`, `granted: { kind: "triggered", trigger: "onAttackLifeDamage", keyword: "seimei", action: gainLife(1) }`） | Q13482（【聖命】汎用） |

## CB07-038 ケルビモン（悪）

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「【バースト：相手のスピリット/アルティメットのアタック後】 / このカードをコストを支払わずに召喚する。」：相手スピリット/アルティメットのアタック後のバーストで、自身を無償召喚（紫/黄の2色カード）。 | `burst`（`event: "opponentAttack"`）→ `summonSelf`（`pay: "free"`） | Q13484「紫/黄のスピリットです。」・Q13485「はい、手札やトラッシュにあるときも2色のカードになります。」・Q13486（バースト汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚/アタック時』 / このターンの間、相手のスピリット/アルティメット1体をBP-10000する。 / この効果でBP0になったスピリット/アルティメットを破壊する。」：Lv1･Lv2･Lv3召喚/アタック時、相手スピリット/アルティメット1体をターン中BP-10000し、この効果でBP0になったら破壊。 | `triggered`（`trigger: "onSummonOrAttack"`, `levels: [1, 2, 3]`）→ `sequence`（`[bpMinus(side: "opponent", kinds: ["spirit", "ultimate"], count: 1, amount: 10000, duration: "turn", onlyRecordNewlyZero: true), if(lastTargetCount >= 1, destroy(target: "lastTargets"))]`） | 効果文 |
| 3 | 「Lv2･Lv3『相手のアタックステップ』 / 相手の『このスピリットのアタック時』効果は発揮されない。」：Lv2･Lv3の相手アタックステップ中、相手の『このスピリットのアタック時』効果の発揮を封じる（耐性持ちは発揮し、すでに解決した持続効果は無効にならない）。 | `globalConstraint`（`levels: [2, 3]`, `phase: "attack"`, `turn: "opponent"`, `constraint: { type: "suppressTrigger", side: "opponent", trigger: "onAttack", cardType: "spirit" }`） | Q13487「はい、発揮します。」・Q13488「いいえ、すでに解決した効果は無効になりません。」 |

## CB07-039 アンティラモン（デーヴァ）

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ【神速】 / 手札にあるこのカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。」：フラッシュタイミングでリザーブのコアのみを使って手札から召喚（緑/黄の2色カード）。 | `soku`（`keyword: "soku"`） | Q13489「緑/黄のスピリットです。」・Q13490「はい、手札やトラッシュにあるときも2色のカードになります。」・Q13491（【神速】汎用） |
| 2 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』 / Lv1の相手のスピリット1体を手札に戻すことで、このスピリットは回復する。 / その後、ターンに1回、ボイドからコア1個を自分のライフに置く。」：Lv2･Lv3アタック/ブロック時、Lv1の相手スピリット1体を手札に戻すことで自身を回復。その後（手札に戻せなかった場合でも）、カードごとターン1回、ボイドからコア1個を自ライフに置く。 | `triggered`（`trigger: "onAttackOrBlock"`, `levels: [2, 3]`）→ `sequence`（`[pay(return(to: "hand", filter: { side: "opponent", kinds: ["spirit"], levels: [1] }, count: 1), refresh(target: "self")), oncePerTurn(gainLife(1))]`） | Q13492「はい、できます。」 |

## CB07-040 チャツラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットのアタック時』 / 相手が相手の手札1枚を破棄しなければ、自分はデッキから1枚ドローする。」：Lv1･Lv2アタック時、相手に手札1枚を破棄するか選ばせ、破棄しなかった（または手札0枚・手札耐性で破棄できなかった）なら自分は1枚ドロー。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`）→ `opponentMayDiscardOr`（`count: 1`, `otherwise: draw(1)`：**不足部品 `FCB07-6`**） | Q13493「はい、その通りです。」・Q13494「はい、その通りです。よって、相手はデッキから1枚ドローします。」 |
| 2 | 「Lv2『お互いのアタックステップ』 / ターンに1回、相手の手札が減ったとき、系統：「完全体」/「究極体」を持つ自分のスピリット1体を回復させる。」：Lv2のお互いのアタックステップ中、カードごとターン1回、相手の手札が減ったとき系統「完全体」/「究極体」の自スピリット1体を回復。 | `fieldEvent`（`event: "opponentHandDecreased"`, `levels: [2]`, `phase: "attack"`, `turn: "both"`, `oncePerTurn: true`）→ `refresh`（`filter: { side: "own", kinds: ["spirit"], family: ["完全体", "究極体"] }`, `count: 1`） | 効果文 |

## CB07-041 ヴィカラーラモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットのアタック時』 / 最もコストの高い相手のスピリット1体を指定してアタックできる。 / そうしたとき、ブロックされたこのスピリットは回復する。」：Lv1･Lv2アタック時、ブロック不可や耐性持ちを除いた中で最もコストの高い相手スピリット1体（疲労状態も可）を指定して任意でアタックでき、そうしたときブロックされた自身を回復。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`）→ `sequence`（`[designatedAttack(filter: { side: "opponent", kinds: ["spirit"], highestCost: true }, optional: true), if(didDesignateAttack, refresh(target: "self"))]`） | Q13495「はい、指定してアタックできます。」・Q13496「ブロックできないスピリットや効果を受けないスピリットを除いて、最もコストの高いスピリットの中から1体を指定します。」 |
| 2 | 「Lv2『自分のアタックステップ』 / 系統：「完全体」/「究極体」を持つ自分のスピリットがブロックされたとき、相手のデッキを上から5枚破棄する。」：Lv2の自アタックステップ中、系統「完全体」/「究極体」の自スピリットがブロックされたとき、相手デッキ上5枚を破棄。 | `fieldEvent`（`event: "ownSpiritBlocked"`, `levels: [2]`, `phase: "attack"`, `turn: "own"`, `filter: { family: ["完全体", "究極体"] }`）→ `discard`（`from: "opponentDeck"`, `count: 5`） | 効果文 |

## CB07-042 マリンエンジェモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のトラッシュに系統：「成長期」/「究極体」を持つカードがある間、セットしているこのカードは相手の効果を受けない。」：自トラッシュに系統「成長期」/「究極体」を持つカードがある間、セット状態の自身は相手の効果を受けない。 | `burstSetImmunity`（`from: "opponent"`, `condition: { ownTrashCards: { family: ["成長期", "究極体"] }, atLeast: 1 }`） | 効果文 |
| 2 | 「【バースト：自分のライフ減少後】 / このターンの間、ブレイヴのコストを無視して、コスト9以下の相手のスピリットのアタックでは、自分のライフは減らない。 / この効果発揮後、このカードをコストを支払わずに召喚する。」：自ライフ減少後のバーストで、ターン中ブレイヴのコストを無視してコスト9以下の相手スピリットのアタックによる自ライフ減少を防ぎ、派生解決（`settleDerived`）後、自身を無償召喚。 | `burst`（`event: "ownLifeDamaged"`）→ `sequence`（`[timedEffect(duration: "turn", all: true, side: "opponent", filter: { kinds: ["spirit"], maxCost: 9, ignoreBraveCost: true }, content: [{ type: "noLifeDamage" }]), settleDerived, summonSelf(pay: "free")]`：**不足部品 `FCB07-7`**） | Q13497（バースト汎用） |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 自分のトラッシュにあるネクサスカード1枚を、コストを支払わずに配置できる。」：Lv2･Lv3アタック時、任意で自トラッシュのネクサスカード1枚を無償配置。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `moveCards`（`from: "trash"`, `dest: "deploy"`, `pay: "free"`, `pick: { cardType: "nexus" }`, `count: 1`, `optional: true`） | 効果文 |

## CB07-043 デ・リーパーADR-02 サーチャー

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このカードはデッキに20枚まで入れることができる。」：デッキ構築時、同名カードを20枚まで投入可能（フィールドにも何体でも召喚可、紫/青の2色カード）。 | `deckRule`（`maxCopies: 20`） | Q13498「紫/青のスピリットです。」・Q13499「はい、手札やトラッシュにあるときも2色のカードになります。」・Q13501「はい、公式・公認大会でもこのカードは20枚までデッキに入れられます。」・Q13502「はい、何体でも召喚できます。」 |
| 2 | 「【バースト：相手の効果によって相手の手札が増えた後】 / このカードをコストを支払わずに召喚する。 / その後、このバースト発動時に増えた相手のカード1枚につき、相手のデッキを上から1枚破棄する。 / さらに、自分の手札にあるバースト効果を持つカード1枚をセットできる。」：相手の効果で相手の手札が増えた後のバーストで、自身を無償召喚し、その後バースト発動契機で増えた枚数ぶん相手デッキ上から破棄し、さらに任意で手札のバーストカード1枚をセット。 | `burst`（`event: "opponentHandAdded"`, `byOpponentEffectOnly: true`）→ `sequence`（`[summonSelf(pay: "free"), discard(from: "opponentDeck", countCounter: "burstEventCount"), setBurstFromHand(ask: true)]`） | Q13500（バースト汎用） |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / 相手のデッキを上から1枚破棄する。」：Lv2･Lv3アタック時、相手デッキ上1枚を破棄。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `discard`（`from: "opponentDeck"`, `count: 1`） | 効果文 |

## CB07-044 デ・リーパーADR-01 ジュリ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3 / このスピリットは、系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つ相手のスピリットの効果を受けない。」：Lv1･Lv2･Lv3常時、系統「成長期」/「成熟期」/「完全体」/「究極体」を持つ相手スピリットの効果を受けない（紫/青の2色カード）。 | `immunity`（`levels: [1, 2, 3]`, `target: "self"`, `from: ["spirit"]`, `fromFilter: { family: ["成長期", "成熟期", "完全体", "究極体"] }`） | Q13503「紫/青のスピリットです。」・Q13504「はい、手札やトラッシュにあるときも2色のカードになります。」 |
| 2 | 「Lv2･Lv3『自分のターン』 / カード名に「リーパー」を含む自分のスピリットの「相手へのデッキ破棄効果」でスピリットカードが破棄されたとき、自分はデッキから2枚ドローする。 / その後、自分は手札1枚を破棄する。」：Lv2･Lv3の自ターン中、カード名に「リーパー」を含む自スピリットの相手デッキ破棄効果でスピリットカードが1枚以上破棄されたとき、2枚ドローし、その後手札1枚を破棄。 | `fieldEvent`（`event: "opponentDeckMilled"`, `levels: [2, 3]`, `turn: "own"`, `sourceFilter: { side: "own", kinds: ["spirit"], nameContains: "リーパー" }`, `milledPick: { cardType: "spirit" }`：**不足部品 `FCB07-8`**）→ `sequence`（`[draw(2), discard(from: "hand", count: 1)]`） | 効果文 |
| 3 | 「Lv3『このスピリットのアタック時』 / 相手のデッキを上から5枚破棄する。」：Lv3アタック時、相手デッキ上5枚を破棄。 | `triggered`（`trigger: "onAttack"`, `levels: [3]`）→ `discard`（`from: "opponentDeck"`, `count: 5`） | 効果文 |

## CB07-045 デ・リーパーADR-07 パラティスヘッド

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このスピリットの召喚時』 / 系統：「成長期」/「成熟期」/「完全体」を持つ相手のスピリット1体を破壊する。」：Lv1･Lv2召喚時、系統「成長期」/「成熟期」/「完全体」の相手スピリット1体を破壊（紫/青の2色カード）。 | `triggered`（`trigger: "onSummon"`, `levels: [1, 2]`）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit"], family: ["成長期", "成熟期", "完全体"] }`, `count: 1`） | Q13505「紫/青のスピリットです。」・Q13506「はい、手札やトラッシュにあるときも2色のカードになります。」 |
| 2 | 「Lv1･Lv2『このスピリットのアタック時』 / 相手のデッキを上から4枚破棄する。」：Lv1･Lv2アタック時、相手デッキ上4枚を破棄。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2]`）→ `discard`（`from: "opponentDeck"`, `count: 4`） | 効果文 |
| 3 | 「Lv2『自分のアタックステップ』 / カード名に「リーパー」を含む自分のスピリットがアタックしている間、相手のバーストは発動できない。」：Lv2の自アタックステップ中、カード名に「リーパー」を含む自スピリットがアタックしている間、相手のバースト発動を禁止。 | `globalConstraint`（`levels: [2]`, `phase: "attack"`, `turn: "own"`, `condition: { ownAttackingSpirit: { nameContains: "リーパー" } }`, `constraint: { type: "noOpponentBurst" }`） | 効果文 |

## CB07-046 リーパー

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / 相手のデッキを上から8枚破棄する。」：Lv1･Lv2･Lv3アタック時、相手デッキ上8枚を破棄（紫/青の2色カード）。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2, 3]`）→ `discard`（`from: "opponentDeck"`, `count: 8`） | Q13507「紫/青のスピリットです。」・Q13508「はい、手札やトラッシュにあるときも2色のカードになります。」 |
| 2 | 「Lv2･Lv3『自分のターン』 / カード名に「リーパー」を含む自分のスピリットの「相手へのデッキ破棄効果」でカードが破棄されたとき、その中にスピリットカードがあれば、ボイドからコア2個を自分のスピリットに置く。 / ブレイヴカード/ネクサスカードがあれば、相手のスピリット3体を疲労させる。 / マジックカードがあれば、その後、コスト8以下の相手のスピリット1体を破壊する。」：Lv2･Lv3の自ターン中、カード名に「リーパー」を含む自スピリットの相手デッキ破棄効果（別々の破棄効果ならそれぞれ発火）でカードが破棄されたとき、各種別が複数枚あっても各1回ずつ順に解決：①スピリットがあればボイドからコア2個を自スピリットに置く、②ブレイヴ/ネクサスがあれば相手スピリット3体を疲労、③マジックがあればその後コスト8以下の相手スピリット1体を破壊。 | `fieldEvent`（`event: "opponentDeckMilled"`, `levels: [2, 3]`, `turn: "own"`, `sourceFilter: { side: "own", kinds: ["spirit"], nameContains: "リーパー" }`：**不足部品 `FCB07-8`**）→ `sequence`（`[if({ lastMilled: { cardType: "spirit" } }, placeCores(count: 2, to: "ownSpirit")), if({ lastMilled: { cardTypes: ["brave", "nexus"] } }, exhaust({ side: "opponent", kinds: ["spirit"] }, count: 3)), if({ lastMilled: { cardType: "magic" } }, destroy({ side: "opponent", kinds: ["spirit"], maxCost: 8 }, count: 1))]`：**不足部品 `FCB07-8`**） | Q13509「ボイドからコア2個を自分のスピリットに置き、相手のスピリット3体を疲労します。その後、コスト8以下の相手のスピリット1体を破壊します。同じ種類のカードが複数枚あっても各効果は1回ずつしか発揮しません。」・Q13510「はい、その通りです。」 |

## CB07-047 マザー デ・リーパー

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「相手のデッキが20枚以下の間、手札にあるこのカードをコスト1にする。」：相手のデッキが20枚以下の間、手札の自身のコストを1にする（軽減シンボルでさらに軽減可能、紫/青の2色カード）。 | `costMod`（`mode: "set"`, `scope: "self"`, `cost: 1`, `condition: { opponentDeckAtMost: 20 }`：**不足部品 `FCB07-9`**） | Q13511「紫/青のスピリットです。」・Q13512「はい、手札やトラッシュにあるときも2色のカードになります。」・Q13513「はい、可能です。」 |
| 2 | 「Lv1･Lv2･Lv3『自分のアタックステップ』 / 自分のスピリットがブロックされたとき、お互いのデッキを上から1枚破棄する。 / その後、自分のトラッシュにあるカード名に「リーパー」を含むコスト9以下のスピリットカード1枚を、1コスト支払って召喚できる。」：Lv1･Lv2･Lv3の自アタックステップ中、自スピリットがブロックされたときお互いのデッキ上1枚を破棄し、その後任意で自トラッシュの「リーパー」を含むコスト9以下のスピリットカード1枚（以前からトラッシュにあったカードも可）を1コスト支払って召喚。 | `fieldEvent`（`event: "ownSpiritBlocked"`, `levels: [1, 2, 3]`, `phase: "attack"`, `turn: "own"`）→ `sequence`（`[discard(from: "bothDecks", count: 1), moveCards(from: "trash", dest: "summon", pay: { fixed: 1 }, optional: true, pick: { cardType: "spirit", nameContains: "リーパー", maxCost: 9 })]`） | Q13514「はい、召喚できます。」 |
| 3 | 「Lv2･Lv3『お互いのアタックステップ』 / カード名に「リーパー」を含む自分のスピリットすべてはBP比べでは破壊されず、そのスピリットが持つ最高Lvとして扱う。」：Lv2･Lv3のお互いのアタックステップ中、カード名に「リーパー」を含む自スピリットすべてにBP比べ破壊耐性と最高Lv扱いを付与。 | `constraintGrant`（`levels: [2, 3]`, `phase: "attack"`, `turn: "both"`, `filter: { side: "own", kinds: ["spirit"], nameContains: "リーパー" }`, `constraint: "bpCompareIndestructible"`）＋ `levelMod`（`levels: [2, 3]`, `phase: "attack"`, `turn: "both"`, `filter: { side: "own", kinds: ["spirit"], nameContains: "リーパー" }`, `mode: "maxLevel"`） | 効果文 |

## CB07-048 クルモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「デッキからトラッシュに置かれたこのカードは手札に加えられる。」：デッキから直接トラッシュに置かれた（神託含む。オープンしてからのトラッシュは不可）自身を任意で手札に加える（6色カード）。 | `onMilledFromDeck`（`by: "source"`, `source: { side: "any" }`, `alsoOracle: true`, `optional: true`, `then: "returnThisToHand"`） | Q13515「赤/紫/緑/白/黄/青のスピリットです。」・Q13516「はい、手札やトラッシュにあるときも6色のカードになります。」・Q13518「いいえ、手札に加えるかどうか選べます。」・Q13519「いいえ、手札に加えられません。」 |
| 2 | 「このカードが手元にある間、自分の【進化】/【超進化】に書かれた「コストを支払わずに」を「1コスト支払って」に変更できる。」：自身が手元にある間、自分の【進化】/【超進化】の召喚を任意で「1コスト支払って」に変更可能。 | `globalConstraint`（`whileInTegamoto: true`, `constraint: { type: "keywordSummonPayRewrite", keywords: ["shinka", "choshinka"], pay: { fixed: 1 }, optional: true }`） | 効果文 |
| 3 | 「メイン【アクセル：コスト2(神1)】 / (この効果は手札から使用できる) / 自分のデッキを上から2枚オープンする。 / その中の系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つカードすべてを手札に加える。 / 残ったカードは破棄する。 / この効果発揮後、このカードはオープンして手元に置く。」：メインステップでコスト2（神1軽減）を支払って使用し、デッキ上2枚をオープンして系統「成長期」/「成熟期」/「完全体」/「究極体」を持つカードすべてを手札に加え、残りを破棄。派生解決（`settleDerived`）後オープンして手元に置く。 | `handActivated`（`keyword: "accel"`, `timing: "main"`, `cost: { pay: 2, reduction: ["god"] }`）→ `sequence`（`[revealAndPick(count: 2, picks: [{ family: ["成長期", "成熟期", "完全体", "究極体"], count: "all" }], rest: "trash"), settleDerived, redirectUsedMagic(to: "tegamoto")]`） | Q13517（【アクセル】汎用） |

## CB07-049 デジノーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分の手元にあるこのカードのシンボルは、自分が系統：「成長期」を持つカードを召喚するとき、赤/紫/緑/白/青としても扱い、フィールドにあるものとしても扱う。」：手元にある自身のシンボルを、系統「成長期」のカード召喚時の軽減に限り6色扱い＆フィールド上扱いとする（6色カード）。 | `tegamotoSymbolAsField`（`alsoColors: ["red", "purple", "green", "white", "blue"]`, `summonedPick: { family: "成長期" }`：**不足部品 `FCB07-10`**） | Q13520「赤/紫/緑/白/黄/青のスピリットです。」・Q13521「はい、手札やトラッシュにあるときも6色のカードになります。」・Q13523「はい、軽減できます。」 |
| 2 | 「メイン【アクセル：コスト2(神1)】 / (この効果は手札から使用できる) / 自分のデッキを上から5枚オープンする。 / その中の系統：「テイマー」を持つネクサスカード1枚と、カード名：「ディーアーク」1枚を手札に加える。 / 残ったカードは好きな順番でデッキの下に戻す。 / この効果発揮後、このカードはオープンして手元に置く。」：メインステップでコスト2（神1軽減）を支払って使用し、デッキ上5枚をオープンして系統「テイマー」のネクサスカード1枚と「ディーアーク」1枚を各1枚まで手札に加え、残りを好きな順番でデッキの下に戻す。派生解決（`settleDerived`）後オープンして手元に置く。 | `handActivated`（`keyword: "accel"`, `timing: "main"`, `cost: { pay: 2, reduction: ["god"] }`）→ `sequence`（`[revealAndPick(count: 5, picks: [{ cardType: "nexus", family: "テイマー", count: 1 }, { cardName: "ディーアーク", count: 1 }], rest: "deckBottom"), settleDerived, redirectUsedMagic(to: "tegamoto")]`） | Q13522（【アクセル】汎用） |

## CB07-050 グラニ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「系統：「滅龍」を持つ自分のスピリットが相手の効果の対象になるとき、手札にあるこのカードを1コスト支払って召喚することで、このターンの間、そのスピリット1体は相手の効果で、破壊されず、フィールドから手札/デッキに戻らない。」：系統「滅龍」を持つ自スピリットが相手効果の対象になるとき（耐性で対象外の場合は不可、破壊/バウンス以外の効果対象時でも召喚可、複数対象時は1体を選択）、手札から1コスト支払って召喚することで（直接合体可）、元効果解決前にそのスピリット1体へターン中の相手効果破壊・手札/デッキ戻し耐性を付与（ブレイヴ自身へのバウンス耐性や対象変更はなし）。 | `targetRedirect`（`to: "protectTarget"`, `targetFilter: { side: "own", kinds: ["spirit"], family: "滅龍" }`, `summonFrom: "hand"`, `pay: { fixed: 1 }`, `grant: [{ type: "effectIndestructible", by: "opponent" }, { type: "effectUnbounceable", by: "opponent", to: ["hand", "deck"] }]`：**不足部品 `FCB07-11`**） | Q21003「対象になる系統：「滅龍」を持つ自分のスピリットから1体を選んで、そのスピリットだけ相手の効果で破壊されず、手札やデッキに戻らなくなります。」・Q21004「このブレイヴは召喚されますが、破壊や手札/デッキに戻す効果以外の効果は防げません。」・Q21005「はい、置けます。」・Q21006「はい、破壊されます。このブレイヴは対象を変更する効果はありませんが、スピリットすべてなど「すべて」が対象の効果は、効果を発揮するときに条件に含まれるものが増えていたら、それらも対象に含みます。」・Q21007「はい、使えます。指定されたカードは指定する効果の対象になっていますし、指定されなかったカードはデッキの下に戻す対象になっています。ただし、系統：「滅龍」を持つスピリットが【重装甲：白】など「効果を受けない」効果を持っていたり、すでに「フィールドからデッキに戻らない」効果を受けていて指定されなかった場合は効果の対象にはなっていないので使えません。」・Q21008「はい、デッキの下に戻します。召喚したので、このカードは手札で指定されたカードではなくなります。また、この効果はカードごとに発揮しており、合体スピリットは効果でデッキには戻りませんが、「このスピリットのブレイヴはフィールドからデッキに戻らない」効果はありませんので、合体しているこのブレイヴはデッキの下に戻ります。」・Q21009「「ツンドラクラッシュ」の効果が発揮する前に、「このターンの間、相手の効果で破壊されず、フィールドから手札/デッキに戻らない」効果が発揮するので、その効果は無効にされず、スピリットは手札に戻りません。」 |
| 2 | 「合体条件：滅龍＆コスト3以上 / 【合体中】『このスピリットのアタック時』 / 相手のデッキを上から1枚破棄する。 / この効果で破棄したカードと同じ系統を持つ相手のスピリット1体を破壊する。」：滅龍＆コスト3以上へ合体中のアタック時、相手デッキ上1枚を破棄し、その破棄したカードと同じ系統を持つ相手スピリット1体を破壊。 | `triggered`（`trigger: "onAttack"`, `whileCombined: true`）→ `sequence`（`[discard(from: "opponentDeck", count: 1), destroy({ side: "opponent", kinds: ["spirit"], sameFamilyAsLastMilled: true }, count: 1)]`：**不足部品 `FCB07-11`**） | 効果文 |

## CB07-051 ベヒーモス

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「トラッシュにあるこのカードは、系統：「究極体」を持つ自分の紫1色のスピリットが召喚されたか、入れ替わったとき、コストを支払わずに召喚できる。 / この効果はターンに1回しか使えない。」：系統「究極体」の紫1色自スピリットが召喚されたか入れ替わったとき、任意でトラッシュから自身を無償召喚（トラッシュに複数あっても同名ターン1回）。 | `freeSummonFromHand`（`from: "trash"`, `event: "ownSpiritSummoned"`, `alsoOnSwap: true`, `filter: { family: "究極体", singleColor: "purple" }`, `oncePerTurn: true`, `onceScope: "name"`：**不足部品 `FCB07-12`**） | Q21010「はい、このカードがトラッシュに何枚あっても、この効果はターンに1回しか使えないため、1枚しか召喚できません。」 |
| 2 | 「Lv1『自分のアタックステップ』 / スピリット状態のこのブレイヴは可能なら必ずアタックする。」：Lv1の自アタックステップ中、スピリット状態の自身は可能なら必ずアタックする（順番は自由だが未アタックのまま任意終了不可）。 | `constraintGrant`（`levels: [1]`, `phase: "attack"`, `turn: "own"`, `whileSpirit: true`, `target: "self"`, `constraint: "mustAttack"`） | Q21011「いいえ、アタックステップ中にどの順番でアタックしてもかまいません。ただし、疲労したり、効果でアタックステップが終了されない限り、アタックしないまま、自分の任意でアタックステップを終了することはできません。」 |
| 3 | 「合体条件：コスト6以上 / 【合体中】『このスピリットのアタック時』 / 相手のスピリットすべては、相手のスピリット1体を破壊しなければ、ブロックできない。」：コスト6以上へ合体中のアタック時、相手スピリットはブロックするスピリット以外の自スピリット1体を同時に破壊しなければブロック不可（耐性持ちは破壊せずブロック可。「ブロックされない」効果ではない）。 | `constraintGrant`（`whileCombined: true`, `whileSelfAttacking: true`, `constraint: "blockDestroyOwnSpirit"`） | Q21012「はい、その通りです。それによりブロックは成立してブロック時に発揮する効果と、破壊したスピリットの破壊時に発揮する効果が同時に発揮します。」・Q21013「いいえ、できません。ブロックするスピリット以外に破壊するスピリット1体を選ばなくてはいけません。」・Q21014「はい、ブロックできます。」・Q21015「いいえ、この合体スピリットは「ブロックされない」効果を持つスピリットではありません。」 |

## CB07-052 白い羽

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ【神速】 / 手札にあるこのカードは、召喚コストの支払いと上に置くコアをリザーブから使用することで召喚できる。」：フラッシュタイミングでリザーブのコアのみを使って手札から召喚（6色カード）。 | `soku`（`keyword: "soku"`） | Q21016「赤/紫/緑/白/黄/青のブレイヴです。」・Q21017「はい、手札やトラッシュにあるときも6色のカードになります。」・Q21018（【神速】汎用） |
| 2 | 「合体条件：成長期/成熟期/完全体/究極体 / 【合体中】『このスピリットのアタック時』 / このスピリットは、このスピリットのBP以下の相手のスピリットからブロックされない。」：合体中のアタック時、自身のBP以下の相手スピリットからブロックされない（アルティメットからはブロックされる）。 | `constraintGrant`（`whileCombined: true`, `whileSelfAttacking: true`, `constraint: { type: "unblockableBy", from: { kinds: ["spirit"] }, fromMaxBpSelf: true }`） | Q21019「はい、ブロックされます。」 |
| 3 | 「【合体中】『相手のアタックステップ』 / このスピリットは、「ブロックされない」効果を持つ相手のスピリットすべてをブロックできる。」：合体中の相手アタックステップ中、「ブロックされない」効果を持つ相手スピリットすべてをブロック可能。 | `constraintGrant`（`whileCombined: true`, `phase: "attack"`, `turn: "opponent"`, `constraint: "canBlockUnblockable"`） | 効果文 |

## CB07-053 ヒュプノス

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / ターンに1回、系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つ自分のスピリットを召喚/《煌臨》したとき、ボイドからコア1個を自分のトラッシュに置ける。」：Lv1･Lv2常時、カードごとターン1回、系統「成長期」/「成熟期」/「完全体」/「究極体」の自スピリットを召喚/《煌臨》したとき、任意でボイドからコア1個を自トラッシュに置く（同名カードは合計3枚まで）。 | `fieldEvent`（`event: "ownSpiritSummonedOrKourin"`, `levels: [1, 2]`, `filter: { family: ["成長期", "成熟期", "完全体", "究極体"] }`, `oncePerTurn: true`）→ `placeCores`（`count: 1`, `to: "trash"`, `optional: true`） | Q28425「いいえ、カード名が同じなので、合計3枚しかデッキに入れることができません。」 |
| 2 | 「Lv2 / フラッシュ『相手のアタックステップ』 / このネクサスを疲労させることで、アタックしているBP7000以下の相手のスピリット1体を手札に戻す。」：Lv2の相手アタックステップのフラッシュで、自身を疲労させることでアタックしているBP7000以下の相手スピリット1体を手札に戻す。 | `activated`（`timing: "flash"`, `phase: "attack"`, `turn: "opponent"`, `levels: [2]`）→ `pay`（`exhaust` `target: "self"`）→ `return`（`to: "hand"`, `filter: { side: "opponent", kinds: ["spirit"], attacking: true, maxBp: 7000 }`, `count: 1`） | 効果文 |

## CB07-054 デジタルモンスターカードゲーム

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / 相手の効果で消滅/破壊された系統：「成長期」を持つ自分のスピリットすべては、トラッシュに置くかわりに、手札に戻せる。」：Lv1･Lv2常時、相手の効果で消滅/破壊された系統「成長期」の自スピリットすべてを任意でトラッシュではなく手札に戻す。 | `revive`（`levels: [1, 2]`, `scope: "ownAll"`, `when: { byOpponentEffect: true }`, `alsoOnVanishByOpponent: true`, `filter: { family: "成長期" }`, `revived: { toHand: true }`, `optional: true`） | 効果文 |
| 2 | 「Lv2『お互いのアタックステップ』 / 系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つ自分のスピリットがBPを比べ相手のスピリットだけを破壊したとき、相手のライフのコア1個を相手のリザーブに置く。」：Lv2のお互いのアタックステップ中、系統「成長期」/「成熟期」/「完全体」/「究極体」の自スピリットがBP比べで相手スピリットだけを破壊したとき、相手ライフのコア1個を相手リザーブに置く。 | `fieldEvent`（`event: "ownSpiritBattleWon"`, `levels: [2]`, `phase: "attack"`, `turn: "both"`, `filter: { family: ["成長期", "成熟期", "完全体", "究極体"] }`）→ `lifeCrush`（`count: 1`, `to: "reserve"`） | 効果文 |

## CB07-055 シャッガイ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2『このネクサスの破壊時』 / 自分の手札にある系統：「成長期」/「成熟期」/「完全体」を持つスピリットカードをコスト合計10まで、コストを支払わずに好きなだけ召喚する。」：Lv1･Lv2破壊時、手札の系統「成長期」/「成熟期」/「完全体」のスピリットカードをコスト合計10まで好きなだけ無償召喚。 | `triggered`（`trigger: "onDestroy"`, `levels: [1, 2]`）→ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `maxTotalCost: 10`, `pick: { cardType: "spirit", family: ["成長期", "成熟期", "完全体"] }`） | 効果文 |
| 2 | 「Lv2 / 『このスピリット/ブレイヴの召喚時』効果は発揮されない。 / 『このスピリットの召喚時』効果を持つ相手のスピリットがアタックしたとき、このネクサスを破壊する。」：Lv2常時、お互いの『このスピリット/ブレイヴの召喚時』効果の発揮を封じる（耐性持ちのスピリットやそれに直接合体したブレイヴは発揮する）。また『このスピリットの召喚時』効果を持つ相手スピリットがアタックしたとき（召喚時効果が発揮できなくても該当するため）自身を破壊。 | `globalConstraint`（`levels: [2]`, `constraint: { type: "suppressTrigger", side: "both", trigger: "onSummon", cardTypes: ["spirit", "brave"] }`）＋ `fieldEvent`（`event: "opponentSpiritAttacked"`, `levels: [2]`, `filter: { hasTrigger: "onSummon" }`）→ `destroy`（`target: "self"`） | Q23784「はい、発揮します。」・Q23785「いいえ、違います。効果は発揮しなくても『このスピリットの召喚時』効果を持つスピリットではあるので、このネクサスは破壊されます。」 |

## CB07-056 ディーアーク

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「Lv1･Lv2 / 系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つ自分のスピリットを召喚/《煌臨》したとき、自分はデッキから1枚ドローできる。 / この効果はターンに1回しか使えない。」：Lv1･Lv2常時、系統「成長期」/「成熟期」/「完全体」/「究極体」の自スピリットを召喚/《煌臨》したとき任意で1枚ドロー（同名ターン1回、6色カード）。 | `fieldEvent`（`event: "ownSpiritSummonedOrKourin"`, `levels: [1, 2]`, `filter: { family: ["成長期", "成熟期", "完全体", "究極体"] }`, `oncePerTurn: true`, `onceScope: "name"`）→ `draw`（`count: 1`, `optional: true`） | Q23786「赤/紫/緑/白/黄/青のネクサスです。」・Q23787「はい、手札やトラッシュにあるときも6色のカードになります。」 |
| 2 | 「Lv2 / フラッシュ【カードスラッシュ】 / 自分の手札にある系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つスピリットカード1枚を破棄する。 / この効果で破棄したカードのLv1BP以下の相手のスピリット/アルティメット1体を破壊する。」：Lv2のフラッシュで【カードスラッシュ】を発揮し、手札の系統「成長期」/「成熟期」/「完全体」/「究極体」のスピリットカード1枚を破棄し、その破棄したカードの印刷Lv1BP以下の相手スピリット/アルティメット1体を破壊する（手札破棄は「〜することで」ではなく連続解決のため、破棄できたときのみ直後の破壊を解決する読み）。 | `activated`（`timing: "flash"`, `levels: [2]`, `keyword: "cardSlash"`：**不足部品 `FCB07-1`**）→ `sequence`（`[discard(from: "hand", count: 1, pick: { cardType: "spirit", family: ["成長期", "成熟期", "完全体", "究極体"] }), if(lastMoved >= 1, destroy({ side: "opponent", kinds: ["spirit", "ultimate"], maxLv1BpOfLastDiscarded: true }, count: 1))]`：**不足部品 `FCB07-1`**） | 効果文（「破棄する。」「破壊する。」と2文で、「することで」が無い）。公式Q&Aに【カードスラッシュ】の項目は無い（2026-12-27 に検索して確認） |

## CB07-057 レッドカード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「メイン： / お互い、効果でライフに[ソウルコア]以外のコアを置けず、トラッシュにあるカードすべてはデッキに戻せない。 / さらに、相手の「召喚/《煌臨》できない」効果は発揮されない。 / このカードは、自分のフィールドに置かれ、その間、効果を発揮し続ける。 / 『自分のエンドステップ』に系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つ自分のスピリットがいないとき、このカードを破棄する。」：メインで使用し自分のフィールドに置く。置かれている間、①お互い効果でライフに通常コアを置けない、②お互い「トラッシュにあるカードすべて」をデッキに戻せない（カードと戻す発生源の双方が耐性を持つ場合のみ可）、③相手の「召喚/《煌臨》できない」効果を発揮させない（耐性持ちの相手スピリットの効果は残る）。自エンドステップに系統「成長期」/「成熟期」/「完全体」/「究極体」の自スピリットがいなければ自身を破棄。 | `magic`（`timing: "main"`）→ `placeSelfOnField` ＋ `globalConstraint`（`whileOnField: true`, `constraints: [{ type: "noNonSoulCoreToLifeByEffect" }, { type: "noReturnAllTrashToDeck" }, { type: "suppressOpponentCantSummonOrKourin" }]`：**不足部品 `FCB07-13`**）＋ `step`（`phase: "end"`, `turn: "own"`, `whileOnField: true`, `condition: { ownSpirits: { family: ["成長期", "成熟期", "完全体", "究極体"] }, atMost: 0 }`）→ `trashSelfFromField` | Q26276「デッキに戻す効果を発揮するカードもこの効果を受けない場合に限り、戻せます。」・Q26277「はい、その通りです。」 |
| 2 | 「フラッシュ： / このターンの間、スピリット1体をBP+3000する。」：フラッシュでスピリット1体をターン中BP+3000。 | `magic`（`timing: "flash"`）→ `timedEffect`（`duration: "turn"`, `filter: { kinds: ["spirit"] }`, `count: 1`, `content: [{ type: "bp", amount: 3000 }]`） | 効果文 |

## CB07-058 ファイナル・エリシオン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「自分のカード名：「ギルモン」の効果でデッキからオープンされたか、自分のカード名：「松田 啓人」の効果でトラッシュに置かれたこのカードは手札に加えられる。 / そうしたとき、ボイドからコア1個を自分の創界神ネクサスに置く。」：自「ギルモン」の効果でデッキからオープンされたか、自「松田 啓人」の効果（神託含む）でトラッシュに置かれた自身を任意で手札に加え、そうしたときボイドからコア1個を自分の創界神ネクサスに置く。 | `openedBy`（`by: "sourceDeckOpen"`, `source: { side: "own", cardName: "ギルモン" }`, `dest: "hand"`, `optional: true`, `thenIfAdded: placeGrandwalkerCores(count: 1, target: "ownGrandwalker")`）＋ `onMilledFromDeck`（`by: "source"`, `source: { side: "own", cardName: "松田 啓人" }`, `alsoOracle: true`, `optional: true`, `then: "returnThisToHand"`, `thenIfAddedFromTrash: placeGrandwalkerCores(count: 1, target: "ownGrandwalker")`） | 効果文 |
| 2 | 「フラッシュ： / シンボル1つの相手のスピリット1体を破壊する。 / この効果で破壊したとき、次の『自分のスタートステップ』まで、相手は手札にあるコスト3/4/5のスピリットカードを召喚できない。」：フラッシュでシンボル1つの相手スピリット1体を破壊し、破壊できたとき次の自スタートステップまで相手の手札のコスト3/4/5スピリットカード召喚を禁止（相手手札が効果を受けない場合は召喚可）。 | `magic`（`timing: "flash"`）→ `sequence`（`[destroy({ side: "opponent", kinds: ["spirit"], exactSymbols: 1 }, count: 1), if(lastMoved >= 1, timedEffect(duration: "untilOwnStartStep", content: [{ type: "cantSummonFromHand", side: "opponent", pick: { cardType: "spirit", costs: [3, 4, 5] } }]))]`） | Q26278「はい、召喚できます。」 |

## CB07-059 ダークネスクロウ

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「系統：「究極体」を持つ自分の紫のスピリットがアタックしている間、手札にあるこのカードをコスト3にする。」：系統「究極体」の紫自スピリットがアタックしている間、手札の自身のコストを3にする（軽減シンボルでさらに軽減可）。 | `costMod`（`mode: "set"`, `scope: "self"`, `cost: 3`, `condition: { ownAttackingSpirit: { color: "purple", family: "究極体" } }`） | Q26279「はい、可能です。」 |
| 2 | 「フラッシュ： / 疲労状態の相手のスピリット1体を破壊する。 / さらに、系統：「究極体」を持つ自分の紫のスピリットがいるとき、このマジックの色を無色として扱う。」：フラッシュで疲労状態の相手スピリット1体を破壊。系統「究極体」の紫自スピリットがいるときこのマジックを無色扱いとする（【装甲：紫】等で防げない）。 | `magic`（`timing: "flash"`, `colorlessCondition: { ownSpirits: { color: "purple", family: "究極体" }, atLeast: 1 }`：**不足部品 `FCB07-14`**）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit"], exhausted: true }`, `count: 1`） | Q26280「はい、紫のマジックではなくなります。よってこのマジックの効果は、【装甲：紫】や【超装甲：紫】で防げなくなります。」 |

## CB07-060 プチツイスター

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 相手のスピリット1体を手札に戻す。 / この効果でコスト4以下のスピリットを手札に戻したとき、このカードは手札に戻せる。」：フラッシュで相手スピリット1体を手札に戻��、戻したスピリットがコスト4以下だったとき、トラッシュに置かれる前に任意でこのカードを手札に戻す（戻した場合は手札増加バースト条件を満たす）。 | `magic`（`timing: "flash"`）→ `sequence`（`[return(to: "hand", filter: { side: "opponent", kinds: ["spirit"] }, count: 1), if(lastMoved >= 1 && { lastCost: { kinds: ["spirit"] } } <= 4, redirectUsedMagic(to: "hand", optional: true))]`） | Q26281「はい、発動できます。効果を発揮した時点で手札は減っており、その後手札が増えたことになるので、使用前と手札の枚数は変わっていなくても手札は増えたことになります。」・Q26282「はい、戻せます。このカードがトラッシュに置かれる前に手札に戻ります。」 |

## CB07-061 狐葉楔

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / このターンの間、相手のスピリット1体をBP-3000する。 / この効果でBP0になったスピリットをデッキの下に戻す。 / この効果でBP0にならなかったとき、このカードは手札に戻せる。」：フラッシュで相手スピリット1体をターン中BP-3000し、この効果でBP0になったらデッキの下に戻す。対象に適用できた上でBP0にならなかったときのみ（相手スピリット不在・耐性で適用不可のときは戻せない）、トラッシュに置かれる前に任意でこのカードを手札に戻す（戻した場合は手札増加バースト条件を満たす）。 | `magic`（`timing: "flash"`）→ `sequence`（`[bpMinus(side: "opponent", kinds: ["spirit"], count: 1, amount: 3000, duration: "turn", onlyRecordNewlyZero: true), if(lastTargetCount >= 1, return(to: "deckBottom", target: "lastTargets"), if({ lastBuffed: {} }, redirectUsedMagic(to: "hand", optional: true)))]`） | Q26283「はい、発動できます。効果を発揮した時点で手札は減っており、その後手札が増えたことになるので、使用前と手札の枚数は変わっていなくても手札は増えたことになります。」・Q26284「はい、戻せます。このカードがトラッシュに置かれる前に手札に戻ります。」・Q26285「いいえ、戻せません。この効果は対象のBPで効果が変わる効果です。」 |

## CB07-062 ブルーカード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 自分のデッキを上から4枚オープンできる。 / その中の系統：「成熟期」/「完全体」/「究極体」を持つスピリットカード1枚を、そのカードと色が一致する自分のスピリット1体をデッキの下へ戻すことで、1コスト支払って召喚する。 / 残ったカードは好きな順番でデッキの下に戻す。」：フラッシュで任意で自デッキ上4枚をオープンし、その中の系統「成熟期」/「完全体」/「究極体」のスピリットカード1枚を、そのカードと色が完全一致する自スピリット1体（6色カードなら6色スピリットのみ）をデッキの下に戻すことで1コスト支払って召喚し、残りを好きな順番でデッキの下に戻す。 | `magic`（`timing: "flash"`）→ `revealAndPick`（`count: 4`, `optional: true`, `picks: [{ cardType: "spirit", family: ["成熟期", "完全体", "究極体"], count: 1, dest: "summon", pay: { fixed: 1 }, returnOwnSpiritToDeckBottomExactColor: true }]`, `rest: "deckBottom"`：**不足部品 `FCB07-15`**） | Q26286「いいえ、6色のスピリットカードなら6色のスピリットでなければいけません。」 |

## CB07-CP01 松田 啓人

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このネクサスは創界神ネクサス対象の効果しか受けない。 / このネクサスには神託と創界神ネクサス対象の効果でしかコアを置けず、そのコアは創界神ネクサス対象の効果しか受けず移動できない。 / 《神託》〔赤＆成長期/成熟期/完全体/究極体〕〔機竜/天霊＆ブレイヴ〕 / ◆対象の自分のスピリット/ブレイヴを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く。 / ◆このネクサスを配置したとき、同じカード名の自分の創界神ネクサスがなければ、自分のデッキの上から3枚をトラッシュに置ける。 / その中の対象カード1枚につき、ボイドからコア1個をこのネクサスに置く。」：創界神ネクサス基本ルール＋《神託》（〔赤＆成長期/成熟期/完全体/究極体〕または〔機竜/天霊＆ブレイヴ〕の召喚/煌臨時・配置時3枚落としでボイドからコア置き）。 | `nexusKind: "grandwalker"`, `oracle: { targets: [{ color: "red", family: ["成長期", "成熟期", "完全体", "究極体"] }, { cardType: "brave", family: ["機竜", "天霊"] }], limit: null }` | 効果文 |
| 2 | 「【神技：2】 / Lv1･Lv2 / フラッシュ： / 〔このネクサスのコア2個をボイドに置く〕このターンの間、自分のスピリット1体をBP+3000する。 / その後、そのスピリットがBP10000以上のとき、自分はデッキから1枚ドローできる。」：Lv1･Lv2フラッシュで自身のコア2個をボイドに置き、自スピリット1体をターン中BP+3000。その後そのスピリットがBP10000以上なら任意で1枚ドロー。 | `activated`（`ability: "skill"`, `timing: "flash"`, `levels: [1, 2]`）→ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`）→ `sequence`（`[timedEffect(duration: "turn", side: "own", filter: { kinds: ["spirit"] }, count: 1, content: [{ type: "bp", amount: 3000 }]), if({ lastBuffed: { minBp: 10000 } }, draw(count: 1, optional: true))]`） | 効果文 |
| 3 | 「【神域】 / Lv2 / フラッシュ『自分のアタックステップ』 / ターンに1回、このネクサスのコア5個をアタックしているカード名に「デュークモン」を含むスピリットに置くことで、相手のライフのコア2個までを相手のリザーブに置く。」：Lv2の自アタックステップのフラッシュでカードごとターン1回、自身のコア5個をアタックしている「デュークモン」を含むスピリットに置くことで、相手ライフのコア0〜2個を相手リザーブに置く（相手ライフが減らせない状態なら「することで」不成立でコア移動不可、ただしターン1回枠は消費）。 | `activated`（`ability: "domain"`, `timing: "flash"`, `phase: "attack"`, `turn: "own"`, `levels: [2]`, `oncePerTurn: true`）→ `pay`（`takeGrandwalkerCores` `count: 5`, `to: "ownSpirit"`, `destFilter: { attacking: true, nameContains: "デュークモン" }`：**不足部品 `FCB07-16`**）→ `lifeCrush`（`upTo: 2`, `to: "reserve"`） | Q23788「はい、かまいません。コア0～2個まで好きな数を選ぶことができます。」・Q23789「はい、発揮できます。「ターンに1回、」と効果に書かれた効果は、そのカードごとにターンに1回ずつ発揮できる効果です。」・Q23790「相手のライフを減らせなくなり、「することで」効果のため、このネクサスのコア5個をアタックしているカード名に「デュークモン」を含むスピリットに置くこともできません。ただし、「ターンに1回」の効果は使用や発揮の宣言をした後に、一部または全体の効果が無効になっても、そのターンの間は使えなくなります。」 |

## CB07-CP02 李 健良

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このネクサスは創界神ネクサス対象の効果しか受けない。 / このネクサスには神託と創界神ネクサス対象の効果でしかコアを置けず、そのコアは創界神ネクサス対象の効果しか受けず移動できない。 / 《神託》〔白＆成長期/成熟期/完全体/究極体〕 / ◆対象の自分のスピリットを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く。 / ◆このネクサスを配置したとき、同じカード名の自分の創界神ネクサスがなければ、自分のデッキの上から3枚をトラッシュに置ける。 / その中の対象カード1枚につき、ボイドからコア1個をこのネクサスに置く。」：創界神ネクサス基本ルール＋《神託》（〔白＆成長期/成熟期/完全体/究極体〕の召喚/煌臨時・配置時3枚落としでボイドからコア置き）。 | `nexusKind: "grandwalker"`, `oracle: { targets: [{ color: "white", family: ["成長期", "成熟期", "完全体", "究極体"] }], limit: null }` | 効果文 |
| 2 | 「【神技：2】 / Lv1･Lv2 / フラッシュ： / 〔このネクサスのコア2個をボイドに置く〕このターンの間、自分のスピリット1体をBP+3000する。 / その後、そのスピリットがBP10000以上のとき、ターンに1回ずつ、そのスピリットを回復させる。」：Lv1･Lv2フラッシュで自身のコア2個をボイドに置き、自スピリット1体をターン中BP+3000。その後そのスピリットがBP10000以上なら、対象スピリット個体ごとにターン1回ずつ回復。 | `activated`（`ability: "skill"`, `timing: "flash"`, `levels: [1, 2]`）→ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`）→ `sequence`（`[timedEffect(duration: "turn", side: "own", filter: { kinds: ["spirit"] }, count: 1, content: [{ type: "bp", amount: 3000 }]), if({ lastBuffed: { minBp: 10000 } }, refresh(target: "lastBuffed", oncePerTargetPerTurn: true))]`：**不足部品 `FCB07-16`**） | 効果文 |
| 3 | 「【神域】 / Lv2 / カード名に「セントガルゴモン」を含む自分のスピリット1体は、相手によってフィールドを離れるとき、このネクサスのコア3個をそのスピリットに置くことで、回復状態でフィールドに残る。」：Lv2常時、カード名に「セントガルゴモン」を含む自スピリット1体が相手の効果やバトルでフィールドを離れる（破壊・消滅・手札/手元/デッキ戻し）とき、自身のコア3個をそのスピリットに置くことで回復状態でフィールドに残す。 | `revive`（`ability: "domain"`, `levels: [2]`, `scope: "ownOne"`, `when: { leaveByOpponent: true }`, `filter: { nameContains: "セントガルゴモン" }`, `cost: { coresToLeaving: { perTarget: 3 } }`, `revived: { refreshed: true }`：**不足部品 `FCB07-16`**） | Q23791「対象のスピリットが、相手の効果やスピリットとのバトルで、破壊や消滅してトラッシュに置かれるときと、フィールドから手札や手元、デッキに戻るときです。」 |

## CB07-CP03 牧野 留姫

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このネクサスは創界神ネクサス対象の効果しか受けない。 / このネクサスには神託と創界神ネクサス対象の効果でしかコアを置けず、そのコアは創界神ネクサス対象の効果しか受けず移動できない。 / 《神託》〔黄＆成長期/成熟期/完全体/究極体〕 / ◆対象の自分のスピリットを召喚/煌臨したとき、ボイドからコア1個をこのネクサスに置く。 / ◆このネクサスを配置したとき、同じカード名の自分の創界神ネクサスがなければ、自分のデッキの上から3枚をトラッシュに置ける。 / その中の対象カード1枚につき、ボイドからコア1個をこのネクサスに置く。」：創界神ネクサス基本ルール＋《神託》（〔黄＆成長期/成熟期/完全体/究極体〕の召喚/煌臨時・配置時3枚落としでボイドからコア置き）。 | `nexusKind: "grandwalker"`, `oracle: { targets: [{ color: "yellow", family: ["成長期", "成熟期", "完全体", "究極体"] }], limit: null }` | 効果文 |
| 2 | 「【神技：2】 / Lv1･Lv2 / フラッシュ： / 〔このネクサスのコア2個をボイドに置く〕このターンの間、自分のスピリット1体は、BP+3000され、BP10000以上の間、Lv2/Lv3の相手のスピリットからブロックされない。」：Lv1･Lv2フラッシュで自身のコア2個をボイドに置き、自スピリット1体をターン中BP+3000し、BP10000以上の間Lv2/Lv3の相手スピリットからブロックされない効果を付与。 | `activated`（`ability: "skill"`, `timing: "flash"`, `levels: [1, 2]`）→ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`）→ `sequence`（`[timedEffect(duration: "turn", side: "own", filter: { kinds: ["spirit"] }, count: 1, content: [{ type: "bp", amount: 3000 }]), timedEffect(duration: "turn", target: "lastBuffed", whileTargetMatches: { minBp: 10000 }, content: [{ type: "unblockable", from: { kinds: ["spirit"], levels: [2, 3] }, opponentOnly: true }])]`） | 効果文 |
| 3 | 「【神域】 / Lv2 / フラッシュ『お互いのアタックステップ』 / このネクサスのコア2個をカード名に「サクヤモン」を含む自分のスピリット1体に置くことで、Lv1の相手のスピリット1体をデッキの下に戻す。」：Lv2のお互いのアタックステップのフラッシュで、自身のコア2個をカード名に「サクヤモン」を含む自スピリット1体に置くことで、Lv1の相手スピリット1体をデッキの下に戻す。 | `activated`（`ability: "domain"`, `timing: "flash"`, `phase: "attack"`, `turn: "both"`, `levels: [2]`）→ `pay`（`takeGrandwalkerCores` `count: 2`, `to: "ownSpirit"`, `destFilter: { nameContains: "サクヤモン" }`：**不足部品 `FCB07-16`**）→ `return`（`to: "deckBottom"`, `filter: { side: "opponent", kinds: ["spirit"], levels: [1] }`, `count: 1`） | 効果文 |

## CB07-X01 デュークモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：赤＆コスト5以上》『自分のターン』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：自ターンのフラッシュで、ソウルコアをトラッシュに置き、赤かつコスト5以上の自スピリットに手札から重ねる。 | `kourin`（`colors: ["red"]`, `minCost: 5`, `turn: "own"`） | Q13524（《煌臨》汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』 / シンボル2つ以下の相手のスピリット/アルティメット1体を破壊できる。 / この効果で破壊したスピリット/アルティメットの効果は発揮されない。」：Lv1･Lv2･Lv3アタック時、任意でシンボル2つ以下の相手スピリット/アルティメット1体を破壊し、破壊したスピリット/アルティメットの効果を無効化。 | `triggered`（`trigger: "onAttack"`, `levels: [1, 2, 3]`）→ `destroy`（`filter: { side: "opponent", kinds: ["spirit", "ultimate"], maxSymbols: 2 }`, `count: 1`, `optional: true`, `negateDestroyedEffects: true`） | 効果文 |
| 3 | 「Lv2･Lv3 / フラッシュ『このスピリットのアタック時』 / ターンに1回、自分のトラッシュにある系統：「滅龍」を持つスピリットカード1枚を手札に戻すことで、このスピリットは回復する。」：Lv2･Lv3の自身アタック中のフラッシュでカードごとターン1回、自トラッシュの系統「滅龍」スピリットカード1枚を手札に戻すことで自身を回復。 | `activated`（`timing: "flash"`, `whileSelfAttacking: true`, `levels: [2, 3]`, `oncePerTurn: true`）→ `pay`（`moveCards` `from: "trash"`, `dest: "hand"`, `pick: { cardType: "spirit", family: "滅龍" }`, `count: 1`）→ `refresh`（`target: "self"`） | 効果文 |

## CB07-X02 ベルゼブモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「手札にあるこのカードは、コスト3以下の自分の紫のスピリットが破壊されたとき、1コスト支払って召喚できる。」：コスト3以下の紫自スピリットが破壊されたとき、任意で手札から自身を1コスト支払って召喚。 | `freeSummonFromHand`（`event: "ownSpiritDestroyed"`, `filter: { color: "purple", maxCost: 3 }`, `pay: { fixed: 1 }`） | 効果文 |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの召喚/アタック時』 / 相手のスピリット/アルティメット1体のコア2個を相手のリザーブに置ける。 / この効果で消滅したとき、自分はデッキから1枚ドローする。」：Lv1･Lv2･Lv3召喚/アタック時、任意で相手スピリット/アルティメット1体のコア2個を相手リザーブに置き、この効果で消滅したとき1枚ドロー。 | `triggered`（`trigger: "onSummonOrAttack"`, `levels: [1, 2, 3]`）→ `sequence`（`[removeCores(from: ["spirit", "ultimate"], targets: 1, count: 2, to: "reserve", optional: true), if(lastVanishedCount >= 1, draw(1))]`） | 効果文 |
| 3 | 「Lv2･Lv3『お互いのアタックステップ』 / 自分のトラッシュにある系統：「成長期」/「成熟期」/「完全体」/「究極体」を持つカード1枚につき、このスピリットの効果でリザーブに置くコアを+1個する。」：Lv2･Lv3のお互いのアタックステップ中、自トラッシュの系統「成長期」/「成熟期」/「完全体」/「究極体」カード1枚につき、自身の効果でリザーブに置くコア数を+1個する。 | `coreReturnBonus`（`levels: [2, 3]`, `phase: "attack"`, `turn: "both"`, `selfOnly: true`, `amountCounter: { ownTrashCards: { family: ["成長期", "成熟期", "完全体", "究極体"] } }`：**不足部品 `FCB07-17`**） | 効果文 |

## CB07-X03 ベルゼブモン ブラストモード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「このカードの【チェンジ】を『自分のアタックステップ』で使用するとき、相手のリザーブの[ソウルコア]以外のコアでもコストを支払うことができる。 / この効果はターンに1回しか使えない。」：自アタックステップで自身の【チェンジ】使用時、同名ターン1回に限り相手リザーブの通常コアも混ぜてコスト支払い可能（使用した相手コアは相手のトラッシュへ）。 | `changePayFromOppReserve`（`levels: null`, `phaseTurn: { phase: "attack", turn: "own" }`, `oncePerTurn: true`, `onceScope: "name"`：**不足部品 `FCB07-18`**） | Q13526「はい、自分のコアと相手のリザーブのコアを合わせてコストを支払うことができます。」・Q13527「はい、相手のトラッシュに置かれます。」 |
| 2 | 「フラッシュ： / 【チェンジ：コスト6[紫][紫][紫]】 / (この効果は手札から使用できる) / 最もコアの多い相手のスピリット/アルティメット1体のコアすべてを相手のリザーブに置く。 / この効果発揮後、このカードを破棄するか、コスト7以上の自分の紫1色のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュでコスト6（紫3軽減）を支払って使用し、最もコアの多い相手スピリット/アルティメット1体（同数なら自分が選択）のコアすべてを相手リザーブに置く。派生解決（`settleDerived`）後、このカードを破棄するかコスト7以上の紫1色自スピリットと回復状態で入れ替え、バトル中なら継続。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 6, reduction: ["purple", "purple", "purple"] }`, `asSpiritEffect: true`）→ `change`（`then: sequence([removeCores(filter: { side: "opponent", kinds: ["spirit", "ultimate"], highestCores: true }, targets: 1, count: "all", to: "reserve"), settleDerived])`, `swap: { filter: { side: "own", kinds: ["spirit"], singleColor: "purple", minCost: 7 }, state: "refreshed" }`） | Q13525（【チェンジ】汎用）・Q13528「はい、自分が好きな方を選んでコアをリザーブに置けます。」 |
| 3 | 「Lv2･Lv3『このスピリットのアタック時』 / このスピリットに紫のシンボル1つを追加する。」：Lv2･Lv3アタック時、このバトル中自身に紫シンボル1つを追加。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `timedEffect`（`duration: "battle"`, `target: "self"`, `content: [{ type: "addSymbol", color: "purple", count: 1 }]`） | 効果文 |

## CB07-X04 セントガルゴモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：白＆コスト6以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュで、ソウルコアをトラッシュに置き、白かつコスト6以上の自スピリットに手札から重ねる。 | `kourin`（`colors: ["white"]`, `minCost: 6`, `phase: "attack"`, `turn: "both"`） | Q13529（《煌臨》汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨/アタック時』 / 相手のスピリット/アルティメット1体と、相手のネクサス/バースト1つを好きな順番でデッキの下に戻せる。」：Lv1･Lv2･Lv3煌臨/アタック時、任意で相手スピリット/アルティメット1体と相手ネクサス/バースト1つ（バーストは内容を確認、耐性持ちバーストは不可）を好きな順番でデッキの下に戻す。 | `triggered`（`trigger: "onKourinOrAttack"`, `levels: [1, 2, 3]`）→ `return`（`to: "deckBottom"`, `optional: true`, `eachGroups: ["spiritOrUltimate", "nexusOrBurst"]`：**不足部品 `FCB07-19`**） | Q13530「はい、好きな順番で戻せるので、確認します。効果を受けないバーストをデッキの下に戻すことはできません。」 |
| 3 | 「【煌臨中】 / Lv3 / このスピリットは、相手のスピリット/ネクサスの効果を受けない。」：Lv3の煌臨中常時、自身は相手スピリット/ネクサスの効果を受けない。 | `immunity`（`levels: [3]`, `whileKourin: true`, `target: "self"`, `from: ["spirit", "nexus"]`） | 効果文 |

## CB07-X05 ジャスティモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【アクセル：コスト6(白3青1)】 / (この効果は手札から使用できる) / 相手のスピリット1体をデッキの下に戻す。 / さらに、『自分のアタックステップ』なら、この効果で戻したスピリットのコスト1につき、相手のデッキを上から1枚破棄する。 / この効果発揮後、このカードはオープンして手元に置く。 / 系統：「完全体」/「究極体」を持つ自分のスピリットがいるとき、手元に置かずに、1コスト支払って召喚できる。」：フラッシュでコスト6（白3・青1軽減）を支払って使用（白/青の2色カード）。相手スピリット1体をデッキの下に戻し、自アタックステップなら戻したスピリットのコスト（合体時コスト込み、ブレイヴが場に残っても合体時コストを参照）ぶん相手デッキ上から破棄。派生解決（`settleDerived`）後、系統「完全体」/「究極体」の自スピリットがいれば任意で手元に置かず1コスト支払って召喚、そうでなければオープンして手元に置く。 | `handActivated`（`keyword: "accel"`, `timing: "flash"`, `cost: { pay: 6, reduction: ["white", "white", "white", "blue"] }`）→ `sequence`（`[return(to: "deckBottom", filter: { side: "opponent", kinds: ["spirit"] }, count: 1), if(phase == "attack" && turn == "own" && lastMoved >= 1, discard(from: "opponentDeck", countCounter: { lastCost: { kinds: ["spirit"] } })), settleDerived, redirectUsedMagic(to: "tegamoto", after: { kind: "summonInstead", require: { ownSpirits: { family: ["完全体", "究極体"] }, atLeast: 1 }, pay: { fixed: 1 }, optional: true })]`：**不足部品 `FCB07-20`**） | Q13531「白/青のスピリットです。」・Q13532「はい、手札やトラッシュにあるときも2色のカードになります。」・Q13533（【アクセル】汎用）・Q13534「はい、破棄できます。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』 / ターンに1回、このスピリットは回復する。」：Lv2･Lv3アタック/ブロック時、カードごとターン1回、自身を回復。 | `triggered`（`trigger: "onAttackOrBlock"`, `levels: [2, 3]`, `oncePerTurn: true`）→ `refresh`（`target: "self"`） | 効果文 |

## CB07-X06 サクヤモン

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ《煌臨：黄＆コスト6以上》『お互いのアタックステップ』 / 自分の[ソウルコア]をトラッシュに置くことで、対象の自分のスピリットに手札から重ねる。」：お互いのアタックステップのフラッシュで、ソウルコアをトラッシュに置き、黄かつコスト6以上の自スピリットに手札から重ねる。 | `kourin`（`colors: ["yellow"]`, `minCost: 6`, `phase: "attack"`, `turn: "both"`） | Q13535（《煌臨》汎用） |
| 2 | 「Lv1･Lv2･Lv3『このスピリットの煌臨/アタック時』 / このターンの間、相手のスピリット4体をLv1として扱い、Lv1の相手のスピリットすべてはアタック/ブロックできず、効果は発揮されない。」：Lv1･Lv2･Lv3煌臨/アタック時、ターン中相手スピリット4体をLv1扱いにし、Lv1の相手スピリットすべてのアタック/ブロックと効果発揮を禁止。 | `triggered`（`trigger: "onKourinOrAttack"`, `levels: [1, 2, 3]`）→ `sequence`（`[timedEffect(duration: "turn", side: "opponent", filter: { kinds: ["spirit"] }, count: 4, content: [{ type: "level", set: 1 }]), timedEffect(duration: "turn", all: true, side: "opponent", filter: { kinds: ["spirit"], level: 1 }, content: [{ type: "cantAttack" }, { type: "cantBlock" }, { type: "effectsDisabled" }])]`） | 効果文 |
| 3 | 「【煌臨中】 / Lv3 / フラッシュ『自分のアタックステップ』 / ターンに1回、自分の手札1枚を破棄することで、自分のスピリット1体を回復させ、このバトルの間、そのスピリットに黄のシンボル1つを追加する。」：Lv3の煌臨中、自アタックステップのフラッシュでカードごとターン1回、手札1枚を破棄することで自スピリット1体を回復させ、このバトル中そのスピリットに黄シンボル1つを追加。 | `activated`（`timing: "flash"`, `phase: "attack"`, `turn: "own"`, `levels: [3]`, `whileKourin: true`, `oncePerTurn: true`）→ `pay`（`discard` `from: "hand"`, `count: 1`）→ `sequence`（`[refresh(filter: { side: "own", kinds: ["spirit"] }, count: 1), timedEffect(duration: "battle", target: "lastTargets", content: [{ type: "addSymbol", color: "yellow", count: 1 }])]`） | 効果文 |

## CB07-XX01 デュークモン クリムゾンモード

| # | 読み（処理順） | 実装 | 根拠 |
|:--|:--|:--|:--|
| 1 | 「フラッシュ： / 【チェンジ：コスト7[赤][赤][赤][神]】 / (この効果は手札から使用できる) / シンボル合計3つまで相手のスピリット/アルティメットを好きなだけ破壊する。 / この効果発揮後、このカードを破棄するか、コスト7以上の自分の赤1色のスピリットと回復状態で入れ替える。 / バトル中ならバトルを続ける。」：フラッシュでコスト7（赤3・神1軽減）を支払って使用し、シンボル合計0〜3まで相手スピリット/アルティメットを好きなだけ破壊。派生解決（`settleDerived`）後、このカードを破棄するかコスト7以上の赤1色自スピリットと回復状態で入れ替え、バトル中なら継続。 | `handActivated`（`keyword: "change"`, `timing: "flash"`, `cost: { pay: 7, reduction: ["red", "red", "red", "god"] }`, `asSpiritEffect: true`）→ `change`（`then: sequence([destroy({ side: "opponent", kinds: ["spirit", "ultimate"] }, maxTotalSymbols: 3), settleDerived])`, `swap: { filter: { side: "own", kinds: ["spirit"], singleColor: "red", minCost: 7 }, state: "refreshed" }`） | Q13536（【チェンジ】汎用）・Q13537「はい、破壊できます。シンボル合計0～3までの間で好きな数を選べます。」 |
| 2 | 「Lv2･Lv3『このスピリットのアタック時』 / バトル終了時、相手のトラッシュにあるスピリットカード/アルティメットカード3枚につき、相手のライフのコア1個を相手のリザーブに置く。」：Lv2･Lv3アタック時、そのバトル終了時に相手トラッシュのスピリットカード/アルティメットカード3枚につき1個、相手ライフのコアを相手リザーブに置く。 | `triggered`（`trigger: "onAttack"`, `levels: [2, 3]`）→ `atBattleEnd`（`action: lifeCrush(countCounter: { opponentTrashCards: { cardTypes: ["spirit", "ultimate"] }, divBy: 3 }, to: "reserve")`） | 効果文 |
