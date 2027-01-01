// 行動可否判定（召喚条件、コスト支払い可否など）
// 各関数はエラー理由の文字列を返し、問題なければ null を返す
import { FROM_HAND, tegamotoUseFrom, type UseFrom } from "../../../shared/rules/handCardTax"
import { nexusCostZone, nexusSourceCard, nexusUseFrom, type SetNexusSource } from "./nexusSource"
import { reservePayableToTrash } from "../../../shared/rules/soulCoreTrashBlock"
import { borrowedFlashAttackEntry, hasSelectableActionMode } from "../../../shared/rules/activation"
import { attackingIds, battleSides, isAttacking } from "../../../shared/rules/battleSides"
import { canCoAttackGroup } from "../../../shared/rules/coAttack"
import { instEffectsSuppressed } from "../../../shared/rules/level"
import { grandwalkerSkillBlockedFor, grandwalkerTenshinBlockedFor, nexusInstances, nexusKindRules } from "../../../shared/rules/grandwalker"
import { combatants, containsTenshinAction, findCombatant } from "../../../shared/rules/tenshin"

import { } from "../../../shared/rules/endStepLock"
import { attackStepUnavailable } from "../../../shared/rules/attackStepGate"
import { nextStep } from "../../../shared/rules/stepOrder"
import { canPayLife, lifeCostQuery } from "./lifeGate"
import { magicUseTaxDenial, reserveTaxPayDenial } from "./effectTax"
import { handCardUseTaxDenial } from "../../../shared/rules/handCardTax"
import { nexusMillPayAmount } from "./nexusPay"
import { normalLifeOf } from "./lifeCores"
import type { SummonOrigin, SummonPreludeTarget } from "../../../shared/rules/summonPrelude"
import { validateSummonPreludeAndCost } from "./summonPrelude"
import { coreGainAllowed } from "./coreGainCap"
import { coreRemovalAllowed, coreRemovalCapacity } from "./coreGate"
import { validateAttackSelfCoreToll } from "./attackToll"
import { combinedGateOk, effectStoppedFor, entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { moveCardCandidates } from "./actions/moveCardsCandidates"
import type { CardData, CardInstance, CardType, Color, EffectAction, GameState, PaySource, PlayerId, TimedContent } from "../type"
import { summonFromHandFreeCandidateMatches, summonZoneCards, summonZones } from "./summon"
import { summonConditionIgnoreNeedsSoulCore, summonDenial } from "./summonGate"
import { summonOppReservePayAmount, validateSummonOppReserve } from "../../../shared/rules/oppReservePay"
import { summonExtraDiscardPlan, summonExtraExcludePlan } from "./summonCostRules"
import { fieldSoulCostLeftDenial, normalCoresOn, normalReserveOf, soulCoreInReserve, soulCoreOnInstance } from "./soulCore"
import { activatedConditionsDenial } from "../../../shared/rules/activatedCondition"
import { setBurstDenial } from "../../../shared/rules/setBurst"
import { committedSummonReserve, coresForLevel, currentLevel, findNexus, findSpirit, getCard, instMinLevelCores, summonMinCores, opponentOf, placedCoresForSummon, findBattler } from "./GameState"
import { instKind, mustAttackOnceBlocksEnd, mustBeAttackTargetIds, mandatoryAttackTargets, activatedActionResolvable, braveCombineOntoSelfCandidates, cardHasColor, altSummonFromHandCheck, attackOncePerTurnLimitApplies, attackOncePerTurnByCostLimitApplies, attackTotalOncePerTurnLimitApplies, attackTotalBySymbolLimitApplies, canAttackInCurrentPosture, instCantAttack, cantActByTimed, directAttackFilter, instCostCantAct, instSingleCoreCantAct, instCantAttackByOpponentCost, instCantAttackByCost, timedCantAttackByCost, attackTollTotal, attackPayTollCount, attackHandDiscardRequirement, instCantAttackByFewOwnSpirits, isImajinBrave, mustAttackThisTurn, summonLevelCostBonus, summonLv1Lock, hostsForWhileCombined, hostAvailableImajinSlots, matchingImajinSlots, payAssistCandidates, magicPayAssistCandidates, mustAttackFirst, battlers, allBraveHosts, isSagaBrave, matchesAnyBraveCondition } from "../../../shared/rules"
import { oncePerTurnByNameDenial } from "../../../shared/rules/magicUse"
import type { AltSummonFromHandOption } from "../../../shared/rules"
import { attackInsteadDenial } from "../../../shared/rules/onstage"
import { isCombineBanned } from "../../../shared/rules/combineBan"
import { cardHasFamily, onlyUsableDenial, canDiscardHand, costExhaustLocked, cardCoreIntakeSelfOnly, deckMillBlockedByRule, activeFlashSummonFromHand, activeSummonTrashCoreToFieldGrant, flashSummonEntryIsFlashEffect, flashSummonPayableInstanceIds, validateFlashTrashExcludeIndices, handCardBanned, tegamotoCardsBanned, isFlashHandSummon, isMagicCard, magicEffectsOf, magicUseWindowDenial, mainStepReservePayableIds, normalWithSoulCoreEffect, ownHandKeyword, soulSokuNonAliasFieldPay, soulSokuPayError, zoneSpiritEffectsDisabled, isFlashFreeSummon, reserveOrGrandwalkerEffect, grandwalkerPayTotal, onsokuFieldCoreCap, validateGrandwalkerPay, trashCoreToFieldPayTotal, trashCoreToFieldPrecheck, validateTrashCoreToFieldPay, type GrandwalkerPayEntry, type TrashCoreToFieldPayEntry } from "../../../shared/rules"
import { tegamotoUsageOptions } from "../../../shared/rules/handUsage"
import { trashMagicConditionDenial } from "../../../shared/rules/trashMagic"
import { swapWithHandCheck } from "../../../shared/rules/handSwap"
import { summonModeAvailable, type SummonMode } from "../../../shared/rules/summonModes"
import { battleSwapSummonCheck, canCombineBraveCount, isSummonableCardType } from "../../../shared/summon"
import { blockDestroyCandidates, blockDestroyTolls, blockExhaustSpiritCandidates, blockExhaustSpiritRequired, blockFieldCoreTollCount, blockHeavyExhaustCandidates, blockHeavyExhaustRequired, blockHeavyExhaustTolls, blockSelfCoreTollReason, blockSpiritCoreCandidates, blockSpiritCoreRequired, blockSpiritCoreTolls, blockSpiritCoreMovePayable, blockSpiritCoreMoveRequired, blockMinLevelSum, blockPayCost, blockReserveTollReason, blockReserveToTrashCount, blockRequiredCount, canBlock, designatedBlockerIds, matchesDirectedAttackFilter, mandatoryDirectAttackTargetIds, mustBlockDuty } from "../../../shared/block"
// コスト計算は shared/cost.ts に一本化（クライアントの表示計算と同一実装）。
// effectiveCost は多数の箇所から RuleValidator 経由で import されているため再エクスポートで名前を残す
import { canCastMagicBySoulCoreOnly, canPayNexusCostByMill, canPayNexusCostByReserveOneCore, canPaySummonCostByHandDiscard, effectiveCost, validateExReductionTrash, findSokuFreeSummonSource, hasMagicCostLock, hasMagicColorBan, hasMagicBanAll, hasMagicRestriction, oncePerTurnMagicLimitReached, magicSurcharge, optionalSummonCosts, ownFieldSymbolColors, cantSummonByCostDenial, currentSummonCost, selfMillDeckSpec, summonSoulCoreDiscount, soulCorePaymentError, summonSurcharge } from "../../../shared/cost"
import { summonVoidToll, voidTollPayable } from "../../../shared/rules/summonToll"
import { summonCostAllPayment } from "../../../shared/rules/summonCostAll"
export { effectiveCost }
import { boardResistanceAgainst, flashUseDenial, timedContentsOn, magicUseBanKind, cantSpiritStateBrave, instColors, lentSpiritsOf, matchesBraveCondition, timedMagicLocked, spiritHasKeyword, noteHeldKeyword, mustBlockGrantMatches } from "../../../shared/rules"
import { activeConstraints, effectiveBp, effectSources, hasGlobalConstraint, hasKeyword, isResisted, matchesFamilyFilter, tenshoCandidates, tenshoSpecOf, costPayPlan, refreshLevelAsOverrides } from "./EffectModules"
import { cantCombineWithBrave, magicMinPayCost, soulCoreToTrashBlocked } from "../../../shared/rules/constraints"

import { magicConditionFailure } from "../../../shared/magicCondition"
import { isOnceUsed, isOncePerBattleUsed, onceNameKey, usedCountThisTurn, usedNameCountThisTurn } from "./oncePerTurn"
import { effectCostDiscountNexus, unpayablePayReason } from "./actions/pay"
import { kourinOriginResolvableMagicCandidates, magicTargetMissing } from "./magic/targetRequirement"
import { checkHandFlashTimingError, checkMainTimingError, magicUseTiming } from "../../../shared/magicTiming"

export function checkMainTiming(state: GameState, pid: PlayerId): string | null {
    return checkMainTimingError(state, pid)
}

// コスト支払いの妥当性検証。paySources 未指定・空ならリザーブのみで cost を賄えるか見る。
// need はコストと「置くコア（維持コア）」の合計。
// フィールドのコア（paySources）はコストにも置くコアにも充当できる（利用者確認 2026-08-01）ため、
// 上限は need であって cost ではない
export function validatePaySources(
    state: GameState,
    pid: PlayerId,
    need: number,
    paySources: PaySource[] | undefined,
    paySoulCoreFromReserve?: boolean,
    sourceKeep?: { instanceId: string; keepCores: number },
    extraReserve?: { normal: number; soul: boolean },
    // paySoulCoreFromReserve がコスト（トラッシュ行き）のときだけ true。維持コア行き（placeSoulCoreFromReserve）と区別する
    soulReserveToTrash = false,
    // 自動計画（autoPayPlan/summonPayPlan）の includeSoulCore が維持コア行きに変換される支払いだけ true。
    // 手動指定の includeSoulCore（コスト行き）と区別する
    soulFieldAsMaintain = false,
): string | null {
    const player = state.players[pid]
    const extraNormal = extraReserve?.normal ?? 0
    const extraSoul = extraReserve?.soul === true
    const soulFromReserve = paySoulCoreFromReserve === true
    // opponentNoSoulCoreToTrash（BS49-073・BS51-075）：[ソウルコア]をコストとしてトラッシュに置く支払いはできない（維持コア行きは可）
    if (soulCoreToTrashBlocked(state, pid) && (soulReserveToTrash || (!soulFieldAsMaintain && (paySources ?? []).some((src) => src.includeSoulCore === true)))) {
        return "[ソウルコア]をトラッシュに置けません"
    }
    if (soulFromReserve && !soulCoreInReserve(player) && !extraSoul) return "リザーブに[ソウルコア]がありません"
    // 案B-inside: reserve の数値には[ソウルコア]が含まれる。使わないなら通常コアぶんを差し引く
    // 召喚中の維持コアとして確保済みのぶんも、まだ引かれていないだけで使えない（#771）
    const usableReserve = (soulFromReserve ? player.reserve + extraNormal + (extraSoul ? 1 : 0) : normalReserveOf(player) + extraNormal) - committedSummonReserve(state, pid)
    if (!paySources || paySources.length === 0) {
        if (usableReserve < need) return "コアが足りません"
        return null
    }
    const seen = new Set<string>()
    let total = 0
    let soulIncluded = false
    for (const src of paySources) {
        if (seen.has(src.instanceId)) return "支払い元が重複しています"
        seen.add(src.instanceId)
        // [ソウルコア]込みの支払い（2026-10-06 ユーザー確認: 個体の上の[ソウルコア]もコストとして使える）。
        // [ソウルコア]は1個なので、含める指定ができる支払い元は1か所まで
        if (src.includeSoulCore === true || src.soulCoreToMaintain === true) {
            if (src.includeSoulCore === true && src.soulCoreToMaintain === true) {
                return "[ソウルコア]をコストと維持コアの両方に使うことはできません"
            }
            if (soulIncluded) return "[ソウルコア]を含める支払い元は1か所までです"
            if (!soulCoreOnInstance(player, src.instanceId)) return "その支払い元に[ソウルコア]が載っていません"
            soulIncluded = true
        }
        const inst = findBattler(player, src.instanceId) ?? findNexus(player, src.instanceId)
        if (!inst) return "支払い元が見つかりません"
        if (src.count < 1) return "支払うコア数が不正です"
        // 案B-inside: coresには[ソウルコア]が含まれる。[ソウルコア]込みの指定なら全コア、
        // そうでなければ[ソウルコア]を差し引いた通常コア数が支払い上限
        const capacity = src.includeSoulCore === true || src.soulCoreToMaintain === true ? inst.cores : inst.cores - (soulCoreOnInstance(player, src.instanceId) ? 1 : 0)
        if (src.count > capacity) return "支払い元のコアが足りません"
        if (sourceKeep !== undefined && src.instanceId === sourceKeep.instanceId && inst.cores - src.count < sourceKeep.keepCores) return "このスピリットのコアは、レベルを維持できる数を下回って使うことはできません"
        // 「コアを取り除けない」は**プレイヤーの操作でも取り除けない**（通常コアのみ保護時は soulCore 指定の有無で判定）
        const takesSoul = src.includeSoulCore === true || src.soulCoreToMaintain === true
        const normalNeed = takesSoul ? src.count - 1 : src.count
        const payCap = coreRemovalCapacity(state, { ownerPid: pid, target: inst, amount: src.count, cause: "cost", actorPid: pid })
        if ((takesSoul && !payCap.soul) || payCap.normal < normalNeed || coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: src.count, cause: "cost", actorPid: pid }) < src.count) return "そのカードのコアは支払いに使えません"
        total += src.count
    }
    if (total > need) return "必要数を超えてコアを支払うことはできません"
    if (usableReserve < need - total) return "コアが足りません"
    return null
}

// blockCost fieldCoreToTrash（BS25-015）：ブロックの追加コストとして、フィールドのコアをトラッシュに置く。
// リザーブからは払えないので、支払いは block アクションの paySources でその分以上賄えていなければならない
// （blockPayCost と同時にあるときは、超えた分がそちらのフィールド払いになる）。
// ブロックする個体自身の維持コアも使えない（制約 blockPayCost と同じ限定。宣言と同時に消滅させないため）
function validateFieldCoreBlockToll(
    state: GameState,
    pid: PlayerId,
    blockerInstanceId: string,
    need: number,
    paySources: PaySource[] | undefined,
): string | null {
    if (!paySources || paySources.length === 0) return `フィールドのコア${String(need)}個をトラッシュに置かないとブロックできません`
    const player = state.players[pid]
    const seen = new Set<string>()
    let total = 0
    for (const src of paySources) {
        if (seen.has(src.instanceId)) return "支払い元が重複しています"
        seen.add(src.instanceId)
        const inst = findBattler(player, src.instanceId) ?? findNexus(player, src.instanceId)
        if (!inst) return "支払い元が見つかりません"
        if (src.count < 1) return "支払うコア数が不正です"
        if (src.count > inst.cores) return "支払い元のコアが足りません"
        // ブロックの支払いに維持コア行きは無い。soulCoreToMaintain 指定でも実際はトラッシュ行きになるため、
        // opponentNoSoulCoreToTrash 中は includeSoulCore と同じく弾く
        if (soulCoreToTrashBlocked(state, pid) && src.soulCoreToMaintain === true) return "[ソウルコア]をトラッシュに置けません"
        if (src.instanceId === blockerInstanceId && inst.cores - src.count < instMinLevelCores(inst)) {
            return "ブロックするスピリットの維持コアを支払いに使うことはできません"
        }
        // 「コアを取り除けない」は**プレイヤーの操作でも取り除けない**
        const takesSoul = src.includeSoulCore === true || src.soulCoreToMaintain === true
        const normalNeed = takesSoul ? src.count - 1 : src.count
        const payCap = coreRemovalCapacity(state, { ownerPid: pid, target: inst, amount: src.count, cause: "cost", actorPid: pid })
        if ((takesSoul && !payCap.soul) || payCap.normal < normalNeed || coreRemovalAllowed(state, { ownerPid: pid, target: inst, amount: src.count, cause: "cost", actorPid: pid }) < src.count) return "そのカードのコアは支払いに使えません"
        total += src.count
    }
    if (total < need) return `フィールドのコア${String(need)}個をトラッシュに置かないとブロックできません`
    return null
}

function paySourcesTotal(paySources: PaySource[] | undefined): number {
    return (paySources ?? []).reduce((sum, s) => sum + s.count, 0)
}

export { isFlashHandSummon }

