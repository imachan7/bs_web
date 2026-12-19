// 新しい使い方を足すときは handUsageOptions に kind を1つ足すだけでよい
import type { CardData, GameAction, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { deckCountOf } from "../board"
import { card } from "../cardDb"
import {
    canCastMagicBySoulCoreOnly,
    cantSummonByCostDenial,
    effectiveCost,
    handAbilityEffectiveCost,
    hasMagicRestriction,
    magicSurcharge,
    ownFieldSymbolColors,
    selfMillDeckSpec,
    summonSurcharge,
} from "../cost"
import { handBurstEffectDenial } from "../handBurstEffect"
import {
    checkHandFlashTimingError,
    checkMainTimingError,
    handAbilityTimingError,
    magicTimingChoosable,
    magicUseTiming,
} from "../magicTiming"
import {
    battlers,
    canAltSummonFromHand,
    canDiscardHand,
    cardHasAccel,
    flashHandSummonKind,
    flashSummonPayableInstanceIds,
    handCardBanned,
    isMagicCard,
    magicColorBanned,
    magicEffectsOf,
    magicUseWindowDenial,
    minLevelCores,
    onlyUsableDenial,
    ownHandKeyword,
    timedFlashLocked,
    timedMagicLocked,
    zoneSpiritEffectsDisabled,
} from "../rules"
import { canBattleSwapSummon } from "../summon"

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
          action: Extract<GameAction, { type: "summon" | "resshinsokuSummon" }>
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

export interface HandUsageContext {
    fieldCores?: number
    summonConditionUnmet?: boolean
    pendingChoice?: boolean
}

function defaultFieldCores(board: Board, pid: PlayerId, cardData: CardData): number {
    const player = board.players[pid]
    const flashKind = flashHandSummonKind(board, pid, cardData.cardId)
    if (flashKind === "soulSoku" && summonSurcharge(board, pid, cardData) === 0) return 0
    const allowed = flashSummonPayableInstanceIds(board, pid, cardData.cardId)
    return [...battlers(player), ...player.field.nexuses]
        .filter((i) => allowed === null || allowed.has(i.instanceId))
        .reduce((sum, i) => sum + i.cores, 0)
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
    const flashLocked = timedFlashLocked(board, pid, true)
    const reserve = player.reserve
    const soulInReserve = player.soulCore?.zone === "reserve"
    const fieldCores = ctx?.fieldCores ?? defaultFieldCores(board, pid, m)
    const pendingDenial = ctx?.pendingChoice ? "選択待ち中です" : null

    // 1. 召喚・配置（通常・神速・ソウル神速・烈神速・入れ替え召喚・代替召喚）
    if (m.type !== "magic") {
        const flashKind = flashHandSummonKind(board, pid, cardId)
        const isSoulSoku = flashKind === "soulSoku"
        const soulSokuSurcharge = isSoulSoku ? summonSurcharge(board, pid, m) : 0
        const soulSokuReady = isSoulSoku && soulInReserve
        const flashSummonable = flashKind === "soku" || soulSokuReady || flashKind === "flashEffect"
        const resshinsokuReady =
            m.type === "spirit" &&
            ownHandKeyword(board, cardId, "resshinsoku") &&
            player.trashCores >= 5
        const swapOpt = m.type === "spirit" && inFlash ? canBattleSwapSummon(board, pid, handIndex) : null
        const altReady = myMainFree && m.type === "spirit" && canAltSummonFromHand(board, pid, handIndex).ok

        const cost = isSoulSoku ? 1 + soulSokuSurcharge : effectiveCost(board, pid, m, false, [], false, true)
        const minLvCores = minLevelCores(m)
        const need = cost + minLvCores
        const millSpec = m.type === "spirit" || m.type === "brave" || m.type === "ultimate" ? selfMillDeckSpec(board, pid, m) : null
        const maxMill = millSpec ? Math.min(millSpec.maxCount, deckCountOf(player)) : 0
        const minCostWithMill =
            maxMill > 0
                ? effectiveCost(board, pid, m, false, [], false, true, false, undefined, undefined, false, false, maxMill)
                : cost
        const minNeedWithMill = minCostWithMill + minLvCores

        const timingDenial =
            myMainFree || (inFlash && !flashLocked && (flashSummonable || resshinsokuReady || swapOpt !== null))
                ? null
                : (checkMainTimingError(board, pid) ?? "召喚できるタイミングではありません")
        const denial =
            pendingDenial ??
            (ctx?.summonConditionUnmet ? "召喚条件を満たしていません" : null) ??
            onlyUsableDenial(board, pid, cardId) ??
            cantSummonByCostDenial(board, pid, m, "hand") ??
            timingDenial

        const usable =
            denial === null &&
            (resshinsokuReady ||
                altReady ||
                (isSoulSoku
                    ? soulSokuReady && reserve - 1 >= soulSokuSurcharge + minLvCores
                    : reserve >= minNeedWithMill))
        const usableField =
            denial === null &&
            !usable &&
            (isSoulSoku
                ? soulSokuReady && reserve - 1 >= minLvCores && reserve - 1 + fieldCores >= soulSokuSurcharge + minLvCores
                : reserve + fieldCores >= minNeedWithMill)

        options.push({
            kind: "summon",
            label: m.type === "nexus" ? "配置する" : "召喚する",
            denial,
            usable,
            usableField,
            cost,
            need,
            minNeed: minNeedWithMill,
            action: resshinsokuReady && !myMainFree
                ? { type: "resshinsokuSummon", handIndex }
                : { type: "summon", handIndex },
        })
    }

    // 2. マジック（メイン効果／フラッシュ効果。magicAs のスピリット等も含む）
    if (isMagicCard(m, "hand", board, pid)) {
        const magicEffs = magicEffectsOf(m, board, pid)
        const hasFlashMagic = m.flash || magicEffs.some((e) => e.timing === "flash")
        const hasMainMagic = magicEffs.some((e) => e.timing === "main")
        const magicCost = effectiveCost(board, pid, m, false, [], false, true, false, undefined, undefined, true)

        const colorLocked =
            hasMagicRestriction(board, pid, "colorLockOpponent", true) &&
            !m.colors.some((c) => ownFieldSymbolColors(board, pid).has(c))
        const commonDenial =
            pendingDenial ??
            onlyUsableDenial(board, pid, cardId) ??
            (colorLocked ? "効果により、この色のマジックは使用できません" : null) ??
            (timedMagicLocked(board, pid, true, cardId) ? "効果により、このバトルの間マジックを使用できません" : null) ??
            (magicColorBanned(board, pid, m.colors, m.cost, true) ? "効果により、このマジックは使用できません" : null) ??
            handCardBanned(board, pid, cardId)

        const soulCoreOnlyReady =
            canCastMagicBySoulCoreOnly(board, pid, m) &&
            (player.soulCore?.zone === "reserve" || player.soulCore?.zone === "instance")
        const soulSurcharge = soulCoreOnlyReady ? magicSurcharge(board, pid, m) : 0
        const normalRes = reserve - (soulInReserve ? 1 : 0)

        const choosable = !inFlash && magicTimingChoosable(m, board, pid)
        const specs: { timing: "main" | "flash"; label: string }[] = choosable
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

        for (const spec of specs) {
            const timingDenial = board.battle
                ? checkHandFlashTimingError(board, pid, "magic", true) ??
                  (hasFlashMagic ? null : "このマジックはフラッシュタイミングで使用できません")
                : checkMainTimingError(board, pid) ??
                  (hasMainMagic || hasFlashMagic || m.type === "magic" ? null : "このマジックはメインステップでは使用できません")
            const denial = commonDenial ?? magicUseWindowDenial(board, pid, cardId, spec.timing) ?? timingDenial
            const usable =
                denial === null && (reserve >= magicCost || (soulCoreOnlyReady && normalRes >= soulSurcharge))
            const usableField = denial === null && !usable && reserve + fieldCores >= magicCost
            options.push({
                kind: "magic",
                timing: spec.timing,
                label: spec.label,
                denial,
                usable,
                usableField,
                cost: magicCost,
                need: magicCost,
                minNeed: magicCost,
                action: { type: "castMagic", handIndex, timing: spec.timing },
            })
        }
    }

    // 3. 手札から使う効果（kind:"handActivated"。アクセル・ミーアバット等）
    const handAbility = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : m.effects.find((e) => e.kind === "handActivated")
    if (handAbility && handAbility.kind === "handActivated") {
        const phaseDenial =
            handAbility.phase !== undefined && board.phase !== handAbility.phase
                ? "このステップでは使用できません"
                : null
        const timingDenial = handAbilityTimingError(board, pid, handAbility.timing, m.type)
        const discardDenial =
            "discardSelf" in handAbility.cost && !canDiscardHand(board, pid) ? "手札を破棄できません" : null
        const denial = pendingDenial ?? phaseDenial ?? timingDenial ?? discardDenial
        const label = cardHasAccel(m) ? "アクセルを使う" : "効果を使う"
        if ("pay" in handAbility.cost) {
            const abilityCost = handAbilityEffectiveCost(
                board,
                pid,
                handAbility.cost.pay,
                handAbility.cost.reduction,
                m,
            )
            const usable = denial === null && reserve >= abilityCost
            const usableField = denial === null && !usable && reserve + fieldCores >= abilityCost
            options.push({
                kind: "handAbility",
                effectId: handAbility.id,
                label,
                denial,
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

    return options
}
