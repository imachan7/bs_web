# CB10・CB12 の足りない部品：創界神・神話に触れない105枚（basic）

処理順の表 `CB1012_PLAN_basic.md` の「足りない部品」をまとめ直したもの（全36件）。**番号（F1012-1 など）は表のもの。** 単位は [CB1012_UNITS.md](./CB1012_UNITS.md)（1単位あたり新しい部品は3つまで）。
部品の設計は決めていない。形はすべて「案」として書く。

## u05 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-1** | CB10-004 | fireLastMovedTriggerのsourceはlastMoved/lastDestroyed/tegamotoだけで、自分のフィールドのスピリットを選んでその『アタック時』を含む効果をLv無視・このスピリットの効果として発揮する形が無い。煌臨中等の条件はこのスピリット側で判定し、参照先が離れても発揮済み効果は残る必要がある | fireLastMovedTriggerのsourceにownFieldを足し、pick（系統AND・名前除外）で参照先スピリットと効果1つを選ばせる。条件判定は発生源個体、色は発生源の色で解決する | precedent『アタック時を含む効果1つを、Lvを無視して』→CB08-051（手元）・CB08-X06（破壊したスピリット）。型grep fireLastMovedTrigger→source3値のみ |
| **F1012-2** | CB10-006・CB10-007・CB10-010・CB10-015・CB10-018・CB10-027・CB10-034・CB10-041・CB10-048・CB10-054・CB10-055・CB10-056・CB10-057・CB10-058 | CB0911_PARTS.md の F0911-3 と同じ部品。軽減シンボル側はreductionAlsoColor scope:selfで書けるが、場のシンボルだけを追加色としても扱いカード/スピリットの色は増やさない形が無い。既存colorAsは色も追加し、Q13819等『赤1色のまま』と食い違う／「シンボルと軽減シンボルは赤としても扱う」はシンボルだけを加えカード/スピリットの色は変えない（Q13871・Q13886・Q13901）。軽減側は reductionAlsoColor scope:self で書けるが、場のシンボルだけを加える器が無く、既存 colorAs は色も加えてしまう／場のシンボルだけを追加色として扱いカードの色は増やさない器が無い。colorAsは色も増え、symbolAddGrantはシンボル数が増え、reductionAlsoColorは軽減シンボルだけ | colorAsにsymbolOnly:true（色は追加せずシンボル色だけ追加）を足すか、専用kind symbolAlsoColor（levels:null・color必須）を新設し、reductionAlsoColorと対で書く／シンボル色だけを追加する軸（色判定には含めない）を足し、reductionAlsoColor scope:self と組み合わせる。手札・トラッシュの軽減シンボルと場のシンボルの両方に効かせる／colorAsにシンボルだけ追加色として扱う軸を足すか新kindを作り、reductionAlsoColor（自身）と組み合わせる。シンボル数は不変・ライフを減らす数も不変 | 型grep symbolOnly/alsoSymbol→なし。CB01-027・CB04-034は印刷2色でcolorAs代用。precedent『シンボルと軽減シンボルは』→軽減のみのSD24-007／「シンボルと軽減シンボルは」で staging と実装済みカードを検索し、実装済みは無し。types で colorAs・reductionAlsoColor を確認／「シンボルと軽減シンボルは」で既存カード検索0件、colorAs（BS12-009-e1）・reductionAlsoColor（BS47-056-e1）・symbolAddGrantを確認 |
| **F1012-3** | CB10-008 | 対象filterにhighestBp・lowestCostはあるが、最もBPの低い相手スピリットだけに絞る軸が無い。効果を受けないスピリットを除いて最も低いものを数える（Q13824）必要がある | TargetFilterにlowestBp:trueを足し、highestBpと同じ候補プール解決で、効果を受けない個体を除いた最小BPだけを候補にする | 型grep lowest→lowestCostのみ。precedent『最もBPの低い』→BS45-068（最もコストの高い）。data/cards『最もBP』は高い側のみ |

