# BS27 の実装単位（色でなく「同じ表記・同じ処理」でまとめた）

- 材料は `docs/design/BS27_PLAN_{red,purple,green,white,yellow,blue}.md`（処理順の表。読みは全行確定済み）、`data/staging/BS27.json`（93枚）、実装済みの BS24〜BS26・PROMO14。欄・部品の有無は `server/src/types/*.ts`・`shared`・`logic` を grep して確かめ、手本の効果 id は `data/cards/*.json` での実在を機械確認した。調査役が 2026-12-04 に作成。
- 節の番号は PLAN の表の行（例: `006-1` ＝ BS27-006 の1行目、`CP14X11-3` ＝ CP14-X11 の3行目）。
- 処理順の表は BS24 実装前に書かれたため、表が「足りない部品」とした行の大半は BS24〜BS26 で入った器で書ける（`ownUTriggerGuarded`・`ownUTriggerHit`・`uTriggerHits`・`braveTriggerCounter`／マジックの `timing:"triggerCounter"`＋`guardIfHitCard`・`superArmor`・`costMod` `mode:"set"`・`summonConditionUltimatesAsSpirits`・`attackTriggersAsBlockGrant`・`grantTrigger` `onBlocked` など）。表が別々の新部品とした「自分のUトリガーがガードされたとき」「【トリガーカウンター】」「ガードにするアクション」「超装甲」「ヒット回数」はすべて既存。
- 表より新しい決定（優先して適用する）:
    - 期間の書いていない『アタック時』『ブロック時』の BP+ は誘発でなく継続効果 `aura` の `heading:"attack" | "block"`（手本 `BS25-003-e4`）。『バトル時』は `heading:"battle"`（#810 の後。手本は今は無い）。コストを払う等の処理の後に続く BP+ は `timedEffect` に `whileEntry:true`（手本 `BS22-002-e2`）。【連鎖】と続くなら BP+ だけ `aura` に分け、誘発には【連鎖】の後半だけ残す（手本 `BS20-031-e1`）。`024-2`・`030-2`・`044-2` の BP+ はこの形（表の `duration:turn` は古い）。
    - 「〜することで、このスピリットは回復する」は回復状態でも払える（`pay` の `refresh` `target:"self"`。手本 `BS07-X28-e2`）。
    - `021-3`「自分の手札は相手の効果を受けない」は `handImmuneForPid`（`includeNexus:true`。手本 `BS22-033-e2`）。
    - 虚神のコスト5置換（`007-1`・`014-1`・`022-1`・`030-1`・`039-1`・`046-1`）・「コストを N として扱う」は部品にしない。`costMod` `mode:"set"`（`familyFilter`・`cardTypeFilter:"ultimate"`・`fromHandOnly`・`phaseTurn`）で書ける（手本 `BS12-016-e1`）。


## 1. 部品の表

### 既存で書ける（器と手本の効果 id・使う節）

