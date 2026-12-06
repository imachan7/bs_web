# BS28 の実装単位（色でなく「同じ表記・同じ処理」でまとめた）

- 材料は `docs/design/BS28_PLAN_{red,purple,green,white,yellow,blue}.md`（処理順の表。読みは全行確定済み）、`data/staging/BS28.json`（92枚）、実装済みの BS24〜BS27・PROMO14。欄・部品の有無は `server/src/types/*.ts`・`shared`・`server/src/logic` を grep して確かめ、手本の効果 id は `data/cards/*.json` での実在を機械確認した。調査役が 2026-12-05 に作成。
- 節の番号は PLAN の表の行（例: `004-1` ＝ BS28-004 の1行目、`CP14-X13-3` ＝ CP14-X13 の3行目）。
- 処理順の表は BS24 実装前に書かれたため、表が「足りない部品」とした行の大半は BS24〜BS27 で入った器で書ける（【毒刃】`placeUnder` と下のカード枚数 `underCardsMin`・【真・激突】`opponentMustBlock` `includeUltimate:true`・【超装甲】`superArmor`・【トリガーカウンター】`timing:"triggerCounter"`＋`guardIfHitCard`・【ダブルヒット】`uTrigger.hitBonus`・`ownSpiritDestroyed`／`anySpiritAttacked` の `subjectKinds:["spirit","ultimate"]`・`opponentHandAdded` `byOpponentEffectOnly:true`・`battleLockWhileBattling`・`handImmuneForPid`・`endAttackStepAfterBattle`・`opponentSpiritBpReachedZero` など）。
- 表より新しい決定（優先して適用する）:
    - 期間の書いていない『アタック時』『ブロック時』の BP+ は誘発でなく継続効果 `aura` の `heading:"attack" | "block"`（手本 `BS25-003-e4`）。『バトル時』は `heading:"battle"`。コストを払う等の処理の後に続く BP+ は `timedEffect` に `whileEntry:true`（手本 `BS22-002-e2`）。【連鎖】と続くなら BP+ だけ `aura` に分け、誘発には【連鎖】の後半だけ残す（手本 `BS20-031-e1`）。
    - 「〜することで、このスピリットは回復する」は回復状態でも払える（`pay` の `refresh` `target:"self"`。手本 `BS07-X28-e2`）。`027-2`・`X01-2` はこの形。
    - 虚神のコスト置換・「コストを N として扱う」は `costMod` `mode:"set"`（手本 `BS12-016-e1`）。
    - `071-1`「自分の手札は相手の効果を受けない」は既存の `handImmuneForPid`（`includeNexus:true`。手本 `BS22-033-e2`・`BS27-021-e3`）。Lv1・Lv2 で働く。
    - `079-2`「このバトルが終了したとき、アタックステップを終了する」：バトルは、アタックしたスピリット／アルティメットがいればその時点で成立する（ブロックが無くても同じ。CONFIRMED_RULES §6 のバトルの定義。既存の `endAttackStepAfterBattle` の `state.battle` 判定と一致）。
    - `X08-3`：ダブルヒットで回復したアルティメットは、そのアタックの後にもう一度アタックできる（表は 2026-12-05 修正済み）。
    - **1ターンにアタックできる回数に上限は無い。効果文に書かれていない制限を推測で足さない。**
    - 「相手のスピリットだけを破壊したとき」系はスピリットだけに効くのが既定（#820）。アルティメットまで含む節だけ `condition.battleOpponentMatches:{kinds:["spirit","ultimate"]}`（`battleWon` なら `loserKinds`）を書く。


## 1. 部品の表

### 既存で書ける（器と手本の効果 id・使う節）

