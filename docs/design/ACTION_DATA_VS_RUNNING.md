# カードに書く型とエンジンが運ぶ型を分ける（#1268 の続き・案）

2026-12-17 決定（ユーザー了承）。Muse（#1446）と Gemini Neon の意見を受けて、当初の交差型の案から変えた。

## 問題

カードの JSON に、意味を持ちえない欄を書いても型が通る。`validate:types`（JSON を一時 TS に写して tsc）はベースライン0件だが、検査に使う型そのものが緩い。

`server/src/types/effectAction.ts` の `EffectAction`（2026-12-17 の main で数えた）：

| | 数 |
|:--|--:|
| 種別 | 199 |
| 欄（種別ごとの合計） | 1,150 |
| うち optional（union の枝ごとに数えた値） | 1,097 / 1,499 |
| カードデータで一度も使われない欄 | 555 |
| 　└ データに出る種別の未使用欄 | 239（エンジンが書き込む 216・書き込まない 23） |
| 　└ データに出ない種別（64種）の欄 | 316 |

上位：`summon` 51欄中49が optional、`moveCards` 53中49、`destroy` 43中41、`removeCores` 37中35、`placeCores` 35中31。

原因は2つある。

1. **進行状態を、カードに書く型と同じ型に入れている。** 中断・再開のため、エンジンは途中経過を action に積んで運ぶ（`{ ...action, picked, chosenIds }`。設計の3原則の3「action に入れて渡す」）。その欄が `EffectAction` に optional で並ぶので、カードの JSON に `chosenIds` や `spreadRemaining` を書いても通る。内部専用の64種（`InternalAction`。`…Internal`・`resume…`・`…Finish`）も `EffectAction` の union に含まれていて、カードに書けてしまう
2. **書ける欄でも、取り元・行き先によっては効かない。** 例：`placeCores {from:"void", to:"self"}`（#1424 ルニヘル。#1432 で placeCores だけ型を割った）。`moveCards` は dest ごとにデータで使う欄が5〜31個、`placeCores` は from ごとに4〜16個とばらつく

## 決めた形

### 進行状態の欄に印を付け、カードの検査のときだけ書けなくする

```ts
// server/src/types/effectAction.ts
declare global { interface ActionMode {} }
export type Runtime<T> = ActionMode extends { run: true } ? T : never

// server/src/types/runtimeMode.ts（エンジンの tsconfig だけが含む。型ファイルから import しない）
export {}
declare global { interface ActionMode { run: true } }
```

- 進行状態の欄は `picked?: Runtime<PickedTargets>` と書く。エンジンの型検査では `PickedTargets`、カードの検査（`check-card-types.ts` は一時ディレクトリのファイルだけを tsc にかけ、`runtimeMode.ts` が入らない）では `never` になり、カードに書けば落ちる
- 内部専用の種別も同じ印で、カードの検査のときだけ union から外す（`ActionMode extends { run: true } ? InternalAction : never`）。`internalAction.ts` にカード用の枝（`exhaust`・`return to:"deckTop"`・`summon from:"hand"` など）が混ざっているので、先にそれを effectAction 側へ戻す
- 入れ子（sequence・if・pay の中）も同じ `EffectAction` なので、エンジンが入れ子に印を貼る経路（`stampOnAttackMill` triggers.ts:971、`withEffectTax` effectTax.ts:65）はそのまま型が通る
- 欄を足すときは「カードに書ける欄」か「進行状態（`Runtime<…>`）」かを必ず選ぶ
- 試作（2026-12-17、`destroy.picked` 1欄）：エンジンの typecheck 0件、カードに `picked` を書くと `validate:types` が落ちる、全体の検査は合格・7.7秒で遅くならない

### 進め方

