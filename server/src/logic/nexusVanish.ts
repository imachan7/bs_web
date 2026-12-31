// ネクサスの消滅（Lv1維持コア割れ）と、コア除去直後の維持コア割れ検査
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard, log } from "./GameState"
import { instColors } from "../../../shared/rules"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { wouldDeplete } from "./soulCore"
import { takeNexusOffField } from "./nexusZone"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { fireFieldEventTriggers } from "./fieldEventTriggers"

// Lvコスト上昇やコア除去でLv1コストを満たさなくなったネクサスの消滅。破壊ではないので通常の破壊時誘発・破壊後バーストは出ない。
// actorPid が持ち主と異なれば「相手によって消滅」として ownNexusDestroyed（alsoOnVanishByOpponent 限定・skipBurst）を発火する
export function vanishNexus(state: GameState, ownerPid: PlayerId, instanceId: string, actorPid?: PlayerId, deferTrigger = false): void {
    const player = state.players[ownerPid]
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    const colors = instColors(inst)
    player.trashCards.push(zoneCardId(inst))
    log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）はLv1のコストを満たさなくなり消滅した。`)
    if (!deferTrigger && actorPid !== undefined && actorPid !== ownerPid && !state.winner) {
        fireFieldEventTriggers(
            state,
            ownerPid,
            "ownNexusDestroyed",
            undefined,
            colors,
            undefined,
            undefined,
            { byOpponentEffect: true, vanished: true, eventTargetIds: [inst.instanceId] },
            undefined,
            undefined,
            undefined,
            true,
        )
    }
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [ownerPid])
}

// ネクサスからコアを動かした直後の維持コア割れ検査。割っていればその場で消滅させ、動かした側（actorPid）を原因として渡す
export function checkNexusDeplete(state: GameState, ownerPid: PlayerId, inst: CardInstance | undefined, actorPid: PlayerId): void {
    if (!inst || isTrashWaiting(inst)) return
    if (!state.players[ownerPid].field.nexuses.includes(inst)) return
    if (wouldDeplete(state, ownerPid, inst)) vanishNexus(state, ownerPid, inst.instanceId, actorPid)
}
