// 起動 pay の then にある designate（指定）の成立判定（PR19-3 PX19-01。payResolve から切り出し）
import type { CardInstance, CardType, Color, EffectAction, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { effectiveBp } from "./bp"
import { fieldCandidates, matchesTarget } from "./targetFilter"
import { destroyCandidateCountForPay, opponentOf, pickEnemyCandidates, type PayJudgeContext } from "./targetCandidates"

type DesignateAction = Extract<EffectAction, { type: "designate" }>
type DestroyAction = Extract<EffectAction, { type: "destroy" }>

function designatePool(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: DesignateAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): { pid: PlayerId; pool: CardInstance[] } {
    const pid = action.side === "own" ? owner : opponentOf(owner)
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    const pool =
        pid === owner
            ? fieldCandidates(board.players[pid], filter).filter((s) => matchesTarget(board, pid, s, filter, self?.instanceId))
            : pickEnemyCandidates(board, pid, Number.POSITIVE_INFINITY, (s) => matchesTarget(board, pid, s, filter, self?.instanceId), srcColors, srcType, "other", filter, undefined, ctx)
    return { pid, pool }
}

export function designatePayableShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: DesignateAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    const need = action.upTo === true ? 1 : (action.count ?? 1)
    return designatePool(board, owner, self, action, srcColors, srcType, ctx).pool.length >= need
}

// designate の直後に「指定した個体の実効BP以下を破壊する」（filter.maxBpAsLastTarget）が続く形の成立判定。
// 「AすることでB」は B も完全に解決できるときだけ発揮できる（CONFIRMED_RULES 110行）ので、
// 指定できる1体と、そのBP以下の破壊できる相手の組が1つ以上あるときだけ成立する（PX19-01）。
// サーバー・画面のボタン・AI はいずれも canPayResolveShared 経由でここを通る
export function designateThenDestroyPayableShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    designate: DesignateAction,
    destroy: DestroyAction,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    const { pid, pool } = designatePool(board, owner, self, designate, srcColors, srcType, ctx)
    const designateNeed = designate.upTo === true ? 1 : (designate.count ?? 1)
    if (pool.length < designateNeed) return false
    if (destroy.count === "any") return true
    const destroyNeed = destroy.upTo === true ? 1 : typeof destroy.count === "number" ? destroy.count : 1
    return pool.some((cand) => {
        const filter = { ...(destroy.filter ?? {}) }
        delete filter.maxBpAsLastTarget
        // 既にある上限（数値・selfBp/subjectBp）と指定個体の実効BPの小さい方（normalizeFilter と同じ畳み方）
        let bound = effectiveBp(board, pid, cand)
        if (typeof filter.maxBp === "number") {
            bound = Math.min(bound, filter.maxBp)
        } else if (filter.maxBp !== undefined) {
            if (self === null) return false
            bound = Math.min(bound, effectiveBp(board, owner, self))
        }
        filter.maxBp = bound
        return destroyCandidateCountForPay(board, owner, self?.instanceId, { ...destroy, filter }, srcColors, srcType, ctx) >= destroyNeed
    })
}
