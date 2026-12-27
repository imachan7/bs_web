# BSC32・BSC33 残り66枚 実装計画

対象：BSC32（`BSC32-004`・`006`・`009`・`011`〜`030`・`037`・`040` の25枚）、BSC33（`BSC33-001`・`003`・`005`・`006`・`008`・`011`・`013`・`015`・`016`・`018`・`023`〜`026`・`028`・`031`・`032`・`034`〜`036`・`038`〜`042`・`045`・`046`・`048`〜`051`・`053`・`055`・`CP01`・`CP02`・`RV002`・`X01`・`X03`〜`X06` の41枚）の計66枚。
書式は `docs/design/SD4547_PLAN_gw.md` に揃える。足りない部品は `docs/design/BSC3233_PARTS.md` にまとめた（**C-1**〜**C-20**、および `SDBSC47_PARTS.md` と共通の **F47-35**）。
今すぐ既存部品だけで実装できる枚数は **47枚**（BSC32 の16枚＋BSC33 の31枚）、部品待ちは **19枚**（BSC32 の9枚＋BSC33 の10枚）。

---

# BSC32（25枚）

## BSC32-004 灼熱の蟻王アント・レス（スピリット／緑・赤／コスト7）

※赤/緑の2色（Q12230「赤/緑のスピリットです。」／Q12231「はい、手札やトラッシュにあるときも2色のカードになります。」）。

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』：ターンに1回、相手のスピリット/アルティメット1体を重疲労させ、このスピリットは回復する（重疲労できなくても回復する）。 | カードテキスト／Q12232（重疲労に関して）／Q12233「はい、その通りです。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2, 3]`, `oncePerTurn: true`, `optional: false`）＋ `sequence`（`heavyExhaust` `count: 1`, `filter: { kinds: ["spirit", "ultimate"] }` → `refresh` `target: "self"`） | 動：ターン1回アタック時に相手スピリット/アルティメット1体を重疲労させ自身回復（相手不在でも回復）／不動：同一ターン2回目のアタックでは不発 |
| 2 | Lv2・Lv3『このスピリットのアタック時』：自分はデッキから1枚ドローする。その後、ボイドからコア1個を、このスピリットか、自分の赤1色/緑1色の創界神ネクサスに置く。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`, `optional: false`）＋ `sequence`（`draw` `count: 1` → `placeGrandwalkerCores` `from: "void"`, `count: 1`, `orSelf: true`, `pick: { singleColor: ["red", "green"] }`） | 動：Lv2以上アタック時に1ドロー後、自身か赤1色/緑1色自創界神へ1コア追加／不動：Lv1では不発、多色創界神は置き先不可 |

## BSC32-006 七代目最可愛将 八咫烏孫市（スピリット／黄／コスト9）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 手札/手元：自分がコスト6以上の黄のスピリットを召喚/《煌臨》したとき、1コスト支払って召喚できる。 | カードテキスト | 既存 `freeSummonFromHand`（`trigger: "ownSpiritSummoned"`・`ownKourinStacked"`, `pay: { fixed: 1 }`）＋ **足りない部品 C-1**（`zones: ["hand", "tegamoto"]` 対応） | 動：コスト6以上黄スピリット召喚/煌臨時に手札または手元から1コスト支払い召喚／不動：コスト5以下や他色スピリットでは不可 |
| 2 | 【界放：2】Lv2・Lv3『このスピリットのアタック時』：ターンに1回、このスピリットは回復し、自分の黄の創界神ネクサスのコア2個をこのスピリットに置ける（1個だけでも置けるが「そうしたとき」は2個置いたときのみ）。そうしたとき、このアタックによって相手のライフを減らしたとき、相手のライフのコア1個をリザーブに置く。 | カードテキスト／Q12235（【界放】編）／Q12236「はい、置くことができます。この効果は「することで」とは書かれていないため、可能な限り解決になるので、1個だけでもこのスピリットにコアを置けます。ただし、2個置けなければ、「そうしたとき」以降の効果は発揮しません。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`, `keyword: "kaiho"`, `oncePerTurn: true`, `optional: false`）＋ `sequence`（`refresh` `target: "self"` → `kaiho` `count: 2`, `pick: { color: "yellow" }`, `optional: true`, `then: timedEffect` `duration: "thisAttack"`, `target: "self"`, `content: [{ type: "onOwnAttackLifeDamage", action: { type: "lifeCrush", count: 1, dest: "reserve" } }]`） | 動：Lv2以上アタック時に回復＋黄創界神2コアを自身へ置き、このアタックのライフ減少時に追加1点／不動：創界神コア1個以下では追加1点なし |
| 3 | 【界放：4】Lv3『このスピリットのアタック時』：自分の黄の創界神ネクサスのコア4個をこのスピリットに置くことで、このバトル/ターン（このアタック時効果の持続：アタック中/ステップ中）の間、このスピリットは相手の効果を受けず、相手は効果でアタックステップを終了できない。 | カードテキスト／Q12235（【界放】編） | 既存 `triggered` `trigger: "onAttack"`（`levels: [3]`, `keyword: "kaiho"`, `optional: true`）＋ `kaiho`（`count: 4`, `asCost: true`, `pick: { color: "yellow" }`, `then: sequence([timedEffect(self, immune), timedEffect(global, cantEndAttackStepByEffect)])`） | 動：Lv3アタック時に黄創界神4コア移動で相手効果耐性＋相手の効果によるアタックステップ終了禁止／不動：Lv2以下やコア3個以下では不可 |

## BSC32-009 蒼海の神域（ネクサス／青／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 自分の青の効果でデッキからオープンされたか、トラッシュに置かれたこのカードは、手札に加えるか、2コスト支払って配置できる（配置を選ばなければ強制で手札に加える）。 | カードテキスト／Q28146「いいえ、手札に加える効果は強制なので、配置する効果を発揮しなければ、手札に加える効果を可能な限り発揮しなければいけません。」 | 既存 `openedBy`・`onMilledFromDeck`（`source: { side: "own", color: "blue" }`）＋ **足りない部品 C-2**（強制手札回収 or 2コスト配置の択一） | 動：自青効果でオープン/破棄されたとき2コストで配置するか強制で手札回収／不動：相手効果や他色効果では不発 |
| 2 | Lv1・Lv2『このネクサスの配置時』：自分の創界神ネクサスがあるとき、ボイドからコア1個をこのネクサスに置くか、自分の青1色の創界神ネクサス1つにコア+1する。 | カードテキスト | 既存 `triggered` `trigger: "onDeploy"`（`levels: [1, 2]`, `condition: { grandwalkers: { side: "own" } }`, `optional: false`）＋ `placeGrandwalkerCores`（`from: "void"`, `count: 1`, `orSelf: true`, `pick: { singleColor: "blue" }`） | 動：自創界神がある状態で配置時、自身か青1色自創界神へ1コア追加／不動：自創界神不在時は不発 |
| 3 | Lv2：『このスピリット/ブレイヴの召喚時』効果は発揮されない（【重装甲：青】持ちは発揮する）。さらに、自分の青1色の創界神ネクサス1つにコアが5個以上置かれている間、『このスピリットの煌臨時』効果は発揮されない。 | カードテキスト／Q23655「はい、発揮します。」 | 既存 `triggerSuppression`（`levels: [2]`, `triggers: ["onSummon"]`, `cardTypes: ["spirit", "brave"]`）＋ 2本目 `triggerSuppression`（`triggers: ["onKourin"]`, `cardTypes: ["spirit"]`）＋ **足りない部品 C-3**（`condition` の創界神コア数条件 `grandwalkers: { singleColor: "blue", minCores: 5 }`） | 動：Lv2でスピリット/ブレイヴ召喚時を封殺、青1色創界神に5コア以上で煌臨時も封殺／不動：Lv1・重装甲青持ち・創界神4コア以下では封殺しない |

---

## BSC32-011〜030 創界神ネクサス20枚（共通事項）

`BSC32-011`〜`BSC32-030` はすべて `type: "nexus"`, `nexusKind: "grandwalker"`, `symbol: ["god"]`, `family: ["創界神", "ウル"]`（共通の創界神耐性・コア移動制限は `nexusKind: "grandwalker"` が自動で担う。`BSC32-014`・`020`・`022` は冒頭2行が短縮表記だが挙動は同じ）。
各カードの《神託》は既存 `oracle`（`targets: CardPick[]`, `limit: { per: "turn", on: ... } | null`）でそのまま書ける：
- 配置時：同じカード名の自創界神が無ければデッキ上3枚を任意でトラッシュに置き、対象1枚につきボイドからコア+1（配置時神託はターン1回の召喚/煌臨/配置回数に含めない：Q23660・Q23681）。
- 召喚/煌臨/配置時：対象の自カードが召喚/煌臨（一部は配置も含む）されたときボイドからコア+1。
- 以下、各カードでは《神託》の条件・回数制限、Lv2コア数、および【神技】・【神域】・固有効果だけを記載する。

### BSC32-011 ブリンガー（赤／コスト2／Lv2コア1）
- 《神託》：`〔星竜/光導＆コスト3以上〕〔ブレイヴ〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：4】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：ターンに1回、このネクサスのコア4個をボイドに置くことで、自分の手札/手元にあるブレイヴカード1枚を1コスト支払って召喚する。ただし『このブレイヴの召喚時』効果は発揮されない。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`, `cost: 4`）＋ `moveCards`（`from: "hand"`, `alsoFrom: "tegamoto"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `skipOnSummon: true`, `pick: { cardType: "brave" }`） | 動：4コア支払い→手札/手元のブレイヴを1コスト召喚（召喚時不発）／不動：同一ターン2回目・3コア以下では不可 |
| 2 | 【神域】Lv2『自分のアタックステップ開始時』：このネクサスのコアを、系統：「ウル」を持つ自分の赤1色の創界神ネクサスに好きなだけ置く。 | カードテキスト／確定（Claude が効果文で確認）：自分自身ではなく他の該当創界神ネクサスへ好きなだけ（0〜全コア）移動できると読む | 既存 `step`（`step: "attack"`, `turn: "own"`, `levels: [2]`, `keyword: "shinki"`）＋ **足りない部品 C-4**（`placeGrandwalkerCores` `from: "self"`, `count: "all"`, `upTo: true`, `excludeSelf: true`, `pick: { family: "ウル", singleColor: "red" }`） | 動：Lv2自アタックステップ開始時に自身のコアを他の赤1色「ウル」自創界神へ任意個数移動／不動：Lv1・相手ステップ・他色創界神は不可 |

### BSC32-012 炎 利家（赤／コスト2／Lv2コア5）
- 《神託》：`〔皇獣/界渡/化神＆コスト3以上〕〔皇獣＆アルティメット〕〔ブレイヴ〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：3】Lv1・Lv2『自分のメインステップ』：ターンに1回、このネクサスのコア3個をボイドに置くことで、自分のデッキを上から2枚オープンし、その中の系統：「皇獣」を持つカードすべてを手札に加え、残ったカードは破棄する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "main"`, `oncePerTurn: true`, `cost: 3`）＋ `sequence`（`revealDeck` `count: 2` → `moveCards` `from: "revealed"`, `dest: "hand"`, `all: true`, `pick: { family: "皇獣" }` → `moveCards` `from: "revealed"`, `dest: "trash"`, `all: true`） | 動：メインステップで3コア支払い→2枚オープン→皇獣すべて回収・残り破棄／不動：アタックステップ・同一ターン2回目は不可 |
| 2 | 【神域】Lv2『自分のアタックステップ』：自分の効果で相手のスピリット/アルティメットを破壊したとき、系統：「皇獣」を持つ自分のスピリット/アルティメット1体を回復させる。 | カードテキスト | 既存 `fieldEvent`（`event: "opponentSpiritDestroyed"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `byOwnEffectOnly: true`, `alsoUltimate: true`）＋ `refresh`（`count: 1`, `filter: { family: "皇獣", kinds: ["spirit", "ultimate"] }`） | 動：Lv2自アタックステップ中に自効果で相手スピリット/アルティメット破壊→自皇獣1体回復／不動：BPバトル破壊・相手ターン・Lv1では不発 |

### BSC32-013 タツミ（紫／コスト2／Lv2コア5）
- 《神託》：`〔死竜/十冠/神皇〕〔異魔神ブレイヴ〕`（召喚/煌臨での神託はターンに1回・既存 `oracle` `limit: { per: "turn", on: ["summonOrKourin"] }`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：2】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア2個をボイドに置くことで、相手のスピリット/アルティメット1体のコアを1個になるように相手のリザーブに置く。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 2`）＋ `removeCores`（`side: "opponent"`, `from: ["spirit"]`, `to: "reserve"`, `target: "one"`, `count: "all"`, `downTo: 1`, `filter: { kinds: ["spirit", "ultimate"] }`） | 動：2コア支払い→コア2個以上の相手スピリット/アルティメット1体を残り1個までリザーブ送り／不動：コア1個の相手には減らない |
| 2 | 【神域】Lv2『お互いのアタックステップ』：ターンに1回、系統：「神皇」/「死竜」を持つ自分のスピリット/アルティメットの効果で相手のスピリットが消滅したとき、相手のライフのコア1個を相手のリザーブに置ける。 | カードテキスト | 既存 `fieldEvent`（`event: "opponentSpiritVanished"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`, `optional: true`, `sourceFilter: { side: "own", kinds: ["spirit", "ultimate"], family: ["神皇", "死竜"] }`）＋ `lifeCrush`（`count: 1`, `dest: "reserve"`） | 動：Lv2アタックステップ中に自神皇/死竜の効果で相手スピリット消滅→任意で相手ライフ1点リザーブへ／不動：Lv1・同一ターン2回目・マジックによる消滅では不発 |

