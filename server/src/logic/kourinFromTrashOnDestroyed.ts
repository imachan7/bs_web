// 概念: 破壊されてトラッシュに置かれたカード自身を、トラッシュから《煌臨》する効果（kind:"kourinFromTrashOnDestroyed"。CB15-022・Q14416〜Q14418）
import { noteCoverage } from "../../../shared/coverage"
import { trashCardEffectsDisabled } from "../../../shared/rules"
import { kourinCheckCard } from "../../../shared/rules/kourin"
import type { GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import { heldEffectId, holdDerived } from "./derivedSettle"
import { resolveAction } from "./EffectModules"
import { resolveCollected } from "./fieldEventTriggers"
import { getCard, pushResumeFrames } from "./GameState"

// cardId＝トラッシュに置かれたカード、instanceId＝破壊された個体
export function offerKourinFromTrashOnDestroyed(state: GameState, ownerPid: PlayerId, cardId: string, instanceId: string): void {
    if (trashCardEffectsDisabled(state, cardId, ownerPid)) return
    for (const eff of getCard(cardId).effects) {
        if (eff.kind !== "kourinFromTrashOnDestroyed") continue
        if (eff.turn === "own" && state.turnPlayer !== ownerPid) continue
        if (eff.turn === "opponent" && state.turnPlayer === ownerPid) continue
        const checked = kourinCheckCard(state, ownerPid, cardId, { from: "trash", soul: eff.soul, condition: "asPrinted", timing: "byEffect" })
        if (typeof checked === "string" || checked.candidates.length === 0) continue
        noteCoverage(eff, "kourinFromTrashOnDestroyed")
        const cardName = getCard(cardId).name
        const action = {
            type: "kourinByEffect" as const,
            card: { from: ["trash" as const], pick: { name: cardName } },
            soul: eff.soul,
            condition: "asPrinted" as const,
            target: { choose: { kinds: ["spirit" as const, "ultimate" as const] } },
            optional: true as const,
        }
        const item: CollectedTrigger = {
            key: `kourinFromTrashOnDestroyed:${ownerPid}:${cardId}:${instanceId}`,
            label: `${cardName}をトラッシュから《煌臨》する`,
            run: () => resolveAction(state, ownerPid, null, action, undefined, undefined, undefined, undefined, undefined, cardId),
            frame: {
                kind: "action",
                actorPid: ownerPid,
                selfInstanceId: null,
                sourceCardId: cardId,
                action,
            },
        }
        const held = heldEffectId(state)
        if (held !== undefined) {
            holdDerived(state, held, [item])
        } else if (state.pendingChoice) {
            pushResumeFrames(state, [item.frame])
        } else {
            resolveCollected(state, [item])
        }
    }
}
