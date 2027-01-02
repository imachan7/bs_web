// 誘発の発火とマジックの解決（EffectModules.ts から分割。2026-08-10）
import { claimGameKeyword, releaseGameKeyword } from "./oncePerGameKeyword"
import { bindEntry } from "./entryBinding"
import { gainedTrashTriggers } from "./gainedTriggers"
import { checkSummonEffectLifeToll } from "./lifeToll"
import { stampSummonEffect } from "./summonEffectTakeover"
import { stampSpiritTriggerNegate } from "./spiritTriggerNegate"
import { levelStillMet } from "./levelRecheck"
//
// EffectModules.ts が4640行まで肥大化し、読み書き（とくにサブエージェントへの委譲）の
// コストが上がっていたため、境界が明確だった「イベント発火」セクションを切り出したもの。
// **中身は移設しただけで、ロジックは一切変えていない。**
//
// ⚠️ EffectModules.ts とは相互 import の関係にある（こちらは destroySpirit / removeCores 等を、
// あちらは fireTrigger / resolveMagic 等を使う）。GameState.ts ↔ EffectModules.ts と同じ形で、
// CommonJS の循環require（関数宣言はホイストされ、呼び出しは対戦処理中＝読み込み完了後）で安全に動く。
// 呼び出し側の互換のため、EffectModules.ts がここの export を再エクスポートしている
import { noteCoverage } from "../../../shared/coverage"
import { fixedCountFor } from "../../../shared/rules/count"
import { burstStopEffectsBlocked } from "../../../shared/rules/burstStop"
import { countOf } from "./count"
import { unknownCondition } from "../../../shared/unknownCondition"
import { markPays } from "./actions/pay"
import { wrapWithRepeat } from "./actions/combinedAttackRepeat"
import { isResolvedKeyword, wrapKeywordResolved } from "./keywords/keywordResolved"
import { stampKaihouAsPlacedKeyword } from "../../../shared/rules/kaihou"
import { isRepeatableKeyword, wrapKeywordAction } from "./keywords/keywordRepeat"
import { stampMoveKourinOriginKeyword } from "./keywords/kourinAdd"
import { wrapAikatsuOnstagePick } from "./keywords/aikatsuOnstage"
import { bindGrantSourceToAction, type GrantSourceRef } from "./keywords/souha"
import type {
    CardInstance, EffectAction, EffectDef, GameState, PlayerId,
    ResolvedTargetFilter, ResumeFrame, StackedOntoInfo, TimedContent,
    TriggerEvent
} from "../type"
import {
    currentLevel,
    getCard,
    log, pushResumeFrames, withWaitingEvent
} from "./GameState"
import { canFireWhileWaiting, isDestroyWaiting, isLeaveRelatedTrigger, isReturnWaiting, waitingEventFor, frameWaitingEvent } from "../../../shared/rules/waiting"
// 共有ルール層（shared/）へ移設した純粋述語。サーバー／クライアントで同一実装を使う。
// 外部から EffectModules 経由で import している箇所を壊さないため、再エクスポートで名前を残す
import type { KeywordInfo } from "../../../shared/rules"
import type { Keyword } from "../types/keyword"
import type { SummonEffectRef } from "../types/summonEffectRef"
import { entryActive } from "../../../shared/rules/effectStop"
import { instStaticKidoColors, kidoActionColors } from "../../../shared/rules/keywordState"
import { grantReaches } from "../../../shared/rules/lend"
import { isCombinedAttackEntry } from "../../../shared/rules/effectHeading"
import { isTriggerSuppressed, triggerStopped } from "../../../shared/rules/triggerSuppression"
export { isTriggerSuppressed }
import {
    activeConstraints,
    auraAmount, auraAppliesTo,
    checkAuraCondition,
    costCantAct,
    countAuraCounter,
    countSpiritsWeighted,
    countSymbols,
    effectActiveAtLevel,
    effectiveBp, effectSources,
    hasArmorAgainst,
    hasContinuousKeywordGrant,
    continuousKeywordGrantCount,
    handSizeOf,
    isAttacking,
    hasFullEffectImmunity,
    hasGlobalConstraint,
    hasMagicImmunity,
    hasBounceImmunity,
    instanceSymbolCount, instColors,
    instEffectsSuppressed,
    instNonContinuousEffectsSuppressed,
    nexusEffectsStopped,
    instHasColor,
    instHasCost,
    instHasTriggerEffect,
    instKind,
    isUntargetableByOpponent, isVirtualSource,
    cardNameContains,
    matchesTarget,
    battlePartnerMatchesKinds,
    battleKindMatches,
    timedContentsFor,
    timedContentsOn,
    timedRecordsOn,
    KEYWORDS,
    instMatchesCostFilter, matchesFamilyFilter,
    firesAs,
    firesAt,
    headingRewritesOn,
    printedTrigger,
    sideOf,
    noSummonTriggerByCost,
    ignoresSummonTriggerByCostOnGrandwalker,
    spiritHasFamily, spiritHasKeyword,
    spiritHasKeywordOrLabel, instHasStaticKeyword,
    effectActiveOn,
    isOnFieldAnyZone,
    instIsCombined,
    bravesOf,
    lentSpiritsOf,
    braveHostKindMatches,
    combinedBraveColorsOk,
} from "../../../shared/rules"
export type { KeywordInfo }
export {
    activeConstraints,
    auraAmount,
    auraAppliesTo,
    checkAuraCondition,
    costCantAct,
    countAuraCounter,
    countSpiritsWeighted,
    countSymbols,
    effectActiveAtLevel,
    effectiveBp,
    effectSources,
    hasArmorAgainst,
    hasContinuousKeywordGrant,
    continuousKeywordGrantCount,
    handSizeOf,
    hasFullEffectImmunity,
    hasGlobalConstraint,
    hasMagicImmunity,
    hasBounceImmunity,
    instanceSymbolCount,
    instColors,
    instHasColor,
    instHasCost,
    instHasTriggerEffect,
    isUntargetableByOpponent,
    isVirtualSource,
    cardNameContains,
    matchesTarget,
    KEYWORDS,
    matchesFamilyFilter,
    spiritHasFamily,
    spiritHasKeyword,
}

import {
    findSpiritAny,
    requestActivationConfirm,
    resolveAction
} from "./EffectModules"
import { isOnceUsed, markOnceUsed, revertOnceUsed } from "./oncePerTurn"
import { finishSummonEffect } from "./keywords/burst"
import { triggeredConditionMet } from "./triggeredCondition"
import type { CollectedTrigger } from "./blockDeclared"
import { fireFieldEventTriggers } from "./fieldEventTriggers"
import { derivedHoldId, holdDerived } from "./derivedSettle"
import { withStackedOnto } from "./eventCards"
export { resolveMagic } from "./magic/cast"
export { findMagicNegateSource, applyMagicNegateChoice, declineMagicNegateChoice } from "./magic/negate"
export { bothSidesPids, findBothSidesRedirectSource, bothSidesRedirectKeepPid, applyBothSidesRedirectToCandidates, BOTH_SIDES_REDIRECT_OPTIONS, applyMagicSideChoice } from "./magic/redirect"
export { resolveMagicEffects, MAGIC_REPEAT_OPTIONS, applyMagicRepeatChoice } from "./magic/resolve"

// ---- イベント発火 ----

// selfInstance が持つ、指定イベントの誘発効果を実行する。
// レベル条件を満たすものだけ発動する。
// battleRole はバトルの結果で起きる誘発のとき、selfInstance がアタッカーかブロッカーか。
// 見出し（heading）を持つエントリはその側で発揮するときだけ発火する（shared/rules/effectHeading.ts）。
// バーストの効果による、owner 側の召喚か（burstSummonOnly の判定。BS17-044）
// 【フレンド】【増食】の解決の包み。もう1度（keywordRepeat。§4.2 D）が外側、
// 解決完了の出来事（ownKeywordResolved。§4.2 F）が内側で、出来事は発揮1回ごとに起こる
function wrapTenkaihouActivated(action: EffectAction, inst: CardInstance): EffectAction {
    const notify: EffectAction = { type: "keywordActivatedInternal", keyword: "tenkaihou", source: structuredClone(inst), effectId: "" }
    if (action.type === "sequence" && action.actions.length > 0 && action.actions[0]?.type === "takeGrandwalkerCores") {
        const [first, ...rest] = action.actions
        return {
            type: "sequence",
            actions: [first!, { type: "if", cond: { count: "lastGrandwalkerCores", atLeast: 1 }, then: notify }, ...rest],
        }
    }
    return { type: "sequence", actions: [action, notify] }
}

function wrapKeywordResolution(state: GameState, owner: PlayerId, action: EffectAction, keyword: Keyword | undefined, inst: CardInstance): EffectAction {
    const withKw = wrapAikatsuOnstagePick(state, owner, stampKaihouAsPlacedKeyword(stampMoveKourinOriginKeyword(action, keyword), keyword), keyword, inst)
    const withTenkaihou = keyword === "tenkaihou" ? wrapTenkaihouActivated(withKw, inst) : withKw
    const inner = isResolvedKeyword(keyword) ? wrapKeywordResolved(withTenkaihou, keyword, inst.instanceId) : withTenkaihou
    return isRepeatableKeyword(keyword) ? wrapKeywordAction(inner, keyword, inst) : inner
}

export function summonedByBurst(state: GameState, owner: PlayerId): boolean {
    return state.currentEffectSource?.burst === true && state.currentEffectSource.pid === owner
}

