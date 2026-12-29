# アタックする側・アタックする個体の数の決め打ち箇所一覧

対象ブランチ：`docs/attack-sites`（調査時点の `0a3025424`）
対象範囲：`server/src`（`server/src/ai` を含む）・`shared`・`public/src`・`scripts`（`scripts/smoke/` などのテストは除く）
目的：BS48-X10 創界神アプロディーテ【神技：6】と BS49-X08 創界神アレス【神域】の設計材料。**一覧のみで、設計案・新しい型の提案は書かない。**

## 1. 一次資料の裁定（原文引用）

### BS48-X10 創界神アプロディーテ（`docs/design/BS48_QA.md`）

- Q22977.このネクサスが2枚以上あるとき、それぞれの【神技】を発揮できるの？
  > はい、発揮できます。ただし、「さらに」の効果で、アタックできデッキの下に戻るのは、最後に指定された相手のスピリット/アルティメット1体のみです。
- Q22978.自分のこのネクサスの効果で相手のスピリット/アルティメットが相手にアタックしたとき、自分はバースト条件が「相手のスピリット/アルティメットのアタック後」のバーストを発動できる？
  > はい、発動できます。
- Q22979.このネクサスの効果で相手のスピリット/アルティメットが相手にアタックしたとき、フラッシュタイミングはどのように行うの？
  > アタックされている相手のプレイヤーからフラッシュタイミングを行い、通常通りお互いにフラッシュがなくなるまでフラッシュタイミングが続きます。
- Q22980.このネクサスの【神技：6】を、「BS44-CP01 世界幼竜グラン・ロロ・ドラゴン」の【界放：1】で発揮できるの？
  > はい、発揮できます。ただし、「さらに」以降の効果はすでにタイミングが過ぎているので発揮しません。
- Q22981.相手のこのネクサスの【神技：6】で、アタックしている自分のスピリット/アルティメットのコアは、フラッシュタイミングで自分がマジックカードのコストの支払いに使えるの？
  > はい、使えます。それによって消滅した場合、自分が自分のスピリットを消滅したことになります。
- Q22982.相手のこのネクサスの【神技：6】で、アタックしている自分のスピリットを、同じBPの自分のスピリットでブロックした。BPを比べ、どちらのスピリットも破壊されたとき、『相手によるこのスピリットの破壊時』や「相手によって自分のスピリットが破壊されたとき」などの効果は発揮できるの？
  > いいえ、発揮できません。自分が自分のスピリットで自分のスピリットを破壊したことになります。
- Q22983.相手のこのネクサスの【神技：6】で、アタックしている自分のスピリットをブロックせずに、アタックによって自分のライフが減ったとき、自分は、「相手によって自分のライフが減ったとき」などの効果は発揮できるの？
  > いいえ、発揮できません。自分が自分のスピリットのアタックで自分のライフを減らしたことになります。
- Q22984.相手がこのネクサスの【神技：6】で、自分のスピリットでアタックしただけで、相手のスピリットがアタックしなかったとき、自分の「BS47-CP04 魁の覇王ミブロック・ブレイヴァー」の「相手がアタックしていなかったとき」の効果は発揮するの？
  > はい、発揮します。相手のスピリット/アルティメットがアタックしていないので、相手がアタックしたことにはなりません。

### BS49-X08 創界神アレス（`docs/design/BS49_QA.md`）

- Q22997.このネクサスの【神域】の同時に解決ってどういうこと？
  > 対象の自分のスピリット2体でアタックしたとき、1体でアタックしたときと同様に、①アタック宣言から⑦バトル終了までの1つのバトルの流れで、2体のアタックを同時に処理します。
- Q22998.このネクサスの【神域】の効果で同時にアタックしたとき、その２体がアタック時効果を持っていた。このときアタック時効果の解決はターンプレイヤーが選んでいいの？
  > はい、アタック時効果の解決順はターンプレイヤーが選びます。
- Q22999.このネクサスの【神域】の効果で同時にアタックしたとき、1体のスピリットが「指定してアタックできる」効果で指定アタックしたら、ブロック前のフラッシュタイミングはどうなるの？
  > ①アタック宣言で発動したバーストまですべて解決した時点で指定アタックが成立していたら、ブロック前の②フラッシュタイミングは飛ばされて、③ブロック宣言で指定したスピリットがブロックしたことになります。
- Q23000.このネクサスの【神域】の効果で同時にアタックしたとき、その２体とも「指定してアタックできる」効果を持っていたら、2体とも指定アタックできるの？
  > いいえ、1体はブロックされないので、2体とも指定アタックはできません。
- Q23001.このネクサスの【神域】の効果で同時にアタックしたとき、2体ともブロックされなかったらどうなるの？
  > ブロック後の④フラッシュタイミングは存在せず、⑤バトル解決で2体それぞれのスピリットのシンボルの数だけ相手のライフを減らします。どちらのスピリットのシンボルの数から減らすかはターンプレイヤーが選びます。そして、⑦バトル終了になります。
- Q23002.このネクサスの【神域】の効果で同時にアタックしたとき、1体のスピリットがブロックされたらどうなるの？
  > ブロック後の④フラッシュタイミングのあと、⑤バトル解決でブロックされたスピリットはBPを比べ、ブロックされなかったスピリットのシンボル分のライフを減らします。⑥スピリット/アルティメットの破壊で、BPが低いほうのスピリット/アルティメットが破壊され、⑦バトル終了になります。
- Q23003.このネクサスの【神域】が発揮していて、相手の「BS49-085 荒波霊刃アラナミ」の【神域】を発揮しているとき、2体で同時にアタックするときはリザーブのコア2個をトラッシュに置かなければいけないの？
  > いいえ、違います。同時にアタックするので、リザーブのコア1個をトラッシュに置けばアタックできます。