## u06 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-4** | CB10-011 | extraTurnAfterThisにはskipMainStepしか無く、追加ターンでコアステップとメインステップの両方を行えない形が書けない | extraTurnAfterThisとextraTurns記録にskipCoreStep:trueを足し、追加ターンのコアステップを飛ばす（skipMainStepと併用可） | 型grep skipCoreStep→なし、skipMainStepのみ。precedent『このターン終了後、自分のターン』→BS46-X09（メインのみ）・BS44-10thX01 |
| **F1012-5** | CB10-016 | trashSummonAtEndStepはエンドステップ専用で、お互いのアタックステップ開始時にトラッシュから通常コストで召喚でき、ターンに1回（カード名ごと）という形が無い | trashSummonAtEndStepを一般化しstep:attack・turn:both・oncePerTurnByName:trueを書けるようにする（開始時点でトラッシュにあるものだけ） | 型grep trashSummon→trashSummonAtEndStepのみ。precedent『トラッシュにあるこのカードは、お互いのアタックステップ開始時』→先例なし（手札戻し系のみ） |
| **F1012-6** | CB10-019 | CB0911_PARTS.md の F0911-1 と同じ部品。symbolWhenSummoning on:changeにはステップ制限の欄が無く、『お互いのアタックステップ』の間だけ紫シンボル2つを追加する形にできない。ownMainStepOnlyは逆向き | symbolWhenSummoningにphaseTurn:{phase,turn}を足し、軽減計算時にステップとターンで判定する | 型確認symbolWhenSummoning→ownMainStepOnlyのみ。precedent【チェンジ】シンボル追加→CB08-017（ステップ制限なし） |

## u07 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-7** | CB10-021 | globalConstraint noVoidCoreGainByEffectは両陣営に効き創界神ネクサスへの配置も止めるが、本節は相手だけが対象で、創界神ネクサスにボイドから置くことは止めない（Q13860） | noVoidCoreGainByEffectにside:opponentとexceptGrandwalker:trueを必須欄として足し、coreGainBlockedでactorと行き先を見て判定する | 型・coreGainCap.ts確認→side欄なし。precedent『ボイドからコアを増やせない』→P18-07（お互い）・BS33-XX02（お互い） |
| **F1012-8** | CB10-023 | reviveOnDestroy（ownAll・reviveGroupAll・alsoOnReturn:leave・cost sourceCoresToTrash:1）で大枠は書けるが、発生源自身が離れる側に含まれ支払いでLv1コストを下回る場合に支払い自体を止める判定が無い（Q13863） | reviveOnDestroyのコスト可否判定で、発生源が残す対象群に含まれ支払い後のコアが最低Lvコスト未満なら支払い不可にする | 型grep sourceCoresToTrash→足りなければ不発のみ。precedent『フィールドを離れる自分のスピリットすべてを同じ状態で』→PB18-U07（疲労コスト）・BS31-065 |
| **F1012-9** | CB10-024 | activatedの発動条件に『自分の同名スピリットが1体だけ（このスピリット以外に同名がいない）』を書く形が無く、action側のifで代用すると起動できて回数だけ消費する形になる | ActivatedConditionに{ownNameCountAtMost:{name,count}}を足し、起動可否と画面・AI列挙で同じ判定を使う | 型確認ActivatedCondition→同名体数の軸なし。precedent『以外の自分のカード名：〜がいないとき』→先例なし |

## u08 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-10** | CB10-025・CB10-031 | 『召喚時』効果に「手札/トラッシュから入れ替わったときにも発揮する」文が付く。既存 swapSelfWithZone・【チェンジ】の入れ替えは召喚時を通さず、入れ替わりで場に出た個体の召喚時効果を発揮させる器が無い（fieldEvent の opponentSpiritSwapped は相手側の反応用） | triggered の onSummon エントリに「入れ替わりでも発揮」軸を足す。召喚ではないので召喚反応・召喚制限には乗せず、入れ替えを起こした効果の解決後に派生効果として解決する | precedent で同文面（入れ替わったときにも）を検索し実装済みカード無し。types で swapSelfWithZone・opponentSpiritSwapped を確認 |
| **F1012-11** | CB10-029 | トラッシュにあるこのカードが通常のバースト条件を満たしたときにトラッシュから発動でき、ゲーム中1回（同名全体・プレイヤーごと）。既存 burst の allowFromHand は手札発動だけで、トラッシュ発動の器が無い。相手のバースト発動禁止を受け、トラッシュ耐性で回避でき、セット中バーストとは宣言順に解決する（Q13874〜Q13878） | burst にトラッシュから条件で発動する軸と、プレイヤー・カード名ごとのゲーム中1回枠を足す。発動禁止・トラッシュ耐性の判定と宣言順解決は通常バーストと同じ経路に乗せる | types で allowFromHand・burst の欄を確認。BS50_PARTS の F50-13 は条件無視の別形で流用不可 |
| **F1012-12** | CB10-030 | カード名条件の自分のスピリットがいる間だけ、セットしているこのカード自身が相手の効果を受けず、相手のアタック後にも発動できる。既存 burstSetImmunity の条件はトラッシュのカード・創界神・デッキ枚数だけで場のカード名条件が無く、ownSetBurstAlsoOn は場の発生源から自分のセット中バースト全体に効く形で、このカード自身への条件つき付与が書けない。宣言後に条件を失ったら発動せず戻す再確認も要る（Q13880） | セット中バースト自身のエントリに、自分の場のカード名部分一致スピリット条件つきの免疫と追加発動条件を1つの軸で足し、適用時に条件を再確認する | types で burstSetImmunity・ownSetBurstAlsoOn の条件欄を確認（手本 LM18-G03-e1・BS38-CP06-e1） |

