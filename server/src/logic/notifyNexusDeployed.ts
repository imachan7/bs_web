// フィールドイベント誘発「自分のフィールドにネクサスが配置されたとき」（BS04栄光の表彰台Lv2）。
// 通常の配置（setNexus.doSetNexus）・効果による配置（deployNexus）・破壊されたネクサスの復活の
// いずれからも呼ぶ。ネクサスを1つ置くたびに1回発火する（「配置されるたび」）
// fieldEventTriggers.ts の行数上限のため切り出し。
import type { CardInstance, GameState, PlayerId } from "../type"
import { getCard } from "./GameState"
import type { CollectedTrigger } from "./blockDeclared"
import { fireFieldEventTriggers, resolveCollected } from "./fieldEventTriggers"
import { nexusDeployedHandItems } from "./handSummonOnNexusDeploy"
import { collectTrashReturnOnEvent } from "./trashReturnOnEvent"

export function notifyNexusDeployed(state: GameState, ownerPid: PlayerId, inst?: CardInstance): void {
    if (state.winner) return
    const info = inst ? { nexusKind: getCard(inst.cardId).nexusKind ?? ("normal" as const), eventTargetIds: [inst.instanceId] } : undefined
    const trashItems: CollectedTrigger[] = []
    if (inst) collectTrashReturnOnEvent(state, { event: "ownNexusDeployed", pid: ownerPid, subject: inst }, trashItems)
    fireFieldEventTriggers(state, ownerPid, "ownNexusDeployed", undefined, undefined, undefined, undefined, info, undefined, nexusDeployedHandItems(state, ownerPid, inst), undefined, undefined, trashItems.length > 0 ? trashItems : undefined)
    if (trashItems.length > 0) resolveCollected(state, trashItems)
}
