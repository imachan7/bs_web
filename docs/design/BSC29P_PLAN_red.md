# BSC29P 処理順の表（赤・14枚）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の赤単色カード 14 枚（全 58 枚のうち赤 14 枚・30 節）。

- 根拠の `Q番号` は `docs/design/{BSC29,LM16,SJ16,P16}_QA.md` および `TWELVE_GODS_GENERIC_QA.md` からの原文引用。
- 根拠の `CONFIRMED_RULES.md` は行番号で示す。
- 既存の部品だけで書ける節のテスト欄は `—（既存）`。

## BSC29-004 茂上家の晩餐（ネクサス／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-004-1 | Lv1・Lv2。自分のスピリットが破壊されたとき（同時破壊でも1回。破壊待機中・解決の列で発揮）、相手のネクサス1つを破壊する（強制）。 | CONFIRMED_RULES.md 26行（同時破壊でも誘発は1回）。先例 `BS01-106-e1`・`BS17-068-e2`（`fieldEvent` `ownSpiritDestroyed`） | `fieldEvent` `event:"ownSpiritDestroyed"`, `levels:[1,2]`, `action:{type:"destroy", nexus:"only", count:1}` | —（既存） |
| BSC29-004-2 | Lv2『自分のアタックステップ』。自分のスピリットがアタックしたとき、カード名に「蟹」/「カニ」/「ガニ」と入っている相手のスピリット1体を破壊する（強制）。 | CONFIRMED_RULES.md 157行（アタックしたときの誘発）。先例 `BS23-009-e1`（`fieldEvent` `anySpiritAttacked`） | `fieldEvent` `event:"anySpiritAttacked"`, `levels:[2]`, `phase:"attack"`, `turn:"own"`, `ownOnly:true`, `action:{type:"destroy", count:1, filter:{nameContains:["蟹","カニ","ガニ"]}}` | —（既存） |

## BSC29-005 黎明（ネクサス／赤／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-005-1 | Lv1・Lv2『自分のアタックステップ』。系統：「光導」を持つ自分のスピリットすべてに、相手のスピリット/アルティメット1体を指定してアタックできる効果（疲労状態も指定可）を与える。 | Q23633「はい、指定してアタックできます。」。先例 `BS34-062-e1`（`constraintGrant` `canDirectAttack`） | `constraintGrant` `levels:[1,2]`, `phase:"attack"`, `turn:"own"`, `target:"ownAll"`, `familyFilter:"光導"`, `constraint:{type:"canDirectAttack", targetFilter:"any", includeUltimate:true}` | —（既存） |
| BSC29-005-2 | Lv2『自分のアタックステップ』。自分のカード名完全一致 `[光龍騎神サジット・アポロドラゴン]` がBPを比べ相手のスピリットだけを破壊したとき、自分の合体スピリットに合体しているブレイヴ1つにつき（スピリット状態のブレイヴは数えない）、相手のライフのコア1個を相手のリザーブに置く。 | 先例 `BS13-X01`・`effectCounter.ts` 77行（`ownCombinedBraves`）。完全一致の判定は `BSC29-028` Q29708「カード名が完全一致していなければ発揮できません。」と同形 | `battleWon` `levels:[2]`, `turn:"own"`, `role:"any"`, `action:{type:"removeCores", from:["life"], to:"reserve", count:1, countCounter:"ownCombinedBraves"}`。足りない部品：**F1** `battleWon.winnerName`（完全一致）。既存の `battleWon` は部分一致の `winnerNameContains` しか持たず、`if` 等の組み合わせでは勝者個体の完全一致を絞れないため。 | 動く：`[光龍騎神サジット・アポロドラゴン]` がBP比べで相手スピリットだけを破壊し合体ブレイヴ2つなら相手ライフ2個をリザーブへ／動かない：カード名に別語が付く派生体や効果破壊、相打ちでは発揮しない |