| 部品 | 器・手本の効果 id | 使う節 |
| :-- | :-- | :-- |
| 自分のUトリガーがガードされたとき（ガードされたアルティメットの系統は `subjectFilter` で絞る） | `fieldEvent` `ownUTriggerGuarded`＋中身の `moveCards`／`return`／`exhaust`／`moveCore`（手本 `BS26-027-e1`・`BS26-034-e1`・`BS26-069-e1`。回収は `moveCards` trash→hand） | 017-1・025-1・035-2・042-1・049-2・051-2・053-2・055-2・057-2・059-2・X04-2 |
| 自分のアルティメットのUトリガーがヒットしたとき（ヒットしたカードのコストは `subjectFilter` と `hitCardPick`） | `fieldEvent` `ownUTriggerHit`（手本 `BS25-050-e2`・`P14-25-e2`）。**`074-2`「ヒットするたび」は札ごと**なので §3-6 | 040-2・074-2 |
| 【トリガーカウンター】のブレイヴ（召喚後の■効果）とヒットカードの色・種別によるガード | `braveTriggerCounter`（手本 `BS26-056-e1`・`BS26-076-e1`）＋`guardIfHitCard`／マジックは `timing:"triggerCounter"`（手本 `SD26-015-e1`・`SD28-013-e1`）。ヒット札を手札へ＋色でガード（`077-1`）も `guardIfHitCard:{color:[...]}` | 062-1・064-1・066-2・077-1・083-1 |
| ヒット回数に応じる WU トリガー／ダブルヒット | `EffectCounter` `"uTriggerHits"`（手本 `SD25-X02-e1`）＋`uTrigger.hitBonus` | X04-3・X04-4・X05-2・X05-3・CP14X11-3・CP14X11-4・CP14X12-3 |
| ヒット後にブロックされたら起きる後続（予約） | `uTrigger.hit` の `timedEffect` `grantTrigger` `onBlocked`（`duration:"battle"`・`target:"self"`。手本 `BS25-053-e1`）。**`050-3` はこれで書ける（表の「新しい部品」は不要）** | 050-3 |
| 自分のアルティメットが召喚されたとき（系統で絞る） | `fieldEvent` `anySpiritSummoned`＋`subjectFilter:{kinds:["ultimate"]}`・`subjectSide`（手本 `BS24-064-e1`）。中身は `placeCores`（`019-2`）・`openDeck`＋`summon`（`006-1`） | 006-1・019-2 |
| 相手のアルティメットのアタック後のバースト／アタックしたとき | `burst` `anySpiritAttacked` `subjectKinds:["spirit","ultimate"]`（手本 `SJ14-24-e1`）／`fieldEvent` `opponentUltimateAttacked` | X03-2・CP14X12-2 |
| 個体のコアを0にさせない | `constraint` `coresProtected` `leaveAtLeast:1`（手本 `BS25-001-e2`） | 002-1 |
| 虚神のアルティメットを手札からコスト5で召喚／コスト4で手札から召喚 | `costMod` `mode:"set"`＋`familyFilter`・`cardTypeFilter:"ultimate"`・`fromHandOnly`・`phaseTurn`（手本 `BS12-016-e1`）／`scope:"self"`＋`condition:{ownUltimateAtLeast}`（手本 `BS25-007-e1`） | 007-1・014-1・022-1・030-1・039-1・046-1・040-1 |
| 系統つきアルティメットを最高Lvとして扱う／誘発に渡した個体のLv扱い | `levelAs` `target:"ownSpiritsByFamily"`・`kinds:["ultimate"]`・`treatAs:"max"`（手本 `BS25-050-e1`）／`timedEffect` `levelAs`（`042-1`）。**条件つきの `003-2` は欄 F1** | 046-2・042-1・083-2 |
| 【超装甲】 | `keyword:"superArmor"`（手本 `BS25-033-e1`）。X07-3 は `whileCombined` | 029-1・031-2・X07-3 |
| 自分のUトリガーでライフを減らさない（アタッカーのLv・種別） | `globalConstraint` `lifeGuard` `from:"attack"`・`source:{level:[1],kinds:["spirit"]}`・`max:0`（`types/lifeGuard.ts`。手本 `BS26-079-e1`）。`039-3`「アルティメットがいる間」の `condition` は §3-3 | 039-2・039-3 |
| 相手のスピリット／アルティメットのアタックでライフが減ったとき | `fieldEvent` `ownLifeDamaged`＋`sourceTypes`・`byAttackOnly:true`（手本 `SD22-012-e1`） | 068-2・068-3・012-2 |
| 自分のアルティメットのアタックで相手のライフを減らしたとき | `fieldEvent` `ownSpiritReducedLife` `subjectKinds:["ultimate"]`（手本 `BS24-091-e2`。主体の種別は `subjectKinds`） | 022-2 |
| 合体アタック時の効果をブロック時にも出す | `attackTriggersAsBlockGrant`／`blockTriggersAsAttackGrant`（手本 `BS04-007-e1`・`BS25-X01-e3`） | 028-2 |
| 手札を相手の効果から守る | `handImmuneForPid` `includeNexus:true`（手本 `BS22-033-e2`） | 021-3 |
| 色とシンボルを別の色としても扱う | `colorAs`（手本 `BSC05-004-e1`） | 021-2・034-1 |
| 1コスト以上払わなければ召喚できない（自身） | `summonNeedsCost`（手本 `BS23-X07-e1`・`X13-17-e1`）。**「合体条件を無視できない」は新部品 N6** | X07-1（前半） |
| 手札から条件付きの無償召喚・配置・回復など | `placeNexus`（`BS26-063-e2`）・`cantRefresh`（`BS26-057-e1`）・`summonedExhaustGrant`（`BS06-060-e2`）・`mustAttack`（`BS25-031-e1`）・`treatAsUnblocked`・`peekOpponentHand`（`BS25-083-e1`）・`unblockable` `from`（`BS21-042-e1`） | 020-2・065-2・073-2・060-2・X08-1・035-2 ほか |
| 【真・激突】の付与（アルティメットを含める） | `mustBlockGrant` `includeUltimate:true`（手本 `BS25-052-e1`） | 007-2 |
| 召喚条件・合体条件・リサイクル | `summonCondition`・`BraveConditionTerm`（`keyword`・コスト）・`levelCostUp`（`timedContent`。`052-2` の「このターンの間」）・`revealOpen`＋`moveCards`（`001-1`・`008-1`） | 各スピリット・アルティメット・ブレイヴ |

### 既存の器に欄を1つ足す

