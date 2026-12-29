# アタックする側と、同時アタックの設計（BS48-X10・BS49-X08）

材料は [ATTACK_SITES.md](./ATTACK_SITES.md)。3段に分け、段1は挙動を変えない。

## 段1：アタックする側・される側を1つの関数で求める
- `BattleState` に `attackerPid?`・`defenderPid?` を足す。省略したら今までどおり（ターンプレイヤーとその相手）。`blockerPid` と同じ約束
- `shared/rules/battleSides.ts` の `battleSides(board)` が `{ attackerPid, defenderPid }` を返す。`attackerPid`＝アタックしている個体の持ち主、`defenderPid`＝アタックされているプレイヤー
- 表Aの60行は全部これを通す。ブロックする側から `opponentOf(pid)` でアタッカーを引いている所も同じ
- `defenderPid = opponentOf(attackerPid)` と書かない。BS48-X10 では2つが同じプレイヤーになる
- バトルが無いとき（宣言の前）は、今までどおりターンプレイヤーを基準にする
- 効果の「自分のアタックステップ」はターンプレイヤーで見る。アタックする側とは別のもので、ここでは変えない

## 段2：BS48-X10【神技：6】
| 決めること | 決めた内容 | 根拠 |
| :-- | :-- | :-- |
| いつアタックするか | アタックステップ開始時の効果を全部解決した後に1回だけ。複数回使ったら最後に指定した1枚 | Q22977 |
| 開始時を過ぎて発揮したとき | 「効果を発揮できず、この効果以外を受けない」だけが働く | Q22980 |
| 誰のアタックか | 持ち主のアタック。`attackerPid`・`defenderPid` とも持ち主 | Q22978・Q22983・Q22984 |
| フラッシュの開始 | アタックされているプレイヤーから | Q22979 |
| 破壊・ライフ減少の帰属 | 持ち主自身。「相手によって」は働かない | Q22982・Q22983 |
| アタックできないとき | アタックもデッキの下に戻すこともしない（「そのバトル終了時」が来ない） | 効果文 |
- 部品：期間効果の内容 `attackOwnSide`（段2で足す）。指定した個体に付け、開始時の処理が終わった所でエンジンが読んで `doAttack` を呼ぶ。耐性・効果の停止・バトル終了時に戻すのは既存の内容の組み合わせ
- `validateAttack` の「自分のターンではありません」と疲労の確認だけを通す。ほかのアタックできない理由は、普通のアタックと同じに見る

## 段3：BS49-X08【神域】
- `BattleState` に `coAttackerInstanceId?` を足す（【連刃】の `coBlockerInstanceId` と対）。書き換えは `battler.ts` だけ
- **ブロックが決まったら、ブロックされた方を `attackerInstanceId`、もう1枚を `coAttackerInstanceId` に入れる。** BP比較・破壊・バトル終了は今の処理のまま1対1で動き、もう1枚はライフを減らす段だけに加わる
- 「アタックしているか」を見る所（表Bの所属判定）は `isAttacking(board, id)` を通し、2枚とも含める。対象に取る所は1枚を選び、「すべて」だけ2枚とも（Q23010）
- 「アタックしたとき」のほかのカードの効果は1回（Q27668）、代価も1回分（Q23003）
- 2枚ともブロックされなければ、ターンプレイヤーが選んだ順にライフを減らし、バーストは両方の後（Q23001・Q23006）
- 同時アタックの成立後は、条件や発生源が消えてもそのまま（Q23004・Q23005）。もう1枚は「ブロックされない効果を持つ」とは扱わない（Q23012）
- 宣言は操作に2枚目の `instanceId` を付けて送る。画面は、1枚目を選んだ後にもう1枚を足せるときだけ聞く

### `attackerInstanceId` 読み取り箇所の3分類（段3 監査表）

