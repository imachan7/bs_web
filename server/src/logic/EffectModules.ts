// キーワード効果・誘発効果ハンドラの集約と実行
// キーワードごとの処理は keywords/（【バースト】は keywords/burst.ts）、デッキ破棄は zones/mill.ts、疲労・回復は state/exhaust.ts、
// 継続効果の再計算は state/continuous.ts、対象の選び方と選択待ちの発行は targeting.ts、召喚時の誘発と無償召喚は summon.ts に分けてある。
import { takeNexusOffField } from "./nexusZone"
import { matchingGrandwalkers, nexusInstances, referencedNexuses } from "../../../shared/rules/grandwalker"
import { isOnceUsed, markOnceUsed } from "./oncePerTurn"
import { payAutoPlan } from "./payCost"
import { onDeckRemoveTop } from "./zones/deckFaceUp"
import { isTrashWaiting, isWaiting } from "../../../shared/rules/waiting"
import { coreRemovalAllowed } from "./coreGate"
import { autoPayPlan, costPayPlan } from "../../../shared/rules/coreGate"
export { autoPayPlan, costPayPlan }
import { entryActive } from "../../../shared/rules/effectStop"
import { destroyBonusSourceColorOk } from "../../../shared/rules/targetCandidates"
import { isOpponentSpiritSuppressedDuringSummon } from "../../../shared/rules/summonSuppression"
import { unknownCondition } from "../../../shared/unknownCondition"
import { noteAction, noteCoverage } from "../../../shared/coverage"
import { chimeiBase, chimeiBonus } from "./keywords/chimei"
import { recordBp, refreshLevelAsOverrides } from "./state/continuous"
import { askTargetNegateIfNeeded, tryPayableTargetNegate } from "./targetNegate"
import { tryOfferMillInterruptForAction } from "./millInterrupt"
import { offerSummonEffectTakeover } from "./summonEffectTakeover"
import { consumeVoidCoreWrapSnapshotCapture, hasVoidCoreEffectRepeatCard, maybeWrapVoidCoreEffectRepeat, noteVoidCoreGained } from "./voidCoreEffectRepeat"
import { requestCardChoice } from "./targeting"
import { finishReplacedLifeLoss, hasVoidCoreFromLife, takeReplacedVoidCores } from "./voidCoreReplace"
import type {
    CardInstance,
    CardType,
    Color,
    DestroyContext,
    EffectAction,
    EffectCounter,
    EffectDef,
    GameEvent,
    GameState,
    PaySource,
    PlayerId,
    ResolvedTargetFilter,
} from "../type"
import { cardIsType, effectSourceTypeMatches, imajinPartnerHost, instLevels, battlers, fieldCandidates, isMagicCard, ownFieldOnlySymbolColor } from "../../../shared/rules"
import { CARD_DB, currentLevel, drawActionDenied, findInstanceAnywhere, findNexus, findSpirit, getCard, log, instMinLevelCores, noteMissedPayAsk, opponentOf, pushResumeFrames, suspend, findBattler } from "./GameState"
// shared/ の純粋述語。外部が EffectModules 経由で import しているため、再エクスポートで名前を残す
// triggers.ts とは相互 import になる（CommonJS の循環 require で安全）
import { destroySpirit, grantedFamilies, vanishNexus } from "./removal"
import { coresGainedFromVoidHandItems, presentSoulCoreTrashedHandCardsForPids, queueSoulCoreTrashedAfterEffect, resolveSoulCoreTrashedHandItems, takeQueuedSoulCoreTrashedPids } from "./handFreeSummon"
import { interruptOtherEffectDrawStreaks } from "./effectDrawStreak"
import { hasDerivedForEffect, settleDerived, hasPendingFramesOfEffect, pushSettleDerivedAfterSeparation } from "./derivedSettle"
import { wouldDeplete, soulCoreInReserve, moveSoulCore, soulCoreOnInstance, normalReserveOf, normalCoresOn } from "./soulCore"
import { fireFieldEventTriggers, notifyHandGained } from "./fieldEventTriggers"
import ACTION_HANDLERS from "./actions"
import { matchesPick } from "./actions/revealAction"
import { magicSlotFor } from "./magic/slot"
import { countZoneCards } from "./zoneCardCount"
import type { ActionCtx } from "./actions/types"
import { handGainDenial } from "./handGate"
import { trashSpiritStateBravesWhenForbidden } from "./braveConditionGate"
import { settleRuleProcessing } from "./ruleProcessing"
import { separateBravesCantCombine } from "./brave"
import type { EffectAttempt, KeywordInfo, Resistance } from "../../../shared/rules"
import {
    activeConstraints,
    auraAmount,
    boardResistanceAgainst,
    auraAppliesTo,
    canDiscardHand,
    checkAuraCondition,
    costCantAct,
    countAuraCounter,
    countNexusesWeighted,
    countSpiritsWeighted,
    countSymbols,
    effectActiveAtLevel,
    effectActiveOn,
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
    hasKeyword,
    instanceSymbolCount,
    instBaseCost,
    instColors,
    instHasColor,
    instHasCost,
    isUntargetableByOpponent,
    isVirtualSource,
    cardNameContains,
    matchesTarget,
    KEYWORDS,
    instMatchesCostFilter,
    matchesFamilyFilter,
    spiritHasFamily,
    spiritHasKeyword,
    spiritHasKeywordOrLabel,
    instIsCombined,
    opponentFieldColorCount,
    fieldColorCount,
    ownSymbolColorCount,
    ownSpiritSymbolColorCount,
    ownDistinctTeamSpiritCount,
} from "../../../shared/rules"
import { randomId } from "../../../shared/randomId"
import { currentRecordScope, lastCoresCount, lastDestroyedCountOf, lastDestroyedLevelOf, lastDestroyedSymbolsOf, lastGrandwalkerCoresOf, lastPlacedCoresOf, lastDrawnCount, lastEmptiedSpiritsOf, lastVanishedOf, lastLeftCostOf, lastMovedCount, lastMovedOf, lastNexusCostOf, lastTargetsOf } from "./record"
import { checkExhaustOnCoreChange, recordCorePlaced } from "./state/exhaust"
export type { KeywordInfo }
export { TENSHO_SUBSTITUTE_REST, TENSHO_SUBSTITUTE_DUMP, TENSHO_SUBSTITUTE_HAND, TENSHO_SUBSTITUTE_HAND_DUMP, tenshoSpecOf, tenshoCandidates, resolveTensho, fireTenshoEvent, flushPendingTenshoEvent, dumpAllCoresTensho, tenshoAfterTargetTrigger, applyTenshoSubstitute, applyTenshoSubstituteCrossSource, tenshoDumpAndDestroy } from "./keywords/tensho"
export { millCapBonusFor, hasFunsaiOnBlock, resolveFunsai } from "./keywords/funsai"
export { hasJugekiOnBlockReplace } from "./keywords/jugeki"
export { hasKyoshuOnBlock } from "./keywords/kyoshu"
export { bofuCountFor, hasBofuOnBlock, hasBofuChooserSelf } from "./keywords/bofu"
export { hasKoboOnBlock, resolveKoboOnBattleEnd } from "./keywords/kobo"
export { millDeck, applyDeckMillNegate, declineDeckMillNegate } from "./zones/mill"
import { millAllowed, noteMilled } from "./zones/mill"
export { checkExhaustOnCoreChange, recordCorePlaced, exhaustSpirit, exhaustNexus, heavyExhaustSpirit, refreshSpirit, fireRefreshedSideEvents, fireExhaustedTriggers, isRefreshBlockedByMark, canExhaustNexus } from "./state/exhaust"
export { offerOpponentMainEndMagic, applyProvocationUse } from "./magic/cast"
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
    effectActiveOn,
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
    hasKeyword,
    instanceSymbolCount,
    instColors,
    instHasColor,
    instHasCost,
    isUntargetableByOpponent,
    isVirtualSource,
    cardNameContains,
    matchesTarget,
    KEYWORDS,
    matchesFamilyFilter,
    spiritHasFamily,
    spiritHasKeyword,
}

// 全カードの系統の重複なしソート済みリスト。CARD_DB は GameState.ts との相互 import で読み込み時点では未初期化のことがあるため、初回参照時に遅延計算する
let allFamiliesCache: string[] | null = null
export function getAllFamilies(): string[] {
    if (allFamiliesCache === null) {
        allFamiliesCache = Array.from(
            new Set(Array.from(CARD_DB.values()).flatMap((c) => c.family)),
        ).sort()
    }
    return allFamiliesCache
}

// ---- クライアント演出用イベント ----

// GameEvent から seq を除いたユニオン（組み込みの Omit だとバリアント固有プロパティが消えるため、分配条件型にしている）
type WithoutSeq<T> = T extends { seq: number } ? Omit<T, "seq"> : never

// seq は state.eventSeq で自動採番。GameEngine.handleAction 冒頭で events をクリアするので、配信されるのは1アクション分だけ
export function emitEvent(state: GameState, event: WithoutSeq<GameEvent>): void {
    state.eventSeq += 1
    state.events.push({ ...event, seq: state.eventSeq } as GameEvent)
}

// ---- キーワードレジストリ ----
// 挙動（召喚やコア移動の可否）は GameEngine / RuleValidator が hasKeyword で参照する。ここは存在と表示名の管理のみ


// カードに効果の記述を持たない（＝バニラ）か。Wiki由来の効果原文（card.effect）が空文字のカードを指す

// 実コストまたは道化師クランの tempAlsoCosts のいずれかで指定コストとして扱われるか（コスト一致判定は必ずこちらを使う）

// 効果が現在のレベルで有効か（levels が null ならレベル不問）

// 状態を考慮したキーワード判定（静的 ‖ tempKeywords ‖ 持ち主フィールドからの keywordGrant）。

// spiritHasKeyword の keywordGrant 判定だけを切り出したもの。レベル判定を保ったまま静的判定を別に行う呼び出し元用

// このインスタンスが、いま解決中の効果を「受けない」状態か。破壊・コア除去・疲労・バウンス等の各ガードから呼ぶ。
// **新しい「効果を受けない」ルールはここへ足すこと**。
// 内訳: ① globalConstraint "battlingEffectImmune"：バトル中の両陣営スピリットはスピリット/マジックの効果を受けない（ネクサスの効果は通る）
// 【耐性を見る唯一の入口】この操作が、この対象に、この発生源から通るか。
// 防がれるなら理由（ResistanceCategory とログ用ラベル）を、通るなら null を返す。
//
// **相手のスピリット／ネクサスに何かをするハンドラは、個別の耐性述語を並べずにこれを1回呼ぶこと。**
// 判定表は shared/rules.boardResistanceAgainst（クライアントの対象ハイライトも同じ表を使う）。
// ここが上乗せするのは、効果解決中の一時状態で決まる ① 相手のスピリットの『召喚時』効果を受けない（state.resolvingSummonTriggerPid）
// と、コストを支払わせる ③【迷彩】④円卓。③④は支払いの副作用があり shared/rules（純粋な述語の層）に置けない。
// クライアントの対象ハイライトに出ないのは正しい：【迷彩】は払えれば対象になり、円卓も対象にはなってよい
export function resistanceAgainst(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
): Resistance | null {
    // ② 発生源がスピリットで、いま召喚時効果を解決中、かつその持ち主が対象の持ち主と異なるときだけ効く
    const summonPid = state.resolvingSummonTriggerPid
    if (
        attempt.pierce === undefined &&
        summonPid !== undefined &&
        attempt.sourceType === "spirit" &&
        summonPid !== targetOwnerPid &&
        activeConstraints(state, targetOwnerPid, target).some((c) => c.type === "immuneToOpponentSummonEffects")
    ) {
        return { category: "summonEffectImmune", label: "相手のスピリットの召喚時効果を受けない" }
    }
    // バースト効果の解決中は burst を立てる（against:"burst"の耐性が読む。発生源の種別とは別の軸）
    const withBurst = state.currentEffectSource?.burst === true && attempt.burst === undefined ? { ...attempt, burst: true as const } : attempt
    const srcInstanceId = state.currentEffectSource?.instanceId
    const withInstance = withBurst.sourceInstanceId === undefined && srcInstanceId !== undefined ? { ...withBurst, sourceInstanceId: srcInstanceId } : withBurst
    const srcCardId = state.currentEffectSource?.cardId
    const withCardId = withInstance.sourceCardId === undefined && srcCardId !== undefined ? { ...withInstance, sourceCardId: srcCardId } : withInstance
    const srcExtraTypes = state.currentEffectSource?.extraSourceTypes
    const burstAware = withCardId.extraSourceTypes === undefined && srcExtraTypes !== undefined ? { ...withCardId, extraSourceTypes: srcExtraTypes } : withCardId
    const boardResisted = boardResistanceAgainst(state, targetOwnerPid, target, burstAware)
    if (boardResisted) return boardResisted
    // ③ 【迷彩：N】（26系）。**盤面だけで決まる耐性を全部見たあと**に判定する（装甲などで元々対象に取れない個体にコストを請求しない）
    const meisaiToll = tryMeisaiToll(state, targetOwnerPid, target, burstAware)
    if (meisaiToll) return meisaiToll
    // ④ コストを払って受けない耐性（円卓）。③同様、盤面の耐性を全部見たあとに判定する（先に払うと、元々防げていた対象化にまで手札を使ってしまう）。
    // 「一切の効果で防げない」なら払っても防げないので聞かない。【迷彩】は防ぐ効果ではなくコスト要求なので上で残す
    if (attempt.pierce !== undefined) return null
    return tryPayableTargetNegate(state, targetOwnerPid, target, burstAware)
}