// 『このスピリットの召喚時』効果の発火。解決中だけ GameState.resolvingSummonTriggerPid を立て、
// 「相手のスピリットの召喚時効果を受けない」（BS05リトルナイト・ランスロットLv3）が isEffectBlocked で判定できるようにする。
// 選択待ちで中断した場合はフラグを残し、handleAction の事後フックが選択の解決後にクリアする
export function fireSummonTrigger(
    state: GameState,
    owner: PlayerId,
    selfInstance: CardInstance,
    byFushi = false,
    // 発揮する効果 id を絞る（fireEffect の「効果1つ」。付与された誘発は発揮しない）
    onlyEffectIds?: string[],
    // 召喚の時点の値を運ぶ（効果の出口へ回すと、解決時にはバーストの効果の中ではない）
    byBurst: boolean = summonedByBurst(state, owner),
    paidWithSoulCore?: boolean, // 召喚コストの支払いに[ソウルコア]を使った（部品 C。IfCond が読む）
    paidOriginalCost?: boolean, // 軽減・無償・コスト変更なしで本来のコストを支払って召喚した（BS37-XX01。Q6084）
    skipLifeToll = false,
    takeover?: SummonEffectRef, // 相手から引き取った効果を、この個体の召喚時効果として発揮する（P17-17）
    paidCost?: boolean, // コストを支払って召喚した（軽減0支払い・1コスト支払い召喚も含む。無償召喚は除く。BS44-048）
    allowWhileWaiting?: boolean, // 場を離れる誘発の中身として fireEffect(ofSelf, onSummon) が呼ぶときだけ待機中を通す（CB12-008 Q14042）
): void {
    if (takeover !== undefined) onlyEffectIds = [takeover.effectId]
    // globalConstraint "noSummonTriggerByCost"（BS08共鳴する音叉の塔）：コストが低いスピリットの
    // 『このスピリットの召喚時』効果は発揮されない
    // 『召喚時』が『アタック時』に変更されているスピリットは召喚時効果を持たない扱いで、この封じにも掛からない（Q19757・Q19758）
    const rewrites = headingRewritesOn(state, owner, selfInstance)
    if (!rewrites.summonToAttack && !ignoresSummonTriggerByCostOnGrandwalker(state, selfInstance, owner) && noSummonTriggerByCost(state, selfInstance, owner)) {
        log(state, `${getCard(selfInstance.cardId).name}：召喚時効果は発揮されなかった。`)
        return
    }
    // globalConstraint "lifeToll"（gate:"summonEffect"：BS42-003・BS42-009）：
    // 発揮できる『このスピリット/ブレイヴの召喚時』効果があるときだけ、ライフをボイドに置くか確認する
    if (!skipLifeToll && !rewrites.summonToAttack && hasActiveOnSummonTrigger(state, owner, selfInstance, onlyEffectIds, byBurst, takeover)) {
        const resumeAction: EffectAction = {
            type: "summonEffectLifeTollResume",
            instanceId: selfInstance.instanceId,
            ...(byFushi ? { byFushi: true as const } : {}),
            ...(onlyEffectIds !== undefined ? { onlyEffectIds } : {}),
            ...(byBurst ? { byBurst: true as const } : {}),
            ...(paidWithSoulCore ? { paidWithSoulCore: true as const } : {}),
            ...(paidOriginalCost ? { paidOriginalCost: true as const } : {}),
            ...(takeover !== undefined ? { takeover } : {}),
            ...(allowWhileWaiting === true ? { allowWhileWaiting: true as const } : {}),
        }
        const gate = checkSummonEffectLifeToll(state, owner, selfInstance, false, resumeAction)
        if (gate !== "proceed") return
    }
    // F49-11（BS49-024-3）：自身の効果で召喚したスピリットの『召喚時』効果で相手のバーストを発動できない
    const suppressOppBurst = summonEffectSuppressesOpponentBurst(state, owner, selfInstance)
    const waitLevel = selfInstance.waiting?.kind === "vanish" ? selfInstance.waiting.levelAtVanish : undefined
    const summonLevel = waitLevel ?? currentLevel(selfInstance).level
    // 召喚時効果の中で別のスピリットが召喚されたら積み重ねる。選択待ちで止まったら、handleAction の事後フックが内側から順に閉じる
    ;(state.summonEffectSources ??= []).push({ pid: owner, instanceId: selfInstance.instanceId, cardId: selfInstance.cardId, level: summonLevel, cost: getCard(selfInstance.cardId).cost, colors: instColors(selfInstance), ...(suppressOppBurst ? { suppressOpponentBurst: true as const } : {}) })
    state.resolvingSummonTriggerPid = owner
    fireTrigger(state, owner, selfInstance, "onSummon", undefined, undefined, byFushi, undefined, undefined, onlyEffectIds, undefined, takeover, byBurst, undefined, undefined, undefined, undefined, undefined, paidWithSoulCore, undefined, paidOriginalCost, undefined, undefined, paidCost, suppressOppBurst, allowWhileWaiting)
    if (!state.pendingChoice) {
        delete state.resolvingSummonTriggerPid
        finishSummonEffect(state)
    }
}

// F49-11（BS49-024-3）：召喚元スピリットが suppressOpponentBurstOnSummonedBySelf を有効に持っているか
function summonEffectSuppressesOpponentBurst(state: GameState, owner: PlayerId, summoned: CardInstance): boolean {
    if (burstStopEffectsBlocked(state)) return false
    const srcId = summoned.summonedByEffectSourceId
    if (srcId === undefined || instKind(summoned) !== "spirit") return false
    for (const source of effectSources(state, owner)) {
        if (source.instanceId !== srcId) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "suppressOpponentBurstOnSummonedBySelf") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}

// 召喚された個体に発揮可能な『召喚時』効果があるか（lifeToll の確認を出すべきかの先読み）
function hasActiveOnSummonTrigger(
    state: GameState,
    owner: PlayerId,
    inst: CardInstance,
    onlyEffectIds?: string[],
    byBurst?: boolean,
    asCard?: SummonEffectRef,
): boolean {
    if (instEffectsSuppressed(inst) || instNonContinuousEffectsSuppressed(inst) || nexusEffectsStopped(state, owner, inst)) return false
    const level = asCard?.level ?? currentLevel(inst).level
    const rewrites = headingRewritesOn(state, owner, inst)
    const side = sideOf("onSummon", undefined)
    const ownHit = getCard(asCard?.cardId ?? inst.cardId).effects.some((effect) => {
        if (effect.kind !== "triggered") return false
        if (!firesAt(effect, "onSummon", side, rewrites)) return false
        if (onlyEffectIds !== undefined && !onlyEffectIds.includes(effect.id)) return false
        if (!entryActive(state, owner, inst, effect, level, inst)) return false
        if (effect.burstSummonOnly && byBurst !== true) return false
        if (effect.turn === "own" && owner !== state.turnPlayer) return false
        if (effect.turn === "opponent" && owner === state.turnPlayer) return false
        return true
    })
    return ownHit || (onlyEffectIds === undefined && hasGrantedSummonTrigger(state, owner, inst))
}

// 付与された『召喚時』（継続付与・この個体への一時付与）があるか。効果の中の召喚で、誘発しない件を列に積まないための先読み
export function hasGrantedSummonTrigger(state: GameState, owner: PlayerId, inst: CardInstance): boolean {
    if (collectGrantedTriggerActions(state, owner, inst, "onSummon", undefined, undefined).length > 0) return true
    if (timedContentsOn(state, inst).some((g) => g.type === "grantTrigger" && firesAt(g, "onSummon", sideOf("onSummon", undefined), headingRewritesOn(state, owner, inst)))) return true
    // 別カードの誘発エントリを借りたもの（grantEntry。イリテバン #505）：fireTrigger の entries に
    // 入るので、ここで見ないと fireSummonSequence の else 分岐で効果の中でも即解決されてしまう（#885 C）
    return timedContentsOn(state, inst).some(
        (g) =>
            g.type === "grantEntry" &&
            "cardId" in g &&
            getCard(g.cardId).effects.some((e) => e.kind === "triggered" && firesAt(e, "onSummon", sideOf("onSummon", undefined), headingRewritesOn(state, owner, inst)) && entryActive(state, owner, inst, e, currentLevel(inst).level)),
    )
}

// 「ターンに1回」の消費を戻す（発揮しなかったと分かったとき）。GameEngine の revertActivatedUse の誘発版
export function revertOncePerTurn(state: GameState, inst: CardInstance, effectId: string): void {
    revertOnceUsed(state, inst, effectId, "triggeredUsedTurn")
}

// 同時破壊グループの「使った」印を戻す（「〜できる」を断った・コストが払えず不発だったとき）。
// 次に破壊される1体でまた提示できるようにする（fix/destroyed-trigger-once）。
// キーが無い（グループが無効／perDestroyed で最初から印を付けていない）ときは何もしない
export function revertDestroyGroupUsage(state: GameState, instanceId: string, effectId: string): void {
    const g = state.destroyGroup
    if (!g) return
    const key = `${instanceId}:${effectId}`
    const at = g.used.findIndex((k) => k === key || k.endsWith(`|${key}`))
    if (at !== -1) g.used.splice(at, 1)
}

// 「フィールドを離れるとき」の誘発。相手によって離れたかは2通りある：
// byOpponentEffect＝相手の効果だけ／byOpponent＝相手の効果とバトルの BP 比べ（Q14064）
export function fireLeaveField(
    state: GameState,
    owner: PlayerId,
    inst: CardInstance,
    opts: { byOpponentEffect: boolean; byOpponent: boolean; collect?: CollectedTrigger[]; asCard?: { cardId: string; level: number } | undefined },
): void {
    fireTrigger(state, owner, inst, "onLeaveField", undefined, undefined, undefined, opts.byOpponentEffect, undefined, undefined, opts.collect, opts.asCard, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, opts.byOpponent)
}

