// バトル進行・配置系のアクションハンドラ（旧 resolveAction の switch から移設）。
// 本体は移設元と同一のロジックで、closure ローカルの参照だけを ctx からの分割代入に置き換えている。
import { targetableSpirits, targetableNexuses } from "../targeting"
import { canBeTargeted, isTrashWaiting } from "../../../../shared/rules/waiting"
import { finishSummonSequence } from "../summon"
import { queueWhenSummoned, whenSummonedApplies } from "../whenSummoned"
import { takeFromTrash, trashTakeableByEffect } from "../zones/trash"
import { flushSummonBatch } from "../summon"
import { resolveSummonRepeatPaid } from "./summonRepeat"
import { summonSurcharge } from "../../../../shared/cost"
import { lifeLossAllowed, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { summonFromHandFreeCandidateMatches } from "../summon"
import { normalReserveOf, soulCoreLeavesField } from "../soulCore"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import { summonBurstCardFreeHandler } from "./control"
import { placeDenial, summonDenial } from "../summonGate"
import { askSummonCores } from "../summonCores"
import { resolveFunsai } from "../keywords/funsai"
import type { CardInstance, EffectAction, EffectDef, PlayerId } from "../../type"
import { clearBattle, createInstance, draw, getCard, log, summonMinCores, opponentOf, pushResumeFrames, suspend, findBattler } from "../GameState"
import {
    attachBrave,
    bothSidesPids,
    destroyCombinedBrave,
    destroyCombinedBraves,
    detachBraveByEffect,
    detachBraveByOwnerChoice,
    returnCombinedBraveToHand,
    returnCombinedBraveToDeckBottom,
    returnNexusToHand,
    returnNexusToDeckBottom,
    returnSpiritToHand,
    returnSpiritToDeckBottom,
    destroyNexus,
    destroySpirit,
    emitEvent,
    findSpiritAny,
    resistanceAgainst,
    matchesFamilyFilter,
    fireCombinedAttackTrigger,
    fireFieldEventTriggers,
    fireSummonSequence,
    fireSummonTrigger,
    fireTrigger,
    instanceSymbolCount,
    fireNexusDeployed,
    countEffectCounter,
    pickEnemyCandidates,
    refreshSpirit,
    requestCardChoice,
    requestChoice,
    requestUpToChoice,
    requestActivationConfirm,
    resolveAction,
    resolveKoboOnBattleEnd,
    resolveTensho,
    summonFreeFromHandIndex,
    summonFreeFromTrashIndex,
    tryInteractiveTargetChoice,
    recordTimed,
} from "../EffectModules"
import {
    activeConstraints,
    bravesOf,
    cardHasColor,
    cardNameContains,
    currentLevel,
    effectActiveAtLevel,
    effectiveBp,
    hasGlobalConstraint,
    instBaseCost,
    instIsCombined,
    isInBattle,
    isTrashCardProtected,
    matchesBraveCondition,
    matchesCostFilter,
    matchesTarget,
    braveCombineOntoSelfCandidates,
    firesAs,
    headingRewritesOn,
    checkAuraCondition,
    directAttackFilterOf,
    mustBeAttackTargetIds,
    battlers,
} from "../../../../shared/rules"
import { matchesDirectedAttackFilter } from "../../../../shared/block"
import { flushBraveKeeps } from "../brave"
import { braveCombineCandidates } from "../../../../shared/summon"
import { effectiveCost } from "../RuleValidator"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { affectableBraves, destroyBraveHostCandidates, destroyableBravesOfHost, gateBraveTargets } from "../braveTargetGate"
import { redirectReentryId, settleOne } from "../designation"
import { countedAmount } from "../counted"
import { currentRecordScope, lastDestroyedCountOf, lastTargetsOf, recordDestroyedCount, recordMoved, recordTargets } from "../record"

const funsaiOnBlockHandler: ActionHandler<"funsaiOnBlock"> = (ctx) => {
    const { state, owner, self } = ctx
    if (self) resolveFunsai(state, owner, self)
}

const endBattleHandler: ActionHandler<"endBattle"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        if (!state.battle) {
            log(state, `${sourceName}：バトルが発生していないため終了できなかった。`)
            return
        }
        log(state, `${sourceName}によって、行っていたバトルはただちに終了した。`)
        const endBattleAttackerPid = state.turnPlayer
        const endBattleAttacker = findSpiritAny(state, state.battle.attackerInstanceId)
        resolveKoboOnBattleEnd(state, endBattleAttackerPid, endBattleAttacker?.inst)
        clearBattle(state)
        return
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
        soulCoreLeavesField(state.players[pid], inst)
        inst.cores = 0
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
    state.extraTurnStepsPending = true
    log(state, `${sourceName}：このターンのアタックステップ終了後に、コア・ドロー・リフレッシュ・メイン・アタックの各ステップを1回ずつ行う。`)
}

const endAttackStepHandler: ActionHandler<"endAttackStep"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 妖機妃ソール：破壊時に相手ターンのアタックステップを終了させる（onlyOpponentTurn）。
        // 既存の endAttackStepAfterBattle フラグ（forceEndTurnIfFlagged）をそのまま再利用する。
        if (action.onlyOpponentTurn === true && owner === state.turnPlayer) {
            log(state, `${sourceName}：自分のターンなので終了しない。`)
            return
        }
        if (state.phase !== "attack") {
            log(state, `${sourceName}：アタックステップではないため終了しない。`)
            return
        }
        state.endAttackStepAfterBattle = true
        log(state, `${sourceName}：このターンのアタックステップを終了する。`)
        return
}

