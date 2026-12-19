# BS35 処理順の表：赤

- 対象（13枚）：BS35-002 BS35-003 BS35-004 BS35-006 BS35-007 BS35-008 BS35-009 BS35-010 BS35-074 BS35-085 BS35-086 BS35-087 BS35-X01（`data/staging/BS35.json` の赤のうち、`data/cards/` 未実装の13枚。既実装の BS35-001・005・067・068・073・X03 等は対象外）。
- 公式Q&A（`docs/design/BS35_QA.md`）と照合済み。Q&Aで決まる行は根拠にQ番号と答えの1文を引用し、効果文・`docs/design/CONFIRMED_RULES.md`・`docs/design/SOULCORE.md`・同文の既存実装で決まらない行だけ読み欄冒頭に **読み** と書く（赤13枚では0行）。
- 全カード共通：「スピリット」と書かれた節はアルティメットに当たらない。「スピリット/アルティメット」と書かれた節だけ当たる（CONFIRMED_RULES §9）。「さらに」は同時、「その後」は前後（CONFIRMED_RULES §4）。ソウルコアはライフ／ボイドへ行かず、相手の効果で動くときは持ち主が含めるか選ぶ（SOULCORE §1）。

## BS35-002 魂剣竜リンドウ（スピリット／赤／コスト2）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 002-1 | 「Lv1･Lv2･Lv3 系統：『武竜』を持つ自分のスピリットにソウルコアが置かれている間、このスピリットをBP+5000する」：全Lvの継続。系統「武竜」を持つ自分のスピリット（このスピリット自身を含む）のいずれかに[ソウルコア]が置かれている間、このスピリットをBP+5000する。武竜でない自分のスピリットやリザーブにソウルコアがある間は上がらない | 効果文。CONFIRMED_RULES §2。SOULCORE §1。先例 BS31-003 | 既存 `aura`（type `bp`・target `self`・amount 5000・levels [1,2,3]・condition `ownSpiritMatches` { family `武竜`, `hasSoulCore` true }）。足りない部品なし | —（既存） |

## BS35-003 魂槍竜ヒサメ（スピリット／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 003-1 | 「Lv1･Lv2『このスピリットのアタック時』自分はデッキから1枚ドローする」：全Lv。アタック宣言時に強制で1枚ドローする | 効果文。先例 BS01-034 | 既存 `triggered`（`onAttack`・levels [1,2]・optional false）＋`draw` 1。足りない部品なし | —（既存） |
| 003-2 | 「Lv2『このスピリットのアタック時』BP3000以下の相手のスピリット1体を破壊する」：Lv2。アタック宣言時に強制でBP3000以下の相手のスピリット1体を選んで破壊する。相手のアルティメットは選べない | 効果文。CONFIRMED_RULES §9。先例 BS10-010 | 既存 `triggered`（`onAttack`・levels [2]・optional false）＋`destroy`（count 1・filter `maxBp` 3000）。足りない部品なし | —（既存） |

## BS35-004 炎狼ヴォルファイア（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 004-1 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』BP4000以下の相手のスピリットすべてを破壊する。このスピリットの[ソウルコア]を自分のトラッシュに置くことで、かわりに、BP8000以下の相手のスピリット1体を破壊する」：全Lv。アタック宣言時、自身に[ソウルコア]が置かれているなら「BP4000以下の相手スピリットすべてを破壊」か「自身のソウルコアをトラッシュに置いてBP8000以下の相手スピリット1体を破壊」のいずれかを選ぶ。ソウルコアが無いときは前者を強制で解決する | 効果文。CONFIRMED_RULES §9。SOULCORE §1。先例 BSC22-022 | 既存 `triggered`（`onAttack`・levels [1,2,3]・optional false）＋`if`（cond `selfHasSoulCore`）→ `chooseActionMode`（通常：`destroy` all `maxBp` 4000／置換：`pay` `moveSoulCore` self→trash then `destroy` count 1 `maxBp` 8000）、else `destroy` all `maxBp` 4000。足りない部品なし | —（既存） |

## BS35-006 魂騎竜セイガ（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 006-1 | 効果なし | staging の effect が空 | 効果エントリなし | —（既存） |

