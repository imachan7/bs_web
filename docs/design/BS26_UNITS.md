# BS26 の実装単位（色でなく「同じ表記・同じ処理」でまとめた）

- 材料は `docs/design/BS26_PLAN_{red,purple,green,white,yellow,blue}.md`（処理順の表。読みは全行確定済み）、実装済み前例の塊表、`data/staging/BS26.json`（92枚）。欄・部品の有無は `server/src/type.ts`・`server/src/types/*.ts`・`server/src/logic`・`shared` を grep して確かめ、手本の効果 id は `data/cards/*.json` での実在を機械確認した。
- 節の番号は PLAN の表の行（例: `006-2` ＝ BS26-006 の2行目、`CP14X10-2` ＝ CP14-X10 の2行目）。
- 処理順の表は BS24 実装前に書かれたため、BS24・BS25・PROMO14・SD26〜SD28 で入った部品（`ultimateSymbolAs`・`superArmor`・`coresProtected`・`ownUTriggerGuarded`・`ownUTriggerHit`・`uTriggerHitting`・`timing:"triggerCounter"` マジック版・`fireShorai`・`blockRequiresCount` など）は既にある。逆に表が「既存」としていた箇所でアルティメット対象や上限の欄が1つ足りなかったもの（`002-2`・`065-1`・`X05-2` 等）は「既存の器に欄を1つ足す」に置いた。
- 表より新しい決定（優先して適用する）:
    - 期間の書いていない『アタック時』『ブロック時』の BP+ は誘発でなく継続効果 `aura` の `heading:"attack" | "block"`（手本 `BS25-003-e4`・`P14-41-e2`）。コストを払う等の処理の後に続く BP+ は `timedEffect` に `whileEntry:true`（手本 `BS22-002-e2`）。【連鎖】と続くなら BP+ だけ `aura` に分け、誘発には【連鎖】の後半だけ残す（手本 `BS20-031-e1`・`BS20-031-e2`）。
    - 「〜することで、このスピリットは回復する」は回復状態でも払える（`pay.ts` の `refresh` `target:"self"` で対応済み。手本 `BS07-X28-e2`）。
    - 「この効果で〜が召喚されたとき」は召喚による誘発として、召喚したブレイヴの『召喚時』効果と同時に並べる（ターンプレイヤーが順番を決める）。`006`・`015`・`022`・`029`・`036`・`045` の6枚は同型なので同じ単位（`u01`）・同じ形（`F4`）にする。

## 1. 部品の表

### 既存で書ける（器と手本の効果 id・使う節）

