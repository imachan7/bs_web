// kind:"targetKindsGrant"（SD27-005）。発生源の効果が選ぶ・当たる相手の側に、アルティメットを加える。
// 候補を足す入口は normalizeFilter の結果（filter.alsoKinds）の1本だけで、効果の発生源は引数の self で渡す。
// inUTriggerHit：段4 で印を付けた Uトリガーのヒット効果の action か（BS29-002-2）。uTriggerHitOnly の効果はそのときだけ効く。
// onlyHitOnly：uTriggerHitOnly の効果だけを読む（filter の kinds が明示されているときの広げ用。SD27-005 は変えない）。
// sourceFilter 持ち（BS29-002-2）は filter の軸（kinds・nameContains・combined）で発生源を絞る。
// 旧形（sourceFamily）は自分のスピリットの効果だけが対象。turn 省略時は自分のターンの制限なし
import type { CardInstance, PlayerId, ResolvedTargetFilter } from "../../server/src/type"
import type { Board } from "../board"
import { noteCoverage } from "../coverage"
import { card } from "../cardDb"
import { instKind, currentLevel, effectSources } from "./level"
import { matchesFamilyFilter } from "./keywordState"
import { matchesTarget } from "./targetFilter"
import { entryActive } from "./effectStop"

// kidoBurstOnly（BS38-005）：自分の【起導】で発動したバースト効果の解決中（inKidoBurst）だけ効く。
// バースト効果の解決中は self === null のため、kidoBurstOnly の枝だけは self を見ずに判定する
export function grantedTargetKinds(board: Board, actorPid: PlayerId, self: CardInstance | null, inUTriggerHit = false, onlyHitOnly = false, inKidoBurst = false): ResolvedTargetFilter["alsoKinds"] {
    for (const source of effectSources(board, actorPid)) {
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "targetKindsGrant") continue
            if (!entryActive(board, actorPid, source, effect, currentLevel(source).level)) continue
            if (effect.turn === "own" && board.turnPlayer !== actorPid) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.kidoBurstOnly === true) {
                if (inKidoBurst !== true) continue
            } else {
                if (onlyHitOnly && effect.uTriggerHitOnly !== true) continue
                if (self === null) continue
                if (effect.uTriggerHitOnly === true && inUTriggerHit !== true) continue
                if (effect.sourceFilter !== undefined) {
                    if (!matchesTarget(board, actorPid, self, effect.sourceFilter)) continue
                } else {
                    if (instKind(self) !== "spirit") continue
                    if (effect.sourceFamily === undefined || !matchesFamilyFilter(board, actorPid, self, effect.sourceFamily)) continue
                }
            }
            noteCoverage(effect, "targetKindsGrant")
            return { pid: actorPid === "p1" ? "p2" : "p1", kinds: ["spirit", ...effect.kinds] }
        }
    }
    return undefined
}