## BS35-007 庚獣竜ドラリオン（スピリット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 007-1 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』BP5000以下の相手のスピリット2体を破壊する。この効果でスピリットを破壊したとき、自分の手札にあるブレイヴカード1枚を、コストを支払わずに召喚できる」：全Lv。召喚されたとき強制でBP5000以下の相手スピリットを2体（1体しかいなければ1体）選んで破壊する。実際に1体以上破壊できたとき、確認式で手札のブレイヴカード1枚をコストを支払わずに召喚できる（維持コアは通常どおり）。破壊できなかったら召喚できない | 効果文。CONFIRMED_RULES §4・§9。先例 EX13-08・SJ13-02 | 既存 `triggered`（`onSummon`・levels [1,2,3]・optional false）＋`sequence`（`destroy` count 2 `maxBp` 5000 → `if` cond `last` {} → `summon` from hand `bravesOnly` true `declinable` true）。足りない部品なし | —（既存） |
| 007-2 | 「【合体時】Lv2･Lv3『自分のアタックステップ』自分の合体スピリットすべてをBP+5000する」：合体中、Lv2・Lv3、自分のアタックステップ中の継続。自分の合体スピリットすべて（自身を含む）をBP+5000する。合体していない間や相手のアタックステップ・Lv1では効かない | 効果文。CONFIRMED_RULES §2・§8 | 既存 `aura`（type `bp`・target `ownAll`・filter `combined` true・amount 5000・levels [2,3]・`whileCombined` true・`phaseTurn` attack/own）。足りない部品なし | —（既存） |

## BS35-008 魂侍龍サムライ・ドラゴン・ヘヴン（スピリット／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 008-1 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』相手のスピリット/アルティメット1体を指定してアタックできる。【合体時】さらに、このスピリットをBP+5000する」：全Lv。アタック宣言時に疲労状態を含む相手のスピリット/アルティメット1体を指定してアタックできる。合体しているときはさらに、このバトルの間このスピリットをBP+5000する（指定アタックしなかった通常アタックでも合体中ならBP+5000） | 効果文。Q5770「はい、指定できます。」CONFIRMED_RULES §6・§9。先例 BS39-RV001 | 既存 `constraint`（`canDirectAttack`・`targetFilter` any・`includeUltimate` true・levels [1,2,3]）＋`triggered`（`onAttack`・levels [1,2,3]・`whileCombined` true・optional false）＋`timedEffect`（`bp` +5000・duration `battle`・target `self`）。足りない部品なし | —（既存） |
| 008-2 | 「Lv2･Lv3『このスピリットのアタック時』バトル終了時、このスピリットの[ソウルコア]を自分のトラッシュに置くことで、系統：『武竜』を持つ自分のスピリットすべてを回復させる」：Lv2・Lv3。このスピリットがアタックしたバトルの終了時に任意で、自身の[ソウルコア]を自分のトラッシュに置くことで、系統「武竜」を持つ自分のスピリットすべてを回復させる（このスピリット自身が消滅せず場に残っていれば自身も回復する） | 効果文。CONFIRMED_RULES §6。SOULCORE §1。先例 BS32-056 | 既存 `triggered`（`onBattleEnd`・`heading` attack・`eventTarget` ignore・levels [2,3]・optional true）＋`pay`（cost `moveSoulCore` self→trash、then `refresh` all true・filter family 武竜）。足りない部品なし | —（既存） |