| 部品 | 器・手本の効果 id | 使う節 |
| :-- | :-- | :-- |
| 範囲のコア保護（0個にならない／相手の効果で取り除けない） | `globalConstraint` `coresProtected`（`leaveAtLeast:1`／`by:"opponent"`）・`BS25-001-e2`・`BS22-021-e1` | 001-1・018-2 |
| 自分のUトリガーがガードされたとき（場の誘発） | `fieldEvent` `ownUTriggerGuarded`（使用例なし、`logic/uTrigger.ts` 実装済み、`subjectFilter` 対応） | 027-1・034-1・069-1 |
| Uトリガーがヒットした個体への期間つき誘発付与 | `fieldEvent` `ownUTriggerHit`＋`timedEffect` `target:"eventTarget"` `grantTrigger` `onLifeDealt`・`P14-39-e1` | 026-3 |
| Uトリガーがヒットしているバトルの間のマジック使用禁止 | `globalConstraint` `cantUseMagicForPid`＋`condition:{uTriggerHitting}`（効果文は PLAN 通り書き換え）・`BS17-083-e1`・`SJ14-10-e3` | X05-3 |
| Uトリガーで置いた札のコスト参照／クリティカルヒット | `EffectCounter` `"uTriggerHitCardCost"`・`BS24-058-e2`／`uTrigger.hitBonus` `pick`・`BS25-053-e1` | X03-2・X03-4 |
| 破壊時のUトリガー（ドロー＋回復状態で残る） | `triggered` `onDestroy`＋`uTrigger` `hit:[draw, remainOnFieldSelf]`・`BS25-055-e2`・`P14-17-e1` | 047-4 |
| マジックの【トリガーカウンター】とスピリット札でのガード | `kind:"magic"` `timing:"triggerCounter"` `guardIfHitCard:{cardType:"spirit"}`・`SD26-015-e1`・`SD28-013-e1` | 072-1・074-1・076-1・078-1・080-1・083-1 |
| 自分の究極シンボルすべてを各色のシンボルとしても扱う | `kind:"ultimateSymbolAs"`（`familyFilter` 省略）・`P14-X02-e1`・`SD28-007-e2` | 046-3・047-3・048-3・049-3・050-3・051-3 |
| 【超装甲】（単体・合体中） | `keyword:"superArmor"`・`BS25-033-e1`・`P14-35-e2` | 024-1・026-1・058-2・X08-2 |
| 相手のアルティメットの効果を受けない（常時・このターン全員） | `constraintGrant` `immuneToEffects` `against:"ultimate"`（ターン全員は `lendSelfThisTurn`＋`lentOnly:true`）・`P14-04-e2` | 025-2・059-2 |
| 相手の効果ではフィールドから手札/デッキに戻らない | `immunityGrant` `against:"bounce"` `toDeck:true`・`P14-25-e1`・`BS20-006-e1` | 021-2・067-2 |
| 自分のアルティメットの数でBP+／場のアルティメットのコスト加算 | `aura` `counter:{ownSpiritsMatching:{kinds:["ultimate"]}}`・`P14-41-e2`・`BS24-046-e2`／`costDelta` `kinds:["ultimate"]`・`BS25-010-e1` | 007-2・040-2・026-2 |
| 期間の書いていない『アタック時』『ブロック時』のBP+／支払い後のBP+ | `aura` `heading:"attack" \| "block"`（`whileCombined`・`battleOpponentMatches` 併用）・`BS25-003-e4`・`P14-41-e2`・`SJ14-10-e3`／支払い後は `timedEffect` `whileEntry:true`・`BS22-002-e2` | 052-3・058-3・058-4・025-1・035-3・044-2 |
| アルティメット主体の召喚・疲労・消滅のフィールドイベント | `anySpiritSummoned`／`anySpiritExhausted`／`ownSpiritExhausted`／`opponentSpiritVanished`＋`subjectFilter:{kinds:["ultimate"]}`・`BS24-064-e1`・`BS24-086-e1`・`BS24-087-e1` | 064-1・030-3・077-1・054-4・011-1 |
| 相手の効果で手札に戻るときの自己誘発／効果破壊時の手札戻り＋コア増加 | `fieldEvent` `ownSpiritReturnedToHand` `selfOnly:true, byOpponentOnly:true`・`BS19-081-e2`／`reviveOnDestroy` `revived:{toHand:true}, alsoVoidCoreToReserve:1`・`P14-05-e1` | 032-1・020-2 |
| 破壊された緑スピリットより低コストをオープンから有償召喚 | `fieldEvent` `ownSpiritDestroyed`＋`revealOpen`＋`moveCards` `lowerCostThanEventTarget:true, pay:"cost"`・`BS14-081-e1` | 067-1 |
| デッキオープン＋任意枚数/全枚数を手札＋残りをデッキの上へ | `revealOpen`＋`moveCards` `from:"revealed"`（`upTo:true`）＋`moveCards` `dest:"deckTop"`・`BS14-051-e1` | 008-1・035-2 |
| 【合体時】効果を持つスピリット召喚時のシンボル追加 | `symbolWhenSummoning` `pick:{cardType:"spirit", hasWhileCombined:true}, ownMainStepOnly:true`・`BS25-001-e1` | 064-2 |
| 破棄したカードと同じ色の手札を合体Lv維持の間使わせない | `discard` `from:"deck"`＋`timedEffect` `whileEntry:true` `playerRule` `cantUseHandCardsForPid` `bannedColors:"last"`・`BS11-060-e1` | 045-2 |
| ブロック義務（アルティメット込み・【真・激突】）／マジック破棄ブロック | `timedEffect` `opponentMustBlock` `includeUltimate:true`・`SD26-005-e3`／`blockCost` `cost:"discardMagic"`・`BS13-047-e2` | X03-3・CP14X10-2・015-2 |
| 種別・状態・合体ブレイヴ系統によるブロック不可 | `timedEffect` `unblockable` `from`・`BS21-042-e1`／`constraintGrant` `unblockableBy` `braveFamily`・`rested`・`BS01-015-e1` | 036-3・X04-3・033-2・X01-1 |
| ブロックされたときの合体ブレイヴ戻しブロック無効・シンボル差ライフ減 | `triggered` `onBlocked` `heading:"attack"`＋`pay` `return` `target:"selfBrave"`→`treatAsUnblocked`（`BS17-033-e1`）／`lifeCoresBySymbolDiff`（`BS12-X01-e2`） | 037-2・CP14X10-3 |
| コスト列挙のアタック禁止／合体バトル中バースト封じ／合体アタックのライフ防御 | `constraintGrant` `opponentAll` `cost:{in:[2,3,5,7]}` `cantAttack`／`battleLockWhileBattling` `ownBattler:{combined:true}`・`BS24-028-e3`／`lifeGuard` `from:"attack", source:{combined:true, kinds:["spirit"]}, max:0`・`BS07-005-e1` | 061-3・023-3・079-1 |
| 【招雷】と自己破壊なしの【招雷】発揮（破壊時・バトル終了時） | `keyword:"shorai"`・`BS25-045-e1`／`fireShorai`（`self` 対象で自己破壊なし）・`BS25-070-e1` | 039-1・041-1・043-1・039-2・062-4 |
| 【強襲：2】／手札から条件破壊で無償召喚／エンドステップ同名回収 | `keyword:"kyoshu"`＋`pay` `refresh`・`BS07-X28-e2`／`freeSummonFromHandOnOwnSpiritDestroyed`・`SJ14-02-e1`／`trashReturnAtEndStep` `maxCount:1`・`BS13-015-e1` | 044-1・028-1・082-1 |
| トラッシュから青ネクサス3枚無償配置／最低コスト相手選択破壊／自BP以下破壊 | `moveCards` `from:"trash", count:3, dest:"placeNexus"`／`destroy` `lowestCost:true, chooserIsTarget:true`・`BS22-066-e1`／`maxBp:"selfBp"`・`BS25-053-e1` | 063-2・063-1・006-3 |
| BP比較で相手アルティメットのみ破壊時回復／回復後にこのターンアタック不可 | `triggered` `onBattleWin` `condition:{battleOpponentMatches:{kinds:["ultimate"]}}`・`SJ14-10-e2`／`refresh` `thenCantAttackThisTurn:true` | 022-3・027-1 |
| 2色別個体の召喚条件／星将・コスト8ちょうど・【招雷】持ちの合体条件 | `summonCondition` `allOf`（緑≧1・白≧1・緑または白≧2）・`BS24-X03` 系／`BraveCondition` 配列・`minCost:8, maxCost:8`・`keyword:"shorai"` | X04-1・CP14X10-1・062-3 |
| バトル中効果すべてを失う／シンボル数二択破壊／体数以下コスト破壊 | `timedEffect` `effectsDisabled`／`chooseActionMode`・`BS10-062-e1`／`maxCostPerOwn` | 060-2・073-1・042-2 |

