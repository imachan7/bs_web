// 手札と場のスピリットの非召喚入れ替え（kind:"handSwapWithField"・BS35-XX02、および【チェンジ】・SD42）の共通判定。
// サーバー（logic/handSwap.ts・logic/keywords/change.ts）と画面（handUsageOptions）の両方がここを通る。
import type { CardInstance, EffectDef, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage, noteGrantedFrom } from "../coverage"
import { checkHandFlashTimingError } from "../magicTiming"
import { bounceDenial } from "./bounceGate"
import { braveCostAsFor, handCardBanned, zoneSpiritEffectsDisabled } from "./constraints"
import { entryActive } from "./effectStop"
import { bravesOf, currentLevel, instBaseCost } from "./level"
import { boardResistanceAgainst } from "./resistance"
import { matchesCostFilter, matchesTarget } from "./targetFilter"
import { isWaiting } from "./waiting"

export type HandSwapEffect = Extract<EffectDef, { kind: "handSwapWithField" }>

export interface HandSwapCheckOk {
    effect: HandSwapEffect
    candidates: CardInstance[]
}

// SD42-012-e2：【合体中】自分の【チェンジ】で入れ替えるときだけ、合体中ブレイヴのコストを0にする
function changeSwapBraveCostDiscount(board: Board, pid: PlayerId, host: CardInstance): number {
    let discount = 0
    for (const brave of bravesOf(board.players[pid], host)) {
        const level = currentLevel(brave).level
        const hit = card(brave.cardId).effects.find(
            (e) =>
                e.kind === "globalConstraint" &&
                e.constraint.type === "changeSwapBraveCostZero" &&
                entryActive(board, pid, brave, e, level),
        )
        if (!hit) continue
        noteCoverage(hit, "globalConstraint")
        discount += braveCostAsFor(board, pid, brave, host) ?? instBaseCost(brave)
    }
    return discount
}

function instMatchesChangeCostFilter(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    costFilter: NonNullable<ResolvedTargetFilter["cost"]>,
): boolean {
    const discount = changeSwapBraveCostDiscount(board, pid, inst)
    const adjusted = Math.max(0, instBaseCost(inst) - discount)
    if (matchesCostFilter(adjusted, costFilter)) return true
    if (inst.tempAlsoCosts.some((c) => matchesCostFilter(c, costFilter))) return true
    const hit = (inst.alsoCostsContinuous ?? []).some((c) => matchesCostFilter(c, costFilter))
    if (hit) noteGrantedFrom(inst, "alsoCostGrant")
    return hit
}

// 場のスピリット1体が入れ替え対象になれるかの共通判定（BS35-XX02・【チェンジ】共通）。
// Q1139：効果で手札に戻らない／耐性で効果を受けないスピリットは入れ替えられない。
// Q1143：分身スピリット・スピリット状態のブレイヴ・スピリットとして扱っているネクサスは手札に戻せないため不可
export function canSwapWithFieldSpirit(
    board: Board,
    pid: PlayerId,
    target: CardInstance,
    filter: ResolvedTargetFilter,
    opts: { sourceCardId: string; isChange: boolean },
): boolean {
    if (isWaiting(target)) return false
    if (target.bunshinOf !== undefined) return false
    if (target.asSpiritThisTurn !== undefined) return false
    if (card(target.cardId).type !== "spirit") return false
    if (bounceDenial(board, pid, target, "hand", true) !== null) return false
    if (
        boardResistanceAgainst(board, pid, target, {
            op: "other",
            scope: "targeted",
            actorPid: pid,
            sourceColors: card(opts.sourceCardId).colors,
            sourceType: "spirit",
            sourceCardId: opts.sourceCardId,
        }) !== null
    ) {
        return false
    }
    if (opts.isChange && filter.cost !== undefined) {
        const { cost: costFilter, ...restFilter } = filter
        if (!matchesTarget(board, pid, target, restFilter)) return false
        return instMatchesChangeCostFilter(board, pid, target, costFilter)
    }
    return matchesTarget(board, pid, target, filter)
}

export function changeSwapCandidates(
    board: Board,
    pid: PlayerId,
    sourceCardId: string,
    filter: ResolvedTargetFilter,
): CardInstance[] {
    return board.players[pid].field.spirits.filter((s) =>
        canSwapWithFieldSpirit(board, pid, s, filter, { sourceCardId, isChange: true }),
    )
}

export function handSwapCheck(
    board: Board,
    pid: PlayerId,
    handIndex: number,
    effectId?: string,
    targetInstanceId?: string,
): HandSwapCheckOk | string {
    const player = board.players[pid]
    const cardId = player.hand?.[handIndex]
    if (cardId === undefined) return "手札にカードがありません"
    const banned = handCardBanned(board, pid, cardId)
    if (banned) return banned
    const cardData = card(cardId)
    const effect = zoneSpiritEffectsDisabled(board, cardId)
        ? undefined
        : cardData.effects.find(
              (e): e is HandSwapEffect =>
                  e.kind === "handSwapWithField" && (effectId === undefined || e.id === effectId),
          )
    if (!effect) return "このカードは入れ替えできません"

    if (board.phase !== effect.phaseTurn.phase) return "このステップでは使用できません"
    if (
        (effect.phaseTurn.turn === "own" && board.turnPlayer !== pid) ||
        (effect.phaseTurn.turn === "opponent" && board.turnPlayer === pid)
    ) {
        return "このターンでは使用できません"
    }
    const flashErr = checkHandFlashTimingError(board, pid, cardData.type, true)
    if (flashErr) return flashErr

    const candidates = player.field.spirits.filter((s) =>
        canSwapWithFieldSpirit(board, pid, s, effect.targetFilter, { sourceCardId: cardId, isChange: false }),
    )
    if (targetInstanceId !== undefined) {
        if (!candidates.some((s) => s.instanceId === targetInstanceId)) {
            return "入れ替え対象のスピリットが見つかりません"
        }
    } else if (candidates.length === 0) {
        return "入れ替えられる自分のスピリットがいません"
    }
    return { effect, candidates }
}