1. **進行状態の欄に `Runtime<…>` を付ける。死んだ欄は消す。** 欄の一覧は付録（下の分類で直す）。挙動は変わらない。完了条件は typecheck・smoke 全緑と、`as EffectAction` などの cast の件数が増えないこと
2. **内部専用の種別をカードの検査から外す**（カード用の枝を戻してから）
3. **書ける欄を取り元・行き先で型を割る**（#1432 の placeCores と同じ形）。事故の起きた種別から1つずつ
   - ①②は済んだ（#1449・#1452・#1456）。③の1つ目は `moveCards`（2026-12-17 決定）：データの取り元×行き先は23組・使う欄は37。行き先が `summon` の組だけ召喚の欄を使う（trash→summon は22欄、trash→hand は13欄）ので、まず `to:"summon"` の枝と、それ以外の枝の2つに割る
   - 欄をどちらの枝に置くかは、**エンジンがその行き先の処理で読むか**で決める（データでの使用ではない）。データで書いてあるのにエンジンが読まない欄は、黙って落とさず一覧にして聞く（効果を書き間違えている疑い）

### 付録の「書き込まれない欄」23個の分類（Muse・Neon が別々に調べて一致）

| 区分 | 欄 | 扱い |
|:--|:--|:--|
| 進行状態（正規表現が省略記法 `{...action, x}`・条件付き spread を拾えなかった） | bunshin.fromVoid、linkNexusCoresChoice.designated、moveCoresFromSpirit.plannedCount・movedSoFar、mutualDestroyChoice・mutualKeepChoice の chosenOwn・chosenOpp、simultaneous.memberChosen | `Runtime<…>` を付ける |
| カードに書ける欄（どのカードもまだ使っていない） | designate.add、fireEffect.soryoOnly、moveCards.exact・exColor・skipTensho、summon.nameExcludesSelf・requireCandidate（データで使用あり。数え違い）、timedEffect.colorOptional | そのまま |
| 死んだ欄（書く経路が無い。答えは chosenOption・targetInstanceId で運ばれる） | borrowOpponentAttackEffect.borrowEffectId、bunshinStack.pickedId、flipBunshin.pickedId、redistributeCores.countA、directAttack.designatedIds、removeCores.sideIndex | 消す |

付録の「エンジンが書き込む」216欄も同じ正規表現で判定したので、1 の実装では欄ごとに書く側を確かめ、型に落として typecheck に検証させる。

### 採らなかった案

- **交差型（`XxxAction & XxxProgress`）で分ける**（当初の案）：エンジンが入れ子の action にも印を貼るので（上記）、入れ子の型を2系統にするか cast を大量に入れることになる（Neon の指摘）
- **型引数 `EffectAction<M>` を通す**（Neon の案）：考え方は同じだが、`EffectDef` から `CardData` まで引数を通すのに型ファイル11本・約70か所を触る。グローバルの印なら切り替えは1か所
- **進行状態を `progress: {…}` の1欄にまとめる**：エンジン側の読み書きをすべて書き換えることになる
- **validate に「この種別では使えない欄」の表を足す**：型と表の二重管理になり、新しい進行状態の欄を表に足し忘れると素通りする

## 付録：データで使われない欄の一覧

「エンジンが書き込む」は、`server/src`・`shared`（型ファイルを除く）に `欄名:` か `.欄名 =` があるかの正規表現での判定で、誤りを含みうる。