const endAttackStepAfterBattleHandler: ActionHandler<"endAttackStepAfterBattle"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // バトル中のみ有効：フラグを立て、バトル終了直後にターン終了処理側で強制実行する
        if (!state.battle) {
            if (action.alsoOutsideBattle && state.phase === "attack") {
                if (action.ifOwnLifeAtMost === undefined) delete state.endAttackStepLifeCheck
                state.endAttackStepAfterBattle = true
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
        // 無条件の終了が先にも後にも1つあれば、条件つき（081）より優先する
        const unconditionalAlready = state.endAttackStepAfterBattle && !state.endAttackStepLifeCheck
        if (action.ifOwnLifeAtMost === undefined) delete state.endAttackStepLifeCheck
        else if (!unconditionalAlready) state.endAttackStepLifeCheck = { pid: owner, max: action.ifOwnLifeAtMost }
        state.endAttackStepAfterBattle = true
        log(
            state,
            `${sourceName}：このバトルが終了したとき、アタックステップを終了する。`,
        )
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
        const battleAttackerPid = state.turnPlayer
        const battleDefenderPid = opponentOf(battleAttackerPid)
        let swapSide: "attacker" | "blocker"
        let currentBattlerId: string
        if (owner === battleAttackerPid) {
            swapSide = "attacker"
            currentBattlerId = state.battle.attackerInstanceId
        } else if (owner === battleDefenderPid && state.battle.blockerInstanceId) {
            swapSide = "blocker"
            currentBattlerId = state.battle.blockerInstanceId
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
            if (swapSide === "attacker") {
                state.battle.attackerInstanceId = replacement.instanceId
            } else {
                state.battle.blockerInstanceId = replacement.instanceId
            }
            log(state, `${sourceName}：バトル中のスピリットを${getCard(replacement.cardId).name}と入れ替えた。`)
            return
        }
        const restedOwn = targetableSpirits(
            state,
            owner,
            (s) => s.isRested && s.instanceId !== currentBattlerId,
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
        if (swapSide === "attacker") {
            state.battle.attackerInstanceId = best.instanceId
        } else {
            state.battle.blockerInstanceId = best.instanceId
        }
        log(state, `${sourceName}：バトル中のスピリットを${getCard(best.cardId).name}と入れ替えた。`)
        return
}

const lifeCrushHandler: ActionHandler<"lifeCrush"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 相手のライフのコアをリザーブへ（doTakeLife と同様の処理）。ライフ0以下で勝敗が決まる
        const player = state.players[opp]
        // countCounter指定時はcount×EffectCounterの値を個数として使う（BS08メテオストーム）
        const count = action.countCounter !== undefined ? countedAmount(state, owner, self, action.count ?? 1, action.countCounter, srcType, action.countMax) : action.count
        if (count <= 0) {
            log(state, `${sourceName}：カウントが0のため発動しなかった。`)
            return
        }
        // neverZero（BS16-X04魁の覇王ミブロック・ブレイヴァー）は、この効果自身によっては0にしない
        const dealt = lifeLossAllowed(state, { pid: opp, amount: Math.min(count, player.life), cause: "effect", actorPid: owner, sourceType: srcType, sourceInstance: self ?? undefined, floor: action.neverZero ? 1 : 0 })
        if (dealt === 0) {
            log(state, `${sourceName}：${player.name}のライフはこれ以上減らせなかった。`)
            return
        }
        player.life -= dealt
        recordLifeLoss(state, opp, dealt, self, "effect")
        // dest:"trash" はトラッシュ行き（リザーブと違い、そのままでは再利用されない。BS08機神獣インフェニット・ヴォルスLv3）
        // dest:"void" はボイド行き（ゲームから完全に取り除く。BS15-027虚天帝ホウオウガ）
        if (action.dest === "trash") player.trashCores += dealt
        else if (action.dest !== "void") player.reserve += dealt
        log(
            state,
            `${sourceName}：${player.name}のライフからコア${dealt}個を${action.dest === "trash" ? "トラッシュ" : action.dest === "void" ? "ボイド" : "リザーブ"}に置いた。（残りライフ${player.life}）`,
        )
        if (dealt > 0) emitEvent(state, { type: "lifeDamage", pid: opp, amount: dealt })
        if (player.life <= 0 && !state.winner) {
            if (settleLifeZero(state, opp) === "saved") {
                fireFieldEventTriggers(state, opp, "ownLifeDamaged", undefined, undefined, undefined, undefined, srcType !== undefined ? { causeType: srcType, lifeReduced: dealt } : { lifeReduced: dealt }, undefined, undefined, undefined, true)
                fireFieldEventTriggers(state, owner, "opponentLifeDamaged")
                fireFieldEventTriggers(state, opp, "ownLifeLost")
            }
        } else if (dealt > 0) {
            // 相手（opp）から見て「相手（owner）によって自分のライフが減らされたとき」に該当（命の果実）
            fireFieldEventTriggers(state, opp, "ownLifeDamaged", undefined, undefined, undefined, undefined, srcType !== undefined ? { causeType: srcType, lifeReduced: dealt } : { lifeReduced: dealt }, undefined, undefined, undefined, true)
            fireFieldEventTriggers(state, owner, "opponentLifeDamaged")
            fireFieldEventTriggers(state, opp, "ownLifeLost")
            // アルティメットの効果によるライフ減少も同じ出来事で流す（BS28-X06。主体がアルティメットなので subjectFilter.kinds に ultimate を書いたエントリだけが反応する）
            if ((srcType === "spirit" || srcType === "ultimate") && self) fireFieldEventTriggers(state, owner, "ownSpiritReducedLife", { pid: owner, inst: self })
            if ((srcType === "spirit" || srcType === "ultimate") && self && !state.winner) fireTrigger(state, owner, self, "onLifeReduced")
        }
        return
}

const deployNexusHandler: ActionHandler<"deployNexus"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 手札またはトラッシュから、指定色いずれかのネクサスカード1枚をコストを支払わずに
        // 自分のフィールドに配置する（スコルピード／白虎ハック／黒虎クロン。
        // 本来は「できる」＝任意発動だが、自動処理では常に発動する簡略化。
        // interactiveTargets時は選択式（選択者=使用者。cardZoneはfromに応じてhand/trash）
        const player = state.players[owner]
        const isMatch = (cardId: string, zone: "hand" | "trash" = action.from): boolean => {
            const c = getCard(cardId)
            // colors 省略時は色を問わない（SD02-006 鼬の暗殺者ウィゼーブ）
            if (c.type !== "nexus" || placeDenial(cardId, false) !== null) return false
            if (zone === "trash" && !trashTakeableByEffect(state, cardId)) return false
            if (action.nameContains !== undefined && !c.name.includes(action.nameContains)) return false
            return action.colors === undefined || action.colors.some((col) => cardHasColor(c, col))
        }
        // 置くコアの選択待ちを立てたら true（all は1枚ずつ聞くので、待ちが立ったらそこで止める）
        const deployFromIndex = (idx: number, placeCores?: number, zoneOverride?: "hand" | "trash"): boolean => {
            const zone = zoneOverride ?? action.pendingZone ?? action.from
            const zoneCards = zone === "hand" ? player.hand : player.trashCards
            const cardId = zoneCards[idx]
            if (cardId === undefined) {
                log(state, `${sourceName}：対象がいなかった。`)
                return false
            }
            if (placeCores === undefined && askSummonCores(state, owner, getCard(cardId), 0, { ...action, deployIndex: idx })) return true
            if (zone === "hand") zoneCards.splice(idx, 1)
            else if (takeFromTrash(state, owner, idx, "effect") === null) return false
            const maintain = placeCores ?? summonMinCores(state, owner, getCard(cardId))
            // 選んだ数はリザーブから置く。選ばない経路は従来どおり（リザーブを減らさない）
            if (placeCores !== undefined) player.reserve -= placeCores
            const inst = createInstance(cardId, state.turn, maintain)
            player.field.nexuses.push(inst)
            log(
                state,
                `${player.name}は${sourceName}の効果で、${zone === "hand" ? "手札" : "トラッシュ"}から${getCard(cardId).name}をコストを支払わずに配置した。`,
            )
            fireNexusDeployed(state, owner, inst)
            return false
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
        return { ...rest, count: countedAmount(state, owner, self, rawAction.count ?? 1, countCounter, srcType), chooseEach: true }
    })()
    if (rawAction.countCounter !== undefined && action.count === 0) return
        // 老賢樹トレントン／竜戦車アースガルド：自分の手札にある条件（colorFilter一致／
        // sameFamilyAsSelf=selfと系統1つ以上共通）を満たすスピリットカードのうちコスト最大の1枚
        // （同コストは手札の先頭側）を、コストを支払わずに召喚する（プレイヤー選択の決定的簡略化）。
        // interactiveTargets時は選択式（選択者=使用者。cardZone:"hand"）。
        // この効果で召喚されたスピリットの onSummon 効果は発揮されないため、fireTrigger を呼ばず
        // 直接 createInstance → push する（summonFreeFromHandIndex に共通化）
        const player = state.players[owner]
        const pairUsed = [...(action.namePairUsed ?? [])]
        const matchesCardId = (candidateId: string, zone: "hand" | "trash" = "hand"): boolean =>
            summonFromHandFreeCandidateMatches(state, owner, self, action.namePair ? { ...action, namePairUsed: pairUsed } : action, candidateId, zone)
        const usePairName = (cardId: string | undefined): void => {
            const name = cardId === undefined ? undefined : action.namePair?.find((n) => !pairUsed.includes(n) && getCard(cardId).name.includes(n))
            if (name !== undefined) pairUsed.push(name)
        }
        const pairState = (): { namePairUsed?: string[] } => (action.namePair ? { namePairUsed: [...pairUsed] } : {})
        // summonFreeFromHandIndex へ渡す追加指定（コストを支払う／召喚時効果を発揮させない／
        // フィールドのコアからの支払い指定）
        const summonOpts = {
            ...(action.payCost ? { payCost: action.payCost } : {}),
            ...(action.payCost && action.costPaidAsIfCounter !== undefined ? { paidAsIf: countEffectCounter(state, owner, self, action.costPaidAsIfCounter) } : {}),
            ...(action.skipOnSummon ? { skipOnSummon: action.skipOnSummon } : {}),
            ...(action.destroyAtBattleEnd ? { destroyAtBattleEnd: true as const } : {}),
            ...(action.payCost && ctx.paySources ? { paySources: ctx.paySources } : {}),
            ...(action.reserveOnly ? { reserveOnly: true as const } : {}),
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
        const finishBraveSummon = (handIndex: number, combineTargetInstanceId?: string): void => {
            // thenDraw（X005R北斗七星龍ジーク・アポロドラゴン）：実際に召喚できたときだけ引く。
            // summonFreeFromHandIndexは不発時に手札を消費しないので、手札枚数の増減で成否を判定する
            const beforeHandLen = player.hand.length
            const summonedCardId = player.hand[handIndex]
            if (action.costBudget !== undefined && summonedCardId !== undefined) budgetSpent += getCard(summonedCardId).cost
            summonFreeFromHandIndex(state, owner, sourceName, handIndex, action.skipTensho, {
                ...summonOpts,
                ...(combineTargetInstanceId !== undefined ? { braveTargetInstanceId: combineTargetInstanceId } : {}),
            })
            // 「この効果で〜が召喚されたとき」（SJ13-02）を後続の if cond.last で読めるようにする。
            // コアの数の待ちで中断しても召喚は再開後に必ず成立するので、ここで記録する
            if (summonedCardId !== undefined && (player.hand.length < beforeHandLen || state.pendingChoice)) recordMoved(state, [summonedCardId])
            // whenSummoned：召喚できた同期の場合だけ、召喚時と同じ列へ並べる。追加コストの待ちで中断した召喚は、再開後に並べる
            const whenSummoned = action.whenSummoned
            if (whenSummoned !== undefined && summonedCardId !== undefined && self !== null && !state.winner && whenSummonedApplies(whenSummoned, summonedCardId)) {
                if (player.hand.length < beforeHandLen) queueWhenSummoned(state, owner, self, sourceName, whenSummoned)
                else if (state.pendingChoice) {
                    pushResumeFrames(state, [{ kind: "action" as const, selfInstanceId: self.instanceId, action: { type: "if" as const, cond: { last: whenSummoned.familyFilter !== undefined ? { family: whenSummoned.familyFilter } : {} }, then: { type: "queueWhenSummonedInternal" as const, whenSummoned } }, actorPid: owner }])
                }
            }
            if (state.pendingChoice && player.hand.length === beforeHandLen) {
                // 置くコアの数の待ちで中断した。召喚は再開後に成立するので、続き（ドロー・次の1枚）を後ろに積む
                const { combineHandIndex: _idx, ...rest } = action
                const frames: EffectAction[] = [
                    ...(action.thenDraw ? [{ type: "draw" as const, count: action.thenDraw }] : []),
                    ...(action.repeatWhileChosen ? [{ ...rest, ...(action.costBudget !== undefined ? { costBudgetSpent: budgetSpent } : {}) }] : []),
                ]
                pushResumeFrames(state, frames.map((a) => ({ kind: "action" as const, selfInstanceId: self?.instanceId ?? null, action: a, actorPid: owner })))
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
                finishBraveSummon(handIndex, combineCandidates[0])
                return
            }
            // spiritStateOnly（BS12-005星角獣ユニゴーント）：合体先を選ばせず、必ずスピリット状態で出す
            if (action.spiritStateOnly) {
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
                finishBraveSummon(handIndex, hostId)
                return
            }
            // combineToSelf（BS11-020 陰陽ヤマセミ）：合体先は発生源自身に固定なので選ばせない。
            // 合体条件を満たさないときは合体させず、スピリット状態で召喚する
            if (action.combineToSelf) {
                const toSelf = self && combineCandidates.includes(self.instanceId) ? self.instanceId : undefined
                finishBraveSummon(handIndex, toSelf)
                return
            }
            if (!state.interactiveTargets || combineCandidates.length === 0) {
                finishBraveSummon(handIndex)
                return
            }
            const { combineHandIndex: _resumeIdx, ...restForCombine } = action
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
        function askNextRepeatBrave(): void {
            const indices: number[] = []
            for (let i = 0; i < player.hand.length; i++) {
                if (!matchesCardId(player.hand[i]!)) continue
                if (budgetLeft() !== undefined && getCard(player.hand[i]!).cost > budgetLeft()!) continue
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
                    { ...actionForNext, ...(action.costBudget !== undefined ? { costBudgetSpent: budgetSpent } : {}) },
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
                pushResumeFrames(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: next }])
                return true
            }
            // alsoFrom:"trash"：手札とトラッシュの合計でcount枚まで、1枚ずつどちらの場所かを選べる（X05）
            if (action.alsoFrom === "trash") {
                // 同時の召喚なので、1枚目の【転召】などで途中から手札・トラッシュに来たカードは選べない（COST_MODEL §11。part762）。
                // 位置は末尾に追加されるので、始めた時点の枚数より前の位置だけを候補にする
                const bounds = { ...(action.zoneBounds ?? { hand: player.hand.length, trash: player.trashCards.length }) }
                const matchesTrashId = (candidateId: string): boolean =>
                    !isTrashCardProtected(candidateId, state) && matchesCardId(candidateId, "trash")
                const requestZone = (zone: "hand" | "trash", remaining: number): void => {
                    const idxs: number[] = []
                    if (zone === "hand") {
                        for (let i = 0; i < Math.min(bounds.hand, player.hand.length); i++) if (matchesCardId(player.hand[i]!)) idxs.push(i)
                    } else {
                        for (let i = 0; i < Math.min(bounds.trash, player.trashCards.length); i++) {
                            const id = player.trashCards[i]
                            if (id !== undefined && matchesTrashId(id)) idxs.push(i)
                        }
                    }
                    if (idxs.length === 0) {
                        askPick(remaining)
                        return
                    }
                    requestCardChoice(
                        state,
                        owner,
                        `${sourceName}：召喚する${zone === "hand" ? "手札" : "トラッシュ"}のカードを選んでください（あと${remaining}枚まで）`,
                        zone,
                        idxs,
                        true,
                        { ...action, count: remaining, pendingZone: zone, zoneBounds: bounds, ...pairState() },
                        self,
                        true,
                    )
                }
                function askPick(remaining: number): void {
                    if (remaining <= 0) return
                    if (!state.interactiveTargets) {
                        let left = remaining
                        while (left > 0) {
                            let bestZone: "hand" | "trash" | null = null
                            let bestIdx = -1
                            let bestCost = -1
                            for (let i = 0; i < Math.min(bounds.hand, player.hand.length); i++) {
                                if (!matchesCardId(player.hand[i]!)) continue
                                const cost = getCard(player.hand[i]!).cost
                                if (cost > bestCost) {
                                    bestCost = cost
                                    bestIdx = i
                                    bestZone = "hand"
                                }
                            }
                            for (let i = 0; i < Math.min(bounds.trash, player.trashCards.length); i++) {
                                const id = player.trashCards[i]
                                if (id === undefined || !matchesTrashId(id)) continue
                                const cost = getCard(id).cost
                                if (cost > bestCost) {
                                    bestCost = cost
                                    bestIdx = i
                                    bestZone = "trash"
                                }
                            }
                            if (bestZone === null) break
                            usePairName(bestZone === "hand" ? player.hand[bestIdx] : player.trashCards[bestIdx])
                            if (bestZone === "hand") summonFreeFromHandIndex(state, owner, sourceName, bestIdx, action.skipTensho, summonOpts)
                            else summonFreeFromTrashIndex(state, owner, sourceName, bestIdx, summonOpts)
                            bounds[bestZone]--
                            left--
                            if (state.winner) return
                        }
                        return
                    }
                    const handIdxs: number[] = []
                    for (let i = 0; i < Math.min(bounds.hand, player.hand.length); i++) if (matchesCardId(player.hand[i]!)) handIdxs.push(i)
                    const trashIdxs: number[] = []
                    for (let i = 0; i < Math.min(bounds.trash, player.trashCards.length); i++) {
                        const id = player.trashCards[i]
                        if (id !== undefined && matchesTrashId(id)) trashIdxs.push(i)
                    }
                    if (handIdxs.length === 0 && trashIdxs.length === 0) return
                    if (handIdxs.length > 0 && trashIdxs.length > 0) {
                        suspend(state, {
                            pid: owner,
                            kind: "option",
                            prompt: `${sourceName}：召喚するカードを手札／トラッシュのどちらから選びますか（あと${remaining}枚まで。選ばない場合は終了します）`,
                            candidates: [],
                            options: ["手札から選ぶ", "トラッシュから選ぶ"],
                            optional: true,
                            action: { ...action, count: remaining, zoneBounds: bounds, ...pairState() },
                            selfInstanceId: self ? self.instanceId : null,
                        })
                        return
                    }
                    requestZone(handIdxs.length > 0 ? "hand" : "trash", remaining)
                }
                if (chosenCardIndex !== undefined) {
                    usePairName(action.pendingZone === "trash" ? player.trashCards[chosenCardIndex] : player.hand[chosenCardIndex])
                    if (action.pendingZone === "trash") summonFreeFromTrashIndex(state, owner, sourceName, chosenCardIndex, summonOpts)
                    else summonFreeFromHandIndex(state, owner, sourceName, chosenCardIndex, action.skipTensho, summonOpts)
                    bounds[action.pendingZone === "trash" ? "trash" : "hand"]--
                    if (state.winner) return
                    if (resumeAfterPending({ ...action, count: action.count - 1, zoneBounds: bounds, ...pairState() })) return
                    askPick(action.count - 1)
                    return
                }
                if (chosenOption !== undefined) {
                    requestZone(chosenOption === "トラッシュから選ぶ" ? "trash" : "hand", action.count)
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
                player.hand.some((cardId) => matchesCardId(cardId) && getCard(cardId).cost === instBaseCost(s)),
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

const summonBatchPaidInternalHandler: ActionHandler<"summonBatchPaidInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    const matchesCardId = (candidateId: string): boolean => {
        const candidate = getCard(candidateId)
        if (candidate.type !== "spirit") return false
        if (action.familyFilter !== undefined) {
            const wanted = Array.isArray(action.familyFilter) ? action.familyFilter : [action.familyFilter]
            if (!wanted.some((f) => candidate.family.includes(f))) return false
        }
        const cf = action.costFilter
        if (!matchesCostFilter(candidate.cost, typeof cf === "number" ? { in: [cf] } : cf)) return false
        return summonDenial(state, { pid: owner, cardId: candidateId, from: "hand", cause: "effect", paid: true }) === null
    }
    resolveSummonRepeatPaid(ctx, action, matchesCardId)
}

// 【転召】の対象選択で中断した召喚の続き（cards.jsonには書かない内部専用）。
// GameEngine が pendingChoice.queue へ積み、選択の解決後にここで召喚時効果以降へ合流する
const summonSequenceHandler: ActionHandler<"summonSequence"> = (ctx, action) => {
    const { state, owner, self } = ctx
    if (!self) return
    // triggerOnly：召喚時と「召喚されたとき」の列が止まったあと、召喚時だけを再開する
    if (action.tail) finishSummonSequence(state, owner, self, action.tail)
    else if (action.triggerOnly) fireSummonTrigger(state, owner, self, action.byFushi === true, undefined, action.byBurst === true)
    else fireSummonSequence(state, owner, self, action.byFushi === true)
}

const summonBatchFlushHandler: ActionHandler<"summonBatchFlush"> = (ctx) => {
    flushSummonBatch(ctx.state, ctx.owner)
}


// 相手の合体スピリットの**ブレイヴだけ**を破壊する（BRAVE.md §6.5。BS11-014／BS11-016）。
// ホストは無傷で場に残る。どのホストのブレイヴを壊すかは**効果の使用者**が選ぶ
const destroyBraveHandler: ActionHandler<"destroyBrave"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId, destroyContext } = ctx
    // side:"own"（X07「このブレイヴを破壊することで」の支払い）：発生源＝合体スピリット（self はホスト）に
    // 合体している、カードID一致のブレイヴ1つだけを破壊する。ホストは残る（BRAVE.md §6.5）
    if (action.side === "own") {
        if (!self) {
            log(state, `${sourceName}：発揮する対象がいなかった。`)
            return
        }
        const brave = bravesOf(state.players[owner], self).find((b) => b.cardId === action.cardId)
        if (!brave) {
            log(state, `${sourceName}：破壊するブレイヴが合体していなかった。`)
            return
        }
        destroyCombinedBrave(state, owner, self, brave, destroyContext)
        return
    }
    const oppPlayer = state.players[opp]
    // recordHost（BS28-083）で then が読むのは、このハンドラに入ったときの枠（pay の枠）。
    // 選択の中断で recordScope が変わる場合があるため、入り口の枠を控えておく
    const entryScope = currentRecordScope(state)
    recordDestroyedCount(state, 0)
    const scope = action.allHosts ? "area" : "targeted"
    const braveFilter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
    if (braveFilter === SELF_REQUIRED) return
    // side:"both"（BS25-016「合体スピリットのブレイヴすべて」）は allHosts と併用する
    const pids: PlayerId[] = action.side === "both" ? [owner, opp] : [opp]
    const candidates = (host: CardInstance, pid: PlayerId): CardInstance[] => destroyableBravesOfHost(ctx, host, scope, braveFilter, pid)
    const hosts = destroyBraveHostCandidates(ctx, scope, braveFilter, undefined, action.hostKinds)
    if (hosts.length === 0 && (action.side !== "both" || destroyBraveHostCandidates(ctx, scope, braveFilter, owner, action.hostKinds).length === 0)) {
        log(state, `${sourceName}：ブレイヴを破壊できる相手の合体スピリットがいなかった。`)
        return
    }
    // allHosts（BS11-016 邪眼皇ゼナス＝「合体スピリットすべてのブレイヴ1つずつ」）
    if (action.allHosts) {
        // 1つの効果で破壊するので同時破壊（PENDING_STATE §3 C8）
        const targets: { pid: PlayerId; host: CardInstance; brave: CardInstance }[] = []
        for (const pid of pids) {
            for (const host of destroyBraveHostCandidates(ctx, scope, braveFilter, pid, action.hostKinds)) {
                const picked = action.allBraves ? candidates(host, pid) : candidates(host, pid).slice(0, 1)
                const passed = picked.length > 0 ? gateBraveTargets(ctx, pid, host, picked, "destroy", scope, action) : []
                if (state.pendingChoice || state.winner) return
                for (const brave of passed ?? []) targets.push({ pid, host, brave })
            }
        }
        for (const pid of pids) {
            destroyCombinedBraves(state, pid, targets.filter((t) => t.pid === pid).map(({ host, brave }) => ({ host, brave })), destroyContext)
        }
        return
    }
    // 対象指定（選択の再開）→ そのホストのブレイヴを壊す。手札を払って受けない確認から戻るときはブレイヴの id が来ることもある
    if (action.side === "both") {
        log(state, `${sourceName}：両陣営から1体選ぶブレイヴの破壊は未対応のため発揮しなかった。`)
        return
    }
    const chosen = targetInstanceId !== undefined ? hosts.find((h) => h.instanceId === targetInstanceId || bravesOf(oppPlayer, h).some((b) => b.instanceId === targetInstanceId)) : undefined
    if (chosen === undefined && targetInstanceId === undefined && state.interactiveTargets && hosts.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：ブレイヴを破壊する相手の合体スピリットを選んでください`,
            hosts.map((h) => h.instanceId),
            false,
            action,
            self,
        )
        return
    }
    const host = chosen ?? hosts[0]
    if (!host) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const options = candidates(host, opp)
    // allBraves（BS28-008／BS28-013「合体スピリット1体のブレイヴすべて」）：
    // ブレイヴを選ばせず、そのホストの破壊できるブレイヴすべてを1回の破壊で同時に壊す
    if (action.allBraves) {
        const passed = options.length > 0 ? gateBraveTargets(ctx, opp, host, options, "destroy", scope, action) : []
        if (state.pendingChoice || state.winner) return
        if (passed && passed.length > 0) {
            destroyCombinedBraves(state, opp, passed.map((brave) => ({ host, brave })), destroyContext)
        } else {
            log(state, `${sourceName}：対象がいなかった。`)
        }
        return
    }
    // 対象にできるブレイヴが2つ以上なら使用者が選ぶ。再開時は targetInstanceId がそのブレイヴ
    const picked = options.find((b) => b.instanceId === targetInstanceId)
    if (picked === undefined && options.length >= 2 && state.interactiveTargets) {
        requestChoice(state, owner, `${sourceName}：破壊するブレイヴを選んでください`, options.map((b) => b.instanceId), false, action, self)
        return
    }
    const brave = picked ?? options[0]
    if (!brave) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const passed = gateBraveTargets(ctx, opp, host, [brave], "destroy", scope, action)
    if (passed?.[0]) {
        destroyCombinedBrave(state, opp, host, passed[0], destroyContext)
        // recordHost（BS28-083）：破壊が成立したときだけ、そのホストを recordTargets に残す。then 側は timedEffect target:"lastTargets" で読む。
        // 選択の中断で recordScope が変わっている場合があるため、破壊数とホストを入り口の枠へ書き直す（pay の then が読むのは入り口の枠）
        if (action.recordHost === true && lastDestroyedCountOf(state) >= 1) {
            recordDestroyedCount(state, lastDestroyedCountOf(state), entryScope)
            recordTargets(state, [host.instanceId], entryScope)
        }
    }
}

// 効果による合体（BRAVE.md §12.5.2。BS11-078 ブレイヴフラッシュ）。
// スピリット状態のブレイヴを選び、合体先のスピリットを選んで合体させる。
// メインステップの任意合体（GameAction "combineBrave"）とは別の入口で、タイミング制限はマジック側が持つ
// 器AG：【神速】を持つ自分のスピリットが召喚されたとき、バトルしていないスピリット状態のこのブレイヴ（self）を
// 回復させ、その召喚されたスピリット（targetInstanceId＝fieldEventのイベント対象）に合体できる。
// **回復と合体はセット**（BS13_PLAN.md §1 #16）：合体できないならselfは回復もしない
const refreshSelfBraveThenCombineHandler: ActionHandler<"refreshSelfBraveThenCombine"> = (ctx) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    if (!self) {
        log(state, `${sourceName}：発揮する対象がいなかった。`)
        return
    }
    const player = state.players[owner]
    // selfがスピリット状態（field.spiritsにいる）でなければ対象外（既に合体済み等）
    if (!player.field.spirits.some((sp) => sp.instanceId === self.instanceId)) return
    if (isInBattle(state, self)) return
    const host = targetInstanceId !== undefined ? battlers(player).find((sp) => sp.instanceId === targetInstanceId) : undefined
    if (!host || !braveCombineCandidates(state, owner, self.cardId).includes(host.instanceId)) {
        return
    }
    // 「回復させ、合体できる」は両方か、どちらもしない（CONJUNCTION。2026-10-16）
    if (self.isRested && !refreshSpirit(state, owner, self, "brave")) {
        log(state, `${sourceName}：回復できないため合体しなかった。`)
        return
    }
    attachBrave(state, owner, host, self)
}

const combineOwnBraveHandler: ActionHandler<"combineOwnBrave"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const player = state.players[owner]

    // hostSelf：合体先を発生源自身に固定する（BS13-007豹竜パンドランサー：「自分のスピリット状態の
    // ブレイヴ1体と合体できる」）。host選択を省き、発生源に合体できるブレイヴだけを選ばせる
    if (action.hostSelf) {
        if (!self) {
            log(state, `${sourceName}：合体先がいなかった。`)
            return
        }
        const braves = braveCombineOntoSelfCandidates(state, owner, self).filter((b) => canBeTargeted(state, b))
        if (braves.length === 0) {
            log(state, `${sourceName}：合体できるスピリット状態のブレイヴがいなかった。`)
            return
        }
        const brave =
            (targetInstanceId !== undefined ? braves.find((b) => b.instanceId === targetInstanceId) : undefined) ??
            (state.interactiveTargets && braves.length >= 2
                ? undefined
                : braves[0]!)
        if (!brave) {
            requestChoice(
                state,
                owner,
                `${sourceName}：合体させるブレイヴを選んでください`,
                braves.map((b) => b.instanceId),
                false,
                action,
                self,
            )
            return
        }
        attachBrave(state, owner, self, brave)
        if (action.thenFireWhileCombinedTrigger && !state.pendingChoice) {
            fireCombinedAttackTrigger(state, owner, self, action.thenFireWhileCombinedTrigger)
        }
        return
    }

    // 合体先の選択から再開（ブレイヴは既に選んである）
    if (action.chosenBraveInstanceId !== undefined) {
        const brave = player.field.spirits.find((sp) => sp.instanceId === action.chosenBraveInstanceId)
        const host = battlers(player).find((sp) => sp.instanceId === targetInstanceId)
        if (brave && host) attachBrave(state, owner, host, brave)
        return
    }

    // スピリット状態のブレイヴ（合体中のブレイヴは field.spirits にいない）。
    // 合体先の候補が1つも無いブレイヴは選ばせない
    const braves = targetableSpirits(
        state,
        owner,
        (sp) =>
            getCard(sp.cardId).type === "brave" &&
            (sp.braveRefs ?? []).length === 0 &&
            braveCombineCandidates(state, owner, sp.cardId).length > 0,
    )
    if (braves.length === 0) {
        log(state, `${sourceName}：合体させられるスピリット状態のブレイヴがいなかった。`)
        return
    }
    if (state.interactiveTargets && braves.length >= 2 && targetInstanceId === undefined) {
        requestChoice(
            state,
            owner,
            `${sourceName}：合体させるブレイヴを選んでください`,
            braves.map((b) => b.instanceId),
            false,
            action,
            self,
        )
        return
    }
    const brave = (targetInstanceId !== undefined ? braves.find((b) => b.instanceId === targetInstanceId) : undefined) ?? braves[0]!
    // スピリット状態のブレイヴは他のブレイヴの合体先にもなれる（BS13-049イリテバン）ので、
    // 候補には自分自身が混ざる。自分自身とは合体できないので外す
    const open = new Set(targetableSpirits(state, owner).map((s) => s.instanceId))
    const hosts = braveCombineCandidates(state, owner, brave.cardId).filter((id) => id !== brave.instanceId && open.has(id))
    if (state.interactiveTargets && hosts.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(brave.cardId).name}を合体させるスピリットを選んでください`,
            hosts,
            false,
            { ...action, chosenBraveInstanceId: brave.instanceId },
            self,
        )
        return
    }
    const host = battlers(player).find((sp) => sp.instanceId === hosts[0])
    if (!host) {
        log(state, `${sourceName}：合体させられるスピリットがいなかった。`)
        return
    }
    attachBrave(state, owner, host, brave)
}