### BSC32-014 兵堂 剣蔵（緑／コスト2／Lv2コア5）
- 《神託》：`〔剣獣/界渡/化神＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：3】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア3個をボイドに置くことで、相手のスピリット/アルティメット1体を疲労させる。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 3`）＋ `exhaust`（`count: 1`, `filter: { kinds: ["spirit", "ultimate"] }`） | 動：3コア支払い→相手スピリット/アルティメット1体疲労／不動：コア2個以下・回復対象不在時は不可 |
| 2 | 【神域】Lv2『自分のアタックステップ』：系統：「剣獣」を持つ自分のスピリット/アルティメットのアタックによって相手のライフを減らしたとき、疲労状態の相手のスピリット/アルティメット1体をデッキの下に戻せる。 | カードテキスト | 既存 `fieldEvent`（`event: "opponentLifeDamagedByOwnAttack"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `optional: true`, `subjectFilter: { family: "剣獣", kinds: ["spirit", "ultimate"] }`）＋ `return`（`to: "deckBottom"`, `count: 1`, `filter: { kinds: ["spirit", "ultimate"], exhausted: true }`） | 動：Lv2自剣獣アタックで相手ライフ減少→任意で疲労状態の相手1体をデッキ下へ／不動：回復状態の相手・剣獣以外のアタックでは不発 |

### BSC32-015 ゴーディ・ダーイン（緑／コスト2／Lv2コア4）
- 《神託》：`〔殻虫/怪虫/殻人/刃虫＆コスト3以上〕〔剣刃＆ブレイヴ〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：4】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア4個をボイドに置くことで、自分の手札/手元にある系統：「殻虫」/「怪虫」/「殻人」/「刃虫」/「剣刃」を持つスピリットカード/ブレイヴカード1枚を1コスト支払って召喚する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 4`）＋ `moveCards`（`from: "hand"`, `alsoFrom: "tegamoto"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `pick: { cardType: ["spirit", "brave"], family: ["殻虫", "怪虫", "殻人", "刃虫", "剣刃"] }`） | 動：4コア支払い→手札/手元の指定系統スピリット/ブレイヴ1枚を1コスト召喚／不動：指定系統外やコスト不足では不可 |
| 2 | 【神域】Lv2『自分のアタックステップ』：効果名に「神速」を含む効果を持つ自分のスピリットすべては、相手のライフを減らしたとき、ターンに1回ずつ回復できる（重複しない）。 | カードテキスト／Q23656「はい、その通りです。」 | 既存 `fieldEvent`（`event: "opponentLifeDamagedByOwnSpirit"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `optional: true`, `uniqueByName: true`, `oncePerTurnPerSubject: true`, `subjectFilter: { keywordNameContains: "神速" }`）＋ `refresh`（`eventTargetOnly: true`） | 動：Lv2自アタックステップ中に「神速」系持ち自スピリットが相手ライフ減少→個体ごとにターン1回回復／不動：同一スピリット2回目・2枚目の重複発揮は不可 |

### BSC32-016 宝緑院 兼続（緑／コスト3／Lv2コア3）
- 《神託》：`〔忍風/殻人/界渡/化神＆コスト3以上〕`（召喚/煌臨での神託はターンに1回・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 自分の緑の効果でデッキからオープンされたこのカードは手札に加えられる。 | カードテキスト | 既存 `openedBy`（`source: { side: "own", color: "green" }`, `dest: "hand"`, `optional: true`） | 動：自緑効果でデッキからオープンされたとき手札回収／不動：相手効果や他色効果では不発 |
| 2 | 【神技：3】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：ターンに1回、このネクサスのコア3個をボイドに置くことで、ボイドからコア1個を自分のリザーブ/スピリットに置く。その後、系統：「忍風」を持つ自分のスピリット1体を手札に戻せる。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`, `cost: 3`）＋ `sequence`（`placeCores` `from: "void"`, `to: ["reserve", "spirit"]`, `count: 1` → `return` `side: "own"`, `to: "hand"`, `count: 1`, `optional: true`, `filter: { family: "忍風" }`） | 動：3コア支払い→ボイドから1コア追加→任意で自忍風1体を手札戻し／不動：同一ターン2回目は不可 |
| 3 | 【神域】Lv2『自分のバースト発動後』：疲労状態の相手のスピリット/アルティメット3体を手札に戻す。その後、相手の手札1枚につき、自分のスピリット1体を回復させる。 | カードテキスト | 既存 `fieldEvent`（`event: "ownBurstActivated"`, `levels: [2]`, `keyword: "shinki"`）＋ `sequence`（`return` `to: "hand"`, `count: 3`, `filter: { kinds: ["spirit", "ultimate"], exhausted: true }` → `refresh` `countCounter: "opponentHand"`） | 動：Lv2で自バースト発動後、疲労相手3体バウンス→戻した後の相手手札枚数ぶん自スピリット回復／不動：Lv1・相手バーストでは不発 |

### BSC32-017 J（白／コスト2／Lv2コア4）
- 《神託》：`〔動器/武装/龍帝/界渡/化神＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：3】Lv1・Lv2 フラッシュ『自分のアタックステップ』：ターンに1回、このネクサスのコア3個をボイドに置くことで、このターンの間、系統：「動器」/「武装」/「龍帝」を持つ自分のスピリット/アルティメット1体はブロックされない。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `oncePerTurn: true`, `cost: 3`）＋ `timedEffect`（`duration: "thisTurn"`, `target: { side: "own", count: 1, filter: { kinds: ["spirit", "ultimate"], family: ["動器", "武装", "龍帝"] } }`, `content: [{ type: "unblockable" }]`） | 動：自アタックステップで3コア支払い→指定系統の自1体にアンブロ付与／不動：相手アタックステップ・同一ターン2回目は不可 |
| 2 | 【神域】Lv2：系統：「動器」/「武装」を持つ自分のスピリット/アルティメットすべては、効果で破壊されたとき、1コスト支払うことで疲労状態でフィールドに残る（同時複数体破壊時は1コスト支払いですべて残せる）。 | カードテキスト／Q23657「はい、残せます。」 | 既存 `reviveOnDestroy`（`levels: [2]`, `keyword: "shinki"`, `scope: "ownAll"`, `subjectFilter: { kinds: ["spirit", "ultimate"], family: ["動器", "武装"] }`, `cost: { fixed: 1 }`, `revived: { state: "rested" }`, `batchCost: true`）＋ **足りない部品 C-5**（`when: { byEffect: true }` 自他問わず効果破壊のみ対象） | 動：Lv2で自他の効果により動器/武装が同時破壊→1コスト支払いすべて疲労残し／不動：BPバトル破壊・Lv1・コスト不足時は不可 |

### BSC32-018 メイ・メリーハッダ（白／コスト2／Lv2コア5）
- 《神託》：`〔機獣/十冠/神皇＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：3】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：ターンに1回、このネクサスのコア3個をボイドに置くことで、系統：「機獣」を持つ自分のスピリット1体を回復させる。さらに、そのスピリットが系統：「神皇」/「十冠」を持つとき、このターンの間、相手のスピリット/ネクサスの効果を受けない（機獣を持たない神皇は対象不可）。 | カードテキスト／Q23658「いいえ、できません。」 | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`, `cost: 3`）＋ `sequence`（`refresh` `count: 1`, `filter: { family: "機獣" }` → `if` `{ lastTargetMatches: { family: ["神皇", "十冠"] } }` → `timedEffect` `duration: "thisTurn"`, `target: "lastTarget"`, `content: [{ type: "immune", against: { cardTypes: ["spirit", "nexus"] } }]`） | 動：3コア支払い→自機獣1体回復＋神皇/十冠持ちならスピリット/ネクサス耐性付与／不動：機獣でない神皇は対象不可 |
| 2 | 【神技：5】Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア5個をボイドに置くことで、相手のスピリット/アルティメット1体をデッキの下に戻す。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 5`）＋ `return`（`to: "deckBottom"`, `count: 1`, `filter: { kinds: ["spirit", "ultimate"] }`） | 動：Lv2で5コア支払い→相手スピリット/アルティメット1体をデッキ下戻し／不動：Lv1（4コア以下）では不可 |

### BSC32-019 クラッキー・レイ（黄／コスト2／Lv2コア3）
- 《神託》：`〔天霊/想獣/界渡/化神〕`（召喚/煌臨での神託はターンに1回・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：2】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア2個をボイドに置くことで、このバトル解決時、BPを比べずにバトルを終了させる（バトル終了時効果は発揮する）。 | カードテキスト／Q23659「はい、発揮します。」 | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 2`）＋ `skipBpCompare`（`endBattle: true`） | 動：バトル中フラッシュで2コア支払い→BP比較を飛ばしバトル終了（終了時効果は発火）／不動：バトル外・コア1個以下では不可 |
| 2 | 【神域】Lv2『自分のアタックステップ』：系統：「天霊」/「想獣」を持つ自分のスピリット/アルティメットのバトル解決時、Lvがブロックした相手のスピリット/アルティメット以上のとき、BPを比べずにブロックされなかったものとして扱う。 | カードテキスト | 既存 `treatAsUnblocked`（`levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `attackerFilter: { kinds: ["spirit", "ultimate"], family: ["天霊", "想獣"] }`, `when: "levelAtLeastBlocker"`） | 動：Lv2自天霊/想獣のLvがブロッカー以上ならブロックされてもライフへ通る／不動：ブロッカーの方が高Lv・相手ターン・Lv1では通常通りBP比較 |

### BSC32-020 硯 秀斗（青／コスト2／Lv2コア4）
- 《神託》：`〔闘神/造兵/界渡/化神〕〔ネクサス〕`（召喚/煌臨/配置での神託はターンに1回・配置時神託は回数に含めない：Q23660「はい、1回だけ置けます。このネクサスを配置したときの《神託》は、神託条件の対象になるカードの召喚/煌臨/配置での《神託》には含まれません。」・既存 `oracle` `limit: { per: "turn", on: ["summonOrKourin", "deploy"] }`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神域】Lv1・Lv2『自分のアタックステップ』：効果名に「強襲」を含む自分の効果に書かれた「ネクサス」を「ネクサス/創界神ネクサス」に変更する。 | カードテキスト／Q23661「はい、その通りです。」 | 既存 `kyoshuIncludeGrandwalker` ＋ **足りない部品 C-6**（`scope: "ownAll"`, `phaseTurn: { phase: "attack", turn: "own" }`, `keywordNameContains: "強襲"`） | 動：自アタックステップ中に【強襲】【大強襲】等の疲労先に創界神ネクサスを選べる／不動：相手アタックステップでは不可 |
| 2 | 【神技：4】Lv2 フラッシュ『自分のアタックステップ』：このネクサスのコア4個をボイドに置くことで、このネクサスを回復することで、相手のデッキを上から5枚まで破棄する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `cost: 4`）＋ `pay`（`cost: refresh` `target: "self"` → `then: discard` `from: "deck"`, `side: "opponent"`, `count: 5`, `asMany: true`） | 動：Lv2自アタックステップで4コア支払い＋疲労中の自身を回復→相手デッキ上1〜5枚破棄／不動：Lv1・自身回復不可時は破棄しない |

### BSC32-021 スイレン（紫／コスト2／Lv2コア4）
- 《神託》：`〔「魔界」/呪鬼/界渡/化神＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：4】Lv1・Lv2 フラッシュ『自分のターン』：このネクサスのコア4個をボイドに置くことで、疲労状態の相手のスピリット/アルティメット1体を破壊する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { turn: "own" }`, `cost: 4`）＋ `destroy`（`count: 1`, `filter: { kinds: ["spirit", "ultimate"], exhausted: true }`） | 動：自ターンフラッシュで4コア支払い→疲労状態の相手1体破壊／不動：相手ターン・回復状態の相手は不可 |
| 2 | 【神域】Lv2『相手のターン』：相手のスピリット/アルティメットが疲労したとき、自分はデッキから1枚ドローできる（同時複数体疲労は1回と数え1枚のみ）。 | カードテキスト／Q23662「いいえ、1枚しかドローできません。1度に2体以上疲労しても「疲労したとき」は1回と数えます。」 | 既存 `fieldEvent`（`event: "opponentSpiritExhausted"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { turn: "opponent" }`, `alsoUltimate: true`, `oncePerSimultaneousExhaust: true`, `optional: true`）＋ `draw`（`count: 1`） | 動：Lv2相手ターンに相手スピリット/アルティメット疲労→1ドロー（2体同時でも1枚）／不動：自ターン・Lv1では不発 |