| 部品 | 器・足す欄 | 使う節 |
| :-- | :-- | :-- |
| F1 条件「自分のアルティメットが系統Xしかいない」 | `levelAs.condition` に `ownAllUltimatesHaveFamily: string[]`（`effectDefContinuous.ts`。同じ置き場の `ownAllSpiritsHaveFamily` の鏡。0体は不成立） | 003-2 |
| F2 バウンス耐性の色・発生源の絞り込み | `immunityGrant` に `colorFilter` の配列化（赤または緑）と `bySourceTypes: CardType[]`（相手のスピリット/マジックの効果だけ。アルティメット・ネクサスの効果は防がない）（`effectDefContinuous.ts`＋`shared/rules` の判定） | 020-1 |
| F3 配置時効果の停止 | `noSummonTriggerByCost` に `includeNexusDeploy?: true`（`globalConstraint.ts`＋`logic/triggers.ts`） | 075-1 |
| F4 復活の破壊者の種別 | `reviveOnDestroy.when` に `byBattleKillerKinds: ("spirit"|"ultimate")[]`（`effectDefTrigger.ts`＋`logic/revive.ts`。既存の `byBattleKillerLevel` の隣。DestroyContext の `battle.byUltimate` を種別に広げる） | 038-2・X05-3 |
| F5 BP比較で相手のアルティメットだけを破壊したとき | `fieldEvent` `ownSpiritBattleWon` に `defeatedFilter: ResolvedTargetFilter`（敗者の絞り込み）。主語は `subjectFilter:{combined:true}`。`battleOutcomeTriggers.ts` が敗者を `eventInfo` に渡す（`effectDefTrigger.ts`＋`logic/battleOutcomeTriggers.ts`） | 070-2 |
| F6 BP合計の上限つき複数破壊 | `destroy` に `maxTotalBp: number`（選んだ集合全体の BP 合計が上限以下。好きなだけ選ぶ。`effectAction.ts`＋`logic/actions/destroy.ts`）。既存の `maxBp` は1体ごと | 077-2 |
| F7 系統つきの追加合体枠 | `constraint` `combineLimit` に `braveFamilies?: string[]`（`braveColors`・`braveNames` の隣。`constraintDef.ts`＋`shared/summon.ts`。手本 `P14-X01-e1`） | X06-2 |
| F8 【強襲】由来の疲労を見分ける | `fieldEvent` `ownNexusExhausted` に `exhaustedBy: "kyoshu"`（`pay` の疲労が `eventInfo.cause` に運ぶ。`fieldEvent.ts`＋`logic/actions/pay.ts`＋`logic/fieldEventTriggers.ts`）。主語はスピリット／アルティメットの【強襲】 | 048-2 |
| F9 下のカード1枚につきコストを下げる継続 | `costDelta` に `target:"opponentAll"`（BS26-X01-2 で足し済み）＋`kinds:["ultimate"]`＋対象個体ごとの量 `amountCounter`（N2 の `underCardsOfTarget`）（`effectDefCost.ts`＋`shared/cost.ts`）。0未満にならない | 009-1 |
| F10 ネクサスの停止の絞り込み | `nexusEffectsDisabled` に `filter.coresLessThan: EffectCounter`（`opponentUnderCardsTotal` と比べる。同数は止めない。`effectDefContinuous.ts`＋`shared/rules/effectStop.ts`） | 012-3 |
| F11 自身のコアを払うアタック／ブロック | `attackRequiresCoreToll` に `from?: "self"`（アタッカー自身のコア）と `filter.underCardsMin`、`blockCost` に `cost:"selfCoreToTrash"`（`globalConstraint.ts`・`timedContent.ts`・`shared/block.ts`・`logic/RuleValidator.ts`・`logic/blockDeclared.ts`・`logic/GameEngine.ts`）。重複は効果ごとに数える（Q4928） | 013-2 |
| F12 バトル中の無色化 | `colorlessGrant` に `whileBattling?: true`（`whileAttacking` の隣。ブロック中も）＋`keywordFilter:"dokuba"`（`effectDefContinuous.ts`＋`shared/rules/level.ts`）。破壊されず疲労で残るのは `reviveOnDestroy` `when:{byBattle:true}`・`revived:{rested:true}`（手本 `BS06-087-e2`） | 071-1 |
| F14 絞り込み軸「【スピリットソウル】を持つ」 | `TargetFilter` に `hasSpiritSoul?: true`（効果文に「【スピリットソウル：」を含む個体。`CardPick.hasSpiritSoul`（BS26 F13・`logic/actions/revealAction.ts`）の場の個体版。`types/targetFilter.ts`＋`shared/rules/targetFilter.ts`） | 036-2 |
| F13 期間つきコスト置換 | `timedEffect` の `content` `cost` に `setTo: number`（今は `amount` の増減だけ。対象は使用時に選ぶ自分のアルティメット1体。`timedContent.ts`＋`shared/cost.ts`） | 080-1 |

### 本当に新しい部品（設計の3原則に従う）