- Q23004.このネクサスの【神域】の効果で同時にアタックしたとき、ブロック前に、スピリット1体が《煌臨》や入れ替わる効果で、系統：「殻人」を持たなくなったり、シンボルが3つ以上になったら、2体でのアタックはできなくなって、どちらかはアタックしていないことになるの？
  > いいえ、違います。2体同時にアタックしたら、その後で条件を満たさなくなっても、そのアタックは成立しているので、2体でアタックしたままです。
- Q23005.このネクサスの【神域】の効果で同時にアタックしたとき、ブロック前に、このネクサスが破壊されたり、【神技】を使ってLv1になった場合、相手は2体ともブロックできるの？
  > いいえ、1体しかブロックできません。2体で同時にアタックした時点で、そのバトルでは1体しかブロックできないというルールに変更されています。
- Q23006.このネクサスの【神域】の効果で同時にアタックしたとき、2体ともブロックされなかった。1体目のシンボル分、ライフを減らしたときに、相手が「自分のライフ減少後」のバーストを発動したら、2体目のシンボル分、ライフを減らす前に、そのバーストを解決するの？
  > いいえ、違います。2体目のシンボル分のライフも減らした後、⑤バトル解決が終わるときに、バーストは解決します。
- Q23007.このネクサスの【神域】の効果で同時にアタックしたとき、自分のスピリット1体がBPの高い相手のスピリットにブロックされた。バトル解決時にもう1体のアタックによってライフを減らしたときに派生する効果で、ブロックされた自分のスピリットのBPがブロックした相手のスピリットより高くなったら、どちらのスピリットが破壊されるの？
  > 相手のスピリットが破壊されます。⑥スピリット/アルティメットの破壊では、⑤バトル解決が終わった時点で、BPが低いほうが破壊されます。もし、バトル解決が終わる前に、BPが高いスピリットがフィールドからいなくなっていたら、BPが低かったスピリットは破壊されません。
- Q23008.このネクサスの【神域】の効果で同時にアタックして、ブロックされなかったスピリットがアタックでライフを減らしたとき、ブロックされた「BS49-10thX02 巨蟹武神キャンサードX」などの『このスピリットのアタック時』で「アタックによって相手のライフを減らしたとき」の効果は発揮するの？
  > いいえ、発揮しません。『このスピリットのアタック時』効果で「アタックによって」と限定された効果は、その効果を持つスピリット自身が条件を満たさなければ発揮しません。「BPを比べ」も同様です。
- Q23009.このネクサスの【神域】の効果で同時にアタックして、ブロックされなかったスピリットがアタックでライフを減らしたとき、ブロックされた「PX15 蜂王フォン・ニード」などの『このスピリットのアタック時』で「相手のライフを減らしたとき」の効果は発揮するの？
  > はい、発揮します。この効果は、「アタックによって」や「BPを比べ」などの条件がなく、1体で通常のアタックをしたとき、「蜂王フォン・ニード」以外の効果で相手のライフを減らしたときにも発揮する効果なので、他のスピリットがアタックによってライフを減らしたときでも発揮します。
- Q23010.このネクサスの【神域】の効果で同時にアタックしたとき、「アタックしているスピリット」を対象にした効果は、アタックしているスピリット2体に発揮するの？
  > いいえ、違います。「アタックしているスピリットすべて」を対象にした効果でなければ、アタックしているスピリットのうちどちらか1体を指定して発揮します。
- Q23011.このネクサスの【神域】の効果で同時にアタックしたとき、相手が「ただちにバトルを終了させる」効果を発揮したら、2体ともバトルが終了するの？
  > はい、同時にバトルしているので、終了します。
- Q23012.このネクサスの【神域】の効果で同時にアタックしたとき、ブロックされなかったスピリットは、「ブロックされない」効果を持つスピリットとして扱って、「BS49-RV013 レッドボイス」で破壊できるの？
  > いいえ、「ブロックされない」効果を持つスピリットとしては扱わないので、破壊できません。
- Q23013.相手にLv2の「BS31-048 巨腕の機巧武者ラカン」がいるとき、BP10000以下の系統：「殻人」を持つスピリット2体で同時にアタックできるの？
  > いいえ、できません。1体はブロックされないので、「巨腕の機巧武者ラカン」のLv2・Lv3効果の対象になるスピリット2体では同時にアタックできません。
- Q27668.このネクサスの【神域】で自分のスピリット2体が同時にアタックしたとき、2体とも○○の条件を満たす、他のカードの「○○のスピリットがアタックしたとき」の効果は、2回発揮するの？
  > いいえ、同時にアタックしているので、1回しか発揮しません。

---

## 2. 表A：アタックしている個体の持ち主をターンプレイヤーと決めている場所

すでにアタックしている個体の持ち主を探して求めている場所（`findSpiritAny` / `findInstanceAnywhere` / `battlerOwnerOf` / 両プレイヤー走査。直さなくてよい）は **6件**：
- `server/src/logic/GameState.ts:695`（`findInstanceAnywhere`）
- `server/src/logic/actions/battleFlow.ts:228`（`findSpiritAny`）
- `server/src/logic/ifCond.ts:109`（`findSpiritAny` を先に試行。フォールバックの `:111` は下表に記載）
- `shared/rules/constraints.ts:1186`（`battlerOwnerOf`）
- `shared/rules/constraints.ts:1476`（`combatants(board.players.p1).some(...) ? "p1" : "p2"`）
- `server/src/logic/GameEngine.ts:313-315`（両プレイヤー探索。ただし `:312` の `attackerPid = state.turnPlayer` は下表に記載）