// 器G：自分のスピリット状態のブレイヴ／自分の合体スピリットのブレイヴ（発生源自身を含む）が持つ
// 『このスピリットの合体アタック時』効果を、カード1枚単位で借りて発揮する（BS13-049イリテバン【合体時】）。
// 借りるエントリは triggered（『アタック時』）と constraint（canDirectAttack。BS20-058 等の指定アタック）。
// 「このスピリット」は発揮する側（self）を指すため、借りた効果はselfのレベルで判定しselfへ渡す
// （docs/design/BRAVE.md §12。2026-09-07/08 ユーザー確認）
const borrowCombinedAttackEffectHandler: ActionHandler<"borrowCombinedAttackEffect"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId, chosenOption } = ctx
    if (!self) {
        log(state, `${sourceName}：発揮する対象がいなかった。`)
        return
    }
    const player = state.players[owner]
    const level = currentLevel(self).level
    type BorrowEntry = Extract<EffectDef, { kind: "triggered" }> | Extract<EffectDef, { kind: "constraint" }>
    // 借りる元のカード1枚の、『』の見出し1つ（separateEffect で区切ったグループ）と、そのグループが持つ借りるエントリ（effects の順）
    type Candidate = { inst: CardInstance; effects: BorrowEntry[] }
    const isSeparateEffect = (effect: EffectDef): boolean => (effect.kind === "triggered" || effect.kind === "constraint") && effect.separateEffect === true
    const candidates: Candidate[] = []
    const isBorrowable = (effect: EffectDef, rewrites: ReturnType<typeof headingRewritesOn>): effect is BorrowEntry => {
        if (effect.kind === "triggered") {
            return effect.whileCombined === true && firesAs(effect, rewrites).includes("attack")
        }
        return effect.kind === "constraint" && effect.whileCombined === true && effect.constraint.type === "canDirectAttack"
    }
    // 見出し（書き換えを足したもの）が『アタック時』の【合体時】エントリ。結果連動型（BPを比べ破壊したとき 等）も含む（#505）。
    // 書き換えは持っている個体（スピリット状態のブレイヴ自身／合体先のホスト）に掛かっているものを見る
    // 見出しごとに区切ってから借りる。区切りの外側にある効果（別の見出しのエントリ）は、同じカードでも別の候補になる
    const collect = (inst: CardInstance, holder: CardInstance): void => {
        const rewrites = headingRewritesOn(state, owner, holder)
        const groups: EffectDef[][] = []
        getCard(inst.cardId).effects.forEach((effect, i) => {
            if (i === 0 || isSeparateEffect(effect)) groups.push([])
            groups[groups.length - 1]!.push(effect)
        })
        for (const group of groups) {
            const effects: BorrowEntry[] = []
            for (const effect of group) {
                if (!isBorrowable(effect, rewrites)) continue
                if (!effectActiveAtLevel(effect.levels, level)) continue
                effects.push(effect)
            }
            if (effects.length > 0) candidates.push({ inst, effects })
        }
    }
    // 自分のスピリット状態のブレイヴ
    for (const sp of player.field.spirits) {
        if (getCard(sp.cardId).type === "brave") collect(sp, sp)
    }
    // 自分の合体スピリットのブレイヴ（発生源自身が合体しているホストも含むため、
    // イリテバン自身がここで拾われる＝2026-09-07 ユーザー確認）
    for (const host of battlers(player)) {
        for (const brave of bravesOf(player, host)) collect(brave, host)
    }
    // 「自身を選ぶ」＝候補の中に、この借用アクション自身と同じ種類（type:"borrowCombinedAttackEffect"）の
    // エントリを持つカードが含まれる場合（イリテバン自身がこの効果のエントリを持つため候補に入る）。
    // 選ぶと同じ効果がもう1回発揮される（2026-09-08ユーザー確認）が、**2回まで**で止める
    // （再帰的にまた自身を選べてしまうと無限に連鎖するため。BS13-049）
    const isSelfBorrow = (c: Candidate): boolean => c.effects.some((e) => e.kind === "triggered" && e.action.type === "borrowCombinedAttackEffect")
    const effectiveCandidates = self.borrowedAttackEffectOnce
        ? candidates.filter((c) => !isSelfBorrow(c))
        : candidates
    if (effectiveCandidates.length === 0) {
        log(state, `${sourceName}：借りられる『合体アタック時』効果がなかった。`)
        return
    }
    // 「発揮できる」は確認式（SEMANTICS_AUDIT §3 の一般則）。借りる元があるときだけ、選ぶ前に1回聞く
    // 自身しか候補が無い（借りても何も起きない）ときは聞かない
    if (state.interactiveTargets && !action.confirmed && effectiveCandidates.some((c) => !isSelfBorrow(c))) {
        requestActivationConfirm(state, owner, `${sourceName}：『合体アタック時』効果を借りて発揮しますか？`, { type: "borrowCombinedAttackEffect", confirmed: true }, self)
        return
    }
    const fire = (chosen: Candidate): void => {
        log(state, `${player.name}は${sourceName}の効果として、${getCard(chosen.inst.cardId).name}の効果を借りて発揮した。`)
        const wasSelfBorrow = isSelfBorrow(chosen)
        if (wasSelfBorrow) self.borrowedAttackEffectOnce = true
        const actions: EffectAction[] = []
        for (const entry of chosen.effects) {
            if (entry.kind === "constraint") {
                if (entry.constraint.type !== "canDirectAttack") continue
                actions.push({ type: "directAttack", constraint: entry.constraint, ...(entry.condition !== undefined ? { condition: entry.condition } : {}) })
                continue
            }
            // 結果連動型（アタック宣言の後に起きる出来事で発揮する）は、このバトルの間エントリごと与え、出来事が起きたら発揮する
            // （2026-11-13 ユーザー確認。BRAVE.md §12.4。#505）
            if (!wasSelfBorrow && entry.trigger !== "onAttack" && entry.trigger !== "onBlock") {
                recordTimed(state, { content: [{ type: "grantEntry", cardId: chosen.inst.cardId, effectId: entry.id }], target: { kind: "instance", instanceId: self.instanceId }, until: "battle", ownerPid: owner })
                continue
            }
            // 自身を選んだ2回目は同じ発揮の連鎖なので、確認は聞き直さない
            actions.push(wasSelfBorrow ? { type: "borrowCombinedAttackEffect", confirmed: true } : entry.action)
        }
        // 複数あるときは effects の順に並べる（途中で選択待ちになっても残りは再開スタックで続く）
        if (actions.length === 1) resolveAction(state, owner, self, actions[0]!)
        else if (actions.length > 1) resolveAction(state, owner, self, { type: "sequence", actions })
        if (wasSelfBorrow) delete self.borrowedAttackEffectOnce
    }
    // 借りる元のカード：選ばれた答え（targetInstanceId＝カード選択の再入、borrowInstanceId＝見出し選択の再入）を優先し、
    // 無ければ対話では聞く（候補が1枚なら聞かない）
    const uniqueIds = [...new Set(effectiveCandidates.map((c) => c.inst.instanceId))]
    if (targetInstanceId === undefined && action.borrowInstanceId === undefined && state.interactiveTargets && uniqueIds.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：借りる『合体アタック時』効果を選んでください`,
            uniqueIds,
            false,
            { type: "borrowCombinedAttackEffect", confirmed: true },
            self,
        )
        return
    }
    const pickedId = targetInstanceId ?? action.borrowInstanceId ?? uniqueIds[0]!
    const groups = effectiveCandidates.filter((c) => c.inst.instanceId === pickedId)
    if (groups.length === 0) return
    if (groups.length === 1) {
        fire(groups[0]!)
        return
    }
    // 1枚に見出しが2つ以上あるとき（BS23-060 日輪丸）は、どの見出しを借りるかを選ぶ
    const labels = borrowOptionLabels(getCard(groups[0]!.inst.cardId).effect ?? "", groups.length)
    if (chosenOption !== undefined) {
        const picked = groups[labels.indexOf(chosenOption)]
        if (picked) fire(picked)
        return
    }
    if (state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：${getCard(groups[0]!.inst.cardId).name}のどの効果を借りますか？`,
            [],
            false,
            { type: "borrowCombinedAttackEffect", confirmed: true, borrowInstanceId: pickedId },
            self,
            "option",
            labels,
        )
        return
    }
    fire(groups[0]!)
}

