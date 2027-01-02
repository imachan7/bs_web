// ネクサスが配置されたとき、手札の「コストを支払わずに召喚できる」カードを、場の誘発と同じ列に混ぜる
// （fieldEvent ownNexusDeployed の extraItems。BS14-060・F55A-16：BS55-026・BS55-030）
import { noteCoverage } from "../../../shared/coverage"
import { hasAtLeastColors, instColors } from "../../../shared/rules/level"
import { handCardBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { matchesPick as matchesCardPick } from "../../../shared/rules/cardPick"
import type { CardInstance, CardPick, GameState, PlayerId } from "../type"
import { getCard, opponentOf } from "./GameState"
import { effectPayLabel } from "./handFreeSummon"
import type { FieldEventExtraItem } from "./fieldEventTriggers"

function nexusDeployedMatches(state: GameState, nexusOwnerPid: PlayerId, inst: CardInstance | undefined, pick: CardPick | null): boolean {
    if (pick === null) return true
    if (inst === undefined) return false
    if (pick.minColors !== undefined) {
        if (!hasAtLeastColors(instColors(inst), pick.minColors)) return false
        const { minColors: _omit, ...rest } = pick
        return matchesCardPick(inst.cardId, rest, undefined, undefined, state, nexusOwnerPid)
    }
    return matchesCardPick(inst.cardId, pick, undefined, undefined, state, nexusOwnerPid)
}

function collect(
    state: GameState,
    pid: PlayerId,
    nexusOwnerPid: PlayerId,
    event: "ownNexusDeployed" | "opponentNexusDeployed" | "opponentDeployTriggerNexusDeployed",
    deployedInst?: CardInstance,
): FieldEventExtraItem[] {
    const items: FieldEventExtraItem[] = []
    for (const cardId of state.players[pid].hand) {
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, pid, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === event)
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== event) continue
        if (!effect.zones.includes("hand")) continue
        if (!nexusDeployedMatches(state, nexusOwnerPid, deployedInst, effect.nexusPick)) continue
        noteCoverage(effect, "freeSummonFromHand")
        items.push({
            key: `handFreeSummonOn:${event}:${pid}:${cardId}`,
            label: effectPayLabel(cardId, "hand", effect.pay),
            action: { type: "resolveHandFreeSummon", pid, cardId, pay: effect.pay, ...(effect.then !== undefined ? { then: effect.then } : {}) },
            selfInstanceId: null,
            actorPid: pid,
        })
    }
    return items
}

// F55B-6（BS55-052・Q8671）：相手が『このネクサスの配置時』効果を持つネクサスを配置したとき、その配置時効果より先に解決する手札召喚
export function opponentDeployTriggerNexusBeforeItems(state: GameState, ownerPid: PlayerId, deployedInst?: CardInstance): FieldEventExtraItem[] {
    return collect(state, opponentOf(ownerPid), ownerPid, "opponentDeployTriggerNexusDeployed", deployedInst)
}

// ネクサス1つの配置に反応する、両方のプレイヤーの手札の項目（持ち主の「自分のネクサスが〜」と、相手の「相手がネクサスを〜」）
export function nexusDeployedHandItems(state: GameState, ownerPid: PlayerId, deployedInst?: CardInstance): FieldEventExtraItem[] {
    return [
        ...collect(state, ownerPid, ownerPid, "ownNexusDeployed", deployedInst),
        ...collect(state, opponentOf(ownerPid), ownerPid, "opponentNexusDeployed", deployedInst),
    ]
}
