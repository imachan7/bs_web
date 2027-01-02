// C16A-5（CB16-009）：手札からの誘発召喚前に、自分のトラッシュの条件に合うカードN枚をデッキの下に戻すコスト処理
import { matchesPick as matchesCardPick } from "../../../shared/rules/cardPick"
import type { CardInstance, GameState } from "../type"
import type { HandFreeSummonInfo } from "../types/choice"
import { getCard, log, opponentOf, pushResumeFrames, suspend } from "./GameState"
import { returnSpiritToDeckBottom } from "./bounce"
import { takeFromTrash, trashTakeableByEffect } from "./zones/trash"

export function payReturnOwnTrashToDeckBottom(
    state: GameState,
    info: HandFreeSummonInfo,
): "paid" | "suspended" | "failed" {
    if (info.beforeSummon?.kind !== "returnOwnTrashToDeckBottom" || info.returnCostPaid === true) return "paid"
    const before = info.beforeSummon
    const need = before.remaining ?? before.count
    const player = state.players[info.pid]
    const indices = player.trashCards
        .map((id, i) => (matchesCardPick(id, before.pick, undefined, info.cardId, state, info.pid) && trashTakeableByEffect(state, id, info.pid, info.pid, info.cardId) ? i : -1))
        .filter((i) => i >= 0)
    if (indices.length < need) return "failed"
    if (state.interactiveTargets && (indices.length > 1 || need > 1)) {
        suspend(state, {
            pid: info.pid,
            kind: "card",
            prompt: `${getCard(info.cardId).name}：デッキの下に戻すトラッシュのカードを選んでください（あと${need}枚）`,
            candidates: [],
            cardZone: "trash",
            cardOwner: info.pid,
            cardIndices: indices,
            optional: false,
            sourceCardId: info.cardId,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info },
            selfInstanceId: null,
        })
        return "suspended"
    }
    const picked = indices.slice(0, need)
    const movedNames: string[] = []
    for (let k = picked.length - 1; k >= 0; k -= 1) {
        const moved = takeFromTrash(state, info.pid, picked[k]!, { effectOf: info.pid, sourceCardId: info.cardId })
        if (moved !== null) {
            player.deck.push(moved)
            movedNames.unshift(getCard(moved).name)
        }
    }
    log(state, `${player.name}は${getCard(info.cardId).name}のコストとしてトラッシュの${movedNames.join("・")}をデッキの下に戻した。`)
    return "paid"
}

export function resumeReturnOwnTrashToDeckBottom(
    state: GameState,
    info: HandFreeSummonInfo,
    chosenCardIndex: number,
): HandFreeSummonInfo | null {
    if (info.beforeSummon?.kind !== "returnOwnTrashToDeckBottom") return null
    const before = info.beforeSummon
    const player = state.players[info.pid]
    const moved = player.trashCards[chosenCardIndex]
    if (moved === undefined || !matchesCardPick(moved, before.pick, undefined, info.cardId, state, info.pid)) return null
    if (takeFromTrash(state, info.pid, chosenCardIndex, { effectOf: info.pid, sourceCardId: info.cardId }) === null) return null
    player.deck.push(moved)
    log(state, `${player.name}は${getCard(info.cardId).name}のコストとしてトラッシュの${getCard(moved).name}をデッキの下に戻した。`)
    const nextNeed = (before.remaining ?? before.count) - 1
    return nextNeed > 0
        ? { ...info, beforeSummon: { ...before, remaining: nextNeed } }
        : { ...info, returnCostPaid: true }
}

export function payReturnOpponentSpiritToDeckBottom(
    state: GameState,
    info: HandFreeSummonInfo,
    cands: CardInstance[],
): { status: "paid"; chosenId: string } | { status: "suspended" | "failed" } {
    const oppPid = opponentOf(info.pid)
    if (cands.length === 0) return { status: "failed" }
    const chosen =
        info.returnOpponentSpiritId !== undefined
            ? cands.find((sp) => sp.instanceId === info.returnOpponentSpiritId)
            : cands.length === 1 || !state.interactiveTargets
              ? cands[0]
              : undefined
    if (chosen === undefined) {
        if (info.returnOpponentSpiritId !== undefined) return { status: "failed" }
        suspend(state, {
            pid: info.pid,
            kind: "target",
            prompt: `${getCard(info.cardId).name}：デッキの下に戻す相手のスピリットを1体選んでください`,
            candidates: cands.map((sp) => sp.instanceId),
            optional: false,
            sourceCardId: info.cardId,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info },
            selfInstanceId: null,
        })
        return { status: "suspended" }
    }
    const card = getCard(info.cardId)
    const prevSrc = state.currentEffectSource
    state.currentEffectSource = { pid: info.pid, type: card.type, colors: card.colors, cardId: info.cardId }
    try {
        returnSpiritToDeckBottom(state, oppPid, chosen, card.name)
    } finally {
        if (prevSrc === undefined) delete state.currentEffectSource
        else state.currentEffectSource = prevSrc
    }
    if (state.pendingChoice) {
        pushResumeFrames(state, [{
            kind: "action",
            selfInstanceId: null,
            actorPid: info.pid,
            action: { type: "attackEndedZoneFreeSummonInternal", stage: "afterReturn", info: { ...info, returnOpponentSpiritId: chosen.instanceId, returnCostPaid: true } },
        }])
        return { status: "suspended" }
    }
    if (state.players[oppPid].field.spirits.some((sp) => sp.instanceId === chosen.instanceId)) return { status: "failed" }
    return { status: "paid", chosenId: chosen.instanceId }
}
