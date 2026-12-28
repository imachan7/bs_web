# 【転神】1段目：`attackerInstanceId` / `blockerInstanceId` 参照箇所一覧

対象：`server/src/logic`・`server/src/ai`・`shared`・`public/src` で `attackerInstanceId` または `blockerInstanceId` を参照している全 81 ファイル（型定義のみの `server/src/types/*` 6 ファイルは除く）。

分類の基準：
- **戦う**：アタック・ブロック宣言、追加コスト、BP比べ、ライフ減少、バトル終了、再開フレーム、AI の手・評価、画面のバトル表示・演出。1段目で `shared/rules/tenshin.ts`（`findCombatant` / `combatants`）へ切り替えた（ID 比較のみで個体を引かない箇所はそのまま通る）。
- **数える**：アタック中・ブロック中・バトル中の条件判定、枚数・シンボル・コスト集計、バトル相手を参照する条件（2段目で【転神】の扱いを決める）。
- **対象にする**：スピリット/アルティメットを対象とする効果・破壊・バウンス・疲労・BP変化・【呪撃】・【突進】等。Q1173・Q1187・Q1191 により【転神】中の創界神ネクサスには当たらないのが正しいため、引けないままでよい。

| ファイル | 関数・箇所 | 分類 | この段で直したか |
|---|---|---|---|
| `server/src/logic/GameEngine.ts` | `endBattleIfAttackerLeftField`, `doAttack`, `doBlock`, `payBlockDestroyTolls`, `continueBlockDeclaration`, `finishBlockDeclaration` | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/GameState.ts` | `recollectDeferredBattleTriggers` (`participants`) / `clearBattle` (`until:"battle"` 解除) | 戦う | 直した（`findCombatant` 化・印の解除） |
| `server/src/logic/PhaseManager.ts` | `refreshLevelAsOverrides` 周辺（`attackerInstanceId` 一致判定） | 数える | 不要（ID 比較のみ） |
| `server/src/logic/RuleValidator.ts` | `validateAttack`, `validateBlock`, `hasLegalBlocker`, `blockDuty`, `renjinActive`, `renjinObligation`, `blockerDesignateCandidates` | 戦う | 直した（`findCombatant` / `combatants` 化。`hasLegalBlocker` の防御側は Q1469 のため `battlers` のまま） |
| `server/src/logic/RuleValidator.ts` | `blockerDesignateOffer` | 対象にする | 不要（スピリット対象・真激突/連刃） |
| `server/src/logic/actions/battleFlow.ts` | `endBattle` / `swapBattle` / `renjin` / `tosshin` | 対象にする | 不要（スピリット対象・ID 比較のみ） |
| `server/src/logic/actions/bounce.ts` | `bounce` バトル中除外（`battlingIds`） | 対象にする | 不要（スピリット対象・ID 比較のみ） |
| `server/src/logic/actions/braveActions.ts` | バトル中ブレイヴ関連（ID 配列） | 対象にする | 不要（スピリット対象・ID 比較のみ） |
| `server/src/logic/actions/destroy.ts` | ブロッカー破壊（`blockerId`） | 対象にする | 不要（スピリット対象） |
| `server/src/logic/actions/forcedBlock.ts` | 強制ブロック候補（`attackerInstanceId` 除外） | 対象にする | 不要（スピリット対象・ID 比較のみ） |
| `server/src/logic/actions/gainTegamotoImajinSide.ts` | アタック時効果抑止判定 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/actions/pay.ts` | `treatAsUnblocked` / `renjin` / `tosshin` 解決可否 | 数える | 不要（ID 比較・null 判定のみ） |
| `server/src/logic/actions/pendingHostUTrigger.ts` | Uトリガー保留ホスト判定 | 数える | 不要（アルティメット専用） |
| `server/src/logic/actions/soulDriveAltPay.ts` | 【ソウルドライブ】代替コスト判定 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/actions/timedEffect.ts` | バトル中対象への期間効果付与 | 対象にする | 不要（スピリット対象・Q1173/Q8052） |
| `server/src/logic/attackDeclared.ts` | `resolveAttackTriggers` | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/battleOutcomeTriggers.ts` | `collectRenjinDestroyedTriggers` / `fireBattleOpponentLeft` | 数える | 不要（ID 比較・連刃はスピリット専用） |
| `server/src/logic/battleResolve.ts` | `resolveLifeDamage`, `applyAttackLifeDamageInternalHandler`, `applyAttackLifeDamageGuardInternalHandler`, `settleLifeDamageReplace`, `runLifeDamageStep`, `resolveDirectedBlock`, `battlersOf`, `resolveBattle`, `runBattleStep` (case 1 BP比べ・case 9/10), `endBattleNow` | 戦う | 直した（`findCombatant` 化・BP比べの創界神保護/創界神どうし破壊を実装。case 6/7 【呪撃】はスピリット対象のためそのまま） |
| `server/src/logic/battler.ts` | `battleRoleOf`, `setBattler`, `clearAttacker`, `clearBlockers` | 戦う | 不要（ID の読み書きのみ） |
| `server/src/logic/blockDeclared.ts` | `resolveBlockDeclared` (`attacker`) | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/blockDiscardToll.ts` | `collectBlockDiscardTolls` | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/blockHeavyExhaustToll.ts` | `payBlockHeavyExhaustTolls` | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/blockSpiritCoreMoveToll.ts` | `payBlockSpiritCoreMoveTolls` | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/blockSpiritCoreToll.ts` | `payBlockSpiritCoreTolls` | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/bounce.ts` | バウンス時のバトル相手離脱判定 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/brave.ts` | 合体解除時のバトル中判定 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/choice.ts` | `blockExhaustPick`, `attackEffectsToll`, `attackDeclared` 再開 | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/coreRemoval.ts` | ブロック中のコア除去上限（`attacker` 参照） | 対象にする | 不要（スピリット対象） |
| `server/src/logic/deckMillBonus.ts` | `whileSelfAttacking` 条件 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/destroyGate.ts` | ブロッカー破壊耐性判定 | 対象にする | 不要（ID 比較のみ） |
| `server/src/logic/destroyWhileBlocking.ts` | ブロック中破壊誘発 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/effectCounters.ts` | バトル相手参照カウンター | 数える | 2段目で対応（現状はスピリット参照で0返し） |
| `server/src/logic/effectTax.ts` | アタック中課税条件 | 数える | 2段目で対応（ID 比較のみ） |
| `server/src/logic/fieldEventCondition.ts` | バトル中・アタック中条件 | 数える | 2段目で対応（ID 比較のみ） |
| `server/src/logic/fieldEventTriggers.ts` | アタック中・バトル外条件 | 数える | 2段目で対応（ID 比較のみ） |
| `server/src/logic/forcedBlock.ts` | `resolveForcedBlock` | 戦う | 直した（`findCombatant` 化） |
| `server/src/logic/handFreeSummon.ts` | アタッカー手札戻しコスト等 | 対象にする | 不要（スピリット対象） |
| `server/src/logic/ifCond.ts` | ブロック相手・ブロック済み条件 | 数える | 2段目で対応（スピリット対象は null 返し） |
| `server/src/logic/keywords/accel.ts` | `whileSelfAttacking` 判定 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/keywords/bunsan.ts` | 【分散】バトル参加個体 | 対象にする | 不要（スピリット対象） |
| `server/src/logic/keywords/burst.ts` | バースト条件（バトル中・アタッカー参照） | 数える | 2段目で対応（引けなくても安全にスキップ） |
| `server/src/logic/keywords/kourin.ts` | `whileSelfAttacking` 判定 | 数える | 不要（《煌臨》不可・Q1177） |
| `server/src/logic/keywords/kourinAdd.ts` | 煌臨元離脱時のバトル解除 | 戦う | 不要（ID 比較のみ） |
| `server/src/logic/keywords/tosshin.ts` | 【突進】連鎖ブロック | 対象にする | 不要（スピリット対象） |
| `server/src/logic/lifeCores.ts` | ライフコア行き先（アタッカー参照） | 数える | 2段目で対応（引けなくても通常処理） |
| `server/src/logic/magic/negate.ts` | マジック無効化（`selfAttacking` 等） | 数える | 不要（ID 比較のみ） |
| `server/src/logic/magic/resolve.ts` | マジック解決時のアタッカー参照 | 対象にする | 不要（スピリット対象） |
| `server/src/logic/magic/targetRequirement.ts` | マジック対象要件（アタッカー参照） | 対象にする | 不要（スピリット対象） |
| `server/src/logic/removal.ts` | 破壊時のバトル参加者・敗者ロール判定 | 戦う | 不要（ID 比較のみ） |
| `server/src/logic/state/continuous.ts` | `whileAttacking` / `blockingOnly` / `attackerOnly` / キーワード付与 | 数える | 2段目で対応（スピリット向け継続効果） |
| `server/src/logic/targeting.ts` | バトル中対象フィルタ | 対象にする | 不要（スピリット対象・ID 比較のみ） |
| `server/src/logic/tegamotoLifeGuard.ts` | 手元ライフ防御の再開データ | 戦う | 不要（ID の受け渡しのみ） |
| `server/src/logic/triggeredCondition.ts` | `selfAttacking` / バトル相手 ID | 数える | 2段目で対応（ID 比較のみ） |
| `server/src/logic/triggers.ts` | アタック時効果抑止判定 | 数える | 不要（ID 比較のみ） |
| `server/src/logic/uTrigger.ts` | 合体アタック中 Uトリガー条件 | 数える | 不要（アルティメット専用） |
| `server/src/ai/blockPlan.ts` | `blockPick`（`attacker`, `rest`, `idle`, `bpOf`） | 戦う | 直した（`findCombatant` / `combatants` 化。`bpOf` の `!` 墜落を防止） |
| `server/src/ai/choiceEval.ts` | 選択評価でのアタッカー参照 | 戦う | 不要（`if (atk)` でガード済み） |
| `server/src/ai/damageCalc.ts` | `pickTacticalBlock`（`attacker`, `blockEntries`） | 戦う | 直した（`findCombatant` 化） |
| `server/src/ai/evaluate.ts` | `bonusFlipsBattle`, `scoreMove` (`case "block"`) | 戦う | 直した（`findCombatant` 化） |
| `server/src/ai/legalMoves.ts` | `attackStepMoves`, `blockPaySources`, `blockMoves` | 戦う | 直した（`combatants` / `findCombatant` 化） |
| `server/src/ai/runner.ts` | 盤面ハッシュ生成 | 戦う | 不要（ID 文字列結合のみ） |
| `server/src/ai/smartFilter.ts` | フラッシュ・ブロックの戦術枝刈り | 戦う | 不要（全て null 安全で落ちない） |
| `server/src/ai/strategy.ts` | バトル中の戦略評価 | 戦う | 不要（ID 比較のみ） |
| `shared/block.ts` | `blockDestroyTolls`, `designatedBlockerIds`, `mustBlockDuty` | 戦う | 直した（`findCombatant` 化） |
| `shared/cost.ts` | `whileAttacking` / バトル中コスト軽減 | 数える | 2段目で対応（ID 比較のみ） |
| `shared/handBurstEffect.ts` | 手札バースト効果のアタッカー参照 | 数える | 2段目で対応（引けなくても安全） |
| `shared/magicCondition.ts` | マジック使用条件（バトル中・アタッカー参照） | 数える | 2段目で対応（引けなくても安全） |
| `shared/rules/activatedCondition.ts` | バトル中・アタック中・ブロック中の起動条件 | 数える | 不要（ID 比較のみ） |
| `shared/rules/activation.ts` | 起動能力のアタッカー参照 | 数える | 2段目で対応（引けなくても安全） |
| `shared/rules/bp.ts` | バトル中 BP オーラ・相手参照 | 数える | 2段目で対応（スピリット対象 BP+ は Q8052 で当たらない） |
| `shared/rules/constraints.ts` | ブロック不可・アタック中制約・ブロック前判定 | 数える | 2段目で対応（null 安全） |
| `shared/rules/coreGate.ts` | ブロック中のコア除去制限 | 対象にする | 不要（スピリット対象） |
| `shared/rules/handCardTax.ts` | アタック中課税判定 | 数える | 2段目で対応（ID 比較のみ） |
| `shared/rules/keywordState.ts` | アタック中キーワード状態 | 数える | 2段目で対応（引けなくても安全） |
| `shared/rules/kourin.ts` | `whileAttacking` 煌臨コスト置換 | 数える | 不要（《煌臨》不可・Q1177） |
| `shared/rules/level.ts` | コメント記載のみ（`colorlessWhenAttacking`） | 数える | 不要（コメントのみ） |
| `shared/rules/nexusCount.ts` | アタッカー参照によるネクサス数え上げ | 数える | 2段目で対応（引けなくても安全） |
| `shared/rules/resistance.ts` | バトル中耐性（`inBattle`） | 対象にする | 不要（ID 比較のみ） |
| `shared/rules/targetFilter.ts` | `attackingOnly` / `notAttacking` / `inBattle` / `notInBattle` | 対象にする | 不要（ID 比較のみ） |
| `shared/rules/tenshin.ts` | `findCombatant`（コメント記載） | 戦う | 1段目で新設 |
| `shared/rules/triggerSuppression.ts` | アタック時効果抑止判定 | 数える | 不要（ID 比較のみ） |
| `shared/summon.ts` | バトル中入れ替え召喚判定 | 対象にする | 不要（ID 比較のみ） |
| `public/src/main.ts` | 指定アタック送信 | 戦う | 不要（ID の受け渡しのみ） |
| `public/src/renderer.ts` | `directedAttack`, ライフ受けボタン可否, バトル強調 | 戦う | 不要（ID の受け渡し・null 判定のみ） |
| `public/src/ui/aiPacing.ts` | AI テンポ制御（アタック・ブロック変化検出） | 戦う | 不要（ID 比較のみ） |
| `public/src/ui/fieldCard.ts` | `renderFieldCard` (`attacker`, `directedAttack`) | 戦う | 直した（`findCombatant` 化） |
| `public/src/ui/infoPanels.ts` | `blockObligationReason`, `renderBattle` | 戦う | 直した（`findCombatant` 化） |
| `public/src/ui/play.ts` | ブロック確認・ブロック宣言・アタック宣言 | 戦う | 直した（`findCombatant` 化） |
| `public/src/ui/spectate.ts` | 観戦バトル表示文言 | 戦う | 不要（null 判定のみ） |
| `public/src/ui/vfx/battle.ts` | `playAttackDeclaration`, `playBlockClash` | 戦う | 直した（`findCombatant` 化） |
| `public/src/ui/vfx/sync.ts` | アタック宣言 VFX 検出（`atkInst`） | 戦う | 直した（`findCombatant` 化） |