// kind:"meisai"（【迷彩：N】。26系）：対戦相手がスピリットの効果でこのスピリットを指定するとき、指定する側へリザーブからコアN個のトラッシュ支払いを要求する。
// 支払えなければ指定できない＝候補列挙では除外され、実際に適用する1点でも効果は適用されない。持ち主自身の効果・マジック/ネクサスの効果には支払い不要。範囲効果は「指定」ではないので何もしない。
// **probing（候補列挙）では払わない**（tryPayableTargetNegate と同じ規約。払うのは実際に適用する1点だけ）
function tryMeisaiToll(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
): Resistance | null {
    // 「指定する」効果限定（範囲効果は対象外）・スピリットの効果限定・持ち主自身の効果には支払い不要
    if (attempt.scope !== "targeted") return null
    if (attempt.sourceType !== "spirit" && !attempt.extraSourceTypes?.includes("spirit")) return null
    if (attempt.actorPid === targetOwnerPid) return null
    // 対象はスピリット本体のみ（合体ブレイヴのレコードは見ない）
    const level = currentLevel(target).level
    const toll = getCard(target.cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "meisai" }> =>
            e.kind === "meisai" && effectActiveAtLevel(e.levels, level),
    )
    if (toll === undefined) return null
    // 対話では指定する側が支払い元を選んで払い済み（askMeisaiPayIfNeeded → resolveChoice）
    if (!attempt.probing && state.meisaiPaidFor === target.instanceId) {
        delete state.meisaiPaidFor
        return null
    }
    const plan = autoPayPlan(state, attempt.actorPid, toll.cost)
    if (plan === null) return { category: "meisai", label: "【迷彩】のコストが払えない" }
    if (attempt.probing) return null
    // 非対話（テスト・AI）は通常コアのリザーブ→フィールドの順に自動で払い、足りなければ[ソウルコア]も使う
    payAutoPlan(state, attempt.actorPid, toll.cost, 0, plan)
    log(state, `${getCard(target.cardId).name}の【迷彩】：${state.players[attempt.actorPid].name}は${toll.cost}コストを支払った。`)
    return null
}

// kind:"meisai" で対象 target に掛かるコスト（無ければ undefined）
export function meisaiTollOf(target: CardInstance): number | undefined {
    const level = currentLevel(target).level
    return getCard(target.cardId).effects.find(
        (e): e is Extract<EffectDef, { kind: "meisai" }> => e.kind === "meisai" && effectActiveAtLevel(e.levels, level),
    )?.cost
}

// 「手札を破棄することで効果を受けない」「自身を疲労させることで効果を受けない」を払うかどうか、守る側に聞く。聞いて中断したら true（呼び出し元はそのまま return。応答後に元のアクションが解決し直される）。
// 呼ぶ場所は **resistanceAgainst の直前**。効果の内容が分かった状態で聞けるのはここだけで、判定そのものは装甲と同じ同期の述語のままにできる。
// 【迷彩：N】（26系）：対話では指定する側に支払い元を選ばせる。払えないときは聞かない（tryMeisaiToll が対象から外す）。支払いは必須なので「支払う」1択
function askMeisaiPayIfNeeded(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
    resume: EffectAction,
    self: CardInstance | null,
    sourceName: string,
): boolean {
    if (state.meisaiPaidFor === target.instanceId) return false
    const need = meisaiTollOf(target)
    if (need === undefined) return false
    if (boardResistanceAgainst(state, targetOwnerPid, target, attempt)) return false
    if (autoPayPlan(state, attempt.actorPid, need) === null) return false
    suspend(state, {
        pid: attempt.actorPid,
        kind: "option",
        candidates: [],
        prompt: `${sourceName}：${getCard(target.cardId).name}の【迷彩：${need}】のコストを支払ってください`,
        options: ["支払う"],
        optional: false,
        action: resume,
        selfInstanceId: self ? self.instanceId : null,
        effectSource: {
            ...(attempt.sourceType !== undefined ? { type: attempt.sourceType } : {}),
            ...(attempt.sourceColors !== undefined ? { colors: [...attempt.sourceColors] } : {}),
        },
        meisaiPay: { pid: attempt.actorPid, targetInstanceId: target.instanceId, targetCardId: target.cardId, need },
    })
    return true
}

export function askPayToNegateIfNeeded(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
    resume: EffectAction,
    self: CardInstance | null,
    sourceName: string,
): boolean {
    // 非対話（テスト・自動解決）では聞かない。従来どおり払える限り自動で払う
    if (!state.interactiveTargets) return false
    if (attempt.probing) return false
    if (attempt.scope !== "targeted") return false
    if (attempt.actorPid === targetOwnerPid) return false
    if (attempt.sourceType === undefined) return false
    if (askMeisaiPayIfNeeded(state, targetOwnerPid, target, attempt, resume, self, sourceName)) return true
    // すでに答えが出ている（＝この中断から戻ってきた）なら聞き直さない
    if (state.payNegateDecision?.targetInstanceId === target.instanceId) return false
    // 盤面だけで決まる耐性で既に防げているなら、コストを使わせない（tryPayableTargetNegate と同じ順序）
    if (boardResistanceAgainst(state, targetOwnerPid, target, attempt)) return false
    return askTargetNegateIfNeeded(state, targetOwnerPid, target, attempt, resume, self, sourceName)
}

// 自動で（または複数体のうちの1体として）決めた対象に効果を当てる直前の関門。聞いて中断したなら "asked"（呼び出し元はその対象を適用せず、残りを再開スタックへ積んで return する）、
// 受けないなら理由、通すなら null。resume は「この1体だけに当てる」アクション（payNegateDecide が targetInstanceId を渡し直して解決する）。非対話では聞かず resistanceAgainst が払える限り払う
export function gateTargetedApply(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
    resume: EffectAction,
    self: CardInstance | null,
    sourceName: string,
): Resistance | "asked" | null {
    if (askPayToNegateIfNeeded(state, targetOwnerPid, target, attempt, resume, self, sourceName)) return "asked"
    return resistanceAgainst(state, targetOwnerPid, target, attempt)
}

export function isResisted(
    state: GameState,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
): boolean {
    return resistanceAgainst(state, targetOwnerPid, target, attempt) !== null
}

// スピリットのコアが増減したとき、相手フィールドの exhaustOnManualCoreAdd 持ち発生源（レベル有効。effectSources 経由で lendSelfThisTurn の貸与も対応）があれば、そのスピリットを疲労させる。
// opts 省略時＝手動操作かつ増加時のみ、持ち主の相手のメインステップ限定。opts.viaEffect:true＝効果による増減時に判定し、フェーズ不問
// （isRemoval:true の減少側は effect.onRemove がある場合のみ反応する）
// 破壊/消滅したスピリット上のコアをリザーブでなくトラッシュへ置くか。効果文が陣営を限定していないため、両陣営の発生源を見る
export function destroyedCoresGoToTrash(state: GameState): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, pid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "destroyedCoresToTrash") continue
                if (!entryActive(state, pid, source, effect, level)) continue
                if (effect.turn === "own" && pid !== state.turnPlayer) continue
                if (effect.turn === "opponent" && pid === state.turnPlayer) continue
                noteCoverage(effect, "destroyedCoresToTrash")
                return true
            }
        }
    }
    return false
}

// 破壊されたスピリットの通常コアのうちボイドへ送る個数（kind: "destroyedCoresPartialToVoid"、BSC22-101 古龍の縄張り）。
// アルティメットは対象外。発生源が複数あればそれぞれの count を合算する
export function destroyedCoresPartialVoidCount(state: GameState, destroyedOwnerPid: PlayerId, inst: CardInstance): number {
    if (getCard(inst.cardId).type !== "spirit") return 0
    const pid = opponentOf(destroyedOwnerPid)
    let total = 0
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "destroyedCoresPartialToVoid") continue
            if (effect.side !== "opponent") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (effect.turn === "own" && pid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && pid === state.turnPlayer) continue
            noteCoverage(effect, "destroyedCoresPartialToVoid")
            total += effect.count
        }
    }
    return total
}

// summonCostHandDiscardPay：「スピリットカード**1枚**の召喚に」なので、手札破棄で支払った時点で貸与を使い切る（仮想発生源を1つ取り除く）。
// 使わずにターンが終われば turnVirtualInstances のリセットで消える
export function consumeSummonHandDiscardPay(state: GameState, pid: PlayerId): void {
    const list = state.players[pid].turnVirtualInstances
    const index = list.findIndex((inst) =>
        getCard(inst.cardId).effects.some((e) => e.kind === "summonCostHandDiscardPay"),
    )
    if (index === -1) return
    log(state, `${getCard(list[index]!.cardId).name}の効果は使い切られた。`)
    list.splice(index, 1)
}

function destroyBpBonusEntryMatches(
    state: GameState,
    ownerPid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "destroyBpThresholdBonus" }>,
    level: number,
    metric: "bp" | "cost",
    srcType: CardType | undefined,
    numeric: boolean,
    sourceCardId: string | undefined,
    sourceInst?: CardInstance | null,
): boolean {
    if ((effect.metric ?? "bp") !== metric) return false
    if (effect.phaseTurn !== undefined) {
        if (state.phase !== effect.phaseTurn.phase) return false
        if (effect.phaseTurn.turn === "own" && state.turnPlayer !== ownerPid) return false
        if (effect.phaseTurn.turn === "opponent" && state.turnPlayer === ownerPid) return false
    }
    if (effect.cardName !== undefined) {
        const cid = sourceCardId ?? state.currentEffectSource?.cardId
        if (cid === undefined || getCard(cid).name !== effect.cardName) return false
    }
    if (effect.sourceFamily !== undefined) {
        const famFilter = effect.sourceFamily
        if (sourceInst) {
            if (!matchesFamilyFilter(state, ownerPid, sourceInst, famFilter)) return false
        } else {
            const cid = sourceCardId ?? state.currentEffectSource?.cardId
            if (cid === undefined) return false
            const fam = getCard(cid).family
            const ok = Array.isArray(famFilter) ? famFilter.some((f) => fam.includes(f)) : fam.includes(famFilter)
            if (!ok) return false
        }
    }
    if (!destroyBonusSourceColorOk(effect.sourceColor, sourceInst, sourceCardId ?? state.currentEffectSource?.cardId)) return false
    if (effect.sourceScope === "self" && sourceInst?.instanceId !== source.instanceId) return false
    if (effect.sourceScope === "excludeSelf" && sourceInst?.instanceId === source.instanceId) return false
    const resolvedCid = sourceInst?.cardId ?? sourceCardId ?? state.currentEffectSource?.cardId
    const isGwSource = srcType === "nexus" && resolvedCid !== undefined && getCard(resolvedCid).nexusKind === "grandwalker"
    const extraTypes = srcType !== undefined && state.currentEffectSource?.type === srcType ? state.currentEffectSource.extraSourceTypes : undefined
    const typeOk = effect.sourceTypes !== undefined
        ? (isGwSource ? effect.sourceTypes.includes("grandwalker") : effectSourceTypeMatches(effect.sourceTypes.filter((t): t is CardType => t !== "grandwalker"), srcType, extraTypes)) && numeric
        : effect.forUltimate ? srcType === "ultimate" && numeric : srcType === "spirit" || srcType === "magic"
    if (!typeOk) return false
    return entryActive(state, ownerPid, source, effect, level)
}

// 発生源の持ち主の効果による「BP◯以下を破壊する」判定の閾値ボーナス合計（kind:"destroyBpThresholdBonus"）。
// sourceTypes を書いたエントリはその種別の効果で上限が数値のときだけ乗る（BS32-007-2・009-3）。
// 省略時は従来どおりスピリット/マジック（ブレイヴ自身・ネクサスの効果には効かない。Q22380）。
// forUltimate の欄は srcType が ultimate で上限が数値のときだけ乗る
export function destroyBpThresholdBonusFor(
    state: GameState,
    ownerPid: PlayerId,
    srcType: CardType | undefined,
    numeric: boolean,
    sourceCardId?: string,
    sourceInst?: CardInstance | null,
    activationLevel?: number,
): number {
    let total = 0
    for (const source of effectSources(state, ownerPid)) {
        // 支払い前にLv2だった【神技】がコア支払い後にLv1へ下がっても、発動時点のLv2の【神域】を適用する（Q24230）
        const curLv = currentLevel(source).level
        const level = source.instanceId === sourceInst?.instanceId && activationLevel !== undefined ? Math.max(curLv, activationLevel) : curLv
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "destroyBpThresholdBonus") continue
            if (!destroyBpBonusEntryMatches(state, ownerPid, source, effect, level, "bp", srcType, numeric, sourceCardId, sourceInst)) continue
            noteCoverage(effect, "destroyBpThresholdBonus")
            total += effect.amountCounter !== undefined ? effect.amount * countEffectCounter(state, ownerPid, source, effect.amountCounter, srcType) : effect.amount
        }
    }
    return total
}

// 発生源の持ち主の効果による「コスト◯以下を破壊する」判定の閾値ボーナス合計（kind:"destroyBpThresholdBonus" metric:"cost"）。BS34-051-1・Q5706〜Q5707
export function destroyCostThresholdBonusFor(
    state: GameState,
    ownerPid: PlayerId,
    srcType: CardType | undefined,
    numeric: boolean,
    sourceCardId?: string,
    sourceInst?: CardInstance | null,
): number {
    let total = 0
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "destroyBpThresholdBonus") continue
            if (!destroyBpBonusEntryMatches(state, ownerPid, source, effect, level, "cost", srcType, numeric, sourceCardId, sourceInst)) continue
            noteCoverage(effect, "destroyBpThresholdBonus")
            total += effect.amount
        }
    }
    return total
}

// 発生源の持ち主の「BP破壊効果」が【超装甲】では防げないか（kind:"destroyBpThresholdBonus" の ignoreSuperArmor。BS34-002-2・Q5627・Q5628）
export function destroyBpIgnoresSuperArmor(
    state: GameState,
    ownerPid: PlayerId,
    srcType: CardType | undefined,
    numeric: boolean,
    sourceCardId?: string,
    sourceInst?: CardInstance | null,
): boolean {
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "destroyBpThresholdBonus" || effect.ignoreSuperArmor !== true) continue
            if (!destroyBpBonusEntryMatches(state, ownerPid, source, effect, level, "bp", srcType, numeric, sourceCardId, sourceInst)) continue
            noteCoverage(effect, "destroyBpThresholdBonus")
            return true
        }
    }
    return false
}

