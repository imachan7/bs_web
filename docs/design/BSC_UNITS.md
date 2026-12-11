# BSC15〜BSC19 の実装単位（色でなく「同じ表記・同じ処理」でまとめた）

- 材料は `docs/design/BSC1*_PLAN_*.md`（処理順の表。2026-12-11 に #982 で見直し済み：`rules-check lint` 候補・❌ 0件）、`docs/design/answers/BSC1*.json`（245件すべて反映済み）、`data/staging/BSC15.json`〜`BSC19.json` のうち `data/cards` に無い184枚（BSC15:16／BSC16:43／BSC17:18／BSC18:50／BSC19:57。CP14-X09・X21・X22 を含む）、実装済みの BS24〜BS30・PROMO14。欄・部品の有無は `server/src/types/*.ts`・`shared`・`server/src/logic` を grep して確かめ、手本の効果 id は `data/cards/*.json` での実在を機械確認した（§3 の末尾）。調査役が 2026-12-11 に作成。
- 節の番号は PLAN の表の行に弾を付けた形（例: `BSC15-001-1` ＝ BSC15-001 の1行目、`CP14X09-1` ＝ CP14-X09 の1行目）。
- 表は BS24 実装前に書かれたため、表が「足りない部品」とした行の大半は BS24〜BS30 で入った器で書ける。全455節のうち既存の器だけで書けるのは約8割で、**異なる部品は F型32・N型2**（下の §1）。2026-12-09 の参考分析（collab-plan）との差は §3 の末尾。
- 表より新しい決定（優先して適用する）:
- BSC15-011 フリゲート・ゴレム（Q11496〜Q11498）：「ブレイヴすべてをコスト0として扱い」はその効果の解決中だけ、対象は合体スピリットのみ（合体アルティメットのブレイヴは対象外）、破壊するスピリットのコストは元の値で数える。`timedEffect` `braveCostAs value:0` `duration:"effect"` `side:"opponent"` → `destroy`（手本 `SD24-016-e2`）。`braveCostZero` は BS30 u05 で `braveCostAs` に改名済み。
- BSC15 の読み5行（#981 で確定）：003-1 トラッシュにあるこのカードが自分のバースト発動後に手札に戻る（自身をバーストで使った発動では戻らない）、015-3 『このスピリットの召喚時』を持つスピリットの破壊は現在の Lv で見る、002-2 ブロッカーが相手アルティメットのとき発揮しない、009-1・012-1 相手による自分のスピリット破壊後は破壊した側がアルティメットでも発動する（発動しないのは破壊された側がアルティメットの場合）。
- BSC19 の ng 回答3件（ユーザーの答えが正）：002-1・027-2 期間の書いていない『アタック時』BP+はそのバトルの間だけ（`aura` `heading:"attack"`、手本 `BS25-003-e4`）。050-3 バトルはアタックしたスピリットがいる時点でバトルになる（ブロックしていなくても関係ない）。定義は CONFIRMED_RULES §6 に記録済みで、表も直し済み。
- 疲労状態のスピリットも「疲労させる」の対象に選べる（回復状態も「回復させる」で同じ。確定規則 2026-10-22）。表の「回復状態の相手だけ」という読みは 2026-12-11 に直した（BSC16-002-2・036-2、BSC18-011-3、BSC19-021-2・048-1・049-5・X04-1・X04-2）。`exhaust` の候補生成が疲労状態を含むかは最初の使用単位で確かめる（§3）。
- 【オンステージ】本体は既存：`activated` `timing:"attackInstead"`＋`pay`（自身をデッキの下へ）→ `summon`＋`draw`（手本 `P14-16-e1`）。「【オンステージ】で召喚されたとき」は召喚側に `summonedBy:"onstage"` と書けば、自身の判定は `condition:{summonedBy:"onstage"}`、他者の召喚を聞く側は `fieldEvent ownSpiritSummoned` の `subjectFilter:{summonedBy:"onstage"}` で書ける。欠けるのは召喚候補の手元側だけ（F9）。既存 PROMO14 のオンステージ3枚（`P14-16-e1`・`P14-40-e1`・`P14-42-e1`）も効果文は「手札/手元」なのに実装は手札のみで、F9 で一緒に直る見込み（既存カードの不具合の可能性として PR に明記する）。
- 手元のカードは、どの効果で置いても手札と同様に通常使用できる（確定規則 2026-11-29）。手札破棄や手札を数える効果の対象外。欠けるのは効果による召喚の召喚元だけ（F9）。
- 【チーム：○○】は `CardData.team`（静的データ。2チームは2要素）に書く。数える側の軸（`ownTeamAtLeast`・`TargetFilter.team`・`CardPick.team`・カウンタ `{ownSpirits:{team}}`）は既存だが、現行データに team を持つカードは無く初使用。aura の `teamFilter` は静的所属しか読まないので、付与チーム（F13）にも効かせる節は `filter:{team}` で書く。
- 【超装甲】は BS25 で実装済み（`keyword` `superArmor`、手本 `BS26-024-e1`）。アルティメットの効果も防ぎ、ブレイヴの効果は防がない。
- **1ターンにアタックできる回数に上限は無い。効果文に書かれていない制限を推測で足さない。**
- 回答メモの UI 要望2件（BSC16-001-2・BSC18-004-2「UIをいい感じにしたほうがいいな」）：【オンステージ】の候補表示・選択 UI の話で、読みではない。実装単位の UI 確認で扱う。

- **レビューでの注意**：BS30 §1 の注意を引き継ぐ。`state` に書いて後で読む形は設計の3原則の3に反するので、効果データ（action）か誘発・解決の引数で運ぶ形を先に検討し、`state` に置くならその理由を書く。特に N1 マイユニット（並べた相手を出来事の引数で運ぶ）、F6（召喚時効果の発生源がブレイヴかを eventInfo で運ぶ）、F31（直前の対象は既存の `recordTargets` を読む）。

- **ユーザーに確認したい読み**：確認待ち 4件（表に **読み（未決）** の印。issue #982 に一覧コメント済み）。
1. BSC16-004-2／BSC18-007-2：【シャイニーハーツ】／【アブソリューツ】を持つ自分のスピリットが【オンステージ】で召喚されたときの誘発は、このスピリット自身が【オンステージ】で召喚されたときにも発揮するか。確定規則「場の誘発は、そのカード自身が召喚されたときは発揮しない」と BSC18-007-2 の Q11571 は発揮しない側、BSC16-004-2 の表の当初の読みは含む側。
2. BSC18-035-3：「ターンで初めて BP0 になったとき」は 035-2 の BP-10000 で BP0 になり、かつそのターン初めてのときだけか（元から0・すでに0になったものは数えない。Q19632）。
3. BSC19-X02-2：期間の書いていない「自分の手札1枚につき BP+2000」の追従範囲は、そのターンの終わりまでか、そのバトルの間だけか（Q11667 はアタック中の追従だけ）。
4. BSC19-034-2：「自分のライフが2以下のときブロックされない」は解決時点のスナップショットか、条件を満たさなくなれば止まる継続か。

