# BS35 処理順の表：黄

- 対象（13枚）：BS35-048 BS35-049 BS35-051 BS35-052 BS35-053 BS35-054 BS35-055 BS35-071 BS35-081 BS35-097 BS35-098 BS35-099 BS35-X05（`data/staging/BS35.json` の黄のうち、`data/cards/` 未実装の13枚。既実装の BS35-045・046・047・050・082 等は対象外）。
- 公式Q&A（`docs/design/BS35_QA.md`）と照合済み。Q&Aで決まる行は根拠にQ番号と答えの1文を引用し、効果文・`docs/design/CONFIRMED_RULES.md`・`docs/design/SOULCORE.md`・同文の既存実装で決まらない行だけ読み欄冒頭に **読み** と書く（黄13枚では0行）。
- 全カード共通：「スピリット」と書かれた節はアルティメットに当たらない。「スピリット/アルティメット」と書かれた節だけ当たる（CONFIRMED_RULES §9）。「さらに」は同時、「その後」は前後（CONFIRMED_RULES §4）。

## BS35-048 ゴーゴーゴースト（スピリット／黄／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 048-1 | 効果なし | staging の effect が空 | 効果エントリなし | —（既存） |

## BS35-049 妖戒王子キッドラキュラ（スピリット／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 049-1 | 「Lv1･Lv2･Lv3『相手によるこのスピリットの消滅/破壊時』自分のトラッシュにある[妖戒王子キッドラキュラ]以外の系統：『妖戒』を持つスピリットカード2枚を、コストを支払わずに召喚できる」：全Lv。相手によって消滅または破壊されたとき任意で、自分のトラッシュにある同名以外の系統「妖戒」のスピリットカード2枚（1枚のみなら1枚）を無償召喚できる（維持コアは通常どおり、召喚時効果発揮） | 効果文。Q5817「はい、発揮されます。」先例 BS38-036 | 既存 `triggered`（`onDestroy` `selfDestroyedByOpponent` true と `onVanish` `selfVanishedByOpponent` true・levels [1,2,3]・optional true）＋`moveCards`（from trash・dest summon・count 2・`upTo` true・pick { `cardType` spirit, family 妖戒, `nameExcludes` 妖戒王子キッドラキュラ }）。足りない部品なし | —（既存） |
| 049-2 | 「Lv3『自分のアタックステップ』効果の記述を持たない自分のスピリットが最高Lvの間、そのスピリットのシンボルを黄のシンボル2つにする」：Lv3、自分のアタックステップ中の継続。効果の記述を持たない自分のスピリットが最高Lv（コア数またはLv変更効果で最高Lv）である間、そのスピリットのシンボルを黄2つに固定する | 効果文。CONFIRMED_RULES §2。先例 BS12-045・BS09-008 | 既存 `symbolFix`（target `ownAll`・color yellow・count 2・`phaseTurn` attack/own・levels [3]）には `filter` 軸が無く、`TargetFilter` にも「現在が最高Lv」（`isMaxLevel`）の軸が無い。足りない部品：①`symbolFix` の `filter` 軸（多色 XX02-3 と共通）②`TargetFilter` の `isMaxLevel` 軸（種類：条件の軸。効果の記述を持たない `vanilla: true` と併記して絞る） | 動く：自分のアタックステップに効果の記述を持たない自分のスピリットが最高Lvのときシンボルが黄2つになる／動かない：最高Lvでない間・効果の記述を持つスピリット・相手のアタックステップでは変わらない |

## BS35-051 賢獣スピンクス（スピリット／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 051-1 | 「Lv1･Lv2『このスピリットの召喚時』自分のトラッシュにある黄のマジックカード1枚を手札に戻す」：全Lv。召喚時、自分のトラッシュにある黄のマジックカード1枚を手札に戻す | 効果文。先例 BS02-072 | 既存 `triggered`（`onSummon`・levels [1,2]・optional false）＋`moveCards`（from trash・dest hand・count 1・pick { `cardType` magic, color yellow }）。足りない部品なし | —（既存） |
| 051-2 | 「Lv2『自分のアタックステップ』このスピリットに[ソウルコア]が置かれている間、自分の手札にあるマジックカード1枚を、フラッシュタイミングでコストを支払わずに使用できる」：Lv2、自分のアタックステップ中、自身に[ソウルコア]が置かれている間の継続。自分の手札にあるマジックカード1枚を、フラッシュタイミングでコストを支払わずに使用できる（1ステップに1枚） | 効果文。SOULCORE §8。先例 BS31-X05 | 既存 `magicFreeGrant`（levels [2]・scope `allMagicHand`・`phaseTurn` attack/own・condition `selfHasSoulCore`・`oncePerStep` true）。足りない部品なし | —（既存） |