## u09 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-13** | CB10-032 | トラッシュ回収誘発の対象が系統：「仮面」と「魔影」の両方を持つ自分のスピリット。既存 trashReturnOnOwnSpiritDestroyed の familyFilter は系統1つだけで、CardPick・TargetFilter の familyAll に当たる AND 条件がこの器に無い | trashReturnOnOwnSpiritDestroyed に系統 AND の形を足す。既存の単一系統形と判別できる形にし、optional な袋にしない | types で trashReturnOnOwnSpiritDestroyed・familyAll を確認（手本 BS44-089-e1・BSC32-031-e1） |
| **F1012-14** | CB10-038 | 自分のフィールドのスピリットがアタックや効果で相手スピリットを消滅/破壊したときだけ発揮し、【アクセル】・【チェンジ】などスピリットカードの効果では発揮しない（Q29491）。破壊側は fieldEvent opponentSpiritDestroyed の killerFilter で場の個体に絞れるが、消滅側の destroyedByOwnEffect は発生源の種別しか見ず、スピリットカードの【アクセル】・【チェンジ】を除外できない | 消滅側の発生源条件に「場の個体であること／usedVia が accel・change でないこと」を書ける軸を足し、破壊側と揃える | types で opponentSpiritDestroyed・killerFilter・destroyedByOwnEffect・usedVia を確認 |
| **F1012-15** | CB10-039 | Lv3・自分のターンの間、このスピリットの効果に書かれた系統：「仮面」を系統：「仮面」/「冥主」/「夜族」/「魔神」に変更する。合体ブレイヴの【合体中】効果や他から得た効果は変更しない（Q13899・Q13900）。自身の効果文中の系統指定を書き換える器が無い | このスピリット自身の印刷された効果の系統指定だけを、Lv・ターン条件つきで書き換える軸を足す。主な影響先は039-1の召喚候補 pick | precedent で同文面を検索し実装済みカード無し。types で系統書き換えの器が無いことを確認 |

## u10 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-16** | CB10-048 | kourinのソウルコアの払い方はトラッシュ/除外だけで、ライフのコア1個をボイドに置く代替が無い。ソウルコアがトラッシュにあると使えず、自分のバーストも抑止する必要がある | kourin定義とKourinModeにライフのコアをボイドに置く代替払いを足し、judgeKourinSoulでソウルコアがトラッシュに置ける状態かとライフのコア有無を判定し、ライフ減少の自分のバーストを抑止する | KOURIN.md §4.1の表とserver/src/types/kourin.ts、kourinSoulToLife/kourinSoulByHandDiscardを確認 |
| **F1012-17** | CB10-059 | symbolAddGrantにアタックしている間だけに限る見出しの軸が無く、timedEffectのシンボル追加は宣言時点の数で固定され入れ替わりで出ない | symbolAddGrantにheading attack（発生源がアタックしている間だけ有効）を足し、counterの合体ブレイヴ数を毎回数え直す | symbolAddGrantの型（effectDefSymbol.ts）とCB04-058-e3（filterのattackingOnly）、SD42-CP07-e2（timedEffect）を確認 |
| **F1012-18** | CB10-065 | peekOpponentBurstは見るだけで見たカードの色を後続の手札破棄の絞り込みに束縛できず、revealOpponentBurstは両者に公開する別物。効果を受けないバーストは見た扱いにしない処理も要る | peekOpponentBurstに後続アクションを束縛する形を足し、見たカードの色をCardPickの同色条件へ置き換えて運ぶ。効果を受けないバーストは公開のみで後続を発揮しない | peekOpponentBurst（CB01-045-e3）・revealOpponentBurst・CardPickのsameColorAsPaid等を確認 |

