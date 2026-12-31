// F5253-1（BS52-005-1・Q8173・Q8174）：相手の効果名に「界放」を含む効果で創界神ネクサスから指定されたコアが置かれたとき、
// 手札にあるこのカードを1コスト支払って召喚でき、そうしたとき、そのコアすべてをボイドに置く
import type { CardInstance, GameState, GrandwalkerCoreTo, PlayerId } from "../type"
import { handCardBanned, instColors, zoneSpiritEffectsDisabled } from "../../../shared/rules"
import { effectSourceKeywordMatches, normalTrashOf } from "../../../shared/rules/coreGate"
import { noteCoverage } from "../../../shared/coverage"
import type { ActionHandler } from "./actions/types"
import type { CollectedTrigger } from "./blockDeclared"
import { removeCoresToVoid } from "./coreRemoval"
import { findInstanceAnywhere, getCard, log, opponentOf } from "./GameState"
import { resolveCollected } from "./fieldEventTriggers"
import { canPayHandSummon, effectPayLabel, handSummonMinMaintain, resolveHandFreeSummon } from "./handFreeSummon"
import { normalReserveOf } from "./soulCore"

export type KaihouPlacedDest =
    | { kind: "instance"; ownerPid: PlayerId; instanceId: string }
    | { kind: "trash"; ownerPid: PlayerId }
    | { kind: "reserve"; ownerPid: PlayerId }

function destOf(to: Exclude<GrandwalkerCoreTo, "void">, actorPid: PlayerId, destInst: CardInstance | null): KaihouPlacedDest | null {
    switch (to) {
        case "self":
        case "ownSpirit":
        case "lastSummonedBurstSelf":
            return destInst !== null ? { kind: "instance", ownerPid: actorPid, instanceId: destInst.instanceId } : null
        case "ownTrash":
            return { kind: "trash", ownerPid: actorPid }
        case "ownerReserve":
            return { kind: "reserve", ownerPid: actorPid }
    }
}

// 創界神ネクサスからコアが移動した直後に呼ぶ。
// 効果名に「界放」を含む効果で、創界神ネクサスから置かれたコア（Q8173・Q8174）だけを対象にする
export function notifyKaihouCoresPlaced(
    state: GameState,
    actorPid: PlayerId,
    to: Exclude<GrandwalkerCoreTo, "void">,
    destInst: CardInstance | null,
    count: number,
): void {
    if (state.winner || count <= 0) return
    if (!effectSourceKeywordMatches(state.currentEffectSource, "界放")) return
    const dest = destOf(to, actorPid, destInst)
    if (dest === null) return
    const opp = opponentOf(actorPid)
    const hand = state.players[opp].hand
    const items: CollectedTrigger[] = []
    for (let i = 0; i < hand.length; i++) {
        const cardId = hand[i]!
        if (zoneSpiritEffectsDisabled(state, cardId) || handCardBanned(state, opp, cardId) !== null) continue
        const effect = getCard(cardId).effects.find((e) => e.kind === "freeSummonFromHand" && e.event === "opponentKaihouCoresPlaced")
        if (!effect || effect.kind !== "freeSummonFromHand" || effect.event !== "opponentKaihouCoresPlaced") continue
        if (!canPayHandSummon(state, opp, getCard(cardId), "hand", effect.pay, handSummonMinMaintain(state, opp, getCard(cardId)))) continue
        noteCoverage(effect, "freeSummonFromHand")
        const thenAction = { type: "voidKaihouPlacedCoresInternal" as const, dest, count }
        const act = { type: "resolveHandFreeSummon" as const, pid: opp, cardId, pay: effect.pay, then: thenAction }
        const key = `handFreeSummonOnOpponentKaihou:${opp}:${cardId}:${i}:${dest.kind === "instance" ? dest.instanceId : dest.kind}`
        items.push({
            key,
            mergeKey: key,
            label: effectPayLabel(cardId, "hand", effect.pay),
            frame: { kind: "action", selfInstanceId: null, actorPid: opp, action: act },
            run: () => resolveHandFreeSummon(state, opp, cardId, effect.pay, thenAction, undefined, "hand"),
        })
    }
    if (items.length > 0) resolveCollected(state, items)
}

export const voidKaihouPlacedCoresInternalHandler: ActionHandler<"voidKaihouPlacedCoresInternal"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    const { dest, count } = action
    if (count <= 0) return
    switch (dest.kind) {
        case "instance": {
            const inst = findInstanceAnywhere(state, dest.instanceId)
            if (inst === undefined) return
            removeCoresToVoid(state, dest.ownerPid, inst, count, {
                kind: "effect",
                actorPid: owner,
                sourceType: self !== null ? getCard(self.cardId).type : "spirit",
                sourceColors: self !== null ? instColors(self) : undefined,
                sourceInstanceId: self?.instanceId,
                sourceCardId: self?.cardId,
                extraSourceTypes: undefined,
                scope: "targeted",
            })
            return
        }
        case "trash": {
            const player = state.players[dest.ownerPid]
            const actual = Math.min(count, normalTrashOf(player))
            if (actual <= 0) return
            player.trashCores -= actual
            log(state, `${sourceName}：${player.name}のトラッシュのコア${actual}個をボイドに置いた。`)
            return
        }
        case "reserve": {
            const player = state.players[dest.ownerPid]
            const actual = Math.min(count, normalReserveOf(player))
            if (actual <= 0) return
            player.reserve -= actual
            log(state, `${sourceName}：${player.name}のリザーブのコア${actual}個をボイドに置いた。`)
            return
        }
    }
}