## BSC29-006 コケツにいらずんばコージを得ず（ネクサス／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-006-1 | Lv1・Lv2『自分のアタックステップ』。自分のスピリットすべてに、BP10000以上の相手のスピリット/アルティメット1体を指定してアタックできる効果（疲労状態も指定可）を与える。 | Q23634「はい、指定してアタックできます。」。先例 `constraintDef.ts` 27行（`canDirectAttack.targetMinBp`）・`BS34-062-e1` | `constraintGrant` `levels:[1,2]`, `phase:"attack"`, `turn:"own"`, `target:"ownAll"`, `constraint:{type:"canDirectAttack", targetFilter:"any", includeUltimate:true, targetMinBp:10000}` | —（既存） |
| BSC29-006-2 | Lv2『相手のアタックステップ』。相手によって自分のライフが減ったとき、BP7000以下の相手のスピリット1体を破壊する（強制）。 | 先例 `BS39-060-e1`（`fieldEvent` `ownLifeDamaged`） | `fieldEvent` `event:"ownLifeDamaged"`, `levels:[2]`, `phase:"attack"`, `turn:"opponent"`, `action:{type:"destroy", count:1, filter:{maxBp:7000}}` | —（既存） |

## BSC29-015 クリムゾンストライク（マジック／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-015-1 | メイン：このターンの間、自分のスピリット1体をBP+10000し、`【真・激突】`（アタック時、相手のスピリット/アルティメットは可能ならブロックする）を与える。解決時にカード名に「ヴルム」と入っている自分のスピリットがいれば、さらに自分はデッキから2枚ドローする（「さらに」は同時。対象選択後に同時解決）。 | Q26203（【真・激突】編参照）。CONFIRMED_RULES.md 105行（「さらに」は同時）。先例 `BS25-072-e1`（`timedEffect` `bp`＋`opponentMustBlock` `includeUltimate:true, shinGekitotsu:true`＋`keyword:"shinGekitotsu"`） | `magic` `timing:"main"`, `action:{type:"sequence", actions:[{type:"timedEffect", duration:"turn", side:"own", count:1, content:[{type:"bp", amount:10000},{type:"keyword", keyword:"shinGekitotsu"},{type:"opponentMustBlock", includeUltimate:true, shinGekitotsu:true}]},{type:"if", cond:{count:{ownSpirits:{nameContains:"ヴルム"}}, atLeast:1}, then:{type:"draw", count:2}}]}` | —（既存） |
| BSC29-015-2 | フラッシュ：このターンの間、自分または相手のスピリット1体をBP+3000する。 | 先例 `BS01-117-e2`（`timedEffect` `bp` `duration:"turn"` `side:"both"`） | `magic` `timing:"flash"`, `action:{type:"timedEffect", duration:"turn", side:"both", count:1, content:[{type:"bp", amount:3000}]}` | —（既存） |

## BSC29-016 ビビッとビクトリー!!（マジック／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-016-1 | トラッシュにあるこのカード自身の効果：自分の赤のスピリットがBPを比べ相手のスピリットだけを破壊したとき、手札に戻る（強制。トラッシュに複数枚あればすべて戻る）。 | Q26204「はい、3枚すべて手札に戻ります。」 | 足りない部品：**N1** `trashReturnOnBattleWon`（`winnerColor: "red"`）。トラッシュのカードは場の発生源でないため `battleWon` や `fieldEvent` に乗らず、既存の `trashReturnOnOwn*` 系は破壊・重疲労の監視しか持たないため `sequence`／`if` 等の組み合わせで書けない。 | 動く：自分の赤スピリットがBP比べで相手スピリットだけを破壊したときトラッシュの同名3枚すべてが手札に戻る／動かない：緑スピリットの勝利、相打ち、アルティメット破壊では戻らない |
| BSC29-016-2 | フラッシュ：BP4000以下の相手のスピリット2体を選んで同時に破壊する（2体未満ならいるだけ）。 | CONFIRMED_RULES.md 40行（1文の複数対象は全部選んでから同時適用）。先例 `BS01-116-e1`（`destroy` `count:2` `filter:{maxBp:4000}`） | `magic` `timing:"flash"`, `action:{type:"destroy", count:2, filter:{maxBp:4000}}` | —（既存） |