## 1. 部品の表

### 既存で書ける（器と手本の効果 id・使う節）

| 部品 | 器・手本の効果 id | 使う節 |
|:-- |:-- |:-- |
| バースト自己召喚・その後コストを払って発揮 | `burst`（event `ownLifeDamaged`／`ownSpiritDestroyed`／`opponentSummonEffectResolved`）＋ `summon from:"burst"`（手本 `BS14-X04-e1`・`BS28-008-e1`・`BS14-010-e1`）＋ `thenPay`（手本 `SD06-016-e1`・`BS16-083-e1`） | BSC15-001-1・002-1・003-2・006-1・007-1・008-1・009-1・012-1・012-2・013-2・014-2・015-1・015-2・X01-1、BSC17-006-2・008-2・X01-2、BSC18-003-2・034-2・041-1、BSC19-016-1・046-1・046-2・049-1・049-3・050-1・050-2、CP14X09-1 |
| 自分の（色つき）アルティメットがいる条件 | `if` `count:{ownSpirits:{kinds:["ultimate"],color?}}`（手本 `BS28-008-e1`）／`ownUltimateAtLeast`（手本 `BS24-010-e1`） | BSC15-001-1・003-2・004-2・005-1・006-3・007-1・008-2・009-1・011-1・X01-1 |
| 合体スピリットのブレイヴをコスト0扱いして破壊 | `timedEffect` `braveCostAs value:0` `duration:"effect"` `side:"opponent"` → `destroy`（手本 `SD24-016-e2`・`BS22-054-e1`） | BSC15-011-2 |
| 破壊・疲労・戻す・コア移動 | `destroy`（`maxBp`・`budget:{by:"bp"\|"cost"}`・`countCounter`・`filter:{combined,hasTrigger,rested,hasUnblockable}`。手本 `BS14-010-e1`・`BS05-X19-e3`・`BS08-002-e1`・`BS10-064-e2`・`BS23-X04-e2`）／`destroyBrave`（手本 `BS11-014-e2`）／`exhaust`・`refresh`／`return`（`to:"hand"\|"deckBottom"`・`nexus:"only"`・`maxBp:"selfBp"`。手本 `BS01-112-e1`・`BS25-079-e2`）／`removeCores`（`leaveAtLeast:1` 手本 `BS01-046-e1`）／`placeCores` | BSC15・BSC17・BSC19 の大半、BSC16-002-3・013-2・021-2・027-3・036-2・038-1、BSC18-007-2・011-3・027-2・030-2・030-3・034-2・045-2、CP14X22-1 |
| Uトリガー・WUトリガー・クリティカルヒット | `uTrigger`（`count:2`・`countCounter:"uTriggerHits"`・`hitBonus`・`if uTriggerHitCost`／`uTriggerHitCard`。手本 `CP14-X11-e2`・`SD25-X02-e1`・`BS29-051-e2`・`BS28-082-e1`） | BSC17-001-3・002-3・002-4・005-3・007-3・009-4・012-3・013-3・013-4・014-3・X03-3・X03-4・X04-4、BSC18-035-2 |
| 召喚条件・合体条件 | `summonCondition`（手本は BS24-058・BS26-X03・BS28-062 のデータ）／`braveCondition`（系統・`minCost`） | BSC17 全カードの -1 節、BSC16-030-1・031-1・032-1、BSC18-035-1・036-1・037-1、BSC19-039-2 |
| オープン→選ぶ→残り | `revealOpen`＋`moveCards from:"revealed"`（dest hand/summon/trash/deckTop/deckBottom/tegamoto・`pick` の team/family/名前絞り。手本 `BS29-004-e1`・`BS05-069-e1`・`BS27-008-e1`・`BS15-009-e2`） | BSC16-006-2・011-3・015-2・019-2・025-2・026-2、BSC18-015-2・024-2・029-2・043-2、BSC19-005-1・007-1・041-1・043-1・044-1 |
| 【オンステージ】本体と経路判定 | `activated timing:"attackInstead"`＋`pay`（自身をデッキの下へ）→ `summon`＋`draw`（手本 `P14-16-e1`）。経路は `summonedBy:"onstage"`＋`condition`／`subjectFilter`。手元側の候補は F9 | BSC16 の私服11節・002-2・004-2・011-2・024-1・034-1、BSC18-004-2・006-2・007-2・010-2・010-3・011-2・012-2・013-2 |
| チーム・系統の数え方 | `CardData.team`＋`ownTeamAtLeast`・`filter:{team}`・`pick:{team}`・`ownFamilyCountAtLeast`（初使用。§3） | BSC16・BSC18 のチーム節全般 |
| 継続効果・制約 | `aura`（`heading:"attack"\|"block"`・`phaseTurn`・`amountPer`＋counter。手本 `BS25-003-e4`・`BS08-075-e2`・`KF-02-e1`）／`constraint`（`canBlockWhileRested` 手本 `BS08-036-e3`、`canDirectAttack` 手本 `SD03-006-e1`、`immuneToEffects`＋`whileOwnBurstSet` 手本 `BS14-044-e1`、`unblockableBy`）／`constraintGrant`（手本 `BS14-052-e3`）／`globalConstraint`（`battleLockWhileBattling` 手本 `BS15-X03-e1`・`BS19-060-e2`、`trashFrozen` 手本 `PX19-e1`、`noDeckMill` 手本 `BS24-094-e1`、`coreGainCap` 手本 `BS18-063-e1`、`coreIntakeSelfOnly` 手本 `BS23-072-e1`、`lifeGuard` 手本 `BS19-043-e1`、`opponentCantSpiritStateBrave` 手本 `BS11-X02-e4`、`summonExhausted` 手本 `BS13-065-e1`）／`timedEffect`（`cantAttack`・`cantRefresh`・`unblockable`・`blockCost`・`grantTrigger`・`symbolAdd`・`bp` `whileEntry`。手本 `BS02-110-e1`・`BS11-055-e2`・`BS10-073-e1`・`BS25-015-e2`・`CP14-X02R-e1`） | 全弾に分散（節は各 PLAN の実装の列） |
| キーワード | 【重撃】`jugeki`（手本 `BS02-015-e1`）・【神速】`soku`（手本 `BS01-053-e1`）・【強襲】`kyoshu`（手本 `BS07-X28-e1`）・【超装甲】`superArmor`（手本 `BS26-024-e1`）・【激突】系 `opponentMustBlock includeUltimate:true`（手本 `BS28-004-e1`） | BSC15-002-2、BSC19-009-1・017-1・021-1・032-2・035-1・037-2・X01-2・X05-1 |
| 出来事の誘発 `fieldEvent` | `ownSpiritSummoned`／`ownSpiritDestroyed`／`ownSpiritBattleWon`／`ownSpiritBlocked`／`anySpiritExhausted`／`ownLifeDamaged`／`opponentSpiritBpReachedZero`（手本 `BS04-077-e2`・`BS21-001-e1`・`BS27-070-e2`・`BS05-064-e2`・`BS01-104-e1`・`BS14-086-e1`・`BS25-040-e2`） | BSC16-007-3・013-3・015-3・018-3・021-3・033-2、BSC18-008-3・012-3・013-3・015-3・021-3・026-2・035-3・038-1・038-2、X02-2、BSC19-042-1・044-2 |
| 破壊時に残る・手札に戻る | `reviveOnDestroy`（`scope:"self"\|"ownAll"`・`when:{byOpponent}`・`revived:{rested,toHand}`・`cost`。手本 `SD27-003-e1`・`BS02-079-e1`・`PB13-03-e3`） | BSC15-007-3、BSC16-029-3、CP14X09-3、BSC18-019-3・033-2、BSC19-016-3・X04-2 |
| コスト置き換え・ドロー・勝利 | `costMod mode:"set" scope:"self"`（手本 `BS29-007-e1`。名前条件は F29）／`drawStepBonus`（手本 `BS06-073-e1`）／`loseGame side:"opponent"`（手本 `GX12-03-e1`）／`deckRule anyCopies`（手本 `CP13-01-e1`）／`countAsMultiple`（手本 `BS05-038-e2`。重みの伝播は F25）／`levelAs`（手本 `BS03-090-e1`・`BS10-056-e3`） | BSC17-X02-2、BSC18-017-3・040-3、CP14X21-1、BSC19-001-1・012-1・039-1・040-1・040-2・040-3、X02-3 |
| 選択・条件・分岐（組み合わせの糊） | `chooseActionMode`（手本 `BS10-098-e1`）／`if`（`count`・`ownLifeAtMost`・`last` ほか）／`sequence`／`simultaneous`（destroy・exhaust・return）／`pay`（疲労・破棄・破壊・コア移動・手札/手元へ。手本 `BS09-055-e1`・`SD27-002-e1`）／`countCounter`（`ownSpirits`・`ownHand`・`lastMoved`・`lastMilledMagic`・`uTriggerHits`・`uTriggerHitCardCost`。手本 `BS23-036-e1`・`BS24-084-e1`・`BS24-061-e2`） | 全弾に分散 |