export function validateSummon(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    paySources?: PaySource[],
    level?: number,
    substituteInstanceId?: string,
    discardHandIndices?: number[],
    // 指定時は**ダイレクトブレイヴ**（合体先のスピリットを選んで、合体した状態で召喚する）。
    // docs/design/BRAVE.md §5。省略時、ブレイヴは**スピリットとして**通常どおり召喚される（§1.1）
    braveTargetInstanceId?: string,
    // 指定時は kind:"altSummonFromHand" の代替召喚（BS10-058）：召喚コストを支払わず、
    // 指定したネクサスをデッキの下に戻すことがコストになる
    altSummonNexusInstanceIds?: string[],
    shinsokuAssistInstanceIds?: string[],
    exReductionTrashIndices?: number[],
    paySoulCoreFromReserve?: boolean,
    placeSoulCoreFromReserve?: boolean,
    sokuFreeChoice?: boolean, // kind:"sokuFreeSummon" の使用時確認の答え（doSummon と同じ意味）
    extraDiscardHandIndices?: number[], // kind:"summonExtraDiscard" の追加コストで破棄する手札（discardHandIndices はコストの肩代わり用で別物）
    payOffInstanceId?: string, // kind:"summonPayOff"：破壊することで召喚コストを払ったものとして扱う個体
    // 手元から「手札にあるときと同様に」召喚する（手札へ一時的に移して検証する）。手札に限った使用禁止は掛からない（Q2592 と同じ考え方。#528）
    fromTegamoto?: boolean,
    cores?: number,
    millDeckCount?: number,
    oppReserveCores?: number,
    useOptionalCost?: number,
    modeArg?: SummonMode,
    preludeTargets?: SummonPreludeTarget[],
    payAllCost?: number, // F47-33：「payAllCostコストで召喚コストすべてを支払う」を選んだときの額
    extraExcludeTrashIndices?: number[], // kind:"summonExtraExclude" の追加コストでトラッシュから除外するカード（CB06-041）
    fromTegamotoFaceDown?: boolean, // 裏向きの手元から召喚する（Q649・Q653〜Q658）
    grandwalkerPay?: GrandwalkerPayEntry[], // 【音速】（#2525）：召喚コストのうち創界神ネクサスのコアをボイドに置いて支払う分
    tegamotoIndex?: number, // 手元／裏向き手元での元の位置（handIndex は手札末尾の写しの位置。#2559）
    trashCoreToFieldPay?: TrashCoreToFieldPayEntry[], // F5253-29（BS53-029）：召喚コストを自分のトラッシュの[ソウルコア]以外のコアをスピリット/創界神ネクサスに置いて支払う分
    flashTrashExcludeIndices?: number[], // F54C-10（BS54-X06・Q8556）：フラッシュ召喚時にトラッシュからゲームから除外してコストを下げるカード
): string | null {
    const player = state.players[pid]
    const cardId = player.hand[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const card = getCard(cardId)
    const banned = fromTegamotoFaceDown === true ? tegamotoCardsBanned(state, pid, undefined, true) : fromTegamoto === true ? tegamotoCardsBanned(state, pid, cardId) : handCardBanned(state, pid, cardId)
    if (banned) return banned
    const summonUseFrom = fromTegamotoFaceDown === true ? tegamotoUseFrom(true, cardId) : fromTegamoto === true ? tegamotoUseFrom(false, cardId) : FROM_HAND
    // ブレイヴは単体で場に出すと**スピリットとして扱われる**ので、どちらもここを通る（§1.1）
    if (!isSummonableCardType(card.type)) return "スピリットカードではありません"

    // 相手はブレイヴをスピリット状態にできない＝合体先を指定しないブレイヴの召喚を止める
    if (card.type === "brave" && braveTargetInstanceId === undefined && cantSpiritStateBrave(state, pid)) {
        return "相手の効果により、ブレイヴをスピリット状態にできません"
    }

    if (braveTargetInstanceId !== undefined) {
        if (card.type !== "brave") return "ブレイヴカードではありません"
        const host = (isSagaBrave(cardId) ? allBraveHosts(player) : battlers(player)).find((sp) => sp.instanceId === braveTargetInstanceId)
        if (host === undefined) return "合体先のスピリットが自分のフィールドにいません"
        if (getCard(host.cardId).type === "brave") return "スピリット状態のブレイヴにはブレイヴを合体できません"
        if (!canCombineBraveCount(state, pid, host, cardId)) return "そのスピリットには既にブレイヴが合体しています"
        if (cantCombineWithBrave(state, pid, host, cardId)) return "そのスピリットは合体できません"
        if (isCombineBanned(state, pid, host, cardId, undefined, fromTegamoto !== true)) return "効果により、合体できません"
        const condOk = isImajinBrave(cardId)
            ? matchingImajinSlots(state, pid, host, cardId, hostAvailableImajinSlots(host)).length > 0
            : matchesAnyBraveCondition(state, pid, host, cardId)
        if (!condOk) return "そのスピリットは合体条件を満たしていません"
        // 合体中のブレイヴはコアを持たない（Lv1が0コア）。レベル指定・置くコア指定は受け付けない（Q1206）
        if (level !== undefined && level !== 1) return "ダイレクトブレイヴではレベルを指定できません"
        if (cores !== undefined && cores > 0) return "ダイレクトブレイヴではコアを置けません"
    }

    if (payAllCost !== undefined && substituteInstanceId !== undefined) {
        return "この支払い方では入れ替え召喚できません"
    }
    // kind:"battleSwapSummon"：バトル中の自分のスピリット1体を手札に戻すことを**追加コスト**として、
    // フラッシュで疲労状態の召喚を行う。「コストを支払わずに」が無いので召喚コストは通常どおり支払う。
    // 判定本体は共有層の battleSwapSummonCheck。クライアントの発動可否表示と同じ実装を通し、
    // 「UIにボタンが出るのにサーバーが弾く」ズレを構造的に防ぐ
    if (substituteInstanceId !== undefined) {
        const swap = battleSwapSummonCheck(state, pid, handIndex, substituteInstanceId)
        if (typeof swap === "string") return swap
        // 召喚コスト＋維持コアを通常どおり支払えるか。支払い元の妥当性はサーバー専用なので共有層に置かない。
        // フィールドのコアも支払い元にできる（【神速】のリザーブ限定は掛からない）
        if (!voidTollPayable(state, pid, summonVoidToll(state, card, pid, undefined))) return "リザーブのコアが足りず、ボイドに置けません"
        const swapPayError = validatePaySources(state, pid, swap.totalCores, paySources)
        if (swapPayError) {
            return swapPayError === "コアが足りません"
                ? `コアが足りません（コスト+置くコアで${swap.totalCores}個必要）`
                : swapPayError
        }
        return null
    }

    const flashZone = fromTegamotoFaceDown === true ? "tegamotoFaceDown" : fromTegamoto === true ? "tegamoto" : "hand"
    // 召喚の方式は操作に明示された mode だけで分岐する（支払いから推し量らない。#1756）
    const mode: SummonMode = modeArg ?? { kind: "normal" }
    switch (mode.kind) {
        case "normal":
        case "soku":
        case "soulSoku":
        case "flashSummon":
        case "soulCoreToTrash":
            break
        case "resshinsoku":
            return validateResshinsokuSummon(state, pid, handIndex)
        default: {
            const exhaustive: never = mode
            return `未対応の召喚の方式です: ${String(exhaustive)}`
        }
    }
    if (!summonModeAvailable(state, pid, cardId, mode, flashZone)) {
        return "その召喚の方式は使えません"
    }
    const isSoulCoreToTrash = mode.kind === "soulCoreToTrash"
    const isFlashGwPay = mode.kind === "flashSummon" && mode.grandwalkerPaySourceId !== undefined
    const isTrashCoreToField = mode.kind === "flashSummon" && mode.trashCoreToFieldPay === true
    const trashCoreGrant = isTrashCoreToField ? activeSummonTrashCoreToFieldGrant(state, pid, cardId) : undefined
    const trashCorePreErr = trashCoreToFieldPrecheck(
        isTrashCoreToField,
        trashCoreGrant,
        trashCoreToFieldPay,
        altSummonNexusInstanceIds !== undefined || payOffInstanceId !== undefined || (discardHandIndices?.length ?? 0) > 0 || (shinsokuAssistInstanceIds?.length ?? 0) > 0 || (oppReserveCores ?? 0) > 0 || (millDeckCount ?? 0) > 0 || payAllCost !== undefined,
    )
    if (trashCorePreErr) return trashCorePreErr
    // 【音速】（#2525）：この方式で召喚するときだけ創界神支払い（grandwalkerPay）を受け付ける（トラッシュコア払い時は混ぜられない・Q8347）
    const onsokuEntry = mode.kind === "flashSummon" && !isTrashCoreToField ? reserveOrGrandwalkerEffect(state, pid, cardId, flashZone) : undefined
    const isOnsoku = onsokuEntry !== undefined && mode.kind === "flashSummon" && mode.effectId === onsokuEntry.id
    if (!isOnsoku && grandwalkerPay !== undefined && grandwalkerPay.length > 0) {
        return "この召喚では創界神ネクサスのコアで召喚コストを支払えません"
    }
    const isNormalWithSoulCore = mode.kind === "flashSummon" && !isTrashCoreToField && normalWithSoulCoreEffect(state, pid, cardId, flashZone)?.id === mode.effectId
    const flashSummon = mode.kind !== "normal" && !isSoulCoreToTrash
    const isSoku = mode.kind === "soku"
    const isSoulSoku = mode.kind === "soulSoku"
    const isFlashFree = isFlashFreeSummon(state, pid, cardId, flashZone)
    // メインで神速・神速封印を選んだら、支払いはリザーブだけに固定する（Q5396・Q16828。sokuPaySourceGrant 例外可）
    if (!state.isFlashTiming && (mode.kind === "soku" || mode.kind === "flashSummon")) {
        const allowedIds = mainStepReservePayableIds(state, pid, mode.kind, cardId)
        if (
            (paySources?.some((src) => src.count > 0 && !allowedIds.has(src.instanceId)) ?? false) ||
            altSummonNexusInstanceIds !== undefined ||
            payOffInstanceId !== undefined ||
            (discardHandIndices?.length ?? 0) > 0 ||
            (shinsokuAssistInstanceIds?.length ?? 0) > 0 ||
            (oppReserveCores ?? 0) > 0 ||
            (millDeckCount ?? 0) > 0
        ) {
            return "この召喚は、コアをリザーブから支払う必要があります"
        }
    }
    if (isSoku && ownHandKeyword(state, cardId, "soku")) {
        const sokuEntry = card.effects.find((e) => e.kind === "keyword" && e.keyword === "soku")
        if (sokuEntry) noteCoverage(sokuEntry, "keyword")
    }
    if (isSoulSoku) {
        const soulSokuEntry = card.effects.find((e) => e.kind === "keyword" && e.keyword === "soulSoku")
        if (soulSokuEntry) noteCoverage(soulSokuEntry, "keyword")
    }
    if (mode.kind === "flashSummon") {
        const flashEntry = activeFlashSummonFromHand(state, pid, cardId, flashZone)
        // 裏向き手元からの召喚では doSummonFromTegamoto が一時的に手札末尾へ写しているため、本物の手札枚数（length - 1）で判定する
        if (flashEntry?.payment === "normal" && "requireOtherHandAtLeast" in flashEntry && flashEntry.requireOtherHandAtLeast !== undefined && fromTegamotoFaceDown === true && player.hand.length - 1 < flashEntry.requireOtherHandAtLeast) {
            return "手札が足りません"
        }
        if (flashEntry) noteCoverage(flashEntry, "flashSummonFromHand")
    }
    if (!state.isFlashTiming) {
        // 通常召喚と、メインで選んだ神速・神速封印（リザーブ払い）はメインのタイミングで見る
        const timing = checkMainTiming(state, pid)
        if (timing) return timing
    } else {
        // フラッシュ中の【神速】／【ソウル神速】／flashSummonFromHand 召喚：優先権・lockFlash は validateHandFlash に共有。
        // 「フラッシュ効果を使えない」で止まるかはエントリの flashEffect で決まる（見出しの無い BS53-X04 だけ止まらない。Q8430）
        const notFlashEffect = mode.kind === "flashSummon" && !flashSummonEntryIsFlashEffect(cardId, mode.effectId)
        const flashError = validateHandFlash(state, pid, undefined, !fromTegamoto, notFlashEffect)
        if (flashError) return flashError
    }

    const denial = summonDenial(state, { pid, cardId, from: "hand", cause: "normal", ...(isFlashFree ? {} : { paid: true as const }), braveTargetInstanceId, ...(flashSummon ? { flash: true as const } : {}) })
    if (denial) return denial

    const soulSokuFromReserve = (isSoulSoku || isSoulCoreToTrash) && soulCoreInReserve(player)
    if (isSoulSoku) {
        const soulSokuErr = soulSokuPayError(state, pid, paySources, placeSoulCoreFromReserve)
        if (soulSokuErr) return soulSokuErr
    }
    if (isSoulCoreToTrash) {
        const scEntry = card.effects.find((e) => e.kind === "selfSummonCost" && e.mode === "soulCoreToTrash")
        if (scEntry) noteCoverage(scEntry, "selfSummonCost")
        const soul = player.soulCore
        if (soul === null || (soul.zone !== "reserve" && soul.zone !== "instance")) {
            return "[ソウルコア]がフィールド・リザーブにありません"
        }
        if (placeSoulCoreFromReserve === true || paySources?.some((s) => s.soulCoreToMaintain === true)) {
            return "[ソウルコア]をコストと維持コアの両方に使うことはできません"
        }
        if (
            soul.zone === "instance" &&
            paySources !== undefined &&
            !paySources.some((s) => s.instanceId === soul.instanceId && s.includeSoulCore === true && s.count >= 1)
        ) {
            return "フィールドの[ソウルコア]をトラッシュに置く必要があります"
        }
    }

    // 【神速】／flashSummonFromHand(reserveOnly) 召喚の支払い制限：基礎ルールではリザーブからのみ。
    // 【神速】は kind:"sokuPaySourceGrant" が許可した個体だけ例外可。flashSummonFromHand(reserveOnly) は【神速】扱いしないため完全リザーブ限定（Q16829）
    const payableFieldIds = mode.kind === "normal" || isSoulCoreToTrash ? null : flashSummonPayableInstanceIds(state, pid, cardId, flashZone)
    if (payableFieldIds !== null && paySources && paySources.length > 0) {
        for (const src of paySources) {
            if (!payableFieldIds.has(src.instanceId)) {
                return isSoku
                    ? "【神速】での召喚は、コアをリザーブから支払う必要があります"
                    : "この召喚は、コアをリザーブから支払う必要があります"
            }
        }
    }

    let shinsokuDiscount = 0
    let exactAssistDiscount = 0
    if (shinsokuAssistInstanceIds && shinsokuAssistInstanceIds.length > 0) {
        const candidates = new Map(payAssistCandidates(state, pid, { cardId, flash: isSoku }).map((c) => [c.instanceId, c]))
        const seen = new Set<string>()
        const seenNameKeys = new Set<string>()
        let grantUsed = 0
        let grantMax = 0
        for (const id of shinsokuAssistInstanceIds) {
            if (seen.has(id)) return "同じスピリットを重複して指定しています"
            seen.add(id)
            const cand = candidates.get(id)
            if (cand === undefined) return "指定したスピリットはこの効果を使えません"
            if (cand.grantMaxCount !== undefined) {
                grantUsed++
                grantMax = Math.max(grantMax, cand.grantMaxCount)
                if (grantUsed > grantMax) return "この効果で疲労させられる体数を超えています"
            }
            if (cand.oncePerTurn && cand.onceScope === "name" && cand.effectId !== undefined) {
                const inst = [...player.field.spirits, ...nexusInstances(player)].find((s) => s.instanceId === id)
                if (inst) {
                    const key = onceNameKey(inst.cardId, cand.effectId)
                    if (seenNameKeys.has(key)) return "この効果はターンに1回しか使えません"
                    seenNameKeys.add(key)
                }
            }
            shinsokuDiscount += cand.discount
            if (cand.exactPerCost === true) exactAssistDiscount += cand.discount
        }
    }

    // kind:"altSummonFromHand"：召喚コストを支払わず、指定したネクサスをデッキの下に戻すことがコスト。
    // COST_MODEL.md §1＝支払いと召喚の両方が成立するときだけ発揮できる
    let altSummon: AltSummonFromHandOption | null = null
    if (altSummonNexusInstanceIds !== undefined) {
        const result = altSummonFromHandCheck(state, pid, handIndex)
        if (typeof result === "string") return result
        if (altSummonNexusInstanceIds.length !== result.count) {
            return `ネクサスを${result.count}個指定してください`
        }
        const seen = new Set<string>()
        for (const id of altSummonNexusInstanceIds) {
            if (seen.has(id)) return "同じネクサスを重複して指定しています"
            seen.add(id)
            if (!result.candidateNexusIds.includes(id)) return "指定したネクサスはこの召喚のコストに使えません"
        }
        // コストとして戻すネクサスを、維持コアの支払い元（paySources）に二重で使うことはできない
        for (const src of paySources ?? []) {
            if (seen.has(src.instanceId)) return "コストとして戻すネクサスは支払い元に使えません"
        }
        altSummon = result
    }
    // 《継召》のEXシンボル除外軽減（候補・重複を検証）
    let exReductionSymbols: Color[] = []
    if (exReductionTrashIndices && exReductionTrashIndices.length > 0) {
        const res = validateExReductionTrash(state, pid, card, exReductionTrashIndices)
        if ("error" in res) return res.error
        exReductionSymbols = res.symbols
    }
    // F54C-10（BS54-X06・Q8556）：フラッシュ召喚でトラッシュのカードをゲームから除外してコストを下げる
    if (flashTrashExcludeIndices !== undefined && flashTrashExcludeIndices.length > 0) {
        const res = validateFlashTrashExcludeIndices(state, pid, cardId, mode.kind === "flashSummon", flashTrashExcludeIndices, exReductionTrashIndices, flashZone)
        if ("error" in res) return res.error
        const flashDenial = cantSummonByCostDenial(state, pid, card, "hand", Math.max(0, currentSummonCost(state, pid, card, "hand") + res.costDelta))
        if (flashDenial) return flashDenial
    }
    // kind:"sokuFreeSummon"（BS19-087）：フラッシュでの【神速】召喚が無償になるときは、支払い検証もコスト0で行う（【ソウル神速】Q16766・flashSummonFromHand Q6291/Q16829 は対象外）
    const sokuFree = isSoku &&
        altSummonNexusInstanceIds === undefined &&
        substituteInstanceId === undefined &&
        findSokuFreeSummonSource(state, pid) !== null &&
        sokuFreeChoice !== false
    if (millDeckCount !== undefined && millDeckCount !== 0) {
        const millSpec = selfMillDeckSpec(state, pid, card, false, fromTegamoto === true ? "tegamoto" : "hand")
        if (!millSpec) return "このカードはデッキ破棄でコストを下げられません"
        if (!Number.isInteger(millDeckCount) || millDeckCount < 0 || millDeckCount > millSpec.maxCount) return `デッキから破棄できる枚数は${millSpec.maxCount}枚までです`
        if (deckMillBlockedByRule(state, pid, false, { type: card.type, cardId: card.cardId, ownerPid: pid })) return "効果によりデッキを破棄できません"
        if (millDeckCount > player.deck.length) return "デッキの残り枚数が足りません"
        // 破棄で下げた後のコストが召喚禁止の域に入る選び方はできない（Q5501）
        const millDenial = cantSummonByCostDenial(state, pid, card, "hand", currentSummonCost(state, pid, card, "hand") + millDeckCount * millSpec.per)
        if (millDenial) return millDenial
    }
    if (useOptionalCost !== undefined) {
        if (fromTegamoto === true) return "手元からの召喚ではコスト変更を選べません"
        if (!optionalSummonCosts(state, pid, card).includes(useOptionalCost)) return "このカードはそのコストとして召喚できません"
        const optDenial = cantSummonByCostDenial(state, pid, card, "hand", currentSummonCost(state, pid, card, "hand", useOptionalCost))
        if (optDenial) return optDenial
    }
    if (payAllCost !== undefined) {
        // F47-33：通常召喚の手札からのみ。ほかのコスト変更・肩代わりとは重ねない
        if (fromTegamoto === true) return "手元からの召喚ではこの支払い方を選べません"
        if (mode.kind !== "normal") return "この支払い方は通常の召喚でだけ選べます"
        if (summonCostAllPayment(state, pid, card, payAllCost) === null) return "このカードはその額で召喚コストすべてを支払えません"
        if (
            useOptionalCost !== undefined ||
            payOffInstanceId !== undefined ||
            (millDeckCount !== undefined && millDeckCount !== 0) ||
            (exReductionTrashIndices !== undefined && exReductionTrashIndices.length > 0) ||
            (shinsokuAssistInstanceIds !== undefined && shinsokuAssistInstanceIds.length > 0) ||
            (oppReserveCores !== undefined && oppReserveCores !== 0) ||
            (discardHandIndices !== undefined && discardHandIndices.length > 0) ||
            altSummonNexusInstanceIds !== undefined ||
            (preludeTargets !== undefined && preludeTargets.length > 0)
        ) {
            return "この支払い方ではほかのコスト変更・肩代わりを重ねられません"
        }
    }
    const preludeCheck = validateSummonPreludeAndCost(state, pid, cardId, {
        preludeTargets, paySources, exReductionSymbols, fromTegamoto, fromTegamotoFaceDown, useOptionalCost, millDeckCount,
        flashTrashExcludeCount: flashTrashExcludeIndices?.length,
        viaShinsoku: isSoku,
        sokuFree, useSurchargeOnly: altSummon !== null || isSoulSoku || isSoulCoreToTrash || isFlashGwPay,
        payOffInstanceId, payOffBlocked: altSummon !== null || sokuFree || isSoulSoku || isSoulCoreToTrash || isFlashFree || isFlashGwPay,
        ...(payAllCost !== undefined ? { payAllCost } : {}),
        summonOrigin: (fromTegamotoFaceDown === true
            ? { zone: "tegamotoFaceDown", index: tegamotoIndex ?? handIndex, handCopyIndex: handIndex }
            : fromTegamoto === true
              ? { zone: "tegamoto", index: tegamotoIndex ?? handIndex, handCopyIndex: handIndex }
              : { zone: "hand", index: handIndex }) satisfies SummonOrigin,
    })
    if ("error" in preludeCheck) return preludeCheck.error
    const { destroyIds: preludeDestroyIds, returned: preludeReturned, costBeforeAssist } = preludeCheck
    if (exactAssistDiscount > 0 && shinsokuDiscount > costBeforeAssist) {
        return "支払うコストを超える数のネクサスは疲労させられません"
    }
    // 【音速】の創界神支払い分は payAssistByExhaust の肩代わりと同じ所で召喚コストから引く。
    // 上限は余分コストを除く召喚コスト（Q1028。肩代わりで減った分も除く）
    let grandwalkerPaid = 0
    if (isOnsoku) {
        const surcharge = summonSurcharge(state, pid, card, false, [], undefined)
        const cap = Math.max(0, costBeforeAssist - surcharge - shinsokuDiscount)
        const gwError = validateGrandwalkerPay(state, pid, onsokuEntry.grandwalkerPay.pick, grandwalkerPay, cap)
        if (gwError) return gwError
        grandwalkerPaid = grandwalkerPayTotal(grandwalkerPay)
    }
    // F5253-29（BS53-029）：トラッシュの[ソウルコア]以外のコアをスピリット/創界神ネクサスに置いて召喚コストすべてを支払う
    let trashCorePaid = 0
    if (isTrashCoreToField && trashCoreGrant !== undefined) {
        const cap = Math.max(0, costBeforeAssist - summonSurcharge(state, pid, card, false, [], undefined))
        const tcError = validateTrashCoreToFieldPay(state, pid, trashCoreGrant.to, trashCoreToFieldPay, cap)
        if (tcError) return tcError
        trashCorePaid = trashCoreToFieldPayTotal(trashCoreToFieldPay)
        noteCoverage(trashCoreGrant, "summonTrashCoreToFieldGrant")
    }
    const cost = Math.max(0, costBeforeAssist - shinsokuDiscount - grandwalkerPaid - trashCorePaid)
    if (isNormalWithSoulCore) {
        if (sokuFree || altSummon !== null || isFlashFree) return "コストの支払いに[ソウルコア]を使用する必要があります"
        const soulError = soulCorePaymentError({ cost, paySoulCoreFromReserve: paySoulCoreFromReserve === true, paySources, soulCore: player.soulCore })
        if (soulError) return soulError
    }
    if (card.type === "ultimate" && summonConditionIgnoreNeedsSoulCore(state, pid, card, "hand", true)) {
        // 代替コスト・無償化は召喚コストに[ソウルコア]を使用できない（Q5624）
        if (sokuFree || altSummon !== null || isFlashFree) return "召喚条件を満たしていません"
        const soulError = soulCorePaymentError({
            cost,
            paySoulCoreFromReserve: isSoulSoku || paySoulCoreFromReserve === true,
            paySources,
            soulCore: player.soulCore,
        })
        if (soulError) return soulError
    }
    // 【ソウル神速】は余分（COST_MODEL §11）のみ通常フィールドから払える（shinsokuName リザーブ扱い個体は例外可・Q22778）
    if (isSoulSoku && soulSokuNonAliasFieldPay(state, pid, paySources) > cost) {
        return cost === 0
            ? "【ソウル神速】は、コストと上に置くコアをリザーブから支払う必要があります"
            : "【ソウル神速】で上に置くコアはリザーブから支払う必要があります"
    }
    const noFree = card.effects.find((e) => e.kind === "noFreeSummon")
    if (noFree && (sokuFree || isFlashFree)) {
        noteCoverage(noFree, "noFreeSummon")
        return "コストを支払わなければ召喚できません"
    }
    // kind:"summonNeedsCost"：肩代わり（ネクサスの疲労）は払ったものとして数えるが、軽減でminCost未満になるコスト・無償化・余分コストは払ったことにならない（Q20363・Q20364・Q20641・Q20642・Q20647）
    const needsCost = card.effects.find((e) => e.kind === "summonNeedsCost")
    if (needsCost) {
        const surcharge = summonSurcharge(state, pid, card, false, [], undefined)
        const printedPaid =
            payAllCost !== undefined
                ? payAllCost
                : altSummon !== null
                  ? 0
                  : Math.max(
                        0,
                        effectiveCost(state, pid, card, false, exReductionSymbols, false, true, false, fromTegamotoFaceDown === true ? "tegamotoFaceDown" : fromTegamoto === true ? "tegamoto" : undefined, useOptionalCost, undefined, false, millDeckCount ?? 0, undefined, undefined, flashTrashExcludeIndices?.length ?? 0, isSoku) - surcharge,
                    )
        if (sokuFree || isFlashFree || printedPaid < needsCost.minCost) {
            noteCoverage(needsCost, "summonNeedsCost")
            return `${needsCost.minCost}コスト以上支払わなければ召喚できません`
        }
    }
    const flashEntryForDiscard = mode.kind === "flashSummon" ? activeFlashSummonFromHand(state, pid, cardId, flashZone) : undefined
    const flashDiscardCount = flashEntryForDiscard?.payment === "free" ? flashEntryForDiscard.discardHandCost : undefined
    const extraPlan = summonExtraDiscardPlan(state, pid, handIndex, card, extraDiscardHandIndices, discardHandIndices, flashDiscardCount)
    if ("error" in extraPlan) return extraPlan.error
    const reservedTrashIndices = [...(exReductionTrashIndices ?? []), ...(flashTrashExcludeIndices ?? [])]
    const excludePlan = summonExtraExcludePlan(state, pid, card, extraExcludeTrashIndices, reservedTrashIndices.length > 0 ? reservedTrashIndices : undefined)
    if ("error" in excludePlan) return excludePlan.error
    // レベル指定時はそのレベルのコア数を置く（省略時はLv1）。
    // ダイレクトブレイヴは合体状態のLv1が0コアなので、置くコアの検証も要らない（§5.3）
    if (braveTargetInstanceId === undefined) {
        const placeError = validateSummonLevel(card, level) ?? validateSummonCores(state, pid, card, cores)
        if (placeError) return placeError
    }
    // 【転召】：コアを置く対象の自分のスピリットがいなければ召喚できない（2026-08-13 修正。
    // 以前は犠牲なしで出せてしまっていた）。召喚するレベル（省略時Lv1）で持つ【転召】について判定する
    const tensho = zoneSpiritEffectsDisabled(state, cardId) ? null : tenshoSpecOf(card, level ?? 1)
    if (tensho) {
        const tenshoErr = tenshoCandidateDenial(state, pid, card, level ?? 1)
        if (tenshoErr) return tenshoErr
        const candidates = tenshoCandidates(state, pid, tensho.minCost, undefined, tensho.familyFilter)
        // **支払いで消えるスピリットは、支払い後には場にいない**（2026-08-21 利用者報告）。
        // 【転召】は召喚コストの支払い**後**に解決するので、フィールドのコアを支払い元にして
        // 候補が維持コアを割ると、対象がいないまま召喚が成立してしまっていた
        // （payCost が支払い後に維持コア割れを "deplete" で消滅させる。判定はそこと同じ式）
        const paidBy = new Map<string, number>()
        for (const src of paySources ?? []) paidBy.set(src.instanceId, src.count)
        const survivors = candidates.filter(
            (s) => !preludeDestroyIds.has(s.instanceId) && s.cores - (paidBy.get(s.instanceId) ?? 0) >= instMinLevelCores(s),
        )
        if (survivors.length === 0) {
            return "その支払いでは、【転召】でコアを置く自分のスピリットがいなくなります"
        }
    }
    const maintain = placedCoresForSummon(card, level, {
        braveTarget: braveTargetInstanceId !== undefined,
        placeSoulCoreFromReserve,
        cores,
        levelCostBonus: summonLevelCostBonus(state, pid, card), lv1Lock: summonLv1Lock(state, pid, card),
    })
    // [ソウルコア]の使い方の排他と維持コアとして置けるか（2026-10-06 ユーザー確定）
    if (paySoulCoreFromReserve === true && placeSoulCoreFromReserve === true) {
        return "[ソウルコア]をコストと維持コアの両方に使うことはできません"
    }
    if ((isSoulSoku || isSoulCoreToTrash || paySoulCoreFromReserve === true) && soulCoreToTrashBlocked(state, pid)) {
        return "[ソウルコア]をトラッシュに置けません"
    }
    if (placeSoulCoreFromReserve === true) {
        if (!soulCoreInReserve(player) && !preludeReturned.soul) return "リザーブに[ソウルコア]がありません"
        if (maintain < 1) return "このカードはコアを置かないため[ソウルコア]を維持コアにできません"
    }
    if (paySources?.some((s) => s.soulCoreToMaintain === true) && maintain < 1) {
        return "このカードはコアを置かないため[ソウルコア]を維持コアにできません"
    }
    if (isOnsoku) {
        // フィールドのコアは召喚コストに使えず、置くコアと余分コストにだけ使える（Q1026・Q1028）。
        // 創界神ネクサスのコアは grandwalkerPay でだけ払う（paySources に混ぜない）
        const surcharge = summonSurcharge(state, pid, card, false, [], undefined)
        const fieldPaid = (paySources ?? []).reduce((sum, src) => sum + src.count, 0)
        if (fieldPaid > onsokuFieldCoreCap(maintain, surcharge)) {
            return "【音速】ではフィールドのコアを召喚コストに使えません（置くコアと余分コストにだけ使えます）"
        }
        const gwIds = new Set(player.field.grandwalkers.map((g) => g.instanceId))
        if ((paySources ?? []).some((src) => gwIds.has(src.instanceId))) {
            return "創界神ネクサスのコアは召喚コストの支払いにだけ使えます"
        }
    }
    // doSummon と同じ関数で枚数を出すので、検証と実行がズレない
    const discardError = validateSummonHandDiscard(state, pid, handIndex, cost, discardHandIndices)
    if (discardError) return discardError
    const discardPaid = summonHandDiscardPayAmount(state, pid, cost, maintain, paySources, discardHandIndices)
    if (payAllCost !== undefined && discardPaid > 0) return "この支払い方では手札の破棄で支払えません"
    // フィールドのコアはコストにも「置くコア」にも充当できる（need = cost + maintain）
    // 維持コアとして置くときもリザーブの[ソウルコア]は支払いに使える（使い方が違うだけ）
    const soulSokuBase = isSoulSoku || isSoulCoreToTrash ? 1 : 0
    const usingSoulForCost = !isSoulSoku && !isSoulCoreToTrash && (paySoulCoreFromReserve === true || (paySources ?? []).some((src) => src.includeSoulCore === true))
    const soulDiscount = summonSoulCoreDiscount(state, pid, card, cost - discardPaid, usingSoulForCost)
    const remainingCostForOpp = Math.max(0, cost - discardPaid - soulDiscount)
    const oppReserveError = validateSummonOppReserve(state, pid, card, remainingCostForOpp, oppReserveCores)
    if (oppReserveError) return oppReserveError
    const reserveSoulUsed = soulSokuFromReserve || paySoulCoreFromReserve === true || placeSoulCoreFromReserve === true
    const effectivePaySources =
        paySources ??
        (isSoulCoreToTrash && player.soulCore?.zone === "instance"
            ? [{ instanceId: player.soulCore.instanceId, count: 1, includeSoulCore: true as const }]
            : undefined)
    const oppPaid = summonOppReservePayAmount(state, pid, card, remainingCostForOpp, maintain, effectivePaySources, reserveSoulUsed, oppReserveCores)
    const payError = fieldSoulCostLeftDenial(paySources, cost, soulSokuBase + cost - discardPaid - soulDiscount - oppPaid) ?? validatePaySources(state, pid, soulSokuBase + cost - discardPaid - soulDiscount - oppPaid + maintain, effectivePaySources, reserveSoulUsed, undefined, preludeReturned)
    if (payError) {
        return payError === "コアが足りません"
            ? `コアが足りません（コスト+置くコアで${soulSokuBase + cost - soulDiscount - oppPaid + maintain}個必要）`
            : payError
    }
    // ボイドの通行料はリザーブからだけ払う。支払いのあとに残るリザーブで賄えなければ召喚できない
    const toll = summonVoidToll(state, card, pid, undefined)
    const fromFieldForTax = (effectivePaySources ?? []).reduce((sum, src) => sum + src.count, 0)
    const reserveAfterDestroyForTax = player.reserve + preludeReturned.normal + (preludeReturned.soul ? 1 : 0)
    const reserveUsedForTax = Math.max(0, soulSokuBase + cost - discardPaid - soulDiscount - oppPaid + maintain - fromFieldForTax)
    if (toll > 0) {
        if (reserveAfterDestroyForTax - reserveUsedForTax < toll || normalReserveOf(player) + preludeReturned.normal < toll) return `リザーブのコアが足りず、ボイドに${toll}個置けません`
    }
    const taxUsage = card.type === "spirit" && mode.kind !== "normal" ? "spiritEffect" : "normal"
    const cardCoreNeed = Math.max(0, soulSokuBase + cost - discardPaid - soulDiscount - oppPaid + maintain + toll)
    const handTaxErr = handCardUseTaxDenial(state, pid, reserveUsedForTax + toll, summonUseFrom, taxUsage, cardCoreNeed, {
        paySources: effectivePaySources,
        usesSoulCore: reserveSoulUsed || isSoulCoreToTrash,
    })
    if (handTaxErr) return handTaxErr
    return null
}

// 【転召】でコアを置ける自分のスピリットがいるか（validateSummon と viewFor の handUseDenials が共用）
export function tenshoCandidateDenial(state: GameState, pid: PlayerId, card: CardData, level = 1): string | null {
    const tensho = zoneSpiritEffectsDisabled(state, card.cardId) ? null : tenshoSpecOf(card, level)
    if (!tensho) return null
    const candidates = tenshoCandidates(state, pid, tensho.minCost, undefined, tensho.familyFilter)
    if (candidates.length > 0) return null
    const locked = state.players[pid].field.spirits.find((s) => coreRemovalAllowed(state, { ownerPid: pid, target: s, amount: s.cores, cause: "tensho", actorPid: pid }) < s.cores)
    if (locked) {
        return `【転召】の対象がいません（${getCard(locked.cardId).name}はコアを取り除けないため対象にできません）`
    }
    if (tensho.familyFilter) {
        const families = [tensho.familyFilter].flat().join("/")
        return `【転召】でコアを置く、系統：「${families}」を持つ自分のスピリットがいません`
    }
    return tensho.minCost > 0
        ? `【転召】でコアを置く、コスト${tensho.minCost}以上の自分のスピリットがいません`
        : "【転召】でコアを置く自分のスピリットがいません"
}

// 【烈神速】：お互いのアタックステップのフラッシュで、トラッシュのコア5個以上を自分のフィールド/リザーブに置くことで
// コストを支払わず手札から召喚する。【神速】とは別のキーワードなので validateSummon の flashSummon には乗せず専用検証にする
export function validateResshinsokuSummon(state: GameState, pid: PlayerId, handIndex: number): string | null {
    const player = state.players[pid]
    const cardId = player.hand[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const card = getCard(cardId)
    const banned = handCardBanned(state, pid, cardId)
    if (banned) return banned
    if (!isSummonableCardType(card.type)) return "スピリットカードではありません"
    if (!ownHandKeyword(state, cardId, "resshinsoku")) return "【烈神速】を持っていません"
    if (!state.isFlashTiming || state.phase !== "attack") {
        return "お互いのアタックステップのフラッシュタイミングでのみ使用できます"
    }
    const flashError = validateHandFlash(state, pid)
    if (flashError) return flashError
    // 【烈神速】の「トラッシュのコア」にソウルコアも含めて数える（配置は段5まで通常コアのみ）
    // 案B-inside: trashCores には[ソウルコア]が含まれるため、烈神速の閾値は数値だけで見てよい
    if (player.trashCores < 5) return "自分のトラッシュのコアが5個以上必要です"
    // 【烈神速】は召喚するカードの効果なので、黒き聖杯の上限が掛かる（Q22409。アルティメットも対象）
    if (coreGainAllowed(state, { pid, from: "trash", to: "reserve", count: player.trashCores, srcType: card.type, srcColors: card.colors }) < player.trashCores) return "効果により、トラッシュのコアすべてを置けません"
    if (!canPayFreeSummonSurcharge(state, pid, card, 0, false, false, undefined, card.colors, undefined)) return "相手の効果による召喚の追加コストを払えません"
    const handTaxErr = handCardUseTaxDenial(state, pid, 0, FROM_HAND, card.type === "spirit" ? "spiritEffect" : "normal", 0)
    if (handTaxErr) return handTaxErr
    return summonDenial(state, { pid, cardId, from: "hand", cause: "normal", flash: true })
}

// 召喚／配置のレベル指定を検証する（未指定＝Lv1は常に有効）。
export function validateSummonCores(state: GameState, pid: PlayerId, card: CardData, cores?: number): string | null {
    if (cores === undefined) return null
    const min = summonMinCores(state, pid, card)
    if (!Number.isInteger(cores) || cores < min) return `置くコアは${min}個以上の整数で指定してください`
    if (cores > 0 && cardCoreIntakeSelfOnly(card.cardId)) return `${card.name}は、配置するときにコアを置けません`
    return null
}

export function validateSummonLevel(card: CardData, level?: number): string | null {
    if (level === undefined) return null
    if (!Number.isInteger(level) || level < 1) return "レベルの指定が不正です"
    const cores = coresForLevel(card, level)
    if (cores === null) return `${card.name}にLv${level}はありません`
    if (cores > 0 && cardCoreIntakeSelfOnly(card.cardId)) return `${card.name}は、配置するときにコアを置けません`
    return null
}

export function validateSetNexus(
    state: GameState,
    pid: PlayerId,
    source: SetNexusSource,
    paySources?: PaySource[],
    level?: number,
    millPay?: number,
    paySoulCoreFromReserve?: boolean,
    placeSoulCoreFromReserve?: boolean,
    cores?: number,
    reserveOneCorePay?: boolean,
): string | null {
    const timing = checkMainTiming(state, pid)
    if (timing) return timing
    const player = state.players[pid]
    const found = nexusSourceCard(state, pid, source)
    if ("error" in found) return found.error
    const cardId = found.cardId
    const card = getCard(cardId)
    if (card.type !== "nexus") return "ネクサスカードではありません"

    const cost = effectiveCost(state, pid, card, false, [], false, true, false, nexusCostZone(source))
    const placeError = validateSummonLevel(card, level) ?? validateSummonCores(state, pid, card, cores)
    if (placeError) return placeError
    const maintain = placedCoresForSummon(card, level, { placeSoulCoreFromReserve, cores, levelCostBonus: summonLevelCostBonus(state, pid, card), lv1Lock: summonLv1Lock(state, pid, card) })
    if (maintain > 0 && cardCoreIntakeSelfOnly(card.cardId)) return `${card.name}は、配置するときにコアを置けません` // Q23821: Lv1コスト増等で1個以上要る配置は不可
    // BS42-095 トランプオブパイレーツ：リザーブのコア1個をトラッシュに置くことでコストを支払わずに配置
    if (reserveOneCorePay === true) {
        if (!canPayNexusCostByReserveOneCore(state, pid)) return "リザーブのコア1個でコストを支払わずに配置できる効果がありません"
        if (millPay !== undefined && millPay > 0) return "デッキ破棄による支払いとは併用できません"
        if (player.reserve < 1) return "リザーブにコアがありません"
        const fieldAssigned = (paySources ?? []).reduce((s, p) => s + p.count, 0)
        if (fieldAssigned > maintain) return "コスト分のコア1個はリザーブからトラッシュに置く必要があります"
    }
    // 配置コストを「コスト1につきデッキ1枚破棄」で払える（置くコアは不可）。
    // **コア払いとの併用はできない**ので、配置の時点でどちらか一方に決める（millPay は 0 か実効コスト）
    if (millPay !== undefined && millPay > 0 && !canPayNexusCostByMill(state, pid)) {
        return "デッキの破棄でコストを支払える効果がありません"
    }
    if (millPay !== undefined && millPay > 0 && millPay !== cost) {
        return `配置コストはコアとデッキ破棄のどちらか一方で支払います（デッキで払うなら${cost}枚）`
    }
    if (millPay !== undefined && millPay > player.deck.length) return "デッキの残り枚数が足りません"
    const millPaid = reserveOneCorePay === true ? 0 : nexusMillPayAmount(state, pid, cost, maintain, paySources, millPay)
    // [ソウルコア]の使い方の排他と維持コアとして置けるか（2026-10-06）
    if (paySoulCoreFromReserve === true && placeSoulCoreFromReserve === true) {
        return "[ソウルコア]をコストと維持コアの両方に使うことはできません"
    }
    if (paySoulCoreFromReserve === true && soulCoreToTrashBlocked(state, pid)) {
        return "[ソウルコア]をトラッシュに置けません"
    }
    if (placeSoulCoreFromReserve === true) {
        if (!soulCoreInReserve(player)) return "リザーブに[ソウルコア]がありません"
        if (maintain < 1) return "このネクサスはコアを置かないため[ソウルコア]を維持コアにできません"
    }
    if (paySources?.some((s) => s.soulCoreToMaintain === true) && maintain < 1) {
        return "このネクサスはコアを置かないため[ソウルコア]を維持コアにできません"
    }
    // フィールドのコアはコストにも「置くコア」にも充当できる（need = cost + maintain）
    const costNeed = reserveOneCorePay === true ? 1 : cost - millPaid
    const payError = validatePaySources(state, pid, costNeed + maintain, paySources, paySoulCoreFromReserve === true || placeSoulCoreFromReserve === true)
    if (payError) {
        const label = millPaid > 0 ? "置くコア" : "コスト+置くコア"
        return payError === "コアが足りません" ? `コアが足りません（${label}で${costNeed + maintain}個必要）` : payError
    }
    const useFrom = nexusUseFrom(source, cardId)
    if (useFrom !== undefined) {
        const fromField = (paySources ?? []).reduce((sum, s) => sum + s.count, 0)
        const handTaxErr = handCardUseTaxDenial(state, pid, Math.max(0, costNeed + maintain - fromField), useFrom, "normal", costNeed + maintain, {
            paySources,
            usesSoulCore: paySoulCoreFromReserve === true || placeSoulCoreFromReserve === true,
        })
        if (handTaxErr) return handTaxErr
    }
    return null
}

// バーストのセット（docs/design/BURST.md）：自分のターンのメインステップ限定・ターン1回。
// 対象カードが kind:"burst" を持たないなら拒否する（公式ルールは敗北だが、誤操作で敗北させるのは
// 体験が悪いので拒否に簡略化する。2026-09-11 ユーザー確認）。setBurstFromHand（効果によるセット）は
// この検証を経由しない別経路のため、ターン1回制限を受けない
export function validateSetBurst(state: GameState, pid: PlayerId, handIndex: number, fromTegamoto?: boolean): string | null {
    return setBurstDenial(state, pid, handIndex, fromTegamoto)
}

// スピリットの召喚コストのうち、手札破棄で支払う枚数を決める。「どこまで手札破棄で払うか」は**プレイヤーが選ぶ**
// （渡っていなければコアで足りない分だけを自動で回す）。上限は3つの小さい方:
//   ① 召喚コスト（置くコアは手札破棄で払えない）
//   ② コアで足りない分
//   ③ 手札の残り枚数から**召喚するカード自身の1枚を除いた数**
// validateSummon と doSummon が同じ値を出すよう、必ずこの関数を通すこと
export function summonHandDiscardPayAmount(
    state: GameState,
    pid: PlayerId,
    cost: number,
    maintain: number,
    paySources: PaySource[] | undefined,
    discardHandIndices?: number[],
): number {
    if (!canPaySummonCostByHandDiscard(state, pid)) return 0
    const player = state.players[pid]
    const cap = Math.min(cost, Math.max(0, player.hand.length - 1))
    if (discardHandIndices !== undefined) return Math.min(discardHandIndices.length, cap)
    const fromSources = (paySources ?? []).reduce((sum, s) => sum + Math.max(0, s.count), 0)
    const available = player.reserve + fromSources
    const shortfall = Math.max(0, cost + maintain - available)
    return Math.min(shortfall, cap)
}

// プレイヤーが選んだ破棄対象の妥当性（枚数ではなく指定内容）を検証する。枚数の上限は summonHandDiscardPayAmount がクランプする
function validateSummonHandDiscard(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    cost: number,
    discardHandIndices: number[] | undefined,
): string | null {
    if (discardHandIndices === undefined || discardHandIndices.length === 0) return null
    if (!canPaySummonCostByHandDiscard(state, pid)) {
        return "手札の破棄でコストを支払える効果がありません"
    }
    const player = state.players[pid]
    const seen = new Set<number>()
    for (const i of discardHandIndices) {
        if (!Number.isInteger(i) || i < 0 || i >= player.hand.length) return "破棄する手札の指定が不正です"
        if (i === handIndex) return "召喚するカード自身は破棄できません"
        if (seen.has(i)) return "同じ手札を重複して指定しています"
        seen.add(i)
    }
    if (discardHandIndices.length > cost) return "コストを超えて手札を破棄することはできません"
    return null
}

// バトル中に手札のカードを使うときの共通検証（フラッシュマジック・神速召喚・kind:"handActivated" の3者で共有。BS15_PLAN.md §7.2）。
// 優先権を持つプレイヤーのみ／lockFlash 適用中は使えない
export function validateHandFlash(state: GameState, pid: PlayerId, cardType?: CardType, fromHand = true, notFlashEffect = false): string | null {
    return checkHandFlashTimingError(state, pid, cardType, fromHand, undefined, notFlashEffect)
}

// マジックの「使用」の制限（タイミング以外）。手札・手元からの使用と、効果による使用（magic/effectUse.ts）が共有する。
// 場の効果の制限・カード自身の「自分のターンでは使えない」「ターンに1回」・使用条件（RULES_BATSPI_WIKI §6。#510）
// taxFrom：使用税を見るときの使うカードの場所（省略時は fromHand が true なら手札）
export function magicUseRestriction(state: GameState, pid: PlayerId, card: CardData, useTiming: "main" | "flash" | "zeroCounter" | "paidZeroCounter", paySources?: PaySource[], fromHand = false, taxFrom?: UseFrom, flashTimingUse = false): string | null {
    const onlyBy = onlyUsableDenial(state, pid, card.cardId)
    if (onlyBy) return onlyBy
    // kind:"effectStop"（BS43-036-3）：手札耐性では防げない（Q6933）ので fromHand の免除を付けない
    if (effectStoppedFor(state, pid, card)) return "効果により、このマジックの効果は発揮されません"
    const player = state.players[pid]
    // battleLock "magic"（BS16-X06）：手札・手元どちらの経路でも「使用」自体を止める。バースト発動は別経路なので掛からない
    if (timedMagicLocked(state, pid, fromHand, card.cardId, taxFrom?.zone)) return "効果により、このバトルの間マジックを使用できません"
    // 色で止まったときは元の文言、コストで止まったときだけ色に触れない文言（#1207 差し戻し3）
    const banKind = magicUseBanKind(state, pid, card.colors, card.cost, fromHand)
    if (banKind === "color") return "効果により、この色のマジックは使用できません"
    if (banKind === "cost") return "効果により、このマジックは使用できません"
    // フィールドに発生源があれば、お互いターンに1回しかマジック（alsoAccel:true なら【アクセル】も合わせて）を使えない（プレイヤー制限：Q12118）
    if (oncePerTurnMagicLimitReached(state, pid, "magic")) {
        return "このターンはすでにマジックの効果を使用しているため使用できません"
    }
    if (hasMagicBanAll(state, pid, "magic", fromHand)) {
        return "効果により、手札のマジックカードを使用できません"
    }
    // 相手フィールドに発生源があれば、相手はターンに1回しかマジックカードを使用できない（バーストの発動は含まない Q19924）
    if (hasMagicRestriction(state, pid, "oncePerTurnOpponent", fromHand) && (state.magicUsedThisTurn[pid] ?? 0) >= 1) {
        return "このターンはすでにマジックカードを使用しているため使用できません"
    }
    // どちらかのフィールドに発生源があれば、お互い（opponentOnly指定時は相手のみ）指定コスト以下のマジックを使用できない
    if (hasMagicCostLock(state, card, fromHand ? pid : undefined, pid)) {
        return "このコストのマジックは、場の効果によって使用できません"
    }
    // どちらかのフィールドに発生源があれば、お互い（opponentOnly指定時は相手のみ）指定色のマジックを使用できない（BS19-066・BS35-065）
    if (hasMagicColorBan(state, card, fromHand ? pid : undefined, pid)) {
        return "この色のマジックは、場の効果によって使用できません"
    }
    // 相手フィールドに発生源があれば、マジックのコストはすべてリザーブから支払う（フィールドのコアを支払い元にできない）
    if (hasMagicRestriction(state, pid, "reserveOnlyOpponent") && (paySources ?? []).length > 0) {
        return "このマジックのコストはすべてリザーブから支払わなくてはなりません"
    }
    // 相手フィールドに発生源があれば、マジックのコストをスピリット上のコアでは支払えない
    // （reserveOnlyOpponentと違いネクサス上のコアは支払える。paySourcesはどちらのinstanceIdも受け付けるためfindSpiritで判定）
    if (
        hasMagicRestriction(state, pid, "noSpiritCoresOpponent") &&
        (paySources ?? []).some((src) => findSpirit(player, src.instanceId) !== undefined)
    ) {
        return "このマジックのコストは、相手のスピリット上のコアでは支払えません"
    }
    // 相手フィールドに発生源があれば、自分のフィールドのシンボル色と一致しない色のマジックは使用できない
    const fieldSymbolColors = ownFieldSymbolColors(state, pid)
    if (
        hasMagicRestriction(state, pid, "colorLockOpponent", fromHand) &&
        !card.colors.some((c) => fieldSymbolColors.has(c))
    ) {
        return "このマジックの色と一致するシンボルが自分のフィールドにないため使用できません"
    }

    // 相手フィールドに発生源があれば、**使用者のトラッシュにあるマジックカード**と同じ色を含むマジックは使用できない
    // （colorLockOpponent の裏返し）
    if (hasMagicRestriction(state, pid, "trashColorLockOpponent", fromHand)) {
        const lockedColors = new Set<Color>()
        for (const trashed of state.players[pid].trashCards) {
            const t = getCard(trashed)
            if (!isMagicCard(t, "trash", state, pid)) continue
            for (const c of t.colors) lockedColors.add(c)
        }
        if (card.colors.some((c) => lockedColors.has(c))) {
            return "自分のトラッシュにある同じ色のマジックがあるため、このマジックは使用できません"
        }
    }

    // ownTurnForbidden：発生源の持ち主のターン中はこのマジックを使用できない（battle/main どちらの経路でも宣言自体を拒否）
    if (
        state.turnPlayer === pid &&
        card.effects.some((e) => e.kind === "magic" && e.timing === useTiming && e.ownTurnForbidden)
    ) {
        return "このマジックは自分のターンでは使用できません"
    }
    // 「この効果は〜ないと使えない」（useCondition）：使う前に見る（2026-09-26 ユーザー確認）。使うことになる timing のエントリで判定する
    for (const e of card.effects) {
        if (e.kind !== "magic" || e.timing !== useTiming || !e.useCondition) continue
        const failure = magicConditionFailure(state, pid, e.useCondition)
        if (failure) return `${failure}ため、このマジックは使用できません`
    }
    // 「〜とき、〜する」（condition）も、そのタイミングの効果がすべて条件を満たさず不発になるなら使用できない
    // （2026-10-29 ユーザー指摘。対象がいないマジックと同じ考え方＝targetRequirement.ts）
    const useEntries = card.effects.filter((e) => e.kind === "magic" && e.timing === useTiming)
    const condFailures = useEntries.map((e) => (e.kind === "magic" && e.condition ? magicConditionFailure(state, pid, e.condition) : null))
    if (condFailures.length > 0 && condFailures.every((f) => f !== null)) return `${condFailures[0]}ため、このマジックは使用できません`
    if (card.effects.some((e) => e.kind === "magic" && e.timing === useTiming && e.oncePerTurnByName)) {
        const onceErr = oncePerTurnByNameDenial(state, pid, card.name, useTiming)
        if (onceErr) return onceErr
    }
    // blocksUse なマジック使用税（BS35-X02-1）：支払えなければマジックカード自体を使用できない（Q5825 の手札耐性は magicUseTaxDenial 内で判定）
    const taxDenial = magicUseTaxDenial(state, pid, taxFrom ?? (fromHand ? FROM_HAND : undefined), flashTimingUse)
    if (taxDenial) return taxDenial
    return null
}

// マジック使用の「コア支払い以外」の可否判定（validateCastMagic と viewFor の handUseDenials が共用）
export function castMagicNonPaymentDenial(state: GameState, pid: PlayerId, card: CardData, useTiming: "main" | "flash", taxFrom: UseFrom = FROM_HAND, paySources?: PaySource[], paidWithSoulCore?: boolean): string | null {
    if (taxFrom.zone === "trash" && useTiming !== "flash") return "トラッシュからはフラッシュ効果のみ使用できます"
    const fromTegamoto = taxFrom.zone !== "hand"
    const restricted = magicUseRestriction(state, pid, card, useTiming, paySources, taxFrom.zone === "hand", taxFrom, Boolean(state.battle && state.isFlashTiming))
    if (restricted) return restricted
    const allMagicEffects = magicEffectsOf(card, state, pid)
    const useEntries = allMagicEffects.filter((e) => e.timing === useTiming)
    const windowDenial = magicUseWindowDenial(state, pid, card.cardId, useTiming)
    if (windowDenial) return windowDenial
    if (state.battle) {
        const flashError = validateHandFlash(state, pid, fromTegamoto ? undefined : "magic", !fromTegamoto)
        if (flashError) return flashError
        if (!card.flash && !allMagicEffects.some((e) => e.timing === "flash")) return "このマジックはフラッシュタイミングで使用できません"
        // 「ブロック宣言後のフラッシュで使えない」。ブロックされているかは blockerInstanceId で見る
        // （ブロックしない＝takeLife はその場でライフ処理まで進むので、ここに来る窓が無い）
        if (
            state.battle.blockerInstanceId !== null &&
            allMagicEffects.some((e) => e.timing === "flash" && e.afterBlockForbidden)
        ) {
            return "このマジックはブロック宣言後のフラッシュタイミングでは使用できません"
        }
    } else {
        const timing = checkMainTiming(state, pid)
        if (timing) return timing
        if (useEntries.length > 0 && useEntries.every((e) => e.mainForbidden)) {
            return "このマジックはメインステップでは使用できません"
        }
        // メインステップからフラッシュ効果を使うことを禁止する
        if (
            useTiming === "flash" &&
            (hasMagicRestriction(state, pid, "noFlashAll", !fromTegamoto) || hasMagicRestriction(state, pid, "noFlashOpponent", !fromTegamoto))
        ) {
            return "このターン、マジックカードのフラッシュ効果を使用できません"
        }
    }
    if (magicTargetMissing(state, pid, card, useTiming, paidWithSoulCore)) return "効果の対象がいないため、このマジックは使用できません"
    // 「〜することで」を払えない・後半を解決できないなら使用できない（COST_MODEL §1）。使うタイミングの効果がすべてそうなるときだけ拒否する
    const payFailures = useEntries.map((e) => (e.kind === "magic" && e.action.type === "pay" ? unpayablePayReason(state, pid, e.action, card) : null))
    if (payFailures.length > 0 && payFailures.every((f) => f !== null)) return `${payFailures[0]}ため、このマジックは使用できません`
    return null
}

export function validateCastMagic(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    targetInstanceId?: string,
    paySources?: PaySource[],
    fromTegamoto?: boolean,
    exReductionTrashIndices?: number[],
    paySoulCoreFromReserve?: boolean,
    // 「自分の◯シンボルがあれば[ソウルコア]だけで使用できる」（kind:"soulCoreOnlyCast"）で使用する
    useSoulCoreOnly?: boolean,
    timing?: "main" | "flash",
    fromTegamotoFaceDown?: boolean,
    fromTrash?: boolean,
): string | null {
    const player = state.players[pid]
    const anyTegamoto = fromTegamoto === true || fromTegamotoFaceDown === true
    const cardId = fromTrash ? player.trashCards[handIndex] : fromTegamotoFaceDown ? player.tegamotoFaceDown[handIndex] : fromTegamoto ? player.tegamoto[handIndex] : player.hand[handIndex]
    if (cardId === undefined) return fromTrash ? "トラッシュにカードがありません" : anyTegamoto ? "手元にカードがありません" : "手札にカードがありません"
    const card = getCard(cardId)
    const taxFrom: UseFrom = fromTrash ? { zone: "trash" } : fromTegamotoFaceDown ? tegamotoUseFrom(true, cardId) : fromTegamoto ? tegamotoUseFrom(false, cardId) : FROM_HAND
    // 手札に限った使用禁止は、手元・トラッシュからの使用には掛からない（Q2592 と同じ考え方。#528）。裏向きの手元は自身の手元耐性が働かない（Q653）
    const bannedMagic = fromTrash ? trashMagicConditionDenial(state, pid, cardId) : fromTegamotoFaceDown ? tegamotoCardsBanned(state, pid, undefined, true) : fromTegamoto ? tegamotoCardsBanned(state, pid, cardId) : handCardBanned(state, pid, cardId)
    if (bannedMagic) return bannedMagic
    // 裏向きの手元では「マジックカードとしても扱う」等の効果が働かないため、本来のマジックカードのみ使用可（Q655）
    if (fromTegamotoFaceDown ? card.type !== "magic" : !isMagicCard(card, fromTrash ? "trash" : fromTegamoto ? "tegamoto" : "hand", state, pid)) return "マジックカードではありません"

    if (targetInstanceId !== undefined) {
        const exists =
            findBattler(state.players[pid], targetInstanceId) !== undefined ||
            findBattler(state.players[opponentOf(pid)], targetInstanceId) !==
                undefined
        if (!exists) return "対象のスピリットが見つかりません"
        const enemyTarget = findBattler(
            state.players[opponentOf(pid)],
            targetInstanceId,
        )
        // 耐性の判定は resistanceAgainst に一本化してある（マジックの対象指定なので magic / targeted）。
        // ここを個別述語で書くと、装甲・完全耐性のように**この経路にだけ無い軸**が生まれる
        if (
            enemyTarget &&
            isResisted(state, opponentOf(pid), enemyTarget, {
                op: "other",
                scope: "targeted",
                actorPid: pid,
                sourceType: "magic",
                ...(card.type !== "magic" ? { extraSourceTypes: [card.type] } : {}),
                sourceColors: card.colors,
            })
        ) {
            return "このスピリットは効果の対象にできません"
        }
    }

    const useTiming = fromTrash ? (timing === "main" ? null : magicUseTiming(card, !!state.battle, "flash", state, pid)) : magicUseTiming(card, !!state.battle, timing, state, pid)
    if (useTiming === null) return fromTrash && timing === "main" ? "トラッシュからはフラッシュ効果のみ使用できます" : timing === "main" ? "フラッシュタイミングではメイン効果を使用できません" : "このマジックにはその効果がありません"
    if (fromTegamoto === true) {
        const tegOpt = tegamotoUsageOptions(state, pid, handIndex).find((o) => o.kind === "magic" && o.timing === useTiming)
        if (tegOpt?.denial !== undefined && tegOpt.denial !== null) return tegOpt.denial
    }
    const allMagicEffects = magicEffectsOf(card, state, pid)
    const useEntries = allMagicEffects.filter((e) => e.timing === useTiming)
    const paidWithSoulCore = useSoulCoreOnly === true || paySoulCoreFromReserve === true || (paySources ?? []).some((src) => src.includeSoulCore === true)
    const nonPayErr = castMagicNonPaymentDenial(state, pid, card, useTiming, taxFrom, paySources, paidWithSoulCore)
    if (nonPayErr) return nonPayErr

    // 《継召》のEXシンボル除外軽減（validateSummon と同じ検証）
    let exReductionSymbols: Color[] = []
    if (exReductionTrashIndices && exReductionTrashIndices.length > 0) {
        const res = validateExReductionTrash(state, pid, card, exReductionTrashIndices, fromTrash ? handIndex : undefined)
        if ("error" in res) return res.error
        exReductionSymbols = res.symbols
    }
    if (useSoulCoreOnly) {
        if (soulCoreToTrashBlocked(state, pid)) return "[ソウルコア]をトラッシュに置けません"
        if (!canCastMagicBySoulCoreOnly(state, pid, card)) return "このマジックは[ソウルコア]だけで使用できません"
        // [ソウルコア]の所在はリザーブか自分のフィールド（スピリット・ネクサスの上）。トラッシュは不可（2026-10-06・2026-12-16 ユーザー確認）
        if (player.soulCore === null || player.soulCore.zone === "trash" || player.soulCore.zone === "removed") return "[ソウルコア]がありません"
        if (paySources && paySources.some((s) => s.soulCoreToMaintain === true)) {
            return "マジックはコアを置かないため[ソウルコア]を維持コアにできません"
        }
        const surcharge = magicSurcharge(state, pid, card)
        if (surcharge === 0) {
            if (paySources && paySources.length > 0) return "[ソウルコア]だけで使用する場合は他のコアを支払えません"
        } else {
            if (paySoulCoreFromReserve === true || (paySources ?? []).some((s) => s.includeSoulCore === true)) {
                return "[ソウルコア]は本体コストの支払いに使うため余分コストには使えません"
            }
            if (player.soulCore.zone === "instance") {
                const hostId = player.soulCore.instanceId
                const host = findBattler(player, hostId) ?? findNexus(player, hostId)
                const fromHost = (paySources ?? []).filter((s) => s.instanceId === hostId).reduce((sum, s) => sum + s.count, 0)
                if (host && fromHost > normalCoresOn(player, host)) return "余分コストの支払いに[ソウルコア]を二重には使えません"
            }
            const surchargeError = validatePaySources(state, pid, surcharge, paySources, false)
            if (surchargeError) return surchargeError
        }
    }
    // kind:"payAssistByExhaust" via:"magic"（BS19-054）：疲労させることで使用コストの一部を肩代わりできる。
    // doCastMagic と同じ候補の最初の1つで割り引く
    const magicAssist = magicPayAssistCandidates(state, pid)[0]
    const magicAssistDiscount = magicAssist ? magicAssist.discount : 0
    const magicCost = Math.max(0, effectiveCost(state, pid, card, false, exReductionSymbols, false, !anyTegamoto && !fromTrash, false, fromTrash ? "trash" : fromTegamotoFaceDown ? "tegamotoFaceDown" : undefined, undefined, true) - magicAssistDiscount)
    const minPay = magicMinPayCost(card)
    if (minPay > 0 && (!useSoulCoreOnly ? magicCost < minPay : minPay > 1)) return `このマジックは${minPay}コスト以上支払わなければ使用できません`
    // requiresSoulCorePayment（BS31-101-2）：使う timing のエントリにあれば、支払いに[ソウルコア]が必須
    if (!useSoulCoreOnly && useEntries.some((e) => e.kind === "magic" && e.requiresSoulCorePayment === true)) {
        const soulError = soulCorePaymentError({ cost: magicCost, paySoulCoreFromReserve, paySources, soulCore: player.soulCore })
        if (soulError) return soulError
    }
    const payError = useSoulCoreOnly
        ? null // [ソウルコア]だけで使用するとき通常コアの支払い検証は不要（コスト0として扱う）
        : validatePaySources(state, pid, magicCost, paySources, paySoulCoreFromReserve, undefined, undefined, paySoulCoreFromReserve === true)
    if (payError) return payError
    return reserveTaxPayDenial(state, pid, "magic", taxFrom, magicCost, paySources, useSoulCoreOnly, paySoulCoreFromReserve, Boolean(state.battle && state.isFlashTiming))
}

export function validateActivateAbility(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    effectId: string,
): string | null {
    // ネクサスの起動能力もあるのでスピリットで見つからなければネクサスも探す。
    // 【合体時】の起動能力は合体しているブレイヴが持つので combinedBraves も探す（その場合レベル・バトル参加・疲労はホストを見る）。
    // 置かれたスピリットカードから得た起動能力は turnVirtualInstances（lentSpiritHostId）から探す
    const brave = state.players[pid].field.combinedBraves.find((b) => b.instanceId === instanceId)
    const lent = state.players[pid].turnVirtualInstances.find((v) => v.lentSpiritHostId !== undefined && v.instanceId === instanceId)
    const inst =
        findBattler(state.players[pid], instanceId) ??
        nexusInstances(state.players[pid]).find((n) => n.instanceId === instanceId) ??
        brave ??
        lent
    if (!inst) return "対象のカードが見つかりません"
    // 場のスピリットから始める入れ替え（kind:"swapWithHand"・F31-1）は起動ボタン共用。
    // 判定は画面・AIと同じ swapWithHandCheck 1か所
    const swapEffect = [inst, ...lentSpiritsOf(state.players[pid], inst)].some((src) =>
        getCard(src.cardId).effects.some((e) => e.kind === "swapWithHand" && e.id === effectId),
    )
    if (swapEffect) {
        if (state.pendingChoice) return "他の効果の解決中です"
        const checked = swapWithHandCheck(state, pid, inst, effectId)
        return typeof checked === "string" ? checked : null
    }
    const borrowed = borrowedFlashAttackEntry(state, inst, effectId)
    const effect =
        borrowed?.effect ??
        getCard(inst.cardId).effects.find(
            (e) => e.kind === "activated" && e.id === effectId,
        )
    if (!effect || effect.kind !== "activated") return "起動能力が見つかりません"
    // FW1-9（BS48-072）：相手の効果で【神技】が発揮できない間は拒否する（画面のボタンと同じ判定。【神域】は止めない）
    if ((effect as { ability?: string }).ability === "skill" && grandwalkerSkillBlockedFor(state, pid)) return "効果により【神技】は発揮できません"
    if (containsTenshinAction(effect.action) && grandwalkerTenshinBlockedFor(state, pid)) return "効果により【転神】は発揮できません"
    const host = brave && !borrowed
        ? hostsForWhileCombined(state.players[pid], brave, effect.whileCombined)[0]
        : lent !== undefined
            ? state.players[pid].field.spirits.find((s) => s.instanceId === lent.lentSpiritHostId)
            : inst
    if (!host) return "合体先のスピリットが見つかりません"
    const level = currentLevel(host).level
    if (!borrowed) {
        if (effect.whileCombined && !brave && !combinedGateOk(state, pid, inst, effect, host)) return "合体しているときだけ発動できます"
        if (!effect.whileCombined && brave) return "この効果は合体中のブレイヴからは発動できません"
    }
    // ステップ・手番の明示（『自分のアタックステップ』等）。timing だけでは絞れないぶんをここで見る（entryActive も見るが、理由の文言を分けるため先に見る）
    if (effect.phaseTurn) {
        if (state.phase !== effect.phaseTurn.phase) return "このステップでは発動できません"
        const turnOk =
            effect.phaseTurn.turn === "both" ||
            (effect.phaseTurn.turn === "own") === (state.turnPlayer === pid)
        if (!turnOk) return "このターンでは発動できません"
    }
    if (borrowed ? instEffectsSuppressed(host) : !entryActive(state, pid, inst, effect, level, host)) {
        return "現在のレベルでは発動できません"
    }
    if (effect.ownTurnOnly && state.turnPlayer !== pid) return "このターンでは発動できません"
    if (effect.timing === "flashBattle") {
        if (!state.isFlashTiming || !state.battle) {
            return "フラッシュタイミングではありません"
        }
        const flashDenial = flashUseDenial(state, pid)
        if (flashDenial) return flashDenial
    } else if (effect.timing === "main") {
        // 『自分のメインステップ』：自分のターンのメインステップ中なら任意のタイミングで発動できる。バトル中は対象外で優先権も見ない
        const mainTiming = checkMainTiming(state, pid)
        if (mainTiming) return mainTiming
        if (state.pendingChoice) return "他の効果の解決中です"
    } else if (effect.timing === "attackInstead") {
        if (state.pendingChoice) return "他の効果の解決中です"
        const slot = attackInsteadDenial(state, pid, host)
        if (slot) return slot
    } else if (effect.timing === "flash") {
        // flashBattleと異なり、バトル外（自分のメインステップ）でも発動できる。
        // バトル外の「フラッシュ優先権」窓が無いため、自分のメインステップを唯一のバトル外発動タイミングとする決定的簡略化
        const inBattleFlash = state.isFlashTiming && state.battle !== null
        const inOwnMain = !state.battle && state.turnPlayer === pid && state.phase === "main"
        if (!inBattleFlash && !inOwnMain) {
            return "フラッシュタイミングではありません"
        }
        const flashDenial = inBattleFlash ? flashUseDenial(state, pid) : null
        if (flashDenial) return flashDenial
    }
    const isGwHost = host.instanceId !== inst.instanceId && state.players[pid].field.grandwalkers.some((g) => g.instanceId === host.instanceId)
    // 効果文の「このスピリット」は合体スピリット（ホスト）を指すので、pay 判定の self も doActivateAbility と同じくホストを渡す
    const actionSelf = host
    if (effect.action.type === "pay") {
        const payFailure = unpayablePayReason(state, pid, effect.action, getCard(isGwHost ? host.cardId : inst.cardId), actionSelf, true)
        if (payFailure !== null) return `${payFailure}ため、発動できません`
    }
    if (effect.action.type === "combineOwnBrave" && effect.action.hostSelf && braveCombineOntoSelfCandidates(state, pid, inst, effect.action).length === 0) {
        return "合体させられるブレイヴがいません"
    }
    const condDenial = activatedConditionsDenial(state, pid, inst, host, effect.condition)
    if (condDenial !== null) return condDenial
    // フラッシュ優先権（手札のカードではなくスピリットの能力なので lockFlash は適用しない）。
    // timing:"main" はフラッシュの窓ではないので優先権を見ない
    if (effect.timing !== "main" && effect.timing !== "attackInstead" && pid !== state.priorityPlayer) {
        return "現在フラッシュの優先権がありません"
    }
    // 「ターンに1回」：既定は発生源1体につき1回。onceScope:"name" は同名で1回
    if (effect.oncePerTurn && isOnceUsed(state, pid, inst, effect, "activatedUsedTurn")) {
        return "この効果はこのターンすでに使いました"
    }
    // 「ターンにN回まで」：onceScope:"name" はプレイヤーごと・カード名ごとに数える（BS20-X01）
    if (effect.maxPerTurn !== undefined) {
        const used = effect.onceScope === "name" ? usedNameCountThisTurn(state, pid, inst.cardId, effect.id) : usedCountThisTurn(state, inst, effect.id)
        if (used >= effect.maxPerTurn) return "この効果はこのターンの使用回数に達しました"
    }
    // 〔バトル1回〕（oncePerBattle）：このバトルで発動済みなら拒否（バトル終了で枠は戻る）
    if (effect.oncePerBattle && isOncePerBattleUsed(state, inst, effect.id)) {
        return "この効果はバトルに1回しか使えません"
    }
    // 「ステップに1回」（oncePerAttackStep）：triggered と記録（triggeredUsedAttackStep）を共用する（F50-11・BS50-046）
    if (effect.oncePerAttackStep === true && inst.triggeredUsedAttackStep?.[effect.id] === (state.attackStepSeq ?? 0)) {
        return "この効果はアタックステップに1回しか使えません"
    }
    // ゲーム中に1回しか使えないキーワード能力（プレイヤーごと。【EXドライブ】Q18059・Q18060）
    if (effect.oncePerGameByKeyword !== undefined && state.players[pid].usedOncePerGameKeywords?.includes(effect.oncePerGameByKeyword)) {
        return "この効果はゲーム中に1回しか使えません"
    }
    // ゲーム中に1回しか使えない同名能力（プレイヤー・カード名ごと。SD54-014・Q24275）
    if (effect.oncePerGameByName === true && state.players[pid].usedOncePerGameNames?.includes(getCard(inst.cardId).name)) {
        return "この効果はゲーム中に1回しか使えません"
    }
    if (effect.action.type === "chooseActionMode" && !hasSelectableActionMode(state, pid, actionSelf, effect.action)) {
        return "この効果の選べる選択肢がありません"
    }
    // コスト支払い可否。exhaustSelf は既に疲労していると払えない。cost 省略時は追加コストなし
    if (effect.cost === undefined && (effect.action.type === "pay" || effect.action.type === "swapSelfWithZone" || (effect.action.type === "chooseActionMode" && effect.action.viableOnly)) && !activatedActionResolvable(state, pid, actionSelf, effect.action, undefined, { refreshContinuous: (board) => refreshLevelAsOverrides(board as GameState) })) {
        return "コストを払えないか、効果の対象がいません"
    }
    // 煌臨元のマジックを破棄することで発揮する効果（BS43-057-3）は、破棄できるカードが無ければ起動できない
    if (effect.action.type === "castKourinOriginMagic" && kourinOriginResolvableMagicCandidates(state, pid, inst).length === 0) {
        return "破棄できるマジックカードが煌臨元にありません"
    }
    if (effect.cost !== undefined) {
        if (!activatedActionResolvable(state, pid, actionSelf, effect.action, undefined, { refreshContinuous: (board) => refreshLevelAsOverrides(board as GameState) })) return "効果の対象がいません"
        if ("exhaustSelf" in effect.cost) {
            if (host.isRested) return "すでに疲労しています"
            if (costExhaustLocked(state, pid, host)) return "効果では疲労しない"
        } else if ("selfCoresToTrash" in effect.cost) {
            const selfTrashPayable = soulCoreToTrashBlocked(state, pid) ? normalCoresOn(state.players[pid], host) : host.cores
            if (selfTrashPayable < effect.cost.selfCoresToTrash) return "コアが足りません"
            if (coreRemovalAllowed(state, { ownerPid: pid, target: host, amount: effect.cost.selfCoresToTrash, cause: "cost", actorPid: pid }) < effect.cost.selfCoresToTrash) return "コアを取り除けません"
        } else if ("discardHandFamily" in effect.cost) {
            if (!canDiscardHand(state, pid)) return "手札を破棄できません"
            const wanted = effect.cost.discardHandFamily
            const hasCard = state.players[pid].hand.some(
                (cardId) => getCard(cardId).type === "spirit" && cardHasFamily(state, pid, getCard(cardId), wanted),
            )
            if (!hasCard) return "破棄できるカードが手札にありません"
        } else if ("discardHandColor" in effect.cost) {
            if (!canDiscardHand(state, pid)) return "手札を破棄できません"
            const color = effect.cost.discardHandColor
            const hasCard = state.players[pid].hand.some((cardId) => cardHasColor(getCard(cardId), color, "hand"))
            if (!hasCard) return "破棄できるカードが手札にありません"
        } else if ("exhaustOwnFamilyOne" in effect.cost) {
            const family = effect.cost.exhaustOwnFamilyOne
            const hasCandidate = state.players[pid].field.spirits.some(
                (s) => !s.isRested && !costExhaustLocked(state, pid, s) && matchesFamilyFilter(state, pid, s, family),
            )
            if (!hasCandidate) return "疲労させられるスピリットがいません"
        } else if ("discardHandOne" in effect.cost) {
            if (!canDiscardHand(state, pid)) return "手札を破棄できません"
            if (host.isRested) return "すでに疲労しています"
            if (costExhaustLocked(state, pid, host)) return "効果では疲労しない"
            if (state.players[pid].hand.length < 1) return "破棄できるカードが手札にありません"
        } else if ("discardHandKeyword" in effect.cost) {
            if (!canDiscardHand(state, pid)) return "手札を破棄できません"
            const keyword = effect.cost.discardHandKeyword
            const hasCard = state.players[pid].hand.some(
                (cardId) => getCard(cardId).type === "spirit" && hasKeyword(cardId, keyword),
            )
            if (!hasCard) return "破棄できるカードが手札にありません"
        } else if (effect.cost.reserveOnly === true) {
            // 「自分のリザーブのコアN個をトラッシュに置くことで」はリザーブからだけ（「Nコスト支払う」と違いフィールドのコアは使えない）
            const reserveTrashPayable = soulCoreToTrashBlocked(state, pid) ? normalReserveOf(state.players[pid]) : state.players[pid].reserve
            if (reserveTrashPayable < effect.cost.reserveToTrash) return "リザーブのコアが足りません"
        } else if (costPayPlan(state, pid, Math.max(0, effect.cost.reserveToTrash - (effectCostDiscountNexus(state, pid, inst.cardId)?.amount ?? 0)), undefined, false) === null) {
            return "コアが足りません"
        }
    }
    // summon{from:"hand"} に requireCandidate があるとき、手札に候補が1枚もなければ起動自体を拒否する
    // （受理すると「バウンスだけ起きて必須の召喚が不発」になるため。sequence/if の中も走査）
    for (const action of effectActionsDeep(effect.action)) {
        if (action.type === "moveCards" && action.requireCandidate === true) {
            if (moveCardCandidates(state, pid, opponentOf(pid), action, undefined, inst.cardId).length === 0) return "手札に召喚できる対象がありません"
        }
        if (action.type === "summon" && action.from === "hand" && action.requireCandidate === true) {
            const hasCandidate = summonZones(action).some((zone) =>
                summonZoneCards(state, pid, zone).some((cardId) => summonFromHandFreeCandidateMatches(state, pid, inst, action, cardId, zone)),
            )
            if (!hasCandidate) return "召喚できる対象がありません"
        }
        if (action.type === "moveKourinOrigin" && action.source.from === "self" && !activatedActionResolvable(state, pid, inst, action)) {
            return "煌臨元カードとして追加できる対象がありません"
        }
    }
    return null
}

// 起動効果の action ツリーから summon{from:"hand"} 等を再帰的に収集する（sequence と if/then/else を辿る）
function effectActionsDeep(action: EffectAction, acc: EffectAction[] = []): EffectAction[] {
    acc.push(action)
    if (action.type === "sequence") {
        for (const a of action.actions) effectActionsDeep(a, acc)
    } else if (action.type === "if") {
        effectActionsDeep(action.then, acc)
        if (action.else) effectActionsDeep(action.else, acc)
    }
    return acc
}

export function validateAttack(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    targetSpiritInstanceId?: string,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
    // mustAttackNow から呼ぶとき：「最初にアタックしなければならない」個体の確認は飛ばす（その確認が mustAttackNow を呼ぶので循環する）
    ignoreAttackOrder = false,
    // 疲労状態でも続けてアタックする効果（BS38-CP01【ダブルドライブ】。Q20592）
    allowRested = false,
    // 持ち主自身への強制アタック（FW1-17・BS48-X10）：自分のターン判定・疲労判定・先頭アタック順だけを飛ばし、他のアタック不可条件は通常どおり見る
    attackOwnSide = false,
    // 同時アタック（BS49-X08・BS50-X03）の2体目以降
    coAttackerInstanceIds?: string[],
): string | null {
    if (!attackOwnSide && state.turnPlayer !== pid) return "自分のターンではありません"
    if (state.phase !== "attack") return "アタックステップではありません"
    if (state.turn === 1) return "先攻1ターン目はアタックできません"
    if (state.battle) return "バトルの解決中です"
    const inst = findCombatant(state.players[pid], instanceId)
    if (!inst) return "対象のスピリットが見つかりません"
    const coIds = coAttackerInstanceIds?.filter((id) => id !== "") ?? []
    const coInsts: CardInstance[] = []
    if (coIds.length > 0) {
        if (attackOwnSide) return "この効果では同時アタックできません"
        for (const coId of coIds) {
            const co = findCombatant(state.players[pid], coId)
            if (!co) return "同時アタックするスピリットが見つかりません"
            coInsts.push(co)
        }
        const coErr = canCoAttackGroup(state, pid, inst, coInsts)
        if (coErr) return coErr
    }
    if (!allowRested && !attackOwnSide && !canAttackInCurrentPosture(state, pid, inst)) return inst.heavyRested ? "重疲労しているためアタックできません" : "疲労しているためアタックできません"
    if (cantActByTimed(state, inst)) return "このターンの間、このスピリットはアタックできません"
    if (currentLevel(inst).level < 1) return "レベル1未満のためアタックできません"
    const first = ignoreAttackOrder || attackOwnSide
        ? undefined
        : battlers(state.players[pid]).find((s) => s.instanceId !== instanceId && !coIds.includes(s.instanceId) && mustAttackFirst(state, s) && mustAttackNow(state, pid, s))
    if (first) return `${getCard(first.cardId).name}がこのステップの最初にアタックしなければなりません`
    if (instSingleCoreCantAct(state, pid, inst)) {
        return "コア1個しか置いていないスピリットはアタックできません"
    }
    if (inst.cores === 1 && hasGlobalConstraint(state, "singleCoreCantAttack")) {
        return "コア1個しか置いていないスピリットはアタックできません"
    }
    if (instCostCantAct(state, inst)) {
        return "コストが低いためアタックできません"
    }
    if (instCantAttackByOpponentCost(state, pid, inst)) {
        return "コストによりアタックできません"
    }
    if (instCantAttackByCost(state, inst)) {
        return "コストによりアタックできません"
    }
    if (timedCantAttackByCost(state, pid, inst)) {
        return "コストによりアタックできません"
    }
    if (instCantAttackByFewOwnSpirits(state, pid, inst)) {
        return "自分のフィールドのスピリットが少ないためアタックできません"
    }
    // F31-9：手札破棄が要るアタックは、破棄できる手札が足りなければ宣言できない（破棄自体は doAttack）
    const handDiscard = attackHandDiscardRequirement(state, pid, inst, coInsts)
    if (handDiscard.eligibleHandIndices.length < handDiscard.count) {
        return "手札を破棄できないためアタックできません"
    }
    // アタックにはリザーブのコア1個の支払いが要る。リザーブが空ならアタック不可（支払い自体は GameEngine.doAttack が自動で行う）
    const toll = attackTollTotal(state, pid, inst, coInsts)
    const payToll = attackPayTollCount(state, pid, inst, coInsts)
    if (toll > 0 && reservePayableToTrash(state, pid) < toll - payToll) {
        return `リザーブのコアが${String(toll - payToll)}個ないためアタックできません`
    }
    const selfErr = validateAttackSelfCoreToll(state, pid, inst, coInsts)
    if (selfErr) return selfErr
    // attackPayToll（26RSD06-011）はフィールドのコアも含めて払える（2026-10-11 ユーザー確認）。
    // paySources 省略時はリザーブだけで払う（AI・旧クライアント）
    if (payToll > 0) {
        if (!paySources || paySources.length === 0) {
            if (reservePayableToTrash(state, pid) < toll) return `リザーブのコアが${String(toll)}個ないためアタックできません`
        } else {
            const payError = validatePaySources(state, pid, payToll, paySources, paySoulCoreFromReserve, undefined, undefined, paySoulCoreFromReserve === true)
            if (payError) return `アタックするには${String(payToll)}コスト必要です（${payError}）`
            const fromSelf = paySources.find((s) => s.instanceId === instanceId)
            if (fromSelf && inst.cores - fromSelf.count < instMinLevelCores(inst)) {
                return "アタックするスピリットの維持コアを支払いに使うことはできません"
            }
            for (const coInst of coInsts) {
                const fromCo = paySources.find((s) => s.instanceId === coInst.instanceId)
                if (fromCo && coInst.cores - fromCo.count < instMinLevelCores(coInst)) {
                    return "アタックするスピリットの維持コアを支払いに使うことはできません"
                }
            }
        }
    } else if (paySources && paySources.length > 0) {
        return "このアタックにコストは要りません"
    }
    if (instCantAttack(state, pid, inst)) {
        return "このスピリットはアタックできません"
    }
    if (attackOncePerTurnLimitApplies(state, inst)) {
        return "このスピリットは既にこのターンアタックしています"
    }
    if (attackTotalOncePerTurnLimitApplies(state, pid, inst)) {
        return "このターンはコストの低いスピリットがすでにアタックしています"
    }
    if (attackTotalBySymbolLimitApplies(state, pid, inst)) {
        return "このターンはシンボルの多いスピリットがすでにアタックしています"
    }
    if (attackOncePerTurnByCostLimitApplies(state, inst)) {
        return "このスピリットは既にこのターンアタックしています"
    }

    const forcedTargets = mustBeAttackTargetIds(state, pid, inst)
    if (forcedTargets.length > 0) {
        if (targetSpiritInstanceId === undefined) return "相手の効果により、相手のスピリットを指定してアタックしなければなりません"
        if (!forcedTargets.includes(targetSpiritInstanceId)) return "相手の効果により、指定されたスピリットしか指定できません"
    }

    // 必ず指定アタック（X13-13）：指定できる相手のスピリットがいるのに、指定せずアタックするのは拒否する
    if (targetSpiritInstanceId === undefined && mandatoryDirectAttackTargetIds(state, pid, inst).length > 0) {
        return "相手のスピリットを指定してアタックしなければなりません"
    }

    if (targetSpiritInstanceId !== undefined) {
        const targetFilter = directAttackFilter(state, pid, inst)
        if (targetFilter === null) {
            return "このスピリットは指定アタックできません"
        }
        const opponentPlayer = state.players[opponentOf(pid)]
        const target = targetFilter.includeUltimate ? findBattler(opponentPlayer, targetSpiritInstanceId) : findSpirit(opponentPlayer, targetSpiritInstanceId)
        if (!target) return "指定した相手スピリットが見つかりません"
        // アタッカーを渡す＝【装甲】/【重装甲】で効果を受けない個体は指定できない
        const filterError = matchesDirectedAttackFilter(targetFilter, target, state, opponentOf(pid), {
            pid,
            inst,
        })
        if (filterError) return filterError
    }
    return null
}

// 効果で「可能ならブロックしなければならない」と指定され、いまブロックできる自分のスピリット（26RSD03-007）。
// 支払いが要るブロックは任意なので強制しない（hasLegalBlocker と同じ）
function forcedBlockers(state: GameState, pid: PlayerId): CardInstance[] {
    const ids = mustBlockDuty(state, pid).designatedIds
    return battlers(state.players[pid]).filter((s) => ids.includes(s.instanceId))
}

export function validateBlock(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    paySources?: PaySource[],
    paySoulCoreFromReserve?: boolean,
    checkingDuty = false,
    targetAttackerInstanceId?: string,
): string | null {
    if (!state.battle) return "バトルが発生していません"
    const { attackerPid, defenderPid } = battleSides(state)
    if (pid !== defenderPid) return "防御側ではありません"
    // ブロック宣言はフラッシュタイミングの外（フラッシュ①終了後）でのみ可。優先権の有無に関わらずフラッシュ中は宣言できない
    if (state.isFlashTiming) {
        return "フラッシュタイミング中はブロックを宣言できません"
    }
    if (state.battle.blockerInstanceId) return "すでにブロックしています"
    const inst = findCombatant(state.players[pid], instanceId)
    if (!inst) return "対象のスピリットが見つかりません"
    if (isAttacking(state, instanceId)) return "アタックしているスピリットではブロックできません"
    // 2体同時アタックでブロック先が指定されたとき、アタック中の2体以外なら弾く
    if (targetAttackerInstanceId !== undefined && !isAttacking(state, targetAttackerInstanceId)) {
        return "指定したアタック中のスピリットが見つかりません"
    }
    // 複数体ブロック（blockRequiresCount）：必要数がそろうまで宣言を貯めるので同じ個体を二度は選べない
    if ((state.battle.pendingBlockerIds ?? []).includes(instanceId)) {
        return "そのスピリットはすでにブロック宣言しています"
    }
    if ((state.battle.pendingBlockerIds ?? []).length > 0 && targetAttackerInstanceId !== undefined && targetAttackerInstanceId !== state.battle.attackerInstanceId) {
        return "すでにブロック宣言を始めたアタック先と別のスピリットは選べません"
    }
    // 疲労状態でのブロック可否（canBlockWhileRested）はアタッカー情報が要るため、下の canBlock（共有実装）にまとめて判定させる
    if (currentLevel(inst).level < 1) return "レベル1未満のためブロックできません"
    if (instSingleCoreCantAct(state, pid, inst)) {
        return "コア1個しか置いていないスピリットはブロックできません"
    }
    if (instCostCantAct(state, inst)) {
        return "コストが低いためブロックできません"
    }
    const targetAtkId = targetAttackerInstanceId ?? state.battle.attackerInstanceId
    const costAttacker = findCombatant(state.players[attackerPid], targetAtkId)
    let fieldCoreToll = 0
    for (const c of costAttacker ? timedContentsOn(state, costAttacker) : []) {
        if (c.type !== "blockCost") continue
        if (c.cost === "destroyOwnSpirit" || c.cost === "heavyExhaustOwnSpirit" || c.cost === "spiritCoreToVoid" || c.cost === "spiritCoreToTrash" || c.cost === "reserveCoreToTrash") continue
        if ((c.cost === "lifeCoreToReserve" || c.cost === "lifeCoreToVoid") && (!c.ultimateOnly || instKind(inst) === "ultimate")) {
            const availLife = c.cost === "lifeCoreToVoid" ? normalLifeOf(state, pid) : state.players[pid].life
            if (availLife < c.count || !canPayLife(state, lifeCostQuery(pid, c.count, null, attackerPid))) return "ライフのコアが足りないためブロックできません"
        }
        if (c.cost === "fieldCoreToTrash") fieldCoreToll += c.count
        if (c.cost === "discardHand" && (state.players[pid].hand.length < c.count || !canDiscardHand(state, pid))) return "手札を破棄できないためブロックできません"
        if (c.cost === "discardMagic" && !canDiscardHand(state, pid)) return "手札を破棄できないためブロックできません"
        if (c.cost === "discardMagic" && state.players[pid].hand.filter((id) => isMagicCard(getCard(id), "hand", state, pid)).length < c.count) {
            return "手札にマジックカードがないためブロックできません"
        }
    }
    // 発生源ごとに1体ずつ別のスピリットを破壊するので、候補の合計が破壊の数に足りなければブロックできない（#700）。
    // ponytail: 発生源ごとに耐性が違う場合の割り当て（二部マッチング）はせず、どの破壊にも候補がいて、候補の和集合が数に足りるかだけ見る
    const destroyTolls = blockDestroyTolls(state, costAttacker)
    if (destroyTolls.length > 0) {
        const pools = destroyTolls.map((rec) => blockDestroyCandidates(state, pid, instanceId, rec))
        const union = new Set(pools.flatMap((pool) => pool.map((sp) => sp.instanceId)))
        if (pools.some((pool) => pool.length === 0) || union.size < destroyTolls.length) {
            return destroyTolls.length === 1 ? "破壊できるスピリットがいないためブロックできません" : `破壊できるスピリットが${String(destroyTolls.length)}体いないためブロックできません`
        }
    }
    // heavyExhaustOwnSpirit も発生源ごとに別の1体を重疲労させるので、候補の合計が数に足りなければブロックできない
    const heavyTolls = blockHeavyExhaustTolls(state, costAttacker)
    if (heavyTolls.length > 0) {
        const pools = heavyTolls.map((rec) => blockHeavyExhaustCandidates(state, pid, instanceId, rec))
        const union = new Set(pools.flatMap((pool) => pool.map((sp) => sp.instanceId)))
        if (pools.some((pool) => pool.length === 0) || union.size < heavyTolls.length) {
            return heavyTolls.length === 1 ? "重疲労させるスピリットがいないためブロックできません" : `重疲労させるスピリットが${String(heavyTolls.length)}体いないためブロックできません`
        }
    }
    // blockCost spiritCoreToVoid／spiritCoreToTrash：払えるスピリットのコアが足りなければブロックできない（BS43-X02・Q7029〜Q7031。CB02-018・Q12917・Q12918）
    if (!blockSpiritCoreMovePayable(state, pid, instanceId, costAttacker)) {
        return "ブロックのために置くスピリットのコアが足りないためブロックできません"
    }
    const selfTollReason = blockSelfCoreTollReason(state, pid, inst)
    if (selfTollReason !== null) return selfTollReason
    const reserveTollReason = blockReserveTollReason(state, pid, attackerPid, costAttacker)
    if (reserveTollReason !== null) return reserveTollReason
    if (blockExhaustSpiritRequired(state, attackerPid, costAttacker) && blockExhaustSpiritCandidates(state, pid, instanceId, attackerPid, costAttacker).length === 0) {
        return "疲労させるスピリットがいないためブロックできません"
    }
    // 制約 blockSpiritAllCoresToTrash：コアすべて（count 省略）は発生源ごとに別の1体から置くので、
    // 候補の和集合がコアすべての支払い数に足りなければブロックできない（destroyOwnSpirit と同じ数え方）
    const spiritCoreTolls = blockSpiritCoreTolls(state, attackerPid, costAttacker)
    if (spiritCoreTolls.length > 0) {
        const pools = spiritCoreTolls.map((toll) => blockSpiritCoreCandidates(state, pid, instanceId, attackerPid, toll))
        const allCoreCount = spiritCoreTolls.filter((toll) => toll.count === undefined).length
        const union = new Set(pools.flatMap((pool) => pool.map((sp) => sp.instanceId)))
        if (pools.some((pool) => pool.length === 0) || (allCoreCount > 0 && union.size < allCoreCount)) {
            return allCoreCount === spiritCoreTolls.length
                ? "コアすべてをトラッシュに置けるスピリットがいないためブロックできません"
                : "コアをトラッシュに置けるスピリットがいないためブロックできません"
        }
    }
    // 義務があり、ブロックできるスピリットがいるなら、アルティメットで済ませて義務を逃れることはできない（2026-11-29 ユーザー確認）
    if (!checkingDuty && instKind(inst) === "ultimate" && !(state.battle.designatedBlockerIds ?? []).includes(instanceId)) {
        const duty = blockDuty(state, pid)
        if (duty !== null && !duty.includeUltimate) return "可能ならばスピリットでブロックしなければなりません"
    }
    const forced = forcedBlockers(state, pid)
    if (forced.length > 0 && !forced.some((s) => s.instanceId === instanceId)) return "相手の効果により、指定されたスピリットでブロックしなければなりません"
    // BS31-004-1 の指定：ブロックできる指定個体がいる間は、その個体以外では宣言できない。
    // 指定個体が全員ブロックできなくなっていたら指定は無いものとして通常の義務に戻る
    const designated = designatedBlockers(state, pid)
    if (designated.length > 0 && !designated.some((s) => s.instanceId === instanceId)) return "相手の効果により、指定されたスピリット/アルティメットでブロックしなければなりません"
    const payNeed = blockPayCost(state, attackerPid, costAttacker)
    if (payNeed + fieldCoreToll > 0) {
        // fieldCoreToTrash 分はフィールドのコアでしか払えない（paySources の合計がその分以上あること）。
        // 合計（blockPayCost＋fieldCoreToTrash）の残りはリザーブで払える（#1715：同時にある場合も1回の支払いで見る）
        if (fieldCoreToll > 0) {
            const tollError = validateFieldCoreBlockToll(state, pid, instanceId, fieldCoreToll, paySources)
            if (tollError) return tollError
        }
        const payError = validatePaySources(state, pid, payNeed + fieldCoreToll, paySources, paySoulCoreFromReserve, undefined, undefined, paySoulCoreFromReserve === true)
        if (payError) return `ブロックするには${String(payNeed + fieldCoreToll)}コスト必要です（${payError}）`
        // ブロックするスピリット自身から払って維持コアを割ると、宣言と同時に消滅してしまう
        const fromSelf = paySources?.find((s) => s.instanceId === instanceId)
        if (fromSelf && inst.cores - fromSelf.count < instMinLevelCores(inst)) {
            return "ブロックするスピリットの維持コアを支払いに使うことはできません"
        }
    } else if (paySources && paySources.length > 0) {
        return "このブロックにコストは要りません"
    }

    const attacker = costAttacker

    // 制約判定（cantBlock / cantBlockLowerBp / unblockableBy）はクライアントの
    // ブロック可能ハイライトと同一の共有実装を使う
    // 疲労状態の指定個体を通すのはここ1か所（BS31-004-1。疲労のままブロックし「疲労したとき」は起きない）
    const reason = canBlock(state, pid, inst, attackerPid, attacker, { ignoreRested: (state.battle.designatedBlockerIds ?? []).includes(instanceId) })
    if (reason) return reason
    // 複数体ブロック：必要な体数をそろえられないならブロックそのものができない
    // （1体だけ宣言して止まると「1体でブロックできた」ことになってしまう）
    const required = blockRequiredCount(state, attackerPid, attacker, inst)
    const declared = state.battle.pendingBlockerIds ?? []
    const isUltimate = (sp: CardInstance): boolean => instKind(sp) === "ultimate"
    // スピリットとアルティメットは混ぜてそろえられない。強制ブロックの個体はアタッカー側の場にいる
    // 【連刃】はスピリット/アルティメットを混ぜて2体でブロックできる（BS31-X01 の文言）
    // Lv合計の形（BSC23-014-3）はスピリットとアルティメットを混ぜてよい
    const minLevelSum = blockMinLevelSum(state, attackerPid, attacker)
    if (minLevelSum === undefined && !renjinActive(state) && declared.some((id) => { const d = findCombatant(state.players[pid], id) ?? findCombatant(state.players[attackerPid], id); return d !== undefined && isUltimate(d) !== isUltimate(inst) })) {
        return "スピリットとアルティメットを混ぜてブロックすることはできません"
    }
    if (minLevelSum !== undefined) {
        // そろえられるLv合計（宣言済み＋ブロックできる個体）が届かないならブロックそのものができない
        const reachable = combatants(state.players[pid]).filter(
            (sp) => sp.instanceId === instanceId || declared.includes(sp.instanceId) || canBlock(state, pid, sp, attackerPid, attacker) === null,
        ).reduce((n, sp) => n + currentLevel(sp).level, 0)
        if (reachable < minLevelSum) {
            return `ブロックするにはLv合計${String(minLevelSum)}以上のスピリット/アルティメットが必要です`
        }
    } else if (required > 1) {
        const available = combatants(state.players[pid]).filter(
            (sp) =>
                isUltimate(sp) === isUltimate(inst) &&
                (sp.instanceId === instanceId ||
                declared.includes(sp.instanceId) ||
                canBlock(state, pid, sp, attackerPid, attacker) === null),
        ).length
        const forcedDeclared = declared.filter((id) => !combatants(state.players[pid]).some((sp) => sp.instanceId === id)).length
        if (available + forcedDeclared < required) {
            return `ブロックするにはスピリット${String(required)}体が必要です`
        }
    }
    return null
}


export function validatePass(state: GameState, pid: PlayerId): string | null {
    if (!state.battle || !state.isFlashTiming) return "フラッシュタイミングではありません"
    if (pid !== state.priorityPlayer) return "現在フラッシュの優先権がありません"
    return null
}

function mustAttackNow(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    // メインステップからのターン終了でもアタックステップは来るので、phase だけ attack にした写しで見る。
    // 制約も写しで読む：「相手のアタックステップ」の間だけの強制アタック（天眼機神ディアリーン Lv3）を、メインから直接ターン終了して避けられたため（2026-11-12）
    const atAttack = { ...state, phase: "attack" as const }
    // mustBeAttackTarget の mandatoryAttack（BS31-048-3）：指定先への指定アタックが通る間はアタックしなければならない（Q5304）。
    // 対象なしの宣言は指定の縛りで拒否されるので、指定先ごとに試す（mustAttackOnceBlocksEnd と同じ試し方）
    if (mandatoryAttackTargets(atAttack, pid, inst).some((t) => validateAttack(atAttack, pid, inst.instanceId, t.instanceId, undefined, undefined, true) === null)) return true
    if (!activeConstraints(atAttack, pid, inst).some((c) => c.type === "mustAttack") && !mustAttackThisTurn(atAttack, pid, inst)) return false
    // 「アタックできるとき」は、実際のアタック宣言が通るか（mustAttackOnceBlocksEnd と同じ）。条件を別に持つと片方だけ抜けて、
    // アタックもターン終了もできずに詰む（2026-11-03：自分のスピリットが少ないとアタックできない制限が抜けていた。fuzz seed=187）
    return validateAttack(atAttack, pid, inst.instanceId, undefined, undefined, undefined, true) === null
}

// ターン終了の妥当性。「必ずアタック」制約（mustAttack）を持ち現在アタック可能な自分のスピリットが1体でもいれば拒否する（メイン・アタックステップ両方）
export function validateEndTurn(state: GameState, pid: PlayerId): string | null {
    if (state.turnPlayer !== pid) return "自分のターンではありません"
    if (state.phase !== "main" && state.phase !== "attack") {
        return "ターンを終了できるステップではありません"
    }
    if (state.battle) return "バトルの解決中です"
    // BS15-X04 の追加メインステップ・第2メインステップ・入れ替わりターンのメインステップの後にアタックステップは無いため、mustAttack はターン終了を妨げない
    if (state.phase === "main" && nextStep(state) !== "attack") return null
    if (state.extraMainStep) return null
    if (state.secondMainStep) return null

    // 先攻1ターン目はアタック自体が禁止のため、mustAttack はターン終了を妨げない
    if (state.turn === 1) return null
    // アタックステップを行えないターン（ルナティックシール）も同じ。妨げると、アタックもターン終了もできず対戦が止まる
    if (attackStepUnavailable(state, pid)) return null

    for (const inst of battlers(state.players[pid])) {
        if (mustAttackNow(state, pid, inst)) return `${getCard(inst.cardId).name}は必ずアタックしなければなりません`
    }
    // メインからの終了でもアタックステップは来るので、phase だけ attack にした写しで宣言可否を見る
    const atAttack = { ...state, phase: "attack" as const }
    if (mustAttackOnceBlocksEnd(state, pid, (i, t) => validateAttack(atAttack, pid, i.instanceId, t) === null)) return "このターンは、可能ならば1回以上アタックしなければなりません"
    return null
}

// 強制ブロック（kind:"mustBlockGrant"）：アタッカーの持ち主のフィールドに、レベル有効・phase/turn一致・familyFilter一致
// （省略時は全アタッカー）の発生源があるか判定する。firstAttackOnly 指定時はそのターン最初のアタックのみ。
// マッチした発生源の blockerMaxBp を呼び出し側へ返す（未指定なら制限なし＝undefined）
function hasMustBlockAgainst(
    state: GameState,
    attackerPid: PlayerId,
    attacker: CardInstance,
): { blockerMaxBp?: number; source: CardInstance; includeUltimate?: true; shinGekitotsu?: true } | null {
    const timed = timedContentsOn(state, attacker).filter((c): c is Extract<TimedContent, { type: "opponentMustBlock" }> => c.type === "opponentMustBlock")
    if (timed.length > 0) return { source: attacker, ...(timed.some((c) => c.includeUltimate === true) ? { includeUltimate: true as const } : {}), ...(timed.some((c) => c.shinGekitotsu === true) ? { shinGekitotsu: true as const } : {}) }
    // effectSources() でこのターンだけの仮想発生源（マジックが貸した継続効果）も含めて走査する。
    // 真・激突の付与が後ろにある場合も拾うため、真・激突でない最初の一致は控えて走査を続ける
    let first: { blockerMaxBp?: number; source: CardInstance; includeUltimate?: true; shinGekitotsu?: true } | null = null
    for (const inst of effectSources(state, attackerPid)) {
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "mustBlockGrant") continue
            if (!mustBlockGrantMatches(state, attackerPid, inst, effect, attacker, state.attacksThisTurn)) continue
            noteCoverage(effect, "mustBlockGrant")
            const hit = {
                ...(effect.blockerMaxBp !== undefined ? { blockerMaxBp: effect.blockerMaxBp } : {}),
                source: inst,
                ...(effect.includeUltimate === true ? { includeUltimate: true as const } : {}),
                ...(effect.shinGekitotsu === true ? { shinGekitotsu: true as const } : {}),
            }
            if (hit.shinGekitotsu === true) return hit
            first ??= hit
        }
    }
    return first
}