| 部品 | 既存の組み合わせで書けない理由 | 置き場のファイル | 使う節 |
| :-- | :-- | :-- | :-- |
| N1 【毒刃：N】とアクション `placeUnder`（相手のデッキの上から N 枚を裏向きで、相手のスピリット/アルティメット1体〜Nの下へ）＋合体中の枚数補正 `keywordCountBonus` | `placeUnderSelf` は置く先が発生源自身・取る元が自分の手札/デッキ。取る元（相手のデッキ）・置く先（相手の個体）・割り振りの選択（置く側）が別。キーワードは宣言＋対の誘発（`triggered` `onBattle`＋`placeUnder`）で、`kyoshu`・`shorai` と同じ形。補正は置く時点で読む継続効果で、記録の枠に書かない（原則3）。下のカードを場を離れるとき破棄するのは既存の `trashUnderCards` | `types/keyword.ts`・`types/effectAction.ts`・`types/effectDefContinuous.ts`・`logic/keywords/dokuba.ts`（新）・`logic/actions/underCards.ts` | 010-1・011-1・015-1・X01-1・062-3・062-4 |
| N2 下にあるカードの枚数の軸（絞り込み・数える元・合計・÷3 切り捨て） | `underCards` は個体の欄に在るが、`TargetFilter`・`EffectCounter` に読む軸が無い。1つの軸（個体ごと／相手の全個体の合計）で 009・011・012・013・015・071・078・X01 が共有できる | `types/targetFilter.ts`（`underCardsMin`）・`types/effectCounter.ts`（`underCardsOfTarget`・`opponentUnderCardsTotal`）・`shared/rules/targetFilter.ts` | 009-1・011-2・012-2・012-3・013-2・015-2・071-2・078-2・X01-2 |
| N3 アクション `moveUnder`（スピリット/アルティメット1体の下のカードすべてを、他の相手の個体1体の下へ） | `placeUnderSelf` は手札/デッキ→発生源の下、`discardUnder`/`trashUnderCards` は破棄だけ。下から下への移動が無い。移し先は action の引数 | `types/effectAction.ts`・`logic/actions/underCards.ts` | 078-2 |
| N4 `fieldEvent` `anySpiritVanished`（`subjectSide`・原因を問わない消滅。`vanishedBy:"ownerPaid"` で「その持ち主自身が消滅させた」を絞る。`eventInfo.vanishedUnderCount`） | 既存の `opponentSpiritVanished` は「自分のコア除去効果で相手のスピリットが消滅した」だけ。063-2 は原因を問わず（コスト支払い・維持コア割れ含む。Q20426）、071-2 は相手自身の行動に限る。同時消滅グループにつき1回（Q22561）の数え方は既存の `opponentSpiritVanished` と同じにする。枚数は eventInfo で運ぶ（原則3） | `types/fieldEvent.ts`・`logic/coreRemoval.ts`・`logic/fieldEventTriggers.ts` | 063-2・071-2 |
| N5 召喚条件「ネクサスをコスト1の黄のスピリット2体として数える」`summonConditionNexusAsSpirits` | `summonConditionUltimatesAsSpirits`（BS26-065-e3）の兄弟。数える元がアルティメットでなくネクサス（場のネクサス1つ＝コスト1・色指定・2体分） | `types/effectDefContinuous.ts`・`logic/summonGate.ts` | 074-1 |
| N6 このブレイヴ自身の「合体条件を無視できない」`braveConditionLocked` | `ignoreBraveCondition`・`braveExtraCombine` の判定を、ブレイヴ側から拒む印。合体条件の判定（`matchesBraveCondition`）の入口に1行 | `types/constraintDef.ts`・`shared/rules/constraints.ts` | X07-1 |
| N7 `shoraiSourceZone`（【招雷】で自分のトラッシュのスピリットも召喚できる。ターン1回） | 【招雷】は展開（`keywords/shorai.ts`）が召喚元を手札に固定。`trashReturnOnShoraiSummon` は戻す効果で、召喚元を広げる口が無い。ターン1回は `turnLimit`（Q4975：全体で1回） | `types/effectDefContinuous.ts`・`logic/keywords/shorai.ts` | 045-1 |
| N8 `handTriggerCounterGrant`（手札の【トリガーカウンター】を持たないマジックに、guardIfHitCard つきの【トリガーカウンター】エントリを与える） | `handKeywordGrant` はキーワード名だけ・`handBurstEffectGrant` はバースト効果だけ。【トリガーカウンター】は ■効果（`guardIfHitCard:{color:"yellow"}`）まで与える。判定時に発生源を見る形（書き込まない）で、`handBurstEffectGrant` と同じ作り | `types/effectDefContinuous.ts`・`logic/uTriggerCounter.ts` | 037-2 |


## 2. 単位の表