### 既存の器に欄を1つ足す

| 部品 | 器・足す欄 | 使う節 |
|:-- |:-- |:-- |
| F1 トラッシュのこのカードが自分のバースト発動後に手札に戻る | trashReturn 系はタイミング固定（`trashReturnAtEndStep` 手本 `BS13-015-e1`）で「自分のバースト発動後」が無く、`ownBurstActivated` は場の発生源専用。trashReturn 系に発動後タイミングの欄を足す。発動開始時点でトラッシュにあった札だけが対象（自身をバーストとして使った場合は戻らない） | BSC15-003-1 |
| F2 バースト条件「相手による自分のスピリット消滅後／破壊後」 | バースト event は1つだけ指定でき、消滅側に「相手による」の限定が無い。event の集合＋相手起因消滅の判定欄を足す。通常の破壊バーストが消滅で誤発動しない形にする | BSC15-005-1 |
| F3 相手のセットバーストを手札に戻す | 相手バーストへの既存 action は破棄のみ（手本 `BS22-083-e1`）。`discard from:"burst"` に行き先欄（例 `dest:"hand"`）を足し、手札行きでは内容公開・破棄誘発なし・「相手の効果を受けないバーストは戻せない」（Q11483）の判定を通す | BSC15-007-1 |
| F4 相手の効果による消滅時に残る | `reviveOnDestroy` は破壊専用で消滅軸が無く、ボイドから自身へコア1個のコストも無い。消滅軸とコスト `voidOneToSelf` 相当を足す。破壊待機との二重発火回避と消滅直前 Lv の判定に注意 | BSC15-007-2 |
| F5 支払いコストの選択 | `chooseActionMode`（手本 `PB15-02-e1`）は払えないモードも提示し、どちらも払えないとき任意誘発の確認が出てしまう。`pay.cost` に選択肢を持たせるか、支払い可否で提示を絞る欄を足す（アルティメット1枚 or 竜人スピリット2枚を破棄） | BSC15-X01-2 |
| F6 バースト条件が『このブレイヴの召喚時』だったか | `opponentSummonEffectResolved` の eventInfo にはコストしか載らず、召喚時効果の発生源がブレイヴかを読めない。発生源の種別を eventInfo 経由で運び、バースト側の条件として読める欄を足す。盤面を後から読まない | BSC17-006-2 |
| F7 系統限定で Lv1 コストを0に固定 | `levelCostMod` は全 Lv への加算のみ。系統 filter と Lv1 固定（例 `familyFilter`＋`setLv1:{value:0,lock:true}`）を足す。維持コア計算にも同じ判定を通す | BSC17-X02-3 |
| F8 付与誘発の中の個数＝Uトリガーのヒット数 | `withUTriggerHits` の timedEffect 書き換えは symbolAdd／level／bp／unblockable のみで `grantTrigger` の action の中へ入らない。書き換え範囲を grantTrigger の action まで広げる | BSC17-002-3 |
| F9 手札/手元・手元だけからの効果召喚 | `summon from:"hand"` に `alsoFrom:"tegamoto"` と手元だけの指定を足し、候補判定・選択・支払い待ち・起動可否が手札と手元の両ゾーンを読むようにする。現行候補は手札だけ（`alsoFrom` は `"trash"` のみ）で、表の「手札/手元」「手元にある」と範囲が合わない。既存 PROMO14 オンステージ3枚も同じ欠け | BSC16-001-2・003-2・005-2・007-2・009-2・010-2・012-2・014-3・016-2・018-2・020-3・022-2・035-2、X03-3、BSC18-004-2・004-3・006-2・010-2・012-2・028-3・035-3 |
| F10 `placeCores` の上限 | `placeCores` に `countMax`（`draw`・`lifeCrush` には既存）。「最大3個」の天井を書く欄が無い | BSC16-017-2 |
| F11 合体ブレイヴのカード名で絞る | `TargetFilter` に `braveName`（`braveFamily` の兄弟）。ホストの名前絞りでは代用できない | BSC16-023-2 |
| F12 『相手のアタックステップ』効果を発揮させない | `timedContent` に `opponentAttackStepEffectsDisabled`（既存 `ownAttackStepEffectsDisabled` の鏡像）。『ブロック時』側は `suppressTrigger`（手本 `BS04-093-e1`）で書けるが、見出しカテゴリを止める内容が無い | BSC16-028-2 |
| F13 `grantTeams` の合体中限定 | `grantTeams` に `whileCombined:true`（合体中はホストへ寄せる）。現行は発生源自身への常時付与だけ（手本 `BS28-038-e2`） | BSC16-031-2 |
| F14 カード名の異なる系統Xの自分のスピリットが N 体以上 | 条件軸 `ownFamilyNameKindsAtLeast:{family,count}`（`ownNexusNameKindsAtLeast` のスピリット版）。既存の数え方は体数かネクサスの種類数だけ | BSC16-033-1・034-2、X01-3 |
| F15 `pay` の戻すコストを好きなだけ | `pay` のコスト `return to:"deckBottom"` に任意体数（`count:"any"` 相当＋下限）。戻した数は `lastMoved` で後半へ渡す。後半を解決しきれる数までの成立判定も要る | BSC16-039-1 |
| F16 オープン中カードの召喚で自身の『召喚時』だけ止める | `moveCards from:"revealed" dest:"summon"` の `skipOnSummon` を revealed 経路へ通す。現行 `noSummonEffects` は他のカードの「召喚されたとき」まで止めて範囲が合わない | BSC16-039-2 |
| F17 バトル終了時に条件を見てアタックステップを終了 | `endAttackStepAfterBattle` に `ifOwnFamilyAtLeast`（既存 `ifOwnLifeAtMost` の兄弟）。条件はバトル終了時に見る（Q26104）ので、使用時に `if` で包むと判定時点がずれる | BSC16-037-1 |
| F18 歌タグ | `CardData` に静的タグ（team の兄弟。例 `song?: true`）＋ `CardPick.song` ＋ 条件軸 `ownFieldSongMagic`（032-3 の timed 記録の再判定含む）。カード静的な種類の印が無く、family・team では代用できない | BSC18-008-2・024-2・025-3・026-3・027-2・028-3・030-3・032-2・032-3・042-1・043-1・044-1・045-1 |
| F19 場のマジックを触る軸 | 場のマジック（`field.magics`）を選んで破棄する／コストとして破棄する／手札に戻すアクション。配置 `placeSelfOnField` と自己破棄は既存だが、他者の効果で場のマジックを選ぶ軸が無い。pay のコストとして書ける形と同時解決に載る形が要る | BSC18-008-2・026-3・028-3・032-2 |
| F20 使い終えたマジックを任意でフィールドに置く確認 | `placeSelfOnField` に `ask?:true`。配置自体は既存だが任意確認の包みが無い。042-3 はバトル終了時効果の解決後に置く読みなので順序は実装時に確かめる | BSC18-042-3・043-3・044-3 |
| F21 timedEffect の対象選択 budget | `timedEffect` に `budget:{by:"bp",amount}`。destroy/exhaust/return には既存（手本 `BS07-009-e2`）だが timedEffect には count:"any"・anyMax しか無い | BSC18-009-3 |
| F22 cantBlock の持続条件 | `TimedContent cantBlock` に `maxBp` 等の欄を足し、ブロック宣言時に再判定する。Q20910「BP6000以下でなくなったらブロックできる」が付与時の絞りだけでは書けない | BSC18-037-2 |
| F23 元から持つ系統の軸 | `TargetFilter.originalFamily`（印刷系統）か `symbolAddGrant` condition の `hostOriginalFamily`。`family` は付与系統も見るため、036-3 で衣装を付与された私服ホストまで拾って Q20909 に反する | BSC18-036-2 |
| F24 levelAs の条件にチーム数 | `levelAs` の condition union に `ownTeamAtLeast`（評価は auraCondition 側に既存。型の追加が主） | BSC18-017-3 |
| F25 2体と数える重みの伝播 | `countAsMultiple` は既存だが、条件側の数え方（`ownTeamAtLeast`・`ownFamilyCountAtLeast` 等）は素の体数で重みを見ない。重み付き条件判定と発生源種別（スピリットの効果のみ）の伝播、「1体につき」では1体として扱う除外（Q18266。破棄枚数は2体分 Q18267）が要る | CP14X21-1・CP14X21-2・CP14X22-2 |
| F26 summon の team 絞り | `summon` アクションに `teamFilter` を1欄。代替の `moveCards` 形は pay の then の成立判定がオンステージ形で通るか未確認。004-2 を Lv1 用（名前指定）と Lv2・Lv3 用（衣装＋シャイニーハーツ）の2エントリに分ける | BSC18-004-3 |
| F27 revealOpen の枚数選択 | `revealOpen` に `upTo?:true`（0〜上限の枚数を持ち主が選ぶ）。`countPer:{ownSymbols:"yellow"}` は既存（手本 `SD02-005-e1`） | BSC18-024-2 |
| F28 自分のバーストは破棄されない | `globalConstraint` に新種（例 `noOwnBurstDiscard`）＋バースト破棄経路側の判定。既存の破棄されない制約はデッキ・手札で、バーストエリアを守る軸が無い | CP14X22-3 |
| F29 costMod の条件にカード名の軸 | `costMod mode:"set" scope:"self"` の `condition` に `{ownFieldNameAtLeast:{nameContains,count}}` 相当（完全一致名は `nameIs` 相当も同じ欄の形で）。現行 condition は系統・色・ライフ等で、名前で場のスピリットを数える軸が無い。040-1 はネクサスの配置コストにも効く経路か合わせて確認 | BSC19-012-1・039-1・040-1 |
| F30 unblockableBy の有効条件に自分のライフ | `constraint unblockableBy` に `requireOwnLifeAtMost?: number`。読み（スナップショット／継続）は確認待ち4。継続の読みに合う形 | BSC19-034-2 |
| F31 if の条件に直前の対象の絞り込み | `IfCond` に `{lastTargetMatches: TargetFilter}`。記録は既存（`refresh` が `recordTargets` に書く）。名前照合は場の名前扱い込みで通す | BSC19-049-5 |
| F32 自己の名前扱いをゾーンでも読む | `nameAsGrant target:"self" levels:null` に「手札・デッキ・トラッシュにあるときも名前照合に効く」欄（例 `selfInZones:true`）を足し、読み手を `matchesPick`・`trashCardNameMatches`・`moveCards` の名前チェックへ足す。場の自己付与は既存（手本 `BS17-011-e2`）だが Lv 限定・場だけ | BSC19-014-1・023-1（波及：007-1・043-1・048-2） |