## BSC29-017 ライジングサン（マジック／赤／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-017-1 | フラッシュ：解決時にカード名に「アポロ」と入っている自分のスピリット/アルティメットがいなければ、①BP合計5000まで相手のスピリットを好きなだけ選んで同時破壊、または②相手のネクサス1つを破壊、のいずれかを選んで実行する。いれば、かわりにBP合計10000まで相手のスピリットを好きなだけ破壊し、同時に相手のネクサス1つを破壊する。 | CONFIRMED_RULES.md 40行・105行（複数対象・し、は同時）。先例 `BS34-072-e1`（`simultaneous` `destroy`＋ネクサス破壊）・`BS10-098-e1`（`chooseActionMode`） | `magic` `timing:"flash"`, `action:{type:"if", cond:{count:{ownSpirits:{kinds:["spirit","ultimate"], nameContains:"アポロ"}}, atLeast:1}, then:{type:"simultaneous", actions:[{type:"destroy", count:"any", budget:{by:"bp", amount:10000}},{type:"destroy", nexus:"only", count:1}]}, else:{type:"chooseActionMode", modes:[{label:"BP合計5000まで破壊", actions:[{type:"destroy", count:"any", budget:{by:"bp", amount:5000}}]},{label:"相手のネクサス1つを破壊", actions:[{type:"destroy", nexus:"only", count:1}]}]}}` | —（既存） |

## BSC29-018 勝ちへの固執（マジック／赤／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-018-1 | フラッシュ：系統：「神皇」を持つ相手のスピリット1体を破壊する。 | 先例 `BS35-086-e1`（`destroy` `count:1` `filter:{family:"神皇"}`） | `magic` `timing:"flash"`, `action:{type:"destroy", count:1, filter:{family:"神皇"}}` | —（既存） |

## LM16-01 甲寅獣リボル・コレオン（スピリット／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-01-1 | メイン【アクセル：コスト4(赤2)】（手札から使用）：自分のデッキを上から3枚オープンできる（オープンしないことも選べる）。オープンしたら、その中の系統：「異魔神」を持つブレイヴカード1枚と系統：「神皇」/「十冠」を持つスピリットカード1枚を手札に加え、残ったカードは破棄する。この効果発揮後、このカードはオープンして手元に置く。 | Q18951（【アクセル】編参照）・Q18952「はい、相手にもカードを見せてください。」。先例 `BS39-RV007-e1`（`handActivated`＋`redirectUsedMagic` `to:"tegamoto"`）・`BS39-030-e1`（`revealOpen`＋`moveCards`） | `handActivated` `timing:"main"`, `cost:{pay:4, reduction:["red","red"]}`, `asSpiritEffect:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:3, optional:true},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"brave", family:"異魔神"}},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"spirit", family:["神皇","十冠"]}},{type:"moveCards", from:"revealed", count:"all", dest:"trash"},{type:"settleDerived"},{type:"redirectUsedMagic", to:"tegamoto"}]}` | —（既存） |
| LM16-01-2 | Lv1・Lv2・Lv3『このスピリットの召喚時』。手元から召喚したとき、自分の手札にある系統：「異魔神」を持つブレイヴカード1枚を、コストを支払わずに召喚できる（召喚したブレイヴの召喚時効果も発揮。手札から召喚した場合は召喚時効果が発揮せず、相手の召喚時バーストも発動不可）。 | Q18953「はい、発揮されます。」・Q18954「いいえ、発動できません。」。先例 `ifCond.ts` 28行（`selfSummonedFrom:"tegamoto"`）・`BS37-002-e2` | `triggered` `trigger:"onSummon"`, `levels:[1,2,3]`, `optional:true`, `condition:{selfSummonedFrom:"tegamoto"}`, `action:{type:"summon", from:"hand", bravesOnly:true, familyFilter:"異魔神", declinable:true}` | —（既存） |