| ファイル:行 | 関数 | 何をしているか | X10 で正しい答え | 根拠 | 段1 |
| :-- | :-- | :-- | :-- | :-- | :-- |
| `server/src/logic/GameEngine.ts:312, 321` | `endBattleIfAttackerLeftField` | `state.turnPlayer` を `attackerPid` として【光芒】解決に渡す | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1532` | `doBlock` | `opponentOf(pid)` の場からアタッカーを引いてブロックコストを求める | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1536` | `doBlock` | `opponentOf(pid)` の場からアタッカーを引いて `blockFieldCoreTollCount` を求める | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1545-1547` | `doBlock` | `opponentOf(pid)` の場からアタッカーを引いて `blockExhaustSpirit` を判定する | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1574` | `payBlockDestroyTolls` | `opponentOf(pid)` の場からアタッカーを引いて破壊コストを集める | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1603` | `destroyBlockToll` | ブロックコスト破壊の `sourcePid` を `opponentOf(pid)` にする | 個体の持ち主 | Q22982 | 済 |
| `server/src/logic/GameEngine.ts:1635-1636` | `continueBlockDeclaration` | `opponentOf(pid)` の場からアタッカーを引いて【連刃】を記録する | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1653-1655, 1683` | `continueBlockDeclaration` | `attackerPidForCount = opponentOf(pid)` からアタッカーと選択者を決める | 個体の持ち主（選択者は要確認） | 読み | 済 |
| `server/src/logic/GameEngine.ts:1718` | `finishBlockDeclaration` | `forced` 時に `blockerPid = opponentOf(pid)` とする | 個体の持ち主（強制ブロックはアタッカー側） | 読み | 済 |
| `server/src/logic/GameEngine.ts:1729` | `finishBlockDeclaration` | `opponentOf(pid)` の場からアタッカーを引いてライフ支払い確認をする | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1781, 1799` | `finishBlockDeclaration` | `opponentOf(pid)` の場からアタッカーを引いてリザーブ払い等のコストを求める | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameEngine.ts:1836` | `finishBlockDeclaration` | `opponentOf(pid)` の場からアタッカーを引いてブロッカーを疲労させる | 個体の持ち主 | 読み | 済 |
| `server/src/logic/GameState.ts:844-847` | `collectMidBattleDeferred` | `attackerPid = state.turnPlayer`、省略時 `blockerPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1531, 1558` | `validateBlock` | `opponentOf(state.turnPlayer)` で防御側判定・`lifeCostQuery` に `opponentOf(pid)` を渡す | アタックされるプレイヤー／個体の持ち主 | Q22979 | 済 |
| `server/src/logic/RuleValidator.ts:1551, 1592, 1594, 1599, 1601, 1621` | `validateBlock` | `opponentOf(pid)` をアタッカー側として各種ブロックコストを判定する | 個体の持ち主 | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1640-1644` | `validateBlock` | `attackerPid = opponentOf(pid)` の場からアタッカーを引いて `canBlock` 等を判定する | 個体の持ち主 | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1784-1785` | `hasLegalBlocker` | `opponentOf(pid)` をアタッカー側としてブロックコストの有無を判定する | 個体の持ち主 | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1816-1826` | `blockDuty` | `state.turnPlayer` の場からアタッカーを引き【激突】・`mustBlock` を判定する | 個体の持ち主 | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1837` | `renjinActive` | `state.turnPlayer` の場から【連刃】発生源を引く | 個体の持ち主 | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1848-1869` | `renjinObligation` | `opponentOf(pid)` の場からアタッカーを引いて【連刃】義務を判定する | 個体の持ち主 | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1876` | `designatedBlockers` | `designatedBlockerIds` に `opponentOf(pid)` を渡す | 個体の持ち主 | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1922-1924` | `blockerDesignateOffer` | `attackerPid = state.turnPlayer`、`defenderPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/RuleValidator.ts:1959` | `validateTakeLife` | `pid !== opponentOf(state.turnPlayer)` を「防御側ではない」として弾く | アタックされるプレイヤー | Q22979 | 済 |
| `server/src/logic/battleOutcomeTriggers.ts:140-141` | `collectBattleOpponentLeftTriggers` | `attackerPid = state.turnPlayer` の場から発生源を引く | 個体の持ち主 | 読み | 済 |
| `server/src/logic/battleOutcomeTriggers.ts:214-215, 228` | `collectNormalBattleOpponentLeftTriggers` | `attackerPid = state.turnPlayer`、`defenderPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | Q22982 | 済 |
| `server/src/logic/battleResolve.ts:75-80` | `resolveLifeDamage` | `attackerPid = state.turnPlayer`、`defenderPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | Q22983 | 済 |
| `server/src/logic/battleResolve.ts:143, 212, 259, 322, 337, 415, 427, 433, 436, 442` | `settleAttackLifeDamage` / `applyNormalLifeDamage` / `finishNormalLifeDamage` / `applyAttackLifeDamageGuardInternalHandler` / `afterLifeDamage` / `settleLifeDamageReplace` / `runLifeDamageStep` | いずれも `defenderPid = opponentOf(attackerPid)` で防御側を決める | アタックされるプレイヤー（`attackerPid` と別軸で保持） | Q22983 | 済 |
| `server/src/logic/battleResolve.ts:264` | `finishNormalLifeDamage` | `recordLifeLoss` の原因プレイヤーに `attackerPid`（＝`turnPlayer`）を渡す | 個体の持ち主（自傷なら「相手によって」不発） | Q22983 | 済 |
| `server/src/logic/battleResolve.ts:342, 452, 460, 464` | `afterLifeDamage` / `runLifeDamageStep` | 自傷アタックでも `ownLifeDamaged`・`onLifeDealt`・`lifeDamagers` 等を「相手によって」扱いで発火・記録する | `lossCause.pid !== loserPid`／`loserPid !== attackerPid` で区別 | Q22983 | 済 |
| `server/src/logic/battleResolve.ts:548-549, 558, 567-572, 596-599` | `resolveDirectedBlock` | `state.turnPlayer` をアタッカー側、`opponentOf(state.turnPlayer)` を防御側とする | 個体の持ち主／アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/battleResolve.ts:636-638` | `battlersOf` | `attackerPid = state.turnPlayer`、省略時 `blockerPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | Q22982 | 済 |
| `server/src/logic/battleResolve.ts:654` | `resolveBattle` | `defenderPid = opponentOf(state.turnPlayer)` を防御側とする | アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/battleResolve.ts:756` | `compareBattle` | `defenderPid = opponentOf(state.turnPlayer)` を防御側とする | アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/battleResolve.ts:1023, 1026-1027` | `runBattleStep` | `defenderPid = opponentOf(attackerPid)`、`sameSide = blockerPid === attackerPid` とする | アタックされるプレイヤー（X10 では `sameSide === true` になる） | Q22982 | 済 |
| `server/src/logic/battleResolve.ts:1362-1364` | `endBattleNow` | `attackerPid = state.turnPlayer`、`defenderPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/blockDeclared.ts:110-111` | `collectBlockTriggers` | `attackerPid = state.turnPlayer` の場からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/logic/blockDeclared.ts:177` | `resolveBlockDeclared` | `TriggerRecollect.attackerPid` に `state.turnPlayer` を入れる | 個体の持ち主 | 読み | 済 |
| `server/src/logic/blockDeclared.ts:223` | `exhaustDeclaredBlocker` | `attackerPid = opponentOf(defenderPid)` とする | 個体の持ち主 | 読み | 済 |
| `server/src/logic/blockDiscardToll.ts:13` | `collectBlockDiscardTolls` | `opponentOf(pid)` の場からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/logic/blockHeavyExhaustToll.ts:14` | `payBlockHeavyExhaustTolls` | `opponentOf(pid)` の場からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/logic/blockSpiritCoreMoveToll.ts:13-14` | `payBlockSpiritCoreMoveTolls` | `attackerPid = opponentOf(pid)` の場からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/logic/blockSpiritCoreToll.ts:13-14, 40-41` | `payBlockSpiritCoreTolls` / `payBlockSpiritCoreToll` | `attackerPid = opponentOf(pid)` の場からアタッカー・発生源を引く | 個体の持ち主 | 読み | 済 |
| `server/src/logic/choice.ts:529, 533, 537, 544` | `resolvePendingChoice`（`blockExhaustPick`） | `opponentOf(blockerPid)` の場からアタッカーを引いて支払い記録を取る | 個体の持ち主 | 読み | 済 |
| `server/src/logic/fieldEventTriggers.ts:907` | `fireFieldEventTriggers` | `byOpponentOnly` が `eventInfo?.byBattle` だけで真になり自陣相打ちでも発火する | `byOpponentEffect`（`sourcePid !== ownerPid`）で判定 | Q22982 | 済 |
| `server/src/logic/forcedBlock.ts:13-16` | `resolveForcedBlock` | `attackerPid = state.turnPlayer`、`defenderPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/ifCond.ts:111-112` | `ifCondMet`（`blockedAttacker`） | `findSpiritAny` 失敗時のフォールバックで `state.turnPlayer` の場を見る | 個体の持ち主 | 読み | 済 |
| `server/src/logic/keywords/tosshin.ts:157-160, 197-199` | `collectTosshinTriggers` / `tryTosshinChainBlock` | `attackerPid = state.turnPlayer`、`defenderPid = opponentOf(attackerPid)` とする | 個体の持ち主／アタックされるプレイヤー | 読み | 済 |
| `server/src/logic/lifeDamageReplace.ts:58, 133` | `reductionOf` / `startLifeDamageReplace` | `opponentOf(attackerPid)` で防御側ライフを参照する | アタックされるプレイヤー | Q22983 | 済 |
| `server/src/logic/removal.ts:1018, 1020, 1643, 1646` | `fireOwnSpiritDestroyed` / `destroyTargetsBatch` | トラッシュ回収の `byOpponent` が `byBattle` だけで真になり自陣相打ちでも発火する | `byOpponentEffect`（`sourcePid !== ownerPid`）で判定 | Q22982 | 済 |
| `server/src/logic/state/continuous.ts:425-426` | `symbolFixConditionMet`（`ownSpiritNameAttacking`） | `state.turnPlayer !== pid` で弾き、`player.field.spirits` からアタッカーを探す | 個体の持ち主 | 読み | 済 |
| `shared/block.ts:798-799` | `mustBlockDuty` | `attackerPid = defenderPid === "p1" ? "p2" : "p1"` の場からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `shared/rules/constraints.ts:1682, 1693` | `noBurstActivationByEvent` / `noBurstActivationByColor` | `board.turnPlayer === opp` のときだけ `board.players[opp]` からアタッカーを探す | 個体の持ち主 | 読み | 済 |
| `shared/rules/flashOrder.ts:13-26` | `flashFirstPlayer` | `board.turnPlayer` の反対側をフラッシュ開始プレイヤーにする | アタックされるプレイヤー（`ownFlashFirst` 無効時） | Q22979 | 済 |
| `server/src/ai/blockPlan.ts:16-18` | `blockPick` | `view.turnPlayer === me` で防御側を除外し、`other(me)` からアタッカーを引く | アタックされるプレイヤー／個体の持ち主 | 読み | 済 |
| `server/src/ai/choiceEval.ts:157` | `choiceEval` | `view.players[opp]` からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/ai/damageCalc.ts:1036` | `damageCalc` | `theirs`（相手）からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/ai/evaluate.ts:127-129, 248` | `bonusFlipsBattle` / `evaluateMove` | `view.turnPlayer === me` で攻撃側を判定し、`opp` からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/ai/legalMoves.ts:990-991` | `blockPaySources` | `attackerPid = opponentOf(pid)` の場からアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `server/src/ai/smartFilter.ts:864, 927, 936-937, 981, 998, 1021, 1050, 1205-1206` | `smartFilter` | `theirs` / `view.turnPlayer` で攻撃側を決める | 個体の持ち主 | 読み | 済 |
| `server/src/ai/strategy.ts:453, 461` | `strategy` | `iAttack` に応じて攻撃側・防御側を分ける | 個体の持ち主 | 読み | 済 |
| `public/src/renderer.ts:891` | `render` | `isDefender = !!view.battle && !myTurn` で防御側を判定する | アタックされるプレイヤー | Q22979 | 済 |
| `public/src/ui/aiPacing.ts:100` | `aiPacing` | `next.turnPlayer === opp` で相手のアタックを判定する | 個体の持ち主 | 読み | 済 |
| `public/src/ui/fieldCard.ts:612, 617, 1364` | `renderFieldCard` | `isDefender = !!view.battle && !myTurn`、`view.players[view.turnPlayer]` からアタッカーを引く | アタックされるプレイヤー／個体の持ち主 | Q22979 | 済 |
| `public/src/ui/infoPanels.ts:49-50` | `activeDesignatedBlockerIds` | `defenderPid === view.turnPlayer` で弾き `view.turnPlayer` をアタッカー側として渡す | アタックされるプレイヤー／個体の持ち主 | 読み | 済 |
| `public/src/ui/infoPanels.ts:56-57, 65` | `blockObligationReason` | `attackerPid = view.turnPlayer`、`defenderPid === attackerPid` なら `null` とする | 個体の持ち主／アタックされるプレイヤー | Q22979 | 済 |
| `public/src/ui/infoPanels.ts:375-376, 383, 392, 450` | `updateBattleBanner` | `attackerPid = view.turnPlayer`、`isDefender = view.you !== attackerPid` とする | 個体の持ち主／アタックされるプレイヤー | Q22979 | 済 |
| `public/src/ui/play.ts:66, 1145, 1154-1156` | `play.ts` | `isDefender = !!view.battle && !myTurn`、`opponentOf(view.you)` の場からアタッカーを引く | アタックされるプレイヤー／個体の持ち主 | Q22979 | 済 |
| `public/src/ui/vfx/battle.ts:25-27, 46, 51, 183-185` | `playAttackDeclaration` / `playBlockClash` | `attackerPid = view.turnPlayer`、`defenderPid` をその反対側とする | 個体の持ち主／アタックされるプレイヤー | 読み | 済 |
| `public/src/ui/vfx/sync.ts:836` | `syncVfx` | `attackerPid = view.turnPlayer` でアタッカーを引く | 個体の持ち主 | 読み | 済 |
| `public/src/ui/vfx/sync.ts:836-838` | `syncVfx` | `attackerPid = view.turnPlayer` の場からアタッカーを引く | 個体の持ち主 | 読み |

