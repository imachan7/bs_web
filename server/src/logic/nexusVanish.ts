// ネクサスの消滅（Lv1維持コア割れ）と、コア除去直後の維持コア割れ検査
import type { CardInstance, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import type { ActionHandler } from "./actions/types"
import { findNexus, getCard, log, pushResumeFrames } from "./GameState"
import { instColors } from "../../../shared/rules"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { isTrashWaiting } from "../../../shared/rules/waiting"
import { wouldDeplete } from "./soulCore"
import { takeNexusOffField } from "./nexusZone"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { fireFieldEventTriggers, resolveCollected } from "./fieldEventTriggers"
import { collectNexusLeaveRebirths } from "./rebirth"
import { putToTrash } from "./zones/trash"

function commitNexusVanish(state: GameState, ownerPid: PlayerId, instanceId: string, actorPid?: PlayerId, deferTrigger = false): void {
    const player = state.players[ownerPid]
    let soulToReserve = false
    const inst = takeNexusOffField(state, ownerPid, instanceId, () => { soulToReserve = true })
    if (!inst) return
    const colors = instColors(inst)
    const cardId = zoneCardId(inst)
    putToTrash(state, ownerPid, cardId, { beforeNotify: () => log(state, `${player.name}の${getCard(inst.cardId).name}（ネクサス）はLv1のコストを満たさなくなり消滅した。`) })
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

// Lvコスト上昇やコア除去でLv1コストを満たさなくなったネクサスの消滅。破壊ではないので通常の破壊時誘発・破壊後バーストは出ない。
// actorPid が持ち主と異なれば「相手によって消滅」として《転醒》（selfLeavesField）と ownNexusDestroyed（alsoOnVanishByOpponent 限定・skipBurst）を通す
export function vanishNexus(state: GameState, ownerPid: PlayerId, instanceId: string, actorPid?: PlayerId, deferTrigger = false): void {
    const inst = findNexus(state.players[ownerPid], instanceId)
    if (!inst) return
    if (actorPid !== undefined && actorPid !== ownerPid && !state.winner) {
        inst.waiting = { kind: "vanish", event: inst.instanceId, byOpponent: true }
        const items: CollectedTrigger[] = []
        collectNexusLeaveRebirths(state, ownerPid, inst, "vanish", true, false, items, `nexusVanish:${inst.instanceId}`)
        if (items.length > 0) {
            resolveCollected(state, items)
            if (state.pendingChoice && !state.winner) {
                pushResumeFrames(state, [{
                    kind: "action",
                    selfInstanceId: inst.instanceId,
                    actorPid: ownerPid,
                    action: {
                        type: "rebirthNexusVanishCommitInternal",
                        ownerPid,
                        instanceId: inst.instanceId,
                        ...(actorPid !== undefined ? { actorPid } : {}),
                        ...(deferTrigger ? { deferTrigger: true as const } : {}),
                    },
                }])
                return
            }
            if (inst.waiting?.kind !== "vanish") return
        }
        delete inst.waiting
    }
    commitNexusVanish(state, ownerPid, instanceId, actorPid, deferTrigger)
}

export const rebirthNexusVanishCommitInternalHandler: ActionHandler<"rebirthNexusVanishCommitInternal"> = (ctx, action) => {
    const { state } = ctx
    const inst = findNexus(state.players[action.ownerPid], action.instanceId)
    if (!inst || inst.waiting?.kind !== "vanish") return
    delete inst.waiting
    commitNexusVanish(state, action.ownerPid, action.instanceId, action.actorPid, action.deferTrigger === true)
}

// ネクサスからコアを動かした直後の維持コア割れ検査。割っていればその場で消滅させ、動かした側（actorPid）を原因として渡す
export function checkNexusDeplete(state: GameState, ownerPid: PlayerId, inst: CardInstance | undefined, actorPid: PlayerId): void {
    if (!inst || isTrashWaiting(inst)) return
    if (!state.players[ownerPid].field.nexuses.includes(inst)) return
    if (wouldDeplete(state, ownerPid, inst)) vanishNexus(state, ownerPid, inst.instanceId, actorPid)
}
