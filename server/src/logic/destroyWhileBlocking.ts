// ブロックしている指定対象が破壊されたとき（消滅除く）の誘発（FCB06-20・CB06-076・Q26274〜Q26296）
import type { CardInstance, GameState } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { getCard } from "./GameState"
import { resolveAction } from "./EffectModules"
import { isTrashWaiting } from "../../../shared/rules/waiting"

export function collectDestroyWhileBlockingTriggers(
    state: GameState,
    inst: CardInstance,
    collect: CollectedTrigger[],
    seen?: Set<string>,
): void {
    const battle = state.battle
    if (!battle) return
    if (battle.blockerInstanceId !== inst.instanceId && battle.coBlockerInstanceId !== inst.instanceId) return
    for (let i = 0; i < state.timedEffects.length; i++) {
        const rec = state.timedEffects[i]!
        if (rec.target.kind !== "instance" || rec.target.instanceId !== inst.instanceId) continue
        for (let j = 0; j < rec.content.length; j++) {
            const c = rec.content[j]!
            if (c.type !== "onDestroyWhileBlocking") continue
            const key = `destroyWhileBlocking:${inst.instanceId}:${i}:${j}`
            if (seen !== undefined) {
                if (seen.has(key)) continue
                seen.add(key)
            }
            const actorPid = rec.ownerPid
            const srcCardId = rec.sourceCardId
            const srcName = srcCardId !== undefined ? getCard(srcCardId).name : getCard(inst.cardId).name
            collect.push({
                key: `${actorPid}:${srcCardId ?? "timed"}:destroyWhileBlocking:${i}:${j}`,
                firedKey: key,
                label: `${state.players[actorPid].name}の${srcName}`,
                frame: {
                    kind: "action" as const,
                    selfInstanceId: null,
                    action: c.action,
                    actorPid,
                    requiresPendingDestructionOf: inst.instanceId,
                    ...(srcCardId !== undefined ? { sourceCardId: srcCardId } : {}),
                },
                skip: () => !isTrashWaiting(inst),
                run: () => {
                    resolveAction(state, actorPid, null, c.action, undefined, rec.sourceColors, rec.sourceType, undefined, undefined, srcCardId)
                },
            })
        }
    }
}