### 既存の器に欄を1つ足す

| 部品 | 器・足す欄 | 使う節 |
| :-- | :-- | :-- |
| F1 召喚条件の無視（本来のコスト上限＋効果召喚の無視フラグ） | `summonConditionIgnore` に `maxPrintedCost`（`effectDefContinuous.ts`）、`summon`・`moveCards`（`revealApplyOne`）に `ignoreSummonCondition`（`effectAction.ts`＋`logic/summonGate.ts`） | 038-1・046-2・047-2・048-2・049-2・050-2・051-2・075-1 |
| F2 召喚条件のスピリット数え方の変更（自アルティメット算入／コスト2以下除外） | `summonConditionMet`（`logic/summonGate.ts`）に、指定系統召喚時に自アルティメットもスピリットに数える継続効果と、お互いコスト2以下のスピリットを数えない制約（`effectDefContinuous.ts`／`globalConstraint.ts`） | 065-2・068-1 |
| F3 ネクサス配置時のターン限定手札コスト置換 | `costMod`（`mode:"set"`）に `lentOnly?: true`（`effectDefCost.ts`＋`shared/cost.ts`。`BS09-067-e2` のネクサス貸与版） | 065-1 |
| F4 「この効果で〜が召喚されたとき」を召喚時誘発と同じ列に並べる欄 | `summon` に `whenSummoned` を足し、召喚成立時に `logic/summon.ts` の `fireSummonSequence` の `items` へ発生源スピリットの誘発として並べる（`effectAction.ts`＋`logic/summon.ts`） | 006-2・015-1・022-2・029-2・036-2・045-1 |
| F5 対象になるとき手札破棄で無効にターン1回・合体中欄 | `targetNegateByHandDiscard` に `oncePerTurn?: true`・`whileCombined?: true`（`bySourceTypes` 省略時は相手の全種別、`effectDefContinuous.ts`＋`logic/designation.ts`） | 029-3 |
| F6 キーワード名追加（【トリガーカウンター】【神聖命】）とカウンター無償化 | `keyword.ts` に `"triggerCounter"`・`"shinseimei"`、`effectDefCost.ts`＋`logic/uTriggerCounter.ts` にブレイヴ／マジックの【トリガーカウンター】コスト0化 | 013-2・025-1・033-1・066-1・X02-1・X02-2 |
| F7 カウンター使用時のヒット札コスト参照と効果喪失時のUトリガー停止 | `effectCounter.ts` にカウンター対象のヒット札コスト、`logic/uTrigger.ts` に発生源が `instEffectsSuppressed` のとき段4・段5（ヒット効果とヒット／ガード誘発）を出さない判定 | 060-2・083-1 |
| F8 自分のUトリガーがガードされたとき手札から無償召喚 | 専用の kind は作らない。既存 `freeSummonFromHandOnOwnSpiritDestroyed` を `freeSummonFromHand` に改名し `event: "ownSpiritDestroyed" \| "ownUTriggerGuarded"` を持たせる（既存データ3件も移す。破壊側の挙動と順番は変えない）。`effectDefTrigger.ts`＋`logic/removal.ts` の手札走査を共用し `logic/uTrigger.ts` 段5の出口から呼ぶ | 003-1 |
| F9 指定アタックの対象にアルティメットを含める欄 | `canDirectAttack` に `includeUltimate?: true`（`constraintDef.ts`＋`shared/block.ts`＋`logic/RuleValidator.ts`） | 002-2 |
| F10 スピリット自身のBP破壊上限の期間加算と最高コスト破壊欄 | `uTriggerDestroyBpBonus` の `srcType === "ultimate"` 限定解除、および `destroy` に `highestCost?: true`（`lowestCost` の鏡）（`effectAction.ts`＋`logic/actions/destroy.ts`） | 004-2・X05-2 |
| F11 期間「次の『相手のアタックステップ』開始時まで」 | `timedEffect.duration` に `"nextOpponentAttackStep"`（`effectAction.ts`＋`shared/rules/cantRefresh.ts`＋`logic/PhaseManager.ts`） | 057-1・076-1 |
| F12 コア置きの拡張（トラッシュ全コア任意配分・フィールド取り元のアルティメット除外・ライフ最大5） | `placeCores` に `spread` の `count:"all"`（`007-1`）、`from:"field"` の `excludeUltimate`（`034-1`）、`to:"life"` の `maxLife`（`050-4`・`X03-2`）（`effectAction.ts`＋`logic/actions/placeCores.ts`＋`placeCoresGather.ts`） | 007-1・034-1・050-4・X03-2 |
| F13 TargetFilter／CardPick の絞り込み軸追加 | `targetFilter.ts` に `lowerBpThanSelf`（`008-2`）・`battleOpponentMatches`（`019-2`）・`notHasTrigger`（`X08-3`）、`CardPick` に `hasSpiritSoul`（`042-1`）（`targetFilter.ts`＋`effectAction.ts`＋`shared/rules/targetFilter.ts`＋`logic/actions/filter.ts`） | 008-2・019-2・042-1・X08-3 |
| F14 自分の合体スピリットのブレイヴ1つを手札に戻す対象軸 | `return`（`to:"hand"`）の `target` に `"ownBrave"`（`filter` でブレイヴ絞り込み、`effectAction.ts`＋`logic/actions/bounce.ts`＋`logic/actions/pay.ts`） | 025-1・X08-3 |
| F15 常時BPのカウンタ追加（両陣営の系統スピリット数・疲労アルティメットのBP合計） | `auraCounter.ts`＋`shared/rules/bp.ts` に `{ anyFamily }`（`035-3`）と `"ownRestedUltimatesBpSum"`（`044-2`） | 035-3・044-2 |
| F16 場のコスト増減の対象に相手側を追加 | `costDelta` の `target` に `"opponentAll"`（`effectDefCost.ts`＋`logic/EffectModules.ts`） | X01-2 |
| F17 破壊・消滅で残る効果のコスト欄追加 | `reviveOnDestroy.cost` に相手アルティメットのコア1個→リザーブ（`009-1`）・`millSelfOneMatching.cardType` 配列化（`013-1`）・`millOpponentCount`（`040-1`）、`vanishSaveByPay` にライフ1個払い・アルティメット効果含む欄（`070-2`）（`effectDefTrigger.ts`＋`effectDefContinuous.ts`＋`logic/revive.ts`＋`logic/state/vanishSave.ts`） | 009-1・013-1・040-1・070-2 |
| F18 相手アルティメット破壊の条件軸と同時疲労グループ全員回復 | `triggered`（`onDestroy`）の `condition` に「バトル勝者または効果発生源が相手のアルティメット」（`012-2`）、`ownSpiritExhausted` の `refresh` に同時疲労した自アルティメット全員回復欄（`011-1`）（`effectDefTrigger.ts`＋`effectAction.ts`＋`logic/triggers.ts`＋`logic/fieldEventTriggers.ts`＋`logic/actions/exhaustRefresh.ts`） | 011-1・012-2 |
| F19 ブロック制限・アタック制限の欄追加 | `blockCost` にアルティメット限定ライフ1個→リザーブ＋バースト不可（`016-2`）、`blockRequiresCount` にアルティメット2体組（`X07-2`・`X07-3`）、`attackRequiresCoreToll` に個数 `count`（`071-2`）（`timedContent.ts`＋`constraintDef.ts`＋`globalConstraint.ts`＋`shared/block.ts`＋`logic/blockDeclared.ts`＋`logic/GameEngine.ts`） | 016-2・071-2・X07-2・X07-3 |
| F20 相手のデッキの上1枚を自分だけ見るアクション | `effectAction.ts` に `peekOpponentDeckTop`（`logic/actions/peekHand.ts`） | 021-1 |
| F21 デッキ破棄途中のブレイヴ停止と1度にライフ2以上減少＋バトル外即時終了 | `logic/zones/mill.ts` にフィールド発生源による指定種別破棄時の途中停止＋`noDeckMill`（`068-2`）、`ownLifeDamaged` の `condition` に `{ lifeReducedAtLeast: 2 }` と `endAttackStepAfterBattle` のバトル外即時終了欄（`069-2`）（`effectDefContinuous.ts`＋`effectDefTrigger.ts`＋`effectAction.ts`＋`logic/fieldEventTriggers.ts`＋`logic/actions/battleFlow.ts`） | 068-2・069-2 |
| F22 【招雷】で指定コストを1体ずつ召喚する欄 | `shorai` に Lv 条件つきで指定コストを1体ずつ（ある分だけ）召喚する欄（`effectDef.ts`＋`logic/keywords/shorai.ts`） | 041-2 |
| F23 BP比較の代替値に指定した自アルティメットのBPを使う欄 | `compareBy` に `{ by: "instanceBp"; instanceId?: string }`（`lastTargets` 束縛、`timedContent.ts`＋`logic/battleResolve.ts`＋`logic/actions/timedEffect.ts`） | 081-1 |

