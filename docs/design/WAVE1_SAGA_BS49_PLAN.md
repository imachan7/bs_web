# WAVE1 神話ブレイヴ・【転神】 BS49（30枚）処理順の表

対象：BS49 の神話ブレイヴ・【転神】関連 **30枚**（計 **73節**）。基準ブランチ：`feat/wave1-saga-combined`（`0e2182f96`）。
足りない部品の番号（`WSB-1`〜`WSB-14`）は `docs/design/WAVE1_SAGA_BS49_PARTS.md`、実装の単位（`b01`〜`b08`）は `docs/design/WAVE1_SAGA_BS49_UNITS.md` を参照。
共通規則は `docs/design/SAGA_BRAVE.md`・`GRANDWALKER.md`・`CONFIRMED_RULES.md`・`CONJUNCTION.md`・`COST_MODEL.md` に準拠する。

---

### BS49-005 無双龍マ・ブゥ -龍態-（b01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』「自分のデッキを上から3枚オープンできる。その中の神話ブレイヴカード1枚と、カード名に「無双龍マ・ブゥ」を含むスピリットカード1枚を手札に加える。残ったカードは破棄する。」：①任意でデッキ上3枚をオープン ②神話ブレイヴカード（`sagaOnly: true`）1枚と、カード名に「無双龍マ・ブゥ」を含むスピリットカード1枚を手札に加える ③残りを破棄 | `CONJUNCTION.md`／`SAGA_BRAVE.md`（神話ブレイヴは種別判定） | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onAttack`（`levels: [1, 2, 3]`）+ `revealOpen`（`count: 3, optional: true`）+ `moveCards`（`from: "revealed", dest: "hand", count: 2, picks: [{ sagaOnly: true }, { cardType: "spirit", nameIncludes: "無双龍マ・ブゥ" }]`）+ `moveCards`（`from: "revealed", dest: "trash", count: "all"`）。手本：`BS49-002-e1` | 動く：神話ブレイヴ1枚と「無双龍マ・ブゥ」スピリット1枚を回収し残りを破棄／動かない：オープン辞退時はデッキ不変、通常ブレイヴは神話ブレイヴ枠で回収不可 |
| 2 | Lv2・Lv3『このスピリットのアタック時』「このスピリットを手札に戻すことで、手札にあるカード名：「無双龍マ・ブゥ -人態-」1枚を、コストを支払わずに召喚する。」：①任意でこのスピリットを手札に戻す（コスト） ②手札の「無双龍マ・ブゥ -人態-」1枚をノーコスト召喚（アタック中スピリット不在のままフラッシュ等バトル解決を続行） | `BS49_QA.md` Q7760「消滅します。ただし、手札に戻す待機状態のスピリットが消滅した場合は、効果で参照でき、消滅に関しない他のカードの効果で対象にできなくなりますが、手札に戻ります。」／Q7761「いいえ、違います。アタックしているスピリットがいない状況で、フラッシュタイミングなど、一連のバトルを解決します。」 | 既存：`triggered` `onAttack`（`levels: [2, 3], optional: true`）+ `pay`（`cost: { type: "return", to: "hand", target: "self" }`, `then: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { name: "無双龍マ・ブゥ -人態-" } }`）。手本：`BS48-013-e2` | 動く：自身を手札に戻して「無双龍マ・ブゥ -人態-」をノーコスト召喚、バトルは続行／動かない：Lv1では発揮しない、手札に該当カードがないと戻せない |

### BS49-015 不気味なぬいぐるみオドール（b01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「トラッシュにあるこのカードは、自分のカード名：「白姫ドール†アルディラ†」が召喚されたとき、手札に戻る。」：トラッシュにあるこのカードは、自分の「白姫ドール†アルディラ†」が召喚されたときに手札へ戻る | Q&A なし／既存同文：`BS50-u08.json` | 既存：`trashReturnOnNameSummoned`（`name: "白姫ドール†アルディラ†"`）。手本：`BS50-u08.json`（`trashReturnOnNameSummoned`） | 動く：「白姫ドール†アルディラ†」召喚時にトラッシュから手札へ戻る／動かない：別名スピリット召喚時や相手の召喚時は戻らない |
| 2 | Lv1・Lv2『このスピリットの召喚時』「自分のデッキを上から2枚オープンできる。その中のカード名：「白姫ドール†アルディラ†」1枚と、紫1色の神話ブレイヴカード1枚を手札に加える。残ったカードは破棄する。自分のカード名：「白姫ドール†アルディラ†」がいるとき、この効果で相手のバーストは発動できない。」：①任意でデッキ上2枚オープン ②「白姫ドール†アルディラ†」1枚と紫1色の神話ブレイヴカード1枚を手札に加え、残りを破棄 ③自分の場に「白姫ドール†アルディラ†」がいるならこの効果由来の相手バースト発動を抑止 | Q&A なし／`CONJUNCTION.md`／既存同文：`BS49-024-e2` | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onSummon`（`levels: [1, 2]`）+ `suppressOpponentBurst`（`cond: { ownFieldHasName: "白姫ドール†アルディラ†" }`, `action: sequence([revealOpen(count: 2, optional: true), moveCards(from: "revealed", dest: "hand", count: 2, picks: [{ name: "白姫ドール†アルディラ†" }, { sagaOnly: true, onlyColor: ["purple"] }]), moveCards(from: "revealed", dest: "trash", count: "all")])`）。手本：`BS49-024-e2` | 動く：対象2枚を回収し、場に「白姫ドール†アルディラ†」がいれば相手バースト不発／動かない：混色の紫神話ブレイヴは対象外、場に不在なら相手バースト発動可 |

### BS49-022 白姫ドール†アルディラ†（b03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』「疲労状態の相手のスピリット/アルティメット1体を破壊できる。この効果で破壊したとき、自分のカード名：「創界神ヘラ」のコア1個をボイドに置くことで、相手のライフのコア1個を相手のトラッシュに置く。」：①任意で疲労状態の相手スピリット/アルティメット1体を破壊 ②破壊できたら、任意で自分の「創界神ヘラ」のコア1個をボイドへ置くことで、相手のライフ1個を相手トラッシュへ置く | Q&A なし／`CONJUNCTION.md`（「この効果で破壊したとき」「〜ことで、」）／`GRANDWALKER.md` | 既存：`triggered` `onAttack`（`levels: [1, 2, 3]`）+ `pay`（`cost: { type: "destroy", count: 1, optional: true, filter: { rested: true, kinds: ["spirit", "ultimate"] } }`, `then: { type: "pay", cost: { type: "takeGrandwalkerCores", pick: { side: "own", name: "創界神ヘラ" }, count: 1, to: "void", optional: true }, then: { type: "lifeCrush", count: 1, dest: "trash" } }`）。手本：`BS49-016-e2` | 動く：疲労相手を破壊→創界神ヘラから1個ボイド→相手ライフ1個トラッシュ／動かない：破壊失敗時やヘラにコアがないときはライフ減少不可 |
| 2 | Lv2・Lv3『自分のアタックステップ』「自分の紫1色の神話ブレイヴがある間、カード名に「ドール」を含む自分のスピリットがアタックしたとき、相手は、相手のリザーブのコア2個をボイドに置かなければブロックできない。」：自分の場に紫1色の神話ブレイヴがある間、カード名に「ドール」を含む自分スピリットのアタック時、相手はリザーブのコア2個をボイドに置かなければブロックできない | Q&A なし／`CONFIRMED_RULES.md`（ブロック時コア要求） | **WSB-1**（`AuraCounter.ownBraves.onlyColor`）＋**WSB-2**（`blockReserveToTrash.to: "void"`）＋既存：`constraintGrant`（`levels: [2, 3], phase: "attack", turn: "own", condition: { count: { ownBraves: { sagaOnly: true, onlyColor: "purple" } }, atLeast: 1 }, filter: { nameContains: "ドール" }, constraint: { type: "blockReserveToTrash", count: 2, to: "void" }`）。手本：`BS49-032-e2a` | 動く：紫1色神話ブレイヴありで「ドール」アタック時、相手リザーブ2個ボイド送り強制／動かない：混色紫神話ブレイヴのみ・リザーブ1個以下の相手はブロック不可、Lv1では不発 |

### BS49-028 蜂人騎士コアシナ・ワスプA（b04）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | フラッシュ『お互いのアタックステップ』「手元にあるこのカードを召喚できる。そうしたとき、相手のトラッシュ/手元にある赤/紫/白/裏向きのカード合計4枚までをゲームから除外する。」：①お互いのアタックステップのフラッシュで手元からコストを払って召喚できる ②召喚したとき、相手のトラッシュ・表向き手元の赤/紫/白のカード、および相手の裏向き手元カードから合計4枚までをゲームから除外する | Q&A なし（Q7789 は汎用【アクセル】編参照のみ）／`CONJUNCTION.md`（「そうしたとき」） | **WSB-3**（`moveCards` `alsoFrom` 配列対応）＋既存：`flashSummonFromTegamoto`（`phaseTurn: { phase: "attack", turn: "both" }`）+ `then: { type: "moveCards", side: "opponent", from: "trash", alsoFrom: ["tegamoto", "tegamotoFaceDown"], dest: "excluded", count: 4, upTo: true, pick: { color: ["red", "purple", "white"] } }`。手本：`BS49-037-e3a` | 動く：手元から召喚後、相手トラッシュ＋表向き手元（赤/紫/白）＋裏向き手元から計4枚まで除外／動かない：表向き手元の緑/黄/青カードは除外不可 |
| 2 | フラッシュ：【アクセル：コスト2(1)】「バトルしている相手のスピリット/アルティメット/創界神ネクサスのブレイヴ1つを手札に戻す。この効果発揮後、このカードはオープンして手元に置く。」：①手札からコスト2（軽減緑1）で使用 ②バトル中の相手スピリット/アルティメット/（【転神】中の）創界神ネクサスに合体中のブレイヴ1つを手札に戻す ③発揮後このカードをオープンして手元に置く | `BS49_QA.md` Q7789（汎用【アクセル】編参照）／`SAGA_BRAVE.md` | **WSB-4**（`ReturnAction.hostKinds` へ `"grandwalker"` 追加）＋既存：`handActivated`（`keyword: "accel", timing: "flash", cost: 2, reductions: { green: 1 }`）+ `return`（`to: "hand", target: "opponentBrave", count: 1, hostKinds: ["spirit", "ultimate", "grandwalker"], hostFilter: { inBattle: true }`）。手本：`BS49-037-e2` | 動く：バトル中の相手転神創界神に合体した神話ブレイヴを手札に戻し自身を手元へ／動かない：バトルしていない創界神のブレイヴは戻せない |

### BS49-034 凸騎士カブドルム（b04）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分の手札にある神話ブレイヴカード1枚を、コストを支払わずに召喚できる。または、ボイドからコア1個をこのスピリットに置ける。」：①「手札の神話ブレイヴ1枚をノーコスト召喚」か「ボイドからコア1個をこのスピリットに置く」のどちらかを選ぶ（両方任意） | Q&A なし／`CONJUNCTION.md`（「または、」） | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onSummon`（`levels: [1, 2, 3], optional: true`）+ `chooseActionMode`（`modes: [{ label: "手札の神話ブレイヴ1枚を召喚", action: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, optional: true, pick: { sagaOnly: true } } }, { label: "ボイドからコア1個を置く", action: { type: "coreGain", count: 1, to: "self" } }]`）。手本：`BS49-029-e1` | 動く：手札の神話ブレイヴを無償召喚するか、自身にコア+1のどちらかを選べる／動かない：両方を同時には選べない |
| 2 | Lv2・Lv3『このスピリットのアタック時』「相手のスピリット/アルティメット1体を疲労させる。さらに、このターンの間、相手は[ソウルコア]を相手のトラッシュに置けない。」：①相手のスピリット/アルティメット1体を疲労 ②さらに、ターン終了まで相手プレイヤーに「ソウルコアをトラッシュに置けない」制約を付与 | Q&A なし／`CONJUNCTION.md`（「さらに、」） | **WSB-5**（`PlayerRuleDef.noSoulCoreToTrash`）＋既存：`triggered` `onAttack`（`levels: [2, 3]`）+ `sequence`（`exhaust` `count: 1, filter: { kinds: ["spirit", "ultimate"] }`、`timedEffect` `until: "turn", side: "opponent", content: { type: "playerRule", rule: { type: "noSoulCoreToTrash" } }`）。手本：`BS49-033-e2` | 動く：相手1体疲労後、このターン中相手はソウルコアをコスト支払い等でトラッシュに置けない（自身離脱後も継続）／動かない：Lv1では不発、次ターンには解除 |