// kind:"lifeDamageMillGuard"：defenderPid のライフが減る直前に呼ぶ。発生源が有効なら持ち主のデッキを上から1枚破棄し、そのカードが match に一致していれば true（ライフを守る）。
// keepToHandIfType 指定時は、破棄したカードがその種別なら（守れたかを問わず）トラッシュでなく手札へ加える。
// 「〜できる」は自動適用の簡略化。発生源が複数あっても最初の1つだけを使う（デッキを何度も削らない）
export function tryLifeDamageMillGuard(
    state: GameState,
    defenderPid: PlayerId,
    // アタッカー（attackerFilter を持つ効果の条件に使う）
    attacker?: CardInstance,
): boolean {
    const player = state.players[defenderPid]
    for (const source of effectSources(state, defenderPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "lifeDamageMillGuard") continue
            if (!entryActive(state, defenderPid, source, effect, level)) continue
            if (effect.turn === "own" && defenderPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && defenderPid === state.turnPlayer) continue
            // アタッカーが分からないときは働かせない側に倒す
            if (effect.attackerFilter) {
                if (!attacker) continue
                const { maxLevel, keywordExclude } = effect.attackerFilter
                if (maxLevel !== undefined && currentLevel(attacker).level > maxLevel) continue
                if (
                    keywordExclude !== undefined &&
                    spiritHasKeyword(state, opponentOf(defenderPid), attacker, keywordExclude)
                ) {
                    continue
                }
            }
            noteCoverage(effect, "lifeDamageMillGuard")
            const guardType = getCard(source.cardId).type
            if (millAllowed(state, { pid: defenderPid, count: 1, actorPid: defenderPid, sourceType: guardType }) < 1) return false
            const cardId = player.deck.shift()
            if (cardId === undefined) {
                log(state, `${player.name}のデッキが尽きているため、${getCard(source.cardId).name}の効果は発揮されなかった。`)
                return false
            }
            onDeckRemoveTop(player, 1)
            noteMilled(state, defenderPid, [cardId], defenderPid, guardType)
            const milled = getCard(cardId)
            const guarded =
                cardIsType(state, defenderPid, milled, effect.match.cardType, "deck") &&
                (effect.match.color === undefined || milled.colors.includes(effect.match.color))
            const toHand =
                (effect.keepToHandIfType !== undefined && cardIsType(state, defenderPid, milled, effect.keepToHandIfType, "deck")) ||
                (effect.keepToHandIfKeyword !== undefined && hasKeyword(cardId, effect.keepToHandIfKeyword))
            if (toHand && !handGainDenial(state, { pid: defenderPid, from: "deck", cause: "effect", srcColors: instColors(source) })) {
                player.hand.push(cardId)
                log(state, `${player.name}はデッキを上から1枚（${milled.name}）破棄し、手札に加えた。`)
                notifyHandGained(state, defenderPid, 1)
            } else {
                player.trashCards.push(cardId)
                log(state, `${player.name}はデッキを上から1枚（${milled.name}）破棄した。`)
            }
            return guarded
        }
    }
    return false
}

// kind:"ownLifeFloor" の costSelfToTrash 版：自分のライフが0になるとき、このネクサスをトラッシュに置いてライフを0にしない。呼び出し側が life<=0 を検知した直後（勝敗確定の直前）に呼ぶ。
// 払わなければ即敗北なので対話確認を省いた自動払いの簡略化。支払えたら true を返し、life を floor まで戻す
export function tryOwnLifeFloorByCost(state: GameState, pid: PlayerId): boolean {
    const player = state.players[pid]
    for (const source of effectSources(state, pid)) {
        if (!nexusInstances(player).some((n) => n.instanceId === source.instanceId)) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "ownLifeFloor") continue
            if (!effect.constraint.costSelfToTrash) continue
            if (!entryActive(state, pid, source, effect, level)) continue
            takeNexusOffField(state, pid, source.instanceId)
            player.trashCards.push(source.cardId)
            player.life = effect.constraint.floor
            log(
                state,
                `${player.name}は${getCard(source.cardId).name}を自分のトラッシュに置いた。（ライフは0にならず${effect.constraint.floor}のまま）`,
            )
            if (effect.constraint.then) {
                resolveAction(state, pid, null, effect.constraint.then)
            }
            return true
        }
    }
    return false
}

// kind:"summonedExhaustGrant"：「相手のスピリットは召喚されたとき疲労する」を持つ有効な発生源（無ければ null。
// condition.selfRested は発生源自身が疲労状態のときのみ）。疲労の入口へ発生源を渡すため個体を返す（#1641）
export function summonedExhaustGrantSource(state: GameState, ownerPid: PlayerId, summoned: CardInstance): CardInstance | null {
    for (const source of effectSources(state, ownerPid)) {
        if (isOpponentSpiritSuppressedDuringSummon(state, opponentOf(ownerPid), getCard(summoned.cardId), ownerPid, source)) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "summonedExhaustGrant") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.condition?.selfRested && !source.isRested) continue
            if (effect.condition?.ownBurstSet && !state.players[ownerPid].burstSet) continue
            const pt = effect.phaseTurn
            if (pt && (state.phase !== pt.phase || (pt.turn !== "both" && (pt.turn === "own") !== (state.turnPlayer === ownerPid)))) continue
            if (effect.filter && !matchesTarget(state, opponentOf(ownerPid), summoned, effect.filter, source.instanceId)) continue
            // この疲労も発生源の効果なので装甲系統・効果耐性を判定する（#1627 と同型）
            if (boardResistanceAgainst(state, opponentOf(ownerPid), summoned, {
                op: "exhaust",
                scope: "area",
                actorPid: ownerPid,
                sourceType: getCard(source.cardId).type,
                sourceColors: instColors(source),
                sourceInstanceId: source.instanceId,
                sourceCardId: source.cardId,
            })) continue
            noteCoverage(effect, "summonedExhaustGrant")
            return source
        }
    }
    return null
}

// kind:"burstMagicFreeEffect"：ownerPid のフィールドに、自分のバーストがマジックで発動したときコストを支払わずメイン/フラッシュを発揮できる発生源が有効か
export function hasBurstMagicFreeEffect(state: GameState, ownerPid: PlayerId): boolean {
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "burstMagicFreeEffect") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            noteCoverage(effect, "burstMagicFreeEffect")
            return true
        }
    }
    return false
}

// 状態を考慮した系統判定（静的系統 ‖ familyGrant による付与）。aura の familyFilter・{ ownFamily } カウンタ・keywordGrant の familyFilter は
// 付与された系統もカウントに含めるため、すべてこちらを参照する

// FamilyFilter（string | string[]）共通の判定：配列指定時はいずれかの系統を持てばよい（OR）

// ---- 常時BP修正（オーラ） ----


// ---- 制約（ブロック可否など） ----

// 相手の「対象を取る」効果の対象にならないか（常時、またはフェザーバリアの一時免疫）。対象自動選択・明示ターゲットの両方で参照する

// 【装甲：色】：inst が sourceColors の相手効果を受けないか（対象・範囲の両方から参照する）。
// sourceColors が不明（undefined）な場合は装甲を判定できないため false（＝防がない）とする。

// 状態を考慮した色判定：master色 ‖ tempColors ‖ colorsAsContinuous

// インスタンスのシンボル数：静的シンボル数 + このターンの追加数（timedExtraSymbols）。GameEngine のライフダメージ計算・ownFieldHasMinSymbolSpirit 条件が共用する。
// state/ownerPid は将来の拡張用に受け取るが現状は未使用

// 【相手のマジックの効果を受けない】（immunityGrant, against:"magic"）：ownerPid のフィールド（スピリット＋ネクサス）に、レベル有効・familyFilter一致（省略時は不問）の発生源が1つでもあれば、inst は相手のマジックの効果を受けない。
// 呼び出し側は「効果の発生源が実際にマジックか（sourceType === "magic"）」を先に判定してから呼ぶこと（対象側にだけ知識を閉じるため）

// kind:"lifeDamageNegate"：ブロックされなかったアタッカーの実効BPが、発生源（defenderPid側）の実効BP以下のとき、ライフダメージそのものを打ち消すか。
// バトルによるライフ被弾（doTakeLife）専用。lifeCrush等バトル外のライフ減少には適用しない
export function hasLifeDamageNegate(
    state: GameState,
    defenderPid: PlayerId,
    attackerPid: PlayerId,
    attacker: CardInstance | undefined,
): boolean {
    if (!attacker) return false
    const attackerBp = effectiveBp(state, attackerPid, attacker)
    const player = state.players[defenderPid]
    const sources = [...battlers(player), ...nexusInstances(player)]
    for (const source of sources) {
        const sourceLevel = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "lifeDamageNegate") continue
            if (!entryActive(state, defenderPid, source, effect, sourceLevel)) continue
            if (effect.phaseTurn) {
                if (state.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && defenderPid !== state.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && defenderPid === state.turnPlayer) continue
            }
            if (attackerBp <= effectiveBp(state, defenderPid, source)) {
                noteCoverage(effect, "lifeDamageNegate")
                return true
            }
        }
    }
    return false
}

type PlaceCoresOnSpiritOpts = {
    from?: string | undefined
    srcType?: CardType | undefined
    srcExtraTypes?: CardType[] | undefined
    // 効果の実行者（既定は持ち主自身）。持ち主と違えば「自分の効果以外で置いた」として記録する
    actorPid?: PlayerId | undefined
}

// このスピリットに効果でコアが置かれるときの追加数（coreBonus）。コアを置く各アクション（placeCores 等）が参照する
function coreBonusFor(inst: CardInstance, opts?: PlaceCoresOnSpiritOpts): number {
    const level = currentLevel(inst).level
    let bonus = 0
    for (const e of getCard(inst.cardId).effects) {
        if (e.kind !== "coreBonus") continue
        if (!effectActiveAtLevel(e.levels, level)) continue
        if (e.from !== undefined && opts?.from !== e.from) continue
        if (e.sourceTypes !== undefined && !effectSourceTypeMatches(e.sourceTypes, opts?.srcType, opts?.srcExtraTypes)) continue
        noteCoverage(e, "coreBonus")
        bonus += e.amount
    }
    return bonus
}

// 持ち主のドローステップで引く枚数の追加数（kind: "drawStepBonus"）。uniqueByName は同名の発生源を1回だけ数える
export function drawStepBonusFor(state: GameState, pid: PlayerId): number {
    const player = state.players[pid]
    const counted = new Set<string>()
    let bonus = 0
    for (const inst of [...battlers(player), ...nexusInstances(player)]) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "drawStepBonus" || !entryActive(state, pid, inst, effect, level)) continue
            if (effect.condition) {
                if ("ownTrashAtLeast" in effect.condition && player.trashCards.length < effect.condition.ownTrashAtLeast) continue
                if ("ownLifeAtMost" in effect.condition && player.life > effect.condition.ownLifeAtMost) continue
            }
            if (effect.uniqueByName) {
                const name = getCard(inst.cardId).name
                if (counted.has(name)) continue
                counted.add(name)
            }
            noteCoverage(effect, "drawStepBonus")
            bonus += effect.amount
        }
    }
    return bonus
}

// kind:"coreStepBonus" の condition 判定（#1523 PR4）。追加コア（coreStepBonusFor）と
// 行き先変更（coreStepToLifeActive）の両方がこの1関数を通る。末尾の網羅検査で、型に軸を
// 足して判定を書き忘れると型検査が落ちる。以前は追加コア側が ownLifeAtMost を、行き先変更側が
// ownLifeAtMost 以外を素通りしていたが、現行データでは ownLifeAtMost は toLife と併用の1枚
// （BS19-092）だけで、toLife で他軸を使うカードは0枚のため、寄せても挙動は変わらない
function coreStepBonusConditionMet(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    cond: NonNullable<Extract<EffectDef, { kind: "coreStepBonus" }>["condition"]>,
): boolean {
    const player = state.players[pid]
    if ("ownFieldHasNames" in cond) {
        return cond.ownFieldHasNames.every((name) =>
            player.field.spirits.some((s) => getCard(s.cardId).name === name),
        )
    } else if ("ownFieldHasFamily" in cond) {
        return player.field.spirits.some((s) => spiritHasFamily(state, pid, s, cond.ownFieldHasFamily))
    } else if ("ownFamilyCountAtLeast" in cond) {
        return (
            countSpiritsWeighted(
                state,
                pid,
                pid,
                (s) => matchesFamilyFilter(state, pid, s, cond.ownFamilyCountAtLeast.family),
                getCard(inst.cardId).type,
            ) >= cond.ownFamilyCountAtLeast.count
        )
    } else if ("ownFieldOnlySymbolColor" in cond) {
        return ownFieldOnlySymbolColor(state, pid, cond.ownFieldOnlySymbolColor)
    } else if ("ownLifeAtMost" in cond) {
        return player.life <= cond.ownLifeAtMost
    }
    const _exhaustive: never = cond
    return unknownCondition("coreStepBonus", _exhaustive)
}

// 持ち主のコアステップで得られるコアの追加数（kind:"coreStepBonus"）。フィールド（スピリット＋ネクサス）の発動条件を満たす発生源をすべて合算する。
// ownFieldHasNames 指定時は、指定カード名すべてが持ち主のスピリットにそろっているときのみ。PhaseManager から呼ぶ
export function coreStepBonusFor(state: GameState, pid: PlayerId): number {
    const player = state.players[pid]
    const sources = [...battlers(player), ...nexusInstances(player)]
    const counted = new Set<string>()
    let bonus = 0
    for (const inst of sources) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "coreStepBonus") continue
            if (effect.toLife) continue // 行き先変更は coreStepToLifeActive が見る。追加コアではない
            if (!entryActive(state, pid, inst, effect, level)) continue
            if (effect.uniqueByName === true) {
                const name = getCard(inst.cardId).name
                if (counted.has(name)) continue
                counted.add(name)
            }
            if (effect.condition && !coreStepBonusConditionMet(state, pid, inst, effect.condition)) continue
            noteCoverage(effect, "coreStepBonus")
            bonus += effect.amount
        }
    }
    return bonus
}

