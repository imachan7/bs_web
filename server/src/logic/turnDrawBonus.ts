// F54A-15（BS54-X03・Q8551・Q8554）：このターンの間、条件に合う自分のスピリットの効果ドローを1効果1回だけ+N枚する権利の管理
import type { CardInstance, CardType, GameState, PlayerId } from "../type"
import type { ActionHandler } from "./actions/types"
import { getCard, log } from "./GameState"
import { cardHasFamily, instColors, isOnlyColor, matchesFamilyFilter } from "../../../shared/rules"

export const registerTurnDrawBonusHandler: ActionHandler<"registerTurnDrawBonus"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    const list = (player.turnEffectDrawBonuses ??= [])
    list.push({
        amount: action.amount,
        sourceFilter: action.sourceFilter,
        sourceType: action.sourceType,
        oncePerEffect: action.oncePerEffect,
        optional: action.optional,
        sourceName,
    })
    log(state, `${sourceName}：このターンの間、条件に合う自分のスピリットの効果ドローを1度だけ+${action.amount}枚できる。`)
}

export interface TurnDrawBonusMatch {
    index: number
    amount: number
    optional: boolean
    sourceName: string
}

// 今のドローに使えるターン中ドロー追加権利の先頭を返す（1効果1回の制限済み・条件不一致なら null）
export function findMatchingTurnDrawBonus(
    state: GameState,
    pid: PlayerId,
    source: { srcType: CardType | undefined; self: CardInstance | null; sourceCardId: string | undefined },
): TurnDrawBonusMatch | null {
    const player = state.players[pid]
    const list = player.turnEffectDrawBonuses
    if (list === undefined || list.length === 0) return null
    const effectId = state.currentEffectSource?.effectId
    if (effectId !== undefined && (player.turnEffectDrawBonusUsedEffectIds ?? []).includes(effectId)) return null
    for (let i = 0; i < list.length; i++) {
        const entry = list[i]!
        if (source.srcType !== entry.sourceType) continue
        if (source.self !== null) {
            if (!matchesFamilyFilter(state, pid, source.self, entry.sourceFilter.family)) continue
            if (!isOnlyColor(instColors(source.self), entry.sourceFilter.onlyColor)) continue
        } else if (source.sourceCardId !== undefined) {
            const c = getCard(source.sourceCardId)
            if (!cardHasFamily(state, pid, c, entry.sourceFilter.family)) continue
            if (!isOnlyColor(c.colors, entry.sourceFilter.onlyColor)) continue
        } else {
            continue
        }
        return { index: i, amount: entry.amount, optional: entry.optional, sourceName: entry.sourceName }
    }
    return null
}

// マッチした権利を消費し、同一効果への2回目適用を塞ぐ（Q8551・Q8554）
export function consumeTurnDrawBonus(state: GameState, pid: PlayerId, match: TurnDrawBonusMatch): number {
    const player = state.players[pid]
    const list = player.turnEffectDrawBonuses
    if (list === undefined || list[match.index] === undefined) return 0
    list.splice(match.index, 1)
    if (list.length === 0) delete player.turnEffectDrawBonuses
    const effectId = state.currentEffectSource?.effectId
    if (effectId !== undefined) {
        const used = (player.turnEffectDrawBonusUsedEffectIds ??= [])
        if (!used.includes(effectId)) used.push(effectId)
    }
    log(state, `${match.sourceName}の効果でドロー枚数を+${match.amount}枚する。`)
    return match.amount
}

export default {
    registerTurnDrawBonus: registerTurnDrawBonusHandler,
}