## u11 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-19** | CB10-066 | openedByの発生源絞り込みはカード名完全一致と創界神ネクサスの部分一致だけで、スピリットのカード名部分一致が無い | DeckEffectSourceFilterにカード名部分一致（種別指定つき）を足し、openedByとonMilledFromDeckで同じ判定を使う | effectDefOpenedBy.tsとdeckSourceFilter.ts、CB05-059（カード名完全一致）を確認 |
| **F1012-20** | CB10-067 | flashSummonFromTrashはステップ指定と支払い条件（ソウルコア必須/リザーブのみ）だけで、名前部分一致の自分のスピリットがアタック/ブロックしている間という条件と通常支払いが無い | flashSummonFromTrashに盤面条件（自分のバトラーの絞り込み）と通常支払いの軸を足す | effectDefCost.tsのflashSummonFromTrashとBSC20-006・CB04の使用例を確認 |
| **F1012-21** | CB10-068・CB10-069・CB10-070 | CB0911_PARTS.md の F0911-20 と同じ部品。combineLimitの名前指定は指定名が重ならない形で、名前部分一致のブレイヴを同名含め4つまで許し、それ以外を合体不可にする形が無い／combineLimitのbraveNamesは一致した名前が重ならないことを要求するため、カード名に「モジュール」を含むブレイヴ4つ（同語の重複可）まで合体でき、含まないブレイヴは合体できない形を書けない。braveFamiliesは系統用で名前部分一致に当たらない | combineLimitにブレイヴのカード名部分一致の軸を足し、2つ目以降は合体中も新しいブレイヴも部分一致するときだけ上限を許す／combineLimitに名前部分一致の軸（例：braveNameContains）を足し、2つ目以降の枠は合体中も新規もその語を含むときだけ開く。交換1つずつ・上限喪失時の分離は既存の合体数上限の処理に乗せる | constraintDef.tsのcombineLimitとshared/summon.tsのbraveNames判定、BS27-X06（系統指定）を確認／braveNames／braveFamilies／combineLimitで検索。BS27-X06-e1（braveFamilies）、SJ14-16（braveNamesの重複不可） |

## u12 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-22** | CB10-071 | トラッシュにあるネクサス自身を自分のメインステップに通常コストで配置する入口が無い。deployNexusは他効果からの配置action、flashSummonFromTrash／trashSummonGrantは召喚用でネクサス配置に使えない | トラッシュのこのカード自身をメインステップにコスト支払って配置できる自己配置のkind（またはGameAction）を足し、配置時効果の誘発に乗せる | FromTrash／alsoFromTrash／deployNexusで検索。flashSummonFromTrash、trashSummonGrant、handActivatedのalsoFromTrashが見つかったがネクサス自己配置は無し |
| **F1012-23** | CB10-071 | 自分のトラッシュにある条件カードすべて（系統「仮面」と「魔影」の両方、種別不問）に相手効果耐性を付与する形が無い。handCardImmuneForPidは手札用、cardSelfImmunityは自身のみ | globalConstraintにトラッシュ版（pickで絞る trashCardImmuneForPid 相当）を足し、トラッシュ参照効果の耐性判定で読む | handCardImmuneForPid／cardSelfImmunity／trashCardImmuneで検索。BS46-090-e3（手札用）、BS47-101-e2（自身のみ） |
| **F1012-24** | CB10-073 | オープンしたカード（その後手札に加える）のメイン/フラッシュ効果1つを無償発揮し、誘発効果の解決後すぐに解決する形が無い。invokeFieldMagicEffectはフィールドのマジック用、godatsuは相手手札のマジックを破棄して発揮する別経路 | オープン中のカードを対象にメイン/フラッシュ効果1つを選んで無償発揮するactionを足し、解決順は誘発効果の直後に置く。残ったカードの手札行きは既存moveCardsで書く | invokeFieldMagicEffect／godatsuで検索。BS48-056（フィールドのマジック用）が見つかった |

