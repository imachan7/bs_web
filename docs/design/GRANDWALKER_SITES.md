# `field.nexuses` を読む所の表（創界神ネクサスを足すか）

[GRANDWALKER.md](./GRANDWALKER.md) §2。2026-12-25 に、`shared/`・`server/`・`public/src/`・`data/` の `.ts` で `nexuses` と書いた行（コメントを除く）を全部、1行ずつ分けたもの。
創界神ネクサスは `field.grandwalkers` に置くので、足さない所は `field.nexuses` のまま何も書かない。

**新しく `field.nexuses` を読むときの選び方**

- 効果の対象・候補・コア → `player.field.nexuses`
- 数える・いる・ある → `referencedNexuses(player)`
- 効果の発生源を回す・instanceId で個体を探す → `nexusInstances(player)`（個体1つなら `findNexus`）
- 場に出す・場から外す → `server/src/logic/nexusZone.ts` の `placeNexusOnField`・`takeNexusOffField`

`[...nexuses, ...grandwalkers]` をその場で書かない。書いたら下の「読む所の数」を直す（`scripts/smoke/part1992.ts` が照らす）。

## 件数

| 分け | 行数 | どうしたか | 理由 |
| :-- | --: | :-- | :-- |
| 対象にする | 129 | 足さない | 「ネクサス」を対象にした効果は受けない（Q599・Q601・Q602） |
| 数える・いる | 36 | `referencedNexuses` | 数える・いる・あるの参照ではネクサス（Q618・Q635） |
| 発生源・個体を探す | 162 | `nexusInstances` | 創界神ネクサスの効果も働き、個体としても見つかる必要がある（Q603） |
| コア | 79 | 足さない | 上のコアは支払い・移動・「フィールドのコアの数」に入らない（Q605・Q607・Q608） |
| 配置・離脱 | 29 | `nexusZone.ts` の共通関数 | 置き場とコアの行き先を種類の決まりで決める（Q629） |
| 画面の表示・操作 | 16 | 下の表のとおり1行ずつ | 描く所は同じ列、コア・疲労の候補には足さない |
| 対象外（型・文字・同じ名前の変数） | 35 | — | 場のネクサスを読んでいない |
| 合計 | 486 | | |

## 置き場を見ずに「ネクサスか」で分かれる所

`field.nexuses` を通らないので、上の表だけでは漏れる。`nexusKindRules(cardId)` で止めてある。

| ファイル・関数 | 見る決まり | 創界神ネクサスでは |
| :-- | :-- | :-- |
| `server/src/logic/destroyGate.ts` `destroyDenial`、`shared/rules/targetCandidates.ts` `destroyDenial` | `takesNexusEffects` | 「ネクサスは破壊されない」で守られない |
| `server/src/logic/exhaustGate.ts` `exhaustDenial` | `takesNexusEffects` | 「ネクサスは疲労させられない」もスピリットの判定も掛からない |
| `shared/rules/cantRefresh.ts` `pathAndInstMatch` | `takesNexusEffects` | 「ネクサスは回復できない」が掛からない |
| `shared/rules/effectStop.ts` `effectStoppedFor` | `takesNexusEffects` | 場では「コスト3のネクサスの効果は発揮されない」が掛からない。手札・手元では普通のネクサスカード（Q604） |
| `shared/rules/summonLevelCost.ts` `summonLevelCostBonus`・`summonLevelCostByLevel` | `takesNexusEffects` | 「ネクサスのLv1コストを+する」が掛からない（Q606） |
| `shared/rules/summonLevelCost.ts` `summonLevels`、`shared/rules/activation.ts` `placedCoresForSummon`、`server/src/logic/summonCores.ts` `summonCoreOptions`、`server/src/logic/RuleValidator.ts` `validateSummonCores`・`validateSummonLevel` | `coresMovable` | 配置で置くコアは0個だけ（Q605） |
| `shared/rules/coreIntake.ts` `coreIntakeRefused`、`shared/rules/coreGate.ts` `coreRemovalBounds` | `coresMovable` | 置く・取り除くを止める（Q605・Q607・Q630） |

## 読む所の数

`.nexuses` と書いた所の、今のファイルごとの数（コメントを除く）。

| ファイル | 数 |
| :-- | --: |
| `public/src/main.ts` | 1 |
| `public/src/renderer.ts` | 3 |
| `public/src/ui/coreSpreadDock.ts` | 2 |
| `public/src/ui/fieldCard.ts` | 1 |
| `public/src/ui/grandwalkerCard.ts` | 1 |
| `public/src/ui/payInput.ts` | 1 |
| `public/src/ui/payStages.ts` | 1 |
| `public/src/ui/paying.ts` | 1 |
| `server/src/ai/boardEval.ts` | 2 |
| `server/src/ai/choiceEval.ts` | 1 |
| `server/src/ai/corePlan.ts` | 8 |
| `server/src/ai/damageCalc.ts` | 6 |
| `server/src/ai/evaluate.ts` | 1 |
| `server/src/ai/legalMoves.ts` | 7 |
| `server/src/ai/moveTags.ts` | 1 |
| `server/src/ai/smartFilter.ts` | 12 |
| `server/src/ai/strategy.ts` | 1 |
| `server/src/index.ts` | 1 |
| `server/src/logic/flashUseTax.ts` | 1 |
| `server/src/logic/EffectModules.ts` | 4 |
| `server/src/logic/effectCounters.ts` | 2 |
| `server/src/logic/GameEngine.ts` | 2 |
| `server/src/logic/GameState.ts` | 2 |
| `server/src/logic/PhaseManager.ts` | 7 |
| `server/src/logic/actions/bounce.ts` | 13 |
| `server/src/logic/actions/chooseActionMode.ts` | 1 |
| `server/src/logic/actions/control.ts` | 2 |
| `server/src/logic/actions/cores.ts` | 6 |
| `server/src/logic/actions/declare.ts` | 2 |
| `server/src/logic/actions/designate.ts` | 1 |
| `server/src/logic/actions/destroy.ts` | 11 |
| `server/src/logic/actions/destroyAlsoNexus.ts` | 1 |
| `server/src/logic/actions/exhaustRefresh.ts` | 4 |
| `server/src/logic/actions/filter.ts` | 1 |
| `server/src/logic/actions/grant.ts` | 7 |
| `server/src/logic/actions/moveCards.ts` | 1 |
| `server/src/logic/actions/moveCardsCandidates.ts` | 1 |
| `server/src/logic/actions/pay.ts` | 5 |
| `server/src/logic/actions/placeCores.ts` | 10 |
| `server/src/logic/actions/placeCoresGather.ts` | 3 |
| `server/src/logic/actions/reduceCoresToTotal.ts` | 3 |
| `server/src/logic/actions/removeOneCandidates.ts` | 1 |
| `server/src/logic/actions/removeCores.ts` | 11 |
| `server/src/logic/actions/removeCoresDeclaredSpread.ts` | 2 |
| `server/src/logic/actions/returnAllToDeckBottom.ts` | 2 |
| `server/src/logic/actions/soulCoreEffects.ts` | 2 |
| `server/src/logic/actions/tenseiActions.ts` | 1 |
| `server/src/logic/actions/timedEffect.ts` | 1 |
| `server/src/logic/actions/voidGainedCores.ts` | 1 |
| `server/src/logic/brave.ts` | 2 |
| `server/src/logic/braveConditionGate.ts` | 1 |
| `server/src/logic/debugBoard.ts` | 3 |
| `server/src/logic/exhaustGate.ts` | 1 |
| `server/src/logic/flip.ts` | 4 |
| `server/src/logic/flipMagicToSpirit.ts` | 4 |
| `server/src/logic/handFreeSummon.ts` | 1 |
| `server/src/logic/handSwap.ts` | 2 |
| `server/src/logic/keywords/change.ts` | 1 |
| `server/src/logic/keywords/fuuinGate.ts` | 1 |
| `server/src/logic/keywords/kourin.ts` | 5 |
| `server/src/logic/keywords/kourinAdd.ts` | 7 |
| `server/src/logic/keywords/shorai.ts` | 1 |
| `server/src/logic/magic/cast.ts` | 1 |
| `server/src/logic/magic/negate.ts` | 1 |
| `server/src/logic/magic/redirect.ts` | 1 |
| `server/src/logic/magic/targetRequirement.ts` | 2 |
| `server/src/logic/maintainCoreFrom.ts` | 3 |
| `server/src/logic/nexusVanish.ts` | 1 |
| `server/src/logic/opponentCorePay.ts` | 6 |
| `server/src/logic/revive.ts` | 6 |
| `server/src/logic/revivePickMany.ts` | 2 |
| `server/src/logic/state/colorOverride.ts` | 2 |
| `server/src/logic/state/continuous.ts` | 10 |
| `server/src/logic/summonCores.ts` | 2 |
| `server/src/logic/summonGate.ts` | 1 |
| `server/src/logic/targeting.ts` | 1 |
| `server/src/logic/triggeredCondition.ts` | 1 |
| `shared/rules/activation.ts` | 6 |
| `shared/rules/allFieldCards.ts` | 1 |
| `shared/rules/constraints.ts` | 2 |
| `shared/rules/coreGate.ts` | 4 |
| `shared/rules/effectStop.ts` | 1 |
| `shared/rules/fieldNameCount.ts` | 1 |
| `shared/rules/filterNormalize.ts` | 1 |
| `shared/rules/grandwalker.ts` | 3 |
| `shared/rules/handCardTax.ts` | 1 |
| `shared/rules/handSwap.ts` | 2 |
| `shared/rules/handUsage.ts` | 6 |
| `shared/rules/keywordState.ts` | 1 |
| `shared/rules/kourin.ts` | 2 |
| `shared/rules/level.ts` | 3 |
| `shared/rules/payMoveSoulCore.ts` | 1 |
| `shared/rules/payResolve.ts` | 14 |
| `shared/rules/resistance.ts` | 1 |
| `shared/rules/summonGate.ts` | 1 |
| `shared/rules/targetCandidates.ts` | 4 |

## 1行ずつの表

### shared/board.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `-` | `field: { spirits: CardInstance[]; ultimates: CardInstance[]; nexuses: CardInstance[]; grandwalkers: CardInstance[]; combinedBraves: Card` | 対象外（型・文字・同じ名前の変数） | — |

### shared/cost.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `hasMagicRestriction` | `const sources = [...battlers(board.players[ownerPid]), ...board.players[ownerPid].field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `activeOncePerTurnMagicSources` | `const sources = [...battlers(board.players[ownerPid]), ...board.players[ownerPid].field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `findMagicFreeGrant` | `const sources = [...battlers(player), ...player.field.combinedBraves, ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `findAccelFreeGrant` | `const sources = [...battlers(player), ...player.field.combinedBraves, ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `accelCostReplace` | `const sources = [...battlers(player), ...player.field.combinedBraves, ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `accelCostModTotal` | `const sources = [...battlers(player), ...player.field.combinedBraves, ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `findSokuFreeSummonSource` | `const sources = [...battlers(board.players[pid]), ...board.players[pid].field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `ownFieldSymbolColors` | `rs[pid].field.spirits, ...board.players[pid].field.ultimates, ...board.players[pid].field.nexuses]` | 数える・いる | `referencedNexuses` |
| `hasMagicSoulCoreOnlyGrant` | `const sources = [...battlers(board.players[pid]), ...board.players[pid].field.nexuses]` | 発生源・個体を探す | `nexusInstances` |