**表A 件数**：X10 で見直しが必要（上表）＝ **60行**（まとめ行を1行として数えた数。`server/src/logic` 43行・`shared` 3行・`server/src/ai` 7行・`public/src` 7行）／既に持ち主探索済みで直さなくてよい＝ **6件**。

---

## 3. 表B：アタックしている個体が1つだと決めている場所（`battle.attackerInstanceId`）

同じ扱いになる場所はまとめ、該当行番号を全部記載する。

| グループ／ファイル:行 | 関数 | 何をしているか | X08 での扱い | 根拠 |
| :-- | :-- | :-- | :-- | :-- |
| **型定義・状態保持**<br>`server/src/type.ts:275, 425, 494`<br>`server/src/types/choice.ts:36, 56, 283, 585, 974, 1085`<br>`server/src/types/internalAction.ts:69, 70`<br>`server/src/types/effectDefContinuous.ts:861`<br>`server/src/types/effectDefTrigger.ts:157`<br>`server/src/types/targetFilter.ts:126` | `BattleState` / `DestroyContext.renjinDestroyed` / `tosshin` / `PendingChoice` 関連 / 内部アクション / コメント | アタッカーIDを単一文字列 `attackerInstanceId: string` で保持・受け渡しする | 2つとも保持する（または配列化） | Q22997 |
| **バトル参加者登録・解除・離脱判定**<br>`server/src/logic/battler.ts:8, 28`<br>`server/src/logic/GameEngine.ts:314-315, 552, 1458`<br>`server/src/logic/PhaseManager.ts:56`<br>`server/src/logic/brave.ts:553`<br>`server/src/logic/keywords/kourinAdd.ts:93`<br>`server/src/logic/removal.ts:454, 533` | `battleRoleOf` / `setBattler` / `clearAttacker` / `endBattleIfAttackerLeftField` / `doAttack` / `refreshNexusAsSpirit` / `detachBravesOnLeave` / `kourinAdd` / `removal` | 1体の `attackerInstanceId` の一致・差し替え・消去を行う | 2つとも見る（両方が場を離れたときだけ終了） | Q22997, Q23004 |
| **「アタックしているか／バトル中か」の所属判定**<br>`server/src/logic/actions/bounce.ts:268`<br>`server/src/logic/actions/braveActions.ts:682`<br>`server/src/logic/actions/forcedBlock.ts:33`<br>`server/src/logic/actions/gainTegamotoImajinSide.ts:101`<br>`server/src/logic/actions/pay.ts:609, 614`<br>`server/src/logic/actions/soulDriveAltPay.ts:20`<br>`server/src/logic/deckMillBonus.ts:56`<br>`server/src/logic/destroyGate.ts:211`<br>`server/src/logic/fieldEventCondition.ts:42, 47`<br>`server/src/logic/fieldEventTriggers.ts:570, 847, 985, 992`<br>`server/src/logic/ifCond.ts:128`<br>`server/src/logic/keywords/accel.ts:257`<br>`server/src/logic/keywords/bunsan.ts:27`<br>`server/src/logic/keywords/burst.ts:402`<br>`server/src/logic/keywords/kourin.ts:859`<br>`server/src/logic/magic/negate.ts:197`<br>`server/src/logic/removal.ts:160, 1336`<br>`server/src/logic/state/continuous.ts:99, 1051, 1409, 1545, 1766`<br>`server/src/logic/targeting.ts:284`<br>`server/src/logic/triggeredCondition.ts:75`<br>`server/src/logic/triggers.ts:782`<br>`server/src/logic/uTrigger.ts:264, 551`<br>`shared/cost.ts:132, 439, 492, 531, 576`<br>`shared/magicCondition.ts:42, 83, 91`<br>`shared/rules/activatedCondition.ts:31, 39`<br>`shared/rules/bp.ts:382, 423, 605, 623, 636, 644`<br>`shared/rules/constraints.ts:322, 1148, 1527, 1533`<br>`shared/rules/coreGate.ts:143`<br>`shared/rules/handCardTax.ts:49`<br>`shared/rules/keywordState.ts:604`<br>`shared/rules/kourin.ts:142`<br>`shared/rules/resistance.ts:316`<br>`shared/rules/targetFilter.ts:313, 316, 319, 322`<br>`shared/rules/triggerSuppression.ts:54`<br>`shared/summon.ts:341` | 各判定関数 | 対象個体が `battle.attackerInstanceId` と一致するかで「アタック中／バトル中」を判定する | 2つとも見る（どちらかに一致すれば真） | Q22997, Q23004 |
| **「アタックしているスピリット（1体）」を選ぶ・対象に取る効果**<br>`server/src/logic/actions/timedEffect.ts:170, 999, 1039, 1107`<br>`shared/rules/targetFilter.ts:313`（単体対象の場合） | `timedEffect` / `matchesTarget` | `battle.attackerInstanceId` の1体を直接対象にする | どちらか1つを選ぶ（「すべて」なら2つとも） | Q23010 |
| **「バトルの相手」の参照**<br>`server/src/logic/effectCounters.ts:287, 289, 299, 301`<br>`server/src/logic/ifCond.ts:108-111`<br>`server/src/logic/triggeredCondition.ts:187, 189`<br>`shared/rules/bp.ts:192, 194`<br>`shared/rules/targetFilter.ts:346` | `effectCounters` / `ifCondMet` / `triggeredCondition` / `resolveCountCounter` / `matchesTarget` | ブロッカーから見たバトル相手を `[battle.attackerInstanceId]` の1体とする | ブロックされた方だけ（または2つとも見る） | Q23002, Q23008 |
| **アタック宣言・誘発・コスト（1回だけ発揮するもの）**<br>`server/src/logic/attackDeclared.ts:98, 109, 125, 146, 151, 168`<br>`server/src/logic/choice.ts:601, 1775, 1781`<br>`server/src/logic/handFreeSummon.ts:601, 602, 624, 636, 804`<br>`server/src/logic/magic/negate.ts:689, 698`<br>`server/src/logic/tegamotoLifeGuard.ts:312, 706, 775` | `resolveAttackDeclared` / `continueAttackDeclared` / `resolveAttackTriggers` / `resolvePendingChoice` / `handFreeSummon` / `negate` / `tegamotoLifeGuard` | 1体の `attackerInstanceId` を運んでアタック時効果・バースト・コスト確認・ライフ防御を処理する | 1回だけ発揮（他のカードの「アタックしたとき」・アタック宣言コスト）／各個体の『アタック時』は2つとも見る | Q22998, Q23003, Q27668 |
| **ブロック宣言・ブロックコスト・義務判定**<br>`server/src/logic/GameEngine.ts:1532, 1536, 1545, 1574, 1635, 1647, 1654, 1689, 1729, 1781, 1836, 1939`<br>`server/src/logic/RuleValidator.ts:1551, 1643, 1784, 1816, 1848, 1892, 1924`<br>`server/src/logic/blockDeclared.ts:67, 178`<br>`server/src/logic/blockDiscardToll.ts:13`<br>`server/src/logic/blockHeavyExhaustToll.ts:14`<br>`server/src/logic/blockSpiritCoreMoveToll.ts:14`<br>`server/src/logic/blockSpiritCoreToll.ts:14`<br>`server/src/logic/choice.ts:458, 529, 533, 537, 544`<br>`server/src/logic/forcedBlock.ts:15`<br>`shared/block.ts:772, 799`<br>`shared/rules/soulCoreTrashBlock.ts:21` | `doBlock` / `payBlock*` / `continueBlockDeclaration` / `finishBlockDeclaration` / `doPass` / `validateBlock` / `hasLegalBlocker` / `blockDuty` / `renjinObligation` / `blockerDesignate*` / `collectBlockTriggers` / `resolveBlockDeclared` / `resolveForcedBlock` / `designatedBlockerIds` / `mustBlockDuty` | `battle.attackerInstanceId` の1体だけを見てブロック可否・コスト・義務・誘発を判定する | ブロックされた方だけ（宣言前は2つとも見て、1体しかブロックできない制限を課す） | Q23000, Q23002, Q23005, Q23013 |
| **バトル解決・BP比較・破壊・ライフ減少・バトル終了**<br>`server/src/logic/battleResolve.ts:79, 187, 239, 304, 316, 549, 638, 959, 1030, 1100, 1102, 1121, 1123, 1126, 1134, 1176, 1231, 1240, 1258, 1320, 1328, 1364, 1381, 1382, 1393`<br>`server/src/logic/battleOutcomeTriggers.ts:69, 74, 227, 228`<br>`server/src/logic/GameState.ts:847, 875, 956`<br>`server/src/logic/removal.ts:970` | `resolveLifeDamage` / `apply*LifeDamage*` / `resolveDirectedBlock` / `battlersOf` / `resolveBattle` / `compareBattle` / `runBattleStep` / `endBattleNow` / `collectRenjinDestroyedTriggers` / `collectNormalBattleOpponentLeftTriggers` / `collectMidBattleDeferred` / `clearBattle` | 単一のアタッカーに対してライフ減少・BP比較・破壊・呪撃・バトル終了・光芒・連刃集計を行う | ブロックされた方だけBP比較・破壊／ブロックされなかった方はライフ減少（両方未ブロックならTP順で減らし、バーストは⑤終了時）。終了時は2つとも見る | Q23001, Q23002, Q23006, Q23007, Q23008, Q23009, Q23011 |
| **指定アタック・突進**<br>`server/src/logic/actions/battleFlow.ts:228, 272, 1447, 1457, 1874`<br>`server/src/logic/keywords/tosshin.ts:70, 102, 114, 160, 199` | `battleFlow` / `tosshin` | 1体のアタッカー前提で指定アタックや【突進】を行う | どちらか1つだけ指定可能（2体とも指定アタックは不可） | Q22999, Q23000 |
| **その他1体前提の参照（`server/src/logic`・`shared`）**<br>`server/src/logic/actions/pendingHostUTrigger.ts:21`<br>`server/src/logic/actions/timedEffect.ts:850, 1696`<br>`server/src/logic/coreRemoval.ts:424`<br>`server/src/logic/effectCounters.ts:180, 407`<br>`server/src/logic/effectTax.ts:55`<br>`server/src/logic/keywords/burst.ts:622`<br>`server/src/logic/lifeCores.ts:27`<br>`server/src/logic/magic/resolve.ts:189`<br>`server/src/logic/magic/targetRequirement.ts:162`<br>`server/src/logic/state/continuous.ts:425, 426, 1588`<br>`shared/handBurstEffect.ts:20`<br>`shared/rules/activation.ts:1037`<br>`shared/rules/bp.ts:408, 412`<br>`shared/rules/constraints.ts:1475, 1682, 1693`<br>`shared/rules/coreGate.ts:83`<br>`shared/rules/nexusCount.ts:29` | 各条件・コスト・カウント・表示判定 | 単一のアタッカーIDを参照して条件・補正・税・バースト条件を判定する | 2つとも見る（どちらかが条件を満たせば真。対象選択型はどちらか1つを選ぶ） | 読み |
| **AI（`server/src/ai`）**<br>`blockPlan.ts:18`<br>`choiceEval.ts:157, 186`<br>`damageCalc.ts:149, 1036`<br>`evaluate.ts:128, 129, 248`<br>`legalMoves.ts:991`<br>`runner.ts:108`<br>`smartFilter.ts:681, 683, 784, 785, 849, 858, 864, 927, 928, 936, 937, 981, 982, 998, 1021, 1022, 1044, 1050, 1142, 1205, 1206, 1360`<br>`strategy.ts:453, 461` | 各AI評価・計画・探索関数 | 1体のアタッカーを前提に打点・BP比較・ブロック可否・状態キーを計算する | 2つとも見る（打点合算・ブロック対象評価） | 読み |
| **クライアントUI・VFX（`public/src`）**<br>`main.ts:1376`<br>`renderer.ts:208, 1651`<br>`ui/aiPacing.ts:69, 99, 100`<br>`ui/fieldCard.ts:617, 999, 1274, 1401`<br>`ui/infoPanels.ts:65, 376`<br>`ui/play.ts:66, 1155, 1187, 1228, 1235`<br>`ui/vfx/battle.ts:27, 185`<br>`ui/vfx/sync.ts:714, 838, 1238, 1397` | UI表示・入力・演出・指定アタック状態 | 1体のアタッカーIDを強調・演出・バトルバナー・指定アタック操作に使う | 2つとも見る（強調・演出は両方、ブロック衝突演出はブロックされた方だけ） | 読み |