export function fireTrigger(
    state: GameState,
    owner: PlayerId,
    selfInstance: CardInstance,
    event: TriggerEvent,
    battleRole?: "attacker" | "blocker",
    targetInstanceId?: string,
    byFushi?: boolean, // 【不死】の効果で召喚されたときの召喚か（onSummon限定。condition.selfSummonedByFushi の判定に使う。BS13-014 闇騎士アグラヴェイン）
    byOpponent?: boolean, // 相手によって破壊されたか（onDestroy限定。condition.selfDestroyedByOpponent の判定に使う。reviveOnDestroy.when.byOpponentと同じ判定＝相手の効果 または バトルのBP比較。BS13-010スカルザード）
    fromHand?: boolean, // 器BS16：onDeploy限定：手札から配置されたか（effect.fromHandOnly の判定に使う。BS16-062天下眺める絶景門）
    onlyEffectIds?: string[], // fireSummonTrigger と同じ
    collect?: CollectedTrigger[], // 渡されたら解決せず、同時発揮の1件ずつとして積んで返る（blockDeclared.ts）
    asCard?: { cardId: string; level: number }, // 別カードの効果エントリを selfInstance が発揮したものとして解く（replayOpponentSummonEffect）。Lv は記録した値、ブレイヴと付与分は見ない
    byBurst?: boolean, // onSummon限定：バーストの効果による召喚か（burstSummonOnly の判定）
    battleOpponentId?: string, // onBattleWin／onBattleDestroy／onBattleLose：バトルの相手（勝者側では敗者、敗者側では勝者）。grantTrigger の targetFilter と、種別の既定判定（battlePartnerMatchesKinds）が読む。action には渡さない（既存の効果が指定済みの対象と取り違えるため）
    battleOpponent?: CardInstance, // 相手が既に場から離れているとき（相打ちの解決後）に、相手の写しを直接渡す。種別の既定判定だけが読み、id で引けた場合はそちらを使わない
    battleOpponentKind?: "spirit" | "ultimate", // onBattleLose：破壊が起きた時点で決めた勝者の種別。渡されたら id からの引き直しよりこちらを優先する（解決時に勝者が場を離れていても判定できる）
    wasAttacker?: boolean, // onDestroy・onBattleEnd：この個体がアタッカーだったか。付与誘発の selfWasAttacker が読む（BS14-032・BS31-044）
    blockedByDirectedTarget?: boolean, // onBlocked：このブロックが指定アタックの指定先によるものか（condition.blockedByDirectedTarget の判定に使う。BS30-X01-2 後半）
    paidWithSoulCore?: boolean, // onSummon：召喚コストの支払いに[ソウルコア]を使った（部品 C）
    soulCoreAtLeave?: boolean, // onDestroy／onVanish：破壊／消滅の時点で[ソウルコア]が置かれていた（BS31-021-1）
    paidOriginalCost?: boolean, // onSummon：軽減・無償・コスト変更なしで本来のコストを支払って召喚した（BS37-XX01）
    asAttackEffect?: boolean, // fireEffect(trigger:"onSummon", asAttackEffect:true)：『アタック時』効果として発揮する（Q6658。召喚時封じに掛からない）
    stackedOnto?: StackedOntoInfo, // onKourin限定：重ねる直前の重ね先の情報（IfCond.stackedOnto を適用直前に真偽へ解決する。BS42-036-2 等）
    paidCost?: boolean, // onSummon：コストを支払って召喚した（BS44-048）
    suppressOpponentBurst?: boolean, // F49-11（BS49-024-3）：この誘発効果で相手のバーストを発動できない
    allowWhileWaiting?: boolean, // 場を離れる誘発の中身として fireEffect(ofSelf, onSummon) が呼ぶときだけ待機中を通す（CB12-008 Q14042）
    leftByOpponent?: boolean, // onLeaveField限定：相手の効果かバトルで離れたか（condition.selfLeftByOpponent。byOpponent はバトルを含まないので別に渡す）
): void {
    // 待機状態のカードは、場を離れることに関係する誘発しか発揮できない（PENDING_STATE.md §3 P4）
    if (!allowWhileWaiting && !canFireWhileWaiting(selfInstance, event)) return
    const related = isLeaveRelatedTrigger(event)
    // 「持つ効果すべては発揮されない」を受けている個体（BS07ルナースラッシュ／BS03ゴーレムクラフトで
    // スピリット化されたネクサス）は誘発も出さない。期間つきの「誘発・起動・Uトリガーだけを発揮しない」
    // （BS28-082：exceptContinuous）も、fireTrigger は kind:"triggered" しか扱わないので同じく出さない
    if (instEffectsSuppressed(selfInstance) || instNonContinuousEffectsSuppressed(selfInstance) || nexusEffectsStopped(state, owner, selfInstance)) {
        log(state, `${getCard(selfInstance.cardId).name}の効果は発揮されなかった。`)
        return
    }
    const timed = timedContentsOn(state, selfInstance)
    // 「『〜時』効果は発揮されない」は、エントリごとに印刷された見出しで照合する（printedTrigger。書き換えで別の時に発揮しても止めない。Q24751）
    const stopped = (printed: TriggerEvent): boolean => triggerStopped(state, owner, selfInstance, printed)
    let anyStopped = false
    const card = getCard(asCard?.cardId ?? selfInstance.cardId)
    // 消滅待機の個体は、取り除き直前のLvでエントリの発揮判定をする（PENDING_STATE §1。fieldEventTriggers と同じ読み）
    const waitLevel = selfInstance.waiting?.kind === "vanish" ? selfInstance.waiting.levelAtVanish : undefined
    const level = asCard?.level ?? waitLevel ?? currentLevel(selfInstance).level
    // 見出しの書き換え（アタックシフト・ブレイブチャージ・ドラグノ近衛兵 等）は「追加」：元の時にも発揮する（shared/rules/effectHeading.ts）
    const rewrites = headingRewritesOn(state, owner, selfInstance)
    const side = sideOf(event, battleRole)
    // src は**その効果エントリを持っているカードの個体**。ホスト自身のこともあれば、
    // 合体しているブレイヴのこともある（下の entries を参照）。
    // レベル判定と【合体時】のゲートは src で行う（ブレイヴは合体状態のレベル表を引く）
    const seenUniqueByName = new Set<string>()
    const matches = (effect: EffectDef, src: CardInstance = selfInstance): effect is Extract<EffectDef, { kind: "triggered" }> => {
        if (effect.kind !== "triggered") return false
        // 『召喚時』→『アタック時』の変更は対象スピリット自身の効果だけ。合体ブレイヴの『このブレイヴの召喚時』は変えない
        const srcRewrites = src === selfInstance ? rewrites : { ...rewrites, summonToAttack: false }
        if (!firesAt(effect, event, side, srcRewrites)) return false
        if (onlyEffectIds !== undefined && !onlyEffectIds.includes(effect.id)) return false
        // 【合体時】＝合体しているときだけ発揮する（BRAVE.md §12.3）。
        // 『このスピリットの**合体アタック時**』もこの形で表す（＝ブレイヴが付いているときだけの『アタック時』。
        // 2026-08-25 ユーザー確認）
        if (!entryActive(state, owner, src, effect, src === selfInstance ? level : currentLevel(src).level, selfInstance)) return false
        // 『合体アタック時』は合体していないとそのタイミング自体が起きない。combinedEffectsUsable の
        // 付与（BS30-X08-4）で【合体時】ゲートが通っても発火しない（Q20532）
        if (isCombinedAttackEntry(effect) && !instIsCombined(selfInstance)) return false
        // 【合体時】の色条件（X008）。ホストは selfInstance 側（合体スピリットは1体）
        if (
            effect.kind === "triggered" &&
            !combinedBraveColorsOk(state.players[owner], selfInstance, effect.combinedBraveColors)
        ) {
            return false
        }
        // ブレイヴ側の hostKinds（合体先の種別が合うときだけ発揮。キーワード版と同じ意味。Q20486・#882）。
        // 判定は braveHostKindMatches の1か所。src が合体ブレイヴならそのホストで、『このブレイヴの
        // 召喚時』のように src 自身が主体の誘発でも src のホスト（直接合体した先）で判定する
        if (!braveHostKindMatches(state, owner, src, effect)) return false
        // 器BS16：fromHandOnly（trigger:"onDeploy"限定。BS16-062／BS16-064）
        if (effect.fromHandOnly && !fromHand) return false
        // trigger:"onSummon"限定：バースト効果そのものが起こした召喚のみ（BS17-044）
        if (effect.burstSummonOnly && byBurst !== true) return false
        // turn（BS13-010スカルザードLv2＝『相手のターン』）：発生源の持ち主基準でown/opponentを絞る
        if (effect.turn === "own" && owner !== state.turnPlayer) return false
        if (effect.turn === "opponent" && owner === state.turnPlayer) return false
        // 「この効果はターンに1回しか使えない」（発生源1体につき。BS11-032 天王神獣スレイ・ウラノス）
        // バトル中だけ手元から借りた異魔神ブレイヴのターン1回は、借り先ホスト（selfInstance）で共有する（BS39-X04 Q6293）
        const onceTarget = src.lentImajinHostId !== undefined ? selfInstance : src
        if (effect.oncePerTurn === true && isOnceUsed(state, owner, onceTarget, effect, "triggeredUsedTurn")) return false
        // 『アタック/破壊時』ターンに1回を if の共有キーで表す形（LM18-05・FP18-3）：使用済みなら収集しない（確認を出さない）
        if (effect.action.type === "if" && effect.action.oncePerTurn !== undefined && isOnceUsed(state, owner, onceTarget, { id: effect.action.oncePerTurn, ...(effect.action.onceScope ? { onceScope: effect.action.onceScope } : {}) }, "triggeredUsedTurn")) return false
        if (effect.oncePerAttackStep === true && onceTarget.triggeredUsedAttackStep?.[effect.id] === (state.attackStepSeq ?? 0)) return false
        // 〔ゲームに1回：同名〕（BS24-X01）。プレイヤーごとに、同じカード名で2回目以降は発揮しない
        if (effect.oncePerGameByName === true && (state.players[owner].usedOncePerGameNames ?? []).includes(getCard(src.cardId).name)) return false
        // ゲームに1回（キーワード単位。例: 【Cブレイク】TENSEI_LATTER.md §4）
        if (effect.oncePerGameByKeyword !== undefined && (state.players[owner].usedOncePerGameKeywords ?? []).includes(effect.oncePerGameByKeyword)) return false
        // 【Cブレイク】：カウントを規定数減らせないとき（不足・固定中 Q8550）は発揮できない
        if (effect.keyword === "cBreak" && effect.action.type === "spendCount" && (fixedCountFor(state, owner) !== null || countOf(state, owner) < effect.action.count)) return false
        // 「BPを比べ相手のスピリットだけを破壊したとき／に破壊されたとき」の既定（ULTIMATE_PLAN B1）：
        // バトルの相手が渡っているとき、種別の明示（condition.battleOpponentMatches）が無いエントリは、
        // 相手がスピリットのときだけ発揮する。battleOpponentMatches があるエントリは下の条件判定に任せる。
        // grantTrigger の targetFilter は tempGranted 側で判定するので、ここでは見ない（そちらが優先）
        if (
            (event === "onBattleWin" || event === "onBattleDestroy" || event === "onBattleLose") &&
            (battleOpponentId !== undefined || battleOpponent !== undefined || battleOpponentKind !== undefined) &&
            !(effect.condition !== undefined && typeof effect.condition === "object" && "battleOpponentMatches" in effect.condition)
        ) {
            // 種別が action で運ばれてきたときはそれをそのまま使う（onBattleLose：破壊が起きた時点で決めたもの。
            // 解決時に id から引き直すと、先に解決した効果で相手が場を離れていた場合に発揮しなくなる）
            if (battleOpponentKind !== undefined) {
                if (!battleKindMatches(battleOpponentKind)) return false
            } else {
                const other = battleOpponentId !== undefined ? findSpiritAny(state, battleOpponentId)?.inst : undefined
                const otherInst = other ?? battleOpponent
                if (!otherInst || !battlePartnerMatchesKinds(otherInst)) return false
            }
        }
        if (
            effect.condition !== undefined &&
            !triggeredConditionMet(state, owner, src, selfInstance, level, effect.condition, {
                targetInstanceId,
                byFushi,
                byOpponent,
                leftByOpponent,
                blockedByDirectedTarget,
                paidOriginalCost,
                paidCost,
                keyword: effect.keyword,
            })
        ) return false
        if (stopped(asAttackEffect === true ? "onAttack" : printedTrigger(effect, side, src === selfInstance ? rewrites : { ...rewrites, summonToAttack: false }))) return noteStopped()
        if (effect.uniqueByName === true) {
            const key = `${getCard(src.cardId).name}:${effect.id}`
            if (seenUniqueByName.has(key)) return false
            seenUniqueByName.add(key)
        }
        return true
    }
    const noteStopped = (): false => {
        if (!anyStopped) log(state, `${getCard(selfInstance.cardId).name}の効果は発揮されなかった。`)
        anyStopped = true
        return false
    }
    // 付与された誘発効果（kind: "effectGrant"。アルカナビースト・ケン）：持ち主フィールドの発生源から
    // target/nameIncludes 一致でこのインスタンスに継続付与された誘発効果を、静的effectsの末尾に合成する
    // （grantedのlevelsは常に有効扱い。発生源自身もnameIncludes一致すれば対象に含む）
    // 加えて、timedEffect の grantTrigger でこの個体1体に直接付与された、このターン限りの
    // 誘発効果も同様に合成する（BS08メテオストーム・G47-20 BS47-CP07）
    const tempGranted: { action: EffectAction; grantId?: string; mandatoryOnce?: true }[] = []
    for (const [ri, rec] of timedRecordsOn(state, selfInstance).entries()) {
        for (const [ci, g] of rec.content.entries()) {
            if (g.type !== "grantTrigger") continue
            if (!firesAt(g, event, side, rewrites) || (g.battleRole !== undefined && g.battleRole !== battleRole)) continue
            if (stopped(printedTrigger(g, side, rewrites))) {
                noteStopped()
                continue
            }
            if (g.targetFilter !== undefined) {
                const otherId = targetInstanceId ?? battleOpponentId
                const other = otherId !== undefined ? findSpiritAny(state, otherId) : null
                if (other == null || !matchesTarget(state, other.pid, other.inst, g.targetFilter as unknown as ResolvedTargetFilter)) continue
            }
            const grantId =
                g.oncePerTurn === true
                    ? `grantTrigger:${rec.ownerPid}:${rec.sourceInstanceId ?? rec.sourceCardId ?? ri}:${g.trigger}:${ci}`
                    : undefined
            if (grantId !== undefined && isOnceUsed(state, owner, selfInstance, { id: grantId }, "triggeredUsedTurn")) continue
            tempGranted.push({
                action: g.optional ? { type: "grantedTriggerAskInternal", action: g.action } : g.action,
                ...(grantId !== undefined ? { grantId, ...(g.optional !== true ? { mandatoryOnce: true as const } : {}) } : {}),
            })
        }
    }
    const grantedActions: { action: EffectAction; grantId?: string; grantSource?: GrantSourceRef; mandatoryOnce?: true }[] = onlyEffectIds !== undefined || asCard !== undefined ? [] : [
        ...collectGrantedTriggerActions(state, owner, selfInstance, event, targetInstanceId, battleRole, wasAttacker, byOpponent).filter(() => !stopped(event) || noteStopped()),
        ...tempGranted,
    ]

    // ⚠️ **合体しているブレイヴの誘発効果もここで発火させる**（docs/design/BRAVE.md §4）。
    // 継続効果は effectSources が拾うが、**誘発は個体ごとの fireTrigger を通る**ため、
    // ここで合流させないと【合体時】の『アタック時』『バトル時』などが一度も発火しない
    // （2026-08-25 に実カードで発覚。coverage:effects が「一度も適用されていない」と報告した）。
    //
    // **self はホストのまま**にする：合体スピリットは1体なので、効果文の「このスピリット」は
    // 合体スピリット＝ホスト側の個体を指す（refresh{target:"self"}・selfBuff などが正しく当たる）。
    // レベル判定だけはブレイヴ側の合体状態のレベル表を引く必要があるので、発生源を持ち回る
    if (event === "onAttack" || (event === "onBlock" && (rewrites.attackToBlock || rewrites.combinedAttackToBlock))) delete selfInstance.combinedAttackRepeated
    // cardId：src のカードに無いエントリを借りているときの、エントリの載っているカード
    const entries: { effect: EffectDef; src: CardInstance; cardId?: string; gainId?: string }[] = [
        ...card.effects.map((e) => ({ effect: bindEntry(e, selfInstance), src: selfInstance })),
        ...(asCard !== undefined || onlyEffectIds !== undefined ? [] : gainedTrashTriggers(state, owner, selfInstance, event, level)),
        ...(asCard !== undefined ? [] : [
            ...bravesOf(state.players[owner], selfInstance),
            ...state.players[owner].battleVirtualInstances.filter((b) => b.lentImajinHostId === selfInstance.instanceId),
            ...lentSpiritsOf(state.players[owner], selfInstance),
        ]).flatMap((b) =>
            getCard(b.cardId).effects.map((e) => ({ effect: bindEntry(wrapWithRepeat(state, owner, selfInstance, b, e), b), src: b })),
        ),
        // このバトルの間与えられた別カードのエントリ（イリテバンが借りた結果連動型）。「このスピリット」は借りた側（#505）
        ...(asCard !== undefined ? [] : timed).flatMap((c) =>
            c.type === "grantEntry" && "cardId" in c ? getCard(c.cardId).effects.filter((e) => e.id === c.effectId).map((e) => ({ effect: bindEntry(e, selfInstance), src: selfInstance, cardId: c.cardId })) : [],
        ),
    ]
    const isOpponentLeaveTrigger = (effect: Extract<EffectDef, { kind: "triggered" }>): boolean => {
        const cond = effect.condition
        if (typeof cond !== "object" || cond === null) return false
        return (
            (event === "onDestroy" && "selfDestroyedByOpponent" in cond && cond.selfDestroyedByOpponent === true) ||
            (event === "onVanish" && "selfVanishedByOpponent" in cond && cond.selfVanishedByOpponent === true)
        )
    }
    const markOpponentLeaveFired = (effect: Extract<EffectDef, { kind: "triggered" }>): void => {
        if (!isOpponentLeaveTrigger(effect)) return
        if (selfInstance.waiting?.kind === "destroy" || selfInstance.waiting?.kind === "vanish") {
            selfInstance.waiting.firedOpponentLeaveTrigger = true
        }
    }
    const markOnKourinFired = (): void => {
        if (event === "onKourin") selfInstance.onKourinFiredTurn = state.turn
    }
    // 『召喚時』の発揮には、どの効果かを載せる（相手が引き取れる。P17-17）。『アタック時』として発揮するときは対象外（Q18046）
    const withSummonEffect = (a: EffectAction, entry: { effect: EffectDef; src: CardInstance; cardId?: string }): EffectAction =>
        event !== "onSummon" || asAttackEffect === true
            ? a
            : stampSummonEffect(a, { cardId: entry.cardId ?? asCard?.cardId ?? entry.src.cardId, effectId: entry.effect.id, level: entry.src === selfInstance ? level : currentLevel(entry.src).level })
    // F52B-13（BS52-TX03(A)-3・Q23105〜Q23107）：スピリットの『召喚/煌臨/転醒時』効果には無効化割り込み用の印を載せる
    const withSpiritTriggerNegate = (a: EffectAction, entry: { effect: EffectDef; src: CardInstance; cardId?: string }): EffectAction =>
        (event !== "onSummon" && event !== "onKourin" && event !== "onFlip") || asAttackEffect === true || instKind(selfInstance) !== "spirit"
            ? a
            : stampSpiritTriggerNegate(a, {
                  trigger: event,
                  sourceInstanceId: selfInstance.instanceId,
                  sourceCardId: entry.cardId ?? asCard?.cardId ?? entry.src.cardId,
                  effectDefId: entry.effect.id,
              })
    const resolveEntry = (entry: { effect: EffectDef; src: CardInstance; cardId?: string }): void => withWaitingEvent(state, waitingEventFor(related, selfInstance, state.waitingEvent), () => {
        const effect = entry.effect as Extract<EffectDef, { kind: "triggered" }>
        // 相手による消滅/破壊時効果を発揮し始める入口で1回だけ印を付ける（SD34-011 Lv2・Q24203）
        markOpponentLeaveFired(effect)
        // 『このスピリットの煌臨時』効果の解決に入る時点で1回だけ発揮ターンを記録する（LM17-02 等）
        markOnKourinFired()
        // ターン1回の消費は**発揮する直前**に記録する（解決中に中断が入っても再発揮させない）。
        // 実際には発揮しなかったとき（コストを払えず不発／確認を断った）は下で巻き戻す
        // （RULES_BATSPI_WIKI.md。2026-09-16 ユーザー確定）
        const onceTarget = entry.src.lentImajinHostId !== undefined ? selfInstance : entry.src
        if (effect.oncePerTurn === true) {
            markOnceUsed(state, owner, onceTarget, effect, "triggeredUsedTurn")
            delete state.effectFizzled
        }
        if (effect.oncePerAttackStep === true) {
            ;(onceTarget.triggeredUsedAttackStep ??= {})[effect.id] = state.attackStepSeq ?? 0
            delete state.effectFizzled
        }
        // 〔ゲームに1回：同名〕の消費も発揮する直前に記録する（巻き戻しは oncePerTurn と同じ条件で）
        if (effect.oncePerGameByName === true) {
            const name = getCard(entry.src.cardId).name
            const names = state.players[owner].usedOncePerGameNames ?? []
            if (!names.includes(name)) state.players[owner].usedOncePerGameNames = [...names, name]
            delete state.effectFizzled
        }
        if (effect.oncePerGameByKeyword !== undefined) {
            claimGameKeyword(state, owner, effect.oncePerGameByKeyword)
            delete state.effectFizzled
        }
            const actOf = (a: EffectAction): EffectAction => {
                const stamped = event === "onAttack" ? stampOnAttackMill(a) : a
                const wrapped = withSpiritTriggerNegate(withSummonEffect(wrapKeywordResolution(state, owner, withStackedOnto(stamped, stackedOnto), effect.keyword, selfInstance), entry), entry)
                return suppressOpponentBurst === true ? { type: "suppressOpponentBurst", action: wrapped } : wrapped
            }
            const promptText =
                effect.keyword === "cBreak" && effect.action.type === "spendCount"
                    ? `${getCard(entry.src.cardId).name}の【Cブレイク：${effect.action.count}】を発動しますか？（カウント ${countOf(state, owner)} → ${countOf(state, owner) - effect.action.count}）`
                    : `${getCard(entry.src.cardId).name}の効果を発動しますか？`
            state.resumeEffectDefId = effect.id
            // 「〜できる」（optional）は実対戦では発動可否をプレイヤーに確認する。
            // interactiveTargets=false（テスト）では従来どおり常に発動する
            if (effect.optional && state.interactiveTargets) {
                requestActivationConfirm(
                    state,
                    owner,
                    promptText,
                    actOf(effect.action),
                    selfInstance,
                    effect.oncePerTurn === true || effect.oncePerGameByName === true || effect.oncePerGameByKeyword !== undefined
                        ? {
                              instanceId: onceTarget.instanceId,
                              effectId: effect.id,
                              ...(effect.oncePerGameByName === true ? { oncePerGameName: { pid: owner, name: getCard(entry.src.cardId).name } } : {}),
                              ...(effect.oncePerGameByKeyword !== undefined ? { oncePerGameKeyword: { pid: owner, keyword: effect.oncePerGameByKeyword } } : {}),
                          }
                        : undefined,
                    // 発生源のカードはエントリの持ち主（合体中のブレイヴならブレイヴ。self はホストのまま。#1099）
                    { targetInstanceId: effect.eventTarget === "ignore" ? undefined : targetInstanceId, sourceCardId: entry.src.cardId, sourceInstanceId: entry.src.instanceId, ...(effect.colorlessColorOnly === true ? { sourceColors: [] } : {}), ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}) },
                )
            } else {
                // 中の pay が確認で止まると、下の effectFizzled による巻き戻しは再開前に通り過ぎる。断った／不発のときに戻せるよう pay に渡す
                const raw = actOf(effect.action)
                const action = effect.oncePerTurn === true ? markPays(raw, { onceRevert: { instanceId: onceTarget.instanceId, effectId: effect.id } }) : raw
                // self はホストでも発生源はエントリの持ち主（合体中ブレイヴならブレイヴ。通知・名前は発生源で出す。#1113）
                resolveAction(state, owner, selfInstance, action, effect.eventTarget === "ignore" ? undefined : targetInstanceId, effect.colorlessColorOnly === true ? [] : undefined, undefined, undefined, undefined, entry.src.cardId, undefined, undefined, entry.src.instanceId, undefined, paidWithSoulCore, soulCoreAtLeave)
            }
        // コストを払えないなどで何も起きなかったら、「ターンに1回」の消費を戻す
        if (effect.oncePerTurn === true && state.effectFizzled) {
            revertOncePerTurn(state, onceTarget, effect.id)
            delete state.effectFizzled
        }
        if (effect.oncePerAttackStep === true && state.effectFizzled) {
            if (onceTarget.triggeredUsedAttackStep) delete onceTarget.triggeredUsedAttackStep[effect.id]
            delete state.effectFizzled
        }
        if (effect.oncePerGameByName === true && state.effectFizzled) {
            const name = getCard(entry.src.cardId).name
            state.players[owner].usedOncePerGameNames = (state.players[owner].usedOncePerGameNames ?? []).filter((n) => n !== name)
            delete state.effectFizzled
        }
        if (effect.oncePerGameByKeyword !== undefined && state.effectFizzled) {
            releaseGameKeyword(state, owner, effect.oncePerGameByKeyword)
            delete state.effectFizzled
        }
    })
    const startedDestroyWaiting = event === "onDestroy" && isDestroyWaiting(selfInstance)
    // 【超進化】を先に解決して自分が場を離れたら（戻す待機に入ったら）、このスピリットの残りの『アタック時』『ブロック時』は発揮しない（Q1124）。
    // ほかの「自分を戻すことで〜」のカードには広げていない（公式の答えは【超進化】だけ）
    const hasChoshinka =
        (event === "onAttack" || event === "onBlock") &&
        entries.some((e) => e.src === selfInstance && e.effect.kind === "triggered" && e.effect.keyword === "choshinka" && matches(e.effect, e.src))
    // entry を省略したら付与された誘発（このスピリット自身の効果）
    const stopsAfterChoshinka = (entry?: { effect: EffectDef; src: CardInstance }): boolean =>
        hasChoshinka && (entry === undefined || (entry.src === selfInstance && !(entry.effect.kind === "triggered" && entry.effect.keyword === "choshinka")))
    const stoppedByChoshinka = (entry?: { effect: EffectDef; src: CardInstance }): boolean =>
        stopsAfterChoshinka(entry) && (!isStillOnField(state, owner, selfInstance.instanceId) || isReturnWaiting(selfInstance))
    // 後で解決するエントリのフレーム。並べ替えの列（collect）と、選択待ちで中断した残り（下のループ）の両方がこれを使う
    // （#437 F3：以前は残りを効果の中身だけのフレームで積み、発動確認・誰の効果か・対象・ターン1回の記録・対象の付け替えが落ちた）。
    // 「ターンに1回」はフレームを作る時点で消費済みにする（run 経由の markOnceUsed は冪等。断った／不発なら pay の onceRevert が戻す）
    const entryFrame = (entry: { effect: EffectDef; src: CardInstance; cardId?: string; gainId?: string }): ResumeFrame => {
        const effect = entry.effect as Extract<EffectDef, { kind: "triggered" }>
        const onceTarget = entry.src.lentImajinHostId !== undefined ? selfInstance : entry.src
        markOpponentLeaveFired(effect)
        if (effect.oncePerTurn === true) markOnceUsed(state, owner, onceTarget, effect, "triggeredUsedTurn")
        if (effect.oncePerAttackStep === true) {
            ;(onceTarget.triggeredUsedAttackStep ??= {})[effect.id] = state.attackStepSeq ?? 0
        }
        if (effect.oncePerGameByName === true) {
            const name = getCard(entry.src.cardId).name
            const names = state.players[owner].usedOncePerGameNames ?? []
            if (!names.includes(name)) state.players[owner].usedOncePerGameNames = [...names, name]
        }
        if (effect.oncePerGameByKeyword !== undefined) {
            claimGameKeyword(state, owner, effect.oncePerGameByKeyword)
        }
        const target = effect.eventTarget === "ignore" ? undefined : targetInstanceId
        const stamped = event === "onAttack" ? stampOnAttackMill(effect.action) : effect.action
        const innerRaw = withSpiritTriggerNegate(withSummonEffect(wrapKeywordResolution(state, owner, withStackedOnto(stamped, stackedOnto), effect.keyword, selfInstance), entry), entry)
        const raw = suppressOpponentBurst === true ? { type: "suppressOpponentBurst" as const, action: innerRaw } : innerRaw
        const framePrompt =
            effect.keyword === "cBreak" && effect.action.type === "spendCount"
                ? `${getCard(entry.src.cardId).name}の【Cブレイク：${effect.action.count}】を発動しますか？（カウント ${countOf(state, owner)} → ${countOf(state, owner) - effect.action.count}）`
                : `${getCard(entry.src.cardId).name}の効果を発動しますか？`
        const frameOnceRevert =
            effect.optional && (effect.oncePerTurn === true || effect.oncePerGameByName === true || effect.oncePerGameByKeyword !== undefined)
                ? {
                      instanceId: onceTarget.instanceId,
                      effectId: effect.id,
                      ...(effect.oncePerGameByName === true ? { oncePerGameName: { pid: owner, name: getCard(entry.src.cardId).name } } : {}),
                      ...(effect.oncePerGameByKeyword !== undefined ? { oncePerGameKeyword: { pid: owner, keyword: effect.oncePerGameByKeyword } } : {}),
                  }
                : undefined
        return {
            kind: "action",
            selfInstanceId: selfInstance.instanceId,
            action: effect.oncePerTurn === true ? markPays(raw, { onceRevert: { instanceId: onceTarget.instanceId, effectId: effect.id } }) : raw,
            actorPid: owner,
            ...frameWaitingEvent(related, selfInstance),
            ...(startedDestroyWaiting ? { requiresPendingDestructionOf: selfInstance.instanceId } : {}),
            ...(stopsAfterChoshinka(entry) ? { requiresActiveOnFieldOf: selfInstance.instanceId } : {}),
            levelRecheck: { instanceId: entry.src.instanceId, effectId: entry.gainId ?? effect.id },
            effectDefId: effect.id, // 列の後ろで解決しても、画面がどの効果かを出せるようにする
            // 確認・対象選択の発生源カードはエントリの持ち主（合体中のブレイヴならブレイヴ。#1099）
            sourceCardId: entry.src.cardId,
            sourceInstanceId: entry.src.instanceId,
            ...(target !== undefined ? { targetInstanceId: target } : {}),
            ...(frameOnceRevert !== undefined ? { onceRevert: frameOnceRevert } : {}),
            ...(effect.optional && state.interactiveTargets ? { confirmPrompt: framePrompt } : {}),
            ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
        }
    }
    // entryFrame が付けた使用記録を戻す
    const unclaimEntry = (entry: { effect: EffectDef; src: CardInstance }): void => {
        const effect = entry.effect as Extract<EffectDef, { kind: "triggered" }>
        const onceTarget = entry.src.lentImajinHostId !== undefined ? selfInstance : entry.src
        if (effect.oncePerTurn === true) revertOncePerTurn(state, onceTarget, effect.id)
        if (effect.oncePerAttackStep === true && onceTarget.triggeredUsedAttackStep) delete onceTarget.triggeredUsedAttackStep[effect.id]
        if (effect.oncePerGameByName === true) {
            const name = getCard(entry.src.cardId).name
            state.players[owner].usedOncePerGameNames = (state.players[owner].usedOncePerGameNames ?? []).filter((n) => n !== name)
        }
        if (effect.oncePerGameByKeyword !== undefined) {
            releaseGameKeyword(state, owner, effect.oncePerGameByKeyword)
        }
    }
    // 付与された誘発の解決。oncePerTurn の付与（grantId 付き）は、エントリ側の resolveEntry と同じ作法で、
    // 解決時に受け手個体へ記録し、確認式（断ったら revertTriggered の作法で戻る）にして、不発なら戻す
    const resolveGranted = (g: { action: EffectAction; grantId?: string; mandatoryOnce?: true }): void => withWaitingEvent(state, waitingEventFor(related, selfInstance, state.waitingEvent), () => {
        markOnKourinFired()
        const baseAct = withStackedOnto(event === "onAttack" ? stampOnAttackMill(g.action) : g.action, stackedOnto)
        const gAct: EffectAction = suppressOpponentBurst === true ? { type: "suppressOpponentBurst", action: baseAct } : baseAct
        if (g.grantId === undefined) {
            resolveAction(state, owner, selfInstance, gAct, targetInstanceId, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, paidWithSoulCore, soulCoreAtLeave)
            return
        }
        markOnceUsed(state, owner, selfInstance, { id: g.grantId }, "triggeredUsedTurn")
        delete state.effectFizzled
        if (state.interactiveTargets && g.mandatoryOnce !== true) {
            requestActivationConfirm(
                state,
                owner,
                activationPrompt(selfInstance),
                gAct,
                selfInstance,
                { instanceId: selfInstance.instanceId, effectId: g.grantId },
                { targetInstanceId, ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}) },
            )
        } else {
            resolveAction(state, owner, selfInstance, gAct, targetInstanceId, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, paidWithSoulCore, soulCoreAtLeave)
        }
        if (state.effectFizzled) {
            revertOncePerTurn(state, selfInstance, g.grantId)
            delete state.effectFizzled
        }
    })
    const grantedFrame = (g: { action: EffectAction; grantId?: string; mandatoryOnce?: true }): ResumeFrame => {
        // フレームを作る時点で「ターンに1回」を消費済みにする（entryFrame と同じ作法。run 経由の記録は冪等）
        if (g.grantId !== undefined) markOnceUsed(state, owner, selfInstance, { id: g.grantId }, "triggeredUsedTurn")
        const baseAct = withStackedOnto(event === "onAttack" ? stampOnAttackMill(g.action) : g.action, stackedOnto)
        return {
            kind: "action",
            selfInstanceId: selfInstance.instanceId,
            action: suppressOpponentBurst === true ? { type: "suppressOpponentBurst", action: baseAct } : baseAct,
            actorPid: owner,
            ...frameWaitingEvent(related, selfInstance),
            ...(startedDestroyWaiting ? { requiresPendingDestructionOf: selfInstance.instanceId } : {}),
            ...(stopsAfterChoshinka() ? { requiresActiveOnFieldOf: selfInstance.instanceId } : {}),
            ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
            // 付与エントリの id をフレームに入れて運ぶ。再開側で確認を断ったとき、この id で
            // 「ターンに1回」の記録を戻す（受け手のカードデータには付与エントリが無いため引き直せない）
            ...(g.grantId !== undefined ? { grantId: g.grantId } : {}),
            ...(g.grantId !== undefined && g.mandatoryOnce !== true && state.interactiveTargets ? { confirmPrompt: activationPrompt(selfInstance) } : {}),
            ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
        }
    }
    // 効果の中の回復は、出来事の時点で誘発を集め、効果の出口でまとめて解決する（derivedSettle.ts）
    const pushDeploySource = (): void => {
        ;(state.summonEffectSources ??= []).push({ pid: owner, instanceId: selfInstance.instanceId, cardId: selfInstance.cardId, level, cost: card.cost, colors: instColors(selfInstance) })
    }
    const holdFor = collect === undefined ? derivedHoldId(state, event) : undefined
    const sink = collect ?? (holdFor !== undefined ? [] : undefined)
    if (sink !== undefined) {
        const label = `${state.players[owner].name}の${card.name}`
        const key = `${owner}:${selfInstance.cardId}`
        for (const entry of entries) {
            if (!matches(entry.effect, entry.src)) continue
            // 合体中のブレイヴのエントリは別のカードの効果なので、ホストと別に発揮順を聞く（#545）
            const brave = entry.src !== selfInstance
            const isChoshinka = !brave && entry.effect.keyword === "choshinka"
            sink.push({
                key: brave ? `${owner}:${entry.src.cardId}` : isChoshinka ? `${key}:choshinka` : key,
                firedKey: `${entry.src.instanceId}:${entry.effect.id}`,
                sourceInstanceId: entry.src.instanceId,
                label: brave ? `${state.players[owner].name}の${getCard(entry.src.cardId).name}` : isChoshinka ? `${label}【超進化】` : label,
                run: () => {
                    if (event === "onDeploy") pushDeploySource()
                    resolveEntry(entry)
                    if (event === "onDeploy" && !state.pendingChoice) finishSummonEffect(state)
                },
                skip: () => !levelStillMet(state, { instanceId: entry.src.instanceId, effectId: entry.gainId ?? entry.effect.id }) || stoppedByChoshinka(entry),
                frame: entryFrame(entry),
                unclaim: () => unclaimEntry(entry),
            })
        }
        for (const g of grantedActions) {
            sink.push({
                key,
                // 付与された誘発はエントリ id が無いことがあるので、付与元か grantId かアクションの中身で識別する
                firedKey: g.grantSource !== undefined
                    ? `${selfInstance.instanceId}:granted:${g.grantSource.instanceId}:${g.grantSource.effectId}`
                    : `${selfInstance.instanceId}:granted:${g.grantId ?? JSON.stringify(g.action)}`,
                sourceInstanceId: selfInstance.instanceId,
                label,
                run: () => {
                    if (event === "onDeploy") pushDeploySource()
                    resolveGranted(g)
                    if (event === "onDeploy" && !state.pendingChoice) finishSummonEffect(state)
                },
                skip: () => stoppedByChoshinka(),
                frame: grantedFrame(g),
                ...(g.grantId !== undefined ? { unclaim: () => revertOncePerTurn(state, selfInstance, g.grantId!) } : {}),
            })
        }
        if (holdFor !== undefined) holdDerived(state, holdFor, sink)
        return
    }
    if (event === "onDeploy") pushDeploySource()
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        const effect = entry?.effect
        if (!entry || !effect || !matches(effect, entry.src)) continue
        if (startedDestroyWaiting && !isDestroyWaiting(selfInstance)) return
        if (stoppedByChoshinka(entry)) continue
        resolveEntry(entry)
        // 選択待ちが立ったら、残りの一致エントリ＋付与分をqueueに積んで中断する
        if (state.pendingChoice) {
            const remaining = entries.slice(i + 1).filter((x) => matches(x.effect, x.src))
            pushResumeFrames(state, [...remaining.map(entryFrame), ...grantedActions.map(grantedFrame)])
            return
        }
    }
    for (let i = 0; i < grantedActions.length; i++) {
        const grantedAction = grantedActions[i]
        if (!grantedAction) continue
        if (startedDestroyWaiting && !isDestroyWaiting(selfInstance)) return
        if (stoppedByChoshinka()) continue
        resolveGranted(grantedAction)
        if (state.pendingChoice) {
            const remaining = grantedActions.slice(i + 1)
            pushResumeFrames(state, remaining.map(grantedFrame))
            return
        }
    }
    if (event === "onDeploy" && !state.pendingChoice) finishSummonEffect(state)
}

