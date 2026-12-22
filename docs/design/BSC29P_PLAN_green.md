# BSC29P 処理順の表（緑・9枚）

対象：`data/staging/{BSC29,LM16,PB16,SJ16,P16}.json` のうち `data/cards/` 未登録の緑単色カード 9 枚（全 58 枚のうち緑 9 枚・19 節）。

- 根拠の `Q番号` は `docs/design/{BSC29,LM16,SJ16}_QA.md` からの原文引用。
- 根拠の `CONFIRMED_RULES.md` は行番号で示す。
- 既存の部品だけで書ける節のテスト欄は `—（既存）`。

## BSC29-010 始まりのカード（ネクサス／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-010-1 | Lv1・Lv2。自分の `[酉の十二神皇ゲイル・フェニックス]`（完全一致）を召喚したとき、ボイドからコア3個を自分のスピリット1体に置く。 | CONFIRMED_RULES.md 41行（召喚されたときの同時発揮）。完全一致は `BSC29-028` Q29708 と同形。先例 `BS30-029-e1`（`fieldEvent` `ownSpiritSummoned` `subjectFilter:{nameIs}`） | `fieldEvent` `event:"ownSpiritSummoned"`, `levels:[1,2]`, `subjectFilter:{nameIs:"酉の十二神皇ゲイル・フェニックス"}`, `action:{type:"placeCores", from:"void", to:"spirit", count:3}` | —（既存） |
| BSC29-010-2 | Lv2『お互いのアタックステップ』。自分の `[酉の十二神皇ゲイル・フェニックス]`（完全一致）がバトルしている間（アタック中またはブロック中）、相手はバーストを発動できない。 | 先例 `BS19-060-e1`（`globalConstraint` `opponentCantBurst`＋`condition:{ownBattlerMatches:{nameIs}}`） | `globalConstraint` `levels:[2]`, `phase:"attack"`, `turn:"both"`, `constraint:{type:"opponentCantBurst"}`, `condition:{ownBattlerMatches:{nameIs:"酉の十二神皇ゲイル・フェニックス"}}` | —（既存） |

## BSC29-011 苦渋の決断（ネクサス／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-011-1 | Lv1・Lv2『自分のドローステップ』。通常のドローをするかわりに、相手のセットしているバースト1つを公開して相手の手札に戻すことができる（任意。このネクサスが2つあっても通常のドローかバースト1つ戻すかのどちらか1つのみ。セット時に相手の効果を受けないバーストは戻せない）。 | Q23644「いいえ、できません。このネクサスが2つあっても、通常のドローをするか、バースト1つを手札に戻すか、どちらか1つしかできません。」・Q23645「はい、公開します。セットしているとき相手の効果を受けないバーストは手札に戻すことはできません。」。先例 `effectAction.ts` 184行・314行（`skipDrawStep`＋`discard` `from:"burst"` `side:"opponent"` `dest:"hand"`） | `step` `step:"draw"`, `turn:"own"`, `levels:[1,2]`, `beforeStepAction:true`, `optional:true`, `action:{type:"sequence", actions:[{type:"skipDrawStep"},{type:"discard", from:"burst", side:"opponent", dest:"hand", count:1}]}` | —（既存） |
| BSC29-011-2 | Lv2『お互いのアタックステップ』。自分の緑のスピリットがBPを比べ相手のスピリットだけを破壊したとき、ボイドからコア1個を自分のスピリット1体に置く。 | 先例 `BS11-062-e2`（`battleWon` `winnerColorFilter:"green"`） | `battleWon` `levels:[2]`, `role:"any"`, `winnerColorFilter:"green"`, `action:{type:"placeCores", from:"void", to:"spirit", count:1}` | —（既存） |

## BSC29-021 卯咲ウサギの試練（マジック／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-021-1 | フラッシュ（この効果はメインステップで使えない）：このターンの間、自分の手札にある効果名に「神速」を含む効果（`【神速】`・`《神速封印》`・`【ソウル神速】`・`【烈神速】` 等）を持つスピリットカードを召喚するとき、そのコストを4にできる（「できる」のため使わずに本来のコストで召喚してもよい。4 は総コストで、そこからさらに軽減できる：CONFIRMED_RULES.md 142行）。 | Q26205「はい、「神速」という単語が効果名に入っていれば含まれます。」。メインステップ使用不可は先例 `effectDefContinuous.ts` 21行（`castRestriction` `notInMainStep:true`）・`effectDef.ts` 95行（`mainForbidden:true`） | `castRestriction` `notInMainStep:true`（または `magic` `mainForbidden:true`）＋`magic` `timing:"flash"`, `action:{type:"lendSelfThisTurn"}`＋`costMod` `mode:"set"`, `lentOnly:true`, `fromHandOnly:true`, `cardTypeFilter:"spirit"`, `setTo:4`。足りない部品：**F3** `costMod`（`mode:"set"`）の `keywordFilter` 配列化（`["soku","soulSoku","retsuSoku","sokuFuuin"]` 等）＋`optional?: true`（「コストを4にできる」）。既存の `costMod`（`mode:"set"`）は `keywordFilter` が単一キーワードのみで強制置換しか持たず、`if`／`chooseActionMode` 等では召喚コスト計算に挟めないため。 | 動く：フラッシュ使用後、手札の【神速】/【ソウル神速】/【烈神速】/《神速封印》持ちスピリットをコスト4で召喚でき、元が安い場合は通常コストも選べる／動かない：メインステップでは使用できず、手元や【神速】名を含まないカードには効かない |

