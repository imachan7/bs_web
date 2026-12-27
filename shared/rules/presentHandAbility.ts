// 手札のカードを提示して解決する handActivated（cost:{present:true}。FC5-1【アーマー進化】・【ジョグレス進化】）の
// 事前成立判定。サーバー（validateUseHandAbility）と画面（handUsageOptions）が同じ関数を読む。
// Q1160・Q1161・Q1163：手札に戻すスピリットのコアはリザーブへ戻り召喚に使えるが、戻した後に
// 召喚コスト＋Lv1維持コア（および追加コスト）を払えない／召喚が禁止されているなら宣言自体ができない。
import type { EffectDef, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card as cardDataOf } from "../cardDb"
import { costRemovalAllowedOn, costSpendableField } from "./coreGate"
import { isEffectPayPaid, resolveEffectPay } from "./effectPay"
import { summonDenial } from "./summonGate"
import { summonMinCores } from "./summonLevelCost"
import { summonVoidToll } from "./summonToll"
import { ownSideBounceCandidates } from "./targetCandidates"

export function presentHandAbilityDenial(
    board: Board,
    pid: PlayerId,
    cardId: string,
    effect: Extract<EffectDef, { kind: "handActivated" }>,
): string | null {
    const action = effect.action
    // 「戻すことで、召喚する」以外の形はまだ判定できないので、使わせない（判定を足してからデータを書く）
    const unsupported = "この効果は使用できません"
    if (action.type !== "pay") return unsupported
    const cost = action.cost
    const thenAct = action.then
    if (
        cost.type !== "return" ||
        cost.to !== "hand" ||
        cost.side !== "own" ||
        thenAct.type !== "moveCards" ||
        thenAct.from !== "hand" ||
        thenAct.dest !== "summon"
    ) {
        return unsupported
    }

    const returnCount = typeof cost.count === "number" ? cost.count : 1
    const candidates = ownSideBounceCandidates(board, pid, undefined, (cost.filter ?? {}) as unknown as ResolvedTargetFilter, "hand")
    if (candidates.length < returnCount) return "手札に戻せるスピリットが足りません"

    const card = cardDataOf(cardId)
    const paid = isEffectPayPaid(thenAct.pay)
    const deny = summonDenial(
        board,
        {
            pid,
            cardId,
            from: "hand",
            cause: "effect",
            ...(paid ? { paid: true as const } : {}),
            ...("ignoreSummonCondition" in thenAct && thenAct.ignoreSummonCondition ? { ignoreCondition: true as const } : {}),
        },
        { pid, colors: card.colors, type: "spirit" },
    )
    if (deny) return deny

    // 戻したスピリットの上のコアはすべてリザーブへ行くため、戻す前から支払い元に使えた分との差だけ可処分コアが増える
    const minCores = summonMinCores(board, pid, card)
    const payRes = resolveEffectPay(board, pid, card, thenAct.pay, {
        fromHand: true,
        effectSummon: true,
        effectSourceColors: card.colors,
    })
    const voidToll = summonVoidToll(board, card, pid)
    const totalNeed = minCores + payRes.cost + voidToll

    const gains = candidates
        .map((s) => s.cores - costRemovalAllowedOn(board, pid, s))
        .sort((a, b) => b - a)
    let maxGain = 0
    for (let i = 0; i < returnCount; i++) maxGain += gains[i] ?? 0

    const baseAvailable = board.players[pid].reserve + costSpendableField(board, pid)
    if (baseAvailable + maxGain < totalNeed) return "召喚に必要なコアが足りません"

    return null
}