// コアステップの「リザーブに置く1個」をライフに置くか（kind:"coreStepBonus".toLife。BS19-092）。
// 条件（ownLifeAtMost）を満たす有効な発生源があれば置き換える。「置くことができる」＝任意だが、
// 満たせば自動で置く簡略化（ライフを増やすことを拒む場面はこの弾に無い）。PhaseManager から呼ぶ
export function coreStepToLifeActive(state: GameState, pid: PlayerId): boolean {
    const player = state.players[pid]
    for (const inst of [...battlers(player), ...nexusInstances(player)]) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "coreStepBonus" || !effect.toLife) continue
            if (!entryActive(state, pid, inst, effect, level)) continue
            if (effect.condition && !coreStepBonusConditionMet(state, pid, inst, effect.condition)) continue
            noteCoverage(effect, "coreStepBonus")
            return true
        }
    }
    return false
}

// 対象スピリットへ「効果で」コアを置く共通処理。coreBonus ぶんをボイドから追加する。ownerPid は inst の持ち主
export function placeCoresOnSpirit(
    state: GameState,
    inst: CardInstance,
    baseCount: number,
    ownerPid: PlayerId,
    opts?: PlaceCoresOnSpiritOpts,
): void {
    // 「Lv2：コアが置かれるとき+1個」は置く前の Lv で見る（置いた結果 Lv2 になっても足さない。SD14-005）
    const bonus = baseCount > 0 ? coreBonusFor(inst, opts) : 0
    inst.cores += baseCount
    if (bonus > 0) {
        if (hasVoidCoreFromLife(state)) {
            const taken = takeReplacedVoidCores(state, ownerPid, inst, getCard(inst.cardId).type, bonus, "instance", inst.instanceId)
            if (taken > 0) {
                inst.cores += taken
                log(
                    state,
                    `${getCard(inst.cardId).name}の効果で、ライフからコア${taken}個が追加された。`,
                )
                finishReplacedLifeLoss(state, ownerPid, taken)
            }
        } else {
            inst.cores += bonus
            log(
                state,
                `${getCard(inst.cardId).name}の効果で、置かれるコアが${bonus}個追加された。`,
            )
        }
    }
    recordCorePlaced(state, inst, (opts?.actorPid ?? ownerPid) === ownerPid)
    checkExhaustOnCoreChange(state, ownerPid, inst, { viaEffect: true, isRemoval: false })
}

// ボイドからコアcount個を直接、持ち主のトラッシュに置く。スピリット上のコアを取り除く処理ではないので checkExhaustOnCoreChange は呼ばない
export function voidCoreToOwnTrash(state: GameState, ownerPid: PlayerId, count: number): void {
    state.players[ownerPid].trashCores += count
}


// 維持コア（Lv1に必要なコア数。Lvコスト上昇・Lv1コスト固定を反映した今の値）を下回った個体を、
// 理由を問わず消滅させる（2026-12-11 ユーザー決定。#1035）。必要なコア数が増えた場合（継続効果）や
// 相手の効果による Lv コスト上昇分（levelCostMod／levelCostUp）を除けば維持できていたか（Q6610・Q6611）
function depletedByOpponentLevelCost(inst: CardInstance): boolean {
    const oppBonus = inst.levelCostOpponentMinBonusContinuous ?? 0
    if (oppBonus <= 0) return false
    const cores = inst.coresOverride ?? inst.cores
    const minCores = instMinLevelCores(inst)
    return cores < minCores && cores >= minCores - oppBonus
}

// 固定が外れた場合はコアを動かす各所の判定では拾えないので、プレイヤーに手番が戻る地点
// （GameEngine.handleAction の事後フック）で場のスピリット・アルティメット・ネクサスすべてを掃除する。
// 破壊待機中の個体は除き、選択待ち（pendingChoice）の間は走らせない
export function sweepLevelCostDepletion(state: GameState): void {
    for (let guard = 0; guard < 20; guard++) {
        if (state.winner || state.pendingChoice) return
        let destroyed = false
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            for (const inst of battlers(state.players[pid])) {
                if (isTrashWaiting(inst)) continue
                if (!wouldDeplete(state, pid, inst)) continue
                const byOpp = depletedByOpponentLevelCost(inst)
                const levelAtVanish = byOpp
                    ? currentLevel({ ...inst, coresOverride: (inst.coresOverride ?? inst.cores) + (inst.levelCostOpponentMinBonusContinuous ?? 0) }).level
                    : undefined
                if (destroySpirit(state, pid, inst.instanceId, "deplete", byOpp ? { vanishedByOpponent: true, ...(levelAtVanish !== undefined && levelAtVanish > 0 ? { levelAtVanish } : {}) } : undefined)) destroyed = true
                if (state.winner || state.pendingChoice) return
            }
        }
        // Lv1 コストを満たさなくなったネクサスも消滅する（Q19858）。
        // コアを動かした経路はその場で消滅させているため、ここへ残るのはLvコスト上昇による消滅だけ。
        // 相手側の発生源がLvコストを上げていれば「相手によって消滅」としてまとめて1回発火する
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const opponentVanishedIds: string[] = []
            const colors: Color[] = []
            for (const nexus of [...state.players[pid].field.nexuses]) {
                if (isTrashWaiting(nexus) || !wouldDeplete(state, pid, nexus)) continue
                if (depletedByOpponentLevelCost(nexus)) {
                    opponentVanishedIds.push(nexus.instanceId)
                    for (const c of instColors(nexus)) if (!colors.includes(c)) colors.push(c)
                }
                vanishNexus(state, pid, nexus.instanceId, undefined, true)
                destroyed = true
            }
            if (opponentVanishedIds.length > 0 && !state.winner) {
                fireFieldEventTriggers(
                    state,
                    pid,
                    "ownNexusDestroyed",
                    undefined,
                    colors,
                    undefined,
                    undefined,
                    { byOpponentEffect: true, vanished: true, eventTargetIds: opponentVanishedIds },
                    undefined,
                    undefined,
                    undefined,
                    true,
                )
                if (state.winner || state.pendingChoice) return
            }
        }
        if (!destroyed) return
        // 消滅で発生源やフィールドの数が変われば、継続効果を組み直してもう一巡する
        refreshLevelAsOverrides(state)
    }
}

// ---- アクションの実行 ----


// コストと「置くコア」をまとめて支払う。paySources（フィールド上のコア）から取ったぶんは**先にコストへ充当し、余りを置くコアへ回す**。
// コスト充当分はトラッシュへ、置くコアに回った分はトラッシュを経由せずカードの上へ。不足分はリザーブから支払う。
// 戻り値は「置くコアのうちフィールドから賄えた数」で、呼び出し側はリザーブから引く数を maintain - placedFromField にする。
// 支払い後、維持コア（Lv1）を下回った支払い元スピリットは消滅する。
export { payCost, payCostWithSoul, payAutoPlan } from "./payCost"
import { payCostWithSoul } from "./payCost"

export function findSpiritAny(
    state: GameState,
    instanceId: string,
): { pid: PlayerId; inst: CardInstance } | null {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const inst = battlers(state.players[pid]).find(
            (s) => s.instanceId === instanceId,
        )
        if (inst) return { pid, inst }
    }
    return null
}

// マジックによる BP バフ（timedEffect の bp）が対象に適用された直後にフックし、条件を満たせば magicBuffBonus 分の BP+ を追加する。
// 『このスピリットのアタック時』／『自分のアタックステップ』条件は「バトル中または自分のアタックステップ」で近似する簡略化とし、判定は state.phase === "attack" のみとする。
export function applyMagicBuffBonus(
    state: GameState,
    target: CardInstance,
    srcType?: CardType,
    srcColors?: Color[],
): void {
    if (srcType !== "magic") return
    if (state.phase !== "attack") return
    const found = findSpiritAny(state, target.instanceId)
    if (!found) return
    const targetOwner = found.pid
    // **発生源はスピリットとは限らない**（ネクサスも、マジックが貸した仮想発生源もあり得る）ので effectSources で走査する（2026-08-16 修正。以前はスピリットだけを見ていた）
    for (const source of effectSources(state, targetOwner)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "magicBuffBonus") continue
            if (!entryActive(state, targetOwner, source, effect, currentLevel(source).level)) continue
            // 『自分のアタックステップ』限定。state.phase === "attack" は確認済みなので、ここでは誰のターンかだけを見る
            if (effect.turn === "own" && targetOwner !== state.turnPlayer) continue
            if (effect.turn === "opponent" && targetOwner === state.turnPlayer) continue
            if (effect.colorFilter && !(srcColors ?? []).includes(effect.colorFilter)) continue
            if (effect.target === "self") {
                if (source.instanceId !== target.instanceId) continue
            } else if (effect.target === "ownAll") {
                // 対象となった持ち主のスピリットすべて（色不問、発生源自身も含む）
            } else {
                // ownOthers：発生源以外の、持ち主の緑スピリットが対象のときのみ
                if (source.instanceId === target.instanceId) continue
                if (!instHasColor(target, "green")) continue
            }
            noteCoverage(effect, "magicBuffBonus")
            // 『アタック時』など効果文に期間が書かれていないBP+はバトルの間だけ（battleOnly）。省略時はターン終了時まで
            const until: "turn" | "battle" = effect.battleOnly === true ? "battle" : "turn"
            recordBp(state, targetOwner, target, effect.amountBonus, until)
            log(
                state,
                `${getCard(source.cardId).name}の効果で${getCard(target.cardId).name}はさらにBP+${effect.amountBonus}（${until === "battle" ? "このバトルの間" : "ターン終了時まで"}）。`,
            )
        }
    }
}

function countExhaustedEnemies(state: GameState, owner: PlayerId, opp: PlayerId, sourceType?: CardType): number {
    return countSpiritsWeighted(state, owner, opp, (s) => s.isRested, sourceType)
}