順番: `u01` → `u02`・`u03`（`placeUnder`・下のカード枚数の軸を使う）。他は下の「同時に回せない単位」だけ守れば順不同。`u09`〜`u14` は新しい部品が無い（データ・テストのみ）ので、どの単位とも並べて回せる。ただし使う欄（F1〜F13）が入る前に回すと一部が動かない行がある（下の表の「使う欄」と §3 を見る）。

| 単位 | カード（番号と名前） | 新しい部品 | 触るエンジンのファイル | 同時に回せない単位 | データのファイル | smoke の part 番号 |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| u01 毒刃と相手スピリットの下へ置く | BS27-010 堕天騎士アリエル・BS27-011 堕天騎士ラミエル・BS27-015 堕天騎士アザゼル・BS27-X01 闇騎神ネメシス・BS27-062 護星鎧エク・レウス | N1・N2 | `types/keyword.ts`, `types/effectAction.ts`, `types/targetFilter.ts`, `types/effectCounter.ts`, `types/effectDefContinuous.ts`, `shared/rules/targetFilter.ts`, `logic/keywords/dokuba.ts（新）`, `logic/actions/underCards.ts`, `logic/zones/underCards.ts` | u02 u03 u04 u05 u06 u08 | `data/cards/BS27-u01.json` | 1230 |
| u02 下のカード枚数で変わるコスト・ネクサス停止・アタック/ブロック支払い | BS27-009 サンド・デーモン・BS27-012 蛇神官プリースネーク・BS27-013 堕天騎士アリオク | F9・F10・F11 | `types/effectDefCost.ts`, `shared/cost.ts`, `types/effectDefContinuous.ts`, `shared/rules/effectStop.ts`, `types/globalConstraint.ts`, `types/timedContent.ts`, `shared/block.ts`, `logic/RuleValidator.ts`, `logic/blockDeclared.ts`, `logic/GameEngine.ts` | u01 u03 u04 u05 u06 | `data/cards/BS27-u02.json` | 1231 |
| u03 消滅の出来事・下のカードの移動・バトル中の無色化 | BS27-063 磨羯星鎧ブレイヴカプリコーン・BS27-071 魂の古都ジュデッカ・BS27-078 ライトニングポイズン | N4・N3・F12 | `types/fieldEvent.ts`, `logic/coreRemoval.ts`, `logic/fieldEventTriggers.ts`, `types/effectAction.ts`, `logic/actions/underCards.ts`, `types/effectDefContinuous.ts`, `shared/rules/level.ts` | u01 u02 u04 u05 u06 u07 u08 | `data/cards/BS27-u03.json` | 1232 |
| u04 召喚・合体条件の例外とコスト置換 | BS27-X07 獅子星鎧レオブレイヴ・BS27-074 星見の観測所・BS27-080 セブンスフォース | N5・N6・F13 | `types/constraintDef.ts`, `shared/rules/constraints.ts`, `types/effectDefContinuous.ts`, `logic/summonGate.ts`, `types/timedContent.ts`, `shared/cost.ts` | u01 u02 u03 u05 u06 u08 | `data/cards/BS27-u04.json` | 1233 |
| u05 【招雷】の召喚元・【強襲】由来の疲労・手札マジックへの【トリガーカウンター】付与 | BS27-045 赤髭巨人バルバロス・BS27-048 巨神ケフェウス・BS27-037 小聖女ロメーダ | N7・N8・F8 | `types/effectDefContinuous.ts`, `logic/keywords/shorai.ts`, `types/effectDef.ts`, `types/fieldEvent.ts`, `logic/fieldEventTriggers.ts`, `logic/actions/pay.ts`, `logic/uTriggerCounter.ts` | u01 u02 u03 u04 u06 u07 | `data/cards/BS27-u05.json` | 1234 |
| u06 アルティメット絞り込みの欄追加（Lv扱い・バウンス耐性・配置時効果停止） | BS27-003 リューマン・ランドアックス・BS27-020 甲拳士ムグリ・BS27-075 軍港都市オステア | F1・F2・F3 | `types/effectDefContinuous.ts`, `types/globalConstraint.ts`, `shared/rules/level.ts`, `logic/summon.ts`, `logic/triggers.ts` | u01 u02 u03 u04 u05 | `data/cards/BS27-u06.json` | 1235 |
| u07 BP比較破壊の絞り込み（復活の破壊者種別・相手アルティメットだけを破壊） | BS27-038 妖精傭兵ドルリー・BS27-X05 アルティメット・リーン・BS27-070 天空を貫くバリスタ | F4・F5 | `types/effectDefTrigger.ts`, `logic/revive.ts`, `types/fieldEvent.ts`, `logic/battleOutcomeTriggers.ts`, `logic/battleResolve.ts` | u03 u05 | `data/cards/BS27-u07.json` | 1236 |
| u08 BP合計つき破壊・系統つき合体上限・スピリットソウル持ちの絞り込み | BS27-077 バレットファイア・BS27-X06 射手星鎧ブレイヴサジタリアス・BS27-036 レイキ | F6・F7・F14 | `types/effectAction.ts`, `logic/actions/destroy.ts`, `types/constraintDef.ts`, `shared/summon.ts`, `types/targetFilter.ts`, `shared/rules/targetFilter.ts` | u01 u03 u04 | `data/cards/BS27-u08.json` | 1237 |
| u09 虚神のコスト5置換・ガードされたとき（スピリット） | BS27-007 獅神将シールドラゴン・BS27-014 冥神将ヴィーネ・BS27-022 蒼神将ラピスジャガー・BS27-030 鋼神将フォートエルク・BS27-039 勇神将オウ・リュート・BS27-046 海神将エレファンダー・BS27-017 マングースソード・BS27-025 ビームアラシ・BS27-035 ケープペンタン・BS27-042 アンモドラ・BS27-040 歌姫伯爵ココ・BS27-034 ショコドラ | なし | なし（データ・テストのみ） | なし | `data/cards/BS27-u09.json` | 1238 |
| u10 ガードされたとき回収とUトリガーのアルティメット | BS27-049 フレイム・クーガー・BS27-051 悪魔姫バイザク・BS27-053 シュバリアン・ハスキー・BS27-055 戦乙女ヴァルキュリー・BS27-057 超天使パフエル・BS27-059 獣将チーダス・BS27-X04 神狼テンペスター・BS27-050 アルティメット・カタストロフドラゴン・BS27-052 アルティメット・バァラル・BS27-054 アルティメット・ホウオウガ・BS27-056 アルティメット・ヴォルス・BS27-058 アルティメット・スフィンクロス・BS27-060 アルティメット・フェニックス・ゴレム | なし | なし（データ・テストのみ） | なし | `data/cards/BS27-u10.json` | 1239 |
| u11 【トリガーカウンター】・ブレイヴ・赤白のアルティメット | BS27-064 白星鎧キグナス・ウィング・BS27-066 勇星鎧レオ・ミノル・BS27-083 マッドオペレーション・BS27-061 猛星鎧ボル・ベア・BS27-065 牡羊星鎧アリエスブレイヴ・BS27-067 天星鎧ブラン・ペガス・BS27-068 双児星鎧ブレイヴジェミニ・BS27-069 犬星鎧トサ・シリウス・BS27-X08 天秤星鎧ブレイヴリブラ・BS27-X03 聖龍皇アルティメット・セイバー・CP14-X11 アルティメット・アポロドラゴン・CP14-X12 アルティメット・ストライクヴルム | なし | なし（データ・テストのみ） | なし | `data/cards/BS27-u11.json` | 1240 |
| u12 赤・緑のスピリット | BS27-001 リューマン・スカイソード・BS27-002 ホムライタチ・BS27-004 暴皇ティーズ・ドラゴン・BS27-005 賢龍ケイローン・BS27-006 リューマン・レイランサー・BS27-008 ヒアデス・ドラゴン・BS27-018 西風の鳥ゼーファルコン・BS27-019 神鳥ハンサ・BS27-021 六分儀剣のルリ・オーサ・BS27-023 四甲天アオガミ・BS27-024 金殻皇ローゼンベルグ | なし | なし（データ・テストのみ） | なし | `data/cards/BS27-u12.json` | 1241 |
| u13 白・黄のスピリットとマジック | BS27-026 タンク・モービル・シャーマン・BS27-027 ターコイズ・ドラゴン・BS27-028 タンク・モービル・M6・BS27-029 戦機皇ライドフェンサー・BS27-031 運命姫神ウルズ・BS27-032 タンク・モービル・ティーガー・BS27-033 シンリュー・BS27-079 バードウインド・BS27-081 ドリームボム・BS27-082 ディフェンスネビュラ | なし | なし（データ・テストのみ） | なし | `data/cards/BS27-u13.json` | 1242 |
| u14 紫・青のスピリット・ネクサス | BS27-016 デス・キングスネーク・BS27-041 巨人船医ゴードン・BS27-043 軽業兵フォック・BS27-044 獣人騎士ウォーターバック・BS27-047 風将エリギュイオス・BS27-072 止まない風の森・BS27-073 常冬の街フィンブール・BS27-076 ビーストマウンテン・BS27-X02 大提督クラウディウス | なし | なし（データ・テストのみ） | なし | `data/cards/BS27-u14.json` | 1243 |