// 「どの見出しを借りるか」の選択肢の表示。見出しに『アタック時』を含むブロックを順に取り、本文の先頭1行（25字まで）にする。
// 数が候補のグループ数と合わない・重複するときは「効果N」にする（ラベルは選ぶ答えとして戻ってくるので一意であること）
const borrowOptionLabels = (effectText: string, count: number): string[] => {
    const parts = effectText.split(/『([^』]*)』/)
    const bodies: string[] = []
    for (let i = 1; i + 1 < parts.length; i += 2) {
        if (!parts[i]!.includes("アタック時")) continue
        bodies.push((parts[i + 1]!.trim().split("\n")[0] ?? "").slice(0, 25))
    }
    if (bodies.length === count && new Set(bodies).size === count && bodies.every((b) => b !== "")) return bodies
    return Array.from({ length: count }, (_, k) => `効果${k + 1}`)
}

// 指定した個体の instanceId を、続く action 内の空の instanceIds へ書き換えて運ぶ（入れ子の directAttack は触らない）
function withDesignatedInstanceIds(node: unknown, ids: string[]): unknown {
    if (Array.isArray(node)) return node.map((x) => withDesignatedInstanceIds(x, ids))
    if (node === null || typeof node !== "object") return node
    const obj = node as Record<string, unknown>
    if (obj["type"] === "directAttack") return obj
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
        out[k] = k === "instanceIds" && Array.isArray(v) && v.length === 0 ? ids : withDesignatedInstanceIds(v, ids)
    }
    return out
}

