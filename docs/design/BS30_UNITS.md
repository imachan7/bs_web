# BS30 の実装単位（色でなく「同じ表記・同じ処理」でまとめた）

- 材料は `docs/design/BS30_PLAN_{red,purple,green,white,yellow,blue}.md`（処理順の表。2026-12-09 に BS29 の決定に合わせて見直し済み）、`data/staging/BS30.json`（97枚）、実装済みの BS24〜BS29・PROMO14。欄・部品の有無は `server/src/types/*.ts`・`shared`・`server/src/logic` を grep して確かめ、手本の効果 id は `data/cards/*.json` での実在を機械確認した（§3 の末尾に一覧）。調査役が 2026-12-09 に作成。
- 節の番号は PLAN の表の行（例: `004-2` ＝ BS30-004 の2行目、`CP14-X15-2` ＝ CP14-X15 の2行目）。
- 処理順の表は BS24 実装前に書かれたため、表が「足りない部品」とした行の大半は BS24〜BS29 で入った器で書ける（【分散：N】`bunsan`・【トリガーカウンター】`guardIfHitCard`・`combineLimit`・`destroyBrave` `hostKinds`・`uTriggerHits`・`summonConditionIgnore`・`ultimateSymbolAs`・`BraveConditionTerm`・`opponentUTriggerPlaced`・`deckMillNegate`・`battleLockWhileBattling`・`cantBounce`・`symbolFix`・`countCounter`・`chooseActionMode`・`revealOpen`・`revealReturnToDeck`・`trashReturnAtEndStep`・`triggerSuppression`（片側版）など）。**表の「新しい部品の候補」は 18件で、赤・白・青で共通の XUトリガーを1件と数えると異なる部品は 16件（F型14・N型2）。**見直し前は 20件だったが、`066-1`・`008-2` の2件はコードで確かめた結果、既存の器で書けると分かり、表の候補からは外した（§1「既存で書ける」の「ドローステップのドロー後（066-1）」・「相手のUトリガーで置かれた札の誘発（008-2）」の行）。
- 表より新しい決定（優先して適用する。BS29 の決定は PLAN の見直しで適用済み。BS30 で新しく決まったことは無い）:
- 期間の書いていない『アタック時』『ブロック時』の BP+ は誘発でなく継続効果 `aura` の `heading:"attack" | "block"`（手本 `BS25-003-e4`）。『バトル時』は `heading:"battle"`。ドローやコスト支払い等の処理と同じ文に続く BP+ は `timedEffect` に `whileEntry:true`（手本 `BS22-002-e2`）。【連鎖】と続くなら BP+ だけ `aura` に分け、誘発には【連鎖】の後半だけ残す（手本 `BS20-031-e1`）。
- 「〜することで、このスピリットは回復する」は回復状態でも払える（`pay` の `refresh` `target:"self"`。手本 `BS07-X28-e2`）。
- 六巨皇6色（BS29 の `007-1`・`014-1`・`021-1`・`028-1`・`034-1`・`040-1`）の「自分のライフが3以下の間、手札にあるこのスピリットカードを召喚するとき、コスト6として扱う」は `costMod` `mode:"set"`・`setTo:6`・`scope:"self"`・`condition:{ownLifeAtMost:3}`（手本 `BS29-007-e1`）。軽減シンボルは6から適用され、手札からの通常召喚のみに効く（【招雷：コスト6/8】の対象にはならない＝Q5185）。
- `030-2`（【ユーザー確定 2026-12-06】）：「回復した相手のアルティメット」は、相手のアタックステップ中に疲労→回復になったものだけ。
- `071-1`（【ユーザー確定 2026-12-04】）：バースト後の「その後コストを支払うことで」発揮するフラッシュ効果はバースト効果に含めない。
- `081-1`（【ユーザー確定 2026-12-09・#878】）：どちらかのデッキが0枚なら、オープンも比較もせず、BP は変わらない。
- `062-3`（【ユーザー確定 2026-12-09・#901】）：手元のマジックを使用せずに発揮するとき、`useCondition` と `oncePerTurnByName` は当てはめない。
- `064-3`（【ユーザー確定 2026-12-09・#879】）：『このアルティメットの合体アタック時』の見出しの下の「このアルティメットが効果で回復したとき」は、そのアタックのバトルの間に起きるたびに誘発する（CONFIRMED_RULES §6 に一般規則として追加）。
- `082-1`（【ユーザー確定 2026-12-09・#880】）：「そのカード以外の色の」はスピリットとネクサスの両方に掛かる。相手のバーストがセットされていなければこのマジックは使用できない。オープンしたカードの色は `recordScope` から読まず、`revealOpponentBurst` の `then` で action に載せて運ぶ。
- `060-3`（【ユーザー確定 2026-12-09・#880】）：相打ちで破壊されたときも発揮する。
- 「XのときA。この効果発揮後、B」は条件 X が B まで掛かる（`if` の `then` に `sequence[A, settleDerived, B]`）。「さらに」の条件は後半だけに掛かる。
- オープンしたカードの破棄（BS29 の `031-1`・`X02-1`）はデッキの破棄ではない（CONFIRMED_RULES、Q256。`moveCards` `from:"revealed"` `dest:"trash"`）。
- 予算つきで戻す・破壊する効果の「コスト合計」は場のコスト（`instBaseCost`）で数える。
- **1ターンにアタックできる回数に上限は無い。効果文に書かれていない制限を推測で足さない。**
- 「相手のスピリットだけを破壊したとき」系はスピリットだけに効くのが既定（#820）。アルティメットまで含む節だけ `condition.battleOpponentMatches:{kinds:[...]}` を書く。

- **レビューでの注意（2026-12-06 Claude。BS29 から引き継ぐ）**：BS29 §1 の F11・N3・N4 は `state` に書いて後で読む形になっており設計の3原則の3に反する。実装の設計案では効果データ（action）か誘発・解決の引数で運ぶ形を先に検討し、`state` に置くならその理由を書く。BS30 の F3（離れる直前の下のカード数）は、既存の `lastLeftCostOf`（`logic/record.ts:25`）と同じ記録の形を取るが、条件の軸で読む口だけを足し、記録以外の情報は action/引数で運ぶこと。

- **ユーザーに確認したい読み**：確認待ち 0件。読みはすべて回答済みか確定規則で決まる。

## 1. 部品の表

### 既存で書ける（器と手本の効果 id・使う節）

