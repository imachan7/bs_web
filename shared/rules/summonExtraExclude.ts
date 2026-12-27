// 概念: 召喚の追加コストでトラッシュからゲームから除外する枚数の数え方（kind:"summonExtraExclude"・kind:"trashExcludeCountAs"：CB06-041・CB08-021）。
// サーバーと画面（exReductionSelect の extraExclude）で同じ判定・数え方を共有する
import type { CardData, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { matchesPick } from "./cardPick"

// sourceCard の効果で targetCardId をトラッシュから除外するとき、最大何枚分として扱えるか（通常は1、CB08-021 がトラッシュにあれば対象は2）
export function trashExcludeWeight(board: Board, pid: PlayerId, sourceCard: CardData, targetCardId: string): number {
    let weight = 1
    for (const trashCardId of board.players[pid].trashCards) {
        for (const effect of card(trashCardId).effects) {
            if (effect.kind !== "trashExcludeCountAs") continue
            if (effect.zone !== "trash" || sourceCard.name !== effect.sourceName) continue
            if (!matchesPick(targetCardId, effect.pick, undefined, sourceCard.cardId, board, pid)) continue
            if (effect.countAs > weight) {
                weight = effect.countAs
                noteCoverage(effect, "trashExcludeCountAs")
            }
        }
    }
    return weight
}

// 各カードは1枚分または weight 枚分として数えられる（「2枚分としても扱う」：CB08-021）。
// ちょうど target 枚分に届く組み合わせがあるかを判定する（例：2枚分×7枚＝14は、うち1枚を1枚分と数えれば13に届くので true）
export function weightsReachTarget(weights: readonly number[], target: number): boolean {
    if (weights.length > target) return false
    let maxSum = 0
    for (const w of weights) maxSum += w
    if (maxSum < target) return false
    if (weights.every((w) => w <= 2)) return true
    let reachable = new Set<number>([0])
    for (const w of weights) {
        const next = new Set<number>()
        for (const s of reachable) {
            if (s + 1 <= target) next.add(s + 1)
            if (w > 1 && s + w <= target) next.add(s + w)
        }
        reachable = next
    }
    return reachable.has(target)
}

function weightsOfIndices(board: Board, pid: PlayerId, sourceCard: CardData, trashIndices: readonly number[]): number[] {
    const trash = board.players[pid].trashCards
    return trashIndices.map((i) => {
        const id = trash[i]
        return id !== undefined ? trashExcludeWeight(board, pid, sourceCard, id) : 1
    })
}

// 選んだトラッシュのカード群を、最大枚数分（2枚分扱い込み）で数えた合計
export function extraExcludeCountSum(board: Board, pid: PlayerId, sourceCard: CardData, trashIndices: readonly number[]): number {
    let sum = 0
    for (const w of weightsOfIndices(board, pid, sourceCard, trashIndices)) sum += w
    return sum
}

// 選んだトラッシュのカード群が、requiredCount 枚分の除外を満たすか
export function extraExcludeSatisfies(
    board: Board,
    pid: PlayerId,
    sourceCard: CardData,
    trashIndices: readonly number[],
    requiredCount: number,
): boolean {
    return weightsReachTarget(weightsOfIndices(board, pid, sourceCard, trashIndices), requiredCount)
}

// 画面表示用の「X/13枚」の数（2枚分扱い込みで数え、必要枚数をちょうど満たしていれば上限の requiredCount に丸める）
export function extraExcludeDisplayCount(
    board: Board,
    pid: PlayerId,
    sourceCard: CardData,
    pickedIndices: readonly number[],
    requiredCount: number,
): number {
    const raw = extraExcludeCountSum(board, pid, sourceCard, pickedIndices)
    return pickedIndices.length <= requiredCount && raw >= requiredCount ? requiredCount : raw
}

// 候補すべてを除外せずに済む（選ぶ余地がある）か。どの1枚を外しても必要枚数に届かないときは false（全除外が確定）
export function extraExcludeHasChoice(
    board: Board,
    pid: PlayerId,
    sourceCard: CardData,
    eligible: readonly number[],
    requiredCount: number,
): boolean {
    if (eligible.length === 0) return false
    const weights = weightsOfIndices(board, pid, sourceCard, eligible)
    let total = 0
    let minW = Infinity
    for (const w of weights) {
        total += w
        if (w < minW) minW = w
    }
    return total >= requiredCount && total - minW >= requiredCount
}

// AI・非対話用の自動選択：2枚分扱いのカードを優先して少ない枚数で済ませる（同じ重みならトラッシュ末尾から）
export function pickAutoSummonExtraExclude(
    board: Board,
    pid: PlayerId,
    sourceCard: CardData,
    eligible: readonly number[],
    requiredCount: number,
): number[] | null {
    const trash = board.players[pid].trashCards
    const weighted = eligible.map((idx) => ({
        idx,
        weight: trash[idx] !== undefined ? trashExcludeWeight(board, pid, sourceCard, trash[idx]!) : 1,
    }))
    weighted.sort((a, b) => b.weight - a.weight || b.idx - a.idx)
    const picked: number[] = []
    const pickedWeights: number[] = []
    let sum = 0
    for (const item of weighted) {
        if (sum >= requiredCount) break
        picked.push(item.idx)
        pickedWeights.push(item.weight)
        sum += item.weight
    }
    if (!weightsReachTarget(pickedWeights, requiredCount)) return null
    return picked.sort((a, b) => a - b)
}
