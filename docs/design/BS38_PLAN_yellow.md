# BS38 処理順の表：黄

- 対象（7枚）：BS38-032 BS38-037 BS38-038 BS38-056 BS38-RV033 BS38-RV039 BS38-RVX05（`data/staging/BS38.json` の未実装 88枚のうち黄 7枚。全 14節）。
- 公式Q&A（`docs/design/BS38_QA.md`・`docs/design/TWELVE_GODS_GENERIC_QA.md`）と `docs/design/CONFIRMED_RULES.md` に照合済み。Q&A・確定規則・同文面の既存実装で決まらない行だけ読み欄の冒頭に **読み** を付けた（黄では 0行）。
- 全カード共通：「スピリット」はアルティメットに当たらず、「スピリット/アルティメット」だけ当たる（CONFIRMED_RULES 242行）。「さらに」は同時、「その後」は前後、「この効果発揮後」は派生効果をすべて解決してから（CONFIRMED_RULES 104〜111行）。書かれていない制限は足さない。

## BS38-032 メロフーリン（スピリット／黄／コスト0）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| :-- | :-- | :-- | :-- | :-- |
| 032-1 | 「Lv1･Lv2･Lv3『このスピリットのアタック/ブロック時』バトル終了時、このスピリットを破壊する」：全Lv。アタックまたはブロックしたとき、そのバトルの終了時にこのスピリットを破壊する予約を張る | 効果文。Q6131「はい、その通りです。」CONFIRMED_RULES 20行 | 既存 `triggered`（`onAttack`・`onBlock`・levels [1,2,3]）＋`atBattleEnd`（`destroy` target self） | —（既存） |
| 032-2 | 「Lv2･Lv3『このスピリットの破壊時』自分のトラッシュにある系統：「神皇」を持つスピリットカード1枚を手札に戻す」：Lv2〜3。破壊待機時、自分のトラッシュの「神皇」スピリットカード1枚を手札に戻す | 効果文。CONFIRMED_RULES 20・157行 | 既存 `triggered`（`onDestroy`・levels [2,3]）＋`moveCards`（from trash・dest hand・count 1・pick cardType spirit + family "神皇"） | —（既存） |

## BS38-037 庚の金猿カンダマダン（スピリット／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| :-- | :-- | :-- | :-- | :-- |
| 037-1 | 「Lv1･Lv2･Lv3 このスピリットの色とシンボルは青としても扱う」：全Lvの継続。黄であると同時に青としても扱い、軽減に使えるのは1シンボルにつきどちらか1色のみ | 効果文。Q6138「いいえ、黄であると同時に青としても扱います。」Q6139「いいえ、軽減できるのはどちらか1つの色だけです。」CONFIRMED_RULES 55行 | 既存 `colorAs`（levels [1,2,3]・color blue）＋`symbolAs`（levels [1,2,3]・color blue） | —（既存） |
| 037-2 | 「Lv1･Lv2･Lv3 自分の手札にある[申の十二神皇ハヌマーリン]を召喚するとき、自分の手元のカード1枚につき、そのコストを-1する」：全Lvの継続。手札の[申の十二神皇ハヌマーリン]の召喚コストを、自分の手元のカード枚数ぶん軽減する（-1/枚） | 効果文。CONFIRMED_RULES 55行 | 既存の `costMod`（`shared/cost.ts` の `countCostModCounter`）は `opponentFieldColors`・`ownFamily`・`ownNameIncludes` のみで、自分の手元枚数を数えるカウンタが無い。足りない部品：`costMod` への `ownTegamotoCards` カウンタ追加（組み合わせで書けない理由：手元の枚数に比例した動的コスト変更を固定値の `costMod` で書けない） | 動く：手元にカードが3枚あるとき手札の[申の十二神皇ハヌマーリン]の召喚コストが-3される／動かない：手元にカードが0枚のときは軽減されず、別名のスピリットにも適用されない |