## BS35-009 爆走ラピード（スピリット／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 009-1 | 「Lv1･Lv2･Lv3『このスピリットのアタック時』相手のスピリット1体を指定してアタックできる。ブロックされたバトルの終了時、相手のライフのコア1個を相手のリザーブに置く」：全Lv。アタック宣言時に疲労状態を含む相手のスピリット1体を指定してアタックできる（アルティメット不可）。このスピリットの効果で指定アタックしてブロックされたバトルの終了時に、相手のライフのコア1個を相手のリザーブに置く。ブロックした相手がバトル終了前に破壊等で場を離れていても、バトル終了時にライフを減らせる。指定アタックせずに普通にアタックしてブロックされたバトルでは発揮しない | 効果文。Q5771「はい、指定できます。」Q5772「はい、減らせます。」Q5773「いいえ、減らせません。このスピリットの効果で指定アタックしたバトルでブロックされたときだけです。」CONFIRMED_RULES §6・§9 | 指定アタックは既存 `constraint`（`canDirectAttack`・`targetFilter` any・levels [1,2,3]）。バトル終了時の誘発は `triggered`（`onBattleEnd`・`heading` attack・`eventTarget` ignore・levels [1,2,3]）＋`lifeCrush` 1 だが、既存の `condition: { blockedByDirectedTarget: true }` は `onBlocked` 限定で `onBattleEnd` では読まれない。足りない部品：`triggered.condition` の `blockedByDirectedTarget` を `onBattleEnd` でも判定できる軸（種類：条件の軸。バトルで指定アタックがブロックされた事実を `BattleState` の既存の指定・ブロック記録から `onBattleEnd` の引数で渡して判定する） | 動く：指定アタックしてブロックされたバトルの終了時に相手ライフを1減らす（ブロックした相手がバトル中に破壊されても減らす）／動かない：指定アタックせず普通にアタックしてブロックされたバトルの終了時は減らさない |
| 009-2 | 「Lv2･Lv3『このスピリットのアタック時』自分はデッキから1枚ドローする」：Lv2・Lv3。アタック宣言時に強制で1枚ドローする | 効果文。先例 BS01-034 | 既存 `triggered`（`onAttack`・levels [2,3]・optional false）＋`draw` 1。足りない部品なし | —（既存） |

## BS35-010 暴剣竜ダイナソード（スピリット／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 010-1 | 「Lv1･Lv2･Lv3『自分のアタックステップ』このスピリットに[ソウルコア]が置かれている間、系統：『地竜』を持つ自分のスピリットがブロックされたとき、相手のライフのコア1個を相手のリザーブに置く」：全Lv。自分のアタックステップ中、自身に[ソウルコア]が置かれている間に系統「地竜」を持つ自分のスピリット（自身を含む）がブロックされたとき、相手のライフのコア1個を相手のリザーブに置く | 効果文。SOULCORE §8。先例 BS31-CP01 | 既存 `fieldEvent`（`ownSpiritBlocked`・levels [1,2,3]・phase attack・turn own・`subjectFilter` family 地竜・condition `selfHasSoulCore`）＋`lifeCrush` 1。足りない部品なし | —（既存） |
| 010-2 | 「Lv2･Lv3【真・激突】『このスピリットのアタック時』相手のスピリット/アルティメットは、可能ならブロックする」：Lv2・Lv3。アタック宣言時にこのバトルの間、相手のスピリット/アルティメットは可能ならブロックする義務を負う | 効果文。CONFIRMED_RULES §6・§9。先例 BS31-003 | 既存 `triggered`（`keyword` `shinGekitotsu`・`onAttack`・levels [2,3]・optional false）＋`timedEffect`（`opponentMustBlock`・`includeUltimate` true・`shinGekitotsu` true・duration `battle`・target `self`）。足りない部品なし | —（既存） |

## BS35-074 故郷の山に似た山（ネクサス／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 074-1 | 「Lv1･Lv2『自分のメインステップ』自分の手札にある系統：『武竜』を持つスピリットカードを召喚するとき、そのコストを-1する」：全Lv、自分のメインステップ中の継続。手札の系統「武竜」のスピリットカードのコストを軽減前に-1する（このネクサスが2つあれば-2され、そこから軽減する。0より下には下がらない） | 効果文。Q22729「はい、コスト6になります。そこからさらに軽減することができます。」CONFIRMED_RULES §5。先例 BS24-014 | 既存 `costMod`（amount -1・`beforeReduction` true・`cardType` spirit・`familyFilter` 武竜・`fromHandOnly` true・side own・`phaseTurn` main/own・levels [1,2]）。足りない部品なし | —（既存） |
| 074-2 | 「Lv2『相手のアタックステップ』自分のライフが減ったとき、自分のトラッシュにある[ソウルコア]を、系統：『武竜』を持つ自分のスピリットに置く」：Lv2。相手のアタックステップに自分のライフが減ったとき強制で、自分のトラッシュにある[ソウルコア]を系統「武竜」を持つ自分のスピリット1体に置く。トラッシュにソウルコアが無い、または武竜スピリットがいないなら不発 | 効果文。SOULCORE §1 | 既存 `fieldEvent`（`ownLifeDamaged`・levels [2]・phase attack・turn opponent）＋`moveSoulCore`（from trash・to instance・filter { family 武竜, kinds [spirit] }）。足りない部品なし | —（既存） |