## BS35-052 果物人スイカドン（スピリット／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 052-1 | 「Lv1･Lv2･Lv3 系統：『漂精』を持つ自分のスピリット1体につき、このスピリットをBP+2000する」：全Lvの継続。系統「漂精」を持つ自分のスピリット（自身を含む）1体につき、このスピリットをBP+2000する | 効果文。先例 BS10-030 | 既存 `aura`（type `bp`・target `self`・`amountPer` 2000・counter { `ownFamily` 漂精 }・levels [1,2,3]）。足りない部品なし | —（既存） |
| 052-2 | 「Lv2･Lv3 系統：『漂精』を持つ自分のスピリット3体につき、このスピリットに黄のシンボル1つを追加する」：Lv2・Lv3の継続。系統「漂精」を持つ自分のスピリット3体ごとに、このスピリットに黄のシンボル1つを追加する（3〜5体で+1、6〜8体で+2） | 効果文。CONFIRMED_RULES §2 | 既存 `symbolAddGrant` の `counter` には `divideBy`（N体につき1つ、端数切り捨て）の軸が無い。足りない部品：`symbolAddGrant` の `divideBy` 軸（種類：条件の軸。`counter` の値を `Math.floor(val / divideBy)` して追加シンボル数にする） | 動く：漂精の自分のスピリットが3体のとき黄シンボル+1、6体で+2される／動かない：漂精が2体以下・Lv1では追加されない |

## BS35-053 サーキットプリンセス トリックスター（スピリット／黄／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 053-1 | 「Lv1･Lv2『このスピリットの召喚時』自分のトラッシュにあるマジックカード1枚を手札に戻す。召喚コストに[ソウルコア]を使用していたら、かわりに、ブレイヴカード1枚を手札に戻す」：全Lv。召喚時、召喚コストに[ソウルコア]を含めていればトラッシュのブレイヴカード1枚、含めていなければマジックカード1枚を手札に戻す | 効果文。SOULCORE §8。先例 BSC22-014 | 既存 `triggered`（`onSummon`・levels [1,2]・optional false）＋`if`（cond `paidWithSoulCore`）→ `moveCards`（from trash・dest hand・count 1・pick { `cardType` brave }）、else 同 magic。足りない部品なし | —（既存） |
| 053-2 | 「Lv2『お互いのアタックステップ』自分がマジックカードを使用したとき、その効果発揮後、自分の合体スピリット1体を回復させる」：Lv2。お互いのアタックステップに自分がマジックカードを使用したとき、その効果解決後に自分の合体スピリット1体を回復させる | 効果文。先例 P076 | 既存 `fieldEvent`（`ownMagicUsed`・levels [2]・phase attack・turn both）＋`refresh`（count 1・filter { `combined` true }）。足りない部品なし | —（既存） |

## BS35-054 美食の妖精パティシエール（スピリット／黄／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 054-1 | 「【Sバースト：相手による自分のスピリット消滅/破壊後】このスピリットカードをコストを支払わずに召喚する」：相手による自分のスピリットの消滅または破壊後（または起導）に発動し、このカードを無償召喚する | 効果文。BURST §1。先例 BS32-036 | 既存 `burst`（`ownSpiritDestroyed`・`subjectSide` own・`byOpponentEffectOnly` true・`alsoOnVanishByOpponent` true・`sBurst` true）＋`summon` from burst。足りない部品なし | —（既存） |
| 054-2 | 「Lv1･Lv2･Lv3『このスピリットの召喚時』系統：『漂精』/『楽族』を持つ自分のスピリット1体につき、自分はデッキから1枚ドローする」：全Lv。召喚時、系統「漂精」または「楽族」を持つ自分のスピリット（自身を含む）1体につき1枚ドローする | 効果文。先例 BS26-037 | 既存 `triggered`（`onSummon`・levels [1,2,3]・optional false）＋`draw`（count 1・`countCounter` { `ownFamily` [漂精, 楽族] }）。足りない部品なし | —（既存） |
| 054-3 | 「Lv2･Lv3『このスピリットのアタック/ブロック時』系統：『漂精』を持つ自分のスピリット1体を破壊することで、相手のスピリット/アルティメット1体を手札に戻す」：Lv2・Lv3。アタック宣言時またはブロック宣言時に任意で、系統「漂精」を持つ自分のスピリット1体を破壊することで、相手のスピリット/アルティメット1体を手札に戻す | 効果文。CONFIRMED_RULES §6・§9 | 既存 `triggered`（`onAttack` と `onBlock` `eventTarget` ignore・levels [2,3]・optional true）＋`pay`（cost `destroy` side own count 1 filter { family 漂精 }、then `return` to hand count 1 filter { kinds [spirit, ultimate] }）。足りない部品なし | —（既存） |