### BSC32-022 ヴィオレ魔ゐ（紫／コスト2／Lv2コア4）
- 《神託》：`〔「魔界」/冥主/界渡/化神＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：3】Lv1・Lv2『自分のメインステップ』：ターンに1回、このネクサスのコア3個をボイドに置くことで、自分の手札にある紫のカード1枚を破棄できる。そうしたとき、自分はデッキから2枚ドローする。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "main"`, `oncePerTurn: true`, `cost: 3`）＋ `pay`（`optional: true`, `cost: discard` `from: "hand"`, `side: "own"`, `count: 1`, `pick: { color: "purple" }` → `then: draw` `count: 2`） | 動：メインステップで3コア支払い→手札の紫1枚破棄で2ドロー／不動：紫カードを破棄しない・アタックステップでは不可 |
| 2 | 【神域】Lv2『自分のアタックステップ』：自分のスピリットの「魔界」がアタックしたとき、相手のスピリット/アルティメットのコア1個をリザーブに置く。 | カードテキスト | 既存 `fieldEvent`（`event: "ownSpiritAttacked"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `subjectFilter: { nameIncludes: "魔界" }`）＋ `removeCores`（`side: "opponent"`, `from: ["spirit"]`, `to: "reserve"`, `target: "one"`, `count: 1`, `filter: { kinds: ["spirit", "ultimate"] }`） | 動：Lv2自アタックステップ中に「魔界」自スピリットがアタック→相手1体のコア1個をリザーブへ／不動：Lv1・名称不一致では不発 |

### BSC32-023 巽 キマリ（紫／コスト2／Lv2コア6）
- 《神託》：`〔魔影/光導/覇皇＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：3】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：ターンに1回、このネクサスのコア3個をボイドに置くことで、自分のトラッシュにあるバースト効果を持つスピリットカード1枚をセットする（ターン1回セット済みでも可）。 | カードテキスト／Q23663「はい、セットできます。」 | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`, `cost: 3`）＋ `setBurstFromHand`（`from: "trash"`, `pick: { cardType: "spirit", hasBurst: true }`） | 動：3コア支払い→トラッシュのバースト持ちスピリット1枚をセット（同ターン手セット済みでも可）／不動：バースト既にセット済み・同一ターン2回目は不可 |
| 2 | 【神域】Lv2『自分のターン』：系統：「覇皇」/「光導」を持つ自分のスピリットすべてに【呪滅撃】（【呪撃】とは別扱い）を与える。 | カードテキスト／Q23664「【呪滅撃】を持つスピリットが、BPを比べ破壊されるか、相手のスピリットなどの効果で破壊されたとき、相手のライフのコア1個をトラッシュに置き、このスピリットを回復状態で自分の「フィールド」に残す効果です。」／Q23665「いいえ、扱われません。」 | 既存 `grantKeyword`（`levels: [2]`, `keyword: "shinki"`, `phaseTurn: { turn: "own" }`, `target: "ownAll"`, `filter: { family: ["覇皇", "光導"] }`, `grant: "jumetsugeki"`） | 動：Lv2自ターン中に自覇皇/光導スピリットが相手により破壊→相手ライフ1点トラッシュ送り＋回復状態で残る／不動：相手ターン・Lv1・他系統は付与されない |

### BSC32-024 百瀬 華実（緑／コスト3／Lv2コア7）
- 《神託》：`〔殻虫/怪虫/爪鳥/戦騎/界渡/化神＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神域】Lv1・Lv2：相手によって自分のライフが減ったとき、ボイドからコア1個を自分のリザーブかこのネクサスに置ける（2個同時減少でも1個のみ）。 | カードテキスト／Q23666「いいえ、コアは1個しか置けません。1度に2個以上ライフが減っても「ライフが減ったとき」は1回と数えます。」 | 既存 `fieldEvent`（`event: "ownLifeLoss"`, `levels: [1, 2]`, `keyword: "shinki"`, `byOpponentOnly: true`, `optional: true`）＋ `chooseActionMode`（`placeCores(void -> reserve, 1)` または `placeGrandwalkerCores(void -> self, 1)`） | 動：相手により自ライフ減少→任意でリザーブまたは自身へ1コア追加（2点減でも1個）／不動：自傷ライフ減少では不発 |
| 2 | 【神技：7】Lv2 フラッシュ：このネクサスのコア7個をボイドに置くことで、相手のスピリットすべてを重疲労させる。その後、自分のスピリットすべてを回復させる（コア7個支払い後にLv1になった場合は「その後」以降を発揮しない）。 | カードテキスト／Q23667（重疲労に関して）／Q31073「発揮できません。「その後」以降の効果はコアをボイドに置いた後に発揮する効果のため、Lvが足りなくなったら発揮できません。」 | 既存 `grandwalkerSkill`（`levels: [2]`, `timing: "flash"`, `cost: 7`）＋ `sequence`（`heavyExhaust` `all: true`, `filter: { kinds: ["spirit"] }` → `if` `{ self: { minLevel: 2 } }` → `refresh` `all: true`） | 動：コア14個以上から7コア支払い→相手全重疲労＋Lv2維持で自全回復、コア7〜13個では全重疲労のみで回復不発／不動：コア6個以下では起動不可 |

### BSC32-025 日下 チヒロ（白／コスト2／Lv2コア4）
- 《神託》：`〔機人/覇皇/界渡/化神＆コスト3以上〕〔機獣＆ブレイヴ〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：1】Lv1・Lv2『相手のアタックステップ開始時』：このネクサスのコア1個をボイドに置くことで、相手のスピリット/アルティメット1体を指定し、このステップの最初に可能ならアタックさせる。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "step"`, `step: "attack"`, `turn: "opponent"`, `cost: 1`）＋ `mustAttackFirst`（`count: 1`, `filter: { kinds: ["spirit", "ultimate"] }`） | 動：相手アタックステップ開始時に1コア支払い→指定相手1体に強制先頭アタック／不動：自ターン・コア0個では不可 |
| 2 | 【神域】Lv2『自分のバースト発動後』：任意で自分のデッキを上から3枚オープンできる。その中のバースト効果を持つカード1枚をセットでき（ターン1回制限外）、系統：「機人」/「覇皇」を持つスピリットカード1枚を1コスト支払って召喚できる。残ったカードは破棄する。 | カードテキスト／Q23668「はい、セットできます。」／確定（Claude が効果文で確認）：セット→召喚→残り破棄の順に解決し、両条件を満たす1枚はどちらか一方のみ選べる | 既存 `fieldEvent`（`event: "ownBurstActivated"`, `levels: [2]`, `keyword: "shinki"`, `optional: true`）＋ `sequence`（`revealDeck` `count: 3` → **足りない部品 C-7** `setBurstFromHand` `from: "revealed"`, `optional: true` → `moveCards` `from: "revealed"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `optional: true`, `pick: { cardType: "spirit", family: ["機人", "覇皇"] }` → `moveCards` `from: "revealed"`, `dest: "trash"`, `all: true`） | 動：Lv2自バースト発動後に3枚オープン→バースト1枚セット＋機人/覇皇1枚を1コスト召喚＋残り破棄／不動：Lv1・相手バーストでは不発 |

### BSC32-026 明の明星のエリス（黄／コスト2／軽減：黄・究極／Lv2コア4）
- 《神託》：`〔天霊〕〔天霊/極竜/三龍神＆アルティメット〕`（召喚/煌臨での神託はターンに1回・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：1】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア1個をボイドに置くことで、このターンの間、相手のスピリット1体をBP-3000し、この効果でBP0になったスピリットを破壊する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 1`）＋ `sequence`（`bpMinus` `count: 1`, `amount: 3000`, `onlyRecordNewlyZero: true` → `destroy` `filter: { lastTarget: true, maxBp: 0 }`） | 動：1コア支払い→相手スピリット1体BP-3000→0で破壊／不動：コア0個・アルティメットは対象外 |
| 2 | 【神域】Lv2『自分のアタックステップ』：自分のアルティメットがアタックしたとき、自分の手札にある系統：「天霊」/「極竜」/「三龍神」を持つアルティメットカード1枚を、召喚条件を無視して軽減すべてを満たしたものとして召喚できる。 | カードテキスト | 既存 `fieldEvent`（`event: "ownSpiritAttacked"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `subjectFilter: { kinds: ["ultimate"] }`, `optional: true`）＋ `moveCards`（`from: "hand"`, `dest: "summon"`, `count: 1`, `ignoreSummonCondition: true`, `fullReduction: true`, `pick: { cardType: "ultimate", family: ["天霊", "極竜", "三龍神"] }`） | 動：Lv2自アルティメットアタック時に手札の指定系統アルティメットを召喚条件無視・全軽減召喚／不動：スピリットのアタック・Lv1では不発 |

### BSC32-027 ライラ・エイプリル（黄／コスト2／Lv2コア10）
- 《神託》：`〔歌鳥〕〔歌鳥＆アルティメット/ブレイヴ〕`（召喚/煌臨での神託はターンに1回・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：1】Lv1・Lv2 フラッシュ『自分のアタックステップ』：このネクサスのコア1個をボイドに置くことで、このバトルの間、系統：「歌鳥」を持つ自分のスピリット/アルティメット1体はLv2/Lv3の相手のスピリットからブロックされない。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `cost: 1`）＋ `timedEffect`（`duration: "thisBattle"`, `target: { side: "own", count: 1, filter: { kinds: ["spirit", "ultimate"], family: "歌鳥" } }`, `content: [{ type: "unblockable", byFilter: { kinds: ["spirit"], levels: [2, 3] } }]`） | 動：1コア支払い→自歌鳥1体がLv2/Lv3相手スピリットにブロックされない／不動：Lv1スピリットやアルティメットはブロック可能 |
| 2 | 【神域】Lv2：相手のフィールドのスピリット/アルティメットすべて（【重装甲：黄】等の耐性持ちは除く）は効果を発揮せず、“黄/コスト0/カード名：「ペンタン」/系統：「歌鳥・漂精」/<1>Lv1/BP1000/[黄]”のスピリットとして扱う（Lv2以上なし、合体条件外れブレイヴ分離・合体補正も含めコスト0/BP1000/黄1シンボル、スピリット/アルティメット召喚時・コスト3以上神託不発、ブレイヴ召喚時・合体可能、異魔神の疲労/アタック不可とテキスト記述は維持）。 | カードテキスト／Q23669「はい、その通りです。Lv2以上のLvはないものとして扱います。」／Q23670「コスト0で合体条件を満たさなくなるブレイヴは分離します。その上で、ブレイヴのコストや合体時BP+を含めて、コスト0でBP1000になります。」／Q23671「はい、その通りです。」／Q23672「はい、合体条件を満たしていれば合体できます。」／Q23673「いいえ、発揮しません。」／Q23674「はい、発揮します。」／Q23675「いいえ、置けません。」／Q23676「いいえ、効果を持っていたスピリットは効果の記述を持つスピリットのままです。【チーム名】や『このスピリットの召喚時』を持つ、バースト効果を持つなどの状態も変わりません。」／Q23677「いいえ、受けません。」／Q23678「いいえ、違います。変更されるのは、相手のフィールドのスピリットとアルティメットだけです。」／Q23679「いいえ、できません。」 | **足りない部品 C-8**（相手フィールドのスピリット/アルティメットすべてを常時効果無効＋「ペンタン」プロファイルへ上書きする継続効果） | 動：Lv2で相手フィールドのスピリット/アルティメットが効果無効の「ペンタン」Lv1 BP1000コスト0黄1シンボル扱い／不動：重装甲黄持ち・手札/トラッシュ・ブレイヴ召喚時は影響なし |

### BSC32-028 キキ・ベーレシア（黄／コスト2／Lv2コア3）
- 《神託》：`〔想獣/十冠/神皇〕〔異魔神ブレイヴ〕`（召喚/煌臨での神託はターンに1回・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：2】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア2個をボイドに置くことで、自分の手元の【アクセル】を持つスピリットカード1枚を軽減すべてを満たしたものとして召喚する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 2`）＋ `moveCards`（`from: "tegamoto"`, `dest: "summon"`, `count: 1`, `fullReduction: true`, `pick: { cardType: "spirit", hasKeyword: "accel" }`） | 動：2コア支払い→手元のアクセル持ちスピリット1枚を全軽減召喚／不動：手札のカードやアクセルなしは不可 |
| 2 | 【神域】Lv2『自分のアタックステップ』：系統：「想獣」を持つ自分のスピリットをブロックした相手のスピリットが、コスト3以下のときアタックしているスピリットを回復させ、コスト3以上のときボイドからコア1個を自分のライフに置く（コスト3なら両方発揮）。 | カードテキスト／Q23680「はい、両方とも発揮します。」 | 既存 `fieldEvent` 2本（ともに `event: "ownSpiritBlocked"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `subjectFilter: { family: "想獣" }`。1本目 `partnerFilter: { kinds: ["spirit"], cost: { max: 3 } }` → `refresh` `eventTargetOnly: true`、2本目 `partnerFilter: { kinds: ["spirit"], cost: { min: 3 } }` → `placeCores` `from: "void"`, `to: "life"`, `count: 1`） | 動：コスト2ブロックで回復のみ、コスト4でライフ+1のみ、コスト3で回復＋ライフ+1の両方発揮／不動：アルティメットのブロック・想獣以外は不発 |

### BSC32-029 キョーカ（青／コスト2／Lv2コア5）
- 《神託》：`〔獣頭/界渡/化神＆コスト3以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：1】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：ターンに1回、このネクサスのコア1個をボイドに置くことで、自分はデッキから1枚ドローし、その後手札1枚を破棄する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`, `cost: 1`）＋ `sequence`（`draw` `count: 1` → `discard` `from: "hand"`, `side: "own"`, `count: 1`） | 動：1コア支払い→1ドロー1ディスカード／不動：同一ターン2回目・コア0個では不可 |
| 2 | 【神域】Lv2『自分のアタックステップ』：系統：「獣頭」を持つ自分のスピリット/アルティメットがアタックしたとき、コスト1以下の相手のスピリット1体を破壊できる。相手のトラッシュにあるスピリットカード1枚につき、この効果で破壊するコストを+1する。 | カードテキスト | 既存 `fieldEvent`（`event: "ownSpiritAttacked"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `optional: true`, `subjectFilter: { kinds: ["spirit", "ultimate"], family: "獣頭" }`）＋ `destroy`（`count: 1`, `filter: { kinds: ["spirit"], cost: { max: 1 }, maxCostPer: { counter: ..., amount: 1 } }`）＋ **足りない部品 C-9**（`EffectCounter` に `{ opponentTrashCards: { cardType: "spirit" } }` 追加） | 動：相手トラッシュのスピリット3枚時にコスト4以下相手スピリット1体破壊／不動：アルティメット・Lv1・コスト超過相手は不可 |

### BSC32-030 群青 早雲（青／コスト2／Lv2コア6）
- 《神託》：`〔闘神/界渡/化神〕〔ネクサス〕`（召喚/煌臨/配置での神託はターンに1回・配置時神託は回数に含めない：Q23681「はい、1回だけ置けます。このネクサスを配置したときの《神託》は、神託条件の対象になるカードの召喚/煌臨/配置での《神託》には含まれません。」・既存 `oracle` `limit: { per: "turn", on: ["summonOrKourin", "deploy"] }`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：2】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：このネクサスのコア2個をボイドに置くことで、ブレイヴのコストを無視してコスト4以下の相手のスピリット/アルティメット1体を破壊できる。この効果で破壊したとき、このターンの間、系統：「闘神」を持つ自分のスピリット1体に青のシンボル1つを追加する。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `cost: 2`）＋ `sequence`（`destroy` `count: 1`, `optional: true`, `filter: { kinds: ["spirit", "ultimate"], cost: { max: 4 }, ignoreBraveCost: true }` → `if` `{ count: "lastDestroyed", atLeast: 1 }` → `timedEffect` `duration: "thisTurn"`, `target: { side: "own", count: 1, filter: { family: "闘神" } }`, `content: [{ type: "addSymbol", color: "blue", count: 1 }]`） | 動：2コア支払い→合体コスト無視で本体コスト4以下相手1体破壊→自闘神1体に青シンボル+1／不動：破壊しなかった・耐性で不発時はシンボル追加なし |
| 2 | 【神域】Lv2『自分のアタックステップ』：系統：「闘神」を持つ自分のスピリットのアタックによって相手のライフを減らしたとき、相手のデッキを上から7枚破棄する（2個同時減少でも7枚のみ）。 | カードテキスト／Q23682「いいえ、7枚しか破棄できません。1度に2個以上ライフが減っても「ライフを減らしたとき」は1回と数えます。」 | 既存 `fieldEvent`（`event: "opponentLifeDamagedByOwnAttack"`, `levels: [2]`, `keyword: "shinki"`, `phaseTurn: { phase: "attack", turn: "own" }`, `subjectFilter: { family: "闘神" }`）＋ `discard`（`from: "deck"`, `side: "opponent"`, `count: 7`） | 動：Lv2自闘神アタックで相手ライフ減少→相手デッキ上7枚破棄（2点同時でも7枚）／不動：Lv1・闘神以外・効果ダメージでは不発 |