## u13 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-25** | CB10-077 | トラッシュのマジック自身を条件付き（系統「仮面」の自分のスピリットがいる間）でフラッシュ使用する入口が無く、使用後の行き先をデッキの下／条件付きで手札に変える形も無い（redirectUsedMagicにデッキの下と条件付き選択が無い） | magicにトラッシュ使用の条件欄と使用後行き先（デッキの下、条件付きで手札選択可）を足すか、専用kindを新設する。コストは通常どおり支払う（Q26305） | redirectUsedMagic／alsoFromTrashで検索。handActivatedのalsoFromTrashは【チェンジ】等用でマジック使用に使えない |
| **F1012-26** | CB10-X01 | fieldEvent ownSpiritBattleEndedの主語（バトルを終えたスピリット）のシンボル数をlifeCrushのcountCounterに渡すカウンタが無い。targetSymbolsは対象指定後に数える形で、lifeCrushのcountCounterでは0になる。selfSymbolsは発生源自身用 | 出来事の主語のシンボル数を数えるEffectCounter（eventSubjectSymbols相当）を足し、fieldEventのaction解決で主語を束縛して数える | targetSymbols／selfSymbols／ownSpiritBattleEndedで検索。BS51-013-e2（固定1個）、counted.tsのtargetSymbols |
| **F1012-27** | CB10-X04 | targetNegateByHandDiscardに【煌臨中】限定のwhileKourin欄が無く、型に無い欄は書けない。また全体対象の期間付き効果（Q13953）への対象化確認と、既発揮持続効果・期間なし継続効果（Q13954・Q13955）で発揮できない扱いが現行の対象化判定で満たせるか確認が要る | targetNegateByHandDiscardにwhileKourinを足し（entryActiveは既に読む）、期間付き全体効果の適用時点でも対象化確認を通し、既発揮・期間なし継続効果では通さない | targetNegateByHandDiscard／whileKourinで検索。BSC24-X02-e2、BS26-029-e2。他kindにはwhileKourin欄あり |

## u14 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-28** | CB12-009 | flashSummonFromHand の handOrTrash は payment free の枝にしか無く、通常コスト支払いで手札/トラッシュから召喚できない | 通常支払いの枝にも from handOrTrash を足す | flashSummonFromHand handOrTrash を型で検索。SD41-002 は無償 |
| **F1012-29** | CB12-011 | 相手手元のカードを指定してそのコストを後段の破壊上限に運ぶ器が無い。peekOpponentBurst はバースト専用 | 相手手元指定アクションを追加し、指定カードのコストを引数で後段へ運ぶ | 先例検索で CB12-011-2 は先例なし。peekOpponentBurst/maxCostAsLast を型で確認 |
| **F1012-30** | CB12-023 | 対象指定時の無効化コストが合体ブレイヴと手元ブレイヴの入れ替えである形が無い | targetNegate 系にブレイヴ入れ替えコストの枝を足す | targetNegateByExhaust 等を型で検索 |

## u15 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-31** | CB12-025 | immunityGrant にスピリット状態限定の軸が無く合体中まで破壊耐性が効く | immunityGrant に whileSpirit を足す | immunityGrant 型と BS25-003-e1 を確認 |
| **F1012-32** | CB12-028 | globalConstraint に無効化不可の軸が無く coreIntakeSelfOnly だけ無効化できてしまう | globalConstraint エントリに unnegatable を足す | constraint の unnegatable と globalConstraint 型を確認 |
| **F1012-33** | CB12-028 | killerFilter は消滅を除くため、名前/系統条件の個体が効果で消滅させた場合を数えられない | 消滅も含む killer 絞り込みと体数カウントを足す | killerFilter/destroyedByOwnEffect の型コメントを確認 |

## u16 の部品

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 | 検索した言葉と、見つかったカード（`data/cards`） |
|:-- |:-- |:-- |:-- |:-- |
| **F1012-34** | CB12-X01 | 相手アタックステップ開始時に条件付きでバースト条件を無視する軸が無い | バーストに開始時条件無視の宣言窓を足す | burst immediateOn 等を型で検索 |
| **F1012-35** | CB12-X01 | バースト効果解決中だけ発生源を無色にする汎用軸が無い | burst エントリに colorless を足す | colorlessWhenVia は特定経路専用と型で確認 |
| **F1012-36** | CB12-X01 | designate した対象を atBattleEnd まで束縛し発生源離脱後も破壊する保証が無い | atBattleEnd 予約に指定対象 id を束縛する | designate/atBattleEnd 型を確認 |