| 種別 | エンジンが書き込む欄（進行状態の候補） | 書き込まれない欄 |
|:--|:--|:--|
| activateBurstIgnoringCondition | `confirmed` `handIndex` `cardId` |  |
| borrowCombinedAttackEffect | `confirmed` `borrowInstanceId` |  |
| borrowOpponentAttackEffect | `confirmed` `borrowInstanceId` | `borrowEffectId` |
| borrowTrashSummonEffect | `chosenCardIndex` |  |
| borrowUTrigger | `borrowInstanceId` |  |
| bpMinus | `picked` `excludeIds` `per` `chosenByPlayer` |  |
| bunshin | `left` `voidAsked` | `fromVoid` |
| bunshinStack | `hostInstanceId` | `pickedId` |
| combineOwnBrave | `chosenBraveInstanceId` `hostInstanceId` `remaining` |  |
| coreDrainAllOthers | `soulChoiceTarget` `soulAnswers` |  |
| declare | `picked` |  |
| deployNexus | `pendingZone` `picked` `coreAskAt` `asked` `fireInstanceId` `fireFromHand` `deployIndex` `placeCores` `placeSoulCore` |  |
| designate | `picked` `chosen` `awaiting` `choosing` | `add` |
| destroy | `picked` `eachChosen` `anyMax` `chosenIds` `choosing` `kindSwitch` `costSacrificeChosen` `nexusProgress` `nexusExcludeIds` `awaiting` `recordAppend` |  |
| destroyDuplicateNames | `choosing` `keptIds` |  |
| detachBrave | `detachedBraveInstanceId` |  |
| directAttack | `picked` `condition` `designatedId` `confirmed` `uTriggerHit` `chosenIds` | `designatedIds` |
| discard | `forcedTargetPid` `handDiscardModApplied` `chimei` `deckMillTaxed` `fromUTriggerHit` `fromOnAttack` |  |
| draw | `confirmed` `costSacrificeChosen` `drawDoublePaid` |  |
| endAttackStep | `taxNegateCheckedIds` |  |
| endAttackStepAfterBattle | `taxNegateCheckedIds` |  |
| exhaust | `viaKyoshu` `picked` `bofuSourcePid` `excludeIds` `choosing` `chosenIds` `kyokaSettled` `recordAppend` `kindSwitch` |  |
| exhaustAndForceBlock | `picked` |  |
| fireEffect | `chosenId` `instanceIds` `awaitingPick` `choosing` `chosenIds` | `soryoOnly` |
| fireSoulDrives | `usedColors` `awaitingPick` |  |
| flipBunshin |  | `pickedId` |
| ikkidachi | `choosing` `chosenIds` `picked` |  |
| lineUp | `chosenIds` `choosing` `andThen` `eventTargetId` |  |
| linkNexusCoresChoice |  | `designated` |
| magicFreeUseFromHandOrTegamoto | `familyFilter` |  |
| markNoRefreshTarget | `picked` |  |
| millUntilMagicCastFree | `maxCount` |  |
| moveCards | `pendingZone` `slotPicked` `picksQueue` `onlyCardIds` `handDiscardModApplied` `ignoreBurstCondition` `revealed` `picked` `done` `asked` `combineIndex` `combinePairs` `combineSkipped` | `exact` `exColor` `skipTensho` |
| moveCoresFromSpirit | `picked` `sourceId` `soulChoiceTarget` `includeSoul` `soulMoved` | `plannedCount` `movedSoFar` |
| moveCoresLeavingOne | `picked` |  |
| mutualDestroyChoice | `awaiting` | `chosenOwn` `chosenOpp` |
| mutualKeepChoice | `awaiting` | `chosenOwn` `chosenOpp` |
| negateLifeDamageFromTarget | `picked` `cap` |  |
| pay | `confirmed` `tax` `onceRevert` `eventTargetId` `paidChoosing` `kyoshuPayVia` |  |
| peekOwnDeckTop | `stage` `bottom` |  |
| placeCores | `soulChoiceTarget` `targetsCounter` `fromInstanceId` `excludeIds` `upToTargetId` `spreadRemaining` `spreadChosen` `gathered` `gatherNeed` `lifeTaken` `lifeTakenCount` `gatherPick` `replacedFromVoid` `seimeiChecked` |  |
| placeUnder | `placedEventFired` |  |
| placeUnderSelf | `count` |  |
| redirectUsedMagic | `magicUseId` |  |
| redistributeCores | `choosing` | `countA` |
| refresh | `kyokaSettled` `excludeIds` |  |
| removeCores | `picked` `spreadPlan` `spreadExec` `spreadRemaining` `spreadBodiesUsed` `spreadPicked` `emptiedSoFar` `vanishedSoFar` `excludeIds` `kyokaSettled` `soulChoiceTarget` `soulAnswers` `floorPayTarget` `floorPayAnswers` `floorPayRevealPick` `vanishPayTarget` `vanishPayAnswers` `lifeAsEffect` `movedTargetsSoFar` | `sideIndex` |
| removeOneOfAnyType | `picked` `count` |  |
| replayOpponentSummonEffect | `chosenId` |  |
| return | `choosing` `chosenIds` `picked` `orderedIds` `excludeIds` `bounceProgress` `costSacrificeChosen` `destroyedGroupIds` `budgetLeft` `anyMax` |  |
| returnFieldAndHandToDeckBottom | `picked` `targetPid` `pickedHandIndices` |  |
| returnToHandEachHeavyArmorColor | `remainingColors` |  |
| revealOpen | `destroySelfIf` |  |
| settleDerived | `separateAfterCommit` |  |
| simultaneous | `choosing` `chosenIds` `picked` `choosingMember` | `memberChosen` |
| summon | `confirmed` `surchargePrepaid` `placeCores` `placeSoulCore` `tenshoDone` `millDeckCount` `costSacrificeChosen` `combineHandIndex` `namePairUsed` `costBudgetSpent` `maxCountSpent` `pendingZone` `zoneBounds` `chooseEach` | `nameExcludesSelf` `requireCandidate` |
| swapOpponentCores | `choosing` `firstChosen` |  |
| swapRested | `filter` |  |
| targetChoiceLendThisTurn | `sourceCardId` |  |
| timedEffect | `chosenIds` `eventTargetInstanceId` `kyokaSettled` `picked` | `colorOptional` |
| toTegamoto | `placed` `awaitingSkip` `anyMax` |  |
| uTrigger | `oncePerGameName` `oncePerGameOwner` `progress` `uTriggerRepeatCount` `xuOuterStartedWaiting` |  |

