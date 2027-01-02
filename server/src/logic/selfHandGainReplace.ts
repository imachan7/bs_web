// C15B-9（CB15-058 仮面ライダーメイジ・Q14509・Q14510）：
// 指定ターン中、このスピリットの効果で自分の手札が増えるとき、かわりにボイドからコアを自分のライフに置く（強制置換・同名ターン1）
import type { CardInstance, GameState, PlayerId } from "../type"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import { currentLevel, getCard, log } from "./GameState"
import { resolveAction } from "./EffectModules"
import { isOnceNameUsed, markOnceNameUsed } from "./oncePerTurn"

export function tryReplaceSelfHandGainWithLife(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
): boolean {
    if (!self) return false
    const level = currentLevel(self).level
    for (const effect of getCard(self.cardId).effects) {
        if (effect.kind !== "replaceSelfHandGainWithLife") continue
        if (effect.turn === "own" && state.turnPlayer !== owner) continue
        if (effect.turn === "opponent" && state.turnPlayer === owner) continue
        if (!entryActive(state, owner, self, effect, level)) continue
        if (effect.oncePerTurnByName && isOnceNameUsed(state, owner, self.cardId, effect.id)) continue
        if (effect.oncePerTurnByName) markOnceNameUsed(state, owner, self.cardId, effect.id)
        noteCoverage(effect, "replaceSelfHandGainWithLife")
        log(state, `${getCard(self.cardId).name}：手札が増えるかわりにボイドからコア${effect.cores}個をライフに置く。`)
        resolveAction(state, owner, self, { type: "placeCores", from: "void", to: "life", count: effect.cores })
        return true
    }
    return false
}
