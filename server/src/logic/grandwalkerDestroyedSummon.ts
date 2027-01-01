// 自分の指定色の創界神ネクサスが破壊されたときの裏向き手元召喚（F5253-6・BS52-018-1）。
import type { CardInstance, GameState, PlayerId } from "../type"
import { instColors, tegamotoCardsBanned, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { noteCoverage } from "../../../shared/coverage"
import type { CollectedTrigger } from "./blockDeclared"
import { getCard } from "./GameState"
import { resolveCollected } from "./fieldEventTriggers"
import { canPayHandSummon, effectPayLabel, handSummonMinMaintain, resolveHandFreeSummon } from "./handFreeSummon"

// 自分の創界神ネクサスが破壊されたとき、裏向きで手元にある ownGrandwalkerDestroyed を列に並べて解決する
export function notifyOwnGrandwalkerDestroyed(state: GameState, gwOwner: PlayerId, gw: CardInstance): void {
    if (state.winner) return
    if (tegamotoCardsBanned(state, gwOwner, undefined, true) !== null) return
    const gwColors = instColors(gw)
    const player = state.players[gwOwner]
    const items: CollectedTrigger[] = []
    for (let i = 0; i < player.tegamotoFaceDown.length; i++) {
        const cardId = player.tegamotoFaceDown[i]!
        if (zoneSpiritEffectsDisabled(state, cardId)) continue
        const effect = getCard(cardId).effects.find(
            (e) => e.kind === "freeSummonFromHand" && e.event === "ownGrandwalkerDestroyed",
        )
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "ownGrandwalkerDestroyed") continue
        if (!effect.zones.includes("tegamotoFaceDown")) continue
        if (!gwColors.includes(effect.grandwalkerColor)) continue
        const data = getCard(cardId)
        if (!canPayHandSummon(state, gwOwner, data, "tegamotoFaceDown", effect.pay, handSummonMinMaintain(state, gwOwner, data))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const key = `grandwalkerDestroyedSummon:${gwOwner}:${cardId}:${i}:${gw.instanceId}`
        items.push({
            key,
            label: effectPayLabel(cardId, "tegamotoFaceDown", effect.pay),
            frame: {
                kind: "action",
                selfInstanceId: null,
                actorPid: gwOwner,
                action: { type: "resolveHandFreeSummon", pid: gwOwner, cardId, pay: effect.pay, then: effect.then, zone: "tegamotoFaceDown" },
            },
            run: () => resolveHandFreeSummon(state, gwOwner, cardId, effect.pay, effect.then, undefined, "tegamotoFaceDown"),
        })
    }
    if (items.length === 0) return
    resolveCollected(state, items)
}
