// 合体スピリットの「相手への疲労効果」「BP破壊効果」の対象を、効果ごとの確認つきでアルティメットへ変える。
// 常時は kind:"exhaustKindSwitch"（SD28-006）、アタック時の期間つきは timedContent の kindSwitch（BS26-053・057）。
// 発生源 self はホスト自身か、ホストに合体中のブレイヴ（ブレイヴの【合体時】の効果も「このスピリットの」効果に入る）。
import type { CardInstance, GameState, PlayerId } from "../type"
import { noteCoverage } from "../../../shared/coverage"
import { battlers } from "../../../shared/rules"
import { timedContentsOn } from "../../../shared/rules/constraints"
import { entryActive } from "../../../shared/rules/effectStop"
import { currentLevel, getCard } from "./GameState"

export const KIND_SWITCH_ULTIMATE = "アルティメットに変更する"

function hostOf(state: GameState, ownerPid: PlayerId, self: CardInstance | null): CardInstance | undefined {
    if (self === null) return undefined
    const player = state.players[ownerPid]
    const host = self.braveCombined === true ? battlers(player).find((s) => (s.braveRefs ?? []).some((r) => r.instanceId === self.instanceId)) : self
    return host !== undefined && battlers(player).includes(host) ? host : undefined
}

// 期間つきの記録はホストにもブレイヴにも置かれうる（置いた効果の self による）ので、ホストと合体中のブレイヴの両方を見る
function timedKindSwitch(state: GameState, ownerPid: PlayerId, host: CardInstance, effect: "exhaust" | "bpDestroy"): boolean {
    const ids = (host.braveRefs ?? []).map((r) => r.instanceId)
    const insts = [host, ...state.players[ownerPid].field.combinedBraves.filter((b) => ids.includes(b.instanceId))]
    return insts.some((i) => timedContentsOn(state, i).some((c) => c.type === "kindSwitch" && c.effect === effect))
}

export function grantedExhaustSwitch(state: GameState, ownerPid: PlayerId, self: CardInstance | null): boolean {
    const host = hostOf(state, ownerPid, self)
    if (host === undefined) return false
    for (const effect of getCard(host.cardId).effects) {
        if (effect.kind !== "exhaustKindSwitch") continue
        if (!entryActive(state, ownerPid, host, effect, currentLevel(host).level)) continue
        noteCoverage(effect, "exhaustKindSwitch")
        return true
    }
    return timedKindSwitch(state, ownerPid, host, "exhaust")
}

export function grantedBpDestroySwitch(state: GameState, ownerPid: PlayerId, self: CardInstance | null): boolean {
    const host = hostOf(state, ownerPid, self)
    return host !== undefined && timedKindSwitch(state, ownerPid, host, "bpDestroy")
}