// selfBuff / timedEffect の bp / voidCoreToSelf / draw / coreGain 共通のカウンタ集計。数える側の基準：
// readyEnemies / exhaustedEnemies / opponentHand は相手（opponentOf(owner)）、ownReserve / ownNexuses / ownExhausted / ownOtherSpirits / { ownFamily } / { ownNameIncludes } は自分（owner）のフィールド、
// allNexuses は両者、selfCoresAtDestruction は self（破壊時点のコア数を destroySpirit が記録済み）、lastBattleDestroyedCores は state 直下の記録値
export function countEffectCounter(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    counter: EffectCounter,
    // 数えている効果の発生源の種別（ActionHandler の ctx.srcType をそのまま渡す）。
    // 「自分のスピリット/マジックの効果で数えるとき」のような限定（シーサーズ／スリーカード）の判定に使う
    sourceType?: CardType,
    // 発動したバーストの解決中だけ自分のライフをこの値として扱う（BS34-006-1）
    treatOwnLifeAs?: number,
): number {
    const opp = opponentOf(owner)
    if (counter === "ownAttacksThisTurn") return state.turnPlayer === owner ? state.attacksThisTurn : 0
    if (counter === "readyEnemies") {
        return countSpiritsWeighted(state, owner, opp, (s) => !s.isRested, sourceType)
    }
    if (counter === "exhaustedEnemies") return countExhaustedEnemies(state, owner, opp, sourceType)
    if (counter === "opponentHand") return state.players[opp].hand.length
    if (counter === "opponentHandPlusTegamoto") return state.players[opp].hand.length + state.players[opp].tegamoto.length
    if (counter === "ownHand") return state.players[owner].hand.length
    if (counter === "ownSetBursts") return state.players[owner].burstSet ? 1 : 0
    if (counter === "ownSpiritsCostTotal") return battlers(state.players[owner]).reduce((n, s) => n + getCard(s.cardId).cost, 0)
    if (counter === "lastDestroyedChimei") return lastMovedOf(state).filter((id) => chimeiBase(id) > 0).reduce((n, id) => n + chimeiBase(id) + chimeiBonus(state, owner), 0)
    if (counter === "ownOtherSpirits") {
        return countSpiritsWeighted(state, owner, owner, (s) => s.instanceId !== self?.instanceId, sourceType)
    }
    if (counter === "ownReserve") return state.players[owner].reserve
    if (counter === "keishoExcludedCount") return state.keishoExcludedCardIds?.length ?? 0
    if (counter === "selfBp") return self ? effectiveBp(state, owner, self) : 0
    if (counter === "imajinPartnerBp") {
        if (!self) return 0
        const partner = imajinPartnerHost(state.players[owner], self)
        return partner ? effectiveBp(state, owner, partner) : 0
    }
    if (typeof counter === "object" && "keishoExcludedFamily" in counter) {
        return (state.keishoExcludedCardIds ?? []).filter((id) => getCard(id).family.some((f) => counter.keishoExcludedFamily.includes(f))).length
    }
    if (counter === "opponentUnderCardsTotal") return fieldCandidates(state.players[opp], { kinds: ["spirit", "ultimate"] }).reduce((n, s) => n + (s.underCards?.length ?? 0), 0)
    if (counter === "opponentReserve") return state.players[opponentOf(owner)].reserve
    if (counter === "ownLife") {
        const as = treatOwnLifeAs ?? (self === null && state.currentEffectSource?.burst === true && state.currentEffectSource.pid === owner ? state.currentEffectSource.treatOwnLifeAs : undefined)
        return as ?? state.players[owner].life
    }
    if (counter === "opponentLife") return state.players[opponentOf(owner)].life
    if (counter === "opponentFieldColors") return opponentFieldColorCount(state, owner)
    if (counter === "opponentFieldColorsWithUltimates") return opponentFieldColorCount(state, owner, false, true)
    if (counter === "opponentFieldSpiritColors") return opponentFieldColorCount(state, owner, true)
    if (counter === "ownFieldSpiritColors") return fieldColorCount(state, owner, true)
    if (counter === "ownSymbolColors") return ownSymbolColorCount(state.players[owner])
    if (counter === "ownDistinctTeamSpirits") return ownDistinctTeamSpiritCount(state, owner)
    if (typeof counter === "object" && "ownSpiritSymbolColors" in counter) {
        return ownSpiritSymbolColorCount(state, owner, counter.ownSpiritSymbolColors)
    }
    if (counter === "boundCount") return 0
    if (counter === "selfBraveCount") return self?.braveRefs?.length ?? 0
    if (counter === "ownNexuses") return countNexusesWeighted(state, owner, undefined, sourceType)
    if (typeof counter === "object" && "waitingEventSubjects" in counter) {
        if (!Array.isArray(counter.waitingEventSubjects)) return 0
        if (counter.vanished === true) return counter.waitingEventSubjects.length
        return counter.waitingEventSubjects.filter((id) => isTrashWaiting(findInstanceAnywhere(state, id))).length
    }
    if (counter === "allNexuses") {
        return (
            countNexusesWeighted(state, "p1", undefined, sourceType) +
            countNexusesWeighted(state, "p2", undefined, sourceType)
        )
    }
    if (counter === "ownExhausted") {
        return countSpiritsWeighted(state, owner, owner, (s) => s.isRested, sourceType)
    }
    if (counter === "allExhausted") {
        // 両陣営の疲労スピリット数の合計
        return (
            countSpiritsWeighted(state, owner, owner, (s) => s.isRested, sourceType) +
            countExhaustedEnemies(state, owner, opp, sourceType)
        )
    }
    if (counter === "selfCoresAtDestruction") return self?.coresAtDestruction ?? 0
    if (counter === "lastBattleDestroyedCores") return state.lastBattleDestroyedCores
    if (counter === "lastBattleDestroyedBp") return state.lastBattleDestroyedBp
    if (counter === "lastBattleDestroyedCost") return state.lastBattleDestroyedCost
    // 26系【地鳴】の減算: このバトルでブロックした相手のスピリットカードのうち、バトル終了時点で
    // 防御側のトラッシュにあったカードのコスト合計（ブロックされていなければ0）
    if (counter === "lastBattleBlockerTrashCost") return state.lastBattleBlockerTrashCost
    if (counter === "destroyedThisBattle") return state.battle?.destroyedBattlersBy?.[owner] ?? 0
    // 減算算術の被減数になる定数（【地鳴：N】のN）
    if (typeof counter === "object" && "const" in counter) return counter.const
    // selfBofuCount：self の【暴風】静的 keyword の指定数のみ（ボーナス・ブレイヴ合流は見ない）。bofuCountFor（実効指定数）とは別軸
    if (counter === "selfBofuCount") {
        if (!self) return 0
        const level = currentLevel(self).level
        const entry = getCard(self.cardId).effects.find(
            (e) => e.kind === "keyword" && e.keyword === "bofu" && effectActiveAtLevel(e.levels, level),
        )
        const bofuCount = entry && entry.kind === "keyword" ? (entry.count ?? 1) : 0
        if (entry && bofuCount > 0) noteCoverage(entry, "keyword")
        return bofuCount
    }
    if (counter === "opponentTrashCores") return state.players[opp].trashCores
    if (counter === "opponentTrashCards") return state.players[opp].trashCards.length
    if (counter === "selfSymbols") {
        if (!self) return 0
        // 合体中のブレイヴが発生源のときは、**合体スピリット全体**のシンボル数を数える（合体中は1体として扱う。2026-09-02 ユーザー確認）。
        // ホスト側が発生源のときは instanceSymbolCount がブレイヴぶんを含んでいるので変わらない
        if (self.braveCombined) {
            for (const p of ["p1", "p2"] as const) {
                const host = battlers(state.players[p]).find((sp) =>
                    (sp.braveRefs ?? []).some((r) => r.instanceId === self.instanceId),
                )
                if (host) return instanceSymbolCount(host)
            }
        }
        return instanceSymbolCount(self)
    }
    if (counter === "selfLevel") return self ? currentLevel(self).level : 0
    // 合体中のブレイヴが self のときは合体スピリット（ホスト）のコストを数える（合体スピリットは1体）
    if (counter === "selfCost") {
        if (!self) return 0
        if (self.braveCombined) {
            for (const p of ["p1", "p2"] as const) {
                const host = battlers(state.players[p]).find((sp) =>
                    (sp.braveRefs ?? []).some((r) => r.instanceId === self.instanceId),
                )
                if (host) return instBaseCost(host)
            }
        }
        return instBaseCost(self)
    }
    if (counter === "burstEventCost") return state.burstEventCost ?? 0
    if (counter === "burstEventCount") return 0 // 適用の直前に count へ書き換え済み（withBurstEventCount）。ここへ来るのは宣言に枚数が載らなかった経路だけ
    if (counter === "burstEventCostTotal") return 0 // 適用の直前に count へ書き換え済み（withBurstDestroyed）。ここへ来るのは members が載らなかった経路だけ
    if (counter === "eventSubjectCost") return 0 // 適用の直前に count へ書き換え済み（withEventSubjectCost）
    if (counter === "openedCostTotal") return 0 // 適用の直前に count へ書き換え済み（withOpenedCostTotal）。ここへ来るのは出来事の外で書かれた経路だけ
    if (counter === "lifeReducedThisEvent") return 0 // 適用の直前に count へ書き換え済み（withLifeReducedCount）。ここへ来るのは eventInfo に減少数が載らなかった経路だけ
    if (counter === "coresGainedThisEvent") return 0 // 適用の直前に count へ書き換え済み（withCoresGainedCount）。ここへ来るのは増加数が載らなかった経路だけ
    if (counter === "blockerCost") {
        const b = state.battle?.blockerInstanceId
        const f = b ? findSpiritAny(state, b) : undefined
        return f ? instBaseCost(f.inst) : 0
    }
    if (counter === "attackerCost") {
        const a = state.battle?.attackerInstanceId
        const f = a ? findSpiritAny(state, a) : undefined
        return f ? instBaseCost(f.inst) : 0
    }
    if (counter === "lastMoved") return lastMovedCount(state)
    if (counter === "lastDestroyedCount") return lastDestroyedCountOf(state)
    if (counter === "lastDestroyedSymbols") return lastDestroyedSymbolsOf(state)
    if (counter === "lastDestroyedLevel") return lastDestroyedLevelOf(state)
    if (counter === "lastTargetCount") return lastTargetsOf(state).length
    if (counter === "lastCores") return lastCoresCount(state)
    if (counter === "lastPlacedCores") return lastPlacedCoresOf(state)
    if (counter === "lastGrandwalkerCores") return lastGrandwalkerCoresOf(state)
    if (typeof counter === "object" && "grandwalkers" in counter) return matchingGrandwalkers(state, owner, counter.grandwalkers).length
    if (typeof counter === "object" && "grandwalkerCores" in counter) return matchingGrandwalkers(state, owner, counter.grandwalkerCores).reduce((sum, m) => sum + m.inst.cores, 0)
    if (counter === "lastEmptiedSpirits") return lastEmptiedSpiritsOf(state)
    if (counter === "lastDrawn") return lastDrawnCount(state)
    if (counter === "lastNexusCost") return lastNexusCostOf(state)
    if (counter === "lastBp") {
        return lastTargetsOf(state).reduce((n, id) => {
            const f = findSpiritAny(state, id)
            return n + (f ? effectiveBp(state, f.pid, f.inst) : 0)
        }, 0)
    }
    if (counter === "bothNexusColors") return new Set([...referencedNexuses(state.players.p1), ...referencedNexuses(state.players.p2)].flatMap(instColors)).size
    // 場から離れたカードは離れたときのコスト（増減込み。2026-10-08 ユーザー確認）
    if (counter === "lastCost") return lastMovedOf(state).reduce((n, id) => n + (lastLeftCostOf(state, id) ?? getCard(id).cost), 0)
    // F24（BS31-113）：種別で絞った lastCost。スピリット状態のブレイヴはスピリット、ネクサス・マジックはどちらにも入らない
    if (typeof counter === "object" && "lastCost" in counter) {
        return lastMovedOf(state).reduce((n, id) => {
            const t = getCard(id).type
            const kind = t === "ultimate" ? "ultimate" : t === "spirit" || t === "brave" ? "spirit" : undefined
            return kind !== undefined && counter.lastCost.kinds.includes(kind) ? n + (lastLeftCostOf(state, id) ?? getCard(id).cost) : n
        }, 0)
    }
    if (typeof counter === "object" && "div" in counter) {
        const [a, d] = counter.div
        return Math.floor(countEffectCounter(state, owner, self, a, sourceType, treatOwnLifeAs) / d)
    }
    if (typeof counter === "object" && "plus" in counter) {
        const [a, n] = counter.plus
        return countEffectCounter(state, owner, self, a, sourceType, treatOwnLifeAs) + (typeof n === "number" ? n : countEffectCounter(state, owner, self, n, sourceType, treatOwnLifeAs))
    }
    if (typeof counter === "object" && "minus" in counter) {
        const [a, b] = counter.minus
        return Math.max(0, countEffectCounter(state, owner, self, a, sourceType, treatOwnLifeAs) - countEffectCounter(state, owner, self, b, sourceType, treatOwnLifeAs))
    }
    if (counter === "ownReserveBattlerCores") {
        const p = state.players[owner]
        return p.reserve + battlers(p).reduce((n, i) => n + i.cores, 0)
    }
    if (counter === "ownCoresTotal" || counter === "opponentCoresTotal") {
        const p = state.players[counter === "ownCoresTotal" ? owner : opp]
        const onField = [...battlers(p), ...p.field.nexuses, ...p.field.combinedBraves].reduce((n, i) => n + i.cores, 0)
        return onField + p.reserve + p.trashCores
    }
    if (counter === "selfCores") return self?.cores ?? 0
    // targetSymbols：対象を選んだ後に logic/counted.ts が数えるため、このカウンタが直接ここに来ることは無い（フォールスルー防止のプレースホルダ）
    if (counter === "targetSymbols") return 0
    // targetSameFamilyOwn も同様（logic/counted.ts が対象を選んだ後に数える）
    if (counter === "targetSameFamilyOwn" || counter === "targetBofuCount") return 0
    if (counter === "uTriggerHits") throw new Error("uTriggerHits は uTrigger の外では使えない")
    if (counter === "uTriggerHitCardCost") throw new Error("uTriggerHitCardCost は uTrigger の外では使えない")
    if (counter === "uTriggerAttackerCost") throw new Error("uTriggerAttackerCost は uTrigger の外では使えない")
    if (counter === "restedEnemyNexuses") {
        return countNexusesWeighted(state, opp, (n) => n.isRested, sourceType)
    }
    if (counter === "ownRestedNexuses") {
        return countNexusesWeighted(state, owner, (n) => n.isRested, sourceType)
    }
    // 直前の【粉砕】で破棄した総枚数／うちスピリットカードの枚数（resolveFunsai が記録）
    if (counter === "lastFunsaiTotal") return state.lastFunsai?.total ?? 0
    if (counter === "lastFunsaiSpirits") return state.lastFunsai?.spirits ?? 0
    if (counter === "lastMilledMagic") return state.lastDeckMill?.cardIds.filter((id) => isMagicCard(getCard(id), "trash", state, owner)).length ?? 0
    // F7（BS31-019-2）：直前の破棄のうち pick に合う枚数。破棄が0枚のときは空の記録で上書き
    // されている（millDeck）ので、前の破棄を数えない
    if (typeof counter === "object" && "lastMilled" in counter) {
        return state.lastDeckMill?.cardIds.filter((id) => matchesPick(id, counter.lastMilled)).length ?? 0
    }
    if (typeof counter === "object" && "revealed" in counter) {
        return state.revealedCards?.cardIds.filter((id) => matchesPick(id, counter.revealed)).length ?? 0
    }
    if (counter === "ownCombinedSpirits") {
        return state.players[owner].field.spirits.filter((s) => instIsCombined(s)).length
    }
    if (counter === "ownCombinedBraves") {
        // 効果文は「合体スピリットのブレイヴ」（P047）。合体アルティメットのブレイヴは入らない（B13）
        return state.players[owner].field.spirits.reduce((n, s) => n + (s.braveRefs?.length ?? 0), 0)
    }
    if (counter === "ownBraveSpirits") {
        return state.players[owner].field.spirits.filter((s) => getCard(s.cardId).type === "brave").length
    }
    // { ownBraves }：スピリット状態のブレイヴ＋合体中のブレイヴすべて（合体先がスピリットでもアルティメットでも数える）。
    // symbolCount はブレイヴ個体自身のシンボル数（instanceSymbolCount は合体中のブレイヴ個体ではホストを含まない）
    if (typeof counter === "object" && "ownBraves" in counter) {
        const spec = counter.ownBraves
        const player = state.players[owner]
        const braves = [
            ...player.field.spirits.filter((s) => getCard(s.cardId).type === "brave"),
            ...player.field.combinedBraves,
        ]
        return braves.filter(
            (b) =>
                (spec.symbolCount === undefined || instanceSymbolCount(b) === spec.symbolCount) &&
                (spec.family === undefined || [spec.family].flat().some((f) => getCard(b.cardId).family.includes(f))),
        ).length
    }
    // battlingOpponentCombinedSymbols：self が参加しているバトルの相手側が合体スピリットのときだけそのシンボル数
    if (counter === "battlingOpponentCombinedSymbols") {
        if (!state.battle || !self) return 0
        const otherId =
            state.battle.attackerInstanceId === self.instanceId
                ? state.battle.blockerInstanceId
                : state.battle.attackerInstanceId
        if (!otherId) return 0
        const otherInst = findBattler(state.players[opp], otherId)
        if (!otherInst || !instIsCombined(otherInst)) return 0
        return instanceSymbolCount(otherInst)
    }
    // battlingOpponentSymbols：battlingOpponentCombinedSymbols の合体限定を外した版
    if (counter === "battlingOpponentSymbols") {
        if (!state.battle || !self) return 0
        const otherId =
            state.battle.attackerInstanceId === self.instanceId
                ? state.battle.blockerInstanceId
                : state.battle.attackerInstanceId
        if (!otherId) return 0
        const otherInst = findBattler(state.players[opp], otherId)
        return otherInst ? instanceSymbolCount(otherInst) : 0
    }
    if ("ownKeyword" in counter) {
        const keywords = Array.isArray(counter.ownKeyword) ? counter.ownKeyword : [counter.ownKeyword]
        return countSpiritsWeighted(
            state,
            owner,
            owner,
            (s) => keywords.some((k) => spiritHasKeywordOrLabel(state, owner, s, k)),
            sourceType,
        )
    }
    if ("opponentSpirits" in counter) {
        const filter = counter.opponentSpirits as unknown as ResolvedTargetFilter
        return countSpiritsWeighted(state, owner, opp, (s) => matchesTarget(state, opp, s, filter), sourceType, filter)
    }
    if ("opponentHandCards" in counter || "ownTrashCards" in counter || "ownTegamotoCards" in counter || "selfKourinOrigins" in counter || "ownFieldMagics" in counter) {
        return countZoneCards(state, owner, self, counter)
    }
    if ("ownFieldCards" in counter) {
        const filter = counter.ownFieldCards as unknown as ResolvedTargetFilter
        const f = state.players[owner].field
        return [...f.spirits, ...referencedNexuses(state.players[owner])].filter((x) => matchesTarget(state, owner, x, filter, self?.instanceId)).length
    }
    if ("ownFieldCostTotal" in counter) {
        const filter = counter.ownFieldCostTotal as unknown as ResolvedTargetFilter
        return fieldCandidates(state.players[owner], filter)
            .filter((s) => matchesTarget(state, owner, s, filter, self?.instanceId))
            .reduce((n, s) => n + instBaseCost(s), 0)
    }
    if ("lastVanished" in counter) {
        const { hadSoulCore, ...rest } = counter.lastVanished
        const filter = rest as unknown as ResolvedTargetFilter
        return lastVanishedOf(state).filter((id) => {
            const f = findSpiritAny(state, id)
            if (!f) return false
            if (hadSoulCore !== undefined) {
                const had = f.inst.waiting?.kind === "vanish" && f.inst.waiting.soulCoreAtLeave === true
                if (had !== hadSoulCore) return false
            }
            return matchesTarget(state, f.pid, f.inst, filter, self?.instanceId)
        }).length
    }
    if ("ownSpirits" in counter) {
        const filter = counter.ownSpirits as unknown as ResolvedTargetFilter
        return countSpiritsWeighted(state, owner, owner, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), sourceType, filter)
    }
    if ("distinctNameSpirits" in counter) {
        const filter = counter.distinctNameSpirits as unknown as ResolvedTargetFilter
        const names = new Set<string>()
        for (const p of ["p1", "p2"] as const) {
            for (const s of fieldCandidates(state.players[p], filter)) {
                if (!matchesTarget(state, p, s, filter, self?.instanceId)) continue
                names.add(getCard(s.cardId).name)
            }
        }
        return names.size
    }
    if ("ownDistinctNameSpirits" in counter) {
        const filter = counter.ownDistinctNameSpirits as unknown as ResolvedTargetFilter
        const names = new Set<string>()
        for (const s of fieldCandidates(state.players[owner], filter)) {
            if (!matchesTarget(state, owner, s, filter, self?.instanceId)) continue
            names.add(getCard(s.cardId).name)
        }
        return names.size
    }
    if ("ownNameIncludes" in counter) {
        return countSpiritsWeighted(
            state,
            owner,
            owner,
            (s) => cardNameContains(s, counter.ownNameIncludes),
            sourceType,
        )
    }
    // { anyNameIncludes: string }：ownNameIncludes の両陣営版
    if ("anyNameIncludes" in counter) {
        return (
            countSpiritsWeighted(state, owner, "p1", (s) => cardNameContains(s, counter.anyNameIncludes), sourceType) +
            countSpiritsWeighted(state, owner, "p2", (s) => cardNameContains(s, counter.anyNameIncludes), sourceType)
        )
    }
    if ("ownColor" in counter) {
        return countSpiritsWeighted(state, owner, owner, (s) => instHasColor(s, counter.ownColor), sourceType)
    }
    // { enemyCost: {max,min} }：道化師クランの付与コストも見る（instMatchesCostFilter）
    if ("enemyCost" in counter) {
        return countSpiritsWeighted(
            state,
            owner,
            opp,
            (s) => instMatchesCostFilter(s, counter.enemyCost),
            sourceType,
        )
    }
    // timedEffect の target:"self" は置くときに束縛するので、ここへ来るのは解決時に1回だけ数える経路（countOnce など）
    if ("lastTargetBp" in counter) return countEffectCounter(state, owner, self, "lastBp", sourceType)
    if ("bpOfInstance" in counter) return countAuraCounter(state, owner, counter)
    if ("kidoBurstRemovedOpponentSpirits" in counter) {
        const id = counter.kidoBurstRemovedOpponentSpirits
        return typeof id === "string" ? (state.kidoBurstRemovedCounts?.[id] ?? 0) : 0
    }
    if ("ownNexusColor" in counter) {
        return countNexusesWeighted(state, owner, (n) => instHasColor(n, counter.ownNexusColor), sourceType)
    }
    // { ownNexusNameIncludes }：同名重複もそのまま数える
    if ("ownNexusNameIncludes" in counter) {
        return countNexusesWeighted(state, owner, (n) => cardNameContains(n, counter.ownNexusNameIncludes), sourceType)
    }
    // { ownColorSymbols: Color }：**ネクサスのシンボルも数える**（2026-08-20 修正。以前は field.spirits だけを見ていて取りこぼしていた）。
    // 軽減計算と同じ countSymbols に寄せることで、symbolFix によるシンボル固定・バウンス待機の除外・付与色（colorAs / tempColors）の扱いも揃う
    if ("ownColorSymbols" in counter) {
        return countSymbols(state.players[owner], [counter.ownColorSymbols])
    }
    // { ownFamily }：familyGrant による付与も含む。配列＝いずれかの系統でOR
    // （onDestroy等で発火する場合、selfはこの時点ですでにフィールドから除去済みのため含まれない）
    const wantedFamilies = Array.isArray(counter.ownFamily) ? counter.ownFamily : [counter.ownFamily]
    return state.players[owner].field.spirits.filter((s) =>
        wantedFamilies.some((f) => spiritHasFamily(state, owner, s, f)),
    ).length
}