// 器：指定アタック（canDirectAttack）を借りて発揮したとき、アタック中に相手のスピリット1体を指定先として立てる
// （BS13-049イリテバンが BS20-058 等の指定を借りた場合）。指定の確定は今と同じくフラッシュ①を閉じる時（settleDirectedAttack）
// 対話では任意（選ばない＝指定しない）。「〜できる」は確認式なので、候補が1体でも自動では決めない
const directAttackHandler: ActionHandler<"directAttack"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
    const battle = state.battle
    if (action.designatedId !== undefined && action.confirmed) {
        if (!self || !battle || battle.blockerInstanceId !== null || battle.directedTargetInstanceId !== undefined || battle.attackerInstanceId !== self.instanceId) return
        const target = battlers(state.players[opp]).find((c) => c.instanceId === action.designatedId)
        if (!target) return
        battle.directed = true
        battle.directedTargetInstanceId = target.instanceId
        log(state, `${state.players[owner].name}の${getCard(self.cardId).name}は${getCard(target.cardId).name}を指定してアタックする。`)
        return
    }
    if (!self || !battle || battle.blockerInstanceId !== null || battle.directedTargetInstanceId !== undefined || battle.attackerInstanceId !== self.instanceId) {
        log(state, `${sourceName}：指定してアタックする相手を立てられなかった。`)
        return
    }
    if (action.condition !== undefined && !checkAuraCondition(state, owner, action.condition, self)) {
        log(state, `${sourceName}：条件を満たさないため、指定しなかった。`)
        return
    }
    const filter = directAttackFilterOf(action.constraint, mustBeAttackTargetIds(state, owner, self))
    const candidates = targetableSpirits(
        state,
        opp,
        (t) => matchesDirectedAttackFilter(filter, t, state, opp, { pid: owner, inst: self }) === null,
        filter.includeUltimate ? { kinds: ["spirit", "ultimate"] } : undefined,
    )
    if (candidates.length === 0) {
        log(state, `${sourceName}：指定できる相手のスピリットがいなかった。`)
        return
    }
    let chosen: CardInstance | undefined
    if (targetInstanceId !== undefined) {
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
                { type: "directAttack", constraint: action.constraint, ...(action.condition !== undefined ? { condition: action.condition } : {}), ...(action.then ? { then: action.then } : {}) },
                self,
            )
        }
        return
    } else {
        chosen = candidates.reduce((best, c) => (effectiveBp(state, opp, c) < effectiveBp(state, opp, best) ? c : best))
    }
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
    battle.directed = true
    battle.directedTargetInstanceId = chosen.instanceId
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
    const collect = (): { candidates: CardInstance[]; spirits: CardInstance[]; braves: CardInstance[] } => {
        // types:["brave"]のみ（"spirit"を含まない）指定時は、field.spiritsのうち**ブレイヴカードだけ**
        // （スピリット状態のブレイヴ）を候補に含める。"spirit"も指定されていれば従来どおり全スピリットが
        // 候補になる（ブレイヴ型も自然に含まれるので二重管理にはならない。BS13-X06巨人勇者ペルセウス：
        // 「相手のスピリット状態のブレイヴ1体か、相手の合体スピリットのブレイヴ1つを破壊する」＝types:["brave"]のみ）
        const spirits = types.includes("spirit")
            ? targetableSpirits(state, opp)
            : types.includes("brave")
              ? targetableSpirits(state, opp, (sp) => getCard(sp.cardId).type === "brave")
              : []
        const braves = types.includes("brave") ? oppPlayer.field.combinedBraves : []
        const nexuses = types.includes("nexus") ? targetableNexuses(state, opp) : []
        let candidates: CardInstance[] = [...spirits, ...braves, ...nexuses]
        // maxBpFromSelf（BS12-003鎧竜人ガストン）：selfの実効BP以下のみ（ネクサスはBPが無いので対象外になる）
        if (action.maxBpFromSelf && self) {
            const selfBp = effectiveBp(state, owner, self)
            const nexusIds = new Set(nexuses.map((n) => n.instanceId))
            candidates = candidates.filter(
                (c) => !nexusIds.has(c.instanceId) && effectiveBp(state, opp, c) <= selfBp,
            )
        }
        // 【装甲】・「相手の効果を受けない」などで届かないものは候補にしない（2026-11-11 監査で発見。候補列挙では支払いを伴う耐性を聞かない）
        candidates = candidates.filter((c) => resistanceAgainst(state, opp, c, { ...attemptOf(ctx, op, "targeted"), probing: true }) === null)
        // 破壊待機状態のカードは、そこからさらに破壊されない（TIMING_CHART §1.5）
        if (op === "destroy") candidates = candidates.filter((c) => !isTrashWaiting(c))
        return { candidates, spirits, braves }
    }
    const removeOne = (chosen: CardInstance, spirits: CardInstance[], braves: CardInstance[]): void => {
        const resisted = resistanceAgainst(state, opp, chosen, attemptOf(ctx, op, "targeted"))
        if (resisted) {
            log(state, `${sourceName}：${getCard(chosen.cardId).name}は${resisted.label}により効果を受けない。`)
            return
        }
        if (spirits.some((s) => s.instanceId === chosen.instanceId)) {
            if (action.mode === "destroy") destroySpirit(state, opp, chosen.instanceId, "destroy", destroyContext)
            else if (action.mode === "toDeckBottom") returnSpiritToDeckBottom(state, opp, chosen, sourceName)
            else returnSpiritToHand(state, opp, chosen, sourceName)
            return
        }
        if (braves.some((b) => b.instanceId === chosen.instanceId)) {
            // ホスト探索は絞り込み前の全スピリットから行う（types:["brave"]単独指定時、
            // candidates用のspiritsはブレイヴ型に絞っているためホスト自身は含まれない）
            const host = battlers(oppPlayer).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === chosen.instanceId))
            if (!host) return
            if (action.mode === "destroy") destroyCombinedBrave(state, opp, host, chosen, destroyContext)
            else if (action.mode === "toDeckBottom") returnCombinedBraveToDeckBottom(state, opp, host, chosen)
            else returnCombinedBraveToHand(state, opp, host, chosen)
            return
        }
        if (action.mode === "destroy") destroyNexus(state, opp, chosen.instanceId, destroyContext)
        else if (action.mode === "toDeckBottom") returnNexusToDeckBottom(state, opp, chosen.instanceId)
        else returnNexusToHand(state, opp, chosen.instanceId)
    }
    // count/countCounter（器：BS13-X06巨人勇者ペルセウス「自分のネクサス1つにつき」）：
    // countCounter指定時はcount(??1)×EffectCounterの値、無指定なら1回。0なら不発（候補が尽きたぶんは不発＝COST_MODEL.mdの「あるだけ処理」）
    const resolvedCount =
        action.countCounter !== undefined
            ? countedAmount(state, owner, self, action.count ?? 1, action.countCounter, srcType)
            : (action.count ?? 1)
    if (resolvedCount === 0) {
        log(state, `${sourceName}：カウントが0のため発動しなかった。`)
        return
    }
    const { candidates, spirits, braves } = collect()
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
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, action: remainingAction, recordScope: currentRecordScope(state) }])
        }
        return
    }
    removeOne(chosen, spirits, braves)
    for (let i = 1; i < resolvedCount; i++) {
        if (state.winner) return
        const next = collect()
        if (next.candidates.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        removeOne(next.candidates[0]!, next.spirits, next.braves)
    }
}