データに出ない種別：`bunshinSeparate` `spawnToken` `myUnitActivated` `soulDriveActivated` `keywordActivatedInternal` `rensaActivated` `funsaiOnBlock` `shoraiDecide` `queueWhenSummonedInternal` `shoraiDestroySelfInternal` `shoraiTrashReturnInternal` `shoraiTrashReturnCoreInternal` `renjinDestroyedCount` `battleOpponentLeftCount` `attackEndedZoneFreeSummonInternal` `resolveOwnBattleLoseTriggers` `resolveOwnDestroyTriggers` `resolveOwnVanishTriggers` `resolveFushiSummon` `resolveHandFreeSummon` `resolveSoulCoreTrashedAfterEffect` `summonSequence` `useMagicCard` `uTriggerCounterUse` `uTriggerCounterBraveAfter` `finishMagicUse` `resumeMagicAfterEffects` `resumeMagicEntry` `exhaustOwnNexuses` `nexusAsSpiritThisStep` `returnOpenedToDeckBottom` `openBothSummonStep` `openBothSummonFinish` `revealApplyOne` `revealRest` `summonBatchFlush` `revealFinishSummon` `tenshoResume` `exhaustPayDecide` `payNegateDecide` `tenshoSubstituteChoice` `onstageSubstituteChoice` `grantedTriggerAskInternal` `trashReturnToHandInternal` `askBraveBattleContinueInternal` `summonFreeFromTrashIndexInternal` `trashSummonPaidInternal` `summonFreeIndexInternal` `summonMillChooseInternal` `openAwakenMode` `bpBuffAll` `returnOwnNexusToDeckBottom` `heavyExhaust` `refreshOwnNexus` `noop` `fireAgain` `grantKeywordThisTurn` `burstMagicFreeOrThenPay` `applyReviveOnDestroy` `applyNexusReviveOnDestroy` `revealReturnToDeck` `fireSoryoSelf` `tenshoCoreDump` `summonBatchPaidInternal`