| 部品 | 器・手本の効果 id | 使う節 |
| :-- | :-- | :-- |
| 【バースト：相手による自分のスピリット/アルティメット破壊後】 | `burst` `event:"ownSpiritDestroyed"`・`subjectSide:"own"`・`byOpponentEffectOnly:true`（バトル破壊も含む既存軸）＋`subjectKinds:["spirit","ultimate"]`（手本 `BS17-022-e1`＋`SJ14-24-e1`） | 008-1・027-1・034-1・049-1・056-2・057-2 |
| 【バースト：相手のスピリット/アルティメットのアタック後】 | `burst` `event:"anySpiritAttacked"`・`subjectSide:"opponent"`・`subjectKinds:["spirit","ultimate"]`（手本 `BS27-X03-e1`） | X06-2 |
| 【バースト：相手の効果によって相手の手札が増えた後】 | `burst` `event:"opponentHandAdded"`・`byOpponentEffectOnly:true`（手本 `SD28-014-e1`）。`077-1` の枚数参照は `countCounter:"burstEventCount"` | 035-1・052-1・077-1 |
| 【毒刃：1】・下のカード枚数による絞り込み・【毒刃】持ちの召喚 | `triggered` `onBattleStart` `keyword:"dokuba"`＋`placeUnder` `count:1`（手本 `BS27-010-e1`）／`filter:{underCardsMin:1}`（BS27 N2）／`moveCards` `pick:{cardType:"spirit", keyword:"dokuba"}` | 012-2・015-1・017-2・056-3 |
| 【超装甲】 | `keyword:"superArmor"`（手本 `BS25-033-e1`・`BS27-029-e1`）。**可変・コピーの `031-2`・`X02-2` は F11** | 030-1・033-3 |
| 【真・激突】（アルティメットを含めるブロック義務） | `triggered` `onAttack`＋`timedEffect` `opponentMustBlock` `includeUltimate:true`（手本 `SD26-005-e3`・`PB15-03-e2`） | 004-1 |
| 【トリガーカウンター】マジック（白カードならガード） | `magic` `timing:"triggerCounter"`＋`guardIfHitCard:{color:"white"}`（手本 `SD26-015-e1`）。**ヒット札色条件で効果を出す `082-1` は F14** | 079-1 |
| 【ダブルヒット】・【Uエナジー】・ヒット時のターン中貸与 | `uTrigger.hitBonus` `need:2`（手本 `CP14-X11-e2`）／`symbolAddGrant` `target:"ownAll"`（手本 `BS26-005-e2`・`BS27-X05-e3`）／`lendSelfThisTurn`（手本 `BS27-X05-e1`）＋`lentOnly:true` の `fieldEvent` `ownSpiritBlocked`（手本 `BS25-X07-e2`）や `constraintGrant` | X03-3・X03-4・X08-3・056-3・CP14-X13-3 |
| ヒット時に対象破壊→スピリットを破壊／戻していたらライフ減少 | `uTrigger.hit` の `sequence` で `destroy`／`return` → `if` `cond:{last:{cardType:"spirit"}}` または `cond:{count:"lastMoved", atLeast:1}` `then:{type:"lifeCrush", count:1}`（手本 `BS18-084-e2`・`BS26-X05-e1`） | X04-4・X07-3 |
| 『このスピリットの召喚時』効果を持つ相手のスピリット破壊 | `destroy` `filter:{hasTrigger:"onSummon"}`（現在Lvで静的に持つものを見る既存仕様） | 053-3 |
| 自分のスピリット／アルティメットがバトルしている間の相手バースト・マジック禁止 | `globalConstraint` `battleLockWhileBattling` `lock:"burst" | "magic"`・`role:"either"`・`ownBattler`（手本 `BS27-065-e2`・`BS26-X05-e2`） | 023-2・050-2 |
| 破壊されたときフィールドに残る（自身のコア破棄・黄スピリット疲労・相手アルティメット効果限定・極竜全体） | `reviveOnDestroy`（手本 `BS20-002-e1`・`BS14-X02-e3`）。`025-2` は `cost:{oneCoreToTrash:true}`、`035-2` は `when:{byOpponentEffect:true, opponentEffectSourceTypes:["ultimate"]}`、`061-3` は `cost:{exhaustOwnOne:{color:"yellow"}}`、`062-4` は `scope:"ownAll"` `filter:{family:"極竜", kinds:["ultimate"]}` | 025-2・035-2・040-2・061-3・062-4 |
| 『相手によるこのスピリットの消滅/破壊時』 | `triggered` `onDestroy` `condition:{selfDestroyedByOpponent:true}` と `onVanish` `condition:{selfVanishedByOpponent:true}`（手本 `P14-21-e2`・`BS25-020-e2`） | 036-1 |
| 相手のスピリット/アルティメットがBP0になったときすべて破壊 | `fieldEvent` `opponentSpiritBpReachedZero` `subjectFilter:{kinds:["spirit","ultimate"]}`＋`destroy` `all:true` `filter:{eventTargets:true, kinds:["spirit","ultimate"]}`（手本 `SD15-002-e2`・`SD23-005-e2`） | 044-2 |
| 相手のアルティメット／特定Lvのスピリットからブロックされない継続付与 | `constraintGrant` `unblockableBy` `opponentOnly:true` `filter:{kinds:["ultimate"]}` または `{level:[1]}`／`{level:[2]}`（手本 `BS24-047-e2`・`BS27-035-e2`） | 039-1・041-1・041-2 |
| 自分の手札にあるマジックすべての軽減シンボルすべてを[黄]としても扱う（[極]枠も含む） | `reductionAlsoColor` `color:"yellow"`・`cardTypes:["magic"]`・`phase:"attack"`・`turn:"both"`（`fromSymbol` 省略時は `"ultimate"` 枠にも効く既存仕様。手本 `BS25-064-e1`） | 042-2 |
| 『自分のドローステップ』ドローするかわりにデッキ上1枚をオープン | `step` `step:"draw"`・`turn:"own"`・`optional:true`・`beforeStepAction:true`＋`skipDrawStep` → `revealOpen` → `moveCards`（手本 `BS23-023-e1`） | 069-1 |
| 自分の手札は相手の効果を受けない／お互いのデッキは破棄されない | `globalConstraint` `handImmuneForPid` `includeNexus:true`（手本 `BS22-033-e2`・`BS27-021-e3`）／`globalConstraint` `noDeckMill`（手本 `BS20-029-e1`） | 053-2・059-2・071-1 |
| 相手を指定しライフを減らせなくする／このバトルの間アタックでライフが減らない／バトル終了時にアタックステップ終了 | `designate`＋`timedEffect` `target:"lastTargets"` `content:[{type:"noLifeDamage", includeEffects:true}]`（手本 `BS27-078-e2`）／`playerRule` `lifeGuard` `max:0`（手本 `BS25-041-e1`）／`endAttackStepAfterBattle`（手本 `SD06-016-e2`） | 078-1・078-2・079-2・080-2 |
| バーストセット中条件・バーストセット／発動後・手札からバーストセット | `whileOwnBurstSet:true`／`condition:{ownBurstSet:true}`・`fieldEvent` `ownBurstSet`／`ownBurstActivated`（手本 `SD06-007-e2`）・`setBurstFromHand` `ask:true`（手本 `BS27-X03-e2`） | 005-3・008-2・028-1・032-2・033-1・067-2・069-2・070-1 |
| バースト効果を持つ自分のスピリット/アルティメット召喚時・合体スピリットのライフ減少時・アルティメットのブロック／ブロックされたとき | `fieldEvent` `anySpiritSummoned` `subjectFilter:{kinds:["spirit","ultimate"], hasBurst:true}`（手本 `BS24-064-e1`）／`ownSpiritReducedLife`（手本 `BS24-091-e2`）／`ownSpiritBlocked` `partnerFilter:{kinds:["ultimate"]}`（手本 `BS25-X07-e2`）／`triggered` `onBlock`（手本 `BS27-X03-e3`） | 024-2・034-2・060-3・067-1 |
| 【スピリットソウル】（単色）・【招雷】・【強襲】・【超覚醒】・【呪滅撃】・デッキ枚数制限なし・色追加・BP合計破壊など | `symbolWhenSummoning`（`BS24-030-e1`）・`shorai`（`BS25-045-e1`）・`kyoshu`（`BS07-X28-e1`・`BS07-X28-e2`）・`superAwaken`（`BS20-007-e2`）・`coresProtected`（`BS20-007-e1`）・`jumetsugeki`（`BS14-X02-e3`）・`deckRule` `anyCopies`（`CP13-01-e1`）・`colorAs`（`BS12-009-e1`）・`destroy` `budget:{by:"bp"}`（`BS16-083-e1`） | 005-1・006-1・007-1・007-2・014-1・016-2・020-1・026-1・027-2・029-1・037-2・045-1・048-1・049-2・051-1・081-2・X01-2 ほか |

### 既存の器に欄を1つ足す

