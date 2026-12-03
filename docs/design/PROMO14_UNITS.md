# PROMO14 の実装単位（色でなく「同じ表記・同じ処理」でまとめた）

- 材料は docs/design/PROMO14_PLAN_P14.md・docs/design/PROMO14_PLAN_SJ.md（処理順の表。読みは確定済み）と ng_PROMO14.md（同じ文面の実装済みカード）。欄・部品の有無は server/src/types/*.ts・server/src/logic を grep して確認した。
- 処理順の表は BS25 の実装前に書かれた。BS25 で足した部品（ownUTriggerHit・atBattleEnd・setBurstFromHand・shorai・onVanish・lastMilledHasUltimate など）も既にある。表が「無い」と書いた候補の多くは既存の器で書ける（§3 参照）。
- 節の番号は PLAN の表の行（例: 16-2 ＝ P14-16 の2文目）。

## 1. 部品の表

### 既存で書ける（器と手本の効果 id・使う節）

| 部品 | 器・手本の効果 id | 使う節 |
| :-- | :-- | :-- |
| アルティメットがいる／コアの行き先変更 | if ownSpiritMatches kinds ultimate＋removeCores to:"trash"／"reserve" の分岐 | 01-1・02-1・24-2・41-1 |
| 破壊されたスピリットのコストを枚数に | discard countCounter:"lastCost"（BS07-X28-e3 と同じ形） | 06-2 |
| 破壊時の手札戻り（待機の切替） | reviveOnDestroy revived:{toHand:true}＋then draw | 05-1 |
| BP予算つき破壊 | destroy budget:{by:"bp"} | SJ14-22-1 |
| 連鎖（[赤]・[赤][赤]・[緑]） | sequence＋if rensa cond ownColorSymbols | 03-2・28-2・37-2 |
| 相手のスピリット発生源の効果を受けない | immunityGrant／immuneToEffects from opponent against spirit | 04-2 |
| 【超装甲】の付与 | keywordGrant superArmor colors | 10-1・35-2 |
| マジックのモード選択 | chooseActionMode | 11-1・PB15-02-1 |
| ライフ条件つきコア・無償召喚 | placeCores condition ownLifeAtMost／summon condition | 12-1・X05-2・X06-2 |
| 【招雷】 | keyword shorai shoraiCosts（BS25-045-e1） | 13-1 |
| ブレイヴだけを破壊 | pay（手札1枚破棄）→ destroyBrave | 14-1・41-1 |
| Uトリガー（ヒット効果・クリティカルヒット） | uTrigger hit・hitBonus pick（SD22-X01） | 07-3・15-2・15-3・X02-3・X03-3・X04-3・SJ14-26 |
| ネクサス配置時・アタックステップの常時BP+ | triggered onDeploy／aura phaseTurn | 08-1・08-2・34-2・SJ14-04-3・SJ14-07-3・EX13-01-1・EX13-04-2 |
| 手札全体の耐性 | globalConstraint handImmuneForPid | 21-1 |
| マジック無色 | ownMagicColorless＋phaseTurn | 21-3 |
| 【強襲】 | keyword kyoshu count＋pay exhaust nexusOnly then refresh limitByKeyword | 22-1・X04-2 |
| 破壊できたらBP+ | sequence＋if last で timedEffect bp | 22-3 |
| 【抜刀】 | summon declinable from:"hand" bravesOnly familyFilter 剣刃 combinableWithSelf | 23-1・35-1 |
| 合体中ブレイヴの系統条件 | TargetFilter braveFamily（BS22-0508） | 23-2 |
| このスピリット以外の系統BP+ | aura bp ownAll filter family＋excludeSelf | 24-1・27-2・31-1・X01-2 |
| 三龍神のUトリガーヒットで回収 | fieldEvent ownUTriggerHit subjectFilter＋moveCards trash→hand | 25-2・39-1 |
| 【スピリットソウル】 | symbolWhenSummoning | 26-1・38-2・SJ14-23-2 |
| Lv 比べでブロックされない | constraintGrant unblockableBy filter level | 26-2・SJ14-26-4 |
| 合体スピリットの疲労・破壊 | exhaust filter combined／destroy filter combined | 28-1・EX13-02-2 |
| デッキ破棄禁止 | globalConstraint noDeckMill | 29-1 |
| バースト破棄＋セット条件 | discard from:"burst"＋condition ownBurstSet | 29-2・EX13-11-2 |
| バースト（破壊されたカード自身を無償召喚） | burst ownSpiritDestroyed byOpponentEffectOnly subjectKinds ultimate destroyedAsTarget＋moveCards onlyEventCard dest:"summon" | 30-1〜30-3 |
| 破壊時ドロー | triggered onDestroy＋draw | 40-2 |
| 相手の効果で破壊されたら残る | reviveOnDestroy when byOpponentEffect revived（SD26-011・BS22-041） | 34-1・42-3・SJ14-08-3 |
| 合体アタック時のBP+・ドロー | triggered onAttack whileCombined＋timedEffect bp duration battle／draw | 17-2・37-1・41-3・SJ14-11-1・SJ14-17-2・SJ14-17-3 |
| ブロックされたときの誘発 | ownSpiritBlocked＋partnerFilter／subjectFilter | 18-1・19-2・EX13-03-1・PB15-03-3 |
| アルティメットの召喚誘発 | ownSpiritSummoned subjectFilter kinds ultimate | 18-2 |
| バトル中のBP+（バトル相手がアルティメット） | aura filter inBattle＋条件（SD24-004-e3 の partnerFilter 型。要確認） | 19-1 |
| お互いのスピリット疲労 | exhaust all anySide | 20-1 |
| 指定してブロック不可 | timedEffect cantBlock duration battle | EX13-05-1 |
| 【神速】 | keyword soku | 36-1・EX13-10 |
| アタックステップ中の召喚の条件 | IfCond ownAttackStepNow／opponentAttackStepNow の anyOf | 36-2 |
| トラッシュから名前で回収 | moveCards from trash pick nameIncludes／name count:"all" | 24-2・38-1・X05-1・X06-1 |
| 究極シンボルを色としても扱う | ultimateSymbolAs（effectDefContinuous） | X02-2・X03-2 |
| 強制ブロック（アルティメット込み）＋スピリットにブロックされたら | uTrigger hit opponentMustBlock includeUltimate＋grantTrigger onBlocked（SD25-005-e2） | X02-3・SJ14-01・SJ14-02・PB15-03-2 |
| 30体破壊・Lv数だけ破壊 | destroy count 30／countCounter selfLevel | X07-1・EX13-06-2 |
| 手札から名前入りの破壊で無償召喚 | freeSummonFromHandOnOwnSpiritDestroyed filter nameContains kinds＋byOpponent | SJ14-02-2・SJ14-16-1 |
| 破壊されたらライフにコア | fieldEvent ownSpiritDestroyed subjectFilter nameContains＋placeCores void→life | SJ14-03-3・EX13-03-2 |
| 系統のアタック誘発で除去 | fieldEvent anySpiritAttacked subjectFilter（BS12-X02-e2・BS19-086-e2） | SJ14-05-3・SJ14-06-3・SJ14-14-1 |
| 条件つきBP+（名前） | aura condition ownSpiritMatches（対象がいなければ空振りで条件不要） | SJ14-14-2・SJ14-13-3 |
| 合体時【重装甲】 | keywordGrant／BS12-055・BS18-X04（重装甲:∞） | SJ14-18-2・SJ14-20-3・SJ14-25-3・EX13-13-2 |
| 合体時BP+を0として扱う（マジック解決中） | timedEffect [{braveBpBonusZero}] duration:"effect" | SJ14-15-1 |
| バトル終了時の予約＋手札のバーストをセット | atBattleEnd＋setBurstFromHand ask（BS14-X04-e2） | SJ14-21-3・SJ14-24-3 |
| バースト条件「相手のスピリット/アルティメットのアタック後」 | burst event anySpiritAttacked subjectSide opponent subjectKinds（BS15 前例） | SJ14-24-1 |
| BP比べ相手だけを破壊したら | battleWon／ownSpiritBattleWon（BS02-041） | SJ14-10-3・SJ14-16-3 |
| ヒット札コスト分岐 | SD24-008 型の uTrigger hit 分岐 | SJ14-26-2・SJ14-26-3 |
| 「AすることでB」のブレイヴ無償召喚 | destroy＋summon bravesOnly（BS23-005 の batto 型） | SJ14-27-2 |
| 【粉砕】で破棄した札の内容を見る | fieldEvent ownFunsaiMilled＋condition lastFunsaiHasBurst→discard from:"burst" | EX13-09-2 |
| シンボル2つ以上のアタック制限 | globalConstraint attackOncePerTurnBySymbolCount（BS13-068） | EX13-04-1 |
| 破壊したらドロー | destroy drawPerDestroyed（PX07-e3） | EX13-07-1 |
| 疲労させたら無償召喚 | exhaust＋summon declinable costFilter（「疲労したとき」は解決時点判定） | EX13-08-1 |
| バースト発動後の追加効果 | burst sequence summon＋timedEffect（BS14-X04＋P063） | EX13-12・SJ14-21-2・SJ14-22-2・SJ14-23-1・SJ14-25-2 |
| 疲労状態でブロック | constraint canBlockWhileRested（P063-e4） | EX13-12-3 |
| ソウルコアを支払いに使ったか | IfCond summonPaidWithSoulCore（control.ts が読む） | PB15-01-2 |
| ソウルコアのコスト支払い | pay cost soulCoreToTrash | PB15-01-3 |
| ブロッカーのコスト分破棄 | mill countCounter blockerCost | PB15-03-3 |
| デッキ破棄が0枚だった誘発 | fieldEvent ownDeckMillPrevented（BS19-X06） | PB15-04-2 |
| 効果すべてを失う（ターン） | designate＋timedEffect [{vanillaAs}] duration:"turn" target:"lastTargets"（付与の阻止は要確認） | 27-3 |
| 色指定してシンボル追加 | activated timing main＋declare what color＋symbolAddGrant phaseTurn | 33-1・33-2 |

### 既存の器に欄を1つ足せば書ける

| 部品 | 器・足す欄 | 使う節 |
| :-- | :-- | :-- |
| F1 BP予算つきバウンス | return に budget:{by:"bp"}（effectAction.ts。destroy の budget と同じ形） | 04-1 |
| F2 Lvコスト+2の期間（このターン） | levelCostMod に duration/phaseTurn（effectDefCost.ts） | 32-2 |
| F3 UトリガーBP破壊上限の期間つき加算 | destroyBpThresholdBonus を triggered onAttack から期間つきで与える形（effectDefContinuous.ts＋effectAction.ts） | SJ14-27-3 |
| F4 フィールド体数上限の召喚制限 | maxSpiritsOnField に side（相手のみ）・kinds（スピリット/アルティメット合計）・効果による召喚も含む・condition（詩姫3体以上）（globalConstraint.ts） | 27-1 |
| F5 相手の効果では手札/デッキに戻らない | cantBounce に「発生源の持ち主から見た相手の効果だけ」の欄（globalConstraint.ts。target で nameContains リューマンは既に書ける） | 25-1 |
| F6 ブレイヴ2つまでの合体（色・名前条件） | combineLimit に合体できるブレイヴの色・カード名フィルタ（constraintDef.ts。BS13-X01 は条件なし） | X01-1・SJ14-16-2 |
| F7 残るのコストにブレイヴ無償召喚 | reviveOnDestroy の cost に「手札から系統指定のブレイヴを無償召喚」（effectDefTrigger.ts） | 17-1 |
| F8 消滅待機でも残る | reviveOnDestroy を onVanish の待機でも通す（effectDefTrigger.ts＋logic/removal。BS25 F19 の onVanish は既にある） | 21-2 |
| F9 常時の「破壊されない」（原因を問わず） | immunityGrant against:"destroy" に BP比較も含む欄（effectDefContinuous.ts。timedContent indestructible は battle 期間だけ） | 32-4・44-1 |
| F10 相手はターンに1回しかマジックを使用できない | magicRestriction に side:"opponent"・condition（闘神/獣頭がいる間）・phaseTurn（effectDefContinuous.ts。oncePerTurnAll はお互い） | SJ14-09-3 |
| F11 自分の効果で相手のデッキのマジックが破棄された | lastMilledHasMagic を opponentDeckMilled＋bySelfEffectOnly でも使えるように（effectDefTrigger.ts） | PB15-03-1 |
| F12 出来事の主体への期間つき効果 | timedEffect の target に "eventTarget"（effectAction.ts） | 39-1・PB15-04-2 |
| F13 回復させた個体の参照 | refresh の対象を記録して timedEffect target:"lastTargets" で使う欄（effectAction.ts） | SJ14-19-2 |
| F14 手札/トラッシュの2ゾーンから無償召喚 | summon/moveCards の from に "handOrTrash"（effectAction.ts） | X05-2 |
| F15 トラッシュロックの期間 | trashFrozen を期間つき（アタックしている間）で使える形（globalConstraint.ts／timedContent） | PB15-04-3 |
| F16 シンボル2つ以上のアタック制限 | attackOncePerTurnBySymbolCount に「ちょうど2つ」でなく「2つ以上」（constraintDef.ts） | EX13-04-1 |

### 本当に新しい部品（設計の3原則に従う）

| 部品 | 置くファイル・関数 | 使う節 |
| :-- | :-- | :-- |
| N1 【オンステージ】（アタックのかわりにデッキ下へ戻す＋手札/手元から名前・系統指定の無償召喚＋ドロー） | types/keyword.ts＋logic/keywords/onstage.ts（新）。3枚で共通 | 16-2・40-1・42-2 |
| N2 手札/トラッシュからカード名指定2枚を同時無償召喚（[獣竜アルドゥーム]と[鳥竜エルドゥーム]1枚ずつ） | types/effectAction.ts の summon 拡張＋logic/summon.ts（F14 の上に「2枚・ペア指定」を足す） | SJ14-12-2 |
| N3 自分のスピリット/アルティメットのコスト合計のカウンタ | types/effectCounter.ts に ownSpiritsCostTotal（IfCond count で使う） | X07-2 |

## 2. 単位の表

smoke の part 番号は 1190 から順に。P14-01〜06・08 は data/cards/PROMO14-d0.json（効果が空）の書き換え。

| 単位 | カード | 新しい部品 | データのファイル | smoke part |
| :-- | :-- | :-- | :-- | :-- |
| u01 d0 の書き換え（赤紫緑白黄青） | P14-01・02・03・04・05・06・08 | F1 | data/cards/PROMO14-d0.json（書き換え） | 1190 |
| u02 黄の詩姫とオンステージ | P14-12・16・26・27・31・40・42・47 | N1・F4 | data/cards/PROMO14-u02.json | 1191 |
| u03 白紫の耐性と残る | P14-10・14・24・29・30・32・34・44 | F2・F9 | data/cards/PROMO14-u03.json | 1192 |
| u04 残るのコストと合体 | P14-17・19・21・22・23・28・35・37・38 | F7・F8 | data/cards/PROMO14-u04.json | 1193 |
| u05 赤のアルティメット | P14-07・15・39・43・46・X01・X02・X03・X04・X07 | F6・N3・F12 | data/cards/PROMO14-u05.json | 1194 |
| u06 マジック・起動・導き手 | P14-11・13・18・20・33・36・41・45・X05・X06 | F14（P14-45 は効果なし。staging から写すだけ） | data/cards/PROMO14-u06.json | 1195 |
| u07 SJ14 のアルティメット（既存だけ） | SJ14-01〜11（11枚） | なし | data/cards/PROMO14-u07.json | 1196 |
| u08 ドゥームとセイクリッド | SJ14-12・13・14・15・16・17・18 | N2・F6 | data/cards/PROMO14-u08.json | 1197 |
| u09 SJ14 のスピリットとマジック | SJ14-19〜29（11枚） | F3・F13 | data/cards/PROMO14-u09.json | 1198 |
| u10 EX13（既存がほぼ全部） | EX13-01〜13（13枚） | F16 | data/cards/PROMO14-u10.json | 1199 |
| u11 PB15（ソウルコアとゴールデンハンマー） | PB15-01・02・03・04 | F11・F12・F15 | data/cards/PROMO14-u11.json | 1200 |

同型の塊（ng_PROMO14.md）の割り振り: 北斗6枚（SJ14-04〜09）は u07。オンステージ3枚（P14-16・40・42）は u02。X02/X03 は u05。X04/SJ14-21 は u05/u09。PB15-04/SJ14-28 は u11/u09。

## 3. 確かめたこと（表が「無い」と書いたが既存で書けた候補）

grep は server/src/types/*.ts（欄の定義）と data/cards（使用例）に対して行った。

1. P14-02「この効果でリザーブに置かれるコアはトラッシュへ」: coresToOpponentReserveGoToTrash（場全体）でなく、removeCores の to:"trash" 欄と if（アルティメットがいるか）の分岐で書ける。`grep -n 'type: "removeCores"' effectAction.ts` → `to?: "reserve" | "trash" | "void" | "life"`。
2. P14-06-2「破壊されたスピリットのコストと同じ枚数」: EffectCounter に lastCost（直前に動いたカードの印刷コストの合計。effectCounter.ts:39）。手本 BS07-X28-e3（destroy→discard countCounter:"lastCost"）と同じ形。
3. SJ14-02-2・SJ14-16-1「手札から、名前入りの自分のスピリット/アルティメットが相手に破壊されたとき無償召喚」: kind freeSummonFromHandOnOwnSpiritDestroyed（effectDefTrigger.ts:189）が filter（TargetFilter は nameContains・kinds を持つ）＋byOpponent でそのまま書ける。
4. SJ14-08-3「疲労状態でフィールドに残る」: reviveOnDestroy revived:{rested:true}（SD26-011-e1・BS22-041-e3 が同じ文）。BS24-033（回復状態）との差分は欄でなく revived の値。
5. SJ14-15-1「合体時BP+を0として扱う」: timedContent に braveBpBonusZero、timedEffect の duration に "effect"（マジックの解決中）がある。globalConstraint 版（常時）もあり。
6. SJ14-21-3「バトル終了時の予約＋手札のバーストをセット」: atBattleEnd（effectAction.ts:174）と setBurstFromHand（BS14-X04-e2）が両方ある。
7. SJ14-24-1「バースト：相手のスピリット/アルティメットのアタック後」: burst の event は FieldEvent を流用し、BS15 に「相手のスピリットのアタック後」＝event anySpiritAttacked＋subjectSide opponent の前例。subjectKinds でアルティメットを足す。
8. EX13-09-2「【粉砕】でバースト効果持ちを破棄したら相手のバーストを破棄」: ownFunsaiMilled＋condition lastFunsaiHasBurst（effectDefTrigger.ts:297）＋discard from:"burst"（SD20-007）。
9. PB15-01-2「召喚コストに[ソウルコア]を使用していたら」: GameState.summonPaidWithSoulCore を IfCond が読む（logic/actions/control.ts:353）。
10. PB15-01-3「リザーブの[ソウルコア]をトラッシュに置ける」: pay の cost に type:"soulCoreToTrash"（effectAction.ts:94）。
11. PB15-03-3「ブロックしたスピリット/アルティメットのコスト1につき破棄」: EffectCounter blockerCost（effectCounter.ts:71。PX13）。
12. P14-X02-2・X03-2「究極シンボルを赤/青としても扱う」: kind ultimateSymbolAs（effectDefContinuous.ts:420）。
13. P14-X05-1「トラッシュのこのカードを枚数ぶん戻す」: moveCards from:"trash" pick:{name: 自身のカード名} count:"all"（CardPick に name・nameIncludes、moveCards に count:"all"）。
14. P14-36-2「アタックステップ中に召喚された」: IfCond に ownAttackStepNow・opponentAttackStepNow（effectAction.ts:39・52）。anyOf で「お互いの」。
15. P14-32-3「ヒット札がスピリットカードなら」: uTrigger の hitBonus pick（SD22-X01。BS25_UNITS の X03-3 と同じ）。
16. EX13-06-2「Lv1につき破壊」: EffectCounter selfLevel（BS09-018「Lvと同じ個数」）。
17. P14-27-3「効果すべてを失い、新たに得ることもない」: designate（recordTargets）＋timedEffect [{vanillaAs}] duration:"turn" target:"lastTargets"。ただし「新たに得ることもない」（付与の阻止）は instIsVanilla の判定が付与済み効果も消すか、実装時に確認する。
18. PB15-04-2「デッキ破棄が0枚だったらブロックされない」: fieldEvent ownDeckMillPrevented（BS19-X06）が「自分の効果による相手のデッキ破棄が1枚も破棄できなかったとき」そのもの。付与は F12（timedEffect target:"eventTarget"）。
19. SJ14-13-3「ドゥームに赤シンボルを追加」: symbolAddGrant target:"ownAll" filter:{nameContains:"邪神龍ドゥーム・ドラゴン"}＋phaseTurn。ドゥームがいなければ対象0で自然に不発なので「いる間」の条件は不要。
20. P14-33「疲労させて色を指定しシンボル追加」: activated timing:"main"＋declare what:"color"（BS09-081-e1）＋symbolAddGrant phaseTurn（BS22-010-e1）。
21. SJ14-14-2「ドゥームがいる間BP+10000」: aura condition ownSpiritMatches（auraCondition.ts。nameContains は TargetFilter 側）。
22. P14-X01-1・SJ14-16-2 の「ブレイヴ2つまで合体」の上限自体: constraint combineLimit（BS13-X01。constraintDef.ts:27）。色・カード名の条件だけ F6 で足す。
23. P14-29-2・EX13-11-2「バーストを破棄する」: discard from:"burst"（effectAction.ts:105）。

実装時に確認する（判断しない）:

- 19-1「アルティメットとバトルしている自分のスピリットすべてをBP+5000」: aura の filter にバトル相手の種別（partnerFilter 相当）が書けるか。書けなければ欄が1つ要る。
- 27-3 の付与の阻止（上記 17）。
- F12 の eventTarget は 39-1（ヒットしたアルティメット自身）と PB15-04-2（破棄を起こしたスピリット）で同じ欄で済むか。
- u07 の SJ14-02-2 は破壊待機の個体が召喚条件の赤スピリットに数えられるか（待機は体数に数える既存規則に任せる）。