// BS12-X01 金牛龍神ドラゴニック・タウラス：onBlocked（self=アタッカー、targetInstanceId=ブロッカー）で解決する。
// シンボル数の差ぶん、相手のライフのコアを相手のリザーブへ置く（lifeCrushへ委譲）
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
    const bonus = action.selfBonusCounter !== undefined ? countEffectCounter(state, ctx.owner, self, action.selfBonusCounter, ctx.srcType) : 0
    const diff = instanceSymbolCount(self) + bonus - instanceSymbolCount(blocker.inst)
    if (diff <= 0) {
        log(state, `${sourceName}：シンボルの数で上回っていないため発動しなかった。`)
        return
    }
    lifeCrushHandler(ctx, { type: "lifeCrush", count: diff })
}

// 相手の合体スピリットを**分離させる**（BRAVE.md §12.5.1。BS11-015／BS11-034）。
// 分離そのものは効果の使用者が起こすが、**コアの移動はブレイヴの持ち主が行う**ので
// 「場を離れるとき」と同じ pendingBraveKeeps に乗せる（持ち主に残すかどうかを聞く）
const detachOpponentBraveHandler: ActionHandler<"detachOpponentBrave"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
    // battlingOnly（BS12-019くノ一ジョロウ：「バトルしている相手の合体スピリット」）：
    // 現在成立しているバトルの参加者（アタッカー/ブロッカー）のうち相手側のものだけに絞る
    const battlingIds = state.battle
        ? [state.battle.attackerInstanceId, state.battle.blockerInstanceId].filter(
              (id): id is string => id !== null && id !== undefined,
          )
        : []
    // side:"both"（BS22-018・068）：ターンプレイヤー側から。分離のコアの移動は各ブレイヴの持ち主が行う
    const hostFilter = action.filter === undefined ? undefined : normalizeFilter(ctx, { filter: action.filter })
    const braveFilter = action.braveFilter === undefined ? undefined : normalizeFilter(ctx, { filter: action.braveFilter })
    if (hostFilter === SELF_REQUIRED || braveFilter === SELF_REQUIRED) return
    const sides = action.side === "both" ? [state.turnPlayer, opponentOf(state.turnPlayer)] : [opp]
    const matchedHosts = sides.flatMap((pid) => {
        const player = state.players[pid]
        return player.field.spirits
            .filter(
                (sp) =>
                    bravesOf(player, sp).length > 0 &&
                    (action.minSymbols === undefined || instanceSymbolCount(sp) >= action.minSymbols) &&
                    (!action.battlingOnly || battlingIds.includes(sp.instanceId)) &&
                    (hostFilter === undefined || matchesTarget(state, pid, sp, hostFilter, self?.instanceId)),
            )
            .map((host) => ({ pid, host }))
    })
    // 分離の前にブレイヴの対象を確定する（分離で合体スピリットのコストが変わるため）
    const scope = action.allHosts ? "area" : "targeted"
    const detachPlan = matchedHosts.map(({ pid, host }) => ({
        pid,
        host,
        braves: affectableBraves(ctx, pid, host, "other", scope, bravesOf(state.players[pid], host).filter((b) => braveFilter === undefined || matchesTarget(state, pid, b, braveFilter, self?.instanceId))),
    })).filter((p) => p.braves.length > 0)
    if (detachPlan.length === 0) {
        log(state, `${sourceName}：分離させられる合体スピリットがいなかった。`)
        return
    }
    if (action.allHosts) {
        for (const { pid, host, braves } of detachPlan) {
            for (const brave of gateBraveTargets(ctx, pid, host, braves, "other", scope, action) ?? []) detachBraveByOwnerChoice(state, pid, host, brave, true)
        }
        flushBraveKeeps(state)
        return
    }
    const hosts = detachPlan.map((p) => p.host)
    // 手札を払って受けない確認から戻るときはブレイヴの id が来ることもある
    const chosen = targetInstanceId !== undefined ? detachPlan.find((p) => p.host.instanceId === targetInstanceId || p.braves.some((b) => b.instanceId === targetInstanceId))?.host : undefined
    if (chosen === undefined && targetInstanceId === undefined && state.interactiveTargets && hosts.length >= 2) {
        requestChoice(
            state,
            owner,
            `${sourceName}：分離させる相手の合体スピリットを選んでください`,
            hosts.map((h) => h.instanceId),
            false,
            action,
            self,
        )
        return
    }
    const plan = (chosen ? detachPlan.find((p) => p.host === chosen) : undefined) ?? detachPlan[0]
    if (!plan) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const passed = gateBraveTargets(ctx, plan.pid, plan.host, plan.braves, "other", scope, action)
    if (passed === null) return
    for (const brave of passed) detachBraveByOwnerChoice(state, plan.pid, plan.host, brave, true)
    flushBraveKeeps(state)
}