| 部品 | 器・足す欄 | 使う節 |
| :-- | :-- | :-- |
| F1 アルティメット召喚時のトラッシュ回収 | `trashReturnOnNameSummoned` に `family?: FamilyFilter`・`kinds?: ("spirit" \| "ultimate")[]` を足し、`logic/summon.ts` の `returnTrashOnNameSummoned` をアルティメット召喚時（手札・効果・バースト）にも走査する（`types/effectDefTrigger.ts`＋`logic/summon.ts`） | 003-1・046-1 |
| F2 バースト召喚時限定の召喚条件無視 | `summonConditionIgnore` に `burstOnly?: true` を足し、指定時は `from === "burst"` の召喚だけに効かせる（既存の既定は `from !== "burst"`。`types/effectDefContinuous.ts`＋`logic/summonGate.ts`） | 066-2 |
| F3 単色盤面条件つきの追加ドローステップ | `extraStepAfterAttackStep`（手本 `BS15-X04-e2`）に `fixedStep?: "draw"` と `condition?: { ownFieldStrictlyOnlyColor: Color }`（多色が1つでもあれば不成立＝Q5040、スピリット/アルティメット/ネクサスすべてを見る）を足す。`extraStepAfterAttackUsed` を共有するため Q5041・Q5042 を自然に満たす（`types/effectDefTrigger.ts`＋`logic/PhaseManager.ts`） | 029-2 |
| F4 自分のスピリットの【毒刃】を発揮させる | `fireEffect` に `trigger: "onBattleStart"`・`dokubaOnly?: true`・`count?: number`（最大3体／1体）を足す（`types/effectAction.ts`＋`logic/actions/fireEffect.ts`） | 017-1・074-3 |
| F5 バーストセット中のシンボル固定 | `symbolFix`（手本 `BS11-039-e2`）に `condition?: { ownBurstSet: true }` を足す（`types/effectDefContinuous.ts`＋`logic/state/continuous.ts`） | 043-3 |
| F6 キーワード持ちがいる間の耐性条件 | `immunityGrant.condition` に `{ ownHasKeyword: Keyword }` を足す（`AuraCondition` の同名軸と同じ。`types/effectDefContinuous.ts`＋`shared/rules/resistance.ts`） | 010-2 |
| F7 ステップ限定・耐性尊重の効果無効化付与 | `spiritEffectsDisabledGrant` に `phaseTurn` 欄を足し、`filter:{kinds:["spirit","ultimate"], underCardsMin:2}` 走査時に【装甲】等の相手効果耐性を尊重する（Q5012。`types/effectDefContinuous.ts`＋`logic/state/continuous.ts`） | 015-2 |
| F8 WUトリガーのヒット回数を期間つき効果へ反映 | `TimedContent` の `symbolAdd` に `countCounter?: "uTriggerHits"`、`level` に `upCounter?: "uTriggerHits"` を足して `logic/uTrigger.ts` の `withUTriggerHits` で解決し、`timedEffect.ts` の `level.up` が `action.duration`（`"battle"`）を尊重するようにする（`types/timedContent.ts`＋`logic/uTrigger.ts`＋`logic/actions/timedEffect.ts`） | X03-2・X08-2 |
| F9 最高Lv扱いの同名除外と期間Lv参照 | `levelAs`（手本 `BS25-050-e1`）に `nameExcludes?: string[]` を足し、`continuous.ts` の `sourceMinLevel`／`sourceLevels` 判定で `source.timedLevel ?? rawLevel(source)` を読む（`X08-2` で Lv6 扱いになったときも `X08-4` が働く。`types/effectDefContinuous.ts`＋`logic/state/continuous.ts`） | X08-4 |
| F10 究極シンボル色化のステップ限定と期間全体耐性のアルティメット走査 | `ultimateSymbolAs`（手本 `BS26-049-e2`）に `phaseTurn` を足し（赤・青の2エントリで1シンボル1枠の可変ユニット＝Q19285）、`continuous.ts` の `rule` 型 `immune`（手本 `BS23-061-e1`）走査を `field.spirits` から `battlers` に広げる（`types/effectDefContinuous.ts`＋`logic/state/continuous.ts`） | 059-3・063-2 |
| F11 【超装甲：可変】と他スピリットの実効【超装甲】コピー | `keyword:"superArmor"` で既存の `colorsFrom:"selfColors"`（手本 `BS12-X04-e1`）を解決し、`armorEffectiveGrant`（手本 `BS12-031-e2`）に `armorKind?: "armor" \| "superArmor"`・`sourceFilter?: ResolvedTargetFilter`・`target?: "self" \| "ownAll"` を足す（`types/effectDefContinuous.ts`＋`logic/state/continuous.ts`＋`shared/rules/constraints.ts`） | 031-2・X02-2 |
| F12 コスト合計つきデッキ下バウンスとネクサスの自身バウンス耐性 | `return` `to:"deckBottom"` に `return` `to:"hand"` と同形の `budget` を足し、`ownNexusIndestructible` に `selfOnly?: true`・`alsoBounce?: true` を足して `bounce.ts` でも判定する（`types/effectAction.ts`＋`types/globalConstraint.ts`＋`logic/destroyGate.ts`＋`logic/actions/bounce.ts`） | 068-2・X02-1 |
| F13 `pay` の支払い成立拡張（0枚ドロー不可・任意オープンと全召喚一括確認・ブレイヴ破壊支払い） | ①`pay.ts` の `draw` で `count > 0` を要求（`025-1`）、②`pay.ts` で `revealOpen` を任意支払いとして通し `moveCards` `from:"revealed"` `count:"all"` `dest:"summon"` に一括確認 `askAll?: true` を足す（Q5052・Q5055、`034-1`）、③`pay.ts` で `destroyBrave` を通し `battleFlow.ts` の `destroyBraveHandler` で破壊成立時にホストを `recordTargets` に記録する（Q25368・Q25369、`083-1`）（`types/effectAction.ts`＋`logic/actions/pay.ts`＋`logic/actions/moveCards.ts`＋`logic/actions/battleFlow.ts`） | 025-1・034-1・083-1 |
| F14 Uトリガーのヒット効果ゲーム1回と【トリガーカウンター】のヒット札判定 | `uTrigger` に `hitOncePerGameByName?: true`（段4でヒット効果が発揮するときだけ `usedOncePerGameNames` を判定・記録＝Q19289〜Q19292、`065-3`。中身は手本 `BS18-054-e4` の `skipMainStep`）と、`IfCond` に `uTriggerHitCard?: CardPick`（`counterHitCost.ts`・`uTriggerCounter.ts` で解決、`082-1`）を足す（`types/effectAction.ts`＋`logic/uTrigger.ts`＋`logic/counterHitCost.ts`＋`logic/uTriggerCounter.ts`） | 065-3・082-1 |
| F15 アルティメットの【烈神速】対応 | `GameEngine.ts` の【烈神速】コア配置先に自分の場のアルティメット（`battlers`）を含め、`RuleValidator.ts` の `validateResshinsokuSummon` で `srcType` に `card.type` を渡す（`logic/GameEngine.ts`＋`logic/RuleValidator.ts`） | X05-2 |
| F16 2色選択の【スピリットソウル】と個体への特定チーム付与 | `symbolWhenSummoning.color` に `Color[]` を許して `summonedColorUnits` に1個分の可変色ユニットを積み（Q5060、`037-1`）、個体に特定チーム名を与える継続効果（`allTeams` の隣または `teams?: string[]`・`levels`）を足して `ownTeamAtLeast` 等で読む（`038-2`）（`types/effectDefCost.ts`＋`types/effectDefContinuous.ts`＋`shared/cost.ts`＋`shared/rules/level.ts`＋`shared/rules/bp.ts`） | 037-1・038-2 |
| F17 この効果でBP0になった個体だけの記録 | `bpMinus` に `onlyRecordNewlyZero?: true` を足し、`beforeBp > 0 && afterBp <= 0` の個体だけを `recordTargets` に残して直後の `destroy` `filter:{lastTarget:true}` で破壊する（元からBP0の個体を除く、`044-1`）（`types/effectAction.ts`＋`logic/actions/buff.ts`） | 044-1 |
| F18 バトル解決時のフィールド誘発とアルティメット効果の `onLifeReduced` | `FieldEvent` に `"ownSpiritBattleResolve"` を足して `battleResolve.ts` の `onBattleResolve` 地点でフィールド発生源にも流し（`070-2`、手本 `BS15-045-e1`・`BS25-041-e1`）、`life.ts`・`battleFlow.ts` の `onLifeReduced` 発火で `srcType === "ultimate"` も通す（`X06-4`）（`types/fieldEvent.ts`＋`logic/battleResolve.ts`＋`logic/actions/life.ts`＋`logic/actions/battleFlow.ts`） | 070-2・X06-4 |