## LM16-04 バトルスピリッツ 烈火魂（ネクサス／赤／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-04-1 | Lv1・Lv2『自分のアタックステップ』。ソウルコアが置かれている自分のスピリットがアタックしたとき、BP5000以下の相手のスピリット/アルティメット1体を破壊する（強制）。 | CONFIRMED_RULES.md 157行。先例 `BS31-076-e1`（`fieldEvent` `anySpiritAttacked` `subjectFilter:{hasSoulCore:true}`） | `fieldEvent` `event:"anySpiritAttacked"`, `levels:[1,2]`, `phase:"attack"`, `turn:"own"`, `ownOnly:true`, `subjectFilter:{hasSoulCore:true}`, `action:{type:"destroy", count:1, filter:{kinds:["spirit","ultimate"], maxBp:5000}}` | —（既存） |
| LM16-04-2 | Lv2『自分のアタックステップ』。ソウルコアが置かれている自分のスピリットすべてに赤のシンボル1つを追加する。 | 先例 `SD30-X01-e3`（`symbolAddGrant` `filter:{hasSoulCore:true}`） | `symbolAddGrant` `levels:[2]`, `target:"ownAll"`, `filter:{hasSoulCore:true}`, `color:"red"`, `count:1`, `phaseTurn:{phase:"attack", turn:"own"}` | —（既存） |

## SJ16-01 紅き神馬エグゼシード・レッド（スピリット／赤／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| SJ16-01-1 | Lv1・Lv2・Lv3【封印】『このスピリットのアタック時』。このスピリットの `[ソウルコア]` を自分のライフに置ける（任意）。 | Q18705（《封印》編参照）。先例 `SD33-X01-e1`（`triggered` `keyword:"fuuin"` `moveSoulCore` `from:"self"` `to:"life"` `optional:true`） | `triggered` `trigger:"onAttack"`, `keyword:"fuuin"`, `levels:[1,2,3]`, `optional:true`, `action:{type:"moveSoulCore", from:"self", to:"life", optional:true}` | —（既存） |
| SJ16-01-2 | 【封印時】Lv1・Lv2・Lv3『このスピリットのアタック時』。相手のスピリット/アルティメット1体を指定してアタックできる（疲労状態も可）。この効果で指定アタックしたバトルがブロックされた場合、そのバトル終了時に相手のライフのコア1個を相手のリザーブに置き、同時に自分はデッキから1枚ドローする（ブロッカーが途中で場を離れても発揮。指定アタックしなかった場合は発揮しない）。 | Q18706「はい、指定してアタックできます。」・Q18707「はい、減らせます。」・Q18708「いいえ、指定アタックしなければ、この《封印時》効果を発揮したことにならないので、減らすことはできません。」・Q18709「はい、このスピリットの《封印時》効果と、与えられた【走破】で、同じスピリットを指定してアタックすれば、両方の効果が発揮されます。」。先例 `SD33-X01-e2`（`directAttack` `allowRedesignate:true`＋`then:[atBattleEnd {onlyIfBlocked:true}]`） | `triggered` `trigger:"onAttack"`, `levels:[1,2,3]`, `condition:{soulCoreIn:{whose:"own", zone:"life"}}`, `action:{type:"directAttack", constraint:{type:"canDirectAttack", targetFilter:"any", includeUltimate:true}, allowRedesignate:true, then:[{type:"atBattleEnd", onlyIfBlocked:true, action:{type:"simultaneous", actions:[{type:"removeCores", from:["life"], to:"reserve", count:1},{type:"draw", count:1}]}}]}` | —（既存） |
| SJ16-01-3 | Lv2・Lv3『このスピリットのアタック時』。このバトルの間、このスピリットをBP+10000する（期間記述のないアタック時BP上昇はバトルの間）。 | 先例 `BS01-018-e1`・`BS35-008-e2`（『アタック時』の期間省略BP+は `duration:"battle"`） | `triggered` `trigger:"onAttack"`, `levels:[2,3]`, `optional:false`, `action:{type:"timedEffect", duration:"battle", target:"self", content:[{type:"bp", amount:10000}]}` | —（既存） |