| 部品 | 器・手本の効果 id | 使う節 |
|:-- |:-- |:-- |
| デッキは破棄されない | `globalConstraint` `noDeckMill`（手本 `BS24-094-e1`） | 001-1・008-1・018-2・021-1・027-1・033-2・034-1・043-5 |
| 相手の効果で破壊されない | `immunityGrant` `against:"destroy"` `target:"self"`（手本 `BS25-003-e1`・`BS28-001-e1`） | 001-1・008-1・018-2・021-1・027-1・034-2・X03-3 |
| 【スピリットソウル】 | `symbolWhenSummoning` `pick:{cardType:"ultimate"}`（手本 `BS29-002-e1`） | 001-2・014-1・055-1・062-1・064-1 |
| アルティメットの召喚条件 | ULTIMATE_PLAN A1 の `checkSummonCondition`／`summonConditionMet`（`logic/summonGate.ts:56`） | 041-1・042-1・043-1・044-1・045-1・046-1・047-1・048-1・049-1・050-1・051-1・052-1・053-1・054-1・X04-1・X05-1・X06-1・X07-1 |
| 召喚条件を無視する | `summonConditionIgnore` `maxPrintedCost:7`（手本 `BS26-046-e1`・`SD28-007-e1`。バースト召喚を除く欄つき） | 041-2・051-2・CP14X15-1・CP14X16-1・CP14X17-1・CP14X18-1・CP14X19-1・CP14X20-1 |
| 場の極シンボルを色シンボルとしても数える | `ultimateSymbolAs`（手本 `BS26-046-e2`）。「合体しているとき」の条件を付ける節は CP14X15-3 ほか | 041-3・051-3・CP14X15-3・CP14X16-3・CP14X17-3・CP14X18-4・CP14X19-3・CP14X20-3 |
| 合体条件 | `BraveConditionTerm`（ULTIMATE_PLAN B13。アルティメットを含む。手本は BS29-057 の合体条件＝コスト3以上・スピリット/アルティメット） | 055-2・056-2・057-2・058-1・059-1・060-1・061-1・062-2・063-2・064-2・065-2・X08-2・CP14X15-2・CP14X16-2・CP14X17-2・CP14X18-2・CP14X19-2・CP14X20-2 |
| Uトリガー | `uTrigger`（手本 `BS26-046-e3`）。ヒット数連動の `countCounter:"uTriggerHits"` は `BS27-X04-e2`（疲労）・`BS28-X03-e1`（シンボル追加）・`BS28-X08-e1`（Lvアップ）・`CP14-X11-e2`（破壊）・`CP14-X12-e2`（手札に戻す）。ヒット効果内の `simultaneous` は `BS25-X06-e1`。自分のUトリガーがガードされたときは `freeSummonFromHand` `event:"ownUTriggerGuarded"`（手本 `BS26-003-e1`）。WUトリガーのダブルヒットの出口は ULTIMATE_PLAN C5（`046-3`） | 041-4・042-3・043-2・044-3・045-2・046-3・047-3・048-2・049-2・050-2・051-4・052-2・053-3・054-2・054-3・056-3・X04-2・X06-3・X07-2 |
| 【分散：N】 | `keyword` `bunsan`（BS29 N1 で実装済み。`logic/keywords/bunsan.ts`。手本 `BS29-031-e2`）。【光芒】の付与は `keywordGrant`（`keyword:"kobo"`・`keywordFilter:"bunsan"`。手本 `BS05-055-e2`・`P13-01-e2`） | 027-2・031-1・031-2 |
| ドローステップのドロー後（066-1。表の「足りない部品」からの訂正） | `drawStepBonus`（手本 `BS06-073-e1`）＋ `step` `step:"draw"`（`beforeStepAction` 無し。`PhaseManager.ts` のドロー後区間で発火。手本 `BS01-099-e2`＝ドロー後の手札破棄）。ネクサス2つ分は `drawStepBonusFor` の合算で3枚引いてから、同じ after 区間で破棄が2回発火するので、Q22654 の「先に3枚引いてから2枚を選んで破棄する」になる。なお PLAN の「BS24-085-2 型の `drawStepBonus`」は誤引用（`BS24-085-e2` は `step` `step:"draw"` のドロー効果） | 066-1 |
| 相手のUトリガーで置かれた札の誘発（008-2。表の「足りない部品」からの訂正） | `fieldEvent` `opponentUTriggerPlaced`＋`placedPick`（手本 `SD28-004-e2`）＋`moveCards` `from:"trash"` `onlyEventCard:true`。手札へは `count:"all"`（`021-2`）。召喚へは `dest:"summon"`＋`count:"all"`（手本 `BS06-X22-e1`＝トラッシュ→召喚・すべて、`BS05-004-e1`＝`skipOnSummon` つき、`BS28-034-e1`＝`askAll` の一括召喚）。`moveCards` の候補絞り込みは `dest:"summon"` でも `onlyEventCard`／`onlyCardIds` を尊重する（`logic/actions/moveCards.ts:151`）。紫レポートの根拠「既存の fieldEvent は場・手札の出来事だけ」は `opponentUTriggerPlaced`（`types/fieldEvent.ts:37`・`logic/uTrigger.ts:542`）の存在と矛盾する | 008-2・021-2 |
| 【トリガーカウンター】 | `magic` `timing:"triggerCounter"`＋`guardIfHitCard?: CardPick`（ヒットした札が合えばそのUトリガー全体をガードする。手本 `SD26-015-e1`＝`guardIfHitCard:{color:"red"}`）。`075-1` のガード条件は `{color:"purple"}`。ヒットしたカードはタイミングの引数で運ぶ | 075-1・082-1 |
| オープン→ブレイヴを手札へ→残りをデッキの下へ（剣刃探知機5枚） | 起動効果（`activated`・`cost: exhaustSelf`）＋`sequence`（`revealOpen` 2枚 → `moveCards` from:revealed・ブレイヴ・色・系統剣刃・count:1 → `revealReturnToDeck` 下。手本 `CP14-X03-e1`・`BS29-004-e1`） | 066-2・067-2・068-2・069-2・070-2 |
| BP+（期間つき） | `aura` `heading:"attack" | "block" | "battle"`（手本 `BS25-003-e4`・`BS02-043-e1`）／`timedEffect` `whileEntry:true` `duration:"battle"`（手本 `BS22-002-e2`） | 002-1・003-2・025-2・026-1・029-2・035-3・060-2・065-3 |
| `costMod` `mode:"set"`（手札・ブレイヴ自身） | `costMod` `mode:"set"`（手本 `BS12-016-e1`・`BS29-007-e1`・`BS29-021-e1`・`BS05-030-e1`）。`061-2` はブレイヴの【合体時】効果なので合体している間だけ働く。デッキを対象にする分は F2 | 005-1・020-1・061-2 |
| `costDelta`（固定量・置き換え） | `costDelta` `amount`／`setTo`（手本 `BS25-041-e2`・`BS25-010-e3`・`BS25-008-e1`・`BS25-008-e2`）。量を数で決める分は F14、合体中だけの分は F8、合体していないものだけの分は F10。`058-2` はブレイヴの【合体時】効果なので合体している間だけ働く | 032-1・049-3・058-2・X08-3 |
| 出来事の誘発 `fieldEvent` | `fieldEvent` `anySpiritAttacked`（手本 `SD19-012-e1`・`BS29-071-e2`）／`ownUltimateAttacked`（手本 `BS24-039-e3`・`BS24-048-e2`）／`anySpiritSummoned`（手本 `BS26-064-e1`）／`ownSpiritSummoned` `shoraiSummonOnly:true`（手本 `BS25-X02-e2`。召喚の由来は `summonedBy:"shorai"`）／`cardPlacedUnderOpponent`（手本 `BS29-067-e1`）／`ownNexusExhausted` `exhaustedBy:"kyoshu"`（`pay` が `viaKyoshu` を付けて由来を運ぶ）／破壊されたとき場に残す `reviveOnDestroy`（手本 `BS20-030-e1`） | 002-1・005-2・012-2・020-2・023-1・029-1・035-2・036-1・038-1・039-1・054-3・069-1・X05-3 |
| 破壊・コアの移動 | `destroy`（`maxBp:"selfBp"`・`maxBp:"subjectBp"`・`budget:{by:"bp"}`・`countCounter` ほか。手本 `BS29-042-e1`・`BS29-071-e2`）／`destroyBrave` `hostKinds:["spirit","ultimate"]`（手本 `BS24-097-e1`・`BS26-003-e2`・`BS29-074-e1`・`P14-41-e1`）／`moveCore`（手本 `BS04-094-e1`＝重ねて選べる書き方）／`removeCores`／`placeCores` `from:"void"`（手本 `BS29-020-e1`＝`to:"spirit"`・`target:"all"`・色絞り、`BS24-053-e1`＝`target:"self"` のアルティメット自身。`X08-1` の「自分のアルティメットすべて」は `to:"spirit"`＋`target:"all"`＋`filter:{kinds:["ultimate"]}` の組み合わせ）／`addCore`（ボイドからリザーブへ） | 005-2・005-3・006-1・010-1・011-1・019-1・036-1・038-1・042-2・043-2・043-4・045-2・047-2・054-2・056-1・056-3・057-1・060-3・073-1・074-3・075-1・080-1・082-2・083-3・X03-1・X04-2・X04-4・X07-4・CP14X15-4・CP14X20-4・X08-1 |
| 移動・召喚・戻す | `moveCards`（`from:"trash" | "hand" | "revealed" | "deck"`・`dest:"hand" | "summon" | "trash" | "deckTopOrBottom"`・`skipOnSummon` つき。手本 `BS05-004-e1`・`BS06-X22-e1`・`BS07-058-e1`・`BS25-034-e1`）／`summon` `from:"hand"` `declinable:true`（手本 `BS02-034-e2`・`BS07-045-e1`）／`revealOpen`→`moveCards` from:revealed→残りを `revealReturnToDeck`（手本 `BS08-X29-e1`・`BS28-042-e1`・`BS29-004-e1`）／`return` `to:"hand" | "deckTop" | "deckBottom"`（手本 `BS24-039-e2`＝`target:"opponentBrave"`。戻した数は `countCounter:"lastMoved"`）／`replaceDraw`（ドローするかわりに。手本 `BS28-069-e1`） | 004-1・007-2・009-1・012-1・022-1・024-1・025-1・026-2・030-1・044-3・049-2・061-3・067-1・072-1・074-2・075-2・078-1・079-1・X01-1・X03-1・CP14X16-4・CP14X18-5 |
| ドロー・破棄・疲労・回復 | `draw`／`discard`（from:deck・from:hand）／`exhaust`／`refresh`（手本 `BS07-X28-e2`＝`pay` の疲労→自己回復）／`if{rensa:true}`＋`ownColorSymbols`（手本 `BS19-065-e1`）／`oncePerTurn`・`onceScope:"name"`（手本 `BS29-067-e1`）／`step` `step:"core"`（手本は `071-1` のコアステップ誘発） | 003-1・009-1・014-2・016-1・017-2・023-2・025-2・036-2・037-1・037-2・037-3・039-1・039-2・046-3・048-4・059-2・059-3・069-1・071-1・072-1・077-1・079-3・083-1・X01-1・X02-2・X02-3・CP14X17-4 |
| バースト・フラッシュ | `burst` `event:"ownSpiritDestroyed"` `byOpponentEffectOnly:true`（手本 `BS28-008-e1`）／`burst` `event:"opponentHandAdded"`（手本 `SD28-014-e1`）／`thenPay:"flash"`（手本 `BS16-083-e1`）／フラッシュ効果の再利用（`pay`＝このカードのコスト。手本は BS28 青 078-1 と同じ形） | 074-1・074-2・079-1・079-2・083-1・083-2 |
| キーワード・継続効果・絞り込み | `keyword`【神速】（手本 `BS02-026-e1`）・【毒刃】（手本 `BS27-010-e1`）・【強襲】（手本 `BS07-X28-e1`・`BS27-048-e1`）・【招雷】（`038-2` は BS25-045-1 と共通）・【光芒】（`BS25-060-e1`）／`symbolAddGrant`（手本 `BS12-006-e1`）／`colorAs`（手本 `BS12-009-e1`）／`cantBounce`（`by:"effect"`・`to:["hand","deck"]`）／`canBlockWhileRested`／`canDirectAttack`（手本 `BS24-079-e2`）／`unblockable`・`unblockableBy`（手本 `BS26-X01-e1`＝疲労状態のものからブロックされない。PLAN の「BS27-X01-1」は誤引用）／`globalConstraint` `battleLockWhileBattling`（手本 `BS24-028-e3`・`SD28-003-e2`）／`symbolFix`（手本 `BS08-062-e2`。召喚するカードの絞りは F12）／`levelAs`（手本 `BS25-050-e1`・`BS29-036-e1`。バトル単位の絞りは §3 の `064-3`）／`bpMinus` `onlyRecordNewlyZero:true`（手本 `BS29-049-e1`）／`countCounter`＋`bpBuff`（継続）／`onMilledFromDeck`（手本 `BS25-080-e1`・`BS29-008-e1`）／`effectGrant`（手本 `BS14-032-e3`）／`reviveOnDestroy`（手本 `BS24-042-e2`）／`timedEffect` `cantAttack`・`cantBlock`（手本 `BS02-110-e1`）・`cantRefresh`（手本 `BS11-055-e2`）・`effectsDisabled`／`trashReturnAtEndStep`（手本 `BS13-077-e1`）／`instanceSymbolCount`／召喚条件に数える置き換え（`007-1` は BS27-074-1 と同じ部品）／BP を固定値にする継続（`bpSet`。`X03-2`）／`globalConstraint`（相手はマジックを使用できない。`X07-5`） | 004-2・006-2・006-3・007-1・013-2・015-1・017-1・018-1・022-2・025-3・026-3・028-1・030-2・033-1・033-3・038-2・039-2・040-2・044-2・052-3・053-2・055-3・057-3・060-4・063-1・064-3・065-4・076-1・076-2・077-1・080-1・081-1・CP14X18-3・063-3・CP14X19-4・X03-2・X07-5 |
| 選択・条件・分岐（組み合わせの糊） | `chooseActionMode`（手本 `BS24-097-e1`）／`if`（`rensa:true`・`count`・`uTriggerHitCost` ほか）／`sequence`／`simultaneous`／`pay`（`cost`＝疲労・破棄・破壊・コア移動・手札に戻す ほか。手本 `BS13-008-e2`・`BS16-008-e1`）／`choice`／`countCounter`（`ownColor`・`ownSpirits`・`selfSymbols`・`lastMoved`・`burstEventCount` ほか。手本 `SD28-014-e1`） | 002-1・003-2・006-1・016-1・019-1・023-1・024-1・025-1・030-1・033-1・036-2・037-1・037-2・039-2・046-2（`bpBuff` の量以外）・050-2・054-2・061-3・062-3・069-1・071-2・073-1・078-1・079-1・079-2・082-1・082-2・X01-2・X03-1・X06-3・X07-2 |