### 本当に新しい部品（設計の3原則に従う）

| 部品 | 既存の組み合わせで書けない理由 | 置き場のファイル | 使う節 |
| :-- | :-- | :-- | :-- |
| N1 【Uハンド：赤/紫/緑/白/黄/青】 | 既存のバースト発動はセット枠の1枚か、条件を無視する `activateBurstIgnoringCondition` だけ。自分の手札にある指定色のバーストカードがバースト条件を満たしたときに確認式で手札から無償発動でき、全個体・全色共有でターンに1回（`PlayerState` に記録）、かつ相手の「バーストを発動できない」効果を受けない経路が無い（ULTIMATE_PLAN D1・Q896〜Q898） | `types/keyword.ts`・`types/playerState.ts`・`logic/keywords/burst.ts`・`logic/gameRestart.ts` | 054-2・055-3・058-3・060-2・061-2・064-2 |
| N2 セット中の自分のバーストが相手によって破棄されたときの誘発・条件無視発動 | `discardBurstOf` はトラッシュへ送るだけで、破棄されたバーストカード自身（`072-1・074-1・081-1` の条件無視発動、`043-1` の発生源種別 `"spirit"` の誘発アクション＝Q5067）や場のスピリット（`040-1` のマジックバースト条件無視発動）を反応させ、発揮中の全効果の解決後にバースト発動／誘発解決として処理する（Q5062・Q25362、重複発動は1回）仕組みが無い | `types/effectDefTrigger.ts`・`types/gameState.ts`・`logic/actions/drawDiscard.ts`・`logic/keywords/burst.ts`・`logic/derivedSettle.ts` | 040-1・043-1・072-1・074-1・081-1 |
| N3 下にカードがある相手スピリットの既合体の即時強制分離 | 新規合体の禁止は既存の `constraintGrant` `cantCombine` `filter:{underCardsMin:1}` で書けるが、すでに合体している相手スピリット（召喚直後・`placeUnder` 直後・耐性解除後）からブレイヴを即座に強制分離する処理（複数ブレイヴ時の解決順・残すか破壊するかの持ち主確認・【装甲】持ちは除外。Q5003〜Q5007）が無い | `logic/brave.ts`・`logic/state/continuous.ts` | 010-1 |
| N4 アクション `redistributeCores`（指定した相手のスピリット/アルティメット2体のコア再配分） | `swapOpponentCores` は2体のコア数を丸ごと入れ替えるだけ。合計コア数を保ったまま使用者が各個体の新しいコア数（どちらも1個以上、`1..total-1`。変更なしも可＝Q25360）を決め、減る側に `coreRemovalAllowed` とアルティメットの維持コア割れ消滅（B6）を通して置き直す処理（Q25359。1体しか指定できなかったときは変化なし）が無い | `types/effectAction.ts`・`logic/actions/cores.ts` | 080-1 |
| N5 継続効果 `ownHandDiscardMod`（自分の指定色・種別の効果で破棄する自分の手札枚数の減算） | `noHandDiscardByEffect` は全停止、`summonExtraDiscard` は召喚時追加のみ。自分の青のスピリット/アルティメットの効果で自分の手札を破棄する枚数を `-1`（複数ネクサスは重複）し、さらに「手札1枚を破棄することで〜」等のコスト破棄が0枚になったときに破棄できず支払い不成立にする（Q22640・Q22641）仕組みが無い | `types/effectDefContinuous.ts`・`logic/actions/drawDiscard.ts`・`logic/actions/moveCards.ts`・`logic/actions/pay.ts`・`logic/revive.ts` | 071-2 |


## 2. 単位の表

順番: 下の「同時に回せない単位」だけ守れば順不同。`u10`〜`u14` は新しい部品が無い（データ・テストのみ）ので、どの単位とも並べて回せる（§3 で既存の器に欄が要ると分かった行があれば、その欄を持つ単位の後にする）。全92枚がちょうど1回ずつ入ることを機械確認済み。

