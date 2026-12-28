// 破壊されたときの復活（「フィールドに残る」の確認）・【不死】・デッキ破棄からの無償召喚
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { restedByKind } from "../../../shared/rules/braveKind"
import { ownBurstDiscardBlocked } from "../../../shared/rules/constraints"
import { matchesOwnHeavyArmorColor } from "../../../shared/rules/armor"
import { canPayDrawOwnCost, payDrawOwnCost } from "./reviveDrawCost"
import { canPayCoresToLeaving, startCoresToLeavingForDestroy } from "./reviveCoreDistribute"
import { applyExhaustAnyCost, exhaustAnyCostCandidates } from "./reviveExhaustAny"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"
import { kourinOriginPayable } from "../../../shared/rules/kourinOrigin"
import { inDateRange } from "../../../shared/rules/dateRange"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { takeFromTrash } from "./zones/trash"
import { coreRemovalAllowed } from "./coreGate"
import { removeCores } from "./coreRemoval"
import { entryActive } from "../../../shared/rules/effectStop"
import { coreGainBlocked, takeCoreGainAllowance } from "./coreGainCap"
import { availableReplacedLifeCores, finishReplacedLifeLoss, hasVoidCoreFromLife, takeReplacedVoidCores } from "./voidCoreReplace"
import { noteCoverage, noteGrantedFrom } from "../../../shared/coverage"
import { unknownCondition } from "../../../shared/unknownCondition"
import { trashCardCostAs, zoneCardCostAs } from "../../../shared/cost"
import { coreZoneChoiceId } from "../../../shared/rules/activation"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { summonDenial } from "./summonGate"
import { braveCombineCandidates } from "../../../shared/summon"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "./lifeGate"
import { fireLifeLostTriggers } from "./lifeReducedTriggers"
import { needsLifeSoulChoice, takeLifeCores } from "./lifeCores"
import type { LifeCoreDest } from "./lifeCores"
import type { CardInstance, CardType, FamilyFilter, PendingChoice, DestroyContext, EffectDef, GameState, Phase, PlayerId, ResolvedTargetFilter } from "../type"
import type { SourceCoreKeep } from "../../../shared/rules/coreGate"
import { millAllowed, noteMilled } from "./zones/mill"
import { trashUnderCards } from "./zones/underCards"
import { applyMoveKourinOrigin, doKourinByMode, moveKourinOriginsTo, returnCardsToDeckWithOrder, takeKourinOrigins } from "./keywords/kourin"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"
import { currentLevel, draw, findInstanceAnywhere, getCard, log, instMinLevelCores, summonMinCores, opponentOf, suspend, findBattler } from "./GameState"

// removal.ts・triggers.ts・EffectModules.ts とは相互 import（CommonJS の循環 require で安全。removal.ts 冒頭の注記）
import { revertDestroyGroupUsage } from "./triggers"
import { fireFieldEventTriggers, notifyHandGained, queueHandReduced } from "./fieldEventTriggers"
import { checkNexusDeplete, destroySpirit, destroyNexus, tryFreeSummonOnHandDiscard } from "./removal"
import { returnSpiritToHand } from "./bounce"
import { destroyDenial } from "./destroyGate"
import { returnWaitingSpiritToHand } from "./actions/bounce"
import { cardNameContains, fieldCandidates, matchesTarget } from "../../../shared/rules/targetFilter"
import { detachBravesOnLeave, detachBravesOnLeaveFree, returnCombinedBraveToHand } from "./brave"
import { leftByOpponent } from "./leaveCause"
import { unpayableLine } from "./actions/pay"
import { canDiscardBurstOf, discardBurstOf, ownHandDiscardModFor } from "./actions/drawDiscard"
import { tryBurstReturnOnSelfDiscard } from "./keywords/burst"
import { matchesPick } from "./actions/revealAction"
import { removeFromField } from "./leaveField"
import { moveSoulCore, normalCoresOn, normalReserveOf, soulCoreInReserve, soulCoreLeavesField } from "./soulCore"
import { soulCoreToTrashBlocked } from "../../../shared/rules/constraints"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"
import { onDeckInsertAt, onDeckRemoveTop } from "./zones/deckFaceUp"
import { handGainDenial } from "./handGate"
import { returnOpponentCostCandidates } from "./reviveReturnOpponent"
import { bounceRedirectToDeckBottom } from "./bounceGate"
import { ownFieldSymbolColors } from "../../../shared/cost"
import { cardHasColor, cardHasFamily, cardIsType, canDiscardHand, handImmuneFor, hostsOf, effectActiveAtLevel, effectiveBp, effectSources, hasArmorAgainst, spiritHasKeyword, isVirtualSource, matchesFamilyFilter, ownFieldOnlyColor, activeConstraintsWithSource, battlers, instColors, isMagicCard, effectSourceTypeMatches, boardResistanceAgainst, timedPlayerRules } from "../../../shared/rules"
import { canExhaustNexus, exhaustSpirit, summonFreeFromHandIndex, countEffectCounter } from "./EffectModules"
import { unpayableReason } from "./actions/pay"
import { applyHandDiscardMany, canPayDiscardUnderOne, canPayHandDiscardMany, canPayOpponentLifeOneToVoid, canPayTrashNonSoulOneToLife, canPayVoidOneToLife, canPayVoidOneToSelf, markReviveLimitUsed, payDiscardUnderOne, payOpponentLifeOneToVoid, payTrashNonSoulOneToLife, payVoidOneToLife, payVoidOneToSelf, placeVoidCoresOnRevived, reviveLimitBlocked, runReviveThen, startRevivePayAction, startReviveSummonSpiritFromHand, summonSpiritFromHandCandidates } from "./reviveCostHelpers"

// 「破壊される代わりに復活**できる**」の確認を保留リストへ積む。
// 破壊はこの時点では行わない（対象は場に残ったまま）。承認・拒否は handleAction の末尾で確認したあと、
// applyReviveConfirm / declineReviveConfirm が決着させる
type Revived = Extract<EffectDef, { kind: "reviveOnDestroy" }>["revived"]

function queueReviveConfirm(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effectId: string,
    sourceInstanceId: string,
    context?: DestroyContext,
): void {
    ;(state.pendingReviveConfirms ??= []).push({
        pid: ownerPid,
        instanceId: inst.instanceId,
        effectId,
        sourceInstanceId,
        ...(context ? { context } : {}),
    })
    log(
        state,
        `${state.players[ownerPid].name}の${getCard(inst.cardId).name}は、破壊される代わりに復活するか確認を待っている。`,
    )
}

// 確認の文と、画面が効果文を出すカード。残す効果を持つカードを頭に置く（残される側の名前と効果文を出していて、
// 何の効果か分からなかった。2026-12-27 ユーザー指摘）
export function reviveConfirmSource(inst: CardInstance, source: CardInstance, vanished: boolean): { prompt: string; sourceCardId: string } {
    const target = inst.instanceId === source.instanceId ? "" : `${getCard(inst.cardId).name}を、`
    return {
        prompt: `${getCard(source.cardId).name}：${target}${vanished ? "ボイドからコア1個を置いて、消滅せず疲労状態でフィールドに残しますか？" : "破壊される代わりに復活させますか？"}`,
        sourceCardId: source.cardId,
    }
}