// 効果ドロー倍化：owner のフィールドにレベル有効かつ phaseTurn 一致の kind:"drawDouble" があれば2を返す（複数あっても2倍まで）。
// draw アクションの枚数確定箇所からのみ参照する（deckReveal・通常のドローステップは対象外）。
// opts.srcType＝ドローする効果の発生源の種別（sourceTypes 持ちのエントリの絞り込み。BS24-094「自分のマジックの効果で」）。
// opts.paidInstanceId＝cost 持ちのエントリで、この個体の疲労を払ったときのみ2にする（払わなければ効かない）
export function drawDoubleMultiplier(state: GameState, owner: PlayerId, opts?: { srcType?: CardType; paidInstanceId?: string }): number {
    const player = state.players[owner]
    const sources = [...battlers(player), ...nexusInstances(player)]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "drawDouble") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            if (state.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && owner !== state.turnPlayer) continue
            if (effect.sourceTypes !== undefined && !effectSourceTypeMatches(effect.sourceTypes, opts?.srcType, opts?.srcType !== undefined && state.currentEffectSource?.type === opts.srcType ? state.currentEffectSource.extraSourceTypes : undefined)) continue
            if (effect.cost !== undefined && source.instanceId !== opts?.paidInstanceId) continue
            noteCoverage(effect, "drawDouble")
            return 2
        }
    }
    return 1
}

// 効果ドロー加算（kind:"drawEffectBonus"。BS42-020-2・Q6709）：
// 指定系統の自分のスピリットの効果による1回のドローの枚数を+amountする（ドローステップは drawHandler を通らないため対象外）。
// 複数体いればそれぞれ加算する
export function drawEffectBonusFor(
    state: GameState,
    owner: PlayerId,
    opts: { srcType?: CardType; srcPid?: PlayerId; srcInst?: CardInstance | null; srcCardId?: string },
): number {
    if (opts.srcPid !== owner) return 0
    let total = 0
    for (const source of effectSources(state, owner)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "drawEffectBonus") continue
            if (!entryActive(state, owner, source, effect, level)) continue
            if (opts.srcType !== effect.sourceType) continue
            if (opts.srcInst !== undefined && opts.srcInst !== null) {
                if (!matchesFamilyFilter(state, owner, opts.srcInst, effect.sourceFamily)) continue
            } else {
                const cid = opts.srcCardId ?? state.currentEffectSource?.cardId
                if (cid === undefined || !getCard(cid).family.includes(effect.sourceFamily)) continue
            }
            noteCoverage(effect, "drawEffectBonus")
            total += effect.amount
        }
    }
    return total
}

// drawDouble の払い（BS24-094「このネクサスを疲労させることで」）：ドローの直前に持ち主が払うかを聞く。
// 答えは draw アクションの drawDoublePaid に溜めて再入する（removeCores の floorPayAnswers と同じ形）。
// 非対話は自動で払う（coreFloorByPay と同じ）。疲労済み・待機状態なら払えない
export function drawDoubleCostSource(state: GameState, owner: PlayerId, srcType?: CardType): CardInstance | null {
    const player = state.players[owner]
    for (const source of nexusInstances(player)) {
        if (source.isRested || isWaiting(source)) continue
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "drawDouble" || effect.cost === undefined) continue
            if (!entryActive(state, owner, source, effect, level)) continue
            if (state.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && owner !== state.turnPlayer) continue
            if (effect.sourceTypes !== undefined && !effectSourceTypeMatches(effect.sourceTypes, srcType, srcType !== undefined && state.currentEffectSource?.type === srcType ? state.currentEffectSource.extraSourceTypes : undefined)) continue
            return source
        }
    }
    return null
}

// 効果アクションを実行する。owner = 効果の使用者、self = 効果の発生源スピリット（マジックは null）。
// sourceColors = 発生源の色（装甲判定用）。省略時は self のカード色（マジックは呼び出し側で明示する）
// sourceCardId = 発生源のカードID。省略時は self.cardId。マジックは self が null のため resolveMagic が明示的に渡す（lendSelfThisTurn 専用。TURN_EFFECT_SOURCES.md §3.3）

// ── 「効果でコアが置かれた」の検出（fieldEvent "opponentCorePlaced"）──
// docs/design/EFFECT_SOURCE_CONTEXT.md
//
// コアが増える箇所はエンジン中に28箇所あり、そのすべてに通知を足すと必ず書き漏れる
// （RESUME_STACK.md §5(a) と同じ「呼び出し元が対応していない」問題）。
// 代わりに resolveAction の**1箇所**で、効果1つの前後にコアの居場所を突き合わせる。
//
// 「置いた」の数え方は**増えた側だけの合計**にする。効果文が出所を限定していないため、
// リザーブからスピリットへ移したものも、スピリットからスピリットへ移したものも1個と数える
// （2026-08-16 ユーザー確認）。減った側を差し引くと移動が0個になってしまうので引かない。
type CorePlaces = Record<PlayerId, { reserve: number; life: number; byInstance: Map<string, number> }>

// 監視するカードが1枚も場・手札に無いなら、スナップショット自体を省く（毎アクション走るため）
function hasCorePlacedWatcher(state: GameState): boolean {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        for (const inst of [...battlers(player), ...nexusInstances(player)]) {
            for (const effect of getCard(inst.cardId).effects) {
                if (effect.kind === "fieldEvent" && (effect.event === "opponentCorePlaced" || effect.event === "coresGainedFromVoid" || effect.event === "lifeCorePlaced")) return true
            }
        }
        for (const cardId of player.hand) {
            for (const effect of getCard(cardId).effects) {
                if (effect.kind === "freeSummonFromHand" && effect.event === "coresGainedFromVoid") return true
            }
        }
    }
    return hasVoidCoreEffectRepeatCard(state)
}

function snapshotCorePlaces(state: GameState): CorePlaces {
    const snap = {} as CorePlaces
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        const byInstance = new Map<string, number>()
        for (const inst of [...battlers(player), ...player.field.nexuses]) {
            byInstance.set(inst.instanceId, inst.cores)
        }
        snap[pid] = { reserve: player.reserve, life: player.life, byInstance }
    }
    return snap
}

// 増えたコアの個数を数え、置かれた側の**相手**のフィールドから "opponentCorePlaced" を発火する
// （「持ち主から見て相手のフィールド/リザーブにコアが置かれたとき」）
function fireCorePlacedFromDiff(state: GameState, before: CorePlaces): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        const prev = before[pid]
        let placed = Math.max(0, player.reserve - prev.reserve)
        for (const inst of [...battlers(player), ...player.field.nexuses]) {
            // この効果の間に場に出たカード（スナップショットに無い）は、そこに置かれたコアも「置いた」分
            placed += Math.max(0, inst.cores - (prev.byInstance.get(inst.instanceId) ?? 0))
        }
        if (placed > 0) fireFieldEventTriggers(state, opponentOf(pid), "opponentCorePlaced", undefined, undefined, undefined, placed)
    }
    fireCoreGainEvents(state, before)
}