### 既存の器に欄を1つ足す

| 部品 | 器・足す欄 | 使う節 |
|:-- |:-- |:-- |
| F1 色が互いに異なるカードを1枚ずつ選ぶ（選び方） | `CardPick`（`types/effectAction.ts:31`）に「色が互いに異なるカードを1枚ずつ」の選び方を足す。1つの `moveCards` の count・絞り込みでは、同じ色を2枚選べず、1枚が複数の色を兼ねない選び方を書けない。1枚専用でなく「異なる○○を1枚ずつ」の選び方として足す（`logic/actions/moveCards.ts`） | 040-1 |
| F2 `costMod` の置き換え対象ゾーンに「デッキ（オープン中を含む）」 | `costMod` `mode:"set"` の対象は手札だけ（`fromHandOnly`）。デッキ（オープン中を含む）を対象ゾーンに足す。Q5196 でデッキからオープンされた札もコスト4で召喚できる（`types/effectDefCost.ts`・`shared/cost.ts`） | 005-1 |
| F3 条件の軸「場を離れる直前に下にカードがあった」 | `underCardsMin` は場にいる個体の今の値で、消滅・破壊の瞬間の値は読めない。`lastLeftCostOf`（`logic/record.ts:25`）と同じ形で、離れる直前の下のカード数を記録し、条件の軸で読む。離れる個体の情報は event の引数で運ぶ（`types/effectDefTrigger.ts`・`logic/record.ts`・`logic/fieldEventTriggers.ts`） | 013-1 |
| F4 ブロックの追加コスト「相手の合体しているスピリット/アルティメット1体の破壊（ブロッカー以外）」 | `blockCost` の `cost` は `reserveCoreToTrash`・`discardMagic`（手本 `BS13-047-e2`）・`discardHand`・`destroyOwnSpirit`・`fieldCoreToTrash`（手本 `BS25-015-e2`）・`lifeCoreToReserve` のみ。相手の合体しているスピリット/アルティメット1体の破壊（ブロッカー以外）を払う種類を足す。`destroy` の絞り込み `combined:true`・ブロッカー以外で書く。1枚専用でなく「合体している」「ブロッカー以外」の絞り込みで書く（`types/timedContent.ts`・`logic/actions/timedEffect.ts`・`logic/RuleValidator.ts`） | X05-2 |
| F5 お互いの『このスピリットの召喚時』を発揮させない | `triggerSuppression`（手本 `BS04-086-e1`）は相手のスピリットの指定トリガーだけ・`turn` は own／opponent のみで、`isTriggerSuppressed`（`shared/rules/triggerSuppression.ts`）は発生源の相手側のものだけを見る。両陣営の『このスピリットの召喚時』を止める欄（`side:"both"` 相当）を足し、評価側も自分の発生源を見るようにする。1枚専用の type にはしない。`trigger` は既存の TriggerEvent（`070-1` はブレイヴの召喚時とネクサスの配置時 `onDeploy` も指定）（`types/effectDefContinuous.ts`・`shared/rules/triggerSuppression.ts`） | 015-2・035-1・065-1・070-1 |
| F6 `costMod` の条件軸「自分の色のスピリットがいる間」（`ownColorSpiritsAtLeast`） | `costMod` `mode:"set"` の `condition` に `ownColorSpiritsAtLeast` が無い。`reductionGrant` の条件には同名の軸がある（`effectDefCost.ts:206`）。条件の軸を1つ足し、`costSetOverride`（`shared/cost.ts:556`）に分岐を足す（`types/effectDefCost.ts`・`shared/cost.ts`） | 020-1 |
| F7 手札のカードの誘発「自分の系統〇のブレイヴが召喚されたとき、コスト3として召喚できる」 | `freeSummonFromHandOnOwnSummoned`（`effectDefTrigger.ts:190`）の `when` は `"ultimateSummoned" | "shoraiSummoned"` のみで無償召喚だけ。`when` に「自分の系統〇のブレイヴが召喚されたとき」を足し、コスト3として召喚できる有償版の欄を足す（`types/effectDefTrigger.ts`・`logic/removal.ts:1082`） | X02-1 |
| F8 `costDelta` に `whileCombined` | `costDelta`（`effectDefCost.ts:265`）には `whileCombined` の欄が無く、書くと validate:cards が落ちる。`aura`・`summonPayOff` と同じ形で1欄足す（`types/effectDefCost.ts`・`shared/rules/level.ts`） | X08-3 |
| F9 合体していないアルティメットでも【合体時】効果を使える付与 | 【合体時】の効果は「合体している」を条件に持つので、条件を満たすことにするフラグが要る。1枚専用にはせず、BS29-004-2 の `ignoreBraveCondition`（手本 `BS23-013-e1`）の兄弟として足す（`types/constraintDef.ts`・`logic/braveConditionGate.ts`） | X08-4 |
| F10 `costDelta` の対象絞りに uncombined（合体していない）軸 | `costDelta` には対象を絞る `filter` の欄が無く、合体していないアルティメットだけにコスト+2できない（`kinds` だけでは合体中のホストも入る）。`filter` か `uncombinedOnly` の欄を足す（`types/effectDefCost.ts`・`shared/rules/level.ts`） | X08-4 |
| F11 `withUTriggerHits` の `timedEffect` 分岐に `bp` 内容を追加 | `uTriggerHits` 自体は既存（`BS27-X04-e2`・`BS28-X03-e1`・`BS28-X08-e1`）。だが `withUTriggerHits`（`logic/uTrigger.ts:142`）は `timedEffect` の内容のうち `symbolAdd`・`level`・`unblockable` だけをヒット数で書き換え、`bp` の `amountCounter:"uTriggerHits"` は置く時点で解決しない。BP 計算時（`shared/rules/bp.ts` の `countAuraCounter`）には `uTriggerHits` の枝が無く、数え直しもできない。`withUTriggerHits` の `timedEffect` 分岐に `bp` 内容を追加し、置く時点で `amount: 5000 × ヒット数` へ解決する（`types/timedContent.ts` の `bp` の `amountCounter` は既存。`logic/uTrigger.ts`） | 046-2 |
| F12 `symbolFix` に召喚するカードの絞り込み欄 | `symbolFix` は召喚するカードの絞りを持たない（`logic/state/continuous.ts:742-748` で召喚対象の文脈を読んでいない）。召喚するカードの絞り込み欄（例：`summonedPick?: CardPick`。色・種別で絞れる）を足す。`symbolWhenSummoning` の `pick` は追加であって固定ではない（`types/effectDefContinuous.ts`・`logic/state/continuous.ts`。手本 `BS08-062-e2`） | 068-1 |
| F13 合体の上限「1色につき1つ」 | `combineLimit`（`constraintDef.ts:28`）は上限数＋系統の絞り込みだけで、色ごとの上限は無い。合体の上限「1色につき1つ」を足す。多色のブレイヴが複数の色を埋める扱い（Q19415）も要る（`types/constraintDef.ts`・`logic/braveConditionGate.ts`） | X06-2 |
| F14 `costDelta` の量を数で決める `amountCounter` | `costDelta` の量は固定値（`amount`）か下のカード枚数（`amountPerUnderCard`）だけ。量を `countCounter` で決める `amountCounter` を足す。数える軸は既存（`032-1` は `{ownColor:"yellow"}`、`049-3` は `{ownSpirits:{family:"天霊"}}`）（`types/effectDefCost.ts`・`shared/rules/level.ts`） | 032-1・049-3 |

