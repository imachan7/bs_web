// 新しい使い方を足すときは handUsageOptions に kind を1つ足すだけでよい
import type { CardData, GameAction, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { deckCountOf } from "../board"
import { card } from "../cardDb"
import {
    canCastMagicBySoulCoreOnly,
    canPayNexusCostByMill,
    canPayNexusCostByReserveOneCore,
    canPaySummonCostByHandDiscard,
    cantSummonByCostDenial,
    currentSummonCost,
    effectiveCost,
    handAbilityEffectiveCost,
    hasMagicBanAll,
    hasMagicRestriction,
    magicSurcharge,
    optionalSummonCosts,
    ownFieldSymbolColors,
    selfMillDeckSpec,
    summonSoulCoreDiscount,
    summonSurcharge,
} from "../cost"
import { handBurstEffectDenial } from "../handBurstEffect"
import { trashMagicConditionDenial } from "./trashMagic"
import { FROM_HAND, handCardUseTax, handCardUseTaxDenial, tegamotoUseFrom, type HandCardTaxUsage, type UseFrom } from "./handCardTax"
import { oncePerTurnByNameDenial } from "./magicUse"
import { summonModesFor, type SummonMode, type SummonModeDef } from "./summonModes"
import { activeMainStepSelfSummon } from "./mainStepSelfSummon"
import { handSwapCheck } from "./handSwap"
import { presentHandAbilityDenial } from "./presentHandAbility"
import { KEYWORD_REGISTRY } from "../keywords"
import { isChangeEntry } from "./targetFilter"
import { hasOwnAllNormalCorePay, kourinCheck } from "./kourin"
import { tegamotoGrantedAllows } from "./tegamotoUseGrant"
import { oppReservePayAllowance } from "./oppReservePay"
import { changeOppReservePayAllowance } from "./handAbilityCost"
import { minCostWithSummonPrelude, summonPreludeSpecs, type SummonOrigin } from "./summonPrelude"
import {
    checkHandFlashTimingError,
    checkMainTimingError,
    handAbilityTimingError,
    magicTimingChoosable,
    magicUseTiming,
} from "../magicTiming"
import {
    accelNeedsCostDenial,
    accelOf,
    battlers,
    canAltSummonFromHand,
    canDiscardHand,
    cardHasAccel,
    flashHandSummonKind,
    flashSummonPayableInstanceIds,
    handAccelUseDenial,
    handCardBanned,
    tegamotoCardsBanned,
    handSizeOf,
    isMagicCard,
    magicColorBanned,
    magicEffectsOf,
    magicMinPayCost,
    magicUseWindowDenial,
    minLevelCores,
    onlyUsableDenial,
    ownHandKeyword,
    sokuPayableInstanceIds,
    payAssistCandidates,
    timedFlashLocked,
    timedMagicLocked,
    trashCardEffectsDisabled,
    zoneSpiritEffectsDisabled,
} from "../rules"
import { braveCombineCandidates, canBattleSwapSummon } from "../summon"
import { normalTrashOf } from "./coreGate"
import { activeSummonTrashCoreToFieldGrant, flashSummonCostAs, flashSummonEntryIsFlashEffect, flashSummonFixedCost, flashSummonOwnCost, grandwalkerPayCoresAvailable, isFlashFreeSummon, reserveOrGrandwalkerEffect, trashCoreToFieldCapacity } from "./flashSummon"
import { setBurstDenial } from "./setBurst"
import { summonCostAllOptions } from "./summonCostAll"

export type HandUsageOption =
    | {
          kind: "summon"
          label: string
          denial: string | null
          usable: boolean
          usableField: boolean
          cost: number
          need: number
          minNeed: number
          // 召喚の方式（shared/rules/summonModes.ts。#1756）
          mode: SummonMode
          reserveOnly?: true
          action: Extract<GameAction, { type: "summon" }> | Extract<GameAction, { type: "setNexus" }>
      }
    | {
          kind: "magic"
          timing: "main" | "flash"
          label: string
          denial: string | null
          usable: boolean
          usableField: boolean
          cost: number
          need: number
          minNeed: number
          action: Extract<GameAction, { type: "castMagic" }>
      }
    | {
          kind: "handAbility"
          effectId: string
          label: string
          denial: string | null
          usable: boolean
          usableField: boolean
          cost?: number
          need: number
          minNeed: number
          action: Extract<GameAction, { type: "useHandAbility" }>
      }
    | {
          kind: "handBurstEffect"
          label: string
          denial: string | null
          usable: boolean
          usableField: boolean
          cost: number
          need: number
          minNeed: number
          action: Extract<GameAction, { type: "useHandBurstEffect" }>
      }
    | {
          kind: "handSwap"
          effectId: string
          label: string
          denial: string | null
          usable: boolean
          usableField: boolean
          cost: number
          need: number
          minNeed: number
          action: Extract<GameAction, { type: "handSwapWithField" }>
      }
    | {
          kind: "kourin"
          label: string
          denial: string | null
          usable: boolean
          usableField: boolean
          cost: number
          need: number
          minNeed: number
          candidateIds: string[]
          action: Extract<GameAction, { type: "kourin" }>
      }
    | {
          kind: "setBurst"
          label: string
          denial: string | null
          usable: boolean
          usableField: boolean
          cost: number
          need: number
          minNeed: number
          action: Extract<GameAction, { type: "setBurst" }>
      }

export interface HandUsageContext {
    fieldCores?: number
    pendingChoice?: boolean
}

export type HandUseDenialOp =
    | { kind: "summon"; mode: SummonMode; optionalCost?: number; payAllCost?: number }
    | { kind: "magic"; timing: "main" | "flash" }
    | { kind: "handAbility"; effectId: string }

// viewFor（server/src/logic/handUseDenials.ts）と handUsageOptions / trashAccelOptions が共用するキー
export function handUseDenialKey(zone: "hand" | "tegamoto" | "tegamotoFaceDown" | "trash", index: number, op: HandUseDenialOp): string {
    if (op.kind === "magic") return `${zone}:${index}:magic:${op.timing}`
    if (op.kind === "handAbility") return `${zone}:${index}:handAbility:${op.effectId}`
    const modePart =
        op.mode.kind === "flashSummon"
            ? `flashSummon:${op.mode.effectId}${op.mode.grandwalkerPaySourceId !== undefined ? `:gw:${op.mode.grandwalkerPaySourceId}` : ""}${op.mode.trashCoreToFieldPay === true ? ":trashField" : ""}${op.mode.returnSpiritInstanceId !== undefined ? `:ret:${op.mode.returnSpiritInstanceId}` : ""}${op.mode.exhaustNexusInstanceId !== undefined ? `:exNx:${op.mode.exhaustNexusInstanceId}` : ""}`
            : op.mode.kind === "mainStepSelfSummon"
              ? `mainStepSelfSummon:${op.mode.effectId}`
              : op.mode.kind
    return `${zone}:${index}:summon:${modePart}${op.optionalCost !== undefined ? `:opt:${op.optionalCost}` : ""}${op.payAllCost !== undefined ? `:all:${op.payAllCost}` : ""}`
}

// 「コストNとして召喚できる」を一緒に選べる召喚の方式。コストを払う方式だけで、通常の召喚はこの外で扱う
// （BSC29-021。Q26205：《神速封印》も含む。【ソウル神速】【烈神速】は召喚コストを払わない方式なので、選んでも変わらない）。
// 方式そのものがコストを決めているとき（【雷神速】のコスト4）は重ねない
export function modeTakesOptionalCost(board: Board, pid: PlayerId, cardData: CardData, mode: SummonMode): boolean {
    return mode.kind === "soku" || (mode.kind === "flashSummon" && flashSummonCostAs(board, pid, cardData) === undefined && flashSummonFixedCost(board, pid, cardData.cardId) === undefined && flashSummonOwnCost(board, pid, cardData.cardId, "hand", mode.effectId) === undefined && !isFlashFreeSummon(board, pid, cardData.cardId))
}

// どの使い方もできないカードを押したときに出す理由（最初の1つ）。コア不足は画面の別の表示が受け持つ
export function handUseDenialReason(board: Board, zone: "hand" | "tegamoto" | "tegamotoFaceDown", index: number): string | null {
    const prefix = `${zone}:${index}:`
    return Object.entries(board.handUseDenials ?? {}).find(([key]) => key.startsWith(prefix))?.[1] ?? null
}

function defaultFieldCores(board: Board, pid: PlayerId, cardData: CardData, zone: "hand" | "tegamoto" | "tegamotoFaceDown"): number {
    const player = board.players[pid]
    if (zone === "tegamotoFaceDown") {
        return [...battlers(player), ...player.field.nexuses].reduce((sum, i) => sum + i.cores, 0)
    }
    const flashKind = flashHandSummonKind(board, pid, cardData.cardId, zone)
    if (flashKind === "soulSoku" && summonSurcharge(board, pid, cardData, false, [], undefined) === 0) {
        const aliasIds = sokuPayableInstanceIds(board, pid, "shinsokuName")
        if (aliasIds.size === 0) return 0
        return [...battlers(player), ...player.field.nexuses]
            .filter((i) => aliasIds.has(i.instanceId))
            .reduce((sum, i) => sum + i.cores, 0)
    }
    const allowed = flashSummonPayableInstanceIds(board, pid, cardData.cardId, zone)
    const field = [...battlers(player), ...player.field.nexuses]
        .filter((i) => allowed === null || allowed.has(i.instanceId))
        .reduce((sum, i) => sum + i.cores, 0)
    // 【音速】（#2525）：創界神ネクサスのコアは召喚コスト（余分コストを除く）まで支払いに数える（Q1026・Q1028）
    const onsoku = reserveOrGrandwalkerEffect(board, pid, cardData.cardId, zone)
    if (onsoku === undefined) return field
    const summonCostPart = Math.max(0, effectiveCost(board, pid, cardData, false, [], false, true, false, zone === "tegamoto" ? "tegamoto" : undefined) - summonSurcharge(board, pid, cardData, false, [], undefined))
    return field + Math.min(grandwalkerPayCoresAvailable(board, pid, onsoku.grandwalkerPay.pick), summonCostPart)
}

interface HandOnlySummonExtras {
    swapReady: boolean
    altReady: boolean
}

const NO_HAND_SUMMON_EXTRAS: HandOnlySummonExtras = {
    swapReady: false,
    altReady: false,
}

// 召喚・配置の1項目を組み立てる（handUsageOptions・tegamotoUsageOptions・tegamotoFaceDownUsageOptions で共有）
function buildSummonOption(
    board: Board,
    pid: PlayerId,
    index: number,
    m: CardData,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown",
    fieldCores: number,
    ctx: HandUsageContext | undefined,
    extras: HandOnlySummonExtras,
    optionalCost?: number,
    modeDef?: SummonModeDef,
    payAllCost?: number,
): Extract<HandUsageOption, { kind: "summon" }> {
    const player = board.players[pid]
    const cardId = m.cardId
    const isHand = zone === "hand"
    const isFaceDown = zone === "tegamotoFaceDown"
    const costOrigin = zone === "tegamoto" ? "tegamoto" : isFaceDown ? "tegamotoFaceDown" : undefined
    const myMainFree = checkMainTimingError(board, pid) === null
    const inFlash = !!board.battle && board.isFlashTiming && board.priorityPlayer === pid
    const reserve = player.reserve
    const soulInReserve = player.soulCore?.zone === "reserve"
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null

    const mode: SummonMode = modeDef?.mode ?? { kind: "normal" }
    // 「フラッシュ効果を使えない」（allFlash）で止まるかはエントリの flashEffect で決まる（BS53-X04 Q8430。サーバー判定と揃える）
    const notFlashEffect = mode.kind === "flashSummon" && !flashSummonEntryIsFlashEffect(cardId, mode.effectId)
    const flashLocked = timedFlashLocked(board, pid, isHand, undefined, notFlashEffect)
    const reserveOnlyLabel = modeDef !== undefined && modeDef.payment === "reserveOnly" && !board.isFlashTiming ? modeDef.label : undefined
    const isSoulSoku = mode.kind === "soulSoku"
    const isSoulCoreToTrash = mode.kind === "soulCoreToTrash"
    const isFlashGwPay = mode.kind === "flashSummon" && mode.grandwalkerPaySourceId !== undefined
    const isTrashCoreToField = mode.kind === "flashSummon" && mode.trashCoreToFieldPay === true
    const isNormalWithSoulCore = !isTrashCoreToField && modeDef?.payment === "normalWithSoulCore"
    const soulSokuSurcharge = isSoulSoku || isSoulCoreToTrash ? summonSurcharge(board, pid, m, false, [], undefined) : 0
    const shinsokuAliasIds = isSoulSoku ? sokuPayableInstanceIds(board, pid, "shinsokuName") : null
    const soulOnAlias = isSoulSoku && player.soulCore?.zone === "instance" && shinsokuAliasIds!.has(player.soulCore.instanceId)
    const soulSokuAliasCores = isSoulSoku
        ? [...battlers(player), ...player.field.nexuses]
              .filter((i) => shinsokuAliasIds!.has(i.instanceId))
              .reduce((sum, i) => sum + i.cores, 0)
        : 0
    const soulSokuReady = isSoulSoku && (soulInReserve || soulOnAlias)
    const soulCoreToTrashReady = isSoulCoreToTrash && (soulInReserve || player.soulCore?.zone === "instance")
    const mainSelfEntry = mode.kind === "mainStepSelfSummon" ? activeMainStepSelfSummon(board, pid, cardId, "hand") : null
    const flashSummonable = mode.kind !== "normal" && mode.kind !== "soulCoreToTrash" && mode.kind !== "mainStepSelfSummon"

    const viaShinsoku = mode.kind === "soku"
    const excludeSymbolIds = mode.kind === "flashSummon" && mode.returnSpiritInstanceId !== undefined ? new Set([mode.returnSpiritInstanceId]) : undefined
    const flashSummonEffectId = mode.kind === "flashSummon" ? mode.effectId : undefined
    const cost = payAllCost ?? (mainSelfEntry !== null ? mainSelfEntry.fixedCost : isSoulSoku || isSoulCoreToTrash ? 1 + soulSokuSurcharge : isFlashGwPay ? summonSurcharge(board, pid, m, false, [], undefined) : effectiveCost(board, pid, m, false, [], false, true, false, costOrigin, optionalCost, false, false, 0, undefined, undefined, 0, viaShinsoku, excludeSymbolIds, flashSummonEffectId))
    // 合体先候補があるブレイヴはダイレクトブレイヴ（維持コア0）で出せるため、入口判定の必要数に
    // 単体召喚の維持コアを含めない（placedCoresForSummon の braveTarget と同じ実態。#2529）。
    // 単体召喚を選んだ場合は支払い画面が維持コア込みで数え直す
    const minLvCores = m.type === "brave" && braveCombineCandidates(board, pid, cardId, { fromHand: zone !== "tegamoto" }).length > 0 ? 0 : minLevelCores(m)
    const need = cost + minLvCores
    const millSpec = !isFaceDown && payAllCost === undefined && reserveOnlyLabel === undefined && !isSoulCoreToTrash && !isFlashGwPay && (m.type === "spirit" || m.type === "brave" || m.type === "ultimate") ? selfMillDeckSpec(board, pid, m, false, zone) : null
    const maxMill = millSpec ? Math.min(millSpec.maxCount, deckCountOf(player)) : 0
    const summonOrigin: SummonOrigin = { zone, index }
    const hasPrelude = payAllCost === undefined && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && (m.type === "spirit" || m.type === "brave" || m.type === "ultimate") && summonPreludeSpecs(board, pid, cardId, summonOrigin).length > 0
    const minCostWithMill = hasPrelude
        ? minCostWithSummonPrelude(board, pid, cardId, { fromHand: true, summonOrigin, ...(costOrigin !== undefined ? { origin: costOrigin } : {}), ...(optionalCost !== undefined ? { costOverride: optionalCost } : {}), ...(maxMill > 0 ? { millDeckCount: maxMill } : {}), ...(viaShinsoku ? { viaShinsoku: true } : {}), ...(excludeSymbolIds !== undefined ? { excludeSymbolIds } : {}), ...(flashSummonEffectId !== undefined ? { flashSummonEffectId } : {}) })
        : maxMill > 0
          ? effectiveCost(board, pid, m, false, [], false, true, false, costOrigin, optionalCost, false, false, maxMill, undefined, undefined, 0, viaShinsoku, excludeSymbolIds, flashSummonEffectId)
          : cost
    const soulReserveDiscount = !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && soulInReserve ? summonSoulCoreDiscount(board, pid, m, minCostWithMill, true) : 0
    const soulAnyDiscount =
        !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && (soulInReserve || player.soulCore?.zone === "instance")
            ? summonSoulCoreDiscount(board, pid, m, minCostWithMill, true)
            : 0
    const minNeedWithMill = minCostWithMill + minLvCores

    const mainFlashLocked = myMainFree && mode.kind === "flashSummon" && !notFlashEffect && flashLocked
    const timingDenial =
        (myMainFree && !mainFlashLocked) || (inFlash && !flashLocked && (flashSummonable || extras.swapReady))
            ? null
            : mainFlashLocked
              ? "今はフラッシュ効果を使えません"
              : (checkMainTimingError(board, pid) ?? "召喚できるタイミングではありません")
    const serverDenial = board.handUseDenials?.[handUseDenialKey(zone, index, { kind: "summon", mode, ...(optionalCost !== undefined ? { optionalCost } : {}), ...(payAllCost !== undefined ? { payAllCost } : {}) })] ?? null
    const zoneBanDenial = isFaceDown ? tegamotoCardsBanned(board, pid, undefined, true) : zone === "tegamoto" ? tegamotoCardsBanned(board, pid, cardId) : null
    const denial =
        pendingDenial ??
        zoneBanDenial ??
        onlyUsableDenial(board, pid, cardId) ??
        cantSummonByCostDenial(board, pid, m, "hand", optionalCost !== undefined ? currentSummonCost(board, pid, m, "hand", optionalCost) : undefined) ??
        timingDenial ??
        serverDenial

    const oppPayMax = payAllCost === undefined && reserveOnlyLabel === undefined && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay ? Math.min(minCostWithMill, oppReservePayAllowance(board, pid, m)) : 0
    const handDiscardMax =
        payAllCost === undefined && reserveOnlyLabel === undefined && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && m.type === "spirit" && canPaySummonCostByHandDiscard(board, pid)
            ? Math.min(minCostWithMill, Math.max(0, handSizeOf(player) - (isHand ? 1 : 0)))
            : 0
    const nexusMillMax =
        reserveOnlyLabel === undefined && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && m.type === "nexus" && canPayNexusCostByMill(board, pid) && deckCountOf(player) >= minCostWithMill
            ? minCostWithMill
            : 0
    const nexusReserveOneCoreMax =
        reserveOnlyLabel === undefined && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay && m.type === "nexus" && canPayNexusCostByReserveOneCore(board, pid) && reserve >= 1
            ? Math.max(0, minCostWithMill - 1)
            : 0
    const assistMax =
        payAllCost === undefined && reserveOnlyLabel === undefined && !isSoulSoku && !isSoulCoreToTrash && !isFlashGwPay
            ? Math.min(minCostWithMill, payAssistCandidates(board, pid, { cardId, flash: mode.kind === "soku" }).reduce((s, c) => s + c.discount, 0))
            : 0
    const altCostReduction = Math.min(minCostWithMill, oppPayMax + handDiscardMax + Math.max(nexusMillMax, nexusReserveOneCoreMax) + assistMax)
    // F5253-29（BS53-029）：トラッシュの[ソウルコア]以外のコアをスピリット/創界神ネクサスに置いて召喚コスト全額を支払う方式
    const trashGrant = isTrashCoreToField ? activeSummonTrashCoreToFieldGrant(board, pid, cardId) : undefined
    const trashSurcharge = isTrashCoreToField ? summonSurcharge(board, pid, m, false, [], undefined) : 0
    const trashSummonCostPart = isTrashCoreToField ? Math.max(0, minCostWithMill - trashSurcharge) : 0
    const trashPayReady =
        isTrashCoreToField &&
        trashGrant !== undefined &&
        (trashSummonCostPart <= 0 ||
            (normalTrashOf(player) >= trashSummonCostPart && trashCoreToFieldCapacity(board, pid, trashGrant.to) >= trashSummonCostPart))
    // 【絶対音速】（F5253-22・Q8263）：召喚コストの支払いに[ソウルコア]を含めることが必須（リザーブか自分のフィールドから。コスト0では含められない）
    const soulOnField = player.soulCore?.zone === "instance"
    const normalSoulCostOk = minCostWithMill >= 1
    // リザーブ固定（#1756）は通常コアだけで足りるときだけ使える（[ソウルコア]は通常召喚側で選ぶ）
    const usable =
        denial === null &&
        (reserveOnlyLabel !== undefined
            ? reserve - (soulInReserve ? 1 : 0) >= need
            : mode.kind === "resshinsoku" ||
              extras.altReady ||
              (isTrashCoreToField
                  ? trashPayReady && reserve >= trashSurcharge + minLvCores
                  : isSoulSoku || isSoulCoreToTrash
                    ? soulInReserve && reserve - 1 >= soulSokuSurcharge + minLvCores
                    : isNormalWithSoulCore
                      ? soulInReserve && normalSoulCostOk && reserve >= minNeedWithMill - soulReserveDiscount - altCostReduction
                      : reserve >= minNeedWithMill - soulReserveDiscount - altCostReduction))
    // 【音速】（#2525）：召喚コスト分はリザーブ＋創界神ネクサスのコアで賄えなければならない（フィールドのコアでは払えない Q1026）
    const onsokuEntry = modeDef?.payment === "reserveOrGrandwalker" ? reserveOrGrandwalkerEffect(board, pid, cardId, zone) : undefined
    const onsokuPayable =
        onsokuEntry === undefined ||
        reserve + grandwalkerPayCoresAvailable(board, pid, onsokuEntry.grandwalkerPay.pick) >=
            Math.max(0, minCostWithMill - summonSurcharge(board, pid, m, false, [], undefined) - altCostReduction - soulAnyDiscount)
    const usableField =
        reserveOnlyLabel === undefined &&
        denial === null &&
        !usable &&
        onsokuPayable &&
        (isTrashCoreToField
            ? trashPayReady && reserve + fieldCores >= trashSurcharge + minLvCores
            : isSoulSoku
              ? soulSokuReady &&
                reserve + soulSokuAliasCores - 1 >= minLvCores &&
                reserve + fieldCores - 1 >= soulSokuSurcharge + minLvCores
              : isSoulCoreToTrash
                ? soulCoreToTrashReady && reserve + fieldCores - 1 >= soulSokuSurcharge + minLvCores
                : isNormalWithSoulCore
                  ? (soulInReserve || soulOnField) && normalSoulCostOk && reserve + fieldCores >= minNeedWithMill - soulAnyDiscount - altCostReduction
                  : reserve + fieldCores >= minNeedWithMill - soulAnyDiscount - altCostReduction)

    return {
        kind: "summon",
        label: payAllCost !== undefined ? `${payAllCost}コストで召喚コストすべてを支払って召喚する` : optionalCost !== undefined ? (modeDef !== undefined ? `${modeDef.label}（コスト${optionalCost}）` : `コスト${optionalCost}として召喚する`) : m.type === "nexus" ? "配置する" : (modeDef?.label ?? "召喚する"),
        denial,
        usable,
        usableField,
        cost,
        need,
        minNeed: minNeedWithMill,
        mode,
        ...(reserveOnlyLabel !== undefined ? { reserveOnly: true as const } : {}),
        // ネクサスは配置アクションそのものを返す（一覧の action をそのまま送れる形。#2544）
        action: m.type === "nexus"
            ? {
                  type: "setNexus",
                  handIndex: index,
                  ...(zone === "tegamoto" ? { fromTegamoto: true as const } : isFaceDown ? { fromTegamotoFaceDown: true as const } : {}),
              }
            : {
                  type: "summon",
                  handIndex: index,
                  mode,
                  ...(reserveOnlyLabel !== undefined ? { paySources: [], placeSoulCoreFromReserve: false } : {}),
                  ...(isNormalWithSoulCore && soulInReserve ? { paySoulCoreFromReserve: true } : {}),
                  ...(isNormalWithSoulCore && player.soulCore?.zone === "instance" ? { paySources: [{ instanceId: player.soulCore.instanceId, count: 1, includeSoulCore: true }] } : {}),
                  ...(zone === "tegamoto" ? { fromTegamoto: true as const } : isFaceDown ? { fromTegamotoFaceDown: true as const } : {}),
                  ...(optionalCost !== undefined ? { useOptionalCost: optionalCost } : {}),
                  ...(payAllCost !== undefined ? { payAllCost } : {}),
              },
    }
}

// マジック使用の項目を組み立てる（handUsageOptions・tegamotoUsageOptions・tegamotoFaceDownUsageOptions・trashMagicOptions で共有）
function buildMagicOptions(
    board: Board,
    pid: PlayerId,
    index: number,
    m: CardData,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" | "trash",
    fieldCores: number,
    pendingDenial: string | null,
    handOnlyDenial: string | null,
): Extract<HandUsageOption, { kind: "magic" }>[] {
    const player = board.players[pid]
    const cardId = m.cardId
    const isHand = zone === "hand"
    const costOrigin = zone === "tegamoto" ? "tegamoto" : zone === "tegamotoFaceDown" ? "tegamotoFaceDown" : zone === "trash" ? "trash" : undefined
    const inFlash = !!board.battle && board.isFlashTiming && board.priorityPlayer === pid
    const reserve = player.reserve
    const soulInReserve = player.soulCore?.zone === "reserve"

    const magicEffs = magicEffectsOf(m, board, pid)
    const hasFlashMagic = m.flash || magicEffs.some((e) => e.timing === "flash")
    const hasMainMagic = magicEffs.some((e) => e.timing === "main")
    const magicCost = effectiveCost(board, pid, m, false, [], false, isHand, false, costOrigin, undefined, true)

    const colorLocked =
        hasMagicRestriction(board, pid, "colorLockOpponent", isHand) &&
        !m.colors.some((c) => ownFieldSymbolColors(board, pid).has(c))
    const commonDenial =
        pendingDenial ??
        onlyUsableDenial(board, pid, cardId) ??
        (colorLocked ? "効果により、この色のマジックは使用できません" : null) ??
        (timedMagicLocked(board, pid, isHand, cardId, zone) ? "効果により、このバトルの間マジックを使用できません" : null) ??
        (hasMagicBanAll(board, pid, "magic", isHand) ? "効果により、手札のマジックカードを使用できません" : null) ??
        (magicColorBanned(board, pid, m.colors, m.cost, isHand) ? "効果により、このマジックは使用できません" : null) ??
        handOnlyDenial

    const soulCoreOnlyReady =
        canCastMagicBySoulCoreOnly(board, pid, m) &&
        (player.soulCore?.zone === "reserve" || player.soulCore?.zone === "instance")
    const minPay = magicMinPayCost(m)
    const minPayDenial =
        minPay > 0 && magicCost < minPay && !(soulCoreOnlyReady && minPay <= 1)
            ? `このマジックは${minPay}コスト以上支払わなければ使用できません`
            : null
    const soulSurcharge = soulCoreOnlyReady ? magicSurcharge(board, pid, m) : 0
    const normalRes = reserve - (soulInReserve ? 1 : 0)

    const choosable = zone !== "trash" && !inFlash && magicTimingChoosable(m, board, pid)
    const specs: { timing: "main" | "flash"; label: string }[] =
        zone === "trash"
            ? [{ timing: "flash", label: "使う" }]
            : choosable
              ? [
                    { timing: "main", label: "メイン効果を使う" },
                    { timing: "flash", label: "フラッシュ効果を使う" },
                ]
              : [
                    {
                        timing: magicUseTiming(m, !!board.battle, undefined, board, pid) ?? (hasFlashMagic ? "flash" : "main"),
                        label: m.type !== "magic" ? (inFlash ? "フラッシュ効果を使う" : "マジックとして使う") : "使う",
                    },
                ]

    return specs.map((spec) => {
        const mainFlashLocked =
            !board.battle &&
            spec.timing === "flash" &&
            (hasMagicRestriction(board, pid, "noFlashAll", isHand) || hasMagicRestriction(board, pid, "noFlashOpponent", isHand))
                ? "このターン、マジックカードのフラッシュ効果を使用できません"
                : null
        const timingDenial = board.battle
            ? checkHandFlashTimingError(board, pid, isHand ? "magic" : undefined, isHand) ??
              (hasFlashMagic ? null : "このマジックはフラッシュタイミングで使用できません")
            : checkMainTimingError(board, pid) ??
              mainFlashLocked ??
              (hasMainMagic || hasFlashMagic || m.type === "magic" ? null : "このマジックはメインステップでは使用できません")
        const serverDenial = board.handUseDenials?.[handUseDenialKey(zone, index, { kind: "magic", timing: spec.timing })] ?? null
        const denial = commonDenial ?? minPayDenial ?? magicUseWindowDenial(board, pid, cardId, spec.timing) ?? timingDenial ?? serverDenial
        const usable =
            denial === null && (reserve >= magicCost || (soulCoreOnlyReady && normalRes >= soulSurcharge))
        const usableField = denial === null && !usable && reserve + fieldCores >= magicCost
        return {
            kind: "magic",
            timing: spec.timing,
            label: spec.label,
            denial,
            usable,
            usableField,
            cost: magicCost,
            need: magicCost,
            minNeed: magicCost,
            action: {
                type: "castMagic",
                handIndex: index,
                timing: spec.timing,
                ...(zone === "trash" ? { fromTrash: true as const } : zone === "tegamoto" ? { fromTegamoto: true as const } : zone === "tegamotoFaceDown" ? { fromTegamotoFaceDown: true as const } : {}),
            },
        }
    })
}

// 手札のカードで今できる使い方の一覧を返す（光り・押したときの選択・スマホの欄で共有）
export function handUsageOptions(
    board: Board,
    pid: PlayerId,
    handIndex: number,
    ctx?: HandUsageContext,
): HandUsageOption[] {
    const player = board.players[pid]
    const cardId = player.hand?.[handIndex]
    if (cardId === undefined) return []
    const m = card(cardId)
    const options: HandUsageOption[] = []

    const myMainFree = checkMainTimingError(board, pid) === null
    const inFlash = !!board.battle && board.isFlashTiming && board.priorityPlayer === pid
    const reserve = player.reserve
    const fieldCores = ctx?.fieldCores ?? defaultFieldCores(board, pid, m, "hand")
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null

    // 1. 召喚・配置。方式の一覧（summonModesFor）を回して、使える方式ごとに項目を1つ出す（#1756）
    if (m.type !== "magic") {
        const swapOpt = m.type === "spirit" && inFlash ? canBattleSwapSummon(board, pid, handIndex) : null
        const altReady = myMainFree && m.type === "spirit" && canAltSummonFromHand(board, pid, handIndex).ok
        const modeDefs = summonModesFor(board, pid, cardId, "hand")
        if (modeDefs.length === 0) {
            options.push(buildSummonOption(board, pid, handIndex, m, "hand", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS))
        }
        for (const modeDef of modeDefs) {
            options.push(
                buildSummonOption(
                    board, pid, handIndex, m, "hand", fieldCores, ctx,
                    modeDef.mode.kind === "normal" ? { swapReady: swapOpt !== null, altReady } : NO_HAND_SUMMON_EXTRAS,
                    undefined, modeDef,
                ),
            )
        }
        for (const optCost of optionalSummonCosts(board, pid, m)) {
            options.push(
                buildSummonOption(board, pid, handIndex, m, "hand", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS, optCost),
            )
            for (const modeDef of modeDefs) {
                if (!modeTakesOptionalCost(board, pid, m, modeDef.mode)) continue
                options.push(
                    buildSummonOption(board, pid, handIndex, m, "hand", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS, optCost, modeDef),
                )
            }
        }
        // F47-33：通常召喚で「payコストで召喚コストすべてを支払う」任意の支払い方
        for (const opt of summonCostAllOptions(board, pid, m)) {
            options.push(
                buildSummonOption(board, pid, handIndex, m, "hand", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS, undefined, undefined, opt.pay),
            )
        }
    }

    // 2. マジック（メイン効果／フラッシュ効果。magicAs のスピリット等も含む）
    if (isMagicCard(m, "hand", board, pid)) {
        options.push(
            ...buildMagicOptions(board, pid, handIndex, m, "hand", fieldCores, pendingDenial, handCardBanned(board, pid, cardId)),
        )
    }

    // 3. 手札から使う効果（kind:"handActivated"。印刷アクセル＋handAccelGrant 付与分＋ミーアバット等）
    const nonAccelAbilities = zoneSpiritEffectsDisabled(board, cardId)
        ? []
        : m.effects.filter((e) => e.kind === "handActivated" && !("discardSelfFromTegamoto" in e.cost) && (!("pay" in e.cost) || isChangeEntry(e)))
    const handAbilities = [...accelOf(board, pid, cardId, "hand"), ...nonAccelAbilities]
    for (const handAbility of handAbilities) {
        if (handAbility.kind !== "handActivated") continue
        const banDenial = handCardBanned(board, pid, cardId)
        const accelDenial = "pay" in handAbility.cost && !isChangeEntry(handAbility) ? handAccelUseDenial(board, pid, m, "hand") : null
        const phaseDenial =
            handAbility.phase !== undefined && board.phase !== handAbility.phase
                ? "このステップでは使用できません"
                : null
        const turnDenial =
            (handAbility.turn === "own" && board.turnPlayer !== pid) ||
            (handAbility.turn === "opponent" && board.turnPlayer === pid)
                ? "このターンでは使用できません"
                : null
        const onceDenial = handAbility.oncePerTurnByName ? oncePerTurnByNameDenial(board, pid, m.name, handAbility.timing) : null
        const timingDenial = handAbilityTimingError(board, pid, handAbility.timing, m.type, cardId)
        const discardDenial =
            "discardSelf" in handAbility.cost && !canDiscardHand(board, pid) ? "手札を破棄できません" : null
        const presentDenial =
            "present" in handAbility.cost ? presentHandAbilityDenial(board, pid, cardId, handAbility) : null
        const serverDenial =
            board.handUseDenials?.[handUseDenialKey("hand", handIndex, { kind: "handAbility", effectId: handAbility.id })] ?? null
        const denial =
            pendingDenial ??
            banDenial ??
            accelDenial ??
            phaseDenial ??
            turnDenial ??
            onceDenial ??
            timingDenial ??
            discardDenial ??
            presentDenial ??
            serverDenial
        const label = isChangeEntry(handAbility)
            ? "チェンジ"
            : "pay" in handAbility.cost
              ? "アクセルを使う"
              : "present" in handAbility.cost && handAbility.keyword !== undefined
                ? KEYWORD_REGISTRY[handAbility.keyword].label
                : "効果を使う"
        if ("pay" in handAbility.cost) {
            const isChange = isChangeEntry(handAbility)
            const abilityCost = handAbilityEffectiveCost(
                board,
                pid,
                handAbility.cost.pay,
                handAbility.cost.reduction,
                m,
                "hand",
                isChange ? "change" : "accel",
            )
            const costDenial = !isChange ? accelNeedsCostDenial(m, abilityCost) : null
            const finalDenial = denial ?? costDenial
            const oppPayMax = isChange ? Math.min(abilityCost, changeOppReservePayAllowance(board, pid, m)) : 0
            const usable = finalDenial === null && reserve + oppPayMax >= abilityCost
            const usableField = finalDenial === null && !usable && reserve + fieldCores + oppPayMax >= abilityCost
            options.push({
                kind: "handAbility",
                effectId: handAbility.id,
                label,
                denial: finalDenial,
                usable,
                usableField,
                cost: abilityCost,
                need: abilityCost,
                minNeed: abilityCost,
                action: { type: "useHandAbility", handIndex, effectId: handAbility.id },
            })
        } else {
            options.push({
                kind: "handAbility",
                effectId: handAbility.id,
                label,
                denial,
                usable: denial === null,
                usableField: false,
                need: 0,
                minNeed: 0,
                action: { type: "useHandAbility", handIndex, effectId: handAbility.id },
            })
        }
    }

    // 4. 手札のバースト効果を発揮する（kind:"handBurstEffectGrant"）
    if (handBurstEffectDenial(board, pid, cardId) === null) {
        const burstCost = effectiveCost(board, pid, m, false, [], false, true)
        const denial = pendingDenial
        const usable = denial === null && reserve >= burstCost
        const usableField = denial === null && !usable && reserve + fieldCores >= burstCost
        options.push({
            kind: "handBurstEffect",
            label: "バースト効果を使う",
            denial,
            usable,
            usableField,
            cost: burstCost,
            need: burstCost,
            minNeed: burstCost,
            action: { type: "useHandBurstEffect", handIndex },
        })
    }

    // 5. 手札と場のスピリットの非召喚入れ替え（kind:"handSwapWithField"。BS35-XX02）
    const handSwap = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : m.effects.find((e) => e.kind === "handSwapWithField")
    if (handSwap && handSwap.kind === "handSwapWithField") {
        const checked = handSwapCheck(board, pid, handIndex, handSwap.id)
        const denial = pendingDenial ?? (typeof checked === "string" ? checked : null)
        options.push({
            kind: "handSwap",
            effectId: handSwap.id,
            label: "入れ替える",
            denial,
            usable: denial === null,
            usableField: false,
            cost: 0,
            need: 0,
            minNeed: 0,
            action: { type: "handSwapWithField", handIndex, effectId: handSwap.id },
        })
    }

    // 6. 《煌臨》（kind:"kourin"）
    const kourinEff = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : m.effects.find((e) => e.kind === "kourin" && e.from.includes("hand"))
    if (kourinEff && kourinEff.kind === "kourin") {
        const checked = kourinCheck(board, pid, handIndex)
        const denial = pendingDenial ?? (typeof checked === "string" ? checked : null)
        const candidateIds = typeof checked === "string" ? [] : checked.candidates.map((c) => c.instanceId)
        options.push({
            kind: "kourin",
            label: kourinEff.kourinKind === "super" ? "超煌臨" : "煌臨",
            denial,
            usable: denial === null,
            usableField: false,
            cost: 0,
            need: 0,
            minNeed: 0,
            candidateIds,
            action: { type: "kourin", handIndex, targetInstanceId: candidateIds[0] ?? "" },
        })
        if (kourinEff.altPayLifeToVoid !== undefined && kourinEff.altPayLifeToVoid.from === "hand") {
            const checkedLife = kourinCheck(board, pid, handIndex, undefined, "hand", true)
            const denialLife = pendingDenial ?? (typeof checkedLife === "string" ? checkedLife : null)
            const candidateIdsLife = typeof checkedLife === "string" ? [] : checkedLife.candidates.map((c) => c.instanceId)
            options.push({
                kind: "kourin",
                label: "煌臨(ライフ)",
                denial: denialLife,
                usable: denialLife === null,
                usableField: false,
                cost: 0,
                need: 0,
                minNeed: 0,
                candidateIds: candidateIdsLife,
                action: { type: "kourin", handIndex, targetInstanceId: candidateIdsLife[0] ?? "", payLifeToVoid: true },
            })
        }
        if (hasOwnAllNormalCorePay(board, pid, cardId)) {
            const checkedCore = kourinCheck(board, pid, handIndex, undefined, "hand", undefined, true)
            const denialCore = pendingDenial ?? (typeof checkedCore === "string" ? checkedCore : null)
            const candidateIdsCore = typeof checkedCore === "string" ? [] : checkedCore.candidates.map((c) => c.instanceId)
            options.push({
                kind: "kourin",
                label: "煌臨(コア)",
                denial: denialCore,
                usable: denialCore === null,
                usableField: false,
                cost: 0,
                need: 0,
                minNeed: 0,
                candidateIds: candidateIdsCore,
                action: { type: "kourin", handIndex, targetInstanceId: candidateIdsCore[0] ?? "", payTargetCore: true },
            })
        }
    }

    applyHandCardUseTax(board, pid, cardId, options, fieldCores, FROM_HAND)
    return options
}

// 手元のカードで今できる使い方の一覧を返す（手元パネルの光り・クリック選択・サーバー受付で共有）。
// 手札専用の制約・使い方（handCardBanned・handActivated・handBurstEffect・battleSwapSummon・altSummonFromHand・烈神速）は呼ばない
// 手札・手元のカードの使用税（effectTax on:"handCard", blocksUse:true。FP18-12・PB18-U06）を、使い方の一覧の各選択肢に掛ける。
// 手札と手元（表向き・裏向き）で同じ判定を通す（from で場所を渡す）
function applyHandCardUseTax(board: Board, pid: PlayerId, cardId: string, options: HandUsageOption[], fieldCores: number, from: UseFrom): void {
    const player = board.players[pid]
    const reserve = player.reserve
    const isSpiritCard = card(cardId).type === "spirit"
    for (const opt of options) {
        if (opt.denial !== null || (!opt.usable && !opt.usableField)) continue
        const usage: HandCardTaxUsage =
            !isSpiritCard || opt.kind === "magic" || (opt.kind === "summon" && opt.mode.kind === "normal")
                ? "normal"
                : "spiritEffect"
        const { total: handTax, costTotal, soulCore, lifeToTrash, sources } = handCardUseTax(board, pid, from, usage)
        if (handTax <= 0 && costTotal <= 0 && !soulCore && lifeToTrash <= 0) continue
        // 【チェンジ】のコストを相手のリザーブから払えるぶん（CB08）は、自分の負担に数えない
        const oppPay = opt.label === "チェンジ" ? Math.min(opt.need, changeOppReservePayAllowance(board, pid, card(cardId))) : 0
        const kourinNeedsSoul = opt.kind === "kourin" && opt.action.payLifeToVoid !== true && opt.action.payTargetCore !== true
        const extraReserveUsed =
            kourinNeedsSoul && player.soulCore?.zone === "reserve"
                ? 1
                : opt.kind === "summon" && opt.reserveOnly === true
                  ? Math.max(0, opt.minNeed - oppPay)
                  : Math.max(0, opt.minNeed - oppPay - fieldCores)
        const cardCoreNeed =
            opt.kind === "kourin"
                ? kourinNeedsSoul
                    ? 1
                    : 0
                : Math.max(0, opt.minNeed - oppPay)
        const taxDenial = handCardUseTaxDenial(board, pid, extraReserveUsed, from, usage, cardCoreNeed, {
            usesSoulCore: kourinNeedsSoul,
        })
        if (taxDenial !== null) {
            opt.denial = taxDenial
            opt.usable = false
            opt.usableField = false
        } else {
            const availReserve = soulCore && player.soulCore?.zone === "reserve" ? Math.max(0, reserve - 1) : reserve
            const availField = soulCore && player.soulCore?.zone === "instance" ? Math.max(0, fieldCores - 1) : fieldCores
            const needWithTax = opt.need - oppPay + handTax + costTotal
            const costFieldCores =
                costTotal > 0
                    ? Math.max(
                          availField,
                          Math.max(
                              0,
                              [...battlers(player), ...player.field.nexuses].reduce((sum, i) => sum + i.cores, 0) -
                                  (soulCore && player.soulCore?.zone === "instance" ? 1 : 0),
                          ),
                      )
                    : availField
            opt.usable = availReserve >= needWithTax
            opt.usableField = !opt.usable && availReserve - extraReserveUsed >= handTax && availReserve + costFieldCores >= needWithTax
            if (!opt.usable && !opt.usableField && soulCore) {
                opt.denial = `${sources[0] ?? "効果"}の効果により、[ソウルコア]をトラッシュに置くとコアが足りません`
            }
        }
    }
}

export function tegamotoUsageOptions(
    board: Board,
    pid: PlayerId,
    tegamotoIndex: number,
    ctx?: HandUsageContext,
): HandUsageOption[] {
    const player = board.players[pid]
    const cardId = player.tegamoto[tegamotoIndex]
    if (cardId === undefined) return []
    const m = card(cardId)
    const options: HandUsageOption[] = []

    const fieldCores = ctx?.fieldCores ?? defaultFieldCores(board, pid, m, "tegamoto")
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null

    // 1. 召喚・配置。方式の一覧を回す（手元は通常・フラッシュ召喚）
    if (m.type !== "magic") {
        const modeDefs = summonModesFor(board, pid, cardId, "tegamoto")
        if (modeDefs.length === 0) {
            options.push(buildSummonOption(board, pid, tegamotoIndex, m, "tegamoto", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS))
        }
        for (const modeDef of modeDefs) {
            options.push(buildSummonOption(board, pid, tegamotoIndex, m, "tegamoto", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS, undefined, modeDef))
        }
    }

    // 2. マジック（メイン効果／フラッシュ効果。magicAs のスピリット等も含む）
    if (isMagicCard(m, "tegamoto", board, pid)) {
        options.push(
            ...buildMagicOptions(board, pid, tegamotoIndex, m, "tegamoto", fieldCores, pendingDenial, tegamotoCardsBanned(board, pid, cardId)),
        )
    }

    // 3. 手元からの《煌臨》（F-R6。BS42-013-2：from に "tegamoto" を持つカード、または FCB08-20：tegamotoUseGrant 付与）
    const kourinEff = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : m.effects.find((e) => e.kind === "kourin" && (e.from.includes("tegamoto") || tegamotoGrantedAllows(board, pid, cardId, "kourin")))
    if (kourinEff && kourinEff.kind === "kourin") {
        const checked = kourinCheck(board, pid, tegamotoIndex, undefined, "tegamoto")
        const denial = pendingDenial ?? (typeof checked === "string" ? checked : null)
        const candidateIds = typeof checked === "string" ? [] : checked.candidates.map((c) => c.instanceId)
        options.push({
            kind: "kourin",
            label: kourinEff.kourinKind === "super" ? "超煌臨" : "煌臨",
            denial,
            usable: denial === null,
            usableField: false,
            cost: 0,
            need: 0,
            minNeed: 0,
            candidateIds,
            action: { type: "kourin", handIndex: tegamotoIndex, targetInstanceId: candidateIds[0] ?? "", fromTegamoto: true },
        })
        if (hasOwnAllNormalCorePay(board, pid, cardId)) {
            const checkedCore = kourinCheck(board, pid, tegamotoIndex, undefined, "tegamoto", undefined, true)
            const denialCore = pendingDenial ?? (typeof checkedCore === "string" ? checkedCore : null)
            const candidateIdsCore = typeof checkedCore === "string" ? [] : checkedCore.candidates.map((c) => c.instanceId)
            options.push({
                kind: "kourin",
                label: "煌臨(コア)",
                denial: denialCore,
                usable: denialCore === null,
                usableField: false,
                cost: 0,
                need: 0,
                minNeed: 0,
                candidateIds: candidateIdsCore,
                action: { type: "kourin", handIndex: tegamotoIndex, targetInstanceId: candidateIdsCore[0] ?? "", fromTegamoto: true, payTargetCore: true },
            })
        }
    }

    // 4. 手元からの【チェンジ】（FCB08-20・CB08-074 BOARD：tegamotoUseGrant 付与）
    if (!zoneSpiritEffectsDisabled(board, cardId) && tegamotoGrantedAllows(board, pid, cardId, "change")) {
        const reserve = player.reserve
        for (const handAbility of m.effects) {
            if (handAbility.kind !== "handActivated" || !isChangeEntry(handAbility) || !("pay" in handAbility.cost)) continue
            const banDenial = tegamotoCardsBanned(board, pid, cardId)
            const phaseDenial = handAbility.phase !== undefined && board.phase !== handAbility.phase ? "このステップでは使用できません" : null
            const turnDenial =
                (handAbility.turn === "own" && board.turnPlayer !== pid) ||
                (handAbility.turn === "opponent" && board.turnPlayer === pid)
                    ? "このターンでは使用できません"
                    : null
            const onceDenial = handAbility.oncePerTurnByName ? oncePerTurnByNameDenial(board, pid, m.name, handAbility.timing) : null
            const timingDenial = handAbilityTimingError(board, pid, handAbility.timing, m.type, cardId)
            const denial = pendingDenial ?? banDenial ?? phaseDenial ?? turnDenial ?? onceDenial ?? timingDenial
            const abilityCost = handAbilityEffectiveCost(
                board,
                pid,
                handAbility.cost.pay,
                handAbility.cost.reduction,
                m,
                "tegamoto",
                "change",
            )
            const oppPayMax = Math.min(abilityCost, changeOppReservePayAllowance(board, pid, m))
            const usable = denial === null && reserve + oppPayMax >= abilityCost
            const usableField = denial === null && !usable && reserve + fieldCores + oppPayMax >= abilityCost
            options.push({
                kind: "handAbility",
                effectId: handAbility.id,
                label: "チェンジ",
                denial,
                usable,
                usableField,
                cost: abilityCost,
                need: abilityCost,
                minNeed: abilityCost,
                action: { type: "useHandAbility", handIndex: tegamotoIndex, effectId: handAbility.id, fromTegamoto: true },
            })
        }
    }

    // 4b. 手元から自身を破棄して使う起動効果（F5253-30・BS53-041）
    if (!zoneSpiritEffectsDisabled(board, cardId)) {
        for (const handAbility of m.effects) {
            if (handAbility.kind !== "handActivated" || !("discardSelfFromTegamoto" in handAbility.cost)) continue
            const banDenial = tegamotoCardsBanned(board, pid, cardId)
            const phaseDenial = handAbility.phase !== undefined && board.phase !== handAbility.phase ? "このステップでは使用できません" : null
            const turnDenial =
                (handAbility.turn === "own" && board.turnPlayer !== pid) ||
                (handAbility.turn === "opponent" && board.turnPlayer === pid)
                    ? "このターンでは使用できません"
                    : null
            const onceDenial = handAbility.oncePerTurnByName ? oncePerTurnByNameDenial(board, pid, m.name, handAbility.timing) : null
            const timingDenial = handAbilityTimingError(board, pid, handAbility.timing, m.type, cardId)
            const serverDenial =
                board.handUseDenials?.[handUseDenialKey("tegamoto", tegamotoIndex, { kind: "handAbility", effectId: handAbility.id })] ?? null
            const denial = pendingDenial ?? banDenial ?? phaseDenial ?? turnDenial ?? onceDenial ?? timingDenial ?? serverDenial
            options.push({
                kind: "handAbility",
                effectId: handAbility.id,
                label: "効果を使う",
                denial,
                usable: denial === null,
                usableField: false,
                need: 0,
                minNeed: 0,
                action: { type: "useHandAbility", handIndex: tegamotoIndex, effectId: handAbility.id, fromTegamoto: true },
            })
        }
    }

    // 5. 手元からのバーストセット（F48-8・BS48-046：canSetFromTegamoto）
    if (!zoneSpiritEffectsDisabled(board, cardId) && m.effects.some((e) => e.kind === "burst" && e.canSetFromTegamoto === true)) {
        const denial = pendingDenial ?? setBurstDenial(board, pid, tegamotoIndex, true)
        options.push({
            kind: "setBurst",
            label: "バーストをセット",
            denial,
            usable: denial === null,
            usableField: false,
            cost: 0,
            need: 0,
            minNeed: 0,
            action: { type: "setBurst", handIndex: tegamotoIndex, fromTegamoto: true },
        })
    }

    applyHandCardUseTax(board, pid, cardId, options, fieldCores, tegamotoUseFrom(false, cardId))
    return options
}

// 裏向きの手元のカードで今できる使い方の一覧を返す（S3：コストを支払う通常召喚・マジック使用のみ。
// 手元で発揮する効果・magicAs・フラッシュ召喚・煌臨・チェンジは働かない。Q649・Q653〜655・Q658・Q659）
export function tegamotoFaceDownUsageOptions(
    board: Board,
    pid: PlayerId,
    tegamotoIndex: number,
    ctx?: HandUsageContext,
): HandUsageOption[] {
    const player = board.players[pid]
    const cardId = player.tegamotoFaceDown?.[tegamotoIndex]
    if (cardId === undefined) return []
    const m = card(cardId)
    const options: HandUsageOption[] = []

    const fieldCores = ctx?.fieldCores ?? defaultFieldCores(board, pid, m, "tegamotoFaceDown")
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null

    // 1. 通常召喚・配置＋裏向き手元からのフラッシュ召喚（BS49-X02・Q7853）。
    // ネクサスの配置もコストを支払う使用に含まれる（Q648・Q649。#2544）
    if (m.type !== "magic") {
        const modeDefs = summonModesFor(board, pid, cardId, "tegamotoFaceDown")
        if (modeDefs.length > 0) {
            for (const modeDef of modeDefs) {
                options.push(buildSummonOption(board, pid, tegamotoIndex, m, "tegamotoFaceDown", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS, undefined, modeDef))
            }
        } else {
            options.push(buildSummonOption(board, pid, tegamotoIndex, m, "tegamotoFaceDown", fieldCores, ctx, NO_HAND_SUMMON_EXTRAS))
        }
    }

    // 2. マジックカードの使用のみ（Q655：magicAs スピリットはマジックとして使用できない。裏向きなので手元耐性は働かない Q653）
    if (m.type === "magic") {
        options.push(
            ...buildMagicOptions(board, pid, tegamotoIndex, m, "tegamotoFaceDown", fieldCores, pendingDenial, tegamotoCardsBanned(board, pid, undefined, true)),
        )
    }

    applyHandCardUseTax(board, pid, cardId, options, fieldCores, tegamotoUseFrom(true, cardId))
    return options
}

// トラッシュから直接使える【アクセル】（alsoFromTrash:true。BS42-XX01-1）の選択肢一覧。
// 手札の handUsageOptions と同じ判定・同じ文言（"アクセルを使う"）で返す
export function trashAccelOptions(
    board: Board,
    pid: PlayerId,
    trashIndex: number,
    ctx?: HandUsageContext,
): Extract<HandUsageOption, { kind: "handAbility" }>[] {
    const player = board.players[pid]
    const cardId = player.trashCards[trashIndex]
    if (!cardId) return []
    const accels = accelOf(board, pid, cardId, "trash")
    if (accels.length === 0) return []
    const m = card(cardId)
    const reserve = player.reserve
    const fieldCores = ctx?.fieldCores ?? defaultFieldCores(board, pid, m, "hand")
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null
    const options: Extract<HandUsageOption, { kind: "handAbility" }>[] = []
    for (const handAbility of accels) {
        if (!("pay" in handAbility.cost)) continue
        const accelDenial = handAccelUseDenial(board, pid, m, "trash")
        const phaseDenial =
            handAbility.phase !== undefined && board.phase !== handAbility.phase
                ? "このステップでは使用できません"
                : null
        const turnDenial =
            (handAbility.turn === "own" && board.turnPlayer !== pid) ||
            (handAbility.turn === "opponent" && board.turnPlayer === pid)
                ? "このターンでは使用できません"
                : null
        const onceDenial = handAbility.oncePerTurnByName ? oncePerTurnByNameDenial(board, pid, m.name, handAbility.timing) : null
        const timingDenial = handAbilityTimingError(board, pid, handAbility.timing, m.type, cardId)
        const serverDenial =
            board.handUseDenials?.[handUseDenialKey("trash", trashIndex, { kind: "handAbility", effectId: handAbility.id })] ?? null
        const denial = pendingDenial ?? accelDenial ?? phaseDenial ?? turnDenial ?? onceDenial ?? timingDenial ?? serverDenial
        const abilityCost = handAbilityEffectiveCost(
            board,
            pid,
            handAbility.cost.pay,
            handAbility.cost.reduction,
            m,
            "trash",
        )
        const finalDenial = denial ?? accelNeedsCostDenial(m, abilityCost)
        const usable = finalDenial === null && reserve >= abilityCost
        const usableField = finalDenial === null && !usable && reserve + fieldCores >= abilityCost
        options.push({
            kind: "handAbility",
            effectId: handAbility.id,
            label: "アクセルを使う",
            denial: finalDenial,
            usable,
            usableField,
            cost: abilityCost,
            need: abilityCost,
            minNeed: abilityCost,
            action: { type: "useHandAbility", handIndex: trashIndex, effectId: handAbility.id, fromTrash: true },
        })
    }
    return options
}

export function hasUsableTrashAccel(board: Board, pid: PlayerId, ctx?: HandUsageContext): boolean {
    const trash = board.players[pid].trashCards
    for (let i = 0; i < trash.length; i++) {
        if (trashAccelOptions(board, pid, i, ctx).some((o) => o.usable || o.usableField)) return true
    }
    return false
}

// トラッシュから直接《煌臨》できるカード（from に "trash" を持つ。SD45-CP01）の選択肢一覧
export function trashKourinOptions(
    board: Board,
    pid: PlayerId,
    trashIndex: number,
    ctx?: HandUsageContext,
): Extract<HandUsageOption, { kind: "kourin" }>[] {
    const player = board.players[pid]
    const cardId = player.trashCards[trashIndex]
    if (!cardId || trashCardEffectsDisabled(board, cardId, pid)) return []
    const m = card(cardId)
    const kourinEff = m.effects.find((e) => e.kind === "kourin" && e.from.includes("trash"))
    if (!kourinEff || kourinEff.kind !== "kourin") return []
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null
    const checked = kourinCheck(board, pid, trashIndex, undefined, "trash")
    const denial = pendingDenial ?? (typeof checked === "string" ? checked : null)
    const candidateIds = typeof checked === "string" ? [] : checked.candidates.map((c) => c.instanceId)
    const opts: Extract<HandUsageOption, { kind: "kourin" }>[] = [
        {
            kind: "kourin",
            label: kourinEff.kourinKind === "super" ? "超煌臨" : "煌臨",
            denial,
            usable: denial === null,
            usableField: false,
            cost: 0,
            need: 0,
            minNeed: 0,
            candidateIds,
            action: { type: "kourin", handIndex: trashIndex, targetInstanceId: candidateIds[0] ?? "", fromTrash: true },
        },
    ]
    if (hasOwnAllNormalCorePay(board, pid, cardId)) {
        const checkedCore = kourinCheck(board, pid, trashIndex, undefined, "trash", undefined, true)
        const denialCore = pendingDenial ?? (typeof checkedCore === "string" ? checkedCore : null)
        const candidateIdsCore = typeof checkedCore === "string" ? [] : checkedCore.candidates.map((c) => c.instanceId)
        opts.push({
            kind: "kourin",
            label: "煌臨(コア)",
            denial: denialCore,
            usable: denialCore === null,
            usableField: false,
            cost: 0,
            need: 0,
            minNeed: 0,
            candidateIds: candidateIdsCore,
            action: { type: "kourin", handIndex: trashIndex, targetInstanceId: candidateIdsCore[0] ?? "", fromTrash: true, payTargetCore: true },
        })
    }
    return opts
}

export function hasUsableTrashKourin(board: Board, pid: PlayerId, ctx?: HandUsageContext): boolean {
    const trash = board.players[pid].trashCards
    for (let i = 0; i < trash.length; i++) {
        if (trashKourinOptions(board, pid, i, ctx).some((o) => o.usable)) return true
    }
    return false
}

// トラッシュから自身の効果でフラッシュ使用できるマジック（allowFromTrash）の選択肢一覧
export function trashMagicOptions(
    board: Board,
    pid: PlayerId,
    trashIndex: number,
    ctx?: HandUsageContext,
): Extract<HandUsageOption, { kind: "magic" }>[] {
    const player = board.players[pid]
    const cardId = player.trashCards[trashIndex]
    if (!cardId) return []
    const m = card(cardId)
    if (!magicEffectsOf(m, board, pid).some((e) => e.timing === "flash" && e.allowFromTrash !== undefined)) return []
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null
    const fieldCores = [...battlers(player), ...player.field.nexuses].reduce((s, sp) => s + sp.cores, 0)
    return buildMagicOptions(board, pid, trashIndex, m, "trash", fieldCores, pendingDenial, trashMagicConditionDenial(board, pid, cardId))
}

export function hasUsableTrashMagic(board: Board, pid: PlayerId): boolean {
    const trash = board.players[pid].trashCards
    for (let i = 0; i < trash.length; i++) {
        if (trashMagicOptions(board, pid, i).some((o) => o.usable || o.usableField)) return true
    }
    return false
}