// 効果によるブレイヴの分離（BRAVE.md §12.5・§12.7）。分離元ホストの決定：
// ctx.targetInstanceIdが指定されていればそれ（fieldEvent等が渡す。BS10-086巨星望む大樹Lv2＝
// 「自分の合体スピリットがバトルしたとき」のその個体）、無ければ「自分の合体スピリット1体」から
// 選ぶ（候補2体以上ならinteractiveTargetsで選択、非対話は先頭を自動選択。BS10-027若武者ウンピョル）
const detachBraveHandler: ActionHandler<"detachBrave"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId, srcType } = ctx
    const player = state.players[owner]

    // 合体先選択の中断から再開（027：「自分のスピリット1体に合体できる」の応答）
    if (action.detachedBraveInstanceId !== undefined) {
        const brave = player.field.spirits.find((sp) => sp.instanceId === action.detachedBraveInstanceId)
        if (!brave) return
        if (targetInstanceId !== undefined) {
            const host = battlers(player).find((sp) => sp.instanceId === targetInstanceId)
            if (host) attachBrave(state, owner, host, brave)
        }
        return
    }

    let host: CardInstance | undefined
    if (targetInstanceId !== undefined) {
        host = battlers(player).find((sp) => sp.instanceId === targetInstanceId && (sp.braveRefs ?? []).length > 0)
    } else {
        const hostCandidates = targetableSpirits(state, owner, (sp) => (sp.braveRefs ?? []).length > 0)
        if (hostCandidates.length === 0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        if (state.interactiveTargets && hostCandidates.length >= 2) {
            requestChoice(
                state,
                owner,
                `${sourceName}：ブレイヴを分離させる自分の合体スピリットを選んでください`,
                hostCandidates.map((h) => h.instanceId),
                false,
                action,
                self,
            )
            return
        }
        host = hostCandidates[0]
    }
    if (!host) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    const brave = bravesOf(player, host)[0]
    if (!brave) {
        log(state, `${sourceName}：対象がいなかった。`)
        return
    }
    detachBraveByEffect(state, owner, host, brave)

    if (action.combineToChosenSpirit) {
        const combineCandidates = braveCombineCandidates(state, owner, brave.cardId)
        if (combineCandidates.length > 0 && state.interactiveTargets) {
            suspend(state, {
                pid: owner,
                kind: "target",
                prompt: `${sourceName}：分離した${getCard(brave.cardId).name}を合体させるスピリットを選んでください（選ばない場合はスピリット状態のままにします）`,
                candidates: combineCandidates,
                optional: true,
                resolveOnSkip: true,
                action: { ...action, detachedBraveInstanceId: brave.instanceId },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        // 非対話：合体先を選ばせず、分離したスピリット状態のままにする（bravesOnly召喚の非対話フォールバックと同じ簡略化）
    }
    if (action.thenRefreshHost) {
        refreshSpirit(state, owner, host, srcType)
    }
}

const TREAT_AS_UNBLOCKED_LABEL = {
    always: "BPを比べずブロックされなかったものとして扱う。",
    blockerLevel1: "Lv1のスピリットにブロックされても、ブロックされなかったものとして扱う。",
    levelAtLeastBlocker: "ブロックした相手と同じLv以下なら、ブロックされなかったものとして扱う。",
} as const

const treatAsUnblockedLabel = (when: "always" | "blockerLevel1" | "levelAtLeastBlocker" | { blockerMaxBp: number } | { blockerMaxLevel: number } | { blockerBpBelowSelf: true }): string =>
    typeof when === "object"
        ? "blockerMaxBp" in when
            ? `BP${when.blockerMaxBp}以下のスピリットにブロックされても、ブロックされなかったものとして扱う。`
            : "blockerMaxLevel" in when
            ? `Lv${when.blockerMaxLevel}以下のスピリットにブロックされても、ブロックされなかったものとして扱う。`
            : "このスピリットよりBPの低いスピリットにブロックされても、ブロックされなかったものとして扱う。"
        : TREAT_AS_UNBLOCKED_LABEL[when]

const treatAsUnblockedHandler: ActionHandler<"treatAsUnblocked"> = (ctx, action) => {
    const { state, sourceName, self } = ctx
    if (!state.battle) {
        log(state, `${sourceName}：バトル中ではないため何も起きなかった。`)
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
    battleLoserCoresToVoid: battleLoserCoresToVoidHandler,
    endStepLock: endStepLockHandler,
    skipBpCompare: skipBpCompareHandler,
    extraAttackStep: extraAttackStepHandler,
    extraTurnSteps: extraTurnStepsHandler,
    endAttackStep: endAttackStepHandler,
    endAttackStepAfterBattle: endAttackStepAfterBattleHandler,
    swapBattler: swapBattlerHandler,
    lifeCrush: lifeCrushHandler,
    deployNexus: deployNexusHandler,
    destroyBrave: destroyBraveHandler,
    combineOwnBrave: combineOwnBraveHandler,
    refreshSelfBraveThenCombine: refreshSelfBraveThenCombineHandler,
    borrowCombinedAttackEffect: borrowCombinedAttackEffectHandler,
    directAttack: directAttackHandler,
    removeOneOfAnyType: removeOneOfAnyTypeHandler,
    queueWhenSummonedInternal: (ctx, action) => {
        if (ctx.self !== null) queueWhenSummoned(ctx.state, ctx.owner, ctx.self, ctx.sourceName, action.whenSummoned)
    },
    lifeCoresBySymbolDiff: lifeCoresBySymbolDiffHandler,
    negateContinuousMagicByName: negateContinuousMagicByNameHandler,
    detachBrave: detachBraveHandler,
    detachOpponentBrave: detachOpponentBraveHandler,
    summon: (ctx, action) => (action.from === "hand" ? summonFromHandFreeHandler(ctx, action) : summonBurstCardFreeHandler(ctx, action)),
    summonBatchPaidInternal: summonBatchPaidInternalHandler,
    summonSequence: summonSequenceHandler,
    summonBatchFlush: summonBatchFlushHandler,
} satisfies Partial<ActionRegistry>

export default handlers