| 単位 | カード（番号と名前） | 新しい部品 | 触るエンジンのファイル | 同時に回せない単位 | データのファイル | smoke の part 番号 |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| u01 【Uハンド】6色・バースト召喚条件無視・2色ソウルとチーム付与 | BS28-054 炎極天リューマン・バースト・BS28-055 暗極天イブリース・BS28-058 雷極天サンダー・ウルフ・BS28-060 鋼極天ゴールデン・バッファロー・BS28-061 水極天プリンセス・オト・BS28-064 獣極天ユキヒョードル・BS28-066 煌炎の神剣・BS28-037 カチカチダヌキ・BS28-038 歌姫マール | N1・F2・F16 | `types/keyword.ts`, `types/playerState.ts`, `types/effectDefCost.ts`, `types/effectDefContinuous.ts`, `logic/keywords/burst.ts`, `logic/gameRestart.ts`, `logic/summonGate.ts`, `shared/cost.ts`, `shared/rules/level.ts`, `shared/rules/bp.ts` | u02 u03 u04 u05 u06 | `data/cards/BS28-u01.json` | 1270 |
| u02 セット中バースト破棄時の発動/誘発・【毒刃】発揮・シンボル固定条件 | BS28-072 グラウンドブレイク・BS28-074 バーストヴェノム・BS28-081 イマジナリーゲート・BS28-040 プリンセス・ハチカズキ・BS28-043 歌姫提督ミレファ・BS28-017 堕天騎士オルクス | N2・F4・F5 | `types/effectDefTrigger.ts`, `types/effectDefContinuous.ts`, `types/effectAction.ts`, `types/gameState.ts`, `logic/actions/drawDiscard.ts`, `logic/actions/fireEffect.ts`, `logic/keywords/burst.ts`, `logic/derivedSettle.ts`, `logic/state/continuous.ts` | u01 u03 u04 u05 u06 u07 u08 u09 | `data/cards/BS28-u02.json` | 1271 |
| u03 下のカード参照の合体強制分離・耐性・効果無効化 | BS28-010 リビング・ガーゴイル・BS28-015 堕天姫エルシャ | N3・F6・F7 | `types/effectDefContinuous.ts`, `logic/brave.ts`, `logic/state/continuous.ts`, `shared/rules/resistance.ts` | u01 u02 u04 u05 u06 | `data/cards/BS28-u03.json` | 1272 |
| u04 自分の手札破棄枚数の減算と `pay` 支払い成立拡張 | BS28-071 海帝国の秘宝・BS28-025 四甲天ダイコク・BS28-034 重巡機ピーコックルーザー・BS28-083 ゴルディアスウェーブ | N5・F13 | `types/effectDefContinuous.ts`, `types/effectAction.ts`, `logic/actions/drawDiscard.ts`, `logic/actions/moveCards.ts`, `logic/actions/pay.ts`, `logic/revive.ts`, `logic/actions/battleFlow.ts` | u01 u02 u03 u05 u06 u07 u09 | `data/cards/BS28-u04.json` | 1273 |
| u05 WUトリガーのヒット回数反映・最高Lv扱い・究極シンボル色化・全体耐性 | BS28-X03 アルティメット・ムゲンドラゴン・BS28-X08 アルティメット・ドライアン・BS28-059 アルティメット・ジェロニモンド・BS28-063 アルティメット・エルギニアス | F8・F9・F10 | `types/timedContent.ts`, `types/effectDefContinuous.ts`, `logic/uTrigger.ts`, `logic/actions/timedEffect.ts`, `logic/state/continuous.ts` | u01 u02 u03 u04 u06 u07 | `data/cards/BS28-u05.json` | 1274 |
| u06 【超装甲：可変】・実効【超装甲】コピー・コスト合計バウンス・ネクサス耐性 | BS28-031 運命合神ノルン・BS28-X02 魔星機神ロキ・BS28-068 そびえる甲天城 | F11・F12 | `types/effectDefContinuous.ts`, `types/effectAction.ts`, `types/globalConstraint.ts`, `logic/state/continuous.ts`, `shared/rules/constraints.ts`, `logic/destroyGate.ts`, `logic/actions/bounce.ts` | u01 u02 u03 u04 u05 u07 u09 | `data/cards/BS28-u06.json` | 1275 |
| u07 2体のコア再配分・Uトリガーのゲーム1回とヒット札色判定 | BS28-080 バブリーコンフューズ・BS28-065 アルティメット・シーザー・BS28-082 スワロウテイル | N4・F14 | `types/effectAction.ts`, `logic/actions/cores.ts`, `logic/uTrigger.ts`, `logic/counterHitCost.ts`, `logic/uTriggerCounter.ts` | u02 u04 u05 u06 u09 | `data/cards/BS28-u07.json` | 1276 |
| u08 アルティメット召喚時のトラッシュ回収・追加ドローステップ・アルティメット烈神速 | BS28-003 リューマン・インフィニティ・BS28-046 ツインネックハイドラ・BS28-029 リーディング・オリックス・BS28-X05 アルティメット・セイリュービ | F1・F3・F15 | `types/effectDefTrigger.ts`, `logic/summon.ts`, `logic/PhaseManager.ts`, `logic/GameEngine.ts`, `logic/RuleValidator.ts` | u02 | `data/cards/BS28-u08.json` | 1277 |
| u09 この効果でBP0になった個体破壊・BP比較時の誘発・アルティメットライフ減少時 | BS28-044 砲天使カノン・BS28-070 遥かなる月世界・BS28-X06 次代機獣ブリザ・ライガ | F17・F18 | `types/effectAction.ts`, `logic/actions/buff.ts`, `types/fieldEvent.ts`, `logic/battleResolve.ts`, `logic/actions/life.ts`, `logic/actions/battleFlow.ts` | u02 u04 u06 u07 | `data/cards/BS28-u09.json` | 1278 |
| u10 バースト召喚・Uトリガーのアルティメットと手札増加後バースト | BS28-053 アルティメット・アサシン・ドラゴン・BS28-056 アルティメット・ランスロット・BS28-057 アルティメット・ショカツリョー・BS28-062 アルティメット・ショコドラ・BS28-X04 アルティメット・アーサー・BS28-X07 アルティメット・カグヤ・CP14-X13 極覇龍アルティメット・ヤマト・BS28-X01 始甲帝・BS28-035 タンク・モービル・マウス・BS28-052 クリスタルハイドラ・BS28-077 バインディングルート | なし | なし（データ・テストのみ） | なし | `data/cards/BS28-u10.json` | 1279 |
| u11 バーストセット連動のマジック・ネクサス・スピリット | BS28-073 アルティメットフレイム・BS28-075 アルティメットデッドリィ・BS28-076 ビートルストーム・BS28-078 ミストバラッジ・BS28-079 シャットアウト・BS28-067 失われし楽園・BS28-069 ジグザール鋼鉄草原・BS28-009 ジェネラル・ドラゴン・BS28-011 冥腐獣セーレ・BS28-028 メカオコ・ジョー・BS28-032 ストライクヴルム・レオ・リバース | なし | なし（データ・テストのみ） | なし | `data/cards/BS28-u11.json` | 1280 |
| u12 スピリット/アルティメット破壊後バーストと赤・紫のスピリット | BS28-008 リューマン・オーシャンロッド・BS28-027 ライディーン・ウルフ・BS28-049 海賊参謀セーファス・BS28-001 リューマン・ドシャット・BS28-002 ホワイトホール・ドラゴン・BS28-004 レッドフォックス・BS28-005 マガツ・ドラグーン・BS28-006 プテラヴァクセン・BS28-007 ケープロッカー・BS28-012 堕天騎士タムズ・BS28-013 ファントムハウンド | なし | なし（データ・テストのみ） | なし | `data/cards/BS28-u12.json` | 1281 |
| u13 紫・緑・白のスピリット（四甲天・破壊時・超装甲） | BS28-014 ボーン・ディアー・BS28-016 ジャングルクロウデーモン・BS28-018 黒骸竜シャドルガー・BS28-019 ブレイド・ジー・BS28-020 四甲天カメジュウジ・BS28-021 タヌグリン・BS28-022 ナイフシケイダー・BS28-023 四甲天ホタルヒメ・BS28-024 キャンサード・リバース・BS28-026 チワワンコ・BS28-030 メカトリス | なし | なし（データ・テストのみ） | なし | `data/cards/BS28-u13.json` | 1282 |
| u14 白・黄・青のスピリット（想獣・獣士・招雷・強襲） | BS28-033 ノイジーレイヴン・BS28-036 カチカチウサギ・BS28-039 訓練生ケープペンタン・BS28-041 聖獣カイチ・BS28-042 妖精学者サキア・BS28-045 獣士オセロット・BS28-047 獣士コヨーテ・BS28-048 海賊隊長エドガー・BS28-050 獣士アムール・BS28-051 大海獣ステラー | なし | なし（データ・テストのみ） | なし | `data/cards/BS28-u14.json` | 1283 |