// アタッカー側の『このスピリットのバトル時』(trigger:"onBattleStart")効果のうち、バトル相手を
// 条件に持つもの（condition.battleOpponentMatches）の効果ID一覧。期間の無い BP+ は aura の heading:"battle" で書くのでここは通らない
// （本体＋合体ブレイヴ）。通常アタックでは onBattleStart はアタック宣言の時点
// （GameEngine.doAttack）で発火するが、その時点ではブロッカーが決まっていないため
// これらは条件不成立で見送られる。ブロック宣言でバトル相手が確定した時点
// （blockDeclared.resolveBlockDeclared）で改めて発火するために使う
export function battleOpponentConditionedOnBattleStartIds(state: GameState, owner: PlayerId, inst: CardInstance): string[] {
    const ids: string[] = []
    for (const src of [inst, ...bravesOf(state.players[owner], inst)]) {
        for (const e of getCard(src.cardId).effects) {
            if (
                e.kind === "triggered" &&
                e.trigger === "onBattleStart" &&
                e.condition !== undefined &&
                typeof e.condition === "object" &&
                "battleOpponentMatches" in e.condition
            ) {
                ids.push(e.id)
            }
        }
    }
    return ids
}

// BS13-007豹竜パンドランサー：「自分のスピリット状態のブレイヴ1体と合体できる。その後、このスピリットが持つ
// 『このスピリットの合体アタック時』効果を発揮させる」。fireTriggerの`entries`は呼び出し時点でのbravesOf
// スナップショットなので、その最中に新たに合体したブレイヴが持ち込む【合体時】onAttackエントリは自然には
// 拾われない。合体が実際に成立したときだけ、ここで改めてbravesOf(host)を取り直して発揮させる
// （合体しなかった／できなかったときは呼ばれないので発揮しない。2026-09-07ユーザー確認）
export function fireCombinedAttackTrigger(
    state: GameState,
    owner: PlayerId,
    host: CardInstance,
    event: TriggerEvent,
): void {
    // 海の主の大口（BS20-072）で抑止されたアタッカーの『アタック時』『バトル時』は、この経路でも撃たない
    if ((event === "onAttack" || event === "onBattleStart") && state.battle?.attackEffectsSuppressed === true && isAttacking(state, host.instanceId)) return
    // 見出し（書き換えを足したもの）で選ぶ。結果連動型は、合体したブレイヴのエントリとして出来事のときに発揮する（#505）
    const rewrites = headingRewritesOn(state, owner, host)
    const entries = bravesOf(state.players[owner], host).flatMap((brave) =>
        getCard(brave.cardId)
            .effects.filter(
                (e): e is Extract<EffectDef, { kind: "triggered" }> =>
                    e.kind === "triggered" &&
                    firesAt(e, event, sideOf(event, "attacker"), rewrites) &&
                    e.whileCombined !== undefined &&
                    entryActive(state, owner, brave, e, currentLevel(brave).level, host) &&
                    braveHostKindMatches(state, owner, brave, e),
            )
            .map((effect) => ({ effect: wrapWithRepeat(state, owner, host, brave, effect) as typeof effect, src: brave })),
    )
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        if (!entry) continue
        const { effect } = entry
        if (effect.optional && state.interactiveTargets) {
            requestActivationConfirm(state, owner, `${getCard(entry.src.cardId).name}の効果を発動しますか？`, effect.action, host, undefined, { sourceCardId: entry.src.cardId, sourceInstanceId: entry.src.instanceId })
        } else {
            // self はホストでも発生源はブレイヴ（通知・名前は発生源で出す。#1113）
            resolveAction(state, owner, host, effect.action, undefined, undefined, undefined, undefined, undefined, entry.src.cardId, undefined, undefined, entry.src.instanceId)
        }
        if (state.pendingChoice) {
            const remaining = entries.slice(i + 1)
            pushResumeFrames(
                state,
                remaining.map((x) => ({ kind: "action" as const, selfInstanceId: host.instanceId, actorPid: owner, action: x.effect.action, sourceCardId: x.src.cardId, sourceInstanceId: x.src.instanceId })),
            )
            return
        }
    }
}