### 本当に新しい部品（設計の3原則に従う）

| 部品 | 既存の組み合わせで書けない理由 | 置き場のファイル | 使う節 |
|:-- |:-- |:-- |:-- |
| N1 別のアルティメットのUトリガーを、このアルティメットを発生源として発揮する | 既存の効果の貸し借り（`effectGrant`）は付ける側が効果を持つ形で、借りる元の Lv・合体の条件を借りる元で評価し、ヒット判定を借りる側のコストで行う形が無い。Uトリガーの定義を参照して、発生源をホストに差し替えて実行する。action に運ぶので記録の枠は使わない | `types/effectAction.ts`・`logic/uTrigger.ts` | 058-3 |
| N2 XUトリガー | ULTIMATE_PLAN C14 の段6。新しい概念ではなく確定済みの段。この弾の X04 が最初の使い手。`xuTrigger` は `data/cards/*.json`・`server/src/types/*.ts` に0件。Uトリガーの段1〜6の解決フロー（ヒット札の決定・ヒット効果・ヒットボーナス）を持つ新しいアクションとして作る。同じ `uTrigger` action の続きとして書き、設計の原則3（action/引数で運ぶ）で段6へ渡す | `types/effectAction.ts`・`logic/uTrigger.ts` | X04-3・X04-4・043-3・043-4・045-3・045-4・048-3・048-4・050-3・050-4・X07-3・X07-4 |