// coresGainedFromVoid / lifeCorePlaced。ボイドから増えたぶん＝コア総数（リザーブ+場+ライフ）の純増。
// 同じ効果でトラッシュ等へ減らすと純増が相殺されて数え漏れる（簡略化）。増えた置き場所が純増より多いときは後ろから削る
function fireCoreGainEvents(state: GameState, before: CorePlaces): void {
    const src = state.currentEffectSource
    const entries: { pid: PlayerId; gained: number; lifeUp: number; places: NonNullable<GameState["lastCoresGained"]>["places"]; info: Record<string, unknown> }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const player = state.players[pid]
        const prev = before[pid]
        const places: NonNullable<GameState["lastCoresGained"]>["places"] = []
        const lifeUp = Math.max(0, player.life - prev.life)
        const resUp = Math.max(0, player.reserve - prev.reserve)
        if (resUp > 0) places.push({ where: "reserve", n: resUp })
        if (lifeUp > 0) places.push({ where: "life", n: lifeUp })
        let totalBefore = prev.reserve + prev.life
        let totalAfter = player.reserve + player.life
        for (const v of prev.byInstance.values()) totalBefore += v
        for (const inst of [...battlers(player), ...player.field.nexuses]) {
            totalAfter += inst.cores
            const up = inst.cores - (prev.byInstance.get(inst.instanceId) ?? 0)
            if (up > 0) places.push({ where: "instance", instanceId: inst.instanceId, n: up })
        }
        const info = {
            gainerPid: pid,
            ...(src ? { causePid: src.pid } : {}),
            ...(src?.type !== undefined ? { causeType: src.type, destroySourceType: src.type } : {}),
            ...(src?.extraSourceTypes !== undefined ? { causeExtraTypes: src.extraSourceTypes, destroyExtraSourceTypes: src.extraSourceTypes } : {}),
            ...(src?.instanceId !== undefined ? { sourceInstanceId: src.instanceId } : {}),
        }
        const gained = totalAfter - totalBefore
        entries.push({ pid, gained, lifeUp, places, info })
    }
    const totalGained = entries.reduce((sum, e) => sum + Math.max(0, e.gained), 0)
    const oppHandTargetPid = src !== undefined && totalGained > 0 ? opponentOf(src.pid) : undefined
    const ownHandTargetPid = src !== undefined && totalGained > 0 ? src.pid : undefined
    const handDelivered = new Set<PlayerId>()
    for (const { pid, gained, lifeUp, places, info } of entries) {
        if (gained > 0) {
            noteVoidCoreGained(state, pid)
            let excess = places.reduce((a, p) => a + p.n, 0) - gained
            for (let i = places.length - 1; i >= 0 && excess > 0; i--) {
                const cut = Math.min(excess, places[i]!.n)
                places[i]!.n -= cut
                excess -= cut
            }
            state.lastCoresGained = { gainerPid: pid, places: places.filter((p) => p.n > 0) }
            for (const w of ["p1", "p2"] as PlayerId[]) {
                let extra = undefined
                if (!handDelivered.has(w)) {
                    if (w === oppHandTargetPid) {
                        extra = coresGainedFromVoidHandItems(state, w, totalGained, "opponent", false)
                        handDelivered.add(w)
                    } else if (w === ownHandTargetPid && pid === w) {
                        extra = coresGainedFromVoidHandItems(state, w, gained, "own", false)
                        handDelivered.add(w)
                    }
                }
                fireFieldEventTriggers(state, w, "coresGainedFromVoid", undefined, undefined, undefined, gained, info, undefined, extra)
            }
        }
        if (lifeUp > 0) for (const w of ["p1", "p2"] as PlayerId[]) fireFieldEventTriggers(state, w, "lifeCorePlaced", undefined, undefined, undefined, lifeUp, info)
    }
}

const SUMMON_MARK_BY_INNER = new Set<EffectAction["type"]>(["pay", "summonSequence", "if", "sequence", "simultaneous"])

export function resolveAction(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: EffectAction,
    targetInstanceId?: string,
    sourceColors?: Color[],
    sourceType?: CardType,
    chosenOption?: string,
    chosenCardIndex?: number,
    sourceCardId?: string,
    paySources?: PaySource[],
    // バースト効果の入口（burst.ts／choice.ts／handBurstEffect.ts）だけが true を渡す。入れ子と再開は下で引き継ぐ
    burst?: true,
    sourceInstanceId?: string,
    // バーストの thenPay・無償発揮の経路（"burst"）。resolveMagic を通らない解決でのみ入口が渡し、ctx に載る（BS29-078。F11）
    usedVia?: string,
    // 召喚／マジック使用のコスト支払いに[ソウルコア]を使った（部品 C。入口が引数で運び、ctx と currentEffectSource に載る）
    paidWithSoulCore?: boolean,
    // 破壊／消滅の時点で発生源に[ソウルコア]が置かれていた（BS31-021-1。入口が引数で運び、ctx と currentEffectSource に載る）
    soulCoreAtLeave?: boolean,
    // 効果の解決をきっかけに条件を満たす相手のバーストだけを抑止する（F10）
    suppressOpponentBurst?: boolean,
    // 発動したバーストの解決中だけ自分のライフをこの値として扱う（BS34-006-1）
    treatOwnLifeAs?: number,
    // 効果解決中に[ソウルコア]が持ち主のトラッシュへ置かれたとき、一番外側の resolveAction へ通知する（BS34-X03-1）
    onSoulCoreTrashed?: (pid: PlayerId) => void,
    // 起導で発動したバースト効果の追跡 id（バースト効果の解決中だけ引き継ぐ。BSC21-X01-2）
    burstTrackId?: string,
    chosenOrder?: string[],
    paySoulCoreFromReserve?: boolean,
    // magicBeforeOpponentMill（BS41-092）の確認を済ませた再開フレームから来たとき true（二重確認を防ぐ）
    millInterruptChecked?: true,
    // voidCoreEffectRepeat（BS42-XX02-2）の2回目の解決で true（さらに包まない）
    skipVoidCoreRepeat?: true,
): void {
    // 『召喚時』効果の発揮が決まった所（確認に答えた後・解決の前）。相手が手札のカードで引き取るかを聞く（P17-17）
    const offered = offerSummonEffectTakeover(state, owner, self, action, { targetInstanceId, sourceColors, sourceType, sourceCardId, sourceInstanceId, paidWithSoulCore })
    if (offered === null) return
    action = offered
    // 相手の「デッキ破棄効果」発揮前に手札から使用できるマジック（BS41-092）。一番外側の入口で1回だけ聞く
    if (
        millInterruptChecked !== true &&
        state.currentEffectSource === undefined &&
        state.resumeEffectId === undefined &&
        action.type !== "summonSequence" &&
        action.type !== "millInterruptUse" &&
        action.type !== "resumeFunsaiAfterInterrupt" &&
        tryOfferMillInterruptForAction(state, owner, self, action, {
            targetInstanceId,
            sourceColors,
            sourceType,
            sourceCardId,
            sourceInstanceId,
            burst,
            usedVia,
            paidWithSoulCore,
            soulCoreAtLeave,
            treatOwnLifeAs,
            burstTrackId,
        })
    ) {
        return
    }
    // 召喚時効果を発揮した印。pay は払えないと発動していないので、確認を済ませたか払った時点で付ける（pay.ts）
    // summonSequence は召喚の手順の続き（内部専用）で、召喚時効果の発揮ではない
    // if・sequence・simultaneous は入れ物で、中の処理が印を付ける。「～のとき」の条件を満たさなければ中が動かず、発揮していない（Q424・Q449）
    // self が発生源でない（fieldEvent がイベントの主語を self にする）ときは、self の召喚時効果を発揮したことにしない
    const selfIsSource = self !== null && (sourceCardId === undefined || sourceCardId === self.cardId)
    if (self !== null && selfIsSource && !SUMMON_MARK_BY_INNER.has(action.type) && !(action.type === "draw" && drawActionDenied(state, owner, action.side, sourceColors ?? (self ? instColors(self) : undefined), sourceType ?? (self ? getCard(self.cardId).type : undefined)))) markSummonEffectResolved(state, self, suppressOpponentBurst)
    // 一番外側の新しい解決だけ通知する（入れ子・選択待ちからの再開は effectId を引き継ぐので出ない）。
    // 召喚の手順の続きとバーストの入口は効果の発揮ではない。
    // self が発生源でないとき（合体中ブレイヴの効果をホストを self にして解く形）は、発生源カードで出す（#1113）
    if (self !== null && burst !== true && state.currentEffectSource === undefined && state.resumeEffectId === undefined && state.resumeBurst === undefined && action.type !== "summonSequence" && getCard(self.cardId).type !== "magic") {
        if (selfIsSource) emitEffectNotice(state, owner, self, action)
        else if (sourceCardId !== undefined) emitSourceEffectNotice(state, owner, sourceCardId, sourceInstanceId, action)
    }
    const opp = opponentOf(owner)
    // 効果の id。一番外側の効果が発行し、入れ子はそれを引き継ぐ。中断からの再開は resumeEffectId で同じ効果の続きになる
    // （derivedSettle：効果の中で待機に入ったカードの列は、この id の効果が終わってから解決する）
    const prevResumeEffectId = state.resumeEffectId
    const effectId = state.currentEffectSource?.effectId ?? prevResumeEffectId ?? randomId()
    const resumeEffectDefId = state.resumeEffectDefId
    if (state.currentEffectSource === undefined) delete state.resumeEffectId
    delete state.resumeEffectDefId
    interruptOtherEffectDrawStreaks(state, effectId)
    const sourceName = self ? getCard(selfIsSource ? self.cardId : sourceCardId!).name : "効果"
    const srcColors = sourceColors ?? (self ? instColors(self) : undefined)
    // マジック効果耐性判定用のカード種別（マジックは self=null なので、呼び出し側=resolveMagic が明示的に"magic"を渡す）
    const srcType = sourceType ?? (self ? getCard(self.cardId).type : undefined)
    // マジックの効果を入れ子で解くとき sourceCardId は渡らないので、同じ持ち主の外側の効果の発生源カードを引き継ぐ
    const srcCardId =
        sourceCardId ??
        (self
            ? self.cardId
            : state.currentEffectSource?.pid === owner
              ? state.currentEffectSource.cardId
              : state.currentEffectSource === undefined && state.resumeBurst?.pid === owner
                ? state.resumeBurst.cardId
                : undefined)
    // 相手スピリットを破壊する際に渡す破壊コンテキスト（reviveOnDestroy判定用）。
    // exactOptionalPropertyTypes対応：srcTypeがundefinedのときはプロパティ自体を省略する
    const srcInstanceId = sourceInstanceId ?? self?.instanceId
    // N3（BS32-040/042 等）：スピリットカードをマジックとして使用したときは sourceType:"magic" に固定し、
    // 元のカード種別（"spirit"）を extraSourceTypes に載せて二重耐性（Q5438・Q5475）と
    // 「スピリットの効果で」条件（BS32-X05 C）の両方を効かせる
    const extraSourceTypes: CardType[] | undefined =
        srcType === "magic" && srcCardId !== undefined && getCard(srcCardId).type !== "magic"
            ? [getCard(srcCardId).type]
            : state.currentEffectSource?.pid === owner && state.currentEffectSource.cardId === srcCardId
              ? state.currentEffectSource.extraSourceTypes
              : undefined
    const srcFamilies = self ? grantedFamilies(state, owner, self) : srcCardId !== undefined ? getCard(srcCardId).family : undefined
    const outerEffectSource = state.currentEffectSource
    const effectDefId = resolvingEffectDefId(srcCardId, action, resumeEffectDefId ?? (outerEffectSource?.cardId === srcCardId ? outerEffectSource?.effectDefId : undefined))
    const isOutermostEffect = outerEffectSource === undefined
    // 引き継ぐのは「インスタンスを持たない同じカードの解決」だけ（バーストで召喚されたスピリットの召喚時効果は引き継がない）
    const resumed = state.resumeBurst
    const inBurst =
        burst === true ||
        (outerEffectSource?.burst === true && self === null && owner === outerEffectSource.pid && srcCardId === outerEffectSource.cardId) ||
        (outerEffectSource === undefined && resumed !== undefined && self === null && owner === resumed.pid && (srcCardId === undefined || srcCardId === resumed.cardId))
    const activeBurstTrackId = inBurst ? (burstTrackId ?? outerEffectSource?.burstTrackId) : undefined
    const activeUsedVia =
        usedVia ??
        (outerEffectSource?.pid === owner && self === null && srcCardId === outerEffectSource.cardId ? outerEffectSource.usedVia : undefined)
    if (isOutermostEffect && skipVoidCoreRepeat !== true) {
        const isResume = prevResumeEffectId !== undefined && !(srcType === "magic" && state.holdDerivedFor === prevResumeEffectId)
        const wrapped = maybeWrapVoidCoreEffectRepeat({
            state,
            owner,
            self,
            action,
            effectId,
            targetInstanceId,
            sourceColors,
            sourceType: srcType,
            sourceCardId: srcCardId,
            sourceInstanceId: srcInstanceId,
            inBurst,
            usedVia: activeUsedVia,
            isResume,
        })
        if (wrapped !== null) action = wrapped
    }
    const magicSlot = srcType === "magic" ? magicSlotFor(state, owner, action, srcCardId) : undefined
    const destroyContext: DestroyContext = {
        effectId,
        recordScope: currentRecordScope(state),
        sourcePid: owner,
        ...(srcType !== undefined ? { sourceType: srcType } : {}),
        ...(extraSourceTypes !== undefined ? { extraSourceTypes } : {}),
        ...(activeUsedVia !== undefined ? { usedVia: activeUsedVia } : {}),
        // 発生源の色（「相手の**赤の**スピリット/マジックの効果では破壊されない」の判定用）
        ...(srcColors !== undefined ? { sourceColors: srcColors } : {}),
        // 発生源インスタンス（「その効果を発揮したスピリット」を対象にする軸用）
        ...(srcInstanceId !== undefined ? { sourceInstanceId: srcInstanceId } : {}),
        ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
        ...(srcFamilies !== undefined ? { sourceFamilies: srcFamilies } : {}),
        ...(activeBurstTrackId !== undefined ? { burstTrackId: activeBurstTrackId } : {}),
    }

    // いま解決中の効果の発生源を state に載せる（docs/design/EFFECT_SOURCE_CONTEXT.md。fieldEvent.sourceColorFilter が読む）。
    // ネストした resolveAction は自分の値で上書きし、抜けるときに前の値へ戻す
    const trashedPids = new Set<PlayerId>()
    const notifySoulCoreTrashed = onSoulCoreTrashed ?? (isOutermostEffect ? (p: PlayerId) => trashedPids.add(p) : undefined)

    // アクション本体は actions/ のドメイン別モジュール。ACTION_HANDLERS は全 EffectAction.type を網羅する型なので、書き漏れはコンパイル時に検出される
    const ctx: ActionCtx = {
        state,
        owner,
        opp,
        self,
        sourceName,
        srcColors,
        srcType,
        srcExtraTypes: extraSourceTypes,
        sourceCardId: srcCardId,
        srcInstanceId,
        destroyContext,
        targetInstanceId,
        chosenOption,
        chosenCardIndex,
        chosenOrder,
        paySources,
        ...(paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve } : {}),
        usedVia: activeUsedVia,
        paidWithSoulCore,
        soulCoreAtLeave,
        suppressOpponentBurst,
        treatOwnLifeAs,
        burstTrackId: activeBurstTrackId,
        ...(notifySoulCoreTrashed !== undefined ? { notifySoulCoreTrashed } : {}),
        // 発生源（色・種別・カード）は、self を差し替えない限り引き継ぐ。効果の途中で発生源は変わらないため
        // （以前は毎回手で渡す形で、渡し忘れた再入だけ【装甲】・色指定の耐性を素通りした。#437 R4-2 色F2）
        resolve: (next, opts) => {
            const sameSource = opts?.self === undefined
            resolveAction(
                state,
                owner,
                opts?.self === undefined ? self : opts.self,
                next,
                opts?.targetInstanceId,
                opts?.sourceColors ?? (sameSource ? srcColors : undefined),
                opts?.sourceType ?? (sameSource ? srcType : undefined),
                opts?.chosenOption,
                opts?.chosenCardIndex,
                opts?.sourceCardId ?? (sameSource ? srcCardId : undefined),
                undefined,
                undefined,
                sameSource ? srcInstanceId : undefined,
                opts?.usedVia ?? (sameSource ? activeUsedVia : undefined),
                opts?.paidWithSoulCore ?? (sameSource ? paidWithSoulCore : undefined),
                opts?.soulCoreAtLeave ?? (sameSource ? soulCoreAtLeave : undefined),
                opts?.suppressOpponentBurst ?? (sameSource ? suppressOpponentBurst : undefined),
                opts?.treatOwnLifeAs ?? (sameSource ? treatOwnLifeAs : undefined),
                opts?.notifySoulCoreTrashed ?? notifySoulCoreTrashed,
                opts?.burstTrackId ?? (sameSource ? activeBurstTrackId : undefined),
                opts?.chosenOrder,
            )
        },
    }
    noteAction(action)
    const handler = ACTION_HANDLERS[action.type] as (c: ActionCtx, a: EffectAction) => void
    state.currentEffectSource = {
        effectId,
        ...(effectDefId !== undefined ? { effectDefId } : {}),
        ...(inBurst ? { burst: true as const } : {}),
        pid: owner,
        ...(srcType !== undefined ? { type: srcType } : {}),
        ...(extraSourceTypes !== undefined ? { extraSourceTypes } : {}),
        ...(srcColors !== undefined ? { colors: srcColors } : {}),
        ...(srcInstanceId !== undefined ? { instanceId: srcInstanceId } : {}),
        ...(srcCardId !== undefined ? { cardId: srcCardId } : {}),
        ...(activeUsedVia !== undefined ? { usedVia: activeUsedVia } : {}),
        ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
        ...(soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}),
        ...(inBurst && treatOwnLifeAs !== undefined ? { treatOwnLifeAs } : {}),
        ...(activeBurstTrackId !== undefined ? { burstTrackId: activeBurstTrackId } : {}),
        ...(magicSlot !== undefined ? { magicSlot } : {}),
    }
    // 「効果でコアが置かれた」の検出用スナップショット。**一番外側の効果でだけ**取る
    // （ネストで取ると同じ配置を二重に数える）。監視するカードが場に無ければ何もしない。
    // voidCoreEffectRepeatInternal(wrap) は直下の子 resolveAction で取り、その出口の fireCoreGainEvents が包みへ報告する
    const takeCoreSnapshot =
        hasCorePlacedWatcher(state) &&
        (isOutermostEffect
            ? !(action.type === "voidCoreEffectRepeatInternal" && action.stage === "wrap")
            : consumeVoidCoreWrapSnapshotCapture() || (action.type === "voidCoreEffectRepeatInternal" && action.stage === "fire"))
    const coreSnapshot = takeCoreSnapshot ? snapshotCorePlaces(state) : undefined
    handler(ctx, action)
    // 「その後」の次の手は、前の手で変わった盤面の継続効果を見る（発生源が場を離れた・条件の体数が変わった等）。
    // 更新点（合体・召喚・期限つき効果の記録）を通らない変化もあるので、手ごとに組み直す（2026-11-03 ユーザーと決定）
    if (!state.winner) refreshLevelAsOverrides(state)
    if (!state.winner && trashSpiritStateBravesWhenForbidden(state)) refreshLevelAsOverrides(state)
    // 下にカードがある相手スピリットの既合体も、手を解決するたびにただちに分離する（BS28-010。Q5003・Q5004）
    if (!state.winner) separateBravesCantCombine(state)
    // コアの居場所を突き合わせ、増えた側だけを合計して "opponentCorePlaced" を発火する。
    // **currentEffectSource を戻す前に**呼ぶ（sourceColorFilter がこれを読むため）
    if (coreSnapshot) fireCorePlacedFromDiff(state, coreSnapshot)
    // exactOptionalPropertyTypes：undefined の代入ではなくプロパティごと消す
    if (outerEffectSource === undefined) delete state.currentEffectSource
    else state.currentEffectSource = outerEffectSource
    // 「効果1回の解決につき1回」の印は、一番外側の効果を解決し終えた時点で消す（選択待ちで止まっている間は1つの効果の途中なので残す）
    if (isOutermostEffect && !state.pendingChoice) {
        delete state.enemyExhaustNotifiedPid
        delete state.coresEmptiedNotifiedPid
        // 1回の発揮で引いた枚数の記録は、その効果の分だけ消す。バースト効果の分は
        // burstFinish が読んでから消すので、ここでは残す（thenPay との合算 Q22650）
        if (!inBurst) {
            delete state.effectDrawnByUse?.drawnByEffect?.[effectId]
            if (state.effectDrawnByUse !== undefined && Object.keys(state.effectDrawnByUse.drawnByEffect).length === 0) delete state.effectDrawnByUse
        }
        if (state.timedEffects.some((r) => r.until === "effect")) {
            state.timedEffects = state.timedEffects.filter((r) => r.until !== "effect")
            refreshLevelAsOverrides(state)
        }
    }
    // 合体条件・合体数上限を満たさなくなったブレイヴの分離は、一番外側の効果を解決し終えた後、
    // そこから誘発する効果を解決する前に行う（公式回答 2026-12-08・#885。2026-11-25 の手ごと分離（#707）を改める）。
    // 選択待ちで止まっている間や、同じ効果の続きのフレームが残っている間は、まだ効果の途中なので分離しない。
    // マジックの効果は runMagicActions の終わり（magic/resolve.ts）が同じ時点を受け持つ（holdDerivedFor が付いている間はここでは見送る）
    // 出口の分離が確認を立てたかどうかを見るため、直前の選択待ちを控える（その前に走る
    // separateBravesCantCombine の確認とは区別する）
    const choiceBeforeSeparation = state.pendingChoice
    if (isOutermostEffect && !state.pendingChoice && !hasPendingFramesOfEffect(state, effectId) && state.holdDerivedFor !== effectId && !state.winner) {
        settleRuleProcessing(state)
    }
    // 出口の分離の確認が立ってここで settleDerived が見送られる場合、答えの後に派生を他の
    // 続きより先に解決するため、フレームとして積む（PR #886 レビュー指摘）。分離が確認を
    // 立てなかった場合はここでは何もせず、下の settleDerived がそのまま走る
    if (isOutermostEffect && state.pendingChoice !== null && state.pendingChoice !== choiceBeforeSeparation && !hasPendingFramesOfEffect(state, effectId) && state.holdDerivedFor !== effectId && !state.winner) {
        pushSettleDerivedAfterSeparation(state, effectId, owner)
    }
    // 効果の中で待機に入った破壊・消滅と、戻す待機のカードの誘発・確定は、この効果が終わってから解決する
    // （Wiki「バウンスについて」・Q26091。docs/design/DERIVED_AFTER_EFFECT.md）。
    // 選択待ちで止まっている間、同じ効果の続きのフレームが残っている間は、まだ終わっていない
    if (isOutermostEffect && !state.pendingChoice && !hasPendingFramesOfEffect(state, effectId) && state.holdDerivedFor !== effectId) {
        const queuedPids = onSoulCoreTrashed === undefined ? takeQueuedSoulCoreTrashedPids(state, effectId) : []
        const pids = [...new Set([...queuedPids, ...trashedPids])]
        if (onSoulCoreTrashed === undefined && pids.length > 0 && !state.winner) {
            const hasDerived = hasDerivedForEffect(state, effectId)
            const presentedByPid = hasDerived ? presentSoulCoreTrashedHandCardsForPids(state, pids) : undefined
            settleDerived(state, effectId, undefined, true)
            if (state.pendingChoice && !state.winner) {
                pushResumeFrames(state, [
                    {
                        kind: "action",
                        selfInstanceId: null,
                        action: {
                            type: "resolveSoulCoreTrashedAfterEffect",
                            trashedPids: pids,
                            effectId,
                            settled: true,
                            ...(presentedByPid !== undefined ? { presentedByPid } : {}),
                        },
                    },
                ])
            } else {
                resolveSoulCoreTrashedHandItems(state, pids, presentedByPid)
            }
        } else {
            settleDerived(state, effectId, undefined, true)
        }
    } else if (isOutermostEffect && onSoulCoreTrashed === undefined && trashedPids.size > 0 && state.holdDerivedFor !== effectId && !state.winner) {
        queueSoulCoreTrashedAfterEffect(state, effectId, [...trashedPids])
    }

}

