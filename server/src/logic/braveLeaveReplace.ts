// 合体中のブレイヴが相手によってフィールドを離れるとき、行き先のかわりに手元に置ける効果（kind:"braveLeaveReplace"）。
// スピリット状態のブレイヴは reviveOnDestroy（revived.toTegamoto）が受け持つ。
// 確認と移動は brave.ts の pendingBraveKeeps（「残しますか？」と同じ列）が行い、ここは問い合わせだけ
import { effectSources } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import type { CardInstance, GameState, PlayerId } from "../type"
import { matchesPick } from "./actions/revealAction"
import { currentLevel, getCard } from "./GameState"

export function braveMayGoToTegamoto(state: GameState, ownerPid: PlayerId, brave: CardInstance): boolean {
    for (const source of effectSources(state, ownerPid)) {
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "braveLeaveReplace") continue
            if (!entryActive(state, ownerPid, source, effect, currentLevel(source).level)) continue
            if (!matchesPick(brave.cardId, effect.pick, undefined, source.cardId, state, ownerPid)) continue
            noteCoverage(effect, "braveLeaveReplace")
            return true
        }
    }
    return false
}