## 2. 単位の表

順番: 下の「同時に回せない単位」だけ守れば順不同。`u08` は F5 を使うので `u04` の後にする。`u09`〜`u13` は新しい部品が無い（データ・テストのみ）ので、どの単位とも並べて回せる（§3 で既存の器に欄が要ると分かった行があれば、その欄を持つ単位の後にする）。全97枚がちょうど1回ずつ入ることを機械確認済み。

| 単位 | カード（番号と名前） | 新しい部品 | 触るエンジンのファイル | 同時に回せない単位 | データのファイル | smoke の part 番号 |
|:-- |:-- |:-- |:-- |:-- |:-- |:-- |
| u01 XUトリガー6枚 | BS30-X04 リューマン・ザ・フォーミュラー・BS30-043 骸骨剣聖エグゾスカル・BS30-045 神虎ベンガウル・BS30-048 ホワイトフォックス・BS30-050 砲天使長ファイエル・BS30-X07 アルティメット・リーフ・シードラ | N2 | `types/effectAction.ts`, `logic/uTrigger.ts` | u02 u03 u06 | `data/cards/BS30-u01.json` | 1308 |
| u02 赤の F1・F2 | BS30-001 生還者リューマン・ファルコ・BS30-002 調査員オッザニア・BS30-003 刃毛竜ユーティラヌス・BS30-005 神剣龍ファルシオン・BS30-006 リューマン・ケーニッヒ・BS30-040 調査員見習いロロ・BS30-041 炎の剣聖リューマン・ソードウィング・BS30-042 リューマン・ソードブレイカー | F1・F2 | `types/effectAction.ts`, `types/effectDefCost.ts`, `shared/cost.ts`, `logic/actions/moveCards.ts` | u01 u03 u04 u05 u07 | `data/cards/BS30-u02.json` | 1309 |
| u03 紫の F3・F4・N1 | BS30-007 ボーン・スカウト・BS30-008 生還者シールデンリッター・BS30-009 ボーン・バード・BS30-010 冥槍士シュートリ・BS30-011 ボーン・グリフォン・BS30-013 堕天騎士ベリアルド・BS30-058 土星神剣サターンスレイヴ・BS30-X05 アルティメット・ザンデ・ミリオン | F3・F4・N1 | `types/effectDefTrigger.ts`, `logic/record.ts`, `types/timedContent.ts`, `logic/actions/timedEffect.ts`, `logic/RuleValidator.ts`, `types/effectAction.ts`, `logic/uTrigger.ts` | u01 u02 u04 u06 | `data/cards/BS30-u03.json` | 1310 |
| u04 緑の F5・F6・F7 | BS30-014 シマリース・BS30-015 ウバタマン・BS30-016 ゴマダラ・BS30-017 槍使いのホーネッツ・BS30-018 生還者コウロコー・BS30-019 神猫シロン・BS30-020 獣殻人マキシムス・BS30-X02 剣殻皇アクティオン | F5・F6・F7 | `types/effectDefContinuous.ts`, `shared/rules/triggerSuppression.ts`, `types/effectDefCost.ts`, `shared/cost.ts`, `types/effectDefTrigger.ts`, `logic/removal.ts` | u02 u03 u05 u06 u07 u08 | `data/cards/BS30-u04.json` | 1311 |
| u05 緑の X08 とブレイヴ・魔法 | BS30-X08 木星神剣ジュピターセイバー・BS30-044 ブレイドパンサー・BS30-059 星山戟ベネトナシュ・BS30-076 ニードルライド・BS30-077 リーフバインド・BS30-CP14-X17 翠凰弓ニックスボウ | F8・F9・F10 | `types/effectDefCost.ts`, `shared/rules/level.ts`, `types/constraintDef.ts`, `logic/braveConditionGate.ts` | u02 u04 u07 | `data/cards/BS30-u05.json` | 1312 |
| u06 白の F11・F12 | BS30-021 生還者スノーラビー・BS30-022 バジランス・BS30-023 甲魔竜ファフナー・BS30-024 エアレイド・イーグル・BS30-025 甲剣士ブリザード・BS30-026 タンク・モービルKV-2・BS30-046 甲要塞タイマイト・BS30-068 結晶の剣刃探知機 | F11・F12 | `types/timedContent.ts`, `logic/uTrigger.ts`, `types/effectDefContinuous.ts`, `logic/state/continuous.ts` | u01 u03 u04 u08 | `data/cards/BS30-u06.json` | 1313 |
| u07 黄の F13・F14 | BS30-027 生還者天使クロエル・BS30-028 歌う調査員アーシア・BS30-029 魔法剣士ケープペンタン・BS30-030 天使ボムエル・BS30-031 指揮天使マエステル・BS30-032 紅蝶の魔女ヨナグニ・BS30-049 剣舞の巫女マイエル・BS30-X06 アルティメット・アヴリエル | F13・F14 | `types/constraintDef.ts`, `logic/braveConditionGate.ts`, `types/effectDefCost.ts`, `shared/rules/level.ts` | u02 u04 u05 | `data/cards/BS30-u07.json` | 1314 |
| u08 青の F5 | BS30-034 生還者ビーバード・BS30-035 アトライア・ハイドラ・BS30-036 ビヤーキー・BS30-037 異海獣アビスシャーク・BS30-038 雷鳴の海賊キッド・BS30-039 バルカンバイソン・BS30-065 星銃剣アンタレス・BS30-070 巨海の剣刃探知機 | F5 | `types/effectDefContinuous.ts`, `shared/rules/triggerSuppression.ts` | u04 u06 | `data/cards/BS30-u08.json` | 1315 |
| u09 赤の残り | BS30-004 キングバルチャー・BS30-054 究極なる女王アンターク・BS30-055 星盾剣アークトゥルス・BS30-056 大星斧アルデバラン・BS30-066 赤龍の剣刃探知機・BS30-071 逆転大陸・BS30-072 バーニングソード・BS30-073 フレイムミーティア | なし | なし（データ・テストのみ） | なし | `data/cards/BS30-u09.json` | 1316 |
| u10 赤・紫の残り | BS30-X01 剣神無双リューマン・ゴッドソード・BS30-CP14-X15 紅炎拳ヒノコナックル・BS30-012 ダークネス・カウント・BS30-057 蛇星鞭サビク・BS30-067 双蛇の剣刃探知機・BS30-074 ダークマター・BS30-075 ネクロブライト・BS30-CP14-X16 悪魔刃デビッドシザー | なし | なし（データ・テストのみ） | なし | `data/cards/BS30-u10.json` | 1317 |
| u11 白・黄の残り | BS30-047 夜明けの機神デリング・BS30-060 星戦棍アルギエバ・BS30-061 月光神剣ウィングオブルナ・BS30-078 フュージブラスト・BS30-079 ドリームグレイシア・BS30-X03 機界蛇竜ヨルムンガンド・BS30-CP14-X18 電神槍トレインランス・BS30-033 海神獣レヴィアード | なし | なし（データ・テストのみ） | なし | `data/cards/BS30-u11.json` | 1318 |
| u12 黄・青の残り | BS30-062 天星刃シェダル・BS30-063 星琴扇ベガ・BS30-069 天翼の剣刃探知機・BS30-080 エレメンタルバーン・BS30-081 フェザーロック・BS30-CP14-X19 聖天杖スカイロッド・BS30-051 バーステッド・BS30-052 ルルイエ・ゴレム | なし | なし（データ・テストのみ） | なし | `data/cards/BS30-u12.json` | 1319 |
| u13 青の残り | BS30-053 重剣聖ムーンベア・BS30-064 竜骨棍カノープス・BS30-082 アビサルカウンター・BS30-083 グリードサンダー・BS30-CP14-X20 青獣鎚パンザーハンマー | なし | なし（データ・テストのみ） | なし | `data/cards/BS30-u13.json` | 1320 |