## BS35-055 美食の妖精スィーツ（スピリット／黄／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 055-1 | 「【Sバースト：自分のライフ減少後】自分のリザーブ/スピリットのコア1個を自分のライフに置くことができる。この効果発揮後、このスピリットカードをコストを支払わずに召喚する」：自分のライフ減少後（または起導）に発動し、任意で自分のリザーブまたはスピリット上のコア1個（ソウルコアはライフに置けない）を自分のライフに置ける。この効果発揮後、このカードを無償召喚する | 効果文。BURST §1。SOULCORE §1。先例 BS34-X04 | 既存 `burst`（`ownLifeDamaged`・`sBurst` true）＋`sequence`（`placeCores` from [reserve, ownSpirits]・to life・count 1・`upTo` true → `settleDerived` → `summon` from burst）。足りない部品なし | —（既存） |
| 055-2 | 「Lv2･Lv3『このスピリットのアタック時』系統：『漂精』を持つ自分のスピリット1体を手札に戻すことで、このスピリットは、相手のスピリットからブロックされない」：Lv2・Lv3。アタック宣言時に任意で系統「漂精」を持つ自分のスピリット1体を手札に戻すことで、このバトルの間このスピリットは相手のスピリットからブロックされない（相手のアルティメットからはブロックされる） | 効果文。CONFIRMED_RULES §6・§9。先例 BSC22-049 | 既存 `triggered`（`onAttack`・levels [2,3]・optional true）＋`pay`（cost `return` to hand side own count 1 filter { family 漂精 }、then `timedEffect` content [{ type `unblockable`, filter { kinds [spirit] } }]・duration `battle`・target `self`）。足りない部品なし | —（既存） |

## BS35-071 魔神姫（ブレイヴ／黄／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 071-1 | 「このブレイヴは、疲労せず、スピリット状態のとき、アタックとブロックができない。右合体条件：コスト4以上／左合体条件：コスト4以上」：異魔神ブレイヴの基本特性。コスト4以上のスピリット左右計2体までと合体できる | 効果文。先例 BS35-067・BS35-069 | 既存の異魔神ブレイヴ定義（`braveMode: "imajin"`、右/左合体条件コスト4以上）。足りない部品なし | —（既存） |
| 071-2 | 「【右合体時】『このスピリットのアタック時』自分がマジックカードを使用したとき、その効果発揮後、相手のスピリットのコア2個を相手のリザーブに置く」：右に合体しているスピリットのアタック中に自分がマジックカードを使用したとき（フルーツチェンジのようにBP比べ時に効くマジックでもフラッシュタイミングの使用後）、その効果解決後に相手のスピリットのコア2個を相手のリザーブに置く | 効果文。Q20574「いいえ、フラッシュタイミングの「フルーツチェンジ」の効果発揮後に相手のスピリットのコア2個を相手のリザーブに置きます。」先例 BS17-039 | 既存 `fieldEvent`（`ownMagicUsed`・`whileCombined` right・levels null・condition `selfIsAttacking`）＋`removeCores`（side opponent・from [spirit]・to reserve・target spread・count 2）。足りない部品なし | —（既存） |
| 071-3 | 「【左合体時】『このスピリットのアタック時』自分のトラッシュにある、このスピリットのシンボルと同じ色のマジックカード1枚を手札に戻す」：左に合体しているスピリットのアタック宣言時、自分のトラッシュにある、この合体スピリットが持つシンボルの色（いずれか）と同じ色のマジックカード1枚を手札に戻す | 効果文。先例 BS39-057 | 既存 `CardPick` に「発生源スピリットの現在のシンボルと同じ色」（`sameColorAsSelfSymbols`）の軸が無い。足りない部品：`CardPick` の `sameColorAsSelfSymbols` 軸（種類：条件の軸。解決時に合体スピリットの現在のシンボル色集合を引数で渡して照合する） | 動く：左合体スピリット（黄シンボル）のアタック時にトラッシュの黄マジック1枚を手札に戻す（赤スピリットに合体していれば赤・黄どちらも可）／動かない：シンボルを持たない色のマジックカードは戻せない |