## BSC29-022 エメラルドブレス（マジック／緑／コスト3）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-022-1 | フラッシュ：相手のスピリット1体を疲労させる。その後、自分の `[剣王獣ビャク・ガロウ]`（完全一致）がいるとき、疲労状態の相手のスピリット/アルティメットすべてを手札に戻す（「その後」なので順次）。 | CONFIRMED_RULES.md 123行（「その後」は順次）。完全一致は `BSC29-028` Q29708 と同形。先例 `BS32-076-e1`（`sequence` `exhaust`→後段） | `magic` `timing:"flash"`, `action:{type:"sequence", actions:[{type:"exhaust", count:1},{type:"if", cond:{count:{ownSpirits:{nameIs:"剣王獣ビャク・ガロウ"}}, atLeast:1}, then:{type:"return", to:"hand", all:true, filter:{kinds:["spirit","ultimate"], rested:true}}}]}` | —（既存） |

## BSC29-023 ズバッとビシッと大勝利!!（マジック／緑／コスト6）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| BSC29-023-1 | トラッシュにあるこのカード自身の効果：自分の緑のスピリットがBPを比べ相手のスピリットだけを破壊したとき、手札に戻る（強制。トラッシュに複数枚あればすべて戻る）。 | Q26206「はい、3枚すべて手札に戻ります。」 | 足りない部品：**N1** `trashReturnOnBattleWon`（`winnerColor: "green"`）。トラッシュのカードは場の発生源でないため `battleWon` や `fieldEvent` に乗らず、既存の `trashReturnOnOwn*` 系は破壊・重疲労の監視しか持たないため `sequence`／`if` 等の組み合わせで書けない。 | 動く：自分の緑スピリットがBP比べで相手スピリットだけを破壊したときトラッシュの同名3枚すべてが手札に戻る／動かない：赤スピリットの勝利、相打ち、アルティメット破壊では戻らない |
| BSC29-023-2 | フラッシュ：疲労状態の相手のスピリット/アルティメット1体を手札に戻す。 | 先例 `BS25-075-e2`（`return` `to:"hand"` `count:1` `filter:{kinds:["spirit","ultimate"], rested:true}`） | `magic` `timing:"flash"`, `action:{type:"return", to:"hand", count:1, filter:{kinds:["spirit","ultimate"], rested:true}}` | —（既存） |

## LM16-03 辛酉鳥ゲイル・チキンナイト（スピリット／緑／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| LM16-03-1 | メイン【アクセル：コスト4(緑2)】（手札から使用）：自分のデッキを上から3枚オープンできる。その中の系統：「異魔神」を持つブレイヴカード1枚と系統：「神皇」/「十冠」を持つスピリットカード1枚を手札に加え、残ったカードは破棄する。この効果発揮後、このカードはオープンして手元に置く。 | Q18959（【アクセル】編参照）・Q18960「はい、相手にもカードを見せてください。」。先例 `BS39-RV007-e1`・`BS39-030-e1` | `handActivated` `timing:"main"`, `cost:{pay:4, reduction:["green","green"]}`, `asSpiritEffect:true`, `action:{type:"sequence", keepScope:true, actions:[{type:"revealOpen", count:3, optional:true},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"brave", family:"異魔神"}},{type:"moveCards", from:"revealed", count:1, dest:"hand", pick:{cardType:"spirit", family:["神皇","十冠"]}},{type:"moveCards", from:"revealed", count:"all", dest:"trash"},{type:"settleDerived"},{type:"redirectUsedMagic", to:"tegamoto"}]}` | —（既存） |
| LM16-03-2 | Lv1・Lv2『このスピリットの召喚時』。手元から召喚したとき、自分の手札にある系統：「異魔神」を持つブレイヴカード1枚を、コストを支払わずに召喚できる（召喚したブレイヴの召喚時効果も発揮。手札から召喚時は不発で召喚時バーストも発動不可）。 | Q18961「はい、発揮されます。」・Q18962「いいえ、発動できません。」。先例 `ifCond.ts` 28行（`selfSummonedFrom:"tegamoto"`） | `triggered` `trigger:"onSummon"`, `levels:[1,2]`, `optional:true`, `condition:{selfSummonedFrom:"tegamoto"}`, `action:{type:"summon", from:"hand", bravesOnly:true, familyFilter:"異魔神", declinable:true}` | —（既存） |

