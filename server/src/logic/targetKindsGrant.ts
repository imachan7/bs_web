// kind:"targetKindsGrant"（SD27-005）。発生源の効果が選ぶ・当たる相手の側に、アルティメットを加える。
// 候補を足す入口は normalizeFilter の結果（filter.alsoKinds）の1本だけで、効果の発生源は引数の ctx.self で渡す。
import type { CardInstance, GameState, PlayerId, ResolvedTargetFilter } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { effectSources, matchesFamilyFilter } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { currentLevel, getCard, opponentOf } from "./GameState"

export function grantedTargetKinds(state: GameState, actorPid: PlayerId, self: CardInstance | null): ResolvedTargetFilter["alsoKinds"] {
    if (self === null || getCard(self.cardId).type !== "spirit" || state.turnPlayer !== actorPid) return undefined
    for (const source of effectSources(state, actorPid)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "targetKindsGrant") continue
            if (!entryActive(state, actorPid, source, effect, currentLevel(source).level)) continue
            if (!matchesFamilyFilter(state, actorPid, self, effect.sourceFamily)) continue
            noteCoverage(effect, "targetKindsGrant")
            return { pid: opponentOf(actorPid), kinds: ["spirit", ...effect.kinds] }
        }
    }
    return undefined
}