// 「可能ならば必ずブロックする」の判定用：実際にブロック宣言が通るスピリットが1体でもいるか。
// hasBlocker（回復状態か見るだけ）と違い validateBlock を実際に通すので、cantBlock や unblockableBy で
// ブロックできない場合に強制ブロックで詰まない。maxBp 指定時は実効BPがこれ以下の個体だけを候補にする
function hasLegalBlocker(
    state: GameState,
    pid: PlayerId,
    maxBp?: number,
    // ブロックを強制している効果の発生源。渡すと、**その効果を受けない個体は数えない**。
    // 【激突】も強制ブロックも「相手のスピリットを対象とした効果」なので、装甲などで防げる
    // （バトスピ Wiki「激突」：赤に対する装甲を持つスピリットしかいなければ強制を無視できる。
    //  2026-08-16 ユーザー指摘で判明。それまでブロック可否しか見ておらず耐性を素通りしていた）
    forcedBy?: { pid: PlayerId; inst: CardInstance; includeUltimate?: true },
    targetAttackerId?: string,
): boolean {
    return battlers(state.players[pid]).some((s) => {
        // 義務は既定でスピリットにだけ掛かる（ULTIMATE_PLAN B4。2026-11-29 ユーザー確認）。includeUltimate の効果だけ両方を見る
        if (forcedBy && !forcedBy.includeUltimate && instKind(s) === "ultimate") return false
        if (maxBp !== undefined && effectiveBp(state, pid, s) > maxBp) return false
        if (validateBlock(state, pid, s.instanceId, undefined, undefined, true, targetAttackerId) !== null) return false
        // コストの支払いは任意なので、支払いが要るブロックは強制できない
        if (state.battle) {
            const { attackerPid } = battleSides(state)
            const atk = findCombatant(state.players[attackerPid], targetAttackerId ?? state.battle.attackerInstanceId)
            if (blockPayCost(state, attackerPid, atk) > 0 || blockReserveToTrashCount(state, attackerPid, atk) > 0 || blockFieldCoreTollCount(state, atk) > 0 || blockExhaustSpiritRequired(state, attackerPid, atk) || blockHeavyExhaustRequired(state, atk) || blockSpiritCoreRequired(state, attackerPid, atk) || blockSpiritCoreMoveRequired(state, atk)) return false
        }
        if (forcedBy && blockForceResisted(state, pid, s, forcedBy)) return false
        return true
    })
}