// 「破壊される代わりに復活**できる**」の確認を**その場で**出す（保留リストに積まない）。
// 破壊はこの時点では行わない（対象は場に残ったまま）。答えが返ったら
// applyReviveConfirm / declineReviveConfirm が決着させる。docs/design/RESUME_STACK.md §7
function suspendReviveConfirm(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effectId: string,
    source: CardInstance,
    context?: DestroyContext,
): void {
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        ...reviveConfirmSource(inst, source, context?.vanishedByOpponent === true),
        candidates: [],
        options: ["復活させる"],
        optional: true,
        confirm: true,
        reviveConfirm: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId,
            sourceInstanceId: source.instanceId,
            ...(context ? { context } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
}

// 「フィールドに残る」のコストの「使う1体／1つ／1枚」を持ち主に選ばせる選択待ち。
// 復活の確認に「復活させる」と答えたあと（applyReviveConfirm の中）で立つ。
// 答えは applyReviveCostPick が受け、コストを払って復活を確定させる
function suspendReviveCostPick(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
    instanceIds: string[] | undefined,
    cardIndices: number[] | undefined,
    prompt: string,
    cardZone: "hand" | "trash" = "hand",
    pickedCardIndices?: number[],
): "pending" {
    suspend(state, {
        pid: ownerPid,
        kind: instanceIds !== undefined ? "target" : "card",
        prompt,
        candidates: instanceIds ?? [],
        ...(cardIndices !== undefined ? { cardZone, cardOwner: ownerPid, cardIndices } : {}),
        // pickMany の効果は、1体だけのときも破棄の選択を複数体のときと同じトグル＋確定にそろえる
        ...(cardIndices !== undefined && effect.pickMany
            ? { selectedCardIndices: [], counter: { label: "破棄する", current: 0, max: 1 }, skipLabel: "これで破棄する", optional: true }
            : { optional: false }),
        reviveCostPick: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId: effect.id,
            sourceInstanceId: source?.instanceId ?? inst.instanceId,
            ...(context ? { context } : {}),
            ...(pickedCardIndices ? { pickedCardIndices } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
    return "pending"
}

// ライフからコアを外すコストの[ソウルコア]選択待ち（reviveCostPick.costOptions を再利用）。
// 選ぶのはライフの持ち主（chooserPid。呪滅撃は相手）で、reviveCostPick.pid は復活主体（ownerPid）のまま運ぶ
function suspendReviveLifeSoulChoice(
    state: GameState,
    ownerPid: PlayerId,
    chooserPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
    dest: LifeCoreDest,
): "pending" {
    const costOptions = dest === "redirectedVoid"
        ? [{ label: "[ソウルコア]は残す（通常コアをボイドへ）", soulFromLife: false }, { label: "[ソウルコア]を含める（リザーブへ）", soulFromLife: true }]
        : dest === "redirectedVoidOrTrash"
          ? [{ label: "[ソウルコア]は残す（通常コアをボイドへ）", soulFromLife: false }, { label: "[ソウルコア]を含める（トラッシュへ）", soulFromLife: true }]
          : [{ label: "[ソウルコア]は残す", soulFromLife: false }, { label: "[ソウルコア]を含める", soulFromLife: true }]
    suspend(state, {
        pid: chooserPid,
        kind: "option",
        prompt: `${getCard((source ?? inst).cardId).name}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
        candidates: [],
        options: costOptions.map((o) => o.label),
        optional: false,
        reviveCostPick: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId: effect.id,
            sourceInstanceId: source?.instanceId ?? inst.instanceId,
            ...(context ? { context } : {}),
            costOptions,
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
    return "pending"
}

// alsoFromTegamoto のコストで、破棄元（手札／手元のマジック名）を選ばせる。手元は同名を1つにまとめる
function suspendReviveCostOption(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    source: CardInstance | undefined,
    context: DestroyContext | undefined,
    hasHand: boolean,
    tegamotoCardIds: string[],
): "pending" {
    const costOptions = [
        ...(hasHand ? [{ label: "手札から1枚を破棄" }] : []),
        ...tegamotoCardIds.map((cardId) => ({ label: `手元の《${getCard(cardId).name}》を破棄`, cardId })),
    ]
    suspend(state, {
        pid: ownerPid,
        kind: "option",
        prompt: `${getCard((source ?? inst).cardId).name}：破棄するカードを選んでください`,
        candidates: [],
        options: costOptions.map((o) => o.label),
        optionCards: costOptions.map((o) => ("cardId" in o ? { cardId: o.cardId, zone: "tegamoto" as const } : null)),
        optional: false,
        reviveCostPick: {
            pid: ownerPid,
            instanceId: inst.instanceId,
            effectId: effect.id,
            sourceInstanceId: source?.instanceId ?? inst.instanceId,
            ...(context ? { context } : {}),
            costOptions,
        },
        action: { type: "noop" },
        selfInstanceId: inst.instanceId,
    })
    return "pending"
}

// この個体を今このコンテキストで破壊しようとしたとき、
// 「破壊される代わりに復活させますか？」の確認が出るか（**副作用なし**）。
// 同時破壊で解決順をターンプレイヤーに聞くかどうかの判定にだけ使う
export function wouldAskReviveConfirm(
    state: GameState,
    ownerPid: PlayerId,
    instanceId: string,
    context?: DestroyContext,
): boolean {
    const inst = findBattler(state.players[ownerPid], instanceId)
    if (!inst) return false
    return tryReviveOnDestroy(state, ownerPid, inst, context, undefined, true, "confirm")
}

// この破壊で成立しうる「フィールドに残る／戻る」のエントリを集める。
// 同時破壊グループが有効な間、他の発生源（sourceInstanceId 付き＝scope:"ownAll"）の枠は同時破壊につき1回なので、
// 鍵（groupOnce）を付けて返す。消費は列で解決する時点。自身の reviveOnDestroy（scope:"self"）は対象外
// （公式Q&A Q22359）。断った場合は declineReviveConfirm が戻す
// 破壊で誘発した効果を1列に並べるとき、列の項目として出すために使う（docs/design/TIMING_CHART.md）
export function collectReviveEntries(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    context?: DestroyContext,
): { effectId: string; sourceName: string; groupOnce?: string; pickMany?: true; sourceInstanceId?: string; sourceCardId?: string; sourcePid?: PlayerId }[] {
    const found: { effectId: string; sourceName: string; sourceInstanceId?: string; sourceCardId?: string; sourcePid?: PlayerId; perDestroyed?: true; pickMany?: true }[] = []
    tryReviveOnDestroy(state, ownerPid, inst, context, undefined, undefined, undefined, found)
    const result: { effectId: string; sourceName: string; groupOnce?: string; pickMany?: true; sourceInstanceId?: string; sourceCardId?: string; sourcePid?: PlayerId }[] = []
    for (const entry of found) {
        if (context?.suppressOwnEffects && entry.sourceInstanceId === undefined) continue
        const once = state.destroyGroup && entry.sourceInstanceId !== undefined && entry.perDestroyed !== true
        result.push({
            effectId: entry.effectId,
            sourceName: entry.sourceName,
            ...(once ? { groupOnce: `${entry.sourceInstanceId}:${entry.effectId}` } : {}),
            ...(entry.pickMany ? { pickMany: true as const } : {}),
            ...(entry.sourceInstanceId !== undefined ? { sourceInstanceId: entry.sourceInstanceId } : {}),
            ...(entry.sourceCardId !== undefined ? { sourceCardId: entry.sourceCardId } : {}),
            ...(entry.sourcePid !== undefined ? { sourcePid: entry.sourcePid } : {}),
        })
    }
    return result
}

// 集めておいた「フィールドに残る／戻る」エントリを1つだけ適用する（列から選ばれたときに呼ぶ）。
// optional（「〜できる」）またはコストありなら持ち主に確認を出す（払えなくても出す。COST_MODEL.md §10）。断れば破壊はそのまま進み、
// 列に残っている項目も解決される（破壊待機が解除されないため）
export function applyReviveEntry(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    effectId: string,
    context?: DestroyContext,
    source?: { instanceId?: string; cardId?: string; pid?: PlayerId },
): boolean {
    return tryReviveOnDestroy(
        state,
        ownerPid,
        inst,
        context,
        {
            effectId,
            ...(source?.instanceId !== undefined ? { sourceInstanceId: source.instanceId } : {}),
            ...(source?.cardId !== undefined ? { sourceCardId: source.cardId } : {}),
            ...(source?.pid !== undefined ? { sourcePid: source.pid } : {}),
        },
        true,
    )
}

// ── 【不死】（BS09）──────────────────────────────────────────────────────
// トラッシュにある【不死】持ちのスピリットカードは、指定コストの自分のスピリットが破壊されたとき、
// **通常のコストを支払って**召喚できる（『お互いのアタックステップ』限定）。
// ⚠️ 同じ破壊に対する「フィールドに残る」と**同時発揮**で、ターンプレイヤーが決める解決順が
//    結果を変える（残るを先に解決すると破壊されなかったことになり、【不死】は発動できない）。
// docs/design/BS09_PLAN.md §3 ／ docs/design/TIMING_CHART.md §0-3

// この破壊で【不死】の確認が出るトラッシュのカード位置を列挙する（**副作用なし**）。
// 召喚コスト＋維持コアをリザーブから払えないものは、確認自体を出さないので除く
// 破壊された個体が【不死】の引き金として持つコストの一覧。
// 本来のコストに加えて「破壊されたとき、このコストとしても扱う」ぶんを足す（BS11-064 闇の聖剣Lv1）
export function destroyedCostsOf(inst: CardInstance): number[] {
    if ((inst.alsoCostsWhenDestroyed ?? []).length > 0) noteGrantedFrom(inst, "alsoCostGrant")
    return [getCard(inst.cardId).cost, ...(inst.alsoCostsWhenDestroyed ?? [])]
}

// 破壊された個体が【不死：系統】の引き金として持つ系統の一覧（静的な系統。BS13-014 闇騎士アグラヴェイン）
export function destroyedFamiliesOf(inst: CardInstance): string[] {
    return getCard(inst.cardId).family
}

export { applyFushiSummon, fushiCandidates, fushiSummonOrConfirm } from "./keywords/fushi"

// 保留していた復活の確認で「復活させる」が選ばれたときの後処理。
// ここで初めてコストを支払い、復活先（場に残る／手札へ戻る）を適用する。
// コストを払えなければ復活は成立せず、そのまま破壊する
export function applyReviveConfirm(
    state: GameState,
    entry: NonNullable<PendingChoice["reviveConfirm"]>,
): void {
    const player = state.players[entry.pid]
    const inst = findBattler(player, entry.instanceId)
    if (!inst) return // 確認を出したあとに場から居なくなっていたら何もしない
    // 保留したときと同じ判定経路を、対象のエントリだけに絞って**確定モード**で通す
    // （forced 指定時は optional の保留分岐に入らない）。コストが払えない等で成立しなければ破壊する
    if (!tryReviveOnDestroy(state, entry.pid, inst, entry.context, { effectId: entry.effectId, skipConfirm: true, ...(entry.sourceInstanceId !== undefined ? { sourceInstanceId: entry.sourceInstanceId } : {}) })) {
        log(state, `${getCard(inst.cardId).name}：条件を満たさないため発動しなかった。`)
        declineReviveConfirm(state, entry)
        return
    }
    // 復活が成立した＝破壊されていない（場に残る／手札へ戻るのどちらでも）
    state.lastReviveDestroyed = false
}

// 「フィールドに残る」のコストの選択（reviveCostPick）に答えたときの後処理。
// 選んだ対象でコストを払って復活を確定させる。選んだ候補がもう使えなくなっていたら不発＝破壊する
export function applyReviveCostPick(
    state: GameState,
    entry: NonNullable<PendingChoice["reviveCostPick"]>,
    instanceId?: string,
    cardIndex?: number,
    source?: { fromHand?: true; tegamotoCardId?: string; soulFromLife?: boolean; kourinOriginKey?: string },
): void {
    const player = state.players[entry.pid]
    const inst = findBattler(player, entry.instanceId)
    if (!inst) return // 選択を出したあとに場から居なくなっていたら何もしない
    if (
        !tryReviveOnDestroy(state, entry.pid, inst, entry.context, { effectId: entry.effectId, skipConfirm: true }, undefined, undefined, undefined, {
            ...(instanceId !== undefined ? { instanceId } : {}),
            ...(cardIndex !== undefined ? { cardIndex } : {}),
            ...(entry.pickedCardIndices ? { pickedCardIndices: entry.pickedCardIndices } : {}),
            ...source,
        })
    ) {
        log(state, `${getCard(inst.cardId).name}：条件を満たさないため発動しなかった。`)
        declineReviveConfirm(state, entry)
        return
    }
    state.lastReviveDestroyed = false
}

// 保留していた復活の確認で「復活させない」が選ばれたときの後処理。見送っていた破壊をここで行う
export function declineReviveConfirm(
    state: GameState,
    entry: NonNullable<PendingChoice["reviveConfirm"]>,
): void {
    const player = state.players[entry.pid]
    const inst = findBattler(player, entry.instanceId)
    if (!inst) return
    log(state, `${player.name}の${getCard(inst.cardId).name}は復活しなかった。`)
    // 同時破壊グループの仮消費を戻す（このsourceInstanceIdはscope:"self"のときは元々マークしていないので
    // 何もしない。次に破壊される1体でまたこの発生源の枠を提示できるようにする。fix/destroyed-trigger-once）
    revertDestroyGroupUsage(state, entry.sourceInstanceId, entry.effectId)
    // 待機の列の中で断った（破壊待機・消滅待機 F4）：待機のまま、列の続き（他の「残る」・破壊時など）と
    // 確定へ進む。破壊をやり直すと誘発の列が組み直され、既に断った『破壊時』確認が再表示される（#1524）。
    // 確定は列の後ろの destroyCommit／destroyBatch／derivedSettle が受け持つので、ここでは何もしない。
    // 消滅待機は消滅のまま進み、破壊に変えない
    if (isTrashWaiting(inst)) {
        state.lastReviveDestroyed = true
        return
    }
    // 待機に入る前に保留されていた確認（pendingReviveConfirms）を断った場合だけ、見送っていた破壊をここで行う。
    // 破壊バッチが中断から再開したときに「破壊できた数」へ算入できるよう結果を残す
    state.lastReviveDestroyed = destroySpirit(
        state,
        entry.pid,
        entry.instanceId,
        "destroy",
        entry.context,
        { skipRevive: true },
    )
}

// 「残る」の後始末。reviveOnDestroy の revived:{rested} と action "remainOnFieldSelf"（破壊時効果の中で
// 自分の破壊を取り消す。BS20-X02）が共有する。破壊待機でなければ呼ばない（呼び出し側で見る）
export function stayOnFieldRevived(state: GameState, ownerPid: PlayerId, inst: CardInstance, rested: boolean): void {
    // 復活が成立した＝**破壊待機状態が解除された**（TIMING_CHART.md §1.5）。
    // 印を消さないと、以後この個体は「疲労も回復もできず、破壊もされない」ままになる
    delete inst.waiting
    // 異魔神ブレイヴは疲労できないため回復状態で残る（Q583）
    inst.isRested = restedByKind(inst.cardId, rested)
    // 支払いでコアが維持コアを下回った場合は、待機解除の直後に消滅する
    // （cause:"deplete" は復活判定に入らないので再帰しない。BS09-063花の宮殿＝コア1個の個体）
    if (inst.cores < instMinLevelCores(inst)) {
        destroySpirit(state, ownerPid, inst.instanceId, "deplete")
    }
}

// reviveOnDestroy.cost.summonBraveFromHand / summonSpiritFromHand で召喚が完了した直後に、
// 破壊待機・戻し待機中の対象をフィールドに残す（F6・BS39-RV002／F45-17・BS45-X04）
export function finishReviveAfterSummon(
    state: GameState,
    ownerPid: PlayerId,
    action: { targetInstanceId: string; sourceInstanceId: string; effectId: string; rested: boolean; sourceName: string; mode?: "destroy" | "bounce" },
): void {
    const player = state.players[ownerPid]
    const inst = findBattler(player, action.targetInstanceId) ?? nexusInstances(player).find((n) => n.instanceId === action.targetInstanceId)
    const isBounce = action.mode === "bounce"
    if (!inst || (isBounce ? inst.waiting?.kind !== "return" : !isTrashWaiting(inst))) return
    const source = findInstanceAnywhere(state, action.sourceInstanceId)
    const effect = source
        ? getCard(source.cardId).effects.find((e): e is Extract<EffectDef, { kind: "reviveOnDestroy" }> => e.kind === "reviveOnDestroy" && e.id === action.effectId)
        : undefined
    if (effect && source) markReviveLimitUsed(state, ownerPid, effect, source)
    if (effect) noteCoverage(effect, "reviveOnDestroy")
    if (effect && "toHand" in effect.revived) {
        delete inst.waiting
        const redirect = bounceRedirectToDeckBottom(state, ownerPid, inst)
        removeFromField(state, ownerPid, inst)
        trashUnderCards(state, ownerPid, inst)
        const kourinOrigins = takeKourinOrigins(inst)
        soulCoreLeavesField(player, inst)
        player.reserve += inst.cores
        if (redirect) {
            returnCardsToDeckWithOrder(state, ownerPid, ownerPid, [inst.cardId, ...kourinOrigins], false)
        } else {
            player.hand.push(inst.cardId, ...kourinOrigins)
            notifyHandGained(state, ownerPid, 1)
        }
        detachBravesOnLeave(state, ownerPid, inst, false, "hand")
        log(state, `${player.name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で${redirect ? "デッキの一番下に戻った" : "手札に戻った"}。`)
    } else if (isBounce) {
        delete inst.waiting
        if (effect && "rested" in effect.revived) inst.isRested = action.rested
        const stayed = effect && "rested" in effect.revived ? `${action.rested ? "疲労" : "回復"}状態でフィールドに残った` : "フィールドに残った"
        log(state, `${player.name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で手札/デッキに戻る代わりに${stayed}。`)
    } else {
        stayOnFieldRevived(state, ownerPid, inst, action.rested)
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}は、${action.sourceName}の効果で破壊される代わりに${action.rested ? "疲労" : "回復"}状態で自分のフィールドに戻った。`,
        )
    }
    runReviveThen(state, ownerPid, inst, effect, action.sourceInstanceId)
}

// pickMany の発生源が、この個体を戻す候補にできるか（revivePickMany.ts が使う。判定は破壊時の走査と同じ）
export function canPayOpponentMillCount(state: GameState, ownerPid: PlayerId, n: number, sourceType?: CardType): boolean {
    const oppPid = opponentOf(ownerPid)
    return state.players[oppPid].deck.length >= n && millAllowed(state, { pid: oppPid, count: n, actorPid: ownerPid, sourceType }) >= n
}

export function payOpponentMillCount(state: GameState, ownerPid: PlayerId, n: number, sourceType?: CardType): boolean {
    if (!canPayOpponentMillCount(state, ownerPid, n, sourceType)) return false
    const oppPid = opponentOf(ownerPid)
    const oppPlayer = state.players[oppPid]
    const milledIds = oppPlayer.deck.splice(0, n)
    onDeckRemoveTop(oppPlayer, milledIds.length)
    oppPlayer.trashCards.push(...milledIds)
    noteMilled(state, oppPid, milledIds, ownerPid, sourceType)
    log(state, `${oppPlayer.name}のデッキを上から${n}枚破棄した。`)
    return true
}

export function collectPickManyEntries(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    context?: DestroyContext,
): { effectId: string; sourceInstanceId: string }[] {
    const found: { effectId: string; sourceName: string; sourceInstanceId?: string; pickMany?: true }[] = []
    tryReviveOnDestroy(state, ownerPid, inst, context, undefined, undefined, undefined, found)
    // 自分の強制の「残る」（確認もコストも無い scope:"self"）が先に効く体は、選ばせると捨てた手札が無駄になるので候補にしない
    const ownEffects = getCard(inst.cardId).effects
    const staysByItself = found.some((e) => {
        if (e.sourceInstanceId !== undefined) return false
        const own = ownEffects.find((x) => x.id === e.effectId)
        return own?.kind === "reviveOnDestroy" && own.scope === "self" && !own.optional && own.cost === undefined && !(own.thenOnlyOnVanishByOpponent === true && context?.vanishedByOpponent === true)
    })
    if (staysByItself) return []
    return found.flatMap((e) => (e.pickMany && e.sourceInstanceId !== undefined ? [{ effectId: e.effectId, sourceInstanceId: e.sourceInstanceId }] : []))
}

// reviveOnDestroy の判定と実行。復活できたら true を返す（呼び出し側 destroySpirit はそのまま return する）。
// 優先順位: instのカード自身が持つ scope:"self" の効果 → 持ち主フィールドの scope:"ownAll" の効果（先に見つかった方）。
function tryReviveOnDestroy(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    context?: DestroyContext,
    // 指定時は「このエントリだけを、確認済みとして確定させる」モード。
    // optional の保留分岐に入らず、他のエントリも見ない（applyReviveConfirm から渡る）
    // skipConfirm 指定時は optional の確認をスキップして即適用する（applyReviveConfirm＝
    // 既に持ち主が「はい」と答えたあとの経路。指定しなければ optional は従来どおり確認を出す）
    forced?: { effectId: string; skipConfirm?: true; sourceInstanceId?: string; sourceCardId?: string; sourcePid?: PlayerId },
    // true なら「破壊される代わりに復活できる」の確認を**その場で**出す（保留リストに積まない）。
    // ①の破壊（destroySpirits のバッチ経由）だけが立てる。②は渡さず保留へ（destroySpirit の注記）
    allowSuspend?: boolean,
    // **判定だけ**して結果を返す下見モード（確認も復活も実行しない）。
    //   "confirm" ＝「復活しますか？」の確認が出るか（＝任意の復活があるか）
    //   "any"     ＝任意・強制を問わず、そもそも復活が成立しうるか（【不死】との解決順の判定に使う）
    // ⚠️ "any" はコストが払えるかまでは見ない近似（副作用なしで確かめられないため）
    probe?: "confirm" | "any",
    // 指定時は**適用せず、条件を満たすエントリを集めるだけ**（破壊で誘発した効果を1列に並べるとき、
    // 「フィールドに残る／戻る」を列の項目として出すために使う。docs/design/TIMING_CHART.md）。
    // sourceInstanceId／perDestroyed は scope:"ownAll"（他の発生源）のときだけ載る
    // （collectReviveEntries が同時破壊グループの重複判定に使う。scope:"self" は対象外＝常に載らない）
    collect?: { effectId: string; sourceName: string; sourceInstanceId?: string; sourceCardId?: string; sourcePid?: PlayerId; perDestroyed?: true; pickMany?: true }[],
    // reviveCostPick の選択で持ち主が選んだ対象（スピリット/ネクサスのinstanceId、手札のcardIndex）。
    // 指定時は applyCost がその候補を使う（候補外・既に使えなければ不発）
    chosen?: { instanceId?: string; cardIndex?: number; pickedCardIndices?: number[]; fromHand?: true; tegamotoCardId?: string; soulFromLife?: boolean; kourinOriginKey?: string },
): boolean {
    const player = state.players[ownerPid]
    // 消滅待機は直前のLvで解決する（PENDING_STATE §1。コアが0個だと currentLevel が最低Lvに落ちる）
    const level = inst.waiting?.kind === "vanish" && inst.waiting.levelAtVanish !== undefined ? inst.waiting.levelAtVanish : currentLevel(inst).level
    // F4（BSC15-007-2）：onVanishByOpponent は相手の効果による消滅のときだけ、
    // F17（BS39-037-2）：alsoOnVanishByOpponent は破壊と相手の効果による消滅の両方、
    // 通常の「残る」は破壊のときだけ。両方持つカード（BSC15-007）で二重に発火しないための門
    const vanishGate = (effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>): boolean =>
        effect.onVanishByOpponent === true
            ? context?.vanishedByOpponent === true
            : effect.alsoOnVanishByOpponent === true || effect.thenOnlyOnVanishByOpponent === true
              ? context?.vanishedByOpponent === true || inst.waiting?.kind !== "vanish"
              : context?.vanishedByOpponent !== true && inst.waiting?.kind !== "vanish"

    const matchesWhen = (when: {
        byEffect?: boolean
        byOpponentEffect?: boolean
        byOpponent?: boolean
        byBattleVsArmorColor?: boolean
        byBattleVsHeavyArmorColor?: boolean
        byBattle?: boolean
        byBattleKillerLevel?: number
        byBattleKillerMaxBp?: number
        byBattleKillerMinBp?: number
        byBattleKillerKinds?: ("spirit" | "ultimate")[]
        opponentEffectSourceTypes?: CardType[]
        killerFilter?: ResolvedTargetFilter
        refreshedAtDestroy?: boolean
    }): boolean => {
        if (when.refreshedAtDestroy && inst.isRested) return false
        if (when.byEffect) {
            // バトル／一騎打のBP比べによる破壊は「効果」ではない（C-5・BSC32-017：自分・相手を問わず効果での破壊のみ）
            if (context?.battle !== undefined || context?.bpCompare === true) return false
            if (context?.sourcePid === undefined) return false
        }
        if (when.byOpponentEffect) {
            // バトル／一騎打のBP比べによる破壊は「効果」ではない（BS19-X05・Q972。効果による破壊だけに効く）
            if (context?.battle !== undefined || context?.bpCompare === true) return false
            if (context?.vanishedByOpponent !== true && (context?.sourcePid === undefined || context.sourcePid === ownerPid)) return false
            if (when.opponentEffectSourceTypes && !effectSourceTypeMatches(when.opponentEffectSourceTypes, context.sourceType, context.extraSourceTypes)) return false
        }
        // 「相手によって破壊されたとき」＝相手の効果 **または** バトルのBP比較（BS12-X05）。
        // 自分の効果で自分を破壊した場合は含まない。alsoOnVanishByOpponent の相手による消滅も含む（F17）
        if (when.byOpponent && !leftByOpponent(ownerPid, context)) return false
        if (when.byBattleVsArmorColor) {
            const attackerColors = context?.battle?.attackerColors
            if (attackerColors === undefined || !hasArmorAgainst(state, inst, attackerColors)) return false
        }
        // 器AI：byBattleVsArmorColorの【重装甲】版（BS13-067光導く巨塔）
        if (when.byBattleVsHeavyArmorColor) {
            if (!matchesOwnHeavyArmorColor(state, inst, context?.battle?.attackerColors)) return false
        }
        if (when.byBattle && context?.battle === undefined) return false
        if (
            when.byBattleKillerLevel !== undefined &&
            context?.battle?.attackerLevel !== when.byBattleKillerLevel
        ) {
            return false
        }
        // BS08勝者のグリーンフィールドLv2：破壊した側（勝者）の実効BPがこれ以下のときのみ復活する
        if (
            when.byBattleKillerMaxBp !== undefined &&
            (context?.battle?.attackerBp === undefined || context.battle.attackerBp > when.byBattleKillerMaxBp)
        ) {
            return false
        }
        if (when.byBattleKillerKinds !== undefined) {
            if (context?.battle === undefined) return false
            if (!when.byBattleKillerKinds.includes(context.battle.byUltimate ? "ultimate" : "spirit")) return false
        }
        if (
            when.byBattleKillerMinBp !== undefined &&
            (context?.battle?.attackerBp === undefined || context.battle.attackerBp < when.byBattleKillerMinBp)
        ) {
            return false
        }
        // 破壊した個体そのものの絞り込み（F14）。バトル＝バトルの相手（勝敗・相打ちとも battleOpponent が運ぶ）、
        // 効果＝発生源の個体。マジック・ネクサスの効果による破壊は発生源の個体が無いので当たらない。
        // 合体しているかは、この判定の時点（破壊の解決時点）の姿で見る
        if (when.killerFilter !== undefined) {
            const killerPid = context?.battleOpponent?.pid ?? context?.sourcePid
            const killerId = context?.battleOpponent?.instanceId ?? context?.sourceInstanceId
            const killer = killerId !== undefined ? findInstanceAnywhere(state, killerId) : undefined
            if (killerPid === undefined || killerPid === ownerPid || killer === undefined) return false
            if (!matchesTarget(state, ownerPid, killer, when.killerFilter)) return false
        }
        return true
    }

    const matchesPhaseTurn = (phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" }): boolean => {
        if (!phaseTurn) return true
        // phase 省略＝ステップ不問（turn 条件だけ見る）
        if (phaseTurn.phase !== undefined && state.phase !== phaseTurn.phase) return false
        if (phaseTurn.turn === "own" && ownerPid !== state.turnPlayer) return false
        if (phaseTurn.turn === "opponent" && ownerPid === state.turnPlayer) return false
        return true
    }

    // 復活のコストは効果の一部なので、発生源（ネクサス、無ければ破壊されたスピリット自身）の種類で破棄の制限に聞く
    const costSourceType = (source?: CardInstance): CardType => getCard((source ?? inst).cardId).type
    // 復活コストで相手に作用する経路の耐性（装甲系統・効果耐性。#1629・#1641。入口でも判定する）
    const costResisted = (op: "exhaust" | "coreRemove" | "bounce", pid: PlayerId, target: CardInstance, source?: CardInstance): boolean =>
        boardResistanceAgainst(state, pid, target, {
            op, scope: "targeted", actorPid: ownerPid, sourceType: costSourceType(source),
            sourceColors: instColors(source ?? inst), sourceInstanceId: (source ?? inst).instanceId, sourceCardId: (source ?? inst).cardId,
        }) !== null

    // 相手のアルティメットのコア1個を取れる個体（BS26-009）
    const ultimateCoreCostCandidates = (oppPid: PlayerId, source?: CardInstance): CardInstance[] =>
        state.players[oppPid].field.ultimates.filter(
            (u) =>
                u.cores > 0 &&
                coreRemovalAllowed(state, { ownerPid: oppPid, target: u, amount: 1, cause: "cost", actorPid: ownerPid }) >= 1 &&
                // 装甲系統・効果耐性で取れない個体は候補に入れない（入口でも判定する。#1641）
                !costResisted("coreRemove", oppPid, u, source),
        )

    // 「相手の〜1体を疲労させることで」の候補（BS24-040）。待機中の個体は疲労できないので候補から除く
    const exhaustOpponentCostCandidates = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
        source?: CardInstance,
    ): CardInstance[] => {
        const filter = effect.cost?.exhaustOpponentOne
        if (filter === undefined) return []
        const opp = state.players[opponentOf(ownerPid)]
        // 装甲系統・効果耐性で疲労させられない個体は候補に入れない（#1629。入口でも判定する）
        return opp.field.spirits.filter(
            (s) =>
                !s.isRested &&
                !isTrashWaiting(s) &&
                matchesTarget(state, ownerPid, s, filter) &&
                !costResisted("exhaust", opponentOf(ownerPid), s, source),
        )
    }

    const returnOppCandidates = (effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>, source?: CardInstance): CardInstance[] =>
        returnOpponentCostCandidates(state, ownerPid, inst, effect, source, costSourceType(source), (oppPid, s) => costResisted("bounce", oppPid, s, source))

    // 「自分の〜1体を疲労させることで」の候補（exhaustOwnFamilyOne・exhaustOwnSameFamilyOne・exhaustOwnOne の共通化。
    // 破壊される個体自身は除く）
    const exhaustCostCandidates = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    ): CardInstance[] => {
        const own = effect.cost?.exhaustOwnOne
        const family =
            effect.cost?.exhaustOwnFamilyOne ??
            (effect.cost?.exhaustOwnSameFamilyOne ? getCard(inst.cardId).family : undefined)
        return player.field.spirits.filter(
            (s) =>
                s.instanceId !== inst.instanceId &&
                !s.isRested &&
                (family === undefined || matchesFamilyFilter(state, ownerPid, s, family)) &&
                (own === undefined || matchesTarget(state, ownerPid, s, own, inst.instanceId)),
        )
    }

    // 選択式コストの共通処理。候補が複数で対話モードなら選択待ちを立てる（"pending"）。
    // 非対話は auto の簡略化ヒューリスティックで選ぶ。選ばれた候補がもう使えなければ undefined＝不発
    const pickCostTarget = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
        source: CardInstance | undefined,
        candidates: CardInstance[],
        prompt: string,
        auto: (candidates: CardInstance[]) => CardInstance,
    ): CardInstance | "pending" | undefined => {
        if (chosen?.instanceId !== undefined) {
            return candidates.find((c) => c.instanceId === chosen!.instanceId)
        }
        if (candidates.length === 1) return candidates[0]
        if (state.interactiveTargets) {
            return suspendReviveCostPick(state, ownerPid, inst, effect, source, context, candidates.map((c) => c.instanceId), undefined, prompt)
        }
        return auto(candidates)
    }

    // cost.kourinStack で選んだ重ねるカード。重ねる手順自体は破壊待機を解いたあと
    // （applyRevived の後）に doKourinByMode で行うので、ここでは選んだ1枚を運ぶだけ
    let kourinStackCardId: string | undefined

    // cost.kourinStack で重ねられる手札の添字一覧。条件は無視できず（Q6415。BS42-025 は mode.condition:"ignore"）、
    // [ソウルコア]の扱いもその回の重ね方どおりに判定する（KOURIN.md §4）
    const kourinStackCandidates = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
    ): number[] => {
        const mode = effect.cost?.kourinStack
        if (!mode) return []
        return player.hand.flatMap((id, i) => {
            if (mode.pick && !matchesPick(id, mode.pick, zoneCardCostAs(state, ownerPid, getCard(id), "hand"), undefined, state, ownerPid)) {
                return []
            }
            return typeof kourinCheckCard(state, ownerPid, id, mode, inst.instanceId, { allowWaitingTarget: true }) === "string"
                ? []
                : [i]
        })
    }

    const applyCost = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
        source?: CardInstance,
    ): boolean | "pending" => {
        if (effect.cost?.drawOwn !== undefined) {
            return payDrawOwnCost(state, ownerPid, effect.cost.drawOwn, source ?? inst)
        }
        // 「このスピリットを手札に戻すことで」（BSC05-011 Lv3）。発生源が破壊待機中（同時破壊）なら待機中の経路で戻す
        if (effect.cost?.returnSelfToHand) {
            if (!source || !battlers(player).some((s) => s.instanceId === source.instanceId)) return false
            if (isTrashWaiting(source)) returnWaitingSpiritToHand(state, ownerPid, source, getCard(source.cardId).name)
            else returnSpiritToHand(state, ownerPid, source, getCard(source.cardId).name)
            return !battlers(player).some((s) => s.instanceId === source.instanceId)
        }
        // 「このブレイヴを手札に戻すことで」（BS30-063【合体時】）。発生源は合体中ブレイヴの走査から
        // 引数で渡るブレイヴ自身。ホスト（破壊される個体）と合体したままでなければ払えない
        if (effect.cost?.returnCombinedBraveToHand) {
            if (!source || !player.field.combinedBraves.some((b) => b.instanceId === source.instanceId)) return false
            if (!hostsOf(player, source).some((h) => h.instanceId === inst.instanceId)) return false
            returnCombinedBraveToHand(state, ownerPid, inst, source, false)
            return !player.field.combinedBraves.some((b) => b.instanceId === source.instanceId)
        }
        // 発生源自身を疲労させる（BS17-069）。COST_MODEL.mdのexhaustSelfと同じく既疲労なら不発。
        // 破壊待機中の個体は疲労できない（Q11988・BSC26-021）
        if (effect.cost?.exhaustSelf) {
            if (!source || source.isRested || isTrashWaiting(source)) return false
            source.isRested = true // 復活コスト（exhaustSelf）。入口を通さない（#1641 棚卸し）
            return true
        }
        // 発生源自身のコアを払う（BS11-066 発見されし世界樹Lv2＝このネクサス上のコア3個）
        if (effect.cost?.sourceCoresToTrash !== undefined) {
            const need = effect.cost.sourceCoresToTrash
            const sourcePayable = source && soulCoreToTrashBlocked(state, ownerPid) ? normalCoresOn(player, source) : source?.cores ?? 0
            if (!source || sourcePayable < need || coreRemovalAllowed(state, { ownerPid: ownerPid, target: source, amount: need, cause: "cost", actorPid: ownerPid }) < need) return false
            source.cores -= need
            player.trashCores += need
            checkNexusDeplete(state, ownerPid, source, ownerPid)
            return true
        }
        if (effect.cost?.keepOneCoreRestToTrash) {
            const blocked = soulCoreToTrashBlocked(state, ownerPid)
            const excess = blocked ? Math.max(0, normalCoresOn(player, inst) - (player.soulCore?.zone === "instance" && player.soulCore.instanceId === inst.instanceId ? 0 : 1)) : inst.cores - 1
            if (excess > 0 && coreRemovalAllowed(state, { ownerPid: ownerPid, target: inst, amount: excess, cause: "cost", actorPid: ownerPid }) < excess) return false
            if (excess > 0) {
                inst.cores -= excess
                player.trashCores += excess
            }
            return true
        }
        if (effect.cost?.oneCoreToVoid) {
            // コア1個の個体は支払うと維持コア割れになるため不発
            if (inst.cores <= 1 || coreRemovalAllowed(state, { ownerPid: ownerPid, target: inst, amount: 1, cause: "cost", actorPid: ownerPid }) < 1) return false
            inst.cores -= 1
            return true
        }
        if (effect.cost?.oneCoreToTrash) {
            // BS09-063花の宮殿：対象のコア1個を持ち主のトラッシュへ。**コア1個でも支払う**ので、
            // 支払った結果0個になった個体は待機解除の後に維持コア割れで消滅する（2026-08-14 ユーザー確認）
            const onePayable = soulCoreToTrashBlocked(state, ownerPid) ? normalCoresOn(player, inst) : inst.cores
            if (onePayable <= 0 || coreRemovalAllowed(state, { ownerPid: ownerPid, target: inst, amount: 1, cause: "cost", actorPid: ownerPid }) < 1) return false
            inst.cores -= 1
            player.trashCores += 1
            return true
        }
        if (effect.cost?.reserveCoresToTrash !== undefined) {
            // 持ち主のリザーブのコアN個を持ち主のトラッシュへ（F19・SD38-001）
            const need = effect.cost.reserveCoresToTrash
            if ((soulCoreToTrashBlocked(state, ownerPid) ? normalReserveOf(player) : player.reserve) < need) return false
            let rest = need
            if (!soulCoreToTrashBlocked(state, ownerPid) && soulCoreInReserve(player) && normalReserveOf(player) < need) {
                moveSoulCore(player, { zone: "trash" })
                rest -= 1
            }
            player.reserve -= rest
            player.trashCores += rest
            return true
        }
        if (effect.cost?.fieldOrReserveOneToTrash) {
            // リザーブか、自分のスピリット/ネクサス1つのコア1個を持ち主のトラッシュへ。どこから払うかは持ち主がクリックして選ぶ
            // （2026-11-11 ユーザー指示。候補が1つだけなら選ばせない＝2026-11-05 の他のコスト選択と同じ。非対話はリザーブ優先の自動）。
            // 破壊される本人のコアは0個にならないときだけ。0個にすると消滅の待機に変わり、この「破壊されたとき」が解決できなくなる
            // （PENDING_STATE.md の改訂文・2026-11-11 ユーザー確認）
            const removable = (i: CardInstance): boolean => coreRemovalAllowed(state, { ownerPid: ownerPid, target: i, amount: 1, cause: "cost", actorPid: ownerPid }) >= 1
            const reserveId = coreZoneChoiceId("reserve", ownerPid)
            const blocked = soulCoreToTrashBlocked(state, ownerPid)
            const fieldCands = [...player.field.spirits, ...player.field.nexuses].filter(
                (i) => (i.instanceId === inst.instanceId ? i.cores >= 2 : i.cores > 0) && (!blocked || normalCoresOn(player, i) > 0) && removable(i),
            )
            const candidates = [...((blocked ? normalReserveOf(player) : player.reserve) > 0 ? [reserveId] : []), ...fieldCands.map((i) => i.instanceId)]
            if (candidates.length === 0) return false
            let pick = chosen?.instanceId
            if (pick !== undefined && !candidates.includes(pick)) return false
            if (pick === undefined) {
                if (candidates.length === 1 || !state.interactiveTargets) pick = candidates[0]!
                else {
                    return suspendReviveCostPick(
                        state, ownerPid, inst, effect, source, context,
                        candidates, undefined,
                        `${getCard((source ?? inst).cardId).name}：トラッシュに置くコアを、リザーブか自分のスピリット/ネクサスから1個選んでください`,
                    )
                }
            }
            if (pick === reserveId) {
                player.reserve -= 1
            } else {
                const from = fieldCands.find((i) => i.instanceId === pick)!
                from.cores -= 1
                checkNexusDeplete(state, ownerPid, from, ownerPid)
            }
            player.trashCores += 1
            return true
        }
        if (effect.cost?.handDiscardOne) {
            // BS11-065 満天の牧草地：『お互いのメインステップ』手札を破棄できない（コストとしての破棄も止まる。COST_MODEL.md §1）。
            // 止まるのは手札の破棄だけで、alsoFromTegamoto の手元の破棄は手札の破棄ではないので止めない
            const cardType = effect.cost.handDiscardCardType
            const cardColor = effect.cost.handDiscardColor
            // ownHandDiscardMod（BS28-071-2）：発生源の色・種別で引く。1枚が0枚になるなら手札の候補を空にする（手元の経路は残る）
            const handModZero = ownHandDiscardModFor(state, ownerPid, instColors(source ?? inst), costSourceType(source)) >= 1
            const indices = handModZero || !canDiscardHand(state, ownerPid)
                ? []
                : player.hand
                      .map((id, i) => {
                          const c = getCard(id)
                          if (cardType !== undefined && !cardIsType(state, ownerPid, c, cardType)) return -1
                          if (cardColor !== undefined && !cardHasColor(c, cardColor, "hand")) return -1
                          return i
                      })
                      .filter((i) => i !== -1)
            const tegamotoMagics = effect.cost.alsoFromTegamoto ? [...new Set(player.tegamoto.filter((id) => isMagicCard(getCard(id), "tegamoto", state, ownerPid)))] : []
            const trashTegamoto = (cardId: string): void => {
                player.tegamoto.splice(player.tegamoto.lastIndexOf(cardId), 1)
                player.trashCards.push(cardId)
                log(state, `${player.name}は手元の${getCard(cardId).name}を破棄した。`)
                notifyCardsPutToTrashByEffect(state, ownerPid, [{ cardId, from: "tegamoto" }])
            }
            if (chosen?.tegamotoCardId !== undefined) {
                if (!tegamotoMagics.includes(chosen.tegamotoCardId)) return false
                trashTegamoto(chosen.tegamotoCardId)
                return true
            }
            if (tegamotoMagics.length > 0 && chosen?.cardIndex === undefined && !chosen?.fromHand) {
                if (indices.length === 0 && tegamotoMagics.length === 1) {
                    trashTegamoto(tegamotoMagics[0]!)
                    return true
                }
                if (!state.interactiveTargets) {
                    if (indices.length === 0) {
                        trashTegamoto(tegamotoMagics[tegamotoMagics.length - 1]!)
                        return true
                    }
                } else {
                    return suspendReviveCostOption(state, ownerPid, inst, effect, source, context, indices.length > 0, tegamotoMagics)
                }
            }
            if (indices.length === 0) return false
            // 破棄する1枚は持ち主が選ぶ（対話モードかつ候補2枚以上。2026-11-05 ユーザー確認）。
            // 候補1枚なら選ばせない。非対話は末尾（元の簡略化）
            const pickedIndex = chosen?.cardIndex !== undefined && indices.includes(chosen.cardIndex) ? chosen.cardIndex : undefined
            if (pickedIndex === undefined && chosen?.cardIndex !== undefined) return false
            const index = pickedIndex ?? (indices.length === 1 ? indices[0]! : -1)
            if (index === -1) {
                if (!state.interactiveTargets) {
                    const cardId = player.hand.splice(indices[indices.length - 1]!, 1)[0]!
                    player.trashCards.push(cardId)
                    queueHandReduced(state, ownerPid, 1)
                    notifyCardsPutToTrashByEffect(state, ownerPid, [{ cardId, from: "hand" }])
                    return true
                }
                return suspendReviveCostPick(
                    state, ownerPid, inst, effect, source, context,
                    undefined, indices,
                    `${getCard((source ?? inst).cardId).name}：破棄する手札1枚を選んでください`,
                )
            }
            const cardId = player.hand.splice(index, 1)[0]!
            player.trashCards.push(cardId)
            queueHandReduced(state, ownerPid, 1)
            notifyCardsPutToTrashByEffect(state, ownerPid, [{ cardId, from: "hand" }])
            return true
        }
        if (effect.cost?.handDiscardMany !== undefined) {
            const res = applyHandDiscardMany(state, ownerPid, effect.cost.handDiscardMany, inst, source, chosen)
            if (res.status === "pick") {
                const prompt = `${getCard((source ?? inst).cardId).name}：破棄する手札を選んでください（${res.nextPicked.length + 1}/${res.need}枚目）`
                return suspendReviveCostPick(state, ownerPid, inst, effect, source, context, undefined, res.remaining, prompt, "hand", res.nextPicked.length > 0 ? res.nextPicked : undefined)
            }
            return res.status === "done"
        }
        if (effect.cost?.millOneMatching) {
            // デッキを上から1枚破棄し、そのカードが指定の色・種別だったときだけ成立する（BS07冥勇士デスカラビア・P16-06）
            const spec = effect.cost.millOneMatching
            const deckPid = spec.deck === "own" ? ownerPid : opponentOf(ownerPid)
            const deckPlayer = state.players[deckPid]
            if (millAllowed(state, { pid: deckPid, count: 1, actorPid: ownerPid, sourceType: costSourceType(source) }) < 1) return false
            const cardId = deckPlayer.deck.shift()
            if (cardId === undefined) {
                log(state, `${deckPlayer.name}のデッキが尽きているため、破壊時の効果は成立しなかった。`)
                return false
            }
            onDeckRemoveTop(deckPlayer, 1)
            const milled = getCard(cardId)
            deckPlayer.trashCards.push(cardId)
            noteMilled(state, deckPid, [cardId], ownerPid, costSourceType(source))
            log(state, `${deckPlayer.name}のデッキを上から1枚（${milled.name}）破棄した。`)
            const ok = [spec.cardType].flat().some((t) => cardIsType(state, deckPid, milled, t, "trash")) && (spec.deck === "opponent" || milled.colors.includes(spec.color))
            if (!ok) log(state, `${milled.name}は条件を満たさなかった。`)
            // BS15共通器：thenHandIfNameIncludes（BS15-043ショーグンペンタン）。成立の可否と独立に、
            // カード名が一致すればトラッシュから手札へ移す（CONJUNCTION.md「さらに」）
            const handName = spec.deck === "own" ? spec.thenHandIfNameIncludes : undefined
            if (handName !== undefined && !handGainDenial(state, { pid: ownerPid, from: "trash", cause: "effect" }) && milled.name.includes(handName)) {
                const idx = player.trashCards.lastIndexOf(cardId)
                if (idx !== -1 && takeFromTrash(state, ownerPid, idx, { effectOf: ownerPid }) !== null) {
                    player.hand.push(cardId)
                    notifyHandGained(state, ownerPid, 1)
                    log(state, `${player.name}は${milled.name}を手札に加えた。`)
                }
            }
            return ok
        }
        if (effect.cost?.exhaustOwnFamilyOne || effect.cost?.exhaustOwnSameFamilyOne || effect.cost?.exhaustOwnOne) {
            // 疲労させる1体は持ち主が選ぶ（対話モードかつ候補2体以上。2026-11-05 ユーザー確認）。
            // 候補1体なら選ばせない。非対話は実効BP最小（元の簡略化）
            const candidates = exhaustCostCandidates(effect)
            if (candidates.length === 0) return false
            const picked = pickCostTarget(
                effect, source, candidates,
                `${getCard((source ?? inst).cardId).name}：疲労させる自分のスピリットを選んでください`,
                (cs) => cs.reduce((min, s) => (effectiveBp(state, ownerPid, s) < effectiveBp(state, ownerPid, min) ? s : min)),
            )
            if (picked === "pending") return "pending"
            if (picked === undefined) return false
            exhaustSpirit(state, ownerPid, picked, { kind: "cost", actorPid: ownerPid, sourceType: undefined })
            return true
        }
        // 「相手の〜1体を疲労させることで」（BS24-040）。耐性で疲労させられなければ支払い不可＝不発
        if (effect.cost?.exhaustOpponentOne) {
            const candidates = exhaustOpponentCostCandidates(effect, source)
            if (candidates.length === 0) return false
            const picked = pickCostTarget(
                effect, source, candidates,
                `${getCard((source ?? inst).cardId).name}：疲労させる相手のスピリットを選んでください`,
                (cs) => cs.reduce((min, s) => (effectiveBp(state, ownerPid, s) < effectiveBp(state, ownerPid, min) ? s : min)),
            )
            if (picked === "pending") return "pending"
            if (picked === undefined) return false
            return exhaustSpirit(state, opponentOf(ownerPid), picked, {
                kind: "effect",
                source: {
                    actorPid: ownerPid,
                    sourceType: costSourceType(source),
                    sourceColors: instColors(source ?? inst),
                    sourceInstanceId: (source ?? inst).instanceId,
                    sourceCardId: (source ?? inst).cardId,
                    extraSourceTypes: undefined,
                    scope: "targeted",
                    pierce: null,
                },
            })
        }
        // 「このスピリット以外のスピリット1体を疲労させることで」（CB02-025-2 Q12930）。自分・相手どちらでも可
        if (effect.cost?.exhaustAnyOne) {
            return applyExhaustAnyCost(state, ownerPid, inst, effect, source, costSourceType(source), (oppPid, s) => costResisted("exhaust", oppPid, s, source), pickCostTarget)
        }
        // 「相手の〜1体を手札に戻すことで」（BS41-CP07）。耐性で戻せなければ支払い不可＝不発
        if (effect.cost?.returnOpponentOne) {
            const candidates = returnOppCandidates(effect, source)
            if (candidates.length === 0) return false
            const name = getCard((source ?? inst).cardId).name
            const picked = pickCostTarget(effect, source, candidates, `${name}：手札に戻す相手のスピリット/アルティメットを選んでください`, (cs) => cs.reduce((min, s) => (effectiveBp(state, ownerPid, s) < effectiveBp(state, ownerPid, min) ? s : min)))
            if (picked === "pending") return "pending"
            return picked !== undefined && returnSpiritToHand(state, opponentOf(ownerPid), picked, name)
        }
        if (effect.cost?.ownLifeOneToVoid) {
            // BS08太陽石の神殿：持ち主のライフのコア1個をボイドへ（リザーブには戻らない）。
            // ライフ0なら支払い不可＝不発。支払った結果ライフが0になった場合はそのまま勝敗が決まる。
            // ただし「ライフは0にならない」が働いている間は払って0にできない＝支払い不可（2026-09-16 ユーザー確定）
            if (player.life <= 0) return false
            if (!canPayLife(state, lifeCostQuery(ownerPid, 1, inst))) return false
            const { taken } = takeLifeCores(state, ownerPid, 1, "void")
            recordLifeLoss(state, ownerPid, taken, inst, "cost")
            log(state, `${player.name}はライフのコア${taken}個をボイドに置いた。（残りライフ${player.life}）`)
            if (settleLifeZero(state, ownerPid) !== "lost") fireLifeLostTriggers(state, ownerPid, { lifeReduced: taken, lifeLossCause: { pid: ownerPid, kind: "cost" } }, "ownFirst")
            return true
        }
        // 器AR：BS13-036星鳥クージャ「自分のライフのコア1個を自分のリザーブに置くことで」
        if (effect.cost?.ownLifeOneToReserve) {
            if (player.life <= 0) return false
            if (!canPayLife(state, lifeCostQuery(ownerPid, 1, inst))) return false
            if (chosen?.soulFromLife === undefined && needsLifeSoulChoice(state, ownerPid, 1, "reserve")) {
                return suspendReviveLifeSoulChoice(state, ownerPid, ownerPid, inst, effect, source, context, "reserve")
            }
            const { taken } = takeLifeCores(state, ownerPid, 1, "reserve", { ...(chosen?.soulFromLife ? { soulFromLife: true } : {}) })
            recordLifeLoss(state, ownerPid, taken, inst, "cost")
            player.reserve += taken
            log(state, `${player.name}はライフのコア${taken}個を自分のリザーブに置いた。（残りライフ${player.life}）`)
            if (settleLifeZero(state, ownerPid) !== "lost") fireLifeLostTriggers(state, ownerPid, { lifeReduced: taken, lifeLossCause: { pid: ownerPid, kind: "cost" } }, "ownFirst")
            return true
        }
        // F29（BS33-046-1）：自分のライフのコア1個をこのスピリット自身に置く。noOwnBurst 付きなら自分のバーストは発動できない
        if (effect.cost?.ownLifeOneToSelf) {
            if (player.life <= 0) return false
            if (!canPayLife(state, lifeCostQuery(ownerPid, 1, inst))) return false
            if (chosen?.soulFromLife === undefined && needsLifeSoulChoice(state, ownerPid, 1, "instance")) {
                return suspendReviveLifeSoulChoice(state, ownerPid, ownerPid, inst, effect, source, context, "instance")
            }
            const { taken } = takeLifeCores(state, ownerPid, 1, "instance", { toInstanceId: inst.instanceId, ...(chosen?.soulFromLife ? { soulFromLife: true } : {}) })
            recordLifeLoss(state, ownerPid, taken, inst, "cost")
            inst.cores += taken
            log(state, `${player.name}はライフのコア${taken}個を${getCard(inst.cardId).name}に置いた。（残りライフ${player.life}）`)
            if (settleLifeZero(state, ownerPid) !== "lost") {
                fireLifeLostTriggers(state, ownerPid, {
                    lifeReduced: taken,
                    lifeLossCause: { pid: ownerPid, kind: "cost" },
                    ...(effect.cost.noOwnBurst === true ? { lifeLossByNoOwnBurst: true as const } : {}),
                }, "ownFirst")
            }
            return true
        }
        // BS26-040：相手のデッキを上から N 枚破棄する（持ち主が払う。相手のデッキ保護が効けば払えない）
        if (effect.cost?.opponentMillCount !== undefined) {
            return payOpponentMillCount(state, ownerPid, effect.cost.opponentMillCount, costSourceType(source))
        }
        // BS26-009：相手のアルティメット1体（コアのあるもの）のコア1個を相手のリザーブに置く（持ち主が選ぶ）。払えなければ不発
        if (effect.cost?.opponentUltimateCoreOneToReserve) {
            const oppPid = opponentOf(ownerPid)
            const candidates = ultimateCoreCostCandidates(oppPid, source)
            if (candidates.length === 0) return false
            const picked = pickCostTarget(
                effect, source, candidates,
                `${getCard((source ?? inst).cardId).name}：コアを置く相手のアルティメットを選んでください`,
                (cs) => cs[0]!,
            )
            if (picked === "pending") return "pending"
            if (picked === undefined) return false
            if (
                removeCores(state, oppPid, picked, 1, {
                    kind: "effect",
                    actorPid: ownerPid,
                    sourceType: costSourceType(source),
                    sourceColors: instColors(source ?? inst),
                    sourceInstanceId: (source ?? inst).instanceId,
                    sourceCardId: (source ?? inst).cardId,
                    extraSourceTypes: undefined,
                    scope: "targeted",
                }) < 1
            )
                return false
            return true
        }
        if (effect.cost?.millSelfCount !== undefined) {
            // 枚数が足りなければ払えない（2026-09-24 ユーザー確定「数も完全に」。COST_MODEL）
            const n = effect.cost.millSelfCount
            if (player.deck.length < n || millAllowed(state, { pid: ownerPid, count: n, actorPid: ownerPid, sourceType: costSourceType(source) }) < n) return false
            const milledIds = player.deck.splice(0, n)
            onDeckRemoveTop(player, milledIds.length)
            player.trashCards.push(...milledIds)
            noteMilled(state, ownerPid, milledIds, ownerPid, costSourceType(source))
            log(state, `${player.name}はデッキを上から${n}枚破棄した。`)
            return true
        }
        // 器BW：BS14-X02呪の覇王カオティック・セイメイLv3【呪滅撃】「相手のライフのコア1個を相手のトラッシュに置くことで」。
        // 支払うのは**相手**のライフ（ownLifeOneToVoid等の自分版とは別軸）。相手のライフが0なら支払い不可＝不発。
        // 支払った結果相手のライフが0になれば、そのまま持ち主の勝利が決まる
        if (effect.cost?.opponentLifeOneToTrash) {
            const oppPid = opponentOf(ownerPid)
            const oppPlayer = state.players[oppPid]
            if (oppPlayer.life <= 0) return false
            if (!canPayLife(state, lifeCostQuery(opponentOf(ownerPid), 1, inst, ownerPid))) return false
            // Q4730：lifeDamageToVoid の付与（BS24-X02 Lv2-3）が【呪滅撃】のコストにも効くときはボイドへ。
            // 付与のない既存カード（BS14-X02）はトラッシュのまま。Q22727：ボイド変更時に[ソウルコア]を選んだらリザーブへ。
            // excludeSoulCore:true（BS51-RV001）のときは[ソウルコア]はボイド振り替えの対象外なので元のトラッシュへ
            const voidGrant = activeConstraintsWithSource(state, ownerPid, inst).find((c) => c.constraint.type === "lifeDamageToVoid" && c.alsoJumetsugekiCost === true)
            const toVoid = voidGrant !== undefined
            const excludeSoul = voidGrant?.constraint.type === "lifeDamageToVoid" && voidGrant.constraint.excludeSoulCore === true
            const dest: LifeCoreDest = toVoid ? (excludeSoul ? "redirectedVoidOrTrash" : "redirectedVoid") : "trash"
            if (chosen?.soulFromLife === undefined && needsLifeSoulChoice(state, oppPid, 1, dest)) return suspendReviveLifeSoulChoice(state, ownerPid, oppPid, inst, effect, source, context, dest)
            const { taken, soulTaken } = takeLifeCores(state, oppPid, 1, dest, { ...(chosen?.soulFromLife ? { soulFromLife: true } : {}) })
            recordLifeLoss(state, oppPid, taken, inst, "cost")
            if (toVoid && soulTaken && excludeSoul) {
                oppPlayer.trashCores += 1
                log(state, `${oppPlayer.name}のライフの[ソウルコア]は対象外のためトラッシュに置かれた。（残りライフ${oppPlayer.life}）`)
            } else if (toVoid && soulTaken) {
                oppPlayer.reserve += 1
                log(state, `${oppPlayer.name}のライフの[ソウルコア]はボイドに置けないためリザーブに置かれた。（残りライフ${oppPlayer.life}）`)
            } else if (toVoid) {
                log(state, `${oppPlayer.name}はライフのコア${taken}個をボイドに置いた。（残りライフ${oppPlayer.life}）`)
            } else {
                oppPlayer.trashCores += taken
                log(state, `${oppPlayer.name}はライフのコア${taken}個をトラッシュに置いた。（残りライフ${oppPlayer.life}）`)
            }
            // 王都は相手の効果で0になる瞬間も守る（コスト自体は支払われたうえで0を回避する）
            if (settleLifeZero(state, oppPid) !== "lost") fireLifeLostTriggers(state, oppPid, { lifeReduced: taken, lifeLossCause: { pid: ownerPid, kind: "effect", sourceType: getCard(inst.cardId).type } }, "ownFirst")
            return true
        }
        // BS14-X05神獣鳥アン・ズール：「自分のバースト1つを破棄することで」。
        // バーストがセットされていなければ支払い不可＝不発
        if (effect.cost?.discardOwnBurst) {
            if (player.burst === null) return false
            const discardedBurst = player.burst
            player.trashCards.push(discardedBurst)
            player.burst = null
            player.burstSet = false
            log(state, `${player.name}は${getCard(inst.cardId).name}のコストとして自分のバーストを破棄した。`)
            tryBurstReturnOnSelfDiscard(state, ownerPid, discardedBurst)
            return true
        }
        // BSC30-012サトリモンキLv3：「相手のバースト1つを破棄できる。そうしたとき〜残る」。
        // 破棄は通常の破棄処理（破棄されないバーストは支払い不可＝残らない。破棄の誘発も通常どおり）
        if (effect.cost?.discardOpponentBurst) {
            const oppPid = opponentOf(ownerPid)
            if (!canDiscardBurstOf(state, oppPid, ownerPid)) return false
            discardBurstOf(state, oppPid, getCard(inst.cardId).name, ownerPid, undefined, inst)
            return state.players[oppPid].burst === null
        }
        // BS14-064レボルシング・ゼヨンLv2：「自分のネクサス1つを疲労させることで」。
        // 相手のconstraintで疲労させられない間は支払い不可＝不発（canExhaustNexus）。
        // 疲労させる1つは持ち主が選ぶ（対話モードかつ候補2つ以上。2026-11-05 ユーザー確認）。非対話はコア最少（元の簡略化）
        if (effect.cost?.exhaustOwnNexusOne) {
            if (!canExhaustNexus(state, ownerPid)) return false
            const candidates = player.field.nexuses.filter((n) => !n.isRested)
            if (candidates.length === 0) return false
            const picked = pickCostTarget(
                effect, source, candidates,
                `${getCard((source ?? inst).cardId).name}：疲労させる自分のネクサスを選んでください`,
                (cs) => cs.reduce((min, n) => (n.cores < min.cores ? n : min)),
            )
            if (picked === "pending") return "pending"
            if (picked === undefined) return false
            picked.isRested = true // 復活コスト（exhaustOwnNexusOne）。入口を通さない（#1641 棚卸し）
            return true
        }
        // BS20-065サイクロ・アームズ【合体時】：「自分のネクサス1つを破壊することで」。
        // 破壊する1つは持ち主が選ぶ（対話モードかつ候補2つ以上。2026-11-05 ユーザー確認）。非対話は先頭。
        // 破壊は destroyNexus の通常処理で行う（破壊待機を経てコミットされる。相手の破壊耐性があれば支払い不可＝不発）
        if (effect.cost?.destroyOwnNexusOne) {
            const spec = effect.cost.destroyOwnNexusOne
            const candidates = player.field.nexuses.filter((n) => !isTrashWaiting(n) && (spec === true || cardNameContains(n, spec.nameContains)))
            if (candidates.length === 0) return false
            const picked = pickCostTarget(
                effect, source, candidates,
                `${getCard((source ?? inst).cardId).name}：破壊する自分のネクサスを選んでください`,
                (cs) => cs[0]!,
            )
            if (picked === "pending") return "pending"
            if (picked === undefined) return false
            return destroyNexus(state, ownerPid, picked.instanceId, { sourcePid: ownerPid })
        }
        if (effect.cost?.opponentHandDiscardRandomOne) {
            // BS30-035：相手の手札1枚を内容を見ないで選んで破棄することがコスト（ランダム。SEMANTICS_AUDIT.md §3.14）
            const oppPid = opponentOf(ownerPid)
            const opp = state.players[oppPid]
            if (opp.hand.length === 0 || !canDiscardHand(state, oppPid) || handImmuneFor(state, oppPid, costSourceType(source))) return false
            const pick = Math.floor(Math.random() * opp.hand.length)
            const cardId = opp.hand.splice(pick, 1)[0]!
            opp.trashCards.push(cardId)
            log(state, `${opp.name}は手札「${getCard(cardId).name}」を破棄した。`)
            queueHandReduced(state, oppPid, 1)
            notifyCardsPutToTrashByEffect(state, oppPid, [{ cardId, from: "hand" }])
            tryFreeSummonOnHandDiscard(state, oppPid, cardId, costSourceType(source), ownerPid)
            return true
        }
        if (effect.cost?.discardUnderOne) return payDiscardUnderOne(state, ownerPid, inst)
        if (effect.cost?.moveKourinOrigin) {
            // N1：煌臨元カードを動かすことがコスト（BS40-CP04等）。選ぶのは持ち主で、候補が
            // 複数あれば reviveCostPick の選択肢で聞く（カード名を出す。Q1068）
            const move = effect.cost.moveKourinOrigin
            const result = applyMoveKourinOrigin({
                state,
                owner: ownerPid,
                self: source ?? inst,
                eventTargetId: inst.instanceId,
                action: move,
                sourceName: getCard((source ?? inst).cardId).name,
                srcType: costSourceType(source),
                srcInstanceId: (source ?? inst).instanceId,
                asCost: true,
                ...(chosen?.kourinOriginKey !== undefined ? { preselectedKey: chosen.kourinOriginKey } : {}),
                askExternally: true,
            })
            if (result.status === "pending") {
                const candidates = result.candidates ?? []
                const costOptions = candidates.map((c) => ({
                    label: `${getCard(c.cardId).name}（${getCard(c.hostCardId).name}の下）`,
                    kourinOriginKey: `${c.hostInstanceId}:${c.index}:${c.cardId}`,
                }))
                suspend(state, {
                    pid: ownerPid,
                    kind: "option",
                    prompt: `${getCard((source ?? inst).cardId).name}：${move.dest.to === "hand" ? "手札に戻す" : "破棄する"}煌臨元カードを選んでください`,
                    candidates: [],
                    options: costOptions.map((o) => o.label),
                    optionCards: candidates.map((c) => ({ cardId: c.cardId, zone: "kourinOrigin" as const, note: `${getCard(c.hostCardId).name}の下` })),
                    optional: false,
                    reviveCostPick: {
                        pid: ownerPid,
                        instanceId: inst.instanceId,
                        effectId: effect.id,
                        sourceInstanceId: source?.instanceId ?? inst.instanceId,
                        ...(context ? { context } : {}),
                        costOptions,
                    },
                    action: { type: "noop" },
                    selfInstanceId: inst.instanceId,
                })
                return "pending"
            }
            return result.status === "done"
        }
        if (effect.cost?.trashCardsToHand) {
            // 自分のトラッシュにある pick に合うカードを手札に戻すことがコスト（count:"all" は PX14-05、数値は BS41-018）
            const spec = effect.cost.trashCardsToHand
            if (handGainDenial(state, { pid: ownerPid, from: "trash", cause: "effect" })) return false
            const indices = player.trashCards.flatMap((id, i) =>
                matchesPick(id, spec.pick, trashCardCostAs(state, ownerPid, getCard(id)), undefined, state, ownerPid) ? [i] : [],
            )
            if (spec.count === "all") {
                if (indices.length < spec.min) return false
                const indexSet = new Set(indices)
                const matched = indices.map((i) => player.trashCards[i]!)
                player.trashCards = player.trashCards.filter((_, i) => !indexSet.has(i))
                player.hand.push(...matched)
                log(state, `${player.name}はトラッシュのカード${matched.length}枚を手札に戻した。`)
                notifyHandGained(state, ownerPid, matched.length)
                return true
            }
            const need = spec.count
            if (indices.length < need) return false
            const nextPicked = [...(chosen?.pickedCardIndices ?? [])]
            if (chosen?.cardIndex !== undefined) {
                if (!indices.includes(chosen.cardIndex) || nextPicked.includes(chosen.cardIndex)) return false
                nextPicked.push(chosen.cardIndex)
            }
            let toReturn: number[]
            if (nextPicked.length >= need) {
                toReturn = nextPicked.slice(0, need)
            } else {
                const remaining = indices.filter((i) => !nextPicked.includes(i))
                const restNeed = need - nextPicked.length
                if (remaining.length < restNeed) return false
                if (remaining.length === restNeed || !state.interactiveTargets) {
                    toReturn = [...nextPicked, ...remaining.slice(0, restNeed)]
                } else {
                    return suspendReviveCostPick(
                        state, ownerPid, inst, effect, source, context,
                        undefined, remaining,
                        `${getCard((source ?? inst).cardId).name}：手札に戻すトラッシュのカードを選んでください`,
                        "trash",
                        nextPicked.length > 0 ? nextPicked : undefined,
                    )
                }
            }
            const returnSet = new Set(toReturn)
            const moved = toReturn.map((i) => player.trashCards[i]!)
            player.trashCards = player.trashCards.filter((_, i) => !returnSet.has(i))
            player.hand.push(...moved)
            log(state, `${player.name}はトラッシュの${moved.map((id) => getCard(id).name).join("・")}を手札に戻した。`)
            notifyHandGained(state, ownerPid, moved.length)
            return true
        }
        // 発生源自身を破壊することがコスト（BS25-047）。破壊待機中の個体は破壊し直せないので支払えない。
        // 破壊は通常の destroySpirit 経由で行う（破壊待機・誘発・耐性を通る）
        if (effect.cost?.destroySelf) {
            if (!source || isTrashWaiting(source)) return false
            if (nexusInstances(player).some((n) => n.instanceId === source.instanceId)) {
                return destroyNexus(state, ownerPid, source.instanceId, { sourcePid: ownerPid })
            }
            if (!battlers(player).some((s) => s.instanceId === source.instanceId)) return false
            return destroySpirit(state, ownerPid, source.instanceId, "destroy", { sourcePid: ownerPid, sourceType: "spirit" })
        }
        // F4（BSC15-007-2）：ボイドからコア1個をこのスピリット自身に置く。
        // 「ボイドからコアを増やせない」制限（coreGainCap）で置けなければ支払い不可
        if (effect.cost?.voidOneToSelf) {
            if (hasVoidCoreFromLife(state) && availableReplacedLifeCores(state, ownerPid, source ?? inst, costSourceType(source), 1) >= 1 && chosen?.soulFromLife === undefined && needsLifeSoulChoice(state, ownerPid, 1, "instance")) {
                return suspendReviveLifeSoulChoice(state, ownerPid, ownerPid, inst, effect, source, context, "instance")
            }
            return payVoidOneToSelf(state, ownerPid, inst, source, chosen?.soulFromLife)
        }
        if (effect.cost?.opponentLifeOneToVoid) {
            return payOpponentLifeOneToVoid(state, ownerPid, inst)
        }
        if (effect.cost?.voidOneToLife) {
            return payVoidOneToLife(state, ownerPid, inst, source)
        }
        if (effect.cost?.trashNonSoulOneToLife) {
            return payTrashNonSoulOneToLife(state, ownerPid, inst)
        }
        if (effect.cost?.revealHandCard) {
            const pick = effect.cost.revealHandCard
            const indices = player.hand.flatMap((id, i) =>
                matchesPick(id, pick, zoneCardCostAs(state, ownerPid, getCard(id), "hand")) ? [i] : [],
            )
            if (indices.length === 0) return false
            const pickedIndex = chosen?.cardIndex !== undefined && indices.includes(chosen.cardIndex) ? chosen.cardIndex : undefined
            if (pickedIndex === undefined && chosen?.cardIndex !== undefined) return false
            const index = pickedIndex ?? (indices.length === 1 ? indices[0]! : -1)
            if (index === -1) {
                if (!state.interactiveTargets) {
                    const cardId = player.hand[indices[0]!]!
                    log(state, `${player.name}は手札の${getCard(cardId).name}を相手に見せた。`)
                    return true
                }
                return suspendReviveCostPick(
                    state, ownerPid, inst, effect, source, context,
                    undefined, indices,
                    `${getCard((source ?? inst).cardId).name}：相手に見せる手札1枚を選んでください`,
                )
            }
            const cardId = player.hand[index]!
            log(state, `${player.name}は手札の${getCard(cardId).name}を相手に見せた。`)
            return true
        }
        if (effect.cost?.summonBraveFromHand) {
            const indices = summonBraveCandidates(effect.cost.summonBraveFromHand.family)
            if (indices.length === 0) return false
            const pickedIndex = chosen?.cardIndex !== undefined && indices.includes(chosen.cardIndex) ? chosen.cardIndex : undefined
            if (pickedIndex === undefined && chosen?.cardIndex !== undefined) return false
            const index = pickedIndex ?? (indices.length === 1 || !state.interactiveTargets ? indices[0]! : -1)
            if (index === -1) {
                return suspendReviveCostPick(
                    state, ownerPid, inst, effect, source, context,
                    undefined, indices,
                    `${getCard((source ?? inst).cardId).name}：コストを支払わずに召喚する手札のブレイヴ1枚を選んでください`,
                )
            }
            const keep: SourceCoreKeep = { instanceId: inst.instanceId, keepCores: instMinLevelCores(inst) }
            const rested = "keepState" in effect.revived ? inst.isRested === true : "rested" in effect.revived ? effect.revived.rested : true
            const srcInst = source ?? inst
            const sourceName = getCard(srcInst.cardId).name
            summonFreeFromHandIndex(state, ownerPid, sourceName, index, undefined, {
                summonedBy: "freeEffect",
                sourceKeep: keep,
                then: {
                    type: "reviveFinishInternal",
                    targetInstanceId: inst.instanceId,
                    sourceInstanceId: srcInst.instanceId,
                    effectId: effect.id,
                    rested,
                    sourceName,
                },
            })
            return "pending"
        }
        if (effect.cost?.summonSpiritFromHand) {
            const indices = summonSpiritFromHandCandidates(state, ownerPid, inst, source, effect)
            if (indices.length === 0) return false
            const pickedIndex = chosen?.cardIndex !== undefined && indices.includes(chosen.cardIndex) ? chosen.cardIndex : undefined
            if (pickedIndex === undefined && chosen?.cardIndex !== undefined) return false
            const index = pickedIndex ?? (indices.length === 1 || !state.interactiveTargets ? indices[0]! : -1)
            if (index === -1) {
                return suspendReviveCostPick(
                    state, ownerPid, inst, effect, source, context,
                    undefined, indices,
                    `${getCard((source ?? inst).cardId).name}：召喚する手札のスピリット1枚を選んでください`,
                )
            }
            startReviveSummonSpiritFromHand(state, ownerPid, inst, source, effect, "destroy", index)
            return "pending"
        }
        if (effect.cost?.action) {
            startRevivePayAction(state, ownerPid, inst, source, effect, "destroy")
            return "pending"
        }
        if (effect.cost?.kourinStack) {
            // N5：このスピリットに《煌臨》でカードを重ねることがコスト（BS40-052）。
            // 重ねるカードは持ち主が選ぶ（候補1枚なら選ばせない。非対話は先頭）。
            // 実際に重ねるのは破壊待機を解いたあとなので、ここでは選んだ1枚を控えるだけ
            const indices = kourinStackCandidates(effect)
            if (indices.length === 0) return false
            const pickedIndex = chosen?.cardIndex !== undefined && indices.includes(chosen.cardIndex) ? chosen.cardIndex : undefined
            if (pickedIndex === undefined && chosen?.cardIndex !== undefined) return false
            const index = pickedIndex ?? (indices.length === 1 || !state.interactiveTargets ? indices[0]! : -1)
            if (index === -1) {
                return suspendReviveCostPick(
                    state, ownerPid, inst, effect, source, context,
                    undefined, indices,
                    `${getCard((source ?? inst).cardId).name}：《煌臨》で重ねる手札のカード1枚を選んでください`,
                )
            }
            kourinStackCardId = player.hand[index]!
            return true
        }
        return true
    }

    // summonBraveFromHand で召喚できる手札ブレイヴの添字一覧。
    // 対象スピリット（inst）が消滅するコア移動は「ことで」効果が完全に解決できないため禁止（Q6317）
    const summonBraveCandidates = (family: FamilyFilter, source?: CardInstance): number[] => {
        const keep: SourceCoreKeep = { instanceId: inst.instanceId, keepCores: instMinLevelCores(inst) }
        const srcColors = getCard((source ?? inst).cardId).colors
        return player.hand.flatMap((id, i) => {
            const card = getCard(id)
            if (card.type !== "brave") return []
            if (!cardHasFamily(state, ownerPid, card, family)) return []
            const canSpirit =
                summonDenial(state, { pid: ownerPid, cardId: id, from: "hand", cause: "effect" }) === null &&
                canPayFreeSummonSurcharge(state, ownerPid, card, summonMinCores(state, ownerPid, card), false, false, keep, srcColors, undefined)
            const canCombine =
                braveCombineCandidates(state, ownerPid, id).some(
                    (hostId) => summonDenial(state, { pid: ownerPid, cardId: id, from: "hand", cause: "effect", braveTargetInstanceId: hostId }) === null,
                ) &&
                canPayFreeSummonSurcharge(state, ownerPid, card, 0, false, false, keep, srcColors, undefined)
            return canSpirit || canCombine ? [i] : []
        })
    }

    // 確認を出す前の成立判定（副作用なし）。払えない理由を返し、払えるか判定できない（デッキの上の結果次第など）なら null。
    // applyCost の不成立条件と揃えること（2026-10-02 ユーザー確認：聞く前に払えないなら確認を出さない）
    const reviveCostReason = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
        source?: CardInstance,
    ): string | null => {
        const cost = effect.cost
        if (!cost) return null
        if (cost.exhaustSelf) return !source || source.isRested || isTrashWaiting(source) ? "疲労させられない" : null
        if (cost.returnSelfToHand) return !source || !battlers(player).some((s) => s.instanceId === source.instanceId) ? "手札に戻せない" : null
        if (cost.returnCombinedBraveToHand) {
            const combined = source !== undefined && player.field.combinedBraves.some((b) => b.instanceId === source.instanceId) && hostsOf(player, source).some((h) => h.instanceId === inst.instanceId)
            return combined ? null : "ブレイヴを手札に戻せない"
        }
        if (cost.millSelfCount !== undefined && millAllowed(state, { pid: ownerPid, count: cost.millSelfCount, actorPid: ownerPid, sourceType: costSourceType(source) }) < cost.millSelfCount) return "デッキを破棄できない"
        if (cost.millSelfCount !== undefined) return player.deck.length < cost.millSelfCount ? "デッキが足りない" : null
        if (cost.opponentMillCount !== undefined) {
            return canPayOpponentMillCount(state, ownerPid, cost.opponentMillCount, costSourceType(source)) ? null : "相手のデッキが足りない"
        }
        if (cost.opponentUltimateCoreOneToReserve) return ultimateCoreCostCandidates(opponentOf(ownerPid), source).length === 0 ? "コアのある相手のアルティメットがいない" : null
        if (cost.sourceCoresToTrash !== undefined) return !source || (soulCoreToTrashBlocked(state, ownerPid) ? normalCoresOn(player, source) : source.cores) < cost.sourceCoresToTrash ? "コアが足りない" : null
        if (cost.oneCoreToVoid) return inst.cores <= 1 ? "コアが足りない" : null
        if (cost.oneCoreToTrash) return (soulCoreToTrashBlocked(state, ownerPid) ? normalCoresOn(player, inst) : inst.cores) <= 0 ? "コアが足りない" : null
        if (cost.reserveCoresToTrash !== undefined) return (soulCoreToTrashBlocked(state, ownerPid) ? normalReserveOf(player) : player.reserve) < cost.reserveCoresToTrash ? "リザーブのコアが足りない" : null
        if (cost.fieldOrReserveOneToTrash) {
            const removable = (i: CardInstance): boolean => coreRemovalAllowed(state, { ownerPid, target: i, amount: 1, cause: "cost", actorPid: ownerPid }) >= 1
            const blocked = soulCoreToTrashBlocked(state, ownerPid)
            const any = (blocked ? normalReserveOf(player) : player.reserve) > 0 || (inst.cores >= 2 && (!blocked || normalCoresOn(player, inst) > 0) && removable(inst)) || [...player.field.spirits, ...player.field.nexuses].some((i) => i.instanceId !== inst.instanceId && i.cores > 0 && (!blocked || normalCoresOn(player, i) > 0) && removable(i))
            return any ? null : "トラッシュへ置けるコアがない"
        }
        if (cost.handDiscardOne) {
            if (cost.alsoFromTegamoto && player.tegamoto.some((id) => isMagicCard(getCard(id), "tegamoto", state, ownerPid))) return null
            if (!canDiscardHand(state, ownerPid)) return "手札を破棄できない"
            // ownHandDiscardMod（BS28-071-2）：発生源（reviveOnDestroy を持つ個体）の色・種別で引く。1枚が0枚になるなら手札の経路は選べない
            if (ownHandDiscardModFor(state, ownerPid, instColors(source ?? inst), costSourceType(source)) >= 1) return "手札に破棄できるカードがない"
            const type = cost.handDiscardCardType
            const color = cost.handDiscardColor
            const has = player.hand.some((id) => {
                const c = getCard(id)
                return (type === undefined || cardIsType(state, ownerPid, c, type)) && (color === undefined || cardHasColor(c, color, "hand"))
            })
            return has ? null : "手札に破棄できるカードがない"
        }
        if (cost.handDiscardMany !== undefined) return canPayHandDiscardMany(state, ownerPid, cost.handDiscardMany, inst, source)
        if (cost.millOneMatching) {
            const deckPid = cost.millOneMatching.deck === "own" ? ownerPid : opponentOf(ownerPid)
            if (state.players[deckPid].deck.length === 0) return deckPid === ownerPid ? "デッキがない" : "相手のデッキがない"
            return millAllowed(state, { pid: deckPid, count: 1, actorPid: ownerPid, sourceType: costSourceType(source) }) < 1 ? "デッキを破棄できない" : null
        }
        if (cost.exhaustOwnFamilyOne || cost.exhaustOwnSameFamilyOne || cost.exhaustOwnOne) {
            const has = exhaustCostCandidates(effect).length > 0
            return has ? null : "疲労させられる自分のスピリットがいない"
        }
        if (cost.exhaustOpponentOne) {
            const has = exhaustOpponentCostCandidates(effect, source).length > 0
            return has ? null : "疲労させられる相手のスピリットがいない"
        }
        if (cost.exhaustAnyOne) {
            return exhaustAnyCostCandidates(state, ownerPid, inst, effect, (oppPid, s) => costResisted("exhaust", oppPid, s, source)).length > 0 ? null : "疲労させられるスピリットがいない"
        }
        if (cost.returnOpponentOne) return returnOppCandidates(effect, source).length > 0 ? null : "手札に戻せる相手のスピリット/アルティメットがいない"
        if (cost.destroyOwnNexusOne) {
            const spec = cost.destroyOwnNexusOne
            const has = player.field.nexuses.some((n) => !isTrashWaiting(n) && (spec === true || cardNameContains(n, spec.nameContains)))
            return has ? null : "破壊できる自分のネクサスがない"
        }
        if (cost.ownLifeOneToVoid || cost.ownLifeOneToReserve || cost.ownLifeOneToSelf) return player.life <= 0 || !canPayLife(state, lifeCostQuery(ownerPid, 1, inst)) ? "ライフを減らせない" : null
        if (cost.coresToLeaving) return canPayCoresToLeaving(state, ownerPid, source ?? inst, cost.coresToLeaving) ? null : "置けるコアがない"
        if (cost.opponentLifeOneToTrash) return state.players[opponentOf(ownerPid)].life <= 0 || !canPayLife(state, lifeCostQuery(opponentOf(ownerPid), 1, inst, ownerPid)) ? "相手のライフを減らせない" : null
        if (cost.opponentLifeOneToVoid) return canPayOpponentLifeOneToVoid(state, ownerPid, inst)
        if (cost.discardOwnBurst) return player.burst === null ? "破棄できるバーストがセットされていない" : null
        if (cost.discardOpponentBurst) return canDiscardBurstOf(state, opponentOf(ownerPid), ownerPid) ? null : "破棄できる相手のバーストがない"
        if (cost.opponentHandDiscardRandomOne) {
            const oppPid = opponentOf(ownerPid)
            return state.players[oppPid].hand.length === 0 || !canDiscardHand(state, oppPid) || handImmuneFor(state, oppPid, costSourceType(source)) ? "相手の手札を破棄できない" : null
        }
        if (cost.discardUnderOne) return canPayDiscardUnderOne(inst)
        if (cost.moveKourinOrigin) {
            return kourinOriginPayable(state, ownerPid, source ?? inst, inst.instanceId, cost.moveKourinOrigin.source, cost.moveKourinOrigin.dest, costSourceType(source), (source ?? inst).instanceId)
                ? null
                : "煌臨元カードがない"
        }
        if (cost.trashCardsToHand) {
            const need = cost.trashCardsToHand.count === "all" ? cost.trashCardsToHand.min : cost.trashCardsToHand.count
            return handGainDenial(state, { pid: ownerPid, from: "trash", cause: "effect" }) ||
                player.trashCards.filter((id) => matchesPick(id, cost.trashCardsToHand!.pick, trashCardCostAs(state, ownerPid, getCard(id)), undefined, state, ownerPid)).length < need
                ? "トラッシュに戻せるカードがない"
                : null
        }
        if (cost.destroySelf) {
            if (!source || isTrashWaiting(source)) return "破壊できない"
            if (nexusInstances(player).some((n) => n.instanceId === source.instanceId)) {
                if (destroyDenial(state, { ownerPid: ownerPid, target: source, cause: "effect", actorPid: ownerPid, sourceType: "nexus" }) !== null) return "破壊できない"
                return null
            }
            if (!battlers(player).some((s) => s.instanceId === source.instanceId)) return "破壊できない"
            if (destroyDenial(state, { ownerPid: ownerPid, target: source, cause: "effect", actorPid: ownerPid, sourceType: "spirit" }) !== null) return "破壊できない"
            return null
        }
        if (cost.exhaustOwnNexusOne) return !canExhaustNexus(state, ownerPid) || player.field.nexuses.every((n) => n.isRested) ? "疲労させられる自分のネクサスがない" : null
        if (cost.voidOneToSelf) return canPayVoidOneToSelf(state, ownerPid, inst, source)
        if (cost.voidOneToLife) return canPayVoidOneToLife(state, ownerPid, inst, source)
        if (cost.trashNonSoulOneToLife) return canPayTrashNonSoulOneToLife(state, ownerPid)
        if (cost.revealHandCard) {
            const pick = cost.revealHandCard
            const has = player.hand.some((id) => matchesPick(id, pick, zoneCardCostAs(state, ownerPid, getCard(id), "hand"), undefined, state, ownerPid, undefined, "hand"))
            return has ? null : "見せられる手札がない"
        }
        if (cost.summonBraveFromHand) {
            return summonBraveCandidates(cost.summonBraveFromHand.family).length > 0 ? null : "召喚できる手札のブレイヴがない"
        }
        if (cost.summonSpiritFromHand) {
            return summonSpiritFromHandCandidates(state, ownerPid, inst, source, effect).length > 0 ? null : "召喚できる手札のスピリットがない"
        }
        if (cost.action) {
            const src = source ?? inst
            return unpayableReason(state, ownerPid, src, cost.action, instColors(src), getCard(src.cardId).type)
        }
        if (cost.kourinStack) {
            return kourinStackCandidates(effect).length > 0 ? null : "《煌臨》で重ねられるカードがない"
        }
        if (cost.drawOwn !== undefined) {
            return canPayDrawOwnCost(state, ownerPid, cost.drawOwn, source ?? inst) ? null : "ドローできない"
        }
        return null
    }
    // 払えないなら確認を出さず不発にする。下見（probe）ではログを出さない。true＝不発として扱う
    const skipUnpayable = (effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>, source: CardInstance, sourceName: string): boolean => {
        if (effect.cost === undefined) return false
        const reason = reviveCostReason(effect, source)
        if (reason === null) return false
        if (!probe) log(state, unpayableLine(sourceName, reason))
        return true
    }

    // oncePerTurn（BS06暴かれた墓石Lv2）：発生源（sourceInst）が同一ターンに既に復活を成立させていたら不発。
    // onceScope: "name"（BS43-X05・Q7062）：同名カードの別個体も含めてターンに1回
    const oncePerTurnBlocked = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
        sourceInst: CardInstance,
    ): boolean => reviveLimitBlocked(state, ownerPid, effect, sourceInst)
    const markOncePerTurn = (
        effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>,
        sourceInst: CardInstance,
    ): void => markReviveLimitUsed(state, ownerPid, effect, sourceInst)

    // 復活時の状態反映：{rested}は場に留まったまま状態を変更、{toHand}は場から除去して手札へ戻す
    // （コアは持ち主のリザーブへ。トラッシュは経由しない。深緑の樹海Lv2）
    const applyRevived = (revived: Revived): boolean => {
        let redirected = false
        // 復活が成立した＝**破壊待機状態が解除された**（TIMING_CHART.md §1.5）。
        // 印を消さないと、以後この個体は「疲労も回復もできず、破壊もされない」ままになる
        delete inst.waiting
        if ("toBurst" in revived) {
            // BS15-004ハンゾウ・シノビ・ドラゴン：トラッシュへ置かれる代わりに持ち主のバーストエリアへ
            // （placeBurstと同じ規則：既にセットしていたバーストはトラッシュへ押し出される。
            // EffectModulesからのimportは循環参照になるためここでは直接書く）
            // 場にいなくても下のカードの破棄・退避・コアの戻しは行う（従来どおり。ここは leaveField の「場にいなければ何もしない」と違う）
            removeFromField(state, ownerPid, inst)
            trashUnderCards(state, ownerPid, inst) // 場を離れるので下のカードは破棄（BS19-X02）
            moveKourinOriginsTo(state, ownerPid, inst, "trash")
            soulCoreLeavesField(player, inst)
            player.reserve += inst.cores
            detachBravesOnLeave(state, ownerPid, inst)
            const replacedBurst = player.burst
            if (replacedBurst !== null) {
                player.trashCards.push(replacedBurst)
            }
            player.burst = inst.cardId
            player.burstSet = true
            delete player.burstRevealedCardId
            // 押し出された旧バーストも「自分でバーストをセットするときに破棄」（Q25570）なので手札に戻せる確認を出す
            if (replacedBurst !== null) tryBurstReturnOnSelfDiscard(state, ownerPid, replacedBurst)
        } else if ("toHand" in revived || "handOrDeckTop" in revived) {
            // 手札を増やせないときは手札に戻る効果自体が発揮しないので、振り替えもしない（Q5341）。
            // 振り替えの判定は場を離れる前に行い、行き先選択へは印で運ぶ
            const handBlocked = "handOrDeckTop" in revived && handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" }) !== null
            const redirect = !handBlocked && bounceRedirectToDeckBottom(state, ownerPid, inst)
            // 場にいなくても下のカードの破棄・退避・コアの戻しは行う（従来どおり。ここは leaveField の「場にいなければ何もしない」と違う）
            removeFromField(state, ownerPid, inst)
            trashUnderCards(state, ownerPid, inst) // 場を離れるので下のカードは破棄（BS19-X02）
            const kourinOrigins = takeKourinOrigins(inst)
            soulCoreLeavesField(player, inst)
            player.reserve += inst.cores
            // handOrDeckTop の対話モードは行き先が決まるまでどのゾーンにも入れない（手札を経由すると手札が増えた誘発が起きる）。
            // 破壊処理の途中では中断できないので、確認は handleAction の末尾で出す
            if (handBlocked) {
                returnCardsToDeckWithOrder(state, ownerPid, ownerPid, [inst.cardId, ...kourinOrigins], true)
                log(state, `${player.name}の${getCard(inst.cardId).name}は、手札が増やせないためデッキの上に置かれた。`)
            } else if ("handOrDeckTop" in revived && state.interactiveTargets) {
                ;(state.pendingReviveDestinations ??= []).push({ pid: ownerPid, cardId: inst.cardId, ...(redirect ? { bounceRedirect: true as const } : {}) })
                if (kourinOrigins.length > 0) player.hand.push(...kourinOrigins)
            } else if (redirect) {
                returnCardsToDeckWithOrder(state, ownerPid, ownerPid, [inst.cardId, ...kourinOrigins], false)
                redirected = true
            } else {
                player.hand.push(inst.cardId, ...kourinOrigins)
                notifyHandGained(state, ownerPid, 1)
            }
            // 器AT：braveStay指定時は、通常の「残す」確認（コア支払い）を経ずに無償・強制で残す
            if (revived.braveStay !== undefined) {
                detachBravesOnLeaveFree(state, ownerPid, inst, revived.braveStay === "rested")
            } else {
                // 合体していたブレイヴを外す（§6.1.1。コアを移した後。§6.3.1）。残さないなら手札へ（§6.3.2。行き先を後で選ぶ handOrDeckTop はトラッシュのまま）
                detachBravesOnLeave(state, ownerPid, inst, false, "toHand" in revived ? "hand" : "trash")
            }
        } else if ("toTegamoto" in revived) {
            // BS42-087-1：破壊されたとき、トラッシュではなくオープンして手元に置く（コアはリザーブ、合体ブレイヴは残すか手元へ。Q22819・Q22820）
            removeFromField(state, ownerPid, inst)
            trashUnderCards(state, ownerPid, inst)
            const kourinOrigins = takeKourinOrigins(inst)
            soulCoreLeavesField(player, inst)
            player.reserve += inst.cores
            player.tegamoto.push(inst.cardId, ...kourinOrigins)
            detachBravesOnLeave(state, ownerPid, inst, false, "tegamoto")
        } else {
            stayOnFieldRevived(state, ownerPid, inst, "keepState" in revived ? inst.isRested === true : revived.rested)
        }
        return redirected
    }

    const revivedLabel = (revived: Revived, redirected = false): string =>
        redirected ? "デッキの一番下に戻った" : "toBurst" in revived ? "バーストとしてセットされた" : "toTegamoto" in revived ? "オープンして手元に置かれた" : "toHand" in revived || "handOrDeckTop" in revived ? "手札に戻った" : "keepState" in revived ? "破壊時の状態のまま自分のフィールドに戻った" : `${revived.rested ? "疲労" : "回復"}状態で自分のフィールドに戻った`

    // 持ち主のフィールド（スピリット）に指定カード名を持つ個体が1体以上いるか
    // （BS05プリンセス・スノーホワイト：自分のフィールドに[ドワッフー・セブン]がいるとき）
    const matchesRequireOwnFieldHasName = (name?: string): boolean => {
        if (name === undefined) return true
        return player.field.spirits.some((s) => getCard(s.cardId).name === name)
    }

    // 発生源の持ち主から見た相手フィールドのシンボル色数（重複除く）がこの値以下か
    // （BS06夢中漂う桃幻郷Lv2：相手フィールドにシンボルが1色しかない間）
    const matchesReviveCondition = (
        condition: Extract<EffectDef, { kind: "reviveOnDestroy" }>["condition"],
        source: CardInstance,
    ): boolean => {
        if (!condition) return true
        if ("selfHasSoulCore" in condition) {
            const has = selfHasSoulCore(state, source) || ((source.waiting?.kind === "destroy" || source.waiting?.kind === "vanish") && source.waiting.soulCoreAtLeave === true)
            return has === condition.selfHasSoulCore
        }
        if ("soulCoreIn" in condition) return soulCoreInZone(state, ownerPid, condition.soulCoreIn)
        if ("selfLinedUp" in condition) return source.linedUpUntilAttackEnd === true // N9（BSC23-030-2）
        if ("dateRange" in condition) return inDateRange(state.matchDate, condition.dateRange)
        if ("ownSpiritMatches" in condition) return fieldCandidates(player, condition.ownSpiritMatches).some((s) => matchesTarget(state, ownerPid, s, condition.ownSpiritMatches, inst.instanceId))
        if ("ownHandAtLeast" in condition) return state.players[ownerPid].hand.length >= condition.ownHandAtLeast
        if ("ownLifeAtMost" in condition) return player.life <= condition.ownLifeAtMost
        if ("ownBurstSet" in condition) return (player.burst !== null) === condition.ownBurstSet
        if ("ownFieldOnlyColor" in condition) return ownFieldOnlyColor(state, ownerPid, condition.ownFieldOnlyColor, condition.spiritsOnly)
        if ("opponentFieldSymbolColorsAtMost" in condition) {
            const oppColors = ownFieldSymbolColors(state, opponentOf(ownerPid))
            return oppColors.size <= condition.opponentFieldSymbolColorsAtMost
        }
        if ("count" in condition) {
            const n = countEffectCounter(state, ownerPid, source, condition.count, costSourceType(source))
            return (condition.atLeast === undefined || n >= condition.atLeast) && (condition.atMost === undefined || n <= condition.atMost)
        }
        const _exhaustive: never = condition
        return unknownCondition("reviveOnDestroy", _exhaustive)
    }

    // cost.kourinStack の重ねる手順。破壊待機を解いて同じ状態で残ったあとに、
    // 通常の《煌臨》と同じ手順（doKourinByMode）で重ねる。『煌臨時』も
    // 「《煌臨》したとき」も通常どおり起きる（BS40-052-2）
    const applyKourinStackAfterRevive = (effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>): void => {
        if (!effect.cost?.kourinStack || kourinStackCardId === undefined) return
        const cardId = kourinStackCardId
        kourinStackCardId = undefined
        const result = doKourinByMode(state, ownerPid, cardId, inst.instanceId, effect.cost.kourinStack, () => {})
        if (result === "failed") {
            log(state, `${getCard(cardId).name}は《煌臨》できなくなったため、重ねなかった。`)
        }
    }

    // source＝発生源の個体。scope:"self" は破壊される個体自身、合体中ブレイヴ由来（BS30-063）は
    // 合体中ブレイヴの走査から引数で渡るブレイヴ（state には置かない）
    const tryEffect = (effect: Extract<EffectDef, { kind: "reviveOnDestroy" }>, sourceName: string, source: CardInstance = inst): boolean => {
        // 「自分のバーストは破棄されない」間は、セットしているバーストを押し出してバーストとして置くこともできない（Q17994。P16-15）
        if ("toBurst" in effect.revived && player.burst !== null && ownBurstDiscardBlocked(state, ownerPid)) return false
        if (effect.returnOnly) return false // PX13 共通：戻るときだけ残る（bounceGate）。破壊・消滅では残らない
        if (forced && effect.id !== forced.effectId) return false
        if (!vanishGate(effect)) return false
        if (!effectActiveAtLevel(effect.levels, level)) return false
        if ("toHand" in effect.revived && handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" })) return false // 手札へ戻れないなら復活しない＝通常どおり破壊される
        if (!matchesTarget(state, ownerPid, inst, effect.filter, inst.instanceId)) return false
        if (!matchesRequireOwnFieldHasName(effect.requireOwnFieldHasName)) return false
        if (!matchesReviveCondition(effect.condition, source)) return false
        if (!matchesWhen(effect.when)) return false
        if (!matchesPhaseTurn(effect.phaseTurn)) return false
        if (oncePerTurnBlocked(effect, source)) return false
        // 「〜できる」＝任意（optional）は、実対戦では持ち主に確認してから確定させる。
        // allowSuspend（destroySpirits のバッチ経由）なら**その場で**確認を出す。
        // それ以外の呼び出し元はまだ中断を受け止められないので、従来どおり保留へ積む
        // （移行の途中。残りの呼び出し元は docs/design/RESUME_STACK.md §7）
        // collect：条件を満たしたのでここで拾う。適用はせず、次のエントリも見に行く（false を返す）
        if (collect) {
            collect.push({ effectId: effect.id, sourceName })
            return false
        }
        if ((effect.optional || effect.cost !== undefined) && state.interactiveTargets && !forced?.skipConfirm) {
            if (skipUnpayable(effect, source, sourceName)) return false
            if (probe) return true // 下見：ここで確認が出る
            if (allowSuspend) {
                suspendReviveConfirm(state, ownerPid, inst, effect.id, source, context)
            } else {
                queueReviveConfirm(state, ownerPid, inst, effect.id, source.instanceId, context)
            }
            return true
        }
        // 任意でない復活（＝確認を出さずに確定する）。"any" は復活しうるので true、
        // "confirm" は確認が出ないので次のエントリを見に行く
        if (probe) return probe === "any"
        const paid = applyCost(effect, source)
        if (paid === "pending") return true // コストの対象の選択待ち（applyReviveCostPick が確定させる）
        if (!paid) return false
        markOncePerTurn(effect, source)
        const name = getCard(inst.cardId).name
        // BS15-030愛の女神ロヴンLv2：復活成立とセットで、場を離れる前にボイドからコアをリザーブへ置く
        if (effect.alsoVoidCoreToReserve) {
            if (hasVoidCoreFromLife(state)) {
                const placed = takeReplacedVoidCores(state, ownerPid, source, getCard(source.cardId).type, effect.alsoVoidCoreToReserve, "reserve")
                if (placed > 0) {
                    player.reserve += placed
                    log(state, `${sourceName}：ライフからコア${placed}個を${player.name}のリザーブに置いた。`)
                    finishReplacedLifeLoss(state, ownerPid, placed)
                }
            } else {
                const placed = coreGainBlocked(state, "void", "reserve", instColors(inst), ownerPid) ? 0 : takeCoreGainAllowance(state, ownerPid, getCard(inst.cardId).type, "void", "reserve", effect.alsoVoidCoreToReserve)
                player.reserve += placed
                log(state, `${sourceName}：ボイドからコア${placed}個を${player.name}のリザーブに置いた。`)
            }
        }
        // BS07ブラックリチュアル：「破壊時効果を発揮した自分のスピリットは手札に戻る」。
        // 既定では復活が成立すると破壊時効果は発揮されないので、場に留める（手札へ戻す）前に先に発揮させる
        noteCoverage(effect, "reviveOnDestroy")
        // BS41-RV009-3（Q6619）：相手の効果による消滅のときはフィールドに残れず、then だけを解決する
        if (effect.thenOnlyOnVanishByOpponent === true && context?.vanishedByOpponent === true) {
            log(state, `${player.name}の${name}は、消滅のためフィールドに残れなかったが、${sourceName}の効果を解決する。`)
            runReviveThen(state, ownerPid, inst, effect, source.instanceId)
            return false
        }
        const redirected = applyRevived(effect.revived)
        log(
            state,
            `${player.name}の${name}は、${sourceName}の効果で${effect.onVanishByOpponent === true || context?.vanishedByOpponent === true ? "消滅せず" : "破壊される代わりに"}${revivedLabel(effect.revived, redirected)}。`,
        )
        applyKourinStackAfterRevive(effect)
        // then（BS19-X05「フィールドに残り、1枚ドローする」）：復活の直後に解決する
        runReviveThen(state, ownerPid, inst, effect, source.instanceId)
        return true
    }

    // self由来（inst自身が持つ reviveOnDestroy）
    for (const effect of getCard(inst.cardId).effects) {
        if (effect.kind !== "reviveOnDestroy") continue
        if (effect.scope !== "self") continue
        if (!entryActive(state, ownerPid, inst, effect, level)) continue
        if (tryEffect(effect, getCard(inst.cardId).name)) return true
    }

    // 【呪滅撃】の実挙動はエンジン側の保持判定で実行する（形A。#1274）。
    // 素持ち3枚（BS14-X02/BS24-X02/BS28-016）の個別 reviveOnDestroy は形が完全に同一
    // （scope:"self"・when:{byOpponent:true}・cost:{opponentLifeOneToTrash:true}・optional・
    // revived:{rested:false}）なので、付与された【呪滅撃】（クイン・メドゥーク BS24-X02-e3）にも
    // 同じ形を合成して適用する。素持ち側の個別エントリは coverage 記録と計画書の id 参照を
    // 保つため残し、現在Lvで有効な同形エントリがある個体では合成しない（二重確認の防止。
    // 素持ちLv帯の外で付与された場合は合成側が働く）
    const hasNativeJumetsugekiBody = getCard(inst.cardId).effects.some(
        (e) =>
            e.kind === "reviveOnDestroy" &&
            e.scope === "self" &&
            e.cost?.opponentLifeOneToTrash === true &&
            effectActiveAtLevel(e.levels, level),
    )
    if (!hasNativeJumetsugekiBody && spiritHasKeyword(state, ownerPid, inst, "jumetsugeki")) {
        const synthesized: Extract<EffectDef, { kind: "reviveOnDestroy" }> = {
            id: "jumetsugeki",
            kind: "reviveOnDestroy",
            levels: null,
            scope: "self",
            when: { byOpponent: true },
            revived: { rested: false },
            cost: { opponentLifeOneToTrash: true },
            optional: true,
        }
        if (tryEffect(synthesized, getCard(inst.cardId).name)) return true
    }

    // 合体中ブレイヴの scope:"self" + whileCombined 由来（BS12-052デス・ヘイズ：
    // 合体しているホスト＝instが破壊されるとき、ブレイヴ自身が持つ「このスピリットは戻る」を代わりに適用する）。
    // effectSources() は合体中ブレイヴも含むが、あちらは scope:"ownAll"（複数対象への一般則）用の走査。
    // scope:"self" はカードの持ち主＝ブレイヴ自身を指すため、ホストと一致するかをここで別途見る。
    // レベルはブレイヴ自身のレベルで判定し（ホストのlevelではない）、tryEffectの内部再判定はlevels:nullで無効化する
    for (const brave of state.players[ownerPid].field.combinedBraves) {
        if (!hostsOf(state.players[ownerPid], brave).some((h) => h.instanceId === inst.instanceId)) continue
        const braveLevel = currentLevel(brave).level
        for (const effect of getCard(brave.cardId).effects) {
            if (effect.kind !== "reviveOnDestroy") continue
            if (effect.scope !== "self" || effect.whileCombined === undefined) continue
            if (!entryActive(state, ownerPid, brave, effect, braveLevel, inst)) continue
            if (tryEffect({ ...effect, levels: null }, getCard(brave.cardId).name, brave)) return true
        }
    }

    // ownAll由来（持ち主フィールドの発生源から）。levelsは発生源のレベル条件のため、
    // instのlevelを見るtryEffectは使わず発生源のsourceLevelで判定する。
    // effectSources() でこのターンだけの仮想発生源（マジックが貸した継続効果。BS05リアニメイト）も含める
    // opponentAll は相手側の発生源だけが持つ（発生源の持ち主の相手のスピリットが対象）
    const sources = [
        ...effectSources(state, ownerPid).map((source) => ({ source, sourcePid: ownerPid })),
        ...effectSources(state, opponentOf(ownerPid)).map((source) => ({ source, sourcePid: opponentOf(ownerPid) })),
    ]
    for (const { source, sourcePid } of sources) {
        const sourceLevel = source.waiting?.kind === "vanish" && source.waiting.levelAtVanish !== undefined ? source.waiting.levelAtVanish : currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "reviveOnDestroy") continue
            if (effect.returnOnly) continue
            if (effect.lentOnly && !isVirtualSource(source)) continue
            if (!vanishGate(effect)) continue
            if (forced && (effect.id !== forced.effectId || (forced.sourceInstanceId !== undefined && source.instanceId !== forced.sourceInstanceId))) continue
            if (sourcePid === ownerPid ? effect.scope !== "ownAll" && effect.scope !== "chosenInstance" : effect.scope !== "opponentAll") continue
            // chosenInstance（BS21-077）：targetChoiceLendThisTurn で選んだ1体だけ
            if (effect.scope === "chosenInstance" && source.lentChoiceInstanceId !== inst.instanceId) continue
            if (!entryActive(state, sourcePid, source, effect, sourceLevel)) continue
            // pickMany / reviveGroupAll：グループの先頭で戻す体が決まっていれば、選ばれた体だけが確認・コストなしで戻る
            const pickedBodies = effect.pickMany || effect.reviveGroupAll ? state.destroyGroup?.pickMany?.[`${source.instanceId}:${effect.id}`] : undefined
            const isIncludedSelf = effect.scope === "ownAll" && effect.includeSelf === true && source.instanceId === inst.instanceId
            const skipFilterForAllOwn = effect.reviveGroupAll === "allOwnSpirits" && pickedBodies !== undefined && pickedBodies.includes(inst.instanceId)
            if (!isIncludedSelf && !skipFilterForAllOwn && !matchesTarget(state, ownerPid, inst, effect.filter, source.instanceId)) continue
            if (pickedBodies !== undefined && !pickedBodies.includes(inst.instanceId)) continue
            if (effect.keywordFilter && ![effect.keywordFilter].flat().some((k) => spiritHasKeyword(state, ownerPid, inst, k))) continue
            // BS03エスケープルート：カード静的な family 配列の要素数が指定数以上のスピリットのみ対象
            if (effect.minFamilies !== undefined && getCard(inst.cardId).family.length < effect.minFamilies) continue
            if (!matchesReviveCondition(effect.condition, source)) continue
            if (!matchesWhen(effect.when)) continue
            if (!matchesPhaseTurn(effect.phaseTurn)) continue
            if (oncePerTurnBlocked(effect, source)) continue
            // collect：条件を満たしたのでここで拾う。適用はせず、次の発生源も見に行く
            if (collect) {
                collect.push({
                    effectId: effect.id,
                    sourceName: getCard(source.cardId).name,
                    sourceInstanceId: source.instanceId,
                    sourceCardId: source.cardId,
                    sourcePid,
                    ...(effect.perDestroyed || pickedBodies !== undefined ? { perDestroyed: true as const } : {}),
                    ...(effect.pickMany || effect.reviveGroupAll || effect.cost?.coresToLeaving !== undefined ? { pickMany: true as const } : {}),
                })
                continue
            }
            if (effect.cost?.coresToLeaving !== undefined) {
                if (skipUnpayable(effect, source, getCard(source.cardId).name)) continue
                if (probe === "any" || probe === "confirm") return true
                if (!startCoresToLeavingForDestroy(state, ownerPid, source, effect, inst, context)) continue
                markOncePerTurn(effect, source)
                return true
            }
            // optional は self 由来と同じ扱い（発生源は source 側＝oncePerTurn の記録先）。
            // allowSuspend が渡っていれば**その場で**確認を出す（渡っていなければ従来どおり保留へ）
            if ((effect.optional || effect.cost !== undefined) && state.interactiveTargets && !forced?.skipConfirm && pickedBodies === undefined) {
                if (skipUnpayable(effect, source, getCard(source.cardId).name)) continue
                if (probe) return true // 下見：ここで確認が出る
                if (allowSuspend) {
                    suspendReviveConfirm(state, ownerPid, inst, effect.id, source, context)
                } else {
                    queueReviveConfirm(state, ownerPid, inst, effect.id, source.instanceId, context)
                }
                return true
            }
            // 任意でない復活。"any" は復活しうるので true、"confirm" は次の発生源を見に行く
            if (probe === "any") return true
            if (probe) continue
            const paid = pickedBodies !== undefined ? true : applyCost(effect, source)
            if (paid === "pending") return true // コストの対象の選択待ち（applyReviveCostPick が確定させる）
            if (!paid) continue
            markOncePerTurn(effect, source)
            const name = getCard(inst.cardId).name
            if (effect.alsoVoidCoreToReserve) {
                if (hasVoidCoreFromLife(state)) {
                    const placed = takeReplacedVoidCores(state, ownerPid, source, getCard(source.cardId).type, effect.alsoVoidCoreToReserve, "reserve")
                    if (placed > 0) {
                        player.reserve += placed
                        log(state, `${getCard(source.cardId).name}：ライフからコア${placed}個を${player.name}のリザーブに置いた。`)
                        finishReplacedLifeLoss(state, ownerPid, placed)
                    }
                } else {
                    const placed = coreGainBlocked(state, "void", "reserve", instColors(source), ownerPid) ? 0 : takeCoreGainAllowance(state, ownerPid, getCard(source.cardId).type, "void", "reserve", effect.alsoVoidCoreToReserve)
                    player.reserve += placed
                    log(state, `${getCard(source.cardId).name}：ボイドからコア${placed}個を${player.name}のリザーブに置いた。`)
                }
            }
            // F47-25：残す個体へボイドからコアを置く（消滅では維持コア割れ判定の前に置く）
            if (effect.alsoVoidCoreToRevived) placeVoidCoresOnRevived(state, ownerPid, inst, source, effect.alsoVoidCoreToRevived)
            // BS07ブラックリチュアル：場に留める（手札へ戻す）前に破壊時効果を先に発揮させる
            noteCoverage(effect, "reviveOnDestroy")
            const redirected = applyRevived(effect.revived)
            applyKourinStackAfterRevive(effect)
            log(
                state,
                `${player.name}の${name}は、${getCard(source.cardId).name}の効果で${effect.onVanishByOpponent === true || context?.vanishedByOpponent === true ? "消滅せず" : "破壊される代わりに"}${revivedLabel(effect.revived, redirected)}。`,
            )
            // then は scope:"self\" と同じく復活の直後に解決する（SD15-X01「手札に戻る。その後、1枚ドローする」）
            runReviveThen(state, ownerPid, inst, effect, source.instanceId)
            return true
        }
    }

    // 同時復活（pickMany / reviveGroupAll）で発生源が先に手札へ戻って場を離れた後でも、
    // 先頭で確定した体リストに載っていれば残りの体も戻せる（BS33-043-1）
    if (forced?.sourceInstanceId !== undefined && forced.sourceCardId !== undefined && forced.sourcePid !== undefined && !collect && !probe) {
        const pickedBodies = state.destroyGroup?.pickMany?.[`${forced.sourceInstanceId}:${forced.effectId}`]
        if (pickedBodies?.includes(inst.instanceId)) {
            const effect = getCard(forced.sourceCardId).effects.find((x): x is Extract<EffectDef, { kind: "reviveOnDestroy" }> => x.kind === "reviveOnDestroy" && x.id === forced.effectId)
            if (
                effect &&
                (effect.pickMany || effect.reviveGroupAll) &&
                vanishGate(effect) &&
                !("toHand" in effect.revived && handGainDenial(state, { pid: ownerPid, from: "field", cause: "effect" }))
            ) {
                if (effect.alsoVoidCoreToRevived) placeVoidCoresOnRevived(state, ownerPid, inst, undefined, effect.alsoVoidCoreToRevived)
                noteCoverage(effect, "reviveOnDestroy")
                const redirected = applyRevived(effect.revived)
                log(
                    state,
                    `${player.name}の${getCard(inst.cardId).name}は、${getCard(forced.sourceCardId).name}の効果で${effect.onVanishByOpponent === true || context?.vanishedByOpponent === true ? "消滅せず" : "破壊される代わりに"}${revivedLabel(effect.revived, redirected)}。`,
                )
                runReviveThen(state, ownerPid, inst, effect, forced.sourceInstanceId)
                return true
            }
        }
    }

    return false
}