- 同型の塊の割り振り: XUトリガー6枚（`X04・043・045・048・050・X07`）は `u01`、召喚条件を無視するブレイヴ6枚（`CP14-X15・CP14-X16・CP14-X17・CP14-X18・CP14-X19・CP14-X20`）は `u02`・`u05`・`u10`・`u11`・`u12`・`u13` に色ごとに1枚ずつ、剣刃探知機ネクサス5枚（`066・067・068・069・070`）は `u06`・`u07`・`u08`・`u09`・`u10` に色ごとに1枚ずつ、相手のUトリガーで置かれた札の誘発2枚（`008・021`）は `u03`・`u06`、「今のコスト」読みの群れ（`055-2`・`056-2`・`057-2`・`058-1`・`059-1`・`X08-2`・`060-1`・`061-1`・`062-2`・`063-2`・`064-2`・`048-1`・`049-1`・`051-1`・`CP14X16-2`）は読みの確定を待たず各色の単位に入れた、デッキの下へ戻す順番の群れ（`066-2`・`067-2`・`068-2`・`069-2`・`070-2`）は剣刃探知機5枚と同じ割り振り、【分散：N】2枚（`027・031`）は `u07`、お互いの『このスピリットの召喚時』を発揮させない4枚（`015・035・065・070`）は `u04`・`u08`、【トリガーカウンター】2枚（`075・082`）は `u10`・`u13`。
- 並べて回せる組（触るエンジンのファイルが重ならない組）:
- 2単位並列: `{u01, u04}` / `{u01, u05}` / `{u01, u07}` / `{u01, u08}` / `{u02, u06}` / `{u02, u08}` / `{u03, u05}` / `{u03, u07}` / `{u03, u08}` / `{u05, u06}` / `{u05, u08}` / `{u06, u07}` / `{u07, u08}`
- 3単位並列: `{u01, u05, u08}` / `{u01, u07, u08}` / `{u03, u05, u08}` / `{u03, u07, u08}`
- `u09`〜`u13` は新しい部品が無いので、任意の単位と並列可（データのファイルは別。`008` と `021` の連携確認等、別単位の部品を使う連携確認だけは該当単位のマージ後に行う）。


