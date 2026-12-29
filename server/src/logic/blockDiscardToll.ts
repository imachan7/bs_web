// ブロックの追加コスト（blockCost の discardHand・discardMagic）の選択待ちと破棄の解決（#1719）
import { battleSides, findCombatant, isMagicCard, timedContentsOn } from "../../../shared/rules"
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"
import { notifyCardsPutToTrashByEffect } from "./zones/putToTrash"

type BlockDiscardKind = "discardHand" | "discardMagic"

function collectBlockDiscardTolls(state: GameState, pid: PlayerId, declaredBlockers: CardInstance[]): BlockDiscardKind[] {
    if (!state.battle) return []
    const { attackerPid } = battleSides(state)
    const out: BlockDiscardKind[] = []
    for (const _declared of declaredBlockers) {
        const costAttacker = findCombatant(state.players[attackerPid], state.battle.attackerInstanceId)
        for (const c of costAttacker ? timedContentsOn(state, costAttacker) : []) {
            if (c.type !== "blockCost") continue
            if (c.cost !== "discardHand" && c.cost !== "discardMagic") continue
            for (let i = 0; i < c.count; i++) out.push(c.cost)
        }
    }
    return out
}

function discardCandidates(state: GameState, pid: PlayerId, kind: BlockDiscardKind, picked: number[]): number[] {
    const hand = state.players[pid].hand
    const out: number[] = []
    for (let i = 0; i < hand.length; i++) {
        if (picked.includes(i)) continue
        if (kind === "discardHand" || isMagicCard(getCard(hand[i]!), "hand", state, pid)) out.push(i)
    }
    return out
}

// 対話時に、ブロックの追加コストで破棄する手札を選ぶ余地があれば選択待ちを立てて true を返す。
// 選ぶ余地が無い（候補数 <= 残りの必要枚数）ときは聞かずに pickedHandIndices へ自動で詰めて次へ進む
export function askBlockDiscardIfNeeded(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    directed: boolean,
    coBlockerInstanceId: string | undefined,
    declaredBlockers: CardInstance[],
    soulAnswers: boolean[],
    pickedHandIndices: number[],
): boolean {
    if (!state.interactiveTargets) return false
    const tolls = collectBlockDiscardTolls(state, pid, declaredBlockers)
    for (let i = pickedHandIndices.length; i < tolls.length; i++) {
        const kind = tolls[i]!
        const candidates = discardCandidates(state, pid, kind, pickedHandIndices)
        if (candidates.length === 0) break
        const need = kind === "discardMagic"
            ? tolls.slice(i).filter((k) => k === "discardMagic").length
            : tolls.length - i
        if (candidates.length <= need) {
            pickedHandIndices.push(candidates[0]!)
            continue
        }
        const label = kind === "discardMagic" ? "マジックカード" : "手札"
        const prompt = tolls.length > 1
            ? `ブロックのコストとして破棄する${label}を選んでください（${String(i + 1)}/${String(tolls.length)}枚目）`
            : `ブロックのコストとして破棄する${label}を選んでください`
        suspend(state, {
            pid,
            kind: "card",
            cardZone: "hand",
            cardIndices: candidates,
            prompt,
            candidates: [],
            optional: false,
            blockDiscardPick: {
                blockerPid: pid,
                instanceId,
                directed,
                ...(coBlockerInstanceId !== undefined ? { coBlockerInstanceId } : {}),
                soulAnswers,
                pickedHandIndices: [...pickedHandIndices],
            },
            action: { type: "noop" },
            selfInstanceId: instanceId,
        })
        return true
    }
    return false
}

// 選んだ（または非対話で自動決定した）手札をまとめて破棄する。元のインデックスがずれないよう降順で抜く
export function applyBlockDiscardTolls(
    state: GameState,
    pid: PlayerId,
    declaredBlockers: CardInstance[],
    pickedHandIndices?: number[],
): void {
    const tolls = collectBlockDiscardTolls(state, pid, declaredBlockers)
    if (tolls.length === 0) return
    const blockerPlayer = state.players[pid]
    const indices = pickedHandIndices ? [...pickedHandIndices] : []
    for (let i = indices.length; i < tolls.length; i++) {
        const candidates = discardCandidates(state, pid, tolls[i]!, indices)
        if (candidates.length === 0) break
        indices.push(candidates[0]!)
    }
    const valid = indices.filter((idx) => blockerPlayer.hand[idx] !== undefined)
    const discardedIds: string[] = []
    for (const idx of valid) {
        const cardId = blockerPlayer.hand[idx]!
        blockerPlayer.trashCards.push(cardId)
        discardedIds.push(cardId)
        log(state, `${blockerPlayer.name}はブロックのため手札の${getCard(cardId).name}を破棄した。`)
    }
    for (const idx of [...valid].sort((a, b) => b - a)) {
        blockerPlayer.hand.splice(idx, 1)
    }
    notifyCardsPutToTrashByEffect(state, pid, discardedIds.map((cardId) => ({ cardId, from: "hand" as const })))
}