---

## BSC32-037 転校生（マジック／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | フラッシュ：自分のデッキを上から4枚オープンし、その中の系統：「ウル」を持つ創界神ネクサスカード1枚をコストを支払わずに配置する。この効果で配置したとき、このターンの間、自分のスピリット/アルティメット2体をBP+5000する。残ったカードは好きな順番でデッキの下に戻す。 | カードテキスト | 既存 `magicFlash` ＋ `sequence`（`revealDeck` `count: 4` → `moveCards` `from: "revealed"`, `dest: "placeNexus"`, `pay: "free"`, `count: 1`, `pick: { cardType: "nexus", nexusKind: "grandwalker", family: "ウル" }` → `if` `{ count: "lastMoved", atLeast: 1 }` → `timedEffect` `duration: "thisTurn"`, `target: { side: "own", count: 2, filter: { kinds: ["spirit", "ultimate"] } }`, `content: [{ type: "bpBuff", amount: 5000 }]` → `moveCards` `from: "revealed"`, `dest: "deckBottom"`, `all: true`, `chooseOrder: true`） | 動：4枚オープン→「ウル」創界神1枚無償配置→自2体BP+5000→残り任意順デッキ下／不動：該当なし時はBP+なし、4枚すべてデッキ下 |

## BSC32-040 俺たちのキセキ（マジック／赤・紫・緑・白・黄・青／コスト10）

※6色（Q26209「赤/紫/緑/白/黄/青のマジックです。」／Q26210「はい、手札やトラッシュにあるときも6色のカードになります。」）。

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 使用制限：このカードは本来のコスト（10）を支払わなければ使えず（代替コスト・ソウルコア1個使用等も不可）、『自分のアタックステップ』でしか使えない。 | カードテキスト／Q26212「いいえ、使用できません。」 | **足りない部品 F47-35**（マジックの使用制限：本来のコスト支払い必須＋自アタックステップ限定） | 動：自アタックステップで本来の10コスト支払い時のみ使用可／不動：メインステップ・相手ターン・代替コスト/コスト軽減適用は不可 |
| 2 | フラッシュ：系統：「ウル」を持つLv2の自分の創界神ネクサスが10種類以上（カード名が異なるものが10以上）あるとき、相手のライフのコア10個を相手のリザーブに置く。 | カードテキスト／Q26211「はい、その通りです。」 | 既存 `magicFlash` ＋ `if`（`count: ..., atLeast: 10` → `lifeCrush` `count: 10`, `dest: "reserve"`）＋ **足りない部品 C-10**（`EffectCounter` に条件付き創界神ネクサス種類数カウンタ `distinctNameGrandwalkers` 追加） | 動：Lv2「ウル」自創界神10種類以上で相手ライフ10点リザーブへ／不動：同名込みで10枚でも9種類以下・Lv1混在で9種類以下は不発 |

---

# BSC33（41枚）

## BSC33-001 ［冬の装い］エマ・ジーン（スピリット／黄／コスト3／【シャイニーハーツ/プリティアニマルズ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『自分のターン』：カード名に「冬の装い」を含む自分のスピリットが召喚されたとき（このスピリット自身の召喚時は除く）、自分はデッキから1枚ドローする（重複しない）。 | カードテキスト／Q12244「いいえ、発揮しません。」 | 既存 `fieldEvent`（`event: "ownSpiritSummoned"`, `levels: [1, 2, 3]`, `phaseTurn: { turn: "own" }`, `excludeSelf: true`, `uniqueByName: true`, `subjectFilter: { nameIncludes: "冬の装い" }`）＋ `draw`（`count: 1`） | 動：場にいる状態で別の「冬の装い」自スピリット召喚→1ドロー／不動：自身の召喚時・相手ターン・2枚目の重複ドローは不発 |
| 2 | Lv2・Lv3 フラッシュ『お互いのアタックステップ』：自分の黄1色の創界神ネクサスのコア1個をボイドに置くことで、このターンの間、【シャイニーハーツ】か【プリティアニマルズ】を持つ自分のスピリット1体をBP+5000する。 | カードテキスト | 既存 `activated`（`timing: "flash"`, `levels: [2, 3]`, `phaseTurn: { phase: "attack", turn: "both" }`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 1`, `to: "void"`, `pick: { singleColor: "yellow" }` → `then: timedEffect` `duration: "thisTurn"`, `target: { side: "own", count: 1, filter: { team: ["シャイニーハーツ", "プリティアニマルズ"] } }`, `content: [{ type: "bpBuff", amount: 5000 }]`） | 動：Lv2以上フラッシュで黄1色自創界神1コア支払い→該当チーム自スピリット1体BP+5000／不動：Lv1・コア0・対象チーム外は不可 |

## BSC33-003 ［冬の装い］バンリ・ゼル（スピリット／黄／コスト6／【シャイニーハーツ/百華繚乱】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『自分のアタックステップ』：【シャイニーハーツ】を持つ自分のスピリットがアタックしたとき、任意で自分のデッキを上から1枚オープンできる。そのカードがカード名に「冬の装い」を含むとき、アタックしている自分のスピリットを回復させる。オープンしたカードは破棄する。 | カードテキスト | 既存 `fieldEvent`（`event: "ownSpiritAttacked"`, `levels: [1, 2, 3]`, `phaseTurn: { phase: "attack", turn: "own" }`, `optional: true`, `subjectFilter: { team: "シャイニーハーツ" }`）＋ `sequence`（`revealDeck` `count: 1` → `if` `{ revealedMatches: { nameIncludes: "冬の装い" } }` → `refresh` `eventTargetOnly: true` → `moveCards` `from: "revealed"`, `dest: "trash"`, `all: true`） | 動：シャイニーハーツアタック時に1枚オープン→「冬の装い」ならアタック中スピリット回復し破棄／不動：別名称なら回復せず破棄のみ |
| 2 | Lv2・Lv3『自分のバースト発動後』：ボイドからコア1個を自分の黄1色の創界神ネクサスに置く。 | カードテキスト | 既存 `fieldEvent`（`event: "ownBurstActivated"`, `levels: [2, 3]`）＋ `placeGrandwalkerCores`（`from: "void"`, `count: 1`, `pick: { singleColor: "yellow" }`） | 動：Lv2以上自バースト発動後に黄1色自創界神へ1コア追加／不動：Lv1・相手バースト・多色創界神は不可 |

## BSC33-005 ［冬の装い］センリ・タイガ（スピリット／黄／コスト7／【シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『自分のアタックステップ』：カード名に「冬の装い」を含む自分のスピリットがアタックしたとき、そのスピリットのBP以下の相手のスピリット1体をデッキの下に戻す。 | カードテキスト | 既存 `fieldEvent`（`event: "ownSpiritAttacked"`, `levels: [1, 2, 3]`, `phaseTurn: { phase: "attack", turn: "own" }`, `subjectFilter: { nameIncludes: "冬の装い" }`）＋ `return`（`to: "deckBottom"`, `count: 1`, `filter: { kinds: ["spirit"], maxBpFromEventTarget: true }`） | 動：「冬の装い」アタック時にそのBP以下の相手スピリット1体をデッキ下戻し／不動：BP超過の相手・アルティメットは不可 |
| 2 | Lv2・Lv3：カード名に「プロデューサー」を含む自分の創界神ネクサスがある間、このスピリットはBP+5000され、相手のスピリットの効果を受けない。 | カードテキスト | 既存 `bpMod`（`levels: [2, 3]`, `amount: 5000`, `condition: { grandwalkers: { nameIncludes: "プロデューサー" } }`）＋ `immunityGrant`（`levels: [2, 3]`, `target: "self"`, `against: { cardTypes: ["spirit"] }`, `condition: { grandwalkers: { nameIncludes: "プロデューサー" } }`） | 動：Lv2以上かつ「プロデューサー」自創界神ありでBP+5000＋相手スピリット耐性／不動：創界神不在・Lv1・マジック効果は防げない |

## BSC33-006 ［冬の装い］グリーフィア・ダルク（スピリット／黄／コスト8／【シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：任意で自分のトラッシュの[ソウルコア]以外のコア2個を自分の黄1色の創界神ネクサス1つに置ける。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2, 3]`, `optional: true`）＋ `placeGrandwalkerCores`（`from: "ownTrash"`, `excludeSoulCore: true`, `count: 2`, `pick: { singleColor: "yellow" }`） | 動：召喚時に自トラッシュの通常コア2個を黄1色自創界神1つへ移動／不動：ソウルコアのみ・黄1色創界神不在時は不発 |
| 2 | Lv2・Lv3『自分のアタックステップ』：カード名に「冬の装い」を含む自分のスピリットがアタックしたとき、自分はデッキから1枚ドローする。さらに、自分の黄1色の創界神ネクサスがあるとき、ターンに1回、アタックしている自分のスピリットを回復させる。 | カードテキスト | 既存 `fieldEvent`（`event: "ownSpiritAttacked"`, `levels: [2, 3]`, `phaseTurn: { phase: "attack", turn: "own" }`, `subjectFilter: { nameIncludes: "冬の装い" }`）＋ `sequence`（`draw` `count: 1` → `if` `{ grandwalkers: { singleColor: "yellow" } }` → `refresh` `eventTargetOnly: true`, `oncePerTurn: true`） | 動：Lv2以上「冬の装い」アタックごとに1ドロー＋黄1色創界神ありでターン1回アタック中スピリット回復／不動：創界神不在時は回復しない、2回目アタックはドローのみ |

## BSC33-008 ［冬の装い］フォンニーナ（スピリット／黄／コスト3／【アブソリューツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『このスピリットの召喚時』：任意で自分のデッキを上から3枚オープンできる。その中のカード名：「プロデューサーリリ」1枚か、【アブソリューツ】を持つカード1枚を手札に加える。残ったカードはデッキの上に戻す。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2]`, `optional: true`）＋ `sequence`（`revealDeck` `count: 3` → `moveCards` `from: "revealed"`, `dest: "hand"`, `count: 1`, `pick: { anyOf: [{ name: "プロデューサーリリ" }, { team: "アブソリューツ" }] }` → `moveCards` `from: "revealed"`, `dest: "deckTop"`, `all: true`） | 動：召喚時に3枚オープン→プロデューサーリリかアブソリューツ1枚回収・残りデッキ上／不動：該当なし時は3枚すべてデッキ上 |
| 2 | Lv2『このスピリットのアタック時』：ターンに1回、自分の黄1色の創界神ネクサスのコア2個をボイドに置くことで、このスピリットは回復する。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2]`, `oncePerTurn: true`, `optional: true`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 2`, `to: "void"`, `pick: { singleColor: "yellow" }` → `then: refresh` `target: "self"`） | 動：Lv2アタック時に黄1色自創界神2コア支払い→自身回復／不動：Lv1・同一ターン2回目・コア1個以下では不可 |

## BSC33-011 ［要塞王子？］オージェリア・ディーン（スピリット／黄／コスト6／【アブソリューツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：相手の手札3枚につき、自分はデッキから1枚ドローする。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2, 3]`）＋ `draw`（`countCounter: "opponentHand"`, `divBy: 3`） | 動：相手手札6枚で2ドロー・5枚で1ドロー／不動：相手手札2枚以下で0ドロー |
| 2 | Lv2・Lv3『自分のアタックステップ開始時』：お互いの創界神ネクサス1つにつき、【アブソリューツ】を持つ自分のスピリット1体を指定し、このターンの間ブロックされない。 | カードテキスト | 既存 `step`（`step: "attack"`, `turn: "own"`, `levels: [2, 3]`）＋ `timedEffect`（`duration: "thisTurn"`, `target: { side: "own", countCounter: { grandwalkers: { side: "both" } }, filter: { team: "アブソリューツ" } }`, `content: [{ type: "unblockable" }]`） | 動：お互いの創界神合計2つ時に自アブソリューツ2体にターン中アンブロ付与／不動：創界神0つ・Lv1では不発 |

## BSC33-013 ［雷轟姫］ヴァレリー・ヴァース（スピリット／黄／コスト8／【アブソリューツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：相手のスピリット1体を手札に戻す。この効果で戻したスピリットのコア2個は、リザーブではなくトラッシュに置かれる。 | カードテキスト／確定（Claude が効果文で確認）：コアが3個以上（ソウルコア含む）乗っていた場合、トラッシュに置く2個は戻されたスピリットの持ち主（相手）が選ぶと読む | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2, 3]`）＋ `return`（`to: "hand"`, `count: 1`, `filter: { kinds: ["spirit"] }`）＋ **足りない部品 C-11**（`coresToTrash: 2` 個数指定） | 動：召喚時に相手スピリット1体バウンス→乗っていたコア最大2個をトラッシュ（3個以上なら残りはリザーブ）／不動：耐性で戻らない場合はコア移動なし |
| 2 | Lv2・Lv3『このスピリットのアタック時』：カード名に「プロデューサー」を含む自分の創界神ネクサスのコア2個をボイドに置くことで、次の相手のリフレッシュステップで相手はトラッシュのコア2個をリザーブに戻せない（カード効果やそれ以降のリフレッシュステップでは戻せ、発生源が場を離れても有効）。 | カードテキスト／Q12259「いいえ、次の『相手のリフレッシュステップ』でリザーブに戻せないだけで、カードの効果や、それ以降の『相手のリフレッシュステップ』ではリザーブに戻せます 。」／Q12260「いいえ、このスピリットがフィールドから離れても、次の『相手のリフレッシュステップ』でリザーブに戻せません。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`, `optional: true`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 2`, `to: "void"`, `pick: { nameIncludes: "プロデューサー" }`）＋ **足りない部品 C-12**（`timedEffect` `duration: "nextOpponentRefreshStep"`, `content: [{ type: "trashCoreReturnMinus", amount: 2 }]`） | 動：Lv2以上アタック時に2コア支払い→次の相手リフレッシュでトラッシュコアが2個残る（自身退場後も維持）／不動：Lv1・その次の相手ターンは通常通り回収 |

