// オープンした該当カードを1枚ずつ「召喚する／手札に加える／破棄する」へ振り分ける（FCB06-24・CB06-XX01・Q23779）
import type { ActionCtx } from "./types"
import type { EffectAction, GameState, MoveCardsSummonAction } from "../../type"
import { getCard, resolveInOrder, suspend } from "../GameState"
import { recordMoved } from "../record"
import { startSummonBatch } from "../summon"
import { handGainCapRemaining, handGainDenial } from "../handGate"
import { matchesPick } from "./revealAction"

export function runMoveFromRevealedPerCardDests(
    ctx: ActionCtx,
    action: MoveCardsSummonAction & { perCardDests: ("summon" | "hand" | "trash")[] },
    zone: NonNullable<GameState["revealedCards"]>,
    chosenOptionForMove: string | undefined,
    revealCardCost: (id: string, i: number) => number | number[] | undefined,
    summonable: (id: string) => boolean,
    payable: (id: string) => boolean,
    applyOne: (cardId: string, hostId?: string, hostAsked?: true, override?: { dest: "hand" | "summon" | "placeNexus" | "trash"; exhausted?: true }) => EffectAction,
): void {
    const { state, owner, self, sourceName } = ctx
    const rawCands = zone.cardIds.flatMap((id, i) =>
        !action.pick || matchesPick(id, action.pick, revealCardCost(id, i), self?.cardId, state, zone.pid, undefined, "revealed") ? [i] : [],
    )
    if (rawCands.length === 0) {
        if (zone.taken === undefined) zone.noMatch = true
        recordMoved(state, [])
        return
    }
    const picked = [...(action.perCardPicked ?? [])]
    if (chosenOptionForMove !== undefined) {
        const pendingIdx = rawCands.find((i) => !picked.some((p) => p.index === i))
        if (pendingIdx !== undefined) {
            const chosenDest: "summon" | "hand" | "trash" =
                chosenOptionForMove === "召喚する" ? "summon" : chosenOptionForMove === "手札に加える" ? "hand" : "trash"
            picked.push({ index: pendingIdx, dest: chosenDest })
        }
    }
    const handBlocked = handGainDenial(state, { pid: owner, from: "revealed", cause: "effect", srcColors: ctx.srcColors }) !== null
    const handCapRem = handGainCapRemaining(state, { pid: owner, from: "revealed", cause: "effect", srcType: ctx.srcType })
    for (;;) {
        const nextIdx = rawCands.find((i) => !picked.some((p) => p.index === i))
        if (nextIdx === undefined) break
        const id = zone.cardIds[nextIdx]!
        const canSummon = action.perCardDests.includes("summon") && summonable(id) && payable(id)
        const canHand = action.perCardDests.includes("hand") && !handBlocked && (handCapRem === undefined || picked.filter((p) => p.dest === "hand").length < handCapRem)
        const canTrash = action.perCardDests.includes("trash")
        if (state.interactiveTargets) {
            const options: string[] = [
                ...(canSummon ? ["召喚する"] : []),
                ...(canHand ? ["手札に加える"] : []),
                ...(canTrash ? ["破棄する"] : []),
            ]
            if (options.length === 0) {
                picked.push({ index: nextIdx, dest: "trash" })
                continue
            }
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `${sourceName}：${getCard(id).name}の行き先を選んでください`,
                candidates: [],
                options,
                optional: false,
                action: { ...action, perCardPicked: picked },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }
        picked.push({ index: nextIdx, dest: canSummon ? "summon" : canHand ? "hand" : "trash" })
    }
    const handIds = picked.filter((p) => p.dest === "hand").map((p) => zone.cardIds[p.index]!)
    const trashIds = picked.filter((p) => p.dest === "trash").map((p) => zone.cardIds[p.index]!)
    const summonIds = picked.filter((p) => p.dest === "summon").map((p) => zone.cardIds[p.index]!)
    recordMoved(state, [...handIds, ...summonIds])
    const together = summonIds.length >= 2
    if (together) startSummonBatch(state)
    const frames: EffectAction[] = [
        ...handIds.map((id) => applyOne(id, undefined, undefined, { dest: "hand" })),
        ...trashIds.map((id) => applyOne(id, undefined, undefined, { dest: "trash" })),
        ...summonIds.map((id) => applyOne(id, undefined, undefined, { dest: "summon" })),
        ...(together ? [{ type: "summonBatchFlush" as const }] : []),
    ]
    resolveInOrder(state, frames, {
        resolve: (a) => ctx.resolve(a),
        frame: (a) => ({ kind: "action" as const, selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: a }),
    })
}