// 付与された誘発（継続の effectGrant と、このターン限りの grantTrigger）を持つか。破壊待機の列に「自身の誘発」を積むかの判定に使う
// wasAttacker は破壊が起きた時点で決めた「この個体がアタッカーだったか」（付与誘発の selfWasAttacker が読む。渡されないときは selfWasAttacker 付きの付与は数えない）
export function hasGrantedTrigger(state: GameState, owner: PlayerId, inst: CardInstance, event: TriggerEvent, wasAttacker?: boolean, byOpponent?: boolean): boolean {
    return collectGrantedTriggerActions(state, owner, inst, event, undefined, undefined, wasAttacker, byOpponent).length > 0 || timedContentsOn(state, inst).some((c) => c.type === "grantTrigger" && c.trigger === event)
}

// 付与された誘発（effectGrant.granted）の発火条件の判定（#1523 PR5。型ごとに1関数）。
// 文字列の条件は破壊時点で決めた事実（ctx）で見る。運ばれてこない経路（hasGrantedTrigger の
// 持ち主確認や、ブレイヴだけの破壊）では発火しない。解決時に state.battle を読まない
function grantedTriggerConditionMet(
    state: GameState,
    cond: NonNullable<Extract<EffectDef, { kind: "effectGrant" }>["granted"]["condition"]>,
    ctx: {
        targetInstanceId: string | undefined
        wasAttacker: boolean | undefined // onDestroy・onBattleEnd：この個体がアタッカーだったか（BS14-032・BS31-044）
        byOpponent: boolean | undefined // 相手によって破壊されたか（onDestroy限定。BS30-028-1）
    },
): boolean {
    if (cond === "selfWasAttacker") return ctx.wasAttacker === true
    if (cond === "selfDestroyedByOpponent") return ctx.byOpponent === true
    if (typeof cond === "object" && "targetMaxCost" in cond) {
        // BS07ライフセービング＝コスト3以下をブロックしたとき。fireTrigger が渡す
        // targetInstanceId（onBlock ならアタッカー）を見る
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        return instMatchesCostFilter(found.inst, { max: cond.targetMaxCost })
    }
    if (typeof cond === "object" && "targetMaxBp" in cond) {
        if (ctx.targetInstanceId === undefined) return false
        const found = findSpiritAny(state, ctx.targetInstanceId)
        if (!found) return false
        return effectiveBp(state, found.pid, found.inst) <= cond.targetMaxBp
    }
    const _exhaustive: never = cond
    return unknownCondition("effectGrant.granted", _exhaustive)
}