## SJ16-02 ゲイル・フェニックス・ピーコック（スピリット／緑／コスト7）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| SJ16-02-1 | Lv1・Lv2『このスピリットの召喚時』。ボイドからコア2個を自分のスピリット1体に置く。 | 先例 `BS01-058-e1`（`placeCores` `from:"void"` `to:"spirit"` `count:2`） | `triggered` `trigger:"onSummon"`, `levels:[1,2]`, `optional:false`, `action:{type:"placeCores", from:"void", to:"spirit", count:2}` | —（既存） |
| SJ16-02-2 | Lv1・Lv2【封印】『このスピリットのアタック時』。このスピリットの `[ソウルコア]` を自分のライフに置ける（任意）。 | Q18710（《封印》編参照）。先例 `SD33-X01-e1` | `triggered` `trigger:"onAttack"`, `keyword:"fuuin"`, `levels:[1,2]`, `optional:true`, `action:{type:"moveSoulCore", from:"self", to:"life", optional:true}` | —（既存） |
| SJ16-02-3 | 【封印時】Lv1・Lv2『このスピリットのアタック時』。バトル終了時、ターンに1回、このスピリットは回復する。 | 先例 `BS35-029-e2`（`atBattleEnd` `withSelf:true` `refresh` `target:"self"`＋`oncePerTurn:true`） | `triggered` `trigger:"onAttack"`, `levels:[1,2]`, `oncePerTurn:true`, `condition:{soulCoreIn:{whose:"own", zone:"life"}}`, `action:{type:"atBattleEnd", withSelf:true, action:{type:"refresh", target:"self"}}` | —（既存） |
| SJ16-02-4 | Lv2『このスピリットのアタック時』。このバトルの間、相手はバーストを発動できない（期間記述のないアタック時のロックはバトルの間）。 | 先例 `BS17-028-e2`（`timedEffect` `duration:"battle"` `battleLock` `lock:"burst"`） | `triggered` `trigger:"onAttack"`, `levels:[2]`, `optional:false`, `action:{type:"timedEffect", duration:"battle", target:"battle", content:[{type:"battleLock", lock:"burst"}]}` | —（既存） |

## SJ16-09 翠の神馬エグゼシード・グリーン（スピリット／緑／コスト8）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| SJ16-09-1 | Lv1・Lv2・Lv3【封印】『このスピリットのアタック時』。このスピリットの `[ソウルコア]` を自分のライフに置ける（任意）。 | Q18716（《封印》編参照）。先例 `SD33-X01-e1` | `triggered` `trigger:"onAttack"`, `keyword:"fuuin"`, `levels:[1,2,3]`, `optional:true`, `action:{type:"moveSoulCore", from:"self", to:"life", optional:true}` | —（既存） |
| SJ16-09-2 | 【封印時】Lv1・Lv2・Lv3。系統：「神皇」/「十冠」を持つ自分のスピリットがアタックしている間、相手はバーストを発動できない。 | 先例 `BS35-024-e2`（`globalConstraint` `opponentCantBurst`＋`condition:{allOf:[{soulCoreIn:{whose:"own", zone:"life"}},{ownAttackerMatches:{family:["神皇","十冠"]}}]}`） | `globalConstraint` `levels:[1,2,3]`, `constraint:{type:"opponentCantBurst"}`, `condition:{allOf:[{soulCoreIn:{whose:"own", zone:"life"}},{ownAttackerMatches:{family:["神皇","十冠"]}}]}` | —（既存） |
| SJ16-09-3 | Lv2・Lv3『このスピリットのアタック時』。BPを比べ相手のスピリットだけを破壊したとき、このスピリットは回復する。 | 先例 `BS01-065-e2`（`battleWon` `role:"attacker"` `selfOnly:true` `refresh` `target:"self"`） | `battleWon` `levels:[2,3]`, `role:"attacker"`, `selfOnly:true`, `action:{type:"refresh", target:"self"}` | —（既存） |

## SJ16-10 緑の獣戦士コレオン（スピリット／緑／コスト1）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
| --- | --- | --- | --- | --- |
| SJ16-10-1 | Lv1・Lv2。このスピリットの色とシンボルは赤としても扱う（1シンボルで緑赤同時軽減は不可）。 | Q18717「いいえ、緑であると同時に赤としても扱います。」・Q18718「いいえ、軽減できるのはどちらか1つの色だけです。」。先例 `BS35-003-e1` | `colorAlsoAs` `levels:[1,2]`, `target:"self"`, `color:"red"` および `symbolAlsoColor` `levels:[1,2]`, `target:"self"`, `color:"red"` | —（既存） |
| SJ16-10-2 | Lv1・Lv2『自分のメインステップ』。自分の手札にある `[翠の神馬エグゼシード・グリーン]` を召喚するとき、そのコストを-1する（複数体いれば重複し、軽減シンボルも併用可）。 | Q18719「はい、コスト6になります。さらに、軽減シンボルで支払うコストを減らせます。」。先例 `BS35-003-e2` | `costMod` `mode:"add"`, `levels:[1,2]`, `phaseTurn:{phase:"main", turn:"own"}`, `fromHandOnly:true`, `cardName:"翠の神馬エグゼシード・グリーン"`, `amount:-1` | —（既存） |