## BSC33-015 ［学園の四魔女～冬の装い～］マグノリリア・マイザー（スピリット／黄／コスト3／【トワイライトゴシック】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【バースト：自分のライフ減少後】：相手のスピリットのコア2個をリザーブに置く。この効果発揮後、このカードをコストを支払わずに召喚する。 | カードテキスト／Q12262（バースト編） | 既存 `burst`（`trigger: "ownLifeLoss"`, `summonAfter: true`）＋ `removeCores`（`side: "opponent"`, `from: ["spirit"]`, `to: "reserve"`, `target: "spread"`, `count: 2`） | 動：自ライフ減少後にバースト発動→相手スピリットから2コアリザーブ送り→無償召喚／不動：相手ライフ減少では不発 |
| 2 | Lv2・Lv3『このスピリットのアタック時』：自分はデッキから1枚ドローする。その後、自分の黄1色の創界神ネクサスがあるとき、自分の手札にあるカード名に「四魔女」を含むスピリットカード1枚をコストを支払って召喚できる。 | カードテキスト／Q12263「はい、その通りです。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`）＋ `sequence`（`draw` `count: 1` → `if` `{ grandwalkers: { singleColor: "yellow" } }` → `moveCards` `from: "hand"`, `dest: "summon"`, `pay: "normal"`, `count: 1`, `optional: true`, `pick: { cardType: "spirit", nameIncludes: "四魔女" }`） | 動：Lv2以上アタック時に1ドロー＋黄1色創界神ありで手札の「四魔女」1枚を通常コスト支払い召喚／不動：創界神不在・コスト不足時は召喚不可 |

## BSC33-016 ［冬の装い］ムドゥーニャ（スピリット／黄／コスト3／【トワイライトゴシック】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『このスピリットの召喚時』：任意で自分のデッキを上から3枚オープンできる。その中のカード名：「プロデューサーリリ」1枚か、【トワイライトゴシック】を持つカード1枚を手札に加える。残ったカードはデッキの上に戻す。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2]`, `optional: true`）＋ `sequence`（`BSC33-008` #1 同形、`team: "トワイライトゴシック"`） | 動：召喚時に3枚オープン→プロデューサーリリかトワイライトゴシック1枚回収・残りデッキ上／不動：該当なし時は3枚すべてデッキ上 |
| 2 | Lv2『相手によるこのスピリットの破壊時』：自分の黄1色の創界神ネクサスのコア1個をボイドに置くことで、相手のスピリットのコア1個をボイドに置く（ソウルコアは置けない）。 | カードテキスト／Q12264「いいえ、置けません。」 | 既存 `triggered` `trigger: "onDestroy"`（`levels: [2]`, `condition: { selfDestroyedByOpponent: true }`, `optional: true`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 1`, `to: "void"`, `pick: { singleColor: "yellow" }` → `then: removeCores` `side: "opponent"`, `from: ["spirit"]`, `to: "void"`, `target: "one"`, `count: 1`） | 動：Lv2相手破壊時に黄1色創界神1コア支払い→相手スピリットの通常コア1個をボイド送り／不動：ソウルコアしか乗っていない相手・Lv1・自壊では不発 |

## BSC33-018 ［冬の装い］ネイ・ランテイル（スピリット／黄／コスト7／【トワイライトゴシック】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』：相手のスピリット1体をデッキの下に戻す。さらに、ターンに1回、このスピリットは回復する。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2, 3]`）＋ `sequence`（`return` `to: "deckBottom"`, `count: 1`, `filter: { kinds: ["spirit"] }` → `refresh` `target: "self"`, `oncePerTurn: true`） | 動：アタック時に相手スピリット1体デッキ下戻し＋ターン1回自身回復／不動：同一ターン2回目アタック時はデッキ下戻しのみ |
| 2 | Lv2・Lv3 フラッシュ『自分のアタックステップ』：カード名に「プロデューサー」を含む自分の創界神ネクサスのコア1個をボイドに置くことで、このターンの間、【トワイライトゴシック】を持つ自分のスピリット1体はブロックされない。 | カードテキスト | 既存 `activated`（`timing: "flash"`, `levels: [2, 3]`, `phaseTurn: { phase: "attack", turn: "own" }`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 1`, `to: "void"`, `pick: { nameIncludes: "プロデューサー" }` → `then: timedEffect` `duration: "thisTurn"`, `target: { side: "own", count: 1, filter: { team: "トワイライトゴシック" } }`, `content: [{ type: "unblockable" }]`） | 動：Lv2以上自アタックステップで1コア支払い→トワイライトゴシック1体にターン中アンブロ付与／不動：相手アタックステップ・Lv1では不可 |

## BSC33-023 ［冬の装い］ダイヤ・ルーン（スピリット／黄／コスト3／【プリティアニマルズ/トワイライトゴシック】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『自分のメインステップ』：自分がカード名に「冬の装い」を含むスピリットカードを召喚するとき、このスピリットに黄のシンボル1つを追加する。 | カードテキスト | 既存 `symbolWhenSummoning`（`levels: [1, 2]`, `phaseTurn: { phase: "main", turn: "own" }`, `pick: { cardType: "spirit", nameIncludes: "冬の装い" }`, `add: ["yellow"]`） | 動：自メインステップで「冬の装い」召喚時に黄シンボル2つ分で軽減／不動：アタックステップや別名称カード召喚時は1シンボル |
| 2 | Lv2『このスピリットのアタック時』：自分はデッキから1枚ドローする。その後、自分の手札にある【プリティアニマルズ】を持つコスト4以下のスピリットカード1枚を1コスト支払って召喚できる。この効果で《神託》は発揮されない。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2]`）＋ `sequence`（`draw` `count: 1` → `moveCards` `from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `optional: true`, `skipOracle: true`, `pick: { cardType: "spirit", team: "プリティアニマルズ", cost: { max: 4 } }`） | 動：Lv2アタック時に1ドロー→手札のコスト4以下プリティアニマルズ1枚を1コスト召喚（神託不発）／不動：コスト5以上・Lv1では不発 |

## BSC33-024 ［冬の装い］ムゥ（スピリット／黄／コスト3／【プリティアニマルズ/アブソリューツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：任意で自分のデッキを上から3枚オープンできる。その中のカード名：「プロデューサーリリ」1枚か、【プリティアニマルズ】を持つカード1枚を手札に加える。残ったカードはデッキの上に戻す。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2, 3]`, `optional: true`）＋ `sequence`（`BSC33-008` #1 同形、`team: "プリティアニマルズ"`） | 動：召喚時に3枚オープン→プロデューサーリリかプリティアニマルズ1枚回収・残りデッキ上／不動：該当なし時は3枚すべてデッキ上 |
| 2 | Lv3『このスピリットのアタック時』：自分はデッキから1枚ドローする。さらに、任意で自分の黄1色の創界神ネクサスのコア1個をトラッシュに置ける。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [3]`）＋ `sequence`（`draw` `count: 1` → `takeGrandwalkerCores` `count: 1`, `to: "ownTrash"`, `optional: true`, `pick: { singleColor: "yellow" }`） | 動：Lv3アタック時に1ドロー＋任意で黄1色自創界神のコア1個を自トラッシュへ／不動：Lv2以下では不発 |

## BSC33-025 ［冬の装い］ローリア・シープス（スピリット／黄／コスト4／【プリティアニマルズ/シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3：【プリティアニマルズ】を持つ自分のスピリット1体につき、このスピリットをBP+2000する。 | カードテキスト | 既存 `bpMod`（`levels: [1, 2, 3]`, `per: { counter: { ownSpirits: { team: "プリティアニマルズ" } }, amount: 2000 }`） | 動：自プリティアニマルズ3体（自身含む）でBP+6000／不動：他チームは数えない |
| 2 | Lv2・Lv3『相手のターン』：カード名に「プロデューサー」を含む自分の創界神ネクサスがある間、このスピリットは相手の効果を受けない。 | カードテキスト | 既存 `immunityGrant`（`levels: [2, 3]`, `phaseTurn: { turn: "opponent" }`, `target: "self"`, `condition: { grandwalkers: { nameIncludes: "プロデューサー" } }`） | 動：Lv2以上相手ターンに「プロデューサー」自創界神ありで完全耐性／不動：自ターン・創界神不在・Lv1では耐性なし |

## BSC33-026 ［冬の装い］リオル・ティーダ（スピリット／黄／コスト5／【プリティアニマルズ/シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2【フレンド：プリティアニマルズ】『このスピリットのアタック時』：任意で自分のデッキを上から1枚オープンできる。そのカードが【プリティアニマルズ】を持つとき、コストを支払わずに疲労状態で召喚できる（自分の創界神ネクサスがあるとき回復状態で召喚できる）。残ったカードは破棄する。 | カードテキスト／Q12268（【フレンド】編） | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2]`, `keyword: "friend"`, `optional: true`）＋ `sequence`（`revealDeck` `count: 1`, `keyword: "friend"` → `if` `{ grandwalkers: { side: "own" } }` `then: moveCards(from: "revealed", dest: "summon", pay: "free", optional: true, pick: { team: "プリティアニマルズ" })` `else: moveCards(..., exhausted: true)` → `moveCards` `from: "revealed"`, `dest: "trash"`, `all: true`） | 動：アタック時に1枚オープン→プリティアニマルズなら創界神ありで回復・なしで疲労無償召喚、外れは破棄／不動：召喚不可時は破棄 |
| 2 | Lv2『このスピリットのアタック時』：このスピリットをBP+5000する（このターンの間）。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2]`）＋ `timedEffect`（`duration: "thisTurn"`, `target: "self"`, `content: [{ type: "bpBuff", amount: 5000 }]`） | 動：Lv2アタック時に自身BP+5000／不動：Lv1では不発 |

## BSC33-028 ［冬の装い］フォーミュリア・エグゼシータ（スピリット／黄／コスト3／【ダブルビビッド/シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック/ブロック時』：自分はデッキから1枚ドローする。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`・`onBlock`（`levels: [1, 2, 3]`）＋ `draw`（`count: 1`） | 動：アタック時・ブロック時にそれぞれ1ドロー／不動：特になし |
| 2 | Lv2・Lv3 フラッシュ『お互いのアタックステップ』：ターンに1回、自分の黄1色の創界神ネクサスのコア1個をボイドに置くことで、自分の手札にある【ダブルビビッド】を持つスピリットカード1枚を1コスト支払って召喚する。 | カードテキスト | 既存 `activated`（`timing: "flash"`, `levels: [2, 3]`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 1`, `to: "void"`, `pick: { singleColor: "yellow" }` → `then: moveCards` `from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `pick: { cardType: "spirit", team: "ダブルビビッド" }`） | 動：Lv2以上フラッシュで1コア支払い→手札のダブルビビッド1枚を1コスト召喚／不動：Lv1・同一ターン2回目・コスト不足時は不可 |

## BSC33-031 ［学園制服］ネガズボッ子（スピリット／黄／コスト1／【グランシエスタ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『このスピリットのアタック時』：任意でこのスピリットを手札に戻すことで、自分の手札の系統：「制服」を持たない「ネガズボッ子」1枚をコストを支払わずに召喚する（アタック中スピリット不在のままバトル継続）。 | カードテキスト／Q12271「いいえ、違います。アタックしているスピリットがいない状況で、フラッシュタイミングなど、一連のバトルを解決します。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2]`, `optional: true`）＋ `pay`（`cost: return` `target: "self"`, `to: "hand"` → `then: moveCards` `from: "hand"`, `dest: "summon"`, `pay: "free"`, `count: 1`, `pick: { cardType: "spirit", nameIncludes: "ネガズボッ子", excludeFamily: "制服" }`） | 動：アタック時に自身を手札へ戻し手札の非制服「ネガズボッ子」1枚を無償召喚（アタック中不在でバトル継続）／不動：対象不在時は不可 |
| 2 | Lv1・Lv2『相手によるこのスピリットの破壊時』：任意で自分のデッキを上から3枚オープンできる。その中のカード名に「プロデューサー」を含む創界神ネクサスカード1枚を手札に加える。残ったカードは好きな順番でデッキの下に戻す。 | カードテキスト | 既存 `triggered` `trigger: "onDestroy"`（`levels: [1, 2]`, `condition: { selfDestroyedByOpponent: true }`, `optional: true`）＋ `sequence`（`revealDeck` `count: 3` → `moveCards` `from: "revealed"`, `dest: "hand"`, `count: 1`, `pick: { cardType: "nexus", nexusKind: "grandwalker", nameIncludes: "プロデューサー" }` → `moveCards` `from: "revealed"`, `dest: "deckBottom"`, `all: true`, `chooseOrder: true`） | 動：相手破壊時に3枚オープン→「プロデューサー」創界神1枚回収・残り任意順デッキ下／不動：自壊では不発 |

## BSC33-032 ［探してアルテミス］ネガズボッ子（スピリット／黄／コスト3／【グランシエスタ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『このスピリットの召喚時』：任意で自分のデッキを上から6枚オープンできる。その中の創界神ネクサスカードの「プロデューサー」1枚を手札に加える。残ったカードはデッキの下に戻す。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2]`, `optional: true`）＋ `sequence`（`revealDeck` `count: 6` → `moveCards` `from: "revealed"`, `dest: "hand"`, `count: 1`, `pick: { cardType: "nexus", nexusKind: "grandwalker", nameIncludes: "プロデューサー" }` → `moveCards` `from: "revealed"`, `dest: "deckBottom"`, `all: true`） | 動：召喚時に6枚オープン→「プロデューサー」創界神1枚回収・残りデッキ下／不動：該当なし時は6枚すべてデッキ下 |
| 2 | Lv2『相手のアタックステップ』：【グランシエスタ】を持つ自分のスピリットすべてをBP+2000する。 | カードテキスト | 既存 `bpMod`（`levels: [2]`, `phaseTurn: { phase: "attack", turn: "opponent" }`, `target: "ownAll"`, `filter: { team: "グランシエスタ" }`, `amount: 2000`） | 動：Lv2相手アタックステップに自グランシエスタすべてBP+2000／不動：自ターン・Lv1では上昇なし |