// fireTrigger 用: 持ち主(owner)フィールドの kind:"effectGrant" 発生源から、selfInstance に
// 継続付与された誘発効果（trigger一致）のアクション一覧を集める（アルカナビースト・ケン）。
// grantId は granted.oncePerTurn の付与だけに付き、値は付与エントリの id（ターン1回の記録のキー）
function collectGrantedTriggerActions(
    state: GameState,
    owner: PlayerId,
    selfInstance: CardInstance,
    event: TriggerEvent,
    targetInstanceId?: string,
    battleRole?: "attacker" | "blocker",
    wasAttacker?: boolean, // onDestroy・onBattleEnd：この個体がアタッカーだったか（resolveOwnDestroyTriggers／fireBattleEndFor から渡す。BS14-032・BS31-044）
    byOpponent?: boolean, // 相手によって破壊されたか（onDestroy限定。granted.condition の selfDestroyedByOpponent が読む。BS30-028-1）
): { action: EffectAction; grantId?: string; grantSource?: GrantSourceRef; mandatoryOnce?: true }[] {
    // effectSources()：このターンだけの仮想発生源（マジックが貸した継続効果。BS03ブリッツ）も含める。
    // 破壊後に誘発する『バトル時』破壊されたとき等は、場を離れた直前の状態を見るので、誘発している個体自身も発生源に含める
    // ponytail: 同時に場を離れた別の発生源は拾わない。要るカードが出たら破壊直前の発生源を控える
    const fieldSources = effectSources(state, owner)
    const sources = fieldSources.includes(selfInstance) ? fieldSources : [...fieldSources, selfInstance]
    const actions: { action: EffectAction; grantId?: string; grantSource?: GrantSourceRef; mandatoryOnce?: true }[] = []
    const grantedBodies = new Set<Keyword>()
    const grantedKidoColors = new Set<string>()
    const seenUniqueByName = new Set<string>()
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "effectGrant") continue
            // 貸す効果（lendFrom）は、貸すエントリ自身の見出しで発揮の時を決める（下）
            // 付与された『召喚時』も、対象スピリットの『召喚時』が『アタック時』に変更されていればアタック時に発揮する（SD36-004）
            const summonToAttack = headingRewritesOn(state, owner, selfInstance).summonToAttack
            const grantedFires = effect.granted.trigger === "onSummon" && summonToAttack ? event === "onAttack" : effect.granted.trigger === event
            if (effect.lendFrom === undefined && !grantedFires) continue
            if (!grantReaches(state, owner, source, effect, selfInstance)) continue
            if (effect.uniqueByName === true) {
                const uniqueKey = `${getCard(source.cardId).name}:${effect.id}`
                if (seenUniqueByName.has(uniqueKey)) continue
                seenUniqueByName.add(uniqueKey)
            }
            if (
                effect.granted.condition !== undefined &&
                !grantedTriggerConditionMet(state, effect.granted.condition, { targetInstanceId, wasAttacker, byOpponent })
            ) continue
            if (effect.lendFrom !== undefined) {
                const holders = effect.lendFrom === "self" ? [selfInstance] : bravesOf(state.players[owner], source)
                const lv = effect.lendFrom === "self" ? currentLevel(selfInstance).level : sourceLevel
                for (const holder of holders) {
                    for (const e of getCard(holder.cardId).effects) {
                        // 見出し（書き換えを足したもの）が『アタック時』の【合体時】エントリ。結果連動型も、その出来事のときに発揮する（#505）
                        const rewrites = headingRewritesOn(state, owner, selfInstance)
                        if (e.kind !== "triggered" || e.whileCombined === undefined || !firesAs(e, rewrites).includes("attack")) continue
                        if (!firesAt(e, event, sideOf(event, battleRole), rewrites)) continue
                        if (e.levels !== null && !e.levels.includes(lv)) continue
                        // 借りた側（selfInstance）で条件を見る（スピリット状態の 056 は 055 と合体していない）。
                        // 条件は素通りさせず、通常の誘発と同じ判定を通す（#1532 C-7）。
                        // 「このスピリット」を読む軸は借りて実際にアタックした個体で読む
                        if (
                            e.condition !== undefined &&
                            !triggeredConditionMet(state, owner, selfInstance, selfInstance, currentLevel(selfInstance).level, e.condition, {
                                targetInstanceId,
                                byFushi: undefined,
                                byOpponent,
                                blockedByDirectedTarget: undefined,
                                paidOriginalCost: undefined,
                                keyword: e.keyword,
                            })
                        ) continue
                        actions.push({ action: wrapKeywordResolution(state, owner, e.action, e.keyword, selfInstance) })
                        noteCoverage(effect, "effectGrant")
                    }
                }
                continue
            }
            const body = effect.granted.keywordBody
            if (body === "kido") {
                const grantColors = kidoActionColors(effect.granted.action)
                const held = instStaticKidoColors(state, owner, selfInstance)
                if (grantColors.length > 0 && grantColors.every((c) => held.includes(c) || grantedKidoColors.has(c))) continue
                for (const c of grantColors) grantedKidoColors.add(c)
            } else if (body !== undefined) {
                if (grantedBodies.has(body) || instHasStaticKeyword(selfInstance, body)) continue
                grantedBodies.add(body)
            }
            const grantSource: GrantSourceRef = { instanceId: source.instanceId, effectId: effect.id }
            const boundAction = bindGrantSourceToAction(effect.granted.action, grantSource)
            if (effect.granted.oncePerTurn === true) {
                // 付与誘発のターン1回（BS29-X01。Q5189）：受け手個体ごとに、付与エントリの id をキーに記録する。
                // 使用済みなら候補に出さない（記録と巻き戻しは解決側＝fireTrigger の resolveGranted／grantedFrame）
                if (isOnceUsed(state, owner, selfInstance, { id: effect.id }, "triggeredUsedTurn")) continue
                noteCoverage(effect, "effectGrant")
                actions.push({ action: wrapKeywordResolution(state, owner, boundAction, body, selfInstance), grantId: effect.id, grantSource, ...(effect.granted.mandatoryOnce === true ? { mandatoryOnce: true as const } : {}) })
            } else {
                noteCoverage(effect, "effectGrant")
                actions.push({ action: wrapKeywordResolution(state, owner, boundAction, body, selfInstance), grantSource })
            }
        }
    }
    return actions
}

