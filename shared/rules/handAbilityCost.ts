// 【アクセル】・【チェンジ】など手札から使う効果のコスト補助・無色化ヘルパ（FCB06-1・FCB06-4・FCB07-18）
import type { CardData, CardInstance, Color, EffectDef, PaySource, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { accelOf, battlers, cardNameContains, cardNameIs, countedSpirits, currentLevel, type AccelZone } from "../rules"
import { nexusInstances } from "./grandwalker"
import { tegamotoSizeOf } from "./symbols"

export type HandAbilityKeyword = "accel" | "change"

// カード自身の効果解決時無色化（magic.colorless・handActivated.colorless。FCB06-4・CB06-011 Q13292・Q13294）
export function effectResolutionColors(cardData: CardData, colorless?: true): Color[] {
    return colorless ? [] : cardData.colors
}

// カード自身の手札内コスト置換（accelCostMod mode:"replace" scope:"self"。FCB06-1・CB06-006/007/008）
export function selfHandAbilityCostReplace(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    keyword: HandAbilityKeyword,
): { cost: number; reduction: Color[] } | null {
    for (const effect of cardData.effects) {
        if (effect.kind !== "accelCostMod" || effect.mode !== "replace" || effect.scope !== "self") continue
        if (effect.keyword !== keyword) continue
        const cond = effect.condition.ownFieldNameAtLeast
        const n = countedSpirits(board.players[pid]).filter((sp) =>
            cond.nameIs !== undefined ? cardNameIs(sp, cond.nameIs) : cond.nameContains !== undefined && cardNameContains(sp, cond.nameContains),
        ).length
        if (n < cond.count) continue
        noteCoverage(effect, "accelCostMod")
        return { cost: effect.cost, reduction: effect.reduction }
    }
    return null
}

// カード自身の手札内コスト増減（accelCostMod mode:"delta" scope:"self"。F0911-17・CB09-061）
export function selfHandAbilityCostDelta(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    keyword: HandAbilityKeyword,
): number {
    let total = 0
    for (const effect of cardData.effects) {
        if (effect.kind !== "accelCostMod" || effect.mode !== "delta" || effect.scope !== "self") continue
        if (effect.keyword !== keyword) continue
        if (effect.phaseTurn) {
            if (board.phase !== effect.phaseTurn.phase) continue
            if (effect.phaseTurn.turn === "own" && pid !== board.turnPlayer) continue
            if (effect.phaseTurn.turn === "opponent" && pid === board.turnPlayer) continue
        }
        noteCoverage(effect, "accelCostMod")
        const { each, max } = effect.perOwnTegamoto
        const raw = tegamotoSizeOf(board.players[pid]) * each
        total += each < 0 ? Math.max(max, raw) : Math.min(max, raw)
    }
    return total
}

// 手札の【アクセル】／【チェンジ】の軽減シンボルをすべて満たしたことにする（accelCostMod mode:"fullReduction"。FCB06-1・CB06-004）
export function hasHandAbilityFullReduction(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    zone: AccelZone,
    keyword: HandAbilityKeyword,
    matches: (
        board: Board,
        pid: PlayerId,
        source: CardInstance,
        effect: Exclude<Extract<EffectDef, { kind: "accelCostMod" }>, { scope: "self" }>,
        level: number,
        cardData: CardData,
        keyword: HandAbilityKeyword,
    ) => boolean,
): boolean {
    if (zone !== "hand") return false
    if (keyword === "accel" && accelOf(board, pid, cardData.cardId, zone).length === 0) return false
    const player = board.players[pid]
    const sources = [...battlers(player), ...player.field.combinedBraves, ...nexusInstances(player)]
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "accelCostMod" || effect.mode !== "fullReduction") continue
            if (!matches(board, pid, source, effect, level, cardData, keyword)) continue
            noteCoverage(effect, "accelCostMod")
            return true
        }
    }
    return false
}

function oppNormalReserveOf(board: Board, pid: PlayerId): number {
    const opp = board.players[pid === "p1" ? "p2" : "p1"]
    return opp.reserve - (opp.soulCore?.zone === "reserve" ? 1 : 0)
}

export function changePayFromOppReserveKey(cardData: CardData, effectId: string): string {
    return cardData.name + effectId.slice(effectId.lastIndexOf("-e"))
}

// 【チェンジ】使用時に相手リザーブの通常コアを支払いに充てられる効果（FCB07-18・CB07-X03）
export function changePayFromOppReserveEffect(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
): Extract<EffectDef, { kind: "changePayFromOppReserve" }> | undefined {
    for (const effect of cardData.effects) {
        if (effect.kind !== "changePayFromOppReserve") continue
        if (board.phase !== effect.phaseTurn.phase) continue
        if (effect.phaseTurn.turn === "own" && board.turnPlayer !== pid) continue
        if (effect.phaseTurn.turn === "opponent" && board.turnPlayer === pid) continue
        if (board.players[pid].onceByNameUsed?.[changePayFromOppReserveKey(cardData, effect.id)] === board.turn) continue
        return effect
    }
    return undefined
}

// 【チェンジ】コストに相手リザーブから充当できる通常コアの上限（効果が無効なら 0）
export function changeOppReservePayAllowance(board: Board, pid: PlayerId, cardData: CardData): number {
    const effect = changePayFromOppReserveEffect(board, pid, cardData)
    if (!effect) return 0
    noteCoverage(effect, "changePayFromOppReserve")
    return Math.max(0, oppNormalReserveOf(board, pid))
}

export function validateChangeOppReserve(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    maxPayableCost: number,
    oppReserveCores: number | undefined,
): string | null {
    if (oppReserveCores === undefined || oppReserveCores === 0) return null
    if (!Number.isInteger(oppReserveCores) || oppReserveCores < 0) return "相手のリザーブから支払うコア数の指定が不正です"
    if (!changePayFromOppReserveEffect(board, pid, cardData)) return "相手のリザーブのコアでコストを支払える効果がありません"
    if (oppReserveCores > oppNormalReserveOf(board, pid)) return "相手のリザーブの[ソウルコア]以外のコアが足りません"
    if (oppReserveCores > maxPayableCost) return "相手のリザーブのコアはコスト以上に支払えません"
    return null
}

// validateUseHandAbility と runChangeUse が同じ値を使う。明示指定があればその値（上限クランプ）、
// 省略時は自分のコアで不足する分だけ相手リザーブの通常コアをコストの上限まで充当する
export function changeOppReservePayAmount(
    board: Board,
    pid: PlayerId,
    cardData: CardData,
    maxPayableCost: number,
    paySources: PaySource[] | undefined,
    reserveSoulUsed: boolean,
    oppReserveCores: number | undefined,
): number {
    if (maxPayableCost <= 0) return 0
    const allowance = changeOppReservePayAllowance(board, pid, cardData)
    if (allowance <= 0) return 0
    const cap = Math.min(maxPayableCost, allowance)
    if (oppReserveCores !== undefined) return Math.min(Math.max(0, oppReserveCores), cap)
    const player = board.players[pid]
    const usableReserve = reserveSoulUsed ? player.reserve : player.reserve - (player.soulCore?.zone === "reserve" ? 1 : 0)
    const fromSources = (paySources ?? []).reduce((sum, s) => sum + Math.max(0, s.count), 0)
    const shortfall = Math.max(0, maxPayableCost - (usableReserve + fromSources))
    return Math.min(shortfall, cap)
}
