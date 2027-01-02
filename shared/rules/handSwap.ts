// 手札と場のスピリットの非召喚入れ替え（kind:"handSwapWithField"・BS35-XX02、および【チェンジ】・SD42）の共通判定。
// サーバー（logic/handSwap.ts・logic/keywords/change.ts）と画面（handUsageOptions）の両方がここを通る。
import type { CardInstance, EffectDef, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage, noteGrantedFrom } from "../coverage"
import { checkHandFlashTimingError } from "../magicTiming"
import { unknownCondition } from "../unknownCondition"
import { bounceDenial } from "./bounceGate"
import { cardSelfCantReturnOrSwap } from "./cardSelfImmunity"
import { matchesPick } from "./cardPick"
import { activeConstraints, braveCostAsFor, globalConstraintWindowOpen, handCardBanned, hasGlobalConstraint, zoneSpiritEffectsDisabled } from "./constraints"
import { flashUseDenial } from "./flashUse"
import { entryActive } from "./effectStop"
import { instKind, bravesOf, lentSpiritsOf, currentLevel, instBaseCost, instColors } from "./level"
import { boardResistanceAgainst, continuousEffectReaches } from "./resistance"
import { instanceSymbolCount } from "./symbols"
import { matchesCostFilter, matchesTarget } from "./targetFilter"
import { isWaiting } from "./waiting"

export type HandSwapEffect = Extract<EffectDef, { kind: "handSwapWithField" }>
export type SwapWithHandEffect = Extract<EffectDef, { kind: "swapWithHand" }>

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

function matchesAllowChangeSwapAsBrave(
    c: ReturnType<typeof activeConstraints>[number],
    changeCardId: string,
): c is Extract<ReturnType<typeof activeConstraints>[number], { type: "allowChangeSwapAsBrave" }> {
    if (c.type !== "allowChangeSwapAsBrave") return false
    const name = card(changeCardId).name
    if (c.cardName !== undefined) return c.cardName === name
    return name.includes(c.nameContains)
}

function allowsChangeSwapAsBrave(board: Board, pid: PlayerId, target: CardInstance, changeCardId: string): boolean {
    if (card(target.cardId).type !== "brave") return false
    return activeConstraints(board, pid, target).some((c) => matchesAllowChangeSwapAsBrave(c, changeCardId))
}

export function shouldCombineAfterChangeSwapAsBrave(board: Board, pid: PlayerId, target: CardInstance, changeCardId: string): boolean {
    if (card(target.cardId).type !== "brave") return false
    return activeConstraints(board, pid, target).some((c) => matchesAllowChangeSwapAsBrave(c, changeCardId) && c.combineAfterSwap === true)
}

