// kind:"exhaustKindSwitch"（SD28-006）。合体スピリットの「相手への疲労効果」の対象を、効果ごとに確認してアルティメットへ変える。
// 発生源 self はホスト自身か、ホストに合体中のブレイヴ（ブレイヴの【合体時】の疲労効果も「このスピリットの」疲労効果に入る）。
import type { CardInstance, GameState, PlayerId } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { battlers } from "../../../shared/rules"
import { entryActive } from "../../../shared/rules/effectStop"
import { currentLevel, getCard } from "./GameState"

export function grantedExhaustSwitch(state: GameState, ownerPid: PlayerId, self: CardInstance | null): boolean {
    if (self === null) return false
    const player = state.players[ownerPid]
    const host = self.braveCombined === true ? battlers(player).find((s) => (s.braveRefs ?? []).some((r) => r.instanceId === self.instanceId)) : self
    if (host === undefined || !battlers(player).includes(host)) return false
    for (const effect of getCard(host.cardId).effects) {
        if (effect.kind !== "exhaustKindSwitch") continue
        if (!entryActive(state, ownerPid, host, effect, currentLevel(host).level)) continue
        noteCoverage(effect, "exhaustKindSwitch")
        return true
    }
    return false
}