**表B 件数**：実コードヒット計 **242件**（`server/src` 173件〔うち `ai` 34件・`logic` 125件・型定義 14件〕＋ `shared` 46件〔コメント2件除く〕＋ `public/src` 23件）。すべて上記12グループに収録。

---

## 4. 表C：バトルの流れ・中断／再開フレームと、X10・X08 で変わる段

| 段 | 進める関数 | 中断・再開フレーム | X10 で変わるか | X08 で変わるか |
| :-- | :-- | :-- | :-- | :-- |
| **＞１-1 アタック宣言** | `GameEngine.doAttack`（`server/src/logic/GameEngine.ts:1430-1526`） | `pendingChoice.attackDiscardPick`（`choice.ts:579`） | **変わる**：宣言する個体・コスト支払い者・`state.battle` の攻撃側と防御側が `turnPlayer` 前提 | **変わる**：2体を同時に疲労・宣言し、コア支払い等は1回（Q23003）。2体とも指定アタックは不可（Q23000） |
| **＞１-2 アタック時効果・＞１-3 アタック後バースト** | `attackDeclared.resolveAttackDeclared` → `continueAttackDeclared` → `resolveAttackTriggers` → `fireEventBursts`（`attackDeclared.ts:74-187`） | `attackDeclared`（`choice.ts:1772`）、`eventBursts`（`choice.ts:1851`）、`pendingChoice.attackEffectsToll`（`choice.ts:596`） | **変わる**：`attackerPid` と相手から見た「相手のアタック後バースト」判定（Q22978） | **変わる**：2体それぞれの『アタック時』を同時発揮しTPが順を選ぶ（Q22998）。他カードの「アタックしたとき」は1回だけ（Q27668） |
| **＞２ ブロック宣言前フラッシュ** | `GameEngine.openFlashTiming` → `doPass`（`GameEngine.ts:1885-1949`）、`flashFirstPlayer`（`shared/rules/flashOrder.ts:13`） | なし（フラッシュ優先権 `priorityPlayer` と `flashCount`） | **変わる**：開始プレイヤーが `turnPlayer` の反対ではなく、アタックされるプレイヤーから（Q22979） | 変化は小（1体が指定アタック成立していれば②を飛ばす：Q22999） |
| **＞３ ブロック宣言** | `RuleValidator.validateBlock` / `validateTakeLife`、`GameEngine.doBlock` → `continueBlockDeclaration` → `finishBlockDeclaration`、`resolveDirectedBlock`（`battleResolve.ts:538`）、`resolveForcedBlock`（`forcedBlock.ts:9`）、`resolveBlockDeclared`（`blockDeclared.ts:159`） | `pendingChoice.blockExhaustPick`（`choice.ts:525`）、`blockLifeSoulPick`（`choice.ts:553`）、`blockDiscardPick`（`choice.ts:567`）、`eventBursts`（`choice.ts:1851`） | **変わる**：ブロックする側・攻撃側の場・ブロックコスト帰属（`opponentOf(pid)` や `state.turnPlayer` を決め打ち） | **変わる**：2体のうちどちらか1体しかブロックできない（Q23005）。1体しかブロックできない制限はアレス喪失後もそのバトル中継続（Q23005） |
| **＞４ ブロック宣言後フラッシュ** | `GameEngine.openFlashTiming` → `doPass`（`GameEngine.ts:1866, 1919-1921`） | なし | **変わる**：開始プレイヤーをアタックされるプレイヤー基準にする（Q22979） | **変わる**：2体とも未ブロックなら④は存在しない（Q23001）。1体ブロックなら④あり（Q23002） |
| **＞５ バトル解決（BP比較／ライフ減少）** | `battleResolve.resolveBattle` → `compareBattle`（`battleResolve.ts:652, 754`）、`resolveLifeDamage` → `settleAttackLifeDamage` → `applyNormalLifeDamage` → `finishNormalLifeDamage` → `afterLifeDamage`（`battleResolve.ts:73-359`） | `battleResolveStart`（`choice.ts:1835`）、`lifeDamageResolve`（`choice.ts:1839`）、`applyAttackLifeDamageInternal` / `applyAttackLifeDamageGuardInternal`（`battleResolve.ts:303, 315`） | **変わる**：`sameSide = true` になり「相手によって自分のライフが減った」不発（Q22983）、防御側＝`opponentOf(attackerPid)` 前提 | **変わる**：2体とも未ブロックはTP順で2回減らしバーストは⑤終了時に解決（Q23001, Q23006）。1体ブロックはBP比較と未ブロック側のライフ減少を両方行い、破壊は⑤終了時のBPで判定（Q23002, Q23007） |
| **＞６ 破壊処理** | `battleResolve.runBattleStep` case 1〜5（`battleResolve.ts:1084-1186`）、`battleOutcomeTriggers.ts`、`removal.destroyTargetsBatch` | `battleResolve`（step 1〜5）、`destroyBatch`（`choice.ts:1797`）、`destroyCommit`（`choice.ts:1810`）、`triggerBatch`（`choice.ts:1843`） | **変わる**：`sameSide = true` のとき『相手による破壊時』等を出さない（Q22982） | **変わる**：ブロックされた方だけBP比較・破壊。効果の帰属は各個体ごとに判定（Q23008, Q23009） |
| **＞７ バトル終了** | `battleResolve.runBattleStep` case 6〜14（`battleResolve.ts:1191-1353`）、`driveLifeDamageResolution` step 5〜8（`battleResolve.ts:470-482`）、`endBattleNow`（`battleResolve.ts:1359`）、`GameState.clearBattle`（`GameState.ts:947`） | `battleResolve`（step 6〜14）、`lifeDamageResolve`（step 5〜8） | **変わる**：`attackerPid` の決め打ち箇所 | **変わる**：2体とも終了処理・【光芒】を通す。「ただちにバトルを終了」で2体とも終了（Q23011） |