### BS49-045 クリシュナーガ・イクサト（b03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「相手の手札/手元のカードが合計6枚以上の間、手札にあるこのカードをコスト3にする。」：相手の手札と手元（表裏合算）の合計が6枚以上の間、手札のこのカードのコストを3にする | Q&A なし／`COST_MODEL.md` | **WSB-1**（`costMod.condition` の `AuraCounter` 対応）＋既存：`costMod`（`zone: "hand", mode: "set", value: 3, condition: { count: "opponentHandPlusTegamoto", atLeast: 6 }`）。手本：`BS49-040-e1` | 動く：相手の手札4枚＋手元2枚でコスト3になる／動かない：合計5枚以下では元のコスト5 |
| 2 | Lv1・Lv2『このスピリットの召喚時』「相手のバースト1つを破棄する。さらに、自分の手札にある白の神話ブレイヴカード1枚を、コストを支払わずに召喚できる。」：①相手のバースト1つを破棄 ②さらに、任意で手札の白の神話ブレイヴカード1枚をノーコスト召喚 | Q&A なし／`CONJUNCTION.md`（「さらに、」） | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onSummon`（`levels: [1, 2]`）+ `sequence`（`discardBurst` `count: 1`、`moveCards` `from: "hand", dest: "summon", pay: "free", count: 1, optional: true, pick: { sagaOnly: true, color: "white" }`）。手本：`BS49-040-e2a` | 動く：相手バースト破棄後に手札の白神話ブレイヴを無償召喚（相手バースト不在でも召喚可）／動かない：赤のみの神話ブレイヴは召喚不可 |
| 3 | Lv2『このスピリットのアタック/ブロック時』「自分の神話ブレイヴがあるとき、ターンに1回、相手のスピリット/アルティメット1体を手札かデッキの下に戻す。」：自分の場に神話ブレイヴがあるとき、ターンに1回（個体ごと）、相手のスピリット/アルティメット1体を手札かデッキの下に戻す | Q&A なし／`CONJUNCTION.md`（「ターンに1回、」＝個体ごと） | 既存：`triggered` `onAttackOrBlock`（`levels: [2], oncePerTurn: true`）+ `if`（`cond: { count: { ownBraves: { sagaOnly: true } }, atLeast: 1 }`, `then: { type: "chooseActionMode", modes: [{ label: "手札に戻す", action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] } } }, { label: "デッキの下に戻す", action: { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit", "ultimate"] } } }] }`）。手本：`BS48-044-e2` | 動く：神話ブレイヴありで相手1体を手札かデッキ下へ戻す／動かない：神話ブレイヴ不在・Lv1・同一ターン2回目では不発 |

### BS49-048 聖刻兵スナイパー・ベイク（b03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2『このスピリットの召喚時』「相手のバースト1つを破棄する。さらに、最もコストの高い相手のスピリット/アルティメット1体をデッキの下に戻す。」：①相手のバースト1つを破棄 ②さらに、最もコストの高い相手のスピリット/アルティメット1体をデッキの下に戻す | Q&A なし／`CONJUNCTION.md`（「さらに、」） | 既存：`triggered` `onSummon`（`levels: [1, 2]`）+ `sequence`（`discardBurst` `count: 1`、`return` `to: "deckBottom", count: 1, filter: { highestCost: true, kinds: ["spirit", "ultimate"] }`）。手本：`BS48-045-e1` | 動く：相手バースト破棄後、最高コストの相手1体をデッキ下へ／動かない：最高コスト未満の個体は選べない |
| 2 | Lv2「自分の神話ブレイヴがある間、このスピリットは“【重装甲：赤/紫/黄】このスピリットは、相手の赤/紫/黄のスピリット/ブレイヴ/ネクサス/マジックの効果を受けない”を得る。」：自分の場に神話ブレイヴがある間、Lv2で【重装甲：赤/紫/黄】を得る | `BS49_QA.md` Q7815（汎用【重装甲】編参照） | **WSB-1**（`keyword.condition` の `AuraCounter` 対応）＋既存：`keyword`（`keyword: "heavyArmor", colors: ["red", "purple", "yellow"], levels: [2], condition: { count: { ownBraves: { sagaOnly: true } }, atLeast: 1 }`）。手本：`BS48-044-e3` | 動く：神話ブレイヴありLv2で赤/紫/黄の効果を受けない／動かない：神話ブレイヴが場を離れるかLv1になると重装甲を失う |

### BS49-050 セブンシスターズ アルキュオネー（b03）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「自分の白1色の神話ブレイヴがある間、手札にあるこのカードをコスト5にする。」：自分の場に白1色の神話ブレイヴがある間、手札のこのカードのコストを5にする | Q&A なし／`COST_MODEL.md` | **WSB-1**（`AuraCounter.ownBraves.onlyColor`＋`costMod.condition`）＋既存：`costMod`（`zone: "hand", mode: "set", value: 5, condition: { count: { ownBraves: { sagaOnly: true, onlyColor: "white" } }, atLeast: 1 }`）。手本：`BS49-040-e1` | 動く：白1色神話ブレイヴありでコスト5／動かない：赤/白の混色神話ブレイヴ（`BS49-X07`）のみでは元のコスト8 |
| 2 | Lv1・Lv2『このスピリットのアタック時』「このスピリットのシンボル1つにつき、相手のスピリット1体を好きな順番でデッキの下に戻す。」：このスピリットの現在のシンボル数ぶん、相手のスピリットを好きな順番でデッキの下に戻す | Q&A なし／`CONFIRMED_RULES.md`（シンボル数カウント） | 既存：`triggered` `onAttack`（`levels: [1, 2]`）+ `return`（`to: "deckBottom", count: 0, countCounter: "selfSymbols", filter: { kinds: ["spirit"] }`）。手本：`BS48-045-e2` | 動く：シンボル2つなら相手スピリット2体を好きな順でデッキ下へ（#3を先に解決すれば+1体）／動かない：シンボル0なら戻せない |
| 3 | Lv2『このスピリットのアタック時』「このスピリットに白のシンボル1つを追加する。」：アタック時、このバトル（ターン）の間このスピリットに白シンボル1つを追加（※常在アタック時効果：`symbolAdd` `whileSelfAttacking`） | Q&A なし／既存同文：`BS48-050-e2` | 既存：`symbolAdd`（`levels: [2], whileSelfAttacking: true, color: "white", count: 1`）。手本：`BS48-050-e2` | 動く：Lv2アタック中は白シンボル+1（合計2つになり#2の戻し体数も増加）／動かない：Lv1やアタック外では追加されない |

### BS49-056 西風獣フウジャイウイ（b01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』「自分の手札にある、系統：「想獣」を持つコスト4以下のスピリットカード1枚か、黄1色の神話ブレイヴカード1枚を、コストを支払わずに召喚できる。そうしたとき、自分はデッキから1枚ドローする。」：①任意で手札から「系統『想獣』・コスト4以下のスピリット」または「黄1色の神話ブレイヴ」1枚をノーコスト召喚 ②召喚できたとき1枚ドロー | Q&A なし／`CONJUNCTION.md`（「そうしたとき」） | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onAttack`（`levels: [1, 2, 3]`）+ `pay`（`cost: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, optional: true, pick: { anyOf: [{ cardType: "spirit", family: "想獣", cost: { max: 4 } }, { sagaOnly: true, onlyColor: ["yellow"] }] } }`, `then: { type: "draw", count: 1 }`）。手本：`BS49-053-e1` | 動く：想獣コスト4以下か黄1色神話ブレイヴを無償召喚して1ドロー／動かない：召喚辞退時や対象不在時はドロー不可 |
| 2 | Lv1・Lv2・Lv3「お互い、このスピリットのコアを0個にできない。」：お互いのルール・効果いずれでもこのスピリットのコアを0個にできない（コア1個残る） | Q&A なし／既存同文：`BS49-053-e2` | 既存：`globalConstraint`（`levels: [1, 2, 3], constraint: { type: "minCoresSelf", min: 1 }`）。手本：`BS49-053-e2` | 動く：相手のコアシュートや自分の支払いで0個にできない／動かない：破壊によるトラッシュ送りは防がない |
| 3 | Lv1・Lv2・Lv3「系統：「想獣」を持つ自分のスピリットすべてをBP+1000する。」：自分の系統「想獣」スピリットすべてをBP+1000する | Q&A なし／既存同文：`BS49-054-e2` | 既存：`aura`（`levels: [1, 2, 3], target: "ownAll", filter: { family: "想獣" }, bpDelta: 1000`）。手本：`BS49-054-e2` | 動く：自身を含む自分想獣すべてBP+1000／動かない：想獣でないスピリットは増えない |

### BS49-057 南風獣シェヘブウイ（b01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』「自分の手札にある、系統：「想獣」を持つコスト4以下のスピリットカード1枚か、黄1色の神話ブレイヴカード1枚を、コストを支払わずに召喚できる。そうしたとき、自分はデッキから1枚ドローする。」：`BS49-056` #1 と同一 | Q&A なし／`CONJUNCTION.md` | 既存＋**WS-1**：`BS49-056` #1 と同一構成。手本：`BS49-053-e1` | 動く：対象1枚を無償召喚して1ドロー／動かない：召喚しなかった場合はドローしない |
| 2 | Lv1・Lv2・Lv3「お互い、このスピリットのコアを0個にできない。」：`BS49-056` #2 と同一 | Q&A なし／既存同文：`BS49-053-e2` | 既存：`globalConstraint`（`levels: [1, 2, 3], constraint: { type: "minCoresSelf", min: 1 }`）。手本：`BS49-053-e2` | 動く：コアを0個にできない／動かない：破壊は防がない |
| 3 | 【合体中】Lv3『このスピリットのアタック時』「このスピリットはブロックされない。」：合体中かつLv3のアタック時、このスピリットはブロックされない | Q&A なし／既存同文：`BS48-053-e2` | 既存：`constraint`（`levels: [3], whileCombined: true, whileSelfAttacking: true, constraint: { type: "unblockable" }`）。手本：`BS48-053-e2` | 動く：合体中Lv3アタック時に相手はブロック不可／動かない：非合体時・Lv2以下ではブロックされる |

### BS49-059 天の巫女姫トリックスター（b01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「このカードの軽減シンボルは赤/紫/緑/白/青としても扱う。」：このカードの黄軽減シンボル3つを赤/紫/緑/白/青のシンボルでも軽減できる | Q&A なし／`COST_MODEL.md`／既存同文：`BS49-008-e1` | 既存：`reductionAlsoColor`（`colors: ["red", "purple", "green", "white", "blue"]`）。手本：`BS49-008-e1` | 動く：赤/紫/緑/白/青シンボルでもコスト軽減可／動かない：軽減上限（3）を超えて軽減はできない |
| 2 | Lv1・Lv2『このスピリットの召喚時』「自分のデッキを上から4枚オープンできる。その中の系統：「ウル」を持たない創界神ネクサスカード1枚と、神話ブレイヴカードすべてを手札に加える。残ったカードは好きな順番でデッキの下に戻す。この効果で相手のバーストは発動できない。」：①任意でデッキ上4枚オープン ②系統「ウル」を持たない創界神ネクサスカード1枚と、神話ブレイヴカードすべてを手札に加える ③残りを好きな順でデッキ下へ戻す ④この効果由来の相手バースト発動を抑止 | Q&A なし／`CONJUNCTION.md`／既存同文：`BS49-024-e2` | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onSummon`（`levels: [1, 2]`）+ `suppressOpponentBurst`（`action: sequence([revealOpen(count: 4, optional: true), moveCards(from: "revealed", dest: "hand", count: 1, pick: { cardType: "nexus", nexusKind: "grandwalker", familyExclude: "ウル" }), moveCards(from: "revealed", dest: "hand", count: "all", pick: { sagaOnly: true }), moveCards(from: "revealed", dest: "deckBottom", count: "all")])`）。手本：`BS49-024-e2` | 動く：非ウル創界神1枚＋神話ブレイヴ全回収、相手バースト不発／動かない：「ウル」を持つ創界神（例：`BS49-XX02`）は回収不可 |
| 3 | Lv2「相手のスピリット/アルティメットすべては効果で回復できない。」：Lv2の間、相手のスピリット/アルティメットは効果で回復できない（リフレッシュステップの回復は可） | Q&A なし／既存同文：`BS49-10thX03-e3b` | 既存：`globalConstraint`（`levels: [2], constraint: { type: "cantRefresh", side: "opponent", target: { kinds: ["spirit", "ultimate"] }, by: "effect" }`）。手本：`BS49-10thX03-e3b` | 動く：相手スピリット/アルティメットの効果回復を阻止／動かない：リフレッシュステップ回復とLv1時は止めない |

### BS49-063 神海獣リュウグライド（b05）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | **【読み】** Lv1・Lv2「自分のデッキが効果でオープンされたとき、その中のカード名に「槍」を含む神話ブレイヴカード1枚を、自分の青の創界神ネクサスに直接合体するように、コストを支払わずに召喚できる。」：自分のデッキが効果でオープンされた直後、オープン元の回収・破棄の前に割り込み、その中のカード名に「槍」を含む神話ブレイヴ1枚を自分の青の創界神ネクサスへ直接合体するようにノーコスト召喚できる（1体につき1枚） | Q&A なし／**読み**（デッキオープンへの場の割り込みタイミング・複数体時の枚数） | **WSB-6**（`openedDirectCombineSummon`）＋**WS-1**（`CardPick.sagaOnly`）：`openedDirectCombineSummon`（`levels: [1, 2], pick: { sagaOnly: true, nameIncludes: "槍" }, hostGrandwalker: { side: "own", color: "blue" }, optional: true`）。手本：`BS49-073-e2`（オープン時割り込み型） | 動く：デッキオープン時に「槍」神話ブレイヴを青創界神へ直接合体召喚／動かない：場に青の創界神ネクサスがない・すでにブレイヴ合体済みで枠がないときは召喚不可 |
| 2 | Lv2『このスピリットのアタック時』「相手のデッキを上から2枚破棄する。さらに、このスピリットのシンボルを0にする。」：①相手のデッキ上2枚を破棄 ②さらに、このスピリットのシンボルを0にする（アタック中＝バトル終了時まで） | Q&A なし／`CONJUNCTION.md`（「さらに、」）／既存同文：`BS49-066-e2` | 既存：`triggered` `onAttack`（`levels: [2]`）+ `sequence`（`deckMill` `side: "opponent", count: 2`、`timedEffect` `until: "battleEnd", target: "self", content: { type: "symbolSet", value: 0 }`）。手本：`BS49-066-e2` | 動く：相手デッキ2枚破棄し自身のシンボル0／動かない：Lv1では不発、バトル終了後にシンボル回復 |

### BS49-068 鉄兜の神海賊シロイルカイン（b01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3「このスピリットは、相手のネクサスの効果を受けない。」：相手のネクサス（創界神ネクサス含む）の効果を受けない | Q&A なし／既存同文：`BS49-061-e1` | 既存：`immunity`（`levels: [1, 2, 3], types: ["nexus"]`）。手本：`BS49-061-e1` | 動く：相手ネクサス・創界神ネクサスの効果を受けない／動かない：相手スピリットやマジックの効果は受ける |
| 2 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分のデッキを上から3枚オープンできる。その中のカード名に「神海」を含むコスト3/4のスピリットカードと、カード名に「槍」を含む神話ブレイヴカードを、コストを支払わずに好きなだけ召喚する。残ったカードは破棄する。ただし、『このスピリットの召喚時』効果は発揮できない。」：①任意でデッキ上3枚オープン ②「神海」を含むコスト3/4のスピリットと、「槍」を含む神話ブレイヴを好きなだけノーコスト召喚（召喚時効果なし） ③残りを破棄 | Q&A なし／`CONJUNCTION.md` | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onSummon`（`levels: [1, 2, 3]`）+ `sequence`（`revealOpen` `count: 3, optional: true`、`moveCards` `from: "revealed", dest: "summon", pay: "free", count: "all", upTo: true, skipOnSummon: true, pick: { anyOf: [{ cardType: "spirit", nameIncludes: "神海", costIn: [3, 4] }, { sagaOnly: true, nameIncludes: "槍" }] }`、`moveCards` `from: "revealed", dest: "trash", count: "all"`）。手本：`BS49-061-e2` | 動く：該当スピリット・槍神話ブレイヴを好きなだけ召喚（召喚時不発）し残りを破棄／動かない：コスト5の「神海」スピリットは召喚不可 |
| 3 | Lv1・Lv2・Lv3『このスピリットのアタック時』「このスピリットのシンボルを0にする。」：アタック時、このスピリットのシンボルを0にする | Q&A なし／既存同文：`BS49-066-e2` | 既存：`triggered` `onAttack`（`levels: [1, 2, 3]`）+ `timedEffect`（`until: "battleEnd", target: "self", content: { type: "symbolSet", value: 0 }`）。手本：`BS49-066-e2` | 動く：アタック中シンボル0でライフダメージ0／動かない：バトル終了後にシンボルは元に戻る |

### BS49-072 天空勇士ケン・フェザント（b05）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【召喚条件：自分のライフ2以上】 | アルティメット共通規則 | 既存：`summonCondition`（`ownLifeAtLeast: 2`）。手本：`BS49-073-e1` | 動く：ライフ2以上で召喚可／動かない：ライフ1以下では通常召喚不可 |
| 2 | 「オープンされたこのカードが召喚されるとき、召喚条件を無視する。」：デッキからオープンされて召喚されるときに限り、召喚条件（ライフ2以上）を無視する（手元オープンからの召喚は無視不可） | `BS49_QA.md` Q19566「いいえ、無視できません。これは、デッキからオープンし、その中のカードを召喚するときに、召喚条件を無視できるだけです。」 | 既存：`summonConditionIgnoreSelf`（`from: "revealed"`）。手本：`BS49-073-e2` | 動く：ライフ1でもデッキオープンからの召喚は可能／動かない：オープンして手元にある状態からの召喚はライフ1では不可 |
| 3 | **【読み】** Lv3・Lv4「自分のデッキが効果でオープンされたとき、その中のカード名に「剣」を含む神話ブレイヴカード1枚を、自分の緑の創界神ネクサスに直接合体するように、コストを支払わずに召喚できる。」：自分のデッキが効果でオープンされた直後に割り込み、カード名に「剣」を含む神話ブレイヴ1枚を自分の緑の創界神ネクサスへ直接合体するようにノーコスト召喚できる | Q&A なし／**読み**（`BS49-063` #1 と同じ割り込みタイミング） | **WSB-6**（`openedDirectCombineSummon`）＋**WS-1**：`openedDirectCombineSummon`（`levels: [3, 4], pick: { sagaOnly: true, nameIncludes: "剣" }, hostGrandwalker: { side: "own", color: "green" }, optional: true`）。手本：`BS49-073-e2` | 動く：デッキオープン時に「剣」神話ブレイヴを緑創界神へ直接合体召喚／動かない：緑創界神不在時は召喚不可 |
| 4 | Lv4『このアルティメットのアタック/ブロック時』「相手のトラッシュ/手元にあるカード合計3枚をゲームから除外できる。」：任意で相手のトラッシュ・表向き手元から合計3枚（不足時はあるだけ）をゲームから除外する | Q&A なし／既存同文：`BS49-CP01-e2` | 既存：`triggered` `onAttackOrBlock`（`levels: [4], optional: true`）+ `moveCards`（`side: "opponent", from: "trash", alsoFrom: "tegamoto", dest: "excluded", count: 3`）。手本：`BS49-CP01-e2` | 動く：相手トラッシュ/手元から計3枚を除外／動かない：Lv3では不発、裏向き手元は対象外 |

### BS49-077 砂海商人チンチープ（b02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【召喚条件：自分のライフ2以上】 | アルティメット共通規則 | 既存：`summonCondition`（`ownLifeAtLeast: 2`）。手本：`BS49-073-e1` | 動く：ライフ2以上で召喚可／動かない：ライフ1以下で召喚不可 |
| 2 | Lv3・Lv4『このアルティメットのアタック時』「相手の手元にある表向きのカード2枚を破棄することで、コスト8以下の相手のスピリット1体を破壊する。自分の神話ブレイヴがあるとき、この「コスト破壊効果」はブレイヴのコストを無視できる。」：①任意で相手手元の表向きカード2枚を破棄（コスト） ②相手スピリット1体（コスト8以下）を破壊。自分の場に神話ブレイヴがあるときはブレイヴのコストを無視（`costIgnoringBraves: { max: 8 }`）して選べる | Q&A なし／`CONJUNCTION.md`（「〜ことで、」）／`CONFIRMED_RULES.md`（ブレイヴコスト無視） | 既存：`triggered` `onAttack`（`levels: [3, 4], optional: true`）+ `pay`（`cost: { type: "discard", side: "opponent", from: "tegamoto", faceUpOnly: true, count: 2 }`, `then: { type: "if", cond: { count: { ownBraves: { sagaOnly: true } }, atLeast: 1 }, then: { type: "destroy", count: 1, filter: { kinds: ["spirit"], costIgnoringBraves: { max: 8 } } }, else: { type: "destroy", count: 1, filter: { kinds: ["spirit"], cost: { max: 8 } } } }`）。手本：`BS48-068-e1` | 動く：神話ブレイヴありでコスト6+ブレイヴ4（計10）の合体スピリットを破壊可／動かない：表向き手元が1枚以下だとコスト不成立、神話ブレイヴ不在時は合計コスト10を破壊不可 |

### BS49-078 砂海剣士アキテフティ（b05）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【召喚条件：自分の獣頭アルティメット1体以上】 | アルティメット共通規則 | 既存：`summonCondition`（`ownSpirits: { kinds: ["ultimate"], family: "獣頭", count: 1 }`）。手本：`BS49-074-e1` | 動く：場に獣頭アルティメットがいれば召喚可／動かない：獣頭スピリットのみでは召喚不可 |
| 2 | **【読み】** 「手札にあるこのカードは、【転神】している相手の創界神ネクサスがアタックしたとき、召喚条件を無視して、召喚できる。」：【転神】中の相手創界神ネクサスがアタックしたとき、召喚条件を無視してコストを支払い手札から召喚できる（「コストを支払わずに」の記述がないため有償召喚と読む） | Q&A なし／**読み**（有償召喚の解釈および【転神】アタック誘発の派生タイミング） | **WSB-7**（`TargetFilter.tenshinOnly`＋`freeSummonFromHand` の有償・`ignoreSummonCondition`・転神発火）＋既存：`freeSummonFromHand`（`event: "opponentBattlerAttacked", attackerFilter: { kinds: ["grandwalker"], tenshinOnly: true }, pay: "cost", ignoreSummonCondition: true`）。手本：`BS49-074-e2` | 動く：相手の転神創界神アタック時、獣頭アルティメット不在でもコストを払って召喚可／動かない：通常スピリットのアタック時やコスト不足時は召喚不可 |
| 3 | Lv3・Lv4・Lv5『このアルティメットのブロック時』「ターンに1回、【転神】している相手の創界神ネクサスをブロックしたとき、このアルティメットは回復する。」：ブロック時、相手が【転神】中の創界神ネクサスならターンに1回自身を回復 | Q&A なし／`CONJUNCTION.md`（「ターンに1回、」＝個体ごと） | **WSB-7**（`TargetFilter.tenshinOnly`）＋既存：`triggered` `onBlock`（`levels: [3, 4, 5], oncePerTurn: true`）+ `if`（`cond: { opponentAttacker: { kinds: ["grandwalker"], tenshinOnly: true } }`, `then: { type: "refresh", target: "self" }`）。手本：`BS48-068-e2` | 動く：転神創界神をブロックしたとき1回回復／動かない：通常スピリットをブロックしたときや2回目は回復しない |
| 4 | Lv4・Lv5『相手によるこのアルティメットの破壊時』「ターンに1回、このアルティメットは同じ状態でフィールドに残る。」：相手による破壊時、ターンに1回同じ状態でフィールドに残る | Q&A なし／既存同文：`BS49-076-e2` | 既存：`remainOnField`（`levels: [4, 5], byOpponent: true, on: ["destroy"], oncePerTurn: true, sameState: true`）。手本：`BS49-076-e2` | 動く：Lv4以上で相手破壊時に同じ状態で場に残る（1回のみ）／動かない：Lv3・消滅・バウンス・2回目の破壊では残らない |

### BS49-079 地獄金棒ゴクソツ（b02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【スピリット合体中】『このスピリットのアタック時』「このスピリットをBP+3000する。さらに、自分はデッキから1枚ドローする。」：①このバトル（ターン）の間このスピリットをBP+3000 ②さらに1枚ドロー | Q&A なし／`SAGA_BRAVE.md`／`CONJUNCTION.md` | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"]`）+ `sequence`（`timedEffect` `until: "battleEnd", target: "self", content: { type: "bpMod", delta: 3000 }`、`draw` `count: 1`）。手本：`BS48-073`（`WAVE1_SAGA_PLAN.md`） | 動く：スピリット合体中アタックでBP+3000＋1ドロー／動かない：ブレイヴ単独・ネクサス合体中（非転神）では不発 |
| 2 | 【ネクサス合体中】【神域】『自分のメインステップ』「コスト3以上の自分のスピリットが召喚されたとき、相手のネクサス1つを破壊する。この効果はターンに1回しか使えない。」：創界神ネクサスと合体中、自分のメインステップにコスト3以上の自分スピリットが召喚されたとき、相手ネクサス1つを破壊（ターンに1回・個体ごと） | Q&A なし／`SAGA_BRAVE.md`／`GRANDWALKER.md` | 既存：`fieldEvent`（`event: "ownSpiritSummoned", whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "main", turn: "own", oncePerTurn: true, subjectFilter: { cost: { min: 3 } }`）+ `destroy`（`nexus: "only", count: 1`）。手本：`BS48-074`（`WAVE1_SAGA_PLAN.md`） | 動く：創界神合体中、メインステップにコスト3以上召喚で相手ネクサス1つ破壊／動かない：コスト2以下召喚・アタックステップ中・2回目は不発 |

### BS49-080 儀式霊刃ダルクリス（b07）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | **【読み】** 【スピリット合体中】『このスピリットのアタック時』「カード名に「ドール」を含むスピリットとの合体中、相手の手札/手元にある白のマジックカード/【アクセル】すべてのコストを+2する。」：「ドール」を含むスピリットとの合体中、このスピリットがアタックしている間（バトル終了時まで）、相手の手札/手元の白マジック・【アクセル】のコストを+2する | Q&A なし／**読み**（持続期間の明記がなく常在型『このスピリットのアタック時』＝アタック中と読む） | 既存：`globalConstraint`（`whileCombined: { nameContains: "ドール" }, hostKinds: ["spirit"], whileSelfAttacking: true, constraint: { type: "opponentCardCostMod", zones: ["hand", "tegamoto"], color: "white", cardKind: "magicOrAccel", delta: 2 }`）。手本：`BS49-023-e2a` | 動く：「ドール」合体中アタック時に相手の白マジック/アクセルがコスト+2／動かない：「ドール」以外との合体中・アタック終了後は元に戻る |
| 2 | 【ネクサス合体中】【神域】『相手のターン』〔このネクサスにコア3個以上〕「相手の創界神ネクサスすべては【神技】を発揮できない。」：創界神ネクサスと合体中、相手ターンかつ合体先創界神ネクサスのコアが3個以上の間、相手の創界神ネクサスは【神技】を発揮できない | `BS49_QA.md` Q20678「はい、その通りです。」 | **WSB-8**（`GlobalConstraintDef.noGrandwalkerSkill`）＋既存：`globalConstraint`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", turn: "opponent", minHostCores: 3, constraint: { type: "noGrandwalkerSkill", side: "opponent" }`）。手本：`BS49-088-e2` | 動く：相手ターン・コア3個以上で相手の【神技】がすべて起動不可／動かない：自分ターンやコア2個以下では発揮可、【転神】は止めない |

### BS49-081 巨蟹神刀カニキリ（b02）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【スピリット合体中】『このスピリットのアタック時』「相手のスピリット/アルティメット1体を重疲労させる。さらに、ターンに1回、自分の緑1色の創界神ネクサスがあるとき、このスピリットは回復する。」：①相手のスピリット/アルティメット1体を重疲労 ②さらに、自分の場に緑1色の創界神ネクサスがあるとき、ターンに1回自身を回復 | `BS49_QA.md` Q20679（汎用重疲労参照）／`CONJUNCTION.md` | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"]`）+ `sequence`（`heavyExhaust` `count: 1, filter: { kinds: ["spirit", "ultimate"] }`、`if` `cond: { ownGrandwalker: { onlyColor: "green" } }, oncePerTurn: true, then: { type: "refresh", target: "self" }`）。手本：`BS48-035-e2` | 動く：相手1体を発重疲労＋緑1色創界神ありで1回回復／動かない：混色の緑創界神のみ・2回目アタックでは回復しない |
| 2 | 【ネクサス合体中】【神域】「自分の緑のスピリットすべては、相手の紫のスピリット/アルティメットの効果を受けない。」：創界神ネクサスと合体中、自分の緑のスピリットすべてに「相手の紫のスピリット/アルティメットの効果を受けない」耐性を付与 | Q&A なし／`SAGA_BRAVE.md` | 既存：`immunityGrant`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", filter: { color: "green", kinds: ["spirit"] }, immunity: { colors: ["purple"], types: ["spirit", "ultimate"] }`）。手本：`BS48-078`（`WAVE1_SAGA_PLAN.md`） | 動く：自分の緑スピリットが相手紫スピリット/アルティメット効果を受けない／動かない：紫マジック・ネクサス効果や非緑スピリットは受ける |

### BS49-082 破城斧槍ランパートブレイカー（b06）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【スピリット合体中】『このスピリットのアタック時』「このスピリットの「疲労効果」/「重疲労効果」は、【重装甲】/【超装甲】以外では防げない。」：合体先スピリットがアタックしている間、このスピリットが発揮する疲労・重疲労効果は【重装甲】/【超装甲】以外の耐性（「効果を受けない」等）を貫通する（ただし創界神ネクサスを対象としない効果では創界神ネクサスを疲労できない） | `BS49_QA.md` Q20680「はい、疲労できます。」／Q20681「いいえ、疲労できません。ただし、合体元のスピリットの効果が創界神ネクサスを対象にしていた場合は疲労できます。」 | **WSB-9**（`pierceGrant`）：`pierceGrant`（`whileCombined: true, hostKinds: ["spirit"], whileSelfAttacking: true, includeSelfHost: true, categories: ["exhaust", "heavyExhaust"], pierce: "exceptHeavyOrSuperArmor"`）。手本：`BS48-RV005-e2`（`pierce` の手本） | 動く：完全耐性スピリットを疲労・重疲労できる／動かない：【重装甲：緑】/【超装甲：緑】には防がれる、非対象種別の創界神は疲労不可 |
| 2 | 【ネクサス合体中】【神域】『自分のアタックステップ』〔このネクサスにコア4個以上〕「お互い、効果名に「界放」を含む効果以外で、スピリット/アルティメット/創界神ネクサスのコアを移動できない。」：創界神ネクサス合体中、自分のアタックステップかつ合体先コア4個以上の間、お互い【界放】を含む効果以外でのスピリット/アルティメット/創界神ネクサスのコア移動を禁止（破壊に伴うルール処理のリザーブ戻しは可） | `BS49_QA.md` Q20682「いいえ、できません。」／Q20683「はい、できなくなります。」／Q20684「はい、移動できます。」／Q20685「いいえ、破壊されたスピリット上のコアは、通常通り、そのカードがトラッシュに置かれるときに、持ち主のリザーブに置かれます。」／Q20686「はい、残せます。」 | **WSB-10**（`coresProtected` 拡張）：`globalConstraint`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "own", minHostCores: 4, constraint: { type: "coresProtected", bothSides: true, includeGrandwalkers: true, exceptKeywordNameContains: "界放" }`）。手本：`BS49-033-e3` | 動く：自分アタックステップに【神技】・コアシュート・フィールド残存のコア移動を禁止、【界放】と破壊処理は許可／動かない：コア3個以下や相手ターンは制限なし |

### BS49-083 神龍甲笛バガヴァット・ギーター（b06）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【スピリット合体中】『このスピリットのアタック/ブロック時』「ターンに1回、相手のスピリット/アルティメット1体を手札に戻す。または、ボイドからコア1個をこのスピリットに置く。」：ターンに1回（個体ごと）、「相手スピリット/アルティメット1体を手札に戻す」か「ボイドからコア1個をこのスピリットに置く」のどちらか1つを行う | `BS49_QA.md` Q20689「いいえ、使えません。この効果は、「相手のスピリット/アルティメット1体を手札に戻す」か「ボイドからコア1個をこのスピリットに置く」、どちらか1つをターンに1回行える効果です。」 | 既存：`triggered` `onAttackOrBlock`（`whileCombined: true, hostKinds: ["spirit"], oncePerTurn: true`）+ `chooseActionMode`（`modes: [{ label: "手札に戻す", action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] } } }, { label: "コア+1", action: { type: "coreGain", count: 1, to: "self" } }]`）。手本：`BS48-044-e2` | 動く：アタックまたはブロック時にどちらか1つを実行／動かない：アタック時に戻した後、同ターンブロック時にコア+1は不可 |
| 2 | 【ネクサス合体中】【神域】「このネクサスと系統：「甲竜」を持つ自分のスピリットが発揮する「相手のスピリット/アルティメットを手札に戻す」効果は、「フィールドに残る」効果以外では防げない。」：合体先の創界神ネクサスと自分の系統「甲竜」スピリット（場の個体のみ、手札のカード効果は対象外）が発揮する手札バウンスは、「フィールドに残る」効果以外の耐性を貫通する | `BS49_QA.md` Q20687「はい、手札に戻せます。」／Q20688「いいえ、手札に戻せません。ただし、効果を発揮したスピリットの効果が創界神ネクサスを対象にしていた場合は手札に戻せます。」／Q20690「いいえ、戻せません。この効果は、このネクサスと、系統：「甲竜」を持つスピリットが対象なので、スピリットカードで発揮する効果は対象に含まれません。」 | **WSB-9**（`pierceGrant`＋`exceptRemainOnField`）：`pierceGrant`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", includeSelfHost: true, sourceFilter: { kinds: ["spirit"], family: "甲竜" }, categories: ["bounceToHand"], pierce: "exceptRemainOnField"`）。手本：`BS48-RV005-e2` | 動く：甲竜スピリットの手札戻しが【重装甲】を貫通、フィールド残存効果では残せる／動かない：手札の甲竜カードの【アクセル】や非甲竜スピリットの効果は貫通しない |