// 範囲効果（「相手のスピリットすべては」）として判定する
function blockForceResisted(
    state: GameState,
    pid: PlayerId,
    blocker: CardInstance,
    forcedBy: { pid: PlayerId; inst: CardInstance },
): boolean {
    const sourceCard = getCard(forcedBy.inst.cardId)
    return (
        boardResistanceAgainst(state, pid, blocker, {
            op: "other",
            scope: "area",
            actorPid: forcedBy.pid,
            sourceType: sourceCard.type,
            sourceColors: instColors(forcedBy.inst),
        }) !== null
    )
}

// 「可能ならば必ずブロックする」義務が今かかっているか。ブロックできるスピリットがいるときだけ掛かる（アルティメットは義務を負わない）。
// 【激突】持ちのアタック時の判定は kind:"keyword" 宣言の levels を尊重する（Lv2書きはLv1アタックでは強制しない。一時付与・継続付与も spiritHasKeyword で拾う）。
// hasBlocker だと cantBlock 等でブロックできない個体を数えて防御側が詰むので hasLegalBlocker で見る（part65 §C）
function blockDuty(state: GameState, pid: PlayerId): { kind: "clash" | "effect"; includeUltimate?: true } | null {
    if (!state.battle) return null
    const { attackerPid } = battleSides(state)
    for (const atkId of attackingIds(state)) {
        const attacker = findCombatant(state.players[attackerPid], atkId)
        if (!attacker) continue
        if (
            spiritHasKeyword(state, attackerPid, attacker, "clash") &&
            hasLegalBlocker(state, pid, undefined, { pid: attackerPid, inst: attacker }, atkId)
        ) {
            noteHeldKeyword(state, attackerPid, attacker, "clash")
            return { kind: "clash" }
        }
        const mustBlock = hasMustBlockAgainst(state, attackerPid, attacker)
        if (mustBlock && hasLegalBlocker(state, pid, mustBlock.blockerMaxBp, { pid: attackerPid, inst: mustBlock.source, ...(mustBlock.includeUltimate ? { includeUltimate: true } : {}) }, atkId)) {
            return { kind: "effect", ...(mustBlock.includeUltimate ? { includeUltimate: true } : {}) }
        }
    }
    return null
}