## SJ16-07 緋の鳥ゲイル・フェニックス・イグナ（スピリット／赤／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| SJ16-07-1 | Lv1・Lv2【封印】『このスピリットのアタック時』。このスピリットの `[ソウルコア]` を自分のライフに置ける（任意）。 | Q18712（《封印》編参照）。先例 `SD33-X01-e1` | `triggered` `trigger:"onAttack"`, `keyword:"fuuin"`, `levels:[1,2]`, `optional:true`, `action:{type:"moveSoulCore", from:"self", to:"life", optional:true}` | —（既存） |
| SJ16-07-2 | 【封印時】Lv1・Lv2『このスピリットのアタック時』。ターンに1回、系統：「神皇」/「十冠」を持つ自分のスピリット1体を回復させる。 | 先例 `BS35-011-e2`（`condition:{soulCoreIn:{whose:"own", zone:"life"}}`＋`oncePerTurn:true`） | `triggered` `trigger:"onAttack"`, `levels:[1,2]`, `oncePerTurn:true`, `condition:{soulCoreIn:{whose:"own", zone:"life"}}`, `action:{type:"refresh", count:1, filter:{family:["神皇","十冠"]}}` | —（既存） |
| SJ16-07-3 | Lv2『自分のアタックステップ』。系統：「神皇」/「十冠」を持つ自分のスピリットがアタックしたとき、自分はデッキから1枚ドローする。 | 先例 `BS35-075-e1`（`fieldEvent` `anySpiritAttacked` `subjectFilter:{family:["神皇","十冠"]}`） | `fieldEvent` `event:"anySpiritAttacked"`, `levels:[2]`, `phase:"attack"`, `turn:"own"`, `ownOnly:true`, `subjectFilter:{family:["神皇","十冠"]}`, `action:{type:"draw", count:1}` | —（既存） |

## SJ16-08 赤き騎士チキンナイト（スピリット／赤／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| SJ16-08-1 | Lv1・Lv2・Lv3。このスピリットの色とシンボルは緑としても扱う（1シンボルで赤緑同時軽減は不可）。 | Q18713「いいえ、赤であると同時に緑としても扱います。」・Q18714「いいえ、軽減できるのはどちらか1つの色だけです。」。先例 `BS35-003-e1`（`colorAlsoAs`＋`symbolAlsoColor`） | `colorAlsoAs` `levels:[1,2,3]`, `target:"self"`, `color:"green"` および `symbolAlsoColor` `levels:[1,2,3]`, `target:"self"`, `color:"green"` | —（既存） |
| SJ16-08-2 | Lv1・Lv2・Lv3『自分のメインステップ』。自分の手札にある `[緋の鳥ゲイル・フェニックス・イグナ]` を召喚するとき、そのコストを-1する（複数体いれば重複し、軽減シンボルも併用可）。 | Q18715「はい、コスト5になります。さらに、軽減シンボルで支払うコストを減らせます。」。先例 `BS35-003-e2`（`costMod` `mode:"add"` `cardName` `amount:-1` `fromHandOnly:true`） | `costMod` `mode:"add"`, `levels:[1,2,3]`, `phaseTurn:{phase:"main", turn:"own"}`, `fromHandOnly:true`, `cardName:"緋の鳥ゲイル・フェニックス・イグナ"`, `amount:-1` | —（既存） |