### BS49-084 天霊王杖ウアス・セプター（b08）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「合体している間、このブレイヴをコスト0にする。」：スピリット/アルティメット/創界神ネクサスと合体中、このブレイヴ自身のコストを0として扱う | Q&A なし／`SAGA_BRAVE.md`／`COST_MODEL.md` | 既存：`globalConstraint`（`whileCombined: true, hostKinds: ["ultimate", "grandwalker"], constraint: { type: "braveCostAs", value: 0, selfOnly: true }`）。手本：`SD26-X02`（`globalConstraint.ts:63`） | 動く：コスト5アルティメットと合体しても合計コスト5のまま／動かない：スピリット状態のときは元のコスト5 |
| 2 | 【アルティメット合体中】『このアルティメットのアタック時』「このアルティメットが黄1色のとき、自分のライフのコア1個をボイドに置くことで、このアルティメットは相手の効果を受けない。」：合体先アルティメットが黄1色のとき、任意で自分ライフ1個をボイドに置くことで、このバトル（アタック）の間相手の効果を受けない | Q&A なし／`CONJUNCTION.md`（「〜ことで、」） | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["ultimate"]`）+ `if`（`cond: { self: { onlyColor: "yellow" } }`, `then: { type: "pay", cost: { type: "removeCores", from: "life", count: 1, to: "void", optional: true }, then: { type: "timedEffect", until: "battleEnd", target: "self", content: { type: "immunity", types: ["spirit", "ultimate", "brave", "nexus", "magic"] } } }`）。手本：`BS49-071-e2` | 動く：黄1色アルティメット合体中、ライフ1ボイドで完全耐性／動かない：混色アルティメット時やライフ0では不発 |
| 3 | 【ネクサス合体中】【神域】「相手の創界神ネクサスすべてのシンボルを黄として扱い、この効果以外でシンボルの色は変更されない。さらに、そのシンボルをお互いのシンボルとして扱う。」：相手創界神ネクサスすべてのシンボルを黄に置換（神シンボルとして扱えず、他の色変更・色追加を無効化）し、お互いの軽減・参照シンボルとして扱う（創界神ネクサス自身の色は変わらない） | `BS49_QA.md` Q20691「はい、発揮できます。この効果で創界神ネクサスの色は変更されず、シンボルの色だけ黄に変更されます。」／Q20692「はい、黄のシンボルとしてコストを軽減できます。」／Q20693「はい、黄のシンボルとしてコストを軽減できます。神シンボルとしては軽減できません。」／Q20694「いいえ、この効果以外でシンボルの色は変更されなくなるので、扱えません。」 | **WSB-11**（`nexusSymbolControl` 拡張）：`nexusSymbolControl`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", target: "opponentGrandwalkers", replaceColor: "yellow", lockColor: true, mutual: true`）。手本：`effectDefSymbol.ts:97` | 動く：相手の創界神シンボルで自分も相手も黄軽減可、神軽減不可、相手の「赤としても扱う」を封じる／動かない：相手創界神のカード色自体は変わらず【神技】等も通常通り |