## BS35-081 キッチンヘンジの遺跡（ネクサス／黄／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 081-1 | 「Lv1･Lv2 系統：『楽族』を持つ自分のスピリットすべてをBP+2000する」：全Lvの継続。系統「楽族」を持つ自分のスピリットすべてをBP+2000する | 効果文。先例 BS03-034 | 既存 `aura`（type `bp`・target `ownAll`・filter { family 楽族 }・amount 2000・levels [1,2]）。足りない部品なし | —（既存） |
| 081-2 | 「Lv2『自分のメインステップ』自分のバーストをセットしたとき、自分のリザーブのコア1個を自分のライフに置くことができる。この効果はターンに1回しか使えない」：Lv2。自分のメインステップに自分がバーストをセットしたとき任意で、自分のリザーブのコア1個（ソウルコア不可）を自分のライフに置ける（同名2枚あってもターンに1回） | 効果文。Q22741「いいえ、1回しか使えません。」SOULCORE §1。先例 BS24-090 | 既存 `fieldEvent`（`ownBurstSet`・levels [2]・phase main・turn own・optional true・`oncePerTurn` true・`onceScope` name）＋`placeCores`（from reserve・to life・count 1）。足りない部品なし | —（既存） |

## BS35-097 フルーツチェンジ（マジック／黄／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 097-1 | 「フラッシュ：このバトルの間、BPを比べるとき、お互いのバトルしているスピリット/アルティメットのBPを入れ替える」：フラッシュタイミングに使用し、このバトルのBP比べ時にお互いのバトル中のスピリット/アルティメットのBPを入れ替えて比べる。相手のバトル中のスピリット/アルティメットが超装甲：黄などで黄のマジックの効果を受けないときは防がれ入れ替わらない | 効果文。Q25483「はい、防げます。」CONFIRMED_RULES §9。先例 BS17-082 | `swapBattleBp` 自体は既存だが、`battleResolve.ts` の判定がバトル相手の耐性（超装甲：黄など、Q25483）を見ていない。足りない部品：`swapBattleBp` の耐性判定（種類：条件の軸。使用者の色・種別で相手のバトル参加個体が防ぐ場合は入れ替えを適用しない） | 動く：フラッシュで使用し、BP比べ時に自分と相手のバトル中のスピリット/アルティメットのBPを入れ替えて比べる／動かない：相手が超装甲：黄を持つときは入れ替わらない |

## BS35-098 フライングカーペット（マジック／黄／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 098-1 | 「フラッシュ：このバトルの間、系統：『漂精』/『楽族』を持つ自分のスピリットはBP5000以下の相手のスピリットと、BP8000以下の相手のアルティメットからブロックされない」：フラッシュタイミングに使用し、このバトルの間、系統「漂精」または「楽族」を持つ自分のスピリットすべてが、BP5000以下の相手スピリットおよびBP8000以下の相手アルティメットからブロックされなくなる | 効果文。CONFIRMED_RULES §9。先例 BS31-CP01・BS36-072 | 既存 `magic`（timing `flash`）＋`timedEffect`（content [{ type `unblockable`, filter { kinds [spirit, ultimate], `anyOf` [{ kinds [spirit], `maxBp` 5000 }, { kinds [ultimate], `maxBp` 8000 }] } }]・duration `battle`・side `own`・all true・filter { family [漂精, 楽族] }）。足りない部品なし | —（既存） |

