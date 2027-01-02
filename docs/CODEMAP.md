# ヘルパーの索引（自動生成：`npm run codemap`。手で編集しない）

export されている関数・定数・型の置き場。名前で引いて、ファイルが分かったら `grep -n` で行に届く。

## shared/banTimeline.ts

- `BanHistory`（型）
- `BanStatus`（型）
- `BanChange`（型）
- `TimelineEntry`（型）
- `buildBanTimeline`（fn）

## shared/block.ts

- `blockRequiredCount`（fn）：このアタッカーをブロックするのに必要なブロッカーの体数（blockRequiresCount）。
- `blockMinLevelSum`（fn）：このアタッカーをブロックするのに必要なブロッカーのLv合計（blockRequiresCount の minLevelSum）。
- `blockPayCost`（fn）：このアタッカーをブロックするのに払うコスト（制約 blockPayCost の合計）。
- `blockReserveTollCounts`（fn）：このアタッカーをブロックするのにリザーブから置くコアの数（トラッシュ行き・ボイド行き別。制約 blockReserveToTrash）
- `blockReserveToTrashCount`（fn）：このアタッカーをブロックするのにリザーブから置くコアの合計数（トラッシュ行き＋ボイド行き。制約 blockReserveToTrash）
- `blockReserveTollReason`（fn）：ブロック時のリザーブ支払い（常在 blockReserveToTrash＋期間つき blockCost reserveCoreToTrash）が足りるかの共通判定。
- `blockFieldCoreTollCount`（fn）：blockCost fieldCoreToTrash（BS25-015）の合計個数。ブロックの追加コストなので、義務ブロックの判定でも
- `BlockDestroyToll`（型）：ブロック時の「自分のスピリット1体破壊」の1体ぶんの明細（期間つき timedContent blockCost destroyOwnSpirit と
- `blockDestroyTolls`（fn）：blockCost destroyOwnSpirit／常在制約 blockDestroyOwnSpirit の「破壊1体ぶん」を count だけ並べたもの。
- `blockDestroyCostOf`（fn）：破壊コストの明細から combinedOnly / includeUltimates を読む
- `blockDestroyCandidates`（fn）：blockCost destroyOwnSpirit／blockDestroyOwnSpirit で破壊できるスピリット。破壊はアタッカー側の効果なので、【装甲】などで効果を受けな…
- `blockDestroyPayable`（fn）
- `blockHeavyExhaustTolls`（fn）：blockCost heavyExhaustOwnSpirit の「重疲労1体ぶん」を、記録の count だけ並べたもの（destroyOwnSpirit と同じ形。BS42-0…
- `blockHeavyExhaustRequired`（fn）
- `blockHeavyExhaustCandidates`（fn）：blockCost heavyExhaustOwnSpirit で重疲労させられるスピリット。ブロックするスピリット自身は除き、
- `blockHeavyExhaustPayable`（fn）：重疲労の支払いが全部まかなえるか（発生源ごとに候補がいて、候補の和集合が支払い数に足りるか。destroyOwnSpirit と同じ数え方）
- `SpiritCoreMoveToll`（型）：blockCost spiritCoreToVoid／spiritCoreToTrash の「スピリットのコア1個ぶん」。rec は発生源の記録
- `blockSpiritCoreMoveTolls`（fn）：記録の count だけ並べる。同じ内容から出た分は同じ参照（BS43-X02・Q7028〜Q7031。CB02-018・019・Q12917・Q12918）
- `blockSpiritCoreMoveRequired`（fn）
- `blockSpiritCoreMoveCapacity`（fn）：1体のスピリットから払えるコアの最大個数。[ソウルコア]はボイドに置けず（トラッシュには置ける）、ブロックするスピリット自身は消滅できない（Lv1維持コア以上を残す。Q7029）。
- `blockSpiritCoreMoveCandidates`（fn）
- `blockSpiritCoreMovePayable`（fn）：支払いが全部まかなえるか（画面・サーバー・AI で同じ関数を読む）
- `blockExhaustSpiritRequired`（fn）：このアタッカーをブロックするのに、ブロックするスピリット以外の回復状態のスピリット1体を疲労させる必要があるか（制約 blockExhaustSpirit・C15B-5 block…
- `blockExhaustSpiritCandidates`（fn）：制約 blockExhaustSpirit / blockExhaustOwnSpirit で疲労コストとして選べる自分のスピリット一覧。
- `blockSpiritCoreTolls`（fn）：制約 blockSpiritAllCoresToTrash の「支払い1回ぶん」を、効いている制約の数だけ並べたもの（発生源・個数つき）。
- `blockSpiritCoreRequired`（fn）
- `blockSpiritCoreCandidates`（fn）：blockSpiritAllCoresToTrash でコアをトラッシュに置けるスピリット。
- `blockSelfCoreTollReason`（fn）：ブロック自身のコア代償（blockRequiresSelfCoreToll・selfCoreToVoidToll・Q13447 消滅不可）の共有判定。
- `canBlock`（fn）
- `unblockableReason`（fn）：「ブロックされない」で blockerInst が attackerInst をブロックできない理由（無ければ null）。
- `matchesDirectedAttackFilter`（fn）：指定アタック（canDirectAttack）の対象条件に、指定された相手スピリットが合致するか。
- `mandatoryDirectAttackTargetIds`（fn）：必ず指定アタック（canDirectAttack.mandatory。X13-13）の指定先候補：指定できる相手のスピリット。mandatory でなければ空。
- `designatedBlockerIds`（fn）：BS31-004-1 で指定され、いまブロックできる防御側の個体 ID 列（宣言済みの個体は除く）。
- `mustBlockDuty`（fn）：「可能なら必ずブロックする」義務の共通判定（期間つき timedContent mustBlock と常在 constraint mustBlock）。

## shared/board.ts

- `BoardPlayer`（型）
- `Board`（型）
- `BurstEffectSuppression`（型）：バースト発動に紐づく一時的な効果発揮禁止（F5558-3。SD56-CP01 Q24290・Q24291）
- `EffectSourceContext`（型）：解決中の効果の発生源（サーバーの GameState.currentEffectSource のうち判定が読む分）。
- `deckCountOf`（fn）：デッキの枚数。クライアント（PlayerView）は deckCount、サーバー（PlayerState）は deck 配列から求める
- `tegamotoFaceDownCountOf`（fn）：裏向きの手元の枚数。クライアント（PlayerView）は tegamotoFaceDownCount、サーバー（PlayerState）は配列長から求める
- `countOfBoard`（fn）：カウントエリアのコア数（公開情報。PlayerState / PlayerView ともに count を持つ）
- `_GameStateIsBoard`（型）
- `_GameViewIsBoard`（型）

## shared/cardDb.ts

- `setCardLookup`（fn）：サーバーは GameState.getCard、クライアントは renderer.setCardDb 内の master を注入する
- `card`（fn）
- `isTokenCard`（fn）：トークンのカード（26RSD10-T001 等。「このカードはデッキに入れられない」）。場を離れるとトークン置き場へ戻り、どこのゾーンにも残らない

## shared/cost.ts

- `costModTotal`（fn）
- `reductionGrantSymbols`（fn）
- `canPayNexusCostByReserveOneCore`（fn）：BS42-095 トランプオブパイレーツ：このターン、手札のネクサスをリザーブのコア1個をトラッシュに置くことでコストを支払わずに配置できるか
- `canPayNexusCostByMill`（fn）：栄光の表彰台Lv1（kind:"nexusCostMillPay"）：ネクサスの配置コストを
- `canPaySummonCostByHandDiscard`（fn）：BS08ビクティム（kind:"summonCostHandDiscardPay"）：スピリットの召喚コストを
- `hasMagicFreeGrant`（fn）：マジック無償化（kind: "magicFreeGrant"）の判定。使用者pid自身のフィールドに、
- `findMagicFreeGrantSource`（fn）：hasMagicFreeGrant の実体。無償化を成立させている**発生源のinstanceId**を返す（無ければ null）。
- `findMagicFreeGrant`（fn）：無償化を成立させている発生源と、そのエントリ自体を返す（onUse の解決側が、
- `findAccelFreeGrant`（fn）：手札の【アクセル】無償化（magicFreeGrant の scope:"allAccelHand"／"allMagicAndAccelHand"。BS37-X05・BS39-X0…
- `accelCostReplace`（fn）：手札（指定があれば手元）の【アクセル】／【チェンジ】のコストと軽減シンボルの置換（kind:"accelCostMod" mode:"replace"。BS42-X02-2・CB0…
- `accelCostModTotal`（fn）：手札の【アクセル】／【チェンジ】の総コスト増減（kind:"accelCostMod" mode:"delta"。BS37-077-2・CB09-061）。
- `isSelfInBattle`（fn）：発生源自身が現在のバトルの当事者（アタッカー/ブロッカー）か。
- `findSokuFreeSummonSource`（fn）：【神速】での召喚の無償化（kind: "sokuFreeSummon"）の判定。フラッシュタイミングの手札からの召喚で、
- `ownFieldSymbolColors`（fn）：pidのフィールド（スピリット＋ネクサス）が持つシンボルの色集合（力奪う凱旋門のcolorLockOpponent判定用。
- `selfCostAsValue`（fn）：F6（BS31-020-1）・BS31-095-2：pid の zone（手札／トラッシュ）にあるカードのコスト置換値
- `zoneCardCostAs`（fn）：場の形は発生源が有効になった時点と入った時点の遅い方なので、場の形が必ず後か同時。よって
- `trashCardCostAs`（fn）
- `soulCorePaymentError`（fn）：F8（BS31-088-2・BS31-101-2）：「コストの支払いに[ソウルコア]を使用することで／使用していたら」
- `soulCorePaymentChoosable`（fn）：任意の「コストの支払いに[ソウルコア]を使用していたら」（IfCond {paidWithSoulCore}）を
- `onSummonMovesReserveSoulCore`（fn）：召喚時効果がリザーブの[ソウルコア]を動かすか（【封印】『召喚時』BS36-X02・BS37-X05）。
- `costSetOverride`（fn）：コスト置換（kind:"costMod"のmode:"set"）を求める。pid自身のeffectSources（フィールド＋
- `exTrashReductionCandidateIndices`（fn）：トラッシュのEXシンボル持ちカード（軽減に使える候補）のインデックス一覧。
- `exSymbolsOfTrashCard`（fn）：除外するトラッシュのカードのEXシンボルの色。もともとEXなら全シンボル、指定で扱うだけなら指定した1つ
- `validateExReductionTrash`（fn）：《継召》のEXシンボル除外軽減の検証とシンボル列の取得（召喚・マジック使用の共通処理）
- `selfSetCost`（fn）：「手札のこのカードを召喚する時、〜なら、コストNにする」が効いているときの N（召喚側が「ターンに1回」の記録に使う）
- `optionalSummonCosts`（fn）：「手札にあるこのカードはコストNとして召喚できる」（任意コスト変更。BS36 五賢龍帝）で選べるコスト値の一覧。
- `selfMillDeckSpec`（fn）
- `effectiveCost`（fn）
- `fixedMagicCost`（fn）：効果によるマジックの固定コスト支払い（軽減不可・余分コストは加算。F54B-14・BS54-047）
- `isOriginalSummonCost`（fn）：本来のコストを支払って召喚するか（BS36 五賢龍帝 Q5864・Q5870・Q5871、BS37-XX01 Q6084）。
- `handAbilityEffectiveCost`（fn）：【アクセル】・【チェンジ】など手札からコストを払って使う効果の実効コスト（Q1001・Q1005・FCB06-1/5）。
- `currentSummonCost`（fn）：召喚する時点のカードのコスト（軽減シンボルを当てる前の総コスト。effectiveCost の totalCost と同じ段）。
- `cantSummonByCostDenial`（fn）：cantSummonByCostForPid に掛かるか。掛かるなら理由、掛からなければ null。
- `magicFreeUseSurcharge`（fn）：globalConstraint "opponentSummonCostIncrease"：発生源の持ち主の**相手**が、条件を満たす
- `summonSurcharge`（fn）
- `magicSurcharge`（fn）：マジック使用時の余分コスト（asSurcharge:true。ソウルコア1個でコスト全額を払うときも余分コストは別に払う）
- `hasMagicSoulCoreOnlyGrant`（fn）：場の発生源から持ち主のマジック使用へ「自分の[ソウルコア]1個でコストすべてを支払える」を付与する（PX15-05）
- `canCastMagicBySoulCoreOnly`（fn）：マジックを[ソウルコア]1個でコスト全額支払いできるか（カード自身の soulCoreOnlyCast または場の magicSoulCoreOnlyGrant）
- `hasSummonSoulCoreAsTwo`（fn）：場の発生源から持ち主の召喚コスト支払いへ「[ソウルコア]1個を2コストとして支払える」が効いているか（BS35-076 竜骸山脈）
- `summonSoulCoreDiscount`（fn）：召喚コストの支払いに[ソウルコア]を使うとき、summonSoulCoreAsTwo で節約できるコア数（0 または 1）。

## shared/coverage.ts

- `setCoverageSink`（fn）
- `noteCoverage`（fn）：effect は __eid が刻まれたカードデータの効果エントリ（undefined なら記録しない）。
- `noteKeyword`（fn）：cardId の持つ【keyword】のエントリを記録する（level を渡すと、そのレベルで有効なエントリを選ぶ）
- `noteAction`（fn）
- `noteInstance`（fn）
- `noteGrantSource`（fn）：付与先に付与元の __eid を載せ、読む側の計測点で引けるようにする（alsoCostGrant のように付与元を残さない状態用）
- `noteGrantedFrom`（fn）：kind は付与元の kind（coverage:effects が計測点のある kind として数える）

## shared/deckEra.ts

- `EraDef`（型）
- `ERAS`（const）：BS・SD・BSC は番号の範囲で編に分ける（出典：バトルスピリッツ wiki「カードリスト/時期別」の期割り当て）。
- `AFTER_ERA_INDEX`（const）：上の表の最後の編より後の弾。「〜○○編」の範囲には入らない
- `AFTER_ERA_LABEL`（const）
- `OTHER_ERA_LABEL`（const）：BS・SD が無いデッキの区分名
- `eraIndexOfSeries`（fn）：弾コード（BS12・SD03・BSC15 等）が属する編の番号。判定できないものは null（その他）
- `eraIndexOfCardId`（fn）：カードID（BS12-001・P049・PX08 等）が属する編の番号。判定できないものは null（その他）
- `deckEraIndex`（fn）：デッキの環境区分 = 入っているカードのうち最も新しい編。判定できるカードが無ければ null（その他）
- `eraLabel`（fn）
- `groupByEra`（fn）：編ごとの見出しで分ける。見出しは編の古い順、「その他」は最後。空の編は出さない
- `EraRange`（型）：ランダム選択の範囲。「全区分」「〜○○編（それ以前全部）」「○○編のみ」
- `eraRangeValue`（fn）
- `parseEraRange`（fn）
- `eraRangeOptions`（fn）：範囲セレクトの選択肢（値と表示名）。「その他」と「最後の編より後」は全区分にだけ含まれる
- `eraInRange`（fn）
- `decksInEraRange`（fn）：範囲内の候補だけに絞る（「ランダム対戦する」の抽選で使う。#1281）
- `RandomScopeSettings`（型）：ランダム対戦の抽選範囲の指定（#1285）。
- `randomCandidates`（fn）
- `pickRandomDeck`（fn）：範囲内の候補から1件選ぶ。候補が2件以上あれば現在のデッキを避ける。候補0件は null

## shared/deckLimit.ts

- `MAX_COPIES`（const）
- `deckCopyLimit`（fn）

## shared/fixedChoices.ts

- `FIXED_CHOICES`（const）：サーバーが選択待ちで送る、決まった文の選択肢。サーバーへ返す値は日本語のままで、画面のボタンの文字だけを訳すために並べる（docs/design/LOCALIZATION.md §…

## shared/handBurstEffect.ts

- `handBurstEffectDenial`（fn）：使えない理由（使えるなら null）。コストを払えるかは含まない。
- `noteHandBurstEffectUsed`（fn）：計測点（サーバーが実際に発揮したときだけ呼ぶ。判定関数はクライアントからも呼ばれるため noteCoverage をここに置かない）

## shared/i18n.ts

- `Lang`（型）
- `LangData`（型）
- `setLang`（fn）
- `lang`（const）
- `messageKey`（const）
- `tr`（fn）
- `trText`（const）：表に入っている文字（色の名前など）を引く。検査は集められないので、表の側を MESSAGE_TABLES（scripts/i18n-check.ts）に載せる
- `cardName`（const）
- `cardText`（fn）
- `registerCardNames`（fn）：英語名はカード番号で持っているので、文の中の日本語名から引けるようにする。カードの一覧を読んだあとに呼ぶ
- `trMessage`（fn）

## shared/keywords.ts

- `KeywordGrantForm`（型）：キーワード付与（kind:"keywordGrant"）の形（#1274。validate-cards がこの分類で検査する）
- `KeywordVisualStyle`（型）：キーワードごとの専用演出スタイル定義
- `KeywordVfxDef`（型）
- `KeywordEntry`（型）
- `KEYWORD_REGISTRY`（const）
- `Keyword`（型）
- `GrantableKeyword`（型）：kind:"keywordGrant" で付与できるキーワード（KEYWORD_REGISTRY の grant が engine / paired のもの。labelOnly を…

## shared/magicCondition.ts

- `magicConditionFailure`（fn）：満たしていれば null、満たしていなければ理由の文を返す

## shared/magicTiming.ts

- `magicUseTiming`（fn）：使えないタイミングを求められたら null
- `magicTimingChoosable`（fn）：メインステップで「メイン効果／フラッシュ効果」を選ばせるか。フラッシュ側がすべて「メインステップでは使えない」なら選ばせない
- `checkMainTimingError`（fn）：自分のメインステップ（バトル中でない）かの共通判定（サーバー・画面で共有）。使えれば null、不可なら理由
- `checkHandFlashTimingError`（fn）：バトル中に手札のカードを使うときの共通判定（フラッシュマジック・神速召喚・kind:"handActivated" の3者で共有）。使えれば null
- `handAbilityTimingError`（fn）：手札から使う効果（kind:"handActivated"）を今のタイミングで使えるか（サーバー・画面で共有）。使えれば null、不可なら理由。

## shared/randomId.ts

- `randomId`（fn）：使い捨ての ID。crypto.randomUUID は https か localhost で開いたページでしか使えない。エンジンは AI 戦でブラウザ（aiWorker）でも動…

## shared/rules/accelUse.ts

- `HandActivatedDef`（型）
- `AccelZone`（型）
- `accelOf`（fn）：カードがこのゾーンで持っている【アクセル】（印刷分＋場からの handAccelGrant 付与分）を一元で返す。
- `handAccelUseDenial`（fn）
- `accelNeedsCostDenial`（fn）：【アクセル】1コスト以上支払い必須（kind:"accelNeedsCost"。BS43-018）。

## shared/rules/activatedCondition.ts

- `activatedConditionDenial`（fn）：source＝効果を持つカード、host＝レベル・バトル参加・疲労を見るカード
- `activatedConditionsDenial`（fn）：起動効果・【神技】の condition（単一または allOf）を共通で判定する（通常の起動と usableGrandwalkerSkills の両方が呼ぶ。Q24235）

## shared/rules/activation.ts

- `sokuPayableInstanceIds`（fn）：【覚醒】を現在レベルで持っているか。
- `payAssistCandidates`（fn）：kind:"payAssistByExhaust" を持つ、pidの自分フィールド（スピリット・ネクサス）の回復状態の発生源。
- `magicPayAssistCandidates`（fn）：kind:"payAssistByExhaust" via:"magic"（BS19-054）：持ち主がマジックカードを使用するときに
- `burstSetCoresRequired`（fn）：kind:"burstSetCost"（BS16-067氷聖女の塔Lv2）が課す、pidがバーストをセットするために必要な
- `coreZoneChoiceId`（fn）：pendingChoice の候補に混ぜる「そのプレイヤーのリザーブ／トラッシュのコア」の番兵（removeCores で取り先を1個ずつ選ぶとき）。
- `burstZoneChoiceId`（fn）：pendingChoice の候補に混ぜる「そのプレイヤーのセット中のバースト」の番兵（return の順番選択にバーストを含めるとき）。
- `AWAKEN_FROM_RESERVE`（const）：GameAction awaken の fromInstanceId に渡すと「自分のリザーブから」の意味になる番兵。
- `canAwakenFromReserve`（fn）：【覚醒】のコア移動元に自分のリザーブを使えるか（kind:"awakenFromReserve" が有効な発生源が
- `canBunshinFromVoid`（fn）：【分身】で置くコアの出所をボイドに置き換えられるか（kind:"bunshinCoreFromVoid" が有効な発生源が
- `hasSuperAwaken`（fn）：この個体が【超覚醒】を持つか（＝コアを置いたあと回復するか）。
- `summonExhausted`（fn）：globalConstraint "summonExhausted"（BS13緑バッチ 器AB）：お互い、条件を満たすカードを召喚するとき、
- `canAwaken`（fn）
- `borrowedFlashAttackEntry`（fn）：起動能力（kind: "activated"）が今このスピリットで発動可能なら {effectId, costLabel} を返す。
- `activatableAbilities`（fn）
- `grandwalkerSkills`（fn）：創界神ネクサスの【神技】【転神】のうち、今が使えるタイミングのもの。cost は実際に払う数、missing はあと何個コアがあれば使えるか（0 なら今使える）。
- `activatableAbility`（fn）
- `distributeSelfCoresDenial`（fn）：activatableAbility の実体。source＝効果を持つカード、host＝レベル/バトル判定に使うカード
- `braveCombineOntoSelfCandidates`（fn）
- `activatedActionResolvable`（fn）：起動能力の「〜することで」の後半を解決できるか（COST_MODEL §1。2026-10-16 ユーザー確認：できないなら起動できない）。
- `DirectAttackFilter`（型）：指定アタック（canDirectAttack）の対象条件（targetFilter状態条件＋targetMinBpのBP条件）
- `directAttackFilterOf`（fn）：canDirectAttack の定義から対象条件を組む。forced＝相手の効果で指定が決まっている個体（mustBeAttackTarget）
- `directAttackFilter`（fn）：指定アタック（canDirectAttack）を現在レベルで持っていれば、その対象条件を返す
- `noExhaustOnAttackSource`（fn）：アタック宣言時に疲労せずにアタックできるか（noExhaustOnAttack。BS39-032 癸の獣戦艦キングオックス5世・BS46-CP02 烈火 幸村）。
- `noExhaustOnAttack`（fn）
- `handSummonCostPayable`（fn）：維持コア数＝そのカードが持つ**最小レベル**の必要コア数。
- `viewCostSpendableField`（fn）：画面側の「払いに使える場のコアの数」。サーバーが GameView.costRemovalAllowed（[ソウルコア]込みの
- `minLevelCores`（fn）
- `minLevelCoresOf`（fn）：レベル表から最小レベルの必要コア数を求める素の計算（minLevelCores / instMinLevelCores の共通実体）
- `placedCoresForSummon`（fn）：召喚/配置で置く維持コア数。サーバー（validateSummon/doSummon/validateSetNexus/doSetNexus）と
- `isFlashLockedFor`（fn）：pid がいま「フラッシュで手札のカードを使えない」状態か。
- `AltSummonFromHandOption`（型）
- `altSummonFromHandCheck`（fn）：判定の本体。**サーバー（RuleValidator.validateSummon）とクライアントUIの唯一の判定元**
- `hasSelectableActionMode`（fn）：chooseActionMode に選べる枝が1つ以上あるか（UI の起動ボタンとサーバー検証の共通判定）
- `canAltSummonFromHand`（fn）：UI向け：手札の handIndex 枚目がいま代替召喚できるなら候補ネクサスを返す（できなければ ok:false）

## shared/rules/activationUseFee.ts

- `burstActivationCostActive`（fn）：globalConstraint "burstActivationCost"：holderPid のバースト発動にコストの支払いが課されているか（金額は server/src/lo…
- `burstFixedActivationFee`（const）
- `magicFixedActivationFee`（const）

## shared/rules/activeEffect.ts

- `MagicEffectTiming`（型）
- `ActiveEffectRef`（型）
- `activeEffectText`（fn）

## shared/rules/allFieldCards.ts

- `countAllFieldCards`（fn）

## shared/rules/armor.ts

- `hasArmorAgainst`（fn）
- `hasHeavyArmorAgainst`（fn）：【重装甲】。装甲との差は**ブレイヴの効果も防ぐ**ことだけ（アルティメットの効果はどちらも防げない。
- `matchesOwnHeavyArmorColor`（fn）：スピリット inst の【重装甲】（付与された色も含む）の色と相手スピリットの色が一致するか。
- `hasSuperArmorAgainst`（fn）：【超装甲】（BS25）。装甲との差は**アルティメットの効果も防ぐ**ことだけ（shared/rules/resistance.ts）。
- `hasSuperHeavyArmorAgainst`（fn）
- `hasCostArmorAgainst`（fn）：【PS装甲】【弾幕】（SD52・SD54。Q1213〜Q1218・Q1232〜Q1234）。指定コスト以下の相手の効果すべて（全種別・バースト含む）を受けない。
- `heavyArmorColorsOf`（fn）：器AJ：instがその時点で実際に持つ【重装甲】の色を列挙する（静的keyword＋heavyArmorColorsGranted。
- `hasBraveImmuneAgainst`（fn）：第3の耐性軸：相手のブレイヴの効果を受けない（kind:"braveImmuneGrant"）。装甲/重装甲とは別枠
- `hasTpArmorAgainst`（fn）：【TP装甲：Lv＊】（CB13。Q1362〜Q1364）。指定Lvの相手のスピリットの効果だけを受けない。
- `hasArmorNamedEffect`（fn）：効果名に「装甲」を含む効果（【装甲】【重装甲】【超装甲】【超重装甲】【PS装甲】【VPS装甲】【TP装甲】）を持っているか（G45-4・BS45-027）

## shared/rules/attack.ts

- `canTsuigekiAttack`（fn）：疲労状態から【追撃】／【大追撃】で重疲労アタックできるか（FTS-3・Q17234・Q8546）。
- `canAttackInCurrentPosture`（fn）：疲労・重疲労の向きとしてアタック宣言できるか（回復状態、または【追撃】による疲労状態）。
- `instCantAttack`（fn）：異魔神ブレイヴのスピリット状態は効果ではなくルールなので、効果打ち消しでは無効にならない（Q571）
- `directedAttackEffectIds`（fn）：指定アタックを許可した canDirectAttack 制約の発生元効果 ID 一覧（BS42-RV002-e2→e3）
- `attackHandDiscardRequirement`（fn）：F31-9：アタック（アタックするかわりの起動能力を含む）の宣言に要る手札破棄の枚数と、

## shared/rules/attackLimit.ts

- `attackOncePerTurnLimitApplies`（fn）：器AQ：globalConstraint "attackOncePerTurnBySymbolCount"（BS13-068遥かなる衛星砲）。
- `attackOncePerTurnByCostLimitApplies`（fn）：attackOncePerTurnLimitAppliesのコスト版（BS14-088青玉の巨大迷宮）。
- `attackTotalOncePerTurnLimitApplies`（fn）：attackOncePerTurnByCostLimitApplies の「合計」版（26RBS02-085）。attackerPid のコストがmaxCost以下のスピリットが
- `attackTotalBySymbolLimitApplies`（fn）：attackTotalOncePerTurnLimitApplies のシンボル数版（EX13-04）。シンボル minSymbols 以上のスピリットがすでにアタックしていれば、…

## shared/rules/attackStepGate.ts

- `attackStepSkippedFor`（fn）：F31-2：pid のこのターンのアタックステップを行えないか（playerRule skipAttackStepNextTurn）。
- `attackStepUnavailable`（fn）：pid がいまのターンのアタックステップを行えないか（「お互い、アタックステップは行えず」と、上の「次のターンのアタックステップを行えない」）
- `attackStepEndBlockedByEffect`（fn）：S4：actorPid の効果によるアタックステップ終了が止められているか（継続の globalConstraint と期間つき playerRule の両方を1か所で判定。Q75…
- `battleEndBlockedByEffect`（fn）：C13A-9（CB13-032 Lv2-3）：actorPid の効果によるバトル終了が止められているか

## shared/rules/battleSides.ts

- `battleSides`（fn）
- `isAttacking`（fn）：この個体が現在のバトルでアタックしているか（同時アタックの2体目以降も含む。BS49-X08・BS50-X03）
- `attackingIds`（fn）：現在のバトルでアタックしている個体の instanceId 一覧（1〜3件）

## shared/rules/bounceGate.ts

- `BounceTo`（型）
- `bounceDenial`（fn）：asEffect：払えるかの判定（pay の成立判定）は効果の外で呼ばれるので、「効果による戻し」として聞く
- `bounceRedirectToDeckBottom`（fn）：globalConstraint opponentBounceToDeckBottom（BS31-X04-3）：手札に戻る相手の

## shared/rules/bp.ts

- `countSpiritsWeighted`（fn）：オーラのカウンタを、発生源の持ち主（sourcePid）基準で数える。
- `countOwnBraves`（fn）：自分のブレイヴすべてを数える（スピリット状態＋合体中。合体先がスピリット・アルティメット・創界神ネクサスのいずれも数える）。
- `countSelfBraves`（fn）：対象個体（合体中のブレイヴが発生源のときはホスト）に合体しているブレイヴの数。
- `countOwnColorPairs`（fn）：F55A-20（BS55-037・Q8647）：指定2色の自スピリットの重複なし最大ペア数（多色1体は片方にのみ使用）
- `countAuraCounter`（fn）
- `countOpponentNexuses`（fn）：絞り込みに合う相手のネクサス（通常・創界神・創界石すべて）の数（AuraCounter・EffectCounter で共用。BS55-065）
- `countFieldMagics`（fn）：自分フィールドに残っているマジック（field.magics）で pick に合う枚数（AuraCounter・EffectCounter で共用。F48-11）
- `isYamiOugiKeyword`（fn）：オーラの発動条件を、発生源の持ち主（sourcePid）基準で判定する
- `yamiOugiConditionIgnored`（fn）
- `ownFieldNameIncludes`（fn）：F46-5：自分のフィールドにカード名に nameContains を含む指定種別の個体があるか（BS46-RV001・069・RV002）
- `checkAuraCondition`（fn）
- `auraAppliesTo`（fn）：オーラ1件が対象インスタンス（targetOwnerPid が持ち主）に効くか判定する
- `auraAmount`（fn）：オーラ1件の増加量（発生源の持ち主 sourcePid 基準でカウンタ・条件を評価する）。
- `isBpBuffSuppressed`（fn）：「BPを+する」効果が、effectOwnerPid（効果を出す側）にとって発揮されない状態か
- `activeBpAuraKeys`（fn）：その時点で対象に働いている常時BP増減（オーラ）の発生源一覧。bpSet の解決時に1回だけ控える
- `effectiveBp`（fn）：実効BP：基礎BP（tempBpBuff加算済み）に、両陣営の常時BP修正（オーラ）を加算した値。
- `receivesBpPlus`（fn）：「BPを+する」効果を受けているか（26RBS02-007）。期間つき・常時（オーラ）・自分自身の効果のどれでもよい。
- `receivesBpMinus`（fn）：「BP-効果」を受けているか（F54B-13・BS54-041・Q8520）。期間つき・常時（オーラ）のどちらでもよく、
- `timedRuleBp`（fn）：全体ルール（timedEffect の all:true）の BP 増減。対象も量も計算のたびに判定し直す

## shared/rules/braveExtraCombine.ts

- `braveSlotsUsed`（fn）：追加枠を除いた、通常の合体数。上限との比較はこちらで行う
- `uncountedBraves`（fn）：合体数に数えないブレイヴ（追加枠・hostName 型）。incomingCardId は合体の判定中の新しいブレイヴ（summon.ts の合体可否だけが渡す）
- `extraCombineAllowed`（fn）：このブレイヴを、合体条件・数の両方を無視した追加の合体として受けられるホストか（requireHostBraveName 型のみ）
- `extraCombineCountAllowed`（fn）：このブレイヴを、合体数の上限に関わらず追加で合体できるホストか（requireHostBraveName／requireHostBraveFamily／hostName／hostN…

## shared/rules/braveIgnore.ts

- `braveConditionIgnored`（fn）：ホストが braveCardId の合体条件を無視できるか。matchesBraveCondition の無視判定と braveExtraMinCostFor が
- `ultimateAttackAsSpiritAllowed`（fn）：ホストが braveCardId の『このアルティメットのアタック時』を、このスピリットのアタック時として持てるか

## shared/rules/braveKind.ts

- `BraveKindRules`（型）
- `braveKindRules`（fn）：ブレイヴ以外（種類の欄が無い）には種類による制限が無い
- `restedByKind`（fn）：場に出す・合体元から離すときの疲労状態

## shared/rules/burstStop.ts

- `setBurstLeaveBlocked`（fn）：F55C-15（BS55-XX02・Q8757・Q8758）：pid のセット中のバーストが dest へ離れられない状態か。
- `burstStopEffectsBlocked`（fn）：F55C-16（BS55-XX03・Q8759〜Q8762）：お互い、「バーストは発動できない/バースト効果を発揮できない」効果が使えない状態か。
- `isBurstStopTimedContent`（fn）：F55C-16（Q8762）：timedEffect の中身のうち「バーストは発動できない／バースト効果を発揮できない」にあたるものか
- `actionIsOnlyBurstStop`（fn）：F55C-16（Q8760）：「〜することで」の後続がバーストを止める効果だけかどうか（支払うこと自体ができない判定）

## shared/rules/cantRefresh.ts

- `RefreshPath`（型）
- `refreshBlockedByRule`（fn）
- `refreshBlockedByMark`（fn）：スクルディアの指定：相手の疲労状態のスピリットから「回復できない」と指定されているか
- `refreshBlocked`（fn）：回復そのものを止めるもの全部（refreshSpirit の入口と、起動条件の判定が同じものを見る）。
- `refreshByEffectDenial`（fn）：「〜することで、このスピリットは回復する」（【強襲】も同じ形）をいま使えるか。すでに回復状態か、回復できないときは発揮できない

## shared/rules/cardFace.ts

- `isBackFace`（fn）
- `zoneCardId`（fn）：場の1枚を場の外の置き場へ移す・探すときのカード番号。裏の面なら表の番号（frontFace）に戻す（Q1262・Q1293）。
- `deckCardNameKey`（fn）：デッキ構築時の同名判定キー（Q1264・Q542・Q544）。
- `splitDeckName`（fn）：「仮面ライダーファイズ ［2］」のような番号付きのカードは、ゲーム中は番号の無いカードと同じ名前として扱い、

## shared/rules/cardPick.ts

- `grantedZoneNames`（fn）
- `isSpiritCard`（fn）
- `isSpiritCardInHand`（fn）
- `hasTriggeredEffect`（fn）：誘発効果（『〜の召喚時』など）を持つか。pick.hasTrigger と costMod.hasTrigger の共通判定（BS51-073・Q8115）
- `matchesPick`（fn）
- `countTegamotoCards`（fn）：手元にある pick に合うカードの枚数（EffectCounter・AuraCounter・costMod で共有する 1 か所。#2559）。
- `countTrashDistinctNames`（fn）：トラッシュにある pick に合うカードの、カード名の種類数。両面カードは表の名前で数える（Q14532。トラッシュには表の番号で置かれる）
- `countTrashCards`（fn）：トラッシュにある pick に合うカードの枚数（EffectCounter と AuraCounter で共有する 1 か所）。

## shared/rules/cardPool.ts

- `CardPoolRule`（型）
- `CardPoolMark`（型）
- `cardSetKey`（fn）：弾の絞り込み（seriesGroupOf）と同じ商品キー。BS・SD・BSC は弾そのもの、それ以外は「頭の英字@編の番号」
- `isEmptyCardPoolRule`（fn）
- `cardPoolMark`（fn）：カード1枚に付ける札（使えない時代・商品は "out"、禁止・制限は時代の改定と重なったら厳しいほう）
- `cardPoolProblems`（fn）：デッキがカードプールのルールを通るか。問題をすべて配列で返す（問題がなければ空配列）

## shared/rules/cardSelfImmunity.ts

- `SelfImmunityZone`（型）
- `cardSelfProtectsMagicUse`（fn）
- `cardSelfImmuneInZone`（fn）
- `cardSelfCantReturnOrSwap`（fn）：F46-16（BS46-050）：お互いの効果でフィールド/トラッシュ/手元から、手札/デッキに戻らず、入れ替わらない。

## shared/rules/cb16Constraints.ts

- `opponentCantPayCostByEffect`（fn）：C16B-7（CB16-047 Lv1・Q14643〜Q14651・Q29457）：
- `opponentHandCardUseExtraCost`（fn）：C16B-8（CB16-048 Lv2・Q14654・Q14655）：
- `applySpiritStateBraveCostAs`（fn）：C16B-4（CB16-044 Lv1-2）：braveCostAs（includeSpiritState: true）をスピリット状態のブレイヴへ反映する

## shared/rules/coAttack.ts

- `CoAttackRule`（型）
- `activeCoAttackRules`（fn）：現在 pid が使える同時アタック規則（BS49-X08 Lv2『自分のアタックステップ』・BS50-X03 Lv2 等）
- `canCoAttackGroup`（fn）：2枚以上（2体または3体）で同時アタックできるか判定する（null = 可）。画面・サーバー・AI が同じ関数を使う
- `canCoAttackPair`（fn）：2枚で同時アタックできるか判定する（null = 可）
- `coAttackCandidatesFor`（fn）：1体目 first と既に選んだ coAttackers に追加して同時アタックできる候補の一覧

## shared/rules/colorlessOnCoreRemove.ts

- `isColorlessOnCoreRemove`（fn）

## shared/rules/combineBan.ts

- `isCombineBanned`（fn）：新規合体が combineBan で禁じられているか。
- `isExistingCombineBanned`（fn）：すでに成立している合体が combineBan により分離すべきか。

## shared/rules/constraints.ts

- `ConstraintWithSource`（型）：指定インスタンスが現在レベルで持つ制約定義の一覧（RuleValidator の validateBlock が参照する）
- `sourceCardTypeOf`（fn）：制約だけが要る呼び出し（大多数）はこちら。判定の本体は activeConstraintsWithSource に1本化してある
- `activeConstraints`（fn）
- `cantCombineWithBrave`（fn）：このホストに、このブレイヴを合体できないか（cantCombine の読み所はすべてここを通る）。
- `activeConstraintsWithSource`（fn）
- `noReductionGrantFrom`（fn）：軽減シンボルの付与（reductionGrant）を、種別 sourceType の発生源からは行えないか
- `isUntargetableByOpponent`（fn）：⚠️ **これは boardResistanceAgainst の内部実装**。個別に呼ぶと他の耐性軸が抜けるので、
- `zoneSpiritEffectsDisabled`（fn）：BS18-052：手札・トラッシュにあるスピリットカード自身の効果を止めるか（2026-10-23 ユーザー確認）。
- `trashFrozen`（fn）：PX19：トラッシュのカードが効果を受けない／自身の効果を使えない（Q18473・Q18475）。トラッシュの枚数やシンボルを数えるだけの参照は止めない
- `trashCardEffectsDisabled`（fn）：トラッシュにあるカード自身の効果の発揮を止めるか。トラッシュだけで効く呼び出し元は zoneSpiritEffectsDisabled ではなくこちらを使う
- `costExhaustLocked`（fn）：効果のコストとして疲労させられないか（BS23-071。Q22553）。スピリットだけが対象で、アタック・ブロック宣言の疲労はここを通らない
- `canExhaustNexus`（fn）：BS09-063花の宮殿Lv2：発生源の持ち主から見た相手のネクサスは疲労させられない。
- `ownHandKeyword`（fn）：手札にあるカード自身のキーワード（【神速】【烈神速】）を行使できるか。持っているかの参照には hasKeyword を使うこと
- `selfIsAttacking`（fn）：whileSelfAttacking の判定。合体中のブレイヴが発生源のときは、合体先のホストがアタッカーなら自分のアタック中とみなす
- `postBlockFlashSkipped`（fn）：WS-14（SD49-005-3）：ブロック宣言後にフラッシュタイミング（フラッシュ②）を飛ばす制約が効いているか。
- `flashTimingBlocked`（fn）：C15A-17（CB15-042(A)/(B)）：バトル中またはアタックステップ中に「お互い、フラッシュタイミングを行えない」が有効か（Q14467）
- `hasGlobalConstraint`（fn）：match：型ごとの追加の絞り込み（発生源の持ち主 pid とエントリを受ける）。発生源が効いているかの判定はここ1か所
- `grandwalkerCorePlacementBlocked`（fn）：globalConstraint "noCoresToGrandwalker"（G47-12・BS47-055）：お互い、創界神ネクサスにコアを置けない状態か。
- `ownBurstDiscardBlocked`（fn）：globalConstraint "noOwnBurstDiscard"（BS33-041・P16-15）：pid のバーストが破棄されない状態か。
- `instSingleCoreCantAct`（fn）：globalConstraint "singleCoreCantAct"：コアがちょうど1個のスピリット／アルティメットはアタック・ブロックできない。
- `effectDrawCapFor`（fn）：globalConstraint "effectDrawCap"（BS29-068 翡翠の老木／BS45-XX02 創界神オシリス／F49-12 BS49-030）：
- `deckMillBlockedByRule`（fn）：pid のデッキが破棄できないか（globalConstraint／このターンの playerRule の noDeckMill）。mill・コスト・【粉砕】の判定はここ1か所。
- `braveCostAsFor`（fn）：合体スピリット／アルティメットのコストに足すブレイヴ分を value として扱うか（BS22-050 の継続・BS22-054 の期間つき・BS30-X08-3 の value:2…
- `braveBpBonusZeroFor`（fn）：「合体時BP+」を0にする制約（braveBpBonusZero）が、hostPid の合体スピリットに掛かっているか
- `canDiscardHand`（fn）：手札破棄の関門（BS11-065 満天の牧草地Lv1-2「お互い、手札を破棄できない」）。
- `cantSpiritStateBrave`（fn）：pid は「ブレイヴをスピリット状態にできない」側か（BS11-X02 滅神星龍ダークヴルム・ノヴァLv3）。
- `braveExtraMinCostFor`（fn）：globalConstraint "opponentBraveConditionMinCost"（BS21-X06 Lv2）：hostOwnerPid の側のブレイヴの合体条件に足…
- `refreshRestrictionsFor`（fn）：リフレッシュステップで合体していないスピリットを1体しか回復できないか（両陣営の発生源を見る。回復の禁止は cantRefresh.ts）
- `refreshTrashCoreReturnBlocked`（fn）：F61（BSC24-X05-1）・F52A-2（BS52-015_B）：リフレッシュステップの手順でトラッシュのコアをリザーブに戻す処理を止める継続制約。
- `refreshTrashCoreReturnMinusFor`（fn）：F3435-18（BSC35-027）：リフレッシュステップの手順でトラッシュのコアをリザーブに戻せない個数の合計。
- `costCantAct`（fn）：フィールド全体制約 costCantAct（両陣営）：コストがmaxCost以下（またはcostsに完全一致）のスピリットは
- `instCostCantAct`（fn）：フィールド上のインスタンスに対する「全体制約による行動不可」判定。実コストに加えて、道化師クランの
- `instCantAttackByOpponentCost`（fn）：BS12-X05戦神乙女ヴィエルジェ：発生源の持ち主から見た**相手**のスピリットのうち、コストが
- `timedCantAttackByCost`（fn）：期間つき効果（playerRule "cantAttackByCostForPid"）：コストが配列のいずれかと一致するこのプレイヤーの
- `instCantAttackByCost`（fn）：器AW：globalConstraint "cantAttackByCost"（両陣営）：コストが配列のいずれかと完全一致するスピリットは
- `instCantBlockByCost`（fn）：globalConstraint "cantBlockByCost"（両陣営）：コストが配列のいずれかと完全一致するスピリットは
- `instCantAttackByFewOwnSpirits`（fn）：器BV：globalConstraint "cantAttackIfFewOwnSpirits"（両陣営それぞれ独立に判定）：
- `ownCantReturnFromTrashToHand`（fn）：BS51-X09（Q23051）：発生源の持ち主自身に効く「カード名に exceptNameContains を含まないカードは手札に戻せない」
- `opponentCantReturnFromTrashToHand`（fn）：器BO：globalConstraint "opponentCantReturnFromTrashToHand"。pid は「トラッシュから手札に戻そうとしている本人」。
- `levelCantAct`（fn）：フィールド全体制約 levelCantAct（両陣営）：currentLevel が指定リストに含まれるスピリットは
- `lifeDamageLimit`（fn）：このアタックで、防御側のライフが1回に減る**上限**を返す唯一の入口。
- `LifeLossQuery`（型）
- `lifeLossAllowed`（fn）：ライフを減らす処理の制限を1か所に集めた問い合わせ。0〜amount の「減らせる量」を返す。
- `cantReduceOpponentLife`（fn）：BS11-X06 Lv3「このスピリットが回復状態の間、相手のライフを減らせない」は『このスピリットのアタック時』の効果なので、
- `mustAttackThisTurn`（fn）：このターンだけの強制アタック（timedEffect の内容 mustAttack。指定先なしの通常強制のみ）が、恒久的な constraint:"mustAttack" と同じ扱…
- `mustAttackFirst`（fn）：「このステップの最初に必ずアタックする」（until:"firstAttack"）を受けているか。受けている間は他のスピリットでアタックできない
- `canBlockWhileRestedThisTurn`（fn）：このターンだけの疲労状態ブロック許可（timedEffect の内容 canBlockWhileRested。constraint:"canBlockWhileRested" のタ…
- `protectedByBpUpToSelf`（fn）：constraint:"protectOwnLifeByBpUpToSelf"（BS08空帝竜騎プラチナム）：ブロックされなかったアタッカーの
- `noOpponentTriggerByColor`（fn）：フィールド全体制約 noOpponentTriggerByColor（片側のみ）：発生源の持ち主から見た**相手**の、
- `noSummonTriggerByCost`（fn）：フィールド全体制約 noSummonTriggerByCost（両陣営）：コストがmaxCost以下のスピリットの
- `noReductionBySummonCost`（fn）：フィールド全体制約 noReductionBySummonCost：本来のコストがmaxCost以下のスピリットカードを
- `handReductionVoidFor`（fn）：フィールド全体制約 handReductionVoid（両陣営）：手札にあるカードの軽減シンボルを無いものとして扱う。
- `hasTimedUnblockable`（fn）：この個体にいま掛かっている期間つき効果の内容（docs/design/TIMED_EFFECTS.md）。1体指定と「すべて」の両方を追加順に返す。
- `timedContentsOn`（fn）
- `uTriggerDestroyBpBonusOn`（fn）：この個体（アルティメット）に掛かっている uTriggerDestroyBpBonus の合計。destroyBpThresholdBonus の期間つき版（SJ14-27-3）。
- `nexusRuleZone`（fn）：「ネクサスすべて」「創界神ネクサスすべて」に掛ける期間つきルールの、対象になる置き場。ネクサスに掛けるルールでなければ undefined
- `timedRecordsOn`（fn）：記録を出した側（ownerPid）が要る判定のために、当たった記録そのものを記録順で返す
- `timedKeywords`（fn）：この個体に期間つき効果で与えられたキーワード（colors＝【装甲】の色、sourceMaxCost＝【PS装甲】【弾幕】の上限コスト）
- `timedRecordsFor`（fn）：このプレイヤーに掛かっている期間つき効果の記録
- `timedContentsFor`（fn）：このプレイヤーに掛かっている期間つき効果の内容
- `isBeforeBlockWindow`（fn）：ブロック宣言前のフラッシュタイミングか。ブロックされずにライフで受ける場合はその場でバトルが終わるので、
- `handCardBanned`（fn）：手札のカードを使えない制約（cantUseHandCardsForPid・battleLockWhileBattling の lock:"handCards"）に掛かるか。
- `magicCastRestrictionDenial`（fn）：kind:"castRestriction" の使用時間帯制限（F47-35：BSC32-010・BSC32-040 等）。手札使用・効果使用のどちらからも呼ぶ
- `magicMustPayOriginalCost`（fn）：「本来のコストを支払わなければ使用できない」（F47-35：BSC32-010・BSC32-040）。無償化・ソウルコア1個支払い・効果による無償使用を止める（通常の軽減は可）
- `magicMinPayCost`（fn）：「Nコスト以上支払わなければ使用できない」（F54C-6：BS54-076・Q27323）。必要な最小支払いコスト（無ければ 0）
- `magicUseWindowDenial`（fn）：useWindow:"beforeBlock" および castRestriction のマジックを、いまの場面で使えるか。使えないなら理由
- `timedPlayerRules`（fn）：このプレイヤーに掛かっている「このターンの間」の制約
- `timedPlayerRulesWithOwner`（fn）：ownerPid＝その制約を掛けた側（「相手の〜効果を受けない」の判定に使う）
- `timedBattleContents`（fn）：このバトルの解決方法（比べるもの・勝敗の逆転）
- `battleLockedByConstraint`（fn）：globalConstraint "battleLockWhileBattling"：holderPid が lock を封じられているか。発生源（合体中のブレイヴはホスト）が
- `timedAllFlashLocked`（fn）：プレイヤーを対象に「このバトルの間、フラッシュ効果を使えない」が掛かっているか（BSC22-X03-2・Q11775〜Q11777）。
- `timedFlashLocked`（fn）：期間つき効果で、このバトルの間フラッシュで手札のカードを使えないか。
- `magicUseBanKind`（fn）：このマジックが使用禁止なら、その理由の軸（色かコストか）。色とコストの両方に掛かるときは色を返す
- `magicColorBanned`（fn）：期間つき効果で、このマジックの色・コストが使用禁止か（cantUseMagicForPid。手札・手元・トラッシュなど使用元は問わない）
- `timedMagicLocked`（fn）：期間つき効果で、このバトルの間マジックを使用できないか（BS16-X06）。バースト発動は「使用」ではない。
- `cantActByTimed`（fn）：期間つき効果でアタック／ブロックできないか
- `globalConstraintWindowOpen`（fn）：globalConstraint の phase／turn 窓。turn は発生源の持ち主(ownerPid)基準
- `burstActivationForbidden`（fn）：globalConstraint "noBurstActivationByEvent"／"noBurstActivationByColor"：holderPid のバーストが発動で…
- `attackEffectsTollActive`（fn）：globalConstraint "attackEffectsToll"（BS20-072 Lv2）：attackerPid の今回のアタックに効いているか。
- `mustAttackOnceBlocksEnd`（fn）：globalConstraint "opponentMustAttackOnce"：pid がアタックを1回もしていないのに、アタックを強いられているか。
- `attackerAllowsRestedBlock`（fn）：アタッカー側の期間つき効果（TimedContent blockableWhileRested。BS35-X03【飛翔】、Q5829・Q5830）により、
- `blockersMustBeRestedActive`（fn）：ブロックのルール変更（制約 blockersMustBeRested。BS32-018-2、Q5392）がこのブロッカーに効いているか。
- `cantBlockEffectReason`（fn）：個体に今効いている『ブロックできない』効果の理由（無ければ null）。
- `cantBlockReason`（fn）：ブロッカー側の「ブロックできない」理由（無ければ null）。canBlock（shared/block.ts）の前半。
- `blockPaymentRequired`（fn）：このアタッカーをこの個体でブロックするのに支払いが要るか（Q330：支払いが要るブロックでは
- `mustBeAttackTargetIds`（fn）：constraint "mustBeAttackTarget" ＋ timedEffect mustAttack(targetInstanceId)：attacker がアタックす…
- `mandatoryAttackTargets`（fn）：mustBeAttackTarget の mandatoryAttack（BS31-048-3）＋ timedEffect mustAttack(targetInstanceId)…

## shared/rules/coreGate.ts

- `CoreRemovalAttempt`（型）
- `CoreRemovalCapacity`（型）
- `normalReserveOf`（fn）
- `normalTrashOf`（fn）
- `soulCoreOnInstance`（fn）
- `normalCoresOn`（fn）
- `soulCoreInReserve`（fn）
- `coreFloorFor`（fn）
- `effectSourceKeywordMatches`（fn）
- `grandwalkerCoresProtected`（fn）：創界神ネクサス上のコア移動が globalConstraint coresProtected（includeGrandwalkers:true）または効果耐性（F5253-13）で…
- `coreProtectionFloor`（fn）
- `coreProtectionLeaveFloor`（fn）
- `coreProtectedBy`（fn）
- `coreRemovalCapacity`（fn）
- `coreRemovalAllowed`（fn）
- `costRemovalAllowedOn`（fn）
- `costSpendableOn`（fn）
- `costSpendableField`（fn）
- `SourceCoreKeep`（型）：発生源自身からは keepCores 個を下回って取れない支払い制限（「召喚し、このスピリットを戻す」の
- `autoPayPlan`（fn）：fieldCap＝フィールドのコアを使える上限（【音速】の置くコア＋余分コスト。#2538）。省略時は上限なし
- `costPayPlan`（fn）
- `summonPayPlan`（fn）

## shared/rules/coreIntake.ts

- `cardCoreIntakeSelfOnly`（fn）：配置時を含めて自身の効果以外でコアを置けないカードか（配置時の Lv1 コア増加で配置不可になる判定にも使う。Q23821）
- `coreIntakeRefused`（fn）：置く側の発生源が inst 自身なら false（自分の効果なので置ける）

## shared/rules/coreRedirect.ts

- `coresToOpponentReserveGoToTrash`（fn）：globalConstraint "coresToOpponentReserveGoToTrash"（BS12-X02魔羯邪神シュタイン・ボルグLv2-3）:

## shared/rules/count.ts

- `fixedCountFor`（fn）：pid のカウントが「Nとして扱う」効果（globalConstraint: treatCountAs）で固定されているならその値、そうでなければ null。
- `boardCountOf`（fn）：Board からプレイヤーの現在のカウントを読む入口（treatCountAs を反映）

## shared/rules/dateRange.ts

- `MonthDay`（型）
- `DateRange`（型）
- `inDateRange`（fn）：start > end の範囲は年またぎ（12/1〜2/29）。2/29 はうるう年でない年には存在しない日付なので、
- `japanMonthDay`（fn）：日本標準時（UTC+9。夏時間なし）の月日

## shared/rules/deckMillBlock.ts

- `DeckMillSource`（型）：デッキ破棄を起こす効果の発生源（F5253-23 の exceptSource 判定用）。種別が分からない経路
- `millSourceMatchesExcept`（fn）：F5253-23：破棄を起こした効果が「指定系統を持たない types の効果」か。

## shared/rules/declareToll.ts

- `instAttackRequiresCoreToll`（fn）：器BM：globalConstraint "attackRequiresCoreToll"（両陣営）：コストがmaxCost以下のスピリットが
- `attackSelfCoreTollCheck`（const）
- `blockSelfCoreTollCheck`（const）
- `attackSelfCoreToll`（const）
- `blockSelfCoreToll`（const）
- `selfCoreToVoidToll`（fn）：期間つきプレイヤールール attackBlockSelfCoreToVoidToll。
- `attackPayTollCount`（fn）：attackPayToll（26RSD06-011）：発生源の持ち主から見た相手のスピリットが、アタックのためにリザーブからトラッシュへ置くコア数。
- `attackTollTotal`（fn）：アタックの宣言でリザーブからトラッシュへ置くコアの合計（attackRequiresCoreToll の1個と attackPayToll）

## shared/rules/declineLabel.ts

- `declineLabelOf`（fn）：断るボタンの既定の文言。「発動しますか」型の確認（confirm）は、選択肢の動詞の打ち消しにする（「発動する」→「発動しない」、「戻す」→「戻さない」）。

## shared/rules/drawTriggerGate.ts

- `drawHandTriggersSuppressedFor`（fn）

## shared/rules/effectHeading.ts

- `HeadingSide`（型）
- `HeadingRewrites`（型）
- `isCombinedAttackEntry`（fn）：見出しが『合体アタック時』か。データ上は『アタック時』の【合体時】と同じ形なので、印刷文で見分ける（両方の見出しを持つカードは無い）
- `printedSides`（fn）
- `entryPrintedSides`（fn）：効果エントリ1件の印刷された見出し。誘発のほか、見出しつきの常時効果（aura.heading）も持つ
- `firesAs`（fn）
- `firesAt`（fn）：誘発 event が起きたとき、e がその側（side）の効果として発揮するか。
- `printedTrigger`（fn）：「『〜時』効果は発揮されない」の照合に使う、印刷された見出しの誘発名。見出しの無いものは trigger のまま。
- `sideOf`（fn）
- `headingRewritesOn`（fn）

## shared/rules/effectPay.ts

- `EffectPayResult`（型）
- `EffectPayOpts`（型）
- `isValidEffectPay`（fn）
- `isEffectPayPaid`（fn）：「コストを支払った」扱いか（"free" と省略だけ無償。{ fixed: N } も有償：Q198・Q13239）
- `isEffectPayReducible`（fn）：軽減シンボルやコスト軽減効果が効くか（{ fixed: N } は効かない：Q1822）
- `grandwalkerPaySources`（fn）：EffectPay が fromGrandwalker のとき、必要コア数を満たす創界神ネクサス一覧を返す（そうでなければ null）
- `resolveEffectPay`（fn）

## shared/rules/effectSectionMatch.ts

- `EffectSection`（型）
- `parseEffectSections`（fn）
- `matchEffectSections`（fn）：効果エントリに対応する候補の節を返す（1件＝一意特定、複数＝候補すべて）。
- `rebirthEffectId`（const）：《転醒》は effects の外（CardData.rebirth）にあるので、効果の番号の代わりにこの形で指す。番号はカードの中だけで通じる
- `ORACLE_EFFECT_ID`（const）：創界神ネクサスの《神託》（カードデータの oracle）も effects の外にある。1枚に1つなので番号は固定
- `hasEffectId`（fn）：効果の番号（EffectDef.id・rebirthEffectId・ORACLE_EFFECT_ID）が、このカードのものか
- `sectionsOfEffectId`（fn）：効果の番号から、対応する候補の節を引く。番号から節を引く表示は、すべてここを通す
- `effectSectionChoiceText`（fn）：起動効果の選択肢に出す見出しと本文。節が1つに決まるときだけ返し、決まらないときは null

## shared/rules/effectSectionTable.ts

- `EFFECT_SECTION_TABLE`（const）：見出し（Lv・タイミング・キーワード）が同じ効果が2つあり、見出しだけでは決まらない効果エントリの、効果文の節の番号。

## shared/rules/effectSections.ts

- `isEffectHeadingLine`（fn）
- `isEffectBadgeOnlyLine`（fn）
- `effectSections`（fn）：札だけの行は独立した節にせず、次の節の頭に付ける（【封印時】の次の Lv 見出し、

## shared/rules/effectStop.ts

- `effectStoppedFor`（fn）
- `entryConditionMet`（fn）：condition の横断読み（#1523 表C-8・答え5で現状維持と決まった形）。
- `entryActive`（fn）：effectActiveOn（Lv＋【合体時】）に、「持つ効果すべては発揮されない」個体でないこと、場のネクサスなら「個体ごと止められていない」「エントリ単位の停止（targetE…
- `continuousNegatedFor`（fn）：N10（BSC23-034-2）：その個体について無効化された相手の継続効果か（発生源個体＋effectId で突合）
- `BraveHostEffect`（型）：【合体時】（whileCombined）のゲート。合体していれば通る。合体していなくても、
- `braveHostAccepts`（fn）：合体先の host が、ブレイヴの効果の hostKinds に当たるか。【転神】中の創界神ネクサスは spirit と grandwalker の
- `combinedGateOk`（fn）
- `effectActiveOnBoard`（fn）：effectActiveOn（Lv＋【合体時】）の盤面版。effectActiveOn を直接呼ぶ場所はこちらへ寄せる。
- `hasCombinedEffectsUsable`（fn）：inst が combinedEffectsUsable の付与（constraintGrant）を受けているか。
- `isNonContinuousEntry`（fn）
- `whileEntryHolds`（fn）：whileEntry つきの記録（宣言時の処理に続く BP+ など）は、置いた誘発エントリが今も有効な間だけ効く。

## shared/rules/effectUltimateSummonToll.ts

- `EffectUltimateSummonTollRequirement`（型）
- `effectUltimateSummonTollRequirements`（fn）：両陣営の場から、今有効な effectUltimateSummonToll を maxCost 昇順で集める
- `effectUltimateSummonTollCandidates`（fn）：召喚する側（pid）の場にいる、コスト maxCost 以下でデッキの下に戻せるアルティメット候補
- `effectUltimateSummonTollDenial`（fn）：効果によるアルティメット召喚に必要なアルティメット戻しを満たせるか（summonDenial が呼ぶ）

## shared/rules/endStepLock.ts

- `isEndStepLocked`（fn）

## shared/rules/exhaustGate.ts

- `ExhaustEffectSource`（型）：効果による疲労の発生源。色・種別が不明な経路（無色マジック等）も undefined を明示して書く
- `ExhaustCause`（型）
- `exhaustCauseActor`（fn）：原因から疲労イベント・判定が読む実行者と発生源種別を取り出す
- `spiritExhaustDenial`（fn）：スピリット／アルティメット／ブレイヴの疲労禁止判定（盤面のみで完結する共通部）
- `exhaustBoardResistance`（fn）：効果による疲労が盤面耐性（装甲系統・効果耐性・対象にならない等）で防がれるなら理由を返す
- `heavyExhaustConversionSource`（fn）：「自分の効果で疲労する相手のスピリットすべてを、重疲労させる」（BSC32-003。Q12224〜Q12228）の置換元。

## shared/rules/fieldNameCount.ts

- `countOwnFieldByName`（fn）

## shared/rules/filterNormalize.ts

- `SELF_REQUIRED`（const）
- `FilterCarrier`（型）
- `filterHasRecordAxis`（fn）
- `normalizeFilterForPay`（fn）

## shared/rules/flashBurst.ts

- `flashSetBurstDenial`（fn）：発動できない理由（発動できるなら null）。理由文は持ち主へのエラー表示にだけ使うので、

## shared/rules/flashOrder.ts

- `flashFirstPlayer`（fn）：globalConstraint "ownFlashFirst"（BS41-X05-2・Q6635・CB06-X05-4・Q13419）：

## shared/rules/flashSummon.ts

- `FlashHandSummonKind`（型）
- `flashHandSummonKind`（fn）：【ソウル神速】（Q16766）や flashSummonFromHand（【雷神速】Q6291・【神速封印】Q16829）は
- `isShinsokuNamedFlashSummon`（fn）：flashSummonFromHand が効果名に「神速」を含む効果（《神速封印》等）か（Q22778）
- `flashSummonEntryIsFlashEffect`（fn）：flashSummonFromHand のエントリがフラッシュ効果か（見出しに「フラッシュ」があるか）。
- `hasShinsokuNamedEffect`（fn）：効果名に「神速」を含む効果（【神速】【ソウル神速】【烈神速】【雷神速】《神速封印》）を持つか（Q26205。効果文の本文中の言及は含めない）
- `mainStepReservePayableIds`（fn）：メインステップで神速・神速封印を選んだとき、リザーブ扱いで支払えるフィールド個体IDの集合（BS39-062・Q22778）
- `soulSokuPayError`（fn）：【ソウル神速】の[ソウルコア]配置と支払い元チェック（sokuPaySourceGrant の shinsokuName 例外を含む。Q22778）
- `soulSokuNonAliasFieldPay`（fn）：【ソウル神速】で通常フィールド（shinsokuName リザーブ扱い個体を除く）から払うコア合計
- `flashSummonPayableInstanceIds`（fn）：フラッシュ召喚時のフィールド支払い元制限。null＝制限なし、Set＝支払い元として使えるフィールド個体IDの集合（空集合＝リザーブ限定）
- `flashSummonCostAs`（fn）：フラッシュ召喚（flashSummonFromHand）による総コスト置換（【雷神速】Q6287）。フラッシュ中のみ有効
- `flashSummonFixedCost`（fn）：フラッシュ召喚（flashSummonFromHand）による固定コスト支払い（軽減不可。BS45-058）。フラッシュ中のみ有効
- `flashSummonEntryIsReserveOnly`（fn）：flashSummonFromHand のエントリが payment:"reserveOnly" か（メインステップでのリザーブ限定判定をサーバーとUIで揃える）
- `flashSummonOwnCost`（fn）：フラッシュ召喚（flashSummonFromHand）による独自コスト＋軽減支払い（【武力介入】Q1235〜Q1239・【トップガン】Q1409〜Q1415）。
- `flashSummonFullReduction`（fn）：C15A-8（CB15-025）：フラッシュ召喚（flashSummonFromHand）による軽減シンボル全充足。フラッシュ中のみ有効
- `flashSummonTrashExcludeCostMod`（fn）：F54C-10（BS54-X06・Q8556）：flashSummonFromHand の召喚時トラッシュ除外コスト軽減の仕様（フラッシュ中のみ有効）
- `flashSummonTrashExcludeCandidates`（fn）：F54C-10：トラッシュから除外してコストを変えられる候補のインデックス一覧
- `flashSummonTrashExcludeCostDelta`（fn）：F54C-10：除外枚数ぶんの総コスト増減（軽減シンボル適用前に足す値。負の値でコスト減）
- `validateFlashTrashExcludeIndices`（fn）：F54C-10（BS54-X06・Q8556）：フラッシュ召喚のトラッシュ除外指定を検証し、適用するコスト増減を返す
- `flashSummonGrandwalkerPaySources`（fn）：W49-5（BS49-025）：flashSummonFromHand の「かわりに創界神ネクサスからNコストをボイドに支払って召喚」に使える創界神ネクサス一覧
- `GrandwalkerPayEntry`（型）：【音速】（#2525・BS51-031・037・038）：召喚コストをリザーブか pick に合う創界神ネクサスのコア（ボイド行き）で支払う形。
- `ReserveOrGrandwalkerEffect`（型）
- `reserveOrGrandwalkerEffect`（fn）：いま有効な【音速】のエントリ（無ければ undefined）
- `grandwalkerPayTotal`（fn）：創界神支払いの合計（RuleValidator・GameEngine・summonPrelude・画面が同じ式を使う）
- `onsokuFieldCoreCap`（fn）：【音速】でフィールドのコアを使える上限：置くコア（Q1026）と余分コスト（Q1028）まで。
- `grandwalkerPayCandidates`（fn）：pick に合う創界神ネクサスのうち、通常コアを持つもの（[ソウルコア]はボイドに置けないので数えない。Q22727）
- `grandwalkerPayCoresAvailable`（fn）：pick に合う創界神ネクサスから支払える通常コアの合計
- `validateGrandwalkerPay`（fn）：創界神支払いの指定の検証。cap＝余分コストを除く召喚コスト（Q1028：余分コストは創界神のコアで払えない）
- `NormalWithSoulCoreEffect`（型）：【絶対音速】（F5253-22・BS52-X03・Q8263）：通常の召喚コストの支払いに[ソウルコア]を含めるフラッシュ召喚。
- `normalWithSoulCoreEffect`（fn）
- `SummonTrashCoreToFieldGrant`（型）：F5253-29（BS53-029-e1・Q8346〜Q8349）：【音速】/【絶対音速】を持つカードを召喚するとき、
- `TrashCoreToFieldPayEntry`（型）
- `activeSummonTrashCoreToFieldGrant`（fn）
- `trashCoreToFieldPayTotal`（fn）
- `trashCoreToFieldCandidates`（fn）
- `trashCoreToFieldCapacity`（fn）
- `validateTrashCoreToFieldPay`（fn）：トラッシュの[ソウルコア]以外のコアをスピリット/創界神ネクサスに置く支払いの検証（Q8346〜Q8349）。
- `trashCoreToFieldPrecheck`（fn）：F5253-29（BS53-029）：トラッシュコア払いの前提（方式・効果有効・混ぜ払い不可）をまとめて検査
- `flashSummonKeyword`（fn）：フラッシュ召喚（flashSummonFromHand）で使われているキーワード（【武力介入】・【トップガン】等）
- `isFlashFreeSummon`（fn）：フラッシュ召喚（flashSummonFromHand payment:"free" / "freeExhaustOwnNexus"）による無償召喚か（BS35-033・CB13-…
- `isFlashHandSummon`（fn）
- `isSokuHandSummon`（fn）
- `isSoulSokuSummon`（fn）
- `activeFlashSummonFromTrash`（fn）：F1012-20（BSC20-006／CB04-034／CB10-067）：トラッシュにあるカード自身が持つフラッシュ召喚（kind:"flashSummonFromTrash"）…

## shared/rules/flashUse.ts

- `flashUseDenial`（fn）：awakening：覚醒先の instanceId（続けての【覚醒】は払い済み）
- `flashEffectDenied`（fn）：timing:"flash" の効果だけを止める（メインの効果は通す）

## shared/rules/flashUseTax.ts

- `FlashUseTaxDue`（型）
- `flashUseTaxDue`（fn）
- `flashTaxExhaustables`（fn）：代価として疲労させられる自分のスピリット
- `flashUseTaxUnpayable`（fn）：明らかに払えないときだけ true。払うと元の操作ができなくなる場合（Q27868）は宣言のときにサーバーが確かめる

## shared/rules/grandwalker.ts

- `NexusKindRules`（型）
- `nexusKindRules`（fn）：ネクサス以外（種類の欄が無い）には、種類による制限が無い
- `referencedNexuses`（fn）：「自分のネクサスが3つ以上」「自分の白のネクサスがいる間」のように、数える・いる・あるで参照するときのネクサス（Q618・Q635・Q1391）。
- `nexusInstances`（fn）：場にいるネクサスの個体すべて。効果の発生源を回すとき・instanceId で個体を探すときに使う。
- `grandwalkerSkillCostSetOnceMatches`（fn）：【神技】の支払い時に消費すべき oncePerTurn つき grandwalkerSkillCostSet 一覧（G47-24・Q22946）
- `grandwalkerSkillCost`（fn）：【神技：N】/【転神：N】でボイドに置く数。printed は印刷された N。N を変える効果（BS44-075・BS45-090・BS46-X08・BS47-X07・BS49-0…
- `printedSkillCount`（fn）：支払いに「このネクサスのコアN個をボイドに置く」を含む効果の、印刷された N。【神技】でなければ null
- `printedSkillDiscount`（fn）：支払いに「このネクサスのコアN個をボイドに置く」を含む効果の、自身の割引（G46-29）
- `activeGrandwalkerSkillCoreRedirects`（fn）：この創界神ネクサスに効いている grandwalkerSkillCoreRedirect 一覧（WS-12・BS48-X07）。
- `grandwalkerSkillPayableCores`（fn）：【神技】/【転神】の支払いに使えるコア数。通常は[ソウルコア]を除く通常コアのみ（Q22727）だが、
- `grandwalkerSkillExtraCoreCount`（fn）：F55A-12（BS55-014）：条件に合う創界神ネクサスの【神技】を発揮するとき、持ち主のフィールド/リザーブからトラッシュへ追加で置くコア数（重複加算）。
- `canPayGrandwalkerSkill`（fn）：[ソウルコア]はボイドに置けないので通常は数えない（Q22727）。exactPrintedCount=true のときは実効コストが印刷数と一致しなければ払えない（BS46-X0…
- `grandwalkerTenshinBlockedFor`（fn）：期間つき（BS50-094-2 の playerRule "grandwalkerTenshinCantActivateForPid"）：pid の創界神ネクサスすべてが【転神】を…
- `grandwalkerCoreRoom`（fn）：この創界神ネクサスにまだ置けるコア数（上限 coreLimit を守る。Q22925）
- `grandwalkerCoreGainAllowance`（fn）：globalConstraint "grandwalkerCoreGainCap"（F5054-22・SD54-015-1）：
- `grandwalkerVoidCoreGainBlocked`（fn）：F5253-26（BS53-012・Q8311・Q29697）：actorPid が効果でボイドからこの創界神ネクサスにコアを増やせない状態か。
- `grandwalkerCoreCapacity`（fn）：この創界神ネクサスに今置けるコア数（カードの coreLimit と grandwalkerCoreGainCap の小さい方）
- `grandwalkerTakeableCores`（fn）：この創界神ネクサスから to へ動かせるコア数。[ソウルコア]はボイドに置けないので数えない（Q22727）。
- `reserveTakeableForGrandwalkerPay`（fn）：takeGrandwalkerCores の alsoFromReserve:true で、リザーブから to へ動かせるコア数（G50-31・BS50-10thX03-4）。
- `grandwalkerPaySourcesAvailable`（fn）：takeGrandwalkerCores の支払い元ごとの取れるコア数と合計。起動可否の判定（payResolve）と実際の支払い（grandwalker/cores）が同じ関数を…
- `matchesGrandwalker`（fn）：創界神ネクサス1つが GrandwalkerPick に合うか。色・系統・カード名・Lv は場の今の値で見る。離れる待機中は外す
- `grandwalkerCoreTotal`（fn）：条件に合う創界神ネクサス上のコアの合計（EffectCounter と AuraCounter の grandwalkerCores 軸が共用する）
- `grandwalkersCondMet`（fn）：「条件に合う創界神ネクサスがある間」（levelAs の condition）。発生源が合体中のブレイヴなら合体先を self にする（checkAuraCondition と同じ…
- `matchingGrandwalkers`（fn）：置く・使う・数える・いるの全部が読む共通の絞り込み
- `heavyExhaustableGrandwalkers`（fn）：heavyExhaust の alsoGrandwalkers の候補。疲労状態は対象にでき、重疲労状態は外す。
- `GrandwalkerAbilityEntry`（型）
- `grandwalkerAbilities`（fn）：この創界神ネクサスが持つ【神技】／【神域】（自身の効果＋合体中の神話ブレイヴの【ネクサス合体中】効果）。
- `isGrandwalkerSkillEntry`（fn）：host（創界神ネクサス）と発生源 source・effectId の組が【神技】か（自身または合体中の神話ブレイヴ）
- `isGrandwalkerSkillEffect`（fn）：解決中の効果が指定名の創界神ネクサスの【神技】か（G46-6・BS47-019／G47-9・BS47-041）。
- `grandwalkerSkillBlockedFor`（fn）：FW1-9（BS48-072）：pid の創界神ネクサスの【神技】が発揮できない状態か（【神域】・【転神】は止めない）。
- `grandwalkerDomainBlockedFor`（fn）：F55A-10（BS55-012(B)）：gw の【神域】が globalConstraint "grandwalkerDomainDisabled" で抑止されているか（【神技】…
- `matchesGrandwalkerDestroyFilter`（fn）：destroyGrandwalker 形② の候補絞り込み（payResolve と destroyGrandwalkerHandler の両方がここを通る）

## shared/rules/handAbilityCost.ts

- `HandAbilityKeyword`（型）
- `effectResolutionColors`（fn）：カード自身の効果解決時無色化（magic.colorless・handActivated.colorless。FCB06-4・CB06-011 Q13292・Q13294）
- `selfHandAbilityCostReplace`（fn）：カード自身の手札内コスト置換（accelCostMod mode:"replace" scope:"self"。FCB06-1・CB06-006/007/008）
- `selfHandAbilityCostDelta`（fn）：カード自身の手札内コスト増減（accelCostMod mode:"delta" scope:"self"。F0911-17・CB09-061）
- `hasHandAbilityFullReduction`（fn）：手札の【アクセル】／【チェンジ】の軽減シンボルをすべて満たしたことにする（accelCostMod mode:"fullReduction"。FCB06-1・CB06-004）
- `changePayFromOppReserveKey`（fn）
- `changePayFromOppReserveEffect`（fn）：【チェンジ】使用時に相手リザーブの通常コアを支払いに充てられる効果（FCB07-18・CB07-X03）
- `changeOppReservePayAllowance`（fn）：【チェンジ】コストに相手リザーブから充当できる通常コアの上限（効果が無効なら 0）
- `validateChangeOppReserve`（fn）
- `changeOppReservePayAmount`（fn）：validateUseHandAbility と runChangeUse が同じ値を使う。明示指定があればその値（上限クランプ）、

## shared/rules/handCardTax.ts

- `HandCardTaxUsage`（型）：手札・手元のカードの使用税を掛けるときの使い方の種別。呼び出し元が必ず明示する（省略不可）
- `zoneSpiritEffectTaxFor`（fn）：G50-22（BS50-072：Q7971・Q7972）：プレイヤー対象の期間つきスピリットカード効果税。重複しない（最大値1回分）
- `FROM_HAND`（const）
- `tegamotoUseFrom`（fn）：手元（表向き・裏向き）から使うカードの場所。裏向きは中身が分からないので cardId を持たない
- `canPaySoulCoreTax`（fn）：相手の[ソウルコア]を相手のトラッシュに置く使用税（F0911-19。CB09-064）を払えるか。
- `handCardUseTax`（fn）
- `handCardUseTaxDenial`（fn）：画面（handUsageOptions）とサーバーが共用する判定。

## shared/rules/handGate.ts

- `opponentHandLimitFor`（fn）：F44-11（BS44-030 Lv2-3）：pid の手札枚数上限（相手側の opponentHandLimit の最小値）。手札増加禁止と超過破棄の両方がここを読む
- `handGainCapFor`（fn）：F50-5（BS50-028 Lv1-2）：pid が効果で from から手札を増やすときの1回の上限（発生源の持ち主の相手に掛かる）。
- `HandGainQuery`（型）：トラッシュから戻すときは、戻すカードによって止まるかが変わる（BS51-X09）ので cardId を必須にする。
- `handGainDenial`（fn）
- `ownHandDiscardModFor`（fn）

## shared/rules/handImmunity.ts

- `handImmunitySuppressed`（fn）
- `handImmuneFor`（fn）
- `handCardGrantedImmune`（fn）：F46-21（BS46-090 Lv2）：場の globalConstraint:"handCardImmuneForPid" により、手札の条件に合うカードだけが相手の効果を受け…
- `handCardSelfImmune`（fn）：手札にある特定カード1枚自身が相手の効果を受けないか（S7。旧 handSelfImmune。BS40-X04 等。Q6423・Q6448〜Q6452）。
- `handCardImmuneFor`（fn）：手札にある特定カード1枚が相手（sourceType）の効果を受けないか（手札全体耐性とカード自身耐性・絞り込み耐性の両方）
- `handIgnoresBan`（fn）：bannerPid の効果による使用禁止を、pid が手札から使うカードは受けないか。fromHand が false（手元・トラッシュなど）なら受ける。
- `opponentCantUseHandCardsActive`（fn）：F31-12：pid の相手の globalConstraint "opponentCantUseHandCards" が有効か。

## shared/rules/handSwap.ts

- `HandSwapEffect`（型）
- `SwapWithHandEffect`（型）
- `HandSwapCheckOk`（型）
- `shouldCombineAfterChangeSwapAsBrave`（fn）
- `canSwapWithFieldSpirit`（fn）：場のスピリット1体が入れ替え対象になれるかの共通判定（BS35-XX02・【チェンジ】共通）。
- `changeSwapCandidates`（fn）
- `handSwapCheck`（fn）
- `SwapWithHandCheckOk`（型）：場のスピリットから始める手札との入れ替え（kind:"swapWithHand"・F31-1）の共通判定。
- `swapWithHandCheck`（fn）

## shared/rules/handUsage.ts

- `HandUsageOption`（型）
- `HandUsageContext`（型）
- `HandUseDenialOp`（型）
- `handUseDenialKey`（fn）：viewFor（server/src/logic/handUseDenials.ts）と handUsageOptions / trashAccelOptions が共用するキー
- `modeTakesOptionalCost`（fn）：「コストNとして召喚できる」を一緒に選べる召喚の方式。コストを払う方式だけで、通常の召喚はこの外で扱う
- `handUseDenialReason`（fn）：どの使い方もできないカードを押したときに出す理由（最初の1つ）。コア不足は画面の別の表示が受け持つ
- `handUsageOptions`（fn）：手札のカードで今できる使い方の一覧を返す（光り・押したときの選択・スマホの欄で共有）
- `tegamotoUsageOptions`（fn）
- `tegamotoFaceDownUsageOptions`（fn）：裏向きの手元のカードで今できる使い方の一覧を返す（S3：コストを支払う通常召喚・マジック使用のみ。
- `trashAccelOptions`（fn）：トラッシュから直接使える【アクセル】（alsoFromTrash:true。BS42-XX01-1）の選択肢一覧。
- `hasUsableTrashAccel`（fn）
- `trashKourinOptions`（fn）：トラッシュから直接《煌臨》できるカード（from に "trash" を持つ。SD45-CP01）の選択肢一覧
- `hasUsableTrashKourin`（fn）
- `trashMagicOptions`（fn）：トラッシュから自身の効果でフラッシュ使用できるマジック（allowFromTrash）の選択肢一覧
- `hasUsableTrashMagic`（fn）

## shared/rules/ignoreEffectLevel.ts

- `effectLevelMet`（fn）

## shared/rules/imajin.ts

- `IMAJIN_SLOT_LEFT`（const）
- `IMAJIN_SLOT_RIGHT`（const）
- `isImajinBrave`（fn）：異魔神かどうかはカードの braveKind で決める（系統「異魔神」は見ない。Q29235）
- `imajinFreeSlots`（fn）：異魔神ブレイヴの空いている枠（1体目は左右両方、2体目は空いた側だけ。Q11853）
- `hostAvailableImajinSlots`（fn）：ホスト側でまだ埋まっていない異魔神の枠（左右に1つずつ合体できるスピリット BS38-RVX01 で、
- `hostsForWhileCombined`（fn）：whileCombined の指定（true / "left" / "right"）に一致するホストだけを返す
- `braveBothSlotsMet`（fn）：条件 braveBothSlots：このブレイヴ（発生源が合体元なら、そのブレイヴ）の left と right の合体元が
- `imajinSwapTargetSlot`（fn）：メインステップの合体/分離/交換で、1体合体中の異魔神ブレイヴの左右を入れ替えられるか（Q576）。
- `canSwapImajinSlot`（fn）
- `imajinDualSwapHosts`（fn）：2体合体中の左右入れ替え（2026-12-21 ユーザー指定：スマホで左を押して交換を選んだとき、
- `imajinPartnerHost`（fn）：異魔神ブレイヴに合体しているホストの「もう片方の枠」に合体しているホストを返す（2体合体していなければ null）。
- `ownImajinHasTwoSpirits`（fn）：自分のフィールドに、系統：「異魔神」を持つブレイヴ1つに自分のスピリット2体が合体しているものがあるか（F10・BS36-075）

## shared/rules/immunity.ts

- `hasMagicImmunity`（fn）：⚠️ **これは boardResistanceAgainst の内部実装**。個別に呼ぶと他の耐性軸が抜けるので、
- `ownBounceImmunityNegated`（fn）：B35-7（BSC35-038）：持ち主のスピリットすべての「相手の効果でフィールドから手札/デッキに
- `ownBounceImmunityNegatedForPid`（fn）：個体が決まっていない「すべて」形の期間つき記録を付ける時点の判定（対象はスピリットに限る前提で呼ぶ）
- `hasBounceImmunity`（fn）：発生源の持ち主の familyFilter/colorFilter 一致スピリットは、相手の効果によるバウンス
- `cantBounceActive`（fn）：globalConstraint cantBounce。発生源の持ち主基準の phase/turn を見るので hasGlobalConstraint ではなく専用に走査する
- `resolveSourceCosts`（fn）：発生源のコスト一覧（場の個体は合体ブレイヴ込みの実効コスト、場外はカード印刷コスト。CB08-059・Q1214〜Q1218）
- `resolveSourceOriginalCosts`（fn）：発生源の本来のコスト（印刷コスト）。【VPS装甲】用（Q1404〜Q1408）。
- `resolveSourceSpiritLevel`（fn）：発生源のスピリットの現在Lv。【TP装甲】用（Q1362〜Q1364）。
- `hasDestroyImmunity`（fn）：actorPid＝破壊する効果の持ち主（by:"opponent" は相手の効果だけ、by:"any" は自分の効果も防ぐ。F17）。
- `hasTimedEffectDestroyImmunity`（fn）：期間つき「効果で破壊されない」（TimedContent effectIndestructible。BS41-067）。
- `hasTimedEffectBounceImmunity`（fn）：期間つき「効果で手札/デッキに戻らない」（TimedContent effectUnbounceable。FCB07-11・CB07-050）。
- `receivingKeywordImmunity`（fn）：指定キーワード（【ソロパート】/【デュエットパート】等）の immunityGrant を今受けているか（B35-5・BSC35-035）。

## shared/rules/immunityCondition.ts

- `immunityGrantConditionMet`（fn）

## shared/rules/kaihou.ts

- `KaihouAsPlacedKeyword`（型）
- `KAIHOU_AS_PLACED_OPT`（const）
- `KAIHOU_NORMAL_OPT`（const）
- `KAIHOU_DECLINE_OPT`（const）
- `withKaihouVoidCount`（fn）
- `canTreatKaihouCoreAsPlaced`（fn）：F5253-9（BS52-036 Lv2）：自分の【天照界放】/【天界放】が発揮するとき、指定されたコアを自分のスピリットに置いたものとして発揮できる（Q8218）
- `kaihouCoreTreatedAsPaid`（fn）
- `stampKaihouAsPlacedKeyword`（fn）：誘発・バーストの解決入口で、【天照界放】/【天界放】の指定コア移動（自分の創界神→自分のスピリット）にキーワードを刻印する

## shared/rules/keywordState.ts

- `hostKindOf`（fn）：個体の種別（hostKinds 判定。創界神ネクサスは field.grandwalkers、アルティメットは field.ultimates にいる個体）
- `braveHostKindMatches`（fn）：ブレイヴ側の誘発エントリ（triggered・step）の hostKinds 判定（キーワード版と同じ意味。Q20486・#882）。
- `spiritHasKeyword`（fn）：状態を考慮したキーワード判定：カード静的 ‖ 一時付与（tempKeywords） ‖ 継続付与（keywordGrant）。
- `noteHeldKeyword`（fn）：計測用：inst が実際に持つ【keyword】のエントリを記録する。合体中のブレイヴ経由のキーワードは
- `LABELED_KEYWORDS`（const）：ラベルキーワード（KEYWORD_REGISTRY で labeled:true の項目）。TargetFilter.keyword はこの集合を
- `mustBlockGrantMatches`（fn）：mustBlockGrant が target に適用されるかの共通判定（RuleValidator.hasMustBlockAgainst と
- `spiritHasLabeledKeyword`（fn）：効果レコードの keyword ラベル（triggered/activated の effect.keyword、kind:"keyword" の宣言レコード）に
- `spiritHasKeywordOrLabel`（fn）：キーワードを「持つ」かの共通判定：26系ラベルキーワードは spiritHasLabeledKeyword、旧キーワードは spiritHasKeyword
- `derivedKeywordLabel`（fn）：KEYWORD_REGISTRY 上のラベルとは別の派生効果名を持つエントリの表示名（《神速封印》等は keyword:"fuuin" だが効果名に「神速」を含む。Q6154・Q6…
- `spiritHasKeywordNameContaining`（fn）：効果名（キーワード名）に query を含む効果を持つか（BS38 F10：Q6154・Q6171・Q6173）。
- `cardHasKeywordNameContaining`（fn）：カード（手札・手元など場に出る前）が効果名に query を含む効果を持つか（Q6239：「神速」→【神速】【ソウル神速】【烈神速】【雷神速】《神速封印》等。BS39-023-1）
- `instHasStaticKeyword`（fn）：場の個体がカード静的にキーワードを持つか（付与は見ない）。Lv表記のあるキーワードは現在のレベルのときだけ。
- `iceWallColorsOf`（fn）：【氷壁】の色（kind:"magicNegate"のcolors。BS08-032等）。同じカードの複数レベルに分かれていることがあるので
- `kidoActionColors`（fn）：【起導】のアクション（pay→activateBurstIgnoringCondition）から対象色を取り出す。色指定なしは全色
- `instStaticKidoColors`（fn）：個体自身（合体中ブレイヴ含む）が素で持つ【起導】の色。現在Lvで有効なものだけ
- `kidoColorsOf`（fn）：盤面の継続付与（keywordGrant keyword:"kido"）を含めた【起導】の色（P15-20-1）
- `grantedSpiritSoulColors`（fn）：継続付与（keywordGrant keyword:"spiritSoul"）で得た【スピリットソウル】の色（P16-13）。
- `hasDestroyAsMaxLevelGrant`（fn）：器N（BS12-057ハイドランディア【合体時】/BS12-069定規山脈）：「相手のスピリット/ブレイヴ/マジックの
- `hasContinuousKeywordGrant`（fn）：継続付与（kind: "keywordGrant"）によるキーワード保持判定（暴双龍ディラノス）
- `continuousKeywordGrantCount`（fn）：継続付与（kind: "keywordGrant"）で持つキーワードの指定数（【強襲】等、数値を伴うキーワード用。
- `targetArmorColorCount`（fn）：対象インスタンス自身が持つ【装甲】の指定色数（静的keyword・期間つきの付与・継続付与armorColorsGrantedを
- `familiesSuppressed`（fn）：状態を考慮した系統判定：カード静的 ‖ 継続付与（kind: "familyGrant"。ポム／尖兵／音鳥クルーク）。
- `flashSummonReturnSpiritCandidates`（fn）：F54C-2（BS54-057）：flashSummonFromHand（payment:"returnOwnSpiritToHand"）で手札に戻せる自分のスピリット候補
- `flashSummonExhaustNexusCandidates`（fn）：C13A-8（CB13-031(A)）：flashSummonFromHand（payment:"freeExhaustOwnNexus"）で疲労させられる回復状態の自分のネクサス…
- `flashSummonFromHandConditionMet`（fn）：kind:"flashSummonFromHand" の条件・ターン回数制限を満たすか（フラッシュ召喚・メインステップのリザーブ限定発揮の共通判定）
- `activeFlashSummonFromHand`（fn）：kind:"flashSummonFromHand"（【雷神速】・【神速封印】・BS35-033・BS37-026・BS49-X02 等）：いまフラッシュタイミングで有効なエントリ…
- `flashSummonFromHandNow`（fn）
- `hasHandKeywordGrant`（fn）：緑芽吹く原野Lv2（kind:"handKeywordGrant"）：持ち主の手札にある条件一致のカードが
- `cardFamilies`（fn）：場の外（手札・トラッシュ・デッキ・オープン・手元等）のカード状態での系統一覧（BS38-RV011 イグア・バギー：
- `cardHasFamily`（fn）
- `spiritHasFamily`（fn）
- `hasFamilyOtherThan`（fn）：指定系統以外の系統を1つでも持つか（SD39-012「系統：「武装」以外を持つスピリット」）。
- `matchesFamilyFilter`（fn）：FamilyFilter（string | string[]）共通の判定：配列指定時はいずれかの系統を持てばよい（OR）
- `bofuCountBonusFor`（fn）：持ち主フィールドの bofuCountBonus（BS08ゲラン准将Lv2）合計：【暴風】の指定数に加算する。
- `bofuCountFor`（fn）：このスピリットが持つ【暴風】の実効指定数（静的keywordのcount + bofuCountBonus合計）。
- `keywordGrantTargetMatches`（fn）：keywordGrant の付与先の絞り込み（装甲の色を組み直す continuous.ts もここを呼ぶ。2か所で欄の読み落としがあった）

## shared/rules/keywordSummonPayRewrite.ts

- `KeywordSummonPayRewrite`（型）
- `keywordSummonPayRewrite`（fn）：持ち主の場に有効な書き換えがあれば、その支払いを返す（無ければ null）。
- `keywordSummonPayRewriteKeyword`（fn）：summonedBy の文字列が書き換え対象のキーワードか。対象は無償召喚の経路を持つ

## shared/rules/kourin.ts

- `KourinEffect`（型）
- `KourinCheckOk`（型）
- `ownAllNormalCorePayGrants`（fn）：F0911-2（CB09-006・010）：自分のスピリットすべてが filter に合うカードの煌臨元になるとき、
- `hasOwnAllNormalCorePay`（fn）
- `kourinExtraOriginKey`（fn）：F0911-7（CB09-030）：下に重ねる追加煌臨元カードの候補キー
- `kourinExtraOriginViableCandidates`（fn）：F0911-7：現在の枠で選んだあとも残りの枠を埋められる候補だけを返す
- `soulWhenApplicable`（fn）：F0911-29（CB11-X01・X02）＋ SD41-007-2：soulWhen の条件（領域・ライフ・重ね先）を満たすか
- `kourinCardFieldMagicGrant`（fn）：重ねるカード側の許可（このカードは自分のフィールドのマジックカードにも重ねられる。F3435-11・BSC34-X05）
- `kourinTargetCostOptions`（fn）：F4：この個体を重ねる先にするとき、持ち主が選べるコスト扱いの一覧（本来のコストは含めない）。
- `canKourinOnto`（fn）：この個体に《煌臨》を重ねられるか（§4.2 の重ねる先の判定。1つの関数にまとめる）。
- `kourinSoulByHandDiscardEffect`（fn）：BS43-002：この個体へ重ねるとき、手札を破棄して[ソウルコア]をトラッシュに置いたものと
- `kourinCheckCard`（fn）：その回の重ね方で、このカードを重ねられるか。cardId は重ねるカード、
- `canMoveKourinSoulFromField`（fn）：場のスピリット／アルティメット上の[ソウルコア]を《煌臨》の支払い（trash/life）で取り除けるか。
- `kourinCheck`（fn）：手札（from:"tegamoto" 時は手元、from:"trash" 時はトラッシュ）のカードを通常の重ね方（全部印刷どおり）で《煌臨》できるか。
- `godKourinSourceGrandwalkers`（fn）：《神煌臨》（G46-20）／《檀黎斗神煌臨》（FCB08-11）：コア1個を取れる自分の創界神ネクサス一覧
- `godKourinDestSpirits`（fn）：《神煌臨》（G46-20）：創界神ネクサスのコア1個を置けるスピリット一覧。
- `canGodKourinPay`（fn）
- `superKourinSoulDestSpirits`（fn）：《超煌臨》（G51-24）：リザーブ/トラッシュの[ソウルコア]を置ける自分のスピリット一覧（重ねる先と同じでも違ってもよい。Q8169）
- `instIsKourin`（fn）：【煌臨中】：煌臨元カードが1枚以上ある間（Q1041）、または期間つきで【煌臨中】として扱う間（Q7906）
- `kourinWouldDeplete`（fn）：重ねた直後に維持コア不足で消滅するか（AI の候補除外用。煌臨自体はルール上可能）。
- `kourinSoulToLifeEffect`（fn）：【煌封印】（F5。BS40-CP01〜03）：この個体へ重ねるとき、[ソウルコア]をライフに

## shared/rules/kourinOrigin.ts

- `KourinOriginCandidate`（型）
- `kourinOriginCandidates`（fn）：動かせる煌臨元カードの候補。ホストがこの効果を受けない状態なら、その下のカードは動かせない
- `kourinOriginPositioned`（fn）：位置の指定（top/bottom）で決まる候補だけに絞る。choose は全候補が選べる。
- `kourinOriginPayable`（fn）：pay の cost／reviveOnDestroy.cost として払えるか（exact はちょうど枚数あること。

## shared/rules/kourinOriginMagic.ts

- `kourinOriginFlashMagicCandidates`（fn）

## shared/rules/kourinSoul.ts

- `KourinSoulPlace`（型）：[ソウルコア]のある場所（§4.1 の5つ）。個体の上はフィールド
- `KourinSoulTreatment`（型）：その回の扱い（KourinMode.soul と印刷された払い方を合わせた実効の扱い）
- `kourinSoulPlace`（fn）
- `kourinSoulTreatment`（fn）：印刷された払い方と、その回の重ね方から実効の扱いを決める。
- `KourinSoulJudgment`（型）
- `judgeKourinSoul`（fn）

## shared/rules/kyoka.ts

- `KyokaKind`（型）：の対象になる効果の種類（effectDef.ts の keyword エントリの kyoka 欄と同じ値）
- `kyokaBonus`（fn）：効果の使用者（発生源の持ち主）pid の（種類 kind）の数。effectSources＝発生源のうち
- `bpMinusBonusTotal`（fn）：自分の「BP-効果」への上乗せの合計（【強化】（黄）×1000＋bpMinusBonus の amount 合計）。
- `coreRemoveBonusTotal`（fn）：【強化】ではない「コア除去効果」の個数加算（F54B-4・BS54-015）。
- `OptionalCoreRemoveBonusEntry`（型）
- `optionalCoreRemoveBonuses`（fn）：F54B-4 拡張（BS55-024・Q8633）：任意かつ同名ターン1回の coreRemoveBonus（scope:"ownAll"）候補一覧。

## shared/rules/lend.ts

- `grantReaches`（fn）：granted.condition（発火したイベントの相手を見る条件）は含まない。誘発の側だけが見る

## shared/rules/level.ts

- `KeywordInfo`（型）：キーワードの存在と表示名（本体は shared/keywords.ts の KEYWORD_REGISTRY）
- `KEYWORDS`（const）
- `KEYWORD_GRANT_FORMS`（const）：キーワード付与（kind:"keywordGrant"）の形（本体は shared/keywords.ts の KEYWORD_REGISTRY。validate-cards が検…
- `TIMED_KEYWORD_GRANT_FORMS`（const）：期間つき付与（timedContent の type:"keyword"）で形が keywordGrant と違うものだけ上書きする。
- `keywordMatches`（fn）
- `cardHasKourin`（fn）：《煌臨》を持つカードか（kind:"kourin" エントリの有無。#1914 F1）。
- `hasKeyword`（fn）：カード静的なキーワード保持判定（一時付与・継続付与は spiritHasKeyword を使うこと）。配列＝いずれかでOR
- `instHasTriggerEffect`（fn）：指定トリガーの誘発効果（kind:"triggered"）を現在のレベルで静的に持つか（TargetFilter.hasTrigger）。
- `staticKeywordCount`（fn）：効果の levels 指定が現在のレベルで有効か（null = レベル不問）
- `effectActiveAtLevel`（fn）
- `instIsCombined`（fn）：このインスタンスが**合体しているか**（docs/design/BRAVE.md §12.3）。
- `lentSideMatches`（fn）：手元の異魔神ブレイヴから借りた側（left／right）で効く効果か。【左合体時/右合体時】（true）はどちらを選んでも含む。
- `combinedBraveEntryOk`（fn）：合体中のブレイヴのエントリは【合体時】のものだけが働く（docs/design/BRAVE.md §12 の表の #8。
- `effectActiveOn`（fn）：効果エントリが**いま発揮されているか**。レベル条件に加えて【合体時】のゲートも見る。
- `combinedBraveColorsOk`（fn）：【合体時】の色条件（X008 神星皇ストライク・アポロドラゴン＝「赤/紫/青のブレイヴとの合体時」）。
- `cardHasTeam`（fn）：カードが指定チームを持つか（kind:"allTeams"＝「すべてのチームを持つ」は全チームに当たる。カード単体で見る場所用）
- `isVanillaCard`（fn）：カードに効果の記述を持たない（バニラ）か
- `trashCardGrantedImmune`（fn）：F1012-23（CB10-071 Lv2）：場の globalConstraint:"trashCardImmuneForPid" により、自分のトラッシュの条件に合うカードが相…
- `isTrashCardProtected`（fn）：トラッシュにあるこのカードが、効果を受けない（kind:"cardSelfImmunity" zones:["trash"] または trashCardImmuneForPid ま…
- `isBurstSetImmune`（fn）：トラッシュにあるこのカードが、持ち主の指定ステップ開始時に手札へ戻るか（kind:"trashReturnAtStep"）。
- `isBurstSetDiscardImmune`（fn）：セットしているこのカードが相手によって破棄されないか（kind:"burstSetDiscardImmunity" または kind:"burstSetImmunity"）。
- `hasBurstReturnToHandOnSelfDiscard`（fn）：セットしているこのカードを自分で破棄するとき、オープンして手札に戻せるか（kind:"burstReturnToHandOnSelfDiscard"）
- `isTrashReturnAtStep`（fn）
- `instIsVanilla`（fn）：インスタンス単位のバニラ判定：カード静的（効果テキストが空）‖ 継続付与された「バニラとしても扱う」
- `instHasNoEffectsExceptAccel`（fn）：F46-18（BS46-060）：【アクセル】以外の効果を持たないスピリットか（Q7500：効果の記述を持たないスピリットも対象。
- `instEffectsSuppressed`（fn）：この個体が「持つ効果すべてを発揮しない」状態か。判定軸は2つ:
- `effectSurvivesSuppression`（fn）：「この効果は無効にされない」（unnegatable: true）は効果無効化に対してだけ残る。
- `instNonContinuousEffectsSuppressed`（fn）：この個体が「誘発・起動・Uトリガーだけを発揮しない」状態か（TimedContent effectsDisabled の exceptContinuous：BS28-082）。
- `battlers`（fn）：「効果の発生源」をすべて返す器。**フィールドに実在する発生源＋実在しないが効果を出す発生源**の両方を返す。
- `instKind`（fn）：場の個体の種別を読む唯一の入口（#2125 C-8 の前段）。
- `effectSources`（fn）
- `whileInTrashKinds`（fn）
- `effectSourcesWithTrash`（fn）：effectSources に、トラッシュにある間だけ働く継続効果（whileInTrash:true。G50-1・BS50-001等）の仮想発生源を足す。
- `nexusEffectsStopped`（fn）：場のネクサス1つの効果が止められているか。常在効果は effectSources が外すが、誘発・ステップ効果は
- `nexusEffectsDisabledFor`（fn）
- `isVirtualSource`（fn）：このインスタンスがターン限定の仮想発生源（マジックが貸した継続効果）かどうか。
- `instHasCost`（fn）：状態を考慮したコスト判定：カード本来のコスト ‖ 一時的に「コストとしても扱う」値（tempAlsoCosts） ‖
- `instCostDelta`（fn）：このインスタンスに掛かっている**コストの増減の合計**（「このターンの間、コスト+3する」など）。
- `instBaseCost`（fn）：このインスタンスの「本来のコスト」。asSpiritThisTurn（このターンだけスピリットとして扱われている
- `instCostWithoutBraves`（fn）：合体しているブレイヴのコストを除いた、ホスト自身のコスト（X06「合体条件をコスト7以上」の比較用。合体後も条件を満たしているか確かめ直すため）
- `instFamilies`（fn）：このインスタンスの「カード側の系統」。braveStatsAsContinuous / asSpiritThisTurn があればその系統で置き換わる
- `instAllCosts`（fn）：インスタンスが「扱われている」コストの一覧（本来のコスト＋tempAlsoCosts＋alsoCostsContinuous）。
- `cardHasColor`（fn）：カード（手札・デッキ・トラッシュ＝インスタンスが無い経路）の色判定。
- `cardColorsInZone`（fn）
- `hasAtLeastColors`（fn）：色数の下限（「N色以上」）と1色だけ（「赤1色」）の述語。場の個体（instColors）・
- `isOnlyColor`（fn）
- `cardMatchesSummonPick`（fn）：召喚するカードが pick（種別・系統・コスト・色・名前・チーム等）に合うか（カード静的な判定）。
- `instHasColor`（fn）：状態を考慮した色判定：master色 ‖ 一時付与された色（timedColors。アディショナルカラー） ‖
- `instColors`（fn）：状態を考慮した色の一覧。「発生源の色」を装甲判定などへまとめて渡すときに使う
- `instColorsIgnoringBraves`（fn）：合体しているブレイヴから与えられる色を除いた、合体元自身の今の色（F3435-28・SJ19-04）。
- `hostOnlyColorIgnoringBraves`（fn）：合体元自身がちょうどこの1色か（F3435-28）。triggered condition・if cond・magicFreeGrant の3か所が共用する
- `colorlessGrantKind`（fn）：inst（pid のスピリット）が、継続の kind:"colorlessGrant"（期間の指定なしの「色を無いものとして扱う」）で
- `colorlessWhenAttacking`（fn）
- `opponentFieldColorCount`（fn）：持ち主から見た相手フィールド（スピリット+ネクサス）の色の種類数（重複除く）。
- `fieldColorCount`（fn）：指定した陣営（side）のフィールドの色の種類数（重複除く）。自分側は side に持ち主を渡す（X13-16 バースト条件：自分のスピリットの色が2色以上）
- `ownFieldOnlyColor`（fn）：自分のフィールド（スピリット+ネクサス）のカードがすべて指定色1色だけか。
- `ownFieldOnlySelfAndNamed`（fn）：自分のスピリット/アルティメットが、発生源自身とカード名に nameContains を含むちょうど1体だけか
- `instTeams`（fn）：個体が所属するチーム（CardData.team の静的な所属＋grantTeams で付与されたもの）。
- `spiritCountWeight`（fn）：---- スピリットの「数を数える」ときの重み ----
- `ownTeamAtLeast`（fn）：自分フィールドに指定チーム（CardData.team）所属のスピリットがcount体以上いるか。
- `ownDistinctTeamSpiritCount`（fn）：チーム名が異なる自分のスピリット数（2026-12-16 確定・Q11846）。
- `ownFamilyNameKindsAtLeast`（fn）：自分フィールドの指定系統スピリットの「異なるカード名の種類数」が count 以上か（F14。
- `ownAllHaveTeam`（fn）：自分のフィールドのスピリット/ネクサスが1体以上あり、そのすべてが指定チーム（CardData.team）に所属するか。
- `ownAllHaveFamily`（fn）
- `ownAllBattlersHaveFamily`（fn）
- `ownAllBattlersNameIncludes`（fn）
- `ownAllSpiritsHaveFamily`（fn）
- `ownAllUltimatesHaveFamily`（fn）
- `ownAllNexusesHaveFamily`（fn）
- `currentLevel`（fn）：現在のレベルとBP。timedLevel（このターンの上書き）または levelAsContinuous（継続置換）が
- `displayLevel`（fn）：「見た目・他のカードから見えるレベル」。**効果の発揮判定にだけ効く置き換え**
- `instInShinkaihoState`（fn）：真界放状態（26系《真界放》）: soulCoreRequired のLv（常にLv2）に現在いること。
- `bravesOf`（fn）：ホストに合体しているブレイヴの実体。参照が切れている（実体が既に無い）ぶんは黙って落とす
- `hostsOf`（fn）：ブレイヴが合体しているホスト。**異魔神ブレイヴは2体返す**（実体1つ・参照2本）。神話ブレイヴは創界神ネクサスも含む
- `lentSpiritsOf`（fn）：ホストが置かれたスピリットカードから得ている仮想発生源の一覧（SJ19-02）
- `selfHostsOf`（fn）：効果文の「このスピリット」が指す実体の一覧。得たスピリット効果・合体中ブレイヴはホスト、それ以外は自身1体
- `selfHostOf`（fn）：効果文の「このスピリット」が指す代表1体（得た効果・合体中ブレイヴでホストが無ければ自身にフォールバック）
- `battlerOwnerOf`（fn）：個体を持つ側。スピリット・アルティメット・創界神ネクサスのどれにも無ければ "p2"（従来の直書き `spirits.includes(x) ? "p1" : "p2"` と同じ既…
- `braveLevelOf`（fn）：合体状態のブレイヴのレベル。**合体スピリット上のコア数**（＝ホストのコア数）を
- `braveBpBonus`（fn）：合体しているブレイヴが足す「合体時BP+」の合計。**ホストのコア数で合体状態のレベルが変わる**ため、
- `braveKeepCores`（fn）：スピリット状態のブレイヴを場に残すのに必要なコア数（＝**スピリット状態の**Lv1維持コスト。§1.4）。
- `matchingImajinSlots`（fn）：異魔神ブレイヴの左右の枠のうち、対象ホストが合体条件を満たす枠を返す
- `matchesBraveCondition`（fn）：このブレイヴが対象のスピリットに合体できるか（合体条件。§1.2）。
- `instLevels`（fn）：このインスタンスが参照すべきレベル表。asSpiritThisTurn の上書きがあればそちらを使う
- `adjustedLevels`（fn）：Lvコストの増減をレベル表に反映する。場の個体（instLevels）と、これから出すカード（summonLevels）が共用する。
- `instMinLevelCores`（fn）：インスタンス単位の維持コア数（最小レベルに必要なコア数）。
- `isSpiritOnField`（fn）：指定インスタンスがそのプレイヤーのフィールドにスピリットとして存在するか
- `isOnFieldAnyZone`（fn）：この個体が**まだ場にいるか**（スピリット／ネクサス／**合体中のブレイヴ**）。
- `fieldInstanceAnyZone`（fn）
- `ownCoresTotal`（fn）：自分のフィールド（スピリット・アルティメット・ネクサス・合体中ブレイヴの上）＋リザーブ＋トラッシュのコア合計。

## shared/rules/levelCostOrder.ts

- `fieldLevelCostKey`（const）
- `recordLevelCostKey`（const）
- `LevelCostAdd`（型）
- `sumAfter`（const）
- `effectiveOpponentMinBonus`（fn）：最低Lvを固定しているときは、後から足された相手の加算だけが「相手による消滅」の原因になる（Q23049）

## shared/rules/lifeGuard.ts

- `lifeGuardsApplying`（fn）：この減少に当たる lifeGuard を集める。アタックでは sourceInstance がアタッカー
- `lifeGuardBounds`（fn）：当たった lifeGuard 全部を畳んだ「減らせる量」の上限・下回れない値・相対減算量の合計
- `noteLifeGuardTotal`（fn）：実際に減ったぶんを、記録してからの合計（total）の lifeGuard に足す（アタック・効果・コスト支払いすべて。recordLifeLoss から呼ぶ）。
- `noteLifeGuardedDealt`（fn）：per:"sourceWhileActive" の累計に足す。ライフが減る前の盤面でこの制限が効いていたかを見るので、呼び出し側が

## shared/rules/lifeToll.ts

- `LifeTollRequirement`（型）
- `normalLifeOfBoard`（fn）：ライフにある通常のコアの数（[ソウルコア]はボイドに置けないため除く。Q16881）
- `lifeTollTotalCount`（fn）
- `lifeTollCountsByDest`（fn）
- `lifeTollCanPay`（fn）：指定された lifeToll 群を pid がライフから支払えるか（ボイド行きは通常コアのみ、トラッシュ行きは[ソウルコア]可、ライフ減少不可も見る）
- `lifeTollRequirementsForSummonEffect`（fn）：召喚時/配置時効果（『このスピリット/ブレイヴの召喚時』『このネクサスの配置時』）を発揮するときに必要なライフ支払い一覧。
- `lifeTollRequirementsForSummon`（fn）：召喚するときに必要なライフ支払い一覧（SD40-001・BS48-085・BS53-002）。
- `lifeTollSummonDenial`（fn）：召喚前の可否判定（summonDenial が呼ぶ）：必要なライフコアを置けなければ召喚不可（Q16881・Q8291）

## shared/rules/magicAs.ts

- `MagicCheckZone`（型）
- `MagicEffectEntry`（型）
- `isMagicCard`（fn）：対象カードがそのゾーンでマジックカードとして扱われるか。
- `cardIsType`（fn）：場の外にあるカードがその種別か。マジックとしても扱うスピリットカードは spirit と magic の両方に当たる
- `revealedAsEffect`（fn）：F46-4（BS46-087・090・RV009〜RV012）・FCB08-21（CB08-076）：自分の（指定色の／省略時は任意色の）効果でデッキからオープンされたとき
- `MagicEntryCapture`（型）：使用を決めた時点で捕捉するマジック効果エントリの一覧。引数/action で解決まで運ぶ
- `magicEntryCaptureOf`（fn）
- `magicEffectsOf`（fn）：そのカードをマジックとして使用するときに使える kind:"magic" エントリ一覧（自身のエントリ＋magicAsGrant の仮想エントリ）

## shared/rules/magicRestriction.ts

- `hasMagicRestriction`（fn）：マジック使用制約（kind: "magicRestriction"）の判定。両陣営のフィールドを走査し、
- `OncePerTurnMagicUseKind`（型）
- `activeOncePerTurnMagicSources`（fn）：今有効な restriction:"oncePerTurnAll" を持つ発生源（個体と効果エントリ）を列挙する。
- `oncePerTurnMagicLimitReached`（fn）：「お互い、ターンに1回しかマジック（/【アクセル】）を使えない」（restriction:"oncePerTurnAll"）の判定。
- `hasMagicBanAll`（fn）：手札からのマジック・【アクセル】使用の全面禁止（restriction:"banAll"）。CB01 FC1-5c・CB01-046-3（Q12863）。
- `hasMagicCostLock`（fn）：コスト上限によるマジック使用制約（restriction:"costLimitAll"）の判定。
- `hasMagicColorBan`（fn）：色によるマジック使用制約（restriction:"colorBanAll"）の判定。お互いに効くので

## shared/rules/magicUse.ts

- `oncePerTurnByNameDenial`（fn）：同名カードの効果をターンに1回しか使えない（magic・handActivated で共用。Board.magicEffectsUsedByName に記録）
- `magicUseRestriction`（fn）
- `effectMagicUseDenial`（fn）
- `canPayMagicFreeUseSurcharge`（fn）
- `magicFreeUseTimingOf`（fn）
- `MagicFreeUseCandidate`（型）
- `magicFreeUseCandidates`（fn）

## shared/rules/mainStepSelfSummon.ts

- `MainStepSelfSummon`（型）
- `MainSummonFromTrash`（型）
- `activeMainStepSelfSummon`（fn）
- `activeMainSummonFromTrash`（fn）：C15A-9（CB15-029）：自分のメインステップにトラッシュの指定カードを除外して自身を無償召喚できる効果

## shared/rules/nexusCount.ts

- `nexusCountWeight`（fn）
- `countNexusesWeighted`（fn）

## shared/rules/nexusDestroyGrandwalker.ts

- `nexusDestroyAllowedGrandwalkers`（fn）

## shared/rules/onlyUsableBy.ts

- `onlyUsableDenial`（fn）

## shared/rules/onstage.ts

- `attackInsteadDenial`（fn）：公式にこの枠の条件を定めた記録は無い。アタック宣言のかわりに使うので、アタックを宣言できない個体には使わせない読み（2026-12-04 実装役。要確認）。
- `onstageSubstituteOptions`（fn）：【オンステージ】の戻しを疲労で代えられる発生源（globalConstraint "onstageReturnSubstitute"。BSC18-039-1・BSC23-X02-2…
- `armorShinkaSubstituteSources`（fn）：【アーマー進化】の「自分のスピリット1体を手札に戻す」を疲労で代えられる発生源（globalConstraint "armorShinkaReturnSubstitute"。CB0…
- `onstageSubstituteSource`（fn）

## shared/rules/oppReservePay.ts

- `hasSummonPayFromOppReserve`（fn）
- `oppReservePayAllowance`（fn）：相手リザーブから召喚コストに充当できる通常コアの上限（効果が無効なら 0）
- `validateSummonOppReserve`（fn）
- `summonOppReservePayAmount`（fn）：validateSummon と doSummon が同じ値を使う。明示指定があればその値（上限クランプ）、

## shared/rules/payBurst.ts

- `canActivateBurstIgnoringConditionShared`（fn）

## shared/rules/payDesignate.ts

- `designatePayableShared`（fn）
- `designateThenDestroyPayableShared`（fn）：designate の直後に「指定した個体の実効BP以下を破壊する」（filter.maxBpAsLastTarget）が続く形の成立判定。

## shared/rules/payDiscard.ts

- `discardPayableShared`（fn）

## shared/rules/payEffectCost.ts

- `effectCostDiscountNexusShared`（fn）：「Nコスト支払う」の肩代わりネクサス（effectCostExhaustDiscount）
- `isReserveTollShared`（fn）

## shared/rules/payMoveCards.ts

- `moveCardCandidatesShared`（fn）
- `moveCardsPayableShared`（fn）

## shared/rules/payMoveSoulCore.ts

- `moveSoulCoreAllowedShared`（fn）
- `findOwnInstance`（fn）
- `moveSoulCoreSourceInstanceShared`（fn）
- `moveSoulCoreFromFilterOkShared`（fn）
- `moveSoulCoreDestinationCandidatesShared`（fn）

## shared/rules/payResolve.ts

- `ACTIVATED_PAY_TYPES`（const）：起動能力の pay の cost／then に現れる type（#1529 承認コメントの範囲。sequence は入れ子も含む）
- `payActionSupportedForShared`（fn）：共有判定でサーバーと同じ答えが出せる形か。hasCounted はサーバーが countEffectCounter を
- `activatedPayUnsupportedReason`（fn）：起動能力の pay が共有判定の範囲外なら理由を返す（validate の全カード走査用。範囲内なら null）
- `removeCoresKyokaBonusShared`（fn）
- `lifePayableTo`（fn）：自分のライフから to へ置けるコアの数。ライフの[ソウルコア]はボイドに置けない（トラッシュも、置けない効果を受けている間は同じ）
- `removeCoresAchievableCountForPayShared`（fn）
- `canPayResolveShared`（fn）
- `unpayableReasonShared`（fn）
- `judgePayShared`（fn）
- `unpayablePayReasonShared`（fn）
- `viableModeIndexesShared`（fn）：chooseActionMode viableOnly の提示絞り（共有版）

## shared/rules/pierce.ts

- `ArmorName`（型）
- `ALL_ARMOR_NAMES`（const）：効果名に「装甲」を含む耐性のすべて（【弾幕】は「装甲」を含まないため入れない）
- `Pierce`（型）：名前で挙げた耐性だけが防げる（空なら何でも貫く）／名前で挙げた耐性だけを貫く／
- `pierces`（fn）：貫通 pierce が、耐性 by（null＝「効果を受けない」「破壊されない」「疲労しない」「コア除去耐性」など名前の無い耐性）を貫くか。
- `hasSourceTypePierce`（fn）：発生源種別による貫通（ignoreSourceTypes）を含むか。含まないときは従来の高速経路（boolean写し等）をそのまま使える

## shared/rules/pierceGrant.ts

- `PierceGrantCategory`（型）
- `PierceGrantSource`（型）
- `grantedPierceFor`（fn）

## shared/rules/presentHandAbility.ts

- `returnSummonAffordability`（fn）：「自分のスピリットを手札に戻して召喚する」（【アーマー進化】・【ジョグレス進化】等）について、
- `minTrashReturnCountForSummon`（fn）：「トラッシュの〜を N 枚まで手札に戻すことで、戻した枚数×K コスト軽減して召喚する」（CB05-054-e1）について、
- `presentHandAbilityDenial`（fn）

## shared/rules/rebirthBan.ts

- `isNexusFlipBlocked`（fn）

## shared/rules/reductionFill.ts

- `reductionFillTotal`（fn）：F52B-20（BS52-X08 Lv2【神域】）＋ F54B-10（BS54-021・BS55-011 自己軽減充足）：指定条件のカードを召喚/配置/使用するとき、色・種別を問わ…
- `reductionFillColorUnits`（fn）：F54A-12（BS54-TX01）：指定条件（OR配列）のカードの召喚/配置/使用時に、指定色の軽減シンボルだけを count 個満たす柔軟単位を返す
- `hasFieldFullReduction`（fn）：C13A-14（CB13-042）：場の発生源が、指定条件のカードを手札等から召喚/配置/使用するとき、軽減シンボルすべてを満たしたものとして扱うか

## shared/rules/regulation.ts

- `Regulation`（型）：banlist:true は to 指定があるときだけ（改定データは to の時代のものを使うため）。
- `NO_REGULATION`（const）
- `isNoRegulation`（fn）：制限なし（範囲の指定も banlist も無い）か。「制限なし」の判定は全部これに寄せる
- `Banlist`（型）：改定データ1回分（data/banlist/rev<NN>.json の形。指定はカード名で、同名の別番号もまとめて効く）
- `ERA_REVISIONS`（const）：時代（ERAS の並び）→ 使う改定番号。編の終わり時点の改定。
- `eraHasBanlist`（fn）
- `setBanlists`（fn）
- `banlistForEra`（fn）
- `banlistsFromApi`（fn）：GET /api/banlist の応答（区分ごとにカード名と当たる cardId）から、判定に要る名前の列だけ取り出す
- `parseRegulation`（fn）：外から来た値（socket・HTTP の payload）の検査。未指定は制限なし（現行クライアント互換）。
- `regulationKey`（fn）：待ち行列を分けるためのキー（条件の組がまったく同じ人どうしだけ組む）
- `regulationLabel`（fn）：条件がそのまま読める表示用のラベル
- `regulationProblems`（fn）：デッキが対戦の条件を通るか。問題をすべて配列で返す（問題がなければ空配列）。
- `checkRegulation`（fn）：デッキが時代の禁止・制限を通るか。問題があれば先頭のエラー文、なければ null
- `decksPassingRegulation`（fn）：おまかせ抽選の候補を、その regulation を通るデッキだけに絞る（判定はここ、クライアントは呼ぶだけ）

## shared/rules/rensa.ts

- `rensaIgnoresCondition`（fn）：【連鎖】の条件無視（SD11-X02【合体時】「このスピリットの【連鎖】は、条件を無視して発揮する」）。
- `ownColorSymbolsMet`（fn）：「自分の指定色のシンボルがN個以上の間」の継続効果の条件。【連鎖】の印（keyword:"rensa"）が付いていれば、条件の無視も見る

## shared/rules/resistance.ts

- `ResistanceCategory`（型）：耐性の分類。**分岐用ではなくログ・UI表示用**（呼び出し側は「防がれたかどうか」だけ見ればよい）
- `Resistance`（型）
- `EffectAttempt`（型）：「何をしようとしているか」。耐性ごとに効く操作が違うので、**この2軸は必ず渡す**
- `combinePierce`（fn）：複数の貫通条件（アクション自身と継続効果など）を合成する
- `effectSourceTypeMatches`（fn）：「スピリットの効果で」「マジックの効果で」等の発生源種別の条件判定の集約（BS32-X05 C）。
- `boardResistanceAgainst`（fn）：盤面だけで決まる耐性を判定する。防がれるなら理由を、通るなら null を返す。
- `untargetableAgainst`（fn）：「対象にならない」は**対象指定の効果だけ**を防ぐ（範囲効果はすり抜ける）。防ぐ効果ではないので貫通されない
- `hasUntargetableConstraint`（fn）：constraint:"untargetableByOpponent" だけを見る（immuneToOpponentThisTurn は上で別扱いにしたので含めない）。
- `isInBattle`（fn）：現在のバトルに参加しているか（サーバーの isInCurrentBattle と同じ判定。Board だけで決まる）
- `isExhaustImmuneOnBoard`（fn）：【疲労しない】（kind:"exhaustImmunityGrant"。トランプの王国）。
- `continuousEffectReaches`（fn）：相手の継続効果（相手に与える制約・常時のBP増減・期間つきの範囲効果・指定アタック）が、この個体に届くか。
- `hasFullEffectImmunity`（fn）
- `hasNexusEffectImmunity`（fn）：お互いのネクサスすべてが、発生源の持ち主から見た相手の against 種別効果（バースト除く）を受けないか（BSC22-X04-2・Q11778・Q11779）

## shared/rules/revealGroups.ts

- `BeforeOnKourinOpenEntry`（型）
- `extractRevealHandGroups`（fn）：EffectAction の木から revealHandGroups.groups をすべて取り出す（無ければ空配列）
- `cardMatchingGroupIndices`（fn）：各カードが groups のどの添字に一致するかを返す
- `canAssignCardsToGroups`（fn）：chosen の各カードに互いに異なるグループ番号を1つずつ割り当てられるか（二部マッチング）
- `maxMatchingCardsForGroups`（fn）：非対話用：最大枚数となるカードの添字列を返す（元の並び順を保つ）
- `selectableIndicesForGroups`（fn）：対話トグル選択用（FC1-1）：既に選択中の添字（解除可能）＋追加しても割り当て可能な未選択の添字
- `additionalCandidatesForGroups`（fn）：1枚ずつ追加選択用（FC1-6）：未選択かつ追加しても割り当て可能な添字
- `findBeforeOnKourinOpenSources`（fn）：場の beforeOnKourinOpen の発生源のうち、ステップ・ターン・対象スピリットの条件を満たすものをすべて返す

## shared/rules/rokuten.ts

- `rokutenColorBonus`（fn）：自分の【六天連鎖】/《六天転醒》の条件に足すシンボル色数の合計（重複不可ではないため合算）
- `rokutenSymbolColorCount`（fn）：【六天連鎖】/《六天転醒》の条件で数える自分のシンボル色数（実シンボル色数＋rokutenColorBonus。上限6色）

## shared/rules/sagaBrave.ts

- `isSagaBrave`（fn）：神話ブレイヴかどうかは種類の表で決める（系統「神話」からは推し量らない。Q29236）
- `isGrandwalkerHost`（fn）：この個体が場の創界神ネクサス（field.grandwalkers）にいるか
- `allBraveHosts`（fn）：合体先になり得る場の個体すべて（スピリット・アルティメット・創界神ネクサス）。
- `isCombinedWithGrandwalker`（fn）：この合体中ブレイヴが創界神ネクサスと合体しているか（Q1209・Q1210）
- `nonGrandwalkerCombinedBraves`（fn）：創界神ネクサスと合体中のブレイヴを除いた合体中ブレイヴ一覧。
- `matchesNexusBraveCondition`（fn）：神話ブレイヴが創界神ネクサス host の合体条件（nexusBraveCondition）を満たすか（Q1202・Q1203）。
- `matchesAnyBraveCondition`（fn）：スピリット・アルティメット・創界神ネクサスのどれに対しても使える合体条件の共通入口（Q1203・Q1212）
- `ignoresSummonTriggerByCostOnGrandwalker`（fn）：Q1210：創界神ネクサスへ直接合体した神話ブレイヴは、「『このブレイヴの召喚時』効果は発揮しない」を受けない
- `sagaOnceHost`（fn）：神話ブレイヴが創界神ネクサスに合体しているとき、「ターンに1回」の記録の置き場（Q20715）。

## shared/rules/selfCostAs.ts

- `anyBraveOnField`（fn）：お互いの場にブレイヴ（合体中・スピリット状態とも）が1つ以上あるか
- `resolveSelfCostAs`（fn）：条件を満たしていれば置き換え後のコスト、満たさなければ undefined を返す

## shared/rules/setBurst.ts

- `setBurstDenial`（fn）

## shared/rules/soulCore.ts

- `instanceHasPhysicalSoulCore`（fn）：この個体（合体中のブレイヴならホスト）に実物の[ソウルコア]が置かれているか（支払い・コア除去の計算用。F46-27 の「置かれているものとして扱う」は含めない）
- `instanceHasSoulCore`（fn）：この個体（合体中のブレイヴならホスト）に[ソウルコア]が置かれているか（部品 A・B 共通＋F46-27 の「置かれているものとして扱う」）
- `keishoExcludedTeamAtLeast`（fn）：直近の《継召》（exTrashReduction）で除外したカードのうち、指定チーム（CardData.team）所属が
- `selfHasSoulCore`（fn）：発生源自身に[ソウルコア]が置かれているか（部品 A。発生源が無い解決では不成立）
- `soulCoreInZone`（fn）：自分／相手の[ソウルコア]が指定の場所にあるか（部品 E）。
- `removableCoresAt`（fn）：行き先 to に応じて、指定の場所（リザーブ／トラッシュ／場の個体）から取り除けるコアの総数を返す。

## shared/rules/soulCorePayRewrite.ts

- `SelfSoulCoreToTrashRewriteOption`（型）
- `isSelfSoulCoreToTrashCost`（fn）：「このスピリットの[ソウルコア]をトラッシュに置く」コスト（pay の moveSoulCore from:"self" to:"trash"）か
- `selfSoulCoreToTrashRewriteOption`（fn）：対象スピリットの「このスピリットの[ソウルコア]をトラッシュに置く」を「Nコスト支払う」に変更できる効果を探す。
- `canPayRewrittenSoulCoreCost`（fn）：変更先の「Nコスト支払う」が現在支払えるか（リザーブ＋フィールドのコアから払える。Q12433）

## shared/rules/soulCoreTrashBlock.ts

- `soulCoreToTrashBlocked`（fn）：globalConstraint "opponentNoSoulCoreToTrash"（BS49-073・BS51-075）および
- `soulCoreFromTrashBlocked`（fn）：playerRule "noSoulCoreFromTrash"（F53A-5・BS53-021）：pid がトラッシュの[ソウルコア]を
- `reservePayableToTrash`（fn）：トラッシュへの支払いに使えるリザーブのコアの数（[ソウルコア]をトラッシュに置けない間は、通常コアだけ）

## shared/rules/stepCondition.ts

- `stepConditionMet`（fn）：inst＝発生源（合体中のブレイヴのこともある）。refreshedInstanceIds はリフレッシュステップで

## shared/rules/stepOrder.ts

- `StepOrderState`（型）
- `NORMAL_STEP_ORDER`（const）
- `SWAPPED_STEP_ORDER`（const）：【煌革命】（BS42-X05）：リフレッシュステップとアタックステップを入れ替えた進行順（Q6817）
- `stepOrderFor`（fn）：そのターンのステップ順を返す
- `nextStep`（fn）：現在の状態から、次に進むべきステップを返す（エンドステップの次は null）。
- `stepOrderIndex`（fn）：画面の通知キュー等でステップの前後比較に使う順番値

## shared/rules/summonCostAll.ts

- `SummonCostAllOption`（型）
- `summonCostAllOptions`（fn）：手札の cardData を召喚するときに選べる「pay コストで召喚コストすべてを支払う」の一覧。
- `summonCostAllPayment`（fn）：選んだ pay で召喚コストすべてを支払えるなら、実際に払う額（＝pay そのもの。余分コストは
- `noteSummonCostAllCoverage`（fn）：選んだ pay の発生源エントリを発火として記録する（通常召喚の入口から呼ぶ）

## shared/rules/summonExhaustChoice.ts

- `SummonExhaustChoice`（型）
- `summonExhaustChoice`（fn）：手札・手元の cardId を召喚するとき、疲労状態での召喚を選べる効果（発生源つき）。無ければ null

## shared/rules/summonExtraExclude.ts

- `trashExcludeWeight`（fn）：sourceCard の効果で targetCardId をトラッシュから除外するとき、最大何枚分として扱えるか（通常は1、CB08-021 がトラッシュにあれば対象は2）
- `weightsReachTarget`（fn）：各カードは1枚分または weight 枚分として数えられる（「2枚分としても扱う」：CB08-021）。
- `extraExcludeCountSum`（fn）：選んだトラッシュのカード群を、最大枚数分（2枚分扱い込み）で数えた合計
- `extraExcludeSatisfies`（fn）：選んだトラッシュのカード群が、requiredCount 枚分の除外を満たすか
- `extraExcludeDisplayCount`（fn）：画面表示用の「X/13枚」の数（2枚分扱い込みで数え、必要枚数をちょうど満たしていれば上限の requiredCount に丸める）
- `extraExcludeHasChoice`（fn）：候補すべてを除外せずに済む（選ぶ余地がある）か。どの1枚を外しても必要枚数に届かないときは false（全除外が確定）
- `pickAutoSummonExtraExclude`（fn）：AI・非対話用の自動選択：2枚分扱いのカードを優先して少ない枚数で済ませる（同じ重みならトラッシュ末尾から）

## shared/rules/summonGate.ts

- `summonConditionCounterSupported`（fn）
- `SummonAttempt`（型）
- `countSummonsThisTurn`（fn）：このターンに召喚したカードの記録のうち、条件に合うものの数（#1812）。
- `placeDenial`（fn）：ネクサスを場へ出す入口の禁止の問い合わせ（コストを支払わずに配置する効果が、配置の前に呼ぶ）。
- `globalConstraintsOf`（fn）
- `summonConditionIgnoreExhaustSources`（fn）：発生源を疲労させることで召喚条件を無視できる発生源（SD36-005）。条件を満たしている・条件が無いときは空
- `summonConditionMet`（fn）：召喚条件の判定。支払いでコアが尽きて条件のスピリットが消えても、宣言時に満たしていれば召喚できる（Q487）ので、
- `printedSummonConditionMet`（fn）：召喚条件を無視する効果を見ない、印刷された条件だけの判定（【召喚/煌臨条件】の《煌臨》側も使う）
- `summonConditionIgnoreNeedsSoulCore`（fn）：通常の召喚条件を満たさず、支払いに[ソウルコア]を含める summonConditionIgnore（BS34-002-1 等）でだけ
- `isCantSummonOrKourinSuppressed`（fn）：FCB07-13（CB07-057 レッドカード・Q26277）：召喚/《煌臨》を止める発生源（banOwnerPid / banInst）が、
- `isTrashReturnToDeckBlocked`（fn）：FCB07-13（CB07-057 レッドカード・Q26276）：トラッシュにあるカードすべてがデッキに戻せない状態か。
- `summonDenial`（fn）
- `SummonZone`（型）
- `fchangeCostAs`（fn）
- `SummonCandidateContext`（型）
- `summonFromHandFreeCandidateMatches`（fn）
- `effectSummonPayable`（fn）：効果召喚の支払い（固定額1等）＋維持コア＋通行料を、リザーブとフィールドのコアで払えるか。
- `summonZones`（fn）
- `summonZoneCards`（fn）
- `noFreeSummonForPidDenial`（fn）：F30-2（BSC30-002-1）：期間つきの「コストを支払わずに召喚できない」（noFreeSummonForPid）の判定。

## shared/rules/summonLevelCost.ts

- `levelCostModCostIn`（fn）：levelCostMod の costIn（対象コストの絞り込み。BS32-X02-2）の述語。場の個体への加算（continuous.ts）と
- `summonLevelCostBonus`（fn）
- `summonLv1Lock`（fn）：「Lv1コストを◯にする。この効果以外でLv1コストは変更されない」（F7。BSC17-X02-3）が
- `summonMinCores`（fn）：これから場に出すカード（召喚・配置・入れ替え・【不死】・トークンなど）の置くコアの最小。
- `summonLevels`（fn）：これから出すカードのレベル表（Lvコストの増減を反映したもの）。置く数から Lv を求めるときに使う

## shared/rules/summonMode.ts

- `SummonMode`（型）：召喚の方式の型だけ（#1756）。一覧と判定は summonModes.ts。
- `SummonModePayment`（型）
- `SummonModeDef`（型）
- `SummonExhaustAnswer`（型）：召喚の手順（fireSummonSequence）へ運ぶ「疲労状態で召喚するか」の答え（kind:"optionalSummonExhausted"）。

## shared/rules/summonModes.ts

- `flashSummonLabel`（fn）：ラベルは効果文の見出しではなく、エントリ自身の keyword から決める（#2530）。
- `summonModesFor`（fn）：いまこのカードで使える召喚の方式（タイミングと持ち物だけを見る。払えるかは呼び出し側）
- `summonModeAvailable`（fn）

## shared/rules/summonPrelude.ts

- `SummonPreludeEffect`（型）
- `SummonOrigin`（型）：召喚するカードの出どころ（どの置き場の何番目か。#2559）。
- `SummonPreludeEntry`（型）
- `SummonPreludeSpec`（型）
- `activeSummonPreludes`（fn）：プレイヤー pid が cardId を召喚するときに発動する summonPrelude の一覧（手札の自身効果→場の発生源の順）
- `preludeExhaustCause`（fn）：召喚前の疲労効果（BS39-023 等）の ExhaustCause を組み立てる（軽減判定と実行で同じ原因を使う）
- `summonPreludeExhaustEffective`（fn）：選んだ相手が「この効果で疲労する」か（すでに疲労済み・装甲・相手の効果で疲労しない等で防がれるなら false＝軽減0）
- `summonPreludeSpecs`（fn）：各 summonPrelude 効果の候補個体・選べる数・案内文を1か所で組み立てる（画面とサーバー共用）
- `preludeTargetOf`（fn）
- `preludeCoreAllocationsOf`（fn）
- `validateSummonPreludeTargets`（fn）：preludeTargets の妥当性検証（候補に入っているか・数の範囲・重複なし）
- `preludeTargetKey`（fn）
- `summonPreludeSetCost`（fn）：選んだ preludeTargets によって召喚コストを置き換える値（reduceBy.kind:"setCost"。無ければ undefined）
- `freeSummonPreludeSetCost`（fn）：効果による手札召喚の事前判定向け：onFreeSummon:"ask" で選べる setCost 型の召喚前代価があればその最小コストを返す
- `summonPreludeFillAllReduction`（fn）：選んだ preludeTargets に「軽減シンボルすべてを満たす」（fillAllReduction）が含まれるか
- `summonPreludeReduction`（fn）：選んだ preludeTargets によって下がる召喚コストの合計
- `summonPreludeDestroyIds`（fn）：召喚前の破壊対象として選ばれた自分のスピリットの ID 集合
- `summonPreludeReturnedCores`（fn）：召喚前の破壊によってリザーブに戻るコア数（通常コアとソウルコア有無）
- `boardAfterPreludeDestroy`（fn）：破壊対象を盤面から除いた浅いコピー（破壊が支払いより先のため、軽減シンボルは破壊後の盤面で数える）
- `SummonCostWithPreludeOpts`（型）
- `summonCostWithPrelude`（fn）：preludeTargets を反映した召喚コスト（破壊後の盤面で軽減を計算し、軽減後コストから prelude 分を引く。余分コストは下回らない）
- `defaultGrandwalkerCoreAllocations`（fn）：takeGrandwalkerCores の既定配分（先頭候補から requiredCores 個を割り振る。事前見積もり・AI向け）
- `minCostWithSummonPrelude`（fn）：手札使用可否の事前見積もり用（handUsageOptions）：最大軽減を選んだときの最小コスト
- `validateSummonPreludeForSummon`（fn）：validateSummon 向け：preludeTargets の検証・破壊対象と paySources の重複確認・返還コア・軽減後コスト計算をまとめて返す

## shared/rules/summonSuppression.ts

- `SummonSuppressionStage`（型）
- `SummonSuppressionContext`（型）
- `suppressionContextFromEffect`（fn）
- `suppressesOpponentSpiritsDuringSummon`（fn）
- `fieldSuppressesOpponentSpirits`（fn）：場の発生源型（D-3・プロデューサーリリ）がこの召喚に対して相手スピリットの効果を止めているか
- `hasFieldHandBanForKeyword`（fn）：場の発生源が、このキーワード効果の解決中に相手の手札使用を禁じているか（CB05-056-e2 Q23760）
- `isOpponentSpiritSuppressedDuringSummon`（fn）：summonerPid が cardData を召喚する手続き中、sourceOwnerPid の source が効果を失う相手スピリットか

## shared/rules/summonToll.ts

- `summonVoidToll`（fn）：Q4338：コストは印刷のコストで見る。発生源の陣営は問わず、召喚する側のリザーブから払う
- `voidTollPayable`（fn）：ボイドの通行料をリザーブから払えるか。[ソウルコア]はボイドへ置けないので、通常コアだけで数える。
- `summonBurstDiscardTollOwner`（fn）：F51-15（BS51-034）：相手がトラッシュからスピリットカードを召喚するとき、相手のバースト1つを破棄しなければ召喚できない。
- `summonBurstDiscardTollDenial`（fn）：F51-15（BS51-034・Q8069）：バースト破棄の通行料が掛かっていて破棄できないなら理由を返す。

## shared/rules/symbols.ts

- `tegamotoFieldSymbolUnits`（fn）：手元にある「シンボルをフィールドにあるものとしても扱う」（kind:"tegamotoSymbolAsField"）カードのシンボル列（1シンボル＝満たせる色の集合）。
- `tegamotoFieldSymbols`（fn）
- `onlyColors`（fn）：極と神は色ではないので、色を見る所（「◯のシンボルがある」・シンボルの色・色を写す）はこれで除く。
- `effectiveColorOverride`（fn）：置き換え継続効果（colorOverrideContinuous）と色の追加（colorsAsContinuous・timedColors）の優先を1か所で決める。
- `reductionColorCount`（fn）：軽減シンボルの色数（6色のみを数え、究極シンボル等は色として数えない：Q22719）
- `grantedColorsOf`（fn）：「◯色としても扱う」で与えられた色（期間つき・継続・合体中のブレイヴに与えられた色）。
- `grantedSymbolColorsOf`（fn）：シンボルの色として数える付与色（grantedColorsOf に symbolColorsAsContinuous を合わせたもの）。
- `symbolUnitsWithOrigin`（fn）：個体が持つシンボルの列と各シンボルの由来（F52B-9・BS52-064_B Q23081〜Q23084）。
- `isSymbolFixed`（fn）：個体のシンボルが固定効果（symbolFix・timedSymbolsOverride・symbolsZeroContinuous 等）を受けているか
- `instanceSymbolColors`（fn）：画面に出すシンボルの色の列（効果の増減・合体を含む今の値）。ダブルハートの追加は持っている色で埋める
- `instanceSymbolMarks`（fn）：個体が持つシンボルの内訳（究極込み・合体ブレイヴ分・追加分込み）。破壊した個体のシンボルすべてを
- `ownFieldOnlySymbolColor`（fn）：自分のフィールドにあるシンボルが指定色だけか（Q5481・Q5482：他色としても扱うシンボルや究極シンボルがあれば false。
- `ownFieldSymbolsOnly`（fn）：自分のフィールドにあるシンボルすべてが allowed（色・極・神）だけか（BS46-058-2：「黄/神シンボルしかなければ」）。
- `ownTrashOnlySymbolColor`（fn）：自分のトラッシュにあるカードに印刷されたシンボルが指定色だけか（Q6662：他色シンボル・究極シンボルが
- `countTrashColorSymbols`（fn）：自分のトラッシュにあるカードに印刷された指定色シンボルの総数（Q6662）
- `ownZoneCardColors`（fn）：指定した自分の領域（field / tegamoto / trash）のカードについて、1枚ごとの色の一覧を返す。
- `ownCardsOnlyColor`（fn）：【闇奥義・地獄】ほか（BS42-X03-3・Q6804〜Q6810）：指定した自分の領域（field / tegamoto / trash）の
- `ownCardsWithColorCount`（fn）：自分の指定領域のカードのうち、指定色を1色でも含む枚数（赤を含む多色も数える。Q7985）。数え方の範囲は ownCardsOnlyColor と同じ
- `instanceSymbolUnits`（fn）：画面用：シンボル1つずつを「数えられる色の集合」で返す。「◯色としても扱う」を持つ個体のシンボルは
- `combinedSpiritSymbolColors`（fn）：合体スピリット全体のシンボルの色（BS21_PLAN §3 の N7）。instanceSymbolColors は braveComposite の
- `instanceSymbolFaces`（fn）：画面・表示用の共通入口：シンボル1つずつの面（色・神・極の集合。付与色・合体中ブレイヴの分・
- `instanceSymbolCount`（fn）：インスタンスのシンボル数。ライフダメージ計算・シンボル数の条件・比較が共用する。
- `instanceContributesOwnSymbols`（fn）：フィールド上の1個体が持ち主のシンボルとして数えられるか（無色化・相手の nexusSymbolControl で奪われている個体は除外）
- `ownSymbolFieldInstances`（fn）：プレイヤーのフィールドで「自分のシンボル」として数える対象個体一覧（スピリット・アルティメット・ネクサス・創界神ネクサス）
- `ownFieldSymbolUnits`（fn）：プレイヤーの「自分のシンボル」として数えるすべてのシンボル単位（フィールド上の有効個体＋借用・お互いのシンボル扱い＋手元フィールド扱い）
- `countSymbols`（fn）：軽減計算用：プレイヤーのフィールドにある指定色シンボルの数を数える。
- `symbolUnitsForInstance`（fn）：1個体が持つシンボルを1つずつ「満たせる色の集合」にして返す（symbolWhenSummoning の alsoColors 用。BS42-081）
- `symbolUnitToEntry`（fn）：シンボル1単位（満たせる色の集合）を記録用の単一値または { anyOf } に畳む（究極・神は印を維持する。付与色は写さない）
- `flexibleSymbolUnits`（fn）：軽減計算用：2色以上として扱うシンボル（colorAs・ultimateSymbolAs・{ anyOf }）を、1つずつ「満たせる色の集合」にして返す。
- `ownSymbolColorUnits`（fn）：自分のフィールドにあるシンボルから作れる異なる色の最大数（Q26613・Q16780・Q16781・Q16787・Q16788・Q16789・Q5752・Q5644）。
- `ownSymbolColorCount`（fn）
- `ownSpiritSymbolColorCount`（fn）：系統で絞った自分のスピリットのシンボルの色数（BS34-009-2）。合体ブレイヴのシンボルはホストの一部として数え、アルティメット・ネクサスは含めない
- `countTrashSymbols`（fn）：軽減計算用：トラッシュにあるカードのシンボル数（BS10-092／BS10-X05／BS45-063）。
- `handSizeOf`（fn）：手札の枚数（内容は隠匿されても枚数は公開情報）。BoardPlayer.handCountがあればそれを使い、
- `tegamotoSizeOf`（fn）：手元の枚数。裏向きのカードも数える（Q650）
- `handPlusTegamotoSizeOf`（fn）：手札と手元のカードの合計枚数（EffectCounter・AuraCounter 共用。F49-17）
- `countOwnFieldMagicsByPick`（fn）：自分のフィールドにある条件一致マジックカードの枚数（W49-11：symbolWhenSummoning の軽減計算用）

## shared/rules/targetCandidates.ts

- `opponentOf`（const）
- `PayJudgeContext`（型）
- `probingResistanceAgainst`（fn）
- `isProbingResisted`（fn）
- `targetableSpirits`（fn）
- `targetableNexuses`（fn）
- `pickEnemyCandidates`（fn）
- `bothSidesRedirectKeepPid`（fn）
- `applyBothSidesRedirectToCandidates`（fn）
- `bothSidesPids`（fn）
- `pickAnySideCandidates`（fn）
- `findBattlerOnBoard`（fn）
- `destroyBpThresholdBonusFor`（fn）
- `destroyCostThresholdBonusFor`（fn）
- `destroyBpIgnoresSuperArmor`（fn）
- `ownSideDestroyCandidates`（fn）
- `budgetDestroyHasTargetShared`（fn）：budget 破壊（「コスト合計Nまで好きなだけ破壊」。PB18-U05）の共有成立判定。
- `destroyCandidateCountForPay`（fn）
- `DestroyDenialQuery`（型）
- `destroyDenial`（fn）
- `destroyNexusCandidateCountForPay`（fn）
- `ownSideBounceCandidates`（fn）
- `returnToHandCandidateCountForPay`（fn）
- `tegamotoReturnToDeckBottomCandidates`（fn）：FCB07-5（CB07-034 Q13479）：return to:"deckBottom" alsoFrom:"tegamoto" の手元候補を列挙する。
- `returnToDeckTopCandidateCountForPay`（fn）
- `ownBraveCandidates`（fn）
- `canTakeCoresFrom`（fn）

## shared/rules/targetFilter.ts

- `KindsFilter`（型）：対象インスタンス1体が ResolvedTargetFilter の全条件を満たすかを判定する純粋な述語。
- `filterKinds`（fn）
- `cardHasAccel`（fn）：アクセルを持つカードか（#1514）。handActivated で cost に pay を持つ節（【チェンジ】を除く）があるものだけ。
- `isChangeEntry`（fn）：【チェンジ】の節か。コストを払って手札から使うが【アクセル】ではない（CB04 Q13063）
- `cardHasChange`（fn）：【チェンジ】を持つカードか（SD42。CB04 Q13063：【アクセル】とは別枠）
- `battlerKind`（fn）：バトルの相手（勝者から見た敗者／敗者から見た勝者）の種別。カードの種別で判定する（matchesTarget の kinds と同じ読み）
- `battleKindMatches`（fn）：「BPを比べ相手のスピリットだけを破壊したとき」系の既定判定（ULTIMATE_PLAN B1）：
- `battlePartnerMatchesKinds`（fn）
- `costEdge`（fn）：対象の候補を場から集める共通の入口。kinds に ultimate があるときだけ field.ultimates も含める
- `fieldCandidates`（fn）
- `countedCandidates`（fn）：条件で数える・有無を見るとき用の fieldCandidates（【転神】中の創界神ネクサスもスピリットに数える。Q1176）。対象を選ぶ所では使わない（Q1173）
- `isCombinedWithSymbollessBrave`（fn）：ホストに現在シンボル数0のブレイヴが1つ以上合体しているか（BS36 F1。TargetFilter・AuraCondition・triggered・symbolAddGrant …
- `matchesTarget`（fn）
- `maxCostAsSelfLimit`（fn）：maxCostAsSelf の上限（self の合計コスト＋plus）。normalizeFilter・resolveSelfRelative・filter.ts の3か所が読む
- `resolveSelfRelative`（fn）：self 相対の軸を、ActionCtx なしで self の個体から数値の軸へ解決する（block.ts／GameEngine 用。クライアントも通る）。
- `canonicalCardName`（fn）：末尾の［2］/[2] 等を除いたゲーム中の同名正規化カード名（Q14407・Q14420）
- `instPrimaryName`（fn）：場の個体の基本カード名（nameAsGrant の replace:true による置換が掛かっていればそちらを返す。F45-7・BS45-014 Lv2）
- `cardNameContains`（fn）：カード名に指定文字列を含むか。「カード名に『◯◯』と入っているスピリット」の共通判定。
- `cardNameIs`（fn）：カード名の完全一致（部分一致しない）。「〜として扱う」名も一致とみなす
- `trashCardNameMatches`（fn）：トラッシュ（インスタンスを持たない、cardIdだけのゾーン）のカード名照合。cardNameContainsのトラッシュ版。
- `matchesCostFilter`（fn）：コスト範囲の判定（TargetFilter.cost）。
- `instMatchesCostFilter`（fn）：フィールド上のインスタンスに対するコスト範囲の判定。実コストに加えて
- `battlerFilterForCores`（fn）：「フィールドのコア」を取る効果で、スピリット・アルティメットを照らすときの絞り込み。kinds の省略は「スピリットだけ」だが、

## shared/rules/targetKindsGrant.ts

- `grantedTargetKinds`（fn）：kidoBurstOnly（BS38-005）：自分の【起導】で発動したバースト効果の解決中（inKidoBurst）だけ効く。

## shared/rules/tegamotoBan.ts

- `tegamotoEffectsBanned`（fn）：手元のカードの効果が発揮されない制約（G45-32・BS45-X03・Q7426・W49-9・BS49-033-2。手元のシンボル扱い・手元常時効果も止める）に掛かるか。
- `tegamotoCardsBanned`（fn）：手元のカードを使用できない制約（cantUseTegamotoCardsForPid・battleLockWhileBattling の lock:"handAndTegamoto…

## shared/rules/tegamotoImmunity.ts

- `TegamotoImmunityQuery`（型）
- `tegamotoImmuneFor`（fn）
- `tegamotoAllImmuneFor`（fn）：発生源の持ち主の手元全体が相手の効果を受けない（scope:"all"）状態か。

## shared/rules/tegamotoUseGrant.ts

- `tegamotoGrantedAllows`（fn）

## shared/rules/tenshin.ts

- `containsTenshinAction`（fn）：アクション内に【転神】本体が含まれるか（【神技】と同じ grandwalkerCores で払うが、【神技】発揮後イベントは出さない）
- `isTenshin`（fn）
- `tenshinBattlers`（fn）：いま戦える創界神ネクサス（【転神】中で、離れる待機中ではないもの）
- `countedSpirits`（fn）：条件でスピリットの数・有無・合計を見るときの入口（field.spirits ＋ 【転神】中の創界神ネクサス。Q1176・Q29456）。
- `combatants`（fn）：戦う処理（アタック・ブロック・AI列挙・画面候補）が読む「戦える個体」一覧
- `tenshinExtraSourceTypes`（fn）：【転神】中の創界神ネクサス（または合体中のブレイヴ）が発揮する効果は、スピリットの効果でもネクサスの効果でもある（Q1182・Q1183）。
- `findCombatant`（fn）：戦う処理（attackerInstanceId・blockerInstanceId 等）から個体1体を引く入口
- `findCombatantAny`（fn）：両陣営から戦う個体を引く入口

## shared/rules/trashMagic.ts

- `trashMagicConditionDenial`（fn）

## shared/rules/triggerCounterFree.ts

- `triggerCounterFree`（fn）

## shared/rules/triggerSuppression.ts

- `SuppressedKind`（型）：止める対象のカテゴリ。『このスピリットの召喚時』『このブレイヴの召喚時』『このアルティメットの
- `isTriggerSuppressed`（fn）：指定プレイヤーの指定トリガーが「発揮されない」状態か判定する。
- `triggerStopped`（fn）：inst の、印刷された見出し（printed）の効果が止められているか

## shared/rules/uTrigger.ts

- `UTriggerVerdict`（型）
- `uTriggerVerdict`（fn）：placedPrintedCost は置かれた札の印刷コスト（デッキのカードに軽減は効かない。C3）。ultimateCost は合体・コスト増減を反映した今のコスト。
- `isUTriggerGuard`（fn）：置かれた札が、このアルティメットのUトリガーをガードするか（札側の静的な性質。コスト上限つきはアルティメットの今のコストで見る。C4）
- `uTriggerHittingNow`（fn）：条件 uTriggerHitting：このバトルでヒットしている pid のアルティメットのうち、絞り込みに合うものがあるか
- `clearUTriggerHitter`（fn）：段3 の窓でUトリガー全体がガードされたら呼ぶ（窓は未実装なので呼び出し元は uTriggerWindow の印だけ）

## shared/rules/useColors.ts

- `magicEffectiveColors`（fn）：kind:"ownMagicColorless"（target:"magic"）：pidが使用する指定色のマジックカードすべての色を無いものとして扱う。
- `accelEffectiveColors`（fn）：kind:"ownMagicColorless"（target:"accel"。BS42-026-2）：pidが使用する指定色の【アクセル】すべての色を無いものとして扱う。

## shared/rules/waiting.ts

- `isWaiting`（fn）
- `isTrashWaiting`（fn）：破壊か消滅で、トラッシュに置かれるのを待っている
- `isDestroyWaiting`（fn）
- `isVanishWaiting`（fn）
- `isReturnWaiting`（fn）：手札・デッキ・バーストへ戻るのを待っている
- `isLeaveRelatedTrigger`（fn）
- `canFireWhileWaiting`（fn）：待機中の発生源がこの誘発を発揮できるか（P4）
- `canBeTargeted`（fn）：効果の対象に取れるか（P5・C2）。待機中のカードは、その待機の出来事で誘発した効果の対象にだけなる。
- `destroyContextOf`（fn）：破壊の待機が持つ、その破壊の発生源などの控え（待機でなければ無い）
- `destroyBurstInfoOf`（fn）：破壊・消滅の待機が持つ、破壊後バースト用の控え
- `waitingEventFor`（fn）：誘発の入口が立てる値。related＝場を離れることに関係する誘発か。subject＝その誘発が見ているカード（破壊されたスピリットなど）。
- `frameWaitingEvent`（fn）：上と同じ値をフレームの欄にする。null＝無しと明示。欄なし＝積む時点の値を引き継ぐ
- `anyWaiting`（fn）：待機状態のカードが場にいるか（＝場を離れる誘発の列をまだ解決しきっていない）

## shared/summon.ts

- `isSummonableCardType`（fn）：召喚（type:"summon"）で場に出せるカードか。
- `braveCombineCandidates`（fn）：合体先（ダイレクトブレイヴ）に選べる自分のスピリットの instanceId 一覧。
- `combineOwnBraveCandidates`（fn）：combineOwnBrave で合体させられる自分のブレイヴの一覧：スピリット状態のブレイヴ
- `BraveExchangePlan`（型）：メインステップの交換（BRAVE.md §6.4.1）で、合体中のブレイヴを to へ移せるか。
- `braveExchangePlan`（fn）
- `braveExchangeMode`（fn）
- `braveExchangeTargets`（fn）
- `detachBraveDenial`（fn）：メインステップの任意分離（§6.4）の可否判定（コア支払い以外）。サーバー validateDetachBrave と画面の分離ボタン表示で共有する
- `canDetachBrave`（fn）
- `braveCombinableWithHost`（fn）：【抜刀】の「このスピリットと合体可能な」（公式 Q800・Q802）：合体条件だけを見る（合体禁止中でも true＝Q798）。
- `canCombineBraveCount`（fn）
- `combineLimitFor`（fn）
- `isHostBravesOverLimit`（fn）：現在の合体状態がいずれの有効な合体上限にも収まっていないか（FP18-20・Q18782）
- `BattleSwapSummonOption`（型）：手札のこのスピリットカードを、フラッシュ中のバトルで
- `battleSwapSummonCheck`（fn）：判定の本体。**サーバー（RuleValidator.validateSummon）とクライアントUIの唯一の判定元**。
- `canBattleSwapSummon`（fn）：UI向け：手札の handIndex 枚目がいま入れ替え召喚できるなら、その選択肢を返す（できなければ null）。

## shared/summonPayOff.ts

- `SummonPayOffOption`（型）
- `summonPayOffOptions`（fn）：破壊は召喚コストの支払いの一部なので、手札の cardId を召喚するときに使える個体を列挙する。
- `summonCostWithPayOff`（fn）：軽減・追加コストを適用した後の支払うコスト（option が無ければ通常どおり）。

## shared/unknownCondition.ts

- `unknownCondition`（fn）：真偽で判定する条件関数用。本番では false（不発）を返す
- `unknownConditionReason`（fn）：理由の文字列で判定する条件関数用。本番では理由の文字列（不発）を返す

## server/src/accessLog.ts

- `ACCESS_TAG`（const）：集計側が grep で拾う目印。docker ログには起動ログや例外も混ざるため、
- `accessLogMiddleware`（fn）：Express ミドルウェア。**express.static より前に登録すること**
- `logSocketJoin`（fn）：Socket.IO 側。HTTPのページビューは「開いただけ」を含むので、

## server/src/admin.ts

- `RoomStatus`（型）
- `registerAdmin`（fn）

## server/src/ai/attackPlan.ts

- `restAfterTop`（fn）：大きい順に並べた数の列から上 k 個を除いた合計
- `AttackPlan`（型）
- `PlanOptions`（型）：ponytail: 相手の手札の守り・伏せたバースト・自分の守り手と相手のアタッカーの BP の比較は数えない（§9.v の後回し）
- `planAttacks`（fn）
- `planPick`（fn）
- `levelPick`（fn）：アタックステップに入る前のレベルの調整（§9.v）。リザーブと、ほかのスピリットの Lv1 を超える余りのコアを1体に集めると、計画（取り切れる・行ける個体の数）が

## server/src/ai/blockPlan.ts

- `blockPick`（fn）：ponytail: 相手の手札・バースト・【激突】などの効果、ブロッカーが勝てるかは残りの打点の計算に入れない

## server/src/ai/boardEval.ts

- `BOARD_WEIGHTS`（const）
- `evaluateBreakdown`（fn）：項目ごとの（自分 − 相手）。勝敗が決まっていれば null
- `evaluateBoard`（fn）：pid 視点の盤面の良さ（自分 − 相手）。大きいほど pid に有利

## server/src/ai/choiceEval.ts

- `scoreSmartChoice`（fn）

## server/src/ai/corePlan.ts

- `evaluateInstanceAtLevel`（fn）
- `pickCorePlanMove`（fn）

## server/src/ai/damageCalc.ts

- `otherPlayer`（const）
- `combatBp`（fn）
- `computeGuaranteedDamage`（fn）
- `hasContinuousSupportEffect`（fn）
- `canWinCombatAgainstBlockers`（fn）
- `TacticalAttackPlan`（型）
- `planTacticalAttacks`（fn）
- `pickTacticalBlock`（fn）

## server/src/ai/determinize.ts

- `determinize`（fn）

## server/src/ai/evaluate.ts

- `bpScore`（fn）：BP は 1000 単位で扱うと点数が跳ねすぎるので、比較用に千分の一へ落とす
- `scoreMove`（fn）：1手の点数。高いほど「打ちたい手」
- `pickBestMove`（fn）：候補のうち最も点数の高い手を返す。同点なら列挙順（＝決定的）

## server/src/ai/index.ts

- `moveKey`（fn）：アクションを一意の文字列にする。ランナーが「サーバーに弾かれた手」を覚えて避けるのに使う
- `decideAiAction`（fn）：AI が次に打つ手を決める。null は「今は AI の手番ではない」（相手の入力待ち）。

## server/src/ai/keepGuard.ts

- `isStopFlash`（const）
- `isGuardFlash`（const）
- `keepGuardPick`（fn）

## server/src/ai/legalMoves.ts

- `AiMove`（型）：1手の候補。reason は対戦ログとテストのために持つ（AIがなぜその手を選んだかを後から追えるように）
- `enumerateLegalMoves`（fn）：今このプレイヤーが打てる手をすべて返す。空配列＝相手の手番待ち（AIは何もしない）

## server/src/ai/lookahead.ts

- `LOOKAHEAD_MARGIN`（const）
- `LOOKAHEAD_BUDGET_MS`（const）
- `LOOKAHEAD_KINDS`（const）：先読みを使う手の種類（action.type）。構築済みデッキ 1200局の新旧対戦（2026-11-20）：アタック 53.5%（50.7〜56.3）、のち再測 52.7%（49…
- `trialMove`（fn）：手を1つ打って採点する。拒否・上限・例外のときは null。state は変えない
- `OverrideTrace`（型）：ai:bench の分析用。設定されているときだけ、旧方針を上書きした決断を渡す（本番では未設定で何もしない）
- `setLookaheadTrace`（fn）
- `lookaheadPick`（fn）：先読みで旧方針を上書きするときだけ手を返す。null なら旧方針に任せる

## server/src/ai/moveTags.ts

- `MoveTag`（型）
- `MoveTags`（型）
- `tagsOfAction`（fn）
- `magicTags`（fn）：マジックを timing の側の効果で使うときのタグ
- `anyNode`（fn）：アクションの木のどこかが条件に合うか（葉の type と行き先を効果データから読む）
- `BurstKind`（型）：セットするバーストの種類。守り＝ライフを増やす（placeCores の行き先が life）か、同じカードのフラッシュ効果が
- `burstKind`（fn）
- `GUARD_RANK_LOW_LIFE`（const）：守りは自分のライフが少ないほど価値が上がる（ライフ5以上で除去と同格、4以下で除去の上、2以下でほかのどの種類よりも上）
- `GUARD_RANK_CRITICAL_LIFE`（const）
- `burstRank`（fn）
- `opponentHasTargets`（fn）：相手の場に removal の的になりうるものがいるか
- `pruneMoves`（fn）：打っても何も起きない手を合法手から落とす。タグの無い手（pass・nextPhase・endTurn・選択）は触らない。
- `FieldEffectTag`（型）：場のカードが今のレベルで持つ効果の分類（評価の「場の効果の価値」用）。誘発・起動・場のイベント・バトル勝利・ステップの
- `fieldEffectTags`（fn）

## server/src/ai/policy.ts

- `AiPolicy`（型）：pickState は先読み用（GameState を要る）。手を返したらそれを使い、null なら pick に任せる。
- `OLD_POLICY`（const）：段階1完了時点の選び方。段階2で点を変えても、これは pickBestMove を呼び続ける（新しい点は別関数に足す）
- `LOOKAHEAD_POLICY`（const）：旧方針に、先読みで確かな改善が出た手だけを上書きさせる（対象の手の種類は LOOKAHEAD_KINDS）
- `BURST_POLICY`（const）：バーストをセットし、意味のない発動は断る。場のコアも消滅させない範囲で支払いに使う。ライフ2の局面で旧の約2倍（2026-11-20）
- `PLAN_POLICY`（const）：アタックの計画（attackPlan.ts）：取り切れる盤面だけ全員で行き、それ以外は BP で勝てて守り手が残る個体だけで行く。
- `BLOCK_POLICY`（const）：ブロックかライフかを、アタッカーのシンボル数と残りのアタックで決める（blockPlan.ts）＋守っても負けるなら全員で行く。
- `KEEP_GUARD_POLICY`（const）：無駄撃ちのマジックを撃たない（keepGuard.ts・spellFilter.ts）：守りのマジックを自分のターンに撃たない＋的のいない除去・自分だけ失うお互いの破壊を撃たない。
- `SUMMON_POLICY`（const）：相手の召喚の見込みを、相手が次のターンに使えるコア（リザーブ＋トラッシュ＋1＋このターンこちらが取りうるライフ）÷3体まで増やす（下限は従来の2体）。
- `LEVEL_POLICY`（const）
- `smartSpellPick`（fn）
- `SMART_SPELL_POLICY`（const）：Step 4: 無駄マジック・無駄起動の抑止＋選択待ち評価＋任意合体評価
- `damageCorePick`（fn）
- `DAMAGE_CORE_POLICY`（const）：Step 5: 厳密な戦闘BP・二部マッチング打点・Lv効果解禁の純粋コア配分
- `tacticalPick`（fn）
- `TACTICAL_POLICY`（const）：Step 6: デッキ・カード役割別の戦術判断＋軽減連鎖展開＋【覚醒】＋アタック順序最適化
- `DEFAULT_POLICY`（const）：本番の既定（旧基準との比較は ai:bench --vs-old で BS_AI_OLD=level または BS_AI_OLD=main を使う）
- `CANDIDATE_POLICY`（const）：ai:bench --vs-old の新側（試す案）。基準を動かさないため、案は既存の pick 関数を書き換えず、新しい関数で手を足し引きしてここに差す

## server/src/ai/runner.ts

- `AI_STEP_DELAY_MS`（const）
- `AiPumpOptions`（型）
- `pumpAi`（fn）：AI が打てる手が無くなるまで1手ずつ進める。すでに走っていれば何もしない
- `pumpAiSync`（fn）：テスト用：間隔を空けずに、AI が打てなくなるまでその場で進める。

## server/src/ai/smartFilter.ts

- `SourceMeta`（型）
- `findOnBoard`（fn）
- `isMutualHarmful`（fn）
- `isActionWastedInContext`（fn）：単一モードまたはバースト thenPay のアクション列が現局面で空振り・無駄撃ちになるかを判定する
- `actionHasValidTargets`（fn）：chooseActionMode を含むアクション列が、指定条件で1つでも有効なモード/効果を持つか
- `isSmartWastedMove`（fn）
- `scoreActionModeForBoard`（fn）：chooseActionMode の各モードが現盤面で生む戦術価値を採点する（choiceEval と scoreSmartSpell の双方で共用）
- `scoreSmartSpell`（fn）：真の実行タイミングのタグと耐性を考慮して点数を返す（マジック・起動能力・合体以外は null）

## server/src/ai/spellFilter.ts

- `wastedSpell`（fn）

## server/src/ai/strategy.ts

- `DeckArchetype`（型）
- `DeckPlan`（型）
- `InstanceRole`（型）
- `analyzeDeckPlan`（fn）
- `classifyInstanceRole`（fn）
- `matchesBraveHostStatic`（fn）
- `scoreTacticalMove`（fn）
- `pickStrategicAttack`（fn）

## server/src/assetVersions.ts

- `IMMUTABLE_CACHE`（const）
- `contentVersion`（fn）
- `scanAssetVersions`（fn）：public/dist の JS と public/css の CSS を、URL → 版 の表にする
- `versionHtml`（fn）：属性値がちょうどその URL のもの（src="/dist/main.js"・content="/api/cards" など）に版を付ける
- `isCurrentVersion`（fn）：古い版を付けた要求（デプロイ前の HTML から来たもの）には長期キャッシュを許さない。許すと、古い URL に新しい中身が残り続ける
- `isStaleWorkerRequest`（fn）：AI 戦のプログラムは、対戦を始める時点で読む。デプロイ前に開いたページから始めると、キャッシュにある古いカードデータと

## server/src/deckOgImage.ts

- `OG_WIDTH`（const）
- `OG_HEIGHT`（const）
- `SHARE_WIDTH`（const）
- `SHARE_HEIGHT`（const）
- `renderDeckOgPng`（fn）：payload から OG画像（JPEG 品質85・3600×1890）を作る。読めない payload は null
- `renderDeckSharePng`（fn）：payload から共有画像（PNG 3600×2280、白地＋下部コスト棒グラフ・色内訳）を作る（#917）
- `ImageQueueFullError`（class）
- `createImageQueue`（fn）
- `buildDeckPageHtml`（fn）：deck.html に og:title / og:image 等を差し込む。deckName が null（読めない payload）なら元のまま
- `registerDeckOgRoutes`（fn）：/og/d/<payload>.jpg（旧 .png も互換で受ける）・/api/deck-image/<payload>.png・/d/<payload> を登録する

## server/src/logic/EffectModules.ts

- `getAllFamilies`（fn）
- `emitEvent`（fn）：seq は state.eventSeq で自動採番。GameEngine.handleAction 冒頭で events をクリアするので、配信されるのは1アクション分だけ
- `resistanceAgainst`（fn）：このインスタンスが、いま解決中の効果を「受けない」状態か。破壊・コア除去・疲労・バウンス等の各ガードから呼ぶ。
- `meisaiTollOf`（fn）：kind:"meisai" で対象 target に掛かるコスト（無ければ undefined）
- `askPayToNegateIfNeeded`（fn）
- `gateTargetedApply`（fn）：自動で（または複数体のうちの1体として）決めた対象に効果を当てる直前の関門。聞いて中断したなら "asked"（呼び出し元はその対象を適用せず、残りを再開スタックへ積んで retu…
- `isResisted`（fn）
- `destroyedCoresGoToTrash`（fn）：スピリットのコアが増減したとき、相手フィールドの exhaustOnManualCoreAdd 持ち発生源（レベル有効。effectSources 経由で lendSelfThis…
- `leavingCoresPartialCount`（fn）：場を離れる相手のスピリット／アルティメットのコアのうち、リザーブではなく dest へ置く個数
- `consumeSummonHandDiscardPay`（fn）：summonCostHandDiscardPay：「スピリットカード**1枚**の召喚に」なので、手札破棄で支払った時点で貸与を使い切る（仮想発生源を1つ取り除く）。
- `tryLifeDamageMillGuard`（fn）：kind:"lifeDamageMillGuard"：defenderPid のライフが減る直前に呼ぶ。発生源が有効なら持ち主のデッキを上から1枚破棄し、そのカードが match …
- `tryOwnLifeFloorByCost`（fn）：kind:"ownLifeFloor" の costSelfToTrash 版：自分のライフが0になるとき、このネクサスをトラッシュに置いてライフを0にしない。呼び出し側が lif…
- `summonedExhaustGrantSource`（fn）：kind:"summonedExhaustGrant"：「相手のスピリットは召喚されたとき疲労する」を持つ有効な発生源（無ければ null。
- `hasBurstMagicFreeEffect`（fn）：kind:"burstMagicFreeEffect"：ownerPid のフィールドに、自分のバーストがマジックで発動したときコストを支払わずメイン/フラッシュを発揮できる発生源…
- `hasLifeDamageNegate`（fn）：kind:"lifeDamageNegate"：ブロックされなかったアタッカーの実効BPが、発生源（defenderPid側）の実効BP以下のとき、ライフダメージそのものを打ち消す…
- `drawStepBonusFor`（fn）：持ち主のドローステップで引く枚数の追加数（kind: "drawStepBonus"）。uniqueByName は同名の発生源を1回だけ数える
- `coreStepBonusFor`（fn）：持ち主のコアステップで得られるコアの追加数（kind:"coreStepBonus"）。フィールド（スピリット＋ネクサス）の発動条件を満たす発生源をすべて合算する。
- `coreStepToLifeActive`（fn）：コアステップの「リザーブに置く1個」をライフに置くか（kind:"coreStepBonus".toLife。BS19-092）。
- `placeCoresOnSpirit`（fn）：対象スピリットへ「効果で」コアを置く共通処理。coreBonus ぶんをボイドから追加する。ownerPid は inst の持ち主
- `voidCoreToOwnTrash`（fn）：ボイドからコアcount個を直接、持ち主のトラッシュに置く。スピリット上のコアを取り除く処理ではないので checkExhaustOnCoreChange は呼ばない
- `sweepLevelCostDepletion`（fn）：固定が外れた場合はコアを動かす各所の判定では拾えないので、プレイヤーに手番が戻る地点
- `findSpiritAny`（fn）
- `applyMagicBuffBonus`（fn）：マジックによる BP バフ（timedEffect の bp）が対象に適用された直後にフックし、条件を満たせば magicBuffBonus 分の BP+ を追加する。
- `countExhaustedEnemies`（fn）
- `drawDoubleMultiplier`（fn）：効果ドロー倍化：owner のフィールドにレベル有効かつ phaseTurn 一致の kind:"drawDouble" があれば2を返す（複数あっても2倍まで）。
- `drawEffectBonusFor`（fn）：効果ドロー加算（kind:"drawEffectBonus"。BS42-020-2・Q6709）：
- `drawDoubleCostSource`（fn）：drawDouble の払い（BS24-094「このネクサスを疲労させることで」）：ドローの直前に持ち主が払うかを聞く。
- `pruneEffectHandBans`（fn）：効果解決とその派生効果の完了後に、終了済みの effectHandBans を片付ける（CB05-056-e2 Q23760）
- `settleEffectExit`（fn）：一番外側の効果の出口：規則の処理（ブレイヴ分離）→ 派生前の手札提示 → 派生 → [ソウルコア]の手札召喚 → 手札制限の片付け。
- `resolveAction`（fn）

## server/src/logic/GameEngine.ts

- `handleAction`（fn）
- `runDeclaredFlashUse`（fn）
- `passFlashPriority`（fn）：バトル中のフラッシュで行動したら優先権を相手へ移し、連続パス数をリセットする（フラッシュマジック・神速召喚・覚醒で共通）
- `placeSummonedSpirit`（fn）：【転召】まで解決し終えたスピリットを、維持コアを置いて実際にフィールドへ出す（docs/design/RESUME_STACK.md §6）。転召の対象選択で中断した場合は Res…
- `doSummon`（fn）
- `ResshinsokuInfo`（型）
- `doResshinsokuSummon`（fn）：【烈神速】：トラッシュのコアをすべて自分のフィールド/リザーブに好きに置いてから、
- `applyResshinsokuAllocation`（fn）：置き先ごとの数をまとめて受け取る（配分画面。#740）。合計が残り全部のときだけ受け付ける
- `applyResshinsokuDestination`（fn）
- `finishResshinsokuSummon`（fn）：コアの配置がすべて終わったところで、通常の無償召喚と同じ手順で手札から召喚する（Q19299）。
- `MAGIC_FREE_OPTIONS`（const）：無償化の確認の選択肢。**この並び順に doResolveChoice が依存する**（0=無償で使う / 1=コストを払って使う）
- `COUNT_IS_BODIES`（const）：count が「対象の体数」を表すアクション。ここに挙げたものだけを「複数体が対象なのに1体しか渡されていない」の判定にかける。
- `doAttack`（fn）
- `doBlock`（fn）
- `payBlockDestroyTolls`（fn）：blockCost destroyOwnSpirit：ブロックするスピリット以外の自分のスピリットを、発生源ごとに1体ずつ選んで破壊する（from 番目から）。
- `destroyBlockToll`（fn）：破壊はアタッカー側の効果（相手によって破壊された扱い。Q4429 で破壊時効果も発揮する）。帰属は rec（その破壊を求めた記録）の発生源
- `exhaustBlockToll`（fn）
- `continueBlockDeclaration`（fn）：ブロックのコストを払ったあとの宣言処理（blockExhaustSpirit の選択待ちからも再開する）
- `finishBlockDeclaration`（fn）：ブロック宣言が確定したあとの処理（誘発の発火とフラッシュの再オープン）。複数体ブロックは「どれとバトルするか」が決まってから呼ばれる

## server/src/logic/GameState.ts

- `ALL_CARDS`（const）：弾ごとに分割された data/cards/BS0N.json をまとめて読む（data/loadCards.ts 参照）。
- `CARD_DB`（const）
- `getCard`（fn）
- `nextInstanceSeq`（fn）：instanceId と同じ通し番号を1つ進めて返す（ソウルコアが置かれた時点の刻印用。#1348）。
- `createInstance`（fn）
- `shuffle`（fn）
- `validateDeckCards`（fn）：カスタムデッキの内容を検証する。問題があれば日本語のエラーメッセージ、なければ null を返す
- `buildDeck`（fn）：レシピのキーまたはカスタムカードリストからデッキ（cardId の配列）を構築する
- `createGame`（fn）：first＝先攻。実対戦は index.ts の startGame がランダムに決めて渡す（テストは既定の p1）
- `opponentOf`（fn）
- `committedSummonReserve`（fn）：召喚中のスピリットの維持コアとして確保済みで、まだリザーブから引かれていない数（#771）。
- `log`（fn）
- `takeNegativeCores`（fn）
- `soulCoreMismatch`（fn）：ソウルコアの不変条件（docs/design/SOULCORE.md 案B-inside）:
- `clampNegativeCores`（fn）
- `withWaitingEvent`（fn）：── 中断と再開（docs/design/RESUME_STACK.md）──────────────────────────────
- `setWaitingEvent`（fn）
- `suspend`（fn）
- `noteHandleActionEntry`（fn）：handleAction の**入口**から呼ぶ。すでに中断中なら、そこを新しい基準にし直す。
- `checkNoMutationAfterSuspend`（fn）：handleAction の出口から呼ぶ。中断中に盤面が変わっていたら記録する
- `takeMutationAfterSuspend`（fn）：検査結果の取り出し（smoke のハーネスが集計に使う）
- `pushResumeFrames`（fn）：中断した残りの処理を再開スタックへ積む。
- `stampResumeFrame`（fn）：フレームに、いま解決中の効果の情報（バースト・効果 id・待機の出来事など）を写す。スタックでなく選択待ちに持たせるフレームも、これを通す
- `pushSameEffectContinuation`（fn）：同じ効果の続き（残りの回数・後段の手順）を積む入口。記録の枠（recordScope）を
- `requestTrashReturn`（fn）：トラッシュのカードを「手札に戻せる」（任意）。持ち主に確認する（非対話なら戻す）。
- `returnTrashCardToHand`（fn）：選択待ちをはさむ間にトラッシュから無くなっていたら何もしない
- `resolveInOrder`（fn）：複数の効果／アクションを**順に解決する**共通形（docs/design/RESUME_STACK.md §9）。
- `recollectNewTriggers`（fn）：アタック時・ブロック時の列を集め直し、まだ出ていない効果だけを返す（#1090）。
- `resumeTriggerBatch`（fn）：誘発バッチの再開：残りが2件以上ならターンプレイヤーに解決順を聞き、
- `deferredKeyField`（fn）：予約した効果エントリの識別子（発生源個体:効果エントリ）。atBattleEnd／atBattleResolve の
- `resolveBattleEndActions`（fn）：atBattleEnd の予約（BS24-103）を解決する。バトル終了時の効果は固定の順番
- `resolveBattleResolveActions`（fn）：atBattleResolve の予約（BS25-X05）を解決する。バトル解決の先頭（BP を比べる前・ライフを減らす前）に呼ぶ
- `clearBattle`（fn）：バトル状態を終了させる（GameEngine の通常解決・endBattle アクションの双方から使う共有ヘルパー）
- `drawDenial`（fn）：ドローそのものを止める制約の理由（止まらなければ null）。draw の入口と「ドローすることで」のコストの判定が同じものを通す
- `drawActionDenied`（fn）：引く側が全員「ドローできない」か。ドローだけの召喚時効果がこれで止まるときは、発揮したことにならない（Q7334。BS45-024）
- `draw`（fn）：デッキからドローする。引けない場合は相手の勝利（デッキアウト）
- `rawLevel`（fn）：コア数のみによる素のレベル判定（levelAsContinuous / levelOverrideThisTurn による上書きは無視する）。
- `coresForLevel`（fn）：召喚／配置でそのレベルにするために置くコア数。存在しないレベルを指定された場合は null を返す
- `findSpirit`（fn）
- `findBattler`（fn）：選ばれた対象の引き直しは findSpirit のまま（スピリットだけを引く）。アタッカー・ブロッカー・バトル参加者など「実体」を引く所だけこちら
- `findNexus`（fn）
- `fieldInstanceIdsOf`（fn）：pid のフィールド（スピリット/ネクサス/合体中ブレイヴ）にある instanceId の集合。
- `findInstanceAnywhere`（fn）：両プレイヤーのスピリット（ネクサスは含まない）から instanceId を検索する。
- `takeLostLookups`（fn）
- `noteMissedPayAsk`（fn）
- `takeMissedPayAsks`（fn）
- `noteBraveHostChoice`（fn）
- `consumeBraveHostChoice`（fn）
- `noteMissedBraveHostAsk`（fn）
- `takeMissedBraveHostAsks`（fn）
- `burstRevealedOf`（fn）：発動を宣言したバーストは公開される（BURST.md §1.4）。宣言から場を離れるまで（効果の後の「コストを支払うことで」の確認の間も）表向き。
- `viewFor`（fn）

## server/src/logic/PhaseManager.ts

- `applyAttackStepNexusAsSpirit`（fn）：器BJ：カード名条件・コア条件に合う自分のネクサスを、アタックステップの間だけスピリットとして扱う
- `revertAttackStepNexusAsSpirit`（fn）：applyAttackStepNexusAsSpirit の戻し。asSpiritAttackStepScoped が付いた個体だけを field.nexuses へ戻す
- `AfterExtraStep`（型）
- `driveTurnStart`（fn）：ターン開始処理のステップ列を fromIndex から順に実行する。
- `firstSegmentOf`（fn）：ステップを途中で終えたときに、どの区間から続けるか。
- `EXTRA_STEP_OPTIONS`（const）
- `runExtraStep`（fn）：BS15-X04 Lv2・BSC23-024・BSC23-025・CB16-073：選んだステップを通常どおり丸ごと行う（そのステップの効果もすべて発揮する）
- `extraStepKey`（fn）
- `executeExtraStepCandidate`（fn）：選んだ1件の extraStepAfterAttackStep を確認または実行する
- `continueExtraStepAfterAttack`（fn）
- `runTurnStart`（fn）：ターン開始処理：start → core → draw → refresh を自動で進めて main で止める。
- `toAttackPhase`（fn）：メインステップ → アタックステップ
- `finishAttackStepStart`（fn）
- `EndTurnStage`（型）：ターン終了処理：エンドステップを経て相手のターンを開始する
- `endTurn`（fn）
- `endTurnSkippingEndStep`（fn）：効果で今のターンをただちに終了させる（BS37-X06 維持神ヴィシューテン。Q6077・Q6078：エンドステップを行わず終了する）

## server/src/logic/RuleValidator.ts

- `checkMainTiming`（fn）
- `validatePaySources`（fn）：コスト支払いの妥当性検証。paySources 未指定・空ならリザーブのみで cost を賄えるか見る。
- `validateSummon`（fn）
- `tenshoCandidateDenial`（fn）：【転召】でコアを置ける自分のスピリットがいるか（validateSummon と viewFor の handUseDenials が共用）
- `validateResshinsokuSummon`（fn）：【烈神速】：お互いのアタックステップのフラッシュで、トラッシュのコア5個以上を自分のフィールド/リザーブに置くことで
- `validateSummonCores`（fn）：召喚／配置のレベル指定を検証する（未指定＝Lv1は常に有効）。
- `validateSummonLevel`（fn）
- `validateSetNexus`（fn）
- `validateSetBurst`（fn）：バーストのセット（docs/design/BURST.md）：自分のターンのメインステップ限定・ターン1回。
- `summonHandDiscardPayAmount`（fn）：スピリットの召喚コストのうち、手札破棄で支払う枚数を決める。「どこまで手札破棄で払うか」は**プレイヤーが選ぶ**
- `validateHandFlash`（fn）：バトル中に手札のカードを使うときの共通検証（フラッシュマジック・神速召喚・kind:"handActivated" の3者で共有。BS15_PLAN.md §7.2）。
- `castMagicNonPaymentDenial`（fn）：マジック使用の「コア支払い以外」の可否判定（validateCastMagic と viewFor の handUseDenials が共用）
- `validateCastMagic`（fn）
- `validateActivateAbility`（fn）
- `validateAttack`（fn）
- `validateBlock`（fn）
- `validatePass`（fn）
- `validateEndTurn`（fn）：ターン終了の妥当性。「必ずアタック」制約（mustAttack）を持ち現在アタック可能な自分のスピリットが1体でもいれば拒否する（メイン・アタックステップ両方）
- `renjinActive`（fn）：【連刃】が現在の時点で有効か。levels 指定時は発生源の現在Lvと照らす（Q18673：支払いでLv低下したら一時無効、フラッシュで復帰したら再有効）
- `renjinObligation`（fn）：【連刃】（BS31-X01）の義務の材料。legal＝いまブロック宣言が通る防御側の個体（宣言済みは除く）、
- `designatedBlockers`（fn）：BS31-004-1 で指定され、いまブロックできる個体（宣言済みの個体は除く）。
- `blockerDesignateCandidates`（fn）：BS31-004-1 で指定できる候補：相手のスピリット/アルティメットで、Lv1以上、
- `blockerDesignateOffer`（fn）：BS31-004-1 の指定を出せるか（ブロック宣言に入る直前に GameEngine が見る）。
- `validateTakeLife`（fn）

## server/src/logic/actionTaxNegate.ts

- `interceptActionTaxNegate`（fn）：対象動作の解決直前に呼ぶ。割り込み（確認待ち・無効化・支払い後の再入）を行ったら true を返し、元のハンドラを止める
- `applyActionTaxNegateChoice`（fn）
- `declineActionTaxNegateChoice`（fn）

## server/src/logic/actions/bounce.ts

- `ownSideBounceCandidates`（fn）：side:"own"（return の to:"hand"／"deckTop" の自分側対象）の候補列挙。ハンドラ本体とpayの判定表
- `returnToTegamotoCandidateCountForPay`（fn）
- `returnToHandCandidateCountForPay`（fn）：ponytail: self相対フィルタ（maxBp:"selfBp"等）は解決せずに比べる。pay で使うカードが出たら normalizeFilter を通す
- `returnToDeckTopCandidateCountForPay`（fn）：pay の判定表（return の to:"deckTop"／"deckBottom"／"deckTopOrBottom"）が使う候補数
- `ownBraveCandidates`（fn）：自分の合体スピリットのブレイヴのうち絞り込みに合うもの（host と組で返す）。pay の候補判定と共用（BS26-025・BS26-X08-3）
- `opponentBraveHosts`（fn）：opponentBrave のホスト列挙。hostKinds 省略時はスピリットだけ（destroyBrave と同形。
- `returnWaitingSpiritToHand`（fn）：破壊待機中の発生源を手札に戻す（reviveOnDestroy の cost.returnSelfToHand。同時破壊の発生源。Q2814）。

## server/src/logic/actions/braveActions.ts

- `combineOwnBraveFilteredCandidates`（fn）：combineOwnBrave のブレイヴ候補（braveFromLastTarget 指定時は直前の recordTargets の個体だけ。BS35-087-1）
- `combineOwnBraveHostIds`（fn）：combineOwnBrave の合体先候補（hostFilter 指定時は TargetFilter で絞る。BS35-087-1）
- `withDesignatedInstanceIds`（fn）：指定した個体の instanceId を、続く action 内の空の instanceIds へ書き換えて運ぶ（入れ子の directAttack は触らない）
- `applyFollowBraveOnKeywordSummon`（fn）

## server/src/logic/actions/braveSwapNegate.ts

- `braveSwapNegateDecideHandler`（const）

## server/src/logic/actions/budgetPick.ts

- `BudgetPick`（型）
- `pickWithinBudget`（fn）：選び終えたら選んだ id、選択待ちで止めたら null を返す

## server/src/logic/actions/chooseActionMode.ts

- `modeHasDestroyTarget`（fn）：モードの先頭が相手への destroy のとき、破壊できる対象が1つでもあるか。destroy 以外は判定せず true（＝従来どおり先頭）
- `modeNeedsEventTarget`（fn）：モードの中にイベント対象を名指しするアクション（eventTargetOnly）があるか。

## server/src/logic/actions/chooseOneCost.ts

- `ChooseOneCostResult`（型）
- `resolveChooseOneCost`（fn）：払える選択肢だけを集め、1つだけなら聞かずに返し、2つ以上なら対話で選ばせる（非対話は先頭）

## server/src/logic/actions/combinedAttackRepeat.ts

- `wrapWithRepeat`（fn）：host の目印が有効なとき、ブレイヴの『合体アタック時』効果を「解決→もう1度の確認」の列に包む。

## server/src/logic/actions/cores.ts

- `payCoresFromFieldOrReserveToTrash`（fn）：「自分のフィールド/リザーブのコアを自分のトラッシュに置く」の共通処理。
- `fieldOrReserveCores`（fn）：「自分のフィールド/リザーブ」から払えるコアの総量

## server/src/logic/actions/destroy.ts

- `ownSideDestroyCandidates`（fn）：side:"own"（destroyの自分側対象）の候補列挙。ハンドラ本体とpayの判定表（CHECKERS）の両方から呼び、
- `enemyDestroyCandidatesForPay`（fn）
- `destroyCandidateCountForPay`（fn）
- `destroyNexusCandidateCountForPay`（fn）：pay の判定表（destroy{nexus:"only"}）が使う候補数。
- `destroyAllTargetList`（fn）：destroy{all} の対象（破壊はしない）。simultaneous が複数の destroy{all} の対象をまとめるときにも使う。
- `destroyTargetList`（fn）：まとめた破壊。1体ごとに「復活しますか」で中断できる（中断したら destroyBatch フレームを積んで抜ける）
- `budgetDestroyHasTarget`（fn）：pay の払える判定：予算に収まる相手のスピリットが1体以上いるか
- `destroyWithinBudget`（fn）：「BP／コスト合計○○まで、相手のスピリットを好きなだけ破壊する」（destroy の budget 軸。ACTION_UNIFY_PLAN §4 PR 8）。
- `reviveLastDestroyedNexusBlockReason`（fn）：払えないなら理由を返す（確認の前の判定＝pay.ts の skipUnpayablePay と、本体の両方が使う。COST_MODEL §10）

## server/src/logic/actions/destroyAlsoNexus.ts

- `alsoDestroyTargets`（fn）：同時に破壊するネクサス・創界神ネクサス。1つも無ければ null
- `destroyAlsoTargets`（fn）

## server/src/logic/actions/destroyByOwnSymbols.ts

- `destroyEachOwnSymbolColor`（fn）

## server/src/logic/actions/destroyOwnBrave.ts

- `ownBraveCandidates`（fn）：自分のブレイヴ1つ＝合体スピリットに合体しているブレイヴか、スピリット状態のブレイヴ（BS23-075。創界神ネクサス合体中は対象外：Q1209）

## server/src/logic/actions/discardPayable.ts

- `discardPayable`（fn）：手札・バースト・手元の破棄が払えるか（判定表の discard から呼ぶ）

## server/src/logic/actions/drawDiscard.ts

- `ownHandDiscardModFor`（fn）：ownHandDiscardMod（BS28-071-2 海帝国の秘宝）：持ち主の手札を破棄する枚数の増減。
- `discardHandAndTegamotoAll`（fn）：F49-23（BS49-064-1 Q7828〜Q7830）：from:"handAndTegamoto"＋count:"all"。
- `canDiscardBurstOf`（fn）：セット中のバーストを破棄できるか（破棄されない形をまとめて見る）。復活コスト（BSC30-012）の支払い可否でも使う
- `discardBurstOf`（fn）

## server/src/logic/actions/exhaustBudget.ts

- `exhaustWithinBudget`（fn）

## server/src/logic/actions/exhaustRefresh.ts

- `refreshOneOwnCandidates`（fn）：refresh の「own側・filter一致」の候補集め（all/eventTargetOnly/anySideは含まない、

## server/src/logic/actions/faceDownSpirit.ts

- `commitFaceDownSpiritDestroy`（fn）：破壊・消滅確定時の裏向きスピリット本体と煌臨元カードの行き先解決（Q8466）。トラッシュへ置いたとき true

## server/src/logic/actions/filter.ts

- `attemptOf`（fn）：耐性判定（EffectModules.resistanceAgainst / isResisted）へ渡す「何をしようとしているか」を
- `effectivePierceFor`（fn）：継続効果（pierceGrant・WSB-9）で付与された貫通をアクションの pierce と合算する。
- `exhaustCauseOf`（fn）：疲労・コア除去の入口へ渡す原因を ActionCtx から組み立てる（#1641）。
- `coreCauseOf`（fn）
- `FilterCarrier`（型）：normalizeFilter に渡せるアクションの形。filter を持つアクションはすべてこれを満たす。
- `SELF_REQUIRED`（const）：self 相対のBP指定が必要なのに self が不在だったことを表す。
- `normalizeFilter`（fn）：action.filter を ResolvedTargetFilter へ解決する。

## server/src/logic/actions/fireEffect.ts

- `fireEffectHasCandidate`（fn）：候補判定（マジックの使用可否 targetMissing と共用）：自分のスピリットのうち、この fireEffect で発揮させられる効果を持つものがいるか
- `groupEffects`（fn）

## server/src/logic/actions/gainPlacedSpiritEffects.ts

- `lendSpiritCard`（fn）：スピリットカード1枚のシンボルと効果すべてを、このターンの間 host に得させる（画面点検の盤面 debugBoard も同じものを使う）

## server/src/logic/actions/invokeFieldMagic.ts

- `invokeFieldMagicCandidates`（fn）

## server/src/logic/actions/keywordPresent.ts

- `presentedCardNameMatches`（fn）：「カード名：『X』」の完全一致（「含む」ではない）。［2］・［3］等は読み込み時に番号を外してある（splitDeckName。CB11-004 Q13976）
- `ChoshinkaPresentResult`（型）
- `resolveChoshinkaPresent`（fn）：① 召喚するカードを手札から選んで提示する → ② ownKeywordPresented を解決 → ③④へ進む

## server/src/logic/actions/kourinNegate.ts

- `kourinNegateDecideHandler`（const）

## server/src/logic/actions/legacyMoves.ts

- `LegacyMoveAction`（型）：移行前の型（データには残っていない。旧データ・テストの期待値を読むためだけに残す）
- `legacyRecoverToMoveCards`（fn）：旧 type → moveCards（と if）への読み替え。データの機械移行（scripts）からも使う
- `legacyTrashPlayToMoveCards`（fn）：旧 summonFromTrashFree を moveCards に読み替える。召喚時効果は skipOnSummon が無ければ発揮する（RESUME_STACK §6.2）
- `legacyRevealToSteps`（fn）：旧 type は moveCards への読み替えだけ（データを移し終えたら消す）
- `legacyHandDeckToMoveCards`（fn）：旧 toHand／toDeck → moveCards
- `legacyDiscardToMoveCards`（fn）：旧 discardSelfChoose → moveCards（手札→トラッシュ）。「好きなだけ」は count:"all"（anyMax があればその数）＋upTo
- `migrateMoves`（fn）：旧「選ぶ＋送る」の type を入れ子ごと新しい形へ（データの移行と、変換ツールの出力の後処理で使う）。

## server/src/logic/actions/lifeCrushUpTo.ts

- `handleLifeCrushUpTo`（fn）

## server/src/logic/actions/magicFreeUseTrash.ts

- `magicFreeUseFromTrashCandidates`（fn）：トラッシュからコストを支払わずに使用できるマジックカードの候補（pay.ts の成立判定と共用）
- `magicFreeUseFromTrashHandler`（const）
- `returnUsedMagicToHandInternalHandler`（const）：C17A-9（CB17-045(A)・Q14769）：magicFreeUseFromTrash で発揮したカードを手札に戻す（入れ替え効果で場に出ていれば場から戻す）

## server/src/logic/actions/mill.ts

- `DeckDiscard`（型）
- `deckDiscardKyokaCount`（fn）：【強化】（青）＋ deckMillBonus：相手へのデッキ破棄効果の枚数+n枚。1枚以上破棄するときだけ（Q766）、
- `discardFromDeck`（fn）

## server/src/logic/actions/moveCards.ts

- `castMoveCardFlashInternalHandler`（const）

## server/src/logic/actions/moveCardsCandidates.ts

- `MoveCards`（型）
- `isSummonMove`（const）：召喚の枝か（dest で絞って召喚だけの欄を読む。#1466）
- `isPaidMove`（const）：支払い（通常コスト・固定額・コスト置換・フィールドのコアのみ）を伴う moveCards か。
- `directCombineHosts`（fn）：noDirectCombineToBatch の召喚では、効果開始時に場にいた個体だけをブレイヴの直接合体先候補にする（Q26623）
- `distinctColorsAssignable`（fn）：F1（BS30-040-1）：色が互いに異なるカードを1枚ずつ選ぶ。選んだカードの集まりに、互いに違う色を
- `sameCostViableCosts`（fn）：同じ印刷コストのカードが need 枚以上揃うコストの集合（BS42-X05-3：コストが同じスピリットカード4枚）
- `zoneOf`（fn）
- `zoneLabel`（fn）
- `carry`（fn）：読み替え・再入で、きっかけのカード・発生源の色と種別・選択結果をそのまま渡す（ctx.resolve は省略した値を引き継がない）
- `millEventIndices`（fn）
- `skipLabelOf`（fn）
- `effectiveFrom`（fn）：alsoFrom のゾーン選択が済んでいればそちら、まだなら from（deployNexus の pendingZone と同じ形）
- `zoneCardCost`（fn）：ゾーンにあるカードのコスト。手札／トラッシュ／デッキではその場所にある間の置換（zoneCardCostAs）で見る
- `optionalEffectSummonCosts`（fn）：F55A-22（BS55-039）：「手札/トラッシュにあるカードを召喚する」効果を発揮するとき、任意でコストを変更できる値（optionalEffectSummonCost）
- `noteOptionalEffectSummonCost`（fn）：計測用：「コスト setTo にできる」で実際に支払うときに記録する
- `optionalEffectSummonPay`（fn）：有償の召喚で、コスト setTo として支払うときの支払い方。pick がそのコストでも当てはまるときだけ（「コスト6以上」のように本来のコストでしか選べない効果では変えない）。
- `cardPickZone`（fn）：カード選択の中断でクライアントへ見せるゾーン（effectiveFrom を cardZone の型へ畳む。
- `moveCardCandidates`（fn）：候補（ゾーンのインデックス）。選び終わるまでゾーンは変わらないので、選択の途中でも同じ値になる
- `sameNameOnField`（fn）：同じカード名・同じ種別の自分の個体がフィールドにいるか
- `moveCardsPayable`（fn）：pay の then に置けるか（「書いてある数どおり」動かせるか）。upTo は0枚でも成り立つので扱わない
- `viaSoryo`（fn）：【操霊】での召喚か（selfSummonCost.viaSoryo 用。【操霊】の効果は summonedBy:"soryo" を持つ）
- `affordable`（fn）：払えるか（自動で選ぶときに払えないカードを避ける。pay:"cost" の召喚は候補そのものから外す＝旧 summonFromTrashFree.payCost と同じ）
- `fieldCoresSpendable`（fn）：フィールドから取り出せるコア（維持コアぶんは残す。案B-inside：[ソウルコア]は動かさない）

## server/src/logic/actions/moveCardsDownTo.ts

- `MoveCardsDownToArgs`（型）
- `resolveMoveCardsDownToOrLess`（fn）

## server/src/logic/actions/moveCardsPerCard.ts

- `runMoveFromRevealedPerCardDests`（fn）

## server/src/logic/actions/moveCardsPicks.ts

- `moveCardsPicksCandidates`（fn）
- `moveWithPicks`（fn）

## server/src/logic/actions/moveCoresFromSpirit.ts

- `moveCoresFromSpiritPayable`（fn）：pay の成立判定用：移し元の候補のうち、必要個数のコアを動かせ、かつ同じフィールドに他の移し先スピリットがいるものが1体以上あるか（N2・BSC21-005）

## server/src/logic/actions/negateDuringResolve.ts

- `resolveNegateDuringResolve`（fn）：無効化段の「払って受けない」確認を1体ずつ済ませる。確認で中断したら null、完了したら外す個体一覧と確認済み印付き action を返す
- `withOpponentEffectsNegated`（fn）

## server/src/logic/actions/negateOneSymbol.ts

- `hasNegatableSymbolTarget`（fn）

## server/src/logic/actions/oncePerGameMode.ts

- `modeAllowedOncePerGame`（fn）
- `applyOncePerGameMode`（fn）
- `oncePerGameActionAllowed`（fn）：F52B-14（BS52-X01・Q8261）：if の枝単位「ゲーム中に1回（同名）」判定と記録
- `applyOncePerGameAction`（fn）

## server/src/logic/actions/openBothSummon.ts

- `startOpenBothSummonAfter`（fn）

## server/src/logic/actions/pay.ts

- `PAYABLE_TYPES`（const）：判定表に載っている type だけが pay の cost/then に書ける（scripts/validate-cards.ts が突き合わせる）
- `canPayResolve`（const）：判定表に無い type、または判定に落ちた場合は false。
- `unpayableReason`（fn）：成立しない最初の cost／then の理由を「〜ため」に続く形で返す。全部成立するなら null
- `unpayablePayReason`（fn）：使用・起動の前に、最上位の pay が成立するかを見る（理由は「〜ため」に続く形。成立するなら null）。self はマジックなら null
- `viableModeIndexes`（fn）：chooseActionMode viableOnly（「Aする。または、Bする」）の提示絞り用。成立するモードの番号を返す。
- `skipUnpayablePay`（fn）
- `markPays`（fn）：木の中の pay すべてに内部欄を付けた写しを返す（元は変えない）。
- `markPayConfirmed`（fn）
- `markGrandwalkerCoresTreatedAsPaid`（fn）
- `effectCostDiscountNexus`（fn）：発生源（sourceCardId）が team を持つ効果の「Nコスト支払う」を、疲労して肩代わりできるネクサス（〔重複不可〕なので回復状態の先頭の1つだけ）

## server/src/logic/actions/payConfirm.ts

- `payConfirmText`（fn）：払う確認の文とボタンの文字は組で作る（別々に条件を並べるとずれる。#2185）。

## server/src/logic/actions/payKaihou.ts

- `resolveKaihouPayAsPlaced`（fn）

## server/src/logic/actions/payPaidValues.ts

- `needsPaidSpirit`（fn）：then が払ったスピリットの値（合計コスト・実効BP・色）を要るか（BS11-076 の budget.atLeast・BS36-008 の budget.fromPaidBp・…
- `paidValuesOf`（fn）：払うスピリットの値。合体中はブレイヴを含む合計コスト・実効BP（Q5874）・色（instBaseCost・effectiveBp・instColors）
- `bindPaidValues`（fn）：払ったスピリットの値を then に入れる。"paidCost"・fromPaidBp・maxCostAsPaid・sameColorAsPaid・colors:"paid" を数…
- `paidSpiritCandidates`（fn）：払える個体（cost と同じ候補の出し方）のうち、then を値に置き換えたときに解決できるもの。
- `needsPaidSource`（fn）：then が cost でソウルコアを移した元のコストを要るか（BS33-056-1）。移し元の今のコストを cost.max へ束縛して運ぶ
- `bindPaidSourceCost`（fn）
- `paidSourceInstance`（fn）
- `needsPaidDestination`（fn）：then が cost でソウルコアを置いた先を要るか（BS32-062-2「そのスピリットのBP以下」・
- `bindPaidDestination`（fn）：置き先を then の写しに入れる。maxBpOfPaidDestination は maxBpOfInstance へ、
- `paidDestinationCandidates`（fn）：置き先候補のうち、その置き先で then が解決できるもの。then の成立は置いた後の盤面で決まる

## server/src/logic/actions/payReason.ts

- `UNPAYABLE_REASONS`（const）：成立しなかった cost／then の種類ごとの理由（不発ログ用。表に無い type は汎用文）。revive.ts・burst.ts からも使う
- `destroyUnpayableReason`（fn）
- `summonUnpayableReason`（fn）
- `costReasonOf`（fn）
- `moveCardsUnpayableReason`（fn）：旧 type ごとの理由の文言を、どこから・どこへで引き継ぐ
- `unpayableLine`（const）

## server/src/logic/actions/payUpToCostTiers.ts

- `maxPayableCostForTiers`（fn）

## server/src/logic/actions/peekHand.ts

- `bindRevealedColors`（fn）：オープンしたカードの色を then の絞り込みへ入れてから解決する形にする
- `stripRevealedColor`（fn）：色の印だけを外す（使用可否の判定で、色が分からないまま候補の有無だけを見るため）

## server/src/logic/actions/pendingHostUTrigger.ts

- `hasPendingHostUTrigger`（fn）：pay の成立判定（CHECKER）が使う：待機中のホストの Uトリガーがあるか
- `removePendingHostUTrigger`（fn）：支払いの本体（logic/uTrigger.ts のハンドラ）が使う：列の早い待機中のホストの Uトリガーを1つ取り除き、そのホストを返す

## server/src/logic/actions/placeCores.ts

- `PlaceCoresAction`（型）：単一の取り元・従来の行き先・数値/all の個数だけを受ける形。それ以外は placeCoresGather が処理する。
- `gainTo`（fn）：置き先を問い合わせの区分へ（スピリット・ネクサスはフィールド。トラッシュなどはそのまま＝禁止も上限も掛からない）
- `isLegacyPlaceCores`（fn）
- `canMoveSoulFromZone`（const）：リザーブ／トラッシュからリザーブ／トラッシュ／スピリット／ネクサスへ置くときは[ソウルコア]も含められる
- `availableFromSource`（fn）：from の残量（count:"all" の解決に使う。void は上限なしなので呼び出し側で扱う）。
- `placeCoresPoolCandidates`（fn）：to:"spirit"/"nexus" の置き先候補（filter一致分のみ。target:"self"/"all"/"one" の絞り込みは

## server/src/logic/actions/placeCoresCreationStone.ts

- `placeCoresToCreationStone`（fn）

## server/src/logic/actions/placeCoresGather.ts

- `gatherPayable`（fn）：pay の成立判定からも使う。行き先が成立し、取り元に count 個以上あるか（好きなだけ／fillTo は成立）
- `placeCoresGather`（fn）

## server/src/logic/actions/removeCores.ts

- `removeCoresKyokaBonus`（fn）：【強化】（紫）でリザーブに置くコアが+1個になる条件。行き先がリザーブ（既定）で、スピリットから
- `removeCoresTargetCandidateCount`（fn）：マジックの使用可否判定（targetMissing）が使う、removeCores の候補数。
- `removeCoresAchievableCountForPay`（fn）：pay の判定表（removeCores）が使う、取れる最大数。filter は self相対軸を解決せずに比べる

## server/src/logic/actions/removeCoresDeclaredSpread.ts

- `DeclaredSpreadSource`（型）
- `DeclaredSpreadOps`（型）
- `resolveDeclaredSpread`（fn）

## server/src/logic/actions/removeOneCandidates.ts

- `RemoveOneAction`（型）
- `removeOneResistance`（fn）
- `collectRemoveOneCandidates`（fn）
- `destroyRemoveOneGrandwalkers`（fn）：removeOneOfAnyType で選んだ創界神ネクサスを destroyGrandwalkerTargets 経由で破壊する
- `destroyRemoveOneSimultaneous`（fn）：removeOneOfAnyType の複数対象（all または複数選択）をまとめて同時に破壊する

## server/src/logic/actions/repeatBurst.ts

- `lastBurstAction`（fn）：発動した本人でなければ（相手のバースト発動後に反応する書き方になったときのため）繰り返さない

## server/src/logic/actions/returnEachKind.ts

- `EachKindSlot`（型）
- `EachKindReturnAction`（型）
- `returnEachKindToDeck`（fn）

## server/src/logic/actions/returnSpiritOrBurst.ts

- `canTargetSetBurstToDeckBottom`（fn）：セット中バーストをデッキの下に戻す候補に含められるか（全部を戻す効果と、1つを選ぶ効果の両方がここを通る）
- `returnSpiritOrBurstToDeckBottom`（fn）

## server/src/logic/actions/returnTegamotoOrField.ts

- `returnFromTegamotoOrField`（fn）

## server/src/logic/actions/returnToTegamoto.ts

- `returnSelfToTegamoto`（fn）
- `returnSelfToTrash`（fn）：発生源自身を自分のトラッシュに置く（F5054-16・SD53-005/006/007/X02。破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴは残せる）
- `returnSelfFieldToExcluded`（fn）：場にいる発生源自身をゲームから除外する（破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴは残すか除外へ。BS52-002・Q8171）
- `returnSelfToExcluded`（fn）：発生源自身をゲームから除外する（F0911-8・CB09-033-2・Q13710・Q13711）。
- `returnToTegamotoHandler`（fn）：相手（または side:"own" で自分）のスピリット/アルティメット等をオープンして持ち主の手元に置く（G45-31・BS45-X03・BS49-009-1）

## server/src/logic/actions/returnWithArea.ts

- `returnDeckBottomWithArea`（fn）

## server/src/logic/actions/revealAction.ts

- `grantedZoneNames`（fn）：nameAsGrant includeZones（BS29-068 翡翠の老木 Lv2）／selfInZones（F32。BSC19-014-1）：ゾーンにあるスピリットカードに付…
- `isSpiritCard`（fn）：handAsSpiritCard（BS29-051 アルティメット・ベヒモス／BS29-054 次代巨神ブライバー）：
- `isSpiritCardInHand`（fn）：手札にあるカードをスピリットカードとして扱うか（matchesPick・shoraiHandCandidates 用）
- `matchesPick`（fn）：costOverride＝待機状態に入ったときのコスト（記録があるとき。if の cond.last）

## server/src/logic/actions/simultaneousDestroySpiritOrNexus.ts

- `supportedDestroySpiritOrNexus`（fn）
- `pickDestroySpiritOrNexusForSimultaneous`（fn）

## server/src/logic/actions/simultaneousMoveSummon.ts

- `simultaneousMoveSummonHandler`（const）

## server/src/logic/actions/simultaneousPickFirst.ts

- `simultaneousPickFirstHandler`（fn）

## server/src/logic/actions/simultaneousPickFirstMembers.ts

- `DrawAction`（型）
- `DestroyGrandwalkerAction`（型）
- `RemoveOneAction`（型）
- `TakeGrandwalkerCoresAction`（型）
- `TimedEffectAction`（型）
- `PickFirstMember`（型）：resolveOrder：指定が全部済んでから解決する順。ドローは破壊より先（BS52-X09）、
- `pickFirstMembers`（fn）：書ける組は次の3つだけ：

## server/src/logic/actions/soulCoreEffects.ts

- `moveSoulCoreSourceInstance`（fn）：[ソウルコア]が載っている場の個体のうち fromFilter（省略時は場のスピリット／アルティメット／ネクサス）に合うものを返す
- `moveSoulCoreFromFilterOk`（fn）：fromFilter 指定時、[ソウルコア]が載っている場の個体が条件を満たすかを見る（ULTIMATE_PLAN B1: kinds 未指定はスピリットのみ）。
- `moveSoulCoreDestinationCandidates`（fn）：to:"instance" の置き先候補。target:"self"＝効果発生源自身、それ以外は destKind の種別で
- `swapLifeSoulCoreWithSelfCoreAllowed`（fn）：自分のライフの[ソウルコア]と発生源スピリットのコア1個を入れ替えられるか（BS39-034。Q6252・Q6253）。

## server/src/logic/actions/soulCorePayRewrite.ts

- `SoulCorePayRewriteResult`（型）
- `canPaySelfSoulCoreRewrite`（fn）
- `resolveSelfSoulCorePayRewrite`（fn）

## server/src/logic/actions/soulDriveAltPay.ts

- `SoulDriveAltPayCandidate`（型）
- `soulDriveAltPayCandidates`（fn）
- `SoulDriveAltResolveResult`（型）
- `resolveSoulDriveAltPay`（fn）

## server/src/logic/actions/summonFromBurst.ts

- `summonBurstCardFreeHandler`（fn）：バースト専用（docs/design/BURST.md）：発動中のバーストのカード自身をコストを支払わずに召喚する。

## server/src/logic/actions/summonRepeat.ts

- `resolveSummonRepeatPaid`（fn）

## server/src/logic/actions/summonResume.ts

- `summonBatchPaidInternalHandler`（const）

## server/src/logic/actions/tegamoto.ts

- `MagicFreeUseCandidate`（型）
- `magicFreeUseCandidates`（fn）：手札/手元/煌臨元からコストを支払わずに使用できるマジックカードの候補（pay.ts の成立判定と共用）

## server/src/logic/actions/tegamotoFaceDown.ts

- `moveDeckToTegamotoFaceDown`（fn）
- `takeFaceDownTegamotoCard`（fn）：裏向きの手元から破棄・除外する1枚を決めて取り出す共通入口。
- `FaceUpExcludeZone`（型）
- `resolveExcludeWithFaceDown`（fn）：表向きゾーン群（pick 適用済み）＋裏向き手元（pick 非適用）から合計 count 枚までゲームから除外する（BS49-037-3・WSB-3 BS49-028-1）。
- `resolveExcludeTegamotoFaceDownOnly`（fn）：裏向きの手元カードだけをゲームから除外する（BS49-CP01-2）。
- `resolveReturnTegamotoFaceDown`（fn）：自分の裏向きの手元を手札に戻す（BS50-026-3）。中身を見て1枚ずつ選ぶ。非対話は末尾

## server/src/logic/actions/tenseiActions.ts

- `flipOwnFrontSpiritCandidates`（fn）

## server/src/logic/actions/timedEffectCombo.ts

- `isAllowedRuleCounter`（fn）
- `timedEffectComboError`（fn）：ハンドラの振り分け（placeTimedEffect と各 place* の入口）が受けられない duration・target・all・side と

## server/src/logic/actions/types.ts

- `ActionCtx`（型）
- `ResolveOpts`（型）：ctx.resolve の任意引数。旧 resolveAction の第3・5〜9引数に対応する
- `ActionHandler`（型）：単一アクションのハンドラ。action は type で絞り込まれた具体型が渡る
- `uniquePids`（fn）：両陣営を順に見るとき、ctx.opp === ctx.owner でも同じ側を2回数えないようにする
- `ActionRegistry`（型）：全 EffectAction.type を網羅するハンドラ表。

## server/src/logic/actions/useMagicFromHand.ts

- `UseMagicFromHandCandidate`（型）
- `useMagicFromHandCandidates`（fn）：手札からコストを支払ってフラッシュ効果を使用できるマジックカードの候補（pay.ts の成立判定と共用）
- `useMagicFromHandHandler`（const）

## server/src/logic/actions/weightedHandDiscard.ts

- `WeightedHandDiscardAction`（型）
- `weightedHandDiscardPayable`（fn）
- `resolveWeightedHandDiscard`（fn）

## server/src/logic/activateAbility.ts

- `revertActivatedUse`（fn）：起動能力の「ターンに1回」の消費を取り消す（対象を見てからやめたとき／対象がいなかったとき）。
- `doActivateAbility`（fn）：起動能力（kind: "activated"）。個別の効果は effect.action に載っており、この関数はコスト支払いと発動の枠組みのみを担う。
- `executeActivatedEffect`（fn）：起動能力（kind:"activated"）の回数記録・解決・取り消しの共通入口。

## server/src/logic/attackDeclaration.ts

- `finishAttackDeclaration`（fn）
- `attackDeclareRedirectInternalHandler`（const）

## server/src/logic/attackDeclared.ts

- `collectAttackTriggers`（fn）：アタック宣言の列に入る効果を集める（解決はしない）。宣言時だけでなく、列を1つ解決するたびの
- `recordOpponentAttackSummonCandidates`（fn）：相手アタック誘発召喚（opponentBattlerAttacked）の候補を宣言時点で確定する（【粉砕】前。Q8053・S10）
- `resolveAttackDeclared`（fn）
- `continueAttackDeclared`（fn）：「ただちに」発動するバーストの後、アタック時効果の列を集める前に
- `resolveAttackTriggers`（fn）：アタック宣言の列を解決する。ただちに発動したバーストの解決でアタックしたスピリットがいなくなっていたら何もしない

## server/src/logic/attackDiscardToll.ts

- `AttackDiscardResume`（型）
- `askAttackDiscardIfNeeded`（fn）：対話時に、破棄する手札を選ぶ余地があれば選択待ちを立てて true を返す。
- `applyAttackDiscardToll`（fn）：選んだ（または非対話で自動決定した）手札をまとめて破棄する。

## server/src/logic/attackOwnSide.ts

- `runPendingAttackOwnSide`（fn）：アタックステップ開始時効果がすべて終わった直後に呼ぶ。
- `finishAttackOwnSideBattle`（fn）：バトル終了時に生存していたら持ち主のデッキの下へ戻す（自身の immuneToAllThisTurn を貫通する）
- `attackOwnSideTriggerHandler`（const）

## server/src/logic/attackToll.ts

- `validateAttackSelfCoreToll`（fn）：同時アタックではアタックする全個体に対して自己コア税を検証する

## server/src/logic/battleEndDestroy.ts

- `reserveBlockerDestroyByEntries`（fn）：発生源が場にいる（effectSources）ことの判定はここで済ませる。予約の後は発生源の有無を見ない

## server/src/logic/battleFinish.ts

- `BattleFinishFrame`（型）
- `finishInterruptedBattle`（fn）
- `resumeBattleFinish`（fn）：中断していた終わり方の続き（drainResumeStack からも呼ぶ）
- `isBattleFrame`（fn）
- `resumeBattleFrame`（fn）

## server/src/logic/battleLeftovers.ts

- `noteBattleAtEntry`（fn）：handleAction の入口から呼ぶ
- `checkBattleLeftovers`（fn）：handleAction の出口から呼ぶ。この操作でバトルが終わり、解決待ちも無いのに残っているものを記録する
- `takeBattleLeftovers`（fn）：検査結果の取り出し（smoke のハーネスと CPU 対戦が集計に使う）

## server/src/logic/battleOutcomeTriggers.ts

- `BattleWinner`（型）
- `collectBattleOutcomeTriggers`（fn）
- `collectRenjinDestroyedTriggers`（fn）：【連刃】でBPを比べ破壊した相手スピリット1体につき解決する battleWon（perRenjinDestroyedSpirit。BS31-X01-3）。
- `collectBattleOpponentLeftTriggers`（fn）：指定アタックで成立したバトル相手がバトル中に消滅/破壊された1体につき解決する battleWon（perBattleOpponentLeft。BS34-X01-e4）。
- `collectNormalBattleOpponentLeftTriggers`（fn）：通常バトル（指定アタック含む）でバトルしている相手が手段を問わず消滅/破壊されたとき解決する battleWon（onBattleOpponentLeft。BSC22-071-1・…
- `CapturedBlockerGone`（型）
- `captureBlockerGoneTriggers`（fn）：ブロックした相手のスピリット/アルティメットが消滅/破壊される確定直前に、アタッカーが持つ onBlockerGone（BS50-010【激突X】等）を捕捉する。

## server/src/logic/battleResolve.ts

- `takeOverBattle`（fn）：Q4774「はい、その通りです。」：バトル中のスピリットが消滅・破壊されて、分離した分身が残ったら、
- `resolveLifeDamage`（fn）：ライフで受けることを宣言した場でライフダメージを解決する（doTakeLifeから直接呼ばれる）。
- `chooseCoAttackLifeOrderInternalHandler`（const）：同時アタックでブロックされなかった複数体のうち、先にライフを減らすスピリットを選んだあとの再開（BS49-X08・BS50-X03・Q23001）
- `applyAttackLifeDamageInternalHandler`（const）：アタックによるライフ減少の[ソウルコア]選択からの再開専用（Q990・Q22728）
- `applyAttackLifeDamageGuardInternalHandler`（const）：アタックによるライフ減少のデッキ破棄置換（BS35-X04 等）の選択待ちからの再開専用
- `resumeLifeDamageResolution`（fn）：中断されていたライフ受けの続き（drainResumeStack から呼ぶ）
- `fireBattleEndFor`（fn）：バトル参加者のバトル終了時。ブロックの有無・ブロッカーが離れたかを問わず通す（アタックした時点でバトル。2026-11-27 ユーザー確認。TIMING_CHART §1.9）
- `destroyMarkedAtBattleEnd`（fn）：印（destroyAtBattleEnd）を付けられたスピリットと合体中のブレイヴの、バトル終了時の破壊。
- `resolveDirectedBlock`（fn）：指定アタック（canDirectAttack）で指定された相手スピリットを、正規のブロック宣言として
- `resolveBattle`（fn）：ブロック成立後のバトル解決：BP比較で敗者を破壊（同値は相打ち）
- `resumeBattleCompare`（fn）：「バトル解決時」誘発が中断したあとの続き（drainResumeStack から呼ぶ）。誘発で2体のどちらかが場を離れていたら BP を比べない
- `resumeBattleResolution`（fn）：中断されていたバトル解決の続き（drainResumeStack から呼ぶ）
- `endBattleNow`（fn）：効果による「ただちにバトルを終了させる」（endBattle。Q26155・Q26158）：
- `applyDirectAttackTargetBonus`（fn）：指定アタック宣言時に、指定先に応じたバトル中 BP+ を付与する（BS39-004・BSC26-015）

## server/src/logic/battler.ts

- `BattleRole`（型）
- `battleRoleOf`（fn）
- `canTakeBattleRole`（fn）：「スピリット状態でもアタックできる」（BS38-RVX06）を受けている異魔神ブレイヴは、アタックだけ引き継げる
- `setBattler`（fn）：入れられなければ false（バトルは今のまま続く）
- `clearAttacker`（fn）
- `promoteToAttacker`（fn）：同時アタックの2体目以降がブロック・指定アタック・【連刃】の当事者になったとき、attackerInstanceId に入れ替える。該当しなければ何もしない
- `designateAttackTarget`（fn）：指定アタックの成立。2体同時アタックの2体目が指定したら、その個体がブロックされる側になる（Q22999）
- `clearBlockers`（fn）

## server/src/logic/bindEventPick.ts

- `bindEventTargetCostPick`（fn）：カードの効果の中に「アタックステップを終了する」（endAttackStep／endAttackStepAfterBattle）が含まれるか。
- `bindEventSubjectTeamPick`（fn）：pick の sameTeamAsEventSubject をイベント主体のチーム集合（team 配列）に置き換えた action を返す（BSC23-045-2）
- `bindEventSubjectFamilyPick`（fn）：pick の sameFamilyAsEventSubject をイベント主体の系統集合（family 配列）に置き換えた action を返す（BS38-RVX05-2）
- `bindEventSubjectColorFilter`（fn）：removeOneOfAnyType の sameColorAsEventSubject をイベント主体の色集合（colors 配列）に置き換えた action を返す（BS43-…

## server/src/logic/blockDeclared.ts

- `CollectedTrigger`（型）：収集モードで fireTrigger／fireFieldEventTriggers が積む1件。run は非対話時にその場で解決する用、
- `collectBlockTriggers`（fn）：ブロック宣言の列に入る効果を集める（解決はしない）。宣言時だけでなく、列を1つ解決するたびの
- `resolveBlockDeclared`（fn）：非対話（テスト・AI）では収集順＝従来の発火順で解決する（ブロッカーの疲労による誘発が先頭）。
- `presentAtDeclare`（fn）：宣言の時点でフィールドにあった「instanceId:cardId」（両プレイヤー。合体中のブレイヴはブレイヴ自身、
- `exhaustDeclaredBlocker`（fn）：ブロックを宣言したスピリットを疲労させる（TIMING_CHART.md §3「１Ｂ」→「２Ｂ」）。

## server/src/logic/blockDiscardToll.ts

- `activeBlockCosts`（fn）：noStackId を持つ blockCost は同一IDにつき最初の1件だけ適用する（F55A-14・BS55-018 の〔重複不可〕）
- `validateBlockCostTolls`（fn）：RuleValidator.validateBlock から呼ぶ blockCost の支払い可否検証（lifeCoreToTrash・excludeHand・noStackId …
- `askBlockDiscardIfNeeded`（fn）：対話時に、ブロックの追加コストで破棄/除外する手札を選ぶ余地があれば選択待ちを立てて true を返す。
- `applyBlockDiscardTolls`（fn）：選んだ（または非対話で自動決定した）手札をまとめて破棄/除外する。元のインデックスがずれないよう降順で抜く

## server/src/logic/blockHeavyExhaustToll.ts

- `payBlockHeavyExhaustTolls`（fn）：blockCost heavyExhaustOwnSpirit：ブロックするスピリット以外の自分のスピリットを、発生源ごとに1体ずつ選んで
- `heavyExhaustBlockToll`（fn）：重疲労はアタッカー側の効果として耐性・帰属を見る（候補判定 blockHeavyExhaustCandidates と同じ発生源）

## server/src/logic/blockSpiritCoreMoveToll.ts

- `payBlockSpiritCoreMoveTolls`（fn）：自分のスピリットのコアを、合わせて必要な個数だけボイドかトラッシュに置く（1個ずつ from 番目から）。
- `payBlockSpiritCoreMoveToll`（fn）：コア除去はアタッカー側の効果（相手によって置かれた扱い。Q7030・Q7031・Q12917・Q12918）。帰属は rec の発生源

## server/src/logic/blockSpiritCoreToll.ts

- `payBlockSpiritCoreTolls`（fn）：制約 blockSpiritAllCoresToTrash：自分のスピリット1体のコアすべてをトラッシュに置く支払いを、発生源ごとに1回ずつ払う（from 番目から）。
- `payBlockSpiritCoreToll`（fn）：コア除去はアタッカー側の効果（相手によってコアを取り除かれた扱い。Q6066・Q16810・Q16811）。帰属は toll の発生源

## server/src/logic/bounce.ts

- `returnSpiritToHand`（fn）：**その場では移さず、バウンス待機状態にするだけ**（バトスピ Wiki「バウンスについて」）。
- `withBounceBraveCantRemain`（fn）
- `withBounceSuppressLeaveEffects`（fn）
- `markBounce`（fn）
- `forgetBounceSource`（fn）：戻す待機のカードが破壊の待機に変わったとき、戻す効果の発生源名を捨てる（removal.ts の destroySpirit から呼ぶ）
- `flushBounces`（fn）：戻す待機のカードについて、誘発を1本の列で解決してから、まとめて移す（PENDING_STATE §3 C3。破壊の待機と違うのは行き先だけ）。
- `flushBouncesAfterOrder`（fn）：flushBounces の後半：出来事の番号を付け、「戻ったとき」系の誘発を列で解決してから移す。
- `moveReturned`（fn）：誘発の列を解決し終えた後：この出来事でまだ戻す待機のカードを移す。途中で破壊されて待機が変わったカードは、ここでは移さない（C4）
- `fireBounceTriggers`（fn）：移した後の通知：バーストとしてセットした。**選択待ちで中断したら残りを再開スタックへ送る**（docs/design/RESUME_STACK.md）
- `returnSpiritToDeckTop`（fn）：スピリットを持ち主のデッキの一番上へ戻す。破壊ではないため onDestroy は誘発しない。
- `returnSpiritToDeckBottom`（fn）：スピリットをデッキの一番下へ戻す（returnSpiritToDeckTop のデッキ下版）。
- `returnSpiritToTegamoto`（fn）：スピリットを持ち主の手元にオープンして置く（F-Y2。コアはリザーブ、合体ブレイヴは残すか手元へ。Q6743・Q6744）
- `returnSpiritToTrash`（fn）：スピリットを持ち主のトラッシュに置く（F5054-16。破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴはフィールドに残せる。Q17182・Q17183）
- `returnSpiritToExcluded`（fn）：場にいるスピリットをゲームから除外する（破壊でも消滅でもない離脱。コアはリザーブ、合体ブレイヴは残すか除外へ。BS52-002・Q8171）

## server/src/logic/bounceGate.ts

- `bounceDenial`（fn）：asEffect：払えるかの判定（pay の CHECKERS）は効果の外で呼ばれるので、「効果による戻し」として聞く
- `alsoOnReturnCovers`（fn）：alsoOnReturn の値が行き先を含むか（leave＝手札・手元・デッキ・除外、handOrDeck＝手札・デッキだけ、hand＝手札だけ。Q17032・Q12447）
- `findReviveOnReturnStay`（fn）：kind:"reviveOnDestroy".alsoOnReturn：相手の効果で戻るとき、無償・強制（optional でない）のものは
- `reviveOnReturnStay`（fn）
- `reviveOnReturnRedirect`（fn）：kind:"reviveOnDestroy".alsoOnReturn + revived.toHand／toTegamoto／toTrash（BSC33-CP01・BS49-00…

## server/src/logic/bounceRedirectChoice.ts

- `suspendBounceRedirectChoiceIfNeeded`（fn）
- `applyBounceRedirectChoice`（fn）

## server/src/logic/bounceRedirectOrder.ts

- `BounceRedirectOrderInfo`（型）
- `suspendBounceRedirectOrder`（fn）
- `applyBounceRedirectOrderChoice`（fn）：順番選択への答え。選び終えたら「戻ったとき」系の誘発と移動（flushBounces の後半）へ進む

## server/src/logic/bounceStayChoice.ts

- `BOUNCE_STAY_COST_AXES`（const）：alsoOnReturn＋optional（戻し待機中の「フィールドに残る」確認）でこのファイルが判定・支払いできる
- `suspendBounceStayChoiceIfNeeded`（fn）
- `collectBounceStayItems`（fn）：誘発の列に並べる「フィールドに残る」の項目（F3435-32・#2607②）。
- `runBounceStayItem`（fn）：列の任意「残る」項目の解決。集めた時点の offer を引き直してから処理する
- `runBounceStayNonOptionalItem`（fn）：列の非任意「残る」項目の解決。順番だけが選べるので、ここでは無条件に適用を試みる
- `applyBounceStayChoice`（fn）

## server/src/logic/brave.ts

- `attachBrave`（fn）：**合体処理の唯一の入口。** ブレイヴの実体を field.combinedBraves へ入れ、
- `detachBraveByEffect`（fn）：効果によるブレイヴの分離（§12.5）。**コアは要らない**（「場を離れるときに残す」＝
- `detachImajinOneSideByEffect`（fn）：効果による2体合体異魔神の片側分離（Q6326）。選んだホストからだけ参照を外し、
- `detachBraveByOwnerChoice`（fn）：相手の効果で分離させられるとき、**コアの移動はブレイヴの持ち主が行う**（BRAVE.md §12.5.1）。
- `separateBraveFromHost`（fn）：合体条件を外れた（上限を超えた）ブレイヴを host から外す。異魔神ブレイヴがもう1体とも合体していれば、
- `separateBravesCantCombine`（fn）：下にカードがある相手スピリットの既合体の即時強制分離（Q5003〜Q5007）。
- `ownBraveProtectedFromOpponent`（fn）：globalConstraint "ownBraveIndestructibleByOpponent"：持ち主側の発生源が、相手の効果による破壊から守っているか
- `destroyCombinedBrave`（fn）：合体中のブレイヴ**だけ**を破壊する（BRAVE.md §6.5。2026-09-02 ユーザー確認）。
- `destroyCombinedBraves`（fn）：1つの効果で破壊されるブレイヴは同時破壊（1つでも同じ手順。PENDING_STATE §3 C6〜C8。2026-11-16 ユーザー確認）。
- `collectBraveDestroyItems`（fn）：合体中のブレイヴの破壊で誘発するものを items へ集める（効果の出口では他の破壊の列と1本にするため、集める部分だけ分けてある）
- `resumeBraveDestroy`（fn）
- `queueBraveOnlyLeave`（fn）：ブレイヴだけが相手によって離れるとき（合体元は残る）の「手元に置きますか？」。フィールドに残すことは選べないので noKeep
- `returnCombinedBraveToHand`（fn）：合体中のブレイヴ**だけ**を手札へ戻す（destroyCombinedBrave のバウンス版。
- `returnCombinedBraveToDeckBottom`（fn）：合体中のブレイヴ**だけ**をデッキの一番下へ戻す（returnCombinedBraveToHand のデッキ下版。
- `returnCombinedBraveToDeckTop`（fn）：合体中のブレイヴ**だけ**をデッキの一番上へ戻す（returnCombinedBraveToDeckBottom のデッキ上版。BS24-039）
- `detachBraveVoluntary`（fn）：メインステップの任意分離（§6.4）。**効果による分離（detachBraveByEffect）とは別の手順**で、
- `detachBravesOnLeaveFree`（fn）：**ホストが場を離れるときに必ず1回だけ呼ぶ共通の入口。**
- `detachBravesOnLeave`（fn）：deferKeeps：残すかの確認（flushBraveKeeps）を呼び出し側に任せる。まとめて移す途中で確認の中断を立てないため（flushBounces）。
- `flushBraveKeeps`（fn）：脇に置いてあるブレイヴを1体ずつ決着させる。
- `maybeAskBattleContinue`（fn）：同じホストから残したブレイヴのうちバトルの役割を引き継げるものが2つ以上あり、
- `applyBraveKeep`（fn）：「残す」が選ばれた（doResolveChoice から呼ぶ）。支払いは召喚と同じ payCost に通す
- `declineBraveKeep`（fn）：「残さない」が選ばれた（doResolveChoice から呼ぶ）。合体元と同じ領域へ
- `applyBraveToTegamoto`（fn）：「手元に置く」が選ばれた（braveLeaveReplace）
- `BRAVE_TO_TEGAMOTO`（const）
- `pickBraveKeepOrder`（fn）：「これから決める」ブレイヴが選ばれた（doResolveChoice から呼ぶ）。その項目を先頭へ移す
- `swapImajinSlots`（fn）：メインステップの異魔神ブレイヴ左右入れ替え（Q576）。スピリット状態にせず slot だけを切り替える

## server/src/logic/braveCombineChoice.ts

- `askBraveCombineChoice`（fn）：合体先選択を出す。出した（中断した）ら true。
- `resolveAskedBraveCombineChoice`（fn）：選択待ちからの再開で、答えを運べる形に直す。選んだ合体先がもう候補でなければ
- `braveChoiceHostId`（fn）

## server/src/logic/braveConditionGate.ts

- `separateBravesLostCondition`（fn）：一番外側の効果の出口（EffectModules・magic/resolve）と handleAction の後始末（安全網）で呼ぶ（#885）。
- `separateBravesOfFlippedNexus`（fn）：転醒でネクサス／創界神ネクサスになったホスト1枚だけを見て、合体できなくなったブレイヴを分離する（Q1291）。
- `separateBravesOverLimit`（fn）：合体数の上限を上げていた効果（BS23-X01・SJ18-09 など）が消えて、上限を超えたホストの分離（Q4588・Q18782）。
- `trashSpiritStateBravesWhenForbidden`（fn）：BS11-X02 Lv3「相手は、ブレイヴをスピリット状態にできない」が効いている間、その側のスピリット状態のブレイヴは

## server/src/logic/braveFreeSummon.ts

- `tryBraveFreeSummon`（fn）：undefined＝この経路には乗らない（通常の召喚へ進む）。null／文字列＝この経路で処理した結果（文字列は拒否理由）

## server/src/logic/braveLeaveReplace.ts

- `braveMayGoToTegamoto`（fn）

## server/src/logic/braveOperations.ts

- `doCombineBrave`（fn）：メインステップの任意合体（docs/design/BRAVE.md §6.4）
- `doDetachBrave`（fn）：メインステップの任意分離（§6.4）。コアの支払いは detachBraveVoluntary が行う
- `doExchangeBrave`（fn）：メインステップのブレイヴの交換（BRAVE.md §6.4.1）。スピリット状態を経ずに付け直すので、コアは動かさない。
- `doSwapImajinSlot`（fn）：メインステップの異魔神ブレイヴ左右入れ替え（Q576）。実処理は brave.ts の swapImajinSlots

## server/src/logic/braveTargetGate.ts

- `affectableBraves`（fn）：候補を数える用（probing）：ホストが受けるなら、受けるブレイヴを返す。ホストが受けなければ空
- `destroyableBravesOfHost`（fn）：相手の合体スピリット（ホストがスピリット）1体について、破壊できるブレイヴの一覧
- `destroyBraveHostCandidates`（fn）：相手の合体スピリット／創界神ネクサスのうち、破壊できるブレイヴを1つ以上持つホストの一覧
- `gateBraveTargets`（fn）：実際に適用する前の関所：ホスト→ブレイヴの順に耐性を通し、受けるブレイヴを返す。

## server/src/logic/burstActivationFee.ts

- `burstActivationFee`（fn）
- `burstFeeUnpayable`（fn）
- `payBurstActivationFee`（fn）：ponytail: 支払い元は自動（costPayPlan：維持コアを残して払えなければ消滅させて払う）。支払い元を選ばせるなら askCostPay（summonSurcharg…

## server/src/logic/burstNegate.ts

- `applyBurstHandSummon`（fn）：召喚を承諾した：固定コストでただちに召喚し、そうしたとき宣言バーストを破棄して then を解決する。
- `discardDeclaredBurstInternalHandler`（const）：召喚した直後：宣言されたそのバースト1つだけを破棄する（破棄できないバーストは破棄せず、
- `resumeDeclaredBurstInternalHandler`（const）：破棄できなかった宣言バーストを発揮する（確認済みとして再開する。choice.ts の断ったときと同じ続き）
- `applyBurstDiscardFaceDownChoice`（fn）
- `negateBurstActivation`（fn）：バーストが発動する全経路（発動確認の承認・非対話の自動発動・効果でめくった／条件を無視した発動）が、効果の解決とバーストカードの公開の前に呼ぶ。
- `applyMagicBurstNegateByChoice`（fn）：magicNegate(alsoBurst:true) の確認で「無効にする」が選ばれたときの後処理。盤面変化で払えなくなっていたら false（呼び出し側が本来の発動を再開する）
- `applyBurstNegate`（fn）：破壊することを選んだ：スピリットを破壊し、バーストカードをトラッシュへ置く（発動の後始末や「バースト発動後」の誘発は起きない）

## server/src/logic/burstPreEffect.ts

- `withBurstPreEffects`（fn）：バースト効果の解決前に解決する分を、バーストの action の前に並べる。

## server/src/logic/burstSetSummon.ts

- `burstSetSummonCandidate`（fn）：いま宣言できるか。払えない・系統が合わない・召喚が禁じられているときは候補にしない
- `declareBurstSetSummon`（fn）：「使う」宣言でオープンする。ここから先はカード名・番号を相手に見せてよい
- `BurstSetSummonOffer`（型）
- `offerBurstSetSummon`（fn）：アタック宣言直後・アタック時効果の列を集める前に、持ち主だけへ宣言を聞く。
- `burstSetSummonItem`（fn）：宣言済みの1件をアタック時効果の列へ並べる項目
- `resolveBurstSetSummon`（fn）：列で順番が来たら召喚する。宣言後にセット中カードが替わっていたら不発
- `resolveBurstSetSummonHandler`（const）

## server/src/logic/burstSlot.ts

- `vacateBurst`（fn）
- `occupyBurstForActivation`（fn）：手札・オープンしたカードのバーストを発動中の札としてエリアに置く。セット中の札があればよける

## server/src/logic/burstSummonedStop.ts

- `burstSummonedEffectsStopped`（fn）

## server/src/logic/cardPickView.ts

- `cardPickViewFor`（fn）：viewer＝null は観戦者。pc は発生源を補ったもの（withChoiceSourceCard）。null＝この欄では出さない（はい・いいえ、数、場や手札をそのまま押す選択…

## server/src/logic/changeFreeSummon.ts

- `anyChangeResolvedHandItems`（fn）：お互いの【チェンジ】の効果発揮後（finishMagicUse 完了時）。

## server/src/logic/choice.ts

- `doResolveChoice`（fn）：pendingChoice（効果解決中のプレイヤー選択）への応答を処理する。
- `runActionFrame`（fn）：効果アクションのフレーム1つを、ガードを確かめてから解決する（再開スタックの消化と、derivedSettle の出口の列が使う）

## server/src/logic/coreCap.ts

- `enforceCoreCaps`（fn）：継続効果 coreCap による超過コアをリザーブへ戻す。
- `coreCapMaxForSpirit`（fn）：C15A-14（CB15-024・Q14424）：対象スピリットに掛かっている coreCap の最小上限（掛かっていなければ null）
- `applyCoreCapExcess`（fn）：超過したコアを持ち主のリザーブへ戻す（トラッシュではない）。[ソウルコア]の残し方は keepSoulCore で決める

## server/src/logic/coreGainCap.ts

- `CoreGainFrom`（型）
- `CoreGainTo`（型）
- `coreGainAllowance`（fn）：pid が自分の from から自分の to へ、srcType の効果で置けるコアの残り個数（制限が無ければ Infinity）。
- `coreGainAllowanceDetail`（fn）
- `recordCoreGain`（fn）：実際に置けた個数を累計へ足す（制限が掛かる配置だけ呼べばよいが、掛からない配置で呼んでも無害ではないので
- `takeCoreGainAllowance`（fn）：配置1回ぶんの入口：requested のうち置いてよい個数を返し、累計に加える
- `lifeNonSoulCoreBlockedByEffect`（fn）：F46-15（BS46-043）：actorPid が効果でライフに[ソウルコア]以外のコアを置けない状態か
- `coreGainBlocked`（fn）：コアを置くの問い合わせ（EFFECT_GATE.md §4 の 5j）：止める禁止の理由（無ければ null）。原因を問わない
- `coreGainAllowed`（fn）：置いてよい個数（0〜count）。禁止と、黒き聖杯・魂の海塔の上限をまとめて見る。累計には足さない（足すのは takeCoreGainAllowance）

## server/src/logic/coreGate.ts

- `coreRemovalCapacity`（fn）
- `coreRemovalAllowed`（fn）
- `planCoreRemovalTake`（fn）：効果・支払いで対象からコアを取る個数と[ソウルコア]込みかを1箇所で決める補助（BS41-031 の exceptSoulCore 等）。
- `costRemovalAllowedOn`（fn）
- `costSpendableOn`（fn）
- `costSpendableField`（fn）

## server/src/logic/coreRemoval.ts

- `SoulCoreRemovalOpts`（型）：removeCores の soulCore（#1608）の受け渡し。exclude＝[ソウルコア]はその場に残す／nonSoulTo＝通常コアだけ行き先を振り替える（[ソウルコア…
- `CoreRemovalCause`（型）：コアを取り除く原因（#1641）。効果による除去は発生源（種別・色・個体・範囲）を必須で持ち、
- `canTakeCoresFrom`（fn）：相手のスピリットからコアを奪う効果が、そのスピリットに届くか（＝耐性で弾かれないか）。
- `removeCores`（fn）：コアを取り除き、維持コア（Lv1）を下回ったら消滅させる。
- `removeCoresToTrash`（fn）：コアを取り除いて持ち主のトラッシュへ置き、維持コア（Lv1）を下回ったら消滅させる。actorPid の扱いは removeCores と同じ
- `takeCoresFromSpirit`（fn）
- `removeCoresToVoid`（fn）：コアを取り除いてボイドへ送る（消滅させる。リザーブ・トラッシュどちらも増えない）。
- `coreFloorFor`（fn）：globalConstraint "coreFloorByCost"：有効な発生源があれば、スピリット上のコアはそのカードのコスト（Lv1コスト）を下回るまで取り除けない。

## server/src/logic/coreRemoveBonusAsk.ts

- `resolveOptionalCoreRemoveBonus`（fn）

## server/src/logic/coreRemoveRedirect.ts

- `coreRemoveRedirectEffectOf`（fn）
- `coreRemoveRedirectHandCandidates`（fn）：手札から今提示できるカードの cardId 一覧（重複は枚数ぶん返す）
- `askCoreRemoveRedirect`（fn）：removeCores の指定確定時点で呼ぶ。提示したら true（呼び出し側は中断する）。
- `runCoreRemoveRedirectStep`（fn）：再開スタックから呼ばれる：召喚が終わったら指定し直し（または2枚目の提示）へ進む
- `resolveCoreRemoveRedirectChoice`（fn）：choice.ts から呼ばれる pending.coreRemoveRedirect の応答処理

## server/src/logic/coreStepControl.ts

- `CORE_STEP_REPLACE_OPTIONS`（const）
- `gainCoreStepCores`（fn）：通常のコアステップのコア増加本体（coreStepBonus・BS19-092 toLife を含む）
- `runCoreStepGainOrReplace`（fn）：コアステップ②（コア置き本体）：置き換えがあれば増やす直前に持ち主へ聞き、無ければ通常のコア増加を行う
- `resolveCoreStepReplaceHandler`（const）：置き換えの確認待ちからの再開
- `tryRepeatCoreStep`（fn）：コアステップの直後に2回目のコアステップを行うか判定し、該当すれば使用済み（カード名単位）を記録して true を返す（Q6402）

## server/src/logic/count.ts

- `countOf`（fn）：プレイヤーの現在のカウントを読む唯一の入口。
- `addCount`（fn）：プレイヤーのカウントを増やす唯一の入口。実際に増えた数を返す。
- `spendCount`（fn）：プレイヤーのカウントを減らす唯一の入口（TENSEI_LATTER.md §4）。

## server/src/logic/counted.ts

- `countedAmount`（fn）

## server/src/logic/counterHitCost.ts

- `withCounterHitCost`（fn）：moveCards の hitCardOnly（「ヒットしたカード1枚を」）も同じ形で、ヒットした札だけを onlyCardIds に置き換える。
- `withEventTarget`（fn）：timedEffect の target:"event"（BS29-080-1）に、解決中の出来事の主語を action 自体へ印付けする。

## server/src/logic/coverageRecorder.ts

- `startCoverageIfRequested`（fn）

## server/src/logic/creationStone/unseal.ts

- `collectUnseal`（fn）：召喚・転醒・アタック・ライフ減少の列へ積む形（同じ創界石は1つの解決で1個まで：Q1394・Q23208）
- `unsealSummonItems`（fn）：1. 召喚（summonOrFlip）：同時に2体召喚しても創界石1つにつき1個（Q1394）。創界石の配置と同時に召喚した分は置けない（Q1393）
- `unsealFlipItems`（fn）：2. 転醒（summonOrFlip）：条件は裏返る前の面（flippedFrom）で判定する（Q1313・Q1400）
- `unsealAttackItems`（fn）：3. アタック（attack）
- `unsealLifeReducedItems`（fn）：4. ライフ減少（lifeReduced）
- `notifyUnsealDraw`（fn）：5a. 場のスピリットによるドロー（drawBySpirit：相手がドローした場合も満たす Q1403）
- `notifyUnsealVoidCore`（fn）：5b. 場のスピリットによるボイドからのコア増加（voidCoreBySpirit：創界神/創界石は対象外 Q1397、1効果2回は1個 Q23208、相手増加も可 Q1403）

## server/src/logic/debugBoard.ts

- `DebugBraveSpec`（型）：場に置く1体の指定。cores を省略するとLv1に必要なコア数（最低でも1個）
- `DebugInstance`（型）
- `DebugPlayerBoard`（型）
- `DebugBoard`（型）
- `applyDebugBoard`（fn）：盤面を適用する。問題があればエラーメッセージ、成功なら null を返す。

## server/src/logic/deckMillBonus.ts

- `DeckMillSource`（型）
- `isDeckMillConvertedToExclude`（fn）：G47-23（BS47-X06）：この発生源による相手へのデッキ破棄効果が「相手へのデッキ除外効果」に書き換わるか。
- `deckMillBonusTotal`（fn）
- `rewrittenLastCostIn`（fn）：FW1-8（BS48-071）：指定カード名の効果に書かれたコスト一覧 from を to に変更する継続効果が有効なら、
- `opponentDeckMillBonus`（fn）：「相手へのデッキ破棄効果」の枚数に足す数の合計（【強化】（青）と deckMillBonus）。相手のデッキを破棄する経路はすべてここを呼ぶ。

## server/src/logic/deckPolicy.ts

- `applyDeckPolicy`（fn）：カードデータの limited / limitCount を、上のポリシーに沿って上書きしたコピーを返す。

## server/src/logic/deckSourceMatch.ts

- `DeckEffectSourceInfo`（型）
- `matchesDeckEffectSource`（fn）

## server/src/logic/deployInsteadOnTrashed.ts

- `DeployInsteadOnTrashedEffect`（型）
- `canDeployNexusNormally`（fn）
- `findDeployInsteadOnTrashed`（fn）：指定した自分のカード名の効果でトラッシュに置かれるカードが F53B-2 の配置置換を使えるか
- `deployReplacedNexusFromTrash`（fn）
- `startOracleDeployInstead`（fn）：配置時《神託》の3枚トラッシュ置きに対して F53B-2 の配置置換を挟み、残った札だけで《神託》のコア増加と後続処理を行う（Q23114）
- `createOfferDeployInsteadHandler`（fn）

## server/src/logic/derivedSettle.ts

- `hasPendingFramesOfEffect`（fn）：この効果の続きがまだ再開スタックに残っているか（残っているあいだは効果が終わっていない）
- `hasPendingEffectFrames`（fn）：どれかの効果の続きがまだ再開スタックに残っているか。resolveAction の外で再開される破壊の確定
- `pendingEffectIds`（fn）：待機に effectId が残っているカードの id を全部（安全網。resolveAction を通らなかった経路の取りこぼしを拾う）
- `hasDerivedForEffect`（fn）：この効果から派生して settleDerived が解決する項目・待機があるか（Q5582 の提示判定に使う）
- `heldEffectId`（fn）：効果の中なら、いま解決している効果の id（効果の外・勝敗決定後は undefined ＝その場で解決する）
- `derivedHoldId`（fn）：遅らせる出来事なら、それを起こした効果の id
- `holdDerived`（fn）
- `holdBeforeDerived`（fn）：効果の解決中に起きたが、効果が終わったとき派生する効果より先に解決するもの（BS41-069「ただちに召喚できる」。Q1156・#2147）。
- `COST_PAYMENT`（const）：効果の外のコスト支払いで起きた消滅の誘発を積む列の id。召喚なら召喚時効果と同じ列に並べ（Q22616・Q20428）、
- `claimCostForMagic`（fn）
- `settleMagicCost`（fn）
- `takeCostItems`（fn）
- `settleAllDerived`（fn）
- `settleDerived`（fn）：戻り値は、列を解決し終えて実際にトラッシュに置かれたスピリットの数（列が選択待ちで止まったときは 0。区切りの後の数え直しは未対応）
- `pushSettleDerivedAfterSeparation`（fn）：分離の確認が立った効果の出口で、その効果の派生を答えの後に解決するためのフレームを積む
- `settleDerivedHandler`（const）
- `widenEventTargets`（fn）：bindEventTargets が書いた instanceIn / waitingEventSubjects（from と同じ並びのもの）を ids に置き換える
- `mergeCollectedByKey`（fn）：collectBraveNexusItems が直接 items へ積んだ項目も、holdDerived と同じ mergeKey＋subjectIds で1項目に束ねる

## server/src/logic/designation.ts

- `settleTargets`（fn）：戻り値：そのまま進めるなら対象、確認を出したら null（呼び出し側は中断する）。
- `settleList`（fn）：「すべて」のように、一覧を作ってから適用する action 用。一覧のまま進めるなら一覧（付け替えたら絞った一覧）、確認を出したら null。
- `redirectReentryId`（fn）：付け替えの答えで再入したとき、元の指定で選ばれていた1体。再入でなければ undefined。
- `redirectedTargetId`（fn）：付け替え（場の targetRedirect または【影武者】）が起きたときの付け替え先 instanceId を返す。
- `settleOne`（fn）：1体が決まった後の付け替え。付け替え先（または元の1体）を返す。確認を出したら null（呼び出し側は中断する）。
- `fieldRedirectOptionIds`（fn）：場の付け替え（魔王城・サンク系）の付け替え先候補。コア除去の指定し直し（coreRemoveRedirect.ts）が

## server/src/logic/destVerb.ts

- `destVerb`（fn）

## server/src/logic/destroyGate.ts

- `hasOwnNexusBounceProtection`（fn）：ownNexusIndestructible の alsoBounce（BS28-068）：ネクサスの手札戻しは markBounce を通らない
- `hasIndestructibleConstraint`（fn）：kind:"constraint" の indestructible（「このスピリットは破壊されない」。相手の効果に限らない）
- `DestroyDenialQuery`（型）
- `destroyDenial`（fn）：破壊を止める理由（ログ用）。止められないなら null。スピリットに効く禁止は bpCompare だけ
- `matchesDestroyedCoresRedirect`（fn）：期間つき destroyedCoresTo の各条件（byBattle / renjinOnly / designatedBlockerOnly）がこの破壊個体に合うか

## server/src/logic/destroyWhileBlocking.ts

- `collectDestroyWhileBlockingTriggers`（fn）

## server/src/logic/destroyedBursts.ts

- `fireQueuedDestroyBursts`（fn）：破壊後バーストを、pendingBurstDestroyQueue にたまった分だけまとめて発火する。handleAction の末尾

## server/src/logic/destroyedExcluded.ts

- `DestroyedVanishedKind`（型）
- `DestroyedExcludedSource`（型）
- `destroyedVanishedExcludedSources`（fn）：ownerPid の kind の個体が消滅/破壊されてトラッシュに置かれる場面で、
- `destroyedVanishedDestination`（fn）：消滅/破壊の確定（removal.ts）で、ホスト本体と合体ブレイヴの行き先が除外になるか。
- `placeCardsExcludedByDestroyedVanished`（fn）：消滅/破壊の確定でトラッシュに置かれるはずだったカードを除外置き場へ置き、
- `onExcludedByDestroyedVanishedInternalHandler`（const）

## server/src/logic/destroyedToDeckBottom.ts

- `destroyedBySelfGoesToDeckBottom`（fn）：破壊待機に入る時点で、破壊した側（destroyerPid / destroyerInstId）の発生源が

## server/src/logic/effectCounters.ts

- `countEffectCounter`（fn）：selfBuff / timedEffect の bp / voidCoreToSelf / draw / coreGain 共通のカウンタ集計。数える側の基準：

## server/src/logic/effectDrawStreak.ts

- `recordEffectDraw`（fn）：効果によるドロー（fromDrawStep 以外）で実際に引けた枚数を効果単位で積み上げる
- `interruptOtherEffectDrawStreaks`（fn）：別の効果（異なる effectId）の解決が始まった時点で、進行中の他効果の連続ドロー区間を切る（Q5413）。
- `consumeEffectDrawTwoTriggers`（fn）：効果の出口で集計を必ず消費・削除し、2枚以上引いたプレイヤーがいれば同時誘発の列へ積む。

## server/src/logic/effectNotice.ts

- `noticeOf`（fn）：節の対応付けは shared/rules/effectSectionMatch.ts（matchEffectSections）を使う（#1630）。
- `resolvingEffectDefId`（fn）：いま解決する action が、発生源カードのどの効果（EffectDef.id）か。resolveAction の入口と、順番を選ぶ札（GameState.triggerOrde…
- `choiceEffectDefId`（fn）：選択待ちが、発生源カードのどの効果か。復活のコストなど、効果の番号を自分の欄に持つ待ちはそれを使い、
- `emitEffectNotice`（fn）
- `emitReservedNotice`（fn）：発生源の個体を持たない予約（ターン終了時・エンドステップ）の解決通知。どのカードの予約かは action の記録（sourceCardId）が運ぶ
- `emitSourceEffectNotice`（fn）：self が発生源でない解決（合体中ブレイヴの効果をホストを self にして解く形）の通知。
- `emitEffectNoticeFor`（fn）：効果の定義が手元にある入口（fieldEvent の解決）から直接出す。fieldEvent は self がイベントの主語になることがあり、

## server/src/logic/effectTax.ts

- `EffectTaxOpts`（型）：from：マジック・【アクセル】を使うカードの場所。手札・手元（表向き・裏向き）以外（トラッシュ等）は undefined（今までどおり手札税は掛からない）
- `hasEffectTax`（const）
- `magicUseTaxDenial`（fn）：blocksUse なマジック使用税（BS35-X02-1・BS42-077-2）：払えなければマジックカード自体を使用できない
- `accelUseTaxDenial`（fn）：blocksUse な【アクセル】使用税（BS42-077-2・Q20628）：払えなければ【アクセル】自体を使用できない
- `blocksUseReserveTaxCount`（fn）：blocksUse なリザーブ→トラッシュ課税（BS42-077-2）の合計コア数。カード自身の使用コストと合算して払えるか検証する
- `reserveTaxPayDenial`（fn）：blocksUse なリザーブ→トラッシュ課税・[ソウルコア]→トラッシュ課税を使用コストと合算して検証する（Q20628・Q13782）
- `withEffectTax`（fn）：払わせる必要がある税の分だけ pay で包んだ action を返す（無ければ元のまま）。
- `withDeckMillTax`（fn）：デッキ破棄への税（on:"deckMill"）。破棄する側（payer）が相手のデッキを破棄する action を pay で包む。
- `hasDeckMillTax`（const）
- `payZoneSpiritEffectTax`（fn）：G50-22（BS50-072）：手札・手元のスピリットカードの効果発揮に対するコスト支払い（フィールドのコアからも払える）。
- `payHandCardUseTax`（fn）：手札のカード使用税（effectTax on:"handCard", blocksUse:true。FP18-12・PB18-U06・CB09-064）および
- `registerZoneSpiritEffectTax`（fn）：G50-22（BS50-072：Q7971・Q7972）：期間つきスピリットカード効果税をプレイヤー対象で登録する

## server/src/logic/effectUltimateSummonToll.ts

- `askEffectUltimateSummonTollChoice`（fn）：対話ありで戻すアルティメットの候補が2体以上あるとき、どれをデッキの下に戻すか選ばせる
- `resolveAskedEffectUltimateSummonTollChoice`（fn）：選択待ちからの再開で、選んだ instanceId を choice に足す
- `payEffectUltimateSummonToll`（fn）：召喚確定直前に呼ぶクロージャを返す（paySummonConditionIgnoreByExhaust と同型）。

## server/src/logic/entryBinding.ts

- `isSelfEntryStillActive`（fn）：atBattleEnd.requireSelfEntryActive（CB06-010 Q13287・Q13288）：
- `bindEntry`（fn）

## server/src/logic/eventCards.ts

- `withEventCards`（fn）
- `withBurstEventCount`（fn）：「このバースト発動時に増えた相手のカード1枚につき」「相手の手札が1度に2枚以上増えていた」。
- `withLifeReducedCount`（fn）：「減ったライフ1つにつき〜」「自分のライフがN以上減っていたとき」。減った数は eventInfo に載せて運び、
- `withFieldEventCount`（fn）：fieldEvent の eventCount（「増えたカード1枚につき」など。SD52-013-2）。
- `withStackedOnto`（fn）：「系統：「神銃」を持つスピリット状態のブレイヴに《煌臨》していたとき」（BS42-036-2 等）。
- `withCoresGainedCount`（fn）：「増えたコア1個につき」。増えた数は出来事の引数で運び、適用の直前に count へ掛け合わせて書き換える。
- `withBoundCount`（fn）：sequence.bindCount で解決開始時に1回だけ数えた値を、actions 内の countCounter:"boundCount" へ展開して運ぶ（BS34-009-…
- `withEventSubjectCost`（fn）：「破壊されたスピリットのコストと同じ枚数」。コストは eventInfo に載せて運び、適用の直前に discard の count へ書き換える。
- `withBurstSummonSourceType`（fn）：「このバースト発動時に『このブレイヴの召喚時』効果が発揮されていたら」（BSC17-006-2。F6）。
- `withBurstActivatedVia`（fn）：「起導でこのバーストが発動していたら」（BS32）。発動の経路は activateBurstCard の引数で運び、
- `withBurstActivatedFromHand`（fn）：「このバーストが手札から発動していたら」（BS38-076・RV021・RV041。F21）。
- `stampKidoBurst`（fn）：【起導】で発動したバースト効果の action 群に kidoBurst の印を付ける（BS38-005。Q6103・Q6104）。
- `matchesBurstDestroyed`（fn）：破壊後バーストの破壊メンバー判定（burst.condition と IfCond の両方から使う。BSC24-050-1）。
- `withBurstDestroyed`（fn）：バースト効果内の if 条件 { burstDestroyed } を宣言記録の members から真偽へ解決する。
- `withOpenedCostTotal`（fn）：「オープンしたカードのコスト合計」（BS36-047。Q5919）。合計は eventInfo に載せて運び、
- `withBurstCost`（fn）：発動したバーストのカードのコスト以下（BS38-044-2。F17）。コストは eventInfo.burstCost に載せて運び、

## server/src/logic/exhaustGate.ts

- `ExhaustAttempt`（型）
- `exhaustDenial`（fn）

## server/src/logic/exhaustKindSwitch.ts

- `KIND_SWITCH_ULTIMATE`（const）
- `grantedExhaustSwitch`（fn）
- `grantedBpDestroySwitch`（fn）

## server/src/logic/extraTurn.ts

- `extraTurnOrStepBlocked`（fn）：actorPid が相手の効果（noExtraTurnOrStep）により追加ターン／追加ステップを行えないか（F49-22・Q25651）
- `extraTurnByOpponentEffectBlocked`（fn）：持ち主の相手のスピリット／創界神ネクサスの効果で、その相手自身が追加のターンを得るときだけ止める（BS51-080）。
- `advanceTurnPlayer`（fn）：ターン終了時に次のターンプレイヤーを決める（endTurn の末尾から呼ぶ。ターンを渡す所はここ1か所）。

## server/src/logic/fieldEventCondition.ts

- `FieldEventConditionCtx`（型）：出来事の事実のうち条件判定が読むもの。渡されない出来事では undefined＝その事実は無い。
- `fieldEventConditionMet`（fn）：inst＝発生源（合体中のブレイヴのこともある）

## server/src/logic/fieldEventTriggers.ts

- `ULTIMATE_SUBJECT_EVENTS`（const）：主体がアルティメット自身の出来事（主体の既定がスピリットでも止めない）
- `LifeLossCause`（型）：フィールドイベント誘発：「フィールド上の他の何かに起きたこと」に対してネクサス／スピリットが反応する。
- `FieldEventExtraItem`（型）：上の extraItems の1件分。fieldEvent の誘発と同じ列に並ぶ
- `restStateHolds`（fn）：個体の疲労状態が g.rested と一致するか（解決する時点で見る。見つからなければ一致しない）
- `vanishWaitingHolds`（fn）：opponentSpiritVanished：解決する時点で、同時に消滅したグループ（vanishEvent）の消滅待機が1体でも場に残っているか。
- `groupOnceUsed`（fn）：同時破壊につき1回の項目（groupOnce）が、この同時破壊で既に解決されたか
- `claimGroupOnce`（fn）
- `killerMatchesOnField`（fn）：F55B-10（BS55-068・Q25732）：破壊した自分のスピリットが解決時点でも場にいて条件を満たすか再確認する
- `fireFieldEventTriggers`（fn）
- `declareEventBurst`（fn）：出来事のバーストを宣言する（適用は applyDeclaredBursts。BURST.md §1.4）。その出来事の場の誘発を解決したあとに呼ぶ。
- `notifyHandGained`（fn）：フィールドイベント誘発「持ち主から見て相手の手札にカードが加えられたとき」：
- `notifyHandOrTegamotoLostByOpponentEffect`（fn）：相手の効果で自分の手札/手元（裏向きを含む）のカードが破棄または除外されたとき（G50-11・BS50-044）。
- `notifyHandDiscardedByEffect`（fn）：お互いの効果によって自分の手札が破棄されたとき（BS38-065）。
- `notifyHandPlacedToTegamotoOrTrash`（fn）：F5253-32（BS53-056 Q8397/Q8398/Q8400）：自分のカードが手札から破棄されたか手元/トラッシュに置かれたときの共通通知入口
- `notifyOwnTrashCardPlaced`（fn）：自分のトラッシュにカードが置かれた出来事（C15A-10・CB15-017）。notifyTrashGained から呼ぶ
- `fireQueuedHandReduced`（fn）：積まれた「手札が減った」出来事を出す。ガードは fireQueuedHandGained・破壊後バーストと同じ
- `fireQueuedHandGained`（fn）：積まれた「手札が増えた」出来事を出す。ガードは破壊後バーストと同じ（選択待ち・ブレイヴの残す/残さない・
- `fireNexusDeployed`（fn）：ネクサスが「配置」されたときの発火をまとめたもの。通知は2種類あり別物:
- `fireDeployColumn`（fn）：配置の誘発を発火する。onDeploy が null なら『配置時』効果は発揮しない（《神託》と「配置されたとき」は止まらない）。
- `resolveCollected`（fn）：集めた列を解決する。効果の中なら、その効果の出口の列へ積む
- `withBurstColor`（fn）：if の条件 { burstColor }（「発動したバーストが赤のカードだったら」。BS33-025-2）を、
- `bindEventTargets`（fn）

## server/src/logic/flashBurstAction.ts

- `validateActivateSetBurst`（fn）
- `doActivateSetBurst`（fn）
- `finishActivateSetBurst`（fn）：発動コストの支払いが終わったあとの発動（条件無視）。宣言済みなので、ここで止まるのは

## server/src/logic/flashUseTax.ts

- `RunDeclared`（型）
- `isFlashDeclaration`（fn）：その操作が「フラッシュ効果を使う」宣言か。操作の種類を足したらここが型で落ちる
- `runWithFlashTaxPaid`（fn）：代価を払った後に、宣言した操作をそのまま実行する（代価の判定は飛ばす）。dispatch は設定の操作（setOracleMode）を受けない
- `endAwakenUse`（fn）：【覚醒】の代価は、同じスピリットへ続けて移す間は最初の1回だけ。【覚醒】のたびに優先権が移るので、相手のパスは挟んだと数えない
- `declareFlashUse`（fn）：フラッシュ効果の宣言に代価が掛かるときの入口。掛からなければ null を返し、呼び出し側が今までどおり実行する
- `canPayEffectFlashTax`（fn）：効果からフラッシュ効果を直接使う・発揮するとき、代価＋使用コストを払えるかの事前判定
- `chargeEffectFlashUse`（fn）：効果でフラッシュ効果を直接使う・発揮するときの共通入口（G7-3）。
- `answerFlashTax`（fn）：支払い待ちへの答え。null＝受け付けた（呼び出し側は再開スタックを消化する）

## server/src/logic/flip.ts

- `findFieldZone`（fn）
- `runSeparateAndFinish`（fn）：§3 手順3 の残り（分離の選択待ちが立ったら、手順4〜6 を再開フレームへ積んで止める）
- `previewFlip`（fn）：裏返した後の Lv・BP・消滅するかの予告。Lvコストの増減と、付いたままのブレイヴも数えるため、盤面の写しで裏返して求める
- `flipCard`（fn）：場の転醒前カード inst を裏返す（docs/design/TENSEI.md §3 の2〜6。コア移動は呼び出し側）。
- `flipVanishNote`（fn）：裏返す効果はコアを動かせない（Q1283・Q24282）ので、乗っているコアが足りない候補は裏返すと消滅する。
- `vanishNoteOf`（fn）

## server/src/logic/flipBrave.ts

- `beginFlipToBrave`（fn）：裏面がブレイヴのカードを裏返す入口（flipCard から呼ばれる）
- `previewFlipToBrave`（fn）：転醒選択画面の予告（previewFlip から呼ばれる）。合体可能ならコア不足でも消滅予告にしない
- `ownSpiritOrReserveCoreSources`（fn）：スピリット状態で転醒するときに置けるコア1個の取り元（自分のスピリット／リザーブのみ。ネクサス・アルティメットは不可）
- `beginMagicFlipToBrave`（fn）：使用中のマジックを裏のブレイヴへ裏返す入口（docs/design/TENSEI_LATTER.md §2・BS54-TX04）
- `previewMagicFlipToBrave`（fn）

## server/src/logic/flipMagicToSpirit.ts

- `beginMagicFlipToSpirit`（fn）
- `previewMagicFlipToSpirit`（fn）

## server/src/logic/forcedBlock.ts

- `resolveForcedBlock`（fn）

## server/src/logic/gainedTriggers.ts

- `gainedTrashTriggers`（fn）：gainId：得させている継続効果の id。後回しにした誘発の Lv の見直しは、このカードが持つこの効果で行う

## server/src/logic/gameRestart.ts

- `restartGame`（fn）：除外ゾーン（excludedCards）とライフのコアは動かさない。

## server/src/logic/grandwalker/cores.ts

- `takeCoresFromGrandwalker`（fn）：創界神ネクサスからコアを減らす唯一の入口。[ソウルコア]はボイドに置けないので to:"void" では数えない（Q22727）
- `leaveGrandwalkerToTrash`（fn）：創界神ネクサスが破壊などでフィールドを離れてトラッシュへ置かれる共通処理（docs/design/GRANDWALKER.md 62・69行：通常コアはボイドへ、[ソウルコア]はリ…
- `destroyOneGrandwalker`（fn）：創界神ネクサス1つを破壊する共通の入口（destroyGrandwalkerTargets と nexusDestroyGrandwalkerGrant で共用）
- `grandwalkerReviveDecideInternalHandler`（const）
- `destroyGrandwalkerTargets`（fn）：選んだ創界神ネクサスを破壊する共通の後始末（形①の残す選択の後・形②の選択の後・destroy{all,alsoGrandwalker} で同じものを通す）
- `grandwalkerDestroyCandidates`（fn）：destroyGrandwalker 形②の候補（filter に合い、この効果の対象に取れる創界神ネクサス）。

## server/src/logic/grandwalker/oracle.ts

- `addGrandwalkerCores`（fn）：創界神ネクサスの上のコアを増やす所は、《神託》でもほかの効果でも必ずここを通す。実際に増えた数を返す。
- `oracleArrivalItems`（fn）：同時に出た arrived をまとめて渡す。何体いても創界神ネクサス1つにつき1個（Q615・Q627）。
- `oracleMagicUseItems`（fn）：FW1-16（BS48-X10）：マジックを使用したときの《神託》。カード種別が magic のものだけを数える（【アクセル】や再発揮は入らない。Q22976）
- `oracleSelfDeployItems`（fn）：創界神ネクサス自身の「配置時／裏返ったとき」のデッキ3枚《神託》だけを集める（転醒で裏返った創界神ネクサスは他神の arrival《神託》を誘発しない。Q1294・Q8279）
- `oracleDeployItems`（fn）：ネクサスを配置したとき：配置した創界神ネクサス自身の「3枚」と、〔ネクサス〕を条件に持つほかの創界神ネクサスの分
- `collectOracle`（fn）：fireFieldEventTriggers を通さない列（召喚・配置）へ積む形
- `isOwnOracleTarget`（fn）：G47-11（BS47-052 フーリンX・Q7610）：自分の創界神ネクサスのいずれかの《神託》対象条件にこの個体が合うか

## server/src/logic/grandwalker/payCandidates.ts

- `grandwalkerSkillCandidates`（fn）：発揮できる【神技】が1つ以上ある（BS44-CP01・Q7301〜Q7304）
- `grandwalkerDomainCandidates`（fn）：発揮できる【神域】がある（FP18-1）

## server/src/logic/grandwalker/refresh.ts

- `refreshGrandwalkersHandler`（const）

## server/src/logic/grandwalker/refreshEvents.ts

- `isGrandwalkerInst`（fn）
- `isNonTenshinGrandwalker`（fn）：【転神】していない創界神ネクサス（スピリットとして扱われていない）は「このスピリットが回復したとき」などを起こさない
- `fireGrandwalkerRefreshed`（fn）

## server/src/logic/grandwalker/skill.ts

- `usableGrandwalkerDomains`（fn）
- `pruneSkillActionForTreatedCount`（fn）：「コアN個をボイドに置いたものとして」（treatedCount=N）で発揮できる形へ【神技】の action を絞る。
- `usableGrandwalkerSkills`（fn）
- `withSkillActivated`（fn）：【神技】の効果と派生効果を解決し終えてから、発揮したことを知らせる。【神技】でない支払い（【転神】等）は then をそのまま返す

## server/src/logic/grandwalkerDestroyedSummon.ts

- `notifyOwnGrandwalkerDestroyed`（fn）：自分の創界神ネクサスが破壊されたとき、裏向きで手元にある ownGrandwalkerDestroyed を列に並べて解決する

## server/src/logic/grandwalkerSkillOpenSummon.ts

- `tryGrandwalkerSkillOpenSummon`（fn）：moveRevealed から呼ばれる入口。公開ゾーンに【神技】同時召喚（withSkillSummon）の対象が1枚以上あるときだけ引き取る
- `grandwalkerSkillOpenSummonHandler`（const）

## server/src/logic/hadou.ts

- `opponentBattlerAttackedHadouItems`（fn）
- `ownLifeLostByOpponentHadouItems`（fn）
- `ownSpiritDestroyedOrVanishedByOpponentHadouItems`（fn）
- `opponentSummonEffectResolvedHadouItems`（fn）
- `resolveHadouMagicAsk`（fn）
- `useHadouMagic`（fn）

## server/src/logic/handAbility.ts

- `doUseHandAbility`（fn）
- `executeHandDiscardSelf`（fn）：手札から自身を破棄して発揮する効果の実行（税・回数記録・破棄・通知・解決）。

## server/src/logic/handAbilityGate.ts

- `validateUseHandAbility`（fn）：手札から使う効果（kind:"handActivated"）の検証。タイミング判定は shared/magicTiming.ts の handAbilityTimingError …

## server/src/logic/handBurstEffect.ts

- `resolveMagicBurstEffect`（fn）：マジックカードのバースト効果を発揮する共通本体（handBurstEffectGrant・BS36-043 allowBurstInsteadOfFlash 共用）。
- `fireMagicBurstEffect`（fn）：上のうち、カードを動かさない部分（CB01-008 は原因のマジックがどこにあっても発揮する）
- `doUseHandBurstEffect`（fn）：発動でも使用でもないので、効果税（on:"burst"）・usedMagicCardIds・【光芒】の回収・ownBurstActivated は通らない。

## server/src/logic/handDiscardSelf.ts

- `HandDiscardSourceMeta`（型）
- `matchesOwnHandEffectSources`（fn）：自分の指定発生源（WBSスピリット／創界神ラクシュミー 等）の効果か判定する（F5253-34・F5253-35 共用）
- `handDiscardedOrToTegamotoItems`（fn）：F5253-34：手札から破棄または手元行きしたカード自身の誘発項目を集める
- `onHandDiscardedOrToTegamotoInternalHandler`（const）
- `notifyHandPlacedToTegamotoByEffect`（fn）：効果によって手札から直接手元に置かれたときの F5253-34 誘発入口（破棄の置き換えでは notifyHandDiscardedByEffect 側で拾うため呼ばない）
- `CommitDiscardedHandOptions`（型）
- `commitDiscardedHandCards`（fn）：手札から破棄されるカードの配置（F5253-35 の手元置き換え込み）と通知・破棄時召喚を一本化する。
- `offerHandDiscardSelfToTegamotoHandler`（const）

## server/src/logic/handDiscardedAction.ts

- `handDiscardedOpponentEffectItems`（fn）
- `onHandDiscardedByOpponentEffectInternalHandler`（const）

## server/src/logic/handFreeSummon.ts

- `effectPayLabel`（fn）
- `handSummonMinMaintain`（fn）
- `canPayHandSummon`（fn）
- `coresGainedFromVoidHandItems`（fn）：相手の効果（または own:true なら自分の効果・《神託》）でボイドからコアが増えたとき、手札の「召喚できる」すべて（Q5531・Q5537・Q27214・G46-8）
- `awakenVanishHandItems`（fn）：【覚醒】で自分のスピリットが消滅したとき、手札の「コストを支払わずに召喚できる」すべて（Q5512）
- `LeftFieldHandCause`（型）：自分のスピリットがフィールドを離れたこと（破壊／相手の効果で手札・デッキに戻る）で、
- `matchesLeftFieldHandCard`（fn）
- `returnByOpponentHandItems`（fn）：相手の効果で手札・デッキ・手元・除外へ離れるとき、手札の「コストを支払わずに召喚できる」
- `selfReturnedToHandFreeSummonAction`（fn）：Q8489（BS54-010）：場から相手の効果で手札に戻ったカード自身を手札から召喚する候補を返す（移動後に呼ぶ）
- `presentMagicUsedHandCards`（fn）：マジック本体の効果解決後・派生効果の解決前に手札の該当カードを提示する（Q5582・Q19638）
- `magicUsedHandItems`（fn）：自分のマジック使用の効果発揮後に手札から召喚できるカードすべて（Q5581・Q5582・Q19638）。
- `tryFreeSummonOnHandDiscard`（fn）：手札のカード自身が持つ「〜の効果で手札から破棄されるとき/破棄されたとき、〜召喚できる」。
- `lifeReducedHandItems`（fn）：自分のライフが減ったとき（ownLifeLost の列）、手札／トラッシュの「召喚できる」すべて。同名が複数あれば1枚ずつ（BSC24-003-1）。
- `bounceableOppSpiritsForHandCard`（fn）
- `handSummonBeforeMet`（fn）：転醒編の手札誘発召喚（handSummonBefore.ts）の条件が今も成り立つか。戻す処理そのものは applyZoneCandidate が行う
- `applyHandFreeSummon`（fn）：確認を出したあとに手札/トラッシュから失われていた場合やコストのアタッカーが場を離れていた場合は何もしない。
- `continueZoneFreeSummonCandidates`（fn）：候補列の先頭から提示・召喚を続ける。別の選択待ちが立っていたら、その解決後に続ける
- `resumeHandFreeSummonAfterReturn`（fn）：アタッカーを手札に戻し終わったあとの続き（attackEndedZoneFreeSummonInternal の afterReturn）。
- `declineHandFreeSummon`（fn）
- `resolveAttackEndedZoneFreeSummonInternal`（fn）：再開フレーム attackEndedZoneFreeSummonInternal の解決（actions/destroy.ts のハンドラから呼ぶ）
- `tryAttackEndedZoneFreeSummon`（fn）：自分のスピリットのアタック終了時（生存しているアタッカー）、手札/トラッシュの「アタック終了時〜召喚する」を確認する（BS34-XX02-1）
- `isFreeSummonByNameUsed`（fn）
- `markFreeSummonByNameUsed`（fn）
- `ownSummonedHandItems`（fn）：自分の召喚をきっかけにした、手札/トラッシュの「召喚できる」すべて（1枚ずつ列に並ぶ。Q19150・Q11953・Q11959）。
- `ownKourinStackedHandItems`（fn）：自分のスピリットが《煌臨》したとき、手札/トラッシュ/手元の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。BS41-060・Q6593・BSC32-006）。
- `ownBraveSummonedHandKourinItems`（fn）：相手がブレイヴを召喚したとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。BS41-XX01・Q6643〜Q6647）。
- `resolveHandKourin`（fn）
- `resolveHandKourinHandler`（const）
- `ownAccelResolvedHandKourinItems`（fn）：自分の【アクセル】の効果発揮後、手札の「自分のスピリットに《煌臨》で重ねられる」すべて（BS43-019-2）。
- `ownSpiritAttackedHandKourinItems`（fn）：絞り込みに合う自分のスピリットがアタックしたとき、手札の「そのスピリットに《煌臨》で重ねられる」すべて（BS43-033-2）。
- `fireOwnSpiritReducedLife`（fn）：自分のスピリットが相手のライフを減らしたとき。アタック・効果のどの経路もここを通す（場の誘発と手札の《煌臨》を同じ列に並べる）
- `ownSpiritAttackedHandFreeSummonItems`（fn）：指定名の自分のスピリットがアタックしたとき、手札/手元の「コストを支払わずに召喚できる」すべて（BS43-RVX05-1）。
- `canUseMainStepStartFreeMagic`（fn）：『自分のメインステップ開始時』にトラッシュのコアすべてをリザーブに置いて無償使用できるか（BS46-RV009〜RV012。F46-7）
- `mainStepStartFreeMagicItems`（fn）：ターンプレイヤーの手札から、『自分のメインステップ開始時』に無償使用できるマジックを集める（BS46-RV009〜RV012。F46-7）
- `resolveMainStepStartFreeMagicAsk`（fn）：『自分のメインステップ開始時』の手札無償使用マジック1枚分の確認（対話は任意確認、非対話は自動使用）
- `useMainStepStartFreeMagic`（fn）：『自分のメインステップ開始時』にトラッシュのコアすべて（ソウルコア含む）をリザーブに置き、コストを支払わずに使用する
- `resolveMainStepStartFreeMagicHandler`（const）
- `uTriggerGuardedHandItems`（fn）：自分のUトリガーがガードされたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
- `presentBurstActivatedHandCards`（fn）：バースト本体の効果解決後・派生効果の解決前に手札の該当カードを提示する（F3435-7・Q19638）
- `ownBurstActivatedHandItems`（fn）：自分のバースト発動後（効果解決終了後。BS38-030・Q6129・BSC34-018・Q19638）、手札の「召喚できる」すべて（1枚ずつ列に並ぶ）。
- `keywordActivatedHandItems`（fn）：自分のスピリットが指定キーワード（【オンステージ】等）を発揮したとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。Q20942）
- `deckMillHandItems`（fn）：自分の「相手へのデッキ破棄効果」で相手のデッキが破棄されたとき、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ。Q18344）。
- `TRASH_SUMMON_OPTION`（const）
- `notifyOwnFieldMagicPlaced`（fn）：F31-13：自分のフィールドにタイプ（【歌】等）を持つマジックが置かれたとき、
- `resolveHandFreeSummon`（fn）：破壊・召喚などで誘発した効果の列に並んだ「〜のとき召喚できる」1枚分。

## server/src/logic/handFreeSummonTrashCost.ts

- `payReturnOwnTrashToDeckBottom`（fn）
- `resumeReturnOwnTrashToDeckBottom`（fn）
- `payReturnOpponentSpiritToDeckBottom`（fn）

## server/src/logic/handGate.ts

- `handGainCapFor`（fn）
- `handGainCapRemaining`（fn）
- `recordEffectHandGain`（fn）
- `handGainDenial`（fn）：手札にカードを加えてよいか。止めるなら理由、よいなら null。
- `moveCardsHandGainBlocked`（fn）：moveCards のコスト支払い可否用：手札増加禁止・デッキ上限の判定を1か所へ寄せる

## server/src/logic/handSummonOnNexusDeploy.ts

- `opponentDeployTriggerNexusBeforeItems`（fn）：F55B-6（BS55-052・Q8671）：相手が『このネクサスの配置時』効果を持つネクサスを配置したとき、その配置時効果より先に解決する手札召喚
- `nexusDeployedHandItems`（fn）：ネクサス1つの配置に反応する、両方のプレイヤーの手札の項目（持ち主の「自分のネクサスが〜」と、相手の「相手がネクサスを〜」）

## server/src/logic/handSwap.ts

- `SwapFromZone`（型）：入れ替えで場に出たカードの取り元（手札・トラッシュ・手元・オープン・煌臨元）。
- `swapCardWithFieldSpirit`（fn）：場のスピリット target の cardId を incomingCardId へ差し替え、元のカードと煌臨元カードを oldDest（取り元と同じ置き場）へ移す。
- `ownSpiritSwappedInHandItems`（fn）：自分のスピリットが入れ替わって場に出たとき、手札/トラッシュ/手元の「召喚/配置できる」すべて（CB07-051・FCB07-12・CB06-074）
- `doHandSwapWithField`（fn）
- `handSwapWithFieldInternalHandler`（const）
- `SwapWithHandResult`（型）：場のスピリットから始める入れ替え（kind:"swapWithHand"・F31-1）。
- `SwapWithHandResolver`（型）
- `doSwapWithHand`（fn）
- `swapWithHandInternalHandler`（const）
- `swapSelfWithZoneHandler`（const）
- `swapSelfWithZoneInternalHandler`（const）

## server/src/logic/handUseDenials.ts

- `computeHandUseDenials`（fn）

## server/src/logic/ifCond.ts

- `ifCondMet`（fn）：if の条件判定。ifHandler と、AI の「払って発揮するか」の判断（server/src/ai/legalMoves.ts）が共用する

## server/src/logic/kagemusha.ts

- `RedirectEffect`（型）
- `FieldRedirectOffer`（型）
- `KourinOriginRedirectOffer`（型）
- `TENMA_ONLY_SELF_LABEL`（const）
- `TENMA_OPP_TO_SELF_LABEL`（const）
- `kagemushaEffectOf`（fn）：カードが持つ手札の【影武者】/【真・影武者】/【天魔・影武者】（to:"summoned", summonFrom:"hand"）エントリを返す
- `kagemushaLabelOf`（fn）：画面・ログに出す効果名（【真・影武者】・【天魔・影武者】は【影武者】として扱わない。Q12128・Q17274）
- `kourinOriginRedirectCandidates`（fn）：場の【煌空蝉】（to:"summoned", summonFrom:"kourinOrigin"）で召喚できる煌臨元カード候補を収集する（BS43_PARTS.md §7.3）
- `kagemushaHandCandidates`（fn）：手札から今【影武者】として提示・召喚できるカードの cardId 一覧（重複は枚数ぶん返す。すでに提示済みの excludeCardIds は枚数ぶん除く）
- `tenmaKagemushaHandCandidates`（fn）：【天魔・影武者】（orOpponentIsSelf: true）だけを手札から集める。
- `askRedirectOrKagemusha`（fn）：場の付け替えと手札の【影武者】・場の【煌空蝉】を1回の確認にまとめて並べる（TARGET_REDIRECT.md §1：1つの指定で付け替えは1回）。
- `canTurnOpponentToSelf`（fn）：【天魔・影武者】の②（「相手」を「自分」に変更）が使えるかの判定（docs/design/TENMA_KAGEMUSHA.md）。
- `resolveKagemushaChoice`（fn）：choice.ts から呼ばれる pending.kagemusha の応答処理
- `kourinOriginRedirectSummonInternalHandler`（const）
- `runKagemushaStep`（fn）：再開スタック（drainResumeStack）から呼ばれる：提示した【影武者】または【煌空蝉】を召喚し、最後に元の効果へ再入する
- `startKagemushaPresented`（fn）：コア除去の指定し直し（coreRemoveRedirect.ts）の確認で【影武者】／【煌空蝉】が選ばれたときの入口。
- `startKourinOriginRedirect`（fn）

## server/src/logic/kaihouCoreSummon.ts

- `KaihouPlacedDest`（型）
- `notifyKaihouCoresPlaced`（fn）：創界神ネクサスからコアが移動した直後に呼ぶ。
- `voidKaihouPlacedCoresInternalHandler`（const）

## server/src/logic/keywords/accel.ts

- `takeAccelGrants`（fn）：手札の【アクセル】を1枚使ったときの、付与の消費。「1枚を無償で使い、その効果をもう1度」は同じ1枚の話なので、
- `repeatAccelAfter`（fn）：【アクセル】の解決の直後に、もう1度発揮するかの確認へ進む（解決が選択待ちなら、そのあとに回す）

## server/src/logic/keywords/accelUse.ts

- `AccelUseFrom`（型）
- `AccelUseMode`（型）
- `HandActivatedDef`（型）
- `AccelUseInput`（型）
- `openAccelEntries`（fn）：タイミング不問で発揮・使用できる【アクセル】節を探す（BS38-XX02 Q6162・BS42-061 Q6762）。
- `findOpenAccelEntry`（fn）
- `usableAccelEntries`（fn）：効果から使う・発揮する側の候補はこちら。フラッシュ効果を使えない間はフラッシュの【アクセル】を外す
- `findUsableAccelEntry`（fn）
- `stripTegamotoForAccel`（fn）：カードを移動させずに【アクセル】本体だけを実行するため、redirectUsedMagic(to:"tegamoto") を差し替える。
- `resolveAccelBody`（fn）：無効化チェックを通過した（または不要な）【アクセル】本文の解決と後始末。
- `runAccelUse`（fn）
- `useAccelViable`（fn）：pay のコストとして useAccel が成立するか（BS42-X05-2）

## server/src/logic/keywords/aikatsuOnstage.ts

- `wrapAikatsuOnstagePick`（fn）：【アイカツオンステージ】のエントリの action のうち、手札から手元に置く moveCards の pick を書き換える。

## server/src/logic/keywords/awaken.ts

- `validateAwaken`（fn）

## server/src/logic/keywords/beforeOnKourinOpen.ts

- `runBeforeOnKourinOpen`（fn）：resolveKourinTriggers の入口から呼ばれる。割り込み候補があれば解決列を積んで true を返す

## server/src/logic/keywords/bofu.ts

- `hasBofuOnBlock`（fn）：持ち主のフィールドに bofuOnBlock（BS07大風車の丘Lv2）が有効な発生源があるか。
- `hasBofuChooserSelf`（fn）：持ち主のフィールドに bofuChooserSelf（BS07ワールウィンド）が有効な発生源があるか。

## server/src/logic/keywords/bunsan.ts

- `BunsanBest`（型）
- `bunsanValue`（fn）：いまのバトルで pid 側の参加者が持つ【分散】の最大値と、その値を出したエントリ。バトルが無ければ 0。
- `applyBunsan`（fn）：マジックのエントリの action に【分散】を掛ける。書き換えたコピーを返す（書き換えが無ければ元の action をそのまま返す）。

## server/src/logic/keywords/bunshin.ts

- `BUNSHIN_CARD_ID`（const）
- `leavesNothingBehind`（fn）：場を離れたとき手札・デッキ・トラッシュのどこにも自分自身を残さない個体（トークン。分身は元のカードを別に残す）
- `separateStackedBunshin`（fn）：上に重ねた分身を疲労状態で分離する。コアはQ4775「はい、その通りです。」：リザーブと自分のフィールド
- `destroyedBunshinGoesToHand`（fn）：globalConstraint "ownDestroyedBunshinToHand"。発生源は破壊された分身の持ち主のフィールドにあり、

## server/src/logic/keywords/burst.ts

- `BURST_MAGIC_FREE_MAIN_LABEL`（const）：burstMagicFreeEffect（BS16-070）の選択肢ラベル。actions/control.tsのburstMagicFreeOrThenPayHandlerと
- `BURST_MAGIC_FREE_FLASH_LABEL`（const）
- `tryBurstReturnOnSelfDiscard`（fn）：バーストのセット共通処理（docs/design/BURST.md）。既にセット済みなら旧カードを先にトラッシュへ送る。
- `placeBurst`（fn）
- `announceBurstActivation`（fn）：発動した時点でバーストは公開される。効果の解決（対象選択を含む）より前に相手へ見せる
- `removeBurstEffectSuppression`（fn）
- `continueBurstActivation`（fn）
- `finishBurstActivation`（fn）：発揮し終えたバーストの行き先（docs/design/BURST.md）。summon{from:"burst"} はアクション自身が場へ出すので
- `burstThenPayFlashHandler`（const）
- `burstEffectBlocked`（fn）：noBurstEffectForPid・oncePerTurnAll(countsBurst:true)・globalConstraint "noBurstEffect"：効果の解…
- `fireOwnBurstActivated`（fn）：バーストの解決がすべて終わった後（ownBurstActivated）。**発動開始時点で場にいた発生源にだけ発火させる**
- `markSummonEffectResolved`（fn）：召喚時効果を発揮した印（効果を解決した・確認で「発動する」を押した）。入れ子のどの段でも、その発生源の分に付ける
- `finishSummonEffect`（fn）：召喚時効果を解決しきった地点で呼ぶ（選択を挟んだときは handleAction の事後フック）。
- `fireEventBursts`（fn）：kind:"burst" の走査本体（docs/design/BURST.md）。fireFieldEventTriggers の末尾から呼ぶほか、
- `eventBurstsFrame`（fn）：バーストの確認を後回しにするフレーム。条件を満たした時点でセットされていたカードを控える
- `burstCardIgnoresEffects`（fn）：セットしているバーストカード自身が「効果を受けない」耐性を持つか（shared/rules/level.ts の isBurstSetImmune へ一本化。BS43-071 Q7…
- `burstActivationBlocked`（fn）：「バーストを発動できない」を1か所にまとめた判定（BURST.md §2。Q7012・Q7015・Q7167〜Q7172）。true＝発動できない（セットされたまま残る）
- `burstActivationBlockedFor`（fn）：条件無視発動（activateBurstIgnoringCondition）のセット中バーストが、払う前に成立判定で見る「発動できない」一式。
- `confirmBurstActivation`（fn）：バースト発動の確認を出す（対話モード）。確認の答えが返るまで中断する
- `fireBurstOnEvent`（fn）
- `fireOpponentAttackStepStartBurst`（fn）：F1012-34（CB12-X01・Q14088）：相手のアタックステップ開始時、開始時効果を1つも解決しないうちに
- `uHandColors`（fn）：【Uハンド】（BS28）を持つ自分のアルティメットが場にいる色。levels が有効なエントリだけ読む
- `fireUHandOnEvent`（fn）：【Uハンド】・裏向き手元・トラッシュのバーストを1枚発動する（先頭の候補だけ）。確認で断られた・無効化された場合は
- `fireBurstsForCheck`（fn）：1つの出来事に対するバースト判定（セット済み＋手札＋裏向き手元＋トラッシュ）。複数あるときは、
- `declareDiscardedBurst`（fn）：破棄されたバーストの宣言（BS28。カード自身の経路と BS28-040 の経路で共用）。
- `fireDiscardedBurstCheck`（fn）：セットしているバーストが相手によって破棄された時点の、カード自身の経路の検査（drawDiscard の discardBurstOf から呼ぶ）。
- `canDeclareHandIgnoredBurst`（fn）：条件無視で手札のバーストを宣言できるか（発動禁止・費用不足・使用限定で弾かれるカードは候補から外す）
- `declareHandIgnoredBurst`（fn）：条件を無視して手札のバーストを1枚宣言する（BS38-X06【ソウルドライブ】・Q19472〜Q19474）。
- `declareBurst`（fn）：発動の宣言を確定する：発動の支払いと告知をして、適用を待つ列に積む。効果はここでは解決しない
- `applyDeclaredBursts`（fn）：宣言したバーストの効果を適用する。条件を満たした効果とそれに伴う解決を最後まで処理し、以降に解決する効果が無くなってから
- `activateBurstCard`（fn）：オープンしたバーストのカードを、バーストとして発動させる（reveal の dest:"activateBurst"。BS16-X01）。
- `burstConditionMet`（fn）：kind:"burst" の condition 判定（docs/design/BURST.md）。未指定なら常に満たす

## server/src/logic/keywords/burstImmediate.ts

- `offerImmediateBurst`（fn）

## server/src/logic/keywords/burstMagicEffect.ts

- `announceBurstMagicEffect`（fn）

## server/src/logic/keywords/burstTrashOnAttack.ts

- `offerTrashBurstOnOpponentAttack`（fn）：防御側のトラッシュにある条件一致バーストを確認・宣言する。

## server/src/logic/keywords/change.ts

- `ChangeUseMode`（型）
- `ChangeUseInput`（型）
- `runChangeUse`（fn）
- `continueChangeUse`（fn）：【チェンジ】の本文解決と入れ替え。最初の使用と、無効化を断った後の再開（magic/negate.ts）の両方から呼ぶ
- `changeFreeCandidates`（fn）：コストを支払わずに（または fixedCost を支払って）使用できる【チェンジ】の位置（手札・オープンしたカード・煌臨元カードの中）

## server/src/logic/keywords/chimei.ts

- `chimeiBase`（fn）：カードに書かれた【地鳴：N】の N（持たなければ 0）
- `chimeiBonus`（fn）：【地鳴：N】の N に足す枚数（kind:"chimeiBonus"）

## server/src/logic/keywords/dokuba.ts

- `keywordCountBonus`（fn）

## server/src/logic/keywords/funsai.ts

- `funsaiBonusTotal`（fn）：持ち主フィールドの funsaiBonus（崩壊する戦線／デモリッシュ）合計：【粉砕】の破棄枚数に加算する。
- `millCapBonusFor`（fn）：持ち主フィールドの millCapBonus（BS06マキシマムブレイク）合計：mill.countMax の上限値に加算する。
- `hasFunsaiOnBlock`（fn）：持ち主フィールドに funsaiOnBlock（士気高き大本営）が有効な発生源があるか
- `resolveFunsai`（fn）：【粉砕】の解決：spirit が現在レベルで粉砕を持つなら、相手のデッキを

## server/src/logic/keywords/fushi.ts

- `fushiCandidates`（fn）
- `fushiSummonOrConfirm`（fn）：【不死】の確認で「召喚する」が選ばれたときの後処理。**コストはここで支払う**
- `applyFushiSummon`（fn）

## server/src/logic/keywords/fuuinGate.ts

- `fuuinDenial`（fn）：このプレイヤーが《封印》できない理由。できるなら null。
- `applyFuuin`（fn）：[ソウルコア]をライフへ移し、元の個体の消滅を通し、「《封印》したとき」を起こす。
- `applyNazoFuuin`（fn）：【謎封印】（SD47-002）：自分のリザーブの[ソウルコア]と自分のライフのコア1個を入れ替える。

## server/src/logic/keywords/godatsu.ts

- `hasGodatsuAllowAccel`（fn）：自分の場に有効な godatsuAllowAccel（BS39-065 Lv2）があるか。
- `stripMoveFromTrash`（fn）：Q6304・BS39-065：強奪やフィールドマジックの効果発揮ではカードを移動させない。
- `CastChoice`（型）
- `collectCastChoices`（fn）

## server/src/logic/keywords/ikkidachi.ts

- `hasIkkidachiChooserSelf`（fn）

## server/src/logic/keywords/jugeki.ts

- `hasJugekiOnBlockReplace`（fn）：持ち主のスピリットの【呪撃】が『ブロック時』へ差し替えられているか（BS06カウンターカース）。
- `applyJugekiCoreToVoid`（fn）：魔影街Lv1（kind:"jugekiCoreToVoid"）：アタッカー側のフィールドに発生源がある間、

## server/src/logic/keywords/kansou.ts

- `HandSwapOnEventEffect`（型）
- `HandSwapOnEventType`（型）
- `handSwapKeywordLimit`（fn）
- `handSwapKeywordUsed`（fn）
- `handSwapKeywordRemaining`（fn）
- `handSwapOnEventItems`（fn）：宣言した自分のスピリットと入れ替えられる手札のカードを、同時発揮の1項目にまとめて返す。
- `runKansouHandSwapWithField`（fn）
- `resolveHandSwapOnEvent`（fn）
- `resolveHandSwapOnEventHandler`（const）
- `resolveKansouBeforeReturnHandler`（const）
- `completeHandSwapOnEventHandler`（const）
- `setKeywordTurnLimitHandler`（const）

## server/src/logic/keywords/keywordRepeat.ts

- `isRepeatableKeyword`（fn）：もう1度の対象になるキーワード。ほかのラベル付きキーワードは解決の包み方（召喚したか等）が
- `keywordEntries`（fn）：inst（合体中のブレイヴを含む）が今のLvで持つ、そのキーワードのラベル付きエントリ。
- `wrapKeywordAction`（fn）：キーワードの解決を「もう1度」の判定で包む。通常の誘発・fireEffect のどちらから発揮しても通す。
- `fireKeyword`（fn）：inst のキーワードを発揮する。confirm は「オープンできる」の確認をここで出すか

## server/src/logic/keywords/keywordResolved.ts

- `isResolvedKeyword`（fn）：解決完了の出来事を起こすキーワード。ほかのラベル付きキーワードは解決の包み方
- `wrapKeywordResolved`（fn）：キーワードの解決を出来事の判定で包む。通常の誘発・付与誘発のどちらから発揮しても通す
- `withKeywordResolvedRecord`（fn）：内側の action の複製に記録の参照を付ける。カードデータの action をそのまま触ると

## server/src/logic/keywords/keywordReveal.ts

- `keywordRevealCount`（fn）：C：そのキーワードの revealOpen の枚数。mode: "set"（「N枚にする」）があれば
- `keywordRevealRestMod`（fn）：E：そのキーワードの「残りを破棄」の置き換え。複数あっても最初に見つかった1つだけ効く
- `keywordSummonRefreshed`（fn）：H：そのキーワードの召喚の exhausted を打ち消して回復状態で召喚するか
- `ownEffectSummonRefreshed`（fn）：F13（BSC28-X05-2）：自分の効果で指定種別のカードを召喚するとき、回復状態で召喚するか
- `summonExhaustedAfterMods`（fn）：moveCards の召喚で実際に疲労状態にするか。summonedBy がキーワード名のときだけ H を読む

## server/src/logic/keywords/keywordSummonPayRewrite.ts

- `askKeywordSummonPayRewrite`（fn）：書き換えを聞くべき場面なら確認を出して true（呼び出し側は解決を止める）。
- `shinkaPayRewrite`（fn）：手札からの【進化】/【超進化】無償召喚を書き換える対象なら { key, rewritten } を返す（CB07-048）

## server/src/logic/keywords/keywordSummonReport.ts

- `KeywordThenRepeat`（型）
- `KeywordWrapReport`（型）
- `beginKeywordWrap`（fn）
- `endKeywordWrap`（fn）
- `noteKeywordSummoned`（fn）：そのキーワードの召喚が実際に起きた（召喚した個体が出た）ことの報告。
- `noteKeywordThenRepeat`（fn）：残りを手札に加えたことで「もう1度」が決まったことの報告（keywordRevealRest thenRepeat）

## server/src/logic/keywords/kidoTargetAll.ts

- `applyKidoTargetAll`（fn）：バースト効果の action を書き換えたコピーを返す（元のカードデータは変更しない）

## server/src/logic/keywords/kobo.ts

- `hasKeywordAtLevel`（fn）：静的キーワード（レベル判定つき）‖ 一時付与 ‖ 継続付与のいずれかで keyword を持つか。
- `hasKoboOnBlock`（fn）：士気高き大本営の光芒版（BS03星降る巡礼地Lv2）：持ち主のスピリットの【光芒】を
- `resolveKoboOnBattleEnd`（fn）：【光芒】: バトル終了時、アタッカーがレベル有効で光芒を持つなら、

## server/src/logic/keywords/kourin.ts

- `takeKourinOrigins`（fn）：個体の煌臨元カードを取り出して欄を消す（場を離れるときの共通入口。Q1040）
- `moveKourinOriginsTo`（fn）：煌臨元カードを本体と同じ行き先（トラッシュ・手札・手元・除外）へ移す（Q1040）
- `returnCardsToDeckWithOrder`（fn）：スピリット本体と煌臨元カードをまとめてデッキの上／下へ戻す。
- `doKourin`（fn）
- `offerKourinStepStart`（fn）：ステップ開始時の《煌臨》（BS43-010。window.timing:"stepStart"）の提示。
- `doKourinByMode`（fn）：その回の重ね方（mode）を引数で受け取る《煌臨》の入口。手札から押す《煌臨》も
- `MoveKourinOriginParams`（型）：煌臨元カードを動かす器（N1）の解決。pay の cost・reviveOnDestroy.cost・通常の効果で共有する。
- `kourinOriginMoveCandidates`（fn）
- `applyMoveKourinOrigin`（fn）

## server/src/logic/keywords/kourinAdd.ts

- `addFieldCardAsKourinOrigin`（fn）：場のスピリット／ネクサスを煌臨元カードとして別のスピリットの下へ移す共通手順（KOURIN.md §7.1）。
- `kourinAddHostCandidates`（fn）
- `stampMoveKourinOriginKeyword`（fn）：誘発のキーワード（【大煌海】など）を内側の moveKourinOrigin（追加側）へ載せる
- `moveKourinOriginAddPayable`（fn）：pay の cost として足す形（BS43-008「手札のカードを煌臨元として追加することで」）が
- `isMoveKourinOriginAdd`（fn）
- `runMoveKourinOriginAdd`（fn）

## server/src/logic/keywords/kourinByEffect.ts

- `KourinByEffectCandidate`（型）
- `kourinByEffectCandidates`（fn）：効果による《煌臨》で重ねられるカード候補（重ね先の組が1通り以上あるものだけ）を集める。
- `kourinByEffectViable`（fn）：1通り以上《煌臨》できる組があるか（viableOnly・任意誘発の確認前判定で使う）

## server/src/logic/keywords/kourinHandStack.ts

- `ownKourinStackedHandStackItems`（fn）
- `stackFromHandOnOwnKourinInternalHandler`（const）

## server/src/logic/keywords/kourinLeaveSummon.ts

- `KourinLeaveItem`（型）
- `runKourinLeaveSummon`（fn）：場を離れることが確定した個体一覧について、カードを動かす直前の煌臨元カード召喚を1体ずつ処理する。

## server/src/logic/keywords/kourinOriginEffect.ts

- `KourinOriginCountAsEffect`（型）
- `KourinOriginDiscardedEffect`（型）
- `findKourinOriginCountAsEffect`（fn）：破棄される前に「N枚分として扱う」効果（BS40-XX01-1）を探す。コストとしての破棄は対象外（BS40_PLAN_blue.md）
- `notifyKourinOriginDiscarded`（fn）：破棄された後に発揮する煌臨元カード自身の効果（BS40-RV004-1・BS41-RV003-1）を派生として積む。コストとしての破棄も含む

## server/src/logic/keywords/kyoshu.ts

- `hasKyoshuOnBlock`（fn）：持ち主のフィールドに kyoshuOnBlock（BS07蹴撃の戦場跡Lv2）が有効な発生源があるか。
- `KyoshuKeyword`（型）
- `kyoshuLimitOf`（fn）：【強襲：N】/【大強襲：N】の上限回数。合体しているブレイヴ側にだけ書かれている場合（BS10バズーカ・アームズ）と、
- `kyoshuUsedOf`（fn）
- `setKyoshuUsed`（fn）
- `kyoshuAlternativePays`（fn）：【強襲】のコストの代替支払い（kind:"kyoshuAlternativePayGrant"）のうち今有効な付与。
- `daikyoshuMillBonusTotal`（fn）：このスピリットの【大強襲】で破棄する枚数への加算（kind:"daikyoshuMillBonus"。BS43-RV031-3）。
- `kyoshuIncludesGrandwalker`（fn）：このスピリットの【強襲】/【大強襲】/【超強襲】で疲労させる対象に自分の創界神ネクサスも含めるか（kind:"kyoshuIncludeGrandwalker"。BS45-061 …

## server/src/logic/keywords/myUnit.ts

- `lineUpCandidates`（fn）：並べられる自分のスピリット（アルティメットと発生源自身は入らない）
- `canLineUp`（fn）

## server/src/logic/keywords/onstage.ts

- `ONSTAGE_SUBSTITUTE_REST`（const）：選択肢ラベル。再開ハンドラと共有する（転召の TENSHO_SUBSTITUTE_* と同じ形）
- `ONSTAGE_SUBSTITUTE_REST_SUBJECT`（const）
- `ONSTAGE_SUBSTITUTE_RETURN`（const）
- `ARMOR_SHINKA_SUBSTITUTE_RETURN`（const）
- `tryOnstageSubstitute`（fn）：【オンステージ】の起動能力の解決入口（doActivateAbility から）。
- `tryArmorShinkaSubstitute`（fn）：【アーマー進化】の「自分のスピリット1体を手札に戻す」を疲労で代える入口（doUseHandAbility から。CB05-056-e3 Q23761）。

## server/src/logic/keywords/openedBy.ts

- `OpenSummonKeyword`（型）：オープン召喚の選択（moveCards from:"revealed"）に、オープンされたカード自身の
- `openSummonKeyword`（fn）
- `OpenedByEntry`（型）
- `OpenedByKeywordEntry`（型）
- `OpenedByKeywordLabelEntry`（型）
- `OpenedBySourceEntry`（型）
- `OpenedByAnyDeckOpenEntry`（型）
- `OpenedBySourceDeckOpenActionEntry`（型）
- `OpenedByGrandwalkerSkillEntry`（型）
- `KeywordRevealContext`（型）：キーワードを発揮した側の材料。ownerPid＝キーワードの持ち主、zonePid＝オープンしたカードの持ち主、
- `openedByEntries`（fn）：オープンしたカードが持つ openedBy のうち、このキーワード・持ち主・チームの条件を満たすもの
- `openedBySourceEntries`（fn）：オープンしたカードが持つ openedBy のうち、発生源のカード名（namesAs を含む）・持ち主の条件を満たすもの（BS38-002・006。Q6095・Q6105）
- `openedByKeywordLabelEntries`（fn）：オープンしたカードが持つ openedBy のうち、キーワード効果名に指定語を含むもの（BS40-005。Q6362）
- `openedByAnyDeckOpenEntries`（fn）：オープンしたカードが持つ openedBy のうち、お互いのどの効果でデッキからオープンされたときでも反応するもの（F-SD2。SD40-004・SD40-X03。Q16887・Q…
- `openedByGrandwalkerSkillEntries`（fn）：自分の指定名創界神ネクサスの【神技】でデッキからオープンされたカード自身の節（G47-4。BS47-030/032）
- `openedBySourceDeckOpenActionEntries`（fn）：FW1-6（BS48-065・BS47-034）：発生源絞り込みでデッキからオープンされたとき、カードを動かさずアクションだけを実行する節
- `OpenerOpenedImmediateEntry`（型）
- `openerOpenedImmediateEntries`（fn）：F5558-17（SD58-011-3。Q17309・Q17310）：オープンした側のスピリット自身が、自分の keyword の
- `resolveOpenedWithLifeCrush`（fn）：F23（BS40-005。Q6362・Q6363）：効果名に指定語を含むキーワード効果でオープンされたカードの
- `keywordRevealCost`（fn）：キーワードの条件（cost・costIn）の判定でだけ使う「扱うコスト」。無ければ undefined（印刷コストで判定する）。
- `friendCostOverridePick`（fn）：F31-4：発生源自身の【フレンド】のコスト条件の差し替え（BSC31-019-2）。
- `KeywordRevealCostModResult`（型）
- `resolveKeywordRevealCostMod`（fn）：N1（BSC28-051-3。Q23629・Q23630）：自分の【フレンド】等でオープンされたカードのコストを、
- `AddOpenedToHandAction`（型）
- `AnyDeckOpenItem`（型）
- `deckOpenSourceFromCtx`（fn）：デッキからオープンされたカードの「手札に加えられる」任意効果（SD40-004・SD40-X03。Q16887・Q16906）と
- `offerAnyDeckOpenToHand`（fn）
- `anyDeckOpenItems`（fn）：オープンしたカードのうち、この節を持ち、いま行き先へ移せるものだけ。addOpenedToHand の items は必ずこれで作る
- `stepAnyDeckOpenToHand`（fn）

## server/src/logic/keywords/openedDirectCombineSummon.ts

- `collectOpenedDirectCombineSlots`（fn）：自分のデッキが効果でオープンされた時点で、場に有効な openedDirectCombineSummon を集める
- `openedDirectCombineSummonStepHandler`（const）

## server/src/logic/keywords/openedExtraToHand.ts

- `collectOpenedExtraToHand`（fn）：自分のスピリットの効果で自分のデッキをオープンした時点で、有効な openedExtraToHand を集める
- `runOpenedExtraToHand`（fn）：残ったカードを動かす直前に、revealedCards.extraToHand を順に処理する。
- `openedExtraToHandPickHandler`（const）

## server/src/logic/keywords/opponentDiscardedBurst.ts

- `stripBurstSelfMove`（fn）

## server/src/logic/keywords/rensa.ts

- `applyRensaSymbolSnapshot`（fn）：Q6267：2段以上の【連鎖】の開始時点の自分の各色・究極シンボル数を控え、配下の if（rensa:true）へ引数で運ぶ。
- `markRensa`（fn）：【連鎖】の節の中のアクションすべてに rensa を付ける。選択待ちで中断しても、再開用の action（{...action}）が印を運ぶ。
- `fireRensaActivated`（fn）：節を解決し終えた直後（選択待ちから再開した後でも sequence の続きとして）呼ばれる

## server/src/logic/keywords/revealedAccel.ts

- `DeclareRevealedAccelAction`（型）
- `revealedAccelCandidates`（fn）：オープンしたカードのうち、この節と使用できる【アクセル】の両方を持つものだけ
- `offerRevealedAccel`（fn）：宣言の入口。候補が無ければ何もしない（項目を並べない）。宣言の完了（発揮を束へ積む）と
- `stepDeclareRevealedAccel`（fn）
- `revealedAccelOuterEffectId`（fn）：いま解決している効果の id を宣言の束の鍵として取る。取れない経路（効果の外）では
- `makeRevealedAccelDeclareAction`（fn）：公開ゾーン（revealOpen）経由の宣言アクション。候補が無ければ null（項目を並べない）
- `makeOpenBothAccelDeclareAction`（fn）：お互いのデッキを1枚ずつ開く経路（openBothSummon／openBothCompareCost）用の宣言アクション。

## server/src/logic/keywords/seimei.ts

- `offerSeimeiReplace`（fn）：置き換えの確認を立てたら true。断れば original をそのまま（seimeiChecked 付きで）解く。
- `seimeiCoreCountOverride`（fn）：持ち主のスピリットの【聖命】でライフに置くコア数を指定値にする継続効果（seimeiCoreCount。BSC20-016-2）。

## server/src/logic/keywords/shorai.ts

- `tryShoraiOnBattleEnd`（fn）：N5：バトル終了時の【招雷】。バトルに参加して生き残っている個体に fireBattleEndFor から呼ぶ
- `tryTrashReturnOnShoraiSummon`（fn）：082-1：【招雷】で自分のスピリットが召喚されたとき、トラッシュのこのカード自身が手札に戻る。

## server/src/logic/keywords/souha.ts

- `GrantSourceRef`（型）
- `bindGrantSourceToAction`（fn）：effectGrant で付与したアクション内の requireGrantActive つき atBattleEnd に付与元を結ぶ
- `isGrantedEffectStillActive`（fn）：バトル終了時に、付与元の effectGrant がいまも対象（selfInstanceId）へ届いているか（Q16801）

## server/src/logic/keywords/soulDrive.ts

- `bindActivationLevel`（fn）：発揮時点のLv（selfLevel）を定数へ束縛する（Q19432：ソウルコア除外でLvが下がる前の値で解決する）
- `findSoulDrivePays`（fn）：効果アクションの木から、ソウルドライブのコスト（moveSoulCore to:"removed"）を持つ pay をすべて見つける
- `extractSoulDriveBody`（fn）：ソウルドライブ節の本体（コスト除外を省いた then と発動時点束縛の印）を1か所から取り出す
- `fireSoulDrivesHasCandidate`（fn）：pay の成立判定用：発揮できる他のアルティメットが1体以上いるか（0体ならソウルコア除外を発動できない）

## server/src/logic/keywords/souten.ts

- `resolvePostStackOriginEffects`（fn）：重ねた直後・『煌臨時』の前に働く煌臨元カード自身の効果の単一入口（KOURIN.md §7.3）。

## server/src/logic/keywords/tensho.ts

- `TENSHO_SUBSTITUTE_REST`（const）：【転召】置換（tenshoCoreSubstitute）の選択肢ラベル。cores.ts の tenshoSubstituteChoice ハンドラと共有する
- `TENSHO_SUBSTITUTE_DUMP`（const）
- `TENSHO_SUBSTITUTE_HAND`（const）：mode:"returnToHand"（SD02-009 獣将軍クジャルタ）用のラベル。疲労版と選択肢の文言だけが違う
- `TENSHO_SUBSTITUTE_HAND_DUMP`（const）
- `tenshoSpecOf`（fn）：【転召】の解決：spirit が現在レベルで転召を持つなら、召喚コスト支払い後（doSummonの末尾）に呼ぶ。
- `tenshoCandidates`（fn）：【転召】でコアを置く対象になれる自分のスピリット。
- `hasBurstTensho`（fn）：【バースト転召】持ちは、転召の生贄を払えないとバースト効果で召喚できない（「コアをボイドに置くことで召喚する」）
- `burstTenshoTargets`（fn）：【バースト転召】の対象にできる個体。「コアすべてをボイドに置くことで召喚する」なので、転召した後でも召喚（Lv1 の維持コアと余分の支払い）が
- `burstTenshoUnpayable`（fn）
- `resolveTensho`（fn）
- `tenshoSelfCostBonus`（fn）：kind:"tenshoSelfCostBonus"：【転召】の生贄候補列挙でだけ、その候補のコストに+amountする。
- `fireTenshoEvent`（fn）：フィールドイベント誘発「自分の【転召】が解決したとき」（BS08関将龍皇ドラグロン）。
- `flushPendingTenshoEvent`（fn）：保留していた『転召したとき』を、召喚されたスピリットが場に出てから発火する。
- `dumpAllCoresTensho`（fn）：対象スピリットの上のコアすべてをdestへ置く（trash=持ち主のトラッシュ、void=消滅）。
- `tenshoAfterTargetTrigger`（fn）：dumpAllCoresTensho の後半：置換（疲労で代替）の判断 → 『転召が解決したとき』の誘発 → コア処理。
- `applyTenshoSubstitute`（fn）：【転召】の置換を実際に適用する（疲労 or 手札に戻す）。どちらもコアは指定場所へ行かない。
- `applyTenshoSubstituteCrossSource`（fn）：tenshoCoreSubstituteのfamilyFilter/costFilter版（BS12-061剣の誕生地）：疲労するのは対象スピリット
- `tenshoDumpAndDestroy`（fn）：【転召】の最終段：対象の上のコアをすべて dest へ置き、維持コア割れなら消滅させる。

## server/src/logic/keywords/tosshin.ts

- `isTosshinTargetValid`（fn）：【突進】の指定対象になれるか（Q5955・Q5956・Q5967）：
- `tosshinCandidates`（fn）：【突進】で指定できる相手スピリットのうち最もコストが低い個体群（Q5956）
- `collectTosshinTriggers`（fn）：破壊待機の列へ【突進】の次の対象指定を並べる（Q5954・Q5964・Q5965）。
- `tryTosshinChainBlock`（fn）：【突進】で指定した次のスピリットへブロック宣言タイミングから強制ブロックさせる（Q5954・Q5962・Q5966・Q5967）。

## server/src/logic/kongenKaiki.ts

- `KongenLeaveKind`（型）
- `collectSpiritLeaveKongenKaiki`（fn）：スピリット/アルティメットの破壊・消滅の列へ【根幻回帰】を並べる（removal.ts から呼ぶ）。
- `collectBounceLeaveKongenKaiki`（fn）：手札・手元・デッキへの戻し／除外の列へ【根幻回帰】を並べる（bounce.ts から呼ぶ）

## server/src/logic/kourinFromTrashOnDestroyed.ts

- `offerKourinFromTrashOnDestroyed`（fn）：cardId＝トラッシュに置かれたカード、instanceId＝破壊された個体

## server/src/logic/leaveCause.ts

- `leaveCauseOf`（fn）
- `byOpponentSpiritOf`（fn）：Q23045：相手のフィールドにいるスピリットの効果かバトルで離れるときの、そのスピリットの今の系統。
- `leftByOpponent`（fn）：「相手によってフィールドを離れる」＝相手の効果・バトルのBP比べ・相手による消滅。自分の効果で離れた場合は含まない
- `leaveCauseOn`（fn）
- `causeBattlerId`（fn）
- `bindCauseMagic`（fn）：発揮し直すマジックを action に入れる（選択待ち・再開を挟んでも一緒に運ばれる）

## server/src/logic/leaveField.ts

- `removeFromField`（fn）：場にいなければ false（何も動かさない）
- `leaveField`（fn）：抜く → 下のカードを破棄 → [ソウルコア]退避 → 乗っていたコアをリザーブ（coreDest:"trash" ならトラッシュ、オブジェクトなら trashCount 個をトラ…

## server/src/logic/levelRecheck.ts

- `LevelRecheck`（型）
- `levelMet`（fn）：ログを出さずに Lv だけを見る（預けた項目を取り出すときの落とし判定用）
- `levelStillMet`（fn）：満たさなければログを残して false
- `sourceAtLevels`（fn）：起導の後続（「そのバースト発動後、〜」）の発生源判定（BS32。Q952・Q954）。

## server/src/logic/lifeCores.ts

- `spiritEffectLifeLossBonus`（fn）：F-R8（BS42-CP01-3）：このターンの間、自分のスピリットの効果で相手のライフのコアが減るとき、減らすコアを +N 個する
- `opponentLifeDamageRedirectDest`（fn）：継続効果（BS35-073・SD42-011 等）：相手のライフが減るとき、リザーブではなくボイド（redirectedVoid）またはトラッシュ（trash）へ振り替える（Q22…
- `lifeCoresRedirectDest`（fn）：相手のライフのコアを「リザーブ／トラッシュへ」置く場面で、行き先がボイドまたはトラッシュに変わるか（アタック・効果の全経路の入口。Q17984・Q17985・Q8119）。
- `lifeCoresRedirectDest`（fn）
- `lifeCoresRedirectDest`（fn）
- `spiritLifeSource`（fn）：効果の発生源がスピリットのときだけ、lifeCoresRedirectToVoid の source にする
- `LifeCoreDest`（型）：void＝元からボイドに置く効果（Q991：[ソウルコア]は置けない）。
- `normalLifeOf`（fn）：ライフにある通常のコアの数（[ソウルコア]がライフにあれば1個引く）
- `needsLifeSoulChoice`（fn）：ライフから n 個外すとき、持ち主に「[ソウルコア]を含めるか」を聞く必要があるか（Q990・Q991・Q22728）。
- `lifeSoulInclusionDecision`（fn）：効果アクションでライフからコアを外すときの[ソウルコア]選択（soulCoreInclusionDecision のライフ版）。
- `takeLifeCores`（fn）：ライフからコアを n 個外す。数（life）を減らし、[ソウルコア]を外したときはその所在を dest へ動かす。

## server/src/logic/lifeDamageReplace.ts

- `startLifeDamageReplace`（fn）

## server/src/logic/lifeGate.ts

- `canPayLife`（const）：コストは全部払えるときだけ払える（COST_MODEL §1）
- `lifeCostQuery`（const）：発生源の効果のコストでライフを払う問い合わせ。actorPid は効果の持ち主（相手のライフを払わせるときだけ pid と違う）
- `recordLifeLoss`（fn）：減らしたあとの記録。「スピリット×減らされた側」の組ごとに累計する
- `addLifeDealt`（fn）：ライフ置換（コアが別の経路で動いた）のときだけ、グローバルな記録なしで累計だけ足す
- `hasNoDefeatAtZeroLife`（fn）：ライフが0になっても敗北しない継続効果（BS32-XX02-1。Q5484〜Q5488・Q12487）。
- `settleLifeZero`（fn）：ライフが0以下になったときの勝敗の確定。勝敗はここでだけ決める（各経路に散らばっていて、書き忘れた経路で負けにならなかった。#437 R10）。
- `settleAllLifeZero`（fn）：1つの操作の最後の網：ターンプレイヤーから順に見る
- `tryLifeLossRevealGuard`（fn）：BS43-086 黄の聖遺物 Lv2（kind:"lifeLossReveal"）：相手によって自分のライフが減るとき、デッキ上1枚をオープンし、

## server/src/logic/lifeReducedTriggers.ts

- `LifeLostInfo`（型）：ライフ減少1回分の情報。lifeLossByNoOwnBurst は減った本人のバーストだけを止める印なので、
- `fireOwnLifeLost`（fn）：ライフが減った本人側だけ（バトルの step 0）。skipBurst＝同時アタックのまとめで、バーストは後で聞く
- `fireOpponentLifeLost`（fn）：相手側だけ（バトルのライフダメージは段が分かれていて、ownLifeLost の段のあとにここを呼ぶ）
- `fireLifeLostTriggers`（fn）：両側を1回ずつ。並びは経路の従来どおりに呼び出し側が選ぶ（必須の引数。既定は作らない）：
- `fireLifeReducedByEffect`（fn）

## server/src/logic/lifeToll.ts

- `LIFE_TOLL_OPT_PAY`（const）
- `LIFE_TOLL_OPT_PAY_TRASH`（const）
- `LIFE_TOLL_OPT_PAY_MIXED`（const）
- `LIFE_TOLL_OPT_SKIP`（const）
- `isLifeTollPayOption`（fn）
- `payLifeTolls`（fn）：ライフのコアをそれぞれの dest（ボイド／トラッシュ）に置き、ライフ0敗北判定・ライフ減少時誘発/バーストを処理する。
- `fireLifeTollLost`（fn）：払ったライフが減った後の誘発・バースト
- `checkSummonEffectLifeToll`（fn）：『召喚時』/『配置時』効果の発揮前ゲート。
- `askPlayerSummonLifeToll`（fn）：プレイヤーの通常召喚（doSummon / doSummonFromTrash）の確認待ち。
- `askEffectSummonLifeTollChoice`（fn）：効果による召喚の確認待ち（1枚につき）。
- `paySummonLifeToll`（fn）：召喚成立直前に呼ぶライフ支払い。支払い後に敗北したら false を返す
- `proceedNormalSummonLifeToll`（fn）：通常召喚（doSummon）のライフ代価確認と支払い。続行できるときだけ true を返す

## server/src/logic/magic/cast.ts

- `resolveMagic`（fn）
- `consumeOncePerBattleMagicFree`（fn）：oncePerBattle の magicFreeGrant を「このバトルで1枚使った」として記録し、
- `usableMagicTarget`（fn）
- `doCastMagic`（fn）
- `offerOpponentMainEndMagic`（fn）：kind:"magic" usableAtOpponentMainEnd（BS15-079プロボケイション）：相手（＝これからアタックステップに
- `applyProvocationUse`（fn）：プロボケイション／マジックロープの使用確定：コストを払い、手札から取り除いてフラッシュ効果を解決する
- `applyProvocationUseInternalHandler`（const）
- `canUseOpponentAttackStartMagic`（fn）：kind:"magic" usableAtOpponentAttackStart（BS35-094 マジックロープ）：相手のアタックステップ開始時に
- `offerOpponentAttackStartMagic`（fn）：相手のアタックステップ開始時に手札から使用できるマジックの確認（非対話は自動使用）

## server/src/logic/magic/effectUse.ts

- `effectMagicUseDenial`（fn）
- `useMagicByEffect`（fn）：使用を確定して解決する。カードは呼び出し側がゾーンから抜き、コストも払い済み。
- `runAfterMagicUse`（fn）：使ったマジックの効果に選択待ちが残っていれば、それを解決し終えてから続ける
- `useMagicCardHandler`（const）
- `repeatMagicFlashOptionalInternalHandler`（const）

## server/src/logic/magic/entryChoice.ts

- `askMagicEntryChoice`（fn）

## server/src/logic/magic/freeUseSurcharge.ts

- `canPayMagicFreeUseSurcharge`（fn）
- `payMagicFreeUseSurcharge`（fn）："asked"：支払い元を選ぶ待ちを立てた。払ったあと resume（使用の続き）を解決する

## server/src/logic/magic/inUse.ts

- `MagicInUseEntry`（型）
- `beginMagicUse`（fn）
- `finishMagicUseOrDefer`（fn）：解決が選択待ちで止まっていれば、トラッシュへ置くのを再開スタックに積む（使用は解決の外側の層なので、
- `finishMagicsWaitingFor`（fn）：この効果の派生の解決が終わった（選択待ちなら、その続きの後）ので、待たせていたマジックを片付ける
- `inUseOf`（fn）：このマジックが使用中で、まだ行き先が決まっていないか
- `redirectMagicInUse`（fn）：使用中のこのマジックの行き先を変える（「このマジックカードは手札/デッキの下に戻る」・場に残るマジック）。使用中でなければ false
- `findMagicInUseById`（fn）：F16（BS32-039-1・X05-2）：一意IDで指定された使用中マジックを取得する。
- `finishMagicUseHandler`（const）

## server/src/logic/magic/negate.ts

- `magicNegateNexusPayer`（fn）：マジックを無効にできる発生源（kind:"magicNegate"）を、使用者の相手側のフィールドから探す。
- `magicNegateTurnOverride`（fn）：【氷壁】の発揮タイミングの置き換え（BS09-077アイスバーグ）。無ければ undefined
- `magicNegateExhaustCandidates`（fn）：cost:{exhaustOwn} で疲労させられる自分のスピリット（絞り込みに合い、回復状態で、コスト疲労が止められていないもの）
- `magicNegateGrandwalkerCandidates`（fn）：cost:{exhaustOwnGrandwalker}（BS50-X03）：指定名の回復状態の自分の創界神ネクサス（コスト疲労が止められていないもの）
- `GrandwalkerDomainNegateCandidate`（型）
- `handUseNegateApplies`（fn）：handUseNegate の範囲判定（1か所に集約）：出どころ・印刷コスト上限（Q7867）・フラッシュ効果限定（BS50-X03）
- `fieldMagicCombinations`（fn）：フィールドのマジックから count 枚選ぶ組み合わせ（持ち主が選ぶ。BS49-X05）
- `magicNegateOptions`（fn）：確認の選択肢。exhaustOwn のときは疲労させる1体ごとに分ける（持ち主が選ぶ）
- `HandUseNegateKind`（型）
- `MagicNegateFound`（型）
- `magicNegateSourceName`（fn）
- `magicNegateChoiceSource`（fn）
- `afterHandNegateSummon`（fn）：BS50-X03：手札から無効化したあと、自身を手札からコストを支払わずに召喚する
- `findMagicNegateSource`（fn）
- `payMagicNegate`（fn）：無効化のコストを支払い、ログを残す。呼び出し側はこのあとマジックの効果を解決しない
- `HandAccelMagicNegate`（型）
- `findHandAccelMagicNegate`（fn）：相手がマジックを使用した効果発揮前に割り込める手札の【アクセル】（timing:"onOpponentMagicUse"、BS37-X03）を探す。
- `executeHandAccelMagicNegate`（fn）：手札の割り込み【アクセル】でマジックを無効にし、カード自身を手元（またはハヌマーリン無償召喚）へ移す
- `HandKourinMagicNegate`（型）
- `findHandKourinMagicNegate`（fn）：相手がマジックカードを使用したとき、効果発揮前に手札から《煌臨》して無効にできるカード（BS43-RVX06-2）を探す。
- `executeHandKourinMagicNegate`（fn）：手札のカードを重ねてマジックを無効にする。重ねられなければ false（呼び出し側は通常どおり解決する）
- `chosenExhaustPayer`（fn）：確認の答えから、exhaustOwn で疲労させる個体を引く。exhaustOwn でなければ undefined、
- `HandUseResume`（型）
- `tryOfferHandUseNegate`（fn）：G47-26（BS47-X09 Lv1-2）：マジック・【アクセル】以外の手札使用（《煌臨》・【神速】・手札誘発召喚・手札破棄ライフガード）の
- `finishHandPaySelfMagicNegateHandler`（const）：支払い待ち（effectCostPay）でコストを払い終えた後に手札から破棄して相手マジックを無効にする（BS53-072）
- `applyMagicNegateChoice`（fn）：pendingChoice（無効化の確認）で「無効にする」が選ばれたときの後処理。
- `declineMagicNegateChoice`（fn）：pendingChoice（無効化の確認）で「無効にしない」が選ばれたときの後処理。中断していた解決を続ける

## server/src/logic/magic/payThenResolve.ts

- `canPayMagicCost`（fn）
- `PayThenResolveOptions`（型）：払えるときだけ払って action を解決する。対話ではどのコアから払うかを聞く（effectCostPay）
- `payMagicCostThenResolve`（fn）

## server/src/logic/magic/redirect.ts

- `bothSidesPids`（fn）：封印された魔導書Lv1（kind:"targetRedirect"（includes:"bothSides"））：「お互いを対象とするマジックの効果」の
- `findBothSidesRedirectSource`（fn）：封印された魔導書Lv1（kind:"targetRedirect"（includes:"bothSides"））の発生源を探す。
- `bothSidesRedirectKeepPid`（fn）：封印された魔導書Lv1 の答えのうち「**対象として残る側**」を返す（null＝絞らない）。
- `applyBothSidesRedirectToCandidates`（fn）：上の答えで候補列挙（pickAnySideCandidates）を片側に絞る。スピリットとネクサスの両方を見る
- `askBothSidesRedirect`（fn）：封印された魔導書Lv1（kind:"targetRedirect"（includes:"bothSides"））の「対象を相手のみ／自分のみに変更できる」の確認。
- `BOTH_SIDES_REDIRECT_OPTIONS`（const）：確認の選択肢。**この並び順に GameEngine.doResolveChoice が依存する**（0=変更しない / 1=相手のみ / 2=自分のみ）。
- `actionTouchesBothSides`（fn）：「お互いを対象とする」効果（side:"both" 等）か、陣営を指定しない単体対象（anySide）を含むか。
- `applyMagicSideChoice`（fn）：pendingChoice（対象の変更の確認）の後処理。keepPid=null なら変更せず、

## server/src/logic/magic/resolve.ts

- `resolveMagicEffects`（fn）：マジックの効果本体の解決。resolveMagic から（無効化されなかったときに）呼ぶ。
- `resumeMagicAfterEffectsHandler`（const）
- `findMagicRepeatGrantSource`（fn）：使用者pidのフィールドにある、kind:"magicRepeatGrant" の有効な発生源を返す（BS07大天使イスフィール）。
- `consumeMagicRepeatGrant`（fn）：上で見つけた発生源を「このバトルで使い切った」として記録する（oncePerBattle のときだけ）
- `MAGIC_REPEAT_OPTIONS`（const）：再発揮の確認の選択肢。**この並び順に GameEngine.doResolveChoice が依存する**（0=発揮する / 1=しない）
- `applyMagicRepeatChoice`（fn）：pendingChoice（再発揮の確認）の後処理。GameEngine.doResolveChoice から呼ぶ
- `magicEffectConditionFailure`（fn）：効果文の条件（condition）だけの失敗理由。「使用」ではない発揮（BS29-062-3）でも効果文の条件は
- `resumeMagicEntryHandler`（const）：選択待ちで止まったマジックの、残りのエントリ1つ（runMagicActions が積む内部専用）
- `runMagicActions`（fn）：マジックの効果エントリを1周ぶん解決する。resolveMagicEffects が1〜2回呼ぶ
- `magicMirrorRepeatHandler`（const）：このフラッシュタイミングで相手が直前に使用したマジックの効果を、自分が使用したものとして

## server/src/logic/magic/slot.ts

- `withMagicSlot`（fn）
- `magicSlotFor`（fn）
- `keepSlotOnChoice`（fn）：中断して積む選択待ち・再開フレームへ印を写す（再開では外側の効果が無いので引き継げない）
- `keepSlotOnFrame`（fn）

## server/src/logic/magic/targetRequirement.ts

- `magicTargetMissing`（fn）
- `kourinOriginResolvableMagicCandidates`（fn）：煌臨元のマジックを破棄して発揮する効果（BS43-057-3）で選べるカード。

## server/src/logic/magic/usedTriggers.ts

- `bindMagicUseId`（fn）：F16（BS32-039-1・X05-2）：誘発収集時に使ったマジックの一意ID（magicUseId）を action へ結び、
- `decideMagicUsedTriggers`（fn）：集めるだけで解決しない。「ターンに1回」は処理する時点で消費する（相手側 opponentMagicUsed に oncePerTurn つきの効果はデータに無い）
- `runMagicUsedTriggers`（fn）：効果が無効にされたマジックも通す（使用宣言とコストの支払いは済んでいるため）

## server/src/logic/magicUseRestriction.ts

- `magicUseRestriction`（fn）：マジックの「使用」の制限（タイミング以外）。手札・手元からの使用と、効果による使用（magic/effectUse.ts）が共有する。

## server/src/logic/maintainCoreFrom.ts

- `maintainCoreSourceCandidates`（fn）
- `canPayWithMaintainCoreFrom`（fn）
- `pickDefaultMaintainCoreSource`（fn）
- `askMaintainCoreSource`（fn）
- `takeMaintainCoreToReserve`（fn）
- `settleMaintainCoreSourceDeplete`（fn）

## server/src/logic/manualCoreMove.ts

- `validateSwapSoulCore`（fn）
- `validateMoveCore`（fn）

## server/src/logic/millFreeSummon.ts

- `spiritMillFreeSummonOrConfirm`（fn）：BS13-034ミノガメン「相手のデッキ破棄効果で破棄されたこのカードは、コストを支払わずに
- `declineSpiritMillFreeSummon`（fn）
- `applySpiritMillFreeSummon`（fn）

## server/src/logic/millInterrupt.ts

- `actionMayMillAnyDeck`（fn）：効果の中身に「相手（マジックの持ち主）のデッキを破棄する」が1つでも含まれるか。if の片側・選択肢の1つ・
- `actionMayMillOpponentDeck`（fn）
- `ActionMillInterruptMeta`（型）
- `tryOfferMillInterruptForAction`（fn）
- `tryOfferMillInterruptForFunsai`（fn）
- `millInterruptHandlers`（const）

## server/src/logic/nexusDestruction.ts

- `destroyNexus`（fn）：ネクサスを破壊する。破壊耐性（nexusIndestructible）で不発なら false（呼び出し側はカウント・ドロー処理の可否を判定する）。
- `collectNexusDestructionItems`（fn）：ネクサスの破壊で誘発するものを items へ集める（効果の出口では他の破壊の列と1本にするため、集める部分だけ分けてある）
- `driveNexusDestruction`（fn）：ネクサスの破壊処理（＞６）。この破壊で誘発するものは**すべて1つの列**に並べ、ターンプレイヤーが1つずつ選んで解決する
- `resumeDestroyNexusCommit`（fn）
- `commitPendingNexusDestruction`（fn）

## server/src/logic/nexusPay.ts

- `nexusMillPayAmount`（fn）：ネクサスの配置コストをデッキ破棄で支払う枚数を決める。

## server/src/logic/nexusReturn.ts

- `ReturnNexusOpts`（型）
- `returnNexusToHand`（fn）：ネクサスを持ち主の手札へ戻す（バウンス）。破壊ではないため destroyNexus とは別処理
- `returnNexusToDeckBottom`（fn）：ネクサスを持ち主のデッキの下（末尾）へ戻す。代替召喚コストの支払い（デッキの下へ戻すことでコスト不要で召喚）に使う。破壊ではないため onDestroy は誘発しない
- `returnNexusToDeckTop`（fn）：ネクサスを持ち主のデッキの上へ戻す（returnNexusToDeckBottom のデッキ上版）。破壊ではないため onDestroy は誘発しない

## server/src/logic/nexusRevive.ts

- `canPayNexusReviveCost`（fn）
- `findSelfNexusRevive`（fn）
- `nexusRevivePrompt`（fn）
- `nexusReviveSource`（fn）：ネクサス版の reviveOnDestroy（scope:"self"／scope:"ownNexus"）で、破壊待機中のネクサスを場に残せる発生源
- `tryNexusReviveOnDestroy`（fn）：破壊の列の1項目（removal.ts の driveNexusDestruction が積む）。実対戦では確認を出し、断れば破壊はそのまま確定する
- `applyNexusReviveConfirm`（fn）：確認で「残す」が選ばれたときの後処理（choice.ts から呼ぶ）。コストを払って復活を確定させる
- `findGrandwalkerReviveSource`（fn）：C15B-13（CB15-071 衛星ゼア）：reviveOnDestroy（scope:"ownAll", includeGrandwalker:true）による創界神ネクサス破…

## server/src/logic/nexusSource.ts

- `SetNexusSource`（型）
- `setNexusSourceOf`（fn）
- `nexusZoneCards`（fn）
- `nexusUseFrom`（fn）：手札・手元のカードの使用税の出どころ。トラッシュからの配置には掛からない（undefined）
- `nexusCostZone`（fn）：effectiveCost に渡す置き場（手元のときだけ書く）
- `nexusSourceCard`（fn）

## server/src/logic/nexusVanish.ts

- `vanishNexus`（fn）：Lvコスト上昇やコア除去でLv1コストを満たさなくなったネクサスの消滅。破壊ではないので通常の破壊時誘発・破壊後バーストは出ない。
- `rebirthNexusVanishCommitInternalHandler`（const）
- `checkNexusDeplete`（fn）：ネクサスからコアを動かした直後の維持コア割れ検査。割っていればその場で消滅させ、動かした側（actorPid）を原因として渡す

## server/src/logic/nexusZone.ts

- `placeNexusOnField`（fn）
- `takeNexusOffField`（fn）：場にいなければ undefined。onSoulToReserve は[ソウルコア]がリザーブへ移ったことを呼び出し側へ運ぶ必須コールバック（CB09-037-1）。

## server/src/logic/notifyNexusDeployed.ts

- `notifyNexusDeployed`（fn）

## server/src/logic/oncePerGameKeyword.ts

- `claimGameKeyword`（fn）
- `releaseGameKeyword`（fn）：断った・成立しなかったときに、使ったことにしない

## server/src/logic/oncePerTurn.ts

- `OnceSlot`（型）
- `onceNameKey`（fn）：同じカードの別個体・再召喚・別版でも同名なら同じ枠になるよう、cardId でなく名前で引く
- `isOnceNameUsed`（fn）：個体を持たないマジック用。常に名前で数える
- `markOnceNameUsed`（fn）
- `ownerPidOfInstance`（fn）
- `isOnceUsed`（fn）
- `usedCountThisTurn`（fn）：「ターンにN回まで」（maxPerTurn）。このターンに発揮した回数
- `markUsedOnceThisTurn`（fn）
- `usedNameCountThisTurn`（fn）：「ターンにN回まで」の名前スコープ版（activated の maxPerTurn＋onceScope:"name"）。キーは onceNameKey と同じ
- `markNameUsedOnceThisTurn`（fn）
- `markOnceUsed`（fn）
- `claimOnce`（fn）：解決の直前に枠を取る。名前スコープの効果は集める時点では記録せず、ここで取る
- `revertOnceUsed`（fn）：発揮しなかったと分かったときの巻き戻し。発生源が場を離れて持ち主を引けない場合は戻せない（名前の枠は消費されたまま）
- `isOncePerBattleUsed`（fn）：〔バトル1回〕（kind:"activated" の oncePerBattle）。上のターン単位の枠とは別にバトル単位で数え、
- `markOncePerBattleUsed`（fn）
- `revertOncePerBattleUsed`（fn）
- `clearUsedRecordsOnCardSwap`（fn）：《煌臨》・入れ替えでカードが替わっても同じスピリットなので、同じカードの「ターンに1回」は使用済みのまま（Q14041・Q14049）。

## server/src/logic/openedReturnToTrash.ts

- `openedReturnsToTrash`（fn）：owner（効果の使用者）の発生源のスピリットの効果で、deckPid（オープンされたデッキの持ち主）のカードをデッキに戻すとき、トラッシュへ置くか

## server/src/logic/opponentCorePay.ts

- `OpponentCorePool`（型）
- `opponentPayableCores`（fn）
- `OpponentCorePayOutcome`（型）
- `resolveOpponentCorePay`（fn）

## server/src/logic/ownHandDiscardToTegamoto.ts

- `findOwnHandDiscardToTegamoto`（fn）
- `resolveOwnHandDiscardToTegamoto`（fn）：戻り値："tegamoto"＝手元に置く、"trash"＝通常通りトラッシュに置く、"suspended"＝確認待ちで中断した
- `pushDiscardedHandCards`（fn）

## server/src/logic/payCost.ts

- `payCost`（fn）
- `fieldSoulToPlacedWhenFree`（fn）：払うコストが無い召喚・配置では、場の[ソウルコア]をコストに使う指定を「置くコアに使う」に読み替える。
- `payCostWithSoul`（fn）
- `payAutoPlan`（fn）：自動の計画（summonPayPlan 等）でコストと置くコアを払う共通の入口。

## server/src/logic/pickTargets.ts

- `PickProgress`（型）
- `PickOptions`（型）
- `pickTargets`（fn）：対話で選ばせる。確定した対象を返す。選択待ちを立てたら null。非対話では呼ばない（呼び出し側の自動選択を使う）
- `gatePickedTargets`（fn）：選び終えた対象に、1体ずつ耐性（手札を破棄して受けない、を含む）を通す。通った対象を返す。確認を出したら null。

## server/src/logic/playerSummon.ts

- `doPlayerSummonAction`（fn）：プレイヤー自身の召喚操作（手札／手元／トラッシュ）の入口。handleAction の dispatch と、

## server/src/logic/rebirth.ts

- `RebirthLeaveKind`（型）
- `RebirthFieldEntry`（型）
- `RebirthMagicEntry`（型）
- `RebirthEntry`（型）
- `resolveWithRebirths`（fn）：今ある誘発（fire）と《転醒》（rebirths）を、同じ出来事として解決する。
- `collectAttackRebirths`（fn）：1・2・3・9（アタック宣言）：selfAttacks / ownAttacks（spirit・grandwalker）/ アタック疲労（exhausted。Q8202）
- `collectBlockRebirths`（fn）：14・9（ブロック宣言）：selfBlockedBy / opponentSpiritAttacksOrBlocks / ブロック疲労（exhausted。Q8343）
- `collectLifeReducedRebirths`（fn）：4（ライフ減少）：lifeReduced（own / opponent / both）および F55B-5 opponentLifeReducedByOwnSpirit
- `collectOwnLifeIncreasedRebirths`（fn）：5（自分のライフ増加）：ownLifeIncreased（指定系統を持つ効果で増加）
- `collectSpiritLeaveRebirths`（fn）：6・7・8（スピリット/アルティメットの破壊・消滅）：selfLeavesField / opponentSpiritGone / ownDestroysOpponent
- `collectNexusLeaveRebirths`（fn）：6（ネクサスの破壊・消滅）：selfLeavesField / C15A-2（CB15-004(A)）：opponentDestroyed
- `collectOwnChangeResolvedRebirths`（fn）：C15A-4（CB15-033(A)）：自分の【チェンジ】の効果発揮後（宣言時点で場にいた個体のみ。Q14441・Q14442）
- `collectBounceLeaveRebirths`（fn）：6（手札・手元・デッキへの戻し／除外）：selfLeavesField（Q23094）
- `collectExhaustedRebirths`（fn）：9（効果・コストでの疲労）：exhausted
- `collectOwnRefreshedRebirths`（fn）：10（回復。リフレッシュステップは除く Q23098）：ownBlocksOrRefreshed
- `notifyOwnVoidCoreGainedRebirths`（fn）：10c（ボイドからコア増加。F54A-7・BS54-024・Q8502・Q1385・Q1397）：ownVoidCoreGained
- `collectOwnBurstActivatedRebirths`（fn）：11（バースト発動後）：ownBurstActivated
- `collectSelfSummonedSpiritRebirths`（fn）：F55C-7（BS55-TX02(A)）：このスピリットが効果でスピリットを召喚したとき
- `collectOpponentUsedMagicOrAccelRebirths`（fn）：F55C-8（BS55-TX03(A)）：相手がマジックカード/【アクセル】を使用したとき（破壊待機中など離脱待機時は発火しない：Q8741）
- `notifyTrashGained`（fn）：12（トラッシュにカードが増えた）：trashGained
- `collectOpponentDeckDiscardedRebirths`（fn）：13（自分のアタックステップで相手のデッキからカードが破棄/除外された）：opponentDeckDiscarded
- `collectSelfBattleEndRebirths`（fn）：14（このスピリットのバトル終了時）：selfBattleEnd
- `notifyOwnCoresReached`（fn）：16（このネクサスのコアが指定個以上になったとき）：ownCoresReached（創界石ネクサスの《転醒》。TENSEI_LATTER.md §1・Q1389）
- `validateRebirthFlash`（fn）：15（フラッシュタイミングの起動《転醒》。フラッシュ効果ではないのでフラッシュ効果使用禁止では止まらない）
- `flashRebirthCandidates`（fn）
- `flashRebirthOptions`（fn）：画面へ送る候補。使うかを決める前に、裏返した後の Lv・BP・コア・支払いを見せる
- `doRebirthFlash`（fn）
- `collectOpponentEndStepRebirths`（fn）：C16B-13（CB16-065(A)）：相手のエンドステップ。turnPid の相手側（非ターンプレイヤー）の【合体中】《零転醒》
- `collectCombinedBraveLeaveRebirths`（fn）：C16B-13：合体中ブレイヴ自身が相手によって破壊されるとき（brave.ts の破壊の列から呼ぶ。待機はブレイヴ自身に付いている）
- `collectCombinedBraveReturnRebirths`（fn）：C16B-13：合体中ブレイヴ自身が相手によって戻されるとき（brave.ts が待機を付けてから呼ぶ）
- `hasCombinedBraveReturnRebirth`（fn）：C16B-13：合体中ブレイヴ自身の戻しで《零転醒》候補があるか（brave.ts が待機を付けてから聞く）

## server/src/logic/record.ts

- `newRecordScope`（fn）
- `currentRecordScope`（fn）
- `recordMoved`（fn）：scope は書く側が**開始時に控えた**枠を渡す（途中の誘発が recordScope を変えても自分の枠に書くため）
- `recordLeftCost`（fn）：効果で場から移すスピリットの、待機状態に入ったときのコスト（「この効果で〜を戻したとき」の続きは待機中に解決するので、
- `lastLeftCostOf`（fn）
- `recordLeftBp`（fn）
- `lastLeftBpOf`（fn）
- `recordLeftCombined`（fn）
- `lastLeftCombinedOf`（fn）
- `lastMovedOf`（fn）
- `withMovedProbe`（fn）
- `lastMovedCount`（fn）
- `recordCores`（fn）
- `recordPlacedCores`（fn）：placeCores が実際に置いたコアの数（BS25-X03-2「コアが1個以上置かれたら」・BS45-075「ライフに置ける。そうしたとき」）
- `lastPlacedCoresOf`（fn）
- `resetPlacedCoresByInstance`（fn）
- `addPlacedCoresOnInstance`（fn）
- `lastPlacedCoresByInstanceOf`（fn）
- `recordGrandwalkerCores`（fn）
- `lastGrandwalkerCoresOf`（fn）
- `recordEmptiedSpirits`（fn）
- `lastEmptiedSpiritsOf`（fn）
- `recordMovedSoulCoreToTrash`（fn）
- `lastMovedSoulCoreToTrashOf`（fn）
- `recordAllTargetedDiscarded`（fn）
- `lastAllTargetedDiscardedOf`（fn）
- `recordRevealedAddedToHand`（fn）：オープンしたカードの手札回収の記録。発生源を分ける（B35-1・BSC35-001 Q12355）：
- `lastRevealedAddedToHandOf`（fn）
- `recordVanished`（fn）：直前の removeCores で消滅待機になった個体。待機の間は場に居るので、後続のアクションが今の状態（コスト・種類）で絞り込める
- `lastVanishedOf`（fn）
- `recordDrawn`（fn）
- `recordNexusCost`（fn）
- `lastNexusCostOf`（fn）
- `recordDestroyedCount`（fn）
- `lastDestroyedCountOf`（fn）
- `recordDestroyedSymbols`（fn）
- `lastDestroyedSymbolsOf`（fn）
- `recordDestroyedLevel`（fn）
- `lastDestroyedLevelOf`（fn）
- `recordDestroyedFamilies`（fn）
- `lastDestroyedFamiliesOf`（fn）
- `lastDrawnCount`（fn）
- `lastCoresCount`（fn）
- `recordTargets`（fn）：直前に疲労させた個体（カードは動かないので lastMoved とは別に instanceId で持つ）
- `recordOncePerTurnByName`（fn）：このターンのマジック使用（回数は magicRestriction 用、カードIDは26系「このターンに【X】を持つマジックカードを使用していたなら」用）
- `recordMagicUse`（fn）
- `recordMagicUsed`（fn）
- `recordAccelUsed`（fn）：このターンの手札【アクセル】使用回数（F15。BS40-064 Lv2「お互い、ターンに1回しか手札の【アクセル】を使用できない」用）
- `recordMagicBurstUsed`（fn）：マジックのバースト効果の発揮を countsBurst:true の発生源に記録する（Q3029・Q3030）
- `lastTargetsOf`（fn）
- `recordSummoned`（fn）：直前に効果で召喚した個体（instanceId。kourinByEffect target:"lastSummoned" 用。BS41-CP08）
- `lastSummonedOf`（fn）
- `recordBurstSummoned`（fn）：同じ効果で召喚した発動中バーストのカード自身（C-16）。召喚しなかった効果では記録が無い
- `lastBurstSummonedOf`（fn）
- `recordSummonedBatch`（fn）：同時召喚した全員を lastSummoned に残す（C-16。配置だけの個体は召喚ではないので除く）
- `clearEffectRecords`（fn）：効果が解決しきったときに、直前効果の記録をまとめて消す（枠の無い効果どうしで読み合わないため）
- `recordLifeLost`（fn）
- `recordDeferredMilled`（fn）：deferMilledTriggers（SD39-X01 Q16872）：破棄されたカード自身の効果を後続アクションまで後回しにする記録
- `takeDeferredMilled`（fn）

## server/src/logic/removal.ts

- `isInCurrentBattle`（fn）
- `recordDestroysOf`（fn）
- `DestroyEntry`（型）：破壊（消滅）の待機に入ったカード1体ぶんの控え。列の項目を集めるのに使う
- `isOwnEffectsSuppressedByRemoval`（fn）：WS-6（BS48-075-3）：destroyedByOwnEffectSuppressed で破壊/消滅/離脱された対象自身の効果を抑止するか判定する
- `isDerived`（fn）：効果の中で待機に入った（列の解決と確定は効果の出口。derivedSettle）
- `destroySpirit`（fn）：引数の意味は enterDestroyWaiting のコメント。同時破壊は destroyTargetsBatch を使う
- `grantedFamilies`（fn）：付与された系統も含む（破壊待機中はまだ場にいるので、場を離れる直前の状態を読める。2026-10-31 ユーザー決定）
- `commitOrDefer`（fn）：同時破壊グループの体は、全員の誘発を解決し終えるまで破壊待機のまま場に居る（TIMING_CHART §1.5）。
- `resumeDestroyCommit`（fn）
- `flushCoreDestinations`（fn）：pendingCoreDestinations を先頭から1件ずつ確認に出す（flushBraveKeeps と同じ形。ブレイヴを残す確認より先）
- `applyCoreDestination`（fn）：選ばれた行き先へコアを置く。行き先の個体が場を離れていたらリザーブへ（コアを消さない）
- `commitPendingDestruction`（fn）：**順序は「カードをトラッシュへ → コアを移す」**（TIMING_CHART.md §1.5）。
- `destroyTargetsBatch`（fn）：同時破壊。選択待ちで止まったら destroyBatch フレームに続きを預けて返るので、
- `runDestroyQueue`（fn）：待機に入った全員ぶんの誘発を1本の列で解決し、確定する。列が選択待ちで止まったら、確定は finish フレームに預ける
- `resumeDestroyBatch`（fn）：state.destroyGroup は中断をまたいでそのまま（積み直すだけで触らない）
- `restoreDestroyGroup`（fn）
- `applyDestroyBatchAfter`（fn）：「この効果で破壊したスピリット1体につき」の後処理。
- `byOpponentEffectOf`（fn）：「相手の効果で破壊されたとき」限定のエントリの判定材料。効果による破壊か（sourceType あり）＋発生源が持ち主自身でないか

## server/src/logic/replaceOwnLifeGain.ts

- `LifeGainSource`（型）
- `LifeGainReplaceResult`（型）
- `makeResumeLifeGainAction`（fn）：ライフ増加を行うアクションを、元の発生源情報を保ったまま「置き換えない」時の再開アクションへ包む
- `tryReplaceOwnLifeGain`（fn）：自分のライフが増える全経路の共通判定。

## server/src/logic/returnMoveOrder.ts

- `markNexusBounce`（fn）
- `suspendReturnMoveOrderIfNeeded`（fn）：待機時誘発の解決後に、まだ戻す待機に残っているカードが2枚以上あれば戻される側へ順番を聞く（Q29480）
- `applyReturnMoveOrderChoice`（fn）
- `returnBurstToDeckBottom`（fn）：セット中のバーストを非公開のまま（カード名を出さず）持ち主のデッキの一番下へ戻す（BS34-079-2）
- `moveReturnedNexusIfNexus`（fn）：戻す待機のネクサスなら実際に手札／デッキの上/下へ移して true を返す（移動手順は returnNexusToHand / DeckTop / Bottom と揃える）

## server/src/logic/revive.ts

- `collectReviveEntries`（fn）：この破壊で成立しうる「フィールドに残る／戻る」のエントリを集める。
- `applyReviveEntry`（fn）：集めておいた「フィールドに残る／戻る」エントリを1つだけ適用する（列から選ばれたときに呼ぶ）。
- `destroyedCostsOf`（fn）：この破壊で【不死】の確認が出るトラッシュのカード位置を列挙する（**副作用なし**）。
- `destroyedFamiliesOf`（fn）：破壊された個体が【不死：系統】の引き金として持つ系統の一覧（静的な系統。BS13-014 闇騎士アグラヴェイン）
- `stayOnFieldRevived`（fn）：「残る」の後始末。reviveOnDestroy の revived:{rested} と action "remainOnFieldSelf"（破壊時効果の中で
- `finishReviveAfterSummon`（fn）：reviveOnDestroy.cost.summonBraveFromHand / summonSpiritFromHand で召喚が完了した直後に、
- `canPayOpponentMillCount`（fn）：pickMany の発生源が、この個体を戻す候補にできるか（revivePickMany.ts が使う。判定は破壊時の走査と同じ）
- `payOpponentMillCount`（fn）
- `collectPickManyEntries`（fn）
- `tryReviveOnDestroy`（fn）：reviveOnDestroy の判定と実行。復活できたら true を返す（呼び出し側 destroySpirit はそのまま return する）。

## server/src/logic/reviveConfirm.ts

- `wouldAskReviveConfirm`（fn）：この個体を今このコンテキストで破壊しようとしたとき、
- `applyReviveConfirm`（fn）：保留していた復活の確認で「復活させる」が選ばれたときの後処理。
- `applyReviveCostPick`（fn）：「フィールドに残る」のコストの選択（reviveCostPick）に答えたときの後処理。
- `declineReviveConfirm`（fn）：保留していた復活の確認で「復活させない」が選ばれたときの後処理。見送っていた破壊をここで行う

## server/src/logic/reviveCoreDistribute.ts

- `CoresToLeavingSpec`（型）
- `canPayCoresToLeaving`（fn）
- `startCoresToLeavingForDestroy`（fn）
- `startCoresToLeaving`（fn）
- `resolveReviveCoreDistribute`（fn）

## server/src/logic/reviveCostHelpers.ts

- `reviveLimitBlocked`（fn）：oncePerTurn（BS06）／onceScope:"name"（BS43-X05）／limit(per:"turn"|"game")（CB06-019・041・CP02）の上…
- `markReviveLimitUsed`（fn）
- `canPayOpponentLifeOneToVoid`（fn）：cost.opponentLifeOneToVoid の支払い可否と支払い本体（CB06-041 Q13351。[ソウルコア]はボイドに置けないため通常コアのみ）
- `payOpponentLifeOneToVoid`（fn）
- `canPayDiscardUnderOne`（fn）：cost.discardUnderOne の支払い可否と支払い本体（revive.ts と bounceStayChoice.ts で共用）
- `payDiscardUnderOne`（fn）
- `canPayVoidOneToSelf`（fn）：cost.voidOneToSelf の支払い可否と支払い本体（revive.ts と bounceStayChoice.ts で共用）
- `payVoidOneToSelf`（fn）
- `placeVoidCoresOnRevived`（fn）：alsoVoidCoreToRevived（F47-25・SD47-003-2）：残した個体にボイドからコアを置く。
- `canPayReserveOneToSelf`（fn）：cost.reserveOneToSelf の支払い可否と支払い本体（BSC35-A002-1。revive.ts と bounceStayChoice.ts で共用）
- `payReserveOneToSelf`（fn）
- `canPayVoidOneToLife`（fn）：cost.voidOneToLife の支払い可否と支払い本体（BS44-052-2）
- `payVoidOneToLife`（fn）
- `canPayTrashNonSoulOneToLife`（fn）：cost.trashNonSoulOneToLife の支払い可否と支払い本体（F46-8・BS46-018-2）
- `payTrashNonSoulOneToLife`（fn）
- `canPayHandDiscardMany`（fn）：cost.handDiscardMany（BS41-X02-3）の支払い可否判定。pay.ts の discardPayable と同じ扱い
- `applyHandDiscardMany`（fn）：cost.handDiscardMany の実行。対話で選択が要るときは remaining と nextPicked を返し、呼び出し元が suspend する
- `runReviveThen`（fn）：reviveOnDestroy の then 解決。thenOnlyIfSourceOnField は発生源が場に残っているときだけ（BSC31-045 / Q12200）、
- `summonSpiritFromHandCandidates`（fn）：F45-17（BS45-X04）・G45-8（BS45-035）：reviveOnDestroy.cost.summonSpiritFromHand で召喚できる手札スピリットの添…
- `startReviveSummonSpiritFromHand`（fn）：F45-17（BS45-X04）・G45-8（BS45-035）：alsoVoidCoreToSelf を置いてから手札スピリットを召喚し、完了後に reviveFinishInt…
- `reviveActionUnpayableReason`（fn）：reviveOnDestroy.cost.action を払えるかの共通判定（破壊経路 revive.ts・戻し経路 bounceStayChoice.ts の両方が呼ぶ）
- `startRevivePayAction`（fn）：G45-3（BS45-009）・G45-9（BS45-046）：reviveOnDestroy.cost.action を既存の pay 経由で支払い、完了後に reviveFin…
- `scaleReviveCostAction`（fn）：pickMany＋cost.action：1体につき払うコスト（count を持つアクション）を times 倍したコストアクションを作る（BS48-049 等）
- `maxPayableReviveAction`（fn）：pickMany＋cost.action で最大何体ぶん払えるか（1..maxNeeded のうち unpayableReason が null の最大数）
- `startRevivePickManyPayAction`（fn）：pickMany＋cost.action の支払い本体。bodyIds.length 体ぶんのコストを pay 経由で支払い、
- `canPayOwnLifeOneToSelf`（fn）：cost.ownLifeOneToSelf（BS33-046-1・BS48-070・CB09-056）の支払い可否と支払い本体。
- `payOwnLifeOneToSelf`（fn）
- `canPayOwnLifeOneToTrash`（fn）：cost.ownLifeOneToTrash（F5253-14・BS52-055）：自分のライフのコア1個を自分のトラッシュに置く。
- `payOwnLifeOneToTrash`（fn）
- `kourinStackCandidates`（fn）：cost.kourinStack（BS40-052・CB08-032）で重ねられる手札の添字一覧。条件は無視できず（Q6415。
- `applyKourinStack`（fn）：cost.kourinStack の重ねる手順。待機（破壊・戻し）を解いて同じ状態で残ったあとに、
- `kourinStackFlashInternalHandler`（const）
- `canPaySourceCoresToTrash`（fn）：cost.sourceCoresToTrash の支払い可否と支払い本体（revive.ts・revivePickMany.ts・bounceStayChoice.ts で共用）。
- `paySourceCoresToTrash`（fn）
- `matchesRevivePhaseTurn`（fn）：破壊・消滅（revive.ts）と、手札・デッキ等へ戻るとき（bounceStayChoice.ts）で同じ判定を使う

## server/src/logic/reviveDrawCost.ts

- `canPayDrawOwnCost`（fn）
- `payDrawOwnCost`（fn）

## server/src/logic/reviveExhaustAny.ts

- `exhaustAnyCostCandidates`（fn）
- `applyExhaustAnyCost`（fn）

## server/src/logic/revivePickMany.ts

- `suspendBouncePickManyBodies`（fn）
- `askNextPickMany`（fn）：選択待ちを立てたら true（呼び出し元は destroyBatch フレームを積んで止まる）。
- `resolveRevivePickMany`（fn）：選択待ちへの応答。選択中はエラーなら選択待ちを残し、確定したら次の発生源へ進む（無ければ破壊バッチの再開に任せる）

## server/src/logic/revivePrompt.ts

- `queueReviveConfirm`（fn）：「破壊される代わりに復活**できる**」の確認を保留リストへ積む。
- `reviveConfirmSource`（fn）：確認の文と、画面が効果文を出すカード。残す効果を持つカードを頭に置く（残される側の名前と効果文を出していて、
- `suspendReviveConfirm`（fn）：「破壊される代わりに復活**できる**」の確認を**その場で**出す（保留リストに積まない）。
- `suspendReviveCostPick`（fn）：「フィールドに残る」のコストの「使う1体／1つ／1枚」を持ち主に選ばせる選択待ち。
- `suspendReviveLifeSoulChoice`（fn）：ライフからコアを外すコストの[ソウルコア]選択待ち（reviveCostPick.costOptions を再利用）。
- `suspendReviveVoidCoreDrawChoice`（fn）：F52A-6（Q23130）：破壊時の cost.voidOneToSelf / cost.voidOneToLife / alsoVoidCoreToReserve / also…
- `suspendReviveCostOption`（fn）：alsoFromTegamoto のコストで、破棄元（手札／手元のマジック名）を選ばせる。手元は同名を1つにまとめる

## server/src/logic/reviveReturnOpponent.ts

- `returnOpponentCostCandidates`（fn）

## server/src/logic/ruleProcessing.ts

- `settleRuleProcessing`（fn）：選択待ちで止まっている間・勝敗確定後は何もしない。

## server/src/logic/selfCoreVoidToll.ts

- `paySelfCoreToVoidToll`（fn）

## server/src/logic/selfHandGainReplace.ts

- `tryReplaceSelfHandGainWithLife`（fn）

## server/src/logic/setBurstAction.ts

- `doSetBurst`（fn）：バーストのセット（docs/design/BURST.md）。既にセット済みなら旧カードをトラッシュへ送ってから

## server/src/logic/setNexus.ts

- `doSetNexus`（fn）
- `trashDeployableIndices`（fn）：いまトラッシュから配置できるネクサスカードのインデックス列（GameView.trashDeployable。本人にだけ返す。F1012-22）

## server/src/logic/soulCore.ts

- `soulCoreIsAt`（fn）：ソウルコアが loc にいるか。soulCore === null（この対戦でソウルコアなし）なら常に false
- `soulCoreOnInstance`（fn）：instanceId の個体（スピリット/ネクサス）の上にソウルコアが載っているか
- `soulCoreInReserve`（fn）：リザーブにソウルコアがあるか（支払い・「リザーブの[ソウルコア]」効果の判定用）
- `moveSoulCoreAllowed`（fn）：moveSoulCore アクション（部品 D）が成立するか。from 省略＝どこにあってもよい（配列はOR）。
- `soulCoreInTrash`（fn）：トラッシュにソウルコアがあるか（「トラッシュの[ソウルコア]」効果・支払いの判定用）
- `stampSoulCorePlaced`（fn）：[ソウルコア]がこの個体に置かれた時点を刻む（#1348）。ソウルコアで働く継続効果が複数
- `moveSoulCore`（fn）：ソウルコアを to へ移す。**ポインタと数値の両方を書き換える関数**（案B-inside。ライフから外す takeLifeCores はポインタだけ）。
- `transferSoulCorePointer`（fn）：ソウルコアのポインタと写しだけを移す
- `normalReserveOf`（fn）：リザーブの通常コア数（「リザーブからコアを置く」等の候補数・通常コアだけの支払い能力の検証で使う）
- `reserveSoulCoreMustBePlaced`（fn）：リザーブから置くコア（remaining 個）が通常コアだけでは足りず、[ソウルコア]も置くことになるか。
- `normalTrashOf`（fn）：トラッシュの通常コア数（「トラッシュのコアを〜へ置く」効果の取り出し上限で使う）
- `fieldSoulCostLeftDenial`（fn）：手札の破棄や相手のリザーブで召喚コストを払い切ると、場の[ソウルコア]をコストに使う先が無い（初めからコスト0なら置くコアに読み替える）
- `normalCoresOn`（fn）：個体の通常コア数（覚醒等「通常コアを移す」操作の取り出し上限で使う）
- `placeSoulCoreOnSummoned`（fn）：召喚/配置した個体の維持コアとして[ソウルコア]を置く（2026-10-06 ユーザー確定）。
- `payCoresToTrash`（fn）：リザーブ（from を渡せばその個体の上）のコアをN個、持ち主のトラッシュに置く。通常コアから先に払い、足りなければ[ソウルコア]も所在ごと動かす。
- `wouldDepleteOf`（fn）：維持コア（Lv1）を下回っているか（消滅判定）。数値にソウルコアが含まれるため inst.cores と直接比較する。
- `wouldDeplete`（fn）：上の state + ownerPid 版（呼び出し側が pid しか持っていない場面で使う）
- `soulCoreLeavesField`（fn）：個体が場を離れるときのソウルコア退避（破壊・消滅・手札/デッキへ戻る・バーストへ）。
- `SoulCoreRemovalTarget`（型）
- `soulCoreInclusionDecision`（fn）：段4（§1.3・2026-10-05 確定「文言の有無にかかわらず一律に聞く」、SOULCORE.md §5・2026-12-16 方針「自分の効果でも同じ」）:
- `decksUseSoulCore`（fn）：2026-12-13 ユーザー決定：どちらかのデッキに効果文に「ソウルコア」を含むカードが1枚でもあれば、

## server/src/logic/soulCorePlaced.ts

- `SoulCorePlacedCause`（型）：置かれた原因。effect のときは、その効果の持ち主・種別・発生源個体も引数で渡す
- `moveSoulCoreWithTrigger`（fn）：ソウルコアを to へ移し、実際に置かれた（元の場所と違う）ときは soulCorePlaced を発火する。
- `fireSoulCorePlaced`（fn）：置かれた出来事だけを発火する。【覚醒】のように、移動の後に通常コアの移動や

## server/src/logic/soulCoreReserveSummon.ts

- `ownSoulCoreToReserveHandItems`（fn）：自分のリザーブに[ソウルコア]が置かれたとき、手札にある ownSoulCoreToReserve を列用の項目にして返す。
- `ownSoulCoreToReserveCollectedTriggers`（fn）：破壊確定・バウンス確定など、CollectedTrigger の列に並べる形へ変換する
- `resolveOwnSoulCoreToReserveHandItems`（fn）：離脱・コア除去・創界神など、fieldEvent の外でリザーブへ[ソウルコア]が移ったときの入口。
- `resolveOwnSoulCoreToReserveHandler`（fn）

## server/src/logic/spiritTriggerNegate.ts

- `SpiritTriggerNegateKind`（型）
- `SpiritTriggerNegateStamp`（型）
- `markSpiritTriggerNegateDeclined`（fn）
- `cleanupSpiritTriggerNegateTokens`（fn）：続きのフレームや選択待ちに残っていない token の記録を GameState から掃除する
- `stampSpiritTriggerNegate`（fn）
- `getSpiritTriggerNegateStamp`（fn）
- `forwardSpiritTriggerNegate`（fn）
- `forwardSpiritTriggerNegateSeq`（fn）
- `unstampSpiritTriggerNegate`（fn）
- `TriggerNegateSourceInfo`（型）
- `applySpiritTriggerNegate`（fn）
- `offerSpiritTriggerNegate`（fn）：resolveAction の入口で呼ぶ。

## server/src/logic/state/braveComposite.ts

- `braveCompositeOf`（fn）：ブレイヴ群がホストへ足すぶん。合体条件の確かめ直しが「そのブレイヴを除いた」ホストを作るときにも使う

## server/src/logic/state/braveSymbolByHost.ts

- `zeroBraveSymbolByHost`（fn）

## server/src/logic/state/colorOverride.ts

- `applyColorOverrides`（fn）

## server/src/logic/state/continuous.ts

- `recordTimed`（fn）：期間つき効果を一覧に記録する（docs/design/TIMED_EFFECTS.md）。一覧への追加はここだけにし、記録したら必ず個体の写しを作り直す
- `consumeNextAttackTimedEffects`（fn）
- `recordPlayerRule`（fn）：pid にこのターンの間の制約を掛ける（効果の中の「さらに、このターンの間〜」から書く）
- `recordBp`（fn）：1体を BP+（このターン／このバトルの間）。ownerPid＝効果を出した側
- `refreshLevelAsOverrides`（fn）

## server/src/logic/state/continuousConditions.ts

- `symbolAddGrantConditionMet`（fn）：kind:"symbolAddGrant" の condition 判定（#1523 PR4）。末尾の網羅検査で、型に軸を足して
- `symbolFixConditionMet`（fn）：kind:"symbolFix" の condition 判定（BS35 F12）。末尾の網羅検査で、型に軸を足して判定を書き忘れると型検査が落ちる
- `levelAsConditionMet`（fn）：kind:"levelAs" の condition 判定（#1523 PR4）。末尾の網羅検査で、型に軸を足して判定を
- `applyEffectStopSymbolsZero`（fn）：C13B-3（CB13-078）：effectStop の symbolsZero:true 分を symbolsZeroContinuous に書き戻す
- `placeNameContainsAs`（fn）：C13B-14（CB13-079）：期間つき「カード名に nameContains を含むものとして扱う」をプレイヤー対象で登録する
- `applyTimedNameContainsAs`（fn）：C13B-14（CB13-079）：プレイヤー対象の期間つき nameContainsAs（zones に "field" を含む）を場のスピリットの namesAsContinu…

## server/src/logic/state/continuousSnapshot.ts

- `LevelAsSnapshot`（型）：Lv 扱い（levelAsContinuous）と色の付与（colorsAsContinuous／
- `levelAsSnapshot`（fn）
- `levelAsSnapshotEqual`（fn）

## server/src/logic/state/coreFloorPay.ts

- `coreFloorPayApplicable`（fn）：この個体へのこの除去に coreFloorByPay が効くか（エントリが有効で、払えて、この除去でLv1コストを下回る）。
- `revealFloorPayCard`（fn）：見せるコストの支払い（手札の1枚を見せる。移さず lastMoved に載せる）。revealHandCard ハンドラと同じ中身
- `coreFloorPayFor`（fn）：床の値（Lv1コスト）を返す。対話の確認（removeCores アクション）を通った答えは answer で受け取る。

## server/src/logic/state/exhaust.ts

- `recordCorePlaced`（fn）：コアを置いた履歴を記録する（召喚時の維持コア配置は呼ばない Q11719）。
- `checkExhaustOnCoreChange`（fn）
- `exhaustSpirit`（fn）：スピリットを疲労させる唯一の入口。すでに疲労していれば何もしない（誘発も起きない）。
- `exhaustNexus`（fn）：ネクサスを疲労させる入口（スピリットの exhaustSpirit に対応）。ネクサスの疲労は経路が散っていたので、
- `heavyExhaustSpirit`（fn）：重疲労させる唯一の入口。回復状態からでも直接重疲労になる（疲労を経由するので「疲労したとき」の誘発は起きる。
- `refreshSpirit`（fn）：スピリットを回復させる唯一の入口。すでに回復状態なら何もしない（誘発も起きない）。
- `fireRefreshedSideEvents`（fn）：陣営で数える回復イベント。リフレッシュステップでは回復が同時なので、陣営ごとに1回だけ呼ぶ
- `fireExhaustedTriggers`（fn）：「スピリットが疲労したとき」のフィールドイベント発火。
- `exhaustedEvents`（fn）：疲労で発火するフィールドイベントの一覧（発火する側・イベント・付帯情報）。アタック宣言はこれを同時発揮の列に積む（attackDeclared.ts）
- `isRefreshBlockedByMark`（fn）：スクルディア：相手のスピリットから「回復できない」と指定されていて、

## server/src/logic/state/exhaustPrevent.ts

- `EXHAUST_PAY_LABEL`（const）
- `ExhaustPreventCause`（型）：疲労させる効果の発生源（確認をまたいで再開するときも入口の耐性判定に同じ情報が要る。#1641）
- `preventExhaustByPay`（fn）：true＝この疲労は呼び出し元では進めない（防いだ、または答えが出るまで保留した）。

## server/src/logic/state/fieldZoneCheck.ts

- `fieldZoneOf`（fn）：カードの種類ごとの、場の置き場。合体していないブレイヴはスピリット状態としてスピリットの置き場に入る
- `checkFieldZones`（fn）

## server/src/logic/state/ignoreEffectLevel.ts

- `applyIgnoreEffectLevel`（fn）

## server/src/logic/state/negatedUnbounceable.ts

- `withoutNegatedUnbounceable`（fn）

## server/src/logic/state/playerRuleContinuous.ts

- `applyTimedSymbolsZero`（fn）

## server/src/logic/state/profileAs.ts

- `applyProfileAsGrant`（fn）

## server/src/logic/state/stealOpponentSymbols.ts

- `applyStealOpponentSymbols`（fn）

## server/src/logic/state/timedCardSwap.ts

- `clearCardSwapTimedEffects`（fn）：印の無い記録（「このターンの間」など）は残す

## server/src/logic/state/timedSymbols.ts

- `applyTimedSymbolSets`（fn）
- `applyLiveTimedSymbolAdds`（fn）：盤面が変わるたびに数え直す期間つき symbolAdd（liveCounter。F30-13・BSC30-X01 Q12149・Q12150）。

## server/src/logic/state/vanishSave.ts

- `vanishSaveApplicable`（fn）：この個体へのこの除去に効く vanishSaveByPay（この除去で維持コアを割り、払えるもの）。removeCores アクションの確認に使う
- `VanishPayAnswer`（型）
- `vanishSaveFor`（fn）：消滅の直前（coreRemoval.ts の wouldDeplete の地点）で呼ぶ。true＝コアを置いて回復状態で残る（消滅しない）

## server/src/logic/stepEnd.ts

- `discardWaitingEffectsForStepEnd`（fn）：ステップ終了で捨てる解決待ち効果。提示済み【ゼロカウンター】は失わず手札に戻す。
- `transitionAfterStepEnd`（fn）
- `endCurrentStepHandler`（const）
- `endCurrentStepTransitionHandler`（const）

## server/src/logic/stepTriggers.ts

- `matchesBattleWinnerCondition`（fn）：battleWon の勝者側の絞り込み条件（winner* ほか）。
- `fireBattleWonTriggers`（fn）
- `STEP_LABELS`（const）：ステップ誘発のログに出すステップ名。「どのステップの効果として発動したか」を示す
- `fireStepTriggers`（fn）：指定ステップに到達したときの誘発（ネクサス・スピリット共通）を、
- `bpWatched`（fn）：BP0到達・BP到達の観測が要るカードが場にいるか（fireBpReachedTriggers と ensureBpSeen の共有判定）
- `ensureBpSeen`（fn）：handleAction の実行前に呼ぶ：前回値がまだ無い（盤面を設定した直後の最初の操作）とき、
- `fireBpReachedTriggers`（fn）：「BPがN以上になった時」（event: "ownSpiritBpReached"）：handleAction が1操作を解決しきった地点で呼ぶ。
- `battleBp`（fn）：果て無き地平線Lv1（kind:"battleBpAsLevel"）：バトルのBP比較のときだけ、指定レベルのスピリットが

## server/src/logic/summon.ts

- `SummonZone`（型）：F9：summon{from:"hand"} の候補の置き場。既定は手札だけ。
- `summonZones`（fn）
- `summonZoneCards`（fn）
- `SUMMON_ZONE_LABEL`（const）
- `startSummonBatch`（fn）：効果で複数体を同時に召喚するあいだは、召喚時効果を後回しにする（RESUME_STACK §6.2）
- `deployWithSummonBatch`（fn）：まとめて召喚している途中に、効果で同時に配置した創界神ネクサス。配置の誘発を全員が出そろうまで待たせ、同時に召喚したカードでは《神託》で置けないようにする（Q626）
- `fireOracleOnSummon`（fn）：召喚の誘発を起こさない召喚（noSummonEffects・tensho:"asIfDone"）でも、《神託》は召喚時効果ではないので発揮する
- `flushSummonBatch`（fn）：全員を場に出し終えたら召喚時効果をターンプレイヤーが選んだ順に発揮する。2体以上なら《神託》はここで1回だけ集める（Q627）
- `resolveSummonBatchSequences`（fn）
- `countSummonThisTurn`（fn）：このターンの召喚回数を1つ進め、その召喚が何回目かを返す（BS31-091-1。スピリット・アルティメット・
- `fireSummonSequence`（fn）
- `collectSummonTriggerItems`（fn）：召喚時の誘発（自身の『召喚時』・付与された『召喚時』・場の「召喚されたとき」・手札誘発）を items へ集める。
- `finishSummonSequence`（fn）：召喚の後半。段ごとに進め、選択待ちが立ったら続きの段を積んで止まる（以前は止まらずに走り、選択の上書き・順序の逆転が起きた。#437 F5）
- `summonFreeFromHandIndex`（fn）
- `summonFreeFromTegamotoIndex`（fn）：F9：手元からの効果召喚。実行部は手札版と共通で、置き場だけが違う
- `summonFreeFromTegamotoFaceDownIndex`（fn）：W49-19：裏向きの手元からの効果召喚（BS49-CP01）
- `summonFreeFromTrashIndex`（fn）：summonFromTrashFree 共通の召喚実行部：summonFreeFromHandIndexのトラッシュ版。
- `fchangeCostAs`（fn）：summon{from:"hand"} の候補判定（色・系統・コスト等の絞り込み＋payCost指定時の支払い可否）。
- `summonFromHandFreeCandidateMatches`（fn）
- `summonPayable`（fn）：効果による召喚を、置くコアの数を聞かずに払えるか（支払い元の指定があればそれで、無ければ summonPayPlan のおまかせで）。
- `canPayKourinOriginSummon`（fn）：煌臨元カードを有償（EffectPay）で召喚できるか（候補の絞り込み用。S1・BS46-036）
- `summonFreeFromKourinOrigin`（fn）：煌臨元カードを召喚する（N1 dest:"summonFree"／S1 dest:"summon"）。

## server/src/logic/summonCores.ts

- `summonPayPlan`（fn）：効果による召喚の「払えるか」と「おまかせの払い方」は、すべてこれを通す（選択肢・召喚できるかの判定・自動の支払いの基準を揃える。#437 R9-2）。
- `summonCoreOptions`（fn）：置けるコアの数の選択肢。ボイドの通行料（BS22-012）はリザーブから払うので、リザーブが足りなければ候補なし
- `summonCoreLabel`（fn）
- `askSummonCores`（fn）：Lv が2つ以上選べる、またはリザーブだけでは足りないとき、支払い待ち（effectCostPay）を立てて true。
- `sourceKeepOf`（fn）：summon / moveCards の sourceKeepLevel（発生源の維持 Lv）を、支払い計画が読む下限に解く。

## server/src/logic/summonCostRules.ts

- `consumeSummonCostSetOnce`（fn）：召喚の宣言で対象が決まる（Q4458）ので、該当するカードを召喚した時点で使い切る
- `consumeSummonPayByNexusExhaust`（fn）：ネクサスを疲労させて払ったら、その1枚で使い切る（Q25255）
- `consumeHandCostDelta`（fn）
- `summonExtraDiscardPlan`（fn）：summonExtraDiscard／flashSummonFromHand(discardHandCost)：破棄する手札のインデックス（召喚するカード自身・コストの手札破棄で使…
- `summonExtraExcludeCandidates`（fn）：summonExtraExclude（CB06-041 Q13349・Q13350）：召喚の追加コストとしてトラッシュからゲームから除外できる候補のインデックス
- `summonExtraExcludePlan`（fn）：summonExtraExclude（CB06-041 Q13349・Q13350）：召喚の追加コストとしてトラッシュからゲームから除外するカードのインデックス。
- `askSummonExtraExcludeChoice`（fn）：効果による召喚で summonExtraExclude を持つカードを出すとき、対話ありで候補に選ぶ余地があれば1枚ずつ選ばせる
- `noteSummonExtraExclude`（fn）
- `applySummonExtraExclude`（fn）：summonExtraExclude の実行：降順のインデックス列に従ってトラッシュから除外し、ログを残す
- `applyAutoSummonExtraExclude`（fn）
- `settleSummonExtraCostAnswer`（fn）：効果による召喚の追加コスト（トラッシュの除外 → 手札）の共通の入口。支払いとカードの移動より前に
- `askSummonExtraCosts`（fn）
- `paySummonExtraCosts`（fn）：removedTrashIndex／removedHandIndex＝召喚するカード自身を先に抜いた位置（後ろの添字を1つ詰める）

## server/src/logic/summonEffectTakeover.ts

- `stampSummonEffect`（fn）：unstamped＝載せる前の action。効果の通知（effectNotice）とボイドの効果の繰り返し（voidCoreEffectRepeat）は、カードデータの acti…
- `TakeoverSource`（型）
- `offerSummonEffectTakeover`（fn）：戻り値：このまま解決する action（載せてあった印は外す）。null＝割り込みを聞いている、または引き取られたので解決しない
- `applySummonEffectTakeover`（fn）

## server/src/logic/summonExhaust.ts

- `settleSummonExhaust`（fn）："suspended" は選択待ちが立って、続きを再開スタックへ積んだ（呼び出し側はそのまま戻る）

## server/src/logic/summonFreeWindow.ts

- `FreeSummonContext`（型）
- `freeSummonSubjects`（fn）
- `collectFreeSummonWindowItems`（fn）：無償召喚・0コスト召喚に割り込む効果（BS41-069・BS44-060・BS44-079・【ゼロカウンター】・P19-13等）を1か所で集める。
- `resolveFreeSummonWindowItems`（fn）

## server/src/logic/summonGate.ts

- `SummonAttempt`（型）
- `placeDenial`（fn）：ネクサスを場へ出す入口の禁止の問い合わせ（コストを支払わずに配置する効果が、配置の前に呼ぶ）。
- `summonConditionIgnoreExhaustSources`（fn）：発生源を疲労させることで召喚条件を無視できる発生源（SD36-005）。条件を満たしている・条件が無いときは空
- `askSummonConditionExhaustChoice`（fn）：召喚条件を疲労で無視できる発生源が2つ以上あるとき、どれを疲労させるか選ばせる
- `resolveAskedSummonConditionExhaustChoice`（fn）：選択待ちからの再開で、答えを運べる形に直す。選んだ発生源がもう候補でなければ
- `askSummonConditionExhaustPick`（fn）：プレイヤー自身の召喚操作（手札／トラッシュ）用。答えを持って元の操作をやり直す
- `summonConditionExhaustChosenId`（fn）
- `paySummonConditionIgnoreByExhaust`（fn）：召喚条件を発生源の疲労で無視する支払い（SD36-005）。候補は宣言時点で掴み、
- `summonConditionMet`（fn）：召喚条件の判定。支払いでコアが尽きて条件のスピリットが消えても、宣言時に満たしていれば召喚できる（Q487）ので、
- `summonConditionIgnoreNeedsSoulCore`（fn）：通常の召喚条件を満たさず、支払いに[ソウルコア]を含める summonConditionIgnore（BS34-002-1 等）でだけ
- `summonDenial`（fn）

## server/src/logic/summonHandCost.ts

- `summonHandCostNeed`（fn）
- `summonHandCostCandidates`（fn）
- `putSummonExtraCost`（fn）：手札から抜き終えたカードを、追加コストの行き先へ置く
- `applySummonHandCost`（fn）：効果による召喚の支払い。indices 省略時は条件に合う手札の末尾から選ぶ
- `askSummonHandCostChoice`（fn）：効果による召喚で、払う手札に選ぶ余地があれば1枚ずつ選ばせる

## server/src/logic/summonInstance.ts

- `summonRestBlocked`（fn）：疲労状態で召喚することを選べない個体（異魔神ブレイヴ・回復状態で召喚する効果が優先する召喚）
- `createSummoned`（fn）：「疲労状態で召喚する」は「疲労する」ではないため exhaustSpirit を経由しない（ownSpiritExhausted は発火しない。Q20431）。

## server/src/logic/summonMillCost.ts

- `millForSummonCost`（fn）
- `EffectSummonMillResult`（型）
- `askSummonMillCount`（fn）：効果召喚でコストを支払うとき、任意デッキ破棄の枚数を選択待ち（kind:"option"）または非対話既定値で確定する（Q5530）
- `checkMillSummonPayable`（fn）：デッキ破棄中の割り込みでコストやコアが変わった場合、消滅させてでも払えるなら続行、不可なら手札に残して中止（Q5528・Q5529）
- `paySummonWithMillFallback`（fn）

## server/src/logic/summonOnOpponentAction.ts

- `opponentVanishedByOwnEffectHandItems`（fn）：自分のスピリットの効果で相手のスピリット/アルティメットが消滅したとき、
- `opponentKourinEffectResolvedHandItems`（fn）：相手の『このスピリットの煌臨時』効果が発揮したとき（finishSummonEffect の S3 通知と同じ時点。BS45-040-1・Q7356）。
- `opponentEndStepHandKourinItems`（fn）：ステップ開始時に手札にあった分だけ集める（そのステップで引いた分は使えない。Q12160）。
- `opponentEffectSpiritSummonedHandMagicItems`（fn）：相手の効果でスピリットが召喚されたとき、手札の「コストを支払わずに使用できる」マジックすべて（BS43-090-1）。
- `ownSpiritLeftByOpponentHandMagicItems`（fn）：指定系統を持つ自分のスピリットが相手によってフィールドを離れたとき（離れた後。割り込みではない。Q26678）、
- `resolveOwnSpiritLeftByOpponentHandMagic`（fn）
- `ownLifeLostByOpponentHandMagicItems`（fn）
- `opponentKaihouActivatedHandMagicItems`（fn）：F52B-11（BS52-076・Q25701〜Q25702）：相手が効果名に「界放」を含む効果を発揮したとき（コア移動0個でも可）、
- `opponentSpiritAttackedHandMagicItems`（fn）：C13B-11（CB13-076・Q26312）：相手のスピリットがアタックしたとき、アタック時効果より先にただちに無償使用できる手札マジック
- `resolveHandFreeMagicAsk`（fn）：手札の無償使用マジック1枚分の任意確認。使う場合は resolveHandFreeMagic ハンドラ（magic/effectUse.ts）が使用手続きへ進める
- `useHandFreeMagic`（fn）：手札の無償使用マジックを使う（使用の制限を受け、無効化・使用時の誘発も通常の使用と同じ）
- `resolveHandFreeMagicHandler`（const）
- `opponentBraveSummonedHandItems`（fn）
- `opponentBattlerSummonedOrKourinedHandItems`（fn）
- `opponentBattlerSummonedOrKourinedHandExtraItems`（fn）
- `opponentSpiritFreeSummonedHandItems`（fn）：バースト効果以外で相手がコストを支払わずにスピリットを召喚したとき、手札の「ただちに召喚できる」すべて（BS41-069・Q6600）。
- `opponentBurstActivatedHandItems`（fn）：相手のバースト発動後（効果解決終了後。Q11697）、手札の「コストを支払わずに召喚できる」すべて（1枚ずつ列に並ぶ）。
- `presentSoulCoreTrashedHandCards`（fn）：相手の[ソウルコア]が相手のトラッシュに置かれたとき、派生効果の解決前に手札の該当カードを提示する（BS34-X03-1・Q5740）
- `soulCoreTrashedHandItems`（fn）：相手の[ソウルコア]が相手のトラッシュに置かれたとき、手札から召喚できるカードすべて（BS34-X03-1・Q5733）
- `presentSoulCoreTrashedHandCardsForPids`（fn）
- `resolveSoulCoreTrashedHandItems`（fn）
- `resolveSoulCoreTrashedAfterEffectHandler`（const）：効果・起導・召喚などの出口で、派生効果の前に手札の該当カードを提示し、派生効果解決後に召喚する（Q5740）
- `queueSoulCoreTrashedAfterEffect`（fn）：効果の途中で中断したとき、その効果の最後のフレームの後ろに resolveSoulCoreTrashedAfterEffect を積む（既存フレームがあれば trashedPids…
- `takeQueuedSoulCoreTrashedPids`（fn）：効果が最後まで終わった側で、同じ effectId の積み済みフレームを取り除いてその trashedPids を返す
- `OpponentBattlerAttackedCandidate`（型）：アタック宣言時点で確定した、相手アタック誘発召喚（opponentBattlerAttacked）の候補1枚分。
- `opponentBattlerAttackedCandidates`（fn）
- `opponentBattlerAttackedItems`（fn）：宣言時点で確定した候補をアタック時効果の列の項目にする。支払えない候補は列に入れない
- `ownBurstDiscardedHandItems`（fn）：セットしている自分のバーストが相手によって破棄されたとき、手札／トラッシュの
- `opponentSummonedWithoutPayingHandItems`（fn）：相手がバースト効果以外で1コストも支払わずにスピリットを召喚したとき、手札／トラッシュの

## server/src/logic/summonPayOff.ts

- `validateSummonPayOff`（fn）：validateSummon 向け：payOffInstanceId の妥当性検証と選択肢の解決
- `payOffDestroy`（fn）：破壊は召喚コストの支払いの一部（コスト計算は支払い前の盤面で済んでいる）。コアは通常の破壊どおりリザーブへ戻る

## server/src/logic/summonPayPlanning.ts

- `SummonPayPlan`（型）
- `SummonPayPlanInput`（型）
- `planSummonPayment`（fn）
- `executeSummonCorePay`（fn）
- `decideSummonSoulMaintain`（fn）

## server/src/logic/summonPlacement.ts

- `checkBraveHostAsk`（fn）：ブレイヴがスピリット状態で場に出る直前の検査（BS_DEBUG_CHECKS=1 のときだけ記録する）。
- `placeSummonedOnField`（fn）

## server/src/logic/summonPrelude.ts

- `SummonPreludeResolution`（型）：召喚前の疲労に対する「コストを払って防ぐ」確認の途中経過（state に置かず action / 引数で運ぶ）
- `validateSummonPreludeAndCost`（fn）：validateSummon 向け：payOff・summonPrelude の検証・破壊返還コア・assist 前の基本コスト計算をまとめる
- `prepareSummonPreludeBeforeMove`（fn）：盤面を動かす前に、summonPrelude で疲労させる相手がコストを払って防げるかを確認し、
- `resolvePreludeDiscardCardIds`（fn）：召喚コスト支払い直前に、選んだ preludeTargets の破壊・疲労を解決する（破壊は同時）。
- `executeSummonPreludes`（fn）
- `FREE_PRELUDE_OPT_PAY`（const）
- `FREE_PRELUDE_OPT_SKIP`（const）
- `askFreeSummonPrelude`（fn）：効果による手札召喚の共通入口（summonFreeFromHandIndex）向け：onFreeSummon:"ask" の summonPrelude を確認する
- `resolveFreeSummonPreludeStep`（fn）：freeSummonPreludeStepInternal の再開処理：確認承諾後に相手の創界神ネクサスからコア配分を選び、召喚を再開する

## server/src/logic/summonSurcharge.ts

- `surchargeOwed`（fn）：batch＝1つの効果で複数体を同時に召喚している（召喚は1回なので余分も1回）。単発の召喚は毎回払う。
- `canPayFreeSummonSurcharge`（fn）：余分に加えて、続けて置くコア（extraNeeded）も賄えるか。余分が無いときは従来どおりリザーブだけで見る
- `payVoidToll`（fn）：召喚するカードに掛かるボイドの通行料を払う（リザーブから引くだけ。トラッシュには数えない）。払えなければ何もせず false。
- `payFreeSummonSurchargeKeeping`（fn）：余分を払い、置くコア（maintain）のうちフィールドのコアで賄えた数と、
- `payFreeSummonSurcharge`（fn）：払えたら true（置くコアは考えない。余分が無い・同じ召喚で払済みも true）。払えないときは何も動かさず false
- `CostPayOptions`（型）：対話中で支払い元を選べる場面なら、コストの支払い待ち（effectCostPay）を立てて true を返す。
- `askCostPay`（fn）
- `askSurchargePay`（fn）：無償召喚の余分の支払い待ち。resume には余分を払い済みとして扱う続きを渡す。
- `paySummonBurstDiscardToll`（fn）：F51-15（BS51-034）：相手がトラッシュからスピリットカードを召喚するとき、召喚する側のバースト1つを破棄する通行料。

## server/src/logic/targetNegate.ts

- `opponentSpiritExhaustCandidates`（fn）：pay.kind:"opponentSpirit" の候補：カード名 excludeName 以外の、回復状態で疲労させられる相手のスピリット。
- `payOpponentSpiritExhaust`（fn）：pay.kind:"opponentSpirit" の支払い実行。コストとして疲労させるが、発生源自身の効果のコストなので
- `braveSwapHostBraves`（fn）：targetNegateByBraveSwap（F1012-30・CB12-023）：発生源に合体しているブレイヴの一覧
- `braveSwapTegamotoCandidates`（fn）：targetNegateByBraveSwap：手元（表向きのみ・裏向き不可）にある、このスピリットに合体できるブレイヴカードの添字一覧（Q14078）
- `executeBraveSwapNegate`（fn）：targetNegateByBraveSwap の支払い＋入れ替え実行。召喚ではないため『召喚時』も「召喚したとき」も起きず、追加コアも置かない（Q14082・Q14083）
- `targetNegateKourinCandidates`（fn）：targetNegateByKourin（F0911-18・CB09-064）：対象になった自分のスピリットに手札から《煌臨》できるカード一覧。
- `executeKourinNegate`（fn）：targetNegateByKourin の実行。重ねる処理は doKourinByMode（stackKourin）を通し、
- `tryPayableTargetNegate`（fn）：コスト払い耐性（手札破棄／自身疲労）の適用判定。対話中は事前に聞いた答え（state.payNegateDecision）を読むだけ
- `askTargetNegateIfNeeded`（fn）：対話中に守る側へ「コストを払って効果を受けないか」を聞く。聞いて中断したら true

## server/src/logic/targetProtectSummon.ts

- `ProtectSummonOffer`（型）
- `RedirectOtherOffer`（型）
- `protectSummonHandCandidates`（fn）：対象になった自分のスピリット（耐性で受けない個体は除く：Q21007）に対して、手札から召喚できる targetProtectSummon 候補を収集する
- `handRedirectOtherCandidates`（fn）：C13A-11（CB13-036 フォビドゥンガンダム・Q14169〜Q14173）：自分のスピリットがコスト minSourceCost 以上の相手の効果の対象になるとき、
- `askTargetProtectSummon`（fn）
- `askHandRedirectOther`（fn）
- `resolveTargetProtectChoice`（fn）
- `runTargetProtectStep`（fn）

## server/src/logic/targeting.ts

- `targetableSpirits`（fn）：対象の候補にするスピリット・ネクサス。待機中のカードは待機の出来事で誘発した効果の対象にだけなる（waiting.ts canBeTargeted）。
- `targetableNexuses`（fn）
- `pickEnemyCandidates`（fn）：相手スピリットから BP <= maxBp かつ extraPredicate を満たすものをすべて集める
- `pickAnySideCandidates`（fn）：「自分か相手のスピリット1体」を対象にする効果（action.anySide）の候補列挙。
- `pickAnySideByBp`（fn）：「自分か相手のスピリット1体」を対象にする効果（action.anySide）の自動選択（非対話時）で使う共通ロジック。
- `pickEnemyByBp`（fn）：相手スピリットから BP <= maxBp かつ extraPredicate を満たすものの中で
- `pickEnemyLowestCost`（fn）：destroy.lowestCost（BS12-084マーキュリーゴブレット）：相手スピリットからコスト最小のものを1体選ぶ
- `tryInteractiveTargetChoice`（fn）：interactiveTargets 有効時、count で複数体を処理するアクション（destroy/exhaust/destroyExhausted/
- `tryInteractiveCardChoice`（fn）：tryInteractiveTargetChoice のカード版：interactiveTargets有効時、count等で複数回に分けて
- `pickOwnKeywordTarget`（fn）：grantKeyword 共通の対象選択：自分のスピリットのみが対象（targetInstanceId は自分側のみ有効）。
- `requestActivationConfirm`（fn）：「〜できる」（EffectDef.triggered.optional）の発動確認。
- `requestChoice`（fn）：選択を要するアクションの共通ヘルパー。候補が0件なら不発、1件なら即座に解決、
- `requestUpToChoice`（fn）：「N体まで／Nつまで」（0〜N の好きな数を選べる）用の選択発行。requestChoice と違い、
- `requestCardChoice`（fn）：requestChoice の kind:"card" 版：自分の手札／トラッシュのカードから選ばせる共通ヘルパー。

## server/src/logic/tegamotoLifeGuard.ts

- `HandLifeGuardThenPay`（型）
- `EffectLifeGuardResult`（型）
- `withoutGuardDecided`（fn）：守り方の判定済みの印を外す。手札のマジックを使った後（usedMagic）に、呼び出し側が同じ効果を最初からやり直すときに使う
- `tegamotoLifeDamageGuardDecision`（fn）：効果で targetPid のライフが減る直前に呼ぶ。
- `tryTegamotoLifeDamageGuard`（fn）：非対話の一括ループ用（voidGainedCores）
- `AttackLifeGuardResult`（型）
- `attackLifeDamageGuardDecision`（fn）：相手のアタックで defenderPid のライフが減る直前に呼ぶ（battleResolve.ts）。
- `resolveAttackLifeDamageGuardChoice`（fn）：アタックによるライフ減少の置換ガード選択からの再開用（battleResolve.ts）。
- `finishHandLifeGuardThenPay`（fn）：ライフ減少が上限に抑えられた直後に呼ぶ。選択待ち中なら resumeStack に積み、そうでなければ即座に実行する
- `handLifeGuardThenPayHandler`（const）：beforeOwnLifeDamagedFromHand（BS38-073 / G47-8 BS47-040）で手札から破棄した直後、コストを支払ってフラッシュ/メイン効果を発揮ま…
- `freeMagicOnLifeLossUseHandler`（const）
- `lifeGuardPlaceSelfOnFieldHandler`（const）
- `finishLifeLossRevealExcludeHandler`（const）

## server/src/logic/tegamotoSummon.ts

- `doSummonFromTegamoto`（fn）

## server/src/logic/tenseiHandSummon.ts

- `opponentKourinedHandItems`（fn）：BS52-058-1：相手が《煌臨》したとき。『煌臨時』と同じ列（kourinExtraItems）へ、相手の手札から並べる（Q8240）
- `flippedHandItems`（fn）：BS52-X05-1（転醒側）／BS53-X01-1：自分のカードが転醒したとき。条件は転醒前の面で見る（Q8267・Q8417）。
- `countIncreasedHandItems`（fn）：BS52-XX01〜03-1：自分のカウントが増えたとき。転醒が原因なら flip.ts の同じ列、
- `leftByOpponentHandItems`（fn）：BS52-X05-1（場離れ側）：系統 family の自分のスピリットが相手によって場を離れたとき。
- `opponentLifeLostHandItems`（fn）：C13A-10（CB13-035 レイダーガンダム）：相手のライフが減ったとき opponentLifeAtMost 以下なら手札から召喚できる
- `opponentHandAddedHandItems`（fn）：C13A-10（CB13-037 カラミティガンダム）：相手のブレイヴ/ネクサスの効果で相手の手札が増えたとき手札から召喚できる
- `ownDestroyedByOpponentHandItems`（fn）：C13A-10（CB13-038(A) ジャスティスガンダム）：指定系統の自分のスピリット/ネクサスが相手によって破壊されたとき手札から召喚できる
- `attackLifeLostHandItems`（fn）：C13B-16（CB13-X05 アルケーガンダム）：スピリットのアタックによって自分か相手のライフが減ったとき手札から召喚できる
- `anySpiritDestroyedHandItems`（fn）：C13B-16（CB13-X05 アルケーガンダム）：スピリットが破壊されたとき手札から召喚できる
- `hasDestroyedWaitingBraves`（fn）
- `returnAllDestroyedBravesToHand`（fn）
- `ownBraveDestroyedByOpponentHandItems`（fn）：C13B-18（CB13-XX01 ユニコーンガンダム［覚醒］）：指定系統の自分のブレイヴが相手によって破壊されたとき、すべて手札に戻して召喚できる
- `ownNexusDestroyedHandItems`（fn）：C15B-4（CB15-048）：自分のネクサスが破壊されたとき手札から召喚できる
- `ownBraveOrNexusDestroyedByOpponentHandItems`（fn）：C16A-9（CB16-020-1）：onlyColor 1色の自分のブレイヴ/ネクサスが相手によって破壊されたとき、手札/手元から召喚できる。

## server/src/logic/trashFieldMagicReturn.ts

- `notifyOwnFieldMagicPlacedTrashReturn`（fn）

## server/src/logic/trashOnNameSummoned.ts

- `tryTrashSummonOnNameSummoned`（fn）：トラッシュにあるカード自身の効果（kind:"trashSummonOnNameSummoned"）。
- `resolveTrashSummonNameTrigger`（fn）
- `hasTrashSummonTrigger`（fn）：段2〜3の誘発元がトラッシュにあるか（無いのに列へ積むと、順番を聞く件数が増えるため）
- `hasTrashKourinReturnTrigger`（fn）：《煌臨》したときに戻るトラッシュのカード（kind:"trashReturnOnNameSummoned"、on に "kourin" を含む）があるか
- `returnTrashOnNameSummoned`（fn）：トラッシュにあるカード自身の効果（kind:"trashReturnOnNameSummoned"）。既定はすべて強制で戻り、optional:true は1枚ずつ確認する（Q20…

## server/src/logic/trashReturnOnBattleWon.ts

- `collectTrashReturnOnBattleWon`（fn）

## server/src/logic/trashReturnOnDestroyed.ts

- `returnTrashOnOwnKeywordSpiritDestroyed`（fn）

## server/src/logic/trashReturnOnEvent.ts

- `TrashReturnEvent`（型）
- `collectTrashReturnOnEvent`（fn）

## server/src/logic/trashSummon.ts

- `TrashSummonOptions`（型）
- `validateTrashSummon`（fn）
- `trashSummonPayment`（fn）：支払い指定の候補を組み立て、validateTrashSummon を通る最初のものを返す（無ければ null）。
- `trashSummonableIndices`（fn）：いま召喚できる自分のトラッシュのインデックス列（GameView.trashSummonable。本人にだけ返す）
- `doTrashSummon`（fn）

## server/src/logic/triggeredCondition.ts

- `TriggeredConditionCtx`（型）：出来事の事実。渡されない経路では undefined＝その事実は無い、として判定する。
- `instSummonedFrom`（fn）：発生源（または self）の召喚元が一致するか（triggered.condition と IfCond の双方で共用）
- `triggeredConditionMet`（fn）：src＝その効果エントリを持っているカードの個体（合体中のブレイヴのこともある）。

## server/src/logic/triggers.ts

- `summonedByBurst`（fn）
- `fireSummonTrigger`（fn）：『このスピリットの召喚時』効果の発火。解決中だけ GameState.resolvingSummonTriggerPid を立て、
- `hasGrantedSummonTrigger`（fn）：付与された『召喚時』（継続付与・この個体への一時付与）があるか。効果の中の召喚で、誘発しない件を列に積まないための先読み
- `revertOncePerTurn`（fn）：「ターンに1回」の消費を戻す（発揮しなかったと分かったとき）。GameEngine の revertActivatedUse の誘発版
- `revertDestroyGroupUsage`（fn）：同時破壊グループの「使った」印を戻す（「〜できる」を断った・コストが払えず不発だったとき）。
- `fireLeaveField`（fn）：「フィールドを離れるとき」の誘発。相手によって離れたかは2通りある：
- `fireTrigger`（fn）
- `battleOpponentConditionedOnBattleStartIds`（fn）：アタッカー側の『このスピリットのバトル時』(trigger:"onBattleStart")効果のうち、バトル相手を
- `fireCombinedAttackTrigger`（fn）：BS13-007豹竜パンドランサー：「自分のスピリット状態のブレイヴ1体と合体できる。その後、このスピリットが持つ
- `hasGrantedTrigger`（fn）：付与された誘発（継続の effectGrant と、このターン限りの grantTrigger）を持つか。破壊待機の列に「自身の誘発」を積むかの判定に使う
- `activationPrompt`（fn）：発動確認の文面（3種の誘発で同じ形を使う）
- `confirmPromptIfOptional`（fn）：optional な誘発の残りは、再開時も**発動確認から**始める（確認なしの自動発動を防ぐ）。
- `isStillOnField`（fn）：発生源がまだ持ち主のフィールドに居るか（スピリット／ネクサスのどちらでも）。
- `notifySpiritCoresRemovedByOpponent`（fn）：フィールドイベント誘発「自分のスピリット上のコアが相手の効果でリザーブ/トラッシュへ置かれたとき」
- `stampOnAttackMill`（fn）：『このスピリットのアタック時』から解決するアクション木の中のデッキ破棄に fromOnAttack を貼る

## server/src/logic/turnDrawBonus.ts

- `registerTurnDrawBonusHandler`（const）
- `TurnDrawBonusMatch`（型）
- `findMatchingTurnDrawBonus`（fn）：今のドローに使えるターン中ドロー追加権利の先頭を返す（1効果1回の制限済み・条件不一致なら null）
- `consumeTurnDrawBonus`（fn）：マッチした権利を消費し、同一効果への2回目適用を塞ぐ（Q8551・Q8554）

## server/src/logic/uTrigger.ts

- `resolveUTrigger`（fn）
- `resolveBorrowUTrigger`（fn）

## server/src/logic/uTriggerCounter.ts

- `counterEntryOf`（fn）
- `summonCounterEntryOf`（fn）
- `handCounterGrant`（fn）：手札のマジックに【トリガーカウンター】を与える継続効果（BS27-037）の発生源。書き込まず、判定のたびに見る
- `counterCardOf`（fn）：手札のカードの【トリガーカウンター】を判定するときに見るカード。もともと持たないマジックには与えた分（ガードだけ。元の効果は付かない）を足す
- `counterGuardPick`（fn）：ガード判定に使うヒットした札の絞り込み
- `counterUsesHitCard`（fn）：ダブルヒットのとき、使う側にヒットした札を選ばせる必要があるか（ガード判定か、効果がヒットした札のコストを読むとき。C8）
- `magicCounterCost`（const）：手札から使う側のコスト。BS26-X02 の無償化は「コストを支払わずに使用できる」で、軽減ではなく0
- `counterCandidates`（fn）：手札のうち今使えるもの（同じカードが複数枚あっても1つ）。払えること・使用制限・対象の有無を見る。
- `guardsHit`（fn）：ガードになるか：ヒットした札が guardIfHitCard に合うか（C8）
- `useTriggerCounter`（fn）：使用者は ctx.opp（ヒットされた側）。マジックは手札から抜いて使用中に置き、払って効果を解決しトラッシュへ置く。
- `uTriggerCounterHandlers`（const）

## server/src/logic/uTriggerHitReversal.ts

- `reverseHit`（fn）

## server/src/logic/validateBrave.ts

- `validateCombineBrave`（fn）：メインステップの任意合体（docs/design/BRAVE.md §6.4）。
- `validateExchangeBrave`（fn）：メインステップの交換（§6.4.1）
- `validateSwapImajinSlot`（fn）：メインステップの異魔神ブレイヴ左右入れ替え（Q576）
- `validateDetachBrave`（fn）：メインステップの任意分離（§6.4）。**効果による分離（コア不要）とは別の手順**で、

## server/src/logic/voidCoreEffectRepeat.ts

- `consumeVoidCoreWrapSnapshotCapture`（fn）
- `hasVoidCoreEffectRepeatCard`（fn）：場に kind:"voidCoreEffectRepeat" を持つカードがあるか（Lv は見ない。Q29692）。
- `noteVoidCoreGained`（fn）：fireCoreGainEvents から呼ばれる：owner のコアがボイドから1個以上増えたことの報告
- `VoidCoreWrapInput`（型）
- `maybeWrapVoidCoreEffectRepeat`（fn）：一番外側の resolveAction の入口で呼ぶ。包む条件を満たせば voidCoreEffectRepeatInternal(stage:"wrap") を返す。

## server/src/logic/voidCoreGainToDraw.ts

- `VoidCoreGainToDrawDef`（型）
- `VoidCoreGainSourceInfo`（型）
- `VoidCoreGainToDrawMatch`（型）
- `findVoidCoreGainToDraw`（fn）：自分の効果でボイドからコアが増えるときに適用できる voidCoreGainToDraw を1件返す。
- `canDrawForVoidCoreReplace`（fn）：ドロー置換がドロー制限で止められていないか（reviveOnDestroy の voidOneToSelf 支払い可否判定用）
- `applyVoidCoreGainToDraw`（fn）：ボイドからのコア増加をかわりにドローへ置換して実行する
- `VOID_CORE_OPTION_DRAW`（const）
- `VOID_CORE_OPTION_CORE`（const）
- `voidCoreDrawOptionLabel`（fn）
- `parseVoidCoreDrawOption`（fn）
- `clearVoidCoreGainToDrawDecision`（fn）：効果1回の解決終了時・voidCoreEffectRepeat の2回目開始時にその効果の置換記録を消す（Q23131）
- `VoidCoreDirectCheck`（型）
- `checkVoidCoreGainToDrawDirect`（fn）：placeCores 以外の直接コア増加経路（revive の alsoVoidCoreToReserve / voidOneToLife / alsoVoidCoreToRevi…
- `tryVoidCoreGainToDrawDirect`（fn）：非対話・強制置換専用の簡易入口（対話確認を持つ経路は checkVoidCoreGainToDrawDirect を使う）
- `tryVoidCoreGainToDrawInPlaceCores`（fn）：placeCores（from:"void"）の入口で voidCoreGainToDraw を判定・適用する。

## server/src/logic/voidCoreReplace.ts

- `hasVoidCoreFromLife`（fn）：場に有効な voidCoreFromLife があるか（お互い両方に効く）
- `hasOracleVoidCoreFromLife`（fn）：F5253-19（BS52-RV002）：指定系統を持たない創界神ネクサスへの《神託》コアをライフからに置き換える有効な効果があるか
- `takeReplacedOracleCores`（fn）：F5253-19（BS52-RV002）：《神託》の置換で持ち主のライフから通常コアだけを取り除く（Q19542：創界神ネクサスに[ソウルコア]は置けない）
- `availableReplacedLifeCores`（fn）：置換後に効果の持ち主（actorPid）のライフから取り出せる個数（0〜want）。
- `takeReplacedVoidCores`（fn）：ライフから取れる分だけ取り除く。勝敗確定と ownLifeLost 発火は、コアを置き終えた後に呼び出し側が finishReplacedLifeLoss で行う。
- `finishReplacedLifeLoss`（fn）：コアを置き終えた後の事後処理：ライフ0の勝敗確定と、バースト抑止つき ownLifeLost の発火
- `takeVoidOrLifeCores`（fn）：ボイドからコアを得る入口用の共通取り出し（voidCoreFromLife 置換・禁止・上限をまとめて見る）

## server/src/logic/whenSummoned.ts

- `whenSummonedApplies`（fn）
- `queueWhenSummoned`（fn）

## server/src/logic/zeroCounter.ts

- `ZeroCounterSubject`（型）
- `ZeroCounterTiming`（型）
- `zeroCounterEntryOf`（fn）
- `zeroCounterCandidateUsable`（fn）
- `zeroCounterCandidates`（fn）
- `zeroCounterFrameSkipped`（fn）：預けた列から取り出すときの「見送り」（使えるカードが無い）。項目はフレームで運ばれるので、action から判定し直す
- `zeroCounterWindowItem`（fn）
- `runZeroCounterWindow`（fn）
- `resolveZeroCounterChoice`（fn）
- `discardPresentedZeroCounters`（fn）
- `zeroCounterWindowHandler`（const）

## server/src/logic/zoneCardCount.ts

- `ZoneCardCounter`（型）
- `countZoneCards`（fn）

## server/src/logic/zoneLedger.ts

- `LedgerKind`（型）
- `noteLedger`（fn）：知らせを出す関数から呼ぶ
- `openLedger`（fn）：handleAction の入口から呼ぶ。解決待ちの途中でなければ、ここを新しい基準にする（テストが盤面を直接書き換えた分は数えない）
- `closeLedger`（fn）：handleAction の出口から呼ぶ。解決しきったところで突き合わせる
- `resetLedger`（fn）：ゲーム全体の再開（BS10-X06 ロロ等）は手札増減の出来事ではないので基準を消す
- `takeLedger`（fn）

## server/src/logic/zones/deckBottomToTegamoto.ts

- `OfferDeckBottomToTegamotoAction`（型）
- `pushDeckBottomWithTegamotoOffer`（fn）：デッキの下に戻すカードのうち onDeckBottomToTegamoto に合うものは、かわりにオープンして手元に置く（対話時は1枚ずつ確認）。
- `offerDeckBottomToTegamotoHandler`（const）

## server/src/logic/zones/deckFaceUp.ts

- `isDeckIndexFaceUp`（fn）
- `isDeckTopFaceUp`（fn）
- `deckFaceUpEntries`（fn）
- `flipDeckTop`（fn）：デッキの1番上をひっくり返す（裏→表／表→裏）。デッキ0枚なら null
- `onDeckRemoveAt`（fn）：位置 index から count 枚をデッキから抜いた後の補正（抜かれたカードの表裏は消え、後ろの印を詰める）
- `onDeckRemoveTop`（fn）：先頭から count 枚を抜いた後の補正（ドロー・オープン・デッキ破棄・Uトリガー・分身など）
- `onDeckInsertAt`（fn）：位置 index に裏向きで count 枚を挿入した後の補正（Q5571：下の表向きカードはそのまま下にずれる）。
- `clearDeckFaceUp`（fn）：シャッフル・全除外・リスタート・盤面差し替えで表向きの印をすべて消す

## server/src/logic/zones/fieldMagic.ts

- `findFieldMagic`（fn）：フィールドのマジックから instanceId で1枚を探す（F3435-11 の《煌臨》先・ソウルコア移動元）
- `takeFieldMagicForKourin`（fn）：フィールドのマジックに《煌臨》で重ねたあと、field.magics から抜く（置き先の field.spirits 等への追加は呼び出し側）
- `placeReserveCoresOnFieldMagic`（fn）：フィールドのマジック1枚に自分のリザーブのコアを count 個置く（F3435-11・BSC34-X05・Q12348）。
- `trashFieldMagic`（fn）：フィールドに置いてあるマジック1枚を持ち主のトラッシュへ破棄する（破棄条件の fieldEvent・moveFromFieldMagic から呼ぶ）
- `trashFieldMagicStep`（fn）：moveCards（alsoFrom:"fieldMagic"＋dest:"trash"）で選んだフィールドマジック1枚を破棄し、残り枚数で続行する
- `fieldMagicCandidates`（fn）：moveCards from:"fieldMagic" の候補：ゾーンの持ち主（side）のフィールドに残っているマジックで pick に合うもの（BSC18-008・026）
- `fieldMagicUnifiedEntries`（fn）：moveCards（alsoFrom:"fieldMagic"）の候補一覧を共通エントリ形式へ絞る
- `returnFieldMagicToHand`（fn）：フィールドに置いてあるマジック1枚を持ち主の手札へ戻す（moveFromFieldMagic・invokeFieldMagicEffect で共用）
- `moveFromFieldMagic`（fn）：moveCards from:"fieldMagic"：フィールドのマジックを1枚ずつ選んで dest（"trash"＝破棄／"hand"）へ送る。
- `placeMagicCardOnField`（fn）：このカード（マジック）を自分のフィールドに置く。使用中・バーストエリア・トラッシュのどこにあるかで抜き方が違う。
- `placeDetachedMagicOnField`（fn）：デッキから破棄/除外される前に抜き取ったマジック1枚をそのままフィールドに置く（F49-7・onMilledFromDeck の toFieldMagic 用）

## server/src/logic/zones/hand.ts

- `HandGainNotifier`（型）
- `registerHandGainNotifier`（fn）
- `queueHandReduced`（fn）：破棄・使用・召喚・配置・デッキ戻し・手元置き・カードの下置き等、手札が減る経路すべてから無条件に呼ぶ。
- `queueHandGained`（fn）：破壊の確定で手札に加わった分（BS33-028-2）の「手札が増えた」出来事を列へ積む。
- `HandNoReduceReason`（型）
- `HandNoGainReason`（型）
- `HandTakeOpts`（型）
- `AddToHandOpts`（型）
- `takeFromHand`（fn）：手札の index のカード1枚を取り出して返す。範囲外なら null。
- `takeManyFromHand`（fn）：手札から複数位置（重複無視）のカードを取り出し、渡された順で返す。
- `takeAllFromHand`（fn）：手札のカードすべてを取り出して返す。
- `takeCardFromHand`（fn）：手札から最初に見つかった cardId 1枚を取り出す。見つかれば true。
- `addToHand`（fn）：手札にカードを加える。
- `restoreHandCardAt`（fn）：使用不発などで抜いた直後のカード1枚を元の位置へ戻す（増減なし）
- `setHandForSetup`（fn）：初期配布・やり直し・デバッグ盤面構築で手札を丸ごと置き換える（通知・帳簿なし）

## server/src/logic/zones/handExclude.ts

- `excludeCardsFromHand`（fn）

## server/src/logic/zones/mill.ts

- `excludeFromDeckCards`（fn）：デッキから抜いたカードをゲームから除外する共通入口。
- `placeDeckTopToTrash`（fn）：デッキの上から count 枚をトラッシュに置く（デッキ破棄ではないので millDeck を通さない。Q614・BS45-X06・Uトリガー・《神託》共通）
- `millCapFor`（fn）
- `mutualMillCapRemainingFor`（fn）：器AM：globalConstraint "millCap" の mutual:true 版（BS13-026キグナ・スワンMk-II）。
- `millCapPerTurnRemaining`（fn）：globalConstraint "millCap" の perTurn:true 版（BS04侵されざる聖域Lv2）：pidのデッキが
- `millAllowed`（fn）：デッキの破棄の問い合わせ（EFFECT_GATE.md §4 の 5h）：pid のデッキを count 枚破棄してよい枚数（0〜count）。
- `noteMilled`（fn）：破棄した枚数をターンの累計に足す。millDeck を通らない破棄（効果のコストなど）もここで数える
- `millDeck`（fn）
- `collectMilledMagicToTegamoto`（fn）：kind:"milledMagicToTegamoto"（BS06混迷する魔法実験場Lv2）：破棄されたマジックカードを
- `findDeckMillNegate`（fn）：kind:"deckMillNegate"（BS08鳳翼の聖剣Lv2）：この破棄を無効にできる発生源を探す。
- `trySuspendDeckMillNegate`（fn）：破棄を見送って**その場で**確認を出す。出した（＝この破棄を保留した）なら true。
- `payDeckMillNegateCost`（fn）：無効化のコスト（ライフのコアN個を持ち主のリザーブへ）を支払い、無効になった旨をログに出す。
- `applyDeckMillNegate`（fn）：保留していた「デッキ破棄の無効化」の確認で、承認されたときの処理。
- `declineDeckMillNegate`（fn）：同上、断られたときの処理。見送っていた破棄をここで行う（skipNegate で確認の再入を防ぐ）
- `applyMilledMagicFreeCast`（fn）：破棄されたマジックをコストを支払わずに発揮する（then:"castThisMagicFree"）。
- `resolveMilledFromDeck`（fn）：破棄されたカードのうち kind:"onMilledFromDeck" を持つものを解決する。
- `OfferTrashToHandAction`（型）
- `offerMilledSourceToHand`（fn）：自分の◯◯の効果（《神託》の配置時含む）でトラッシュに置かれたカードのうち、
- `stepOfferTrashToHand`（fn）

## server/src/logic/zones/putToTrash.ts

- `PutToTrashFrom`（型）
- `notifyCardsPutToTrashByEffect`（fn）：entries のカードがトラッシュに置かれた直後に呼ぶ。同じ効果で2枚同時に置かれたら2回発揮する
- `onSelfPutToTrashByEffectInternalHandler`（const）

## server/src/logic/zones/tegamotoLeave.ts

- `TegamotoLeaveCause`（型）
- `TegamotoLeaveEntry`（型）
- `TegamotoLeaveResult`（型）
- `faceDownSummonOnLeave`（fn）：裏向きの手元から相手の効果で離れる直前に、召喚するか聞けるカードか（BS50-026-1）
- `discardDeclinedFaceDown`（fn）：召喚を断った（できなかった）カードを、元の破棄どおりトラッシュへ置く
- `takeTegamotoFaceDownForDeckBottom`（fn）：裏向きの手元からデッキの下へ戻すカードを取り出す共通入口（#2555）。
- `tegamotoLeaveRedirectToHand`（fn）
- `commitTegamotoDiscardOrExclude`（fn）：手元から取り出したカードを、置換効果（tegamotoLeaveToHand）を加味してトラッシュ/除外または手札へ置く。

## server/src/logic/zones/trash.ts

- `TrashTakeBy`（型）：{ effectOf, sourceCardId }＝誰のどのカードの効果で動かすか（保護を見る）。rule＝効果の対象にしない動き（《継召》のコストとして除外する・使ったマジック…
- `TrashNoNotifyReason`（型）：トラッシュに置いても「トラッシュが増えた」通知を出さない理由：
- `registerTrashGainNotifier`（fn）
- `trashTakeableByEffect`（fn）：効果がトラッシュから動かせるカードか（候補を作るときに使う。選ばせてから取り出せない、を避けるため）
- `takeFromTrash`（fn）：index のカードを取り出して返す。無い・保護されていて取り出せないときは null（トラッシュはそのまま。保護のときはログを出す）
- `putToTrash`（fn）：トラッシュにカードを入れる唯一の口。原則として毎回 notifyTrashGained を呼ぶ。
- `setTrashForSetup`（fn）：盤面セットアップ・再起動専用のトラッシュ丸ごと設定

## server/src/logic/zones/trashToHandSummon.ts

- `OfferTrashToHandSummonAction`（型）
- `pushHandFromTrashWithSummonOffer`（fn）：トラッシュから手札に戻すカードのうち summonInsteadOfTrashToHand に合うものは、かわりに無償召喚する（対話時は1枚ずつ確認）。
- `offerTrashToHandSummonHandler`（const）

## server/src/logic/zones/underCards.ts

- `trashUnderCards`（fn）：下のカードを持ち主のトラッシュへ破棄する。場を離れるとき（全枚）とコスト支払い（count 枚）の共用。

## server/src/matchSetup.ts

- `resolveDeckSpec`（fn）：join / randomMatch / startAi が受け取るデッキ指定を DeckSpec に解決する。
- `createStartedGame`（fn）：対戦を作り、最初のターンを始めたところまで進めて返す

## server/src/matchTickets.ts

- `TICKET_ALIVE_MS`（const）：この時間問い合わせが無い待ちは、閉じられたものとして捨てる（クライアントの間隔は3秒）
- `PollResult`（型）
- `PollOpts`（型）：regulation は禁止・制限の選択（#1292）。joinOnly（公開ルームへ入るだけ）の人は選んでいないので送らず、部屋のものに従う
- `MatchTickets`（class）

## server/src/onlinePresence.ts

- `notePresence`（fn）
- `onlineCount`（fn）

## server/src/roomManager.ts

- `RoomPlayer`（型）
- `Room`（型）
- `RoomManager`（class）
- `MatchQueueEntry`（型）：---- ランダムマッチの待機キュー ----
- `MatchQueue`（class）

## server/src/spectators.ts

- `MAX_SPECTATORS`（const）：配信の量の上限（Cloud Run の同時接続は80）
- `SpectateTable`（型）
- `spectateAccessOf`（fn）：待ち合わせの場所（matchTickets の pool）から、誰が観戦できる卓かを決める。
- `canSpectate`（fn）
- `spectateTables`（fn）：ロビーの一覧に出す卓。合言葉ルームは載せない
- `passphraseTable`（fn）：同じ合言葉で対戦中の卓（同じ合言葉の卓がいくつもあれば、いちばん新しいもの）
- `spectatorViewer`（fn）
- `findSpectated`（fn）
- `addSpectator`（fn）：入れないときは理由を返す。入れたら null
- `Spectate`（型）
- `createSpectate`（fn）

## server/src/type.ts

- `PlayerId`（型）：プレイヤーIDやステップ名を厳格に定義（タイポを防ぎます）
- `Phase`（型）
- `Color`（型）
- `ColorlessMark`（型）：極（アルティメット）と神（創界神ネクサス）は色ではない。色を見る所は onlyColors（shared/rules/symbols.ts）で除く
- `SymbolMark`（型）
- `CardType`（型）：ブレイヴは「カードタイプ」。単体で場に出すとスピリットとして扱われ、
- `ImmuneSource`（型）
- `DeckSpec`（型）：デッキの指定方法: DECK_RECIPES・TEST_DECK_RECIPES のキー（"sd02"・テスト用の "red" 等）またはカスタムデッキのカードリスト（cardId…
- `LevelDef`（型）：スピリット/ネクサスのレベル定義（ネクサスは bp: 0）
- `BraveConditionTerm`（型）：ブレイヴの合体条件（docs/design/BRAVE.md §2.2）。読点区切りの複数条件は配列＝OR。
- `BraveCondition`（型）
- `WhileCombined`（型）
- `PaySource`（型）：コスト支払い時に使うコアの割り当て（自分のスピリット上またはネクサス上のコア）
- `FamilyFilter`（型）：系統フィルタ：単一文字列 or 配列（配列＝いずれかの系統を持てばよいOR条件）。
- `ResolvedTargetFilter`（型）：normalizeFilter() が self 相対のBP指定（"selfBp"）を数値へ解決した後の形。
- `SelfRelativeBpFilter`（型）：normalizeFilter() を通らない条件（battleOpponentMatches 等）で maxBp/minBp/exactBp に "selfBp" を書ける形。
- `TriggerEvent`（型）：誘発イベント（data.md 5.1 のイベント層）。
- `GameEvent`（型）：クライアント演出用のゲームイベント（アクション単位の一時データ）。
- `FlipCause`（型）
- `EndStepLock`（型）：ブロック可否などの制約定義（RuleValidator が参照する宣言的ルール）
- `DestroyContext`（型）：破壊の発生源コンテキスト（省略可）。復活系効果（reviveOnDestroy）が参照する。
- `MagicEntryDef`（型）：kind:"magic" エントリ（magicAsGrant の仮想エントリを含む）。使用決定時点で捕捉して解決まで運ぶ形（BS32-X05-1）
- `BraveKind`（型）：ブレイヴの種類。種類が共通して持つ決まりは shared/rules/braveKind.ts の表に置き、カードの effects には書かない。
- `BraveHostKind`（型）：ブレイヴの合体先の種類（効果の hostKinds に書く。【スピリット合体中】＝spirit、【アルティメット合体中】＝ultimate、【ネクサス合体中】＝grandwalke…
- `NexusKind`（型）：ネクサスの種類。種類が共通して持つ決まりは shared/rules/grandwalker.ts の表に置き、カードの effects には書かない
- `Oracle`（型）：《神託》の条件
- `CardData`（型）
- `GrandwalkerEffectDef`（型）：創界神ネクサスの効果。【神技】＝"skill"、【神域】＝"domain"、どちらの見出しも付かない効果（「シンボルは赤としても扱う」）＝null
- `SagaBraveEffectDef`（型）：神話ブレイヴの効果。【〜合体中】（whileCombined）では hostKinds を必須にし、
- `BackFaceEffectDef`（型）：裏のカードだけに書ける効果（『このスピリット/ネクサスの転醒時』・【根幻回帰】。TENSEI.md §4・§6）
- `CardDataSource`（型）：カードの JSON に書く形。創界神ネクサスの効果だけ ability が必須（書き忘れると「【神技】発揮後」などに黙って当たらなくなる）。
- `SoulCoreLocation`（型）：ソウルコアの居場所（docs/design/SOULCORE.md）。**コアの数値（reserve/trashCores/inst.cores）には含めない**
- `BattleState`（型）：バトル（アタック〜解決まで）の状態
- `battleAttackerIds`（fn）：バトル参加者のアタッカー全員（同時アタックの2体目以降を含む）。参加者を読む場所はここを通す
- `battleBlockerIds`（fn）：バトル参加者のブロッカー全員（【連刃】の2体目を含む）。参加者を読む場所はここを通す
- `TimedRecord`（型）：期間つき効果の記録（docs/design/TIMED_EFFECTS.md）。追加順に意味がある（後から掛けた方が勝つもの）
- `PlayerRuleDef`（型）：プレイヤーに掛かる「このターンの間」の制約（期間つき効果の一覧に target.kind:"player" で記録する。効くプレイヤーは timedEffect の side）
- `PlayerView`（型）
- `Viewer`（型）：盤面を見る人。観戦者の bottom は画面の下側に出すプレイヤー（並びだけに使う）、
- `GameView`（型）

## server/src/types/auraCondition.ts

- `AuraCondition`（型）：常時BP修正（オーラ）の発動条件。満たすときのみ amount を適用する。

## server/src/types/auraCounter.ts

- `AuraCounter`（型）：常時BP修正（オーラ）のカウンタ。発生源の持ち主基準で数える。

## server/src/types/auraDef.ts

- `AuraDef`（型）：常時BP修正の定義

## server/src/types/cantRefresh.ts

- `CantRefreshDef`（型）

## server/src/types/cardFace.ts

- `UnsealFrontFilter`（型）：創界石ネクサスの《解封》条件（docs/design/TENSEI_LATTER.md §1）。
- `UnsealWhen`（型）
- `RebirthWhen`（型）：前半45枚（SD55〜SD57・BS52・BS53）＋後半の創界石に現れる《転醒》のきっかけ一覧。
- `RebirthCores`（型）
- `RebirthPay`（型）
- `RebirthDef`（型）：通常の《転醒》《六天転醒》は countMax: 3 | 5 のみ、《零転醒》（CB13）は countMax: 0 のみ（TENSEI_CB.md §1）
- `Face`（型）

## server/src/types/cardInstance.ts

- `SummonedFrom`（型）
- `SummonThisTurnRecord`（型）：このターンに召喚したカード1枚の記録（#1812）。場を離れても残るので、
- `KourinThisTurnRecord`（型）：このターンに《煌臨》で重ねたカード1枚の記録（#1914）。重ねた時点で積み、
- `ProfileAs`（型）：まるごと置き換え（kind:"profileAsGrant"。BSC32-027 ライラ・エイプリル Lv2）の写し。
- `CardInstance`（型）：盤面インスタンス（可変）。data.md 6.2 に対応
- `BounceRedirectThen`（型）
- `WaitingState`（型）：kind は「何を待っているか」。destroy・vanish（維持コア割れ）はトラッシュ、return は to の場所へ移る。
- `DerivedDestroy`（型）：効果の中で待機に入った破壊・消滅が、効果の出口（derivedSettle）で列を集めるために持つ控え。effectId は出口で集めたら消す
- `NexusDestroyerInfo`（型）：ネクサスの破壊が、効果の出口で列を集めるために持つ控え（after＝破壊した側の「破壊したとき〜」）
- `DerivedNexusDestroy`（型）
- `DestroyBurstInfo`（型）

## server/src/types/cardPick.ts

- `CardPick`（型）：払ったスピリットとの関係。pay が払う個体の合計コスト・色（合体中はブレイヴ込み）へ置き換えてから then を解決する（pay.ts の bindPaidValues）。cos…

## server/src/types/cardPickView.ts

- `CardPickZone`（型）：reveal＝オープン中、deck＝選ぶ人だけが見たデッキの中、oppHandSeen＝選ぶ人だけが内容を見た相手の手札、handOpen＝全部見せている手札（持ち主はもともと知っ…
- `CardPickAudience`（型）
- `CardPickView`（型）

## server/src/types/choice.ts

- `MagicUsedDecision`（型）：バースト判定1回ぶん（fireBurstOnEvent の引数そのまま。再開スタックに載せるので実体参照を持たない）
- `PresentedHandCard`（型）
- `HandFreeSummonInfo`（型）：手札/トラッシュのカード自身による召喚の確認待ち1枚分（PendingChoice.handFreeSummon と、
- `TriggerRecollect`（型）：アタック時・ブロック時の効果を1つ解決するたびに集め直す（#1090。確定規則：先の効果で Lv が
- `BurstDestroyedMember`（型）
- `BurstDestroyedCond`（型）
- `EventBurstCheck`（型）
- `BurstOrigin`（型）：バーストのカードの出どころ。thenPay・発動コストの「手札にあるカード」のコスト増減（BS18-060）は
- `BurstFinishOrigin`（型）：burstFinish フレームの経路。宣言の適用（uHand・trash・tegamotoFaceDown はスロットに触れない）と直接発動（エリア経由で後始末する）と
- `DeclaredBurst`（型）：発動を宣言したバースト（BURST.md §1.4「宣言と適用は別の時点」）。適用は applyDeclaredBursts が、以降に解決する効果が無くなってから行う。
- `CostPayDecline`（型）：効果コストの支払い待ちを断ったとき（#1118：払う欄の「やめる」＝発動しない）の後始末。
- `OptionCardZone`（型）：効果解決中のプレイヤー選択（v1は対象選択のみ）。resolveAction が候補2件以上のときに
- `RebirthOptionInfo`（型）：転醒候補1枚ごとに画面へ渡す情報（裏のカード・転醒名・コア移動後のLv/BP・コア移動・支払い・消滅するか・個体ID）
- `OptionCard`（型）：note は、カード名だけでは区別できないときに置き場の代わりに出す短い文字（「コア3個」「コスト-1」など）
- `BurstNegateResume`（型）：相手のバーストの発動を無効にするかの待ち（BS21-052 の異合破壊／magicNegate alsoBurst の確認／BS49-019-2 の裏向き手元除外破棄／FW1-24…
- `BurstNegateInfo`（型）
- `FlashTaxTarget`（型）
- `PendingChoice`（型）
- `OpponentPendingChoice`（型）：待っている側（相手視点）に送る選択待ち。送ってよい欄だけを列挙する（allowlist 方式）。
- `ResumeFrame`（型）：中断した処理の再開情報（GameState.resumeStack の要素）。
- `KagemushaResume`（型）：場の付け替え＋手札の【影武者】の選択待ち（TARGET_REDIRECT.md §1・Q959）。
- `CoreRemoveRedirectResume`（型）：コア除去の対象指定し直し（targetRedirect to:"summonedAndRedesignate"。BS47-033 F47-4・Q7576〜Q7582）の選択待ち。
- `CoreRemoveRedirectProgress`（型）：removeCores アクションに載せる指定し直しの途中経過（内部用。カードデータには書かない）
- `TargetProtectResume`（型）：対象保護召喚（kind:"targetProtectSummon"。FCB07-11・CB07-050 グラニ・Q21003〜Q21009）の選択待ち

## server/src/types/constraintDef.ts

- `ConstraintDef`（型）

## server/src/types/coresProtected.ts

- `CoreProtectCause`（型）：止める原因。省略＝全部（【転召】を含む）。【転召】を通したい場合は tensho を外して書く（BS13-065・X03）
- `CoresProtectedRule`（型）

## server/src/types/deckSourceFilter.ts

- `DeckEffectSourceSingleFilter`（型）
- `DeckEffectSourceFilter`（型）

## server/src/types/effectAction.ts

- `PresentedSummonGrant`（型）：【超進化】の提示時（ownKeywordPresented）に決めて召喚される個体へ場に出た時点で付ける期間つき効果（F0911-27。CB11-002-e2 Q13971・Q13…
- `PickedTargets`（型）：複数の対象を選び終えた後の、耐性の確認の途中経過（logic/pickTargets.ts）
- `SummonTail`（型）：召喚の後半（ブレイヴの召喚の誘発・トラッシュの同名召喚・同名で手札へ戻る・天使長ファニムの疲労）の続き。stage＝次に行う段。
- `UTriggerProgress`（型）：【Uトリガー】の途中経過。カードデータには書かない（再開フレームの action に載って中断をまたぐ。ULTIMATE_STAGE6.md）
- `Runtime`（型）：エンジンが中断・再開で運ぶ進行状態の欄。カードデータには書けない（runtimeMode.ts）
- `KeywordResolvedRecord`（型）：【フレンド】【増食】の解決で起きたことの記録（§4.2 F、#1567）。
- `BraveCombineChoice`（型）：ブレイヴ召喚の合体先選択の進行（#1476。logic/braveCombineChoice.ts）。
- `SummonConditionExhaustChoice`（型）：召喚条件を疲労で無視する発生源の選択の進行（SD36-005。logic/summonGate.ts）。
- `FireEffectAction`（型）
- `EffectAction`（型）
- `isOpponentIsSelf`（fn）：【天魔・影武者】の②：効果の「相手」を「自分」に変更する実行時の印（docs/design/TENMA_KAGEMUSHA.md）。
- `withOpponentIsSelf`（fn）

## server/src/types/effectActionAccel.ts

- `AccelUseAs`（型）
- `AccelUsePay`（型）
- `AccelUseAfter`（型）
- `UseAccelAction`（型）：効果から【アクセル】を使用／発揮する（BS42_PARTS.md §1。BS42-026-1・061-2・059-1・071-2・XX01-1・X05-2）。
- `AccelAction`（型）

## server/src/types/effectActionBorrowed.ts

- `BorrowedEffectAction`（型）

## server/src/types/effectActionBrave.ts

- `BraveAction`（型）

## server/src/types/effectActionChange.ts

- `ChangeFromZone`（型）：使う【チェンジ】のある場所。kourinOrigin＝煌臨元からデッキの下に戻して使う（FCB06-22）
- `ChangeSwapMode`（型）：効果発揮後の入れ替えの扱い。"summonInsteadOfSwap"＝入れ替えられるスピリットがいるときだけ、
- `UseChangeFreeAction`（型）：【チェンジ】1枚をコストを支払わずに（または fixedCost を支払って）使用する（CB04-050・069・X03／FCB08-26・CB08-XX01）。

## server/src/types/effectActionDeckSide.ts

- `DeckSideCoreAction`（型）

## server/src/types/effectActionDeckTopTegamoto.ts

- `DeckTopTegamotoAction`（型）

## server/src/types/effectActionDiscard.ts

- `DiscardAction`（型）

## server/src/types/effectActionExhaust.ts

- `ExhaustAction`（型）

## server/src/types/effectActionRemoveOne.ts

- `RemoveOneOfAnyTypeAction`（型）：相手のS/U/B/N/(創界神)対象（braveは合体中も含む、combinedBraveは合体中のみ、grandwalkerはdestroy専用でgrandwalkerFilte…

## server/src/types/effectActionReturn.ts

- `ReturnEachDest`（型）
- `ReturnAction`（型）

## server/src/types/effectActionScheduled.ts

- `ScheduledAction`（型）

## server/src/types/effectCounter.ts

- `EffectCounter`（型）：効果の実行内容。EffectModules のアクションハンドラと 1:1 で対応する。

## server/src/types/effectDef.ts

- `ActivatedCondition`（型）
- `FlashSummonCounter`（型）：flashSummonFromHand の条件（共有の flashSummonFromHandConditionMet が Board で評価する）。
- `FlashSummonCondition`（型）
- `EffectDef`（型）
- `MagicCondition`（型）：マジックの条件（判定は shared/magicCondition.ts）

## server/src/types/effectDefAmountBonus.ts

- `EffectDefAmountBonus`（型）

## server/src/types/effectDefContinuous.ts

- `EffectDefContinuous`（型）

## server/src/types/effectDefCost.ts

- `EffectDefCost`（型）

## server/src/types/effectDefLifeGuard.ts

- `EffectDefLifeGuard`（型）

## server/src/types/effectDefMagic.ts

- `EffectDefMagic`（型）

## server/src/types/effectDefMilled.ts

- `EffectDefMilled`（型）

## server/src/types/effectDefOpenedBy.ts

- `OpenedExtraToHandCount`（型）：openedExtraToHand の手札に加える枚数（F52A-4：基本枚数＋条件つき加算を判別できる共用体）
- `RevealedExtraToHandSlot`（型）：オープンした時点で有効だった openedExtraToHand の控え（revealedCards に載せて運ぶ）
- `OpenedDirectCombineSlot`（型）：オープンした時点で有効だった openedDirectCombineSummon の控え（WSB-6）
- `EffectDefOpenedBy`（型）

## server/src/types/effectDefRevive.ts

- `ReviveOnlyCondition`（型）：reviveOnDestroy 固有の条件（AuraCondition と共通の条件は AuraCondition 側で受ける。F52A-5）
- `EffectDefRevive`（型）
- `ReviveOnDestroyScope`（型）：── reviveOnDestroy の scope×軸 許可表（#1268 項目10）──────────────────
- `REVIVE_ON_DESTROY_SCOPE_AXES`（const）：scope ごとに読まれる軸（id/kind/levels/scope/when/cost/revived を除く）
- `REVIVE_ON_DESTROY_WHEN_AXES`（const）：when の軸（matchesWhen が読むもの。未知の軸は条件が無言で消える）
- `REVIVE_ON_DESTROY_COST_AXES`（const）：cost の本軸。applyCost は if 連鎖で先頭の1つだけ払うため、本軸は最大1つ
- `REVIVE_ON_DESTROY_COST_MODIFIERS`（const）：cost の修飾軸→併用必須の本軸（単独で書くと読まれない）
- `REVIVE_ON_DESTROY_REVIVED_AXES`（const）：revived の軸（braveStay は toHand/handOrDeckTop の修飾）

## server/src/types/effectDefSelfSummon.ts

- `HandDiscardByAtom`（型）
- `EffectDefSelfSummon`（型）

## server/src/types/effectDefSoulCoreRewrite.ts

- `SelfSoulCoreToTrashRewriteDef`（型）

## server/src/types/effectDefSymbol.ts

- `EffectDefSymbol`（型）

## server/src/types/effectDefTrigger.ts

- `PartnerFilter`（型）：partnerFilter の maxBp だけ、ResolvedTargetFilter に無い "subjectBp"（イベント主体の実効BP以下）を書ける。
- `OwnHandEffectSource`（型）
- `BurstAlsoOnTrigger`（型）：セット中バーストの「〜したとき、バースト条件を無視して発動できる」のきっかけ一覧（F54C-3・BS54-059／F55A-6）
- `EffectDefTrigger`（型）

## server/src/types/effectPay.ts

- `EffectPay`（型）
- `OpponentCorePaySpec`（型）

## server/src/types/fieldEvent.ts

- `FIELD_EVENTS`（const）：フィールドイベント誘発（data.md 5.1 のイベント層の追加分）。
- `FieldEvent`（型）
- `BURST_EVENTS`（const）：バースト条件として書ける出来事（kind:"burst" の event。docs/design/BURST.md）。
- `BurstEvent`（型）
- `BURST_EVENT_AXES`（const）：kind:"burst" の event 専用軸と、それを書ける event の許可表。

## server/src/types/gameAction.ts

- `SummonPreludeTarget`（型）：召喚コスト支払い前の効果（kind:"summonPrelude"）で破壊・疲労させる対象／創界神ネクサスからのコア配分
- `GameAction`（型）

## server/src/types/gameState.ts

- `BraveLeaveDest`（型）：合体スピリットが場を離れたとき、残さないブレイヴの行き先（合体していたスピリットと同じ領域）
- `GameState`（型）：ゲーム全体の状態（サーバーで一元管理）

## server/src/types/globalConstraint.ts

- `HandGainFrom`（型）
- `GlobalConstraintDef`（型）：kind: "constraint" は発生源自身への制約だが、こちらは発生源の持ち主に関係なく両陣営のスピリット／ネクサスすべてに効く

## server/src/types/grandwalkerAction.ts

- `GrandwalkerPick`（型）
- `GrandwalkerCoreFrom`（型）
- `GrandwalkerCoreTo`（型）
- `GrandwalkerCoreShare`（型）
- `GrandwalkerSkillDiscount`（型）：【神技】自身の割引（G46-29・BS46-X11：手元の系統「機人」1枚につき-1個、最大-3個）
- `GrandwalkerDestroyFilter`（型）：「このネクサスのコアN個をボイドに置く」。count は印刷された N で、実際に払う数は grandwalkerSkillCost（shared/rules/grandwalke…
- `GrandwalkerAction`（型）
- `OracleArrivalKind`（型）：《神託》の誘発の種類。「配置での神託」は、条件に合うほかのネクサスを配置したときのこと。《神託》を持つネクサス自身の配置は含まない（Q622）

## server/src/types/handSummonBefore.ts

- `HandSummonBefore`（型）
- `HandSummonBeforeResolved`（型）

## server/src/types/ifCond.ts

- `IfCond`（型）：last＝GameState.lastMoved に pick を満たすカードが1枚以上
- `StackedOntoInfo`（型）：《煌臨》で重ねる直前の重ね先の情報。state の一時欄には置かず、煌臨時誘発の引数と

## server/src/types/internalAction.ts

- `SummonExtraCostAnswer`（型）：効果による召喚の追加コストの答え（logic/summonCostRules.ts の askSummonExtraCosts）。
- `InternalAction`（型）

## server/src/types/keyword.ts

- `KEYWORD_ENTRY_COMMON_AXES`（const）：全キーワード共通で読まれる軸（whileCombined・condition は entryActive、
- `KeywordEntryAxes`（型）
- `KEYWORD_ENTRY_AXES`（const）
- `KEYWORD_GRANT_COMMON_AXES`（const）：kind:"keywordGrant" の軸。付与先の絞り込み・発揮条件は
- `KEYWORD_GRANT_AXES`（const）
- `TIMED_KEYWORD_AXES`（const）：期間つき付与（timedContent の type:"keyword"）の軸。colors を読むのは

## server/src/types/kourin.ts

- `KourinSoulPrinted`（型）：印刷された[ソウルコア]の払い方。「トラッシュに置くことで」／「ゲームから除外することで」／《超煌臨》の「リザーブ/トラッシュの[ソウルコア]を自分のスピリットに置くことで」
- `KourinOnto`（型）：印刷された重ねる先の種類。本文「対象の自分のスピリット／アルティメットに手札から重ねる」で決まる。
- `KourinMode`（型）：その回の重ね方。手札から押す《煌臨》も効果による《煌臨》も、全部書いて手順関数へ渡す
- `KOURIN_MODE_AS_PRINTED`（const）：通常の手札からの《煌臨》の重ね方（全部印刷どおり）
- `KourinOntoGrant`（型）：重ねる先の許可（§4.2）。ネクサス・スピリット状態のブレイヴへは、許可が無ければ重ねられない。
- `KourinExtraOriginPick`（型）：F0911-7（CB09-030）：《煌臨》の前提として下に重ねるカード1枚の候補・選択結果
- `KourinTargetCostAs`（型）：《煌臨》するとき、重ねる先のコストを変えられる（F4。BS40-004等、#2007 u08 で置き換え）。
- `KourinByEffectCardSource`（型）：効果で《煌臨》させるアクション（KOURIN.md §7.2。BS41 u09）。
- `KourinByEffectTarget`（型）
- `KourinByEffectAction`（型）

## server/src/types/kourinOrigin.ts

- `KourinOriginCount`（型）：何枚動かすか。exact＝ちょうど／upTo＝N枚まで／all＝すべて／any＝好きなだけ
- `KourinOriginHost`（型）：だれの下から。self＝発生源自身／ownAll＝自分の【煌臨中】のスピリットすべて／
- `KourinAddHost`（型）：煌臨元カードとして足す先。self＝発生源自身／eventTarget＝出来事の対象／
- `KourinOriginSource`（型）
- `KourinOriginAddSource`（型）：煌臨元カード以外の取り元（KOURIN.md §7.1）。行き先は dest.to:"kourinOrigin" だけに型で絞る
- `KourinOriginDest`（型）
- `MoveKourinOriginFromOriginAction`（型）
- `MoveKourinOriginAddAction`（型）
- `MoveKourinOriginAction`（型）

## server/src/types/leaveCause.ts

- `MagicSlot`（型）：破壊／消滅の原因になった相手の個体・マジック（待機の控え WaitingState.leaveCause。CB01-008）
- `LeaveCause`（型）

## server/src/types/lifeGuard.ts

- `LifeGuardDef`（型）：軸はすべて AND。「A または B」は lifeGuard を2つ並べて書く（1つにすると AND になる）。

## server/src/types/moveCardsAction.ts

- `MoveCardsCommon`（型）：moveCards の行き先で読む欄を分ける（#1268 ③の1つ目、#1466）。召喚だけの欄を手札行き等に書いても
- `MoveCardsCount`（型）：count / countCounter / costBudget の「どれか1つは必須」の交差は両枝に掛ける
- `MaintainCoreFrom`（型）：召喚時に置く維持コアの個数と出どころを限定する指定（FW1-15・BS48-X01【創聖】Q7743：自分のフィールド/赤の創界神ネクサスから1個ずつ）
- `MoveCardsSummonAction`（型）
- `MoveCardsAlsoFromZone`（型）
- `MoveCardsOtherAction`（型）
- `MoveCardsKimeraAction`（型）：手札のスピリットカード1枚をオープンしてフィールドに置く（SJ19-03 創界神カオス。docs/design/PLACED_SPIRIT_CARDS.md §2）
- `MoveCardsAction`（型）

## server/src/types/myUnitAction.ts

- `LineUpAction`（型）：【マイユニット：N】のコスト（pay の cost にだけ書く。logic/keywords/myUnit.ts）。filter に合う自分のスピリット（アルティメットは除く・発生…

## server/src/types/payUpToCostTiersAction.ts

- `PayUpToCostTier`（型）
- `PayUpToCostTiersAction`（型）：C13B-16（CB13-X05 アルケーガンダム・Q14240〜Q14248）・C16B-9（CB16-049・Q14656〜Q14660）：1〜maxCost までを支払うこと…

## server/src/types/placeCoresAction.ts

- `PlaceCoresTo`（型）：placeCores の取り元と行き先・個数の組み合わせ（#1268）。void／destroyed／paidSpirit は
- `PlaceCoresGatherFrom`（型）
- `PlaceCoresSlot`（型）
- `PlaceCoresCommon`（型）
- `PlaceCoresOrTrashAction`（型）：orTrash＝「自分のスピリット/トラッシュに置く」（G51-5・BS51-027。1個ずつ置き先を選ぶ。
- `PlaceCoresOrGrandwalkerAction`（型）：orGrandwalker＝「自分の条件に合う創界神ネクサスか、自分のスピリットに置く」（G50-11・BS50-044）。
- `CreationStoneFilter`（型）：slots＝「◯◯1体と△△1体にコア1個ずつを置く」枠ごとの絞り込み（BS51-055-2）。to:"spirit"・count は1枠あたりの個数。
- `PlaceCoresToCreationStoneAction`（型）
- `PlaceCoresGatherAction`（型）

## server/src/types/playerState.ts

- `OracleMode`（型）：《神託》の設定
- `PlayerState`（型）：プレイヤーの状態

## server/src/types/refreshGrandwalkerAction.ts

- `RefreshGrandwalkersAction`（型）

## server/src/types/soulCoreCond.ts

- `SoulCoreZoneCond`（型）：ソウルコアの居場所の条件（部品 E）。継続効果・if・誘発・コスト等の条件欄が

## server/src/types/standardAction.ts

- `StandardOnlyAction`（型）

## server/src/types/summonAction.ts

- `EffectUltimateSummonTollChoice`（型）：N7（BS39-045）：効果によるアルティメット召喚の追加コストでデッキ下に戻すアルティメットの選択進行（内部用）
- `SummonBurstAction`（型）
- `SummonHandAction`（型）
- `SummonAction`（型）

## server/src/types/summonEffectRef.ts

- `SummonEffectRef`（型）：『召喚時』効果1つの指し先（どのカードのどのエントリか）。相手の召喚時効果を引き取る割り込み（summonEffectTakeover）が action で運ぶ

## server/src/types/targetFilter.ts

- `TargetFilter`（型）：---- 対象選択の絞り込み軸（TargetFilter） ----

## server/src/types/timedContent.ts

- `FlashTax`（型）：フラッシュ効果を使うときの代価（shared/rules/flashUseTax.ts）
- `SymbolNegateOrigin`（型）：選んだシンボル1つの由来（F52B-9・BS52-064_B Q23081〜Q23084）
- `TimedContent`（型）

## server/src/types/useFrom.ts

- `UseFrom`（型）：使うカードの場所（使用税の判定）。型ファイルからエンジン側（shared/rules/handCardTax.ts）を取り込むと、

## server/src/types/usedMagicDest.ts

- `UsedMagicDestAction`（型）：F16（BS32-039-1・X05-2・BS38-X01・BS43-049・074）：直前に使用したマジック／【アクセル】カードの行き先を手元または無償召喚へ変える

## public/src/aiWorker/coverageRecorder.ts

- `startCoverageIfRequested`（fn）：Worker 用の coverageRecorder の差し替え。カバレッジはテストのときだけ取るので、ブラウザでは何もしない

## public/src/aiWorker/loadBanlists.ts

- `loadAllBanlists`（fn）

## public/src/aiWorker/loadCards.ts

- `loadReleasedCards`（fn）

## public/src/assetUrl.ts

- `assetUrl`（fn）：サーバーが HTML に埋めた版つきの URL を引く（<meta name="asset" content="/api/cards?v=…">。server/src/assetV…

## public/src/cardArt.ts

- `cardImageUrl`（fn）
- `cardImageSrcset`（fn）：高精細の画面（devicePixelRatio 2 以上）でだけ lg（幅360px）を読ませる srcset。md（幅144px）を
- `cardSetDir`（fn）：画像の置き場の弾フォルダ。プロモ（P001・PX01・X014）は番号に「-」が無いので英字の部分で分ける。
- `preloadCardArt`（fn）：対戦で使うデッキの画像を先に読んでおく（画面に出た時点で初めて読むと、出た瞬間に絵が無い・遅れて出る）。
- `attachCardArt`（fn）
- `ImagePool`（型）：再描画で DOM を作り直すとき、旧 DOM の <img> を新 DOM の対応位置へ移し替えて使い回す。
- `takeImagePool`（fn）
- `applyImagePool`（fn）
- `preserveImages`（fn）
- `hoverArt`（fn）：マウスのある端末で、カードに載せたときの拡大表示（lg）を出す。絵が無いカード・読めないときは何も出さない。

## public/src/choiceCounter.ts

- `choiceCounterView`（fn）：トグル選択の「選んだ量／上限」表示。上限ちょうどで見た目を変えるのは、これ以上選べないと一目で分かるようにするため

## public/src/deck/actions/cardArt.ts

- `cardArt`（fn）

## public/src/deck/logic/cardInfo.ts

- `NoteStatus`（型）
- `NOTE_LABELS`（const）
- `EraMark`（型）
- `ERA_MARK_LABELS`（const）
- `maxBp`（fn）：スピリット状態の最高レベルBP（ネクサス・マジックは null）。ブレイヴもスピリット状態のBPを表示する
- `braveConditionText`（fn）：合体条件の表示文言（例: "系統：「神星」" "コスト3以上" "「○○」" "効果の記述を持たないスピリット"）
- `braveSlotsText`（fn）：異魔神ブレイヴの左右の合体条件（braveSlots）。左右が同じなら1回だけ書く
- `braveBpGain`（fn）：合体時に加算されるBP（braveLevels の最高値。cores は常に0なので levels は1件想定）

## public/src/deck/logic/cardPoolLink.ts

- `CARD_POOL_LINK_LIMITS`（const）
- `DecodedCardPoolRule`（型）
- `uniqueRuleName`（fn）：既存のルール名と重なる場合、「名前 (2)」「名前 (3)」… と連番を付けて上書きを避ける
- `extractCardPoolRulePayload`（fn）：URL やハッシュから #r= の後ろの文字列を取り出す
- `encodeCardPoolRuleLink`（fn）：ルールをリンクのペイロード文字列（"1.<base64url>"）にする
- `decodeCardPoolRuleLink`（fn）：ペイロード文字列（または #r= 付き文字列）を検証してルールに戻す。壊れていたり上限を超えていたら null

## public/src/deck/logic/deckImport.ts

- `ImportResult`（型）
- `validateImport`（fn）

## public/src/deck/logic/deckLink.ts

- `DeckLinkEntry`（型）
- `compressBase64Url`（fn）
- `decompressBase64Url`（fn）
- `encodeDeckString`（fn）：デッキの配列をリンク／文字列の形にする
- `decodeDeckString`（fn）：リンク／文字列をデッキの配列に戻す。形がおかしければ Error を投げる（呼び出し側で理由を表示する）
- `extractDeckLinkPayload`（fn）：貼られたテキストからリンクの種類と中身を取り出す。リンク（#d= / #ds= つき）でも文字列そのままでもよい
- `sameDeckCards`（fn）：カード構成が同じか（cardId と枚数の組が一致するか）
- `ShelfImportPlan`（型）
- `planShelfImport`（fn）：棚へのまとめて追加の計画。同名で中身が同じなら飛ばし、中身が違えば「（2）」「（3）」…を付けて別に足す（上書きしない）

## public/src/deck/logic/deckStats.ts

- `DeckEntry`（型）
- `DeckStats`（型）
- `computeDeckStats`（fn）

## public/src/deck/logic/families.ts

- `FAMILY_GROUPS`（const）
- `colorGroupsOf`（fn）：持つカードの色のうち最多の色が7割以上ならその色、そうでなければ多色。持つカードが無いものも多色（系統・キーワードの見出し分け）
- `buildMentionedFamilies`（fn）：効果文の「系統：「X」「X・Y」」から拾った系統（cardId -> 系統の集合）

## public/src/deck/logic/filterState.ts

- `FilterType`（型）
- `FilterSummaryInput`（型）
- `activeChipCount`（fn）
- `hasActiveFilter`（fn）
- `matchesTypeFilter`（fn）

## public/src/deck/logic/keywords.ts

- `BURST_KEYWORD`（const）
- `UTRIGGER_KEYWORD`（const）
- `FilterKeyword`（型）
- `keywordFilterLabel`（fn）
- `ownedKeywordsOf`（fn）：カード自身が持つキーワード（shared/rules/level.ts の hasKeyword と同じ基準：kind:"keyword"・LABELED_KEYWORDS・kin…
- `buildMentionedKeywords`（fn）：効果文で扱うキーワード（cardId -> キーワード集合）。自身が持つキーワードは「持つ」側で拾うため除く
- `matchesKeywordFilter`（fn）：キーワード絞り込みの判定。両方オフになったときは系統と同じく「持つ」として扱う

## public/src/deck/logic/poolGroup.ts

- `CARD_TYPE_ORDER`（const）：デッキ欄（DeckPane.svelte）と共用するカード種別の並び順
- `colorGroupOf`（fn）：多色カードは単色と分けて "multi" 枠に入れる
- `groupKeyOf`（fn）
- `groupLabelOf`（fn）
- `compareByColorTypeCost`（fn）
- `PoolGroup`（型）
- `groupPoolCards`（fn）：段階表示（shown = visible.slice(0, limit)）から見出し付きグループを作る。

## public/src/deck/logic/series.ts

- `SERIES_LABELS`（const）：公式サイトの弾の一覧（Q&A 検索のページ。2026-12-23 時点）から、まだ入れていない先の弾まで入れてある。弾を足しても、ここは触らなくてよい
- `seriesOf`（fn）：プロモ（P001・PX01・X003A 等）は「-」が無く番号まで cardId なので、数字より前を弾とする
- `seriesGroupOf`（fn）：弾の絞り込みの値。BS・SD・BSC は弾そのもの、それ以外（P13・PX・SJ16 など）は「頭の英字@編の番号」（編ごとに分けて並べるため）
- `seriesLabel`（fn）
- `SERIES_ROWS`（const）
- `SeriesRow`（型）
- `SeriesEra`（型）
- `seriesByEra`（fn）：弾の絞り込みの並び：編 → 通常弾・デッキ・BSC・プロモ（2026-12-23 ユーザー）。空の編は出さない

## public/src/deck/logic/theme.ts

- `Theme`（型）
- `ThemeDef`（型）
- `THEMES`（const）
- `THEME_LABELS`（const）
- `THEME_SERIES`（const）：テーマに属する弾（未収録の将来弾も含め、収録されたら自動で拾えるように並べておく）
- `THEME_FAMILIES`（const）：収録弾に関係なくテーマに含める系統（両面カードは表の系統で見る）
- `THEME_CARDS`（const）：プロモ・PB・LM など、パック外の単発カードで間違いなくテーマに属するもの
- `themesOf`（fn）

## public/src/deck/state/buildEra.svelte.ts

- `SavedCardPoolRule`（型）
- `PoolSelection`（型）
- `RuleModalMode`（型）
- `customCardPoolRules`（const）
- `buildEra`（const）
- `ruleModal`（const）
- `openCreateRuleModal`（fn）
- `openEditRuleModal`（fn）
- `openImportRuleModal`（fn）
- `closeRuleModal`（fn）
- `consumeLocationHashRuleLink`（fn）：ページを開いたとき／ハッシュが変わったときの #r= を処理する。該当があれば true
- `setPoolSelection`（fn）
- `setBuildEra`（fn）
- `activeCustomRule`（fn）
- `activeCardPoolRule`（fn）：画面の選択から判定用の CardPoolRule を組み立てる（改定データ未読込中は banlist を落としてエラーを出さない）
- `activeRuleLabel`（fn）
- `saveCustomRule`（fn）
- `deleteCustomRule`（fn）
- `eraMarkOf`（fn）
- `buildEraProblems`（fn）：いまのデッキのうち、選んだルールでは使えないもの

## public/src/deck/state/cards.svelte.ts

- `CardNote`（型）
- `cardStore`（const）
- `loadCards`（fn）

## public/src/deck/state/deck.svelte.ts

- `deck`（const）
- `deckCards`（const）
- `cardOf`（fn）
- `deckTotal`（fn）
- `nameCount`（fn）：同名カードのデッキ内合計枚数（cardId が違っても同名なら合算する）
- `nameLimit`（fn）
- `addBlockReason`（fn）：追加できない理由（できるなら null）。トーストと＋ボタンの無効化で共有する
- `addCard`（fn）
- `removeCard`（fn）
- `validateDeck`（fn）：デッキ全体の制約検証。問題がなければ空配列
- `replaceDeck`（fn）：デッキ内容を丸ごと差し替える（読込・インポート・構築済みの共通の出口）

## public/src/deck/state/deckImage.svelte.ts

- `CopyDeckImageResult`（型）
- `deckImageUrl`（fn）
- `fetchDeckImageBlob`（fn）
- `copyDeckImageToClipboard`（fn）：Safari ではクリックと同期的に navigator.clipboard.write を呼ばないとユーザー操作扱いが切れるため、
- `downloadDeckImage`（fn）

## public/src/deck/state/deckLink.svelte.ts

- `linkImportResult`（const）
- `deckLinkUrl`（fn）
- `copyTextToClipboard`（fn）
- `importFromDeckLinkText`（fn）：リンク／文字列のテキストを読み込む。#d= も #ds= も文字列そのままも、すべて棚へまとめて追加する
- `consumeLocationHashDeckLink`（fn）：ページを開いたときの /d/<payload> と #d= / #ds= を処理する。該当があれば true

## public/src/deck/state/detail.svelte.ts

- `detail`（const）：詳細に出しているカード。mobile は画面いっぱいの欄を開いているか（スマホ用）。pinned はクリック・タップで固定しているか
- `hoverCard`（fn）：タッチのタップでも pointerenter は飛ぶので、マウスのときだけ拾う。固定中は切り替えない
- `leaveCard`（fn）
- `selectDetail`（fn）：クリック・タップしたカードを固定する（幅900以上のタッチ端末はマウスが無いので、これで詳細を出す）。同じカードをもう一度押すと固定を外す
- `unpinDetail`（fn）
- `pressPoolCard`（fn）：プールのカードを押したとき。− ＋ はカードに常に出ているので押しても出さない。スマホ（幅900未満）は詳細カラムが無いので画面いっぱいの欄で開く

## public/src/deck/state/favorites.svelte.ts

- `FavoriteList`（型）
- `favoriteLists`（const）
- `isFavorite`（fn）
- `isInFavoriteList`（fn）
- `favoriteCardCount`（fn）
- `toggleInList`（fn）
- `createFavoriteList`（fn）：リストを作る。cardId を渡すとそのカードを入れた状態で作る。作れたら id を返す（呼び出し側が追加先に選ぶ）
- `renameFavoriteList`（fn）
- `deleteFavoriteList`（fn）
- `favoritePicker`（const）：リスト選択シートの対象。シートは App 直下で描く（タイルの中で描くとタイルの重なり順に閉じ込められ、
- `openFavoritePicker`（fn）
- `closeFavoritePicker`（fn）

## public/src/deck/state/filters.svelte.ts

- `COST_CHIP_MAX`（const）
- `SortOrder`（型）
- `filters`（const）
- `filterColors`（const）
- `filterTypes`（const）
- `filterCosts`（const）
- `filterFlags`（const）
- `filterThemes`（const）
- `filterSeries`（const）
- `filterKeywords`（const）
- `filterFamilies`（const）
- `filterNotes`（const）
- `passesFilter`（fn）
- `visibleCards`（fn）：絞り込んで並べたカード。cardStore.cards は cardId 順なので、ID順はそのまま

## public/src/deck/state/hoverTip.svelte.ts

- `tip`（const）：マウスを載せたカードの横に浮かべる文字だけの欄。詳細カラムの hoverCard（250ms 遅れ）とは独立
- `showTip`（fn）
- `hideTip`（fn）

## public/src/deck/state/recipes.svelte.ts

- `recipes`（const）：構築済みデッキ（/api/deck-recipes）。選択欄に並べるだけなので、読み込み完了まで空
- `loadRecipes`（fn）

## public/src/deck/state/savedDecks.svelte.ts

- `coverEpoch`（const）：表紙カード変更をリアクティブに反映するためのカウンタ
- `deckCoverOf`（fn）
- `updateDeckCover`（fn）
- `SavedDeck`（型）
- `saved`（const）
- `saveCurrentDeck`（fn）
- `addSavedDecks`（fn）：棚への一括追加（リンク／文字列からの移行用 #943）。呼び出し側で検証してから渡す
- `ShelfImportReport`（型）
- `importDecksToShelf`（fn）：リンク／文字列で受け取ったデッキを棚へまとめて足す（#943）
- `loadSaved`（fn）
- `deleteSaved`（fn）
- `duplicateSaved`（fn）
- `renameSaved`（fn）

## public/src/deck/state/selection.svelte.ts

- `selection`（const）：− ＋ を出しているタイル。プールとデッキ欄に同じカードが並ぶので、cardId だけでなく置き場も含めて持つ
- `toggleSelection`（fn）

## public/src/deck/state/toast.svelte.ts

- `ToastAction`（型）：画面下の通知。同時に1件だけ出し、次が来たら置き換える
- `toast`（const）
- `showToast`（fn）
- `hideToast`（fn）

## public/src/effectText.ts

- `EffectBadgeKind`（型）
- `EffectSegment`（型）
- `effectBadgeKind`（fn）：【…】の中の文字だけで札の種類を決める（実物カードの印刷に対応）
- `effectSegmentHtml`（fn）：札・軽減シンボル・ただの文字を HTML に変える（innerHTML に入れるためエスケープ必須）。note は出す側が扱う
- `effectInlineHtml`（fn）：文字列中の【…】を種別ごとの札 HTML に変える。cardColors は、その文が載っているカードの色
- `effectLineSegments`（fn）：バースト効果の「召喚する／配置する」は、「コストを支払わずに」と書かれていなくても無償
- `burstConditionText`（fn）：【バースト：条件】／【Sバースト：条件】の条件部分。見出しが無ければ空

## public/src/handToggleChoice.ts

- `handToggleTarget`（fn）：同じカードの束（indices）のうち、クリックで送るインデックスと選択済みの枚数。
- `markSelected`（fn）：選択中の束に付ける印（「選択中 ×2」）

## public/src/lang.ts

- `savedLang`（fn）
- `loadLang`（fn）：画面を描き始める前に待つ。取れなければ日本語で続ける

## public/src/main.ts

- `view`（let）
- `ui`（const）
- `send`（fn）
- `rerender`（fn）
- `opponentOf`（fn）
- `byId`（fn）

## public/src/matchWait.ts

- `DeckChoice`（型）
- `WaitHandlers`（型）
- `WaitExtra`（型）
- `waitForOpponent`（fn）：待ちを始める。返り値を呼ぶと待ちをやめる（サーバーの列からも外す）

## public/src/renderer.ts

- `setCardDb`（fn）
- `cardByName`（const）
- `master`（fn）
- `registerDebugCards`（fn）
- `COLOR_SYMBOLS`（const）
- `levelOf`（const）：main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.currentLevel）
- `spiritHasKeywordView`（const）：main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.spiritHasKeyword）
- `instHasColorView`（const）：main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.instHasColor）
- `spiritHasFamilyView`（const）：main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.spiritHasFamily）
- `canBlockAttacker`（fn）：ブロック可能ハイライト用: blocker が attacker をブロックできるか。
- `hasMagicImmunityView`（const）：main.ts など既存の呼び出しを壊さないための別名（実体は shared/rules.hasMagicImmunity）
- `TargetSide`（型）：マジックが対象を必要とするか（"opponent" = 相手スピリット、"self" = 自分スピリット）
- `canAwaken`（fn）：【覚醒】を現在レベルで持っているか（判定はサーバー validateAwaken と同一の共有実装）
- `activatableAbility`（fn）：起動能力が今このスピリットで発動可能なら {effectId, costLabel} を返す
- `activatableAbilities`（fn）：発動可能な起動能力をすべて列挙する（合体ブレイヴのぶん＋ホスト自身のぶん。#772）
- `UiState`（型）
- `canDirectAttack`（fn）：指定アタック（canDirectAttack）を現在レベルで持っていれば対象条件を返す（共有実装）
- `matchesDirectedAttackFilter`（fn）：指定アタックの対象条件に相手スピリットが合致するか（判定はサーバーと同一の共有実装）。
- `escapeHtml`（fn）：innerHTML に差し込む文字列のエスケープ（ツールチップの効果テキスト強調表示で使用）
- `restHeldLeave`（fn）：止めて残しているカードを疲労の向きにする（同じ更新で疲労してから離れるとき。vfx/sync.ts から呼ぶ）
- `onLeaveVfx`（fn）：場を離れる演出が始まった（vfx/sync.ts から呼ぶ）
- `revealCardEl`（fn）：オープン・破棄で見せるカード1枚（名前・種別・コスト。絵があれば重ねる。カーソルで効果文）
- `render`（fn）
- `showWaiting`（fn）：ロビー側の表示制御
- `hideWaiting`（fn）
- `showToast`（fn）

## public/src/ui/activeEffect.ts

- `activeEffectPlain`（fn）：その効果の文（文字だけ）。どの効果か分からなければ空（カードと案内だけを出す）。
- `activeEffectHtml`（fn）
- `activeEffectThumb`（fn）：発動しているカードの小さな絵。画像が無ければ null

## public/src/ui/aiPacing.ts

- `AI_PACING_MS`（const）：1つの状態を見せる最低時間（ms）。調整しやすいようにここへ集約する
- `newLogLines`（fn）：前の盤面のログの最後の行より後ろが、この手で増えた行（ログは末尾60行だけ届く）
- `classifyAiStepMs`（fn）：前の状態との差分から、この状態を画面に残す最低表示時間を決める
- `AiPacer`（型）
- `createAiPacer`（fn）

## public/src/ui/banTimeline.ts

- `BanHistoryView`（型）
- `BAN_STATUS_TEXT`（const）
- `renderBanTimeline`（fn）：openEra の編の見出しまで送った状態で開く（null なら先頭から）

## public/src/ui/cardDock.ts

- `renderCardDock`（fn）：盤面を描き直すたびに呼ぶ。描き直しでカードもボタンも作り直されるので、欄の中身も作り直す。
- `installCardDock`（fn）

## public/src/ui/cardPickPanel.ts

- `activeRebirthInstanceId`（fn）
- `clearRebirthFieldHighlight`（fn）
- `toggleCardPick`（fn）：欄のカード（または欄に並んでいる場のカード）を押した。欄に無い key なら false
- `isCardPicked`（fn）
- `onCardPickClick`（fn）：欄の中を押したとき。欄の操作でなければ false。startPaying はコアが足りないときに支払いの画面へ移る（移ったら true）
- `driveCardPick`（fn）：状態が届くたびに、描く前に呼ぶ。送った答えの続きがあれば次の1枚を送る
- `cancelCardPickSend`（fn）：サーバーが断ったとき、もう一度選べる状態に戻す
- `renderCardPick`（fn）
- `rebirthFlashPick`（fn）：フラッシュの「転醒」ボタンを押した後に、前後の効果を見て決める欄。サーバーの選択待ちではないので、見出し以外は選ぶ欄と同じ形を画面で作る
- `renderCardPickWatch`（fn）：見ているだけの人の欄。画面の上に出し、カードを押すと効果文だけが出る。× で閉じたら、その選択の間は出さない

## public/src/ui/choiceBanner.ts

- `renderPendingChoiceBanner`（fn）
- `highlightActiveEffectSource`（fn）

## public/src/ui/choiceList.ts

- `ChoiceFilterUi`（型）
- `matchesChoiceFilter`（fn）
- `renderLeadOptionsChoice`（fn）

## public/src/ui/coreAllocSheet.ts

- `CoreAlloc`（型）：置き先ごとの数。選択が変わったら null に戻す
- `coreAllocCanMove`（fn）：場のカードを押して、もう1個置けるか（置く数が残り全部に届いていなければ置ける）
- `renderCoreAllocSheet`（fn）：open：広げているか。たたむと「置くコア n / m」と置くボタンだけになり、自分の場のカードを隠さない（スマホ。2026-11-28 ユーザー案）。
- `stepCoreAlloc`（fn）：−／＋ を押したときの次の配分。押せない操作（合計が残り全部を超える・0未満）は今のまま返す
- `coreAllocAnswer`（fn）：サーバーへ送る形。場に置かなかった残りはリザーブへ（サーバーは全部置かないと断る。画面にも「残りn個はリザーブへ」と出す）

## public/src/ui/coreIcon.ts

- `coreIcon`（fn）：コアの画像。文字の高さに合わせるため大きさは CSS（.core-icon）で em 指定

## public/src/ui/coreSpreadDock.ts

- `CoreSpreadPlan`（型）
- `spreadKeyOf`（fn）：予定がどの選択のものか（発生源カード＋全体個数＋行き先）。別の選択に切り替わったら予定は捨てる
- `pickedOf`（fn）：ここまでにサーバー側で取り除き済みの数
- `plannedOf`（fn）：ドックでためている予定の数（今の選択宛ての予定でなければ0）
- `spreadPlanTotal`（fn）
- `spreadDoneCount`（fn）：帯に出す「選んだ数」：サーバー側で取り除き済みの数＋ドックでためている予定の数
- `spreadSourceInfo`（fn）：取り元の表示名と、いま取り除けるコア数。行き先に応じた[ソウルコア]の扱いは共有ヘルパー removableCoresAt に揃える
- `spreadCapOf`（fn）：候補ごとの上限（サーバーが床・ソウルコアの行き先制限込みで送る。#1222）
- `stepSpreadPlan`（fn）：−／＋ や盤面クリックで予定を1つ動かす。押せない操作（候補外・0未満・取り元の上限超過・
- `driveCoreSpread`（fn）：状態が届くたびに呼ぶ。spread の選択が終わっていたら予定を捨て、
- `renderCoreSpreadDock`（fn）

## public/src/ui/deckShowcase.ts

- `setShowcaseCards`（fn）
- `openDeckPicker`（fn）
- `refreshLobbyDeckShowcase`（fn）
- `installLobbyDeckShowcase`（fn）
- `pickRandomAiDeckValue`（fn）：「ランダム対戦する」を押したときに呼ぶ。範囲内から抽選したデッキ値を返す。

## public/src/ui/deckVisuals.ts

- `SYMBOL_IMG`（const）
- `DeckColorSlice`（型）
- `DeckVisualSummary`（型）
- `getDeckCover`（fn）
- `getAllDeckCoverIds`（fn）：保存済みデッキに設定されている表紙カードIDをすべて返す（バトル時の切り札演出に使用）
- `setDeckCover`（fn）
- `renameDeckCover`（fn）
- `deleteDeckCover`（fn）
- `parseStarterLabel`（fn）：構築済みデッキの表示名から商品コード（SD01 等）とタイトル本体を切り分ける
- `summarizeDeck`（fn）：デッキ内のカード一覧から表紙（切り札）・色構成・タイプ内訳を算出する

## public/src/ui/deferredStats.ts

- `DeferredStatKey`（型）
- `setDeferredStatsListener`（fn）
- `holdDeferredStat`（fn）
- `releaseDeferredStat`（fn）
- `flushAllDeferredStats`（fn）
- `notifyDeferredStats`（fn）
- `deferredStatOffset`（fn）
- `deferredBurstCardId`（fn）

## public/src/ui/effectNotice.ts

- `NoticeKind`（型）
- `NoticeInput`（型）
- `clearEffectNotice`（fn）
- `enqueueNotices`（fn）
- `syncEffectNotice`（fn）：描画のたびに呼ぶ。ステップが進んだ古い通知は画面とキューから即座に外し、発生源のカードが場にいるときだけ光らせ直す

## public/src/ui/fieldCard.ts

- `DockAction`（型）
- `dockActionsOf`（fn）
- `BraveStackEntry`（型）：3つ以上合体したブレイヴの一覧（PC はツールチップ、スマホは下の欄 cardDock で中身と分離・交換を出す）
- `braveStackOf`（fn）
- `CardStateEntry`（型）
- `cardStatesOf`（fn）
- `renderField`（fn）
- `coreButtonsEl`（fn）：コア移動ボタン（+/−、および各レベルへのショートカット）。スピリットとネクサスで共用する
- `fieldCardEl`（fn）

## public/src/ui/grandwalkerCard.ts

- `showsInSpiritZone`（fn）：【転神】中の創界神ネクサスをスピリット段へ移して見せるかの唯一の判定（自分・相手・PC・スマホ共通）。
- `spiritRow`（fn）：スピリット段に並べる個体（スピリット・アルティメット＋【転神】中の創界神ネクサス）
- `nexusRow`（fn）：普通のネクサスと、場に出た順に1列で並べる（置き場ごとに並べると、配置のたびに後ろの置き場のカードがずれる）。instanceId は出た順の通し番号。
- `skillButtons`（fn）：使うコアの数で呼び分けるので「起動」ではなく「神技：N」「転神：N」と出し、1枚に2つあれば2つとも出す。コアが足りないものは押せない形で残りの数を出す
- `domainButtons`（fn）：【神技：N】のボタンに出ない、今使える起動効果。フラッシュで使う【神域】（CB07-CP01 ほか）と、
- `coreLockedNote`（fn）：コアを動かす場面（自分のメインステップ・支払い中）で押したときに出す理由

## public/src/ui/hand.ts

- `renderHand`（fn）
- `handCardEl`（fn）：手札・手元で同じ札（コスト・使える印・神速など）を出す。zone が "tegamoto" のときは

## public/src/ui/infoPanels.ts

- `activeDesignatedBlockerIds`（fn）：BS31-004-1 で指定され、いまブロックできる防御側の個体 ID 列（宣言済みの個体は除く）。
- `blockObligationReason`（fn）：【激突】や強制ブロック効果により、防御側が「ライフで受ける」を選べない理由を返す（受けられるなら null）。
- `soulCoreWhereText`（fn）：[ソウルコア]の所在を info パネルの「魂: …」項目用の文字列にする（docs/design/SOULCORE.md 案A-outside。
- `renderInfo`（fn）
- `flashBurstReveal`（fn）
- `renderBurst`（fn）：バーストエリア（docs/design/BURST.md）。セットされているか否かは公開情報（burstSet）だが、
- `renderBattle`（fn）

## public/src/ui/kourinOriginsModal.ts

- `hideKourinOriginsModal`（fn）
- `showKourinOriginsModal`（fn）
- `showKimeraCardsModal`（fn）
- `tryOpenStateModal`（fn）

## public/src/ui/lobby.ts

- `DECK_STORAGE_KEY`（const）
- `CUSTOM_DECK_PREFIX`（const）
- `SavedDeck`（型）：デッキビルダー（デッキ構築画面）と同じ保存フォーマット
- `customDecks`（const）：デッキ名 → カードリスト（cardId -> 枚数）。ページ表示時に読み込む
- `loadSavedDecks`（fn）
- `deckRecipes`（let）：おまかせデッキ。カードプールに合わせてサーバーが決めるので起動時に取得する
- `setDeckRecipes`（fn）
- `ALL_DECK_SELECT_IDS`（const）
- `showStarterDecks`（fn）
- `rebuildDeckSelects`（fn）：デッキ欄を作り直す：オリジナル（自作）を先頭、スタートデッキを後ろに見出しで分け、最後に使ったデッキを選んだ状態にする
- `rememberLobbyInputs`（fn）：名前とルームIDを覚える（ブラウザによっては読み直しで入力欄が戻らず、ルームIDが既定の room1 に戻ったため。2026-11-13 ユーザー報告：スマホ）
- `rememberDeckSelection`（fn）：選んだデッキを覚える（対戦後はページを読み直してロビーへ戻るため、覚えておかないと先頭に戻る）
- `ChangelogEntry`（型）
- `CATEGORY_MAP`（const）：コミットメッセージからカテゴリと表示テキストを抽出する
- `parseReleaseMessage`（fn）
- `loadChangelog`（fn）

## public/src/ui/mat.ts

- `renderMat`（fn）

## public/src/ui/millCount.ts

- `millPending`（fn）：まだ数えていない枚数（描画はデッキに足し、トラッシュから引く）
- `startMillCount`（fn）：何枚でも合わせて1秒ほどで数え終わるようにする（1枚ずつの間は 60〜150ms）
- `refreshMillTexts`（fn）：描画した直後にも呼ぶ（数えている途中で描き直されたとき、光らせるクラスを付け直すため）
- `markMillCount`（fn）：数える対象の文字の要素に印を付ける。base は破棄の後の（本当の）枚数

## public/src/ui/openPanelBottom.ts

- `trackOpenPanel`（fn）：欄を画面に足したときに1回だけ呼ぶ

## public/src/ui/oracleMode.ts

- `installOracleMode`（fn）
- `resetOracleSync`（fn）：対戦が始まった・つなぎ直したときに呼ぶ。次に届く盤面で送り直す
- `syncOracleMode`（fn）：盤面が届くたびに呼ぶ。ボタンは自分の場に創界神ネクサスがあるときだけ見せる

## public/src/ui/orderPick.ts

- `toggleOrderPick`（fn）
- `takeOrderPicks`（fn）
- `renderOrderPick`（fn）

## public/src/ui/payInput.ts

- `PAY_MODE_KEY`（const）：コアの支払い方式はブラウザごとに覚える。保存できない環境（プライベートモード等）では毎回「自動」に戻る
- `loadPayMode`（fn）
- `savePayMode`（fn）
- `payModeLabel`（fn）
- `payModeHint`（fn）
- `buildPaySources`（fn）：支払いモードの内容を確定して送信する。代替コスト（手札破棄／デッキ破棄）も一緒に送る
- `submitPaying`（fn）
- `changeAltPay`（fn）：支払いモード中に、代替コストの支払い量を変える。
- `startChoicePaying`（fn）：選択待ちで選んだカードのコストがリザーブだけでは足りないとき、通常の召喚と同じ
- `assignPayCore`（fn）：支払いモード中、指定スピリットにコアを1個割り当てる。合計が必要数に達したら自動送信する。
- `assignOneCore`（fn）：支払い元1つにコアを1個割り当て、必要数に達したら送信する。

## public/src/ui/payStages.ts

- `installPayStages`（fn）
- `usableOn`（fn）：1個体から取れる通常コア数。【神速】召喚は sokuPaySourceGrant が許した個体だけ（サーバー validateSummon と同じ共有実装）
- `initStagedPay`（fn）：すべての手動支払いを支払いシート（pay-sheet）で開くための初期化
- `reservePayableNow`（fn）：初期描画（mat.ts / infoPanels.ts）と部分更新（updatePayUi）で共有するリザーブの支払い可否判定
- `soulCoreRemovableOn`（fn）：その個体の[ソウルコア]を支払いで取り除けるか。割り当て済みの通常コアとの合計が、
- `soulCoreSelectableOn`（fn）：支払い元のソウルコアが、この段で札として選んでよい状態か（§8.4：選べるときだけ表示する）。
- `effectSummonSheet`（fn）：効果による召喚・配置の支払いを2段の画面で開く。②の置く数は index 番目から始める
- `openEffectSummonPay`（fn）
- `openEffectSummonScreen`（fn）：効果による召喚・配置で置く数を聞かれたら、−／＋ だけの画面でなく、手札からの召喚と同じ支払いの画面で開く
- `summonLevelChoosable`（fn）：通常の召喚・配置：②で Lv／置く数を選べるか
- `fillReserve`（fn）：欄を開いた時点で、リザーブの通常コアで払える分を入れておく（2026-12-23 ユーザー決定。「おまかせ」ボタンは廃止し、
- `openBravePay`（fn）：ブレイヴを残す（BRAVE.md §6.3）・分離（§6.4）の置くコアも、召喚と同じ支払いの画面で払う（コストが無いので②だけ）。
- `fillFromReserve`（fn）：自動でリザーブだけで払えるときに、最小の置き方までリザーブで埋めて②から始める（play.tryPlay から）
- `onPaySoulCoreToggle`（fn）
- `payReducing`（fn）：その「使う／使わない」を決めている間か。決めるまで支払いは始めない（同時に出すと、減る前のコストで払い始められて分かりにくい。2027-01-02 ユーザー決定）
- `syncPayDelta`（fn）：支払い元のコア増減表示（スマホ: .spread-core-delta「→N」＋ソウルコア絵 / PC: 場は .pay-badge、リザーブは .pay-take-badge）を
- `updatePayUi`（fn）
- `togglePayReserveSoulCore`（fn）：2段支払いシート中：リザーブのソウルコアを現在の段で使う／使わない切り替え（mat.ts・シート共通）
- `togglePayFieldSoulCore`（fn）：2段支払いシート中：盤面カードのソウルコアを現在の段で使う／使わない切り替え
- `assignPayReserve`（fn）：盤面のリザーブをクリックしたときの入口（main.ts から呼ぶ）
- `assignPayStageCore`（fn）：フィールドの個体を押したときの入口（payInput.assignPayCore から呼ぶ）
- `togglePayPreludeByInstance`（fn）：盤面のスピリットをクリックしたときの summonPrelude 選択切り替え（play.ts から呼ぶ）
- `onPayStageClick`（fn）
- `payStageHeading`（fn）
- `renderPayStageSheet`（fn）
- `renderHandPickBar`（fn）：BS08ビクティム（handDiscard）：支払いの欄を開く前に破棄する手札を選ぶ帯（0枚可。PC・スマホ共通）

## public/src/ui/paying.ts

- `payableFieldCores`（fn）：支払いに使える自分のフィールドのコア総数（スピリット/ネクサス上）。
- `spendableNormals`（fn）：1個体から支払いに使える通常コアの数。[ソウルコア]（専用ボタンで払う）と、コアの下限（GameView.costSpendable。#743）で取れないぶんを除く
- `payingIsCostOnly`（fn）：コストだけの支払い（ブロックの追加コスト・【迷彩】・手札から使う効果）。置くコアが無いので[ソウルコア]は「コストに使う」だけ選べる
- `payingStageNeeds`（fn）：支払いモードで満たすべきコア数を、コスト（①）と置くコア（②）に分けて返す。
- `PaySourceSplit`（型）：支払い元ごとのコア内訳（通常コアと[ソウルコア]を分けて持つ。将来[ソウルコア]が稼働したときにバッジを足せる形）
- `paySourceSplitOf`（fn）
- `payingNeed`（fn）：支払いモードで満たすべき合計コア数（フィールド割り当て＋リザーブの合計がこれに達すれば送信可能）
- `payingStageFilled`（fn）：2段の画面で、その段にいま積んである数（リザーブ・フィールド・[ソウルコア]）。
- `payingRemaining`（fn）：支払いモードでの残り不足コア数（0なら送信可能）
- `PayingState`（型）：支払いモード：コストをフィールドのコア／代替コストで賄うための一時状態
- `AltPayInfo`（型）：この支払いで使える代替コストの種類と上限。
- `exReductionSymbolsFor`（fn）：《継召》(kind:"exTrashReduction")：除外するトラッシュカードのシンボル列（effectiveCost の第5引数へ渡す）。
- `ExReductionGroup`（型）：《継召》：同一カードごとの除外候補グループ。同一カードは1ボタンにまとめ、count で枚数を選ぶ
- `exReductionEffectiveCount`（fn）：《継召》：選ばれた除外カードが軽減に効く個数（色ごとに軽減シンボル数で頭打ち）。
- `exReductionPickedIndices`（fn）：《継召》：各グループの選択枚数から、実際に除外する trashCards 内インデックスを返す
- `payingCardId`（fn）：支払いモードで使える代替コストを求める。**サーバーの上限計算と同じ式にすること**
- `payingSoulCoreError`（fn）：F8（BS31-088-2・BS31-101-2）：支払いに[ソウルコア]が必須のとき、shared/cost.ts の soulCorePaymentError で
- `payingAltPay`（fn）
- `payingShinsokuAssistCandidates`（fn）：kind:"payAssistByExhaust"：この支払いで選べる肩代わり候補
- `payingShinsokuAssistDiscount`（fn）：選択済みの肩代わり候補ぶんの合計割引
- `payingOnsokuEntry`（fn）：【音速】（#2525）の支払い中か。①コスト段で創界神ネクサスを押した分（costAssigned のうち候補の個体）が
- `payingGrandwalkerAssigned`（fn）：①コスト段で創界神ネクサスに割り当てた分（payingShinsokuAssistDiscount と並ぶ肩代わり額）
- `payingTrashCoreToFieldGrant`（fn）：F5253-29（BS53-029）：トラッシュの[ソウルコア]以外のコアを自分のスピリット/創界神ネクサスに置いて払う支払い中か
- `payingTrashCoreToFieldAssigned`（fn）：①コスト段でスピリット/創界神ネクサスに割り当てたトラッシュからのコア置き先（paySources とは分けて送る）
- `payingOppReserveMax`（fn）：相手リザーブから召喚コストに充当できる上限（BS36-016-2）。効果が無い／対象外の支払いでは0。
- `payingBlockFieldSatisfied`（fn）：ブロックの fieldCoreToTrash 分（フィールドのコアでしか払えない分）を満たしているか。
- `payingMillDeckMax`（fn）：F12（BS33-019-1）：召喚時にデッキ上から破棄できる最大枚数（対象外の支払いなら 0）
- `payingMillDeckCountAffordable`（fn）：Q5530：破棄枚数 count のときのコスト＋最小維持コアが払えるか（召喚できない枚数は選べない）
- `payingPreludeSpecs`（fn）：kind:"summonPrelude"（N3：BS39-023-1・BS39-040-1）：この支払いで発動する召喚前効果の一覧。
- `payingPreludeError`（fn）
- `payingPreludeDestroyIds`（fn）
- `payingPreludeReturnedCores`（fn）
- `extraCostExcludes`（fn）：召喚の追加コストの手札が「破棄」ではなく「ゲームから除外」か
- `summonExtraDiscardPlan`（fn）：召喚のために破棄する手札（kind:"summonExtraDiscard"（X13-12）と、手札の破棄で払うフラッシュ召喚（SD41-002））。
- `summonExtraExcludePlan`（fn）：召喚の追加コストでトラッシュからゲームから除外するカード（kind:"summonExtraExclude"：CB06-041）

## public/src/ui/pcThemeSwitcher.ts

- `PcThemeId`（型）
- `PC_THEME_LABELS`（const）
- `installPcThemeSwitcher`（fn）
- `isDevHost`（fn）：手元の開発環境（localhost）か。テスト用の部品を本番に出さないために見る

## public/src/ui/phaseBar.ts

- `renderPhaseBar`（fn）

## public/src/ui/play.ts

- `confirmExtraCost`（fn）：器BM（BS13-043 鳥人イカロッシュ）／器BU（BS13-047 深海大帝ノーグ・デンス）：
- `sendCoreRemove`（fn）：スピリット／ネクサスからコアを1個取り除く。
- `sendSoulCoreRemove`（fn）：[ソウルコア]をリザーブへ戻す。取り除くと維持コアを割るなら確認を取る（通常コアと同じ流れ）
- `sendPlay`（fn）：カード種別に応じたアクションを送信する（paySources/targetInstanceId/levelは値がある場合のみキーを含める）
- `magicRequiresSoulCore`（fn）：使うタイミングのマジック効果に requiresSoulCorePayment（BS31-101-2）があるか
- `startTrashSummon`（fn）：トラッシュ一覧の「召喚」ボタンから支払い画面を開く（F8：BS31-088-2 の summonFromTrash）
- `startTrashDeploy`（fn）：トラッシュ一覧の「配置」ボタンから支払い画面を開く（F1012-22：CB10-071-1 の deployFromTrash）
- `tryPlay`（fn）：軽減後コスト（+維持コア）がリザーブで足りるなら即送信、足りなければ支払いモードを開始する
- `tryResolveCardChoice`（fn）：pendingChoiceが自分宛かつkind:"card"・cardZone:"hand"、クリックしたhandIndexが候補内なら
- `onBurstSetClick`（fn）：バーストセットボタン（docs/design/BURST.md）。すでにバーストがセットされている場合は
- `onActivateSetBurstClick`（fn）：セット中バーストの「発動する」ボタン（flashActivate。G51-4）。押した要素がそのボタンなら発動を送る
- `onHandAbilityClick`（fn）
- `onTrashAccelClick`（fn）：トラッシュから直接使う【アクセル】（BS42-XX01-1）。手札の onHandAbilityClick と同じ支払いUIへ入る
- `onTrashMagicClick`（fn）：トラッシュから直接使うマジック（allowFromTrash）。支払いUIへ入る
- `onHandBurstEffectClick`（fn）：手札のマジックのバースト効果を発揮する（handBurstEffectGrant）。通常のマジック使用（onHandClick）とは別操作
- `chooseBraveSummon`（fn）：ブレイヴの召喚方法を選んだ。"single"＝スピリット状態で単体召喚（通常の召喚フロー）、それ以外は合体先の instanceId＝ダイレクトブレイヴ
- `buildKourinAction`（fn）：ui.kourinSelect から送信する kourin 操作を組み立てる（通常／手元／トラッシュ／ライフ払い／煌臨元コア払い）
- `onTrashKourinClick`（fn）：トラッシュから直接《煌臨》する（SD45-CP01）。手札／手元と同じ対象選択へ入る
- `executeHandUsageOption`（fn）：共有の handUsageOptions / tegamotoUsageOptions / tegamotoFaceDownUsageOptions から選ばれた1項目を実行する（…
- `proceedHandSummon`（fn）：召喚・配置を選ぶと決まった手札カードをそのまま進める（PC の確認欄・スマホのドック共通）
- `onHandClick`（fn）
- `onTegamotoClick`（fn）：手元のカードを押したとき：tegamotoUsageOptions の一覧だけを見て実行／確認欄を開く
- `onTegamotoFaceDownClick`（fn）：裏向きの手元のカードを押したとき：持ち主へ中身と操作（召喚・使用）を手元と同じ確認欄に出す（S3）
- `startMagic`（fn）：使うタイミングが決まったマジックを使用へ進める。選ばせたときだけ timing を送信に付ける
- `tryResolveChoice`（fn）：pendingChoiceが自分宛かつクリックしたinstanceIdが候補内なら resolveChoice を送信する。
- `onMySpiritClick`（fn）
- `sendAttack`（fn）：アタックの追加コスト（attackPayToll）：リザーブで払えるならそのまま送り、足りなければ支払いモードへ入る（ブロックと同じ。2026-10-11 ユーザー確認）
- `onOppSpiritClick`（fn）

## public/src/ui/rebirthFlash.ts

- `onRebirthFlashButton`（fn）：すぐには使わず、転醒前と転醒後の効果を見て決める欄を開く（2027-01-01 ユーザー指摘）
- `onRebirthConfirmClick`（fn）：決める欄が開いている間のクリック。開いていなければ何もしない

## public/src/ui/regulation.ts

- `BanlistCardEntry`（型）
- `BanlistEraData`（型）
- `setBanlistApiData`（fn）：GET /api/banlist の応答を受け取り、一覧表示用データと shared の判定データの両方を更新する
- `currentRegulation`（fn）
- `installRegulationUi`（fn）
- `openBanlistModal`（fn）
- `closeBanlistModal`（fn）

## public/src/ui/spectate.ts

- `noteSpectatedView`（fn）
- `sideWord`（fn）：画面に出す「あなた／自分」と「相手」。観戦中はどちらも対戦者の名前にする。
- `isSpectating`（fn）
- `spectateStepText`（fn）：中央の案内。バトル中は battle-info の側に出すので null
- `spectateBattleText`（fn）
- `renderSpectateButtons`（fn）：対戦の操作のボタンを消し、観戦のボタンだけを出す。描画がボタンを出し終えたあとに呼ぶ
- `spectatedHandEls`（fn）：観戦中の下側の手札。見せていない対戦者の分は中身が届かないので、枚数だけ裏向きで並べる
- `SpectateTableRow`（型）
- `spectateRow`（fn）：「いまのロビー」の一覧に、公開ルームと並べて出す行
- `offerSpectate`（fn）
- `installSpectate`（fn）
- `spectatorsBadge`（fn）：相手の情報の行は描くたびに中身を作り直すので、同じ要素を差し直してもらう（ui/infoPanels.ts）

## public/src/ui/spiritLayout.ts

- `saveSpiritScroll`（fn）
- `layoutSpirits`（fn）
- `revealBattlingSpirits`（fn）
- `revealTenshinCards`（fn）
- `installSpiritLayout`（fn）

## public/src/ui/statusMenu.ts

- `installStatusMenu`（fn）

## public/src/ui/tegamotoPanel.ts

- `renderTegamotoPanel`（fn）

## public/src/ui/tooltip.ts

- `currentHoverCard`（let）
- `showCardLarge`（fn）
- `cardLargeShown`（fn）
- `suppressEffectTooltip`（fn）
- `hideEffectTooltip`（fn）
- `setupEffectTooltip`（fn）

## public/src/ui/vfx/battle.ts

- `playAttackDeclaration`（fn）：6. アタック宣言・ブロック激突・ライフダメージ・効果発動タグ・フェーズ帯
- `drawAttackVector`（fn）
- `playBlockClash`（fn）
- `playLifeDamageVfx`（fn）
- `showPhaseRibbon`（fn）
- `EffectMeta`（型）
- `classifyEffectEvent`（fn）
- `playEffectPlateVfx`（fn）：破壊時・消滅時など既に盤面から消えたカード（または重要な誘発効果）のための中央コンパクト効果発揮プレート
- `playDrawVfx`（fn）：ドロー演出（デッキ→手札への光カード軌跡＋枚数ポップ）
- `playRevealCardsVfx`（fn）：カードオープン演出（デッキトップやバースト公開を中央へコンパクト展開）
- `playCardEffectTrigger`（fn）

## public/src/ui/vfx/burst.ts

- `playBurstActivationVfx`（fn）：3. バースト発動演出（裏向きカードの周囲に属性色の波動が広がる → 裏返る → カード画像と名前を表示）
- `burstGridTextureCache`（const）：バースト用の高密度デジタル格子円盤を Canvas でプロシージャル生成して色別キャッシュする
- `seededRng`（fn）
- `getBurstGridTexture`（fn）
- `buildBurstFlipCard`（fn）：裏面（/imgs/card-back.jpg）から表面（カード画像 or 属性クレスト面）へ高速3D回転して開くカード要素
- `buildBurstCrestFace`（fn）
- `playBurstSetVfx`（fn）：バーストをセットしたときの短い演出（裏向きカードがバースト枠へ収まる。自分・相手とも）
- `playBurstDiscardVfx`（fn）：セット中のバーストが効果や上書きで破棄されたときの短い演出（裏向き→表向きで正体を見せてトラッシュへ消える）

## public/src/ui/vfx/common.ts

- `VfxMode`（型）
- `PreviewVfxKind`（型）
- `SignatureSpec`（型）
- `SIGNATURE_PATTERNS`（const）：代表的な名スピリット・切り札向けの専用称号（上から優先マッチ）
- `KeywordVfxSpec`（型）
- `KEYWORD_VFX_MAP`（const）：KEYWORD_REGISTRY の vfx 付き項目から導出（帯を持たないキーワードは含めない）
- `ATTACK_CHECK_KEYWORDS`（const）：攻撃宣言の時点で演出を出すキーワード（優先度順）。アタック宣言そのもので効果が出るものだけ。
- `KEYWORD_LABEL_LOOKUP`（const）：ラベル長降順でログ・見出しからキーワード名を照合するテーブル
- `COLOR_CALLSIGN`（const）
- `COLOR_HEX`（const）
- `BurstColorTheme`（型）：バースト発動時の6色別ビジュアルパレット（覇王アニメ風の光柱・放射閃光・破片カラー）
- `BURST_COLOR_THEME`（const）
- `CachedCardRect`（型）
- `CardStateSnap`（型）
- `VfxSnapshot`（型）
- `snap`（const）
- `activeCutinTimer`（const）
- `activeAttackRibbonTimer`（const）
- `activePhaseRibbonTimer`（const）
- `activeKeywordBannerTimer`（const）

## public/src/ui/vfx/coreFlow.ts

- `CoreFlowParams`（型）
- `isCardVisibleInBoard`（fn）：カードが画面内かつスクロール可能な親枠の可視範囲に入っているか（見えない段の創界神へ画面外へ飛ばさない）
- `playCoreFlow`（fn）：実戦と演出テストパネルの共通本体
- `playCoreFlowVfx`（fn）

## public/src/ui/vfx/keywordSource.ts

- `keywordSourceName`（fn）：ログの文から、キーワードの演出に出すカード名を取り出す。

## public/src/ui/vfx/keywords.ts

- `detectKeywordFromText`（fn）：4. キーワード効果ごとの専用演出（激突・神速・暴風・呪撃・粉砕・覚醒・聖命・強襲・装甲・氷壁・光芒 等）
- `PASSIVE_KEYWORDS`（const）：常在効果キーワードは発動演出を出さない
- `playKeywordVfx`（fn）

## public/src/ui/vfx/kourin.ts

- `KOURIN_TOTAL_MS`（const）
- `KourinVfxParams`（型）
- `playKourin`（fn）：実戦と演出テストパネルの共通本体
- `playKourinVfx`（fn）

## public/src/ui/vfx/magic.ts

- `playMagicCastVfx`（fn）：2. マジック使用演出（メイン / フラッシュ別の幾何学魔法陣＆カード詠唱）
- `buildMagicSealCrest`（fn）
- `extractMagicSummary`（fn）

## public/src/ui/vfx/queue.ts

- `VfxChainTone`（型）：0. 連続自動処理の順次再生キュー＆「処理の流れ」チェーン・トラッカー
- `VfxQueueStep`（型）
- `MAX_VFX_QUEUE_STEPS`（const）
- `vfxQueueSteps`（let）
- `vfxQueueIndex`（let）
- `vfxQueueCompleted`（let）
- `vfxQueueTimer`（let）
- `vfxChainDismissTimer`（let）
- `vfxIdleListeners`（const）
- `notifyVfxQueueIdle`（fn）
- `isVfxQueueBusy`（fn）：現在の演出キューが再生中か（AI戦の次状態反映を演出完了まで待つために使う）
- `onVfxQueueIdle`（fn）：演出キューが完走またはスキップで終了した瞬間に1回呼ばれるコールバックを登録
- `setChoiceDefer`（fn）
- `stopVfxQueue`（fn）
- `buildChainItemEl`（fn）
- `renderChainTracker`（fn）
- `updateChainTrackerUI`（fn）
- `advanceVfxQueue`（fn）
- `enqueueVfxSteps`（fn）：演出ステップをキューに投入する。
- `playVfxQueue`（fn）
- `currentVfxMode`（fn）
- `isPcVfxEnabled`（fn）
- `ensureLayers`（fn）
- `collectFieldInstances`（fn）
- `resolveAceSpec`（fn）：名前を大きく出す演出は X 系のレアとデッキの切り札だけ。アルティメット全部・コスト5以上・M レアにも出ていて多すぎた（2026-12-02 ユーザー指摘）
- `primaryColorOf`（fn）
- `secondaryColorOf`（fn）
- `cardElementById`（fn）
- `centerInBoard`（fn）：盤面要素の相対座標（#pc-vfx-layer 基準）を取得する
- `captureCardRects`（fn）：現在のフィールド上カード位置をスナップショット記録（次フレームで破壊/バウンスされた際の発生座標に使う）
- `clearActiveCenterCutin`（fn）

## public/src/ui/vfx/rebirth.ts

- `REBIRTH_FLIP_MS`（const）
- `REBIRTH_TOTAL_MS`（const）
- `REBIRTH_VANISH_MS`（const）
- `REBIRTH_EFFECT_MS`（const）
- `KONGEN_FLIP_MS`（const）
- `KONGEN_TOTAL_MS`（const）
- `COUNT_UP_MS`（const）
- `COUNT_UP_AFTER_FLIP_MS`（const）
- `REBIRTH_TRAVEL_MS`（const）
- `flipTravels`（fn）：表と裏で置き場（スピリットの段・ネクサスの段）が変わるか
- `showFlipStill`（fn）
- `holdGap`（fn）
- `isFlipHidden`（fn）
- `hideRealCardForFlip`（fn）
- `revealRealCardAfterFlip`（fn）
- `RebirthKind`（型）
- `RebirthVfxParams`（型）
- `playRebirth`（fn）：実戦と演出テストパネルの共通本体
- `playFlipVfx`（fn）
- `playKongenKaikiVfx`（fn）
- `CountUpVfxParams`（型）
- `playCountUp`（fn）：カウント増加：光の粒がカード（またはボイド側）からカウントの帯へ弧を描いて飛び、届いた瞬間に数字が切り替わる（0.4秒・操作を待たせない）
- `playCountUpVfx`（fn）

## public/src/ui/vfx/removal.ts

- `resolveLeaveOrigin`（fn）：5. 破壊・消滅・手札戻し（バウンス）・デッキ戻し・デッキ破棄ごとの専用演出
- `playDestroyVfx`（fn）
- `resolveSoulCoreOrigin`（fn）：ソウルドライブで除外される直前のソウルコアの位置を盤面座標に解決する（PC・スマホ両対応）
- `playSoulCoreShatterVfx`（fn）：ソウルコアがその場で割れて消える短い演出（画面揺れなし・操作を妨げない）
- `playBounceToHandVfx`（fn）
- `playReturnToDeckVfx`（fn）
- `playDeckMillVfx`（fn）
- `spawnActionTag`（fn）
- `drawSokuZipTrail`（fn）
- `buildBattoDrawEffect`（fn）：【抜刀】：実物の刀を描かず、鯉口の閃光リング → 軸に沿って一直線に引き抜かれる白銀・金色の光条 → 抜刀気流のみで表現
- `drawBofuVortexSvg`（fn）：【暴風】：相手スピリット欄を横切る翠の渦巻き疾風リボン（SVG）
- `drawCurvedReturnArc`（fn）
- `drawKyoshuEnergyBeam`（fn）：【強襲】：疲労させたネクサスから回復したスピリットへ走る紅金エネルギービーム（SVG）

## public/src/ui/vfx/stateChange.ts

- `noteOwnCoreAction`（fn）：自分の操作（手動コア移動・コスト支払い）で減るコアを記録し、状態変化演出の対象から外す
- `consumeOwnCoreSpend`（fn）
- `pruneOwnCoreSpends`（fn）
- `captureCardStates`（fn）：現在のフィールド上カードの状態（コア数・Lv・BP・疲労）をスナップショット記録する
- `CardStateChangeOptions`（型）
- `playCardStateChangeVfx`（fn）：効果・コストによる疲労、コア減少、Lv/BP低下をその場で短く（0.6秒前後）まとめて1段で表示する（#1031）

## public/src/ui/vfx/summon.ts

- `playLandingPulse`（fn）：1. 召喚・着地演出
- `showAceSummonCutin`（fn）
- `buildSymbolCrest`（fn）

## public/src/ui/vfx/sync.ts

- `resetBattleVfx`（fn）：7. リセット・試写・メイン同期エントリポイント
- `findSampleCard`（fn）
- `previewBattleVfx`（fn）：表示設定パネル・演出テストパネルから個別再生できるデモ実行関数（実戦と同じ関数で再生する）
- `syncBattleVfx`（fn）：renderer.ts の render() 末尾（フィールドDOM描画完了後）から毎回呼ぶ

## public/src/ui/vfx/testPanel.ts

- `StudioSection`（型）：8. PC専用「演出テストパネル」（開いたまま各演出をワンクリックで連続再生できる）
- `STUDIO_SECTIONS`（const）
- `toggleVfxTestPanel`（fn）
- `studioAutoHideTimer`（let）
- `studioAutoHideEnabled`（let）
- `flashHideStudioForDemo`（fn）：演出再生中、テストパネルを一時的に退避して盤面の隅（自分のライフ・バースト枠等）まで完全に視認できるようにする
- `ensureVfxTestPanel`（fn）
- `installVfxTestPanel`（fn）

## public/src/ui/vfx/uTrigger.ts

- `UTriggerPlacedItem`（型）：3.5 アルティメットトリガー（Uトリガー）専用演出（ロックオン → デッキトップ3D反転＆コスト比較 → ヒット／ガード判定）
- `playUltimateTriggerVfx`（fn）
- `buildUtFallbackFace`（fn）