## BSC33-034 ［子フィンクスアイドル］コフィーナ（スピリット／黄／コスト2／【グランシエスタ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』：任意で自分の手札にある系統：「詩姫」/「想獣」を持つスピリットカード1枚を召喚できる（通常コスト支払い）。そうしたとき、自分のフィールドに黄/神シンボルしかなければ（究極・無色等があれば不可）、自分はデッキから1枚ドローする。 | カードテキスト／Q12273「いいえ、ドローできません。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2, 3]`, `optional: true`）＋ `pay`（`costOnly: true`, `cost: moveCards` `from: "hand"`, `dest: "summon"`, `pay: "normal"`, `count: 1`, `pick: { cardType: "spirit", family: ["詩姫", "想獣"] }` → `then: if` `{ ownFieldSymbolsOnly: ["yellow", "god"] }` → `draw` `count: 1`） | 動：アタック時に手札の詩姫/想獣を召喚＋自場が黄/神シンボルのみで1ドロー／不動：他色/究極/無色シンボルありではドロー不発 |
| 2 | Lv1・Lv2・Lv3『自分のターン』：自分は、このスピリットのコアを0個にできない（相手の効果では0個になる）。 | カードテキスト／Q12274「はい、その通りです。ただし、相手の効果で0個にはなります。」 | 既存 `coreFloorByCost`（`levels: [1, 2, 3]`, `phaseTurn: { turn: "own" }`, `selfOnly: true`, `byOwnerOnly: true`, `floor: 1`） | 動：自ターンに自身の移動・支払い・自効果で最後の1コアを動かせない／不動：相手ターンや相手効果によるコア除去では消滅する |
| 3 | Lv1・Lv2・Lv3：相手のスピリット/アルティメットすべてをBP-1000する（BP0になっても破壊されず、後続のBP-で0時破壊も誘発しない）。 | カードテキスト／Q12275「いいえ、破壊されません。また、この効果でBP0になったスピリット/アルティメットは、その後で他のBP-の効果を受けても、BP0になったときの効果は発揮しません。」 | 既存 `bpMod`（`levels: [1, 2, 3]`, `target: "opponentAll"`, `filter: { kinds: ["spirit", "ultimate"] }`, `amount: -1000`） | 動：常時相手スピリット/アルティメットすべてBP-1000（0になっても破壊しない）／不動：特になし |

## BSC33-035 ［学園制服］ケリュネ・ライトニング（スピリット／黄／コスト3／【グランシエスタ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『このスピリットの召喚時』：任意でこのスピリットを疲労させることで、次の自分のスタートステップまで、【グランシエスタ】を持つコスト5以下の自分のスピリットすべては相手の効果を受けない（疲労状態召喚時は疲労させられないため不発）。 | カードテキスト／Q12276「いいえ、発揮されません。疲労状態で召喚する効果ですので、このスピリットを疲労させたことにはなりません。」 | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2]`, `optional: true`）＋ `pay`（`cost: exhaust` `target: "self"` → `then: timedEffect` `duration: "nextOwnStart"`, `target: { side: "own", all: true, filter: { team: "グランシエスタ", cost: { max: 5 } } }`, `content: [{ type: "immune" }]`） | 動：召喚時に自身疲労→次の自スタートまでコスト5以下自グランシエスタすべて完全耐性／不動：疲労状態召喚時やコスト6以上は対象外 |
| 2 | Lv1・Lv2【グランステージ】『このスピリットのアタック時』：任意でこのスピリットを手札に戻すことで、自分の手札の系統：「神衣装」を持つ「ケリュネ・ライトニング」1枚を1コスト支払って召喚する（アタック中スピリット不在のままバトル継続）。 | カードテキスト／Q12277「このスピリットを手札に戻し、自分の手札にある系統：「神衣装」を持つ指定されたカードを、1コスト支払うことで召喚できる効果です。」／Q12278「いいえ、違います。アタックしているスピリットがいない状況で、フラッシュタイミングなど、一連のバトルを解決します。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2]`, `optional: true`）＋ `pay`（`cost: return` `target: "self"`, `to: "hand"` → `then: moveCards` `from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `pick: { cardType: "spirit", family: "神衣装", nameIncludes: "ケリュネ・ライトニング" }`）＋ **足りない部品 C-13**（キーワード `grandstage` 登録） | 動：アタック時に自身手札戻し→手札の神衣装「ケリュネ・ライトニング」1枚を1コスト召喚／不動：対象不在・コスト不足時は不可 |

## BSC33-036 ［神聖少女］ケリュネ・ライトニング（スピリット／黄／コスト6／【グランシエスタ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『相手によるこのスピリットの破壊時』：自分の黄1色の創界神ネクサスのコア1個をボイドに置くことで、このスピリットは回復状態でフィールドに残る。そうしたとき、任意で自分の手札にある【グランシエスタ】を持つコスト5以下のスピリットカード1枚を1コスト支払って召喚できる。この効果で《神託》は発揮されない。 | カードテキスト | 既存 `reviveOnDestroy`（`levels: [1, 2, 3]`, `scope: "self"`, `when: { byOpponent: true }`, `cost: { action: { type: "takeGrandwalkerCores", count: 1, to: "void", pick: { singleColor: "yellow" } } }`, `revived: { state: "refreshed" }`, `then: moveCards` `from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `optional: true`, `skipOracle: true`, `pick: { cardType: "spirit", team: "グランシエスタ", cost: { max: 5 } }`） | 動：相手破壊時に黄1色創界神1コア支払い→回復状態で残る→任意で手札のコスト5以下グランシエスタを1コスト召喚（神託不発）／不動：自壊・コア不足時は不発 |
| 2 | Lv2・Lv3『このスピリットのアタック時』：ターンに1回、このスピリットは回復する。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`, `oncePerTurn: true`）＋ `refresh`（`target: "self"`） | 動：Lv2以上アタック時にターン1回自身回復／不動：Lv1・同一ターン2回目では不発 |

## BSC33-038 ［学園制服］リュキア・オース（スピリット／黄／コスト4／【グランシエスタ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：ボイドからコア1個を、コア3個以下の自分の創界神ネクサスに置く。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2, 3]`）＋ `placeGrandwalkerCores`（`from: "void"`, `count: 1`, `pick: { maxCores: 3 }`） | 動：召喚時にコア3個以下の自創界神へ1コア追加／不動：コア4個以上の創界神しか無いときは不発 |
| 2 | Lv1・Lv2・Lv3【グランステージ】『このスピリットのアタック時』：任意でこのスピリットを手札に戻すことで、自分の手札の系統：「神衣装」を持つ「リュキア・オース」1枚を1コスト支払って召喚する。 | カードテキスト／Q12280「このスピリットを手札に戻し、自分の手札にある系統：「神衣装」を持つ指定されたカードを、1コスト支払うことで召喚できる効果です。」／Q12281「いいえ、違います。アタックしているスピリットがいない状況で、フラッシュタイミングなど、一連のバトルを解決します。」 | 既存 `triggered` `trigger: "onAttack"`＋`pay`（`BSC33-035` #2 同形、`nameIncludes: "リュキア・オース"`）＋ **足りない部品 C-13**（キーワード `grandstage` 登録） | 動：アタック時に自身手札戻し→手札の神衣装「リュキア・オース」1枚を1コスト召喚／不動：対象不在・コスト不足時は不可 |

## BSC33-039 ［龍星姫］リュキア・オース（スピリット／黄／コスト6／【グランシエスタ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3【祈願歌】『このスピリットの召喚時』：任意でボイドからコア2個ずつをカード名に「プロデューサー」を含む自分の創界神ネクサスすべてに置ける（ゲーム中に1回、同名カード間で共有）。 | カードテキスト／Q12282「カード名に「プロデューサー」を含む自分の創界神ネクサスすべてにボイドからコア2個を置くことができる効果です。ただし、ゲーム中に1回しか使えない効果なので、すでに自分が効果を使っていれば、2枚目のこのカードを召喚してもこの召喚時効果は発揮できません。」 | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2, 3]`, `oncePerGameByName: true`, `optional: true`）＋ `placeGrandwalkerCores`（`from: "void"`, `count: 2`, `all: true`, `pick: { nameIncludes: "プロデューサー" }`）＋ **足りない部品 C-14**（キーワード `kiganka` 登録） | 動：召喚時に「プロデューサー」自創界神すべてに2コアずつ追加／不動：ゲーム中2回目の召喚（別個体含む）では不発 |
| 2 | Lv2・Lv3『このスピリットのアタック時』：このターンの間、相手のスピリット1体をBP-10000し、BP0になったとき破壊する。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`）＋ `sequence`（`bpMinus` `count: 1`, `amount: 10000`, `onlyRecordNewlyZero: true` → `destroy` `filter: { lastTarget: true, maxBp: 0 }`） | 動：Lv2以上アタック時に相手スピリット1体BP-10000→0で破壊／不動：Lv1・アルティメットは不可 |

## BSC33-040 ［学園制服］サンディ・Z・レオノーラ（スピリット／黄／コスト5／【グランシエスタ/シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3：自分の創界神ネクサスの「プロデューサー」がある間、このスピリットは相手のスピリット/ネクサスの効果を受けない。 | カードテキスト | 既存 `immunityGrant`（`levels: [1, 2, 3]`, `target: "self"`, `against: { cardTypes: ["spirit", "nexus"] }`, `condition: { grandwalkers: { nameIncludes: "プロデューサー" } }`） | 動：「プロデューサー」自創界神ありで相手スピリット/ネクサス耐性／不動：創界神不在・マジック効果は防げない |
| 2 | Lv2・Lv3：このスピリットに《神煌臨》するとき（コアを置く前に解決）、自分はデッキから2枚ドローする。 | カードテキスト／Q12283「いいえ、できません。「《神煌臨》するとき」の効果はコアを置く前に解決します。」 | 既存 `fieldEvent`（`event: "ownKourinStacking"`, `levels: [2, 3]`, `selfMode: "subject"`）＋ `draw`（`count: 2`）＋ **足りない部品 C-15**（《神煌臨》限定フィルタ `godKourinOnly: true`、コア移動前解決） | 動：Lv2以上の自身へ《神煌臨》宣言時に2ドロー／不動：Lv1（神煌臨コアでLv2になっても不可）・通常の《煌臨》では不発 |

## BSC33-041 ［冬の装い］ペンタンコートのラクェル（スピリット／黄／コスト3／【レジェンドール】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『このスピリットの召喚時』：任意でこのスピリットを疲労させることで、次の自分のスタートステップまで、このスピリットは相手の効果を受けない（疲労状態召喚時は不発）。 | カードテキスト／Q12284「いいえ、発揮されません。疲労状態で召喚する効果ですので、このスピリットを疲労させたことにはなりません。」 | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2]`, `optional: true`）＋ `pay`（`cost: exhaust` `target: "self"` → `then: timedEffect` `duration: "nextOwnStart"`, `target: "self"`, `content: [{ type: "immune" }]`） | 動：召喚時に自身疲労→次の自スタートまで完全耐性／不動：疲労状態召喚時は不発 |
| 2 | Lv2 フラッシュ『自分のアタックステップ』：自分の黄1色の創界神ネクサスのコア3個をボイドに置くことで、カード名に「ペンタン」を含む自分のスピリット1体を回復させる。 | カードテキスト | 既存 `activated`（`timing: "flash"`, `levels: [2]`, `phaseTurn: { phase: "attack", turn: "own" }`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 3`, `to: "void"`, `pick: { singleColor: "yellow" }` → `then: refresh` `count: 1`, `filter: { nameIncludes: "ペンタン" }`） | 動：Lv2自アタックステップで3コア支払い→「ペンタン」自スピリット1体回復／不動：Lv1・相手アタックステップ・コア2個以下では不可 |

## BSC33-042 ［冬の装い］トリックスター（スピリット／黄／コスト8／【レジェンドール】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | セットしているこのカードは相手の効果を受けない。 | カードテキスト | 既存 `burstSetImmunity`（`against: "opponent"`） | 動：セット中は相手のバースト破棄・確認等を受けない／不動：自分の効果では動く |
| 2 | 【バースト：自分のライフ減少後】：このカードと自分の手札にあるカード名に「冬の装い」を含むスピリットカードを、コストを支払わずに好きなだけ召喚する。この効果発揮後、この効果で召喚したスピリット1体につき、カード名に「プロデューサー」を含む自分の創界神ネクサスのコア1個をこのスピリットに置く。 | カードテキスト／Q12285（バースト編）／確定（Claude が効果文で確認）：このカード自身の召喚も「この効果で召喚したスピリット」の1体に数える | **足りない部品 C-16**（バースト自身＋手札の同時無償召喚と、直前召喚体数を数える `lastSummonedCount` で `takeGrandwalkerCores(to: "self")`） | 動：自ライフ減少後バースト発動→自身＋手札の「冬の装い」N体を同時無償召喚→プロデューサー自創界神から計(1+N)コアを自身へ移動／不動：相手ライフ減少時は不発 |

## BSC33-045 ［学園の熾天使］ラムディエル（スピリット／黄／コスト4／全チーム）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | このカード/スピリットはすべてのチームを持つ。 | カードテキスト／Q12288「【シャイニーハーツ】や【アブソリューツ】など、全てのチーム名を持っているものとして扱います。」 | 既存カード属性 `allTeams: true` | 動：すべてのチーム指定（シャイニーハーツ・グランシエスタ等）に一致／不動：特になし |
| 2 | Lv1・Lv2『このスピリットの召喚時』：自分はデッキから1枚ドローする。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2]`）＋ `draw`（`count: 1`） | 動：召喚時に1ドロー／不動：特になし |
| 3 | Lv2 フラッシュ『お互いのアタックステップ』：ターンに1回、自分の黄1色の創界神ネクサスのコア1個をボイドに置くことで、このターンの間、相手のスピリット1体をBP-10000し、この効果でBP0になったスピリットを破壊する。 | カードテキスト | 既存 `activated`（`timing: "flash"`, `levels: [2]`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 1`, `to: "void"`, `pick: { singleColor: "yellow" }` → `then: sequence([bpMinus(1, 10000, onlyRecordNewlyZero: true), destroy(lastTarget, maxBp: 0)])`） | 動：Lv2フラッシュで1コア支払い→相手スピリット1体BP-10000→0で破壊／不動：Lv1・同一ターン2回目では不可 |

## BSC33-046 ［学園の熾天使］エアリフェル（スピリット／黄／コスト5／全チーム）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | このカード/スピリットはすべてのチームを持つ。 | カードテキスト／Q12289「【シャイニーハーツ】や【アブソリューツ】など、全てのチーム名を持っているものとして扱います。」 | 既存カード属性 `allTeams: true` | 動：すべてのチーム指定に一致／不動：特になし |
| 2 | Lv1・Lv2・Lv3『自分のアタックステップ』：自分はフラッシュタイミングを先に行う。 | カードテキスト／Q12290「はい、使えます。」 | 既存 `ownFlashFirst`（`levels: [1, 2, 3]`, `phaseTurn: { phase: "attack", turn: "own" }`。`BS41-X05-2` 同形） | 動：自アタックステップのフラッシュタイミングを相手より先に起動／不動：相手アタックステップでは通常通り |
| 3 | Lv2・Lv3『このスピリットのアタック時』：自分の黄1色の創界神ネクサスがあるとき、このバトルの間、このスピリットはブロックされず、ターンに1回、このスピリットは回復する。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`, `condition: { grandwalkers: { singleColor: "yellow" } }`）＋ `sequence`（`timedEffect` `duration: "thisBattle"`, `target: "self"`, `content: [{ type: "unblockable" }]` → `refresh` `target: "self"`, `oncePerTurn: true`） | 動：Lv2以上かつ黄1色自創界神ありでアタック中アンブロ＋ターン1回回復／不動：創界神不在・Lv1では不発 |