## BS35-099 イエローサン（マジック／黄／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 099-1 | 「フラッシュ：このターンの間、相手のスピリット/アルティメットすべてをBP-7000する。この効果でBP0になったスピリット/アルティメットすべてを破壊する」：フラッシュタイミングに使用し、このターンの間、相手のスピリット/アルティメットすべてをBP-7000し、この効果で新たにBP0になった個体すべてを破壊する | 効果文。CONFIRMED_RULES §9。先例 BS28-044・BS33-081 | 既存 `magic`（timing `flash`）＋`sequence`（`bpMinus` amount 7000・all true・`onlyRecordNewlyZero` true・filter { kinds [spirit, ultimate] } → `destroy` all true・filter { `lastTarget` true, kinds [spirit, ultimate] }）。足りない部品なし | —（既存） |

## BS35-X05 果物王ドリアルバ27世（スピリット／黄／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| X05-1 | 「Lv1･Lv2･Lv3『お互いのアタックステップ開始時』このターンの間、系統：『漂精』を持つ自分のスピリット1体につき、相手のスピリット/アルティメットすべてをBP-3000する」：全Lv。お互いのアタックステップ開始時に発揮し、このターンの間、系統「漂精」を持つ自分のスピリットの数に応じて相手のスピリット/アルティメットすべてをBP-3000×体数する（効果発揮後に漂精の数が増減すればBP-の値も追従して変わる） | 効果文。Q5833「はい、変わります。」CONFIRMED_RULES §9。先例 BS26-065（`lendSelfThisTurn`） | 既存 `step`（step attack・turn both・levels [1,2,3]）＋`lendSelfThisTurn` と、ペアの `aura`（type `bp`・target `opponentAll`・`amountPer` -3000・counter { `ownFamily` 漂精 }・filter { kinds [spirit, ultimate] }・`lentOnly` true・levels null）で追従型 BP- を表現できる。足りない部品なし | —（既存） |
| X05-2 | 「Lv2･Lv3 相手のスピリット/アルティメットがBP0になったとき、そのスピリット/アルティメットすべてを疲労させる」：Lv2・Lv3。相手のスピリットまたはアルティメットがBP0になったとき、そのBP0になった個体を疲労させる | 効果文。CONFIRMED_RULES §9。先例 BS28-044 | 誘発は既存 `fieldEvent`（`opponentSpiritBpReachedZero`・levels [2,3]・`subjectFilter` { kinds [spirit, ultimate] }）だが、既存 `exhaust` にイベント対象個体だけを疲労させる `eventTargetOnly` 軸が無い（`refresh` にはある）。足りない部品：`exhaust` の `eventTargetOnly` 軸（種類：条件の軸） | 動く：X05-1 等のBP-効果で相手のスピリット/アルティメットがBP0になったとき、その個体を疲労させる／動かない：BP0になっていない個体やLv1では疲労しない |
| X05-3 | 「Lv3『このスピリットのアタック時』BP0の相手のスピリット1体を破壊することで、このスピリットは回復する」：Lv3。アタック宣言時に任意でBP0の相手のスピリット1体を破壊することで、このスピリットを回復させる（相手のアルティメットは選べない） | 効果文。CONFIRMED_RULES §9 | 既存 `triggered`（`onAttack`・levels [3]・optional true）＋`pay`（cost `destroy` count 1 filter { `maxBp` 0 }、then `refresh` target self）。足りない部品なし | —（既存） |

## 足りない部品の候補

| 部品名 | 使う節 | 組み合わせで書けない理由 |
|:-- |:-- |:-- |
| `symbolFix` の `filter` 軸（条件の軸。多色 XX02-3 と共通） | 049-2 | 既存 `symbolFix` に `filter` が無く、`vanilla`・`isMaxLevel` での絞り込みを書けない |
| `TargetFilter` の `isMaxLevel` 軸（条件の軸） | 049-2 | 既存 `TargetFilter` に対象が現在最高Lvかを判定する軸が無い |
| `symbolAddGrant` の `divideBy` 軸（条件の軸） | 052-2 | 既存 `symbolAddGrant` の `counter` に「3体につき1つ」の除算軸が無い |
| `CardPick` の `sameColorAsSelfSymbols` 軸（条件の軸） | 071-3 | 既存 `CardPick` に発生源スピリットの現在のシンボル色と一致する絞り込みが無い |
| `swapBattleBp` の耐性判定（条件の軸） | 097-1 | 既存 `swapBattleBp` がバトル相手の超装甲などの効果耐性を見ていない（Q25483） |
| `exhaust` の `eventTargetOnly` 軸（条件の軸） | X05-2 | 既存 `exhaust` にイベント対象個体だけを疲労させる `eventTargetOnly` が無い |