### shared/magicCondition.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `magicConditionFailure` | `return board.players.p1.field.nexuses.length > 0 && board.players.p2.field.nexuses.length > 0 ? null : "ど` | 数える・いる | `referencedNexuses` |

### shared/summonPayOff.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `summonPayOffOptions` | `const isNexus = player.field.nexuses.includes(source)` | 発生源・個体を探す | `nexusInstances` |

### shared/rules/activation.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `sokuPayableInstanceIds` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | コア | 足さない |
| `payAssistCandidates` | `for (const nx of player.field.nexuses) if (!nx.isRested && !isWaiting(nx)) result.push({ instanceId: nx.i` | 対象にする | 足さない |
| `payAssistCandidates` | `for (const nx of player.field.nexuses) {` | 対象にする | 足さない |
| `payAssistCandidates` | `for (const inst of [...player.field.spirits, ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `payAssistCandidates` | `const isNexus = player.field.nexuses.includes(inst)` | 対象にする | 足さない（疲労での肩代わりの「ネクサスは疲労できない」の判定。スピリットの判定は `spirits` を見る形に直した） |
| `magicPayAssistCandidates` | `for (const inst of [...player.field.spirits, ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `viewCostSpendableField` | `return [...battlers(p), ...p.field.nexuses].reduce((sum, i) => sum + (spendable?.[i.instanceId] ?? i.cores), 0` | コア | 足さない |
| `altSummonFromHandCheck` | `const candidates = board.players[pid].field.nexuses.filter((n) => instHasColor(n, color))` | 対象にする | 足さない |

### shared/rules/bp.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `checkAuraCondition` | `return player.field.nexuses.every((n) => instHasColor(n, condition.allOwnNexusesHaveColor))` | 数える・いる | `referencedNexuses` |
| `checkAuraCondition` | `onst names = new Set([...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses].map((s) => card(s.cardId).name))` | 数える・いる | `referencedNexuses` |
| `checkAuraCondition` | `const all = [...player.field.spirits, ...player.field.nexuses]` | 数える・いる | `referencedNexuses` |

### shared/rules/constraints.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `activeConstraintsWithSource` | `return board.players[pid].field.nexuses.some((n) => instHasColor(n, color))` | 数える・いる | `referencedNexuses` |
| `activeConstraintsWithSource` | `const isNexus = board.players[pid].field.nexuses.includes(inst)` | 対象にする | 足さない |
| `noDeckMillSuppressedByCost` | `if (!p.field.spirits.includes(source) && !p.field.nexuses.includes(source)) continue` | 発生源・個体を探す | `nexusInstances` |
| `hasImmunityAgainst` | `const sources = [...battlers(player), ...player.field.combinedBraves, ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `timedRecordsOn` | `const pid: PlayerId = p1.spirits.includes(inst) \|\| p1.nexuses.includes(inst) \|\| p1.ultimates.includes(inst) ? "p1" : "p2"` | 発生源・個体を探す | `nexusInstances` |
| `timedRecordsOn` | `const isNexus = board.players[pid].field.nexuses.includes(inst)` | 対象にする | 足さない |
| `burstMagicBannedCosts` | `for (const nexus of board.players[opp].field.nexuses) {` | 数える・いる | `referencedNexuses` |
| `magicUseBanKind` | `const banned = r.costs === "ownerRestedNexuses" ? board.players[foe].field.nexuses.filter((n) => n.isRested).map((n) => card(n.cardId).cost) : r.costs` | 数える・いる | `referencedNexuses` |

### shared/rules/coreGate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `protectionFloors` | `const targetIsNexus = board.players[ownerPid].field.nexuses.some((n) => n.instanceId === target.instanceId)` | 対象にする | 足さない |
| `costSpendableField` | `return [...battlers(board.players[pid]), ...f.nexuses].reduce((sum, i) => sum + costRemovalAllowedOn(board, pid, i), 0)` | コア | 足さない |
| `autoPayPlan` | `const fieldInsts = [...player.field.nexuses, ...[...battlerList].sort((a, b) => b.cores - a.cores)]` | コア | 足さない |
| `summonPayPlan` | `const scInst = [...battlers(player), ...player.field.nexuses].find((i) => i.instanceId === scId)` | コア | 足さない |

### shared/rules/effectStop.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `effectStoppedFor` | `player.field.nexuses,` | 発生源・個体を探す | `nexusInstances` |
| `entryActive` | `if (!board.players[pid].field.nexuses.includes(source)) return true` | 対象にする | 足さない（ネクサスの効果を止める判定。創界神には掛けない） |

### shared/rules/filterNormalize.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `normalizeFilterForPay` | `const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === maxBpOfInstance)` | 対象にする | 足さない |
| `normalizeFilterForPay` | `const pool = [...(maxCostPerOwn.includeNexus ? f.nexuses : []), ...f.spirits, ...(per.kinds?.includes("ultimate") ? f.ultima` | 数える・いる | `referencedNexuses` |

### shared/rules/grandwalker.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `-` | `zone: "nexuses" \| "grandwalkers"` | 対象外（型・文字・同じ名前の変数） | — |
| `RULES` | `normal: { zone: "nexuses", coresMovable: true, levelCostChangeable: true, coresOnLeave: "res` | 対象外（型・文字・同じ名前の変数） | — |
| `nexusKindRules` | `type NexusZones = { field: { nexuses: CardInstance[]; grandwalkers: CardInstance[] } }` | 対象外（型・文字・同じ名前の変数） | — |
| `referencedNexuses` | `return player.field.grandwalkers.length === 0 ? player.field.nexuses : [...player.field.nexuses, ...player.field.grandwalkers]` | 対象外（型・文字・同じ名前の変数） | — |
| `fieldAndReservePayableToTrash` | `for (const inst of [...battlers(player), ...player.field.nexuses])` | コアの支払い（創界神・創界石は対象外 Q607） | そのまま |

### shared/rules/handGate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `ownHandDiscardModFor` | `for (const source of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |

### shared/rules/handCardTax.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `handCardUseTaxDenial` | `player.field.nexuses.find(…)` | コア | 足さない（支払い元に選べるのはスピリットとネクサスだけ） |

### shared/rules/handUsage.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `trashMagicOptions` | `[...battlers(player), ...player.field.nexuses].reduce((s, sp) => s + sp.cores, 0)` | コア | 足さない（コストに使えるコア。ほかの使用の選択肢と同じ） |
| 手札の使用に掛かる代価の支払い元（12-31） | `[...battlers(player), ...player.field.nexuses].reduce(…)` | コア | 足さない（創界神ネクサスのコアはコストに使えない） |
| `defaultFieldCores` | `return [...battlers(player), ...player.field.nexuses]` | コア | 足さない |
| `defaultFieldCores` | `return [...battlers(player), ...player.field.nexuses]` | コア | 足さない |
| `defaultFieldCores` | `return [...battlers(player), ...player.field.nexuses]` | コア | 足さない |
| `buildSummonOption` | `? [...battlers(player), ...player.field.nexuses]` | コア | 足さない |

### shared/rules/keywordState.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `familyGrantConditionMet` | `const onField = [...player.field.spirits, ...player.field.nexuses]` | 数える・いる | `referencedNexuses` |
| `flashSummonExhaustNexusCandidates` | `player.field.nexuses.filter(...)` | 対象にする | 足さない（C13A-8 疲労させて召喚する通常ネクサス候補。創界神は疲労しない） |

### shared/rules/kourin.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `kourinCandidatePool` | `return [...battlers(player), ...player.field.nexuses]` | 対象にする | 足さない |
| `kourinExtraOriginCandidatesForSlot` | `{ kind: "nexus", list: player.field.nexuses },` | 対象にする | 足さない（F0911-7 追加煌臨元の候補。創界神は対象外：Q599） |

### shared/rules/level.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `effectSources` | `...player.field.nexuses.filter(` | 発生源・個体を探す | `grandwalkers` をそのまま足す（「ネクサスすべての効果は発揮されない」の絞り込みを掛けない。Q599） |
| `nexusEffectsStopped` | `if (!board.players[pid].field.nexuses.includes(inst)) return false` | 対象にする | 足さない（ネクサスの効果を止める判定。創界神には掛けない） |
| `nexusEffectsDisabledFor` | `...opp.field.nexuses,` | 発生源・個体を探す | `nexusInstances` |
| `nexusEffectsDisabledFor` | `...own.field.nexuses,` | 発生源・個体を探す | `nexusInstances` |
| `fieldColorCount` | `: includeUltimates ? [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses] : [...p.field.spirits, ...p.field.nexuses]` | 数える・いる | `referencedNexuses` |
| `ownFieldOnlyColor` | `const insts = spiritsOnly ? own.field.spirits : [...own.field.spirits, ...own.field.nexuses]` | 数える・いる | `referencedNexuses` |
| `ownAllHaveTeam` | `const insts = [...own.field.spirits, ...own.field.nexuses].filter((inst) => !isTrashWaiting(inst))` | 数える・いる | `referencedNexuses` |
| `ownAllHaveFamily` | `const insts = [...own.field.spirits, ...own.field.nexuses].filter((inst) => !isTrashWaiting(inst))` | 数える・いる | `referencedNexuses` |
| `ownAllNexusesHaveFamily` | `const insts = board.players[pid].field.nexuses` | 数える・いる | `referencedNexuses` |
| `isOnFieldAnyZone` | `player.field.nexuses.some((x) => x.instanceId === instanceId) \|\|` | 発生源・個体を探す | `nexusInstances` |
| `ownCoresTotal` | `player.field.nexuses.reduce((n, i) => n + i.cores, 0) +` | コア | 足さない |

### shared/rules/lifeToll.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `findFieldInstanceOnBoard` | `field.nexuses.find((n) => n.instanceId === instanceId) ??` | 発生源・個体を探す | `nexusInstances` |

### shared/rules/nexusCount.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `countNexusesWeighted` | `for (const n of board.players[ownerPid].field.nexuses) {` | 数える・いる | `referencedNexuses` |

### shared/rules/payResolve.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `moveKourinOriginAddPayableShared` | `player.field.nexuses.some((n) => n.instanceId === self.instanceId))` | 対象にする | 足さない |
| `moveKourinOriginAddPayableShared` | `player.field.nexuses.some((n) => n.instanceId === eventTarget))` | 対象にする | 足さない |
| `moveKourinOriginAddPayableShared` | `...(source.kinds.includes("nexus") ? player.field.nexuses.filter((n) => !isWaiting(n)) : []),` | 対象にする | 足さない |
| `availableFromSourceShared` | `return player.field.nexuses.reduce((sum, n) => sum + n.cores, 0) + battlers(player).reduce((sum` | コア | 足さない |
| `placeCoresPoolCandidatesShared` | `? [...battlers(player), ...player.field.nexuses]` | コア | 足さない |
| `placeCoresPoolCandidatesShared` | `: player.field.nexuses` | コア | 足さない |
| `gatherPayableShared` | `if (!self \|\| ![...battlers(player), ...player.field.nexuses].some((s) => s.instanceId === self.instanceId)) return false` | 発生源・個体を探す | `nexusInstances` |
| `gatherPayableShared` | `else if (f === "field") for (const i of [...player.field.nexuses, ...(action.excludeUltimate ? player.field.spirits : battlers(playe` | コア | 足さない |
| `removeCoresAchievableCountForPayShared` | `if (![...battlers(own), ...own.field.nexuses].some((s) => s.instanceId === self.instanceId)) return 0` | コア | 足さない |
| `removeCoresAchievableCountForPayShared` | `for (const n of player.field.nexuses) {` | コア | 足さない |
| `findOwnInstance` | `return [...battlers(p), ...p.field.nexuses, ...p.field.combinedBraves].find((s) => s.instanceId === instanceId` | 発生源・個体を探す | `nexusInstances` |
| `moveSoulCoreDestinationCandidatesShared` | `action.destKind === "spiritOrNexus" ? [...player.field.spirits, ...player.field.nexuses] : [...player.field.spirits]` | コア | 足さない |
| `effectCostDiscountNexusShared` | `for (const nexus of board.players[owner].field.nexuses) {` | 発生源・個体を探す | `nexusInstances` |
| `canPayResolveShared` | `(n, pid) => n + board.players[pid].field.nexuses.filter((nx) => matchesTarget(board, pid, nx, filter, self?.instance` | 対象にする | 足さない |
| `canPayResolveShared` | `return self !== null && [...battlers(board.players[owner]), ...board.players[owner].field.nexuses].some((s) => s.instanceId === self.instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `canPayEnemyExhaustShared` | `board.players[opp].field.nexuses.filter((n) => !n.isRested && !action.excludeIds?.includes(n.instanceId))` | 対象にする | 足さない（exhaust の nexus:"also"/"only" は通常ネクサスだけ。BS54-X04-1） |
| `canPayResolveShared` | `board.players[owner].field.nexuses.filter((n) => !n.isRested && (filter === undefined \|\| matchesTarget` | 対象にする | 足さない |
| `canPayResolveShared` | `if (![...battlers(board.players[owner]), ...board.players[owner].field.nexuses].some((s) => s.instanceId === self.instanceId)) return false` | 発生源・個体を探す | `nexusInstances` |
| `canPayResolveShared` | `const pool = action.targetType === "nexus" ? p.field.nexuses : p.field.spirits` | 対象にする | 足さない（Q30229：裏返し対象は通常ネクサスのみ） |

### shared/rules/resistance.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `boardResistanceAgainstOne` | `board.players[targetOwnerPid].field.nexuses.includes(target) &&` | 対象にする | 足さない |
| `isExhaustImmuneOnBoard` | `for (const source of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `sourceHasKourin` | `const found = [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses, ...p.field.combinedBraves].find(` | 発生源・個体を探す | `nexusInstances` |
| `sourceHasTeam` | `const found = [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses, ...p.field.combinedBraves].find(` | 発生源・個体を探す | `nexusInstances` |
| `sourceMatchesNameException` | `const found = [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses, ...p.field.combinedBraves].find(` | 発生源・個体を探す | `nexusInstances` |
| `hasNexusEffectImmunity` | `for (const source of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |

### shared/rules/stepCondition.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `stepConditionMet` | `const instances = [...battlers(player),...player.field.nexuses]` | 数える・いる | `referencedNexuses` |

### shared/rules/summonGate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `countSummonConditionCounter` | `if (counter === "ownNexuses") return board.players[pid].field.nexuses.length` | 数える・いる | `referencedNexuses` |
| `globalConstraintsOf` | `const insts = withBraves ? effectSources(board, pid) : [...owners.spirits, ...owners.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `summonConditionIgnoreSources` | `if (board.players[pid].field.nexuses.includes(source) && !canExhaustNexus(board, pid)) continue` | 対象にする | 足さない |

### shared/rules/summonPrelude.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `preludeSourceInfo` | `board.players[pid].field.nexuses.find((n) => n.instanceId === sourceInstanceId) ??` | 発生源・個体を探す | `nexusInstances` |

### shared/rules/symbols.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `ownFieldOnlySymbolColor` | `for (const inst of [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses]) {` | 数える・いる | `referencedNexuses` |
| `ownCardsOnlyColor` | `...p.field.nexuses,` | 数える・いる | `referencedNexuses` |
| `countSymbols` | `const all = [...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses]` | 数える・いる | `referencedNexuses` |
| `flexibleSymbolUnits` | `for (const inst of [...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses]) {` | 数える・いる | `referencedNexuses` |
| `ownSymbolColorUnits` | `= symbolColorUnitsOf([...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses])` | 数える・いる | `referencedNexuses` |

### shared/rules/targetCandidates.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `targetableNexuses` | `return board.players[pid].field.nexuses.filter((n) => canBeTargeted(board, n) && !ownEffectImmune(board, pi` | 対象にする | 足さない |
| `applyBothSidesRedirectToCandidates` | `const ids = new Set([...keep.spirits, ...keep.nexuses].map((c) => c.instanceId))` | 対象にする | 足さない |
| `destroyCandidateCountForPay` | `const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === action.filter!.maxBpOfInstance)` | 対象にする | 足さない |
| `hasOwnNexusIndestructible` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `destroyNexusCandidateCountForPay` | `return sides.reduce((sum, pid) => sum + board.players[pid].field.nexuses.filter(matchesIn(pid)).length, 0)` | 対象にする | 足さない |

### shared/rules/targetFilter.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `findOnBoardWithPid` | `const inst = [...f.spirits, ...f.nexuses, ...f.combinedBraves, ...f.ultimates].find((x) => x.instanceId ===` | 発生源・個体を探す | `nexusInstances` |
| `findOnBoardWithOwner` | `const hit = [...f.spirits, ...f.nexuses, ...f.combinedBraves].find((x) => x.instanceId === instanceId)` | 発生源・個体を探す | `nexusInstances` |

### shared/rules/triggerSuppression.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `isTriggerSuppressed` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |

### shared/rules/waiting.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `anyWaiting` | `board: { players: Record<string, { field: { spirits: MaybeInst[]; ultimates: MaybeInst[]; nexuses: MaybeInst[] } }> }): boolean {` | 発生源・個体を探す | `nexusInstances` |
| `anyWaiting` | `layers).some((p) => [...p.field.spirits, ...p.field.ultimates].some(isWaiting) \|\| p.field.nexuses.some(isWaiting))` | 発生源・個体を探す | `nexusInstances` |

### server/src/index.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `buildGameAttachment` | `nexuses: p.field.nexuses.map(describeInstance),` | 画面の表示・操作 | `grandwalkers` の行を足した（調査用の記録） |

### server/src/type.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `battleBlockerIds` | `nexuses: CardInstance[]` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/types/effectAction.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `-` | `\| { what: "family"; from: "spirits" \| "nexuses"; options?: never; lead?: never }` | 対象外（型・文字・同じ名前の変数） | — |
| `-` | `evel" \| "name" \| "count" \| "cardType"; options?: (string \| number)[]; from?: "spirits" \| "nexuses"; lead?: never }` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/types/gameState.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `-` | `lastFunsai?: { total: number; spirits: number; nexuses: number; magics: number; costAtLeast4: number; bursts?: number }` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/types/playerState.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `-` | `nexuses: CardInstance[]` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/logic/EffectModules.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `tryOwnLifeFloorByCost` | `const index = player.field.nexuses.findIndex((n) => n.instanceId === source.instanceId)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `tryOwnLifeFloorByCost` | `player.field.nexuses.splice(index, 1)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `hasLifeDamageNegate` | `const sources = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `drawStepBonusFor` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `coreStepBonusFor` | `const sources = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `coreStepToLifeActive` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `sweepLevelCostDepletion` | `for (const nexus of [...state.players[pid].field.nexuses]) {` | 対象にする | 足さない（維持コア割れの掃除） |
| `countEffectCounter` | `if (counter === "bothNexusColors") return new Set([...state.players.p1.field.nexuses, ...state.players.p2.field.nexuses].flatMap(instColors)).size` | 数える・いる | `referencedNexuses` |
| `countEffectCounter` | `const onField = [...battlers(p), ...p.field.nexuses, ...p.field.combinedBraves].reduce((n, i) => n + i.cores, 0)` | コア | 足さない |
| `countEffectCounter` | `return [...f.spirits, ...f.nexuses].filter((x) => matchesTarget(state, owner, x, filter, self?.instanc` | 数える・いる | `referencedNexuses` |
| `drawDoubleMultiplier` | `const sources = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `drawDoubleCostSource` | `for (const source of player.field.nexuses) {` | 発生源・個体を探す | `nexusInstances` |
| `hasCorePlacedWatcher` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `snapshotCorePlaces` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | コア | 足さない（ボイドからコアが増えたかの控え。Q609・Q610・Q623） |
| `fireCorePlacedFromDiff` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | コア | 足さない（同上） |
| `fireCoreGainEvents` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | コア | 足さない（同上） |

### server/src/logic/GameEngine.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `doSummon` | `const inst = [...player.field.spirits, ...player.field.nexuses].find((s) => s.instanceId === id)` | 発生源・個体を探す | `nexusInstances` |
| `doSummon` | `for (const s of [...player.field.spirits, ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `doSummon` | `const src = [...battlers(player), ...player.field.nexuses].find((s) => s.instanceId === sokuFreeSource)` | 発生源・個体を探す | `nexusInstances` |
| `requestResshinsokuDestination` | `const targets = [...battlers(player), ...player.field.nexuses]` | コア | 足さない |
| `doSummon` | `player.field.nexuses.find((n) => n.instanceId === exhaustNexusInstanceId)` | 対象にする | 足さない（C13A-8 疲労させて召喚する通常ネクサス。創界神は疲労しない） |

### server/src/logic/GameState.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `createPlayer` | `field: { spirits: [], ultimates: [], nexuses: [], combinedBraves: [], magics: [] },` | 対象外（型・文字・同じ名前の変数） | — |
| `boardFingerprint` | `'${battlers(p).length},${p.field.nexuses.length}',` | 発生源・個体を探す | `nexusInstances` |
| `boardFingerprint` | `[...battlers(p), ...p.field.nexuses].map((i) => '${i.instanceId}:${i.cores}').join("\|"),` | 発生源・個体を探す | `nexusInstances` |
| `instanceOwnerPid` | `if ([...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves, ...f.magics].some((x) => x.instanceId === ins` | 発生源・個体を探す | `nexusInstances` |
| `findNexus` | `return player.field.nexuses.find((n) => n.instanceId === instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `fieldInstanceIdsOf` | `return new Set([...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses, ...p.field.combinedBraves, ...p.field.magics].map((s) => s.instanc` | 発生源・個体を探す | `nexusInstances` |
| `findInstanceAnywhere` | `f.nexuses.find((x) => x.instanceId === instanceId) ??` | 発生源・個体を探す | `nexusInstances` |
| `fieldView` | `nexuses: player.field.nexuses.map((s) => forView(s, hideOwn)),` | 発生源・個体を探す | `nexusInstances` |
| `isPublicSourceCard` | `if ([...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves, ...f.magics, ...p.turnVirtualInstances, ...p.` | 発生源・個体を探す | `nexusInstances` |
| `publicFieldInstanceId` | `if ([...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves, ...f.magics].some((i) => i.instanceId === ins` | 発生源・個体を探す | `nexusInstances` |
| `ownGameFields` | `const costSources = [...battlers(state.players[pid]), ...state.players[pid].field.nexuses]` | コア | 足さない |

### server/src/logic/PhaseManager.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyAttackStepNexusAsSpirit` | `player.field.nexuses.push(inst)` | 対象にする | 足さない |
| `applyAttackStepNexusAsSpirit` | `const targets = player.field.nexuses.filter(` | 対象にする | 足さない |
| `applyAttackStepNexusAsSpirit` | `player.field.nexuses.splice(player.field.nexuses.indexOf(nexus), 1)` | 対象にする | 足さない |
| `revertAttackStepNexusAsSpirit` | `field.nexuses.push(inst)` | 対象にする | 足さない |
| `refreshStepCore` | `const stepBlocked = new Set([...battlers(player), ...player.field.nexuses].filter((i) => refreshBlockedByRule(state, pid, i, { by: "step" }))` | 発生源・個体を探す | `nexusInstances` |
| `refreshStepCore` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `refreshStepCore` | `&& r.target.instanceId === inst.instanceId) \|\| (r.target.kind === "rule" && !player.field.nexuses.includes(inst) && matchesTarget(state, pid, inst, r.target.filter,` | 発生源・個体を探す | `nexusInstances` |
| `refreshStepCore` | `const isNexus = player.field.nexuses.includes(inst)` | 発生源・個体を探す | `nexusInstances` |
| `turnStartSegments` | `for (const nexus of player.field.nexuses) {` | 対象にする | 足さない |
| `ownFieldStrictlyOnlyColor` | `const insts = [...battlers(player), ...player.field.nexuses]` | 数える・いる | `referencedNexuses` |
| `ownFieldHasNames` | `const insts = [...battlers(player), ...player.field.nexuses]` | 数える・いる | `referencedNexuses` |
| `extraStepSources` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `resetPerTurnPlayerState` | `field.nexuses.push(inst)` | 対象にする | 足さない |
| `consumeNextRefreshRecords` | `const onField = new Set([...battlers(state.players[pid]), ...field.nexuses].map((i) => i.instanceId))` | 発生源・個体を探す | `nexusInstances` |
| `consumeNextRefreshRecords` | `] as PlayerId[]).flatMap((p) => [...battlers(state.players[p]), ...state.players[p].field.nexuses].map((i) => i.instanceId)))` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/RuleValidator.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `validateSummon` | `const inst = [...player.field.spirits, ...player.field.nexuses].find((s) => s.instanceId === id)` | 発生源・個体を探す | `nexusInstances` |
| `validateActivateAbility` | `state.players[pid].field.nexuses.find((n) => n.instanceId === instanceId) ??` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/activateAbility.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `revertActivatedUse` | `return [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves].some((x) => x.instanceId === inst.instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `doActivateAbility` | `player.field.nexuses.find((n) => n.instanceId === instanceId) ??` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/bounce.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `flushBounces` | `const inst = findBattler(state.players[pid], id) ?? state.players[pid].field.nexuses.find((n) => n.instanceId === id)` | 発生源・個体を探す | `nexusInstances` |
| `flushBounces` | `for (const inst of [...battlers(state.players[pid]), ...state.players[pid].field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `moveReturned` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `moveReturned` | `const nexusOnField = getCard(inst.cardId).type === "nexus" && player.field.nexuses.some((n) => n.instanceId === inst.instanceId)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/bounceRedirectOrder.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `suspendBounceRedirectOrder` | `[...battlers(state.players.p1), ...battlers(state.players.p2), ...state.players.p1.field.nexuses, ...state.players.p2.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/brave.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `payableCores` | `const onField = [...battlers(player), ...player.field.nexuses]` | コア | 足さない |
| `autoPaySources` | `const targets = [...battlers(player), ...player.field.nexuses]` | コア | 足さない |

### server/src/logic/choice.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyCostPayDecline` | `const nexus = state.players[pid].field.nexuses.find((n) => n.instanceId === decline.assistNexusInstanceId)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/debugBoard.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `-` | `nexuses?: DebugInstance[]` | 対象外（型・文字・同じ名前の変数） | — |
| `applyDebugBoard` | `checkCardIds(spec.field?.nexuses?.map((s) => s.cardId), '${pid}のフィールド（ネクサス）')` | 対象外（型・文字・同じ名前の変数） | — |
| `applyDebugBoard` | `p.field.nexuses = toInstances(spec.field.nexuses, state.turn)` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/logic/derivedSettle.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `pendingEffectIds` | `for (const inst of [...f.spirits, ...f.nexuses, ...f.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `hasDerivedForEffect` | `for (const inst of [...battlers(state.players[pid]), ...f.nexuses, ...f.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `hasDerivedForEffect` | `for (const inst of [...battlers(state.players[pid]), ...f.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `collectBraveNexusItems` | `for (const inst of [...state.players[pid].field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `settleNexuses` | `for (const inst of [...state.players[pid].field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/destroyGate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `hasOwnNexusIndestructible` | `const instances = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `hasOwnNexusBounceProtection` | `const instances = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/exhaustGate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `exhaustDenial` | `if (state.players[a.ownerPid].field.nexuses.includes(a.target)) {` | 対象にする | 足さない |

### server/src/logic/fieldEventCondition.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `fieldEventConditionMet` | `const sources = [...player.field.spirits,...player.field.nexuses]` | 数える・いる | `referencedNexuses` |
| `fieldEventConditionMet` | `return player.field.nexuses.some((n) => instHasColor(n, cond.ownFieldHasColorNexus))` | 数える・いる | `referencedNexuses` |

### server/src/logic/handFreeSummon.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `handSummonBeforeMet` | `[...owner.field.spirits, ...owner.field.ultimates, ...owner.field.nexuses, ...owner.field.grandwalkers].find(` | 発生源・個体を探す | 創界神ネクサスも足してある（きっかけの個体が場に残っているか） |

### server/src/logic/gameRestart.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `restartGame` | `...[...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves, ...f.magics].flatMap(cardsOfInstance),` | 発生源・個体を探す | `nexusInstances` |
| `restartGame` | `p.field = { spirits: [], ultimates: [], nexuses: [], combinedBraves: [], magics: [] }` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/logic/kagemusha.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `freeByExhaustNexuses` | `for (const nexus of state.players[holder].field.nexuses) {` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/lifeCores.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `findFieldInstance` | `f.nexuses.find((x) => x.instanceId === instanceId) ??` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/nexusRevive.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `nexusReviveSource` | `for (const source of state.players[ownerPid].field.nexuses) {` | 発生源・個体を探す | `nexusInstances` |
| `applyNexusReviveConfirm` | `const inst = player.field.nexuses.find((n) => n.instanceId === entry.instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `applyNexusReviveConfirm` | `const source = player.field.nexuses.find((n) => n.instanceId === entry.sourceInstanceId)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/nexusVanish.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `vanishNexus` | `const index = player.field.nexuses.findIndex((n) => n.instanceId === instanceId)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `vanishNexus` | `const inst = player.field.nexuses[index]!` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `vanishNexus` | `player.field.nexuses.splice(index, 1)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `checkNexusDeplete` | `if (!state.players[ownerPid].field.nexuses.includes(inst)) return` | 対象にする | 足さない（維持コア割れ。創界神は Lv1 が0個で、Lvコストも上がらない） |

### server/src/logic/oncePerTurn.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `ownerPidOfInstance` | `if (f.spirits.includes(inst) \|\| f.ultimates.includes(inst) \|\| f.nexuses.includes(inst) \|\| f.combinedBraves.includes(inst)) return pid` | 発生源・個体を探す | `nexusInstances` |
| `ownerPidOfInstance` | `if ([...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves].some((x) => x.instanceId === id)) return pid` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/removal.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `destroyNexus` | `const index = player.field.nexuses.findIndex(` | 発生源・個体を探す | `nexusInstances` |
| `destroyNexus` | `const inst = player.field.nexuses[index]` | 発生源・個体を探す | `nexusInstances` |
| `resumeDestroyNexusCommit` | `const inst = state.players[frame.pid].field.nexuses.find((n) => n.instanceId === frame.instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `commitPendingNexusDestruction` | `const index = player.field.nexuses.findIndex((n) => n.instanceId === inst.instanceId)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `commitPendingNexusDestruction` | `player.field.nexuses.splice(index, 1)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToHand` | `const index = player.field.nexuses.findIndex(` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToHand` | `const inst = player.field.nexuses[index]` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToHand` | `player.field.nexuses.splice(index, 1)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToDeckBottom` | `const index = player.field.nexuses.findIndex(` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToDeckBottom` | `const inst = player.field.nexuses[index]` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToDeckBottom` | `player.field.nexuses.splice(index, 1)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToDeckTop` | `const index = player.field.nexuses.findIndex(` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToDeckTop` | `const inst = player.field.nexuses[index]` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `returnNexusToDeckTop` | `player.field.nexuses.splice(index, 1)` | 配置・離脱 | `nexusZone.ts` の共通関数 |

### server/src/logic/returnMoveOrder.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `markNexusBounce` | `if (!player.field.nexuses.some((n) => n.instanceId === inst.instanceId)) return false` | 発生源・個体を探す | `nexusInstances` |
| `suspendReturnMoveOrderIfNeeded` | `for (const inst of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `moveReturnedNexusIfNexus` | `const index = player.field.nexuses.findIndex((n) => n.instanceId === inst.instanceId)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `moveReturnedNexusIfNexus` | `player.field.nexuses.splice(index, 1)` | 配置・離脱 | `nexusZone.ts` の共通関数 |

### server/src/logic/revive.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `tryReviveOnDestroy` | `const fieldCands = [...player.field.spirits, ...player.field.nexuses].filter(` | コア | 足さない |
| `tryReviveOnDestroy` | `const candidates = player.field.nexuses.filter((n) => !n.isRested)` | 対象にする | 足さない |
| `tryReviveOnDestroy` | `const candidates = player.field.nexuses.filter((n) => !isTrashWaiting(n) && (spec === true \|\| cardNameConta` | 対象にする | 足さない |
| `tryReviveOnDestroy` | `if (player.field.nexuses.some((n) => n.instanceId === source.instanceId)) {` | 発生源・個体を探す | `nexusInstances` |
| `tryReviveOnDestroy` | `any = player.reserve > 0 \|\| inst.cores >= 2 \|\| [...player.field.spirits, ...player.field.nexuses].some((i) => i.instanceId !== inst.instanceId && i.cores > 0)` | コア | 足さない |
| `tryReviveOnDestroy` | `const has = player.field.nexuses.some((n) => !isTrashWaiting(n) && (spec === true \|\| cardNameContain` | 対象にする | 足さない |
| `tryReviveOnDestroy` | `if (player.field.nexuses.some((n) => n.instanceId === source.instanceId)) {` | 発生源・個体を探す | `nexusInstances` |
| `tryReviveOnDestroy` | `if (cost.exhaustOwnNexusOne) return !canExhaustNexus(state, ownerPid) \|\| player.field.nexuses.every((n) => n.isRested) ? "疲労させられる自分のネクサスがない" : null` | 対象にする | 足さない |

### server/src/logic/setNexus.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `doSetNexus` | `player.field.nexuses.push(nexusInst)` | 配置・離脱 | `nexusZone.ts` の共通関数 |

### server/src/logic/soulCore.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `soulInstance` | `player.field.nexuses.find((n) => n.instanceId === instanceId) ??` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/stepTriggers.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `fireStepTriggers` | `const instances = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/summonCores.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `summonPayPlan` | `const scInst = [...battlers(player), ...player.field.nexuses].find((i) => i.instanceId === scId)` | コア | 足さない |
| `hasCoreSourceChoice` | `[...battlers(player), ...player.field.nexuses].some((inst) => costSpendableOn(state, pid, inst) > 0)` | コア | 足さない（創界神のコアは動かせない） |

### server/src/logic/summonGate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `globalConstraintsOf` | `const insts = withBraves ? effectSources(state, pid) : [...owners.spirits, ...owners.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `summonConditionIgnoreSources` | `if (state.players[pid].field.nexuses.includes(source) && !canExhaustNexus(state, pid)) continue` | 対象にする | 足さない |
| `paySummonConditionIgnoreByExhaust` | `const exhausted = state.players[pid].field.nexuses.includes(source)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/summonPayOff.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `payOffDestroy` | `= battlers(player).find((b) => b.instanceId === option.sourceInstanceId) ?? player.field.nexuses.find((n) => n.instanceId === option.sourceInstanceId)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/summonPrelude.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `prepareSummonPreludeBeforeMove` | `state.players[pid].field.nexuses.find((n) => n.instanceId === spec.sourceInstanceId) ??` | 発生源・個体を探す | `nexusInstances` |
| `executeSummonPreludes` | `ers[pid]).find((b) => b.instanceId === spec.sourceInstanceId) ?? state.players[pid].field.nexuses.find((n) => n.instanceId === spec.sourceInstanceId) ?? null` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/targeting.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `targetableNexuses` | `return state.players[pid].field.nexuses.filter((n) => canBeTargeted(state, n) && !ownEffectImmune(state, pi` | 対象にする | 足さない |
| `requestChoice` | `[state.players.p1, state.players.p2].flatMap((p) => [...battlers(p), ...p.field.nexuses]).find((c) => c.instanceId === id)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/triggeredCondition.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `triggeredConditionMet` | `const oppNexuses = state.players[opponentOf(owner)].field.nexuses` | 数える・いる | `referencedNexuses` |
| `triggeredConditionMet` | `return state.players[owner].field.nexuses.some((n) => instHasColor(n, cond.ownFieldHasColorNexus))` | 数える・いる | `referencedNexuses` |
| `triggeredConditionMet` | `return (state.lastFunsai?.nexuses?? 0) > 0` | 対象外（型・文字・同じ名前の変数） | — |
| `triggeredConditionMet` | `state.players[owner].field.nexuses` | 数える・いる | `referencedNexuses` |

### server/src/logic/voidCoreEffectRepeat.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `hasVoidCoreEffectRepeatCard` | `for (const inst of [...battlers(player), ...player.field.nexuses, ...player.field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `repeaterColorsOnField` | `for (const inst of [...battlers(player), ...player.field.nexuses, ...player.field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/zones/mill.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `resolveMilledFromDeck` | `player.field.nexuses.push(inst)` | 配置・離脱 | `nexusZone.ts` の共通関数 |

### server/src/logic/magic/cast.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `usableMagicTarget` | `const ownerPid = [...p1.spirits, ...p1.ultimates, ...p1.nexuses, ...p1.combinedBraves].includes(found) ? "p1" : "p2"` | 発生源・個体を探す | `nexusInstances` |
| `doCastMagic` | `? findBattler(player, soulFrom.instanceId) ?? player.field.nexuses.find((n) => n.instanceId === soulFrom.instanceId)` | コア | 足さない |
| `doCastMagic` | `const src = [...battlers(player), ...player.field.nexuses].find((s) => s.instanceId === assist.instanceId)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/magic/negate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `magicNegateNexusPayer` | `return state.players[ownerPid].field.nexuses.find((n) => !n.isRested) ?? null` | 対象にする | 足さない |
| `payMagicNegate` | `const index = …`・`const zone = …`（2行） | 配置・離脱 | `takeNexusOffField` に寄せた（SD02-014。[ソウルコア]が残る不具合の直し） |

### server/src/logic/magic/redirect.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyBothSidesRedirectToCandidates` | `const ids = new Set([...keep.spirits, ...keep.nexuses].map((c) => c.instanceId))` | 対象にする | 足さない |

### server/src/logic/magic/targetRequirement.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `targetMissing` | `const zone = action.from === "nexuses" ? state.players[side].field.nexuses : state.players[side].field.sp` | 対象にする | 足さない |
| `targetMissing` | `return sides.every((side) => state.players[side].field.nexuses.length === 0)` | 対象にする | 足さない |

### server/src/logic/state/colorOverride.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyColorOverrides` | `return [...f.spirits, ...f.ultimates, ...f.nexuses].map((target) => ({ targetPid: tp, target }))` | 対象にする | 足さない |
| `applyColorOverrides` | `? player.field.nexuses.map((target) => ({ targetPid: pid, target }))` | 対象にする | 足さない |

### server/src/logic/state/continuous.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyTimedCopies` | `for (const inst of [...battlers(state.players[pid]), ...field.nexuses, ...field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `applyTimedCopies` | `all.push(...battlers(state.players[pid]), ...field.nexuses, ...field.combinedBraves)` | 発生源・個体を探す | `nexusInstances` |
| `applyTimedCopies` | `for (const inst of [...battlers(state.players[pid]), ...state.players[pid].field.nexuses, ...state.players[pid].field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `levelAsSnapshot` | `for (const inst of [...battlers(state.players[pid]), ...field.nexuses, ...field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `refreshLevelAsOverridesOnce` | `...state.players[pid].field.nexuses,` | 発生源・個体を探す | `nexusInstances` |
| `refreshLevelAsOverridesOnce` | `for (const inst of [...battlers(state.players[pid]), ...field.nexuses, ...field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `refreshLevelAsOverridesOnce` | `for (const inst of [...battlers(state.players[pid]), ...field.nexuses, ...field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `refreshLevelAsOverridesOnce` | `for (const nexus of state.players[opponentOf(pid)].field.nexuses) {` | 対象にする | 足さない |
| `refreshLevelAsOverridesOnce` | `? player.field.nexuses` | 対象にする | 足さない |
| `refreshLevelAsOverridesOnce` | `...(kindList.includes("nexus") ? costDeltaField.nexuses : []),` | 対象にする | 足さない |
| `refreshLevelAsOverridesOnce` | `for (const nexus of player.field.nexuses) {` | 対象にする | 足さない |
| `refreshLevelAsOverridesOnce` | `for (const nexus of state.players[opponentOf(pid)].field.nexuses) {` | 対象にする | 足さない |
| `refreshLevelAsOverridesOnce` | `for (const inst of [...battlers(state.players[pid]), ...field.nexuses, ...field.combinedBraves]) {` | 発生源・個体を探す | `nexusInstances` |
| `refreshLevelAsOverridesOnce` | `for (const nexus of state.players[pid].field.nexuses) {` | 対象にする | 足さない |
| `refreshLevelAsOverridesOnce` | `for (const nexus of state.players[pid].field.nexuses) if (!nexus.coresLinkedTo) delete nexus.coresOverride` | 対象にする | 足さない |
| `refreshLevelAsOverridesOnce` | `for (const nexus of state.players[pid].field.nexuses) {` | 対象にする | 足さない |
| `applyTimedSymbolSets` | `for (const inst of [...field.nexuses, ...field.combinedBraves]) entries.push({ pid, inst, isBattler: fal` | 発生源・個体を探す | `nexusInstances` |
| `applyLiveTimedSymbolAdds` | `all.push(...battlers(state.players[pid]), ...field.nexuses, ...field.combinedBraves)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/state/exhaust.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `returnTrashOnHeavyExhaust` | `[...battlers(player), ...player.field.nexuses].some((i) => instFamilies(i).includes(e.familyFilter)),` | 数える・いる | `referencedNexuses` |

### server/src/logic/actions/removeOneCandidates.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `deployNexusHandler` | `player.field.nexuses.push(inst)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `deployNexusHandler` | `const inst = player.field.nexuses.find((n) => n.instanceId === action.fireInstanceId)` | 発生源・個体を探す | `nexusInstances` |
| `deployNexusHandler` | `player.field.nexuses.push(inst)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `deployNexusHandler` | `player.field.nexuses.push(inst)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `deployNexusHandler` | `skip: ({ inst }) => !player.field.nexuses.some((n) => n.instanceId === inst.instanceId),` | 発生源・個体を探す | `nexusInstances` |
| `collectRemoveOneCandidates` | `\| "area"): { candidates: CardInstance[]; spirits: CardInstance[]; braves: CardInstance[]; nexuses: CardInstance[] } => {` | 対象外（型・文字・同じ名前の変数） | — |
| `collectRemoveOneCandidates` | `const nexuses = types.includes("nexus") && action.imajinOnly !== true ? targetabl` | 対象にする | 足さない |
| `collectRemoveOneCandidates` | `let candidates: CardInstance[] = [...battlerCandidates, ...braves, ...nexuses]` | 対象外（型・文字・同じ名前の変数） | — |
| `collectRemoveOneCandidates` | `const nexusIds = new Set(nexuses.map((n) => n.instanceId))` | 対象外（型・文字・同じ名前の変数） | — |
| `collectRemoveOneCandidates` | `return { candidates, spirits: battlerCandidates, braves, nexuses }` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/logic/actions/bounce.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `bounceNexusOnly` | `for (const nexus of [...state.players[pid].field.nexuses]) {` | 対象にする | 足さない |
| `bounceNexusOnly` | `const nexus = state.players[pid].field.nexuses.find((n) => n.instanceId === targetInstanceId)` | 対象にする | 足さない |
| `bounceNexusOnly` | `...state.players[opp].field.nexuses,` | 対象にする | 足さない |
| `bounceNexusOnly` | `...state.players[owner].field.nexuses,` | 対象にする | 足さない |
| `bounceNexusOnly` | `const cands = nexusImmune ? [] : state.players[opp].field.nexuses` | 対象にする | 足さない |
| `returnToHandNexusOrSpirit` | `const nexuses = hasNexusEffectImmunity(state, ctx.owner, srcType, state.currentEf` | 対象外（型・文字・同じ名前の変数） | — |
| `returnToHandNexusOrSpirit` | `: [...oppField.nexuses]` | 対象にする | 足さない |
| `returnToHandNexusOrSpirit` | `candidates: [...spirits, ...nexuses].map((c) => c.instanceId),` | 対象外（型・文字・同じ名前の変数） | — |
| `returnToHandNexusOrSpirit` | `ids = [...bySpirit, ...nexuses].slice(0, count).map((c) => c.instanceId)` | 対象外（型・文字・同じ名前の変数） | — |
| `returnToHandNexusOrSpirit` | `const nexusOf = (id: string) => oppField.nexuses.find((n) => n.instanceId === id)` | 対象にする | 足さない |
| `returnToHandNexusOrSpirit` | `[...spirits, ...nexuses].map((c) => c.instanceId),` | 対象外（型・文字・同じ名前の変数） | — |
| `returnAllTargetsToHand` | `for (const nexus of state.players[pid].field.nexuses) {` | 対象にする | 足さない |
| `returnAllMatchingToDeck` | `for (const n of state.players[targetPid].field.nexuses) {` | 対象にする | 足さない |
| `returnDestroyedSelfToHand` | `if (player.field.nexuses.includes(self)) {` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/actions/chooseActionMode.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `modeHasDestroyTarget` | `return (first.nexus === "only" ? field.nexuses : field.spirits).some((i) => matchesTarget(ctx.state, ctx.opp, i, f` | 対象にする | 足さない |

### server/src/logic/actions/control.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `simultaneousReturnHandler` | `const nexus = state.players[opp].field.nexuses.find((n) => n.instanceId === id)` | 対象にする | 足さない |
| `simultaneousHandler` | `const nexus = state.players[t.pid].field.nexuses.find((n) => n.instanceId === t.instanceId)` | 対象にする | 足さない |
| `summonBurstCardFreeHandler` | `player.field.nexuses.push(inst)` | 配置・離脱 | `nexusZone.ts` の共通関数 |

### server/src/logic/actions/cores.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `linkNexusCoresChoiceHandler` | `const candidates = state.players[owner].field.nexuses.map((n) => n.instanceId)` | 対象にする | 足さない |
| `linkNexusCoresChoiceHandler` | `const nexus = state.players[owner].field.nexuses.find((n) => n.instanceId === designated)` | 対象にする | 足さない |
| `coreSourcesOf` | `for (const nx of player.field.nexuses) {` | コア | 足さない |
| `autoTakeCoresToVoid` | `for (const n of player.field.nexuses) {` | コア | 足さない |
| `totalCoresOf` | `player.field.nexuses.reduce((sum, n) => sum + n.cores, 0) +` | コア | 足さない |
| `moveCoresLeavingOneHandler` | `(action.allowNexusDest ? state.players[pid].field.nexuses.find((n) => !coreIntakeRefused(n, self?.instanceId)) : undefined)` | コア | 足さない |

### server/src/logic/actions/declare.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `orderFamiliesForChoice` | `...p.field.nexuses.flatMap((i) => [i.cardId, ...(i.kourinOrigins ?? [])]),` | 発生源・個体を探す | `nexusInstances` |
| `declareHandler` | `return action.from === "nexuses" ? state.players[side].field.nexuses : state.players[side].field.sp` | 対象にする | 足さない |
| `declareHandler` | `: [...state.players[opp].field.spirits, ...state.players[opp].field.nexuses]` | 対象にする | 足さない |

### server/src/logic/actions/destroy.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `enemyDestroyCandidatesForPay` | `const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === action.filter!.maxBpOfInstance)` | 対象にする | 足さない |
| `destroyNexusCandidateCountForPay` | `return sides.reduce((sum, pid) => sum + state.players[pid].field.nexuses.filter(matchesIn(pid)).length, 0)` | 対象にする | 足さない |
| `destroyNexusRecorded` | `const nexus = state.players[pid].field.nexuses.find((n) => n.instanceId === instanceId)` | 対象にする | 足さない |
| `destroyNexusHandler` | `const cands = [owner, opp].flatMap((pid) => state.players[pid].field.nexuses.filter(matchesIn(pid)).map((n) => ({ pid, n })))` | 対象にする | 足さない |
| `destroyNexusHandler` | `const nexus = state.players[pid].field.nexuses.find((n) => n.instanceId === targetInstanceId)` | 対象にする | 足さない |
| `destroyNexusHandler` | `const candidates = state.players[pid].field.nexuses.filter(matchesIn(pid)).map((n) => n.instanceId)` | 対象にする | 足さない |
| `destroyNexusHandler` | `const nexus = state.players[pid].field.nexuses.find(matchesIn(pid))` | 対象にする | 足さない |
| `destroyNexusHandler` | `const candidates = state.players[owner].field.nexuses.filter(matchesIn(owner))` | 対象にする | 足さない |
| `destroyNexusHandler` | `state.players[p].field.nexuses` | 対象にする | 足さない |
| `destroyNexusHandler` | `const pid = pools.find((p) => state.players[p].field.nexuses.some((n) => n.instanceId === targetInstanceId))` | 対象にする | 足さない |
| `destroyNexusHandler` | `const nexus = pid === undefined ? undefined : state.players[pid].field.nexuses.find((n) => n.instanceId === targetInstanceId)` | 対象にする | 足さない |
| `destroyNexusHandler` | `? state.players[pid].field.nexuses.filter(matchesIn(pid)).length` | 対象にする | 足さない |
| `destroyNexusHandler` | `? state.players[pid].field.nexuses.filter(matchesIn(pid))` | 対象にする | 足さない |
| `destroyNexusHandler` | `: [...state.players[pid].field.nexuses]).filter((n) => !isTrashWaiting(n) && !failedIds.includes(n.instanc` | 対象にする | 足さない |
| `destroySelfHandler` | `if (state.players[owner].field.nexuses.some((n) => n.instanceId === self.instanceId)) {` | 発生源・個体を探す | `nexusInstances` |
| `reviveLastDestroyedNexusBlockReason` | `if (!player.field.nexuses.some((n) => isTrashWaiting(n)) && player.trashCards.lastIndexOf(las` | 対象にする | 足さない |
| `reviveLastDestroyedNexusHandler` | `const pending = player.field.nexuses.find((n) => isTrashWaiting(n))` | 対象にする | 足さない |
| `reviveLastDestroyedNexusHandler` | `player.field.nexuses.push(createInstance(last.cardId, state.turn, 0))` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `resolveOwnDestroyTriggersHandler` | `const inst = state.players[pid].field.nexuses.find((n) => n.instanceId === action.instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `applyNexusReviveOnDestroyHandler` | `const inst = state.players[pid].field.nexuses.find((n) => n.instanceId === action.instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `destroyOwnNexusesAny` | `const nexus = state.players[owner].field.nexuses.find((n) => n.instanceId === id)` | 対象にする | 足さない |

### server/src/logic/actions/drawDiscard.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `ownHandDiscardModFor` | `for (const source of [...battlers(player), ...player.field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/actions/destroyAlsoNexus.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `alsoDestroyTargets` | `action.alsoNexus === true ? pick("nexuses")` | 対象にする | 足さない（創界神ネクサスは `alsoGrandwalker` で別に集める。BS54-076） |

### server/src/logic/actions/exhaustRefresh.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `exhaustNexusOrSpirit` | `const nexusCandidates = () => (nexusImmune ? [] : oppField.nexuses.filter((n) => !action.excludeIds?.includes(n.instanceId)))` | 対象にする | 足さない |
| `heavyExhaustHandler` | `const nexus = state.players[opp].field.nexuses.find((n) => n.instanceId === id)` | 対象にする | 足さない（重疲労でネクサスも選べる効果。選んだ個体を引くところ） |
| `exhaustOwnNexusesHandler` | `const picked = state.players[owner].field.nexuses.find((n) => n.instanceId === targetInstanceId && !n.isRested)` | 対象にする | 足さない |

### server/src/logic/actions/filter.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `normalizeFilter` | `const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === maxBpOfInstance)` | 対象にする | 足さない |
| `normalizeFilter` | `const pool = [...(maxCostPerOwn.includeNexus ? f.nexuses : []), ...f.spirits, ...(per.kinds?.includes("ultimate") ? f.ultima` | 数える・いる | `referencedNexuses` |

### server/src/logic/actions/grant.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `treatOwnNexusesAsSpiritsThisTurnHandler` | `const index = player.field.nexuses.indexOf(nexus)` | 対象にする | 足さない |
| `treatOwnNexusesAsSpiritsThisTurnHandler` | `player.field.nexuses.splice(index, 1)` | 対象にする | 足さない |
| `nexusAsSpiritThisStepHandler` | `if (action.chosenId !== undefined) nexus = player.field.nexuses.find((n) => n.instanceId === action.chosenId)` | 対象にする | 足さない |
| `nexusAsSpiritThisStepHandler` | `else if (action.target === "self") nexus = self && player.field.nexuses.includes(self) ? self : undefined` | 対象にする | 足さない |
| `nexusAsSpiritThisStepHandler` | `player.field.nexuses.splice(player.field.nexuses.indexOf(nexus), 1)` | 対象にする | 足さない |

### server/src/logic/actions/keepAndReturnRest.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `keepAndReturnReorderInternalHandler` | `return [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses].some(` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/actions/lifeTollResume.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `nexusDeployLifeTollResumeHandler` | `const inst = state.players[owner].field.nexuses.find((n) => n.instanceId === action.instanceId)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/actions/moveCards.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `summonFromMoveCards` | `p.field.nexuses.reduce((sum, n) => sum + n.cores, 0)` | コア | 足さない |

### server/src/logic/actions/moveCardsCandidates.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `fieldCoresSpendable` | `...player.field.nexuses.map((n) => ({ inst: n, max: normalCoresOn(player, n) })),` | コア | 足さない |

### server/src/logic/actions/pay.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `CHECKERS` | `(n, pid) => n + state.players[pid].field.nexuses.filter((nx) => matchesTarget(state, pid, nx, filter, self?.instance` | 対象にする | 足さない |
| `CHECKERS` | `return self !== null && [...battlers(state.players[owner]), ...state.players[owner].field.nexuses].some((s) => s.instanceId === self.instanceId)` | 発生源・個体を探す | `nexusInstances` |
| `CHECKERS` | `return state.players[owner].field.nexuses.some((n) => matchesTarget(state, owner, n, filter, self?.instanceId` | 対象にする | 足さない |
| `CHECKERS` | `state.players[owner].field.nexuses.filter((n) => !n.isRested && (filter === undefined \|\| matchesTarget` | 対象にする | 足さない |
| `CHECKERS` | `const onField = [...battlers(state.players[owner]), ...state.players[owner].field.nexuses].includes(self)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/actions/placeCores.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `availableFromSource` | `player.field.nexuses.reduce((sum, n) => sum + n.cores, 0) +` | コア | 足さない |
| `takeFromSource` | `const nexusCandidates = player.field.nexuses.filter((n) => n.cores > 0)` | コア | 足さない |
| `placeCoresPoolCandidates` | `const pool = action.anyField ? [...battlers(player), ...player.field.nexuses] : action.anySide ? (action.to === "nexus" ? [...player.field.nexus` | コア | 足さない |
| `placeCoresSpread` | `player.field.spirits.includes(t) \|\| player.field.ultimates.includes(t) \|\| player.field.nexuses.includes(t)` | 発生源・個体を探す | `nexusInstances` |
| `voidCoreRedirectTotal` | `const onField = [...battlers(player), ...player.field.nexuses].includes(self as CardInstance)` | 発生源・個体を探す | `nexusInstances` |
| `voidCoreRedirectAction` | `for (const inst of [...battlers(state.players[foePid]), ...state.players[foePid].field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `placeCoresLegacy` | `? [...battlers(player), ...player.field.nexuses]` | コア | 足さない |
| `placeCoresLegacy` | `: player.field.nexuses` | コア | 足さない |
| `placeCoresLegacy` | `const onField = [...battlers(player), ...player.field.nexuses].includes(self as CardInstance)` | 発生源・個体を探す | `nexusInstances` |
| `placeCoresLegacy` | `on.anyField ? battlers(player) : fieldCandidates(player, action.filter)), ...player.field.nexuses, ...(action.anySide ? (action.to === "nexus" ? state.players[oppone` | コア | 足さない |
| `placeCoresLegacy` | `state.players[owner].field.nexuses.includes(t)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/actions/placeCoresGather.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `sourcesOf` | `else if (f === "field") for (const i of [...player.field.nexuses, ...(action.excludeUltimate ? player.field.spirits : battlers(playe` | コア | 足さない |
| `gatherPayable` | `if (!self \|\| ![...battlers(p), ...p.field.nexuses].includes(self)) return false` | 発生源・個体を探す | `nexusInstances` |
| `place` | `else if (self && [...battlers(player), ...player.field.nexuses].includes(self)) {` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/actions/reduceCoresToTotal.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `total4ZoneCores` | `for (const nx of p.field.nexuses) total += nx.cores` | コア | 足す（zones に "grandwalker" があるとき、grandwalkers を別に数える） |
| `collectAffectedSlots` | `for (const nx of p.field.nexuses) addInst("nexus", nx)` | コア | 足す（同上） |
| `reduceCoresToTotalHandler` | `oppPlayer.field.nexuses.map((n) => n.instanceId)` | 個体を探す | 足す（同上） |

### server/src/logic/actions/removeCores.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `soulForSource` | `f (target.kind === "instance" && !battlers(player).includes(target.inst) && !player.field.nexuses.includes(target.inst)) return false` | コア | 足さない |
| `removeCoresTargetCandidateCount` | `for (const n of player.field.nexuses) {` | コア | 足さない |
| `removeCoresAchievableCountForPay` | `if (!battlers(own).includes(self) && !own.field.nexuses.includes(self)) return 0` | コア | 足さない |
| `removeCoresAchievableCountForPay` | `for (const n of player.field.nexuses) {` | コア | 足さない |
| `resolveSelfTarget` | `f (!self \|\| !battlers(state.players[owner]).includes(self) && !state.players[owner].field.nexuses.includes(self)) {` | コア | 足さない |
| `resolveAllTarget` | `for (const n of state.players[pid].field.nexuses) {` | コア | 足さない |
| `resolveOneTarget` | `for (const n of state.players[pid].field.nexuses) {` | コア | 足さない |
| `spreadCandidatesFor` | `for (const n of player.field.nexuses) {` | コア | 足さない |
| `takeOneFromSource` | `const nx = player.field.nexuses.find((n) => n.instanceId === s.inst!.instanceId)` | コア | 足さない |
| `totalCoresAcross` | `if (takesNexuses(from)) total += player.field.nexuses.reduce((sum, n) => sum + n.cores, 0)` | コア | 足さない |
| `resolveOneTarget`（findAny、BS47-033） | `state.players[pid].field.nexuses.find((n) => n.instanceId === id)` | 個体を探す | 足す（grandwalkers も別に探す） |

### server/src/logic/actions/removeCoresDeclaredSpread.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `allMatchingFieldIds` | `for (const n of player.field.nexuses) {` | コア | 足さない |
| `resolveDeclaredSpread` | `const nx = state.players[pid].field.nexuses.find((n) => n.instanceId === entry.id)` | コア | 足さない |

### server/src/logic/actions/returnAllToDeckBottom.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `returnFieldAndHandToDeckBottomHandler` | `...player.field.nexuses.filter((inst) => !isWaiting(inst)).map((inst) => inst.instanceId),` | 対象にする | 足さない |
| `returnFieldAndHandToDeckBottomHandler` | `for (const inst of player.field.nexuses) {` | 対象にする | 足さない |

### server/src/logic/actions/revealAction.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyPicked` | `player.field.nexuses.push(inst)` | 配置・離脱 | `nexusZone.ts` の共通関数 |
| `revealOpenHandler` | `? [...state.players[owner].field.spirits, ...state.players[owner].field.nexuses].filter((s) => instHasColor(s, countPer.ownColorTotal)).length` | 数える・いる | `referencedNexuses` |

### server/src/logic/actions/selfDeckSideCore.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `spendSelfDeckSideCoreHandler` | `const nexuses = targetableNexuses(state, owner, (n) => n.waiting === undefined &&` | 対象外（型・文字・同じ名前の変数） | — |
| `spendSelfDeckSideCoreHandler` | `if (nexuses.length > 0 && state.interactiveTargets) {` | 対象外（型・文字・同じ名前の変数） | — |
| `spendSelfDeckSideCoreHandler` | `if (ctx.targetInstanceId !== undefined) nexus = nexuses.find((n) => n.instanceId === ctx.targetInstanceId)` | 対象外（型・文字・同じ名前の変数） | — |
| `spendSelfDeckSideCoreHandler` | `requestChoice(state, owner, '${sourceName}：コアを置く自分のネクサスを選んでください', nexuses.map((n) => n.instanceId), false, action, self)` | 対象外（型・文字・同じ名前の変数） | — |
| `spendSelfDeckSideCoreHandler` | `nexus = nexuses[0]` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/logic/actions/soulCoreEffects.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `moveSoulCoreDestinationCandidates` | `action.destKind === "spiritOrNexus" ? [...player.field.spirits, ...player.field.nexuses] : [...player.field.spirits]` | コア | 足さない |
| `trashOpponentSoulCore` | `nexus = player.field.nexuses.find(…)`（相手の[ソウルコア]の持ち主） | コア | 足さない（「フィールドのコア」に創界神ネクサスは数えない） |

### server/src/logic/actions/voidGainedCores.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `voidGainedCoresHandler` | `const nexus = gp.field.nexuses.find((i) => i.instanceId === pl.instanceId)` | コア | 足さない |

### server/src/logic/keywords/bofu.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `hasBofuOnBlock` | `const sources = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/keywords/burst.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `finishBurstActivation` | `const onField = [...player.field.spirits, ...player.field.ultimates, ...player.field.nexuses, ...player.field.combinedBraves].some((s) => s.cardId === cardId)` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/keywords/funsai.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `hasFunsaiOnBlock` | `const sources = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |
| `resolveFunsai` | `state.lastFunsai = { total: 0, spirits: 0, nexuses: 0, magics: 0, costAtLeast4: 0, bursts: 0 }` | 対象外（型・文字・同じ名前の変数） | — |
| `resolveFunsai` | `let nexuses = 0` | 対象外（型・文字・同じ名前の変数） | — |
| `resolveFunsai` | `else if (card.type === "nexus") nexuses++` | 対象外（型・文字・同じ名前の変数） | — |
| `resolveFunsai` | `state.lastFunsai = { total: actual, spirits, nexuses, magics, costAtLeast4, bursts }` | 対象外（型・文字・同じ名前の変数） | — |

### server/src/logic/keywords/fushi.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `fushiFreeExhaustSource` | `for (const nexus of player.field.nexuses) {` | 発生源・個体を探す | `nexusInstances` |
| `applyFushiSummon` | `? player.field.nexuses.find((n) => n.instanceId === info.freeNexusInstanceId && !n.isReste` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/keywords/fuuinGate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyFuuin` | `? (findBattler(player, soul.instanceId) ?? player.field.nexuses.find((n) => n.instanceId === soul.instanceId))` | コア | 足さない |

### server/src/logic/keywords/kourin.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `stackKourin` | `? (findBattler(player, soulBefore.instanceId) ?? player.field.nexuses.find((n) => n.instanceId === soulBefore.instanceId))` | コア | 足さない |
| `relocateKourinTarget` | `const pools = [field.spirits, field.ultimates, field.nexuses]` | 対象にする | 足さない |
| `relocateKourinTarget` | `const dest = type === "ultimate" ? field.ultimates : type === "nexus" ? field.nexuses : field.spirits` | 対象にする | 足さない |
| `takeExtraOriginCards` | `const idx = player.field.nexuses.findIndex((n) => n.instanceId === p.instanceId)` | 対象にする | 足さない（F0911-7 追加煌臨元の取り出し。創界神は対象外） |
| `takeExtraOriginCards` | `const inst = player.field.nexuses.splice(idx, 1)[0]!` | 対象にする | 足さない（F0911-7 追加煌臨元の取り出し。創界神は対象外） |

### server/src/logic/keywords/kourinAdd.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `addFieldCardAsKourinOrigin` | `const idx = player.field.nexuses.findIndex((n) => n.instanceId === card.instanceId)` | 対象にする | 足さない |
| `addFieldCardAsKourinOrigin` | `if (idx !== -1) player.field.nexuses.splice(idx, 1)` | 対象にする | 足さない |
| `findSelfOnField` | `const nx = player.field.nexuses.find((n) => n.instanceId === self.instanceId)` | 対象にする | 足さない |
| `findEventTargetOnField` | `const n = player.field.nexuses.find((x) => x.instanceId === eventTargetId)` | 対象にする | 足さない |
| `stepAdd` | `: state.players[owner].field.nexuses.find((n) => n.instanceId === picked!.instanceId)` | 対象にする | 足さない |
| `stepAdd` | `: player.field.nexuses.find((n) => n.instanceId === picked!.instanceId)` | 対象にする | 足さない |
| `handlers` | `const isNexus = player.field.nexuses.some((n) => n.instanceId === ctx.targetInstanceId)` | 対象にする | 足さない |

### server/src/logic/keywords/kourinLeaveSummon.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `drive` | `player.field.nexuses.push(nexus)` | 配置・離脱 | `nexusZone.ts` の共通関数 |

### server/src/logic/keywords/kyoshu.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `hasKyoshuOnBlock` | `const sources = [...battlers(player), ...player.field.nexuses]` | 発生源・個体を探す | `nexusInstances` |

### server/src/logic/keywords/shorai.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `applyShoraiTrashReturn` | `const candidates = [...battlers(player), ...player.field.nexuses].filter(removable)` | コア | 足さない |

### server/src/ai/boardEval.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `sideParts` | `const nexuses = player.field.nexuses` | 数える・いる | `referencedNexuses` |
| `sideParts` | `for (const inst of nexuses) {` | 対象外（型・文字・同じ名前の変数） | — |
| `sideParts` | `for (const inst of [...spirits, ...nexuses]) {` | 対象外（型・文字・同じ名前の変数） | — |
| `sideParts` | `const fieldCores = [...spirits, ...nexuses].reduce((sum, inst) => sum + inst.cores, 0)` | コア | 足さない |

### server/src/ai/choiceEval.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `scoreOptionChoice` | `if (option.includes("ネクサス") && option.includes("破壊") && theirs.field.nexuses.length === 0) {` | 対象にする | 足さない |

### server/src/ai/corePlan.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `evaluateInstanceAtLevel` | `const isNexus = mine.field.nexuses.some((n) => n.instanceId === inst.instanceId) \|\| (card.type === "ne` | 対象にする | 足さない |
| `hasLethalPotential` | `const nexusCount = view.players[me].field.nexuses.filter((n) => !n.isRested).length` | 対象にする | 足さない |
| `simulateLethalForAlloc` | `nexuses: mine.field.nexuses.map(mapUnit),` | コア | 足さない |
| `buildNormalizedView` | `nexuses: mine.field.nexuses.map(mapUnit),` | コア | 足さない |
| `pickCorePlanMove` | `const allUnits = [...battlers(mine), ...mine.field.nexuses].sort((a, b) => a.instanceId.localeCompare(b.instanceId))` | コア | 足さない |
| `pickCorePlanMove` | `const isNexus = mine.field.nexuses.some((n) => n.instanceId === u.instanceId)` | コア | 足さない |
| `pickCorePlanMove` | `baseEvalUnits = [...battlers(baseEvalView.players[me]), ...baseEvalView.players[me].field.nexuses].sort((a, b) =>` | コア | 足さない |
| `pickCorePlanMove` | `.filter(({ u, i }) => !u.isRested && !mine.field.nexuses.some((n) => n.instanceId === u.instanceId) && candidatesList[i]!.le` | コア | 足さない |

### server/src/ai/damageCalc.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `combatBp` | `for (const s of [inst, ...braves, ...mine.field.nexuses, ...battlers(mine)]) {` | 発生源・個体を探す | `nexusInstances` |
| `combatBp` | `const isNexus = mine.field.nexuses.some((n) => n.instanceId === source.instanceId)` | 対象にする | 足さない |
| `funsaiBonusOnView` | `view.players[ownerPid].field.nexuses,` | 発生源・個体を探す | `nexusInstances` |
| `defenderCoreBudgets` | `def.field.nexuses.reduce((s, n) => s + n.cores, 0)` | コア | 足さない |
| `computeGuaranteedDamage` | `let remainingNexuses = view.players[attackerPid].field.nexuses.filter((n) => !n.isRested).length` | 対象にする | 足さない |
| `analyzeHandFlashSupport` | `const reservePool = mine.reserve + mine.field.nexuses.reduce((s, n) => s + n.cores, 0)` | コア | 足さない |
| `planTacticalAttacks` | `const reserveAndNexusPool = mine.reserve + mine.field.nexuses.reduce((s, n) => s + n.cores, 0)` | コア | 足さない |
| `pickTacticalBlock` | `const oppUnrestedNexuses = theirs.field.nexuses.filter((n) => !n.isRested).length` | 対象にする | 足さない |

### server/src/ai/evaluate.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `findOnBoard` | `for (const inst of [...battlers(view.players[pid]), ...field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `scoreMove` | `my.field.nexuses.find((n) => n.instanceId === action.instanceId)` | コア | 足さない |

### server/src/ai/legalMoves.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `burstFutile` | `OfAction([action]).tags.every((t) => t === "removal") && battlers(oppPlayer).length + opp.nexuses.length === 0` | 対象にする | 足さない |
| `summonCardPayableWithoutVanish` | `.players.p1.field.spirits, ...state.players.p1.field.ultimates, ...state.players.p1.field.nexuses, ...state.players.p2.field.spirits, ...state.players.p2.field.ultim` | 発生源・個体を探す | `nexusInstances` |
| `handMoves` | `for (const inst of [...battlers(state.players[side]), ...field.nexuses]) {` | 対象にする | 足さない |
| `handMoves` | `for (const inst of [...battlers(state.players[side]), ...field.nexuses]) {` | 対象にする | 足さない |
| `handMoves` | `for (const inst of [...battlers(state.players[side]), ...field.nexuses]) {` | 対象にする | 足さない |
| `abilityMoves` | `for (const inst of [...battlers(state.players[pid]), ...field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `coreMoves` | `for (const inst of [...battlers(state.players[pid]), ...field.nexuses]) {` | コア | 足さない |
| `coreMoves` | `for (const inst of field.nexuses) {` | コア | 足さない |
| `blockPaySources` | `const insts = [...battlers(player), ...player.field.nexuses].map((inst) => {` | コア | 足さない |

### server/src/ai/lookahead.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `summarize` | `nexuses: p.field.nexuses.map((s) => getCard(s.cardId).name),` | 発生源・個体を探す | `nexusInstances` |

### server/src/ai/moveTags.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `opponentHasTargets` | `return battlers(opp).length + opp.field.nexuses.length > 0` | 対象にする | 足さない |

### server/src/ai/runner.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `playerKey` | `const field = [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses, ...p.field.combinedBraves, ...p.field.magics]` | 発生源・個体を探す | `nexusInstances` |

### server/src/ai/smartFilter.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `findOnBoard` | `for (const inst of [...battlers(view.players[pid]), ...field.nexuses]) {` | 発生源・個体を探す | `nexusInstances` |
| `resolveSpellInfo` | `const inst = [...battlers(mine), ...mine.field.nexuses, ...mine.field.combinedBraves].find(` | 発生源・個体を探す | `nexusInstances` |
| `matchingOpponentTargets` | `return pickFrom(theirs.field.nexuses, "destroy", (n) => !lvFilter \|\| lvFilter.includes(currentLevel(n).l` | 対象にする | 足さない |
| `matchingOpponentTargets` | `return pickFrom(theirs.field.nexuses, "bounce", () => true, bounceTo)` | 対象にする | 足さない |
| `matchingOpponentTargets` | `return [...units, ...pickFrom(theirs.field.nexuses, "bounce", () => true, bounceTo)]` | 対象にする | 足さない |
| `matchingOpponentTargets` | `return pickFrom(theirs.field.nexuses, "exhaust", canExhaust)` | 対象にする | 足さない |
| `matchingOpponentTargets` | `return [...units, ...pickFrom(theirs.field.nexuses, "exhaust", canExhaust)]` | 対象にする | 足さない |
| `matchingOpponentTargets` | `out.push(...pickFrom(theirs.field.nexuses, "coreRemove", hasRemovableCore))` | 対象にする | 足さない |
| `matchingOpponentTargets` | `if (types.includes("nexus")) out.push(...pickFrom(theirs.field.nexuses, "destroy", () => true))` | 対象にする | 足さない |
| `matchingOpponentTargets` | `if (x.nexus) return pickFrom(theirs.field.nexuses, "other", () => true)` | 対象にする | 足さない |
| `isMutualHarmful` | `return theirs.field.nexuses.filter((n) => targetAllowed(view, me, opp, n, "destroy", "targeted"` | 対象にする | 足さない |
| `attackerHasFollowUp` | `if (spiritHasKeyword(view, opp, attacker, "kyoshu") && view.players[opp].field.nexuses.some((n) => !n.isRested)) return true` | 対象にする | 足さない |
| `matchingOwnRestedForRefresh` | `return mine.field.nexuses.filter((n) => n.isRested && !isTrashWaiting(n))` | 対象にする | 足さない |
| `dropsFieldLevel` | `const all = [...battlers(view.players[me]), ...view.players[me].field.nexuses]` | コア | 足さない |
| `isSmartWastedMove` | `if ([...mine.field.magics, ...mine.field.nexuses].some((i) => i.cardId === cardId \|\| getCard(i.cardId).name === name` | 発生源・個体を探す | `nexusInstances` |

### server/src/ai/strategy.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `analyzeDeckPlan` | `...mine.field.nexuses.map((n) => n.cardId),` | 発生源・個体を探す | `nexusInstances` |
| `spendablePoolCores` | `mine.field.nexuses.reduce((s, n) => s + n.cores, 0)` | コア | 足さない |
| `hasIntrinsicAttackGain` | `for (const src of [...battlers(mine), ...mine.field.nexuses, ...mine.field.magics]) {` | 発生源・個体を探す | `nexusInstances` |

### public/src/main.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `init` | `byId("my-nexuses").addEventListener("click", (e) => {` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |
| `init` | `const target = view.players[view.you].field.nexuses.find((n) => n.instanceId === instanceId)` | 画面の表示・操作 | 足さない（コアの移動・支払い、疲労させる候補。Q602・Q607） |
| `init` | `byId("opp-nexuses").addEventListener("click", (e) => {` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |

### public/src/renderer.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `flushPendingLeaves` | `for (const inst of [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves, ...(f.magics ?? [])]) onField.set(inst.instan` | 発生源・個体を探す | `nexusInstances` |
| `render` | `const hasRyukiEntaku = view.players[you].field.nexuses.some(n => n.cardId === "BS08-055")` | 画面の表示・操作 | 足さない（特定の普通のネクサスを探すだけ） |
| `render` | `const host = [...battlers(view.players[view.you]), ...view.players[view.you].field.nexuses].find((s) => s.instanceId === ui.abilitySelect?.hostInstanceId)` | 画面の表示・操作 | `nexusInstances`（起動効果の発生源） |
| `render` | `const nexus = view.players[view.you].field.nexuses.find((n) => n.instanceId === nexusId)` | 画面の表示・操作 | 足さない（コアの移動・支払い、疲労させる候補。Q602・Q607） |
| `render` | `const inst = [...battlers(view.players[view.you]), ...view.players[view.you].field.nexuses].find((s) => s.instanceId === c.instanceId)` | 画面の表示・操作 | 足さない（コアの移動・支払い、疲労させる候補。Q602・Q607） |
| `render` | `renderField("opp-spirits", "opp-nexuses", view, ui, opp, false)` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |
| `render` | `renderField("my-spirits", "my-nexuses", view, ui, you, !spectating)` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |
| `findInstanceOnBoard` | `const hit = [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves, ...f.magics].find(` | 発生源・個体を探す | `nexusInstances` |

### public/src/ui/aiPacing.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `fieldInstanceIds` | `for (const n of f.nexuses) ids.add(n.instanceId)` | 発生源・個体を探す | `nexusInstances` |

### public/src/ui/cardDock.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `findCard` | `'#my-spirits .card[data-instance-id="${sel.id}"], #my-nexuses .card[data-instance-id="${sel.id}"], #opp-spirits .card[data-instan` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |
| `installCardDock` | `for (const id of ["my-spirits", "my-nexuses"]) {` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |

### public/src/ui/coreSpreadDock.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `spreadSourceInfo` | `const ni = p.field.nexuses.findIndex((n) => n.instanceId === id)` | コア | 足さない |
| `spreadSourceInfo` | `const nx = p.field.nexuses[ni]!` | コア | 足さない |

### public/src/ui/effectNotice.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `isCardOnField` | `f.nexuses.some((c) => c.instanceId === instanceId) \|\|` | 発生源・個体を探す | `nexusInstances` |

### public/src/ui/fieldCard.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `renderField` | `...player.field.nexuses.map((inst) => fieldCardEl(view, ui, inst, isMine, pid, true)),` | 画面の表示・操作 | `nexusRow`（場に出た順に1列で並べる。`ui/grandwalkerCard.ts`） |
| `fieldCardEl` | `const otherNexuses = view.players[otherPid].field.nexuses` | 画面の表示・操作 | 足さない（特定の普通のネクサスを探すだけ） |

### public/src/ui/infoPanels.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `soulCoreWhereText` | `const inst = [...battlers(p), ...p.field.nexuses].find((s) => s.instanceId === soul.instanceId)` | 発生源・個体を探す | `nexusInstances` |

### public/src/ui/payInput.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `assignPayCore` | `player.field.nexuses.find((n) => n.instanceId === instanceId)` | コア | 足さない |

### public/src/ui/payStages.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `fieldInsts` | `return [...battlers(p), ...p.field.nexuses]` | コア | 足さない |
| `updatePayUi` | `for (const zoneId of ["my-spirits", "my-nexuses"]) {` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |

### public/src/ui/paying.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `payableFieldCores` | `return [...battlers(player), ...player.field.nexuses]` | コア | 足さない |

### public/src/ui/vfx/keywords.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `playKeywordVfx` | `const nexusZone = document.getElementById(actorIsMine ? "my-nexuses" : "opp-nexuses")` | 画面の表示・操作 | そのまま（同じ列に描くので、画面の場所は同じ） |

### public/src/ui/vfx/queue.ts

| 関数 | 式（置き換える前） | 分け | どうしたか |
| :-- | :-- | :-- | :-- |
| `collectFieldInstances` | `for (const inst of f.nexuses) out.push({ pid, inst, kind: "nexus" })` | 発生源・個体を探す | `nexusInstances` |
