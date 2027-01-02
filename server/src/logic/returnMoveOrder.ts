// ネクサスの戻す待機状態と、待機時誘発の解決後に戻される側が順番を決める選択（Q29480・BS32-029-2）。
// removal.ts の行数上限を避けるため、待機ネクサスと誘発後の順番選択をここに分離する
import { takeNexusOffField } from "./nexusZone"
import { resolveOwnSoulCoreToReserveHandItems } from "./soulCoreReserveSummon"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardInstance, GameState, PendingChoice, PlayerId } from "../type"
import { getCard, log, suspend } from "./GameState"
import { emitEvent } from "./EffectModules"
import { bounceDenial } from "./bounceGate"
import type { Pierce } from "../../../shared/rules/pierce"
import { recordLeftCost } from "./record"
import { isReturnWaiting } from "../../../shared/rules/waiting"
import { battlers, instBaseCost } from "../../../shared/rules"
import { zoneCardId } from "../../../shared/rules/cardFace"
import { setBurstLeaveBlocked } from "../../../shared/rules/burstStop"
import { vacateBurst } from "./burstSlot"

const PIDS: PlayerId[] = ["p1", "p2"]

export function markNexusBounce(
    state: GameState,
    ownerPid: PlayerId,
    inst: CardInstance,
    to: "hand" | "deckTop" | "deckBottom",
    opts?: { orderAfterTriggers?: true; orderChooser?: PlayerId; pierce?: Pierce },
): boolean {
    const player = state.players[ownerPid]
    if (!nexusInstances(player).some((n) => n.instanceId === inst.instanceId)) return false
    if (isReturnWaiting(inst)) return false
    const denied = bounceDenial(state, ownerPid, inst, to, false, opts?.pierce)
    if (denied) {
        const dest = to === "hand" ? "手札" : `デッキの${to === "deckTop" ? "上" : "下"}`
        log(state, `${getCard(inst.cardId).name}は${dest}に戻らなかった（${denied}）。`)
        return false
    }
    const srcPid = state.currentEffectSource?.pid
    inst.waiting = {
        kind: "return",
        event: inst.instanceId,
        to,
        ...(srcPid !== undefined && srcPid !== ownerPid ? { byOpponent: true as const } : {}),
        ...(srcPid !== undefined ? { sourcePid: srcPid } : {}),
        ...(state.currentEffectSource?.type !== undefined ? { sourceType: state.currentEffectSource.type } : {}),
        ...(state.currentEffectSource?.extraSourceTypes !== undefined ? { extraSourceTypes: state.currentEffectSource.extraSourceTypes } : {}),
        ...(opts?.orderAfterTriggers ? { orderAfterTriggers: true as const } : {}),
        ...(opts?.orderChooser !== undefined ? { orderChooser: opts.orderChooser } : {}),
    }
    recordLeftCost(state, inst.cardId, instBaseCost(inst))
    return true
}

// 待機時誘発の解決後に、まだ戻す待機に残っているカードが2枚以上あれば戻される側へ順番を聞く（Q29480）
export function suspendReturnMoveOrderIfNeeded(state: GameState, event: string, order?: string[]): boolean {
    if (!state.interactiveTargets || state.winner) return false
    const decided = new Set(order ?? [])
    const needOrder: { pid: PlayerId; inst: CardInstance; chooser: PlayerId }[] = []
    for (const pid of PIDS) {
        const player = state.players[pid]
        for (const inst of [...battlers(player), ...nexusInstances(player)]) {
            const w = inst.waiting
            if (w?.kind !== "return" || w.event !== event || w.orderAfterTriggers !== true || decided.has(inst.instanceId)) continue
            needOrder.push({ pid, inst, chooser: w.orderChooser ?? pid })
        }
    }
    if (needOrder.length < 2) return false
    const chooser = needOrder[0]!.chooser
    const ids = needOrder.filter((x) => x.chooser === chooser).map((x) => x.inst.instanceId)
    if (ids.length < 2) return false
    suspend(state, {
        pid: chooser,
        kind: "target",
        prompt: `デッキの下に戻す順番を選んでください（${ids.length}枚）`,
        candidates: ids,
        orderPick: {
            keys: [...ids],
            cardIds: ids.map((id) => needOrder.find((x) => x.inst.instanceId === id)?.inst.cardId ?? ""),
        },
        optional: false,
        returnMoveOrder: { event, chooser, remaining: ids, picked: [], ...(order ? { baseOrder: order } : {}) },
        action: { type: "noop" },
        selfInstanceId: null,
    })
    return true
}