### 本当に新しい部品（設計の3原則に従う）

| 部品 | 既存の組み合わせで書けない理由 | 置き場のファイル | 使う節 |
| :-- | :-- | :-- | :-- |
| N1 ブレイヴの【トリガーカウンター】（割り込み召喚・直接合体・召喚後効果・ガード判定） | 既存の `uTriggerCounter.ts` はマジック専用（手札から使用してトラッシュへ送る）であり、Uトリガーの段3でブレイヴを手札から通常コストで召喚（スピリット状態または直接合体 C9）し、召喚直後に■効果を解決したあと『召喚時』誘発を並べる手順は表せない（あわせて `guardIfHitCard` を持たないカウンターマジックの対象有無チェックも行う） | `server/src/types/effectDef.ts`, `server/src/logic/uTriggerCounter.ts`, `server/src/logic/uTrigger.ts` | 052-1・054-1・054-2・056-1・059-1・059-2・060-1・060-2・062-1・062-2（マジック対象確認：072-1・074-1・078-1・080-1・083-1） |
| N2 合体アタック時の「BP破壊効果／相手への疲労効果」の対象種別変更（スピリット→アルティメット） | 既存の `exhaustKindSwitch`（SD28-006）はホスト自身の常時疲労効果専用であり、ブレイヴ【合体時】『合体アタック時』の誘発として同時誘発の解決順を持ち、数値上限・自BP以下の「BP破壊効果」（最高BP破壊は除く：Q20384・Q20385）と「相手への疲労効果」を効果ごとに確認してアルティメットへ変える期間付与は表せない | `server/src/types/timedContent.ts`, `server/src/logic/exhaustKindSwitch.ts`, `server/src/logic/actions/destroy.ts`, `server/src/logic/actions/exhaustRefresh.ts` | 053-4・057-3 |
| N3 コア除去による消滅結果の受け渡しと消滅先のデッキ上置換 | 既存の `removeCores` は `lastEmptiedSpirits`（コア0体数）しか残さず、消滅待機のスピリットを任意で持ち主のデッキの上に戻して「消滅しなかった」扱いにする置換（014-1、Q4844・Q4845）や、維持コア割れを含む消滅個体のコスト判定（074-2）・アルティメット消滅体数カウント（X06-1）を後続へ渡せない | `server/src/types/effectAction.ts`, `server/src/types/effectCounter.ts`, `server/src/logic/coreRemoval.ts`, `server/src/logic/actions/removeCores.ts` | 014-1・074-2・X06-1 |
| N4 バトル中の相手アルティメットのUトリガーヒット効果の「相手」→「自分」読み替え | このバトルの間、バトル中の相手アルティメットの全Uトリガーのヒット効果（【クリティカルヒット】・複数回発揮を含む：Q25319・Q25321）に書かれた対象陣営「相手」をアルティメット持ち主「自分」に反転して解決する（選ぶ者は元の持ち主のまま：Q25318・Q25320）。単発1体を移す `targetRedirect` や既存の組み合わせでは表せない | `server/src/types/timedContent.ts`, `server/src/logic/uTrigger.ts` | 080-1 |