// 発動確認の文面（3種の誘発で同じ形を使う）
export function activationPrompt(inst: CardInstance): string {
    return `${getCard(inst.cardId).name}の効果を発動しますか？`
}

// optional な誘発の残りは、再開時も**発動確認から**始める（確認なしの自動発動を防ぐ）。
// exactOptionalPropertyTypes のため、付けないときはキー自体を出さない
export function confirmPromptIfOptional(
    state: GameState,
    inst: CardInstance,
    optional: boolean | undefined,
): { confirmPrompt?: string } {
    return optional === true && state.interactiveTargets ? { confirmPrompt: activationPrompt(inst) } : {}
}

// 発生源がまだ持ち主のフィールドに居るか（スピリット／ネクサスのどちらでも）。
// 「集めてから解決する」形では、先に解決した効果で発生源が破壊されうるので都度確かめる
export function isStillOnField(state: GameState, pid: PlayerId, instanceId: string): boolean {
    // 合体中のブレイヴも「場にいる」（効果の発生源になる。BRAVE.md §2.3）。
    // ここを spirits/nexuses だけにすると、【合体時】の fieldEvent が丸ごと飛ばされる
    if (isOnFieldAnyZone(state.players[pid], instanceId)) return true
    const lent = state.players[pid].turnVirtualInstances.find((v) => v.lentSpiritHostId !== undefined && v.instanceId === instanceId)
    return lent !== undefined && state.players[pid].field.spirits.some((s) => s.instanceId === lent.lentSpiritHostId)
}