- 同型の塊の割り振り: 毒刃 4枚＋護星鎧（`010・011・015・X01・062`）は `u01`、虚神のコスト5置換 6枚（`007・014・022・030・039・046`）は `u09`、「ガードされたとき」の誘発 11枚（`017・025・035・042` は `u09`、`049・051・053・055・057・059・X04` は `u10`）は同じ `ownUTriggerGuarded` の形、【トリガーカウンター】のブレイヴ・マジック（`064・066・083` は `u11`、`062` は `u01`、`077` は `u08`、`037` は `u05` の付与）は既存の器。
- 並べて回せる組（触るファイルが重ならず先行依存もない組）:
    - 2単位並列: `{u01, u07}` / `{u02, u07}` / `{u02, u08}` / `{u04, u07}` / `{u05, u08}` / `{u06, u07}` / `{u06, u08}` / `{u07, u08}`
    - 3単位並列: `{u02, u07, u08}` / `{u06, u07, u08}`
    - `u09`〜`u14` は新しい部品が無いので、任意の単位と並列可（データのファイルは別。§3 で既存の器が足りないと分かった行はその欄を持つ単位の後にする）。

## 3. 実装時に確かめること（判断しない。実装時に確認する）

1. `059-3`（獣将チーダス）「次にアタックする系統：「次代」を持つ自分のアルティメット1体のコストを+2する」: 新しい部品は立てず、ヒット効果の `timedEffect`（`target:"self"`）で `grantEntry` `entry:{fieldEvent ownUltimateAttacked, subjectFilter:{family:"次代", kinds:["ultimate"]}, oncePerTurn:true, action:timedEffect target:"eventTarget" content:{type:"cost", amount:2}}` を与える形で書けるか（手本 `grantEntry` の `entry` 版は `timedContent.ts`）。期間「次の1体だけ」が `oncePerTurn` で足りるか、アタック宣言までに別のターンへ持ち越さないか。足りなければ「次の1体」用の欄を1つ足す（1枚専用の type は作らない）。
2. `036-2`（レイキ）: F14 `hasSpiritSoul` を `aura` `grantKeyword` の `filter` で読めるか（`CardPick.hasSpiritSoul` は手札・デッキの札用で、効果文に `【スピリットソウル：` を含むかで見ている）。
3. `039-3`（勇神将オウ・リュート）「自分のアルティメットがいる間、さらに Lv3 の相手のアルティメットのアタックではライフが減らない」: `globalConstraint` `lifeGuard` に `condition:{ownUltimateAtLeast:1}` が付けられるか（`lifeGuard.ts` に条件欄は無い。エントリ側の `condition` を読むか、`ownUltimateAtLeast` を `globalConstraint` が受けるか）。受けなければ F 欄を1つ足す。
4. `062-2`・`063-3`: 「バトルしている相手のアルティメット」を `TargetFilter` の `inBattle:true`＋`kinds:["ultimate"]` で選べるか（`062-2` はコスト5以下の絞り込みも）。BS26 の `BS26-054-2` と同じ形か。
5. `X05-3`（アルティメット・リーン）ダブルヒット「このターンの間、自分のアルティメットすべては、BPを比べ破壊されたとき回復状態で残る」: `reviveOnDestroy` `scope:"ownAll"`＋`lentOnly`（`lendSelfThisTurn`）＋F4 `byBattle:true`・`revived:{rested:false}` を `uTrigger.hitBonus`（ダブルヒット）の中で貸与できるか。`filter` に `kinds:["ultimate"]` が掛かるか。
6. `074-2`（星見の観測所）「自分の赤/黄のアルティメットのUトリガーがヒットするたび」: `ownUTriggerHit` は1回の発揮につき1回（ダブルヒットでも1回。C12）。「ヒットするたび」で WU の2回ヒットなら2枚引くと読むなら、`repeatPerCount` 相当（札ごと）が `ownUTriggerHit` にあるか（`fieldEvent.ts` の同イベントには無い）。PLAN の読み（札ごとに誘発）を変えずに、`eventInfo.uTriggerHitCardIds` の数で繰り返す欄が要るなら欄を1つ足す。
7. `048-2`（巨神ケフェウス）・F8: `ownNexusExhausted` は型にあるがデータでの使用実績が0件。`kyoshu` の `pay`（`exhaust` `nexusOnly`）が `fieldEventTriggers` へ `eventInfo.cause` を渡すか。主語が「自分のスピリット/アルティメットの【強襲】」なので `subjectFilter` に種別を足さずにアルティメットの【強襲】も拾えるか（手本 `BS07-X28-e1`・`BS07-X28-e2`）。
8. `075-1`（軍港都市オステア）: F3 `includeNexusDeploy` のとき、ネクサスの『このネクサスの配置時』（`triggered` `onDeploy` 相当）が `noSummonTriggerByCost` の判定の入口を通るか。ブレイヴの『このブレイヴの召喚時』も止まるか（`kind` が `braveSummon` 側の経路を通る）。
9. `040-2`（歌姫伯爵ココ）: `ownUTriggerHit` の `subjectFilter` に「今のコスト8以上」（`cost:{min:8}`＝付与込みの今のコスト。C3）が掛かるか。`040-3` の `costDelta` +2 がこの判定に反映されるか。
10. `009-1`（サンド・デーモン）: F9 の `costDelta` が「Uトリガーのヒット判定のアルティメット側の今のコスト」（`uTrigger.ts`）に反映され、0未満にならないか。Q4923 の読み（ヒットしない。ガードの誘発は出さない）。
11. `012-3`（蛇神官プリースネーク）・`013-2`（堕天騎士アリオク）: F10・F11 の「同数は止めない」「効果ごとに重複」「【装甲】で効果を受けない相手は払わず宣言できる」（Q4926〜Q4928）。コアを払って維持コア未満になれば消滅する経路（B6）。
12. `045-1`（赤髭巨人バルバロス）: N7 の「ターン1回」を `turnLimit` で書いたとき、2体いても全体で1回（Q4975）。トラッシュ召喚した【招雷】スピリットが `trashReturnOnShoraiSummon` の対象になるか。
13. `037-2`（小聖女ロメーダ）: N8 の付与エントリが `guardIfHitCard:{color:"yellow"}` を含み、手札の【トリガーカウンター】を持たないマジックだけに掛かること。判定時に発生源を見るので、ロメーダが場を離れたら即座に外れること（`handBurstEffectGrant` と同じ）。
14. `028-2`（タンク・モービル・M6）: `attackTriggersAsBlockGrant` は `familyFilter`・`keywordFilter` しか持たない。「カード名に『モービル』と入っている自分の合体スピリット」の名前の絞り込みと、『このスピリットの合体アタック時』（`onCombinedAttack`）をブロック時にも出す軸が足りるか。足りなければ `nameContains` と `combinedOnly` を同じ kind に足す（欄）。`028-1` の BP+2000 は `aura` `nameContains`（手本 `BS20-002-e2`）。
15. `020-2`（甲拳士ムグリ）: `cantRefresh` の `target` に「コスト5以上のスピリットすべて」（`cost:{min:5}`）が書けるか（手本 `BS26-057-e1`）。
16. `065-2`（牡羊星鎧アリエスブレイヴ）: `summonedExhaustGrant`（手本 `BS06-060-e2`）が「相手がアルティメットカードを召喚するとき」に効くか（カード種別の欄）。
17. `X07-1`・N6: `braveConditionLocked` は X07 自身への他者からの合体条件の無視（`ignoreBraveCondition`・`braveExtraCombine`・`combineBrave`）をすべて拒むが、自分の「コスト8以上／星将」の合体条件は満たす必要がある。`summonNeedsCost`（手本 `BS23-X07-e1`）と同じ `constraint` の並びで書けるか。
18. `070-2`・F5: `ownSpiritBattleWon` は敗者の種別を問わず発火しているように読める（`battleOutcomeTriggers.ts`）。「相手のスピリット／アルティメットだけを破壊」（相打ちでなく）の判定を `defeatedFilter` で足すとき、BS26 の `022-3`（`triggered` `onBattleWin`＋`battleOpponentMatches`）と読みがずれないか。
19. `010-1`ほか・N1: `placeUnder` の置き先が【装甲】【超装甲】で効果を受けない相手には置けないか（読み）。相手のデッキが足りないとき、置ける分だけか。下のカードは持ち主（相手）のトラッシュへ破棄（場を離れるとき）。裏向きの下のカードの見え方（`GameView` の `underCount`）が相手の個体に置いた札でも矛盾しないか。
20. `062-4`・N1: `keywordCountBonus` を合体中のブレイヴから読む順（ホストの `placeUnder.count` に毎回足す）。ホストが【毒刃】を持たなければ増えない。
21. `X01-2`（闇騎神ネメシス）: 「ブロックされたとき、相手のスピリット/アルティメットすべての下のカード3枚につき」は N2 の `opponentUnderCardsTotal` を3で割って切り捨て、`moveCore`（ライフ→リザーブ）の count に渡す（`EffectCounter` に `divideBy` が無ければ欄を足す）。
22. `063-2`・`071-2`・N4: `anySpiritVanished` の `vanishedBy:"ownerPaid"`（コストの支払いによる消滅）を `removeCores` 以外の経路（召喚・マジックのコスト支払い）から発火できるか。マジックのコストなら効果発揮後に解決する（Q22617・Q20429）。
23. 手本の効果 id（上の表と §1 の記述）は `data/cards` に実在することを機械確認済み: `BS12-016-e1`・`BS25-001-e2`・`BS24-064-e1`・`BS26-056-e1`・`SD26-015-e1`・`BS25-033-e1`・`SD22-012-e1`・`BS04-007-e1`・`BS22-033-e2`・`BS23-X07-e1`・`BS25-052-e1`・`SJ14-24-e1`・`BS25-053-e1`・`BS25-050-e1`・`BS26-027-e1`・`BS25-050-e2`・`P14-X01-e1`・`BS26-065-e3`。