### BS49-085 荒波霊刃アラナミ（b06）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【スピリット合体中】『このスピリットのアタック/ブロック時』「系統：「地竜」/「海首」を持つスピリットとの合体中、ターンに1回、自分の創界神ネクサス1つを疲労させることで、このスピリットは回復する。」：「地竜」または「海首」を持つスピリットとの合体中、ターンに1回（個体ごと）、自分の回復状態の創界神ネクサス1つを疲労させることで自身を回復 | Q&A なし／`CONJUNCTION.md`（「〜ことで、」「ターンに1回、」） | 既存：`triggered` `onAttackOrBlock`（`whileCombined: { family: ["地竜", "海首"] }, hostKinds: ["spirit"], oncePerTurn: true, optional: true`）+ `pay`（`cost: { type: "exhaust", side: "own", grandwalkerOnly: true, count: 1 }`, `then: { type: "refresh", target: "self" }`）。手本：`BS49-066-e3` | 動く：地竜/海首合体中に自分創界神1つ疲労させて自身回復（1回のみ）／動かない：創界神がすべて疲労中・系統不一致・2回目は不発 |
| 2 | 【ネクサス合体中】【神域】『相手のアタックステップ』「相手のスピリット/アルティメットがアタックするとき、相手は、相手のリザーブのコア1個を相手のトラッシュに置かなければアタックできない。この効果は重複しない。」：相手アタックステップ中、相手のスピリット/アルティメットがアタックするときリザーブから1個トラッシュ送り強制（プレイヤー対象のためスピリット耐性を貫通、重複不可） | `BS49_QA.md` Q20695「はい、この効果はプレイヤーを対象にしている効果なので置かなければアタックできません。」 | **WSB-12**（`attackRequiresCoreToll.noStack`）＋既存：`globalConstraint`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "opponent", constraint: { type: "attackRequiresCoreToll", side: "opponent", count: 1, filter: { kinds: ["spirit", "ultimate"] }, noStack: true }`）。手本：`BS13-043`（`constraints.ts:854`） | 動く：相手リザーブ1個トラッシュでアタック可、耐性持ちでも支払い必要、2枚並んでも1個のみ／動かない：リザーブ0個ではアタック不可 |

### BS49-086 アレスの甲殻神殿（b07）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 「このカードは系統：「天渡」を持つ。」：手札・デッキ・フィールド・トラッシュ等すべてで系統「天渡」を持つ | Q&A なし／既存同文：`BS49-088-e1` | 既存：カードデータ `families: ["天渡"]`。手本：`BS49-088-e1` | 動く：系統「天渡」参照の《神託》やオープン回収にヒットする／動かない：他の系統としては扱わない |
| 2 | Lv1・Lv2『このネクサスの配置時』「ボイドからコア1個を自分のリザーブに置く。さらに、ボイドからコア1個を、系統：「殻人」を持つ自分のスピリットに置く。」：①ボイドからコア1個を自分リザーブに置く ②さらに、ボイドからコア1個を系統「殻人」を持つ自分スピリット1体に置く | Q&A なし／`CONJUNCTION.md`（「さらに、」） | 既存：`triggered` `onDeploy`（`levels: [1, 2]`）+ `sequence`（`coreGain` `count: 1, to: "reserve"`、`coreGain` `count: 1, to: "ownSpirit", filter: { family: "殻人" }`）。手本：`BS49-089-e1` | 動く：リザーブ+1＋殻人スピリット1体に+1／動かない：殻人スピリットがいなくてもリザーブ+1は実行される |
| 3 | Lv2「自分のカード名：「創界神アレス」がある間、相手の赤/紫/白の創界神ネクサスの【神技】/【転神】で指定されたコアの数を+1する。」：自分の場に「創界神アレス」がある間、相手の赤/紫/白の創界神ネクサスの【神技】・【転神】の指定コア数を+1する（分岐型【神技：3/5】が【神技：4/6】になると3個/5個の条件を満たせず発揮不可） | `BS49_QA.md` Q22988「はい、その通りです。」／Q22989「「創界神ゼウス」の【神技】は、ボイドに置くコアが3個か5個のとき、それぞれ効果を発揮するので、【神技：4/6】になった場合、効果を発揮することができません。」／Q22990「はい、その通りです。」 | **WSB-13**（`grandwalkerSkillCostMod` の色・条件・転神対応）：`grandwalkerSkillCostMod`（`levels: [2], side: "opponent", colors: ["red", "purple", "white"], delta: 1, includeTenshin: true, condition: { ownFieldHasName: "創界神アレス" }`）。手本：`BS49-092-e2` | 動く：創界神アレスありLv2で相手赤/紫/白創界神の【神技】・【転神】が+1、ゼウス【神技：3/5】は発揮不可／動かない：緑/黄/青の創界神やアレス不在・Lv1では変わらない |

### BS49-RV002 水龍王リヴァイア（b01）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットの召喚時』「自分のデッキを上から4枚オープンできる。その中の神託条件に系統：「古竜」がある創界神ネクサスカード1枚と、赤の神話ブレイヴカード1枚を手札に加える。残ったカードは好きな順番でデッキの下に戻す。」：①任意でデッキ上4枚オープン ②《神託》条件に系統「古竜」がある創界神ネクサス1枚と、赤の神話ブレイヴ1枚を手札に加える ③残りを好きな順でデッキ下へ戻す | Q&A なし／`GRANDWALKER.md` | 既存＋**WS-1**（`CardPick.sagaOnly`）：`triggered` `onSummon`（`levels: [1, 2, 3]`）+ `sequence`（`revealOpen` `count: 4, optional: true`、`moveCards` `from: "revealed", dest: "hand", count: 2, picks: [{ cardType: "nexus", nexusKind: "grandwalker", oracleFamily: "古竜" }, { sagaOnly: true, color: "red" }]`、`moveCards` `from: "revealed", dest: "deckBottom", count: "all"`）。手本：`BS49-CP01-e1` | 動く：古竜神託の創界神1枚＋赤神話ブレイヴ1枚回収し残りをデッキ下へ／動かない：古竜が神託条件にない創界神は対象外 |
| 2 | Lv3『このスピリットのアタック時』「コア3個以下の相手のスピリット1体を破壊できる。そうしたとき、自分のトラッシュにある系統：「古竜」を持つスピリットカード1枚を手札に戻す。」：①任意でコア3個以下の相手スピリット1体を破壊 ②破壊できたら、自分トラッシュの系統「古竜」スピリット1枚を手札に戻す | Q&A なし／`CONJUNCTION.md`（「そうしたとき」） | 既存：`triggered` `onAttack`（`levels: [3]`）+ `pay`（`cost: { type: "destroy", count: 1, optional: true, filter: { kinds: ["spirit"], maxCores: 3 } }`, `then: { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: "spirit", family: "古竜" } }`）。手本：`BS49-006-e2` | 動く：コア3以下相手破壊→トラッシュの古竜スピリット1枚回収／動かない：Lv2以下や破壊失敗時は回収不可 |

### BS49-RV007 虚海獣エメヒドラル（b05）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2「自分の赤シンボルがある間、お互いのライフは、ターンごとに、【転神】している創界神ネクサス1つから1しか減らされない。」：自分の場に赤シンボルがある間、お互いのライフはターンごとに、各【転神】中創界神ネクサス1つにつき最大1までしか減らない | Q&A なし／`CONFIRMED_RULES.md`（`lifeGuard`） | **WSB-7**（`lifeGuard.sourceFilter`＋`tenshinOnly`）：`globalConstraint`（`levels: [1, 2], condition: { ownSymbolsAtLeast: { color: "red", count: 1 } }, constraint: { type: "lifeGuard", maxPerTurn: 1, per: "spiritOrNexus", bothSides: true, sourceFilter: { kinds: ["grandwalker"], tenshinOnly: true } }`）。手本：`BS49-RV006-e2` | 動く：赤シンボルありでシンボル2つの転神創界神のアタックでもライフ1しか減らない／動かない：赤シンボル不在時や通常スピリットからのダメージは制限しない |
| 2 | Lv2 フラッシュ『相手のアタックステップ』「自分のスピリットのコア1個を自分のトラッシュに置くことで、「ブロックされない」効果を持つ相手のスピリット/アルティメット1体を破壊する。この効果は【重装甲】/【超装甲】以外では防げない。」：①相手アタックステップのフラッシュで自分スピリットのコア1個をトラッシュへ置く（コスト） ②「ブロックされない」効果を持つ相手スピリット/アルティメット1体を破壊（【重装甲】/【超装甲】以外の耐性を貫通。ブロックされない効果が一時発揮中の個体も対象だが、発揮前で未適用・相手効果でブロック不可は対象外） | `BS49_QA.md` Q7845「いいえ、破壊できません。」／Q7846「はい、破壊できます。」／Q7847「いいえ、破壊できません。」 | 既存：`activated`（`levels: [2], timing: "flash", phaseTurn: { phase: "attack", turn: "opponent" }`）+ `pay`（`cost: { type: "removeCores", from: "ownSpirit", count: 1, to: "trash" }`, `then: { type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"], hasUnblockableEffectOrActive: true }, pierce: "exceptHeavyOrSuperArmor" }`）。手本：`BS43-u01.json`（`hasUnblockableEffectOrActive`） | 動く：「ブロックされない」効果を持つ/発揮中の相手を完全耐性貫通で破壊／動かない：【重装甲：青】持ちや「ブロックされない」未発揮個体は破壊不可 |

### BS49-X07 銀河星剣グランシャリオ（b08）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【スピリット合体中】【界放：1】『このスピリットのアタック時』「自分の創界神ネクサスのコア1個をこのスピリットに置くことで、相手のバースト1つを破棄する。」：相手のバーストが存在するとき、任意で自分の創界神ネクサスのコア1個をこのスピリットに置くことで、相手のバースト1つを破棄する（相手バースト不在時はコア移動不可） | `BS49_QA.md` Q20696「赤/白のブレイヴです。」／Q20697「はい、手札やトラッシュにあるときも2色のカードになります。」／Q20699「相手のバーストを破棄できないので、自分の創界神ネクサスのコア1個をこのスピリットに置くこともできません。」／Q20700「はい、置けます。」 | 既存：`triggered` `onAttack`（`whileCombined: true, hostKinds: ["spirit"], keyword: "kaiho", optional: true`）+ `pay`（`cost: { type: "takeGrandwalkerCores", pick: { side: "own" }, count: 1, to: "self" }`, `then: { type: "discardBurst", count: 1, requireCandidate: true }`）。手本：`BS49-X01-e2` | 動く：相手バーストあり時に創界神コア1個移動してバースト破棄／動かない：相手バースト不在時はコアを置けない |
| 2 | 【ネクサス合体中】【神域】『自分のアタックステップ』〔重複不可、このネクサスにコア4個以上〕「系統：「光導」を持つ本来のコストが5以上の自分のスピリットすべてをBP+5000し、赤シンボル1つを追加する。」：創界神ネクサス合体中、自分アタックステップかつ合体先コア4個以上の間、系統「光導」・印刷コスト5以上の自分スピリットすべてにBP+5000と赤シンボル+1（重複不可） | `BS49_QA.md` Q20701「いいえ、追加されません。本来のコストとは、効果や合体しているブレイヴのコストを無視し、カードに書かれているコストを指します。」 | 既存：`aura`（`whileCombined: true, hostKinds: ["grandwalker"], ability: "domain", phase: "attack", turn: "own", minHostCores: 4, noStack: true, target: "ownAll", filter: { family: "光導", minPrintedCost: 5 }, bpDelta: 5000`）+ `symbolAddGrant`（同条件、`color: "red", count: 1`）。手本：`BS49-X03-e2a` | 動く：印刷コスト5以上の光導スピリットがBP+5000・赤シンボル+1（2枚合体でも重複しない）／動かない：印刷コスト4にブレイヴ合体で合計6になっても対象外 |

### BS49-X09 創界神クリシュナ（b07）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2「このネクサスのシンボルは白としても扱う。」：この創界神ネクサスの神シンボルを白シンボルとしても扱う | Q&A なし／`GRANDWALKER.md` | 既存：`colorAs`（`levels: [1, 2], colors: ["white"], ability: null`）。手本：`BS48-X08-e1` | 動く：白軽減に使える／動かない：他の色軽減には使えない |
| 2 | 【転神：2】Lv1・Lv2 フラッシュ『相手のアタックステップ』〔このネクサスのコア2個をボイドに置く〕「このバトルの間、このネクサスは、Lv1/Lv2BPが3000のスピリットとしても扱い、創界神ネクサス以外では破壊されない。」：相手アタックステップのフラッシュでコア2個をボイドに置き、このバトルの間Lv1/Lv2 BP3000のスピリットとしても扱う（創界神ネクサス以外で破壊されない） | `BS49_QA.md` Q23014（汎用【転神】編参照） | 既存：`activated`（`ability: null, keyword: "tenshin", timing: "flash", phaseTurn: { phase: "attack", turn: "opponent" }, levels: [1, 2]`）+ `pay`（`cost: { type: "grandwalkerCores", count: 2 }`, `then: { type: "tenshin", bp: 3000, until: "battleEnd" }`）。手本：`BS48-X08-e2` | 動く：相手アタックステップのフラッシュで転神しBP3000ブロッカーになる、バトル終了時に解除／動かない：自分アタックステップでは起動不可 |
| 3 | 【神技：3】Lv2 フラッシュ『お互いのアタックステップ』〔このネクサスのコア3個をボイドに置く〕「このネクサスか、系統：「甲竜」を持つ自分のスピリット1体を回復させる。」：お互いのアタックステップのフラッシュでコア3個をボイドに置き、このネクサス自身か系統「甲竜」を持つ自分スピリット1体を回復させる | Q&A なし／`GRANDWALKER.md` | 既存：`activated`（`ability: "skill", timing: "flash", phaseTurn: { phase: "attack", turn: "both" }, levels: [2]`）+ `pay`（`cost: { type: "grandwalkerCores", count: 3 }`, `then: { type: "chooseActionMode", modes: [{ label: "このネクサスを回復", action: { type: "refresh", target: "self" } }, { label: "甲竜スピリット1体を回復", action: { type: "refresh", count: 1, filter: { family: "甲竜" } } }] }`）。手本：`BS48-X09-e3` | 動く：コア3個ボイドで自身（疲労中の創界神）または甲竜スピリット1体を回復／動かない：Lv1（コア2個以下）では起動不可 |

### BS49-XX01 聖剣刃龍ゴウ・グレン（b04）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | Lv1・Lv2・Lv3『このスピリットのアタック時』「自分のスピリット/創界神ネクサスのブレイヴ1つを分離させ、このスピリットに合体できる。その後、このスピリットのBP以下の相手のスピリット/アルティメット1体を破壊する。この効果は【重装甲】/【超装甲】以外では防げない。」：①任意で自分のスピリットまたは創界神ネクサスに合体中のブレイヴ1つを分離してこのスピリットに合体 ②その後、このスピリットの現在のBP以下の相手スピリット/アルティメット1体を破壊（【重装甲】/【超装甲】以外の耐性を貫通。合体しなかった場合でも破壊は実行、BP比較は破壊直前の値） | `BS49_QA.md` Q7872「はい、破壊できます。」／Q7873「いいえ、破壊できません。」／`CONJUNCTION.md`（「その後、」） | 計画済み **WS-13**（`transferGrandwalkerBraveToSelf` に自分スピリット上のブレイヴも候補追加）＋既存：`triggered` `onAttack`（`levels: [1, 2, 3]`）+ `sequence`（`transferGrandwalkerBraveToSelf` `includeOwnSpirits: true, optional: true`、`destroy` `count: 1, filter: { maxBpOfSelf: true, kinds: ["spirit", "ultimate"] }, pierce: "exceptHeavyOrSuperArmor"`）。手本：`BS49-X01-e1` | 動く：自分スピリット/創界神からブレイヴを移し合体後のBP以下を完全耐性貫通で破壊（移さなくても破壊実行）／動かない：【重装甲：赤】持ちやBP超過の相手は破壊不可 |
| 2 | 【界放：2】Lv2・Lv3『このスピリットのアタック時』「自分の赤の創界神ネクサスのコア2個をこのスピリットに置くことで、自分の赤1色のスピリット1体につき、このスピリットをBP+5000する。」：任意で自分の赤の創界神ネクサスからコア2個をこのスピリットに置くことで、自分の赤1色のスピリット1体につきこのバトル（ターン）の間BP+5000（#1より先に解決して破壊BP上限を上げられる） | Q&A なし／`CONJUNCTION.md`（「〜ことで、」） | 既存：`triggered` `onAttack`（`levels: [2, 3], keyword: "kaiho", optional: true`）+ `pay`（`cost: { type: "takeGrandwalkerCores", pick: { side: "own", color: "red" }, count: 2, to: "self" }`, `then: { type: "timedEffect", until: "battleEnd", target: "self", content: { type: "bpMod", delta: 5000, countCounter: { ownSpirits: { onlyColor: "red" } } } }`）。手本：`BS49-X01-e2` | 動く：赤創界神コア2個移動→自分赤1色スピリット数×BP+5000／動かない：Lv1・赤創界神にコア2個未満では不発、混色スピリットは数えない |

### BS49-XX02 創界神グレン（b08）
| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|---|---|---|---|---|
| 1 | 【神技：3】Lv1・Lv2 フラッシュ『お互いのアタックステップ』〔このネクサスのコア3個をボイドに置く〕「BP6000以下の相手のスピリット/アルティメット1体を破壊する。または、相手のネクサス1つを破壊する。」：お互いのアタックステップのフラッシュでコア3個をボイドに置き、「BP6000以下の相手スピリット/アルティメット1体破壊」か「相手ネクサス1つ破壊」を選ぶ | Q&A なし／`CONJUNCTION.md`（「または、」） | 既存：`activated`（`ability: "skill", timing: "flash", phaseTurn: { phase: "attack", turn: "both" }, levels: [1, 2]`）+ `pay`（`cost: { type: "grandwalkerCores", count: 3 }`, `then: { type: "chooseActionMode", modes: [{ label: "BP6000以下を破壊", action: { type: "destroy", count: 1, filter: { maxBp: 6000, kinds: ["spirit", "ultimate"] } } }, { label: "ネクサス1つを破壊", action: { type: "destroy", nexus: "only", count: 1 } }] }`）。手本：`BS49-X10-e2` | 動く：コア3個ボイドでBP6000以下1体か相手ネクサス1つを破壊／動かない：コア2個以下では起動不可 |
| 2 | 【神域】Lv2 フラッシュ『自分のアタックステップ』「系統：「古竜」を持つ自分のスピリットがアタックしているとき、このネクサスを疲労させることで、フィールド以外で効果発揮中の相手の白のマジック/【アクセル】の効果すべてを無効にする。」：自分アタックステップに系統「古竜」スピリットがアタック中、このネクサスを疲労させることで、現在フィールド以外（手札・手元・トラッシュ等）で効果発揮中の相手の白のマジック/【アクセル】の効果すべてを無効化（一度無効化された効果は本ネクサス離脱・Lv低下後も無効のまま、発揮後に新たに使用される白マジック/アクセルは通常通り発揮可） | `BS49_QA.md` Q23018「はい、その通りです。」／Q23019「いいえ、なりません。この効果で無効にされた効果はこのネクサスが破壊されたり、Lv1になっても、無効になったままです。」／Q23020「はい、発揮できます。このネクサスの【神域】は効果を発揮するときに、効果発揮中の白のマジック/【アクセル】の効果を無効にするだけです。」 | **WSB-14**（`negateActiveMagicOrAccel` 拡張＋`ActivatedCondition.ownAttackerMatches`）：`activated`（`ability: "domain", timing: "flash", phaseTurn: { phase: "attack", turn: "own" }, levels: [2], condition: { ownAttackerMatches: { kinds: ["spirit"], family: "古竜" } }`）+ `pay`（`cost: { type: "exhaust", target: "self" }`, `then: { type: "negateActiveMagicOrAccel", side: "opponent", color: "white", count: "all", excludeField: true }`）。手本：`BS46-030-e1` | 動く：古竜アタック中に疲労させて発揮中の相手白マジック（白晶防壁等）をすべて無効化、直後にこのネクサスがLv1になっても無効維持／動かない：古竜以外がアタック中・すでに疲労中・後に使われた白マジックは無効にならない |

---

## 「読み」の印を付けた行の一覧（計4行）

Q&A の裏付けが無く、効果文と既存カードからも一意に決まらない仕様の判断箇所：

1. **`BS49-063` #1（神海獣リュウグライド）**：自分のデッキオープン時、オープン元の回収・破棄の前に割り込んで「槍」神話ブレイヴ1枚を青創界神へ直接合体召喚するタイミングおよび複数体並んだときの枚数（1体につき1枚）。
2. **`BS49-072` #3（天空勇士ケン・フェザント）**：`BS49-063` #1 と同じく、デッキオープン時に割り込んで「剣」神話ブレイヴ1枚を緑創界神へ直接合体召喚するタイミング・複数体時の枚数。
3. **`BS49-078` #2（砂海剣士アキテフティ）**：【転神】している相手創界神ネクサスのアタック時に手札から召喚する効果について、「コストを支払わずに」の文言がないため有償召喚と解釈し、アタック宣言時の派生タイミングで解決する点。
4. **`BS49-080` #1（儀式霊刃ダルクリス）**：『このスピリットのアタック時』のコスト+2に「このバトルの間／このターンの間」の明記がないため、常在型『このスピリットのアタック時』効果（アタックしている間＝バトル終了時まで）と解釈した点。

## 合計検算

- **対象カード数**：30枚
- **効果文の節数**：73節（2+2+2+2+2 + 3+2+3+3+3 + 3+2+3+4+2 + 4+2+2+2+2 + 2+3+2+3+2 + 2+2+3+2+2 = 73）
- **「読み」の印**：4行
