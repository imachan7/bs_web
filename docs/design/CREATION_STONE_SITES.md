# 創界石ネクサス（`field.creationStones`）導入に伴う `grandwalkers` 全211箇所の仕分け

2027-01-01 作成。根拠：[TENSEI_LATTER.md](./TENSEI_LATTER.md) §1、汎用Q1373〜Q1403。

- **原則（Q1374）**：創界石ネクサスは創界神ネクサスではない。「創界神ネクサス」を数える・対象にする・コアを操作する・【神技】／【転神】／《神託》／神話ブレイヴ合体の箇所には **絶対に混ぜない**。
- **共通参照（Q1391）**：`referencedNexuses`・`nexusInstances`・`nexusKindRules`・`placeNexusOnField`・`takeNexusOffField` を通している箇所（AI・通常ネクサス枚数・色参照・離脱処理など）は、`shared/rules/grandwalker.ts` への追加だけで自動的に創界石に対応する。
- **集計**：`shared/`・`server/`・`public/src/` の `grandwalkers` 参照 全211行を総点検し、33箇所に `creationStones` を追加（対応済）、178箇所は創界神専用としてそのまま据え置いた。

## 全箇所一覧

| ファイル | 行 | 関数 / 型 | 仕分け | 理由 |
| :--- | ---: | :--- | :--- | :--- |
| `shared/rules/activatedCondition.ts` | 113 | `n` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/allFieldCards.ts` | 9 | `all` | 足す（対応済） | countAllFieldCards：場のカード枚数に creationStones を含める |
| `shared/rules/coreGate.ts` | 192 | `targetIsGrandwalker` | 足す（対応済） | coresProtected：targetIsCreationStone を判定し allField / globalConstraint の通常コア保護から除外（Q1376） |
| `shared/rules/effectStop.ts` | 204 | `resolvedHost` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/effectStop.ts` | 257 | `field` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/level.ts` | 282 | `viewed` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/level.ts` | 451 | `cardId` | 足す（対応済） | effectSources：創界石の効果発生源を追加（instEffectsSuppressed のみ止める：Q1398・Q1399） |
| `shared/rules/level.ts` | 1165 | `hostsOf` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/level.ts` | 1190 | `battlerOwnerOf` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/level.ts` | 1214 | `braveBpBonus` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/fieldNameCount.ts` | 50 | `tf` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/flashSummon.ts` | 325 | `out` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/grandwalker.ts` | 23 | `NexusKindRules` | 足す（対応済） | NexusKindRules.zone：'creationStones' を追加 |
| `shared/rules/grandwalker.ts` | 34 | `RULES` | 足す（対応済） | RULES：creationStone の共通ルール（coresMovable:false, takesNexusEffects:false, coresOnLeave:'void'）を追加 |
| `shared/rules/grandwalker.ts` | 42 | `nexusKindRules` | 足す（対応済） | NexusZones：creationStones を追加 |
| `shared/rules/grandwalker.ts` | 47 | `referencedNexuses` | 足す（対応済） | referencedNexuses：ネクサス枚数・色参照に creationStones を含める（Q1391） |
| `shared/rules/grandwalker.ts` | 216 | `selfLv` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/grandwalker.ts` | 249 | `cost` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/grandwalker.ts` | 399 | `grandwalkerCoreTotal` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/grandwalker.ts` | 409 | `out` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/grandwalker.ts` | 419 | `out` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/grandwalker.ts` | 480 | `isGrandwalkerSkillEffect` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/immunityCondition.ts` | 54 | `pool` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/immunityCondition.ts` | 56 | `host` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/keywordState.ts` | 36 | `(top-level)` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/keywordState.ts` | 38 | `hostKindOf` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/keywordState.ts` | 601 | `family` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/kourin.ts` | 909 | `player` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/payResolve.ts` | 878 | `canPayResolveShared` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/rules/payResolve.ts` | 885 | `pool` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/rules/payResolve.ts` | 900 | `pids` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/rules/payResolve.ts` | 1039 | `hosts` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/rules/payResolve.ts` | 1354 | `gws` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/rules/payResolve.ts` | 1526 | `grandwalkers` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/rules/payResolve.ts` | 1529 | `grandwalkers` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/rules/nexusDestroyGrandwalker.ts` | 21 | `gws` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/sagaBrave.ts` | 14 | `isSagaBrave` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `shared/rules/sagaBrave.ts` | 16 | `isGrandwalkerHost` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `shared/rules/sagaBrave.ts` | 22 | `allBraveHosts` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `shared/rules/sagaBrave.ts` | 27 | `isCombinedWithGrandwalker` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `shared/rules/sagaBrave.ts` | 33 | `nonGrandwalkerCombinedBraves` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `shared/rules/summonGate.ts` | 46 | `summonConditionCounterSupported` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/summonGate.ts` | 60 | `filter` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/summonGate.ts` | 61 | `filter` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/summonGate.ts` | 472 | `isGrandwalker` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/targetCandidates.ts` | 8 | `(top-level)` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/targetCandidates.ts` | 315 | `extra` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/tenshin.ts` | 2 | `(top-level)` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/tenshin.ts` | 22 | `CombatantField` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/tenshin.ts` | 31 | `tenshinBattlers` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/tenshin.ts` | 32 | `tenshinBattlers` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/tenshin.ts` | 37 | `countedSpirits` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/tenshin.ts` | 62 | `fromTenshin` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `shared/rules/triggerSuppression.ts` | 41 | `level` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/waiting.ts` | 100 | `anyWaiting` | 足す（対応済） | anyWaiting：引数の field 型に creationStones を追加 |
| `shared/rules/constraints.ts` | 172 | `isGrandwalker` | 足す（対応済） | activeConstraints：isCreationStone を判定しスピリット向け constraintGrant から除外 |
| `shared/rules/constraints.ts` | 1213 | `c` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/bp.ts` | 333 | `opp` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/bp.ts` | 334 | `opp` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/bp.ts` | 335 | `opp` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/bp.ts` | 543 | `filter` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/bp.ts` | 545 | `host` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/rules/bp.ts` | 950 | `byRule` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `shared/board.ts` | 52 | `BoardPlayer` | 足す（対応済） | BoardPlayer.field：creationStones: CardInstance[] を追加 |
| `shared/cost.ts` | 689 | `costModAddConditionMet` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/cost.ts` | 693 | `host` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/cost.ts` | 721 | `costModSetConditionMet` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `shared/cost.ts` | 722 | `costModSetConditionMet` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `server/src/ai/smartFilter.ts` | 436 | `hosts` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/ai/smartFilter.ts` | 472 | `units` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/index.ts` | 371 | `p` | 足す（対応済） | buildGameAttachment：盤面ダンプに creationStones を含める |
| `server/src/logic/GameEngine.ts` | 876 | `gw` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/GameEngine.ts` | 894 | `gw` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/GameState.ts` | 245 | `hand` | 足す（対応済） | createPlayer：field.creationStones を空配列で初期化 |
| `server/src/logic/GameState.ts` | 1117 | `attackOwnSideReturn` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/GameState.ts` | 1533 | `fieldView` | 足す（対応済） | fieldView：PlayerView.field に creationStones を載せる |
| `server/src/logic/PhaseManager.ts` | 1302 | `resetPerTurnPlayerState` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/RuleValidator.ts` | 648 | `gwIds` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/RuleValidator.ts` | 1247 | `isGwHost` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/braveActions.ts` | 1102 | `sourceHosts` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `server/src/logic/actions/placeCores.ts` | 679 | `wanted` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/placeCores.ts` | 687 | `spirits` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/placeCores.ts` | 717 | `chosen` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/removeCores.ts` | 519 | `gwTo` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/removeCores.ts` | 859 | `gwTo` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/removeCores.ts` | 933 | `inst` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/removeCores.ts` | 1312 | `gw` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/pay.ts` | 145 | `CHECKERS` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `server/src/logic/actions/pay.ts` | 266 | `gw` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `server/src/logic/actions/pay.ts` | 271 | `gw` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `server/src/logic/actions/pay.ts` | 612 | `gws` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `server/src/logic/actions/reduceCoresToTotal.ts` | 25 | `total` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/reduceCoresToTotal.ts` | 69 | `normal` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/reduceCoresToTotal.ts` | 111 | `fieldIds` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/bounce.ts` | 264 | `kinds` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/exhaustRefresh.ts` | 567 | `gwCandidates` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/exhaustRefresh.ts` | 812 | `isGrandwalker` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/exhaustRefresh.ts` | 859 | `gw` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/negateOneSymbol.ts` | 44 | `pool` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/keepAndReturnRest.ts` | 81 | `grandwalkerList` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/actions/keepAndReturnRest.ts` | 328 | `returnGrandwalkers` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/braveConditionGate.ts` | 43 | `isGrandwalker` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `server/src/logic/braveTargetGate.ts` | 43 | `seen` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `server/src/logic/choice.ts` | 964 | `fieldCap` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/debugBoard.ts` | 53 | `DebugPlayerBoard` | 足す（対応済） | DebugPlayerBoard：デバッグ盤面指定に creationStones を追加 |
| `server/src/logic/debugBoard.ts` | 138 | `err` | 足す（対応済） | validateDebugBoard：creationStones の cardId を検証 |
| `server/src/logic/debugBoard.ts` | 139 | `err` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `server/src/logic/debugBoard.ts` | 142 | `err` | 足す（対応済） | validateDebugBoard：置き場一致チェックの配列に creationStones を追加 |
| `server/src/logic/debugBoard.ts` | 208 | `valid` | 足す（対応済） | applyDebugBoard：creationStones インスタンス生成 |
| `server/src/logic/debugBoard.ts` | 226 | `inst` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/debugBoard.ts` | 227 | `inst` | そのまま（創界神専用） | 創界神ネクサス専用の神話ブレイヴ合体処理（創界石は合体対象外・Q1374） |
| `server/src/logic/effectCounters.ts` | 203 | `f` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/effectCounters.ts` | 204 | `found` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/fieldEventCondition.ts` | 80 | `total` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/fieldEventCondition.ts` | 82 | `host` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/fieldEventTriggers.ts` | 1196 | `colorTypeSource` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/flip.ts` | 27 | `f` | 足す（対応済） | findFieldZone：裏返し対象探索に creationStones を含める |
| `server/src/logic/flip.ts` | 145 | `toZone` | 足す（対応済） | turnToBack：裏面の置き場判定に creationStone を追加 |
| `server/src/logic/flip.ts` | 168 | `sim` | 足す（対応済） | previewFlip：転醒プレビューの対象探索に creationStones を含める |
| `server/src/logic/gameRestart.ts` | 45 | `all` | 足す（対応済） | restartGame：再戦時に field.creationStones を初期化 |
| `server/src/logic/grandwalker/refreshEvents.ts` | 8 | `isGrandwalkerInst` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/skill.ts` | 339 | `gw` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/skill.ts` | 342 | `gw` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/skill.ts` | 421 | `gw` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/tenshin.ts` | 2 | `(top-level)` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `server/src/logic/grandwalker/tenshin.ts` | 11 | `tenshinHandler` | そのまま（創界神専用） | 創界神ネクサス専用の【転神】処理（創界石は【転神】しない・Q1374） |
| `server/src/logic/grandwalker/useTenshin.ts` | 49 | `gw` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/cores.ts` | 614 | `pool` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/cores.ts` | 1015 | `idx` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/cores.ts` | 1017 | `idx` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/cores.ts` | 1118 | `candidates` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/cores.ts` | 1210 | `byName` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 46 | `gwOwner` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 120 | `out` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 135 | `out` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 149 | `oracleSelfDeployItems` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 152 | `self` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 156 | `self` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 218 | `oracleArrivalHandler` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 253 | `player` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 256 | `name` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/grandwalker/oracle.ts` | 326 | `isOwnOracleTarget` | そのまま（創界神専用） | 創界神ネクサス専用の《神託》／【神技】／コア操作（Q1374） |
| `server/src/logic/handFreeSummon.ts` | 539 | `inst` | 足す（対応済） | eventSpiritStillOnField：場の存在確認に creationStones を含める |
| `server/src/logic/kagemusha.ts` | 412 | `card` | 足す（対応済） | canUseKagemushaOnSource：創界神・創界石どちらも対象外（Q17293）。nexusKindRules().zone !== 'nexuses' に統一 |
| `server/src/logic/kagemusha.ts` | 426 | `srcCard` | 足す（対応済） | canUseKagemushaOnSource：同上（場の発生源側） |
| `server/src/logic/keywords/burst.ts` | 1771 | `player` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/magic/negate.ts` | 101 | `magicNegateGrandwalkerCandidates` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/magic/negate.ts` | 126 | `player` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/magic/resolve.ts` | 187 | `host` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/maintainCoreFrom.ts` | 15 | `player` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `server/src/logic/maintainCoreFrom.ts` | 84 | `gws` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `server/src/logic/maintainCoreFrom.ts` | 122 | `gw` | そのまま（創界神専用） | 創界神ネクサス上のコアを使う専用支払い・軽減（創界石のコアは使用不可・Q1374/Q1382） |
| `server/src/logic/state/fieldZoneCheck.ts` | 8 | `fieldZoneOf` | 足す（対応済） | fieldZoneOf：戻り値型に creationStones を追加 |
| `server/src/logic/state/fieldZoneCheck.ts` | 11 | `card` | 足す（対応済） | fieldZoneOf：nexusKind === 'creationStone' なら creationStones を返す |
| `server/src/logic/state/fieldZoneCheck.ts` | 18 | `card` | 足す（対応済） | checkFieldZones：置き場整合チェック対象に creationStones を追加 |
| `server/src/logic/state/continuousConditions.ts` | 2 | `(top-level)` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuousConditions.ts` | 45 | `pick` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuousConditions.ts` | 86 | `n` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuousConditions.ts` | 87 | `n` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuousConditions.ts` | 142 | `filter` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuousConditions.ts` | 143 | `filter` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/playerRuleContinuous.ts` | 47 | `zone` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuous.ts` | 934 | `isOpp` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuous.ts` | 1122 | `targets` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuous.ts` | 1307 | `oppPid` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuous.ts` | 1321 | `oppPid` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/state/continuous.ts` | 1836 | `hit` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/summonPrelude.ts` | 451 | `gw` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/summonGate.ts` | 463 | `isGrandwalker` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/tegamotoLifeGuard.ts` | 148 | `canPayDomainCores` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/summon.ts` | 87 | `deployWithSummonBatch` | 足す（対応済） | deployWithSummonBatch：創界石の同時配置もバッチ終了まで遅らせる（Q1393） |
| `server/src/logic/summon.ts` | 133 | `ownerPid` | 足す（対応済） | flushSummonBatch：配置存在確認に creationStones を含める |
| `server/src/logic/triggeredCondition.ts` | 106 | `pool` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/logic/triggeredCondition.ts` | 107 | `pool` | そのまま（創界神専用） | 「創界神ネクサス」を明示的に数える／対象にする処理（Q1374：創界石は含めない） |
| `server/src/types/auraCondition.ts` | 68 | `AuraCondition` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectCounter.ts` | 70 | `EffectCounter` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefSymbol.ts` | 35 | `EffectDefSymbol` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefSymbol.ts` | 55 | `EffectDefSymbol` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/cardInstance.ts` | 282 | `CardInstance` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefMagic.ts` | 139 | `EffectDefMagic` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefTrigger.ts` | 120 | `EffectDefTrigger` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefTrigger.ts` | 204 | `EffectDefTrigger` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefTrigger.ts` | 433 | `EffectDefTrigger` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefContinuous.ts` | 494 | `EffectDefContinuous` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefContinuous.ts` | 820 | `EffectDefContinuous` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefContinuous.ts` | 957 | `EffectDefContinuous` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefContinuous.ts` | 1029 | `EffectDefContinuous` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefContinuous.ts` | 1703 | `EffectDefContinuous` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefCost.ts` | 288 | `EffectDefCost` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDefCost.ts` | 315 | `EffectDefCost` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/playerState.ts` | 40 | `PlayerState` | 足す（対応済） | PlayerState.field：creationStones: CardInstance[] を追加 |
| `server/src/types/auraCounter.ts` | 71 | `AuraCounter` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDef.ts` | 52 | `FlashSummonCondition` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/types/effectDef.ts` | 117 | `EffectDefBase` | そのまま（創界神専用） | 創界神ネクサスを対象／条件にする型定義（Q1374：創界石は創界神に含めない） |
| `server/src/type.ts` | 663 | `PlayerView` | 足す（対応済） | PlayerView.field：creationStones: CardInstance[] を追加 |
| `public/src/ui/coreSpreadDock.ts` | 76 | `gi` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/coreSpreadDock.ts` | 78 | `gw` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/grandwalkerCard.ts` | 10 | `(top-level)` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/grandwalkerCard.ts` | 17 | `moved` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/grandwalkerCard.ts` | 24 | `nexusRow` | 足す（対応済） | nexusRow：創界石も創界神と同じ列に出た順で並べる（TENSEI_LATTER.md §6） |
| `public/src/ui/grandwalkerCard.ts` | 25 | `rest` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/oracleMode.ts` | 52 | `syncOracleMode` | 足す（対応済） | syncOracleMode：創界石があるときも自動／毎回聞くトグルを表示（TENSEI_LATTER.md §1） |
| `public/src/ui/payStages.ts` | 74 | `tc` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/payStages.ts` | 78 | `caps` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/payStages.ts` | 134 | `isGw` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/payStages.ts` | 163 | `placeHere` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/payStages.ts` | 1341 | `gws` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/play.ts` | 1189 | `gwPayCandidate` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/vfx/coreFlow.ts` | 200 | `hit` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/ui/vfx/sync.ts` | 1554 | `grandwalkerIds` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |
| `public/src/renderer.ts` | 1698 | `step` | そのまま（創界神専用） | 創界神ネクサス専用の画面操作／演出（【神技】・《神託》・【転神】） |

合計：211 箇所（対応済 33 箇所／据え置き 178 箇所）。
