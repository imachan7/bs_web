// バトル進行・配置系のアクションハンドラ（旧 resolveAction の switch から移設）。
// 本体は移設元と同一のロジックで、closure ローカルの参照だけを ctx からの分割代入に置き換えている。
import { withKaihouVoidCount } from "../../../../shared/rules/kaihou"
import { COLOR_LABELS } from "../../../../data/constants"
import { refreshLevelAsOverrides } from "../state/continuous"
import { placeNexusOnField } from "../nexusZone"
import { canTakeBattleRole, designateAttackTarget, promoteToAttacker, setBattler } from "../battler"
import { battleSides, isAttacking } from "../../../../shared/rules/battleSides"
import { hasOwnNexusBounceProtection } from "../destroyGate"
import { grantedTargetKinds } from "../targetKindsGrant"
import { targetableSpirits, targetableNexuses } from "../targeting"
import { nonGrandwalkerCombinedBraves } from "../../../../shared/rules/sagaBrave"
import { isTrashWaiting } from "../../../../shared/rules/waiting"
import { queueWhenSummoned, whenSummonedApplies } from "../whenSummoned"
import { takeFromTrash, trashTakeableByEffect } from "../zones/trash"
import { summonBatchPaidInternalHandler } from "./summonResume"
import { lifeLossAllowed, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { fireOwnSpiritReducedLife } from "../handFreeSummon"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { lifeCoresRedirectDest, lifeSoulInclusionDecision, spiritEffectLifeLossBonus, spiritLifeSource, takeLifeCores } from "../lifeCores"
import { finishHandLifeGuardThenPay, tegamotoLifeDamageGuardDecision, withoutGuardDecided } from "../tegamotoLifeGuard"
import { SUMMON_ZONE_LABEL, summonFromHandFreeCandidateMatches, summonFreeFromTegamotoIndex, summonZoneCards, summonZones, type SummonZone } from "../summon"
import { moveSoulCore, normalReserveOf, placeSoulCoreOnSummoned, soulCoreInReserve, soulCoreLeavesField } from "../soulCore"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { summonBurstCardFreeHandler } from "./summonFromBurst"
import { placeDenial, summonDenial } from "../summonGate"
import { askSummonCores, sourceKeepOf } from "../summonCores"
import { resolveFunsai } from "../keywords/funsai"
import { extraTurnOrStepBlocked } from "../extraTurn"
import { resolveOpenedWithLifeCrush } from "../keywords/openedBy"
import { handleLifeCrushUpTo } from "./lifeCrushUpTo"
import type { CardInstance, EffectAction } from "../../type"
import { clearBattle, createInstance, currentLevel, draw, findNexus, getCard, log, noteBraveHostChoice, summonMinCores, opponentOf, pushResumeFrames, pushSameEffectContinuation, resolveInOrder, suspend, findBattler } from "../GameState"
import { discardWaitingEffectsForStepEnd, transitionAfterStepEnd } from "../stepEnd"
import { destroyCombinedBrave, destroyCombinedBraves, returnCombinedBraveToHand, returnCombinedBraveToDeckBottom, returnNexusToHand, returnNexusToDeckBottom, returnSpiritToHand, returnSpiritToDeckBottom, destroyNexus, destroySpirit, emitEvent, findSpiritAny, resistanceAgainst, fireFieldEventTriggers, fireSummonSequence, fireSummonTrigger, fireTrigger, instanceSymbolCount, fireNexusDeployed, countEffectCounter, refreshSpirit, requestCardChoice, requestChoice, requestUpToChoice, requestActivationConfirm, resolveKoboOnBattleEnd, summonFreeFromHandIndex, summonFreeFromTrashIndex, tryInteractiveTargetChoice } from "../EffectModules"
import { isImajinBrave } from "../../../../shared/rules/imajin"
import { noteCoverage } from "../../../../shared/coverage"
import { cardHasColor, cardHasFamily, cardNameContains, effectiveBp, instColors, hasGlobalConstraint, instBaseCost, instIsCombined, isTrashCardProtected, matchesCostFilter, checkAuraCondition, directAttackFilterOf, mustBeAttackTargetIds, battlers, instEffectsSuppressed, noteHeldKeyword } from "../../../../shared/rules"
import { attackStepEndBlockedByEffect } from "../../../../shared/rules/attackStepGate"
import { entryActive } from "../../../../shared/rules/effectStop"
import { matchesDirectedAttackFilter } from "../../../../shared/block"
import { braveCombineCandidates } from "../../../../shared/summon"
import { attemptOf } from "./filter"
import { redirectReentryId, settleOne, settleTargets } from "../designation"
import { countedAmount } from "../counted"
import { currentRecordScope, lastDestroyedCountOf, lastTargetsOf, recordDestroyedCount, recordMoved } from "../record"
import { withDesignatedInstanceIds } from "./braveActions"
import { endBattleNow } from "../battleResolve"
import { zoneCardCostAs } from "../../../../shared/cost"
import { interceptActionTaxNegate } from "../actionTaxNegate"
import { keywordSummonPayRewrite } from "../../../../shared/rules/keywordSummonPayRewrite"
import { askKeywordSummonPayRewrite } from "../keywords/keywordSummonPayRewrite"

const funsaiOnBlockHandler: ActionHandler<"funsaiOnBlock"> = (ctx) => {
    const { state, owner, self } = ctx
    if (self) resolveFunsai(state, owner, self)
}

const endBattleHandler: ActionHandler<"endBattle"> = (ctx) => {
    const { state, sourceName } = ctx
    if (!state.battle) {
        log(state, `${sourceName}：バトルが発生していないため終了できなかった。`)
        return
    }
    log(state, `${sourceName}によって、行っていたバトルはただちに終了した。`)
    endBattleNow(state)
}

// BS10-065 ヘッジボルグ：BPを比べ相手のスピリットだけを破壊したとき、そのスピリット上のコアすべてはボイドへ。
// トリガーは onBattleWin なので、この時点で通常は破壊が確定済み（＞６でコアはすでにリザーブへ移動している）。
// その場合は lastBattleDestroyedCores 分をリザーブから差し引く＝ボイド行きにする。
// 「フィールドに残る」等で破壊を免れ、まだ場にいる場合はそのままコアを0にする
const battleLoserCoresToVoidHandler: ActionHandler<"battleLoserCoresToVoid"> = (ctx) => {
    const { state, opp, sourceName } = ctx
    const id = state.lastBattleDestroyedInstanceId
    if (id === undefined) {
        log(state, `${sourceName}：直前のバトルで破壊されたスピリットがいない。`)
        return
    }
    for (const pid of ["p1", "p2"] as const) {
        const inst = findBattler(state.players[pid], id)
        if (!inst) continue
        if (inst.cores === 0) return
        log(state, `${sourceName}：${getCard(inst.cardId).name}の上のコア${inst.cores}個はボイドに置かれた。`)
        // 案B-inside: [ソウルコア]はボイドへ行けないためリザーブへ退避させてから通常コアをボイドへ
        let soulToReserve = false
        soulCoreLeavesField(state.players[pid], inst, "reserve", () => { soulToReserve = true })
        inst.cores = 0
        if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
        return
    }
    // 案B-inside: リザーブの[ソウルコア]はボイドへ行けないため、取り除けるのは通常コアぶんまで
    const cores = Math.min(state.lastBattleDestroyedCores, normalReserveOf(state.players[opp]))
    if (cores === 0) return
    state.players[opp].reserve -= cores
    log(state, `${sourceName}：破壊されたスピリット上のコア${cores}個はリザーブへ戻らずボイドに置かれた。`)
}

// BS10-108 ルナティックシール：発揮した側のエンドステップを turns 回数えるまで、両陣営に制限をかける。
// カードは「ボイドからコア3個をデッキの横に置き、『自分のエンドステップ』に1個ずつボイドに置く」と書くが、
// **置かれたコアは以後どこからも参照されない**ので、実体のコアではなくカウンターとして持つ
// （2026-08-25 ユーザー確認）。remaining がそのままデッキの横のコア数で、画面にもこれを出す
const endStepLockHandler: ActionHandler<"endStepLock"> = (ctx, action) => {
    const { state, owner, self, sourceName, sourceCardId } = ctx
    if (action.turns < 1) return
    state.endStepLocks.push({
        pid: owner,
        remaining: action.turns,
        cardId: sourceCardId ?? self?.cardId ?? "",
        locks: [...action.locks],
    })
    log(state, `${sourceName}：${state.players[owner].name}のエンドステップを${action.turns}回行うまで、お互いに制限がかかる。`)
}

const skipBpCompareHandler: ActionHandler<"skipBpCompare"> = (ctx) => {
    const { state, sourceName } = ctx
    if (!state.battle) {
        log(state, `${sourceName}：バトルが発生していない。`)
        return
    }
    state.battle.skipBpCompare = true
    log(state, `${sourceName}：このバトルはBPを比べずに終了する。`)
}

// BS12-049 アンフィスバエナー：相手側が発揮中の endStepLock（BS10-108ルナティックシール型）のうち、
// 発生源カード名にnameIncludesを含むものだけを解除する。トラッシュ・手札のカードには何もしない
const negateContinuousMagicByNameHandler: ActionHandler<"negateContinuousMagicByName"> = (ctx, action) => {
    const { state, owner, opp, sourceName } = ctx
    const before = state.endStepLocks.length
    state.endStepLocks = state.endStepLocks.filter(
        (l) => !(l.pid === opp && getCard(l.cardId).name.includes(action.nameIncludes)),
    )
    const removed = before - state.endStepLocks.length
    if (removed === 0) {
        log(state, `${sourceName}：無効にできる効果がなかった。`)
        return
    }
    log(state, `${sourceName}：${state.players[owner].name}は相手が発揮中の効果${removed}件を無効にした。`)
}

// BS10-008 火星神龍アレス・ドラグーン：アタックステップとエンドステップを順番にもう1回ずつ行う。
// フラグを立てるだけで、実際に戻すのは PhaseManager.endTurn（エンドステップの誘発を解決した直後）。
// **自分のターンでなければ何もしない**（「自分のターン終了時」の効果なので、他の経路から呼ばれても暴発させない）
const extraAttackStepHandler: ActionHandler<"extraAttackStep"> = (ctx) => {
    const { state, owner, sourceName } = ctx
    if (owner !== state.turnPlayer) {
        log(state, `${sourceName}：自分のターンではないため、アタックステップは追加されない。`)
        return
    }
    if (extraTurnOrStepBlocked(state, owner)) return void log(state, `${sourceName}：${state.players[owner].name}は相手の効果により追加のステップを行えない。`)
    if (state.extraAttackStepPending === true) {
        log(state, `${sourceName}：すでにアタックステップの追加が予約されている。`)
        return
    }
    state.extraAttackStepPending = true
    log(state, `${sourceName}：アタックステップとエンドステップを、順番にもう1回ずつ行う。`)
}

const extraTurnStepsHandler: ActionHandler<"extraTurnSteps"> = (ctx) => {
    const { state, owner, sourceName } = ctx
    if (owner !== state.turnPlayer) {
        log(state, `${sourceName}：自分のターンではないため、追加のステップは行われない。`)
        return
    }
    if (extraTurnOrStepBlocked(state, owner)) return void log(state, `${sourceName}：${state.players[owner].name}は相手の効果により追加のステップを行えない。`)
    state.extraTurnStepsPending = true
    log(state, `${sourceName}：このターンのアタックステップ終了後に、コア・ドロー・リフレッシュ・メイン・アタックの各ステップを1回ずつ行う。`)
}

// 【煌革命】（BS42-X05）：次の【煌革命】までの間、相手はリフレッシュステップとアタックステップを入れ替えて行う（Q6817・Q6818）
const swapOpponentStepsHandler: ActionHandler<"swapOpponentSteps"> = (ctx) => {
    const { state, opp, sourceName } = ctx
    state.swappedStepsPid = opp
    log(state, `${sourceName}：次の【煌革命】までの間、${state.players[opp].name}はリフレッシュステップとアタックステップを入れ替えて行う。`)
}

const endAttackStepHandler: ActionHandler<"endAttackStep"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 妖機妃ソール：破壊時に相手ターンのアタックステップを終了させる（onlyOpponentTurn）。
        // 既存の endAttackStepAfterBattle フラグ（forceEndTurnIfFlagged）をそのまま再利用する。
        if (action.onlyOpponentTurn === true && owner === state.turnPlayer) return log(state, `${sourceName}：自分のターンなので終了しない。`)
        if (state.phase !== "attack") return log(state, `${sourceName}：アタックステップではないため終了しない。`)
        if (interceptActionTaxNegate(ctx, action)) return
        if (attackStepEndBlockedByEffect(state, owner)) return log(state, `${sourceName}：アタックステップを終了できない効果により、アタックステップは終了しない。`)
        if (action.immediate === true) {
            log(state, `${sourceName}：ただちにこのターンのアタックステップを終了する。`)
            state.battleEndActions = []
            discardWaitingEffectsForStepEnd(state)
            if (state.battle) clearBattle(state)
            // 待機中のカードを行き先へ移す途中で、ブレイヴを残すかの確認で止まることがある
            if (state.pendingChoice) pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: owner, action: { type: "endCurrentStepTransition", phase: "attack" } }])
            else transitionAfterStepEnd(state, "attack")
            return
        }
        state.endAttackStepAfterBattle = true
        ;(state.endAttackStepReservations ??= []).push({ pid: owner })
        log(state, `${sourceName}：このターンのアタックステップを終了する。`)
}

const endTurnHandler: ActionHandler<"endTurn"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    if (action.onlyOpponentTurn === true && owner === state.turnPlayer) {
        log(state, `${sourceName}：自分のターンなのでターンを終了しない。`)
        return
    }
    state.endTurnPending = true
    log(state, `${sourceName}：このターンを終了させる。`)
}

