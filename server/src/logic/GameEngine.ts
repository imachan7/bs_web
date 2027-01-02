// 召喚/アタック等のアクション実行とイベント発火の統括
import { closeLedger, openLedger } from "./zoneLedger"
import { checkBattleLeftovers, noteBattleAtEntry } from "./battleLeftovers"
import { finishAttackDeclaration } from "./attackDeclaration"
import { doCombineBrave, doDetachBrave, doExchangeBrave, doSwapImajinSlot } from "./braveOperations"
import { declareFlashUse, endAwakenUse, runWithFlashTaxPaid } from "./flashUseTax"
import { FROM_HAND, tegamotoUseFrom } from "../../../shared/rules/handCardTax"
import { reviveConfirmSource } from "./revivePrompt"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { battleSides } from "../../../shared/rules/battleSides"
import { findCombatant } from "../../../shared/rules/tenshin"
import { allBraveHosts } from "../../../shared/rules/sagaBrave"
import { flashFirstPlayer } from "../../../shared/rules/flashOrder"
import { battleRoleOf, clearAttacker, promoteToAttacker, setBattler } from "./battler"
import { validateAwaken } from "./keywords/awaken"
import { runOpenedExtraToHand } from "./keywords/openedExtraToHand"
import { coreRemovalCapacity } from "./coreGate"
import { putSummonExtraCost } from "./summonHandCost"
import { createSummoned } from "./summonInstance"
import { millForSummonCost } from "./summonMillCost"
import type { SummonMode } from "../../../shared/rules/summonModes"
import { activeMainStepSelfSummon } from "../../../shared/rules/mainStepSelfSummon"
import { summonExhaustChoice } from "../../../shared/rules/summonExhaustChoice"
import type { SummonExhaustAnswer } from "../../../shared/rules/summonMode"
import { summonFreeFromHandIndex } from "./summon"
import { clearEffectRecords } from "./record"
import { tryOfferHandUseNegate, type HandUseResume } from "./magic/negate"
import { paySelfCoreToVoidToll } from "./selfCoreVoidToll"
import { activeBlockCosts, applyBlockDiscardTolls, askBlockDiscardIfNeeded } from "./blockDiscardToll"
import { putToTrash, takeFromTrash } from "./zones/trash"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { recordLifeLoss, settleAllLifeZero, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { needsLifeSoulChoice, takeLifeCores } from "./lifeCores"
import { noteCoverage, noteKeyword } from "../../../shared/coverage"
import { spiritHasKeyword } from "../../../shared/rules/keywordState"
import { payVoidToll } from "./summonSurcharge"
import { applySummonExtraExclude, consumeHandCostDelta, consumeSummonCostSetOnce, consumeSummonPayByNexusExhaust, summonExtraDiscardPlan, summonExtraExcludePlan } from "./summonCostRules"
import { doUseHandAbility } from "./handAbility"
import { doHandSwapWithField } from "./handSwap"
import { askRedirectOrKagemusha, tenmaKagemushaHandCandidates } from "./kagemusha"
import { doSetNexus } from "./setNexus"
import { setNexusSourceOf } from "./nexusSource"
import { doSetBurst } from "./setBurstAction"
import { doActivateSetBurst } from "./flashBurstAction"
import { doKourin } from "./keywords/kourin"
import { askSummonConditionExhaustPick, paySummonConditionIgnoreByExhaust } from "./summonGate"
import { proceedNormalSummonLifeToll } from "./lifeToll"
import { doPlayerSummonAction } from "./playerSummon"
import { exSymbolsOfTrashCard, findSokuFreeSummonSource, isOriginalSummonCost, selfSetCost, summonSurcharge } from "../../../shared/cost"
import type { CardInstance, Color, GameAction, GameState, PaySource, PlayerId } from "../type"
import { settleAllDerived } from "./derivedSettle"
import { flushBounces, markBounce } from "./bounce"
import { payHandCardUseTax } from "./effectTax"
import {
    clearBattle, createInstance,
    currentLevel,
    findInstanceAnywhere,
    findNexus,
    findSpirit,
    getCard,
    log, summonMinCores, opponentOf,
    checkNoMutationAfterSuspend,
    clampNegativeCores,
    noteBraveHostChoice,
    noteHandleActionEntry,
    pushResumeFrames,
    suspend,
    findBattler
} from "./GameState"
import { endTurn, endTurnSkippingEndStep, toAttackPhase } from "./PhaseManager"
import { nextStep } from "../../../shared/rules/stepOrder"
import { checkNexusDeplete } from "./removal"
import { fireQueuedDestroyBursts } from "./destroyedBursts"
import { separateBravesCantCombine } from "./brave"
import { summonPayOffOptions, summonCostWithPayOff } from "../../../shared/summonPayOff"
import { executeSummonPreludes, prepareSummonPreludeBeforeMove, resolvePreludeDiscardCardIds, type SummonPreludeResolution } from "./summonPrelude"
import { decideSummonSoulMaintain, executeSummonCorePay, planSummonPayment } from "./summonPayPlanning"
import { payOffDestroy } from "./summonPayOff"
import { summonCostWithPrelude, summonPreludeFillAllReduction, summonPreludeReduction, summonPreludeSetCost, type SummonOrigin, type SummonPreludeTarget } from "../../../shared/rules/summonPrelude"
import { noteSummonCostAllCoverage } from "../../../shared/rules/summonCostAll"
import { wouldDepleteOf, moveSoulCore, placeSoulCoreOnSummoned, soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance, normalReserveOf, normalTrashOf, payCoresToTrash } from "./soulCore"
import { soulCoreFromTrashBlocked } from "../../../shared/rules/constraints"
import { flashTimingBlocked, postBlockFlashSkipped } from "../../../shared/rules/constraints"
import { fireSoulCorePlaced } from "./soulCorePlaced"
import { exhaustDeclaredBlocker, resolveBlockDeclared } from "./blockDeclared"
import { applyDeclaredBursts, finishSummonEffect } from "./keywords/burst"
import { ifCondMet } from "./ifCond"
import type { ActionCtx } from "./actions/types"
import { doUseHandBurstEffect } from "./handBurstEffect"
import { blockDestroyCandidates, blockDestroyCostOf, blockDestroyTolls, type BlockDestroyToll, blockExhaustSpiritCandidates, blockExhaustSpiritRequired, blockFieldCoreTollCount, blockMinLevelSum, blockPayCost, blockReserveTollCounts, blockRequiredCount } from "../../../shared/block"
import { directedAttackEffectIds } from "../../../shared/rules/attack"
import { instKind, AWAKEN_FROM_RESERVE, timedContentsOn, attackTollTotal, attackSelfCoreTollCheck, blockSelfCoreTollCheck, attackPayTollCount, instIsCombined, matchesTarget, timedPlayerRules, hasSuperAwaken, attackStepUnavailable, payAssistCandidates, activeFlashSummonFromHand, activeSummonTrashCoreToFieldGrant, flashSummonGrandwalkerPaySources, grandwalkerPayTotal, trashCoreToFieldPayTotal, type GrandwalkerPayEntry, type TrashCoreToFieldPayEntry, isFlashFreeSummon, noteHeldKeyword, battlers, canTsuigekiAttack, mandatoryAttackTargets, directAttackFilter, noExhaustOnAttackSource, instColors } from "../../../shared/rules"
import { attachBrave, checkExhaustOnCoreChange, recordCorePlaced, consumeSummonHandDiscardPay, destroySpirit, effectiveBp, emitEvent, exhaustSpirit, offerOpponentMainEndMagic, fireSummonSequence, flushPendingTenshoEvent, fireBpReachedTriggers, ensureBpSeen, fieldSoulToPlacedWhenFree, payCost, refreshLevelAsOverrides, resolveKoboOnBattleEnd, resolveTensho, returnSpiritToHand, returnNexusToDeckBottom, refreshSpirit } from "./EffectModules"
import { effectiveCost, validateAttack, validateBlock, validateEndTurn, validatePass, validateResshinsokuSummon, validateSummon, validateTakeLife, renjinActive, renjinObligation, blockerDesignateOffer, designatedBlockers } from "./RuleValidator"
import { validateMoveCore, validateSwapSoulCore } from "./manualCoreMove"
import { doCastMagic } from "./magic/cast"
import { doResolveChoice } from "./choice"
import { payBlockSpiritCoreTolls } from "./blockSpiritCoreToll"
import { payBlockSpiritCoreMoveTolls } from "./blockSpiritCoreMoveToll"
import { payBlockHeavyExhaustTolls } from "./blockHeavyExhaustToll"
import { trashSpiritStateBravesWhenForbidden } from "./braveConditionGate"
import { settleRuleProcessing } from "./ruleProcessing"
import { resolveBattle, resolveDirectedBlock, resolveLifeDamage } from "./battleResolve"
import { tryTosshinChainBlock } from "./keywords/tosshin"
import { resolveForcedBlock } from "./forcedBlock"
import { markOnceNameUsed } from "./oncePerTurn"
import { attackStepEndBlockedByEffect } from "../../../shared/rules/attackStepGate"
import { doActivateAbility } from "./activateAbility"
import { doRebirthFlash } from "./rebirth"
import { applyAttackDiscardToll, askAttackDiscardIfNeeded } from "./attackDiscardToll"
import { checkBraveHostAsk, placeSummonedOnField } from "./summonPlacement"
import { takeCoresFromGrandwalker } from "./grandwalker/cores"
import { addGrandwalkerCores } from "./grandwalker/oracle"
import { exhaustNexus } from "./state/exhaust"
import { finishInterruptedBattle } from "./battleFinish"
import { takeFromHand, takeCardFromHand } from "./zones/hand"

// 指定アタックのブロック確定（TIMING_CHART §1.10。2026-11-10 ユーザー確認）。
// アタック時効果と【バースト】の解決がすべて終わった時点で、指定先が有効ならフラッシュ①を行わずブロック宣言へ移る。
// 無効なら resolveDirectedBlock が何もせず、開いたままのフラッシュ①から通常のアタックになる
function settleDirectedAttack(state: GameState): void {
    const b = state.battle
    if (!b || b.directedTargetInstanceId === undefined || b.blockerInstanceId !== null) return
    if (state.winner || state.pendingChoice || state.resumeStack.length > 0) return
    // 確認・適用を待っているバーストがあれば、その後（適用は handleAction の末尾）
    if ((state.pendingBurstDestroyQueue?.length ?? 0) > 0 || (state.declaredBursts?.length ?? 0) > 0) return
    resolveDirectedBlock(state)
}

// アクションを実行し、エラーがあれば理由を返す（null = 成功）
// 1回の操作で効果を解決し終えた後の後始末（バトルの終了・掃除・召喚時効果を閉じる・破壊後バーストの確認）。
// 宣言したバーストを適用した後にも、もう一度通す
function settleAfterResolution(state: GameState): void {
    const hadBattle = state.battle !== null
    settleDirectedAttack(state)
    // バトルがどの経路（解決・ライフ受け・endBattle 効果）で終了しても、
    // サイレントウォールの遅延効果（アタックステップ終了）を一元的に処理する
    forceEndTurnIfFlagged(state)
    // バトル終了後に続けてアタックする予約（BS38-CP01【ダブルドライブ】。Q20593・Q20596）。
    // アタックステップ終了（forceEndTurnIfFlagged）の直後に処理する
    if (
        state.consecutiveAttackPending &&
        !state.battle &&
        !state.pendingChoice &&
        state.resumeStack.length === 0 &&
        (state.declaredBursts?.length ?? 0) === 0 &&
        !state.winner
    ) {
        const pending = state.consecutiveAttackPending
        delete state.consecutiveAttackPending
        const err = doAttack(state, pending.pid, pending.instanceId, undefined, undefined, undefined, true)
        if (err !== null) log(state, `続けてアタックできなかった（${err}）。`)
    }
    // levelAs はスピリット数が変わるたび（召喚・破壊）に再計算が要る
    if (!state.winner) refreshLevelAsOverrides(state)
    // ルール処理の安全網（Lv1 コスト割れの消滅 → 合体条件・合体数上限の分離）
    settleRuleProcessing(state)
    separateBravesCantCombine(state)
    if (trashSpiritStateBravesWhenForbidden(state)) refreshLevelAsOverrides(state)
    // バウンス待機カードは選択待ちが無くなった時点で手札／デッキへ移す。resolveAction を通らない経路（エンドステップのデッキ下戻し・召喚時の入れ替え）の安全網
    if (!state.pendingChoice) settleAllDerived(state)
    // 【迷彩】の支払い済み目印は、払った効果の解決（中断含む）が終わるまで持ち、次の効果へ持ち越さない
    if (!state.pendingChoice) delete state.meisaiPaidFor
    if (!state.pendingChoice) delete state.summonSurchargePaid
    // 公開ゾーンは選択待ちが無くなった時点で必ず片付ける（順番選択のスキップ・中断でもカードを宙に浮かせない不変条件）
    flushRevealedCardsIfIdle(state)
    // 『召喚時』効果の解決中フラグは、選択待ちが無くなった時点で落とす
    if (!state.pendingChoice) {
        delete state.resolvingSummonTriggerPid
        // 入れ子の召喚時効果を内側から順に閉じる（閉じた先の誘発が選択待ちを立てたら、そこで止める）
        while (!state.pendingChoice && (state.summonEffectSources?.length ?? 0) > 0) finishSummonEffect(state)
    }
    if (!state.pendingChoice && state.resumeStack.length === 0) {
        clearEffectRecords(state)
    }
    // 「破壊される代わりに復活できる」の確認は破壊処理の途中では中断できないので、解決しきったここで1件ずつ出す
    requestPendingReviveConfirm(state)
    requestPendingReviveDestination(state)
    endBattleIfAttackerLeftField(state)
    // 破壊後バースト：破壊の確定・ブレイヴの残す/残さない・【光芒】等まですべて決着した地点で発火（TIMING_CHART.md ＞６）
    if (!state.pendingChoice) fireQueuedDestroyBursts(state)
    // アタックしていたスピリットがいなくなってバトルが終わったときは、冒頭の確認では間に合わない。ここでもう一度
    // 「このバトルが終了したとき、アタックステップを終了する」を見る（2027-01-02 ユーザー報告。ラグナ・セイヴァー、サイレントウォール）
    if (!state.pendingChoice && state.resumeStack.length === 0) forceEndTurnIfFlagged(state)
    // バーストの確認が済んでいれば、指定アタックのブロックを確定する
    settleDirectedAttack(state)
    // この後始末の途中でバトルが終わったら、「バトルが終わった後」の処理（アタックステップの終了・続けてアタック）を含めて最初から通し直す。
    // 冒頭の1回だけだと、アタッカーが場を離れて終わったときに抜けた（2027-01-02 ユーザー報告。ラグナ・セイヴァー、サイレントウォール）
    if (hadBattle && !state.battle) settleAfterResolution(state)
}

export function handleAction(
    state: GameState,
    pid: PlayerId,
    action: GameAction,
): string | null {
    if (state.winner) return "ゲームはすでに終了しています"
    // 設定を変えるだけなので、選択待ちの途中に送られても待ちに触れないよう、下の後始末を通さない
    if (action.type === "setOracleMode") {
        if (action.mode !== "auto" && action.mode !== "ask") return "《神託》の設定の値が正しくありません"
        state.events = []
        state.players[pid].oracleMode = action.mode
        return null
    }
    ensureBpSeen(state)

    // クライアント演出用イベント列は1アクションごとに配信するため、実行前にクリアする
    state.events = []
    // 代価を払ったフラッシュ効果が解決まで進まずに終わると印が残る。前の操作の印で次の代価を免れさせない
    if (!state.pendingChoice) delete state.flashTaxSettled
    noteHandleActionEntry(state)
    noteBattleAtEntry(state)
    openLedger(state)
    const result = dispatchAction(state, pid, action)
    settleAfterResolution(state)
    // 宣言したバーストは、以降に解決する効果が無くなったここで適用する（BURST.md §1.4）。
    // 適用した効果が盤面を動かすので、後始末をもう一度通す。そこで新しく宣言されたバーストがあれば、続けて適用する
    while (applyDeclaredBursts(state) > 0) settleAfterResolution(state)
    // WS-14（SD49-005-3）：指定する効果以外でブロックされたとき、ブロック時誘発・バーストの後にフラッシュ②を飛ばしてバトル解決へ進む
    if (state.battle?.skipPostBlockFlashPending && !state.winner && !state.pendingChoice && state.resumeStack.length === 0 && (state.declaredBursts?.length ?? 0) === 0) {
        delete state.battle.skipPostBlockFlashPending
        log(state, "効果により、ブロック後のフラッシュタイミングは行えない。")
        resolveBattle(state)
        settleAfterResolution(state)
        while (applyDeclaredBursts(state) > 0) settleAfterResolution(state)
    }
    // C15A-17（CB15-042(A) Lv2 / (B) Lv1-2）：フラッシュタイミングを行えない効果が有効なら、開いたフラッシュタイミングを即座に閉じる（Q14467）
    if (state.battle && state.isFlashTiming && flashTimingBlocked(state) && !state.winner && !state.pendingChoice && state.resumeStack.length === 0 && (state.declaredBursts?.length ?? 0) === 0) {
        closeFlashTiming(state, "効果により、フラッシュタイミングは行えない。")
        settleAfterResolution(state)
        while (applyDeclaredBursts(state) > 0) settleAfterResolution(state)
    }
    // 効果によるターン終了予約（BS37-X06）：派生効果・宣言済みバーストがすべて終わった地点でエンドステップ無しで終了する
    if (state.endTurnPending && !state.winner && !state.pendingChoice && state.resumeStack.length === 0 && (state.declaredBursts?.length ?? 0) === 0) {
        endTurnSkippingEndStep(state)
        settleAfterResolution(state)
        while (applyDeclaredBursts(state) > 0) settleAfterResolution(state)
    }
    // 「BPがN以上になった時」は今の効果の処理が終わってから発揮されるので、解決しきったここで判定する
    if (!state.pendingChoice && state.resumeStack.length === 0 && !state.winner) fireBpReachedTriggers(state)
    // 最後の網：ライフを減らした経路が勝敗の確定（settleLifeZero）を呼び忘れていても、ここで負けにする
    settleAllLifeZero(state)
    checkNoMutationAfterSuspend(state)
    checkBattleLeftovers(state, action.type)
    closeLedger(state, action.type)
    clampNegativeCores(state, action.type)
    return result
}

// アタッカーが場から居なくなっていたらバトルを終了する（ブロック前のみ）。
// 2026-08-23 利用者報告：フラッシュでアタッカーを破壊しても、防御側が「ブロック／ライフ受け」を選ばされていた。
// ⚠️ 判定は「破壊されたか」ではなく「場にいないか」（2026-08-23 ユーザー確認）。
// 破壊されても場に残った場合と破壊待機中は、アタックを継続する。
// ブロック宣言後は resolveBattle が面倒を見る（割り込むと＞５〜＞７の順序を壊す）。
// アタック宣言後のフラッシュ①が閉じるまでは終わらせない（2026-11-16 ユーザー確認。公式Q22290。TIMING_CHART §1.8）。
function endBattleIfAttackerLeftField(state: GameState): void {
    const battle = state.battle
    if (!battle || state.winner || state.pendingChoice || state.resumeStack.length > 0) return
    if (battle.blockerInstanceId) return
    if (battle.flashOneClosed !== true) return
    // 「場にいるか」は両者のフィールドで判定する（盤面を手で組んだテストはアタッカーを相手側に置くことがある）
    const { attackerPid } = battleSides(state)
    const attackerAlive =
        findCombatant(state.players.p1, battle.attackerInstanceId) ??
        findCombatant(state.players.p2, battle.attackerInstanceId)
    const deadCoIds: string[] = []
    const aliveCoIds: string[] = []
    for (const coId of battle.coAttackerInstanceIds ?? []) {
        const alive = findCombatant(state.players.p1, coId) ?? findCombatant(state.players.p2, coId)
        if (alive) aliveCoIds.push(coId)
        else deadCoIds.push(coId)
    }
    for (const deadId of deadCoIds) clearAttacker(battle, deadId)
    // 同時アタックで1体目だけ場を離れたら、残りのアタッカーでバトルを続ける（ブロック前なので先頭を1枚目に昇格。Q7995）
    if (!attackerAlive && aliveCoIds.length > 0) {
        clearAttacker(battle, battle.attackerInstanceId)
        return
    }
    if (attackerAlive || aliveCoIds.length > 0) return

    log(state, "アタックしていたスピリットが場を離れたため、バトルは終了した。")
    state.isFlashTiming = false
    finishInterruptedBattle(state)
}

// 保留していた復活の確認を1件だけ pendingChoice として立てる。確認までに場から居なくなった対象は捨てる
function requestPendingReviveConfirm(state: GameState): void {
    if (state.pendingChoice || state.winner) return
    const queue = state.pendingReviveConfirms
    if (!queue || queue.length === 0) return
    while (queue.length > 0) {
        const entry = queue.shift()!
        const inst = findBattler(state.players[entry.pid], entry.instanceId)
        if (!inst) continue
        suspend(state, {
            pid: entry.pid,
            kind: "option",
            ...reviveConfirmSource(inst, findInstanceAnywhere(state, entry.sourceInstanceId) ?? inst, false),
            candidates: [],
            options: ["復活させる"],
            optional: true,
            confirm: true,
            reviveConfirm: entry,
            action: { type: "noop" },
            selfInstanceId: entry.instanceId,
        })
        return
    }
    if (queue.length === 0) delete state.pendingReviveConfirms
}

// 復活で手札に入ったカードの行き先を1件だけ聞く。確認（復活させるか）が先、行き先は後
function requestPendingReviveDestination(state: GameState): void {
    if (state.pendingChoice || state.winner || (state.pendingReviveConfirms?.length ?? 0) > 0) return
    const entry = state.pendingReviveDestinations?.shift()
    if (!entry) {
        delete state.pendingReviveDestinations
        return
    }
    suspend(state, {
        pid: entry.pid,
        kind: "option",
        prompt: entry.bounceRedirect
            ? `${getCard(entry.cardId).name}：デッキの下に戻すか、デッキの上に置くかを選んでください`
            : `${getCard(entry.cardId).name}：手札に戻すか、デッキの上に置くかを選んでください`,
        candidates: [],
        options: entry.bounceRedirect ? ["デッキの下に置く", "デッキの上に置く"] : ["手札に残す", "デッキの上に置く"],
        optional: false,
        reviveDestination: entry,
        action: { type: "noop" },
        selfInstanceId: null,
    })
}

// 選択待ちが残っている間は「まだ選んでいる途中」なので何もしない
function flushRevealedCardsIfIdle(state: GameState): void {
    const zone = state.revealedCards
    if (!zone) return
    if (state.pendingChoice) return
    // 「残ったカードを動かす」段が無いオープン効果でも、デッキ下へ戻す直前に追加回収（F5054-8）を解決する
    if (runOpenedExtraToHand(state)) return
    const player = state.players[zone.pid]
    for (const id of zone.cardIds) player.deck.push(id)
    if (zone.cardIds.length > 0) {
        log(state, `${player.name}は残り${zone.cardIds.length}枚をデッキの下に戻した。`)
    }
    delete state.revealedCards
}

export function runDeclaredFlashUse(state: GameState, pid: PlayerId, action: GameAction): string | null {
    return runWithFlashTaxPaid(state, pid, action, dispatchAction)
}

function dispatchAction(
    state: GameState,
    pid: PlayerId,
    action: Exclude<GameAction, { type: "setOracleMode" }>,
): string | null {
    // 降参はゲームの手順の外側にある操作なので、他のどの検証よりも先に処理する
    if (action.type === "surrender") return doSurrender(state, pid)
    // ⚠️ 廃止予定：この設定は**もう判定に使われない**（2026-08-17 に効果ごとに聞く形へ移した）。
    // クライアントがまだ送ってくるので受け皿だけ残している。UI からトグルが消えたら削除すること
    if (action.type === "setPayToNegate") {
        state.players[pid].payToNegate = action.enabled
        log(state, `${state.players[pid].name}は「手札を破棄して効果を受けない」を${action.enabled ? "使う" : "使わない"}に設定した。`)
        return null
    }
    // 効果解決中のプレイヤー選択待ちは resolveChoice 以外のアクションをすべて拒否する
    if (state.pendingChoice && action.type !== "resolveChoice") {
        return "対象の選択待ちです"
    }
    endAwakenUse(state, pid, action)
    const taxed = declareFlashUse(state, pid, action, runDeclaredFlashUse)
    if (taxed) return taxed.error
    switch (action.type) {
        case "summon":
        case "summonFromTrash":
            return doPlayerSummonAction(state, pid, action)
        case "setBurst":
            return doSetBurst(state, pid, action.handIndex, action.fromTegamoto)
        case "activateSetBurst":
            return doActivateSetBurst(state, pid)
        case "setNexus":
            return doSetNexus(state, pid, setNexusSourceOf(action), action.paySources, action.level, action.millPay, action.paySoulCoreFromReserve, action.placeSoulCoreFromReserve, action.cores, action.reserveOneCorePay)
        case "castMagic":
            return doCastMagic(state, pid, action.handIndex, action.targetInstanceId, action.paySources, action.fromTegamoto, undefined, action.exReductionTrashIndices, action.paySoulCoreFromReserve, action.useSoulCoreOnly, action.timing, undefined, action.fromTegamotoFaceDown, action.fromTrash)
        case "useHandBurstEffect": {
            const error = doUseHandBurstEffect(state, pid, action.handIndex, action.paySources, action.paySoulCoreFromReserve)
            if (error === null) passFlashPriority(state, pid)
            return error
        }
        case "useHandAbility":
            return doUseHandAbility(state, pid, action.handIndex, action.effectId, passFlashPriority, action.paySources, action.paySoulCoreFromReserve, action.fromTrash, action.oppReserveCores, action.fromTegamoto)
        case "handSwapWithField":
            return doHandSwapWithField(state, pid, action.handIndex, action.effectId, passFlashPriority, action.targetInstanceId)
        case "kourin":
            return doKourin(
                state, pid, action.handIndex, action.targetInstanceId, passFlashPriority,
                action.fromTrash === true ? "trash" : action.fromTegamoto === true ? "tegamoto" : "hand",
                action.payLifeToVoid,
                action.payTargetCore,
            )
        case "swapSoulCore":
            return doSwapSoulCore(state, pid, action.fromInstanceId, action.toInstanceId)
        case "moveCore":
            return doMoveCore(state, pid, action.instanceId, action.direction, action.confirmDeplete, action.soulCore)
        case "combineBrave":
            return doCombineBrave(state, pid, action.braveInstanceId, action.hostInstanceId)
        case "detachBrave":
            return doDetachBrave(state, pid, action.braveInstanceId, action.paySources, action.hostInstanceId, action.placeSoulCoreFromReserve)
        case "exchangeBrave":
            return doExchangeBrave(state, pid, action.braveInstanceId, action.toInstanceId, action.fromHostInstanceId)
        case "swapImajinSlot":
            return doSwapImajinSlot(state, pid, action.braveInstanceId)
        case "awaken":
            return doAwaken(state, pid, action.instanceId, action.fromInstanceId, action.count, action.includeSoulCore)
        case "attack":
            return doAttack(state, pid, action.instanceId, action.targetSpiritInstanceId, action.paySources, action.paySoulCoreFromReserve, false, [], undefined, action.coAttackerInstanceIds)
        case "block":
            return doBlock(state, pid, action.instanceId, action.paySources, action.paySoulCoreFromReserve, action.targetAttackerInstanceId)
        case "takeLife":
            return doTakeLife(state, pid)
        case "pass":
            return doPass(state, pid)
        case "activateAbility":
            return doActivateAbility(state, pid, action.instanceId, action.effectId)
        case "rebirthFlash":
            return doRebirthFlash(state, pid, action.instanceId)
        case "resolveChoice":
            return doResolveChoice(state, pid, action.instanceId, action.option, action.cardIndex, action.paySources, action.paySoulCoreFromReserve, action.allocation, action.placeSoulCoreFromReserve, action.order)
        case "nextPhase": {
            if (state.turnPlayer !== pid) return "自分のターンではありません"
            if (state.phase !== "main") return "メインステップではありません"
            if (state.secondMainStep) return "第2メインステップの後は、エンドステップに進みます"
            if (state.turn === 1) return "先攻1ターン目はアタックステップがありません"
            if (state.battle) return "バトル中です"
            // 「お互い、アタックステップは行えず」
            if (attackStepUnavailable(state, pid)) return "効果により、アタックステップは行えません"
            if (state.extraMainStep) return "追加のメインステップの後は、アタックステップへ進めません"
            if (nextStep(state) !== "attack") return "メインステップの後はアタックステップではありません"
            // 「相手のメインステップ終了時に使用できる」マジックの確認を挟む
            if (offerOpponentMainEndMagic(state, pid) === "suspended") return null
            toAttackPhase(state)
            return null
        }
        case "endTurn": {
            const error = validateEndTurn(state, pid)
            if (error) return error
            // メインから直接ターン終了しても「相手のメインステップ終了時」は来る。
            // 通常ターンで使われたらアタックステップで止め、入れ替わりターンではそのままリフレッシュ→エンドへ進む。
            // 第2メインステップと先攻1ターン目の終了はアタックステップへ繋がらないため確認しない
            const afterMain = state.phase === "main" ? nextStep(state) : null
            if (afterMain === "refresh" || (afterMain === "attack" && !attackStepUnavailable(state, pid))) {
                const offered = offerOpponentMainEndMagic(state, pid, true)
                if (offered === "suspended") return null
                if (offered === "used" && afterMain === "attack") {
                    toAttackPhase(state)
                    return null
                }
            }
            endTurn(state)
            return null
        }
        // "surrender" は冒頭で処理済みのため、ここでは型から除外されている
    }
}

// バトル中のフラッシュで行動したら優先権を相手へ移し、連続パス数をリセットする（フラッシュマジック・神速召喚・覚醒で共通）
export function passFlashPriority(state: GameState, pid: PlayerId): void {
    if (state.battle && state.isFlashTiming) {
        state.priorityPlayer = opponentOf(pid)
        state.flashCount = 0
    }
}

// endAttackStepAfterBattle（サイレントウォール）が立っていれば、バトル終了直後にターン終了を強制実行する（validateEndTurn の検証はスキップ）
function forceEndTurnIfFlagged(state: GameState): void {
    if (!state.endAttackStepAfterBattle || state.winner) return
    if (state.battle) return
    // 選んでいる途中の効果があれば、解決しきってから（選び終えた後の後始末がここをもう一度通る）
    if (state.pendingChoice || state.resumeStack.length > 0) return
    // 宣言したバーストの適用が先（適用の後で、後始末がここをもう一度通る）
    if ((state.declaredBursts?.length ?? 0) > 0) return
    state.endAttackStepAfterBattle = false
    const reservations = state.endAttackStepReservations ?? []
    delete state.endAttackStepReservations
    // S4（Q7506）：予約より後に「効果でアタックステップを終了できない」条件を満たした場合も、実際の終了点で止める。
    // cond はバトル終了時の盤面で判定する（F17。BS23-081 ライフ／BSC16-037 詩姫 Q26104）
    const denials = reservations.map(({ pid, cond }) => {
        if (attackStepEndBlockedByEffect(state, pid)) return "アタックステップを終了できない効果により、アタックステップは終了しない。"
        if (cond === undefined) return null
        const ctx: ActionCtx = { state, owner: pid, opp: opponentOf(pid), self: null, sourceName: "", srcColors: undefined, srcType: "magic", srcExtraTypes: undefined, sourceCardId: undefined, srcInstanceId: undefined, destroyContext: {}, targetInstanceId: undefined, chosenOption: undefined, chosenCardIndex: undefined, paySources: undefined, usedVia: undefined, paidWithSoulCore: undefined, soulCoreAtLeave: undefined, resolve: () => {} }
        return ifCondMet(ctx, cond) ? null : "条件を満たしていないため、アタックステップは終了しない。"
    })
    if (denials.length > 0 && !denials.includes(null)) {
        log(state, denials[denials.length - 1]!)
        return
    }
    log(state, "このバトルの終了にともない、アタックステップを終了する。")
    endTurn(state)
}

// kind:"battleSwapSummon" の召喚本体（validateSummon 検証済みの前提）。
// 入れ替え元を手札に戻すのを先にする：戻す処理が『手札に戻ったとき』の誘発を回すので、
// 盤面が動きうる前に召喚を確定させると差し替え先を見失う
function doBattleSwapSummon(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    substituteInstanceId: string,
    paySources?: PaySource[],
): string | null {
    const player = state.players[pid]
    const cardId = player.hand[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const card = getCard(cardId)
    const battle = state.battle
    if (!battle) return "バトルが発生していません"
    const battleRole = battleRoleOf(state, substituteInstanceId)

    const substitute = findSpirit(player, substituteInstanceId)
    if (!substitute) return "入れ替え元のスピリットが見つかりません"
    const substituteName = getCard(substitute.cardId).name

    // 召喚コストは通常どおり支払う（入れ替え元を手札に戻すのは追加コスト）。
    // コストは戻す前に確定させる：軽減シンボルは入れ替え元がまだ場にいる時点で数える。
    // 後で計算すると validateSummon が通した額より高くなり、検証を通ったのに払えない食い違いが起きる
    noteCoverage(card.effects.find((e) => e.kind === "battleSwapSummon"), "battleSwapSummon")
    const cost = effectiveCost(state, pid, card)
    returnSpiritToHand(state, pid, substitute)
    const maintain = summonMinCores(state, pid, card)
    payVoidToll(state, pid, card, undefined)
    payHandCardUseTax(state, pid, FROM_HAND, card.type === "spirit" ? "spiritEffect" : "normal", Math.max(0, cost + maintain - (paySources ?? []).reduce((s, x) => s + x.count, 0)), paySources)
    const placedFromField = payCost(state, pid, cost, paySources, maintain)
    player.reserve -= maintain - placedFromField
    takeFromHand(state, pid, handIndex)
    const inst = createInstance(cardId, state.turn, maintain, "freeEffect", "hand")
    inst.isRested = true // 疲労状態で召喚。効果による疲労ではないので入口を通さない（#1641 棚卸し）
    checkBraveHostAsk(state, pid, inst)
    player.field.spirits.push(inst)
    log(
        state,
        `${player.name}は${substituteName}を手札に戻し、代わりに${card.name}を疲労状態で召喚した。（コスト${cost}）`,
    )
    emitEvent(state, { type: "summon", pid, cardName: card.name })

    setBattler(state, pid, inst, battleRole ?? "blocker")

    // doSummon と同じ順序：【転召】→ 召喚時効果（中断したら queue で合流する）
    if (!state.winner) resolveTensho(state, pid, inst, false, true)
    if (state.pendingChoice) {
        pushResumeFrames(state, [{ kind: "action", selfInstanceId: inst.instanceId, action: { type: "summonSequence" } }])
    } else {
        fireSummonSequence(state, pid, inst)
    }
    passFlashPriority(state, pid)
    if (state.winner) state.battle = null
    return null
}

// 【転召】まで解決し終えたスピリットを、維持コアを置いて実際にフィールドへ出す（docs/design/RESUME_STACK.md §6）。転召の対象選択で中断した場合は ResumeFrame "placeSummon" から呼び直される
export function placeSummonedSpirit(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    reserveDelta: number,
    logText: string,
    cardName: string,
    // ダイレクトブレイヴ：合体先スピリットの instanceId（docs/design/BRAVE.md §5.2）。指定時、実体は field.combinedBraves へ入りホストが braveRefs で参照する
    braveTargetInstanceId?: string,
    // [ソウルコア]を維持コアとして置く（2026-10-06）。cores は createInstance に含まれているので、リザーブの取り崩しとポインタだけ動かす
    placeSoulOnSummoned?: boolean,
    paidWithSoulCore?: boolean, // 召喚コストの支払いに[ソウルコア]を使った（部品 C）
    bySokuAction?: boolean, // 【神速】の追加 action を発揮する召喚（F8）
    soulCoreTrashed?: boolean, // 召喚コストの支払いで[ソウルコア]がトラッシュに置かれた（BS34-X03-1）
    flashSummonEffectId?: string, paidOriginalCost?: boolean, // flashSummonFromHand の then／本来のコスト支払い（BS37-XX01）
    exhaust?: SummonExhaustAnswer, // 疲労状態で召喚するかの答え（ふつうの召喚で選んだもの。省略＝召喚の手順の先頭で聞く）
): void {
    const player = state.players[pid]
    player.reserve -= reserveDelta
    if (placeSoulOnSummoned === true && placeSoulCoreOnSummoned(player, inst)) {
        log(state, `${player.name}はリザーブの[ソウルコア]を${getCard(inst.cardId).name}の維持コアとして置いた。`)
    }
    const host =
        braveTargetInstanceId === undefined
            ? undefined
            : allBraveHosts(player).find((sp) => sp.instanceId === braveTargetInstanceId)
    if (host !== undefined) {
        attachBrave(state, pid, host, inst, { summoned: true })
    } else {
        placeSummonedOnField(state, pid, inst)
    }
    delete state.summoningInstanceId
    log(state, logText)
    emitEvent(state, { type: "summon", pid, cardName })
    // 保留していた『転召したとき』は、場に出てから発火する（召喚されたカード自身の分を拾うため）
    flushPendingTenshoEvent(state)
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            { kind: "action", selfInstanceId: inst.instanceId, action: { type: "summonSequence", ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(bySokuAction === true ? { bySokuAction: true as const } : {}), ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}), ...(flashSummonEffectId !== undefined ? { flashSummonEffectId } : {}), ...(paidOriginalCost === true ? { paidOriginalCost: true as const } : {}), ...(exhaust !== undefined ? { exhaust } : {}) }, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}) },
        ])
        return
    }
    if (!state.winner) fireSummonSequence(state, pid, inst, false, paidWithSoulCore, bySokuAction, soulCoreTrashed, flashSummonEffectId, paidOriginalCost, exhaust)
}