### 本当に新しい部品（設計の3原則に従う）

| 部品 | 既存の組み合わせで書けない理由 | 置き場のファイル | 使う節 |
|:-- |:-- |:-- |:-- |
| N1 マイユニット | フィールドの並び（右隣／両隣）の位置概念が server・shared・data/cards に無い。pay のコストに「回復状態の自分のスピリットを選ぶ」型が無く（exhaust コストは状態が変わる）、並べた相手の名前・系統で分岐する誘発は出来事の引数なしには書けない。最小設計は pay のコストアクション `lineUp`（候補＝回復状態・系統詩姫・自分のスピリット。選んだ個体を引数で運ぶ）＋解決後に発火する出来事（並べた側・並べられた側の両方から拾える形）＋キーワードラベルと `ownKeywordActivated` の発火点追加。BSC18 内では並び順そのものを後から読む効果が無いので、実際に `field.spirits` を並べ替えるかは設計判断（見た目と将来の隣参照のためには並べ替えるのが素直だが、配列順に依存する箇所への影響確認が要る） | `types/effectAction.ts`・`logic/actions/pay.ts`・`types/fieldEvent.ts`・`logic/fieldEventTriggers.ts`・`types/keyword.ts` | コスト側 BSC18-001-2・002-2・003-3・005-2・015-2・017-2・019-2・023-2・027-3、X01-2・X03-1／並べたとき誘発 001-3・002-3・006-3・014-2・016-2・018-2・022-3、X03-2・X03-3／発揮したとき 040-2（計21節・17枚） |
| N2 オンステージのコスト差し替え | 他のスピリットのコスト（自身をデッキの下に戻す）を、このネクサスの疲労で代替し、実際には戻さず残す仕組み。既存のコスト差し替えは転召の `tenshoCoreSubstitute` のみで、オンステージ側に差し替え口が無い。コスト支払い時点で任意確認を挟んで戻す処理だけを止める介入が新しい | `types/constraintDef.ts`・`shared/rules/onstage.ts`／activated 解決経路 | BSC18-039-1 |