## BS35-085 ドラゴフレイム（マジック／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 085-1 | 「フラッシュ：BP3000以下のスピリットすべてを破壊する。または、相手の合体スピリットのブレイヴ1つを破壊する」：フラッシュタイミングに使用し、2つのうち1つを選んで解決する。前者を選んだときは自分・相手両方のBP3000以下のスピリットすべてを同時に破壊する（アルティメット不可）。後者は相手の合体スピリットのブレイヴ1つを破壊する | 効果文。Q25476「はい、破壊されます。」CONFIRMED_RULES §9。先例 BS24-097 | 既存 `magic`（timing `flash`）＋`chooseActionMode`（モード1：`destroy` all true・`anySide` true・filter `maxBp` 3000／モード2：`destroyBrave`）。足りない部品なし | —（既存） |

## BS35-086 エンペラードロー（マジック／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 086-1 | 「メイン：自分はデッキから2枚ドローする。その後、コストの支払いに[ソウルコア]を使用していたら、自分のデッキを上から2枚オープンできる。その中の系統：『皇獣』を持つスピリットカードすべてを手札に加える。残ったカードは破棄する」：メインステップに使用し、まず2枚ドローする。その後、このカードのコスト支払いに[ソウルコア]を含めていたなら任意でデッキの上から2枚をオープンし、その中の系統「皇獣」のスピリットカードすべてを手札に加え、残りをトラッシュへ破棄する | 効果文。SOULCORE §8（`paidWithSoulCore`）。先例 BS12-074・SD15-008 | 既存 `magic`（timing `main`）＋`sequence`（`draw` 2 → `if` cond `paidWithSoulCore` → `chooseActionMode` 等で任意の `sequence` `keepScope` true：`revealOpen` 2 → `moveCards` revealed→hand all pick { `cardType` spirit, family 皇獣 } → `moveCards` revealed→trash all）。足りない部品なし | —（既存） |
| 086-2 | 「フラッシュ：このターンの間、スピリット1体をBP+3000する」：フラッシュタイミングに使用し、このターンの間、自分か相手のスピリット1体をBP+3000する | 効果文。先例 BS01-117 | 既存 `magic`（timing `flash`）＋`timedEffect`（`bp` +3000・duration `turn`・side `both`）。足りない部品なし | —（既存） |

## BS35-087 烈火槍激破（マジック／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 087-1 | 「フラッシュ：系統：『剣刃』を持つ自分のスピリット状態のブレイヴ1体を回復できる。その後、そのブレイヴを系統：『主君』を持つ自分のスピリット1体に合体させることで、自分のトラッシュのコアすべてをその合体スピリットに置く。この効果は、メインステップで使えない」：メインステップ以外（アタックステップ）のフラッシュタイミングに使用できる。確認式で系統「剣刃」を持つ自分のスピリット状態のブレイヴ1体（回復状態も可）を選んで回復させる。その後、回復の対象に選んだそのブレイヴを、合体条件を満たす系統「主君」を持つ自分のスピリット1体に合体させることで、自分のトラッシュのコアすべて（ソウルコアを含む）をその合体スピリットに置く。最初の回復を行わなかったり、合体させられなかった場合はコアを置けない | 効果文。Q25478「はい、できます。」CONFIRMED_RULES §4・§8・§11（回復状態も対象に取れる）。SOULCORE §1 | メイン禁止は既存 `castRestriction`（`notInMainStep` true）。回復は既存 `refresh`（count 1・`upTo` true・filter { family 剣刃, `spiritStateBraveOnly` }）で対象を `recordTargets` に残せるが、既存 `combineOwnBrave` には直前の対象ブレイヴを指定する軸（`braveFromLastTarget`）と合体先を系統等で絞る軸（`hostFilter`）が無く、合体後のホストを直後の `placeCores`（from trash・to spirit・count all・filter `lastTarget`）へ渡す記録も無い。足りない部品：`combineOwnBrave` の `braveFromLastTarget`・`hostFilter`・合体先の `recordTargets` 記録の軸（種類：条件の軸） | 動く：アタックステップのフラッシュで剣刃ブレイヴ（回復状態含む）を回復対象に選び、主君スピリットに合体させてトラッシュのコアすべて（ソウルコア含む）をその合体スピリットに置く／動かない：メインステップでは使えない。主君以外のスピリットには合体できない。回復を選ばなければ合体もコア置きもしない |