## 2. 単位の表

順番: `u04` → `u05`・`u07`・`u08`・`u10`（`Keyword` `"triggerCounter"` とマジック対象有無チェックを使う）。他は下の「同時に回せない単位」だけ守れば順不同。`u12`・`u13` はどの単位とも独立。

| 単位 | カード（番号と名前） | 新しい部品 | 触るエンジンのファイル | 同時に回せない単位 | データのファイル | smoke の part 番号 |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| u01 星将のブレイヴ召喚と対象無効 | BS26-006 炎竜将イフリート・BS26-015 骸塵将ムクロ・BS26-022 殻刃将レギオス・BS26-029 白騎将シグフェズル・BS26-036 妖精将グロリア・BS26-045 海賊将エドワード | F4・F5 | `types/effectAction.ts`, `types/effectDefContinuous.ts`, `logic/summon.ts`, `logic/designation.ts` | u02 u03 u06 u07 u08 u10 u11 | `data/cards/BS26-u01.json` | 1208 |
| u02 6色アルティメットと召喚条件無視・コア置き | BS26-007 リューマン・ファンタジスタ・BS26-034 天使ナスエル・BS26-038 歌姫撫子マリカ・BS26-046 紅炎竜ヒノコ・BS26-047 悪魔皇デビッド・BS26-048 翠鳳凰ニックス・BS26-049 電神皇トレイン・BS26-050 聖天馬スカイ・BS26-051 青獣皇パンザー・BS26-075 フォビドゥングレイヴ・BS26-X03 アルティメット・ジークヴルム・ノヴァ | F1・F12 | `types/effectDefContinuous.ts`, `types/effectAction.ts`, `logic/summonGate.ts`, `logic/summon.ts`, `logic/actions/revealAction.ts`, `logic/actions/placeCores.ts`, `logic/actions/placeCoresGather.ts` | u01 u03 u06 u07 u08 u10 u11 | `data/cards/BS26-u02.json` | 1209 |
| u03 ネクサスの召喚条件変更・コスト置換・破棄停止 | BS26-065 超新星の輝き・BS26-068 時空結合点A-01・BS26-069 ノーランディ絶対防衛線 | F2・F3・F21 | `types/effectDefContinuous.ts`, `types/globalConstraint.ts`, `types/effectDefCost.ts`, `types/effectDefTrigger.ts`, `types/effectAction.ts`, `shared/cost.ts`, `logic/summonGate.ts`, `logic/zones/mill.ts`, `logic/fieldEventTriggers.ts`, `logic/actions/battleFlow.ts` | u01 u02 u04 u05 u06 u07 u08 u09 u10 u11 | `data/cards/BS26-u03.json` | 1210 |
| u04 【トリガーカウンター】と無償化・回収 | BS26-033 妖精姫パフューム・BS26-052 砲星鎧バルド・リザード・BS26-054 魔星鎧フライビート・BS26-056 地星鎧フォックスター・BS26-059 剣星鎧ソードフィッシュ・BS26-060 兎星鎧ラビッタ・BS26-062 船星鎧ブレイヴアルゴー・BS26-066 嘆きの街トロメア・BS26-072 キャノンボール・BS26-078 アルティメットイレイザー・BS26-083 インパクトロア・BS26-X02 幻獣神姫エキドゥナ | N1・F6・F7 | `types/keyword.ts`, `types/effectDef.ts`, `types/effectDefCost.ts`, `types/effectCounter.ts`, `logic/uTriggerCounter.ts`, `logic/uTrigger.ts`, `logic/EffectModules.ts` | u03 u05 u07 u08 u09 u10 | `data/cards/BS26-u04.json` | 1211 |
| u05 ヒット効果の相手反転・BP比較置換・ガード召喚 | BS26-003 プテラ戦闘機・BS26-080 イリュージョンミラー・BS26-081 チェンジリング | N4・F8・F23 | `types/timedContent.ts`, `types/effectDefTrigger.ts`, `logic/uTrigger.ts`, `logic/removal.ts`, `logic/battleResolve.ts`, `logic/actions/timedEffect.ts` | u03 u04 u06 u07 u08 u09 | `data/cards/BS26-u05.json` | 1212 |
| u06 対象種別のアルティメット変更・回復制限・破壊上限 | BS26-004 アロブレーダー・BS26-053 鳥星鎧シソバード・BS26-057 空星鎧イーグレット・BS26-076 ハイプレッシャー・BS26-X05 次代獣王ライオドラス | N2・F10・F11 | `types/timedContent.ts`, `types/effectAction.ts`, `shared/rules/cantRefresh.ts`, `logic/exhaustKindSwitch.ts`, `logic/actions/destroy.ts`, `logic/actions/exhaustRefresh.ts`, `logic/PhaseManager.ts` | u01 u02 u03 u05 u07 u09 u10 u11 | `data/cards/BS26-u06.json` | 1213 |
| u07 コア除去の消滅置換と破壊・疲労の誘発 | BS26-011 ジーバック・アーマー・BS26-012 リンクスモーカー・BS26-014 冥騎士キルメデス・BS26-074 コアドレイン・BS26-X06 双魚星鎧ブレイヴピスケス | N3・F18 | `types/effectAction.ts`, `types/effectCounter.ts`, `types/effectDefTrigger.ts`, `logic/coreRemoval.ts`, `logic/actions/removeCores.ts`, `logic/triggers.ts`, `logic/fieldEventTriggers.ts`, `logic/actions/exhaustRefresh.ts` | u01 u02 u03 u04 u05 u06 u08 u10 u11 | `data/cards/BS26-u07.json` | 1214 |
| u08 破壊・消滅で残るコストと【招雷】 | BS26-009 スモッグシープ・BS26-013 ボーン・リッター・BS26-039 操舵手アイザック・BS26-040 防人ヌビア・BS26-041 副船長チェスター・BS26-043 星海の海賊ペルセース・BS26-070 ソルージュの丘 | F17・F22 | `types/effectDefTrigger.ts`, `types/effectDefContinuous.ts`, `types/effectDef.ts`, `logic/revive.ts`, `logic/state/vanishSave.ts`, `logic/keywords/shorai.ts` | u01 u02 u03 u04 u05 u07 | `data/cards/BS26-u08.json` | 1215 |
| u09 アタック・ブロックの制限と相手コスト減 | BS26-002 ドラゴ・スピーダー・BS26-016 クィーン・ナイトメア・BS26-071 雷海域・BS26-X01 殻法師シロカブト・BS26-X07 巨蟹星鎧ブレイヴキャンサー | F9・F16・F19 | `types/constraintDef.ts`, `types/timedContent.ts`, `types/globalConstraint.ts`, `types/effectDefCost.ts`, `shared/block.ts`, `logic/RuleValidator.ts`, `logic/blockDeclared.ts`, `logic/GameEngine.ts`, `logic/EffectModules.ts` | u03 u04 u05 u06 | `data/cards/BS26-u09.json` | 1216 |
| u10 絞り込み軸・合体ブレイヴ戻し・常時BPカウンタ | BS26-008 皇帝龍カイゼルドラゴン・BS26-019 プロキワン・BS26-025 アンバー・レオン・BS26-035 ［歌姫令嬢］グリーフィア・ダルク・BS26-042 刃狼ジゲン・BS26-044 猫人剣士バーマン・BS26-X08 宝瓶星鎧ブレイヴアクエリアス | F13・F14・F15 | `types/targetFilter.ts`, `types/effectAction.ts`, `types/auraCounter.ts`, `shared/rules/targetFilter.ts`, `shared/rules/bp.ts`, `logic/actions/filter.ts`, `logic/actions/revealAction.ts`, `logic/actions/bounce.ts`, `logic/actions/pay.ts` | u01 u02 u03 u04 u06 u07 u11 | `data/cards/BS26-u10.json` | 1217 |
| u11 緑のデッキ上確認とバウンス耐性 | BS26-021 北風の狼ボレアースウルフ・BS26-067 アルバ大草原 | F20 | `types/effectAction.ts`, `logic/actions/peekHand.ts` | u01 u02 u03 u06 u07 u10 | `data/cards/BS26-u11.json` | 1218 |
| u12 データだけ（1：赤紫緑白黄の前半14枚） | BS26-001 スターリー・リューマン・BS26-005 プレアデス・ロックドラゴン・BS26-010 ホーンバイパー・BS26-017 ツルギムカデ・BS26-018 殻武人テンドウ・BS26-020 シルバ・ヤンマ・BS26-023 猟剣獣カーラ・ハウンド・BS26-024 タンク・モービル・レオパルト・BS26-026 運命姫神スクルド・BS26-027 砲神機ヘイムキャノン・BS26-028 一角獣機ユニコーン・BS26-030 オニキスドラゴン・ライダー・BS26-031 プリムッポ・BS26-032 ラドン | なし | なし（データ・テストのみ） | なし | `data/cards/BS26-u12.json` | 1219 |
| u13 データだけ（2：黄青・ブレイヴ・マジック・Xレア12枚） | BS26-037 海獣ケートス・BS26-055 蛇星鎧スネイケルズ・BS26-058 盾星鎧シールドタンク・BS26-061 乙女星鎧ヴァルゴブレイヴ・BS26-063 天蠍星鎧ブレイヴスコーピオン・BS26-064 ガイナロック大渓谷・BS26-073 クリムゾンフレア・BS26-077 アルティメットウィンド・BS26-079 アンチブレイヴバリア・BS26-082 サンダータクティクス・BS26-X04 アルティメット・ラグナ・ロック・CP14-X10 金牛星鎧ブレイヴタウラス | なし | なし（データ・テストのみ） | なし | `data/cards/BS26-u13.json` | 1220 |