## P16-04 蒼き神馬エグゼシード・ブルー（スピリット／赤／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| P16-04-1 | Lv1・Lv2・Lv3【封印】『このスピリットのアタック時』。このスピリットの `[ソウルコア]` を自分のライフに置ける（任意）。 | Q17979（《封印》編参照）。先例 `SD33-X01-e1` | `triggered` `trigger:"onAttack"`, `keyword:"fuuin"`, `levels:[1,2,3]`, `optional:true`, `action:{type:"moveSoulCore", from:"self", to:"life", optional:true}` | —（既存） |
| P16-04-2 | 【封印時】Lv1・Lv2・Lv3『このスピリットのアタック時』。BP12000以下の相手のスピリット/アルティメット1体を破壊できる（任意）。この効果で実際にスピリット/アルティメットを破壊したとき、ターンに1回、このスピリットは回復する。 | CONFIRMED_RULES.md 22行（残るで阻止できる「破壊したとき」）。先例 `BS35-X01-e2`（`destroy`＋`if` `{count:"lastDestroyedCount", atLeast:1}`＋`oncePerTurn`） | `triggered` `trigger:"onAttack"`, `levels:[1,2,3]`, `optional:true`, `condition:{soulCoreIn:{whose:"own", zone:"life"}}`, `action:{type:"sequence", actions:[{type:"destroy", count:1, filter:{kinds:["spirit","ultimate"], maxBp:12000}},{type:"if", cond:{count:"lastDestroyedCount", atLeast:1}, then:{type:"refresh", target:"self", oncePerTurn:true}}]}` | —（既存） |
| P16-04-3 | Lv3『自分のアタックステップ』。このスピリットに赤のシンボル1つを追加する。 | 先例 `BS10-008-e2`（`symbolAddGrant` `target:"self"` `color:"red"`） | `symbolAddGrant` `levels:[3]`, `target:"self"`, `color:"red"`, `count:1`, `phaseTurn:{phase:"attack", turn:"own"}` | —（既存） |

## P16-11 深紅の龍王ウロヴォリアス・スカーレット（スピリット／赤／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| P16-11-1 | Lv1・Lv2・Lv3【封印】『このスピリットの召喚時』。自分のリザーブの `[ソウルコア]` を自分のライフに置ける（任意）。 | Q17983（《封印》編参照）。先例 `BS36-004-e1`（`triggered` `onSummon` `keyword:"fuuin"` `moveSoulCore` `from:"reserve"` `to:"life"`） | `triggered` `trigger:"onSummon"`, `keyword:"fuuin"`, `levels:[1,2,3]`, `optional:true`, `action:{type:"moveSoulCore", from:"reserve", to:"life", optional:true}` | —（既存） |
| P16-11-2 | 【封印時】Lv1・Lv2・Lv3『自分のターン』。自分の各ステップ（スタート〜エンドの全7ステップ）の開始時、BP5000以下の相手のスピリット1体を破壊できる（任意）。 | 先例 `effectDefTrigger.ts` 164行（`step:"each"` `beforeStepAction:true`）・`BS36-019-e2` | `step` `step:"each"`, `turn:"own"`, `levels:[1,2,3]`, `beforeStepAction:true`, `optional:true`, `condition:{soulCoreIn:{whose:"own", zone:"life"}}`, `action:{type:"destroy", count:1, filter:{maxBp:5000}}` | —（既存） |
| P16-11-3 | Lv2・Lv3『自分のアタックステップ』。系統：「神皇」/「十冠」を持つ自分のスピリット（このスピリット自身も含む）のアタックまたは効果によって相手のライフが減るとき、相手のライフのソウルコア以外の通常コアはリザーブではなくボイドに置かれる（ソウルコアを選んだ場合はリザーブへ）。 | Q17984「はい、ボイドに置かれます。」・Q17985「はい、発揮しません。この効果でボイドに置けるのは通常のコアだけで、ソウルコアはリザーブに置かれます。」 | `constraintGrant` `levels:[2,3]`, `phase:"attack"`, `turn:"own"`, `target:"ownAll"`, `familyFilter:["神皇","十冠"]`, `constraint:{type:"lifeDamageToVoid"}`。足りない部品：**F10** `lifeDamageToVoid` を効果による相手のライフ減少（`actions/life.ts`・`removeCores.ts`）にも適用する。既存の `lifeDamageToVoid` は `battleResolve.ts` のアタックダメージしか見ず、`opponentLifeDamageToVoid` は発生源スピリットの系統を絞れないため `if`／`timedEffect` 等の組み合わせで書けない。 | 動く：神皇/十冠スピリットのアタック・効果の両方で相手ライフ通常コアがボイドへ行き、ソウルコアはリザーブへ行く／動かない：神皇/十冠を持たないスピリットやマジックによるライフ減少ではリザーブへ行く |
