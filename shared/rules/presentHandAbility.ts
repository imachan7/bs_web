// 手札のカードを提示して解決する handActivated（cost:{present:true}。FC5-1【アーマー進化】・【ジョグレス進化】）の
// 事前成立判定。サーバー（validateUseHandAbility）と画面（handUsageOptions）が同じ関数を読む。
// Q1160・Q1161・Q1163：手札に戻すスピリットのコアはリザーブへ戻り召喚に使えるが、戻した後に
// 召喚コスト＋Lv1維持コア（および追加コスト）を払えない／召喚が禁止されているなら宣言自体ができない。
import type { CardInstance, EffectAction, EffectDef, MoveCardsAction, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { card as cardDataOf } from "../cardDb"
import { costRemovalAllowedOn, costSpendableField } from "./coreGate"
import { isEffectPayPaid, resolveEffectPay } from "./effectPay"
import { handGainDenial } from "./handGate"
import { armorShinkaSubstituteSources } from "./onstage"
import { moveCardCandidatesShared } from "./payMoveCards"
import { summonDenial } from "./summonGate"
import { summonMinCores } from "./summonLevelCost"
import { suppressionContextFromEffect } from "./summonSuppression"
import { summonVoidToll, voidTollPayable } from "./summonToll"
import { ownSideBounceCandidates } from "./targetCandidates"
import { cantBounceActive } from "./constraints"
import { pierces } from "./pierce"
import { boardResistanceAgainst } from "./resistance"
import { fieldCandidates, matchesTarget } from "./targetFilter"
import { isTrashWaiting } from "./waiting"

// 「自分のスピリットを手札に戻して召喚する」（【アーマー進化】・【ジョグレス進化】等）について、
// コアが足りるかの計算を1か所にまとめる（presentHandAbilityDenial と tryArmorShinkaSubstitute が共通で読む）
export function returnSummonAffordability(
    board: Board,
    pid: PlayerId,
    cardId: string,
    cost: { count?: number | "all" | "any"; filter?: unknown },
    thenAct: Extract<EffectAction, { type: "moveCards"; dest: "summon" | "summonOrPlace" }>,
    allowSubstitute: boolean,
): { canReturn: boolean; canSubstitute: boolean; returnAffordable: boolean; subAffordable: boolean; sources: CardInstance[] } {
    const card = cardDataOf(cardId)
    const paid = isEffectPayPaid(thenAct.pay)
    const returnCount = typeof cost.count === "number" ? cost.count : 1
    const candidates = ownSideBounceCandidates(board, pid, undefined, (cost.filter ?? {}) as unknown as ResolvedTargetFilter, "hand")
    const sources = allowSubstitute ? armorShinkaSubstituteSources(board, pid) : []
    const canReturn = candidates.length >= returnCount
    const canSubstitute = sources.length > 0

    const suppCtx = suppressionContextFromEffect(pid, paid, card, thenAct.summonedBy, { pid, colors: card.colors, type: "spirit" })
    const minCores = summonMinCores(board, pid, card)
    const payRes = resolveEffectPay(board, pid, card, thenAct.pay, {
        fromHand: true,
        effectSummon: true,
        effectSourceColors: card.colors,
        summonSuppression: suppCtx,
    })
    const voidToll = summonVoidToll(board, card, pid, suppCtx)
    const totalNeed = minCores + payRes.cost + voidToll

    // 戻したスピリットの上のコアはすべてリザーブへ行くため、戻す前から支払い元に使えた分との差だけ可処分コアが増える
    const gains = candidates
        .map((s) => s.cores - costRemovalAllowedOn(board, pid, s))
        .sort((a, b) => b - a)
    let maxGain = 0
    for (let i = 0; i < returnCount; i++) maxGain += gains[i] ?? 0

    const baseAvailable = board.players[pid].reserve + costSpendableField(board, pid)
    // 疲労で代える側（D-3 Q23761）はスピリットを戻さないためコア増分は 0
    return {
        canReturn,
        canSubstitute,
        // 戻したスピリットのコアもリザーブへ来るので、通行料に使える
        returnAffordable: canReturn && voidTollPayable(board, pid, Math.max(0, voidToll - maxGain)) && baseAvailable + maxGain >= totalNeed,
        subAffordable: canSubstitute && voidTollPayable(board, pid, voidToll) && baseAvailable >= totalNeed,
        sources,
    }
}

// 「トラッシュの〜を N 枚まで手札に戻すことで、戻した枚数×K コスト軽減して召喚する」（CB05-054-e1）について、
// 召喚コスト＋維持コア＋ボイド追加コストを払える最小の戻し枚数を返す。最大枚数戻しても払えないなら null
export function minTrashReturnCountForSummon(
    board: Board,
    pid: PlayerId,
    cardId: string,
    cost: MoveCardsAction,
    thenAct: Extract<EffectAction, { type: "moveCards"; dest: "summon" | "summonOrPlace" }>,
): number | null {
    if (
        cost.from !== "trash" ||
        cost.dest !== "hand" ||
        cost.upTo !== true ||
        typeof cost.count !== "number" ||
        !("minCount" in cost) ||
        cost.minCount === undefined
    ) {
        return null
    }
    const found = moveCardCandidatesShared(board, pid, cost, undefined, cardId).length
    if (found < cost.minCount) return null
    const maxCount = Math.min(found, cost.count)
    const card = cardDataOf(cardId)
    const suppCtx = suppressionContextFromEffect(pid, isEffectPayPaid(thenAct.pay), card, thenAct.summonedBy, { pid, colors: card.colors, type: "spirit" })
    const minCores = summonMinCores(board, pid, card)
    const voidToll = summonVoidToll(board, card, pid, suppCtx)
    const baseAvailable = board.players[pid].reserve + costSpendableField(board, pid)
    for (let k = cost.minCount; k <= maxCount; k++) {
        const payRes = resolveEffectPay(board, pid, card, thenAct.pay, {
            fromHand: true,
            effectSummon: true,
            effectSourceColors: card.colors,
            lastMovedCount: k,
            summonSuppression: suppCtx,
        })
        if (voidTollPayable(board, pid, voidToll) && baseAvailable >= minCores + payRes.cost + voidToll) return k
    }
    return null
}

export function presentHandAbilityDenial(
    board: Board,
    pid: PlayerId,
    cardId: string,
    effect: Extract<EffectDef, { kind: "handActivated" }>,
): string | null {
    const action = effect.action
    // 判定できる形以外は使わせない（判定を足してからデータを書く）
    const unsupported = "この効果は使用できません"
    if (action.type !== "pay") return unsupported
    const cost = action.cost
    const thenAct = action.then
    if (thenAct.type !== "moveCards" || thenAct.from !== "hand" || thenAct.dest !== "summon") {
        return unsupported
    }

    const card = cardDataOf(cardId)
    const paid = isEffectPayPaid(thenAct.pay)

    // トラッシュから最大 N 枚手札に戻すことで召喚する形（CB05-054-e1）
    if (cost.type === "moveCards" && cost.from === "trash" && cost.dest === "hand" && cost.upTo === true && "minCount" in cost && cost.minCount !== undefined) {
        const gainDeny = handGainDenial(board, { pid, from: "trash", cause: "effect", srcColors: card.colors, cardId: null }, { pid, colors: card.colors, type: "spirit" })
        if (gainDeny) return gainDeny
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
        const found = moveCardCandidatesShared(board, pid, cost, undefined, cardId).length
        if (found < cost.minCount) return "トラッシュから手札に戻せるカードが足りません"
        if (minTrashReturnCountForSummon(board, pid, cardId, cost, thenAct) === null) return "召喚に必要なコアが足りません"
        return null
    }

    if (cost.type === "return" && cost.to === "hand" && cost.side === undefined) {
        const opp: PlayerId = pid === "p1" ? "p2" : "p1"
        const returnCount = typeof cost.count === "number" ? cost.count : 1
        const filter = (cost.filter ?? {}) as unknown as ResolvedTargetFilter
        const candidates = fieldCandidates(board.players[opp], filter).filter(
            (s) =>
                !isTrashWaiting(s) &&
                matchesTarget(board, opp, s, filter) &&
                (pierces(cost.pierce, null) || !cantBounceActive(board, opp, s, "hand", true)) &&
                boardResistanceAgainst(board, opp, s, {
                    op: "bounce",
                    scope: "targeted",
                    actorPid: pid,
                    sourceType: "spirit",
                    sourceColors: card.colors,
                    sourceCardId: cardId,
                    ...(cost.pierce !== undefined ? { pierce: cost.pierce } : {}),
                }) === null,
        )
        if (candidates.length < returnCount) return "手札に戻せる相手のスピリットが足りません"
        const deny = summonDenial(
            board,
            {
                pid,
                cardId,
                from: "hand",
                cause: "effect",
                ...(paid ? { paid: true as const } : {}),
                ...(thenAct.summonedBy !== undefined ? { summonedBy: thenAct.summonedBy } : {}),
                ...("ignoreSummonCondition" in thenAct && thenAct.ignoreSummonCondition ? { ignoreCondition: true as const } : {}),
            },
            { pid, colors: card.colors, type: "spirit" },
        )
        if (deny) return deny
        const suppCtx = suppressionContextFromEffect(pid, paid, card, thenAct.summonedBy, { pid, colors: card.colors, type: "spirit" })
        const minCores = summonMinCores(board, pid, card)
        const payRes = resolveEffectPay(board, pid, card, thenAct.pay, {
            fromHand: true,
            effectSummon: true,
            effectSourceColors: card.colors,
            summonSuppression: suppCtx,
        })
        const voidToll = summonVoidToll(board, card, pid, suppCtx)
        const baseAvailable = board.players[pid].reserve + costSpendableField(board, pid)
        if (!voidTollPayable(board, pid, voidToll) || baseAvailable < minCores + payRes.cost + voidToll) return "召喚に必要なコアが足りません"
        return null
    }

    if (cost.type !== "return" || cost.to !== "hand" || cost.side !== "own") {
        return unsupported
    }

    const aff = returnSummonAffordability(board, pid, cardId, cost, thenAct, effect.keyword === "armorShinka")
    if (!aff.canReturn && !aff.canSubstitute) return "手札に戻せるスピリットが足りません"

    const deny = summonDenial(
        board,
        {
            pid,
            cardId,
            from: "hand",
            cause: "effect",
            ...(paid ? { paid: true as const } : {}),
            ...(thenAct.summonedBy !== undefined ? { summonedBy: thenAct.summonedBy } : {}),
            ...("ignoreSummonCondition" in thenAct && thenAct.ignoreSummonCondition ? { ignoreCondition: true as const } : {}),
        },
        { pid, colors: card.colors, type: "spirit" },
    )
    if (deny) return deny

    if (!aff.returnAffordable && !aff.subAffordable) return "召喚に必要なコアが足りません"

    return null
}