- 同型の塊の割り振り: 星将6枚（`006・015・022・029・036・045`）は `u01`、6色コスト5アルティメット6枚（`046〜051`）は `u02`、トリガーカウンターブレイヴ6枚（`052・054・056・059・060・062`）は `u04`、対象種別変更ブレイヴ2枚（`053・057`）は `u06`、【招雷】スピリット3枚（`039・041・043`）は `u08`、オープンしてデッキの上に戻す2枚（`008・035`）は `u10`、バウンス耐性2枚（`021・067`）は `u11`。
- 並べて回せる組（触るエンジンのファイルが重ならず先行依存もない組）:
    - 2単位並列: `{u01, u04}` / `{u01, u05}` / `{u01, u09}` / `{u02, u04}` / `{u02, u05}` / `{u02, u09}` / `{u04, u06}` / `{u04, u11}` / `{u05, u10}` / `{u05, u11}` / `{u06, u08}` / `{u07, u09}` / `{u08, u09}` / `{u08, u10}` / `{u08, u11}` / `{u09, u10}` / `{u09, u11}`
    - 3単位並列（例）: `{u01, u05, u12}` / `{u04, u06, u12}` / `{u08, u09, u10}` / `{u08, u09, u11}`（`u12`・`u13` は任意の単位と並列可）