- 同型の塊の割り振り: 【Uハンド】6色（`054・055・058・060・061・064`）は `u01`、「セットしているバーストが相手によって破棄されたとき」5枚（`040・043・072・074・081`）と【毒刃】発揮2枚（`017・074`）は `u02`、WUトリガーのヒット回数参照2枚（`X03・X08`）は `u05`、アルティメット召喚時トラッシュ回収2枚（`003・046`）は `u08`、【相手の効果によって相手の手札が増えた後】バースト3枚（`035・052・077`）は `u10`、「自分のバーストをセットしているとき／間」のマジック・スピリット群は `u11`、【相手による自分のスピリット/アルティメット破壊後】スピリットバースト（`008・027・049`）は `u12`（`034` は `u04`、アルティメットの `056・057` は `u10`）。
- 並べて回せる組（触るエンジンのファイルが重ならない組）:
    - 2単位並列: `{u01, u07}` / `{u01, u08}` / `{u01, u09}` / `{u03, u07}` / `{u03, u08}` / `{u03, u09}` / `{u04, u08}` / `{u05, u08}` / `{u05, u09}` / `{u06, u08}` / `{u07, u08}` / `{u08, u09}`
    - 3単位並列: `{u01, u07, u08}` / `{u01, u08, u09}` / `{u03, u07, u08}` / `{u03, u08, u09}` / `{u05, u08, u09}`
    - `u10`〜`u14` は新しい部品が無いので、任意の単位と並列可（データのファイルは別）。


## 3. 実装時に確かめること（判断しない。実装時に確認する）

1. `054-2`ほか・N1（【Uハンド】）: セット済みの自分のバーストと手札の【Uハンド】対象カードが同じ出来事で同時に条件を満たしたとき、確認を出す順序と、先に発動した方の解決後にもう一方も発動できること（ULTIMATE_PLAN D1・Q896〜Q898）。`noBurstActivation`・`noBurstActivationByColor`・`noBurstActivationByEvent`・`battleLockWhileBattling`（`lock:"burst"`）のすべてを【Uハンド】が貫通すること。手札から発動したバーストも `ownBurstActivated`（`069-2` 等）を発火させること。
2. `040-1`・`043-1`・`072-1`・`074-1`・`081-1`・N2（セット中バースト破棄時）: 相手のバースト破棄効果の途中で破棄されても即座には割り込まず、発揮中の全効果（および同じ解決内の派生）が終わった後に解決すること（Q5062・Q25362）。`040-1`（ハチカズキ）が場にいる状態で `072`・`074`・`081` が破棄されたとき、二重に発動せず1回だけ確認すること。`043-1`（ミレファ）はバースト発動でなくスピリットカードの効果の誘発なので、【装甲：黄】を持つ相手スピリットを選べず（Q5067）、`ownBurstActivated` も発火しないこと。
3. `010-1`・N3（下にカードがある相手スピリットの合体禁止と既合体の分離）: 合体スピリットの下にカードが置かれたとき・リビング・ガーゴイルが召喚されたとき・相手スピリットの【装甲：紫】が外れたときに、合体していたブレイヴをスピリット状態で残すか破壊するかを相手の持ち主が選び（維持コア0個で消滅しうる）、複数合体時は1つずつ処理すること（Q5003〜Q5007）。
4. `017-1`・`074-3`・F4（【毒刃】を発揮させる）: 選んだ自分のスピリットが持つ【毒刃：N】の枚数（合体中の `keywordCountBonus` 込み）をそのまま使い、発生源はそのスピリット自身として `placeUnder` を行うこと。
5. `071-2`・N5（海帝国の秘宝 Lv2）: 自分のアタックステップ中、青のスピリット/アルティメットの効果による自分の手札破棄枚数が `-1`（Lv2 が2つ並んだ場合は重複して `-2`＝PLAN 読み）になり、マジック（`082-2` スワロウテイル等）や青以外の効果は減らないこと（Q22640）。また「自分の手札1枚を破棄することで〜」（`pay` の手札破棄や `reviveOnDestroy` の `handDiscardOne`）が青のスピリット/アルティメットの効果である場合、破棄枚数が0枚になって破棄できないため支払い自体が不成立になること（Q22641）。
6. `034-1`・`059-2`・F13（重巡機ピーコックルーザーとデッキ破棄無効の重なり）: `059-2`「お互いのデッキは破棄されない」（`noDeckMill`）が有効な間、`034-1` の「召喚しない、または、残ったカードは破棄する」（`moveCards` `from:"revealed"` `dest:"trash"`）がデッキ破棄として止められるか、公開ゾーンからの移動としてトラッシュへ行くか（PLAN 白「確かめたいこと」：破棄できないなら好きな順番でデッキの上に戻す読み。既存の `BS11-007-e1` 等の `from:"revealed"` `dest:"trash"` の挙動と突き合わせて確認する）。
7. `X05-2`・F15（アルティメット・セイリュービの【烈神速】）: PLAN 緑 `X05-2`（Q19299）の「トラッシュのコアすべてをフィールド/リザーブに置く→その後、フィールド/リザーブのコアから召喚時に置くコアを選ぶ」手順と、現行 `GameEngine.ts` の「トラッシュのコア配分の中に `self`（最低 `summonMinCores`）を含める」簡略化で差が出る場面（例: トラッシュ5個をすべてリザーブ・他の緑スピリットに置き、既存の場のコアからセイリュービの維持コア3個を取るケース）まで通すか確認する。
8. `069-1`（ジグザール鋼鉄草原 Lv1・Lv2）: 既存の `step` `beforeStepAction:true`＋`skipDrawStep`（手本 `BS23-023-e1`）を2枚並べたとき、1枚目でオープン（`skipDrawStep`）した後に2枚目の確認が出ないか（Q22635：2つあっても1回だけ）。`stepTriggers.ts` がステップ開始時にまとめて `firing` を集めるため、解決時に `state.drawStepSkipped` を見て2枚目以降を飛ばすガードが要るなら `u08`（`PhaseManager.ts` 側）または別コミットで1行足す。
9. `082-1`・F14（スワロウテイル）: `TimedContent` `effectsDisabled` は継続効果・キーワードも含めて止める（`instEffectsSuppressed`）。PLAN 青「確かめたいこと」では「誘発・起動・Uトリガーが発揮されないことと読み、常時の継続効果は止めない」とあるため、既存の `effectsDisabled`（`BS17` 等と同形・`uTrigger.ts` 322/364行の Q20402「ヒットでもガードでもなくなる」対応済み）をそのまま使うか確認する。
10. `083-1`・F13（ゴルディアスウェーブ）: メインステップのフラッシュなどバトル外で使ったとき、ブレイヴ破壊と（バーストセット中なら）コスト3以下の相手スピリット破壊は行われ、「このバトルの間、効果は発揮しない」だけが空振りになること（PLAN 青「確かめたいこと」）。`timedEffect.ts` で `duration:"battle"` がバトル外でエラーにならず空振りになるか確認する。
11. `075-2`（アルティメットデッドリィ）: `pay` `cost:{type:"destroy", side:"own", count:2}` `then:{type:"destroy", chooserIsTarget:true, count:1, filter:{kinds:["ultimate"]}}` で、相手に破壊可能なアルティメットが1体もいない（0体または全員【超装甲：紫】等）ときに `pay.ts` の `canResolve` が偽になり自分のスピリット2体も破壊しないこと（CONFIRMED_RULES §5）と、`075-3`（「自分のバーストをセットしているとき、さらに〜」Q25351）との接続を確認する。
12. `X06-3`（次代機獣ブリザ・ライガ）: ヒット効果の「相手のスピリットからブロックされない」で、`TimedContent` `unblockable` の `from:{kinds:["spirit"]}`・`opponentOnly:true`（手本 `BS27-035-e2` のスピリット版）が相手のアルティメットによるブロックを許し、回復後の再アタックで再ヒットすればもう一度付くこと（Q19305）。
13. 手本の効果 id（上の表と §1・§3 の記述）は `data/cards` に実在することを機械確認済み: `BS07-X28-e1`・`BS07-X28-e2`・`BS11-007-e1`・`BS11-039-e2`・`BS12-009-e1`・`BS12-016-e1`・`BS12-031-e2`・`BS12-X04-e1`・`BS14-X02-e3`・`BS15-045-e1`・`BS15-X04-e2`・`BS16-083-e1`・`BS17-022-e1`・`BS18-054-e4`・`BS18-084-e2`・`BS20-002-e1`・`BS20-007-e1`・`BS20-007-e2`・`BS20-029-e1`・`BS20-031-e1`・`BS22-002-e2`・`BS22-033-e2`・`BS23-023-e1`・`BS23-061-e1`・`BS24-030-e1`・`BS24-047-e2`・`BS24-064-e1`・`BS24-091-e2`・`BS25-003-e4`・`BS25-020-e2`・`BS25-022-e2`・`BS25-033-e1`・`BS25-041-e1`・`BS25-045-e1`・`BS25-050-e1`・`BS25-064-e1`・`BS25-X07-e2`・`BS26-005-e2`・`BS26-049-e2`・`BS26-X05-e1`・`BS26-X05-e2`・`BS27-010-e1`・`BS27-021-e3`・`BS27-029-e1`・`BS27-035-e2`・`BS27-065-e2`・`BS27-078-e2`・`BS27-X03-e1`・`BS27-X03-e2`・`BS27-X03-e3`・`BS27-X05-e1`・`BS27-X05-e3`・`CP13-01-e1`・`CP14-X11-e2`・`P14-21-e2`・`PB15-03-e2`・`SD06-007-e2`・`SD06-016-e2`・`SD15-002-e2`・`SD23-005-e2`・`SD26-005-e3`・`SD26-015-e1`・`SD28-014-e1`・`SJ14-24-e1`。