// 【連刃】が現在の時点で有効か。levels 指定時は発生源の現在Lvと照らす（Q18673：支払いでLv低下したら一時無効、フラッシュで復帰したら再有効）
export function renjinActive(state: GameState): boolean {
    const renjin = state.battle?.renjin
    if (!renjin) return false
    if (renjin.levels === undefined) return true
    const { attackerPid } = battleSides(state)
    const attacker = findCombatant(state.players[attackerPid], renjin.sourceInstanceId)
    return attacker !== undefined && renjin.levels.includes(currentLevel(attacker).level)
}

// 【連刃】（BS31-X01）の義務の材料。legal＝いまブロック宣言が通る防御側の個体（宣言済みは除く）、
// affected＝そのうち【連刃】の効果を受ける個体（装甲などで受けない個体は除く。Q940〜Q942）。
// ブロックに追加コストが要る間は支払いが任意なので、誰も義務を受けない（hasLegalBlocker と同じ扱い）
export function renjinObligation(state: GameState, pid: PlayerId): { legal: CardInstance[]; affected: CardInstance[] } | null {
    const renjin = state.battle?.renjin
    if (!renjin || !state.battle || state.battle.blockerInstanceId !== null || !renjinActive(state)) return null
    const { attackerPid } = battleSides(state)
    const legal = battlers(state.players[pid]).filter((s) => validateBlock(state, pid, s.instanceId, undefined, undefined, true) === null)
    const attacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
    const tollFree =
        blockPayCost(state, attackerPid, attacker) === 0 &&
        blockReserveToTrashCount(state, attackerPid, attacker) === 0 &&
        blockFieldCoreTollCount(state, attacker) === 0 &&
        !blockExhaustSpiritRequired(state, attackerPid, attacker) &&
        !blockHeavyExhaustRequired(state, attacker) &&
        !blockSpiritCoreRequired(state, attackerPid, attacker) &&
        !blockSpiritCoreMoveRequired(state, attacker)
    const affected = !tollFree
        ? []
        : legal.filter(
              (s) =>
                  boardResistanceAgainst(state, pid, s, {
                      op: "other",
                      scope: "area",
                      actorPid: attackerPid,
                      sourceType: "spirit",
                      sourceColors: renjin.sourceColors,
                  }) === null,
          )
    if (affected.length > 0 && attacker) noteHeldKeyword(state, attackerPid, attacker, "renjin")
    return { legal, affected }
}