## 2. 単位の表（25単位・184枚）

単位名は弾の接頭辞付き（例 `BSC16-u01`）。`npx tsx scripts/unit-packet.ts BSC16 u01` で材料を引き出せる（§3）。smoke part は 1325 から（main の最大は part1324、開いている PR に smoke part は無いことを 2026-12-11 に確認）。

| 単位 | カード | 新しい部品 | 触るファイル | 同時に回せない単位 | データファイル | smoke part |
|:-- |:-- |:-- |:-- |:-- |:-- |:-- |
| BSC15-u01 バーストとゴレム（既存だけ） | BSC15-010 ブリガン・ゴレム・BSC15-011 フリゲート・ゴレム・BSC15-015 レゾナンスバースト・BSC15-004 ハナノマンティス・BSC15-001 リューマン・ハマー・BSC15-012 フレイムバースト・BSC15-013 デスバースト・BSC15-014 バーストバリア | なし | data のみ | なし | `data/cards/BSC15-u01.json` | part1325 |
| BSC15-u02 バースト条件と支払い選択 | BSC15-002 ゴズデーモン・BSC15-006 ヘヴィ・タンクモービルT-35・BSC15-008 ネメアーリオン・BSC15-009 天使デルエル・BSC15-003 サトリデーモン・BSC15-005 ソーグリズリー・BSC15-X01 リューマン・ゴッドブレイカー | F1・F2・F5 | types/effectAction.ts・logic/actions/・burst 条件 | なし | `data/cards/BSC15-u02.json` | part1326 |
| BSC17-u01 WUトリガーの基本（既存だけ） | BSC17-001 アルティメット・ブレイドラ・BSC17-003 アルティメット・ソウルホース・BSC17-005 アルティメット・セッコーキジ・BSC17-007 アルティメット・イグア・バギー・BSC17-012 アルティメット・シー・サーペンダー・BSC17-013 アルティメット・ゴルディアス・BSC17-014 アルティメット・オライオン | なし | data のみ | なし | `data/cards/BSC17-u01.json` | part1327 |
| BSC17-u02 WUの付与・伝播 | BSC17-010 アルティメット・ヒポグリフィー・BSC17-011 アルティメット・タマモノイン・BSC17-X04 アルティメット・トリックスター・BSC17-008 アルティメット・サンク・シャイン・BSC17-009 究極元帥アルティメット・レイ・ザウラー・BSC17-006 アルティメット・グラント・ベンケイ・BSC17-002 アルティメット・ソードマスター・ドラゴン | F6・F8 | eventInfo・timedEffect 書き換え | なし | `data/cards/BSC17-u02.json` | part1328 |
| BSC17-u03 コスト0固定と残りの白 | BSC17-X03 アルティメット・オニクワガー・BSC17-X01 究極の爆炎アルティメット・バゼル・BSC17-004 アルティメット・ドン・ディエゴッド・BSC17-X02 骸皇アルティメット・ギ・ガッシャ・BSC15-007 トルマリンドラグーン | F7・F3・F4 | types/levelCost・burst 経路・reviveOnDestroy | BSC15-007 を混ぜた（F の密度を3種以下に保つため） | `data/cards/BSC17-u03.json` | part1329 |
| BSC16-u01 オンステージ基本（私服4組） | BSC16-001 ラン・ブレイセア・BSC16-002 ［スマイルガール］ラン・ブレイセア・BSC16-003 ラビィ・ダーリン・BSC16-004 ［プリティーガール］ラビィ・ダーリン・BSC16-005 サヤ・シャイン・BSC16-006 ［純白の乙女］サヤ・シャイン・BSC16-007 セイナ・リューミン・BSC16-008 ［烈の女王］セイナ・リューミン | F9 | types/effectAction.ts・logic/actions/summon.ts・shared/rules/onstage.ts | なし | `data/cards/BSC16-u01.json` | part1330 |
| BSC16-u02 チーム数とオープン | BSC16-009 ノア・フルール・BSC16-X01 ［超神星アイドル］ノア・フルール・BSC16-010 ヒルダ・マーガレット・BSC16-011 ［パペットアイドル］ヒルダ・マーガレット・BSC16-012 デリス・ペルティオ・BSC16-013 ［アイドル七将］デリス・ペルティオ・BSC16-014 ミリア・サンデー・BSC16-015 ［アイドル三巨頭］ミリア・サンデー | F14 | types/condition.ts・条件判定 | なし | `data/cards/BSC16-u02.json` | part1331 |
| BSC16-u03 placeCores 上限とチーム | BSC16-016 フォンニーナ・BSC16-017 ［情熱ダンサー］フォンニーナ・BSC16-018 リーファ・シアーズ・BSC16-019 ［森羅の歌い手］リーファ・シアーズ・BSC16-020 オルティーナ・クラン・BSC16-021 ［白き翼］オルティーナ・クラン・BSC16-022 リューネ・マト・BSC16-X02 ［歌の姫巫女］リューネ・マト | F10 | types/effectAction.ts・logic/actions/placeCores | F14（033 は u05） | `data/cards/BSC16-u03.json` | part1332 |
| BSC16-u04 歌姫と抑制 | BSC16-023 ペンタン大好きラクェル・BSC16-024 プリム・アンジュ・BSC16-025 休日のアーシア・BSC16-026 歌姫エンジュ・BSC16-027 歌姫アヴリエル・BSC16-028 歌姫カトレア・BSC16-029 歌姫ヴィエルジェ | F11・F12 | types/targetFilter.ts・timedContent | なし | `data/cards/BSC16-u04.json` | part1333 |
| BSC16-u05 衣装・ステージ・感謝祭 | BSC16-030 ゴールデンウィングマイク・BSC16-031 きぐるみペンタン・BSC16-032 ソロウィング・BSC16-033 ディーバの休日・BSC16-034 ディーバステージ・BSC16-035 ファン感謝祭 | F13 | grantTeams | F14 を使う（u02 の後） | `data/cards/BSC16-u05.json` | part1334 |
| BSC16-u06 マジックと CP14-X09 | BSC16-036 ツインパフォーマンス・BSC16-037 スイートハート・BSC16-038 ディーバメドレー・BSC16-039 ハードビート・BSC16-X03 歌姫トリックスター・CP14-X09 世界を救う詩姫 ほちゃー | F15・F16・F17 | pay・moveCards・endAttackStepAfterBattle | なし | `data/cards/BSC16-u06.json` | part1335 |
| BSC18-u01 マイユニット基盤 | BSC18-001 ［オレンジスマイル］ラン・ブレイセア・BSC18-002 ［グリーンバンビーナ］ラビィ・ダーリン・BSC18-003 ［グレーエンジェル］サヤ・シャイン・BSC18-005 ［パープルタイガー］ローラ・ビャクラン・BSC18-006 ポロン・サジータ・BSC18-014 レオナ・ライクブーム・BSC18-015 ［はにかみライオン］レオナ・ライクブーム・BSC18-016 ウェンディ・ケイト | N1 | types/effectAction.ts・logic/actions/pay.ts・types/fieldEvent.ts・logic/fieldEventTriggers.ts・types/keyword.ts | なし | `data/cards/BSC18-u01.json` | part1336 |
| BSC18-u02 マイユニット残り | BSC18-017 ［パワフルドッグ］ウェンディ・ケイト・BSC18-018 ダイヤ・ルーン・BSC18-019 ［レディークロコダイル］ダイヤ・ルーン・BSC18-022 シュウ・BSC18-023 ［カウガール］シュウ・BSC18-027 ［黒曜石の乙女］ネイ・ランテイル・BSC18-X01 ［クリムゾンシューター］ポロン・サジータ・BSC18-X03 ［トップアイドル］トリックスター | F24 | levelAs 型 | N1（u01 の後） | `data/cards/BSC18-u02.json` | part1337 |
| BSC18-u03 オンステージとバックステージ | BSC18-004 ローラ・ビャクラン・BSC18-007 ［トライセーラー］デリス・ペルティオ・BSC18-010 ローズ・ベリィ・BSC18-011 ［アイドルクィーン］ローズ・ベリィ・BSC18-012 ガーネット・ルーティ・BSC18-013 ［薫風の舞姫］ガーネット・ルーティ・BSC18-039 バックステージ・BSC18-040 ギャラクシーエキスポ | F9・F26・N2 | summon・constraintDef・onstage 解決経路 | N1（040-2。u01 の後） | `data/cards/BSC18-u03.json` | part1338 |
| BSC18-u04 歌基盤 | BSC18-008 ［イノセントウェーブ］ミリア・サンデー・BSC18-025 ［極北の女王］キャシー・レイム・BSC18-026 ネイ・ランテイル・BSC18-042 ヒーリングメロディ・BSC18-043 いたずらエンジェル・BSC18-044 キュート×キュート・BSC18-045 ディーバシンフォニー・BSC18-009 ［スプラッシュダンサー］フォンニーナ | F18・F19・F20 | types/card.ts・types/cardPick.ts・場のマジック action | F21 を使う（009-3。u06 の後か、F21 を先に作る） | `data/cards/BSC18-u04.json` | part1339 |
| BSC18-u05 歌残りと通常スピリット | BSC18-028 ディアナ・フルール・BSC18-030 ［闇夜の微風］セイナ・リューミン・BSC18-032 ［幻の姫君］マイ・アスカ・BSC18-035 ［アルティメットスタイル］ラクェル・BSC18-024 キャシー・レイム・BSC18-020 セフィ・アリエス・BSC18-021 ［もふもふひつじ］セフィ・アリエス・BSC18-X02 ［漆黒の女神］ディアナ・フルール | F27 | revealOpen | F18・F19・F9・F21 を使う（u04・u03・u06 の後） | `data/cards/BSC18-u05.json` | part1340 |
| BSC18-u06 ブレイヴ・ネクサス・マジック | BSC18-036 サンタコスチューム・BSC18-037 ゴールデンウィングV・BSC18-038 ウェルカム トゥ ペンタンランド・BSC18-041 コスチュームチェンジ・BSC18-029 ［木漏れ日の休日］セイナ・リューミン・BSC18-031 マイ・アスカ | F21・F22・F23 | timedEffect・TimedContent・TargetFilter | なし | `data/cards/BSC18-u06.json` | part1341 |
| BSC18-u07 CP14 と歌姫2枚 | BSC18-033 歌姫ロメーダ・BSC18-034 歌姫カノン・CP14-X21 双星の歌姫ライラ姉妹・CP14-X22 智剣の歌姫アジルス | F25・F28 | 条件判定・globalConstraint・バースト破棄経路 | なし | `data/cards/BSC18-u07.json` | part1342 |
| BSC19-u01 赤の基本（既存だけ） | BSC19-001 デストロイア（幼体）・BSC19-002 エビラ［2004］・BSC19-003 ミニラ［2004］・BSC19-004 アンギラス［2004］・BSC19-005 リトルゴジラ・BSC19-006 婆羅護吽・BSC19-007 ドラット・BSC19-008 ラドン［2004］ | なし | data のみ | 007-1 のテストは F32（u02）の後 | `data/cards/BSC19-u01.json` | part1343 |
| BSC19-u02 赤の大物と名前条件 | BSC19-009 モンスターX・BSC19-010 ガイガン［2004］・BSC19-011 ゴジラジュニア・BSC19-012 デストロイア（集合体）・BSC19-013 ファイヤーラドン・BSC19-014 千年竜王・魏怒羅・BSC19-015 カイザーギドラ・BSC19-016 オルガ | F29・F32 | costMod 条件・nameAsGrant・名前照合 | なし | `data/cards/BSC19-u02.json` | part1344 |
| BSC19-u03 赤の残りと白マジック | BSC19-040 結晶地帯・BSC19-041 妖星ゴラス・BSC19-046 引力光線・BSC19-047 オキシジェン・デストロイヤー・BSC19-050 新都心崩壊・BSC19-051 3式絶対零度砲・BSC19-X01 キングギドラ［1991］・BSC19-X02 スペースゴジラ・BSC19-X03 デストロイア（完全体） | F29 の残り確認 | data（F29 確認） | F29（u02 の後） | `data/cards/BSC19-u03.json` | part1345 |
| BSC19-u04 緑の前半 | BSC19-017 妖精モスラ・BSC19-018 カマキラス［2004］・BSC19-019 モスラ（幼虫）［1992］・BSC19-020 キングシーサー［2004］・BSC19-021 メガギラス・BSC19-022 ビオランテ（花獣形態）・BSC19-023 最珠羅・BSC19-024 ビオランテ（植獣形態） | F32 の残り | data（F32） | F32（u02 の後） | `data/cards/BSC19-u04.json` | part1346 |
| BSC19-u05 緑の後半とモスラ | BSC19-025 鎧モスラ・BSC19-026 バトラ（幼虫）・BSC19-027 バトラ・BSC19-042 目覚めの時・BSC19-043 インファント島・BSC19-048 モスラの羽化・BSC19-049 モスラの歌・BSC19-X04 モスラ［1992］ | F31 | types/condition.ts・if 判定 | なし | `data/cards/BSC19-u05.json` | part1347 |
| BSC19-u06 白の前半 | BSC19-028 ランドモゲラー・BSC19-029 スターファルコン・BSC19-030 スーパーXIII・BSC19-031 MOGERA・BSC19-032 メカゴジラ［1974］・BSC19-033 ジェット・ジャガー［1973］・BSC19-034 新轟天号・BSC19-035 メカゴジラ［1993］ | F30 | types/constraintDef.ts | なし | `data/cards/BSC19-u06.json` | part1348 |
| BSC19-u07 白の後半 | BSC19-036 改造ガイガン［2004］・BSC19-037 3式機龍・BSC19-038 メカキングギドラ・BSC19-039 ガルーダ・BSC19-044 メカゴジラ格納庫・BSC19-045 Gサミット・BSC19-052 全武装攻撃・BSC19-X05 3式機龍〈改〉 | F29 の残り | data（F29） | F29（u02 の後） | `data/cards/BSC19-u07.json` | part1349 |

