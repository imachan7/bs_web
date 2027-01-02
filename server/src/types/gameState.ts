// 対戦全体の状態 GameState（サーバーだけが持つ。クライアントへは GameView に写して渡す）
import type { EffectAction, IfCond } from "./effectAction"
import type { RevealedExtraToHandSlot } from "./effectDefOpenedBy"
import type { DeclaredBurst, PendingChoice, ResumeFrame } from "./choice"
import type { MagicSlot } from "./leaveCause"
import type { MonthDay } from "../../../shared/rules/dateRange"
import type { BurstEffectSuppression } from "../../../shared/board"
import { PlayerId, Phase, Color, CardType, Keyword, GameEvent, EndStepLock, DestroyContext, CardInstance, PlayerState, BattleState, TimedRecord, KourinThisTurnRecord, SummonThisTurnRecord } from "../type"

// 合体スピリットが場を離れたとき、残さないブレイヴの行き先（合体していたスピリットと同じ領域）
export type BraveLeaveDest = "trash" | "hand" | "deckTop" | "deckBottom" | "tegamoto" | "excluded" | { kind: "kourinOrigin"; hostInstanceId: string }

// ゲーム全体の状態（サーバーで一元管理）
export interface GameState {
    gameId: string
    matchDate: MonthDay // 対戦を作ったときの日本標準時の月日（期間つきの効果が読む。途中で日が変わっても変えない）
    turn: number // 通算ターン数（p1→1, p2→2, ...）
    turnPlayer: PlayerId
    phase: Phase
    priorityPlayer: PlayerId
    isFlashTiming: boolean
    flashCount: number
    battle: BattleState | null
    players: Record<PlayerId, PlayerState>
    log: string[]
    winner: PlayerId | null
    // 「このバトルが終了したとき、アタックステップを終了する」の予約。1件でも、バトル終了時に終了できるもの（attackStepEndBlockedByEffect＝Q7506・cond＝F17）があれば終了する。発生源は、発揮中の白のマジック/【アクセル】を無効にする効果（Q7463・Q23018）が自分の分だけを消すために持つ
    endAttackStepReservations?: { pid: PlayerId; cond?: IfCond; sourceCardId?: string; sourceType?: CardType; sourceColors?: Color[]; fromAccel?: true }[]
    endAttackStepAfterBattle: boolean // 今のバトルが終了したときアタックステップを強制終了するか（サイレントウォール用）
    consecutiveAttackPending?: { pid: PlayerId; instanceId: string } // バトル終了後に続けてアタックする予約。settleAfterResolution が forceEndTurnIfFlagged の直後に読む（Q20593・Q20596）
    extraStepAfterAttackUsed?: true // BS15-X04 Lv2 をこのターンに使った（ターン終了でリセット）
    extraStepsDoneAfterAttack?: string[] // C16B-15（CB16-073・Q23889）：このアタックステップ終了後にすでに追加で行ったステップ名（同じステップは2回行えない）
    extraDrawStepDoneThisTurn?: true // F47-8（BS47-038）：このターンに追加ドローステップを行った（1回限り・再発しない。ターン終了でリセット）
    attackStepSeq?: number // F47-14（BS47-081）：アタックステップ開始ごとにインクリメントする通し番号（追加アタックステップを区別）
    extraMainStep?: true // BS15-X04 Lv2 で行っている追加のメインステップ中。アタックステップへは進めず、ターン終了でエンドステップへ（ターン終了でリセット）
    secondMainStep?: true // 第2メインステップ中（アタックステップの後にもう一度行うメインステップ。先攻1ターン目を除く全ターンに存在。2026-10-06）。アタックステップへは進めず、ターン終了でエンドステップへ（ターン終了でリセット）
    skipCoreStepNow?: true // 追加ターンでコアステップを行えない印（advanceTurnPlayer が立て、コアステップ終了時に消費する）
    skipMainStepNow?: true // リフレッシュステップで skipMainStep を使い切った＝このターンのメインステップ区間を飛ばす（区間が消費する）
    extraTurns?: { pid: PlayerId; skipSteps?: ("core" | "main")[]; by: { pid: PlayerId; kinds: ("spirit" | "grandwalker")[] } }[] // このターンの後に行う追加ターンの列（積んだ順。extraTurnAfterThis が積み、advanceTurnPlayer が先頭から消費）
    isExtraTurn?: true // 現在進行中のターンが効果で追加されたターンか（advanceTurnPlayer が設定・解除。F48-1・BS48-010）
    cancelNextExtraTurnCount?: number // F48-6 ①（BS48-040-1）：次の追加ターンを打ち消す回数（extraTurn.ts の予約入口で1つ消費）
    lastRegularTurnPlayer?: PlayerId // 追加ではないターンを最後に行った人（追加ターンに入るときに書き、列が空になって次のふつうのターンへ進むときに消す。Q19560）
    oweSecondMain?: true // このターンにアタックステップを経由した＝第2メインステップがまだ残っている（toAttackPhase で立て、第2メインステップへ入るときに消す）
    secondMainDone?: true // このターンに第2メインステップを既に行った（BS10-008 の追加アタックステップの後には第2メインをもう行わない。ターン終了でリセット）
    gameRestartCount?: number // restartGame の実行回数。0超＝使用済み（どちらのプレイヤーが使っても）。再開で消さない。stepTriggers・endTurn が「この誘発の解決中に再開したか」を前後の比較で見る
    extraTurnStepsPending?: true // GX08：アタックステップ終了後にコア〜アタックの各ステップを1回ずつ行う予約（PhaseManager.endTurn が消費。ターン終了で消える）
    gx08ExtraMain?: true // GX08 の追加メインステップ中（入れ替わりターンでもこの直後は追加アタックステップへ進む。toAttackPhase・ターン終了でリセット）
    extraAttackStepPending?: true // **アタックステップとエンドステップをもう1回ずつ行う**（BS10-008 火星神龍アレス・ドラグーン）。
    inExtraAttackStep?: true // extraAttackStepPending で入った追加アタックステップ中（入れ替わりターンでもメイン・リフレッシュを挟まずエンドへ進む）
    afterAttackResumeMain?: true // 入れ替わりターンのアタックステップ終了後、追加ステップ解決後に本来のメインステップへ戻る印
    swappedStepsPid: PlayerId | null // 【煌革命】（BS42-X05）：リフレッシュステップとアタックステップを入れ替えて行うプレイヤー（次の【煌革命】まで持続。ゲーム再開で null。Q6817・Q6818）
    endTurnPending?: true // 効果で今のターンをただちに終了させる予約（BS37-X06 維持神ヴィシューテン）。派生効果・宣言済みバースト・ドローステップの通常ドローまで待ってからエンドステップ無しで終了する（Q6077〜Q6079・Q6081）
    // PhaseManager.endTurn が「エンドステップの誘発を解決した直後・一時状態のリセット群の前」でこれを見て、
    // ターンプレイヤーを交代せずアタックステップへ戻す。**一度使ったら消す**（同じターンに何度も戻らないため）。
    // ⚠️ この位置より後ろでリセットするとターン終了時の一時状態（tempBpBuff 等）が消えてしまうので、
    // 分岐はリセット群より前でなければならない
    levelCostOrder?: string[] // Lvコストを変える効果が働き始めた順（shared/rules/levelCostOrder.ts）
    timedEffects: TimedRecord[] // 期間つき効果の記録（docs/design/TIMED_EFFECTS.md）。ターン終了・バトル終了で until に応じて消える
    endStepLocks: EndStepLock[] // エンドステップを数える封印（BS10-108 ルナティックシール）。**ターン終了でリセットしない**
    effectHandBans?: { ownerPid: PlayerId; targetPid: PlayerId; rootEffectId: string; sourceType: CardType }[] // 解決中の効果が終わるまで相手の手札使用を禁じる記録（CB05-056-e2 Q23760）
    burstEffectSuppressions?: BurstEffectSuppression[] // バースト発動後まで相手の指定種別・コスト以下の効果発揮を止める記録（F5558-3。SD56-CP01 Q24290・Q24291）
    turnEndActions?: { ownerPid: PlayerId; action: EffectAction; sourceCardId?: string; atEndStep?: true; selfInstanceId?: string }[] // atTurnEnd（atEndStep の印つきはエンドステップで解決し、atTurnEnd の処理では飛ばす。selfInstanceId があれば生存中のその個体を self として解決し、離れていたら空振り）
    battleEndActions?: { ownerPid: PlayerId; action: EffectAction; sourceCardId?: string; sourceType?: CardType; sourceColors?: Color[]; fromAccel?: true; selfInstanceId?: string; onlyIfBlocked?: true; grantSource?: { instanceId: string; effectId: string }; selfEntrySource?: { instanceId: string; cardId: string; effectId: string }; lastInstanceIds?: string[]; deferredKey?: string }[] // atBattleEnd の予約。バトル終了時の段（resolveBattleEndActions）が解決して空にする（BS24-103）。lastInstanceIds＝withLast の予約で運ぶ対象の instanceId の並び（解決時に直前の対象として読み直す。CB10-064）。deferredKey＝発生源個体と効果エントリの組。バトル途中で参加者のカードが変わったときの集め直し（#2245）で、宣言時に予約済みのものを二重に出さないために使う
    battleResolveActions?: { ownerPid: PlayerId; action: EffectAction; sourceCardId?: string; deferredKey?: string }[] // atBattleResolve の予約。バトル解決の先頭（resolveBattleResolveActions）が解決して空にする。バトル解決を待たずにバトルが終わったときは clearBattle が捨てる（BS25-X05）
    blocksThisTurn: number // このターンのブロック宣言の回数（「このターンの最初のブロック」＝何回目のアタックかに関わらず1回目。Q4528）
    attacksThisTurn: number // このターンに宣言されたアタックの回数（doAttackで加算・ターン終了でリセット）。「ターンの最初のアタック」判定に使う（BS04ダックル／燃えさかる戦場Lv2）
    lastAttackerCombinedPid?: PlayerId // 直前のアタック宣言が合体スピリットによるものだったとき、そのアタッカーの持ち主（doAttackが宣言のたびに更新。それ以外はundefined）
    prevAttackerCombinedPid?: PlayerId // 「1つ前」の lastAttackerCombinedPid（doAttackが次の宣言の直前にスライドさせる）。ターン開始でどちらもリセット（「次にアタックした」はターンをまたがない。BS10-047赤ずきん妖精ルージュLv3）
    lastDestroyedNexus: { pid: PlayerId; cardId: string } | null // 直近に破壊されたネクサス（destroyNexusが誘発の直前に記録）。reviveLastDestroyedNexus が参照する（BS04戦闘獣ジャッカー）
    lastBattleDestroyedCores: number // 直前のバトル解決でBP比較により破壊されたブロッカーが持っていたコア数（次のバトル解決の冒頭でリセット。魔界七将デストロード）
    lastBattleBlockerCardId?: string // このバトルでブロックを宣言したスピリットのカード（ブロック宣言時に記録。スワップがあれば最後のブロッカー。
    // 26系【地鳴】の減算記録の材料で、バトル終了時点で防御側のトラッシュにこのカードがあるかを見る）
    lastBattleBlockerTrashCost: number // 上記のうちスピリットカードのみを対象に、バトル終了時点で防御側のトラッシュにあったカードの印刷コストの合計
    // （EffectCounter "lastBattleBlockerTrashCost"。0=ブロックされていない／ブロッカーがトラッシュに無い）
    lastBattleDestroyedLevel: number // 直前のバトル解決でBP比較により破壊されたブロッカーのcurrentLevel（次のバトル解決の冒頭でリセット。0=まだ発生していない。魔界伯爵ヴィール）
    lastBattleDestroyedCardId?: string // トラッシュから探す用（インスタンスは破壊後に消える）
    lastBattleDestroyedInstanceId?: string // 直前のバトル解決でBP比較により破壊された側の instanceId
    // （action:"battleLoserCoresToVoid" が読む。破壊待機中＝コアがまだ乗っている間に呼ぶ前提。BS10-065 ヘッジボルグ）
    revealedCards?: { pid: PlayerId; cardIds: string[]; fromHand?: true; taken?: { cardId: string; to: "hand" | "summon" | "place" | "cast" | "other" }[]; noMatch?: true; declaredSummons?: { index: number; exhausted?: true }[]; openedKeyword?: Keyword; withLifeCrushDone?: true; openedByGrandwalkerSkill?: { ownerPid: PlayerId; name: string }; extraToHand?: RevealedExtraToHandSlot[] } // 「デッキを上からN枚オープンする」の公開ゾーン（両者に見える一時領域）。declaredSummons は特定カード名の効果でオープン時に召喚宣言した位置（BS38-002・006。Q6095）。openedKeyword／withLifeCrushDone は効果名部分一致の openedBy（F23。BS40-005）をライフ減少と同時に解決するための控え。openedByGrandwalkerSkill は創界神ネクサスの【神技】によるオープン（G47-4・G47-6）。extraToHand はオープン時点で有効だった openedExtraToHand の控え（F5054-8）
    // taken＝ここから手札・フィールドなどへ動いたカード（画面が、選ぶ欄に行き先の印つきで並べる）。noMatch＝条件に合うカードが無かった
    // deckReveal が積み、手札に加える／デッキの下に戻す処理が終わったら消す。cardZone:"reveal" の選択元になる
    // 「手札1枚を破棄することで、その効果を受けない」（BS08竜騎集う円卓Lv2）の答え。
    // **1回の対象化につき1つ**だけ立ち、resume を解決し終えたら消える。
    // 手札の破棄は聞いた時点で済ませてあるので、resistanceAgainst 側はこの値を読むだけでよい。
    // **非対話（テスト・自動解決）ではセットされず、従来どおり払える限り自動で払う**
    payNegateDecision?: { targetInstanceId: string; paid: true; label: string } | { targetInstanceId: string; paid: false }
    meisaiPaidFor?: string // 【迷彩】の支払いを選択で済ませた対象（tryMeisaiToll が1回だけ読んで消す）
    summonSurchargePaid?: string // 無償召喚で転召の祭壇などの余分を払った「効果の記録枠:召喚者」（同時召喚は1回。logic/summonSurcharge.ts）
    summonBatch?: { instanceId: string; ownerPid?: PlayerId; actorPid?: PlayerId; paid?: true; paidZero?: true; burst?: true; bySoku?: true; groupId?: string; paidOriginalCost?: true; forbidOpponentBurst?: true; only?: "oracle" | "deploy" }[] // only＝召喚の誘発を起こさない項目（oracle＝《神託》だけを見る召喚、deploy＝同時に配置した創界神ネクサス。Q626）。 効果で同時に召喚している個体の instanceId と本来コスト扱い印。召喚時効果は全員を出してから選んだ順に発揮する（summon.ts の flushSummonBatch。RESUME_STACK §6.2）
    summonBatchLifeTollPaid?: string[] // 同時召喚バッチ（summonBatch）中に perCard:false の lifeToll を支払い済みの発生源 instanceId（Q22965。startSummonBatch / flushSummonBatch で消す）
    // 封印された魔導書Lv1（kind:"targetRedirect"（includes:"bothSides"））の「対象を相手のみ／自分のみに変更できる」の答え。
    // **keepPid が対象として残る側**（null＝変更しない＝両陣営のまま）。魔導書の持ち主とマジックの使用者は
    // 別人でありうる（『自分のターン』中に相手がフラッシュで使った場合）ので、
    // 「持ち主から見た自分／相手」ではなく残す側の PlayerId をそのまま持つ。
    // 対話モードでは resolveMagic が魔導書の持ち主に1回だけ確認し、そのマジックの解決中ずっと使う。
    // **非対話（テスト・自動解決）ではセットされず、従来どおり持ち主に有利な側へ自動で固定する**
    magicSideDecision?: { sourceInstanceId: string; keepPid: PlayerId | null }
    // 「無償で使えるが、あえてコストを払って使う」を選んだ直後だけ立つ（doCastMagic が立て、
    // resolveMagic が読んですぐ消す）。**oncePerBattle の無償化の枠を消費させない**ために使う
    // （払って使ったのだから、1枚きりの枠は残る。BS07大天使イスフィール）
    magicFreeDeclined?: boolean
    // 直前に timedEffect が BP を増加させた対象の instanceId。効果文が「〜をBP+2000する。**そのスピリットが**〜」と
    // 前の文を指しているカードで、後ろの文を対象1体に限定するために使う（BS07ニードルショット）。
    // 直後の lendSelfThisBattle が仮想発生源の lentBuffTargetId へ写して、そこから battleWon が読む
    drawCount?: Record<PlayerId, number> // draw() が引いた枚数の通算。【連鎖】の節の中でドローしたかの判定にだけ使う（rensaActivated）
    lastBpBuffTargetId?: string
    // いま解決中の効果の発生源（resolveAction が handler を呼ぶ間だけ立ち、抜けるときに元へ戻す）。
    // 「**相手の〈色〉のスピリット/ネクサス/マジックの効果で**〜されたとき」を判定するために使う
    // （fieldEvent.sourceColorFilter）。ドローステップのドローやコアステップのコア置きのような
    // **効果によらない**動きでは undefined のままなので、それだけで「効果によるものか」を区別できる。
    // 詳細は docs/design/EFFECT_SOURCE_CONTEXT.md
    currentEffectSource?: { effectId?: string; effectDefId?: string; pid: PlayerId; type?: CardType; extraSourceTypes?: CardType[]; colors?: Color[]; families?: string[]; instanceId?: string; cardId?: string; burst?: true; alreadyActivated?: true; usedVia?: string; paidWithSoulCore?: true; soulCoreAtLeave?: true; treatOwnLifeAs?: number; burstTrackId?: string; magicSlot?: MagicSlot; fromGrandwalkerSkill?: string; deferOpponentBursts?: true; denyBurstEffect?: PlayerId | "both"; unpreventableByOpponent?: true } // burst：バースト効果そのものを解決している間だけ立つ（バースト効果で召喚されたスピリット自身の効果には引き継がない。EFFECT_GATE.md §4 2b）。instanceIdはresolveActionのself（発生源インスタンス）が確定しているときだけ載る（BS15共通器：BS15-042オリンピアの天使アラトロンLv2「そのスピリットを相手のデッキの下に戻す」＝デッキ破棄を起こしたスピリット自身を特定するために使う）
    // 直近の coresGainedFromVoid で増えたコアの置き場所（voidGainedCores が読む）。同じ効果で両陣営に増えたときは後のもの
    lastCoresGained?: { gainerPid: PlayerId; places: { where: "reserve" | "life" | "instance"; instanceId?: string; n: number }[] }
    // 選択待ち・再開フレームから再開した直後の解決だけが読む。バースト効果の文脈を resolveAction に戻すための橋
    resumeBurst?: { pid: PlayerId; cardId: string }
    // 解決中の効果がすでに発揮しているもの（予約）である印。resumeBurst と同じ橋で、最初の resolveAction が引き継いで消す
    resumeAlreadyActivated?: true
    // 中断した効果の effectId。再開した最初の resolveAction が引き継ぐ（resumeBurst と同じ橋。引き継いだら消す）
    resumeEffectId?: string
    // 次に解決（または確認）する効果の、カードの効果の番号（EffectDef.id）。効果の入口と再開が立て、resolveAction か suspend が読んで消す。画面の「何の効果か」にだけ使う
    resumeEffectDefId?: string
    // この id の効果は、出口で派生を解決しない（複数エントリのマジックを1つの効果として最後に解決する。magic/resolve.ts が立てる）
    holdDerivedFor?: string
    // 効果の中で起きた疲労・回復・ドロー・コア増減・ライフ減少・デッキ破棄の誘発。出来事の時点で集め、効果の出口（derivedSettle.settleDerived）だけが読んで1本の列にする。
    // lane＝解決する列。beforeDerived は「効果が終わったとき、派生する効果より先に解決する」もの（BS41-069。Q1156・#2147）。
    // derived は派生の列（召喚時効果など）に入るもの。列を省略できる形にすると、どちらか分からない項目が書けてしまうので必須
    derivedItems?: { effectId: string; items: { lane: "beforeDerived" | "derived"; key: string; label: string; frame: Extract<ResumeFrame, { kind: "action" }>; mergeKey?: string; subjectIds?: string[]; lateLevel?: true }[] }[]
    lastBattleDestroyedColors: Color[] // 直前のバトルで「BPを比べ相手のスピリットだけを破壊した」ときの**破壊された側**の色（次のバトル解決の冒頭でリセット。TargetFilter.sameColorAsBattleLoser が参照。BS04獣使いドヴェルグ）
    lastBattleDestroyedFamilies: string[] // 同上の系統（TargetFilter.sameFamilyAsBattleLoser が参照。BS04ニーベルングリング）
    lastOpponentSpiritDestroyedFamilies: string[] // 直近に発火した fieldEvent "opponentSpiritDestroyed" の対象（破壊された相手のスピリット）の系統。
    // TargetFilter.sameFamilyAsDestroyed が読む（removal.ts の発火直前にセット。BS16-027コーカサス・リョフ・ビートル）
    lastOpponentSummonEffect?: { cardId: string; level: number } // opponentSummonEffectResolved の発火時に記録（replayOpponentSummonEffect が読む。召喚した個体が場を離れていても残る）
    // 召喚時効果を発揮中のスピリット。召喚時効果の中で別のスピリットが召喚されると積み重なる（末尾が内側）。resolved＝召喚時効果を実際に発揮した（BURST.md §10 C）。
    // 以前は1つだけ持ち、外側を退避して戻す形で、内側が選択待ちで止まると外側が消えた（#437 F4）
    summonEffectSources?: { pid: PlayerId; instanceId: string; cardId?: string; level?: number; cost: number; colors: Color[]; triggerKind?: "onSummon" | "onKourin"; resolved?: true; suppressOpponentBurst?: true; denyBurstEffect?: PlayerId | "both" }[]
    resolvingSummonTriggerPid?: PlayerId // スピリットの『このスピリットの召喚時』効果を解決している間だけ立つ、その発生源の持ち主
    // （fireSummonTrigger が設定し、選択待ちで中断した場合は残して handleAction の事後フックがクリアする。
    // ConstraintDef.immuneToOpponentSummonEffects を isEffectBlocked が判定するために使う。BS05リトルナイト・ランスロットLv3）
    lastBattleDestroyedBp: number // 同上の実効BP（破壊直前に測る。0=まだ発生していない。TargetFilter.sameBpAsBattleLoser が参照。BS03熾烈極める最前線Lv2）
    // このバトル中に自分の【暴風】で疲労させた相手のスピリット（BS06颶風高原Lv2 が「【暴風】で疲労した
    // 相手のスピリットすべて」を参照する）。バトルごとの記録なので clearBattle でクリアする
    // bofuSourceInstanceId：疲労させた側の【暴風】持ちスピリットのinstanceId（自分自身の【暴風】での疲労のときのみ入る。
    // TargetFilter.bofuExhausted:"self" がこれをselfと突き合わせて「このスピリットの【暴風】で疲労させた」を絞り込む。BS14-032）
    bofuExhaustedThisBattle: { pid: PlayerId; instanceId: string; bofuSourceInstanceId?: string }[]
    // 〔バトル1回〕（kind:"activated" の oncePerBattle）の発動済み記録。activatedUsedTurn（ターン単位）とは別に
    // バトル単位で数え、clearBattle で消える（次のバトルではまた使える）。キーは `${instanceId}/${effectId}`
    activatedUsedBattle?: Record<string, true>
    lastBattleDestroyedCost: number // 同上のコスト（破壊直前のカード記載コスト。0=まだ発生していない。mill の countCounter:"lastBattleDestroyedCost" が参照。BS06名誉ある御前試合）
    pendingChoice: PendingChoice | null // 効果解決中のプレイヤー選択（非null中は resolveChoice 以外のアクションを拒否する）
    // 同時破壊グループ（destroyTargetsBatch の1回の呼び出し＝1グループ）。
    // 他カードの「〜が破壊されたとき」（fieldEvent ownSpiritDestroyed/opponentSpiritDestroyed）と
    // 他の発生源の reviveOnDestroy を、このグループの間は`${発生源instanceId}:${effectId}`単位で1回にする
    // （perDestroyed指定の効果は対象外。公式Q&A Q22359。docs/design/TIMING_CHART.md）。
    // 中断・入れ子の破壊に備え、destroyTargetsBatch/resumeDestroyBatch が退避・復元する
    // pickMany：`${発生源instanceId}:${effectId}` → グループの先頭で持ち主が選んだ「戻す体」（空配列＝戻さない）
    destroyGroup?: { id: string; memberIds: string[]; used: string[]; familiesByPid: Partial<Record<PlayerId, string[]>>; pickMany?: Record<string, string[]>; deferred?: { pid: PlayerId; instanceId: string }[]; recordScope?: string; partialVoidBatchUsed?: number }
    // 発動を宣言して、まだ適用していないバースト（keywords/burst.ts の applyDeclaredBursts が、以降に解決する効果が無くなってから適用する）
    declaredBursts?: DeclaredBurst[]
    // 破壊後バースト（kind:"burst".event:"ownSpiritDestroyed"）が発火を待つ列。
    // commitPendingDestructionが確定のたびに1件積み、ブレイヴの「残す/残さない」まで決着した後
    // （handleAction末尾のfireQueuedDestroyBursts）でgroupKey+pid単位にまとめて1回だけ発火する
    pendingBurstDestroyQueue?: {
        pid: PlayerId
        groupKey: string // 同じ破壊（同時破壊グループのid、または単体破壊ならinstanceId）をまとめる単位
        cardId: string
        name: string // 破壊時点のカード名（条件{burstDestroyed.nameContains}用）
        namesAs?: string[] // 破壊時点の名前扱い付与（namesAsContinuous）
        colors: Color[]
        families: string[] // 破壊時点の系統（付与込み）。条件{burstDestroyed.family}用
        hostCost: number // ホスト自身のコスト（合体中のブレイヴぶんは含まない。braves側で別途足す）
        braves: { instanceId: string; cost: number }[] // 破壊時に合体していたブレイヴ。トラッシュへ行った分だけ発火時にhostCostへ加算する
        byOpponentEffect: boolean
        vanishedByOpponent?: true // 破壊でなく相手による消滅（alsoOnVanishByOpponent のバースト用。BSC15-005）
        destroyedBp: number
        forbiddenBy?: PlayerId // この破壊でバーストを発動できるのはこのプレイヤーだけ（BS24-099）
        burstEffectDeniedFor?: PlayerId | "both" // denyBurstEffect によりこの破壊/消滅をきっかけにしたバーストの効果を発揮できないプレイヤー（CB12-018）
        setCardId: string | null // トラッシュに置かれた時点で持ち主がセットしていたバースト（EventBurstCheck.setCardId と同じ）
        trashCountBefore?: number // 破壊でトラッシュへ移す直前の持ち主のトラッシュ枚数（Q7172・Q7181：宣言時点で同時破壊のカードはまだトラッシュにない）
    }[]
    // 破壊の確定で手札に加わった分（BS33-028-2 の分身の元のカード）の「手札が増えた」出来事の列。
    // commitPendingDestruction が積み、破壊の列を確定し終えた地点（fireQueuedDestroyBursts と同じ地点）で
    // fireQueuedHandGained が notifyHandGained へ渡す。cause* は手札を増やした効果の発生源
    // （028 の持ち主・種別・色）で、確定時点では currentEffectSource が破壊した側の効果を指しているため控えて運ぶ
    pendingHandGainedQueue?: { pid: PlayerId; count: number; causePid: PlayerId; causeType: CardType; causeColors: Color[] }[]
    // 手札からカードが離れたときの「手札が減った」出来事の列（BS39-X06 Lv3）。
    // 手札から抜く各所が queueHandReduced で積み、選択待ち・ブレイヴ残し・コア行き先選びが
    // 決着した地点（fireQueuedHandGained と同じ地点）で fireQueuedHandReduced がまとめて出す
    pendingHandReducedQueue?: { pid: PlayerId; count: number }[]
    burstEventColors?: Color[] // 破壊後バースト発動時、破壊された全メンバーの色の和集合（burstEventCostと同じ寿命）。条件{burstDestroyedColor}が読む
    burstTaxUnpaid?: number // 発動中のバーストに掛かった税のうち、まだ払われていない数。0でなければ thenPay も止める（effectTax.ts）
    burstEventLifeDamagerId?: string // event:"ownLifeDamaged"のバースト発動時、ライフを減らしたスピリットのinstanceId（burstEventCostと同じ寿命。取れなければundefined）
    lastDeckMill?: { pid: PlayerId; cardIds: string[] } // 直近の破棄（toDeck.fromEvent が読む。次の破棄で上書き）
    keishoExcludedCardIds?: string[] // 直近の召喚・マジック使用の《継召》で除外したカード（毎回の召喚・使用で上書き＝《継召》不使用なら空配列。コストを払わない使用でも空にする。条件{ownKeishoExcludedTeamAtLeast}・{keishoUsedForSummon}が読む）
    // 直前の「破壊される代わりに復活できる」の確認で、**結局その個体が破壊されたか**。
    // 破壊バッチ（destroyBatch フレーム）が中断から再開したときに、中断の原因になった1体を
    // 「破壊できた数」に算入するかの判定に使う（断って破壊された＝算入する。RESUME_STACK.md §7 ①）。
    // 承認して場に残った／手札へ戻った場合は false。読み取ったら消す
    lastReviveDestroyed?: boolean
    lifeGuardUsedRevealIds?: string[] // F54C-8（BS54-RV004・Q8544）：同じライフ減少で既にオープンして失敗した lifeLossReveal の個体ID（やり直し禁止、2体目は使用可）
    // 直前の「どの誘発から解決するか」（PendingChoice.triggerOrder）でターンプレイヤーが選んだ番号。
    // 誘発バッチ（ResumeFrame の triggerBatch）が再開時に読み取り、読んだら消す
    triggerOrderPick?: number
    // 召喚の途中で、**まだ場に出していない**スピリットの instanceId（2026-08-20）。
    // 【転召】は「召喚コスト支払い後・維持コアを置く前」に解決するため、その間だけ立つ。
    // これが立っている間は『転召したとき』の誘発を保留する（下の pendingTenshoEvent）
    summoningFromHand?: true // いま解決中の召喚が**手札からの召喚**か（通常召喚・効果による手札からの召喚のどちらも）。fireSummonSequence が読んで「手札から召喚されたとき」（fieldEvent.fromHandOnly。BS11-X05 魔導双神ジェミナイズ）に渡し、そこで消す
    summoningPaid?: true // いま解決中の召喚がコストを支払ったものか（通常召喚・payCost 付きの効果召喚）。fieldEvent.paidCostOnly（anyBraveSummoned）が読む。fireSummonSequence が消す
    summoningPaidZero?: true // いま解決中の召喚で実際に払った召喚コストが0だったか（0コスト・軽減0・無償効果召喚。S10・BS51-055-1 Q8093）。維持コア・追加コストは数えない。collectSummonTriggerItems が消す
    summoningBySoku?: true // いま解決中の召喚が【神速】によるものか（フラッシュタイミングの手札からの召喚）。fireSummonSequence が読んで「【神速】の効果で召喚されたとき」（fieldEvent.sokuSummonOnly。BS11-065 満天の牧草地Lv2）に渡し、そこで消す
    summoningInstanceId?: string
    // 保留した『転召したとき』（fieldEvent "ownTensho"）。召喚されたスピリットが場に出た時点で発火する。
    // 保留しないと、召喚されたカード自身が持つこの誘発（BS08-009関将龍皇ドラグロン等6枚。
    // 効果文では『召喚時』ブロックの一部）を拾えない
    pendingTenshoEvent?: { pid: PlayerId; families: string[]; names: string[] }
    // 合体スピリットが場を離れて、**コアを乗せずに分けて置いてある**ブレイヴ（BRAVE.md §6.3.1）。
    // 場のどのゾーンにも属さない一時的な置き場で、flushBraveKeeps が1体ずつ決着させる
    // （残す＝コアを置いて field.spirits へ／残さない＝トラッシュへ）。
    // **答えが返るまでエントリを消さない**ので、確認が別の中断に上書きされても保険の flush で拾い直せる
    // mayTegamoto＝行き先のかわりに手元に置ける（braveLeaveReplace）。
    // dest＝残さないときの行き先（合体していたスピリットと同じ領域。省略はトラッシュ。BRAVE.md §6.3.2）。picked＝持ち主が「これから決める」と選んだ項目
    // 使用中のマジック（効果と派生効果を解決し終えるまで、手札にもトラッシュにも無い。logic/magic/inUse.ts）。dest＝トラッシュ以外の行き先。id＝各使用の一意ID（同名2連発や割り込み使用を取り違えないため）。fieldInstanceId＝場に置かれたマジックの個体ID
    magicsInUse?: { id: string; pid: PlayerId; cardId: string; fromTrash?: true; dest?: "hand" | "field" | "tegamoto" | "summoned" | "deckBottom" | "burstSet" | "excluded"; fieldInstanceId?: string; isChange?: true; presentAtChangeIds?: string[]; finishAfterEffectId?: string }[] // finishAfterEffectId＝この効果の派生（自分が起こした破壊）が解決し終わってから片付ける（magic/inUse.ts）
    pendingBraveKeeps?: { pid: PlayerId; brave: CardInstance; wasAttacker: boolean; wasCoAttacker?: boolean; wasBlocker: boolean; wasCoBlocker?: boolean; forced?: true; noKeep?: true; mayTegamoto?: true; dest?: BraveLeaveDest; picked?: true; remainedAction?: NonNullable<DestroyContext["braveRemainedAction"]>; hostInstanceId?: string; keptIds?: string[] }[]
    // 破壊されたスピリットのコアの行き先待ち（destroyedCoresToSelf。BS20-X01）。ブレイヴを残す確認より先に決着させる。
    // options＝行き先の instanceId か "trash"/"void"/"reserve"。chooser＝選ぶプレイヤー（候補のみなら持ち主、トラッシュ/ボイド行きとの衝突ならターンプレイヤー）
    pendingCoreDestinations?: { chooser: PlayerId; ownerPid: PlayerId; cores: number; options: string[] }[]
    resumeStack: ResumeFrame[] // 中断した処理の再開情報。先頭から順に消化する（docs/design/RESUME_STACK.md）
    flashTaxSettled?: PlayerId | undefined // shared/board.ts
    awakenTaxPaidFor?: string | undefined
    resumeInsertAt: number // 「今回の中断で積まれた領域の末尾」を指す挿入位置。
    // 中断が始まるたび（pendingChoice を立てるたび）に 0 へ戻す。
    // **単純な push / unshift ではどちらも解決順が壊れる**：1回の中断では内側の層から外側の層へ順に
    // フレームが積まれ、正しい順は「内側 → 外側 → それ以前の中断の古いフレーム」。RESUME_STACK.md §3
    // 「破壊される代わりに復活**できる**」（reviveOnDestroy.optional）の確認待ち行列。
    // 破壊処理の途中では中断できない（destroySpirit の呼び出しはループの中にあり、
    // pendingChoice の queue は EffectAction の列しか運べない）ため、いったん破壊を見送って
    // ここへ積み、handleAction の末尾＝安全な地点で1件ずつ確認する
    // reviveOnDestroy.revived:"handOrDeckTop" で手札に入れたカードの、行き先（手札のまま／デッキの上）の確認待ち行列
    pendingReviveDestinations?: { pid: PlayerId; cardId: string; bounceRedirect?: true }[] // bounceRedirect＝手札を選ぶとデッキの下へ振り替わる（BS31-X04-3）
    pendingReviveConfirms?: {
        pid: PlayerId
        instanceId: string
        effectId: string // 適用する reviveOnDestroy エントリのid（承認時にコスト・復活先を再解決する）
        sourceInstanceId: string // 発生源（oncePerTurn の記録先。scope:"self" なら対象自身）
        context?: DestroyContext // 断ったときに破壊し直すための文脈
    }[]
    effectFizzled?: true // 効果が、対象がいない・コストを払えないなどで**何も起こさずに終わった**ことを示す一時フラグ。
    // 起動能力（kind:"activated"）と、oncePerTurn を持つ triggered / fieldEvent が見る。
    // 立てた側の効果は「発揮していない」ので、**「ターンに1回」の消費を巻き戻す**
    // （RULES_BATSPI_WIKI.md：払えなければ発揮していないのだから消費もしない。2026-09-16）。
    // 立てっぱなしにしないよう、見た側が毎回落とす
    drawStepSkipped: boolean // このターンのドローステップのドローを、効果のコストとして放棄したか（BS07常闇の聖堂Lv2「ドローしないことで」）。ドローの前に発火する step.beforeStepAction の効果が立て、ドロー区間がこれを見て引かずに進む。ターン開始処理の先頭で false に戻す
    drawStepExtraCount?: number // F44-21：このターンのドローステップ開始時効果（「ドローの枚数を+N枚する」。BS44-083 等）で加算された追加ドロー枚数。ドローステップ①の先頭で 0 に戻す
    drawStepPendingDiscards?: { count: number; minHandAfterDraw?: number }[] // FCB08-18（CB08-X01-1）：ドローステップのドロー前に予約されたドロー後手札破棄（複数枚ぶんは合算して同時に破棄：Q13636）
    coreStepSkipped: boolean // このターンのコアステップの「ボイドからリザーブへコアを置く」を、効果のコストとして放棄したか（BS10-087戦場に息づく命「ボイドからコアを自分のリザーブに置かないことで」）。drawStepSkipped と同型で、コア置きの前に発火する step.beforeStepAction の効果が立てる
    interactiveTargets: boolean // trueなら誘発効果の対象選択候補2件以上でpendingChoiceを要求する（既定false。実対戦では server/src/index.ts が true に設定。smokeは既定のfalseのまま自動選択を使う）
    events: GameEvent[] // クライアント演出用の一時イベント列（handleAction冒頭でクリア）
    eventSeq: number // GameEvent.seq の通し番号（クリアしてもリセットしない）
    spiritVanishedThisTurn?: Partial<Record<PlayerId, true>> // このターンに、そのプレイヤーのスピリットが消滅（維持コア割れ。破壊とは別）した
    oppSpiritRemovedByEffectThisTurn?: Partial<Record<PlayerId, string[]>> // このターンに、そのプレイヤーの効果で相手のスピリットが破壊("destroy")／消滅("vanish")された記録。スピリット/マジックの効果なら "sm:" 付きも積む（26RBS01-026・X06）
    selfSummonCostUsedNames?: Partial<Record<PlayerId, string[]>> // このターンに「手札のこのカードを召喚する時、〜ならコストNにする」（ターンに1回）で召喚したカード名
    ownSpiritWithOnDestroyDestroyedByOwnEffect?: Partial<Record<PlayerId, true>> // このターンに、そのプレイヤー自身の効果で破壊された、破壊時効果（onDestroy の誘発）を持つそのプレイヤーのスピリットがいたか（26RBS02-076。カードが静的に持つ効果で判じる）
    ownSpiritDestroyedByOwnEffectColors?: Partial<Record<PlayerId, Color[]>> // このターンに、そのプレイヤー自身の効果で破壊された、そのプレイヤーのスピリットの色（破壊時の色。26RBS02-X05）
    ownSpiritDestroyedByBattleThisTurn?: Partial<Record<PlayerId, true>> // BPを比べて破壊されたものだけ。キーは破壊された側の持ち主
    ownSpiritDestroyedThisTurn?: Partial<Record<PlayerId, true>> // このターンに自分のスピリットが破壊された（26系「このターンに自分のスピリットが破壊されていたなら」）
    magicEffectsUsedByName?: Partial<Record<PlayerId, string[]>> // このターンに使ったマジック効果の "カード名|timing"（EffectDef.oncePerTurnByName の判定。2026-10-08 ユーザー確定）
    lifeLostThisTurn?: Partial<Record<PlayerId, true>> // このターンにライフが1以上減ったプレイヤー（26系「このターンに自分のライフが減っていたなら」）
    summonsThisTurn?: Partial<Record<PlayerId, SummonThisTurnRecord[]>> // このターンにそのプレイヤーが召喚したカードの記録（cardId・召喚元。スピリット・アルティメット・ブレイヴを通算し、ネクサス配置は数えない。BS31-091-1「ターンの最初に召喚されたとき」Q22674・Q22675 と、ターンに1枚しか召喚できない制限（#1812。場を離れても数える）が同じ記録を読む。召喚の合流点 fireSummonSequence と迂回経路で積み、ターンの始めに消す。公開情報なので GameView にも渡す）
    kourinsThisTurn?: Partial<Record<PlayerId, KourinThisTurnRecord[]>> // このターンにそのプレイヤーが《煌臨》で重ねたカードの記録（重ねた時点で積み、維持コア不足で消滅しても残る。BS40-069-1・077-2「このターン、自分が《煌臨》していたとき」。summonsThisTurn と同じ場所・消え方で、ターンの始めに消す。公開情報なので GameView にも渡す。#1914）
    magicIdsUsedThisTurn?: Partial<Record<PlayerId, string[]>> // このターンに各プレイヤーが使用したマジックのカードID（record.ts の recordMagicUsed）
    oncePerStepMagicFreeUsed?: string[] // magicFreeGrant.oncePerStep：このステップに無償化を使い切った発生源の instanceId（PhaseManager.endStepScoped でリセット）
    magicUsedThisTurn: Record<PlayerId, number> // このターンに各プレイヤーがマジックを使用した回数（ターン終了でリセット。magicRestriction:"oncePerTurnAll"用。作戦参謀フォクシン）
    accelUsedThisTurn: Record<PlayerId, number> // このターンに各プレイヤーが手札の【アクセル】を使用した回数（ターン終了でリセット。F15。BS40-064）
    handSwapKeywordUsedThisTurn?: Partial<Record<PlayerId, Partial<Record<Keyword, number>>>> // このターンのプレイヤー別キーワード入れ替え使用回数（【換装】Q1220。ターン終了でリセット）
    handSwapKeywordLimitThisTurn?: Partial<Record<PlayerId, Partial<Record<Keyword, number>>>> // このターンのプレイヤー別キーワード入れ替え上限（既定1回。SD52-001-2 で2回。Q17129・Q17130。ターン終了でリセット）
    coreGainCountThisTurn: Record<PlayerId, number> // このターンに各プレイヤーが相手の発生源の coreGainCap の対象となる配置で置いたコアの累計（サーバー内部のみ）
    coreGainCountByEffect: Record<string, number> // このターンに1つの効果解決（effectId×プレイヤー）ごとに coreGainCap(perEffect) の対象となる配置で置いたコアの累計（サーバー内部のみ。BS47-095）
    grandwalkerCoreGainThisTurn: Record<string, number> // このターンに各創界神ネクサス（instanceId）へ grandwalkerCoreGainCap の対象となる配置で置いたコアの累計（F5054-22・SD54-015-1）
    millCountThisTurn: Record<PlayerId, number> // このターンに各プレイヤーが相手の効果でデッキを破棄された累計枚数（ターン終了でリセット。globalConstraint "millCap" の perTurn用。BS04侵されざる聖域Lv2。隠匿情報を含まないがGameViewには含めない＝サーバー内部のみで判定に使う）
    millCountThisTurnBrave?: Record<PlayerId, number> // millCountThisTurn のうちブレイヴの効果によるもの（millCap の sourceTypes 用）
    millCountThisTurnMutual: Record<PlayerId, number> // 器AM：このターンに各プレイヤーが**誰の効果であっても**デッキを破棄された累計枚数（ターン終了でリセット。globalConstraint "millCap" の mutual用。millCountThisTurnとは別集計＝相手効果限定の既存カードを巻き込まない。BS13-026キグナ・スワンMk-II）
    battleAttackerRef?: CardInstance // 今のバトルのアタッカーの**実体参照**（GameViewには含めない＝サーバー内部のみ）。
    battleCoAttackerRefs?: CardInstance[] // 同時アタック（BS49-X08・BS50-X03）の2体目以降のアタッカーの実体参照（【光芒】用）
    // アタッカーが場を離れてバトルが終わるとき、＞７の【光芒】判定に cardId とコア数が要るため保持する。
    // 場から取り除かれた後でもオブジェクト参照からは読み取れる（resolveBattle が attacker を
    // ローカル変数で持ち回っているのと同じ考え方）。clearBattle で消す
    lastBurstActivated?: { pid: PlayerId; cardId: string; summoned: boolean } // 直前に発動したバースト。summoned＝その解決で自分のスピリットが場に増えた（fireOwnBurstActivated が記録）
    lastFunsai?: { total: number; spirits: number; nexuses: number; magics: number; costAtLeast4: number; bursts?: number } // 直前の【粉砕】で破棄した内容（resolveFunsaiが記録）。アタック宣言のたびにクリアする（doAttack冒頭）。EffectCounter "lastFunsaiTotal"/"lastFunsaiSpirits"とtriggered.condition {lastFunsaiHasNexus}が参照する（BS03巨人王ランドルフ／BS04二刀流のアムブローズ／BS04伝説巨人ジュード）。costAtLeast4はBS15共通器：破棄したカードのうちコスト4以上の枚数（BS15-053コジロンド・ゴレムLv2-3：「コスト4以上のカードを破棄したとき」）
    lastMoved?: Record<string, string[]> // 枠ごとの直前に動いたカード（logic/record.ts）
    lastLeftCosts?: Record<string, Record<string, number>> // 枠ごと・cardId ごとの、待機状態に入ったときのコスト（logic/record.ts）
    lastLeftBps?: Record<string, Record<string, number>> // 枠ごと・cardId ごとの、待機状態に入ったときの実際のBP（logic/record.ts）
    lastLeftCombined?: Record<string, boolean> // 枠ごとの、直前の破壊で合体スピリットが含まれていたか（logic/record.ts）
    lastCores?: Record<string, number>
    lastPlacedCores?: Record<string, number> // 枠ごとの、直前の placeCores（複数取り元を扱う placeCoresGather の経路だけ）が実際に置いたコアの数（logic/record.ts。EffectCounter "lastPlacedCores" が読む）
    lastPlacedCoresByInstance?: Record<string, Record<string, number>> // 枠ごとの、直前の placeCores で各個体（instanceId）に置いたコアの数（F54B-1。EffectCounter { lastPlacedCores: TargetFilter } が読む）
    lastGrandwalkerCores?: Record<string, number> // 枠ごとの、直前の placeGrandwalkerCores／takeGrandwalkerCores が実際に動かしたコアの数（logic/record.ts。EffectCounter "lastGrandwalkerCores" が読む）
    lastVanished?: Record<string, string[]> // 枠ごとの、直前の removeCores の解決で維持コア割れ（消滅待機）になった個体の instanceId（logic/record.ts。filter.lastVanished と EffectCounter {lastVanished} が読む）
    lastEmptiedSpirits?: Record<string, number> // 枠ごとの、直前の removeCores の解決でコアが0個になった体数（logic/record.ts。EffectCounter "lastEmptiedSpirits" が読む）
    lastMovedSoulCoreToTrash?: Record<string, boolean> // 枠ごとの、直前の removeCores の解決で[ソウルコア]をトラッシュに置いたか（logic/record.ts。IfCond.lastMovedSoulCoreToTrash が読む。BSC25-020）
    lastAllTargetedDiscarded?: Record<string, boolean> // 枠ごとの、直前の全破棄で対象になったカード（1枚以上）をすべて破棄できたか（logic/record.ts。IfCond.lastAllTargetedDiscarded が読む。BS49-064 Q7828〜Q7830）
    lastRevealedAddedToHand?: Record<string, boolean> // 枠ごとの、直前の revealOpen でオープンしたカードが手札に加わったか（openedBy 経由も含む。logic/record.ts。IfCond.revealedAddedToHand "any" が読む。BS47【星読】Q7548）
    lastRevealedAddedToHandByThisEffect?: Record<string, boolean> // 枠ごとの、直前の revealOpen でオープンしたカードをこの効果自身で手札に加えたか（logic/record.ts。IfCond.revealedAddedToHand "thisEffect" が読む。B35-1・BSC35-001 Q12355）
    lastNexusCost?: Record<string, number> // 枠ごとの、直前に破壊した自分のネクサスの印刷コスト（logic/record.ts。ほかの破壊が lastMoved を書き換えても残る）
    lastDestroyedCount?: Record<string, number> // 枠ごとの直前の破壊で実際に破壊できた体数（logic/record.ts）
    lastDestroyedSymbols?: Record<string, number> // 枠ごとの直前の破壊で実際に破壊できた個体のシンボル数合計（logic/record.ts）
    lastDestroyedLevel?: Record<string, number> // 枠ごとの直前の破壊で実際に破壊できた個体の破壊直前のLv合計（logic/record.ts）
    lastDestroyedFamilies?: Record<string, string[]> // 枠ごとの直前の破壊で実際に破壊できた個体の系統（付与込み。filter.sameFamilyAsLastDestroyed が読む。logic/record.ts）
    lastDrawn?: Record<string, number> // 枠ごとの直前のドローで引いた枚数（logic/record.ts）
    lastTargets?: Record<string, string[]>
    lastSummoned?: Record<string, string[]> // 枠ごとの直前に効果で召喚した個体の instanceId（logic/record.ts。kourinByEffect target:"lastSummoned" が読む。BS41-CP08）
    lastBurstSummoned?: Record<string, string> // 枠ごとの、同じ効果で召喚した発動中バーストのカード自身の instanceId（C-16。takeGrandwalkerCores to:"lastSummonedBurstSelf" が読む）
    deferredMilled?: Record<string, { pid: PlayerId; cardIds: string[]; byOpponent: boolean; sourceType?: CardType; extraSourceTypes?: CardType[] }> // 枠ごとの、deferMilledTriggers で後回しにした『デッキから破棄されたとき』の対象（logic/record.ts。resolveDeferredMilled が読んで消す）
    enemyExhaustNotifiedPid?: PlayerId // opponentSpiritExhaustedByOwnSpiritEffect をその効果の持ち主についてすでに発火したか（効果1回の解決につき1回の印。選択待ちをまたいでも1回に数えるため ActionCtx でなく state に置く。一番外側の効果を解決し終えた時点で消す）
    coresEmptiedNotifiedPid?: PlayerId // opponentSpiritCoresEmptied の同じ印
    effectDrawnByUse?: { drawnByEffect: Record<string, Partial<Record<PlayerId, number>>> } // 効果の発揮ごとに各プレイヤーが引いた枚数（effectId ごと。opponentEffectDrawCap・BS29-068 の上限判定用。派生効果は別の effectId で数えるので、別の発揮のドローは混ざらない。一番外側の効果を解決し終えた時点でその効果の分を消す。バースト効果の分は burstFinish が読んでから消す。バースト→thenPay の合算は payMagicCostThenResolve が drawnSeed で引き継ぐ）
    effectHandGainedByUse?: { gainedByEffect: Record<string, Partial<Record<PlayerId, number>>> } // 1つの効果（同じタイミングで解決する別の効果を含む）で各プレイヤーが手札を増やした枚数（effectId ごと。F50-5 handGainCap・BS50-028・Q7926・Q7927 の上限判定用。effectDrawnByUse と同じ時点で消す）
    effectDrawStreak?: Record<string, { effectOwner: PlayerId; streak: Partial<Record<PlayerId, number>>; reachedTwoBy: PlayerId[] }> // 効果ごとに他の効果の割り込みなく連続で引いた枚数（Q5413。別効果の解決開始で streak を切る。効果の出口の settleDerived で必ず消す）
    voidCoreDrawByEffect?: Record<string, "replaced" | "declined"> // 効果1回の解決（effectId×プレイヤー）ごとの voidCoreGainToDraw 置換結果（F52A-6・Q8211・Q8212。一番外側の解決終了時と voidCoreEffectRepeat 再発揮時に消す）
    recordScope?: string
    // いま解決している効果を誘発した待機の出来事（CardInstance.waiting.event）。誘発の入口が立てる。無ければ、待機中のカードを対象に取れない
    waitingEvent?: string
    bpSeen?: Record<string, number> // instanceId -> 前回観測した実効BP（ownSpiritBpReached の「前回値」。BPが届いたかを判定する効果が場に無いときは消す。サーバー内部のみ）
    bpMinusSourceBy?: Record<string, string> // instanceId -> 最後にそのスピリットのBPを下げた効果の発生源instanceId（currentEffectSource が無い下げ方は記録しない。opponentSpiritBpReachedZero の bySelfEffectOnly が読む。発火のたびに消す。サーバー内部のみ）
    flashEffect?: true // いまフラッシュ効果（マジックのフラッシュ・【起動：フラッシュ】）を解決中（ownSpiritBpUpByFlash の判定用。中断しても pendingChoice.flashEffect 経由で再開時に戻す）
    burstEventCost?: number // BS15共通器：バースト発動時、eventInfo.costsの先頭値を一時的に積む（EffectCounter "burstEventCost" が読む。confirmを経由する対話モードでもpendingChoice.burstActivate.destroyedCostへ引き継いで復元する。BS15-084爆砕轟神掌／BS15-X06鉄の覇王サイゴード・ゴレム）
    lastMagicUsed?: { pid: PlayerId; cardId: string } // 直近にマジックの効果の発揮を終えた使用者とカード（fireMagicUsedTriggers が ownMagicUsed の発火前に記録。returnLastUsedMagicToHand が読む）
    lastMagicCast?: { pid: PlayerId; cardId: string; timing: "main" | "flash"; targetInstanceId?: string } // 直前にプレイヤー自身が手札/手元から使用したマジック（doCastMagic・castMagicFromTrashByColorが記録。action:"magicMirrorRepeat"が参照する。**フラッシュタイミングが閉じた時点**でクリアされ、それより前の使用は対象にならない＝フラッシュ①で使われたマジックをフラッシュ②で写すことはできない。バトル終了時（clearBattle）にもクリアする。BS08マジックミラー）
    magicUsedVia?: string // いま解決中のマジックの使用経路（"majutsu"=【魔述】による無償使用。resolveMagicが書き、action "if" の magicUsedVia 条件が読む。通常の使用はundefinedで上書きされる）
    kidoBurstRemovedCounts?: Record<string, number> // 起導で発動したバースト効果で消滅/破壊が確定した相手スピリット数（trackId -> 体数。then 解決後に消す。BSC21-X01-2）
    mirrorOpponentSteps?: Partial<Record<PlayerId, { core: boolean; draw: boolean; refresh: boolean }>> // G47-22（BS47-X04）：次の相手のコア/ドロー/リフレッシュステップに自分も同じステップを行う予約
    nextOwnStepsReplaced?: Partial<Record<PlayerId, Partial<Record<"core" | "main" | "attack", "draw">>>> // FP18-16（PX18-02）：次の自分のターンの指定ステップを別ステップに変更する予約（発生源が離れても残る。Q18547）
    stepsReplacedThisTurn?: Partial<Record<"core" | "main" | "attack", "draw">> // このターン中に有効なステップ変更表（runTurnStart で消費し、endTurn で消す）
    extraAttackStepAfterStartPending?: true // G47-25（BS47-X08）：スタートステップ終了後に追加でアタックステップを1回だけ行う予約
    afterAttackResumeCore?: true // G47-25（BS47-X08）：スタートステップ直後の追加アタックステップを終えたらコアステップへ戻る印
    startStepEndPending?: true // スタートステップ開始時誘発で選択待ちになったとき、再開後にスタートステップ終了時誘発を走らせる印
    handUseNegateDeclined?: { pid: PlayerId; cardId: string; label: string } // G47-26（BS47-X09）：ライフ減少ガードの手札効果への無効化確認を断った直後の再入用
    spiritTriggerNegateByToken?: Record<string, "negated" | "declined"> // F52B-13（BS52-TX03）：1つの『召喚/煌臨/転醒時』効果に対する無効化応答の記録（token -> 状態。その効果の続きが無くなったら消す）
}