## 3. 実装時に確かめること（判断しない。実装時に確認する）

1. **新しいキーワード【分散】のルールQ&A 原文（batspi 公式ルールQ&A）。BS30 では `027-2`・`031-1`・`031-2` が使う（BS29 N1 で実装済み）**:
- **【分散】編（汎用編 Q906〜Q917 全文）**:
- Q906: 【分散】ってどんな効果なの？ → 自分が相手のスピリット/アルティメット1体を対象としたマジックカードを使用したとき、効果の対象を【分散：＊】の＊で指定された数に増やす効果です。
- Q907: 相手のスピリット/アルティメット1体を対象としたマジックのバーストを発動したとき、【分散】は発揮できる？ → いいえ、できません。バースト発動や、バースト効果でメイン/フラッシュ効果を発揮することは、「マジックカードの使用」ではありません。
- Q908: 相手のスピリット/アルティメット1体を対象としたマジックの対象を【分散：2】で2体にしたとき、スピリット1体とアルティメット1体を対象にできる？ → はい、できます。
- Q909: マジックの【連鎖】で発揮する効果に、【分散】は発揮できるの？ → いいえ、発揮できません。
- Q910: 「BS01-125 デッドリィバランス」や「BS26-074 コアドレイン」など、相手のスピリット1体と書かれていない効果に、【分散】は発揮できるの？ → いいえ、発揮できません。
- Q911: 【分散:2】があるとき、「BS04-094 ダンスマカブル」を使用したら、手札を1枚破棄すれば相手のスピリット2体からコアを1個ずつトラッシュに置くことができるの？ → いいえ、できません。相手のスピリット2体を対象に選べますが、トラッシュに置くコアの数は破棄した手札1枚につき1個です。
- Q912: 【分散:2】があるとき、「BS18-076 クリスタルクラック」を使用したら、どのように解決するの？ → 相手のスピリット2体のコアをそれぞれ1個だけになるように相手のトラッシュに置きます。
- Q913: 【分散:2】があるとき、「BSC16-038 ディーバメドレー」の効果は、「相手のスピリット2体をデッキの下に戻す」または「自分のトラッシュのコア1個をボイドに置くことで、Lv3の相手のアルティメット2体をデッキの下に戻す」のどちらかを選んで発揮できるの？ → はい、その通りです。
- Q914: 「BS31-111 火球アタック」など、条件を満たして対象が2体以上に増えてしまった効果に、【分散】は発揮できるの？ → いいえ、発揮できません。
- Q915: 「BS24-104 バインディングクリーパー」で自分のアルティメットがいたり、「BS35-102 風雷破」でソウルコアを使用した場合など、条件を満たして対象に、「相手のスピリット1体」などが追加された場合、【分散】は発揮できるの？ → いいえ、対象が追加されたことで、同時に2体以上を対象にとる効果になるので、は発揮できません。
- Q916: 「BS13-080 クレッセントハウリング」や「BSC22-143 ドリームリボン」など、「その後」や「効果発揮後」など対象を取るタイミングが違う場合、それぞれで【分散】は発揮できるの？ → はい、その通りです。
- Q917: 「BS27-078 ライトニングポイズン」のような、破壊する対象と、カードを移す対象など、同時でも違う効果の場合、それぞれで【分散】は発揮できるの？ → いいえ、同時に相手のスピリット2体以上を対象にとっているので、は発揮できません。
2. `X04-3`・`043-3`・`045-3`・`048-3`・`050-3`・`X07-3`・N2（XUトリガー。ULTIMATE_PLAN C14 の段6）: 「Uトリガー後、自分のライフが3以下なら、さらに、XUトリガーを行う」は、Uトリガーの段6で行う。ライフの判定は段6の時点（`050-3`・`X07-3`）。`X04-3` は XU を行う時点でこのアルティメットがまだフィールドにいることが要る（読み。C14 に明記は無い。C10 の類推）。XU のヒット効果は `X04-4`（相手のスピリット1体を破壊することで、このアルティメットは回復する）・`043-4`（相手のスピリット/アルティメット1体のコアすべてをリザーブへ）・`045-4`（相手のスピリットとアルティメットすべてを疲労させる）・`048-4`（相手のアルティメット1体を手札に戻すことで、このアルティメットは回復する）・`050-4`（自分のトラッシュのコア2個を自分のライフに置き、このバトルの間、相手のスピリットすべての BP を -10000 する）・`X07-4`（コスト7以下の相手のスピリットとアルティメット1体ずつを破壊する）で、ヒット札の決定・ヒット効果・ヒットボーナスの段は Uトリガーと同じ。
3. `075-1`（【トリガーカウンター】と XU）: 【トリガーカウンター】は相手のUトリガー（XU も）のヒットが決まった後、ヒット効果の対象を選ぶ前のタイミング（段3。C6）で、手札のこのカードを任意で通常のコストを払って使う。その間でアルティメット側がフラッシュで応じる時間は無い。ヒットしたカードが紫のカード（多色で紫を含んでもよい）なら、そのUトリガー全体をガードとする（`guardIfHitCard:{color:"purple"}`。ダブルヒットなら使う側がヒット札から1枚選ぶ：C8）。
4. `032-1`（ガードの言い方）: 「ガードされる」はコスト比較で外れることも含むか（Q5231）。黄の「確かめたいこと」に残る。
5. `033-1`（戻すタイミング）: 「戻す」は解決のとき、破棄の途中で行う。`onMilledFromDeck` の出来事は Uトリガーでは出ない（C2）。
6. `037-1`（宣言の可否）: 疲労状態のときにフラッシュの発揮の宣言ができるか。Q5240 の原文は未確認。
7. `052-3`（多色シンボル）: 2色以上のシンボルを持つスピリットは合計2つか色ごとに2つか、どの色が残るか。`symbolFix`（シンボルを◯つにする固定。対象は「系統：異合の自分のスピリット」・色は各スピリットが持つ色・数は2）で書く。
8. `053-3`（複数枚置いたときの系統の決め方）: WU などで複数枚置いたとき、ヒットした札のうち1枚を自分が選んでその系統を使う（Q875 に準じる読み）。置いたカードを誘発の引数で運ぶ。
9. `X08-4`（線引き）: タイミングの無い継続効果と、合体なしでも起きるタイミングのだけが使える、という線引きは決着済み（Q20532・確定規則。2026-12-10 Claude が判定）。F9・F10 の付与の範囲はこの読みで決まる。
10. `064-3`（`levelAs` のバトル単位の絞り）: 既存の `levelAs` は `phase:"attack"` の形しかなく、バトルの間だけに絞る前例は data/cards に無い（`triggered` の中身としての `levelAs` は0件）。「合体しているホスト」の絞りを付け、アタック時に発揮してバトルの間だけ適用する書き方を実装役が確認する。足りない部品なし（`levelAs` 自体は既存。手本 `BS25-050-e1`・`BS29-036-e1`）。
11. `081-1`（すでにバトル中のアルティメット）: すでに宣言したアタック・ブロックは止めない。`timedEffect`（`cantAttack`／`cantBlock`。対象は全アルティメット・系統「天霊」を持たないものに絞る。手本 `BS02-110-e1`）で書く。
12. `007-1`（召喚条件に数える置き換え）: 効果による召喚でも召喚条件に数える（BS27-074-1 と同じ読み）。数える体数を3、数える中身を「このスピリット自身の色・系統・コスト」にする。
13. `046-2`・F11（ヒット数に応じた BP+）: F11 の書き換えで置く時点で `amount: 5000 × ヒット数` へ解決するが、期間は `duration:"battle"` のままバトルの間だけ BP+ することを確認する。
14. PLAN の手本引用の訂正（この PR で PLAN 側を直し済み。残るのは参照の読み方だけ）:
- `066-1` は `BS06-073-e1` 型の `drawStepBonus`（`BS24-085-e2` は `step` `step:"draw"` のドロー効果で `drawStepBonus` ではない）。
- `082-1` の【トリガーカウンター】の手本は `SD26-015-e1`（`BS20-013-e2` はブロック時の `removeCores`）。
- `048-2` の `unblockableBy` の手本は `BS26-X01-e1`（`BS27-X01-e1` は【毒刃】の `placeUnder`）。
- `054-2` のヒット効果内 `simultaneous` の手本は `BS25-X06-e1`。
- `012-1` のトラッシュ→無償召喚の手本は `BS05-004-e1`・`BS06-X22-e1`（【U抜刀】のカードは `CP14-X14R`）。`CP14X16-4` の合体アタック時の手本は `CP14-X14R-e2`。
- 白の `046-3`・`048-4`・`079-3` の `untap` は `refresh`。
- `BS29-057-2`・`BS29-056-2`・`BS29-061-2`・`BS24-023-2`・`BS03-121` は効果 id ではなく行・節への参照（`BS24-023-2` ＝ `BS24-023-e2`。`BS03-121` の効果 id は旧形式の `e1`）。
15. 手本の効果 id（上の表と §1・§3 の記述）は `data/cards` に実在することを機械確認済み: `BS01-099-e2`・`BS02-026-e1`・`BS02-034-e2`・`BS02-043-e1`・`BS02-110-e1`・`BS04-086-e1`・`BS04-094-e1`・`BS05-004-e1`・`BS05-030-e1`・`BS05-055-e2`・`BS06-073-e1`・`BS06-X22-e1`・`BS07-045-e1`・`BS07-058-e1`・`BS07-X28-e1`・`BS07-X28-e2`・`BS08-062-e2`・`BS08-X29-e1`・`BS11-055-e2`・`BS12-006-e1`・`BS12-009-e1`・`BS12-016-e1`・`BS13-008-e2`・`BS13-047-e2`・`BS13-077-e1`・`BS14-032-e3`・`BS16-008-e1`・`BS16-083-e1`・`BS19-065-e1`・`BS20-030-e1`・`BS20-031-e1`・`BS22-002-e2`・`BS23-013-e1`・`BS24-023-e2`・`BS24-028-e3`・`BS24-039-e2`・`BS24-039-e3`・`BS24-048-e2`・`BS24-079-e2`・`BS24-094-e1`・`BS24-097-e1`・`BS25-003-e1`・`BS25-003-e4`・`BS25-008-e1`・`BS25-008-e2`・`BS25-010-e3`・`BS25-015-e2`・`BS25-034-e1`・`BS25-041-e2`・`BS25-050-e1`・`BS25-060-e1`・`BS25-080-e1`・`BS25-X02-e2`・`BS25-X06-e1`・`BS26-003-e1`・`BS26-003-e2`・`BS26-046-e1`・`BS26-046-e2`・`BS26-046-e3`・`BS26-064-e1`・`BS26-X01-e1`・`BS27-010-e1`・`BS27-048-e1`・`BS27-X04-e2`・`BS28-001-e1`・`BS28-008-e1`・`BS28-034-e1`・`BS28-042-e1`・`BS28-069-e1`・`BS28-X03-e1`・`BS28-X08-e1`・`BS29-002-e1`・`BS29-004-e1`・`BS29-007-e1`・`BS29-008-e1`・`BS29-020-e1`・`BS29-021-e1`・`BS29-031-e2`・`BS29-036-e1`・`BS29-042-e1`・`BS29-049-e1`・`BS29-067-e1`・`BS29-071-e2`・`BS29-074-e1`・`CP14-X03-e1`・`CP14-X11-e2`・`CP14-X12-e2`・`CP14-X14R-e2`・`P13-01-e2`・`P14-41-e1`・`SD26-015-e1`・`SD28-003-e2`・`SD28-004-e2`・`SD28-007-e1`。