---

## 5. grep した式と件数・除外理由

| 対象 | grep 式 | 総ヒット数 | 表に載せた数 | 載せなかった数と理由 |
| :-- | :-- | :-- | :-- | :-- |
| `server/src` | `attackerInstanceId` | 173 | 173 | 0 |
| `shared` | `attackerInstanceId` | 48 | 46 | 2（`shared/rules/level.ts:690`、`shared/rules/tenshin.ts:69` はコメント行のため除外） |
| `public/src` | `attackerInstanceId` | 23 | 23 | 0 |
| `scripts` | `attackerInstanceId` | 190前後（300行制限内に収まる分） | 0 | 全件テスト・デバッグ用（`scripts/smoke/`、`scripts/audit-parity-boards.ts:185`、`scripts/e2e.ts:450`）のため除外 |
| `server/src` | `attackerPid` | 253 | 主要な決め打ち箇所を表Aに収録 | 型定義・引数名・既に正しい受け渡しのみの行は除外 |
| `shared` | `attackerPid` | 105 | `shared/block.ts:798-799` 等を表Aに収録 | 引数として受け取るだけの純粋関数は除外 |
| `public/src` | `attackerPid` | 35 | 表Aに7箇所（まとめ）収録 | ローカル変数の再利用行は除外 |
| `server/src/logic/battleResolve.ts` | `turnPlayer\|opponentOf` | 30 | 28 | import行（`:13`）と `applyDirectAttackTargetBonus`（`:1426`、宣言時引数 `pid` 基準）の2行を除外 |
| `server/src/logic/GameEngine.ts` | `turnPlayer\|opponentOf` | 25 | 13（まとめ） | import・メインターン判定（`:463`）・パス優先権切替・降参（`:502, 526, 1893, 1907`）・`doAttack` の引数 `pid` 基準行（`:1453, 1456, 1495`）・`offer.attackerPid`（`:1932`）の12行を除外 |
| `server/src/logic` | `kind === "battleResolve"\|kind === "lifeDamageResolve"\|kind === "attackDeclared"\|case ...` | 5 | 5（表Cに収録） | 0 |