## BS35-X01 魂皆伝ブゲイシャー・ドラゴン（スピリット／赤／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| X01-1 | 「Lv1･Lv2･Lv3『自分のアタックステップ開始時』自分のトラッシュのコアを、系統：『武竜』を持つ自分のスピリットに好きなだけ置く。この効果でこのスピリットにコアを置いたとき、相手のネクサス1つを破壊する」：全Lv。自分のアタックステップ開始時に、自分のトラッシュのコアを0個以上好きな数だけ、系統「武竜」を持つ自分のスピリット（複数体に振り分け可）に置く。この効果でこのスピリット自身に1個以上コアを置いたとき、相手のネクサス1つを選んで破壊する | 効果文。Q5824「はい、複数体に置けます。」SOULCORE §1 | コア置きは既存 `step`（step attack・turn own・levels [1,2,3]）＋`placeCores`（from trash・to spirit・count any・`spread` true・filter family 武竜）。ただし直後に「この効果でこのスピリット自身にコアを置いたか」を判定する `IfCond` の軸が無い（`lastTargetMatches` は `TargetFilter` に `self` が無く、`placeCoresGather` の振り分け先も個別に記録していない）。足りない部品：`placeCores`（`spread` 含む）の置き先記録と `IfCond` の `lastPlacedOnSelf` 軸（種類：条件の軸） | 動く：トラッシュのコアを自分含む武竜スピリット複数体に振り分け、自身に置いたので相手ネクサス1つを破壊する（ソウルコアありの場面）／動かない：別の武竜スピリットだけに置き自身に置かなかったときは相手ネクサスを破壊しない |
| X01-2 | 「Lv2･Lv3 フラッシュ『自分のアタックステップ』1コスト支払うことで、BP6000以下の相手のスピリット1体を破壊する。または、[ソウルコア]で1コスト支払うことで、BP12000以下の相手のスピリット1体を破壊する」：Lv2・Lv3、自分のアタックステップのフラッシュタイミングに使える起動効果。通常1コスト支払えばBP6000以下の相手スピリット1体を破壊、ソウルコア1個をトラッシュに置いて1コスト支払えばBP12000以下の相手スピリット1体を破壊する。相手のアルティメットは選べない | 効果文。CONFIRMED_RULES §9。SOULCORE §1 | 既存 `activated`（timing `flash`・levels [2,3]・`phaseTurn` attack/own）を2分岐（①`cost: { reserveToTrash: 1 }` → `destroy` count 1 `maxBp` 6000 ②`action: { type: "pay", cost: { type: "moveSoulCore", from: ["field","reserve"], to: "trash" }, then: { type: "destroy", count: 1, filter: { maxBp: 12000 } } }`）で表現できる。足りない部品なし | —（既存） |

## 足りない部品の候補

| 部品名 | 使う節 | 組み合わせで書けない理由 |
|:-- |:-- |:-- |
| `triggered.condition` の `blockedByDirectedTarget` を `onBattleEnd` でも判定する軸（条件の軸） | 009-1 | 既存の `blockedByDirectedTarget` は `onBlocked` 限定で、`onBattleEnd` では指定アタックがブロックされたバトルかを判定できない |
| `combineOwnBrave` の `braveFromLastTarget`・`hostFilter`・合体先の `recordTargets` 記録の軸（条件の軸） | 087-1 | 既存 `combineOwnBrave` は直前に回復したブレイヴ個体と主君の合体先を指定できず、合体後のホストを直後の `placeCores` へ渡せない |
| `placeCores` の置き先記録と `IfCond` の `lastPlacedOnSelf` 軸（条件の軸） | X01-1 | `placeCoresGather` の振り分け先に発生源自身が含まれたかを直後の `if` で判定する軸が無い |