// BS31-004-1 で指定され、いまブロックできる個体（宣言済みの個体は除く）。
// 判定本体は shared/block.ts の designatedBlockerIds に集約し、ここでは ID から個体を引く
export function designatedBlockers(state: GameState, pid: PlayerId): CardInstance[] {
    return designatedBlockerIds(state, pid, battleSides(state).attackerPid)
        .map((id) => findBattler(state.players[pid], id))
        .filter((s): s is CardInstance => s !== undefined)
}

// BS31-004-1 で指定できる候補：相手のスピリット/アルティメットで、Lv1以上、
// 発生源（004）の効果を受けないもの（色の合う装甲・効果耐性は候補から外す）。
// 疲労状態は理由にしない。cantBlock・「ブロックされない」等は canBlock の既存判定どおり外れる
export function blockerDesignateCandidates(
    state: GameState,
    attackerPid: PlayerId,
    defenderPid: PlayerId,
    source: CardInstance,
    excludeIds: string[] = [],
): CardInstance[] {
    if (!state.battle) return []
    const attacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
    return battlers(state.players[defenderPid]).filter(
        (s) =>
            !excludeIds.includes(s.instanceId) &&
            currentLevel(s).level >= 1 &&
            !instCostCantAct(state, s) &&
            !instSingleCoreCantAct(state, defenderPid, s) &&
            canBlock(state, defenderPid, s, attackerPid, attacker, { ignoreRested: true }) === null &&
            boardResistanceAgainst(state, defenderPid, s, {
                op: "other",
                scope: "targeted",
                actorPid: attackerPid,
                sourceType: "spirit",
                sourceInstanceId: source.instanceId,
                sourceColors: instColors(source),
            }) === null,
    )
}