const endAttackStepAfterBattleHandler: ActionHandler<"endAttackStepAfterBattle"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
    const reserve = (): void => {
        state.endAttackStepAfterBattle = true
        ;(state.endAttackStepReservations ??= []).push({
            pid: owner,
            ...(action.cond !== undefined ? { cond: action.cond } : {}),
            ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
            ...(srcType !== undefined ? { sourceType: srcType } : {}),
            ...(srcColors !== undefined ? { sourceColors: [...srcColors] } : {}),
            ...(ctx.usedVia === "accel" ? { fromAccel: true as const } : {}),
        })
    }
        // バトル中のみ有効：フラグを立て、バトル終了直後にターン終了処理側で強制実行する
        if (!state.battle) {
            if (action.alsoOutsideBattle && state.phase === "attack") {
                if (interceptActionTaxNegate(ctx, action)) return
                if (attackStepEndBlockedByEffect(state, owner)) {
                    log(state, `${sourceName}：アタックステップを終了できない効果により、アタックステップは終了しない。`)
                    return
                }
                reserve()
                log(state, `${sourceName}：このターンのアタックステップを終了する。`)
                return
            }
            log(state, `${sourceName}：バトルが発生していないため使用できなかった。`)
            return
        }
        // excludeCombined：アタッカー/ブロッカーのいずれかが合体スピリットなら不発（BS10-107サイレントロック）
        if (action.excludeCombined) {
            const attacker = state.battle.attackerInstanceId ? findSpiritAny(state, state.battle.attackerInstanceId) : null
            const blocker = state.battle.blockerInstanceId ? findSpiritAny(state, state.battle.blockerInstanceId) : null
            if ((attacker && instIsCombined(attacker.inst)) || (blocker && instIsCombined(blocker.inst))) {
                log(state, `${sourceName}：合体しているスピリットのバトルのため発動しなかった。`)
                return
            }
        }
        if (interceptActionTaxNegate(ctx, action)) return
        if (attackStepEndBlockedByEffect(state, owner)) {
            log(state, `${sourceName}：アタックステップを終了できない効果により、アタックステップは終了しない。`)
            return
        }
        reserve()
        log(state, `${sourceName}：このバトルが終了したとき、アタックステップを終了する。`)
        return
}

const swapBattlerHandler: ActionHandler<"swapBattler"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // noBattlerSwap（BS19-099「入れ替わらない」）：バトル中のスピリットの入れ替えはできない
        if (hasGlobalConstraint(state, "noBattlerSwap")) {
            log(state, `${sourceName}：スピリットは入れ替わらない。`)
            return
        }
        // テレポートチェンジ：バトルしている自分のスピリット1体を、疲労状態の自分のスピリット1体と
        // 入れ替える。使用者（owner）がアタッカー側かブロッカー側かで入れ替え対象を判定する
        if (!state.battle) {
            log(state, `${sourceName}：バトルが発生していないため使用できなかった。`)
            return
        }
        const { attackerPid: battleAttackerPid, defenderPid: battleDefenderPid } = battleSides(state)
        let swapSide: "attacker" | "blocker"
        let currentBattlerId: string
        // 持ち主自身へのアタックでは両方が自分側になる。アタックしている方は効果を受けない（BS48-X10）のでブロッカーを先に見る
        if (owner === battleDefenderPid && state.battle.blockerInstanceId) {
            swapSide = "blocker"
            currentBattlerId = state.battle.blockerInstanceId
        } else if (owner === battleAttackerPid) {
            swapSide = "attacker"
            currentBattlerId = state.battle.attackerInstanceId
        } else {
            log(state, `${sourceName}：使用者がバトルに参加していないため使用できなかった。`)
            return
        }
        // pendingChoiceからの再突入：targetInstanceIdが選ばれた入れ替え先
        if (targetInstanceId !== undefined) {
            const replacement = state.players[owner].field.spirits.find(
                (s) => s.instanceId === targetInstanceId,
            )
            if (!replacement) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            setBattler(state, owner, replacement, swapSide)
            log(state, `${sourceName}：バトル中のスピリットを${getCard(replacement.cardId).name}と入れ替えた。`)
            return
        }
        const restedOwn = targetableSpirits(
            state,
            owner,
            (s) => s.isRested && s.instanceId !== currentBattlerId && canTakeBattleRole(state, owner, s, swapSide),
        )
        if (state.interactiveTargets) {
            requestChoice(
                state,
                owner,
                `${sourceName}：入れ替える疲労状態のスピリットを選んでください`,
                restedOwn.map((s) => s.instanceId),
                false,
                action,
                self,
            )
            return
        }
        // 自動選択：実効BP最大の疲労状態のスピリット
        let best: CardInstance | undefined
        for (const s of restedOwn) {
            if (!best || effectiveBp(state, owner, s) > effectiveBp(state, owner, best)) best = s
        }
        if (!best) {
            log(state, `${sourceName}：入れ替えられる疲労状態のスピリットがいなかった。`)
            return
        }
        setBattler(state, owner, best, swapSide)
        log(state, `${sourceName}：バトル中のスピリットを${getCard(best.cardId).name}と入れ替えた。`)
        return
}

const lifeCrushHandler: ActionHandler<"lifeCrush"> = (ctx, rawAction) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
    const action = withKaihouVoidCount(state, owner, self, rawAction)
        // 相手のライフのコアをリザーブへ（doTakeLife と同様の処理）。ライフ0以下で勝敗が決まる
        const player = state.players[opp]
        // countCounter指定時はcount×EffectCounterの値を個数として使う（BS08メテオストーム）
        if (action.count === undefined) throw new Error("lifeCrush: declared が未置換のまま解決された")
        const baseCount = action.upToChosen ?? (action.countCounter !== undefined ? countedAmount(state, owner, opp, self, action.count || 1, action.countCounter, srcType, action.countMax) : action.count)
        const count = action.upToChosen ?? (baseCount > 0 ? baseCount + spiritEffectLifeLossBonus(state, owner, srcType) : 0)
        const finishNoCrush = (): void => {
            if (resolveOpenedWithLifeCrush(ctx)) {
                if (action.ifNotReduced) {
                    pushResumeFrames(state, [
                        {
                            kind: "action",
                            selfInstanceId: self ? self.instanceId : null,
                            actorPid: owner,
                            action: action.ifNotReduced,
                            ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                            ...(srcType !== undefined ? { sourceType: srcType } : {}),
                        },
                    ])
                }
                return
            }
            if (action.ifNotReduced) ctx.resolve(action.ifNotReduced)
        }
        if (count <= 0) {
            log(state, `${sourceName}：カウントが0のため発動しなかった。`)
            finishNoCrush()
            return
        }
        if (action.soulCoreOnly && player.soulCore?.zone !== "life") {
            log(state, `${sourceName}：${player.name}のライフに[ソウルコア]が無いため発揮しなかった。`)
            finishNoCrush()
            return
        }
        // neverZero（BS16-X04魁の覇王ミブロック・ブレイヴァー）は、この効果自身によっては0にしない
        const rawTargetAmount = action.soulCoreOnly ? Math.min(count, 1) : count
        const targetAmount = action.soulCoreOnly ? Math.min(count, 1) : Math.min(count, player.life)
        const calcAllowed = (amount: number): number =>
            lifeLossAllowed(state, { pid: opp, amount, cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined, floor: action.neverZero ? 1 : 0 })
        const allowed = calcAllowed(targetAmount)
        if (allowed === 0) {
            log(state, `${sourceName}：${player.name}のライフはこれ以上減らせなかった。`)
            finishNoCrush()
            return
        }
        if (handleLifeCrushUpTo(ctx, action, allowed, finishNoCrush, (n) => lifeCrushHandler({ ...ctx, chosenOption: undefined }, { ...action, upToChosen: n }))) return
        const plannedLoss = calcAllowed(rawTargetAmount)
        const guard = tegamotoLifeDamageGuardDecision(state, owner, opp, action, self, sourceName, chosenOption, plannedLoss)
        if (guard.kind === "asked") return
        if (guard.kind === "guarded") {
            finishNoCrush()
            return
        }
        if (guard.kind === "usedMagic") {
            lifeCrushHandler({ ...ctx, chosenOption: undefined }, withoutGuardDecided(action))
            return
        }
        const cap = guard.kind === "capped" ? guard.maxDamage : action.lifeGuardCap
        const thenPay = guard.kind === "capped" ? guard.thenPay : undefined
        const effectiveAllowed = cap !== undefined ? Math.min(allowed, cap) : allowed
        const nextAction = cap !== undefined ? { ...action, lifeGuardCap: cap } : action
        const dest =
            action.dest === "trash"
                ? (lifeCoresRedirectDest(state, opp, spiritLifeSource(owner, ctx.srcType, self), "trash") ?? "trash")
                : action.dest === "void"
                  ? "void"
                  : action.dest === "reserve"
                    ? (lifeCoresRedirectDest(state, opp, spiritLifeSource(owner, ctx.srcType, self), "reserve", { pid: owner, type: srcType, inst: self, ...(ctx.sourceCardId !== undefined ? { cardId: ctx.sourceCardId } : {}) }) ?? "reserve")
                    : (() => {
                          throw new Error(`lifeCrush: 想定外の dest (${String(action.dest)})`)
                      })()
        const soulDecision = action.soulCoreOnly
            ? true
            : lifeSoulInclusionDecision(state, owner, opp, effectiveAllowed, dest, nextAction, self, sourceName, chosenOption)
        if (soulDecision === "asked") {
            finishHandLifeGuardThenPay(state, thenPay)
            return
        }
        const { taken: dealt, soulTaken, soulToReserve } = takeLifeCores(state, opp, effectiveAllowed, dest, { soulFromLife: soulDecision })
        if (dealt <= 0) {
            log(state, `${sourceName}：${player.name}のライフはこれ以上減らせなかった。`)
            finishNoCrush()
            return
        }
        recordLifeLoss(state, opp, dealt, self, "effect")
        if (action.keywordResolvedRecord) action.keywordResolvedRecord.lifeReduced = true
        // dest:"trash" はトラッシュ行き（リザーブと違い、そのままでは再利用されない。BS08機神獣インフェニット・ヴォルスLv3）
        // dest:"void" はボイド行き（ゲームから完全に取り除く。BS15-027虚天帝ホウオウガ）
        // dest:"redirectedVoid" はリザーブ→ボイド振り替え（BS35-073。[ソウルコア]はボイドに置けずリザーブへ。Q22727・Q22728）
        if (dest === "trash") player.trashCores += dealt
        else if (dest === "redirectedVoid") { if (soulTaken) player.reserve += 1 }
        else if (dest === "redirectedVoidOrTrash") { if (soulTaken) player.trashCores += 1 }
        else if (dest !== "void") player.reserve += dealt
        const destLabel =
            dest === "trash" ? "トラッシュ"
            : dest === "void" ? "ボイド"
            : dest === "redirectedVoid" ? (soulTaken ? "ボイド（[ソウルコア]はリザーブ）" : "ボイド")
            : dest === "redirectedVoidOrTrash" ? (soulTaken ? "ボイド（[ソウルコア]はトラッシュ）" : "ボイド")
            : "リザーブ"
        log(
            state,
            `${sourceName}：${player.name}のライフからコア${dealt}個を${destLabel}に置いた。（残りライフ${player.life}）`,
        )
        if (dealt > 0) emitEvent(state, { type: "lifeDamage", pid: opp, amount: dealt })
        if (player.life <= 0 && !state.winner && settleLifeZero(state, opp) === "lost") return
        if (dealt > 0 && !state.winner) {
            // 相手（opp）から見て「相手（owner）によって自分のライフが減らされたとき」に該当（命の果実）
            // ownLifeLost と同じ扱い（#885 A）：効果の中なら誘発を出口まで遅らせる。
            // バーストは ownLifeLost 側の1回だけ（skipBurst。#887 指摘）
            fireFieldEventTriggers(state, opp, "ownLifeDamaged", undefined, undefined, undefined, undefined, { ...(srcType !== undefined ? { causeType: srcType } : {}), lifeReduced: dealt, lifeLossCause: { pid: owner, kind: "effect", sourceType: srcType, sourceInst: self } }, undefined, undefined, undefined, true)
            fireLifeLostTriggers(state, opp, { lifeReduced: dealt, ...(soulToReserve ? { soulCoreToReserve: true as const } : {}), lifeLossCause: { pid: owner, kind: "effect", sourceType: srcType, sourceInst: self } }, "opponentFirst")
            // アルティメットの効果によるライフ減少も同じ出来事で流す（BS28-X06。主体がアルティメットなので subjectFilter.kinds に ultimate を書いたエントリだけが反応する）
            if ((srcType === "spirit" || srcType === "ultimate") && self) fireOwnSpiritReducedLife(state, owner, self)
            if ((srcType === "spirit" || srcType === "ultimate") && self && !state.winner) fireTrigger(state, owner, self, "onLifeReduced")
            // F23（BS40-005。Q6363）：【砲撃】等でオープンされたカードの「オープンされたとき」の効果をライフ減少と同時に解決する
            if (!state.winner) resolveOpenedWithLifeCrush(ctx)
        }
        finishHandLifeGuardThenPay(state, thenPay)
        return
}

