# カードに書く型とエンジンが運ぶ型を分ける（#1268 の続き・案）

2026-12-17 の案。Muse・Gemini に意見を求めている段階で、まだ決定ではない。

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

## 案

### 1. カードに書く型とエンジンが運ぶ型を分ける

- `EffectAction` は**カードに書ける欄だけ**にする。`sequence`・`if`・`pay` の中の action もデータなので同じ型のままでよい
- 進行状態はアクションごとの実行中の型に移す（例：`type DestroyRunning = DestroyAction & DestroyProgress`、`DestroyProgress = { picked?; chosenIds?; choosing?; awaiting?; … }`）。ハンドラ・再開フレーム（`ResumeFrame` の action）・`pushResumeFrames` はこちらを持つ。前例：`UTriggerProgress`
- `InternalAction` を `EffectAction` の union から外し、エンジンの入口は `RunningAction = 各 Running の union | InternalAction` を受ける
- `validate:types` は `CardData` を `satisfies` で検査しているので、何も足さなくても、カードに進行状態の欄を書けば落ちる
- 進め方：種別ごと（または数種ずつ）に移し、typecheck が直す場所を全部出す。カードの挙動は変わらないので、smoke 全緑のままが完了条件

### 2. 書ける欄を取り元・行き先で割る

1 の後、残った書ける欄を判別子（`summon.from`・`moveCards.dest`・`return.to`・`removeCores.from`・`placeCores.from`）で union に割る。#1432 の placeCores と同じ形。

### 採らない案

- **進行状態を `progress: {…}` という1つの欄にまとめる**：型は単純になるが、216欄を読み書きするエンジン側をすべて書き換えることになり、差分が数倍になる
- **validate に「この種別では使えない欄」の表を足す**：型と表の二重管理になる。型が正しければ表は要らない
- **全欄を必須にする**：省略が既定値を意味する欄（`count` など）があり、書き忘れと区別できない

## 意見を求めたい点

1. 1 の分け方（`XxxAction & XxxProgress` の交差型）で、エンジン側の型付けが崩れる所はあるか。特に `{ ...action, picked }` を別の種別の関数へ渡す箇所、`EffectAction` を受ける汎用の関数（`collectActions`・`walk` 系）
2. 「書き込まれない欄」23個の扱い（付録の右列）。名前から多くは進行状態に見えるが、書く経路が正規表現で拾えていないだけか、本当に誰も書かない死んだ欄か
3. 1 と 2 の順番。2 を先にすべき理由はあるか
4. この案より安く同じ効果が出る形があるか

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