## BSC33-048 ［学園の熾天使］ミレディエル（スピリット／黄／コスト7／全チーム）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | このカード/スピリットはすべてのチームを持つ。 | カードテキスト／Q12293「【シャイニーハーツ】や【アブソリューツ】など、全てのチーム名を持っているものとして扱います。」 | 既存カード属性 `allTeams: true` | 動：すべてのチーム指定に一致／不動：特になし |
| 2 | Lv1・Lv2・Lv3『このスピリットのアタック時』：ボイドからコア2個を自分のライフか、自分の黄1色の創界神ネクサス1つに置く（ゲーム中に1回、同名カード間で共有・相手とは別管理）。 | カードテキスト／Q12294「いいえ、発揮しません。「この効果はゲーム中に1回しか使えない」と書かれた効果は、1回目とは別のカードであっても、同じカード名の同じ効果なら発揮しません。」／Q12295「いいえ、違います。相手が発揮していても、自分はゲーム中に1回、この効果を発揮できます。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2, 3]`, `oncePerGameByName: true`）＋ `chooseActionMode`（`viableOnly: true`, `placeCores(void -> life, 2)` または `placeGrandwalkerCores(void -> yellow singleColor, 2)`） | 動：アタック時に自ライフか黄1色自創界神1つへ2コア追加／不動：自分の2回目（別個体含む）では不発、相手の使用には影響されない |
| 3 | Lv2・Lv3『このスピリットのアタック時』：ターンに1回、自分のライフか、自分の黄1色の創界神ネクサスのコア1個をボイドに置くことで、相手のスピリット1体を手札に戻し、このスピリットは回復する。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [2, 3]`, `oncePerTurn: true`, `optional: true`）＋ `chooseActionMode`（`viableOnly: true`, `pay(removeCores own life 1 -> void)` または `pay(takeGrandwalkerCores yellow singleColor 1 -> void)` → `then: sequence([return(to: "hand", 1, spirit), refresh(self)])`） | 動：Lv2以上アタック時に自ライフか黄1色自創界神1コア支払い→相手1体バウンス＋自身回復／不動：Lv1・同一ターン2回目では不可 |

## BSC33-049 ウィンディスケートシューズ（ブレイヴ／黄／コスト4／合体条件：コスト4以上）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1『このブレイヴの召喚時』：ボイドからコア1個をカード名に「プロデューサー」を含む自分の創界神ネクサスに置く。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1]`）＋ `placeGrandwalkerCores`（`from: "void"`, `count: 1`, `pick: { nameIncludes: "プロデューサー" }`） | 動：召喚時に「プロデューサー」自創界神へ1コア追加／不動：該当創界神不在時は不発 |
| 2 | 【合体中】『このスピリットのアタック時』：ターンに1回、カード名に「プロデューサー」を含む自分の創界神ネクサスのコア2個をボイドに置くことで、このスピリットは相手のスピリットからブロックされない（このブレイヴが破壊/分離したらブロックできるようになる）。 | カードテキスト／Q20974「はい、ブロックできるようになります。」 | 既存 `triggered` `trigger: "onAttack"`（`whileCombined: true`, `oncePerTurn: true`, `optional: true`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 2`, `to: "void"`, `pick: { nameIncludes: "プロデューサー" }` → `then: timedEffect` `duration: "thisBattle"`, `target: "self"`, `linkedToSource: true`, `content: [{ type: "unblockable", byFilter: { kinds: ["spirit"] } }]`） | 動：合体中アタック時に2コア支払い→相手スピリットからアンブロ（ブレイヴ離脱で解除）／不動：アルティメットはブロック可、非合体時は不発 |

## BSC33-050 お願い絵馬（ブレイヴ／黄／コスト4／合体条件：コスト4以上）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1『このブレイヴの召喚時』：自分の創界神ネクサスの「プロデューサー」1つにコア+1する。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1]`）＋ `placeGrandwalkerCores`（`from: "void"`, `count: 1`, `pick: { nameIncludes: "プロデューサー" }`） | 動：召喚時に「プロデューサー」自創界神1つへ1コア追加／不動：該当創界神不在時は不発 |
| 2 | 【合体中】『このスピリットのアタック/破壊時』：任意で自分のデッキを上から1枚オープンできる。それが黄1色のカードのとき手札に加え、残ったカードはデッキの下に戻す。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`・`onDestroy`（`whileCombined: true`, `optional: true`）＋ `sequence`（`revealDeck` `count: 1` → `moveCards` `from: "revealed"`, `dest: "hand"`, `all: true`, `pick: { singleColor: "yellow" }` → `moveCards` `from: "revealed"`, `dest: "deckBottom"`, `all: true`） | 動：合体中アタック/破壊時に1枚オープン→黄1色なら回収、他色/多色ならデッキ下／不動：非合体時は不発 |

## BSC33-051 暴走ソリ（ブレイヴ／黄／コスト5／合体条件：詩姫＆コスト1以上）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1『このブレイヴの召喚時』：ボイドからコア1個をカード名に「プロデューサー」を含む自分の創界神ネクサスに置く。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`（`levels: [1]`）＋ `placeGrandwalkerCores`（`from: "void"`, `count: 1`, `pick: { nameIncludes: "プロデューサー" }`） | 動：召喚時に「プロデューサー」自創界神へ1コア追加／不動：該当創界神不在時は不発 |
| 2 | 【合体中】『このスピリットのアタック時』：ブロックした相手のスピリットをデッキの下に戻す。ブロックされなかったとき、ターンに1回、このスピリットは回復する。 | カードテキスト | 既存 `triggered` `trigger: "onBlockDeclared"`（`whileCombined: true`, `selfAttacking: true`）＋ `return`（`target: "blocker"`, `to: "deckBottom"`, `filter: { kinds: ["spirit"] }`）、および `triggered` `trigger: "onUnblocked"`（`whileCombined: true`, `oncePerTurn: true`）＋ `refresh`（`target: "self"`） | 動：合体中アタックが相手スピリットにブロックされたら相手をデッキ下へ、ブロックされなければターン1回回復／不動：アルティメットのブロックは戻せない、非合体時は不発 |