// フィールドイベント誘発「自分のスピリット上のコアが相手の効果でリザーブ/トラッシュへ置かれたとき」
// （極光の大地）。spiritOwnerPid視点で発火し、affectedCount=影響を受けたスピリット数（従来どおりのeventCount）。
// removedCoreCount指定時は「取り除かれたコア数」も渡す（countMode:"cores"のエントリのみ使う。BS06希望の大灯台Lv1）。
// removeCores / removeCoresToTrash / removeCoresToVoid（actorPid !== ownerPidのとき）から呼ばれる
export function notifySpiritCoresRemovedByOpponent(
    state: GameState,
    spiritOwnerPid: PlayerId,
    affectedCount: number,
    removedCoreCount?: number,
): void {
    if (affectedCount < 1 || state.winner) return
    fireFieldEventTriggers(
        state,
        spiritOwnerPid,
        "ownSpiritCoresRemovedByOpponent",
        undefined,
        undefined,
        undefined,
        affectedCount,
        removedCoreCount !== undefined ? { coresRemoved: removedCoreCount } : undefined,
    )
}

// 『このスピリットのアタック時』から解決するアクション木の中のデッキ破棄に fromOnAttack を貼る
// （F21：pendingChoice で中断・再開しても印がアクションに残るよう state ではなく木に持たせる）
export function stampOnAttackMill(a: EffectAction): EffectAction {
    if (a.type === "discard" && a.from === "deck") return { ...a, fromOnAttack: true }
    if (a.type === "sequence" || a.type === "simultaneous") {
        // 印を貼る所が無ければ元の物を返す（効果の通知は、カードデータの action と同じ物かで効果を引く）
        const actions = a.actions.map(stampOnAttackMill)
        return actions.every((x, i) => x === a.actions[i]) ? a : { ...a, actions }
    }
    if (a.type === "if") {
        return { ...a, then: stampOnAttackMill(a.then), ...(a.else !== undefined ? { else: stampOnAttackMill(a.else) } : {}) }
    }
    if (a.type === "pay") {
        return { ...a, cost: stampOnAttackMill(a.cost), then: stampOnAttackMill(a.then) }
    }
    if (a.type === "chooseActionMode") {
        return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map(stampOnAttackMill) })) }
    }
    return a
}