## BS38-038 美食の妖精カノコ（スピリット／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| :-- | :-- | :-- | :-- | :-- |
| 038-1 | 「【Sバースト：相手のスピリット/アルティメットのアタック後】このスピリットカードをコストを支払わずに召喚する」：相手のスピリット/アルティメットのアタック後に発動し、自身を無償召喚する | 効果文。Q6140（汎用編参照）。CONFIRMED_RULES 242行 | 既存 `burst`（sBurst true・event `anySpiritAttacked`・subjectSide opponent・subjectKinds [spirit, ultimate]）＋`summonSelf` | —（既存） |
| 038-2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』自分はデッキから1枚ドローする。系統：「漂精」を持つ自分のスピリット/アルティメット1体につき、この効果でドローする枚数を+1枚する」：全Lv。召喚時、1枚＋自分の「漂精」スピリット/アルティメット体数ぶんドローする（1回のドロー） | 効果文。CONFIRMED_RULES 20・242行 | 既存 `triggered`（`onSummon`・levels [1,2,3]）＋`draw`（count 1・bonusCounter ownFamily "漂精" + kinds [spirit, ultimate]） | —（既存） |
| 038-3 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』このターンの間、相手のスピリット1体をBP-6000する。この効果でBP0になったスピリットを破壊する」：Lv2〜3。アタックまたはブロック時、このターンの間、相手スピリット1体をBP-6000し、この効果でBP0になれば破壊する | 効果文。CONFIRMED_RULES 20・242行 | 既存 `triggered`（`onAttack`・`onBlock`・levels [2,3]）＋`timedEffect`（count 1・bp -6000・until turnEnd・destroyIfBpZero true） | —（既存） |

## BS38-056 極天姫ヒフミ（アルティメット／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| :-- | :-- | :-- | :-- | :-- |
| 056-1 | 「【Sバースト：自分のライフ減少後】このターンの間、相手のスピリット/アルティメットすべてはアタック/ブロックできない。この効果発揮後、このアルティメットカードをコストを支払わずに召喚する」：自分のライフ減少後に発動し、このターンの間、相手スピリット/アルティメットすべてにアタック不可・ブロック不可を付与し、派生効果解決後に自身を無償召喚する | 効果文。Q19458（汎用編参照）。CONFIRMED_RULES 110・242行 | 既存 `burst`（sBurst true・event `ownLifeDamaged`）＋`sequence`（`timedEffect` all true・kinds [spirit, ultimate]・content `cantAttack` / `cantBlock`・until turnEnd → `summonSelf`） | —（既存） |
| 056-2 | 「【Uハンド：白/黄】Lv4･Lv5 自分の手札にある白/黄のカードがバースト条件を満たしたとき、そのバーストを手札から発動できる」：Lv4〜5。ターンに1回、手札の白/黄のバーストを発動できる | 効果文。Q19459（汎用編参照） | 既存 `uHand`（levels [4,5]・colors [white, yellow]） | —（既存） |

## BS38-RV033 星空の冠（ネクサス／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| :-- | :-- | :-- | :-- | :-- |
| RV033-1 | 「Lv1･Lv2 相手によって自分のライフが減ったとき、自分はデッキから1枚ドローできる。その後、自分の手札にあるコスト2以下のスピリットカード1枚を、コストを支払わずに召喚できる」：全Lv。相手によってライフが減ったとき、任意で1枚ドローし、その後任意で手札のコスト2以下のスピリット1枚を無償召喚できる（召喚時効果も発揮） | 効果文。Q22767「はい、発揮されます。」CONFIRMED_RULES 104行 | 既存 `fieldEvent`（`ownLifeDamaged`・levels [1,2]）＋`sequence`（`draw` count 1 optional → `summon` from hand・costFilter max 2・declinable true） | —（既存） |
| RV033-2 | 「Lv2『相手のターン』効果で回復した赤/緑/白/青のスピリットすべてを破壊する」：Lv2。相手のターン中、効果（リフレッシュステップ以外）によって回復した赤/緑/白/青のスピリットを破壊する | 効果文。CONFIRMED_RULES 242行 | 既存 `fieldEvent`（`anySpiritRefreshed`・levels [2]・turn opponent・subjectFilter colors [red, green, white, blue]・refreshSourceTypeFilter [spirit, ultimate, brave, nexus, magic]）＋`destroy`（target event） | —（既存） |