## BSC33-053 みんなで作ったかまくら（ネクサス／黄／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2『このネクサスの配置時』：任意で自分の手札にある系統：「詩姫」を持つコスト3以下のスピリットカード1枚を1コスト支払って召喚できる。 | カードテキスト | 既存 `triggered` `trigger: "onDeploy"`（`levels: [1, 2]`, `optional: true`）＋ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `pick: { cardType: "spirit", family: "詩姫", cost: { max: 3 } }`） | 動：配置時に手札のコスト3以下「詩姫」1枚を1コスト召喚／不動：コスト4以上・コスト不足時は不可 |
| 2 | Lv2 フラッシュ『相手のアタックステップ』：カード名に「プロデューサー」を含む創界神ネクサスのコア1個をボイドに置くことで、系統：「詩姫」を持つ自分のスピリット1体を回復させる。 | カードテキスト／確定（Claude が効果文で確認）：「自分の」の限定が無いため自分・相手どちらの「プロデューサー」創界神のコアもボイドに置ける | 既存 `activated`（`timing: "flash"`, `levels: [2]`, `phaseTurn: { phase: "attack", turn: "opponent" }`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 1`, `to: "void"`, `pick: { side: "any", nameIncludes: "プロデューサー" }` → `then: refresh` `count: 1`, `filter: { family: "詩姫" }`） | 動：Lv2相手アタックステップで自他「プロデューサー」創界神1コア支払い→自詩姫1体回復／不動：自アタックステップ・Lv1では不可 |

## BSC33-055 学園神話（マジック／黄／コスト4／【タイプ：歌】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 系統：「詩姫」を持つ自分のスピリットの効果でデッキからオープンされたか、自分の創界神ネクサスの「プロデューサー」の効果でトラッシュに置かれたこのカードは手札に加えられる。 | カードテキスト | 既存 `openedBy`（`source: { side: "own", cardType: "spirit", family: "詩姫" }`, `dest: "hand"`, `optional: true`）＋ `onMilledFromDeck`（`source: { side: "own", cardType: "nexus", nexusKind: "grandwalker", nameIncludes: "プロデューサー" }`, `dest: "hand"`, `optional: true`） | 動：自詩姫効果でオープンまたは自プロデューサー創界神効果で破棄→手札回収／不動：相手効果や他系統効果では不発 |
| 2 | フラッシュ：系統：「詩姫」を持つ自分のスピリット1体を回復させる。さらに、任意で自分の創界神ネクサスの「プロデューサー」1つのコア10個をボイドに置くことで、このターンの間、系統：「詩姫」を持つ自分のスピリット1体のシンボルを黄シンボル5つに固定する。その後、このカードを自分のフィールドに置ける（フィールドから再使用不可）。 | カードテキスト／Q26213「いいえ、発揮できません。」 | 既存 `magicFlash` ＋ `sequence`（`refresh` `count: 1`, `filter: { family: "詩姫" }` → `pay` `optional: true`, `cost: takeGrandwalkerCores` `count: 10`, `to: "void"`, `singleTarget: true`, `pick: { nameIncludes: "プロデューサー" }` → `then: timedEffect` `duration: "thisTurn"`, `target: { side: "own", count: 1, filter: { family: "詩姫" } }`, `content: [{ type: "symbolSet", scope: "all", color: "yellow", count: 5 }]` → `redirectUsedMagic` `to: "field"`, `optional: true`） | 動：自詩姫1体回復＋任意でプロデューサー1つから10コア支払い自詩姫1体を黄5シンボル固定→フィールド置き／不動：9コア以下ではシンボル固定不可、場からの再発動不可 |

## BSC33-CP01 プロデューサーアレックス（創界神ネクサス／黄／コスト2／Lv2コア6）

- 《神託》：`〔【グランシエスタ】、詩姫＆コスト5以上〕`（回数制限なし・既存 `oracle`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【神技：2】Lv1・Lv2 フラッシュ『お互いのアタックステップ』：ターンに1回、このネクサスのコア2個をボイドに置くことで、自分の手札にある【グランシエスタ】を持つコスト5以下のスピリットカード1枚を1コスト支払って召喚する。この効果で《神託》は発揮されない。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "both" }`, `oncePerTurn: true`, `cost: 2`）＋ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: { fixed: 1 }`, `count: 1`, `skipOracle: true`, `pick: { cardType: "spirit", team: "グランシエスタ", cost: { max: 5 } }`） | 動：2コア支払い→手札のコスト5以下グランシエスタ1枚を1コスト召喚（神託不発）／不動：コスト6以上・同一ターン2回目は不可 |
| 2 | 【神域】Lv2：系統：「神衣装」を持つ自分のスピリットすべてはブロックされず、相手の効果でフィールドを離れるとき（破壊・消滅・バウンス）手札に戻る。 | カードテキスト／Q23683「対象のスピリットが、相手の効果で、破壊や消滅してトラッシュに置かれるときと、フィールドから手札や手元、デッキに戻るときです。」 | 既存 `unblockableGrant`（`levels: [2]`, `keyword: "shinki"`, `target: "ownAll"`, `filter: { family: "神衣装" }`）＋ `reviveOnDestroy`（`levels: [2]`, `keyword: "shinki"`, `scope: "ownAll"`, `subjectFilter: { family: "神衣装" }`, `when: { byOpponentEffect: true }`, `alsoOnReturn: true`, `alsoOnVanishByOpponent: true`, `revived: { toHand: true }`） | 動：Lv2で自神衣装スピリットがアンブロ＋相手効果での破壊/消滅/デッキ戻し時に手札回収／不動：Lv1・バトル破壊では戻らない |

## BSC33-CP02 プロデューサーリリ（創界神ネクサス／黄／コスト3／Lv2コア1）

- 《神託》：`〔詩姫〕`（召喚/煌臨での神託はステップに1回・既存 `oracle` `limit: { per: "step", on: ["summonOrKourin"] }`）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2：このネクサスのシンボルは黄としても扱う。 | カードテキスト | 既存 `colorAs`（`levels: [1, 2]`, `symbolAs: ["yellow"]`。`BS44-X07-e1` 同形） | 動：軽減・参照時に神シンボルかつ黄シンボルとして扱う／不動：特になし |
| 2 | 【神技：2】Lv1・Lv2 フラッシュ『自分のアタックステップ』：ターンに1回、このネクサスのコア2個をボイドに置くことで、自分はデッキから1枚ドローし、その後系統：「詩姫」を持つ自分のスピリット1体を回復させる。 | カードテキスト | 既存 `grandwalkerSkill`（`levels: [1, 2]`, `timing: "flash"`, `phaseTurn: { phase: "attack", turn: "own" }`, `oncePerTurn: true`, `cost: 2`）＋ `sequence`（`draw` `count: 1` → `refresh` `count: 1`, `filter: { family: "詩姫" }`） | 動：自アタックステップで2コア支払い→1ドロー＋自詩姫1体回復／不動：相手アタックステップ・同一ターン2回目は不可 |
| 3 | 【神域】Lv2：系統：「詩姫」を持つ自分のスピリットがコストを支払わずにスピリットカードを召喚するとき（効果宣言〜召喚完了の間）、相手のスピリットすべての効果を発揮させない（余分コストや無償召喚禁止は止まるが、既に発揮済みの持続効果や召喚完了後の召喚時封殺は止まらない）。 | カードテキスト／Q23684「はい、その通りです。」／Q23685「はい、召喚できます。この効果は、系統：「詩姫」を持つ自分のスピリットが【オンステージ】など、コストを支払わずにスピリットカードを召喚する効果を含む効果を宣言するときから、召喚が終了するまで、相手のスピリットすべての効果を発揮できなくなる効果です。」／Q23686「いいえ、召喚できません。すでに発揮している効果を無効にすることはできません。」／Q23687「いいえ、発揮しません。召喚が完了した時点で、相手のスピリットは効果を発揮するようになっています。」 | **足りない部品 C-17**（自詩姫スピリット効果による無償召喚の宣言〜完了間、相手スピリットすべての効果を発揮させない継続効果） | 動：Lv2で自詩姫の【オンステージ】等の間、相手スピリットの無償召喚禁止・追加コストが無効／不動：Lv1・既に解決済みの持続制限・召喚後の召喚時封殺は防げない |

## BSC33-RV002 ディーバメドレー（マジック／黄／コスト6／【タイプ：歌】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | フラッシュ：相手のスピリット1体をデッキの下に戻す。自分のトラッシュ（このマジックの支払いで置いたコアも可）か、自分の黄1色の創界神ネクサスのコア2個をボイドに置くことで、かわりに相手のアルティメット1体をデッキの下に戻す。その後、このカードを自分のフィールドに置ける（再使用不可）。 | カードテキスト／Q26217「はい、できます。」／Q26218「いいえ、発揮できません。」 | 既存 `magicFlash` ＋ `sequence`（`chooseActionMode` `viableOnly: true`［通常：`return(to: "deckBottom", 1, spirit)`／置換：`pay(removeCores own trash 2 -> void)` または `pay(takeGrandwalkerCores yellow singleColor 2 -> void)` → `return(to: "deckBottom", 1, ultimate)`］ → `redirectUsedMagic` `to: "field"`, `optional: true`） | 動：通常で相手スピリット1体デッキ下、支払い（使用コストのトラッシュコア含む）で相手アルティメット1体デッキ下→フィールド置き／不動：コア不足時はアルティメット不可、場からの再使用不可 |

## BSC33-X01 ［冬の装い］レイ・オーバ（スピリット／黄／コスト6／【シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | 【バースト：相手による自分のスピリット消滅/破壊後】：自分の手札にある【シャイニーハーツ】を持つカード2枚までをコストを支払わずに召喚する。この効果発揮後、このカードをコストを支払わずに召喚する。 | カードテキスト／Q12296（バースト編） | 既存 `burst`（`trigger: "ownSpiritDestroyedOrVanishedByOpponent"`, `summonAfter: true`）＋ `moveCards`（`from: "hand"`, `dest: "summon"`, `pay: "free"`, `count: 2`, `upTo: true`, `pick: { cardType: ["spirit", "brave"], team: "シャイニーハーツ" }`） | 動：相手による自スピリット破壊/消滅後に手札のシャイニーハーツ0〜2枚を無償召喚→自身も無償召喚／不動：自壊では不発 |
| 2 | Lv2・Lv3 フラッシュ『お互いのアタックステップ』：自分の黄の創界神ネクサスのコア1個をトラッシュに置くことで、カード名に「冬の装い」を含む自分のスピリット1体を回復させる。 | カードテキスト | 既存 `activated`（`timing: "flash"`, `levels: [2, 3]`, `phaseTurn: { phase: "attack", turn: "both" }`）＋ `pay`（`cost: takeGrandwalkerCores` `count: 1`, `to: "ownTrash"`, `pick: { color: "yellow" }` → `then: refresh` `count: 1`, `filter: { nameIncludes: "冬の装い" }`） | 動：Lv2以上フラッシュで黄自創界神1コアをトラッシュへ→「冬の装い」自スピリット1体回復／不動：Lv1・コア0個では不可 |

## BSC33-X03 ［学園の四魔女～冬の装い～］フラム・サンドリア（スピリット／黄／コスト6／【トワイライトゴシック】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：相手のスピリット1体をデッキの上に戻す。さらに、任意でカード名に「プロデューサー」を含む自分の創界神ネクサスのコア3個をボイドに置くことで、次の相手のターンで相手は手札を増やせない（発揮したターンは可、次の相手ターンは通常ドロー・バウンス・オープン回収すべて不可、【チェンジ】等の入れ替えは可）。 | カードテキスト／Q12300「はい、増やせます。相手のスピリットやアルティメットなどを手札に戻すこともできます。」／Q12301「いいえ、できません。」／Q12302「はい、できます。入れ替えは手札を増やす効果ではありません。そこで煌臨中のスピリットと入れ替えても手札は増えたことにはなりません。」／Q12303「いいえ、できません。」／Q12304「デッキをオープンすることはできますが、その中のカードは手札に加えられないので、残ったカードとして破棄されたりデッキに戻されます。」 | 既存 `triggered` `trigger: "onSummon"`（`levels: [1, 2, 3]`）＋ `sequence`（`return` `to: "deckTop"`, `count: 1`, `filter: { kinds: ["spirit"] }` → `pay` `optional: true`, `cost: takeGrandwalkerCores` `count: 3`, `to: "void"`, `pick: { nameIncludes: "プロデューサー" }` → **足りない部品 C-18** `timedEffect` `duration: "nextOpponentTurn"`, `content: [{ type: "noHandGain", side: "opponent" }]`） | 動：相手1体デッキ上＋3コア支払いで次の相手ターンの通常ドロー・バウンス・回収すべて不可（入れ替えは可）／不動：召喚したターンは手札増加可 |
| 2 | Lv3『このスピリットのアタック時』：自分のフィールドにある【歌】を持つマジックカード1枚につき、相手のスピリット1体のコア1個をトラッシュに置く。 | カードテキスト | 既存 `triggered` `trigger: "onAttack"`（`levels: [3]`）＋ `removeCores`（`side: "opponent"`, `from: ["spirit"]`, `to: "trash"`, `target: "one"`（1体だけから。Q24625「スピリット1体の上のコアしか「トラッシュ」に置けません。」）, `countCounter: { ownFieldMagics: { hasKeyword: "uta" } }`） | 動：Lv3アタック時に自場の【歌】マジック枚数ぶん相手スピリットのコアをトラッシュ送り／不動：Lv2以下・【歌】0枚では不発 |

## BSC33-X04 ［冬の装い］リアス・ウロヴォルン（スピリット／黄／コスト7／【プリティアニマルズ/トワイライトゴシック】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』：相手のスピリットのコア2個を相手のリザーブに置く。さらに、自分の黄1色の創界神ネクサスのコア3個までをボイドに置くことで、ボイドに置いたコア1個につきこの効果を1回追加発揮する（支払い個数の宣言と追加回数分の対象指定をすべて同時に行い、同一対象の重複指定可、支払いとコア除去を同時解決。支払わなくても基本の2個は置ける）。 | カードテキスト／Q12305「召喚時効果でコアをリザーブに置く対象のスピリットを指定するときに、創界神ネクサスのコアを何個ボイドに置くかも宣言して、この効果を追加で発揮する回数分の対象も同時に指定します。そして、創界神ネクサスのコアをボイドに置くのと同時に、指定した相手のスピリットのコアを相手のリザーブに置きます。」／Q12306「はい、置けます。黄1色の創界神ネクサスのコアを置くことでさらに追加でコアが置けるようになります。」／Q12307「はい、できます。」 | **足りない部品 C-19**（創界神コア0〜3個支払い宣言＋基本1回＋追加N回の `removeCores(2個リザーブ)` 全対象同時指定・同時解決） | 動：0コアで2個、3コア支払いで計4回分（最大8個、同一対象重複可）を同時指定・同時リザーブ送り／不動：黄1色創界神不在でも基本2個は動く |
| 2 | Lv2・Lv3『自分のターン』：カード名に「冬の装い」を含む自分のスピリットが相手の効果でフィールドを離れるとき（破壊・消滅・バウンス）、相手のライフのコア1個をボイドに置く（ソウルコアは置けない）。 | カードテキスト／Q12308「対象のスピリットが、相手の効果で、破壊や消滅してトラッシュに置かれるときと、フィールドから手札や手元、デッキに戻るときです。」／Q12309「いいえ、置けません。」 | 既存 `fieldEvent`（`event: "ownSpiritDestroyed"`, `levels: [2, 3]`, `phaseTurn: { turn: "own" }`, `subjectFilter: { nameIncludes: "冬の装い" }`, `byOpponentEffectOnly: true`, `alsoOnVanishByOpponent: true`, `alsoOnReturnByOpponent: true`）＋ `lifeCrush`（`count: 1`, `dest: "void"`） | 動：Lv2以上自ターンに「冬の装い」自スピリットが相手効果で離れる→相手ライフ通常コア1個をボイド送り／不動：バトル破壊・相手ターン・相手ライフがソウルコアのみでは不発 |

## BSC33-X05 ［太陽女王］セイクレア・メトゥーム（スピリット／黄／コスト8／【グランシエスタ/アブソリューツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | フラッシュ《神煌臨：「セイクレア・メトゥーム」》『お互いのアタックステップ』：自分の[ソウルコア]をトラッシュに置くか、自分の創界神ネクサスのコア1個をスピリットに置くことで、対象の自分のスピリットに手札から重ねる（《煌臨》としても扱う）。 | カードテキスト／Q12310「はい、扱います。」 | 既存 `kourin`（`levels: null`, `kourinKind: { type: "god", coreTo: "anySpirit" }`, `targetFilter: { nameIncludes: "セイクレア・メトゥーム" }`） | 動：お互いのアタックステップフラッシュでソウルコア送りか自創界神1コアをスピリットへ置いて重ねる／不動：名称不一致では不可 |
| 2 | Lv1・Lv2・Lv3『このスピリットの召喚/煌臨時』：【グランシエスタ】を持つ自分のスピリット1体につき、相手のスピリット/アルティメット1体をデッキの下に戻す。 | カードテキスト | 既存 `triggered` `trigger: "onSummon"`・`onKourin`（`levels: [1, 2, 3]`）＋ `return`（`to: "deckBottom"`, `countCounter: { ownSpirits: { team: "グランシエスタ" } }`, `filter: { kinds: ["spirit", "ultimate"] }`） | 動：召喚/煌臨時に自グランシエスタ体数ぶん相手スピリット/アルティメットをデッキ下へ／不動：耐性持ちは戻らない |
| 3 | Lv3『自分のアタックステップ』：デッキの下に戻る相手のスピリット/アルティメットのコア合計3個は、リザーブではなくトラッシュに置かれる（他カード効果や複数体同時戻しでも毎回合計3個、2体いれば合計6個に加算、【重装甲：黄】やコア除去耐性も貫通）。 | カードテキスト／Q12311「いいえ、違います。デッキ下に戻したスピリット/アルティメットの上に置かれていたコアをリザーブに置く際に、その中から合計3個をトラッシュに置きます。」／Q12312「はい、トラッシュに置かれます。この効果はデッキの下に戻されたスピリット/アルティメットのコアがリザーブに置かれるのを、トラッシュに変更している効果であり、スピリット/アルティメットを対象にした効果ではありません。」／Q12313「いいえ、違います。『自分のアタックステップ』で、デッキの下に戻したスピリット/アルティメットのコアをリザーブに置くたびに、合計3個ずつトラッシュに置かれます。」／Q12314「はい、その通りです。」／Q12315「はい、その通りです。」 | **足りない部品 C-20**（自アタックステップ中にデッキ下へ戻る相手スピリット/アルティメットのコア合計3個をトラッシュへ置換する継続効果） | 動：Lv3自アタックステップに相手2体同時デッキ下戻しで合計3コア（自身2体なら6コア）をトラッシュ送り／不動：Lv2以下・相手ターン・手札戻し時は通常通りリザーブ |

## BSC33-X06 ［雷神乙女］サンディ・Z・レオノーラ（スピリット／黄／コスト8／【グランシエスタ/シャイニーハーツ】）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 1 | フラッシュ《神煌臨：「サンディ・Z・レオノーラ」》『自分のターン』：自分の[ソウルコア]をトラッシュに置くか、自分の創界神ネクサスのコア1個をスピリットに置くことで、対象の自分のスピリットに手札から重ねる（《煌臨》としても扱う）。 | カードテキスト／Q12316「はい、扱います。」 | 既存 `kourin`（`levels: null`, `kourinKind: { type: "god", coreTo: "anySpirit" }`, `phaseTurn: { turn: "own" }`, `targetFilter: { nameIncludes: "サンディ・Z・レオノーラ" }`） | 動：自ターンフラッシュ（メイン・アタック）でソウルコア送りか創界神1コア移動で重ねる／不動：相手ターンは不可 |
| 2 | Lv1・Lv2・Lv3『このスピリットのアタック時』：バトル終了時、任意で自分の手札にある【グランシエスタ】を持つカード1枚をこのスピリットの下に煌臨元カードとして追加することで、このスピリットは回復する。さらに（同じくバトル終了時に、煌臨元追加の有無を問わず）、自分のライフが3以下のとき、相手のライフのコア1個をリザーブに置く。 | カードテキスト／Q12317「バトル終了時です。また、この効果は、このスピリットの下に煌臨元カードを追加しなくても発揮します。」 | 既存 `triggered` `trigger: "onAttack"`（`levels: [1, 2, 3]`）＋ `timedEffect`（`duration: "thisBattle"`, `target: "self"`, `content: [{ type: "onBattleEnd", action: { type: "sequence", actions: [{ type: "pay", optional: true, cost: { type: "moveKourinOrigin", from: "hand", dest: { to: "kourinOrigin", host: "self" }, count: 1, pick: { team: "グランシエスタ" } }, then: { type: "refresh", target: "self" } }, { type: "if", cond: { ownLifeAtMost: 3 }, then: { type: "lifeCrush", count: 1, dest: "reserve" } }] } }]`） | 動：バトル終了時に手札のグランシエスタ1枚を煌臨元追加で自身回復＋ライフ3以下なら追加有無を問わず相手ライフ1点／不動：ライフ4以上ではライフ減少なし |