// BS31-004-1 の指定を出せるか（ブロック宣言に入る直前に GameEngine が見る）。
// 真・激突（shinGekitotsu の印のある記録／付与）か連刃が立っている自分のスピリットのアタックで、
// 有効な blockerDesignateGrant があり、候補が1体以上いるときだけ。
// ブロックに追加コストが掛かるアタックでは出さない（支払いが任意なので強制できない。forcedBlockers と同じ扱い）。
// 指定アタック・強制ブロックが決まっているバトルでも出さない（ブロックが固定済み）
export function blockerDesignateOffer(
    state: GameState,
): { attackerPid: PlayerId; defenderPid: PlayerId; count: number; candidates: CardInstance[]; source: CardInstance } | null {
    const battle = state.battle
    if (!battle || battle.blockerInstanceId !== null || battle.forcedBlockerInstanceId || battle.directedTargetInstanceId) return null
    if ((battle.designatedBlockerIds ?? []).length > 0) return null
    const { attackerPid, defenderPid } = battleSides(state)
    const attacker = findBattler(state.players[attackerPid], battle.attackerInstanceId)
    if (!attacker || instKind(attacker) !== "spirit") return null
    const renjin = renjinActive(state)
    if (!renjin && hasMustBlockAgainst(state, attackerPid, attacker)?.shinGekitotsu !== true) return null
    // 強制ブロック（mustBlock の指定個体）・複数体ブロック（blockRequiresCount）と重なると
    // 宣言の縛りが両立せず詰むため、そのアタックでは指定を出さない（簡略化）
    if (forcedBlockers(state, defenderPid).length > 0 || blockRequiredCount(state, attackerPid, attacker) > 1) return null
    if (
        blockPayCost(state, attackerPid, attacker) > 0 ||
        blockReserveToTrashCount(state, attackerPid, attacker) > 0 ||
        blockFieldCoreTollCount(state, attacker) > 0 ||
        blockExhaustSpiritRequired(state, attackerPid, attacker) ||
        blockHeavyExhaustRequired(state, attacker) ||
        blockSpiritCoreRequired(state, attackerPid, attacker) ||
        blockSpiritCoreMoveRequired(state, attacker) ||
        blockDestroyTolls(state, attacker).length > 0
    ) {
        return null
    }
    for (const inst of effectSources(state, attackerPid)) {
        const level = currentLevel(inst).level
        for (const effect of getCard(inst.cardId).effects) {
            if (effect.kind !== "blockerDesignateGrant") continue
            if (!entryActive(state, attackerPid, inst, effect, level)) continue
            const candidates = blockerDesignateCandidates(state, attackerPid, defenderPid, inst)
            if (candidates.length === 0) return null
            noteCoverage(effect, "blockerDesignateGrant")
            return { attackerPid, defenderPid, count: renjin ? 2 : 1, candidates, source: inst }
        }
    }
    return null
}