## 4. 検証追記（ドラフト段階の §3「確かめること」13件の決着）

この節は、repo へ移す前のドラフトにあった §3「確かめること」13件と、その grep 検証の記録（検証追記・検証追記2）を移したもの。項目番号と節の番号はドラフト側のもので、この文書の §3 の番号とは別。最終集計は、既存で書ける 7件（#1・#2・#3・#4・#5・#10・#12）／本当に新しい部品 5件（#6・#7・#8・#9・#11）／半分 1件（#13）。なお、検証追記の結論と §1 の表の読みが違う節が3件ある（白069-1・紫067-2・白029-2）。§1 の表が確定版。

### ドラフト段階の §3「確かめること」13件（原文）

抜き出しで「未確認」「実装役が確認」「確かめる」と書かれた13件。原文のまま。

1. 緑025-1：量の軸「相手の手札の枚数」— `countCounter` の既存の軸で足りるか未確認。
2. 緑025-2：`reviveOnDestroy` のコスト「破壊されたスピリット自身のコア1個を自分のトラッシュ」— `cost` の型は実装役が確認。
3. 紫010-2：条件「を持つ自分のスピリットがいる」— 既存 `if` 系の条件の軸にキーワード持ちのスピリットを数える形があるか実装役が確認。足りなければ条件の軸1つ。
4. 紫014-1：絞り込み「バースト効果を持つ」— 既存のカード絞り込みにあるか実装役が確認。無ければ足りない部品1つ。
5. 紫015-2：を `effectsDisabled` の止める対象に含めるかは実装役が確認。
6. 紫067-2：`fieldEvent`（`burstSet` 相当）— 手本は `grep -rn '"burstSet' data/cards`。実装役が確認。
7. 赤072-1：T2 の出来事 — 破棄されたカード自身が発動するので、トラッシュに送る前の扱いは実装役が確認。
8. 白029-2：タイミング「自分のアタックステップ終了後」— 既存の `afterAttackEnd` を流用できるか実装役が確かめる。
9. 白031-2：「他のスピリットが持つキーワードを与える」継続 — 既存 `grantKeyword` 系が「持つキーワードを写す」形か実装役が確かめる。
10. 白034-2：T5 の出来事 — 既存の「ブロックされたとき」はブロックしたものの種類で絞れるか実装役が確かめる。
11. 白069-1：「ドローするかわりに」の置き換え — 実装役が `replaceDraw` 相当の既存があるか確かめる。無ければドローの置き換えの1軸。
12. 白078-1：`timedEffect`（`noLifeDamage`）— 実装役が `grep -rn "noLifeDamage" server/src` で形を確かめる。
13. 白079-2：T9 — 既存の `afterBattle` 型の予約が「このバトル」を指せるか、アタックステップを終わらせるアクションがあるか実装役が `grep -rn "アタックステップを終了" data/cards` で確かめる。無ければアクション1つ。

### 検証追記（2026-12-05 09:45 JST、main-wt HEAD #816 24fdd905 で grep 確認）

§3「確かめること」13件のうち、grep で決着がついた4件。残り9件は未検証のまま。