// ---- イベント発火（server/src/logic/triggers.ts へ分割。2026-08-10）----
// 呼び出し側（57ファイル）を変えずに済むよう、ここから再エクスポートする。相互 import は GameState.ts ↔ EffectModules.ts と同じ CommonJS の循環 require で安全
export { isTriggerSuppressed, fireSummonTrigger, fireTrigger, fireCombinedAttackTrigger, battleOpponentConditionedOnBattleStartIds, applyBothSidesRedirectToCandidates, bothSidesPids, bothSidesRedirectKeepPid, notifySpiritCoresRemovedByOpponent, findMagicNegateSource, resolveMagic, applyMagicSideChoice, applyMagicRepeatChoice, applyMagicNegateChoice, declineMagicNegateChoice, revertOncePerTurn, revertDestroyGroupUsage } from "./triggers"
export { applyJugekiCoreToVoid } from "./keywords/jugeki"
export { fireBattleWonTriggers, fireStepTriggers, fireBpReachedTriggers, ensureBpSeen, battleBp } from "./stepTriggers"
export { fireFieldEventTriggers, notifyHandGained, queueHandReduced, notifyHandDiscardedByEffect, notifyNexusDeployed, fireNexusDeployed } from "./fieldEventTriggers"

// ---- スピリット／ネクサスの除去・ブレイヴ・復活（removal.ts・brave.ts・revive.ts へ分割）----
// 呼び出し側を変えずに済むよう、ここから再エクスポートする
export {
    destroyTargetsBatch,
    applyDestroyBatchAfter,
    resumeDestroyBatch,
    destroySpirit,
    tryFreeSummonOnHandDiscard,
    applyHandFreeSummon,
    declineHandFreeSummon,
    tryAttackEndedZoneFreeSummon,
    destroyNexus,
    returnNexusToHand,
    returnNexusToDeckTop,
    returnNexusToDeckBottom,
    canTakeCoresFrom,
    coreFloorFor,
    removeCores,
    removeCoresToTrash,
    removeCoresToVoid,
} from "./removal"
export { returnSpiritToHand, returnSpiritToDeckTop, returnSpiritToDeckBottom, flushBounces, fireBounceTriggers, moveReturned, markBounce } from "./bounce"
export { attachBrave, detachBraveByEffect, detachBraveByOwnerChoice, returnCombinedBraveToHand, returnCombinedBraveToDeckBottom, destroyCombinedBrave, destroyCombinedBraves, detachBraveVoluntary, detachBravesOnLeave, flushBraveKeeps, applyBraveKeep, declineBraveKeep, pickBraveKeepOrder } from "./brave"
export { applyReviveEntry, collectReviveEntries, fushiSummonOrConfirm, applyReviveConfirm, declineReviveConfirm } from "./revive"

// ---- 継続効果の再計算・対象の選び方・【バースト】・召喚（state/continuous.ts・targeting.ts・keywords/burst.ts・summon.ts へ分割。2026-09-26）----
// 呼び出し側を変えずに済むよう、ここから再エクスポートする
export { recordTimed, recordPlayerRule, recordBp, refreshLevelAsOverrides } from "./state/continuous"
export {
    pickEnemyCandidates,
    pickAnySideCandidates,
    pickAnySideByBp,
    pickEnemyByBp,
    pickEnemyLowestCost,
    tryInteractiveTargetChoice,
    tryInteractiveCardChoice,
    pickOwnKeywordTarget,
    requestActivationConfirm,
    requestChoice,
    requestCardChoice,
    requestUpToChoice,
} from "./targeting"
export { placeBurst, finishBurstActivation, fireOwnBurstActivated, continueBurstActivation, announceBurstActivation, fireEventBursts, eventBurstsFrame, applyDeclaredBursts } from "./keywords/burst"
import { markSummonEffectResolved } from "./keywords/burst"
import { emitEffectNotice, emitSourceEffectNotice, resolvingEffectDefId } from "./effectNotice"
export { fireSummonSequence, countSummonThisTurn, summonFreeFromHandIndex, summonFreeFromTegamotoIndex, summonFreeFromTrashIndex } from "./summon"