## 3. 実装時に確かめること（判断しない。実装時に確認する）

1. `059-4`（剣星鎧ソードフィッシュ）の期間の書いていない『このスピリットのバトル時』BP+3000: 新決定により『アタック時』『ブロック時』は `aura` の `heading:"attack" | "block"` を使うが、`auraDef.ts` の `heading` は `"attack" | "block"` のみ。`aura` に `whileCombined:true, filter:{inBattle:true}` で表記・挙動が揃うか、`heading` に `"battle"` が要るか。
2. `022-3`（殻刃将レギオス）「BPを比べ相手のアルティメットだけを破壊したとき、このスピリットは回復する」: `triggered` `onBattleWin`＋`condition:{battleOpponentMatches:{kinds:["ultimate"]}}`（手本 `SJ14-10-e2`）で、敗者がアルティメットのときも `battleResolve.ts` が `collectBattleOutcomeTriggers` を発火させ、敗者がスピリットのときは発火しないか。
3. `026-3`（運命姫神スクルド）: `fieldEvent` `ownUTriggerHit` から `timedEffect` `target:"eventTarget"`（手本 `P14-39-e1`）で与えた `grantTrigger` `onLifeDealt` が、アルティメットのアタックによるライフ減少時のみ発火し、Uトリガーのヒット効果によるライフ減少では発火しない（Q4870）か。
4. `015-2`（骸塵将ムクロ）: `timedEffect` `blockCost` `cost:"discardMagic"`（手本 `BS13-047-e2`）が、スピリットだけでなくアルティメットでブロックするときにも手札のマジック破棄を要求するか（`shared/block.ts`・`logic/blockDeclared.ts`）。
5. `062-3`（船星鎧ブレイヴアルゴー）「合体条件：【招雷】を持つ」: 合体後にホストのコアが減って Lv1 になり【招雷】を失ったとき（Q20408）、`levelRecheck.ts`／`brave.ts` が合体条件の不成立を再判定して自動分離するか。
6. `063-1`・`063-2`（天蠍星鎧ブレイヴスコーピオン）: (a) `destroy` `lowestCost:true, chooserIsTarget:true, filter:{kinds:["ultimate"]}`（手本 `BS22-066-e1` は自分選択・スピリット）で同コスト複数から相手が1体選ぶ経路が通るか、(b) ブレイヴ自身の `onDestroy`（`whileCombined` なし）が合体中のホスト破壊時に発火しないか（Q20412）。
7. `X05-2`・`X05-3`（次代獣王ライオドラス）: (a) `F10` の `highestCost:true` で破壊した合体スピリットの合算コスト8以上を `lastLeftCosts`／`lastCost` が破壊成立時のみ拾うか、(b) `X05-3` の `globalConstraint` `cantUseMagicForPid`＋`condition:{uTriggerHitting}` が `uTriggerCounter.ts` の `magicUseRestriction` を通じて【トリガーカウンター】のマジックも候補から外すか（Q19225）。
8. `027-1`（砲神機ヘイムキャノン）: `fieldEvent` `ownUTriggerGuarded`（`optional:true`）＋`refresh` `filter:{kinds:["ultimate"], inBattle:true}, thenCantAttackThisTurn:true` で、すでに回復状態のアルティメットに対しては回復もアタック不可も起きないか。
9. `032-1`（ラドン）: `fieldEvent` `ownSpiritReturnedToHand` に `selfOnly:true, byOpponentOnly:true`（手本 `BS19-081-e2`）を付けたとき、バウンス待機中の自身が発生源として誘発し、星将の無償召喚と召喚時効果の解決後にラドン自身がそのまま手札に戻るか（Q4876）。
10. `047-4`（悪魔皇デビッド）: 破壊時の `uTrigger`（手本 `BS25-055-e2`）のヒット効果で `draw` と `remainOnFieldSelf`（`rested:false`）を同時解決するとき、`cantRefresh` を受けていても回復状態でフィールドに残れるか（Q19192）。
11. `X04-1`（アルティメット・ラグナ・ロック）「自分の緑スピリット1体以上と自分の白スピリット1体以上」: `summonCondition` の `allOf` に緑≧1・白≧1 に加えて `{ count:{ ownSpirits:{ color:["green", "white"] } }, atLeast:2 }` を並べる形で、白緑2色スピリット1体のみでは満たさない（Q19221）判定がそのまま通るか。
12. `038-1`・`075-1`（無償召喚するアルティメットの維持コア）: デッキオープンやトラッシュからアルティメットを無償召喚するとき、`summonCores.ts` が最低Lv（Lv3）の維持コア数をリザーブ／フィールドから要求し、足りなければ消滅／不発になる既存経路に乗るか。