- **#12 白078-1（`timedEffect`／`noLifeDamage`）→ 解決：既存で書ける。** `server/src/logic/actions/grant.ts:349` で `timedEffect` が `{ type: "noLifeDamage" }` を記録し、`server/src/logic/state/continuous.ts:125` と `server/src/types/timedContent.ts:60` に実装がある。新しい部品は不要。
- **#11 白069-1（「ドローするかわりに」の置き換え）→ 解決：本当に新しい軸。** `replaceDraw` は `server/src`・`data/cards` に0件。C12 は既存の器では書けず、新しい置き換え軸が要る。
- **#6 紫067-2（`fieldEvent` の `burstSet` 相当）→ 解決：新しい出来事が要る（ただし小さい）。** `fieldEventTriggers` の出来事一覧に `burstSet` は無い（`ownBurstActivated` は発動であってセットではない）。一方で `player.burstSet` の状態自体は `server/src/logic/actions/control.ts` にあり、発火の検出は状態から組める。
- **#13 白079-2（T9）→ 半分解決：アクションは既存、タイミングの載せ方だけ残る。** 「アタックステップを終了する」アクションは `endAttackStepAfterBattle` として存在し、手本は `SD06-016-e2`（フラッシュ効果で同アクション）。`afterBattle` という予約の型は `server/src` に無いので、T9 は「このバトルが終了したとき」を SD06 と同じ形で書けるかの確認だけが残る。新規アクションは不要の見込み。
- **#818 の状態（参考）：** main-wt の HEAD は 2026-12-05 03:43 JST の #816 のままで、#818 のマージコミットは入っていない。gh での直接確認は GraphQL の `REFUSED_STREAM` で失敗したため、未マージの断定は main-wt のログに基づく。

### 検証追記2（2026-12-06 07:00 JST、main-wt HEAD #822 9616f6b0 で grep 確認。`feat/bs28-u01〜u09` 各ブランチにも `replaceDraw`／`performDrawStep`／`burstDiscarded`／`copyKeyword` 系は無く、新規判定はそちらでも覆らない）

§3 の残り9件すべてに決着がついた。13件の最終集計：既存で書ける 7件（#1・#2・#3・#4・#5・#10・#12）／本当に新しい部品 5件（#6・#7・#8・#9・#11）／半分（#13＝アクションは既存、タイミングの載せ方だけ残る）。

- **#1 緑025-1（相手の手札と同じ枚数ドロー）→ 解決：既存で書ける。** 量の軸 `opponentHand` が `server/src/types/effectCounter.ts:12` にあり、ドローは `countCounter` を受ける（`server/src/types/effectAction.ts:75`）。`draw { count: 1, countCounter: "opponentHand" }` の形。
- **#2 緑025-2（`reviveOnDestroy` のコスト「破壊されたスピリットのコア1個を自分のトラッシュ」）→ 解決：既存で書ける。** コスト `oneCoreToTrash` が復活対象（`inst`＝破壊されたスピリット）のコア1個をトラッシュへ送る。支払い `server/src/logic/revive.ts:975-983`、可否判定 `revive.ts:1292`。`sourceCoresToTrash` ではない（あれは発生源自身のコア）。scope `ownAll`＋名前「四甲天」の絞り込みと組み合わせる形。
- **#3 紫010-2（条件「【毒刃】を持つ自分のスピリットがいる」）→ 解決：既存で書ける。** `ownSpiritMatches`（`server/src/types/auraCondition.ts:39`、誘発の条件にも同名軸 `server/src/types/effectDefTrigger.ts:53`）に `TargetFilter.keyword`（`server/src/types/targetFilter.ts:30`、「一時付与・継続付与も考慮」）を組み合わせる。`{ ownSpiritMatches: { keyword: "dokuba" } }`。
- **#4 紫014-1（絞り込み「バースト効果を持つ」）→ 解決：既存で書ける。** `CardPick.hasBurst`（`server/src/types/effectAction.ts:31`）と `TargetFilter.hasBurst`（`server/src/types/targetFilter.ts:105`）があり、トラッシュからの `moveCards` の絞り込みに使える。実績：`data/cards/BS16-red.json` などで `hasBurst: true` を使用中。
- **#5 紫015-2（`effectsDisabled` は【毒刃】を止めるか）→ 解決：止める。既存で書ける。** `timedContent` の `effectsDisabled` は `timedEffectsDisabled` として写され、`instEffectsSuppressed`（`shared/rules/level.ts:227-229`）が真になる。誘発は `server/src/logic/triggers.ts:224` で「持つ効果すべては発揮されない」を受ける個体は誘発も出さない、と止まる。【毒刃】は `onBattleStart` のキーワード誘発（`server/src/types/keyword.ts:71`）なので、この止め方の対象になる。下のカード枚数の軸（2枚以上）は C1 の話で、ここでは問わない。
- **#7 赤072-1（T2「セットしているバーストが相手によって破棄されたとき」）→ 解決：本当に新しい出来事。** `FieldEvent`（`server/src/types/fieldEvent.ts`）にバースト破棄の出来事は無く、あるのは発動後の `ownBurstActivated`／`opponentBurstActivated` のみ。既存カードにも「セットしているバーストが破棄されたとき」の誘発の前例は無い（あるのはデッキ破棄でバーストが落ちたときの誘発と「セットしている間」の条件）。セット中のカード自身がトラッシュ送りで発動する経路自体が要る。
- **#8 白029-2（タイミング「自分のアタックステップ終了後」＋「ドローステップを行う」）→ 解決：両方とも新しい部品。** アタックステップ終了の出来事は `server/src` に無く（`afterAttackEnd` は `PhaseManager.ts:360` のターン終了ステージ名だけ）、「ドローステップを行う」アクションも無い（`drawStepBonus` は加算、`costSkipDraw` は支払い用）。`extraStepAfterAttackStep`（#826 で入った F3）はアタックステップの追加であってドローステップではない。T8 はタイミング＋アクションの両方が要る。
- **#9 白031-2（「他のスピリットが持つキーワードを与える」継続）→ 解決：本当に新しい部品。** `keywordGrant`（`server/src/types/effectDefContinuous.ts:325-333`）は与えるキーワードを固定で1つ指定する形で、他個体が持つキーワードを写す欄は無い。`copyKeyword`／`fromOther`／`keywordsOf` 系の型も `server/src/types` に0件。K1 の「写す」形は未実装。
- **#10 白034-2（T5「相手のアルティメットにブロックされたとき」）→ 解決：既存で書ける。** 誘発の条件に `battleOpponentMatches: ResolvedTargetFilter`（`server/src/types/effectDefTrigger.ts`）があり、`TargetFilter.kinds`（`server/src/types/targetFilter.ts:35`）で `["ultimate"]` を指定できる。`{ battleOpponentMatches: { kinds: ["ultimate"] } }` の形。前例あり（`data/cards/BS04.json`・`BS11.json`・`BS17.json`・`BS18.json` で使用、`server/src/logic/triggers.ts:269-275` で判定）。T5 の「ヒット効果の action に載せて運ぶ」案は不要。