export function validateTakeLife(state: GameState, pid: PlayerId): string | null {
    if (!state.battle) return "バトルが発生していません"
    if (pid !== battleSides(state).defenderPid) return "防御側ではありません"
    // ブロック宣言済みならライフでは受けられない
    if (state.battle.blockerInstanceId) return "すでにブロックしています"
    // 複数体ブロック（blockRequiresCount）で1体目まで宣言した後は、宣言を撤回してライフで受けることはできない。
    // 宣言の分割はエンジン側の都合であって、ルール上のブロック宣言は1回きりの決定だから
    if ((state.battle.pendingBlockerIds ?? []).length > 0) {
        return "ブロック宣言の途中です。残りのブロッカーを選んでください"
    }
    // ライフで受ける宣言もフラッシュタイミングの外でのみ可
    if (state.isFlashTiming) {
        return "フラッシュタイミング中はライフで受けられません"
    }
    // BS31-004-1 の指定：ブロックできる指定個体がいる間はライフで受けられない
    if (designatedBlockers(state, pid).length > 0) return "相手の効果により、指定されたスピリット/アルティメットでブロックしなければなりません"
    // 【連刃】：義務を受ける個体が1体でもいればライフでは受けられない（Q939〜Q942）
    if ((renjinObligation(state, pid)?.affected.length ?? 0) > 0) return "【連刃】によりブロックしなければなりません"
    const duty = blockDuty(state, pid)
    if (duty?.kind === "clash") return "【激突】によりブロックしなければなりません"
    if (forcedBlockers(state, pid).length > 0) return "相手の効果により、指定されたスピリットでブロックしなければなりません"
    // 常在の mustBlock（BSC26-041）：ブロックできる間はライフで受けられない（ほかの回復スピリットでブロックは可。Q12003）
    if (mustBlockDuty(state, pid).anyBlockIds.length > 0) return "可能なら必ずブロックしなければなりません"
    if (duty?.kind === "effect") return "相手の効果により、可能ならば必ずブロックしなければなりません"
    return null
}