## BS38-RV039 メロディアスハープ（マジック／黄／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| :-- | :-- | :-- | :-- | :-- |
| RV039-1 | 「フラッシュ：このターンの間、スピリット/アルティメット1体は効果すべてを失い、新たに得ることもない」：フラッシュ時、自分または相手のスピリット/アルティメット1体を選び、このターンの間すべての効果（合体中ブレイヴの効果や持続付与される効果も含む）を失わせ新たに得させない。すでに受けている最高Lv等の効果や発揮済みの持続効果は無効にならない | 効果文。Q25502「はい、発揮しなくなります。」Q25503「はい、発揮しなくなります。…ただし、スピリットやマジックの効果で、「このターンの間」や「このバトルの間」と持続するタイミングが書かれすでに発揮した効果なら、その効果は発揮できなくなりますが、持っていることにはなります。」Q25504「いいえ、最高Lvのままです。」Q25505「いいえ、すでに発揮している効果は無効にできません。」 | 既存 `magic`（timing flash）＋`timedEffect`（side both・count 1・filter kinds [spirit, ultimate]・content `effectsDisabled`・until turnEnd） | —（既存） |

## BS38-RVX05 魔導双神ジェミナイズ（スピリット／黄／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| :-- | :-- | :-- | :-- | :-- |
| RVX05-1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』自分はデッキから1枚ドローする。その後、自分の手札にある系統：「神皇」/「十冠」/「異魔神」を持つスピリットカード/ブレイヴカード1枚を、コストを支払わずに召喚できる」：全Lv。召喚時、1枚ドローし、その後任意で手札の「神皇」/「十冠」/「異魔神」を持つスピリット/ブレイヴ1枚を無償召喚できる | 効果文。CONFIRMED_RULES 20・104行 | 既存 `triggered`（`onSummon`・levels [1,2,3]）＋`sequence`（`draw` count 1 → `summon` from hand・pick `cardType: ["spirit", "brave"]` + family ["神皇", "十冠", "異魔神"]・declinable true） | —（既存） |
| RVX05-2 | 「Lv2･Lv3 系統：「神皇」/「十冠」を持つ自分のスピリットがコストを支払って召喚されたとき、自分の手札にある、召喚されたスピリットと同じ系統を持つスピリットカード1枚を、コストを支払わずに召喚できる」：Lv2〜3。「神皇」/「十冠」を持つ自分のスピリットがコストを支払って召喚されたとき、手札にあるその召喚されたスピリットと系統を1つ以上共有するスピリットカード1枚を無償召喚できる | 効果文 | 既存の `fieldEvent.paidCostOnly` は `ownMagicUsed`・`anyBraveSummoned` 限定で `ownSpiritSummoned` に対応しておらず、`CardPick` にも `sameTeamAsEventSubject` のみで系統版が無い。足りない部品：`fieldEvent`（`ownSpiritSummoned`）での `paidCostOnly` 対応＋`CardPick` の `sameFamilyAsEventSubject: true` 軸（組み合わせで書けない理由：無償召喚と有償召喚の区別と、イベント主体の系統を動的に照合する絞り込みが既存軸で書けない） | 動く：「神皇」スピリットをコストを支払って召喚したとき手札の同じ系統を持つスピリットを無償召喚できる／動かない：効果による無償召喚では誘発せず、召喚されたスピリットと共通系統を持たないカードは選べない |