進め方: 既存だけの BSC15-u01・BSC17-u01・BSC19-u01 から始め、F の小さい単位を挟む。BSC16 は u01（F9）→ u02（F14）→ u05 の順で依存が解ける。BSC18 は u01（N1）→ u02・u03、u04（歌基盤）と u06（F21）を先に置いて u05 を最後に回す。BSC19 は u02（F29・F32）の後に u03・u04・u07。単位同士は「同時に回せない単位」欄の依存だけが制約で、それ以外は並行できるが、実装と検証は直列に進める（VM の競合回避）。

## 3. 実装時に確かめること

既存の器で書けるとした節のうち、組み合わせの前例が無い・候補の出し方が読みと合うか未確認のもの。書けなければ F が1つ増える形で、その単位の設計案に明記する。

### 共通

- `exhaust`／`refresh` の候補が疲労状態・回復状態のものを含むか（確定規則：疲労状態も「疲労させる」の対象に選べる）。BSC16-002-2・036-2、BSC18-011-3、BSC19-021-2・024-2・048-1・049-5・X04-1・X04-2 の最初の使用単位で smoke 確認。候補が回復状態だけに絞られているなら、`designate`→`exhaust`（lastTarget 絞り）→`cantRefresh` の組み合わせで書けるか（BSC19-024-2、Q11652）、書けなければ候補に疲労済みも含める欄を足す。
- `CardData.team` の初使用：データに team を書いて validate・クライアント表示が通るか。team 絞り（`ownTeamAtLeast`・`TargetFilter.team`・`CardPick.team`・カウンタの team・aura の `teamFilter` は静的所属のみ）も初使用。BSC18-029-1 は2チーム。通らなければ効果文からの抽出が要り F が1つ増える。
- 「し、／さらに」で対象を先に全部決める同時解決（BSC16-002-2・X01-2、BSC18-008-2、BSC19-X02-1・X04-1・048-2・039-3）：`simultaneous` のメンバーは destroy・exhaust・return に限られるので、`sequence` で書いた場合に選択順序の情報漏れ（結果を見て次の対象を選ぶ）が起きないか。結果が変わるのは BSC19-048-2 が主。
- `pay`＋`then` の数どおりの成立判定（BSC18-023-2・X01-2・X03-1 ほか）と、デッキ枚数の上限・不足時の成立判定（BSC18-033-3・044-2、Q26116）。

