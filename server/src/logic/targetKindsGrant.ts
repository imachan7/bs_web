// kind:"targetKindsGrant"（SD27-005）。発生源の効果が選ぶ・当たる相手の側に、アルティメットを加える。
// 候補を足す入口は normalizeFilter の結果（filter.alsoKinds）の1本だけで、効果の発生源は引数の ctx.self で渡す。
// inUTriggerHit：段4 で印を付けた Uトリガーのヒット効果の action か（BS29-002-2）。uTriggerHitOnly の効果はそのときだけ効く。
// onlyHitOnly：uTriggerHitOnly の効果だけを読む（filter の kinds が明示されているときの広げ用。SD27-005 は変えない）。
// sourceFilter 持ち（BS29-002-2）は filter の軸（kinds・nameContains・combined）で発生源を絞る。
// 旧形（sourceFamily）は自分のスピリットの効果だけが対象。turn 省略時は自分のターンの制限なし
import type { CardInstance, GameState, PlayerId, ResolvedTargetFilter } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { effectSources, matchesFamilyFilter, matchesTarget } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { currentLevel, getCard, opponentOf } from "./GameState"

export function grantedTargetKinds(state: GameState, actorPid: PlayerId, self: CardInstance | null, inUTriggerHit = false, onlyHitOnly = false): ResolvedTargetFilter["alsoKinds"] {
    if (self === null) return undefined
    for (const source of effectSources(state, actorPid)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "targetKindsGrant") continue
            if (onlyHitOnly && effect.uTriggerHitOnly !== true) continue
            if (!entryActive(state, actorPid, source, effect, currentLevel(source).level)) continue
            if (effect.uTriggerHitOnly === true && inUTriggerHit !== true) continue
            if (effect.turn === "own" && state.turnPlayer !== actorPid) continue
            if (effect.sourceFilter !== undefined) {
                if (!matchesTarget(state, actorPid, self, effect.sourceFilter)) continue
            } else {
                if (getCard(self.cardId).type !== "spirit") continue
                if (effect.sourceFamily === undefined || !matchesFamilyFilter(state, actorPid, self, effect.sourceFamily)) continue
            }
            noteCoverage(effect, "targetKindsGrant")
            return { pid: opponentOf(actorPid), kinds: ["spirit", ...effect.kinds] }
        }
    }
    return undefined
}