// 場のスピリット1体が入れ替え対象になれるかの共通判定（BS35-XX02・【チェンジ】共通）。
// Q1139：効果で手札に戻らない／耐性で効果を受けないスピリットは入れ替えられない。
// Q1143：分身スピリット・スピリット状態のブレイヴ・スピリットとして扱っているネクサスは手札に戻せないため不可。
// ただしブレイヴ側に、このカードの【チェンジ】への許可があれば可（Q20992）
export function canSwapWithFieldSpirit(
    board: Board,
    pid: PlayerId,
    target: CardInstance,
    filter: ResolvedTargetFilter,
    opts: { sourceCardId: string; isChange: boolean; oldDest: "hand" | "trash" },
): boolean {
    if (isWaiting(target)) return false
    if (target.bunshinOf !== undefined) return false
    if (target.faceDownCardId !== undefined && target.faceDownReturnRules !== true) return false
    if (target.asSpiritThisTurn !== undefined) return false
    const allowedAsBrave = opts.isChange && allowsChangeSwapAsBrave(board, pid, target, opts.sourceCardId)
    if (instKind(target) !== "spirit" && !allowedAsBrave) return false
    if (cardSelfCantReturnOrSwap(target.cardId, "field", "swap")) return false
    if (opts.oldDest === "hand") {
        if (bounceDenial(board, pid, target, "hand", true) !== null) return false
    } else if (opts.oldDest !== "trash") {
        unknownCondition("canSwapWithFieldSpirit.oldDest", opts.oldDest)
        return false
    }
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
    if (allowedAsBrave) return true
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
    const spirits = board.players[pid].field.spirits.filter((s) =>
        canSwapWithFieldSpirit(board, pid, s, filter, { sourceCardId, isChange: true, oldDest: "hand" }),
    )
    const nexuses = board.players[pid].field.nexuses.filter((n) => {
        if (isWaiting(n) || cardSelfCantReturnOrSwap(n.cardId, "field", "swap")) return false
        if (bounceDenial(board, pid, n, "hand", true) !== null) return false
        const level = currentLevel(n).level
        for (const eff of card(n.cardId).effects) {
            if (eff.kind !== "allowChangeSwapAsNexus") continue
            if (!entryActive(board, pid, n, eff, level)) continue
            if (eff.phaseTurn) {
                if (board.phase !== eff.phaseTurn.phase) continue
                if (eff.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
                if (eff.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
            }
            if (n.cores < eff.minCores) continue
            if (!matchesPick(sourceCardId, eff.changeCardPick, undefined, n.cardId, board, pid)) continue
            noteCoverage(eff, "allowChangeSwapAsNexus")
            return true
        }
        return false
    })
    return [...spirits, ...nexuses]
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
    if (effect.turnLimit !== undefined && effect.turnLimit !== "none") {
        const kw = effect.turnLimit.keyword
        const limit = board.handSwapKeywordLimitThisTurn?.[pid]?.[kw] ?? 1
        const used = board.handSwapKeywordUsedThisTurn?.[pid]?.[kw] ?? 0
        if (used >= limit) return "このターンはこれ以上使用できません"
    }

    const candidates = player.field.spirits.filter((s) =>
        canSwapWithFieldSpirit(board, pid, s, effect.targetFilter, { sourceCardId: cardId, isChange: false, oldDest: "hand" }),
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

// 場のスピリットから始める手札との入れ替え（kind:"swapWithHand"・F31-1）の共通判定。
// 画面の起動ボタン（activation.ts）・サーバーの受理（RuleValidator）・AI列挙が同じここを通る。
// フラッシュ窓はバトル中のフラッシュタイミング＋優先権（handSwapCheck と同じ窓。手札カードの使用ではないので
// lockFlash は見ず、場のフラッシュ効果を止める flashUseDenial を見る＝activated timing:"flash" と同じ）。
// 発揮するのは場のスピリットの効果なので、「手札のカードを使用できない」では止まらない（handSwapCheck は手札のカード自身の効果なので止まる）
export interface SwapWithHandCheckOk {
    effect: SwapWithHandEffect
    handIndices: number[]
}

export function swapWithHandCheck(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    effectId?: string,
    opts?: { resume?: true; skipCondition?: true },
): SwapWithHandCheckOk | string {
    const player = board.players[pid]
    if (!player.field.spirits.some((s) => s.instanceId === inst.instanceId)) {
        return "対象のカードが見つかりません"
    }
    let effect: SwapWithHandEffect | undefined
    let effectSrc: CardInstance = inst
    for (const src of [inst, ...lentSpiritsOf(player, inst)]) {
        const hit = card(src.cardId).effects.find(
            (e): e is SwapWithHandEffect => e.kind === "swapWithHand" && (effectId === undefined || e.id === effectId),
        )
        if (hit) {
            effect = hit
            effectSrc = src
            break
        }
    }
    if (!effect) return "このスピリットは入れ替えできません"
    if (effect.phaseTurn.phase !== "any" && board.phase !== effect.phaseTurn.phase) return "このステップでは発動できません"
    if (effect.phaseTurn.turn === "own" && board.turnPlayer !== pid) return "このターンでは発動できません"
    if (!entryActive(board, pid, effectSrc, effect, currentLevel(effectSrc).level)) {
        return "現在のレベルでは発動できません"
    }
    // resume＝手札選択・beforeSwap の答えを受けた再開。発動時に優先権は相手へ渡っているので窓だけ見ない
    if (opts?.resume !== true) {
        const inOwnMain = effect.phaseTurn.phase === "any" && board.phase === "main" && board.turnPlayer === pid
        const inFlash = board.battle !== null && board.isFlashTiming && pid === board.priorityPlayer
        if (effect.phaseTurn.phase === "any") {
            if (!inFlash && !inOwnMain) return "フラッシュタイミングまたは自分のメインステップではありません"
        } else {
            if (!board.battle || !board.isFlashTiming) return "フラッシュタイミングではありません"
            if (pid !== board.priorityPlayer) return "現在フラッシュの優先権がありません"
        }
        const flashDenial = flashUseDenial(board, pid)
        if (flashDenial) return flashDenial
        // C13A-4（CB13-016-2）：相手のスピリットの【NT-D】は発揮できない（耐性持ちは通る）
        if (
            effect.keyword !== undefined &&
            hasGlobalConstraint(
                board,
                "opponentSwapWithHandDisabled",
                (e, sourcePid, sourceInst) => {
                    if (e.constraint.type !== "opponentSwapWithHandDisabled") return false
                    if (e.constraint.keyword !== effect.keyword) return false
                    if (sourcePid === pid || !globalConstraintWindowOpen(board, e, sourcePid)) return false
                    return continuousEffectReaches(board, pid, inst, {
                        pid: sourcePid,
                        type: card(sourceInst.cardId).type,
                        colors: instColors(sourceInst),
                        instanceId: sourceInst.instanceId,
                        cardId: sourceInst.cardId,
                    })
                },
            )
        ) {
            return "相手の効果により発揮できません"
        }
    }
    // 起動条件（【NT-D】はどちらかの場にシンボル2つ以上のスピリットがいる。アルティメットは数えない。Q1246）
    if (opts?.skipCondition !== true && effect.condition && "anyFieldSpiritMinSymbols" in effect.condition) {
        const min = effect.condition.anyFieldSpiritMinSymbols
        const hasMatch = (Object.keys(board.players) as PlayerId[]).some((p) =>
            board.players[p].field.spirits.some((s) => instanceSymbolCount(s) >= min),
        )
        if (!hasMatch) return `フィールドにシンボル${min}つ以上のスピリットがいません`
    }
    if (!canSwapWithFieldSpirit(board, pid, inst, {}, { sourceCardId: inst.cardId, isChange: false, oldDest: "hand" })) {
        return "このスピリットは入れ替えできません"
    }
    const handIndices = (player.hand ?? [])
        .map((cardId, i) => ({ cardId, i }))
        .filter(({ cardId }) => matchesPick(cardId, effect.pick, undefined, inst.cardId, board, pid, "hand"))
        .map(({ i }) => i)
    if (handIndices.length === 0) return "入れ替えられる手札のカードがありません"
    return { effect, handIndices }
}
