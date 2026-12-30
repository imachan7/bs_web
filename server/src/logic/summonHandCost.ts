// 召喚の追加コストとして手札のカードを払う（kind:"summonExtraDiscard"。dest:"exclude" はゲームから除外＝破棄ではない。省略は破棄）
import { noteCoverage } from "../../../shared/coverage"
import type { CardData, EffectAction, GameState, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"
import { queueHandReduced } from "./fieldEventTriggers"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"

export function summonHandCostNeed(card: CardData): { count: number; cardType?: CardData["type"]; exclude: boolean } | null {
    const extra = card.effects.find((e) => e.kind === "summonExtraDiscard")
    if (extra === undefined || extra.kind !== "summonExtraDiscard") return null
    return { count: extra.count, exclude: extra.dest === "exclude", ...(extra.cardType !== undefined ? { cardType: extra.cardType } : {}) }
}

export function summonHandCostCandidates(state: GameState, pid: PlayerId, card: CardData): number[] {
    const need = summonHandCostNeed(card)
    if (need === null) return []
    return state.players[pid].hand.flatMap((id, i) => (need.cardType === undefined || getCard(id).type === need.cardType ? [i] : []))
}

// 手札から抜き終えたカードを、追加コストの行き先へ置く
export function putSummonExtraCost(state: GameState, pid: PlayerId, card: CardData, ids: string[]): void {
    if (ids.length === 0) return
    const player = state.players[pid]
    noteCoverage(card.effects.find((e) => e.kind === "summonExtraDiscard"), "summonExtraDiscard")
    const exclude = summonHandCostNeed(card)?.exclude === true
    const names = ids.map((id) => getCard(id).name).join("、")
    if (exclude) player.excludedCards.push(...ids)
    else player.trashCards.push(...ids)
    log(state, `${player.name}は召喚の追加コストとして手札の${names}を${exclude ? "ゲームから除外した" : "破棄した"}。`)
    // 効果文に書かれた「召喚するとき、手札を破棄する」は効果による破棄（「〜を破棄することで」と同じ。#2196）
    if (!exclude) notifyCardsPutToTrashByEffect(state, pid, ids.map((cardId) => ({ cardId, from: "hand" as const })))
}

// 効果による召喚の支払い。indices 省略時は条件に合う手札の末尾から選ぶ
export function applySummonHandCost(state: GameState, pid: PlayerId, card: CardData, indices?: readonly number[]): void {
    const need = summonHandCostNeed(card)
    if (need === null) return
    const hand = state.players[pid].hand
    const picked = indices ?? summonHandCostCandidates(state, pid, card).slice(-need.count)
    const ids = [...picked].sort((a, b) => b - a).flatMap((i) => hand.splice(i, 1))
    queueHandReduced(state, pid, ids.length)
    putSummonExtraCost(state, pid, card, ids)
}

// 効果による召喚で、払う手札に選ぶ余地があれば1枚ずつ選ばせる
export function askSummonHandCostChoice(
    state: GameState,
    pid: PlayerId,
    card: CardData,
    buildResume: (picked: number[]) => EffectAction,
    picked?: readonly number[],
): { status: "asked" } | { status: "ready"; indices: number[] } {
    const need = summonHandCostNeed(card)
    if (need === null) return { status: "ready", indices: [] }
    const candidates = summonHandCostCandidates(state, pid, card)
    // picked はクライアントの操作にも載るので、候補に無いものは捨てる
    const chosen = [...new Set(picked ?? [])].filter((i) => candidates.includes(i)).slice(0, need.count)
    const remaining = candidates.filter((i) => !chosen.includes(i))
    const needMore = need.count - chosen.length
    const distinct = new Set(remaining.map((i) => state.players[pid].hand[i])).size
    if (needMore <= 0) return { status: "ready", indices: chosen }
    if (!state.interactiveTargets || distinct <= 1 || remaining.length <= needMore) {
        return { status: "ready", indices: [...chosen, ...remaining.slice(-needMore)] }
    }
    suspend(state, {
        pid,
        kind: "card",
        cardZone: "hand",
        candidates: [],
        prompt: `${card.name}の召喚：${need.exclude ? "ゲームから除外" : "破棄"}する手札のカードを選んでください（${chosen.length}/${need.count}枚）`,
        cardIndices: remaining,
        optional: false,
        action: buildResume(chosen),
        selfInstanceId: null,
    })
    return { status: "asked" }
}
