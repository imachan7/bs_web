// N7（BS39-045 持国天将シュトラ）：効果によるアルティメット召喚時の追加コスト
// （コスト maxCost 以下の持ち主のアルティメット1体をデッキの下に戻す）の選択待ちと実行。
import type { CardData, CardInstance, EffectAction, GameState, PlayerId } from "../type"
import type { EffectUltimateSummonTollChoice } from "../types/summonAction"
import { effectUltimateSummonTollCandidates, effectUltimateSummonTollRequirements } from "../../../shared/rules/effectUltimateSummonToll"
import { returnSpiritToDeckBottom } from "./bounce"
import { suspend } from "./GameState"

export type { EffectUltimateSummonTollChoice }

// 残りの要件をすべて重複なく満たせるか（複数体並んだときの候補絞り込み用）
function canSatisfyRemaining(
    state: GameState,
    pid: PlayerId,
    reqs: readonly { maxCost: number }[],
    startIdx: number,
    used: Set<string>,
): boolean {
    for (let i = startIdx; i < reqs.length; i++) {
        const cand = effectUltimateSummonTollCandidates(state, pid, reqs[i]!.maxCost, used)[0]
        if (cand === undefined) return false
        used.add(cand.instanceId)
    }
    return true
}

// 対話ありで戻すアルティメットの候補が2体以上あるとき、どれをデッキの下に戻すか選ばせる
export function askEffectUltimateSummonTollChoice(
    state: GameState,
    pid: PlayerId,
    cardData: CardData,
    buildResume: (choice: EffectUltimateSummonTollChoice) => EffectAction,
    selfInstanceId: string | null,
    prevChoice?: EffectUltimateSummonTollChoice,
): boolean {
    if (cardData.type !== "ultimate" || !state.interactiveTargets) return false
    const reqs = effectUltimateSummonTollRequirements(state)
    if (reqs.length === 0) return false
    const chosen = [...(prevChoice?.instanceIds ?? [])]
    for (let i = chosen.length; i < reqs.length; i++) {
        const req = reqs[i]!
        const used = new Set(chosen)
        const candidates = effectUltimateSummonTollCandidates(state, pid, req.maxCost, used).filter((u) => {
            const nextUsed = new Set(used)
            nextUsed.add(u.instanceId)
            return canSatisfyRemaining(state, pid, reqs, i + 1, nextUsed)
        })
        if (candidates.length === 0) return false
        if (candidates.length === 1) {
            chosen.push(candidates[0]!.instanceId)
            continue
        }
        suspend(state, {
            pid,
            kind: "target",
            prompt: `${cardData.name}を召喚するため、デッキの下に戻すコスト${req.maxCost}以下の自分のアルティメットを選んでください`,
            candidates: candidates.map((u) => u.instanceId),
            optional: false,
            action: buildResume({ instanceIds: chosen, askingIndex: i }),
            selfInstanceId,
        })
        return true
    }
    return false
}

// 選択待ちからの再開で、選んだ instanceId を choice に足す
export function resolveAskedEffectUltimateSummonTollChoice(
    state: GameState,
    pid: PlayerId,
    cardData: CardData,
    choice: EffectUltimateSummonTollChoice | undefined,
    targetInstanceId: string | undefined,
): EffectUltimateSummonTollChoice | undefined {
    if (choice === undefined || choice.askingIndex === undefined) return choice
    if (cardData.type !== "ultimate") return undefined
    const reqs = effectUltimateSummonTollRequirements(state)
    const req = reqs[choice.askingIndex]
    if (req === undefined) return { instanceIds: choice.instanceIds }
    const used = new Set(choice.instanceIds)
    const candidates = effectUltimateSummonTollCandidates(state, pid, req.maxCost, used)
    if (targetInstanceId !== undefined && candidates.some((u) => u.instanceId === targetInstanceId)) {
        return { instanceIds: [...choice.instanceIds, targetInstanceId] }
    }
    return { instanceIds: choice.instanceIds }
}

// 召喚確定直前に呼ぶクロージャを返す（paySummonConditionIgnoreByExhaust と同型）。
// 候補は宣言時点で掴み、召喚が成立する直前にデッキの下へ戻す
export function payEffectUltimateSummonToll(
    state: GameState,
    pid: PlayerId,
    cardData: CardData,
    choice?: EffectUltimateSummonTollChoice,
): () => void {
    if (cardData.type !== "ultimate") return () => {}
    const reqs = effectUltimateSummonTollRequirements(state)
    if (reqs.length === 0) return () => {}
    const used = new Set<string>()
    const picks: { inst: CardInstance; sourceName: string }[] = []
    for (let i = 0; i < reqs.length; i++) {
        const req = reqs[i]!
        const candidates = effectUltimateSummonTollCandidates(state, pid, req.maxCost, used)
        const preferredId = choice?.instanceIds[i]
        const chosen = candidates.find((u) => u.instanceId === preferredId) ?? candidates[0]
        if (chosen === undefined) continue
        used.add(chosen.instanceId)
        picks.push({ inst: chosen, sourceName: req.sourceName })
    }
    return () => {
        for (const { inst, sourceName } of picks) {
            if (!state.players[pid].field.ultimates.includes(inst)) continue
            returnSpiritToDeckBottom(state, pid, inst, sourceName)
        }
    }
}