const deployNexusHandler: ActionHandler<"deployNexus"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 手札またはトラッシュから、指定色いずれかのネクサスカード1枚をコストを支払わずに
        // 自分のフィールドに配置する（スコルピード／白虎ハック／黒虎クロン。
        // 本来は「できる」＝任意発動だが、自動処理では常に発動する簡略化。
        // interactiveTargets時は選択式（選択者=使用者。cardZoneはfromに応じてhand/trash）
        const player = state.players[owner]
        const isMatch = (cardId: string, zone: "hand" | "trash" = action.from === "trash" ? "trash" : "hand"): boolean => {
            const c = getCard(cardId)
            // colors 省略時は色を問わない（SD02-006 鼬の暗殺者ウィゼーブ）
            if (c.type !== "nexus" || placeDenial(cardId, false) !== null) return false
            if (zone === "trash" && !trashTakeableByEffect(state, cardId, owner, owner, ctx.sourceCardId ?? self?.cardId ?? null)) return false
            if (action.nameContains !== undefined && !c.name.includes(action.nameContains)) return false
            return action.colors === undefined || action.colors.some((col) => cardHasColor(c, col))
        }
        // 選んだ置くコアにリザーブの[ソウルコア]が入るか。場の[ソウルコア]を回した答えは placeSoulCore で戻り、
        // リザーブの[ソウルコア]を充てた答えは、通常コアだけでは選んだ数に届かないことで分かる
        const soulAmongPlaced = (placeCores: number | undefined): boolean =>
            placeCores !== undefined && placeCores >= 1 && soulCoreInReserve(player) && (action.placeSoulCore === true || placeCores > normalReserveOf(player))
        // 置くコアの選択待ちを立てたら true（all は1枚ずつ聞くので、待ちが立ったらそこで止める）
        const deployFromIndex = (idx: number, placeCores?: number, zoneOverride?: "hand" | "trash"): boolean => {
            const zone = zoneOverride ?? action.pendingZone ?? (action.from === "trash" ? "trash" : "hand")
            const zoneCards = zone === "hand" ? player.hand : player.trashCards
            const cardId = zoneCards[idx]
            if (cardId === undefined) {
                log(state, `${sourceName}：対象がいなかった。`)
                return false
            }
            if (placeCores === undefined && askSummonCores(state, owner, getCard(cardId), 0, { ...action, deployIndex: idx })) return true
            if (zone === "hand") zoneCards.splice(idx, 1)
            else if (takeFromTrash(state, owner, idx, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self?.cardId ?? null }) === null) return false
            const maintain = placeCores ?? summonMinCores(state, owner, getCard(cardId))
            // 選んだ数はリザーブから置く。選ばない経路は従来どおり（リザーブを減らさない）
            const soul = soulAmongPlaced(placeCores)
            if (placeCores !== undefined) player.reserve -= placeCores - (soul ? 1 : 0)
            const inst = createInstance(cardId, state.turn, maintain)
            placeNexusOnField(player, inst)
            if (soul) placeSoulCoreOnSummoned(player, inst)
            log(
                state,
                `${player.name}は${sourceName}の効果で、${zone === "hand" ? "手札" : "トラッシュ"}から${getCard(cardId).name}をコストを支払わずに配置した。`,
            )
            fireNexusDeployed(state, owner, inst, [])
            return false
        }
        if (action.fireInstanceId !== undefined) {
            const inst = findNexus(player, action.fireInstanceId)
            if (inst) fireNexusDeployed(state, owner, inst, action.placedTogether ?? [], action.fireFromHand === true)
            return
        }
        if (action.from === "burst") {
            const cardId = ctx.sourceCardId ?? player.burst
            if (cardId === null) {
                log(state, `${sourceName}：発動中のバーストが見つからなかった。`)
                return
            }
            const card = getCard(cardId)
            if (card.type !== "nexus" || placeDenial(cardId, false) !== null) {
                log(state, `${sourceName}：${card.name}はコストを支払わなければ配置できない。`)
                return
            }
            if (action.placeCores === undefined && askSummonCores(state, owner, card, 0, action)) return
            if (player.burst === cardId) {
                player.burst = null
                player.burstSet = false
            }
            const maintain = action.placeCores ?? summonMinCores(state, owner, card)
            const soul = soulAmongPlaced(action.placeCores)
            if (action.placeCores !== undefined) player.reserve -= action.placeCores - (soul ? 1 : 0)
            const inst = createInstance(cardId, state.turn, maintain)
            placeNexusOnField(player, inst)
            if (soul) placeSoulCoreOnSummoned(player, inst)
            log(state, `${player.name}はバーストとして${card.name}を配置した。`)
            fireNexusDeployed(state, owner, inst, [])
            return
        }
        if (action.count !== undefined || action.countCounter !== undefined) {
            const limit = action.countCounter !== undefined
                ? countedAmount(state, owner, ctx.opp, self, action.count ?? 1, action.countCounter, srcType)
                : action.count ?? 0
            if (limit <= 0) return
            type Picked = { zone: "hand" | "trash"; index: number; placeCores?: number; coresDrawn?: true; placeSoulCore?: true }
            const picked: Picked[] = (action.picked ?? []).map((p) => ({ ...p }))
            const baseAction = (): Extract<EffectAction, { type: "deployNexus" }> => {
                const { countCounter: _countCounter, pendingZone: _pendingZone, deployIndex: _deployIndex, placeCores: _placeCores, placeSoulCore: _placeSoulCore, coreAskAt: _coreAskAt, asked: _asked, picked: _picked, ...rest } = action
                return { ...rest, count: limit, picked: picked.map((p) => ({ ...p })) }
            }
            const collect = (zone: "hand" | "trash"): number[] => {
                const zoneCards = zone === "hand" ? player.hand : player.trashCards
                const idxs: number[] = []
                for (let i = 0; i < zoneCards.length; i++) {
                    if (picked.some((p) => p.zone === zone && p.index === i)) continue
                    if (isMatch(zoneCards[i]!, zone)) idxs.push(i)
                }
                return idxs
            }
            const refundDrawn = (entry: Picked): void => {
                if (entry.coresDrawn !== true || entry.placeCores === undefined) return
                player.reserve += entry.placeCores - (entry.placeSoulCore === true ? 1 : 0)
                if (entry.placeSoulCore === true) moveSoulCore(player, { zone: "reserve" })
                delete entry.coresDrawn
            }
            const deployPicked = (): void => {
                const entries: (Picked & { cardId: string })[] = []
                for (const entry of picked) {
                    const zoneCards = entry.zone === "hand" ? player.hand : player.trashCards
                    const cardId = zoneCards[entry.index]
                    if (cardId !== undefined && isMatch(cardId, entry.zone)) entries.push({ ...entry, cardId })
                    else refundDrawn(entry)
                }
                if (entries.length === 0) return
                // 先に全部抜く（位置の大きい方から）。場へ出すのも配置時効果も、その後。
                // 抜けなかった札は配置せず、引いてあった置くコアをリザーブへ戻す
                const removed = new Set<(typeof entries)[number]>()
                for (const zone of ["hand", "trash"] as const) {
                    const zoneEntries = entries.filter((e) => e.zone === zone).sort((a, b) => b.index - a.index)
                    for (const entry of zoneEntries) {
                        if (zone === "hand") {
                            if (player.hand[entry.index] === entry.cardId) {
                                player.hand.splice(entry.index, 1)
                                removed.add(entry)
                            }
                        } else if (takeFromTrash(state, owner, entry.index, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? self?.cardId ?? null }) === entry.cardId) {
                            removed.add(entry)
                        }
                        if (!removed.has(entry)) refundDrawn(entry)
                    }
                }
                const placed = entries.filter((e) => removed.has(e)).map((e) => {
                    const maintain = e.placeCores ?? summonMinCores(state, owner, getCard(e.cardId))
                    // 置くコアを聞いた札は、その場でリザーブから引き済み（coresDrawn）。聞かなかった札は1枚配置と同じ扱い
                    if (e.placeCores !== undefined && e.coresDrawn !== true) player.reserve -= e.placeCores
                    // moveSoulCore が置いた先のコアを1個増やすので、その分を除いて作る
                    const inst = createInstance(e.cardId, state.turn, maintain - (e.placeSoulCore === true ? 1 : 0))
                    placeNexusOnField(player, inst)
                    if (e.placeSoulCore === true) moveSoulCore(player, { zone: "instance", instanceId: inst.instanceId })
                    log(state, `${player.name}は${sourceName}の効果で、${e.zone === "hand" ? "手札" : "トラッシュ"}から${getCard(e.cardId).name}をコストを支払わずに配置した。`)
                    return { inst, fromHand: e.zone === "hand" }
                })
                const placedTogether = placed.map(({ inst }) => inst.instanceId)
                // 全部が場に出た後、選んだ順に配置時効果を発揮する。選択待ちで止まっても残りは積む
                resolveInOrder(state, placed, {
                    skip: ({ inst }) => !findNexus(player, inst.instanceId),
                    resolve: ({ inst, fromHand }) => fireNexusDeployed(state, owner, inst, placedTogether, fromHand),
                    frame: ({ inst, fromHand }) => ({
                        kind: "action" as const,
                        selfInstanceId: self ? self.instanceId : null,
                        actorPid: owner,
                        action: { type: "deployNexus" as const, from: "hand" as const, fireInstanceId: inst.instanceId, placedTogether, ...(fromHand ? { fireFromHand: true as const } : {}) },
                        ...(ctx.sourceCardId !== undefined ? { sourceCardId: ctx.sourceCardId } : {}),
                    }),
                })
            }
            const askCore = (at: number): void => {
                const entry = picked[at]
                if (entry === undefined) {
                    deployPicked()
                    return
                }
                const zoneCards = entry.zone === "hand" ? player.hand : player.trashCards
                const cardId = zoneCards[entry.index]
                if (cardId === undefined || !isMatch(cardId, entry.zone)) {
                    askCore(at + 1)
                    return
                }
                if (askSummonCores(state, owner, getCard(cardId), 0, { ...baseAction(), asked: true, coreAskAt: at })) return
                // 選ぶ余地が無いときは1枚配置と同じく、placeCores を付けずに維持コアで配置する
                askCore(at + 1)
            }
            const finishSelection = (): void => {
                if (picked.length === 0) return
                if (state.interactiveTargets) askCore(0)
                else deployPicked()
            }
            if (action.coreAskAt !== undefined) {
                const entry = picked[action.coreAskAt]
                if (entry !== undefined && action.placeCores !== undefined && entry.coresDrawn !== true) {
                    entry.placeCores = action.placeCores
                    entry.coresDrawn = true
                    if (soulAmongPlaced(action.placeCores)) {
                        entry.placeSoulCore = true
                        // 次の札の支払いにも同じソウルコアを充てられるとコアが増えるので、配置するまでトラッシュに預ける
                        moveSoulCore(player, { zone: "trash" })
                    }
                    // 次の1枚は減った後のリザーブで聞く
                    player.reserve -= action.placeCores - (entry.placeSoulCore === true ? 1 : 0)
                }
                if (action.coreAskAt + 1 < picked.length) askCore(action.coreAskAt + 1)
                else deployPicked()
                return
            }
            if (chosenCardIndex !== undefined && action.pendingZone !== undefined) {
                const zone = action.pendingZone
                const cardId = (zone === "hand" ? player.hand : player.trashCards)[chosenCardIndex]
                if (cardId !== undefined && isMatch(cardId, zone) && !picked.some((p) => p.zone === zone && p.index === chosenCardIndex)) {
                    picked.push({ zone, index: chosenCardIndex })
                }
            } else if (chosenOption !== undefined) {
                const zone: "hand" | "trash" = chosenOption === "トラッシュから選ぶ" ? "trash" : "hand"
                const idxs = collect(zone)
                if (idxs.length === 0) {
                    finishSelection()
                    return
                }
                requestCardChoice(state, owner, `${sourceName}：配置するネクサスを選んでください（あと${limit - picked.length}枚まで）`, zone, idxs, true, { ...baseAction(), pendingZone: zone, asked: true }, self, true, true)
                return
            } else if (action.asked === true) {
                finishSelection()
                return
            }
            if (picked.length >= limit) {
                finishSelection()
                return
            }
            const zones: ("hand" | "trash")[] = action.alsoFrom === "trash" ? ["hand", "trash"] : [action.from === "trash" ? "trash" : "hand"]
            const candidates = zones.map((zone) => ({ zone, idxs: collect(zone) })).filter((c) => c.idxs.length > 0)
            if (candidates.length === 0) {
                finishSelection()
                return
            }
            if (!state.interactiveTargets) {
                // 非対話の決定的自動選択：手札を優先し手札は先頭から、トラッシュは末尾から
                while (picked.length < limit) {
                    const handIdxs = zones.includes("hand") ? collect("hand") : []
                    const trashIdxs = zones.includes("trash") ? collect("trash") : []
                    if (handIdxs.length > 0) picked.push({ zone: "hand", index: handIdxs[0]! })
                    else if (trashIdxs.length > 0) picked.push({ zone: "trash", index: trashIdxs[trashIdxs.length - 1]! })
                    else break
                }
                deployPicked()
                return
            }
            if (candidates.length === 2) {
                suspend(state, {
                    pid: owner,
                    kind: "option",
                    prompt: `${sourceName}：配置するネクサスを手札／トラッシュのどちらから選びますか（あと${limit - picked.length}枚まで）`,
                    candidates: [],
                    options: ["手札から選ぶ", "トラッシュから選ぶ"],
                    optional: true,
                    resolveOnSkip: true,
                    action: { ...baseAction(), asked: true },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            const only = candidates[0]!
            requestCardChoice(state, owner, `${sourceName}：配置するネクサスを選んでください（あと${limit - picked.length}枚まで）`, only.zone, only.idxs, true, { ...baseAction(), pendingZone: only.zone, asked: true }, self, true, true)
            return
        }
        if (action.deployIndex !== undefined) {
            deployFromIndex(action.deployIndex, action.placeCores)
            // all の続き：残りの該当カードを、次の1枚から聞き直す
            if (!action.all || state.pendingChoice) return
        }
        // alsoFrom:"trash"：手札とトラッシュのどちらから配置するか選ぶ（BS25-062「手札/トラッシュにあるネクサスカード1枚」）
        if (action.alsoFrom === "trash") {
            const collect = (zone: "hand" | "trash"): number[] => {
                const zoneCards = zone === "hand" ? player.hand : player.trashCards
                const idxs: number[] = []
                for (let i = 0; i < zoneCards.length; i++) if (isMatch(zoneCards[i]!, zone)) idxs.push(i)
                return idxs
            }
            if (chosenCardIndex !== undefined && action.pendingZone !== undefined) {
                deployFromIndex(chosenCardIndex)
                return
            }
            if (chosenOption !== undefined) {
                const zone: "hand" | "trash" = chosenOption === "トラッシュから選ぶ" ? "trash" : "hand"
                const idxs = collect(zone)
                if (idxs.length === 0) {
                    log(state, `${sourceName}：${zone === "hand" ? "手札" : "トラッシュ"}に対象のネクサスがなかった。`)
                    return
                }
                requestCardChoice(state, owner, `${sourceName}：配置するネクサスを選んでください`, zone, idxs, action.optional === true, { ...action, pendingZone: zone }, self, action.optional === true)
                return
            }
            const handIdxs = collect("hand")
            const trashIdxs = collect("trash")
            if (handIdxs.length === 0 && trashIdxs.length === 0) {
                log(state, `${sourceName}：手札/トラッシュに対象のネクサスがなかった。`)
                return
            }
            if (state.interactiveTargets && handIdxs.length > 0 && trashIdxs.length > 0) {
                suspend(state, {
                    pid: owner,
                    kind: "option",
                    prompt: `${sourceName}：配置するネクサスを手札／トラッシュのどちらから選びますか`,
                    candidates: [],
                    options: ["手札から選ぶ", "トラッシュから選ぶ"],
                    optional: action.optional === true,
                    action,
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            if (state.interactiveTargets) {
                const zone: "hand" | "trash" = handIdxs.length > 0 ? "hand" : "trash"
                const idxs = zone === "hand" ? handIdxs : trashIdxs
                requestCardChoice(state, owner, `${sourceName}：配置するネクサスを選んでください`, zone, idxs, action.optional === true, { ...action, pendingZone: zone }, self, action.optional === true)
                return
            }
            // 非対話の決定的自動選択（手札を優先。手札は先頭、トラッシュは末尾＝新しい方から）
            if (handIdxs.length > 0) deployFromIndex(handIdxs[0]!, undefined, "hand")
            else deployFromIndex(trashIdxs[trashIdxs.length - 1]!, undefined, "trash")
            return
        }
        if (action.all) {
            // 該当するネクサスカードをすべて配置する（選択の余地がないためinteractiveTargets/chosenCardIndexは無関係）
            const zone = action.from === "hand" ? player.hand : player.trashCards
            const indices: number[] = []
            for (let i = 0; i < zone.length; i++) {
                if (isMatch(zone[i]!)) indices.push(i)
            }
            if (indices.length === 0) {
                if (action.deployIndex === undefined) log(state, `${sourceName}：${action.from === "hand" ? "手札" : "トラッシュ"}に対象のネクサスがなかった。`)
                return
            }
            // 後ろのインデックスから順に配置（splice後もインデックスがずれないように）
            for (let i = indices.length - 1; i >= 0; i--) {
                if (deployFromIndex(indices[i]!)) return
            }
            return
        }
        if (chosenCardIndex !== undefined) {
            deployFromIndex(chosenCardIndex)
            return
        }
        if (state.interactiveTargets) {
            const zone = action.from === "hand" ? player.hand : player.trashCards
            const indices: number[] = []
            for (let i = 0; i < zone.length; i++) {
                if (isMatch(zone[i]!)) indices.push(i)
            }
            if (indices.length >= 2 || (action.optional === true && indices.length >= 1)) {
                requestCardChoice(
                    state,
                    owner,
                    `${sourceName}：配置するネクサスを選んでください`,
                    action.from,
                    indices,
                    action.optional === true,
                    action,
                    self,
                    action.optional === true,
                )
                return
            }
        }
        // 既存の決定的自動選択（手札は先頭、トラッシュは末尾＝新しい方から）
        let idx = -1
        if (action.from === "hand") {
            idx = player.hand.findIndex((id) => isMatch(id))
        } else {
            // トラッシュは末尾（新しい方）から最初の一致を選ぶ（本来は好きな1枚を選べる簡略化）
            for (let j = player.trashCards.length - 1; j >= 0; j--) {
                if (isMatch(player.trashCards[j]!)) {
                    idx = j
                    break
                }
            }
        }
        if (idx === -1) {
            log(state, `${sourceName}：${action.from === "hand" ? "手札" : "トラッシュ"}に対象のネクサスがなかった。`)
            return
        }
        deployFromIndex(idx)
}

function summonFromHandFreeHandler(ctx: ActionCtx, rawAction: Extract<EffectAction, { type: "summon"; from: "hand" }>): void {
    // 「好きなだけ、コストを支払い召喚」は、まとめて選んで合計を1回で払う手順（10-15 ユーザー確認の【転召】の順序もこちら）
    if (rawAction.repeatWhileChosen && rawAction.payCost) {
        summonBatchPaidInternalHandler(ctx, {
            type: "summonBatchPaidInternal",
            ...(rawAction.familyFilter !== undefined ? { familyFilter: rawAction.familyFilter } : {}),
            ...(rawAction.costFilter !== undefined ? { costFilter: rawAction.costFilter } : {}),
        })
        return
    }
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
    // countCounter は最初の1回だけ枚数に解く。中断からの再開ではカウンタの記録が変わりうるので、解いた count を持ち回る
    const action: typeof rawAction = (() => {
        if (rawAction.countCounter === undefined) return rawAction
        const { countCounter, ...rest } = rawAction
        return { ...rest, count: countedAmount(state, owner, opp, self, rawAction.count ?? 1, countCounter, srcType), chooseEach: true }
    })()
    if (rawAction.countCounter !== undefined && action.count === 0) return
    // F9：count の無い手札/手元・手元だけの召喚も、count:1 の置き場選択へ寄せる
    // （ブレイヴ専用・好きなだけ召喚は手札だけの既存経路のまま）
    if (action.count === undefined && (action.alsoFrom !== undefined || action.onlyFrom !== undefined) && !action.bravesOnly && !action.repeatWhileChosen) {
        ctx.resolve({ ...action, count: 1 })
        return
    }
    // BSC33-052-1：【オンステージ】の「コストを支払わずに」を有償に変更できる間は、
    // 召喚するカードを選ぶ前に変更するか聞く（#2156 回答）。変更側で召喚できる候補が
    // 無い（払えない・候補が無い）ときは聞かず無償のまま。非対話（AI）は変更しない
    if (state.interactiveTargets && action.keywordPayRewrite === undefined && !action.payCost && action.summonedBy === "onstage") {
        const rewrite = keywordSummonPayRewrite(state, owner, "onstage")
        if (rewrite !== null) {
            const rewritten = { ...action, keywordPayRewrite: { pay: rewrite.pay } }
            const hasPaidCandidate = summonZones(action).some((zone) =>
                summonZoneCards(state, owner, zone).some((cardId) =>
                    summonFromHandFreeCandidateMatches(state, owner, self, rewritten, cardId, zone),
                ),
            )
            if (hasPaidCandidate && askKeywordSummonPayRewrite(state, owner, self, "onstage", rewritten, { ...action, keywordPayRewrite: "declined" as const })) return
        }
    }
        // 老賢樹トレントン／竜戦車アースガルド：自分の手札にある条件（colorFilter一致／
        // sameFamilyAsSelf=selfと系統1つ以上共通）を満たすスピリットカードのうちコスト最大の1枚
        // （同コストは手札の先頭側）を、コストを支払わずに召喚する（プレイヤー選択の決定的簡略化）。
        // interactiveTargets時は選択式（選択者=使用者。cardZone:"hand"）。
        // この効果で召喚されたスピリットの onSummon 効果は発揮されないため、fireTrigger を呼ばず
        // 直接 createInstance → push する（summonFreeFromHandIndex に共通化）
        const player = state.players[owner]
        const pairUsed = [...(action.namePairUsed ?? [])]
        const matchesCardId = (candidateId: string, zone: SummonZone = "hand"): boolean =>
            summonFromHandFreeCandidateMatches(state, owner, self, action.namePair ? { ...action, namePairUsed: pairUsed } : action, candidateId, zone)
        const usePairName = (cardId: string | undefined): void => {
            const name = cardId === undefined ? undefined : action.namePair?.find((n) => !pairUsed.includes(n) && getCard(cardId).name.includes(n))
            if (name !== undefined) pairUsed.push(name)
        }
        const pairState = (): { namePairUsed?: string[] } => (action.namePair ? { namePairUsed: [...pairUsed] } : {})
        // summonFreeFromHandIndex へ渡す追加指定（コストを支払う／召喚時効果を発揮させない／
        // フィールドのコアからの支払い指定）
        const sourceKeep = sourceKeepOf(self, action.sourceKeepLevel)
        const summonOpts = {
            ...(action.payCost ? { payCost: action.payCost } : {}),
            // BSC33-052-1：変更したときは書き換えた支払い（固定額1。リザーブとフィールドのコア）で召喚する
            ...(typeof action.keywordPayRewrite === "object" ? { effectPay: action.keywordPayRewrite.pay } : {}),
            ...(action.payCost && action.fullReduction ? { fullReduction: true as const } : {}),
            ...(action.payCost && action.costPaidAsIfCounter !== undefined ? { paidAsIf: countEffectCounter(state, owner, opp, self, action.costPaidAsIfCounter) } : {}),
            ...(action.skipOnSummon ? { skipOnSummon: action.skipOnSummon } : {}),
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.forbidOpponentBurst ? { forbidOpponentBurst: true as const } : {}),
            ...(action.payCost && ctx.paySources ? { paySources: ctx.paySources } : {}),
            ...(action.reserveOnly ? { reserveOnly: true as const } : {}),
            ...(sourceKeep !== undefined ? { sourceKeep } : {}),
            ...(action.declinable || action.upTo || action.cancelable ? { declinable: true as const } : {}),
            // 召喚経路の記録（CardInstance.summonedBy）。未指定なら「その他の効果による無償召喚」
            summonedBy: action.summonedBy ?? "freeEffect",
            surchargeBatch: true as const,
        }
        // bravesOnly召喚の合体先選択（ダイレクトブレイヴ／スピリット状態）。2026-08-28 ユーザー指示：
        // 効果からのブレイヴ召喚は常にこの選択方式にする。候補はshared/summon.tsのbraveCombineCandidates
        // をそのまま使う（サーバーのvalidateSummonと条件を揃えるため）。合体する場合は
        // summonFreeFromHandIndexのbraveTargetInstanceId経路（doSummonのダイレクトブレイヴと同じ結果）へ渡す
        // costBudget（BS19-042）：コスト合計の上限。実際に召喚したぶんを finishBraveSummon で
        // costBudgetSpent に積み、中断再開では action に載せて持ち越す
        let budgetSpent = action.costBudgetSpent ?? 0
        const budgetLeft = (): number | undefined =>
            action.costBudget === undefined ? undefined : Math.max(0, action.costBudget - budgetSpent)
        // maxCount（BS29-X03-2「2枚まで」）：repeatWhileChosen と組み合わせた召喚の枚数の上限。
        // 実際に召喚したぶんを finishBraveSummon で maxCountSpent に積み、中断再開では action に載せて持ち越す
        let countSpent = action.maxCountSpent ?? 0
        const finishBraveSummon = (handIndex: number, combineTargetInstanceId?: string): void => {
            // thenDraw（X005R北斗七星龍ジーク・アポロドラゴン）：実際に召喚できたときだけ引く。
            // summonFreeFromHandIndexは不発時に手札を消費しないので、手札枚数の増減で成否を判定する
            const beforeHandLen = player.hand.length
            const summonedCardId = player.hand[handIndex]
            if (action.costBudget !== undefined && summonedCardId !== undefined) budgetSpent += zoneCardCostAs(state, owner, getCard(summonedCardId), "hand") ?? getCard(summonedCardId).cost
            if (action.maxCount !== undefined && summonedCardId !== undefined) countSpent += 1
            summonFreeFromHandIndex(state, owner, sourceName, handIndex, action.skipTensho, {
                ...summonOpts,
                ...(combineTargetInstanceId !== undefined ? { braveTargetInstanceId: combineTargetInstanceId } : {}),
                // 合体先はここで決まっている（選択済み／効果文で固定／スピリット状態固定）ので
                // 入口のゲートで二重に聞かない（#1476）
                braveChoice: combineTargetInstanceId !== undefined ? { hostId: combineTargetInstanceId } : ("spirit" as const),
            })
            // 「この効果で〜が召喚されたとき」（SJ13-02）を後続の if cond.last で読めるようにする。
            // コアの数の待ちで中断しても召喚は再開後に必ず成立するので、ここで記録する
            if (summonedCardId !== undefined && (player.hand.length < beforeHandLen || state.pendingChoice)) recordMoved(state, [summonedCardId])
            // whenSummoned：召喚できた同期の場合だけ、召喚時と同じ列へ並べる。追加コストの待ちで中断した召喚は、再開後に並べる
            const whenSummoned = action.whenSummoned
            if (whenSummoned !== undefined && summonedCardId !== undefined && self !== null && !state.winner && whenSummonedApplies(whenSummoned, summonedCardId)) {
                if (player.hand.length < beforeHandLen) queueWhenSummoned(state, owner, self, sourceName, whenSummoned)
                else if (state.pendingChoice) {
                    pushSameEffectContinuation(state, [{ kind: "action" as const, selfInstanceId: self.instanceId, action: { type: "if" as const, cond: { last: whenSummoned.familyFilter !== undefined ? { family: whenSummoned.familyFilter } : {} }, then: { type: "queueWhenSummonedInternal" as const, whenSummoned } }, actorPid: owner }])
                }
            }
            if (state.pendingChoice && player.hand.length === beforeHandLen) {
                // 置くコアの数の待ちで中断した。召喚は再開後に成立するので、続き（ドロー・次の1枚）を後ろに積む
                const { combineHandIndex: _idx, ...rest } = action
                const frames: EffectAction[] = [
                    ...(action.thenDraw ? [{ type: "draw" as const, count: action.thenDraw }] : []),
                    ...(action.repeatWhileChosen ? [{ ...rest, ...(action.costBudget !== undefined ? { costBudgetSpent: budgetSpent } : {}), ...(action.maxCount !== undefined ? { maxCountSpent: countSpent } : {}) }] : []),
                ]
                pushSameEffectContinuation(state, frames.map((a) => ({ kind: "action" as const, selfInstanceId: self?.instanceId ?? null, action: a, actorPid: owner })))
                return
            }
            if (action.thenDraw && !state.winner && player.hand.length < beforeHandLen) {
                draw(state, owner, action.thenDraw)
            }
            // thenRefreshCombinedHost（BS13-073バーニングサン）：実際に合体できたときだけ合体先を回復させる
            if (action.thenRefreshCombinedHost && combineTargetInstanceId !== undefined && !state.winner) {
                const host = battlers(player).find((sp) => sp.instanceId === combineTargetInstanceId)
                if (host) refreshSpirit(state, owner, host, srcType)
            }
        }
        const resolveBraveSummon = (handIndex: number): void => {
            const cardId = player.hand[handIndex]
            if (cardId === undefined) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            let combineCandidates = braveCombineCandidates(state, owner, cardId)
            // combineNameIncludes（BS13-073バーニングサン）：合体先をカード名で絞る。
            // 「直接合体するように召喚し」＝合体が必須なので、候補が無ければこのカードは召喚しない
            if (action.combineNameIncludes !== undefined) {
                const wantedName = action.combineNameIncludes
                combineCandidates = combineCandidates.filter((id) => {
                    const sp = player.field.spirits.find((s) => s.instanceId === id)
                    return sp !== undefined && cardNameContains(sp, wantedName)
                })
                if (combineCandidates.length === 0) {
                    log(state, `${sourceName}：合体させられるスピリットがいなかった。`)
                    return
                }
                if (state.interactiveTargets && combineCandidates.length >= 2) {
                    const { combineHandIndex: _resumeIdx2, ...restForNamedCombine } = action
                    noteBraveHostChoice(owner, cardId)
                    suspend(state, {
                        pid: owner,
                        kind: "target",
                        prompt: `${sourceName}：${getCard(cardId).name}を合体させるスピリットを選んでください`,
                        candidates: combineCandidates,
                        optional: false,
                        action: { ...restForNamedCombine, combineHandIndex: handIndex },
                        selfInstanceId: self ? self.instanceId : null,
                    })
                    return
                }
                noteBraveHostChoice(owner, cardId)
                finishBraveSummon(handIndex, combineCandidates[0])
                return
            }
            // spiritStateOnly（BS12-005星角獣ユニゴーント）：合体先を選ばせず、必ずスピリット状態で出す
            if (action.spiritStateOnly) {
                noteBraveHostChoice(owner, cardId)
                finishBraveSummon(handIndex)
                return
            }
            // combineToLastTarget（BS23 X13-11）：「直接合体するように」なので、指定した1体に合体できなければ召喚しない
            if (action.combineToLastTarget) {
                const hostId = lastTargetsOf(state)[0]
                if (hostId === undefined || !combineCandidates.includes(hostId)) {
                    log(state, `${sourceName}：合体させられるスピリットがいなかった。`)
                    return
                }
                noteBraveHostChoice(owner, cardId)
                finishBraveSummon(handIndex, hostId)
                return
            }
            // combineToSelf（BS11-020 陰陽ヤマセミ）：合体先は発生源自身に固定なので選ばせない。
            // 合体条件を満たさないときは合体させず、スピリット状態で召喚する
            if (action.combineToSelf) {
                const toSelf = self && combineCandidates.includes(self.instanceId) ? self.instanceId : undefined
                noteBraveHostChoice(owner, cardId)
                finishBraveSummon(handIndex, toSelf)
                return
            }
            if (!state.interactiveTargets || combineCandidates.length === 0) {
                finishBraveSummon(handIndex)
                return
            }
            const { combineHandIndex: _resumeIdx, ...restForCombine } = action
            noteBraveHostChoice(owner, cardId)
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：${getCard(cardId).name}を合体させるスピリットを選んでください（選ばない場合は単体で召喚します）`,
                candidates: combineCandidates,
                optional: true,
                resolveOnSkip: true,
                action: { ...restForCombine, combineHandIndex: handIndex },
                selfInstanceId: self ? self.instanceId : null,
            })
        }
        // repeatWhileChosen（BS10-029木星神龍ノブナガード・ゼウシス）：「好きなだけ」。BRAVE.md §12.6の
        // とおり count の自動選択（合体先を選ばせない）は使わず、1枚ずつ選んで召喚し繰り返す。
        // interactiveTargetsは毎回requestCardChoiceで聞き直し、選ばなくなったら終わる。
        // 非対話はコスト最大から貪欲に、候補が尽きるまですべて召喚する
        // （resolveBraveSummonの非対話フォールバックと同じく合体先は選ばせずスピリット状態で出す）
        // costBudget（BS19-042）：コスト合計の上限。予算（costBudget−costBudgetSpent）に収まる候補だけを扱う
        // maxCount（BS29-X03-2）：召喚の枚数の上限。上限に達したらもう聞かない
        function askNextRepeatBrave(): void {
            if (action.maxCount !== undefined && countSpent >= action.maxCount) return
            const indices: number[] = []
            for (let i = 0; i < player.hand.length; i++) {
                if (!matchesCardId(player.hand[i]!)) continue
                if (budgetLeft() !== undefined && (zoneCardCostAs(state, owner, getCard(player.hand[i]!), "hand") ?? getCard(player.hand[i]!).cost) > budgetLeft()!) continue
                indices.push(i)
            }
            if (indices.length === 0) return
            if (state.interactiveTargets) {
                // 前ラウンドの合体選択でぶら下がったcombineHandIndexを持ち越さない
                // （残したままだと、次のカード選択の解決がこれを「合体先選択の再開」と誤読する）
                const { combineHandIndex: _staleIdx, ...actionForNext } = action
                requestCardChoice(
                    state,
                    owner,
                    `${sourceName}：召喚するブレイヴを選んでください（選ばない場合は終了します）`,
                    "hand",
                    indices,
                    true,
                    { ...actionForNext, ...(action.costBudget !== undefined ? { costBudgetSpent: budgetSpent } : {}), ...(action.maxCount !== undefined ? { maxCountSpent: countSpent } : {}) },
                    self,
                    true,
                )
                return
            }
            let bestIdx = -1
            let bestCost = -1
            for (const i of indices) {
                const cost = getCard(player.hand[i]!).cost
                if (cost > bestCost) {
                    bestCost = cost
                    bestIdx = i
                }
            }
            resolveBraveSummon(bestIdx)
            if (state.winner) return
            askNextRepeatBrave()
        }
        // 合体選択の中断から再開（targetInstanceId＝合体先、未指定＝単体召喚。RESUME_STACK.md）
        if (action.combineHandIndex !== undefined) {
            finishBraveSummon(action.combineHandIndex, targetInstanceId)
            if (!state.winner && action.repeatWhileChosen && !state.pendingChoice) askNextRepeatBrave()
            return
        }
        if (action.repeatWhileChosen && chosenCardIndex === undefined) {
            askNextRepeatBrave()
            return
        }
        // count指定時：count枚まで複数体を召喚する（BS06アルカナキング・カール＝4枚まで）。
        // 非対話はコスト最大から貪欲に選び、維持コアがリザーブから払えなくなった時点で打ち切る。
        // 対話では候補が2枚以上なら1枚ずつ選ばせる（下の「素の count」。#710）
        if (action.count !== undefined) {
            // 召喚の途中で置くコアの待ちなどが立ったら、残りは再開スタックへ（立った待ちを上書きしない）
            const resumeAfterPending = (next: typeof action): boolean => {
                if (!state.pendingChoice) return false
                pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: next }])
                return true
            }
            // alsoFrom／onlyFrom（F9）：候補の置き場が手札だけではない召喚。
            // 手札/トラッシュ（X05）・手札/手元（【オンステージ】）・手元だけ・手元/トラッシュを
            // 同じ形で扱い、合計でcount枚まで、1枚ずつどちらの場所かを選べる
            const zones = summonZones(action)
            if (zones.length > 1 || zones[0] !== "hand") {
                // 同時の召喚なので、1枚目の【転召】などで途中から候補の置き場に来たカードは選べない（COST_MODEL §11。part762）。
                // 位置は末尾に追加されるので、始めた時点の枚数より前の位置だけを候補にする
                const bounds = { ...(action.zoneBounds ?? { hand: player.hand.length, trash: player.trashCards.length, tegamoto: player.tegamoto.length }) }
                // 「〜まで」「〜できる」だけが選ばずに終われる。【オンステージ】のような必須の1枚は候補がある限り選ばせる
                const optionalPick = action.upTo === true || action.declinable === true || action.cancelable === true
                const matchesInZone = (candidateId: string, zone: SummonZone): boolean =>
                    (zone !== "trash" || !isTrashCardProtected(candidateId, state, owner, owner, ctx.sourceCardId ?? self?.cardId ?? null)) && matchesCardId(candidateId, zone)
                const indicesInZone = (zone: SummonZone): number[] => {
                    const cards = summonZoneCards(state, owner, zone)
                    const idxs: number[] = []
                    for (let i = 0; i < Math.min(bounds[zone], cards.length); i++) {
                        const id = cards[i]
                        if (id !== undefined && matchesInZone(id, zone)) idxs.push(i)
                    }
                    return idxs
                }
                const summonFromZone = (zone: SummonZone, index: number): void => {
                    const cards = summonZoneCards(state, owner, zone)
                    const cardId = cards[index]
                    const beforeLen = cards.length
                    usePairName(cardId)
                    if (zone === "hand") summonFreeFromHandIndex(state, owner, sourceName, index, action.skipTensho, summonOpts)
                    else if (zone === "tegamoto") summonFreeFromTegamotoIndex(state, owner, sourceName, index, action.skipTensho, summonOpts)
                    else summonFreeFromTrashIndex(state, owner, sourceName, index, summonOpts)
                    if (cardId !== undefined && (cards.length < beforeLen || state.pendingChoice)) recordMoved(state, [cardId])
                    bounds[zone]--
                }
                const requestZone = (zone: SummonZone, remaining: number): void => {
                    const idxs = indicesInZone(zone)
                    if (idxs.length === 0) {
                        askPick(remaining)
                        return
                    }
                    requestCardChoice(
                        state,
                        owner,
                        `${sourceName}：召喚する${SUMMON_ZONE_LABEL[zone]}のカードを選んでください（あと${remaining}枚${optionalPick ? "まで" : ""}）`,
                        zone,
                        idxs,
                        optionalPick,
                        { ...action, count: remaining, pendingZone: zone, zoneBounds: bounds, ...pairState() },
                        self,
                        optionalPick,
                    )
                }
                function askPick(remaining: number): void {
                    if (remaining <= 0) return
                    if (!state.interactiveTargets) {
                        let left = remaining
                        while (left > 0) {
                            let bestZone: SummonZone | null = null
                            let bestIdx = -1
                            let bestCost = -1
                            for (const zone of zones) {
                                const cards = summonZoneCards(state, owner, zone)
                                for (const i of indicesInZone(zone)) {
                                    const cost = getCard(cards[i]!).cost
                                    if (cost > bestCost) {
                                        bestCost = cost
                                        bestIdx = i
                                        bestZone = zone
                                    }
                                }
                            }
                            if (bestZone === null) break
                            summonFromZone(bestZone, bestIdx)
                            left--
                            if (state.winner) return
                        }
                        if (left === remaining) log(state, `${sourceName}：召喚できるスピリットがいなかった。`)
                        return
                    }
                    const withCandidates = zones.filter((zone) => indicesInZone(zone).length > 0)
                    if (withCandidates.length === 0) {
                        if (!optionalPick) log(state, `${sourceName}：召喚できるスピリットがいなかった。`)
                        return
                    }
                    if (withCandidates.length > 1) {
                        suspend(state, {
                            pid: owner,
                            kind: "option",
                            prompt: `${sourceName}：召喚するカードを${withCandidates.map((z) => SUMMON_ZONE_LABEL[z]).join("／")}のどちらから選びますか（あと${remaining}枚${optionalPick ? "まで。選ばない場合は終了します" : ""}）`,
                            candidates: [],
                            options: withCandidates.map((z) => `${SUMMON_ZONE_LABEL[z]}から選ぶ`),
                            optional: optionalPick,
                            action: { ...action, count: remaining, zoneBounds: bounds, ...pairState() },
                            selfInstanceId: self ? self.instanceId : null,
                        })
                        return
                    }
                    requestZone(withCandidates[0]!, remaining)
                }
                if (chosenCardIndex !== undefined) {
                    summonFromZone(action.pendingZone ?? zones[0]!, chosenCardIndex)
                    if (state.winner) return
                    if (resumeAfterPending({ ...action, count: action.count - 1, zoneBounds: bounds, ...pairState() })) return
                    askPick(action.count - 1)
                    return
                }
                if (chosenOption !== undefined) {
                    const zone = zones.find((z) => chosenOption === `${SUMMON_ZONE_LABEL[z]}から選ぶ`) ?? zones[0]!
                    requestZone(zone, action.count)
                    return
                }
                askPick(action.count)
                return
            }
            // chooseEach（countCounter）：払った数ぶんを1枚ずつ必ず選ばせる。上限は pay のチェッカーが保証する
            if (action.chooseEach && state.interactiveTargets) {
                if (chosenCardIndex !== undefined) {
                    summonFreeFromHandIndex(state, owner, sourceName, chosenCardIndex, action.skipTensho, summonOpts)
                    if (state.winner) return
                    if (resumeAfterPending({ ...action, count: action.count - 1 })) return
                }
                const remaining = action.count - (chosenCardIndex !== undefined ? 1 : 0)
                const indices: number[] = []
                for (let i = 0; i < player.hand.length; i++) {
                    if (matchesCardId(player.hand[i]!)) indices.push(i)
                }
                if (remaining > 0 && indices.length > 0) {
                    requestCardChoice(
                        state,
                        owner,
                        `${sourceName}：召喚するスピリットを選んでください（あと${remaining}枚）`,
                        "hand",
                        indices,
                        false,
                        { ...action, count: remaining },
                        self,
                        true,
                    )
                } else if (remaining > 0) {
                    log(state, `${sourceName}：召喚できるスピリットが手札に無くなったため、残り${remaining}枚は召喚しなかった。`)
                }
                return
            }
            // upTo：0〜count枚を1枚ずつ選ばせ、選ばなくなったら終わる（2026-09-28ユーザー決定）
            if (action.upTo && state.interactiveTargets) {
                if (chosenCardIndex !== undefined) {
                    summonFreeFromHandIndex(state, owner, sourceName, chosenCardIndex, action.skipTensho, summonOpts)
                    if (state.winner) return
                    if (resumeAfterPending({ ...action, count: action.count - 1 })) return
                }
                const remaining = action.count - (chosenCardIndex !== undefined ? 1 : 0)
                const indices: number[] = []
                for (let i = 0; i < player.hand.length; i++) {
                    if (matchesCardId(player.hand[i]!)) indices.push(i)
                }
                if (remaining > 0 && indices.length > 0) {
                    requestCardChoice(
                        state,
                        owner,
                        `${sourceName}：召喚するスピリットを選んでください（あと${remaining}枚まで。選ばない場合は終了します）`,
                        "hand",
                        indices,
                        true,
                        { ...action, count: remaining },
                        self,
                        true,
                    )
                }
                return
            }
            // 素の count：対話では、候補が2枚以上なら1枚ずつ選ばせる。コスト最大の自動選択を対戦の既定にしない
            // （PROCEDURES_AUDIT の 2026-09-02 ユーザー確定の一般則。リリア等で選べなかった。#710）。候補が1枚ならそれを出す
            if (state.interactiveTargets) {
                let remaining = action.count
                if (chosenCardIndex !== undefined) {
                    summonFreeFromHandIndex(state, owner, sourceName, chosenCardIndex, action.skipTensho, summonOpts)
                    if (state.winner) return
                    remaining--
                    if (resumeAfterPending({ ...action, count: remaining })) return
                }
                while (remaining > 0) {
                    const indices: number[] = []
                    for (let i = 0; i < player.hand.length; i++) if (matchesCardId(player.hand[i]!)) indices.push(i)
                    if (indices.length === 0) {
                        if (remaining === action.count && chosenCardIndex === undefined) log(state, `${sourceName}：召喚できるスピリットがいなかった。`)
                        return
                    }
                    if (indices.length >= 2) {
                        requestCardChoice(state, owner, `${sourceName}：召喚するスピリットを選んでください${remaining >= 2 ? `（あと${remaining}枚）` : ""}`, "hand", indices, false, { ...action, count: remaining }, self, true)
                        return
                    }
                    summonFreeFromHandIndex(state, owner, sourceName, indices[0]!, action.skipTensho, summonOpts)
                    if (state.winner) return
                    remaining--
                    if (resumeAfterPending({ ...action, count: remaining })) return
                }
                return
            }
            let summonedCount = 0
            for (let n = 0; n < action.count; n++) {
                let bestIdx = -1
                let bestCost = -1
                for (let i = 0; i < player.hand.length; i++) {
                    const candidateId = player.hand[i]!
                    if (!matchesCardId(candidateId)) continue
                    const cost = getCard(candidateId).cost
                    if (cost > bestCost) {
                        bestCost = cost
                        bestIdx = i
                    }
                }
                if (bestIdx === -1) break
                const maintain = summonMinCores(state, owner, getCard(player.hand[bestIdx]!))
                if (player.reserve < maintain) break
                summonFreeFromHandIndex(state, owner, sourceName, bestIdx, action.skipTensho, summonOpts)
                summonedCount++
                if (state.winner) return
            }
            if (summonedCount === 0) {
                log(state, `${sourceName}：召喚できるスピリットがいなかった。`)
            }
            return
        }
        // costDestroyOwnSpiritSameCost：自分のスピリット1体を破壊することがコストで、
        // 破壊したスピリットと**同じコスト**のブレイヴカードだけが召喚候補になる（BS10-096最後の優勝旗）。
        // COST_MODEL.md §1：AとBの両方が完全に解決できる組み合わせだけを候補にする
        // （「コスト最小を機械的に破壊→ブレイヴが無くて不発」「破壊だけ起きる」はどちらも誤り）。
        // コスト比較は場のスピリット側はinstBaseCost（合体で変わるコストも見る）、
        // 手札のブレイヴ側はカード静的なcostで行う（手札カードはinstance化されていないため）
        if (action.costDestroyOwnSpiritSameCost && chosenCardIndex === undefined) {
            const sacrifices = player.field.spirits.filter((s) =>
                player.hand.some((cardId) => matchesCardId(cardId) && (zoneCardCostAs(state, owner, getCard(cardId), "hand") ?? getCard(cardId).cost) === instBaseCost(s)),
            )
            if (sacrifices.length === 0) {
                log(state, `${sourceName}：破壊して召喚できる組み合わせがないため発動しなかった。`)
                return
            }
            const { costDestroyOwnSpiritSameCost: _paidSc, costSacrificeChosen: _flagSc, ...restSc } = action
            if (action.costSacrificeChosen && targetInstanceId !== undefined) {
                const chosen = sacrifices.find((s) => s.instanceId === targetInstanceId)
                if (!chosen) {
                    log(state, `${sourceName}：指定されたスピリットはコストにできなかった。`)
                    return
                }
                const victimCost = instBaseCost(chosen)
                log(state, `${player.name}は${sourceName}のコストとして${getCard(chosen.cardId).name}を破壊した。`)
                destroySpirit(state, owner, chosen.instanceId, "destroy", destroyContext)
                ctx.resolve({ ...restSc, costFilter: victimCost })
                return
            }
            // **何を犠牲にするかは候補2体以上ならプレイヤーが選ぶ**（COST_MODEL.md §2）
            if (state.interactiveTargets && sacrifices.length >= 2) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：コストとして破壊する自分のスピリットを選んでください`,
                    sacrifices.map((s) => s.instanceId),
                    false,
                    { ...action, costSacrificeChosen: true },
                    self,
                )
                return
            }
            // 非対話・候補1体：コスト最小を自動選択（同コストはフィールド先頭）
            let victim = sacrifices[0]!
            for (const s of sacrifices) {
                if (instBaseCost(s) < instBaseCost(victim)) victim = s
            }
            const victimCost = instBaseCost(victim)
            log(state, `${player.name}は${sourceName}のコストとして${getCard(victim.cardId).name}を破壊した。`)
            destroySpirit(state, owner, victim.instanceId, "destroy", destroyContext)
            ctx.resolve({ ...restSc, costFilter: victimCost })
            return
        }
        if (chosenCardIndex !== undefined) {
            if (action.bravesOnly) {
                resolveBraveSummon(chosenCardIndex)
                // repeatWhileChosen：合体選択で中断していなければ（=state.pendingChoiceが立っていなければ）
                // 次の1枚を聞きに行く。中断した場合はcombineHandIndex側の再開処理がループを引き継ぐ
                if (!state.winner && action.repeatWhileChosen && !state.pendingChoice) askNextRepeatBrave()
                return
            }
            summonFreeFromHandIndex(state, owner, sourceName, chosenCardIndex, action.skipTensho, summonOpts)
            return
        }
        if (state.interactiveTargets) {
            const indices: number[] = []
            for (let i = 0; i < player.hand.length; i++) {
                if (matchesCardId(player.hand[i]!)) indices.push(i)
            }
            // cancelable（起動能力から使う効果）：**候補が1枚でも必ず聞き、やめられる**。
            // 起動ボタンを押してから手札を見て「やっぱりやめる」ができるようにするため
            // （やめたときに「ターンに1回」を戻すのは doActivateAbility / doResolveChoice の担当）。
            // 候補が0枚なら発揮できないので、消費を巻き戻すフラグを立てて終わる
            if (action.cancelable) {
                if (indices.length === 0) {
                    state.effectFizzled = true
                    log(state, `${sourceName}：召喚できるスピリットカードが手札にないため発動しなかった。`)
                    return
                }
                requestCardChoice(
                    state,
                    owner,
                    `${sourceName}：召喚するスピリットを選んでください`,
                    "hand",
                    indices,
                    true,
                    action,
                    self,
                    true,
                )
                return
            }
            if (indices.length >= 2) {
                requestCardChoice(
                    state,
                    owner,
                    `${sourceName}：召喚するスピリットを選んでください`,
                    "hand",
                    indices,
                    false,
                    action,
                    self,
                )
                return
            }
        }
        // 既存の決定的自動選択（コスト最大、同コストは手札の先頭側）
        let bestIndex = -1
        let bestCost = -1
        for (let i = 0; i < player.hand.length; i++) {
            const candidateId = player.hand[i]!
            if (!matchesCardId(candidateId)) continue
            const cost = getCard(candidateId).cost
            if (cost > bestCost) {
                bestCost = cost
                bestIndex = i
            }
        }
        if (bestIndex === -1) {
            log(state, `${sourceName}：手札に対象のスピリットがなかった。`)
            return
        }
        if (action.bravesOnly) {
            resolveBraveSummon(bestIndex)
            return
        }
        summonFreeFromHandIndex(state, owner, sourceName, bestIndex, action.skipTensho, summonOpts)
        return
}

// 器：指定アタック（canDirectAttack）を借りて発揮したとき、アタック中に相手のスピリット1体を指定先として立てる
// （BS13-049イリテバンが BS20-058 等の指定を借りた場合）。指定の確定は今と同じくフラッシュ①を閉じる時（settleDirectedAttack）
// 対話では任意（選ばない＝指定しない）。「〜できる」は確認式なので、候補が1体でも自動では決めない
const directAttackHandler: ActionHandler<"directAttack"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, sourceCardId, srcColors, srcType, targetInstanceId } = ctx
    // Q17280：【天魔・影武者】の②で「相手」が「自分」になったとき、自分のスピリットは指定してアタックできないため通常のアタックになる
    if (owner === opp) { log(state, `${sourceName}：自分のスピリットは指定してアタックできないため、通常のアタックになった。`); return }
    const battle = state.battle
    if (action.designatedId !== undefined && action.confirmed) {
        if (!self || !battle || battle.blockerInstanceId !== null || (!action.allowRedesignate && battle.directedTargetInstanceId !== undefined) || !isAttacking(state, self.instanceId)) return
        const target = battlers(state.players[opp]).find((c) => c.instanceId === action.designatedId)
        if (!target) return
        designateAttackTarget(state, battle, self, target)
        log(state, `${state.players[owner].name}の${getCard(self.cardId).name}は${getCard(target.cardId).name}を指定してアタックする。`)
        return
    }
    if (!self || !battle || battle.blockerInstanceId !== null || (!action.allowRedesignate && battle.directedTargetInstanceId !== undefined) || !isAttacking(state, self.instanceId)) {
        log(state, `${sourceName}：指定してアタックする相手を立てられなかった。`)
        return
    }
    if (action.minLevel !== undefined && (currentLevel(self).level < action.minLevel || instEffectsSuppressed(self))) {
        log(state, `${sourceName}：Lvが足りないため指定アタックは無効になった。`)
        return
    }
    if (action.condition !== undefined && !checkAuraCondition(state, owner, action.condition, self)) {
        log(state, `${sourceName}：条件を満たさないため、指定しなかった。`)
        return
    }
    const filter = directAttackFilterOf(action.constraint, mustBeAttackTargetIds(state, owner, self))
    // F5③（BS29-002-2）：Uトリガーのヒット効果の中の指定アタックは、targetKindsGrant が効いていれば相手のアルティメットも指定できる。
    // 候補の列挙だけでなく、述語（matchesDirectedAttackFilter）の includeUltimate も広げないと候補が述語で落とされる
    const grant = grantedTargetKinds(state, owner, self, action.uTriggerHit === true)
    const effectiveFilter = grant !== undefined || action.kinds?.includes("ultimate") ? { ...filter, includeUltimate: true as const } : filter
    const targetKinds = action.kinds !== undefined
        ? { kinds: action.kinds }
        : filter.includeUltimate || grant !== undefined
        ? { kinds: ["spirit", "ultimate"] as ("spirit" | "ultimate")[] }
        : undefined
    const candidates = targetableSpirits(
        state,
        opp,
        (t) => matchesDirectedAttackFilter(effectiveFilter, t, state, opp, { pid: owner, inst: self }) === null,
        targetKinds,
    )
    if (candidates.length === 0) {
        log(state, `${sourceName}：指定できる相手の対象がいなかった。`)
        return
    }
    // 複数体指定（maxTargets 等）の分岐（真・連刃 BS34-X01 など）。欄が無ければ従来どおり1体指定へ進む
    if (action.maxTargets !== undefined || action.allowRested !== undefined || action.kinds !== undefined || action.minLevel !== undefined || action.battleOpponentLeftEffectId !== undefined) {
        const maxTargets = action.maxTargets ?? 1
        const applyDirectedTargets = (finalIds: string[]) => {
            const validTargets = finalIds
                .map((id) => battlers(state.players[opp]).find((c) => c.instanceId === id))
                .filter((c): c is CardInstance => c !== undefined)
            if (validTargets.length === 0) return
            designateAttackTarget(state, battle, self, validTargets[0]!)
            if (validTargets[1] !== undefined) battle.directedCoTargetInstanceId = validTargets[1].instanceId
            else delete battle.directedCoTargetInstanceId
            if (action.minLevel !== undefined) battle.directedMinLevel = action.minLevel
            if (action.battleOpponentLeftEffectId !== undefined) {
                battle.directedOpponentLeftEffectId = action.battleOpponentLeftEffectId
                noteHeldKeyword(state, owner, self, "shinRenjin")
                noteHeldKeyword(state, owner, self, "mugenEn")
            }
            const names = validTargets.map((t) => getCard(t.cardId).name).join("・")
            log(state, `${state.players[owner].name}の${getCard(self.cardId).name}は${names}を指定してアタックする。`)
        }
        const candidateIds = candidates.map((c) => c.instanceId)
        if (action.picked?.settled === true) {
            const settled = settleTargets(ctx, action, action.chosenIds ?? [], candidateIds, attemptOf(ctx, "other", "targeted"))
            if (settled === null) return
            applyDirectedTargets(settled)
            return
        }
        let ids: string[]
        if (action.chosenIds !== undefined) {
            ids = targetInstanceId !== undefined ? [...action.chosenIds, targetInstanceId] : [...action.chosenIds]
            const remaining = candidateIds.filter((id) => !ids.includes(id))
            if (targetInstanceId !== undefined && ids.length < maxTargets && remaining.length > 0 && state.interactiveTargets) {
                suspend(state, {
                    pid: owner,
                    kind: "target",
                    prompt: `${sourceName}：指定してアタックする2体目の対象を選んでください`,
                    candidates: remaining,
                    optional: true,
                    resolveOnSkip: true,
                    skipLabel: "この対象だけでアタックする",
                    action: { ...action, chosenIds: ids },
                    selfInstanceId: self.instanceId,
                })
                return
            }
        } else if (state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: maxTargets > 1 ? `${sourceName}：指定してアタックする1体目の対象を選んでください` : `${sourceName}：指定してアタックする対象を選んでください`,
                candidates: candidateIds,
                optional: false,
                action: { ...action, chosenIds: [] },
                selfInstanceId: self.instanceId,
            })
            return
        } else {
            const sorted = [...candidates].sort((a, b) => effectiveBp(state, opp, a) - effectiveBp(state, opp, b))
            ids = sorted.slice(0, maxTargets).map((c) => c.instanceId)
        }
        if (ids.length === 0) return
        const settled = settleTargets(ctx, { ...action, chosenIds: ids }, ids, candidateIds, attemptOf(ctx, "other", "targeted"))
        if (settled === null) return
        applyDirectedTargets(settled)
        return
    }
    let chosen: CardInstance | undefined
    const reentryId = redirectReentryId(action)
    if (reentryId !== undefined) {
        chosen = battlers(state.players[opp]).find((c) => c.instanceId === reentryId)
        if (!chosen) return
    } else if (targetInstanceId !== undefined) {
        chosen = candidates.find((c) => c.instanceId === targetInstanceId)
        if (!chosen) return
    } else if (state.interactiveTargets) {
        if (action.optional) {
            // 指定そのものは強制、そのスピリットにアタックするかだけが任意（Q19704・Q19706・Q19707）
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：指定する相手のスピリットを選んでください`,
                candidates: candidates.map((c) => c.instanceId),
                optional: false,
                action,
                selfInstanceId: self.instanceId,
            })
        } else {
            requestUpToChoice(
                state,
                owner,
                `${sourceName}：指定してアタックする相手のスピリットを選んでください`,
                candidates.map((c) => c.instanceId),
                { type: "directAttack", constraint: action.constraint, ...(action.condition !== undefined ? { condition: action.condition } : {}), ...(action.allowRedesignate ? { allowRedesignate: true as const } : {}), ...(action.then ? { then: action.then } : {}) },
                self,
            )
        }
        return
    } else {
        chosen = candidates.reduce((best, c) => (effectiveBp(state, opp, c) < effectiveBp(state, opp, best) ? c : best))
    }
    // 【影武者】等の対象の付け替えを挟む（Q964：シモカゼは相手のスピリットの効果を受けないため指定アタックにならず普通にアタックする）
    const settled = settleOne(ctx, action, chosen, candidates.map((c) => c.instanceId), attemptOf(ctx, "other", "targeted"))
    if (settled === null) return
    chosen = settled
    const nextActions = (action.then ?? []).map((a) => withDesignatedInstanceIds(a, [chosen.instanceId]) as EffectAction)
    if (action.optional && state.interactiveTargets) {
        log(state, `${sourceName}：${getCard(chosen.cardId).name}を指定した。`)
        const scope = currentRecordScope(state)
        requestActivationConfirm(
            state,
            owner,
            `${sourceName}：${getCard(chosen.cardId).name}にアタックしますか？`,
            { type: "directAttack", constraint: action.constraint, optional: true, designatedId: chosen.instanceId, confirmed: true },
            self,
            undefined,
            { sourceCardId },
            "アタックする",
        )
        if (nextActions.length > 0) {
            pushResumeFrames(
                state,
                nextActions.map((a) => ({
                    kind: "action" as const,
                    selfInstanceId: self.instanceId,
                    action: a,
                    actorPid: owner,
                    recordScope: scope,
                    ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
                    ...(srcType !== undefined ? { sourceType: srcType } : {}),
                })),
            )
        }
        return
    }
    designateAttackTarget(state, battle, self, chosen)
    log(state, `${state.players[owner].name}の${getCard(self.cardId).name}は${getCard(chosen.cardId).name}を指定してアタックする。`)
    if (nextActions.length > 0) ctx.resolve({ type: "sequence", keepScope: true, actions: nextActions })
}

// 相手のスピリット/ブレイヴ/ネクサスのどれか1つを破壊する／手札に戻す（BS11-056／BS11-X01 Lv3）。
// 「ブレイヴ」は合体中もスピリット状態も含む（2026-09-02 ユーザー確認）。スピリット状態のブレイヴは
// field.spirits にいるので「スピリット」側の候補にそのまま入り、合体中のブレイヴだけ別に集める
const removeOneOfAnyTypeHandler: ActionHandler<"removeOneOfAnyType"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, targetInstanceId, destroyContext } = ctx
    const oppPlayer = state.players[opp]
    const types = action.types ?? ["spirit", "brave", "nexus"]
    const op = action.mode === "destroy" ? "destroy" : "bounce"
    const resistanceTargetsOf = (c: CardInstance, braves: CardInstance[]): CardInstance[] => {
        if (!braves.some((b) => b.instanceId === c.instanceId)) return [c]
        const hosts = battlers(oppPlayer).filter((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === c.instanceId))
        return hosts.length > 0 ? hosts : [c]
    }
    const resistanceFor = (c: CardInstance, braves: CardInstance[], scope: "targeted" | "area", probing: boolean) => {
        for (const h of resistanceTargetsOf(c, braves)) {
            const r = resistanceAgainst(state, opp, h, probing ? { ...attemptOf(ctx, op, scope), probing: true } : attemptOf(ctx, op, scope))
            if (r !== null) return r
        }
        return null
    }
    const collect = (scope: "targeted" | "area"): { candidates: CardInstance[]; spirits: CardInstance[]; braves: CardInstance[]; nexuses: CardInstance[] } => {
        // types:["brave"]のみ（"spirit"を含まない）指定時は、field.spiritsのうち**ブレイヴカードだけ**
        // （スピリット状態のブレイヴ）を候補に含める。"spirit"も指定されていれば従来どおり全スピリットが
        // 候補になる（ブレイヴ型も自然に含まれるので二重管理にはならない。BS13-X06巨人勇者ペルセウス：
        // 「相手のスピリット状態のブレイヴ1体か、相手の合体スピリットのブレイヴ1つを破壊する」＝types:["brave"]のみ）。
        // "combinedBrave"は合体中のブレイヴだけを候補にする（BS41-015）
        const imajinMatch = (c: CardInstance): boolean => action.imajinOnly !== true || isImajinBrave(c.cardId)
        const spirits = (
            types.includes("spirit")
                ? targetableSpirits(state, opp)
                : types.includes("brave")
                  ? targetableSpirits(state, opp, (sp) => getCard(sp.cardId).type === "brave")
                  : []
        ).filter(imajinMatch)
        const ultimates = types.includes("ultimate") && action.imajinOnly !== true ? targetableSpirits(state, opp, undefined, { kinds: ["ultimate"] }) : []
        const braves = (types.includes("brave") || types.includes("combinedBrave") ? nonGrandwalkerCombinedBraves(oppPlayer) : []).filter(imajinMatch)
        const nexuses = types.includes("nexus") && action.imajinOnly !== true ? targetableNexuses(state, opp) : []
        const battlerCandidates = [...spirits, ...ultimates]
        let candidates: CardInstance[] = [...battlerCandidates, ...braves, ...nexuses]
        // sameColorAsEventSubject（BS43-078-1）：誘発時に colors へ解決された色集合と共通する色を持つ対象だけ
        if (action.colors !== undefined) {
            const wantColors = action.colors
            candidates = candidates.filter((c) => wantColors.some((col) => instColors(c).includes(col)))
        }
        // maxBpFromSelf（BS12-003鎧竜人ガストン）：selfの実効BP以下のみ（ネクサスはBPが無いので対象外になる）
        if (action.maxBpFromSelf && self) {
            const selfBp = effectiveBp(state, owner, self)
            const nexusIds = new Set(nexuses.map((n) => n.instanceId))
            candidates = candidates.filter(
                (c) => !nexusIds.has(c.instanceId) && effectiveBp(state, opp, c) <= selfBp,
            )
        }
        // 【装甲】・「相手の効果を受けない」などで届かないものは候補にしない（2026-11-11 監査で発見。候補列挙では支払いを伴う耐性を聞かない）。
        // 合体中のブレイヴへの効果はホストの耐性を見る（CONFIRMED_RULES 233行目。左右合体中の異魔神は片方のホストでも耐性を持てば防ぐ）
        candidates = candidates.filter((c) => resistanceFor(c, braves, scope, true) === null)
        // 破壊待機状態のカードは、そこからさらに破壊されない（TIMING_CHART §1.5）
        if (op === "destroy") candidates = candidates.filter((c) => !isTrashWaiting(c))
        return { candidates, spirits: battlerCandidates, braves, nexuses }
    }
    const removeOne = (chosen: CardInstance, spirits: CardInstance[], braves: CardInstance[], scope: "targeted" | "area" = "targeted"): void => {
        const resisted = resistanceFor(chosen, braves, scope, false)
        if (resisted) {
            log(state, `${sourceName}：${getCard(chosen.cardId).name}は${resisted.label}により効果を受けない。`)
            return
        }
        if (spirits.some((s) => s.instanceId === chosen.instanceId)) {
            if (action.mode === "destroy") {
                const ok = destroySpirit(state, opp, chosen.instanceId, "destroy", action.picked?.redirectedTo === chosen.instanceId ? { ...destroyContext, byKagemushaEffect: true } : destroyContext)
                if (ok) recordDestroyedCount(state, lastDestroyedCountOf(state) + 1)
            } else if (action.mode === "toDeckBottom") returnSpiritToDeckBottom(state, opp, chosen, sourceName)
            else returnSpiritToHand(state, opp, chosen, sourceName)
            return
        }
        if (braves.some((b) => b.instanceId === chosen.instanceId)) {
            // ホスト探索は絞り込み前の全スピリットから行う（types:["brave"]単独指定時、
            // candidates用のspiritsはブレイヴ型に絞っているためホスト自身は含まれない）
            const host = battlers(oppPlayer).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === chosen.instanceId))
            if (!host) return
            if (action.mode === "destroy") destroyCombinedBrave(state, opp, host, chosen, destroyContext)
            else if (action.mode === "toDeckBottom") returnCombinedBraveToDeckBottom(state, opp, host, chosen, true)
            else returnCombinedBraveToHand(state, opp, host, chosen, true)
            return
        }
        if (action.mode === "destroy") {
            const ok = destroyNexus(state, opp, chosen.instanceId, destroyContext)
            if (ok) recordDestroyedCount(state, lastDestroyedCountOf(state) + 1)
        } else {
            const toDeck = action.mode === "toDeckBottom"
            if (hasOwnNexusBounceProtection(state, opp, chosen, destroyContext, toDeck ? "deck" : "hand")) {
                log(state, `${getCard(chosen.cardId).name}は${sourceName}の効果で${toDeck ? "デッキ" : "手札"}に戻らなかった。`)
                return
            }
            if (toDeck) returnNexusToDeckBottom(state, opp, chosen.instanceId)
            else returnNexusToHand(state, opp, chosen.instanceId)
        }
    }
    if (action.all === true) {
        const { candidates, spirits, braves } = collect("area")
        if (candidates.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        if (action.mode === "destroy") {
            const spiritIds = new Set(spirits.map((s) => s.instanceId))
            const braveIds = new Set(braves.map((b) => b.instanceId))
            const passedBraves: { host: CardInstance; brave: CardInstance }[] = []
            const passedSpirits: CardInstance[] = []
            const passedNexuses: CardInstance[] = []
            for (const c of candidates) {
                const resisted = resistanceFor(c, braves, "area", false)
                if (resisted) {
                    log(state, `${sourceName}：${getCard(c.cardId).name}は${resisted.label}により効果を受けない。`)
                    continue
                }
                if (spiritIds.has(c.instanceId)) passedSpirits.push(c)
                else if (braveIds.has(c.instanceId)) {
                    const host = battlers(oppPlayer).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === c.instanceId))
                    if (host) passedBraves.push({ host, brave: c })
                } else {
                    passedNexuses.push(c)
                }
            }
            if (passedBraves.length > 0) destroyCombinedBraves(state, opp, passedBraves, destroyContext)
            for (const sp of passedSpirits) {
                const ok = destroySpirit(state, opp, sp.instanceId, "destroy", destroyContext)
                if (ok) recordDestroyedCount(state, lastDestroyedCountOf(state) + 1)
            }
            for (const nx of passedNexuses) {
                const ok = destroyNexus(state, opp, nx.instanceId, destroyContext)
                if (ok) recordDestroyedCount(state, lastDestroyedCountOf(state) + 1)
            }
            return
        }
        for (const c of candidates) {
            if (state.winner) return
            removeOne(c, spirits, braves, "area")
        }
        return
    }
    // count/countCounter（器：BS13-X06巨人勇者ペルセウス「自分のネクサス1つにつき」）：
    // countCounter指定時はcount(??1)×EffectCounterの値、無指定なら1回。0なら不発（候補が尽きたぶんは不発＝COST_MODEL.mdの「あるだけ処理」）
    const resolvedCount =
        action.countCounter !== undefined
            ? countedAmount(state, owner, ctx.opp, self, action.count ?? 1, action.countCounter, srcType)
            : (action.count ?? 1)
    if (resolvedCount === 0) {
        log(state, `${sourceName}：カウントが0のため発動しなかった。`)
        return
    }
    const { candidates, spirits, braves } = collect("targeted")
    if (candidates.length === 0) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const prompt =
        action.mode === "destroy"
            ? `${sourceName}：破壊する相手のスピリット/ブレイヴ/ネクサスを選んでください`
            : action.mode === "toDeckBottom"
              ? `${sourceName}：デッキの下に戻す相手のスピリット/ブレイヴ/ネクサスを選んでください`
              : `${sourceName}：手札に戻す相手のスピリット/ブレイヴ/ネクサスを選んでください`
    const { count: _c, countCounter: _cc, ...actionForChoice } = action
    const remainingAction =
        resolvedCount > 1 ? { ...actionForChoice, count: resolvedCount - 1 } : null
    const reentry = redirectReentryId(action)
    if (
        targetInstanceId === undefined &&
        reentry === undefined &&
        tryInteractiveTargetChoice(state, owner, self, prompt, candidates, actionForChoice, remainingAction)
    ) {
        return
    }
    // 非対話・候補1体：resolvedCount回、候補を毎回取り直して先頭を自動選択（盤面の変化を反映）
    const picked =
        (targetInstanceId !== undefined && reentry === undefined ? candidates.find((c) => c.instanceId === targetInstanceId) : undefined) ??
        (reentry !== undefined ? candidates.find((c) => c.instanceId === reentry) : undefined) ??
        candidates[0]!
    const chosen = settleOne(ctx, actionForChoice, picked, candidates.map((c) => c.instanceId), attemptOf(ctx, op, "targeted"))
    if (chosen === null) {
        // 確認を出す前に積まれていない残り回数は、ここで積む（再入では最初の選択で積み済み）
        if (reentry === undefined && remainingAction && state.pendingChoice) {
            pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: remainingAction }])
        }
        return
    }
    removeOne(chosen, spirits, braves)
    for (let i = 1; i < resolvedCount; i++) {
        if (state.winner) return
        const next = collect("targeted")
        if (next.candidates.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        removeOne(next.candidates[0]!, next.spirits, next.braves)
    }
}

// BS12-X01 金牛龍神ドラゴニック・タウラス：onBlocked（self=アタッカー、targetInstanceId=ブロッカー）で解決する。
// シンボル数の差ぶん、相手のライフのコアを相手のリザーブ（dest 指定時はトラッシュ／ボイド）へ置く（lifeCrushへ委譲）
const lifeCoresBySymbolDiffHandler: ActionHandler<"lifeCoresBySymbolDiff"> = (ctx, action) => {
    const { state, self, sourceName, targetInstanceId } = ctx
    if (!self || targetInstanceId === undefined) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const blocker = findSpiritAny(state, targetInstanceId)
    if (!blocker) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const bonus = action.selfBonusCounter !== undefined ? countEffectCounter(state, ctx.owner, ctx.opp, self, action.selfBonusCounter, ctx.srcType) : 0
    const diff = instanceSymbolCount(self) + bonus - instanceSymbolCount(blocker.inst)
    if (diff <= 0) {
        log(state, `${sourceName}：シンボルの数で上回っていないため発動しなかった。`)
        return
    }
    lifeCrushHandler(ctx, { type: "lifeCrush", count: diff, dest: action.dest })
}

const TREAT_AS_UNBLOCKED_LABEL = {
    always: "BPを比べずブロックされなかったものとして扱う。",
    blockerLevel1: "Lv1のスピリットにブロックされても、ブロックされなかったものとして扱う。",
    levelAtLeastBlocker: "ブロックした相手と同じLv以下なら、ブロックされなかったものとして扱う。",
} as const

const treatAsUnblockedLabel = (when: "always" | "blockerLevel1" | "levelAtLeastBlocker" | { blockerMaxBp: number } | { blockerMaxLevel: number } | { blockerMinCost: number } | { blockerBpBelowSelf: true }): string =>
    typeof when === "object"
        ? "blockerMaxBp" in when
            ? `BP${when.blockerMaxBp}以下のスピリットにブロックされても、ブロックされなかったものとして扱う。`
            : "blockerMaxLevel" in when
            ? `Lv${when.blockerMaxLevel}以下のスピリットにブロックされても、ブロックされなかったものとして扱う。`
            : "blockerMinCost" in when
            ? `コスト${when.blockerMinCost}以上のスピリット/アルティメットにブロックされても、ブロックされなかったものとして扱う。`
            : "このスピリットよりBPの低いスピリットにブロックされても、ブロックされなかったものとして扱う。"
        : TREAT_AS_UNBLOCKED_LABEL[when]

// 【連刃】（BS31-X01）：このバトルに「可能なら2体でブロックし同時にバトルする」義務を立てる。
// 義務の判定・宣言の確定は RuleValidator.renjinObligation と GameEngine.continueBlockDeclaration。
// 指定アタックと競合したら後から発揮した方が残る（Q943）ので、ここで指定を消す
const renjinHandler: ActionHandler<"renjin"> = (ctx, action) => {
    const { state, self, sourceName } = ctx
    if (!state.battle || !self || !isAttacking(state, self.instanceId) || state.battle.blockerInstanceId !== null) {
        log(state, `${sourceName}：【連刃】は発揮されなかった。`)
        return
    }
    promoteToAttacker(state.battle, self.instanceId)
    state.battle.renjin = {
        sourceInstanceId: self.instanceId,
        seq: ++state.eventSeq,
        sourceColors: instColors(self),
        ...(action.levels ? { levels: action.levels } : {}),
    }
    if (state.battle.directed) {
        state.battle.directed = false
        delete state.battle.directedTargetInstanceId
        delete state.battle.directedCoTargetInstanceId
        delete state.battle.directedMinLevel
        delete state.battle.directedOpponentLeftEffectId
        delete state.battle.directedByEffectIds
        delete state.battle.directedSeq
    }
    log(state, `${sourceName}：【連刃】相手は可能なら2体でブロックする。`)
}

// perRenjinDestroyedSpirit（BS31-X01-3）の解決形。破壊した体数は引数で運び、
// 解決時点でまだ破壊待機の体数ぶんだけ action を解決する（「残る」で戻った体は数えない）
const renjinDestroyedCountHandler: ActionHandler<"renjinDestroyedCount"> = (ctx, action) => {
    const { state, owner, self } = ctx
    // 再開時は数え直さない（バースト解決で破壊待機が解けた分まで減らさない。#1473）
    const count = action.remaining ?? action.destroyedSpiritIds.filter((id) => {
        const found = findSpiritAny(state, id)
        return found !== null && isTrashWaiting(found.inst)
    }).length
    for (let i = 0; i < count; i++) {
        ctx.resolve(action.action)
        if (state.pendingChoice && i + 1 < count) {
            // 途中でバースト等の選択待ちが立ったら、残り回数を同じ効果の続きとして積む（#1473。形は #1344 の F）
            pushSameEffectContinuation(state, [{
                kind: "action",
                selfInstanceId: self?.instanceId ?? null,
                actorPid: owner,
                action: { ...action, remaining: count - i - 1 },
            }])
            return
        }
        if (state.winner) return
    }
}

// perBattleOpponentLeft（BS34-X01-e4）の解決形。解決時点で発生源が場または破壊待機でLv条件を満たすなら、
// 消滅/破壊が有効な相手体数ぶんカードの効果エントリから action を引いて解決する（Q5727・Q5729・Q5730）
const battleOpponentLeftCountHandler: ActionHandler<"battleOpponentLeftCount"> = (ctx, action) => {
    const { state, owner } = ctx
    const source = findBattler(state.players[owner], action.sourceInstanceId)
    if (!source || source.waiting?.kind === "vanish" || source.waiting?.kind === "return") return
    const effect = getCard(source.cardId).effects.find((e) => e.id === action.effectId && e.kind === "battleWon" && e.perBattleOpponentLeft === true)
    if (!effect || effect.kind !== "battleWon" || !entryActive(state, owner, source, effect, currentLevel(source).level)) return
    const count = action.remaining ?? action.opponentIds.filter((id) => {
        const found = findSpiritAny(state, id)
        return action.alreadyCommitted ? (found === null || isTrashWaiting(found.inst)) : (found !== null && isTrashWaiting(found.inst))
    }).length
    for (let i = 0; i < count; i++) {
        ctx.resolve(effect.action)
        if (state.pendingChoice && i + 1 < count) {
            // 途中でバースト等の選択待ちが立ったら、残り回数を再開フレームに積む（#1343）
            pushResumeFrames(state, [{
                kind: "action",
                selfInstanceId: source.instanceId,
                actorPid: owner,
                action: { ...action, remaining: count - i - 1 },
                sourceCardId: source.cardId,
                sourceInstanceId: source.instanceId,
            }])
            return
        }
        if (state.winner) return
    }
}

const treatAsUnblockedHandler: ActionHandler<"treatAsUnblocked"> = (ctx, action) => {
    const { state, sourceName, self, owner } = ctx
    if (!state.battle) {
        log(state, `${sourceName}：バトル中ではないため何も起きなかった。`)
        return
    }
    if (action.attackerSideOnly && state.turnPlayer !== owner) {
        log(state, `${sourceName}：自分のスピリット/アルティメットがアタックしているバトルではないため何も起きなかった。`)
        return
    }
    const when = action.when ?? "always"
    // blockerBpBelowSelf は解決時に発生源とブロッカーで比べるので、発生源の個体を記録に残す
    const stored = typeof when === "object" && "blockerBpBelowSelf" in when ? (self ? { ...when, selfInstanceId: self.instanceId } : null) : when
    if (stored === null) return
    state.battle.treatAsUnblocked = [...(state.battle.treatAsUnblocked ?? []), stored]
    log(state, `${sourceName}：${treatAsUnblockedLabel(when)}`)
}

const handlers = {
    endBattle: endBattleHandler,
    funsaiOnBlock: funsaiOnBlockHandler,
    treatAsUnblocked: treatAsUnblockedHandler,
    renjin: renjinHandler,
    renjinDestroyedCount: renjinDestroyedCountHandler,
    battleOpponentLeftCount: battleOpponentLeftCountHandler,
    battleLoserCoresToVoid: battleLoserCoresToVoidHandler,
    endStepLock: endStepLockHandler,
    skipBpCompare: skipBpCompareHandler,
    extraAttackStep: extraAttackStepHandler,
    extraTurnSteps: extraTurnStepsHandler,
    swapOpponentSteps: swapOpponentStepsHandler,
    endAttackStep: endAttackStepHandler,
    endTurn: endTurnHandler,
    endAttackStepAfterBattle: endAttackStepAfterBattleHandler,
    swapBattler: swapBattlerHandler,
    lifeCrush: lifeCrushHandler,
    deployNexus: deployNexusHandler,
    directAttack: directAttackHandler,
    removeOneOfAnyType: removeOneOfAnyTypeHandler,
    queueWhenSummonedInternal: (ctx, action) => {
        if (ctx.self !== null) queueWhenSummoned(ctx.state, ctx.owner, ctx.self, ctx.sourceName, action.whenSummoned)
    },
    lifeCoresBySymbolDiff: lifeCoresBySymbolDiffHandler,
    negateContinuousMagicByName: negateContinuousMagicByNameHandler,
    summon: (ctx, action) => (action.from === "hand" ? summonFromHandFreeHandler(ctx, action) : summonBurstCardFreeHandler(ctx, action)),
} satisfies Partial<ActionRegistry>

export default handlers