### BSC15・BSC17

- BSC15-002-2：ブロッカーが相手アルティメットのとき発揮しない読みが keyword 実装と一致するか。
- BSC15-008-1／BSC17-012-3：`timedEffect all + filter` が、解決後に場に出たスピリットやコストが変わったスピリットにも効くか（読みは「効く」）。
- BSC15-014-1：`lifeGuard` の source filter に kinds と cost 上限を併記した形と、相手スピリットのアタック限定の陣営判定。BSC18-039-2 の `lifeGuard source:{kinds:["spirit","ultimate"]}` がアルティメットのアタッカーに効くかも同じ。
- BSC15-002-1：`pay` コストとしての `moveCards from:"trash" dest:"hand"` の支払い可否判定。
- BSC17-014-2：`destroy budget` で候補があるときに0体選択が許されないか（読みは「少なくとも1体」）。
- BSC17-X03-4：`uTriggerHitCard` の pick に cardType 軸が通るか（手本は色 pick のみ確認）。
- BSC17-X02-2：`costMod scope:"self"` がアルティメットカードの召喚でも効くか（手本はスピリット）。
- BSC17-002-2：`mustBlockGrant` が自身（アルティメット1体）に掛かる形（手本は系統／kinds への付与）。

### BSC16

- BSC16-001-2 ほかの使用条件：`attackInsteadDenial` のコメント自体が「公式にこの枠の条件を定めた記録は無い…要確認」と明記している。表の読み（アタックできる状態のときだけ）は回答 ok だが、疲労状態でも使える読みに変わると候補判定とテスト期待が逆になる。実装時に前提を明記する。
- BSC16-034-2 の起動の形：『自分のスタートステップ』は任意の起動だが `activated` の `timing` にスタートステップ用の値が無い。`step`（start・own）の自動発揮で書くか起動の窓を足すか実装時に決める（自動発揮なら「起動し忘れ」が無くなる点だけ表とずれる。デッキ0枚の敗北が先なのは Q23580 どおり）。
- BSC16-005-3・006-3：`constraint`＋`condition` の組み合わせにデータ前例が無い。条件が外れた瞬間に疲労状態ブロックが止まるか smoke で確かめる。
- BSC16-017-3・032-2：コアを置いて維持コアを割る場合に払えない扱いになるか（表の読み）。`pay` の成立判定が回復可否まで見ているか。017-3 は `onAttack`／`onBlock` の2エントリに分けるか見出しの書き方も確認。
- BSC16-023-1：`moveCards` 手札→召喚でブレイヴを選んだとき合体先選択（スピリット状態か合体か）が出るか。手本 `BS25-034-e1` はスピリット／アルティメットなので未確認。
- BSC16-025-2：「ターンに1回」の消費時点（回復が起きたときだけ）を `oncePerTurn` の置き場所で再現できるか。
- BSC16-028-2：指定先が効果を受けない場合に指定できないか。`timedEffect side:"opponent"` の耐性判定を通るか。
- BSC16-035-1：疲労させたスピリットが場を離れた後の BP（最後の値）。`lastBp` が追従（Q23581）と離脱後の保持を両方満たすか。
- BSC16-039-1・039-2：「好きなだけ」は0も選べるが、039-1 は後半を解決しきれる数まで・1体以上という表の読みと F15 の下限の付け方を合わせる。039-2 の召喚0枚・残りの破棄も同じ。
- BSC16-009-3：`symbolAddGrant` の `filter` に `excludeSelf` が効くか（データ前例なし）。効かなければ F が1つ増える。

