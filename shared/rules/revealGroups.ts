// 手札の複数グループ公開（FC1-1：revealHandGroups）と『煌臨時』発揮前オープン（FC1-6：beforeOnKourinOpen）の共通判定。
// 1枚のカードは1つの指定の分にだけ数える（Q12852・CB01_PARTS.md「決まったこと」）。
// グループ一致の割り当て判定（二部マッチング）と発生源の検索をここ1か所に集約する。
import type { Board } from "../board"
import type { CardInstance, CardPick, EffectAction, EffectDef, PlayerId } from "../../server/src/type"
import { card } from "../cardDb"
import { zoneCardCostAs } from "../cost"
import { matchesPick } from "./cardPick"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"
import { matchesTarget } from "./targetFilter"

export type BeforeOnKourinOpenEntry = Extract<EffectDef, { kind: "beforeOnKourinOpen" }>

// EffectAction の木から revealHandGroups.groups をすべて取り出す（無ければ空配列）
export function extractRevealHandGroups(action: EffectAction): CardPick[] {
    if (action.type === "revealHandGroups") return [...action.groups]
    if (action.type === "sequence" || action.type === "simultaneous") {
        return action.actions.flatMap(extractRevealHandGroups)
    }
    if (action.type === "if") {
        return [...extractRevealHandGroups(action.then), ...(action.else !== undefined ? extractRevealHandGroups(action.else) : [])]
    }
    if (action.type === "pay") {
        return [...extractRevealHandGroups(action.cost), ...extractRevealHandGroups(action.then)]
    }
    if (action.type === "chooseActionMode") {
        return action.modes.flatMap((m) => m.actions.flatMap(extractRevealHandGroups))
    }
    return []
}

// 各カードが groups のどの添字に一致するかを返す
export function cardMatchingGroupIndices(
    board: Board,
    ownerPid: PlayerId,
    cardIds: string[],
    groups: CardPick[],
    zone?: "hand",
    selfCardId?: string,
): number[][] {
    if (groups.length === 0) return cardIds.map(() => [])
    return cardIds.map((id) => {
        const costOverride = zone === "hand" ? zoneCardCostAs(board, ownerPid, card(id), "hand") : undefined
        const matched: number[] = []
        for (let g = 0; g < groups.length; g++) {
            if (matchesPick(id, groups[g], costOverride, selfCardId, board, ownerPid)) matched.push(g)
        }
        return matched
    })
}

// chosen の各カードに互いに異なるグループ番号を1つずつ割り当てられるか（二部マッチング）
export function canAssignCardsToGroups(cardGroups: number[][], chosen: number[]): boolean {
    const used = new Set<number>()
    const dfs = (pos: number): boolean => {
        if (pos === chosen.length) return true
        const idx = chosen[pos]!
        const gs = cardGroups[idx]
        if (!gs || gs.length === 0) return false
        for (const g of gs) {
            if (used.has(g)) continue
            used.add(g)
            if (dfs(pos + 1)) return true
            used.delete(g)
        }
        return false
    }
    return dfs(0)
}

// 非対話用：最大枚数となるカードの添字列を返す（元の並び順を保つ）
export function maxMatchingCardsForGroups(cardGroups: number[][]): number[] {
    const matchGroupToCard = new Map<number, number>()
    const augment = (cardIdx: number, visited: Set<number>): boolean => {
        for (const g of cardGroups[cardIdx] ?? []) {
            if (visited.has(g)) continue
            visited.add(g)
            const prev = matchGroupToCard.get(g)
            if (prev === undefined || augment(prev, visited)) {
                matchGroupToCard.set(g, cardIdx)
                return true
            }
        }
        return false
    }
    for (let i = 0; i < cardGroups.length; i++) {
        if ((cardGroups[i]?.length ?? 0) === 0) continue
        augment(i, new Set())
    }
    return [...matchGroupToCard.values()].sort((a, b) => a - b)
}

// 対話トグル選択用（FC1-1）：既に選択中の添字（解除可能）＋追加しても割り当て可能な未選択の添字
export function selectableIndicesForGroups(cardGroups: number[][], chosen: number[]): number[] {
    const chosenSet = new Set(chosen)
    const out: number[] = []
    for (let i = 0; i < cardGroups.length; i++) {
        if (chosenSet.has(i)) {
            out.push(i)
            continue
        }
        if ((cardGroups[i]?.length ?? 0) === 0) continue
        if (canAssignCardsToGroups(cardGroups, [...chosen, i])) out.push(i)
    }
    return out
}

// 1枚ずつ追加選択用（FC1-6）：未選択かつ追加しても割り当て可能な添字
export function additionalCandidatesForGroups(cardGroups: number[][], chosen: number[]): number[] {
    const chosenSet = new Set(chosen)
    const out: number[] = []
    for (let i = 0; i < cardGroups.length; i++) {
        if (chosenSet.has(i)) continue
        if ((cardGroups[i]?.length ?? 0) === 0) continue
        if (canAssignCardsToGroups(cardGroups, [...chosen, i])) out.push(i)
    }
    return out
}

// 場の beforeOnKourinOpen の発生源のうち、ステップ・ターン・対象スピリットの条件を満たすものをすべて返す
export function findBeforeOnKourinOpenSources(
    board: Board,
    ownerPid: PlayerId,
    kourinInst: CardInstance,
): { source: CardInstance; effect: BeforeOnKourinOpenEntry }[] {
    const out: { source: CardInstance; effect: BeforeOnKourinOpenEntry }[] = []
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        for (const e of card(source.cardId).effects) {
            if (e.kind !== "beforeOnKourinOpen") continue
            if (!entryActive(board, ownerPid, source, e, level)) continue
            if (e.phaseTurn.phase !== board.phase) continue
            if (e.phaseTurn.turn === "own" && board.turnPlayer !== ownerPid) continue
            if (e.phaseTurn.turn === "opponent" && board.turnPlayer === ownerPid) continue
            if (!matchesTarget(board, ownerPid, kourinInst, e.subjectFilter, source.instanceId)) continue
            out.push({ source, effect: e })
        }
    }
    return out
}