| 分類 | 扱い | 該当ファイル・箇所 |
| :-- | :-- | :-- |
| **1. アタックしているか（所属判定）** | 共有関数 `isAttacking(board, id)` / `attackingIds(board)`（`shared/rules/battleSides.ts`）に統一し、2枚とも該当させる | `shared/cost.ts`（`whileAttacking`・`selfIsAttacking`・`heading:"attack"`・`isSelfInBattle`）、`shared/handBurstEffect.ts`、`shared/magicCondition.ts`、`shared/summon.ts`、`shared/rules/activatedCondition.ts`、`shared/rules/activation.ts`（`isFlashLockedFor`）、`shared/rules/bp.ts`、`shared/rules/constraints.ts`、`shared/rules/coreGate.ts`（L143）、`shared/rules/handCardTax.ts`、`shared/rules/keywordState.ts`、`shared/rules/kourin.ts`、`shared/rules/nexusCount.ts`、`shared/rules/pierceGrant.ts`、`shared/rules/resistance.ts`、`shared/rules/targetFilter.ts`（`attacking`・`inBattle`）、`shared/rules/triggerSuppression.ts`、`server/src/logic/GameState.ts`（`clearBattle`）、`PhaseManager.ts`、`brave.ts`、`actions/bounce.ts`、`actions/braveActions.ts`、`actions/forcedBlock.ts`、`actions/gainTegamotoImajinSide.ts`、`actions/pay.ts`、`actions/pendingHostUTrigger.ts`、`actions/soulDriveAltPay.ts`、`actions/timedEffect.ts`（L172・1001・1041）、`deckMillBonus.ts`、`effectCounters.ts`（`ownAttackerBp`）、`effectTax.ts`、`fieldEventCondition.ts`、`fieldEventTriggers.ts`（`duringSelfAttack`・`subjectNotInBattle`）、`keywords/accel.ts`、`keywords/bunsan.ts`、`keywords/burst.ts`、`keywords/kourin.ts`、`keywords/kourinAdd.ts`、`lifeCores.ts`、`magic/negate.ts`、`magic/resolve.ts`、`magic/targetRequirement.ts`、`removal.ts`（`isInCurrentBattle`・`wasAttacker`）、`state/continuous.ts`（L101・432・1429・1565・1786）、`targeting.ts`、`triggeredCondition.ts`（`selfWasAttacker`）、`triggers.ts`、`uTrigger.ts` |
| **2. ブロックされた個体・BP比べの相手** | `attackerInstanceId` のまま（ブロック成立時にブロックされた方を `attackerInstanceId` へ入れ替えるため、1対1のBP比較・破壊・ブロック代価がそのまま動く） | `server/src/logic/GameEngine.ts`（`doBlock` のブロック代価・連刃・ブロック通知）、`RuleValidator.ts`（`validateBlock` のブロック成立後・`blockPayCost`・`mustBlock`）、`battleResolve.ts`（BP比較・破壊・`onBattleLose`・`onBattleDestroy`）、`battleOutcomeTriggers.ts`、`blockDeclared.ts`、`blockDiscardToll.ts`、`blockHeavyExhaustToll.ts`、`blockSpiritCoreMoveToll.ts`、`blockSpiritCoreToll.ts`、`choice.ts`（ブロック代価の選択）、`coreRemoval.ts`（`coreFloorBlockingKeywordFor`）、`destroyGate.ts`（`designatedBlockerOnly`）、`effectCounters.ts`（`attackerCost`・`battlingOpponent*`、`coAttacker` は相手無しで 0）、`fieldEventTriggers.ts`（`directedByEffectId`・`subjectBlockingSelf`）、`forcedBlock.ts`、`ifCond.ts`（`blockedAttacker`・`selfBlocked`）、`removal.ts`（`loserRole`・`winnerSurvives`）、`state/continuous.ts`（`blockingSelfOnly`・`opponentBlockersOfOwnKeyword`）、`triggeredCondition.ts`（`battleOpponentMatches`、`coAttacker` は相手無しで false）、`shared/rules/coreGate.ts`（L83 ブロック中の相手）、`shared/rules/targetFilter.ts`（L346 バトル相手）、`public/src/*`（画面は段3のサーバー実装後に別対応） |
| **3. アタックしているスピリットを対象にする** | 候補に2枚とも出し、単体指定は1枚を選ぶ。「すべて」のときだけ2枚とも（Q23010） | `shared/rules/targetFilter.ts`（`filter.attacking` が `isAttacking` を通るため、単体対象・`all:true` とも自動で2枚を候補化）、`server/src/logic/actions/timedEffect.ts`（`target: "battleAttacker"` L851・1109・1697：2体アタック中かつ対話モードでは1枚を選択させる） |

### アタック回数の数え方（`attacksThisTurn`）

| 箇所 | 数え方（2枚同時アタック時） | 根拠 |
| :-- | :-- | :-- |
| `GameEngine.ts:doAttack` の `state.attacksThisTurn += 1` | **1回ぶん**（同時アタックは1回のバトル・1回のアタック宣言として扱う。Q22997・Q23003・Q27668） | ターンの最初のアタック判定（`firstAttackOfTurn` / `firstBattleOfTurn` / `firstAttackOnly`）・「アタック回数N回以上」（`ownAttacksAtLeast` / `attacksThisTurnAtLeast` / `ownAttacksThisTurn`）はすべて `state.attacksThisTurn` を読むため、1回ぶんとして整合する。なお個体単位の `attackedThisTurn`（このターンにアタックしたか）は2枚とも `true` にする |