### BSC18

- burst event `"ownLifeLost"` の初使用（型は FieldEvent 流用で書けるが実データ0件）。
- `ownSpiritBattleWon` の `partnerFilter:{kinds:["spirit","ultimate"]}` 両方書きの初使用（BSC18-021-3・X02-2）。
- BSC18-036-3：`familyGrant target:"self"` の filter がホストで評価されるか。駄目なら F23 と同じ軸で解く。
- BSC18-037-1：`braveCondition minCost` が今のコストか印刷コストか。
- BSC18-041-2：詩姫がいないときの designate の扱い（Q26109：合体スピリットがいなくても直接合体召喚はできる）。
- BSC18-022-2：コア不足時（Q11592：他のスピリットのコアを使い切る）が共通処理で足りるか。
- BSC18-042-3：配置順序（バトル終了時効果の解決後）と遅延解決の順序。
- BSC18-003-2 後半：`canBlockWhileRested` filter 無し全員の初使用。
- F28 でバーストを破棄する他経路（burstNegate 等）が「破棄」に当たるか。
- N1 で `field.spirits` 配列を並べ替える場合の、配列順に依存する箇所（自動選択の決定性等）への影響。

### BSC19

- BSC19-009-1：【装甲】持ちの相手スピリットはブロック義務を負わない（表の読み）。`opponentMustBlock` の読み手が装甲を判定するか。
- BSC19-045-2：`step`＋`designate`＋`cantAttack`（lastTargets）の組み合わせは未使用。指定できない相手（装甲持ち）が候補から外れるか。
- BSC19-040-1：F29 と合わせて、`costMod` の置き換えがネクサスの配置コストに効く経路か。
- BSC19-012-3：`thenDrawFixed` の発火時点が「破壊の誘発列を解決した後、トラッシュに置かれる前」という表の読みと合うか。

### 参考分析（collab-plan、2026-12-09）との食い違い

正は repo の表と回答。分析と食い違った点は次のとおりで、いずれも表側を採った。

- BSC18 のカード内容が分析と repo で異なる（例：分析の BSC18-001 レオナ・ヴァルキリーに対し repo はラン・ブレイセア）。分析の BSC18 節数は使えない。
- BSC17-004-2 のボイドからのコア増加禁止は分析では F だが、`coreGainCap`（手本 `BS18-063-e1`）で既存。
- BSC16 の「【オンステージ】で召喚されたとき」は分析では新しい軸だが、`summonedBy:"onstage"`＋`condition`／`subjectFilter` で既存（欠けるのは手元側の候補 F9 だけ）。
- BSC19 は分析の F3 に対し F4（F32 自己の名前扱いをゾーンでも読むが追加）。BSC17 も F8（付与誘発の中の Uトリガー個数）が分析に無い。
- BSC15-011 は分析時点では未解決だったが、Q11496〜Q11498 で解決済み（冒頭）。

### 手本の効果 id の機械確認

§1 に挙げた手本の効果 id 84件は、2026-12-11 に `data/cards/*.json` の効果 id 集合と機械照合し、全件の実在を確認した。
