// 起動 pay の then にある designate（指定）の成立判定（PR19-3 PX19-01。payResolve から切り出し）
import type { CardInstance, CardType, Color, EffectAction, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { fieldCandidates, matchesTarget } from "./targetFilter"
import { opponentOf, pickEnemyCandidates, type PayJudgeContext } from "./targetCandidates"

export function designatePayableShared(
    board: Board,
    owner: PlayerId,
    self: CardInstance | null,
    action: Extract<EffectAction, { type: "designate" }>,
    srcColors: Color[] | undefined,
    srcType: CardType | undefined,
    ctx?: PayJudgeContext,
): boolean {
    const pid = action.side === "own" ? owner : opponentOf(owner)
    const filter = (action.filter ?? {}) as unknown as ResolvedTargetFilter
    const need = action.upTo === true ? 1 : (action.count ?? 1)
    const pool =
        pid === owner
            ? fieldCandidates(board.players[pid], filter).filter((s) => matchesTarget(board, pid, s, filter, self?.instanceId))
            : pickEnemyCandidates(board, pid, Number.POSITIVE_INFINITY, (s) => matchesTarget(board, pid, s, filter, self?.instanceId), srcColors, srcType, "other", filter, undefined, ctx)
    return pool.length >= need
}