export function doSummon(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    paySources?: PaySource[],
    level?: number,
    substituteInstanceId?: string,
    discardHandIndices?: number[],
    braveTargetInstanceId?: string, // 指定時はダイレクトブレイヴ（docs/design/BRAVE.md §5）
    altSummonNexusInstanceIds?: string[], // 指定時は kind:"altSummonFromHand" の代替召喚（docs/design/COST_MODEL.md）
    shinsokuAssistInstanceIds?: string[], // 指定時は kind:"payAssistByExhaust"：疲労させることで召喚コストの一部を肩代わりする
    exReductionTrashIndices?: number[], // 《継召》(kind:"exTrashReduction")：除外して軽減するトラッシュ内インデックス
    paySoulCoreFromReserve?: boolean, // リザーブの[ソウルコア]をコスト支払い1個ぶんとして使う
    placeSoulCoreFromReserve?: boolean, // リザーブの[ソウルコア]を維持コアとして召喚したスピリットに置く
    sokuFreeChoice?: boolean, // kind:"sokuFreeSummon" の使用時確認の答え（undefined=まだ聞いていない / true=無償 / false=あえて支払う）
    extraDiscardHandIndices?: number[], // kind:"summonExtraDiscard" の追加コストで破棄する手札（省略時は自動で選ぶ）
    payOffInstanceId?: string, // kind:"summonPayOff"：破壊することで召喚コストを払ったものとして扱う個体
    fromTegamoto?: boolean, // 手元から召喚する（validateSummon と同じ意味）
    cores?: number, // 置くコアの数（level より優先）
    millDeckCount?: number,
    tegamotoSource?: { index: number; taken: boolean; faceDown?: true }, // 手元から召喚するときの元の位置（コスト計算後、手札の写しと同時に手元からも抜き、抜いたら taken を立てて呼び出し元へ返す）
    oppReserveCores?: number, // kind:"summonPayFromOppReserve"（BS36-016-2）：相手のリザーブの通常コアから召喚コストに充当する個数
    useOptionalCost?: number, // kind:"optionalSummonCost" の任意コスト変更を使って召喚するときの指定コスト値
    modeArg?: SummonMode, // 召喚の方式（省略時は normal。#1756）
    conditionExhaustSourceId?: string, // 召喚条件を疲労で無視する発生源の選択の答え（候補2つ以上のときだけ聞く。SD36-005）
    resumeAction?: Extract<GameAction, { type: "summon" }>, // プレイヤー操作そのもの。発生源を選ばせる選択待ちの resume にそのまま入れる（内部の呼び出しでは渡さず、候補が複数でも自動で選ぶ）
    preludeTargets?: SummonPreludeTarget[], // kind:"summonPrelude"（N3：BS39-023-1・BS39-040-1）：召喚前に破壊・疲労させる対象の選択
    preludeResolution?: SummonPreludeResolution, // 召喚前の疲労に対する「コストを払って防ぐ」確認の答えと再支払い結果（action で運ぶ）
    skipHandUseNegate?: true,
    payAllCost?: number, extraExcludeTrashIndices?: number[], // F47-33 / CB06-041
    grandwalkerPay?: GrandwalkerPayEntry[], // 【音速】（#2525）：創界神ネクサスのコアをボイドに置いて払う召喚コスト分
    trashCoreToFieldPay?: TrashCoreToFieldPayEntry[], // F5253-29（BS53-029）：トラッシュの[ソウルコア]以外のコアを自分のスピリット/創界神ネクサスに置いて払う召喚コスト分
    flashTrashExcludeIndices?: number[], // F54C-10（BS54-X06・Q8556）：フラッシュ召喚時にトラッシュからゲームから除外してコストを下げるカード
): string | null {
    const faceDown = tegamotoSource?.faceDown === true
    // 召喚するカードの出どころ（どの置き場の何番目か＋手札の写しの位置。#2559）
    const summonOrigin: SummonOrigin = faceDown
        ? { zone: "tegamotoFaceDown", index: tegamotoSource!.index, handCopyIndex: handIndex }
        : fromTegamoto === true
          ? { zone: "tegamoto", index: tegamotoSource?.index ?? handIndex, handCopyIndex: handIndex }
          : { zone: "hand", index: handIndex }
    if (preludeResolution?.repaid === undefined) {
        const error = validateSummon(state, pid, handIndex, paySources, level, substituteInstanceId, discardHandIndices, braveTargetInstanceId, altSummonNexusInstanceIds, shinsokuAssistInstanceIds, exReductionTrashIndices, paySoulCoreFromReserve, placeSoulCoreFromReserve, sokuFreeChoice, extraDiscardHandIndices, payOffInstanceId, fromTegamoto, cores, millDeckCount, oppReserveCores, useOptionalCost, modeArg, preludeTargets, payAllCost, extraExcludeTrashIndices, faceDown, grandwalkerPay, tegamotoSource?.index, trashCoreToFieldPay, flashTrashExcludeIndices)
        if (error) return error
    }

    const player = state.players[pid]
    const cardId = player.hand[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const card = getCard(cardId)
    const summonFrom = fromTegamoto === true ? "tegamoto" : "hand"
    const summonUseFrom = tegamotoSource?.faceDown === true ? tegamotoUseFrom(true, cardId) : fromTegamoto === true ? tegamotoUseFrom(false, cardId) : FROM_HAND
    // SD36-005：疲労で無視できる発生源が2つ以上あるときはどれを疲労させるか選ばせる
    if (resumeAction !== undefined && substituteInstanceId === undefined && preludeResolution === undefined) {
        if (askSummonConditionExhaustPick(state, pid, card, summonFrom, resumeAction)) return null
    }
    if (!proceedNormalSummonLifeToll(state, pid, card, summonFrom, resumeAction, substituteInstanceId, preludeResolution)) return null
    const preludePrep =
        substituteInstanceId === undefined
            ? prepareSummonPreludeBeforeMove(state, pid, cardId, preludeTargets, resumeAction, preludeResolution)
            : { status: "proceed" as const, preventedKeys: undefined, repaid: undefined }
    if (preludePrep.status !== "proceed") return null
    const { preventedKeys: preludePreventedKeys, repaid: preludeRepaid } = preludePrep
    // 召喚条件を疲労で無視する候補は宣言時点で掴み、成立直前に疲労させる
    const payConditionExhaust = paySummonConditionIgnoreByExhaust(state, pid, card, fromTegamoto === true ? "tegamoto" : "hand", conditionExhaustSourceId)
    // プレイヤー自身の召喚操作は、合体先を選ぶ／選ばないを画面で決めてから送られてくる
    if (card.type === "brave") noteBraveHostChoice(pid, cardId)

    // 《継召》の除外記録は「直近の召喚」ぶんだけ残る（毎回の召喚で空配列に上書きする）
    state.keishoExcludedCardIds = []

    // kind:"battleSwapSummon"：バトル中の自分のスピリット1体を手札に戻し（追加コスト）、疲労状態で召喚してバトルを引き継ぐ
    if (substituteInstanceId !== undefined) {
        return doBattleSwapSummon(state, pid, handIndex, substituteInstanceId, paySources)
    }

    // kind:"altSummonFromHand"：指定した自分の青ネクサスをデッキの下に戻すのがコストで、召喚コストは支払わない（維持コアは通常どおりリザーブから）
    if (altSummonNexusInstanceIds !== undefined) {
        noteCoverage(card.effects.find((e) => e.kind === "altSummonFromHand"), "altSummonFromHand")
        for (const id of altSummonNexusInstanceIds) returnNexusToDeckBottom(state, pid, id)
    }
    const flashZone = tegamotoSource?.faceDown === true ? "tegamotoFaceDown" : fromTegamoto === true ? "tegamoto" : "hand"
    const mode: SummonMode = modeArg ?? { kind: "normal" }
    const isSoku = mode.kind === "soku"
    const isSoulSoku = mode.kind === "soulSoku"
    const isSoulCoreToTrash = mode.kind === "soulCoreToTrash"
    const isFlashGwPay = mode.kind === "flashSummon" && mode.grandwalkerPaySourceId !== undefined
    // G47-26（BS47-X09 Lv1-2）／BS50-X03（Q7994）：手札/手元からの【神速】/【ソウル神速】/【烈神速】/フラッシュ召喚（「1コスト支払って召喚できる」等）は召喚コストの支払いより前に無効にできる
    if ((isSoku || isSoulSoku || mode.kind === "flashSummon" || mode.kind === "resshinsoku") && skipHandUseNegate !== true) {
        const sokuResume = { kind: "shinsoku" as const, handIndex, paySources, level, substituteInstanceId, discardHandIndices, braveTargetInstanceId, altSummonNexusInstanceIds, shinsokuAssistInstanceIds, exReductionTrashIndices, paySoulCoreFromReserve, placeSoulCoreFromReserve, sokuFreeChoice, extraDiscardHandIndices, extraExcludeTrashIndices, payOffInstanceId, fromTegamoto, cores, millDeckCount, oppReserveCores, useOptionalCost, modeArg, flashTrashExcludeIndices }
        const res = tryOfferHandUseNegate(state, pid, cardId, Object.fromEntries(Object.entries(sokuResume).filter(([, v]) => v !== undefined)) as HandUseResume, state.isFlashTiming, handIndex, fromTegamoto === true ? "tegamoto" : "hand")
        if (res === "asked" || res === "negated") return null
    }
    // kind:"optionalSummonExhausted"：疲労状態で召喚する方式を選んだとき。選べるかは validateSummon が見ている
    const exhaustChoice = mode.kind === "normal" && mode.exhausted === true ? summonExhaustChoice(state, pid, cardId) : null
    // ふつうの召喚は使い方の一覧で選び済み。それ以外の方式は召喚の手順の先頭で聞く
    const exhaust: SummonExhaustAnswer | undefined = mode.kind !== "normal" && !isSoulCoreToTrash ? undefined : exhaustChoice !== null ? "chosen" : "settled"
    // kind:"payAssistByExhaust"：指定した発生源を疲労させ、召喚コストの一部を肩代わりする
    let shinsokuDiscount = 0
    let usedNexusExhaustRule = false
    if (shinsokuAssistInstanceIds !== undefined && shinsokuAssistInstanceIds.length > 0) {
        const summonCardId = player.hand[handIndex]!
        const candidates = new Map(payAssistCandidates(state, pid, { cardId: summonCardId, flash: isSoku }).map((c) => [c.instanceId, c]))
        for (const id of shinsokuAssistInstanceIds) {
            const inst = [...player.field.spirits, ...player.field.ultimates, ...nexusInstances(player)].find((s) => s.instanceId === id)
            if (inst) inst.isRested = true // コスト肩代わり。入口を通さない（#1641 棚卸し）
            const c = candidates.get(id)
            if (c?.grantEffect !== undefined) {
                noteCoverage(getCard(c.grantEffect.cardId).effects.find((e) => e.id === c.grantEffect!.effectId), "payAssistByExhaust")
            } else {
                noteCoverage(inst ? getCard(inst.cardId).effects.find((e) => e.kind === "payAssistByExhaust") : undefined, "payAssistByExhaust")
            }
            if (c?.byGrant) {
                for (const s of [...player.field.spirits, ...nexusInstances(player)]) {
                    const g = getCard(s.cardId).effects.find((e) => e.kind === "summonPayByNexusExhaustGrant")
                    if (g) noteCoverage(g, "summonPayByNexusExhaustGrant")
                }
            }
            if (c?.oncePerTurn) {
                if (c.onceScope === "name" && inst && c.effectId !== undefined) markOnceNameUsed(state, pid, inst.cardId, c.effectId)
                else player.payAssistUsedThisTurn = [...(player.payAssistUsedThisTurn ?? []), id]
            }
            shinsokuDiscount += c?.discount ?? 0
            if (c?.byRule) usedNexusExhaustRule = true
        }
        if (usedNexusExhaustRule) consumeSummonPayByNexusExhaust(state, pid)
        log(state, `${player.name}は自分のカードを疲労させ、召喚コストのうち${shinsokuDiscount}を支払ったものとして扱った。`)
    }
    // F54C-10（BS54-X06・Q8556）：フラッシュ召喚でトラッシュのカードをゲームから除外してコストを下げる
    // 先に除外枚数分のコストを下げ、その後に軽減シンボルを適用する（shared/cost.ts）。《継召》と重なる場合に備えて降順で抜き、残りの添字を詰める
    const flashTrashExcludeCount = flashTrashExcludeIndices?.length ?? 0
    let adjustedExIndices = exReductionTrashIndices
    if (flashTrashExcludeIndices !== undefined && flashTrashExcludeIndices.length > 0) {
        const excluded: string[] = []
        for (const idx of [...flashTrashExcludeIndices].sort((a, b) => b - a)) {
            const id = takeFromTrash(state, pid, idx, "rule")
            if (id !== null) excluded.unshift(id)
        }
        player.excludedCards.push(...excluded)
        log(state, `${player.name}はトラッシュのカード${excluded.length}枚をゲームから除外し、召喚コストを下げた。`)
        if (adjustedExIndices !== undefined && adjustedExIndices.length > 0) {
            adjustedExIndices = adjustedExIndices.map((exIdx) => exIdx - flashTrashExcludeIndices.filter((fIdx) => fIdx < exIdx).length)
        }
    }
    // 《継召》：指定されたトラッシュのEXシンボル持ちカードを除外し、そのシンボル列を召喚コストの軽減に使う（軽減に使えるのは同じ色だけで、枚数×シンボル数とは限らない）
    let exReductionSymbols: Color[] = []
    if (adjustedExIndices !== undefined && adjustedExIndices.length > 0) {
        const excluded: string[] = []
        exReductionSymbols = adjustedExIndices.flatMap((idx) => exSymbolsOfTrashCard(state, pid, idx))
        for (const idx of [...adjustedExIndices].sort((a, b) => b - a)) {
            const id = takeFromTrash(state, pid, idx, "rule")
            if (id !== null) excluded.unshift(id)
        }
        player.excludedCards.push(...excluded)
        state.keishoExcludedCardIds = excluded
        log(
            state,
            `${player.name}はトラッシュのEXシンボル${excluded.length}枚を除外し、《継召》で召喚コストを軽減した。`,
        )
    }
    const actualMilled = millForSummonCost(state, pid, card, millDeckCount)
    // kind:"sokuFreeSummon"（BS19-087）：フラッシュでの【神速】召喚をターンに1回コスト0にする（維持コアは置く。Q16766：【ソウル神速】、Q6291/Q16829：flashSummonFromHand は対象外）。
    // 使用時確認は magicFreeGrant と同じ形：interactive で、リザーブで払える見込みがあるときだけ聞く
    const sokuFreeSource = altSummonNexusInstanceIds === undefined && isSoku ? findSokuFreeSummonSource(state, pid) : null
    const sokuFree = sokuFreeSource !== null && sokuFreeChoice !== false
    const payOff = payOffInstanceId === undefined ? undefined : summonPayOffOptions(state, pid, cardId).find((o) => o.targetInstanceId === payOffInstanceId)
    if (useOptionalCost !== undefined) {
        noteCoverage(card.effects.find((e) => e.kind === "optionalSummonCost" && e.setTo === useOptionalCost), "optionalSummonCost")
    }
    noteSummonCostAllCoverage(state, pid, card, payAllCost)
    const preludeDiscount = summonPreludeReduction(state, pid, cardId, preludeTargets, preludePreventedKeys, summonOrigin)
    const excludeSymbolIds = mode.kind === "flashSummon" && mode.returnSpiritInstanceId !== undefined ? new Set([mode.returnSpiritInstanceId]) : undefined
    const mainSelfEntry = mode.kind === "mainStepSelfSummon" ? activeMainStepSelfSummon(state, pid, cardId, "hand") : null
    const baseCost = Math.max(
        0,
        (payAllCost ?? (mainSelfEntry !== null
            ? mainSelfEntry.fixedCost
            : altSummonNexusInstanceIds !== undefined || isSoulSoku || isSoulCoreToTrash || isFlashGwPay
            ? summonSurcharge(state, pid, card, false, [], undefined)
            : payOff !== undefined
              ? summonCostWithPayOff(state, pid, cardId, payOff, exReductionSymbols)
              : summonCostWithPrelude(state, pid, cardId, preludeTargets, {
                    exReductionSymbols,
                    fromHand: true,
                    ...(faceDown ? { origin: "tegamotoFaceDown" as const } : fromTegamoto === true ? { origin: "tegamoto" as const } : {}),
                    summonOrigin,
                    ...(useOptionalCost !== undefined ? { costOverride: useOptionalCost } : {}),
                    ...(actualMilled > 0 ? { millDeckCount: actualMilled } : {}),
                    ...(flashTrashExcludeCount > 0 ? { flashTrashExcludeCount } : {}),
                    ...(isSoku ? { viaShinsoku: true } : {}),
                    ...(preludePreventedKeys !== undefined ? { preventedKeys: preludePreventedKeys } : {}),
                    ...(excludeSymbolIds !== undefined ? { excludeSymbolIds } : {}),
                    ...(mode.kind === "flashSummon" ? { flashSummonEffectId: mode.effectId } : {}),
                }))) - shinsokuDiscount - grandwalkerPayTotal(grandwalkerPay) - trashCoreToFieldPayTotal(trashCoreToFieldPay),
    )
    if (preludeRepaid === undefined && sokuFreeChoice === undefined && sokuFree && baseCost > 0 && state.interactiveTargets && player.reserve >= baseCost) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${card.name}：コストを支払わずに召喚しますか？（支払う場合のコストは${baseCost}）`,
            candidates: [],
            options: ["コストを支払わずに召喚する", "コストを支払って召喚する"],
            optional: false,
            sourceCardId: cardId,
            sokuFreeChoice: {
                handIndex,
                mode,
                ...(level !== undefined ? { level } : {}),
                ...(cores !== undefined ? { cores } : {}),
                ...(paySources !== undefined ? { paySources } : {}),
                ...(braveTargetInstanceId !== undefined ? { braveTargetInstanceId } : {}),
                ...(exReductionTrashIndices !== undefined && exReductionTrashIndices.length > 0 ? { exReductionTrashIndices } : {}),
                ...(paySoulCoreFromReserve !== undefined && paySoulCoreFromReserve ? { paySoulCoreFromReserve } : {}),
                ...(placeSoulCoreFromReserve === true ? { placeSoulCoreFromReserve } : {}),
                ...(preludeTargets !== undefined && preludeTargets.length > 0 ? { preludeTargets } : {}),
            },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return null
    }
    const cost = sokuFree && baseCost > 0 ? 0 : baseCost
    if (sokuFree && baseCost > 0) {
        const src = [...battlers(player), ...nexusInstances(player)].find((s) => s.instanceId === sokuFreeSource)
        if (src) src.sokuFreeSummonUsedTurn = state.turn
    }
    // 「〜ならコストNにする。同じカード名でターンに1回」：この注記のコストで召喚したら1回と数える
    if (altSummonNexusInstanceIds === undefined && card.effects.some((e) => e.kind === "selfSummonCost" && e.mode !== "perOwnNexus" && e.oncePerTurnName) && selfSetCost(state, pid, card) !== undefined) {
        state.selfSummonCostUsedNames = { ...(state.selfSummonCostUsedNames ?? {}), [pid]: [...(state.selfSummonCostUsedNames?.[pid] ?? []), card.name] }
    }
    const soulSokuFromReserve = (isSoulSoku || isSoulCoreToTrash) && soulCoreInReserve(player)
    const soulSokuBase = isSoulSoku || isSoulCoreToTrash ? 1 : 0
    if (isSoulCoreToTrash && player.soulCore?.zone === "instance" && paySources === undefined) {
        paySources = [{ instanceId: player.soulCore.instanceId, count: 1, includeSoulCore: true }]
    }
    paySources = fieldSoulToPlacedWhenFree(paySources, soulSokuBase + cost)
    // summonExtraDiscard／flashSummonFromHand(discardHandCost) の破棄対象も、抜く前のインデックスで確定させる
    const flashEntryForDiscard = mode.kind === "flashSummon" ? activeFlashSummonFromHand(state, pid, cardId, flashZone) : undefined
    const flashDiscardCount = flashEntryForDiscard?.payment === "free" ? flashEntryForDiscard.discardHandCost : undefined
    const extraPlan = summonExtraDiscardPlan(state, pid, handIndex, card, extraDiscardHandIndices, discardHandIndices, flashDiscardCount)
    const extraIds = "indices" in extraPlan ? extraPlan.indices.map((i) => player.hand[i]!) : []
    const excludePlan = summonExtraExcludePlan(state, pid, card, extraExcludeTrashIndices, exReductionTrashIndices)
    const excludeIndices = "indices" in excludePlan ? [...excludePlan.indices].sort((a, b) => b - a) : []
    const payPlan = planSummonPayment(state, pid, {
        card,
        handIndex,
        cost,
        isSoulSoku: isSoulSoku || isSoulCoreToTrash,
        soulSokuFromReserve,
        level,
        braveTargetInstanceId,
        placeSoulCoreFromReserve,
        paySoulCoreFromReserve,
        cores,
        paySources,
        discardHandIndices,
        oppReserveCores,
        millDeckCount,
        repaid: preludeRepaid,
    })
    if (!payPlan.ok) return null
    const { maintain, discardPaid, discardIds, paidWithSoulCore } = payPlan
    const paidOriginalCost = payAllCost === undefined && !sokuFree && altSummonNexusInstanceIds === undefined && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && payOff === undefined && discardPaid === 0 && actualMilled === 0 && preludeDiscount === 0 && summonPreludeSetCost(state, pid, cardId, preludeTargets, summonOrigin) === undefined && !summonPreludeFillAllReduction(state, pid, cardId, preludeTargets, summonOrigin) && isOriginalSummonCost(state, pid, card, { fromHand: true, ...(faceDown ? { origin: "tegamotoFaceDown" as const } : fromTegamoto === true ? { origin: "tegamoto" as const } : {}), ...(useOptionalCost !== undefined ? { costOverride: useOptionalCost } : {}), exReductionSymbols })
    consumeSummonCostSetOnce(state, pid, card); consumeHandCostDelta(state, pid, cardId)
    // summonPrelude の手札破棄対象は handIndex で抜く前に cardId へ解決しておく
    const preludeDiscardCards = resolvePreludeDiscardCardIds(state, pid, cardId, preludeTargets, summonOrigin)
    // **召喚するカードを先に手札から抜く**：破棄の対象に自分自身が混ざらないようにする
    takeFromHand(state, pid, handIndex, tegamotoSource !== undefined ? { noReduceReason: "tempProxy" } : undefined)
    if (tegamotoSource !== undefined) {
        if (tegamotoSource.faceDown) player.tegamotoFaceDown.splice(tegamotoSource.index, 1)
        else player.tegamoto.splice(tegamotoSource.index, 1)
        tegamotoSource.taken = true
    }
    for (const id of extraIds) takeCardFromHand(state, pid, id)
    putSummonExtraCost(state, pid, card, extraIds)
    applySummonExtraExclude(state, pid, card, excludeIndices)
    if (discardPaid > 0) {
        for (const id of discardIds) {
            takeCardFromHand(state, pid, id)
        }
        putToTrash(state, pid, discardIds)
        const names = discardIds.map((id) => getCard(id).name).join("、")
        log(state, `${player.name}は召喚コストのうち${discardPaid}を、手札${discardPaid}枚（${names}）の破棄で支払った。`)
        // 破棄でコストを支払えるのは効果によるものなので、追加コストと同じく通知する（#2196）
        notifyCardsPutToTrashByEffect(state, pid, discardIds.map((cardId) => ({ cardId, from: "hand" as const })))
        // 「スピリットカード**1枚**の召喚に」＝実際に使った時点で貸与を使い切る
        consumeSummonHandDiscardPay(state, pid)
    }
    const bySokuAction = mode.kind === "soku"
    const flashSummonEffectId =
        mode.kind === "flashSummon" &&
        card.effects.some((e) => e.id === mode.effectId && e.kind === "flashSummonFromHand" && (e.then !== undefined || (e.payment === "normal" && "skipOracle" in e && e.skipOracle === true)))
            ? mode.effectId
            : undefined
    payVoidToll(state, pid, card, undefined)
    payHandCardUseTax(state, pid, summonUseFrom, card.type === "spirit" && mode.kind !== "normal" ? "spiritEffect" : "normal", Math.max(0, soulSokuBase + cost - discardPaid + maintain - (paySources ?? []).reduce((s, x) => s + x.count, 0)), paySources)
    // 破壊（payOff）は召喚コストの支払いより先（2026-11-08 ユーザー確認）。戻ったコアは支払い元に使えるので、
    // 破壊する個体を指していた支払い元はリザーブ払いに読み替える（リザーブ払いは不足分の残りとして払われる）
    if (payOff !== undefined) {
        payOffDestroy(state, pid, payOff)
        // 疲労させるだけ（エリダヌス・ドラゴン）ならコアは場に残るので、その個体からの支払いはそのまま払う。
        // 読み替えるとリザーブから引かれて負になっていた（2026-12-03 ユーザー指摘）
        if (payOff.payBy !== "exhaust") paySources = paySources?.filter((src) => src.instanceId !== payOff.targetInstanceId)
    }
    // kind:"summonPrelude"（N3：BS39-023-1・BS39-040-1）：破壊・疲労・破棄は支払いより先に解決する（2026-11-08 ユーザー確認）
    executeSummonPreludes(state, pid, cardId, preludeTargets, preludeDiscount, preludePreventedKeys, preludeDiscardCards, summonOrigin)
    // 【音速】（#2525）：指定された創界神ネクサスのコアをボイドに置いて召喚コストを支払う（混ぜ払い Q1027）
    if (grandwalkerPay !== undefined && grandwalkerPay.length > 0) {
        for (const entry of grandwalkerPay) {
            const gw = player.field.grandwalkers.find((g) => g.instanceId === entry.instanceId)
            if (gw !== undefined) takeCoresFromGrandwalker(state, pid, gw, entry.count, "void", pid, null, `${card.name}の召喚コスト`)
        }
    }
    // F5253-29（BS53-029）：自分のトラッシュの[ソウルコア]以外のコアを自分のスピリット/創界神ネクサスに置いて召喚コストを支払う（Q8346）
    if (trashCoreToFieldPay !== undefined && trashCoreToFieldPay.length > 0) {
        const trashGrant = activeSummonTrashCoreToFieldGrant(state, pid, cardId)
        if (trashGrant !== undefined) noteCoverage(trashGrant, "summonTrashCoreToFieldGrant")
        for (const entry of trashCoreToFieldPay) {
            const sp = player.field.spirits.find((s) => s.instanceId === entry.instanceId)
            if (sp !== undefined) {
                player.trashCores -= entry.count
                sp.cores += entry.count
                recordCorePlaced(state, sp, true)
                checkExhaustOnCoreChange(state, pid, sp) // 支払いなので「効果以外でコアを置いた」に当たる（BSC22-100）
                log(state, `${card.name}の召喚コスト：トラッシュのコア${entry.count}個を${getCard(sp.cardId).name}に置いた。（${sp.cores}個）`)
                continue
            }
            const gw = player.field.grandwalkers.find((g) => g.instanceId === entry.instanceId)
            if (gw !== undefined) {
                const added = addGrandwalkerCores(state, gw, entry.count, `${card.name}の召喚コスト`, null)
                player.trashCores -= added
            }
        }
    }
    // W49-5（BS49-025）：かわりに創界神ネクサスからコアをボイドに置いて召喚コストを支払う選択
    if (isFlashGwPay) {
        const gwPay = flashSummonGrandwalkerPaySources(state, pid, cardId, flashZone)
        const gw = gwPay?.sources.find((s) => s.instanceId === mode.grandwalkerPaySourceId)
        if (gwPay !== null && gw !== undefined) {
            takeCoresFromGrandwalker(state, pid, gw, gwPay.count, gwPay.to, pid, null, `${card.name}の召喚コスト`)
        }
    }
    // F54C-2（BS54-057・Q8536・Q8537）：条件に合う自分のスピリット1体を手札に戻す待機状態にしてからコストを支払い召喚する。
    // コアをすべて召喚先へ移して消滅しても、待機状態（waiting.to === "hand"）のまま手札に戻る（removal.ts depleteWhileReturning）
    if (mode.kind === "flashSummon" && mode.returnSpiritInstanceId !== undefined) {
        const retSp = player.field.spirits.find((s) => s.instanceId === mode.returnSpiritInstanceId)
        if (retSp !== undefined) markBounce(state, pid, retSp, "hand", card.name)
    }
    // C13A-8（CB13-031(A)）：条件に合う回復状態の自分のネクサス1つを疲労させることでコストを支払わずに召喚する
    if (mode.kind === "flashSummon" && mode.exhaustNexusInstanceId !== undefined) {
        const exNx = player.field.nexuses.find((n) => n.instanceId === mode.exhaustNexusInstanceId)
        if (exNx !== undefined) {
            exhaustNexus(state, pid, exNx, { kind: "cost", actorPid: pid, sourceType: card.type })
            log(state, `${player.name}は${card.name}の効果で${getCard(exNx.cardId).name}を疲労させた。`)
        }
    }
    const { placedFromField, millFallbackSoulMaintain, soulTrashed } = executeSummonCorePay(
        state, pid, payPlan, cost, isSoulSoku || isSoulCoreToTrash, soulSokuBase, soulSokuFromReserve, paySources, paySoulCoreFromReserve,
    )
    // ⚠️ 維持コアをリザーブから引くのは**場に出す時点**（placeSummonedSpirit）。
    // 手順が「コストを支払う → 転召 → 維持コアを置く → 召喚完了」なのでここでは引かない

    // フラッシュでの手札からの召喚：【神速】は "soku"、【ソウル神速】は "soulSoku"（Q16766：【神速】として扱わない）、【武力介入】は "buryokuKainyu"、【トップガン】は "topGun"
    const flashEntry = mode.kind === "flashSummon" ? card.effects.find((e) => e.id === mode.effectId) : undefined
    const flashKeyword = flashEntry?.kind === "flashSummonFromHand" ? flashEntry.keyword : undefined
    const summonedBy = isSoulSoku ? "soulSoku" : isSoku ? "soku" : flashKeyword === "buryokuKainyu" ? "buryokuKainyu" : flashKeyword === "topGun" ? "topGun" : altSummonNexusInstanceIds !== undefined || sokuFreeChoice === true || isFlashFreeSummon(state, pid, cardId, flashZone) ? "freeEffect" : "summon"
    payConditionExhaust()
    const inst = createSummoned(state, pid, cardId, maintain, fromTegamoto ? "tegamoto" : "hand", summonedBy, exhaustChoice !== null ? true : undefined, summonedBy === "summon" ? undefined : pid)
    const flashNote = isSoulSoku ? "【ソウル神速】で" : isSoku ? "【神速】で" : flashKeyword === "topGun" ? "【トップガン】で" : ""
    const soulWaiverNote = placeSoulCoreFromReserve === true && maintain === 1 && card.levels.some((l) => l.soulCoreRequired === true) ? "《真界放》で" : ""
    const levelNote = level !== undefined && level > 1 ? `Lv${level}で` : soulWaiverNote
    const braveNote =
        braveTargetInstanceId === undefined
            ? ""
            : `${getCard(allBraveHosts(player).find((sp) => sp.instanceId === braveTargetInstanceId)?.cardId ?? cardId).name}に合体させて`
    const altSummonNote = altSummonNexusInstanceIds !== undefined ? "、ネクサスをデッキの下に戻すことでコストを支払わずに" : ""
    const costNote = isSoulSoku ? `ソウルコア1${cost > 0 ? `+${cost}` : ""}` : String(cost)
    const logText = `${player.name}は${flashNote}${braveNote}${altSummonNote}${card.name}を${levelNote}召喚した。（コスト${costNote}）`
    const { placeSoulOnSummon, reserveDelta } = decideSummonSoulMaintain(
        state, pid, card, payPlan, placedFromField, millFallbackSoulMaintain, isSoulSoku, paySources, placeSoulCoreFromReserve, paySoulCoreFromReserve,
    )

    // 【転召】は「コストを支払う → 転召 → 維持コアを置く → 召喚完了」の順（docs/design/RESUME_STACK.md §6。2026-08-13 ユーザー確認）。
    // この時点でスピリットはまだ場に出ておらず、summoningInstanceId が立っている間は『転召したとき』の誘発が保留され、場に出た時点で発火する。
    // 召喚時効果は場に出た後（2026-08-13 修正）
    state.summoningInstanceId = inst.instanceId
    // 【神速】による召喚か（fieldEvent.sokuSummonOnly）。【ソウル神速】（Q16766）・flashSummonFromHand（Q6291・Q16829）は【神速】扱いしない
    if (isSoku) {
        state.summoningBySoku = true
    } else if (mode.kind === "flashSummon") {
        // 「同じカード名のこの効果をターンに1回」＝手札からのフラッシュ召喚の許可を使った時点で枠を取る
        const flashEntry = activeFlashSummonFromHand(state, pid, cardId, flashZone)
        if (flashEntry?.onceScope === "name") markOnceNameUsed(state, pid, cardId, flashEntry.id)
    } else if (mode.kind === "mainStepSelfSummon" && mainSelfEntry !== null) {
        noteCoverage(mainSelfEntry, "mainStepSelfSummon")
        if (mainSelfEntry.oncePerTurn) markOnceNameUsed(state, pid, cardId, mainSelfEntry.id)
    }
    state.summoningFromHand = true // 通常召喚は手札から（fieldEvent.fromHandOnly）
    state.summoningPaid = true
    if (cost === 0 && !isSoulSoku && grandwalkerPayTotal(grandwalkerPay) === 0 && trashCoreToFieldPayTotal(trashCoreToFieldPay) === 0) state.summoningPaidZero = true // 0コスト／軽減0の通常召喚も「1コストも支払わず」（S10・Q8093）
    if (!state.winner) resolveTensho(state, pid, inst, false, true)
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            {
                kind: "placeSummon", pid, inst, reserveDelta, logText, cardName: card.name,
                ...(placeSoulOnSummon ? { placeSoul: true } : {}),
                ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
                ...(soulTrashed ? { soulCoreTrashed: true as const } : {}),
                ...(bySokuAction ? { bySokuAction: true as const } : {}),
                ...(flashSummonEffectId !== undefined ? { flashSummonEffectId } : {}), ...(paidOriginalCost ? { paidOriginalCost: true as const } : {}),
                ...(braveTargetInstanceId !== undefined ? { braveTargetInstanceId } : {}),
                ...(exhaust !== undefined ? { exhaust } : {}),
            },
        ])
        return null
    }
    placeSummonedSpirit(state, pid, inst, reserveDelta, logText, card.name, braveTargetInstanceId, placeSoulOnSummon, paidWithSoulCore, bySokuAction, soulTrashed, flashSummonEffectId, paidOriginalCost, exhaust)
    if (mode.kind === "flashSummon" && mode.returnSpiritInstanceId !== undefined && !state.pendingChoice) flushBounces(state)
    passFlashPriority(state, pid)
    if (state.winner) state.battle = null
    return null
}

export type ResshinsokuInfo = { handIndex: number; cardId: string; remaining: number }

// 【烈神速】：トラッシュのコアをすべて自分のフィールド/リザーブに好きに置いてから、
// 通常の召喚と同じ手順で手札から召喚する（Q19299。2026-12-05 ユーザー確定）。
// 置き先に召喚するカード自身は含まない。置き先は1個ずつ選ばせる（INTERRUPTION_POINTS.md パターンA）
export function doResshinsokuSummon(state: GameState, pid: PlayerId, handIndex: number): string | null {
    const error = validateResshinsokuSummon(state, pid, handIndex)
    if (error) return error
    const resshinsokuCard = getCard(state.players[pid].hand[handIndex]!)
    payHandCardUseTax(state, pid, FROM_HAND, resshinsokuCard.type === "spirit" ? "spiritEffect" : "normal")
    const player = state.players[pid]
    const cardId = player.hand[handIndex]!
    // 案B-inside: trashCoresには[ソウルコア]が含まれる。トラッシュを空にするときは
    // [ソウルコア]をリザーブへ退避させる（ボイドと同じく配分の対象にしない。2026-10-06 簡易化）
    const soulBlocked = soulCoreInTrash(player) && soulCoreFromTrashBlocked(state, pid, "reserve")
    if (soulCoreInTrash(player) && !soulBlocked) moveSoulCore(player, { zone: "reserve" })
    const total = soulBlocked ? normalTrashOf(player) : player.trashCores
    player.trashCores -= total
    const info: ResshinsokuInfo = { handIndex, cardId, remaining: total }
    // 非対話（AI・自動応答）は全部リザーブに置く（2026-12-05 ユーザー確定）
    if (!state.interactiveTargets) {
        player.reserve += total
        info.remaining = 0
        return finishResshinsokuSummon(state, pid, info)
    }
    requestResshinsokuDestination(state, pid, info)
    return null
}

// コアの置き先を1個ぶん聞く。召喚するカード自身は置き先に含まない（Q19299）
function requestResshinsokuDestination(state: GameState, pid: PlayerId, info: ResshinsokuInfo): void {
    if (info.remaining <= 0) {
        finishResshinsokuSummon(state, pid, info)
        return
    }
    const player = state.players[pid]
    const targets = [...battlers(player), ...player.field.nexuses]
    const destinations: string[] = ["reserve", ...targets.map((t) => t.instanceId)]
    const options: string[] = [
        "リザーブに置く",
        ...targets.map((t) => `${getCard(t.cardId).name}（Lv${String(currentLevel(t).level)}）に置く`),
    ]
    if (info.remaining > 1) {
        destinations.push("reserve_all")
        options.push("残り全部をリザーブに置く")
    }
    suspend(state, {
        pid,
        kind: "option",
        prompt: `【烈神速】：トラッシュのコア${String(info.remaining)}個を置く場所を決めてください`,
        candidates: [],
        options,
        optional: false,
        action: { type: "noop" },
        selfInstanceId: null,
        distributeCores: {
            remaining: info.remaining,
            destinations,
            handIndex: info.handIndex,
            cardId: info.cardId,
        },
    })
}

// 置き先ごとの数をまとめて受け取る（配分画面。#740）。合計が残り全部のときだけ受け付ける
export function applyResshinsokuAllocation(
    state: GameState,
    pid: PlayerId,
    info: ResshinsokuInfo & { destinations: string[] },
    allocation: Record<string, number>,
): string | null {
    const player = state.players[pid]
    let total = 0
    for (const [dest, n] of Object.entries(allocation)) {
        if (!Number.isInteger(n) || n < 0) return "置く数が正しくありません"
        if (!info.destinations.includes(dest) || dest.endsWith("_all")) return "置けない場所です"
        total += n
    }
    if (total !== info.remaining) return `コア${String(info.remaining)}個をすべて置いてください`
    state.pendingChoice = null
    for (const [dest, n] of Object.entries(allocation)) {
        if (n === 0) continue
        const target = dest === "reserve" ? undefined : findBattler(player, dest) ?? findNexus(player, dest)
        if (target) target.cores += n
        else player.reserve += n
    }
    log(state, `${player.name}はトラッシュのコア${String(info.remaining)}個を置いた。`)
    requestResshinsokuDestination(state, pid, { handIndex: info.handIndex, cardId: info.cardId, remaining: 0 })
    return null
}

export function applyResshinsokuDestination(
    state: GameState,
    pid: PlayerId,
    info: ResshinsokuInfo,
    destination: string,
): void {
    const player = state.players[pid]
    if (destination === "reserve_all") {
        player.reserve += info.remaining
        log(state, `${player.name}はトラッシュのコア${String(info.remaining)}個をリザーブに置いた。`)
        requestResshinsokuDestination(state, pid, { ...info, remaining: 0 })
        return
    }
    if (destination === "reserve") {
        player.reserve += 1
        requestResshinsokuDestination(state, pid, { ...info, remaining: info.remaining - 1 })
        return
    }
    const target = findBattler(player, destination) ?? findNexus(player, destination)
    if (target) {
        target.cores += 1
        requestResshinsokuDestination(state, pid, { ...info, remaining: info.remaining - 1 })
        return
    }
    // 対象が選択中に場からいなくなっていた場合の安全網：残りをリザーブへ
    player.reserve += info.remaining
    requestResshinsokuDestination(state, pid, { ...info, remaining: 0 })
}

// コアの配置がすべて終わったところで、通常の無償召喚と同じ手順で手札から召喚する（Q19299）。
// 置くコアはリザーブとフィールドから通常どおり選ぶ。余分（転召の祭壇など）は
// 配置の後に、配置したコアも含めたリザーブとフィールドから払う（2026-10-15 ユーザー確認）。
// 払えるかは配置の前に validate 済み（配置は場の外のコアを減らさない）。
// ponytail: トラッシュのコアを配置してはじめて払える場合も validate で弾く。要るなら配置の選択肢に「場の外に残す数」の下限を足す
export function finishResshinsokuSummon(state: GameState, pid: PlayerId, info: ResshinsokuInfo): string | null {
    const player = state.players[pid]
    const at = player.hand[info.handIndex] === info.cardId ? info.handIndex : player.hand.lastIndexOf(info.cardId)
    if (at === -1) return null
    noteKeyword(getCard(info.cardId).effects, "resshinsoku")
    summonFreeFromHandIndex(state, pid, "【烈神速】", at, undefined, { effectSourceColors: getCard(info.cardId).colors })
    // 通常の召喚と同じく、召喚が終わったらフラッシュの優先権を相手へ渡す
    passFlashPriority(state, pid)
    if (state.winner) state.battle = null
    return null
}

// 無償化の確認の選択肢。**この並び順に doResolveChoice が依存する**（0=無償で使う / 1=コストを払って使う）
export const MAGIC_FREE_OPTIONS = ["コストを支払わずに使用する", "コストを支払って使用する"]

// count が「対象の体数」を表すアクション。ここに挙げたものだけを「複数体が対象なのに1体しか渡されていない」の判定にかける。
// ホワイトリストなのは、同じ count でもコアの個数（coreCharge）や「何体分として数えるか」（timedEffect の countAs）が混ざっており、
// 体数と読み違えると正しく渡された対象まで捨ててしまうため
export const COUNT_IS_BODIES = new Set(["destroy", "exhaust", "return"])

// メインステップの1:1交換（docs/design/SOULCORE.md §1.4）: [ソウルコア]1個と通常コア1個を同時に交換する。
// 「同時に移動している」ため消滅判定は挟まない。コア増加の誘発（夢魔の寝所）は両方の個体に発火
function doSwapSoulCore(
    state: GameState,
    pid: PlayerId,
    fromInstanceId: string,
    toInstanceId: string,
): string | null {
    const error = validateSwapSoulCore(state, pid, fromInstanceId, toInstanceId)
    if (error) return error
    const player = state.players[pid]
    const from = findBattler(player, fromInstanceId) ?? findNexus(player, fromInstanceId)
    const to = findBattler(player, toInstanceId) ?? findNexus(player, toInstanceId)
    if (!from || !to) return "自分のスピリット/アルティメット/ネクサスが見つかりません"
    to.cores -= 1
    from.cores += 1
    moveSoulCore(player, { zone: "instance", instanceId: toInstanceId }, from)
    log(
        state,
        `${player.name}は${getCard(from.cardId).name}の[ソウルコア]と${getCard(to.cardId).name}の通常コア1個を交換した。`,
    )
    recordCorePlaced(state, from, false)
    recordCorePlaced(state, to, false)
    checkExhaustOnCoreChange(state, pid, from)
    checkExhaustOnCoreChange(state, pid, to)
    fireSoulCorePlaced(state, pid, { zone: "instance", instanceId: to.instanceId }, { by: "manual" })
    return null
}

function doMoveCore(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    direction: "add" | "remove",
    confirmDeplete?: true,
    soulCore?: boolean, // [ソウルコア]を動かす
): string | null {
    const error = validateMoveCore(state, pid, instanceId, direction, confirmDeplete, soulCore)
    if (error) return error

    const player = state.players[pid]
    const spirit = findBattler(player, instanceId)
    const inst = spirit ?? findNexus(player, instanceId)
    if (!inst) return "対象のカードが見つかりません"

    if (soulCore) {
        // [ソウルコア]の移動: moveSoulCore がポインタと数値（cores/reserve）の両方を動かす
        if (direction === "add") {
            moveSoulCore(player, { zone: "instance", instanceId })
            log(state, `${player.name}はリザーブの[ソウルコア]を${getCard(inst.cardId).name}に置いた。`)
            // ソウルコアでも「コアを増やした」誘発は発火する（コアとして置かれたため）
            if (spirit) {
                recordCorePlaced(state, spirit, false)
                checkExhaustOnCoreChange(state, pid, spirit)
            }
            fireSoulCorePlaced(state, pid, { zone: "instance", instanceId: inst.instanceId }, { by: "manual" })
        } else {
            moveSoulCore(player, { zone: "reserve" })
            log(state, `${player.name}は${getCard(inst.cardId).name}の[ソウルコア]をリザーブへ戻した。`)
            if (spirit && wouldDepleteOf(player, spirit)) {
                log(
                    state,
                    `${player.name}は${getCard(spirit.cardId).name}の[ソウルコア]を取り除いた。維持コアを下回ったため消滅した。`,
                )
                destroySpirit(state, pid, spirit.instanceId, "deplete", { ownerAction: true })
            } else if (!spirit) {
                checkNexusDeplete(state, pid, inst, pid)
            }
        }
        return null
    }

    if (direction === "add") {
        player.reserve -= 1
        inst.cores += 1
        // コアを増やしたスピリットが疲労する効果はネクサスへのコア追加では発火させない
        if (spirit) {
            recordCorePlaced(state, spirit, false)
            checkExhaustOnCoreChange(state, pid, spirit)
        }
    } else {
        inst.cores -= 1
        player.reserve += 1
        if (spirit) afterManualCoreRemoval(state, pid, spirit, `${player.name}は${getCard(spirit.cardId).name}のコアを取り除いた。維持コアを下回ったため消滅した。`)
        else checkNexusDeplete(state, pid, inst, pid)
    }
    return null
}

// 操作（効果でない）でスピリットからコアを取り除いたあとの後始末。手動のコア移動と【覚醒】の移動元が通る（#437 R11A-1：覚醒だけ疲労の判定が抜けていた）。
// 維持コア（Lv1）を下回ったら消滅させ、疲労の誘発より先に処理する（場を離れたスピリットが「コアを取り除かれて疲労した」ことにならないように）。
// 残っていれば「コアを置く、または取り除くと疲労する」を見る（onRemove を持たない効果はここでは反応しない）
function afterManualCoreRemoval(state: GameState, pid: PlayerId, spirit: CardInstance, depleteLog: string, byAwaken = false): void {
    if (wouldDepleteOf(state.players[pid], spirit)) {
        log(state, depleteLog)
        destroySpirit(state, pid, spirit.instanceId, "deplete", { ownerAction: true, ...(byAwaken ? { byAwaken: true as const } : {}) })
        return
    }
    checkExhaustOnCoreChange(state, pid, spirit, { viaEffect: false, isRemoval: true })
}

// 【超覚醒】：この効果でコアを置いたとき、そのスピリットは回復する。【覚醒】との違いはここだけなので、コアを移した直後に1回だけ呼ぶ
function refreshOnSuperAwaken(state: GameState, pid: PlayerId, target: CardInstance): void {
    if (!target.isRested) return
    if (!hasSuperAwaken(state, pid, target)) return
    if (!refreshSpirit(state, pid, target, "spirit")) return
    noteHeldKeyword(state, pid, target, "superAwaken")
    log(state, `【超覚醒】${getCard(target.cardId).name}は回復した。`)
}

function doAwaken(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    fromInstanceId: string,
    count: number,
    includeSoulCore?: boolean,
): string | null {
    const error = validateAwaken(state, pid, instanceId, fromInstanceId, count, includeSoulCore)
    if (error) return error

    const player = state.players[pid]
    const target = findSpirit(player, instanceId)
    if (!target) return "対象のスピリットが見つかりません"

    const noteAwaken = () => {
        noteHeldKeyword(state, pid, target, "awaken")
    }
    // リザーブからの【覚醒】（書き換えられた場合）。移動元スピリットの消滅判定は不要
    if (fromInstanceId === AWAKEN_FROM_RESERVE) {
        noteAwaken()
        // 【覚醒】ではソウルコアも動かせる（SOULCORE.md §1）。指定があれば従い、省略時は通常コア優先
        const soulMoves = includeSoulCore !== undefined ? includeSoulCore : (soulCoreInReserve(player) && count > normalReserveOf(player))
        // moveSoulCore がリザーブ・対象の数値も1個ぶん動かすので、残りの通常コアだけを移す
        if (soulMoves) moveSoulCore(player, { zone: "instance", instanceId: target.instanceId })
        player.reserve -= count - (soulMoves ? 1 : 0)
        target.cores += count - (soulMoves ? 1 : 0)
        checkExhaustOnCoreChange(state, pid, target)
        log(
            state,
            `【覚醒】${player.name}はリザーブから${getCard(target.cardId).name}へコア${count}個を移した。`,
        )
        refreshOnSuperAwaken(state, pid, target)
        if (soulMoves) fireSoulCorePlaced(state, pid, { zone: "instance", instanceId: target.instanceId }, { by: "awaken" })
        passFlashPriority(state, pid)
        return null
    }

    const from = findSpirit(player, fromInstanceId)
    if (!from) return "対象のスピリットが見つかりません"

    noteAwaken()
    const normalCap = coreRemovalCapacity(state, { ownerPid: pid, target: from, amount: count, cause: "effect", actorPid: pid }).normal
    const soulMoves = includeSoulCore !== undefined ? includeSoulCore : (soulCoreOnInstance(player, from.instanceId) && count > normalCap)
    // moveSoulCore が移動元・対象の数値と写しも動かすので、残りの通常コアだけを移す
    if (soulMoves) moveSoulCore(player, { zone: "instance", instanceId: target.instanceId }, from)
    from.cores -= count - (soulMoves ? 1 : 0)
    target.cores += count - (soulMoves ? 1 : 0)
    checkExhaustOnCoreChange(state, pid, target)
    log(
        state,
        `【覚醒】${player.name}は${getCard(from.cardId).name}から${getCard(target.cardId).name}へコア${count}個を移した。`,
    )
    refreshOnSuperAwaken(state, pid, target)
    afterManualCoreRemoval(state, pid, from, `${getCard(from.cardId).name}は維持コアを下回ったため消滅した。`, true)
    if (soulMoves) fireSoulCorePlaced(state, pid, { zone: "instance", instanceId: target.instanceId }, { by: "awaken" })
    passFlashPriority(state, pid)
    return null
}

export function doAttack(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    targetSpiritInstanceId?: string,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
    allowRested = false,
    pickedHandIndices: number[] = [],
    attackOwnSideSourceName?: string,
    coAttackerInstanceIds?: string[],
): string | null {
    const attackOwnSide = attackOwnSideSourceName !== undefined
    const error = validateAttack(state, pid, instanceId, targetSpiritInstanceId, paySources, paySoulCoreFromReserve, false, allowRested, attackOwnSide, coAttackerInstanceIds)
    if (error) return error

    const player = state.players[pid]
    const inst = findCombatant(player, instanceId)
    if (!inst) return "対象のスピリットが見つかりません"
    const coInsts = (coAttackerInstanceIds ?? [])
        .map((id) => findCombatant(player, id))
        .filter((s): s is CardInstance => s !== undefined)
    // F31-9：手札破棄が要るアタックは、宣言成立（疲労・バトル作成）の前に破棄する。
    // 対話時に選ぶ余地があれば選択待ちを立て、答えを持ってここへ入り直す
    if (
        askAttackDiscardIfNeeded(
            state,
            pid,
            inst,
            { mode: "attack", targetSpiritInstanceId, paySources, paySoulCoreFromReserve, allowRested, coAttackerInstanceIds },
            pickedHandIndices,
            coInsts,
        )
    )
        return null
    applyAttackDiscardToll(state, pid, inst, pickedHandIndices, coInsts)
    const card = getCard(inst.cardId)

    const wasRested = inst.isRested
    const usedTsuigeki = wasRested && !allowRested && !attackOwnSide && canTsuigekiAttack(state, pid, inst)
    const directNoExhaust = targetSpiritInstanceId !== undefined && directAttackFilter(state, pid, inst)?.noExhaust === true
    let exhaustedByAttack = false
    if (usedTsuigeki) {
        // 「重疲労させることでアタックできる」は支払いと同じ。「アタックしても疲労しない」効果があっても重疲労する
        inst.heavyRested = true
        noteHeldKeyword(state, pid, inst, spiritHasKeyword(state, pid, inst, "daitsuigeki") ? "daitsuigeki" : "tsuigeki")
        exhaustedByAttack = true
    } else if (!directNoExhaust) {
        const noEx = noExhaustOnAttackSource(state, pid, inst)
        if (noEx === null) {
            inst.isRested = true
            exhaustedByAttack = !wasRested
        } else if (noEx !== "always") {
            const src = findInstanceAnywhere(state, noEx.sourceInstanceId)
            if (src) (src.triggeredUsedTurn ??= {})[noEx.effectId] = state.turn
        }
    }
    const coExhaustedIds: string[] = []
    for (const coInst of coInsts) {
        const coWasRested = coInst.isRested
        const coNoEx = noExhaustOnAttackSource(state, pid, coInst)
        if (coNoEx === null) {
            coInst.isRested = true
        } else if (coNoEx !== "always") {
            const src = findInstanceAnywhere(state, coNoEx.sourceInstanceId)
            if (src) (src.triggeredUsedTurn ??= {})[coNoEx.effectId] = state.turn
        }
        if (!coWasRested && coInst.isRested) coExhaustedIds.push(coInst.instanceId)
    }
    // 「このステップの最初に」の義務は、最初のアタック宣言で（誰が宣言しても）消える（2026-10-08 ユーザー確認）
    if (!attackOwnSide) state.timedEffects = state.timedEffects.filter((r) => r.until !== "firstAttack")
    // 『自分の合体スピリットの次にアタックしたとき』用に、直前のアタック宣言を1つだけ覚える。
    // prev = 1つ前のアタッカーが合体スピリットだったときその持ち主／それ以外は undefined。
    // state.battle を作る前に必ずスライドさせる（読まれるのは「1つ前」なので順序が重要）
    if (state.lastAttackerCombinedPid !== undefined) {
        state.prevAttackerCombinedPid = state.lastAttackerCombinedPid
    } else {
        delete state.prevAttackerCombinedPid
    }
    if (instIsCombined(inst)) {
        state.lastAttackerCombinedPid = pid
    } else {
        delete state.lastAttackerCombinedPid
    }
    // 指定アタックは blockerInstanceId を指定スピリットにセットする（「blockerInstanceId あり＝ブロック済み」の既存ロジックで takeLife も他のブロックも拒否される。onBlock は発火させない）。
    // ただしアタック宣言の時点ではブロックを確定させない（2026-09-06 ユーザー確認）。
    // 確定はアタック時効果と【バースト】をすべて解決した後＝フラッシュ①を閉じる doPass の時点で、
    // そこまでに指定先が場を離れたり耐性を得たりしたら通常のアタックに戻る
    // mustBeAttackTarget の mandatoryAttack（BS31-048-3）による指定アタックだけ、無効化判定（Q5309）の印を付ける
    const mustTarget = targetSpiritInstanceId !== undefined
        ? mandatoryAttackTargets(state, pid, inst).find((t) => t.instanceId === targetSpiritInstanceId)
        : undefined
    const preventedFor: PlayerId[] = []
    for (const r of timedPlayerRules(state, pid)) {
        if (r.type !== "attackStepEndPrevented") continue
        if (r.attackerFilter !== undefined && !matchesTarget(state, pid, inst, r.attackerFilter)) continue
        const targetPid = r.byEffectOf === "opponent" ? opponentOf(pid) : pid
        if (!preventedFor.includes(targetPid)) preventedFor.push(targetPid)
    }
    const directedByEffectIds = targetSpiritInstanceId !== undefined ? directedAttackEffectIds(state, pid, inst, findBattler(state.players[opponentOf(pid)], targetSpiritInstanceId)) : []
    state.battle = {
        attackerInstanceId: instanceId,
        ...(coInsts.length > 0 ? { coAttackerInstanceIds: coInsts.map((c) => c.instanceId), coAttack: true as const } : {}),
        ...(attackOwnSide ? { attackerPid: pid, defenderPid: pid, attackOwnSide: { sourceName: attackOwnSideSourceName } } : {}),
        blockerInstanceId: null,
        directed: targetSpiritInstanceId !== undefined,
        ...(targetSpiritInstanceId !== undefined ? { directedTargetInstanceId: targetSpiritInstanceId, directedSeq: ++state.eventSeq } : {}),
        ...(directedByEffectIds.length > 0 ? { directedByEffectIds } : {}),
        ...(mustTarget ? { directedMustTarget: { ...(mustTarget.maxBp !== undefined ? { maxBp: mustTarget.maxBp } : {}) } } : {}),
        ...(preventedFor.length > 0 ? { attackStepEndPreventedFor: preventedFor } : {}),
    }
    // アタッカーが場を離れてバトルが終わるときの＞７（【光芒】）で読むために実体参照を控える
    state.battleAttackerRef = inst
    if (coInsts.length > 0) state.battleCoAttackerRefs = [...coInsts]
    // 「アタックしている間は無色」（colorlessGrant）はアタック宣言の時点から立つ。アタック時の誘発を集める前に組み直す
    refreshLevelAsOverrides(state)
    // コスト以下のアタックはリザーブのコア1個をトラッシュに置くことが要る。validateAttack で払えることは確認済みなので自動で払う（非対話・AIも同じ経路）
    const toll = attackTollTotal(state, pid, inst, coInsts) - attackPayTollCount(state, pid, inst, coInsts)
    if (toll > 0 && player.reserve >= toll) {
        payCoresToTrash(player, toll)
        log(state, `${player.name}はアタックのためリザーブのコア${toll}個をトラッシュに置いた。`)
    }
    for (const atk of [inst, ...coInsts]) {
        const atkName = getCard(atk.cardId).name
        const selfToll = attackSelfCoreTollCheck(state, pid, atk)
        if (selfToll.count > 0) {
            payCost(state, pid, selfToll.count, [{ instanceId: atk.instanceId, count: selfToll.count }], 0)
            log(state, `${player.name}はアタックのため${atkName}のコア${String(selfToll.count)}個をトラッシュに置いた。`)
        }
        if (selfToll.voidCount > 0) {
            atk.cores -= selfToll.voidCount
            log(state, `${player.name}はアタックのため${atkName}のコア${String(selfToll.voidCount)}個をボイドに置いた。`)
        }
        paySelfCoreToVoidToll(state, pid, atk, "アタック")
    }
    // attackPayToll は、フィールドのコアも含めて払える（2026-10-11 ユーザー確認）
    const payToll = attackPayTollCount(state, pid, inst, coInsts)
    if (payToll > 0) {
        payCost(state, pid, payToll, paySources, 0, paySoulCoreFromReserve)
        log(state, `${player.name}はアタックのため${String(payToll)}コストを支払った。`)
    }
    openFlashTiming(state)
    const allNames = [card.name, ...coInsts.map((c) => getCard(c.cardId).name)].join("と")
    if (targetSpiritInstanceId !== undefined) {
        const target = findBattler(state.players[opponentOf(pid)], targetSpiritInstanceId)
        const targetName = target ? getCard(target.cardId).name : "スピリット"
        log(state, coInsts.length > 0
            ? `${player.name}の${allNames}が同時にアタックし、${card.name}が${targetName}を指定した！`
            : `${player.name}の${card.name}は${targetName}を指定してアタックした！`)
    } else if (coInsts.length > 0) {
        log(state, `${player.name}の${allNames}が同時にアタックした！`)
    } else {
        log(state, attackOwnSide ? `${player.name}の${card.name}が${player.name}自身にアタックした！` : `${player.name}の${card.name}がアタックした！`)
    }

    // F5558-15（Q17280）：アタック宣言の指定に対する【天魔・影武者】の入口（【影武者】は聞かない）
    if (targetSpiritInstanceId !== undefined && state.interactiveTargets && !attackOwnSide) {
        const opp = opponentOf(pid)
        const tenma = tenmaKagemushaHandCandidates(state, opp, card.type, [targetSpiritInstanceId], [])
        if (tenma.length > 0) {
            const attackCtx = {
                state,
                owner: pid,
                opp,
                self: inst,
                sourceName: card.name,
                sourceCardId: card.cardId,
                srcType: card.type,
                srcColors: instColors(inst),
                srcInstanceId: inst.instanceId,
            } as unknown as import("./actions/types").ActionCtx
            askRedirectOrKagemusha(
                attackCtx,
                {
                    type: "attackDeclareRedirectInternal",
                    attackerInstanceId: inst.instanceId,
                    coAttackerIds: coInsts.map((c) => c.instanceId),
                    targetSpiritInstanceId,
                    exhaustedByAttack,
                    coExhaustedIds,
                },
                [targetSpiritInstanceId],
                [],
                tenma,
                [],
                true,
            )
            return null
        }
    }

    finishAttackDeclaration(state, pid, inst, coInsts, targetSpiritInstanceId, exhaustedByAttack, coExhaustedIds)
    return null
}

export function doBlock(state: GameState, pid: PlayerId, instanceId: string, paySources?: PaySource[], paySoulCoreFromReserve?: boolean, targetAttackerInstanceId?: string): string | null {
    const error = validateBlock(state, pid, instanceId, paySources, paySoulCoreFromReserve, false, targetAttackerInstanceId)
    if (error) return error
    if (!state.battle) return "バトルが発生していません"
    // 2体同時アタックで2体目がブロック先に選ばれたら、ブロックされた方を attackerInstanceId に入れ替える（BS49-X08）
    if (targetAttackerInstanceId !== undefined) promoteToAttacker(state.battle, targetAttackerInstanceId)
    const { attackerPid } = battleSides(state)
    const payNeed = blockPayCost(state, attackerPid, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))
    // blockCost fieldCoreToTrash（BS25-015）：ブロックの追加コストとしてフィールドのコアをトラッシュに置く。
    // validateBlock で paySources がその分を賄っていることを確認済み。コア0になった個体の消滅は payCost が担う。
    // 効果でブロックを強制された宣言（forcedBlockerInstanceId）では払わせない（reserveCoreToTrash と同じ）
    const fieldToll = state.battle.forcedBlockerInstanceId === instanceId ? 0 : blockFieldCoreTollCount(state, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))
    // blockPayCost と fieldCoreToTrash が同時にあるときも支払いは1回（paySources を二重に引かない。#1715）
    if (payNeed + fieldToll > 0) {
        payCost(state, pid, payNeed + fieldToll, paySources, 0, paySoulCoreFromReserve)
        if (payNeed > 0) log(state, `${state.players[pid].name}はブロックのため${String(payNeed)}コストを支払った。`)
        if (fieldToll > 0) log(state, `${state.players[pid].name}はブロックのためフィールドのコア${String(fieldToll)}個をトラッシュに置いた。`)
    }

    // 制約 blockExhaustSpirit：ブロックするスピリット以外の回復状態のスピリット1体を疲労させる（validateBlock 確認済み）。対話時は候補が2体以上ならブロックする側が選び、非対話は先頭
    const exhaustAttacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
    if (blockExhaustSpiritRequired(state, attackerPid, exhaustAttacker)) {
        const candidates = blockExhaustSpiritCandidates(state, pid, instanceId, attackerPid, exhaustAttacker)
        if (state.interactiveTargets && candidates.length > 1) {
            state.pendingChoice = {
                pid,
                kind: "target",
                prompt: "ブロックのコストとして疲労させるスピリットを選んでください",
                candidates: candidates.map((sp) => sp.instanceId),
                optional: false,
                action: { type: "noop" },
                selfInstanceId: instanceId,
                blockExhaustPick: { blockerPid: pid, blockerInstanceId: instanceId },
            }
            return null
        }
        exhaustBlockToll(state, pid, candidates[0]!)
    }
    return payBlockHeavyExhaustTolls(state, pid, instanceId, 0, () =>
        payBlockSpiritCoreTolls(state, pid, instanceId, 0, () =>
            payBlockSpiritCoreMoveTolls(state, pid, instanceId, 0, () => payBlockDestroyTolls(state, pid, instanceId, 0)),
        ),
    )
}

// blockCost destroyOwnSpirit：ブロックするスピリット以外の自分のスピリットを、発生源ごとに1体ずつ選んで破壊する（from 番目から）。
// 払い終えたらブロック宣言の続きへ。対話時は候補が2体以上ならブロックする側が選び、選択からは次の番号で戻ってくる（#700）
export function payBlockDestroyTolls(state: GameState, pid: PlayerId, blockerInstanceId: string, from: number): string | null {
    if (!state.battle) return "バトルが発生していません"
    const { attackerPid } = battleSides(state)
    const tolls = blockDestroyTolls(state, findCombatant(state.players[attackerPid], state.battle.attackerInstanceId))
    for (let i = from; i < tolls.length; i++) {
        const rec = tolls[i]!
        const candidates = blockDestroyCandidates(state, pid, blockerInstanceId, rec)
        if (candidates.length === 0) break
        if (state.interactiveTargets && candidates.length > 1) {
            // includeUltimates のときはアルティメットも候補に入るので、文言を「スピリット/アルティメット」にする（X05-2）
            const targetWord = blockDestroyCostOf(rec)?.includeUltimates === true ? "スピリット/アルティメット" : "スピリット"
            suspend(state, {
                pid,
                kind: "target",
                prompt: tolls.length > 1 ? `ブロックのコストとして破壊する${targetWord}を選んでください（${String(i + 1)}/${String(tolls.length)}体目）` : `ブロックのコストとして破壊する${targetWord}を選んでください`,
                candidates: candidates.map((sp) => sp.instanceId),
                optional: false,
                action: { type: "noop" },
                selfInstanceId: blockerInstanceId,
                blockExhaustPick: { blockerPid: pid, blockerInstanceId, destroyTollIndex: i },
            })
            return null
        }
        destroyBlockToll(state, pid, candidates[0]!, rec)
    }
    return continueBlockDeclaration(state, pid, blockerInstanceId)
}

// 破壊はアタッカー側の効果（相手によって破壊された扱い。Q4429 で破壊時効果も発揮する）。帰属は rec（その破壊を求めた記録）の発生源
export function destroyBlockToll(state: GameState, pid: PlayerId, sp: CardInstance, rec: BlockDestroyToll): void {
    const { attackerPid } = battleSides(state)
    log(state, `${state.players[pid].name}はブロックのため${getCard(sp.cardId).name}を破壊した。`)
    destroySpirit(state, pid, sp.instanceId, "destroy", {
        sourcePid: attackerPid,
        ...(rec.sourceType !== undefined ? { sourceType: rec.sourceType } : {}),
        ...(rec.sourceColors !== undefined ? { sourceColors: rec.sourceColors } : {}),
        ...(rec.sourceInstanceId !== undefined ? { sourceInstanceId: rec.sourceInstanceId } : {}),
    })
}

export function exhaustBlockToll(state: GameState, pid: PlayerId, sp: CardInstance): void {
    exhaustSpirit(state, pid, sp, { kind: "cost", actorPid: pid, sourceType: undefined })
    log(state, `${state.players[pid].name}はブロックのため${getCard(sp.cardId).name}を疲労させた。`)
}

// ブロックのコストを払ったあとの宣言処理（blockExhaustSpirit の選択待ちからも再開する）
export function continueBlockDeclaration(state: GameState, pid: PlayerId, instanceId: string): string | null {
    if (!state.battle) return "バトルが発生していません"
    // 【連刃】（BS31-X01）：2体でブロックし同時にバトルする。1体目を宣言したら2体目を選ぶ待ちを立て、
    // 義務を受ける個体が宣言済みの1体だけ（または誰も受けない）ときだけ1体で確定できる（Q939〜Q942）
    if (renjinActive(state)) {
        const declared = [...(state.battle.pendingBlockerIds ?? []), instanceId]
        if (declared.length >= 2) {
            delete state.battle.pendingBlockerIds
            return finishBlockDeclaration(state, pid, declared[0]!, false, declared[1]!)
        }
        state.battle.pendingBlockerIds = declared
        const obligation = renjinObligation(state, pid)
        // BS31-004-1 で2体指定されているときは、2体目は残りの指定個体だけ（候補がいる限り必須）
        const designated = designatedBlockers(state, pid)
        const candidates = designated.length > 0 ? designated.map((s) => s.instanceId) : (obligation?.legal ?? []).map((s) => s.instanceId)
        if (candidates.length === 0) {
            delete state.battle.pendingBlockerIds
            return finishBlockDeclaration(state, pid, declared[0]!)
        }
        const { attackerPid } = battleSides(state)
        const renjinAttacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
        if (renjinAttacker) noteHeldKeyword(state, attackerPid, renjinAttacker, "renjin")
        const first = findCombatant(state.players[pid], declared[0]!)
        log(state, `${state.players[pid].name}の${first ? getCard(first.cardId).name : "スピリット"}がブロック宣言。`)
        state.pendingChoice = {
            pid,
            kind: "target",
            prompt: "【連刃】2体目のブロッカーを選んでください",
            candidates,
            optional: designated.length === 0 && (obligation?.affected.length ?? 0) === 0,
            skipLabel: "1体でブロックする",
            action: { type: "noop" },
            selfInstanceId: state.battle.attackerInstanceId,
            renjinSecondBlocker: { blockerPid: pid, firstBlockerInstanceId: declared[0]! },
        }
        return null
    }
    // 複数体ブロック（blockRequiresCount）：必要数がそろうまでは宣言を貯めるだけで、誘発もフラッシュの再オープンもしない
    const { attackerPid: attackerPidForCount } = battleSides(state)
    const attackerForCount = findCombatant(state.players[attackerPidForCount], state.battle.attackerInstanceId)
    const required = blockRequiredCount(state, attackerPidForCount, attackerForCount, findCombatant(state.players[pid], instanceId))
    if (required > 1) {
        const declared = [...(state.battle.pendingBlockerIds ?? []), instanceId]
        // 強制ブロックの個体はアタッカー側の場にいる
        const ownerOf = (id: string): PlayerId => (id === state.battle?.forcedBlockerInstanceId ? attackerPidForCount : pid)
        const name = (id: string) => {
            const sp = findCombatant(state.players[ownerOf(id)], id)
            return sp ? getCard(sp.cardId).name : "スピリット"
        }
        // Lv合計の形（BSC23-014-3）は、宣言した個体のLv合計が必要数に届くまで貯める
        const minLevelSum = blockMinLevelSum(state, attackerPidForCount, attackerForCount)
        const declaredLevelSum = declared.reduce((n, id) => {
            const sp = findCombatant(state.players[ownerOf(id)], id)
            return n + (sp ? currentLevel(sp).level : 0)
        }, 0)
        if (minLevelSum !== undefined ? declaredLevelSum < minLevelSum : declared.length < required) {
            state.battle.pendingBlockerIds = declared
            log(state, minLevelSum !== undefined
                ? `${state.players[pid].name}の${name(instanceId)}がブロック宣言（Lv合計${String(declaredLevelSum)}／${String(minLevelSum)}）。`
                : `${state.players[pid].name}の${name(instanceId)}がブロック宣言（あと${String(required - declared.length)}体）。`)
            return null
        }
        delete state.battle.pendingBlockerIds
        log(state, `${state.players[pid].name}は${declared.map(name).join("・")}の${String(declared.length)}体でブロックした！`)
        // 「どれか1体とだけバトルする」は効果文に「相手は」が無く主語がアタッカー側なので、アタック側がバトル相手を選ぶ
        // （docs/design/CHOOSER_RULES.md。2026-08-27 ユーザー確認）
        if (state.interactiveTargets) {
            state.pendingChoice = {
                pid: attackerPidForCount,
                kind: "target",
                prompt: "どのブロッカーとバトルするか選んでください",
                candidates: declared,
                optional: false,
                action: { type: "noop" },
                selfInstanceId: state.battle.attackerInstanceId,
                blockBattlePick: { blockerPid: pid },
            }
            return null
        }
        const picked = [...declared]
            .map((id) => ({ id, inst: findCombatant(state.players[ownerOf(id)], id), owner: ownerOf(id) }))
            .filter((x) => x.inst !== undefined)
            .sort((a, b) => effectiveBp(state, a.owner, a.inst!) - effectiveBp(state, b.owner, b.inst!))[0]
        const battlingId = picked?.id ?? declared[0]!
        state.battle.extraBlockerIds = declared.filter((id) => id !== battlingId)
        return finishBlockDeclaration(state, pid, battlingId)
    }

    return finishBlockDeclaration(state, pid, instanceId)
}

// ブロック宣言が確定したあとの処理（誘発の発火とフラッシュの再オープン）。複数体ブロックは「どれとバトルするか」が決まってから呼ばれる
export function finishBlockDeclaration(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    directed = false,
    coBlockerInstanceId?: string,
    lifeSoulAnswers?: boolean[],
    pickedHandIndices?: number[],
): string | null {
    if (!state.battle) return "バトルが発生していません"
    const { attackerPid } = battleSides(state)
    const forced = state.battle.forcedBlockerInstanceId === instanceId
    const blockerPid = forced ? attackerPid : pid
    const blocker = findCombatant(state.players[blockerPid], instanceId)
    const coBlocker = coBlockerInstanceId !== undefined ? findCombatant(state.players[pid], coBlockerInstanceId) : undefined
    const declaredBlockers = [blocker, coBlocker].filter((b): b is CardInstance => b !== undefined)
    // ブロックの追加コスト（lifeCoreToReserve）の[ソウルコア]選択は、他の追加コストを払う前にすべて聞き終える（再入時の二重払いを防ぐ）
    if (!forced) {
        const answers = lifeSoulAnswers ?? []
        let ansIdx = 0
        let planned = 0
        let soulUsed = false
        for (const declared of declaredBlockers) {
            const costAttacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
            for (const c of activeBlockCosts(state, costAttacker)) {
                if (c.cost !== "lifeCoreToReserve" && c.cost !== "lifeCoreToTrash") continue
                if (c.ultimateOnly && instKind(declared) !== "ultimate") continue
                if (ansIdx < answers.length) {
                    if (answers[ansIdx] === true) soulUsed = true
                    ansIdx++
                    planned += c.count
                    continue
                }
                const lifeDest = c.cost === "lifeCoreToTrash" ? "trash" : "reserve"
                if (!soulUsed && needsLifeSoulChoice(state, pid, planned + c.count, lifeDest)) {
                    const sourceName = costAttacker ? getCard(costAttacker.cardId).name : "ブロックの追加コスト"
                    suspend(state, {
                        pid,
                        kind: "option",
                        prompt: `${sourceName}：ブロックのためライフからコアを外す際、[ソウルコア]を含めますか？`,
                        candidates: [],
                        options: ["[ソウルコア]は残す", "[ソウルコア]を含める"],
                        optional: false,
                        blockLifeSoulPick: {
                            blockerPid: pid,
                            instanceId,
                            directed,
                            ...(coBlockerInstanceId !== undefined ? { coBlockerInstanceId } : {}),
                            soulAnswers: answers,
                        },
                        action: { type: "noop" },
                        selfInstanceId: instanceId,
                    })
                    return null
                }
                planned += c.count
            }
        }
    }
    const pickedDiscards = pickedHandIndices ? [...pickedHandIndices] : []
    if (!forced && askBlockDiscardIfNeeded(state, pid, instanceId, directed, coBlockerInstanceId, declaredBlockers, lifeSoulAnswers ?? [], pickedDiscards)) {
        return null
    }
    delete state.battle.forcedBlockerInstanceId
    if (forced) state.battle.blockerPid = blockerPid
    if (blocker) setBattler(state, blockerPid, blocker, "blocker")
    if (directed) state.battle.blockedByDirectedTarget = true
    // 【連刃】の2体目（同時にバトルする。無いバトルは現行どおり）
    if (coBlocker) setBattler(state, pid, coBlocker, "coBlocker")
    // 26系【地鳴】の減算材料：ブロックを宣言したスピリットのカードを宣言時点で記録する（スワップで複数回宣言されたら最後のブロッカーで上書き）
    const lastDeclared = declaredBlockers[declaredBlockers.length - 1]
    if (lastDeclared) state.lastBattleBlockerCardId = lastDeclared.cardId
    // ブロックの追加コスト（アタッカーに掛かっている blockCost）。validateBlock で払えることは確認済み。マジックの破棄は自動選択（最初に見つかったマジック）
    // ブロックの追加コストは宣言したブロッカーごとに払う（【連刃】では2体ぶん）
    let lifeSoulAnswerIdx = 0
    for (const declared of declaredBlockers) {
        const costAttacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
        const selfToll = forced ? { count: 0, voidCount: 0, blocked: false } : blockSelfCoreTollCheck(state, pid, declared)
        if (selfToll.count > 0) {
            payCost(state, pid, selfToll.count, [{ instanceId: declared.instanceId, count: selfToll.count }], 0)
            log(state, `${state.players[pid].name}はブロックのため${getCard(declared.cardId).name}のコア${String(selfToll.count)}個をトラッシュに置いた。`)
        }
        if (selfToll.voidCount > 0) {
            declared.cores -= selfToll.voidCount
            log(state, `${state.players[pid].name}はブロックのため${getCard(declared.cardId).name}のコア${String(selfToll.voidCount)}個をボイドに置いた。`)
        }
        if (!forced) paySelfCoreToVoidToll(state, pid, declared, "ブロック")
        const reserveTolls = forced ? { trash: 0, void: 0 } : blockReserveTollCounts(state, attackerPid, costAttacker)
        if (reserveTolls.void > 0) {
            state.players[pid].reserve -= reserveTolls.void
            log(state, `${state.players[pid].name}はブロックのためリザーブのコア${reserveTolls.void}個をボイドに置いた。`)
        }
        if (reserveTolls.trash > 0) {
            payCoresToTrash(state.players[pid], reserveTolls.trash)
            log(state, `${state.players[pid].name}はブロックのためリザーブのコア${reserveTolls.trash}個をトラッシュに置いた。`)
        }
        for (const c of costAttacker && !forced ? activeBlockCosts(state, costAttacker) : []) {
            const blockerPlayer = state.players[pid]
            if (c.cost === "destroyOwnSpirit" || c.cost === "heavyExhaustOwnSpirit" || c.cost === "spiritCoreToVoid" || c.cost === "spiritCoreToTrash") continue // 宣言の続きで先に払い済み
            if (c.cost === "reserveCoreToTrash") {
                payCoresToTrash(blockerPlayer, c.count)
                log(state, `${blockerPlayer.name}はブロックのためリザーブのコア${c.count}個をトラッシュに置いた。`)
                continue
            }
            if (c.cost === "lifeCoreToReserve" || c.cost === "lifeCoreToVoid" || c.cost === "lifeCoreToTrash") {
                if (c.ultimateOnly && instKind(declared) !== "ultimate") continue
                const dest = c.cost === "lifeCoreToVoid" ? "void" : c.cost === "lifeCoreToTrash" ? "trash" : "reserve"
                const soulFromLife = dest === "void" ? false : lifeSoulAnswers?.[lifeSoulAnswerIdx++] === true
                const { taken, soulToReserve } = takeLifeCores(state, pid, c.count, dest, { ...(soulFromLife ? { soulFromLife: true } : {}) })
                recordLifeLoss(state, pid, taken, null, "cost")
                if (dest === "reserve") blockerPlayer.reserve += taken
                else if (dest === "trash") blockerPlayer.trashCores += taken
                const destLabel = dest === "void" ? "ボイド" : dest === "trash" ? "トラッシュ" : "リザーブ"
                log(state, `${blockerPlayer.name}はブロックのためライフのコア${taken}個を${destLabel}に置いた。（残りライフ${blockerPlayer.life}）`)
                if (settleLifeZero(state, pid) === "lost") {
                    state.battle = null
                    return null
                }
                // この支払いで減ったライフのバーストだけ発動できない（Q4851の続き。BS26-016-2）
                fireLifeLostTriggers(state, pid, { lifeLossByNoOwnBurst: true, lifeReduced: taken, ...(soulToReserve ? { soulCoreToReserve: true as const } : {}), lifeLossCause: { pid, kind: "cost", sourceInst: null } }, "ownFirst")
                continue
            }
        }
    }
    if (!forced) applyBlockDiscardTolls(state, pid, declaredBlockers, pickedDiscards)
    const declaredAttacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
    const exhaustedBlockers: CardInstance[] = []
    if (declaredAttacker) {
        // 【連刃】では2体とも同時に疲労する（どちらもバトルするので【強襲】の差し替えも両方）
        for (const declared of declaredBlockers) {
            if (!forced && exhaustDeclaredBlocker(state, pid, declared, declaredAttacker, true)) exhaustedBlockers.push(declared)
        }
        for (const extraId of state.battle.extraBlockerIds ?? []) {
            const extra = findCombatant(state.players[pid], extraId)
            if (extra && exhaustDeclaredBlocker(state, pid, extra, declaredAttacker, false)) exhaustedBlockers.push(extra)
        }
    }
    const designatedBlock = directed || forced || (state.battle.designatedBlockerIds ?? []).includes(instanceId)
    const skipPostBlockFlash = postBlockFlashSkipped(state, designatedBlock)
    const blockerName = declaredBlockers.length > 0 ? declaredBlockers.map((b) => getCard(b.cardId).name).join("・") : "スピリット"
    log(state, skipPostBlockFlash ? `${state.players[pid].name}の${blockerName}がブロックした！` : `${state.players[pid].name}の${blockerName}がブロックした！ フラッシュタイミングを開始する。`)
    // ブロッカーが決まって初めて効く継続効果（blockingOnly の効果無効など）を『ブロック時』より先に反映する（BS20_PLAN §2 の6）
    refreshLevelAsOverrides(state)
    state.blocksThisTurn += 1
    // ブロック宣言で誘発する効果は同時発揮。解決順はターンプレイヤーが選ぶ（blockDeclared.ts）
    resolveBlockDeclared(state, blockerPid, blocker, instanceId, directed, exhaustedBlockers, coBlocker, coBlockerInstanceId)
    if (state.winner) {
        state.battle = null
        return null
    }
    if (!state.battle) return null
    // ブロック宣言後は通常フラッシュ②を開く（ownFlashFirst 有効時はアタック側から）。skipPostBlockFlash / flashTimingBlocked 有効時は開かず解決へ進む
    if (skipPostBlockFlash || flashTimingBlocked(state)) {
        state.battle.skipPostBlockFlashPending = true
    } else {
        openFlashTiming(state)
    }
    return null
}

// 防御側がライフで受けることを宣言する。ライフで受ける場合はフラッシュ②を開かず、宣言した場でそのまま resolveLifeDamage を解決する
function doTakeLife(state: GameState, pid: PlayerId): string | null {
    const error = validateTakeLife(state, pid)
    if (error) return error
    if (!state.battle) return "バトルが発生していません"

    log(state, `${state.players[pid].name}はライフで受けることを宣言した。`)
    resolveLifeDamage(state)
    return null
}


// アタック宣言後・ブロック宣言後の双方からフラッシュタイミングを開く共通入口。
// ownFlashFirst（BS41-X05-2・Q6635）が有効ならアタック側（ターンプレイヤー）から、無ければ防御側から始める
function openFlashTiming(state: GameState): void {
    state.isFlashTiming = true
    state.flashCount = 0
    state.priorityPlayer = flashFirstPlayer(state)
}

// 降参：相手の勝利としてただちにゲームを終了する。進行中のバトル・フラッシュ・選択待ちはすべて破棄する
function doSurrender(state: GameState, pid: PlayerId): string | null {
    const winner = opponentOf(pid)
    state.pendingChoice = null
    state.battle = null
    state.isFlashTiming = false
    state.winner = winner
    log(state, `${state.players[pid].name}は降参した。${state.players[winner].name}の勝利！`)
    return null
}

function closeFlashTiming(state: GameState, reason: string): void {
    state.isFlashTiming = false
    log(state, reason)
    // マジックミラーが写せるのは「このフラッシュタイミングで」相手が直前に使用したマジックなので、タイミングが閉じた時点で記録も切る。
    // 無いとフラッシュ①で使われたマジックを②で写せてしまう
    delete state.lastMagicCast
    if (state.battle && state.battle.tosshin?.nextTargetId !== undefined) {
        // 【突進】（Q5962）：フラッシュ中の効果でブロッカーが破壊され次の指定先があるなら、バトル解決へ進まずブロック宣言へ戻る
        if (tryTosshinChainBlock(state)) return
    }
    if (state.battle && state.battle.blockerInstanceId) {
        // ブロック後のフラッシュ終了 → バトルを解決する
        resolveBattle(state)
    } else if (state.battle && state.battle.forcedBlockerInstanceId) {
        resolveForcedBlock(state)
    } else if (state.battle && state.battle.directedTargetInstanceId) {
        // 指定アタック：アタック時効果と【バースト】の解決がすべて終わり、ブロック宣言に入る時点で自動的にブロックを確定させる（防御側に選ばせない）
        resolveDirectedBlock(state)
    } else if (state.battle && !state.battle.blockerInstanceId) {
        // BS31-004-1：相手がブロックを宣言するとき（Q5259）に、アタック側へブロッカー指定の選択待ちを立てる
        const offer = blockerDesignateOffer(state)
        if (offer) {
            state.pendingChoice = {
                pid: offer.attackerPid,
                kind: "target",
                prompt: offer.count > 1 ? "相手がブロックするスピリット/アルティメットを指定してください（1体目）" : "相手がブロックするスピリット/アルティメットを指定してください",
                candidates: offer.candidates.map((s) => s.instanceId),
                optional: true,
                skipLabel: "指定しない",
                action: { type: "noop" },
                selfInstanceId: state.battle.attackerInstanceId,
                blockerDesignate: { defenderPid: offer.defenderPid, count: offer.count, pickedIds: [], sourceInstanceId: offer.source.instanceId },
            }
        }
    }
    // ブロック未宣言なら isFlashTiming を下ろすのみ（ライフ受けはフラッシュ②を開かず宣言時に即解決するため、ここでは扱わない）
    // ブロックされずに閉じたフラッシュ①の印（ブロックが確定した経路は blockerInstanceId が立っているので付かない）
    if (state.battle && !state.battle.blockerInstanceId) state.battle.flashOneClosed = true
}

function doPass(state: GameState, pid: PlayerId): string | null {
    const error = validatePass(state, pid)
    if (error) return error

    state.flashCount += 1
    state.priorityPlayer = opponentOf(pid)
    if (state.flashCount >= 2) closeFlashTiming(state, "フラッシュ終了")
    return null
}