export function applyReturnMoveOrderChoice(
    state: GameState,
    pending: PendingChoice,
    order: string[] | undefined,
    onDone: (state: GameState, event: string, order: string[]) => void,
): string | null {
    const info = pending.returnMoveOrder
    // 順番は1回で全部受ける（#1784。並べ替えの検証は choice.ts が済ませている）
    if (!info || order === undefined) return "選択できない対象です"
    state.pendingChoice = null
    const picked = [...info.picked, ...order.filter((id) => info.remaining.includes(id))]
    onDone(state, info.event, [...(info.baseOrder ?? []), ...picked])
    return null
}

// セット中のバーストを非公開のまま（カード名を出さず）持ち主のデッキの一番下へ戻す（BS34-079-2）
export function returnBurstToDeckBottom(state: GameState, pid: PlayerId, sourceName?: string): boolean {
    const player = state.players[pid]
    const cardId = player.burst
    if (cardId === null) return false
    if (setBurstLeaveBlocked(state, pid, "deck")) {
        const prefix = sourceName !== undefined ? `${sourceName}：` : ""
        log(state, `${prefix}${player.name}のバーストはデッキに戻らなかった。`)
        return false
    }
    vacateBurst(player)
    player.deck.push(cardId)
    const prefix = sourceName !== undefined ? `${sourceName}：` : ""
    log(state, `${prefix}${player.name}のバーストはデッキの一番下に戻った。`)
    return true
}

// 戻す待機のネクサスなら実際に手札／デッキの上/下へ移して true を返す（移動手順は returnNexusToHand / DeckTop / Bottom と揃える）
export function moveReturnedNexusIfNexus(state: GameState, pid: PlayerId, inst: CardInstance, sourceNames: Map<string, string>, handAdded: string[]): boolean {
    if (getCard(inst.cardId).type !== "nexus") return false
    const to = inst.waiting?.kind === "return" ? inst.waiting.to : "deckBottom"
    const sourceName = sourceNames.get(inst.instanceId)
    sourceNames.delete(inst.instanceId)
    const player = state.players[pid]
    let soulToReserve = false
    if (!takeNexusOffField(state, pid, inst.instanceId, () => { soulToReserve = true })) return true
    delete inst.waiting
    const name = getCard(inst.cardId).name
    const prefix = sourceName !== undefined ? `${sourceName}：` : ""
    if (to === "hand") {
        handAdded.push(zoneCardId(inst)) // 同時に戻ったスピリットと合わせて、呼び出し側が1回で手札に加える
        log(state, `${prefix}${player.name}の${name}（ネクサス）は手札に戻った。`)
        emitEvent(state, {
            type: "returnToHand",
            pid,
            cardName: name,
            instanceId: inst.instanceId,
            ...(sourceName !== undefined ? { sourceName } : {}),
        })
        if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
        return true
    }
    const top = to === "deckTop"
    if (top) player.deck.unshift(zoneCardId(inst))
    else player.deck.push(zoneCardId(inst))
    log(state, `${prefix}${player.name}の${name}（ネクサス）はデッキの一番${top ? "上" : "下"}に戻った。`)
    emitEvent(state, {
        type: "returnToDeck",
        pid,
        cardName: name,
        instanceId: inst.instanceId,
        position: top ? "top" : "bottom",
        ...(sourceName !== undefined ? { sourceName } : {}),
    })
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [pid])
    return true
}
